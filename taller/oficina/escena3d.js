/* La oficina en 3D. Solo pinta: no sabe de IA ni de encargos. La luz viene horneada por partes (noche, día y la lámpara de cada mesa) y se mezcla al vuelo,
   así el ordenador apenas trabaja. oficina.js le dice quién hace qué. */
import { Scene, PerspectiveCamera, WebGLRenderer, TextureLoader, ShaderMaterial, MeshStandardMaterial, MeshBasicMaterial, Mesh, PlaneGeometry, BoxGeometry, Vector2, Vector3, Quaternion, Matrix4, Color, CanvasTexture, HemisphereLight, DirectionalLight, PointLight, Raycaster, Sprite, SpriteMaterial, AdditiveBlending, SRGBColorSpace, NoColorSpace, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter, NearestFilter, ACESFilmicToneMapping, Group, DoubleSide } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const GENTE = ['orion', 'gemini', 'claude', 'chatgpt'], LAM = { gemini: 0, claude: 1, chatgpt: 2 };
const SITIO = { orion: [0, .19, -2.75, 0], gemini: [-3.05, .02, .35, 20], claude: [0, .02, 1.55, 0], chatgpt: [3.05, .02, .35, -20] };
const TONO = { orion: 0xff5a1a, gemini: 0x3a86ff, claude: 0xff7a33, chatgpt: 0x20d696 };
const NOMBRE = { orion: 'ORIÓN', gemini: 'GEMINI', claude: 'CLAUDE', chatgpt: 'CHATGPT' };
const ZONA = { archivo: [[-5.3, 1.1, -2.7], [3.6, 2.4, 3.6]], tablon: [[-5.75, 1, 1.75], [1.9, 2, 1.5]], bandeja: [[5.7, .6, 1.75], [1.7, 1.3, 1.4]], mapas: [[5.25, .6, -2.75], [2.8, 1.3, 2.8]] };
const v3 = (x, y, z) => new Vector3(x, y, z), rad = g => g * Math.PI / 180, mezcla = (a, b, t) => a + (b - a) * t, suave = t => t * t * (3 - 2 * t), tope = (x, a, b) => Math.min(b, Math.max(a, x));
const ARRIBA = v3(0, 1, 0), FRENTE = v3(0, 0, 1);

