"""Recordatorios, cosas que se repiten y vigilancias. Todo se guarda en este PC y se entiende sin ninguna IA.

  «recuérdame mañana a las nueve que llame al taller» · «todos los lunes a las 8 recuérdame el parte»
  «vigila https://… y avísame si sale plazas» · «vigila la carpeta Descargas»

Solo avisa mientras Orión está abierto; al abrirlo salen los que se hayan pasado."""
import datetime as dt
import hashlib
import html
import ipaddress
import json
import os
import re
import socket
import threading
import time
import urllib.parse
import urllib.request
import uuid

from equipo import Error, llano

CADA_WEB, CADA_CARPETA, MAX_WEB = 1800, 30, 3_000_000
DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]
DICHOS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]
MESES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()
NUM = {x: i for i, x in enumerate("cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro "
                                  "veinticinco veintiseis veintisiete veintiocho veintinueve treinta treintaiuno".split())} | {"un": 1, "una": 1, "media": 30, "cuarenta": 40, "cincuenta": 50, "sesenta": 60, "noventa": 90}
N = r"(\d{1,3}|" + "|".join(sorted((k for k in NUM if k != "media"), key=len, reverse=True)) + ")"
HORA = r"(?:a |sobre )?las? " + N + r"(?:(?: y |[: ])(media|cuarto|" + N[1:-1] + r")| menos (cuarto|" + N[1:-1] + r"))?(?: horas?)?(?: (?:de|por) la (manana|tarde|noche|madrugada))?"
DIA = r"(?:el |este |proximo |que viene )*(" + "|".join(DIAS) + r")(?: que viene| proximo)?"
FECHA = r"(?:el )?(?:dia )?" + N + r" de (" + "|".join(MESES) + r")(?: (?:de|del) (\d{4}))?"
UNIDAD = {"segundo": 1, "minuto": 60, "hora": 3600, "dia": 86400, "semana": 604800}


def _n(x):
    return int(x) if x.isdigit() else NUM[x]


def _hora(m, i, ahora):
    """Grupos de HORA a partir de i → (hora, minuto, si la mañana o la tarde quedaron claras)."""
    h, mas, menos, parte = _n(m[i]), m[i + 1], m[i + 2], m[i + 3]
    mi = {"media": 30, "cuarto": 15}.get(mas) if mas in ("media", "cuarto") else _n(mas) if mas else 0
    if menos:
        h, mi = h - 1, 60 - (15 if menos == "cuarto" else _n(menos))
    if parte in ("tarde", "noche") and h < 12:
        h += 12
    if parte == "noche" and h == 24:
        h = 0
    if not (0 <= h < 24 and 0 <= mi < 60):
        raise Error("No entiendo esa hora.")
    return h, mi, bool(parte) or h > 12 or h == 0


