"""La Wikipedia en español guardada en el PC, para preguntar sin internet. Es un archivo .zim de Kiwix (texto con licencia CC BY-SA)."""
import html
import json
import os
import re
import shutil
import threading
import urllib.parse
import urllib.request
from pathlib import Path

import discos
import ia_local
import memoria
from equipo import Error, llano

LISTA = "https://download.kiwix.org/zim/wikipedia/"
CUALES = {"basica": ("wikipedia_es_top_nopic", "Los artículos más leídos", 1.1), "resumida": ("wikipedia_es_all_mini", "Todos los artículos, solo la introducción", 3.8), "completa": ("wikipedia_es_all_nopic", "Todos los artículos, completos y sin fotos", 12)}
MESES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()
VACIAS = memoria.VACIAS | set("era eran fueron tiene tenia hizo hace llama llamaba significa explica explicame cuenta cuentame sabes sabe saber wikipedia segun dijo hubo tuvo mas menos muy ser estar esta estan estaba cuales porque hasta desde entre".split())


def _abre(url, cab=None):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0", **(cab or {})}), timeout=30)


def limpio(h):
    """El artículo sin menús, notas ni fichas: párrafos con sus títulos."""
    h = re.sub(r"(?is)<(script|style|table|figure|sup|math|head|nav|footer)\b.*?</\1\s*>|<!--.*?-->", " ", h)
    h = re.sub(r"(?i)</(p|h\d|li|div|summary|dd|dt)>|<br[^>]*>", "\n", h)
    t = html.unescape(re.sub(r"<[^>]+>", "", h))
    return [x for x in (re.sub(r"\s+", " ", l).strip() for l in t.split("\n")) if len(x) > 1]


