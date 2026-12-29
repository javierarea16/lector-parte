/* LA CANTINA · página (GitHub Pages) — habla con el Apps Script por POST */
(function () {
'use strict';

const UNICA = window.WEB_UNICA || null;      // abierta desde la web única: misma sesión y otro servidor
const API = new URLSearchParams(location.search).get('api') || (UNICA ? UNICA.api : window.CANTINA_API) || '';
const K_TOKEN = UNICA ? 'web_token' : 'cantina_token', K_COPIA = UNICA ? 'web_cantina_copia' : 'cantina_copia';
const S = { fotos: cargarFotos(), token: localStorage.getItem(K_TOKEN) || '', d: null, pest: 'barra', sub: 'cobro', destino: 'cuenta', cat: 'Todo', ocupado: 0 };
const raiz = document.getElementById('raiz');
const MOTOR = '1.3'; // versión de Codigo.gs que espera esta página
const LOGO = '<img class="logo" src="logo.webp" alt="Cantinilla">';
function cargarFotos() { try { return JSON.parse(localStorage.getItem('cantina_fotos')) || { v: {}, f: {} }; } catch (e) { return { v: {}, f: {} }; } }
function guardarFotos() { try { localStorage.setItem('cantina_fotos', JSON.stringify(S.fotos)); } catch (e) {} }
/** Descarga las fotos solo si alguna ha cambiado desde la última vez. */
async function asegurarFotos() {
  if (!S.d) return;
  const faltan = S.d.productos.some(p => (p.fotoV || '') !== (S.fotos.v[p.id] || ''));
  if (!faltan) return;
  try {
    const r = await api('fotos', {}, true);
    S.fotos = { v: {}, f: r.fotos || {} };
    S.d.productos.forEach(p => { S.fotos.v[p.id] = p.fotoV || ''; if (!p.fotoV) delete S.fotos.f[p.id]; });
    guardarFotos(); pintar();
  } catch (e) {}
}
function icono(p) {
  const f = p && S.fotos.f[p.id];
  return f ? '<img src="' + f + '" alt="">' : h(p ? p.icono : '🛒');
}

/* ---------------- utilidades ---------------- */
const h = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = n => (Math.round((+n || 0) * 100) / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fecha(iso, conHora) {
  if (!iso) return '';
  const d = new Date(iso.slice(0, 10) + 'T12:00:00');
  let t = d.getDate() + ' ' + MESES[d.getMonth()];
  if (conHora && iso.length > 11) t += ' · ' + iso.slice(11, 16);
  return t;
}
function diaLargo(iso) { const d = new Date(iso + 'T12:00:00'); return DIAS[d.getDay()] + ' ' + d.getDate() + ' ' + MESES[d.getMonth()]; }
const iniciales = n => String(n || '?').split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase();
const $ = s => raiz.querySelector(s);
const esAdmin = () => S.d && S.d.yo.rol === 'admin';
const MOTIVOS = { 'Cumpleaños': '🎂', 'Curso': '🎓', 'Celebración': '🥂', 'Despedida': '👋', 'Otro': '✨' };

const ICON = {
  barra: '<svg viewBox="0 0 24 24"><path d="M6 3h12l-1.5 17a2 2 0 0 1-2 1.8h-5a2 2 0 0 1-2-1.8z"/><path d="M6.6 9h10.8"/></svg>',
  cuenta: '<svg viewBox="0 0 24 24"><path d="M5 3h14v18l-2.5-1.6L14 21l-2-1.6L10 21l-2.5-1.6L5 21z"/><path d="M9 8h6M9 12h6M9 16h3"/></svg>',
  listas: '<svg viewBox="0 0 24 24"><path d="M12 3c2 2 3 3.5 3 5a3 3 0 0 1-6 0c0-1.5 1-3 3-5z"/><path d="M4 21v-6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6"/><path d="M4 17c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5"/></svg>',
  invitar: '<svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18"/><path d="M12 8c-1.5-3-5-4-5-1.5S12 8 12 8zM12 8c1.5-3 5-4 5-1.5S12 8 12 8z"/></svg>',
  mas: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>',
  admin: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  salir: '<svg viewBox="0 0 24 24"><path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/></svg>',
  recarga: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>'
};

/* ---------------- comunicación ---------------- */
async function api(accion, datos, silencioso, antes) {
  if (!API) throw new Error('Falta configurar la dirección del servidor');
  const token = S.token;
  // lo que no sea una simple consulta va detrás de lo que aún se esté guardando
  if (S.pend.length && !(datos && datos.op) && !/^(hola|datos|fotos|entrar)$/.test(accion)) await terminar();
  S.ocupado++; barraCarga();
  let respondido = false;
  try {
    const r = await fetch(API, { method: 'POST', keepalive: !!(datos && datos.op), headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                                 body: JSON.stringify(Object.assign({ accion: accion, token: token, sec: 'cantina' }, datos || {})) });
    const j = await r.json();
    respondido = true;
    if (!j.ok) {
      if (j.error === 'SESION') { cerrarSesionLocal(); throw new Error('Tu sesión ha caducado; vuelve a entrar'); }
      if (UNICA && /desactivada$/.test(j.error)) { localStorage.removeItem(K_COPIA); location.replace(UNICA.inicio); }      // el administrador la ha quitado
      throw new Error(j.error);
    }
    if (antes) antes();
    if (j.datos && j.datos.estado) recibirEstado(j.datos.estado);
    return j.datos;
  } catch (e) {
    e.reintentar = !respondido || /ocupad[oa]/.test(e.message);
    if (!respondido) e.message = 'Failed to fetch';
    if (!silencioso) brindis(e.message === 'Failed to fetch' ? 'Sin conexión con la cantina' : e.message, null, true);
    throw e;
  } finally { S.ocupado--; barraCarga(); }
}
function barraCarga() {
  let b = document.querySelector('.cargando');
  if (S.ocupado && !b) { b = document.createElement('div'); b.className = 'cargando'; document.body.appendChild(b); }
  if (!S.ocupado && b) b.remove();
}
function guardarCopia() { try { localStorage.setItem(K_COPIA, S.base); } catch (e) {} }
function cerrarSesionLocal() { S.token = ''; S.d = null; S.base = ''; S.sello = 0; S.pend = []; localStorage.removeItem(K_TOKEN); localStorage.removeItem(K_COPIA); if (UNICA) localStorage.removeItem('web_copia'); pintar(); }

async function cargar(silencioso) {
  try { recibirEstado(await api('datos', {}, silencioso)); pintar(); asegurarFotos(); } catch (e) { if (!S.d) pintar(); }
}

/** Al terminar de guardar: se repinta solo donde no hay un formulario a medias. */
function repintar() {
  if (S.token && (['barra', 'cuenta', 'listas'].includes(S.pest) || (S.pest === 'admin' && S.sub === 'cobro'))) pintar();
}
/* ---------------- cambios al momento ----------------
   La pantalla cambia al tocar y el guardado va por detrás. S.base es lo último que ha dicho el
   servidor; S.d es eso mismo con los cambios que aún se están guardando puestos encima. */
S.base = ''; S.sello = 0; S.pend = [];
function recibirEstado(e) {
  if (!(e.sello && e.sello < S.sello)) {      // una respuesta atrasada no pisa a otra más nueva
    S.sello = e.sello || 0;
    S.base = JSON.stringify(e);
    guardarCopia();
  }
  montar();
}
function montar() {
  if (!S.base) return;
  S.d = JSON.parse(S.base);
  S.pend.forEach(p => { if (!p.oculto) p.aplicar(S.d); });
}
const terminar = () => Promise.allSettled(S.pend.map(p => p.promesa));
window.addEventListener('beforeunload', e => { if (S.pend.length) e.preventDefault(); });
const idTmp = () => 'tmp' + Math.random().toString(36).slice(2, 12);
const ahoraLocal = () => S.d.hoy + 'T' + new Date().toTimeString().slice(0, 8);
function alMomento(accion, datos, aplicar) {
  const p = { aplicar: aplicar, oculto: false };
  const quitar = () => { S.pend = S.pend.filter(x => x !== p); };
  // varios «coger» seguidos pueden ir a la vez; lo demás, en el orden en que se tocó
  const antes = accion === 'consumir' ? Promise.resolve() : terminar();
  S.pend.push(p); montar();
  const envio = Object.assign({ op: idTmp() + '-' + Date.now() }, datos);
  // Reintenta solo si el motor sabe reconocer un cambio repetido (los nuevos mandan «sello»).
  const enviar = quedan => api(accion, envio, true, quitar).catch(e => {
    if (!e.reintentar || !quedan || !S.d || !S.d.sello) throw e;
    return new Promise(r => setTimeout(r, 1500)).then(() => enviar(quedan - 1));
  });
  p.promesa = antes.then(() => enviar(2)).then(r => { repintar(); return r; }, e => {
    quitar();
    if (S.token) { montar(); repintar(); }
    brindis('No se ha guardado: ' + (e.message === 'Failed to fetch' ? 'sin conexión con la cantina' : e.message), null, true);
    throw e;
  });
  p.promesa.catch(() => {});
  return p;
}
const redondear = n => Math.round(n * 100) / 100;
function quitarApunte(d, id) {
  const m = d.cuenta.movimientos.find(x => x.id === id);
  if (!m) return;
  d.cuenta.movimientos = d.cuenta.movimientos.filter(x => x !== m);
  d.cuenta.saldo = redondear(d.cuenta.saldo - m.importe);
  d.cuenta.semana = redondear(d.cuenta.semana - m.importe);
  const n = +((/ ×(\d+)/.exec(m.texto) || [])[1] || 1);
  const p = d.productos.find(x => x.id === m.productoId); if (p) p.stock += n;
  const i = (d.pedidoHoy || []).findIndex(x => x.productoId === m.productoId && x.quien === d.yo.nombre && x.hora === m.fecha.slice(11, 16));
  if (i >= 0) d.pedidoHoy.splice(i, 1);
}
function deshacer(id) { alMomento('anularConsumo', { id: id }, d => quitarApunte(d, id)); pintar(); brindis('Deshecho'); }

/* ---------------- avisos flotantes ---------------- */
let tBrindis;
function brindis(texto, deshacer, error) {
  document.querySelectorAll('.brindis').forEach(x => x.remove());
  const b = document.createElement('div');
  b.className = 'brindis' + (error ? ' error' : '');
  b.innerHTML = '<span>' + h(texto) + '</span>' + (deshacer ? '<button>Deshacer</button>' : '');
  document.body.appendChild(b);
  if (deshacer) b.querySelector('button').onclick = () => { b.remove(); deshacer(); };
  clearTimeout(tBrindis);
  tBrindis = setTimeout(() => b.remove(), deshacer ? 6000 : 3200);
}

/* ---------------- ventanas ---------------- */
function ventana(html, alMontar) {
  const v = document.createElement('div');
  v.className = 'velo';
  v.innerHTML = '<div class="hoja"><div class="asa"></div>' + html + '</div>';
  v.addEventListener('click', e => { if (e.target === v) v.remove(); });
  document.body.appendChild(v);
  const cerrar = () => v.remove();
  v.querySelectorAll('[data-cerrar]').forEach(b => b.onclick = cerrar);
  if (alMontar) alMontar(v, cerrar);
  return v;
}
function confirmar(titulo, texto, boton, accion) {
  ventana('<h2>' + h(titulo) + '</h2><p class="sub">' + h(texto) + '</p><div class="acciones"><button class="btn fantasma" data-cerrar>Cancelar</button><button class="btn oro" data-ok>' + h(boton) + '</button></div>',
    (v, cerrar) => { v.querySelector('[data-ok]').onclick = async () => { cerrar(); await accion(); }; });
}
function valores(form) {
  const o = {};
  form.querySelectorAll('[name]').forEach(el => {
    if (el.type === 'checkbox') { if (el.dataset.multi) { (o[el.name] = o[el.name] || []); if (el.checked) o[el.name].push(el.value); } else o[el.name] = el.checked; }
    else o[el.name] = el.value;
  });
  return o;
}

/* ---------------- pintar ---------------- */
function pintar() {
  if (!API) return pintarSinConfig();
  if (!S.token) return pintarEntrada();
  if (!S.d) { raiz.innerHTML = '<div class="entrada"><div class="caja">' + LOGO + '<p class="lema">Abriendo la cantinilla…</p></div></div>'; return; }
  const d = S.d;
  const pend = d.invitaciones.recibidas.length;
  const pest = [['barra', 'Barra'], ['cuenta', 'Mi cuenta'], ['listas', 'Listas'], ['invitar', 'Invitar'], esAdmin() ? ['admin', 'Admin'] : ['mas', 'Más']];
  raiz.innerHTML =
    '<div id="app"><header class="cab"><div class="marca"><img src="logo-mini.webp" alt=""><h1>' + h(d.ajustes.nombre || 'Cantinilla') + '</h1></div>' +
    '<div class="der"><div class="saludo">' + (d.rango ? '<span class="galon" title="' + h(d.rango.nombre) + '">' + h(d.rango.corto) + '</span> ' : '') + 'Hola, <b>' + h(d.yo.nombre.split(' ')[0]) + '</b><br>' + h(diaLargo(d.hoy).replace(/^(\S{3})\S*/, '$1')) + '</div>' +
    (UNICA ? '<a class="iconbtn" href="' + h(UNICA.inicio) + '" title="Inicio"><svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg></a>' : '') +
    '<button class="iconbtn" data-recargar title="Actualizar">' + ICON.recarga + '</button>' +
    (esAdmin() ? '<button class="iconbtn" data-mas title="Más">' + ICON.mas + '</button>' : '') + '</div></header>' +
    '<main id="vista"></main></div>' +
    '<nav class="pestanas"><div class="in">' + pest.map(p => '<button data-pest="' + p[0] + '" class="' + (S.pest === p[0] ? 'activa' : '') + '">' + ICON[p[0]] + p[1] +
      (p[0] === 'barra' && pend ? '<span class="punto">' + pend + '</span>' : '') + '</button>').join('') + '</div></nav>';
  raiz.querySelectorAll('[data-pest]').forEach(b => b.onclick = () => { S.pest = b.dataset.pest; pintar(); scrollTo(0, 0); });
  $('[data-recargar]').onclick = () => cargar();
  const bm = $('[data-mas]'); if (bm) bm.onclick = () => { S.pest = 'mas'; pintar(); };
  const v = $('#vista');
  ({ barra: vBarra, cuenta: vCuenta, listas: vListas, invitar: vInvitar, mas: vMas, admin: vAdmin }[S.pest] || vBarra)(v, d);
}

function pintarSinConfig() {
  raiz.innerHTML = '<div class="entrada"><div class="caja">' + LOGO +
    '<p class="lema">Falta conectar la página con su hoja de Google.</p>' +
    '<p class="peq">El administrador tiene que pegar la dirección del Apps Script (acaba en <span class="num">/exec</span>) en <span class="num">config.js</span>.</p></div></div>';
}

/* ---------------- entrada ---------------- */
async function pintarEntrada() {
  if (UNICA) { location.replace(UNICA.inicio); return; }
  raiz.innerHTML = '<div class="entrada"><div class="caja">' + LOGO + '<p class="lema">Coge, apunta y el viernes, cuentas claras.</p><div id="form"></div></div></div>';
  let hola = { hayUsuarios: true };
  try { hola = await api('hola', {}, true); } catch (e) { $('#form').innerHTML = '<p class="aviso">No se puede conectar con la cantina. Revisa la conexión.</p>'; return; }
  const primero = !hola.hayUsuarios;
  $('#form').innerHTML = '<form class="tarjeta">' +
    (primero ? '<p class="aviso oro">Primera vez: crea la cuenta del administrador.</p><label class="campo"><span>Tu nombre</span><input class="e" name="nombre" autocomplete="name" required></label>' : '') +
    '<label class="campo"><span>Usuario</span><input class="e" name="usuario" autocomplete="username" autocapitalize="none" required></label>' +
    '<label class="campo"><span>Contraseña</span><input class="e" name="clave" type="password" autocomplete="' + (primero ? 'new-password' : 'current-password') + '" required></label>' +
    '<button class="btn oro ancho">' + (primero ? 'Crear y entrar' : 'Entrar') + '</button></form>';
  $('#form form').onsubmit = async e => {
    e.preventDefault();
    const b = e.target.querySelector('button'); b.disabled = true;
    try {
      const r = await api(primero ? 'primerAdmin' : 'entrar', valores(e.target));
      S.token = r.token; localStorage.setItem(K_TOKEN, r.token);
      await cargar();
    } catch (x) { b.disabled = false; }
  };
}

/* ---------------- BARRA ---------------- */
function vBarra(v, d) {
  const abiertas = d.listas.filter(l => l.estado === 'abierta');
  if (S.destino !== 'cuenta' && !abiertas.some(l => l.id === S.destino)) S.destino = 'cuenta';
  const cats = ['Todo'].concat([...new Set(d.productos.filter(p => p.activo).map(p => p.categoria))]);
  if (cats.indexOf(S.cat) < 0) S.cat = 'Todo';
  const prods = d.productos.filter(p => p.activo && (S.cat === 'Todo' || p.categoria === S.cat));
  const lDest = abiertas.find(l => l.id === S.destino);
  let html = '';
  d.avisos.forEach(a => html += '<div class="aviso">' + h(a) + '</div>');
  if (esAdmin() && String(d.version || '0') < MOTOR) html += '<div class="aviso">⚙ El motor de la hoja es la versión ' + h(d.version || '?') + ' y la página necesita la ' + MOTOR + '. Pega el Codigo.gs nuevo en Apps Script y publica una versión nueva (Implementar › Gestionar implementaciones).</div>';
  if (d.stockBajo && d.stockBajo.length) html += '<div class="aviso oro">⚠ Se acaba: ' + d.stockBajo.map(x => h(x.nombre) + ' (' + Math.max(0, x.stock) + ')').join(', ') + '. <a href="#" data-irCompra>Lista de la compra</a></div>';
  if (d.cumplesHoy.length) {
    const hayLista = abiertas.some(l => l.motivo === 'Cumpleaños' && d.cumplesHoy.some(n => l.nombre.indexOf(n.split(' ')[0]) >= 0));
    html += '<div class="aviso oro">🎂 Hoy cumple ' + h(d.cumplesHoy.join(' y ')) + '.' + (hayLista ? ' Ya hay lista abierta.' : ' <a href="#" data-cumple>Abrir lista de cumpleaños</a>') + '</div>';
  }
  d.invitaciones.recibidas.forEach(i => {
    html += '<div class="invita"><div class="foto" style="width:54px;height:54px;font-size:28px">' + (i.productoId ? icono(S.d.productos.find(p => p.id === i.productoId)) : '🎁') + '</div><div class="crece"><b>' + h(i.de) + '</b> te invita a ' +
      (i.producto ? h(i.producto) : 'algo de ' + eur(i.importe)) + (i.mensaje ? '<div class="peq">«' + h(i.mensaje) + '»</div>' : '') +
      '<div class="peq">Hasta ' + eur(i.importe) + ' · caduca ' + fecha(i.caduca) + '</div></div>' +
      '<button class="btn oro mini" data-canjear="' + i.id + '">Canjear</button></div>';
  });
  const ph = d.pedidoHoy || [];
  if (ph.length) {
    const res = {};
    ph.forEach(x => { res[x.productoId] = res[x.productoId] || { n: 0, producto: x.producto }; res[x.productoId].n += x.cantidad; });
    html += '<h3>Hoy en la cantinilla · ' + ph.reduce((s, x) => s + x.cantidad, 0) + ' pedidos</h3><div class="hoy-res">' +
      Object.keys(res).sort((a, b) => res[b].n - res[a].n).map(id => '<span class="it"><span class="foto">' + icono(d.productos.find(p => p.id === id) || { id, icono: '🛒' }) + '</span>' + h(res[id].producto) + ' <b>×' + res[id].n + '</b></span>').join('') + '</div>';
  }
  html += '<h2 class="titulo">¿Qué <em>coges</em>?</h2><p class="sub">Toca un producto para apuntarlo' + (lDest ? ' en la lista <b>' + h(lDest.nombre) + '</b>' : ' a tu cuenta') + '.</p>';
  if (abiertas.length) html += '<div class="destino"><div class="chips"><button class="chip ' + (S.destino === 'cuenta' ? 'si' : '') + '" data-dest="cuenta">A mi cuenta</button>' +
    abiertas.map(l => '<button class="chip ' + (S.destino === l.id ? 'si' : '') + '" data-dest="' + l.id + '">' + (MOTIVOS[l.motivo] || '✨') + ' ' + h(l.nombre) + '</button>').join('') + '</div></div>';
  if (cats.length > 2) html += '<div class="chips" style="margin-bottom:14px">' + cats.map(c => '<button class="chip ' + (S.cat === c ? 'si' : '') + '" data-cat="' + h(c) + '">' + h(c) + '</button>').join('') + '</div>';
  if (!prods.length) html += '<div class="vacio">Todavía no hay productos.' + (esAdmin() ? ' Añádelos en Admin › Productos.' : '') + '</div>';
  html += '<div class="productos">' + prods.map(p => {
    const poco = p.stock <= 2;
    return '<div class="prod ' + (p.stock <= 0 ? 'agotado' : '') + '" data-prod="' + p.id + '"><div class="stk ' + (poco ? 'poco' : '') + '">' + (p.stock <= 0 ? 'agotado' : 'quedan ' + p.stock) + '</div>' +
      '<div class="ico">' + icono(p) + '</div><div class="nom">' + h(p.nombre) + '</div><div class="pre">' + eur(p.precio) + '</div></div>';
  }).join('') + '</div>';
  html += '<h3>Lo pedido hoy</h3><div class="tarjeta">' + (ph.length ? ph.map(x => '<div class="hoy-lin"><span class="hora">' + h(x.hora) + '</span><span class="foto">' + icono(d.productos.find(p => p.id === x.productoId) || { id: x.productoId, icono: '🛒' }) + '</span><span class="crece">' + (x.rango ? '<span class="galon">' + h(x.rango) + '</span> ' : '') + '<b>' + h(x.quien) + '</b> · ' + h(x.producto) + (x.cantidad > 1 ? ' ×' + x.cantidad : '') +
    (x.lista ? ' <span class="etq oro">' + h(x.lista) + '</span>' : '') + (x.invita ? ' <span class="etq verde">invita ' + h(x.invita) + '</span>' : '') + '</span></div>').join('') : '<div class="vacio">Hoy todavía no ha pedido nadie.</div>') + '</div>';
  if (d.top.length) html += '<h3>Lo más pedido este mes</h3><div class="tarjeta barras">' + barras(d.top.map(t => [t.producto, t.unidades, t.unidades + ' ud.'])) + '</div>';
  v.innerHTML = html;
  v.querySelectorAll('[data-dest]').forEach(b => b.onclick = () => { S.destino = b.dataset.dest; pintar(); });
  v.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { S.cat = b.dataset.cat; pintar(); });
  v.querySelectorAll('[data-prod]').forEach(el => el.onclick = () => apuntar(el));
  v.querySelectorAll('[data-canjear]').forEach(b => b.onclick = () => canjear(d.invitaciones.recibidas.find(i => i.id === b.dataset.canjear)));
  const bic = v.querySelector('[data-irCompra]'); if (bic) bic.onclick = e => { e.preventDefault(); S.pest = 'admin'; S.sub = 'compras'; pintar(); scrollTo(0, 0); };
  const bc = v.querySelector('[data-cumple]'); if (bc) bc.onclick = e => { e.preventDefault(); formLista({ nombre: 'Cumple de ' + d.cumplesHoy.join(' y '), motivo: 'Cumpleaños' }); };
}

function apuntar(el) {
  const prod = S.d.productos.find(x => x.id === el.dataset.prod);
  const listaId = S.destino === 'cuenta' ? '' : S.destino, tmp = idTmp(), cuando = ahoraLocal();
  const op = alMomento('consumir', { productoId: prod.id, cantidad: 1, listaId: listaId }, d => {
    const p = d.productos.find(x => x.id === prod.id), l = listaId && d.listas.find(x => x.id === listaId);
    const importe = listaId ? 0 : prod.precio;
    if (p) p.stock--;
    if (l) l.total = redondear(l.total + prod.precio);
    d.cuenta.saldo = redondear(d.cuenta.saldo + importe);
    d.cuenta.semana = redondear(d.cuenta.semana + importe);
    d.cuenta.movimientos.unshift({ id: tmp, fecha: cuando, tipo: l ? 'lista' : 'consumo', texto: prod.nombre + (l ? ' · lista ' + l.nombre : ''), importe: importe, productoId: prod.id });
    (d.pedidoHoy = d.pedidoHoy || []).unshift({ hora: cuando.slice(11, 16), quien: d.yo.nombre, productoId: prod.id, producto: prod.nombre, cantidad: 1, lista: l ? l.nombre : '', invita: '', rango: d.rango ? d.rango.corto : '' });
  });
  pintar();
  const nuevo = raiz.querySelector('[data-prod="' + prod.id + '"]'); if (nuevo) nuevo.classList.add('pulso');
  brindis(prod.nombre + (listaId ? ' · a la lista' : ' · ' + eur(prod.precio)), () => {
    op.oculto = true; montar(); pintar(); brindis('Deshecho');       // desaparece ya; se anula en cuanto esté guardado
    op.promesa.then(r => { alMomento('anularConsumo', { id: r.resultado.id }, d => quitarApunte(d, r.resultado.id)); repintar(); }, () => {});
  });
}

function canjear(i) {
  const ops = S.d.productos.filter(p => p.activo && p.stock > 0);
  ventana('<h2>Canjear invitación</h2><p class="sub">' + h(i.de) + ' te invita hasta ' + eur(i.importe) + '. Si eliges algo más caro, pagas tú la diferencia.</p>' +
    '<div class="productos">' + ops.map(p => '<div class="prod" data-p="' + p.id + '" style="' + (p.id === i.productoId ? 'border-color:var(--laton)' : '') + '"><div class="ico">' + h(p.icono) + '</div><div class="nom">' + h(p.nombre) + '</div><div class="pre">' + eur(p.precio) + '</div>' +
      (p.precio > i.importe ? '<div class="peq debe">+' + eur(p.precio - i.importe) + '</div>' : '') + '</div>').join('') + '</div>' +
    '<div class="acciones"><button class="btn fantasma" data-cerrar>Ahora no</button></div>',
    (v, cerrar) => v.querySelectorAll('[data-p]').forEach(el => el.onclick = async () => {
      cerrar();
      try { const r = await api('canjear', { id: i.id, productoId: el.dataset.p }); pintar(); brindis('¡Invitado! ' + r.resultado.texto + (r.resultado.diferencia > 0 ? ' · pagas ' + eur(r.resultado.diferencia) : '')); } catch (e) {}
    }));
}

function barras(filas, clase) {
  const max = Math.max(1, ...filas.map(f => f[1]));
  return filas.map(f => '<div class="b"><span>' + h(f[0]) + '</span><div class="bar ' + (clase || '') + '"><i style="width:' + (100 * f[1] / max).toFixed(1) + '%"></i></div><span class="num d" style="text-align:right">' + h(f[2]) + '</span></div>').join('');
}

/* ---------------- MI CUENTA ---------------- */
function vCuenta(v, d) {
  const c = d.cuenta;
  const IC = { consumo: '🧾', lista: '🎉', invito: '🎁', invitado: '🎁', cargo: '📋', pago: '💶' };
  let html = '<h2 class="titulo">Mi <em>cuenta</em></h2><p class="sub">Se cobra el ' + h(diaLargo(d.proximoCobro)) + (d.ultimoCierre ? ' · último cierre el ' + fecha(d.ultimoCierre) : '') + '.</p>';
  html += '<div class="ticket"><div class="tcab">' + h(d.ajustes.nombre) + '</div><div class="tsub">' + h(d.yo.nombre) + '</div>' +
    '<div class="corte"></div>' +
    '<div class="lin"><span>Esta semana</span><span>' + eur(c.semana) + '</span></div>' +
    (c.enListas ? '<div class="lin"><span>Listas que pagas (abiertas)</span><span>' + eur(c.enListas) + '</span></div>' : '') +
    '<div class="lin"><span>Últimos 30 días</span><span>' + eur(c.gasto30) + '</span></div>' +
    (c.favorito ? '<div class="lin"><span>Tu favorito</span><span>' + h(c.favorito) + '</span></div>' : '') +
    '<div class="grande"><span>' + (c.saldo < 0 ? 'A TU FAVOR' : 'PENDIENTE') + '</span><b>' + eur(Math.abs(c.saldo)) + '</b></div>' +
    '<div class="pie">' + (c.saldo > 0 ? 'Pago en efectivo al administrador' : c.saldo < 0 ? 'Tienes bote: se irá descontando' : '¡Al día! Gracias') + '</div></div>';
  const rg = d.rango;
  if (rg) {
    const base = rg.n, total = rg.faltan ? base + rg.faltan : base || 1;
    html += '<h3>Tu rango este mes</h3><div class="tarjeta fila rango-card"><div class="insignia">' + h(rg.corto) + '</div><div class="crece"><div class="rnom">' + h(rg.nombre) + '</div>' +
      '<div class="peq">' + rg.n + ' pedidos este mes' + (rg.siguiente ? ' · te faltan ' + rg.faltan + ' para ' + h(rg.siguiente) : ' · rango máximo') + '</div>' +
      '<div class="progreso"><i style="width:' + Math.min(100, 100 * base / total).toFixed(0) + '%"></i></div><div class="peq tenue" style="margin-top:4px">El rango se reinicia cada mes.</div></div></div>';
  }
  const rm = d.resumenMes;
  if (rm) {
    const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][+rm.mes.slice(5, 7) - 1];
    const dif = rm.gastoAnt ? Math.round(100 * (rm.gasto - rm.gastoAnt) / rm.gastoAnt) : null;
    html += '<h3>Resumen de ' + MES + '</h3><div class="rejilla r2">' +
      '<div class="tarjeta kpi"><div class="k">Gastado</div><div class="v">' + eur(rm.gasto) + '</div><div class="n">' + (dif === null ? 'sin datos del mes anterior' : (dif > 0 ? '▲ ' + dif + ' %' : dif < 0 ? '▼ ' + (-dif) + ' %' : '= igual') + ' que el mes pasado (' + eur(rm.gastoAnt) + ')') + '</div></div>' +
      '<div class="tarjeta kpi"><div class="k">Pedidos</div><div class="v">' + rm.unidades + '</div><div class="n">en ' + rm.dias + ' días · mes pasado ' + rm.unidadesAnt + '</div></div>' +
      '<div class="tarjeta kpi"><div class="k">Favorito</div><div class="v" style="font-size:19px">' + h(rm.favorito || '—') + '</div></div>' +
      '<div class="tarjeta kpi"><div class="k">Tu día fuerte</div><div class="v" style="font-size:19px">' + h(rm.dia || '—') + '</div></div></div>';
  }
  if (d.logros) {
    const ok = d.logros.filter(l => l.ok).length;
    html += '<h3>Logros · ' + ok + ' de ' + d.logros.length + '</h3><div class="logros">' + d.logros.map(l => '<div class="logro ' + (l.ok ? 'si' : '') + '"><div class="li">' + l.icono + '</div><div class="ln">' + h(l.nombre) + '</div><div class="lt">' + h(l.texto) + '</div></div>').join('') + '</div>';
  }
  html += '<h3>Movimientos</h3><div class="tarjeta">';
  if (!c.movimientos.length) html += '<div class="vacio">Aún no has apuntado nada.</div>';
  html += c.movimientos.map(m => '<div class="mov"><div class="mi">' + (IC[m.tipo] || '·') + '</div><div class="mt"><div>' + h(m.texto) + '</div><div class="peq">' + fecha(m.fecha, true) + '</div></div>' +
    (m.puedeDeshacer ? '<button class="btn mini fantasma" data-deshacer="' + m.id + '">Deshacer</button>' : '') +
    '<div class="mm ' + (m.importe < 0 ? 'favor' : '') + '">' + (m.importe ? (m.importe < 0 ? '−' : '') + eur(Math.abs(m.importe)) : '<span class="tenue">—</span>') + '</div></div>').join('');
  html += '</div>';
  v.innerHTML = html;
  v.querySelectorAll('[data-deshacer]').forEach(b => b.onclick = () => deshacer(b.dataset.deshacer));
}

/* ---------------- LISTAS ---------------- */
function vListas(v, d) {
  const ab = d.listas.filter(l => l.estado === 'abierta'), ce = d.listas.filter(l => l.estado !== 'abierta');
  let html = '<div class="fila"><div class="crece"><h2 class="titulo">Listas y <em>celebraciones</em></h2></div><button class="btn oro" data-nueva>Nueva lista</button></div>' +
    '<p class="sub">Cumpleaños, cursos o lo que toque. Te sumas, coges y decides si lo pagas tú o va a la lista.</p>';
  if (!ab.length) html += '<div class="vacio">No hay ninguna lista abierta.</div>';
  html += ab.map(l => tarjetaLista(l, d)).join('');
  if (ce.length) html += '<h3>Cerradas últimamente</h3>' + ce.map(l => tarjetaLista(l, d)).join('');
  v.innerHTML = html;
  v.querySelector('[data-nueva]').onclick = () => formLista({});
  v.querySelectorAll('[data-l]').forEach(b => b.onclick = async () => {
    const id = b.dataset.id, a = b.dataset.l;
    if (a === 'apuntar') { S.destino = id; S.pest = 'barra'; pintar(); return; }
    if (a === 'ver') { verLista(d.listas.find(l => l.id === id)); return; }
    if (a === 'cerrar') {
      const l = d.listas.find(x => x.id === id);
      confirmar('Cerrar «' + l.nombre + '»', 'El total (' + eur(l.total) + ') se cargará a ' + l.pagadores.map(p => p.nombre).join(' y ') + '. Ya no se podrá apuntar más.', 'Cerrar lista',
        async () => { try { await api('cerrarLista', { id }); pintar(); brindis('Lista cerrada'); } catch (e) {} });
      return;
    }
    alMomento(a === 'unirse' ? 'unirseLista' : 'salirLista', { id }, x => {
      const l = x.listas.find(y => y.id === id); if (!l) return;
      l.miembros = l.miembros.filter(m => m.id !== x.yo.id);
      if (a === 'unirse') l.miembros.push({ id: x.yo.id, nombre: x.yo.nombre, unidades: 0, total: 0 });
    });
    pintar();
  });
}
function tarjetaLista(l, d) {
  const soy = l.miembros.some(m => m.id === d.yo.id), pago = l.pagadores.some(p => p.id === d.yo.id);
  const gestiono = esAdmin() || pago || l.creadorId === d.yo.id;
  const abierta = l.estado === 'abierta';
  return '<div class="tarjeta lista"><div class="cab2"><div class="emb">' + (MOTIVOS[l.motivo] || '✨') + '</div><div class="crece"><div class="nombre">' + h(l.nombre) + '</div>' +
    '<div class="peq">' + h(l.motivo || 'Lista') + ' · ' + fecha(l.fecha) + ' · paga ' + h(l.pagadores.map(p => p.nombre).join(' y ')) + '</div>' +
    '<div style="margin-top:6px">' + (abierta ? '<span class="etq verde">abierta</span>' : '<span class="etq">cerrada</span>') + (pago ? ' <span class="etq oro">la pagas tú</span>' : '') +
    (l.topePersona ? ' <span class="etq">máx. ' + l.topePersona + ' por persona</span>' : '') + (l.topeTotal ? ' <span class="etq">tope ' + eur(l.topeTotal) + '</span>' : '') + '</div></div>' +
    '<div class="total"><b>' + eur(l.total) + '</b><div class="peq">' + l.consumos.length + ' apuntes</div></div></div>' +
    '<div class="sep"></div><div class="fila"><div class="caras crece">' + l.miembros.slice(0, 9).map(m => '<span class="cara" title="' + h(m.nombre) + '">' + h(iniciales(m.nombre)) + '</span>').join('') +
    (l.miembros.length ? '<span class="peq" style="margin-left:8px">' + l.miembros.length + ' apuntados</span>' : '<span class="peq">Nadie apuntado aún</span>') + '</div>' +
    '<button class="btn mini fantasma" data-l="ver" data-id="' + l.id + '">Ver</button>' +
    (abierta ? (soy ? '<button class="btn mini" data-l="apuntar" data-id="' + l.id + '">Coger algo</button>' : '<button class="btn mini oro" data-l="unirse" data-id="' + l.id + '">Me sumo</button>') +
      (gestiono ? '<button class="btn mini peligro" data-l="cerrar" data-id="' + l.id + '">Cerrar</button>' : '') : '') + '</div></div>';
}
function verLista(l) {
  ventana('<h2>' + h(l.nombre) + '</h2><p class="sub">' + eur(l.total) + ' · paga ' + h(l.pagadores.map(p => p.nombre).join(' y ')) + '</p>' +
    (l.miembros.length ? '<table class="t"><tr><th>Persona</th><th class="d">Uds.</th><th class="d">Total</th></tr>' + l.miembros.map(m => '<tr><td>' + h(m.nombre) + '</td><td class="d num">' + m.unidades + '</td><td class="d num">' + eur(m.total) + '</td></tr>').join('') + '</table>' : '<div class="vacio">Nadie ha cogido nada aún.</div>') +
    (l.consumos.length ? '<h3>Apuntes</h3>' + l.consumos.slice().reverse().map(c => '<div class="mov"><div class="mt"><div>' + h(c.quien) + ' · ' + h(c.producto) + (c.cantidad > 1 ? ' ×' + c.cantidad : '') + '</div><div class="peq">' + fecha(c.fecha, true) + '</div></div><div class="mm">' + eur(c.total) + '</div></div>').join('') : '') +
    '<div class="acciones"><button class="btn" data-cerrar>Cerrar</button></div>');
}
function formLista(pre) {
  const d = S.d;
  const pag = pre.pagadores || (esAdmin() ? [] : [d.yo.id]);
  ventana('<h2>Nueva lista</h2><p class="sub">Quien paga recibe el total al cerrarla. Si pagan varios, se reparte a partes iguales.</p><form>' +
    '<label class="campo"><span>Nombre</span><input class="e" name="nombre" value="' + h(pre.nombre || '') + '" placeholder="Cumple de Ana" required></label>' +
    '<div class="rejilla r2"><label class="campo"><span>Motivo</span><select class="e" name="motivo">' + Object.keys(MOTIVOS).map(m => '<option ' + (pre.motivo === m ? 'selected' : '') + '>' + m + '</option>').join('') + '</select></label>' +
    '<label class="campo"><span>Día</span><input class="e" type="date" name="fecha" value="' + h(d.hoy) + '"></label></div>' +
    '<label class="campo"><span>Quién paga</span></label><div class="chips envuelve" style="margin:-6px 0 14px">' +
    d.usuarios.map(u => '<label class="chip ' + (pag.indexOf(u.id) >= 0 ? 'si' : '') + '"><input type="checkbox" class="oculto" name="pagadores" data-multi="1" value="' + u.id + '" ' + (pag.indexOf(u.id) >= 0 ? 'checked' : '') + '>' + h(u.nombre) + '</label>').join('') + '</div>' +
    '<div class="rejilla r2"><label class="campo"><span>Máx. por persona (uds.)</span><input class="e" type="number" min="0" name="topePersona" placeholder="sin tope"></label>' +
    '<label class="campo"><span>Tope total (€)</span><input class="e" type="number" min="0" step="0.5" name="topeTotal" placeholder="sin tope"></label></div>' +
    '<div class="acciones"><button type="button" class="btn fantasma" data-cerrar>Cancelar</button><button class="btn oro">Crear lista</button></div></form>',
    (v, cerrar) => {
      chipsMarcables(v);
      v.querySelector('form').onsubmit = async e => {
        e.preventDefault();
        const o = valores(e.target);
        if (!o.pagadores.length) { brindis('Elige quién paga', null, true); return; }
        try { await api('crearLista', o); cerrar(); S.pest = 'listas'; pintar(); brindis('Lista creada'); } catch (x) {}
      };
    });
}
function chipsMarcables(v) {
  v.querySelectorAll('label.chip input').forEach(i => i.onchange = () => i.parentNode.classList.toggle('si', i.checked));
}

/* ---------------- INVITAR ---------------- */
function vInvitar(v, d) {
  const otros = d.usuarios.filter(u => u.id !== d.yo.id);
  const prods = d.productos.filter(p => p.activo);
  let html = '<h2 class="titulo">Invita a <em>alguien</em></h2><p class="sub">Le llega en su pantalla. Cuando lo coja, se te apunta a ti. Si coge otra cosa del mismo precio o menos, también vale.</p>' +
    '<form class="tarjeta"><label class="campo"><span>¿A quién?</span></label><div class="fila" style="margin:-6px 0 8px"><button type="button" class="btn mini fantasma" data-todos>Invitar a todos</button><span class="peq" data-cuantos></span></div>' +
    '<div class="chips envuelve" style="margin-bottom:16px">' + otros.map(u => '<label class="chip"><input type="checkbox" class="oculto" name="paraIds" data-multi="1" value="' + u.id + '">' + h(u.nombre) + '</label>').join('') + '</div>' +
    '<label class="campo"><span>¿A qué?</span><select class="e" name="productoId"><option value="">Un importe libre…</option>' + prods.map(p => '<option value="' + p.id + '">' + h(p.icono + ' ' + p.nombre + ' · ' + eur(p.precio)) + '</option>').join('') + '</select></label>' +
    '<label class="campo" data-imp style="display:none"><span>Importe (€)</span><input class="e" type="number" step="0.1" min="0" name="importe"></label>' +
    '<label class="campo"><span>Mensaje (opcional)</span><input class="e" name="mensaje" maxlength="80" placeholder="¡Por el curso!"></label>' +
    '<button class="btn oro ancho">Enviar invitación</button></form>';
  const env = d.invitaciones.enviadas;
  if (env.length) {
    html += '<h3>Tus invitaciones</h3><div class="tarjeta">' + env.map(i => '<div class="mov"><div class="mi">' + h(i.icono || '🎁') + '</div><div class="mt"><div>' + h(i.para) + ' · ' + (i.producto ? h(i.producto) : eur(i.importe)) + '</div><div class="peq">' +
      ({ pendiente: 'pendiente · caduca ' + fecha(i.caduca), canjeada: 'canjeada el ' + fecha(i.canjeada), anulada: 'anulada', caducada: 'caducada' }[i.estado] || i.estado) + '</div></div>' +
      (i.estado === 'pendiente' ? '<button class="btn mini peligro" data-anular="' + i.id + '">Anular</button>' : '') + '<div class="mm">' + eur(i.importe) + '</div></div>').join('') + '</div>';
  }
  v.innerHTML = html;
  chipsMarcables(v);
  const f = v.querySelector('form');
  const cuenta = () => { const n = f.querySelectorAll('input[name=paraIds]:checked').length; v.querySelector('[data-cuantos]').textContent = n ? n + ' seleccionado' + (n > 1 ? 's' : '') : ''; };
  f.querySelectorAll('input[name=paraIds]').forEach(i => i.addEventListener('change', cuenta));
  v.querySelector('[data-todos]').onclick = () => { const all = [...f.querySelectorAll('input[name=paraIds]')]; const on = !all.every(i => i.checked); all.forEach(i => { i.checked = on; i.parentNode.classList.toggle('si', on); }); cuenta(); };
  f.productoId.onchange = () => { v.querySelector('[data-imp]').style.display = f.productoId.value ? 'none' : ''; };
  f.productoId.onchange();
  f.onsubmit = async e => {
    e.preventDefault();
    const o = valores(f);
    if (!o.paraIds.length) { brindis('Elige a quién invitas', null, true); return; }
    try { const r = await api('invitar', o); pintar(); brindis(r.resultado.n > 1 ? 'Invitaciones enviadas a ' + r.resultado.n : 'Invitación enviada'); } catch (x) {}
  };
  v.querySelectorAll('[data-anular]').forEach(b => b.onclick = () => {
    alMomento('anularInvitacion', { id: b.dataset.anular }, x => x.invitaciones.enviadas.forEach(i => { if (i.id === b.dataset.anular) i.estado = 'anulada'; }));
    pintar();
  });
}

/* ---------------- MÁS ---------------- */
function vMas(v, d) {
  let html = '<h2 class="titulo">Y <em>además</em></h2><p class="sub">Pide productos nuevos, vota los de los demás y ajusta tu perfil.</p>';
  html += '<h3>Peticiones</h3><form class="tarjeta fila" data-pet><input class="e crece" name="texto" maxlength="80" placeholder="Traed Aquarius de limón…" required><button class="btn oro">Pedir</button></form>';
  html += '<div class="tarjeta" style="margin-top:12px">' + (d.peticiones.length ? d.peticiones.map(p => '<div class="mov"><button class="btn mini ' + (p.yoVoto ? 'oro' : '') + '" data-votar="' + p.id + '">▲ ' + p.votos + '</button><div class="mt"><div>' + h(p.texto) + '</div><div class="peq">' + h(p.autor) + ' · ' + fecha(p.fecha) +
    (p.estado !== 'pendiente' ? ' · <span class="' + (p.estado === 'aceptada' ? 'favor' : 'debe') + '">' + p.estado + '</span>' : '') + '</div></div>' +
    (esAdmin() ? '<select class="e" style="width:auto;padding:6px 30px 6px 10px" data-est="' + p.id + '">' + ['pendiente', 'aceptada', 'descartada'].map(e => '<option ' + (e === p.estado ? 'selected' : '') + '>' + e + '</option>').join('') + '</select>' : '') + '</div>').join('') : '<div class="vacio">Nadie ha pedido nada todavía.</div>') + '</div>';
  html += '<h3>Mi perfil</h3><div class="tarjeta"><div class="fila"><div class="crece"><b>' + h(d.yo.nombre) + '</b><div class="peq">usuario: ' + h(d.yo.usuario) + (esAdmin() ? ' · administrador' : '') + '</div></div></div><div class="sep"></div>' +
    '<form data-cumple class="fila"><label class="crece peq">Mi cumpleaños<input class="e" type="date" name="cumple" value="' + (d.yo.cumple ? '2000-' + d.yo.cumple : '') + '" style="margin-top:5px"></label><button class="btn">Guardar</button></form><div class="sep"></div>' +
    (UNICA ? '<p class="peq"><a href="' + h(UNICA.inicio) + '">Cambiar o ver la contraseña: en el inicio › Mi cuenta</a></p></div>' : '<form data-clave><div class="rejilla r2"><label class="campo"><span>Contraseña actual</span><input class="e" type="password" name="actual" autocomplete="current-password" required></label>' +
    '<label class="campo"><span>Nueva</span><input class="e" type="password" name="nueva" autocomplete="new-password" minlength="4" required></label></div><button class="btn">Cambiar contraseña</button></form></div>');
  html += '<h3>Para la nevera</h3><div class="tarjeta fila"><div class="crece">Imprime un QR que abre la cantina directamente para apuntar desde el móvil.</div><button class="btn" data-qrnevera>Ver QR</button></div>';
  html += '<div style="margin:26px 0;text-align:center"><button class="btn peligro" data-salir>Cerrar sesión</button><div class="peq tenue" style="margin-top:12px">Cantinilla · v' + h(d.version) + '</div></div>';
  v.innerHTML = html;
  v.querySelector('[data-pet]').onsubmit = async e => { e.preventDefault(); try { await api('crearPeticion', valores(e.target)); pintar(); brindis('Petición enviada'); } catch (x) {} };
  v.querySelectorAll('[data-votar]').forEach(b => b.onclick = () => {
    alMomento('votar', { id: b.dataset.votar }, x => x.peticiones.forEach(p => { if (p.id === b.dataset.votar) { p.votos += p.yoVoto ? -1 : 1; p.yoVoto = !p.yoVoto; } }));
    pintar();
  });
  v.querySelectorAll('[data-est]').forEach(s => s.onchange = async () => { try { await api('estadoPeticion', { id: s.dataset.est, estado: s.value }); pintar(); } catch (e) {} });
  v.querySelector('[data-cumple]').onsubmit = async e => { e.preventDefault(); const c = e.target.cumple.value; try { await api('ponerCumple', { cumple: c ? c.slice(5) : '' }); brindis('Guardado'); } catch (x) {} };
  if (!UNICA) v.querySelector('[data-clave]').onsubmit = async e => { e.preventDefault(); try { await api('cambiarClave', valores(e.target)); e.target.reset(); pintar(); brindis('Contraseña cambiada'); } catch (x) {} };
  v.querySelector('[data-salir]').onclick = async () => { try { await api('salir', {}, true); } catch (e) {} cerrarSesionLocal(); };
  v.querySelector('[data-qrnevera]').onclick = () => {
    const url = location.href.split('#')[0].split('?')[0];
    ventana('<div style="text-align:center"><h2>' + h(d.ajustes.nombre) + '</h2><p class="sub">Escanea para apuntar lo que coges</p><div class="qr">' + qrSvg(url) + '</div><p class="peq num" style="word-break:break-all">' + h(url) + '</p>' +
      '<div class="acciones" style="justify-content:center"><button class="btn" data-cerrar>Cerrar</button><button class="btn oro" data-imp>Imprimir</button></div></div>',
      v2 => v2.querySelector('[data-imp]').onclick = () => imprimirQR(url, d.ajustes.nombre));
  };
}
function imprimirQR(url, nombre) {
  const w = window.open('', '_blank');
  w.document.write('<html><head><title>QR cantina</title></head><body style="font-family:Georgia,serif;text-align:center;padding:40px"><h1 style="font-weight:400;font-size:42px;margin:0">' + h(nombre) + '</h1><p style="font-size:20px">Coge, escanea y apunta</p><div style="width:360px;margin:20px auto">' + qrSvg(url) + '</div><p style="font-size:13px;color:#555">' + h(url) + '</p><script>setTimeout(()=>print(),300)<\/script></body></html>');
  w.document.close();
}
function qrSvg(texto) {
  if (!window.qrcode) return '<p>QR no disponible</p>';
  qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
  const q = qrcode(0, 'M'); q.addData(texto); q.make();
  return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

/* ---------------- ADMIN ---------------- */
const SUBS = [['cobro', 'Cobro'], ['productos', 'Productos'], ['compras', 'Compras'], ['caja', 'Caja'], ['stats', 'Estadísticas'], ['usuarios', 'Usuarios'], ['exportar', 'Exportar'], ['ajustes', 'Ajustes']].filter(s => !UNICA || s[0] !== 'usuarios');      // en la web única los usuarios se llevan desde el inicio
function vAdmin(v, d) {
  v.innerHTML = '<h2 class="titulo">Panel del <em>administrador</em></h2><p class="sub">Cuentas, productos, caja y todo lo demás.</p><div class="sub-pest chips">' +
    SUBS.map(s => '<button class="chip ' + (S.sub === s[0] ? 'si' : '') + '" data-sub="' + s[0] + '">' + s[1] + '</button>').join('') + '</div><div id="subv"></div>';
  v.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { S.sub = b.dataset.sub; pintar(); });
  const sv = v.querySelector('#subv');
  ({ cobro: aCobro, productos: aProductos, compras: aCompras, caja: aCaja, stats: aStats, usuarios: aUsuarios, exportar: aExportar, ajustes: aAjustes }[S.sub])(sv, d, d.admin);
}

function aCobro(v, d, A) {
  const deben = A.cuentas.filter(c => c.saldo > 0), total = deben.reduce((s, c) => s + c.saldo, 0);
  const esDia = new Date(d.hoy + 'T12:00:00').getDay() === +d.ajustes.diaCobro;
  let html = '<div class="tarjeta fila" style="' + (esDia ? 'border-color:var(--laton)' : '') + '"><div class="crece"><div style="font:500 19px var(--serif)">' + (esDia ? 'Hoy toca cobrar' : 'Próximo cobro: ' + h(diaLargo(d.proximoCobro))) + '</div>' +
    '<div class="peq">' + deben.length + ' personas deben ' + eur(total) + '. Cerrar la semana guarda la foto de las cuentas y cierra las listas cuyo día ya pasó. Puedes adelantarlo cuando quieras.</div></div><button class="btn oro" data-cerrar-semana>Cerrar semana</button></div>';
  html += '<h3>Cuentas</h3><div class="tarjeta" style="padding:6px 12px"><table class="t"><tr><th>Persona</th><th class="d">Semana</th><th class="d">Saldo</th><th></th></tr>' +
    A.cuentas.filter(c => c.activo || c.saldo).map(c => '<tr><td>' + h(c.nombre) + (c.semanasDebe >= +d.ajustes.semanasAviso ? ' <span class="etq" style="color:var(--rojo)">' + c.semanasDebe + ' sem.</span>' : '') + '</td><td class="d num">' + eur(c.semana) + '</td>' +
      '<td class="d num ' + (c.saldo > 0 ? 'debe' : c.saldo < 0 ? 'favor' : 'tenue') + '">' + (c.saldo < 0 ? '−' : '') + eur(Math.abs(c.saldo)) + '</td>' +
      '<td class="d"><button class="btn mini ' + (c.saldo > 0 ? 'oro' : '') + '" data-cobrar="' + c.id + '">' + (c.saldo > 0 ? 'Cobrar' : 'Bote') + '</button> <button class="btn mini fantasma" data-cargo="' + c.id + '" title="Cargo o ajuste">±</button></td></tr>').join('') + '</table></div>';
  if (A.pagos.length) html += '<h3>Últimos pagos</h3><div class="tarjeta">' + A.pagos.slice(0, 15).map(p => '<div class="mov"><div class="mi">💶</div><div class="mt"><div>' + h(p.nombre) + ' · ' + h(p.metodo) + (p.nota ? ' · ' + h(p.nota) : '') + '</div><div class="peq">' + fecha(p.fecha, true) + '</div></div><button class="btn mini peligro" data-anpago="' + p.id + '">Anular</button><div class="mm favor">' + eur(p.importe) + '</div></div>').join('') + '</div>';
  if (A.cierres.length) html += '<h3>Cierres anteriores</h3><div class="tarjeta">' + A.cierres.map(c => '<div class="mov"><div class="mi">🔒</div><div class="mt"><div>Semana cerrada el ' + fecha(c.fecha, true) + '</div><div class="peq">por ' + h(c.por) + '</div></div><button class="btn mini fantasma" data-qrcierre="' + c.id + '">QR</button><div class="mm">' + eur(c.total) + '</div></div>').join('') + '</div>';
  v.innerHTML = html;
  v.querySelector('[data-cerrar-semana]').onclick = () => confirmar('Cerrar la semana', 'Se guardan las cuentas tal y como están ahora (' + eur(total) + ' pendientes) y se cierran las listas de hoy o anteriores. Lo que no se pague pasa a la semana siguiente.', 'Cerrar semana',
    async () => { try { await api('cerrarSemana', {}); pintar(); brindis('Semana cerrada'); } catch (e) {} });
  v.querySelectorAll('[data-cobrar]').forEach(b => b.onclick = () => cobrar(A.cuentas.find(c => c.id === b.dataset.cobrar)));
  v.querySelectorAll('[data-cargo]').forEach(b => b.onclick = () => cargo(A.cuentas.find(c => c.id === b.dataset.cargo)));
  v.querySelectorAll('[data-anpago]').forEach(b => b.onclick = () => confirmar('Anular pago', 'El pago dejará de contar y la deuda volverá.', 'Anular', async () => { try { await api('anularPago', { id: b.dataset.anpago }); pintar(); } catch (e) {} }));
  v.querySelectorAll('[data-qrcierre]').forEach(b => b.onclick = () => qrCierre(A.cierres.find(c => c.id === b.dataset.qrcierre), d));
}
function cobrar(c) {
  ventana('<h2>' + h(c.nombre) + '</h2><p class="sub">' + (c.saldo > 0 ? 'Debe ' + eur(c.saldo) + '.' : 'Está al día. Puedes dejarle dinero de bote y se le irá descontando.') + '</p><form>' +
    '<label class="campo"><span>Importe (€)</span><input class="e" type="number" step="0.01" min="0" name="importe" value="' + (c.saldo > 0 ? c.saldo.toFixed(2) : '') + '" required></label>' +
    '<div class="chips" style="margin-bottom:14px">' + ['efectivo', 'bizum', 'bote'].map((m, i) => '<label class="chip ' + (i === (c.saldo > 0 ? 0 : 2) ? 'si' : '') + '"><input type="radio" class="oculto" name="metodo" value="' + m + '" ' + (i === (c.saldo > 0 ? 0 : 2) ? 'checked' : '') + '>' + m + '</label>').join('') + '</div>' +
    '<label class="campo"><span>Nota (opcional)</span><input class="e" name="nota"></label>' +
    '<div class="acciones"><button type="button" class="btn fantasma" data-cerrar>Cancelar</button><button class="btn oro">Registrar pago</button></div></form>',
    (v, cerrar) => {
      v.querySelectorAll('input[type=radio]').forEach(r => r.onchange = () => v.querySelectorAll('label.chip').forEach(l => l.classList.toggle('si', l.querySelector('input').checked)));
      v.querySelector('form').onsubmit = async e => {
        e.preventDefault();
        const o = { usuarioId: c.id, importe: e.target.importe.value, nota: e.target.nota.value, metodo: (e.target.querySelector('input[name=metodo]:checked') || {}).value };
        const imp = redondear(+o.importe);
        if (!(imp > 0)) { brindis('Importe no válido', null, true); return; }
        const cuando = ahoraLocal(), tmp = idTmp();
        alMomento('registrarPago', o, d => {
          const x = d.admin.cuentas.find(y => y.id === c.id); if (x) x.saldo = redondear(x.saldo - imp);
          if (c.id === d.yo.id) d.cuenta.saldo = redondear(d.cuenta.saldo - imp);
          d.admin.caja.cobrado = redondear(d.admin.caja.cobrado + imp); d.admin.caja.efectivo = redondear(d.admin.caja.efectivo + imp);
          d.admin.pagos.unshift({ id: tmp, fecha: cuando, nombre: c.nombre, importe: imp, metodo: o.metodo, nota: o.nota });
        });
        cerrar(); pintar(); brindis('Pago registrado');
      };
    });
}
function cargo(c) {
  ventana('<h2>Cargo o ajuste</h2><p class="sub">Para ' + h(c.nombre) + '. Usa un importe negativo para descontar.</p><form><label class="campo"><span>Importe (€)</span><input class="e" type="number" step="0.01" name="importe" required></label>' +
    '<label class="campo"><span>Concepto</span><input class="e" name="concepto" placeholder="Deuda de la lista en papel" required></label>' +
    '<div class="acciones"><button type="button" class="btn fantasma" data-cerrar>Cancelar</button><button class="btn oro">Guardar</button></div></form>',
    (v, cerrar) => v.querySelector('form').onsubmit = async e => { e.preventDefault(); try { await api('cargoManual', Object.assign({ usuarioId: c.id }, valores(e.target))); cerrar(); pintar(); brindis('Guardado'); } catch (x) {} });
}
function textoCierre(c, d) {
  let det = {}; try { det = JSON.parse(c.detalle || '{}'); } catch (e) {}
  const nom = {}; d.admin.cuentas.forEach(u => nom[u.id] = u.nombre);
  const filas = Object.keys(det).map(id => [nom[id] || '?', det[id].semana, det[id].saldo]).sort((a, b) => a[0].localeCompare(b[0]));
  const f2 = n => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
  return 'CANTINA · COBRO SEMANAL\nSUB: ' + d.ajustes.nombre + ' · cierre ' + c.fecha.slice(0, 10).split('-').reverse().join('/') + '\nCOLS: Persona | Semana € | Pendiente €\n' +
    filas.map(f => '- ' + f[0] + ' | ' + f2(f[1]) + ' | ' + f2(f[2])).join('\n') + '\nTOTAL: Pendiente de cobro ' + f2(+c.total) + ' €';
}
function qrCierre(c, d) {
  const t = textoCierre(c, d);
  ventana('<div style="text-align:center"><h2>Cierre del ' + fecha(c.fecha) + '</h2><p class="sub">Léelo con el lector de partes para sacar la hoja del cobro.</p><div class="qr">' + qrSvg(t) + '</div></div>' +
    '<div class="acciones"><button class="btn" data-cerrar>Cerrar</button></div>');
}

function aProductos(v, d) {
  let html = '<div class="fila"><div class="crece peq">Precio de venta y stock. El stock baja solo con cada apunte y sube con las compras.</div><button class="btn oro" data-nuevo>Nuevo producto</button></div>';
  html += '<div class="tarjeta" style="padding:6px 12px;margin-top:12px"><table class="t"><tr><th></th><th>Producto</th><th class="d">Precio</th><th class="d">Coste</th><th class="d">Stock</th><th></th></tr>' +
    d.productos.map(p => '<tr style="' + (p.activo ? '' : 'opacity:.45') + '"><td style="width:44px"><span class="foto" style="width:36px;height:36px;font-size:20px">' + icono(p) + '</span></td><td>' + h(p.nombre) + '<div class="peq">' + h(p.categoria) + (p.activo ? '' : ' · oculto') + '</div></td>' +
      '<td class="d num">' + eur(p.precio) + '</td><td class="d num tenue">' + (p.costeMedio ? eur(p.costeMedio) : '—') + '</td><td class="d num ' + (p.stock <= p.minimo ? 'debe' : '') + '">' + p.stock + '</td>' +
      '<td class="d"><button class="btn mini" data-editar="' + p.id + '">Editar</button> <button class="btn mini fantasma" data-recuento="' + p.id + '">Recuento</button></td></tr>').join('') + '</table>' +
    (d.productos.length ? '' : '<div class="vacio">Empieza añadiendo lo que se vende: Monster, Coca-Cola, filipinos…</div>') + '</div>';
  v.innerHTML = html;
  v.querySelector('[data-nuevo]').onclick = () => formProducto({});
  v.querySelectorAll('[data-editar]').forEach(b => b.onclick = () => formProducto(d.productos.find(p => p.id === b.dataset.editar)));
  v.querySelectorAll('[data-recuento]').forEach(b => b.onclick = () => {
    const p = d.productos.find(x => x.id === b.dataset.recuento);
    ventana('<h2>Recuento · ' + h(p.nombre) + '</h2><p class="sub">La web cree que hay ' + p.stock + '. Pon las que hay de verdad y se ajusta.</p><form><label class="campo"><span>Unidades reales</span><input class="e" type="number" min="0" name="stockReal" value="' + Math.max(0, p.stock) + '" required></label>' +
      '<div class="acciones"><button type="button" class="btn fantasma" data-cerrar>Cancelar</button><button class="btn oro">Ajustar</button></div></form>',
      (v2, cerrar) => v2.querySelector('form').onsubmit = async e => { e.preventDefault(); try { await api('ajustarStock', { productoId: p.id, stockReal: e.target.stockReal.value }); cerrar(); pintar(); brindis('Stock ajustado'); } catch (x) {} });
  });
}
const ICONOS = ['⚡', '🥤', '🧃', '💧', '☕', '🍺', '🧋', '🥛', '🍫', '🍪', '🥐', '🧁', '🍩', '🥨', '🍿', '🥜', '🍬', '🍭', '🥪', '🍕', '🌭', '🍌', '🍎', '🧀', '🥓', '🍦', '🍰', '🛒'];
function formProducto(p) {
  const cats = [...new Set(['Bebidas', 'Energéticas', 'Bollería', 'Snacks', 'Dulces', 'Otros'].concat(S.d.productos.map(x => x.categoria)))];
  const margen = +S.d.ajustes.margen || 0;
  let fotoNueva = null; // null = sin cambios, '' = quitar, dataURL = nueva
  ventana('<h2>' + (p.id ? 'Editar producto' : 'Nuevo producto') + '</h2><form>' +
    '<div class="subir-foto"><div class="prev" data-prev>' + icono(p.id ? p : null) + '</div><div><label class="btn mini">Poner foto<input type="file" accept="image/*" class="oculto" data-foto></label>' +
    ' <button type="button" class="btn mini fantasma" data-quitar>Quitar</button><div class="peq" style="margin-top:6px">Si no tiene foto, se ve el icono.</div></div></div>' +
    '<label class="campo"><span>Nombre</span><input class="e" name="nombre" value="' + h(p.nombre || '') + '" required></label>' +
    '<label class="campo"><span>Icono</span></label><div class="chips envuelve" style="margin:-6px 0 14px">' + ICONOS.map(i => '<label class="chip ' + ((p.icono || '🛒') === i ? 'si' : '') + '" style="font-size:19px;padding:5px 9px"><input type="radio" class="oculto" name="icono" value="' + i + '" ' + ((p.icono || '🛒') === i ? 'checked' : '') + '>' + i + '</label>').join('') + '</div>' +
    '<div class="rejilla r2"><label class="campo"><span>Categoría</span><input class="e" name="categoria" list="cats" value="' + h(p.categoria || '') + '"><datalist id="cats">' + cats.map(c => '<option>' + h(c) + '</option>').join('') + '</datalist></label>' +
    '<label class="campo"><span>Precio de venta (€)</span><input class="e" type="number" step="0.05" min="0" name="precio" value="' + (p.precio !== undefined ? p.precio : '') + '" required></label></div>' +
    (p.costeMedio ? '<p class="peq" style="margin-top:-4px">Coste medio ' + eur(p.costeMedio) + ' · con un ' + margen + ' % de margen saldría a ' + eur(p.costeMedio * (1 + margen / 100)) + '</p>' : '') +
    '<div class="rejilla r2"><label class="campo"><span>Avisar si quedan menos de</span><input class="e" type="number" min="0" name="minimo" value="' + (p.minimo || 0) + '"></label>' +
    '<label class="campo"><span>Orden</span><input class="e" type="number" name="orden" value="' + (p.orden || 0) + '"></label></div>' +
    '<label class="fila peq" style="margin-bottom:8px"><input type="checkbox" name="activo" ' + (p.activo === false ? '' : 'checked') + '> Visible en la barra</label>' +
    '<div class="acciones"><button type="button" class="btn fantasma" data-cerrar>Cancelar</button><button class="btn oro">Guardar</button></div></form>',
    (v, cerrar) => {
      v.querySelectorAll('input[type=radio]').forEach(r => r.onchange = () => v.querySelectorAll('label.chip').forEach(l => l.classList.toggle('si', l.querySelector('input').checked)));
      v.querySelector('form').onsubmit = async e => {
        e.preventDefault();
        const o = valores(e.target); o.icono = (e.target.querySelector('input[name=icono]:checked') || {}).value || '🛒'; o.id = p.id || '';
        try {
          const r = await api('guardarProducto', o);
          if (fotoNueva !== null) {
            const id = r.resultado.id;
            await api('guardarFoto', { productoId: id, datos: fotoNueva });
            if (fotoNueva) S.fotos.f[id] = fotoNueva; else delete S.fotos.f[id];
            const np = S.d.productos.find(x => x.id === id); if (np) S.fotos.v[id] = np.fotoV || '';
            guardarFotos();
          }
          cerrar(); pintar(); brindis('Producto guardado');
        } catch (x) {}
      };
      const prev = v.querySelector('[data-prev]');
      v.querySelector('[data-foto]').onchange = async ev => {
        const f = ev.target.files[0]; if (!f) return;
        try { fotoNueva = await reducirFoto(f); prev.innerHTML = '<img src="' + fotoNueva + '">'; } catch (x) { brindis('No se ha podido leer la foto', null, true); }
      };
      v.querySelector('[data-quitar]').onclick = () => { fotoNueva = ''; prev.textContent = (v.querySelector('input[name=icono]:checked') || {}).value || '🛒'; };
    });
}

/** Recorta la foto en cuadrado y la reduce para que quepa en una celda de la hoja. */
function reducirFoto(archivo) {
  return new Promise((ok, mal) => {
    const img = new Image();
    img.onload = () => {
      const lado = Math.min(img.width, img.height);
      let tam = 260, cal = 0.82, url = '';
      for (let i = 0; i < 8; i++) {
        const cv = document.createElement('canvas'); cv.width = cv.height = tam;
        cv.getContext('2d').drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, tam, tam);
        url = cv.toDataURL('image/jpeg', cal);
        if (url.length < 45000) break;
        cal -= 0.1; if (cal < 0.45) { cal = 0.75; tam = Math.round(tam * 0.8); }
      }
      URL.revokeObjectURL(img.src);
      url.length < 48000 ? ok(url) : mal(new Error('grande'));
    };
    img.onerror = mal;
    img.src = URL.createObjectURL(archivo);
  });
}

