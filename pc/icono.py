"""orion.ico y los iconos de la página, a partir del dibujo que eligió Javier (ia/logo/icono.webp)."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance

BASE = Image.open(Path(__file__).resolve().parent.parent / "ia" / "logo" / "icono.webp").convert("RGB")


def icono(n):
    """En pequeño una cabra negra sobre negro no se ve: ahí va solo la cabeza, más cerca y con más luz."""
    chico = n <= 64
    im = BASE.crop((90, 15, 550, 475)) if chico else BASE
    if chico:
        k = 1.9 if n <= 32 else 1.6
        im = ImageEnhance.Color(im.point([min(255, round(255 * (i / 255) ** (1 / k) * 1.02)) for i in range(256)] * 3)).enhance(1.5)
        im = ImageEnhance.Contrast(im).enhance(1.45 if n <= 32 else 1.25)
    im = im.resize((n * 4, n * 4), Image.LANCZOS)
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), n * 4 * .19, fill=255)
    im.putalpha(m)
    return im.resize((n, n), Image.LANCZOS)


if __name__ == "__main__":
    t = [icono(n) for n in (256, 128, 64, 48, 32, 24, 16)]
    t[0].save("orion.ico", sizes=[i.size for i in t], append_images=t[1:])
    icono(192).save("ia/icono-192.png")
    BASE.resize((180, 180), Image.LANCZOS).save("ia/icono-180.png")       # el iPhone redondea él las esquinas
