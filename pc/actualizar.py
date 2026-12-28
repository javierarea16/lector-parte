"""Actualizar Orión desde el propio programa, sin perder nada, como en Gestión de servicios.

Mira en la página de descargas si hay una versión nueva, la baja y comprueba que ha llegado entera (o se usa un .zip que
elija la persona). La pone la versión nueva: Orion.exe --poner <carpeta> <proceso> espera a que se cierre la vieja, aparta
sus archivos en Datos/version_anterior, copia los suyos y abre el programa. Si algo falla, deja la vieja como estaba.
Memoria, Datos e IA no se tocan nunca. Solo usa lo que trae Python: así se puede llamar antes de cargar nada."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
import zipfile
from pathlib import Path

LISTA = "https://api.github.com/repos/javierarea16/lector-parte/releases?per_page=40"
DESCARGA = "https://github.com/javierarea16/lector-parte/releases/download/orion-v"
PROPIO = ("Orion.exe", "_internal", "LEEME.txt")       # lo único que es del programa; lo demás es de la persona
SITIO = 3 * 10**9                                       # lo que hace falta libre, con margen


class Error(Exception):
    pass


def numero(v):
    return tuple(int(x) for x in re.findall(r"\d+", str(v)))


def elegir_nueva(lista, ahora):
    """La versión más alta de las publicadas, si es mayor que la de ahora."""
    mejor = None
    for r in lista:
        m = re.fullmatch(r"orion-v(\d+(?:\.\d+)+)", str(r.get("tag_name", "")))
        if not m or r.get("draft") or r.get("prerelease") or numero(m[1]) <= numero(mejor["version"] if mejor else ahora):
            continue
        for a in r.get("assets", []):
            sha = re.fullmatch(r"sha256:([0-9a-f]{64})", str(a.get("digest") or ""))
            if sha and a.get("name") == "Orion_v%s.zip" % m[1] and str(a.get("browser_download_url", "")).startswith(DESCARGA):
                mejor = {"version": m[1], "url": a["browser_download_url"], "total": int(a["size"]), "sha": sha[1], "notas": str(r.get("body") or "")[:1500]}
    return mejor


def abrir(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Orion"}), timeout=30)


def prefijo(z):
    """Dónde está Orion.exe dentro del zip. Falla si no es una versión de Orión para Windows o si algo se sale de su carpeta."""
    n = z.namelist()
    p = next((x[:-9] for x in (y.replace("\\", "/") for y in n) if x in ("Orion.exe", "Orion/Orion.exe")), None)
    if p is None or not any(x.replace("\\", "/").startswith(p + "_internal/") for x in n):
        raise Error("Ese archivo no es una versión de Orión. Es el que se llama Orion_v y un número.")
    if any(re.search(r"(^|/)\.\.(/|$)|^/|:", x.replace("\\", "/")) for x in n):
        raise Error("Ese archivo tiene algo raro dentro y no lo uso.")
    return p


class Actualizar:
    def __init__(self, raiz, version, soltar=lambda: None, bajar=abrir):
        self.raiz, self.version, self.soltar, self.bajar = Path(raiz), version, soltar, bajar
        self.sitio = self.raiz / "Datos" / "actualizacion"
        self.nueva, self.fase, self.van, self.fallo, self.corta = None, "", 0, "", False
        self.cerrojo = threading.Lock()

    def puede(self):
        return bool(getattr(sys, "frozen", False)) and (self.raiz / "Orion.exe").is_file()

    def estado(self):
        n = self.nueva or {}
        return {"version": self.version, "puede": self.puede(), "nueva": n.get("version", ""), "notas": n.get("notas", ""), "total": n.get("total", 0), "van": self.van, "fase": self.fase, "fallo": self.fallo}

    def buscar(self):
        if not self.fase:
            try:
                with self.bajar(LISTA) as r:
                    self.nueva = elegir_nueva(json.loads(r.read(5_000_000)), self.version)
            except (OSError, ValueError):
                raise Error("No he podido mirar si hay versión nueva. Comprueba que hay internet.")
        return self.estado()

    def _empieza(self, hacer, fase):
        if not self.puede():
            raise Error("Solo puedo actualizarme en el programa instalado y si Windows me deja escribir en su carpeta.")
        with self.cerrojo:
            if self.fase:
                return self.estado()
            self.fase, self.fallo, self.van, self.corta = fase, "", 0, False

        def va():
            try:
                hacer()
                self.fase = "lista"
            except Exception as e:
                shutil.rmtree(self.sitio, ignore_errors=True)
                self.fase, self.fallo = "", "" if self.corta else str(e) if isinstance(e, Error) else "No he podido prepararla (%s)." % type(e).__name__
        threading.Thread(target=va, daemon=True).start()
        return self.estado()

    def instalar(self):
        """Baja la versión nueva y la deja preparada."""
        if not self.nueva:
            raise Error("No hay ninguna versión nueva.")
        return self._empieza(lambda: self._preparar(self._baja(dict(self.nueva))), "bajando")

    def de_archivo(self, ruta):
        """Lo mismo con un .zip que ya tiene la persona."""
        return self._empieza(lambda: self._preparar(Path(ruta)), "preparando")

    def cortar(self):
        self.corta = True
        return self.estado()

    def _hueco(self):
        shutil.rmtree(self.sitio, ignore_errors=True)
        self.sitio.mkdir(parents=True, exist_ok=True)
        if shutil.disk_usage(self.sitio).free < SITIO:
            raise Error("Hacen falta 3 GB libres en ese disco para actualizar.")

    def _baja(self, n):
        self._hueco()
        f, h = self.sitio / "nueva.zip", hashlib.sha256()
        try:
            with self.bajar(n["url"]) as r, open(f, "wb") as s:
                while b := r.read(1 << 20):
                    if self.corta:
                        raise Error("")
                    h.update(b)
                    s.write(b)
                    self.van += len(b)
        except OSError:
            raise Error("Se ha cortado la descarga. Prueba otra vez.")
        if self.van != n["total"] or h.hexdigest() != n["sha"]:
            raise Error("La descarga no ha llegado entera. Prueba otra vez.")
        return f

    def _preparar(self, f):
        if self.sitio not in f.parents:
            self._hueco()
        self.fase = "preparando"
        try:
            with zipfile.ZipFile(f) as z:
                p, nuevo = prefijo(z), self.sitio / "nuevo"
                for i in z.infolist():
                    n = i.filename.replace("\\", "/")
                    r = n[len(p):]
                    if self.corta:
                        raise Error("")
                    if n.endswith("/") or not n.startswith(p) or r.split("/")[0] not in PROPIO:
                        continue
                    d = nuevo / r
                    d.parent.mkdir(parents=True, exist_ok=True)
                    with z.open(i) as a, open(d, "wb") as b:
                        shutil.copyfileobj(a, b, 1 << 20)      # al acabar cada archivo comprueba su suma
        except zipfile.BadZipFile:
            raise Error("Ese archivo está estropeado. Descárgalo otra vez.")
        if self.sitio in f.parents:
            f.unlink()

    def aplicar(self, salir=os._exit):
        """Cierra este programa y deja que la versión nueva ocupe su sitio."""
        if self.fase != "lista":
            raise Error("Todavía no está preparada.")
        self.fase = "cambiando"
        exe = self.sitio / "nuevo" / "Orion.exe"
        try:
            lanzar([str(exe), "--poner", str(self.raiz), str(os.getpid())], exe.parent)
        except OSError:
            self.fase = "lista"
            raise Error("Windows no me ha dejado abrir la versión nueva. Puede ser el antivirus.")

        def fin():
            time.sleep(1)                                    # que llegue la respuesta a la página
            try:
                self.soltar()
            finally:
                salir(0)
        threading.Thread(target=fin, daemon=True).start()
        return self.estado()

    def limpiar(self):
        """Al abrir: quita lo que dejó la última actualización."""
        for _ in range(20):
            if not self.sitio.exists():
                return
            shutil.rmtree(self.sitio, ignore_errors=True)
            time.sleep(1)


def lanzar(orden, carpeta):
    e = {k: v for k, v in os.environ.items() if not k.startswith(("_MEI", "_PYI"))}
    e["PYINSTALLER_RESET_ENVIRONMENT"] = "1"                 # que el otro programa use sus archivos y no los de este
    subprocess.Popen(orden, cwd=str(carpeta), env=e, close_fds=True, creationflags=0x208 if os.name == "nt" else 0)


# ---------------------------------------------------------------- esto lo hace ya la versión nueva
def esperar(pid, tope=60):
    """Espera a que se cierre un proceso."""
    if os.name == "nt":
        import ctypes
        k = ctypes.windll.kernel32
        k.OpenProcess.restype = ctypes.c_void_p
        h = k.OpenProcess(0x100000, False, int(pid))
        if h:
            k.WaitForSingleObject(ctypes.c_void_p(h), tope * 1000)
            k.CloseHandle(ctypes.c_void_p(h))
        return
    for _ in range(tope * 10):
        try:
            os.kill(int(pid), 0)
        except OSError:
            return
        time.sleep(.1)


def archivos(d):
    """Los archivos del programa que hay en d, con su sitio dentro."""
    for n in PROPIO:
        x = Path(d) / n
        yield from ([Path(n)] if x.is_file() else sorted(y.relative_to(d) for y in x.rglob("*") if y.is_file()) if x.is_dir() else [])


def pasar(a, b, plazo):
    """Cambia un archivo de sitio. Se mueven los archivos y no las carpetas porque otro programa puede tener abierta la carpeta."""
    b.parent.mkdir(parents=True, exist_ok=True)
    while True:
        try:
            return os.replace(a, b)
        except PermissionError:
            if time.monotonic() > plazo:
                raise
            time.sleep(.3)


def cambiar(origen, destino, espera=40):
    """Pone los archivos de origen en destino y guarda los que había. Si falla, lo deja todo como estaba y lanza el error."""
    origen, destino = Path(origen), Path(destino)
    vieja, plazo = destino / "Datos" / "version_anterior", time.monotonic() + espera
    shutil.rmtree(vieja, ignore_errors=True)
    movidos, puestos = [], []
    try:
        for r in list(archivos(destino)):
            pasar(destino / r, vieja / r, plazo)
            movidos.append(r)
        for r in list(archivos(origen)):
            (destino / r).parent.mkdir(parents=True, exist_ok=True)
            puestos.append(r)
            shutil.copy2(origen / r, destino / r)
    except OSError:
        for r in puestos:
            try:
                (destino / r).unlink(missing_ok=True)
            except OSError:
                pass
        for r in movidos:
            pasar(vieja / r, destino / r, time.monotonic() + 10)
        raise


def poner(destino, pid):
    """Orion.exe --poner. Devuelve el texto del fallo, o nada si ha ido bien. En los dos casos abre el programa."""
    destino, fallo = Path(destino), ""
    if not (destino / "Orion.exe").is_file():
        return "No encuentro la carpeta de Orión."
    esperar(pid)
    try:
        cambiar(Path(sys.executable).parent, destino)
    except OSError as e:
        fallo = "No he podido actualizar Orión, así que sigue la versión que tenías. Cierra otros programas y prueba otra vez. (%s)" % type(e).__name__
    lanzar([str(destino / "Orion.exe"), "--seguir"], destino)
    return fallo
