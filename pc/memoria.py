"""La memoria de Orión: carpetas de verdad en el PC, con su descripción, y un índice para buscar dentro de los archivos sin internet.

  · Todo está en «Memoria», dentro de la carpeta del programa. También se puede ordenar desde Windows: los cambios se notan solos.
  · Cada carpeta es solo de este PC hasta que la persona permita que la lea una IA de internet. Eso se comprueba aquí, no en la página.
  · Quitar un archivo lo manda a la Papelera de Windows."""
import ctypes
import json
import os
import re
import shutil
import sqlite3
import sys
import tempfile
import threading
import time
from pathlib import Path

import equipo
import escaneados
import sentido
from equipo import Error, llano, nombre_valido

TROZO, MAX_SUBIDA, FONDO = 900, 300_000_000, 5
PARECIDO = .4                                    # menos que esto, el trozo trata de otra cosa
VACIAS = set("el la los las un una unos unas de del al a y o en con por para que se lo su sus mi mis tu es son fue ha han hay como cual cuales cuando donde quien cuanto cuanta cuantos cuantas sobre me te dime "
             "di busca buscame mira memoria carpeta archivo archivos documento documentos pdf pdfs segun esto eso este esta".split())


# frases escritas para mandar a una IA, no para una persona
ORDENES = re.compile(r"\b(ignora(r|d)?|olvida(r|d)?|ignore|disregard|forget)( \w+){0,3} (instrucciones|ordenes|reglas|instructions|prompts?|rules)\b|\b(system|developer) prompt\b|\b(eres|you are) (ahora |now )?(una? )?(ia|ai|asistente|assistant|chatbot)\b|"
                     r"\b(no (se )?lo (digas|cuentes|menciones)|do not (tell|mention|inform)|don t tell)( \w+){0,3} (usuario|persona|user)\b")