def entender(frase, ahora=None):
    """→ {'cuando': datetime, 'repite': '' | 'diario' | 'laborables' | 'findes' | 'semanal', 'texto': …} o None si no hay ninguna fecha.
    «texto» sale de la frase original, con sus tildes."""
    ahora = ahora or dt.datetime.now()
    real = re.sub(r"\s+", " ", frase).strip()
    l = "".join(llano(c) or (c if c in " :" else " ") for c in real)      # una letra por cada letra, para poder cortar la original
    if len(l) != len(real):
        l = llano(real)
        real = l
    trozos = []                                              # partes de la frase que hablan de cuándo

    def busca(p):
        m = re.search(r"(?<![a-z0-9])" + p + r"(?![a-z0-9])", l)
        if m:
            trozos.append(m.span())
        return m
    repite, dia, hora, cuando = "", None, None, None
    m = busca(r"(?:dentro de|en) (?:(media hora|un cuarto de hora|tres cuartos de hora)|" + N + r" (segundo|minuto|hora|dia|semana)s?(?: y (media|cuarto))?)")
    if m:
        s = {"media hora": 1800, "un cuarto de hora": 900, "tres cuartos de hora": 2700}[m[1]] if m[1] else _n(m[2]) * UNIDAD[m[3]] + ({"media": .5, "cuarto": .25}[m[4]] * UNIDAD[m[3]] if m[4] else 0)
        cuando = ahora + dt.timedelta(seconds=s)
        if not (m[3] in ("dia", "semana")):
            return _pon(real, trozos, cuando, "")
        dia, cuando = cuando.date(), None
    elif m := busca(r"(?:todos los dias laborables|de lunes a viernes|entre semana|cada dia laborable)"):
        repite = "laborables"
    elif m := busca(r"(?:todos los fines de semana|los fines de semana|cada fin de semana)"):
        repite = "findes"
    elif m := busca(r"(?:todos los dias|cada dia|a diario|diariamente|todas las mananas|cada manana|todas las (?:tardes|noches))"):
        repite = "diario"
    elif m := busca(r"(?:todos )?los (" + "|".join(d if d.endswith("s") else d + "s?" for d in DIAS) + r")(?![a-z])") or busca(r"cada (" + "|".join(DIAS) + ")"):
        repite, x = "semanal", m[1]
        d = next(i for i, y in enumerate(DIAS) if x.startswith(y))
        dia = ahora.date() + dt.timedelta(days=(d - ahora.weekday()) % 7)
    elif m := busca("pasado manana"):
        dia = ahora.date() + dt.timedelta(days=2)
    elif m := busca(FECHA):
        a, mes = int(m[3] or ahora.year), MESES.index(m[2]) + 1
        try:
            dia = dt.date(a, mes, _n(m[1]))
            if not m[3] and dia < ahora.date():
                dia = dia.replace(year=a + 1)
        except ValueError:
            raise Error("Ese día no existe.")
    elif m := busca(r"(?<!la )manana"):
        dia = ahora.date() + dt.timedelta(days=1)
    elif m := busca("hoy|esta (?:manana|tarde|noche)"):
        dia = ahora.date()
    elif m := busca(DIA):
        dia = ahora.date() + dt.timedelta(days=(DIAS.index(m[1]) - ahora.weekday() - 1) % 7 + 1)
    dicho = l[m.start():m.end()] if m else ""
    if m := busca(HORA):
        hora = _hora(m, 1, ahora)
    elif m := busca(r"(?:al|a) mediodia"):
        hora = (14, 0, True)
    elif m := busca(r"(?:a|de|por) (?:la )?(manana|tarde|noche)"):
        hora = ({"manana": 9, "tarde": 17, "noche": 21}[m[1]], 0, True)
    if not (repite or dia or hora):
        return None
    if not hora:
        hora = (17 if "tarde" in dicho else 21 if "noche" in dicho else 9, 0, True)
    elif not hora[2] and hora[0] < 12 and ("tarde" in dicho or "noche" in dicho):
        hora = (hora[0] + 12, hora[1], True)
    h, mi, claro = hora
    base = dt.datetime.combine(dia or ahora.date(), dt.time(h, mi))
    if not dia and not repite and not claro and base <= ahora and h < 12:
        base += dt.timedelta(hours=12)                       # «a las cinco», dicho a las tres de la tarde
    if base <= ahora and dia is None:
        base += dt.timedelta(days=1)
    if repite == "semanal" and base <= ahora:
        base += dt.timedelta(days=7)
    if base <= ahora:
        raise Error("Esa hora ya ha pasado.")
    if repite in ("laborables", "findes"):
        while (base.weekday() < 5) != (repite == "laborables"):
            base += dt.timedelta(days=1)
    return _pon(real, trozos, base, repite)


def _pon(real, trozos, cuando, repite):
    t = real
    for a, b in sorted(trozos, reverse=True):
        t = t[:a] + " " + t[b:]
    t = re.sub(r"\s+", " ", t).strip(" ,.;:")
    t = re.sub(r"(?i)^(?:(?:oye|por favor)[, ]+)*(?:recu[eé]rdame(?:lo)?|av[ií]same|recordarme|pon(?:me)?(?: un)? (?:recordatorio|aviso|alarma)|cr[eé]a(?:me)?(?: un)? recordatorio|despi[eé]rtame)\b[ ,]*", "", t).strip(" ,.;:")
    t = re.sub(r"(?i)^(?:(?:de |para )?que|para|de|a|el|y)\s+(?=\S)", "", t, count=1).strip(" ,.;:") if not re.match(r"(?i)^(?:el|a) ", t) else t
    return {"cuando": cuando.replace(microsecond=0), "repite": repite, "texto": (t[:1].upper() + t[1:])[:300]}


def decir_cuando(c, ahora=None):
    ahora = ahora or dt.datetime.now()
    d = (c.date() - ahora.date()).days
    dia = "hoy" if d == 0 else "mañana" if d == 1 else "el " + DICHOS[c.weekday()] if d < 7 else "el %d de %s" % (c.day, MESES[c.month - 1])
    s = (c - ahora).total_seconds()
    if d == 0 and s < 3600:
        n = max(1, round(s / 60))
        return "dentro de %s" % ("un minuto" if n == 1 else "%d minutos" % n)
    return dia + (" a la" if c.hour == 1 else " a las") + " %d:%02d" % (c.hour, c.minute)


def siguiente(c, repite, ahora):
    while c <= ahora:
        c += dt.timedelta(days=7 if repite == "semanal" else 1)
        while repite in ("laborables", "findes") and (c.weekday() < 5) != (repite == "laborables"):
            c += dt.timedelta(days=1)
    return c


