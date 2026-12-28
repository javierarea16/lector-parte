"""Lo que Orión ha hecho en este PC, para contarlo («¿qué hiciste ayer?») y para repetirlo («hazlo como el martes»).

Se queda en la carpeta del programa, no se envía a ninguna IA de internet y se borra solo a los 90 días."""
import datetime as dt
import json
import os
import re
import threading
from pathlib import Path

from avisos import DIAS, DICHOS, MESES
from equipo import Error, llano

GUARDA, TOPE = 90, 3000
CUANDO = r"(?:el |este |la |de |del |que |pasado |ultima |ultimo )*(hoy|ayer|anteayer|antes de ayer|esta semana|semana pasada|vez|" + "|".join(DIAS) + r")(?: pasado)?"


def dias(frase, hoy=None):
    """«ayer», «el martes», «esta semana» → (primer día, último día, cómo se dice). Los días de la semana son los que ya han pasado."""
    hoy, l = hoy or dt.date.today(), llano(frase)
    un = dt.timedelta(days=1)
    if "anteayer" in l or "antes de ayer" in l:
        return hoy - 2 * un, hoy - 2 * un, "anteayer"
    if "ayer" in l:
        return hoy - un, hoy - un, "ayer"
    if "semana pasada" in l:
        f = hoy - (hoy.weekday() + 1) * un
        return f - 6 * un, f, "la semana pasada"
    if "esta semana" in l:
        return hoy - hoy.weekday() * un, hoy, "esta semana"
    for i, d in enumerate(DIAS):
        if re.search(r"\b%s\b" % d, l):
            f = hoy - ((hoy.weekday() - i) % 7 or 7) * un
            return f, f, "el " + DICHOS[i]
    if "hoy" in l or not l:
        return hoy, hoy, "hoy"
    return dt.date.min, hoy, "hasta ahora"


class Diario:
    def __init__(self, fichero):
        self.f, self.cerrojo = Path(fichero), threading.Lock()

    def _lee(self):
        out = []
        try:
            for x in self.f.read_text(encoding="utf-8").splitlines():
                try:
                    out.append(json.loads(x))
                except ValueError:
                    pass
        except OSError:
            pass
        return out

    def apuntar(self, tipo, que, pasos=(), bien=True, ahora=None):
        """tipo: «pc» es una tarea que se puede repetir; lo demás («archivo», «documento») solo se cuenta."""
        ahora = ahora or dt.datetime.now()
        x = {"cuando": ahora.isoformat(timespec="minutes"), "tipo": tipo, "que": str(que)[:600], "pasos": [str(p)[:200] for p in pasos][:40], "bien": bool(bien)}
        with self.cerrojo:
            limite = (ahora - dt.timedelta(days=GUARDA)).isoformat()
            l = [y for y in self._lee() if y.get("cuando", "") >= limite][-TOPE:] + [x]
            self.f.parent.mkdir(parents=True, exist_ok=True)
            t = self.f.with_suffix(".nuevo")
            t.write_text("".join(json.dumps(y, ensure_ascii=False) + "\n" for y in l), encoding="utf-8")
            os.replace(t, self.f)
        return {}

    def contar(self, frase="", hoy=None):
        a, b, dicho = dias(frase, hoy)
        l = [x for x in self._lee() if a.isoformat() <= x["cuando"][:10] <= b.isoformat()]
        if not l:
            return {"di": "No tengo nada apuntado de %s." % dicho if dicho != "hasta ahora" else "Todavía no he hecho nada que apuntar.", "lista": []}
        def fecha(x):
            d = dt.datetime.fromisoformat(x["cuando"])
            return ("" if a == b else "%d de %s, " % (d.day, MESES[d.month - 1])) + d.strftime("%H:%M")
        corto = [x["que"] if len(x["que"]) < 90 else x["que"][:88].rsplit(" ", 1)[0] + "…" for x in l]
        di = "%s hice %s: " % (dicho[0].upper() + dicho[1:], "una cosa" if len(l) == 1 else "%d cosas" % len(l)) + "; ".join(corto[-3:]) + ("." if len(l) < 4 else ". Te enseño el resto.")
        return {"di": di, "lista": [[x["que"] + ("" if x["bien"] else " (no terminé)"), fecha(x)] for x in reversed(l)]}

    def repetir(self, frase, sobre="", hoy=None):
        """→ tareas en el ordenador de ese día, de la más reciente a la más antigua y sin repetidas. «sobre» las filtra por lo que tratan."""
        a, b, dicho = dias(frase, hoy)
        l, vistas = [], set()
        claves = [p[:5] for p in llano(sobre).split() if len(p) > 3 and p not in ("hazlo", "haz", "repite", "tarea", "misma", "mismo", "como", "hiciste")]
        for x in reversed(self._lee()):
            k = llano(x["que"])
            if x["tipo"] == "pc" and x["bien"] and k not in vistas and a.isoformat() <= x["cuando"][:10] <= b.isoformat() and all(c in k for c in claves):
                vistas.add(k)
                l.append({"que": x["que"], "pasos": x["pasos"], "cuando": x["cuando"]})
        if not l:
            raise Error("No tengo apuntada ninguna tarea%s de %s que pueda repetir." % (" así" if claves else "", dicho if dicho != "hasta ahora" else "antes"))
        return {"tareas": l[:9]}

    def borrar(self):
        with self.cerrojo:
            self.f.unlink(missing_ok=True)
        return {}
