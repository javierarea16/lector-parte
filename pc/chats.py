"""Las conversaciones, por temas y carpetas. Un archivo por tema en Datos/chats; no salen de este PC."""
import json
import os
import re
import secrets
import threading
import time
import unicodedata

from equipo import Error

ID = re.compile(r"[a-z0-9]{6,24}")
CABEZA = ("id", "titulo", "carpeta", "fijo", "cuando", "privado")


def _llano(t):
    return unicodedata.normalize("NFD", t.lower()).encode("ascii", "ignore").decode()


def _titulo(t):
    t = re.sub(r"\s+", " ", str(t)).strip()
    return t if len(t) <= 60 else t[:60].rsplit(" ", 1)[0].rstrip(" ,;:.") + "…"


class Chats:
    def __init__(self, raiz):
        self.d, self.fuera, self.cerrojo = raiz, raiz / "borrados", threading.RLock()
        self.temas = None
        self.carpetas = []

    def _carga(self):
        if self.temas is not None:
            return
        self.temas = {}
        try:
            self.carpetas = json.loads((self.d / "carpetas.json").read_text("utf-8"))
        except (OSError, ValueError):
            pass
        for f in self.d.glob("t_*.json") if self.d.is_dir() else []:
            try:
                x = json.loads(f.read_text("utf-8"))
                self.temas[x["id"]] = {k: x[k] for k in CABEZA}
            except (OSError, ValueError, KeyError, TypeError):
                continue                                               # un archivo roto no deja sin los demás
        for f in self.fuera.glob("t_*.json") if self.fuera.is_dir() else []:
            if time.time() - f.stat().st_mtime > 30 * 86400:
                f.unlink(missing_ok=True)

    def _f(self, i, donde=None):
        if not ID.fullmatch(str(i)):
            raise Error("No encuentro esa conversación.")
        return (donde or self.d) / f"t_{i}.json"

    def _pon(self, f, x):
        f.parent.mkdir(parents=True, exist_ok=True)
        t = f.with_suffix(".tmp")
        t.write_text(json.dumps(x, ensure_ascii=False), "utf-8")
        os.replace(t, f)

    def _lee(self, i):
        try:
            return json.loads(self._f(i).read_text("utf-8"))
        except (OSError, ValueError):
            raise Error("No encuentro esa conversación.") from None

    def _privada(self, c):
        return any(x["id"] == c and x.get("privada") for x in self.carpetas)

    def lista(self):
        return {"temas": sorted(self.temas.values(), key=lambda x: -x["cuando"]), "carpetas": self.carpetas}

    def abre(self, i):
        x = self._lee(i)
        x["privado"] = bool(x.get("privado") or self._privada(x["carpeta"]))
        return x

    def guarda(self, i, mensajes, titulo="", carpeta="", privado=False):
        """Añade lo nuevo a un tema; sin id, lo crea."""
        limpio = [{"q": m["q"], "t": str(m.get("t", ""))[:60000], "h": float(m.get("h") or time.time()), **({"doc": str(m["doc"])[:200000]} if m.get("doc") else {}), **({"casa": True} if m.get("casa") else {})}
                  for m in mensajes if m.get("q") in ("tu", "el", "doc")][:200]
        if i and i in self.temas:
            x = self._lee(i)
        else:
            x = {"id": secrets.token_hex(6), "titulo": _titulo(titulo) or "Conversación", "carpeta": carpeta if any(c["id"] == carpeta for c in self.carpetas) else "", "fijo": False, "privado": False, "mensajes": []}
        x["mensajes"] = (x["mensajes"] + limpio)[-3000:]
        x["cuando"], x["privado"] = time.time(), bool(x.get("privado") or privado)
        self._pon(self._f(x["id"]), x)
        self.temas[x["id"]] = {k: x[k] for k in CABEZA}
        return self.temas[x["id"]]

    def documento(self, i, doc):
        """El último documento del tema, con lo que se haya corregido a mano."""
        x = self._lee(i)
        for m in reversed(x["mensajes"]):
            if m["q"] == "doc":
                m["doc"] = str(doc)[:200000]
                self._pon(self._f(i), x)
                break
        return {}

    def cambia(self, i, d):
        x = self._lee(i)
        if "titulo" in d:
            x["titulo"] = _titulo(d["titulo"]) or x["titulo"]
        if "fijo" in d:
            x["fijo"] = bool(d["fijo"])
        if "carpeta" in d:
            if d["carpeta"] and not any(c["id"] == d["carpeta"] for c in self.carpetas):
                raise Error("Esa carpeta ya no está.")
            # lo hablado en una carpeta privada sigue siendo privado aunque se saque de ella
            x["privado"] = bool(x.get("privado") or self._privada(x["carpeta"]))
            x["carpeta"] = d["carpeta"]
        self._pon(self._f(i), x)
        self.temas[i] = {k: x[k] for k in CABEZA}
        return self.lista()

    def borra(self, i):
        f = self._f(i)
        if not f.exists():
            raise Error("No encuentro esa conversación.")
        self.fuera.mkdir(parents=True, exist_ok=True)
        os.replace(f, self._f(i, self.fuera))
        os.utime(self._f(i, self.fuera))
        self.temas.pop(i, None)
        return self.lista()

    def recupera(self, i):
        try:
            os.replace(self._f(i, self.fuera), self._f(i))
        except OSError:
            raise Error("Ya no se puede recuperar.") from None
        x = self._lee(i)
        if not any(c["id"] == x["carpeta"] for c in self.carpetas):
            x["carpeta"] = ""
            self._pon(self._f(i), x)
        self.temas[i] = {k: x[k] for k in CABEZA}
        return self.lista()

    def busca(self, t):
        pal = _llano(t).split()
        l = []
        for c in sorted(self.temas.values(), key=lambda x: -x["cuando"]) if pal else []:
            try:
                x = self._lee(c["id"])
            except Error:
                continue
            textos = [x["titulo"]] + [m["t"] + "\n" + m.get("doc", "") for m in x["mensajes"]]
            if not all(any(p in _llano(z) for z in textos) for p in pal):
                continue
            trozo = ""
            for z in textos[1:]:
                k = _llano(z).find(pal[0])
                if k >= 0:
                    trozo = re.sub(r"\s+", " ", z[max(0, k - 30):k + 70]).strip()
                    break
            l.append({**c, "trozo": trozo})
            if len(l) == 40:
                break
        return {"temas": l}

    def carpeta(self, d):
        n = re.sub(r"\s+", " ", str(d.get("nombre", ""))).strip()[:50]
        x = next((c for c in self.carpetas if c["id"] == d.get("id")), None)
        if n and any(_llano(c["nombre"]) == _llano(n) and c is not x for c in self.carpetas):
            raise Error("Ya hay una carpeta con ese nombre.")
        if x is None:
            if not n:
                raise Error("Ponle un nombre a la carpeta.")
            x = {"id": secrets.token_hex(4), "nombre": n, "privada": False}
            self.carpetas.append(x)
        x["nombre"] = n or x["nombre"]
        if "privada" in d:
            if x.get("privada") and not d["privada"]:                  # lo que ya se habló ahí no pasa a internet
                for i in [k for k, c in self.temas.items() if c["carpeta"] == x["id"] and not c["privado"]]:
                    t = self._lee(i)
                    t["privado"] = True
                    self._pon(self._f(i), t)
                    self.temas[i]["privado"] = True
            x["privada"] = bool(d["privada"])
        self._pon(self.d / "carpetas.json", self.carpetas)
        return {**self.lista(), "nueva": x["id"]}

    def quita_carpeta(self, i):
        """Sus temas no se borran: quedan sueltos."""
        for k in [k for k, c in self.temas.items() if c["carpeta"] == i]:
            self.cambia(k, {"carpeta": ""})
        self.carpetas = [c for c in self.carpetas if c["id"] != i]
        self._pon(self.d / "carpetas.json", self.carpetas)
        return self.lista()

    def orden(self, d):
        que, i = d.get("que"), str(d.get("id") or "")
        with self.cerrojo:
            self._carga()
            if que == "lista":
                return self.lista()
            if que == "abre":
                return self.abre(i)
            if que == "guarda":
                return self.guarda(i, d.get("mensajes") or [], d.get("titulo", ""), d.get("carpeta", ""), bool(d.get("privado")))
            if que == "documento":
                return self.documento(i, d.get("doc", ""))
            if que == "cambia":
                return self.cambia(i, d)
            if que == "borra":
                return self.borra(i)
            if que == "recupera":
                return self.recupera(i)
            if que == "busca":
                return self.busca(str(d.get("texto", ""))[:200])
            if que == "carpeta":
                return self.carpeta(d)
            if que == "quita_carpeta":
                return self.quita_carpeta(i)
        raise Error("No conozco esa orden.")