/* ---------- los huesos ---------- */
const _m = new Matrix4(), _n = new Matrix4(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3();
function marco(u, h) { _a.copy(u).normalize(); _b.copy(h).addScaledVector(_a, -h.dot(_a)).normalize(); _c.crossVectors(_a, _b); return new Matrix4().makeBasis(_a, _b, _c); }
/** Giro que lleva la pareja de direcciones (u0,h0) a (u,h). */
const lleva = (u0, h0, u, h) => new Quaternion().setFromRotationMatrix(marco(u, h).multiply(marco(u0, h0).transpose()));
const giro = (x, y, z) => new Quaternion().setFromAxisAngle(ARRIBA, y).multiply(new Quaternion().setFromAxisAngle(v3(1, 0, 0), x)).multiply(new Quaternion().setFromAxisAngle(FRENTE, z));

class Persona {
  constructor(q, gltf, mats) {
    this.q = q; this.raiz = new Group(); this.h = {}; const esc = { orion: 1.05, claude: 1, gemini: .965, chatgpt: 1.02 }[q]; this.esc = esc;
    const s = gltf.scene; s.updateMatrixWorld(true); this.raiz.add(s); this.raiz.scale.setScalar(esc);
    s.traverse(o => { if (o.isBone) this.h[o.name] = { o, p: o.getWorldPosition(new Vector3()), q: o.getWorldQuaternion(new Quaternion()), padre: o.parent.isBone ? o.parent.name : '' }; if (o.isMesh) { o.frustumCulled = false; o.material = mats(o.material.name.replace(/^f_/, '').replace(/\.\d+$/, ''), q); } });
    for (const k in this.h) this.h[k].D = new Quaternion();
    this.base = s; const H = this.h, d = (a, b) => H[b].p.clone().sub(H[a].p);
    this.R = {}; for (const n of ['d', 'i']) { const u = d('brazo_' + n, 'ante_' + n), f = d('ante_' + n, 'mano_' + n), m = d('muslo_' + n, 'pierna_' + n), p = d('pierna_' + n, 'pie_' + n), at = v3(0, 0, -1), sg = n === 'd' ? 1 : -1, nor = v3(sg * .62, 0, -.35), fd = f.clone().normalize(); nor.addScaledVector(fd, -nor.dot(fd)).normalize();
      this.R[n] = { u, f, m, p, hu: u.clone().cross(FRENTE), hf: f.clone().cross(FRENTE), hm: m.clone().cross(at), hp: p.clone().cross(at), nor, fd, lu: u.length(), lf: f.length(), lm: m.length(), lp: p.length() }; }
    this.e = { sent: 1, and: 0, fase: 0, inc: .1, gira: 0, cab: [0, 0, 0], hd: v3(.1, .8, .5), hi: v3(-.1, .8, .5), dd: v3(0, 0, 1), di: v3(0, 0, 1), nd: v3(0, 1, 0), ni: v3(0, 1, 0), ceja: 0, boca: 0, ojo: [0, 0] };
    this.m = JSON.parse('{}'); this.parpado = 0; this.sigue = Math.random() * 3; this.t0 = Math.random() * 20; this.modo = 'libre'; this.camino = null; this.fuera = 0; this.x = 0;
  }
  D(n, q) { this.h[n].D.copy(q); }
  /** Pone cada hueso según los giros D, que van en el espacio de la persona. */
  aplica() { for (const k in this.h) { const b = this.h[k], pa = b.padre && this.h[b.padre]; if (pa) b.o.quaternion.copy(pa.D).multiply(pa.q).invert().multiply(b.D).multiply(b.q); else b.o.quaternion.copy(b.o.parent.getWorldQuaternion(new Quaternion()).premultiply(this.raiz.getWorldQuaternion(new Quaternion()).invert()).invert()).multiply(b.D).multiply(b.q); } }
  punto(n, pa, pp) { return this.h[n].p.clone().sub(this.h[pa].p).applyQuaternion(this.h[pa].D).add(pp); }
  miembro(S, T, l1, l2, polo) {                                       // dos huesos hasta un punto
    const d = T.clone().sub(S); let L = d.length(); const mx = (l1 + l2) * .998; if (L > mx) { d.multiplyScalar(mx / L); L = mx; } const u = d.clone().normalize(), a = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), p = polo.clone().addScaledVector(u, -polo.dot(u)).normalize();
    const E = S.clone().addScaledVector(u, a).addScaledVector(p, h); return [E.clone().sub(S), S.clone().add(d).sub(E)];
  }
  posa() {
    const e = this.e, H = this.h, s = suave(e.sent), w = e.and, f = e.fase, bal = Math.sin(f) * w;
    const cad = v3(0, mezcla(.90 + Math.abs(Math.cos(f)) * .018 * w - .012 * w, .615 / this.esc, s), 0), hb = H.cadera.p;
    H.cadera.o.parent.worldToLocal(this.raiz.localToWorld(H.cadera.o.position.copy(cad)));
    const qc = giro(-.10 * s * (e.inc < .12 ? 1 : 0), bal * .10 + e.gira * .15, 0), qp = giro(e.inc + .04 * w, -bal * .12 + e.gira * .6, e.lado || 0); this.D('cadera', qc); this.D('pecho', qp);
    const P = this.punto('pecho', 'cadera', cad), qk = qp.clone().multiply(giro(e.cab[0] - e.inc * .8, e.cab[1], e.cab[2])); this.D('cabeza', qk); for (const k of ['ojos', 'parpados', 'cejas', 'boca']) this.D(k, qk);
    H.ojos.D.multiply(giro(e.ojo[1], e.ojo[0], 0)); H.parpados.D.multiply(giro(mezcla(0, 1.15, this.parpado), 0, 0)); H.cejas.o.position.copy(H.cejas.l || (H.cejas.l = H.cejas.o.position.clone())).addScaledVector(H.cejas.up || (H.cejas.up = ARRIBA.clone().applyQuaternion(H.cabeza.q.clone().invert())), e.ceja * .010);
    const bo = 1 + e.boca * 5.5; H.boca.o.scale.set(mezcla(1, .8, e.boca), 1, bo); if (!H.boca.ej) { const a = ARRIBA.clone().applyQuaternion(H.boca.q.clone().invert()); H.boca.ej = Math.abs(a.x) > .7 ? 'x' : Math.abs(a.y) > .7 ? 'y' : 'z'; } H.boca.o.scale.setScalar(1); H.boca.o.scale[H.boca.ej] = bo;
    for (const n of ['d', 'i']) {
      const r = this.R[n], sg = n === 'd' ? 1 : -1, S = this.punto('brazo_' + n, 'pecho', P), T = (n === 'd' ? e.hd : e.hi).clone();
      if (w > .01) { const sw = Math.sin(f) * sg * .20; T.lerp(v3(sg * (.27 + .02), .90 - .0 + Math.abs(sw) * .12, .04 + sw), w * (this.lleva && n === 'i' ? 0 : 1)); }
      const [u, a] = this.miembro(S, T, r.lu, r.lf, v3(sg * .55, -.8, -.45)), h = u.clone().cross(a); if (h.lengthSq() < 1e-6) h.copy(u).cross(FRENTE); this.D('brazo_' + n, lleva(r.u, r.hu, u, h)); this.D('ante_' + n, lleva(r.f, r.hf, a, h));
      const dm = (n === 'd' ? e.dd : e.di).clone(), nm = (n === 'd' ? e.nd : e.ni).clone(); if (w > .01 && !(this.lleva && n === 'i')) { dm.lerp(a.clone().normalize(), w); nm.lerp(v3(sg * .8, 0, -.3), w); } this.D('mano_' + n, lleva(r.fd, r.nor, dm, nm));
      const C = this.punto('muslo_' + n, 'cadera', cad), ph = f + (n === 'd' ? Math.PI : 0), z = Math.cos(ph) * .25, al = Math.max(0, -Math.sin(ph)) * .11;
      const pie = v3(sg * mezcla(.10, .115, s), mezcla(.09 + al * w, .09, s), mezcla(z * w + .0, .40 + (n === 'd' ? .03 : -.02), s)), [m, p] = this.miembro(C, pie, r.lm, r.lp, v3(sg * .12 * s, .1, 1)), hm = m.clone().cross(p); if (hm.lengthSq() < 1e-6) hm.copy(m).cross(v3(0, 0, -1));
      this.D('muslo_' + n, lleva(r.m, r.hm, m, hm)); this.D('pierna_' + n, lleva(r.p, r.hp, p, hm)); this.D('pie_' + n, giro(Math.sin(ph) * .35 * w * (Math.sin(ph) < 0 ? -1 : .5), 0, 0));
    }
    this.aplica();
  }
  /** Lleva los mandos hacia la postura del momento. t en segundos. */
  piensa(t, dt) {
    const e = this.e, k = 1 - Math.exp(-dt * 7), j = this.q === 'orion', T = t + this.t0, a = (x, y) => x + (y - x) * k, mesa = .825 / this.esc;
    let sent = 1, inc = .06, gira = 0, cab = [.02, Math.sin(T * .31) * .22, 0], hd = [.16, mesa, .40], hi = [-.16, mesa, .40], dd = [-.35, -.10, 1], di = [.35, -.10, 1], nd = [0, 1, .1], ni = [0, 1, .1], ceja = 0, boca = 0, ojo = [Math.sin(T * .31) * .2, 0], lado = 0;
    const m = this.modo;
    if (m === 'trabaja' || m === 'piensa') {
      const c = T % 11, para = m === 'piensa' ? c < 7.5 : c > 8.6; cab = [.24, -.16 + Math.sin(T * .7) * .05, 0]; ojo = [0, .12]; inc = .15; const te = (x, o) => Math.max(0, Math.sin(T * x + o)) * .020;
      hd = [.085 + Math.sin(T * 2.3) * .025, mesa + .012 + te(17, 0), .415]; hi = [-.085 + Math.sin(T * 1.9 + 1) * .025, mesa + .012 + te(15, 2), .415]; ceja = -.35;
      if (para) { hi = [-.045, 1.145 + .004 * Math.sin(T), .225]; di = [.25, .75, -.25]; ni = [-.4, .1, 1]; hd = [.05, mesa, .36]; dd = [-1, 0, .35]; cab = [-.05, .20 + Math.sin(T * .5) * .08, .10]; ojo = [.35, -.3]; ceja = .5; inc = .03; }
    } else if (m === 'pregunta') {
      hi = [-.43, 1.36 + Math.sin(T * 4.2) * .012, .14]; di = [-.06 + Math.sin(T * 4.2) * .12, 1, .04]; ni = [0, .0, -1]; cab = [-.10, -.04, -.07]; ceja = 1; inc = -.02; lado = .05;
    } else if (m === 'habla') {
      const g = Math.sin(T * 1.7), g2 = Math.sin(T * 1.13 + 2); cab = [Math.sin(T * 2.6) * .05 - .02, Math.sin(T * .8) * .12, Math.sin(T * 1.3) * .04]; boca = Math.max(0, .45 + .55 * Math.sin(T * 13) * Math.sin(T * 5.3 + 1)); ceja = .3 + .4 * g2; inc = .05;
      hd = [.24 + g * .05, .98 + g * .07, .36]; dd = [.25, .35, 1]; nd = [.75, .25, -.5]; hi = [-.22 + g2 * .05, .95 + g2 * .07, .36]; di = [-.25, .3, 1]; ni = [-.75, .25, -.5];
    } else if (m === 'escucha') { cab = [-.03, 0, .09]; ceja = .7; inc = .14; hd = [.06, mesa, .36]; hi = [-.06, mesa + .02, .37]; dd = [-1, 0, .4]; di = [1, 0, .4]; ojo = [0, 0]; }
    if (this.camino || this.fuera) { sent = 0; inc = .02; cab = [0, 0, 0]; ojo = [0, 0]; if (this.lleva) { hi = [-.12, 1.06, .30]; di = [.35, .1, 1]; ni = [-.9, .2, 0]; } else { hd = [.29, .88, .04]; hi = [-.29, .88, .04]; dd = [.1, -1, .1]; di = [-.1, -1, .1]; nd = [1, 0, -.3]; ni = [-1, 0, -.3]; } if (this.deja) { hi = [-.10, 1.02, .46]; inc = .16; } }
    inc += Math.sin(T * 1.5) * .008; const ks = 1 - Math.exp(-dt * 4.5); e.sent += (sent - e.sent) * ks; e.inc = a(e.inc, inc); e.gira = a(e.gira, gira); e.lado = a(e.lado || 0, lado); e.ceja = a(e.ceja, ceja); e.boca += (boca - e.boca) * Math.min(1, dt * 25);
    for (let i = 0; i < 3; i++) e.cab[i] = a(e.cab[i], cab[i]); e.ojo[0] = a(e.ojo[0], ojo[0]); e.ojo[1] = a(e.ojo[1], ojo[1]); const kv = m === 'trabaja' && !this.camino ? 1 - Math.exp(-dt * 16) : k;
    e.hd.lerp(v3(...hd), kv); e.hi.lerp(v3(...hi), kv); e.dd.lerp(v3(...dd), k); e.di.lerp(v3(...di), k); e.nd.lerp(v3(...nd), k); e.ni.lerp(v3(...ni), k);
    this.sigue -= dt; if (this.sigue < 0) this.sigue = 2 + Math.random() * 4; this.parpado = this.sigue < .16 ? 1 - Math.abs(this.sigue - .08) / .08 : 0;
  }
}

