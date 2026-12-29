"""Una Wikipedia de mentira, con cuatro artículos inventados, para probar que se busca y se lee bien."""
import tempfile
import time
from pathlib import Path

import discos
import wiki
from libzim.writer import Creator, Hint, Item, StringProvider


class Art(Item):
    def __init__(self, t, h):
        super().__init__()
        self.t, self.h = t, h

    def get_path(self):
        return self.t.replace(" ", "_")

    def get_title(self):
        return self.t

    def get_mimetype(self):
        return "text/html"

    def get_contentprovider(self):
        return StringProvider("<html><head><title>%s</title><style>p{}</style></head><body><h1>%s</h1>%s</body></html>" % (self.t, self.t, self.h))

    def get_hints(self):
        return {Hint.FRONT_ARTICLE: True}


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    tmp = Path(tmp)
    discos.fijos = lambda: [(tmp / "e", 9e11)]
    w = wiki.Wiki(tmp / "Datos" / "wiki.json", tmp / "raiz")
    assert not w.estado()["lista"]
    try:
        w.buscar("algo")
        raise AssertionError
    except wiki.Error:
        pass
    (tmp / "e" / "Orion-sin-internet" / "zim").mkdir(parents=True)
    (tmp / "e" / "Orion-sin-internet" / "zim" / "wikipedia_es_all_nopic_2026-10.zim.parte").write_bytes(b"x")
    assert w.estado()["viene"] and not w.estado()["lista"]
    f = tmp / "e" / "Orion-sin-internet" / "zim" / "wikipedia_es_top_nopic_2026-10.zim"
    with Creator(str(f)).config_indexing(True, "spa") as c:
        c.set_mainpath("Moncayo")
        relleno = "<p>Este párrafo largo habla de otras cosas que no vienen a cuento para nada en esta prueba.</p>" * 30
        c.add_item(Art("Moncayo", "<table><tr><td>ficha</td></tr></table><p>El Moncayo es una montaña del sistema Ibérico, entre las provincias de Zaragoza y Soria, muy visible.<sup>[1]</sup></p>" + relleno + "<h2>Altitud</h2><p>Su cumbre tiene una altitud de 2314 metros sobre el nivel del mar.</p>"))
        c.add_item(Art("Zaragoza", "<p>Zaragoza es una ciudad de España a orillas del Ebro, desde la que se ve el Moncayo en los días claros.</p>" + relleno))
        c.add_item(Art("Telégrafo", "<p>El telégrafo es un aparato que manda mensajes a distancia por medio de un código de puntos y rayas.</p>"))
        c.add_metadata("Date", "2026-10-15")
        c.add_metadata("Language", "spa")
        c.add_metadata("Title", "Prueba")
    e = w.estado()
    assert e["lista"] and e["fecha"] == "octubre de 2026" and e["ruta"].endswith(f.name), e
    r = w.buscar("¿Qué altitud tiene la cumbre del Moncayo?")
    assert r[0]["titulo"] == "Moncayo" and "2314 metros" in r[0]["texto"] and "sistema Ibérico" in r[0]["texto"] and "ficha" not in r[0]["texto"] and "[1]" not in r[0]["texto"] and len(r[0]["texto"]) < 5000, r
    assert w.buscar("telegrafo")[0]["titulo"] == "Telégrafo"
    assert w.buscar("aparato para mandar mensajes con puntos y rayas")[0]["titulo"] == "Telégrafo"
    assert w.buscar("¿qué es?") == [] and w.buscar("xyzzyx") == []
    # la descarga elige la última de la lista y dice por qué falla
    wiki._abre = lambda u, cab=None: (_ for _ in ()).throw(OSError("sin red"))
    w.instalar("basica")
    for _ in range(50):
        if not w.bajando:
            break
        time.sleep(.1)
    assert "cortado" in w.estado()["fallo"] and w.buscar("Moncayo")
    w.cerrar()
print("wiki: bien")
