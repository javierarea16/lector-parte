"""La web de la unidad (web/), solo para leer: tus servicios, quién está de qué, la cantina, los vehículos y lo que caduca.
La contraseña se usa una vez para entrar y no se guarda; el pase de entrada y los datos se guardan cifrados por Windows.
Se contesta aquí, sin ninguna IA: los nombres no salen a internet. Al servidor solo se le piden «entrar», «datos» y «salir»."""
import concurrent.futures
import datetime as dt
import difflib
import hashlib
import json
import re
import threading
import time
from pathlib import Path

import avisos
from avisos import llano

VALE = 600                                                   # segundos que se da por bueno lo ya traído
ESPERA = 4
SECCIONES = ("web", "cantina", "vehiculos")
QUEDA = {"web": ("hoy", "yo", "gs", "ficha", "tipos", "festivos", "ordenanza", "servicios", "eventos", "personas"),
         "cantina": ("hoy", "cuenta", "proximoCobro"), "vehiculos": ("hoy", "vehiculos", "fallos", "prestamos", "material")}
INICIO = re.compile(r"^(?:y )?(?:(?:dime|ensename|mira|sabes|me dices|a ver) )?(?:a |en |de |hasta )?(?:que|quien|quienes|cuando|cuant[oa]s?|cual|cuales|como|donde|tengo|tenemos|estoy|estamos|debo|hay|esta|queda|quedan|me (?:toca|queda|quedan|caduca)|"
                    r"(?:el |los |las |la |mis? )?(?:proxim[oa]s?|servicios?|guardias?|cantina|saldo|vehiculos|caducidades|festivos?|eventos|lista de ordenanza|ordenanza|itv|ap|dias libres))\b")
SEGUIDO = 900                                                # segundos en los que «¿y mañana?» sigue con la pregunta de antes
CUANDO = re.compile(r"\b(?:pasado manana|manana|hoy|(?:el |este |proximo )*(?:fin de semana|finde)(?: que viene)?|(?:la |esta |de |toda |proxima )*semana(?: que viene| proxima)?|(?:el |este |del |proximo )*mes(?: que viene)?|"
                    r"(?:el |dia )*\d{1,2}(?: de (?:%s))?|(?:el |este )?(?:%s)(?: que viene)?)\b" % ("|".join(avisos.MESES), "|".join(avisos.DIAS)))
OTRO = re.compile(r"(?:y )?(?:(?:el|la|los|las|de|en|para|a) )*(?:siguientes?|que vienen?|proxim[oa]s?|otr[oa]|despues)(?: (?:dia|semana|mes))?")
TODOS = re.compile(r"(?:y )?(?:(?:dime|ensename|mira|sabes|me dices|a ver) )?(?:(?:que|cual|cuales|cuantos) (?:son )?(?:los )?(?:servicios?|guardias?)(?: de \w+)? (?:hay|son|estan|tenemos|se hacen|salen|toca|tocan)\b|(?:los |las )?(?:servicios|guardias) (?:de|para|del|que hay)\b|(?:los |las )?(?:servicios|guardias)$)")
PALABRAS = ("manana", "semana", "siguiente", "servicio", "servicios", "guardia", "guardias", "quien", "quienes", "cuando", "vacaciones", "proxima", "festivo", *avisos.DIAS)
N = {i + 1: m for i, m in enumerate(avisos.MESES)}


Error = avisos.Error


def direccion(base):
    """La misma que usa la página: está en web/config.js."""
    try:
        m = re.search(r'"(https://script\.google\.com/[^"]+/exec)"', (Path(base) / "web" / "config.js").read_text("utf-8"))
    except OSError:
        m = None
    return m[1] if m else ""


def huella(clave, sal):
    return sal + ":" + hashlib.pbkdf2_hmac("sha256", clave.strip().upper().encode(), bytes.fromhex(sal), 200000, 32).hex()


def _f(iso):
    return dt.date.fromisoformat(str(iso)[:10])


def _eur(x):
    e, c = divmod(round(abs(x) * 100), 100)
    return "%d euro%s" % (e, "" if e == 1 else "s") + (" con %d" % c if c else "") if e else "%d céntimos" % c


def _y(l):
    l = [str(x) for x in l]
    return ", ".join(l[:-1]) + " y " + l[-1] if len(l) > 1 else "".join(l)


def _dicho(d, hoy):
    n = (d - hoy).days
    return {0: "hoy", 1: "mañana", -1: "ayer"}.get(n) or "el %s%s" % (avisos.DICHOS[d.weekday()], "" if 1 < n < 7 else " %d de %s" % (d.day, N[d.month]))


def _may(t):
    return t[:1].upper() + t[1:]


def _dentro(que, l):
    """¿Están esas palabras, enteras y seguidas, en la frase?"""
    return bool(que) and re.search(r"(?<!\w)" + re.escape(que) + r"(?!\w)", l) is not None


