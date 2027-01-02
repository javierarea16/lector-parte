/* La oficina: la otra cara de Orión, que se elige en lugar del campamento. Cada IA tiene su mesa y solo se mueve si de verdad está haciendo algo.
   El 3D está en oficina/motor.js, que no se descarga hasta que se elige. Aquí va lo demás: letreros, encargos que se arrastran a una mesa, bandeja, ficha de cada uno, uso y tope del día.
   OFICINA.montar({...}) · .pon(si) · .chat(estado del chat) · .encargos() algo ha cambiado en las misiones · .acaba(mision) */
window.OFICINA = (function () {
'use strict';
const NOM = { orion: 'Orión', gemini: 'Gemini', claude: 'Claude', chatgpt: 'ChatGPT' }, CLAVE = { orion: 'local', gemini: 'gemini', claude: 'claude', chatgpt: 'chatgpt' }, GENTE = ['orion', 'gemini', 'claude', 'chatgpt'];
const COLOR = { orion: '255,120,60', gemini: '96,156,255', claude: '255,146,84', chatgpt: '52,220,160' };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), $ = (s, d) => (d || document).querySelector(s), pc = location.hostname === '127.0.0.1';
const aqui = (document.currentScript.src || '').replace(/[^/]*$/, '') + 'oficina/', V = '?v=1', corto = (t, n) => t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
const tiempo = ms => { const s = Math.round(ms / 1000); return s < 60 ? s + ' s' : s < 3600 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1).replace('.', ',') + ' h'; };
let o = {}, A = null, activa = false, cargando = null, ui = null, abierta = '', ch = { modo: 'reposo', quien: 'gemini', con: {} }, entrega = {}, arrastra = null, avisado = {}, enPapel = 0, pide = () => false;

/* ---------- cómo está cada uno ---------- */
/** → { m: postura, t: lo que dice su letrero } */
function como(q) {
  const k = CLAVE[q], hay = q === 'orion' || !!ch.con[k], red = navigator.onLine, de = pc ? MISIONES.de(k) : { ahora: null, luego: [], hechas: [] }, chat = q === 'orion' ? ch.quien === 'local' : ch.quien === k;
  if (!hay) return { m: 'fuera', t: pc || q === 'gemini' ? 'Sin conectar' : 'Solo en el PC' }; if (q !== 'orion' && !red) return { m: 'fuera', t: 'Sin internet' + (de.luego.length ? ', ' + de.luego.length + ' en espera' : '') };
  if (pide() && (chat || (ch.quien === 'todas' && q === 'orion'))) return { m: 'pregunta', t: 'Espera tu respuesta' };
  if (q === 'orion' && ch.modo === 'escucha') return { m: 'escucha', t: 'Te escucha' }; if (q === 'orion' && ch.modo === 'habla') return { m: 'habla', t: 'Te contesta' };
  if (chat && (ch.modo === 'piensa' || ch.modo === 'trabaja' || ch.modo === 'busca')) return { m: ch.modo === 'piensa' ? 'piensa' : 'trabaja', t: ch.modo === 'busca' ? 'Mira en el archivo' : 'Con lo que has pedido' };
  const va = A && A.anda(q); if (va === 'bandeja') return { m: 'libre', t: 'Lo lleva a la bandeja' };
  if (de.ahora) { const m = de.ahora, n = m.pasos.length, h = m.pasos.filter(p => p.hecho).length; return { m: n ? 'trabaja' : 'piensa', t: n ? (h < n ? 'Paso ' + (h + 1) + ' de ' + n : 'Lo escribe') : 'Hace el plan' }; }
  const para = de.hechas.find(m => m.estado === 'parada' && !m.leida); if (para) return { m: 'pregunta', t: 'No ha podido: míralo' };
  if (pc && REGISTRO.queda(k) <= 0) return { m: 'libre', t: 'Ha llegado a su tope de hoy' }; if (q === 'orion' && ch.modo !== 'reposo') return { m: 'libre', t: 'Al mando' };
  return { m: 'libre', t: de.luego.length ? (de.luego.length === 1 ? 'Un encargo en espera' : de.luego.length + ' encargos en espera') : q === 'orion' ? 'Al mando' : 'Libre' };
}
function estados() { if (!A) return; for (const q of GENTE) { const e = como(q); A.estado(q, e.m); const b = $('[data-ch="' + q + '"]', ui); b.dataset.m = e.m; const s = $('small', b); if (s.textContent !== e.t) s.textContent = e.t; b.classList.toggle('chatea', CLAVE[q] === ch.elegida || (ch.elegida === 'todas' && q !== 'orion' && !!ch.con[CLAVE[q]])); } if (abierta) fichaViva(); }

