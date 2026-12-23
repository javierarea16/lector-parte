/* CONTROL DE VEHÍCULOS · página (GitHub Pages). Habla con el Apps Script por POST y
   se intercambia con «Gestión de servicios» por códigos QR (formato GSVEH v1). */
(function () {
'use strict';

const UNICA = window.WEB_UNICA || null;      // abierta desde la web única: misma sesión y otro servidor
const API = new URLSearchParams(location.search).get('api') || (UNICA ? UNICA.api : window.VEHICULOS_API) || '';
const K_TOKEN = UNICA ? 'web_token' : 'veh_token', K_COPIA = UNICA ? 'web_veh_copia' : 'veh_copia';
const MOTOR = '1.1';
const S = { token: localStorage.getItem(K_TOKEN) || '', d: null, pest: 'inicio', filtro: 'TODOS', busca: '', ocupado: 0 };
const raiz = document.getElementById('raiz');

/* ---------------- utilidades ---------------- */
const h = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const ESTADOS = ['OPERATIVO', 'OPERATIVO CONDICIONAL', 'INOPERATIVO'];
const UBICACIONES = ['HANGARES', 'ESCALÓN'];
const DOC2404 = ['DENTRO DE LA CARPETA', 'OFICINA TÉCNICA', 'ESCALÓN'];
const MANT_TIPOS = ['Mantenimiento', 'Revisión', 'Reparación', 'Engrase de cadena', 'Cambio de aceite', 'Neumáticos', 'ITV pasada', 'Otro'];
const TIPOS_SERIE = [
  ['CAMIÓN IVECO', 'camion_iveco.png', '#8d6e63', 0, 0], ['URO VAMTAC', 'uro_vamtac.png', '#558b2f', 0, 0],
  ['SANTANA ANÍBAL', 'santana_anibal.png', '#2e7d32', 0, 0], ['NISSAN PATROL GR', 'nissan_patrol_gr.png', '#00897b', 0, 0],
  ['PEUGEOT LANDTREK', 'peugeot_landtrek.png', '#0277bd', 0, 0], ['MERCEDES VITO', 'mercedes_vito.png', '#5e35b1', 0, 0],
  ['CITROËN BERLINGO', 'citroen_berlingo.png', '#8e24aa', 0, 0], ['VOLKSWAGEN MULTIVAN', 'vw_multivan.png', '#3949ab', 0, 0],
  ['BMW SERIE 3', 'bmw_serie3.png', '#455a64', 0, 0], ['FORD C-MAX', 'ford_cmax.png', '#6d4c41', 0, 0],
  ['SUZUKI DR-Z 400', 'suzuki_drz400.png', '#ef6c00', 1, 0], ['SUZUKI DR-Z 400 PRIORITARIOS', 'suzuki_drz400_prioritarios.png', '#d81b60', 1, 0],
  ['REMOLQUE DE 1/4', 'remolque_1_4.png', '#757575', 0, 1], ['REMOLQUE DE MOTOS', 'remolque_motos.png', '#9e9d24', 0, 1], ['OTRO', '', '#546e7a', 0, 0]];
const ICONOS = new Set(TIPOS_SERIE.map(t => t[1]).filter(Boolean));

const hoy = () => (S.d && S.d.hoy) || new Date().toISOString().slice(0, 10);
const dISO = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const aFecha = iso => new Date(iso.slice(0, 10) + 'T12:00:00');
function fmt(iso) { if (!iso) return ''; const p = iso.slice(0, 10).split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function diaLargo(iso) { const d = aFecha(iso); return DIAS[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear(); }
function sumaDias(iso, n) { const d = aFecha(iso); d.setDate(d.getDate() + n); return dISO(d); }
function difDias(a, b) { return Math.round((aFecha(a) - aFecha(b)) / 864e5); }
function miercolesDe(iso) { const d = aFecha(iso); return sumaDias(iso, -((d.getDay() - 3 + 7) % 7)); }
const finMes = (y, m) => dISO(new Date(y, m, 0));
const num = n => (+n || 0).toLocaleString('es-ES');
const puedeEditar = () => S.d && S.d.yo.rol !== 'oficina';
const esAdmin = () => S.d && S.d.yo.rol === 'admin';
const estClase = e => e === 'OPERATIVO' ? 'OPERATIVO' : e === 'INOPERATIVO' ? 'INOPERATIVO' : 'CONDICIONAL';
const colEstado = e => e === 'OPERATIVO' ? 'var(--ok)' : e === 'INOPERATIVO' ? 'var(--bad)' : 'var(--warn)';

function tipos() {
  const t = (S.d && S.d.tipos && S.d.tipos.length) ? S.d.tipos : TIPOS_SERIE;
  return t.map(x => ({ nombre: x[0], icono: x[1], color: x[2] || '#546e7a', moto: !!+x[3], remolque: !!+x[4] }));
}
function tipo(clase) {
  const t = tipos().find(x => x.nombre === clase);
  if (t) return t;
  const up = String(clase || '').toUpperCase();
  return { nombre: clase, icono: '', color: '#546e7a', moto: up.includes('MOTO'), remolque: up.includes('REMOLQUE') };
}
function icono(clase) {
  const t = tipo(clase);
  return t.icono && ICONOS.has(t.icono) ? '<img src="iconos/' + h(t.icono) + '" alt="">' : '<span class="sin">' + (t.moto ? '🏍' : t.remolque ? '🛞' : '🚙') + '</span>';
}
const placa = m => '<span class="placa"><span>' + h((m || 'SIN MATRÍCULA').toUpperCase()) + '</span></span>';

const ICON = {
  inicio: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.2"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2"/></svg>',
  vehiculos: '<svg viewBox="0 0 24 24"><path d="M4 16V11l2-5h12l2 5v5"/><path d="M3 16h18v3H3z"/><circle cx="7.5" cy="16" r="1.6"/><circle cx="16.5" cy="16" r="1.6"/><path d="M5.5 11h13"/></svg>',
  km: '<svg viewBox="0 0 24 24"><path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/><path d="M4 17h2M18 17h2M12 9V7"/></svg>',
  material: '<svg viewBox="0 0 24 24"><path d="M3 8l9-5 9 5-9 5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/></svg>',
  prestamos: '<svg viewBox="0 0 24 24"><path d="M4 12h12M12 8l4 4-4 4"/><path d="M20 4v16"/></svg>',
  informes: '<svg viewBox="0 0 24 24"><path d="M5 20V10M10 20V4M15 20v-7M20 20V8"/></svg>',
  sync: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3M21 14v1"/></svg>',
  usuarios: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.8 2.6 2.6 3 5.2"/></svg>',
  cuenta: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.4 4.2-6.5 8-6.5s7 2.1 8 6.5"/></svg>',
  mas: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>',
  recarga: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>',
  mas1: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>'
};
const PEST = [
  ['inicio', 'Inicio'], ['vehiculos', 'Vehículos'], ['km', 'Km del miércoles'], ['material', 'Material'],
  ['prestamos', 'Préstamos'], ['informes', 'Informes'], ['sync', 'Programa (QR)'], ['usuarios', 'Usuarios'], ['cuenta', 'Mi cuenta']];
const TITULO = Object.fromEntries(PEST);

/* ---------------- comunicación ---------------- */
async function api(accion, datos, silencioso, antes) {
  if (!API) throw new Error('Falta configurar la dirección del servidor (config.js)');
  const token = S.token;
  // lo que no sea una simple consulta va detrás de lo que aún se esté guardando
  if (S.pend.length && !(datos && datos.op) && !/^(hola|datos|fotos|entrar)$/.test(accion)) await terminar();
  S.ocupado++; carga();
  let respondido = false;
  try {
    const r = await fetch(API, { method: 'POST', keepalive: !!(datos && datos.op), headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                                 body: JSON.stringify(Object.assign({ accion: accion, token: token, sec: 'vehiculos' }, datos || {})) });
    const j = await r.json();
    respondido = true;
    if (!j.ok) {
      if (j.error === 'SESION') { salirLocal(); throw new Error('La sesión ha caducado; vuelve a entrar'); }
      throw new Error(j.error);
    }
    if (antes) antes();
    if (accion === 'datos') recibirEstado(j.datos);
    else if (j.datos && j.datos.estado) recibirEstado(j.datos.estado);
    return j.datos;
  } catch (e) {
    e.reintentar = !respondido || /ocupad[oa]/.test(e.message);
    if (!respondido) e.message = 'Failed to fetch';
    if (!silencioso) brindis(e.message === 'Failed to fetch' ? 'Sin conexión con el servidor' : e.message, true);
    throw e;
  } finally { S.ocupado--; carga(); }
}
function carga() {
  let b = document.querySelector('.cargando');
  if (S.ocupado && !b) { b = document.createElement('div'); b.className = 'cargando'; document.body.appendChild(b); }
  if (!S.ocupado && b) b.remove();
}
function guardarCopia() { try { localStorage.setItem(K_COPIA, S.base); } catch (e) {} }
function salirLocal() { S.token = ''; S.d = null; S.base = ''; S.sello = 0; S.pend = []; localStorage.removeItem(K_TOKEN); localStorage.removeItem(K_COPIA); if (UNICA) localStorage.removeItem('web_copia'); pintar(); }
function brindis(t, mal) {
  document.querySelectorAll('.brindis').forEach(x => x.remove());
  const b = document.createElement('div');
  b.className = 'brindis' + (mal ? ' mal' : '');
  b.textContent = t;
  document.body.appendChild(b);
  setTimeout(() => b.remove(), mal ? 4500 : 2600);
}

/** Al terminar de guardar: se refresca la ficha abierta o la página, nunca un formulario a medias. */
function repintar() {
  if (!S.token) return;
  if (S.ficha) { ficha(S.ficha[0], S.ficha[1], true); return; }
  const a = document.activeElement;
  if (document.querySelector('.velo') || S.pest === 'km' || (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName))) return;
  pintar();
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
    brindis('No se ha guardado: ' + (e.message === 'Failed to fetch' ? 'sin conexión con el servidor' : e.message), true);
    throw e;
  });
  p.promesa.catch(() => {});
  return p;
}
// lo recién añadido no se puede tocar hasta que el servidor le da su número
document.addEventListener('click', e => {
  if (e.target.closest && e.target.closest('[data-id^="tmp"]')) { e.stopPropagation(); e.preventDefault(); brindis('Guardando… prueba en un segundo'); }
}, true);

/* ---------------- cálculos ---------------- */
const V = () => S.d.vehiculos;
const veh = id => S.d.vehiculos.find(v => v.id === id);
const fallosAct = id => S.d.fallos.filter(f => f.vehId === id && !f.resuelto).sort((a, b) => (a.categoria === 'GRAVE' ? -1 : 1) - (b.categoria === 'GRAVE' ? -1 : 1));
const lecturas = id => S.d.km.filter(k => k.vehId === id).sort((a, b) => a.fecha < b.fecha ? -1 : 1);
const ultKm = id => { const l = lecturas(id); return l.length ? l[l.length - 1] : null; };
function kmAntes(id, fecha) { const l = lecturas(id).filter(k => k.fecha < fecha); return l.length ? l[l.length - 1] : null; }
const mantDe = id => S.d.mant.filter(m => m.vehId === id).sort((a, b) => a.fecha < b.fecha ? 1 : -1);
const ultEngrase = id => { const m = mantDe(id).find(x => x.tipo === 'Engrase de cadena'); return m ? m.fecha : ''; };
const prestamoDe = (clase, id) => S.d.prestamos.find(p => p.clase === clase && p.refId === id && !p.hasta);
function ordenados() {
  const ord = {}; tipos().forEach((t, i) => ord[t.nombre] = i);
  return V().slice().sort((a, b) => ((ord[a.clase] ?? 99) - (ord[b.clase] ?? 99)) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
}
function faltanKm(fecha) { return V().filter(v => !S.d.km.some(k => k.vehId === v.id && k.fecha === fecha)); }

function pendientes() {
  const out = [], hoyI = hoy(), mie = miercolesDe(hoyI);
  const f = faltanKm(mie);
  if (V().length && f.length) {
    const ultimo = aFecha(sumaDias(mie, 7)).getMonth() !== aFecha(mie).getMonth();
    out.push({ n: mie === hoyI ? 'warn' : 'bad', t: 'Kilómetros del miércoles ' + fmt(mie) + ': faltan ' + f.length + ' vehículo(s)' + (ultimo ? ' · último del mes' : ''), ir: 'km' });
  }
  ordenados().forEach(v => {
    const fs = fallosAct(v.id);
    if (v.estado !== 'OPERATIVO') out.push({ n: v.estado === 'INOPERATIVO' ? 'bad' : 'warn', t: v.nombre + ': ' + v.estado + (fs.length ? ' · ' + fs.slice(0, 2).map(x => x.descripcion).join('; ') : ''), v: v.id });
    else if (fs.length) out.push({ n: 'info', t: v.nombre + ': ' + fs.length + ' fallo(s) pendiente(s)', v: v.id });
    if (v.itv) {
      const d = difDias(v.itv, hoyI);
      if (d <= 30) out.push({ n: d < 0 ? 'bad' : 'warn', t: 'ITV de ' + v.nombre + (d < 0 ? ' caducada' : ' en ' + d + ' días'), v: v.id });
    }
    if (tipo(v.clase).moto) {
      const ue = ultEngrase(v.id);
      if (!ue || difDias(hoyI, ue) >= (+v.engraseDias || 15)) out.push({ n: 'warn', t: v.nombre + ': toca engrasar la cadena', v: v.id });
    }
    if (v.doc2404 && v.doc2404 !== 'DENTRO DE LA CARPETA') out.push({ n: 'info', t: '2404 de ' + v.nombre + ' en ' + v.doc2404.toLowerCase(), v: v.id });
  });
  S.d.prestamos.filter(p => !p.hasta && p.prevista && p.prevista < hoyI).forEach(p => {
    out.push({ n: 'warn', t: nombreRef(p) + ' prestado a ' + p.unidad + ': tenía que volver el ' + fmt(p.prevista), ir: 'prestamos' });
  });
  const o = { bad: 0, warn: 1, info: 2 };
  return out.sort((a, b) => o[a.n] - o[b.n]);
}
function nombreRef(p) {
  if (p.clase === 'v') { const v = veh(p.refId); return v ? v.nombre + (v.matricula ? ' (' + v.matricula + ')' : '') : 'Vehículo'; }
  const m = S.d.material.find(x => x.id === p.refId); return m ? m.nombre : 'Material';
}
const colNivel = n => n === 'bad' ? 'var(--bad)' : n === 'warn' ? 'var(--warn)' : 'var(--acento)';

/* ---------------- pintado general ---------------- */
function pintar() {
  if (!S.token || !S.d) return pintarEntrada();
  const pest = PEST.filter(p => p[0] !== 'usuarios' || esAdmin());
  const lado = '<aside class="lateral"><div class="marca"><img src="logo.png" alt=""><div><b>Gestión de Servicios</b><small>Control de vehículos</small></div></div>' +
    '<div class="grupo">PRINCIPAL</div>' + pest.map(p => '<button data-pest="' + p[0] + '" class="' + (S.pest === p[0] ? 'on' : '') + '">' + ICON[p[0]] + h(p[1]) + '</button>').join('') +
    '<div class="pie"><div class="redondo" style="background:#f5b700;color:#000;font-weight:700">' + h(S.d.yo.nombre.charAt(0).toUpperCase()) + '</div><div class="crece"><b style="font-size:13px">' + h(S.d.yo.nombre) + '</b><div class="dim peq">' + rolTexto(S.d.yo.rol) + '</div></div></div></aside>';
  const movil = [['inicio', 'Inicio'], ['vehiculos', 'Vehículos'], ['km', 'Km'], ['material', 'Material'], ['mas', 'Más']];
  const enMas = ['prestamos', 'informes', 'sync', 'usuarios', 'cuenta', 'mas'];
  const nav = '<nav class="nav">' + movil.map(p => '<button data-pest="' + p[0] + '" class="' + (S.pest === p[0] || (p[0] === 'mas' && enMas.includes(S.pest)) ? 'on' : '') + '">' + ICON[p[0]] + h(p[1]) + '</button>').join('') + '</nav>';
  const vista = { inicio: vInicio, vehiculos: vVehiculos, km: vKm, material: vMaterial, prestamos: vPrestamos, informes: vInformes, sync: vSync, usuarios: vUsuarios, cuenta: vCuenta, mas: vMas }[S.pest] || vInicio;
  const titulo = S.pest === 'inicio' ? 'Control de vehículos' : S.pest === 'mas' ? 'Más' : TITULO[S.pest];
  raiz.innerHTML = '<div class="app">' + lado + '<main class="cuerpo"><div class="cab"><div class="crece"><h1>' + h(titulo) + '</h1><div class="fecha">' + h(diaLargo(hoy()).replace(/^./, c => c.toUpperCase())) + '</div></div>' +
    '<div class="botones">' + (UNICA ? '<a class="redondo" style="color:inherit" href="' + h(UNICA.inicio) + '" title="Inicio"><svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg></a>' : '') + '<button class="redondo" data-acc="recargar" title="Actualizar">' + ICON.recarga + '</button></div></div>' + vista() + '</main>' + nav + '</div>';
  if (S.d.yo.debeCambiar && S.pest !== 'cuenta') setTimeout(() => { brindis('Pon una contraseña tuya en «Mi cuenta»'); }, 300);
}
const rolTexto = r => ({ admin: 'Administrador', vehiculos: 'Departamento de vehículos', oficina: 'Oficina (consulta)' })[r] || r;

raiz.addEventListener('click', e => {
  const p = e.target.closest('[data-pest]');
  if (p) { S.pest = p.dataset.pest; S.filtro = 'TODOS'; pintar(); window.scrollTo(0, 0); return; }
  const a = e.target.closest('[data-acc]');
  if (a && ACC[a.dataset.acc]) { ACC[a.dataset.acc](a.dataset, a, e); return; }
  const v = e.target.closest('[data-veh]');
  if (v) ficha(v.dataset.veh);
});
raiz.addEventListener('input', e => {
  if (e.target.id === 'busca') { S.busca = e.target.value; const l = document.getElementById('lista'); if (l) l.innerHTML = listaVeh(); }
});

const ACC = {
  recargar: () => api('datos').then(() => { pintar(); brindis('Actualizado'); }).catch(() => {}),
  filtro: d => { S.filtro = d.v; pintar(); },
  ir: d => { S.pest = d.p; pintar(); window.scrollTo(0, 0); },
  nuevoVeh: () => formVeh(),
  nuevoMat: () => formMat(),
  editMat: d => formMat(S.d.material.find(m => m.id === d.id)),
  prestarMat: d => formPrestar('x', d.id),
  devolver: d => devolver(d.id),
  nuevoPrest: () => elegirParaPrestar(),
  guardarKm: () => guardarKm(),
  mas1: d => { const i = document.querySelector('.km input[data-v="' + d.v + '"]'); const a = kmAntes(d.v, document.getElementById('kmFecha').value); if (i && a) { i.value = (+a.km) + 1; i.dataset.auto = '1'; } },
  recibir: () => recibir(),
  enviar: d => enviar(d.todo === '1'),
  informe: d => { S.inf = d.t; pintar(); },
  imprimir: () => window.print(),
  nuevoUsu: () => formUsuario(),
  editUsu: d => formUsuario(S.d.usuarios.find(u => u.id === d.id)),
  clave: () => formClave(),
  salir: () => { api('salir', {}, true).catch(() => {}).then(salirLocal); }
};

/* ---------------- entrada ---------------- */
async function pintarEntrada() {
  if (UNICA) { location.replace(UNICA.inicio); return; }
  raiz.innerHTML = '<div class="entrada"><img src="logo.png" alt=""><div class="t1">GESTIÓN DE SERVICIOS</div><div class="t2">Control de vehículos</div><div id="form" class="dim">Conectando…</div></div>';
  if (!API) { document.getElementById('form').textContent = 'Falta poner la dirección del servidor en config.js'; return; }
  let hay = true;
  try { const r = await api('hola', {}, true); hay = r.hayUsuarios; if (r.version !== MOTOR) brindis('Aviso: el servidor tiene la versión ' + r.version + ' y la página espera la ' + MOTOR, true); }
  catch (e) { document.getElementById('form').textContent = 'No se puede conectar con el servidor. Revisa la conexión.'; return; }
  const f = document.getElementById('form');
  f.className = '';
  f.innerHTML = '<form>' + (hay ? '' : '<p class="dim peq">Primera vez: crea la cuenta de administrador.</p><label class="et">Nombre (como lo verán los demás)</label><input class="campo" name="nombre" required>') +
    '<label class="et">Usuario</label><input class="campo" name="usuario" autocomplete="username" autocapitalize="none" required>' +
    '<label class="et">Contraseña</label><input class="campo" name="clave" type="password" autocomplete="current-password" required>' +
    '<div class="acciones"><button class="b azul">' + (hay ? 'Entrar' : 'Crear administrador') + '</button></div></form>';
  f.querySelector('form').onsubmit = async ev => {
    ev.preventDefault();
    const fd = Object.fromEntries(new FormData(ev.target));
    try {
      const r = await api(hay ? 'entrar' : 'primerAdmin', fd);
      S.token = r.token; localStorage.setItem(K_TOKEN, r.token);
      await api('datos'); pintar();
    } catch (e) {}
  };
}

/* ---------------- inicio ---------------- */
function vInicio() {
  const vs = V(), n = vs.length;
  const cuenta = e => vs.filter(v => v.estado === e).length;
  const op = cuenta('OPERATIVO'), co = cuenta('OPERATIVO CONDICIONAL'), ino = cuenta('INOPERATIVO');
  const graves = S.d.fallos.filter(f => !f.resuelto && f.categoria === 'GRAVE' && veh(f.vehId)).length;
  const R = 104, C = 2 * Math.PI * R;
  const arco = (k, off, col) => k ? '<circle r="' + R + '" cx="116" cy="116" stroke="' + col + '" stroke-dasharray="' + (C * k / n - (k < n ? 3 : 0)).toFixed(1) + ' ' + C.toFixed(1) + '" stroke-dashoffset="' + (-C * off / n).toFixed(1) + '"/>' : '';
  const estadoGlobal = !n ? 'Sin vehículos' : ino ? 'Con incidencias' : co ? 'Condicional' : 'Todo operativo';
  const colG = !n ? 'var(--tenue)' : ino ? 'var(--bad)' : co ? 'var(--warn)' : 'var(--ok)';
  const pend = pendientes();
  let html = '<section class="hero"><div class="anillo"><svg viewBox="0 0 232 232"><circle class="fondo" r="' + R + '" cx="116" cy="116"/>' +
    arco(op, 0, 'var(--ok)') + arco(co, op, 'var(--warn)') + arco(ino, op + co, 'var(--bad)') + '</svg>' +
    '<div class="dentro"><div class="num">' + op + '<small>/' + n + '</small></div><div class="lbl">OPERATIVOS</div></div></div>' +
    '<div class="estado"><span class="punto" style="background:' + colG + ';box-shadow:0 0 12px ' + colG + '"></span>' + estadoGlobal + '</div>' +
    '<div class="sub">' + (S.d.ultimaRecepcion ? 'Última carga del programa: ' + fmt(S.d.ultimaRecepcion) + ' ' + S.d.ultimaRecepcion.slice(11, 16) : 'Aún no se han traído datos del programa') + '</div></section>';
  html += '<div class="cifras"><div class="cifra" style="border-color:var(--warn)"><b>' + co + '</b><span>Condicionales</span></div>' +
    '<div class="cifra" style="border-color:var(--bad)"><b>' + ino + '</b><span>Inoperativos</span></div>' +
    '<div class="cifra" style="border-color:#ff8fa3"><b>' + graves + '</b><span>Fallos graves</span></div>' +
    '<div class="cifra" style="border-color:var(--acento)"><b>' + S.d.prestamos.filter(p => !p.hasta).length + '</b><span>Prestados fuera</span></div></div>';
  html += '<div class="bloque"><h2>Pendiente <span class="der dim">' + pend.length + '</span></h2>' + (pend.length ? pend.map(p =>
    '<div class="aviso" ' + (p.v ? 'data-veh="' + p.v + '"' : p.ir ? 'data-acc="ir" data-p="' + p.ir + '"' : '') + ' style="cursor:pointer"><span class="punto" style="background:' + colNivel(p.n) + '"></span><span>' + h(p.t) + '</span></div>').join('')
    : '<div class="vacio">Nada pendiente ✓</div>') + '</div>';
  return html;
}

/* ---------------- vehículos ---------------- */
function vVehiculos() {
  const vs = V();
  const cuenta = f => vs.filter(f).length;
  const filtros = [['TODOS', 'Todos', vs.length], ['OPERATIVO', 'Operativos', cuenta(v => v.estado === 'OPERATIVO')],
    ['OPERATIVO CONDICIONAL', 'Condicionales', cuenta(v => v.estado === 'OPERATIVO CONDICIONAL')], ['INOPERATIVO', 'Inoperativos', cuenta(v => v.estado === 'INOPERATIVO')],
    ['ESCALÓN', 'En escalón', cuenta(v => v.ubicacion === 'ESCALÓN')], ['FUERA', 'Prestados', cuenta(v => prestamoDe('v', v.id))]];
  return '<input id="busca" class="buscar" placeholder="Buscar nombre, matrícula o tipo…" value="' + h(S.busca) + '">' +
    '<div class="filtros">' + filtros.map(f => '<button class="chip ' + (S.filtro === f[0] ? 'on' : '') + '" data-acc="filtro" data-v="' + f[0] + '">' + f[1] + ' ' + f[2] + '</button>').join('') + '</div>' +
    (puedeEditar() ? '<div class="acciones no-imprimir" style="margin:4px 0 12px"><button class="b sec" data-acc="nuevoVeh">＋ Nuevo vehículo</button></div>' : '') +
    '<div id="lista">' + listaVeh() + '</div>';
}
function listaVeh() {
  const q = S.busca.trim().toLowerCase();
  const lista = ordenados().filter(v => {
    if (S.filtro === 'ESCALÓN' && v.ubicacion !== 'ESCALÓN') return false;
    if (S.filtro === 'FUERA' && !prestamoDe('v', v.id)) return false;
    if (ESTADOS.includes(S.filtro) && v.estado !== S.filtro) return false;
    return !q || (v.nombre + ' ' + v.matricula + ' ' + v.clase).toLowerCase().includes(q);
  });
  if (!lista.length) return '<div class="vacio">' + (V().length ? 'Ningún vehículo con ese filtro.' : 'No hay vehículos. Tráelos del programa en «Programa (QR)» o añade uno.') + '</div>';
  return lista.map(tarjeta).join('');
}
function tarjeta(v) {
  const t = tipo(v.clase), fs = fallosAct(v.id), uk = ultKm(v.id), pr = prestamoDe('v', v.id);
  const partes = ['📍 ' + v.ubicacion, '2404: ' + (v.doc2404 === 'DENTRO DE LA CARPETA' ? 'carpeta' : v.doc2404.toLowerCase())];
  let itv = '';
  if (v.itv) { const d = difDias(v.itv, hoy()); partes.push('ITV ' + fmt(v.itv)); if (d < 0) itv = 'ITV CADUCADA'; else if (d <= 30) itv = 'ITV en ' + d + ' días'; }
  if (uk) partes.push(num(uk.km) + ' km');
  if (t.moto) { const ue = ultEngrase(v.id); partes.push(ue ? '⛓ engrase hace ' + difDias(hoy(), ue) + ' d' : '⛓ sin engrase'); }
  return '<div class="veh" data-veh="' + v.id + '" style="--c:' + h(t.color) + '"><div class="ico">' + icono(v.clase) + '</div><div class="crece">' +
    '<div class="nom">' + h(v.nombre) + ' <span class="tipo">' + h(v.clase) + '</span></div><div class="det">' + h(partes.join('  ·  ')) + '</div>' +
    (itv ? '<div class="fallo" style="color:var(--bad);font-weight:600">' + itv + '</div>' : '') +
    (pr ? '<div class="fallo" style="color:#7fa6ff">↗ Prestado a ' + h(pr.unidad) + (pr.prevista ? ' hasta ' + fmt(pr.prevista) : '') + '</div>' : '') +
    (fs.length ? '<div class="fallo" style="color:' + (v.estado === 'INOPERATIVO' ? 'var(--bad)' : 'var(--warn)') + '">' + h(fs.slice(0, 3).map(f => f.categoria + ': ' + f.descripcion).join(' · ')) + '</div>' : '') +
    '</div><div class="lado"><span class="est ' + estClase(v.estado) + '">' + h(v.estado === 'OPERATIVO CONDICIONAL' ? 'CONDICIONAL' : v.estado) + '</span>' + placa(v.matricula) + '</div></div>';
}

/* ---------------- hojas ---------------- */
function hoja(html, alCerrar) {
  cerrarHoja();
  const velo = document.createElement('div');
  velo.className = 'velo';
  velo.innerHTML = '<div class="hoja"><div class="asa"></div>' + html + '</div>';
  velo.addEventListener('click', e => { if (e.target === velo) { cerrarHoja(); if (alCerrar) alCerrar(); } });
  document.body.appendChild(velo);
  return velo.querySelector('.hoja');
}
function cerrarHoja() { S.ficha = null; document.querySelectorAll('.velo').forEach(v => { if (v._parar) v._parar(); v.remove(); }); }

/** Formulario genérico. campos: [{k, et, tipo:'texto'|'num'|'fecha'|'sel'|'opc'|'area', ops, v, req}] */
function formulario(titulo, campos, alAceptar, extra) {
  const hj = hoja('<h3>' + h(titulo) + '</h3>' + (extra || '') + '<form>' + campos.map(c => {
    const et = '<label class="et">' + h(c.et) + '</label>';
    const v = c.v === undefined || c.v === null ? '' : c.v;
    if (c.tipo === 'sel') return et + '<select class="campo" name="' + c.k + '">' + c.ops.map(o => { const [val, txt] = Array.isArray(o) ? o : [o, o]; return '<option value="' + h(val) + '"' + (String(val) === String(v) ? ' selected' : '') + '>' + h(txt) + '</option>'; }).join('') + '</select>';
    if (c.tipo === 'opc') return et + '<div class="opciones" data-k="' + c.k + '">' + c.ops.map(o => { const [val, txt, cl] = Array.isArray(o) ? o : [o, o, '']; return '<button type="button" data-val="' + h(val) + '" class="' + (cl || '') + (String(val) === String(v) ? ' on' : '') + '">' + h(txt) + '</button>'; }).join('') + '</div><input type="hidden" name="' + c.k + '" value="' + h(v) + '">';
    if (c.tipo === 'area') return et + '<textarea class="campo" name="' + c.k + '">' + h(v) + '</textarea>';
    return et + '<input class="campo" name="' + c.k + '" type="' + ({ num: 'number', fecha: 'date' }[c.tipo] || 'text') + '"' + (c.tipo === 'num' ? ' inputmode="numeric"' : '') + ' value="' + h(v) + '"' + (c.req ? ' required' : '') + '>';
  }).join('') + '<div class="acciones"><button type="button" class="b sec" data-cerrar>Cancelar</button><button class="b azul">Guardar</button></div></form>');
  hj.querySelectorAll('.opciones').forEach(g => g.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    hj.querySelector('input[name="' + g.dataset.k + '"]').value = b.dataset.val;
    hj.dispatchEvent(new CustomEvent('cambio', { detail: { k: g.dataset.k, v: b.dataset.val } }));
  }));
  hj.querySelector('[data-cerrar]').onclick = cerrarHoja;
  hj.querySelector('form').onsubmit = async ev => {
    ev.preventDefault();
    const btn = ev.target.querySelector('.b.azul'); btn.disabled = true;
    try { await alAceptar(Object.fromEntries(new FormData(ev.target)), hj); } catch (e) {} finally { btn.disabled = false; }
  };
  return hj;
}

