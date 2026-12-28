"""Pruebas de recordatorios y vigilancias, con una hora fija y páginas inventadas."""
import datetime as dt
import tempfile
from pathlib import Path

import avisos as A

H = dt.datetime(2026, 12, 28, 15, 20)                        # lunes por la tarde
for frase, cuando, repite, texto in [
        ("recuérdame en 10 minutos que apague el horno", "28 15:30", "", "Apague el horno"),
        ("recuérdame dentro de media hora sacar la ropa", "28 15:50", "", "Sacar la ropa"),
        ("avísame en una hora y media", "28 16:50", "", ""),
        ("recuérdame mañana a las nueve que llame al taller", "29 09:00", "", "Llame al taller"),
        ("recuérdame que llame a Óscar mañana a las 9 y media de la noche", "29 21:30", "", "Llame a Óscar"),
        ("recuérdame a las cinco la reunión", "28 17:00", "", "La reunión"),
        ("recuérdame a las 8:15 la compra", "28 20:15", "", "La compra"),
        ("recuérdame el viernes a las 10 menos cuarto el parte", "01 09:45", "", "El parte"),
        ("recuérdame el lunes la ITV", "04 09:00", "", "La ITV"),
        ("recuérdame todos los días a las ocho tomar la pastilla", "29 08:00", "diario", "Tomar la pastilla"),
        ("recuérdame todos los lunes a las 8 el parte semanal", "04 08:00", "semanal", "El parte semanal"),
        ("de lunes a viernes a las 7 recuérdame fichar", "29 07:00", "laborables", "Fichar"),
        ("recuérdame el 3 de enero comprar regalos", "03 09:00", "", "Comprar regalos"),
        ("recuérdame esta noche a las once cerrar la puerta", "28 23:00", "", "Cerrar la puerta"),
        ("recuérdame pasado mañana por la tarde el dentista", "30 17:00", "", "El dentista"),
        ("recuérdame en tres días renovar el seguro", "31 09:00", "", "Renovar el seguro"),
        ("ponme una alarma a la una y cuarto", "29 01:15", "", "")]:
    r = A.entender(frase, H)
    if frase.startswith("ponme una alarma"):
        assert r["cuando"].strftime("%H:%M") in ("01:15", "13:15"), r
        continue
    assert (r["cuando"].strftime("%d %H:%M"), r["repite"], r["texto"]) == (cuando, repite, texto), (frase, r)
assert A.entender("que los informes van en tono formal", H) is None
assert A.entender("que prefiero las tablas", H) is None
assert A.decir_cuando(dt.datetime(2026, 12, 29, 9, 0), H) == "mañana a las 9:00"

with tempfile.TemporaryDirectory() as t:
    t, web = Path(t), {"x": b"<p>Plazas: 0 abiertas</p>"}
    a = A.Avisos(t / "a.json", lambda u: web["x"])
    a.poner("recuérdame en 10 minutos la pizza")
    a.poner("recuérdame todos los días a las 8 regar")
    assert len(a.estado()["avisos"]) == 2 and not a.vencidos()["saltan"]
    for x in a.d["avisos"]:
        x["cuando"] -= 86400 * 2
    l = a.vencidos()["saltan"]
    assert sorted(x["texto"] for x in l) == ["La pizza", "Regar"] and all(x["tarde"] for x in l), l
    assert [x["texto"] for x in a.estado()["avisos"]] == ["Regar"] and not a.vencidos()["saltan"]
    assert A.Avisos(t / "a.json").estado()["avisos"][0]["texto"] == "Regar"          # se guarda
    a.resumen("08:30"), a.resumen("07:45")
    assert [x["dicho"][-4:] for x in a.estado()["avisos"] if x["accion"]] == ["7:45"]
    a.quitar(a.estado()["avisos"][0]["id"])
    # vigías
    A.direccion_publica, vieja = lambda u: u, A.direccion_publica
    (t / "Descargas").mkdir()
    a.vigilar("https://ejemplo.org"), a.vigilar("https://ejemplo.org", "curso de verano"), a.vigilar("", carpeta=t / "Descargas")
    a.ronda()
    assert not a.vencidos()["saltan"]
    web["x"] = "<p>Plazas: 7 abiertas</p><script>1</script>".encode()                 # solo cambia un contador
    (t / "Descargas/nómina.pdf").write_text("x")
    for v in a.d["vigias"]:
        v["toca"] = 0
    a.ronda()
    l = [x["texto"] for x in a.vencidos()["saltan"]]
    assert l == ["En la carpeta Descargas hay algo nuevo: nómina.pdf."], l
    web["x"] = "<p>Abierto el Curso de Verano</p>".encode()
    for v in a.d["vigias"]:
        v["toca"] = 0
    a.ronda()
    assert len(a.vencidos()["saltan"]) == 2
    for mala in ("http://127.0.0.1:47615/", "file:///c:/x", "http://localhost/"):
        try:
            vieja(mala)
            raise SystemExit("deja pasar " + mala)
        except A.Error:
            pass
print("avisos y vigías bien")
