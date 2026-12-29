"""Quién es quién y lo que hay apuntado en el calendario de Orión. Todo se guarda en este PC, en Datos/agenda.json.

De un contacto, a las IA de internet solo puede llegarles el nombre, el cargo, dónde trabaja y cómo escribirle, y solo si se le nombra
en lo que se pide. El teléfono, el correo y las notas no salen de aquí."""
import datetime as dt
import json
import os
import re
import threading
import urllib.parse
import uuid

from equipo import Error, llano

CAMPOS = {"nombre": 80, "cargo": 80, "trabajo": 120, "telefono": 40, "correo": 120, "trato": 300, "notas": 600}
SUELTAS = {"de", "del", "la", "el", "los", "las", "y", "don", "dona", "senor", "senora"}


def _dia(x):
    try:
        return dt.date.fromisoformat(str(x or "")[:10]).isoformat()
    except ValueError:
        raise Error("No entiendo ese día.")


def _hora(x):
    m = re.fullmatch(r"(\d{1,2}):(\d{2})(?::\d{2})?", str(x or "").strip())
    if not m:
        return ""
    h, mi = int(m[1]), int(m[2])
    if h > 23 or mi > 59:
        raise Error("No entiendo esa hora.")
    return "%d:%02d" % (h, mi)


class Agenda:
    def __init__(self, fichero):
        self.f, self.cerrojo = fichero, threading.RLock()
        self.d = {"contactos": [], "eventos": [], "asuntos": [], "dichas": {}}
        try:
            self.d.update(json.loads(fichero.read_text("utf-8")))
        except (OSError, ValueError):
            pass

    def _salva(self):
        self.f.parent.mkdir(parents=True, exist_ok=True)
        t = self.f.with_suffix(".tmp")
        t.write_text(json.dumps(self.d, ensure_ascii=False, indent=1), "utf-8")
        os.replace(t, self.f)

    # ------------------------------------------------------------ contactos
    def contactos(self):
        with self.cerrojo:
            return sorted((dict(c) for c in self.d["contactos"]), key=lambda c: llano(c["nombre"]))

    def guardar_contacto(self, c):
        """Con «id» cambia ese contacto entero. Sin él, si ya hay alguien con ese nombre, completa lo que faltaba y pone lo nuevo."""
        v = {k: re.sub(r"[ \t]+", " ", str(c.get(k) or "")).strip()[:n] for k, n in CAMPOS.items()}
        if not v["nombre"]:
            raise Error("Falta el nombre.")
        with self.cerrojo:
            l = self.d["contactos"]
            x = next((x for x in l if x["id"] == c.get("id")), None) if c.get("id") else None
            if x:
                x.update(v)
            else:
                x = next((x for x in l if llano(x["nombre"]) == llano(v["nombre"])), None)
                if x:
                    for k, y in v.items():
                        if k == "notas" and y and x.get(k) and llano(y) not in llano(x[k]):
                            y = (x[k] + ". " + y)[:CAMPOS[k]]
                        if y:
                            x[k] = y
                else:
                    if len(l) >= 2000:
                        raise Error("Hay demasiados contactos.")
                    x = {"id": uuid.uuid4().hex[:8], **v}
                    l.append(x)
            self._salva()
            return dict(x)

    def quitar(self, i):
        with self.cerrojo:
            for k in ("contactos", "eventos", "asuntos"):
                self.d[k] = [x for x in self.d[k] if x["id"] != i]
            self._salva()
        return {}

    def quien(self, frase):
        """Los contactos que se nombran en una frase, del más claro al menos. Un nombre de pila que tienen dos personas las devuelve a las dos."""
        l = set(re.findall(r"[a-z0-9]+", llano(frase))) - SUELTAS
        sale = []
        for c in self.contactos():
            p = [x for x in re.findall(r"[a-z0-9]+", llano(c["nombre"])) if x not in SUELTAS]
            n = sum(x in l for x in p if len(x) > 2)
            if n:
                sale.append((n / len(p), n, c))
        if not sale:
            return []
        tope = max(n for _, n, _ in sale)
        return [c for _, n, c in sorted(sale, key=lambda x: (-x[1], -x[0])) if n == tope][:5]

    # ------------------------------------------------------------ lo que me piden: queda abierto hasta que se contesta
    def asunto(self, a):
        """{quien, que, para (día, si lo hay), espero (lo que he pedido yo a otro)}. Lo mismo de la misma persona no se apunta dos veces mientras siga abierto."""
        que, quien = str(a.get("que") or "").strip().rstrip(".")[:200], str(a.get("quien") or "").strip()[:80]
        if not que:
            raise Error("Falta decir qué te piden.")
        para, espero = _dia(a["para"]) if a.get("para") else "", bool(a.get("espero"))
        with self.cerrojo:
            ya = next((x for x in self.d["asuntos"] if not x["hecho"] and bool(x.get("espero")) == espero and llano(x["quien"]) == llano(quien) and _parecido(x["que"], que) >= .6), None)
            if ya:
                ya["para"] = para or ya["para"]
            else:
                ya = {"id": uuid.uuid4().hex[:8], "quien": quien, "que": que, "dia": dt.date.today().isoformat(), "para": para, "hecho": "", "espero": espero}
                viejo = (dt.date.today() - dt.timedelta(days=500)).isoformat()
                self.d["asuntos"] = [x for x in self.d["asuntos"] if not x["hecho"] or x["hecho"] > viejo][-3000:] + [ya]
            self._salva()
            return dict(ya)

    def hecho(self, i, si=True):
        with self.cerrojo:
            for x in self.d["asuntos"]:
                if x["id"] == i:
                    x["hecho"] = dt.date.today().isoformat() if si else ""
            self._salva()
        return {"asuntos": self.abiertos()}

    def abiertos(self):
        with self.cerrojo:
            return sorted((dict(x) for x in self.d["asuntos"] if not x["hecho"]), key=lambda x: (x["para"] or "9999", x["dia"]))

    def historial(self, nombre, n=6):
        """Lo último que ha pedido alguien. Sirve para entender lo de ahora y para ver sus costumbres."""
        with self.cerrojo:
            return [dict(x) for x in self.d["asuntos"] if x["quien"] and llano(x["quien"]) == llano(nombre)][-n:]

    def costumbres(self):
        """Quién pide lo mismo una y otra vez, y qué día: tres veces por lo menos, y casi siempre en el mismo día de la semana o del mes."""
        out = []
        with self.cerrojo:
            l = [dict(x) for x in self.d["asuntos"] if x["quien"] and not x.get("espero")]
        for q in dict.fromkeys(llano(x["quien"]) for x in l):
            de, vistos = [x for x in l if llano(x["quien"]) == q], set()
            for x in reversed(de):
                g = [y for y in de if y["id"] not in vistos and _parecido(x["que"], y["que"]) >= .5]
                dias = [dt.date.fromisoformat(d) for d in dict.fromkeys(y["dia"] for y in g)]
                if x["id"] in vistos or len(dias) < 3:
                    continue
                vistos |= {y["id"] for y in g}
                for que, f in (("semana", dt.date.weekday), ("mes", lambda d: d.day)):
                    v = [f(d) for d in dias]
                    m = max(set(v), key=v.count)
                    if v.count(m) >= max(3, len(v) * .7):
                        out.append({"quien": x["quien"], "que": x["que"], "cada": que, "dia": m, "ultimo": max(dias).isoformat()})
                        break
        return out

    def iniciativa(self, hoy=None, solo_urge=False):
        """Lo que Orión propone sin que se lo pidan → la más urgente que no haya dicho hoy, o {}. No hace nada: solo pregunta."""
        hoy = hoy or dt.date.today()
        man, l = hoy + dt.timedelta(days=1), []
        de = lambda x: " de " + x["quien"] if x["quien"] else ""
        for x in self.abiertos():
            orden = "Prepárame la respuesta a %s sobre: %s" % (x["quien"] or "quien lo pidió", x["que"])
            if x.get("espero"):
                dias = (hoy - dt.date.fromisoformat(x["dia"])).days
                if dias >= 3 or (x["para"] and x["para"] < hoy.isoformat()):
                    l.append((2, "e" + x["id"], "Sigues esperando%s: %s. Han pasado %d días. ¿Te preparo un correo para recordárselo?" % (" de " + x["quien"] if x["quien"] else "", x["que"], dias), "Prepárame un correo breve y amable a %s para recordarle esto que le pedí: %s" % (x["quien"] or "quien corresponda", x["que"])))
            elif x["para"] and x["para"] <= man.isoformat():
                cuando = "Hoy vence" if x["para"] == hoy.isoformat() else "Mañana vence" if x["para"] == man.isoformat() else "Se ha pasado el plazo de"
                l.append((0, "a" + x["id"] + x["para"], "%s lo%s: %s. ¿Te preparo la respuesta?" % (cuando, de(x), x["que"]), orden))
            elif (hoy - dt.date.fromisoformat(x["dia"])).days >= 3 and not x["para"]:
                l.append((2, "v" + x["id"], "Sigue sin contestar lo%s: %s. ¿Te preparo la respuesta?" % (de(x), x["que"]), orden))
        for c in self.costumbres():
            toca = c["dia"] == (man.weekday() if c["cada"] == "semana" else man.day)
            if toca and c["ultimo"] < hoy.isoformat():
                l.append((1, "c" + llano(c["quien"]) + llano(c["que"])[:20], "%s te suele pedir esto y suele tocar mañana: %s. ¿Lo voy preparando?" % (c["quien"], c["que"]), "Prepárame lo que suele pedir %s: %s" % (c["quien"], c["que"])))
        with self.cerrojo:
            dichas = self.d["dichas"]
            for _, k, di, orden in sorted(l):
                if solo_urge and k[0] != "a":
                    continue
                espera = 3 if k[0] in "ve" else 1
                if k not in dichas or (hoy - dt.date.fromisoformat(dichas[k])).days >= espera:
                    self.d["dichas"] = {**{a: b for a, b in dichas.items() if (hoy - dt.date.fromisoformat(b)).days < 40}, k: hoy.isoformat()}
                    self._salva()
                    return {"di": di, "orden": orden, "urge": k[0] == "a"}
        return {}

    # ------------------------------------------------------------ calendario propio
    def poner(self, e):
        v = {"titulo": str(e.get("titulo") or "").strip()[:200], "dia": _dia(e.get("dia")), "hora": _hora(e.get("hora")), "fin": _hora(e.get("fin")), "lugar": str(e.get("lugar") or "").strip()[:160],
             "notas": str(e.get("notas") or "").strip()[:600], "plazo": bool(e.get("plazo"))}
        if not v["titulo"]:
            raise Error("Falta decir qué es.")
        with self.cerrojo:
            ya = next((x for x in self.d["eventos"] if (llano(x["titulo"]), x["dia"], x["hora"]) == (llano(v["titulo"]), v["dia"], v["hora"])), None)
            if ya:
                ya.update({k: y for k, y in v.items() if y})
            else:
                ya = {"id": uuid.uuid4().hex[:8], **v}
                viejo = (dt.date.today() - dt.timedelta(days=400)).isoformat()
                self.d["eventos"] = [x for x in self.d["eventos"] if x["dia"] > viejo] + [ya]
            self._salva()
            return {**ya, "google": enlace(ya)}

    def eventos(self, desde, hasta):
        """Con la misma forma que los del calendario de internet, para juntarlos."""
        with self.cerrojo:
            l = [x for x in self.d["eventos"] if desde.isoformat() <= x["dia"] <= hasta.isoformat()]
        out = []
        for x in l:
            h = x["hora"].split(":") if x["hora"] else None
            out.append({"id": x["id"], "dia": x["dia"], "hora": x["hora"], "orden": int(h[0]) * 60 + int(h[1]) + 1 if h else 0, "que": ("Plazo: " if x.get("plazo") else "") + x["titulo"], "donde": x["lugar"], "plazo": x.get("plazo", False), "google": enlace(x)})
        return sorted(out, key=lambda x: (x["dia"], x["orden"]))


