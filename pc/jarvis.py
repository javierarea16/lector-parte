"""Jarvis para Windows: abre la página «ia» en una ventana propia y reconoce la voz en este PC.

La página se sirve solo a este ordenador (127.0.0.1). El sonido del micrófono se convierte aquí en texto
con Vosk, sin internet y sin guardarlo. Lo único que sale a internet es lo que la página manda a la IA.

    Jarvis.exe                       abre el programa
    Jarvis.exe --servir              solo el servidor (pruebas)
    Jarvis.exe --comprobar voz.wav   comprueba que está completo; el resultado queda en comprobar.txt
"""
import json
import os
import subprocess
import sys
import threading
import time
import traceback
import urllib.request
import uuid
import wave
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

import equipo

VERSION = "1.1"
PUERTO = 47615                       # fijo: el navegador guarda la clave y los ajustes por dirección y puerto
BASE = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))
MODELO = BASE / "modelo_voz"
CARPETA = Path(os.environ.get("LOCALAPPDATA") or Path.home()) / "Jarvis"
CARPETAS_WEB = ("/ia/", "/web/", "/vehiculos/")
MAX_SONIDO = 1_000_000

ultimo_aviso = time.monotonic()
cerrojo = threading.Lock()
oidos = {}                           # id -> [reconocedor, frases ya cerradas, última vez]
modelo = None
pc = equipo.Equipo(CARPETA)
eligiendo = threading.Lock()


def orden_pc(d):
    """Lo que la página puede pedir sobre archivos y programas. Los límites están en equipo.py."""
    que, n, valor = str(d.get("que", "")), int(d.get("n") or 0), str(d.get("valor", ""))
    if que in ("elegir_carpeta", "elegir_programa"):
        if not eligiendo.acquire(blocking=False):
            raise equipo.Error("Ya hay una ventana abierta para elegir. Búscala en la barra de tareas.")
        try:
            ruta = equipo.elegir(que[7:])
        finally:
            eligiendo.release()
        if ruta:
            pc.poner_carpeta(ruta) if que == "elegir_carpeta" else pc.poner_programa(valor, ruta)
        return pc.estado()
    with pc.cerrojo:
        if que == "estado":
            return pc.estado()
        if que == "web":
            if not valor.startswith(("http://", "https://")):
                valor = "https://" + valor
            pc.poner_programa(str(d.get("nombre", "")), valor)
            return pc.estado()
        if que in ("quitar_carpeta", "quitar_programa"):
            pc.quitar(que[7:], n)
            return pc.estado()
        if que in ("buscar", "programa"):
            return getattr(pc, que)(valor)
        if que in ("abrir", "leer"):
            return getattr(pc, que)(n)
        if que in ("preparar", "hacer"):
            return getattr(pc, que)(str(d.get("accion", "")), n, valor)
        if que == "deshacer":
            return pc.deshacer()
        if que == "guardar":
            return pc.guardar(str(d.get("nombre", "")), valor)
    raise equipo.Error("No sé hacer eso.")


def cargar_modelo():
    global modelo
    with cerrojo:
        if modelo is None:
            import vosk
            vosk.SetLogLevel(-1)
            modelo = vosk.Model(str(MODELO))
    return modelo


def nuevo_oido():
    import vosk
    m = cargar_modelo()
    ahora, clave = time.monotonic(), uuid.uuid4().hex
    with cerrojo:
        for k in [k for k, v in oidos.items() if ahora - v[2] > 60]:
            del oidos[k]
        oidos[clave] = [vosk.KaldiRecognizer(m, 16000), "", ahora]
    return clave


def oir(clave, sonido, fin):
    """Añade sonido y devuelve lo entendido. «fin»: ha habido un silencio después de hablar."""
    with cerrojo:
        o = oidos[clave]
    r, o[2] = o[0], time.monotonic()
    cerrada = bool(sonido) and r.AcceptWaveform(sonido)
    if fin or cerrada:
        o[1] = (o[1] + " " + json.loads(r.FinalResult() if fin else r.Result())["text"]).strip()
        parcial = ""
    else:
        parcial = json.loads(r.PartialResult())["partial"]
    if fin:
        with cerrojo:
            oidos.pop(clave, None)
    return {"texto": (o[1] + " " + parcial).strip(), "fin": bool(fin or (cerrada and o[1]))}


