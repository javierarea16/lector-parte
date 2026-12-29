"""Copia de seguridad de la memoria y de los datos de Orión en otro disco, una vez al día y sola.

Es un zip normal: se abre en cualquier PC. No lleva las claves ni las cuentas, que se vuelven a poner, ni los modelos de IA, que se descargan."""
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import sqlite3
import tempfile
import threading
import time
import zipfile
from pathlib import Path

import discos
from equipo import Error

CARPETA, PARTES = "Copias de Orión", ("Memoria", "Datos")
FUERA = {"version_anterior", "nueva", "copia.json", "recuperar.json", "wiki.json"}
YA_APRETADO = {".pdf", ".docx", ".xlsx", ".pptx", ".jpg", ".jpeg", ".png", ".zip", ".mp3", ".mp4"}
DIARIAS, SEMANALES = 7, 5


def _archivos(raiz):
    for parte in PARTES:
        for d, dirs, fs in os.walk(raiz / parte):
            dirs[:] = [x for x in dirs if not (Path(d) == raiz / "Datos" and x in FUERA) and not (Path(d) / x).is_symlink()]
            for f in fs:
                p = Path(d) / f
                if f not in FUERA and not f.endswith((".tmp", ".subiendo", "-wal", "-shm", "-journal")) and not p.is_symlink():
                    yield p


class Copia:
    def __init__(self, raiz):
        self.raiz, self.f, self.trabajo, self.fallo = Path(raiz), Path(raiz) / "Datos" / "copia.json", threading.Lock(), ""
        self.d = {"sitio": "", "auto": True, "huella": "", "cuando": 0}
        try:
            self.d.update(json.loads(self.f.read_text("utf-8")))
        except (OSError, ValueError):
            pass

    def _salva(self):
        self.f.parent.mkdir(parents=True, exist_ok=True)
        self.f.write_text(json.dumps(self.d, ensure_ascii=False), "utf-8")

    def sitio(self):
        """El elegido o, si no, el disco más vacío que no sea el del programa. None si solo hay uno."""
        if self.d["sitio"]:
            return Path(self.d["sitio"])
        aqui = discos.de(self.raiz)
        r = next((r for r, l in discos.fijos() if r != aqui and l > 5e9), None)
        return r / CARPETA if r else None

    def poner(self, carpeta):
        p = Path(carpeta)
        if p.resolve().is_relative_to(self.raiz.resolve()):
            raise Error("Ahí está el propio programa. Elige una carpeta de otro disco o un USB.")
        p = p if p.name == CARPETA else p / CARPETA
        if not discos.escribible(p):
            raise Error("En esa carpeta no me deja escribir.")
        self.d.update(sitio=str(p), huella="")
        self._salva()
        return self.estado()

    def auto(self, si):
        self.d["auto"] = bool(si)
        self._salva()
        return self.estado()

    def lista(self):
        s = self.sitio()
        try:
            return sorted((x for x in s.glob("Orión *.zip")), key=lambda x: (x.name[:25], "antes" in x.name), reverse=True) if s else []
        except OSError:
            return []

    def estado(self):
        s, l = self.sitio(), self.lista()
        return {"sitio": str(s or ""), "auto": self.d["auto"], "copias": [{"nombre": x.name, "mb": round(x.stat().st_size / 1e6, 1)} for x in l], "cuando": self.d["cuando"], "haciendo": self.trabajo.locked(), "fallo": self.fallo, "pendiente": (self.raiz / "Datos" / "recuperar.json").is_file()}

    def hacer(self, marca="", si_cambia=False):
        """Un zip nuevo. Se escribe con otro nombre y se comprueba antes de darlo por bueno."""
        s = self.sitio()
        if not s:
            raise Error("Este PC solo tiene un disco. Elige una carpeta, por ejemplo en un USB.")
        with self.trabajo:
            fs = [(p, p.stat()) for p in _archivos(self.raiz)]
            h = hashlib.sha256(repr(sorted((str(p.relative_to(self.raiz)), x.st_size, int(x.st_mtime)) for p, x in fs)).encode()).hexdigest()
            if si_cambia and h == self.d["huella"] and self.lista():
                self.d["cuando"] = time.time()
                self._salva()
                return self.estado()
            if not discos.escribible(s):
                raise Error("No encuentro el disco de las copias. Mira si está conectado.")
            pesa = sum(x.st_size for _, x in fs)
            if shutil.disk_usage(s).free < pesa + 1e9:
                self._limpia(2)
                if shutil.disk_usage(s).free < pesa + 1e9:
                    raise Error("No queda sitio en el disco de las copias.")
            d = s / ("Orión %s%s.zip" % (dt.datetime.now().strftime("%Y-%m-%d %H.%M.%S"), " " + marca if marca else ""))
            t = d.with_suffix(".haciendo")
            try:
                with zipfile.ZipFile(t, "w", zipfile.ZIP_DEFLATED) as z, tempfile.TemporaryDirectory(prefix="orion") as tmp:
                    for p, _ in fs:
                        n = p.relative_to(self.raiz).as_posix()
                        try:
                            if p.suffix == ".db":            # se está usando: se copia con su propio sistema
                                q = Path(tmp) / "x.db"
                                q.unlink(missing_ok=True)
                                a, b = sqlite3.connect(p), sqlite3.connect(q)
                                try:
                                    a.backup(b)
                                finally:
                                    a.close()
                                    b.close()
                                z.write(q, n)
                            else:
                                z.write(p, n, zipfile.ZIP_STORED if p.suffix.lower() in YA_APRETADO else None)
                        except FileNotFoundError:            # se ha borrado mientras tanto
                            pass
                with zipfile.ZipFile(t) as z:
                    if z.testzip():
                        raise Error("La copia ha salido mal. Lo intento más tarde.")
                os.replace(t, d)
            except OSError:
                raise Error("No he podido escribir la copia.") from None
            finally:
                t.unlink(missing_ok=True)
            self.d.update(huella=h, cuando=time.time())
            self._salva()
            self._limpia()
        return {**self.estado(), "nombre": d.name}

    def _limpia(self, diarias=DIARIAS):
        """Quedan las últimas y una por semana. Solo toca los zip que hace Orión."""
        quedan, semanas = 0, set()
        for x in self.lista():
            m = re.match(r"Orión (\d{4})-(\d\d)-(\d\d) \d\d\.\d\d\.\d\d( .+)?\.zip$", x.name)
            if not m:
                continue
            sem = dt.date(int(m[1]), int(m[2]), int(m[3])).isocalendar()[:2]
            if quedan < diarias or (sem not in semanas and len(semanas) < SEMANALES):
                quedan += 1
                semanas.add(sem)
                continue
            try:
                x.unlink()
            except OSError:
                pass

    def recuperar(self, nombre):
        """Antes guarda lo de ahora. Se cambia al volver a abrir Orión, cuando nada lo está usando."""
        x = next((x for x in self.lista() if x.name == nombre), None)
        if not x:
            raise Error("Esa copia ya no está.")
        with zipfile.ZipFile(x) as z:
            if z.testzip():
                raise Error("Esa copia está dañada. Prueba con otra.")
        self.hacer("antes de recuperar")
        if not x.is_file():
            raise Error("Esa copia ya no está.")
        (self.raiz / "Datos" / "recuperar.json").write_text(json.dumps({"zip": str(x)}), "utf-8")
        return self.estado()

    def velar(self):
        def f():
            time.sleep(120)
            while True:
                try:
                    if self.d["auto"] and self.sitio() and time.time() - self.d["cuando"] > 20 * 3600:
                        self.hacer(si_cambia=True)
                    self.fallo = ""
                except Exception as e:
                    self.fallo = str(e) if isinstance(e, Error) else "No he podido hacer la copia."
                time.sleep(1800)
        threading.Thread(target=f, daemon=True).start()


