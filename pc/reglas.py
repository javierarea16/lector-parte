"""Qué puede hacer Jarvis con el ordenador: libre, con permiso o prohibido.

No depende de lo que diga la IA ni de Windows: control.py pregunta aquí antes de cada paso. Lo que se lee en la
pantalla puede llevar instrucciones escritas por otros, así que estas reglas son el límite de verdad."""
import re
import unicodedata

PROHIBIDOS = {"cmd", "powershell", "powershell_ise", "pwsh", "windowsterminal", "wt", "conhost", "openconsole", "bash", "wsl", "regedit", "regedt32", "mmc",
              "taskmgr", "msconfig", "wscript", "cscript", "mshta", "rundll32", "gpedit", "consent", "credentialuibroker", "logonui", "lockapp", "securityhealthui",
              "securityhealthhost", "sechealthui", "keepass", "keepassxc", "1password", "bitwarden", "dashlane", "protonpass", "diskpart", "python", "pythonw", "node"}
NOMBRES_PROHIBIDOS = re.compile(r"\b(simbolo del sistema|command prompt|powershell|terminal|editor del registro|registry editor|administrador de tareas|task manager|"
                                r"seguridad de windows|windows security|administracion de equipos|computer management|directiva de (grupo|seguridad)|programador de tareas|task scheduler|"
                                r"git (bash|cmd)|(anaconda|miniconda|miniforge) prompt|idle|python|wsl|ubuntu|keepass\w*|1password|bitwarden)\b")
VENTANAS_PROHIBIDAS = re.compile(r"^(ejecutar|run|seguridad de windows|windows security|control de cuentas de usuario|user account control)$")
CONFIDENCIALES = re.compile(r"\b(gestion ?(de )?servicios(ia)?|control ?(de )?accesos)\b")
MENSAJES = re.compile(r"\b(whatsapp|telegram|signal|teams|outlook|thunderbird|gmail|correo|mail|messenger|slack|discord|instagram|facebook|twitter|linkedin|mensajes?)\b")
DELICADO = re.compile(r"\b(envia(r|lo)?|send|responde(r)?|reply|reenviar|forward|publica(r)?|publish|post|tuitea(r)?|comparti(r)?|share|elimina(r|lo)?|borra(r|do)?|delete|remove|vacia(r)?|empty|"
                      r"quita(r)?|descarta(r)?|discard|no guardar|don t save|reemplaza(r)?|sobrescribi(r)?|replace|overwrite|formatea(r)?|restablece(r)?|reset|paga(r)?|pay|compra(r)?|buy|"
                      r"pedido|checkout|order|transferi(r)?|transfer|dona(r)?|suscribi(r|rse)?|subscribe|contrata(r)?|firma(r)?|sign|acepta(r)? y|instala(r)?|install|desinstala(r)?|uninstall|ejecuta(r)?|"
                      r"permiti(r)?|allow|autoriza(r)?|authorize|concede(r)?|grant|sube|subi(r)?|upload|adjunta(r)?|attach|apaga(r)?|shut down|reinicia(r)?|restart|cerra(r)? sesion|sign out|log out|"
                      r"imprimi(r)?|print|confirma(r)?|confirm|desactiva(r)?|disable)\b")
EJECUTABLE = re.compile(r"\.(exe|msi|msix|appx|bat|cmd|ps1|vbs|js|jse|wsf|hta|scr|com|pif|reg|lnk|jar|dll|cpl|iso)\b", re.I)
CONSOLA = re.compile(r"\b(cmd|powershell|pwsh|wscript|cscript|mshta|regedit|rundll32|certutil|bitsadmin|msiexec|wt|wsl|reg|schtasks|net user)\b|^\s*(shell|ms-[a-z-]+|file|javascript|vbscript|data):", re.I)
TECLAS = {"ctrl", "alt", "shift", "enter", "tab", "esc", "supr", "retroceso", "espacio", "inicio", "fin", "repag", "avpag", "arriba", "abajo", "izquierda", "derecha",
          *("f%d" % i for i in range(1, 13)), *"abcdefghijklmnopqrstuvwxyz0123456789"}
TECLAS_NO = {("alt", "ctrl", "supr"), ("ctrl", "esc", "shift"), ("alt", "tab"), ("alt", "esc")}
TECLAS_PERMISO = {("alt", "f4"), ("ctrl", "enter"), ("ctrl", "f4"), ("ctrl", "p"), ("shift", "supr"), ("ctrl", "w"), ("ctrl", "shift", "enter")}
NAVEGADORES = {"msedge", "chrome", "firefox", "opera", "brave"}


class Prohibido(Exception):
    """Mensaje que se puede enseñar tal cual."""


def llano(s):
    s = unicodedata.normalize("NFD", (s or "").lower())
    return re.sub(r"[^a-z0-9]+", " ", "".join(c for c in s if not unicodedata.combining(c))).strip()


def ventana(programa, titulo):
    """Lanza Prohibido si en esta ventana no se puede ni mirar ni tocar."""
    if CONFIDENCIALES.search(llano(titulo)) or CONFIDENCIALES.search(llano(programa)):
        raise Prohibido("Ese programa lleva datos confidenciales y no lo miro.")
    if programa.lower().removesuffix(".exe") in PROHIBIDOS or VENTANAS_PROHIBIDAS.match(llano(titulo)):
        raise Prohibido("Ahí no entro: es una ventana del sistema, de comandos o de contraseñas.")


