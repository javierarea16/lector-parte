"""Lo que se hace al instante, sin IA: volumen, música, brillo, bloquear, ver el escritorio y cómo está el PC. Solo Windows."""
import ctypes
import os
import subprocess
import sys
import time
from pathlib import Path

from equipo import Error

TECLA = {"calla": 0xAD, "baja": 0xAE, "sube": 0xAF, "siguiente": 0xB0, "anterior": 0xB1, "musica": 0xB3}
DORMIDO = 0x08000000


def _pulsa(vk, veces=1):
    u = ctypes.windll.user32
    for _ in range(veces):
        u.keybd_event(vk, 0, 1, 0)
        u.keybd_event(vk, 0, 3, 0)
        time.sleep(.004)


def _brillo(n, relativo):
    # la orden es fija: solo cambian dos números ya comprobados
    o = ("$b=(Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness -ErrorAction Stop|Select-Object -First 1).CurrentBrightness;$n=[Math]::Max(5,[Math]::Min(100,%s%d));"
         "Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods -ErrorAction Stop|Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{Timeout=[uint32]1;Brightness=[byte]$n}|Out-Null;$n") % ("$b+" if relativo else "", n)
    r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", o], capture_output=True, text=True, timeout=20, creationflags=DORMIDO)
    if r.returncode or not r.stdout.strip().isdigit():
        raise Error("Esta pantalla no deja cambiar el brillo desde Windows.")
    return int(r.stdout)


def bateria():
    class B(ctypes.Structure):
        _fields_ = [("red", ctypes.c_ubyte), ("estado", ctypes.c_ubyte), ("tanto", ctypes.c_ubyte), ("ahorro", ctypes.c_ubyte), ("queda", ctypes.c_ulong), ("total", ctypes.c_ulong)]
    b = B()
    if not ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(b)) or b.estado & 128 or b.tanto > 100:
        return None
    return {"tanto": b.tanto, "enchufado": b.red == 1, "minutos": b.queda // 60 if b.queda < 10**6 else 0}


def grandes(casa=None, tope=8, plazo=20):
    """Los archivos que más ocupan en Descargas, Escritorio, Documentos y Vídeos. Solo mira: no borra nada."""
    fin, l = time.monotonic() + plazo, []
    for n in ("Downloads", "Desktop", "Documents", "Videos"):
        for d, ds, fs in os.walk(Path(casa or Path.home()) / n):
            ds[:] = [x for x in ds if not x.startswith((".", "$"))]
            for f in fs:
                try:
                    l.append((os.path.getsize(os.path.join(d, f)), os.path.join(d, f)))
                except OSError:
                    pass
            if time.monotonic() > fin:
                break
    return [{"nombre": os.path.basename(p), "donde": os.path.dirname(p), "gb": round(t / 1e9, 1)} for t, p in sorted(l, reverse=True)[:tope] if t > 1e8]


def hacer(que, n=0):
    if que == "grandes":
        return {"grandes": grandes()}
    if sys.platform != "win32":
        raise Error("Eso solo funciona en Windows.")
    if que in TECLA:
        _pulsa(TECLA[que], 5 if que in ("sube", "baja") else 1)      # cada pulsación son dos puntos
    elif que == "volumen":
        n = max(0, min(100, n))
        _pulsa(TECLA["baja"], 50)
        _pulsa(TECLA["sube"], round(n / 2))
    elif que == "brillo":
        return {"n": _brillo(max(5, min(100, n)), False)}
    elif que in ("mas_brillo", "menos_brillo"):
        return {"n": _brillo(20 if que == "mas_brillo" else -20, True)}
    elif que == "bloquea":
        ctypes.windll.user32.LockWorkStation()
    elif que == "escritorio":
        u = ctypes.windll.user32
        for vk, f in ((0x5B, 1), (0x44, 0), (0x44, 2), (0x5B, 3)):
            u.keybd_event(vk, 0, f, 0)
    elif que == "bateria":
        return {"bateria": bateria()}
    elif que == "limpieza":
        os.startfile("ms-settings:storagesense")
    else:
        raise Error("No sé hacer eso.")
    return {}
