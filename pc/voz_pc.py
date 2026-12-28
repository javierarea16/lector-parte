"""Oír y hablar sin internet, con los modelos de la carpeta «voz» (los mismos que Gestión de servicios IA):
oido/ (NVIDIA Canary 180M: de voz a texto) · habla/ (Piper, español de España) · silencio.onnx (Silero).
El sonido llega de la ventana del programa, se convierte en texto y no se guarda."""
import io
import re
import threading
import time
import wave
from pathlib import Path

import quien_habla

SR, CALLA, ESPERA, MAXIMO = 16000, .7, 8, 30       # frecuencia · silencio que cierra la frase · espera sin hablar · frase más larga (s)
ABREV = [(r"\[\[([A-Z_]+)_(\d+)\]\]", lambda m: m[1].lower().replace("_", " ") + " " + m[2]), (r"\bQR\b", "cu erre"), (r"\bIA\b", "i a"), (r"\bPDF\b", "pe de efe"),
         (r"[«»\"“”*#|•]", " "), ("…", "."), (r"\b[A-ZÁÉÍÓÚÜÑ]{4,}\b", lambda m: m[0].lower())]


class Voz:
    def __init__(self, carpeta, huella=None):
        self.quien = quien_habla.Quien(lambda: self.c / "quien.onnx", huella or carpeta / "mi_voz.npy")
        self.base, self.cerrojo, self.habla, self.oido = carpeta, threading.Lock(), None, None

    @property
    def c(self):
        return Path() if Path.cwd() == self.base else self.base

    def _carga_oido(self):
        import os

        import sherpa_onnx as S
        with self.cerrojo:
            if not self.oido:
                h = max(1, min(4, (os.cpu_count() or 2) // 2))
                d = self.c / "oido"
                self.oido = S.OfflineRecognizer.from_nemo_canary(encoder=str(d / "encoder.int8.onnx"), decoder=str(d / "decoder.int8.onnx"), tokens=str(d / "tokens.txt"),
                                                                 src_lang="es", tgt_lang="es", num_threads=h)
        return S

    def _carga_habla(self):
        import os

        import sherpa_onnx as S
        with self.cerrojo:
            if not self.habla:
                d = self.c / "habla"
                self.habla = S.OfflineTts(S.OfflineTtsConfig(model=S.OfflineTtsModelConfig(num_threads=max(1, min(4, (os.cpu_count() or 2) // 2)), vits=S.OfflineTtsVitsModelConfig(
                    model=str(d / "voz.onnx"), tokens=str(d / "tokens.txt"), data_dir=str(d / "espeak-ng-data")))))

    def preparar(self):
        self._carga_oido()
        self._carga_habla()

    def nuevo(self, siempre=False, aprende=False):
        return Frase(self, self._carga_oido(), siempre, aprende)

    def decir(self, texto, mujer=False):
        """→ wav"""
        import numpy as np
        for a, b in ABREV:
            texto = re.sub(a, b, texto)
        self._carga_habla()
        with self.cerrojo:
            a = self.habla.generate(texto.strip()[:600] or ".", sid=1 if mujer else 0, speed=1.05)
        x = (np.clip(np.asarray(a.samples, dtype=np.float32), -1, 1) * 32767).astype("<i2")
        s = io.BytesIO()
        with wave.open(s, "wb") as w:
            w.setparams((1, 2, a.sample_rate, 0, "NONE", ""))
            w.writeframes(x.tobytes())
        return s.getvalue()


class Frase:
    """Lo que se dice hasta el primer silencio. Con «siempre» espera a que alguien hable todo lo que haga falta."""

    def __init__(self, voz, S, siempre=False, aprende=False):
        import numpy as np
        self.aprende = aprende
        self.np, self.voz, self.vista, self.siempre, self.quitado = np, voz, time.monotonic(), siempre, 0
        c = S.VadModelConfig()
        c.silero_vad.model = str(voz.c / "silencio.onnx")
        c.silero_vad.threshold, c.silero_vad.min_silence_duration, c.silero_vad.min_speech_duration = .45, .25, .12
        c.sample_rate = SR
        self.vad = S.VoiceActivityDetector(c, buffer_size_in_seconds=MAXIMO + 10)
        self.todo, self.n, self.pend, self.ini, self.ult = [], 0, np.zeros(0, np.float32), None, 0

    def oir(self, sonido, fin):
        """→ {'habla': …, 'fin': …, 'texto': …}. El texto llega al final."""
        np = self.np
        self.vista = time.monotonic()
        t = np.frombuffer(sonido[:len(sonido) // 2 * 2], dtype="<i2").astype(np.float32) / 32768
        self.todo.append(t)
        self.n += len(t)
        self.pend = np.concatenate([self.pend, t])
        while len(self.pend) >= 512:
            self.vad.accept_waveform(self.pend[:512])
            self.pend = self.pend[512:]
            if self.vad.is_speech_detected():
                self.ult = self.n
                self.ini = self.n if self.ini is None else self.ini
            while not self.vad.empty():
                self.vad.pop()
        while self.ini is None and self.siempre and self.n - self.quitado > 3 * SR and len(self.todo) > 1:
            self.quitado += len(self.todo.pop(0))       # el silencio no se acumula
        habla = self.ini is not None and self.n - self.ult < SR * .3
        acaba = fin or self.n - (self.ini or self.n if self.siempre else 0) > MAXIMO * SR or (self.ini is not None and self.n - self.ult > CALLA * SR) or (self.ini is None and not self.siempre and self.n > ESPERA * SR)
        if not acaba:
            return {"habla": habla, "fin": False, "texto": ""}
        if self.ini is None:
            return {"habla": False, "fin": True, "texto": ""}
        x = np.concatenate(self.todo)[max(0, self.ini - self.quitado - int(.7 * SR)):]
        hablado = x[int(.4 * SR):max(int(.4 * SR), len(x) - (self.n - self.ult) + int(.1 * SR))]
        x = np.concatenate([np.zeros(SR // 5, np.float32), x * min(.7 / (float(np.abs(x).max()) or 1), 20), np.zeros(SR // 5, np.float32)]).astype(np.float32)
        with self.voz.cerrojo:
            s = self.voz.oido.create_stream()
            s.accept_waveform(SR, x)
            self.voz.oido.decode_stream(s)
        r = {"habla": False, "fin": True, "texto": s.result.text.strip()}
        if self.aprende:
            return {**r, **self.voz.quien.aprender(hablado)}
        if self.siempre:                                     # con el botón ya se sabe quién habla
            r["suya"] = self.voz.quien.es(hablado)
        return r
