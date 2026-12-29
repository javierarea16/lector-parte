"""Orión de guardia en casa: que se abra al encender el PC y que el PC no se duerma mientras esté enchufado.

Las dos cosas las activa la persona en Ajustes y se quitan igual. No cambia el plan de energía de Windows: mientras Orión está abierto y hay corriente,
le va diciendo a Windows que el equipo se está usando. La pantalla se apaga como siempre, y cerrar la tapa lo suspende si Windows lo tiene así."""
import ctypes
import json
import os
import sys
import threading
import time

WIN = sys.platform == "win32"
CLAVE = r"Software\Microsoft\Windows\CurrentVersion\Run"
HACE_FALTA = 0x00000001


class Siempre:
    def __init__(self, fichero, exe="", nombre="Orion"):
        self.fichero, self.exe, self.nombre = fichero, exe, nombre
        try:
            self.despierto = json.loads(fichero.read_text("utf-8")).get("despierto") is True
        except (OSError, ValueError, AttributeError):
            self.despierto = False

    def _abre_solo(self):
        if not WIN or not self.exe:
            return False
        import winreg
        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, CLAVE) as k:
                return winreg.QueryValueEx(k, self.nombre)[0].strip('"').lower() == self.exe.lower()
        except OSError:
            return False

    def _acceso(self):
        """¿Ya lo abre un acceso directo de la carpeta Inicio, puesto a mano? Ese no se toca."""
        try:
            return any("orion" in f.lower() or "orión" in f.lower() for f in os.listdir(os.path.join(os.environ["APPDATA"], r"Microsoft\Windows\Start Menu\Programs\Startup"))) if WIN else False
        except (OSError, KeyError):
            return False

    def estado(self):
        return {"acceso": self._acceso(), "puede": WIN and bool(self.exe), "arranque": self._abre_solo(), "despierto": self.despierto}

    def poner(self, arranque=None, despierto=None):
        if arranque is not None and WIN and self.exe:
            import winreg
            with winreg.CreateKey(winreg.HKEY_CURRENT_USER, CLAVE) as k:
                if arranque:
                    winreg.SetValueEx(k, self.nombre, 0, winreg.REG_SZ, '"%s"' % self.exe)
                else:
                    try:
                        winreg.DeleteValue(k, self.nombre)
                    except FileNotFoundError:
                        pass
        if despierto is not None:
            self.despierto = bool(despierto)
            self.fichero.parent.mkdir(parents=True, exist_ok=True)
            self.fichero.write_text(json.dumps({"despierto": self.despierto}), "utf-8")
            self.avisa()
        return self.estado()

    def enchufado(self):
        class Bateria(ctypes.Structure):
            _fields_ = [("corriente", ctypes.c_ubyte), ("estado", ctypes.c_ubyte), ("tanto", ctypes.c_ubyte), ("ahorro", ctypes.c_ubyte), ("queda", ctypes.c_uint32), ("total", ctypes.c_uint32)]
        b = Bateria()
        return bool(ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(b))) and b.corriente != 0      # 255: no se sabe, un PC de mesa

    def avisa(self):
        if WIN and self.despierto and self.enchufado():
            return bool(ctypes.windll.kernel32.SetThreadExecutionState(HACE_FALTA))
        return False

    def velar(self):
        def bucle():
            while True:
                try:
                    self.avisa()
                except OSError:
                    pass
                time.sleep(50)
        threading.Thread(target=bucle, daemon=True).start()
