"""En GitHub: habla al programa compilado por un micrófono simulado y comprueba que la ventana se abre y se cierra bien."""
import os
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

EXE = str(Path("dist/Jarvis/Jarvis.exe").resolve())
URL = "http://127.0.0.1:47615"


def vivo():
    try:
        return urllib.request.urlopen(URL + "/api/vivo", timeout=2).status == 200
    except OSError:
        return False


def esperar(f, s=40):
    fin = time.time() + s
    while time.time() < fin:
        if f():
            return True
        time.sleep(.5)
    return False


s = subprocess.Popen([EXE, "--servir"])
assert esperar(vivo), "el servidor no arranca"
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                          "--use-file-for-fake-audio-capture=" + str(Path("voz.wav").resolve())])
    g = b.new_page(viewport={"width": 1366, "height": 768})
    errores = []
    g.on("pageerror", lambda e: errores.append(str(e)))
    g.goto(URL + "/ia/")
    print("voces:", g.evaluate("new Promise(r=>setTimeout(()=>r(speechSynthesis.getVoices().map(v=>v.lang+' '+v.name+' '+v.localService).slice(0,40)),1500))"))
    g.click("#mic")
    g.wait_for_timeout(1200)
    g.screenshot(path="escuchando.png")
    g.wait_for_selector("#cla", timeout=40000)          # ha entendido «abre los ajustes»
    print("oído:", g.inner_text("#yo"))
    g.screenshot(path="ajustes.png")
    assert not errores, errores
    b.close()
s.kill()
s.wait()
assert esperar(lambda: not vivo())

v = subprocess.Popen([EXE])                              # ahora como lo abre una persona
assert esperar(vivo), "no abre"
time.sleep(20)
assert v.poll() is None, "se ha cerrado solo"
mios = subprocess.run(["powershell", "-c", "Get-CimInstance Win32_Process -Filter \"name='msedge.exe'\" | ? { $_.CommandLine -like '*Jarvis*navegador*' } | % ProcessId"], capture_output=True, text=True).stdout.split()
assert mios, "no hay ventana"
for x in mios:
    subprocess.run(["taskkill", "/PID", x], capture_output=True)
if not esperar(lambda: v.poll() is not None, 25):
    for x in mios:
        subprocess.run(["taskkill", "/F", "/PID", x], capture_output=True)
assert esperar(lambda: v.poll() is not None, 25), "sigue abierto al cerrar la ventana"
print("abre y cierra bien")