def _parecido(a, b):
    p = lambda t: {x[:6] for x in re.findall(r"[a-z0-9]+", llano(t)) if len(x) > 3}
    a, b = p(a), p(b)
    return len(a & b) / max(1, min(len(a), len(b)))


def enlace(e):
    """La página de Google Calendar con el evento ya escrito: la persona lo mira y pulsa «Guardar». Orión no entra en su cuenta."""
    d = dt.date.fromisoformat(e["dia"])
    if e["hora"]:
        a = dt.datetime.combine(d, dt.time(*map(int, e["hora"].split(":"))))
        b = dt.datetime.combine(d, dt.time(*map(int, e["fin"].split(":")))) if e.get("fin") else a + dt.timedelta(hours=1)
        if b <= a:
            b += dt.timedelta(days=1)
        f = "%s/%s" % (a.strftime("%Y%m%dT%H%M%S"), b.strftime("%Y%m%dT%H%M%S"))
    else:
        f = "%s/%s" % (d.strftime("%Y%m%d"), (d + dt.timedelta(days=1)).strftime("%Y%m%d"))
    return "https://calendar.google.com/calendar/render?" + urllib.parse.urlencode({"action": "TEMPLATE", "text": e["titulo"], "dates": f, "location": e.get("lugar", ""), "details": e.get("notas", "")})
