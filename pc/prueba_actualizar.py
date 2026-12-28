"""Pruebas de actualizar.py. Con un Orion.exe compilado: python pc/prueba_actualizar.py dist/Orion lo actualiza de verdad."""
import hashlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile
from pathlib import Path

import actualizar as A


def zip_de(d, raiz="Orion/", quita=()):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        for n, t in d.items():
            z.writestr(raiz + n, t)
    return b.getvalue()


def espera(que, tope=30):
    for _ in range(tope * 20):
        if que():
            return
        time.sleep(.05)
    raise AssertionError("no llega")


def sueltas():
    todo = zip_de({"Orion.exe": "nuevo", "_internal/a.dll": "a2", "_internal/voz/ñ.bin": "v2", "LEEME.txt": "l2", "Memoria/x.txt": "MAL", "otro.exe": "MAL"})
    sha = hashlib.sha256(todo).hexdigest()
    pub = lambda v, s=sha, url=None, **k: {"tag_name": "orion-v" + v, "body": "notas", "assets": [{"name": "Orion_v%s.zip" % v, "size": len(todo), "digest": "sha256:" + s, "browser_download_url": url or A.DESCARGA + v + "/Orion_v%s.zip" % v}], **k}
    lista = [{"tag_name": "jarvis-v9.0", "assets": []}, pub("3.9"), pub("3.10"), pub("3.2"), pub("5.0", draft=True), pub("6.0", s="x"), pub("7.0", url="https://otro.example/Orion_v7.0.zip")]
    assert A.elegir_nueva(lista, "3.1")["version"] == "3.10" and A.elegir_nueva(lista, "3.10") is None and A.elegir_nueva([], "3.1") is None
    with tempfile.TemporaryDirectory() as t:
        r = Path(t) / "Mi ñandú"
        (r / "_internal/voz").mkdir(parents=True), (r / "Memoria").mkdir()
        for n, x in (("Orion.exe", "viejo"), ("_internal/a.dll", "a1"), ("_internal/sobra.dll", "s"), ("Memoria/x.txt", "mío"), ("apuntes.txt", "mío")):
            (r / n).write_text(x)
        datos = {A.LISTA: json.dumps(lista).encode(), A.DESCARGA + "3.10/Orion_v3.10.zip": todo}
        a = A.Actualizar(r, "3.1", bajar=lambda u: io.BytesIO(datos[u]))
        try:
            a.instalar()
            raise AssertionError
        except A.Error:
            pass
        assert not a.estado()["puede"]
        a.puede = lambda: True
        assert a.buscar()["nueva"] == "3.10"
        a.instalar()
        espera(lambda: a.fase == "lista" or a.fallo)
        nuevo = a.sitio / "nuevo"
        assert not a.fallo and sorted(str(x.relative_to(nuevo)) for x in nuevo.rglob("*") if x.is_file()) == sorted(["Orion.exe", "LEEME.txt", os.path.join("_internal", "a.dll"), os.path.join("_internal", "voz", "ñ.bin")]), a.fallo
        A.cambiar(nuevo, r)
        lee = lambda n: (r / n).read_text()
        assert (lee("Orion.exe"), lee("_internal/a.dll"), lee("Memoria/x.txt"), lee("apuntes.txt")) == ("nuevo", "a2", "mío", "mío") and not (r / "_internal/sobra.dll").exists()
        assert (r / "Datos/version_anterior/Orion.exe").read_text() == "viejo" and (r / "Datos/version_anterior/_internal/sobra.dll").exists()
        # si falla a mitad de la copia, se queda la que había
        copia, n = shutil.copy2, []

        def mala(x, y):
            n.append(x)
            if len(n) == 3:
                raise OSError("disco lleno")
            return copia(x, y)
        (nuevo / "Orion.exe").write_text("otra más")
        shutil.copy2 = mala
        try:
            A.cambiar(nuevo, r)
            raise AssertionError
        except OSError:
            pass
        finally:
            shutil.copy2 = copia
        assert lee("Orion.exe") == "nuevo" and lee("_internal/a.dll") == "a2" and lee("LEEME.txt") == "l2" and lee("Memoria/x.txt") == "mío"
        # descargas y archivos malos
        for mal, frase in ((todo[:-5], "entera"), (todo[:-1] + b"x", "entera")):
            a.fase, datos[A.DESCARGA + "3.10/Orion_v3.10.zip"] = "", mal
            a.instalar()
            espera(lambda: a.fallo)
            assert frase in a.fallo and not a.fase and not a.sitio.exists(), a.fallo
        for b, frase in ((b"no", "estropeado"), (zip_de({"x.txt": "x"}), "no es una versión"), (zip_de({"Orion.exe": "x", "_internal/x": "x", "../../fuera.txt": "x"}), "raro")):
            f = Path(t) / "z.zip"
            f.write_bytes(b)
            a.fallo = ""
            a.de_archivo(f)
            espera(lambda: a.fallo)
            assert frase in a.fallo and f.exists(), a.fallo
        f.write_bytes(todo)
        a.de_archivo(f)
        espera(lambda: a.fase == "lista")
        assert f.exists()
        a.limpiar()
        assert not a.sitio.exists()
    print("Actualizar: bien")