/* ---------------- ficha de vehículo ---------------- */
function ficha(id, pes, refresco) {
  const v = veh(id); if (!v) return;
  const alto = refresco ? (document.querySelector('.hoja') || {}).scrollTop : 0;
  const t = tipo(v.clase);
  pes = pes || 'estado';
  const pr = prestamoDe('v', id);
  const segm = [['estado', 'Estado'], ['fallos', 'Fallos'], ['km', 'Km'], ['mant', 'Mantenim.'], ['dot', 'Dotación'], ['hist', 'Historial']];
  let c = '<div class="fila"><div class="ico" style="width:96px;height:58px;display:flex;align-items:center;justify-content:center">' + icono(v.clase) + '</div><div class="crece"><h3>' + h(v.nombre) + '</h3><span class="tipo" style="--c:' + h(t.color) + '">' + h(v.clase) + '</span></div>' +
    '<div class="lado" style="display:flex;flex-direction:column;align-items:flex-end;gap:7px"><span class="est ' + estClase(v.estado) + '">' + h(v.estado) + '</span>' + placa(v.matricula) + '</div></div>' +
    '<div class="segm">' + segm.map(s => '<button data-s="' + s[0] + '" class="' + (s[0] === pes ? 'on' : '') + '">' + s[1] + (s[0] === 'fallos' && fallosAct(id).length ? ' · ' + fallosAct(id).length : '') + '</button>').join('') + '</div>';
  const ed = puedeEditar();
  if (pes === 'estado') {
    const uk = ultKm(id);
    c += '<div class="datos"><div class="dato"><small>Ubicación</small><b>' + h(v.ubicacion) + '</b></div><div class="dato"><small>2404</small><b>' + h(v.doc2404) + '</b></div>' +
      '<div class="dato"><small>Próxima ITV</small><b>' + (fmt(v.itv) || '—') + '</b></div><div class="dato"><small>Última ITV</small><b>' + (fmt(v.itvUltima) || '—') + '</b></div>' +
      '<div class="dato"><small>Kilómetros</small><b>' + (uk ? num(uk.km) + ' <span class="dim peq">(' + fmt(uk.fecha) + ')</span>' : '—') + '</b></div>' +
      '<div class="dato"><small>' + (t.moto ? 'Último engrase' : 'Departamento') + '</small><b>' + (t.moto ? (fmt(ultEngrase(id)) || '—') + ' <span class="dim peq">cada ' + (v.engraseDias || 15) + ' d</span>' : h(v.dep || '—')) + '</b></div></div>' +
      (pr ? '<div class="bloque" style="margin-top:12px"><h2>Prestado fuera</h2><div>' + h(pr.unidad) + (pr.responsable ? ' · ' + h(pr.responsable) : '') + '<div class="dim peq">Desde ' + fmt(pr.desde) + (pr.prevista ? ' · vuelve ' + fmt(pr.prevista) : '') + '</div></div></div>' : '') +
      (ed ? '<div class="acciones"><button class="b azul" data-f="estado">Cambiar estado / ubicación</button></div><div class="acciones" style="margin-top:8px"><button class="b sec" data-f="editar">Editar datos</button>' +
        (pr ? '<button class="b sec" data-f="devolver">Recibir de vuelta</button>' : '<button class="b sec" data-f="prestar">Prestar a otra unidad</button>') + '</div>' : '');
  } else if (pes === 'fallos') {
    const fs = S.d.fallos.filter(f => f.vehId === id).sort((a, b) => (!!a.resuelto - !!b.resuelto) || (a.fecha < b.fecha ? 1 : -1));
    c += (ed ? '<div class="acciones" style="margin-top:0"><button class="b sec" data-f="fallo">＋ Anotar fallo</button></div>' : '') + '<div class="bloque" style="margin-top:12px">' + (fs.length ? fs.map(f =>
      '<div class="lin"><span class="est ' + (f.categoria === 'GRAVE' ? 'INOPERATIVO' : 'CONDICIONAL') + '">' + h(f.categoria) + '</span><div class="crece"' + (f.resuelto ? ' style="opacity:.55;text-decoration:line-through"' : '') + '>' + h(f.descripcion) + '<div class="dim peq">' + fmt(f.fecha) + (f.usuario ? ' · ' + h(f.usuario) : '') + (f.resuelto ? ' · resuelto ' + fmt(f.resuelto) : '') + '</div></div>' +
      (ed ? '<button class="b mini sec" data-f="resolver" data-id="' + f.id + '">' + (f.resuelto ? 'Reabrir' : 'Resuelto') + '</button>' : '') + '</div>').join('') : '<div class="vacio">Sin fallos anotados</div>') + '</div>';
  } else if (pes === 'km') {
    const l = lecturas(id).slice().reverse();
    c += (ed ? '<div class="acciones" style="margin-top:0"><button class="b sec" data-f="km">＋ Anotar kilómetros</button></div>' : '') + '<div class="bloque" style="margin-top:12px">' + (l.length ? l.map((k, i) => {
      const ant = l[i + 1];
      return '<div class="lin"><div class="crece">' + fmt(k.fecha) + (k.auto === '1' ? ' <span class="dim peq">(sin moverse +1)</span>' : '') + '<div class="dim peq">' + h(k.usuario || '') + '</div></div><b>' + num(k.km) + ' km</b>' + (ant ? '<span class="dim peq" style="width:64px;text-align:right">+' + num(Math.max(0, k.km - ant.km)) + '</span>' : '<span style="width:64px"></span>') + '</div>';
    }).join('') : '<div class="vacio">Sin lecturas</div>') + '</div>';
  } else if (pes === 'mant') {
    const ms = mantDe(id);
    c += (ed ? '<div class="acciones" style="margin-top:0"><button class="b sec" data-f="mant">＋ Anotar mantenimiento</button>' + (t.moto ? '<button class="b sec" data-f="engrase">⛓ Engrasado hoy</button>' : '') + '</div>' : '') +
      '<div class="bloque" style="margin-top:12px">' + (ms.length ? ms.map(m => '<div class="lin"><div class="crece"><b>' + h(m.tipo) + '</b> <span class="dim peq">' + fmt(m.fecha) + (m.km ? ' · ' + num(m.km) + ' km' : '') + '</span>' + (m.descripcion ? '<div class="peq">' + h(m.descripcion) + '</div>' : '') + '<div class="dim peq">' + h(m.usuario || '') + '</div></div>' +
        (ed ? '<button class="b mini mal" data-f="mantBorrar" data-id="' + m.id + '">Borrar</button>' : '') + '</div>').join('') : '<div class="vacio">Sin mantenimientos</div>') + '</div>';
  } else if (pes === 'dot') {
    const ds = S.d.dotacion.filter(d => d.vehId === id).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    c += (ed ? '<div class="acciones" style="margin-top:0"><button class="b sec" data-f="dot">＋ Añadir a la dotación</button></div>' : '') + '<div class="bloque" style="margin-top:12px">' + (ds.length ? ds.map(d =>
      '<div class="lin"><div class="crece">' + h(d.nombre) + (d.nota ? '<div class="dim peq">' + h(d.nota) + '</div>' : '') + '</div><b>× ' + h(d.cantidad) + '</b>' + (ed ? '<button class="b mini sec" data-f="dotEdit" data-id="' + d.id + '">✎</button>' : '') + '</div>').join('') : '<div class="vacio">Sin dotación anotada</div>') + '</div>';
  } else {
    const hs = S.d.hist.filter(x => x.vehId === id).slice().reverse();
    c += '<div class="bloque">' + (hs.length ? hs.map(x => '<div class="lin"><div class="crece peq">' + h(x.texto) + '<div class="dim">' + fmt(x.fecha) + ' ' + x.fecha.slice(11, 16) + ' · ' + h(x.usuario) + '</div></div></div>').join('') : '<div class="vacio">Sin historial en la web</div>') + '</div>';
  }
  c += '<div class="acciones"><button class="b sec" data-cerrar>Cerrar</button></div>';
  const hj = hoja(c, () => pintar());
  S.ficha = [id, pes];
  if (refresco) { hj.style.animation = 'none'; hj.scrollTop = alto || 0; }
  hj.querySelector('[data-cerrar]').onclick = () => { cerrarHoja(); pintar(); };
  hj.querySelector('.segm').onclick = e => { const b = e.target.closest('button'); if (b) ficha(id, b.dataset.s); };
  hj.addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    const F = {
      estado: () => formEstado(v), editar: () => formVeh(v), prestar: () => formPrestar('v', id), devolver: () => devolver(pr.id, id),
      fallo: () => formFallo(v), resolver: () => {
        alMomento('falloResolver', { id: b.dataset.id }, d => d.fallos.forEach(x => { if (x.id === b.dataset.id) x.resuelto = x.resuelto ? '' : d.hoy; }));
        ficha(id, 'fallos', true);
        if (!fallosAct(id).length && veh(id).estado !== 'OPERATIVO') brindis('No quedan fallos: si ya está bien, cámbialo a OPERATIVO');
      },
      km: () => formKm(v), mant: () => formMant(v), engrase: () => { anotarMant({ vehId: id, tipo: 'Engrase de cadena', fecha: hoy() }); brindis('Engrase anotado'); ficha(id, 'mant', true); },
      mantBorrar: () => { if (confirm('¿Borrar este mantenimiento?')) { alMomento('mantBorrar', { id: b.dataset.id }, d => { d.mant = d.mant.filter(x => x.id !== b.dataset.id); }); ficha(id, 'mant', true); } },
      dot: () => formDot(v), dotEdit: () => formDot(v, S.d.dotacion.find(d => d.id === b.dataset.id))
    };
    if (F[b.dataset.f]) F[b.dataset.f]();
  });
}

