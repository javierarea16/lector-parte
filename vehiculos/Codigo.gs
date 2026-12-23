/**
 * CONTROL DE VEHÍCULOS · servidor (Google Apps Script)
 *
 * Pega este archivo en Extensiones > Apps Script de una Hoja de cálculo de Google NUEVA
 * y publícalo como Aplicación web (Ejecutar como: Yo · Acceso: Cualquier usuario).
 * Las pestañas de la hoja se crean solas la primera vez.
 *
 * La página (GitHub Pages) habla con este script enviando JSON por POST.
 * Los datos se pasan al programa «Gestión de servicios» y se traen de él con códigos QR.
 */

const ZONA = 'Europe/Madrid';
const VERSION = '1.1';
const DIAS_SESION = 60;

const TABLAS = {
  Usuarios: ['id', 'usuario', 'nombre', 'rol', 'hash', 'sal', 'activo', 'debeCambiar', 'creado'],
  Sesiones: ['token', 'usuarioId', 'expira'],
  Vehiculos: ['id', 'appId', 'nombre', 'matricula', 'clase', 'dep', 'estado', 'ubicacion', 'doc2404', 'itv',
              'itvUltima', 'engraseDias', 'activo', 'cambiado'],
  Fallos: ['id', 'appId', 'vehId', 'categoria', 'descripcion', 'fecha', 'resuelto', 'usuario', 'cambiado'],
  Dotacion: ['id', 'appId', 'vehId', 'nombre', 'cantidad', 'nota', 'borrado', 'cambiado'],
  Km: ['vehId', 'fecha', 'km', 'auto', 'usuario', 'cambiado'],
  Mant: ['id', 'appId', 'vehId', 'fecha', 'tipo', 'km', 'descripcion', 'usuario', 'borrado', 'cambiado'],
  Material: ['id', 'appId', 'tipo', 'nombre', 'codigo', 'nota', 'asignado', 'activo', 'cambiado'],
  Prestamos: ['id', 'appId', 'clase', 'refId', 'unidad', 'responsable', 'desde', 'prevista', 'hasta', 'nota',
              'usuario', 'cambiado'],
  Hist: ['fecha', 'usuario', 'vehId', 'texto'],
  Ajustes: ['clave', 'valor'],
  Registro: ['fecha', 'usuario', 'accion', 'detalle']
};

const ESTADOS = ['OPERATIVO', 'OPERATIVO CONDICIONAL', 'INOPERATIVO'];
const UBICACIONES = ['HANGARES', 'ESCALÓN'];
const DOC2404 = ['DENTRO DE LA CARPETA', 'OFICINA TÉCNICA', 'ESCALÓN'];
const CATEGORIAS = ['LEVE', 'GRAVE'];
const ROLES = ['admin', 'vehiculos', 'oficina'];   // oficina = solo consulta

const SOLO_CONSULTA = { hola: 1, datos: 1 };     // acciones que no escriben nada
const SIN_COPIA = {};                    // pestañas que no van a la copia rápida
const ULTIMAS = { Registro: 300, Hist: 600 };      // historiales a los que solo se añade: se leen las últimas filas

/* ======================= entrada ======================= */

function doGet() {
  return json_({ ok: true, app: 'vehiculos', version: VERSION });
}

function doPost(e) {
  let pet;
  try {
    pet = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'Petición no válida' });
  }
  CACHE_ = {};
  AHORA_ = '';
  SELLO_ = 0;
  try {
    return json_({ ok: true, datos: SOLO_CONSULTA[String(pet.accion || '')] ? consultar_(pet) : guardar_(pet) });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    CACHE_ = {};
  }
}

/** Consultas: salen de la copia rápida, sin esperar turno. Aquí nunca se escribe en la hoja. */
function consultar_(pet) {
  if (!cargarCopia_()) {
    conTurno_(function () { if (!cargarCopia_()) rehacerCopia_(); });
  }
  return despachar_(pet);
}

/** Cambios: de uno en uno, leyendo siempre la hoja de verdad. */
function guardar_(pet) {
  return conTurno_(function () {
    prepararSiHaceFalta_();
    // La página pone un número a cada cambio: si llega repetido (mala cobertura), no se apunta dos veces.
    const op = /^[\w-]{8,60}$/.test(String(pet.op || '')) ? 'op_' + pet.op : '';
    const hecho = op ? memoria_().get(op) : null;
    if (hecho) return { resultado: JSON.parse(hecho), estado: datos_(sesion_(pet.token)) };
    SELLO_ = Date.now();
    const res = despachar_(pet);
    try {
      guardarTodo_();
      SpreadsheetApp.flush();
    } catch (err) {
      olvidarCopia_();
      throw err;
    }
    actualizarCopia_();
    if (op && res && res.resultado !== undefined) {
      try { memoria_().put(op, JSON.stringify(res.resultado), 21600); } catch (err) { /* solo es una ayuda */ }
    }
    return res;
  });
}

function conTurno_(f) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
  } catch (err) {
    throw new Error('El servidor está ocupado, prueba otra vez');
  }
  try { return f(); } finally { lock.releaseLock(); }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

const PUBLICAS = {
  hola: function () { return { hayUsuarios: leer_('Usuarios').length > 0, version: VERSION }; },
  primerAdmin: primerAdmin_,
  entrar: entrar_
};

const LECTURA = {          // cualquiera con sesión
  datos: function (p, yo) { return datos_(yo); },
  salir: salir_,
  cambiarClave: cambiarClave_,
  paraPrograma: paraPrograma_
};

const EDICION = {          // admin y vehículos
  guardarVehiculo: guardarVehiculo_,
  bajaVehiculo: bajaVehiculo_,
  estado: estado_,
  falloNuevo: falloNuevo_,
  falloResolver: falloResolver_,
  km: km_,
  mant: mant_,
  mantBorrar: mantBorrar_,
  dotacion: dotacion_,
  dotacionBorrar: dotacionBorrar_,
  material: material_,
  materialBaja: materialBaja_,
  prestar: prestar_,
  devolver: devolver_,
  desdePrograma: desdePrograma_
};

const ADMIN = {
  guardarUsuario: guardarUsuario_,
  reiniciarClave: reiniciarClave_
};

