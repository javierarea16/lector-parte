"""Pruebas de la web de la unidad con datos inventados: aquí no se conecta con nadie."""
import datetime as dt
import json
import sys
import tempfile
import threading
import time
from pathlib import Path

import avisos
import conectores as C
import web_unica as W

hoy = dt.date.today()
D = lambda n: (hoy + dt.timedelta(n)).isoformat()
S = lambda n: "el " + avisos.DICHOS[(hoy + dt.timedelta(n)).weekday()]
CLAVE, SAL, PASE = "Una clave 7", "0123456789abcdef" * 2, "pase-inventado"
pedido, red = [], {"va": True, "caducada": False}
yo = {"rango": "Sgto.", "nombre": "PRUEBA UNO, Javier", "alias": "Prueba", "deps": "A", "dias": {"ap": [[hoy.year, 3, 6, []], [hoy.year + 1, 6, 6, []]], "otros": [["VACACIONES", 5, 22]]},
      "caduca": [["Carné militar", D(10)], ["Reconocimiento", D(400)]], "servicios": [[D(0), "OFICINA", 1], [D(1), "PUERTA", 1], [D(3), "GUARDIA SEG.", 1], [D(4), "GUARDIA SEG.", 1]]}
WEB = {"version": "1.2", "sello": 1, "hoy": D(0), "yo": {"id": "u1", "nombre": "Javier", "ca": {"sal": "no-guardar"}, "permisos": []}, "gs": {"t": D(0) + "T08:00", "d2": D(20)}, "ficha": yo, "usuarios": [{"nombre": "NO-GUARDAR"}],
       "tipos": [["PUERTA", "SERVICIO", "#111111"], ["GUARDIA SEG.", "SERVICIO", "#111111"], ["OFICINA", "OTROS", "#111111"], ["VACACIONES", "DIAS", "#111111", 1], ["ESTADO MAYOR", "SERVICIO", "#111111"]],
       "festivos": [[D(8), "Fiesta inventada"]], "eventos": [["Maniobras", "", D(5), D(6)]], "ordenanza": [{"fecha": D(1), "lista": [["Cabo", "Inventado", ["PUERTA"]]]}],
       "personas": [{"id": "1", "rango": "Cabo", "nombre": "INVENTADO RUIZ, Pedro", "alias": "Inventado", "caduca": [["DNI", D(-2)]], "dias": {"ap": [[hoy.year + 1, 2, 6, []]], "otros": []}},
                    {"id": "2", "rango": "Cabo", "nombre": "FICTICIA RUIZ, Ana", "alias": "Ficticia", "caduca": [], "dias": {}}],
       "servicios": [["1", D(1), 1, "PUERTA", 0, 0], ["2", D(1), 1, "VACACIONES", 0, 0], ["2", D(2), 1, "ESTADO MAYOR", 0, 0]]}
CANTINA = {"hoy": D(0), "cuenta": {"saldo": 4.5, "movimientos": [1]}, "proximoCobro": D(2), "usuarios": [{"nombre": "NO-GUARDAR"}]}
VEH = {"hoy": D(0), "vehiculos": [{"id": "a", "nombre": "Furgón 1", "matricula": "ET-1234", "estado": "INOPERATIVO", "ubicacion": "TALLER", "itv": D(9), "doc2404": "OFICINA"},
                                  {"id": "b", "nombre": "Moto 2", "matricula": "ET-9", "estado": "OPERATIVO", "ubicacion": "HANGARES", "itv": D(300), "doc2404": "DENTRO DE LA CARPETA"}],
       "fallos": [{"vehId": "a", "descripcion": "Embrague", "resuelto": ""}, {"vehId": "a", "descripcion": "Viejo", "resuelto": D(-3)}], "prestamos": [{"clase": "v", "refId": "b", "unidad": "Otra", "hasta": "", "prevista": D(1)}], "material": []}