/* Cada cambio, tal como quedará en pantalla mientras se guarda */
const nuevoFallo = (d, tmp, vehId, f) => d.fallos.push({ id: tmp, vehId: vehId, categoria: f.categoria, descripcion: f.descripcion, fecha: d.hoy, resuelto: '', usuario: d.yo.nombre });
function anotarMant(o) {
  const tmp = idTmp();
  alMomento('mant', o, d => {
    d.mant.push({ id: tmp, vehId: o.vehId, fecha: o.fecha || d.hoy, tipo: o.tipo, km: o.km || '', descripcion: o.descripcion || '', usuario: d.yo.nombre });
    const v = d.vehiculos.find(x => x.id === o.vehId);
    if (v && o.tipo === 'ITV pasada') { v.itvUltima = o.fecha || d.hoy; v.itv = o.itvProxima || v.itv; }
  });
}
function anotarKm(lecturas) {
  alMomento('km', { lecturas: lecturas }, d => lecturas.forEach(l => {
    d.km = d.km.filter(k => !(k.vehId === l.vehId && k.fecha === l.fecha));
    d.km.push({ vehId: l.vehId, fecha: l.fecha, km: String(l.km), auto: l.auto ? '1' : '0', usuario: d.yo.nombre });
  }));
}

function formEstado(v) {
  const cl = { OPERATIVO: 'ok', 'OPERATIVO CONDICIONAL': 'warn', INOPERATIVO: 'bad' };
  const extra = '<div class="dim peq">Si no está OPERATIVO hay que anotar el fallo (leve o grave).</div>';
  const hj = formulario('Estado de ' + v.nombre, [
    { k: 'estado', et: 'Estado (como la ITV)', tipo: 'opc', ops: ESTADOS.map(e => [e, e, cl[e]]), v: v.estado },
    { k: 'ubicacion', et: 'Dónde está', tipo: 'opc', ops: UBICACIONES, v: v.ubicacion },
    { k: 'doc2404', et: 'Dónde está el 2404', tipo: 'opc', ops: DOC2404, v: v.doc2404 },
    { k: 'categoria', et: 'Fallo nuevo (opcional si ya hay fallos)', tipo: 'opc', ops: [['LEVE', 'LEVE', 'warn'], ['GRAVE', 'GRAVE', 'bad']], v: 'LEVE' },
    { k: 'descripcion', et: 'Descripción del fallo', tipo: 'texto', v: '' }
  ], async f => {
    const fallos = f.descripcion.trim() ? [{ categoria: f.categoria, descripcion: f.descripcion }] : [];
    if (f.estado !== 'OPERATIVO' && !fallos.length && !fallosAct(v.id).length) { brindis('Describe el fallo', true); throw 0; }
    const tmp = idTmp();
    alMomento('estado', { id: v.id, estado: f.estado, ubicacion: f.ubicacion, doc2404: f.doc2404, fallos: fallos }, d => {
      const x = d.vehiculos.find(y => y.id === v.id);
      if (x) { x.estado = f.estado; x.ubicacion = f.ubicacion; x.doc2404 = f.doc2404; }
      fallos.forEach(y => nuevoFallo(d, tmp, v.id, y));
    });
    brindis('Guardado'); ficha(v.id);
  }, extra);
  const act = fallosAct(v.id);
  if (act.length) hj.querySelector('.dim').insertAdjacentHTML('afterend', '<div class="peq" style="margin-top:6px;color:var(--warn)">Fallos abiertos: ' + h(act.map(x => x.descripcion).join('; ')) + '</div>');
}
function formVeh(v) {
  const ops = tipos().map(t => t.nombre);
  if (v && !ops.includes(v.clase)) ops.push(v.clase);
  formulario(v ? 'Editar ' + v.nombre : 'Nuevo vehículo', [
    { k: 'clase', et: 'Tipo', tipo: 'sel', ops: ops, v: v ? v.clase : ops[0] },
    { k: 'nombre', et: 'Nombre (vacío = el del tipo)', v: v ? v.nombre : '' },
    { k: 'matricula', et: 'Matrícula', v: v ? v.matricula : '' },
    { k: 'itv', et: 'Próxima ITV', tipo: 'fecha', v: v ? v.itv : '' },
    { k: 'itvUltima', et: 'Última ITV pasada', tipo: 'fecha', v: v ? v.itvUltima : '' },
    { k: 'engraseDias', et: 'Motos: días entre engrases de cadena', tipo: 'num', v: v ? v.engraseDias || 15 : 15 }
  ].concat(v ? [] : [{ k: 'km', et: 'Kilómetros actuales (opcional)', tipo: 'num' }]), async f => {
    if (!f.nombre) f.nombre = f.clase.charAt(0) + f.clase.slice(1).toLowerCase();
    const r = await api('guardarVehiculo', Object.assign({ id: v ? v.id : '' }, f));
    brindis(v ? 'Guardado' : 'Vehículo añadido'); ficha(r.resultado.id);
  }, v ? '<div class="acciones" style="margin-top:6px"><button type="button" class="b mal" id="baja">Dar de baja</button></div>' : '');
  const b = document.getElementById('baja');
  if (b) b.onclick = () => { if (confirm('¿Dar de baja ' + v.nombre + '? Dejará de salir en la lista.')) api('bajaVehiculo', { id: v.id }).then(() => { cerrarHoja(); pintar(); }).catch(() => {}); };
}
function formFallo(v) {
  formulario('Fallo de ' + v.nombre, [
    { k: 'categoria', et: 'Categoría', tipo: 'opc', ops: [['LEVE', 'LEVE', 'warn'], ['GRAVE', 'GRAVE', 'bad']], v: 'LEVE' },
    { k: 'descripcion', et: 'Qué le pasa', tipo: 'area', req: true }
  ], async f => {
    if (!f.descripcion.trim()) { brindis('Describe el fallo', true); throw 0; }
    const tmp = idTmp();
    alMomento('falloNuevo', { vehId: v.id, categoria: f.categoria, descripcion: f.descripcion }, d => nuevoFallo(d, tmp, v.id, f));
    brindis('Fallo anotado'); ficha(v.id, 'fallos'); });
}
function formKm(v) {
  const uk = ultKm(v.id);
  formulario('Kilómetros de ' + v.nombre, [
    { k: 'fecha', et: 'Fecha', tipo: 'fecha', v: hoy() },
    { k: 'km', et: 'Kilómetros' + (uk ? ' (último: ' + num(uk.km) + ')' : ''), tipo: 'num', req: true }
  ], async f => {
    if (uk && +f.km < +uk.km && !confirm('Son menos km que la última lectura. ¿Guardar igualmente?')) throw 0;
    anotarKm([{ vehId: v.id, fecha: f.fecha || hoy(), km: f.km }]); brindis('Kilómetros guardados'); ficha(v.id, 'km');
  });
}
function formMant(v) {
  const uk = ultKm(v.id);
  const hj = formulario('Mantenimiento de ' + v.nombre, [
    { k: 'tipo', et: 'Tipo', tipo: 'sel', ops: MANT_TIPOS, v: 'Mantenimiento' },
    { k: 'fecha', et: 'Fecha', tipo: 'fecha', v: hoy() },
    { k: 'km', et: 'Kilómetros', tipo: 'num', v: uk ? uk.km : '' },
    { k: 'descripcion', et: 'Qué se ha hecho', tipo: 'area' },
    { k: 'itvProxima', et: 'Si es ITV: próxima ITV', tipo: 'fecha' }
  ], async f => { anotarMant(Object.assign({ vehId: v.id }, f)); brindis('Anotado'); ficha(v.id, 'mant'); });
  return hj;
}
function formDot(v, d) {
  formulario(d ? 'Editar dotación' : 'Dotación de ' + v.nombre, [
    { k: 'nombre', et: 'Material (botiquín, extintor, triángulos…)', v: d ? d.nombre : '', req: true },
    { k: 'cantidad', et: 'Cantidad', tipo: 'num', v: d ? d.cantidad : 1 },
    { k: 'nota', et: 'Nota', v: d ? d.nota : '' }
  ], async f => {
    const tmp = idTmp(), n = { nombre: f.nombre, cantidad: f.cantidad || '1', nota: f.nota };
    alMomento('dotacion', Object.assign({ id: d ? d.id : '', vehId: v.id }, f), x => {
      if (d) x.dotacion.forEach(y => { if (y.id === d.id) Object.assign(y, n); });
      else x.dotacion.push(Object.assign({ id: tmp, vehId: v.id }, n));
    });
    ficha(v.id, 'dot');
  },
  d ? '<div class="acciones" style="margin-top:6px"><button type="button" class="b mal" id="quitarDot">Quitar de la dotación</button></div>' : '');
  const b = document.getElementById('quitarDot');
  if (b) b.onclick = () => { alMomento('dotacionBorrar', { id: d.id }, x => { x.dotacion = x.dotacion.filter(y => y.id !== d.id); }); ficha(v.id, 'dot'); };
}

