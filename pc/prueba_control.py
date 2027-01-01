"""En Windows: control.py con una ventana de prueba y el Bloc de notas."""
import gc
import subprocess
import sys
import threading
import time

import control
from reglas import Prohibido

control.nitido()
FORMA = r"""
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'Prueba de Orion'; $f.Width = 520; $f.Height = 360; $f.StartPosition = 'CenterScreen'
$t = New-Object Windows.Forms.TextBox; $t.AccessibleName = 'Asunto'; $t.Top = 20; $t.Left = 20; $t.Width = 300; $f.Controls.Add($t)
$c = New-Object Windows.Forms.TextBox; $c.AccessibleName = 'Clave'; $c.UseSystemPasswordChar = $true; $c.Top = 60; $c.Left = 20; $c.Width = 300; $f.Controls.Add($c)
$l = New-Object Windows.Forms.Label; $l.Text = 'inicio'; $l.Top = 200; $l.Left = 20; $l.Width = 400; $f.Controls.Add($l)
$k = New-Object Windows.Forms.CheckBox; $k.Text = 'Urgente'; $k.Top = 100; $k.Left = 20; $f.Controls.Add($k)
$j = New-Object Windows.Forms.TextBox; $j.AccessibleName = 'Fijo'; $j.ReadOnly = $true; $j.Text = 'no cambia'; $j.Top = 240; $j.Left = 20; $j.Width = 200; $f.Controls.Add($j)
$n = 20; foreach ($x in 'Revisar','Enviar') { $b = New-Object Windows.Forms.Button; $b.Text = $x; $b.Top = 140; $b.Left = $n; $b.Add_Click({ $l.Text = 'pulsado ' + $this.Text }.GetNewClosure()); $f.Controls.Add($b); $n += 120 }
$f.Add_Shown({ $f.Activate() }); [void]$f.ShowDialog()
"""
p = subprocess.Popen(["powershell", "-NoProfile", "-Command", FORMA], creationflags=0x08000000)
c = control.Control()
fallos = []


def bien(n, x, y=""):
    print("ok " if x else "MAL", n, "" if x else y, flush=True)
    if not x:
        fallos.append(n)


def num(v, nombre):
    return next((i for i, k in enumerate(v["controles"], 1) if k.get("nombre") == nombre), 0)


def contesta(si, espera=1.0):
    def f():
        time.sleep(espera)
        c.aviso._contesta(si)
    threading.Thread(target=f, daemon=True).start()


def lanza(f, *a):
    try:
        f(*a)
    except Prohibido as e:
        return str(e)
    return ""


h = 0
for _ in range(60):
    h = next((x for x in control.ventanas() if control.titulo(x) == "Prueba de Orion"), 0)
    if h:
        break
    time.sleep(.5)
