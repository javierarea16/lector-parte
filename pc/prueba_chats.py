"""python pc/prueba_chats.py — temas y carpetas de la conversación, con datos inventados."""
import tempfile
from pathlib import Path

import chats
from equipo import Error

with tempfile.TemporaryDirectory() as t:
    c = chats.Chats(Path(t) / "chats")
    o = lambda que, **k: c.orden({"que": que, **k})
    assert o("lista") == {"temas": [], "carpetas": []}
    a = o("guarda", titulo="Redacta una carta para el taller de la calle Inventada pidiendo la factura del mes", mensajes=[{"q": "tu", "t": "Carta al taller"}, {"q": "doc", "t": "Carta", "doc": "# Carta\nÓscar"}, {"q": "malo", "t": "x"}])
    assert a["titulo"].endswith("…") and len(a["titulo"]) <= 61 and not a["privado"]
    o("guarda", id=a["id"], mensajes=[{"q": "el", "t": "Lista."}])
    o("documento", id=a["id"], doc="# Carta corregida")
    c = chats.Chats(Path(t) / "chats")                                 # como al volver a abrir el programa
    x = o("abre", id=a["id"])
    assert [m["q"] for m in x["mensajes"]] == ["tu", "doc", "el"] and x["mensajes"][1]["doc"] == "# Carta corregida"
    k = o("carpeta", nombre="Talleres", privada=True)["nueva"]
    o("cambia", id=a["id"], carpeta=k, fijo=True, titulo="Factura")
    assert o("abre", id=a["id"])["privado"]
    o("carpeta", id=k, privada=False)
    assert o("abre", id=a["id"])["privado"], "lo hablado en privado no puede pasar a internet"
    b = o("guarda", titulo="Otra", carpeta=k, mensajes=[{"q": "tu", "t": "Hola, Óscar"}])
    assert b["carpeta"] == k and [z["id"] for z in o("busca", texto="oscar hola")["temas"]] == [b["id"]]
    assert len(o("borra", id=b["id"])["temas"]) == 1 and len(o("recupera", id=b["id"])["temas"]) == 2
    s = o("quita_carpeta", id=k)
    assert not s["carpetas"] and len(s["temas"]) == 2 and all(not z["carpeta"] for z in s["temas"])
    for malo in ("../../x", "", "noexiste1"):
        try:
            o("abre", id=malo)
            raise SystemExit("abre lo que no debe")
        except Error:
            pass
print("conversaciones: bien")
