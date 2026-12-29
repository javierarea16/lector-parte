/* WEB ÚNICA · entrada, mi ficha, servicios, personal y usuarios. La cantina y los vehículos se abren aparte con la misma sesión. */
(function () {
'use strict';

const PARAM = new URLSearchParams(location.search).get('api');
const API = PARAM || window.WEB_API || '';
const S = { token: localStorage.getItem('web_token') || '', d: null, sello: 0, pest: 'inicio', dia: '', vista: 'dia', busca: '', ocupado: 0 };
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
  recarga: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/></svg>'
};

/* ---------------- comunicación ---------------- */
async function api(accion, datos, callado) {
  S.ocupado++; carga();
  try {
    let j;
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ accion: accion, token: S.token, sec: 'web' }, datos || {})) });
      j = await r.json();
    } catch (e) { throw new Error('Sin conexión con el servidor'); }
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
function fuera() { S.token = ''; S.d = null; S.sello = 0; ['web_token', 'web_puente', 'web_copia', 'web_cantina_copia', 'web_veh_copia', 'cantina_fotos'].forEach(k => localStorage.removeItem(k)); cerrar(); pintar(); }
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
function paginas() {
  const p = [['inicio', 'Inicio']];
  if (puede('serv_ver')) p.push(['servicios', 'Servicios']);
  if (puede('fichas_ver')) p.push(['personal', 'Personal']);
  if (puede('serv_editar') || puede('fichas_editar')) p.push(['qr', 'Pasar datos']);
  if (admin()) p.push(['usuarios', 'Usuarios']);
  p.push(['cuenta', 'Mi cuenta']);
  return p;
}
function pintar() {
  if (!S.token || !S.d) return entrada();
  const ps = paginas();
  if (S.pest !== 'mas' && !ps.some(p => p[0] === S.pest)) S.pest = 'inicio';
  const cortas = ps.length > 5 ? ps.slice(0, 4).concat([['mas', 'Más']]) : ps;
  const enMas = ps.slice(4).some(p => p[0] === S.pest) && ps.length > 5;
  const y = document.querySelector('.semana') ? document.querySelector('.semana').scrollTop : 0;
  const vista = { inicio: vInicio, servicios: vServicios, personal: vPersonal, qr: vQR, usuarios: vUsuarios, cuenta: vCuenta, mas: () => vMas(ps.slice(4)) }[S.pest];
  const tit = S.pest === 'inicio' ? 'Hola, ' + S.d.yo.nombre.split(' ')[0] : S.pest === 'mas' ? 'Más' : ps.find(p => p[0] === S.pest)[1];
  raiz.innerHTML = '<div class="app"><aside class="lateral"><div class="marca"><img src="../vehiculos/logo.png" alt=""><div><b>Gestión de Servicios</b><small>Web</small></div></div>' +
    ps.map(p => '<button data-pest="' + p[0] + '" class="' + (S.pest === p[0] ? 'on' : '') + '">' + ICON[p[0]] + h(p[1]) + '</button>').join('') + '</aside>' +
    '<main class="cuerpo"><div class="cab"><div class="crece"><h1>' + h(tit) + '</h1><div class="fecha">' + h(largo(S.d.hoy)) + '</div></div><div class="botones"><button class="redondo" data-acc="recargar" title="Actualizar">' + ICON.recarga + '</button></div></div>' +
    vista() + '</main><nav class="nav">' + cortas.map(p => '<button data-pest="' + p[0] + '" class="' + (S.pest === p[0] || (p[0] === 'mas' && enMas) ? 'on' : '') + '">' + ICON[p[0]] + h(p[1]) + '</button>').join('') + '</nav></div>';
  const s = document.querySelector('.semana'); if (s) s.scrollTop = y;
}

