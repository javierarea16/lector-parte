"""python pc/prueba_quien.py CARPETA_VOZ — aprende una voz sintética y comprueba que distingue la otra, con frases enteras como las del micrófono."""
import io
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

import voz_pc


def frase(v, texto, mujer, **k):
    """La frase entra a trozos, como desde la ventana, con silencio alrededor."""
    with wave.open(io.BytesIO(v.decir(texto, mujer))) as w:
        x, r = np.frombuffer(w.readframes(w.getnframes()), "<i2"), w.getframerate()
    x = np.interp(np.arange(0, len(x), r / 16000), np.arange(len(x)), x)
    x = np.concatenate([np.zeros(12000), x * .6, np.zeros(24000)]).astype("<i2").tobytes()
    f = v.nuevo(**k)
    for i in range(0, len(x), 8000):
        s = f.oir(x[i:i + 8000], False)
        if s["fin"]:
            return s
    raise SystemExit("no acaba")


with tempfile.TemporaryDirectory() as t:
    v = voz_pc.Voz(Path(sys.argv[1]).resolve(), Path(t) / "x" / "mi_voz.npy")
    L = ["Orión, abre el correo y léeme lo último que ha llegado.", "Orión, dime qué tengo mañana en el calendario y si va a llover.", "Orión, busca en la memoria el informe de la semana pasada."]
    assert frase(v, L[0], True, siempre=True)["suya"]                     # sin conocer a nadie, hace caso a todos
    v.quien.empezar()
    assert [frase(v, L[0], False, aprende=True)["faltan"], frase(v, L[1], True, aprende=True).get("distinta"), frase(v, L[1], False, aprende=True)["faltan"], frase(v, L[2], False, aprende=True)["faltan"]] == [2, True, 1, 0]
    otra = voz_pc.Voz(Path(sys.argv[1]).resolve(), Path(t) / "x" / "mi_voz.npy")
    assert otra.quien.sabe
    for s in ("Orión, abre la calculadora.", "Pon el volumen al treinta y dime la hora."):
        assert frase(otra, s, False, siempre=True)["suya"] and not frase(otra, s, True, siempre=True)["suya"], s
    otra.quien.olvidar()
    assert not otra.quien.sabe and not (Path(t) / "x" / "mi_voz.npy").exists()
print("quién habla: bien")
