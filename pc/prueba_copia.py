"""Copias de seguridad en carpetas de mentira que hacen de discos."""
import datetime as dt
import json
import os
import sqlite3
import tempfile
import zipfile
from pathlib import Path

import copia
import discos

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    tmp = Path(tmp).resolve()
    raiz, otro = tmp / "c" / "Orion", tmp / "e"
    for x in (raiz / "Memoria" / "Informes", raiz / "Datos" / "version_anterior", raiz / "IA", otro):
        x.mkdir(parents=True)
    discos.fijos = lambda: [(otro, 9e11), (tmp / "c", 4e10)]
    (raiz / "Memoria" / "Informes" / "año.txt").write_text("uno", "utf-8")
    (raiz / "Datos" / "version_anterior" / "x.exe").write_bytes(b"x")
    (raiz / "IA" / "modelo.gguf").write_bytes(b"x")
    db = sqlite3.connect(raiz / "Datos" / "memoria.db", isolation_level=None)
    db.execute("CREATE TABLE a(b)")
    db.execute("INSERT INTO a VALUES('viejo')")
    c = copia.Copia(raiz)
    assert c.sitio() == otro / copia.CARPETA                 # el disco que no es el del programa
    r = c.hacer()
    with zipfile.ZipFile(otro / copia.CARPETA / r["nombre"]) as z:
        assert sorted(z.namelist()) == ["Datos/memoria.db", "Memoria/Informes/año.txt"], z.namelist()
    assert len(c.hacer(si_cambia=True)["copias"]) == 1       # si no ha cambiado nada, no hace otra
    # recuperar: guarda antes lo de ahora y cambia al volver a abrir
    (raiz / "Memoria" / "Informes" / "año.txt").write_text("dos y más", "utf-8")
    (raiz / "Memoria" / "nuevo.txt").write_text("x")
    db.execute("UPDATE a SET b='nuevo'")
    e = c.recuperar(r["nombre"])
    assert e["pendiente"] and len(e["copias"]) == 2 and "antes de recuperar" in e["copias"][0]["nombre"], e
    assert (raiz / "Memoria" / "nuevo.txt").is_file()
    db.close()
    assert copia.pendiente(raiz) == "" and copia.pendiente(raiz) == ""
    assert (raiz / "Memoria" / "Informes" / "año.txt").read_text("utf-8") == "uno" and not (raiz / "Memoria" / "nuevo.txt").exists()
    db = sqlite3.connect(raiz / "Datos" / "memoria.db")
    assert db.execute("SELECT b FROM a").fetchall() == [("viejo",)]
    db.close()
    assert (raiz / "Datos" / "copia.json").is_file() and not (raiz / ".anterior").exists() and not (raiz / ".recuperada").exists()
    # una copia que ha desaparecido: todo sigue como estaba
    (raiz / "Datos" / "recuperar.json").write_text(json.dumps({"zip": str(otro / "no.zip")}))
    assert "Todo sigue" in copia.pendiente(raiz) and (raiz / "Memoria" / "Informes" / "año.txt").is_file()
    # quedan siete, una por semana hasta cinco, y lo que no es suyo no se toca
    s = otro / copia.CARPETA
    for x in s.glob("*.zip"):
        x.unlink()
    for i in range(80):
        (s / ("Orión %s 10.00.00.zip" % (dt.date(2026, 12, 29) - dt.timedelta(days=i)))).write_bytes(b"")
    (s / "Orión fotos mías.zip").write_bytes(b"")
    c._limpia()
    q = sorted(x.name for x in s.glob("*.zip"))
    assert "Orión fotos mías.zip" in q and 9 <= len(q) - 1 <= 11, q
    for mal in (raiz / "Memoria", ):
        try:
            c.poner(mal)
            raise AssertionError
        except copia.Error:
            pass
    assert c.poner(str(tmp / "usb"))["sitio"].endswith(os.path.join("usb", copia.CARPETA))
    discos.fijos = lambda: [(tmp / "c", 4e10)]
    c.d["sitio"] = ""
    try:
        c.hacer()
        raise AssertionError
    except copia.Error as x:
        assert "un disco" in str(x)
print("copia: bien")
