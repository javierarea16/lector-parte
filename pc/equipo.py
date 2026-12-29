"""Archivos y programas del PC para Orión.

Reglas, que se cumplen aquí y no dependen de lo que diga la IA:
  · Solo se tocan archivos dentro de las carpetas que ha elegido la persona, y solo se abren los programas de su lista.
  · Nunca se borra ni se pisa un archivo. Mover, copiar y cambiar el nombre se puede deshacer.
  · La página maneja números de resultado, no rutas: no puede pedir un archivo que no haya salido en una búsqueda."""
import json
import math
import os
import re
import shutil
import sys
import threading
import time
import unicodedata
import zipfile
from pathlib import Path
from xml.etree import ElementTree

ABRIBLES = {".txt", ".md", ".csv", ".docx", ".doc", ".odt", ".rtf", ".xlsx", ".xls", ".ods", ".pptx", ".ppt", ".pdf",
            ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp", ".mp3", ".wav", ".mp4"}      # nada que se ejecute
VACIAS_B = {"los", "las", "del", "una", "uno", "que", "con", "por", "para", "esta", "este", "estaba", "donde", "sobre", "tal", "documento", "documentos", "archivo", "archivos", "papel", "aquel", "aquella"}
LEIBLES = {".txt", ".md", ".csv", ".docx", ".xlsx", ".pptx", ".pdf", ".eml", ".msg"}
MAX_TEXTO, MAX_ARCHIVO, MAX_VISTOS, MAX_LISTA = 60_000, 40_000_000, 60_000, 12
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
X = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"


class Error(Exception):
    """Mensaje que se puede enseñar tal cual."""


def conocida(d):
    """Escritorio, Documentos o Descargas donde Windows los tenga de verdad: con OneDrive o a mano se cambian de sitio."""
    if os.name == "nt":
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders") as k:
                v = winreg.QueryValueEx(k, {"Desktop": "Desktop", "Documents": "Personal", "Downloads": "{374DE290-123F-4565-9164-39C4925E467B}"}[d])[0]
            if Path(os.path.expandvars(v)).is_dir():
                return Path(os.path.expandvars(v))
        except OSError:
            pass
    return Path.home() / d


def llano(s):
    s = unicodedata.normalize("NFD", s.lower())
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in s if not unicodedata.combining(c))).strip()


def nombre_valido(s):
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', " ", s).strip(" .")
    s = re.sub(r"\s+", " ", s)[:120].strip(" .")
    if not s or re.fullmatch(r"(?i)(con|prn|aux|nul|com\d|lpt\d)(\..*)?", s):
        raise Error("Ese nombre no vale para un archivo.")
    return s


