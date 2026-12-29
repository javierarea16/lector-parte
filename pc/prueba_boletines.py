"""BOE y BOD con boletines inventados: aquí no se conecta con nadie."""
import datetime as dt
import json
import tempfile
from pathlib import Path

import avisos
import boletines as B
import memoria

hoy = dt.date.today()
item = lambda i, t: {"identificador": i, "control": "2026/1", "titulo": t, "url_pdf": {"szBytes": "1", "texto": "https://www.boe.es/x/%s.pdf" % i}, "url_html": "https://www.boe.es/diario_boe/txt.php?id=" + i, "url_xml": "https://www.boe.es/diario_boe/xml.php?id=" + i}


def sumario(dia, n):
    """Con las formas que da el BOE: listas, objetos sueltos, y departamentos con y sin epígrafe."""
    return json.dumps({"status": {"code": "200"}, "data": {"sumario": {"metadatos": {"fecha_publicacion": dia}, "diario": [{"numero": str(n), "seccion": [
        {"codigo": "1", "nombre": "I. Disposiciones generales", "departamento": {"codigo": "1", "nombre": "MINISTERIO DE HACIENDA", "epigrafe": {"nombre": "Impuestos", "item": item("BOE-A-%s-1" % dia, "Orden sobre impuestos y escala de gravamen.")}}},
        {"codigo": "2B", "nombre": "II. B. Oposiciones y concursos", "departamento": [
            {"codigo": "2", "nombre": "MINISTERIO DE DEFENSA", "epigrafe": [{"nombre": "Militares de tropa", "item": [item("BOE-A-%s-2" % dia, "Resolución por la que se convoca el proceso de selección para el acceso a la condición de militar de tropa y marinería."), item("BOE-A-%s-3" % dia, "Orden de ayudas para vivienda  del personal.")]}]},
            {"codigo": "3", "nombre": "UNIVERSIDADES", "item": item("BOE-A-%s-4" % dia, "Resolución de la Universidad de Zaragoza.")}]}]}]}}}).encode()


pedidos, cae = [], False


def pide(url, json_=True, plazo=0):
    pedidos.append(url)
    if cae:
        raise B.Error("sin red")
    if "sumario" in url:
        return sumario(url[-8:], 1)
    return "<documento><metadatos><titulo>x</titulo></metadatos><texto><p class='a'>Primero. Se convocan <b>cien</b> plazas.</p><p>Segundo.</p></texto></documento>".encode()


