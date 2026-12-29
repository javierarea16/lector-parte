"""Oír y hablar sin internet, con los modelos de la carpeta «voz» (los mismos que Gestión de servicios IA):
oido/ (NVIDIA Canary 180M: de voz a texto) · habla/ (Piper, español de España) · silencio.onnx (Silero).
El sonido llega de la ventana del programa, se convierte en texto y no se guarda."""
import difflib
import io
import re
import threading
import time
import unicodedata
import wave
from pathlib import Path

import quien_habla

SR, PAUSA, CALLA, ESPERA, MAXIMO = 16000, .3, .62, 8, 30       # pausa en la que se empieza a transcribir · frecuencia · silencio que cierra la frase · espera sin hablar · frase más larga (s)
ABREV = [(r"\[\[([A-Z_]+)_(\d+)\]\]", lambda m: m[1].lower().replace("_", " ") + " " + m[2]), (r"\bQR\b", "cu erre"), (r"\bIA\b", "i a"), (r"\bPDF\b", "pe de efe"),
         (r"[«»\"“”*#|•]", " "), ("…", "."), (r"\b[A-ZÁÉÍÓÚÜÑ]{4,}\b", lambda m: m[0].lower())]


LENTO, TROZO = .1, 1.2                                          # segundos de cálculo por segundo de voz a partir de los que se transcribe por trozos; lo más corto que se entiende bien suelto
UNEN = {"a", "al", "ante", "con", "cual", "cuando", "de", "del", "desde", "donde", "el", "en", "entre", "es", "ese", "esta", "este", "hasta", "la", "las", "lo", "los", "me", "mi", "no", "o", "para", "pero", "por", "porque", "que", "se", "si",
        "sin", "sobre", "su", "también", "te", "un", "una", "y", "ya", "dile", "dime", "busca", "pon"}


# al modelo se le cae a veces la ñ y deja un hueco («ma ana»). Solo palabras que partidas no quieren decir nada
SIN_EÑE = re.compile(r"\b(ma (?=anas?\b)|espa (?=(?:a|ol(?:a|es|as)?)\b)|se (?=or(?:a|es|as|ita)?\b)|monta (?=as?\b)|compa (?=(?:er[oa]s?|[ií]as?)\b)|peque (?=[oa]s?\b)|cumplea (?=os\b)|ense (?=(?:a|ar|ame|anza)\b)|contrase (?=as?\b)|campa (?=as?\b)|oto (?=o\b)|tama (?=os?\b))", re.I)


def arregla(t):
    t = SIN_EÑE.sub(lambda m: m[1][:-1] + "ñ", t)
    return re.sub(r"\b(?:b\.? ?o\.? ?e\b\.?|beo\b)", "BOE", t, flags=re.I)


def une(l):
    """Los trozos de una misma frase, sin el punto ni la mayúscula que cada uno lleva por ir suelto."""
    l = [x for x in l if x]
    out = ""
    for i, x in enumerate(l):
        if i < len(l) - 1:
            x = x.rstrip(" .")
        p = x.split(" ", 1)[0]
        if i and p.lower().strip(",.") in UNEN:
            x = p.lower() + x[len(p):]
        out += (" " if out else "") + x
    return out


def se_parece(texto, nombre):
    """¿Puede que en ese texto lo hayan llamado? Con manga ancha: lo decide de verdad la página (VOZ.llamada)."""
    f = lambda s: re.sub(r"[^a-z]", "", "".join(c for c in unicodedata.normalize("NFD", s.lower()) if not unicodedata.combining(c)))
    p, n = [f(x) for x in texto.split()], f(nombre)
    return any(difflib.SequenceMatcher(None, x, n).ratio() >= .6 for x in p + [a + b for a, b in zip(p, p[1:])] if x)