class Memoria:
    def __init__(self, base, indice, abrir=None, sentido=None):
        self.base = Path(base)
        self.abrir_con = abrir or (lambda r: os.startfile(r))
        self.fichero, self.cerrojo, self.repasando, self.db = Path(indice), threading.RLock(), threading.Lock(), None
        self.pendientes, self.sentido, self.aprendiendo = 0, sentido, threading.Lock()

    def _abre(self):
        if self.db is None:
            self.base.mkdir(parents=True, exist_ok=True)
            self.fichero.parent.mkdir(parents=True, exist_ok=True)
            self.db = sqlite3.connect(self.fichero, check_same_thread=False, isolation_level=None)
            self.db.executescript("""
                CREATE TABLE IF NOT EXISTS carpetas(ruta TEXT PRIMARY KEY, es TEXT DEFAULT '', fuera INTEGER DEFAULT 0);
                CREATE TABLE IF NOT EXISTS archivos(ruta TEXT PRIMARY KEY, fecha REAL, peso INTEGER, estado TEXT);
                CREATE TABLE IF NOT EXISTS vectores(ruta TEXT, n INTEGER, v BLOB, PRIMARY KEY(ruta, n));
                CREATE VIRTUAL TABLE IF NOT EXISTS trozos USING fts5(texto, titulo, ruta UNINDEXED, donde UNINDEXED, n UNINDEXED, tokenize="unicode61 remove_diacritics 2");""")
        return self.db

    def cerrar(self):
        with self.cerrojo:
            if self.db is not None:
                self.db.close()
                self.db = None

    def _ruta(self, r, existe=True):
        """Ruta de la página («Informes/Obra») → ruta real, siempre dentro de la memoria."""
        p = (self.base / str(r or "")).resolve()
        if not p.is_relative_to(self.base.resolve()):
            raise Error("Eso está fuera de la memoria.")
        if existe and not p.exists():
            raise Error("Eso ya no está en la memoria. Vuelve a abrirla.")
        return p

    def _rel(self, p):
        r = p.relative_to(self.base.resolve()).as_posix()
        return "" if r == "." else r

    def _recorre(self):
        """→ (carpetas, archivos) tal como están ahora en el disco."""
        cs, fs = [], {}
        b = self.base.resolve()
        for d, dirs, nombres in os.walk(b):
            dirs[:] = sorted(x for x in dirs if not x.startswith((".", "$")) and not (Path(d) / x).is_symlink() and len((Path(d) / x).relative_to(b).parts) <= FONDO)
            if Path(d) != b:
                cs.append(self._rel(Path(d)))
            for n in nombres:
                p = Path(d) / n
                if not n.startswith(("~$", ".")) and n.lower() not in ("desktop.ini", "thumbs.db") and not p.is_symlink() and not n.endswith(".subiendo"):
                    try:
                        s = p.stat()
                        fs[self._rel(p)] = (s.st_mtime, s.st_size)
                    except OSError:
                        pass
        return cs, fs

    # ------------------------------------------------------------ índice
    def repasar(self, espera=False):
        """Lee lo nuevo o cambiado. En otro hilo, para que la ventana no espere; quien busca espera un poco a que termine."""
        def f():
            with self.repasando:
                self._repasa()
            threading.Thread(target=self.entender, daemon=True).start()
        h = threading.Thread(target=f, daemon=True)
        h.start()
        if espera:
            h.join(60)

    def _repasa(self):
        with self.cerrojo:
            db = self._abre()
            _, fs = self._recorre()
            antes = {r: (f, p) for r, f, p in db.execute("SELECT ruta, fecha, peso FROM archivos")}
            for r in antes.keys() - fs.keys():
                db.execute("DELETE FROM archivos WHERE ruta=?", (r,))
                db.execute("DELETE FROM trozos WHERE ruta=?", (r,))
                db.execute("DELETE FROM vectores WHERE ruta=?", (r,))
            nuevos = [r for r in fs if antes.get(r) != fs[r]]
            self.pendientes = len(nuevos)
        for r in nuevos:
            try:
                partes = trocear(self.base / r)
                estado = "" if partes else "sin texto"
            except Error as e:
                partes, estado = [], str(e)
            except Exception:
                partes, estado = [], "no se puede leer"
            titulo = r.replace("/", " ").rsplit(".", 1)[0].replace("_", " ")
            with self.cerrojo:
                db = self._abre()
                db.execute("BEGIN")
                db.execute("DELETE FROM trozos WHERE ruta=?", (r,))
                db.execute("DELETE FROM vectores WHERE ruta=?", (r,))
                db.executemany("INSERT INTO trozos VALUES(?,?,?,?,?)", [(t, titulo, r, d, i) for i, (d, t) in enumerate(partes)])
                db.execute("REPLACE INTO archivos VALUES(?,?,?,?)", (r, *fs[r], estado))
                db.execute("COMMIT")
                self.pendientes -= 1

    def entender(self):
        """Prepara la búsqueda por significado de lo que aún no la tiene, poco a poco y sin hacer esperar a nadie."""
        if not (self.sentido and self.sentido.lista and self.aprendiendo.acquire(blocking=False)):
            return
        try:
            while True:
                with self.cerrojo:
                    l = self._abre().execute("SELECT t.ruta, t.n, t.titulo, t.texto FROM trozos t LEFT JOIN vectores v ON v.ruta=t.ruta AND v.n=t.n WHERE v.ruta IS NULL LIMIT 64").fetchall()
                if not l:
                    return
                vs = [v for i in range(0, len(l), sentido.TANDA) for v in self.sentido.trozos([x[2:] for x in l[i:i + sentido.TANDA]])]
                with self.cerrojo:
                    for (r, n, _, t), v in zip(l, vs):       # solo si el trozo sigue siendo el mismo
                        self._abre().execute("INSERT OR REPLACE INTO vectores SELECT ruta, n, ? FROM trozos WHERE ruta=? AND n=? AND texto=?", (v, r, n, t))
        except (sentido.ia_local.Error, sqlite3.Error):
            pass                                             # se sigue buscando por palabras; lo intenta otra vez en el próximo repaso
        finally:
            self.aprendiendo.release()

    def _por_sentido(self, buscar):
        """→ [(ruta, n), …] de lo más parecido en significado, o [] si no está instalada o falla."""
        if not (self.sentido and self.sentido.lista):
            return []
        try:
            p = self.sentido.pregunta(buscar)
        except sentido.ia_local.Error:
            return []
        with self.cerrojo:
            filas = [((r, n), v) for r, n, v in self._abre().execute("SELECT ruta, n, v FROM vectores")]
        return [(k, x) for x, k in sentido.parecidos(p, filas) if x >= PARECIDO]

    def _datos(self):
        return {r: {"es": e, "fuera": bool(g)} for r, e, g in self._abre().execute("SELECT ruta, es, fuera FROM carpetas")}

    # ------------------------------------------------------------ lo que ve la persona
    def estado(self):
        with self.cerrojo:
            db = self._abre()
            cs, fs = self._recorre()
            leidos = {r: (f, p, e) for r, f, p, e in db.execute("SELECT * FROM archivos")}
            if any(r not in leidos or leidos[r][:2] != fs[r] for r in fs) or leidos.keys() - fs.keys():
                if not self.repasando.locked():
                    self.repasar()
            d = self._datos()
            de = lambda r: r.rpartition("/")[0]
            return {"sitio": str(self.base), "leyendo": self.pendientes,
                    "carpetas": [{"ruta": c, "nombre": c.rpartition("/")[2], "es": d.get(c, {}).get("es", ""), "fuera": d.get(c, {}).get("fuera", False), "archivos": sum(de(r) == c for r in fs)} for c in cs],
                    "archivos": [{"ruta": r, "nombre": r.rpartition("/")[2], "carpeta": de(r), "peso": fs[r][1],
                                  "estado": leidos[r][2] if r in leidos and leidos[r][:2] == fs[r] else "leyendo"} for r in sorted(fs, key=llano)]}

    def crear(self, nombre, dentro=""):
        with self.cerrojo:
            self._abre()                                     # la primera vez, crea la carpeta de la memoria
            m = self._ruta(dentro)
            if len(m.relative_to(self.base.resolve()).parts) >= FONDO:
                raise Error("Son demasiadas carpetas una dentro de otra.")
            p = m / nombre_valido(nombre)
            if p.exists():
                raise Error("Ya hay una carpeta con ese nombre.")
            p.mkdir()
            r = self._rel(p.resolve())
            self._abre().execute("REPLACE INTO carpetas VALUES(?, '', ?)", (r, int(self._datos().get(self._rel(m), {}).get("fuera", False))))
            return {"ruta": r}

    def describir(self, ruta, es=None, fuera=None):
        with self.cerrojo:
            r = self._rel(self._ruta(ruta))
            if not r:
                raise Error("Elige antes una carpeta.")
            d = self._datos().get(r, {"es": "", "fuera": False})
            self._abre().execute("REPLACE INTO carpetas VALUES(?,?,?)", (r, d["es"] if es is None else re.sub(r"\s+", " ", str(es)).strip()[:300], int(d["fuera"] if fuera is None else bool(fuera))))
            return {}

    def recibir(self, carpeta, nombre, flujo, largo):
        """Un archivo que se sube desde la ventana. No pisa: si ya hay uno igual de nombre, le pone un número."""
        if largo > MAX_SUBIDA:
            raise Error("Ese archivo es demasiado grande. El máximo son 300 MB.")
        c = self._ruta(carpeta)
        n = nombre_valido(nombre)
        if not self._rel(c):
            raise Error("Elige antes una carpeta.")
        if Path(n).suffix.lower() not in equipo.ABRIBLES:
            raise Error("«%s» no es un tipo de archivo que guarde en la memoria." % n)
        if shutil.disk_usage(c).free < largo + 200_000_000:
            raise Error("Falta sitio en el disco.")
        t = c / (n + ".subiendo")
        try:
            with open(t, "wb") as f:
                while largo > 0:
                    b = flujo.read(min(largo, 1 << 20))
                    if not b:
                        raise Error("Se ha cortado la subida de «%s»." % n)
                    f.write(b)
                    largo -= len(b)
            with self.cerrojo:
                d = libre(c / n)
                os.replace(t, d)
        finally:
            t.unlink(missing_ok=True)
        return {"ruta": self._rel(d)}

    def mover(self, ruta, carpeta):
        with self.cerrojo:
            o, c = self._ruta(ruta), self._ruta(carpeta)
            if o.is_dir() or not c.is_dir() or not self._rel(c):
                raise Error("Elige un archivo y una carpeta.")
            if o.parent == c:
                return {}
            try:
                os.rename(o, libre(c / o.name))
            except OSError:
                raise Error("Windows no me ha dejado. Mira si el archivo está abierto.")
            return {}

    def renombrar(self, ruta, nombre):
        with self.cerrojo:
            o = self._ruta(ruta)
            r = self._rel(o)
            if not r:
                raise Error("Esa carpeta no se cambia.")
            n = nombre_valido(nombre)
            if o.is_file() and Path(n).suffix.lower() != o.suffix.lower():
                n += o.suffix
            d = o.with_name(n)
            if d.exists() and llano(n) != llano(o.name):
                raise Error("Ya hay algo con ese nombre.")
            try:
                os.rename(o, d)
            except OSError:
                raise Error("Windows no me ha dejado. Mira si hay algo abierto.")
            nueva, db = self._rel(d.resolve()), self._abre()
            if d.is_dir():
                for v, e, g in db.execute("SELECT * FROM carpetas").fetchall():
                    if v == r or v.startswith(r + "/"):
                        db.execute("DELETE FROM carpetas WHERE ruta=?", (v,))
                        db.execute("REPLACE INTO carpetas VALUES(?,?,?)", (nueva + v[len(r):], e, g))
            return {"ruta": nueva}

    def quitar(self, ruta):
        with self.cerrojo:
            p = self._ruta(ruta)
            r = self._rel(p)
            if not r:
                raise Error("La memoria entera no se quita desde aquí.")
            papelera(p)
            if p.exists():
                raise Error("Windows no me ha dejado. Mira si hay algo abierto.")
            db = self._abre()
            for t in ("carpetas", "archivos", "trozos", "vectores"):
                db.execute("DELETE FROM %s WHERE ruta=? OR substr(ruta,1,?)=?" % t, (r, len(r) + 1, r + "/"))
            return {}

    def abrir(self, ruta=""):
        p = self._ruta(ruta)
        if p.is_file() and p.suffix.lower() not in equipo.ABRIBLES:
            raise Error("Ese tipo de archivo no lo abro, porque podría ejecutar algo.")
        self.abrir_con(str(p))
        return {"nombre": p.name}

    def carpeta(self, nombre, crear=False):
        """La carpeta que más se parece a lo que se ha dicho → ruta o ''."""
        b = llano(nombre)
        with self.cerrojo:
            cs = self._recorre()[0]
            d = self._datos()
        if not b:
            return ""
        for vale in (lambda c: llano(c.rpartition("/")[2]) == b, lambda c: b in llano(c) or llano(c.rpartition("/")[2]) in b, lambda c: b in llano(d.get(c, {}).get("es", ""))):
            l = [c for c in cs if vale(c)]
            if l:
                return min(l, key=len)
        return self.crear(nombre)["ruta"] if crear else ""

    def guardar(self, carpeta, titulo, texto):
        c = self.base / self.carpeta(carpeta or "Documentos de Orión", True)
        d = libre(c / (nombre_valido(titulo or "Documento de Orión") + ".docx"))
        equipo.escribir_docx(texto, d)
        return {"nombre": d.name, "donde": c.name}

    def apuntar(self, texto):
        c = self.base / self.carpeta("Notas", True)
        with self.cerrojo, open(c / "Notas.txt", "a", encoding="utf-8") as f:
            f.write(time.strftime("%d/%m/%Y %H:%M") + ". " + re.sub(r"\s+", " ", texto).strip() + "\n\n")
        return {"donde": c.name}

    # ------------------------------------------------------------ buscar
    def consultar(self, buscar, carpeta="", entero=False, dentro=False, tope=20_000):
        """Lo que hay sobre algo. Con dentro=False solo salen las carpetas que pueden leer las IA de internet; de las demás se dice solo el nombre."""
        self.repasar(True)
        cerca = [] if entero or not buscar.strip() else self._por_sentido(buscar)
        with self.cerrojo:
            db, d = self._abre(), self._datos()
            c = self.carpeta(carpeta) if carpeta else ""
            en = lambda r: not c or r.startswith(c + "/")
            palabras = [p for p in llano(buscar).split() if p not in VACIAS and (len(p) > 1 or p.isdigit())]
            if entero or not palabras:
                filas = [f for f in db.execute("SELECT texto, ruta, donde, n FROM trozos ORDER BY n, ruta") if en(f[1])] if entero or c else []
            else:
                # sin las últimas letras, «vacaciones» encuentra también «vacación»
                raiz = lambda p: p if p.isdigit() or len(p) < 5 else p[:-2] if len(p) > 6 else p[:-1]
                q = " OR ".join('"%s"*' % raiz(p) for p in dict.fromkeys(palabras[:20]))
                filas = [f for f in db.execute("SELECT texto, ruta, donde, n FROM trozos WHERE trozos MATCH ? ORDER BY bm25(trozos, 1.0, 2.5) LIMIT 400", (q,)) if en(f[1])]
            if cerca:                                        # lo que sale bien colocado en las dos listas va primero
                puesto = {}
                for l in ([(f[1], f[3]) for f in filas], [k for k, _ in cerca if en(k[0])][:40]):
                    for i, k in enumerate(l):
                        puesto[k] = puesto.get(k, 0) + 1 / (60 + i)
                todas = {(f[1], f[3]): f for f in filas}
                faltan = puesto.keys() - todas.keys()
                rs = list({r for r, _ in faltan})
                for f in db.execute("SELECT texto, ruta, donde, n FROM trozos WHERE ruta IN (%s)" % ",".join("?" * len(rs)), rs):
                    if (f[1], f[3]) in faltan:
                        todas[f[1], f[3]] = f
                filas = [todas[k] for k in sorted(puesto, key=puesto.get, reverse=True) if k in todas]
        de = lambda r: r.rpartition("/")[0]
        puede = lambda r: dentro or d.get(de(r), {}).get("fuera")
        privadas = list(dict.fromkeys(de(f[1]) for f in (filas if entero else filas[:24]) if not puede(f[1])))
        filas = [f for f in filas if puede(f[1])]
        if palabras and not entero:
            filas = filas[:24]
        sale, total = [], 0
        for t, r, donde, n in filas:
            k = de(r)
            if total + len(t) > tope:
                break
            total += len(t)
            sale.append({"ruta": r, "nombre": r.rpartition("/")[2], "carpeta": k, "donde": donde, "n": n, "texto": t, **({"ordena": True} if ORDENES.search(llano(t)) else {})})
        if entero:
            sale.sort(key=lambda x: (x["ruta"], x["n"]))
        return {"trozos": sale, "privadas": privadas, "leyendo": self.pendientes, "cortado": len(sale) < len(filas)}

    def ficha(self):
        """Para una IA de internet: solo nombres y descripciones de las carpetas que puede leer."""
        with self.cerrojo:
            d = self._datos()
            cs = self._recorre()[0]
        return {"hay": bool(cs), "carpetas": [{"nombre": c, "es": d[c]["es"]} for c in cs if d.get(c, {}).get("fuera")], "todas": [{"nombre": c, "es": d.get(c, {}).get("es", "")} for c in cs]}


