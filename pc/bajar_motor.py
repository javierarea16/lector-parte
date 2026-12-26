"""python pc/bajar_motor.py DESTINO — baja llama.cpp para Windows (Vulkan: sirve para NVIDIA, AMD, Intel y sin gráfica), comprueba que es el probado (sha256)
y añade las bibliotecas de Microsoft que necesita, por si el PC no las tiene."""
import hashlib
import io
import os
import shutil
import sys
import urllib.request
import zipfile

VERSION, SHA = "b12939", "c12b1deb323c3ec7158d6c16184fcd701b7da2ec5ad1c7d929c50931d3c14edf"
destino = sys.argv[1]
b = urllib.request.urlopen("https://github.com/ggml-org/llama.cpp/releases/download/%s/llama-%s-bin-win-vulkan-x64.zip" % (VERSION, VERSION)).read()
sha = hashlib.sha256(b).hexdigest()
print("sha256", sha)
if SHA and sha != SHA:
    sys.exit("No es el archivo esperado")
with zipfile.ZipFile(io.BytesIO(b)) as z:
    for n in z.namelist():
        f = os.path.basename(n)
        if f == "llama-server.exe" or f.endswith(".dll") or "LICENSE" in f:
            os.makedirs(destino, exist_ok=True)
            with z.open(n) as a, open(os.path.join(destino, f), "wb") as c:
                shutil.copyfileobj(a, c)
for f in ("msvcp140.dll", "msvcp140_1.dll", "vcruntime140.dll", "vcruntime140_1.dll", "vcomp140.dll"):
    o = os.path.join(os.environ["SystemRoot"], "System32", f)
    if os.path.isfile(o) and not os.path.exists(os.path.join(destino, f)):
        shutil.copy(o, destino)
print(len(os.listdir(destino)), "archivos,", sum(os.path.getsize(os.path.join(destino, f)) for f in os.listdir(destino)) >> 20, "MB")
