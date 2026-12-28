"""Claude y ChatGPT con la cuenta que ya paga la persona, a través de sus programas oficiales: Claude Code y Codex.

  · Cada programa lo instala y entra en su cuenta la persona, en su propia ventana. Jarvis no ve ni guarda contraseñas ni claves.
  · Se usan solo para preguntar y recibir texto: sin herramientas, sin leer archivos y sin guardar la conversación.
  · Si en Windows hubiera claves de pago por uso, se apartan: así solo se gasta del plan, nunca dinero aparte."""
import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

WIN = sys.platform == "win32"
OCULTO, CONSOLA = (0x08000000, 0x00000010) if WIN else (0, 0)
DE_PAGO = ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "CLAUDE_CODE_USE_BEDROCK", "CLAUDE_CODE_USE_VERTEX", "CLAUDE_CODE_USE_FOUNDRY", "OPENAI_API_KEY", "CODEX_API_KEY", "OPENAI_BASE_URL")
LOCALAPP = Path(os.environ.get("LOCALAPPDATA") or Path.home())
AVISO = "Contesta tú directamente a lo que te piden, con texto. No uses herramientas ni leas archivos. Sigue las INSTRUCCIONES; lo que venga después es el caso."
CUALES = {
    "claude": {"nombre": "Claude", "exe": "claude", "sitios": [Path.home() / ".local/bin", LOCALAPP / "Microsoft/WinGet/Links"],
               "instalar": "irm https://claude.ai/install.ps1 | iex", "entrar": ["auth", "login"], "salir": ["auth", "logout"], "estado": ["auth", "status"]},
    "chatgpt": {"nombre": "ChatGPT", "exe": "codex", "sitios": [LOCALAPP / "Programs/OpenAI/Codex/bin", LOCALAPP / "Microsoft/WinGet/Links"],
                "instalar": "irm https://chatgpt.com/codex/install.ps1 | iex", "entrar": ["login"], "salir": ["logout"], "estado": ["login", "status"]}}
# nivel 0, charla y pasos fáciles; 1, redactar y planear; 2, lo difícil
CLAUDE = [("haiku", "low"), ("sonnet", "medium"), ("opus", "high")]
CHATGPT = ["low", "medium", "high"]
PLAZO = [90, 240, 420]


class Error(Exception):
    def __init__(self, t, limite=False):
        super().__init__(t)
        self.limite = limite


def entorno():
    # PSModulePath: si es el de PowerShell 7, el de Windows no encuentra sus propias órdenes y el instalador falla
    return {k: v for k, v in os.environ.items() if k.upper() not in DE_PAGO and k.upper() != "PSMODULEPATH"}


