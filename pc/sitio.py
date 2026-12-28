"""Dónde se guarda lo importante: en la carpeta del programa.

  Memoria   los archivos de la persona, en carpetas
  Datos     las descripciones, los permisos y el índice para buscar
  IA        la IA que funciona sin internet
Así se copia la carpeta entera a otro PC y va todo. Si Windows no deja escribir ahí, se usa la carpeta del usuario."""
import os
import shutil
import sys
from pathlib import Path

from equipo import Error


def mudar(base):
    """La carpeta de Windows con la clave y los ajustes. Se llamaba Jarvis hasta la 2.3: se le cambia el nombre para no perder nada."""
    vieja, nueva = base / "Jarvis", base / "Orion"
    if vieja.is_dir() and not nueva.exists():
        try:
            os.rename(vieja, nueva)
        except OSError:                                      # algo la tiene abierta: se sigue con ella y se prueba la próxima vez
            return vieja
    return nueva


def raiz(reserva):
    r = Path(os.environ.get("ORION_RAIZ") or (Path(sys.executable).parent if getattr(sys, "frozen", False) else reserva))
    try:
        for n in ("Memoria", "Datos"):
            (r / n).mkdir(parents=True, exist_ok=True)
        p = r / "Datos" / "prueba.tmp"
        p.write_text("x")
        p.unlink()
    except OSError:
        return Path(reserva)
    return r


def traer_ia(vieja, nueva):
    """La IA que descargó una versión anterior se cambia de sitio en vez de bajarla otra vez. Solo si es el mismo disco, que es inmediato."""
    if vieja.is_dir() and not nueva.exists() and vieja.resolve() != nueva.resolve():
        try:
            os.rename(vieja, nueva)
        except OSError:
            pass


def tiene(r):
    try:
        return any(x.is_dir() for x in (Path(r) / "Memoria").iterdir())
    except OSError:
        return False


def anterior(conf, ahora):
    """Si esta copia del programa está vacía y otra que se usó antes tiene memoria, dónde está. Para no perderla al actualizar."""
    f = Path(conf) / "sitio.txt"
    try:
        r = f.read_text(encoding="utf-8").strip()
    except OSError:
        r = ""
    if tiene(ahora):
        if r != str(ahora):
            try:
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_text(str(ahora), encoding="utf-8")
            except OSError:
                pass
        return ""
    return r if r and r != str(ahora) and tiene(r) else ""


def traer(vieja, ahora, mem):
    """Copia la memoria de la otra carpeta. La de allí no se toca."""
    if not vieja:
        raise Error("No encuentro otra memoria.")
    with mem.cerrojo:
        mem.cerrar()
        try:
            shutil.copytree(Path(vieja) / "Memoria", ahora / "Memoria", dirs_exist_ok=True)
            for n in ("memoria.db", "memoria.db-wal", "memoria.db-shm"):
                if (Path(vieja) / "Datos" / n).is_file():
                    shutil.copy2(Path(vieja) / "Datos" / n, ahora / "Datos" / n)
        except OSError:
            raise Error("No he podido copiarla entera. Mira si hay sitio en el disco.")
    traer_ia(Path(vieja) / "IA", ahora / "IA")
