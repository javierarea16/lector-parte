/* La escena: la hoguera (hoguera.js) bajo la constelación de Orión. Las tres estrellas del cinturón son las tres IA; las cuatro de fuera, las carpetas de la memoria.
   ESCENA.montar({ elegir(ia), abrir(ruta) }); .estado(modo); .ia(clave, conectadas) quién piensa; .carpetas(lista); .mira(ruta) la carpeta que se consulta;
   .paso(texto) lo que se va haciendo; .fin(); .salud(datos); .golpe() */
window.ESCENA = (function () {
'use strict';
const IA = {
  gemini: ['Gemini', '58,134,255', 'Lo que pides va a Google'], claude: ['Claude', '255,122,51', 'Lo que pides va a Anthropic'], chatgpt: ['ChatGPT', '32,214,150', 'Lo que pides va a OpenAI'],
  todas: ['Las tres por turnos', '255,74,20', 'Lo que pides va a la IA que toque'], local: ['Solo este PC', '236,228,214', 'Nada sale de este PC']
};
const CINTO = ['gemini', 'claude', 'chatgpt'], LUGAR = [[-.36, .10], [.30, .05], [.43, .27], [-.42, .31]];
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = c => c.split(',').map(x => x / 255), pc = location.hostname === '127.0.0.1', estrecho = matchMedia('(max-width: 999px)');
let o = {}, elegida = 'gemini', piensa = '', con = {}, carpetas = [], sitios = [], pasos = [], viva = false, modo = 'reposo';

function pinta() {
  const k = piensa || elegida, c = IA[k][1];
  document.documentElement.style.setProperty('--c', c);
  HOGUERA.color(num(c)); HOGUERA.quien(CINTO.map(x => k === 'todas' ? !!con[x] : k === x));
  $('#privado').textContent = IA[k][2];
  document.querySelectorAll('[data-e]').forEach(g => g.classList.toggle('si', k === 'todas' ? !!con[g.dataset.e] : g.dataset.e === k));
  document.querySelectorAll('#quien [data-cerebro]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cerebro === elegida));
}
function quien() {
  $('#quien').innerHTML = '<h2>Quién piensa</h2>' + Object.keys(IA).map(k => '<button type="button" data-cerebro="' + k + '"><i style="background:rgb(' + IA[k][1] + ')"></i><span>' + IA[k][0] + '<small>' + (con[k] ? 'Lista' : k === 'local' ? 'Sin instalar' : 'Sin conectar') + '</small></span></button>').join('');
  document.querySelectorAll('#quien [data-cerebro]').forEach(b => { b.onclick = () => o.elegir(b.dataset.cerebro); });
}
const astro = (x, y, t, c) => '<path fill="' + c + '" d="M' + x + ' ' + (y - t * 3) + 'Q' + (x + t * .35) + ' ' + (y - t * .35) + ' ' + (x + t * 3) + ' ' + y + 'Q' + (x + t * .35) + ' ' + (y + t * .35) + ' ' + x + ' ' + (y + t * 3) + 'Q' + (x - t * .35) + ' ' + (y + t * .35) + ' ' + (x - t * 3) + ' ' + y + 'Q' + (x - t * .35) + ' ' + (y - t * .35) + ' ' + x + ' ' + (y - t * 3) + 'Z"/>';
function medir() {
  if (!viva) return;
  const caja = $('.escena'), w = caja.clientWidth, h = caja.clientHeight; if (!w || !h) return;
  const panel = document.body.classList.contains('panel'), chica = panel && estrecho.matches;
  if (chica) { HOGUERA.sitio(62, h - 26, Math.min(96, h * .62)); $('#cielo').innerHTML = $('#carpetas').innerHTML = ''; sitios = []; return; }
  const arriba = panel ? 20 : estrecho.matches ? 74 : 40, alto = h - arriba - (panel ? 200 : 210), cx = w / 2, al = Math.min(alto * .66, w * .50), suelo = arriba + alto - al * .16;
  HOGUERA.sitio(cx, suelo, al);
  const an = Math.min(w, 760), e = w < 600 ? .9 : 1;
  sitios = LUGAR.map(l => ({ x: cx + l[0] * an * e, y: arriba + 14 + l[1] * alto * .92 }));
  const b = [-1, 0, 1].map(i => [cx + i * an * .075, arriba + alto * .17 - i * alto * .028]), p = sitios.map(v => [v.x, v.y]), linea = (a, z, n) => '<path data-l="' + n + '" d="M' + a + 'L' + z + '"/>';
  $('#cielo').innerHTML = linea(p[0], b[0], 0) + linea(p[1], b[2], 1) + linea(p[2], b[2], 2) + linea(p[3], b[0], 3) + linea(p[0], p[1], 4) + linea(b[0], b[1], 5) + linea(b[1], b[2], 6) +
    p.map((v, i) => astro(v[0], v[1], carpetas[i] ? 3 + Math.min(2, carpetas[i].archivos / 12) : 1.8, '#ffe9cf')).join('') + b.map((v, i) => '<g data-e="' + CINTO[i] + '">' + astro(v[0], v[1], 4.6, 'rgb(' + IA[CINTO[i]][1] + ')') + '</g>').join('');
  $('#carpetas').innerHTML = panel ? '' : carpetas.map((c, i) => '<button type="button" data-s="' + i + '" style="left:' + sitios[i].x + 'px;top:' + sitios[i].y + 'px">' + esc(c.nombre) + '<small>' + (c.archivos === 1 ? '1 archivo' : c.archivos + ' archivos') + '</small></button>').join('');
  document.querySelectorAll('#carpetas button').forEach(x => { x.onclick = () => o.abrir(carpetas[x.dataset.s].ruta); });
  pinta();
}
function listar() { $('#haciendo').hidden = !pasos.length; $('#haciendo').innerHTML = '<h2>Lo que estoy haciendo</h2><ol>' + pasos.slice(-6).map(x => '<li' + (x.ya ? ' class="ya"' : '') + '>' + esc(x.t) + '</li>').join('') + '</ol>'; }
const NADA = () => {}, api = {
  montar(x) {
    o = x; viva = HOGUERA.montar($('#atras'), $('#fuego'), $('#delante')); HOGUERA.colores(CINTO.map(k => num(IA[k][1])));
    document.body.classList.toggle('conpc', pc); quien(); medir(); pinta();
    new ResizeObserver(medir).observe($('.escena')); new MutationObserver(medir).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  },
  estado(m) { if (m !== modo) { modo = m; HOGUERA.estado(m); } },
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
  golpe() { HOGUERA.golpe(); }
};
return api;
})();
