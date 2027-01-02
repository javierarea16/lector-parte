"""Orión para Windows: abre la página «ia» en una ventana propia y reconoce la voz en este PC.

La página se sirve solo a este ordenador (127.0.0.1). El sonido del micrófono se convierte aquí en texto
sin internet y sin guardarlo. Lo único que sale a internet es lo que la página manda a la IA de internet elegida. La IA de
este PC (ia_local.py) no envía nada.

    Orion.exe                       abre el programa
    Orion.exe --servir              solo el servidor (pruebas)
    Orion.exe --comprobar voz.wav   comprueba que está completo; el resultado queda en comprobar.txt
    Orion.exe --poner carpeta n     pone esta versión en esa carpeta cuando se cierre el proceso n (actualizar.py)
    Orion.exe --seguir              se acaba de actualizar: usa la ventana que ya está abierta
"""
import datetime
import json
import os
import re
import socket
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
from urllib.parse import parse_qs, urlsplit

import actualizar
if len(sys.argv) == 4 and sys.argv[1] == "--poner":        # antes de cargar lo demás, que crearía carpetas donde no toca
    _t = actualizar.poner(*sys.argv[2:])
    if _t and sys.platform == "win32":
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, _t, "Orión", 0x10)
    os._exit(1 if _t else 0)

import arranque
if len(sys.argv) == 1 or "--seguir" in sys.argv:
    arranque.empezar()
try:
    import agenda
    import chats
    import avisos
    import boletines
    import conectores
    import copia
    import equipo
    import ia_local
    import diario
    import memoria
    import sentido
    import nube
    import reglas
    import salud
    import siempre
    import sitio
    import tecla
    import voz_pc
    import wiki
    import web_unica
    import ya
except BaseException:
    arranque.fallo()
    raise

VERSION = "4.0"
PUERTO = 47615                       # fijo: el navegador guarda la clave y los ajustes por dirección y puerto
BASE = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent.parent))
MODELO = BASE / "voz"
CARPETA = sitio.mudar(Path(os.environ.get("LOCALAPPDATA") or Path.home()))
CARPETAS_WEB = ("/ia/", "/web/", "/vehiculos/")
MAX_SONIDO, MAX_IA = 1_000_000, 8_000_000

ultimo_aviso = time.monotonic()
cerrojo = threading.Lock()
pagina_vista = threading.Event()      # algún navegador ha cargado la página de verdad
oidos = {}                           # id -> frase que se está oyendo
voz = voz_pc.Voz(MODELO, CARPETA / "mi_voz.npy")
control = None                       # se carga al usarlo
pc = equipo.Equipo(CARPETA)
eligiendo = threading.Lock()
RAIZ = sitio.raiz(CARPETA)            # la carpeta del programa: ahí van la memoria y la IA, para poder copiarlo todo a otro PC


def _suena():
    """¿Hay otro Orión abierto? Con él en marcha no se toca nada."""
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", PUERTO)) == 0


recuperado = copia.pendiente(RAIZ) if (RAIZ / "Datos" / "recuperar.json").is_file() and "--comprobar" not in sys.argv and not _suena() else ""      # antes de leer nada de Memoria ni de Datos
sitio.traer_ia(CARPETA / "ia", RAIZ / "IA")
local = ia_local.Local(RAIZ / "IA", BASE / "motor")
significado = sentido.Sentido(RAIZ / "IA", BASE / "motor")
mem = memoria.Memoria(RAIZ / "Memoria", RAIZ / "Datos" / "memoria.db", sentido=significado)
nubes = nube.Nube(RAIZ / "Datos" / "consumo.json")
mia = agenda.Agenda(RAIZ / "Datos" / "agenda.json")
hablado = chats.Chats(RAIZ / "Datos" / "chats")
hechos = diario.Diario(RAIZ / "Datos" / "diario.jsonl")
av = avisos.Avisos(RAIZ / "Datos" / "avisos.json")
fuera = conectores.Conectores(CARPETA, av, mia=mia)
bole = boletines.Boletines(RAIZ / "Datos" / "boletines", mem, av, lambda: equipo.conocida("Downloads"))
fuera.mas = bole.para_resumen
fuera.unir_web(web_unica.direccion(BASE))
enciclopedia = wiki.Wiki(RAIZ / "Datos" / "wiki.json", RAIZ)
copias = copia.Copia(RAIZ)
guardia = siempre.Siempre(RAIZ / "Datos" / "siempre.json", sys.executable if getattr(sys, "frozen", False) else "")


def soltar():
    """Antes de actualizar: que no quede nada usando los archivos del programa."""
    for x in (local, significado, nubes):
        try:
            x.parar()
        except Exception:
            pass
    for x in (mem, bole, enciclopedia):
        try:
            x.cerrar()
        except Exception:
            pass