class Voz:
    def __init__(self, carpeta, huella=None):
        self.quien = quien_habla.Quien(lambda: self.c / "quien.onnx", huella or carpeta / "mi_voz.npy")
        self.base, self.cerrojo, self.habla, self.oido = carpeta, threading.Lock(), None, None
        self.ritmo = 0                                       # lo que tarda este PC en transcribir un segundo de voz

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
        try:                                                 # con una frase de verdad: así ya se sabe si este PC es lento antes de la primera
            import numpy as np
            with wave.open(io.BytesIO(self.decir("Busca el informe de la semana pasada y dime qué pone."))) as w:
                a = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float32) / 32768
                self.texto(a, w.getframerate())
        except Exception:
            pass

    def texto(self, x, frecuencia=SR):
        with self.cerrojo:
            t0 = time.perf_counter()
            s = self.oido.create_stream()
            s.accept_waveform(frecuencia, x)
            self.oido.decode_stream(s)
            va = (time.perf_counter() - t0) / max(1.5, len(x) / frecuencia)
            self.ritmo = va if not self.ritmo else self.ritmo * .6 + va * .4
        return arregla(s.result.text.strip())

    def nuevo(self, siempre=False, aprende=False):
        return Frase(self, self._carga_oido(), siempre, aprende)

    def nota(self, sonido):
        """Una nota de voz entera (16 bits, 16 kHz), con sus pausas → texto. Se corta por los silencios en partes de menos de 20 s."""
        import numpy as np
        S = self._carga_oido()
        x = np.frombuffer(sonido[:len(sonido) // 2 * 2], dtype="<i2").astype(np.float32) / 32768
        x = np.concatenate([np.zeros(SR // 2, np.float32), x, np.zeros(SR, np.float32)])
        c = S.VadModelConfig()
        c.silero_vad.model = str(self.c / "silencio.onnx")
        c.silero_vad.threshold, c.silero_vad.min_silence_duration, c.silero_vad.min_speech_duration, c.silero_vad.max_speech_duration = .4, .3, .12, 18
        c.sample_rate = SR
        vad, partes = S.VoiceActivityDetector(c, buffer_size_in_seconds=60), []
        for i in range(0, len(x) - 511, 512):
            vad.accept_waveform(x[i:i + 512])
            while not vad.empty():
                a, b = vad.front.start, vad.front.start + len(vad.front.samples)
                vad.pop()
                if partes and b - partes[-1][0] < 18 * SR:
                    partes[-1][1] = b
                else:
                    partes.append([a, b])
        f = Frase(self, S)
        return " ".join(t for t in (f._texto(x[max(0, a - SR // 4):b + SR // 4]) for a, b in partes) if t)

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
        self.aprende, self.charla, self.nombre = aprende, True, ""      # charla: ya están hablando con él; si no, solo interesa si dicen su nombre
        self.np, self.voz, self.vista, self.siempre, self.quitado = np, voz, time.monotonic(), siempre, 0
        c = S.VadModelConfig()
        c.silero_vad.model = str(voz.c / "silencio.onnx")
        c.silero_vad.threshold, c.silero_vad.min_silence_duration, c.silero_vad.min_speech_duration = .45, .25, .12
        c.sample_rate = SR
        self.vad = S.VoiceActivityDetector(c, buffer_size_in_seconds=MAXIMO + 10)
        self.todo, self.n, self.pend, self.ini, self.ult, self.adelanto = [], 0, np.zeros(0, np.float32), None, 0, None
        self.lento, self.corte, self.hechos, self.hila = voz.ritmo > LENTO, 0, [], None      # en un PC lento, cada trozo entre pausas se transcribe mientras se sigue hablando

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
        calla = self.n - self.ult
        if not acaba and self.lento and self.charla and self.ini is not None and self.ult > self.corte and calla > .1 * SR and (self.ult - max(self.corte, self.ini) > TROZO * SR or calla > PAUSA * SR):
            self._otro_trozo()
        elif not acaba and not self.lento and self.charla and self.ini is not None and self.n - self.ult > PAUSA * SR and (not self.adelanto or self.adelanto[0] != self.ult):
            self._adelanta()                                 # casi siempre ha terminado: cuando se cumpla el silencio, el texto ya está
        if not acaba:
            return {"habla": habla, "fin": False, "texto": ""}
        if self.ini is None:
            return {"habla": False, "fin": True, "texto": ""}
        x = self._trozo()
        hablado = x[int(.4 * SR):max(int(.4 * SR), len(x) - (self.n - self.ult) + int(.1 * SR))]
        suya = None
        if self.siempre and not self.charla:                 # la tele o una charla ajena: que no cueste. Primero de quién es la voz y luego, si es largo, si al principio o al final lo llaman
            suya = self.voz.quien.es(hablado)
            if not suya or (len(x) > 7 * SR and not any(se_parece(self._texto(t), self.nombre) for t in (x[:int(3.5 * SR)], x[-3 * SR:]))):
                return {"habla": False, "fin": True, "texto": "", "suya": suya}
        if self.hechos:
            if self.ult > self.corte:
                self._otro_trozo()
            self.hila.join()
            texto = une([y[0] for y in self.hechos])
        elif self.adelanto and self.adelanto[0] == self.ult:
            self.adelanto[1].join()
            texto = self.adelanto[2][0]
        else:
            texto = self._texto(x)
        r = {"habla": False, "fin": True, "texto": texto}
        if self.aprende:
            return {**r, **self.voz.quien.aprender(hablado)}
        if self.siempre:                                     # con el botón ya se sabe quién habla
            r["suya"] = self.voz.quien.es(hablado) if suya is None else suya
        return r

    def _otro_trozo(self):
        """De donde se quedó hasta esta pausa. Van en orden, uno detrás de otro."""
        a, b = self.corte or self.ini - int(.7 * SR), self.ult + int(.2 * SR)
        x, antes, sale = self.np.concatenate(self.todo)[max(0, a - self.quitado):b - self.quitado], self.hila, [""]

        def va():
            if antes:
                antes.join()
            sale[0] = self._texto(x)
        self.corte = b
        self.hechos.append(sale)
        self.hila = threading.Thread(target=va, daemon=True)
        self.hila.start()

    def _trozo(self):
        return self.np.concatenate(self.todo)[max(0, self.ini - self.quitado - int(.7 * SR)):]

    def _texto(self, x):
        np = self.np
        x = np.concatenate([np.zeros(SR // 5, np.float32), x * min(.7 / (float(np.abs(x).max()) or 1), 20), np.zeros(SR // 5, np.float32)]).astype(np.float32)
        return self.voz.texto(x)

    def _adelanta(self):
        if self.adelanto and self.adelanto[1].is_alive():
            return                                           # todavía va con la pausa de antes
        x, sale = self._trozo(), [""]

        def va():
            sale[0] = self._texto(x)
        h = threading.Thread(target=va, daemon=True)
        self.adelanto = (self.ult, h, sale)
        h.start()
