/* WEB ÚNICA · entrada, mi ficha, servicios, personal y usuarios. La cantina y los vehículos se abren aparte con la misma sesión. */
(function () {
'use strict';

const PARAM = new URLSearchParams(location.search).get('api');
const API = PARAM || window.WEB_API || '';
const S = { token: localStorage.getItem('web_token') || '', d: null, sello: 0, pest: 'inicio', dia: '', vista: 'dia', busca: '', dep: '', sel: '', resu: {}, pedido: 0, ocupado: 0 };
const raiz = document.getElementById('raiz');

/* ---------------- utilidades ---------------- */
const h = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const aFecha = iso => new Date(iso.slice(0, 10) + 'T12:00:00');
const fmt = iso => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '';
const fmtHora = iso => iso ? fmt(iso) + ' ' + iso.slice(11, 16) : '';
function suma(iso, n) { const d = aFecha(iso); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const dif = (a, b) => Math.round((aFecha(a) - aFecha(b)) / 864e5);
const lunes = iso => suma(iso, -((aFecha(iso).getDay() + 6) % 7));
function largo(iso) { const d = aFecha(iso), t = DIAS[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()]; return t[0].toUpperCase() + t.slice(1); }
const norma = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
const mote = p => p.alias || p.nombre;
const puede = p => S.d.yo.permisos.includes(p);
const admin = () => S.d.yo.rol === 'admin';
function color(cod) { const t = (S.d.tipos || []).find(x => norma(x[0]) === norma(cod)); return (t && /^#[0-9a-f]{6}$/i.test(t[2]) && t[2]) || '#2a3356'; }
const festivo = iso => { const f = (S.d.festivos || []).find(x => x[0] === iso); return f ? f[1] : ''; };
const finde = iso => [0, 6].includes(aFecha(iso).getDay()) || !!festivo(iso);
function tinta(c) { const n = parseInt(c.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? '#000' : '#fff'; }
const grupo = cod => { const t = (S.d.tipos || []).find(x => norma(x[0]) === norma(cod)); return t ? norma(t[1]) : ''; };
const eur = x => x.toFixed(2).replace('.', ',') + ' €';
const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios);
/** Círculo con las iniciales; el color sale del nombre, siempre el mismo. */
function cara(p, grande) {
  const t = String(p.nombre || p.alias || '?').trim().split(/\s+/), n = norma(p.nombre).split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
  return '<span class="cara' + (grande ? ' g' : '') + '" style="background:hsl(' + n + ',42%,32%)">' + h((t[0][0] + (t[1] ? t[1][0] : '')).toUpperCase()) + '</span>';
}
const pinta = cod => { const c = color(cod); return 'background:' + c + ';color:' + tinta(c); };

const ICON = {
  inicio: '<svg viewBox="0 0 24 24"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg>',
  servicios: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  personal: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.8 2.6 2.6 3 5.2"/></svg>',
  qr: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3M21 14v1"/></svg>',
  usuarios: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  cuenta: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.4 4.2-6.5 8-6.5s7 2.1 8 6.5"/></svg>',
  mas: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>',
  vehiculos: '<svg viewBox="0 0 24 24"><path d="M4 16V11l2-5h12l2 5v5"/><path d="M3 16h18v3H3z"/><circle cx="7.5" cy="16" r="1.6"/><circle cx="16.5" cy="16" r="1.6"/><path d="M5.5 11h13"/></svg>',
  cantina: '<svg viewBox="0 0 24 24"><path d="M5 8h11v7a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2M8 2.5v2.5M12.5 2.5v2.5"/></svg>',
  turnos: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/></svg>',
  parte: '<svg viewBox="0 0 24 24"><rect x="4.5" y="3.5" width="15" height="17" rx="1.5"/><path d="M4.5 8.5h15M4.5 14.5h15M10 8.5v12"/></svg>',
  simulador: '<svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="4"/><path d="M12 2v1.5M5 9H3.5M20.5 9H19M7 4l1 1M17 4l-1 1M3 17.5c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0 3 1.5 4.5 0M3 21c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0 3 1.5 4.5 0"/></svg>',
  solicitudes: '<svg viewBox="0 0 24 24"><path d="M4 8h13M13.5 4.5L17 8l-3.5 3.5M20 16H7M10.5 12.5L7 16l3.5 3.5"/></svg>',
  calendario: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M12 12.5v5M9.5 15h5"/></svg>',
  ordenanza: '<svg viewBox="0 0 24 24"><rect x="4.5" y="4" width="15" height="17" rx="2"/><path d="M9 2.5h6v3H9zM8 11l1.3 1.3L11.5 10M14 11.5h2.5M8 16l1.3 1.3L11.5 15M14 16.5h2.5"/></svg>',
  dias: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7"/></svg>',
  caduca: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="11" r="2"/><path d="M5.5 16c.5-1.5 1.6-2.2 3-2.2s2.5.7 3 2.2M14.5 10H18M14.5 14H18"/></svg>',
  recuento: '<svg viewBox="0 0 24 24"><path d="M4 20V11M10 20V4M16 20v-6M21 20H3"/></svg>',
  recarga: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>'
};

/* ---------------- comunicación ---------------- */
async function api(accion, datos, callado) {
  S.ocupado++; carga();
  try {
    let j, llega = false;
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ accion: accion, token: S.token, sec: 'web' }, datos || {})) });
      llega = true; j = await r.json();
    } catch (e) { throw new Error(llega ? 'La hoja de Google da un error. Avisa al administrador.' : 'Sin conexión con el servidor'); }
    if (!j.ok) {
      if (j.error === 'SESION') { fuera(); throw new Error('La sesión ha caducado; vuelve a entrar'); }
      throw new Error(j.error);
    }
    if (accion === 'datos') recibir(j.datos); else if (j.datos && j.datos.estado) recibir(j.datos.estado);
    return j.datos;
  } catch (e) { if (!callado) brindis(e.message, true); throw e; } finally { S.ocupado--; carga(); }
}
function recibir(e) {
  if (e.sello && e.sello < S.sello) return;
  S.sello = e.sello || 0; S.d = e;
  try { localStorage.setItem('web_copia', JSON.stringify(e)); } catch (x) {}
}
/** Cambio con número propio: si la cobertura falla y se repite, el servidor no lo apunta dos veces. */
const hacer = (accion, datos) => api(accion, Object.assign({ op: 'w' + Date.now() + Math.random().toString(36).slice(2, 10) }, datos));
function carga() {
  let b = document.querySelector('.cargando');
  if (S.ocupado && !b) { b = document.createElement('div'); b.className = 'cargando'; document.body.appendChild(b); }
  if (!S.ocupado && b) b.remove();
}
function fuera() { S.token = ''; S.d = null; S.sello = 0; S.resu = {}; S.sel = ''; S.dep = ''; S.pedido = 0; S.simB = S.simC = null; S.simT = S.simP = ''; ['web_token', 'web_puente', 'web_copia', 'web_cantina_copia', 'web_veh_copia', 'cantina_fotos'].forEach(k => localStorage.removeItem(k)); cerrar(); pintar(); }
function brindis(t, mal) {
  document.querySelectorAll('.brindis').forEach(x => x.remove());
  const b = document.createElement('div'); b.className = 'brindis' + (mal ? ' mal' : ''); b.textContent = t; document.body.appendChild(b);
  setTimeout(() => b.remove(), mal ? 4500 : 2600);
}
function hoja(html) {
  cerrar();
  const v = document.createElement('div'); v.className = 'velo';
  v.innerHTML = '<div class="hoja"><div class="asa"></div>' + html + '</div>';
  v.addEventListener('click', e => { if (e.target === v || e.target.closest('[data-cerrar]')) cerrar(); });
  document.body.appendChild(v);
  return v.querySelector('.hoja');
}
function cerrar() { document.querySelectorAll('.velo').forEach(v => { if (v._parar) v._parar(); v.remove(); }); }
const campo = (k, et, v, mas) => '<label class="et">' + h(et) + '</label><input class="campo" name="' + k + '" value="' + h(v) + '" ' + (mas || '') + '>';
function alGuardar(hj, f) {
  hj.querySelector('form').onsubmit = async e => {
    e.preventDefault();
    const b = e.target.querySelector('.b.azul'); b.disabled = true;
    try { await f(e.target); } catch (x) {} finally { b.disabled = false; }
  };
}
const BOTONES = '<div class="acciones"><button type="button" class="b sec" data-cerrar>Cancelar</button><button class="b azul">Guardar</button></div>';

/* ---------------- contraseñas ---------------- */
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
/** La misma huella que guardan los programas: «sal:huella». */
async function huella(clave, sal) {
  sal = sal || hex(crypto.getRandomValues(new Uint8Array(16)));
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave.trim().toUpperCase()), 'PBKDF2', false, ['deriveBits']);
  return sal + ':' + hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(sal.match(/../g), x => parseInt(x, 16)), iterations: 200000 }, k, 256));
}
/** Cuando llega algo nuevo de Control de Accesos, mira si la contraseña es la misma en los dos sitios. */
async function comprobarCA() {
  const ca = S.d && S.d.yo.ca;
  if (!ca || !ca.sal || S.mirando) return;
  S.mirando = true;
  try { const c = (await api('verClave', {}, true)).resultado.web; await api('comprobarCA', { huella: await huella(c, ca.sal) }, true); if (!document.querySelector('.velo')) pintar(); } catch (e) {} finally { S.mirando = false; }
}

/* ---------------- pintar ---------------- */
const Q = PARAM ? '?api=' + encodeURIComponent(PARAM) : '';
const ENLACE = { cantina: 'cantina/' + Q, vehiculos: 'vehiculos/' + Q };
function paginas() {
  const p = [['inicio', 'Inicio']];
  if (puede('serv_ver')) p.push(['servicios', 'Servicios']);
  if (S.d.turnos) p.push(['turnos', 'De servicio'], ['parte', 'Parte semanal']);
  if (S.d.solicitudes && (S.d.ficha || S.d.solicitudes.jefe)) p.push(['solicitudes', 'Solicitudes']);
  if (S.d.simulacros && (S.d.simulacros.length ? S.d.ficha || jefeSim() : jefeSim())) p.push(['simulador', 'Vacaciones']);
  if (S.d.ordenanza) p.push(['ordenanza', 'Ordenanza']);
  if (puede('fichas_ver')) p.push(['personal', 'Personal'], ['dias', 'Días libres'], ['caduca', 'Caducidades']);
  if (puede('serv_ver')) p.push(['recuento', 'Recuento']);
  if (!S.d.sinCantina) p.push(['cantina', 'Cantina']);
  if (puede('veh_ver')) p.push(['vehiculos', 'Vehículos']);
  if (puede('serv_editar') || puede('fichas_editar')) p.push(['qr', 'Pasar datos']);
  if (admin()) p.push(['usuarios', 'Usuarios']);
  p.push(['cuenta', 'Mi cuenta']);
  return p;
}
/** Botón de menú: las secciones de aquí cambian de pantalla; la cantina y los vehículos son un enlace. */
const boton = (p, on) => ENLACE[p[0]] ? '<a href="' + ENLACE[p[0]] + '">' + ICON[p[0]] + h(p[1]) + '</a>' : '<button data-pest="' + p[0] + '" class="' + (on ? 'on' : '') + '">' + ICON[p[0]] + h(p[1]) + (p[0] === 'solicitudes' && porContestar() ? '<i class="globo">' + porContestar() + '</i>' : '') + '</button>';
function pintar() {
  if (!S.token || !S.d) return entrada();
  const ps = paginas();
  if (S.pest !== 'mas' && !ps.some(p => p[0] === S.pest)) S.pest = 'inicio';
  const fijas = ps.length > 5 ? (puede('serv_ver') ? ['inicio', 'servicios', 'solicitudes', 'personal', 'cantina'] : ['inicio', 'turnos', 'solicitudes', 'cantina', 'vehiculos']).map(k => ps.find(p => p[0] === k)).filter(Boolean).slice(0, 4) : ps;
  const resto = ps.filter(p => !fijas.includes(p)), cortas = resto.length ? fijas.concat([['mas', 'Más']]) : ps;
  const enMas = resto.some(p => p[0] === S.pest);
  const vieja = document.querySelector('.semana'), y = vieja ? [vieja.scrollLeft, vieja.scrollTop, vieja.dataset.k] : null;
  const vista = { inicio: vInicio, servicios: vServicios, personal: vPersonal, turnos: vTurnos, parte: vParte, simulador: vSim, solicitudes: vSolicitudes, ordenanza: vOrdenanza, dias: vDias, caduca: vCaduca, recuento: vRecuento, qr: vQR, usuarios: vUsuarios, cuenta: vCuenta, mas: () => vMas(resto) }[S.pest];
  const tit = S.pest === 'inicio' ? 'Hola, ' + S.d.yo.nombre.split(' ')[0] : S.pest === 'mas' ? 'Más' : S.pest === 'simulador' ? 'Vacaciones de ' + temporada()[0][0] : ps.find(p => p[0] === S.pest)[1];
  raiz.innerHTML = '<div class="app"><aside class="lateral"><div class="marca"><img src="escudo.png" alt=""><div><b>Gestión de Servicios</b><small>Web</small></div></div>' +
    ps.map(p => boton(p, S.pest === p[0])).join('') + '</aside>' +
    '<main class="cuerpo"><div class="cab"><div class="crece"><h1>' + h(tit) + '</h1><div class="fecha">' + h(largo(S.d.hoy)) + '</div></div><div class="botones"><button class="redondo" data-acc="recargar" title="Actualizar">' + ICON.recarga + '</button></div></div>' +
    vista() + '</main><nav class="nav">' + cortas.map(p => boton(p, S.pest === p[0] || (p[0] === 'mas' && enMas))).join('') + '</nav></div>';
  const s = document.querySelector('.semana');
  if (s && y && y[2] === s.dataset.k) { s.scrollLeft = y[0]; s.scrollTop = y[1]; }
  else if (s && s.querySelector('th.hoy')) s.scrollLeft = Math.max(0, s.querySelector('th.hoy').getBoundingClientRect().left - s.getBoundingClientRect().left - 180);
  const pf = document.getElementById('panelf'); if (pf && S.sel) ponFicha(pf, S.sel);
}

async function entrada() {
  raiz.innerHTML = '<div class="entrada"><img src="escudo.png" alt=""><div class="t1">POLICÍA MILITAR</div><div class="t2">Gestión de Servicios</div><div id="form" class="dim">Conectando…</div></div>';
  const caja = document.getElementById('form');
  if (!API) { caja.textContent = 'Falta conectar la web con su hoja de Google.'; return; }
  let hay;
  try { hay = (await api('hola', {}, true)).hayUsuarios; } catch (e) { caja.textContent = e.message + (/Google/.test(e.message) ? '' : '. Revisa la conexión.'); return; }
  if (!hay) { caja.textContent = 'Todavía no hay usuarios. En la hoja de Google: menú Web › Traer datos de las webs antiguas.'; return; }
  caja.className = '';
  caja.innerHTML = '<form>' + campo('usuario', 'Usuario', '', 'autocomplete="username" autocapitalize="none" required') + campo('clave', 'Contraseña', '', 'type="password" autocomplete="current-password" required') +
    '<div class="acciones"><button class="b azul">Entrar</button></div></form>';
  alGuardar(caja, async f => {
    const u = f.usuario.value, c = f.clave.value;
    let r = await api('entrar', { usuario: u, clave: c });
    if (r.sal) r = await api('entrar', { usuario: u, clave: c, huella: await huella(c, r.sal) });      // la de Control de Accesos
    S.token = r.token; localStorage.setItem('web_token', r.token);
    await api('datos'); S.pest = S.d.yo.debeCambiar ? 'cuenta' : 'inicio'; pintar(); comprobarCA(); traerResumenes();
  });
}