def programa_para_abrir(nombre):
    if NOMBRES_PROHIBIDOS.search(llano(nombre)) or llano(nombre) in PROHIBIDOS:
        raise Prohibido("Ese programa no lo abro: sirve para administrar el equipo o guarda contraseñas.")


def direccion(url):
    url = (url or "").strip()
    if not re.match(r"^[a-z][a-z0-9+.-]*:", url, re.I):
        url = "https://" + url
    if not re.match(r"^https?://[^\s/@\\]+(/\S*)?$", url, re.I) or EJECUTABLE.search(url.split("?")[0].split("//", 1)[1].partition("/")[2]):
        raise Prohibido("Esa dirección no la abro.")
    return url


def teclas(texto):
    """'Ctrl + S' → ('ctrl', 's')"""
    otras = {"control": "ctrl", "mayus": "shift", "mayusculas": "shift", "intro": "enter", "return": "enter", "delete": "supr", "del": "supr", "suprimir": "supr", "backspace": "retroceso", "escape": "esc",
             "space": "espacio", "home": "inicio", "end": "fin", "pageup": "repag", "pagedown": "avpag", "up": "arriba", "down": "abajo", "left": "izquierda", "right": "derecha"}
    t = tuple(otras.get(x, x) for x in (llano(p) for p in (texto or "").split("+")))
    if not 1 <= len(t) <= 3 or any(x not in TECLAS for x in t) or any(x not in ("ctrl", "alt", "shift") for x in t[:-1]) or t[-1] in ("ctrl", "alt", "shift"):
        raise Prohibido("Esa combinación de teclas no la uso.")
    if tuple(sorted(t)) in {tuple(sorted(x)) for x in TECLAS_NO}:
        raise Prohibido("Esa combinación de teclas no la uso.")
    return t


def permiso(paso, programa, titulo, control=None):
    """'' si el paso es libre; si no, la frase para pedir permiso. Lanza Prohibido si no se puede.
    control: {'tipo','nombre','clave','ayuda'} de lo que hay debajo, o None si no se sabe."""
    ventana(programa, titulo)
    prog, tit, a = programa.lower().removesuffix(".exe"), llano(titulo), paso.get("a")
    nombre = (control or {}).get("nombre", "")
    mensajes = bool(MENSAJES.search(tit) or MENSAJES.search(llano(prog)))
    if a in ("clic", "doble", "derecho"):
        if a == "derecho":
            return ""
        if EJECUTABLE.search(nombre):
            return "Abrir «%s», que es un programa" % nombre[:80]
        if DELICADO.search(llano(nombre + " " + (control or {}).get("ayuda", ""))[:200]) and (control or {}).get("tipo") not in ("Edit", "Document", "Text"):
            return "Pulsar «%s»" % nombre[:80]
        if prog == "systemsettings":
            return "Cambiar un ajuste de Windows: «%s»" % (nombre[:80] or "sin nombre")
        if not nombre and (control or {}).get("tipo") not in ("Edit", "Document"):
            return "Pulsar un botón que no tiene nombre"
        return "Pulsar algo que la IA considera delicado: «%s»" % nombre[:80] if paso.get("delicado") else ""
    if a == "escribir":
        texto = str(paso.get("texto", ""))
        if (control or {}).get("clave"):
            raise Prohibido("Las contraseñas las escribes tú.")
        if prog == "explorer" and (CONSOLA.search(texto) or EJECUTABLE.search(texto)):
            raise Prohibido("Eso ejecutaría algo en el equipo y no lo escribo.")
        if prog in NAVEGADORES and re.match(r"\s*(javascript|data|file|edge|chrome|about|view-source):", texto, re.I):
            raise Prohibido("Eso no lo escribo en el navegador.")
        if (paso.get("enter") or "\n" in texto) and mensajes:
            return "Enviar este mensaje: «%s»" % texto[:300]
        return "Escribir «%s»" % texto[:300] if paso.get("delicado") else ""
    if a == "teclas":
        t = teclas(paso.get("teclas"))
        orden = tuple(sorted(t))
        if orden in {tuple(sorted(x)) for x in TECLAS_PERMISO}:
            return "Pulsar %s en «%s»" % ("+".join(t), titulo[:60])
        if t == ("enter",) and mensajes:
            return "Pulsar Intro en «%s», que puede enviar el mensaje" % titulo[:60]
        if t[-1] in ("enter", "espacio") and DELICADO.search(llano(nombre)) and (control or {}).get("tipo") not in ("Edit", "Document"):
            return "Pulsar «%s»" % nombre[:80]
        if t[-1] == "supr" and prog == "explorer":
            return "Borrar lo que está seleccionado en «%s»" % titulo[:60]
        return "Pulsar %s" % "+".join(t) if paso.get("delicado") else ""
    if a in ("desplazar", "esperar", "ventana", "abrir", "web"):
        return ""
    raise Prohibido("No sé hacer ese paso.")