/* ---------- lo que se dibuja a mano: brazalete, galletas, cielo ---------- */
function lienzo(w, h, f, pix) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.flipY = false; t.anisotropy = 8; if (pix) t.magFilter = NearestFilter; return t; }
const LETRA = '"Bricolage Oficina", "Arial Narrow", Arial, sans-serif';
const brazalete = () => lienzo(1024, 352, (g, w, h) => {
  g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a1a1e'; for (let y = 10; y < h; y += h - 24) g.fillRect(0, y, w, 4);
  g.translate(w, 0); g.scale(-1, 1); const x = w * .145; g.fillStyle = '#c60b1e'; g.fillRect(x - 62, 34, 124, 92); g.fillStyle = '#ffc400'; g.fillRect(x - 62, 57, 124, 46);
  g.fillStyle = '#fff'; g.font = '800 205px ' + LETRA; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText('PM', x, 318);
});
const galleta = (t, tam) => lienzo(512, 124, (g, w, h) => { g.fillStyle = '#5b6340'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2c3020'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = '#12130d'; g.font = '800 ' + tam + 'px ' + LETRA; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + 6, w - 40); });
const divisa = jefe => lienzo(256, 256, (g, w, h) => {
  g.fillStyle = '#4c5436'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2c3020'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10); if (!jefe) return;
  g.fillStyle = '#e9b53a'; for (const [x, y] of [[72, 158], [184, 158], [128, 82]]) { g.beginPath(); for (let k = 0; k < 12; k++) { const r = k % 2 ? 21 : 44, a = k * Math.PI / 6 - Math.PI / 2; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); }
});
function cielo(noche) {
  return lienzo(1024, 512, (g, w, h) => {
    const d = g.createLinearGradient(0, 0, 0, h); (noche ? [[0, '#060d22'], [.6, '#12254a'], [1, '#2b4468']] : [[0, '#5d9fdc'], [.6, '#a9d2f0'], [1, '#f2ead8']]).forEach(x => d.addColorStop(...x)); g.fillStyle = d; g.fillRect(0, 0, w, h);
    let s = 7; const az = () => (s = (s * 16807) % 2147483647) / 2147483647;
    if (noche) {
      for (let i = 0; i < 190; i++) { g.fillStyle = 'rgba(225,235,255,' + (.25 + az() * .75) + ')'; const r = .6 + az() * 1.5; g.beginPath(); g.arc(az() * w, az() * h * .8, r, 0, 7); g.fill(); }
      const lx = 800, ly = 128; const b = g.createRadialGradient(lx, ly, 30, lx, ly, 200); b.addColorStop(0, 'rgba(190,210,255,.42)'); b.addColorStop(1, 'rgba(190,210,255,0)'); g.fillStyle = b; g.fillRect(lx - 210, 0, 420, 400); g.fillStyle = '#efeadb'; g.beginPath(); g.arc(lx, ly, 46, 0, 7); g.fill(); g.save(); g.clip();
      for (let i = 0; i < 46; i++) { g.fillStyle = 'rgba(120,118,128,' + (.06 + az() * .16) + ')'; g.beginPath(); g.ellipse(lx + (az() - .5) * 90, ly + (az() - .5) * 90, 3 + az() * 15, 3 + az() * 12, az() * 3, 0, 7); g.fill(); } g.restore();
    } else for (let n = 0; n < 7; n++) { const x = az() * w, y = 60 + az() * 170; for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.ellipse(x + (az() - .5) * 190, y + (az() - .5) * 26, 34 + az() * 46, 12 + az() * 15, 0, 0, 7); g.fill(); } }
    for (let k = 0; k < 3; k++) { g.fillStyle = (noche ? ['#16243d', '#0d1829', '#070e18'] : ['#8fb0bd', '#5f8a7c', '#38604c'])[k]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (.70 + k * .09) - Math.sin(x * .006 + k * 2.1) * 30 - Math.sin(x * .017 + k) * 12 - (k === 2 ? Math.abs(Math.sin(x * .19)) * 7 : 0)); g.lineTo(w, h); g.fill(); }
    if (noche) for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(255,196,110,' + (.3 + az() * .6) + ')'; g.fillRect(az() * w, h * (.86 + az() * .12), 2.5, 2.5); }
  });
}
const halo = () => lienzo(128, 128, (g, w) => { const d = g.createRadialGradient(64, 64, 0, 64, 64, 64); d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(.25, 'rgba(255,255,255,.42)'); d.addColorStop(.6, 'rgba(255,255,255,.09)'); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.fillRect(0, 0, w, w); });

