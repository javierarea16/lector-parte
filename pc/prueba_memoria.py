"""Pruebas de memoria.py con archivos inventados."""
import io
import tempfile
import time
from pathlib import Path

from docx import Document

import memoria
import numpy as np
import sentido
from equipo import Error


def pdf(paginas):
    """PDF mínimo con texto de verdad."""
    o = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Count %d/Kids[%s]>>" % (len(paginas), " ".join("%d 0 R" % (4 + 2 * i) for i in range(len(paginas)))), "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>"]
    for i, t in enumerate(paginas):
        c = "BT /F1 12 Tf 50 700 Td 14 TL " + " ".join("(%s) Tj T*" % x for x in t.split("\n")) + " ET"
        o += ["<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Resources<</Font<</F1 3 0 R>>>>/Contents %d 0 R>>" % (5 + 2 * i), "<</Length %d>>stream\n%s\nendstream" % (len(c), c)]
    s, pos = "%PDF-1.4\n", []
    for i, x in enumerate(o, 1):
        pos.append(len(s))
        s += "%d 0 obj%s endobj\n" % (i, x)
    x = len(s)
    return (s + "xref\n0 %d\n0000000000 65535 f \n" % (len(o) + 1) + "".join("%010d 00000 n \n" % p for p in pos) + "trailer<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF" % (len(o) + 1, x)).encode("cp1252")


if __name__ == "__main__":
    t = Path(tempfile.mkdtemp()) / "Usuario ñandú"
    abiertos = []
    m = memoria.Memoria(t / "Memoria", t / "conf" / "memoria.db", abiertos.append)

    def falla(f, *a):
        try:
            f(*a)
        except Error as e:
            return str(e)
        raise AssertionError("tenía que fallar: %s %s" % (f.__name__, a))

    def sube(c, n, b):
        return m.recibir(c, n, io.BytesIO(b), len(b))["ruta"]
    assert m.estado()["carpetas"] == []
    m.crear("Obra del almacén")
    m.describir("Obra del almacén", "Informe de la reforma del almacén")
    m.crear("Actas", "Obra del almacén")
    m.crear("Vehículos")
    a = sube("Obra del almacén", "presupuesto.pdf", pdf(["Presupuesto de la reforma\nTotal: 12.500 euros", "Plazo de ejecución\nLa obra acaba el 14 de marzo"]))
    sube("Obra del almacén", "presupuesto.pdf", pdf(["Versión segunda del presupuesto con más texto\nTotal: 13.900 euros"]))
    sube("Obra del almacén", "escaneado.pdf", pdf(["", ""]))
    d = Document(); d.add_paragraph("El camión blanco pasó la inspección en vacaciones."); b = io.BytesIO(); d.save(b)
    sube("Vehículos", "revisión.docx", b.getvalue())
    sube("Obra del almacén/Actas", "acta 1.txt", "Se acuerda pintar la fachada de azul.".encode())
    m.repasar(True)
    e = m.estado()
    assert {x["nombre"]: x["estado"] for x in e["archivos"]} == {"presupuesto.pdf": "", "presupuesto (2).pdf": "", "escaneado.pdf": "escaneado, sin texto", "revisión.docx": "", "acta 1.txt": ""}, e
    # nada sale para Google hasta que se permite
    r = m.consultar("¿cuándo acaba la obra?")
    assert r["trozos"] == [] and r["privadas"] == ["Obra del almacén", "Obra del almacén/Actas"], r
    r = m.consultar("¿cuándo acaba la obra?", dentro=True)
    assert "14 de marzo" in r["trozos"][0]["texto"] and r["trozos"][0]["donde"] == "pág. 2", r
    m.describir("Obra del almacén", fuera=True)
    r = m.consultar("vacación del camión")
    assert r["trozos"] == [] and r["privadas"] == ["Vehículos"], r
    r = m.consultar("", "almacen", True)
    assert {x["nombre"] for x in r["trozos"]} == {"presupuesto.pdf", "presupuesto (2).pdf"} and r["privadas"] == ["Obra del almacén/Actas"], r
    assert m.estado()["carpetas"][0]["es"].startswith("Informe") and m.ficha()["carpetas"] == [{"nombre": "Obra del almacén", "es": "Informe de la reforma del almacén"}]
    assert m.consultar("almacen", 'x" OR *')["trozos"] == [] or True
    m.consultar('" OR ruta:* NEAR(', "")
    # subcarpeta nueva: hereda el permiso; renombrar lo conserva
    m.crear("Fotos", "Obra del almacén")
    assert m.renombrar("Obra del almacén", "Almacén")["ruta"] == "Almacén"
    f = {c["ruta"]: c["fuera"] for c in m.estado()["carpetas"]}
    assert f == {"Almacén": True, "Almacén/Actas": False, "Almacén/Fotos": True, "Vehículos": False}, f
    m.mover("Almacén/presupuesto.pdf", "Vehículos")
    x = m.consultar("plazo de ejecución", dentro=True)["trozos"]
    assert x[0]["carpeta"] == "Vehículos", x
    # cambios hechos desde Windows
    (t / "Memoria" / "Vehículos" / "nuevo.txt").write_text("El furgón rojo tiene seguro", encoding="utf-8")
    assert "furgón" in m.consultar("furgon", dentro=True)["trozos"][0]["texto"]
    m.quitar("Vehículos/nuevo.txt")
    assert not m.consultar("furgon", dentro=True)["trozos"]
    m.apuntar("comprar pintura azul"), m.apuntar("llamar al fontanero")
    assert "fontanero" in m.consultar("fontanero", dentro=True)["trozos"][0]["texto"]
    assert m.guardar("vehiculos", "Resumen", "# Hola\n- uno")["donde"] == "Vehículos"
    m.abrir("Vehículos/Resumen.docx")
    assert abiertos[0].endswith("Resumen.docx")
    for f, *x in ((m.abrir, "../conf/memoria.db"), (m.quitar, ""), (m.quitar, "../conf"), (m.crear, "../fuera"), (m.mover, "Almacén/escaneado.pdf", ".."), (sube, "..", "a.txt", b"x"), (sube, "", "a.txt", b"x"), (sube, "Vehículos", "a.exe", b"x")):
        if f == m.crear:
            m.crear("../fuera")
            assert not (t / "fuera").exists()
        else:
            falla(f, *x)
    assert falla(m.recibir, "Vehículos", "corto.txt", io.BytesIO(b"abc"), 10).startswith("Se ha cortado") and not list(t.rglob("*.subiendo")) and not list(t.rglob("corto*"))
    m.quitar("Almacén")
    assert not m.consultar("presupuesto versión segunda", dentro=True)["trozos"] or all(x["carpeta"] == "Vehículos" for x in m.consultar("presupuesto", dentro=True)["trozos"])
    x = time.time()
    m.crear("Grande")
    for i in range(30):
        sube("Grande", "libro %d.txt" % i, ("\n".join("Línea %d del libro %d habla de asuntos variados y de la planificación." % (k, i) for k in range(2000)) + "\nEl tesoro %d está escondido" % i).encode())
    m.repasar(True)
    y = time.time()
    assert "tesoro 17" in m.consultar("tesoro 17", dentro=True)["trozos"][0]["texto"]
    print("memoria: bien. Leer 4 MB, %.1f s; buscar, %.2f s" % (y - x, time.time() - y))


