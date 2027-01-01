"""Manejar el ordenador: mirar la ventana de delante, pulsar y escribir. Solo Windows.

La IA propone pasos; aquí se comprueba cada uno con reglas.py, se pide permiso si hace falta y se ejecuta. Mientras
trabaja hay un aviso siempre a la vista. Esc, «Parar» o mover el ratón lo cortan al momento."""
import base64
import ctypes
import gc
import io
import json
import os
import queue
import re
import subprocess
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from ctypes import wintypes as w

import reglas
from reglas import Prohibido

MAX_CONTROLES, MAX_VISTOS, MAX_PASOS, LADO, EMPUJON = 140, 4000, 120, 1400, 90     # empujón: cuánto hay que mover el ratón para pararlo
YO = "Orión · Encargos IA"
MIAS = (YO, "Orión en miniatura", "Miniatura")
PULSABLES = {"Button", "CheckBox", "ComboBox", "Edit", "Hyperlink", "ListItem", "MenuItem", "RadioButton", "TabItem", "TreeItem", "Document", "Slider", "Spinner", "DataItem", "SplitButton", "HeaderItem"}
TIPOS = dict(enumerate("Button Calendar CheckBox ComboBox Edit Hyperlink Image ListItem List Menu MenuBar MenuItem ProgressBar RadioButton ScrollBar Slider Spinner StatusBar Tab TabItem Text ToolBar ToolTip Tree "
                       "TreeItem Custom Group Thumb DataGrid DataItem Document SplitButton Window Pane Header HeaderItem Table TitleBar Separator".split(), 50000))
# rectángulo, tipo, nombre, activo, ayuda, contraseña, valor, elegido, marcado
PROPIEDADES = (30001, 30003, 30005, 30010, 30013, 30019, 30045, 30079, 30086)
VK = {"ctrl": 0x11, "alt": 0x12, "shift": 0x10, "enter": 0x0D, "tab": 9, "esc": 0x1B, "supr": 0x2E, "retroceso": 8, "espacio": 0x20, "inicio": 0x24, "fin": 0x23, "repag": 0x21, "avpag": 0x22,
      "arriba": 0x26, "abajo": 0x28, "izquierda": 0x25, "derecha": 0x27, **{"f%d" % i: 0x6F + i for i in range(1, 13)}, **{c: ord(c.upper()) for c in "abcdefghijklmnopqrstuvwxyz0123456789"}}
EXTENDIDAS = {0x2E, 0x24, 0x23, 0x21, 0x22, 0x25, 0x26, 0x27, 0x28}

# al instante: dónde vale («web»: solo en un navegador; «pestañas»: donde las hay; '': en cualquiera) y las teclas
ATAJOS = {"pestaña": ("pestañas", ("ctrl", "tab")), "pestaña_antes": ("pestañas", ("ctrl", "shift", "tab")), "pestaña_nueva": ("web", ("ctrl", "t")), "reabre": ("web", ("ctrl", "shift", "t")),
          "atras": ("web", ("alt", "izquierda")), "adelante": ("web", ("alt", "derecha")), "recarga": ("web", ("f5",)), "completa": ("web", ("f11",)), "normal": ("web", ("ctrl", "0")),
          "principio": ("", ("ctrl", "inicio")), "final": ("", ("ctrl", "fin")), "todo": ("", ("ctrl", "a")), "pega": ("", ("ctrl", "v")), "copia": ("", ("ctrl", "c")), "deshaz": ("", ("ctrl", "z"))}
NOMBRES = {"word": ("winword",), "powerpoint": ("powerpnt",), "bloc de notas": ("notepad",), "navegador": ("msedge", "chrome", "firefox", "opera", "brave"), "edge": ("msedge",), "google chrome": ("chrome",),
           "explorador": ("explorer",), "calculadora": ("calculatorapp", "applicationframehost"), "correo": ("outlook", "olk", "thunderbird"), "libreoffice": ("soffice",)}

u32 = ctypes.WinDLL("user32", use_last_error=True)
k32 = ctypes.WinDLL("kernel32", use_last_error=True)
for f, r, a in ((u32.GetForegroundWindow, w.HWND, []), (u32.WindowFromPoint, w.HWND, [w.POINT]), (u32.GetAncestor, w.HWND, [w.HWND, w.UINT]), (u32.IsWindowVisible, w.BOOL, [w.HWND]),
                (u32.IsIconic, w.BOOL, [w.HWND]), (u32.ShowWindow, w.BOOL, [w.HWND, ctypes.c_int]), (u32.SetForegroundWindow, w.BOOL, [w.HWND]), (u32.GetWindowTextW, ctypes.c_int, [w.HWND, w.LPWSTR, ctypes.c_int]),
                (u32.GetClassNameW, ctypes.c_int, [w.HWND, w.LPWSTR, ctypes.c_int]), (u32.GetWindowRect, w.BOOL, [w.HWND, ctypes.POINTER(w.RECT)]), (u32.GetWindow, w.HWND, [w.HWND, w.UINT]),
                (u32.GetWindowThreadProcessId, w.DWORD, [w.HWND, ctypes.POINTER(w.DWORD)]), (u32.SetWindowDisplayAffinity, w.BOOL, [w.HWND, w.DWORD]), (k32.OpenProcess, w.HANDLE, [w.DWORD, w.BOOL, w.DWORD]),
                (k32.CloseHandle, w.BOOL, [w.HANDLE]), (k32.QueryFullProcessImageNameW, w.BOOL, [w.HANDLE, w.DWORD, w.LPWSTR, ctypes.POINTER(w.DWORD)]), (u32.GetAsyncKeyState, ctypes.c_short, [ctypes.c_int])):
    f.restype, f.argtypes = r, a