function despachar_(p) {
  const a = String(p.accion || '');
  if (PUBLICAS[a]) return PUBLICAS[a](p);
  const yo = sesion_(p.token);
  let r;
  if (LECTURA[a]) {
    r = LECTURA[a](p, yo);
    return a === 'datos' || a === 'salir' ? r : { resultado: r, estado: a === 'paraPrograma' ? null : datos_(yo) };
  }
  if (EDICION[a]) {
    if (yo.rol === 'oficina') throw new Error('Tu usuario es solo de consulta');
    r = EDICION[a](p, yo);
  } else if (ADMIN[a]) {
    if (yo.rol !== 'admin') throw new Error('Solo el administrador puede hacer esto');
    r = ADMIN[a](p, yo);
  } else {
    throw new Error('Acción desconocida');
  }
  return { resultado: r, estado: datos_(yo) };
}

/* ======================= copia rápida =======================
 * Leer la hoja es lento, así que se guarda una copia de todas las pestañas en la memoria
 * de Apps Script (CacheService, privada de este script). Se renueva con cada cambio, al
 * editar la hoja a mano (onEdit) y, como mucho, cada MINUTOS_COPIA minutos.
 */

const MINUTOS_COPIA = 20;
const TROZO = 90000;       // CacheService admite 100 KB por valor
const MAX_TROZOS = 60;

let AHORA_ = '';
let SELLO_ = 0;            // cuándo se leyó o cambió la hoja; la página descarta lo más antiguo

function memoria_() { return CacheService.getScriptCache(); }

/** Google la llama sola cuando alguien edita la hoja a mano. */
function onEdit() { olvidarCopia_(); }

function olvidarCopia_() { memoria_().remove('copia'); }

function leerCopia_() {
  try {
    const m = memoria_();
    const cab = JSON.parse(m.get('copia') || 'null');
    if (!cab || cab.version !== VERSION) return null;
    const claves = [];
    for (let i = 0; i < cab.trozos; i++) claves.push('copia_' + cab.sello + '_' + i);
    const v = m.getAll(claves);
    let t = '';
    for (let i = 0; i < claves.length; i++) {
      if (!v[claves[i]]) return null;
      t += v[claves[i]];
    }
    const bytes = Utilities.base64Decode(t);
    return { sello: cab.sello, tablas: JSON.parse(Utilities.ungzip(Utilities.newBlob(bytes, 'application/x-gzip')).getDataAsString('UTF-8')) };
  } catch (err) {
    return null;
  }
}

function cargarCopia_() {
  const c = leerCopia_();
  if (!c) return false;
  Object.keys(c.tablas).forEach(function (n) { CACHE_[n] = tablaDe_(c.tablas[n]); });
  SELLO_ = c.sello;
  return true;
}

function tablaDe_(t) {
  const cols = t.cols;
  return { base: t.base, nuevas: [], sucias: [], filas: t.filas.map(function (v) {
    const o = {};
    cols.forEach(function (c, i) { o[c] = v[i]; });
    return o;
  }) };
}

function guardarCopia_(anterior) {
  const tablas = {};
  Object.keys(TABLAS).forEach(function (n) {
    if (SIN_COPIA[n]) return;
    if (!CACHE_[n] && anterior && anterior[n]) { tablas[n] = anterior[n]; return; }
    const cols = TABLAS[n];
    const todas = leer_(n);
    const quita = ULTIMAS[n] ? Math.max(0, todas.length - ULTIMAS[n]) : 0;
    tablas[n] = { cols: cols, base: CACHE_[n].base + quita,
                  filas: todas.slice(quita).map(function (f) { return cols.map(function (c) { return f[c]; }); }) };
  });
  try {
    const z = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(tablas), 'application/json')).getBytes());
    const n = Math.ceil(z.length / TROZO);
    if (n > MAX_TROZOS) throw new Error('copia demasiado grande');
    const v = {};
    for (let i = 0; i < n; i++) v['copia_' + SELLO_ + '_' + i] = z.slice(i * TROZO, (i + 1) * TROZO);
    memoria_().putAll(v, MINUTOS_COPIA * 60 + 60);
    memoria_().put('copia', JSON.stringify({ version: VERSION, sello: SELLO_, trozos: n }), MINUTOS_COPIA * 60);
  } catch (err) {
    olvidarCopia_();       // sin copia todo funciona igual, solo que más despacio
  }
}

/** Lee la hoja entera y deja hecha la copia (siempre con el turno cogido). */
function rehacerCopia_() {
  prepararSiHaceFalta_();
  CACHE_ = {};
  SELLO_ = Date.now();
  guardarCopia_(null);
}

/** Tras un cambio: lo que se ha leído o tocado, más lo que ya había en la copia. */
function actualizarCopia_() {
  const antes = leerCopia_();
  const faltan = Object.keys(TABLAS).filter(function (n) { return !SIN_COPIA[n] && !CACHE_[n]; }).length;
  if (!antes && faltan > 5) { olvidarCopia_(); return; }
  guardarCopia_(antes && antes.tablas);
}

/** Crear las pestañas y revisar las columnas solo hace falta una vez por versión. */
function prepararSiHaceFalta_() {
  const p = PropertiesService.getScriptProperties();
  if (p.getProperty('hojas') === VERSION) return;
  prepararHojas_();
  p.setProperty('hojas', VERSION);
}

/* ======================= freno a las contraseñas ======================= */

const MAX_FALLOS = 6;
const MINUTOS_BLOQUEO = 10;

function comprobarFreno_(usuario) {
  if ((+memoria_().get('fallos_' + usuario) || 0) >= MAX_FALLOS) {
    throw new Error('Demasiados intentos fallidos. Espera ' + MINUTOS_BLOQUEO + ' minutos y vuelve a probar');
  }
}
function apuntarFallo_(usuario) {
  const k = 'fallos_' + usuario;
  memoria_().put(k, String((+memoria_().get(k) || 0) + 1), MINUTOS_BLOQUEO * 60);
}
function quitarFreno_(usuario) { memoria_().remove('fallos_' + usuario); }

/* ======================= hoja ======================= */

let CACHE_ = {};

