"""Orión de guardia: se pone y se quita del arranque, y se recuerda lo elegido. No toca la entrada de verdad."""
import sys
import tempfile
from pathlib import Path

import siempre

d = Path(tempfile.mkdtemp()) / "Datos" / "siempre.json"
s = siempre.Siempre(d, r"C:\Prueba ñandú\Orion.exe", "Orion (prueba)")
assert s.estado()["despierto"] is False and s.estado()["arranque"] is False
assert s.poner(despierto=True)["despierto"] and siempre.Siempre(d).despierto
if sys.platform == "win32":
    try:
        assert s.poner(arranque=True)["arranque"]
        assert not siempre.Siempre(d, r"C:\Otra\Orion.exe", "Orion (prueba)").estado()["arranque"]
        assert s.avisa() or not s.enchufado()
    finally:
        assert not s.poner(arranque=False)["arranque"]
    s.poner(arranque=False)
else:
    assert not s.poner(arranque=True)["arranque"]
assert not s.poner(despierto=False)["despierto"] and not siempre.Siempre(d).despierto
print("siempre: bien")
