"""Corta a cada personaje de pie, en sus cinco vistas, en piezas para que baile: python baile.py LAMINAS SALIDA
Piezas: fondo (capa, pelo y cola), piernas, torso, brazos y cabeza. Las coordenadas son las de cada lámina.
Deja una hoja por personaje (NOMBRE.png) y baile.json con dónde está cada pieza, sus articulaciones y sus medidas."""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

from vistas import VISTAS

L, S = Path(sys.argv[1]), Path(sys.argv[2])
S.mkdir(parents=True, exist_ok=True)
Z = 3
TODO = {
 "orion": dict(de="orion-2", caja=(545, 34, 730, 311), pie=305, capa=True,
  cabeza=[(583, 36), (686, 36), (686, 80), (668, 80), (668, 72), (654, 74), (653, 98), (646, 118), (637, 118), (629, 100), (625, 80), (618, 70), (606, 72), (583, 72)],
  brazoI=[(596, 110), (609, 108), (608, 128), (602, 150), (595, 168), (608, 194), (602, 212), (579, 205), (578, 170), (580, 138), (590, 122)],
  brazoD=[(668, 108), (680, 112), (688, 138), (698, 165), (696, 192), (684, 204), (674, 188), (681, 170), (674, 148), (667, 128)],
  piernaI=[(610, 158), (630, 160), (632, 200), (624, 225), (618, 250), (614, 290), (616, 311), (582, 311), (590, 285), (598, 262), (595, 235), (603, 215), (603, 185)],
  piernaD=[(656, 160), (670, 158), (680, 200), (683, 225), (677, 250), (682, 280), (698, 309), (663, 311), (659, 280), (661, 255), (655, 235), (660, 215), (655, 190)],
  torso=[(612, 74), (625, 78), (652, 76), (664, 80), (668, 110), (662, 138), (669, 160), (662, 200), (656, 240), (645, 268), (633, 252), (630, 200), (624, 178), (606, 162), (610, 140), (610, 110)],
  hu=dict(cuello=(640, 88), hombroI=(604, 110), codoI=(591, 143), manoI=(592, 190), hombroD=(674, 110), codoD=(684, 145), manoD=(688, 180), caderaI=(620, 165), rodillaI=(612, 225), tobilloI=(602, 285), caderaD=(664, 165), rodillaD=(674, 225), tobilloD=(674, 285), pelvis=(641, 160))),
 "claude": dict(de="claude", caja=(505, 26, 662, 281), pie=273, capa=True,
  cabeza=[(526, 28), (624, 28), (624, 69), (608, 69), (602, 62), (592, 72), (588, 85), (583, 103), (574, 103), (570, 85), (566, 70), (556, 66), (545, 70), (526, 70)],
  brazoI=[(541, 104), (553, 99), (553, 112), (546, 130), (542, 150), (550, 174), (546, 189), (528, 181), (526, 155), (528, 130), (536, 118)],
  brazoD=[(603, 103), (613, 104), (619, 118), (628, 132), (631, 155), (630, 176), (616, 190), (608, 173), (614, 158), (613, 138), (607, 122)],
  piernaI=[(554, 158), (568, 162), (567, 195), (563, 215), (559, 228), (555, 250), (559, 268), (556, 278), (527, 277), (533, 262), (543, 245), (545, 228), (541, 212), (548, 198), (549, 175)],
  piernaD=[(588, 162), (604, 162), (608, 195), (614, 212), (608, 232), (616, 255), (632, 272), (629, 278), (601, 277), (597, 262), (601, 250), (599, 232), (591, 215), (591, 195), (588, 180)],
  torso=[(556, 84), (575, 88), (600, 84), (603, 110), (598, 130), (601, 142), (608, 160), (606, 172), (610, 200), (600, 190), (584, 214), (572, 226), (566, 212), (566, 198), (560, 190), (560, 165), (549, 160), (553, 140), (558, 130), (555, 110)],
  hu=dict(cuello=(579, 80), hombroI=(546, 105), codoI=(537, 127), manoI=(538, 172), hombroD=(609, 105), codoD=(620, 127), manoD=(620, 172), caderaI=(560, 162), rodillaI=(552, 204), tobilloI=(547, 252), caderaD=(596, 162), rodillaD=(602, 206), tobilloD=(608, 252), pelvis=(579, 145))),
 "chatgpt": dict(de="chatgpt", caja=(516, 28, 658, 265), pie=257, capa=False,
  cabeza=[(548, 29), (624, 28), (627, 60), (613, 73), (607, 85), (597, 93), (589, 88), (584, 72), (576, 64), (568, 60), (556, 62), (548, 56)],
  brazoI=[(549, 85), (561, 81), (568, 94), (562, 106), (557, 122), (549, 138), (538, 150), (533, 158), (543, 181), (531, 198), (519, 187), (519, 160), (528, 140), (531, 122), (544, 108), (548, 98)],
  brazoD=[(612, 85), (621, 84), (627, 96), (629, 108), (640, 121), (644, 112), (652, 114), (646, 135), (650, 155), (653, 186), (642, 196), (631, 183), (640, 160), (634, 146), (623, 132), (617, 115), (611, 103)],
  piernaI=[(568, 136), (586, 150), (583, 165), (577, 185), (571, 200), (561, 212), (557, 235), (560, 252), (546, 263), (528, 262), (534, 245), (542, 225), (543, 205), (549, 190), (556, 165), (559, 150)],
  piernaD=[(598, 146), (612, 138), (623, 160), (628, 185), (621, 205), (626, 225), (641, 240), (651, 258), (620, 261), (611, 252), (613, 230), (602, 212), (606, 188), (599, 170), (596, 155)],
  torso=[(562, 82), (585, 70), (606, 72), (618, 86), (616, 104), (611, 122), (607, 138), (611, 146), (601, 158), (592, 166), (583, 155), (569, 143), (569, 128), (565, 110)],
  hu=dict(cuello=(594, 84), hombroI=(559, 94), codoI=(543, 126), manoI=(530, 170), hombroD=(619, 94), codoD=(633, 126), manoD=(645, 168), caderaI=(573, 148), rodillaI=(565, 184), tobilloI=(549, 236), caderaD=(606, 148), rodillaD=(620, 184), tobilloD=(622, 236), pelvis=(590, 145))),
 "gemini": dict(de="gemini", caja=(520, 26, 682, 260), pie=252, capa=False,
  cabeza=[(556, 26), (632, 26), (632, 40), (614, 50), (604, 56), (598, 58), (590, 56), (585, 50), (574, 47), (556, 42)],
  brazoI=[(569, 66), (580, 69), (581, 82), (573, 96), (567, 112), (557, 130), (553, 138), (559, 159), (551, 171), (541, 161), (544, 140), (549, 118), (559, 98), (563, 82)],
  brazoD=[(611, 66), (622, 65), (630, 80), (631, 92), (639, 106), (646, 125), (653, 145), (654, 160), (644, 171), (635, 159), (640, 140), (631, 122), (624, 108), (617, 90), (612, 80)],
  piernaI=[(579, 146), (591, 138), (592, 172), (589, 185), (589, 205), (583, 230), (584, 256), (556, 257), (561, 245), (569, 230), (571, 200), (573, 185), (575, 165)],
  piernaD=[(605, 142), (618, 156), (623, 180), (626, 205), (629, 230), (635, 242), (647, 257), (620, 258), (617, 235), (613, 210), (608, 190), (605, 170)],
  torso=[(571, 64), (588, 58), (604, 56), (617, 66), (616, 95), (612, 108), (618, 122), (622, 132), (634, 150), (632, 156), (614, 150), (606, 145), (607, 190), (602, 212), (591, 204), (588, 170), (587, 143), (576, 153), (568, 179), (563, 180), (568, 145), (574, 125), (578, 112), (576, 85)],
  hu=dict(cuello=(597, 58), hombroI=(573, 76), codoI=(557, 110), manoI=(551, 150), hombroD=(619, 74), codoD=(635, 109), manoD=(645, 150), caderaI=(584, 142), rodillaI=(581, 180), tobilloI=(577, 232), caderaD=(609, 142), rodillaD=(616, 181), tobilloD=(623, 232), pelvis=(596, 118))),
 "local": dict(de="local", caja=(504, 28, 672, 252), pie=246, capa=False,
  cabeza=[(539, 30), (646, 30), (647, 63), (630, 63), (622, 58), (613, 64), (613, 78), (607, 92), (596, 107), (590, 105), (580, 92), (575, 78), (574, 64), (562, 60), (556, 60), (540, 67)],
  brazoI=[(538, 71), (556, 67), (561, 84), (555, 102), (549, 114), (543, 126), (535, 140), (540, 159), (534, 173), (514, 167), (510, 140), (511, 118), (521, 100), (533, 88)],
  brazoD=[(627, 67), (643, 70), (649, 88), (657, 98), (667, 116), (672, 140), (671, 166), (652, 174), (646, 159), (655, 140), (645, 128), (638, 114), (628, 100), (625, 84)],
  piernaI=[(546, 163), (574, 168), (574, 185), (579, 200), (575, 214), (567, 222), (567, 240), (561, 250), (521, 250), (525, 232), (533, 215), (535, 195), (545, 184)],
  piernaD=[(613, 168), (640, 168), (641, 185), (649, 198), (647, 212), (651, 232), (663, 245), (661, 251), (617, 249), (614, 215), (605, 208), (606, 192), (612, 188)],
  torso=[(552, 62), (575, 60), (613, 60), (632, 65), (629, 100), (630, 120), (634, 136), (647, 139), (647, 169), (630, 171), (618, 166), (618, 197), (569, 197), (569, 172), (558, 179), (537, 179), (539, 139), (552, 134), (552, 118), (556, 100)],
  hu=dict(cuello=(593, 82), hombroI=(548, 82), codoI=(526, 112), manoI=(522, 150), hombroD=(637, 82), codoD=(657, 112), manoD=(662, 150), caderaI=(560, 170), rodillaI=(553, 202), tobilloI=(545, 232), caderaD=(627, 170), rodillaD=(633, 202), tobilloD=(640, 232), pelvis=(593, 135))),
}