async function entrada() {
  raiz.innerHTML = '<div class="entrada"><img src="../vehiculos/logo.png" alt=""><div class="t1">POLICÍA MILITAR</div><div class="t2">Gestión de Servicios</div><div id="form" class="dim">Conectando…</div></div>';
  const caja = document.getElementById('form');
  if (!API) { caja.textContent = 'Falta conectar la web con su hoja de Google.'; return; }
  let hay;
  try { hay = (await api('hola', {}, true)).hayUsuarios; } catch (e) { caja.textContent = 'No se puede conectar. Revisa la conexión.'; return; }
  if (!hay) { caja.textContent = 'Todavía no hay usuarios. En la hoja de Google: menú Web › Traer datos de las webs antiguas.'; return; }
  caja.className = '';
  caja.innerHTML = '<form>' + campo('usuario', 'Usuario', '', 'autocomplete="username" autocapitalize="none" required') + campo('clave', 'Contraseña', '', 'type="password" autocomplete="current-password" required') +
    '<div class="acciones"><button class="b azul">Entrar</button></div></form>';
  alGuardar(caja, async f => {
    const u = f.usuario.value, c = f.clave.value;
    let r = await api('entrar', { usuario: u, clave: c });
    if (r.sal) r = await api('entrar', { usuario: u, clave: c, huella: await huella(c, r.sal) });      // la de Control de Accesos
    S.token = r.token; localStorage.setItem('web_token', r.token);
    await api('datos'); S.pest = S.d.yo.debeCambiar ? 'cuenta' : 'inicio'; pintar(); comprobarCA();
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
function vInicio() {
  const f = S.d.ficha;
  let html = '';
  if (S.d.yo.debeCambiar) html += '<div class="bloque"><div class="aviso">' + punto('warn') + '<span>Tienes una contraseña provisional. Cámbiala en «Mi cuenta».</span></div></div>';
  const av = f ? avisosDe(f) : [];
  if (distinta()) av.unshift(['warn', AVISO_CA]);
  if (av.length) html += '<div class="bloque"><h2>Avisos</h2>' + av.map(a => '<div class="aviso">' + punto(a[0]) + '<span>' + h(a[1]) + '</span></div>').join('') + '</div>';
  const q = PARAM ? '?api=' + encodeURIComponent(PARAM) : '';
  html += '<div class="secciones"><a class="secc" href="cantina/' + q + '"><img src="../cantina/logo-mini.webp" alt="">Cantina</a>' +
    (puede('veh_ver') ? '<a class="secc" href="vehiculos/' + q + '">' + ICON.vehiculos + 'Vehículos</a>' : '') +
    (puede('serv_ver') ? '<button class="secc" data-pest="servicios" style="--c:#2fd27a">' + ICON.servicios + 'Servicios</button>' : '') +
    (puede('fichas_ver') ? '<button class="secc" data-pest="personal" style="--c:#ffc24a">' + ICON.personal + 'Personal</button>' : '') + '</div>';
  if (!f) return html + '<div class="bloque"><h2>Mi ficha</h2><p class="dim" style="margin:0">' + (S.d.gs.t ? 'Tu usuario todavía no está unido a tu ficha. Pídeselo al administrador.' : 'Todavía no se han traído los datos de Gestión de servicios.') + '</p></div>';
  html += '<div class="bloque"><h2>Mis servicios <span class="der dim">hasta el ' + fmt(S.d.gs.d2) + '</span></h2>' + (f.servicios.length ? tramos(f.servicios).slice(0, S.todos ? 999 : 7).map(t => {
    const d = aFecha(t.d1), n = dif(t.d1, S.d.hoy);
    return '<div class="serv"><div class="dia' + (finde(t.d1) ? ' finde' : '') + '"><small>' + DIAS[d.getDay()].slice(0, 3) + '</small><b>' + d.getDate() + '</b><small>' + MESES[d.getMonth()].slice(0, 3) + '</small></div><div class="crece"><span class="cod" style="' + pinta(t.c) + '">' + h(t.c) + '</span>' +
      (t.d2 !== t.d1 ? '<div class="dim peq" style="margin-top:3px">hasta el ' + h(largo(t.d2).toLowerCase()) + '</div>' : '') + '</div><span class="dim peq">' + (n <= 0 ? 'hoy' : n === 1 ? 'mañana' : 'en ' + n + ' días') + '</span></div>';
  }).join('') + (!S.todos && tramos(f.servicios).length > 7 ? '<div class="acciones"><button class="b sec" data-acc="todos">Ver todos</button></div>' : '') : '<div class="vacio">No tienes servicios puestos.</div>') + '</div>';
  html += bloqueDias(f) + bloqueCaduca(f) +
    '<div class="bloque"><h2>Mi ficha</h2>' + datosFicha(f) + '</div><p class="dim peq">Datos de Gestión de servicios del ' + fmtHora(S.d.gs.t) + '. Si algo está mal, avisa al administrador.</p>';
  return html;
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
  const sem = S.vista === 'semana', l = lunes(S.dia);
  let html = '<div class="segm" style="margin-top:0"><button data-acc="vista" data-v="dia" class="' + (sem ? '' : 'on') + '">Por día</button><button data-acc="vista" data-v="semana" class="' + (sem ? 'on' : '') + '">Semana</button></div>' +
    '<div class="paso"><button class="redondo" data-acc="mover" data-n="' + (sem ? -7 : -1) + '">‹</button><b>' + h(sem ? fmt(l).slice(0, 5) + ' al ' + fmt(suma(l, 6)) : largo(S.dia)) + '</b><button class="redondo" data-acc="mover" data-n="' + (sem ? 7 : 1) + '">›</button>' +
    (S.dia !== S.d.hoy ? '<button class="chip" data-acc="hoy">Hoy</button>' : '') + '</div>';
  const m = {};
  S.d.servicios.forEach(s => { (m[s[0] + s[1]] = m[s[0] + s[1]] || []).push(s); });
  const ev = S.d.eventos.filter(e => sem ? e[2] <= suma(l, 6) && e[3] >= l : e[2] <= S.dia && e[3] >= S.dia);
  const fs = (sem ? Array.from({ length: 7 }, (_, i) => suma(l, i)) : [S.dia]).filter(festivo);
  if (fs.length) html += '<div class="bloque"><h2>Festivo</h2>' + fs.map(d => '<div class="aviso">' + punto('warn') + '<span>' + h(festivo(d)) + (sem ? ' <span class="dim peq">' + h(largo(d).toLowerCase()) + '</span>' : '') + '</span></div>').join('') + '</div>';
  if (ev.length) html += '<div class="bloque"><h2>Eventos</h2>' + ev.map(e => '<div class="aviso">' + punto('info') + '<span>' + h(e[0]) + ' <span class="dim peq">' + fmt(e[2]) + (e[3] !== e[2] ? ' al ' + fmt(e[3]) : '') + '</span></span></div>').join('') + '</div>';
  if (!S.d.gs.t) return html + '<div class="vacio">Todavía no se han traído los datos de Gestión de servicios.</div>';
  if (!sem) {
    const g = {};
    S.d.personas.forEach(p => (m[p.id + S.dia] || []).forEach(s => { if (s[3]) (g[s[3]] = g[s[3]] || []).push([p, s]); }));
    const orden = (S.d.tipos || []).map(t => norma(t[0]));
    const claves = Object.keys(g).sort((a, b) => (orden.indexOf(norma(a)) + 1 || 999) - (orden.indexOf(norma(b)) + 1 || 999));
    html += claves.map(c => '<div class="bloque"><h2><span class="cod" style="letter-spacing:0;' + pinta(c) + '">' + h(c) + '</span><span class="der dim">' + g[c].length + '</span></h2>' +
      g[c].map(x => '<div class="lin" ' + (puede('serv_editar') ? 'data-celda="' + x[0].id + '|' + S.dia + '" style="cursor:pointer"' : '') + '><span class="dim peq" style="width:52px">' + h(x[0].rango) + '</span><div class="crece">' + h(mote(x[0])) + '</div>' + marca(x[1]) + '</div>').join('') + '</div>').join('') || '<div class="vacio">Nadie tiene servicio este día.</div>';
    const libres = S.d.personas.filter(p => !(m[p.id + S.dia] || []).some(s => s[3]));
    if (puede('serv_editar') && libres.length) html += '<div class="bloque"><h2>Sin nada puesto <span class="der dim">' + libres.length + '</span></h2><div class="elige">' + libres.map(p => '<button class="chip" style="font-weight:500" data-celda="' + p.id + '|' + S.dia + '">' + h(mote(p)) + '</button>').join('') + '</div></div>';
    return html;
  }
  const ds = Array.from({ length: 7 }, (_, i) => suma(l, i));
  return html + '<div class="semana"><table><tr><th></th>' + ds.map(d => '<th class="' + (d === S.d.hoy ? 'hoy ' : '') + (finde(d) ? 'finde' : '') + '">' + 'DLMXJVS'[aFecha(d).getDay()] + ' ' + aFecha(d).getDate() + '</th>').join('') + '</tr>' +
    S.d.personas.map(p => '<tr><td>' + h(mote(p)) + '</td>' + ds.map(d => '<td ' + (finde(d) ? 'class="finde" ' : '') + (puede('serv_editar') ? 'data-celda="' + p.id + '|' + d + '"' : '') + '>' +
      (m[p.id + d] || []).map(s => '<span class="c ' + (s[5] ? 'choque' : s[4] ? 'pend' : '') + '" style="' + (s[3] ? pinta(s[3]) : 'color:var(--dim)') + '">' + (h(s[3]) || 'quitado') + '</span>').join('') + '</td>').join('') + '</tr>').join('') + '</table></div>' +
    (puede('serv_editar') ? '<p class="dim peq">Toca una casilla para cambiarla. Con borde discontinuo: cambiado aquí y todavía sin pasar al programa. En rojo: el programa dice otra cosa.</p>' : '');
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

/* ---------------- personal ---------------- */
function vPersonal() { return '<input id="busca" class="buscar" placeholder="Buscar por nombre o departamento…" value="' + h(S.busca) + '"><div id="lista">' + listaP() + '</div>'; }
function listaP() {
  const q = norma(S.busca);
  const l = S.d.personas.filter(p => !q || norma(p.nombre + ' ' + p.alias + ' ' + p.deps).includes(q));
  if (!l.length) return '<div class="vacio">' + (S.d.gs.t ? 'Nadie con ese nombre.' : 'Todavía no se han traído los datos de Gestión de servicios.') + '</div>';
  return '<div class="bloque">' + l.map(p => {
    const a = avisosDe(p);
    return '<div class="lin" data-ficha="' + p.id + '" style="cursor:pointer"><span class="dim peq" style="width:52px">' + h(p.rango) + '</span><div class="crece"><b style="font-weight:500">' + h(p.nombre) + '</b><div class="dim peq">' + h((p.deps || '').split('|').join(', ')) + '</div></div>' +
      (p.conflicto ? '<span class="est INOPERATIVO">DIFERENTE</span>' : p.cambiado ? '<span class="est CONDICIONAL">SIN PASAR</span>' : '') + (a.length ? punto(a[0][0]) : '') + '<span class="dim">›</span></div>';
  }).join('') + '</div>';
}
function ficha(id) {
  const p = S.d.personas.find(x => x.id === id); if (!p) return;
  const a = avisosDe(p);
  let dice = null; try { dice = p.conflicto ? JSON.parse(p.conflicto.slice(1)) : null; } catch (e) {}
  const hj = hoja('<h3>' + h(p.nombre) + '</h3>' + (dice && puede('fichas_editar') ? '<div class="bloque"><h2>No coincide con el programa</h2><p class="peq" style="margin-top:0">El programa dice: ' + h([dice.rango, dice.nombre, dice.alias, (dice.deps || '').split('|').join(', ')].filter(Boolean).join(' · ')) + '</p><div class="acciones"><button class="b sec" data-vale="web">Vale lo de la web</button><button class="b sec" data-vale="programa">Vale lo del programa</button></div></div>' : '') +
    (a.length ? '<div class="bloque">' + a.map(x => '<div class="aviso">' + punto(x[0]) + '<span>' + h(x[1]) + '</span></div>').join('') + '</div>' : '') + datosFicha(p) + '<div style="height:12px"></div>' + bloqueDias(p) + bloqueCaduca(p) +
    '<div class="acciones"><button class="b sec" data-cerrar>Cerrar</button>' + (puede('fichas_editar') && !p.conflicto ? '<button class="b azul" data-ed>Cambiar datos</button>' : '') + '</div>');
  const e = hj.querySelector('[data-ed]'); if (e) e.onclick = () => editarFicha(p);
  hj.querySelectorAll('[data-vale]').forEach(b => b.onclick = async () => { cerrar(); try { await hacer('resolver', { tipo: 'ficha', personaId: id, vale: b.dataset.vale }); brindis('Resuelto'); } catch (x) {} pintar(); });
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
    (n ? '<p class="peq dim">En el programa: Calendario › «Recibir de la web». Después vuelve a leer aquí el código del programa y se quitarán de la lista solos.</p><div class="acciones"><button class="b azul" data-acc="sacar">Sacar códigos</button><button class="b sec" data-acc="verCambios">Ver la lista</button></div>' : '') + '</div>' +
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
  resumen(r.cambios || r.confirmados || r.conflictos ? 'Web actualizada' : 'Ya estaba al día', [
    r.cambios ? r.cambios + ' cambios traídos del programa' : '', r.confirmados ? r.confirmados + ' cambios de la web ya están en el programa' : '',
    r.pendientes ? r.pendientes + ' cambios de la web siguen sin pasar al programa' : '', r.conflictos ? r.conflictos + ' datos no coinciden: elige cuál vale' : '', 'Datos del ' + fmtHora(d.t)]);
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
    d.P.map(p => Object.keys(p[1]).map(k => '<div class="lin"><div class="crece"><b>' + h(n(p[0])) + '</b><div class="dim peq">' + ET[k] + '</div></div><span class="peq">' + h(v(p[1][k][0])) + ' → <b>' + h(v(p[1][k][1])) + '</b></span></div>').join('')).join('') +
    '<div class="acciones"><button class="b sec" data-cerrar>Cerrar</button></div>');
}

/* ---------------- usuarios ---------------- */
const PERM = [['serv_ver', 'Ver los servicios de todos'], ['serv_editar', 'Cambiar servicios y pasar datos'], ['fichas_ver', 'Ver las fichas de todos'], ['fichas_editar', 'Cambiar fichas'],
  ['veh_ver', 'Ver vehículos'], ['veh_editar', 'Cambiar vehículos'], ['cantina_admin', 'Administrar la cantina (cobrar, productos, compras)']];
const CORTO = { serv_ver: 've servicios', serv_editar: 'servicios', fichas_ver: 've fichas', fichas_editar: 'fichas', veh_ver: 've vehículos', veh_editar: 'vehículos', cantina_admin: 'cantina' };
function vUsuarios() {
  const us = S.d.usuarios.slice().sort((a, b) => b.activo - a.activo || a.nombre.localeCompare(b.nombre, 'es'));
  const sin = S.d.gs.t ? us.filter(u => u.activo && !u.personaId).length : 0;
  return '<div class="acciones" style="margin:0 0 12px"><button class="b sec" data-acc="nuevoU">Nuevo usuario</button></div>' + (sin ? '<p class="peq" style="color:var(--warn)">' + sin + ' sin unir a su ficha: no ven sus servicios ni sus días.</p>' : '') +
    '<div class="bloque">' + us.map(u => '<div class="lin" data-usu="' + u.id + '" style="cursor:pointer' + (u.activo ? '' : ';opacity:.5') + '"><div class="crece"><b>' + h(u.nombre) + '</b><div class="dim peq">' + h(u.usuario) + ' · ' + (u.rol === 'admin' ? 'administrador' : h(u.permisos.map(p => CORTO[p]).join(', ') || 'cantina y su ficha')) + (u.activo ? '' : ' · desactivado') + (S.d.gs.t && u.activo && !u.personaId ? ' · <span style="color:var(--warn)">sin ficha</span>' : '') + '</div></div><span class="dim">›</span></div>').join('') +
    '</div><p class="dim peq">Todos tienen la cantina y ven su propia ficha, sin poder cambiarla.</p>';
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
function vMas(ps) { return '<div class="bloque">' + ps.map(p => '<div class="lin" data-pest="' + p[0] + '" style="cursor:pointer;padding:14px 0"><span class="redondo">' + ICON[p[0]] + '</span><div class="crece"><b>' + h(p[1]) + '</b></div><span class="dim">›</span></div>').join('') + '</div>'; }
function vCuenta() {
  return '<div class="bloque"><b>' + h(S.d.yo.nombre) + '</b><div class="dim peq">Usuario: ' + h(S.d.yo.usuario) + '</div></div>' + (S.d.yo.debeCambiar ? '<p class="peq" style="color:var(--warn)">Tienes una contraseña provisional: pon una tuya.</p>' : '') +
    (distinta() ? '<div class="bloque"><div class="aviso">' + punto('warn') + '<span>' + AVISO_CA + '</span></div></div>' : S.d.yo.ca && S.d.yo.ca.estado === 'igual' ? '<p class="peq dim">Es la misma contraseña que en Control de Accesos.</p>' : '') +
    (admin() ? '' : '<div class="acciones"><button class="b sec" data-acc="verClave">Ver mi contraseña</button></div>') +
    '<div class="acciones"><button class="b sec" data-acc="clave">Cambiar contraseña</button><button class="b mal" data-acc="salir">Salir</button></div><p class="dim peq" style="margin-top:22px">En el móvil, «Añadir a pantalla de inicio» la deja como una app.</p>';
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
  recargar: () => api('datos').then(() => { pintar(); brindis('Actualizado'); }).catch(() => {}),
  vista: d => { S.vista = d.v; pintar(); }, mover: d => { S.dia = suma(S.dia, +d.n); pintar(); }, hoy: () => { S.dia = S.d.hoy; pintar(); },
  leer: leer, sacar: sacar, verCambios: verCambios, nuevoU: () => formUsuario(), clave: clave, verClave: verClave, sacarU: sacarU,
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
const refrescar = () => api('datos', {}, true).then(() => { comprobarCA(); if (!document.querySelector('.velo') && document.activeElement.id !== 'busca') pintar(); }).catch(() => { if (!S.d) pintar(); });
if (S.token) { try { S.d = JSON.parse(localStorage.getItem('web_copia')); } catch (e) {} if (S.d) pintar(); refrescar(); } else pintar();
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.token && S.d) refrescar(); });
})();