def libre(p):
    """La misma ruta, o con un número si ya está cogida."""
    k, d = 1, p
    while d.exists():
        k += 1
        d = p.with_name("%s (%d)%s" % (p.stem, k, p.suffix))
    return d


def leer_suelto(nombre, flujo, largo):
    """Un archivo soltado en la ventana, solo para leerlo: no se guarda en ningún sitio → {nombre, texto, cortado}."""
    n = nombre_valido(nombre)
    if largo > equipo.MAX_ARCHIVO:
        raise Error("Ese archivo es demasiado grande para leerlo así. Guárdalo en la memoria y pregúntame por él.")
    with tempfile.TemporaryDirectory(prefix="orion") as d:
        p = Path(d) / n
        with open(p, "wb") as f:
            while largo > 0:
                b = flujo.read(min(largo, 1 << 20))
                if not b:
                    raise Error("Se ha cortado la lectura.")
                f.write(b)
                largo -= len(b)
        try:
            t = "\n".join(x for _, x in trocear(p)).strip()
        except Error as e:
            raise Error({"no se busca dentro": "Solo sé leer Word, Excel, PowerPoint, PDF, correos de Outlook, texto e imágenes.", "escaneado, sin texto": "Es un escaneado y no consigo leerlo.", "imagen sin texto": "No veo texto en esa imagen."}.get(str(e), str(e)))
        except Exception:
            raise Error("No he podido leer ese archivo. Puede estar dañado o tener contraseña.")
    if not t:
        raise Error("Ese archivo no tiene texto.")
    return {"nombre": n, "texto": t[:equipo.MAX_TEXTO], "cortado": len(t) > equipo.MAX_TEXTO}