def pdf(p, paginas):
    from pypdf import PdfWriter
    from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject
    w = PdfWriter()
    for t in paginas:
        h = w.add_blank_page(595, 842)
        f = DictionaryObject({NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"), NameObject("/BaseFont"): NameObject("/Helvetica"), NameObject("/Encoding"): NameObject("/WinAnsiEncoding")})
        h[NameObject("/Resources")] = DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/F1"): f})})
        s = DecodedStreamObject()
        s.set_data(b"BT /F1 12 Tf 50 700 Td " + b" 0 -16 Td ".join(b"(" + l.encode("cp1252") + b") Tj" for l in t.split("\n")) + b" ET")
        h[NameObject("/Contents")] = w._add_object(s)
    w.write(str(p))


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    tmp = Path(tmp)
    (tmp / "Descargas").mkdir()
    mem, av = memoria.Memoria(tmp / "Memoria", tmp / "Datos" / "m.db", abrir=lambda r: None), avisos.Avisos(tmp / "Datos" / "avisos.json")
    b = B.Boletines(tmp / "Datos" / "boletines", mem, av, lambda: tmp / "Descargas", pide)
    b.pausa = 0
    try:
        b.decir("")
        raise AssertionError
    except B.Error:
        pass
    except AssertionError:
        assert b.ultimo()
    # la primera vez trae los días que faltan, sin domingos, y no avisa de lo viejo
    lab = hoy if hoy.weekday() != 6 else hoy - dt.timedelta(days=1)
    e = b.al_dia()
    assert b.ultimo() == lab and 12 <= e["dias"] <= 15 and not av.saltan, e
    n = len(pedidos)
    b.al_dia()
    assert len(pedidos) == n                                 # lo que ya está no se vuelve a pedir
    r = b.decir("hoy")
    assert "2 cosas de Defensa" in r["di"] and r["lista"][0]["depto"] == "MINISTERIO DE DEFENSA" and len(r["lista"]) == 4, r["di"]
    assert [x["epigrafe"] for x in r["lista"]][:3] == ["Militares de tropa", "Militares de tropa", "Impuestos"]
    l = b.buscar("plazas de tropa y marinería")
    assert not l or l[0]["id"].endswith("-2")
    l = b.buscar("tropa marineria en el BOE")
    assert l and l[0]["dia"] == lab.isoformat() and l[0]["id"].endswith("-2")
    # lo que sigue: las palabras juntas, y avisa al llegar un día nuevo
    s = b.seguir("«Militar de tropa»")
    assert s["texto"] == "Militar de tropa" and s["ya"] and b.seguir("militar de TROPA")["sigo"] == ["Militar de tropa"]
    b.seguir("escala de tropa")
    assert not B._sale("escala de tropa", B.llano("Orden sobre escala de gravamen y además muchas otras cosas de tropa"))
    with b.cerrojo:
        b.db.execute("DELETE FROM cosas WHERE dia=?", (lab.isoformat(),))
        b.db.execute("DELETE FROM dias WHERE dia=?", (lab.isoformat(),))
    b.al_dia()
    assert len(av.saltan) == 1 and "«Militar de tropa»" in av.saltan[0]["texto"] and av.saltan[0]["web"].startswith("https://www.boe.es/"), av.saltan
    if hoy == lab:
        assert "2 cosas de Defensa" in b.para_resumen() and "lo que sigues" in b.para_resumen()
    # leer, guardar en la memoria (carpeta que sí puede salir) y seguir sin internet
    i = l[0]["id"]
    assert b.leer(i)["texto"] == "Primero. Se convocan cien plazas.\nSegundo."
    cae = True
    assert "cien plazas" in b.leer(i)["texto"]
    g = b.guardar(i)
    assert (mem.base / "BOE" / g["nombre"]).is_file() and mem._datos()["BOE"]["fuera"]
    assert "2 cosas" in b.decir("")["di"] and b.buscar("vivienda")
    try:
        b.leer(l[1]["id"])
        raise AssertionError
    except B.Error:
        pass
    # los códigos de leyes: solo se guarda lo que llega entero
    cae = False
    pdf(tmp / "ley.pdf", ["Artículo 1. Ley de la carrera militar inventada."])
    entero = (tmp / "ley.pdf").read_bytes()
    b.pide = lambda u, j=True, p=0: entero if "002" in u else entero[:-60] if "390" in u else b"<html>" if "427" in u else None
    b.traer_normas()
    import time
    for _ in range(100):
        if not b.normas["bajando"]:
            break
        time.sleep(.05)
    z = b.estado()["normas"]
    assert z["hay"] == ["Leyes administrativas de la Defensa"] and "Jurisdicción" in z["fallo"] and z["cuando"], z
    assert mem.consultar("carrera militar", "Normativa")["trozos"] and mem._datos()["Normativa"]["fuera"]
    b.pide = pide
    # BOD: se reconoce, va a una carpeta privada y dice la página; un PDF cualquiera no
    av.saltan.clear()
    pdf(tmp / "Descargas" / "documento (3).pdf", ["BOLETÍN OFICIAL DEL MINISTERIO DE DEFENSA\nNúm. 248    Martes, 22 de diciembre de 2026", "Nada", "Se convoca curso para militar de tropa."])
    pdf(tmp / "Descargas" / "factura.pdf", ["Factura de la luz del 22 de diciembre de 2026"])
    import os
    for x in (tmp / "Descargas").iterdir():
        os.utime(x, (time.time() - 60,) * 2)
    r = b.recoger()
    assert [x["nombre"] for x in r] == ["BOD 2026-12-22 núm. 248.pdf"] and r[0]["sale"] == [("Militar de tropa", [3])], r
    assert "página 3" in av.saltan[0]["texto"] and "22 de diciembre" in av.saltan[0]["texto"], av.saltan
    assert not mem._datos()["BOD"]["fuera"] and not b.recoger() and (tmp / "Descargas" / "documento (3).pdf").is_file()
    x = b.en_bod("curso tropa")
    assert x and x[0]["donde"] == "pág. 3", x
    assert not [t for t in mem.consultar("curso tropa", dentro=False)["trozos"] if t["carpeta"] == "BOD"]          # a internet, no
    assert b.dejar("militar de tropa")["quitado"] and b.estado()["bod"] == ["BOD 2026-12-22 núm. 248"]
    assert B.Boletines(tmp / "Datos" / "boletines", mem, av, pide=pide).estado()["sigo"] == ["escala de tropa"]
    b.cerrar()
    mem.cerrar()
print("boletines: bien")