def g(x, s):
    return cv2.GaussianBlur(x, (0, 0), s)


def paso(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


R = 2 / 3                                                                 # se trabaja a 3 y se guarda a 2, que es como se ve


def corta(quien, nombre, d):
    x0, y0, x1, y1 = d["caja"]
    im = cv2.imread(str(L / (d["de"] + ".png")))[y0:y1, x0:x1].astype(np.float32) / 255
    torso = "torso" in d
    if quien == "chatgpt":                                                # fuera los logos de los hombros
        v = np.clip((im[..., 1] - np.maximum(im[..., 2], im[..., 0]) + .02) * 12, 0, 1)
        v[:78 - y0] = 0
        v[106 - y0:] = 0
        v = (cv2.dilate(v, np.ones((3, 3))) > .3).astype(np.uint8)
        piel = cv2.inpaint((im * 255).astype(np.uint8), v, 4, cv2.INPAINT_TELEA).astype(np.float32) / 255
        im = np.where(v[..., None] > 0, piel.mean(2, keepdims=True) * np.array([.80, .95, 1.18], np.float32), im)
    if quien == "local":                                                  # y la pantallita verde del bolsillo
        v = (im[..., 1] > im[..., 2] * 1.05)[..., None] & ((np.mgrid[0:im.shape[0], 0:im.shape[1]][1] > 620 - x0) & (np.mgrid[0:im.shape[0], 0:im.shape[1]][0] > 118 - y0))[..., None]
        im = np.where(v, im.mean(2, keepdims=True) * np.array([.45, .75, 1.1], np.float32) * .7, im)
    im = cv2.resize(im, None, fx=Z, fy=Z, interpolation=cv2.INTER_LANCZOS4)
    im = np.clip(im + .75 * (im - g(im, 2.2)) + .35 * (im - g(im, 1.1)), 0, 1).astype(np.float32)
    h, w = im.shape[:2]

    def poli(p, s=1.6):
        m = np.zeros((h, w), np.uint8)
        cv2.fillPoly(m, [np.array([((x - x0) * Z, (y - y0) * Z) for x, y in p], np.int32)], 255, cv2.LINE_AA)
        return g(m.astype(np.float32) / 255, s)

    nada = np.zeros((h, w), np.float32)
    M = {k: poli(d[k]) if k in d else nada for k in ("cabeza", "brazoI", "brazoD", "piernaI", "piernaD", "torso")}
    # qué es personaje y qué es pared
    pared = np.median(im[[2, 3, 4]].reshape(-1, 3), 0)
    dif = np.abs(g(im, 1.2) - pared).max(2)
    dentro = np.max([M["torso"], M["piernaI"], M["piernaD"]], 0)
    gc = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    gc[dif > .09] = cv2.GC_PR_FGD
    gc[(dif > .22) | (cv2.erode(dentro, np.ones((13, 13))) > .9)] = cv2.GC_FGD
    gc[:, :3] = gc[:, -3:] = gc[:3] = cv2.GC_BGD
    cv2.grabCut((np.clip(im, 0, 1) ** .6 * 255).astype(np.uint8), gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    es = np.isin(gc, (1, 3)).astype(np.uint8)
    if d["capa"]:                                                         # la capa es oscura por dentro: se rellena entre sus puntas
        antes = es.copy()
        es = cv2.morphologyEx(es, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (75, 75) if quien == "claude" else (41, 41)))
        if torso:
          cv2.fillPoly(es, [np.array([((x - x0) * Z, (y - y0) * Z) for x, y in ((d['hu']['caderaI'][0], 190), (d['hu']['caderaD'][0], 190), (d['hu']['tobilloD'][0], d['pie'] - 14), (d['hu']['tobilloI'][0], d['pie'] - 14))], np.int32)], 1)
        es[:int((d["hu"]["cuello"][1] - y0) * Z)] = antes[:int((d["hu"]["cuello"][1] - y0) * Z)]
    if quien == "gemini" and torso:
        es[(222 - y0) * Z:, (662 - x0) * Z:] = 0
    es[int((d["pie"] + 3 - y0) * Z):] = 0
    def limpio(q):
        n, l, st, _ = cv2.connectedComponentsWithStats(q)
        return np.clip(g(np.isin(l, [i for i in range(1, n) if st[i, 4] > 500]).astype(np.float32), 1.3) * 1.5 - .35, 0, 1)
    A = limpio(es)
    justo = limpio(antes * es) * paso(.07, .15, g(cv2.dilate(im.max(2), np.ones((5, 5))), 1.5)) if d["capa"] else A        # brazos, piernas y cabeza, sin la sombra de la capa alrededor
    piezas = {}
    miembros = np.max([M[k] for k in ("brazoI", "brazoD", "piernaI", "piernaD", "cabeza")], 0)
    hueco = cv2.inpaint((im * 255).astype(np.uint8), (cv2.dilate(miembros * A, np.ones((7, 7))) > .15).astype(np.uint8), 5, cv2.INPAINT_TELEA).astype(np.float32) / 255
    hueco = g(hueco, 1.5) * .8
    F = im * (1 - miembros[..., None]) + hueco * miembros[..., None]
    if torso:
        quita = (M["cabeza"] if d["capa"] else np.clip(g(cv2.dilate(miembros, np.ones((13, 13))), 2) * 1.2, 0, 1)) * (1 - M["torso"])
        luz = 1 if d["capa"] else np.maximum(M["torso"], paso(.10, .20, g(cv2.dilate(im.max(2), np.ones((7, 7))), 2)))   # sin capa, lo oscuro es aire
    else:                                                                 # lo que tapaba un brazo se rellena solo si hay cuerpo a los dos lados
        fuera = np.clip(g(cv2.dilate(miembros, np.ones((9, 9))), 1.5) * 1.2, 0, 1)
        queda = ((A * (1 - fuera)) > .5).astype(np.uint8)
        chico = cv2.resize(queda, None, fx=1 / 3, fy=1 / 3, interpolation=cv2.INTER_AREA)
        junto = cv2.morphologyEx(cv2.copyMakeBorder(chico, 60, 60, 60, 60, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (47, 47)))[60:-60, 60:-60]
        junto = cv2.resize(junto.astype(np.float32), (w, h))
        if not d["capa"]:                                                 # entre las piernas, no
            fin = d["hu"]["pelvis"][1] + 14
            junto = junto * (1 - paso(fin - 6, fin + 6, np.mgrid[0:h, 0:w][0] / Z + y0))
        quita = fuera * (1 - g(junto.astype(np.float32), 2))
        if d["detras"]:                                                   # de espaldas las piernas van por detrás
            alto = min(p[1] for k in ("piernaI", "piernaD") if k in d for p in d[k]) + (0 if d["capa"] else 12)
            quita = np.maximum(quita, np.maximum(M["piernaI"], M["piernaD"]) * paso(alto, alto + 10, np.mgrid[0:h, 0:w][0] / Z + y0))
        luz = 1
        if not d["capa"] or d["detras"]:                                  # lo negro de alrededor es aire
            claro = F.max(2) * A
            claro[:, :9] = claro[:, -9:] = 0
            luz = paso(.06, .13, g(cv2.dilate(claro, np.ones((9, 9))), 3))
            if d["capa"]:
                luz = paso(.16, .28, g(cv2.dilate(g(claro, 1.5), np.ones((5, 5))), 2))
                chico = cv2.copyMakeBorder((cv2.resize(luz, None, fx=1 / 3, fy=1 / 3, interpolation=cv2.INTER_AREA) > .5).astype(np.uint8), 30, 30, 30, 30, cv2.BORDER_CONSTANT)
                chico = cv2.morphologyEx(chico, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (19, 19)))[30:-30, 30:-30]
                luz = g(cv2.resize(chico.astype(np.float32), (w, h)), 3)
    if d["capa"]:                                                         # el revés de la capa es negro, y abajo se pierde en la noche
        claro = paso(.13, .30, g(cv2.dilate(F.max(2), np.ones((5, 5))), 2))
        F = F * claro[..., None]
        filas = np.mgrid[0:h, 0:w][0] / Z + y0
        luz = 1 - paso(d["pie"] - 45, d["pie"] - 8, filas) * (1 - claro)
    piezas["fondo"] = (F, A * (1 - quita) * luz)
    if torso:
        piezas["torso"] = (np.where(M["cabeza"][..., None] > .5, hueco, im), M["torso"] * A)
    for k in ("brazoI", "brazoD", "piernaI", "piernaD", "cabeza"):
        if k not in d:
            continue
        a = M[k] * justo
        if k.startswith("brazo"):                                         # nace blando en el hombro
            hx, hy = d["hu"]["hombro" + k[-1]]
            Y, X = np.mgrid[0:h, 0:w]
            r = np.hypot(X - (hx - x0) * Z, Y - (hy - y0) * Z)
            a = a * np.where(Y < (hy - y0) * Z, paso(17 * Z, 9 * Z, r), 1)
        if k.startswith("pierna") and not torso and not d["detras"]:      # y la pierna, en la cadera
            Y = np.mgrid[0:h, 0:w][0] / Z + y0
            alto = min(p[1] for p in d[k])
            a = a * paso(alto, alto + 12, Y)
        piezas[k] = (im, a)
    # todas en una hoja
    cortes = []
    for k, (c, a) in piezas.items():
        ys, xs = np.where(a > .02)
        if not len(xs):
            continue
        q = (max(0, xs.min() - 2), max(0, ys.min() - 2), min(w, xs.max() + 3), min(h, ys.max() + 3))
        cortes.append((k, q, np.dstack([c, a])[q[1]:q[3], q[0]:q[2]]))
    cortes.sort(key=lambda c: -(c[1][3] - c[1][1]))
    cortes = [(k, q, cv2.resize(c, (max(1, round(c.shape[1] * R)), max(1, round(c.shape[0] * R))), interpolation=cv2.INTER_AREA)) for k, q, c in cortes]
    AN, x, y, alto, sitio = 740, 2, 2, 0, {}
    for k, q, c in cortes:
        hh, ww = c.shape[:2]
        if x + ww + 2 > AN:
            x, y, alto = 2, y + alto + 4, 0
        sitio[k] = (x, y)
        x += ww + 4
        alto = max(alto, hh)
    hoja = np.zeros((y + alto + 2, AN, 4), np.float32)
    dd = {}
    for k, q, c in cortes:
        x, y = sitio[k]
        hoja[y:y + c.shape[0], x:x + c.shape[1]] = c
        dd[k] = [x, y, c.shape[1], c.shape[0], round(q[0] / Z + x0, 2), round(q[1] / Z + y0, 2)]      # en la hoja: x, y, ancho, alto; en la lámina: x, y
    cv2.imwrite(str(S / f"{nombre}.png"), (np.clip(hoja, 0, 1) * 255).astype(np.uint8))
    # para mirar: recompuesto sobre un fuego
    v = np.zeros((h, w, 3), np.float32) + np.array([.1, .35, .8])
    for k in (("piernaI", "piernaD", "fondo", "brazoI", "brazoD", "cabeza") if d.get("detras") else ("fondo", "piernaD", "piernaI", "torso", "brazoD", "brazoI", "cabeza")):
        if k not in piezas:
            continue
        c, a = piezas[k]
        v = v * (1 - a[..., None]) + c * a[..., None]
    f = piezas["fondo"][0] * piezas["fondo"][1][..., None] + np.array([.1, .35, .8]) * (1 - piezas["fondo"][1][..., None])
    cv2.imwrite(str(S / f"ver_{nombre}.png"), (np.clip(np.hstack([v, f]), 0, 1) ** .7 * 255).astype(np.uint8))
    return dict(hoja=[AN, hoja.shape[0]], z=round(Z * R, 4), mira=d.get("mira", 0), pie=d["pie"], alto=d["pie"] - y0, piezas=dd, hu=d["hu"])


sale = {}
for quien, d in TODO.items():
    sale[quien] = dict(fr=corta(quien, quien + "_fr", d), capa=d["capa"])
    for n, w in VISTAS[quien]["vistas"].items():
        sale[quien][n] = corta(quien, f"{quien}_{n}", dict(w, de=d["de"], capa=d["capa"], pie=VISTAS[quien]["pie"], detras=n in ("tb", "ba")))
(S / "baile.json").write_text(json.dumps(sale, separators=(",", ":")))
