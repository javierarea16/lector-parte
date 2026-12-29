"""Pruebas de reglas.py."""
from reglas import Prohibido, direccion, permiso, programa_para_abrir, teclas


def no(f, *a):
    try:
        r = f(*a)
    except Prohibido:
        return
    raise AssertionError("tendría que estar prohibido: %r → %r" % (a, r))


B = lambda n, t="Button", **k: {"tipo": t, "nombre": n, "ayuda": "", "clave": False, **k}
clic, bloc = {"a": "clic", "n": 1}, ("notepad", "Sin título: Bloc de notas")
# libre
for n in ("Archivo", "Guardar", "Negrita", "Nuevo", "Cancelar", "Buscar", "Siguiente", "Abrir"):
    assert permiso(clic, *bloc, B(n)) == "", n
assert permiso({"a": "escribir", "texto": "Hola\nadiós", "enter": True}, *bloc, B("", "Edit")) == ""
assert permiso({"a": "escribir", "texto": "vuelos a Madrid", "enter": True}, "msedge", "Google - Microsoft Edge", B("Buscar", "Edit")) == ""
assert permiso({"a": "teclas", "teclas": "Ctrl + S"}, *bloc) == "" and permiso({"a": "desplazar"}, *bloc) == ""
# con permiso
for n in ("Enviar", "Eliminar", "Borrar todo", "Pagar ahora", "Comprar", "No guardar", "Don't save", "Reemplazar", "Instalar", "Permitir", "Send", "Delete", "Confirmar compra", "Publicar", ""):
    assert permiso(clic, *bloc, B(n)), n
assert permiso({"a": "doble"}, "explorer", "Descargas", B("instalador.exe", "ListItem"))
assert permiso(clic, *bloc, None) and permiso({**clic, "delicado": True}, *bloc, B("Vale"))
assert permiso({"a": "escribir", "texto": "llego tarde", "enter": True}, "msedge", "WhatsApp - Microsoft Edge", B("Mensaje", "Edit"))
assert permiso({"a": "escribir", "texto": "uno\ndos"}, "olk", "Correo: Outlook", B("", "Edit"))
assert permiso({"a": "teclas", "teclas": "enter"}, "msedge", "WhatsApp - Edge") and permiso({"a": "teclas", "teclas": "alt+f4"}, *bloc) and permiso({"a": "teclas", "teclas": "ctrl+enter"}, *bloc)
assert permiso({"a": "teclas", "teclas": "supr"}, "explorer", "Documentos") and permiso({"a": "teclas", "teclas": "espacio"}, *bloc, B("Eliminar"))
assert permiso(clic, "SystemSettings", "Configuración", B("Bluetooth"))
# prohibido
for p in ("cmd.exe", "powershell", "WindowsTerminal.exe", "regedit", "consent", "KeePass"):
    no(permiso, clic, p, "x", B("Archivo"))
no(permiso, clic, "GestionServiciosIA", "x", B("a")); no(permiso, clic, "electron", "Control de Accesos", B("a"))
no(permiso, clic, "explorer", "Ejecutar", B("Aceptar")); no(permiso, {"a": "borrar"}, *bloc)
no(permiso, {"a": "escribir", "texto": "abc"}, *bloc, B("Clave", "Edit", clave=True))
for t in ("cmd", "powershell -c x", "C:\\x\\malo.exe", "shell:startup"):
    no(permiso, {"a": "escribir", "texto": t, "enter": True}, "explorer", "Documentos", B("Dirección", "Edit"))
no(permiso, {"a": "escribir", "texto": "javascript:alert(1)"}, "msedge", "x", B("", "Edit"))
for t in ("win+r", "ctrl+alt+supr", "alt+tab", "ctrl", "a+b", "", "ctrl+shift+esc", "ctrl+alt+shift+a"):
    no(teclas, t)
assert teclas("Control+Mayús+S") == ("ctrl", "shift", "s") or teclas("ctrl+shift+s") == ("ctrl", "shift", "s")
for n in ("Símbolo del sistema", "Windows PowerShell", "Terminal", "Editor del Registro", "KeePassXC"):
    no(programa_para_abrir, n)
programa_para_abrir("Bloc de notas"), programa_para_abrir("Excel")
assert direccion("elpais.com/a?b=1") == "https://elpais.com/a?b=1"
for u in ("file:///c:/x", "https://a.com/malo.exe", "javascript:1", "https://usuario:clave@a.com", "ms-settings:x", "https://a b"):
    no(direccion, u)
print("reglas: bien")

# en un PC lento la frase se transcribe por trozos: tiene que quedar como si se hubiera hecho entera
import voz_pc  # noqa: E402
assert voz_pc.une(["Busca el boletín.", "", "De hoy en internet."]) == "Busca el boletín de hoy en internet."
assert voz_pc.une(["Llama a Marta.", "Paco no puede."]) == "Llama a Marta Paco no puede." and voz_pc.une([]) == ""
assert voz_pc.arregla("Recuérdame ma ana en Espa a que el señor venga.") == "Recuérdame mañana en España que el señor venga."
assert voz_pc.arregla("Busca el Boe, el beo y el B.O.E. de Loeches") == "Busca el BOE, el BOE y el BOE de Loeches" and voz_pc.arregla("Se ordena a Compa y al ma") == "Se ordena a Compa y al ma"
print("voz por trozos bien")