def pendiente(raiz):
    """Al abrir, antes de leer nada: pone la copia que se eligió. Si algo falla, todo queda como estaba. → '' o lo que ha pasado."""
    raiz = Path(raiz)
    f = raiz / "Datos" / "recuperar.json"
    if not f.is_file():
        return ""
    nuevo, viejo = raiz / ".recuperada", raiz / ".anterior"
    movidas = []
    try:
        z = Path(json.loads(f.read_text("utf-8"))["zip"])
        f.unlink()
        for x in (nuevo, viejo):
            shutil.rmtree(x, ignore_errors=True)
            x.mkdir()
        with zipfile.ZipFile(z) as a:
            a.extractall(nuevo, [n for n in a.namelist() if n.split("/")[0] in PARTES and ".." not in n.split("/")])
        for n in ("copia.json", "wiki.json"):                # esto es de este PC, no de la copia
            if (raiz / "Datos" / n).is_file():
                (nuevo / "Datos").mkdir(exist_ok=True)
                shutil.copyfile(raiz / "Datos" / n, nuevo / "Datos" / n)
        for p in PARTES:
            if (raiz / p).exists():
                os.rename(raiz / p, viejo / p)
                movidas.append(p)
            if (nuevo / p).exists():
                os.rename(nuevo / p, raiz / p)
        shutil.rmtree(viejo, ignore_errors=True)
        return ""
    except Exception as e:
        for p in movidas:
            shutil.rmtree(raiz / p, ignore_errors=True)
            os.rename(viejo / p, raiz / p)
        return "No he podido recuperar esa copia (%s). Todo sigue como estaba." % type(e).__name__
    finally:
        shutil.rmtree(nuevo, ignore_errors=True)
