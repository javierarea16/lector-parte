"""Leer lo escaneado: el lector de textos de imágenes que ya trae Windows (sin internet). Solo Windows."""
import asyncio
import io
import sys

IMAGENES = {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff", ".webp"}
MAX_PAGINAS = 200


def puede():
    if sys.platform != "win32":
        return False
    try:
        return _motor() is not None
    except Exception:
        return False


def _motor():
    from winrt.windows.globalization import Language
    from winrt.windows.media.ocr import OcrEngine
    es = Language("es-ES")
    return OcrEngine.try_create_from_language(es) if OcrEngine.is_language_supported(es) else OcrEngine.try_create_from_user_profile_languages()


async def _lee(im):
    from winrt.windows.graphics.imaging import BitmapPixelFormat, SoftwareBitmap
    from winrt.windows.storage.streams import DataWriter
    w = DataWriter()
    w.write_bytes(im.tobytes("raw", "BGRA"))
    b = SoftwareBitmap.create_copy_from_buffer(w.detach_buffer(), BitmapPixelFormat.BGRA8, im.width, im.height)
    r = await _motor().recognize_async(b)
    return "\n".join(x.text for x in r.lines)


def imagen(im):
    """Imagen de PIL → texto."""
    from PIL import Image, ImageOps
    im = ImageOps.exif_transpose(im).convert("RGBA")
    k = min(2600 / max(im.size), 2.0 if max(im.size) < 1300 else 1)          # muy pequeña no se lee; muy grande no la admite
    if abs(k - 1) > .02:
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
    return asyncio.run(_lee(im))


def archivo(p):
    from PIL import Image
    with Image.open(p) as im:
        return imagen(im)


def pdf(paginas):
    """Páginas de pypdf → [(«pág. 3», texto)]. Un escaneado lleva una imagen por página."""
    out = []
    for i, pg in enumerate(paginas):
        if i >= MAX_PAGINAS:
            break
        t = pg.extract_text() or ""
        if len(t.strip()) < 20:
            l = []
            for x in pg.images:
                try:
                    from PIL import Image
                    im = x.image or Image.open(io.BytesIO(x.data))
                    if im.width * im.height > 40_000:                # ni iconos ni sellos sueltos
                        l.append(imagen(im.rotate(-(pg.rotation or 0), expand=True) if pg.rotation else im))
                except Exception:
                    pass
            t = "\n".join(l) or t
        out.append(("pág. %d" % (i + 1), t))
    return out
