/* La hoguera de Orión. HOGUERA.montar(atras, fuego, delante): tres canvas superpuestos.
   .estado('reposo'|'escucha'|'piensa'|'busca'|'trabaja'|'habla'|'error'); .quien([true,false,false]) qué criaturas trabajan; .colores([[r,g,b]…]) el de cada una;
   .color([r,g,b]) tiñe la llama; .sitio(x, suelo, alto) en píxeles; .destino({x,y}|null) adónde vuelan las chispas; .nivel(0..1) volumen de la voz; .golpe() llamarada.
   .campo({ mesa, cofre, yunque, torre, tiendas: [4] } | null) dónde va cada cosa del campamento, { x, y, s }; .oficio({ 0: 'mesa' }) quién trabaja y en qué puesto. Sin campamento hay tres criaturas; con él, cuatro.
   Las criaturas son dibujos propios hechos de huesos: cada postura son ángulos en grados, 0 = hacia abajo, positivo = hacia delante. */
window.HOGUERA = (function () {
'use strict';
const VS = 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;varying vec2 u;uniform float t,f,v,frio,r;uniform vec3 c;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),g=fract(p);g=g*g*(3.-2.*g);return mix(mix(h(i),h(i+vec2(1,0)),g.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),g.x),g.y);}
float b(vec2 p){return n(p)*.52+n(p*2.03+7.)*.28+n(p*4.1+3.)*.14+n(p*8.3)*.06;}
void main(){                                                        // la llama: una silueta ancha abajo que el ruido, subiendo, deshace en lenguas
  vec2 q=vec2((u.x-.5)*2.*r,u.y-.075);float g=.34+f*.60,y=max(q.y,0.)/g,a=.31+f*.13;
  float w=b(vec2(q.x*1.7+5.,q.y*1.5-t*.95));
  q.x+=(w-.5)*(.06+.42*y)+v*.05*sin(q.y*16.-t*12.)*y+.035*sin(t*1.7+q.y*4.)*y;
  float l1=b(vec2(q.x*5.4+w*1.3,q.y*2.1-t*1.75)), l2=b(vec2(q.x*11.-w*2.,q.y*4.6-t*2.9));
  float an=a*pow(max(1.-y*.86,0.),.95)*(.80+.34*smoothstep(0.,.20,y)), d=1.-abs(q.x)/max(an,.012);
  d=min(d,1.)*(1.-.42*y)+(l1-.5)*(.95+y*2.5)+(l2-.5)*(.30+y*.75)-y*.20; d*=smoothstep(-.075,.0,q.y+.022-q.x*q.x*.55);
  float m=smoothstep(.06,.20,d), nu=d+(.42-y)*.62;
  vec3 z=mix(c*.85+vec3(.10,.02,0.),mix(c,vec3(1.,.30,.05),.62),smoothstep(.10,.34,d-y*.20));
  z=mix(z,vec3(1.,.44,.08),smoothstep(.22,.52,nu-y*.12)); z=mix(z,vec3(1.,.74,.26),smoothstep(.55,.98,nu)); z=mix(z,vec3(1.,.96,.80),smoothstep(.98,1.48,nu));
  z*=.90+.22*l2; z=mix(z,vec3(dot(z,vec3(.3)))*.9,frio);
  float bo=smoothstep(1.,.62,abs(u.x*2.-1.))*smoothstep(1.,.74,u.y), al=m*bo*(1.-.5*smoothstep(.75,1.15,y)), halo=exp(-dot(q-vec2(0.,.22),q-vec2(0.,.22))*4.)*.34*(.35+f)*bo*smoothstep(0.,.14,u.y);
  gl_FragColor=vec4(z*al+mix(c,vec3(1.,.42,.10),.72)*halo*(1.-frio)*(1.-al),al*.97);
}`;
/* t tronco, c cabeza, a brazos [codo, mano], l patas [muslo, caña, pie], y salto */
const POSE = {
  agachado: { t: 40, c: 26, a: [[20, 62], [42, 88]], l: [[78, -52, 14], [62, -66, 8]], y: 0 },
  acecho:   { t: 34, c: 12, a: [[-118, -168], [66, 112]], l: [[62, -46, 12], [14, -42, 4]], y: 0 },
  rodilla:  { t: -6, c: -14, a: [[-62, -108], [98, 172]], l: [[98, 6, 34], [4, -20, 8]], y: .02 },
  alto:     { t: 8, c: 18, a: [[-152, 156], [112, 176]], l: [[74, -58, -18], [2, -18, 8]], y: .05 },
  salto:    { t: 22, c: -8, a: [[-104, -128], [104, 128]], l: [[104, -18, 6], [-34, -84, -52]], y: .30 },
  gira:     { t: -16, c: -22, a: [[-128, -72], [138, 78]], l: [[40, -48, -6], [-12, -46, -8]], y: .08 },
  pie:      { t: 3, c: 0, a: [[-30, -6], [26, 48]], l: [[-6, -22, 4], [20, -12, 14]], y: 0 },
  oido:     { t: 20, c: 24, a: [[-26, 14], [78, 196]], l: [[30, -34, 10], [-4, -34, 4]], y: 0 },
  pide:     { t: 16, c: -24, a: [[104, 128], [122, 142]], l: [[34, -36, 10], [-6, -36, 2]], y: 0 },
  arrodilla: { t: 4, c: 26, a: [[20, 92], [28, 100]], l: [[88, 2, 78], [6, -84, -76]], y: 0 },
  reverencia: { t: 58, c: 40, a: [[30, 84], [44, 74]], l: [[84, -4, 78], [10, -86, -76]], y: 0 },
  anda1:    { t: 15, c: 2, a: [[-36, -10], [34, 66]], l: [[36, -10, 14], [-24, -52, -26]], y: .01 },
  anda2:    { t: 15, c: 2, a: [[34, 66], [-36, -10]], l: [[-24, -52, -26], [36, -10, 14]], y: .01 },
  escribe1: { t: 36, c: 24, a: [[44, 100], [58, 108]], l: [[16, -30, 6], [-12, -30, 2]], y: 0 },
  escribe2: { t: 38, c: 27, a: [[58, 112], [58, 108]], l: [[16, -30, 6], [-12, -30, 2]], y: 0 },
  rebusca1: { t: 70, c: 6, a: [[14, 40], [34, 74]], l: [[40, -40, 6], [6, -34, 2]], y: 0 },
  rebusca2: { t: 60, c: 16, a: [[46, 82], [10, 34]], l: [[40, -40, 6], [6, -34, 2]], y: 0 },
  golpea1:  { t: -4, c: -6, a: [[-168, 170], [42, 84]], l: [[26, -24, 6], [-18, -30, 2]], y: 0 },
  golpea2:  { t: 40, c: 16, a: [[58, 82], [46, 80]], l: [[30, -30, 6], [-18, -30, 2]], y: 0 },
  vigia1:   { t: 4, c: -2, a: [[112, 214], [-14, 20]], l: [[4, -16, 4], [-8, -20, 6]], y: 0 },
  vigia2:   { t: 12, c: 6, a: [[108, 208], [-22, 6]], l: [[8, -18, 4], [-8, -20, 6]], y: 0 },
  caido:    { t: 58, c: 44, a: [[24, 6], [36, 18]], l: [[84, -58, 14], [70, -66, 10]], y: 0 }
};
const BAILE = { apagada: ['agachado', 'agachado'], reposo: ['agachado', 'agachado'], escucha: ['arrodilla', 'reverencia'], piensa: ['rodilla', 'alto', 'gira', 'salto'], busca: ['pide', 'alto'], trabaja: ['acecho', 'rodilla', 'salto', 'alto'], habla: ['rodilla', 'salto', 'gira', 'alto'], error: ['caido', 'caido'] };
//             llama, vueltas, compases por segundo
const OFICIO = { mesa: [['escribe1', 'escribe2'], 2.6, -1], cofre: [['rebusca1', 'rebusca2'], 1.5, -1], yunque: [['golpea1', 'golpea2'], 2.2, 1], torre: [['vigia1', 'vigia2'], .4, 1] };
const RITMO = { apagada: [0, 0, .12], reposo: [.34, 0, .28], escucha: [1, 0, .3], piensa: [.92, .22, 1.5], busca: [.74, 0, .9], trabaja: [.84, .85, 1.7], habla: [.72, 0, 1.9], error: [.10, 0, .2] };
const G = Math.PI / 180, D = (o, g, l) => [o[0] + Math.sin(g * G) * l, o[1] + Math.cos(g * G) * l], mz = (a, b, u) => a + (b - a) * u, suave = u => u * u * (3 - 2 * u);
const mezcla = (a, b, u) => ({ t: mz(a.t, b.t, u), c: mz(a.c, b.c, u), y: mz(a.y, b.y, u), a: a.a.map((x, i) => x.map((v, j) => mz(v, b.a[i][j], u))), l: a.l.map((x, i) => x.map((v, j) => mz(v, b.l[i][j], u))) });
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
let A, F, B, a, b, gl, pr, U = {}, vivo = false, talla = 1, antes = 0, reloj = 0, modo = 'reposo', act = RITMO.reposo.slice(), col = [1, .3, .06], colM = col.slice(), cols = [[.3, .55, 1], [1, .5, .2], [.2, .9, .6], [.93, .9, .84]], quien = [true, true, true, false], campo = null, oficio = {};
let cx = 0, sy = 0, al = 100, vuelta = 0, glo = 0, niv = 0, nivM = 0, fauno = 0, frio = 0, meta = null, chispas = [], ancho = 0, alto = 0, dpr = 1;
const crias = [0, 1, 2, 3].map(i => ({ i, p: mezcla(POSE.agachado, POSE.agachado, 0), ang: [2.78, -2.3, .36, -.84][i], solas: [2.72, -1.47, .62, 0][i], br: .5, en: 'fuego', v: 1, x: 0, y: 0, esc: 0 }));

function hueso(g, p, q, r1, r2) { const x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y) || 1, nx = -y / l, ny = x / l; g.beginPath(); g.moveTo(p[0] + nx * r1, p[1] + ny * r1); g.lineTo(q[0] + nx * r2, q[1] + ny * r2); g.arc(q[0], q[1], r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), true); g.lineTo(p[0] - nx * r1, p[1] - ny * r1); g.arc(p[0], p[1], r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx), true); g.fill(); }
function cuerno(g, o, ang, l, gi, r) { const n = 9, iz = [], de = []; let p = o, w = ang; for (let i = 0; i <= n; i++) { const e = r * (1 - i / n), s = [Math.cos(w * G) * e, -Math.sin(w * G) * e]; iz.push([p[0] + s[0], p[1] + s[1]]); de.unshift([p[0] - s[0], p[1] - s[1]]); p = D(p, w, l / n); w += gi / n; } g.beginPath(); iz.concat(de).forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.fill(); return p; }
function mano(g, p, ang, s) { for (let k = 0; k < 4; k++) cuerno(g, p, ang - 34 + k * 21, .092 * s - Math.abs(k - 1.4) * .012, 16, .0095); hueso(g, p, D(p, ang, .022), .013, .012); }
function esqueleto(p) {
  const cad = [0, 0], pe = D(cad, 180 - p.t, .29), cu = D(pe, 180 - p.t - p.c * .3, .055), ca = D(cu, 180 - p.t - p.c, .05), br = p.a.map(x => { const o = D(pe, 0, .028), c = D(o, x[0], .185), m = D(c, x[1], .175); return [o, c, m, x[1]]; });
  const pa = p.l.map(x => { const r = D(cad, x[0], .215), c = D(r, x[1], .20), f = D(c, x[2], .135); return [cad, r, c, f]; });
  return { cad, pe, cu, ca, br, pa, suelo: Math.max(pa[0][3][1], pa[1][3][1]) + .035 };
}
function pata(g, q) { hueso(g, q[0], q[1], .052, .030); hueso(g, q[1], q[2], .029, .0135); hueso(g, q[2], q[3], .0145, .012); const f = q[3]; g.beginPath(); g.moveTo(f[0] - .017, f[1] - .012); g.lineTo(f[0] + .018, f[1] - .014); g.lineTo(f[0] + .054, f[1] + .035); g.lineTo(f[0] + .018, f[1] + .035); g.lineTo(f[0] + .010, f[1] + .020); g.lineTo(f[0] + .003, f[1] + .035); g.lineTo(f[0] - .024, f[1] + .035); g.fill(); }
function cola(g, e, t) { g.lineWidth = .013; g.lineCap = 'round'; const m = Math.sin(t * 2.1) * .07, o = [e.cad[0] - .035, e.cad[1] - .02]; g.beginPath(); g.moveTo(o[0], o[1]); g.bezierCurveTo(o[0] - .22, o[1] + .14, o[0] - .30 + m, o[1] - .16, o[0] - .20 + m, o[1] - .30); g.stroke(); cuerno(g, [o[0] - .20 + m, o[1] - .285], 150, .07, 50, .017); }
function tronco(g, e, p) { const x = p.t * G, ux = Math.cos(x), uy = Math.sin(x), P = (o, k) => [o[0] + ux * k, o[1] + uy * k], ci = D(e.cad, 180 - p.t, .10); const s = [P(e.pe, -.066), P(ci, -.036), P(e.cad, -.054), P(e.cad, .050), P(ci, .038), P(e.pe, .072)]; g.beginPath(); g.moveTo(s[0][0], s[0][1]); g.quadraticCurveTo(s[1][0], s[1][1], s[2][0], s[2][1]); const b0 = D(e.cad, 0, .05); g.quadraticCurveTo(b0[0], b0[1], s[3][0], s[3][1]); g.quadraticCurveTo(s[4][0], s[4][1], s[5][0], s[5][1]); const h = D(e.pe, 180 - p.t, .042); g.quadraticCurveTo(h[0], h[1], s[0][0], s[0][1]); g.fill(); }
function cuerpo(g, i, p, e, t) {
  cola(g, e, t + i * 2); pata(g, e.pa[1]); const [k, j] = e.br; const brazo = q => { hueso(g, q[0], q[1], .024, .0155); hueso(g, q[1], q[2], .0155, .0095); mano(g, q[2], q[3] + Math.sin(t * 5 + i) * 7, 1); };
  brazo(j); tronco(g, e, p); hueso(g, e.pe, e.ca, .021, .019); pata(g, e.pa[0]);
  const w = 180 - p.t - p.c; g.beginPath(); const c = e.ca, bar = D(c, 60 - p.c * .6, .072), fr = D(c, 158 - p.c * .6, .050), nu = D(c, 235 - p.c * .6, .044), na = D(c, 96 - p.c * .6, .054); g.moveTo(nu[0], nu[1]); g.quadraticCurveTo(...D(c, 190, .062), fr[0], fr[1]); g.lineTo(na[0], na[1]); g.lineTo(bar[0], bar[1]); g.quadraticCurveTo(...D(c, 5, .048), nu[0], nu[1]); g.fill();
  const lc = [.17, .21, .25, .15][i], gi = [46, 26, -20, 64][i]; cuerno(g, D(c, w + 24, .030), w + 6, lc, gi, .0135); cuerno(g, D(c, w - 16, .034), w - 16, lc * .92, gi, .0135); cuerno(g, D(c, 262, .03), 246, .06, 10, .012);
  brazo(k);
}
function pintaCria(g, c, x, y, s, mira, t) {
  const e = esqueleto(c.p), li = cols[c.i], bri = c.br, rim = quien[c.i] ? li : campo ? mzc(li, [1, .55, .25], .25).map(v => v * .9) : [.62, .30, .20]; g.save(); g.translate(x, y - (e.suelo + c.p.y) * s); g.scale(s * mira, s);
  const css = (k, al) => `rgba(${rim.map(v => Math.round(Math.min(1, v * k) * 255))},${al})`;
  g.fillStyle = g.strokeStyle = css(1.1, .22 + bri * .78); g.save(); g.translate(.0105, -.0045); cuerpo(g, c.i, c.p, e, t); g.restore();
  const piel = g.createLinearGradient(-.22, 0, .20, 0), fu = mzc(li, [1, .45, .16], .55), ti = (k, z) => `rgb(${[14, 7, 12].map((v, i) => Math.round(v + fu[i] * 255 * k * z))})`; piel.addColorStop(0, ti(.03, 1)); piel.addColorStop(.45, ti(.10, .4 + bri)); piel.addColorStop(1, ti(.30, .4 + bri)); g.fillStyle = g.strokeStyle = piel; cuerpo(g, c.i, c.p, e, t);
  // rayado de plumilla en el lado que da al fuego
  g.lineWidth = .0032; g.strokeStyle = css(1, .18 + bri * .5); g.beginPath(); const raya = (p, q, r, n) => { for (let i = 1; i < n; i++) { const u = i / n, o = [mz(p[0], q[0], u), mz(p[1], q[1], u)], l = r * (.5 + .5 * Math.sin(i * 7.3)); g.moveTo(o[0] + .003, o[1]); g.lineTo(o[0] + l, o[1] - l * .35); } };
  e.pa.forEach(q => { raya(q[0], q[1], .034, 9); raya(q[1], q[2], .015, 7); }); raya(e.cad, e.pe, .046, 13); e.br.forEach(q => raya(q[0], q[1], .015, 7)); g.stroke();
  if (c.v >= 1 && (c.en === 'yunque' || c.en === 'mesa')) {                // la herramienta va en la mano
    const [, co, ma] = e.br[0], w = Math.atan2(ma[0] - co[0], ma[1] - co[1]) / G, m = D(ma, w, .02); g.fillStyle = g.strokeStyle = '#1a0b08';
    if (c.en === 'yunque') { const q = D(m, w + 90, .20); hueso(g, D(m, w - 90, .05), q, .010, .010); hueso(g, D(q, w, -.055), D(q, w, .055), .034, .034); g.strokeStyle = css(1, .8); g.lineWidth = .006; g.beginPath(); g.moveTo(...D(q, w, -.06)); g.lineTo(...D(q, w, .06)); g.stroke(); }
    else { g.fillStyle = css(1.5, .95); cuerno(g, m, 158, .19, 30, .013); }
  }
  const o = D(e.ca, 104 - c.p.c * .6, .026); g.fillStyle = `rgba(255,246,225,${.5 + bri * .5})`; g.beginPath(); g.ellipse(o[0], o[1], .0145, .0052, -.35, 0, 7); g.fill(); g.restore();
}
function pintaFauno(g, x, y, s, t, ver) {
  const v = Math.sin(t * 4.2), p = { t: 10 + v * 2, c: -4, l: [[88 + v * 6, -34 + v * 8, 16], [10, -30, 6]], a: [[0, 0], [0, 0]], y: .02 + Math.abs(v) * .03 }, e = esqueleto(p); g.save(); g.globalAlpha = ver; g.translate(x, y - (e.suelo + p.y) * s); g.scale(-s, s);
  const boca = D(e.ca, 72, .058), an = 68 + v * 3, fin = D(boca, an, .37), ik = (o, m) => { const l1 = .185, l2 = .175, dx = m[0] - o[0], dy = m[1] - o[1], d = Math.min(l1 + l2 - .002, Math.hypot(dx, dy)), w = Math.atan2(dx, dy) / G, k = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)) / G; return D(o, w - k, l1); };
  const dibuja = () => {
    // bufanda con cascabeles
    [[-.02, .10, 3], [.03, .19, 3]].forEach(([dy, cae, n], k) => { const o = [e.pe[0] - .02, e.pe[1] - .03 + dy], w = Math.sin(t * 3 + k) * .035, c = [[o[0] - .13, o[1] + .09 + w], [o[0] - .22, o[1] - .02 - w], [o[0] - .36, o[1] + cae - .10 + w]]; g.lineWidth = .017; g.beginPath(); g.moveTo(...o); g.bezierCurveTo(...c[0], ...c[1], ...c[2]); g.stroke(); for (let i = 0; i < n; i++) { const u = .66 + i * .17, z = 1 - u, q = [0, 1].map(j => z * z * z * o[j] + 3 * z * z * u * c[0][j] + 3 * z * u * u * c[1][j] + u * u * u * c[2][j]); g.beginPath(); g.arc(q[0], q[1] + .012, .021, 0, 7); g.fill(); } });
    cuerno(g, [e.cad[0] - .04, e.cad[1] - .01], -70, .15, -110, .026);
    const pelo = (q, r) => { for (let i = 0; i <= 11; i++) { const u = i / 11, o = [mz(q[0][0], q[1][0], u), mz(q[0][1], q[1][1], u)]; for (const l of [-1, 1]) cuerno(g, [o[0] + l * r * .4, o[1]], l * 42 + Math.sin(i * 5) * 14, r * (1.15 + .35 * Math.sin(i * 3.7)), -l * 26, .012); } };
    for (const q of [e.pa[1], e.pa[0]]) { hueso(g, q[0], q[1], .072, .042); pelo(q, .066); pata(g, q); pelo([q[1], q[2]], .034); pelo([q[2], q[3]], .024); }
    tronco(g, e, p); hueso(g, e.pe, e.ca, .026, .024);
    const o = e.br[0][0]; [.13, .22].forEach((d, i) => { const m = D(boca, an, d), c = ik(o, m); hueso(g, o, c, .027, .018); hueso(g, c, m, .018, .011); for (let k = 0; k < 4; k++) cuerno(g, [m[0] + k * .011, m[1]], 170 + k * 9 + Math.sin(t * 9 + k * 2 + i * 3) * 16, .045, -40, .007); });
    hueso(g, boca, fin, .0075, .013); [.27, .32, .37].forEach((d, i) => { const m = D(boca, an, d), r = [.050, .038, .028][i]; g.save(); g.translate(...m); g.rotate((90 - an) * G); g.beginPath(); g.moveTo(-.04, -.009); g.quadraticCurveTo(-.006, -.012, .006, -r); g.ellipse(.006, 0, .010, r, 0, -Math.PI / 2, Math.PI / 2); g.quadraticCurveTo(-.006, .012, -.04, .009); g.fill(); g.restore(); });
    const c = e.ca; g.beginPath(); g.moveTo(...D(c, 215, .055)); g.quadraticCurveTo(...D(c, 180, .075), ...D(c, 135, .058)); g.lineTo(...D(c, 100, .064)); g.lineTo(...boca); g.lineTo(...D(c, 48, .062)); g.quadraticCurveTo(...D(c, 20, .115), ...D(c, 8, .06)); g.lineTo(...D(c, 270, .05)); g.fill();
    for (let i = 0; i < 7; i++) cuerno(g, D(c, 200 + i * 20, .035), 215 + i * 19, .062, 34, .014); for (let i = 0; i < 4; i++) cuerno(g, D(c, 25 + i * 9, .05), 12 + i * 10, .055, 20, .012);
    cuerno(g, D(c, 160, .045), 158, .30, 108, .020); cuerno(g, D(c, 182, .045), 176, .27, 96, .019); cuerno(g, D(c, 235, .035), 212, .085, 0, .015);
  };
  g.fillStyle = g.strokeStyle = `rgb(${col.map(x => Math.round(mz(x, 1, .45) * 255))})`; for (const d of [[.007, -.005], [-.007, -.003]]) { g.save(); g.translate(...d); dibuja(); g.restore(); }
  const piel = g.createLinearGradient(-.20, 0, .20, 0), fu = lumbreColor(); piel.addColorStop(0, tono(fu, .34, 1)); piel.addColorStop(.6, '#22100f'); piel.addColorStop(1, '#0d0608'); g.fillStyle = g.strokeStyle = piel; dibuja(); g.fillStyle = '#fff3d6'; g.beginPath(); const o = D(e.ca, 112, .033); g.ellipse(o[0], o[1], .010, .0045, .3, 0, 7); g.fill(); g.restore();
  return [x - fin[0] * s, y - (e.suelo + p.y) * s + fin[1] * s];
}
/* ---------- el paisaje y el campamento ----------
   Todo lo quieto se pinta una vez en dos capas: la noche, y lo mismo iluminado por el fuego. En cada momento solo cambia cuánto se ve la segunda, así que el parpadeo no cuesta nada. */
const tono = (c, k, o) => `rgba(${c.map(v => Math.round(Math.min(1, v * k) * 255))},${o})`;
const poli = (g, l) => { g.beginPath(); l.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
const linea = (g, ...l) => { g.beginPath(); l.forEach(q => q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };
const azar = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
function enSitio(g, d, f) { g.save(); g.translate(d.x, d.y); g.scale(d.s, d.s); g.lineJoin = g.lineCap = 'round'; f(); g.restore(); }
const NOCHE = [.15, .18, .30]; let lumbre = 0;                       // cuánta luz del fuego llega ahora a lo que se pinta
/** El color de un material: base a la luz de la luna, más lo que le llegue del fuego (k, de 0 a 1 según mire hacia él). */
const lumbreColor = () => mzc(col, [1, .56, .22], .76);
const mat = (base, k, o) => { const l = lumbreColor(), c = base.map((v, i) => v * (NOCHE[i] + l[i] * k * lumbre * 1.5)); return `rgba(${c.map(v => Math.round(Math.min(1, v) * 255))},${o == null ? 1 : o})`; };
const rampa = (g, x0, y0, x1, y1, base, k0, k1) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, mat(base, k0)); l.addColorStop(1, mat(base, k1)); return l; };
const MADERA = [.62, .40, .25], MADERA2 = [.42, .26, .16], HIERRO = [.46, .48, .54], PAPEL = [.95, .84, .66], LONA = [.80, .68, .50];

function pino(g, x, y, h, n) {
  g.beginPath(); g.moveTo(x, y - h); const an = h * .20, p = 9;
  for (let i = 1; i <= p; i++) { const u = i / p, w = an * u * (.8 + azar(n + i) * .45); g.lineTo(x + w, y - h * (1 - u) * .93 + h * .015); g.lineTo(x + w * .52, y - h * (1 - u) * .93 - h * .012); }
  g.lineTo(x + h * .015, y); g.lineTo(x - h * .015, y);
  for (let i = p; i >= 1; i--) { const u = i / p, w = an * u * (.8 + azar(n + i + 40) * .45); g.lineTo(x - w * .52, y - h * (1 - u) * .93 - h * .012); g.lineTo(x - w, y - h * (1 - u) * .93 + h * .015); }
  g.closePath(); g.fill();
}
function paisaje(g, w, h, fuego) {
  const hz = sy - al * .40, L = (x0, y0, x1, y1, ...p) => { const l = g.createLinearGradient(x0, y0, x1, y1); p.forEach(q => l.addColorStop(q[0], q[1])); return l; }, tinte = mzc(col, [1, .50, .18], .78);
  if (!fuego) {
    g.fillStyle = L(0, 0, 0, hz, [0, '#03040b'], [.55, '#0a1024'], [1, '#1d2036']); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 170; i++) { const x = azar(i) * w, y = Math.pow(azar(i + 300), 1.4) * hz * .95, r = .4 + azar(i + 600) * .9; g.fillStyle = `rgba(214,226,255,${.18 + azar(i + 900) * .55})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    const mx = w * .5 + Math.min(w * .30, al * 1.62, w > 999 ? w * .5 - 310 - al * .13 : 9e9), my = Math.max(54, hz * .27), mr = Math.max(17, al * .115), ha = g.createRadialGradient(mx, my, mr * .8, mx, my, mr * 7); ha.addColorStop(0, 'rgba(190,206,255,.26)'); ha.addColorStop(.3, 'rgba(150,172,240,.09)'); ha.addColorStop(1, 'rgba(150,172,240,0)'); g.fillStyle = ha; g.fillRect(mx - mr * 7, my - mr * 7, mr * 14, mr * 14);
    const lu = g.createRadialGradient(mx - mr * .35, my - mr * .35, mr * .1, mx, my, mr); lu.addColorStop(0, '#fbf6e6'); lu.addColorStop(.75, '#d9d8dc'); lu.addColorStop(1, '#a9adc4'); g.fillStyle = lu; g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill(); g.fillStyle = 'rgba(120,126,158,.30)'; for (const [x, y, r] of [[-.3, -.2, .22], [.25, .1, .28], [-.1, .45, .16], [.35, -.45, .12], [-.55, .25, .10]]) { g.beginPath(); g.arc(mx + x * mr, my + y * mr, r * mr, 0, 7); g.fill(); }
    // sierras
    [[.62, .34, '#131a30', 5], [.40, .22, '#0e1324', 9]].forEach(([a0, an, c, n], k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, hz + 4); for (let i = 0; i <= 90; i++) { const u = i / 90, v = Math.sin(u * n + k * 2) * .5 + Math.sin(u * n * 2.7 + k) * .28 + (azar(i + k * 77) - .5) * .22; g.lineTo(u * w, hz - al * (a0 + v * an)); } g.lineTo(w, hz + 4); g.fill(); });
  }
  // bosque: dos hileras y, delante, los árboles grandes de los lados
  const hilera = (n, y, alto, c, base) => { for (let i = 0; i < n; i++) { const x = (i + azar(i + base) * .9) / n * w, le = Math.min(1, Math.abs(x - cx) / (al * 1.9)), hh = alto * (.62 + azar(i + base + 50) * .6) * (.72 + le * .55); g.fillStyle = c(le); pino(g, x, y + al * .03 * azar(i + base + 9), hh, i * 7 + base); } }, na = Math.round(w / (al * .13)), nb = Math.round(w / (al * .24));
  if (!fuego) { hilera(na, hz + 3, al * .52, () => '#0b1020', 1000); g.fillStyle = L(0, hz - al * .34, 0, hz + 6, [0, 'rgba(96,112,160,0)'], [1, 'rgba(96,112,160,.26)']); g.fillRect(0, hz - al * .34, w, al * .34 + 6); hilera(nb, hz + al * .05, al * .72, () => '#070a14', 2000); }
  else { hilera(nb, hz + al * .05, al * .72, le => tono(tinte, .5, .34 * (1 - le) + .03), 2000); const n = g.createRadialGradient(cx, hz, 0, cx, hz, al * 1.7); n.addColorStop(0, tono(tinte, 1, .30)); n.addColorStop(1, tono(tinte, 1, 0)); g.fillStyle = n; g.fillRect(cx - al * 1.7, hz - al * 1.2, al * 3.4, al * 1.24); }
  // el suelo
  if (!fuego) { g.fillStyle = L(0, hz, 0, h, [0, '#11131f'], [.4, '#0c0b13'], [1, '#050407']); g.fillRect(0, hz + al * .045, w, h); }
  else { g.save(); g.translate(cx, sy); g.scale(1, .34); const l = g.createRadialGradient(0, 0, al * .15, 0, 0, al * 2.3); l.addColorStop(0, tono(tinte, 1.05, .95)); l.addColorStop(.22, tono(tinte, .74, .72)); l.addColorStop(.55, tono(tinte, .42, .42)); l.addColorStop(1, tono(tinte, .2, 0)); g.fillStyle = l; g.beginPath(); g.rect(-w, (hz + al * .045 - sy) / .34, w * 2, (h - hz) / .34); g.fill(); g.restore(); }
  for (let i = 0; i < 420; i++) {                                      // piedrecitas, hojas y matas
    const u = Math.pow(azar(i + 5000), 1.5), y = hz + al * .07 + u * (h - hz - al * .07), x = azar(i + 5500) * w, z = .4 + u * 1.5, dist = Math.hypot(x - cx, (y - sy) / .34) / al, luz = Math.max(0, 1 - dist / 2.1); if (Math.hypot(x - cx, (y - sy) * 3) < al * .5) continue;
    if (i % 5) { const r = (1 + azar(i + 6000) * 2.2) * z; g.fillStyle = fuego ? tono(tinte, .30, luz * .8) : 'rgba(5,4,8,.75)'; g.beginPath(); g.ellipse(x, y, r * 1.5, r * .55, 0, 0, 7); g.fill(); if (fuego) { g.fillStyle = tono(tinte, 1.2, luz * .5); g.beginPath(); g.ellipse(x + Math.sign(cx - x) * r * .5, y - r * .2, r * .8, r * .28, 0, 0, 7); g.fill(); } }
    else { g.strokeStyle = fuego ? tono(tinte, .75, luz * .75) : 'rgba(26,34,44,.95)'; g.lineWidth = z * .8; for (let k = -2; k < 3; k++) { g.beginPath(); g.moveTo(x + k * z, y); g.quadraticCurveTo(x + k * z * 1.6, y - z * 5, x + k * z * 3.1, y - z * (8 - Math.abs(k) * 1.7)); g.stroke(); } }
  }
  if (campo) {                                                       // sombras largas, huyendo del fuego
    if (fuego) { g.globalCompositeOperation = 'destination-out'; for (const [d, an] of campo.tiendas.map(d => [d, .50]).concat(['mesa', 'cofre', 'yunque'].filter(k => campo[k]).map(k => [campo[k], .30]))) { const dx = d.x - cx, dy = d.y - sy + al * .02, e = 1.45; g.fillStyle = 'rgba(0,0,0,.62)'; g.beginPath(); g.moveTo(d.x - an * d.s, d.y); g.lineTo(d.x + an * d.s, d.y); g.lineTo(cx + dx * e + an * d.s * 1.3, sy + dy * e + d.s * .10); g.lineTo(cx + dx * e - an * d.s * 1.3, sy + dy * e + d.s * .10); g.fill(); } g.globalCompositeOperation = 'source-over'; }
    campo.tiendas.map((d, i) => [d, i]).sort((p, q) => p[0].y - q[0].y).forEach(([d, i]) => tienda(g, d, cols[i]));
  }
  if (!fuego && w > al * 3.2) for (const [x, k, n] of [[-.01, 1.65, 1], [.075, 1.18, 2], [1.01, 1.72, 3], [.93, 1.22, 4]]) { g.fillStyle = '#04050a'; pino(g, x * w, h * .99, Math.min(h * .98, al * k * 1.25), n * 100); }
}
const mzc = (a, b, u) => a.map((v, i) => mz(v, b[i], u));
/** Tienda de lona a rayas del color de su IA. El lado largo mira al fuego. */
function tienda(g, d, c) {
  enSitio(g, d, () => {
    g.scale(d.x < cx ? 1 : -1, 1); const raya = mzc(c, [.5, .4, .3], .22), P = [-.02, -.70], Q = [.44, -.57], R = [.72, -.02], B = [.34, .02], A0 = [-.42, .02], pt = (a, b, u) => [mz(a[0], b[0], u), mz(a[1], b[1], u)];
    g.strokeStyle = mat(LONA, .5, .8); g.lineWidth = .008; linea(g, [P, [-.60, .05]], [Q, [.92, .03]], [pt(P, A0, .55), [-.62, .06]]); g.lineWidth = .02; g.strokeStyle = mat(MADERA2, .6); linea(g, [[-.60, .02], [-.61, .07]], [[.91, 0], [.93, .05]], [P, [-.02, -.88]]);
    for (let i = 0; i < 6; i++) {                                      // paños del lateral, algo vencidos por el peso
      const u = i / 6, z = (i + 1) / 6, a0 = pt(P, Q, u), a1 = pt(P, Q, z), b0 = pt(B, R, u), b1 = pt(B, R, z), h = .035; g.fillStyle = rampa(g, a0[0], a0[1], b1[0], b1[1], i % 2 ? raya : LONA, .42 + u * .2, 1.05); g.beginPath(); g.moveTo(...a0); g.quadraticCurveTo((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2 + .012, ...a1); g.quadraticCurveTo((a1[0] + b1[0]) / 2 - h, (a1[1] + b1[1]) / 2 + h, ...b1); g.lineTo(...b0); g.quadraticCurveTo((a0[0] + b0[0]) / 2 - h, (a0[1] + b0[1]) / 2 + h, ...a0); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = .006; g.beginPath(); g.moveTo(...a0); g.quadraticCurveTo((a0[0] + b0[0]) / 2 - h, (a0[1] + b0[1]) / 2 + h, ...b0); g.stroke();
    }
    const som = g.createLinearGradient(.2, -.5, .5, 0); som.addColorStop(0, 'rgba(0,0,0,.28)'); som.addColorStop(.6, 'rgba(0,0,0,0)'); g.fillStyle = som; poli(g, [P, Q, R, B]); g.fill();
    g.fillStyle = rampa(g, -.42, 0, .34, 0, LONA, .16, .42); poli(g, [A0, P, B]); g.fill();                           // la cara de delante
    g.fillStyle = '#050305'; poli(g, [[-.19, .02], [-.02, -.56], [.14, .02]]); g.fill();
    for (const [l, k, m] of [[[[-.02, -.60], [-.09, -.30], [-.27, -.10], [-.23, .02], [-.42, .02]], .2, raya], [[[-.02, -.60], [.05, -.32], [.20, -.12], [.18, .02], [.34, .02]], .5, raya]]) { g.fillStyle = mat(m, k); g.beginPath(); g.moveTo(...l[0]); g.bezierCurveTo(...l[1], ...l[2], ...l[3]); g.lineTo(...l[4]); g.closePath(); g.fill(); g.strokeStyle = mat(LONA, k + .5); g.lineWidth = .012; g.beginPath(); g.moveTo(...l[0]); g.bezierCurveTo(...l[1], ...l[2], ...l[3]); g.stroke(); }
    g.strokeStyle = mat(LONA, 1.1); g.lineWidth = .014; linea(g, [P, Q]); g.strokeStyle = mat(LONA, .75); g.lineWidth = .010; linea(g, [A0, P, B]);
    g.fillStyle = mat(raya, .9); for (let i = 0; i < 9; i++) { const p = pt(P, Q, (i + .5) / 9); g.beginPath(); g.arc(p[0], p[1] + .008, .027, 0, Math.PI); g.fill(); }        // festón de la cumbrera
  });
}
/** Lo que se mueve en cada tienda: la luz de dentro, si su criatura está elegida, y el banderín. */
function vidaTienda(g, d, c, luz, t) {
  enSitio(g, d, () => {
    g.scale(d.x < cx ? 1 : -1, 1); const p = .82 + .12 * Math.sin(t * 5 + d.x) + .06 * Math.sin(t * 13 + d.x);
    if (luz > .02) { g.globalAlpha = luz * p; const l = g.createLinearGradient(0, -.56, 0, .02); l.addColorStop(0, tono(c, .55, .5)); l.addColorStop(.55, tono(c, 1.1, .95)); l.addColorStop(1, tono(mzc(c, [1, .9, .7], .6), 1.15, 1)); g.fillStyle = l; g.beginPath(); g.moveTo(-.02, -.56); g.bezierCurveTo(-.09, -.30, -.25, -.10, -.21, .02); g.lineTo(.165, .02); g.bezierCurveTo(.19, -.12, .05, -.32, -.02, -.56); g.fill();
      g.globalCompositeOperation = 'lighter'; const h = g.createRadialGradient(-.02, -.15, 0, -.02, -.15, .75); h.addColorStop(0, tono(c, 1, .42)); h.addColorStop(1, tono(c, 1, 0)); g.fillStyle = h; g.fillRect(-.8, -.9, 1.6, 1.1); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
    g.fillStyle = tono(c, .45 + luz * .6, 1); const f = q => Math.sin(t * 3.2 + d.x + q * 3) * .022 * q; g.beginPath(); g.moveTo(-.02, -.885); g.quadraticCurveTo(.07, -.90 + f(.5), .19, -.845 + f(1)); g.quadraticCurveTo(.08, -.82 + f(.6), -.02, -.785); g.fill();
  });
}
const PUESTO = {
  mesa(g, on, t) {
    for (const x of [-.31, .25]) { g.fillStyle = mat(MADERA2, x > 0 ? .9 : .4); poli(g, [[x, -.38], [x + .06, -.38], [x + .045, 0], [x + .01, 0]]); g.fill(); } g.fillStyle = mat(MADERA2, .45); g.fillRect(-.28, -.14, .55, .03);
    g.fillStyle = rampa(g, -.38, 0, .38, 0, MADERA, .45, 1.1); poli(g, [[-.33, -.46], [.31, -.46], [.38, -.38], [-.39, -.38]]); g.fill(); g.fillStyle = rampa(g, -.38, 0, .38, 0, MADERA2, .4, 1); g.fillRect(-.39, -.385, .77, .045); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = .005; linea(g, [[-.35, -.435], [.33, -.435]], [[-.37, -.41], [.355, -.41]]);
    for (let i = 0; i < 4; i++) { g.fillStyle = mat(PAPEL, .75 + i * .12); poli(g, [[-.04 + i * .012, -.455 - i * .011], [.15 + i * .01, -.46 - i * .011], [.20 + i * .01, -.405 - i * .011], [-.02 + i * .012, -.40 - i * .011]]); g.fill(); } g.strokeStyle = 'rgba(50,30,20,.6)'; g.lineWidth = .006; linea(g, [[.02, -.478], [.15, -.482]], [[.025, -.464], [.16, -.468]], [[.03, -.45], [.12, -.453]]);
    g.fillStyle = mat([.25, .32, .5], .8); g.beginPath(); g.ellipse(-.12, -.43, .035, .02, 0, 0, 7); g.fill(); g.fillRect(-.155, -.43, .07, .03);
    g.fillStyle = mat(PAPEL, 1.1); g.fillRect(-.275, -.54, .038, .12); const h = .07 + .012 * Math.sin(t * 11), l = g.createRadialGradient(-.256, -.57, 0, -.256, -.57, .30); l.addColorStop(0, 'rgba(255,190,90,.34)'); l.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = l; g.fillRect(-.56, -.87, .6, .6); g.fillStyle = '#ffd98a'; g.beginPath(); g.moveTo(-.272, -.545); g.quadraticCurveTo(-.285, -.58, -.254, -.545 - h); g.quadraticCurveTo(-.222, -.575, -.24, -.545); g.fill();
  },
  cofre(g, on, t) {
    const tapa = () => { g.fillStyle = rampa(g, 0, -.17, 0, 0, MADERA, 1, .55); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(0, -.19, .56, -.19, .56, 0); g.closePath(); g.fill(); g.fillStyle = mat(HIERRO, .8); for (const x of [.09, .41]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + .005, -.115); g.lineTo(x + .055, -.125); g.lineTo(x + .06, 0); g.fill(); } };
    if (on) { const l = g.createRadialGradient(0, -.30, 0, 0, -.30, .5); l.addColorStop(0, 'rgba(255,205,110,.55)'); l.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = l; g.fillRect(-.5, -.8, 1, .7); }
    g.save(); g.translate(-.28, -.26); g.rotate(on ? -1.15 + Math.sin(t * 3) * .04 : 0); tapa(); g.restore();
    g.fillStyle = rampa(g, -.27, 0, .27, 0, MADERA, .45, 1); g.fillRect(-.27, -.26, .54, .27); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = .007; linea(g, [[-.27, -.17], [.27, -.17]], [[-.27, -.08], [.27, -.08]]); g.fillStyle = rampa(g, -.27, 0, .27, 0, HIERRO, .4, 1); for (const x of [-.19, .13]) g.fillRect(x, -.26, .055, .27); g.fillRect(-.28, -.275, .56, .03);
    g.fillStyle = mat([1, .75, .32], 1.2); g.fillRect(-.04, -.275, .08, .10); g.fillStyle = '#160a04'; g.beginPath(); g.arc(0, -.235, .013, 0, 7); g.fill(); g.fillRect(-.006, -.235, .012, .035);
    if (on) for (let i = 0; i < 5; i++) { const u = (t * .5 + i / 5) % 1; g.save(); g.translate(-.16 + i * .08 + Math.sin(t * 2 + i) * .03, -.28 - u * .34); g.rotate(Math.sin(t * 3 + i) * .6); g.globalAlpha = 1 - u; g.fillStyle = '#f0d9b2'; g.fillRect(-.035, -.045, .07, .09); g.restore(); }
  },
  yunque(g, on, t) {
    g.fillStyle = rampa(g, -.17, 0, .17, 0, MADERA2, 1.1, .4); poli(g, [[-.18, 0], [-.15, -.22], [.15, -.22], [.18, 0]]); g.fill(); g.fillStyle = mat(MADERA, .9); g.beginPath(); g.ellipse(0, -.22, .15, .03, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = .008; linea(g, [[-.07, -.19], [-.08, 0]], [[.05, -.19], [.06, 0]]);
    g.fillStyle = rampa(g, -.34, 0, .22, 0, HIERRO, 1.1, .35); poli(g, [[-.36, -.425], [.21, -.43], [.21, -.36], [.09, -.335], [.07, -.28], [.15, -.235], [.13, -.215], [-.13, -.215], [-.15, -.235], [-.07, -.28], [-.09, -.335], [-.22, -.36]]); g.fill(); g.fillStyle = mat([.75, .78, .86], 1.05); poli(g, [[-.36, -.425], [-.22, -.445], [.21, -.445], [.21, -.42], [-.20, -.415]]); g.fill();
    const golpe = on ? Math.max(0, 1 - ((t * 1.1) % 1) * 4) : 0; if (on) { const l = g.createRadialGradient(-.05, -.46, 0, -.05, -.46, .35); l.addColorStop(0, `rgba(255,150,50,${.35 + golpe * .4})`); l.addColorStop(1, 'rgba(255,150,50,0)'); g.fillStyle = l; g.fillRect(-.4, -.82, .7, .7); } g.fillStyle = on ? tono([1, .55 + golpe * .4, .2 + golpe * .5], 1, 1) : mat([.7, .35, .2], .9); g.fillRect(-.16, -.472, .22, .032);
    if (golpe) { g.strokeStyle = tono([1, .85, .5], 1, golpe); g.lineWidth = .010; for (let i = 0; i < 9; i++) { const w = Math.PI * (1.05 + i * .11), r = .06 + (1 - golpe) * .26; linea(g, [[-.05 + Math.cos(w) * r, -.47 + Math.sin(w) * r], [-.05 + Math.cos(w) * (r + .05), -.47 + Math.sin(w) * (r + .05)]]); } }
  },
  torre(g, on, t) {
    g.lineWidth = .026; g.strokeStyle = mat(MADERA2, .55); linea(g, [[-.28, -.12], [.24, -.55]], [[.28, -.12], [-.24, -.55]], [[-.24, -.55], [.21, -.95]], [[.24, -.55], [-.21, -.95]]); g.strokeStyle = mat(MADERA2, .8); linea(g, [[-.25, -.52], [.25, -.52]]);
    for (const [a, z, k] of [[-.30, -.20, 1.05], [.30, .20, .4]]) { g.fillStyle = mat(MADERA, k); poli(g, [[a - .032, 0], [z - .026, -1.03], [z + .026, -1.03], [a + .032, 0]]); g.fill(); }
    g.lineWidth = .016; g.strokeStyle = mat(MADERA, .85); for (let i = 0; i < 10; i++) linea(g, [[-.055, -.05 - i * .10], [.055, -.05 - i * .10]]); linea(g, [[-.055, 0], [-.055, -1]], [[.055, 0], [.055, -1]]);
    g.fillStyle = rampa(g, -.34, 0, .34, 0, MADERA, 1.1, .45); g.fillRect(-.34, -1.06, .68, .055); g.lineWidth = .02; g.strokeStyle = mat(MADERA, .8); linea(g, [[-.32, -1.05], [-.32, -1.24]], [[.32, -1.05], [.32, -1.24]], [[-.32, -1.22], [.32, -1.22]], [[-.32, -1.14], [.32, -1.14]], [[.32, -1.24], [.32, -1.42], [.26, -1.42]]);
    const l = on ? .85 + .15 * Math.sin(t * 2.3) : .32, r = g.createRadialGradient(.26, -1.36, 0, .26, -1.36, .42); r.addColorStop(0, `rgba(255,196,96,${.55 * l})`); r.addColorStop(1, 'rgba(255,196,96,0)'); g.fillStyle = r; g.fillRect(-.16, -1.78, .84, .84); g.fillStyle = `rgba(255,214,130,${.35 + l * .65})`; g.fillRect(.236, -1.395, .048, .065); g.lineWidth = .01; g.strokeRect(.236, -1.395, .048, .065);
  }
};
function pintaCampo(g, t, dt) {
  if (!campo) return; campo.tiendas.forEach((d, i) => { luces[i] = mz(luces[i], quien[i] && modo !== 'error' ? 1 : 0, Math.min(1, dt * 4)); vidaTienda(g, d, cols[i], luces[i], t); });
  const dentro = Object.entries(oficio);
  for (const k of Object.keys(PUESTO)) if (campo[k]) { const q = dentro.find(x => x[1] === k); enSitio(g, campo[k], () => PUESTO[k](g, !!q && crias[q[0]].v >= 1, t)); }
}
const luces = [0, 0, 0, 0];
let N, I, hecho = '', colHecho = null, cuandoHecho = 0;               // las dos capas quietas y con qué se pintaron
function capas(w, h, ahora) {
  const ver = al > 90 && h > 420; N.style.display = I.style.display = ver ? '' : 'none'; if (!ver) return false;
  const k = Math.min(devicePixelRatio || 1, 1.5), f = [w, h, k, cx, sy, al, JSON.stringify(campo)].join(), igual = f === hecho;
  if (igual && Math.max(...col.map((v, i) => Math.abs(v - colHecho[i]))) < .012) return true;
  if (igual && ahora - cuandoHecho < 140) return true; cuandoHecho = ahora; colHecho = col.slice();
  for (const [c, fuego] of igual ? [[I, true]] : [[N, false], [I, true]]) { c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); lumbre = fuego ? 1 : 0; paisaje(g, w, h, fuego); }
  hecho = f; return true;
}
function lena(g) {
  const s = al, u = (x, y) => [cx + x * s, sy + y * s]; g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const w = Math.PI * (1.08 + i / 8 * .84), r = s * (.040 + .010 * Math.sin(i * 5.1)); piedra(g, ...u(Math.cos(w) * .43, Math.sin(w) * .10 + .01), r, .5, i); }
  const br = g.createRadialGradient(cx, sy - s * .02, 0, cx, sy - s * .02, s * .30); br.addColorStop(0, tono(mzc(col, [1, .7, .3], .6), 1.2, .30 + .65 * lumbre)); br.addColorStop(1, tono(col, .6, 0)); g.save(); g.translate(0, sy); g.scale(1, .36); g.translate(0, -sy); g.fillStyle = br; g.fillRect(cx - s * .4, sy - s * .4, s * .8, s * .8); g.restore();
  [[-.33, .03, .16, -.13], [.33, .04, -.15, -.15], [-.24, -.06, .29, .055], [.22, -.06, -.29, .065], [-.08, .085, .06, -.16]].forEach(q => {
    const p = u(q[0], q[1]), r = u(q[2], q[3]), l = g.createLinearGradient(p[0], p[1], r[0], r[1]); l.addColorStop(0, mat(MADERA2, .55)); l.addColorStop(.55, mat([.3, .15, .1], .9)); l.addColorStop(1, tono(mzc(col, [1, .5, .2], .6), 1, .5 + .5 * lumbre)); g.fillStyle = l; hueso(g, p, r, s * .036, s * .026);
    g.fillStyle = mat(MADERA, .9); g.beginPath(); g.ellipse(p[0], p[1], s * .024, s * .036, 0, 0, 7); g.fill(); g.strokeStyle = mat(MADERA2, .4); g.lineWidth = s * .005; g.beginPath(); g.ellipse(p[0], p[1], s * .012, s * .019, 0, 0, 7); g.stroke();
  });
  for (let i = 0; i < 11; i++) { const w = i / 10 * Math.PI, r = s * (.046 + .013 * Math.sin(i * 4.3)); piedra(g, ...u(Math.cos(w) * .45, Math.sin(w) * .115 + .02), r, 1, i + 20); }
}
function piedra(g, x, y, r, k, n) {
  const lado = Math.sign(cx - x) || 1, l = g.createRadialGradient(x + lado * r * .5, y - r * .7, 0, x, y, r * 1.6); l.addColorStop(0, mat([.78, .72, .70], 1.05 * k)); l.addColorStop(.6, mat([.42, .40, .44], .45)); l.addColorStop(1, '#0a080c'); g.fillStyle = l; g.beginPath();
  for (let i = 0; i < 8; i++) { const w = i / 8 * 6.283, q = r * (.88 + azar(n * 9 + i) * .28), p = [x + Math.cos(w) * q * 1.32, y + Math.sin(w) * q * .92]; i ? g.lineTo(...p) : g.moveTo(...p); } g.closePath(); g.fill();
}
/** Sin aceleración gráfica: la misma llama, dibujada con lenguas. */
function llamaSimple(f) {
  const rgb = z => col.map(v => Math.round(mz(v, 1, z) * 255 * (1 - frio * .6)));
  [[1, .16, 0], [.74, .12, .3], [.45, .075, .75]].forEach(([h, an, z], i) => { const H = al * talla * (.28 + f * .62) * h, W = al * talla * an * (1 + f * .4), m = Math.sin(reloj * (4 + i) + i) * W * .5; a.fillStyle = `rgb(${rgb(z)})`; a.beginPath(); a.moveTo(cx - W, sy - al * .04); a.bezierCurveTo(cx - W * 1.3, sy - H * .5, cx - W * .2 + m, sy - H * .6, cx + m, sy - H); a.bezierCurveTo(cx + W * .3 + m, sy - H * .6, cx + W * 1.3, sy - H * .5, cx + W, sy - al * .04); a.fill(); });
}
/** La sombra de una criatura, estirada en contra del fuego. */
function sombra(g, o) { const dx = o.x - cx, l = Math.min(1, Math.abs(dx) / al); g.fillStyle = `rgba(0,0,0,${.34 + lumbre * .22})`; g.beginPath(); g.ellipse(o.x + Math.sign(dx) * o.esc * .16 * l, o.y + o.esc * .005, o.esc * (.20 + .16 * l), o.esc * .045, 0, 0, 7); g.fill(); }
function chispa(x, y, d, nota) { if (chispas.length < 220) chispas.push({ x, y, x0: x, y0: y, d, nota, v: 0, l: d ? 1.1 + Math.random() * .8 : 1.2 + Math.random() * 1.8, k: Math.random() * 6.3, s: .6 + Math.random() }); }
function pintar(ahora) {
  if (!vivo) return; requestAnimationFrame(pintar); if (document.body.classList.contains('chat') && ahora - antes < 700) return; if (ahora - antes < (modo !== 'escucha' && modo !== 'habla' && !document.hasFocus() ? 96 : modo === 'reposo' ? 46 : 30)) return;   // con otra ventana delante, a lo mínimo
 
  const lento = quieto.matches ? .15 : 1, dt = Math.min(.08, (ahora - antes) / 1000); antes = ahora; reloj += dt * lento;
  const k = Math.min(devicePixelRatio || 1, 1.75), w = A.clientWidth, h = A.clientHeight; if (!w || !h || !al) return;
  if (w !== ancho || h !== alto || k !== dpr) { ancho = w; alto = h; dpr = k; for (const c of [A, B]) { c.width = Math.round(w * k); c.height = Math.round(h * k); } }
  const R = RITMO[modo], q = Math.min(1, dt * 3.2); act = act.map((x, i) => mz(x, R[i], q)); col = col.map((x, i) => mz(x, colM[i], q)); glo *= Math.pow(.05, dt); frio = mz(frio, modo === 'error' ? 1 : 0, q); talla = mz(talla, modo === 'escucha' ? 1.75 : 1, Math.min(1, dt * 4)); fauno = mz(fauno, modo === 'habla' ? 1 : 0, Math.min(1, dt * 5));
  if (modo === 'habla') nivM = .4 + .4 * Math.sin(reloj * 9) * Math.sin(reloj * 3.1); niv = mz(niv, nivM, Math.min(1, dt * 12)); vuelta += dt * act[1] * lento; if (R[1] < .06) { const paso = campo ? 6.2832 : 2.0944, v = Math.round(vuelta / paso) * paso; vuelta = mz(vuelta, v, Math.min(1, dt * 2.6)); }
  const f = Math.min(1.15, act[0] + glo * .3 + niv * .16), lado = al * 1.9 * talla, r = 1.9 / 1.55;
  a.setTransform(k, 0, 0, k, 0, 0); b.setTransform(k, 0, 0, k, 0, 0); a.clearRect(0, 0, w, h); b.clearRect(0, 0, w, h);
  const temblor = .90 + .06 * Math.sin(reloj * 7.3) + .04 * Math.sin(reloj * 17.1), fondo = capas(w, h, ahora); lumbre = Math.min(1.1, (.10 + f * .95) * temblor) * (1 - frio * .7); if (fondo) I.style.opacity = Math.min(1, lumbre).toFixed(3);
  else { const luz = a.createRadialGradient(cx, sy, 0, cx, sy, al * 1.55), rgb = col.map(v => Math.round(v * 255 * (1 - frio * .6))); luz.addColorStop(0, `rgba(${rgb},${.42 * f})`); luz.addColorStop(.45, `rgba(${rgb},${.12 * f})`); luz.addColorStop(1, `rgba(${rgb},0)`); a.save(); a.translate(0, sy); a.scale(1, .26); a.translate(0, -sy); a.fillStyle = luz; a.fillRect(cx - al * 1.6, sy - al * 1.6, al * 3.2, al * 3.2); a.restore(); }
  const baile = BAILE[modo], fiesta = modo === 'habla' || modo === 'escucha' || !campo; pintaCampo(a, reloj, dt);
  crias.slice(0, campo ? 4 : 3).map(c => {
    const of = oficio[c.i], va = of && campo ? of : fiesta || quien[c.i] ? 'fuego' : 'tienda'; if (va !== c.en) { c.en = va; c.v = c.esc ? 0 : 1; c.de = [c.x, c.y, c.esc]; } if (c.v < 1) c.v = Math.min(1, c.v + dt * (fiesta ? 1.7 : .85));
    const dentro = quien[c.i] || modo === 'habla' || modo === 'escucha', curro = va !== 'fuego' && va !== 'tienda' ? OFICIO[va] : null, mv = c.v < 1 ? ['anda1', 'anda2'] : curro ? curro[0] : dentro ? baile : modo === 'error' ? BAILE.error : BAILE.reposo, co = reloj * (c.v < 1 ? 3.4 : curro ? curro[1] : dentro ? act[2] : .28) + c.i * .77 + (dentro ? c.i : 0), i0 = Math.floor(co) % mv.length, u = suave(Math.min(1, (co % 1) * 1.6)), des = mezcla(POSE[mv[i0]], POSE[mv[(i0 + 1) % mv.length]], u);
    c.p = mezcla(c.p, des, Math.min(1, dt * 9)); c.br = mz(c.br, quien[c.i] && modo !== 'error' ? 1 : modo === 'habla' || modo === 'escucha' ? .6 : c.en === 'torre' ? .9 : campo ? .62 : .15, q);
    const an = (campo ? c.ang : c.solas) + vuelta, s = Math.sin(an); let x = cx + Math.cos(an) * al * (.80 + (talla - 1) * .28) * Math.min(1, (w * .5 - al * .22) / (al * (.80 + (talla - 1) * .28))); let y = sy + s * al * .17 - al * .02, esc = al * (.90 + s * .14), mira = x > cx ? -1 : 1;
    if (va === 'tienda') { const d = campo.tiendas[c.i]; x = d.x + (d.x < cx ? .16 : -.16) * d.s; y = d.y + .10 * d.s; esc = d.s * .90; } else if (curro) { const d = campo[va]; x = d.x - curro[2] * d.s * { mesa: .56, cofre: .46, yunque: .44, torre: .04 }[va]; y = d.y - (va === 'torre' ? 1.05 * d.s : -.01); esc = d.s * (va === 'torre' ? .74 : .92); mira = curro[2]; }
    if (c.v < 1) { const u = suave(c.v); mira = x > c.de[0] ? 1 : -1; x = mz(c.de[0], x, u); y = mz(c.de[1], y, u); esc = mz(c.de[2], esc, u); }
    c.x = x; c.y = y; c.esc = esc; return { c, x, y, esc, s: va === 'fuego' ? s : y > sy + al * .02 ? 1 : -1, mira, resp: Math.sin(reloj * 2 + c.i) * .004 };
  }).sort((p, q2) => p.s - q2.s).forEach(o => { const g = o.s < -.15 ? a : b; g.globalAlpha = 1; if (o.c.en !== 'torre') sombra(g, o); pintaCria(g, o.c, o.x, o.y + o.resp * al, o.esc, o.mira, reloj); });
  lena(a);
  if (!gl) llamaSimple(f); else { const px = Math.round(lado * k * .75), py = Math.round(al * 1.55 * talla * k * .75); if (F.width !== px || F.height !== py) { F.width = px; F.height = py; } F.style.cssText += `;left:${cx - lado / 2}px;top:${sy - al * 1.47 * talla}px;width:${lado}px;height:${al * 1.55 * talla}px`;
  gl.viewport(0, 0, px, py); gl.uniform1f(U.t, reloj); gl.uniform1f(U.f, f); gl.uniform1f(U.v, niv * lento); gl.uniform1f(U.frio, frio); gl.uniform1f(U.r, r); gl.uniform3fv(U.c, col); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  let flauta = null; if (fauno > .02) flauta = pintaFauno(b, cx + al * .36, sy + al * .15, al * .86, reloj, fauno);
  const n = (modo === 'busca' ? 70 : 16 * f + glo * 60) * dt * lento; for (let i = 0; i < n || Math.random() < n - Math.floor(n) && i < n + 1 && i === Math.floor(n); i++) { if (i > 12) break; chispa(cx + (Math.random() - .5) * al * .36, sy - al * talla * (.1 + Math.random() * .35 * f), modo === 'busca' ? meta : null); }
  if (flauta && modo === 'habla' && Math.random() < dt * 7) chispa(flauta[0], flauta[1], null, true);
  if (campo && f > .2) for (let i = 0; i < 6; i++) { const u = (reloj * .055 + i / 6) % 1, x = cx + Math.sin(reloj * .3 + i * 2.1) * al * .10 + u * al * .34, y = sy - al * talla * (.75 + u * 1.1), R = al * (.10 + u * .34), l = a.createRadialGradient(x, y, 0, x, y, R); l.addColorStop(0, `rgba(150,140,150,${.10 * Math.sin(u * Math.PI)})`); l.addColorStop(1, 'rgba(150,140,150,0)'); a.fillStyle = l; a.fillRect(x - R, y - R, R * 2, R * 2); }
  b.globalCompositeOperation = 'lighter'; chispas = chispas.filter(c => {
    c.v += dt * lento / c.l; if (c.v >= 1) return false; if (c.d) { const u = suave(c.v), bx = (c.x0 + c.d.x) / 2 + Math.sin(c.k) * al * .25, by = Math.min(c.y0, c.d.y) - al * .10 * c.s; c.x = (1 - u) * (1 - u) * c.x0 + 2 * u * (1 - u) * bx + u * u * c.d.x; c.y = (1 - u) * (1 - u) * c.y0 + 2 * u * (1 - u) * by + u * u * c.d.y; } else { c.x += (Math.sin(reloj * 3 + c.k) * 14 - (c.nota ? 34 : 0)) * dt; c.y -= al * (c.nota ? .20 : .42) * c.s * dt * lento; }
    const o = c.d ? 1 : 1 - c.v, t = (c.nota ? 2.6 : 1.15) * c.s; b.fillStyle = `rgba(${col.map(v => Math.round(mz(v, 1, .45) * 255))},${o})`; b.beginPath(); b.arc(c.x, c.y, t, 0, 7); b.fill(); if (c.nota) { b.fillRect(c.x + t * .7, c.y - t * 4.4, 1.2, t * 4.4); b.fillRect(c.x + t * .7, c.y - t * 4.4, t * 2, 1.8); } return true;
  }); b.globalCompositeOperation = 'source-over';
}
const andar = () => { if (!vivo && !document.hidden && a) { vivo = true; antes = performance.now(); requestAnimationFrame(pintar); } };
function preparar() {
  const so = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(pr, x); }; pr = gl.createProgram(); so(gl.VERTEX_SHADER, VS); so(gl.FRAGMENT_SHADER, FS); gl.bindAttribLocation(pr, 0, 'p'); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); for (const n of ['t', 'f', 'v', 'frio', 'r', 'c']) U[n] = gl.getUniformLocation(pr, n);
}
return {
  montar(x, y, z) { A = x; F = y; B = z; N = document.createElement('canvas'); I = document.createElement('canvas'); for (const c of [N, I]) { c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'; c.setAttribute('aria-hidden', 'true'); c.className = 'fondo'; } A.parentNode.prepend(N, I); a = A.getContext('2d'); b = B.getContext('2d'); gl = F.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) { andar(); document.addEventListener('visibilitychange', () => { if (document.hidden) vivo = false; else andar(); }); return true; } preparar(); F.addEventListener('webglcontextlost', e => { e.preventDefault(); vivo = false; }); F.addEventListener('webglcontextrestored', () => { preparar(); andar(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) vivo = false; else andar(); }); andar(); return true; },
  apagar() { modo = 'apagada'; act = RITMO.apagada.slice(); },
  estado(m) { modo = RITMO[m] ? m : 'reposo'; nivM = 0; }, quien(l) { quien = l.slice(); }, campo(d) { campo = d; }, oficio(o) { oficio = o || {}; }, colores(l) { cols = l; }, color(c) { colM = c.slice(); }, sitio(x, y, h) { cx = x; sy = y; al = h; }, destino(d) { meta = d; }, nivel(v) { nivM = v; }, golpe() { glo = 1; }
};
})();
