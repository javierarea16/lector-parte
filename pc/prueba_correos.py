"""Correos de Outlook (.msg) y presentaciones, con contenido inventado."""
import struct
import sys
import tempfile
import types
from pathlib import Path

import equipo
import memoria
import olefile

u = lambda t: t.encode("utf-16-le")
FECHA = int((1767600000 + 11644473600) * 1e7)                # 5 de enero de 2026
MSG = {"__substg1.0_0037001F": u("Turnos de enero"), "__substg1.0_0C1A001F": u("Marta Inventada"), "__substg1.0_5D01001F": u("marta@ejemplo.es"), "__substg1.0_0E04001F": u("Oficina"),
       "__substg1.0_1000001F": u("Hola:\r\n\r\n\r\n\r\nNecesito los turnos antes del día 9.\0"), "__properties_version1.0": b"\0" * 32 + struct.pack("<IIQ", 0x00390040, 6, FECHA),
       "__attach_version1.0_#00000000/__substg1.0_3707001F": u("turnos.xlsx")}


class Ole:
    def __init__(self, r):
        self.d = MSG if "html" not in str(r) else {"__substg1.0_0037001E": "Asunto con eñe".encode("cp1252"), "__substg1.0_10130102": b"<html><head><style>p{}</style><meta charset='utf-8'></head><body><p>Primera</p>Segunda &amp; m\xc3\xa1s</body></html>"}

    def __enter__(self):
        return self

    def __exit__(self, *a):
        pass

    def listdir(self):
        return [k.split("/") for k in self.d]

    def openstream(self, k):
        return types.SimpleNamespace(read=lambda: self.d["/".join(k)])


for f in sys.argv[1:]:                                       # correos de verdad, a mano
    print(f, "\n", equipo.leer_msg(f)[:500], "\n")
olefile.OleFileIO = Ole
with tempfile.TemporaryDirectory() as tmp:
    t = equipo.leer(Path(tmp) / "x.msg")
    assert t.startswith("De: Marta Inventada <marta@ejemplo.es>\nPara: Oficina\nFecha: 05/01/2026") and "Asunto: Turnos de enero\nAdjuntos: turnos.xlsx\n\nHola:\n\nNecesito los turnos antes del día 9." in t, t
    t = equipo.leer(Path(tmp) / "html.msg")
    assert "Asunto con eñe" in t and "Primera\nSegunda & más" in t and "p{}" not in t, t
    from pptx import Presentation
    from pptx.util import Inches
    p = Presentation()
    for i in range(2):
        d = p.slides.add_slide(p.slide_layouts[1])
        d.shapes.title.text = "Tema %d" % (i + 1)
        d.placeholders[1].text = "Punto uno\nPunto dos"
    g = d.shapes.add_table(1, 2, Inches(1), Inches(1), Inches(4), Inches(1)).table
    g.cell(0, 0).text, g.cell(0, 1).text = "Turno", "Mañana"
    d.notes_slide.notes_text_frame.text = "Recordar el horario"
    l = p.slides._sldIdLst
    l.append(l[0])                                           # la primera pasa a ser la última
    f = Path(tmp) / "x.pptx"
    p.save(f)
    h = equipo.leer_pptx(f, True)
    assert [x[0] for x in h] == ["diap. 1", "diap. 2"] and h[0][1].startswith("Tema 2\nPunto uno\nPunto dos") and "| Turno | Mañana |" in h[0][1] and h[0][1].endswith("Notas: Recordar el horario") and h[0][1].count("Turno") == 1 and "Tema 1" in h[1][1], h
    assert memoria.trocear(f)[0][0] == "diap. 1" and "Tema 1" in equipo.leer(f)
print("correos: bien")