/* ---------------- km del miércoles ---------------- */
function vKm() {
  const mie = S.kmFecha || miercolesDe(hoy());
  const ultimo = aFecha(sumaDias(mie, 7)).getMonth() !== aFecha(mie).getMonth();
  const ed = puedeEditar();
  const vs = ordenados();
  return '<div class="bloque"><div class="fila"><div class="crece"><label class="et" style="margin-top:0">Miércoles de la lectura</label><input id="kmFecha" class="campo" type="date" value="' + mie + '"></div></div>' +
    (ultimo ? '<div class="peq" style="color:var(--warn);margin-top:8px">Último miércoles del mes: con esta lectura sale el total mensual.</div>' : '') +
    '<div class="dim peq" style="margin-top:8px">Si un vehículo no se ha movido, pulsa «+1» (como en el programa).</div></div>' +
    '<div class="bloque">' + (vs.length ? vs.map(v => {
      const ya = S.d.km.find(k => k.vehId === v.id && k.fecha === mie), ant = kmAntes(v.id, mie);
      return '<div class="km"><div><b>' + h(v.nombre) + '</b> <span class="dim peq" style="white-space:nowrap">' + h(v.matricula) + '</span><div class="dim peq">' + (ant ? 'Anterior: ' + num(ant.km) + ' (' + fmt(ant.fecha) + ')' : 'Sin lecturas anteriores') + (ya ? ' · <span class="hecho">✓ ' + num(ya.km) + '</span>' : '') + '</div></div>' +
        '<input class="campo" data-v="' + v.id + '" inputmode="numeric" type="number" value="' + (ya ? ya.km : '') + '"' + (ed ? '' : ' disabled') + '>' +
        (ed && ant ? '<button class="redondo" data-acc="mas1" data-v="' + v.id + '" title="No se ha movido">+1</button>' : '<span></span>') + '</div>';
    }).join('') : '<div class="vacio">No hay vehículos</div>') + '</div>' +
    (ed && vs.length ? '<div class="acciones"><button class="b azul" data-acc="guardarKm">Guardar kilómetros</button></div>' : '');
}
document.addEventListener('change', e => { if (e.target.id === 'kmFecha') { S.kmFecha = e.target.value; pintar(); } });
function guardarKm() {
  const fecha = document.getElementById('kmFecha').value || miercolesDe(hoy());
  const lect = [], raros = [];
  document.querySelectorAll('.km input[data-v]').forEach(i => {
    if (i.value === '') return;
    const ya = S.d.km.find(k => k.vehId === i.dataset.v && k.fecha === fecha);
    if (ya && +ya.km === +i.value) return;
    const ant = kmAntes(i.dataset.v, fecha);
    if (ant && +i.value < +ant.km) raros.push(veh(i.dataset.v).nombre);
    lect.push({ vehId: i.dataset.v, fecha: fecha, km: i.value, auto: i.dataset.auto === '1' });
  });
  if (!lect.length) return brindis('No hay kilómetros nuevos que guardar');
  if (raros.length && !confirm('Menos km que la lectura anterior en: ' + raros.join(', ') + '. ¿Guardar igualmente?')) return;
  anotarKm(lect); pintar(); brindis(lect.length + ' lectura(s) guardadas');
}