def dias(l, hoy):
    """El día o los días de los que habla la frase: (desde, hasta, cómo se dice), o None si no dice ninguno."""
    if "pasado manana" in l:
        d = hoy + dt.timedelta(2)
        return d, d, "pasado mañana"
    if re.search(r"\bmanana\b", l) and not re.search(r"\b(?:por|de) la manana\b", l):
        d = hoy + dt.timedelta(1)
        return d, d, "mañana"
    if re.search(r"\bhoy\b", l):
        return hoy, hoy, "hoy"
    lunes = hoy - dt.timedelta(hoy.weekday())
    if re.search(r"fin de semana|finde", l):
        s = lunes + dt.timedelta(12 if "que viene" in l or "proximo" in l else 5)
        return max(s, hoy), s + dt.timedelta(1), "el fin de semana"
    if re.search(r"semana que viene|proxima semana|semana proxima", l):
        return lunes + dt.timedelta(7), lunes + dt.timedelta(13), "la semana que viene"
    if re.search(r"\bsemana\b", l):
        return hoy, lunes + dt.timedelta(6), "esta semana"
    if re.search(r"mes que viene|proximo mes", l):
        a = (hoy.replace(day=1) + dt.timedelta(32)).replace(day=1)
        return a, (a + dt.timedelta(32)).replace(day=1) - dt.timedelta(1), "el mes que viene"
    if re.search(r"\b(?:este|del) mes\b", l):
        return hoy, (hoy.replace(day=1) + dt.timedelta(32)).replace(day=1) - dt.timedelta(1), "este mes"
    if m := re.search(r"\b(?:el|dia) (\d{1,2})(?: de (%s))?\b" % "|".join(N.values()), l):
        for i in range(0, 400):
            d = hoy + dt.timedelta(i)
            if d.day == int(m[1]) and (not m[2] or N[d.month] == m[2]):
                return d, d, "el %d de %s" % (d.day, N[d.month])
        return None
    if m := re.search(r"\b(" + "|".join(avisos.DIAS) + r")\b", l):
        i = avisos.DIAS.index(m[1])
        d = hoy + dt.timedelta(((i - hoy.weekday()) % 7) or (7 if "que viene" in l else 0))
        return d, d, "el " + avisos.DICHOS[i]
    return None


def tramos(ss):
    """[(fecha, código)] → [[código, primer día, último]]: junta los días seguidos con lo mismo."""
    out = []
    for f, c in sorted(ss):
        d = _f(f)
        u = next((t for t in out if t[0] == c and t[2] == d - dt.timedelta(1)), None)
        if u:
            u[2] = d
        else:
            out.append([c, d, d])
    return out


