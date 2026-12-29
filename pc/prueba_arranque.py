"""Si la ventana no llega a verse, se prueba de otra forma y se recuerda la buena; si ninguna, el navegador de siempre. Sin navegador de verdad."""
import os
import tempfile
from pathlib import Path

d = tempfile.mkdtemp()
os.environ["ORION_RAIZ"] = os.environ["LOCALAPPDATA"] = d
import webbrowser  # noqa: E402

import arranque  # noqa: E402
import orion  # noqa: E402

arranque.empezar(d)
orion.CARPETA.mkdir(parents=True, exist_ok=True)
abiertas, dicho, formas = [], [], []


class V:
    returncode, cerrada = 0, False

    def poll(self):
        return 0 if self.cerrada else None

    def terminate(self):
        self.cerrada = True

    def wait(self, *_):
        return 0


va = ""


def abrir(u, f=""):
    formas.append(f)
    if f == va:
        orion.pagina_vista.set()
    return V()


orion.abrir_ventana, orion.aviso, webbrowser.open = abrir, dicho.append, abiertas.append
orion.navegador = lambda cual="": Path("x") if cual in ("", "edge") else None
orion.se_ve = orion.pagina_vista.is_set
una = V()
orion.vigilar_ventana("http://x/ia/", una, .1)
assert formas == ["edge sin grafica", "edge normal"] and una.cerrada and abiertas == ["http://x/ia/"] and "http://x/ia/" in dicho[0] and orion.de_repuesto
assert orion.forma_buena() == "edge propia"
va = "edge normal"
orion.vigilar_ventana("http://x/ia/", V(), .1)
assert orion.forma_buena() == "edge normal" and len(dicho) == 1 and len(abiertas) == 1
formas.clear()
orion.pagina_vista.set()
orion.vigilar_ventana("http://x/ia/", V(), .1)                # la próxima vez ya abre con la buena, a la primera
assert not formas
orion.navegador = lambda cual="": Path("x") if cual in ("", "chrome") else None        # solo con Chrome
assert orion.forma_buena() == "chrome propia"
orion.navegador = lambda cual="": Path("x")
(orion.CARPETA / "ventana.txt").unlink()
va = "chrome propia"
orion.pagina_vista.clear()
orion.vigilar_ventana("http://x/ia/", V(), .1)
assert formas == ["chrome propia"] and orion.forma_buena() == "chrome propia"
t = (Path(d) / "arranque.txt").read_text(encoding="utf-8")
assert "Tampoco" in t and t.count("La ventana se ve.") == 3, t
print("arranque: bien")