/* ---------------- material ---------------- */
function vMaterial() {
  const q = (S.buscaMat || '').toLowerCase();
  const ms = S.d.material.filter(m => !q || (m.nombre + ' ' + m.codigo + ' ' + m.tipo + ' ' + m.asignado).toLowerCase().includes(q))
    .sort((a, b) => a.tipo.localeCompare(b.tipo) || a.nombre.localeCompare(b.nombre, 'es', { numeric: true }));
  const grupos = {};
  ms.forEach(m => { (grupos[m.tipo || 'MATERIAL'] = grupos[m.tipo || 'MATERIAL'] || []).push(m); });
  return '<div class="dim peq" style="margin:-8px 0 12px">Material del departamento' + (S.d.dep ? ' ' + h(S.d.dep) : '') + ' (sin contar los vehículos).</div>' +
    '<input class="buscar" id="buscaMat" placeholder="Buscar material…" value="' + h(S.buscaMat || '') + '">' +
    (puedeEditar() ? '<div class="acciones" style="margin:4px 0 12px"><button class="b sec" data-acc="nuevoMat">＋ Nuevo material</button></div>' : '') +
    (ms.length ? Object.keys(grupos).map(g => '<div class="bloque"><h2>' + h(g) + ' <span class="der dim">' + grupos[g].length + '</span></h2>' + grupos[g].map(m => {
      const pr = prestamoDe('x', m.id);
      return '<div class="lin"><div class="crece"><b>' + h(m.nombre) + '</b>' + (m.codigo ? ' <span class="dim peq">' + h(m.codigo) + '</span>' : '') +
        (m.asignado ? '<div class="peq" style="color:#7fa6ff">Lo tiene: ' + h(m.asignado) + '</div>' : '') + (pr ? '<div class="peq" style="color:var(--warn)">↗ Prestado a ' + h(pr.unidad) + '</div>' : '') +
        (m.nota ? '<div class="dim peq">' + h(m.nota) + '</div>' : '') + '</div>' +
        (puedeEditar() ? (pr ? '<button class="b mini sec" data-acc="devolver" data-id="' + pr.id + '">Recibir</button>' : '<button class="b mini sec" data-acc="prestarMat" data-id="' + m.id + '">Prestar</button>') + '<button class="b mini sec" data-acc="editMat" data-id="' + m.id + '">✎</button>' : '') + '</div>';
    }).join('') + '</div>').join('') : '<div class="vacio">No hay material. Tráelo del programa o añádelo.</div>');
}
raiz.addEventListener('input', e => {
  if (e.target.id === 'buscaMat') { S.buscaMat = e.target.value; const p = e.target.selectionStart; pintar(); const i = document.getElementById('buscaMat'); i.focus(); i.setSelectionRange(p, p); }
});
function formMat(m) {
  formulario(m ? 'Editar material' : 'Nuevo material', [
    { k: 'nombre', et: 'Nombre', v: m ? m.nombre : '', req: true },
    { k: 'codigo', et: 'Código / nº de serie', v: m ? m.codigo : '' },
    { k: 'tipo', et: 'Tipo', tipo: 'sel', ops: ['MATERIAL', 'ARMAMENTO', 'PERROS'], v: m ? m.tipo : 'MATERIAL' },
    { k: 'nota', et: 'Nota', tipo: 'area', v: m ? m.nota : '' }
  ], async f => {
    const tmp = idTmp();
    alMomento('material', Object.assign({ id: m ? m.id : '' }, f), d => {
      if (m) d.material.forEach(x => { if (x.id === m.id) Object.assign(x, f); });
      else d.material.push(Object.assign({ id: tmp, asignado: '', activo: '1' }, f));
    });
    cerrarHoja(); pintar(); brindis('Guardado'); },
  m ? '<div class="acciones" style="margin-top:6px"><button type="button" class="b mal" id="bajaMat">Dar de baja</button></div>' + (m.asignado ? '<div class="dim peq" style="margin-top:8px">La asignación a una persona se cambia en el programa.</div>' : '') : '');
  const b = document.getElementById('bajaMat');
  if (b) b.onclick = () => { if (confirm('¿Dar de baja ' + m.nombre + '?')) { alMomento('materialBaja', { id: m.id }, d => { d.material = d.material.filter(x => x.id !== m.id); }); cerrarHoja(); pintar(); } };
}