function libro_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function prepararHojas_() {
  const ss = libro_();
  Object.keys(TABLAS).forEach(function (n) {
    let h = ss.getSheetByName(n);
    if (!h) {
      h = ss.insertSheet(n);
      h.getRange(1, 1, 1, TABLAS[n].length).setValues([TABLAS[n]]).setFontWeight('bold');
      h.setFrozenRows(1);
      h.getRange(1, 1, h.getMaxRows(), TABLAS[n].length).setNumberFormat('@');
    } else if (h.getLastColumn() < TABLAS[n].length) {
      // versión nueva con más columnas: se añaden a la cabecera
      h.getRange(1, 1, 1, TABLAS[n].length).setValues([TABLAS[n]]).setFontWeight('bold');
      h.getRange(1, 1, h.getMaxRows(), TABLAS[n].length).setNumberFormat('@');
    }
  });
  ['Hoja 1', 'Sheet1'].forEach(function (n) {
    const h = ss.getSheetByName(n);
    if (h && ss.getSheets().length > 1 && h.getLastRow() === 0) ss.deleteSheet(h);
  });
}

/** Devuelve las filas de una pestaña como objetos (todo como texto). */
function leer_(n) {
  if (CACHE_[n]) return CACHE_[n].filas;
  let h = libro_().getSheetByName(n);
  if (!h) { prepararHojas_(); h = libro_().getSheetByName(n); }
  const cols = TABLAS[n];
  let base = 2;            // fila de la hoja donde está la primera fila leída
  let vals;
  if (ULTIMAS[n]) {        // historiales: basta con el final
    const ult = h.getLastRow();
    base = Math.max(2, ult - ULTIMAS[n] + 1);
    vals = ult >= base ? h.getRange(base, 1, ult - base + 1, cols.length).getValues() : [];
  } else {
    vals = h.getDataRange().getValues().slice(1);
  }
  const filas = vals.map(function (v) {
    const o = {};
    cols.forEach(function (c, i) {
      const x = v[i];
      o[c] = x === null || x === undefined ? '' : (x instanceof Date ? Utilities.formatDate(x, ZONA, "yyyy-MM-dd'T'HH:mm:ss") : String(x));
    });
    return o;
  });
  CACHE_[n] = { filas: filas, nuevas: [], sucias: [], base: base };
  return filas;
}

function agregar_(n, o) {
  const filas = leer_(n);
  const fila = {};
  TABLAS[n].forEach(function (c) { fila[c] = o[c] === undefined || o[c] === null ? '' : String(o[c]); });
  filas.push(fila);
  CACHE_[n].nuevas.push(fila);
  return fila;
}

function cambiar_(n, fila, cambios) {
  Object.keys(cambios).forEach(function (k) { fila[k] = cambios[k] === null ? '' : String(cambios[k]); });
  const c = CACHE_[n];
  if (c.nuevas.indexOf(fila) < 0 && c.sucias.indexOf(fila) < 0) c.sucias.push(fila);
  return fila;
}

function borrarFilas_(n, filtro) {
  const filas = leer_(n);
  const quedan = filas.filter(function (f) { return !filtro(f); });
  if (quedan.length !== filas.length) {
    CACHE_[n].filas = quedan;
    CACHE_[n].nuevas = CACHE_[n].nuevas.filter(function (f) { return quedan.indexOf(f) >= 0; });
    CACHE_[n].reescribir = true;
  }
}

/** Añade filas (en formato texto) si la hoja se queda corta. */
function asegurarFilas_(h, hasta, ncols) {
  const max = h.getMaxRows();
  if (hasta <= max) return;
  const n = Math.max(hasta - max, 500);
  h.insertRowsAfter(max, n);
  h.getRange(max + 1, 1, n, ncols).setNumberFormat('@');
}

/** Escribe en la hoja solo lo que ha cambiado. */
function guardarTodo_() {
  Object.keys(CACHE_).forEach(function (n) {
    const c = CACHE_[n];
    if (!c.reescribir && !c.sucias.length && !c.nuevas.length) return;
    const cols = TABLAS[n];
    const h = libro_().getSheetByName(n);
    const aFila = function (f) { return cols.map(function (k) { return f[k]; }); };
    const escribir = function (desde, filas) {
      asegurarFilas_(h, desde + filas.length - 1, cols.length);
      h.getRange(desde, 1, filas.length, cols.length).setValues(filas.map(aFila));
    };
    if (c.reescribir) {
      const ult = h.getLastRow();
      if (ult > 1) h.getRange(2, 1, ult - 1, cols.length).clearContent();
      if (c.filas.length) escribir(2, c.filas);
      return;
    }
    if (c.sucias.length) {
      const pos = c.sucias.map(function (f) { return c.filas.indexOf(f); }).sort(function (a, b) { return a - b; });
      if (pos.length <= 5) pos.forEach(function (i) { escribir(c.base + i, [c.filas[i]]); });
      else escribir(c.base + pos[0], c.filas.slice(pos[0], pos[pos.length - 1] + 1));
    }
    if (c.nuevas.length) escribir(c.base + c.filas.length - c.nuevas.length, c.nuevas);
  });
}

/* ======================= utilidades ======================= */

function ahora_() {        // la misma hora para toda la petición
  if (!AHORA_) AHORA_ = Utilities.formatDate(new Date(), ZONA, "yyyy-MM-dd'T'HH:mm:ss");
  return AHORA_;
}
function hoy_() { return ahora_().slice(0, 10); }
function sumarDias_(fechaIso, d) {
  const t = new Date(fechaIso.slice(0, 10) + 'T12:00:00Z');
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 10);
}
function diaSemana_(fechaIso) { return new Date(fechaIso.slice(0, 10) + 'T12:00:00Z').getUTCDay(); }
function id_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function num_(x) { const n = parseFloat(String(x).replace(',', '.')); return isNaN(n) ? 0 : n; }
function r2_(x) { return Math.round(x * 100) / 100; }
function lista_(csv) { return String(csv || '').split(',').filter(String); }
function texto_(s, max) { return String(s === undefined || s === null ? '' : s).trim().slice(0, max || 120); }
function hash_(clave, sal) {
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sal + '|' + clave, Utilities.Charset.UTF_8);
  return Utilities.base64Encode(b);
}


function registrar_(yo, accion, detalle) {
  agregar_('Registro', { fecha: ahora_(), usuario: yo ? yo.nombre : '', accion: accion, detalle: texto_(detalle, 300) });
}