function aCompras(v, d, A) {
  let html = '<div class="tarjeta"><div style="font:500 19px var(--serif)">Registrar una compra</div><p class="peq">Lo que se ha comprado en la tienda: unidades y lo que costó en total cada producto.</p><form data-compra><div data-lineas></div>' +
    '<div class="fila" style="margin-top:8px"><button type="button" class="btn mini fantasma" data-linea>+ Otro producto</button><span class="crece"></span><span class="peq">Total <b class="num" data-total>0,00 €</b></span></div>' +
    '<label class="campo" style="margin-top:12px"><span>Nota (opcional)</span><input class="e" name="nota" placeholder="Mercadona"></label><button class="btn oro ancho">Guardar compra</button></form></div>';
  if (A.listaCompra.length) html += '<h3>Lista de la compra sugerida</h3><div class="tarjeta"><p class="peq" style="margin-top:0">Según lo que se vende cada semana (media de 4 semanas, +20 %) y el stock.</p>' +
    A.listaCompra.map(x => '<div class="mov"><div class="mi foto">' + icono(d.productos.find(p => p.id === x.id)) + '</div><div class="mt"><div>' + h(x.nombre) + '</div><div class="peq">quedan ' + x.stock + ' · se venden ~' + x.mediaSemana + '/semana</div></div><div class="mm">comprar ' + x.comprar + '</div></div>').join('') +
    '<button class="btn mini" style="margin-top:10px" data-usar>Pasar a la compra</button></div>';
  if (A.compras.length) html += '<h3>Últimas compras y recuentos</h3><div class="tarjeta" style="padding:6px 12px"><table class="t"><tr><th>Fecha</th><th>Producto</th><th class="d">Uds.</th><th class="d">Coste</th></tr>' +
    A.compras.slice(0, 30).map(c => '<tr><td class="peq">' + fecha(c.fecha) + '</td><td>' + h(c.producto) + (c.nota ? '<div class="peq">' + h(c.nota) + '</div>' : '') + '</td><td class="d num">' + (c.unidades > 0 ? '+' : '') + c.unidades + '</td><td class="d num">' + (c.coste ? eur(c.coste) : '—') + '</td></tr>').join('') + '</table></div>';
  v.innerHTML = html;
  const cont = v.querySelector('[data-lineas]');
  const opts = d.productos.filter(p => p.activo).map(p => '<option value="' + p.id + '">' + h(p.icono + ' ' + p.nombre) + '</option>').join('');
  const total = () => { let t = 0; cont.querySelectorAll('[name=coste]').forEach(i => t += +i.value || 0); v.querySelector('[data-total]').textContent = eur(t); };
  const linea = (pid, uds) => {
    const div = document.createElement('div'); div.className = 'rejilla'; div.style.cssText = 'grid-template-columns:1fr 80px 100px;margin-top:8px';
    div.innerHTML = '<select class="e" name="productoId"><option value="">Producto…</option>' + opts + '</select><input class="e" type="number" min="1" name="unidades" placeholder="uds." value="' + (uds || '') + '"><input class="e" type="number" min="0" step="0.01" name="coste" placeholder="€ total">';
    if (pid) div.querySelector('select').value = pid;
    div.querySelector('[name=coste]').oninput = total;
    cont.appendChild(div);
  };
  linea();
  v.querySelector('[data-linea]').onclick = () => linea();
  const bu = v.querySelector('[data-usar]');
  if (bu) bu.onclick = () => { cont.innerHTML = ''; A.listaCompra.forEach(x => linea(x.id, x.comprar)); };
  v.querySelector('[data-compra]').onsubmit = async e => {
    e.preventDefault();
    const lineas = [...cont.children].map(div => ({ productoId: div.querySelector('select').value, unidades: div.querySelector('[name=unidades]').value, coste: div.querySelector('[name=coste]').value }));
    try { await api('registrarCompra', { lineas, nota: e.target.nota.value }); pintar(); brindis('Compra guardada'); } catch (x) {}
  };
}

