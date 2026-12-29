"""El BOE y el BOD dentro de Orión.

  · BOE: cada día se baja el sumario de su servicio de datos abiertos y se guarda aquí. Buscar funciona sin internet.
  · BOD: el completo pide Cl@ve y es de uso oficial, así que no se descarga solo. La persona lo baja como siempre; Orión lo reconoce en
    Descargas, lo copia en la carpeta privada «BOD» de la memoria y busca dentro. No sale de este PC.
  · «Avísame si en el BOE sale…»: las palabras que sigue la persona se miran en los dos."""
import datetime as dt
import json
import os
import re
import shutil
import sqlite3
import threading
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

import avisos
import memoria
from equipo import Error, llano, nombre_valido

SUMARIO = "https://www.boe.es/datosabiertos/api/boe/sumario/%s"
BOD_WEB = "https://sede.defensa.gob.es/acceda/bod"
BOD_LIBRE = "https://publicaciones.defensa.gob.es/bod-acceso-libre.html"
CODIGOS = [("002_Codigo_de_leyes_administrativas_de_la_Defensa", "Leyes administrativas de la Defensa"), ("390_Ambitos_de_la_Seguridad_Nacional_Defensa_Nacional", "Defensa Nacional"),
           ("427_Codigo_de_la_Jurisdiccion_Militar", "Jurisdicción Militar"), ("011_Codigo_de_MUFACE_ISFAS_y_MUGEJU", "MUFACE, ISFAS y MUGEJU")]
PRIMEROS, MAXIMO = 15, 60                                    # días que se traen la primera vez y como mucho
ES_BOD = re.compile(r"boletin oficial (del ministerio )?de defensa")
VACIAS = memoria.VACIAS | set("boe bod boletin oficial estado defensa ministerio hoy ayer sale salido aparece hay algo nuevo ultimo ultimos ultimas dias publicado publicada publicaron".split()) - {"defensa"}


def _lista(x):
    return x if isinstance(x, list) else [] if x is None else [x]


def _dir(x):
    return x.get("texto", "") if isinstance(x, dict) else x or ""


def _pide(url, json_=True, plazo=30):
    """→ bytes, o None si ese día no hay boletín. Solo se usa con direcciones del BOE."""
    if not url.startswith("https://www.boe.es/"):
        raise Error("Esa dirección no es del BOE.")
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"Accept": "application/json" if json_ else "*/*", "User-Agent": "Mozilla/5.0"}), timeout=plazo) as r:
            return r.read(80_000_000)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise Error("El BOE ha contestado con un error (%d)." % e.code) from None
    except (OSError, ValueError):
        raise Error("No consigo conectar con el BOE.") from None


def desmonta(b):
    """El sumario de un día → [{id, seccion, depto, epigrafe, titulo, web, xml, pdf}]. El BOE pone un objeto suelto donde solo hay uno: vale todo."""
    try:
        s = json.loads(b)["data"]["sumario"]
    except (ValueError, KeyError, TypeError):
        raise Error("El BOE ha contestado algo que no entiendo.") from None
    out = []

    def baja(n, sec, dep, epi):
        for i in _lista(n.get("item")):
            if isinstance(i, dict) and i.get("identificador"):
                out.append({"id": i["identificador"], "seccion": sec, "depto": dep, "epigrafe": epi, "titulo": re.sub(r"\s+", " ", i.get("titulo") or "").strip(), "web": _dir(i.get("url_html")), "xml": _dir(i.get("url_xml")), "pdf": _dir(i.get("url_pdf"))})
        for e in _lista(n.get("epigrafe")):
            baja(e, sec, dep, e.get("nombre") or epi)
        for t in _lista(n.get("texto")):                     # algunas secciones meten un nivel más
            if isinstance(t, dict):
                baja(t, sec, dep, epi)
    for d in _lista(s.get("diario")):
        for sec in _lista(d.get("seccion")):
            baja(sec, sec.get("nombre", ""), "", "")
            for dep in _lista(sec.get("departamento")):
                baja(dep, sec.get("nombre", ""), dep.get("nombre", ""), "")
    return out


