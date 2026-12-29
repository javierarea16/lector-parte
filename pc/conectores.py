"""Lo que Orión trae de fuera, sin ninguna IA por medio: calendario, tiempo, titulares, Notion y Telegram.

Las claves las pega la persona en Ajustes. Se guardan en su carpeta de Windows, cifradas con su cuenta (DPAPI): no van en la
carpeta del programa ni sirven en otro PC. El calendario se lee aquí y no se manda a ninguna IA."""
import base64
import ctypes
import datetime as dt
import email.utils
import html
import json
import os
import re
import secrets
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

import avisos
import web_unica
from equipo import Error, llano, nombre_valido

TIEMPO = {0: "despejado", 1: "casi despejado", 2: "con algunas nubes", 3: "nublado", 45: "con niebla", 48: "con niebla helada", 51: "con llovizna", 53: "con llovizna", 55: "con llovizna fuerte", 56: "con llovizna helada",
          57: "con llovizna helada", 61: "con lluvia débil", 63: "con lluvia", 65: "con lluvia fuerte", 66: "con lluvia helada", 67: "con lluvia helada", 71: "con nieve débil", 73: "con nieve", 75: "con mucha nieve", 77: "con nieve",
          80: "con chubascos", 81: "con chubascos", 82: "con chubascos fuertes", 85: "con chubascos de nieve", 86: "con chubascos de nieve", 95: "con tormenta", 96: "con tormenta y granizo", 99: "con tormenta y granizo"}
NOTICIAS = "https://e00-elmundo.uecdn.es/rss/portada.xml"
OFICIALES = {                                    # canales que publican ellos mismos: nombre, dirección
    "defensa": ("el Ministerio de Defensa", "https://www.defensa.gob.es/comun/rssChannel/rssNotasPrensa.xml"),
    "ejercito": ("el Ejército de Tierra", "https://ejercito.defensa.gob.es/rss/canalrss.xml"),
    "isfas": ("el ISFAS", "https://www.defensa.gob.es/isfas/_config_/rssnoticias.xml"),
}
GUARDA = 600                                                 # segundos que vale lo ya bajado
NOTION = {"Notion-Version": "2026-03-11"}


# ================================================================== claves
class _Bloque(ctypes.Structure):
    _fields_ = [("n", ctypes.c_ulong), ("p", ctypes.POINTER(ctypes.c_char))]


def _dpapi(b, cifra):
    if sys.platform != "win32":                              # pruebas
        return b
    c = ctypes.WinDLL("crypt32")
    f = c.CryptProtectData if cifra else c.CryptUnprotectData
    f.argtypes = [ctypes.POINTER(_Bloque), ctypes.c_wchar_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_ulong, ctypes.POINTER(_Bloque)]
    libera = ctypes.WinDLL("kernel32").LocalFree
    libera.argtypes = [ctypes.c_void_p]
    buf = ctypes.create_string_buffer(b, len(b))
    e, s = _Bloque(len(b), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char))), _Bloque()
    if not f(ctypes.byref(e), None, None, None, None, 1, ctypes.byref(s)):
        raise OSError("dpapi")
    try:
        return ctypes.string_at(s.p, s.n)
    finally:
        libera(s.p)


def _json(url, datos=None, cabeceras=None, plazo=20):
    d = json.dumps(datos).encode() if datos is not None else None
    with urllib.request.urlopen(urllib.request.Request(url, d, {"Content-Type": "application/json", **(cabeceras or {})}), timeout=plazo) as r:
        return json.load(r)


def _crudo(url, plazo=30):
    with urllib.request.urlopen(url, timeout=plazo) as r:
        return r.read(9_000_000)