function aCaja(v, d, A) {
  const c = A.caja;
  const k = (t, val, n, cls) => '<div class="tarjeta kpi"><div class="k">' + t + '</div><div class="v ' + (cls || '') + '">' + val + '</div>' + (n ? '<div class="n">' + n + '</div>' : '') + '</div>';
  let html = '<div class="rejilla r3">' +
    k('Invertido', eur(c.invertido), 'en compras') + k('Vendido', eur(c.vendido), 'todo lo apuntado') + k('Beneficio', eur(c.beneficio), 'vendido − coste de lo vendido', c.beneficio >= 0 ? 'favor' : 'debe') +
    k('Cobrado', eur(c.cobrado), 'pagos recibidos') + k('Pendiente', eur(c.pendiente), 'lo que deben', 'debe') + k('En listas abiertas', eur(c.enListas), 'se cargará al cerrarlas') +
    k('Bote a favor', eur(c.aFavor), 'dinero adelantado') + k('Valor del stock', eur(c.valorStock), 'a precio de coste') + k('Debería haber en caja', eur(c.efectivo), 'cobrado − invertido − gastos') + '</div>';
  html += '<h3>Fondo común</h3><div class="tarjeta"><div class="fila"><div class="crece"><div style="font:500 26px var(--serif)" class="' + (c.fondo >= 0 ? 'favor' : 'debe') + '">' + eur(c.fondo) + '</div><div class="peq">Beneficio acumulado menos lo gastado en regalos, despedidas…</div></div><button class="btn" data-gasto>Registrar gasto</button></div>' +
    (A.gastos.length ? '<div class="sep"></div>' + A.gastos.map(g => '<div class="mov"><div class="mi">🎁</div><div class="mt"><div>' + h(g.concepto) + '</div><div class="peq">' + fecha(g.fecha) + '</div></div><div class="mm debe">−' + eur(g.importe) + '</div></div>').join('') : '') + '</div>';
  html += '<h3>Registro de cambios</h3><div class="tarjeta" style="max-height:360px;overflow:auto">' + A.registro.map(r => '<div class="mov"><div class="mt"><div>' + h(r.usuario) + ' · ' + h(r.accion) + '</div><div class="peq">' + fecha(r.fecha, true) + (r.detalle ? ' · ' + h(r.detalle) : '') + '</div></div></div>').join('') + '</div>';
  v.innerHTML = html;
  v.querySelector('[data-gasto]').onclick = () => ventana('<h2>Gasto del fondo común</h2><form><label class="campo"><span>Concepto</span><input class="e" name="concepto" placeholder="Regalo despedida de Luis" required></label><label class="campo"><span>Importe (€)</span><input class="e" type="number" step="0.01" min="0" name="importe" required></label>' +
    '<div class="acciones"><button type="button" class="btn fantasma" data-cerrar>Cancelar</button><button class="btn oro">Guardar</button></div></form>',
    (v2, cerrar) => v2.querySelector('form').onsubmit = async e => { e.preventDefault(); try { await api('registrarGasto', valores(e.target)); cerrar(); pintar(); brindis('Gasto guardado'); } catch (x) {} });
}

