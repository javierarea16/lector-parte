"""Dibuja jarvis.ico: la esfera de puntos y líneas."""
import math

from PIL import Image, ImageDraw, ImageFilter

N, T = 90, 512
P = []
for i in range(N):
    y = 1 - 2 * (i + .5) / N
    r, a = math.sqrt(1 - y * y), i * 2.39996
    P.append((math.cos(a) * r, y, math.sin(a) * r))
im = Image.new("RGBA", (T, T), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
d.ellipse((6, 6, T - 6, T - 6), fill=(2, 8, 14, 255))
xy = [(T / 2 + x * T * .4, T / 2 + y * T * .4) for x, y, _ in P]
for i, p in enumerate(P):
    for j in sorted(range(N), key=lambda j: math.dist(p, P[j]))[1:6]:
        d.line((*xy[i], *xy[j]), fill=(57, 198, 255, int(90 + 80 * (p[2] + 1))), width=4)
for (x, y), p in zip(xy, P):
    r = 4 + 3 * (p[2] + 1)
    d.ellipse((x - r, y - r, x + r, y + r), fill=(200, 243, 255, 255))
im = Image.alpha_composite(im.filter(ImageFilter.GaussianBlur(9)), im)
im.save("jarvis.ico", sizes=[(s, s) for s in (16, 32, 48, 64, 128, 256)])