def pedir(url, d=None, cab=None, plazo=0):
    if "script.google.com" not in url:
        raise OSError
    pedido.append(d)
    time.sleep(red.get("lento", 0))
    if not red["va"]:
        raise OSError
    if d["accion"] == "entrar":
        if d["clave"] != CLAVE:
            return {"ok": False, "error": "Usuario o contraseña incorrectos"}
        if d["usuario"] == "otro" and "huella" not in d:
            return {"ok": True, "datos": {"sal": SAL}}
        assert d.get("huella") in (None, W.huella(CLAVE, SAL))
        return {"ok": True, "datos": {"token": PASE}}
    if red["caducada"] or d["token"] != PASE:
        return {"ok": False, "error": "SESION"}
    return {"ok": True, "datos": {} if d["accion"] == "salir" else json.loads(json.dumps({"web": WEB, "cantina": CANTINA, "vehiculos": VEH}[d["sec"]]))}


def quietos():
    for h in threading.enumerate():
        if h is not threading.current_thread() and h.daemon:
            h.join(10)


assert W.direccion(Path(__file__).resolve().parent.parent).startswith("https://script.google.com/")
assert W.huella("abc ", "00" * 16) == W.huella("ABC", "00" * 16)
L = dt.date(2026, 12, 30)                                    # miércoles
for f, a, b in (("el viernes", "2027-01-01", "2027-01-01"), ("el miercoles", "2026-12-30", "2026-12-30"), ("el miercoles que viene", "2027-01-06", "2027-01-06"), ("el 5 de enero", "2027-01-05", "2027-01-05"), ("la semana que viene", "2027-01-04", "2027-01-10"),
                ("el fin de semana", "2027-01-02", "2027-01-03"), ("este mes", "2026-12-30", "2026-12-31"), ("el mes que viene", "2027-01-01", "2027-01-31"), ("pasado manana", "2027-01-01", "2027-01-01")):
    assert [x.isoformat() for x in W.dias(f, L)[:2]] == [a, b], (f, W.dias(f, L))

