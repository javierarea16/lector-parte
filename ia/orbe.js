/* Esfera de puntos y líneas. ORBE.estado('reposo' | 'escucha' | 'piensa' | 'habla'); ORBE.golpe() da un latido. */
window.ORBE = (function () {
'use strict';
//            radio, vuelta, ruido, enlaces, brillo, núcleo
const MODOS = {
  reposo:  [.80, .10, .10, .30, .55, .15],
  escucha: [.66, .22, .10, .95, .85, .10],
  piensa:  [.50, .90, .62, 1.0, 1.0, 1.0],
  habla:   [.96, .16, .13, .90, .90, .05]
};
const N = 420, P = [], E = [];
let cv, cx, w = 0, h = 0, act = MODOS.reposo.slice(), meta = MODOS.reposo, golpe = 0, giro = 0, antes = 0, activo = false;
const quieto = matchMedia('(prefers-reduced-motion: reduce)');

for (let i = 0; i < N; i++) {
  const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996 + Math.random() * .5;
  P.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, f: Math.random() * 6.28, g: Math.random(), X: 0, Y: 0, Z: 0 });
}
P.forEach((p, i) => {
  P.map((q, j) => [(p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2, j]).sort((a, b) => a[0] - b[0]).slice(1, 7).forEach(([, j]) => { if (j > i) E.push([i, j, Math.random()]); });
  if (i % 2 === 0) E.push([i, Math.floor(Math.random() * N), .7 + Math.random() * .3]);
});

function medir() {
  const k = Math.min(devicePixelRatio || 1, 2), r = cv.getBoundingClientRect();
  if (Math.round(r.width * k) !== cv.width || Math.round(r.height * k) !== cv.height) { cv.width = Math.round(r.width * k); cv.height = Math.round(r.height * k); }
  w = cv.width; h = cv.height;
}
function dibujar(t) {
  if (!activo) return;
  requestAnimationFrame(dibujar);
  if (t - antes < 30) return;                        // unas 30 imágenes por segundo: gasta menos batería
  const dt = Math.min(.1, (t - antes) / 1000); antes = t;
  medir(); if (!w || !h) return;
  const lento = quieto.matches ? .15 : 1, s = t / 1000 * lento;
  act = act.map((v, i) => v + (meta[i] - v) * Math.min(1, dt * 3.5));
  golpe *= Math.pow(.02, dt);
  const [ra, vu, ru, en, br, nu] = act;
  giro += dt * vu * lento;
  const late = meta === MODOS.habla ? .035 * Math.sin(s * 7) * Math.sin(s * 2.3) : 0;
  const R = Math.min(w, h) * .46 * (ra + (late + golpe * .09) * lento), c = Math.cos(giro), d = Math.sin(giro), ci = Math.cos(.35), si = Math.sin(.35);
  for (const p of P) {
    const o = 1 + ru * (Math.sin(p.x * 4 + s * 1.3) + Math.sin(p.y * 5 - s * 1.1 + p.f * .3)) * .6 - nu * p.g * .75;
    const x = p.x * c - p.z * d, z = p.x * d + p.z * c;
    p.X = w / 2 + x * o * R; p.Y = h / 2 + (p.y * ci - z * si) * o * R; p.Z = (p.y * si + z * ci + 1) / 2;
  }
  cx.globalCompositeOperation = 'source-over'; cx.clearRect(0, 0, w, h); cx.globalCompositeOperation = 'lighter';
  if (nu > .02) {
    const g = cx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, R * .95);
    g.addColorStop(0, 'rgba(225,250,255,' + nu * .95 + ')'); g.addColorStop(.25, 'rgba(90,205,255,' + nu * .5 + ')'); g.addColorStop(1, 'rgba(0,90,200,0)');
    cx.fillStyle = g; cx.fillRect(0, 0, w, h);
  }
  const caminos = [new Path2D(), new Path2D(), new Path2D(), new Path2D()], u = Math.min(w, h) / 1300 + .4;
  for (const [i, j, q] of E) if (q < en) { const a = P[i], b = P[j]; const k = caminos[Math.min(3, Math.floor((a.Z + b.Z) * 2))]; k.moveTo(a.X, a.Y); k.lineTo(b.X, b.Y); }
  caminos.forEach((k, i) => { cx.strokeStyle = 'rgba(57,198,255,' + (.14 + i * .15) * br + ')'; cx.lineWidth = u * (.7 + i * .25); cx.stroke(k); });
  for (const p of P) { const l = u * (1 + p.Z * 1.6); cx.fillStyle = 'rgba(150,232,255,' + (.25 + p.Z * .75) * br + ')'; cx.fillRect(p.X - l / 2, p.Y - l / 2, l, l); }
}
const arrancar = () => { if (!activo && !document.hidden) { activo = true; antes = performance.now(); requestAnimationFrame(dibujar); } };
return {
  montar(c) { cv = c; cx = c.getContext('2d'); document.addEventListener('visibilitychange', () => { if (document.hidden) activo = false; else arrancar(); }); arrancar(); },
  estado(m) { meta = MODOS[m] || MODOS.reposo; },
  golpe() { golpe = 1; }
};
})();
