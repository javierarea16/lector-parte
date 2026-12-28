"""python pc/bajar_voz.py CARPETA_TEMPORAL DESTINO — baja los modelos de la voz (publicados por el proyecto sherpa-onnx en
GitHub), comprueba que son exactamente los probados (sha256) y deja en DESTINO solo lo que hace falta."""
import hashlib
import os
import shutil
import sys
import tarfile
import urllib.request

BASE = "https://github.com/k2-fsa/sherpa-onnx/releases/download/"
tmp, destino = sys.argv[1:3]
COSAS = [("asr-models/sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8.tar.bz2", "7a38ed8b13f014ad632b09ff8d22e0c6f1359dd046af9235d281dfae841b9ab9"),
         ("tts-models/vits-piper-es_ES-sharvard-medium.tar.bz2", "b30a7a83df0518f0ee1c7039506648cade99f1f9b498fc49ed2ced2e2536bb5a"),
         ("asr-models/silero_vad.onnx", "9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6"),
         ("speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx", "ce2c5db3fb2c438f1d58de35577c951bc27ea0d41ef74968de4a480a1a59e39b")]
os.makedirs(os.path.join(destino, "habla"), exist_ok=True)
for ruta, sha in COSAS:
    f = os.path.join(tmp, os.path.basename(ruta))
    urllib.request.urlretrieve(BASE + ruta, f)
    with open(f, "rb") as fh:
        if hashlib.file_digest(fh, "sha256").hexdigest() != sha:
            sys.exit(f"{ruta}: no es el archivo esperado")
    if f.endswith(".bz2"):
        with tarfile.open(f) as t:
            t.extractall(tmp, filter="data")
        os.remove(f)
    print(ruta, "bien")
d = os.path.join(tmp, "sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8")
shutil.rmtree(os.path.join(d, "test_wavs"))
shutil.move(d, os.path.join(destino, "oido"))
d = os.path.join(tmp, "vits-piper-es_ES-sharvard-medium")
shutil.move(os.path.join(d, "es_ES-sharvard-medium.onnx"), os.path.join(destino, "habla", "voz.onnx"))
for x in ("tokens.txt", "espeak-ng-data"):
    shutil.move(os.path.join(d, x), os.path.join(destino, "habla", x))
shutil.move(os.path.join(tmp, "silero_vad.onnx"), os.path.join(destino, "silencio.onnx"))
shutil.move(os.path.join(tmp, "wespeaker_en_voxceleb_resnet34_LM.onnx"), os.path.join(destino, "quien.onnx"))