class Conectores:
    crudo = staticmethod(_crudo)

    def __init__(self, carpeta, av, bajar=avisos.bajar, pedir=_json, mia=None):
        self.mia = mia                                       # la agenda de este PC (agenda.py)
        self.f, self.av, self.bajar, self.pedir = carpeta / "conexiones.dat", av, bajar, pedir
        self.web = None                                      # la web de la unidad: unir_web
        self.mas, self.ultimo, self.viejo = None, carpeta / "ultimo.json", {}      # frases de más para el resumen; lo último que se trajo, para cuando no hay internet
        self.cerrojo, self.visto, self.llegan, self.codigo, self.fallo, self.hilo = threading.RLock(), {}, [], "", "", None
        try:
            self.d = json.loads(_dpapi(self.f.read_bytes(), False))
        except (OSError, ValueError):
            self.d = {}

    def unir_web(self, url):
        """La web de la unidad. El pase va con las demás claves; lo que se trae, aparte y también cifrado."""
        self.web = web_unica.WebUnica(url, self.pedir, self.f.with_name("web.dat"), _dpapi)
        self.web.token = (self.d.get("web") or {}).get("pase", "")
        self.web.calentar()

    def entrar_web(self, usuario, clave):
        v = self.web.entrar(usuario, clave)
        with self.cerrojo:
            self.d["web"] = v
            self._salva()
        self.web.calentar()
        return self.estado()

    def _salva(self):
        self.f.parent.mkdir(parents=True, exist_ok=True)
        t = self.f.with_suffix(".tmp")
        t.write_bytes(_dpapi(json.dumps(self.d).encode(), True))
        os.replace(t, self.f)

    def estado(self):
        """Nunca devuelve una clave a la página: solo si está puesta."""
        t = self.d.get("telegram") or {}
        return {"calendario": bool(self.d.get("calendario")), "tiempo": (self.d.get("tiempo") or {}).get("nombre", ""), "noticias": self.d.get("noticias", ""), "notion": bool(self.d.get("notion")), "web": (self.d.get("web") or {}).get("nombre", ""),
                "telegram": {"bot": t.get("bot", ""), "unido": bool(t.get("chat")), "codigo": self.codigo if t and not t.get("chat") else "", "fallo": self.fallo}}

    def poner(self, que, valor):
        valor = valor.strip()
        if not valor:
            raise Error("Pega primero el dato.")
        if que == "calendario":
            v = re.sub(r"^webcal://", "https://", valor)
            if not v.startswith("https://"):
                raise Error("Tiene que ser una dirección que empiece por https.")
            self._agenda(v, dt.date.today(), dt.date.today())    # si no es un calendario, lo dice y no se guarda
        elif que == "tiempo":
            r = (self._red("https://geocoding-api.open-meteo.com/v1/search?" + urllib.parse.urlencode({"name": valor, "count": 1, "language": "es"})).get("results") or [None])[0]
            if not r:
                raise Error("No encuentro ese sitio.")
            v = {"nombre": r["name"], "lat": r["latitude"], "lon": r["longitude"]}
        elif que == "noticias":
            v = valor if "://" in valor else "https://" + valor
            self._titulares(v)
        elif que == "notion":
            valor = re.sub(r"\s+", "", valor)
            self._red("https://api.notion.com/v1/users/me", None, {**NOTION, "Authorization": "Bearer " + valor}, "Notion no acepta esa clave.")
            v = valor
        elif que == "telegram":
            # al copiarla del móvil se cuelan huecos y saltos de línea; si viene el mensaje entero de BotFather, se saca de ahí
            junta = re.sub(r"[\s\u200b-\u200d\u2060\ufeff]+", "", valor)
            m = re.fullmatch(r"\d{5,}:[\w-]{30,}", junta, re.A) or re.search(r"\b\d{5,}:[\w-]{30,}", valor, re.A)
            if not m:
                raise Error("A esa clave le falta un trozo o le sobra algo. Son números, dos puntos y unas 35 letras, como te la da BotFather.")
            valor = m[0]
            v = {"clave": valor, "bot": self._red("https://api.telegram.org/bot%s/getMe" % valor, malo="Telegram no reconoce esa clave. Si la has cambiado con /revoke, pega la nueva.")["result"]["username"], "chat": 0}
        else:
            raise Error("No conozco esa conexión.")
        with self.cerrojo:
            self.d[que], self.fallo = v, ""
            self.visto.clear()
            self._olvida()
            if que == "telegram":
                self.codigo = "%06d" % secrets.randbelow(10**6)
            self._salva()
        if que == "telegram":
            self.atender()
        return self.estado()

    def quitar(self, que):
        if que == "web" and self.web:
            self.web.salir()
        with self.cerrojo:
            self.d.pop(que, None)
            self.visto.clear()
            self._olvida()
            self._salva()
        return self.estado()

    def _red(self, url, datos=None, cabeceras=None, malo="", plazo=20):
        # el error nunca lleva la dirección: en Telegram la clave va dentro
        try:
            return self.pedir(url, datos, cabeceras, plazo)
        except urllib.error.HTTPError as e:
            raise Error("Ese servicio está saturado. Prueba más tarde." if e.code == 429 else malo or "Ese servicio ha contestado con un error (%d)." % e.code) from None
        except (OSError, ValueError):
            raise Error("No hay conexión con ese servicio.") from None

    def _guardado(self, clave, f):
        with self.cerrojo:
            x = self.visto.get(clave)
        if x and time.monotonic() - x[0] < GUARDA:
            return x[1]
        v = f()
        with self.cerrojo:
            self.visto[clave] = time.monotonic(), v
        return v

    def _ultimo(self, clave, f):
        """Como _guardado, pero lo último que llegó se queda en el disco. Sin internet se da eso, y self.viejo dice de cuándo es."""
        try:
            v = self._guardado(clave, f)
            self.viejo.pop(clave, None)
        except Error:
            try:
                x = json.loads(self.ultimo.read_text("utf-8"))[clave]
            except (OSError, ValueError, KeyError):
                raise
            self.viejo[clave] = dt.datetime.fromtimestamp(x["cuando"])
            return x["que"]
        with self.cerrojo:
            if self.visto[clave][0] != self.viejo.get("_" + clave):          # recién traído
                self.viejo["_" + clave] = self.visto[clave][0]
                try:
                    d = json.loads(self.ultimo.read_text("utf-8"))
                except (OSError, ValueError):
                    d = {}
                try:
                    self.ultimo.parent.mkdir(parents=True, exist_ok=True)
                    self.ultimo.write_text(json.dumps({**d, clave: {"cuando": time.time(), "que": v}}, ensure_ascii=False), "utf-8")
                except OSError:
                    pass
        return v

    def _olvida(self):
        """Al cambiar de ciudad o de periódico, lo guardado era de lo otro."""
        self.viejo.clear()
        self.ultimo.unlink(missing_ok=True)

    def _de_cuando(self, clave):
        """« Es del lunes a las 8:10, no tengo internet.», o nada si es de ahora."""
        c = self.viejo.get(clave)
        if not c:
            return ""
        n = (dt.date.today() - c.date()).days
        return " No hay internet: es lo que miré %s a las %d:%02d." % ("hoy" if n == 0 else "ayer" if n == 1 else "el %d de %s" % (c.day, avisos.MESES[c.month - 1]), c.hour, c.minute)

    # ------------------------------------------------------------ calendario
    def _agenda(self, url, desde, hasta):
        import icalendar
        import recurring_ical_events
        b = self._guardado(("cal", url), lambda: self.bajar(url, 15_000_000))
        try:
            l = recurring_ical_events.of(icalendar.Calendar.from_ical(b)).between(desde, hasta + dt.timedelta(days=1))
        except Exception:
            raise Error("Eso no es un calendario. Copia la «dirección secreta en formato iCal».") from None
        out = []
        for e in l:
            if str(e.get("STATUS", "")).upper() == "CANCELLED" or "DTSTART" not in e:
                continue
            a = e["DTSTART"].dt
            todo = not isinstance(a, dt.datetime)
            if not todo and a.tzinfo:
                a = a.astimezone().replace(tzinfo=None)
            dia = a if todo else a.date()
            if dia > hasta:
                continue
            out.append({"dia": max(dia, desde).isoformat(), "hora": "" if todo else "%d:%02d" % (a.hour, a.minute), "orden": 0 if todo else a.hour * 60 + a.minute + 1, "que": str(e.get("SUMMARY", "Sin título"))[:200], "donde": str(e.get("LOCATION", ""))[:120]})
        return sorted(out, key=lambda x: (x["dia"], x["orden"]))

    def agenda(self, desde, dias=1):
        hasta = desde + dt.timedelta(days=dias - 1)
        l = self.mia.eventos(desde, hasta) if self.mia else []
        if self.d.get("calendario"):
            vistos = {(llano(x["que"]), x["dia"]) for x in l}
            l += [x for x in self._agenda(self.d["calendario"], desde, hasta) if (llano(x["que"]), x["dia"]) not in vistos]
        elif not self.mia:
            raise Error("Todavía no tengo tu calendario. Se conecta en Ajustes.")
        return sorted(l, key=lambda x: (x["dia"], x["orden"]))

    def decir_agenda(self, frase):
        """«qué tengo mañana», «esta semana», «el viernes» → lo que se dice en voz alta."""
        desde, dias, cual = self.dias(frase)
        x = self.agenda(desde, dias)
        if not x:
            return cual + " no tienes nada en el calendario."
        return cual + (" tienes una cosa: " if len(x) == 1 else " tienes %d cosas: " % len(x)) + "; ".join(self._cita(e, dias > 1) for e in x[:12]) + "."

    @staticmethod
    def dias(frase):
        """→ desde, cuántos días, cómo se dice."""
        l, hoy = llano(frase), dt.date.today()
        desde, dias, cual = hoy, 1, "Hoy"
        if "pasado manana" in l:
            desde, cual = hoy + dt.timedelta(days=2), "Pasado mañana"
        elif re.search(r"\bmanana\b", l):
            desde, cual = hoy + dt.timedelta(days=1), "Mañana"
        elif "semana que viene" in l or "proxima semana" in l:
            desde, dias, cual = hoy + dt.timedelta(days=7 - hoy.weekday()), 7, "La semana que viene"
        elif "semana" in l:
            dias, cual = 7 - hoy.weekday(), "Esta semana"
        elif "proximos dias" in l or "plazos" in l:
            dias, cual = 14, "En los próximos quince días"
        elif m := re.search(r"\b(" + "|".join(avisos.DIAS) + r")\b", l):
            i = avisos.DIAS.index(m[1])
            desde, cual = hoy + dt.timedelta(days=(i - hoy.weekday()) % 7), "El " + avisos.DICHOS[i]
        return desde, dias, cual

    @staticmethod
    def _cita(e, con_dia):
        d = dt.date.fromisoformat(e["dia"])
        return ("el " + avisos.DICHOS[d.weekday()] + ", " if con_dia else "") + (("a la " if e["hora"].startswith("1:") else "a las ") + e["hora"] + ", " if e["hora"] else "todo el día, ") + e["que"] + (" en " + e["donde"].split(",")[0] if e["donde"] else "")

    # ------------------------------------------------------------ tiempo
    def _tiempo(self):
        s = self.d.get("tiempo")
        if not s:
            raise Error("No sé dónde estás. Dime tu ciudad en Ajustes.")
        u = "https://api.open-meteo.com/v1/forecast?" + urllib.parse.urlencode({"latitude": s["lat"], "longitude": s["lon"], "current": "temperature_2m,weather_code", "timezone": "auto", "forecast_days": 7,
                                                                                "hourly": "temperature_2m,precipitation_probability,weather_code",
                                                                                "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max"})
        return s, self._ultimo("tiempo", lambda: self._red(u))

    def horas(self, n=9):
        """Las próximas horas, para el dibujo pequeño de la pantalla: [{hora, t, ll, cod}], y si va a llover."""
        s, d = self._tiempo()
        h, ahora = d["hourly"], "" if "tiempo" in self.viejo else d["current"].get("time")
        ahora = ahora or dt.datetime.now().strftime("%Y-%m-%dT%H:%M")
        i = next((k for k, x in enumerate(h["time"]) if x[:13] >= ahora[:13]), None)
        if i is None:
            raise Error("No hay internet, y la previsión que guardé ya no llega hasta hoy.")
        l = [{"hora": int(h["time"][k][11:13]), "t": round(h["temperature_2m"][k]), "ll": h["precipitation_probability"][k] or 0, "cod": h["weather_code"][k] or 0} for k in range(i, min(i + n, len(h["time"])))]
        # un código de lluvia con poca probabilidad no es noticia; a partir del 40 %, sí
        moja = next((x for x in l if x["ll"] >= 40), None)
        luz = lambda x: "a la una" if x["hora"] % 24 == 1 else "a las %d" % x["hora"]
        nieva = moja and 71 <= moja["cod"] <= 77
        di = ("%s ahora, un %d %%" % ("Nieve" if nieva else "Lluvia", moja["ll"]) if moja is l[0] else "%s %s, un %d %%" % ("Nieve" if nieva else "Lluvia", luz(moja), moja["ll"])) if moja else "Sin lluvia en %d horas" % len(l)
        return {"sitio": s["nombre"], "ahora": l[0]["t"] if "tiempo" in self.viejo else round(d["current"]["temperature_2m"]), "cod": (c := l[0]["cod"] if "tiempo" in self.viejo else d["current"]["weather_code"]), "es": TIEMPO.get(c, "variable"), "horas": l, "di": di + (". Previsto " + self.viejo["tiempo"].strftime("el %d/%m a las %H:%M") if "tiempo" in self.viejo else "")}

    def decir_tiempo(self, frase=""):
        s, d = self._tiempo()
        l = llano(frase)
        i, cual = 0, "hoy"
        if "pasado manana" in l:
            i, cual = 2, "pasado mañana"
        elif re.search(r"\bmanana\b", l) and "esta manana" not in l:
            i, cual = 1, "mañana"
        elif m := re.search(r"\b(" + "|".join(avisos.DIAS) + r")\b", l):
            i = (avisos.DIAS.index(m[1]) - dt.date.today().weekday()) % 7
            cual = "el " + avisos.DICHOS[avisos.DIAS.index(m[1])]
        q = d["daily"]
        if "tiempo" in self.viejo and q.get("time"):         # la previsión guardada empieza el día en que se trajo
            dia = (dt.date.today() + dt.timedelta(days=i)).isoformat()
            if dia not in q["time"]:
                raise Error("No hay internet, y la previsión que guardé no llega a ese día.")
            i = q["time"].index(dia)
        ll = q["precipitation_probability_max"][i]
        return "En %s, %s %s, entre %d y %d grados%s.%s" % (s["nombre"], cual, TIEMPO.get(q["weather_code"][i], "variable"), round(q["temperature_2m_min"][i]), round(q["temperature_2m_max"][i]),
                                                              ", con un %d %% de probabilidad de lluvia" % ll if ll and ll >= 20 else "", self._de_cuando("tiempo") or (" Ahora hay %d." % round(d["current"]["temperature_2m"]) if i == 0 else ""))

    # ------------------------------------------------------------ titulares
    def _titulares(self, url, dias=False):
        b = self._ultimo("rss " + url, lambda: self.bajar(url).decode("latin-1")).encode("latin-1")
        if b"<!ENTITY" in b[:5000]:
            raise Error("Esas noticias no las puedo leer.")
        try:
            r = ET.fromstring(b)
        except ET.ParseError:
            raise Error("Eso no es una lista de noticias RSS.") from None
        if dias:
            return self._con_dia(r)
        l = [re.sub(r"<[^>]+>|\s+", " ", (x.findtext("title") or x.findtext("{http://www.w3.org/2005/Atom}title") or "")).strip() for x in r.iter() if x.tag.rsplit("}", 1)[-1] in ("item", "entry")]
        l = [x[:200] for x in l if x]
        if not l:
            raise Error("No encuentro titulares ahí.")
        return l

    @staticmethod
    def _con_dia(r):
        """Avisos de un organismo: publica de tarde en tarde, así que cada uno va con su día, el más nuevo primero."""
        l = []
        for x in r.iter():
            if x.tag.rsplit("}", 1)[-1] not in ("item", "entry"):
                continue
            c = {}
            for y in x:
                c.setdefault(y.tag.rsplit("}", 1)[-1], (y.text or y.get("href") or "").strip())
            f = c.get("pubDate") or c.get("published") or c.get("date") or c.get("updated") or ""
            try:
                d = (dt.datetime.fromisoformat(f.replace("Z", "+00:00")) if re.match(r"\d{4}-", f) else email.utils.parsedate_to_datetime(f)).date()
            except (ValueError, TypeError, IndexError):
                d = None
            t = re.sub(r"<[^>]+>|\s+", " ", html.unescape(c.get("title", ""))).strip()[:200]
            u = c.get("link", "")
            if t and all(x["titulo"] != t for x in l):          # el Ejército repite alguna
                l.append({"titulo": t, "dia": d.isoformat() if d else "", "dicho": "%d de %s" % (d.day, avisos.MESES[d.month - 1]) if d else "", "url": u if u.startswith("https://") else ""})
        if not l:
            raise Error("No encuentro noticias ahí.")
        return sorted(l, key=lambda x: x["dia"], reverse=True)

    def oficiales(self, cual, n=6):
        if cual not in OFICIALES:
            raise Error("De ese organismo no tengo noticias.")
        q, u = OFICIALES[cual]
        l = self._titulares(u, True)[:n]
        return {"de": q, "lista": l, "nota": self._de_cuando("rss " + u).strip()}

    def titulares(self, n=5):
        return self._titulares(self.d.get("noticias") or NOTICIAS)[:n]

    def nota_titulares(self):
        return self._de_cuando("rss " + (self.d.get("noticias") or NOTICIAS)).strip()

    # ------------------------------------------------------------ resumen de la mañana
    def resumen(self):
        """Hecho aquí, sin IA. Lo que falle se salta."""
        a = dt.datetime.now()
        t = ["%s. Es %s, %d de %s." % ("Buenos días" if a.hour < 14 else "Buenas tardes" if a.hour < 21 else "Buenas noches", avisos.DICHOS[a.weekday()], a.day, avisos.MESES[a.month - 1])]
        if self.d.get("tiempo"):
            try:
                t.append(self.decir_tiempo())
            except (Error, KeyError, IndexError, TypeError):
                t.append("No he podido mirar el tiempo.")
        if self.d.get("calendario") or self.mia:
            try:
                t.append(self.decir_agenda("hoy"))
                l = [x for x in self.mia.eventos(a.date() + dt.timedelta(days=1), a.date() + dt.timedelta(days=7)) if x["plazo"]] if self.mia else []
                if l:
                    t.append("Esta semana vence%s: " % ("n" if len(l) > 1 else "") + "; ".join("el " + avisos.DICHOS[dt.date.fromisoformat(x["dia"]).weekday()] + ", " + x["que"][7:] for x in l[:5]) + ".")
            except Error:
                t.append("No he podido mirar el calendario.")
        l = [x for x in self.mia.abiertos() if not x.get("espero")] if self.mia else []
        if l:
            t.append("Tienes %s sin contestar: " % ("una cosa" if len(l) == 1 else "%d cosas" % len(l)) + "; ".join((x["quien"] + ", " if x["quien"] else "") + x["que"] for x in l[:4]) + (", y más" if len(l) > 4 else "") + ".")
        fin = a.replace(hour=23, minute=59, second=59).timestamp()
        r = [x for x in self.av.estado()["avisos"] if x["cuando"] <= fin and not x.get("accion")]
        if r:
            t.append(("Hoy tengo que recordarte: " if len(r) > 1 else "Hoy tengo que recordarte una cosa: ") + "; ".join(x["texto"] + (dt.datetime.fromtimestamp(x["cuando"]).strftime(" a las %H:%M")) for x in r[:8]) + ".")
        try:
            x = "Titulares: " + ". ".join(x.rstrip(".") for x in self.titulares(3)) + "."
            if not any(k.startswith("rss ") for k in self.viejo):            # los de otro día no son noticia
                t.append(x)
        except Error:
            pass
        try:
            t.append(self.mas() if self.mas else "")
        except Exception:
            pass
        return " ".join(x for x in t if x)

    def con_web(self, di, que, frase=""):
        """Lo de la agenda o el resumen con lo de la web. «fuera» es lo que puede salir de este PC: sin lo de la web."""
        x = ""
        if self.web and self.web.token:
            try:
                x = self.web.para_resumen() if que == "resumen" else self.web.mio(*self.dias(frase)[:2])
            except (Error, ValueError, KeyError, TypeError, IndexError):
                pass                                         # la web ha cambiado o no contesta: lo demás se dice igual
        return {"di": di + " " + x, "fuera": di, "casa": True} if x else {"di": di}

    def preguntar_web(self, frase):
        try:
            r = self.web.contestar(frase) if self.web else None
        except (ValueError, KeyError, TypeError, IndexError):
            raise Error("Tu web ha contestado algo que no entiendo.") from None
        return {**r, "casa": True} if r else {}

    # ------------------------------------------------------------ Notion
    def notion(self, mem):
        """Copia en la memoria, en la carpeta «Notion», las páginas que la persona ha compartido con su conexión."""
        k = self.d.get("notion")
        if not k:
            raise Error("Conecta antes Notion en Ajustes.")
        cab, cursor, n = {**NOTION, "Authorization": "Bearer " + k}, None, 0
        c = mem.base / mem.carpeta("Notion", True)
        while n < 500:
            r = self._red("https://api.notion.com/v1/search", {"filter": {"property": "object", "value": "page"}, "page_size": 100, **({"start_cursor": cursor} if cursor else {})}, cab)
            for p in r.get("results", []):
                tit = next(("".join(x.get("plain_text", "") for x in v["title"]) for v in (p.get("properties") or {}).values() if v.get("type") == "title"), "") or "Sin título"
                try:
                    t = self._red("https://api.notion.com/v1/pages/%s/markdown" % p["id"], None, cab)["markdown"]
                except (Error, KeyError):
                    continue
                with mem.cerrojo:                            # el final del id distingue dos páginas con el mismo título
                    (c / (nombre_valido(tit[:80]) + " " + p["id"].replace("-", "")[-6:] + ".txt")).write_text(tit + "\n\n" + t, encoding="utf-8")
                n += 1
            cursor = r.get("next_cursor")
            if not r.get("has_more") or not cursor:
                break
        return {"paginas": n}

    # ------------------------------------------------------------ Telegram
    def _tg(self, clave, que, datos, plazo=20):
        return self._red("https://api.telegram.org/bot%s/%s" % (clave, que), datos, plazo=plazo)

    def atender(self):
        """Escucha los mensajes del móvil. Solo hace caso al chat que se unió con el código."""
        if not self.d.get("telegram") or (self.hilo and self.hilo.is_alive()):
            return
        self.hilo = threading.Thread(target=self._escucha, daemon=True)
        self.hilo.start()

    def _escucha(self):
        desde, espera = 0, 5
        while t := dict(self.d.get("telegram") or {}):
            try:
                r = self._tg(t["clave"], "getUpdates", {"offset": desde, "timeout": 45, "allowed_updates": ["message"]}, 60)
                self.fallo, espera = "", 5
            except Error as e:
                self.fallo = str(e)
                time.sleep(espera)
                espera = min(300, espera * 2)
                continue
            for u in r.get("result", []):
                desde = u["update_id"] + 1
                self.llega(u.get("message") or {})

    def llega(self, m):
        chat, txt = m.get("chat") or {}, str(m.get("text") or "")[:2000]
        with self.cerrojo:
            t = self.d.get("telegram")
            if not t or chat.get("type") != "private":
                return
            if not t.get("chat"):
                if self.codigo and secrets.compare_digest(re.sub(r"\D", "", txt), self.codigo):
                    t["chat"], self.codigo, saluda = chat["id"], "", True
                    self._salva()
                else:
                    self.intentos = getattr(self, "intentos", 0) + 1
                    if self.intentos >= 5:                   # nadie lo adivina probando
                        self.codigo, self.intentos = "%06d" % secrets.randbelow(10**6), 0
                    return
                nota = None
            elif chat.get("id") != t["chat"]:
                return
            else:
                saluda, nota = False, None
                if txt and time.time() - m.get("date", 0) < 6 * 3600:
                    self.llegan = (self.llegan + [txt])[-20:]
                elif not txt and time.time() - m.get("date", 0) < 6 * 3600:
                    nota = m.get("voice") or m.get("audio")
        if saluda:
            self.responder("Ya estamos unidos. Pregúntame lo que quieras mientras Orión esté abierto en tu PC.")
        elif nota:
            self._nota(t["clave"], nota)
        elif not txt:
            self.responder("Por aquí leo textos y escucho notas de voz. Las fotos y los archivos, en el PC.")

    def _nota(self, clave, n):
        """Una nota de voz: la página la descodifica y se transcribe en este PC."""
        if n.get("duration", 0) > 180 or n.get("file_size", 0) > 8e6:
            return self.responder("Esa nota es muy larga. Mándame como mucho tres minutos.")
        try:
            r = self._tg(clave, "getFile", {"file_id": n["file_id"]})["result"]["file_path"]
            b = self.crudo("https://api.telegram.org/file/bot%s/%s" % (clave, urllib.parse.quote(r)))
        except (Error, OSError, KeyError, ValueError):       # sin el detalle: la clave va en la dirección
            return self.responder("No he podido bajar esa nota de voz. Mándamela otra vez.")
        with self.cerrojo:
            self.llegan = (self.llegan + [{"nota": base64.b64encode(b).decode()}])[-20:]

    def recoger(self):
        with self.cerrojo:
            l, self.llegan = self.llegan, []
        return l

    def responder(self, texto):
        t = self.d.get("telegram") or {}
        if t.get("chat"):
            for i in range(0, min(len(texto), 12000), 4000):
                self._tg(t["clave"], "sendMessage", {"chat_id": t["chat"], "text": texto[i:i + 4000]})
        return {}
