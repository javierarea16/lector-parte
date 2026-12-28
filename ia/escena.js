/* La escena: el campamento (hoguera.js) bajo la constelación de Orión. Cada IA tiene su tienda, y la hoguera es «las tres». Los puestos son lo que se está haciendo: mesa, redactar; cofre, memoria; yunque, el ordenador; torre, avisos.
   Las tres estrellas del cinturón son las tres IA; las cuatro de fuera, las carpetas de la memoria.
   ESCENA.montar({ elegir(ia), abrir(ruta) }); .estado(modo); .ia(clave, conectadas) quién piensa; .carpetas(lista); .mira(ruta) la carpeta que se consulta;
   .paso(texto) lo que se va haciendo; .fin(); .salud(datos); .golpe() */
window.ESCENA = (function () {
'use strict';
const IA = {
  gemini: ['Gemini', '58,134,255', 'Lo que pides va a Google'], claude: ['Claude', '255,122,51', 'Lo que pides va a Anthropic'], chatgpt: ['ChatGPT', '32,214,150', 'Lo que pides va a OpenAI'],
  todas: ['Las tres por turnos', '255,74,20', 'Lo que pides va a la IA que toque'], local: ['Solo este PC', '236,228,214', 'Nada sale de este PC']
};
const TIENDAS = ['gemini', 'claude', 'chatgpt', 'local'], PUESTOS = { mesa: ['Escritorio', 'encargos y documentos'], cofre: ['Cofre', 'la memoria'], yunque: ['Yunque', 'manejar el PC'], torre: ['Torre', 'avisos'] };
const CINTO = ['gemini', 'claude', 'chatgpt'], LUGAR = [[-.36, .10], [.30, .05], [.43, .27], [-.42, .31]];
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = c => c.split(',').map(x => x / 255), pc = location.hostname === '127.0.0.1', estrecho = matchMedia('(max-width: 999px)');
let o = {}, elegida = 'gemini', piensa = '', con = {}, carpetas = [], sitios = [], pasos = [], viva = false, modo = 'reposo', puesto = '', guardia = false;

function pinta() {
  const k = piensa || elegida, c = IA[k][1];
  document.documentElement.style.setProperty('--c', c);
  HOGUERA.color(num(c)); HOGUERA.quien(TIENDAS.map(x => k === 'todas' ? x !== 'local' && !!con[x] : k === x)); oficios();
  $('#privado').textContent = IA[k][2];
  document.querySelectorAll('[data-e]').forEach(g => g.classList.toggle('si', k === 'todas' ? !!con[g.dataset.e] : g.dataset.e === k));
  document.querySelectorAll('#campo [data-cerebro]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cerebro === elegida));
  document.querySelectorAll('#campo [data-puesto]').forEach(b => b.classList.toggle('si', b.dataset.puesto === puesto || (guardia && b.dataset.puesto === 'torre')));
}
/** Quién va a cada puesto: trabaja la criatura de la IA que piensa; de guardia en la torre, una que esté libre. */
function oficios() {
  const k = piensa || elegida, yo = TIENDAS.indexOf(k === 'todas' ? CINTO.find(x => con[x]) || 'gemini' : k), l = {};
  if (puesto) l[yo] = puesto;
  if (guardia && puesto !== 'torre') l[[3, 2, 1, 0].find(i => i !== yo)] = 'torre';
  HOGUERA.oficio(l);
}
/** Los botones del campamento: las tiendas eligen quién piensa y los puestos abren su apartado. */
function botones(l) {
  $('#campo').innerHTML = l.map(b => '<button type="button" class="' + b.c + '" ' + b.d + ' style="left:' + Math.round(b.x) + 'px;top:' + Math.round(b.y) + 'px">' + (b.color ? '<i style="background:rgb(' + b.color + ')"></i>' : '') + '<b>' + b.t + '</b><small>' + b.n + '</small></button>').join('');
  document.querySelectorAll('#campo [data-cerebro]').forEach(b => { b.onclick = () => o.elegir(b.dataset.cerebro); });
  document.querySelectorAll('#campo [data-puesto]').forEach(b => { b.onclick = () => o.puesto(b.dataset.puesto); });
}
function acampar(w, h, cx, sy, al) {
  const libre = w / 2 - 78, ex = v => Math.min(libre, v), T = al * .60, P = al * .62;
  const td = [-1.16, -.60, .60, 1.16].map((x, i) => ({ x: cx + Math.sign(x) * ex(Math.abs(x) * al), y: sy - (i % 3 ? .20 : .10) * al, s: T * (i % 3 ? .86 : 1) }));
  const d = { tiendas: td, mesa: { x: cx - ex(1.66 * al), y: sy + .20 * al, s: P }, cofre: { x: cx - ex(1.14 * al), y: sy + .30 * al, s: P }, yunque: { x: cx + ex(1.14 * al), y: sy + .30 * al, s: P }, torre: { x: cx + ex(1.66 * al), y: sy + .24 * al, s: P * .78 } };
  HOGUERA.campo(d);
  const sin = k => con[k] ? 'lista' : k === 'local' ? 'sin instalar' : 'sin conectar';
  botones(TIENDAS.map((k, i) => ({ c: 'td', d: 'data-cerebro="' + k + '"', x: td[i].x, y: td[i].y - td[i].s * .92, color: IA[k][1], t: k === 'local' ? 'Este PC' : IA[k][0], n: sin(k) }))
    .concat({ c: 'fg', d: 'data-cerebro="todas"', x: cx, y: sy + al * .16, color: IA.todas[1], t: 'Las tres juntas', n: con.todas ? 'alrededor del fuego' : 'sin conectar' })
    .concat(Object.keys(PUESTOS).map(k => ({ c: 'pt', d: 'data-puesto="' + k + '"', x: d[k].x, y: d[k].y + 4, t: PUESTOS[k][0], n: PUESTOS[k][1] }))));
}
function quien() {
  if (pc) return medir();
  $('#quien').innerHTML = '<h2>Quién piensa</h2>' + Object.keys(IA).map(k => '<button type="button" data-cerebro="' + k + '"><i style="background:rgb(' + IA[k][1] + ')"></i><span>' + IA[k][0] + '<small>' + (con[k] ? 'Lista' : k === 'local' ? 'Sin instalar' : 'Sin conectar') + '</small></span></button>').join('');
  document.querySelectorAll('#quien [data-cerebro]').forEach(b => { b.onclick = () => o.elegir(b.dataset.cerebro); });
}
const astro = (x, y, t, c) => '<path fill="' + c + '" d="M' + x + ' ' + (y - t * 3) + 'Q' + (x + t * .35) + ' ' + (y - t * .35) + ' ' + (x + t * 3) + ' ' + y + 'Q' + (x + t * .35) + ' ' + (y + t * .35) + ' ' + x + ' ' + (y + t * 3) + 'Q' + (x - t * .35) + ' ' + (y + t * .35) + ' ' + (x - t * 3) + ' ' + y + 'Q' + (x - t * .35) + ' ' + (y - t * .35) + ' ' + x + ' ' + (y - t * 3) + 'Z"/>';
function medir() {
  if (!viva) return;
  const caja = $('.escena'), w = caja.clientWidth, h = caja.clientHeight; if (!w || !h) return;
  const panel = document.body.classList.contains('panel'), chica = panel && estrecho.matches;
  if (!pc || panel) { HOGUERA.campo(null); $('#campo').innerHTML = ''; }
  if (chica) { HOGUERA.sitio(62, h - 26, Math.min(96, h * .62)); $('#cielo').innerHTML = $('#carpetas').innerHTML = ''; sitios = []; return; }
  const arriba = panel ? 20 : estrecho.matches ? 74 : 26, alto = h - arriba - (panel ? 200 : 206), cx = w / 2, al = Math.min(alto * (pc && !panel ? .60 : .66), w * .50), suelo = arriba + alto - al * (pc && !panel ? .22 : .16);
  HOGUERA.sitio(cx, suelo, al); if (pc && !panel) acampar(w, h, cx, suelo, al);
  const an = Math.min(w, 760), e = w < 600 ? .9 : 1;
  sitios = LUGAR.map(l => ({ x: cx + l[0] * an * e, y: arriba + 14 + l[1] * alto * .92 }));
  const b = [-1, 0, 1].map(i => [cx + i * an * .075, arriba + alto * .13 - i * alto * .028]), p = sitios.map(v => [v.x, v.y]), linea = (a, z, n) => '<path data-l="' + n + '" d="M' + a + 'L' + z + '"/>';
  $('#cielo').innerHTML = linea(p[0], b[0], 0) + linea(p[1], b[2], 1) + linea(p[2], b[2], 2) + linea(p[3], b[0], 3) + linea(p[0], p[1], 4) + linea(b[0], b[1], 5) + linea(b[1], b[2], 6) +
    p.map((v, i) => astro(v[0], v[1], carpetas[i] ? 3 + Math.min(2, carpetas[i].archivos / 12) : 1.8, '#ffe9cf')).join('') + b.map((v, i) => '<g data-e="' + CINTO[i] + '">' + astro(v[0], v[1], 4.6, 'rgb(' + IA[CINTO[i]][1] + ')') + '</g>').join('');
  $('#carpetas').innerHTML = panel ? '' : carpetas.map((c, i) => '<button type="button" data-s="' + i + '" style="left:' + sitios[i].x + 'px;top:' + sitios[i].y + 'px">' + esc(c.nombre) + '<small>' + (c.archivos === 1 ? '1 archivo' : c.archivos + ' archivos') + '</small></button>').join('');
  document.querySelectorAll('#carpetas button').forEach(x => { x.onclick = () => o.abrir(carpetas[x.dataset.s].ruta); });
  pinta();
}
function listar() { $('#haciendo').hidden = !pasos.length; $('#haciendo').innerHTML = '<h2>Lo que estoy haciendo</h2><ol>' + pasos.slice(-6).map(x => '<li' + (x.ya ? ' class="ya"' : '') + '>' + esc(x.t) + '</li>').join('') + '</ol>'; }
const canal = window.BroadcastChannel ? new BroadcastChannel('orion') : null;
const contar = golpe => { if (canal && api.pequena) { const k = piensa || elegida; canal.postMessage({ de: 'grande', modo, color: num(IA[k][1]), colores: CINTO.map(x => num(IA[x][1])), quien: CINTO.map(x => k === 'todas' || k === 'local' ? true : k === x), di: $('#situacion').textContent || $('#el').textContent, golpe }); } };
let entrando = false;
const api = {
  pequena: null,
  /** Al abrir el programa: noche cerrada, prende la hoguera y se arrodillan. Cualquier orden la corta. */
  entrada() {
    if (sessionStorage.orion_entrada || matchMedia('(prefers-reduced-motion: reduce)').matches) return; sessionStorage.orion_entrada = 1;
    entrando = true; HOGUERA.apagar(); setTimeout(() => { if (entrando) HOGUERA.estado('escucha'); }, 1100); setTimeout(() => { if (entrando) { entrando = false; HOGUERA.estado(modo); } }, 4600);
  },
  /** Orión en una ventanita que siempre está encima. El navegador solo deja abrirla después de un toque. */
  async miniatura() {
    if (!window.documentPictureInPicture) throw new Error('Tu navegador no deja abrir la miniatura. Actualiza Edge o Chrome.');
    if (api.pequena) { api.pequena.close(); return; }
    let v; try { v = await documentPictureInPicture.requestWindow({ width: 260, height: 330 }); } catch (e) { throw new Error('Toca el botón de la miniatura: por voz no me dejan abrirla.'); }
    api.pequena = v; v.document.title = 'Miniatura'; v.document.body.style.cssText = 'margin:0;background:#070203;overflow:hidden'; const f = v.document.createElement('iframe'); f.src = new URL('mini.html?v=2', location.href).href; f.allow = 'microphone'; f.style.cssText = 'border:0;width:100vw;height:100vh;display:block'; v.document.body.append(f);
    v.addEventListener('pagehide', () => { api.pequena = null; });
  },
  cerrarMini() { if (api.pequena) api.pequena.close(); },
  montar(x) {
    o = x; if (canal) canal.onmessage = e => { const d = e.data; if (d.de !== 'mini') return; if (d.que === 'hola') contar(); else o.mini(d); };
    viva = HOGUERA.montar($('#atras'), $('#fuego'), $('#delante')); HOGUERA.colores(TIENDAS.map(k => num(IA[k][1])));
    document.body.classList.toggle('conpc', pc); quien(); medir(); pinta();
    new ResizeObserver(medir).observe($('.escena')); new MutationObserver(medir).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  },
  /** En qué se trabaja ('' = en nada) y si alguien vigila desde la torre. */
  puesto(p) { if (p !== puesto) { puesto = p; pinta(); } }, guardia(si) { if (si !== guardia) { guardia = si; pinta(); } },
  estado(m) { document.body.dataset.modo = m; if (m !== modo) { modo = m; if (!entrando || m !== 'reposo') { entrando = false; HOGUERA.estado(m); } } contar(); },
  ia(k, c) { elegida = IA[k] ? k : 'gemini'; con = c; piensa = ''; if (viva !== false || o.elegir) { quien(); pinta(); } },
  /** La IA que contesta de verdad en cada momento, que puede no ser la elegida. */
  turno(k) { piensa = k; pinta(); },
  /** La memoria en la pantalla principal: abrir, crear, soltar archivos encima y decidir qué puede salir a internet. */
  memoria(l) {
    const d = $('#recuerdos'), v = l.slice().sort((a, b) => b.archivos - a.archivos).slice(0, 5);
    d.innerHTML = '<h2>Memoria</h2>' + v.map(c => '<div class="rec" data-ruta="' + esc(c.ruta) + '"><button type="button" data-abre>' + esc(c.nombre) + '<small>' + (c.archivos === 1 ? '1 archivo' : c.archivos + ' archivos') + '</small></button><button type="button" class="sale" role="switch" aria-checked="' + !!c.fuera + '" aria-label="Las IA de internet pueden leer ' + esc(c.nombre) + '" title="' + (c.fuera ? 'La pueden leer las IA de internet. Toca para que sea privada' : 'Solo la lee la IA de este PC. Toca para permitir las de internet') + '">' + (c.fuera ? 'Internet' : 'Privada') + '</button></div>').join('') +
      (l.length ? '' : '<p>Guarda aquí tus archivos por asuntos y luego pregúntame por ellos.</p>') + '<form hidden><input class="cj" maxlength="60" aria-label="Nombre de la carpeta" placeholder="Nombre de la carpeta"><button class="b azul">Crear</button></form><div class="rec-b"><button type="button" class="b sec" data-nueva>Nueva carpeta</button><button type="button" class="b sec" data-todo>' + (l.length > 5 ? 'Ver las ' + l.length : 'Configurar') + '</button></div>';
    d.querySelectorAll('.rec').forEach(r => {
      const ruta = r.dataset.ruta, c = v.find(x => x.ruta === ruta); r.querySelector('[data-abre]').onclick = () => o.abrir(ruta); r.querySelector('.sale').onclick = () => o.permitir(c);
      r.ondragover = e => { e.preventDefault(); r.classList.add('on'); }; r.ondragleave = () => r.classList.remove('on'); r.ondrop = e => { e.preventDefault(); r.classList.remove('on'); o.soltar(ruta, [...e.dataTransfer.files]); };
    });
    const f = d.querySelector('form'); d.querySelector('[data-nueva]').onclick = () => { f.hidden = !f.hidden; if (!f.hidden) f.querySelector('input').focus(); }; d.querySelector('[data-todo]').onclick = () => o.abrir('');
    f.onsubmit = e => { e.preventDefault(); const n = f.querySelector('input').value.trim(); if (n) o.crear(n); };
  },
  carpetas(l) { carpetas = l.slice().sort((a, b) => b.archivos - a.archivos).slice(0, 4); medir(); },
  mira(ruta) {
    const i = ruta ? carpetas.findIndex(c => (ruta + '/').startsWith(c.ruta + '/')) : -1; HOGUERA.destino(i >= 0 && sitios[i] || null);
    document.querySelectorAll('#cielo [data-l]').forEach(l => l.classList.toggle('si', +l.dataset.l === i)); document.querySelectorAll('#carpetas button').forEach(b => b.classList.toggle('si', +b.dataset.s === i));
  },
  empieza() { pasos = []; listar(); },
  paso(t) { const u = pasos[pasos.length - 1]; if (!t || (u && u.t === t)) return; if (u) u.ya = true; pasos.push({ t }); listar(); },
  fin() { if (pasos.length) { pasos[pasos.length - 1].ya = true; listar(); } piensa = ''; api.mira(''); pinta(); },
  salud(d) {
    const f = (n, v) => v == null ? '' : '<div class="m"><span>' + esc(n) + '</span><u style="--v:' + v + '%"></u><span>' + v + ' %</span></div>';
    $('#estepc').innerHTML = '<h2>Este PC</h2>' + f('Procesador', d.cpu) + f('Memoria', d.ram) + f('Disco ' + d.nombre, d.disco);
  },
  /** Lo que Orión cree haber aprendido: se guarda solo si la persona dice que sí. */
  propuestas(l) {
    const d = $('#propuestas'); d.hidden = !l.length; if (!l.length) return;
    d.innerHTML = '<h2>¿Lo recuerdo?</h2>' + l.slice(0, 3).map((x, i) => '<div class="prop"><p>' + esc(x) + '</p><button type="button" class="b azul" data-si="' + i + '">Sí</button><button type="button" class="b sec" data-no="' + i + '">No</button></div>').join('');
    d.querySelectorAll('[data-si]').forEach(b => { b.onclick = () => o.propuesta(+b.dataset.si, true); }); d.querySelectorAll('[data-no]').forEach(b => { b.onclick = () => o.propuesta(+b.dataset.no, false); });
  },
  golpe() { HOGUERA.golpe(); contar(true); }
};
return api;
})();
