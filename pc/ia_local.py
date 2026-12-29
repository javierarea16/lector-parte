"""La IA que corre dentro de este PC, con su tarjeta gráfica (llama.cpp + Qwen). No envía nada a internet.

El motor va con el programa. El modelo se descarga una sola vez, cuando la persona lo pide, y se comprueba por sha256.
Queda en la carpeta del programa, para poder llevarlo todo a un PC sin internet."""
import atexit
import ctypes
import hashlib
import json
import os
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

HF = "https://huggingface.co/unsloth/%s-GGUF/resolve/main/"
# tamaño: [(archivo, bytes, sha256), …]; el primero es el modelo y el segundo, lo que le permite ver imágenes
MODELOS = {
    "35B": [("Qwen3.6-35B-A3B-UD-Q4_K_XL.gguf", 22360456160, "707a55a8a4397ecde44de0c499d3e68c1ad1d240d1da65826b4949d1043f4450"),
            ("mmproj-F16.gguf", 899283680, "8971ee4f331ff0a4c609374f32984b3d4e6dc086c0aa35f1d637fad1829e887f")],
    "9B": [("Qwen3.5-9B-Q4_K_M.gguf", 5680522464, "03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8"),
           ("mmproj-F16.gguf", 918166080, "f70dc3509053962b0d0d3ee8a7eacebf5d60aa560cad78254ae8698516ae029f")],
    "4B": [("Qwen3.5-4B-Q4_K_M.gguf", 2740937888, "00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4"),
           ("mmproj-F16.gguf", 672423616, "cd88edcf8d031894960bb0c9c5b9b7e1fea6ebee02b9f7ce925a00d12891f864")],
    "0.8B": [("Qwen3.5-0.8B-Q4_K_M.gguf", 532517120, "bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517"),      # solo para las pruebas
             ("mmproj-F16.gguf", 204987232, "56e4c6cfe73b0c82e3e82bc518d7591997e61d81f723fc41a586f4fa69ea2453")]}
NOMBRES = {"35B": "Qwen3.6-35B-A3B", "9B": "Qwen3.5-9B", "4B": "Qwen3.5-4B", "0.8B": "Qwen3.5-0.8B"}
CONTEXTO = {"35B": 32768, "9B": 16384}              # palabras que caben, más o menos; en las demás, 12288
QUIETA = 600                                        # segundos sin uso para soltar la gráfica
PENSAR_LENTO = (0, 0, 600)                         # sin gráfica que lo lleve entero, 5000 serían más de diez minutos
PENSAR = (0, 1200, 5000)                            # cuánto puede pensar antes de contestar, según lo difícil que sea
OCULTO = 0x08000000 if sys.platform == "win32" else 0
abrir = urllib.request.build_opener(urllib.request.ProxyHandler({})).open       # lo local nunca pasa por un proxy


class Error(Exception):
    pass


def grafica():
    """→ (nombre, GB) de la NVIDIA con más memoria, o ('', 0)."""
    exe = shutil.which("nvidia-smi") or r"C:\Windows\System32\nvidia-smi.exe"
    try:
        s = subprocess.run([exe, "--query-gpu=name,memory.total", "--format=csv,noheader,nounits"], capture_output=True, text=True, timeout=15, creationflags=OCULTO).stdout
        l = [x.rsplit(",", 1) for x in s.splitlines() if "," in x]
        n, m = max(((a.strip(), float(b) / 1024) for a, b in l), key=lambda x: x[1])
        return n, round(m, 1)
    except (OSError, ValueError, subprocess.SubprocessError):
        return "", 0


def memoria():
    if sys.platform != "win32":
        return round(os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 2**30, 1)

    class M(ctypes.Structure):
        _fields_ = [("n", ctypes.c_uint32), ("uso", ctypes.c_uint32)] + [("x%d" % i, ctypes.c_uint64) for i in range(7)]
    m = M(n=ctypes.sizeof(M))
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
    return round(m.x0 / 2**30, 1)


def cual(vram, ram):
    """El modelo más capaz para este PC. El de 35B reparte su peso entre la gráfica y la memoria: pide unos 23 GB entre las dos, y Windows necesita lo suyo."""
    if vram >= 5.5 and ram >= 30 or vram >= 23:
        return "35B"
    if vram >= 7.4:
        return "9B"
    if vram >= 3.5 or ram >= 15:
        return "4B"
    return ""


