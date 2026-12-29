"""Corta la imagen de los cinco sentados en capas: python hoguera.py campamento.png local.png SALIDA
Cada personaje va en su capa para moverlo por separado; delante, los troncos y las piedras; la llama, aparte. Sin logos ni portátil."""
import sys
from pathlib import Path

import cv2
import numpy as np

S = Path(sys.argv[3])
S.mkdir(parents=True, exist_ok=True)
I = cv2.imread(sys.argv[1]).astype(np.float32) / 255
H, W = I.shape[:2]
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)


def poli(p, blando=1.2):
    m = np.zeros((H, W), np.uint8)
    cv2.fillPoly(m, [np.array(p, np.int32)], 255, cv2.LINE_AA)
    return cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), blando)


def suave(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def parche(im, mal, r=5):
    return cv2.inpaint((im * 255).astype(np.uint8), (mal * 255).astype(np.uint8), r, cv2.INPAINT_TELEA).astype(np.float32) / 255


def clona(im, donde, dx, dy, blando=4):
    """Tapa una zona con otra de la misma imagen, igualando la luz."""
    m = cv2.GaussianBlur(poli(donde), (0, 0), blando)[..., None]
    otro = np.roll(im, (dy, dx), (0, 1))
    b = lambda q: cv2.GaussianBlur(q, (0, 0), 14)
    luz = parche(im, (cv2.dilate(poli(donde), np.ones((5, 5))) > .1).astype(np.float32), 9)
    fino = otro / (b(otro) + .02)
    return im * (1 - m) + np.clip(b(luz) * fino, 0, 1) * m


# ---- fuera el logo del hombro
logo = [(398, 405), (415, 398), (448, 405), (462, 432), (452, 462), (425, 470), (402, 456), (393, 430)]
I = clona(I, logo, -8, -78, 3)
verde = suave(.02, .10, I[..., 1] - np.maximum(I[..., 2], I[..., 0])) * poli([(370, 380), (480, 380), (490, 500), (370, 500)], 6)
I = I * (1 - verde[..., None]) + (I.mean(2, keepdims=True) * np.array([.62, .92, 1.35])) * verde[..., None]

# ---- fuera el portátil: en su sitio, la caja de herramientas de la lámina del Artesano
portatil = [(1283, 507), (1410, 490), (1424, 505), (1462, 598), (1534, 606), (1524, 626), (1455, 630), (1330, 634)]
mano = poli([(1444, 602), (1447, 572), (1466, 556), (1520, 552), (1550, 575), (1545, 603), (1530, 606), (1505, 599), (1497, 607), (1470, 603)], 1)[..., None]
antes = I.copy()
m = cv2.GaussianBlur(cv2.dilate(poli(portatil), np.ones((9, 9))), (0, 0), 2)[..., None]
verde = suave(.01, .07, I[..., 1] - I[..., 0])[..., None] * poli([(1270, 480), (1560, 480), (1560, 650), (1270, 650)], 5)[..., None]
I = I * (1 - verde) + I.max(2, keepdims=True) * np.array([.16, .36, .62]) * .55 * verde
I = I * (1 - m) + np.array([.012, .02, .034]) * m
regazo = [(1440, 596), (1534, 600), (1528, 632), (1330, 640), (1325, 622), (1440, 618)]
r = cv2.GaussianBlur(poli(regazo), (0, 0), 3)[..., None]
I = I * (1 - r) + np.roll(antes, (-46, 0), (0, 1)) * r * .9
L = cv2.imread(sys.argv[2]).astype(np.float32) / 255
c = L[722:797, 1216:1316]
c = cv2.resize(c, None, fx=1.86, fy=1.86, interpolation=cv2.INTER_LANCZOS4)
c = np.clip(c + .9 * (c - cv2.GaussianBlur(c, (0, 0), 1.6)), 0, 1)
g = cv2.GaussianBlur(c.max(2), (0, 0), 1)
k = cv2.morphologyEx((g > .13).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((25, 25)))
n, l, st, _ = cv2.connectedComponentsWithStats(k)
k = cv2.GaussianBlur((l == 1 + np.argmax(st[1:, 4])).astype(np.float32), (0, 0), 1.1)[..., None]
h, w = c.shape[:2]
x0, y0 = 1296, 506
luz = np.linspace(1.25, .62, w)[None, :, None] * np.array([.62, .84, 1.12])
z = I[y0:y0 + h, x0:x0 + w]
I[y0:y0 + h, x0:x0 + w] = z * (1 - k) + np.clip(c * luz, 0, 1) * k
I = I * (1 - mano) + np.clip(antes * np.array([.9, .9, 1.05]), 0, 1) * mano

v = poli([(1290, 480), (1560, 480), (1560, 660), (1290, 660)], 3)
I[..., 1] = np.where((v > .5) & (I[..., 1] > I[..., 2] * .80), I[..., 2] * .72, I[..., 1])                 # ni rastro del verde de la pantalla

# ---- la llama: lo que arde, por color
R, G, B = I[..., 2], I[..., 1], I[..., 0]
zona = poli([(560, 780), (560, 700), (640, 560), (780, 440), (930, 440), (1000, 560), (1080, 740), (1080, 870), (480, 870), (480, 760)], 8)
arde = suave(.42, .80, R) * suave(.20, .46, G) * suave(.18, .40, R - B * .6) * zona
arde *= 1 - poli([(690, 440), (790, 440), (790, 505), (740, 555), (690, 560)], 3) - poli([(885, 455), (1000, 455), (1000, 550), (930, 550), (885, 505)], 3)
arde = np.clip(cv2.GaussianBlur(arde, (0, 0), .8) * 1.15, 0, 1)
quema = (cv2.dilate(arde, np.ones((9, 9))) > .10).astype(np.float32)

LENA = [[(588, 838), (640, 790), (806, 662), (846, 666), (852, 690), (800, 730), (650, 848)], [(900, 682), (925, 682), (1000, 740), (1062, 795), (1066, 832), (1036, 840), (900, 730)],
        [(706, 800), (745, 778), (800, 782), (866, 812), (874, 852), (860, 866), (712, 864)], [(870, 826), (900, 800), (960, 796), (1015, 822), (1026, 858), (1010, 866), (872, 862)], [(650, 826), (690, 814), (715, 822), (712, 856), (655, 852)],
        [(524, 800), (540, 768), (600, 751), (650, 760), (664, 780), (590, 834), (530, 836)], [(1040, 772), (1100, 760), (1148, 790), (1170, 832), (1150, 842), (1066, 838), (1062, 795)]]
lena = np.max([poli(p, 1.5) for p in LENA], 0)
suelo = suave(806, 838, Y + 14 * np.sin(X * .021)) * suave(330, 560, X) * suave(1330, 1130, X)
piedras = np.max([poli(p, 1.2) for p in ([(0, 800), (10, 760), (60, 692), (130, 677), (215, 700), (262, 735), (294, 790), (300, 850), (150, 900), (0, 900)], [(165, 860), (230, 806), (300, 791), (400, 806), (452, 850), (460, 900), (160, 920)],
                                              [(1445, 800), (1465, 740), (1520, 680), (1560, 671), (1650, 684), (1672, 700), (1672, 900), (1440, 860)], [(1190, 890), (1290, 822), (1370, 792), (1440, 790), (1490, 830), (1500, 900)])], 0)
atras = np.max([poli(p, 2) for p in ([(415, 705), (460, 694), (510, 702), (560, 745), (545, 812), (440, 812), (425, 760)], [(1090, 742), (1130, 700), (1180, 682), (1240, 700), (1280, 760), (1278, 812), (1160, 815), (1090, 770)])], 0)
delante = np.clip(np.maximum.reduce([lena * (1 - arde * .92), suelo * (1 - arde), piedras]), 0, 1)

QUIEN = {
    "orion": [(612, 392), (640, 340), (690, 330), (688, 200), (760, 185), (850, 205), (930, 185), (1000, 215), (1000, 330), (1040, 392), (1070, 470), (1066, 560), (1100, 615), (1100, 700), (1080, 800), (600, 800), (636, 690), (618, 560), (614, 510), (586, 490)],
    "chatgpt": [(322, 440), (375, 340), (374, 290), (420, 250), (530, 262), (596, 285), (596, 345), (585, 405), (562, 450), (612, 508), (617, 545), (642, 690), (640, 770), (430, 800), (380, 640), (340, 600), (400, 480), (330, 480)],
    "gemini": [(1030, 480), (1040, 280), (1100, 245), (1200, 245), (1250, 320), (1390, 300), (1390, 480), (1330, 520), (1330, 760), (1270, 810), (1070, 760), (1098, 620), (1064, 560)],
    "claude": [(0, 780), (0, 420), (60, 330), (95, 215), (200, 215), (235, 235), (310, 240), (306, 335), (296, 385), (268, 440), (300, 452), (335, 482), (372, 452), (410, 466), (408, 482), (352, 588), (386, 608), (428, 720), (430, 762), (490, 792), (486, 825), (300, 840)],
    "local": [(1364, 380), (1370, 300), (1440, 300), (1520, 270), (1640, 315), (1640, 350), (1672, 390), (1672, 840), (1220, 840), (1222, 800), (1282, 745), (1300, 650), (1322, 630), (1290, 560), (1290, 500), (1390, 495)]}
MIAS = {k: poli(p, 1.5) for k, p in QUIEN.items()}
fondo = {"orion": ("chatgpt", "gemini"), "chatgpt": ("claude",), "gemini": ("local",), "claude": (), "local": ()}
base = np.minimum(parche(np.clip(I, 0, 1), quema, 7), .55)
qs = cv2.GaussianBlur(cv2.dilate(quema, np.ones((7, 7))), (0, 0), 5)[..., None]
tela = I * (1 - quema[..., None]) + base * quema[..., None]
grano = cv2.GaussianBlur(np.random.default_rng(3).normal(0, 1, (H, W)).astype(np.float32), (0, 0), 1.6, sigmaY=7)[..., None]
tela = cv2.GaussianBlur(tela, (0, 0), 16) * np.array([.42, .46, .52]) * (1 + grano * 1.6)                 # donde estaba la llama, tela a oscuras
base = I * (1 - qs) + np.clip(tela, 0, 1) * qs
luzp = I.max(2)
CAJAS = {}
for k, m in MIAS.items():
    im = base.copy()
    for o in fondo[k]:                                                    # por debajo del vecino se alarga un poco, para que al moverse no quede hueco
        t = MIAS[o] * m
        im = np.where((t > .02)[..., None], parche(np.clip(base, 0, 1), ((MIAS[o] > .02) & (m > .02)).astype(np.float32), 5) * .8, im)
        m = np.where(MIAS[o] > .5, np.minimum(m, suave(26, 6, cv2.distanceTransform((MIAS[o] > .5).astype(np.uint8), cv2.DIST_L2, 5))), m)
    # el contorno contra el negro: lo que no tiene luz es transparente, menos por dentro
    lleno = cv2.morphologyEx((cv2.GaussianBlur(im.max(2), (0, 0), 1.2) > .085).astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21)))
    n, l, st, _ = cv2.connectedComponentsWithStats(((lleno > 0) & (m > .3)).astype(np.uint8))
    lleno = np.isin(l, [i for i in range(1, n) if st[i, 4] > 160]).astype(np.uint8)
    dentro = cv2.GaussianBlur(cv2.erode(lleno, np.ones((5, 5))).astype(np.float32), (0, 0), 2.0)
    a = m * np.maximum(dentro, suave(.03, .15, im.max(2)) * cv2.GaussianBlur(cv2.dilate(lleno, np.ones((5, 5))).astype(np.float32), (0, 0), 1.5))
    if k == "gemini":
        esf = poli([(1230, 330), (1370, 325), (1378, 470), (1345, 462), (1300, 468), (1240, 440)], 4)
        a = np.maximum(a, esf * np.clip(im.max(2) * 1.6, 0, 1))
    a *= 1 - np.clip(piedras * .0 + 0, 0, 1)
    ys, xs = np.where(a > .01)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    CAJAS[k] = (x0, y0, x1, y1)
    cv2.imwrite(str(S / f"{k}.png"), (np.dstack([np.clip(im, 0, 1), a])[y0:y1, x0:x1] * 255).astype(np.uint8))