/* ---------------- mi ficha ---------------- */
const NIVEL = { bad: 0, warn: 1, info: 2 };
function avisosDe(f) {
  const hoy = S.d.hoy, out = [];
  f.caduca.forEach(c => {
    const d = dif(c[1], hoy);
    if (d < 0) out.push(['bad', c[0] + ': caducó el ' + fmt(c[1])]);
    else if (d <= 90) out.push([d <= 30 ? 'bad' : 'warn', c[0] + ': caduca ' + (d === 0 ? 'hoy' : 'en ' + d + ' día' + (d === 1 ? '' : 's')) + ' (' + fmt(c[1]) + ')']);
  });
  (f.dias.ap || []).forEach(a => {
    const fin = (a[0] + 1) + '-01-31', d = dif(fin, hoy);
    if (a[1] > 0 && d >= 0 && d <= 90) out.push([d <= 30 ? 'bad' : 'warn', 'Te ' + (a[1] === 1 ? 'queda 1 AP' : 'quedan ' + a[1] + ' AP') + ' de ' + a[0] + ': caduca' + (a[1] === 1 ? '' : 'n') + ' el ' + fmt(fin)]);
  });
  return out.sort((a, b) => NIVEL[a[0]] - NIVEL[b[0]]);
}
const punto = n => '<span class="punto" style="background:var(--' + (n === 'info' ? 'acento' : n) + ')"></span>';
function bloqueDias(f) {
  const c = [];
  (f.dias.ap || []).forEach(a => c.push('<div class="diac"><b>' + a[1] + '</b><small> de ' + a[2] + '</small><span>AP ' + a[0] + '</span></div>'));
  (f.dias.otros || []).forEach(a => c.push('<div class="diac"><b>' + a[1] + '</b><small> de ' + a[2] + '</small><span>' + h(a[0]) + '</span></div>'));
  const g = (f.dias.ap || []).filter(a => a[3] && a[3].length).map(a => 'AP ' + a[0] + ' gastados: ' + a[3].map(fmt).join(', '));
  return '<div class="bloque"><h2>Días que quedan</h2>' + (c.length ? '<div class="dias">' + c.join('') + '</div>' : '<div class="dim peq">No hay días apuntados.</div>') + g.map(x => '<p class="dim peq" style="margin:10px 0 0">' + h(x) + '</p>').join('') + '</div>';
}
function bloqueCaduca(f) {
  if (!f.caduca.length) return '';
  return '<div class="bloque"><h2>Carnés y teóricas</h2>' + f.caduca.slice().sort((a, b) => a[1] < b[1] ? -1 : 1).map(c => {
    const d = dif(c[1], S.d.hoy);
    return '<div class="lin"><span class="punto" style="background:var(--' + (d <= 30 ? 'bad' : d <= 90 ? 'warn' : 'ok') + ')"></span><div class="crece">' + h(c[0]) + '</div><span class="dim peq">' + (d < 0 ? 'caducó ' : 'hasta ') + fmt(c[1]) + '</span></div>';
  }).join('') + '</div>';
}
const distinta = () => S.d.yo.ca && S.d.yo.ca.estado === 'distinta';
const AVISO_CA = 'Tu contraseña no es la misma que la de Control de Accesos. Contacta con un administrador para que te la cambie allí.';

