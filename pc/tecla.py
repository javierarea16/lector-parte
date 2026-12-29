"""Una tecla para llamar a Orión desde cualquier programa: Ctrl + Alt + espacio. Windows avisa solo de esa combinación; no se lee ninguna otra tecla."""
import sys
import threading

_ve, _n, _puesta = threading.Condition(), 0, False
MOD_ALT, MOD_CTRL, MOD_SIN_REPETIR, ESPACIO, WM_HOTKEY = 1, 2, 0x4000, 0x20, 0x312


def pulsada():
    global _n
    with _ve:
        _n += 1
        _ve.notify_all()


def espera(visto, plazo=20):
    """Vuelve cuando se pulsa, o a los 20 s sin nada. visto: lo último que la página sabía (0 al empezar)."""
    with _ve:
        if visto <= 0:
            return {"n": _n or -1, "puesta": _puesta, "va": False}
        _ve.wait_for(lambda: _n > visto, plazo)
        return {"n": _n, "puesta": _puesta, "va": _n > visto}


def velar():
    if sys.platform == "win32":
        threading.Thread(target=_vela, daemon=True).start()


def _vela():
    global _puesta
    import ctypes
    from ctypes import wintypes
    u = ctypes.WinDLL("user32", use_last_error=True)
    if not u.RegisterHotKey(None, 1, MOD_ALT | MOD_CTRL | MOD_SIN_REPETIR, ESPACIO):
        return                                               # la usa otro programa
    _puesta = True
    m = wintypes.MSG()
    while u.GetMessageW(ctypes.byref(m), None, 0, 0) > 0:
        if m.message == WM_HOTKEY:
            pulsada()