ENUM = ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)


class _Raton(ctypes.Structure):
    _fields_ = [("dx", w.LONG), ("dy", w.LONG), ("datos", w.DWORD), ("flags", w.DWORD), ("t", w.DWORD), ("extra", ctypes.c_size_t)]


class _Tecla(ctypes.Structure):
    _fields_ = [("vk", w.WORD), ("scan", w.WORD), ("flags", w.DWORD), ("t", w.DWORD), ("extra", ctypes.c_size_t)]


class _Union(ctypes.Union):
    _fields_ = [("m", _Raton), ("k", _Tecla)]


class _Entrada(ctypes.Structure):
    _fields_ = [("tipo", w.DWORD), ("u", _Union)]


u32.SendInput.argtypes, u32.SendInput.restype = [w.UINT, ctypes.POINTER(_Entrada), ctypes.c_int], w.UINT


class Parado(Exception):
    pass


def nitido():
    """Coordenadas de verdad en pantallas con aumento. Hay que llamarlo antes de abrir ninguna ventana."""
    try:
        u32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    except (AttributeError, OSError):
        u32.SetProcessDPIAware()


def _enviar(*entradas):
    n = len(entradas)
    if n and u32.SendInput(n, (_Entrada * n)(*entradas), ctypes.sizeof(_Entrada)) != n:
        raise Prohibido("Windows no me deja manejar esa ventana. Puede estar abierta como administrador.")


def _tecla(vk=0, scan=0, flags=0):
    return _Entrada(1, _Union(k=_Tecla(vk, scan, flags, 0, 0)))


def titulo(h):
    b = ctypes.create_unicode_buffer(400)
    u32.GetWindowTextW(h, b, 400)
    return b.value


def clase(h):
    b = ctypes.create_unicode_buffer(200)
    u32.GetClassNameW(h, b, 200)
    return b.value


def pid(h):
    p = w.DWORD()
    u32.GetWindowThreadProcessId(h, ctypes.byref(p))
    return p.value


def programa(h):
    p = k32.OpenProcess(0x1000, False, pid(h))
    if not p:
        return "desconocido"
    try:
        b, n = ctypes.create_unicode_buffer(1000), w.DWORD(1000)
        return os.path.basename(b.value).lower().removesuffix(".exe") if k32.QueryFullProcessImageNameW(p, 0, b, ctypes.byref(n)) else "desconocido"
    finally:
        k32.CloseHandle(p)


def rect(h):
    r = w.RECT()
    u32.GetWindowRect(h, ctypes.byref(r))
    return r.left, r.top, r.right, r.bottom


def ventanas():
    """Las que se ven en la barra de tareas, de delante hacia atrás."""
    l = []

    def cada(h, _):
        if u32.IsWindowVisible(h) and not u32.GetWindow(h, 4) and titulo(h) and clase(h) not in ("Progman", "Shell_TrayWnd", "WorkerW"):
            oculta = w.DWORD()
            ctypes.windll.dwmapi.DwmGetWindowAttribute(w.HWND(h), 14, ctypes.byref(oculta), 4)
            if not oculta.value:
                l.append(h)
        return True
    u32.EnumWindows(ENUM(cada), 0)
    return l


def traer(h):
    if u32.IsIconic(h):
        u32.ShowWindow(h, 9)
    _enviar(_tecla(VK["alt"]), _tecla(VK["alt"], flags=2))       # sin esto Windows no deja cambiar de ventana desde fuera
    u32.SetForegroundWindow(h)


# ================================================================== aviso siempre visible
LISTO = "Ya está"


class Callado:
    """Para las órdenes al instante: no hay barra. Si algo pide permiso, se hace solo si la persona ya ha dicho que sí."""
    h, respuesta = 0, None

    def __init__(self, si=False):
        self.si = si

    def di(self, t):
        pass

    def pregunta(self, t, parado):
        return self.si