/* ---------------- préstamos ---------------- */
function vPrestamos() {
  const act = S.d.prestamos.filter(p => !p.hasta).sort((a, b) => a.unidad.localeCompare(b.unidad) || (a.desde < b.desde ? -1 : 1));
  const dev = S.d.prestamos.filter(p => p.hasta).sort((a, b) => a.hasta < b.hasta ? 1 : -1).slice(0, 20);
  const fila = p => '<div class="lin"><div class="crece"><b>' + h(nombreRef(p)) + '</b> <span class="dim peq">' + (p.clase === 'v' ? 'vehículo' : 'material') + '</span>' +
    '<div class="peq">' + h(p.unidad) + (p.responsable ? ' · ' + h(p.responsable) : '') + '</div><div class="dim peq">Desde ' + fmt(p.desde) + (p.prevista ? ' · vuelve ' + fmt(p.prevista) : '') + (p.hasta ? ' · devuelto ' + fmt(p.hasta) : '') + '</div></div>' +
    (!p.hasta && p.prevista && p.prevista < hoy() ? '<span class="est CONDICIONAL">RETRASO</span>' : '') +
    (!p.hasta && puedeEditar() ? '<button class="b mini sec" data-acc="devolver" data-id="' + p.id + '">Recibir</button>' : '') + '</div>';
  return (puedeEditar() ? '<div class="acciones" style="margin:0 0 12px"><button class="b sec" data-acc="nuevoPrest">＋ Prestar vehículo o material</button></div>' : '') +
    '<div class="bloque"><h2>Fuera de la sección <span class="der dim">' + act.length + '</span></h2>' + (act.length ? act.map(fila).join('') : '<div class="vacio">Nada prestado</div>') + '</div>' +
    (dev.length ? '<div class="bloque"><h2>Devueltos</h2>' + dev.map(fila).join('') + '</div>' : '');
}
function elegirParaPrestar() {
  const ops = ordenados().filter(v => !prestamoDe('v', v.id)).map(v => ['v:' + v.id, '🚙 ' + v.nombre + ' ' + v.matricula])
    .concat(S.d.material.filter(m => !prestamoDe('x', m.id)).map(m => ['x:' + m.id, '📦 ' + m.nombre + (m.codigo ? ' ' + m.codigo : '')]));
  if (!ops.length) return brindis('No hay nada que prestar', true);
  formulario('¿Qué se presta?', [{ k: 'que', et: 'Vehículo o material', tipo: 'sel', ops: ops }], async f => { const [c, id] = f.que.split(':'); formPrestar(c, id); });
}
function formPrestar(clase, id) {
  const unidades = [...new Set(S.d.prestamos.map(p => p.unidad))];
  formulario('Prestar ' + nombreRef({ clase: clase, refId: id }), [
    { k: 'unidad', et: 'Unidad' + (unidades.length ? ' (antes: ' + unidades.slice(0, 4).join(', ') + ')' : ''), req: true },
    { k: 'responsable', et: 'Responsable que lo recibe' },
    { k: 'desde', et: 'Desde', tipo: 'fecha', v: hoy() },
    { k: 'prevista', et: 'Devolución prevista', tipo: 'fecha' },
    { k: 'nota', et: 'Nota', tipo: 'area' }
  ], async f => {
    const tmp = idTmp();
    alMomento('prestar', Object.assign({ clase: clase, refId: id }, f), d => d.prestamos.push({ id: tmp, clase: clase, refId: id, unidad: f.unidad.trim().toUpperCase(),
      responsable: f.responsable, desde: f.desde || d.hoy, prevista: f.prevista, hasta: '', nota: f.nota, usuario: d.yo.nombre }));
    cerrarHoja(); pintar(); brindis('Préstamo anotado'); });
}
function devolver(id, vehId) {
  if (id.startsWith('tmp')) return brindis('Guardando… prueba en un segundo');
  if (!confirm('¿Lo han devuelto hoy?')) return;
  alMomento('devolver', { id: id }, d => d.prestamos.forEach(p => { if (p.id === id) p.hasta = d.hoy; }));
  brindis('Recibido'); if (vehId) ficha(vehId); else pintar();
}