def _atar(p):
    """Si Orión se cierra de golpe, Windows cierra también el motor y suelta la gráfica."""
    if sys.platform != "win32":
        return None
    k = ctypes.WinDLL("kernel32")
    k.CreateJobObjectW.restype = ctypes.c_void_p
    j = k.CreateJobObjectW(None, None)

    class L(ctypes.Structure):
        _fields_ = [("a", ctypes.c_int64 * 2), ("flags", ctypes.c_uint32), ("b", ctypes.c_size_t * 2), ("c", ctypes.c_uint32), ("d", ctypes.c_size_t), ("e", ctypes.c_uint32 * 2),
                    ("io", ctypes.c_uint64 * 6), ("m", ctypes.c_size_t * 4)]
    x = L(flags=0x2000)
    k.SetInformationJobObject(ctypes.c_void_p(j), 9, ctypes.byref(x), ctypes.sizeof(x))
    k.AssignProcessToJobObject(ctypes.c_void_p(j), ctypes.c_void_p(int(p._handle)))
    return j


class Cortado(Exception):
    """La página ya no quiere el resto: cerrar la conexión para también al motor."""


def _en_directo(f, va):
    t, piensa, fin, n = "", "", "", 0
    for l in f:
        if not l.startswith(b"data:") or b"[DONE]" in l:
            continue
        j = json.loads(l[5:])
        c = (j.get("choices") or [{}])[0]
        d = c.get("delta") or {}
        fin = c.get("finish_reason") or fin
        piensa += d.get("reasoning_content") or ""
        if d.get("content"):
            t += d["content"]
            if len(t) - n >= 12:
                n = len(t)
                va(t)
    return {"choices": [{"finish_reason": fin, "message": {"content": t, "reasoning_content": piensa}}]}