/* ---------- lo de encima ---------- */
function monta() {
  ui = document.createElement('div'); ui.id = 'oficina-ui'; document.body.append(ui);
  ui.innerHTML = '<div class="of-ls">' + GENTE.map(q => '<button type="button" class="of-l" data-ch="' + q + '" style="--k:' + COLOR[q] + '"><b>' + NOM[q] + '</b><small></small></button>').join('') +
    (pc ? '<button type="button" class="of-z" data-z="archivo">Memoria</button><button type="button" class="of-z" data-z="tablon">Encargos</button><button type="button" class="of-z" data-z="bandeja">Bandeja</button>' : '') + '<button type="button" class="of-z" data-z="mapas">Las tres juntas</button></div>' +
    (pc ? '<section class="of-c" id="of-enc" aria-label="Encargos"><h2>Encargos</h2><form><input class="cj" maxlength="1500" aria-label="Nuevo encargo" placeholder="Compara tres hoteles en Cuenca"><button class="b azul">Apuntar</button></form><div class="of-t"></div></section><section class="of-c" id="of-ban" aria-label="Bandeja"><h2>Bandeja</h2><div class="of-t"></div></section>' : '') +
    '<aside class="of-f" hidden></aside><button type="button" class="of-v b sec" hidden>Ver toda la oficina</button>';
  ui.querySelectorAll('[data-ch]').forEach(b => { b.onclick = () => toca(b.dataset.ch); }); ui.querySelectorAll('[data-z]').forEach(b => { b.onclick = () => toca(b.dataset.z); }); $('.of-v', ui).onclick = () => toca('');
  const f = $('#of-enc form', ui); if (f) f.onsubmit = e => { e.preventDefault(); const i = $('input', f), t = i.value.trim(); if (!t) return; i.value = ''; MISIONES.apunta(t).catch(x => o.aviso(x.message, true)); };
}
function toca(q) {
  if (q === 'archivo') return pc ? o.memoria() : 0; if (q === 'mapas') return o.elegir('todas'); if (q === 'tablon' || q === 'bandeja') { const c = $(q === 'tablon' ? '#of-enc' : '#of-ban', ui); if (!c) return; c.classList.remove('mira'); void c.offsetWidth; c.classList.add('mira'); if (innerWidth < 760) { const ya = c.classList.contains('sube'); ui.querySelectorAll('.of-c').forEach(x => x.classList.remove('sube')); c.classList.toggle('sube', !ya); return; } const i = $('input', c); if (i) i.focus(); return; }
  ui.querySelectorAll('.sube').forEach(x => x.classList.remove('sube'));
  if (!q || q === abierta) { abierta = ''; A.vuela(''); pintaFicha(); return; }
  abierta = q; A.vuela(q); pintaFicha(); if (pc) { const m = MISIONES.de(CLAVE[q]).hechas.find(x => x.estado === 'parada' && !x.leida); if (m) MISIONES.leida(m.id); }
}
/** La ficha de quien se ha tocado. */
function pintaFicha() {
  const d = $('.of-f', ui), q = abierta; d.hidden = !q; $('.of-v', ui).hidden = !q; document.body.classList.toggle('of-ficha', !!q); sitio(); if (!q) { d.dataset.q = ''; return; }
  const k = CLAVE[q], hay = q === 'orion' ? LOCAL.lista : !!ch.con[k]; d.dataset.q = q; d.style.setProperty('--k', COLOR[q]);
  d.innerHTML = '<header><h2>' + NOM[q] + '</h2><button type="button" data-x aria-label="Cerrar">×</button></header><p class="of-e"></p>' +
    (q === 'orion' ? '<p class="nota">' + (hay ? 'Lleva la oficina y trabaja con la IA de este PC, también sin internet.' : pc ? 'Recibe lo que pides y lo reparte. Para que trabaje él, también sin internet, instala la IA de este PC.' : 'Recibe lo que pides y contesta con Gemini.') + '</p>' : '') +
    (hay || q === 'orion' ? '<div class="of-b"><button type="button" class="b sec" data-habla>' + (CLAVE[q] === ch.elegida ? 'Es con quien hablas' : 'Hablar con ' + NOM[q]) + '</button></div>' : '<div class="of-b"><button type="button" class="b azul" data-conecta>' + (pc || q === 'gemini' ? 'Conectar en Ajustes' : 'Está en el programa del PC') + '</button></div>') +
    (pc && hay ? '<form><input class="cj" maxlength="1500" aria-label="Encargo para ' + NOM[q] + '" placeholder="Encárgale algo a ' + NOM[q] + '"><button class="b azul">Dárselo</button></form>' : '') + '<div class="of-a"></div><div class="of-u"></div><div class="of-h"></div>';
  $('[data-x]', d).onclick = () => toca(''); const h = $('[data-habla]', d); if (h) { h.disabled = CLAVE[q] === ch.elegida || (!pc && q === 'orion'); h.onclick = () => o.elegir(k); } const c = $('[data-conecta]', d); if (c) { c.disabled = !pc && q !== 'gemini'; c.onclick = () => o.ajustes(); }
  const f = $('form', d); if (f) f.onsubmit = e => { e.preventDefault(); const i = $('input', f), t = i.value.trim(); if (!t) return; i.value = ''; o.encarga(t, k); }; fichaViva(true);
}
function fichaViva(toda) {
  const d = $('.of-f', ui), q = abierta, k = CLAVE[q], pon = (s, h) => { const e = $(s, d); if (e && e.ya !== h) { e.ya = h; e.innerHTML = h; return e; } }; const e = como(q); pon('.of-e', esc(e.t)); if (!pc) return;
  const de = MISIONES.de(k), m = de.ahora; pon('.of-a', (m ? '<h3>Ahora</h3><p>' + esc(corto(m.que, 180)) + '</p>' + (m.pasos.length ? '<ol>' + m.pasos.map((p, i) => '<li class="' + (p.hecho ? 'ya' : m.pasos.findIndex(x => !x.hecho) === i ? 'va' : '') + '">' + esc(corto(p.que, 110)) + '</li>').join('') + '</ol>' : '') : '') + (de.luego.length ? '<h3>Después</h3><ul>' + de.luego.slice(0, 5).map(x => '<li>' + esc(corto(x.que, 90)) + '</li>').join('') + '</ul>' : ''));
  const u = REGISTRO.hoy(k), to = REGISTRO.tope(k), b = pon('.of-u', '<h3>Hoy</h3><p>' + (u.n === 1 ? 'Una consulta' : u.n + ' consultas') + ', ' + tiempo(u.ms) + ' trabajando y unos ' + u.fichas.toLocaleString('es-ES') + ' tokens.</p>' + (to === Infinity ? '<p class="nota">Trabaja en este PC: no tiene tope ni manda nada fuera.</p>' : '<i class="of-m" style="--v:' + Math.min(100, to ? u.n / to * 100 : 100) + '%"></i><label>Tope de consultas al día para sus encargos <input class="cj" type="number" min="0" max="5000" value="' + to + '"></label>'));
  if (b) { const i = $('input', b); if (i) i.onchange = () => { REGISTRO.ponTope(k, i.value); MISIONES.mueve(); estados(); }; }
  const r = k === 'local' ? [] : REGISTRO.ultimos(k, 12), hc = pon('.of-h', (de.hechas.length ? '<h3>Lo último que ha hecho</h3>' + de.hechas.slice(0, 5).map(x => '<button type="button" class="of-r" data-lee="' + x.id + '"' + (x.texto ? '' : ' disabled') + '>' + esc(corto(x.titulo || x.que, 90)) + '<small>' + (x.estado === 'parada' ? 'No ha salido: ' + esc(x.fallo) : cuando(x.fin) + ', ' + x.n + ' consultas' + (x.seg ? ', ' + tiempo(x.seg * 1000) : '')) + '</small></button>').join('') : '') +
    (r.length ? '<details><summary>Qué se le ha mandado</summary><p class="nota">Así salió de este PC, con lo privado ya tapado. Se queda apuntado aquí.</p>' + r.map(x => '<div class="of-s"><small>' + cuando(x.t) + ', ' + x.c.toLocaleString('es-ES') + ' letras, ' + tiempo(x.ms) + (x.ok ? '' : ', falló') + '</small>' + esc(corto(x.que, 260)) + '</div>').join('') + '</details>' : ''));
  if (hc) hc.querySelectorAll('[data-lee]').forEach(x => { x.onclick = () => lee(x.dataset.lee); });
}
const cuando = t => { const d = new Date(t), h = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? 'hoy a las ' + h : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ', ' + h; };
function lee(id) { const m = MISIONES.lista.find(x => x.id === id); if (!m || !m.texto) return; MISIONES.leida(id); if (abierta) toca(''); o.leer(m); }

