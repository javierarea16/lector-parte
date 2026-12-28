"""Buscar por el significado: «¿quién arregla el tejado?» encuentra «el contratista de la cubierta». Todo dentro de este PC.

Un modelo pequeño (EmbeddingGemma 300M, 329 MB) convierte cada trozo en 256 números; los parecidos en sentido quedan cerca.
Usa el mismo motor que la IA de este PC, siempre con el procesador, y se descarga solo si la persona lo pide."""
import json
import os
import time
import urllib.error
import urllib.request

import numpy as np

import ia_local

ARCHIVO = ("embeddinggemma-300M-Q8_0.gguf", 328577056, "a0f7b4e13c397a6e1b32c2de75b1f65a14c92ec524d5f674d94a4290a1c4969b")
URL = "https://huggingface.co/unsloth/embeddinggemma-300m-GGUF/resolve/main/" + ARCHIVO[0]
LARGO, TANDA = 256, 8                      # el modelo admite quedarse con los primeros 256 números


class Sentido(ia_local.Local):
    modelo = "Sentido"

    def _archivos(self):
        n, t, sha = ARCHIVO
        return [(self.base / self.modelo / n, t, sha, URL)]

    def estado(self):
        return {"lista": self.lista, "bajando": self.bajando, "fallo": self.fallo, "total": ARCHIVO[1], "van": self.van}

    def _arranca(self):
        if self.p and self.p.poll() is None:
            return
        f = self._archivos()[0][0]
        hilos = str(max(1, (os.cpu_count() or 2) // 2))
        if not self._lanza(["-m", f.name, "--embeddings", "--pooling", "mean", "-c", "2048", "-b", "2048", "-ub", "2048", "-np", "1", "-t", hilos, "--device", "none"], f.parent, "sentido.txt", 60):
            raise ia_local.Error("La búsqueda por significado no arranca.")

    def _numeros(self, textos):
        with self.cerrojo:
            self.uso = time.monotonic() + ia_local.QUIETA
            try:
                self._arranca()
                r = json.load(ia_local.abrir(urllib.request.Request(self.url + "/v1/embeddings", json.dumps({"input": textos}).encode(), {"Content-Type": "application/json", "Authorization": "Bearer " + self.clave}), timeout=300))
                v = np.array([x["embedding"] for x in sorted(r["data"], key=lambda x: x["index"])], "f4")[:, :LARGO]
            except (OSError, ValueError, KeyError, IndexError):
                self.parar()
                raise ia_local.Error("La búsqueda por significado se ha parado.")
            finally:
                self.uso = time.monotonic()
        return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)

    def trozos(self, l):
        """[(título, texto), …] → un vector por trozo, en bytes para guardarlos."""
        return [x.astype("f2").tobytes() for x in self._numeros(["title: %s | text: %s" % (t or "none", x[:1500]) for t, x in l])]

    def pregunta(self, t):
        return self._numeros(["task: search result | query: " + t[:1500]])[0]


def parecidos(pregunta, filas):
    """filas: [(clave, bytes), …] → [(parecido, clave), …] de más a menos."""
    if not filas:
        return []
    m = np.frombuffer(b"".join(b for _, b in filas), "f2").reshape(len(filas), LARGO).astype("f4")
    p = m @ pregunta
    return [(float(p[i]), filas[i][0]) for i in np.argsort(-p)]