class Equipo:
    def __init__(self, carpeta, abrir=None):
        self.fichero = Path(carpeta) / "equipo.json"
        self.abrir_con = abrir or (lambda r: os.startfile(r))
        self.cerrojo = threading.RLock()
        self.vistos, self.hechos, self.leidos = [], [], {}
        try:
            d = json.loads(self.fichero.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            d = {}
        self.carpetas = [str(c) for c in d.get("carpetas", [])]
        self.programas = [p for p in d.get("programas", []) if isinstance(p, dict) and p.get("nombre") and p.get("ruta")]

    def _guardar_lista(self):
        self.fichero.parent.mkdir(parents=True, exist_ok=True)
        t = self.fichero.with_suffix(".tmp")
        t.write_text(json.dumps({"carpetas": self.carpetas, "programas": self.programas}, ensure_ascii=False, indent=1), encoding="utf-8")
        os.replace(t, self.fichero)

    # ------------------------------------------------------------ límites
    def _dentro(self, ruta):
        r = Path(ruta).resolve()
        for c in self.carpetas:
            if r.is_relative_to(Path(c).resolve()):
                return r
        raise Error("Ese archivo está fuera de las carpetas que me has dado.")

    def _visto(self, n):
        if not 1 <= n <= len(self.vistos):
            raise Error("No tengo ese número en la lista. Busca primero el archivo.")
        r = self._dentro(self.vistos[n - 1])
        if not r.exists():
            raise Error("Ese archivo ya no está donde estaba. Búscalo otra vez.")
        return r

    def _ficha(self, r):
        for c in self.carpetas:
            b = Path(c).resolve()
            if r.is_relative_to(b):
                d = r.parent.relative_to(b)
                return {"nombre": r.name, "donde": str(Path(b.name) / d) if str(d) != "." else b.name, "carpeta": r.is_dir()}
        return {"nombre": r.name, "donde": "", "carpeta": r.is_dir()}

    def _enseñar(self, rutas):
        self.vistos = [str(r) for r in rutas]
        return {"archivos": [self._ficha(r) for r in rutas]}

    # ------------------------------------------------------------ lista de la persona
    def estado(self):
        return {"carpetas": [{"nombre": Path(c).name or c, "ruta": c} for c in self.carpetas], "programas": [{"nombre": p["nombre"], "ruta": p["ruta"]} for p in self.programas]}

    def poner_carpeta(self, ruta):
        r = Path(ruta).resolve()
        if not r.is_dir():
            raise Error("Esa carpeta no existe.")
        prohibidas = [Path(os.environ[v]).resolve() for v in ("SystemRoot", "ProgramFiles", "ProgramFiles(x86)", "ProgramData", "APPDATA", "LOCALAPPDATA") if os.environ.get(v)]
        if r == Path(r.anchor) or any(r.is_relative_to(p) or p.is_relative_to(r) for p in prohibidas):
            raise Error("Esa carpeta es del sistema o demasiado amplia. Elige una de documentos.")
        if str(r) not in self.carpetas:
            self.carpetas.append(str(r))
            self._guardar_lista()

    def poner_programa(self, nombre, ruta):
        ruta = ruta.strip()
        web = re.match(r"https?://[^\s/]+", ruta)
        if not web and not (Path(ruta).is_file() and Path(ruta).suffix.lower() in (".exe", ".lnk")):
            raise Error("Elige un programa, un acceso directo o una dirección web que empiece por https.")
        nombre = re.sub(r"\s+", " ", nombre).strip()[:40] or (Path(ruta).stem if not web else web.group(0).split("//")[1].removeprefix("www."))
        self.programas = [p for p in self.programas if llano(p["nombre"]) != llano(nombre)] + [{"nombre": nombre, "ruta": ruta}]
        self._guardar_lista()

    def quitar(self, que, n):
        l = {"carpeta": self.carpetas, "programa": self.programas}[que]
        if 0 <= n < len(l):
            del l[n]
            self.vistos = []
            self._guardar_lista()

    # ------------------------------------------------------------ órdenes
    def buscar(self, texto):
        if not self.carpetas:
            raise Error("Todavía no me has dado ninguna carpeta. Añádela en Ajustes.")
        palabras = [p for p in llano(texto).split() if p not in ("el", "la", "los", "las", "de", "del", "un", "una", "y", "en")]
        hallados, n = [], 0
        for c in self.carpetas:
            for base, dirs, archivos in os.walk(c):
                dirs[:] = [d for d in dirs if not d.startswith((".", "$"))]
                for nombre in dirs + archivos:
                    n += 1
                    if n > MAX_VISTOS:
                        break
                    if nombre.startswith(("~$", ".")) or not all(p in llano(nombre) for p in palabras):
                        continue
                    r = Path(base) / nombre
                    try:
                        hallados.append((r.stat().st_mtime, r))
                        self._dentro(r)
                    except (OSError, Error):
                        hallados = [h for h in hallados if h[1] != r]
        hallados.sort(key=lambda h: h[0], reverse=True)
        d = self._enseñar([r for _, r in hallados[:MAX_LISTA]])
        d["total"] = len(hallados)
        return d

    def buscar_dentro(self, texto, plazo=7):
        """«¿Dónde estaba la orden de…?»: mira el nombre y lo de dentro de los Word, Excel, PDF, correos y textos de las carpetas permitidas, los más nuevos primero.
        Lo ya leído se recuerda mientras el programa está abierto, así que la segunda vez es inmediato."""
        if not self.carpetas:
            raise Error("Todavía no me has dado ninguna carpeta. Añádela en Ajustes.")
        pal = [p[:-2] if len(p) > 6 else p[:-1] if len(p) > 4 else p for p in llano(texto).split() if len(p) > 2 and p not in VACIAS_B]
        if not pal:
            raise Error("Dime alguna palabra más de lo que buscas.")
        l, n = [], 0
        for c in self.carpetas:
            for base, dirs, archivos in os.walk(c):
                dirs[:] = [d for d in dirs if not d.startswith((".", "$"))]
                n += len(archivos)
                if n > MAX_VISTOS:
                    break
                for a in archivos:
                    r = Path(base) / a
                    if r.suffix.lower() in LEIBLES and not a.startswith(("~$", ".")):
                        try:
                            e = r.stat()
                            if e.st_size <= MAX_ARCHIVO:
                                l.append((e.st_mtime, r))
                        except OSError:
                            pass
        fin, sale, faltan = time.monotonic() + plazo, [], 0
        for f, r in sorted(l, key=lambda x: x[0], reverse=True):
            k = (str(r), f)
            if k not in self.leidos:
                if time.monotonic() > fin:
                    faltan += 1
                    if not any(p in llano(r.name) for p in pal):
                        continue
                    t = ""
                else:
                    try:
                        self._dentro(r)
                        t = leer(r)[:MAX_TEXTO]
                    except Exception:
                        t = ""
                    self.leidos[k] = t
                    if len(self.leidos) > 3000:
                        self.leidos.pop(next(iter(self.leidos)))
            else:
                t = self.leidos[k]
            nombre, dentro = llano(r.name), llano(t)
            hay = [p for p in pal if p in nombre or p in dentro]
            if len(hay) >= max(1, math.ceil(len(pal) * .6)):
                donde = next((x.strip() for x in t.split("\n") if any(p in llano(x) for p in pal)), "")
                sale.append((len(hay) + .6 * sum(p in nombre for p in pal), f, r, donde[:220]))
        sale.sort(key=lambda x: (x[0], x[1]), reverse=True)
        d = self._enseñar([x[2] for x in sale[:MAX_LISTA]])
        for a, x in zip(d["archivos"], sale):
            a["linea"] = x[3]
        return {**d, "total": len(sale), "faltan": faltan}

    def abrir(self, n):
        r = self._visto(n)
        if not r.is_dir() and r.suffix.lower() not in ABRIBLES:
            raise Error("Ese tipo de archivo no lo abro, porque podría ejecutar algo.")
        self.abrir_con(str(r))
        return {"nombre": r.name}

    def programa(self, nombre):
        b = llano(nombre)
        l = [p for p in self.programas if llano(p["nombre"]) == b] or [p for p in self.programas if b and (b in llano(p["nombre"]) or llano(p["nombre"]) in b)]
        if len(l) != 1:
            return {"no": True, "nombres": [p["nombre"] for p in self.programas]}
        try:
            self.abrir_con(l[0]["ruta"])
        except OSError:
            raise Error("No he podido abrir " + l[0]["nombre"] + ". Mira si sigue instalado.")
        return {"nombre": l[0]["nombre"]}

    def leer(self, n):
        r = self._visto(n)
        ext = r.suffix.lower()
        if ext not in LEIBLES:
            raise Error("Solo sé leer Word, Excel, PDF y texto.")
        if r.stat().st_size > MAX_ARCHIVO:
            raise Error("Ese archivo es demasiado grande.")
        try:
            t = leer(r)
        except Exception:
            raise Error("No he podido leer ese archivo. Puede estar dañado, abierto o tener contraseña.")
        t = re.sub(r"\n{3,}", "\n\n", t).strip()
        if not t:
            raise Error("Ese archivo no tiene texto. Si es un escaneado, no puedo leerlo.")
        return {"nombre": r.name, "texto": t[:MAX_TEXTO], "cortado": len(t) > MAX_TEXTO}

    def _destino(self, d):
        if not d.parent.is_dir():
            raise Error("Esa carpeta no existe.")
        self._dentro(d)
        if d.exists():
            raise Error("Ya hay algo llamado «" + d.name + "» ahí, y no piso archivos.")
        return d

    def _carpeta(self, nombre):
        b = llano(nombre)
        l = [Path(c) for c in self.carpetas if llano(Path(c).name) == b]
        if not l:
            for c in self.carpetas:
                for base, dirs, _ in os.walk(c):
                    l += [Path(base) / d for d in dirs if llano(d) == b]
        if len(l) != 1:
            raise Error("No encuentro la carpeta «" + nombre + "»." if not l else "Hay varias carpetas llamadas «" + nombre + "». Cambia el nombre de una para distinguirlas.")
        return self._dentro(l[0])

    def carpeta_de(self, nombre):
        """Una carpeta para vigilar: de las permitidas, o las de siempre de Windows. Solo se miran los nombres de lo que hay."""
        for v, d in (("descargas", "Downloads"), ("escritorio", "Desktop"), ("documentos", "Documents")):
            if llano(nombre) == v and conocida(d).is_dir():
                return conocida(d)
        return Path(self._carpeta(nombre))

    def preparar(self, que, n=0, valor=""):
        """Comprueba el cambio y devuelve la frase para confirmarlo. No toca nada."""
        o, d, frase = self._plan(que, n, valor)
        return {"frase": frase}

    def _plan(self, que, n, valor):
        if que == "crear":
            if not self.carpetas:
                raise Error("Todavía no me has dado ninguna carpeta. Añádela en Ajustes.")
            d = self._destino(Path(self.carpetas[0]) / nombre_valido(valor))
            return None, d, "Creo la carpeta «%s» dentro de «%s»." % (d.name, d.parent.name)
        o = self._visto(n)
        if str(o) in [str(Path(c).resolve()) for c in self.carpetas]:
            raise Error("Esa es una de las carpetas principales y no la muevo.")
        if que == "renombrar":
            nuevo = nombre_valido(valor)
            if o.is_file() and Path(nuevo).suffix.lower() != o.suffix.lower():
                nuevo += o.suffix                      # nunca se cambia el tipo de archivo
            return o, self._destino(o.with_name(nuevo)), "Cambio el nombre de «%s» a «%s»." % (o.name, nuevo)
        if que in ("mover", "copiar"):
            c = self._carpeta(valor)
            if o.is_dir() and (que == "copiar" or c.is_relative_to(o)):
                raise Error("Eso no lo puedo hacer con una carpeta.")
            return o, self._destino(c / o.name), "%s «%s» a la carpeta «%s»." % ("Muevo" if que == "mover" else "Copio", o.name, c.name)
        raise Error("No sé hacer eso con archivos.")

    def hacer(self, que, n=0, valor=""):
        o, d, frase = self._plan(que, n, valor)
        try:
            if que == "crear":
                d.mkdir()
            elif que == "copiar":
                shutil.copy2(o, d)
            else:
                shutil.move(str(o), str(d))
        except OSError:
            raise Error("Windows no me ha dejado. Mira si el archivo está abierto.")
        if que in ("mover", "renombrar"):
            self.hechos.append((str(o), str(d)))
            self.vistos[n - 1] = str(d)
        return {"hecho": True, "deshacer": que in ("mover", "renombrar")}

    def deshacer(self):
        if not self.hechos:
            raise Error("No hay ningún cambio de sitio ni de nombre que deshacer.")
        antes, ahora = self.hechos[-1]
        if not Path(ahora).exists() or Path(antes).exists():
            raise Error("Ya no puedo deshacerlo, porque algo ha cambiado desde entonces.")
        self._dentro(antes), self._dentro(ahora)
        shutil.move(ahora, antes)
        self.hechos.pop()
        self.vistos = [antes if v == ahora else v for v in self.vistos]
        return {"nombre": Path(antes).name}

    def guardar_excel(self, titulo, texto, en=""):
        """Las tablas del documento, cada una en su hoja."""
        tablas = tablas_md(texto)
        if not tablas:
            raise Error("En este documento no hay ninguna tabla. Pídeme que lo ponga en una tabla.")
        return self.guardar(titulo, tablas, en, ".xlsx")

    def guardar(self, titulo, texto, en="", ext=".docx"):
        """Guarda el documento en Word: en la primera carpeta permitida, o en la que diga la persona (Escritorio, Documentos, Descargas o una suya)."""
        donde = self.carpeta_de(en) if en else None
        if not donde and not self.carpetas:
            raise Error("Todavía no me has dado ninguna carpeta. Añádela en Ajustes.")
        base = nombre_valido(titulo or "Documento de Orión")
        for k in range(1, 100):
            d = (donde or Path(self.carpetas[0])) / (base + ("" if k == 1 else " (%d)" % k) + ext)
            if not d.exists():
                break
        if not donde:
            self._dentro(d)
        (escribir_xlsx if ext == ".xlsx" else escribir_docx)(texto, d)
        if not donde:
            self._enseñar([d.resolve()])
        return {"nombre": d.name, "donde": llano(en) if donde else d.parent.name}


# ---------------------------------------------------------------- lectura y escritura
def _xml(z, nombre):
    i = z.getinfo(nombre)
    if i.file_size > 100_000_000:
        raise ValueError("demasiado grande")
    b = z.read(i)
    if b"<!DOCTYPE" in b[:2000]:
        raise ValueError("xml no admitido")
    return ElementTree.fromstring(b)


def leer_docx(r):
    with zipfile.ZipFile(r) as z:
        cuerpo = _xml(z, "word/document.xml").find(W + "body")
    parrafo = lambda p: "".join({"t": e.text or "", "tab": "\t", "br": "\n"}.get(e.tag.replace(W, ""), "") for e in p.iter())
    out = []
    for e in cuerpo:
        if e.tag == W + "tbl":
            for f in e.iter(W + "tr"):
                out.append("| " + " | ".join(" ".join(parrafo(p) for p in c.iter(W + "p")).strip() for c in f.findall(W + "tc")) + " |")
        else:
            out += [parrafo(p) for p in ([e] if e.tag == W + "p" else e.iter(W + "p"))]
    return "\n".join(out)


def leer_xlsx(r, tope=MAX_TEXTO):
    import openpyxl
    libro = openpyxl.load_workbook(r, read_only=True, data_only=True)
    out, total = [], 0
    for hoja in libro.worksheets:
        out.append("HOJA " + hoja.title)
        for fila in hoja.iter_rows(values_only=True):
            if any(c is not None for c in fila):
                out.append("| " + " | ".join("" if c is None else str(c) for c in fila) + " |")
                total += len(out[-1])
                if total > tope:
                    break
    libro.close()
    return "\n".join(out)


def leer_pdf(r):
    from pypdf import PdfReader
    out, total = [], 0
    for p in PdfReader(str(r)).pages:
        out.append(p.extract_text() or "")
        total += len(out[-1])
        if total > MAX_TEXTO:
            break
    return "\n\n".join(out)


def leer_txt(r):
    b = Path(r).read_bytes()
    try:
        return b.decode("utf-8-sig")
    except UnicodeDecodeError:
        return b.decode("cp1252", "replace")


def leer_eml(r):
    """Un correo guardado: quién, para quién, cuándo, asunto y texto. De los adjuntos, solo el nombre."""
    import email
    import email.policy
    import html
    with open(r, "rb") as f:
        m = email.message_from_binary_file(f, policy=email.policy.default)
    c = m.get_body(("plain", "html"))
    t = c.get_content() if c else ""
    if c and c.get_content_type() == "text/html":
        t = re.sub(r"(?is)<(script|style|head)\b.*?</\1\s*>", " ", t)
        t = html.unescape(re.sub(r"<[^>]+>", "", re.sub(r"(?i)<(br|/p|/div|/tr|/li)\b[^>]*>", "\n", t)))
    a = [x.get_filename() or "sin nombre" for x in m.iter_attachments()]
    return "\n".join(["%s: %s" % (k, m[h]) for k, h in (("De", "from"), ("Para", "to"), ("Copia", "cc"), ("Fecha", "date"), ("Asunto", "subject")) if m[h]] + (["Adjuntos: " + ", ".join(a)] if a else []) + ["", t.strip()])


def leer_pptx(r, por_hoja=False):
    """Una presentación en su orden, con las tablas y las notas del que habla."""
    A, R = "{http://schemas.openxmlformats.org/drawingml/2006/main}", "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"

    def texto(raiz):
        out, dentro = [], set()
        for e in raiz.iter():
            if e.tag == A + "tr":
                out.append("| " + " | ".join(" ".join("".join(t.text or "" for t in p.iter(A + "t")) for p in c.iter(A + "p")).strip() for c in e.findall(A + "tc")) + " |")
                dentro.update(e.iter(A + "p"))
            elif e.tag == A + "p" and e not in dentro:
                out.append("".join(t.text or "" for t in e.iter(A + "t")).strip())
        return "\n".join(x for x in out if x)
    with zipfile.ZipFile(r) as z:
        hay = set(z.namelist())
        rels = lambda n: {x.get("Id"): (x.get("Type", ""), x.get("Target", "")) for x in _xml(z, n)} if n in hay else {}
        de = rels("ppt/_rels/presentation.xml.rels")
        l = ["ppt/" + de[x.get(R)][1].replace("/ppt/", "") for x in _xml(z, "ppt/presentation.xml").iter() if x.tag.endswith("}sldId") and x.get(R) in de]
        out = []
        for i, n in enumerate(x for x in l if x in hay):
            t = texto(_xml(z, n))
            nota = next((v for k, v in rels(n.replace("slides/", "slides/_rels/") + ".rels").values() if k.endswith("/notesSlide")), "")
            nota = "ppt/" + nota.replace("../", "").replace("/ppt/", "")
            if nota in hay:
                x = [y for y in texto(_xml(z, nota)).split("\n") if not y.isdigit()]
                t += "\nNotas: " + " ".join(x) if x else ""
            out.append(("diap. %d" % (i + 1), t.strip()))
    return out if por_hoja else "\n\n".join(d + "\n" + t for d, t in out)


def leer_msg(r):
    """Un correo guardado desde Outlook, igual que un .eml."""
    import datetime
    import html
    import struct
    import olefile
    with olefile.OleFileIO(str(r)) as o:
        hay = {"/".join(x).lower(): x for x in o.listdir()}

        def lee(codigo, donde=""):
            for tipo in ("001f", "001e", "0102"):
                k = hay.get(donde + "__substg1.0_" + codigo + tipo)
                if k:
                    b = o.openstream(k).read()
                    return b.decode("utf-16-le", "replace").strip("\0") if tipo == "001f" else b if tipo == "0102" else b.decode("cp1252", "replace").strip("\0")
            return ""
        t, h = lee("1000"), lee("1013")
        if not t and h:
            m = re.search(rb"charset=[\"']?([\w-]+)", h[:3000]) if isinstance(h, bytes) else None
            try:
                h = h.decode(m[1].decode() if m else "utf-8", "replace") if isinstance(h, bytes) else h
            except LookupError:
                h = h.decode("cp1252", "replace")
            h = re.sub(r"(?is)<(script|style|head)\b.*?</\1\s*>|<!--.*?-->", " ", h)
            t = html.unescape(re.sub(r"<[^>]+>", "", re.sub(r"(?i)<(br|/p|/div|/tr|/li)\b[^>]*>", "\n", h)))
        fecha, k = "", hay.get("__properties_version1.0")
        b = o.openstream(k).read()[32:] if k else b""
        for i in range(0, len(b) - 15, 16):
            if struct.unpack("<I", b[i:i + 4])[0] in (0x00390040, 0x0E060040):
                v = struct.unpack("<Q", b[i + 8:i + 16])[0]
                if v:
                    fecha = (datetime.datetime(1601, 1, 1, tzinfo=datetime.timezone.utc) + datetime.timedelta(microseconds=v // 10)).astimezone().strftime("%d/%m/%Y %H:%M")
        quien, correo = lee("0c1a"), lee("5d01") or lee("0c1f")
        de = quien + (" <%s>" % correo if "@" in correo and correo != quien else "")
        para, copia, asunto = lee("0e04"), lee("0e03"), lee("0037")
        adj = [lee("3707", d) or lee("3704", d) or lee("3001", d) or "sin nombre" for d in sorted({x.rsplit("/", 1)[0] + "/" for x in hay if x.startswith("__attach") and x.count("/") == 1})]
    return "\n".join(["%s: %s" % x for x in (("De", de), ("Para", para), ("Copia", copia), ("Fecha", fecha), ("Asunto", asunto)) if x[1]] + (["Adjuntos: " + ", ".join(adj)] if adj else []) + ["", re.sub(r"\n{3,}", "\n\n", t.replace("\r", "")).strip()])


LECTORES = {".docx": leer_docx, ".xlsx": leer_xlsx, ".pptx": leer_pptx, ".pdf": leer_pdf, ".eml": leer_eml, ".msg": leer_msg}


def leer(r):
    return LECTORES.get(Path(r).suffix.lower(), leer_txt)(r)


def tablas_md(texto):
    """Las tablas de un Markdown → [[fila, …], …], con cada fila como lista de textos."""
    out, va = [], []
    for l in texto.split("\n") + [""]:
        l = l.strip()
        if l.startswith("|"):
            if not re.fullmatch(r"[|\s:-]+", l):
                va.append([c.strip().replace("**", "") for c in l.strip("|").split("|")])
        elif va:
            out.append(va)
            va = []
    return out


def escribir_xlsx(tablas, destino):
    import openpyxl
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter
    b = openpyxl.Workbook()
    b.remove(b.active)
    for n, t in enumerate(tablas, 1):
        h = b.create_sheet("Hoja %d" % n)
        for i, f in enumerate(t, 1):
            for j, c in enumerate(f, 1):
                x = h.cell(i, j)
                # los números, como números, para poder sumarlos; lo demás, siempre como texto: nada que empiece por = se ejecuta
                m = re.fullmatch(r"-?(?:\d{1,3}(?:\.\d{3})+|\d+)(,\d+)?", c)
                if i > 1 and m and not re.match(r"-?0\d", c) and len(c) < 15:
                    x.value = float(c.replace(".", "").replace(",", ".")) if m[1] else int(c.replace(".", ""))
                else:
                    x.value = c
                    x.data_type = "s"
                x.alignment = Alignment(wrap_text=True, vertical="top")
                if i == 1:
                    x.font, x.fill = Font(bold=True), PatternFill("solid", fgColor="E8E3DC")
        for j in range(1, max(map(len, t)) + 1):
            h.column_dimensions[get_column_letter(j)].width = min(60, max(10, 2 + max((len(f[j - 1]) for f in t if len(f) >= j), default=8)))
        h.freeze_panes = "A2"
    b.save(destino)


def escribir_docx(texto, destino):
    from docx import Document
    d = Document()

    def con_negrita(p, s):
        for i, t in enumerate(re.split(r"\*\*(.+?)\*\*", s)):
            if t:
                p.add_run(t).bold = bool(i % 2)
    lineas, i = texto.split("\n"), 0
    while i < len(lineas):
        s = lineas[i].strip()
        i += 1
        if not s or re.fullmatch(r"-{3,}|\*{3,}", s):
            continue
        if m := re.match(r"(#{1,6})\s+(.*)", s):
            d.add_heading(m[2].replace("**", ""), min(len(m[1]), 3))
        elif s.startswith("|"):
            filas = [s]
            while i < len(lineas) and lineas[i].strip().startswith("|"):
                filas.append(lineas[i].strip())
                i += 1
            filas = [[c.strip() for c in f.strip("|").split("|")] for f in filas if not re.fullmatch(r"[|\s:-]+", f)]
            if filas:
                t = d.add_table(rows=len(filas), cols=max(map(len, filas)))
                t.style = "Table Grid"
                for a, f in enumerate(filas):
                    for b, c in enumerate(f):
                        con_negrita(t.cell(a, b).paragraphs[0], "**%s**" % c if a == 0 and c and "**" not in c else c)
        elif m := re.match(r"[-*•]\s+(.*)", s):
            con_negrita(d.add_paragraph(style="List Bullet"), m[1])
        elif m := re.match(r"(\d+[.)])\s+(.*)", s):
            con_negrita(d.add_paragraph(), m[1] + " " + m[2])
        else:
            con_negrita(d.add_paragraph(), s)
    d.save(destino)


def elegir(que):
    """Ventana de Windows para elegir carpeta o programa. Devuelve la ruta o ''."""
    import tkinter
    from tkinter import filedialog
    v = tkinter.Tk()
    v.withdraw()
    v.attributes("-topmost", True)
    try:
        if que == "copia":
            return filedialog.askdirectory(parent=v, title="Dónde guardo las copias de seguridad: otro disco o un USB", mustexist=True) or ""
        if que == "carpeta":
            return filedialog.askdirectory(parent=v, title="Carpeta que podrá usar Orión", mustexist=True) or ""
        if que == "version":
            return filedialog.askopenfilename(parent=v, title="El .zip de la versión nueva de Orión", initialdir=str(conocida("Downloads")), filetypes=[("Orión comprimido", "*.zip")]) or ""
        menu = Path(os.environ.get("ProgramData", "C:\\")) / r"Microsoft\Windows\Start Menu\Programs"
        return filedialog.askopenfilename(parent=v, title="Programa que podrá abrir Orión", initialdir=str(menu) if menu.is_dir() else None,
                                          filetypes=[("Programas", "*.exe *.lnk")]) or ""
    finally:
        v.destroy()