/* ---------- encargos y bandeja ---------- */
function encargos() {
  if (!activa || !ui || !pc) return; const l = MISIONES.lista, cola = l.filter(m => m.estado === 'cola'), van = l.filter(m => m.estado === 'va' || m.estado === 'espera'), hechas = l.filter(m => m.fin && m.texto), nuevas = hechas.filter(m => m.leida === false);
  const quien = m => NOM[GENTE.find(q => CLAVE[q] === m.quien)] || 'Orión', c = $('#of-enc .of-t', ui), b = $('#of-ban .of-t', ui);
  const h = (cola.length ? cola.map(m => '<article class="of-k" data-id="' + m.id + '" tabindex="0"><p>' + esc(corto(m.que, 150)) + '</p><div><button type="button" data-auto>Que decida Orión</button><button type="button" data-a>Dárselo a…</button><button type="button" data-q aria-label="Quitar">×</button></div></article>').join('') + '<p class="nota">Arrastra cada uno a la mesa de quien quieras que lo haga.</p>' : '') +
    van.map(m => { const d = MISIONES.de(m.quien || ''), si = d.ahora === m, no = si ? '' : m.estado === 'espera' ? (m.sigue ? (m.fallo || 'Sigue más tarde') : 'Toca ' + cuando(m.cuando)) : MISIONES.puede(m.quien || '') || 'Espera su turno', n = m.pasos.length; return '<div class="of-w' + (si ? ' si' : '') + '" style="--k:' + (COLOR[GENTE.find(q => CLAVE[q] === m.quien)] || COLOR.orion) + ';--v:' + (n ? m.pasos.filter(p => p.hecho).length / (n + 1) * 100 : 4) + '%"><b>' + quien(m) + '</b> ' + esc(corto(m.que, 80)) + '<small>' + esc(si ? (n ? m.pasos.filter(p => p.hecho).length + ' de ' + n + (n === 1 ? ' paso' : ' pasos') : 'Hace el plan') : no) + '</small><button type="button" data-q="' + m.id + '" aria-label="Quitar">×</button></div>'; }).join('');
  if (c.ya !== h) { c.ya = h; c.innerHTML = h || '<p class="nota">Apunta aquí lo que haya que hacer y arrástralo a una mesa. Cada uno trabaja por su cuenta, a la vez que los demás.</p>'; cartas(c); }
  const g = hechas.slice(0, 12).map(m => '<button type="button" class="of-r' + (m.leida === false ? ' nueva' : '') + '" data-lee="' + m.id + '">' + esc(corto(m.titulo || m.que, 90)) + '<small>' + quien(m) + ', ' + cuando(m.fin) + '</small></button>').join('');
  if (b.ya !== g) { b.ya = g; b.innerHTML = g || '<p class="nota">Aquí te dejan lo terminado.</p>'; b.querySelectorAll('[data-lee]').forEach(x => { x.onclick = () => lee(x.dataset.lee); }); }
  $('#of-ban h2', ui).innerHTML = 'Bandeja' + (nuevas.length ? ' <em>' + nuevas.length + (nuevas.length === 1 ? ' nuevo' : ' nuevos') + '</em>' : ''); $('[data-z=bandeja]', ui).textContent = nuevas.length ? 'Bandeja: ' + nuevas.length : 'Bandeja';
  if (A) A.papeles(cola.length + van.length, Math.max(0, nuevas.length - enPapel)); estados();
}
function cartas(c) {
  c.querySelectorAll('[data-q]').forEach(b => { b.onclick = () => MISIONES.quita(b.dataset.q || b.closest('.of-k').dataset.id).then(encargos); });
  c.querySelectorAll('[data-auto]').forEach(b => { b.onclick = () => { const id = b.closest('.of-k').dataset.id, m = MISIONES.lista.find(x => x.id === id); da(id, MISIONES.reparte(m.que)); }; });
  c.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => { const d = b.parentNode, id = b.closest('.of-k').dataset.id; d.innerHTML = GENTE.map(q => '<button type="button" data-p="' + q + '">' + NOM[q] + '</button>').join(''); d.querySelectorAll('[data-p]').forEach(x => { x.onclick = () => da(id, CLAVE[x.dataset.p]); }); d.firstChild.focus(); }; });
  c.querySelectorAll('.of-k').forEach(k => { k.onpointerdown = e => { if (e.button || e.target.closest('button')) return; e.preventDefault(); arrastra = { k, id: k.dataset.id, x: e.clientX, y: e.clientY, va: null }; }; });
}
const da = (id, q) => MISIONES.da(id, q).then(m => { const g = GENTE.find(x => CLAVE[x] === q); o.aviso((g === 'orion' ? 'Me pongo yo' : 'Para ' + NOM[g]) + (MISIONES.puede(q) ? '. ' + MISIONES.puede(q) + '.' : '.')); }).catch(e => { o.aviso(e.message, true); const c = $('#of-enc .of-t', ui); c.ya = ''; encargos(); });
addEventListener('pointermove', e => {
  const a = arrastra; if (!a) return; if (!a.va) { if (Math.hypot(e.clientX - a.x, e.clientY - a.y) < 6) return; a.va = a.k.cloneNode(true); a.va.className = 'of-k of-va'; a.va.style.width = a.k.offsetWidth + 'px'; $('div', a.va).remove(); document.body.append(a.va); a.k.classList.add('sale'); document.body.classList.add('of-lleva'); }
  a.va.style.transform = 'translate(' + (e.clientX - 40) + 'px,' + (e.clientY - 22) + 'px) rotate(-2deg)'; const q = mesa(e); a.q = q; ui.querySelectorAll('[data-ch]').forEach(b => b.classList.toggle('aqui', b.dataset.ch === q));
});
/** La mesa que hay debajo: por su letrero o por el 3D. */
function mesa(e) { const d = document.elementFromPoint(e.clientX, e.clientY), l = d && d.closest('[data-ch]'); if (l) return l.dataset.ch; if (!d || d.id !== 'oficina') return ''; const q = A.en(e.clientX, e.clientY); return GENTE.includes(q) ? q : ''; }
const fin = e => { const a = arrastra; if (!a) return; arrastra = null; if (!a.va) return; a.va.remove(); a.k.classList.remove('sale'); document.body.classList.remove('of-lleva'); ui.querySelectorAll('.aqui').forEach(b => b.classList.remove('aqui')); if (e.type === 'pointerup' && a.q) da(a.id, CLAVE[a.q]); };
addEventListener('pointerup', fin); addEventListener('pointercancel', fin);