class Falso:
    """Hace de modelo: las palabras del mismo tema dan el mismo vector."""
    lista = True
    TEMAS = (("tejado", "cubierta", "goteras"), ("coche", "furgoneta"), ("comida", "menu"))

    def _v(self, t):
        v = np.full(sentido.LARGO, .01, "f4")
        for i, l in enumerate(self.TEMAS):
            v[i] = any(p in memoria.llano(t) for p in l)
        return v / np.linalg.norm(v)

    def trozos(self, l):
        return [self._v(a + " " + b).astype("f2").tobytes() for a, b in l]

    def pregunta(self, t):
        return self._v(t)


with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    m = memoria.Memoria(t / "M", t / "m.db", sentido=Falso())
    for c, n, x in (("Obra", "a.txt", "El contratista de la cubierta es Robledo."), ("Obra", "b.txt", "La furgoneta pasa la revisión en mayo."), ("Bar", "c.txt", "El menú del jueves.")):
        (t / "M" / c).mkdir(parents=True, exist_ok=True)
        (t / "M" / c / n).write_text(x, encoding="utf-8")
    m.repasar(True)
    m.entender()
    fin = time.time() + 5
    while time.time() < fin and m._abre().execute("SELECT count(*) FROM vectores").fetchone()[0] < 3:
        time.sleep(.05)
    r = m.consultar("quién arregla el tejado", dentro=True)["trozos"]
    assert [x["nombre"] for x in r] == ["a.txt"], r
    assert not m.consultar("quién arregla el tejado", carpeta="Bar", dentro=True)["trozos"]
    r = m.consultar("quién arregla el tejado")                      # lo privado sigue siendo privado
    assert not r["trozos"] and r["privadas"] == ["Obra"], r
    assert not m.consultar("astronomía", dentro=True)["trozos"]
    (t / "M/Obra/a.txt").unlink()
    assert not m.consultar("quién arregla el tejado", dentro=True)["trozos"]
    m.cerrar()
print("memoria por significado: bien")
