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
void main(){
  vec2 q=vec2((u.x-.5)*2.*r,u.y);float y=max(q.y-.07,0.)/(.28+f*.62);
  float w=b(vec2(q.x*2.6,q.y*2.2-t*1.5));
  q.x+=(w-.5)*(.12+y*.62)+v*.10*sin(q.y*20.-t*13.)*y;
  float a=.30+f*.10, borde=a*(1.-pow(min(y,1.),1.35))*smoothstep(-.06,.10,u.y-.02);
  float l=b(vec2(q.x*4.2,q.y*3.1-t*2.5)+w);
  float d=borde-abs(q.x)*(.72+l*.75)-(l-.42)*min(y,1.)*.42-max(y-.78,0.)*.9;
  float m=smoothstep(0.,.05,d), k=smoothstep(.05,.21,d+(.5-y)*.06);
  float raya=smoothstep(.42,.58,abs(fract((l*3.4+w*1.7))-.5)*2.);
  vec3 z=mix(c*.55,c,smoothstep(0.,.08,d)); z=mix(z,mix(c,vec3(1.,.80,.42),.72),k); z=mix(z,vec3(1.,.96,.82),smoothstep(.17,.33,d));
  z*=mix(1.,.42+.58*raya,.62*(1.-k*.55)); z=mix(z,vec3(dot(z,vec3(.3)))*.9,frio);
  float al=m*(1.-.55*smoothstep(.72,1.,y)), halo=exp(-dot(q-vec2(0.,.2),q-vec2(0.,.2))*4.6)*.20*(.5+f)*smoothstep(1.,.6,abs(u.x*2.-1.))*smoothstep(1.,.6,u.y)*smoothstep(0.,.12,u.y);
  gl_FragColor=vec4(z*al+c*halo*(1.-frio),al*.94);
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
  const e = esqueleto(c.p), li = cols[c.i], bri = c.br, rim = quien[c.i] ? li : campo ? li.map(v => v * .72) : [.62, .30, .20]; g.save(); g.translate(x, y - (e.suelo + c.p.y) * s); g.scale(s * mira, s);
  const css = (k, al) => `rgba(${rim.map(v => Math.round(Math.min(1, v * k) * 255))},${al})`;
  g.fillStyle = g.strokeStyle = css(1.1, .22 + bri * .78); g.save(); g.translate(.0085, -.0035); cuerpo(g, c.i, c.p, e, t); g.restore();
  g.fillStyle = g.strokeStyle = '#080203'; cuerpo(g, c.i, c.p, e, t);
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
  g.fillStyle = g.strokeStyle = '#0a0303'; dibuja(); g.fillStyle = '#fff3d6'; g.beginPath(); const o = D(e.ca, 112, .033); g.ellipse(o[0], o[1], .010, .0045, .3, 0, 7); g.fill(); g.restore();
  return [x - fin[0] * s, y - (e.suelo + p.y) * s + fin[1] * s];
}
/* ---------- el campamento ---------- */
const tono = (c, k, o) => `rgba(${c.map(v => Math.round(Math.min(1, v * k) * 255))},${o})`;
const poli = (g, l) => { g.beginPath(); l.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); };
const linea = (g, ...l) => { g.beginPath(); l.forEach(q => q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };
function enSitio(g, d, f) { g.save(); g.translate(d.x, d.y); g.scale(d.s, d.s); g.lineJoin = g.lineCap = 'round'; f(); g.restore(); }
/** Tienda de campaña: encendida por dentro si su criatura está elegida. */
function tienda(g, d, c, luz, t) {
  enSitio(g, d, () => {
    const m = d.x < cx ? 1 : -1; g.scale(m, 1); const p = .55 + .45 * Math.sin(t * 5 + d.x) * .3;
    g.fillStyle = '#0c0504'; poli(g, [[-.30, 0], [.02, -.66], [.42, -.56], [.70, -.02]]); g.fill();                 // el lateral, hacia el fuego
    poli(g, [[-.42, .02], [-.02, -.70], [.34, .02]]); g.fill();
    const l = g.createRadialGradient(-.03, -.12, 0, -.03, -.12, .5); l.addColorStop(0, tono(c, 1.25, .16 + luz * .8 * p)); l.addColorStop(1, tono(c, .5, .03 + luz * .22)); g.fillStyle = l; poli(g, [[-.20, .02], [-.02, -.52], [.13, .02]]); g.fill();
    g.fillStyle = '#0c0504'; poli(g, [[-.02, -.60], [.05, -.30], [.20, .02], [.34, .02]]); g.fill(); poli(g, [[-.02, -.60], [-.12, -.28], [-.28, .02], [-.42, .02]]); g.fill();
    g.strokeStyle = tono(c, 1, .35 + luz * .6); g.lineWidth = .011;
    linea(g, [[-.42, .02], [-.02, -.70], [.34, .02]], [[-.02, -.70], [.42, -.56], [.70, -.02]], [[-.28, .02], [-.11, -.28], [-.02, -.60], [.05, -.30], [.20, .02]], [[-.02, -.70], [-.02, -.80]], [[-.42, .02], [-.55, .05]], [[.70, -.02], [.80, .03]]);
    g.lineWidth = .005; for (let i = 1; i < 8; i++) { const u = i / 8; linea(g, [[mz(-.02, .42, u) + .02, mz(-.70, -.56, u) + .05], [mz(.34, .70, u) - .05, mz(.02, -.02, u) - .10 - .06 * Math.sin(i * 4)]]); }
    g.fillStyle = tono(c, 1, .5 + luz * .5); const f = Math.sin(t * 3 + d.x) * .02; poli(g, [[-.02, -.86], [.15, -.82 + f], [-.02, -.76]]); g.fill();        // banderín
  });
}
const PUESTO = {
  mesa(g, c, on, t) {
    g.fillStyle = '#0c0504'; g.fillRect(-.36, -.40, .70, .05); for (const x of [-.31, .24]) { g.fillRect(x, -.36, .05, .37); }
    linea(g, [[-.36, -.40], [.34, -.40], [.34, -.35], [-.36, -.35], [-.36, -.40]], [[-.31, -.35], [-.31, 0]], [[.29, -.35], [.29, 0]], [[-.26, -.12], [.24, -.12]]);
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#c9a27c' : '#e2c6a0'; g.globalAlpha = on ? .95 : .5; poli(g, [[-.06 + i * .02, -.415 - i * .012], [.17 + i * .015, -.42 - i * .012], [.19 + i * .015, -.405 - i * .012], [-.05 + i * .02, -.400 - i * .012]]); g.fill(); }
    g.beginPath(); g.ellipse(.10, -.02, .055, .022, .2, 0, 7); g.ellipse(-.05, -.01, .05, .02, -.2, 0, 7); g.fill(); g.globalAlpha = 1;
    g.fillStyle = '#e8d3b0'; g.fillRect(-.27, -.52, .035, .12); g.fillStyle = tono([1, .75, .3], 1, .95); const h = .07 + .012 * Math.sin(t * 11); g.beginPath(); g.moveTo(-.275, -.52); g.quadraticCurveTo(-.285, -.555, -.252, -.52 - h); g.quadraticCurveTo(-.215, -.55, -.232, -.52); g.fill();
  },
  cofre(g, c, on, t) {
    g.fillStyle = '#0c0504'; g.fillRect(-.27, -.26, .54, .27); const a = on ? -1.15 + Math.sin(t * 3) * .04 : 0; g.save(); g.translate(-.27, -.26); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(0, -.17, .54, -.17, .54, 0); g.closePath(); g.fill(); g.stroke(); linea(g, [[.12, -.10], [.12, 0]], [[.42, -.10], [.42, 0]]); g.restore();
    linea(g, [[-.27, -.26], [.27, -.26], [.27, .01], [-.27, .01], [-.27, -.26]], [[-.15, -.26], [-.15, .01]], [[.15, -.26], [.15, .01]]); g.fillStyle = tono([1, .72, .3], 1, .9); g.fillRect(-.03, -.25, .06, .075);
    if (on) for (let i = 0; i < 5; i++) { const u = (t * .5 + i / 5) % 1; g.save(); g.translate(-.16 + i * .08 + Math.sin(t * 2 + i) * .03, -.28 - u * .34); g.rotate(Math.sin(t * 3 + i) * .6); g.globalAlpha = 1 - u; g.fillStyle = '#e2c6a0'; g.fillRect(-.035, -.045, .07, .09); g.restore(); }
    else { g.fillStyle = '#c9a27c'; g.globalAlpha = .7; poli(g, [[.02, -.28], [.10, -.36], [.16, -.31], [.12, -.26]]); g.fill(); g.globalAlpha = 1; }
  },
  yunque(g, c, on, t) {
    g.fillStyle = '#0c0504'; poli(g, [[-.17, 0], [-.14, -.22], [.14, -.22], [.17, 0]]); g.fill(); linea(g, [[-.17, 0], [-.14, -.22]], [[.14, -.22], [.17, 0]], [[-.06, -.2], [-.07, 0]], [[.05, -.2], [.06, 0]]);
    poli(g, [[-.34, -.42], [.20, -.42], [.20, -.35], [.09, -.33], [.07, -.27], [.14, -.22], [-.14, -.22], [-.07, -.27], [-.09, -.33], [-.22, -.35]]); g.fill(); g.stroke();
    const golpe = on ? Math.max(0, 1 - ((t * 1.1) % 1) * 4) : 0; g.fillStyle = tono([1, .55 + golpe * .4, .2 + golpe * .5], 1, on ? .95 : .35); g.fillRect(-.16, -.45, .22, .032);
    if (golpe) { g.strokeStyle = tono([1, .85, .5], 1, golpe); for (let i = 0; i < 9; i++) { const w = Math.PI * (1.05 + i * .11), r = .06 + (1 - golpe) * .26; linea(g, [[-.05 + Math.cos(w) * r, -.45 + Math.sin(w) * r], [-.05 + Math.cos(w) * (r + .05), -.45 + Math.sin(w) * (r + .05)]]); } }
  },
  torre(g, c, on, t) {
    g.fillStyle = '#0c0504'; for (const [a, z] of [[-.30, -.20], [.30, .20]]) { poli(g, [[a - .025, 0], [z - .02, -1.02], [z + .02, -1.02], [a + .025, 0]]); g.fill(); g.stroke(); }
    linea(g, [[-.28, -.15], [.24, -.55]], [[.28, -.15], [-.24, -.55]], [[-.24, -.55], [.21, -.95]], [[.24, -.55], [-.21, -.95]], [[-.25, -.50], [.25, -.50]]); for (let i = 0; i < 9; i++) linea(g, [[-.05, -.06 - i * .11], [.05, -.06 - i * .11]]); linea(g, [[-.05, 0], [-.05, -1]], [[.05, 0], [.05, -1]]);
    g.fillRect(-.32, -1.05, .64, .045); g.strokeRect(-.32, -1.05, .64, .045); linea(g, [[-.31, -1.05], [-.31, -1.22], [.31, -1.22], [.31, -1.05]]);
    const l = .6 + .25 * Math.sin(t * 2.3); g.fillStyle = tono([1, .72, .3], 1, on ? l + .15 : .35); g.beginPath(); g.arc(.31, -1.29, .034, 0, 7); g.fill(); linea(g, [[.31, -1.22], [.31, -1.26]]);
  }
};
function pintaCampo(g, t) {
  if (!campo) return; campo.tiendas.forEach((d, i) => tienda(g, d, cols[i], quien[i] && modo !== 'error' ? 1 : 0, t));
  const dentro = Object.entries(oficio);
  for (const k of Object.keys(PUESTO)) { const q = dentro.find(x => x[1] === k), on = !!q && crias[q[0]].v >= 1, c = q ? cols[q[0]] : col; enSitio(g, campo[k], () => { if (k === 'yunque' || k === 'torre') { /* igual a los dos lados */ } g.strokeStyle = tono(c, 1, q ? .95 : .42); g.lineWidth = .010; PUESTO[k](g, c, on, t); }); }
}
function lena(g) {
  const s = al; g.fillStyle = '#0b0303'; g.strokeStyle = `rgba(${col.map(v => Math.round(v * 255))},.75)`; g.lineWidth = Math.max(1, s * .006); g.lineCap = 'round';
  [[-.30, .02, .16, -.10], [.30, .03, -.15, -.12], [-.22, -.05, .27, .045], [.20, -.05, -.26, .055]].forEach(q => { const p = [cx + q[0] * s, sy + q[1] * s], r = [cx + q[2] * s, sy + q[3] * s]; hueso(g, p, r, s * .030, s * .022); g.beginPath(); for (let i = 0; i < 4; i++) { const u = .12 + i * .2, w = u + .13; g.moveTo(mz(p[0], r[0], u), mz(p[1], r[1], u) - s * .012 * (i % 2 ? 1 : -.4)); g.lineTo(mz(p[0], r[0], w), mz(p[1], r[1], w) - s * .010 * (i % 2 ? 1 : -.4)); } g.stroke(); });
  for (let i = 0; i < 13; i++) { const w = i / 12 * Math.PI, x = cx + Math.cos(w) * s * .44, y = sy + Math.sin(w) * s * .10 + s * .015, r = s * (.036 + .012 * Math.sin(i * 5.1)); g.beginPath(); g.ellipse(x, y, r * 1.35, r, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x, y, r * 1.35, r, 0, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
}
/** Sin aceleración gráfica: la misma llama, dibujada con lenguas. */
function llamaSimple(f) {
  const rgb = z => col.map(v => Math.round(mz(v, 1, z) * 255 * (1 - frio * .6)));
  [[1, .16, 0], [.74, .12, .3], [.45, .075, .75]].forEach(([h, an, z], i) => { const H = al * talla * (.28 + f * .62) * h, W = al * talla * an * (1 + f * .4), m = Math.sin(reloj * (4 + i) + i) * W * .5; a.fillStyle = `rgb(${rgb(z)})`; a.beginPath(); a.moveTo(cx - W, sy - al * .04); a.bezierCurveTo(cx - W * 1.3, sy - H * .5, cx - W * .2 + m, sy - H * .6, cx + m, sy - H); a.bezierCurveTo(cx + W * .3 + m, sy - H * .6, cx + W * 1.3, sy - H * .5, cx + W, sy - al * .04); a.fill(); });
}
function chispa(x, y, d, nota) { if (chispas.length < 220) chispas.push({ x, y, x0: x, y0: y, d, nota, v: 0, l: d ? 1.1 + Math.random() * .8 : 1.2 + Math.random() * 1.8, k: Math.random() * 6.3, s: .6 + Math.random() }); }
function pintar(ahora) {
  if (!vivo) return; requestAnimationFrame(pintar); if (ahora - antes < (modo === 'reposo' ? 30 : 15)) return;
  const lento = quieto.matches ? .15 : 1, dt = Math.min(.08, (ahora - antes) / 1000); antes = ahora; reloj += dt * lento;
  const k = Math.min(devicePixelRatio || 1, 1.75), w = A.clientWidth, h = A.clientHeight; if (!w || !h || !al) return;
  if (w !== ancho || h !== alto || k !== dpr) { ancho = w; alto = h; dpr = k; for (const c of [A, B]) { c.width = Math.round(w * k); c.height = Math.round(h * k); } }
  const R = RITMO[modo], q = Math.min(1, dt * 3.2); act = act.map((x, i) => mz(x, R[i], q)); col = col.map((x, i) => mz(x, colM[i], q)); glo *= Math.pow(.05, dt); frio = mz(frio, modo === 'error' ? 1 : 0, q); talla = mz(talla, modo === 'escucha' ? 1.75 : 1, Math.min(1, dt * 4)); fauno = mz(fauno, modo === 'habla' ? 1 : 0, Math.min(1, dt * 5));
  if (modo === 'habla') nivM = .4 + .4 * Math.sin(reloj * 9) * Math.sin(reloj * 3.1); niv = mz(niv, nivM, Math.min(1, dt * 12)); vuelta += dt * act[1] * lento; if (R[1] < .06) { const paso = campo ? 6.2832 : 2.0944, v = Math.round(vuelta / paso) * paso; vuelta = mz(vuelta, v, Math.min(1, dt * 2.6)); }
  const f = Math.min(1.15, act[0] + glo * .3 + niv * .16), lado = al * 1.9 * talla, r = 1.9 / 1.55;
  a.setTransform(k, 0, 0, k, 0, 0); b.setTransform(k, 0, 0, k, 0, 0); a.clearRect(0, 0, w, h); b.clearRect(0, 0, w, h);
  const luz = a.createRadialGradient(cx, sy, 0, cx, sy, al * 1.55); const rgb = col.map(v => Math.round(v * 255 * (1 - frio * .6))); luz.addColorStop(0, `rgba(${rgb},${.42 * f})`); luz.addColorStop(.45, `rgba(${rgb},${.12 * f})`); luz.addColorStop(1, `rgba(${rgb},0)`); a.save(); a.translate(0, sy); a.scale(1, .26); a.translate(0, -sy); a.fillStyle = luz; a.fillRect(cx - al * 1.6, sy - al * 1.6, al * 3.2, al * 3.2); a.restore();
  const baile = BAILE[modo], fiesta = modo === 'habla' || modo === 'escucha' || !campo; pintaCampo(a, reloj);
  crias.slice(0, campo ? 4 : 3).map(c => {
    const of = oficio[c.i], va = of && campo ? of : fiesta || quien[c.i] ? 'fuego' : 'tienda'; if (va !== c.en) { c.en = va; c.v = c.esc ? 0 : 1; c.de = [c.x, c.y, c.esc]; } if (c.v < 1) c.v = Math.min(1, c.v + dt * (fiesta ? 1.7 : .85));
    const dentro = quien[c.i] || modo === 'habla' || modo === 'escucha', curro = va !== 'fuego' && va !== 'tienda' ? OFICIO[va] : null, mv = c.v < 1 ? ['anda1', 'anda2'] : curro ? curro[0] : dentro ? baile : modo === 'error' ? BAILE.error : BAILE.reposo, co = reloj * (c.v < 1 ? 3.4 : curro ? curro[1] : dentro ? act[2] : .28) + c.i * .77 + (dentro ? c.i : 0), i0 = Math.floor(co) % mv.length, u = suave(Math.min(1, (co % 1) * 1.6)), des = mezcla(POSE[mv[i0]], POSE[mv[(i0 + 1) % mv.length]], u);
    c.p = mezcla(c.p, des, Math.min(1, dt * 9)); c.br = mz(c.br, quien[c.i] && modo !== 'error' ? 1 : modo === 'habla' || modo === 'escucha' ? .6 : c.en === 'torre' ? .9 : campo ? .42 : .15, q);
    const an = (campo ? c.ang : c.solas) + vuelta, s = Math.sin(an); let x = cx + Math.cos(an) * al * (.80 + (talla - 1) * .28) * Math.min(1, (w * .5 - al * .22) / (al * (.80 + (talla - 1) * .28))); let y = sy + s * al * .17 - al * .02, esc = al * (.80 + s * .13), mira = x > cx ? -1 : 1;
    if (va === 'tienda') { const d = campo.tiendas[c.i]; x = d.x - (d.x < cx ? .02 : -.02) * d.s; y = d.y + .05 * d.s; esc = d.s * .62; } else if (curro) { const d = campo[va]; x = d.x - curro[2] * d.s * { mesa: .56, cofre: .46, yunque: .44, torre: .04 }[va]; y = d.y - (va === 'torre' ? 1.05 * d.s : -.01); esc = d.s * (va === 'torre' ? .74 : .92); mira = curro[2]; }
    if (c.v < 1) { const u = suave(c.v); mira = x > c.de[0] ? 1 : -1; x = mz(c.de[0], x, u); y = mz(c.de[1], y, u); esc = mz(c.de[2], esc, u); }
    c.x = x; c.y = y; c.esc = esc; return { c, x, y, esc, s: va === 'fuego' ? s : y > sy + al * .02 ? 1 : -1, mira, resp: Math.sin(reloj * 2 + c.i) * .004 };
  }).sort((p, q2) => p.s - q2.s).forEach(o => { const g = o.s < -.15 ? a : b; g.globalAlpha = 1; pintaCria(g, o.c, o.x, o.y + o.resp * al, o.esc, o.mira, reloj); });
  lena(a);
  if (!gl) llamaSimple(f); else { const px = Math.round(lado * k * .75), py = Math.round(al * 1.55 * talla * k * .75); if (F.width !== px || F.height !== py) { F.width = px; F.height = py; } F.style.cssText += `;left:${cx - lado / 2}px;top:${sy - al * 1.47 * talla}px;width:${lado}px;height:${al * 1.55 * talla}px`;
  gl.viewport(0, 0, px, py); gl.uniform1f(U.t, reloj); gl.uniform1f(U.f, f); gl.uniform1f(U.v, niv * lento); gl.uniform1f(U.frio, frio); gl.uniform1f(U.r, r); gl.uniform3fv(U.c, col); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
  let flauta = null; if (fauno > .02) flauta = pintaFauno(b, cx + al * .10, sy + al * .13, al * .98, reloj, fauno);
  const n = (modo === 'busca' ? 70 : 16 * f + glo * 60) * dt * lento; for (let i = 0; i < n || Math.random() < n - Math.floor(n) && i < n + 1 && i === Math.floor(n); i++) { if (i > 12) break; chispa(cx + (Math.random() - .5) * al * .36, sy - al * talla * (.1 + Math.random() * .35 * f), modo === 'busca' ? meta : null); }
  if (flauta && modo === 'habla' && Math.random() < dt * 7) chispa(flauta[0], flauta[1], null, true);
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
  montar(x, y, z) { A = x; F = y; B = z; a = A.getContext('2d'); b = B.getContext('2d'); gl = F.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) { andar(); document.addEventListener('visibilitychange', () => { if (document.hidden) vivo = false; else andar(); }); return true; } preparar(); F.addEventListener('webglcontextlost', e => { e.preventDefault(); vivo = false; }); F.addEventListener('webglcontextrestored', () => { preparar(); andar(); }); document.addEventListener('visibilitychange', () => { if (document.hidden) vivo = false; else andar(); }); andar(); return true; },
  apagar() { modo = 'apagada'; act = RITMO.apagada.slice(); },
  estado(m) { modo = RITMO[m] ? m : 'reposo'; nivM = 0; }, quien(l) { quien = l.slice(); }, campo(d) { campo = d; }, oficio(o) { oficio = o || {}; }, colores(l) { cols = l; }, color(c) { colM = c.slice(); }, sitio(x, y, h) { cx = x; sy = y; al = h; }, destino(d) { meta = d; }, nivel(v) { nivM = v; }, golpe() { glo = 1; }
};
})();
