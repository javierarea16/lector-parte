"""Si la ventana no carga la página, se abre en el navegador de siempre y, si tampoco, se dice. Con tiempos cortos y sin navegador."""
import os
import tempfile
from pathlib import Path

d = tempfile.mkdtemp()
os.environ["ORION_RAIZ"] = os.environ["LOCALAPPDATA"] = d
import webbrowser  # noqa: E402

import arranque  # noqa: E402
import orion  # noqa: E402

arranque.empezar(d)
abiertas, dicho = [], []
webbrowser.open = abiertas.append
orion.aviso = dicho.append
orion.vigilar_ventana("http://x/ia/", .1)
assert abiertas == ["http://x/ia/"] and "http://x/ia/" in dicho[0] and orion.de_repuesto
webbrowser.open = lambda u: orion.pagina_vista.set()
orion.vigilar_ventana("http://x/ia/", .1)
assert len(dicho) == 1
orion.vigilar_ventana("http://x/ia/", .1)
try:
    raise ValueError("prueba")
except ValueError:
    arranque.fallo()
t = (Path(d) / "arranque.txt").read_text(encoding="utf-8")
assert "Tampoco" in t and "Se ha cargado en el navegador" in t and "La página se ha cargado." in t and "ValueError: prueba" in t, t
print("arranque: bien")
