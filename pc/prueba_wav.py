"""Pasa un wav mono de 16 bits a 16 kHz, con un silencio al final. Uso: prueba_wav.py entrada salida"""
import array
import sys
import wave

with wave.open(sys.argv[1]) as w:
    f, a = w.getframerate(), array.array("h", w.readframes(w.getnframes()))
b = array.array("h")
for i in range(int(len(a) * 16000 / f) - 1):
    x = i * f / 16000
    k = int(x)
    b.append(int(a[k] + (a[min(k + 1, len(a) - 1)] - a[k]) * (x - k)))
silencio = array.array("h", [0] * 16000)
with wave.open(sys.argv[2], "wb") as w:
    w.setparams((1, 2, 16000, 0, "NONE", ""))
    w.writeframes((silencio + b + silencio * 3).tobytes())
