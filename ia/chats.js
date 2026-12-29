/* La conversación entera, con temas y carpetas. Vive cerrada debajo de la escena y se sube desde la barra de abajo.
   Se guarda en este PC (pc/chats.py). A la IA solo le llegan los últimos mensajes: de eso se encarga app.js.
   CHATS.montar({ abrirTema(x), nuevo(), documento(t), aviso(t, mal), ocupado() }); .nota(q, t, { doc, guarda, privado }); .vivo(t); .estado(t); .abre(); .cierra(); .orden(llano) */
'use strict';
window.CHATS = (() => {
const hay = !!(window.VOZ && VOZ.pc), $ = s => caja.querySelector(s), esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const caja = document.getElementById('chat'), tirador = document.getElementById('sube'), llano = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
let o = {}, temas = [], carpetas = [], tema = '', msgs = [], pendiente = '', vale = false, carpetaNueva = '', busca = '', halladas = null, abierto = false, menu = '', cola = Promise.resolve(), hechas = {}, ultimo = Date.now(), porGuardar = [], vez = 0;
const pide = async d => {
  let r; try { r = await fetch('/api/chats', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }); } catch (e) { throw new Error('El programa no responde. Ciérralo y ábrelo otra vez.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'No he podido hacerlo.'); return j;
};
const pon = r => { if (r.temas) temas = r.temas; if (r.carpetas) carpetas = r.carpetas; pintaLado(); return r; };
const va = p => p.then(pon).catch(e => o.aviso(e.message, true));
const actual = () => temas.find(x => x.id === tema), privadaEs = c => carpetas.some(x => x.id === c && x.privada);

/* ---------- guardar ---------- */
function guarda() {
  if (!hay || !porGuardar.length || !vale) return;
  const l = porGuardar, n = vez, titulo = hechas.titulo, carpeta = carpetaNueva, privado = hechas.privado; porGuardar = [];
  cola = cola.then(async () => {
    const mio = n === vez ? tema : hechas['de' + n] || '', r = await pide({ que: 'guarda', id: mio, titulo, carpeta, privado, mensajes: l });
    hechas['de' + n] = r.id; if (n === vez && !tema) { tema = r.id; o.sigue(tema); }
    temas = [r].concat(temas.filter(x => x.id !== r.id)); if (abierto) { rotulo(); pintaLado(); }
  }).catch(e => o.aviso('No he podido guardar la conversación. ' + e.message, true));
}
function mete(m, guardar) { msgs.push(m); if (msgs.length > 400) msgs.shift(); if (guardar) porGuardar.push(m); if (abierto) { $('.ch-vivo').before(burbuja(m)); vacia(); baja(); } }
/** Lo que se le pide y no pasa por la IA («sube el volumen») se ve en el chat, pero no abre un tema él solo. */
function pideAlgo(t) { pendiente = t; }
function nota(q, t, x = {}) {
  const g = x.guarda !== false, h = Date.now() / 1000; ultimo = Date.now();
  if (q === 'el' && pendiente) mete({ q: 'tu', t: pendiente, h }, g);
  if (q !== 'doc') pendiente = '';
  if (q === 'tu' && g) { if (!vale) hechas.titulo = t; vale = true; }
  hechas.privado = !!x.privado; mete(Object.assign({ q, t, h }, x.doc ? { doc: x.doc } : {}, x.casa ? { casa: true } : {}), g); vivo(''); guarda();
  if (!vale && porGuardar.length > 20) porGuardar.splice(0, porGuardar.length - 20);
}
/** Si se ha corregido el documento a mano, el tema se queda con la versión corregida. */
function corregido(doc) { const m = msgs.filter(x => x.doc).pop(), id = tema; if (!m || !doc || m.doc === doc || !id) return; m.doc = doc; cola = cola.then(() => pide({ que: 'documento', id, doc })).catch(() => {}); }
function limpia() { vez++; tema = ''; msgs = []; porGuardar = []; pendiente = ''; vale = false; hechas.titulo = ''; carpetaNueva = ''; if (abierto) pinta(); }

/* ---------- la hoja ---------- */
const hora = h => { const d = new Date(h * 1000), hoy = new Date(); return (d.toDateString() === hoy.toDateString() ? '' : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) + ', ') + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }); };
function burbuja(m) {
  const d = document.createElement('div'); d.className = 'ms ' + m.q; d.title = hora(m.h);
  if (m.q === 'doc') { d.innerHTML = '<button type="button"><b>' + esc(m.t || 'Documento') + '</b><small>' + esc((m.doc || '').replace(/[#*_|]/g, '').replace(/\s+/g, ' ').slice(0, 130)) + '</small><i>Abrir documento</i></button>'; d.firstChild.onclick = () => { if (o.ocupado()) return o.aviso('Espera a que acabe.'); cierra(); o.documento(m.doc); }; }
  else d.textContent = m.t;
  return d;
}
const baja = () => { const l = $('.ch-ms'); l.scrollTop = l.scrollHeight; };
const vacia = () => { $('.ch-nada').hidden = !!msgs.length; };
function vivo(t) { if (!abierto) return; const v = $('.ch-vivo'), l = $('.ch-ms'), sigue = l.scrollHeight - l.scrollTop - l.clientHeight < 90; v.hidden = !t; v.textContent = t; if (t && sigue) baja(); }
function estado(t) { if (!abierto) return; const v = $('.ch-vivo'); if (t && (v.hidden || v.dataset.e)) { vivo(t + '…'); v.dataset.e = 1; } else if (!t && v.dataset.e) vivo(''); if (!t) delete v.dataset.e; }
function rotulo() {
  const c = actual(); $('.ch-tit').textContent = c ? c.titulo : 'Conversación nueva';
  $('.ch-sub').textContent = c && (c.privado || privadaEs(c.carpeta)) || (!c && privadaEs(carpetaNueva)) ? 'Privada: solo contesta la IA de este PC' : (carpetas.find(x => x.id === (c ? c.carpeta : carpetaNueva)) || {}).nombre || '';
}
function pinta() {
  rotulo(); const l = $('.ch-ms'); l.querySelectorAll('.ms:not(.ch-vivo)').forEach(x => x.remove()); const v = $('.ch-vivo'); v.hidden = true; msgs.forEach(m => v.before(burbuja(m))); vacia(); pintaLado(); baja();
}
const fila = c => '<div class="ch-t' + (c.id === tema ? ' on' : '') + '" draggable="true" data-id="' + c.id + '"><button type="button" data-ab>' + (c.fijo ? '<em title="Fijada">★</em> ' : '') + esc(c.titulo) + (c.trozo ? '<small>' + esc(c.trozo) + '</small>' : '') + '</button><button type="button" class="ch-m" data-me aria-label="Opciones de ' + esc(c.titulo) + '">⋯</button>' + (menu === c.id ? menuTema(c) : '') + '</div>';
const menuTema = c => '<div class="ch-me"><button type="button" data-ren>Cambiar el nombre</button><button type="button" data-fij>' + (c.fijo ? 'Dejar de fijar' : 'Fijar arriba') + '</button>' + (carpetas.length ? '<label>Mover a <select data-mov><option value="">Sin carpeta</option>' + carpetas.map(k => '<option value="' + k.id + '"' + (k.id === c.carpeta ? ' selected' : '') + '>' + esc(k.nombre) + '</option>').join('') + '</select></label>' : '') + '<button type="button" data-bor>Borrar</button></div>';
const menuCarpeta = k => '<div class="ch-me"><button type="button" data-cnu>Nueva conversación aquí</button><button type="button" data-cre>Cambiar el nombre</button><button type="button" data-cpr>' + (k.privada ? 'Permitir las IA de internet' : 'Hacerla privada: solo la IA de este PC') + '</button><button type="button" data-cbo>Quitar la carpeta</button></div>';
const cerradas = new Set();
function pintaLado() {
  if (!abierto) return;
  const f = $('.ch-li'), sube = f.scrollTop; let h = '';
  if (halladas) h = halladas.length ? halladas.map(fila).join('') : '<p>Nada con «' + esc(busca) + '».</p>';
  else {
    const fijas = temas.filter(x => x.fijo), sueltas = temas.filter(x => !x.fijo && !x.carpeta), hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const grupo = (n, l) => l.length ? '<h3>' + n + '</h3>' + l.map(fila).join('') : '', dia = x => (hoy / 1000 - x.cuando) / 86400;
    h = grupo('Fijadas', fijas) + carpetas.map(k => { const l = temas.filter(x => x.carpeta === k.id && !x.fijo); return '<section class="ch-c" data-c="' + k.id + '"><div class="ch-ca"><button type="button" data-ce aria-expanded="' + !cerradas.has(k.id) + '">' + esc(k.nombre) + '<small>' + (k.privada ? 'Privada' : l.length || '') + '</small></button><button type="button" class="ch-m" data-me aria-label="Opciones de la carpeta ' + esc(k.nombre) + '">⋯</button>' + (menu === k.id ? menuCarpeta(k) : '') + '</div>' + (cerradas.has(k.id) ? '' : l.map(fila).join('') || '<p>Arrastra aquí una conversación.</p>') + '</section>'; }).join('') +
      '<section data-c="">' + grupo('Hoy', sueltas.filter(x => dia(x) <= 0)) + grupo('Esta semana', sueltas.filter(x => dia(x) > 0 && dia(x) <= 7)) + grupo('Antes', sueltas.filter(x => dia(x) > 7)) + '</section>';
    if (!temas.length && !carpetas.length) h = '<p>Aquí se irán guardando tus conversaciones, solo en este PC.</p>';
  }
  f.innerHTML = h; f.scrollTop = sube;
  f.querySelectorAll('.ch-t').forEach(x => {
    const id = x.dataset.id, c = temas.find(z => z.id === id) || {}, en = (s, g) => { const b = x.querySelector(s); if (b) b.onclick = g; };
    en('[data-ab]', () => abreTema(id)); en('[data-me]', () => { menu = menu === id ? '' : id; pintaLado(); });
    en('[data-ren]', () => { menu = ''; pintaLado(); escribe(f.querySelector('[data-id="' + id + '"]'), c.titulo, t => cambia(id, { titulo: t })); });
    en('[data-fij]', () => { menu = ''; cambia(id, { fijo: !c.fijo }); }); en('[data-bor]', () => { menu = ''; borra(id); });
    const m = x.querySelector('[data-mov]'); if (m) m.onchange = () => { menu = ''; cambia(id, { carpeta: m.value }); };
    x.ondragstart = e => { e.dataTransfer.setData('text/orion-tema', id); e.dataTransfer.effectAllowed = 'move'; };
  });
  f.querySelectorAll('[data-c]').forEach(x => {
    const id = x.dataset.c, k = carpetas.find(z => z.id === id), mio = e => [...e.dataTransfer.types].includes('text/orion-tema');
    x.ondragover = e => { if (mio(e)) { e.preventDefault(); e.stopPropagation(); x.classList.add('cae'); } }; x.ondragleave = () => x.classList.remove('cae');
    x.ondrop = e => { if (!mio(e)) return; e.preventDefault(); e.stopPropagation(); cambia(e.dataTransfer.getData('text/orion-tema'), { carpeta: id }); };
    if (!k) return; const en = (s, g) => { const b = x.querySelector('.ch-ca ' + s); if (b) b.onclick = g; };
    en('[data-ce]', () => { cerradas.has(id) ? cerradas.delete(id) : cerradas.add(id); pintaLado(); }); en('[data-me]', () => { menu = menu === id ? '' : id; pintaLado(); });
    en('[data-cnu]', () => { menu = ''; nuevo(id); }); en('[data-cre]', () => { menu = ''; pintaLado(); escribe(f.querySelector('[data-c="' + id + '"] .ch-ca'), k.nombre, t => va(pide({ que: 'carpeta', id, nombre: t }))); });
    en('[data-cpr]', () => { menu = ''; va(pide({ que: 'carpeta', id, privada: !k.privada }).then(r => { o.aviso(k.privada ? 'Lo nuevo que hables ahí sí puede ir a internet. Lo de antes sigue siendo privado.' : 'En «' + k.nombre + '» solo contestará la IA de este PC.'); return r; })).then(repasa); });
    en('[data-cbo]', () => { menu = ''; va(pide({ que: 'quita_carpeta', id })).then(() => o.aviso('Carpeta quitada. Sus conversaciones siguen aquí.')); });
  });
}
function escribe(d, valor, fin) {
  if (!d) return; d.innerHTML = '<input class="cj" maxlength="60" aria-label="Nombre">'; d.draggable = false; const x = d.firstChild; x.value = valor; x.focus(); x.select(); let ya = false;
  const acaba = si => { if (ya) return; ya = true; const t = x.value.trim(); if (si && t && t !== valor) fin(t); else pintaLado(); };
  x.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); acaba(true); } else if (e.key === 'Escape') acaba(false); }; x.onblur = () => acaba(true);
}
/** El tema abierto puede haber pasado a una carpeta privada: desde ya solo contesta la IA de este PC. */
const repasa = () => { const c = actual(); if (c && (c.privado || privadaEs(c.carpeta))) o.privada(); if (abierto) pinta(); };
const cambia = (id, d) => va(pide(Object.assign({ que: 'cambia', id }, d))).then(repasa);
function borra(id) {
  const c = temas.find(x => x.id === id); if (!c) return Promise.resolve(); if (id === tema && o.ocupado()) return Promise.resolve(o.aviso('Espera a que acabe.'));
  if (id === tema) o.nuevo(); return cola.then(() => va(pide({ que: 'borra', id }))).then(() => deshacer('Borrada «' + c.titulo + '».', () => va(pide({ que: 'recupera', id }))));
}
let quitaD = 0;
function deshacer(t, f) { const d = document.getElementById('deshacer'); clearTimeout(quitaD); d.innerHTML = '<span></span><button type="button">Deshacer</button>'; d.firstChild.textContent = t; d.lastChild.onclick = () => { d.hidden = true; f(); }; d.hidden = false; quitaD = setTimeout(() => { d.hidden = true; }, 9000); }
async function abreTema(id) {
  if (id === tema) return; if (o.ocupado()) return o.aviso('Espera a que acabe de contestar.');
  try { await cola; const x = await pide({ que: 'abre', id }); if (!o.abrirTema(x)) return; limpia(); tema = id; vale = true; msgs = x.mensajes; ultimo = Date.now(); if (abierto) { pinta(); document.getElementById('orden').focus(); } } catch (e) { o.aviso(e.message, true); }
}
function nuevo(carpeta) { if (o.ocupado()) return o.aviso('Espera a que acabe de contestar.'); if (!o.nuevo()) return; carpetaNueva = carpeta || ''; if (privadaEs(carpetaNueva)) o.privada(); if (abierto) { pinta(); document.getElementById('orden').focus(); } }
function abre() {
  if (!hay || abierto) return; abierto = true; menu = ''; caja.hidden = false; void caja.offsetHeight; document.body.classList.add('chat'); tirador.setAttribute('aria-expanded', 'true'); tirador.querySelector('span').textContent = 'Cerrar'; pinta(); va(pide({ que: 'lista' })).then(() => { if (abierto) pinta(); });
}
function cierra() { if (!abierto) return; abierto = false; document.body.classList.remove('chat'); tirador.setAttribute('aria-expanded', 'false'); tirador.querySelector('span').textContent = 'Conversación'; setTimeout(() => { if (!abierto) caja.hidden = true; }, 320); }
/** Lo que se le puede decir de viva voz. Devuelve true si era para el chat. */
function orden(l) {
  if (!hay) return false; let m;
  if (/^(?:abre|abreme|sube|ensename|muestra|ver) (?:el |la |las |mis )?(?:chat|chats|conversacion|conversaciones|temas|historial)(?: enter[oa])?$/.test(l)) { abre(); return true; }
  if (/^(?:cierra|baja|esconde|oculta) (?:el |la )?(?:chat|conversacion)$/.test(l)) { cierra(); return true; }
  if (/^(?:abre |empieza |crea )?(?:un |una )?(?:tema nuevo|nuevo tema|chat nuevo|nuevo chat)$/.test(l)) { nuevo(); return true; }
  if ((m = l.match(/^(?:abre|sigue con|vuelve a|retoma) (?:el tema|la conversacion|el chat|la charla)(?: de| del| sobre)?(?: el| la| los| las)? (.+)$/))) { const p = m[1].split(' '); pide({ que: 'lista' }).then(r => { pon(r); const x = temas.find(t => p.every(w => llano(t.titulo).includes(w))); if (x) return abreTema(x.id).then(abre); abre(); $('.ch-bu').value = m[1]; buscar(m[1]); }).catch(e => o.aviso(e.message, true)); return true; }
  return false;
}
let espera = 0;
function buscar(t) { busca = t.trim(); clearTimeout(espera); if (busca.length < 2) { halladas = null; return pintaLado(); } espera = setTimeout(() => { const q = busca; pide({ que: 'busca', texto: q }).then(r => { if (q === busca) { halladas = r.temas; pintaLado(); } }).catch(e => o.aviso(e.message, true)); }, 180); }
function montar(x) {
  o = x; if (!hay) return; tirador.hidden = false;
  caja.innerHTML = '<aside><button type="button" class="b azul ch-nu">Nueva conversación</button><input class="cj ch-bu" type="search" placeholder="Buscar" aria-label="Buscar en las conversaciones"><div class="ch-li"></div><button type="button" class="b sec ch-cn">Nueva carpeta</button></aside><div class="ch-pr"><header><button type="button" class="ch-la" aria-label="Temas y carpetas">☰</button><div><h2 class="ch-tit"></h2><small class="ch-sub"></small></div><button type="button" class="ch-x" aria-label="Cerrar la conversación" title="Cerrar (Esc)">✕</button></header><div class="ch-ms" role="log"><p class="ch-nada">Escribe abajo o háblame. La conversación se queda guardada aquí.</p><div class="ms el ch-vivo" hidden></div></div></div>';
  $('.ch-nu').onclick = () => nuevo(); $('.ch-x').onclick = cierra; $('.ch-la').onclick = () => caja.classList.toggle('lado'); $('.ch-bu').oninput = e => buscar(e.target.value);
  $('.ch-cn').onclick = () => { halladas = null; $('.ch-bu').value = ''; const d = document.createElement('div'); d.className = 'ch-t'; $('.ch-li').prepend(d); $('.ch-li').scrollTop = 0; escribe(d, '', t => va(pide({ que: 'carpeta', nombre: t }))); };
  let y = null; tirador.onpointerdown = e => { y = e.clientY; }; tirador.onpointerup = e => { if (y !== null && y - e.clientY > 24) abre(); y = null; }; tirador.onclick = () => abierto ? cierra() : abre();
  addEventListener('keydown', e => {
    if (e.ctrlKey && !e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); e.key === 'ArrowUp' ? abre() : cierra(); }
    else if (e.key === 'Escape' && abierto && document.getElementById('cajon').hidden && document.getElementById('pregunta').hidden) { if (menu) { menu = ''; pintaLado(); } else cierra(); }
  });
  caja.addEventListener('pointerdown', e => { if (menu && !e.target.closest('.ch-me,.ch-m')) { menu = ''; pintaLado(); } if (!e.target.closest('aside,.ch-la')) caja.classList.remove('lado'); });
  pide({ que: 'lista' }).then(pon).catch(() => {});
}
/** Tras recargar la ventana se sigue en el mismo tema. */
const usa = id => { if (hay && id) pide({ que: 'abre', id }).then(x => { tema = id; vale = true; msgs = x.mensajes.concat(msgs); if (abierto) pinta(); }).catch(() => {}); };
return { montar, nota, pideAlgo, corregido, limpia, vivo, estado, abre, cierra, orden, usa, borra, get tema() { return tema; }, get abierto() { return abierto; }, viejo: () => vale && !abierto && Date.now() - ultimo > 3 * 3600e3 };
})();
