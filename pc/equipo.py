"""Archivos y programas del PC para Orión.

Reglas, que se cumplen aquí y no dependen de lo que diga la IA:
  · Solo se tocan archivos dentro de las carpetas que ha elegido la persona, y solo se abren los programas de su lista.
  · Nunca se borra ni se pisa un archivo. Mover, copiar y cambiar el nombre se puede deshacer.
  · La página maneja números de resultado, no rutas: no puede pedir un archivo que no haya salido en una búsqueda."""
import json
import os
import re
import shutil
import sys
import threading
import unicodedata
import zipfile
from pathlib import Path
from xml.etree import ElementTree

ABRIBLES = {".txt", ".md", ".csv", ".docx", ".doc", ".odt", ".rtf", ".xlsx", ".xls", ".ods", ".pptx", ".ppt", ".pdf",
            ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".webp", ".mp3", ".wav", ".mp4"}      # nada que se ejecute
LEIBLES = {".txt", ".md", ".csv", ".docx", ".xlsx", ".pdf"}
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
        self.vistos, self.hechos = [], []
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
            t = {".docx": leer_docx, ".xlsx": leer_xlsx, ".pdf": leer_pdf}.get(ext, leer_txt)(r)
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

    def guardar(self, titulo, texto, en=""):
        """Guarda el documento en Word: en la primera carpeta permitida, o en la que diga la persona (Escritorio, Documentos, Descargas o una suya)."""
        donde = self.carpeta_de(en) if en else None
        if not donde and not self.carpetas:
            raise Error("Todavía no me has dado ninguna carpeta. Añádela en Ajustes.")
        base = nombre_valido(titulo or "Documento de Orión")
        for k in range(1, 100):
            d = (donde or Path(self.carpetas[0])) / (base + ("" if k == 1 else " (%d)" % k) + ".docx")
            if not d.exists():
                break
        if not donde:
            self._dentro(d)
        escribir_docx(texto, d)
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
        if que == "carpeta":
            return filedialog.askdirectory(parent=v, title="Carpeta que podrá usar Orión", mustexist=True) or ""
        if que == "version":
            return filedialog.askopenfilename(parent=v, title="El .zip de la versión nueva de Orión", initialdir=str(conocida("Downloads")), filetypes=[("Orión comprimido", "*.zip")]) or ""
        menu = Path(os.environ.get("ProgramData", "C:\\")) / r"Microsoft\Windows\Start Menu\Programs"
        return filedialog.askopenfilename(parent=v, title="Programa que podrá abrir Orión", initialdir=str(menu) if menu.is_dir() else None,
                                          filetypes=[("Programas", "*.exe *.lnk")]) or ""
    finally:
        v.destroy()