/** Lo que cuentan los botones de Inicio. De paso deja guardada la copia con la que la cantina y los vehículos abren al momento. */
const RESUMEN = {
  cantina: ['web_cantina_copia', d => ({ saldo: +d.cuenta.saldo || 0 })],
  vehiculos: ['web_veh_copia', d => ({ total: d.vehiculos.length, op: d.vehiculos.filter(v => v.estado === 'OPERATIVO').length })]
};
function leerResumen(k) { try { S.resu[k] = RESUMEN[k][1](JSON.parse(localStorage.getItem(RESUMEN[k][0]))); } catch (e) {} }
async function traerResumenes() {
  if (Date.now() - S.pedido < 120000) return;
  S.pedido = Date.now();
  const quien = S.token;
  await Promise.all((S.d && S.d.sinCantina ? [] : ['cantina']).concat(puede('veh_ver') ? ['vehiculos'] : []).map(async k => {
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ accion: 'datos', token: quien, sec: k }) });
      const j = await r.json();
      if (!j.ok || S.token !== quien) return;
      try { localStorage.setItem(RESUMEN[k][0], JSON.stringify(j.datos)); } catch (e) {}
      S.resu[k] = RESUMEN[k][1](j.datos);
    } catch (e) {}
  }));
  if (S.d && S.pest === 'inicio' && !document.querySelector('.velo')) pintar();
}
function textoCantina() {
  const c = S.resu.cantina; if (!c) return 'Pedir y ver tu cuenta';
  return c.saldo > 0.004 ? 'Debes ' + eur(c.saldo) : c.saldo < -0.004 ? eur(-c.saldo) + ' de bote' : 'Estás al día';
}
const deHoy = () => (S.d.servicios || []).filter(s => s[1] === S.d.hoy && s[3] && S.d.personas.some(p => p.id === s[0]));
/** Tu día: el servicio de hoy en grande, el de mañana y la semana en pequeño. */
function heroe(f) {
  const de = d => f.servicios.filter(s => s[0] === d).map(s => s[1]);
  const hoy = de(S.d.hoy), man = de(suma(S.d.hoy, 1)), prox = tramos(f.servicios.filter(s => grupo(s[1]) === 'SERVICIO' && s[0] > S.d.hoy))[0];
  const c = hoy.length ? color(hoy[0]) : '#33406e';
  return '<section class="heroe" style="--c:' + c + '"><small>Hoy</small><div class="gordo' + (hoy.join(' + ').length > 11 ? ' largo' : '') + '">' + h(hoy.join(' + ') || 'Sin servicio') + '</div>' +
    '<div class="manana"><span>Mañana</span>' + (man.map(x => '<span class="cod" style="' + pinta(x) + '">' + h(x) + '</span>').join(' ') || '<b>sin servicio</b>') + '</div>' +
    '<div class="tira">' + Array.from({ length: 7 }, (_, i) => suma(S.d.hoy, i)).map(d => { const x = de(d)[0]; return '<div class="' + (finde(d) ? 'finde' : '') + '"><small>' + 'DLMXJVS'[aFecha(d).getDay()] + '</small><b>' + aFecha(d).getDate() + '</b><i style="background:' + (x ? color(x) : 'rgba(255,255,255,.14)') + '"></i></div>'; }).join('') + '</div>' +
    (prox ? '<div class="prox">Próximo servicio: <b>' + h(prox.c) + '</b>, ' + h(largo(prox.d1).toLowerCase()) + '</div>' : '') + '</section>';
}
/** Para la oficina: quién está en cada cosa hoy, sin entrar en Servicios. */
function unidadHoy() {
  const g = {};
  deHoy().forEach(s => (g[s[3]] = g[s[3]] || []).push(mote(S.d.personas.find(p => p.id === s[0]))));
  const o = (S.d.tipos || []).map(t => norma(t[0])), ks = Object.keys(g).sort((a, b) => (o.indexOf(norma(a)) + 1 || 999) - (o.indexOf(norma(b)) + 1 || 999));
  const ev = (S.d.eventos || []).slice().sort((a, b) => a[2] < b[2] ? -1 : 1).slice(0, 5);
  return '<div class="bloque"><h2>Hoy en la unidad</h2>' + (ks.map(k => '<div class="lin" data-pest="servicios" style="cursor:pointer"><span class="cod ancho" style="' + pinta(k) + '">' + h(k) + '</span><div class="crece">' + h(g[k].join(', ')) + '</div><b class="dim">' + g[k].length + '</b></div>').join('') || '<div class="vacio">Nadie tiene nada puesto hoy.</div>') + '</div>' +
    (ev.length ? '<div class="bloque"><h2>Próximos eventos</h2>' + ev.map(e => '<div class="aviso">' + punto('info') + '<span>' + h(e[0]) + ' <span class="dim peq">' + fmt(e[2]) + (e[3] !== e[2] ? ' al ' + fmt(e[3]) : '') + '</span></span></div>').join('') + '</div>' : '');
}
function vInicio() {
  const f = S.d.ficha, hay = !!S.d.gs.t;
  let a = '', b = '';
  if (S.d.yo.debeCambiar) a += '<div class="bloque"><div class="aviso">' + punto('warn') + '<span>Tienes una contraseña provisional. Cámbiala en «Mi cuenta».</span></div></div>';
  if (f) a += heroe(f);
  const pc = porContestar();
  (S.d.simulacros || []).forEach(s => {
    if (s.aviso && s.aviso[0] !== 'cambiado') a += '<button class="secc sola" style="--c:var(--bad)" data-acc="sim" data-id="' + s.id + '"><span class="ic">' + ICON.simulador + '</span><span><b>' + (s.aviso[0] === 'pide' ? 'Tienes que cambiar tus vacaciones' : 'La oficina ha cambiado tus vacaciones') + '</b><small>' + h(s.aviso[1] || s.nombre) + '</small></span></button>';
    else if (f && !s.cerrada && (!s.mios || s.abierta)) a += '<button class="secc sola" style="--c:' + COLOR.simulador + '" data-acc="sim" data-id="' + s.id + '"><span class="ic">' + ICON.simulador + '</span><span><b>' + h(s.nombre) + '</b><small>' + (s.mios ? 'Ya se ven los días de todos. Mira si cuadra' : 'Pon los días que quieres y mándalos') + '</small></span></button>'; });
  if (pc) a += '<button class="secc sola" style="--c:' + COLOR.solicitudes + '" data-pest="solicitudes"><span class="ic">' + ICON.solicitudes + '</span><span><b>' + plural(pc, 'solicitud por contestar', 'solicitudes por contestar') + '</b><small>Toca para verlas</small></span></button>';
  if (S.d.ordenanza) {
    const o = S.d.ordenanza[S.d.ordenanza.length - 1];
    a += '<button class="secc sola" style="--c:' + COLOR.ordenanza + '" data-pest="ordenanza"><span class="ic">' + ICON.ordenanza + '</span><span><b>Lista de ordenanza</b><small>' + (o.fecha === S.d.hoy ? 'Hoy' : 'Mañana') + (f && f.servicios.some(s => s[0] === o.fecha && norma(s[1]) === 'ESTADO MAYOR') ? ' estás de Estado Mayor' : '') + ': ' + plural(o.lista.length, 'persona', 'personas') + ' en la primera formación</small></span></button>';
  }
  const av = f ? avisosDe(f) : [];
  if (distinta()) av.unshift(['warn', AVISO_CA]);
  if (av.length) a += '<div class="bloque"><h2>Avisos</h2>' + av.map(x => '<div class="aviso">' + punto(x[0]) + '<span>' + h(x[1]) + '</span></div>').join('') + '</div>';
  const secc = (k, tit, sub, c, ico) => { const d = '<span class="ic">' + (ico || ICON[k]) + '</span><span><b>' + tit + '</b><small>' + h(sub) + '</small></span>'; return ENLACE[k] ? '<a class="secc" style="--c:' + c + '" href="' + ENLACE[k] + '">' + d + '</a>' : '<button class="secc" style="--c:' + c + '" data-pest="' + k + '">' + d + '</button>'; };
  const v = S.resu.vehiculos;
  a += '<div class="secciones">' + (S.d.sinCantina ? '' : secc('cantina', 'Cantina', textoCantina(), '#b5c24a', '<img src="../cantina/logo-mini.webp" alt="">')) +
    (puede('veh_ver') ? secc('vehiculos', 'Vehículos', v ? v.op + ' de ' + v.total + ' operativos' : 'Estado y kilómetros', '#4d8bff') : '');
  if (puede('serv_ver')) a += secc('servicios', 'Servicios', hay ? plural(new Set(deHoy().map(s => s[0])).size, 'persona hoy', 'personas hoy') : 'Sin datos todavía', '#2fd27a');
  if (puede('fichas_ver')) {
    const n = S.d.personas.filter(p => avisosDe(p).some(x => x[0] === 'bad')).length;
    a += secc('personal', 'Personal', hay ? plural(S.d.personas.length, 'persona', 'personas') : 'Sin datos todavía', '#ffc24a') + secc('dias', 'Días libres', 'Los que quedan', '#35c9d6') + secc('caduca', 'Caducidades', !hay ? 'Sin datos todavía' : n ? plural(n, 'persona con algo urgente', 'personas con algo urgente') : 'Nada urgente', '#ff6b81');
  }
  if (S.d.turnos) a += secc('parte', 'Parte semanal', 'Los servicios de la semana', COLOR.parte);
  if (S.d.solicitudes && f) a += secc('solicitudes', 'Solicitudes', 'Pedir días o cambiar servicio', COLOR.solicitudes);
  a += '</div>';
  if (puede('serv_ver') && hay) b += unidadHoy(); else if (S.d.turnos) b += '<div class="bloque"><h2>De servicio hoy</h2>' + lineasTurno(S.d.hoy) + '<div class="acciones"><button class="b sec" data-pest="turnos">Ver otros días</button></div></div>';
  if (!f) {
    const trae = !hay && (puede('serv_editar') || puede('fichas_editar'));
    b += '<div class="bloque"><h2>Mi ficha</h2><p class="dim" style="margin:0">' + (hay ? 'Tu usuario todavía no está unido a tu ficha. ' + (admin() ? 'Únelo en «Usuarios».' : 'Pídeselo al administrador.') : 'Todavía no se han traído los datos de Gestión de servicios.') + '</p>' +
      (trae ? '<div class="acciones"><button class="b azul" data-pest="qr">Pasar datos del programa</button></div>' : hay && admin() ? '<div class="acciones"><button class="b azul" data-pest="usuarios">Ir a Usuarios</button></div>' : '') + '</div>';
  } else {
    const ts = tramos(f.servicios);
    b += '<div class="bloque"><h2>Mis servicios <span class="der dim">hasta el ' + fmt(S.d.gs.d2) + '</span></h2>' + (ts.length ? ts.slice(0, S.todos ? 999 : 7).map(t => {
      const d = aFecha(t.d1), n = dif(t.d1, S.d.hoy);
      return '<div class="serv"><div class="dia' + (finde(t.d1) ? ' finde' : '') + '"><small>' + DIAS[d.getDay()].slice(0, 3) + '</small><b>' + d.getDate() + '</b><small>' + MESES[d.getMonth()].slice(0, 3) + '</small></div><div class="crece"><span class="cod" style="' + pinta(t.c) + '">' + h(t.c) + '</span>' +
        (t.d2 !== t.d1 ? '<div class="dim peq" style="margin-top:3px">hasta el ' + h(largo(t.d2).toLowerCase()) + '</div>' : '') + '</div><span class="dim peq">' + (n <= 0 ? 'hoy' : n === 1 ? 'mañana' : 'en ' + n + ' días') + '</span></div>';
    }).join('') + (!S.todos && ts.length > 7 ? '<div class="acciones"><button class="b sec" data-acc="todos">Ver todos</button></div>' : '') : '<div class="vacio">No tienes servicios puestos.</div>') + '</div>' +
      bloqueDias(f) + bloqueCaduca(f) + '<div class="bloque"><h2>Mi ficha</h2>' + datosFicha(f) + (S.d.misDatos ? '<div class="acciones"><button class="b azul" data-acc="misDatos">Cambiar mis datos</button></div>' + (f.cambiado || Object.values(S.d.misDatos).some(Boolean) ? '<p class="peq dim" style="margin-bottom:0">Tienes cambios guardados que la oficina todavía no ha pasado al programa.</p>' : '') : '') + '</div><p class="dim peq">Datos de Gestión de servicios del ' + fmtHora(S.d.gs.t) + '.</p>';
  }
  return '<div class="ini"><div>' + a + '</div><div>' + b + '</div></div>';
}
/** Cada uno cambia lo suyo. Los días libres no están aquí: los lleva la oficina. */
const MIS = [['telefono', 'Teléfono', 'type="tel" maxlength="20"'], ['telefono2', 'Teléfono 2', 'type="tel" maxlength="20"'], ['direccion', 'Dirección de casa', 'maxlength="100"'], ['origen', 'Lugar de origen', 'maxlength="60"'],
  ['nacimiento', 'Fecha de nacimiento', 'type="date"'], ['ingreso', 'Ingreso en la Policía Militar', 'type="date"'], ['ingreso_ejercito', 'Ingreso en el Ejército', 'type="date"'],
  ['estudios', 'Nivel de estudios', ['Sin estudios', 'Educación Primaria', 'ESO / Graduado Escolar', 'Bachillerato', 'FP Básica', 'FP Grado Medio (Técnico)', 'FP Grado Superior (Técnico Superior)', 'Grado universitario', 'Máster', 'Doctorado', 'Otro']],
  ['seguro', 'Seguro médico', ['ISFAS', 'Seguridad Social', 'Adeslas', 'Asisa', 'Sanitas', 'DKV', 'Mapfre', 'Muface', 'Otro']], ['sangre', 'Grupo sanguíneo', ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Desconocido']]];
const nombreDato = k => k.startsWith('carne:') ? 'Carné ' + k.slice(6) : (MIS.find(m => m[0] === k) || [0, k])[1];
function misDatos() {
  const f = S.d.ficha, d = S.d.misDatos, mias = (f.deps || '').split('|');
  const op = (l, v) => '<option value="">Sin cambiar</option>' + l.map(x => '<option' + (x === v ? ' selected' : '') + '>' + h(x) + '</option>').join('');
  const tiene = {}; f.caduca.filter(c => c[0].startsWith('Carné ')).forEach(c => { tiene[c[0].slice(6)] = c[1]; });
  Object.keys(d).forEach(k => { if (k.startsWith('carne:') && d[k]) tiene[k.slice(6)] = d[k]; });
  const resto = ['B', 'A2', 'A1', 'A', 'C1', 'C', 'C+E', 'D'].filter(x => !tiene[x]);
  const hj = hoja('<h3>Cambiar mis datos</h3><form><p class="dim peq">Los días libres no se cambian aquí: los lleva la oficina.</p>' +
    campo('rango', 'Empleo', f.rango, 'maxlength="20"') + campo('nombre', 'Nombre completo', f.nombre, 'required maxlength="80"') + campo('alias', 'Nombre corto', f.alias, 'maxlength="40"') +
    '<label class="et">Departamentos</label><div class="casillas">' + (S.d.deps || []).map(x => '<label><input type="checkbox" name="deps" value="' + h(x) + '"' + (mias.includes(x) ? ' checked' : '') + '>' + h(x) + '</label>').join('') + '</div>' +
    '<div class="bloque" style="margin:18px 0 0"><h2>Datos personales</h2><p class="dim peq" style="margin:0">Por seguridad la web no enseña lo que ya tiene el programa. Rellena solo lo que quieras cambiar; lo que dejes vacío se queda como está. Lo que escribas va cifrado y se borra de la web cuando la oficina lo pasa.</p>' +
    MIS.map(m => Array.isArray(m[2]) ? '<label class="et">' + m[1] + '</label><select class="campo" name="' + m[0] + '">' + op(m[2], d[m[0]]) + '</select>' : campo(m[0], m[1], d[m[0]] || '', m[2])).join('') + '</div>' +
    '<div class="bloque" style="margin:14px 0 0"><h2>Carnés: hasta cuándo valen</h2>' + Object.keys(tiene).map(t => campo('carne:' + t, 'Carné ' + t, tiene[t], 'type="date" data-era="' + h(tiene[t]) + '"')).join('') +
    (resto.length ? '<label class="et">Añadir otro</label><div class="fila"><select class="campo" name="otro" style="flex:0 0 40%"><option value="">Carné…</option>' + resto.map(x => '<option>' + x + '</option>').join('') + '</select><input class="campo" type="date" name="otroF"></div>' : '') + '</div>' + BOTONES + '</form>');
  alGuardar(hj, async x => {
    const datos = {};
    MIS.forEach(m => { const v = x[m[0]].value.trim(); if (v && v !== d[m[0]]) datos[m[0]] = v; });
    x.querySelectorAll('[data-era]').forEach(c => { if (c.value && c.value !== c.dataset.era) datos[c.name] = c.value; });
    if (x.otro && x.otro.value) { if (!x.otroF.value) { brindis('Pon hasta cuándo vale el carné ' + x.otro.value, true); return; } datos['carne:' + x.otro.value] = x.otroF.value; }
    await hacer('misDatos', { datos: datos, ficha: { rango: x.rango.value, nombre: x.nombre.value, alias: x.alias.value, deps: [...x.querySelectorAll('[name=deps]:checked')].map(c => c.value) } });
    cerrar(); pintar(); brindis('Guardado. Falta que la oficina lo pase al programa');
  });
}
function datosFicha(f) {
  return '<div class="datos"><div class="dato"><small>Empleo</small><b>' + (h(f.rango) || '—') + '</b></div><div class="dato"><small>Nombre corto</small><b>' + (h(f.alias) || '—') + '</b></div></div>' +
    '<div class="dato" style="margin-top:10px"><small>Nombre completo</small><b>' + h(f.nombre) + '</b></div><div class="dato" style="margin-top:10px"><small>Departamento</small><b>' + (h((f.deps || '').split('|').join(', ')) || '—') + '</b></div>';
}
/** Junta días seguidos con el mismo servicio. */
function tramos(ss) {
  const out = [];
  ss.forEach(s => {
    const u = out.find(t => t.c === s[1] && t.d2 === suma(s[0], -1));
    if (u) u.d2 = s[0]; else out.push({ c: s[1], d1: s[0], d2: s[0] });
  });
  return out;
}

/* ---------------- servicios ---------------- */
function vServicios() {
  if (!S.dia) S.dia = S.d.hoy;
  const mes = S.vista === 'mes', sem = S.vista === 'semana', l = lunes(S.dia);
  const largoV = mes ? 35 : 7, fin = suma(l, largoV - 1), gente = filtrados();
  let html = '<div class="segm" style="margin-top:0"><button data-acc="vista" data-v="dia" class="' + (sem || mes ? '' : 'on') + '">Día</button><button data-acc="vista" data-v="semana" class="' + (sem ? 'on' : '') + '">Semana</button><button data-acc="vista" data-v="mes" class="' + (mes ? 'on' : '') + '">Mes</button></div>' +
    '<div class="paso"><button class="redondo" data-acc="mover" data-n="' + (mes ? -28 : sem ? -7 : -1) + '">‹</button><b>' + h(sem || mes ? fmt(l).slice(0, 5) + ' al ' + fmt(fin) : largo(S.dia)) + '</b><button class="redondo" data-acc="mover" data-n="' + (mes ? 28 : sem ? 7 : 1) + '">›</button>' +
    (S.dia !== S.d.hoy ? '<button class="chip" data-acc="hoy">Hoy</button>' : '') + '</div>' + chipsDep();
  const m = {};
  S.d.servicios.forEach(s => { (m[s[0] + s[1]] = m[s[0] + s[1]] || []).push(s); });
  const ev = S.d.eventos.filter(e => sem || mes ? e[2] <= fin && e[3] >= l : e[2] <= S.dia && e[3] >= S.dia);
  const ds = Array.from({ length: largoV }, (_, i) => suma(l, i)), fs = (sem || mes ? ds : [S.dia]).filter(festivo);
  let abajo = '';
  if (fs.length) abajo += '<div class="bloque"><h2>Festivo</h2>' + fs.map(d => '<div class="aviso">' + punto('warn') + '<span>' + h(festivo(d)) + (sem || mes ? ' <span class="dim peq">' + h(largo(d).toLowerCase()) + '</span>' : '') + '</span></div>').join('') + '</div>';
  if (ev.length) abajo += '<div class="bloque"><h2>Eventos</h2>' + ev.map(e => '<div class="aviso">' + punto('info') + '<span>' + h(e[0]) + ' <span class="dim peq">' + fmt(e[2]) + (e[3] !== e[2] ? ' al ' + fmt(e[3]) : '') + '</span></span></div>').join('') + '</div>';
  if (!sem && !mes) html += abajo;
  if (!S.d.gs.t) return html + '<div class="vacio">Todavía no se han traído los datos de Gestión de servicios.</div>';
  if (!sem && !mes) {
    const g = {};
    gente.forEach(p => (m[p.id + S.dia] || []).forEach(s => { if (s[3]) (g[s[3]] = g[s[3]] || []).push([p, s]); }));
    const orden = (S.d.tipos || []).map(t => norma(t[0]));
    const claves = Object.keys(g).sort((a, b) => (orden.indexOf(norma(a)) + 1 || 999) - (orden.indexOf(norma(b)) + 1 || 999));
    html += '<div class="columnas">' + (claves.map(c => '<div class="bloque"><h2><span class="cod" style="letter-spacing:0;' + pinta(c) + '">' + h(c) + '</span><span class="der dim">' + g[c].length + '</span></h2>' +
      g[c].map(x => '<div class="lin" ' + (puede('serv_editar') ? 'data-celda="' + x[0].id + '|' + S.dia + '" style="cursor:pointer"' : '') + '>' + cara(x[0]) + '<div class="crece">' + h(mote(x[0])) + '<div class="dim peq">' + h(x[0].rango) + '</div></div>' + marca(x[1]) + '</div>').join('') + '</div>').join('') || '<div class="vacio">Nadie tiene servicio este día.</div>') + '</div>';
    const libres = gente.filter(p => !(m[p.id + S.dia] || []).some(s => s[3]));
    if (libres.length) html += '<div class="bloque"><h2>Sin nada puesto <span class="der dim">' + libres.length + '</span></h2><div class="elige">' + libres.map(p => puede('serv_editar') ? '<button class="chip" style="font-weight:500" data-celda="' + p.id + '|' + S.dia + '">' + h(mote(p)) + '</button>' : '<span class="chip">' + h(mote(p)) + '</span>').join('') + '</div></div>';
    return html;
  }
  const corto = c => mes ? norma(c).replace(/[^A-Z0-9]/g, '').slice(0, 3) : c;
  return html + '<div class="semana' + (mes ? ' mes' : '') + '" data-k="' + S.vista + l + '"><table><tr><th></th>' + ds.map(d => '<th class="' + (d === S.d.hoy ? 'hoy ' : '') + (finde(d) ? 'finde' : '') + '">' + 'DLMXJVS'[aFecha(d).getDay()] + ' ' + aFecha(d).getDate() + '</th>').join('') + '</tr>' +
    gente.map(p => '<tr><td>' + h(mote(p)) + '</td>' + ds.map(d => '<td ' + (finde(d) ? 'class="finde" ' : '') + (puede('serv_editar') ? 'data-celda="' + p.id + '|' + d + '"' : '') + '>' +
      (m[p.id + d] || []).map(s => '<span title="' + h(s[3]) + '" class="c ' + (s[5] ? 'choque' : s[4] ? 'pend' : '') + '" style="' + (s[3] ? pinta(s[3]) : 'color:var(--dim)') + '">' + (h(corto(s[3])) || (mes ? '–' : 'quitado')) + '</span>').join('') + '</td>').join('') + '</tr>').join('') + '</table></div>' +
    (puede('serv_editar') ? '<p class="dim peq">Toca una casilla para cambiarla. Con borde discontinuo: cambiado aquí y todavía sin pasar al programa. En rojo: el programa dice otra cosa.</p>' : '') +
    (mes ? leyenda(ds, gente, m) + '<p class="dim peq">Hay datos desde el ' + fmt(suma(S.d.hoy, -7)) + ' hasta el ' + fmt(S.d.gs.d2) + '.</p>' : '') + '<div style="height:12px"></div>' + abajo;
}
function leyenda(ds, gente, m) {
  const c = [...new Set([].concat(...gente.map(p => [].concat(...ds.map(d => (m[p.id + d] || []).map(s => s[3]))))))].filter(Boolean);
  return c.length ? '<div class="elige" style="margin-top:12px">' + c.map(x => '<span class="cod" style="' + pinta(x) + '">' + h(x) + '</span>').join('') + '</div>' : '';
}
/** Filtro por departamento, común a todas las pantallas de oficina. */
const enDep = p => !S.dep || (p.deps || '').split('|').includes(S.dep);
const filtrados = () => S.d.personas.filter(enDep);
function chipsDep() {
  const ds = (S.d.departamentos || []).filter(d => S.d.personas.some(p => (p.deps || '').split('|').includes(d)));
  if (S.dep && !ds.includes(S.dep)) S.dep = '';
  return ds.length > 1 ? '<div class="filtros">' + [['', 'Todos']].concat(ds.map(d => [d, d])).map(d => '<button class="chip ' + (S.dep === d[0] ? 'on' : '') + '" data-acc="dep" data-d="' + h(d[0]) + '">' + h(d[1]) + '</button>').join('') + '</div>' : '';
}
const marca = s => s[5] ? '<span class="est INOPERATIVO">DIFERENTE</span>' : s[4] ? '<span class="est CONDICIONAL">SIN PASAR</span>' : '';

function celda(id, fecha) {
  const p = S.d.personas.find(x => x.id === id); if (!p) return;
  const ss = S.d.servicios.filter(s => s[0] === id && s[1] === fecha);
  const filas = ss.length ? ss : [[id, fecha, 0, '', 0, '']];
  const hj = hoja('<h3>' + h(mote(p)) + '</h3><p class="dim peq" style="margin-top:0">' + h(largo(fecha)) + '</p>' + filas.map((s, i) => {
    if (s[5]) return '<div class="bloque"><h2>No coincide con el programa</h2><div class="acciones"><button class="b sec" data-vale="web" data-i="' + i + '">Web: ' + (h(s[3]) || 'nada') + '</button><button class="b sec" data-vale="programa" data-i="' + i + '">Programa: ' + (h(s[5].slice(1)) || 'nada') + '</button></div><p class="dim peq" style="margin-bottom:0">Elige cuál vale.</p></div>';
    return '<label class="et">' + (filas.length > 1 ? 'Servicio ' + (i + 1) : 'Servicio') + '</label><div class="elige">' + (S.d.tipos || []).map(t => '<button data-pon="' + h(t[0]) + '" data-i="' + i + '" style="' + pinta(t[0]) + (norma(t[0]) === norma(s[3]) ? ';outline:3px solid #fff' : '') + '">' + h(t[0]) + '</button>').join('') +
      '</div><form data-i="' + i + '" class="fila"><input class="campo" name="c" placeholder="Otro" maxlength="40" value="' + h(s[3]) + '"><button class="b azul" style="flex:0 0 auto">Poner</button></form>' + (s[3] ? '<div class="acciones"><button class="b mal" data-pon="" data-i="' + i + '">Quitar</button></div>' : '');
  }).join('') + '<div class="acciones"><button class="b sec" data-cerrar>Cerrar</button></div>');
  const manda = async (i, cod) => { cerrar(); try { await hacer('ponerServicio', { personaId: id, fecha: fecha, slot: filas[i][2], codigo: cod }); brindis('Guardado'); } catch (e) {} pintar(); };
  hj.querySelectorAll('[data-pon]').forEach(b => b.onclick = () => manda(+b.dataset.i, b.dataset.pon));
  hj.querySelectorAll('form').forEach(f => f.onsubmit = e => { e.preventDefault(); manda(+f.dataset.i, f.c.value); });
  hj.querySelectorAll('[data-vale]').forEach(b => b.onclick = async () => { cerrar(); try { await hacer('resolver', { personaId: id, fecha: fecha, slot: filas[+b.dataset.i][2], vale: b.dataset.vale }); brindis('Resuelto'); } catch (e) {} pintar(); });
}

/* ---------------- quién está de servicio (para todos) ---------------- */
const quien = id => S.d.gente.find(g => g[0] === id) || [id, '', '?'];
function lineasTurno(dia) {
  const g = {}, o = (S.d.tipos || []).map(t => norma(t[0])), pos = {}; S.d.gente.forEach((x, i) => { pos[x[0]] = i; });
  S.d.turnos.filter(x => x[1] === dia).sort((a, b) => pos[a[0]] - pos[b[0]]).forEach(x => (g[x[2]] = g[x[2]] || []).push(quien(x[0])));
  const yo = S.d.ficha && S.d.ficha.id;
  return Object.keys(g).sort((a, b) => o.indexOf(norma(a)) - o.indexOf(norma(b))).map(k => '<div class="lin turno"><span class="cod ancho" style="' + pinta(k) + '">' + h(k) + '</span><div class="crece">' + g[k].map(p => '<div>' + (p[0] === yo ? '<b>' + h(p[2]) + ' (tú)</b>' : h(p[2])) + ' <span class="dim peq">' + h(p[1]) + '</span></div>').join('') + '</div></div>').join('') || '<div class="vacio">Nadie está de servicio.</div>';
}
function vTurnos() {
  const d = S.turno && S.turno >= S.d.hoy ? S.turno : S.d.hoy;
  return '<div class="paso"><button class="redondo" data-acc="turno" data-d="' + suma(d, -1) + '"' + (d === S.d.hoy ? ' disabled style="opacity:.35"' : '') + '>‹</button><b>' + h(largo(d)) + '</b><button class="redondo" data-acc="turno" data-d="' + suma(d, 1) + '"' + (d >= S.d.gs.d2 ? ' disabled style="opacity:.35"' : '') + '>›</button>' + (d !== S.d.hoy ? '<button class="chip" data-acc="turno" data-d="' + S.d.hoy + '">Hoy</button>' : '') + '</div>' +
    (festivo(d) ? '<div class="bloque"><div class="aviso">' + punto('warn') + '<span>' + h(festivo(d)) + '</span></div></div>' : '') + '<div class="bloque">' + lineasTurno(d) + '</div><p class="dim peq">Datos del ' + fmtHora(S.d.gs.t) + '.</p>';
}

/* ---------------- parte semanal, como la hoja del tablón ---------------- */
const FILAS_PARTE = [['E.M', ['ESTADO MAYOR'], 0], ['PUERTA', ['PUERTA'], 2], ['CONTROL BUS', ['AUTOBUS'], 1], ['PATRULLA INT', ['PATRULLA INT.', 'PATRULLA EXT.'], 3]];
function vParte() {
  const l0 = lunes(S.d.hoy), l = S.semana || l0, fin = suma(l, 6), sdo = p => /SOLDADO|SDO/.test(norma(p[1])), pos = {};
  S.d.gente.forEach((x, i) => { pos[x[0]] = i; });
  const hay = (f, cs) => [...new Set(S.d.turnos.filter(x => f.includes(x[1]) && cs.includes(norma(x[2]))).map(x => x[0]))].sort((a, b) => pos[a] - pos[b]).map(quien);
  const adj = (f, col) => (S.d.adjuntos || []).filter(x => f.includes(x[0]) && x[1] === col).map(x => quien(String(x[2])));
  const yo = S.d.ficha && S.d.ficha.id, n = (g, a) => g.map(p => '<div' + (p[0] === yo ? ' class="yo"' : '') + '>' + h(p[2].toUpperCase()) + '</div>').join('') + (a || []).map(p => '<div class="adj' + (p[0] === yo ? ' yo' : '') + '">+ ' + h(p[2].toUpperCase()) + '</div>').join('');
  const fila = (t, g, a) => '<tr><th>' + t + '</th><td>' + n(g.filter(p => !sdo(p)), a.filter(p => !sdo(p))) + '</td><td>' + n(g.filter(sdo), a.filter(sdo)) + '</td></tr>';
  const cab = (d, t) => '<tr class="dia' + (d === S.d.hoy ? ' hoy' : '') + '"><th colspan="3">' + t + (d === S.d.hoy ? '<i>HOY</i>' : '') + '</th></tr>';
  const nd = d => DIAS[aFecha(d).getDay()].toUpperCase() + ' ' + aFecha(d).getDate(), d7 = Array.from({ length: 7 }, (_, i) => suma(l, i)), f2 = d7.slice(5);
  let t = d7.slice(0, 5).map(d => cab(d, nd(d)) + FILAS_PARTE.map(x => fila(x[0], hay([d], x[1]), adj([d], x[2]))).join('')).join('');
  t += f2.map(d => cab(d, nd(d)) + fila('E.M', hay([d], ['ESTADO MAYOR']), adj([d], 0))).join('') + cab('', 'PATRULLA INCIDENCIAS ' + aFecha(f2[0]).getDate() + ' Y ' + aFecha(f2[1]).getDate()) + fila('PATRULLA', hay(f2, FILAS_PARTE[3][1]), adj(f2, 3));
  [['LIMPIEZA VESTUARIO', 'LIMPIEZA V.'], ['VELOCÍMETRO', 'VELOCIMETRO'], ['ETILÓMETRO', 'ETILOMETRO']].forEach(x => {
    const ds = d7.filter(d => hay([d], [x[1]]).length);
    if (ds.length) t += cab('', x[0]) + ds.map(d => fila('DÍA ' + aFecha(d).getDate(), hay([d], [x[1]]), [])).join('');
  });
  const ir = (d, s, no) => '<button class="redondo" data-acc="semana" data-d="' + d + '"' + (no ? ' disabled style="opacity:.35"' : '') + '>' + s + '</button>';
  return '<div class="paso">' + ir(suma(l, -7), '‹', l <= l0) + '<b>Semana del ' + aFecha(l).getDate() + ' de ' + MESES[aFecha(l).getMonth()] + ' al ' + aFecha(fin).getDate() + ' de ' + MESES[aFecha(fin).getMonth()] + '</b>' + ir(suma(l, 7), '›', suma(l, 7) > S.d.gs.d2) + (l !== l0 ? '<button class="chip" data-acc="semana" data-d="' + l0 + '">Esta</button>' : '') + '</div>' +
    '<table class="parte"><tr><td></td><td>CABO</td><td>SDO</td></tr>' + t + '</table><p class="dim peq">' + ((S.d.adjuntos || []).some(x => x[0] >= l && x[0] <= fin) ? 'Con + delante, los adjuntos. ' : '') + 'Datos del ' + fmtHora(S.d.gs.t) + '.</p>';
}

/* ---------------- simulador de vacaciones ---------------- */
const jefeSim = () => !!(S.d.solicitudes && S.d.solicitudes.jefe);
const simActual = () => S.d.simulacros.find(s => s.id === S.sim);
const simQuien = () => S.simP || (S.d.ficha ? S.d.ficha.id : '');
const simClave = () => S.sim + ' ' + simQuien();
/** Lo que se está tocando, antes de mandarlo. Mientras no se toque nada, es lo que hay en la web. */
function simBorrador(s) {
  S.simB = S.simB || {}; S.simC = S.simC || {};
  const k = simClave();
  if (!S.simC[k]) S.simB[k] = Object.assign({}, (S.simP ? s.liga && s.liga[S.simP] : s.mios) || {});
  return S.simB[k];
}
/** De qué puede gastar: [[código, días]…], o null si el programa todavía no lo manda. */
const simSaldo = s => (S.simP ? s.saldos && s.saldos[S.simP] : s.saldo) || null;
const simVale = (c, f) => { const m = /^(?:AP|PO)(\d\d)$/.exec(c), a = m && 2000 + +m[1], y = +f.slice(0, 4); return !m || y === a || (y === a + 1 && f.slice(5, 7) === '01'); };
const simCuantos = (b, c) => Object.keys(b).filter(f => b[f] === c).length;
/** Cada día laborable se descuenta de algo que tenga: se respeta lo elegido y lo demás se reparte por orden. Igual que en el motor. */
function simLiga(mapa, saldo) {
  const queda = {}, out = {}, fs = Object.keys(mapa).sort();
  (saldo || []).forEach(x => { queda[x[0]] = x[1]; });
  fs.forEach(f => { out[f] = ''; });
  [1, 0].forEach(eleg => fs.forEach(f => {
    if (out[f] || finde(f)) return;
    const c = (eleg ? [mapa[f]] : Object.keys(queda)).find(x => x && queda[x] > 0 && simVale(x, f));
    if (c) { out[f] = c; queda[c]--; }
  }));
  return out;
}
function simPon(m) { S.simB[simClave()] = simLiga(m, simSaldo(simActual())); S.simC[simClave()] = 1; }
/** Días laborables que no salen de nada que tenga. */
const simSueltos = (m, saldo) => saldo ? Object.keys(m || {}).filter(f => !m[f] && !finde(f)).sort() : [];
function simDia(d) {
  const s = simActual(), b = Object.assign({}, simBorrador(s)), c = S.simT || '';
  if (d in b && c && b[d] !== c && !finde(d)) {
    if (!simVale(c, d)) return brindis('Los ' + c + ' no valen para ese día', true);
    const hay = (simSaldo(s).find(x => x[0] === c) || [0, 0])[1], ya = Object.keys(b).filter(f => b[f] === c).sort();
    if (ya.length >= hay) b[ya.pop()] = '';           // no quedan: se suelta el último que lo tenía
    b[d] = c;
  } else if (d in b) delete b[d]; else b[d] = c;
  simPon(b); pintar();
}
const simRango = s => { const r = []; for (let d = s.d1; d <= s.d2; d = suma(d, 1)) r.push(d); return r; };
/** Cómo queda: por cada día laborable, qué parte de la unidad y de cada departamento se queda. */
function simEval(s, dias) {
  const lab = simRango(s).filter(d => !finde(d)), cuenta = id => s.clase[id] === 1 || (s.cabos1 && s.clase[id] === 2), fuera = {};
  Object.keys(dias).forEach(id => { fuera[id] = new Set(dias[id]); });
  const grupos = [['Toda la unidad', Object.keys(s.clase)]].concat(s.deps).map(g => [g[0], g[1].filter(cuenta)]).filter(g => g[1].length > 1)
    .map(g => ({ n: g[0], ids: g[1], pct: lab.map(d => 100 * g[1].filter(id => !(fuera[id] && fuera[id].has(d))).length / g[1].length) }));
  grupos.forEach(g => { g.peor = g.pct.length ? Math.min(...g.pct) : 100; g.malos = g.pct.filter(x => x < s.min).length; });
  const dia = {};
  lab.forEach((d, i) => { const p = Math.min(100, ...grupos.map(g => g.pct[i])); dia[d] = { p: p, n: p >= s.min ? 'ok' : p >= s.min - 10 ? 'warn' : 'bad', g: grupos.filter(g => g.pct[i] < s.min).map(g => [g.n, g.pct[i]]) }; });
  const bien = lab.filter(d => dia[d].p >= s.min).length;
  return { lab: lab, dia: dia, grupos: grupos, bien: bien, nota: lab.length ? Math.floor(100 * bien / lab.length) : 100 };
}
const corta = d => aFecha(d).getDate() + ' ' + MESES[aFecha(d).getMonth()].slice(0, 3);
const simEstado = s => s.cerrada ? ['INOPERATIVO', 'CERRADA'] : s.abierta ? ['OPERATIVO', 'TODOS LO VEN'] : ['CONDICIONAL', 'A CIEGAS'];
function vSim() {
  const l = S.d.simulacros, jefe = jefeSim();
  if (!simActual()) S.sim = l.length === 1 && S.sim === undefined ? l[0].id : '';
  const s = simActual();
  if (!s) return (jefe ? '<div class="acciones" style="margin:0 0 16px"><button class="b azul" data-acc="simNueva">Nueva simulación</button></div>' : '') + (l.map(x => { const e = simEstado(x); return '<div class="bloque" data-acc="sim" data-id="' + x.id + '" style="cursor:pointer"><div class="fila"><b class="crece">' + h(x.nombre) + '</b><span class="est ' + e[0] + '">' + e[1] + '</span></div><div class="dim peq">Del ' + corta(x.d1) + ' al ' + corta(x.d2) + (S.d.ficha ? ' · ' + (x.mios ? plural(Object.keys(x.mios).length, 'día mandado', 'días mandados') : 'no has mandado nada') : '') + '</div></div>'; }).join('') || '<div class="vacio">No hay ninguna simulación.' + (jefe ? ' Crea una y cada uno pondrá sus días desde el móvil.' : '') + '</div>');
  const e = simEstado(s), yo = simQuien(), b = yo ? simBorrador(s) : {}, tocado = S.simC && S.simC[simClave()], puedo = yo && (!s.cerrada || jefe);
  let t = '<div class="bloque"><div class="fila"><b class="crece">' + h(s.nombre) + '</b><span class="est ' + e[0] + '">' + e[1] + '</span></div><div class="dim peq">Del ' + corta(s.d1) + ' al ' + corta(s.d2) + '. Tiene que quedarse al menos el ' + s.min + ' %.</div>' +
    (l.length > 1 || jefe ? '<button class="chip" style="margin-top:10px" data-acc="simLista">Ver todas</button>' : '') + '</div>';
  if (s.aviso && s.aviso[0] !== 'cambiado') t += '<div class="bloque ausentes"><b>' + (s.aviso[0] === 'pide' ? 'La oficina te pide que cambies tus días' : 'La oficina ha cambiado tus días') + '</b>' + (s.aviso[1] ? '<p style="margin:6px 0 0">«' + h(s.aviso[1]) + '»</p>' : '') + '<p class="peq" style="margin:6px 0 0">' + h(s.aviso[2]) + '</p>' + (s.aviso[0] === 'puesto' ? '<div class="acciones"><button class="b sec" data-acc="simVisto">Enterado</button></div>' : '') + '</div>';
  if (jefe) t += simMando(s);
  let ev = null, dias = null;
  if (s.dias) {
    dias = Object.assign({}, s.dias); if (yo && (tocado || dias[yo])) dias[yo] = Object.keys(b);
    ev = simEval(s, dias); t += simResultado(s, ev, tocado);
  }
  if (yo) t += simCalendario(s, b, ev, puedo, tocado);
  return t + (ev ? simTabla(s, ev, dias) : '<p class="dim peq">Ahora cada uno pone los suyos sin ver los de los demás. Cuando la oficina lo abra, verás los de todos y si cuadra.</p>');
}
function simMando(s) {
  const faltan = S.d.gente.filter(g => !s.dias[g[0]]), f = (k, v, t, et, c) => '<button class="b ' + c + '" data-acc="simFase" data-k="' + k + '" data-v="' + v + '" data-t="' + t + '">' + et + '</button>';
  const av = Object.keys(s.avisos || {}).filter(id => s.avisos[id][0] !== 'puesto');
  const mal = S.d.gente.map(g => [g, simSueltos(s.liga[g[0]], s.saldos[g[0]]).length]).filter(x => x[1]);
  return '<div class="bloque"><h2>Oficina<span class="der">' + (S.d.gente.length - faltan.length) + ' de ' + S.d.gente.length + ' han mandado</span></h2>' +
    (faltan.length ? '<p class="peq dim" style="margin-top:0">Faltan: ' + h(faltan.map(g => g[2]).join(', ')) + '</p>' : '') +
    (mal.length ? '<div class="aviso">' + punto('warn') + '<span>Han puesto más días de los que les quedan:</span></div><div class="elige">' + mal.map(x => '<button class="chip" data-acc="simPer" data-p="' + x[0][0] + '">' + h(x[0][2]) + ' · ' + x[1] + ' sin ligar</button>').join('') + '</div>' : '') +
    av.map(id => '<div class="lin" style="flex-wrap:wrap"><button class="crece" style="all:unset;cursor:pointer;flex:1" data-acc="simPer" data-p="' + id + '">' + h(quien(id)[2]) + '<div class="peq dim">' + h(s.avisos[id][1]) + '</div></button><span class="est ' + (s.avisos[id][0] === 'pide' ? 'CONDICIONAL">TIENE QUE CAMBIAR' : 'OPERATIVO">YA LO HA CAMBIADO') + '</span><button class="chip" data-acc="simQuita" data-p="' + id + '">Quitar</button></div>').join('') +
    '<div class="acciones" style="margin-top:' + (av.length ? 12 : 0) + 'px">' + (s.abierta ? f('abierta', '', 'Ahora cada uno ve solo lo suyo', 'Ocultar a los demás', 'sec') : f('abierta', '1', 'Ya lo ven todos', 'Que todos lo vean', 'azul')) + (s.cerrada ? f('cerrada', '', 'Abierta otra vez', 'Dejar que cambien', 'sec') : f('cerrada', '1', 'Cerrada', 'Cerrar', 'sec')) + '</div>' +
    '<div class="elige" style="margin-top:12px"><button class="chip" data-acc="simEditar">Cambiar fechas o porcentaje</button><button class="chip" data-acc="simBorra">Borrar</button></div></div>';
}
function simResultado(s, ev, tocado) {
  const c = ev.nota === 100 ? 'ok' : ev.nota >= 80 ? 'warn' : 'bad', mal = ev.lab.filter(d => ev.dia[d].g.length);
  return '<div class="bloque"><h2>Cómo cuadra' + (tocado ? '<span class="der">con lo que estás tocando</span>' : '') + '</h2><div class="nota"><b style="color:var(--' + c + ')">' + ev.nota + ' %</b><div>' + (c === 'ok' ? 'Cuadra' : c === 'warn' ? 'Casi cuadra' : 'No cuadra') + '<small>' + ev.bien + ' de ' + ev.lab.length + ' días laborables bien</small></div></div>' +
    ev.grupos.map(g => { const k = g.peor >= s.min ? 'ok' : g.peor >= s.min - 10 ? 'warn' : 'bad'; return '<div class="lin"><div class="crece">' + h(g.n) + ' <span class="dim peq">' + g.ids.length + '</span><div class="peq dim">' + (g.malos ? plural(g.malos, 'día por debajo', 'días por debajo') : 'Bien todos los días') + '</div></div><span class="medidor"><i style="width:' + g.peor + '%;background:var(--' + k + ')"></i><u style="left:' + s.min + '%"></u></span><b class="pc">' + Math.floor(g.peor) + ' %</b></div>'; }).join('') +
    '<p class="dim peq" style="margin:10px 0 0">El porcentaje de cada línea es el de su peor día. Cuentan los cabos y los soldados' + (s.cabos1 ? ', y también los cabos 1º' : '') + '.</p>' +
    (mal.length ? '<details><summary>' + plural(mal.length, 'día que no cuadra', 'días que no cuadran') + '</summary>' + mal.map(d => '<div class="lin"><span class="peq" style="width:88px">' + dl(d) + '</span><span class="crece peq">' + ev.dia[d].g.map(g => h(g[0]) + ' ' + Math.floor(g[1]) + ' %').join(' · ') + '</span></div>').join('') + '</details>' : '') + '</div>';
}
function simCalendario(s, b, ev, puedo, tocado) {
  const n = Object.keys(b).length, q = S.simP ? quien(S.simP)[2] : '', sal = simSaldo(s), mal = new Set(simSueltos(b, sal));
  if (S.simT && !(sal || []).some(x => x[0] === S.simT)) S.simT = '';
  let t = '<div class="bloque" id="simCal"><h2>' + (q ? 'Días de ' + h(q) : 'Tus días') + '<span class="der">' + plural(n, 'día', 'días') + '</span></h2>', mes = '';
  if (puedo) t += '<div class="elige" style="margin:0 0 4px"><button class="chip" data-acc="simTramo">Poner un tramo</button>' + (n ? '<button class="chip" data-acc="simMover">Mover</button><button class="chip" data-acc="simVaciar">Quitar todos</button>' : '') + (q ? '<button class="chip" data-acc="simAvisa">Pedir que lo cambie</button>' : '') + (q && S.d.ficha ? '<button class="chip" data-acc="simPer" data-p="' + S.d.ficha.id + '">Volver a los míos</button>' : '') + '</div>';
  if (puedo && sal) t += '<p class="dim peq" style="margin:10px 0 0">' + (sal.length ? 'De qué se descuentan. Elige uno y toca los días, o deja que se repartan solos.' : 'No ' + (q ? 'le' : 'te') + ' quedan días de ningún tipo.') + '</p><div class="elige">' + (sal.length ? '<button class="chip' + (S.simT ? '' : ' on') + '" data-acc="simTipo" data-c="">Automático</button>' : '') + sal.map(x => { const k = x[1] - simCuantos(b, x[0]); return '<button class="chip' + (S.simT === x[0] ? ' on' : '') + '" data-acc="simTipo" data-c="' + h(x[0]) + '">' + h(x[0]) + ' · ' + plural(k, 'queda', 'quedan') + '</button>'; }).join('') + '</div>';
  if (puedo && !sal) t += '<p class="dim peq">El programa todavía no ha mandado cuántos días ' + (q ? 'le' : 'te') + ' quedan, así que no se descuentan de nada.</p>';
  simRango(s).forEach(d => {
    if (d.slice(0, 7) !== mes) { t += (mes ? '</div>' : '') + '<div class="mesn">' + MESES[aFecha(d).getMonth()] + '</div><div class="cal">' + ['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(x => '<small>' + x + '</small>').join(''); mes = d.slice(0, 7); t += '<span></span>'.repeat((aFecha(d).getDay() + 6) % 7); }
    t += '<button' + (puedo ? ' data-acc="simDia" data-d="' + d + '"' : ' disabled') + ' class="' + (d in b ? 'on ' : '') + (mal.has(d) ? 'sl ' : '') + (finde(d) ? 'fd' : '') + '">' + aFecha(d).getDate() + (b[d] ? '<em>' + h(b[d].slice(0, 5)) + '</em>' : '') + (ev && ev.dia[d] ? '<i style="background:var(--' + ev.dia[d].n + ')"></i>' : '') + '</button>';
  });
  if (mal.size) t += '</div><div class="aviso" style="margin-top:12px">' + punto('warn') + '<span>' + plural(mal.size, 'día laborable no sale', 'días laborables no salen') + ' de nada que ' + (q ? 'tenga' : 'tengas') + ' (con borde rojo). ' + (q ? '' : 'Puedes mandarlo igualmente; la oficina lo verá.') + '</span></div><div>';
  return t + '</div>' + (s.cerrada && !puedo ? '<p class="peq dim">La oficina ya la ha cerrado.</p>' : '') + (puedo ? '<div class="acciones"><button class="b azul" data-acc="simMandar">' + (q ? 'Guardar' : tocado || !s.mios ? 'Mandar a la oficina' : 'Mandado') + '</button></div>' + (tocado ? '<p class="peq" style="color:var(--warn);margin:8px 0 0">Hay cambios sin mandar.</p>' : '') : '') + '</div>';
}
function simTabla(s, ev, dias) {
  const ds = simRango(s), en = {}, jefe = jefeSim(); s.deps.forEach(g => g[1].forEach(id => { en[id] = en[id] || g[0]; }));
  const fila = g => { const x = new Set(dias[g[0]] || []), m = g[0] === simQuien() ? simBorrador(s) : jefe ? s.liga[g[0]] : null, mal = new Set(simSueltos(m, jefe ? s.saldos[g[0]] : s.saldo)), no = !(s.clase[g[0]] === 1 || (s.cabos1 && s.clase[g[0]] === 2)); return '<tr><td class="nom' + (no ? ' dim' : '') + '"' + (jefe ? ' data-acc="simPer" data-p="' + g[0] + '" style="cursor:pointer"' : '') + '>' + h(g[2]) + (dias[g[0]] ? '' : ' <span class="dim">?</span>') + (jefe && s.avisos[g[0]] && s.avisos[g[0]][0] === 'pide' ? ' <span style="color:var(--bad)">●</span>' : '') + '</td>' + ds.map(d => '<td class="' + (x.has(d) ? (no ? 'va no' : 'va') + (mal.has(d) ? ' sl' : '') : finde(d) ? 'fd' : '') + '"></td>').join('') + '</tr>'; };
  const gr = {}; S.d.gente.forEach(g => { (gr[en[g[0]] || 'Sin departamento'] = gr[en[g[0]] || 'Sin departamento'] || []).push(g); });
  return '<h2 class="titulo">Todos</h2><div class="semana sim" data-k="sim' + s.id + '"><table><tr><th class="nom"></th>' + ds.map(d => '<th class="' + (d === S.d.hoy ? 'hoy' : '') + '">' + aFecha(d).getDate() + '<br><small>' + (aFecha(d).getDate() === 1 || d === s.d1 ? MESES[aFecha(d).getMonth()].slice(0, 3) : DIAS[aFecha(d).getDay()][0].toUpperCase()) + '</small></th>').join('') + '</tr><tr><td class="nom"><b>Se queda</b></td>' + ds.map((d, i) => { const k = ev.lab.indexOf(d), g = ev.grupos[0]; return k < 0 || !g ? '<td class="fd"></td>' : '<td class="pcd" style="color:var(--' + ev.dia[d].n + ')">' + Math.floor(g.pct[k]) + '</td>'; }).join('') + '</tr>' +
    Object.keys(gr).sort((a, b) => (a === 'Sin departamento') - (b === 'Sin departamento') || a.localeCompare(b)).map(k => '<tr class="gr"><td class="nom">' + h(k) + '</td><td colspan="' + ds.length + '"></td></tr>' + gr[k].map(fila).join('')).join('') + '</table></div><p class="dim peq">El color del porcentaje es el del departamento que peor está ese día. En gris, los que no cuentan. Con «?», los que no han mandado nada.' + (jefe ? ' Con borde rojo, los días que no salen de nada que tenga. El punto rojo es a quien le has pedido que cambie. Toca un nombre para cambiar sus días o pedírselo.' : '') + '</p>';
}
function simTramo() {
  const s = simActual(), lim = 'type="date" required min="' + s.d1 + '" max="' + s.d2 + '"';
  const hj = hoja('<h3>Poner un tramo</h3><form><div class="dos"><div>' + campo('d1', 'Desde', '', lim) + '</div><div>' + campo('d2', 'Hasta', '', lim) + '</div></div><div class="acciones"><button type="button" class="b sec" data-cerrar>Cancelar</button><button class="b azul">Poner</button></div></form>');
  alGuardar(hj, async f => {
    const a = f.d1.value, z = f.d2.value; if (z < a) return brindis('La segunda fecha va después de la primera', true);
    const b = Object.assign({}, simBorrador(s)); for (let d = a; d <= z && d <= s.d2; d = suma(d, 1)) if (d >= s.d1 && !(d in b)) b[d] = S.simT || '';
    simPon(b); cerrar(); pintar();
  });
}
/** Los días seguidos que hay puestos: [primero, último] */
function simTramos(b) { const t = []; Object.keys(b).sort().forEach(d => { const u = t[t.length - 1]; if (u && suma(u[1], 1) === d) u[1] = d; else t.push([d, d]); }); return t; }
function simMover() {
  const s = simActual(), b = Object.assign({}, simBorrador(s)), t = simTramos(b);
  const hj = hoja('<h3>Mover días</h3><form><label class="et">Cuáles</label><select class="campo" name="t">' + t.map((x, i) => '<option value="' + i + '">' + (x[0] === x[1] ? dl(x[0]) : dl(x[0]) + ' al ' + dl(x[1])) + '</option>').join('') + '</select>' + campo('d', 'Que empiecen el', '', 'type="date" required min="' + s.d1 + '" max="' + s.d2 + '"') + '<div class="acciones"><button type="button" class="b sec" data-cerrar>Cancelar</button><button class="b azul">Mover</button></div></form>');
  alGuardar(hj, async f => {
    const x = t[+f.t.value], n = Math.round((aFecha(x[1]) - aFecha(x[0])) / 864e5); if (suma(f.d.value, n) > s.d2) return brindis('No caben: se salen de la simulación', true);
    const era = []; for (let i = 0; i <= n; i++) { era.push(b[suma(x[0], i)]); delete b[suma(x[0], i)]; }
    era.forEach((c, i) => { b[suma(f.d.value, i)] = c; });
    simPon(b); cerrar(); pintar();
  });
}
function simAvisa() {
  const p = S.simP, hj = hoja('<h3>Pedir a ' + h(quien(p)[2]) + ' que lo cambie</h3><form>' + campo('x', 'Motivo (si quieres ponerlo)', '', 'maxlength="200"') + '<p class="dim peq">Le saldrá en rojo al entrar en la web.</p><div class="acciones"><button type="button" class="b sec" data-cerrar>Cancelar</button><button class="b azul">Avisar</button></div></form>');
  alGuardar(hj, async f => { await hacer('simAviso', { id: S.sim, personaId: p, texto: f.x.value }); cerrar(); pintar(); brindis('Avisado'); });
}
function simMandar() {
  const s = simActual(), n = simSueltos(simBorrador(s), simSaldo(s)).length;
  if (!n) return simManda();
  const hj = hoja('<h3>Hay ' + plural(n, 'día sin ligar', 'días sin ligar') + '</h3><form><p>' + (S.simP ? 'Son más días de los que le quedan.' : 'Son más días de los que te quedan. Puedes mandarlo igualmente: a la oficina también le saldrá el aviso.') + '</p><div class="acciones"><button type="button" class="b sec" data-cerrar>Volver</button><button class="b azul">' + (S.simP ? 'Guardar igualmente' : 'Mandar igualmente') + '</button></div></form>');
  alGuardar(hj, async () => { cerrar(); await simManda(); });
}
async function simManda() {
  const s = simActual(), k = simClave(), p = { id: s.id, fechas: simBorrador(s) };
  if (S.simP) p.personaId = S.simP;
  try { await hacer('simDias', p); S.simC[k] = 0; pintar(); brindis(S.simP ? 'Guardado' : 'Mandado a la oficina'); } catch (e) {}
}
async function simHacer(a, p, t) { try { await hacer(a, Object.assign({ id: S.sim }, p)); pintar(); brindis(t); } catch (e) {} }
function simBorra() {
  const s = simActual(), hj = hoja('<h3>¿Borrar «' + h(s.nombre) + '»?</h3><form><p class="dim">Se pierden los días que ha mandado cada uno.</p><div class="acciones"><button type="button" class="b sec" data-cerrar>Volver</button><button class="b azul">Borrar</button></div></form>');
  alGuardar(hj, async () => { await hacer('simBorrar', { id: s.id }); cerrar(); S.sim = ''; pintar(); brindis('Borrada'); });
}
/** La que toca ahora y la otra: Navidad de septiembre al 10 de enero; verano, el resto del año. */
function temporada() {
  const a = +S.d.hoy.slice(0, 4), m = S.d.hoy.slice(5), na = m <= '01-10' ? a - 1 : a, ve = m > '08-31' ? a + 1 : a;
  const l = [['verano ' + ve, ve + '-07-01', ve + '-08-31'], ['Navidad ' + na, na + '-12-15', (na + 1) + '-01-10']];
  return m > '08-31' || m <= '01-10' ? l.reverse() : l;
}
function simFicha(s) {
  const tipos = temporada().map(t => ['Vacaciones de ' + t[0], t[1], t[2]]).map(t => [t[0], t[1] < S.d.hoy ? S.d.hoy : t[1], t[2]]);
  const v = s || { nombre: tipos[0][0], d1: tipos[0][1], d2: tipos[0][2], min: 50 };
  const hj = hoja('<h3>' + (s ? 'Cambiar la simulación' : 'Nueva simulación') + '</h3><form>' + (s ? '' : '<div class="elige">' + tipos.map((t, i) => '<button type="button" class="chip" data-t="' + i + '">' + t[0] + '</button>').join('') + '</div>') + campo('nombre', 'Nombre', v.nombre, 'required maxlength="60"') +
    '<div class="dos"><div>' + campo('d1', 'Desde', v.d1, 'type="date" required') + '</div><div>' + campo('d2', 'Hasta', v.d2, 'type="date" required') + '</div></div>' + campo('minimo', 'Cuánta gente tiene que quedarse, en %', v.min, 'type="number" min="1" max="100" required') +
    '<label class="fila" style="gap:10px;margin-top:14px"><input type="checkbox" name="cabos1"' + (s && s.cabos1 ? ' checked' : '') + '> Contar también a los cabos 1º</label><p class="dim peq">Cuentan los cabos y los soldados, en toda la unidad y en cada departamento.</p><div class="acciones"><button type="button" class="b sec" data-cerrar>Cancelar</button><button class="b azul">' + (s ? 'Guardar' : 'Crear') + '</button></div></form>');
  const f = hj.querySelector('form');
  hj.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { const t = tipos[b.dataset.t]; f.nombre.value = t[0]; f.d1.value = t[1]; f.d2.value = t[2]; } });
  alGuardar(hj, async () => { const r = await hacer('simGuardar', { id: s ? s.id : '', nombre: f.nombre.value, d1: f.d1.value, d2: f.d2.value, minimo: f.minimo.value, cabos1: f.cabos1.checked }); cerrar(); S.simC = {}; if (!s) { S.sim = typeof r === 'string' ? r : S.d.simulacros[S.d.simulacros.length - 1].id; S.simP = ''; } pintar(); brindis(s ? 'Guardada' : 'Creada. Ya pueden poner sus días'); });
}

/* ---------------- solicitudes ---------------- */
const toca = s => (s.conmigo && s.estado === 'companero') || (S.d.solicitudes.jefe && s.estado === 'oficina');
const porContestar = () => S.d.solicitudes ? S.d.solicitudes.lista.filter(toca).length : 0;
const ESTADO = { companero: ['CONDICIONAL', 'ESPERA AL COMPAÑERO'], oficina: ['CONDICIONAL', 'ESPERA A LA OFICINA'], aceptada: ['OPERATIVO', 'ACEPTADA'], rechazada: ['INOPERATIVO', 'RECHAZADA'], anulada: ['CONDICIONAL', 'ANULADA'] };
const dl = f => { const d = aFecha(f); return DIAS[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3); };
const codigo = c => '<span class="cod" style="' + pinta(c) + '">' + h(c) + '</span>';
function tarjetaSol(s) {
  const d = s.d, e = ESTADO[s.estado], ti = s.suya ? 'Tú' : s.de;
  let t = '<div class="bloque"><div class="fila"><b class="crece">' + h(ti) + (s.t === 'dias' ? (s.suya ? ' pides ' : ' pide ') + plural(d.f.length, 'día', 'días') : (s.suya ? ' propones' : ' propone') + ' un cambio') + '</b><span class="est ' + e[0] + '">' + e[1] + '</span></div>';
  if (s.t === 'dias') t += '<div class="elige">' + codigo(d.c) + d.f.map(f => '<span class="chip">' + dl(f) + '</span>').join('') + '</div>' +
    (s.dias || []).map(x => '<div class="lin"><div class="crece">' + h(largo(x[0])) + '</div><span class="peq ' + (x[1] ? '' : 'dim') + '">' + plural(x[1], 'ya falta', 'ya faltan') + '</span>' + (x[2] ? '<span class="peq" style="color:var(--warn)">tiene ' + h(x[2]) + '</span>' : '') + '</div>').join('');
  else {
    const con = s.conmigo ? 'Tú' : s.con, a = (n, f, c, de) => '<div class="lin">' + codigo(c) + '<div class="crece">' + h(dl(f)) + '</div><span class="peq">' + h(de) + ' → <b>' + h(n) + '</b></span></div>';
    t += a(con, d.f, d.c, ti) + (d.f2 ? a(ti, d.f2, d.c2, con) : '');
  }
  t += (s.nota ? '<p class="peq" style="margin:8px 0 0">«' + h(s.nota) + '»</p>' : '') + (s.quien ? '<p class="peq dim" style="margin:8px 0 0">' + (s.estado === 'aceptada' ? 'Aceptada' : 'Contestada') + ' por ' + h(s.quien) + (s.respuesta ? ': «' + h(s.respuesta) + '»' : '') + '</p>' : '');
  if (toca(s)) t += '<div class="acciones"><button class="b mal" data-acc="noSol" data-id="' + s.id + '">' + (s.estado === 'oficina' ? 'Rechazar' : 'No puedo') + '</button><button class="b azul" data-acc="siSol" data-id="' + s.id + '">Aceptar</button></div>';
  else if (s.suya && (s.estado === 'companero' || s.estado === 'oficina')) t += '<div class="acciones"><button class="b sec" data-acc="anulaSol" data-id="' + s.id + '">Anular</button></div>';
  return t + '</div>';
}
function vSolicitudes() {
  const l = S.d.solicitudes.lista, a = l.filter(toca), viva = s => s.estado === 'companero' || s.estado === 'oficina', b = l.filter(s => !toca(s) && viva(s)), c = l.filter(s => !viva(s));
  const trozo = (t, x) => x.length ? '<h2 class="titulo">' + t + '</h2><div class="columnas">' + x.map(tarjetaSol).join('') + '</div>' : '';
  return (S.d.ficha ? '<div class="secciones"><button class="secc" style="--c:#35c9d6" data-acc="pedirDias"><span class="ic">' + ICON.dias + '</span><span><b>Pedir días</b><small>Libres y permisos</small></span></button><button class="secc" style="--c:#ff8fd0" data-acc="pedirCambio"><span class="ic">' + ICON.solicitudes + '</span><span><b>Cambiar servicio</b><small>Con un compañero</small></span></button></div>' : '') +
    (trozo('Por contestar', a) + trozo('En espera', b) + trozo('Contestadas este mes', c) || '<div class="vacio">No hay solicitudes.</div>');
}
function pedirDias() {
  const p = S.d.solicitudes.puedo;
  if (!p.length) return brindis('No te quedan días que pedir', true);
  const hj = hoja('<h3>Pedir días</h3><form><label class="et">Qué días</label><select class="campo" name="codigo">' + p.map(x => '<option value="' + h(x[0]) + '">' + h(x[0]) + (x[1] === null ? '' : ' · ' + plural(x[1], 'te queda', 'te quedan')) + '</option>').join('') + '</select>' +
    '<div class="dos">' + '<div>' + campo('d1', 'Desde', '', 'type="date" required min="' + S.d.hoy + '"') + '</div><div>' + campo('d2', 'Hasta', '', 'type="date" min="' + S.d.hoy + '"') + '</div></div><div class="elige" data-dias style="margin-top:14px"></div>' +
    campo('nota', 'Nota para la oficina (si hace falta)', '', 'maxlength="200"') + '<div class="acciones"><button type="button" class="b sec" data-cerrar>Cancelar</button><button class="b azul">Pedir</button></div></form>');
  const f = hj.querySelector('form'), caja = hj.querySelector('[data-dias]'); let sel = {};
  const pinta2 = () => { const k = Object.keys(sel).sort(); caja.innerHTML = k.map(d => '<button type="button" class="chip ' + (sel[d] ? 'on' : '') + '" data-dia="' + d + '">' + dl(d) + '</button>').join('') + (k.length ? '<p class="dim peq" style="width:100%;margin:4px 0 0">' + plural(k.filter(d => sel[d]).length, 'día', 'días') + '. Toca uno para quitarlo o ponerlo. Los AP no cuentan fines de semana ni festivos.</p>' : ''); };
  const rango = () => { sel = {}; let d = f.d1.value; const fin = f.d2.value > d ? f.d2.value : d, ap = /^AP/.test(norma(f.codigo.value)); for (let i = 0; d && d <= fin && i < 40; i++, d = suma(d, 1)) sel[d] = !(ap && finde(d)); pinta2(); };
  f.d1.onchange = f.d2.onchange = f.codigo.onchange = rango;
  caja.onclick = e => { const b = e.target.closest('[data-dia]'); if (b) { sel[b.dataset.dia] = !sel[b.dataset.dia]; pinta2(); } };
  alGuardar(hj, async () => { await hacer('pedirDias', { codigo: f.codigo.value, fechas: Object.keys(sel).filter(d => sel[d]), nota: f.nota.value }); cerrar(); S.pest = 'solicitudes'; pintar(); brindis('Pedido. Te contestará la oficina'); });
}
function pedirCambio() {
  const yo = S.d.ficha.id, mios = S.d.turnos.filter(x => x[0] === yo && x[1] >= S.d.hoy).sort((a, b) => a[1] < b[1] ? -1 : 1);
  if (!mios.length) return brindis('No tienes servicios que cambiar', true);
  const op = (l, t) => t + l.map(x => '<option value="' + x[1] + '|' + h(x[2]) + '">' + h(x[2]) + ' · ' + dl(x[1]) + '</option>').join('');
  const hj = hoja('<h3>Cambiar un servicio</h3><form><label class="et">El servicio que quieres dejar</label><select class="campo" name="mio">' + op(mios, '') + '</select><label class="et">Quién te lo hace</label><select class="campo" name="con" required><option value="">Elige…</option>' + S.d.gente.filter(g => g[0] !== yo).map(g => '<option value="' + g[0] + '">' + h(g[2] + (g[1] ? ' (' + g[1] + ')' : '')) + '</option>').join('') + '</select>' +
    '<label class="et">A cambio, tú haces</label><select class="campo" name="suyo"></select>' + campo('nota', 'Nota (si hace falta)', '', 'maxlength="200"') + '<p class="dim peq">Primero lo acepta tu compañero y después la oficina. Hasta entonces el servicio sigue siendo tuyo.</p><div class="acciones"><button type="button" class="b sec" data-cerrar>Cancelar</button><button class="b azul">Proponer</button></div></form>');
  const f = hj.querySelector('form'), pon = () => { f.suyo.innerHTML = op(S.d.turnos.filter(x => x[0] === f.con.value && x[1] >= S.d.hoy).sort((a, b) => a[1] < b[1] ? -1 : 1), '<option value="">Nada, me lo hace sin más</option>'); };
  f.con.onchange = pon; pon();
  alGuardar(hj, async () => {
    const m = f.mio.value.split('|'), s = f.suyo.value.split('|');
    await hacer('pedirCambio', { f: m[0], c: m[1], con: f.con.value, f2: s[1] ? s[0] : '', c2: s[1] || '', nota: f.nota.value });
    cerrar(); S.pest = 'solicitudes'; pintar(); brindis('Propuesto. Falta que lo acepte tu compañero');
  });
}
async function contesta(id, si, respuesta) {
  const s = S.d.solicitudes.lista.find(x => x.id === id); if (!s) return;
  try { await hacer(s.estado === 'oficina' ? 'decidir' : 'contestar', { id: id, si: si, respuesta: respuesta || '' }); cerrar(); brindis(si ? 'Aceptada' : 'Contestada'); } catch (e) {}
  if (!document.querySelector('.velo')) pintar();
}
function noSol(id) {
  const hj = hoja('<h3>¿Por qué no?</h3><form>' + campo('r', 'Motivo (lo verá quien lo ha pedido)', '', 'maxlength="200"') + '<div class="acciones"><button type="button" class="b sec" data-cerrar>Volver</button><button class="b azul">Enviar</button></div></form>');
  alGuardar(hj, f => contesta(id, false, f.r.value));
}

/* ---------------- calendario del móvil ---------------- */
function bloqueCal() {
  if (!S.d.ficha || S.d.cal === undefined) return '';
  if (!S.d.cal) return '<div class="bloque"><h2>Tus servicios en el calendario del móvil</h2><p class="peq dim" style="margin-top:0">Se crea un enlace solo para ti. Tus servicios quedarán también en tu cuenta de Apple o de Google.</p><div class="acciones"><button class="b azul" data-acc="cal">Crear mi enlace</button></div></div>';
  const u = API + '?cal=' + encodeURIComponent(S.d.cal), w = u.replace(/^https?:/, 'webcal:');
  return '<div class="bloque"><h2>Tus servicios en el calendario del móvil</h2><div class="acciones" style="margin-top:0"><a class="b azul" href="' + h(w) + '">iPhone</a><a class="b sec" target="_blank" rel="noopener" href="https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(w) + '">Google</a><button class="b sec" data-acc="copiaCal" data-u="' + h(u) + '">Copiar enlace</button></div>' +
    '<p class="peq dim">En el iPhone, al añadirlo, apaga «Eliminar alarmas» para que te avise la víspera a las 20:00. No le pases el enlace a nadie: enseña tus servicios.</p><button class="b mal mini" data-acc="quitaCal">Anular el enlace</button></div>';
}

/* ---------------- lista de ordenanza ---------------- */
function vOrdenanza() {
  const l = S.d.ordenanza || [], o = l.find(x => x.fecha === S.orde) || l[l.length - 1];
  if (!o) return SIN;
  return (l.length > 1 ? '<div class="segm" style="margin-top:0">' + l.map(x => '<button data-acc="orde" data-d="' + x.fecha + '" class="' + (x === o ? 'on' : '') + '">' + (x.fecha === S.d.hoy ? 'Hoy' : 'Mañana') + '</button>').join('') + '</div>' : '') +
    '<div class="bloque"><h2>' + h(largo(o.fecha)) + '<span class="der dim">' + plural(o.lista.length, 'persona', 'personas') + '</span></h2>' +
    (o.lista.map((x, i) => '<div class="lin"><span class="dim num">' + (i + 1) + '</span><div class="crece">' + h(x[1]) + '<div class="dim peq">' + h(x[0]) + '</div></div>' + (x[2] ? x[2].split(' + ').map(c => '<span class="cod" style="' + pinta(c) + '">' + h(c) + '</span>').join('') : '') + '</div>').join('') || '<div class="vacio">No viene nadie ese día.</div>') + '</div>' +
    ((o.faltan || []).length ? '<div class="bloque ausentes"><h2>No están<span class="der">' + o.faltan.length + '</span></h2>' + o.faltan.map(x => '<div class="lin"><div class="crece">' + h(x[1]) + '<div class="peq">' + h(x[0]) + '</div></div><span class="peq">' + h(x[2]) + '</span></div>').join('') + '</div>' : '') +
    '<p class="dim peq">Quien trabaja ese día y está en la primera formación. En rojo, los que no están: quien libra, el soldado de Estado Mayor y los de autobús. Datos del ' + fmtHora(S.d.gs.t) + '.</p>';
}

/* ---------------- personal ---------------- */
function vPersonal() { return chipsDep() + '<div class="partido"><div><input id="busca" class="buscar" placeholder="Buscar por nombre o departamento…" value="' + h(S.busca) + '"><div id="lista">' + listaP() + '</div></div><div class="panelf" id="panelf"><div class="vacio">Elige a alguien de la lista para ver su ficha.</div></div></div>'; }
function listaP() {
  const q = norma(S.busca);
  const l = filtrados().filter(p => !q || norma(p.nombre + ' ' + p.alias + ' ' + p.deps).includes(q));
  if (!l.length) return '<div class="vacio">' + (S.d.gs.t ? 'Nadie con ese nombre.' : 'Todavía no se han traído los datos de Gestión de servicios.') + '</div>';
  return '<div class="bloque">' + l.map(p => {
    const a = avisosDe(p);
    return '<div class="lin' + (S.sel === p.id ? ' sel' : '') + '" data-ficha="' + p.id + '" style="cursor:pointer">' + cara(p) + '<div class="crece"><b style="font-weight:500">' + h(p.nombre) + '</b><div class="dim peq">' + h([p.rango].concat((p.deps || '').split('|')).filter(Boolean).join(' · ')) + '</div></div>' +
      (p.conflicto ? '<span class="est INOPERATIVO">DIFERENTE</span>' : p.cambiado ? '<span class="est CONDICIONAL">SIN PASAR</span>' : '') + (a.length ? punto(a[0][0]) : '') + '<span class="dim">›</span></div>';
  }).join('') + '</div>';
}
const ancho = () => matchMedia('(min-width: 1100px)').matches;
function ficha(id) {
  if (S.pest === 'personal' && ancho()) { S.sel = id; pintar(); return; }
  ponFicha(hoja(''), id, true);
}
function ponFicha(hj, id, suelta) {
  const p = S.d.personas.find(x => x.id === id); if (!p) return;
  const a = avisosDe(p);
  let dice = null; try { dice = p.conflicto ? JSON.parse(p.conflicto.slice(1)) : null; } catch (e) {}
  hj.innerHTML = (suelta ? '<div class="asa"></div>' : '') + '<div class="fila" style="margin-bottom:14px">' + cara(p, true) + '<h3 style="margin:0">' + h(p.nombre) + '</h3></div>' + (dice && puede('fichas_editar') ? '<div class="bloque"><h2>No coincide con el programa</h2><p class="peq" style="margin-top:0">El programa dice: ' + h([dice.rango, dice.nombre, dice.alias, (dice.deps || '').split('|').join(', ')].filter(Boolean).join(' · ')) + '</p><div class="acciones"><button class="b sec" data-vale="web">Vale lo de la web</button><button class="b sec" data-vale="programa">Vale lo del programa</button></div></div>' : '') +
    (a.length ? '<div class="bloque">' + a.map(x => '<div class="aviso">' + punto(x[0]) + '<span>' + h(x[1]) + '</span></div>').join('') + '</div>' : '') + datosFicha(p) + '<div style="height:12px"></div>' + bloqueDias(p) + bloqueCaduca(p) + proximos(p) +
    '<div class="acciones">' + (suelta ? '<button class="b sec" data-cerrar>Cerrar</button>' : '') + (puede('fichas_editar') && !p.conflicto ? '<button class="b azul" data-ed>Cambiar datos</button>' : '') + '</div>';
  const e = hj.querySelector('[data-ed]'); if (e) e.onclick = () => editarFicha(p);
  hj.querySelectorAll('[data-vale]').forEach(b => b.onclick = async () => { cerrar(); try { await hacer('resolver', { tipo: 'ficha', personaId: id, vale: b.dataset.vale }); brindis('Resuelto'); } catch (x) {} pintar(); });
}
function proximos(p) {
  if (!puede('serv_ver')) return '';
  const ts = tramos(S.d.servicios.filter(s => s[0] === p.id && s[1] >= S.d.hoy && s[3]).map(s => [s[1], s[3]]).sort((a, b) => a[0] < b[0] ? -1 : 1)).slice(0, 6);
  return '<div class="bloque"><h2>Próximos servicios y días</h2>' + (ts.map(t => '<div class="lin"><span class="cod" style="' + pinta(t.c) + '">' + h(t.c) + '</span><div class="crece dim peq" style="text-align:right">' + h(t.d1 === S.d.hoy ? 'hoy' : largo(t.d1).toLowerCase()) + (t.d2 !== t.d1 ? ' al ' + fmt(t.d2).slice(0, 5) : '') + '</div></div>').join('') || '<div class="dim peq">No tiene nada puesto.</div>') + '</div>';
}

/* ---------------- oficina: días libres, caducidades y recuento ---------------- */
const SIN = '<div class="vacio">Todavía no se han traído los datos de Gestión de servicios.</div>';
const nombreT = p => '<td data-ficha="' + p.id + '">' + h(mote(p)) + '</td>';
function vDias() {
  if (!S.d.gs.t) return SIN;
  const cols = [], g = filtrados();
  const mete = k => { if (!cols.includes(k)) cols.push(k); };
  g.forEach(p => (p.dias.ap || []).forEach(a => mete('AP ' + a[0]))); cols.sort();
  g.forEach(p => (p.dias.otros || []).forEach(a => mete(a[0])));
  const de = (p, k) => (p.dias.ap || []).map(a => ['AP ' + a[0], a[1], a[2]]).concat(p.dias.otros || []).find(a => a[0] === k);
  return chipsDep() + (cols.length ? '<div class="semana cuenta" data-k="dias"><table><tr><th></th>' + cols.map(c => '<th>' + h(c) + '</th>').join('') + '</tr>' + g.map(p => '<tr>' + nombreT(p) + cols.map(c => { const x = de(p, c); return '<td>' + (x ? '<b class="' + (x[1] ? '' : 'cero') + '">' + x[1] + '</b><small> / ' + x[2] + '</small>' : '<small>–</small>') + '</td>'; }).join('') + '</tr>').join('') + '</table></div><p class="dim peq">En grande, los que quedan; después, los que tenía. Toca un nombre para ver en qué fechas ha gastado los AP.</p>' : '<div class="vacio">No hay días apuntados.</div>');
}
function vCaduca() {
  if (!S.d.gs.t) return SIN;
  const l = [];
  filtrados().forEach(p => {
    p.caduca.forEach(c => l.push([p, c[0], c[1]]));
    (p.dias.ap || []).forEach(a => { if (a[1] > 0 && (a[0] + 1) + '-01-31' >= S.d.hoy) l.push([p, plural(a[1], 'AP', 'AP') + ' de ' + a[0] + ' sin gastar', (a[0] + 1) + '-01-31']); });
  });
  l.sort((a, b) => a[2] < b[2] ? -1 : 1);
  const n = x => dif(x[2], S.d.hoy), trozo = (t, c, f) => { const q = l.filter(f); return q.length ? '<div class="bloque"><h2><span class="punto" style="margin:0;background:var(--' + c + ')"></span>' + t + '<span class="der dim">' + q.length + '</span></h2>' + q.map(x => '<div class="lin" data-ficha="' + x[0].id + '" style="cursor:pointer">' + cara(x[0]) + '<div class="crece">' + h(mote(x[0])) + '<div class="dim peq">' + h(x[1]) + '</div></div><span class="peq dim">' + fmt(x[2]) + '</span></div>').join('') + '</div>' : ''; };
  return chipsDep() + ('<div class="columnas">' + trozo('Caducado', 'bad', x => n(x) < 0) + trozo('En 30 días', 'bad', x => n(x) >= 0 && n(x) <= 30) + trozo('En 3 meses', 'warn', x => n(x) > 30 && n(x) <= 90) + '</div>').replace('<div class="columnas"></div>', '<div class="vacio">No caduca nada en los próximos 3 meses.</div>');
}
function vRecuento() {
  if (!S.d.gs.t) return SIN;
  const g = filtrados(), ids = new Set(g.map(p => p.id)), ss = S.d.servicios.filter(s => s[3] && ids.has(s[0])), n = {}, tot = {};
  ss.forEach(s => { const k = norma(s[3]); n[s[0] + ' ' + k] = (n[s[0] + ' ' + k] || 0) + 1; if (grupo(k) === 'SERVICIO') tot[s[0]] = (tot[s[0]] || 0) + 1; });
  const hay = new Set(ss.map(s => norma(s[3]))), cols = (S.d.tipos || []).filter(t => hay.has(norma(t[0]))).map(t => t[0]);
  const max = Math.max(1, ...Object.values(tot));
  return chipsDep() + '<p class="dim peq" style="margin-top:0">Del ' + fmt(suma(S.d.hoy, -7)) + ' al ' + fmt(S.d.gs.d2) + '. Primero, quien tiene menos servicios.</p><div class="semana cuenta" data-k="recuento"><table><tr><th></th><th>Servicios</th>' + cols.map(c => '<th><span class="cod" style="' + pinta(c) + '">' + h(c) + '</span></th>').join('') + '</tr>' +
    g.slice().sort((a, b) => (tot[a.id] || 0) - (tot[b.id] || 0)).map(p => '<tr>' + (puede('fichas_ver') ? nombreT(p) : '<td>' + h(mote(p)) + '</td>') + '<td class="tot"><b>' + (tot[p.id] || 0) + '</b><i style="width:' + Math.round((tot[p.id] || 0) / max * 100) + '%"></i></td>' + cols.map(c => { const x = n[p.id + ' ' + norma(c)]; return '<td>' + (x ? x : '<small>–</small>') + '</td>'; }).join('') + '</tr>').join('') + '</table></div>';
}
function editarFicha(p) {
  const mias = (p.deps || '').split('|');
  const hj = hoja('<h3>Cambiar ficha</h3><form>' + campo('rango', 'Empleo', p.rango) + campo('nombre', 'Nombre completo', p.nombre, 'required') + campo('alias', 'Nombre corto', p.alias) +
    '<label class="et">Departamentos</label><div class="casillas">' + S.d.departamentos.map(d => '<label><input type="checkbox" name="deps" value="' + h(d) + '"' + (mias.includes(d) ? ' checked' : '') + '>' + h(d) + '</label>').join('') + '</div>' + BOTONES + '</form>');
  alGuardar(hj, async f => {
    await hacer('guardarFicha', { id: p.id, rango: f.rango.value, nombre: f.nombre.value, alias: f.alias.value, deps: [...f.querySelectorAll('[name=deps]:checked')].map(x => x.value) });
    cerrar(); pintar(); brindis('Guardado');
  });
}

/* ---------------- pasar datos ---------------- */
function vQR() {
  const n = S.d.pendientes || 0;
  const choques = (S.d.servicios || []).filter(s => s[5]).length + (S.d.personas || []).filter(p => p.conflicto).length;
  return (choques ? '<div class="bloque"><div class="aviso">' + punto('bad') + '<span>' + choques + ' dato' + (choques === 1 ? ' no coincide' : 's no coinciden') + ' con el programa. Míralo' + (choques === 1 ? '' : 's') + ' en Servicios o Personal (marcado «diferente») y elige cuál vale.</span></div></div>' : '') +
    '<div class="bloque"><h2>Del programa a la web</h2><p class="peq dim" style="margin-top:0">En Gestión de servicios: Calendario › «Enviar a la web». Apunta con la cámara a los códigos. También lee los de Vehículos.</p>' +
    '<p class="peq">' + (S.d.gs.t ? 'Lo que hay en la web es del ' + fmtHora(S.d.gs.t) + '.' : 'Todavía no se ha traído nada.') + '</p>' + (puede('serv_editar') || puede('veh_editar') ? '<div class="acciones"><button class="b azul" data-acc="leer">Leer códigos</button></div>' : '') + '</div>' +
    '<div class="bloque"><h2>De la web al programa</h2><p class="peq" style="margin-top:0">' + (n ? n + ' cambio' + (n === 1 ? ' hecho' : 's hechos') + ' aquí que el programa todavía no tiene.' : 'El programa ya tiene todo lo de la web.') + '</p>' +
    (n || (jefeSim() && S.d.simulacros.length) ? (n ? '' : '<p class="peq">Las vacaciones se pueden llevar cuando quieras.</p>') + '<p class="peq dim">En el programa: Calendario › «Recibir de la web». Después vuelve a leer aquí el código del programa y se quitarán de la lista solos.</p><div class="acciones"><button class="b azul" data-acc="sacar">Sacar códigos</button>' + (n ? '<button class="b sec" data-acc="verCambios">Ver la lista</button>' : '') + '</div>' : '') + '</div>' +
    (guardadoEM() ? '<div class="bloque"><h2>Estado Mayor, guardado en este móvil</h2><div class="acciones"><button class="b azul" data-acc="puente">Enseñar códigos</button><button class="b sec" data-acc="borrarPuente">Ya está, borrar</button></div></div>' : '') +
    (admin() ? '<div class="bloque"><h2>Usuarios de Control de Accesos</h2><p class="peq dim" style="margin-top:0">Se leen con el mismo botón «Leer códigos».</p><p class="peq">' + (S.d.ca.t ? 'Los de la web son del ' + fmtHora(S.d.ca.t) + '.' : 'Todavía no se han traído.') + '</p>' + (S.d.ca.t ? '<div class="acciones"><button class="b sec" data-acc="sacarU">Llevarlos a Gestión de servicios</button></div>' : '') + '</div>' : '');
}
function leer() {
  const hj = hoja('<h3>Leer códigos</h3><p class="dim peq">Si hay varios, en el programa pulsa «Pasar solos» y no muevas el móvil.</p><div data-caja></div><div class="acciones"><button class="b sec" data-cerrar>Cancelar</button></div>');
  hj.parentNode._parar = QR.lector(hj.querySelector('[data-caja]'), llega);
}
/* Lo de Estado Mayor lleva nombres de visitas: no sale del móvil. Se guarda aquí un día como mucho y se vuelve a enseñar en el otro ordenador. */
function guardadoEM() {
  try { const p = JSON.parse(localStorage.getItem('web_puente')); if (p && Date.now() - p.cuando < 864e5) return p; } catch (e) {}
  localStorage.removeItem('web_puente'); return null;
}
function puente(p) {
  const hj = hoja('<h3>Pasar al otro ordenador</h3><p class="dim peq">En Gestión de servicios: «Recibir de la web». Estos datos solo están en este móvil; no se mandan a internet.</p><div data-caja></div><div class="acciones"><button class="b azul" data-cerrar>Cerrar</button></div>');
  hj.parentNode._parar = QR.ensenar(hj.querySelector('[data-caja]'), p.t, 'estado_mayor.txt');
}
async function llega(d, textos) {
  cerrar();
  if (d.f === 'EM') {
    const p = { cuando: Date.now(), t: textos };
    localStorage.setItem('web_puente', JSON.stringify(p)); pintar(); return puente(p);
  }
  if (d.f === 'PM' && d.o === 'CA') return admin() ? usuariosCA(d) : brindis('Los usuarios solo los trae el administrador', true);
  if (d.f === 'GSVEH' && d.o === 'app') {
    if (!puede('veh_editar')) return brindis('Es de vehículos y no tienes permiso para cambiarlos', true);
    try { const r = (await hacer('desdePrograma', { sec: 'vehiculos', d: d })).resultado; await api('datos'); pintar(); resumen('Vehículos al día', [r.vehiculos + r.nuevos + ' vehículos con cambios', r.sinPasar ? r.sinPasar + ' datos cambiados en la web se han dejado como estaban, porque el programa aún no los tiene' : '']); } catch (e) {}
    return;
  }
  if (d.f !== 'PM') return brindis('Esos códigos no son de los programas', true);
  if (d.o !== 'GS') return brindis(d.o === 'WEB' ? 'Esos códigos los ha sacado la web' : 'La web todavía no sabe leer esos códigos', true);
  if (!puede('serv_editar')) return brindis('No tienes permiso para traer servicios', true);
  mandar(d, false);
}
async function mandar(d, forzar) {
  let r;
  try { r = (await hacer('desdePrograma', { d: d, forzar: forzar })).resultado; } catch (e) { return; }
  pintar();
  if (r.estado === 'antiguo') {
    const hj = hoja('<h3>Esos datos son antiguos</h3><p>Son del ' + fmtHora(d.t) + ' y la web ya tiene los del ' + fmtHora(r.t) + '. No se ha cambiado nada.</p><div class="acciones"><button class="b azul" data-cerrar>Dejarlo así</button><button class="b sec" data-f>Usarlos igualmente</button></div>');
    hj.querySelector('[data-f]').onclick = () => { cerrar(); mandar(d, true); };
    return;
  }
  resumen(r.cambios || r.confirmados || r.conflictos || r.sim ? 'Web actualizada' : 'Ya estaba al día', [
    r.cambios ? r.cambios + ' cambios traídos del programa' : '', r.confirmados ? r.confirmados + ' cambios de la web ya están en el programa' : '',
    r.pendientes ? r.pendientes + ' cambios de la web siguen sin pasar al programa' : '', r.conflictos ? r.conflictos + ' datos no coinciden: elige cuál vale' : '', r.sim ? 'Vacaciones: puesto lo que la oficina ha hecho en el programa' : '', (r.simNo || []).length ? 'Vacaciones sin tocar porque las han cambiado después: ' + r.simNo.join(', ') : '', 'Datos del ' + fmtHora(d.t)]);
}
async function usuariosCA(d, mas) {
  let r;
  try { r = (await hacer('desdeCA', Object.assign({ d: d }, mas))).resultado; } catch (e) { return; }
  pintar();
  if (r.estado === 'clave') {
    const hj = hoja('<h3>Clave de Control de Accesos</h3><p class="peq">' + (r.mal ? 'La clave no es la de ese programa. ' : 'Solo se pide la primera vez. ') + 'Está en Control de Accesos › Ajustes › QR.</p><form>' + campo('c', 'Clave', '', 'required autocapitalize="characters" autocomplete="off" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX"') + '<div class="acciones"><button type="button" class="b sec" data-cerrar>Cancelar</button><button class="b azul">Seguir</button></div></form>');
    alGuardar(hj, async f => { const c = f.c.value; cerrar(); await usuariosCA(d, { clave: c }); });
    return;
  }
  if (r.estado === 'antiguo') return resumen('Esos usuarios son antiguos', ['La web ya tiene los del ' + fmtHora(r.t) + '. No se ha cambiado nada.']);
  const l = (t, x) => x.length ? '<div class="bloque"><h2>' + t + ' <span class="der dim">' + x.length + '</span></h2><p class="peq" style="margin:0">' + x.map(h).join(', ') + '</p></div>' : '';
  const cuerpo = l('Nuevos', r.nuevos) + l('Se unen a un usuario de la web', r.unidos) + l('Contraseña cambiada', r.claves) + l('Bajas: dejarán de poder entrar', r.bajas) + l('Con la contraseña común: no entran en la web hasta tener una propia', r.comunes) +
    (r.dudosos.length ? '<div class="bloque"><h2>Por aclarar</h2>' + r.dudosos.map(x => '<p class="peq" style="margin:0 0 6px"><b>' + h(x[0]) + '</b> usa «' + h(x[1]) + '», que en la web es de ' + h(x[2]) + '. Si es la misma persona, ponle en Usuarios el mismo nombre completo y vuelve a leer los códigos.</p>').join('') + '</div>' : '');
  if (r.estado === 'hecho') { hoja('<h3>Usuarios al día</h3>' + (cuerpo || '<p>No había nada nuevo.</p>') + '<div class="acciones"><button class="b azul" data-cerrar>Vale</button></div>'); return; }
  const hj = hoja('<h3>Usuarios de Control de Accesos</h3>' + (cuerpo || '<p>No hay nada nuevo.</p>') + '<div class="acciones"><button class="b sec" data-cerrar>Cancelar</button><button class="b azul" data-si>Aplicar</button></div>');
  hj.querySelector('[data-si]').onclick = () => { cerrar(); usuariosCA(d, { aplicar: true }); };
}
async function sacarU() {
  let t;
  try { t = await QR.codificar((await api('usuariosPrograma')).resultado); } catch (e) { return; }
  const hj = hoja('<h3>Usuarios para Gestión de servicios</h3><p class="dim peq">En el programa: Calendario › «Recibir de la web». Las contraseñas van cifradas.</p><div data-caja></div><div class="acciones"><button class="b azul" data-cerrar>Cerrar</button></div>');
  hj.parentNode._parar = QR.ensenar(hj.querySelector('[data-caja]'), t, 'usuarios_' + S.d.hoy + '.txt');
}
function resumen(t, l) { hoja('<h3>' + h(t) + '</h3><ul style="padding-left:20px;line-height:1.7">' + l.filter(Boolean).map(x => '<li>' + h(x) + '</li>').join('') + '</ul><div class="acciones"><button class="b azul" data-cerrar>Vale</button></div>'); }
async function sacar() {
  let t;
  try { t = await QR.codificar((await api('cambios')).resultado); } catch (e) { return brindis(e.message, true); }
  const hj = hoja('<h3>Llevar al programa</h3><p class="dim peq">En el programa: Calendario › «Recibir de la web». Ponlos delante del lector o de la webcam.</p><div data-caja></div><div class="acciones"><button class="b azul" data-cerrar>Cerrar</button></div>');
  hj.parentNode._parar = QR.ensenar(hj.querySelector('[data-caja]'), t, 'web_' + S.d.hoy + '.txt');
}
async function verCambios() {
  let d;
  try { d = (await api('cambios')).resultado; } catch (e) { return; }
  const n = id => { const p = (S.d.personas || []).find(x => +x.id === id); return p ? mote(p) : '#' + id; };
  const ET = { rango: 'empleo', nombre: 'nombre', alias: 'nombre corto', deps: 'departamentos' };
  const v = x => (x || 'nada').split('|').join(', ');
  hoja('<h3>Cambios sin pasar</h3>' + d.C.map(c => '<div class="lin"><div class="crece"><b>' + h(n(c[0])) + '</b><div class="dim peq">' + h(largo(c[1])) + '</div></div><span class="peq">' + h(v(c[4])) + ' → <b>' + h(v(c[3])) + '</b></span></div>').join('') +
    d.P.map(p => Object.keys(p[1]).map(k => '<div class="lin"><div class="crece"><b>' + h(n(p[0])) + '</b><div class="dim peq">' + h(ET[k] || nombreDato(k.slice(3))) + '</div></div><span class="peq">' + (ET[k] ? h(v(p[1][k][0])) + ' → ' : '') + '<b>' + h(v(p[1][k][1])) + '</b></span></div>').join('')).join('') +
    '<div class="acciones"><button class="b sec" data-cerrar>Cerrar</button></div>');
}

/* ---------------- usuarios ---------------- */
const PERM = [['serv_ver', 'Ver los servicios de todos'], ['serv_editar', 'Cambiar servicios y pasar datos'], ['fichas_ver', 'Ver las fichas de todos'], ['fichas_editar', 'Cambiar fichas'],
  ['veh_ver', 'Ver vehículos'], ['veh_editar', 'Cambiar vehículos'], ['orden_ver', 'Ver siempre la lista de ordenanza (la oficina y los mandos ya la ven)'], ['cantina_admin', 'Administrar la cantina (cobrar, productos, compras)']];
const CORTO = { orden_ver: 've ordenanza', serv_ver: 've servicios', serv_editar: 'servicios', fichas_ver: 've fichas', fichas_editar: 'fichas', veh_ver: 've vehículos', veh_editar: 'vehículos', cantina_admin: 'cantina' };
function vUsuarios() {
  const us = S.d.usuarios.slice().sort((a, b) => b.activo - a.activo || a.nombre.localeCompare(b.nombre, 'es'));
  const sin = S.d.gs.t ? us.filter(u => u.activo && !u.personaId).length : 0;
  return '<div class="acciones" style="margin:0 0 12px"><button class="b sec" data-acc="nuevoU">Nuevo usuario</button></div>' + (sin ? '<p class="peq" style="color:var(--warn)">' + sin + ' sin unir a su ficha: no ven sus servicios ni sus días.</p>' : '') +
    '<div class="bloque">' + us.map(u => '<div class="lin" data-usu="' + u.id + '" style="cursor:pointer' + (u.activo ? '' : ';opacity:.5') + '">' + cara(u) + '<div class="crece"><b>' + h(u.nombre) + '</b><div class="dim peq">' + h(u.usuario) + ' · ' + (u.rol === 'admin' ? 'administrador' : h(u.permisos.map(p => CORTO[p]).join(', ') || 'cantina y su ficha')) + (u.activo ? '' : ' · desactivado') + (S.d.gs.t && u.activo && !u.personaId ? ' · <span style="color:var(--warn)">sin ficha</span>' : '') + '</div></div><span class="dim">›</span></div>').join('') +
    '</div><p class="dim peq">' + (S.d.sinCantina ? 'Todos ven' : 'Todos tienen la cantina y ven') + ' su propia ficha.</p>' +
    '<div class="bloque"><h2>Cantina<span class="der">' + (S.d.sinCantina ? 'desactivada' : 'activada') + '</span></h2><p class="dim peq" style="margin-top:0">' + (S.d.sinCantina ? 'Nadie la ve ni puede entrar. Las cuentas y los productos siguen guardados.' : 'La ven todos los usuarios. Al desactivarla desaparece para todos, sin borrar nada.') + '</p><div class="acciones"><button class="b ' + (S.d.sinCantina ? 'azul' : 'sec') + '" data-acc="cantinaSi" data-si="' + (S.d.sinCantina ? 1 : '') + '">' + (S.d.sinCantina ? 'Activar la cantina' : 'Desactivar la cantina') + '</button></div></div>';
}
function formUsuario(u) {
  const n = u || { nombre: '', usuario: '', permisos: [], rol: 'usuario', activo: true, personaId: '', cumple: '' };
  const hj = hoja('<h3>' + (u ? 'Usuario' : 'Nuevo usuario') + '</h3><form>' + campo('nombre', 'Nombre', n.nombre, 'required') + campo('usuario', 'Usuario para entrar (el apellido)', n.usuario, 'required autocapitalize="none"') +
    '<label class="et">Su ficha</label><select class="campo" name="personaId"><option value="">Sin unir</option>' + S.d.personas.map(p => '<option value="' + p.id + '"' + (p.id === n.personaId ? ' selected' : '') + '>' + h((p.rango ? p.rango + ' ' : '') + p.nombre) + '</option>').join('') + '</select>' +
    '<label class="et">Además de la cantina y su ficha, puede</label><div class="casillas">' + PERM.map(p => '<label><input type="checkbox" name="perm" value="' + p[0] + '"' + (n.permisos.includes(p[0]) ? ' checked' : '') + '>' + p[1] + '</label>').join('') +
    '<label><input type="checkbox" name="admin"' + (n.rol === 'admin' ? ' checked' : '') + '>Administrador: todo, y también los usuarios</label>' + (u ? '<label><input type="checkbox" name="activo"' + (n.activo ? ' checked' : '') + '>Cuenta activa</label>' : '') + '</div>' + BOTONES + '</form>' +
    (u ? '<div class="acciones"><button class="b sec" data-re>Nueva contraseña provisional</button></div>' : ''));
  alGuardar(hj, async f => {
    const r = await hacer('guardarUsuario', { id: u ? u.id : '', nombre: f.nombre.value, usuario: f.usuario.value, personaId: f.personaId.value, cumple: n.cumple, rol: f.admin.checked ? 'admin' : 'usuario',
      activo: u ? f.activo.checked : true, permisos: [...f.querySelectorAll('[name=perm]:checked')].map(x => x.value) });
    cerrar(); pintar(); if (r.resultado.provisional) provisional(r.resultado); else brindis('Guardado');
  });
  const re = hj.querySelector('[data-re]');
  if (re) re.onclick = async () => { if (!confirm('Se le cerrará la sesión y tendrá que entrar con una contraseña nueva. ¿Seguir?')) return; try { const r = await hacer('reiniciarClave', { id: u.id }); pintar(); provisional(r.resultado); } catch (e) {} };
}
function provisional(r) { hoja('<h3>Pásale estos datos</h3><p class="dim peq">No se vuelven a enseñar.</p><div class="datos"><div class="dato"><small>Usuario</small><b>' + h(r.usuario) + '</b></div><div class="dato"><small>Contraseña</small><b>' + h(r.provisional) + '</b></div></div><div class="acciones"><button class="b azul" data-cerrar>Vale</button></div>'); }

/* ---------------- cuenta ---------------- */
const COLOR = { simulador: '#ffb84d', parte: '#c9d4e5', turnos: '#4dd0a0', solicitudes: '#ff8fd0', ordenanza: '#ff9d4d', dias: '#35c9d6', caduca: '#ff6b81', recuento: '#a98bff', cantina: '#b5c24a', vehiculos: '#4d8bff', qr: '#2fd27a', usuarios: '#ffc24a', cuenta: '#9fb0dd' };
function vMas(ps) {
  return '<div class="secciones">' + ps.map(p => { const d = '<span class="ic">' + ICON[p[0]] + '</span><span><b>' + h(p[1]) + '</b></span>', c = 'class="secc" style="--c:' + COLOR[p[0]] + '"'; return ENLACE[p[0]] ? '<a ' + c + ' href="' + ENLACE[p[0]] + '">' + d + '</a>' : '<button ' + c + ' data-pest="' + p[0] + '">' + d + '</button>'; }).join('') + '</div>';
}
function vCuenta() {
  return '<div class="bloque fila">' + cara(S.d.yo, true) + '<div><b>' + h(S.d.yo.nombre) + '</b><div class="dim peq">Usuario: ' + h(S.d.yo.usuario) + '</div></div></div>' + (S.d.yo.debeCambiar ? '<p class="peq" style="color:var(--warn)">Tienes una contraseña provisional: pon una tuya.</p>' : '') +
    (distinta() ? '<div class="bloque"><div class="aviso">' + punto('warn') + '<span>' + AVISO_CA + '</span></div></div>' : S.d.yo.ca && S.d.yo.ca.estado === 'igual' ? '<p class="peq dim">Es la misma contraseña que en Control de Accesos.</p>' : '') +
    (admin() ? '' : '<div class="acciones"><button class="b sec" data-acc="verClave">Ver mi contraseña</button></div>') +
    '<div class="acciones"><button class="b sec" data-acc="clave">Cambiar contraseña</button><button class="b mal" data-acc="salir">Salir</button></div><div style="height:18px"></div>' + bloqueCal() + '<p class="dim peq" style="margin-top:22px">En el móvil, «Añadir a pantalla de inicio» la deja como una app.</p>';
}
async function verClave() {
  let r;
  try { r = (await api('verClave')).resultado; } catch (e) { return; }
  hoja('<h3>Tu contraseña</h3><div class="datos"><div class="dato"><small>' + (distinta() ? 'En la web' : 'Contraseña') + '</small><b>' + h(r.web) + '</b></div>' +
    (distinta() ? '<div class="dato"><small>En Control de Accesos</small><b>' + (h(r.ca) || 'es otra') + '</b></div>' : '') + '</div>' +
    (distinta() ? '<p class="peq" style="color:var(--warn)">' + AVISO_CA + '</p>' : '') + '<p class="dim peq">Da igual escribirla en mayúsculas o en minúsculas. No se la enseñes a nadie.</p><div class="acciones"><button class="b azul" data-cerrar>Ocultar</button></div>');
}
function clave() {
  const hj = hoja('<h3>Cambiar contraseña</h3><form>' + campo('actual', 'La de ahora', '', 'type="password" autocomplete="current-password" required') + campo('nueva', 'La nueva (8 caracteres como mínimo)', '', 'type="password" autocomplete="new-password" minlength="8" required') + BOTONES + '</form>');
  alGuardar(hj, async f => { await hacer('cambiarClave', { actual: f.actual.value, nueva: f.nueva.value, huella: await huella(f.nueva.value) }); cerrar(); await comprobarCA(); pintar(); brindis('Contraseña cambiada'); });
}

/* ---------------- toques ---------------- */
const ACC = {
  todos: () => { S.todos = true; pintar(); },
  recargar: () => api('datos').then(() => { S.pedido = 0; traerResumenes(); pintar(); brindis('Actualizado'); }).catch(() => {}),
  vista: d => { S.vista = d.v; pintar(); }, orde: d => { S.orde = d.d; pintar(); }, dep: d => { S.dep = d.d; pintar(); }, mover: d => { S.dia = suma(S.dia, +d.n); pintar(); }, hoy: () => { S.dia = S.d.hoy; pintar(); },
  cantinaSi: d => { hacer('cantinaSi', { si: !!d.si }).then(() => { S.pedido = 0; pintar(); brindis(d.si ? 'Cantina activada' : 'Cantina desactivada'); }).catch(() => {}); },
  sim: d => { S.sim = d.id; S.simP = ''; S.pest = 'simulador'; pintar(); scrollTo(0, 0); }, simLista: () => { S.sim = ''; pintar(); }, simNueva: () => simFicha(), simEditar: () => simFicha(simActual()),
  simDia: d => simDia(d.d), simTipo: d => { S.simT = d.c; pintar(); }, simTramo: simTramo, simVaciar: () => { simPon({}); pintar(); },
  simMandar: simMandar, simMover: simMover, simAvisa: simAvisa, simQuita: d => { hacer('simAviso', { id: S.sim, personaId: d.p, quitar: true }).then(() => { pintar(); brindis('Quitado'); }).catch(() => {}); },
  simVisto: () => { hacer('simVisto', { id: S.sim }).then(pintar).catch(() => {}); }, simFase: d => simHacer('simFase', { [d.k]: d.v === '1' }, d.t), simBorra: simBorra,
  simPer: d => { S.simP = d.p === (S.d.ficha && S.d.ficha.id) ? '' : d.p; pintar(); const c = document.getElementById('simCal'); if (c) c.scrollIntoView({ block: 'start' }); },
  semana: d => { S.semana = d.d; pintar(); }, turno: d => { S.turno = d.d; pintar(); }, pedirDias: pedirDias, pedirCambio: pedirCambio, siSol: d => contesta(d.id, true), noSol: d => noSol(d.id),
  anulaSol: d => hacer('anular', { id: d.id }).then(() => { pintar(); brindis('Anulada'); }).catch(() => {}),
  cal: () => hacer('enlaceCal').then(pintar).catch(() => {}), quitaCal: () => hacer('enlaceCal', { quitar: true }).then(() => { pintar(); brindis('Enlace anulado'); }).catch(() => {}),
  copiaCal: d => navigator.clipboard.writeText(d.u).then(() => brindis('Copiado')).catch(() => brindis('No se ha podido copiar', true)),
  misDatos: misDatos, leer: leer, sacar: sacar, verCambios: verCambios, nuevoU: () => formUsuario(), clave: clave, verClave: verClave, sacarU: sacarU,
  puente: () => { const p = guardadoEM(); if (p) puente(p); }, borrarPuente: () => { localStorage.removeItem('web_puente'); pintar(); },
  salir: () => { api('salir', {}, true).catch(() => {}).then(fuera); }
};
raiz.addEventListener('click', e => {
  const t = s => e.target.closest(s); let x;
  if ((x = t('[data-pest]'))) { S.pest = x.dataset.pest; pintar(); scrollTo(0, 0); }
  else if ((x = t('[data-acc]'))) ACC[x.dataset.acc](x.dataset);
  else if ((x = t('[data-celda]'))) celda(...x.dataset.celda.split('|'));
  else if ((x = t('[data-ficha]'))) ficha(x.dataset.ficha);
  else if ((x = t('[data-usu]'))) formUsuario(S.d.usuarios.find(u => u.id === x.dataset.usu));
});
raiz.addEventListener('input', e => { if (e.target.id === 'busca') { S.busca = e.target.value; document.getElementById('lista').innerHTML = listaP(); } });

/* ---------------- arranque ---------------- */
const refrescar = () => api('datos', {}, true).then(() => { comprobarCA(); traerResumenes(); if (!document.querySelector('.velo') && document.activeElement.id !== 'busca') pintar(); }).catch(() => { if (!S.d) pintar(); });
if (S.token) { ['cantina', 'vehiculos'].forEach(leerResumen); try { S.d = JSON.parse(localStorage.getItem('web_copia')); } catch (e) {} if (S.d) pintar(); refrescar(); } else pintar();
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.token && S.d) refrescar(); });
})();