class Aviso(threading.Thread):
    """Barra arriba del todo: qué está haciendo, «Parar» y las preguntas de permiso. No sale en las capturas."""

    def __init__(self, parar):
        super().__init__(daemon=True)
        self.parar, self.cola, self.h, self.listo = parar, queue.Queue(), 0, threading.Event()
        self.start()
        self.listo.wait(10)

    def run(self):
        try:
            self._ventana()
        finally:
            # si otro hilo soltara estos objetos, Tcl cerraría el programa entero
            self.v = self.t = self.bp = self.bs = self.bn = self.a = None
            gc.collect()

    def _ventana(self):
        import tkinter as tk
        v = self.v = tk.Tk()
        v.overrideredirect(True)
        v.attributes("-topmost", True)
        v.configure(bg="#ff4a14")
        m = tk.Frame(v, bg="#0b0303", padx=16, pady=10)
        m.pack(padx=2, pady=2)
        self.t = tk.Label(m, text="Orión está usando el ordenador", fg="#ffdcc0", bg="#0b0303", font=("Segoe UI", 11), wraplength=620, justify="left")
        self.t.grid(row=0, column=0, padx=(0, 14), sticky="w")
        b = dict(font=("Segoe UI", 10, "bold"), relief="flat", padx=14, pady=5, cursor="hand2", takefocus=0)
        self.bp = tk.Button(m, text="Parar (Esc)", bg="#ff4d6d", fg="white", command=self.parar, **b)
        self.bp.grid(row=0, column=3)
        self.bs = tk.Button(m, text="Sí, hazlo", bg="#2fd27a", fg="#001019", command=lambda: self._contesta(True), **b)
        self.bn = tk.Button(m, text="No", bg="#1d2440", fg="white", command=lambda: self._contesta(False), **b)
        self.respuesta = self.a = None
        v.update_idletasks()
        h = self.h = u32.GetAncestor(v.winfo_id(), 2)
        u32.SetWindowDisplayAffinity(h, 0x11)
        gl, sl = u32.GetWindowLongPtrW, u32.SetWindowLongPtrW
        gl.restype, gl.argtypes, sl.restype, sl.argtypes = ctypes.c_ssize_t, [w.HWND, ctypes.c_int], ctypes.c_ssize_t, [w.HWND, ctypes.c_int, ctypes.c_ssize_t]
        sl(h, -20, gl(h, -20) | 0x08000000 | 0x80)               # no quita el sitio a la ventana en la que se trabaja
        self._coloca()
        self.listo.set()
        self._mira()
        v.mainloop()

    def _coloca(self):
        self.v.update_idletasks()
        self.v.geometry("+%d+8" % ((self.v.winfo_screenwidth() - self.v.winfo_reqwidth()) // 2))
        self.v.lift()

    def _mira(self):
        try:
            while True:
                que, *x = self.cola.get_nowait()
                if que == "fin":
                    return self.v.destroy()
                if que == "di":
                    self.t.config(text=x[0])
                if que == "pregunta":
                    self.respuesta = x[1]
                    self.t.config(text=x[0])
                    self.bs.config(text=x[2])
                    self.bs.grid(row=0, column=1, padx=4)
                    if x[2] != LISTO:
                        self.bn.grid(row=0, column=2, padx=4)
                if que == "anillo":
                    self._anillo(x[0])
                if que == "quita":
                    self.respuesta = None
                    self.bs.grid_remove(), self.bn.grid_remove()
                self._coloca()
        except queue.Empty:
            pass
        self.v.after(60, self._mira)

    def _anillo(self, caja):
        """Un marco alrededor de lo que hay que pulsar. Los clics lo atraviesan."""
        import tkinter as tk
        if self.a is not None:
            self.a.destroy()
            self.a = None
        if not caja:
            return
        a, b, c, d = caja[0] - 8, caja[1] - 8, caja[2] + 8, caja[3] + 8
        v = self.a = tk.Toplevel(self.v)
        v.overrideredirect(True)
        v.attributes("-topmost", True)
        v.attributes("-transparentcolor", "#010203")
        v.geometry("%dx%d+%d+%d" % (c - a, d - b, a, b))
        z = tk.Canvas(v, bg="#010203", highlightthickness=0)
        z.pack(fill="both", expand=True)
        z.create_rectangle(3, 3, c - a - 4, d - b - 4, outline="#ff4a14", width=5)
        v.update_idletasks()
        h = u32.GetAncestor(v.winfo_id(), 2)
        u32.SetWindowLongPtrW(h, -20, u32.GetWindowLongPtrW(h, -20) | 0x08000000 | 0x80000 | 0x80 | 0x20)
        u32.SetWindowDisplayAffinity(h, 0x11)

    def _contesta(self, si):
        r = self.respuesta
        if r is not None:
            self.cola.put(("quita",))
            r.put(si)

    def di(self, t):
        self.cola.put(("di", t))

    def pregunta(self, t, parado, espera=120, boton="Sí, hazlo", si=None):
        """Sí o no. «si» es otra forma de contestar que sí, que se mira mientras se espera."""
        r = queue.Queue()
        self.cola.put(("pregunta", t, r, boton))
        fin = time.monotonic() + espera
        try:
            while time.monotonic() < fin:
                if parado.is_set():
                    raise Parado
                if si and si():
                    return True
                try:
                    return r.get(timeout=.1)
                except queue.Empty:
                    pass
            return False
        finally:
            self.cola.put(("quita",))

    def cierra(self):
        self.cola.put(("fin",))
        self.join(3)


# ================================================================== sesión
class Control:
    def __init__(self):
        self.parado, self.aviso, self.activo = threading.Event(), None, False
        self.controles, self.abiertas, self.marco, self.h, self.mia, self.n = [], [], (0, 0, 1, 1), 0, 0, 0
        self._raton, self._suelto = (0, 0), 0.0                  # dónde lo dejamos nosotros · hasta cuándo es normal que se mueva
        self._mio = 0.0                                          # hasta cuándo las teclas pulsadas son nuestras
        self._apps = self._peticion = None
        self.guiando = self._vieja = False                       # guiando: la mano es de la persona · vieja: la lista de controles ya no es la que vio la IA
        self._turno = threading.Lock()
        # la lectura de ventanas de Windows (COM) va siempre en el mismo hilo
        self._hilo = ThreadPoolExecutor(1, initializer=self._prepara_hilo)

    def _prepara_hilo(self):
        import uiautomation as A
        A.SetGlobalSearchTimeout(2)
        self._com = A.UIAutomationInitializerInThread()
        self._com.__enter__()

    def empezar(self, objetivo, imagen, guiando=False):
        with self._turno:
            if self.activo:
                raise Prohibido("Ya estoy con otra cosa.")
            self.activo = True
        self.parado.clear()
        self.guiando = bool(guiando)
        self.imagen, self.n, self.controles = bool(imagen), 0, []
        self._suelto = time.monotonic() + 2                      # la mano que acaba de pulsar «Empezar»
        self.aviso = Aviso(self.parado.set)
        self.aviso.di("Orión: " + objetivo[:160])
        threading.Thread(target=self._vigila, daemon=True).start()
        self.mia = next((h for h in ventanas() if titulo(h).startswith(YO)), 0)
        if self.mia:
            u32.ShowWindow(self.mia, 6)
            time.sleep(.6)
        return {}

    def _vigila(self):
        u32.GetAsyncKeyState(VK["esc"])                          # olvida lo pulsado antes de empezar
        while self.activo:
            # el bit bajo recoge también un toque tan corto que no coincide con ninguna mirada
            if u32.GetAsyncKeyState(VK["esc"]) & 0x8001 and time.monotonic() > self._mio:
                self.parado.set()
            p = w.POINT()
            if u32.GetCursorPos(ctypes.byref(p)):
                if self.guiando or time.monotonic() < self._suelto or self.aviso.respuesta is not None:      # va a pulsar «Sí» o «No»
                    self._raton = p.x, p.y
                elif max(abs(p.x - self._raton[0]), abs(p.y - self._raton[1])) > EMPUJON:
                    self.parado.set()
            time.sleep(.03)

    def terminar(self):
        if not self.activo:
            return {}
        self.activo = False
        self.aviso.cierra()
        if self.mia:
            traer(self.mia)
        return {"parado": self.parado.is_set()}

    def _sigue(self):
        if not self.activo or self.parado.is_set():
            raise Parado

    def _delante(self):
        h = u32.GetForegroundWindow()
        if h and h not in (self.mia, self.aviso.h) and clase(h) not in ("Progman", "WorkerW", "Shell_TrayWnd"):
            return h
        return 0

    # -------------------------------------------------------------- mirar
    def mirar(self):
        return self._hilo.submit(self._mirar).result()

    def _mirar(self, foto=True):
        self._sigue()
        self._vieja = False
        self.controles, self.abiertas = [], [x for x in ventanas() if x not in (self.mia, self.aviso.h) and pid(x) != os.getpid()][:14]
        abiertas = []
        for x in self.abiertas:
            try:
                reglas.ventana(programa(x), titulo(x))
                abiertas.append(titulo(x)[:90])
            except Prohibido:
                abiertas.append("(no permitida)")
        h = self.h = self._delante()
        if not h:
            return {"ventana": None, "abiertas": abiertas, "controles": [], "textos": []}
        try:
            reglas.ventana(programa(h), titulo(h))
        except Prohibido as e:
            return {"ventana": {"titulo": "(no permitida)", "programa": ""}, "abiertas": abiertas, "controles": [], "textos": [], "aviso": str(e)}
        raices, p = [h], pid(h)

        def cada(x, _):                                          # menús y listas desplegables son ventanas aparte
            if x != h and x != self.aviso.h and u32.IsWindowVisible(x) and pid(x) == p and (clase(x) in ("#32768", "ComboLBox", "Net UI Tool Window", "Xaml_WindowedPopupClass") or u32.GetWindow(x, 4) == h):
                raices.insert(0, x)
            return True
        u32.EnumWindows(ENUM(cada), 0)
        cajas = [rect(x) for x in raices[:5]]
        sm = u32.GetSystemMetrics
        x0, y0, x1, y1 = sm(76), sm(77), sm(76) + sm(78), sm(77) + sm(79)
        a, b, c, d = max(x0, min(r[0] for r in cajas)), max(y0, min(r[1] for r in cajas)), min(x1, max(r[2] for r in cajas)), min(y1, max(r[3] for r in cajas))
        self.marco = (a, b, max(1, c - a), max(1, d - b))
        fichas, textos = [], []
        for x in reversed(raices[:5]):
            self._sigue()
            for f in self._leer(x):
                if not f["visible"] or len(fichas) >= MAX_CONTROLES:
                    continue
                if f["tipo"] in PULSABLES:
                    self.controles.append(f)
                    fichas.append({k: f[k] for k in ("tipo", "nombre", "valor", "estado") if f[k]})
                elif f["tipo"] == "Text" and f["nombre"] and len(textos) < 90:
                    textos.append(f["nombre"][:200])
        r = {"ventana": {"titulo": titulo(h)[:120], "programa": programa(h)}, "abiertas": abiertas, "controles": fichas, "textos": textos}
        if self.imagen and foto:
            r["imagen"] = self._foto()
        return r

    def _leer(self, x):
        """Todos los controles de una ventana, pedidos a Windows de una sola vez: ir uno a uno tarda segundos en una web."""
        from uiautomation import uiautomation as A
        cli = A._AutomationClient.instance()
        u, k = cli.IUIAutomation, cli.UIAutomationCore
        if self._peticion is None:
            q = u.CreateCacheRequest()
            for p in PROPIEDADES:
                q.AddProperty(p)
            q.AutomationElementMode = k.AutomationElementMode_None          # solo los datos, sin volver a preguntar
            q.TreeFilter = u.ControlViewCondition
            self._peticion = q, u.CreateAndCondition(u.ControlViewCondition, u.CreatePropertyCondition(30022, False))
        q, que = self._peticion
        try:
            l = u.ElementFromHandle(x).FindAllBuildCache(k.TreeScope_Subtree, que, q)
            n = min(l.Length, MAX_VISTOS)
        except Exception:                                    # la ventana ha desaparecido, o no contesta
            return
        for i in range(n):
            try:
                yield self._ficha(l.GetElement(i))
            except Exception:
                pass

    def _ficha(self, e):
        v = e.GetCachedPropertyValueEx
        r = e.CachedBoundingRectangle
        a, b, ancho, alto = self.marco
        c = (max(r.left, a), max(r.top, b), min(r.right, a + ancho), min(r.bottom, b + alto))
        tipo = TIPOS.get(e.CachedControlType, "")
        f = {"tipo": tipo, "nombre": (e.CachedName or "").strip()[:160], "ayuda": "", "valor": "", "estado": "", "clave": False, "caja": c, "visible": c[2] - c[0] > 2 and c[3] - c[1] > 2}
        if tipo not in PULSABLES or not f["visible"]:
            return f
        f["ayuda"] = (e.CachedHelpText or "")[:100]
        if not e.CachedIsEnabled:
            f["estado"] = "desactivado"

        def dato(p):                                         # lo que el control no tiene llega como un objeto, no como un valor
            z = v(p, True)
            return z if isinstance(z, (str, int, bool)) else None
        if tipo in ("Edit", "ComboBox", "Document"):
            f["clave"] = bool(e.CachedIsPassword)
            if not f["clave"]:
                f["valor"] = str(dato(30045) or "")[:400]
        elif tipo == "CheckBox":
            f["estado"] = {1: "marcado", 0: "sin marcar"}.get(dato(30086), "")
        elif tipo in ("RadioButton", "TabItem", "ListItem", "TreeItem"):
            f["estado"] = "elegido" if dato(30079) else ""
        return f

    def _foto(self):
        from PIL import ImageGrab
        a, b, c, d = self.marco
        im = ImageGrab.grab((a, b, a + c, b + d), all_screens=True).convert("RGB")
        im.thumbnail((LADO, LADO))
        self._numera(im)
        s = io.BytesIO()
        im.save(s, "JPEG", quality=80)
        return base64.b64encode(s.getvalue()).decode("ascii")

    def _numera(self, im):
        """El número de cada control, pintado encima: así la IA acierta con los iconos que no tienen nombre."""
        from PIL import ImageDraw
        d, k = ImageDraw.Draw(im), im.width / self.marco[2]
        pocos = len(self.controles) <= 60
        for i, f in enumerate(self.controles):
            if pocos or not f["nombre"]:
                x, y = (f["caja"][0] - self.marco[0]) * k, (f["caja"][1] - self.marco[1]) * k
                caja = d.textbbox((x + 1, y), str(i + 1))
                d.rectangle((caja[0] - 1, caja[1] - 1, caja[2] + 1, caja[3] + 1), fill=(255, 230, 0))
                d.text((x + 1, y), str(i + 1), fill=(0, 0, 0))

    # -------------------------------------------------------------- hacer
    def hacer(self, paso, dice=""):
        """Un paso. → {'hecho': True, 'nota': …} o {'cambio': motivo} si hay que volver a mirar."""
        self._sigue()
        self.n += 1
        if self.n > MAX_PASOS:
            raise Prohibido("Son demasiados pasos seguidos. Lo dejo aquí.")
        if dice:
            self.aviso.di("Orión: " + dice[:200])
        a = paso.get("a")
        if a == "esperar":
            for _ in range(15):
                time.sleep(.1)
                self._sigue()
            return {"hecho": True}
        if a == "abrir":
            return self._abrir(str(paso.get("nombre", "")))
        if a == "web":
            os.startfile(reglas.direccion(str(paso.get("url", ""))))
            return self._quieta(.9, 7, 4)
        if a == "ventana":
            i = int(paso.get("n") or 0)
            if not 1 <= i <= len(self.abiertas):
                return {"cambio": "esa ventana no está en la lista"}
            h = self.abiertas[i - 1]
            reglas.ventana(programa(h), titulo(h))
            traer(h)
            return self._quieta(.2, 1.5)
        if a in ("clic", "doble", "derecho", "escribir") and paso.get("nombre") and not paso.get("n") and paso.get("x") is None:
            r = self._busca(str(paso["nombre"]), 6)              # por su nombre: sirve para lo que aún no estaba en la lista
            if isinstance(r, str):
                return {"cambio": r}
            paso, self._vieja = {**paso, "n": r}, True
        elif self._vieja and paso.get("n"):
            return {"cambio": "la lista de controles ya es otra"}
        h = self._delante()
        if not h or h != self.h:
            return {"cambio": "ha cambiado la ventana de delante"}
        f, punto = self._hilo.submit(self._blanco, paso).result()
        if isinstance(f, str):
            return {"cambio": f}
        frase = reglas.permiso(paso, programa(h), titulo(h), f)
        if frase:
            si = self.aviso.pregunta("Orión pide permiso: " + frase + ". ¿Lo hago?", self.parado)
            self._suelto = time.monotonic() + 1.5
            if not si:
                return {"rechazado": frase}
            self.aviso.di("Orión: " + (dice or "sigo"))
            if self._delante() != h:                             # ha pasado un rato: puede haber otra ventana
                traer(h)
                time.sleep(.3)
                if self._delante() != h:
                    return {"cambio": "ha cambiado la ventana de delante"}
        self._sigue()
        if a in ("clic", "doble", "derecho"):
            self._clic(punto, a)
        elif a == "escribir":
            if punto:
                self._clic(punto, "clic")
                time.sleep(.15)
                if paso.get("borrar"):
                    if f and f["tipo"] == "Edit":                # Ctrl+A no funciona en todas las casillas de Windows
                        self._combina(("ctrl", "inicio"))
                        self._combina(("ctrl", "shift", "fin"))
                    else:                                        # en una celda de Excel, Ctrl+Inicio cambiaría de celda
                        self._combina(("ctrl", "a"))
            self._escribe(str(paso.get("texto", "")))
            if paso.get("enter"):
                self._combina(("enter",))
            elif punto and f and self._hilo.submit(self._no_entro, f, punto, str(paso.get("texto", ""))).result():
                return {"cambio": "he escrito, pero la casilla sigue igual que antes"}
        elif a == "teclas":
            self._combina(reglas.teclas(paso.get("teclas")))
        elif a == "desplazar":
            self._rueda(punto, paso.get("dir"))
        return self._quieta(.05 if a == "escribir" and not paso.get("enter") else .12, 1.4)

    def _busca(self, nombre, espera):
        """El único control que se llama así en la ventana de delante → su número, o por qué no. No adivina entre varios."""
        fin, q, r = time.monotonic() + espera, reglas.llano(nombre), ""
        while True:
            self._hilo.submit(self._mirar, False).result()
            l = [(i, reglas.llano(f["nombre"])) for i, f in enumerate(self.controles, 1) if f["nombre"] and f["estado"] != "desactivado"]
            hay = [i for i, x in l if x == q] or [i for i, x in l if q and x.startswith(q + " ")]
            if len(hay) == 1:
                return hay[0]
            r = "hay %d cosas que se llaman «%s»" % (len(hay), nombre[:60]) if hay else "no veo nada que se llame «%s»" % nombre[:60]
            if time.monotonic() > fin:
                return r
            time.sleep(.25)
            self._sigue()

    def _no_entro(self, f, p, texto):
        """True solo si se sabe que lo escrito no ha llegado: la casilla deja leer su valor y es el mismo de antes."""
        import uiautomation as A
        if f["tipo"] != "Edit" or not texto.strip() or texto.strip() in f["valor"]:
            return False
        try:
            for _ in range(6):
                k = A.ControlFromPoint(*p)
                if k.ControlTypeName != "EditControl" or not k.GetPropertyValue(30043) or str(k.GetPropertyValue(30045) or "")[:400] != f["valor"]:
                    return False
                time.sleep(.12)
            return True
        except Exception:
            return False

    def _blanco(self, paso):
        """El control sobre el que se actúa y el punto donde pulsar. Si es un texto, es el motivo para volver a mirar."""
        a, n = paso.get("a"), int(paso.get("n") or 0)
        import uiautomation as A
        if n:
            if not 1 <= n <= len(self.controles):
                return "ese número no está en la lista", None
            f = self.controles[n - 1]
            x0, y0, x1, y1 = f["caja"]
            p = ((x0 + x1) // 2, (y0 + y1) // 2)
            if not self._es_suya(p):
                return "algo tapa ese control", None
            return f, p
        if a in ("clic", "doble", "derecho", "desplazar") and paso.get("x") is not None:
            if not self.imagen and a != "desplazar":
                return "sin ver la imagen hay que usar el número del control", None
            x, y = (max(0, min(999, int(paso[k]))) for k in ("x", "y"))
            p = (self.marco[0] + x * self.marco[2] // 1000, self.marco[1] + y * self.marco[3] // 1000)
            if not self._es_suya(p):
                return "ese punto es de otra ventana", None
            try:
                k = A.ControlFromPoint(*p)
                return {"tipo": k.ControlTypeName.removesuffix("Control"), "nombre": (k.Name or "")[:160], "ayuda": (k.HelpText or "")[:100], "clave": bool(k.IsPassword)}, p
            except Exception:
                return None, p
        if a in ("clic", "doble", "derecho"):
            return "falta decir dónde", None
        if a == "desplazar":
            return None, (self.marco[0] + self.marco[2] // 2, self.marco[1] + self.marco[3] // 2)
        try:                                                 # escribir o teclas: donde esté el cursor
            k = A.GetFocusedControl()
            return {"tipo": k.ControlTypeName.removesuffix("Control"), "nombre": (k.Name or "")[:160], "ayuda": "", "clave": bool(k.IsPassword)}, None
        except Exception:
            return None, None

    def _es_suya(self, p):
        h = u32.GetAncestor(u32.WindowFromPoint(w.POINT(*p)), 2)
        return h not in (0, None, self.mia, self.aviso.h) and pid(h) == pid(self.h)

    def _asienta(self, s):
        time.sleep(s)
        self._sigue()
        return {"hecho": True}

    def _huella(self):
        from PIL import Image, ImageGrab
        r = rect(self._delante() or u32.GetForegroundWindow())
        im = ImageGrab.grab(r if r[2] - r[0] > 4 and r[3] - r[1] > 4 else None, all_screens=True)
        return im.resize((96, 54), Image.BOX).convert("L").tobytes()

    def _quieta(self, minimo, tope, veces=1):
        """Espera lo justo: hasta que la ventana deja de moverse, en vez de un tiempo fijo. Con un vídeo delante, hasta el tope."""
        fin = time.monotonic() + tope
        time.sleep(minimo)
        antes, iguales = None, 0
        while time.monotonic() < fin and iguales < veces:
            self._sigue()
            try:
                f = self._huella()
            except Exception:                                    # pantalla bloqueada, o la ventana se está cerrando
                f = None
            # un cursor que parpadea cambia un par de puntos; una página que carga, muchos
            iguales = iguales + 1 if f and antes and len(f) == len(antes) and sum(abs(x - y) > 5 for x, y in zip(f, antes)) < 12 else 0
            antes = f
            if iguales < veces:
                time.sleep(.09 if veces == 1 else .15)
        self._sigue()
        return {"hecho": True}

    def _lleva(self, p):
        self._suelto = time.monotonic() + .15
        u32.SetCursorPos(*p)
        self._raton = tuple(p)

    def _clic(self, p, a):
        self._lleva(p)
        time.sleep(.06)
        self._sigue()
        baja, sube = (8, 16) if a == "derecho" else (2, 4)
        for _ in range(2 if a == "doble" else 1):
            _enviar(_Entrada(0, _Union(m=_Raton(0, 0, 0, baja, 0, 0))), _Entrada(0, _Union(m=_Raton(0, 0, 0, sube, 0, 0))))
            time.sleep(.05)

    def _rueda(self, p, d):
        self._lleva(p)
        giro = -600 if d != "arriba" else 600
        _enviar(_Entrada(0, _Union(m=_Raton(0, 0, giro & 0xFFFFFFFF, 0x800, 0, 0))))

    def _escribe(self, t):
        for linea, s in enumerate(t[:6000].replace("\r", "").split("\n")):
            if linea:
                self._combina(("enter",))
            for i in range(0, len(s), 20):
                self._sigue()
                if self._delante() != self.h:
                    raise Prohibido("Ha aparecido otra ventana mientras escribía y he parado.")
                b = s[i:i + 20].encode("utf-16-le")
                cs = [int.from_bytes(b[j:j + 2], "little") for j in range(0, len(b), 2)]
                _enviar(*[e for c in cs for e in (_tecla(scan=c, flags=4), _tecla(scan=c, flags=6))])
                time.sleep(.02)

    def _combina(self, t):
        self._mio = time.monotonic() + .4
        vk = [VK[x] for x in t]
        e = lambda v, f: _tecla(v, u32.MapVirtualKeyW(v, 0), f | (1 if v in EXTENDIDAS else 0))
        _enviar(*[e(v, 0) for v in vk], *[e(v, 2) for v in reversed(vk)])
        time.sleep(.05)

    # -------------------------------------------------------------- programas instalados
    def apps(self):
        if self._apps is None:
            s = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-StartApps | ConvertTo-Json -Compress"],
                               capture_output=True, timeout=40, creationflags=0x08000000).stdout.decode("utf-8", "replace")
            l = json.loads(s or "[]")
            self._apps = [(x["Name"], x["AppID"]) for x in (l if isinstance(l, list) else [l]) if x.get("Name") and not re.search(r"(?i)uninstall|desinstalar|^https?:|\.(chm|url|txt|html?)$", x["Name"] + "\n" + x["AppID"])]
        return self._apps

    def buscar_app(self, nombre):
        """→ (nombre, id) si solo hay una clara; si no, la lista de parecidas."""
        otros = {"bloc de notas": "notepad", "notepad": "bloc de notas", "calculadora": "calculator", "calculator": "calculadora", "navegador": "microsoft edge", "edge": "microsoft edge", "chrome": "google chrome",
                 "explorador de archivos": "file explorer", "explorador": "file explorer", "correo": "outlook"}
        b = reglas.llano(nombre)
        reglas.programa_para_abrir(nombre)
        for q in (b, otros.get(b, "")):
            if q:
                l = [x for x in self.apps() if reglas.llano(x[0]) == q] or [x for x in self.apps() if (" " + reglas.llano(x[0]) + " ").find(" " + q + " ") >= 0]
                if l:
                    return l[0] if len(l) == 1 or reglas.llano(l[0][0]) == q else [x[0] for x in l[:6]]
        return []

    def lanzar(self, nombre):
        r = self.buscar_app(nombre)
        if not isinstance(r, tuple):
            return {"no": True, "nombres": r}
        reglas.programa_para_abrir(r[0])
        reglas.programa_para_abrir(re.split(r"[\\/!]", r[1].removesuffix(".exe"))[-1])
        subprocess.Popen(["explorer.exe", "shell:AppsFolder\\" + r[1]])
        return {"nombre": r[0]}

    def _abrir(self, nombre):
        r = self.lanzar(nombre)
        if r.get("no"):
            return {"cambio": "no hay ningún programa instalado con ese nombre" + (", pero sí: " + ", ".join(r["nombres"]) if r["nombres"] else "")}
        antes, fin = self._delante(), time.monotonic() + 12
        while time.monotonic() < fin and self._delante() in (0, antes):
            time.sleep(.2)
            self._sigue()
        return self._quieta(.3, 5, 2)

    # -------------------------------------------------------------- enseñar: señala y espera a que lo haga la persona
    def senalar(self, n, di, escribe=False):
        """Rodea un control y espera a que la persona lo pulse, o a que diga «Ya está». Aquí no se toca nada."""
        self._sigue()
        h = self._delante()
        if not h or h != self.h or n and not 1 <= n <= len(self.controles):
            return {"cambio": "ha cambiado la ventana de delante"}
        caja = self.controles[n - 1]["caja"] if n else None
        self.aviso.cola.put(("anillo", caja))
        u32.GetAsyncKeyState(1), u32.GetAsyncKeyState(VK["enter"])

        def hecho():
            if self._delante() not in (h, 0):                    # se ha abierto o cambiado otra ventana: hay que volver a mirar
                return True
            if escribe or not caja:
                return bool(u32.GetAsyncKeyState(VK["enter"]) & 0x8001)
            if not u32.GetAsyncKeyState(1) & 0x8001:
                return False
            p = w.POINT()
            u32.GetCursorPos(ctypes.byref(p))
            return caja[0] - 8 <= p.x <= caja[2] + 8 and caja[1] - 8 <= p.y <= caja[3] + 8
        try:
            if not self.aviso.pregunta(di[:300], self.parado, 180, LISTO, hecho):
                raise Prohibido("Llevo un rato esperando y lo dejo aquí. Cuando quieras, me lo pides otra vez.")
        finally:
            self.aviso.cola.put(("anillo", None))
        return self._quieta(.3, 3, 2)

    # -------------------------------------------------------------- al instante, sin IA
    def _destino(self):
        """La ventana a la que se refiere la persona: la de delante o, si delante está Orión, la que había detrás."""
        h = u32.GetForegroundWindow()
        l = [x for x in ventanas() if titulo(x) not in MIAS and not titulo(x).startswith(YO) and not u32.IsIconic(x)]
        if h in l:
            return h
        if not l:
            raise Prohibido("No hay ninguna otra ventana abierta.")
        traer(l[0])
        for _ in range(20):
            if u32.GetForegroundWindow() == l[0]:
                return l[0]
            time.sleep(.05)
        raise Prohibido("No consigo pasar a esa ventana. Pulsa en ella y pídemelo otra vez.")

    def _giro(self, h, pasos, ctrl=False):
        p, r = w.POINT(), rect(h)
        u32.GetCursorPos(ctypes.byref(p))
        antes, suya = (p.x, p.y), lambda q: u32.GetAncestor(u32.WindowFromPoint(w.POINT(*q)), 2) == h
        sitios = [antes] + [(r[0] + (r[2] - r[0]) * x // 4, r[1] + (r[3] - r[1]) * y // 4) for x, y in ((2, 2), (1, 2), (3, 2), (2, 3), (1, 3))]
        q = next((x for x in sitios if suya(x)), None)
        if not q:
            raise Prohibido("Esa ventana está tapada.")
        u32.SetCursorPos(*q)
        if ctrl:
            _enviar(_tecla(VK["ctrl"]))
        try:
            for _ in range(abs(pasos)):
                _enviar(_Entrada(0, _Union(m=_Raton(0, 0, (120 if pasos > 0 else -120) & 0xFFFFFFFF, 0x800, 0, 0))))
                time.sleep(.012)
        finally:
            if ctrl:
                _enviar(_tecla(VK["ctrl"], flags=2))
        time.sleep(.05)
        u32.SetCursorPos(*antes)

    def ya(self, que, texto="", n=1, si=False, era=0):
        """Una orden corta sobre la ventana que tiene delante. Mismas reglas que lo demás: lo delicado vuelve como {'permiso': …}."""
        with self._turno:
            if self.activo:
                raise Prohibido("Ya estoy con otra cosa.")
            self.activo = True
        try:
            self.parado.clear()
            self.aviso, self.imagen, self.guiando, self.mia, self.n, self.controles = Callado(si), False, False, 0, 0, []
            if que == "web":
                os.startfile(reglas.direccion(texto))
                return {}
            if que == "ir":
                q = reglas.llano(texto)
                h = next((x for x in ventanas() if titulo(x) not in MIAS and len(q) > 2 and (q in reglas.llano(titulo(x)) or reglas.llano(programa(x)) in NOMBRES.get(q, (q,)))), 0)
                if not h:
                    return {"no": True}
                reglas.ventana(programa(h), titulo(h))
                traer(h)
                return {"ventana": titulo(h)[:90]}
            h = self.h = self._destino()
            if si and era != h:                                  # el sí era para otra ventana
                return {"no": "Ha cambiado la ventana de delante y no lo he hecho. Pídemelo otra vez."}
            prog = programa(h)
            reglas.ventana(prog, titulo(h))
            n = max(1, min(20, int(n or 1)))
            alto = max(1, (rect(h)[3] - rect(h)[1]) * 85 // 12000)          # una página, en saltos de la rueda
            if que in ("baja", "sube"):
                self._giro(h, (1 if que == "sube" else -1) * (3 if texto == "poco" else alto * n))
            elif que in ("mas", "menos"):
                self._giro(h, n if que == "mas" else -n, True)
            elif que in ("maximiza", "minimiza"):
                u32.ShowWindow(h, 3 if que == "maximiza" else 6)
            elif que in ("izquierda", "derecha"):
                _enviar(_tecla(0x5B, flags=1), _tecla(VK[que], flags=1), _tecla(VK[que], flags=3), _tecla(0x5B, flags=3))
            elif que in ATAJOS:
                solo, t = ATAJOS[que]
                if solo and prog not in reglas.NAVEGADORES and not (solo == "pestañas" and prog in ("explorer", "notepad", "excel")):
                    return {"no": "Eso lo hago en el navegador, y delante tienes «%s»." % titulo(h)[:60]}
                if prog == "excel" and que in ("pestaña", "pestaña_antes"):
                    t = ("ctrl", "avpag" if que == "pestaña" else "repag")
                for _ in range(n if solo == "pestañas" else 1):
                    self._combina(t)
            elif que == "busca":
                self._combina(("ctrl", "f"))
                time.sleep(.35)
                x = self._delante()                              # en Edge, el cuadro de buscar es otra ventana del mismo programa
                self.h = x if x and pid(x) == pid(h) else h
                self._escribe(texto.replace("\n", " ")[:200])
                self._combina(("enter",))
            elif que == "escribe":
                r = self.hacer({"a": "escribir", "texto": re.sub(r"\s*\n\s*", " ", texto)})
                return {"no": "No he podido: %s." % r["cambio"]} if r.get("cambio") else {}
            elif que in ("pulsa", "tecla"):
                r = self._pulsa(texto) if que == "pulsa" else self.hacer({"a": "teclas", "teclas": texto})
                return {"no": "No lo pulso: %s." % r["cambio"]} if r.get("cambio") else {"permiso": r["rechazado"], "h": h} if r.get("rechazado") else {}
            else:
                raise Prohibido("No sé hacer eso.")
            return {}
        finally:
            self.activo = False

    def _pulsa(self, texto):
        n = self._busca(texto, 0)
        if isinstance(n, str):
            return {"cambio": n}
        return self.hacer({"a": "clic", "n": n})
