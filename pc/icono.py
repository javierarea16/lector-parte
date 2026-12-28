"""Dibuja orion.ico: la llama de la hoguera con las tres estrellas del cinturón de Orión."""
from PIL import Image, ImageDraw, ImageFilter

T = 512


def llama(d, h, an, color):
    """Una lengua de fuego con curvas de Bézier, desde la base hasta la punta."""
    x, y = T / 2, T * .92
    curvas = [((x, y), (x - an * 1.5, y), (x - an * 1.35, y - h * .45), (x - an * .35, y - h * .62)), ((x - an * .35, y - h * .62), (x + an * .1, y - h * .74), (x + an * .12, y - h * .86), (x + an * .05, y - h)),
              ((x + an * .05, y - h), (x + an * .55, y - h * .78), (x + an * 1.55, y - h * .5), (x + an * 1.15, y - h * .18)), ((x + an * 1.15, y - h * .18), (x + an * .95, y), (x + an * .4, y), (x, y))]
    d.polygon([tuple(sum(c * p[k] for c, p in zip(((1 - u) ** 3, 3 * u * (1 - u) ** 2, 3 * u * u * (1 - u), u ** 3), q)) for k in (0, 1)) for q in curvas for u in (i / 40 for i in range(40))], fill=color)


im = Image.new("RGBA", (T, T), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
d.rounded_rectangle((4, 4, T - 4, T - 4), 112, fill=(12, 3, 3, 255))
brillo = Image.new("RGBA", (T, T), (0, 0, 0, 0))
llama(ImageDraw.Draw(brillo), T * .62, T * .22, (255, 74, 20, 200))
im = Image.alpha_composite(im, brillo.resize((128, 128)).filter(ImageFilter.GaussianBlur(10)).resize((T, T)))
d = ImageDraw.Draw(im)
for h, an, c in ((.62, .20, (255, 74, 20, 255)), (.43, .135, (255, 160, 60, 255)), (.25, .075, (255, 240, 210, 255))):
    llama(d, T * h, T * an, c)
for x, y, c in ((.27, .23, (58, 134, 255)), (.5, .17, (255, 170, 90)), (.73, .11, (32, 214, 150))):
    x, y, r, m = x * T, y * T, T * .082, T * .016
    d.polygon([(x, y - r), (x + m, y - m), (x + r, y), (x + m, y + m), (x, y + r), (x - m, y + m), (x - r, y), (x - m, y - m)], fill=c)
im.save("orion.ico", sizes=[(s, s) for s in (16, 32, 48, 64, 128, 256)])
im.resize((192, 192)).save("ia/icono-192.png")
im.resize((180, 180)).save("ia/icono-180.png")
