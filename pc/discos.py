"""Los discos de este PC, para no llenar el de Windows con lo que pesa."""
import os
import shutil
import sys
from pathlib import Path


def fijos():
    """→ [(raíz, bytes libres), …] de los discos de dentro, del más vacío al más lleno."""
    if sys.platform != "win32":                              # pruebas
        l = [Path(x) for x in os.environ.get("ORION_DISCOS", "").split(os.pathsep) if x]
    else:
        import ctypes
        k = ctypes.windll.kernel32
        l = [Path("%s:\\" % chr(65 + i)) for i in range(26) if k.GetLogicalDrives() >> i & 1 and k.GetDriveTypeW("%s:\\" % chr(65 + i)) == 3]
    out = []
    for r in l:
        try:
            out.append((r, shutil.disk_usage(r).free))
        except OSError:
            pass
    return sorted(out, key=lambda x: -x[1])


def de(p):
    """El disco en el que está una ruta."""
    p = Path(p).resolve()
    return next((r for r, _ in sorted(fijos(), key=lambda x: -len(str(x[0]))) if p.is_relative_to(r.resolve())), Path(p.anchor))


def escribible(d):
    try:
        d.mkdir(parents=True, exist_ok=True)
        t = d / ".prueba"
        t.write_bytes(b"x")
        t.unlink()
        return True
    except OSError:
        return False
