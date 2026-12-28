"""Reconocer la voz de la persona, para que otras (la tele, un compañero) no le den órdenes cuando escucha siempre.

Se enseña con tres frases. Queda guardado un resumen de la voz, no el sonido, en la carpeta de Windows del usuario.
Modelo: WeSpeaker ResNet34 (CC BY 4.0), con sherpa-onnx. No es una cerradura: una grabación puede engañarlo."""
import threading

UMBRAL, MINIMO, FRASES = .43, 1.0, 3           # parecido que hace falta · segundos hablados sin los que no se puede juzgar · frases para aprender


class Quien:
    def __init__(self, modelo, fichero):
        self.modelo, self.f, self.ext, self.cerrojo, self.nuevas = modelo, fichero, None, threading.Lock(), []
        self.suya = self._abre()

    def _abre(self):
        import numpy as np
        try:
            v = np.load(self.f, allow_pickle=False)
            return v / np.linalg.norm(v)
        except (OSError, ValueError):
            return None

    @property
    def sabe(self):
        return self.suya is not None

    def huella(self, x):
        """Sonido a 16 kHz, solo la parte hablada → vector."""
        import numpy as np
        import sherpa_onnx as S
        with self.cerrojo:
            if self.ext is None:
                self.ext = S.SpeakerEmbeddingExtractor(S.SpeakerEmbeddingExtractorConfig(model=str(self.modelo()), num_threads=2))
            s = self.ext.create_stream()
            s.accept_waveform(16000, x)
            s.input_finished()
            v = np.array(self.ext.compute(s), dtype=np.float32)
        return v / (np.linalg.norm(v) or 1)

    def es(self, x):
        """→ True si es la persona, o si no se puede saber."""
        if self.suya is None or len(x) < MINIMO * 16000:
            return True
        return float(self.huella(x) @ self.suya) >= UMBRAL

    def aprender(self, x):
        """Una frase más. → cuántas faltan; a la última se guarda."""
        import numpy as np
        if len(x) < 1.2 * 16000:
            return {"faltan": FRASES - len(self.nuevas), "corta": True}
        v = self.huella(x)
        if self.nuevas and float(v @ self.nuevas[0]) < UMBRAL:      # ha hablado otra persona, o había mucho ruido
            return {"faltan": FRASES - len(self.nuevas), "distinta": True}
        self.nuevas.append(v)
        if len(self.nuevas) == FRASES:
            m = np.mean(self.nuevas, axis=0)
            self.suya, self.nuevas = m / np.linalg.norm(m), []
            self.f.parent.mkdir(parents=True, exist_ok=True)
            with open(self.f, "wb") as fh:
                np.save(fh, self.suya)
            return {"faltan": 0}
        return {"faltan": FRASES - len(self.nuevas)}

    def empezar(self):
        self.nuevas = []

    def olvidar(self):
        self.suya, self.nuevas = None, []
        self.f.unlink(missing_ok=True)