class Local:
    def __init__(self, carpeta, motor):
        self.base, self.motor, self.elegido = Path(carpeta), Path(motor), ""
        self.penso = 0                                 # letras que ha pensado antes de la última respuesta
        self.cerrojo, self.bajando, self.fallo, self.van, self.corta = threading.Lock(), False, "", 0, False
        self.p, self.uso, self._pc = None, 0.0, None
        atexit.register(self.parar)

    @property
    def pc(self):
        if self._pc is None:
            g, v = grafica()
            m = memoria()
            self._pc = {"grafica": g, "vram": v, "ram": m, "modelo": os.environ.get("ORION_IA") or cual(v, m)}
        return self._pc

    def _entero(self, m):
        return all((self.base / m / n).is_file() and (self.base / m / n).stat().st_size == t for n, t, _ in MODELOS[m])

    @property
    def modelo(self):
        """El que se ha elegido; si no, el que le va a este PC; y si ese no está descargado, el mejor de los que haya en la carpeta."""
        if self.elegido:
            return self.elegido
        m = self.pc["modelo"]
        if not (m and self._entero(m)):
            cabe = self.pc["vram"] + self.pc["ram"] - 5
            for x in MODELOS:
                if self._entero(x) and MODELOS[x][0][1] / 1e9 < cabe:
                    return x
        return m

    def elegir(self, m):
        if m not in MODELOS or self.bajando:
            raise Error("Para antes la descarga." if self.bajando else "No conozco esa IA.")
        if m != self.modelo:
            self.parar()
        self.elegido, self.van, self.fallo = m, 0, ""
        return self.estado()

    def _archivos(self):
        m = self.modelo
        return [(self.base / m / n, t, sha, HF % NOMBRES[m] + n) for n, t, sha in MODELOS.get(m, [])]

    @property
    def lista(self):
        a = self._archivos()
        return bool(a) and not self.bajando and all(f.is_file() and f.stat().st_size == t for f, t, *_ in a)

    def estado(self):
        total = sum(x[1] for x in self._archivos())
        return {**self.pc, "modelo": self.modelo, "mejor": self.pc["modelo"], "nombre": NOMBRES.get(self.modelo, "").replace("-", " "), "opciones": [{"id": m, "nombre": NOMBRES[m].replace("-", " "), "peso": sum(x[1] for x in MODELOS[m]), "lista": self._entero(m)} for m in MODELOS if m != "0.8B"],
                "lista": self.lista, "bajando": self.bajando, "fallo": self.fallo, "total": total, "van": self.van}

    # -------------------------------------------------------------- instalar
    def instalar(self):
        with self.cerrojo:
            if self.bajando or self.lista:
                return self.estado()
            if not self.modelo:
                raise Error("Este PC no tiene memoria suficiente para una IA propia.")
            self.base.mkdir(parents=True, exist_ok=True)
            falta = sum(t for f, t, *_ in self._archivos() if not f.is_file())
            if shutil.disk_usage(self.base).free < falta + 2 * 10**9:
                raise Error("Falta sitio en el disco. Hacen falta %d GB libres." % (falta // 10**9 + 3))
            self.bajando, self.fallo, self.van, self.corta = True, "", 0, False
        threading.Thread(target=self._baja, daemon=True).start()
        return self.estado()

    def _baja(self):
        try:
            antes = 0
            for f, t, sha, url in self._archivos():
                if not (f.is_file() and f.stat().st_size == t):
                    self._uno(f, t, sha, url, antes)
                antes += t
                self.van = antes
        except Error as e:
            self.fallo = str(e)
        except OSError:
            self.fallo = "Se ha cortado la descarga. Pulsa otra vez y seguirá por donde iba."
        finally:
            self.bajando = False

    def _uno(self, f, t, sha, url, antes):
        f.parent.mkdir(parents=True, exist_ok=True)
        parte = f.with_suffix(".parte")
        h, n = hashlib.sha256(), 0
        if parte.is_file():                          # sigue por donde iba
            with open(parte, "rb") as fh:
                while b := fh.read(1 << 22):
                    h.update(b)
                    n += len(b)
                    self.van = antes + n
        intentos = 0
        while n < t:
            try:
                r = urllib.request.urlopen(urllib.request.Request(url, headers={"Range": "bytes=%d-" % n} if n else {}), timeout=60)
                if n and r.status != 206:
                    h, n = hashlib.sha256(), 0
                with r, open(parte, "ab" if n else "wb") as fh:
                    while b := r.read(1 << 20):
                        if self.corta:
                            raise Error("Descarga parada.")
                        fh.write(b)
                        h.update(b)
                        n += len(b)
                        self.van, intentos = antes + n, 0
            except OSError:
                intentos += 1
                if intentos > 5:
                    raise
                time.sleep(3 * intentos)
        if n != t or h.hexdigest() != sha:
            parte.unlink()
            raise Error("El archivo descargado no es el esperado y lo he borrado. Prueba otra vez.")
        os.replace(parte, f)

    def cortar(self):
        self.corta = True
        return self.estado()

    def quitar(self):
        if self.bajando:
            raise Error("Para antes la descarga.")
        self.parar()
        shutil.rmtree(self.base / self.modelo, ignore_errors=True)
        self.van = 0
        return self.estado()

    # -------------------------------------------------------------- usar
    def parar(self):
        p, self.p = self.p, None
        if p and p.poll() is None:
            p.kill()
            p.wait(10)

    def _arranca(self):
        if self.p and self.p.poll() is None:
            return
        m, v = (x[0] for x in self._archivos())
        # el propio motor reparte entre gráfica y procesador lo que no quepa; si aun así falla, se le quita peso
        # con una gráfica pequeña el reparto sale peor: en un portátil con 2 GB, el procesador solo fue mucho más rápido
        solo = ["--device", "none", "--no-mmproj-offload"]
        for extra in ([solo] if self.pc["vram"] < 3.5 else [[], ["--no-mmproj-offload"], solo]):
            if self._lanza(["-m", m.name, "--mmproj", v.name, "-c", str(CONTEXTO.get(self.modelo, 12288)), "-np", "1", "--cache-type-k", "q8_0", "--cache-type-v", "q8_0", "--image-min-tokens", "1024", "--reasoning", "off", *extra], m.parent, "motor.txt", 180):
                return
        raise Error("La IA de este PC no arranca. Actualiza el controlador de la gráfica y reinicia.")

    def _lanza(self, orden, carpeta, registro, espera):
        """Arranca el motor con esos ajustes → si ha llegado a responder."""
        exe = self.motor / ("llama-server.exe" if sys.platform == "win32" else "llama-server")
        if not exe.is_file():
            raise Error("Falta el motor de la IA. Descomprime otra vez el zip entero.")
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            puerto = s.getsockname()[1]
        clave = secrets.token_hex(16)
        # rutas relativas a la carpeta del modelo: así da igual que el usuario de Windows lleve acentos
        with open(self.base / registro, "wb") as reg:
            p = subprocess.Popen([str(exe), *orden, "--no-webui", "--host", "127.0.0.1", "--port", str(puerto)],
                                 cwd=carpeta, env={**os.environ, "LLAMA_API_KEY": clave}, stdin=subprocess.DEVNULL, stdout=reg, stderr=reg, creationflags=OCULTO)
        self._atado = _atar(p)
        fin = time.monotonic() + espera
        while p.poll() is None and time.monotonic() < fin:
            try:
                if abrir("http://127.0.0.1:%d/health" % puerto, timeout=3).status == 200:
                    self.p, self.url, self.clave = p, "http://127.0.0.1:%d" % puerto, clave
                    threading.Thread(target=self._vigila, args=(p,), daemon=True).start()
                    return True
            except OSError:
                time.sleep(.3)
        if p.poll() is None:
            p.kill()
        return False

    def _vigila(self, p):
        while p.poll() is None:
            time.sleep(10)
            if time.monotonic() - self.uso > QUIETA and self.cerrojo.acquire(blocking=False):
                try:
                    if self.p is p:
                        self.parar()
                finally:
                    self.cerrojo.release()

    def _recorta(self, sistema, texto, imagen):
        """Lo que no cabe no se puede mandar: se quita de en medio, que la orden va al final. Antes fallaba entero."""
        cabe = CONTEXTO.get(self.modelo, 12288) - 3000 - 1400 - (1400 if imagen else 0)
        if len(sistema) + len(texto) < cabe * 2:             # ni en el peor caso se pasa
            return texto

        def cuenta(t):
            with abrir(urllib.request.Request(self.url + "/tokenize", json.dumps({"content": t}).encode(), {"Content-Type": "application/json", "Authorization": "Bearer " + self.clave}), timeout=60) as f:
                return len(json.load(f)["tokens"])
        try:
            n, s = cuenta(texto), cuenta(sistema)
        except (OSError, ValueError, KeyError):
            n, s = len(texto) // 3, len(sistema) // 3
        if n + s <= cabe:
            return texto
        quedan = int(len(texto) * max(.05, (cabe - s) / n) * .95)
        fin = min(5000, quedan // 2)
        return texto[:quedan - fin] + "\n\n(Aquí falta un trozo: el texto es más largo de lo que puedes leer. Si la respuesta depende de lo que falta, dilo.)\n\n" + texto[-fin:]

    def pedir(self, sistema, texto, en_json=False, imagen="", nivel=0, va=None):
        """va(texto hasta ahora): para ir enseñándolo según sale. nivel: 0 contesta sin pensar; 1 piensa un poco, si hay gráfica; 2 piensa a fondo, o un poco si no la hay."""
        if not self.lista:
            raise Error("La IA de este PC no está instalada.")
        with self.cerrojo:
            self.uso = time.monotonic() + QUIETA
            try:
                self._arranca()
                texto = self._recorta(sistema, texto, bool(imagen))
                partes = ([{"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + imagen}}] if imagen else []) + [{"type": "text", "text": texto}]
                d = {"messages": [{"role": "system", "content": sistema}, {"role": "user", "content": partes}], "max_tokens": 3000, "temperature": .3, "top_p": .9}
                piensa = (PENSAR if self.pc["vram"] >= 3.5 else PENSAR_LENTO)[min(2, max(0, int(nivel)))]
                if piensa:
                    d.update(chat_template_kwargs={"enable_thinking": True}, thinking_budget_tokens=piensa, max_tokens=3000 + piensa, temperature=.6, top_p=.95)
                if en_json:
                    d["response_format"] = {"type": "json_object"}
                if va:
                    d["stream"] = True
                with abrir(urllib.request.Request(self.url + "/v1/chat/completions", json.dumps(d).encode(), {"Content-Type": "application/json", "Authorization": "Bearer " + self.clave}), timeout=1200) as f:
                    if va and "event-stream" in (f.headers.get("Content-Type") or ""):
                        r = _en_directo(f, va)
                    else:
                        r = json.load(f)
            except urllib.error.HTTPError as e:
                if b"context" in e.read():
                    raise Error("Es demasiado texto para la IA de este PC. Usa una de internet o dale menos material.")
                raise Error("La IA de este PC ha fallado. Prueba otra vez.")
            except Cortado:
                raise
            except (OSError, ValueError):
                self.parar()
                raise Error("La IA de este PC se ha parado. Prueba otra vez.")
            finally:
                self.uso = time.monotonic()
        c = r["choices"][0]
        if c.get("finish_reason") == "length":
            raise Error("La respuesta era demasiado larga y ha quedado cortada. Pide algo más breve.")
        self.penso = len(c["message"].get("reasoning_content") or "")
        return (c["message"].get("content") or "").strip()
