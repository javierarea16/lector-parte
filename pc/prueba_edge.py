"""En GitHub: habla al programa compilado por un micrófono simulado y comprueba que la ventana se abre y se cierra bien."""
import json
import re
import subprocess
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

EXE = str(Path("dist/Orion/Orion.exe").resolve())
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
    b = p.chromium.launch(channel="msedge", args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required",
                          "--use-file-for-fake-audio-capture=" + str(Path("orden.wav").resolve())])
    g = b.new_page(viewport={"width": 1366, "height": 768})
    errores = []
    g.on("pageerror", lambda e: errores.append(str(e)))
    g.goto(URL + "/ia/")
    g.click("#mic")
    g.wait_for_timeout(1200)
    g.screenshot(path="escuchando.png")
    g.wait_for_selector("#cla", timeout=40000)          # ha entendido «abre los ajustes»
    print("oído:", g.inner_text("#yo"))
    g.screenshot(path="ajustes.png")
    # manejar el ordenador de principio a fin, con las respuestas de la IA simuladas y el Bloc de notas de verdad
    cola, pedidas = [], []

    def ia(r):
        pedidas.append(r.request.post_data_json["contents"][0]["parts"][-1]["text"])
        x = cola.pop(0)
        r.fulfill(json={"candidates": [{"content": {"parts": [{"text": json.dumps(x(pedidas[-1]) if callable(x) else x)}]}}]}, headers={"access-control-allow-origin": "*"})
    g.route("https://generativelanguage.googleapis.com/**", ia)
    g.evaluate("localStorage.setItem('ia_ajustes', JSON.stringify({claves: {gemini: 'X'}, habla: false, serie: 4}))")
    g.reload()
    campo = lambda t: int(re.search(r"^(\d+)\. (?:Document|Edit)", t, re.M)[1])
    cola += [{"hago": "Abro el Bloc de notas", "pasos": [{"a": "abrir", "nombre": "Notepad"}]},
             lambda t: {"hago": "Escribo", "plan": ["Escribir", "Comprobar"], "voy": 1, "pasos": [{"a": "escribir", "n": campo(t), "texto": "Hola, señor. ¿Qué tal?"}]},
             lambda t: {"fin": True, "di": "Escrito." if "Hola, señor. ¿Qué tal?" in t else "NO SE VE"}]
    g.fill("#orden", "usa el ordenador para escribir un saludo")
    g.press("#orden", "Enter")
    g.click("[data-txt]")
    try:
        g.wait_for_selector("text=Lo que he hecho", timeout=60000)      # wait_for_function no: la CSP no deja evaluar textos
        g.wait_for_timeout(1500)
    finally:
        print("dice:", g.inner_text("#el"), "|", g.inner_text("#raiz").replace("\n", " "))
        print(pedidas[-1][-1500:] if pedidas else "nada")
        g.screenshot(path="manejar.png")
    assert g.inner_text("#el") == "Escrito."
    assert not errores, errores
    b.close()
s.kill()
s.wait()
assert esperar(lambda: not vivo())

v = subprocess.Popen([EXE])                              # ahora como lo abre una persona
assert esperar(vivo), "no abre"
time.sleep(20)
assert v.poll() is None, "se ha cerrado solo"
mios = subprocess.run(["powershell", "-c", "Get-CimInstance Win32_Process -Filter \"name='msedge.exe'\" | ? { $_.CommandLine -like '*Orion*navegador*' } | % ProcessId"], capture_output=True, text=True).stdout.split()
assert mios, "no hay ventana"
t = Path("dist/Orion/arranque.txt").read_text(encoding="utf-8")
print(t)
assert "La ventana se ve." in t and "No se ve" not in t and "FALLO" not in t
for x in mios:
    subprocess.run(["taskkill", "/PID", x], capture_output=True)
if not esperar(lambda: v.poll() is not None, 25):
    for x in mios:
        subprocess.run(["taskkill", "/F", "/PID", x], capture_output=True)
assert esperar(lambda: v.poll() is not None, 25), "sigue abierto al cerrar la ventana"
assert Path("dist/Orion/Memoria").is_dir() and Path("dist/Orion/Datos").is_dir(), "la memoria no está en la carpeta del programa"
print("abre y cierra bien")