bien("ventana de prueba", h)
try:
    c.empezar("prueba", True)
    # la ventana es de PowerShell, que está prohibido: es justo lo que hay que comprobar primero
    control.traer(h)
    time.sleep(1)
    v = c.mirar()
    bien("no mira ventanas prohibidas", v["ventana"]["titulo"] == "(no permitida)" and not v["controles"], v)
    control.programa = lambda x, de=control.programa: "prueba" if x == h else de(x)
    t = time.time()
    v = c.mirar()
    print("mirar: %.1f s" % (time.time() - t), v["ventana"], [k.get("nombre") for k in v["controles"]], v["textos"], len(v.get("imagen", "")))
    bien("ve los controles", all(num(v, x) for x in ("Asunto", "Clave", "Revisar", "Enviar", "Urgente")), v["controles"])
    bien("imagen", len(v["imagen"]) > 3000)
    bien("escribe", c.hacer({"a": "escribir", "n": num(v, "Asunto"), "texto": "Mañana, ¿vale? €"}).get("hecho"))
    v = c.mirar()
    bien("se lee lo escrito", v["controles"][num(v, "Asunto") - 1].get("valor") == "Mañana, ¿vale? €", v["controles"])
    c.hacer({"a": "escribir", "n": num(v, "Asunto"), "texto": "otro", "borrar": True})
    v = c.mirar()
    bien("borrar antes", v["controles"][num(v, "Asunto") - 1].get("valor") == "otro", v["controles"])
    bien("no escribe claves", "contraseñas" in lanza(c.hacer, {"a": "escribir", "n": num(v, "Clave"), "texto": "x"}))
    c.hacer({"a": "clic", "n": num(v, "Urgente")})
    c.hacer({"a": "clic", "n": num(v, "Revisar")})
    v = c.mirar()
    bien("pulsa", "pulsado Revisar" in v["textos"] and v["controles"][num(v, "Urgente") - 1].get("estado") == "marcado", v)
    contesta(False)
    r = c.hacer({"a": "clic", "n": num(v, "Enviar")})
    bien("pide permiso y respeta el no", "rechazado" in r and "pulsado Revisar" in c.mirar()["textos"], r)
    v = c.mirar()
    contesta(True)
    r = c.hacer({"a": "clic", "n": num(v, "Enviar")})
    v = c.mirar()
    bien("con el sí, lo hace", r.get("hecho") and "pulsado Enviar" in v["textos"], (r, v["textos"]))
    # por la imagen: el mismo botón, con coordenadas
    x0, y0, x1, y1 = c.controles[num(v, "Revisar") - 1]["caja"]
    m = c.marco
    r = c.hacer({"a": "clic", "x": ((x0 + x1) // 2 - m[0]) * 1000 // m[2], "y": ((y0 + y1) // 2 - m[1]) * 1000 // m[3]})
    bien("pulsa por la imagen", r.get("hecho") and "pulsado Revisar" in c.mirar()["textos"], r)
    # por su nombre, sin haberlo visto antes en la lista; y lo que no se puede escribir se nota
    v = c.mirar()
    r = c.hacer({"a": "clic", "nombre": "revisar"})
    bien("pulsa por el nombre", r.get("hecho"), r)
    r = c.hacer({"a": "clic", "n": num(v, "Urgente")})
    bien("tras buscar por el nombre, los números de antes no valen", "ya es otra" in r.get("cambio", ""), r)
    c._busca, de = lambda n, t, de=c._busca: de(n, 0), c._busca
    r = c.hacer({"a": "clic", "nombre": "No existe"})
    bien("lo que no está, lo dice", "no veo" in r.get("cambio", ""), r)
    c._busca = de
    v = c.mirar()
    r = c.hacer({"a": "escribir", "n": num(v, "Fijo"), "texto": "hola"})
    bien("se da cuenta de que no ha escrito", "sigue igual" in r.get("cambio", ""), r)
    # enseñar: espera a que lo pulse la persona
    c.guiando = True

    def persona(caja, espera=1.2):
        def f():
            time.sleep(espera)
            control.u32.SetCursorPos((caja[0] + caja[2]) // 2, (caja[1] + caja[3]) // 2)
            time.sleep(.1)
            control._enviar(control._Entrada(0, control._Union(m=control._Raton(0, 0, 0, 2, 0, 0))), control._Entrada(0, control._Union(m=control._Raton(0, 0, 0, 4, 0, 0))))
        threading.Thread(target=f, daemon=True).start()
    v = c.mirar()
    persona(c.controles[num(v, "Revisar") - 1]["caja"])
    t = time.time()
    r = c.senalar(num(v, "Revisar"), "Pulsa Revisar")
    bien("señala y espera al clic de la persona", r.get("hecho") and time.time() - t > 1 and "pulsado Revisar" in c.mirar()["textos"], r)
    contesta(True)
    bien("o a que diga «Ya está»", c.senalar(num(v, "Asunto"), "Escribe el asunto", True).get("hecho"))
    c.guiando = False
    time.sleep(.3)
    # Esc mientras trabaja
    threading.Timer(.4, lambda: control._enviar(control._tecla(0x1B), control._tecla(0x1B, flags=2))).start()
    try:
        c.hacer({"a": "esperar"})
        bien("Esc para", False)
    except control.Parado:
        bien("Esc para", True)
    bien("termina", c.terminar() == {"parado": True})
    for i in range(4):                                       # varias tareas seguidas, y el aviso se cierra bien
        c.empezar("otra %d" % i, False)
        c.mirar()
        c.terminar()
        gc.collect()
    bien("varias tareas seguidas", not c.aviso.is_alive() and c.aviso.v is None)
    # al instante, sin IA, sobre la ventana de delante
    control.traer(h)
    time.sleep(.5)
    r = c.ya("pulsa", "Enviar")
    bien("al instante: lo delicado se pregunta", "Enviar" in r.get("permiso", ""), r)
    r = c.ya("pulsa", "Enviar", si=True, era=r.get("h"))
    c_otra = c.ya("pulsa", "Enviar", si=True, era=1)
    c.empezar("ver", False)
    control.traer(h)
    time.sleep(.3)
    bien("al instante: con el sí, lo pulsa", "pulsado Enviar" in c.mirar()["textos"], r)
    bien("al instante: el sí no vale para otra ventana", "Ha cambiado" in str(c_otra.get("no")), c_otra)
    bien("al instante: no estorba a una tarea", "otra cosa" in lanza(c.ya, "baja"))
    c.terminar()
    bien("al instante: recargar solo en el navegador", "navegador" in str(c.ya("recarga").get("no")))
    # una web larga: se lee entera y deprisa
    import tempfile
    import os
    d = tempfile.mkdtemp()
    open(os.path.join(d, "a.html"), "w", encoding="utf-8").write("<title>Web larga</title>" + "".join("<p>Texto %d <a href='#%d'>Enlace %d</a> <button>Botón %d</button></p>" % (i, i, i, i) for i in range(700)))
    e = subprocess.Popen([r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", "--user-data-dir=" + os.path.join(d, "perfil"), "--no-first-run", "--force-renderer-accessibility", "--app=file:///" + d.replace("\\", "/") + "/a.html"])
    c.empezar("web", False)
    for _ in range(40):
        w = next((x for x in control.ventanas() if "Web larga" in control.titulo(x)), 0)
        if w:
            break
        time.sleep(.5)
    control.traer(w)
    time.sleep(3)
    t = time.time()
    v = c.mirar()
    t = time.time() - t
    print("web: %.2f s, %d controles, %d textos" % (t, len(v["controles"]), len(v["textos"])), v["ventana"])
    bien("lee una web larga deprisa", t < 2 and num(v, "Enlace 3") and num(v, "Botón 3"), v["controles"][:12])
    c.hacer({"a": "clic", "n": num(v, "Botón 3")})
    c.terminar()

    def ve(nombre):
        c.empezar("ver", False)
        control.traer(w)
        time.sleep(.5)
        r = num(c.mirar(), nombre)
        c.terminar()
        return bool(r)
    control.traer(w)
    time.sleep(.4)
    t = time.time()
    c.ya("baja", "", 2)
    print("bajar: %.2f s" % (time.time() - t))
    bien("al instante: baja", time.time() - t < 1 and not ve("Botón 3"))
    bien("al instante: va a una ventana por su nombre", "Web larga" in c.ya("ir", "web larga").get("ventana", ""))
    c.ya("principio")
    bien("al instante: vuelve al principio", ve("Botón 3"))
    c.ya("busca", "Botón 600")
    bien("al instante: busca en la página", ve("Botón 600"))
    e.kill()
    print("programas:", [x[0] for x in c.apps()][:60])
    bien("no abre consolas", lanza(c.lanzar, "Windows PowerShell") and lanza(c.lanzar, "Command Prompt"))
finally:
    c.terminar()
    p.kill()
sys.exit(len(fallos))