function aStats(v, d, A) {
  const st = A.stats;
  const sem = st.porSemana;
  const maxS = Math.max(1, ...sem.map(s => s.ingresos));
  let html = '<h3 style="margin-top:4px">Ventas por semana</h3><div class="tarjeta">' + (sem.length ? '<div class="col-graf">' + sem.map(s => '<div class="c" title="' + eur(s.ingresos) + ' · beneficio ' + eur(s.beneficio) + '"><em>' + Math.round(s.ingresos) + '</em><i style="height:' + (100 * s.ingresos / maxS).toFixed(1) + '%"></i><span>' + fecha(s.semana) + '</span></div>').join('') + '</div><p class="peq" style="margin-bottom:0">Euros vendidos por semana (lunes a domingo).</p>' : '<div class="vacio">Sin datos aún</div>') + '</div>';
  const prods = st.productos.filter(p => p.unidades > 0);
  html += '<div class="rejilla r2 r2m" style="margin-top:12px"><div><h3>Productos más vendidos</h3><div class="tarjeta barras">' + (prods.length ? barras(prods.slice(0, 10).map(p => [p.icono + ' ' + p.nombre, p.unidades, p.unidades + ' ud.'])) : '<div class="vacio">Sin datos</div>') + '</div></div>' +
    '<div><h3>Beneficio por producto</h3><div class="tarjeta barras">' + (prods.length ? barras(prods.slice().sort((a, b) => b.beneficio - a.beneficio).slice(0, 10).map(p => [p.icono + ' ' + p.nombre, Math.max(0, p.beneficio), eur(p.beneficio)]), 'verde') : '<div class="vacio">Sin datos</div>') + '</div></div></div>';
  const dias = [1, 2, 3, 4, 5, 6, 0];
  html += '<h3>Qué día se consume más</h3><div class="tarjeta barras">' + barras(dias.map(i => [DIAS[i], st.porDia[i], st.porDia[i] + ' ud.'])) + '</div>';
  html += '<h3>Personas (últimos 30 días)</h3><div class="tarjeta" style="padding:6px 12px"><table class="t"><tr><th>Persona</th><th>Favorito</th><th class="d">30 días</th><th class="d">Total</th></tr>' +
    st.personas.map(p => '<tr><td>' + h(p.nombre) + '</td><td class="peq">' + h(p.favorito) + '</td><td class="d num">' + eur(p.gasto30) + '</td><td class="d num tenue">' + eur(p.gasto) + '</td></tr>').join('') + '</table>' +
    (st.personas.length ? '' : '<div class="vacio">Sin datos</div>') + '</div><p class="peq">Las estadísticas de personas solo las ve el administrador.</p>';
  v.innerHTML = html;
}