def de_verdad(origen):
    """Con el programa compilado: abre una copia, le da un zip con otra versión, y mira que se cierra, se cambia y vuelve a contestar."""
    t = Path(tempfile.mkdtemp()) / "Orión de prueba"
    shutil.copytree(origen, t)
    (t / "Memoria" / "Mía").mkdir(parents=True, exist_ok=True)
    (t / "Memoria" / "Mía" / "nota.txt").write_text("no me borres")
    (t / "_internal" / "sobra.txt").write_text("de la vieja")
    z = Path(tempfile.mkdtemp()) / "Orion_v9.9.zip"
    with zipfile.ZipFile(z, "w", zipfile.ZIP_STORED) as s:
        for f in Path(origen).rglob("*"):
            r = f.relative_to(origen)
            if f.is_file() and r.parts[0] in A.PROPIO:
                s.write(f, "Orion/" + r.as_posix())
        s.writestr("Orion/_internal/marca.txt", "nueva")
        if "Orion/LEEME.txt" not in s.namelist():
            s.writestr("Orion/LEEME.txt", "x")
    abrir = urllib.request.build_opener(urllib.request.ProxyHandler({})).open
    base = "http://127.0.0.1:47615"

    def vivo():
        try:
            return json.load(abrir(base + "/api/vivo", timeout=2)).get("orion")
        except OSError:
            return None

    def pide(accion):
        return json.load(abrir(urllib.request.Request(base + "/api/pc", json.dumps({"que": "version", "accion": accion}).encode(), {"Origin": base})))
    e = {**os.environ, "ORION_ZIP_PRUEBA": str(z), "LOCALAPPDATA": str(t.parent / "conf")}
    for k in ("ORION_RAIZ",):
        e.pop(k, None)
    p = subprocess.Popen([str(t / "Orion.exe"), "--servir"], env=e, cwd=str(t / "_internal"))   # con la carpeta cogida, como puede pasar
    try:
        espera(vivo, 90)
        assert pide("estado")["puede"], pide("estado")
        pide("archivo")
        espera(lambda: pide("estado")["fase"] == "lista" or pide("estado")["fallo"], 240)
        assert not pide("estado")["fallo"], pide("estado")
        ini = time.monotonic()
        pide("aplicar")
        assert p.wait(40) == 0
        espera(lambda: (t / "_internal" / "marca.txt").is_file() and vivo(), 150)
        print("vuelve a contestar en %.0f s" % (time.monotonic() - ini))
        assert not (t / "_internal" / "sobra.txt").exists() and (t / "Memoria/Mía/nota.txt").read_text() == "no me borres"
        assert (t / "Datos/version_anterior/_internal/sobra.txt").is_file()
        espera(lambda: not (t / "Datos/actualizacion").exists(), 40)
        print("Actualizar el programa compilado: bien")
    finally:
        if os.name == "nt":                                   # solo la copia de la prueba
            subprocess.run(["powershell", "-NoProfile", "-Command", "Get-Process Orion -ErrorAction SilentlyContinue | Where-Object { $_.Path -like '%s*' } | Stop-Process -Force" % str(t).replace("'", "''")])


if len(sys.argv) > 1:
    de_verdad(Path(sys.argv[1]).resolve())
else:
    sueltas()
