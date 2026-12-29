"""Contra los servicios de verdad (BOE y Kiwix). Solo en la rama de pruebas: si están caídos no impide publicar, pero se ve."""
import tempfile
from pathlib import Path

import avisos
import boletines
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
    b.cerrar()
    mem.cerrar()