function aUsuarios(v, d, A) {
  let html = '<div class="fila"><div class="crece peq">Das de alta a cada compañero y le pasas su contraseña provisional; la cambia al entrar.</div><button class="btn oro" data-nuevo>Nuevo usuario</button></div>' +
    '<div class="tarjeta" style="padding:6px 12px;margin-top:12px"><table class="t"><tr><th>Nombre</th><th>Usuario</th><th>Cumple</th><th></th></tr>' +
    A.cuentas.map(u => '<tr style="' + (u.activo ? '' : 'opacity:.45') + '"><td>' + h(u.nombre) + (u.rol === 'admin' ? ' <span class="etq oro">admin</span>' : '') + (u.activo ? '' : ' <span class="etq">baja</span>') + '</td><td class="num peq">' + h(u.usuario) + '</td><td class="peq">' + (u.cumple ? fecha('2000-' + u.cumple) : '—') + '</td>' +
      '<td class="d"><button class="btn mini" data-editar="' + u.id + '">Editar</button> <button class="btn mini fantasma" data-reset="' + u.id + '">Contraseña</button></td></tr>').join('') + '</table></div>';
  v.innerHTML = html;
  v.querySelector('[data-nuevo]').onclick = () => formUsuario({});
  v.querySelectorAll('[data-editar]').forEach(b => b.onclick = () => formUsuario(A.cuentas.find(u => u.id === b.dataset.editar)));
  v.querySelectorAll('[data-reset]').forEach(b => b.onclick = () => {
    const u = A.cuentas.find(x => x.id === b.dataset.reset);
    confirmar('Nueva contraseña para ' + u.nombre, 'Se le cerrará la sesión y tendrá que entrar con una contraseña provisional.', 'Generar', async () => {
      try { const r = await api('reiniciarClave', { id: u.id }); mostrarProvisional(u.nombre, r.resultado.usuario, r.resultado.provisional); } catch (e) {}
    });
  });
}
function mostrarProvisional(nombre, usuario, clave) {
  const url = location.href.split('#')[0].split('?')[0];
  const msg = 'Cantina: entra en ' + url + ' con usuario «' + usuario + '» y contraseña «' + clave + '». Cámbiala al entrar.';
  ventana('<h2>Datos para ' + h(nombre) + '</h2><p class="sub">Pásaselos por WhatsApp o en persona. No se vuelven a mostrar.</p>' +
    '<div class="ticket" style="padding:18px"><div class="lin"><span>Usuario</span><b>' + h(usuario) + '</b></div><div class="lin"><span>Contraseña</span><b>' + h(clave) + '</b></div></div>' +
    '<div class="acciones"><button class="btn" data-copiar>Copiar mensaje</button><button class="btn oro" data-cerrar>Hecho</button></div>',
    v => v.querySelector('[data-copiar]').onclick = async () => { try { await navigator.clipboard.writeText(msg); brindis('Copiado'); } catch (e) { prompt('Copia el mensaje', msg); } });
}
function formUsuario(u) {
  ventana('<h2>' + (u.id ? 'Editar usuario' : 'Nuevo usuario') + '</h2><form>' +
    '<div class="rejilla r2"><label class="campo"><span>Nombre</span><input class="e" name="nombre" value="' + h(u.nombre || '') + '" required></label>' +
    '<label class="campo"><span>Usuario (para entrar)</span><input class="e" name="usuario" autocapitalize="none" value="' + h(u.usuario || '') + '" required></label></div>' +
    '<div class="rejilla r2"><label class="campo"><span>Cumpleaños</span><input class="e" type="date" name="cumpleF" value="' + (u.cumple ? '2000-' + u.cumple : '') + '"></label>' +
    '<label class="campo"><span>Rol</span><select class="e" name="rol"><option value="usuario">Usuario</option><option value="admin" ' + (u.rol === 'admin' ? 'selected' : '') + '>Administrador</option></select></label></div>' +
    (u.id ? '<label class="fila peq"><input type="checkbox" name="activo" ' + (u.activo === false ? '' : 'checked') + '> Activo (si lo quitas, no podrá entrar; sus cuentas se conservan)</label>' : '') +
    '<div class="acciones"><button type="button" class="btn fantasma" data-cerrar>Cancelar</button><button class="btn oro">Guardar</button></div></form>',
    (v, cerrar) => v.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const o = valores(e.target); o.id = u.id || ''; o.cumple = o.cumpleF ? o.cumpleF.slice(5) : ''; if (!u.id) o.activo = true;
      try { const r = await api('guardarUsuario', o); cerrar(); pintar(); if (r.resultado.provisional) mostrarProvisional(o.nombre, r.resultado.usuario, r.resultado.provisional); else brindis('Guardado'); } catch (x) {}
    });
}