fr = np.clip(I * (1 - .0 * arde[..., None]), 0, 1)
cv2.imwrite(str(S / "delante.png"), (np.dstack([fr, delante])[640:H] * 255).astype(np.uint8))
cv2.imwrite(str(S / "atras.png"), (np.dstack([base, atras * .999])[660:830] * 255).astype(np.uint8))
f0 = np.clip(I * arde[..., None], 0, 1)
tapa = (cv2.dilate(lena, np.ones((9, 9))) * (Y < 815) > .1)                 # detrás de los troncos la llama sigue: al moverse no deja huecos
f0 = np.where(tapa[..., None], cv2.GaussianBlur(parche(f0, tapa.astype(np.float32), 9), (0, 0), 3), f0)
cv2.imwrite(str(S / "llama.png"), (f0[430:870, 560:1090] * 255).astype(np.uint8))
print({k: tuple(int(v) for v in c) for k, c in CAJAS.items()})

# ---- para mirar: compuesto sin llama y con ella
v = np.zeros_like(I) + np.array([.10, .05, .05]) * float(len(sys.argv) > 4)
at = atras[..., None]
for k in ("orion", "chatgpt", "gemini", None, "claude", "local"):
    if k is None:
        v = v * (1 - at) + base * at
        continue
    x0, y0, x1, y1 = CAJAS[k]
    q = cv2.imread(str(S / f"{k}.png"), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    v[y0:y1, x0:x1] = v[y0:y1, x0:x1] * (1 - q[..., 3:]) + q[..., :3] * q[..., 3:]
v = v * (1 - delante[..., None]) + I * delante[..., None]
cv2.imwrite(str(S / "ver_sin.png"), (np.clip(v, 0, 1) * 255).astype(np.uint8))
