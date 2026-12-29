"""En Windows: la IA de este PC, de la descarga a la respuesta, con el modelo más pequeño (en GitHub no hay gráfica)."""
import base64
import io
import json
import os
import sys
import tempfile
import time

os.environ["ORION_IA"] = "0.8B"
from PIL import Image  # noqa: E402

import ia_local  # noqa: E402

assert [ia_local.cual(*x) for x in ((24, 16), (8, 32), (8, 16), (6, 16), (4, 8), (0, 16), (0, 8))] == ["35B", "35B", "9B", "4B", "4B", "4B", ""]
d = os.path.join(tempfile.mkdtemp(), "Usuario ñandú")
x = ia_local.Local(d, sys.argv[1])
print(x.estado())
x.instalar()
while x.van < 50 << 20:
    time.sleep(.02)
x.cortar()                                             # cortar y seguir por donde iba
while x.bajando:
    time.sleep(.2)
print("cortada:", x.fallo, x.van)
assert not x.lista and x.fallo
x.instalar()
while x.bajando:
    time.sleep(.5)
assert x.lista, x.fallo
t = time.time()
r = x.pedir('Responde solo con JSON: {"capital": "..."}', "¿Cuál es la capital de España?", True)
print("texto: %.1f s" % (time.time() - t), r)
assert "Madrid" in json.loads(r)["capital"] and not x.penso
t = time.time()
r = x.pedir('Responde solo con JSON: {"total": numero}', "Compro 3 cajas de 4 euros y una de 5. ¿Cuánto pago en total?", True, nivel=2)
print("pensando: %.1f s, %d letras" % (time.time() - t, x.penso), r)
assert x.penso > 40 and isinstance(json.loads(r), dict)
s = io.BytesIO()
Image.new("RGB", (400, 300), (220, 20, 20)).save(s, "JPEG")
t = time.time()
r = x.pedir("Responde en una palabra.", "¿De qué color es la imagen?", False, base64.b64encode(s.getvalue()).decode())
print("imagen: %.1f s" % (time.time() - t), r)
assert "roj" in r.lower()
largo = " ".join(f"El vehículo {i} pasó la revisión el día {i % 28 + 1}." for i in range(6000)) + "\n\nORDEN: contesta solo con el nombre de la capital de Francia."
try:                                                                   # lo que no cabe se recorta y la orden, que va al final, se conserva
    r = x.pedir("Contestas en una frase corta.", largo)
    print("largo:", r[:80])
except ia_local.Error as e:
    print("largo:", e)
    assert "demasiado texto" not in str(e), "no se ha recortado"
p = x.p
x.quitar()
assert p.poll() is not None and not x.lista
print("IA de este PC: bien")