/** La exportación, en listas cortas para que quepa en pocos códigos. «dias»: solo los movimientos de esos días (0 = todo). */
function paraQr(x, dias) {
  const T = x.tablas, si = c => String(c.anulado) !== '1', num = n => +String(n).replace(',', '.') || 0;
  const corte = dias ? new Date(Date.now() - dias * 864e5).toISOString().slice(0, 10) : '';
  const P = T.Productos || [], U = T.Usuarios || [], iP = new Map(P.map((p, i) => [String(p.id), i])), iU = new Map(U.map((u, i) => [String(u.id), i]));
  const vale = c => iP.has(String(c.productoId)), hoy = c => String(c.fecha) >= corte;
  const C = (T.Compras || []).filter(vale), V = (T.Consumos || []).filter(vale);
  return { f: 'PM', v: 1, o: 'WEB', m: 'CANT', t: x.generado, total: C.length + V.filter(si).length, R: x.resumen,
    P: P.map(p => [p.id, p.nombre, p.categoria, num(p.precio), num(p.minimo), String(p.activo) === '0' ? 0 : 1]),
    U: U.map(u => [u.id, u.nombre || u.usuario]),
    C: C.filter(hoy).map(c => [c.id, String(c.fecha).slice(0, 16), iP.get(String(c.productoId)), num(c.unidades), num(c.coste), c.nota || '']),
    V: V.filter(c => si(c) && hoy(c)).map(c => [c.id, String(c.fecha).slice(0, 16), iU.has(String(c.usuarioId)) ? iU.get(String(c.usuarioId)) : -1, iP.get(String(c.productoId)), num(c.cantidad), num(c.total)]),
    A: V.filter(c => !si(c) && hoy(c)).map(c => c.id) };
}