function hist_(yo, vehId, texto) {
  agregar_('Hist', { fecha: ahora_(), usuario: yo ? yo.nombre : 'PROGRAMA', vehId: vehId, texto: texto_(texto, 300) });
}

function ajuste_(k, def) {
  const f = leer_('Ajustes').filter(function (x) { return x.clave === k; })[0];
  return f ? f.valor : (def === undefined ? '' : def);
}

function ponerAjuste_(k, v) {
  const f = leer_('Ajustes').filter(function (x) { return x.clave === k; })[0];
  if (f) cambiar_('Ajustes', f, { valor: v });
  else agregar_('Ajustes', { clave: k, valor: v });
}

function iso_(x) {
  const s = String(x || '').trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

function uno_(tabla, id) {
  const f = leer_(tabla).filter(function (x) { return x.id === String(id); })[0];
  if (!f) throw new Error('No encontrado');
  return f;
}

function vehiculo_(id) {
  const v = uno_('Vehiculos', id);
  if (v.activo !== '1') throw new Error('Ese vehículo está dado de baja');
  return v;
}

/* ======================= sesiones y usuarios ======================= */

function crearSesion_(u) {
  const token = Utilities.getUuid() + Utilities.getUuid();
  const hoy = hoy_();
  borrarFilas_('Sesiones', function (s) { return s.expira < hoy; });
  agregar_('Sesiones', { token: token, usuarioId: u.id, expira: sumarDias_(hoy, DIAS_SESION) });
  return token;
}

function sesion_(token) {
  if (!token) throw new Error('SESION');
  const s = leer_('Sesiones').filter(function (x) { return x.token === token; })[0];
  if (!s || s.expira < hoy_()) throw new Error('SESION');
  const u = leer_('Usuarios').filter(function (x) { return x.id === s.usuarioId; })[0];
  if (!u || u.activo !== '1') throw new Error('SESION');
  return u;
}

function primerAdmin_(p) {
  if (leer_('Usuarios').length) throw new Error('Ya hay usuarios creados');
  const usuario = texto_(p.usuario, 30).toLowerCase().replace(/\s+/g, '');
  if (!usuario || String(p.clave || '').length < 4) throw new Error('Pon un usuario y una contraseña de al menos 4 caracteres');
  const sal = id_();
  const u = agregar_('Usuarios', { id: id_(), usuario: usuario, nombre: texto_(p.nombre, 40) || usuario, rol: 'admin',
                                   hash: hash_(String(p.clave), sal), sal: sal, activo: '1', debeCambiar: '0', creado: ahora_() });
  registrar_(u, 'primer administrador', u.usuario);
  return { token: crearSesion_(u) };
}

function entrar_(p) {
  const usuario = texto_(p.usuario, 30).toLowerCase().replace(/\s+/g, '');
  comprobarFreno_(usuario);
  const u = leer_('Usuarios').filter(function (x) { return x.usuario === usuario; })[0];
  if (!u || u.activo !== '1' || hash_(String(p.clave || ''), u.sal) !== u.hash) {
    apuntarFallo_(usuario);
    throw new Error('Usuario o contraseña incorrectos');
  }
  quitarFreno_(usuario);
  return { token: crearSesion_(u) };
}

function salir_(p) {
  borrarFilas_('Sesiones', function (s) { return s.token === p.token; });
  return { fuera: true };
}

function cambiarClave_(p, yo) {
  if (hash_(String(p.actual || ''), yo.sal) !== yo.hash) throw new Error('La contraseña actual no es correcta');
  if (String(p.nueva || '').length < 4) throw new Error('La nueva contraseña debe tener al menos 4 caracteres');
  const sal = id_();
  cambiar_('Usuarios', yo, { hash: hash_(String(p.nueva), sal), sal: sal, debeCambiar: '0' });
  registrar_(yo, 'cambia su contraseña', '');
  return true;
}

function claveProvisional_() {
  const s = 'abcdefghjkmnpqrstuvwxyz23456789';
  let c = '';
  for (let i = 0; i < 6; i++) c += s.charAt(Math.floor(Math.random() * s.length));
  return c;
}

function guardarUsuario_(p, yo) {
  const usuario = texto_(p.usuario, 30).toLowerCase().replace(/\s+/g, '');
  const nombre = texto_(p.nombre, 40);
  if (!usuario || !nombre) throw new Error('Faltan el usuario o el nombre');
  if (leer_('Usuarios').some(function (u) { return u.usuario === usuario && u.id !== p.id; })) throw new Error('Ese usuario ya existe');
  const rol = ROLES.indexOf(p.rol) >= 0 ? p.rol : 'oficina';
  if (p.id) {
    const u = uno_('Usuarios', p.id);
    if (u.id === yo.id && (rol !== 'admin' || p.activo === false)) throw new Error('No puedes quitarte a ti mismo el rol de administrador');
    cambiar_('Usuarios', u, { usuario: usuario, nombre: nombre, rol: rol, activo: p.activo === false ? '0' : '1' });
    if (p.activo === false) borrarFilas_('Sesiones', function (s) { return s.usuarioId === u.id; });
    registrar_(yo, 'edita usuario', nombre + ' (' + rol + ')');
    return { id: u.id };
  }
  const provisional = claveProvisional_();
  const sal = id_();
  const u = agregar_('Usuarios', { id: id_(), usuario: usuario, nombre: nombre, rol: rol, hash: hash_(provisional, sal), sal: sal,
                                   activo: '1', debeCambiar: '1', creado: ahora_() });
  registrar_(yo, 'crea usuario', nombre + ' (' + rol + ')');
  return { id: u.id, usuario: usuario, provisional: provisional };
}

function reiniciarClave_(p, yo) {
  const u = uno_('Usuarios', p.id);
  const provisional = claveProvisional_();
  const sal = id_();
  cambiar_('Usuarios', u, { hash: hash_(provisional, sal), sal: sal, debeCambiar: '1' });
  borrarFilas_('Sesiones', function (s) { return s.usuarioId === u.id; });
  registrar_(yo, 'reinicia contraseña', u.nombre);
  return { usuario: u.usuario, provisional: provisional };
}

/* ======================= lectura ======================= */

function datos_(yo) {
  const desdeKm = sumarDias_(hoy_(), -400);
  const desdeF = sumarDias_(hoy_(), -120);
  const quita = function (f) { const o = {}; Object.keys(f).forEach(function (k) { if (k !== 'cambiado') o[k] = f[k]; }); return o; };
  let tipos = [];
  try { tipos = JSON.parse(ajuste_('tipos', '[]')); } catch (e) {}
  const h = leer_('Hist');
  const out = {
    yo: { id: yo.id, nombre: yo.nombre, usuario: yo.usuario, rol: yo.rol, debeCambiar: yo.debeCambiar === '1' },
    hoy: hoy_(),
    version: VERSION,
    sello: SELLO_,
    tipos: tipos,
    dep: ajuste_('dep', ''),
    ultimaRecepcion: ajuste_('ultimaRecepcion', ''),
    ultimoEnvio: ajuste_('ultimoEnvio', ''),
    vehiculos: leer_('Vehiculos').filter(function (v) { return v.activo === '1'; }).map(quita),
    fallos: leer_('Fallos').filter(function (f) { return !f.resuelto || f.resuelto >= desdeF; }).map(quita),
    dotacion: leer_('Dotacion').filter(function (d) { return d.borrado !== '1'; }).map(quita),
    km: leer_('Km').filter(function (k) { return k.fecha >= desdeKm; }).map(quita),
    mant: leer_('Mant').filter(function (m) { return m.borrado !== '1'; }).map(quita),
    material: leer_('Material').filter(function (m) { return m.activo === '1'; }).map(quita),
    prestamos: leer_('Prestamos').filter(function (p) { return !p.hasta || p.hasta >= desdeF; }).map(quita),
    hist: h.slice(Math.max(0, h.length - 600))
  };
  if (yo.rol === 'admin') {
    out.usuarios = leer_('Usuarios').map(function (u) {
      return { id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol, activo: u.activo === '1', debeCambiar: u.debeCambiar === '1' };
    });
  }
  return out;
}

/* ======================= vehículos ======================= */

function guardarVehiculo_(p, yo) {
  const nombre = texto_(p.nombre, 60);
  const clase = texto_(p.clase, 60);
  if (!nombre && !clase) throw new Error('Pon al menos el nombre o el tipo');
  const c = {
    nombre: nombre || clase, matricula: texto_(p.matricula, 20).toUpperCase(), clase: clase || 'OTRO',
    itv: iso_(p.itv), itvUltima: iso_(p.itvUltima), engraseDias: String(Math.max(1, parseInt(p.engraseDias, 10) || 15)),
    cambiado: ahora_()
  };
  if (p.id) {
    const v = vehiculo_(p.id);
    const antes = v.nombre + ' ' + v.matricula + ' ' + v.clase + ' ITV ' + v.itv;
    cambiar_('Vehiculos', v, c);
    hist_(yo, v.id, 'Datos cambiados (antes: ' + antes + ')');
    return { id: v.id };
  }
  c.id = id_(); c.appId = ''; c.dep = ajuste_('dep', ''); c.estado = 'OPERATIVO'; c.ubicacion = 'HANGARES';
  c.doc2404 = 'DENTRO DE LA CARPETA'; c.activo = '1';
  agregar_('Vehiculos', c);
  hist_(yo, c.id, 'Vehículo dado de alta');
  const km = parseInt(p.km, 10);
  if (km >= 0) agregar_('Km', { vehId: c.id, fecha: hoy_(), km: String(km), auto: '0', usuario: yo.nombre, cambiado: ahora_() });
  registrar_(yo, 'alta vehículo', c.nombre + ' ' + c.matricula);
  return { id: c.id };
}

function bajaVehiculo_(p, yo) {
  const v = vehiculo_(p.id);
  cambiar_('Vehiculos', v, { activo: '0', cambiado: ahora_() });
  hist_(yo, v.id, 'Dado de baja');
  registrar_(yo, 'baja vehículo', v.nombre + ' ' + v.matricula);
  return true;
}

function activos_(vehId) {
  return leer_('Fallos').filter(function (f) { return f.vehId === vehId && !f.resuelto; });
}

function estado_(p, yo) {
  const v = vehiculo_(p.id);
  const c = {};
  if (p.estado !== undefined) {
    if (ESTADOS.indexOf(p.estado) < 0) throw new Error('Estado no válido');
    c.estado = p.estado;
  }
  if (p.ubicacion !== undefined) c.ubicacion = texto_(p.ubicacion, 40).toUpperCase() || 'HANGARES';
  if (p.doc2404 !== undefined) c.doc2404 = texto_(p.doc2404, 40).toUpperCase() || 'DENTRO DE LA CARPETA';
  (p.fallos || []).forEach(function (f) { falloNuevo_({ vehId: v.id, categoria: f.categoria, descripcion: f.descripcion }, yo); });
  if (c.estado && c.estado !== 'OPERATIVO' && !activos_(v.id).length) {
    throw new Error('Si no está OPERATIVO, anota al menos un fallo (leve o grave)');
  }
  const cambios = Object.keys(c).filter(function (k) { return v[k] !== c[k]; });
  if (!cambios.length) return true;
  const txt = cambios.map(function (k) { return ({ estado: 'Estado', ubicacion: 'Ubicación', doc2404: '2404' })[k] + ': ' + (v[k] || '—') + ' → ' + c[k]; }).join(' · ');
  c.cambiado = ahora_();
  cambiar_('Vehiculos', v, c);
  hist_(yo, v.id, txt);
  return true;
}

function falloNuevo_(p, yo) {
  const v = vehiculo_(p.vehId);
  const desc = texto_(p.descripcion, 200);
  if (!desc) throw new Error('Describe el fallo');
  const cat = CATEGORIAS.indexOf(p.categoria) >= 0 ? p.categoria : 'LEVE';
  agregar_('Fallos', { id: id_(), appId: '', vehId: v.id, categoria: cat, descripcion: desc, fecha: hoy_(), resuelto: '',
                       usuario: yo.nombre, cambiado: ahora_() });
  hist_(yo, v.id, 'Fallo ' + cat.toLowerCase() + ' anotado: ' + desc);
  return true;
}

function falloResolver_(p, yo) {
  const f = uno_('Fallos', p.id);
  cambiar_('Fallos', f, { resuelto: f.resuelto ? '' : hoy_(), cambiado: ahora_() });
  hist_(yo, f.vehId, 'Fallo ' + (f.resuelto ? 'resuelto' : 'reabierto') + ': ' + f.descripcion);
  const v = leer_('Vehiculos').filter(function (x) { return x.id === f.vehId; })[0];
  return { quedan: activos_(f.vehId).length, estado: v ? v.estado : '' };
}

/** p.lecturas = [{vehId, fecha, km, auto}] */
function km_(p, yo) {
  let n = 0;
  (p.lecturas || []).forEach(function (l) {
    const v = vehiculo_(l.vehId);
    const fecha = iso_(l.fecha) || hoy_();
    const km = parseInt(String(l.km).replace(/\D/g, ''), 10);
    if (!(km >= 0)) return;
    const ya = leer_('Km').filter(function (k) { return k.vehId === v.id && k.fecha === fecha; })[0];
    const c = { km: String(km), auto: l.auto ? '1' : '0', usuario: yo.nombre, cambiado: ahora_() };
    if (ya) { if (ya.km === c.km) return; cambiar_('Km', ya, c); } else { c.vehId = v.id; c.fecha = fecha; agregar_('Km', c); }
    hist_(yo, v.id, 'Kilómetros ' + fecha + ': ' + km + (l.auto ? ' (sin moverse: +1)' : ''));
    n++;
  });
  return { guardadas: n };
}

function mant_(p, yo) {
  const v = vehiculo_(p.vehId);
  const tipo = texto_(p.tipo, 40) || 'Mantenimiento';
  const fecha = iso_(p.fecha) || hoy_();
  const km = parseInt(p.km, 10);
  agregar_('Mant', { id: id_(), appId: '', vehId: v.id, fecha: fecha, tipo: tipo, km: km >= 0 ? String(km) : '',
                     descripcion: texto_(p.descripcion, 300), usuario: yo.nombre, borrado: '0', cambiado: ahora_() });
  if (tipo === 'ITV pasada') {
    cambiar_('Vehiculos', v, { itvUltima: fecha, itv: iso_(p.itvProxima) || v.itv, cambiado: ahora_() });
  }
  hist_(yo, v.id, tipo + ' (' + fecha + ')' + (p.descripcion ? ': ' + texto_(p.descripcion, 120) : ''));
  return true;
}

function mantBorrar_(p, yo) {
  const m = uno_('Mant', p.id);
  cambiar_('Mant', m, { borrado: '1', cambiado: ahora_() });
  hist_(yo, m.vehId, 'Mantenimiento borrado: ' + m.tipo + ' ' + m.fecha);
  return true;
}

function dotacion_(p, yo) {
  const nombre = texto_(p.nombre, 80);
  if (!nombre) throw new Error('Pon el nombre del material');
  const c = { nombre: nombre, cantidad: String(Math.max(1, parseInt(p.cantidad, 10) || 1)), nota: texto_(p.nota, 120), cambiado: ahora_() };
  if (p.id) { const d = uno_('Dotacion', p.id); cambiar_('Dotacion', d, c); hist_(yo, d.vehId, 'Dotación cambiada: ' + nombre); return true; }
  const v = vehiculo_(p.vehId);
  c.id = id_(); c.appId = ''; c.vehId = v.id; c.borrado = '0';
  agregar_('Dotacion', c);
  hist_(yo, v.id, 'Dotación añadida: ' + nombre + ' x' + c.cantidad);
  return true;
}

function dotacionBorrar_(p, yo) {
  const d = uno_('Dotacion', p.id);
  cambiar_('Dotacion', d, { borrado: '1', cambiado: ahora_() });
  hist_(yo, d.vehId, 'Dotación quitada: ' + d.nombre);
  return true;
}

/* ======================= material del departamento ======================= */

function material_(p, yo) {
  const nombre = texto_(p.nombre, 80);
  if (!nombre) throw new Error('Pon el nombre del material');
  const c = { tipo: texto_(p.tipo, 30).toUpperCase() || 'MATERIAL', nombre: nombre, codigo: texto_(p.codigo, 40),
              nota: texto_(p.nota, 200), cambiado: ahora_() };
  if (p.id) { cambiar_('Material', uno_('Material', p.id), c); registrar_(yo, 'edita material', nombre); return true; }
  c.id = id_(); c.appId = ''; c.asignado = ''; c.activo = '1';
  agregar_('Material', c);
  registrar_(yo, 'alta material', nombre);
  return true;
}

function materialBaja_(p, yo) {
  const m = uno_('Material', p.id);
  cambiar_('Material', m, { activo: '0', cambiado: ahora_() });
  registrar_(yo, 'baja material', m.nombre);
  return true;
}

/* ======================= préstamos a otras unidades ======================= */

function prestar_(p, yo) {
  const clase = p.clase === 'x' ? 'x' : 'v';
  const ref = clase === 'v' ? vehiculo_(p.refId) : uno_('Material', p.refId);
  const unidad = texto_(p.unidad, 60).toUpperCase();
  if (!unidad) throw new Error('¿A qué unidad se presta?');
  if (leer_('Prestamos').some(function (x) { return x.clase === clase && x.refId === ref.id && !x.hasta; })) throw new Error('Ya está prestado');
  agregar_('Prestamos', { id: id_(), appId: '', clase: clase, refId: ref.id, unidad: unidad, responsable: texto_(p.responsable, 60),
                          desde: iso_(p.desde) || hoy_(), prevista: iso_(p.prevista), hasta: '', nota: texto_(p.nota, 200),
                          usuario: yo.nombre, cambiado: ahora_() });
  if (clase === 'v') hist_(yo, ref.id, 'Prestado a ' + unidad);
  registrar_(yo, 'préstamo', ref.nombre + ' → ' + unidad);
  return true;
}

function devolver_(p, yo) {
  const x = uno_('Prestamos', p.id);
  if (x.hasta) return true;
  cambiar_('Prestamos', x, { hasta: hoy_(), cambiado: ahora_() });
  if (x.clase === 'v') hist_(yo, x.refId, 'Devuelto por ' + x.unidad);
  registrar_(yo, 'devolución', x.unidad);
  return true;
}

/* ======================= intercambio con el programa ======================= */

/** Datos que vienen del programa (QR «Enviar a la web»). Formato GSVEH v1, o:'app'. */
function desdePrograma_(p, yo) {
  const d = p.d || {};
  if (d.f !== 'GSVEH' || d.o !== 'app') throw new Error('Esos datos no son del programa');
  const r = { vehiculos: 0, nuevos: 0, fallos: 0, km: 0, mant: 0, dotacion: 0, material: 0, prestamos: 0 };
  const S = function (x) { return x === null || x === undefined ? '' : String(x); };
  // busca por id del programa y, si no, por id de la web (registros que salieron de aquí)
  const busca = function (tabla, app, web) {
    const fs = leer_(tabla);
    return fs.filter(function (f) { return f.appId && f.appId === S(app); })[0] ||
           (web ? fs.filter(function (f) { return f.id === S(web); })[0] : null);
  };
  if (d.tipos && d.tipos.length) ponerAjuste_('tipos', JSON.stringify(d.tipos));
  if (d.dep) ponerAjuste_('dep', d.dep);

  const vehDe = {};                    // id del programa -> id web
  const enProg = {};
  (d.V || []).forEach(function (x) {
    const c = { appId: S(x[0]), nombre: S(x[2]), matricula: S(x[3]), clase: S(x[4]), dep: S(x[5]), estado: S(x[6]),
                ubicacion: S(x[7]), doc2404: S(x[8]), itv: iso_(x[9]), itvUltima: iso_(x[10]), engraseDias: S(x[11] || 15),
                activo: '1', cambiado: '' };
    let v = busca('Vehiculos', x[0], x[1]);
    if (!v && c.matricula) {     // mismo vehículo cargado antes por otra vía: se une por matrícula
      v = leer_('Vehiculos').filter(function (y) { return y.matricula && y.matricula === c.matricula && !y.appId; })[0] || null;
    }
    if (d.parcial) c.appId = v ? v.appId : '';
    if (d.parcial && v) {
      ['dep', 'itvUltima', 'engraseDias'].forEach(function (k) { c[k] = v[k]; });
      ['clase', 'estado', 'ubicacion', 'doc2404', 'itv'].forEach(function (k) { if (!c[k]) c[k] = v[k]; });
    }
    if (d.parcial && !v) {
      c.clase = c.clase || 'OTRO'; c.estado = c.estado || 'OPERATIVO'; c.ubicacion = c.ubicacion || 'HANGARES';
      c.doc2404 = c.doc2404 || 'DENTRO DE LA CARPETA'; c.engraseDias = '15';
    }
    if (d.parcial && !c.dep) c.dep = ajuste_('dep', '');
    if (v) {
      const antes = ['nombre', 'matricula', 'clase', 'estado', 'ubicacion', 'doc2404', 'itv'].filter(function (k) { return v[k] !== c[k]; });
      if (antes.length || v.activo !== '1' || v.appId !== c.appId) { cambiar_('Vehiculos', v, c); r.vehiculos++; }
      if (antes.indexOf('estado') >= 0) hist_(null, v.id, 'Estado (programa): ' + c.estado);
    } else {
      c.id = id_();
      v = agregar_('Vehiculos', c);
      r.nuevos++;
    }
    vehDe[S(x[0])] = v.id;
    enProg[v.id] = 1;
  });
  // vehículos que venían del programa y ya no están: baja
  if (!d.parcial) leer_('Vehiculos').forEach(function (v) {
    if (v.appId && v.activo === '1' && !enProg[v.id]) { cambiar_('Vehiculos', v, { activo: '0', cambiado: '' }); r.vehiculos++; }
  });
  const veh = function (app) { return vehDe[S(app)] || ''; };

  (d.F || []).forEach(function (x) {
    const vid = veh(x[2]);
    if (!vid) return;
    const c = { appId: S(x[0]), vehId: vid, categoria: S(x[3]), descripcion: S(x[4]), fecha: iso_(x[5]), resuelto: iso_(x[6]), cambiado: '' };
    const f = busca('Fallos', x[0], x[1]);
    if (f) { if (f.resuelto !== c.resuelto || f.appId !== c.appId || f.descripcion !== c.descripcion) { cambiar_('Fallos', f, c); r.fallos++; } }
    else { c.id = id_(); c.usuario = 'PROGRAMA'; agregar_('Fallos', c); r.fallos++; }
  });

  const dotVista = {};
  (d.D || []).forEach(function (x) {
    const vid = veh(x[2]);
    if (!vid) return;
    const c = { appId: S(x[0]), vehId: vid, nombre: S(x[3]), cantidad: S(x[4] || 1), nota: S(x[5]), borrado: '0', cambiado: '' };
    let f = busca('Dotacion', x[0], x[1]);
    if (f) { if (f.nombre !== c.nombre || f.cantidad !== c.cantidad || f.nota !== c.nota || f.borrado === '1' || !f.appId) { cambiar_('Dotacion', f, c); r.dotacion++; } }
    else { c.id = id_(); f = agregar_('Dotacion', c); r.dotacion++; }
    dotVista[f.id] = 1;
  });
  if (!d.parcial) leer_('Dotacion').forEach(function (f) {
    if (f.appId && f.borrado !== '1' && enProg[f.vehId] && !dotVista[f.id]) { cambiar_('Dotacion', f, { borrado: '1', cambiado: '' }); r.dotacion++; }
  });

  (d.K || []).forEach(function (x) {
    const vid = veh(x[0]);
    const fecha = iso_(x[1]);
    if (!vid || !fecha) return;
    const ya = leer_('Km').filter(function (k) { return k.vehId === vid && k.fecha === fecha; })[0];
    if (ya) { if (ya.km !== S(x[2])) { cambiar_('Km', ya, { km: S(x[2]), auto: S(x[3] || 0), cambiado: '' }); r.km++; } }
    else { agregar_('Km', { vehId: vid, fecha: fecha, km: S(x[2]), auto: S(x[3] || 0), usuario: 'PROGRAMA', cambiado: '' }); r.km++; }
  });

  (d.M || []).forEach(function (x) {
    const vid = veh(x[2]);
    if (!vid) return;
    const c = { appId: S(x[0]), vehId: vid, fecha: iso_(x[3]), tipo: S(x[4]), km: S(x[5]), descripcion: S(x[6]), borrado: '0', cambiado: '' };
    const f = busca('Mant', x[0], x[1]);
    if (f) { if (f.appId !== c.appId || f.descripcion !== c.descripcion || f.fecha !== c.fecha) { cambiar_('Mant', f, c); r.mant++; } }
    else { c.id = id_(); c.usuario = 'PROGRAMA'; agregar_('Mant', c); r.mant++; }
  });

  const matDe = {};
  const matVisto = {};
  (d.X || []).forEach(function (x) {
    const c = { appId: S(x[0]), tipo: S(x[2]), nombre: S(x[3]), codigo: S(x[4]), nota: S(x[5]), asignado: S(x[6]), activo: '1', cambiado: '' };
    let f = busca('Material', x[0], x[1]);
    if (!f && d.parcial) {
      f = leer_('Material').filter(function (y) { return !y.appId && y.nombre === c.nombre && y.codigo === c.codigo; })[0] || null;
      c.appId = f ? f.appId : '';
      if (f) { c.nota = f.nota; c.asignado = f.asignado; }
    }
    if (f) { if (['tipo', 'nombre', 'codigo', 'nota', 'asignado', 'appId', 'activo'].some(function (k) { return f[k] !== c[k]; })) { cambiar_('Material', f, c); r.material++; } }
    else { c.id = id_(); f = agregar_('Material', c); r.material++; }
    matDe[S(x[0])] = f.id;
    matVisto[f.id] = 1;
  });
  if (!d.parcial) leer_('Material').forEach(function (f) {
    if (f.appId && f.activo === '1' && !matVisto[f.id]) { cambiar_('Material', f, { activo: '0', cambiado: '' }); r.material++; }
  });

  const presVisto = {};
  (d.P || []).forEach(function (x) {
    const ref = x[2] === 'x' ? matDe[S(x[3])] : veh(x[3]);
    if (!ref) return;
    const c = { appId: S(x[0]), clase: x[2] === 'x' ? 'x' : 'v', refId: ref, unidad: S(x[4]), responsable: S(x[5]), desde: iso_(x[6]),
                prevista: iso_(x[7]), hasta: '', nota: S(x[8]), cambiado: '' };
    let f = busca('Prestamos', x[0], x[1]);
    if (f) { if (f.appId !== c.appId || f.hasta || f.prevista !== c.prevista) { cambiar_('Prestamos', f, c); r.prestamos++; } }
    else { c.id = id_(); c.usuario = 'PROGRAMA'; f = agregar_('Prestamos', c); r.prestamos++; }
    presVisto[f.id] = 1;
  });
  if (!d.parcial) leer_('Prestamos').forEach(function (f) {      // devueltos en el programa
    if (f.appId && !f.hasta && !presVisto[f.id]) { cambiar_('Prestamos', f, { hasta: hoy_(), cambiado: '' }); r.prestamos++; }
  });

  ponerAjuste_('ultimaRecepcion', ahora_());
  registrar_(yo, 'recibe del programa', JSON.stringify(r));
  return r;
}

/** Lo que hay que llevar al programa: lo cambiado en la web desde el último envío (o todo). */
function paraPrograma_(p, yo) {
  const desde = p.todo ? '' : ajuste_('ultimoEnvio', '');
  const nuevo = p.todo ? function () { return true; } : function (f) { return f.cambiado && f.cambiado > desde; };
  const vs = leer_('Vehiculos');
  const ref = {};
  vs.forEach(function (v) { ref[v.id] = v.appId ? (parseInt(v.appId, 10) || v.appId) : 'w:' + v.id; });
  const mats = {};
  leer_('Material').forEach(function (m) { mats[m.id] = m.appId ? (parseInt(m.appId, 10) || m.appId) : 'w:' + m.id; });
  const n = function (x) { return x === '' ? '' : (isNaN(+x) ? x : +x); };
  // si cambia algo de un vehículo, se manda también su ficha (para que el programa lo conozca)
  const vehTocados = {};
  ['Fallos', 'Dotacion', 'Km', 'Mant'].forEach(function (t) { leer_(t).forEach(function (f) { if (nuevo(f)) vehTocados[f.vehId] = 1; }); });
  leer_('Prestamos').forEach(function (f) { if (nuevo(f) && f.clase === 'v') vehTocados[f.refId] = 1; });
  const out = {
    f: 'GSVEH', v: 1, o: 'web', t: ahora_(), u: yo.nombre, desde: desde,
    V: vs.filter(function (v) { return nuevo(v) || (vehTocados[v.id] && !v.appId); }).map(function (v) {
      return [v.id, n(v.appId), v.nombre, v.matricula, v.clase, v.dep, v.estado, v.ubicacion, v.doc2404, v.itv, v.itvUltima,
              n(v.engraseDias), v.activo === '1' ? 1 : 0];
    }),
    F: leer_('Fallos').filter(nuevo).map(function (f) { return [f.id, n(f.appId), ref[f.vehId], f.categoria, f.descripcion, f.fecha, f.resuelto]; }),
    D: leer_('Dotacion').filter(nuevo).map(function (f) { return [f.id, n(f.appId), ref[f.vehId], f.nombre, n(f.cantidad), f.nota, f.borrado === '1' ? 1 : 0]; }),
    K: leer_('Km').filter(nuevo).map(function (k) { return [ref[k.vehId], k.fecha, n(k.km), k.auto === '1' ? 1 : 0]; }),
    M: leer_('Mant').filter(nuevo).map(function (m) { return [m.id, n(m.appId), ref[m.vehId], m.fecha, m.tipo, n(m.km), m.descripcion, m.borrado === '1' ? 1 : 0]; }),
    X: leer_('Material').filter(nuevo).map(function (m) { return [m.id, n(m.appId), m.tipo, m.nombre, m.codigo, m.nota, m.activo === '1' ? 1 : 0]; }),
    P: leer_('Prestamos').filter(nuevo).map(function (x) {
      return [x.id, n(x.appId), x.clase, x.clase === 'x' ? mats[x.refId] : ref[x.refId], x.unidad, x.responsable, x.desde, x.prevista, x.hasta, x.nota];
    })
  };
  if (p.marcar) { ponerAjuste_('ultimoEnvio', out.t); registrar_(yo, 'envía al programa', out.V.length + ' veh.'); }
  return out;
}