/* ---------------- informes ---------------- */
function kmPeriodo(id, d1, d2) {
  const l = lecturas(id);
  const fin = l.filter(k => k.fecha <= d2).pop();
  let ini = l.filter(k => k.fecha < d1).pop() || l.find(k => k.fecha >= d1 && k.fecha <= d2);
  if (!fin || !ini) return [null, null, 0];
  return [+ini.km, +fin.km, Math.max(0, fin.km - ini.km)];
}
function vInformes() {
  const t = S.inf || 'estado';
  let html = '<div class="filtros no-imprimir"><button class="chip ' + (t === 'estado' ? 'on' : '') + '" data-acc="informe" data-t="estado">Estado actual</button><button class="chip ' + (t === 'mes' ? 'on' : '') + '" data-acc="informe" data-t="mes">Kilómetros del mes</button>' +
    '<button class="chip" data-acc="imprimir">🖨 Imprimir / PDF</button></div>';
  const vs = ordenados();
  if (t === 'estado') {
    let sec = null;
    html += '<div class="bloque"><h2>Estado de vehículos · ' + fmt(hoy()) + '</h2><div class="scroll-x"><table class="tabla"><tr><th>VEHÍCULO</th><th>MATRÍCULA</th><th>ESTADO</th><th>UBICACIÓN</th><th>2404</th><th>KM</th><th>PRÓX. ITV</th></tr>' +
      vs.map(v => { const uk = ultKm(v.id); const s = v.clase !== sec ? '<tr class="sec"><td colspan="7">' + h(sec = v.clase) + '</td></tr>' : '';
        return s + '<tr><td>' + h(v.nombre) + '</td><td>' + h(v.matricula || '-') + '</td><td style="color:' + colEstado(v.estado) + '">' + h(v.estado) + '</td><td>' + h(v.ubicacion) + '</td><td>' + h(v.doc2404) + '</td><td>' + (uk ? num(uk.km) : '-') + '</td><td>' + (fmt(v.itv) || '-') + '</td></tr>'; }).join('') + '</table></div>';
    const notas = vs.filter(v => fallosAct(v.id).length).map(v => v.nombre + ': ' + fallosAct(v.id).map(f => f.categoria + ' ' + f.descripcion).join('; '));
    html += '<p class="peq">' + ESTADOS.map(e => e + ': ' + vs.filter(v => v.estado === e).length).join(' · ') + '</p>' + (notas.length ? '<p class="peq dim">' + notas.map(h).join('<br>') + '</p>' : '') + '</div>';
  } else {
    const d = aFecha(hoy()); const sel = S.infMes || (d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'));
    const [y, m] = sel.split('-').map(Number);
    const d1 = sel + '-01', d2 = finMes(y, m);
    let total = 0, sec = null;
    const filas = vs.map(v => {
      const [a, b, k] = kmPeriodo(v.id, d1, d2), rem = tipo(v.clase).remolque;
      if (!rem) total += k;
      const s = v.clase !== sec ? '<tr class="sec"><td colspan="6">' + h(sec = v.clase) + (rem ? ' (no cuentan en el total)' : '') + '</td></tr>' : '';
      return s + '<tr><td>' + h(v.nombre) + '</td><td>' + h(v.matricula || '-') + '</td><td style="color:' + colEstado(v.estado) + '">' + h(v.estado) + '</td><td>' + (a === null ? '-' : num(a)) + '</td><td>' + (b === null ? '-' : num(b)) + '</td><td><b>' + num(k) + '</b></td></tr>';
    }).join('');
    html += '<div class="bloque"><div class="fila no-imprimir" style="margin-bottom:10px"><input type="month" id="infMes" class="campo" value="' + sel + '" style="max-width:220px"></div><h2>Informe vehículos · ' + MESES[m - 1] + ' ' + y + '</h2>' +
      '<div class="scroll-x"><table class="tabla"><tr><th>VEHÍCULO</th><th>MATRÍCULA</th><th>ESTADO</th><th>KM INICIO</th><th>KM FIN</th><th>KM MES</th></tr>' + filas + '</table></div>' +
      '<p><b>TOTAL KM (sin remolques): ' + num(total) + '</b></p><p class="dim peq">Del ' + fmt(d1) + ' al ' + fmt(d2) + ' · con las lecturas de los miércoles</p></div>';
  }
  return html;
}
document.addEventListener('change', e => { if (e.target.id === 'infMes') { S.infMes = e.target.value; pintar(); } });

/* ---------------- más ---------------- */
function vMas() {
  return '<div class="bloque">' + PEST.filter(p => ['prestamos', 'informes', 'sync', 'cuenta'].includes(p[0]) || (p[0] === 'usuarios' && esAdmin()))
    .map(p => '<div class="lin" data-pest="' + p[0] + '" style="cursor:pointer;padding:14px 0"><span class="redondo">' + ICON[p[0]] + '</span><div class="crece"><b>' + h(p[1]) + '</b></div><span class="dim">›</span></div>').join('') + '</div>';
}

/* ---------------- intercambio con el programa (QR) ---------------- */
function vSync() {
  const ed = puedeEditar();
  return '<div class="bloque"><h2>Del programa a la web</h2><p class="peq dim" style="margin-top:0">En el programa: Inventario › Control de vehículos › «📲 Enviar a la web». Lee aquí los códigos que salen en la pantalla del PC.</p>' +
    (S.d.ultimaRecepcion ? '<p class="peq">Última vez: ' + fmt(S.d.ultimaRecepcion) + ' ' + S.d.ultimaRecepcion.slice(11, 16) + '</p>' : '') +
    (ed ? '<div class="acciones"><button class="b azul" data-acc="recibir">Recibir del programa</button></div>' : '<p class="peq">Solo los usuarios de vehículos pueden traer datos.</p>') + '</div>' +
    '<div class="bloque"><h2>De la web al programa</h2><p class="peq dim" style="margin-top:0">Saca los códigos con lo que se ha cambiado aquí. En el programa: «📥 Recibir de la web» y léelos con el lector de QR USB, o pasa el archivo .txt.</p>' +
    (S.d.ultimoEnvio ? '<p class="peq">Último envío: ' + fmt(S.d.ultimoEnvio) + ' ' + S.d.ultimoEnvio.slice(11, 16) + '</p>' : '') +
    '<div class="acciones"><button class="b azul" data-acc="enviar" data-todo="0">Enviar cambios</button><button class="b sec" data-acc="enviar" data-todo="1">Enviar todo</button></div></div>';
}

const RE_TROZO = /GSVEH(\d+) ([ZJ]) (\d+)\/(\d+) ([0-9a-f]{4}) ([A-Za-z0-9+/=_-]+)/g;
function b64aBytes(b) { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
function bytesAb64(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
async function flujo(bytes, Clase) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Clase('deflate'))).arrayBuffer()); }

/** Junta los trozos leídos. Devuelve {lote, n, t:{k:dat}, modo} del lote más completo. */
function trozos(texto, acum) {
  acum = acum || {};
  let m; RE_TROZO.lastIndex = 0;
  while ((m = RE_TROZO.exec(texto))) {
    const L = acum[m[5]] = acum[m[5]] || { n: +m[4], modo: m[2], t: {} };
    L.t[+m[3]] = m[6];
  }
  return acum;
}
function mejorLote(acum) { return Object.values(acum).sort((a, b) => (Object.keys(b.t).length === b.n) - (Object.keys(a.t).length === a.n) || Object.keys(b.t).length - Object.keys(a.t).length)[0]; }
async function decodificar(L) {
  let b = ''; for (let i = 1; i <= L.n; i++) b += L.t[i];
  let bytes = b64aBytes(b);
  if (L.modo === 'Z') {
    if (!window.DecompressionStream) throw new Error('Este navegador es antiguo y no puede leer estos códigos. Actualiza el móvil o usa otro navegador.');
    bytes = await flujo(bytes, DecompressionStream);
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function codificar(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let modo = 'J', datos = bytes;
  if (window.CompressionStream) { try { datos = await flujo(bytes, CompressionStream); modo = 'Z'; } catch (e) { datos = bytes; } }
  const b = bytesAb64(datos), T = 450, n = Math.max(1, Math.ceil(b.length / T));
  const lote = Math.floor(Math.random() * 65536).toString(16).padStart(4, '0');
  const out = [];
  for (let k = 0; k < n; k++) out.push('GSVEH1 ' + modo + ' ' + (k + 1) + '/' + n + ' ' + lote + ' ' + b.slice(k * T, (k + 1) * T));
  return out;
}

function recibir() {
  const acum = {};
  const hj = hoja('<h3>Recibir del programa</h3><p class="dim peq">Apunta al código de la pantalla del PC. Si hay varios, pasa al siguiente en el PC cuando se marque.</p>' +
    '<div class="camara"><video playsinline muted></video><div class="marco"></div></div><div class="progreso" id="prog"></div><p class="peq" id="msgQR" style="text-align:center"></p>' +
    '<div class="acciones"><label class="b sec" style="text-align:center">📷 Hacer foto<input type="file" accept="image/*" capture="environment" id="fotoQR" hidden></label>' +
    '<label class="b sec" style="text-align:center">📂 Abrir archivo<input type="file" accept=".txt,.json,text/plain" id="archQR" hidden></label></div>' +
    '<div class="acciones"><button class="b sec" data-cerrar>Cancelar</button></div>');
  const video = hj.querySelector('video'), cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  let stream = null, vivo = true, hecho = false;
  const parar = () => { vivo = false; if (stream) stream.getTracks().forEach(t => t.stop()); };
  hj.parentNode._parar = parar;
  hj.querySelector('[data-cerrar]').onclick = cerrarHoja;
  const msg = t => { hj.querySelector('#msgQR').textContent = t; };
  const progreso = () => {
    const L = mejorLote(acum); if (!L) return;
    hj.querySelector('#prog').innerHTML = Array.from({ length: L.n }, (_, i) => '<i class="' + (L.t[i + 1] ? 'si' : '') + '"></i>').join('');
    msg('Leídos ' + Object.keys(L.t).length + ' de ' + L.n);
    if (Object.keys(L.t).length === L.n && !hecho) { hecho = true; parar(); terminar(L); }
  };
  const leerTexto = t => { if (/^ESTADO DE VEH/.test(t.trim())) { hecho = true; parar(); return terminarObj(deEstado(t)); } if (/^INVENTARIO ·/.test(t.trim())) { hecho = true; parar(); return terminarObj(deInventario(t)); } trozos(t, acum); if (!mejorLote(acum)) { if (t.trim().startsWith('{')) { try { hecho = true; parar(); terminarObj(JSON.parse(t)); } catch (e) { msg('Archivo no válido'); } } else msg('Ese código no es del programa'); return; } progreso(); };
  const leerImagen = (src, w, hh) => { cv.width = w; cv.height = hh; cx.drawImage(src, 0, 0, w, hh); const r = jsQR(cx.getImageData(0, 0, w, hh).data, w, hh, { inversionAttempts: 'dontInvert' }); return r && r.data; };
  async function terminar(L) { try { terminarObj(await decodificar(L)); } catch (e) { msg(e.message); } }
  async function terminarObj(d) {
    if (d.f !== 'GSVEH') return msg('Esos datos no son del programa');
    if (d.o !== 'app') return msg('Esos códigos los ha sacado la web, no el programa');
    if (d.parcial && !confirm(((d.X || []).length || !(d.K || []).length ? 'Este es el QR de Inventario: trae los vehículos (nombre y matrícula) y el material, pero no estado, km ni fallos.' : 'Este es el QR de «Estado actual»: trae los vehículos con su estado, ubicación, 2404, km e ITV, pero no fallos, mantenimientos ni material.') + ' Para todo, usa «Enviar a la web» del programa nuevo. ¿Seguir?')) { cerrarHoja(); return; }
    if (!confirm('Del programa (' + fmt(d.t) + ' ' + String(d.t).slice(11, 16) + '): ' + (d.V || []).length + ' vehículos, ' + (d.X || []).length + ' de material, ' + (d.K || []).length + ' lecturas de km. ¿Cargar en la web?')) { cerrarHoja(); return; }
    try { const r = await api('desdePrograma', { d: d }); const x = r.resultado; cerrarHoja(); pintar();
      brindis('Cargado: ' + x.nuevos + ' nuevos, ' + x.vehiculos + ' con cambios, ' + x.km + ' km, ' + x.fallos + ' fallos, ' + x.material + ' material' + (x.sinPasar ? '. ' + x.sinPasar + ' cambiados aquí se dejan como estaban' : '')); } catch (e) {}
  }
  hj.querySelector('#archQR').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(leerTexto); };
  hj.querySelector('#fotoQR').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image();
    img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)); const t = leerImagen(img, Math.round(img.width * k), Math.round(img.height * k)); URL.revokeObjectURL(img.src); if (t) leerTexto(t); else msg('No se ve ningún código en la foto; acércate más'); };
    img.src = URL.createObjectURL(f);
  };
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }).then(s => {
      if (!vivo) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; video.srcObject = s; video.play();
      let ultimo = '';
      const paso = () => {
        if (!vivo) return;
        if (video.readyState >= 2) {
          const vw = video.videoWidth || 640, vh = video.videoHeight || 480, k = Math.min(1, 960 / Math.max(vw, vh));
          let t = leerImagen(video, Math.round(vw * k), Math.round(vh * k));
          if (!t) { const lado = Math.min(vw, vh) * 0.7; cv.width = cv.height = 720; cx.drawImage(video, (vw - lado) / 2, (vh - lado) / 2, lado, lado, 0, 0, 720, 720);
            const r = jsQR(cx.getImageData(0, 0, 720, 720).data, 720, 720, { inversionAttempts: 'dontInvert' }); t = r && r.data; }
          if (t && t !== ultimo) { ultimo = t; if (navigator.vibrate) navigator.vibrate(40); leerTexto(t); }
        }
        setTimeout(() => requestAnimationFrame(paso), 60);
      };
      paso();
    }).catch(() => msg('No se puede usar la cámara: usa «Hacer foto» o «Abrir archivo».'));
  } else msg('Este navegador no deja usar la cámara: usa «Hacer foto» o «Abrir archivo».');
}