act = actualizar.Actualizar(RAIZ, VERSION, soltar)


def orden_pc(d):
    """Lo que la página puede pedir sobre archivos y programas. Los límites están en equipo.py."""
    que, n, valor = str(d.get("que", "")), int(d.get("n") or 0), str(d.get("valor", ""))
    if que == "version":
        accion = str(d.get("accion") or "estado")
        if accion == "archivo":
            if not eligiendo.acquire(blocking=False):
                raise equipo.Error("Ya hay una ventana abierta para elegir. Búscala en la barra de tareas.")
            try:
                ruta = os.environ.get("ORION_ZIP_PRUEBA") or equipo.elegir("version")
            finally:
                eligiendo.release()
            return act.de_archivo(ruta) if ruta else act.estado()
        if accion not in ("estado", "buscar", "instalar", "cortar", "aplicar"):
            raise equipo.Error("No sé hacer eso.")
        return getattr(act, accion)()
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
    if que == "salud":
        return salud.estado(RAIZ)
    if que == "ya":
        return ya.hacer(valor, n)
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
        if que in ("buscar", "buscar_dentro", "programa"):
            return getattr(pc, que)(valor)
        if que in ("abrir", "leer"):
            return getattr(pc, que)(n)
        if que == "preparar":
            return pc.preparar(str(d.get("accion", "")), n, valor)
        if que == "hacer":
            frase = pc.preparar(str(d.get("accion", "")), n, valor)["frase"]
            r = pc.hacer(str(d.get("accion", "")), n, valor)
            hechos.apuntar("archivo", frase)
            return r
        if que == "deshacer":
            return pc.deshacer()
        if que == "guardar_excel":
            r = pc.guardar_excel(str(d.get("nombre", "")), valor, str(d.get("en") or ""))
            hechos.apuntar("documento", "Guardar la tabla %s en %s" % (r["nombre"], r["donde"]))
            return r
        if que == "guardar":
            r = pc.guardar(str(d.get("nombre", "")), valor, str(d.get("en") or ""))
            hechos.apuntar("documento", "Guardar el documento %s en %s" % (r["nombre"], r["donde"]))
            return r
    raise equipo.Error("No sé hacer eso.")


def orden_control(d):
    """Manejar el ordenador. Los límites están en reglas.py y se comprueban en cada paso."""
    global control
    if sys.platform != "win32" and control is None:
        raise equipo.Error("Eso solo funciona en Windows.")
    if control is None:
        import control as c
        control = c.Control()
    que = str(d.get("que", ""))
    if que == "empezar":
        return control.empezar(str(d.get("objetivo", "")), bool(d.get("imagen")), bool(d.get("guiando")))
    if que == "mirar":
        return control.mirar()
    if que == "hacer":
        return control.hacer(dict(d.get("paso") or {}), str(d.get("dice", "")))
    if que == "senalar":
        return control.senalar(int(d.get("n") or 0), str(d.get("di", "")), bool(d.get("escribe")))
    if que == "ya":
        return control.ya(str(d.get("valor", "")), str(d.get("texto", "")), int(d.get("n") or 1), d.get("si") is True, int(d.get("h") or 0))
    if que == "terminar":
        return control.terminar()
    if que == "parar":
        control.parado.set()
        return {}
    if que == "lanzar":
        return control.lanzar(str(d.get("nombre", "")))
    raise equipo.Error("No sé hacer eso.")


def orden_memoria(d):
    """La memoria. Qué carpetas pueden leer las IA de internet se decide en memoria.py."""
    que = str(d.get("que", ""))
    t = lambda k: str(d.get(k) or "")
    if que == "estado":
        e = mem.estado()
        return {**e, "otra": sitio.anterior(CARPETA, RAIZ), "onedrive": "onedrive" in str(RAIZ).lower()}
    if que == "significado":
        accion = t("accion") or "estado"
        if accion not in ("estado", "instalar", "cortar", "quitar"):
            raise equipo.Error("No sé hacer eso.")
        r = getattr(significado, accion)()
        if r["lista"]:
            threading.Thread(target=mem.entender, daemon=True).start()
        return r
    if que == "ficha":
        return mem.ficha()
    if que == "traer":
        sitio.traer(sitio.anterior(CARPETA, RAIZ), RAIZ, mem)
        return mem.estado()
    if que == "describir":
        mem.describir(t("ruta"), d.get("es"), d.get("fuera"))
    elif que in ("crear", "mover", "renombrar"):
        r = getattr(mem, que)(*{"crear": (t("nombre"), t("ruta")), "mover": (t("ruta"), t("carpeta")), "renombrar": (t("ruta"), t("nombre"))}[que])
        return {**mem.estado(), "nueva": r.get("ruta", "")}
    elif que == "quitar":
        mem.quitar(t("ruta"))
    elif que == "abrir":
        return mem.abrir(t("ruta"))
    elif que == "consultar":
        return mem.consultar(t("buscar"), t("carpeta"), bool(d.get("entero")), bool(d.get("dentro")), min(int(d.get("tope") or 20_000), 100_000))
    elif que == "guardar":
        return mem.guardar(t("carpeta"), t("titulo"), t("texto"))
    elif que == "apuntar":
        return mem.apuntar(t("texto"))
    else:
        raise equipo.Error("No sé hacer eso.")
    return mem.estado()


