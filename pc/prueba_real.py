"""En GitHub, solo en las ramas: sin nada simulado, la IA de este PC (la mediana, sin gráfica) maneja el Bloc de notas."""
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

URL = "http://127.0.0.1:47615"
s = subprocess.Popen([str(Path("dist/Orion/Orion.exe").resolve()), "--servir"], env={**os.environ, "ORION_IA": "4B"})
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
    try:                                                                # 3,4 GB: según el día, la descarga va a 5 o a 40 MB por segundo
        for i in range(44):
            g.wait_for_timeout(30000)
            if g.locator("text=Instalada: Qwen3.5 4B").count():
                break
            print("INSTALA:", " | ".join(x for x in g.inner_text("#raiz").split("\n") if "GB" in x or "descarg" in x.lower())[:300], flush=True)
        g.wait_for_selector("text=Instalada: Qwen3.5 4B", timeout=5000)
    finally:
        g.screenshot(path="ajustes_local.png")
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
        g.wait_for_function("() => !document.querySelector('#el').textContent.endsWith('…')", timeout=120000)      # que acabe de escribir
        g.wait_for_timeout(3000)
    finally:
        print("MEMORIA: %.0f s" % (time.time() - t), g.inner_text("#el"), "|", g.inner_text("#raiz")[:600].replace("\n", " "))
        g.screenshot(path="memoria.png")
    # la búsqueda por significado, con el modelo de verdad: cuánto se parecen lo que va junto y lo que no
    sys.path.insert(0, "pc")
    import sentido
    v = sentido.Sentido(Path("sentido_prueba").resolve(), Path("motor").resolve())
    v._baja()
    assert v.lista, v.fallo
    P = [("¿Quién arregla el tejado?", "El contratista de la cubierta es el taller Robledo."), ("¿Cuándo puedo coger vacaciones?", "Los permisos de descanso anual se piden antes del 15 de mayo."), ("teléfono del médico", "Para avisar a la enfermería, llama a la extensión 214."),
         ("¿Cuánto costó el coche?", "Factura de la furgoneta: 18.300 euros con impuestos."), ("ruedas gastadas", "Hay que cambiar los neumáticos delanteros en la próxima revisión.")]
    ts = v.trozos([("", x) for _, x in P])
    for i, (q, _) in enumerate(P):
        l = sentido.parecidos(v.pregunta(q), list(enumerate(ts)))
        print("SIGNIFICADO:", q, "| suyo %.2f" % next(x for x, k in l if k == i), "| mejor ajeno %.2f" % max(x for x, k in l if k != i))
        assert l[0][1] == i, l
    v.parar()
    # el modelo pequeño a veces escribe mal una palabra: el programa tiene que acabar siempre, y el texto, salir bien al menos una de dos veces
    for vez in (1, 2):
        subprocess.run(["taskkill", "/F", "/IM", "notepad.exe"], capture_output=True)
        if vez == 2:
            g.reload()
            g.wait_for_timeout(1500)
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
        if hecho.count("domingo") == hecho.count("lunes") == 1:
            break
    b.close()
s.kill()
sys.exit(0 if hecho.count("domingo") == hecho.count("lunes") == 1 else 1)