class WebUnica:
    def __init__(self, url, pedir, archivo, cifra, hoy=dt.date.today):
        self.url, self.pedir, self.f, self.cifra, self.hoy = url, pedir, archivo, cifra, hoy
        self.token, self.motivo, self.viejo, self.candados = "", "", {}, {s: threading.Lock() for s in SECCIONES}
        self.guarda = threading.Lock()
        self.antes, self.pone = None, None                   # la última pregunta de días (cuándo, frase, días), para «¿y la siguiente?»; los días ya sabidos de esta
        try:
            self.d = json.loads(cifra(archivo.read_bytes(), False))
        except (OSError, ValueError):
            self.d = {}

    # ------------------------------------------------------------ hablar con la web
    def _llama(self, **d):
        if not self.url:
            raise Error("No encuentro la dirección de tu web.")
        try:
            r = self.pedir(self.url, d, {"Content-Type": "text/plain;charset=utf-8"}, 25)
        except (OSError, ValueError):
            raise Error("No he podido entrar en tu web. Mira si hay internet.") from None
        if not isinstance(r, dict) or not r.get("ok"):
            e = str((r or {}).get("error") or "") if isinstance(r, dict) else ""
            raise Error("Tu entrada en la web ha caducado. Vuelve a conectarla en Ajustes." if e == "SESION" else e or "Tu web no ha contestado bien.")
        return r.get("datos") or {}

    def entrar(self, usuario, clave):
        """→ {pase, nombre}. La contraseña no se guarda."""
        usuario = usuario.strip().lower()
        if not usuario or not clave.strip():
            raise Error("Pon tu usuario y tu contraseña de la web.")
        r = self._llama(accion="entrar", usuario=usuario, clave=clave)
        if not r.get("token") and re.fullmatch(r"[0-9a-f]{32}", str(r.get("sal", ""))):      # es la contraseña de Control de Accesos: la web pide su huella
            r = self._llama(accion="entrar", usuario=usuario, clave=clave, huella=huella(clave, r["sal"]))
        if not r.get("token"):
            raise Error("Tu web no me ha dejado entrar.")
        antes, self.token = self.token, r["token"]
        self.d, self.viejo = {}, {}
        try:
            yo = self.trae("web", True).get("yo") or {}
        except Error:
            self.token = antes
            raise
        return {"pase": r["token"], "nombre": yo.get("nombre") or usuario}

    def salir(self):
        t, self.token = self.token, ""
        with self.guarda:
            self.d, self.viejo = {}, {}
            self.f.unlink(missing_ok=True)
        if t:
            try:
                self._llama(accion="salir", token=t)
            except Error:
                pass                                         # sin internet el pase se queda en la web hasta que caduque, pero aquí ya no está

    def trae(self, sec, ya=False):
        """Los datos de una sección. Si no se puede entrar, los últimos, y self.viejo dice de cuándo son."""
        if not self.token:
            raise Error("Conecta antes tu web en Ajustes.")
        x = self.d.get(sec)
        if ya or not x:
            return self._renueva(sec, x)
        edad = time.time() - x["cuando"]
        if 0 <= edad < VALE and x["que"].get("hoy") == self.hoy().isoformat():
            return x["que"]
        # la web tarda a veces más de diez segundos en despertar: con datos ya aquí no se hace esperar tanto
        r = []
        h = threading.Thread(target=lambda: r.append(self._renueva(sec, x)), daemon=True)
        h.start()
        h.join(ESPERA)
        if r:
            return r[0]
        if edad > 3600 or edad < 0:
            self.viejo[sec], self.motivo = dt.datetime.fromtimestamp(x["cuando"]), "Tu web está tardando"
        return x["que"]

    def _renueva(self, sec, x):
        with self.candados[sec]:
            y, t = self.d.get(sec), self.token
            if y is not x and y:                             # otro lo acaba de traer
                return y["que"]
            try:
                r = self._llama(accion="datos", sec=sec, token=t)
            except Error as e:
                if not x:
                    raise
                self.viejo[sec] = dt.datetime.fromtimestamp(x["cuando"])
                self.motivo = "Tu entrada en la web ha caducado, vuelve a conectarla en Ajustes" if "caducado" in str(e) else "No he podido entrar ahora en la web"
                return x["que"]
            r = {k: r[k] for k in QUEDA[sec] if k in r}
            if "cuenta" in r:
                r["cuenta"] = {"saldo": (r["cuenta"] or {}).get("saldo") or 0}
            if "yo" in r:
                r["yo"] = {k: (r["yo"] or {}).get(k) for k in ("id", "nombre")}
            with self.guarda:
                if self.token != t:                          # se ha desconectado mientras llegaba
                    raise Error("Conecta antes tu web en Ajustes.")
                self.viejo.pop(sec, None)
                self.d[sec] = {"cuando": time.time(), "que": r}
                try:
                    self.f.parent.mkdir(parents=True, exist_ok=True)
                    tmp = self.f.with_suffix(".tmp")
                    tmp.write_bytes(self.cifra(json.dumps(self.d, ensure_ascii=False).encode(), True))
                    tmp.replace(self.f)
                except OSError:
                    pass
            return r

    def todo(self):
        """Las tres a la vez. Lo que falle o no se pueda ver se queda sin poner."""
        def una(s):
            try:
                return s, self.trae(s)
            except Error:
                return s, None
        with concurrent.futures.ThreadPoolExecutor(3) as p:
            return dict(p.map(una, SECCIONES))

    def calentar(self):
        if self.token:
            threading.Thread(target=self.todo, daemon=True).start()

    def _de_cuando(self, sec):
        c = self.viejo.get(sec)
        if not c:
            return ""
        return " %s: esto es lo que vi %s a las %d:%02d." % (self.motivo, _dicho(c.date(), self.hoy()), c.hour, c.minute)

    # ------------------------------------------------------------ contestar
    def contestar(self, frase):
        """→ {di, titulo?, lista?}, o None si la pregunta no va de la web."""
        l = re.sub(r"[^\w ]", " ", llano(frase))
        l = re.sub(r"\s+", " ", l).strip()
        if not self.token or len(l) > 130:
            return None
        l, self.pone = self._sigue(self._bien(l)), None
        if isinstance(l, tuple):
            l, self.pone = l
        if not INICIO.match(l):
            return None
        for sec, f in (("cantina", self._cantina), ("vehiculos", self._vehiculos), ("web", self._caduca), ("web", self._libres), ("web", self._fiestas), ("web", self._ordenanza), ("web", self._servicios)):
            r = f(l)
            if r:
                if f in (self._fiestas, self._ordenanza, self._servicios):
                    self.antes = (time.monotonic(), l, self._dias(l))
                r = {"di": r} if isinstance(r, str) else r
                r["di"] = re.sub(r"\.\.+$", ".", r["di"]) + self._de_cuando(sec)
                return r
        return None

    def _bien(self, l):
        """Con las erratas de las palabras que importan arregladas («mañama», «servico»). Los nombres de la gente no se tocan."""
        suyos = {w for p in self._guardadas() for w in re.findall(r"\w+", llano((p.get("nombre") or "") + " " + (p.get("alias") or "")))}
        def una(w):
            if len(w) < 5 or w in PALABRAS or w in suyos or w in ("cuanto", "cuantos", "cuanta", "cuantas", "quiere", "quieren", "semanas", "servido", "manzana", "proximo", "proximos", "festivos", "domingos", "sabados"):
                return w
            x = difflib.get_close_matches(w, PALABRAS, 1, .82)
            return x[0] if x and abs(len(x[0]) - len(w)) < 2 else w
        return " ".join(una(w) for w in l.split())

    def _sigue(self, l):
        """«¿y la siguiente?», «mañana», «¿y de puerta?», «¿y Pérez?»: lo de antes, cambiando eso. → frase, o (frase, días)."""
        if not self.antes or time.monotonic() - self.antes[0] > SEGUIDO or len(l) > 45:
            return l
        _, vieja, c = self.antes
        sin = re.sub(r"\s+", " ", CUANDO.sub(" ", vieja)).strip()
        sin = re.sub(r"(?: (?:de|para|en|el|la|los|a))+$", "", sin)
        hoy = self.hoy()
        if OTRO.fullmatch(l):
            a, b, _ = c or (hoy, hoy, "")
            if "semana" in l and a == b:
                a, b = hoy - dt.timedelta(hoy.weekday()), hoy + dt.timedelta(6 - hoy.weekday())
            if a == b:
                d = a + dt.timedelta(1)
                return sin, (d, d, _dicho(d, hoy))
            if (b - a).days > 6 and b.day > 27 or "mes" in l:
                a = b + dt.timedelta(1) if b.day > 27 else (a.replace(day=1) + dt.timedelta(32)).replace(day=1)
                return sin, (a, (a + dt.timedelta(32)).replace(day=1) - dt.timedelta(1), "en " + N[a.month])
            a = b + dt.timedelta(1 if b.weekday() == 6 else 7 - b.weekday())
            return sin, (a, a + dt.timedelta(6), "la semana que viene" if 0 < (a - hoy).days <= 7 else "la semana del %d de %s" % (a.day, N[a.month]))
        if CUANDO.search(l) and re.fullmatch(r"(?:(?:y|a|en|para|de|el|la|los|pero|digo|no) ?)*", re.sub(r"\s+", " ", CUANDO.sub(" ", l)).strip()):
            return sin + " " + l
        m = re.fullmatch(r"y (?:(?:el|la|los|las|de|a|en|quien|esta) )*(.+)", l)
        if m and not CUANDO.search(l):
            d = (self.d.get("web") or {}).get("que", {})
            if self._codigos(m[1], d):
                return ("quien esta de " + m[1], c) if c else "quien esta de " + m[1]
            if self._gente(m[1], self._guardadas()):
                return ("que tiene " + m[1], c) if c else "que tiene " + m[1]
        return l

    def _dias(self, l):
        return self.pone or dias(l, self.hoy())

    def _vacio(self, d, c):
        """Por qué puede que no salga nadie: no hay datos de estos días, o están puestos en otra cosa."""
        ss = [s for s in d.get("servicios") or [] if s[3]]
        if not any(abs((_f(s[1]) - c[0]).days) <= 7 for s in ss):
            t = str((d.get("gs") or {}).get("t") or "")[:10]
            return " De hecho, en la web no hay ningún servicio puesto por esas fechas. Lo último que llegó de Gestión de servicios es %s: vuelve a mandarlo desde allí, con «Enviar a la web»." % ("de " + _dicho(_f(t), self.hoy()).replace("el ", "", 1) if (self.hoy() - _f(t)).days < 2 else "del %d de %s" % (_f(t).day, N[_f(t).month]))
        o = list(dict.fromkeys(s[3] for s in ss if c[0] <= _f(s[1]) <= c[1]))
        return " Sí hay gente puesta en " + _y(o[:6]) + "." if o else ""

    def _cantina(self, l):
        if not (re.search(r"\bcantina\b", l) and re.search(r"\b(?:debo|deuda|cuenta|saldo|bote|cuanto|pagar|cobr\w+|cantina$)", l) or re.fullmatch(r"(?:cuanto )?(?:dinero )?debo(?: yo)?|(?:cuanto|que) (?:bote|saldo) (?:tengo|me queda)", l)):
            return None
        d = self.trae("cantina")
        s = float((d.get("cuenta") or {}).get("saldo") or 0)
        if s > .004:
            c = d.get("proximoCobro")
            return "En la cantina debes " + _eur(s) + "." + (" El próximo cobro es " + _dicho(_f(c), self.hoy()) + "." if c else "")
        return "En la cantina tienes " + _eur(s) + " de bote." if s < -.004 else "En la cantina estás al día, no debes nada."

    # vehículos
    def _coche(self, v):
        return v["nombre"] + (" (" + v["matricula"] + ")" if v.get("matricula") else "")

    def _vehiculos(self, l):
        general = re.search(r"\b(?:vehiculos?|coches|furgonetas|furgones|camiones|motos|itvs?|2404)\b", l)
        guardados = (self.d.get("vehiculos") or {}).get("que", {}).get("vehiculos", [])
        def suyo(vs):
            return [v for v in vs if _dentro(llano(v["nombre"]), l) or v.get("matricula") and re.sub(r"\W", "", llano(v["matricula"])) in l.replace(" ", "")]
        if not general and not (re.match(r"(?:y )?(?:como|donde|que le pasa|esta)\b", l) and suyo(guardados)):
            return None
        d, hoy = self.trae("vehiculos"), self.hoy()
        vs = d.get("vehiculos") or []
        malos = [x for x in d.get("fallos") or [] if not x.get("resuelto")]
        def fallos(v):
            return [x["descripcion"] for x in malos if x["vehId"] == v["id"]]
        x = suyo(vs)
        if x:
            t = []
            for v in x[:3]:
                f = fallos(v)
                t.append(self._coche(v) + " está " + llano(v["estado"]) + (", en " + v["ubicacion"].lower() if v.get("ubicacion") else "") + "." + (" Tiene pendiente: " + "; ".join(f[:4]) + "." if f else "") +
                         (" " + self._itv(v, hoy) if v.get("itv") else "") + (" El 2404 está en " + v["doc2404"].lower() + "." if v.get("doc2404") and v["doc2404"] != "DENTRO DE LA CARPETA" else ""))
            return " ".join(t)
        if not vs:
            return "En tu web no hay vehículos apuntados."
        if re.search(r"\bitvs?\b", l):
            c = sorted((v for v in vs if v.get("itv") and (_f(v["itv"]) - hoy).days <= 60), key=lambda v: v["itv"])
            if not c:
                return "Ningún vehículo tiene que pasar la ITV en los próximos dos meses."
            return {"di": " ".join(self._coche(v) + ": " + self._itv(v, hoy) for v in c[:4]) + (" Y %d más." % (len(c) - 4) if len(c) > 4 else ""), "titulo": "ITV", "lista": [[self._coche(v), self._itv(v, hoy)] for v in c]}
        if "2404" in l:
            c = [v for v in vs if v.get("doc2404") and v["doc2404"] != "DENTRO DE LA CARPETA"]
            return "; ".join(self._coche(v) + ", en " + v["doc2404"].lower() for v in c) + "." if c else "Todos los 2404 están en su carpeta."
        if re.search(r"prestad|prestamo|fuera de la secc", l):
            c = [p for p in d.get("prestamos") or [] if not p.get("hasta") and p.get("clase") == "v"]
            n = {v["id"]: self._coche(v) for v in vs}
            return "; ".join(_may(n.get(p["refId"], "un vehículo")) + ", a " + p.get("unidad", "otra unidad") + (", vuelve " + _dicho(_f(p["prevista"]), hoy) if p.get("prevista") else "") for p in c) + "." if c else "No hay vehículos prestados."
        c = [v for v in vs if v["estado"] != "OPERATIVO"]
        di = "Hay %d de %d vehículos operativos." % (len(vs) - len(c), len(vs))
        if not c:
            return "Los %d vehículos están operativos." % len(vs) if len(vs) > 1 else "El vehículo está operativo."
        return {"di": di + " Fallan: " + "; ".join(self._coche(v) + ", " + llano(v["estado"]) + (", " + fallos(v)[0] if fallos(v) else "") for v in c[:5]) + (", y %d más" % (len(c) - 5) if len(c) > 5 else "") + ".",
                "titulo": "Vehículos que fallan", "lista": [[self._coche(v), v["estado"].capitalize() + (": " + "; ".join(fallos(v)) if fallos(v) else "")] for v in c]}

    @staticmethod
    def _itv(v, hoy):
        f = _f(v["itv"])
        return ("La ITV caducó el %d de %s." if f < hoy else "La ITV vence el %d de %s.") % (f.day, N[f.month] + (" de %d" % f.year if f.year != hoy.year else ""))

    # personas
    @staticmethod
    def _mote(p):
        return p.get("alias") or p.get("nombre") or "?"

    def _gente(self, l, ps):
        """De quién habla la frase: por el nombre corto entero, o por un apellido o nombre."""
        x = [p for p in ps if _dentro(llano(p.get("alias") or ""), l) or _dentro(llano(p.get("nombre") or ""), l)]
        if x:
            return x
        w = {y for y in l.split() if len(y) > 3} - {"tiene", "esta", "servicio", "servicios", "manana", "semana", "viene", "cuando", "quien", "quienes", "donde", "cuantos", "quedan", "caduca", "dias", *avisos.DIAS}
        p = [(len(w & set(re.findall(r"\w+", llano((q.get("nombre") or "") + " " + (q.get("alias") or ""))))), q) for q in ps]
        m = max((n for n, _ in p), default=0)
        return [q for n, q in p if n == m] if m else []

    def _guardadas(self):
        return (self.d.get("web") or {}).get("que", {}).get("personas") or []

    def _quien(self, l, d):
        """→ (ficha, si es la suya) o un texto si no se puede saber."""
        yo = re.search(r"\b(?:me|mi|mis|tengo|yo|estoy|entro|libro|salgo)\b", l)
        x = [] if yo else self._gente(l, d.get("personas") or [])
        if len(x) > 1:
            return "¿De quién? Hay %d: " % len(x) + _y(self._mote(p) for p in x[:6]) + "."
        if x:
            return x[0], False
        if not d.get("ficha"):
            return "Tu usuario de la web no está unido a tu ficha. Se une en la web, en «Usuarios»." if (d.get("gs") or {}).get("t") else "En tu web todavía no están los datos de Gestión de servicios."
        return d["ficha"], True

    def _vence(self, p, dias_, suyo=True):
        hoy, out = self.hoy(), []
        for n, f in p.get("caduca") or []:
            if f and (_f(f) - hoy).days <= dias_:
                out.append((_f(f), n + (" caducó " if _f(f) < hoy else " caduca ") + _dicho(_f(f), hoy)))
        for a in (p.get("dias") or {}).get("ap") or []:
            f = dt.date(int(a[0]) + 1, 1, 31)
            if a[1] > 0 and 0 <= (f - hoy).days <= dias_:
                out.append((f, "%d AP de %s caduca%s el 31 de enero" % (a[1], a[0], "" if a[1] == 1 else "n")))
        return [t for _, t in sorted(out)]

    def _caduca(self, l):
        if not re.search(r"\bcaduc", l):
            return None
        d = self.trae("web")
        if re.search(r"\b(?:quien|quienes|alguien|la gente|todos)\b", l):
            if not any("caduca" in p for p in d.get("personas") or []):
                return "Tu usuario de la web no puede ver las fichas de los demás, o todavía no hay datos."
            x = [(p, self._vence(p, 90)) for p in d["personas"]]
            x = [(self._mote(p), v) for p, v in x if v]
            if not x:
                return "A nadie le caduca nada en los próximos tres meses."
            return {"di": "En los próximos tres meses %s: " % ("le caduca algo a una persona" if len(x) == 1 else "les caduca algo a %d personas" % len(x)) + "; ".join(n + ", " + v[0] for n, v in x[:4]) + (", y más" if len(x) > 4 else "") + ".",
                    "titulo": "Caducidades", "lista": [[n, "; ".join(v)] for n, v in x]}
        q = self._quien(l, d)
        if isinstance(q, str):
            return q
        p, mio = q
        v = self._vence(p, 90)
        return ("" if mio else self._mote(p) + ": ") + ("; ".join(v) + "." if v else ("No te" if mio else "no le") + " caduca nada en los próximos tres meses.")

    def _libres(self, l):
        if not re.search(r"\bqueda[n]?\b", l) or not re.search(r"\b(?:ap|aps|dias|vacaciones|asuntos|permisos?|libres?)\b", l):
            return None
        d = self.trae("web")
        q = self._quien(l, d)
        if isinstance(q, str):
            return q
        p, mio = q
        x = p.get("dias") or {}
        ap = ["%d AP de %s" % (a[1], a[0]) for a in x.get("ap") or [] if a[1] > 0]
        o = ["%s de %s" % (a[1], a[0].lower()) for a in x.get("otros") or [] if a[1]]
        if re.search(r"\baps?\b|asuntos", l):
            o = []
        elif "vacaciones" in l:
            ap, o = [], [y for y in o if "vacacion" in llano(y)]
        t = ap + o
        return ("" if mio else self._mote(p) + ": ") + (("te" if mio else "le") + " quedan " + _y(t) if t else ("no te" if mio else "no le") + " queda ninguno").replace("te ", "Te ", 1 if mio and t else 0).replace("no te", "No te", 1 if mio else 0) + "."

    def _fiestas(self, l):
        hoy = self.hoy()
        if re.search(r"\bfestivos?\b|\bfiesta\b", l):
            c = self._dias(l)
            x = [f for f in self.trae("web").get("festivos") or [] if (c[0] <= _f(f[0]) <= c[1] if c else _f(f[0]) >= hoy)]
            if c and not x:
                return _may(c[2]) + " no hay ningún festivo apuntado."
            return ("El próximo festivo es " if not c else "Festivo ") + _dicho(_f(x[0][0]), hoy) + ", " + x[0][1] + "." if x else "No hay más festivos apuntados en la web."
        if re.search(r"\beventos?\b", l):
            d = self.trae("web")
            if "eventos" not in d:
                return "Tu usuario de la web no puede ver los eventos."
            c = self._dias(l) or (hoy, hoy + dt.timedelta(60), "en los próximos dos meses")
            x = sorted((e for e in d["eventos"] if _f(e[2]) <= c[1] and _f(e[3] or e[2]) >= c[0]), key=lambda e: e[2])
            return "; ".join(e[0] + ", " + _dicho(_f(e[2]), hoy) + (" hasta " + _dicho(_f(e[3]), hoy) if e[3] and e[3] != e[2] else "") for e in x[:6]) + "." if x else _may(c[2]) + " no hay eventos apuntados en la web."
        return None

    def _ordenanza(self, l):
        if "ordenanza" not in l or re.match(r"quien(?:es)? (?:es|esta|entra)", l):
            return None
        o = self.trae("web").get("ordenanza")
        if not o:
            return None
        c = self._dias(l)
        x = next((y for y in o if c and y["fecha"] == c[0].isoformat()), None if c else o[-1])
        if not x:
            return "De ese día no hay lista de ordenanza en la web."
        g = [[(a[0] + " " + a[1]).strip(), _y(a[2]) if isinstance(a[2], list) else str(a[2] or "")] for a in x["lista"]]
        return {"di": "La lista de ordenanza de %s tiene %d persona%s. Te la enseño." % (_dicho(_f(x["fecha"]), self.hoy()), len(g), "" if len(g) == 1 else "s"), "titulo": "Lista de ordenanza", "lista": g}

    # servicios
    def _grupo(self, c, d):
        return next((llano(t[1]) for t in d.get("tipos") or [] if llano(t[0]) == llano(c)), "")

    def _codigos(self, l, d):
        """De qué servicio habla: «de puerta», «de estado mayor», «de vacaciones»."""
        cs = list(dict.fromkeys([t[0] for t in d.get("tipos") or []] + [s[3] for s in d.get("servicios") or [] if s[3]]))
        x = [c for c in cs if _dentro(llano(c), l)]
        if x:
            m = max(len(c) for c in x)
            return [c for c in x if len(c) == m]
        w = [y.rstrip("s") for y in l.split() if len(y) > 3 and y not in ("esta", "estan", "quien", "servicio", "entra", "entran", "tiene", *avisos.DIAS)]
        return [c for c in cs if any(z.rstrip("s") in w for z in llano(c).split() if len(z) > 3)]

    def _hasta(self, d, c):
        f = (d.get("gs") or {}).get("d2")
        return "En la web solo hay servicios puestos hasta el %d de %s." % (_f(f).day, N[_f(f).month]) if f and c[0] > _f(f) else ""

    def _dice(self, ts, c):
        """[[código, desde, hasta]] → texto. En un solo día sobra decir el día."""
        hoy = self.hoy()
        if c[0] == c[1]:
            return _y(t[0] for t in ts)
        return "; ".join(t[0] + ", " + (_dicho(t[1], hoy) if t[1] == t[2] else "de %s a %s" % (_dicho(max(t[1], c[0]), hoy).replace("el ", "", 1), _dicho(t[2], hoy).replace("el ", "", 1))) for t in ts[:8])

    def _servicios(self, l):
        hoy = self.hoy()
        quien = re.match(r"(?:y )?(?:(?:dime|ensename|mira|sabes|me dices|a ver) )?(?:a )?quien(?:es)? (?:es(?:ta|tan)?|entran?|hay|van?|le toca|tienen?|trabajan?|sale[n]?|libran?|falta[n]?)\b", l)
        todos = not re.search(r"\b(?:me|mi|mis|tengo|yo|estoy)\b", l) and TODOS.match(l) and not self._gente(l, self._guardadas())
        serv = re.search(r"\b(?:servicios?|guardias?|entro|libro)\b|\bme toca\b", l)
        otro = re.search(r"\b(?:que (?:tiene|le toca|hace)|donde esta|cuando (?:entra|libra|tiene))\b", l) and not re.search(r"\b(?:pendiente|correos?|telefono|debe|cumple\w*|archivos?|carpeta)\b", l) and self._gente(l, self._guardadas())
        if not quien and not otro and not (serv and not re.search(r"\b(?:gestion de|windows|ordenador|internet|google|correo)\b", l)):
            return None
        d = self.trae("web")
        c = self._dias(l)
        quien = quien or todos and "servicios" in d
        if quien:
            cods = self._codigos(l, d)
            if not cods and not (serv or c and re.search(r"quien(?:es)? (?:hay|entran?|trabajan?|esta|estan)(?: de servicio)? (?:hoy|manana|pasado|el)\b", l)):
                return None                                  # «¿quién es Pérez?», «¿quién tiene mi informe?»: no va de esto
            if not (d.get("gs") or {}).get("t"):
                return "En tu web todavía no están los datos de Gestión de servicios."
            if "servicios" not in d:
                return "Tu usuario de la web no puede ver los servicios de los demás."
            c = c or (hoy, hoy, "hoy")
            if h := self._hasta(d, c):
                return h
            n = {p["id"]: self._mote(p) for p in d.get("personas") or []}
            g = {}
            for s in d["servicios"]:
                if s[3] and s[0] in n and c[0] <= _f(s[1]) <= c[1] and (s[3] in cods if cods else self._grupo(s[3], d) == "servicio" or not serv):
                    g.setdefault((s[1], s[3]), []).append(n[s[0]])
            if not g:
                return _may(c[2]) + " no hay nadie " + ("de " + _y(cods) if cods else "de servicio") + "." + ("" if cods else self._vacio(d, c))
            o = [t[0] for t in d.get("tipos") or []]
            k = sorted(g, key=lambda x: (x[0], o.index(x[1]) if x[1] in o else 999))
            un = c[0] == c[1]
            lista = [[x[1] if un else _may(_dicho(_f(x[0]), hoy)) + ", " + x[1], _y(g[x])] for x in k]
            tot = sum(len(v) for v in g.values())
            if len(cods) == 1 and un and tot <= 8:
                return _may(c[2]) + " de " + cods[0] + ": " + _y(g[k[0]]) + "."
            if tot <= 10:
                return {"di": _may(c[2]) + ": " + "; ".join(a + ", " + b for a, b in lista) + ".", "titulo": "Servicios", "lista": lista}
            return {"di": _may(c[2]) + (" hay %d personas puestas. Te las enseño." if un else " hay %d servicios puestos. Te los enseño, día por día.") % tot, "titulo": "Servicios, " + c[2], "lista": lista}
        if not (d.get("gs") or {}).get("t"):
            return "En tu web todavía no están los datos de Gestión de servicios."
        q = self._quien(l, d)
        if isinstance(q, str):
            return q
        p, mio = q
        if mio:
            ss = [(s[0], s[1]) for s in p.get("servicios") or []]
        elif "servicios" in d:
            ss = [(s[1], s[3]) for s in d["servicios"] if s[0] == p["id"] and s[3]]
        else:
            return "Tu usuario de la web no puede ver los servicios de los demás."
        a, tiene = "" if mio else self._mote(p) + ": ", "tienes" if mio else "tiene"
        if not c:                                            # «¿cuándo entro?»: el próximo de verdad, no un día libre
            ss = [s for s in ss if _f(s[0]) >= hoy]
            ts = tramos([s for s in ss if self._grupo(s[1], d) == "servicio"])[:3]
            if not ts:
                return (_may if mio else a.__add__)(("no tienes" if mio else "no tiene") + " más servicios puestos en la web.")
            return a + ("Tu próximo servicio es " if mio else "el próximo servicio es ") + ts[0][0] + ", " + _dicho(ts[0][1], hoy) + "." + (" Luego, " + self._dice(ts[1:], (hoy, hoy + dt.timedelta(999))) + "." if ts[1:] else "")
        if h := self._hasta(d, c):
            return h
        ts = tramos([s for s in ss if c[0] <= _f(s[0]) <= c[1]])
        return (a + c[2] if a else _may(c[2])) + (" %s " % tiene + self._dice(ts, c) if ts else " no %s nada puesto" % tiene) + "."

    # ------------------------------------------------------------ resumen y agenda
    def mio(self, desde, dias_=1):
        """Lo que tiene puesto en la web esos días, para la agenda; '' si no hay o no se puede saber."""
        try:
            d = self.trae("web")
        except Error:
            return ""
        c = (desde, desde + dt.timedelta(dias_ - 1))
        ts = tramos([(s[0], s[1]) for s in (d.get("ficha") or {}).get("servicios") or [] if c[0] <= _f(s[0]) <= c[1]])
        return "En los servicios tienes " + self._dice(ts, c) + "." + self._de_cuando("web") if ts else ""

    def para_resumen(self):
        """Lo suyo y lo que urge. Sin nombres de otros."""
        if not self.token:
            return ""
        x, hoy, t = self.todo(), self.hoy(), []
        f = (x["web"] or {}).get("ficha")
        if f:
            de = lambda d: _y(s[1] for s in f.get("servicios") or [] if s[0] == d.isoformat())
            a, b = de(hoy), de(hoy + dt.timedelta(1))
            if a or b:
                t.append(("Hoy tienes " + a if a else "Hoy no tienes servicio") + (", y mañana " + b if b else "") + ".")
            v = self._vence(f, 30)
            if v:
                t.append("Ojo: " + "; ".join(v[:3]) + ".")
        s = float(((x["cantina"] or {}).get("cuenta") or {}).get("saldo") or 0)
        if s > .004:
            t.append("En la cantina debes " + _eur(s) + ".")
        vs = (x["vehiculos"] or {}).get("vehiculos") or []
        m = [v for v in vs if v["estado"] != "OPERATIVO"]
        if m:
            t.append("Hay %d vehículo%s sin estar operativo%s: " % (len(m), *(("", "") if len(m) == 1 else ("s", "s"))) + _y([self._coche(v) for v in m[:3]] + (["%d más" % (len(m) - 3)] if len(m) > 3 else [])) + ".")
        i = [v for v in vs if v.get("itv") and (_f(v["itv"]) - hoy).days <= 15]
        if i:
            t.append(" ".join(self._coche(v) + ": " + self._itv(v, hoy) for v in i[:3]))
        r = " ".join(t)
        return r + (next((self._de_cuando(s) for s in SECCIONES if s in self.viejo), "") if r else "")