def orden_ia(d, va=None):
    """La IA que corre en este PC."""
    que = str(d.get("que", ""))
    if que == "pedir":
        return {"texto": local.pedir(str(d.get("sistema", "")), str(d.get("texto", "")), bool(d.get("json")), str(d.get("imagen") or ""), int(d.get("nivel") or 0), va)}
    if que == "elegir":
        return local.elegir(str(d.get("modelo", "")))
    if que in ("estado", "instalar", "cortar", "quitar"):
        return getattr(local, que)()
    raise ia_local.Error("No sé hacer eso.")


guardando = threading.Lock()


def orden_campo(d):
    """La torre y las tiendas de fuera: avisos, vigilancias, calendario, tiempo, noticias, Notion, Telegram y la voz de la persona."""
    que = str(d.get("que", ""))
    t = lambda k: str(d.get(k) or "")
    if que == "vencidos":
        return {**av.vencidos(), "mensajes": fuera.recoger()}
    if que == "estado":
        return {**av.estado(), "conexiones": fuera.estado(), "voz": voz.quien.sabe}
    if que == "web":
        u = t("url")
        if not re.fullmatch(r"https://[^\s\"'<>\\]{4,2000}", u):
            raise equipo.Error("Esa dirección no vale.")
        pc.abrir_con(u)
        return {}
    if que == "hecho":
        return hechos.apuntar("pc", t("objetivo"), list(d.get("pasos") or []), bool(d.get("bien")))
    if que == "diario":
        return hechos.contar(t("frase"))
    if que == "repetir":
        return hechos.repetir(t("frase"), t("sobre"))
    if que == "borrar_diario":
        return hechos.borrar()
    if que == "avisar":
        return av.poner(t("frase"), "resumen" if d.get("resumen") else "")
    if que == "avisar_en":
        c = datetime.datetime.fromtimestamp(float(d.get("cuando") or 0))
        if c <= datetime.datetime.now():
            raise equipo.Error("Esa hora ya ha pasado.")
        return av._mete(t("texto").strip()[:300] or "Es la hora", c)
    if que == "hora_resumen":
        return av.resumen(t("hora"))
    if que == "quitar":
        return av.quitar(t("id"))
    if que == "vigilar":
        if t("carpeta"):
            return av.vigilar("", carpeta=pc.carpeta_de(t("carpeta")))
        return av.vigilar(t("donde"), t("si"))
    if que == "conectar" and t("cual") == "web":
        return fuera.entrar_web(t("usuario"), str(d.get("clave") or "")[:200])
    if que == "preguntar_web":
        return fuera.preguntar_web(t("frase"))
    if que == "conectar":
        return fuera.poner(t("cual"), t("valor"))
    if que == "desconectar":
        return fuera.quitar(t("cual"))
    if que == "agenda":
        return fuera.con_web(fuera.decir_agenda(t("frase")), que, t("frase"))
    if que == "tiempo":
        return {"di": fuera.decir_tiempo(t("frase"))}
    if que == "horas":
        return fuera.horas()
    if que == "contactos":
        return {"contactos": mia.contactos()}
    if que == "contacto":
        return mia.guardar_contacto(dict(d.get("contacto") or {}))
    if que == "quien":
        return {"contactos": [{**c, "historial": [x["dia"] + ": " + x["que"] for x in mia.historial(c["nombre"])]} for c in mia.quien(t("frase"))]}
    if que == "evento":
        return mia.poner(dict(d.get("evento") or {}))
    if que == "eventos":
        return {"eventos": fuera.agenda(datetime.date.today(), min(60, max(1, int(d.get("dias") or 14))))}
    if que == "olvidar":
        return mia.quitar(t("id"))
    if que == "asunto":
        return mia.asunto(dict(d.get("asunto") or {}))
    if que == "asuntos":
        return {"asuntos": mia.abiertos()}
    if que == "hecho_asunto":
        return mia.hecho(t("id"), d.get("si", True) is not False)
    if que == "historial":
        return {"asuntos": mia.historial(t("nombre"))}
    if que == "iniciativa":
        return mia.iniciativa(solo_urge=d.get("urge") is True)
    if que == "noticias":
        return {"titulares": fuera.titulares(6), "nota": fuera.nota_titulares()}
    if que == "oficiales":
        return fuera.oficiales(t("cual"))
    if que == "resumen":
        return fuera.con_web(fuera.resumen(), que)
    if que == "notion":
        return fuera.notion(mem)
    if que == "siempre":
        return guardia.estado()
    if que == "siempre_poner":
        return guardia.poner(d.get("arranque"), d.get("despierto"))
    if que == "misiones":
        try:
            return {"lista": json.loads((RAIZ / "Datos" / "misiones.json").read_text("utf-8"))}
        except (OSError, ValueError):
            return {"lista": []}
    if que == "misiones_guarda":
        l = d.get("lista")
        b = json.dumps(l, ensure_ascii=False)
        if not isinstance(l, list) or len(b) > 6_000_000:
            raise equipo.Error("No puedo guardar las misiones.")
        f = RAIZ / "Datos" / "misiones.json"
        f.parent.mkdir(parents=True, exist_ok=True)
        with guardando:
            f.with_suffix(".tmp").write_text(b, "utf-8")
            f.with_suffix(".tmp").replace(f)
        return {}
    if que == "responder":
        return fuera.responder(t("texto"))
    if que in ("aprender_voz", "olvidar_voz"):
        voz.quien.empezar() if que == "aprender_voz" else voz.quien.olvidar()
        return {"voz": voz.quien.sabe}
    raise equipo.Error("No sé hacer eso.")