/* ---------- la sala ---------- */
const VERT = 'varying vec2 vU;varying vec3 vP;void main(){vU=uv;vec4 p=modelMatrix*vec4(position,1.);vP=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}';
const FRAG = `uniform sampler2D tC,tN,tD,tL;uniform float uD,uN,uR;uniform vec3 uL;varying vec2 vU;varying vec3 vP;
vec3 luz(sampler2D t){vec3 a=texture2D(t,vU).rgb;return a*a*8.;}
void main(){vec3 c=texture2D(tC,vU).rgb;vec3 l=luz(tN)*uN+luz(tD)*uD;vec3 m=texture2D(tL,vU).rgb;l+=dot(m*m*8.,uL)*vec3(1.,.60,.28);
gl_FragColor=vec4(c*l,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;

export async function crear(lz, o) {
  const R = new WebGLRenderer({ canvas: lz, antialias: true, powerPreference: 'high-performance' }); R.toneMapping = ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.setClearColor(0x070a0f, 1);
  const E = new Scene(), C = new PerspectiveCamera(30, 1, .5, 60), base = o.base, V = o.v || '', tl = new TextureLoader(), gl = new GLTFLoader();
  const tex = (n, col) => tl.loadAsync(base + n + V).then(t => { t.flipY = false; t.colorSpace = col ? SRGBColorSpace : NoColorSpace; t.anisotropy = col ? Math.min(8, R.capabilities.getMaxAnisotropy()) : 1; t.minFilter = col ? LinearMipmapLinearFilter : LinearFilter; t.generateMipmaps = !!col; return t; });
  try { await document.fonts.load('800 40px "Bricolage Oficina"'); } catch (e) { /* con la de reserva también vale */ }
  const [sala, ca, na, da, la, cb, nb, db, lb, camo, ...gente] = await Promise.all([gl.loadAsync(base + 'sala.glb' + V), ...['a', 'b'].flatMap(x => [tex('color_' + x + '.webp', 1), tex('noche_' + x + '.webp'), tex('dia_' + x + '.webp'), tex('lamparas_' + x + '.webp')]), tex('camo.png', 1), ...GENTE.map(q => gl.loadAsync(base + q + '.glb' + V))]);
  camo.wrapS = camo.wrapT = RepeatWrapping; camo.magFilter = NearestFilter;
  const luces = { uD: { value: 0 }, uN: { value: 1 }, uL: { value: new Vector3(1, 1, 1) } }, piezas = {};
  const mSala = (c, n, d, l) => new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { tC: { value: c }, tN: { value: n }, tD: { value: d }, tL: { value: l }, ...luces }, side: DoubleSide });
  sala.scene.traverse(x => { if (!x.isMesh) return; if (x.name === 'sala_a') x.material = mSala(ca, na, da, la); else if (x.name === 'sala_b') x.material = mSala(cb, nb, db, lb); else { piezas[x.name] = x; x.material = new MeshBasicMaterial({ color: 0x111111, toneMapped: true }); } }); E.add(sala.scene);
  // ventanas
  const cn = cielo(true), cd = cielo(false), ven = []; [-3.15, 3.15].forEach((x, i) => [cd, cn].forEach((t, k) => { const g = new PlaneGeometry(1.64, 1.92), u = g.attributes.uv; for (let j = 0; j < u.count; j++) u.setXY(j, i * .5 + u.getX(j) * .5, 1 - u.getY(j)); const m = new Mesh(g, new MeshBasicMaterial({ map: t, transparent: !!k })); m.position.set(x, 2.24, -4.585 + k * .004); E.add(m); if (k) ven.push(m.material); }));
  // halos
  const th = halo(), luzHalo = (p, c, r, op) => { const s = new Sprite(new SpriteMaterial({ map: th, color: c, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: op, toneMapped: false })); s.position.copy(p); s.scale.setScalar(r); E.add(s); s.fuerza = op; return s; };
  const centro = m => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox.getCenter(new Vector3()).applyMatrix4(m.matrixWorld); }; sala.scene.updateMatrixWorld(true);
  const H = { lamp: {}, pil: {}, fijas: [] }; for (const q of GENTE) { H.lamp[q] = luzHalo(centro(piezas['bombilla_' + q]), 0xffb066, .62, .75); if (q !== 'orion') { H.pil[q] = luzHalo(centro(piezas['piloto_' + q]), 0xff2211, .5, 0); } }
  for (const z of ['mapas', 'archivo']) H.fijas.push(luzHalo(centro(piezas['bombilla_' + z]), 0xffb066, 1.3, .6));
  const neon = new Mesh(new PlaneGeometry(5.6, 2.3), new MeshBasicMaterial({ map: th, color: 0xff5416, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: .38, toneMapped: false })); neon.position.set(0, 2.36, -4.44); E.add(neon);
  // tinta de cada pieza que brilla
  const pon = (n, c, f) => { const m = piezas[n]; if (m) m.material.color.set(c).multiplyScalar(f); };
  // luces para las personas
  const hemi = new HemisphereLight(0x8fb0e8, 0x3a2416, 1), sol = new DirectionalLight(0xffe9cc, 1); sol.position.set(-4, 7, 6); E.add(hemi, sol); const puntos = {};
  for (const q of GENTE) { const p = new PointLight(0xffa860, 1.1, 2.1, 1.6), c = centro(piezas['bombilla_' + q]); p.position.set(c.x, c.y - .02, c.z); E.add(p); puntos[q] = p; }
  // personas
  const tb = brazalete(), et = galleta('EJÉRCITO DE TIERRA', 52), liso = new MeshStandardMaterial({ vertexColors: true, roughness: .72 }), tela = new MeshStandardMaterial({ vertexColors: true, map: camo, roughness: .95 }), mt = t => new MeshStandardMaterial({ map: t, roughness: .9, side: DoubleSide }), mb = mt(tb), me = mt(et);
  const P = {}; GENTE.forEach((q, i) => { const mg = mt(galleta(NOMBRE[q], 92)), md = mt(divisa(q === 'orion')); const p = new Persona(q, gente[i], n => n === 'liso' ? liso : n === 'camo' ? tela : n === 'brazalete' ? mb : n === 'ejercito' ? me : n === 'galleta' ? mg : md); P[q] = p; E.add(p.raiz); p.visible = 1;
    const [x, y, z, g] = SITIO[q]; p.casa = { x: x - Math.sin(rad(g)) * .17, z: z - Math.cos(rad(g)) * .17, y, g: rad(g) }; Object.assign(p.raiz.position, {}); p.raiz.position.set(p.casa.x, y, p.casa.z); p.raiz.rotation.y = p.casa.g;
    p.sombra = new Mesh(new PlaneGeometry(.95, .95), new MeshBasicMaterial({ map: th, color: 0, transparent: true, opacity: 0, depthWrite: false })); p.sombra.rotation.x = -Math.PI / 2; E.add(p.sombra);
    p.hoja = new Mesh(new BoxGeometry(.21, .012, .297), new MeshStandardMaterial({ color: 0xe9dfc8, roughness: .9 })); p.hoja.visible = false; p.raiz.add(p.hoja); });
  // papeles del tablón y de la bandeja
  const PAP = [], papel = (x, y, z, ry, rx, c) => { const m = new Mesh(new PlaneGeometry(.24, .17), new MeshStandardMaterial({ color: c, roughness: .9, side: DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); m.visible = false; E.add(m); return m; };
  const tab = [], ban = [], gt = rad(38); for (let k = 0; k < 15; k++) { const a = (k % 5 - 2) * .33, b = 1.60 - Math.floor(k / 5) * .32; const m = papel(-5.75 + Math.cos(gt) * a + Math.sin(gt) * .055, b + Math.sin(k * 5) * .02, 1.75 - Math.sin(gt) * a + Math.cos(gt) * .055, gt, 0, 0xf2e6c4); m.rotation.z = Math.sin(k * 7) * .09; tab.push(m); }
  for (let k = 0; k < 12; k++) { const a = (k % 3 - 1) * .55; const m = papel(5.70 + Math.cos(-gt) * a, .982 + Math.floor(k / 3) * .012, 1.75 - Math.sin(-gt) * a, -gt + Math.sin(k * 3) * .1, -Math.PI / 2, 0xf4efe2); m.scale.set(1.35, 1.5, 1); ban.push(m); }

  /* ---------- cámara ---------- */
  const cam = { g: 0, a: .56, d: 15, x: 0, y: .95, z: -.2 }, van = { ...cam }; let foco = '', ancho = 1, alto = 1, hueco = [0, 0, 0, 0], tocado = 0;
  function encuadre() {                                               // que quepa la sala en lo que dejan libre las columnas
    const w = Math.max(200, ancho - hueco[1] - hueco[3]), h = Math.max(160, alto - hueco[0] - hueco[2]), t = Math.tan(rad(15)), dw = (w / alto < .75 ? 4.9 : 7.35) / (t * w / alto) + 1.2, dh = 3.75 / (t * h / alto); return Math.max(dw, dh);
  }
  function destino() {
    if (foco && SITIO[foco]) { const p = P[foco], [x, y, z, g] = SITIO[foco]; Object.assign(van, { x, y: y + .98, z: z - .05, g: rad(g) * .8 + (foco === 'chatgpt' ? .05 : -.38), a: .27, d: 5.4 * Math.max(1, .62 * alto / Math.max(200, ancho - hueco[1] - hueco[3]) + .45) }); }
    else if (ZONA[foco]) { const [c] = ZONA[foco]; Object.assign(van, { x: c[0], y: c[1] + .1, z: c[2], g: foco === 'archivo' ? .55 : foco === 'tablon' ? .62 : -.55, a: .42, d: 7 }); }
    else Object.assign(van, { x: 0, y: 1.02, z: -.35, g: van.libre ? van.g : 0, a: van.libre ? van.a : .55, d: encuadre() });
  }
  const api = {};
  function camara(dt) {
    const k = 1 - Math.exp(-dt * 3.6); for (const n of ['g', 'a', 'd', 'x', 'y', 'z']) cam[n] += (van[n] - cam[n]) * k;
    C.position.set(cam.x + Math.sin(cam.g) * Math.cos(cam.a) * cam.d, cam.y + Math.sin(cam.a) * cam.d, cam.z + Math.cos(cam.g) * Math.cos(cam.a) * cam.d); C.lookAt(cam.x, cam.y, cam.z);
    C.setViewOffset(ancho, alto, (hueco[1] - hueco[3]) / 2, (hueco[2] - hueco[0]) / 2, ancho, alto);
  }
  const dedos = new Map(); let pellizco = 0, movido = 0;
  lz.addEventListener('pointerdown', e => { dedos.set(e.pointerId, [e.clientX, e.clientY]); try { lz.setPointerCapture(e.pointerId); } catch (x) { /* puntero ya suelto */ } if (dedos.size === 1) movido = 0; });
  lz.addEventListener('pointermove', e => {
    const a = dedos.get(e.pointerId); if (!a) { api.raton = [e.clientX, e.clientY]; return; } const dx = e.clientX - a[0], dy = e.clientY - a[1]; a[0] = e.clientX; a[1] = e.clientY; movido += Math.abs(dx) + Math.abs(dy);
    if (dedos.size === 2) { const [p, q] = [...dedos.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pellizco) van.d = tope(van.d * pellizco / d, 3.2, encuadre() * 1.25); pellizco = d; return; }
    if (movido > 6) { van.libre = true; van.g = tope(van.g - dx * .005, -1.0, 1.0); van.a = tope(van.a + dy * .004, .12, 1.25); }
  });
  const suelta = e => { if (!dedos.delete(e.pointerId)) return; pellizco = 0; if (movido < 7 && e.type === 'pointerup') { const q = api.en(e.clientX, e.clientY); o.toca(q); } }; lz.addEventListener('pointerup', suelta); lz.addEventListener('pointercancel', suelta);
  lz.addEventListener('wheel', e => { e.preventDefault(); van.d = tope(van.d * Math.exp(e.deltaY * .0011), 3.2, encuadre() * 1.25); }, { passive: false }); lz.addEventListener('dblclick', () => { van.libre = false; o.toca(''); });
  const cajas = []; for (const q of GENTE) { const [x, y, z, g] = SITIO[q], m = new Mesh(new BoxGeometry(2.1, 1.75, 1.75), new MeshBasicMaterial()); m.position.set(x, y + .85, z); m.rotation.y = rad(g); m.quien = q; m.updateMatrixWorld(); cajas.push(m); } for (const z in ZONA) { const [c, t] = ZONA[z], m = new Mesh(new BoxGeometry(...t), new MeshBasicMaterial()); m.position.set(...c); m.quien = z; m.updateMatrixWorld(); cajas.push(m); }
  const rayo = new Raycaster();

  /* ---------- paseos ---------- */
  const salida = q => { const [x, , z, g] = SITIO[q], s = q === 'chatgpt' ? 1 : -1, a = rad(g), l = s * (q === 'orion' ? 1.45 : 1.25); return [[x + Math.cos(a) * l * .45 - Math.sin(a) * .62, z - Math.sin(a) * l * .45 - Math.cos(a) * .62], [x + Math.cos(a) * l - Math.sin(a) * .2, z - Math.sin(a) * l - Math.cos(a) * .2]]; };
  const RUTA = { bandeja: { gemini: [[-2.2, 2.9], [2.4, 3.1], [4.95, 2.65]], claude: [[-1.25, 2.9], [2.4, 3.0], [4.95, 2.65]], chatgpt: [[4.5, 1.3], [4.95, 2.45]], orion: [[-1.6, -.9], [1.5, -.9], [1.5, 2.7], [4.95, 2.65]] }, archivo: { gemini: [[-4.6, -.6], [-5.9, -2.9]], claude: [[-1.7, .6], [-1.6, -1.0], [-4.6, -1.0], [-5.9, -2.9]], chatgpt: [[1.5, -.75], [-4.4, -1.0], [-5.9, -2.9]], orion: [[-2.3, -1.2], [-4.6, -1.2], [-5.9, -2.9]] } };
  const MIRA = { bandeja: Math.atan2(5.7 - 4.95, 1.75 - 2.65), archivo: Math.atan2(-1, -.5) };
  function paseo(q, a, con) { const p = P[q]; if (p.camino || p.fuera || !p.hay) return false; const ida = [...salida(q), ...RUTA[a][q]]; p.camino = { ida, i: 0, a, con }; p.lleva = a === 'bandeja'; p.hoja.visible = p.lleva; return true; }
  function anda(p, dt) {
    const c = p.camino, e = p.e; if (!c) { e.and += (0 - e.and) * Math.min(1, dt * 8); if (!p.fuera) { const k = 1 - Math.exp(-dt * 6); p.raiz.position.x += (p.casa.x - p.raiz.position.x) * k; p.raiz.position.z += (p.casa.z - p.raiz.position.z) * k; gira(p, p.casa.g, dt * 6); } p.raiz.position.y += (p.casa.y - p.raiz.position.y) * Math.min(1, dt * 8); return; }
    if (c.espera > 0) { c.espera -= dt; e.and += (0 - e.and) * Math.min(1, dt * 9); gira(p, MIRA[c.a], dt * 7); p.deja = c.a === 'bandeja' && c.espera > .5; if (c.espera < .7 && p.hoja.visible && c.a === 'bandeja') { p.hoja.visible = false; p.lleva = false; if (c.con) c.con(); } if (c.espera <= 0) { p.deja = false; c.vuelta = true; c.ida = c.ida.slice(0, -1).reverse(); c.i = 0; if (c.a === 'archivo') { p.lleva = true; p.hoja.visible = true; } } return; }
    if (e.sent > .35 && !c.vuelta && c.i === 0) { e.and += (0 - e.and) * dt * 5; return; }
    const [x, z] = c.ida[c.i], dx = x - p.raiz.position.x, dz = z - p.raiz.position.z, d = Math.hypot(dx, dz), v = 1.25; e.and += (1 - e.and) * Math.min(1, dt * 6);
    if (d < .10) { c.i++; if (c.i >= c.ida.length) { if (c.vuelta) { p.camino = null; p.lleva = false; p.hoja.visible = false; } else c.espera = c.a === 'bandeja' ? 1.3 : 2.4; } return; }
    const a = Math.atan2(dx, dz), dif = Math.abs(gira(p, a, dt * 6)); const l = Math.min(d, v * dt * Math.max(.15, 1 - dif)); p.raiz.position.x += dx / d * l; p.raiz.position.z += dz / d * l; e.fase += l * 5.9 / p.esc;
    const en = Math.hypot(p.raiz.position.x, p.raiz.position.z + 2.75) < 2.2 ? .18 : .02; p.raiz.position.y += (en - p.raiz.position.y) * Math.min(1, dt * 10);
  }
  function gira(p, a, k) { let d = a - p.raiz.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); p.raiz.rotation.y += d * Math.min(1, k); return d; }

  /* ---------- cada fotograma ---------- */
  let lista = false, minimo = 30, dia = 0, diaVa = 0, vivo = true, antes = 0, lento = 0, calidad = 1, encima = '', T = 0, ped = 0, usado = 0;
  const lam = { gemini: 1, claude: 1, chatgpt: 1, orion: 1 }, lamVa = { gemini: 1, claude: 1, chatgpt: 1, orion: 1 };
  function fotograma(dt, sin) {
    T += dt; dia += (diaVa - dia) * Math.min(1, dt * 1.2); const n = 1 - dia; luces.uD.value = dia; luces.uN.value = Math.max(.0, n); ven.forEach(m => { m.opacity = n; });
    hemi.intensity = mezcla(.95, 2.1, dia); hemi.color.setHex(0x8fb0e8).lerp(new Color(0xe8f0ff), dia); hemi.groundColor.setHex(0x4a2c1a).lerp(new Color(0x9a7a60), dia); sol.intensity = mezcla(.55, 2.3, dia); sol.color.setHex(0xffb98a).lerp(new Color(0xffeeda), dia);
    const par = n > .5 ? 1 - Math.max(0, Math.sin(T * .9) * Math.sin(T * 7.1) - .93) * 4 : 1; pon('rotulo', 0xff5a1c, mezcla(1.5, 1.1, dia) * par); neon.material.opacity = mezcla(.40, .10, dia) * par;
    for (const q of GENTE) {
      const p = P[q], va = lamVa[q] * n; lam[q] += (va - lam[q]) * Math.min(1, dt * 5); const l = lam[q]; if (q in LAM) luces.uL.value.setComponent(LAM[q], l); pon('bombilla_' + q, 0xffc890, .25 + l * 6); H.lamp[q].material.opacity = .7 * l; puntos[q].intensity = 1.5 * l;
      const on = p.hay ? 1 : 0, m = p.modo, curra = m === 'trabaja' || m === 'piensa' || m === 'habla', pul = .5 + .5 * Math.sin(T * 5);
      pon('pantalla_' + q, TONO[q], on ? (curra ? 1.5 + .25 * Math.sin(T * 9) : .55) : .02); pon('sello_' + q, TONO[q], on ? 1 : .04); pon('placa_' + q, m === 'error' ? 0xff1a10 : m === 'pregunta' ? 0xffc02a : TONO[q], m === 'pregunta' ? .5 + 1.3 * pul : m === 'error' ? 1.8 : on ? (curra ? 1.5 : .8) : .05);
      if (H.pil[q]) { const r = m === 'error' ? .55 + .45 * pul : m === 'pregunta' ? .8 * pul : 0; pon('piloto_' + q, m === 'pregunta' ? 0xffb020 : 0xff2010, .08 + r * 4); H.pil[q].material.color.setHex(m === 'pregunta' ? 0xffb020 : 0xff2010); H.pil[q].material.opacity = r * .8; }
      p.x += ((p.hay ? 1 : 0) - p.x) * Math.min(1, dt * 5); p.raiz.visible = p.x > .02; if (p.raiz.visible) { p.raiz.scale.setScalar(p.esc * (.6 + .4 * suave(Math.min(1, p.x * 1.05)))); anda(p, dt); p.piensa(T, dt); p.raiz.updateMatrixWorld(); p.posa(); if (p.hoja.visible) { p.hoja.position.copy(p.e.hi).add(v3(.06, .03, .10)); p.hoja.rotation.x = -.15; } }
      p.sombra.visible = p.raiz.visible; p.sombra.position.set(p.raiz.position.x, p.raiz.position.y + .012, p.raiz.position.z); p.sombra.material.opacity = .62 * (1 - p.e.sent);
    }
    H.fijas.forEach(s => { s.material.opacity = s.fuerza * n; }); pon('bombilla_mapas', 0xffc890, .3 + 6 * n); pon('bombilla_archivo', 0xffc890, .3 + 6 * n);
    destino(); camara(dt); R.toneMappingExposure = mezcla(1.75, 1.0, dia); if (!sin) R.render(E, C);
  }
  function bucle(t) {
    if (!vivo) { ped = 0; return; } ped = requestAnimationFrame(bucle); const activo = GENTE.some(q => P[q].modo !== 'libre' || P[q].camino) || Math.abs(van.g - cam.g) + Math.abs(van.d - cam.d) * .1 > .004, cada = Math.max(minimo, activo ? 30 : 48); if (t - antes < cada) return;
    const dt = Math.min(.1, (t - antes) / 1000); antes = t; const a = performance.now(); fotograma(dt); usado = usado * .9 + (performance.now() - a) * .1; lento = lento * .95 + (dt > minimo / 1000 + .022 && activo ? 1 : 0) * .05;
    if (lento > .6) { lento = 0; if (calidad > .75) { calidad -= .15; tam(); } else minimo = 62; }      // si no llega, primero menos puntos y luego menos cuadros if (o.pinta) o.pinta();
  }
  function tam() { ancho = lz.clientWidth || 1; alto = lz.clientHeight || 1; R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6) * calidad); R.setSize(ancho, alto, false); C.aspect = ancho / alto; C.updateProjectionMatrix(); if (lista) { camara(0); R.render(E, C); } }
  const pv = new Vector3(), aPantalla = p => { pv.copy(p).project(C); return [(pv.x + 1) / 2 * ancho, (1 - pv.y) / 2 * alto, pv.z < 1]; };
  Object.assign(api, {
    gente: GENTE, tam, usado: () => usado,
    hueco(...h) { hueco = h; }, vuela(q) { if (foco !== q) van.libre = false; foco = q || ''; }, foco: () => foco,
    /** libre, trabaja, piensa, habla, escucha, pregunta, error, fuera */
    estado(q, m) { const p = P[q]; p.hay = m !== 'fuera' && m !== 'error'; p.modo = m; lamVa[q] = p.hay ? 1 : 0; if (!p.hay) { p.camino = null; p.lleva = false; p.hoja.visible = false; } },
    paseo, dia(x, ya) { diaVa = x; if (ya) dia = x; },
    papeles(t, b) { tab.forEach((m, i) => { m.visible = i < t; }); ban.forEach((m, i) => { m.visible = i < b; }); },
    /** Dónde va el letrero de cada uno, en píxeles. */
    letrero(q) { const z = ZONA[q]; if (z) return aPantalla(pv.set(z[0][0], z[0][1] + z[1][1] / 2 + .05, z[0][2])); const p = P[q], s = SITIO[q]; return p.hay ? aPantalla(pv.set(p.raiz.position.x, p.raiz.position.y + mezcla(1.90, 1.60, p.e.sent) * p.esc + (p.modo === 'pregunta' ? .14 : .02), p.raiz.position.z)) : aPantalla(pv.set(s[0], s[1] + 1.35, s[2])); },
    en(x, y) { const r = lz.getBoundingClientRect(); rayo.setFromCamera(new Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), C); const h = rayo.intersectObjects(cajas)[0]; return h ? h.object.quien : ''; },
    vivo(si) { if (si === vivo && ped) return; vivo = si; if (si && !ped) { antes = performance.now(); ped = requestAnimationFrame(bucle); } },
    /** Para las pruebas y las capturas: avanza sin esperar. */
    avanza(s) { const n = Math.max(1, Math.round(s * 20)); for (let i = 1; i <= n; i++) fotograma(.05, i < n); if (o.pinta) o.pinta(); }, anda: q => P[q].camino ? P[q].camino.a : '', mando: { cam, van, P }
  });
  tam(); destino(); Object.assign(cam, van, { d: van.d * 1.25, a: .75 }); lista = true; ped = requestAnimationFrame(t => { antes = t; bucle(t + 50); });
  return api;
}