class Wiki:
    def __init__(self, conf, raiz):
        self.conf, self.raiz = Path(conf), Path(raiz)
        self.zim, self.abierto, self.cerrojo = None, "", threading.RLock()
        self.bajando, self.corta, self.van, self.total, self.fallo, self.cual = False, False, 0, 0, "", ""
        try:
            self.ruta = json.loads(self.conf.read_text("utf-8")).get("ruta", "")
        except (OSError, ValueError):
            self.ruta = ""

    def _apunta(self, r):
        self.ruta = str(r)
        self.conf.parent.mkdir(parents=True, exist_ok=True)
        self.conf.write_text(json.dumps({"ruta": self.ruta}), "utf-8")

    def _sitios(self):
        return [self.raiz / "Wikipedia"] + [r / n for r, _ in discos.fijos() for n in ("Orion-sin-internet", "Wikipedia de Orión")]

    def donde(self):
        """El archivo que se usa: el elegido o el más completo que haya en los sitios de costumbre."""
        if self.ruta and Path(self.ruta).is_file():
            return Path(self.ruta)
        l = []
        for s in self._sitios():
            try:
                l += [x for p in ("wikipedia_es*.zim", "*/wikipedia_es*.zim", "*/*/wikipedia_es*.zim") for x in s.glob(p)]
            except OSError:
                pass
        return max(l, key=lambda x: x.stat().st_size, default=None)

    def _viene(self):
        """¿La está bajando otro programa a uno de esos sitios? Así no se descarga dos veces."""
        import time
        for s in self._sitios():
            try:
                if any(time.time() - x.stat().st_mtime < 3600 for p in ("wikipedia_es*.zim.par*", "*/wikipedia_es*.zim.par*", "*/*/wikipedia_es*.zim.par*") for x in s.glob(p)):
                    return True
            except OSError:
                pass
        return False

    def _zim(self):
        d = self.donde()
        if not d:
            raise Error("Todavía no tengo la Wikipedia guardada. Se prepara en «Sin internet».")
        with self.cerrojo:
            if self.abierto != str(d):
                from libzim.reader import Archive
                try:
                    self.zim, self.abierto = Archive(str(d)), str(d)
                except Exception:
                    raise Error("El archivo de la Wikipedia está dañado o a medio bajar.") from None
            return self.zim

    def cerrar(self):
        with self.cerrojo:
            self.zim, self.abierto = None, ""

    def fecha(self):
        try:
            a, m = bytes(self._zim().get_metadata("Date")).decode()[:7].split("-")
            return "%s de %s" % (MESES[int(m) - 1], a)
        except Exception:
            m = re.search(r"(\d{4})-(\d\d)\.zim$", self.abierto)
            return "%s de %s" % (MESES[int(m[2]) - 1], m[1]) if m else ""

    def estado(self):
        d = self.donde()
        return {"lista": bool(d) and not self.bajando, "ruta": str(d or ""), "gb": round(d.stat().st_size / 1e9, 1) if d else 0, "fecha": self.fecha() if d else "", "bajando": self.bajando, "viene": not self.bajando and self._viene(), "van": self.van, "total": self.total, "fallo": self.fallo,
                "cuales": [{"cual": k, "es": v[1], "gb": v[2]} for k, v in CUALES.items()]}

    # ------------------------------------------------------------ buscar
    def buscar(self, texto, n=3, tope=5000):
        """→ [{titulo, texto}] de los artículos que tratan de eso, con la introducción y los párrafos que más se parecen a la pregunta."""
        z = self._zim()
        ps = [p for p in llano(texto).split() if p not in VACIAS and (len(p) > 1 or p.isdigit())]
        if not ps:
            return []
        from libzim.search import Query, Searcher
        from libzim.suggestion import SuggestionSearcher
        with self.cerrojo:
            rutas = []
            limpia = " ".join(ps)
            try:
                s = SuggestionSearcher(z).suggest(limpia)
                rutas += list(s.get_results(0, 4))
            except RuntimeError:
                pass
            # el título exacto manda; luego, lo que más habla de ello
            if z.has_fulltext_index:
                for q in (limpia,) + ((" OR ".join(ps),) if len(ps) > 1 else ()):
                    try:
                        rutas += list(Searcher(z).search(Query().set_query(q)).get_results(0, 6))
                    except RuntimeError:
                        pass
                    if len(rutas) > 6:
                        break
            out, vistos = [], set()
            for i, r in enumerate(dict.fromkeys(getattr(r, "path", r) for r in rutas)):
                e = z.get_entry_by_path(r)
                it = e.get_item()                            # sigue las redirecciones
                if it.path in vistos or not it.mimetype.startswith("text/html"):
                    continue
                vistos.add(it.path)
                t = llano(it.title)
                pts = 3 * sum(p in t.split() for p in ps) - .5 * max(0, len(t.split()) - len(ps)) - .3 * i + (4 if t == limpia else 0)
                out.append((pts, it))
            out.sort(key=lambda x: -x[0])
            sale, cada = [], tope // max(1, min(n, len(out)))
            for _, it in out[:n]:
                l = limpio(bytes(it.content).decode("utf-8", "replace"))
                l = l[1:] if l and llano(l[0]) == llano(it.title) else l
                if not l:
                    continue
                largo, elige = 0, set()
                orden = [i for i, x in enumerate(l) if len(x) > 80][:2] + sorted(range(len(l)), key=lambda i: (-sum(p[:-1] in llano(l[i]) if len(p) > 4 else p in llano(l[i]).split() for p in ps), i))
                for i in orden:
                    if i not in elige and largo + len(l[i]) <= cada:
                        elige.add(i)
                        largo += len(l[i])
                sale.append({"titulo": it.title, "texto": "\n".join(l[i] for i in sorted(elige))})
        return sale

    @staticmethod
    def en_red(texto, n=4, tope=12000):
        """Lo mismo, en la Wikipedia de internet: solo le llegan las palabras que se buscan."""
        ps = " ".join(p for p in llano(texto).split() if p not in VACIAS)[:200]
        if not ps:
            return []
        try:
            with _abre("https://es.wikipedia.org/w/api.php?" + urllib.parse.urlencode({"action": "query", "format": "json", "generator": "search", "gsrsearch": ps, "gsrlimit": n, "prop": "extracts", "explaintext": 1, "exlimit": 1 if n == 1 else "max", "exintro": 1})) as r:
                l = sorted(json.loads(r.read(5_000_000)).get("query", {}).get("pages", {}).values(), key=lambda x: x.get("index", 99))
        except (OSError, ValueError):
            raise Error("La Wikipedia no contesta.") from None
        return [{"titulo": x["title"], "texto": x["extract"][:tope // n]} for x in l if x.get("extract")]

    # ------------------------------------------------------------ traerla
    def _ultima(self, nombre):
        with _abre(LISTA) as r:
            l = re.findall(re.escape(nombre) + r"_\d{4}-\d\d\.zim(?=[\"<])", r.read(5_000_000).decode("utf-8", "replace"))
        if not l:
            raise Error("No encuentro ahora la Wikipedia en la página de Kiwix. Prueba más tarde.")
        n = max(l)
        with _abre(LISTA + n + ".sha256") as r:
            sha = re.match(r"[0-9a-f]{64}", r.read(200).decode()).group()
        with _abre(LISTA + n, {"Range": "bytes=0-0"}) as r:
            total = int(r.headers["Content-Range"].rpartition("/")[2])
        return n, sha, total

    def instalar(self, cual):
        if cual not in CUALES:
            raise Error("No conozco esa.")
        if not self.bajando:
            self.bajando, self.corta, self.van, self.total, self.fallo, self.cual = True, False, 0, 0, "", cual
            threading.Thread(target=self._baja, args=(cual,), daemon=True).start()
        return self.estado()

    def _baja(self, cual):
        try:
            n, sha, self.total = self._ultima(CUALES[cual][0])
            hay = [(r, l) for r, l in discos.fijos() if l > self.total * 1.1 + 5e9]
            d = next((r / "Wikipedia de Orión" for r, _ in hay if discos.escribible(r / "Wikipedia de Orión")), None)
            if not d and shutil.disk_usage(self.raiz).free > self.total * 1.1 + 5e9:
                d = self.raiz / "Wikipedia"
            if not d:
                raise Error("No hay sitio en ningún disco para esta Wikipedia. Elige una más pequeña.")
            if not (d / n).is_file():
                ia_local.Local._uno(self, d / n, self.total, sha, LISTA + n, 0)      # la misma descarga que la IA: sigue por donde iba y comprueba el archivo
            antes = self.donde()
            self._apunta(d / n)
            self._zim()
            if antes and antes != d / n and antes.parent == d:       # la anterior, solo si la puso Orión en ese mismo sitio
                try:
                    antes.unlink()
                except OSError:
                    pass
        except (Error, ia_local.Error) as e:
            self.fallo = str(e)
        except Exception:
            self.fallo = "Se ha cortado la descarga. Vuelve a pulsar y sigue por donde iba."
        finally:
            self.bajando = False

    def cortar(self):
        self.corta = True
        return self.estado()