def orden_casa(d):
    """Lo que funciona sin internet: boletines, Wikipedia y copias de seguridad."""
    que = str(d.get("que", ""))
    t = lambda k: str(d.get(k) or "")
    if que == "estado":
        return {"boletines": bole.estado(), "wiki": enciclopedia.estado(), "copia": copias.estado(), "ia": local.estado(), "significado": significado.estado(), "voz": MODELO.is_dir()}
    if que == "boe":
        return bole.decir(t("frase"))
    if que == "boe_buscar":
        return {"lista": bole.buscar(t("texto")), "bod": bole.en_bod(t("texto")), **({"dias": bole.estado()["dias"]})}
    if que == "boe_leer":
        return bole.leer(t("id"))
    if que == "boe_guardar":
        return bole.guardar(t("id"))
    if que == "boe_al_dia":
        return bole.al_dia()
    if que == "normas":
        return bole.traer_normas()
    if que == "seguir":
        return bole.seguir(t("texto"))
    if que == "dejar":
        return bole.dejar(t("texto"))
    if que == "bod_recoger":
        return {"nuevos": bole.recoger(), **bole.estado()}
    if que == "wiki":
        return {"lista": enciclopedia.buscar(t("texto"), 3, min(12000, int(d.get("tope") or 5000))), "fecha": enciclopedia.fecha()}
    if que == "wiki_red":
        return {"lista": enciclopedia.en_red(t("texto")), "fecha": ""}
    if que == "wiki_instalar":
        return enciclopedia.instalar(t("cual"))
    if que == "wiki_cortar":
        return enciclopedia.cortar()
    if que == "copiar":
        return copias.hacer()
    if que == "copia_auto":
        return copias.auto(d.get("si") is not False)
    if que == "copia_sitio":
        if not eligiendo.acquire(blocking=False):
            raise equipo.Error("Ya hay una ventana abierta para elegir. Búscala en la barra de tareas.")
        try:
            r = equipo.elegir("copia")
        finally:
            eligiendo.release()
        return copias.poner(r) if r else copias.estado()
    if que == "copia_recuperar":
        return copias.recuperar(t("nombre"))
    raise equipo.Error("No sé hacer eso.")


def orden_nube(d, va=None):
    """Claude y ChatGPT, con la cuenta de la persona."""
    que, cual = str(d.get("que", "")), str(d.get("cual", ""))
    if que == "limites":
        return nubes.limites()
    if que == "estado":
        return nubes.estado(bool(d.get("nuevo", True)))
    if que == "calentar":
        threading.Thread(target=nubes.calentar, args=(int(d.get("nivel") or 0),), daemon=True).start()
        return {}
    if cual not in nube.CUALES:
        raise nube.Error("No conozco esa IA.")
    if que == "pedir":
        return {"texto": nubes.pedir(cual, str(d.get("sistema", "")), str(d.get("texto", "")), int(d.get("nivel") or 0), str(d.get("imagen") or ""), va, d.get("red") is True)}
    if que in ("conectar", "salir"):
        return getattr(nubes, que)(cual)
    raise nube.Error("No sé hacer eso.")


