/* La escena: el campamento (hoguera.js). Cada IA tiene su tienda, y la hoguera es «las tres».
   Abajo, en una tira, lo demás: memoria, pendientes, guía, consumo y este PC. Cada uno se abre en un cajón y se cierra solo.
   ESCENA.montar({ elegir(ia), abrir(ruta), cajon(cual) }); .estado(modo); .ia(clave, conectadas) quién piensa; .mira(ruta) la carpeta que se consulta;
   .paso(texto) lo que se va haciendo; .fin(); .salud(datos); .golpe() */
window.ESCENA = (function () {
'use strict';
const IA = {
  gemini: ['Gemini', '58,134,255', 'Lo que pides va a Google'], claude: ['Claude', '255,122,51', 'Lo que pides va a Anthropic'], chatgpt: ['ChatGPT', '32,214,150', 'Lo que pides va a OpenAI'],
  todas: ['Las tres por turnos', '255,74,20', 'Lo que pides va a la IA que toque'], local: ['Solo este PC', '236,228,214', 'Nada sale de este PC']
};
const TIENDAS = ['gemini', 'claude', 'chatgpt', 'local'];
const CINTO = ['gemini', 'claude', 'chatgpt'];
const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = c => c.split(',').map(x => x / 255), pc = location.hostname === '127.0.0.1', estrecho = matchMedia('(max-width: 999px)');
let o = {}, elegida = 'gemini', piensa = '', con = {}, carpetas = [], pasos = [], pc_ = null, cajon = '', viva = false, modo = 'reposo';

function pinta() {
  const k = piensa || elegida, c = IA[k][1];
  document.documentElement.style.setProperty('--c', c);
  HOGUERA.color(num(c)); HOGUERA.quien(TIENDAS.map(x => k === 'todas' ? x !== 'local' && !!con[x] : k === x));
  $('#privado').textContent = IA[k][2];
  document.querySelectorAll('#campo [data-cerebro]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cerebro === elegida)); cuenta();
}
/** La oficina, si es lo que se está viendo, se entera de lo mismo. */
const cuenta = () => { if (window.OFICINA) OFICINA.chat({ modo, quien: piensa || elegida, elegida, con }); };
/** Los botones del campamento: eligen quién piensa. */
function botones(l) {
  $('#campo').innerHTML = l.map(b => '<button type="button" class="' + b.c + '" ' + b.d + ' style="left:' + Math.round(b.x) + 'px;top:' + Math.round(b.y) + 'px;--an:' + Math.round(b.an) + 'px;--al:' + Math.round(b.al) + 'px">' + (b.color ? '<i style="background:rgb(' + b.color + ')"></i>' : '') + '<b>' + b.t + '</b><small>' + b.n + '</small></button>').join('');
  document.querySelectorAll('#campo [data-cerebro]').forEach(b => { b.onclick = () => o.elegir(b.dataset.cerebro); });
}
/** Cada uno es su botón: el letrero va encima de la cabeza y se puede tocar en cualquier parte de su figura. */
const FIGURA = { claude: [205, 210, 330, 520], chatgpt: [478, 246, 230, 420], gemini: [1196, 240, 250, 420], local: [1500, 262, 300, 500] };
function acampar() {
  HOGUERA.campo(true); const e = HOGUERA.punto(1, 0)[0] - HOGUERA.punto(0, 0)[0], sin = k => con[k] ? 'lista' : k === 'local' ? 'sin instalar' : 'sin conectar';
  const l = TIENDAS.map(k => { const f = FIGURA[k], [x, y] = HOGUERA.punto(f[0], f[1]); return { c: 'td', d: 'data-cerebro="' + k + '"', x, y, an: f[2] * e, al: f[3] * e, color: IA[k][1], t: k === 'local' ? 'Este PC' : IA[k][0], n: sin(k) }; }), [x, y] = HOGUERA.punto(845, 868);
  botones(l.concat({ c: 'fg', d: 'data-cerebro="todas"', x, y, an: 300 * e, al: 640 * e, color: IA.todas[1], t: 'Las tres juntas', n: con.todas ? 'alrededor del fuego' : 'sin conectar' }));
}
function quien() { if (pc) medir(); }
function medir() {
  if (!viva) return; const ofi = document.body.classList.contains('oficina'); HOGUERA.duerme(ofi); if (ofi) { $('#campo').innerHTML = ''; return pinta(); }
  const caja = $('.escena'), w = caja.clientWidth, h = caja.clientHeight; if (!w || !h) return;
  const panel = document.body.classList.contains('panel'), chica = panel && estrecho.matches;
  if (!pc || panel) { HOGUERA.campo(null); $('#campo').innerHTML = ''; }
  if (chica) { HOGUERA.sitio(62, h - 24, Math.min(118, h * .74)); return; }
  if (pc && !panel) {                                                 // del pie del logo a la tira de abajo; los cuernos de Orión son lo más alto
    const logo = $('.rotulo').getBoundingClientRect().bottom || 150, e = Math.min((h - 62 - logo - 4) / 705, w / 1690), suelo = Math.min(h - 62 - 66 * e, logo + 4 + 640 * e + (h - 62 - logo - 705 * e) * .6);
    HOGUERA.sitio(w / 2, suelo, 640 * e); acampar();
  } else { const arriba = panel ? 20 : estrecho.matches ? 74 : 26, alto = h - arriba - (panel ? 200 : 206), al = Math.min(alto * .80, w * .82); HOGUERA.sitio(w / 2, arriba + alto - al * .10, al); }
  pinta();
}
/* ---------- la tira de abajo ---------- */
let carga = 0;
const TIRA = [['memoria', 'Memoria'], ['misiones', 'Misiones'], ['pendientes', 'Pendientes'], ['guia', 'Guía'], ['boletines', 'BOE y BOD'], ['haciendo', 'Actividad'], ['avisos', 'Avisos'], ['consumo', 'Consumo'], ['pc', 'Este PC'], ['sinred', 'Sin internet'], ['ejemplos', 'Qué puedo pedir'], ['ajustes', 'Ajustes']];
const DENTRO = ['memoria', 'haciendo', 'consumo', 'pc'];
function tira() {
  const d = $('#bajo'); d.hidden = false;
  d.innerHTML = (pc ? TIRA : [['quien', 'Quién piensa']]).map(([k, t]) => '<button type="button" data-t="' + k + '">' + t + (k === 'pendientes' ? ' <em id="t-pend" hidden></em>' : k === 'pc' ? ' <em id="t-pc"></em>' : '') + '</button>').join('') + '<button type="button" data-t="documento" hidden>Documento</button>';
  d.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => { const k = b.dataset.t; if (DENTRO.includes(k) || k === 'quien') return abre(cajon === k ? '' : k); abre(''); o.cajon(k)(); }; });
}
function abre(k) {
  cajon = k; const d = $('#cajon'); d.hidden = !k; document.querySelectorAll('#bajo [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === k)); if (!k) return;
  const b = document.querySelector('#bajo [data-t="' + k + '"]').getBoundingClientRect(); d.style.left = Math.max(12, Math.min(innerWidth - Math.min(372, innerWidth - 12), b.left + b.width / 2 - 180)) + 'px';
  d.innerHTML = ''; ({ memoria: pintaMemoria, haciendo: listar, consumo: () => o.cajon('consumo')(d), pc: pintaPC, quien: pintaQuien })[k]();
}
function pintaQuien() {
  $('#cajon').innerHTML = '<h2>Quién piensa</h2><div id="quien">' + Object.keys(IA).filter(k => k in con).map(k => '<button type="button" data-cerebro="' + k + '" aria-pressed="' + (k === elegida) + '"><i style="background:rgb(' + IA[k][1] + ')"></i><span>' + IA[k][0] + '<small>' + (con[k] ? 'Lista' : 'Sin conectar') + '</small></span></button>').join('') + '</div>';
  document.querySelectorAll('#quien [data-cerebro]').forEach(b => { b.onclick = () => { abre(''); o.elegir(b.dataset.cerebro); }; });
}
function pintaPC() {
  const d = pc_, f = (n, v) => v == null ? '' : '<div class="m"><span>' + esc(n) + '</span><u style="--v:' + v + '%"></u><span>' + v + ' %</span></div>';
  $('#cajon').innerHTML = '<h2>Este PC</h2>' + (d ? f('Procesador', d.cpu) + f('Memoria', d.ram) + f('Disco ' + d.nombre, d.disco) : '<p>Midiendo…</p>');
}
function listar() { if (cajon === 'haciendo') $('#cajon').innerHTML = '<h2>Lo que estoy haciendo</h2>' + (pasos.length ? '<ol>' + pasos.slice(-8).map(x => '<li' + (x.ya ? ' class="ya"' : '') + '>' + esc(x.t) + '</li>').join('') + '</ol>' : '<p>Ahora mismo, nada. Aquí verás los pasos mientras trabajo.</p>'); }
/** La memoria a mano: abrir, crear, soltar archivos encima y decidir qué puede salir a internet. */
function pintaMemoria() {
  const d = $('#cajon'), v = carpetas.slice(0, 6);
  d.innerHTML = '<h2>Memoria</h2>' + v.map(c => '<div class="rec" data-ruta="' + esc(c.ruta) + '"><button type="button" data-abre>' + esc(c.nombre) + '<small>' + (c.archivos === 1 ? '1 archivo' : c.archivos + ' archivos') + '</small></button><button type="button" class="sale" role="switch" aria-checked="' + !!c.fuera + '" aria-label="Las IA de internet pueden leer ' + esc(c.nombre) + '" title="' + (c.fuera ? 'La pueden leer las IA de internet. Toca para que sea privada' : 'Solo la lee la IA de este PC. Toca para permitir las de internet') + '">' + (c.fuera ? 'Internet' : 'Privada') + '</button></div>').join('') +
    (carpetas.length ? '' : '<p>Guarda aquí tus archivos por asuntos y luego pregúntame por ellos.</p>') + '<form hidden><input class="cj" maxlength="60" aria-label="Nombre de la carpeta" placeholder="Nombre de la carpeta"><button class="b azul">Crear</button></form><div class="rec-b"><button type="button" class="b sec" data-nueva>Nueva carpeta</button><button type="button" class="b sec" data-todo>' + (carpetas.length > 6 ? 'Ver las ' + carpetas.length : 'Configurar') + '</button></div>';
  const va = f => (...x) => { abre(''); f(...x); };
  d.querySelectorAll('.rec').forEach(r => {
    const ruta = r.dataset.ruta, c = v.find(x => x.ruta === ruta); r.querySelector('[data-abre]').onclick = () => va(o.abrir)(ruta); r.querySelector('.sale').onclick = () => o.permitir(c);
    r.ondragover = e => { e.preventDefault(); r.classList.add('on'); }; r.ondragleave = () => r.classList.remove('on'); r.ondrop = e => { e.preventDefault(); r.classList.remove('on'); o.soltar(ruta, [...e.dataTransfer.files]); };
  });
  const f = d.querySelector('form'); d.querySelector('[data-nueva]').onclick = () => { f.hidden = !f.hidden; if (!f.hidden) f.querySelector('input').focus(); }; d.querySelector('[data-todo]').onclick = () => va(o.abrir)('');
  f.onsubmit = e => { e.preventDefault(); const n = f.querySelector('input').value.trim(); if (n) va(o.crear)(n); };
}
addEventListener('pointerdown', e => { if (cajon && !e.target.closest('#cajon,#bajo')) abre(''); }); addEventListener('keydown', e => { if (e.key === 'Escape' && cajon) abre(''); });
const canal = window.BroadcastChannel ? new BroadcastChannel('orion') : null;
const contar = golpe => { if (canal && api.pequena) { const k = piensa || elegida; canal.postMessage({ de: 'grande', modo, color: num(IA[k][1]), colores: CINTO.map(x => num(IA[x][1])), quien: CINTO.map(x => k === 'todas' || k === 'local' ? true : k === x), di: $('#situacion').textContent || $('#el').textContent, golpe }); } };
let entrando = false;
const api = {
  pequena: null,
  /** Al abrir el programa: noche cerrada, y prende la hoguera. Cualquier orden la corta. */
  entrada() {
    if (sessionStorage.orion_entrada || matchMedia('(prefers-reduced-motion: reduce)').matches) return; sessionStorage.orion_entrada = 1;
    entrando = true; HOGUERA.apagar(); setTimeout(() => { if (entrando) HOGUERA.estado('escucha'); }, 1100); setTimeout(() => { if (entrando) { entrando = false; HOGUERA.estado(modo); } }, 4600);
  },
  /** Orión en una ventanita que siempre está encima. El navegador solo deja abrirla después de un toque. */
  async miniatura() {
    if (!window.documentPictureInPicture) throw new Error('Tu navegador no deja abrir la miniatura. Actualiza Edge o Chrome.');
    if (api.pequena) { api.pequena.close(); return; }
    let v; try { v = await documentPictureInPicture.requestWindow({ width: 260, height: 330 }); } catch (e) { throw new Error('Toca el botón de la miniatura: por voz no me dejan abrirla.'); }
    api.pequena = v; v.document.title = 'Miniatura'; v.document.body.style.cssText = 'margin:0;background:#070203;overflow:hidden'; const f = v.document.createElement('iframe'); f.src = new URL('mini.html?v=3', location.href).href; f.allow = 'microphone'; f.style.cssText = 'border:0;width:100vw;height:100vh;display:block'; v.document.body.append(f);
    v.addEventListener('pagehide', () => { api.pequena = null; });
  },
  cerrarMini() { if (api.pequena) api.pequena.close(); },
  montar(x) {
    o = x; if (canal) canal.onmessage = e => { const d = e.data; if (d.de !== 'mini') return; if (d.que === 'hola') contar(); else o.mini(d); };
    viva = HOGUERA.montar($('#atras'), $('#fuego'), $('#delante')); HOGUERA.colores(TIENDAS.map(k => num(IA[k][1])).concat([[1, .50, .16]]));
    document.body.classList.toggle('conpc', pc); tira(); medir(); pinta();
    new ResizeObserver(medir).observe($('.escena')); new ResizeObserver(() => document.documentElement.style.setProperty('--pie', $('.pie').offsetHeight + 'px')).observe($('.pie')); new MutationObserver(medir).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  },
  estado(m) { document.body.dataset.modo = m; if (m !== modo) { modo = m; if (!entrando || m !== 'reposo') { entrando = false; HOGUERA.estado(m); } cuenta(); } contar(); },
  ia(k, c) { elegida = IA[k] ? k : 'gemini'; con = c; piensa = ''; if (viva !== false || o.elegir) { quien(); pinta(); } },
  medir,
  /** La IA que contesta de verdad en cada momento, que puede no ser la elegida. */
  turno(k) { piensa = k; pinta(); },
  carpetas(l) { carpetas = l.slice().sort((a, b) => b.archivos - a.archivos); if (cajon === 'memoria') pintaMemoria(); },
  mira() {}, documento(si) { const b = document.querySelector('#bajo [data-t=documento]'); if (b) b.hidden = !si; },
  empieza() { pasos = []; listar(); },
  paso(t) { const u = pasos[pasos.length - 1]; if (!t || (u && u.t === t)) return; if (u) u.ya = true; pasos.push({ t }); listar(); },
  fin() { if (pasos.length) { pasos[pasos.length - 1].ya = true; listar(); } piensa = ''; api.mira(''); pinta(); },
  salud(d) { pc_ = d; if (d.cpu != null) { carga = carga * .6 + d.cpu * .4; HOGUERA.cansa(carga > 85); } const e = $('#t-pc'); if (e) e.textContent = d.cpu == null ? '' : d.cpu + ' %'; if (cajon === 'pc') pintaPC(); },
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