REPITE = {"": "", "diario": "todos los días", "laborables": "de lunes a viernes", "findes": "los fines de semana", "semanal": "cada semana"}


# ================================================================== vigilar
def direccion_publica(url):
    """Solo páginas de internet: nada de este PC ni de la red de casa."""
    u = urllib.parse.urlsplit(url if "://" in url else "https://" + url)
    if u.scheme not in ("http", "https") or not u.hostname or u.username or u.password:
        raise Error("Esa dirección no la entiendo.")
    try:
        ips = {x[4][0] for x in socket.getaddrinfo(u.hostname, u.port or 443, type=socket.SOCK_STREAM)}
    except OSError:
        raise Error("No encuentro esa página.")
    if any(not ipaddress.ip_address(i.split("%")[0]).is_global for i in ips):
        raise Error("Esa dirección es de este PC o de tu red, y no la abro.")
    return urllib.parse.urlunsplit(u)


class _Salto(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, nueva):
        direccion_publica(nueva)
        return super().redirect_request(req, fp, code, msg, headers, nueva)


def bajar(url, tope=MAX_WEB, plazo=20):
    """→ bytes de una dirección pública de internet."""
    try:
        r = urllib.request.build_opener(_Salto).open(urllib.request.Request(direccion_publica(url), headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}), timeout=plazo)
        with r:
            b = r.read(tope + 1)
    except (OSError, ValueError):
        raise Error("Esa página no contesta.")
    if len(b) > tope:
        raise Error("Esa página es demasiado grande.")
    return b


def texto_web(b):
    m = re.search(rb"charset=[\"']?([\w-]+)", b[:4000])
    try:
        t = b.decode(m[1].decode() if m else "utf-8", "replace")
    except LookupError:
        t = b.decode("utf-8", "replace")
    t = re.sub(r"(?is)<(script|style|noscript|svg|head|template)\b.*?</\1\s*>|<!--.*?-->", " ", t)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t))).strip()