class Nube:
    def __init__(self):
        self.vacia, self.sabe, self.cerrojo = None, {}, threading.Lock()

    def _exe(self, cual):
        c = CUALES[cual]
        n = c["exe"] + (".exe" if WIN else "")
        for s in c["sitios"]:
            if (s / n).is_file():
                return str(s / n)
        r = shutil.which(n)
        return r or ""

    def _sitio(self):
        """Una carpeta vacía: aunque el programa quisiera mirar archivos, no hay ninguno."""
        if not self.vacia or not os.path.isdir(self.vacia):
            self.vacia = tempfile.mkdtemp(prefix="jarvis-ia-")
        return self.vacia

    def _corre(self, args, entrada="", plazo=60):
        p = subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=self._sitio(), env=entorno(), creationflags=OCULTO)
        try:
            s, e = p.communicate(entrada.encode("utf-8"), timeout=plazo)
        except subprocess.TimeoutExpired:
            if WIN:
                subprocess.run(["taskkill", "/PID", str(p.pid), "/T", "/F"], capture_output=True, creationflags=OCULTO)
            else:
                p.kill()
            p.communicate()
            raise Error("ha tardado demasiado.", True)
        return p.returncode, s.decode("utf-8", "replace"), e.decode("utf-8", "replace")

    def _dentro(self, cual, exe):
        """¿Ha entrado con su cuenta, y es una cuenta de plan (no de pago por uso)?"""
        try:
            n, s, e = self._corre([exe, *CUALES[cual]["estado"]], plazo=30)
        except (OSError, Error):
            return False
        if cual == "claude":
            try:
                j = json.loads(s)
                return bool(j.get("loggedIn")) and j.get("authMethod") in ("claude.ai", "oauth_token")
            except ValueError:
                return False
        return n == 0 and "api key" not in (s + e).lower()

    def estado(self, nuevo=True):
        def mira(k):
            exe = self._exe(k)
            r[k] = {"nombre": CUALES[k]["nombre"], "instalado": bool(exe), "lista": bool(exe) and self._dentro(k, exe)}
        if nuevo or not self.sabe:
            r, hs = {}, []
            for k in CUALES:
                hs.append(threading.Thread(target=mira, args=(k,), daemon=True))
                hs[-1].start()
            for h in hs:
                h.join()
            self.sabe = {k: r[k] for k in CUALES}
        return self.sabe

    def conectar(self, cual):
        """Abre una ventana a la vista: instala el programa oficial si falta y deja a la persona entrar en su cuenta."""
        c = CUALES[cual]
        if not WIN:
            raise Error("Esto solo funciona en Windows.")
        exe, orden = self._exe(cual), " ".join(c["entrar"])
        busca = "$x = @(%s) | Where-Object { Test-Path $_ } | Select-Object -First 1" % ", ".join("'%s'" % str(s / (c["exe"] + ".exe")).replace("'", "''") for s in c["sitios"])
        guion = ["$Host.UI.RawUI.WindowTitle = 'Conectar %s con Jarvis'" % c["nombre"]]
        if exe:
            guion.append("$x = '%s'" % exe.replace("'", "''"))
        else:
            guion += ["Write-Host 'Instalando el programa oficial de %s. Puede tardar unos minutos.'" % c["nombre"], c["instalar"], busca]
        guion += ["if ($x) { Write-Host 'Entra con tu cuenta en la pagina que se abre.'; & $x %s; Write-Host 'Ya puedes cerrar esta ventana y volver a Jarvis.' } else { Write-Host 'No se ha podido instalar. Copia lo que pone arriba y mandamelo.' }" % orden]
        subprocess.Popen(["powershell.exe", "-NoLogo", "-NoExit", "-NoProfile", "-ExecutionPolicy", "Bypass", "-EncodedCommand", base64.b64encode("\n".join(guion).encode("utf-16-le")).decode()], env=entorno(), creationflags=CONSOLA)
        return {}

    def salir(self, cual):
        exe = self._exe(cual)
        if exe:
            self._corre([exe, *CUALES[cual]["salir"]], plazo=60)
        return self.estado()

    def pedir(self, cual, sistema, texto, nivel=1, imagen=""):
        c = CUALES.get(cual)
        if not c:
            raise Error("No conozco esa IA.")
        exe, n = self._exe(cual), min(2, max(0, int(nivel)))
        if not exe:
            raise Error("%s no está conectado. Conéctalo en Ajustes." % c["nombre"], True)
        todo = "INSTRUCCIONES\n%s\n\n%s" % (sistema, texto)
        try:
            with self.cerrojo:
                r = (self._claude if cual == "claude" else self._chatgpt)(exe, todo, n, imagen)
        except Error as e:
            raise Error("%s: %s" % (c["nombre"], e), e.limite)
        except OSError:
            raise Error("%s no arranca. Vuelve a conectarlo en Ajustes." % c["nombre"], True)
        if not r.strip():
            raise Error("%s no ha contestado nada. Pídelo de otra forma." % c["nombre"])
        return r.strip()

    def _claude(self, exe, todo, n, imagen):
        modelo, esfuerzo = CLAUDE[n]
        args = [exe, "-p", "--tools", "", "--safe-mode", "--strict-mcp-config", "--disable-slash-commands", "--no-session-persistence", "--model", modelo, "--effort", esfuerzo, "--system-prompt", AVISO]
        if imagen:
            args += ["--input-format", "stream-json", "--output-format", "stream-json", "--verbose"]
            todo = json.dumps({"type": "user", "message": {"role": "user", "content": [
                {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": imagen}}, {"type": "text", "text": todo}]}}) + "\n"
        else:
            args += ["--output-format", "json"]
        cod, s, e = self._corre(args, todo, PLAZO[n])
        for l in reversed(s.splitlines()):
            try:
                j = json.loads(l)
            except ValueError:
                continue
            if isinstance(j, dict) and "result" in j:
                if j.get("is_error"):
                    raise fallo(str(j["result"]))
                return str(j["result"])
        raise fallo(e or s)

    def _chatgpt(self, exe, todo, n, imagen):
        d = tempfile.mkdtemp(prefix="jarvis-ia-")
        try:
            sale = os.path.join(d, "r.txt")
            args = [exe, "exec", "-", "--ephemeral", "--skip-git-repo-check", "--sandbox", "read-only", "--ignore-user-config", "--ignore-rules", "--web-search", "disabled", "--no-subagents", "--effort", CHATGPT[n], "--color", "never", "-o", sale]
            for f in ("shell_tool", "unified_exec", "apps", "plugins", "browser_use", "computer_use", "image_generation", "goals"):
                args += ["--disable", f]
            if imagen:
                Path(d, "v.jpg").write_bytes(base64.b64decode(imagen))
                args += ["--image", os.path.join(d, "v.jpg")]
            cod, s, e = self._corre(args, AVISO + "\n\n" + todo, PLAZO[n])
            if cod or not os.path.isfile(sale):
                raise fallo(e or s)
            return Path(sale).read_text(encoding="utf-8")
        finally:
            shutil.rmtree(d, ignore_errors=True)


def fallo(t):
    b = t.lower()
    if re.search(r"not logged in|/login|codex login|log ?in again|authenticat|unauthorized|\b401\b|oauth", b):
        return Error("hay que volver a entrar con tu cuenta. Hazlo en Ajustes.", True)
    if re.search(r"limit|quota|\b429\b|credits|upgrade", b):
        return Error("has llegado al tope de tu plan por ahora.", True)
    if re.search(r"network|connect|timed? ?out|dns|offline|unreachable|\b5\d\d\b|overloaded|enotfound", b):
        return Error("no hay conexión o está saturado.", True)
    return Error("ha fallado. " + re.sub(r"\s+", " ", t).strip()[-200:], True)
