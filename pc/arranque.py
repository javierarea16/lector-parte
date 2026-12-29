"""Qué pasa al abrir Orión, paso a paso, en «arranque.txt», junto al programa. Para saber por qué no sale en un PC.

Se escribe de nuevo cada vez. Solo lleva versiones, pasos y errores: nada de lo que la persona escribe, ni claves, y no se envía a nadie."""
import faulthandler
import os
import platform
import sys
import tempfile
import time
import traceback
from pathlib import Path

_f = None
_t = time.monotonic()
sitio = None


def empezar(carpeta=None):
    global _f, sitio
    frozen = getattr(sys, "frozen", False)
    for d in [Path(carpeta)] if carpeta else ([Path(sys.executable).parent] if frozen else []) + [Path(tempfile.gettempdir())]:
        try:
            _f = open(d / "arranque.txt", "w", encoding="utf-8", buffering=1)
            break
        except OSError:
            continue
    else:
        return
    sitio = Path(_f.name)
    faulthandler.enable(_f)                                  # si algo se cae a lo bruto, también queda escrito
    paso("Windows %s, %s, %s procesadores" % (platform.version(), platform.machine(), os.cpu_count()))


def paso(t):
    if _f:
        try:
            _f.write("%6.1f s  %s\n" % (time.monotonic() - _t, t))
        except (OSError, ValueError):
            pass


def fallo():
    paso("FALLO\n" + traceback.format_exc())
