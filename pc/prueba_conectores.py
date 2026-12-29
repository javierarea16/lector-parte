"""Pruebas de calendario, tiempo, titulares, Notion y Telegram con respuestas inventadas: aquí no se conecta con nadie."""
import datetime as dt
import json
import tempfile
import time
import urllib.error
from pathlib import Path

import avisos
import conectores as C
import memoria

hoy = dt.date.today()
man, d = hoy + dt.timedelta(days=1), lambda x: x.strftime("%Y%m%d")
ICS = "\r\n".join(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:x", "BEGIN:VEVENT", "UID:1", "SUMMARY:Reunión de taller", "LOCATION:Nave 2, Zaragoza", "DTSTART:%sT101500" % d(hoy), "DTEND:%sT110000" % d(hoy), "END:VEVENT",
                   "BEGIN:VEVENT", "UID:2", "SUMMARY:Gimnasio", "DTSTART:%sT180000" % d(hoy - dt.timedelta(days=30)), "DTEND:%sT190000" % d(hoy - dt.timedelta(days=30)), "RRULE:FREQ=DAILY", "EXDATE:%sT180000" % d(hoy), "END:VEVENT",
                   "BEGIN:VEVENT", "UID:3", "SUMMARY:Cumpleaños de Óscar", "DTSTART;VALUE=DATE:" + d(man), "DTEND;VALUE=DATE:" + d(man + dt.timedelta(days=1)), "END:VEVENT",
                   "BEGIN:VEVENT", "UID:4", "SUMMARY:Anulada", "STATUS:CANCELLED", "DTSTART:%sT120000" % d(hoy), "END:VEVENT", "END:VCALENDAR", ""]).encode()
RSS = "<rss><channel><title>Diario</title><item><title>Uno &amp; medio</title></item><item><title><![CDATA[Dos.]]></title></item><item><title>Tres</title></item></channel></rss>".encode()
mandado, CLAVE = [], "123456:" + "a" * 35


ATOM = ('<?xml version="1.0" encoding="ISO-8859-1"?><feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Vieja</title><updated>2026-10-26T07:21:00Z</updated></entry><entry><title>Vieja</title><updated>2026-10-25T07:21:00Z</updated></entry>'
        '<entry><title>Nueva unidad en Aragón</title><link href="https://x.es/1"/><published>2026-12-22T11:24:00Z</published></entry></feed>').encode("latin-1")


def bajar(u, *a):
    if "ejercito" in u or "isfas" in u:
        return ATOM
    if "defensa.gob" in u:
        return b"<rss><channel><item><title>Una</title><pubDate>Tue, 29 Dec 2026 00:00:00 +0100</pubDate></item><item><title>Sin fecha</title><pubDate>x</pubDate></item></channel></rss>"
    return ICS if "cal" in u else RSS if "rss" in u or "elmundo" in u else b"<html>nada</html>"


def pedir(u, datos=None, cab=None, plazo=0):
    if "geocoding" in u:
        return {"results": [{"name": "Zaragoza", "latitude": 41.6, "longitude": -.9}]} if "Zara" in u else {}
    if "forecast" in u:
        return {"current": {"temperature_2m": 7.6, "weather_code": 3}, "daily": {"weather_code": [3, 61] + [0] * 5, "temperature_2m_max": [11.6, 9] + [10] * 5, "temperature_2m_min": [2.2, 1] + [0] * 5, "precipitation_probability_max": [10, 80] + [0] * 5}}
    if "getMe" in u:
        if CLAVE not in u:
            raise urllib.error.HTTPError(u, 401, "x", None, None)
        return {"result": {"username": "orion_bot"}}
    if "sendMessage" in u:
        mandado.append(datos)
        return {}
    if "getUpdates" in u:
        time.sleep(.2)
        return {"result": []}
    if "/users/me" in u:
        return {}
    if "/search" in u:
        return {"results": [{"id": "aaaa-bbbb-cccccc", "properties": {"Name": {"type": "title", "title": [{"plain_text": "Plan: obra/2"}]}}}], "has_more": False}
    if "/markdown" in u:
        return {"markdown": "# Plan\nLa grúa llega el martes."}
    raise AssertionError(u)


def falla(f, *a):
    try:
        f(*a)
    except C.Error as e:
        assert "aaaaaaa" not in str(e)
        return str(e)
    raise SystemExit("tenía que fallar")