with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    c = C.Conectores(t, avisos.Avisos(t / "a.json"), lambda *a: b"", pedir)
    c.unir_web("https://script.google.com/macros/s/x/exec")
    assert c.preguntar_web("¿cuánto debo en la cantina?") == {} and not pedido                      # sin conectar no pregunta nada
    for u, k in (("yo", "mala"), ("", "x")):
        try:
            c.entrar_web(u, k)
            raise SystemExit("tenía que fallar")
        except C.Error as e:
            assert k not in str(e)
    assert c.estado()["web"] == ""
    assert c.entrar_web(" Otro ", CLAVE)["web"] == "Javier"
    quietos()
    P = lambda q: c.preguntar_web(q).get("di")
    for q, r in {
        "¿Cuánto debo en la cantina?": "En la cantina debes 4 euros con 50. El próximo cobro es " + (S(2)) + ".",
        "¿Qué servicio tengo mañana?": "Mañana tienes PUERTA.",
        "¿Qué servicio tengo pasado mañana?": "Pasado mañana no tienes nada puesto.",
        "¿Cuándo tengo servicio?": "Tu próximo servicio es PUERTA, mañana. Luego, GUARDIA SEG., de %s a %s." % (S(3)[3:], S(4)[3:]),
        "¿Quién está de puerta mañana?": "Mañana de PUERTA: Inventado.",
        "¿Quién está de estado mayor pasado mañana?": "Pasado mañana de ESTADO MAYOR: Ficticia.",
        "¿Quién entra de guardia mañana?": "Mañana no hay nadie de GUARDIA SEG.",
        "¿Quién está de servicio mañana?": "Mañana: PUERTA, Inventado.",
        "¿Quién está de vacaciones mañana?": "Mañana de VACACIONES: Ficticia.",
        "¿Qué tiene Ficticia mañana?": "Ficticia: mañana tiene VACACIONES.",
        "¿Qué servicio tiene Ruiz mañana?": "¿De quién? Hay 2: Inventado y Ficticia.",
        "¿Cuántos AP me quedan?": "Te quedan 3 AP de %d y 6 AP de %d." % (hoy.year, hoy.year + 1),
        "¿Cuántas vacaciones me quedan?": "Te quedan 5 de vacaciones.",
        "¿Cuántos días le quedan a Inventado?": "Inventado: le quedan 2 AP de %d." % (hoy.year + 1),
        "¿Cuándo es el próximo festivo?": "El próximo festivo es " + W._dicho(hoy + dt.timedelta(8), hoy) + ", Fiesta inventada.",
        "¿Qué eventos hay?": "Maniobras, %s hasta %s." % (S(5), S(6)),
        "¿Cómo está el furgón 1?": "Furgón 1 (ET-1234) está inoperativo, en taller. Tiene pendiente: Embrague. " + W.WebUnica._itv(VEH["vehiculos"][0], hoy) + " El 2404 está en oficina.",
        "¿Qué vehículos están prestados?": "Moto 2 (ET-9), a Otra, vuelve mañana.",
    }.items():
        assert P(q) == r, (q, P(q), r)
    # como se habla de verdad: los de todos, con erratas y siguiendo el hilo
    assert P("QUE SERVICIOS HAY MAÑANA?") == "Mañana: PUERTA, Inventado.", P("QUE SERVICIOS HAY MAÑANA?")
    assert P("QUIEN TIENE SERVICIO MAÑAMA?") == "Mañana: PUERTA, Inventado.", P("QUIEN TIENE SERVICIO MAÑAMA?")
    assert P("quien tiene servicio?") == "Hoy no hay nadie de servicio.", P("quien tiene servicio?")
    assert P("MAÑANA") == "Mañana: PUERTA, Inventado.", P("MAÑANA")
    assert P("y la siguiente?").startswith("Pasado mañana:") or "ESTADO MAYOR, Ficticia" in P("pasado mañana"), P("pasado mañana")
    assert P("¿Quién está de puerta mañana?") and P("¿y de estado mayor?") == "Mañana no hay nadie de ESTADO MAYOR.", P("¿y de estado mayor?")
    assert P("¿Y Ficticia?") == "Ficticia: mañana tiene VACACIONES.", P("¿Y Ficticia?")
    assert "PUERTA" in P("¿Qué servicio tengo mañana?") and P("¿y pasado mañana?") == "Pasado mañana no tienes nada puesto."
    # por semanas, con el calendario quieto en un martes
    from unittest import mock
    martes, w = dt.date(2026, 12, 29), c.web
    ds = {"gs": {"t": "2026-12-29T08:00", "d2": "2027-02-28"}, "tipos": WEB["tipos"], "ficha": {"servicios": []}, "personas": WEB["personas"],
          "servicios": [["1", "2026-12-30", 1, "PUERTA", 0, 0], ["2", "2027-01-05", 1, "GUARDIA SEG.", 0, 0], ["1", "2027-01-13", 1, "PUERTA", 0, 0], ["2", "2026-12-29", 1, "OFICINA", 0, 0]]}
    with mock.patch.object(w, "hoy", lambda: martes), mock.patch.object(w, "trae", lambda *a: ds):
        R = lambda q: (w.contestar(q) or {}).get("di")
        assert R("QUE SERVICIOS HAY ESTA SEMANA?") == "Esta semana: Mañana, PUERTA, Inventado.", R("QUE SERVICIOS HAY ESTA SEMANA?")
        assert R("Y LA SIGUIENTE?") == "La semana que viene: El martes 5 de enero, GUARDIA SEG., Ficticia.", R("Y LA SIGUIENTE?")
        w.antes = None
        R("¿qué servicios hay la semana que viene?")
        assert R("y la siguiente") == "La semana del 11 de enero: El miércoles 13 de enero, PUERTA, Inventado.", R("y la siguiente")
        assert R("¿quién está de servicio hoy?") == "Hoy no hay nadie de servicio. Sí hay gente puesta en OFICINA.", R("¿quién está de servicio hoy?")
        assert "ningún servicio puesto" in R("¿quién está de servicio el 20 de febrero?") and "de hoy" in R("¿quién está de servicio el 20 de febrero?"), R("¿quién está de servicio el 20 de febrero?")
        assert R("Qué servicios tengo esta semana") == "Esta semana no tienes nada puesto."
        w.antes = None
        assert R("mañana") is None and R("y la siguiente?") is None and R("cuéntame algo de mañana") is None
    w.antes = None
    x = c.preguntar_web("¿Qué vehículos fallan?")
    assert x["casa"] and x["di"] == "Hay 1 de 2 vehículos operativos. Fallan: Furgón 1 (ET-1234), inoperativo, Embrague." and x["lista"] == [["Furgón 1 (ET-1234)", "Inoperativo: Embrague"]], x
    assert "Carné militar caduca" in P("¿Qué me caduca?") and "Reconocimiento" not in P("¿Qué me caduca?") and "Inventado, DNI caducó" in P("¿A quién le caduca algo?")
    assert "1 persona" in P("lista de ordenanza de mañana") and P("¿Qué vehículos tienen que pasar la ITV?").startswith("Furgón 1")
    assert P("¿Qué servicio tengo el mes que viene?") and "solo hay servicios" in P("¿Quién está de puerta el %d?" % (hoy + dt.timedelta(24)).day)
    # lo que no va de la web sigue su camino: a los contactos, al PC o a la IA
    for q in ("¿Quién es Inventado?", "¿Qué tengo pendiente con Inventado?", "Haz un informe de los vehículos que fallan", "¿Quién tiene mi informe?", "¿Cómo está el ordenador?", "¿Qué es una guardia en baloncesto y quién la inventó?"[:0] or "¿Qué hora es?", "¿Cuánto es 20 por 4?", "¿Cómo reinicio un servicio de Windows?", "¿Quién ganó la liga?"):
        assert c.preguntar_web(q) == {}, (q, c.preguntar_web(q))
    r = c.con_web(c.resumen(), "resumen")
    assert "Hoy tienes OFICINA, y mañana PUERTA." in r["di"] and "En la cantina debes" in r["di"] and "Furgón 1" in r["di"] and "Inventado" not in r["di"] and "PUERTA" not in r["fuera"] and "cantina" not in r["fuera"], r
    assert c.con_web("Mañana nada.", "agenda", "mañana") == {"di": "Mañana nada. En los servicios tienes PUERTA.", "fuera": "Mañana nada.", "casa": True}
    # al servidor solo se le piden estas tres cosas, y ni la contraseña ni lo de los demás se guarda
    assert {p["accion"] for p in pedido} == {"entrar", "datos"}
    todo = b"".join(f.read_bytes() for f in t.iterdir())
    assert CLAVE.encode() not in todo and b"NO-GUARDAR" not in todo and b"no-guardar" not in todo and CLAVE not in json.dumps(c.estado()) and PASE not in json.dumps(c.estado())
    if sys.platform == "win32":
        assert PASE.encode() not in todo and b"INVENTADO" not in todo
    # sin internet, lo último y de cuándo es
    lento = W.ESPERA
    W.ESPERA, red["lento"] = .2, 1.5
    c.web.d["cantina"]["cuando"] -= 1200
    assert P("¿Cuánto debo?").startswith("En la cantina debes") and "vi" not in P("¿Cuánto debo?")          # tarda: vale lo de hace veinte minutos
    c.web.d["cantina"]["cuando"] -= 9000
    assert "Tu web está tardando" in P("¿Cuánto debo?")
    quietos()
    assert "tardando" not in P("¿Cuánto debo?")              # y ya ha llegado
    W.ESPERA, red["lento"] = lento, 0
    red["va"] = False
    otra = C.Conectores(t, avisos.Avisos(t / "a.json"), lambda *a: b"", pedir)
    otra.unir_web("https://script.google.com/macros/s/x/exec")
    quietos()
    for s in otra.web.d.values():
        s["cuando"] -= 3600 * 24
    x = otra.preguntar_web("¿Quién está de puerta mañana?")["di"]
    assert "de PUERTA: Inventado." in x and "No he podido entrar ahora en la web" in x and "ayer" in x, x
    red.update(va=True, caducada=True)
    x = otra.preguntar_web("¿Quién está de puerta mañana?")["di"]
    assert "Inventado" in x and "vuelve a conectarla en Ajustes" in x, x
    red["caducada"] = False
    otra.quitar("web")
    assert pedido[-1]["accion"] == "salir" and not (t / "web.dat").exists() and otra.preguntar_web("¿Cuánto debo en la cantina?") == {} and otra.estado()["web"] == ""
    # sin ficha y sin permisos lo dice, no inventa
    for k in ("servicios", "personas", "eventos"):
        WEB.pop(k)
    WEB["ficha"] = None
    otra.entrar_web("yo", CLAVE)
    quietos()
    assert "no está unido" in otra.preguntar_web("¿Qué servicio tengo mañana?")["di"] and "no puede ver" in otra.preguntar_web("¿Quién está de puerta mañana?")["di"]
    WEB["gs"] = {"t": "", "d2": ""}
    otra.web.d.clear()
    assert "todavía no están" in otra.preguntar_web("¿Qué servicio tengo mañana?")["di"]
    quietos()
print("web de la unidad bien")
