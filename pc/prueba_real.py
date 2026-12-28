"""En GitHub, solo en las ramas: sin nada simulado, la IA de este PC (la mediana, sin gráfica) maneja el Bloc de notas."""
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:47615"
s = subprocess.Popen([str(Path("dist/Jarvis/Jarvis.exe").resolve()), "--servir"], env={**os.environ, "JARVIS_IA": "4B"})
for _ in range(80):
    try:
        urllib.request.urlopen(URL + "/api/vivo", timeout=2)
        break
    except OSError:
        time.sleep(.5)
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    g = b.new_page(viewport={"width": 1366, "height": 1500})
    g.on("pageerror", lambda e: print("ERROR", e))
    subprocess.run(["taskkill", "/F", "/IM", "notepad.exe"], capture_output=True)      # el de la prueba anterior
    g.goto(URL + "/ia/")
    g.fill("#orden", "ajustes")
    g.press("#orden", "Enter")
    g.select_option("#ia", "local")
    g.click("[data-ia=instalar]")
    g.wait_for_selector("text=Instalada: Qwen3.5 4B", timeout=300000)
    g.screenshot(path="ajustes_local.png")
    # la memoria: dos archivos inventados en una carpeta privada y una pregunta que solo se contesta con ellos
    g.evaluate("""async () => {
        const o = d => fetch('/api/memoria', { method: 'POST', body: JSON.stringify(d) }).then(r => r.json());
        console.log(JSON.stringify(await o({ que: 'crear', nombre: 'Obra', es: 'La reforma del almacén' })));
        for (const [n, t] of [['acta.txt', 'La reforma del almacén acaba el 14 de marzo. El encargado es el taller Robledo.'], ['otros.txt', 'El taller Robledo abre de ocho a tres.']])
            await fetch('/api/memoria/subir?carpeta=Obra&nombre=' + n, { method: 'POST', body: t });
    }""")
    t = time.time()
    g.fill("#orden", "¿qué día acaba la reforma del almacén?")
    g.press("#orden", "Enter")
    try:
        g.wait_for_selector("#el:has-text('14 de marzo')", timeout=300000)
    finally:
        print("MEMORIA: %.0f s" % (time.time() - t), g.inner_text("#el"), "|", g.inner_text("#raiz")[:600].replace("\n", " "))
        g.screenshot(path="memoria.png")
    t = time.time()
    g.fill("#orden", "maneja el ordenador para abrir Notepad y escribir una lista con los siete días de la semana")
    g.press("#orden", "Enter")
    g.click("[data-txt]")
    try:
        g.wait_for_selector("text=Lo que he hecho", timeout=480000)
        g.wait_for_timeout(1500)
    finally:
        print("REAL: %.0f s" % (time.time() - t), g.inner_text("#el"), "|", g.inner_text("#raiz").replace("\n", " "))
        print("\n".join(g.evaluate("() => CONTROL.traza")))
        from PIL import ImageGrab
        ImageGrab.grab().save("escritorio.png")
    import uiautomation as A
    w = A.WindowControl(searchDepth=1, ClassName="Notepad")
    c = w.EditControl(searchDepth=1) if w.EditControl(searchDepth=1).Exists(3) else w.DocumentControl()
    hecho = c.GetValuePattern().Value.lower()
    print("REAL en el Bloc de notas:", repr(hecho))
    b.close()
s.kill()
sys.exit(0 if hecho.count("domingo") == hecho.count("lunes") == 1 else 1)
