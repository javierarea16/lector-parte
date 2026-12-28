"""Pruebas de diario.py con tareas inventadas."""
import datetime as dt
import tempfile
from pathlib import Path

import diario
from equipo import Error

hoy = dt.date(2026, 12, 30)                          # miércoles
D = lambda d, h=9: dt.datetime(2026, 12, d, h)
for f, a, b in (("ayer", 29, 29), ("el martes", 29, 29), ("el miércoles", 23, 23), ("el lunes pasado", 28, 28), ("esta semana", 28, 30), ("la semana pasada", 21, 27), ("anteayer", 28, 28), ("hoy", 30, 30), ("", 30, 30)):
    assert [x.day for x in diario.dias(f, hoy)[:2]] == [a, b], f
with tempfile.TemporaryDirectory() as t:
    d = diario.Diario(Path(t) / "x" / "diario.jsonl")
    assert "nada apuntado de ayer" in d.contar("ayer", hoy)["di"]
    d.apuntar("pc", "muy viejo", ahora=dt.datetime(2026, 8, 1))
    d.apuntar("pc", "abrir Excel y pasar los kilómetros", ["Abrir Excel"], ahora=D(29))
    d.apuntar("pc", "escribir la lista en el Bloc de notas", [], ahora=D(29, 10))
    d.apuntar("pc", "abrir Excel y pasar los kilómetros", ["Abrir Excel", "Guardar"], ahora=D(29, 11))
    d.apuntar("pc", "algo a medias", bien=False, ahora=D(29, 12))
    d.apuntar("archivo", "Mover parte.docx a Informes", ahora=D(30))
    r = d.contar("ayer", hoy)
    assert r["di"].startswith("Ayer hice 4 cosas: ") and r["lista"][0] == ["algo a medias (no terminé)", "12:00"], r
    assert d.contar("hoy", hoy)["di"] == "Hoy hice una cosa: Mover parte.docx a Informes."
    l = d.repetir("el martes", "", hoy)["tareas"]
    assert [x["que"][:5] for x in l] == ["abrir", "escri"] and l[0]["pasos"] == ["Abrir Excel", "Guardar"], l
    assert len(d.repetir("el martes", "lo del excel", hoy)["tareas"]) == 1
    assert len(d.repetir("la última vez", "pasa los kilometros", hoy)["tareas"]) == 1
    assert "viejo" not in d.f.read_text(encoding="utf-8")
    for a in (("el lunes", "", hoy), ("el martes", "impresora", hoy)):
        try:
            d.repetir(*a)
            raise SystemExit("tenía que fallar")
        except Error:
            pass
    d.borrar()
    assert not d.f.exists()
print("diario: bien")