/* ---------- la escena ---------- */
function sitio() { if (!A) return; const w = innerWidth, mov = w < 760; A.hueco(mov ? 60 : 8, 0, mov && abierta ? innerHeight * .38 : mov ? 120 : 20, abierta && !mov && !document.body.classList.contains('panel') ? Math.min(380, w * .3) : 0); A.tam(); }
function letreros() {
  if (document.body.classList.contains('panel')) return; const w = innerWidth;
  for (const q of GENTE) { const b = $('[data-ch="' + q + '"]', ui), [x, y] = A.letrero(q); b.style.transform = 'translate(' + Math.round(Math.max(44, Math.min(w - 44, x))) + 'px,' + Math.round(Math.max(40, y)) + 'px) translate(-50%,-100%)'; }
  ui.querySelectorAll('[data-z]').forEach(b => { const [x, y] = A.letrero(b.dataset.z); b.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%,-100%)'; b.hidden = !!abierta || x < 30 || x > w - 30; });
}
/** Luz de la calle: de noche 0, de día 1, con amanecer y anochecer según el mes. */
function luz(d) { d = d || new Date(); const n = (d - new Date(d.getFullYear(), 0, 0)) / 864e5, largo = 12.1 - 3.1 * Math.cos((n + 10) / 365 * 2 * Math.PI), medio = -d.getTimezoneOffset() === 120 ? 14.6 : 13.6, h = d.getHours() + d.getMinutes() / 60, x = Math.min(h - (medio - largo / 2), medio + largo / 2 - h); const t = Math.min(1, Math.max(0, (x + .5) / 1)); return t * t * (3 - 2 * t); }
const cargar = () => cargando || (cargando = (async () => {
  const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = aqui + 'oficina.css' + V; const css = new Promise(ok => { c.onload = c.onerror = ok; }); document.head.append(c);
  await new Promise((ok, no) => { const s = document.createElement('script'); s.src = aqui + 'motor.js' + V; s.onload = ok; s.onerror = () => no(new Error('No se ha podido cargar la oficina.')); document.head.append(s); }); await css;
  const z = document.createElement('canvas'); z.id = 'oficina'; z.setAttribute('aria-hidden', 'true'); $('.escena').prepend(z); monta();
  A = await OFICINA3D.crear(z, { base: aqui, v: V, toca: q => toca(q), pinta: letreros }); A.dia(luz(), true); setInterval(() => A.dia(luz()), 6e4); new ResizeObserver(sitio).observe(z); addEventListener('resize', sitio); addEventListener('online', () => { estados(); if (pc) MISIONES.mueve(); }); addEventListener('offline', estados);
  document.addEventListener('visibilitychange', vive); new MutationObserver(vive).observe(document.body, { attributes: true, attributeFilter: ['class'] }); addEventListener('keydown', e => { if (e.key === 'Escape' && abierta && activa) toca(''); }); setInterval(() => { if (activa) estados(); }, 1000);
})().catch(e => { cargando = null; throw e; }));
function vive() { if (A) A.vivo(activa && !document.hidden); }
const api = {
  activa: () => activa, motor: () => A, luz,
  montar(x) { o = x; pide = x.pide; REGISTRO.alCambiar = q => { if (activa && abierta) fichaViva(); if (pc && REGISTRO.tope(q) !== Infinity && REGISTRO.queda(q) === Math.round(REGISTRO.tope(q) * .2) && avisado[q] !== new Date().toDateString()) { avisado[q] = new Date().toDateString(); const g = GENTE.find(y => CLAVE[y] === q); o.aviso(NOM[g] + ' ya ha gastado el 80 % de su tope de hoy.'); } }; },
  async pon(si) {
    if (si === activa) return; activa = si; document.body.classList.toggle('oficina', si); if (!si) { if (abierta) toca(''); vive(); return; }
    try { await cargar(); } catch (e) { activa = false; document.body.classList.remove('oficina'); throw e; } if (!activa) return; vive(); sitio(); encargos(); estados();
  },
  chat(e) { const antes = ch.modo; ch = e; if (!activa || !A) return; estados(); if (e.modo === 'busca' && antes !== 'busca' && pc) A.paseo('orion', 'archivo'); },
  encargos,
  /** Alguien ha terminado: se levanta y lo lleva a la bandeja. */
  acaba(m) { if (!activa || !A) return; const q = GENTE.find(x => CLAVE[x] === m.quien); if (m.texto && q) { enPapel++; if (!A.paseo(q, 'bandeja', () => { enPapel--; encargos(); })) enPapel--; } encargos(); }
};
return api;
})();