def nuevo_oido(siempre=False, aprende=False):
    ahora, clave = time.monotonic(), uuid.uuid4().hex
    f = voz.nuevo(siempre, aprende)
    with cerrojo:
        for k in [k for k, v in oidos.items() if ahora - v.vista > 60]:
            del oidos[k]
        oidos[clave] = f
    return clave


def oir(clave, sonido, fin, charla=True, nombre=""):
    with cerrojo:
        f = oidos[clave]
    f.charla, f.nombre = charla, nombre
    r = f.oir(sonido, fin)
    if r["fin"]:
        with cerrojo:
            oidos.pop(clave, None)
    return r


class Servidor(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".webmanifest": "application/manifest+json"}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(BASE), **k)

    def log_message(self, *a):
        pass                         # no se guarda nada de lo que se hace

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Frame-Options", "SAMEORIGIN")       # la miniatura es una página del propio programa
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

    def directo(self, f, d):
        """La respuesta de una IA según la escribe: una línea por trozo, {"t": lo de ahora}, y al final {"texto": todo} o {"error": …}."""
        self.close_connection = True
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
        self.send_header("Connection", "close")
        self.end_headers()
        van = [0]

        def di(x):
            try:
                self.wfile.write(json.dumps(x, ensure_ascii=False).encode("utf-8") + b"\n")
                self.wfile.flush()
            except OSError:                                  # la página ha dejado de escuchar
                raise ia_local.Cortado()

        def va(t):
            di({"t": t[van[0]:]})
            van[0] = len(t)
        try:
            di(f(d, va))
        except ia_local.Cortado:
            pass
        except (equipo.Error, ia_local.Error, nube.Error) as e:
            di({"error": str(e), "limite": getattr(e, "limite", False)})
        except Exception as e:
            di({"error": "La IA ha fallado (%s)." % type(e).__name__})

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
            self.json({"orion": VERSION})
        elif ruta == "/api/tecla":                           # espera a que se pulse la tecla de llamar, desde cualquier programa
            self.json(tecla.espera(int(parse_qs(urlsplit(self.path).query).get("n", ["0"])[0] or 0)))
        elif ruta.startswith(CARPETAS_WEB) and ".." not in ruta and "%" not in ruta:
            if ruta == "/ia/app.js":
                pagina_vista.set()
            super().do_GET()
        else:
            self.send_error(404)

    def do_POST(self):
        if not self.permitido():
            return
        n = int(self.headers.get("Content-Length") or 0)
        if urlsplit(self.path).path in ("/api/memoria/subir", "/api/memoria/leer") and self.headers.get("Origin"):
            q = parse_qs(urlsplit(self.path).query)
            try:
                if urlsplit(self.path).path.endswith("/leer"):
                    return self.json(memoria.leer_suelto(q.get("nombre", [""])[0], self.rfile, n))
                return self.json(mem.recibir(q.get("carpeta", [""])[0], q.get("nombre", [""])[0], self.rfile, n))
            except (equipo.Error, OSError) as e:
                self.close_connection = True                 # puede quedar parte del archivo sin leer
                return self.json({"error": str(e) if isinstance(e, equipo.Error) else "No he podido con ese archivo."}, 409)
        if n > (MAX_IA if self.path in ("/api/ia", "/api/nube") else MAX_SONIDO):
            self.close_connection = True
            return self.send_error(413)
        sonido, u = self.rfile.read(n), urlsplit(self.path)
        try:
            if u.path in ("/api/pc", "/api/control", "/api/ia", "/api/memoria", "/api/nube", "/api/campo", "/api/chats", "/api/casa"):
                if self.headers.get("Origin") is None:       # el navegador siempre lo manda en un POST
                    return self.json({"error": "origen"}, 403)
                try:
                    if u.path in ("/api/ia", "/api/nube") and (d := json.loads(sonido)).get("que") == "pedir" and d.get("va"):
                        return self.directo(orden_ia if u.path == "/api/ia" else orden_nube, d)
                    return self.json({"/api/pc": orden_pc, "/api/control": orden_control, "/api/ia": orden_ia, "/api/memoria": orden_memoria, "/api/nube": orden_nube, "/api/campo": orden_campo, "/api/casa": orden_casa, "/api/chats": hablado.orden}[u.path](json.loads(sonido)))
                except (equipo.Error, actualizar.Error, reglas.Prohibido, ia_local.Error, nube.Error) as e:
                    return self.json({"error": str(e), "limite": getattr(e, "limite", False)}, 409)
            if u.path == "/api/voz/decir":
                d = json.loads(sonido)
                b = voz.decir(str(d.get("texto", "")), bool(d.get("mujer")))
                self.send_response(200)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("Content-Length", str(len(b)))
                self.end_headers()
                return self.wfile.write(b)
            if u.path == "/api/voz/nota":
                return self.json({"texto": voz.nota(sonido)})
            if u.path == "/api/voz/nueva":
                return self.json({"id": nuevo_oido(u.query == "siempre=1", u.query == "aprende=1")})
            if u.path.startswith("/api/voz/"):
                q = parse_qs(u.query)
                return self.json(oir(u.path.rsplit("/", 1)[1], sonido, "fin" in q, "nombre" not in q, q.get("nombre", [""])[0][:30]))
        except KeyError:
            return self.json({"error": "caducado"}, 410)
        except Exception as e:       # falta el modelo o no carga: la página lo dice y se puede seguir escribiendo
            if type(e).__name__ == "Parado":
                return self.json({"error": "parado"}, 409)
            return self.json({"error": "No he podido hacerlo (%s)." % type(e).__name__}, 500)
        self.send_error(404)