def dicho(d):
    return "%d de %s" % (d.day, avisos.MESES[d.month - 1])


def _palabras(t):
    l = llano(t).split()
    return [p for p in l if p not in VACIAS and (len(p) > 2 or p.isdigit())] or [p for p in l if len(p) > 2]


def _sale(frase, texto):
    """Si están todas las palabras, seguidas o casi: «escala de tropa» no salta porque una página diga «escala» y otra cosa «tropa»."""
    ps = [re.escape(p) for p in _palabras(frase)]
    return bool(ps) and re.search(r"\b" + r"\w*(?: \w+){0,3} ".join(ps), texto) is not None


class Boletines:
    def __init__(self, base, mem, av, descargas=None, pide=_pide):
        self.base, self.mem, self.av, self.descargas, self.pide = Path(base), mem, av, descargas or (lambda: None), pide
        self.cerrojo, self.bajando, self.db, self.fallo, self.intento = threading.RLock(), threading.Lock(), None, "", 0
        self.pausa = 1.5
        self.normas = {"bajando": False, "van": 0, "fallo": ""}
        self.d = {"sigo": [], "visto": {}, "auto": True}
        try:
            self.d.update(json.loads((self.base / "boletines.json").read_text("utf-8")))
        except (OSError, ValueError):
            pass

    def _salva(self):
        self.base.mkdir(parents=True, exist_ok=True)
        t = self.base / "boletines.tmp"
        t.write_text(json.dumps(self.d, ensure_ascii=False, indent=1), "utf-8")
        os.replace(t, self.base / "boletines.json")

    def _abre(self):
        if self.db is None:
            self.base.mkdir(parents=True, exist_ok=True)
            self.db = sqlite3.connect(self.base / "boe.db", check_same_thread=False, isolation_level=None)
            self.db.executescript("""CREATE TABLE IF NOT EXISTS dias(dia TEXT PRIMARY KEY, n INTEGER);
                CREATE TABLE IF NOT EXISTS cosas(id TEXT PRIMARY KEY, dia TEXT, seccion TEXT, depto TEXT, epigrafe TEXT, titulo TEXT, web TEXT, xml TEXT, pdf TEXT);
                CREATE VIRTUAL TABLE IF NOT EXISTS busca USING fts5(titulo, depto, epigrafe, id UNINDEXED, tokenize="unicode61 remove_diacritics 2");""")
        return self.db

    def cerrar(self):
        with self.cerrojo:
            if self.db is not None:
                self.db.close()
                self.db = None

    # ------------------------------------------------------------ BOE
    def ultimo(self):
        with self.cerrojo:
            x = self._abre().execute("SELECT max(dia) FROM dias WHERE n>0").fetchone()[0]
        return dt.date.fromisoformat(x) if x else None

    def al_dia(self, hoy=None):
        """Trae los días que falten. Cada día se guarda entero o no se guarda, así que se puede cortar en cualquier momento."""
        if not self.bajando.acquire(blocking=False):
            return self.estado()
        try:
            hoy = hoy or dt.date.today()
            with self.cerrojo:
                hay = {x for x, in self._abre().execute("SELECT dia FROM dias")}
            ultimo = max(hay, default="")
            atras = max(PRIMEROS, min(MAXIMO, (hoy - dt.date.fromisoformat(ultimo)).days)) if ultimo else PRIMEROS
            nuevas, falla, pedidos = [], None, 0
            for k in range(atras + 1):                                       # primero el de hoy: si el BOE corta a media lista, lo importante ya está
                dia = hoy - dt.timedelta(days=k)
                if dia.isoformat() in hay or dia.weekday() == 6:             # los domingos no hay
                    continue
                if pedidos:
                    time.sleep(self.pausa)
                pedidos += 1
                try:
                    b = self.pide(SUMARIO % dia.strftime("%Y%m%d"))
                    l = desmonta(b) if b else []
                except Error as e:                                           # lo que falte, en la próxima ronda
                    falla = e
                    break
                if not l and (hoy - dia).days < 2:                           # puede que aún no haya salido
                    continue
                with self.cerrojo:
                    db = self._abre()
                    db.execute("BEGIN")
                    try:
                        for x in l:
                            if db.execute("INSERT OR IGNORE INTO cosas VALUES(?,?,?,?,?,?,?,?,?)", (x["id"], dia.isoformat(), x["seccion"], x["depto"], x["epigrafe"], x["titulo"], x["web"], x["xml"], x["pdf"])).rowcount:
                                db.execute("INSERT INTO busca VALUES(?,?,?,?)", (x["titulo"], x["depto"], x["epigrafe"], x["id"]))
                        db.execute("REPLACE INTO dias VALUES(?,?)", (dia.isoformat(), len(l)))
                        db.execute("COMMIT")
                    except BaseException:
                        db.execute("ROLLBACK")
                        raise
                if ultimo and dia.isoformat() > ultimo:                      # de lo viejo no se avisa
                    nuevas += l
            self._avisa(nuevas)
            self.fallo = str(falla or "")
            if falla:
                raise falla
        except Error as e:
            self.fallo = str(e)
            raise
        finally:
            self.bajando.release()
        return self.estado()

    def _avisa(self, l):
        for s in self.d["sigo"]:
            x = [i for i in l if _sale(s, llano(" ".join((i["depto"], i["epigrafe"], i["titulo"]))))]
            if x:
                self._salta("En el BOE ha salido %s de «%s»: %s" % ("algo" if len(x) == 1 else "%d cosas" % len(x), s, x[0]["titulo"][:220]), x[0]["web"])

    def _salta(self, texto, web=""):
        with self.av.cerrojo:
            self.av.saltan.append({"texto": texto, "accion": "", "tarde": "", "web": web})

    @staticmethod
    def _fila(x):
        d = dt.date.fromisoformat(x[1])
        return {"id": x[0], "dia": x[1], "dicho": dicho(d), "seccion": x[2], "depto": x[3], "epigrafe": x[4], "titulo": x[5], "web": x[6], "pdf": x[8]}

    def del_dia(self, dia=None, depto="defensa"):
        """Lo de un día (o del último que haya), con lo de Defensa delante."""
        dia = dia or self.ultimo()
        if not dia:
            raise Error("Todavía no tengo ningún BOE guardado. Necesito internet la primera vez.")
        with self.cerrojo:
            l = [self._fila(x) for x in self._abre().execute("SELECT * FROM cosas WHERE dia=? ORDER BY rowid", (dia.isoformat(),))]
        suyo = [x for x in l if depto in llano(x["depto"])]
        return dia, suyo, l

    def dia_de(self, frase):
        l, hoy = llano(frase), dt.date.today()
        if "anteayer" in l:
            return hoy - dt.timedelta(days=2)
        if "ayer" in l:
            return hoy - dt.timedelta(days=1)
        if m := re.search(r"\b(" + "|".join(avisos.DIAS) + r")\b", l):
            return hoy - dt.timedelta(days=(hoy.weekday() - avisos.DIAS.index(m[1])) % 7)
        if m := re.search(r"\b(\d{1,2}) de (" + "|".join(avisos.MESES) + r")(?: (?:de|del) (\d{4}))?", l):
            try:
                d = dt.date(int(m[3] or hoy.year), avisos.MESES.index(m[2]) + 1, int(m[1]))
                return d if d <= hoy or m[3] else d.replace(year=d.year - 1)
            except ValueError:
                raise Error("Ese día no existe.") from None
        return hoy if "hoy" in l else None

    def decir(self, frase=""):
        """«qué hay hoy en el BOE» → lo que se dice y la lista."""
        try:
            self.al_dia()
        except Error:
            pass                                             # con lo guardado se contesta igual, y se dice de qué día es
        pide, hoy = self.dia_de(frase), dt.date.today()
        dia, suyo, l = self.del_dia(pide)
        aviso = ""
        if not l and pide:
            if pide != hoy:
                return {"di": "Del %s no tengo BOE%s." % (dicho(pide), ": los domingos no sale" if pide.weekday() == 6 else ""), "lista": []}
            dia, suyo, l = self.del_dia()
            aviso = "Los domingos no hay BOE. " if hoy.weekday() == 6 else "No he podido mirar el de hoy porque no hay conexión. " if self.fallo else "El de hoy todavía no ha salido. "
        elif dia != hoy and not pide:
            aviso = "El último que tengo es del %s. " % dicho(dia)
        cual = "En el de hoy" if dia == hoy else "En el del %s" % dicho(dia)
        di = aviso + cual + (" hay %d cosas de Defensa. La primera: %s" % (len(suyo), suyo[0]["titulo"][:260]) if len(suyo) > 1 else " hay una cosa de Defensa: %s" % suyo[0]["titulo"][:300] if suyo else " no hay nada de Defensa, y %d cosas de lo demás." % len(l))
        return {"di": di, "lista": suyo + [x for x in l if x not in suyo], "dia": dia.isoformat(), "defensa": len(suyo)}

    def buscar(self, texto, tope=40):
        ps = _palabras(texto)
        if not ps:
            raise Error("Dime qué busco en el BOE.")
        raiz = lambda p: p if p.isdigit() or len(p) < 5 else p[:-2] if len(p) > 6 else p[:-1]
        with self.cerrojo:
            db = self._abre()
            f = lambda une: db.execute("SELECT c.* FROM busca b JOIN cosas c ON c.id=b.id WHERE busca MATCH ? ORDER BY c.dia DESC, bm25(busca) LIMIT ?", (une.join('"%s"*' % raiz(p) for p in dict.fromkeys(ps[:12])), tope)).fetchall()
            return [self._fila(x) for x in f(" AND ")]

    def _una(self, i):
        with self.cerrojo:
            x = self._abre().execute("SELECT * FROM cosas WHERE id=?", (i,)).fetchone()
        if not x:
            raise Error("Eso no lo tengo.")
        return x

    def leer(self, i):
        """El texto completo de una disposición. Lo ya leído se queda en este PC."""
        x = self._una(i)
        f = self.base / "textos" / (nombre_valido(i) + ".txt")
        if f.is_file():
            return {**self._fila(x), "texto": f.read_text("utf-8")}
        b = self.pide(x[7] or x[6], False)
        if not b:
            raise Error("El BOE no tiene ese texto.")
        t = ""
        if x[7] and b"<!ENTITY" not in b[:3000]:
            try:
                n = ET.fromstring(b).find(".//texto")
                t = "\n".join(re.sub(r"\s+", " ", "".join(p.itertext())).strip() for p in (n if n is not None else []))
            except ET.ParseError:
                pass
        t = re.sub(r"\n{2,}", "\n", t).strip() or avisos.texto_web(b)
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(t, "utf-8")
        return {**self._fila(x), "texto": t}

    def guardar(self, i):
        """A la memoria, en «BOE». Es público: esa carpeta la pueden leer las IA de internet."""
        x = self.leer(i)
        c = self.carpeta("BOE", "Disposiciones del BOE que he guardado", True)
        d = c / nombre_valido("%s %s.txt" % (x["id"], x["titulo"][:70]))
        d.write_text("%s\nFuente de los datos: Agencia Estatal Boletín Oficial del Estado. BOE del %s de %s. %s\n%s\n\n%s\n" % (x["titulo"], dicho(dt.date.fromisoformat(x["dia"])), x["dia"][:4], x["id"], x["web"], x["texto"]), "utf-8")
        return {"nombre": d.name, "donde": "BOE"}

    def carpeta(self, nombre, es, fuera):
        c = self.mem.base / nombre
        if not c.is_dir():
            self.mem.crear(nombre)
            self.mem.describir(nombre, es, fuera)
        return c

    # ------------------------------------------------------------ códigos de leyes
    def traer_normas(self):
        """Los códigos de Defensa que publica el BOE, enteros, a la carpeta «Normativa». Son públicos."""
        if not self.normas["bajando"]:
            self.normas = {"bajando": True, "van": 0, "fallo": ""}
            threading.Thread(target=self._normas, daemon=True).start()
        return self.estado()

    def _normas(self):
        mal = []
        try:
            c = self.carpeta("Normativa", "Leyes y normas de Defensa, recopiladas por el BOE", True)
            for fich, nombre in CODIGOS:
                try:
                    b = self.pide("https://www.boe.es/biblioteca_juridica/codigos/abrir_pdf.php?fich=%s.pdf" % fich, False, 180)
                    if not b or not b.startswith(b"%PDF") or b"%%EOF" not in b[-2048:]:
                        raise Error("no es un PDF entero")
                    t = c / ("~$" + fich)                    # con ese nombre la memoria no lo mira hasta que está completo
                    t.write_bytes(b)
                    os.replace(t, c / (nombre + ".pdf"))
                except (Error, OSError):
                    mal.append(nombre)
                time.sleep(self.pausa)
                self.normas["van"] += 1
            self.d["normas"] = dt.date.today().isoformat() if len(mal) < len(CODIGOS) else self.d.get("normas", "")
            self._salva()
            self.mem.repasar()
        except Exception:
            mal = mal or ["la carpeta"]
        self.normas.update(bajando=False, fallo="No he podido traer: " + ", ".join(mal) + "." if mal else "")

    # ------------------------------------------------------------ BOD
    def recoger(self):
        """Los BOD que la persona ha bajado, de Descargas a la carpeta privada «BOD». El original no se toca."""
        d = self.descargas()
        n = []
        try:
            l = [x for x in os.scandir(d) if x.name.lower().endswith(".pdf")] if d else []
        except OSError:
            return n
        for x in l:
            try:
                s = x.stat()
            except OSError:
                continue
            k, suyo = "%s|%d" % (x.name, s.st_size), llano(x.name).startswith("bod")
            if k in self.d["visto"] or time.time() - s.st_mtime > (40 if suyo else 3) * 86400 or time.time() - s.st_mtime < 2:
                continue
            try:
                r = self.meter(Path(x.path), suyo)
            except Exception:                                # a medio bajar, con contraseña o dañado
                r = None
            self.d["visto"][k] = int(time.time())
            self.d["visto"] = dict(sorted(self.d["visto"].items(), key=lambda z: -z[1])[:400])
            self._salva()
            if r:
                n.append(r)
        return n

    def meter(self, p, seguro=False):
        """Un PDF que parece un BOD → a la memoria. None si no lo es."""
        from pypdf import PdfReader
        hojas = PdfReader(str(p)).pages
        uno = " ".join((h.extract_text() or "") for h in hojas[:2])
        l = llano(uno)
        if not ES_BOD.search(l) and not (seguro and "defensa" in l):
            return None
        m, num = re.search(r"\b(\d{1,2}) de (" + "|".join(avisos.MESES) + r") de (\d{4})", l), re.search(r"\bnum(?:ero)? (\d{1,3})\b", l)
        try:
            dia = dt.date(int(m[3]), avisos.MESES.index(m[2]) + 1, int(m[1])) if m else None
        except ValueError:
            dia = None
        c = self.carpeta("BOD", "Boletín Oficial de Defensa. Solo en este PC", False)
        nombre = "BOD " + (dia.isoformat() if dia else p.stem) + (" núm. " + num[1] if num else "") + ".pdf"
        d = c / nombre_valido(nombre)
        if d.exists():
            return None
        shutil.copyfile(p, d)
        paginas = [llano(h.extract_text() or "") for h in hojas]
        sale = [(s, [i + 1 for i, t in enumerate(paginas) if _sale(s, t)]) for s in self.d["sigo"]]
        sale = [(s, q) for s, q in sale if q]
        cual = "el BOD" + (" del " + dicho(dia) if dia else "")
        self._salta("He guardado %s en la memoria, en privado.%s" % (cual, "".join(" Sale «%s» en la%s página%s %s del PDF." % (s, "s" * (len(q) > 1), "s" * (len(q) > 1), ", ".join(map(str, q[:6]))) for s, q in sale) or (" No sale nada de lo que sigues." if self.d["sigo"] else "")))
        self.mem.repasar()
        return {"nombre": d.name, "sale": sale}

    def en_bod(self, texto):
        """→ [{nombre, donde, texto, ruta}] de los BOD guardados."""
        if not (self.mem.base / "BOD").is_dir():
            return []
        return [{"nombre": x["nombre"].rsplit(".", 1)[0], "donde": x["donde"], "texto": x["texto"], "ruta": x["ruta"]} for x in self.mem.consultar(texto, "BOD", dentro=True, tope=12000)["trozos"] if x["ruta"].startswith("BOD/")][:12]

    # ------------------------------------------------------------ lo que sigue la persona
    def seguir(self, texto):
        t = re.sub(r"\s+", " ", texto).strip(" .,;:«»\"'")[:80]
        if not _palabras(t):
            raise Error("Dime qué palabras busco.")
        if len(self.d["sigo"]) >= 40:
            raise Error("Ya sigo cuarenta cosas. Quita alguna.")
        if llano(t) not in map(llano, self.d["sigo"]):
            self.d["sigo"].append(t)
            self._salva()
        return {"texto": t, "ya": [x for x in self.buscar(t, 200) if _sale(t, llano(" ".join((x["depto"], x["epigrafe"], x["titulo"]))))][:20], **self.estado()}

    def dejar(self, texto):
        antes = len(self.d["sigo"])
        self.d["sigo"] = [x for x in self.d["sigo"] if llano(x) != llano(texto)]
        self._salva()
        return {**self.estado(), "quitado": antes != len(self.d["sigo"])}

    def estado(self):
        u = self.ultimo()
        with self.cerrojo:
            n = self._abre().execute("SELECT count(*) FROM dias WHERE n>0").fetchone()[0]
        try:
            bod = sorted((x.name.rsplit(".", 1)[0] for x in os.scandir(self.mem.base / "BOD") if x.name.lower().endswith(".pdf")), reverse=True)
        except OSError:
            bod = []
        return {"sigo": self.d["sigo"], "ultimo": dicho(u) if u else "", "hoy": u == dt.date.today(), "dias": n, "bod": bod[:30], "fallo": self.fallo, "bajando": self.bajando.locked(), "bod_web": BOD_WEB, "bod_libre": BOD_LIBRE,
                "normas": {**self.normas, "de": len(CODIGOS), "cuando": dicho(dt.date.fromisoformat(self.d["normas"])) if self.d.get("normas") else "", "hay": [n for _, n in CODIGOS if (self.mem.base / "Normativa" / (n + ".pdf")).is_file()]}}

    def para_resumen(self):
        """Una frase para el resumen de la mañana, o ''."""
        if self.ultimo() != dt.date.today():
            return ""
        _, suyo, l = self.del_dia()
        x = [i for i in l if any(_sale(s, llano(" ".join((i["depto"], i["epigrafe"], i["titulo"])))) for s in self.d["sigo"])]
        t = ("En el BOE de hoy hay %s de Defensa" % ("una cosa" if len(suyo) == 1 else "%d cosas" % len(suyo))) if suyo else ""
        if x:
            t += (", y sale" if t else "En el BOE de hoy sale") + " algo de lo que sigues: " + x[0]["titulo"][:160]
        return t + "." if t else ""

    def velar(self):
        def f():
            time.sleep(8)
            while True:
                try:
                    self.recoger()
                    a = dt.datetime.now()
                    if (self.fallo or self.ultimo() != a.date() and a.weekday() != 6 and (a.hour >= 7 or not self.ultimo())) and time.time() - self.intento > (600 if self.fallo else 1800):
                        self.intento = time.time()
                        self.al_dia()
                except Exception:                            # sin internet o un fallo suelto: vuelve a probar más tarde
                    pass
                time.sleep(20)
        threading.Thread(target=f, daemon=True).start()
