"""Deja en orden.wav la frase indicada, dicha por la propia voz del programa. Uso: prueba_voz.py carpeta_voz salida.wav "frase" """
import array
import io
import sys
import wave
from pathlib import Path

import voz_pc

with wave.open(io.BytesIO(voz_pc.Voz(Path(sys.argv[1]).resolve()).decir(sys.argv[3]))) as w:
    f, a = w.getframerate(), array.array("h", w.readframes(w.getnframes()))
b = array.array("h", [0] * 16000)
for i in range(int((len(a) - 1) * 16000 / f)):
    x = i * f / 16000
    k = int(x)
    b.append(int(a[k] + (a[k + 1] - a[k]) * (x - k)))
b.extend([0] * 48000)
with wave.open(sys.argv[2], "wb") as w:
    w.setparams((1, 2, 16000, 0, "NONE", ""))
    w.writeframes(b.tobytes())