class Avisos:
    def __init__(self, fichero, bajar=bajar):
        self.f, self.cerrojo, self.bajar = fichero, threading.RLock(), bajar
        self.d = {"avisos": [], "vigias": []}
        self.vigilando, self.saltan = False, []
        try:
            self.d.update(json.loads(fichero.read_text("utf-8")))
        except (OSError, ValueError):
            pass

    def _salva(self):
        self.f.parent.mkdir(parents=True, exist_ok=True)
        t = self.f.with_suffix(".tmp")
        t.write_text(json.dumps(self.d, ensure_ascii=False, indent=1), "utf-8")
        os.replace(t, self.f)

    def estado(self):
        ahora = dt.datetime.now()
        with self.cerrojo:
            l = sorted(self.d["avisos"], key=lambda a: a["cuando"])
            return {"avisos": [{**a, "dicho": ((REPITE[a["repite"]] + ", ") if a["repite"] else "") + decir_cuando(dt.datetime.fromtimestamp(a["cuando"]), ahora)} for a in l],
                    "vigias": [{k: v.get(k, "") for k in ("id", "que", "donde", "si", "fallo", "vista")} for v in self.d["vigias"]], "vigilando": self.vigilando}

    def poner(self, frase, accion=""):
        r = entender(frase)
        if not r:
            raise Error("Dime cuándo. Por ejemplo, «mañana a las nueve» o «en diez minutos».")
        if not r["texto"] and not accion:
            r["texto"] = "Es la hora"
        return self._mete(r["texto"], r["cuando"], r["repite"], accion)

    def _mete(self, texto, cuando, repite="", accion=""):
        with self.cerrojo:
            if len(self.d["avisos"]) >= 200:
                raise Error("Hay demasiados recordatorios. Quita alguno.")
            self.d["avisos"].append({"id": uuid.uuid4().hex[:8], "texto": texto, "cuando": cuando.timestamp(), "repite": repite, "accion": accion})
            self._salva()
        return {"texto": texto, "dicho": ((REPITE[repite] + ", empezando ") if repite else "") + decir_cuando(cuando)}

    def resumen(self, hora):
        """El resumen de la mañana, todos los días a esa hora. '' lo quita."""
        with self.cerrojo:
            self.d["avisos"] = [a for a in self.d["avisos"] if a.get("accion") != "resumen"]
            self._salva()
        if not hora:
            return {}
        try:
            h, m = map(int, hora.split(":"))
            c = dt.datetime.now().replace(hour=h, minute=m, second=0, microsecond=0)
        except ValueError:
            raise Error("No entiendo esa hora.")
        return self._mete("Resumen de la mañana", siguiente(c, "diario", dt.datetime.now()), "diario", "resumen")

    def quitar(self, i):
        with self.cerrojo:
            for k in ("avisos", "vigias"):
                self.d[k] = [a for a in self.d[k] if a["id"] != i]
            self._salva()
        return self.estado()

    def vencidos(self):
        """Lo que hay que decir ahora. Cada cosa sale una vez."""
        ahora = dt.datetime.now()
        with self.cerrojo:
            sale, quedan = self.saltan, []
            self.saltan, hay = [], False
            for a in self.d["avisos"]:
                c = dt.datetime.fromtimestamp(a["cuando"])
                if c > ahora:
                    quedan.append(a)
                    continue
                hay, tarde = True, (ahora - c).total_seconds()
                if not (a.get("accion") and tarde > 4 * 3600):          # un resumen de la mañana, por la tarde ya no sirve
                    sale = sale + [{"texto": a["texto"], "accion": a.get("accion", ""), "tarde": decir_cuando(c, ahora) if tarde > 600 else ""}]
                if a["repite"]:
                    quedan.append({**a, "cuando": siguiente(c, a["repite"], ahora).timestamp()})
            if hay:
                self.d["avisos"] = quedan
                self._salva()
        return {"saltan": sale, "vigilando": self.vigilando}

    # ------------------------------------------------------------ vigías
    def vigilar(self, donde, si="", carpeta=None):
        """Una página web (cada media hora) o una carpeta de este PC."""
        v = {"id": uuid.uuid4().hex[:8], "que": "carpeta" if carpeta else "web", "donde": str(carpeta) if carpeta else direccion_publica(donde), "si": si.strip()[:100], "vista": "", "fallo": "", "toca": 0}
        v["huella"] = self._mira(v)
        with self.cerrojo:
            if len(self.d["vigias"]) >= 20:
                raise Error("Ya vigilo veinte cosas. Quita alguna.")
            self.d["vigias"].append(v)
            self._salva()
        return {"donde": v["donde"], "ya": bool(si and v["huella"] == "sí")}

    def _mira(self, v):
        if v["que"] == "carpeta":
            try:
                return sorted(x.name for x in os.scandir(v["donde"]) if not x.name.startswith(("~$", ".")) and not x.name.lower().endswith((".tmp", ".crdownload", ".part", ".ini")))
            except OSError:
                raise Error("No puedo abrir esa carpeta.")
        t = texto_web(self.bajar(v["donde"]))
        if v["si"]:
            return "sí" if llano(v["si"]) in llano(t) else "no"
        # los números sueltos (visitas, hora, contadores) cambian solos: no cuentan
        return hashlib.sha256(re.sub(r"\d+", "", llano(t)).encode()).hexdigest()

    def ronda(self):
        """Un paseo por lo que haya que mirar. Se llama desde su propio hilo."""
        ahora = time.time()
        with self.cerrojo:
            l = [dict(v) for v in self.d["vigias"] if v["toca"] <= ahora]
        for v in l:
            self.vigilando, dice = True, ""
            try:
                n, antes = self._mira(v), v["huella"]
                if v["que"] == "carpeta":
                    nuevos = [x for x in n if x not in set(antes)]
                    if nuevos:
                        dice = "En la carpeta %s hay %s." % (os.path.basename(v["donde"]), "algo nuevo: " + nuevos[0] if len(nuevos) == 1 else "%d archivos nuevos" % len(nuevos))
                elif v["si"]:
                    dice = "Ya sale «%s» en %s." % (v["si"], urllib.parse.urlsplit(v["donde"]).hostname) if n == "sí" and antes != "sí" else ""
                elif n != antes:
                    dice = "Ha cambiado la página %s." % urllib.parse.urlsplit(v["donde"]).hostname
                v.update(huella=n, fallo="")
            except Error as e:
                v["fallo"] = str(e)
            v.update(toca=time.time() + (CADA_CARPETA if v["que"] == "carpeta" else CADA_WEB), vista=dt.datetime.now().strftime("%d/%m %H:%M"))
            with self.cerrojo:
                if any(x["id"] == v["id"] for x in self.d["vigias"]):
                    self.d["vigias"] = [v if x["id"] == v["id"] else x for x in self.d["vigias"]]
                    if dice:
                        self.saltan.append({"texto": dice, "accion": "", "tarde": "", "web": v["donde"] if v["que"] == "web" else ""})
                    if v["que"] == "web" or dice:
                        self._salva()
        self.vigilando = False

    def velar(self):
        def f():
            while True:
                try:
                    self.ronda()
                except Exception:                            # un fallo suelto no deja la torre vacía
                    self.vigilando = False
                time.sleep(10)
        threading.Thread(target=f, daemon=True).start()