/** QR de Inventario del programa («📱 QR para el móvil»): vehículos (nombre y matrícula) y material. */
function deInventario(t) {
  const d = { f: 'GSVEH', v: 1, o: 'app', t: hoy() + 'T00:00:00', parcial: 1, V: [], X: [] };
  t.split('\n').forEach(l => {
    l = l.trim();
    if (!l.startsWith('- ')) return;
    const c = l.slice(2).split('|').map(x => x.trim());
    if (c.length < 2) return;
    const cod = c[2] === '-' ? '' : (c[2] || '');
    if (/^VEH[IÍ]CULOS$/i.test(c[0])) d.V.push(['mat:' + (cod || c[1]), '', c[1], cod, '', '', '', '', '', '', '', '']);
    else d.X.push(['', '', c[0] || 'MATERIAL', c[1], cod, '', '']);
  });
  return d;
}

/** QR antiguo del programa («📋 Estado actual»): solo trae vehículos, estado, ubicación, 2404, km e ITV. */
function deEstado(t) {
  const d = { f: 'GSVEH', v: 1, o: 'app', t: hoy() + 'T00:00:00', parcial: 1, V: [], K: [] };
  let clase = 'OTRO';
  const fecha = (/·\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(t.split('\n')[0]) || []).slice(1);
  const dia = fecha.length ? fecha[2] + '-' + fecha[1] + '-' + fecha[0] : hoy();
  t.split('\n').forEach(l => {
    l = l.trim();
    const m = /^== (.+) ==$/.exec(l); if (m) { clase = m[1]; return; }
    if (!l.startsWith('- ')) return;
    const c = l.slice(2).split('|').map(x => x.trim());
    const mat = c[1] === '-' ? '' : c[1];
    const itv = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(c[6] || '');
    const ref = 'mat:' + (mat || c[0]);
    d.V.push([ref, '', c[0], mat, clase, '', c[2], c[3], c[4], itv ? itv[3] + '-' + itv[2] + '-' + itv[1] : '', '', 15]);
    if (/^\d+$/.test(c[5] || '')) d.K.push([ref, dia, +c[5], 0]);
  });
  return d;
}

async function enviar(todo) {
  let d;
  try { d = (await api('paraPrograma', { todo: todo })).resultado; } catch (e) { return; }
  const n = ['V', 'F', 'D', 'K', 'M', 'X', 'P'].reduce((s, k) => s + (d[k] || []).length, 0);
  if (!n) return brindis(todo ? 'No hay datos en la web' : 'No hay cambios desde el último envío');
  const textos = await codificar(d);
  let i = 0, auto = null;
  const hj = hoja('<h3>Enviar al programa</h3><p class="dim peq">En el programa: «📥 Recibir de la web». Lee ' + (textos.length > 1 ? 'los ' + textos.length + ' códigos, uno detrás de otro,' : 'el código') + ' con el lector de QR.</p>' +
    '<div class="qr" id="qrBox"></div><p style="text-align:center;font-weight:600" id="qrN"></p>' +
    (textos.length > 1 ? '<div class="acciones"><button class="b sec" id="ant">◀</button><button class="b sec" id="auto">▶ Pasar solos</button><button class="b sec" id="sig">▶</button></div>' : '') +
    '<div class="acciones"><button class="b sec" id="descargar">💾 Descargar archivo</button></div>' +
    '<div class="acciones"><button class="b azul" id="listo">Ya está en el programa</button></div><p class="dim peq">«Ya está» marca estos cambios como enviados; la próxima vez solo saldrá lo nuevo.</p>');
  const pinta = () => {
    const q = qrcode(0, 'L'); q.addData(textos[i], 'Byte'); q.make();
    hj.querySelector('#qrBox').innerHTML = q.createImgTag(6, 12);
    hj.querySelector('#qrN').textContent = 'Código ' + (i + 1) + ' de ' + textos.length;
  };
  const mover = k => { i = (i + k + textos.length) % textos.length; pinta(); };
  if (textos.length > 1) {
    hj.querySelector('#ant').onclick = () => mover(-1);
    hj.querySelector('#sig').onclick = () => mover(1);
    hj.querySelector('#auto').onclick = e => { if (auto) { clearInterval(auto); auto = null; e.target.textContent = '▶ Pasar solos'; } else { auto = setInterval(() => mover(1), 2500); e.target.textContent = '❚❚ Parar'; } };
    hj.parentNode._parar = () => auto && clearInterval(auto);
  }
  hj.querySelector('#descargar').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([textos.join('\n')], { type: 'text/plain' }));
    a.download = 'vehiculos_web_' + hoy() + '.txt'; a.click();
  };
  hj.querySelector('#listo').onclick = async () => { try { await api('paraPrograma', { todo: todo, marcar: true }); await api('datos'); cerrarHoja(); pintar(); brindis('Marcado como enviado'); } catch (e) {} };
  pinta();
}

/* ---------------- usuarios y cuenta ---------------- */
function vUsuarios() {
  if (!esAdmin()) return '<div class="vacio">Solo para el administrador</div>';
  return '<div class="acciones" style="margin:0 0 12px"><button class="b sec" data-acc="nuevoUsu">＋ Nuevo usuario</button></div><div class="bloque"><h2>Usuarios</h2>' +
    S.d.usuarios.map(u => '<div class="lin" data-acc="editUsu" data-id="' + u.id + '" style="cursor:pointer' + (u.activo ? '' : ';opacity:.5') + '"><span class="redondo">' + h(u.nombre.charAt(0).toUpperCase()) + '</span><div class="crece"><b>' + h(u.nombre) + '</b><div class="dim peq">' + h(u.usuario) + ' · ' + rolTexto(u.rol) + (u.activo ? '' : ' · desactivado') + (u.debeCambiar ? ' · clave provisional' : '') + '</div></div><span class="dim">›</span></div>').join('') +
    '</div><p class="dim peq">Vehículos: pueden cambiar todo. Oficina: solo consultan. El administrador además gestiona los usuarios.</p>';
}
function formUsuario(u) {
  formulario(u ? 'Editar usuario' : 'Nuevo usuario', [
    { k: 'nombre', et: 'Nombre y empleo', v: u ? u.nombre : '', req: true },
    { k: 'usuario', et: 'Usuario para entrar', v: u ? u.usuario : '', req: true },
    { k: 'rol', et: 'Permisos', tipo: 'opc', ops: [['vehiculos', 'Vehículos'], ['oficina', 'Oficina (consulta)'], ['admin', 'Administrador']], v: u ? u.rol : 'vehiculos' },
    { k: 'activo', et: 'Cuenta', tipo: 'opc', ops: [['1', 'Activa'], ['0', 'Desactivada']], v: u ? (u.activo ? '1' : '0') : '1' }
  ], async f => {
    const r = await api('guardarUsuario', { id: u ? u.id : '', nombre: f.nombre, usuario: f.usuario, rol: f.rol, activo: f.activo !== '0' });
    cerrarHoja(); pintar();
    if (r.resultado.provisional) alert('Usuario: ' + r.resultado.usuario + '\nContraseña provisional: ' + r.resultado.provisional + '\n\nDásela; al entrar podrá ponerse una suya.');
    else brindis('Guardado');
  }, u ? '<div class="acciones" style="margin-top:6px"><button type="button" class="b sec" id="reiniciar">Nueva contraseña provisional</button></div>' : '');
  const b = document.getElementById('reiniciar');
  if (b) b.onclick = async () => { try { const r = await api('reiniciarClave', { id: u.id }); alert('Usuario: ' + r.resultado.usuario + '\nContraseña provisional: ' + r.resultado.provisional); } catch (e) {} };
}
function vCuenta() {
  return '<div class="bloque"><div class="lin"><span class="redondo" style="background:#f5b700;color:#000;font-weight:700">' + h(S.d.yo.nombre.charAt(0).toUpperCase()) + '</span><div class="crece"><b>' + h(S.d.yo.nombre) + '</b><div class="dim peq">' + h(S.d.yo.usuario) + ' · ' + rolTexto(S.d.yo.rol) + '</div></div></div></div>' +
    (S.d.yo.debeCambiar ? '<p class="peq" style="color:var(--warn)">Tienes una contraseña provisional: cámbiala.</p>' : '') +
    '<div class="acciones">' + (UNICA ? '' : '<button class="b sec" data-acc="clave">Cambiar contraseña</button>') + '<button class="b mal" data-acc="salir">Salir</button></div>' +
    '<p class="dim peq" style="margin-top:22px">Consejo: en el móvil, «Añadir a pantalla de inicio» para tenerla como una app.</p>';
}
function formClave() {
  formulario('Cambiar contraseña', [{ k: 'actual', et: 'Contraseña actual', req: true }, { k: 'nueva', et: 'Nueva (mínimo 4)', req: true }], async f => {
    await api('cambiarClave', f); await api('datos'); cerrarHoja(); pintar(); brindis('Contraseña cambiada');
  });
  document.querySelectorAll('.hoja input').forEach(i => i.type = 'password');
}

/* ---------------- arranque ---------------- */
(async function () {
  if (S.token) {
    try { S.base = localStorage.getItem(K_COPIA) || ''; montar(); } catch (e) { S.d = null; S.base = ''; }
    if (S.d) pintar();
    try { await api('datos', {}, !!S.d); pintar(); } catch (e) { if (!S.d) pintar(); }
  } else pintar();
})();
})();
