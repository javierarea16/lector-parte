"""Un PDF hecho solo de imágenes y una foto: se leen con el lector de Windows y se encuentran en la memoria. Y las órdenes al instante."""
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

import escaneados
import memoria
import ya

if sys.platform != "win32":
    sys.exit(print("solo en Windows"))
assert escaneados.puede()


def hoja(*lineas):
    im = Image.new("RGB", (1240, 1754), "white")
    for i, t in enumerate(lineas):
        ImageDraw.Draw(im).text((120, 160 + i * 90), t, font=ImageFont.truetype("arial.ttf", 44), fill="black")
    return im


with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    m = memoria.Memoria(t / "mem", t / "m.db")
    m.crear("Papeles")
    hoja("Acta de la reunion de marzo", "Se aprueba el presupuesto").save(t / "mem/Papeles/acta.pdf", save_all=True, append_images=[hoja("Segunda pagina", "La grua llega el jueves")])
    hoja("Factura del taller", "Total 340 euros").save(t / "mem/Papeles/foto.png")
    r = m.consultar("grua jueves", dentro=True)["trozos"]
    print("mirar:", r)
    assert r and r[0]["nombre"] == "acta.pdf" and r[0]["donde"] == "pág. 2"
    r = m.consultar("factura taller", dentro=True)["trozos"]
    assert r and r[0]["nombre"] == "foto.png" and "340" in r[0]["texto"], r
    m.cerrar()
ya.hacer("volumen", 30), ya.hacer("sube"), ya.hacer("escritorio")
print("batería:", ya.hacer("bateria"))
try:
    print("brillo:", ya.hacer("brillo", 50))
except ya.Error as e:
    print("brillo:", e)
print("escaneados: bien")
