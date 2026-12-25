"""Pruebas de equipo.py con archivos inventados en una carpeta temporal."""
import os
import tempfile
from pathlib import Path

import openpyxl
from docx import Document

import equipo

t = Path(tempfile.mkdtemp())
for v in ("APPDATA", "LOCALAPPDATA", "ProgramData"):      # la carpeta temporal de Windows está dentro de AppData
    os.environ.pop(v, None)
mia, otra = t / "Documentos", t / "Privado"
(mia / "Informes").mkdir(parents=True)
otra.mkdir()
(otra / "secreto.txt").write_text("no")
(mia / "Avión matrícula.txt").write_text("Hola, señor", encoding="cp1252")
(mia / "malo.bat").write_text("x")
d = Document(); d.add_paragraph("Primero"); f = d.add_table(1, 2); f.cell(0, 0).text = "a"; f.cell(0, 1).text = "b"; d.save(mia / "nota.docx")
x = openpyxl.Workbook(); x.active.append(["km", 12]); x.save(mia / "km.xlsx")
abiertos = []
e = equipo.Equipo(t / "conf", abiertos.append)


def falla(f, *a):
    try:
        f(*a)
    except equipo.Error as err:
        return str(err)
    raise AssertionError("tendría que fallar: %s" % (a,))


falla(e.buscar, "x")
falla(e.poner_carpeta, Path(t.anchor))
e.poner_carpeta(mia)
assert equipo.Equipo(t / "conf").carpetas == [str(mia.resolve())]
assert e.buscar("secreto")["total"] == 0
assert e.buscar("avion")["archivos"][0]["nombre"] == "Avión matrícula.txt"
assert e.leer(1)["texto"] == "Hola, señor"
falla(e.leer, 2); falla(e.leer, 0)
e.buscar("nota"); assert e.leer(1)["texto"] == "Primero\n| a | b |"
e.buscar("km"); assert "| km | 12 |" in e.leer(1)["texto"]
e.buscar("malo"); falla(e.abrir, 1); assert not abiertos
e.buscar("nota"); e.abrir(1); assert abiertos[-1].endswith("nota.docx")
# mover, no pisar, deshacer
e.preparar("mover", 1, "informes"); assert (mia / "nota.docx").exists()
e.hacer("mover", 1, "informes"); assert (mia / "Informes" / "nota.docx").exists() and not (mia / "nota.docx").exists()
e.deshacer(); assert (mia / "nota.docx").exists()
e.buscar("nota"); e.hacer("copiar", 1, "Informes"); falla(e.hacer, "copiar", 1, "Informes")
falla(e.preparar, "mover", 1, "Privado"); falla(e.preparar, "mover", 1, "..")
e.buscar("km"); e.hacer("renombrar", 1, "../../fuera.exe")
assert not (t / "fuera.exe").exists() and list(mia.glob("*.exe.xlsx")), list(mia.iterdir())
falla(e.preparar, "renombrar", 1, "CON"); falla(e.hacer, "borrar", 1, "")
e.hacer("crear", 0, "Diciembre"); assert (mia / "Diciembre").is_dir()
# un enlace que sale de la carpeta no cuenta
try:
    (mia / "atajo").symlink_to(otra, target_is_directory=True)
    assert e.buscar("secreto")["total"] == 0 and e.buscar("atajo")["total"] == 0
except OSError:
    print("sin permiso para enlaces")
# guardar
r = e.guardar("Informe: uno", "# Título\nHola **mundo**\n- a\n\n| x | y |\n|---|---|\n| 1 | 2 |")
assert r["nombre"] == "Informe uno.docx" and e.guardar("Informe: uno", "x")["nombre"] == "Informe uno (2).docx"
e.buscar("informe uno"); e.vistos = [str(mia / "Informe uno.docx")]; assert "Hola mundo" in e.leer(1)["texto"] and "| 1 | 2 |" in e.leer(1)["texto"]
# programas
falla(e.poner_programa, "x", str(mia / "malo.bat")); falla(e.poner_programa, "x", "file:///c:/x")
e.poner_programa("", "https://www.ejemplo.org/mapa"); assert e.estado()["programas"][0]["nombre"] == "ejemplo.org"
assert e.programa("Ejemplo")["nombre"] == "ejemplo.org" and abiertos[-1] == "https://www.ejemplo.org/mapa"
assert e.programa("cmd")["no"] and e.programa("")["no"]
print("archivos y programas: bien")
