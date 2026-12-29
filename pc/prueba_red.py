"""Contra los servicios de verdad (BOE y Kiwix). Solo en la rama de pruebas: si están caídos no impide publicar, pero se ve."""
import tempfile
from pathlib import Path

import avisos
import boletines
import conectores
import memoria
import wiki

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    tmp = Path(tmp)
    mem = memoria.Memoria(tmp / "Memoria", tmp / "m.db")
    b = boletines.Boletines(tmp / "b", mem, avisos.Avisos(tmp / "a.json"))
    try:
        b.al_dia()
    except boletines.Error as e:
        print("BOE a medias:", e)
    print("BOE:", b.estado()["dias"], "días, hasta el", b.estado()["ultimo"])
    if b.ultimo():
        r = b.decir("")
        print(r["di"][:300], len(r["lista"]))
        for q in ("militar de tropa", "policía militar", "ayudas vivienda"):
            print(q, [(x["dia"], x["titulo"][:90]) for x in b.buscar(q)[:3]])
        x = b.leer(next(i["id"] for i in r["lista"] if i["id"].startswith("BOE-A")))
        print("texto:", x["id"], len(x["texto"]), x["texto"][:300])
    b._normas()
    print("códigos:", b.estado()["normas"])
    w = wiki.Wiki(tmp / "w.json", tmp)
    for v in wiki.CUALES.values():
        print("Wikipedia:", w._ultima(v[0]))
    print([x["titulo"] for x in w.en_red("altura del Moncayo")])
    c = conectores.Conectores(tmp / "c", avisos.Avisos(tmp / "a2.json"))
    for k in conectores.OFICIALES:
        try:
            print(k, c.oficiales(k)["lista"][:2])
        except Exception as e:
            print(k, "FALLA", repr(e))
    import re, time, urllib.request
    for u, p in (("https://www.boe.es/buscar/act.php?id=BOE-A-1983-31306", r"Artículo (?:30[1-5]|trescientos (?:uno|cinco))"), ("https://www.boe.es/buscar/act.php?id=BOE-A-1999-19159", r"Artículo [47]\."), ("https://www.boe.es/eli/es/rd/1999/09/17/1465/con", r"Artículo [47]\.")):
        try:
            t = re.sub(r"<[^>]+>|\s+", " ", urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=40).read().decode("utf-8", "replace"))
            t = re.sub(r" +", " ", t)
            for m in list(re.finditer(p, t))[-6:]:
                print("NORMA", t[m.start():m.start() + 1100])
        except Exception as e:
            print(u, repr(e))
        time.sleep(3)
    b.cerrar()
    mem.cerrar()
