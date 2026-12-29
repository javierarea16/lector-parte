"""En Windows: instala los programas oficiales de Claude y ChatGPT como lo hace Orión y comprueba que se entienden, sin entrar en ninguna cuenta."""
import subprocess
import sys

import nube

n = nube.Nube()
print(n.estado())
assert set(n.sabe) == {"claude", "chatgpt"}
for k, c in nube.CUALES.items():
    if not n._exe(k):
        try:
            n.pedir(k, "", "hola")
            raise AssertionError("ha contestado sin programa")
        except nube.Error as e:
            assert e.limite and "Conéctalo" in str(e), e
    if "--instalar" in sys.argv:
        r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", c["instalar"]], capture_output=True, text=True, timeout=240, env=nube.entorno(), stdin=subprocess.DEVNULL)
        print(k, "instalador:", r.returncode, r.stdout[-300:], r.stderr[-900:])
if "--instalar" in sys.argv:
    e = n.estado()
    print(e)
    for k in nube.CUALES:
        assert e[k]["instalado"] and not e[k]["lista"], k
        for foto, red in (("", False), ("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", False), ("", True)):
            try:
                n.pedir(k, "Contesta breve.", "hola, señor", 0, foto, red=red)
                raise AssertionError("ha contestado sin cuenta")
            except nube.Error as x:
                print(k, "sin cuenta:", x)
                assert "onéctalo" in str(x) or "ntra" in str(x), x
print("nube: bien")