with tempfile.TemporaryDirectory() as t:
    t = Path(t)
    av = avisos.Avisos(t / "a.json")
    c = C.Conectores(t / "conf", av, bajar, pedir)
    falla(c.poner, "calendario", "https://otra.cosa"), falla(c.poner, "calendario", "ftp://cal"), falla(c.decir_agenda, "hoy"), falla(c.poner, "tiempo", "Xx"), falla(c.poner, "noticias", "https://nada"), falla(c.poner, "telegram", "hola"),
    falla(c.poner, "telegram", "123456:" + "b" * 35)
    c.poner("calendario", "webcal://cal.ejemplo/x.ics"), c.poner("tiempo", "Zaragoza")
    assert c.decir_agenda("qué tengo hoy") == "Hoy tienes una cosa: a las 10:15, Reunión de taller en Nave 2.", c.decir_agenda("hoy")
    assert c.decir_agenda("y mañana") == "Mañana tienes 2 cosas: todo el día, Cumpleaños de Óscar; a las 18:00, Gimnasio.", c.decir_agenda("mañana")
    assert c.decir_tiempo("qué tiempo hace") == "En Zaragoza, hoy nublado, entre 2 y 12 grados. Ahora hay 8."
    assert c.decir_tiempo("va a llover mañana") == "En Zaragoza, mañana con lluvia débil, entre 1 y 9 grados, con un 80 % de probabilidad de lluvia."
    r = c.resumen()
    assert "Reunión de taller" in r and "nublado" in r and r.endswith("Titulares: Uno & medio. Dos. Tres."), r
    c.poner("telegram", " " + CLAVE.replace(":", ": ")[:-9] + "\n" + CLAVE[-9:] + " ")                # como llega al copiarla del móvil
    assert c.d["telegram"]["clave"] == CLAVE
    c.poner("telegram", "Use this token to access the HTTP API:\n%s\nKeep your token secure" % CLAVE)
    assert c.d["telegram"]["clave"] == CLAVE
    cod, m = c.estado()["telegram"]["codigo"], lambda i, x, tipo="private": c.llega({"chat": {"id": i, "type": tipo}, "text": x, "date": time.time()})
    m(9, "000"), m(9, "hola"), m(7, cod, "group")
    assert not c.estado()["telegram"]["unido"] and not mandado
    m(7, "Es el " + cod)
    assert c.estado()["telegram"]["unido"] and mandado[-1]["chat_id"] == 7
    m(9, "soy otro"), m(7, "¿qué tengo hoy?")
    assert c.recoger() == ["¿qué tengo hoy?"] and c.recoger() == []
    # notas de voz: se bajan y las transcribe la página; si no se puede, se dice sin enseñar la clave
    baja, vio, n = c._tg, [], len(mandado)
    c._tg = lambda k, q, d=None, plazo=20: {"result": {"file_path": "voice/x y.oga"}} if q == "getFile" else baja(k, q, d, plazo)
    c.crudo = lambda u: (vio.append(u), b"OggS")[1]
    v = lambda i, s: c.llega({"chat": {"id": i, "type": "private"}, "voice": {"file_id": "a", "duration": s}, "date": time.time()})
    v(9, 5), v(7, 5)
    assert c.recoger() == [{"nota": "T2dnUw=="}] and len(vio) == 1 and vio[0].endswith("/voice/x%20y.oga")
    v(7, 500)
    assert not c.recoger() and "tres minutos" in mandado[-1]["text"]
    c.crudo = lambda u: (_ for _ in ()).throw(OSError(u))
    v(7, 5)
    assert not c.recoger() and len(mandado) == n + 2 and CLAVE not in mandado[-1]["text"]
    c._tg = baja
    assert CLAVE not in json.dumps(c.estado()) and "cal.ejemplo" not in json.dumps(c.estado())
    otra = C.Conectores(t / "conf", av, bajar, pedir)
    assert otra.estado()["telegram"]["unido"] and otra.estado()["calendario"]
    import sys
    if sys.platform == "win32":
        assert CLAVE.encode() not in (t / "conf/conexiones.dat").read_bytes()
    o = c.oficiales("ejercito")
    assert o["lista"][0] == {"titulo": "Nueva unidad en Aragón", "dia": "2026-12-22", "dicho": "22 de diciembre", "url": "https://x.es/1"} and o["lista"][1]["titulo"] == "Vieja" and len(o["lista"]) == 2, o
    o = c.oficiales("defensa")["lista"]
    assert o[0]["dia"] == "2026-12-29" and o[1] == {"titulo": "Sin fecha", "dia": "", "dicho": "", "url": ""}, o
    c.quitar("telegram")
    c.poner("notion", "x")
    mem = memoria.Memoria(t / "mem", t / "m.db")
    assert c.notion(mem) == {"paginas": 1} and c.notion(mem) == {"paginas": 1}
    x = mem.consultar("grúa", dentro=True)
    assert [y["carpeta"] for y in x["trozos"]] == ["Notion"] and mem.consultar("grúa")["trozos"] == []       # privada de serie
    mem.cerrar()
print("conectores bien")