def ya_abierto(puerto):
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open("http://127.0.0.1:%d/api/vivo" % puerto, timeout=2) as r:
            d = json.load(r)
    except Exception:
        return False
    if "jarvis" in d:                # el programa de antes de cambiar de nombre usa el mismo puerto
        raise RuntimeError("Jarvis, la versión anterior, está abierto. Ciérralo y vuelve a abrir Orión.")
    if d.get("orion", VERSION) != VERSION:       # si no, se usaría esa sin decir nada y parecería que esta no hace nada
        raise RuntimeError("Hay otra versión de Orión en marcha, la %s, aunque no se vea.\n\nPulsa Ctrl + Mayús + Esc, elige cada Orion.exe y dale a «Finalizar tarea». Después abre este otra vez." % str(d["orion"])[:12])
    return "orion" in d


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


de_repuesto = False


def navegador(cual=""):
    """Edge o Chrome, el que se pida o el primero que haya."""
    for n, exe in (("edge", r"Microsoft\Edge\Application\msedge.exe"), ("chrome", r"Google\Chrome\Application\chrome.exe")):
        for raiz in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
            p = Path(os.environ.get(raiz) or "?") / exe
            if cual in ("", n) and p.is_file():
                return p
    return None


# ventana con su perfil; lo mismo con Chrome; sin la tarjeta gráfica; con el perfil de siempre
FORMAS = ("edge propia", "chrome propia", "edge sin grafica", "edge normal", "chrome normal")


def forma_buena():
    try:
        f = (CARPETA / "ventana.txt").read_text(encoding="utf-8").strip()
    except OSError:
        f = ""
    hay = [x for x in FORMAS if navegador(x.split()[0])] or [FORMAS[0]]
    return f if f in hay else hay[0]


def se_ve():
    """¿Hay una ventana de Orión que la persona pueda ver? Puede cargar la página y quedarse escondida o fuera de la pantalla."""
    if sys.platform != "win32":
        return pagina_vista.is_set()
    import ctypes
    from ctypes import wintypes as w
    u, hay = ctypes.windll.user32, []
    u.MonitorFromWindow.restype = ctypes.c_void_p
    u.MonitorFromWindow.argtypes = [w.HWND, w.DWORD]

    @ctypes.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)
    def mira(h, _):
        t = ctypes.create_unicode_buffer(200)
        u.GetWindowTextW(h, t, 200)
        if t.value.startswith("Orión · Encargos") and not re.search("Microsoft|Google", t.value) and u.IsWindowVisible(h):
            r, tapada = w.RECT(), ctypes.c_int(0)
            u.GetWindowRect(h, ctypes.byref(r))
            ctypes.windll.dwmapi.DwmGetWindowAttribute(w.HWND(h), 14, ctypes.byref(tapada), 4)
            if not tapada.value and (u.IsIconic(h) or (r.right - r.left > 200 and u.MonitorFromWindow(h, 0))):
                hay.append(h)
        return True
    u.EnumWindows(mira, 0)
    return bool(hay)


def espera_ventana(plazo, ajena=False):
    fin = time.monotonic() + plazo
    while time.monotonic() < fin:
        if (ajena or pagina_vista.is_set()) and se_ve():
            return True
        time.sleep(.5)
    return False