class Servidor(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".webmanifest": "application/manifest+json"}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(BASE), **k)

    def log_message(self, *a):
        pass                         # no se guarda nada de lo que se hace

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def permitido(self):
        """Solo la ventana del programa: ninguna otra página web abierta en el PC puede usarlo."""
        aqui = "127.0.0.1:%d" % self.server.server_port
        if self.headers.get("Host") == aqui and self.headers.get("Origin") in (None, "http://" + aqui):
            return True
        self.close_connection = True
        self.send_error(403)
        return False

    def json(self, datos, estado=200):
        b = json.dumps(datos, ensure_ascii=False).encode("utf-8")
        self.send_response(estado)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def list_directory(self, path):
        self.send_error(404)

    def do_HEAD(self):
        if self.permitido():
            super().do_HEAD()

    def do_GET(self):
        global ultimo_aviso
        if not self.permitido():
            return
        ruta = urlsplit(self.path).path
        if ruta == "/api/vivo":
            ultimo_aviso = time.monotonic()
            self.json({"jarvis": VERSION})
        elif ruta.startswith(CARPETAS_WEB) and ".." not in ruta and "%" not in ruta:
            super().do_GET()
        else:
            self.send_error(404)

    def do_POST(self):
        if not self.permitido():
            return
        n = int(self.headers.get("Content-Length") or 0)
        if n > MAX_SONIDO:
            self.close_connection = True
            return self.send_error(413)
        sonido, u = self.rfile.read(n), urlsplit(self.path)
        try:
            if u.path == "/api/pc":
                if self.headers.get("Origin") is None:       # el navegador siempre lo manda en un POST
                    return self.json({"error": "origen"}, 403)
                try:
                    return self.json(orden_pc(json.loads(sonido)))
                except equipo.Error as e:
                    return self.json({"error": str(e)}, 409)
            if u.path == "/api/voz/nueva":
                return self.json({"id": nuevo_oido()})
            if u.path.startswith("/api/voz/"):
                return self.json(oir(u.path.rsplit("/", 1)[1], sonido, u.query == "fin=1"))
        except KeyError:
            return self.json({"error": "caducado"}, 410)
        except Exception as e:       # falta el modelo o no carga: la página lo dice y se puede seguir escribiendo
            return self.json({"error": type(e).__name__}, 500)
        self.send_error(404)


def ya_abierto(puerto):
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open("http://127.0.0.1:%d/api/vivo" % puerto, timeout=2) as r:
            return "jarvis" in json.load(r)
    except Exception:
        return False


def arrancar():
    """Devuelve (servidor, puerto). Sin servidor si el programa ya estaba abierto."""
    for puerto in range(PUERTO, PUERTO + 5):
        if ya_abierto(puerto):
            return None, puerto
        try:
            s = ThreadingHTTPServer(("127.0.0.1", puerto), Servidor)
        except OSError:
            continue
        s.daemon_threads = True
        threading.Thread(target=s.serve_forever, daemon=True).start()
        return s, puerto
    raise RuntimeError("No se ha podido abrir ningún puerto en este PC.")


def navegador():
    for raiz in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
        for exe in (r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe"):
            p = Path(os.environ.get(raiz) or "?") / exe
            if p.is_file():
                return p
    return None


def abrir_ventana(direccion):
    exe = navegador()
    if not exe:
        import webbrowser
        webbrowser.open(direccion)
        return None
    CARPETA.mkdir(parents=True, exist_ok=True)
    return subprocess.Popen([str(exe), "--app=" + direccion, "--user-data-dir=" + str(CARPETA / "navegador"), "--start-maximized",
                             "--no-first-run", "--no-default-browser-check", "--disable-background-mode",
                             "--autoplay-policy=no-user-gesture-required"])


def esperar_cierre(ventana):
    global ultimo_aviso
    inicio = time.monotonic()
    if ventana:
        ventana.wait()
        if time.monotonic() - inicio > 15:
            return
    # La ventana la lleva otro proceso: se sigue mientras la página dé señales (en segundo plano avisa cada minuto)
    ultimo_aviso = time.monotonic()
    while time.monotonic() - ultimo_aviso < 200:
        time.sleep(5)


def comprobar(wav):
    import docx, openpyxl, pypdf, tkinter  # noqa: E401,F401  (que estén dentro del .exe)
    _, puerto = arrancar()
    abrir = urllib.request.build_opener(urllib.request.ProxyHandler({})).open
    url = "http://127.0.0.1:%d" % puerto
    for f in ("/ia/", "/ia/app.js", "/ia/orbe.js", "/ia/voz.js", "/ia/micro.js", "/ia/agente.js", "/web/qr.js", "/vehiculos/jsqr.js", "/vehiculos/qrcode.js", "/vehiculos/estilos.css"):
        assert abrir(url + f).status == 200, f
    clave = json.load(abrir(url + "/api/voz/nueva", b""))["id"]
    with wave.open(wav) as w:
        assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (16000, 1, 2), "el wav debe ser 16 kHz, mono, 16 bits"
        while trozo := w.readframes(4000):
            abrir(url + "/api/voz/" + clave, trozo).read()
    return json.load(abrir(url + "/api/voz/" + clave + "?fin=1", b""))["texto"]


def aviso(texto):
    if sys.platform == "win32":
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, texto, "Jarvis", 0x10)


def main():
    if "--comprobar" in sys.argv:
        try:
            t, malo = "TEXTO: " + comprobar(sys.argv[-1]), 0
        except Exception:
            t, malo = traceback.format_exc(), 1
        Path("comprobar.txt").write_text(t, encoding="utf-8")
        return malo
    servidor, puerto = arrancar()
    if "--servir" in sys.argv:
        while servidor:
            time.sleep(3600)
        return 0
    if servidor:
        threading.Thread(target=lambda: MODELO.is_dir() and cargar_modelo(), daemon=True).start()   # así la primera frase no espera
    ventana = abrir_ventana("http://127.0.0.1:%d/ia/" % puerto)
    if servidor:
        esperar_cierre(ventana)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        aviso("No se ha podido abrir Jarvis.\n\n%s" % e)
        sys.exit(1)
