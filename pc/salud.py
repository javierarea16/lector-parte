"""Cómo va el PC: procesador, memoria y disco del programa, en tanto por ciento. Solo se enseña en la pantalla principal."""
import ctypes
import shutil
import sys

_antes = None


def _cpu():
    """Uso desde la última vez que se preguntó. None la primera."""
    global _antes
    if sys.platform != "win32":
        return None
    libre, nucleo, usuario = ctypes.c_ulonglong(), ctypes.c_ulonglong(), ctypes.c_ulonglong()
    if not ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(libre), ctypes.byref(nucleo), ctypes.byref(usuario)):
        return None
    ahora, antes = (libre.value, nucleo.value + usuario.value), _antes      # el tiempo de núcleo ya incluye el libre
    _antes = ahora
    if not antes or ahora[1] <= antes[1]:
        return None
    return round(100 * (1 - (ahora[0] - antes[0]) / (ahora[1] - antes[1])))


class _Memoria(ctypes.Structure):
    _fields_ = [("largo", ctypes.c_ulong), ("carga", ctypes.c_ulong)] + [(n, ctypes.c_ulonglong) for n in ("total", "libre", "tp", "lp", "tv", "lv", "le")]


def estado(raiz):
    r = {"cpu": _cpu(), "ram": None, "disco": None, "nombre": raiz.drive or "del programa"}
    if sys.platform == "win32":
        m = _Memoria()
        m.largo = ctypes.sizeof(m)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)):
            r["ram"] = m.carga
    try:
        d = shutil.disk_usage(raiz)
        r["disco"], r["libre"] = round(100 * d.used / d.total), round(d.free / 1e9)
    except OSError:
        pass
    return r