def vigilar_ventana(direccion, ventana, plazo=30, ajena=False):
    """Si la ventana no llega a verse, se prueba de otra forma, y la que va bien se usa desde entonces. Lo último, el navegador de siempre.
    ajena: la página la sirve otro Orión que ya estaba abierto, así que aquí no se sabe si se ha cargado."""
    global de_repuesto
    forma = forma_buena()
    formas = [forma] + [f for f in FORMAS if f != forma and navegador(f.split()[0])]
    for i, f in enumerate(formas):
        if i:
            de_repuesto = True
            pagina_vista.clear()
            try:
                if ventana and ventana.poll() is None:       # la que no se ve, fuera: si no, tendría cogido el perfil
                    ventana.terminate()
                    ventana.wait(10)
            except (OSError, subprocess.TimeoutExpired):
                pass
            ventana = abrir_ventana(direccion, f)
        if espera_ventana(plazo if not i else plazo * .7, ajena):
            arranque.paso("La ventana se ve.")
            try:
                (CARPETA / "ventana.txt").write_text(f, encoding="utf-8")
            except OSError:
                pass
            return
        arranque.paso("No se ve en %d s. Página cargada: %s. Navegador: %s." % (plazo, "sí" if pagina_vista.is_set() else "no", "sin abrir" if not ventana else "en marcha" if ventana.poll() is None else "cerrado, código %s" % ventana.returncode))
        if not ventana:
            break
    de_repuesto = True
    pagina_vista.clear()
    arranque.paso("Se abre en el navegador de siempre.")
    import webbrowser
    try:
        webbrowser.open(direccion)
    except Exception:
        arranque.fallo()
    if ajena:
        return
    if pagina_vista.wait(plazo):
        arranque.paso("Se ha cargado en el navegador de siempre.")
        return
    arranque.paso("Tampoco se ha cargado ahí.")
    aviso("Orión está en marcha, pero su ventana no sale.\n\nAbre tu navegador y escribe:\n%s\n\nLo que ha pasado está apuntado en:\n%s" % (direccion, arranque.sitio or "ningún sitio, no he podido escribirlo"))


def abrir_ventana(direccion, forma=""):
    forma = forma or forma_buena()
    cual, modo = forma.split(" ", 1)
    exe = navegador(cual)
    arranque.paso("Ventana «%s» con %s" % (forma, exe or "el navegador de siempre: no encuentro Edge ni Chrome"))
    if not exe:
        import webbrowser
        webbrowser.open(direccion)
        return None
    CARPETA.mkdir(parents=True, exist_ok=True)
    if modo == "normal":
        return subprocess.Popen([str(exe), "--app=" + direccion], cwd=str(CARPETA))
    return subprocess.Popen([str(exe), "--app=" + direccion, "--user-data-dir=" + str(CARPETA / ("navegador" if cual == "edge" or not navegador("edge") else "navegador_chrome")), "--start-maximized",
                             "--no-first-run", "--no-default-browser-check", "--disable-background-mode", "--disable-background-timer-throttling", "--disable-renderer-backgrounding",
                             "--disable-backgrounding-occluded-windows",
                             "--autoplay-policy=no-user-gesture-required"] + (["--disable-gpu"] if modo == "sin grafica" else []), cwd=str(CARPETA))


def esperar_cierre(ventana):
    global ultimo_aviso
    inicio = time.monotonic()
    if ventana:
        ventana.wait()
        arranque.paso("La ventana se ha cerrado, código %s." % ventana.returncode)
        if time.monotonic() - inicio > 15 and not de_repuesto:
            return
    # La ventana la lleva otro proceso: se sigue mientras la página dé señales (en segundo plano avisa cada minuto)
    ultimo_aviso = time.monotonic()
    while time.monotonic() - ultimo_aviso < 200:
        time.sleep(5)