function aExportar(v, d) {
  const uc = d.admin.cierres[0];
  v.innerHTML = '<div class="tarjeta"><div style="font:500 19px var(--serif)">Pasar a Gestión de servicios</div><p class="peq">Descarga un archivo con todo (sin contraseñas), pásalo al PC con un pendrive. En Gestión de servicios: Furri › Control de cantina › «Importar de la web». Si ese PC tiene webcam, también vale por QR.</p>' +
    '<button class="btn oro" data-json>Descargar archivo (.json)</button> <button class="btn" data-csv>Hoja de cuentas (.csv)</button><div class="sep"></div>' +
    '<div class="fila"><select class="e" style="width:auto" data-desde><option value="31">Último mes</option><option value="">Todo</option></select><button class="btn oro" data-pasar>Sacar códigos QR</button></div>' +
    '<p class="peq">La primera vez, «Todo». Después basta con «Último mes». Si faltara algo, el programa avisa.</p></div>' +
    '<div class="tarjeta"><div style="font:500 19px var(--serif)">QR del último cierre</div><p class="peq">Para leerlo con el lector de partes y sacar la hoja del cobro en imagen.</p>' +
    (uc ? '<button class="btn" data-qr>Ver QR del ' + fecha(uc.fecha) + '</button>' : '<p class="tenue">Aún no hay ningún cierre de semana.</p>') + '</div>';
  const bajar = (nombre, tipo, txt) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: tipo })); a.download = nombre; document.body.appendChild(a); a.click(); a.remove(); };
  v.querySelector('[data-json]').onclick = async () => { try { const r = await api('exportar', {}); bajar('cantina_' + d.hoy + '.json', 'application/json', JSON.stringify(r, null, 1)); brindis('Archivo descargado'); } catch (e) {} };
  v.querySelector('[data-csv]').onclick = () => {
    const filas = [['Persona', 'Usuario', 'Semana', 'Saldo']].concat(d.admin.cuentas.map(c => [c.nombre, c.usuario, c.semana.toFixed(2).replace('.', ','), c.saldo.toFixed(2).replace('.', ',')]));
    bajar('cantina_cuentas_' + d.hoy + '.csv', 'text/csv', '\ufeff' + filas.map(f => f.map(x => '"' + String(x).replace(/"/g, '""') + '"').join(';')).join('\r\n'));
  };
  v.querySelector('[data-pasar]').onclick = async () => {
    let t;
    try { t = await QR.codificar(paraQr(await api('exportar', {}), +v.querySelector('[data-desde]').value)); } catch (e) { return brindis(e.message || 'No se han podido sacar los códigos', null, true); }
    ventana('<div style="text-align:center"><h2>Pasar a Gestión de servicios</h2><p class="sub">En el programa: Control de cantina › «Importar por QR». ' + (t.length > 1 ? 'Son ' + t.length + ' códigos: pulsa «Pasar solos» y enséñaselos a la webcam.' : 'Enséñaselo a la webcam.') + '</p><div data-caja></div></div>' +
      '<div class="acciones"><button class="btn" data-cerrar>Cerrar</button></div>', v2 => {
      const caja = v2.querySelector('[data-caja]'), parar = QR.ensenar(caja, t, 'cantina_qr_' + d.hoy + '.txt');
      caja.querySelectorAll('.b').forEach(b => { b.className = 'btn'; });
      const mira = setInterval(() => { if (!caja.isConnected) { clearInterval(mira); parar(); } }, 1000);
    });
  };
  const bq = v.querySelector('[data-qr]'); if (bq) bq.onclick = () => qrCierre(uc, d);
}

function aAjustes(v, d) {
  const a = d.ajustes;
  v.innerHTML = '<form class="tarjeta"><label class="campo"><span>Nombre de la cantina</span><input class="e" name="nombre" value="' + h(a.nombre) + '"></label>' +
    '<div class="rejilla r2"><label class="campo"><span>Día de cobro</span><select class="e" name="diaCobro">' + [1, 2, 3, 4, 5, 6, 0].map(i => '<option value="' + i + '" ' + (+a.diaCobro === i ? 'selected' : '') + '>' + DIAS[i] + '</option>').join('') + '</select></label>' +
    '<label class="campo"><span>Margen sugerido (%)</span><input class="e" type="number" name="margen" value="' + h(a.margen) + '"></label>' +
    '<label class="campo"><span>Avisar si alguien debe más de (€)</span><input class="e" type="number" name="avisoDeuda" value="' + h(a.avisoDeuda) + '"></label>' +
    '<label class="campo"><span>…o lleva estas semanas sin pagar</span><input class="e" type="number" name="semanasAviso" value="' + h(a.semanasAviso) + '"></label>' +
    '<label class="campo"><span>Las invitaciones caducan a los (días)</span><input class="e" type="number" name="diasInvitacion" value="' + h(a.diasInvitacion) + '"></label></div>' +
    '<button class="btn oro">Guardar ajustes</button></form>';
  v.querySelector('form').onsubmit = async e => { e.preventDefault(); try { await api('guardarAjustes', { ajustes: valores(e.target) }); pintar(); brindis('Ajustes guardados'); } catch (x) {} };
}

/* ---------------- arranque ---------------- */
try { const c = localStorage.getItem(K_COPIA); if (S.token && c) { S.base = c; montar(); } } catch (e) {}
pintar();
if (S.token) cargar(true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.token && S.d) cargar(true); });
})();
