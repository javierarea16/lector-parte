"""Agenda, contactos, asuntos pendientes, límites y respuesta en directo. Datos inventados."""
import datetime as dt
import json
import tempfile
from pathlib import Path

import agenda
import avisos
import conectores
import equipo
import nube

with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    a = agenda.Agenda(t / "agenda.json")
    a.guardar_contacto({"nombre": "Marta Pruebas", "trabajo": "Oficina PDC", "telefono": "600 000 001", "trato": "de usted, muy breve"})
    a.guardar_contacto({"nombre": "marta pruebas", "correo": "marta@ejemplo.invalid", "notas": "Le gusta por la mañana"})
    a.guardar_contacto({"nombre": "Marta Ficticia"})
    assert len(a.contactos()) == 2
    c = a.quien("escríbele a Marta Pruebas que sí")
    assert len(c) == 1 and c[0]["telefono"] == "600 000 001" and c[0]["correo"].startswith("marta@"), c
    assert len(a.quien("llama a marta")) == 2 and not a.quien("llama a pedro") and not a.quien("de la oficina")
    e = a.poner({"titulo": "Reunión de obras", "dia": "2030-05-06", "hora": "9:30", "lugar": "Sala 2"})
    assert "20300506T093000%2F20300506T103000" in e["google"] and e["google"].startswith("https://calendar.google.com/")
    a.poner({"titulo": "Reunión de obras", "dia": "2030-05-06", "hora": "09:30"})
    assert len(a.eventos(dt.date(2030, 5, 1), dt.date(2030, 5, 30))) == 1
    for malo in ({"titulo": "x", "dia": "mañana"}, {"titulo": "", "dia": "2030-01-01"}, {"titulo": "x", "dia": "2030-01-01", "hora": "25:00"}):
        try:
            a.poner(malo)
            raise AssertionError(malo)
        except equipo.Error:
            pass
    # asuntos: se avisa del plazo una vez al día, y lo contestado deja de salir
    hoy = dt.date.today()
    x = a.asunto({"quien": "Marta Pruebas", "que": "Listado de vehículos de la nave", "para": (hoy + dt.timedelta(days=1)).isoformat()})
    assert a.asunto({"quien": "marta pruebas", "que": "el listado de los vehículos"})["id"] == x["id"]
    i = a.iniciativa()
    assert i["di"].startswith("Mañana vence lo de Marta Pruebas") and "Listado" in i["orden"], i
    assert a.iniciativa() == {}
    a.hecho(x["id"])
    assert a.abiertos() == [] and agenda.Agenda(t / "agenda.json").historial("Marta Pruebas")[0]["hecho"]
    a.asunto({"quien": "Ana Supuesta", "que": "El presupuesto de pintura", "espero": True})
    assert a.iniciativa() == {} and a.iniciativa(hoy + dt.timedelta(days=4))["di"].startswith("Sigues esperando de Ana Supuesta")
    # costumbres: tres viernes seguidos
    vie = hoy - dt.timedelta(days=(hoy.weekday() - 4) % 7 or 7)
    a.d["asuntos"] = [{"id": str(k), "quien": "Luis Inventado", "que": "Parte semanal de incidencias", "dia": (vie - dt.timedelta(days=7 * k)).isoformat(), "para": "", "hecho": "2020-01-01"} for k in range(3)]
    i = a.iniciativa(vie + dt.timedelta(days=6))
    assert "suele tocar mañana: Parte semanal" in i["di"], i
    # el calendario de este PC funciona sin conectar ninguno
    av = avisos.Avisos(t / "avisos.json")
    f = conectores.Conectores(t / "c", av, mia=a)
    a.poner({"titulo": "Entregar el informe", "dia": (hoy + dt.timedelta(days=1)).isoformat(), "plazo": True})
    assert "Plazo: Entregar el informe" in f.decir_agenda("mañana") and "Entregar el informe" in f.resumen()
    # el tiempo por horas
    h0 = dt.datetime(2030, 1, 1)
    d = {"current": {"time": "2030-01-01T10:15", "temperature_2m": 11.6, "weather_code": 3}, "hourly": {"time": [(h0 + dt.timedelta(hours=k)).strftime("%Y-%m-%dT%H:%M") for k in range(48)], "temperature_2m": list(range(48)), "precipitation_probability": [0] * 13 + [70] * 35, "weather_code": [3] * 13 + [61] * 35}}
    f.d["tiempo"], f.pedir = {"nombre": "Sitio", "lat": 1, "lon": 2}, lambda *x: d
    h = f.horas()
    assert h["horas"][0]["hora"] == 10 and h["di"] == "Lluvia a las 13, un 70 %" and h["ahora"] == 12, h
    # un correo guardado
    (t / "c.eml").write_bytes("From: Marta <marta@ejemplo.invalid>\r\nSubject: =?utf-8?q?Petici=C3=B3n?=\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>Hola,</p><p>Manda el listado.</p>".encode())
    s = equipo.leer_eml(t / "c.eml")
    assert "Asunto: Petición" in s and "Hola,\nManda el listado." in s, s
    # buscar dentro de los documentos
    (t / "docs").mkdir()
    (t / "docs" / "a.txt").write_text("Orden de limpieza\nLa orden del garaje empieza el lunes.", "utf-8")
    (t / "docs" / "b.txt").write_text("Nada que ver", "utf-8")
    q = equipo.Equipo(t / "cfg", abrir=print)
    q.carpetas = [str(t / "docs")]
    r = q.buscar_dentro("¿dónde estaba la orden del garaje?")
    assert [x["nombre"] for x in r["archivos"]] == ["a.txt"] and "garaje" in r["archivos"][0]["linea"] or "Orden" in r["archivos"][0]["linea"], r
    r = q.guardar_excel("Turnos", "# Hola\n| Día | Horas |\n|---|---|\n| **Lunes** | 1.200,5 |\n| =1+1 | 007 |")
    import openpyxl
    h = openpyxl.load_workbook(t / "docs" / r["nombre"]).active
    assert [[c.value for c in f] for f in h.rows] == [["Día", "Horas"], ["Lunes", 1200.5], ["=1+1", "007"]] and h["A3"].data_type == "s", [[c.value for c in f] for f in h.rows]
# el uso de Claude, tal como lo manda su programa
v = nube._ventanas_claude({"status": "allowed", "unifiedWindows": {"five_hour": {"utilization": .24, "resetsAt": 1788465600}, "seven_day": {"utilization": .13, "resetsAt": 1789005600}}})
assert [(x["que"], x["usado"]) for x in v] == [("5 horas", 24), ("la semana", 13)] and nube._ventanas_claude({"unifiedWindows": {"five_hour": {"utilization": 24}}}) == []
assert nube._ventana(300 * 60) == "5 horas" and nube._ventana(10080 * 60) == "la semana"
print("agenda, contactos y límites: bien", json.dumps(i, ensure_ascii=False)[:60])