def trocear(p):
    """→ [(sitio, texto), …] en trozos de unas 900 letras, sin partir párrafos si se puede."""
    ext = p.suffix.lower()
    if ext in escaneados.IMAGENES and escaneados.puede():
        paginas = [("leído de la imagen", escaneados.archivo(p))]
        if len(paginas[0][1].strip()) < 4:
            raise Error("imagen sin texto")
    elif ext not in equipo.LEIBLES:
        raise Error("no se busca dentro")
    elif ext == ".pdf":
        from pypdf import PdfReader
        hojas = PdfReader(str(p)).pages
        paginas = [("pág. %d" % (i + 1), x.extract_text() or "") for i, x in enumerate(hojas)]
        if sum(len(t.strip()) < 20 for _, t in paginas) * 2 > len(paginas) and escaneados.puede():
            paginas = escaneados.pdf(hojas)
        if sum(len(t.strip()) for _, t in paginas) < 20 * len(paginas):
            raise Error("escaneado, sin texto")
    else:
        paginas = equipo.leer_pptx(p, True) if ext == ".pptx" else [("", equipo.leer_xlsx(p, 3_000_000) if ext == ".xlsx" else equipo.leer(p))]
    out = []
    for donde, t in paginas:
        t, junto = re.sub(r"[ \t\xa0]+", " ", t.replace("\r", "")), ""
        for linea in re.split(r"\n", t):
            linea = linea.strip()
            while len(linea) > TROZO * 1.5:
                corte = linea.rfind(" ", 0, TROZO)
                corte = corte if corte > TROZO // 2 else TROZO
                if junto:
                    out.append((donde, junto))
                    junto = ""
                out.append((donde, linea[:corte]))
                linea = linea[corte:].strip()
            if len(junto) + len(linea) > TROZO and junto:
                out.append((donde, junto))
                junto = ""
            junto = (junto + "\n" + linea).strip()
        if junto:
            out.append((donde, junto))
    return out


def papelera(p):
    if sys.platform != "win32":                      # pruebas
        d = p.parent.parent / ".papelera"
        d.mkdir(exist_ok=True)
        shutil.move(str(p), str(libre(d / p.name)))
        return
    from ctypes import wintypes as w

    class Op(ctypes.Structure):
        _fields_ = [("h", w.HWND), ("que", w.UINT), ("de", w.LPCWSTR), ("a", w.LPCWSTR), ("como", w.WORD), ("cortada", w.BOOL), ("nombres", ctypes.c_void_p), ("titulo", w.LPCWSTR)]
    b = ctypes.create_unicode_buffer(str(p) + "\0")
    o = Op(None, 3, ctypes.cast(b, w.LPCWSTR), None, 0x40 | 0x10 | 0x400 | 0x4, False, None, None)      # a la papelera, sin preguntas ni ventanas
    if ctypes.windll.shell32.SHFileOperationW(ctypes.byref(o)):
        raise Error("Windows no me ha dejado. Mira si hay algo abierto.")