def comprobar(wav):
    import docx, icalendar, openpyxl, pypdf, recurring_ical_events, tkinter  # noqa: E401,F401  (que estén dentro del .exe)
    import datetime
    import libzim, olefile  # noqa: E401,F401
    from libzim.reader import Archive  # noqa: F401
    from libzim.search import Searcher  # noqa: F401
    from libzim.suggestion import SuggestionSearcher  # noqa: F401
    import zoneinfo
    zoneinfo.ZoneInfo("Europe/Madrid")
    ics = b"BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\nBEGIN:VEVENT\r\nUID:1\r\nSUMMARY:x\r\nDTSTART:20260101T100000Z\r\nRRULE:FREQ=DAILY\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n"
    assert recurring_ical_events.of(icalendar.Calendar.from_ical(ics)).between(datetime.date(2026, 2, 1), datetime.date(2026, 2, 2))
    assert (MODELO / "quien.onnx").is_file()
    if sys.platform == "win32":
        import control, uiautomation  # noqa: E401,F401
        from PIL import ImageGrab  # noqa: F401
        import escaneados
        assert escaneados.puede(), "no carga el lector de imágenes de Windows"
    _, puerto = arrancar()
    abrir = urllib.request.build_opener(urllib.request.ProxyHandler({})).open
    url = "http://127.0.0.1:%d" % puerto
    for f in ("/ia/", "/ia/app.js", "/ia/escena.js", "/ia/hoguera.js", "/ia/logo/orion.webp", "/ia/campo.js", "/ia/mini.html", "/ia/mini.js", "/ia/grenze-400.woff2", "/ia/voz.js", "/ia/micro.js", "/ia/agente.js", "/ia/control.js", "/ia/local.js", "/ia/memoria.js", "/ia/nube.js", "/ia/tapar.js", "/ia/guia.js", "/ia/casa.js", "/ia/misiones.js", "/ia/registro.js", "/ia/oficina.js", "/ia/oficina/motor.js", "/ia/oficina/oficina.css", "/ia/oficina/bricolage.woff2", "/ia/oficina/camo.png", *(f"/ia/oficina/{n}.glb" for n in ("sala", "orion", "claude", "gemini", "chatgpt")), *(f"/ia/oficina/{n}_{x}.webp" for n in ("color", "noche", "dia", "lamparas") for x in "ab"), "/ia/movil.js", "/ia/chats.js", "/web/qr.js", "/vehiculos/jsqr.js", "/vehiculos/qrcode.js", "/vehiculos/estilos.css", "/ia/escena/baile.json", "/ia/escena/orion.webp", "/ia/escena/chatgpt.webp", "/ia/escena/gemini.webp", "/ia/escena/claude.webp", "/ia/escena/local.webp", "/ia/escena/atras.webp", "/ia/escena/delante.webp", "/ia/escena/llama.webp", *(f"/ia/escena/b_{q}_{v}.webp" for q in ("orion", "chatgpt", "gemini", "claude", "local") for v in ("fr", "tf", "la", "tb", "ba"))):
        assert abrir(url + f).status == 200, f
    clave = json.load(abrir(url + "/api/voz/nueva", b""))["id"]
    with wave.open(wav) as w:
        assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (16000, 1, 2), "el wav debe ser 16 kHz, mono, 16 bits"
        while trozo := w.readframes(4000):
            r = json.load(abrir(url + "/api/voz/" + clave, trozo))
            if r["fin"]:
                break
    if sys.platform == "win32":
        assert (local.motor / "llama-server.exe").is_file()
    assert abrir(url + "/api/voz/decir", b'{"texto":"Hola"}').read(4) == b"RIFF"
    return r["texto"]


def aviso(texto):
    if sys.platform == "win32":
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, texto, "Orión", 0x10)


def main():
    if sys.platform == "win32":
        import control as c
        c.nitido()
    salida = Path("comprobar.txt").resolve()
    wav = str(Path(sys.argv[-1]).resolve())
    if MODELO.is_dir():
        os.chdir(MODELO)             # con rutas relativas da igual que la carpeta lleve acentos
    if "--comprobar" in sys.argv:
        try:
            t, malo = "TEXTO: " + comprobar(wav), 0
        except Exception:
            t, malo = traceback.format_exc(), 1
        salida.write_text(t, encoding="utf-8")
        return malo
    arranque.paso("Orión %s. Memoria y datos en %s" % (VERSION, "la carpeta del programa" if RAIZ != CARPETA else "la carpeta del usuario"))
    servidor, puerto = arrancar()
    arranque.paso("Puerto %d%s" % (puerto, "" if servidor else ", ya estaba abierto"))
    if "--servir" in sys.argv:
        while servidor:
            time.sleep(3600)
        return 0
    if servidor:
        av.velar()
        fuera.atender()
        bole.velar()
        copias.velar()
        guardia.velar()
        if recuperado:
            av.saltan.append({"texto": recuperado, "accion": "", "tarde": "", "web": ""})
        tecla.velar()
        threading.Thread(target=lambda: MODELO.is_dir() and voz.preparar(), daemon=True).start()   # así la primera frase no espera
        threading.Thread(target=act.limpiar, daemon=True).start()
    ventana = None
    if "--seguir" in sys.argv and servidor:          # la página de antes sigue abierta y se recarga sola
        inicio = ultimo_aviso
        for _ in range(100):
            if ultimo_aviso != inicio:
                break
            time.sleep(.2)
        else:
            ventana = abrir_ventana("http://127.0.0.1:%d/ia/" % puerto)
    else:
        ventana = abrir_ventana("http://127.0.0.1:%d/ia/" % puerto)
    if servidor:
        if ventana:
            threading.Thread(target=vigilar_ventana, args=("http://127.0.0.1:%d/ia/" % puerto, ventana), daemon=True).start()
        esperar_cierre(ventana)
    elif ventana:
        vigilar_ventana("http://127.0.0.1:%d/ia/" % puerto, ventana, ajena=True)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        arranque.fallo()
        aviso("No se ha podido abrir Orión.\n\n%s" % e)
        sys.exit(1)
