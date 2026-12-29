/**
 * WEB ÚNICA · servidor (Google Apps Script)
 *
 * Pega este archivo en Extensiones > Apps Script de una Hoja de cálculo de Google NUEVA.
 * Los pasos están en INSTRUCCIONES.md. Las pestañas de la hoja se crean solas.
 *
 * Una sola cuenta por persona. Cada petición lleva «sec»: web, cantina o vehiculos.
 * Los permisos se comprueban siempre aquí; la página solo esconde lo que no toca.
 */

const ZONA = 'Europe/Madrid';
const VERSION = '1.6';
const DIAS_SESION = 60;

// Todo el mundo tiene la cantina y su propia ficha. Lo demás, con permiso. El administrador lo tiene todo.
const PERMISOS = ['cantina_admin', 'veh_ver', 'veh_editar', 'serv_ver', 'serv_editar', 'fichas_ver', 'fichas_editar', 'orden_ver'];

const TABLAS = {
  Usuarios: ['id', 'usuario', 'nombre', 'rol', 'hash', 'sal', 'activo', 'cumple', 'debeCambiar', 'creado', 'permisos', 'personaId',
             'caja', 'huella', 'claveWeb', 'caUid', 'caUsuario', 'caHuella', 'caClave', 'caEstado', 'cal'],
  Sesiones: ['token', 'usuarioId', 'expira'],
  Personas: ['id', 'orden', 'rango', 'nombre', 'alias', 'deps', 'activo', 'dias', 'caduca', 'base', 'cambiado', 'quien', 'conflicto'],
  Servicios: ['personaId', 'fecha', 'slot', 'codigo', 'base', 'cambiado', 'quien', 'conflicto'],
  Propios: ['personaId', 'campo', 'valor', 't'],      // datos personales que cada uno cambia aquí; cifrados y solo hasta que pasan al programa
  // t = 'dias' (persona pide días libres) o 'cambio' (persona cambia un servicio con «con»). estado: companero, oficina, aceptada, rechazada, anulada
  Solicitudes: ['id', 't', 'fecha', 'personaId', 'conId', 'datos', 'nota', 'estado', 'respuesta', 'quien', 'resuelta'],
  // simulador de vacaciones. abierta: todos ven los días de todos; cerrada: ya nadie cambia los suyos
  Simulacros: ['id', 'nombre', 'd1', 'd2', 'minimo', 'cabos1', 'abierta', 'cerrada', 'creado', 'quien'],
  // fechas vacío: no ha mandado nada. aviso: 'pide' (la oficina pide que lo cambie), 'cambiado' (ya lo ha hecho) o 'puesto' (se lo ha cambiado la oficina)
  SimDias: ['simId', 'personaId', 'fechas', 't', 'aviso', 'texto', 'quien'],
  // cantina
  Productos: ['id', 'nombre', 'categoria', 'icono', 'precio', 'minimo', 'activo', 'orden', 'fotoV'],
  Fotos: ['productoId', 'datos'],
  Compras: ['id', 'fecha', 'productoId', 'unidades', 'coste', 'nota', 'por'],
  Consumos: ['id', 'fecha', 'usuarioId', 'productoId', 'producto', 'cantidad', 'precio', 'total',
             'cargoA', 'listaId', 'invitacionId', 'anulado', 'por'],
  Listas: ['id', 'nombre', 'motivo', 'fecha', 'creadorId', 'pagadores', 'miembros', 'topePersona',
           'topeTotal', 'estado', 'cerrada', 'total'],
  Cargos: ['id', 'fecha', 'usuarioId', 'importe', 'concepto', 'ref', 'por'],
  Pagos: ['id', 'fecha', 'usuarioId', 'importe', 'metodo', 'nota', 'por', 'anulado'],
  Invitaciones: ['id', 'fecha', 'deId', 'paraId', 'productoId', 'importe', 'mensaje', 'caduca',
                 'estado', 'consumoId', 'canjeada'],
  Cierres: ['id', 'fecha', 'por', 'total', 'detalle'],
  Peticiones: ['id', 'fecha', 'usuarioId', 'texto', 'votos', 'estado'],
  Gastos: ['id', 'fecha', 'concepto', 'importe', 'por'],
  // vehículos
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

const SOLO_CONSULTA = { hola: 1, datos: 1, fotos: 1, verClave: 1 };     // acciones que no escriben nada
const SIN_COPIA = { Fotos: 1 };                    // pestañas que no van a la copia rápida
const ULTIMAS = { Registro: 300, Hist: 600 };      // historiales a los que solo se añade: se leen las últimas filas

/* ======================= menú de la hoja: traer los datos de las webs antiguas ======================= */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Web').addItem('Traer datos de las webs antiguas', 'traerDatos').addToUi();
}

/** Copia las dos hojas antiguas en esta. No cambia nada en ellas. Se puede repetir: vuelve a copiar cantina y vehículos. */
function traerDatos() {
  const ui = SpreadsheetApp.getUi();
  const pide = function (que) {
    const r = ui.prompt('Traer datos', 'Pega el enlace de la hoja de Google de ' + que + ':', ui.ButtonSet.OK_CANCEL);
    return r.getSelectedButton() === ui.Button.OK ? r.getResponseText().trim() : '';
  };
  const c = pide('la CANTINA');
  if (!c) return;
  const v = pide('VEHÍCULOS');
  if (!v) return;
  if (ui.alert('Traer datos', 'La cantina y los vehículos de ESTA hoja se sustituirán por los de las hojas antiguas. ¿Seguir?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  let r;
  try {
    r = conTurno_(function () { return copiarDatos_(SpreadsheetApp.openByUrl(c), SpreadsheetApp.openByUrl(v)); });
  } catch (err) {
    ui.alert('No se ha copiado nada: ' + (err && err.message || err));
    return;
  }
  ui.alert('Hecho: ' + r.usuarios + ' usuarios, ' + r.filas + ' filas copiadas. Entra en la web con tu usuario y contraseña de la cantina.');
}

function copiarDatos_(libC, libV) {
  if (!libC.getSheetByName('Consumos')) throw new Error('El primer enlace no es la hoja de la cantina');
  if (!libV.getSheetByName('Vehiculos')) throw new Error('El segundo enlace no es la hoja de vehículos');
  CACHE_ = {}; AHORA_ = ''; SELLO_ = Date.now();
  prepararHojas_();
  const antes = {};
  leer_('Usuarios').forEach(function (u) { antes[u.id] = u; });
  let filas = 0;
  const trae = function (lib, n) {
    const h = lib.getSheetByName(n);
    if (!h) return [];
    const vals = h.getDataRange().getValues();
    const cab = vals[0].map(String);
    return vals.slice(1).map(function (v) {
      const o = {};
      TABLAS[n].forEach(function (k) {
        const i = cab.indexOf(k), x = i < 0 ? '' : v[i];
        o[k] = x === null || x === undefined ? '' : (x instanceof Date ? Utilities.formatDate(x, ZONA, "yyyy-MM-dd'T'HH:mm:ss") : String(x));
      });
      return o;
    }).filter(function (o) { return TABLAS[n].some(function (k) { return o[k] !== ''; }); });
  };
  const pone = function (n, fs) {
    leer_(n);
    CACHE_[n] = { filas: fs, nuevas: [], sucias: [], base: 2, reescribir: true };
    filas += fs.length;
  };
  CANTINA.tablas.forEach(function (n) { pone(n, trae(libC, n)); });
  VEHICULOS.tablas.forEach(function (n) { pone(n, trae(libV, n)); });
  pone('Ajustes', leer_('Ajustes').filter(function (a) { return a.clave.indexOf('gs_') === 0; }).concat(trae(libC, 'Ajustes'), trae(libV, 'Ajustes')));

  // Usuarios: mandan los de la cantina (sus apuntes van con su número); los de vehículos se unen por usuario o nombre.
  const us = trae(libC, 'Usuarios');
  const deV = trae(libV, 'Usuarios');
  const adminC = us.filter(function (u) { return u.rol === 'admin' && u.activo === '1'; }).sort(function (a, b) { return a.creado < b.creado ? -1 : 1; });
  const permisos = {};
  const da = function (u, p) { (permisos[u.id] = permisos[u.id] || []).push(p); };
  const jefes = {};
  us.forEach(function (u) { if (u.rol === 'admin') da(u, 'cantina_admin'); });
  deV.forEach(function (x) {
    let u = us.filter(function (y) { return y.usuario === x.usuario; })[0];
    if (!u) {
      const mismo = us.filter(function (y) { return norm_(y.nombre) === norm_(x.nombre); });
      u = mismo.length === 1 ? mismo[0] : null;
    }
    if (!u) { u = x; us.push(u); }
    else if (x.rol === 'admin' && x.activo === '1' && u.rol === 'admin') jefes[u.id] = 1;
    if (x.activo === '1') da(u, x.rol === 'oficina' ? 'veh_ver' : 'veh_editar');
  });
  if (!Object.keys(jefes).length && adminC.length) jefes[adminC[0].id] = 1;
  us.forEach(function (u) {
    const a = antes[u.id];
    if (a) { TABLAS.Usuarios.forEach(function (k) { u[k] = a[k]; }); return; }      // ya estaba aquí: se queda como está
    u.rol = jefes[u.id] ? 'admin' : 'usuario';
    u.permisos = (permisos[u.id] || []).join(',');
  });
  Object.keys(antes).forEach(function (id) { if (!us.some(function (u) { return u.id === id; })) us.push(antes[id]); });
  if (!us.some(function (u) { return u.rol === 'admin' && u.activo === '1'; })) throw new Error('No hay ningún administrador en la hoja de la cantina');
  pone('Usuarios', us);
  enlazarPersonas_();
  registrar_(null, 'trae datos', 'cantina y vehículos');
  guardarTodo_();
  SpreadsheetApp.flush();
  PropertiesService.getScriptProperties().setProperty('hojas', VERSION);
  olvidarCopia_();
  CACHE_ = {};
  return { usuarios: us.length, filas: filas };
}

/* ======================= entrada ======================= */

function doGet(e) {
  if (e && e.parameter && e.parameter.cal) return calendario_(String(e.parameter.cal));
  return json_({ ok: true, app: 'web', version: VERSION });
}

/** Calendario del móvil: un enlace secreto por persona, solo con sus servicios. */
function calendario_(cual) {
  CACHE_ = {}; AHORA_ = ''; SELLO_ = 0;
  let t = '';
  try {
    if (!cargarCopia_()) conTurno_(function () { if (!cargarCopia_()) rehacerCopia_(); });
    t = WEB.calendario(cual);
  } catch (err) { t = ''; } finally { CACHE_ = {}; }
  if (!t) return ContentService.createTextOutput('Este enlace ya no vale').setMimeType(ContentService.MimeType.TEXT);
  return ContentService.createTextOutput(t).setMimeType(ContentService.MimeType.ICAL);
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
    if (hecho) return { resultado: JSON.parse(hecho), estado: seccion_(pet.sec).datos(sesion_(pet.token)) };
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

const MAX_FALLOS = 10;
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

/* ======================= hoja: lectura / escritura ======================= */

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

function ajuste_(k, def) {
  const f = leer_('Ajustes').filter(function (x) { return x.clave === k; })[0];
  return f ? f.valor : (def === undefined ? '' : def);
}

function ponerAjuste_(k, v) {
  const f = leer_('Ajustes').filter(function (x) { return x.clave === k; })[0];
  if (f) cambiar_('Ajustes', f, { valor: v });
  else agregar_('Ajustes', { clave: k, valor: v });
}

/* ======================= sesiones ======================= */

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
  const u = agregar_('Usuarios', {
    id: id_(), usuario: usuario, nombre: texto_(p.nombre, 40) || usuario, rol: 'admin',
    hash: hash_(String(p.clave), sal), sal: sal, activo: '1', cumple: '', debeCambiar: '0', creado: ahora_(), permisos: '', personaId: ''
  });
  registrar_(u, 'primer administrador', u.usuario);
  return { token: crearSesion_(u) };
}

function entrar_(p) {
  const usuario = texto_(p.usuario, 30).toLowerCase().replace(/\s+/g, '');
  const clave = String(p.clave || '');
  comprobarFreno_(usuario);
  const us = leer_('Usuarios');
  let u = us.filter(function (x) { return x.usuario === usuario; })[0];
  if (!u && usuario) {         // también vale el usuario de Control de Accesos, si solo lo tiene una persona
    const c = us.filter(function (x) { return x.caUsuario === usuario && x.activo === '1'; });
    if (c.length === 1) u = c[0];
  }
  const mal = function () { apuntarFallo_(usuario); throw new Error('Usuario o contraseña incorrectos'); };
  if (!u || u.activo !== '1' || !clave) mal();
  if (!esSuClave_(u, clave)) {
    // Puede ser la de Control de Accesos. Su huella la calcula el móvil, que aquí tardaría demasiado.
    if (u.rol === 'admin' || !u.caHuella || u.claveWeb === '1') mal();
    const ca = abrir_(u.caHuella);
    if (!p.huella) { apuntarFallo_(usuario); return { sal: ca.split(':')[0] }; }
    if (String(p.huella) !== ca) mal();
    ponerClave_(u, clave, ca);
    cambiar_('Usuarios', u, { debeCambiar: '0', caEstado: 'igual', caClave: u.caja });
  } else if (u.rol !== 'admin' && (!u.caja || abrir_(u.caja) !== clave.trim())) {
    cambiar_('Usuarios', u, { caja: cerrar_(clave.trim()) });
  }
  quitarFreno_(usuario);
  return { token: crearSesion_(u) };
}

function salir_(p) {
  borrarFilas_('Sesiones', function (s) { return s.token === p.token; });
  return { fuera: true };
}

function cambiarClave_(p, yo) {
  const nueva = String(p.nueva || '').trim();
  if (!esSuClave_(yo, String(p.actual || ''))) throw new Error('La contraseña actual no es correcta');
  if (nueva.length < 8) throw new Error('La nueva contraseña debe tener al menos 8 caracteres');
  ponerClave_(yo, nueva, /^[0-9a-f]{32}:[0-9a-f]{64}$/.test(String(p.huella || '')) ? p.huella : '');
  cambiar_('Usuarios', yo, { debeCambiar: '0', claveWeb: '1', caEstado: '' });
  registrar_(yo, 'cambia su contraseña', '');
  return true;
}

/* ======================= una contraseña para todo =======================
 * Manda la de la web. Control de Accesos solo saca datos: si allí tienen otra, se avisa a la persona
 * para que un administrador se la cambie, y el aviso se quita solo cuando un QR trae ya la misma.
 * Cada uno puede ver la suya (menos los administradores), así que se guarda cifrada con una llave
 * que está en las propiedades del script, fuera de la hoja.
 */

/** Igual que en los programas: sin espacios alrededor y sin distinguir mayúsculas. La cantina antigua sí las distinguía. */
function claveLimpia_(c) { return String(c).trim().toUpperCase(); }
function esSuClave_(u, c) { return !!u.hash && (hash_(claveLimpia_(c), u.sal) === u.hash || hash_(String(c), u.sal) === u.hash); }

function ponerClave_(u, clave, huella) {
  const sal = id_();
  cambiar_('Usuarios', u, { sal: sal, hash: hash_(claveLimpia_(clave), sal), huella: huella ? cerrar_(huella) : '',
                            caja: u.rol === 'admin' ? '' : cerrar_(String(clave).trim()) });
}

function llave_() {
  const p = PropertiesService.getScriptProperties();
  let k = p.getProperty('llave');
  if (!k) { k = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('llave', k); }
  return sha_(k);
}
function bytes_(t) { return Utilities.newBlob(t).getBytes(); }
function sha_(t) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8); }
function hmac_(datos, k) { return Utilities.computeHmacSha256Signature(datos, k); }

function mezclar_(k, azar, datos) {
  const out = [];
  for (let i = 0; i < datos.length; i += 32) {
    const n = i / 32;
    const b = hmac_(azar.concat([(n >> 24) << 24 >> 24, (n >> 16) << 24 >> 24, (n >> 8) << 24 >> 24, n << 24 >> 24]), k);
    for (let j = i; j < Math.min(i + 32, datos.length); j++) out.push(datos[j] ^ b[j - i]);
  }
  return out;
}
/** azar(16) + cifrado + firma(16), en base64. Lo mismo que hace qrcomun.py en los programas. */
function cifrarBytes_(k, datos) {
  const azar = sha_(Utilities.getUuid() + Utilities.getUuid()).slice(0, 16);
  const c = azar.concat(mezclar_(hmac_(bytes_('cifrar'), k), azar, datos));
  return Utilities.base64Encode(c.concat(hmac_(c, hmac_(bytes_('firmar'), k)).slice(0, 16)));
}
function descifrarBytes_(k, t) {
  const b = Array.prototype.slice.call(Utilities.base64Decode(String(t || '')));
  const c = b.slice(0, -16);
  if (b.length < 33 || hmac_(c, hmac_(bytes_('firmar'), k)).slice(0, 16).join() !== b.slice(-16).join()) throw new Error('CLAVE');
  return mezclar_(hmac_(bytes_('cifrar'), k), c.slice(0, 16), c.slice(16));
}
function cerrar_(t) { return cifrarBytes_(llave_(), bytes_(String(t))); }
function abrir_(t) {
  if (!t) return '';
  try { return Utilities.newBlob(descifrarBytes_(llave_(), t)).getDataAsString('UTF-8'); } catch (e) { return ''; }
}

/** La persona ve la suya, y la que sigue teniendo en Control de Accesos si es otra. Nunca la de los demás. */
function verClave_(yo) {
  if (yo.rol === 'admin') throw new Error('Las contraseñas de los administradores no se guardan ni se enseñan');
  if (!yo.caja) throw new Error('Sal y vuelve a entrar una vez para poder verla');
  return { resultado: { web: abrir_(yo.caja), ca: yo.caEstado === 'distinta' ? abrir_(yo.caClave) : '' } };
}

/** El móvil calcula la huella de su contraseña con la sal de Control de Accesos; aquí se compara. */
function comprobarCA_(p, yo) {
  if (yo.rol === 'admin' || !yo.caHuella || !yo.caja) return true;
  const igual = String(p.huella || '') === abrir_(yo.caHuella);
  cambiar_('Usuarios', yo, igual ? { caEstado: 'igual', claveWeb: '', caClave: yo.caja } : { caEstado: 'distinta' });
  return true;
}

/* ---- usuarios que salen de Control de Accesos ---- */
function claveCA_(t) {
  const c = String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 20) throw new Error('CLAVE');
  return sha_(c);
}
function abrirLista_(k, cif) {
  return JSON.parse(Utilities.ungzip(Utilities.newBlob(descifrarBytes_(k, cif), 'application/x-gzip')).getDataAsString('UTF-8'));
}

/** d.cif = lista entera de [uid, usuario, rango, completo, 'sal:huella' o '', baja, cambio]. Sin «aplicar» solo cuenta lo que haría. */
function desdeCA_(p, yo) {
  const d = p.d || {};
  if (d.f !== 'PM' || d.o !== 'CA' || d.m !== 'USU') throw new Error('Esos datos no son los usuarios de Control de Accesos');
  if (+d.v !== 1) throw new Error('El programa es más nuevo que la web; hay que actualizar la web');
  const props = PropertiesService.getScriptProperties();
  const clave = p.clave || props.getProperty('clave_ca');
  if (!clave) return { estado: 'clave' };
  let l;
  try { l = abrirLista_(claveCA_(clave), d.cif); } catch (e) { return { estado: 'clave', mal: true }; }
  if (p.clave) props.setProperty('clave_ca', String(p.clave));
  const n = parseInt(d.n, 10) || 0;
  if (ajuste_('ca_id', '') === String(d.id) && n < +ajuste_('ca_n', '0') && !p.forzar) return { estado: 'antiguo', t: ajuste_('ca_t', '') };
  const ap = !!p.aplicar;
  const r = { estado: ap ? 'hecho' : 'previo', nuevos: [], unidos: [], claves: [], bajas: [], dudosos: [], comunes: [] };
  const us = leer_('Usuarios').slice();
  const ficha = {};
  leer_('Personas').forEach(function (x) { ficha[x.id] = norm_(x.nombre); });
  l.forEach(function (x) {
    const uid = d.id + ':' + x[0], usuario = texto_(x[1], 30).toLowerCase().replace(/\s+/g, ''), completo = texto_(x[3], 80), huella = x[4] || '';
    const quien = completo || x[1];
    let u = us.filter(function (y) { return y.caUid === uid; })[0];
    if (x[5]) {
      if (u && u.rol !== 'admin' && u.activo === '1') {
        r.bajas.push(quien);
        if (ap) { cambiar_('Usuarios', u, { activo: '0' }); borrarFilas_('Sesiones', function (s) { return s.usuarioId === u.id; }); }
      }
      return;
    }
    if (!u && completo) {
      const m = us.filter(function (y) { return y.activo === '1' && String(y.caUid).indexOf(d.id + ':') !== 0 && (norm_(y.nombre) === norm_(completo) || (y.personaId && ficha[y.personaId] === norm_(completo))); });
      if (m.length === 1) { u = m[0]; r.unidos.push(quien); if (ap) cambiar_('Usuarios', u, { caUid: uid }); }
    }
    if (!u) {
      const otro = us.filter(function (y) { return y.usuario === usuario; })[0];
      if (otro) { r.dudosos.push([quien, usuario, otro.nombre]); return; }
      if (!huella || !completo) { r.comunes.push(quien); return; }
      r.nuevos.push(quien);
      if (!ap) return;
      u = agregar_('Usuarios', { id: id_(), usuario: usuario, nombre: completo.slice(0, 40), rol: 'usuario', activo: '1', debeCambiar: '0', creado: ahora_(), caUid: uid });
    } else if (huella && u.caHuella && abrir_(u.caHuella) !== huella) r.claves.push(quien);
    if (!ap) return;
    const c = { caUsuario: usuario };
    if (abrir_(u.caHuella) !== huella) { c.caHuella = huella ? cerrar_(huella) : ''; c.caEstado = ''; c.caClave = ''; }
    cambiar_('Usuarios', u, c);
  });
  if (!ap) return r;
  if (String(d.cif).length > 49000) throw new Error('La lista de usuarios es demasiado grande');
  ponerAjuste_('ca_lista', d.cif); ponerAjuste_('ca_id', String(d.id)); ponerAjuste_('ca_n', String(n)); ponerAjuste_('ca_t', String(d.t || ''));
  enlazarPersonas_();
  registrar_(yo, 'recibe usuarios de Control de Accesos', r.nuevos.length + ' nuevos, ' + r.bajas.length + ' bajas');
  return r;
}

/** La misma lista, con las contraseñas cambiadas en la web, para llevarla a Gestión de servicios. */
function usuariosPrograma_() {
  const clave = PropertiesService.getScriptProperties().getProperty('clave_ca'), cif = ajuste_('ca_lista', '');
  if (!clave || !cif) throw new Error('Todavía no se han traído los usuarios de Control de Accesos');
  const k = claveCA_(clave), id = ajuste_('ca_id', '');
  const por = {};
  leer_('Usuarios').forEach(function (u) { if (u.caUid) por[u.caUid] = u; });
  const l = abrirLista_(k, cif).map(function (x) {
    const u = por[id + ':' + x[0]];
    if (u && u.claveWeb === '1' && u.huella) x[4] = abrir_(u.huella) || x[4];
    return x;
  });
  const z = Utilities.gzip(Utilities.newBlob(JSON.stringify(l), 'application/json')).getBytes();
  return { f: 'PM', v: 1, o: 'WEB', m: 'USU', n: Date.now(), t: ahora_(), id: id, cif: cifrarBytes_(k, Array.prototype.slice.call(z)) };
}

/* ======================= permisos y usuarios ======================= */

function norm_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
}

/** ¿Tiene ese permiso? Quien puede cambiar, puede ver. */
function puede_(yo, p) {
  if (yo.rol === 'admin') return true;
  const l = lista_(yo.permisos);
  return l.indexOf(p) >= 0 || (/_ver$/.test(p) && l.indexOf(p.replace('_ver', '_editar')) >= 0);
}
function exige_(yo, p) { if (!puede_(yo, p)) throw new Error('No tienes permiso para esto'); }

const PUBLICAS = {
  hola: function () { return { hayUsuarios: leer_('Usuarios').length > 0, version: VERSION }; },
  primerAdmin: primerAdmin_,
  entrar: entrar_
};

function despachar_(p) {
  const a = String(p.accion || '');
  if (Object.prototype.hasOwnProperty.call(PUBLICAS, a)) return PUBLICAS[a](p);
  const yo = sesion_(p.token);
  if (a === 'salir') return salir_(p);
  const sec = seccion_(p.sec);
  if (a === 'verClave') return verClave_(yo);
  if (a === 'cambiarClave') { const r = cambiarClave_(p, yo); return { resultado: r, estado: sec.datos(yo) }; }
  return sec.atender(a, p, yo);
}

function seccion_(s) {
  if (s === 'cantina' && ajuste_('cantina_off', '')) throw new Error('La cantina está desactivada');
  return s === 'cantina' ? CANTINA : s === 'vehiculos' ? VEHICULOS : WEB;
}

function claveProvisional_() {
  const s = 'abcdefghjkmnpqrstuvwxyz23456789';
  const azar = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  let c = '';
  for (let i = 0; i < 8; i++) c += s.charAt(parseInt(azar.slice(i * 4, i * 4 + 4), 16) % s.length);
  return c;
}

function usuarioPorId_(id) {
  const u = leer_('Usuarios').filter(function (x) { return x.id === id; })[0];
  if (!u) throw new Error('Usuario no encontrado');
  return u;
}

function guardarUsuario_(p, yo) {
  const usuario = texto_(p.usuario, 30).toLowerCase().replace(/\s+/g, '');
  const nombre = texto_(p.nombre, 40);
  if (!usuario || !nombre) throw new Error('Faltan el usuario o el nombre');
  if (leer_('Usuarios').some(function (u) { return u.usuario === usuario && u.id !== p.id; })) throw new Error('Ese usuario ya existe');
  const cumple = texto_(p.cumple, 5);
  if (cumple && !/^\d{2}-\d{2}$/.test(cumple)) throw new Error('Cumpleaños con formato MM-DD');
  const personaId = texto_(p.personaId, 20);
  if (personaId && leer_('Usuarios').some(function (u) { return u.personaId === personaId && u.id !== p.id && u.activo === '1'; })) throw new Error('Esa ficha ya es de otro usuario');
  const c = { usuario: usuario, nombre: nombre, rol: p.rol === 'admin' ? 'admin' : 'usuario', cumple: cumple, personaId: personaId,
              permisos: PERMISOS.filter(function (x) { return (p.permisos || []).indexOf(x) >= 0; }).join(',') };
  if (p.id) {
    const u = usuarioPorId_(p.id);
    const activo = p.activo !== false;
    if (u.id === yo.id && (c.rol !== 'admin' || !activo)) throw new Error('No puedes quitarte a ti mismo el rol de administrador');
    c.activo = activo ? '1' : '0';
    if (c.rol === 'admin') { c.caja = ''; c.caClave = ''; }
    cambiar_('Usuarios', u, c);
    if (!activo) borrarFilas_('Sesiones', function (s) { return s.usuarioId === u.id; });
    registrar_(yo, 'edita usuario', nombre + ' (' + (c.rol === 'admin' ? 'admin' : c.permisos || 'normal') + ')');
    return { id: u.id };
  }
  const provisional = claveProvisional_();
  c.id = id_(); c.activo = '1'; c.debeCambiar = '1'; c.creado = ahora_();
  ponerClave_(agregar_('Usuarios', c), provisional, '');
  enlazarPersonas_();
  registrar_(yo, 'crea usuario', nombre);
  return { id: c.id, usuario: usuario, provisional: provisional };
}

function reiniciarClave_(p, yo) {
  const u = usuarioPorId_(p.id);
  const provisional = claveProvisional_();
  ponerClave_(u, provisional, '');
  cambiar_('Usuarios', u, { debeCambiar: '1', claveWeb: '1', caEstado: '' });
  borrarFilas_('Sesiones', function (s) { return s.usuarioId === u.id; });
  registrar_(yo, 'reinicia contraseña', u.nombre);
  return { usuario: u.usuario, provisional: provisional };
}

/** Une cada usuario con su ficha solo si el nombre completo o el nombre corto coincide con UNA persona. El resto, a mano. */
function enlazarPersonas_() {
  const ps = leer_('Personas').filter(function (p) { return p.activo === '1'; });
  const cogidas = {};
  leer_('Usuarios').forEach(function (u) { if (u.personaId) cogidas[u.personaId] = 1; });
  const pares = [];
  leer_('Usuarios').forEach(function (u) {
    if (u.personaId || u.activo !== '1') return;
    const n = norm_(u.nombre), k = norm_(u.usuario);
    const c = ps.filter(function (p) { return norm_(p.nombre) === n || (p.alias && (norm_(p.alias) === n || norm_(p.alias).replace(/ /g, '') === k)); });
    if (c.length === 1 && !cogidas[c[0].id]) pares.push([u, c[0].id]);
  });
  pares.forEach(function (x) {      // si dos usuarios apuntan a la misma ficha, no se decide solo
    if (pares.filter(function (y) { return y[1] === x[1]; }).length === 1) cambiar_('Usuarios', x[0], { personaId: x[1] });
  });
}

/* ======================= inicio: mi ficha, servicios, fichas y usuarios ======================= */

const WEB = (function () {
  const VACIO = '=';              // «conflicto» guarda '=' + lo que dice el programa

  function atender(a, p, yo) {
    if (a === 'datos') return datos(yo);
    if (a === 'cambios') { exigeEditar(yo); return { resultado: cambios(yo) }; }
    if (a === 'comprobarCA') { const r = comprobarCA_(p, yo); return { resultado: r, estado: datos(yo) }; }
    if (a === 'usuariosPrograma') { if (yo.rol !== 'admin') throw new Error('Solo el administrador puede hacer esto'); return { resultado: usuariosPrograma_() }; }
    const ACC = {
      ponerServicio: ['serv_editar', ponerServicio], resolver: ['serv_editar', resolver], desdePrograma: ['serv_editar', desdePrograma],
      guardarFicha: ['fichas_editar', guardarFicha], guardarUsuario: ['admin', guardarUsuario_], reiniciarClave: ['admin', reiniciarClave_],
      desdeCA: ['admin', desdeCA_], cantinaSi: ['admin', cantinaSi]
    };
    if (Object.prototype.hasOwnProperty.call(LIBRES, a)) { const r = LIBRES[a](p, yo); return { resultado: r, estado: datos(yo) }; }
    if (a === 'misDatos') { const r = misDatos(p, yo); return { resultado: r, estado: datos(yo) }; }
    if (!Object.prototype.hasOwnProperty.call(ACC, a)) throw new Error('Acción desconocida');
    if (ACC[a][0] === 'admin') { if (yo.rol !== 'admin') throw new Error('Solo el administrador puede hacer esto'); }
    else exige_(yo, ACC[a][0]);
    const r = ACC[a][1](p, yo);
    return { resultado: r, estado: datos(yo) };
  }

  function exigeEditar(yo) { if (!puede_(yo, 'serv_editar') && !puede_(yo, 'fichas_editar')) throw new Error('No tienes permiso para esto'); }
  function json(t, def) { try { return JSON.parse(t || 'null') || def; } catch (e) { return def; } }
  function persona(id) {
    const p = leer_('Personas').filter(function (x) { return x.id === String(id); })[0];
    if (!p) throw new Error('Persona no encontrada');
    return p;
  }

  /** El administrador quita o pone la cantina para todos. Las cuentas y los productos se quedan guardados. */
  function cantinaSi(p, yo) {
    ponerAjuste_('cantina_off', p.si ? '' : '1');
    registrar_(yo, p.si ? 'activa la cantina' : 'desactiva la cantina', '');
    return true;
  }

  function datos(yo) {
    const hoy = hoy_();
    const ve = puede_(yo, 'serv_ver'), fichas = puede_(yo, 'fichas_ver');
    const editor = puede_(yo, 'serv_editar') || puede_(yo, 'fichas_editar');
    const out = {
      version: VERSION, sello: SELLO_, hoy: hoy,
      yo: { id: yo.id, usuario: yo.usuario, nombre: yo.nombre, rol: yo.rol, debeCambiar: yo.debeCambiar === '1',
            permisos: PERMISOS.filter(function (x) { return puede_(yo, x); }) },
      gs: { t: ajuste_('gs_t', ''), d2: ajuste_('gs_d2', '') },
      ficha: null
    };
    if (yo.rol !== 'admin' && yo.caHuella) out.yo.ca = { estado: yo.caEstado, sal: yo.caEstado || !yo.caja ? '' : abrir_(yo.caHuella).split(':')[0] };
    const ps = leer_('Personas'), ss = leer_('Servicios');
    const mia = yo.personaId ? ps.filter(function (p) { return p.id === yo.personaId && p.activo === '1'; })[0] : null;
    if (ajuste_('cantina_off', '')) out.sinCantina = 1;
    if (mia) {
      out.ficha = completa(mia);
      out.misDatos = {};
      propios(mia.id).forEach(function (x) { out.misDatos[x.campo] = x.valor ? abrir_(x.valor) : ''; });
      out.deps = json(ajuste_('gs_deps', ''), []);
      out.ficha.servicios = ss.filter(function (s) { return s.personaId === mia.id && s.fecha >= hoy && s.codigo; })
        .map(function (s) { return [s.fecha, s.codigo, +s.slot]; }).sort(function (a, b) { return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[2] - b[2]; });
    }
    if (mia || ve) { out.tipos = json(ajuste_('gs_tipos', ''), []); out.festivos = json(ajuste_('gs_festivos', ''), []); }
    // Lista de ordenanza: el cabo de Estado Mayor, el día antes y el mismo día; siempre, los administradores, la oficina y los mandos.
    const listas = [hoy, sumarDias_(hoy, 1)].filter(function (f) { return ve || puede_(yo, 'orden_ver') || (mia && (mandoOficina(mia) || caboEM(mia, ss, f))); });
    // Para todos: quién está de servicio cada día. Nunca quién falta ni por qué.
    if (ajuste_('gs_t', '')) {
      if (!out.tipos) { out.tipos = json(ajuste_('gs_tipos', ''), []); out.festivos = json(ajuste_('gs_festivos', ''), []); }
      const act = {}, lunes = sumarDias_(hoy, -((new Date(hoy + 'T12:00:00Z').getUTCDay() + 6) % 7));   // la semana entera, para el parte
      out.gente = ps.filter(function (p) { return p.activo === '1'; }).sort(function (a, b) { return a.orden - b.orden; })
        .map(function (p) { act[p.id] = 1; return [p.id, p.rango, p.alias || p.nombre]; });
      out.turnos = ss.filter(function (s) { return act[s.personaId] && s.fecha >= lunes && s.codigo && deServicio(s.codigo, out.tipos); })
        .map(function (s) { return [s.personaId, s.fecha, s.codigo]; });
      out.adjuntos = json(ajuste_('gs_adj', ''), []).filter(function (x) { return x[0] >= lunes && act[x[2]]; });
      out.solicitudes = solicitudes(yo, mia, ps, ss, out.tipos);
      out.simulacros = simulacros(yo, mia, ps, ss, out.tipos);
    }
    out.cal = yo.cal ? abrir_(yo.cal) : '';
    if (listas.length && !out.tipos) { out.tipos = json(ajuste_('gs_tipos', ''), []); out.festivos = json(ajuste_('gs_festivos', ''), []); }
    if (listas.length && ajuste_('gs_t', '')) out.ordenanza = listas.map(function (f) { return Object.assign({ fecha: f }, ordenanza(ps, ss, f)); });
    if (ve) {
      const desde = sumarDias_(hoy, -7);
      out.servicios = ss.filter(function (s) { return s.fecha >= desde && (s.codigo || s.cambiado); }).map(function (s) {
        return [s.personaId, s.fecha, +s.slot, s.codigo, s.cambiado ? 1 : 0, s.conflicto];
      });
      out.eventos = json(ajuste_('gs_eventos', ''), []).filter(function (e) { return e[3] >= hoy; });
    }
    if (ve || fichas) {
      out.personas = ps.filter(function (p) { return p.activo === '1'; }).sort(function (a, b) { return a.orden - b.orden; }).map(function (p) {
        return fichas ? completa(p) : { id: p.id, rango: p.rango, nombre: p.nombre, alias: p.alias };
      });
    }
    if (fichas) out.departamentos = json(ajuste_('gs_deps', ''), []);
    if (editor) {
      out.pendientes = ss.filter(function (s) { return s.cambiado; }).length + ps.filter(function (p) { return p.cambiado; }).length + (fichas ? leer_('Propios').filter(function (x) { return x.valor; }).length : 0);
    }
    if (yo.rol === 'admin') {
      out.ca = { t: ajuste_('ca_t', '') };
      out.usuarios = leer_('Usuarios').map(function (u) {
        return { id: u.id, usuario: u.usuario, nombre: u.nombre, rol: u.rol, activo: u.activo === '1', cumple: u.cumple,
                 debeCambiar: u.debeCambiar === '1', permisos: lista_(u.permisos), personaId: u.personaId,
                 caUsuario: u.caUsuario, caEstado: u.caEstado };
      });
    }
    return out;
  }

  /* ---- lista de ordenanza: quién trabaja ese día y está en la primera formación ---- */
  function delDia(ss, id, f) {
    return ss.filter(function (s) { return s.personaId === id && s.fecha === f && s.codigo; })
      .sort(function (a, b) { return a.slot - b.slot; }).map(function (s) { return s.codigo; });
  }
  function soldado(p) { return /SOLDADO|SDO/.test(norm_(p.rango)); }
  /** Oficina y mandos según el programa («base»), no según lo que cada uno se haya cambiado aquí. */
  function mandoOficina(p) {
    const b = json(p.base, {});
    return /OFICINA|MANDO/.test(norm_(b.deps)) || /SGTO|SARGENTO|BRIGADA|SUBTTE|SUBTENIENTE|SBTTE|TTE|TENIENTE|ALFEREZ|CAPITAN|CAP\b|COMANDANTE|CTE/.test(norm_(b.rango));
  }
  function lleva(cs, que) { return cs.some(function (c) { return norm_(c) === que; }); }
  function caboEM(p, ss, f) { return !soldado(p) && lleva(delDia(ss, p.id, f), 'ESTADO MAYOR'); }
  /** Los tipos traen la casilla «Falta al trabajo» del programa (desde la 4.6); sin ella, faltan los del grupo LIBRE. */
  function falta(c, tipos) {
    const n = norm_(c), t = tipos.filter(function (x) { return norm_(x[0]) === n; })[0];
    if (/^NO DISP/.test(n)) return true;
    if (!t) return false;
    return t.length > 3 ? !!t[3] : norm_(t[1]) === 'LIBRE' && !/^(MANIOBRAS|JIA|JIC)$/.test(n);
  }
  function ordenanza(ps, ss, f) {
    const tipos = json(ajuste_('gs_tipos', ''), []);
    const fiesta = [0, 6].indexOf(diaSemana_(f)) >= 0 || json(ajuste_('gs_festivos', ''), []).some(function (x) { return x[0] === f; });
    const r = { lista: [], faltan: [] };
    ps.filter(function (p) { return p.activo === '1'; }).sort(function (a, b) { return a.orden - b.orden; }).forEach(function (p) {
      const cs = delDia(ss, p.id, f), x = [p.rango, p.alias || p.nombre, cs.join(' + ')];
      if (cs.some(function (c) { return falta(c, tipos); }) || lleva(cs, 'AUTOBUS') || (soldado(p) && lleva(cs, 'ESTADO MAYOR'))) r.faltan.push(x);
      else if (!fiesta || cs.length) r.lista.push(x);    // en fin de semana y festivo solo se espera a quien tiene servicio
    });
    return r;
  }

  /* ---- solicitudes: pedir días libres y cambiar un servicio con un compañero ---- */
  function tipoDe(c, tipos) { const n = norm_(c); return tipos.filter(function (x) { return norm_(x[0]) === n; })[0]; }
  function deServicio(c, tipos) { const t = tipoDe(c, tipos); return !!t && (norm_(t[1]) === 'SERVICIO' || /^LIMPIEZA/.test(norm_(c))); }
  function esLibre(c, tipos) { const t = tipoDe(c, tipos); return !!t && norm_(t[1]) === 'LIBRE' && !/^(MANIOBRAS|JIA|JIC)$/.test(norm_(c)); }
  function nombreP(id, ps) { const p = ps.filter(function (x) { return x.id === id; })[0]; return p ? p.alias || p.nombre : ''; }
  /** AP26 o PO26 → 2026. Los dos valen su año y enero del siguiente, y solo gastan días laborables. */
  function anioAP(c) { const m = /^(?:A\.?P|P\.?O)\.? ?(\d{2})$/.exec(norm_(c)); return m ? 2000 + (+m[1]) : 0; }
  function valeAP(anio, f) { return +f.slice(0, 4) === anio || (+f.slice(0, 4) === anio + 1 && f.slice(5, 7) === '01'); }

  /** Lo que una persona puede pedir: [código, cuántos le quedan o null si el programa no los cuenta]. Ya resta lo pedido y lo aceptado sin pasar. */
  function pedibles(per, ss, tipos, menos, sim) {
    const dias = json(per.dias, {}), out = [], ya = {};
    const cuenta = function (f) { return !sim || f < sim.d1 || f > sim.d2; };     // en una simulación, lo que ya hay puesto en sus fechas son esos mismos días
    const enCurso = function (cod) {
      let n = 0;
      leer_('Solicitudes').forEach(function (s) { if (s.t === 'dias' && s.personaId === per.id && s.estado === 'oficina' && s.id !== menos) { const d = json(s.datos, {}); if (norm_(d.c) === norm_(cod)) n += d.f.filter(cuenta).length; } });
      return n;
    };
    const sinPasar = function (cod, usados) {
      return ss.filter(function (s) { return s.personaId === per.id && cuenta(s.fecha) && s.cambiado && norm_(s.codigo) === norm_(cod) && norm_(s.base) !== norm_(cod) && usados.indexOf(s.fecha) < 0; }).length;
    };
    const mete = function (cod, quedan, usados) { ya[norm_(cod)] = 1; const q = quedan - enCurso(cod) - sinPasar(cod, usados); if (q > 0) out.push([cod, q]); };
    const esPO = function (c) { return /^P\.?O\.?( ?\d{2})?$/.test(norm_(c)); }, conPO = (dias.otros || []).some(function (a) { return esPO(a[0]); });      // desde la 4.7 el programa cuenta los PO
    const dentro = function (l) { return l.filter(function (f) { return !cuenta(f); }).length; };
    const puestos = function (cod) {      // los que el programa ya ha restado en las fechas de la simulación
      if (!sim) return 0;
      const v = {}, corto = norm_(cod).replace(/ ?\d{2}$/, ''), an = anioAP(cod);
      ss.forEach(function (s) { const b = norm_(s.base); if (s.personaId === per.id && !cuenta(s.fecha) && (b === norm_(cod) || (an && b === corto && +s.fecha.slice(0, 4) === an)) && (!an || laborable(s.fecha, sim.fiestas))) v[s.fecha] = 1; });
      return Object.keys(v).length;
    };
    (dias.ap || []).forEach(function (a) { mete('AP' + String(a[0]).slice(2), a[1] + dentro(a[3] || []), a[3] || []); });
    (dias.otros || []).forEach(function (a) { mete(a[0], a[1] + puestos(a[0]), []); });
    tipos.forEach(function (t) { if (esLibre(t[0], tipos) && !ya[norm_(t[0])] && !(esPO(t[0]) ? conPO : anioAP(t[0]))) out.push([t[0], null]); });
    return out;
  }

  function solicitudes(yo, mia, ps, ss, tipos) {
    const jefe = puede_(yo, 'serv_editar'), desde = sumarDias_(hoy_(), -30);
    const r = { jefe: jefe, puedo: mia ? pedibles(mia, ss, tipos) : [], lista: [] };
    leer_('Solicitudes').forEach(function (s) {
      const suya = mia && s.personaId === mia.id, conmigo = mia && s.conId === mia.id;
      if (!(suya || conmigo || (jefe && s.estado !== 'companero'))) return;
      if (s.resuelta && s.resuelta < desde) return;
      const d = json(s.datos, {});
      const x = { id: s.id, t: s.t, fecha: s.fecha, de: nombreP(s.personaId, ps), con: s.conId ? nombreP(s.conId, ps) : '', suya: !!suya, conmigo: !!conmigo, d: d, nota: s.nota, estado: s.estado, respuesta: s.respuesta, quien: s.quien };
      if (jefe && s.estado === 'oficina' && s.t === 'dias') {      // cobertura: cuántos faltan ya esos días y si tiene algo puesto
        x.dias = d.f.map(function (f) {
          const cs = delDia(ss, s.personaId, f);
          const fuera = ps.filter(function (p) { return p.activo === '1' && p.id !== s.personaId && delDia(ss, p.id, f).some(function (c) { return falta(c, tipos); }); }).length;
          return [f, fuera, cs.join(' + ')];
        });
      }
      r.lista.push(x);
    });
    r.lista.reverse();
    return r;
  }

  function miFicha(yo) {
    if (!yo.personaId) throw new Error('Tu usuario todavía no está unido a tu ficha');
    const p = persona(yo.personaId);
    if (p.activo !== '1') throw new Error('Tu ficha no está activa');
    return p;
  }
  function solicitud(id, estado) {
    const s = leer_('Solicitudes').filter(function (x) { return x.id === String(id); })[0];
    if (!s) throw new Error('Esa solicitud ya no existe');
    if (s.estado !== estado) throw new Error('Esa solicitud ya está contestada');
    return s;
  }
  function fechaBuena(f) { return /^\d{4}-\d{2}-\d{2}$/.test(f) && sumarDias_(f, 0) === f && f >= hoy_() && f <= sumarDias_(hoy_(), 400); }
  function tope(per) { if (leer_('Solicitudes').filter(function (s) { return s.personaId === per.id && (s.estado === 'oficina' || s.estado === 'companero'); }).length >= 10) throw new Error('Tienes demasiadas solicitudes sin contestar'); }

  function pedirDias(p, yo) {
    const per = miFicha(yo), ss = leer_('Servicios'), tipos = json(ajuste_('gs_tipos', ''), []);
    const fs = (p.fechas || []).map(String).filter(function (f, i, l) { return l.indexOf(f) === i; }).sort();
    if (!fs.length) throw new Error('Elige algún día');
    if (fs.length > 40 || !fs.every(fechaBuena)) throw new Error('Hay una fecha que no es correcta');
    const c = pedibles(per, ss, tipos).filter(function (x) { return norm_(x[0]) === norm_(p.codigo); })[0];
    if (!c) throw new Error('No te quedan días de ese tipo');
    if (c[1] !== null && fs.length > c[1]) throw new Error('Has elegido ' + fs.length + ' días y te quedan ' + c[1]);
    const ap = anioAP(c[0]), fiestas = festivos();
    if (ap && !fs.every(function (f) { return laborable(f, fiestas); })) throw new Error('Los ' + c[0] + ' solo se piden para días laborables: quita los fines de semana y los festivos');
    if (ap && !fs.every(function (f) { return valeAP(ap, f); })) throw new Error('Los ' + c[0] + ' valen hasta el 31 de enero de ' + (ap + 1));
    leer_('Solicitudes').forEach(function (s) { if (s.t === 'dias' && s.personaId === per.id && s.estado === 'oficina' && json(s.datos, {}).f.some(function (f) { return fs.indexOf(f) >= 0; })) throw new Error('Ya has pedido alguno de esos días'); });
    if (fs.some(function (f) { return delDia(ss, per.id, f).some(function (x) { return falta(x, tipos); }); })) throw new Error('Alguno de esos días ya lo tienes libre');
    tope(per);
    agregar_('Solicitudes', { id: id_(), t: 'dias', fecha: ahora_(), personaId: per.id, datos: JSON.stringify({ c: c[0], f: fs }), nota: texto_(p.nota, 200), estado: 'oficina' });
    registrar_(yo, 'pide días', c[0] + ': ' + fs.join(', '));
    return true;
  }

  function filaServ(ss, id, f, cod) { return ss.filter(function (s) { return s.personaId === id && s.fecha === f && norm_(s.codigo) === norm_(cod); })[0]; }
  /** ¿Sigue valiendo el cambio? d = {f, c} servicio de quien lo pide; {f2, c2} el del compañero, si lo hay. */
  function comprobarCambio(a, b, d, ss) {
    if (d.f < hoy_() || (d.f2 && d.f2 < hoy_())) throw new Error('Ese servicio ya ha pasado');
    if (a.id === b.id || a.activo !== '1' || b.activo !== '1') throw new Error('Elige a otro compañero');
    const sa = filaServ(ss, a.id, d.f, d.c), sb = d.f2 ? filaServ(ss, b.id, d.f2, d.c2) : null;
    if (!sa || (d.f2 && !sb)) throw new Error('El Cuadrante ha cambiado y ese servicio ya no está puesto');
    if (sa.conflicto || (sb && sb.conflicto)) throw new Error('Ese servicio no coincide con el programa. Hay que resolverlo antes');
    const ocupa = function (p, f, menos) { return ss.filter(function (s) { return s.personaId === p.id && s.fecha === f && s.codigo && s !== menos; }).map(function (s) { return s.codigo; }); };
    if (ocupa(b, d.f, sb).length) throw new Error((b.alias || b.nombre) + ' ya tiene algo puesto el ' + d.f.split('-').reverse().join('/'));
    if (d.f2 && ocupa(a, d.f2, sa).length) throw new Error((a.alias || a.nombre) + ' ya tiene algo puesto el ' + d.f2.split('-').reverse().join('/'));
    return [sa, sb];
  }
  function pedirCambio(p, yo) {
    const a = miFicha(yo), b = persona(p.con), ss = leer_('Servicios'), tipos = json(ajuste_('gs_tipos', ''), []);
    const d = { f: String(p.f || ''), c: texto_(p.c, 40) };
    if (p.f2) { d.f2 = String(p.f2); d.c2 = texto_(p.c2, 40); }
    if (!fechaBuena(d.f) || (d.f2 && !fechaBuena(d.f2))) throw new Error('Hay una fecha que no es correcta');
    if (!deServicio(d.c, tipos) || (d.f2 && !deServicio(d.c2, tipos))) throw new Error('Solo se pueden cambiar servicios');
    comprobarCambio(a, b, d, ss);
    if (!leer_('Usuarios').some(function (u) { return u.personaId === b.id && u.activo === '1'; })) throw new Error((b.alias || b.nombre) + ' todavía no tiene usuario en la web y no podría aceptarlo');
    if (leer_('Solicitudes').some(function (s) { return s.t === 'cambio' && s.personaId === a.id && (s.estado === 'companero' || s.estado === 'oficina') && json(s.datos, {}).f === d.f && norm_(json(s.datos, {}).c) === norm_(d.c); })) throw new Error('Ya has pedido cambiar ese servicio');
    tope(a);
    agregar_('Solicitudes', { id: id_(), t: 'cambio', fecha: ahora_(), personaId: a.id, conId: b.id, datos: JSON.stringify(d), nota: texto_(p.nota, 200), estado: 'companero' });
    registrar_(yo, 'propone cambio', (b.alias || b.nombre) + ' ' + d.f + ' ' + d.c);
    return true;
  }
  /** El compañero dice que sí o que no. */
  function contestar(p, yo) {
    const s = solicitud(p.id, 'companero');
    if (!yo.personaId || s.conId !== yo.personaId) throw new Error('Esa solicitud no es para ti');
    if (p.si) { comprobarCambio(persona(s.personaId), persona(s.conId), json(s.datos, {}), leer_('Servicios')); cambiar_('Solicitudes', s, { estado: 'oficina' }); }
    else cambiar_('Solicitudes', s, { estado: 'rechazada', respuesta: texto_(p.respuesta, 200), quien: yo.nombre, resuelta: ahora_() });
    registrar_(yo, p.si ? 'acepta cambio' : 'no acepta cambio', nombreP(s.personaId, leer_('Personas')));
    return true;
  }
  function anular(p, yo) {
    const s = leer_('Solicitudes').filter(function (x) { return x.id === String(p.id); })[0];
    if (!s || !yo.personaId || s.personaId !== yo.personaId) throw new Error('Esa solicitud no es tuya');
    if (s.estado !== 'companero' && s.estado !== 'oficina') throw new Error('Esa solicitud ya está contestada');
    cambiar_('Solicitudes', s, { estado: 'anulada', resuelta: ahora_() });
    return true;
  }
  /** La oficina acepta o rechaza. Al aceptar se pone en los servicios de la web y viaja al programa con los demás cambios. */
  function decidir(p, yo) {
    exige_(yo, 'serv_editar');
    const s = solicitud(p.id, 'oficina'), d = json(s.datos, {}), per = persona(s.personaId), ss = leer_('Servicios');
    if (p.si && s.t === 'dias') {
      if (d.f.some(function (f) { return f < hoy_(); })) throw new Error('Alguno de esos días ya ha pasado');
      const q = pedibles(per, ss, json(ajuste_('gs_tipos', ''), []), s.id).filter(function (x) { return norm_(x[0]) === norm_(d.c); })[0];
      if (!q || (q[1] !== null && q[1] < d.f.length)) throw new Error('Ya no le quedan tantos días de ese tipo');
      if (ss.some(function (x) { return x.personaId === per.id && d.f.indexOf(x.fecha) >= 0 && x.conflicto; })) throw new Error('Alguno de esos días no coincide con el programa. Hay que resolverlo antes');
      d.f.forEach(function (f) {
        const hay = ss.filter(function (x) { return x.personaId === per.id && x.fecha === f && x.codigo; });
        hay.forEach(function (x) { if (+x.slot) ponerServicio({ personaId: per.id, fecha: f, slot: x.slot, codigo: '' }, yo); });
        ponerServicio({ personaId: per.id, fecha: f, slot: 0, codigo: d.c }, yo);
      });
    } else if (p.si) {
      const b = persona(s.conId), x = comprobarCambio(per, b, d, ss);
      const sa = +x[0].slot, sb = x[1] ? +x[1].slot : 0;
      ponerServicio({ personaId: per.id, fecha: d.f, slot: sa, codigo: '' }, yo);
      if (d.f2) ponerServicio({ personaId: b.id, fecha: d.f2, slot: sb, codigo: '' }, yo);
      ponerServicio({ personaId: b.id, fecha: d.f, slot: 0, codigo: d.c }, yo);
      if (d.f2) ponerServicio({ personaId: per.id, fecha: d.f2, slot: 0, codigo: d.c2 }, yo);
    }
    cambiar_('Solicitudes', s, { estado: p.si ? 'aceptada' : 'rechazada', respuesta: texto_(p.respuesta, 200), quien: yo.nombre, resuelta: ahora_() });
    registrar_(yo, p.si ? 'acepta solicitud' : 'rechaza solicitud', per.nombre + ' ' + s.datos);
    return true;
  }

  /* ---- calendario del móvil ---- */
  function enlaceCal(p, yo) {
    miFicha(yo);
    cambiar_('Usuarios', yo, { cal: p.quitar ? '' : cerrar_(yo.id + '-' + (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '')) });
    registrar_(yo, p.quitar ? 'quita su calendario' : 'crea su calendario', '');
    return true;
  }
  function calendario(cual) {
    const u = leer_('Usuarios').filter(function (x) { return x.id === cual.split('-')[0]; })[0];
    if (!u || u.activo !== '1' || !u.cal || !u.personaId || abrir_(u.cal) !== cual) return '';
    const per = leer_('Personas').filter(function (p) { return p.id === u.personaId && p.activo === '1'; })[0];
    if (!per) return '';
    const dia = function (f) { return f.replace(/-/g, ''); }, esc = function (t) { return String(t).replace(/[\\;,]/g, function (c) { return '\\' + c; }).replace(/[\r\n]+/g, ' ').slice(0, 60); };
    const sello = Utilities.formatDate(new Date(), 'UTC', "yyyyMMdd'T'HHmmss'Z'");
    const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Servicios//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Mis servicios', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
    leer_('Servicios').filter(function (s) { return s.personaId === per.id && s.codigo && !/^NO DISP/.test(norm_(s.codigo)); }).forEach(function (s) {
      l.push('BEGIN:VEVENT', 'UID:' + u.id + '-' + dia(s.fecha) + '-' + s.slot + '@servicios', 'DTSTAMP:' + sello, 'DTSTART;VALUE=DATE:' + dia(s.fecha), 'DTEND;VALUE=DATE:' + dia(sumarDias_(s.fecha, 1)),
        'SUMMARY:' + esc(s.codigo), 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('Mañana: ' + s.codigo), 'TRIGGER:-PT4H', 'END:VALARM', 'END:VEVENT');
    });
    l.push('END:VCALENDAR');
    return l.join('\r\n') + '\r\n';
  }
  const LIBRES = { pedirDias: pedirDias, pedirCambio: pedirCambio, contestar: contestar, anular: anular, decidir: decidir, enlaceCal: enlaceCal,
    simGuardar: simGuardar, simFase: simFase, simBorrar: simBorrar, simDias: simDias, simAviso: simAviso, simVisto: simVisto };      // cada una mira quién es

  /* ---- simulador de vacaciones ---- */
  /** 1: cabos y soldados, cuentan siempre; 2: cabos 1º y mayores, solo si la oficina quiere; 0: los demás no cuentan. */
  function claseSim(p) {
    const r = norm_(json(p.base, {}).rango || p.rango);
    if (/SOLDADO|SDO/.test(r)) return 1;
    return /CABO|CBO|CB1/.test(r) ? (/1|PRIMERO|MAYOR/.test(r) ? 2 : 1) : 0;
  }
  function festivos() { const r = {}; json(ajuste_('gs_festivos', ''), []).forEach(function (x) { r[x[0]] = 1; }); return r; }
  function laborable(f, fiestas) { return diaSemana_(f) !== 0 && diaSemana_(f) !== 6 && !fiestas[f]; }
  /** Lo que cada uno tiene para gastar en la simulación, en el orden en que se gasta: [[código, días]…]. null si el programa todavía no manda los PO. */
  function saldoSim(per, ss, tipos, s, fiestas) {
    const dias = json(per.dias, {}), otros = dias.otros || [], ap = dias.ap || [];
    const po = otros.filter(function (x) { return /^PO\d\d$/.test(x[0]); });
    if (!po.length) return null;
    const hay = {}, a1 = +s.d1.slice(0, 4), a2 = +s.d2.slice(0, 4), out = [];
    pedibles(per, ss.filter(function (x) { return x.personaId === per.id; }), tipos, '', { d1: s.d1, d2: s.d2, fiestas: fiestas })
      .forEach(function (x) { if (x[1] !== null) hay[x[0]] = x[1]; });
    const pon = function (c, n) { if (n > 0) out.push([c, n]); delete hay[c]; };
    for (let a = s.d1.slice(5, 7) === '01' ? a1 - 1 : a1; a <= a2; a++) {
      const y = String(a).slice(2), nuevo = a > +hoy_().slice(0, 4);      // el año que viene, si el programa aún no lo manda, entero
      pon('PO' + y, nuevo && !po.some(function (x) { return x[0] === 'PO' + y; }) ? +po[po.length - 1][2] : hay['PO' + y]);
      pon('AP' + y, nuevo && ap.length && !ap.some(function (x) { return +x[0] === a; }) ? +ap[ap.length - 1][2] : hay['AP' + y]);
    }
    Object.keys(hay).forEach(function (c) { if (!anioAP(c)) out.push([c, hay[c]]); });
    return out;
  }
  /** Descuenta cada día laborable de algo que la persona tenga: se respeta lo elegido y lo demás se reparte por orden. Los que no caben, «» (sin ligar). */
  function ligar(mapa, saldo, fiestas) {
    const queda = {}, out = {}, fs = Object.keys(mapa).sort();
    (saldo || []).forEach(function (x) { queda[x[0]] = x[1]; });
    fs.forEach(function (f) { out[f] = ''; });
    [1, 0].forEach(function (elegido) {
      fs.forEach(function (f) {
        if (out[f] || !laborable(f, fiestas)) return;
        const c = (elegido ? [mapa[f]] : Object.keys(queda)).filter(function (x) { return x && queda[x] > 0 && (!anioAP(x) || valeAP(anioAP(x), f)); })[0];
        if (c) { out[f] = c; queda[c]--; }
      });
    });
    return out;
  }
  function ordenado(m, vale) { const r = {}; Object.keys(m).sort().forEach(function (f) { if (!vale || vale(f)) r[f] = m[f]; }); return r; }
  function simulacros(yo, mia, ps, ss, tipos) {
    const fiestas = festivos();
    const jefe = puede_(yo, 'serv_editar'), desde = sumarDias_(hoy_(), -7), act = ps.filter(function (p) { return p.activo === '1'; });
    const deps = {};
    act.forEach(function (p) { String(p.deps || '').split('|').forEach(function (d) { if (d) (deps[d] = deps[d] || []).push(p.id); }); });
    return leer_('Simulacros').filter(function (s) { return s.d2 >= desde; }).map(function (s) {
      const suyo = {}, av = {}, r = { id: s.id, nombre: s.nombre, d1: s.d1, d2: s.d2, min: +s.minimo, cabos1: s.cabos1 === '1', abierta: s.abierta === '1', cerrada: s.cerrada === '1', mios: null };
      leer_('SimDias').forEach(function (x) { if (x.simId !== s.id) return; if (x.fechas) suyo[x.personaId] = json(x.fechas, {}); if (x.aviso) av[x.personaId] = [x.aviso, x.texto, x.quien]; });
      if (mia) { r.saldo = saldoSim(mia, ss, tipos, s, fiestas); r.mios = suyo[mia.id] || null; r.aviso = av[mia.id] || null; }
      if (jefe) { r.avisos = av; r.liga = suyo; r.saldos = {}; act.forEach(function (p) { r.saldos[p.id] = saldoSim(p, ss, tipos, s, fiestas); }); }
      if (!jefe && !r.abierta) return r;          // a ciegas: cada uno ve solo lo suyo
      r.clase = {}; r.dias = {};
      act.forEach(function (p) { r.clase[p.id] = claseSim(p); if (suyo[p.id]) r.dias[p.id] = Object.keys(suyo[p.id]); });      // de qué se descuenta cada día, solo lo ven él y la oficina
      r.deps = Object.keys(deps).sort().map(function (d) { return [d, deps[d]]; });
      return r;
    }).sort(function (a, b) { return a.d1 < b.d1 ? -1 : 1; });
  }
  function simulacro(id) {
    const s = leer_('Simulacros').filter(function (x) { return x.id === String(id); })[0];
    if (!s) throw new Error('Esa simulación ya no existe');
    return s;
  }
  function simGuardar(p, yo) {
    exige_(yo, 'serv_editar');
    const d1 = String(p.d1 || ''), d2 = String(p.d2 || ''), nombre = texto_(p.nombre, 60), m = parseInt(p.minimo, 10);
    if (!nombre) throw new Error('Ponle un nombre');
    if (!fechaBuena(d1) && !(p.id && simulacro(p.id).d1 === d1)) throw new Error('La fecha de inicio no vale');
    if (!fechaBuena(d2) || d2 < d1) throw new Error('La fecha final no vale');
    if (d2 > sumarDias_(d1, 123)) throw new Error('Como mucho, cuatro meses');
    if (!(m >= 1 && m <= 100)) throw new Error('El porcentaje va de 1 a 100');
    const c = { nombre: nombre, d1: d1, d2: d2, minimo: m, cabos1: p.cabos1 ? '1' : '' };
    if (p.id) {
      const s = simulacro(p.id);
      cambiar_('Simulacros', s, c);
      leer_('SimDias').forEach(function (x) {          // lo que queda fuera de las fechas nuevas se quita
        if (x.simId !== s.id || !x.fechas) return;
        const q = JSON.stringify(ordenado(json(x.fechas, {}), function (y) { return y >= d1 && y <= d2; }));
        if (q !== x.fechas) cambiar_('SimDias', x, { fechas: q });
      });
      return s.id;
    }
    return agregar_('Simulacros', Object.assign({ id: id_(), creado: ahora_(), quien: yo.nombre }, c)).id;
  }
  function simFase(p, yo) {
    exige_(yo, 'serv_editar');
    const s = simulacro(p.id), c = {};
    if (p.abierta !== undefined) c.abierta = p.abierta ? '1' : '';
    if (p.cerrada !== undefined) c.cerrada = p.cerrada ? '1' : '';
    cambiar_('Simulacros', s, c);
    registrar_(yo, 'simulador de vacaciones', s.nombre + ' ' + JSON.stringify(c));
  }
  function simBorrar(p, yo) {
    exige_(yo, 'serv_editar');
    const s = simulacro(p.id);
    borrarFilas_('SimDias', function (x) { return x.simId === s.id; });
    borrarFilas_('Simulacros', function (x) { return x.id === s.id; });
    registrar_(yo, 'borra simulación', s.nombre);
  }
  /** Cada uno manda los suyos; la oficina puede poner los de cualquiera. */
  function simDias(p, yo) {
    const s = simulacro(p.id), otro = p.personaId && String(p.personaId) !== yo.personaId;
    if (otro) exige_(yo, 'serv_editar');
    const per = otro ? persona(p.personaId) : miFicha(yo);
    if (s.cerrada === '1' && !puede_(yo, 'serv_editar')) throw new Error('La oficina ya ha cerrado esta simulación');
    const v = {};
    const pide = p.fechas && typeof p.fechas === 'object' && !Array.isArray(p.fechas) ? p.fechas : {};
    Object.keys(pide).forEach(function (f) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || sumarDias_(f, 0) !== f || f < s.d1 || f > s.d2) throw new Error('Alguno de esos días no entra en la simulación');
      v[f] = String(pide[f] || '');
    });
    const fiestas = festivos(), saldo = saldoSim(per, leer_('Servicios'), json(ajuste_('gs_tipos', ''), []), s, fiestas);
    const fila = filaSim(s.id, per.id), nuevas = JSON.stringify(ligar(v, saldo, fiestas)), c = { fechas: nuevas, t: ahora_() };
    if (fila.fechas !== nuevas) {
      if (otro) { c.aviso = 'puesto'; c.texto = ''; c.quien = yo.nombre; }
      else if (fila.aviso) c.aviso = fila.aviso === 'puesto' ? '' : 'cambiado';
    }
    cambiar_('SimDias', fila, c);
  }
  function filaSim(sim, per) {
    return leer_('SimDias').filter(function (x) { return x.simId === sim && x.personaId === per; })[0] || agregar_('SimDias', { simId: sim, personaId: per });
  }
  /** La oficina marca a alguien para que cambie sus vacaciones (o le quita la marca). */
  function simAviso(p, yo) {
    exige_(yo, 'serv_editar');
    const s = simulacro(p.id), per = persona(p.personaId);
    cambiar_('SimDias', filaSim(s.id, per.id), p.quitar ? { aviso: '', texto: '', quien: '' } : { aviso: 'pide', texto: texto_(p.texto, 200), quien: yo.nombre });
    if (!p.quitar) registrar_(yo, 'pide cambiar vacaciones', per.nombre + ' ' + s.nombre);
  }
  function simVisto(p, yo) {
    const f = filaSim(simulacro(p.id).id, miFicha(yo).id);
    if (f.aviso === 'puesto') cambiar_('SimDias', f, { aviso: '', quien: '' });
  }
  function aTramos(fechas, d1) {
    const t = [];
    let ant = '';
    fechas.forEach(function (f) {
      if (ant && sumarDias_(ant, 1) === f) t[t.length - 1]++;
      else t.push(Math.round((new Date(f + 'T12:00:00Z') - new Date(d1 + 'T12:00:00Z')) / 864e5), 1);
      ant = f;
    });
    return t;
  }
  function deTramos(t, d1) {
    const r = [];
    for (let i = 0; i < t.length; i += 2) for (let k = 0; k < Math.min(+t[i + 1], 130); k++) r.push(sumarDias_(d1, +t[i] + k));
    return r;
  }
  /** {día: código} ↔ [[código, tramos]…], siempre en el mismo orden para poder comparar */
  function aLiga(m, d1) {
    return Object.keys(m).map(function (f) { return m[f]; }).filter(function (c, i, l) { return l.indexOf(c) === i; }).sort()
      .map(function (c) { return [c, aTramos(Object.keys(m).filter(function (f) { return m[f] === c; }).sort(), d1)]; });
  }
  function deLiga(l, d1, vale) { const m = {}; l.forEach(function (x) { deTramos(x[1], d1).forEach(function (f) { m[f] = texto_(x[0], 40); }); }); return JSON.stringify(ordenado(m, vale)); }
  /** Lo que la oficina ha hecho en el programa. Si la persona ha cambiado sus días después, se quedan los suyos y se avisa. */
  function simDesdePrograma(l, yo, r) {
    r.sim = 0; r.simNo = [];
    (l || []).forEach(function (x) {
      let s = leer_('Simulacros').filter(function (y) { return y.id === String(x[0]); })[0];
      if (!s && !x[1]) return;                       // se borró en la web
      if (!s) { s = agregar_('Simulacros', { id: String(x[0]), nombre: texto_(x[2], 60), d1: x[3], d2: x[4], minimo: +x[5] || 50, cabos1: x[6] ? '1' : '', creado: ahora_(), quien: yo.nombre }); r.sim++; }
      if (x[7] && s.cerrada !== '1') { cambiar_('Simulacros', s, { cerrada: '1' }); r.sim++; }
      (x[8] || []).forEach(function (y) {
        const per = leer_('Personas').filter(function (q) { return q.id === String(y[0]); })[0];
        if (!per) return;
        const f = filaSim(s.id, per.id), c = {}, dentro = function (z) { return z >= s.d1 && z <= s.d2; };
        const base = y[1] ? deLiga(y[1], x[3], dentro) : '', nuevo = y[2] ? deLiga(y[2], x[3], dentro) : '';
        if (nuevo !== base && f.fechas !== nuevo) {
          if (f.fechas !== base) r.simNo.push(per.alias || per.nombre);
          else { c.fechas = nuevo; c.t = ahora_(); c.aviso = 'puesto'; c.texto = ''; c.quien = yo.nombre; }
        }
        if (y[3] !== null && y[3] !== undefined && !(f.texto === y[3] && f.aviso)) { c.aviso = 'pide'; c.texto = texto_(y[3], 200); c.quien = yo.nombre; }
        if (Object.keys(c).length) { cambiar_('SimDias', f, c); r.sim++; }
      });
    });
  }
  /** [id, nombre, d1, d2, mínimo, cabos 1º, [[persona, [[código, [día desde d1, cuántos seguidos, …]]…] o null, aviso, texto]]] */
  function simParaPrograma() {
    return leer_('Simulacros').filter(function (s) { return s.d2 >= hoy_(); }).map(function (s) {
      return [s.id, s.nombre, s.d1, s.d2, +s.minimo, s.cabos1 ? 1 : 0, leer_('SimDias').filter(function (x) { return x.simId === s.id; }).map(function (x) {
        return [+x.personaId, x.fechas ? aLiga(json(x.fechas, {}), s.d1) : null, x.aviso, x.texto];
      })];
    });
  }

  function completa(p) {
    return { id: p.id, rango: p.rango, nombre: p.nombre, alias: p.alias, deps: p.deps, dias: json(p.dias, {}), caduca: json(p.caduca, []),
             cambiado: p.cambiado ? 1 : 0, conflicto: p.conflicto };
  }

  /* ---- cambios hechos en la web ---- */
  function ponerServicio(p, yo) {
    const per = persona(p.personaId);
    const fecha = String(p.fecha || ''), slot = Math.max(0, Math.min(5, parseInt(p.slot, 10) || 0));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error('Fecha no válida');
    if (fecha < sumarDias_(hoy_(), -7)) throw new Error('Esa fecha ya ha pasado');
    const codigo = texto_(p.codigo, 40);
    let s = leer_('Servicios').filter(function (x) { return x.personaId === per.id && x.fecha === fecha && +x.slot === slot; })[0];
    const antes = s ? s.codigo : '';
    if (codigo === antes) return true;
    if (!s) s = agregar_('Servicios', { personaId: per.id, fecha: fecha, slot: slot });
    cambiar_('Servicios', s, { codigo: codigo, quien: yo.nombre, cambiado: codigo === s.base && !s.conflicto ? '' : ahora_() });
    registrar_(yo, 'cambia servicio', per.nombre + ' ' + fecha + ': ' + (antes || '—') + ' > ' + (codigo || '—'));
    return true;
  }

  const CAMPOS = ['rango', 'nombre', 'alias', 'deps'];
  function guardarFicha(p, yo) {
    const per = persona(p.id);
    const c = { rango: texto_(p.rango, 20), nombre: texto_(p.nombre, 80), alias: texto_(p.alias, 40) };
    if (!c.nombre) throw new Error('Falta el nombre');
    const deps = json(ajuste_('gs_deps', ''), []);
    c.deps = deps.filter(function (d) { return (p.deps || []).indexOf(d) >= 0; }).join('|');
    if (!CAMPOS.some(function (k) { return c[k] !== per[k]; })) return true;
    const base = json(per.base, {});
    const igual = CAMPOS.every(function (k) { return c[k] === (base[k] || ''); });
    c.quien = yo.nombre;
    c.cambiado = igual && !per.conflicto ? '' : ahora_();
    cambiar_('Personas', per, c);
    registrar_(yo, 'cambia ficha', c.nombre);
    return true;
  }

  /* ---- cada uno, sus datos personales (los días libres no) ---- */
  const FECHAS = ['nacimiento', 'ingreso', 'ingreso_ejercito'];
  const PROPIOS = FECHAS.concat(['telefono', 'telefono2', 'direccion', 'origen', 'estudios', 'seguro', 'sangre']);
  function propios(id) { return leer_('Propios').filter(function (x) { return x.personaId === id; }); }
  function misDatos(p, yo) {
    if (!yo.personaId) throw new Error('Tu usuario todavía no está unido a tu ficha');
    const per = persona(yo.personaId), d = p.datos || {}, pon = {};
    Object.keys(d).forEach(function (k) {
      const carne = /^carne:[A-Z0-9+ ]{1,12}$/.test(k), v = texto_(d[k], 100);
      if (!carne && PROPIOS.indexOf(k) < 0) throw new Error('Ese dato no se puede cambiar aquí');
      if (!v) return;
      if (carne || FECHAS.indexOf(k) >= 0) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || sumarDias_(v, 0) !== v || v < '1930' || (!carne && v > hoy_())) throw new Error('Hay una fecha que no es correcta');
      }
      pon[k] = v;
    });
    if (p.ficha) guardarFicha({ id: per.id, rango: p.ficha.rango, nombre: p.ficha.nombre, alias: p.ficha.alias, deps: p.ficha.deps }, yo);
    Object.keys(pon).forEach(function (k) {
      const ya = propios(per.id).filter(function (x) { return x.campo === k; })[0];
      if (ya && ya.valor && abrir_(ya.valor) === pon[k]) return;
      if (ya) cambiar_('Propios', ya, { valor: cerrar_(pon[k]), t: ahora_() });
      else agregar_('Propios', { personaId: per.id, campo: k, valor: cerrar_(pon[k]), t: ahora_() });
    });
    if (Object.keys(pon).length) registrar_(yo, 'cambia sus datos', Object.keys(pon).join(', '));      // qué ha cambiado, nunca el valor
    return true;
  }

  /** Cuando el programa y la web han cambiado lo mismo: vale = 'web' o 'programa'. */
  function resolver(p, yo) {
    const s = p.tipo === 'ficha' ? persona(p.personaId)
      : leer_('Servicios').filter(function (x) { return x.personaId === String(p.personaId) && x.fecha === p.fecha && +x.slot === +p.slot; })[0];
    if (!s || !s.conflicto) throw new Error('Eso ya está resuelto');
    if (p.tipo === 'ficha') exige_(yo, 'fichas_editar');
    const dice = s.conflicto.slice(1);
    if (p.tipo === 'ficha') {
      const c = { base: dice, conflicto: '' };
      if (p.vale === 'programa') { const b = json(dice, {}); CAMPOS.forEach(function (k) { c[k] = b[k] || ''; }); c.cambiado = ''; }
      cambiar_('Personas', s, c);
    } else {
      cambiar_('Servicios', s, p.vale === 'programa' ? { codigo: dice, base: dice, cambiado: '', conflicto: '' } : { base: dice, conflicto: '' });
    }
    registrar_(yo, 'resuelve diferencia', 'vale lo de ' + (p.vale === 'programa' ? 'el programa' : 'la web'));
    return true;
  }

  /** Lo cambiado en la web que el programa todavía no tiene. */
  function cambios(yo) {
    const suyos = {};
    let ult = '';
    if (puede_(yo, 'fichas_editar')) leer_('Propios').forEach(function (x) {
      if (!x.valor) return;
      (suyos[x.personaId] = suyos[x.personaId] || {})['dp:' + x.campo] = ['', abrir_(x.valor)];
      if (x.t > ult) ult = x.t;
    });
    const fichas = {};
    if (puede_(yo, 'fichas_editar')) leer_('Personas').forEach(function (p) {
      const c = suyos[p.id] || {};
      if (p.cambiado && !p.conflicto) {
        const b = json(p.base, {});
        CAMPOS.forEach(function (k) { if (p[k] !== (b[k] || '')) c[k] = [b[k] || '', p[k]]; });
      }
      if (Object.keys(c).length) fichas[p.id] = c;
    });
    return {
      f: 'PM', v: 1, o: 'WEB', m: 'SERV', t: ahora_(), u: yo.nombre,
      C: puede_(yo, 'serv_editar') ? leer_('Servicios').filter(function (s) { return s.cambiado && !s.conflicto; })
        .map(function (s) { return [+s.personaId, s.fecha, +s.slot, s.codigo, s.base]; }) : [],
      V: puede_(yo, 'serv_editar') ? simParaPrograma() : [],      // simulaciones de vacaciones
      P: Object.keys(fichas).map(function (id) { return [+id, fichas[id]]; }),
      W: ult          // hasta aquí llegan los datos personales; el programa lo devuelve y entonces se borran de la web
    };
  }

  /* ---- lo que llega de Gestión de servicios ---- */
  /** Compara la fila con lo que dice el programa. Lo cambiado aquí no se pisa: o ya coincide, o sigue pendiente, o es un conflicto. */
  function casar(fila, dice, actual, base, poner) {
    if (!fila.cambiado) { poner({ v: dice, base: dice }); return actual === dice ? '' : 'nuevo'; }
    if (actual === dice) { poner({ v: dice, base: dice, cambiado: '', conflicto: '' }); return 'confirmado'; }
    if (dice === base) { poner({ conflicto: '' }); return 'pendiente'; }
    poner({ conflicto: VACIO + dice });
    return 'conflicto';
  }

  function desdePrograma(p, yo) {
    const d = p.d || {};
    if (d.f !== 'PM' || d.o !== 'GS' || d.m !== 'SERV') throw new Error('Esos datos no son de Gestión de servicios');
    if (+d.v !== 1) throw new Error('El programa es más nuevo que la web; hay que actualizar la web');
    const ult = parseInt(ajuste_('gs_n', '0'), 10) || 0, n = parseInt(d.n, 10) || 0;
    if (n < ult && !p.forzar) return { estado: 'antiguo', t: ajuste_('gs_t', '') };
    const r = { estado: n === ult && ult ? 'mismo' : 'nuevo', cambios: 0, confirmados: 0, pendientes: 0, conflictos: 0 };
    const cuenta = function (x) {
      if (x === 'nuevo') r.cambios++;
      else if (x === 'confirmado') r.confirmados++;
      else if (x === 'pendiente') r.pendientes++;
      else if (x === 'conflicto') r.conflictos++;
    };
    const deps = d.D || [];
    const dias = {}, cad = {}, vistos = {};
    (d.L || []).forEach(function (x) { const o = dias[x[0]] = dias[x[0]] || {}; (o.ap = o.ap || []).push(x.slice(1)); });
    (d.O || []).forEach(function (x) { const o = dias[x[0]] = dias[x[0]] || {}; (o.otros = o.otros || []).push(x.slice(1)); });
    (d.X || []).forEach(function (x) { (cad[x[0]] = cad[x[0]] || []).push(x.slice(1)); });
    const porId = {};
    leer_('Personas').forEach(function (x) { porId[x.id] = x; });
    (d.P || []).forEach(function (x, i) {
      const id = String(x[0]);
      vistos[id] = 1;
      const dice = { rango: x[1] || '', nombre: x[2] || '', alias: x[3] || '', deps: (x[4] || []).map(function (k) { return deps[k]; }).join('|') };
      const fijo = { orden: i, activo: '1', dias: JSON.stringify(dias[id] || {}), caduca: JSON.stringify(cad[id] || []) };
      let per = porId[id];
      if (!per) per = agregar_('Personas', { id: id });
      const foto = function (o) { return JSON.stringify([o.rango || '', o.nombre || '', o.alias || '', o.deps || '']); };
      cuenta(casar(per, foto(dice), foto(per), foto(json(per.base, {})), function (c) {
        if (c.v !== undefined) CAMPOS.forEach(function (k) { fijo[k] = dice[k]; });
        if (c.base !== undefined) fijo.base = JSON.stringify(dice);
        if (c.cambiado !== undefined) fijo.cambiado = c.cambiado;
        if (c.conflicto !== undefined) fijo.conflicto = c.conflicto ? VACIO + JSON.stringify(dice) : '';
      }));
      if (Object.keys(fijo).some(function (k) { return per[k] !== String(fijo[k]); })) cambiar_('Personas', per, fijo);
    });
    leer_('Personas').forEach(function (x) { if (x.activo === '1' && !vistos[x.id]) { cambiar_('Personas', x, { activo: '0' }); r.cambios++; } });

    // servicios: el programa manda tramos [persona, día desde d1, cuántos días seguidos, fila, código]
    const dice = {};
    (d.C || []).forEach(function (x) {
      for (let i = 0; i < x[2]; i++) dice[x[0] + ' ' + sumarDias_(d.d1, x[1] + i) + ' ' + x[3]] = d.K[x[4]];
    });
    const viejo = sumarDias_(hoy_(), -45);
    const quedan = [];
    leer_('Servicios').forEach(function (s) {
      const k = s.personaId + ' ' + s.fecha + ' ' + s.slot;
      if (s.fecha >= d.d1 && s.fecha <= d.d2) {
        cuenta(casar(s, dice[k] || '', s.codigo, s.base, function (c) {
          if (c.v !== undefined) s.codigo = c.v;
          if (c.base !== undefined) s.base = c.base;
          if (c.cambiado !== undefined) s.cambiado = c.cambiado;
          if (c.conflicto !== undefined) s.conflicto = c.conflicto;
        }));
        delete dice[k];
      }
      if (s.fecha >= viejo && (s.codigo || s.cambiado)) quedan.push(s);
    });
    Object.keys(dice).forEach(function (k) {
      const x = k.split(' ');
      quedan.push({ personaId: x[0], fecha: x[1], slot: x[2], codigo: dice[k], base: dice[k], cambiado: '', quien: '', conflicto: '' });
      r.cambios++;
    });
    CACHE_.Servicios = { filas: quedan, nuevas: [], sucias: [], base: 2, reescribir: true };

    if (d.W) leer_('Propios').forEach(function (x) { if (x.valor && x.t <= String(d.W)) { cambiar_('Propios', x, { valor: '' }); r.confirmados++; } });
    simDesdePrograma(d.V, yo, r);
    ponerAjuste_('gs_tipos', JSON.stringify(d.S || []));
    if (d.F) ponerAjuste_('gs_festivos', JSON.stringify(d.F));      // [[fecha, nombre]], desde la 4.6 del programa
    ponerAjuste_('gs_deps', JSON.stringify(deps));
    ponerAjuste_('gs_eventos', JSON.stringify(d.E || []));
    ponerAjuste_('gs_adj', JSON.stringify((d.A || []).map(function (x) { return [sumarDias_(d.d1, x[0]), x[1], String(x[2])]; })));   // adjuntos del parte: [fecha, columna, persona]
    ponerAjuste_('gs_n', String(n)); ponerAjuste_('gs_t', String(d.t || '')); ponerAjuste_('gs_d2', String(d.d2 || ''));
    enlazarPersonas_();
    registrar_(yo, 'recibe de Gestión de servicios', JSON.stringify(r));
    return r;
  }

  return { atender: atender, datos: datos, calendario: calendario };
})();

/* ======================= CANTINA ======================= */

const CANTINA = (function () {
  const MINUTOS_DESHACER = 15;

  const AJUSTES_DEFECTO = {
    nombre: 'Cantinilla',
    diaCobro: '5',          // 0 domingo … 5 viernes
    avisoDeuda: '25',       // € a partir de los que se avisa
    semanasAviso: '2',      // semanas seguidas sin pagar
    diasInvitacion: '30',   // caducidad de las invitaciones
    margen: '20'            // % sugerido sobre el coste al crear productos
  };

  const USUARIO = {
    datos: function (p, yo) { return datos_(yo); },
    fotos: function () {
      const f = {};
      leer_('Fotos').forEach(function (x) { if (x.datos) f[x.productoId] = x.datos; });
      return { sinDatos: true, fotos: f };
    },
    consumir: consumir_,
    anularConsumo: anularConsumo_,
    crearLista: crearLista_,
    unirseLista: unirseLista_,
    salirLista: salirLista_,
    cerrarLista: cerrarLista_,
    invitar: invitar_,
    canjear: canjear_,
    anularInvitacion: anularInvitacion_,
    crearPeticion: crearPeticion_,
    votar: votar_,
    ponerCumple: ponerCumple_
  };

  const ADMIN = {
    guardarProducto: guardarProducto_,
    guardarFoto: guardarFoto_,
    registrarCompra: registrarCompra_,
    ajustarStock: ajustarStock_,
    registrarPago: registrarPago_,
    anularPago: anularPago_,
    cargoManual: cargoManual_,
    cerrarSemana: cerrarSemana_,
    registrarGasto: registrarGasto_,
    guardarAjustes: guardarAjustes_,
    estadoPeticion: estadoPeticion_,
    exportar: exportar_
  };

  function atender_(a, p, yo) {
    if (Object.prototype.hasOwnProperty.call(USUARIO, a)) {
      const r = USUARIO[a](p, yo);
      return a === 'datos' || a === 'fotos' ? r : { resultado: r, estado: datos_(yo) };
    }
    if (!Object.prototype.hasOwnProperty.call(ADMIN, a)) throw new Error('Acción desconocida');
    if (rol_(yo) !== 'admin') throw new Error('Solo el administrador de la cantina puede hacer esto');
    const r = ADMIN[a](p, yo);
    return a === 'exportar' ? r : { resultado: r, estado: datos_(yo) };
  }

  /** En la cantina manda el administrador de la web o quien tenga ese permiso. */
  function rol_(yo) { return puede_(yo, 'cantina_admin') ? 'admin' : 'usuario'; }

  function ajustes_() {
    const a = {};
    Object.keys(AJUSTES_DEFECTO).forEach(function (k) { a[k] = AJUSTES_DEFECTO[k]; });
    leer_('Ajustes').forEach(function (f) { if (f.clave) a[f.clave] = f.valor; });
    return a;
  }

  function productoPorId_(id) {
    const p = leer_('Productos').filter(function (x) { return x.id === id; })[0];
    if (!p) throw new Error('Producto no encontrado');
    return p;
  }

  function listaPorId_(id) {
    const l = leer_('Listas').filter(function (x) { return x.id === id; })[0];
    if (!l) throw new Error('Lista no encontrada');
    return l;
  }

  function nombres_() {
    const m = {};
    leer_('Usuarios').forEach(function (u) { m[u.id] = u.nombre; });
    return m;
  }

  function ponerCumple_(p, yo) {
    const c = texto_(p.cumple, 5);
    if (c && !/^\d{2}-\d{2}$/.test(c)) throw new Error('Fecha de cumpleaños no válida');
    cambiar_('Usuarios', yo, { cumple: c });
    return true;
  }

  /* ======================= cálculos ======================= */

  /** Stock y coste medio por producto, a partir de compras y consumos. */
  function inventario_() {
    const inv = {};
    leer_('Productos').forEach(function (p) { inv[p.id] = { stock: 0, comprado: 0, coste: 0 }; });
    leer_('Compras').forEach(function (c) {
      const i = inv[c.productoId]; if (!i) return;
      const u = num_(c.unidades);
      i.stock += u;
      if (num_(c.coste) > 0 && u > 0) { i.comprado += u; i.coste += num_(c.coste); }
    });
    leer_('Consumos').forEach(function (c) {
      if (c.anulado === '1' || !inv[c.productoId]) return;
      inv[c.productoId].stock -= num_(c.cantidad);
    });
    Object.keys(inv).forEach(function (k) {
      const i = inv[k];
      i.costeMedio = i.comprado ? r2_(i.coste / i.comprado) : 0;
    });
    return inv;
  }

  /** Saldo de cada usuario: lo que debe (positivo) o tiene a favor (negativo). */
  function saldos_() {
    const s = {};
    leer_('Usuarios').forEach(function (u) { s[u.id] = 0; });
    leer_('Consumos').forEach(function (c) {
      if (c.anulado === '1' || !c.cargoA) return;
      s[c.cargoA] = (s[c.cargoA] || 0) + num_(c.total);
    });
    leer_('Cargos').forEach(function (c) { s[c.usuarioId] = (s[c.usuarioId] || 0) + num_(c.importe); });
    leer_('Pagos').forEach(function (p) {
      if (p.anulado === '1') return;
      s[p.usuarioId] = (s[p.usuarioId] || 0) - num_(p.importe);
    });
    Object.keys(s).forEach(function (k) { s[k] = r2_(s[k]); });
    return s;
  }

  function ultimoCierre_() {
    const c = leer_('Cierres');
    return c.length ? c[c.length - 1] : null;
  }

  /** Lo cargado a cada usuario desde el último cierre (la «semana»). */
  function semana_() {
    const uc = ultimoCierre_();
    const desde = uc ? uc.fecha : '';
    const s = {};
    leer_('Consumos').forEach(function (c) {
      if (c.anulado === '1' || !c.cargoA || c.fecha <= desde) return;
      s[c.cargoA] = (s[c.cargoA] || 0) + num_(c.total);
    });
    leer_('Cargos').forEach(function (c) {
      if (c.fecha <= desde) return;
      s[c.usuarioId] = (s[c.usuarioId] || 0) + num_(c.importe);
    });
    Object.keys(s).forEach(function (k) { s[k] = r2_(s[k]); });
    return { desde: desde, porUsuario: s };
  }

  /** Semanas seguidas (cierres) en que cada usuario quedó debiendo, hasta ahora. */
  function semanasDebiendo_(saldos) {
    const cierres = leer_('Cierres');
    const r = {};
    Object.keys(saldos).forEach(function (id) {
      if (saldos[id] <= 0) { r[id] = 0; return; }
      let n = 0;
      for (let i = cierres.length - 1; i >= 0; i--) {
        let d = {};
        try { d = JSON.parse(cierres[i].detalle || '{}'); } catch (e) { d = {}; }
        if (d[id] && num_(d[id].saldo) > 0) n++; else break;
      }
      r[id] = n;
    });
    return r;
  }

  function proximoCobro_() {
    const dia = parseInt(ajustes_().diaCobro, 10);
    let f = hoy_();
    for (let i = 0; i < 7; i++) {
      if (diaSemana_(f) === dia) return f;
      f = sumarDias_(f, 1);
    }
    return f;
  }

  function resumenLista_(l, nom) {
    const cons = leer_('Consumos').filter(function (c) { return c.listaId === l.id && c.anulado !== '1'; });
    const porPersona = {};
    let total = 0;
    cons.forEach(function (c) {
      total += num_(c.total);
      porPersona[c.usuarioId] = porPersona[c.usuarioId] || { unidades: 0, total: 0 };
      porPersona[c.usuarioId].unidades += num_(c.cantidad);
      porPersona[c.usuarioId].total = r2_(porPersona[c.usuarioId].total + num_(c.total));
    });
    return {
      id: l.id, nombre: l.nombre, motivo: l.motivo, fecha: l.fecha, estado: l.estado, cerrada: l.cerrada,
      creadorId: l.creadorId, creador: nom[l.creadorId] || '',
      pagadores: lista_(l.pagadores).map(function (id) { return { id: id, nombre: nom[id] || '?' }; }),
      miembros: lista_(l.miembros).map(function (id) {
        return { id: id, nombre: nom[id] || '?', unidades: (porPersona[id] || {}).unidades || 0, total: (porPersona[id] || {}).total || 0 };
      }),
      topePersona: num_(l.topePersona), topeTotal: num_(l.topeTotal),
      total: l.estado === 'cerrada' ? num_(l.total) : r2_(total),
      consumos: cons.map(function (c) { return { fecha: c.fecha, quien: nom[c.usuarioId] || '?', producto: c.producto, cantidad: num_(c.cantidad), total: num_(c.total) }; })
    };
  }

  /* ======================= rangos, logros y resumen ======================= */

  const RANGOS = [
    [0, 'Recluta', 'REC'], [3, 'Soldado', 'SDO'], [8, 'Cabo', 'CBO'], [15, 'Cabo primero', 'CB1'],
    [25, 'Sargento', 'SGT'], [35, 'Sargento primero', 'SG1'], [50, 'Brigada', 'BG'], [65, 'Teniente', 'TTE'],
    [80, 'Capitán', 'CAP'], [100, 'Comandante', 'CTE'], [125, 'Coronel', 'COR'], [160, 'General', 'GEN']
  ];

  function rango_(n) {
    let i = 0;
    while (i + 1 < RANGOS.length && n >= RANGOS[i + 1][0]) i++;
    const sig = RANGOS[i + 1];
    return { nivel: i, nombre: RANGOS[i][1], corto: RANGOS[i][2], n: n,
             siguiente: sig ? sig[1] : '', faltan: sig ? sig[0] - n : 0 };
  }

  /** Unidades pedidas en el mes actual por cada usuario. */
  function rangos_() {
    const mes = hoy_().slice(0, 7);
    const n = {};
    leer_('Usuarios').forEach(function (u) { n[u.id] = 0; });
    leer_('Consumos').forEach(function (c) {
      if (c.anulado === '1' || c.fecha.slice(0, 7) !== mes) return;
      n[c.usuarioId] = (n[c.usuarioId] || 0) + num_(c.cantidad);
    });
    const r = {};
    Object.keys(n).forEach(function (id) { r[id] = rango_(n[id]); });
    return r;
  }

  function mesAnterior_(m) {
    const y = +m.slice(0, 4), mm = +m.slice(5, 7);
    return mm === 1 ? (y - 1) + '-12' : y + '-' + ('0' + (mm - 1)).slice(-2);
  }

  function resumenMes_(yo) {
    const mes = hoy_().slice(0, 7), ant = mesAnterior_(mes);
    const r = { mes: mes, gasto: 0, gastoAnt: 0, unidades: 0, unidadesAnt: 0, favorito: '', dia: '', dias: 0 };
    const fav = {}, porDia = [0, 0, 0, 0, 0, 0, 0], dias = {};
    leer_('Consumos').forEach(function (c) {
      if (c.anulado === '1') return;
      const m = c.fecha.slice(0, 7);
      if (c.cargoA === yo.id) { if (m === mes) r.gasto += num_(c.total); else if (m === ant) r.gastoAnt += num_(c.total); }
      if (c.usuarioId === yo.id && num_(c.cantidad) > 0) {
        if (m === mes) {
          r.unidades += num_(c.cantidad);
          fav[c.producto] = (fav[c.producto] || 0) + num_(c.cantidad);
          porDia[diaSemana_(c.fecha)] += num_(c.cantidad);
          dias[c.fecha.slice(0, 10)] = 1;
        } else if (m === ant) r.unidadesAnt += num_(c.cantidad);
      }
    });
    r.gasto = r2_(r.gasto); r.gastoAnt = r2_(r.gastoAnt);
    r.favorito = Object.keys(fav).sort(function (a, b) { return fav[b] - fav[a]; })[0] || '';
    const NOM = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    let mx = 0;
    porDia.forEach(function (v, i) { if (v > mx) { mx = v; r.dia = NOM[i]; } });
    r.dias = Object.keys(dias).length;
    return r;
  }

  /** Logros de una persona: [{id, nombre, texto, icono, ok}] */
  function logros_(yo, saldos) {
    const cons = leer_('Consumos').filter(function (c) { return c.anulado !== '1' && c.usuarioId === yo.id && num_(c.cantidad) > 0; });
    const mes = hoy_().slice(0, 7);
    const productos = {}, porProd = {}, dias = {};
    let madrugador = false;
    cons.forEach(function (c) {
      productos[c.productoId] = 1;
      porProd[c.producto] = (porProd[c.producto] || 0) + num_(c.cantidad);
      dias[c.fecha.slice(0, 10)] = 1;
      if (c.fecha.slice(11, 16) < '07:30') madrugador = true;
    });
    // semana completa: lunes a viernes de una misma semana
    let semanaCompleta = false;
    Object.keys(dias).forEach(function (d) {
      if (diaSemana_(d) !== 1) return;
      let ok = true;
      for (let i = 1; i < 5; i++) if (!dias[sumarDias_(d, i)]) ok = false;
      if (ok) semanaCompleta = true;
    });
    // racha de días laborables seguidos (saltando fines de semana)
    let mejorRacha = 0;
    Object.keys(dias).sort().forEach(function (d) {
      let n = 1, x = d;
      for (;;) {
        let prev = sumarDias_(x, -1);
        while (diaSemana_(prev) === 0 || diaSemana_(prev) === 6) prev = sumarDias_(prev, -1);
        if (!dias[prev]) break;
        n++; x = prev;
      }
      if (n > mejorRacha) mejorRacha = n;
    });
    const invs = leer_('Invitaciones').filter(function (i) { return i.deId === yo.id && i.estado !== 'anulada'; });
    const invMes = leer_('Invitaciones').filter(function (i) { return i.fecha.slice(0, 7) === mes && i.estado !== 'anulada'; });
    const primeroMes = invMes.length && invMes[0].deId === yo.id;
    const listas = leer_('Listas').filter(function (l) { return lista_(l.miembros).indexOf(yo.id) >= 0; }).length;
    const listasPaga = leer_('Listas').filter(function (l) { return l.creadorId === yo.id; }).length;
    const bote = leer_('Pagos').some(function (p) { return p.usuarioId === yo.id && p.metodo === 'bote' && p.anulado !== '1'; });
    const cierres = leer_('Cierres').slice(-3);
    let puntual = cierres.length >= 3;
    cierres.forEach(function (c) {
      let d = {}; try { d = JSON.parse(c.detalle || '{}'); } catch (e) { d = {}; }
      if (d[yo.id] && num_(d[yo.id].saldo) > 0.001) puntual = false;
    });
    const maxProd = Object.keys(porProd).reduce(function (m, k) { return Math.max(m, porProd[k]); }, 0);
    const peticiones = leer_('Peticiones').filter(function (p) { return p.usuarioId === yo.id && p.estado === 'aceptada'; }).length;
    const L = [
      ['primera', '🎖️', 'Bautismo de fuego', 'Tu primer pedido', cons.length >= 1],
      ['explorador', '🧭', 'Explorador', 'Prueba 5 productos distintos', Object.keys(productos).length >= 5],
      ['fiel', '🫡', 'Leal a la causa', 'Pide 10 veces lo mismo', maxProd >= 10],
      ['madrugador', '🌅', 'Diana', 'Pide algo antes de las 7:30', madrugador],
      ['racha', '🔥', 'Racha de 5', '5 días laborables seguidos', mejorRacha >= 5],
      ['semana', '📅', 'Semana completa', 'De lunes a viernes en la misma semana', semanaCompleta],
      ['generoso', '🎁', 'Generoso', 'Invita 3 veces', invs.length >= 3],
      ['primero', '🥇', 'El primero en invitar', 'Primera invitación del mes', !!primeroMes],
      ['fiestero', '🎉', 'Fiestero', 'Súmate a 3 listas', listas >= 3],
      ['organizador', '📣', 'Organizador', 'Crea una lista', listasPaga >= 1],
      ['bote', '💰', 'Previsor', 'Deja dinero de bote', bote],
      ['puntual', '✅', 'Pagador puntual', 'Al día en los 3 últimos cierres', puntual],
      ['ideas', '💡', 'Buena idea', 'Una petición tuya aceptada', peticiones >= 1],
      ['centenario', '💯', 'Veterano', '100 pedidos en total', cons.length >= 100]
    ];
    return L.map(function (x) { return { id: x[0], icono: x[1], nombre: x[2], texto: x[3], ok: !!x[4] }; });
  }

  /* ======================= datos para la página ======================= */

  function datos_(yo) {
    const aj = ajustes_();
    const nom = nombres_();
    const inv = inventario_();
    const saldos = saldos_();
    const sem = semana_();
    const hoy = hoy_();
    const mmdd = hoy.slice(5);
    const usuarios = leer_('Usuarios').filter(function (u) { return u.activo === '1'; });
    caducarInvitaciones_();

    const productos = leer_('Productos').map(function (p) {
      return { id: p.id, nombre: p.nombre, categoria: p.categoria, icono: p.icono, precio: num_(p.precio),
               minimo: num_(p.minimo), activo: p.activo === '1', orden: num_(p.orden), fotoV: p.fotoV, stock: inv[p.id] ? inv[p.id].stock : 0,
               costeMedio: inv[p.id] ? inv[p.id].costeMedio : 0 };
    }).sort(function (a, b) { return a.orden - b.orden || a.nombre.localeCompare(b.nombre); });
    const prodPorId = {};
    productos.forEach(function (p) { prodPorId[p.id] = p; });

    // mi historial
    const mov = [];
    leer_('Consumos').forEach(function (c) {
      if (c.anulado === '1') return;
      if (c.cargoA === yo.id || (c.usuarioId === yo.id)) {
        let tipo = 'consumo', texto = c.producto + (num_(c.cantidad) > 1 ? ' ×' + num_(c.cantidad) : '');
        let importe = c.cargoA === yo.id ? num_(c.total) : 0;
        if (c.listaId) { tipo = 'lista'; }
        if (c.invitacionId && c.cargoA === yo.id && c.usuarioId !== yo.id) { tipo = 'invito'; texto += ' · invitas a ' + (nom[c.usuarioId] || '?'); }
        else if (c.invitacionId && c.usuarioId === yo.id && c.cargoA !== yo.id) { tipo = 'invitado'; texto += ' · invita ' + (nom[c.cargoA] || '?'); }
        if (c.listaId) {
          const l = leer_('Listas').filter(function (x) { return x.id === c.listaId; })[0];
          texto += ' · lista ' + (l ? l.nombre : '');
        }
        mov.push({ id: c.id, fecha: c.fecha, tipo: tipo, texto: texto, importe: importe, productoId: c.productoId,
                   puedeDeshacer: c.usuarioId === yo.id && minutosDesde_(c.fecha) <= MINUTOS_DESHACER });
      }
    });
    leer_('Cargos').forEach(function (c) {
      if (c.usuarioId === yo.id) mov.push({ id: c.id, fecha: c.fecha, tipo: 'cargo', texto: c.concepto, importe: num_(c.importe) });
    });
    leer_('Pagos').forEach(function (p) {
      if (p.usuarioId === yo.id && p.anulado !== '1') {
        mov.push({ id: p.id, fecha: p.fecha, tipo: 'pago', texto: (p.metodo === 'bote' ? 'Bote' : 'Pago ' + p.metodo) + (p.nota ? ' · ' + p.nota : ''), importe: -num_(p.importe) });
      }
    });
    mov.sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; });

    // mis estadísticas
    const hace30 = sumarDias_(hoy, -30);
    const fav = {};
    let gasto30 = 0, gastoTotal = 0;
    leer_('Consumos').forEach(function (c) {
      if (c.anulado === '1') return;
      if (c.usuarioId === yo.id && num_(c.cantidad) > 0) fav[c.producto] = (fav[c.producto] || 0) + num_(c.cantidad);
      if (c.cargoA === yo.id) { gastoTotal += num_(c.total); if (c.fecha >= hace30) gasto30 += num_(c.total); }
    });
    const favorito = Object.keys(fav).sort(function (a, b) { return fav[b] - fav[a]; })[0] || '';

    // listas
    const listas = leer_('Listas').filter(function (l) {
      return l.estado === 'abierta' || (l.cerrada && l.cerrada >= sumarDias_(hoy, -30));
    }).map(function (l) { return resumenLista_(l, nom); })
      .sort(function (a, b) { return (a.estado === b.estado ? 0 : a.estado === 'abierta' ? -1 : 1) || (a.fecha < b.fecha ? -1 : 1); });

    let enListas = 0;
    listas.forEach(function (l) {
      if (l.estado === 'abierta' && l.pagadores.some(function (p) { return p.id === yo.id; })) enListas += l.total / Math.max(1, l.pagadores.length);
    });

    // invitaciones
    const invs = leer_('Invitaciones');
    const recibidas = invs.filter(function (i) { return i.paraId === yo.id && i.estado === 'pendiente'; }).map(function (i) { return invPublica_(i, nom, prodPorId); });
    const enviadas = invs.filter(function (i) { return i.deId === yo.id && (i.estado === 'pendiente' || i.fecha >= hace30); })
      .map(function (i) { return invPublica_(i, nom, prodPorId); }).reverse();

    // peticiones
    const peticiones = leer_('Peticiones').filter(function (p) { return p.estado === 'pendiente' || p.fecha >= hace30; }).map(function (p) {
      const v = lista_(p.votos);
      return { id: p.id, fecha: p.fecha, autor: nom[p.usuarioId] || '?', texto: p.texto, votos: v.length, yoVoto: v.indexOf(yo.id) >= 0, estado: p.estado };
    }).sort(function (a, b) { return b.votos - a.votos; });

    // avisos
    const avisos = [];
    const debe = semanasDebiendo_(saldos);
    if (saldos[yo.id] >= num_(aj.avisoDeuda) && num_(aj.avisoDeuda) > 0) avisos.push('Llevas ' + saldos[yo.id].toFixed(2) + ' € pendientes.');
    if (debe[yo.id] >= num_(aj.semanasAviso) && num_(aj.semanasAviso) > 0) avisos.push('Llevas ' + debe[yo.id] + ' semanas sin pagar.');
    if (yo.debeCambiar === '1') avisos.push('Cambia tu contraseña provisional en «Yo».');

    // top productos (público)
    const top = {};
    leer_('Consumos').forEach(function (c) {
      if (c.anulado === '1' || c.fecha < hace30 || num_(c.cantidad) <= 0) return;
      top[c.producto] = (top[c.producto] || 0) + num_(c.cantidad);
    });

    // lo pedido hoy
    const listasNom = {};
    leer_('Listas').forEach(function (l) { listasNom[l.id] = l.nombre; });
    const pedidoHoy = leer_('Consumos').filter(function (c) {
      return c.anulado !== '1' && num_(c.cantidad) > 0 && c.fecha.slice(0, 10) === hoy;
    }).map(function (c) {
      return { uid: c.usuarioId, hora: c.fecha.slice(11, 16), quien: nom[c.usuarioId] || '?', productoId: c.productoId, producto: c.producto,
               cantidad: num_(c.cantidad), lista: c.listaId ? (listasNom[c.listaId] || '') : '',
               invita: c.invitacionId && c.cargoA !== c.usuarioId ? (nom[c.cargoA] || '') : '' };
    }).reverse();

    const rangos = rangos_();
    pedidoHoy.forEach(function (x) { x.rango = rangos[x.uid] ? rangos[x.uid].corto : ''; delete x.uid; });
    const stockBajo = productos.filter(function (p) { return p.activo && p.stock <= p.minimo; })
      .map(function (p) { return { nombre: p.nombre, stock: p.stock }; });

    const r = {
      version: '1.3',
      sello: SELLO_,
      pedidoHoy: pedidoHoy,
      rango: rangos[yo.id] || rango_(0),
      rangos: Object.keys(rangos).map(function (id) { return { id: id, corto: rangos[id].corto, nivel: rangos[id].nivel }; }),
      logros: logros_(yo, saldos),
      resumenMes: resumenMes_(yo),
      stockBajo: rol_(yo) === 'admin' ? stockBajo : [],
      yo: { id: yo.id, usuario: yo.usuario, nombre: yo.nombre, rol: rol_(yo), cumple: yo.cumple, debeCambiar: yo.debeCambiar === '1' },
      ajustes: aj,
      hoy: hoy,
      proximoCobro: proximoCobro_(),
      ultimoCierre: ultimoCierre_() ? ultimoCierre_().fecha : '',
      productos: productos.filter(function (p) { return p.activo || rol_(yo) === 'admin'; }).map(function (p) {
        if (rol_(yo) === 'admin') return p;
        return { id: p.id, nombre: p.nombre, categoria: p.categoria, icono: p.icono, precio: p.precio, stock: p.stock, activo: p.activo, orden: p.orden, fotoV: p.fotoV };
      }),
      usuarios: usuarios.map(function (u) { return { id: u.id, nombre: u.nombre, cumple: u.cumple }; }).sort(function (a, b) { return a.nombre.localeCompare(b.nombre); }),
      cuenta: {
        saldo: saldos[yo.id] || 0,
        semana: sem.porUsuario[yo.id] || 0,
        enListas: r2_(enListas),
        movimientos: mov.slice(0, 80),
        favorito: favorito,
        gasto30: r2_(gasto30),
        gastoTotal: r2_(gastoTotal)
      },
      listas: listas,
      invitaciones: { recibidas: recibidas, enviadas: enviadas },
      peticiones: peticiones,
      cumplesHoy: usuarios.filter(function (u) { return u.cumple === mmdd; }).map(function (u) { return u.nombre; }),
      avisos: avisos,
      top: Object.keys(top).map(function (k) { return { producto: k, unidades: top[k] }; }).sort(function (a, b) { return b.unidades - a.unidades; }).slice(0, 5)
    };
    if (rol_(yo) === 'admin') r.admin = datosAdmin_(saldos, sem, debe, inv, productos, nom);
    return r;
  }

  function minutosDesde_(fechaIso) {
    const a = ahora_();
    const t = function (s) { return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +s.slice(11, 13), +s.slice(14, 16), +s.slice(17, 19)); };
    return (t(a) - t(fechaIso)) / 60000;
  }

  function invPublica_(i, nom, prod) {
    const p = prod[i.productoId];
    return { id: i.id, fecha: i.fecha, de: nom[i.deId] || '?', deId: i.deId, para: nom[i.paraId] || '?', paraId: i.paraId,
             producto: p ? p.nombre : '', icono: p ? p.icono : '', productoId: i.productoId, importe: num_(i.importe),
             mensaje: i.mensaje, caduca: i.caduca, estado: i.estado, canjeada: i.canjeada };
  }

  function caducarInvitaciones_() {
    const hoy = hoy_();
    leer_('Invitaciones').forEach(function (i) {
      if (i.estado === 'pendiente' && i.caduca && i.caduca < hoy) cambiar_('Invitaciones', i, { estado: 'caducada' });
    });
  }

  function datosAdmin_(saldos, sem, debe, inv, productos, nom) {
    const hoy = hoy_();
    const usuarios = leer_('Usuarios');
    const consumos = leer_('Consumos').filter(function (c) { return c.anulado !== '1'; });
    const compras = leer_('Compras');
    const pagos = leer_('Pagos').filter(function (p) { return p.anulado !== '1'; });
    const gastos = leer_('Gastos');

    // caja
    let invertido = 0, vendido = 0, costeVendido = 0, cobrado = 0, gastado = 0, pendiente = 0, aFavor = 0, valorStock = 0, enListas = 0;
    compras.forEach(function (c) { invertido += num_(c.coste); });
    consumos.forEach(function (c) {
      vendido += num_(c.total);
      const i = inv[c.productoId];
      if (i) costeVendido += i.costeMedio * num_(c.cantidad);
      if (!c.cargoA && c.listaId) enListas += num_(c.total);
    });
    pagos.forEach(function (p) { cobrado += num_(p.importe); });
    gastos.forEach(function (g) { gastado += num_(g.importe); });
    Object.keys(saldos).forEach(function (k) { if (saldos[k] > 0) pendiente += saldos[k]; else aFavor -= saldos[k]; });
    productos.forEach(function (p) { if (p.stock > 0) valorStock += p.stock * p.costeMedio; });
    const beneficio = vendido - costeVendido;

    // estadísticas por producto
    const porProd = {};
    productos.forEach(function (p) { porProd[p.id] = { id: p.id, nombre: p.nombre, icono: p.icono, unidades: 0, ingresos: 0, beneficio: 0, u30: 0 }; });
    const hace30 = sumarDias_(hoy, -30), hace28 = sumarDias_(hoy, -28);
    const porDia = [0, 0, 0, 0, 0, 0, 0];
    const porSemana = {};
    const porPersona = {};
    usuarios.forEach(function (u) { porPersona[u.id] = { id: u.id, nombre: u.nombre, gasto: 0, gasto30: 0, unidades: 0, fav: {} }; });
    consumos.forEach(function (c) {
      const q = num_(c.cantidad), t = num_(c.total);
      const pp = porProd[c.productoId];
      if (pp) {
        pp.unidades += q; pp.ingresos += t;
        pp.beneficio += t - (inv[c.productoId] ? inv[c.productoId].costeMedio * q : 0);
        if (c.fecha >= hace28) pp.u30 += q;
      }
      if (q > 0) porDia[diaSemana_(c.fecha)] += q;
      const lunes = sumarDias_(c.fecha, -((diaSemana_(c.fecha) + 6) % 7));
      porSemana[lunes] = porSemana[lunes] || { semana: lunes, ingresos: 0, beneficio: 0 };
      porSemana[lunes].ingresos += t;
      porSemana[lunes].beneficio += t - (inv[c.productoId] ? inv[c.productoId].costeMedio * q : 0);
      const pe = porPersona[c.usuarioId];
      if (pe && q > 0) { pe.unidades += q; pe.fav[c.producto] = (pe.fav[c.producto] || 0) + q; }
      const pg = porPersona[c.cargoA];
      if (pg) { pg.gasto += t; if (c.fecha >= hace30) pg.gasto30 += t; }
    });

    // lista de la compra: media de 4 semanas + 20 %, menos el stock
    const listaCompra = productos.filter(function (p) { return p.activo; }).map(function (p) {
      const media = porProd[p.id].u30 / 4;
      const objetivo = Math.max(Math.ceil(media * 1.2), p.minimo);
      return { id: p.id, nombre: p.nombre, icono: p.icono, stock: p.stock, mediaSemana: r2_(media), comprar: Math.max(0, objetivo - p.stock) };
    }).filter(function (x) { return x.comprar > 0; }).sort(function (a, b) { return b.comprar - a.comprar; });

    const r2o = function (o) { Object.keys(o).forEach(function (k) { if (typeof o[k] === 'number') o[k] = r2_(o[k]); }); return o; };

    return {
      caja: r2o({ invertido: invertido, vendido: vendido, costeVendido: costeVendido, beneficio: beneficio, cobrado: cobrado,
                  gastos: gastado, pendiente: pendiente, aFavor: aFavor, enListas: enListas, valorStock: valorStock,
                  efectivo: cobrado - invertido - gastado, fondo: beneficio - gastado }),
      cuentas: usuarios.map(function (u) {
        return { id: u.id, nombre: u.nombre, usuario: u.usuario, rol: rol_(u), activo: u.activo === '1', cumple: u.cumple,
                 saldo: saldos[u.id] || 0, semana: sem.porUsuario[u.id] || 0, semanasDebe: debe[u.id] || 0 };
      }).sort(function (a, b) { return (b.activo - a.activo) || a.nombre.localeCompare(b.nombre); }),
      compras: compras.slice(-60).reverse().map(function (c) {
        const p = productos.filter(function (x) { return x.id === c.productoId; })[0];
        return { id: c.id, fecha: c.fecha, producto: p ? p.nombre : '?', unidades: num_(c.unidades), coste: num_(c.coste), nota: c.nota, por: c.por };
      }),
      pagos: pagos.slice(-60).reverse().map(function (p) { return { id: p.id, fecha: p.fecha, nombre: nom[p.usuarioId] || '?', importe: num_(p.importe), metodo: p.metodo, nota: p.nota }; }),
      gastos: gastos.slice(-40).reverse().map(function (g) { return { fecha: g.fecha, concepto: g.concepto, importe: num_(g.importe) }; }),
      cierres: leer_('Cierres').slice(-12).reverse().map(function (c) { return { id: c.id, fecha: c.fecha, por: c.por, total: num_(c.total), detalle: c.detalle }; }),
      stats: {
        productos: Object.keys(porProd).map(function (k) { return r2o(porProd[k]); }).sort(function (a, b) { return b.unidades - a.unidades; }),
        personas: Object.keys(porPersona).map(function (k) {
          const p = porPersona[k];
          const fav = Object.keys(p.fav).sort(function (a, b) { return p.fav[b] - p.fav[a]; })[0] || '';
          return { nombre: p.nombre, gasto: r2_(p.gasto), gasto30: r2_(p.gasto30), unidades: p.unidades, favorito: fav };
        }).filter(function (p) { return p.unidades || p.gasto; }).sort(function (a, b) { return b.gasto30 - a.gasto30 || b.gasto - a.gasto; }),
        porDia: porDia,
        porSemana: Object.keys(porSemana).sort().slice(-12).map(function (k) { return r2o(porSemana[k]); })
      },
      listaCompra: listaCompra,
      registro: leer_('Registro').slice(-80).reverse()
    };
  }

  /* ======================= acciones de usuario ======================= */

  function consumir_(p, yo) {
    const prod = productoPorId_(p.productoId);
    if (prod.activo !== '1') throw new Error('Producto no disponible');
    const cant = Math.max(1, Math.min(20, parseInt(p.cantidad, 10) || 1));
    const precio = num_(prod.precio);
    const c = { id: id_(), fecha: ahora_(), usuarioId: yo.id, productoId: prod.id, producto: prod.nombre, cantidad: cant,
                precio: precio, total: r2_(precio * cant), cargoA: yo.id, listaId: '', invitacionId: '', anulado: '0', por: yo.nombre };
    if (p.listaId) {
      const l = listaPorId_(p.listaId);
      if (l.estado !== 'abierta') throw new Error('La lista ya está cerrada');
      const res = resumenLista_(l, {});
      const mio = res.miembros.filter(function (m) { return m.id === yo.id; })[0];
      if (num_(l.topePersona) > 0 && ((mio ? mio.unidades : 0) + cant) > num_(l.topePersona)) {
        throw new Error('En esta lista el tope es ' + num_(l.topePersona) + ' por persona');
      }
      if (num_(l.topeTotal) > 0 && res.total + c.total > num_(l.topeTotal) + 0.001) {
        throw new Error('La lista llegaría a su tope de ' + num_(l.topeTotal).toFixed(2) + ' €');
      }
      c.cargoA = '';
      c.listaId = l.id;
      if (lista_(l.miembros).indexOf(yo.id) < 0) cambiar_('Listas', l, { miembros: lista_(l.miembros).concat([yo.id]).join(',') });
    }
    agregar_('Consumos', c);
    return { id: c.id, texto: prod.nombre + (cant > 1 ? ' ×' + cant : ''), total: c.total, lista: !!c.listaId };
  }

  function anularConsumo_(p, yo) {
    const c = leer_('Consumos').filter(function (x) { return x.id === p.id; })[0];
    if (!c || c.anulado === '1') throw new Error('Apunte no encontrado');
    if (rol_(yo) !== 'admin') {
      if (c.usuarioId !== yo.id) throw new Error('Solo puedes deshacer tus apuntes');
      if (minutosDesde_(c.fecha) > MINUTOS_DESHACER) throw new Error('Han pasado más de ' + MINUTOS_DESHACER + ' minutos; pídeselo al administrador');
    }
    if (c.listaId && listaPorId_(c.listaId).estado !== 'abierta') throw new Error('La lista ya está cerrada');
    cambiar_('Consumos', c, { anulado: '1' });
    if (c.invitacionId) {
      const i = leer_('Invitaciones').filter(function (x) { return x.id === c.invitacionId; })[0];
      if (i && i.consumoId === c.id) cambiar_('Invitaciones', i, { estado: 'pendiente', consumoId: '', canjeada: '' });
      leer_('Consumos').forEach(function (x) {
        if (x.invitacionId === c.invitacionId && x.id !== c.id && x.anulado !== '1' && x.fecha === c.fecha) cambiar_('Consumos', x, { anulado: '1' });
      });
    }
    registrar_(yo, 'deshace apunte', c.producto + ' · ' + c.total);
    return true;
  }

  function crearLista_(p, yo) {
    const nombre = texto_(p.nombre, 60);
    if (!nombre) throw new Error('Ponle nombre a la lista');
    let pagadores = (p.pagadores || []).filter(String);
    if (rol_(yo) !== 'admin' && !pagadores.length) pagadores = [yo.id];
    if (!pagadores.length) throw new Error('Elige quién paga la lista');
    pagadores.forEach(usuarioPorId_);
    const l = agregar_('Listas', {
      id: id_(), nombre: nombre, motivo: texto_(p.motivo, 30), fecha: texto_(p.fecha, 10) || hoy_(), creadorId: yo.id,
      pagadores: pagadores.join(','), miembros: '', topePersona: Math.max(0, parseInt(p.topePersona, 10) || 0),
      topeTotal: Math.max(0, num_(p.topeTotal)), estado: 'abierta', cerrada: '', total: ''
    });
    registrar_(yo, 'crea lista', nombre);
    return { id: l.id };
  }

  function unirseLista_(p, yo) {
    const l = listaPorId_(p.id);
    if (l.estado !== 'abierta') throw new Error('La lista ya está cerrada');
    const m = lista_(l.miembros);
    if (m.indexOf(yo.id) < 0) cambiar_('Listas', l, { miembros: m.concat([yo.id]).join(',') });
    return true;
  }

  function salirLista_(p, yo) {
    const l = listaPorId_(p.id);
    const tiene = leer_('Consumos').some(function (c) { return c.listaId === l.id && c.usuarioId === yo.id && c.anulado !== '1'; });
    if (tiene) throw new Error('Ya tienes cosas apuntadas en esta lista');
    cambiar_('Listas', l, { miembros: lista_(l.miembros).filter(function (x) { return x !== yo.id; }).join(',') });
    return true;
  }

  function puedeGestionarLista_(l, yo) {
    return rol_(yo) === 'admin' || l.creadorId === yo.id || lista_(l.pagadores).indexOf(yo.id) >= 0;
  }

  function cerrarLista_(p, yo) {
    const l = listaPorId_(p.id);
    if (!puedeGestionarLista_(l, yo)) throw new Error('Solo quien la creó, quien paga o el administrador pueden cerrarla');
    cerrarListaInterna_(l, yo);
    return true;
  }

  function cerrarListaInterna_(l, yo) {
    if (l.estado !== 'abierta') return;
    const res = resumenLista_(l, {});
    const pag = lista_(l.pagadores);
    const total = res.total;
    const fecha = ahora_();
    if (total > 0 && pag.length) {
      // reparto en céntimos para que la suma cuadre
      const cent = Math.round(total * 100);
      const base = Math.floor(cent / pag.length);
      let resto = cent - base * pag.length;
      pag.forEach(function (id) {
        const parte = base + (resto-- > 0 ? 1 : 0);
        agregar_('Cargos', { id: id_(), fecha: fecha, usuarioId: id, importe: (parte / 100).toFixed(2),
                             concepto: 'Lista «' + l.nombre + '»' + (pag.length > 1 ? ' (1/' + pag.length + ')' : ''), ref: l.id, por: yo ? yo.nombre : '' });
      });
    }
    cambiar_('Listas', l, { estado: 'cerrada', cerrada: fecha, total: total.toFixed(2) });
    registrar_(yo, 'cierra lista', l.nombre + ' · ' + total.toFixed(2) + ' €');
  }

  function invitar_(p, yo) {
    const para = (p.paraIds || []).filter(function (id) { return id && id !== yo.id; });
    if (!para.length) throw new Error('Elige a quién invitas');
    let importe = num_(p.importe), productoId = '';
    if (p.productoId) { const prod = productoPorId_(p.productoId); productoId = prod.id; importe = num_(prod.precio); }
    if (importe <= 0) throw new Error('Elige un producto o un importe');
    const aj = ajustes_();
    const caduca = sumarDias_(hoy_(), parseInt(aj.diasInvitacion, 10) || 30);
    para.forEach(function (id) {
      usuarioPorId_(id);
      agregar_('Invitaciones', { id: id_(), fecha: ahora_(), deId: yo.id, paraId: id, productoId: productoId, importe: importe.toFixed(2),
                                 mensaje: texto_(p.mensaje, 80), caduca: caduca, estado: 'pendiente', consumoId: '', canjeada: '' });
    });
    registrar_(yo, 'invita', para.length + ' persona(s) · ' + importe.toFixed(2) + ' €');
    return { n: para.length };
  }

  function canjear_(p, yo) {
    const i = leer_('Invitaciones').filter(function (x) { return x.id === p.id; })[0];
    if (!i || i.paraId !== yo.id) throw new Error('Invitación no encontrada');
    if (i.estado !== 'pendiente') throw new Error('Esta invitación ya no está disponible');
    const prod = productoPorId_(p.productoId || i.productoId);
    if (prod.activo !== '1') throw new Error('Producto no disponible');
    const precio = num_(prod.precio), cubre = Math.min(precio, num_(i.importe));
    const fecha = ahora_();
    const c = agregar_('Consumos', { id: id_(), fecha: fecha, usuarioId: yo.id, productoId: prod.id, producto: prod.nombre, cantidad: 1,
                                     precio: precio, total: cubre.toFixed(2), cargoA: i.deId, listaId: '', invitacionId: i.id, anulado: '0', por: yo.nombre });
    if (precio > cubre + 0.001) {
      agregar_('Consumos', { id: id_(), fecha: fecha, usuarioId: yo.id, productoId: prod.id, producto: prod.nombre + ' (diferencia)', cantidad: 0,
                             precio: 0, total: r2_(precio - cubre).toFixed(2), cargoA: yo.id, listaId: '', invitacionId: i.id, anulado: '0', por: yo.nombre });
    }
    cambiar_('Invitaciones', i, { estado: 'canjeada', consumoId: c.id, canjeada: fecha });
    return { texto: prod.nombre, diferencia: r2_(precio - cubre) };
  }

  function anularInvitacion_(p, yo) {
    const i = leer_('Invitaciones').filter(function (x) { return x.id === p.id; })[0];
    if (!i || (i.deId !== yo.id && rol_(yo) !== 'admin')) throw new Error('Invitación no encontrada');
    if (i.estado !== 'pendiente') throw new Error('Ya no se puede anular');
    cambiar_('Invitaciones', i, { estado: 'anulada' });
    return true;
  }

  function crearPeticion_(p, yo) {
    const t = texto_(p.texto, 80);
    if (!t) throw new Error('Escribe qué quieres pedir');
    agregar_('Peticiones', { id: id_(), fecha: ahora_(), usuarioId: yo.id, texto: t, votos: yo.id, estado: 'pendiente' });
    return true;
  }

  function votar_(p, yo) {
    const x = leer_('Peticiones').filter(function (q) { return q.id === p.id; })[0];
    if (!x) throw new Error('Petición no encontrada');
    const v = lista_(x.votos);
    const i = v.indexOf(yo.id);
    if (i >= 0) v.splice(i, 1); else v.push(yo.id);
    cambiar_('Peticiones', x, { votos: v.join(',') });
    return true;
  }

  /* ======================= acciones de administrador ======================= */

  function guardarProducto_(p, yo) {
    const nombre = texto_(p.nombre, 40);
    if (!nombre) throw new Error('Falta el nombre del producto');
    const datos = { nombre: nombre, categoria: texto_(p.categoria, 20) || 'Otros', icono: texto_(p.icono, 8) || '🛒',
                    precio: r2_(num_(p.precio)).toFixed(2), minimo: Math.max(0, parseInt(p.minimo, 10) || 0),
                    activo: p.activo === false ? '0' : '1', orden: parseInt(p.orden, 10) || 0 };
    if (p.id) {
      const x = productoPorId_(p.id);
      cambiar_('Productos', x, datos);
      registrar_(yo, 'edita producto', nombre + ' · ' + datos.precio + ' €');
      return { id: x.id };
    }
    datos.id = id_();
    agregar_('Productos', datos);
    registrar_(yo, 'crea producto', nombre + ' · ' + datos.precio + ' €');
    return { id: datos.id };
  }

  function guardarFoto_(p, yo) {
    const prod = productoPorId_(p.productoId);
    const datos = String(p.datos || '');
    if (datos && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/.test(datos)) throw new Error('Imagen no válida');
    if (datos.length > 48000) throw new Error('La foto es demasiado grande');
    const f = leer_('Fotos').filter(function (x) { return x.productoId === prod.id; })[0];
    if (f) cambiar_('Fotos', f, { datos: datos }); else if (datos) agregar_('Fotos', { productoId: prod.id, datos: datos });
    cambiar_('Productos', prod, { fotoV: datos ? id_().slice(0, 6) : '' });
    registrar_(yo, datos ? 'pone foto' : 'quita foto', prod.nombre);
    return true;
  }

  function registrarCompra_(p, yo) {
    const lineas = (p.lineas || []).filter(function (l) { return l.productoId && num_(l.unidades) > 0; });
    if (!lineas.length) throw new Error('Añade al menos un producto con unidades');
    const fecha = ahora_();
    let total = 0;
    lineas.forEach(function (l) {
      productoPorId_(l.productoId);
      total += num_(l.coste);
      agregar_('Compras', { id: id_(), fecha: fecha, productoId: l.productoId, unidades: parseInt(l.unidades, 10), coste: r2_(num_(l.coste)).toFixed(2),
                            nota: texto_(p.nota, 60), por: yo.nombre });
    });
    registrar_(yo, 'registra compra', lineas.length + ' producto(s) · ' + total.toFixed(2) + ' €');
    return true;
  }

  function ajustarStock_(p, yo) {
    const prod = productoPorId_(p.productoId);
    const real = parseInt(p.stockReal, 10);
    if (isNaN(real) || real < 0) throw new Error('Pon cuántas unidades hay de verdad');
    const actual = inventario_()[prod.id].stock;
    if (real === actual) return true;
    agregar_('Compras', { id: id_(), fecha: ahora_(), productoId: prod.id, unidades: real - actual, coste: '0', nota: 'recuento', por: yo.nombre });
    registrar_(yo, 'recuento', prod.nombre + ': ' + actual + ' → ' + real);
    return true;
  }




  function registrarPago_(p, yo) {
    const u = usuarioPorId_(p.usuarioId);
    const imp = r2_(num_(p.importe));
    if (imp <= 0) throw new Error('Importe no válido');
    const metodo = ['efectivo', 'bizum', 'bote'].indexOf(p.metodo) >= 0 ? p.metodo : 'efectivo';
    agregar_('Pagos', { id: id_(), fecha: ahora_(), usuarioId: u.id, importe: imp.toFixed(2), metodo: metodo, nota: texto_(p.nota, 60), por: yo.nombre, anulado: '0' });
    registrar_(yo, 'cobra', u.nombre + ' · ' + imp.toFixed(2) + ' € (' + metodo + ')');
    return true;
  }

  function anularPago_(p, yo) {
    const x = leer_('Pagos').filter(function (q) { return q.id === p.id; })[0];
    if (!x || x.anulado === '1') throw new Error('Pago no encontrado');
    cambiar_('Pagos', x, { anulado: '1' });
    registrar_(yo, 'anula pago', (nombres_()[x.usuarioId] || '') + ' · ' + x.importe);
    return true;
  }

  function cargoManual_(p, yo) {
    const u = usuarioPorId_(p.usuarioId);
    const imp = r2_(num_(p.importe));
    if (!imp) throw new Error('Importe no válido');
    agregar_('Cargos', { id: id_(), fecha: ahora_(), usuarioId: u.id, importe: imp.toFixed(2), concepto: texto_(p.concepto, 60) || 'Ajuste', ref: 'manual', por: yo.nombre });
    registrar_(yo, 'cargo manual', u.nombre + ' · ' + imp.toFixed(2) + ' €');
    return true;
  }

  /** Cierra la semana: cierra las listas cuya fecha ya llegó y guarda la foto de lo que debe cada uno. */
  function cerrarSemana_(p, yo) {
    const hoy = hoy_();
    leer_('Listas').forEach(function (l) { if (l.estado === 'abierta' && l.fecha <= hoy) cerrarListaInterna_(l, yo); });
    const saldos = saldos_();
    const sem = semana_();
    const det = {};
    let total = 0;
    Object.keys(saldos).forEach(function (id) {
      if (saldos[id] !== 0 || sem.porUsuario[id]) {
        det[id] = { saldo: saldos[id], semana: sem.porUsuario[id] || 0 };
        if (saldos[id] > 0) total += saldos[id];
      }
    });
    agregar_('Cierres', { id: id_(), fecha: ahora_(), por: yo.nombre, total: r2_(total).toFixed(2), detalle: JSON.stringify(det) });
    registrar_(yo, 'cierra semana', r2_(total).toFixed(2) + ' € pendientes');
    return { total: r2_(total) };
  }

  function registrarGasto_(p, yo) {
    const imp = r2_(num_(p.importe));
    const concepto = texto_(p.concepto, 60);
    if (imp <= 0 || !concepto) throw new Error('Pon concepto e importe');
    agregar_('Gastos', { id: id_(), fecha: ahora_(), concepto: concepto, importe: imp.toFixed(2), por: yo.nombre });
    registrar_(yo, 'gasto del fondo', concepto + ' · ' + imp.toFixed(2) + ' €');
    return true;
  }

  function guardarAjustes_(p, yo) {
    const a = p.ajustes || {};
    Object.keys(AJUSTES_DEFECTO).forEach(function (k) {
      if (a[k] === undefined) return;
      const v = texto_(a[k], 40);
      const f = leer_('Ajustes').filter(function (x) { return x.clave === k; })[0];
      if (f) cambiar_('Ajustes', f, { valor: v }); else agregar_('Ajustes', { clave: k, valor: v });
    });
    registrar_(yo, 'cambia ajustes', '');
    return true;
  }

  function estadoPeticion_(p, yo) {
    const x = leer_('Peticiones').filter(function (q) { return q.id === p.id; })[0];
    if (!x) throw new Error('Petición no encontrada');
    const e = ['pendiente', 'aceptada', 'descartada'].indexOf(p.estado) >= 0 ? p.estado : 'pendiente';
    cambiar_('Peticiones', x, { estado: e });
    return true;
  }

  /** Todo lo necesario para importarlo en Gestión de servicios (sin contraseñas). */
  function exportar_(p, yo) {
    const deUsuario = ['id', 'usuario', 'nombre', 'rol', 'activo', 'cumple', 'creado'];      // nada de contraseñas ni permisos
    const t = {};
    ['Usuarios', 'Productos', 'Compras', 'Consumos', 'Listas', 'Cargos', 'Pagos', 'Invitaciones', 'Cierres', 'Gastos', 'Peticiones'].forEach(function (n) {
      t[n] = leer_(n).map(function (f) {
        const o = {};
        (n === 'Usuarios' ? deUsuario : Object.keys(f)).forEach(function (k) { o[k] = f[k]; });
        return o;
      });
    });
    const d = datos_(yo);
    registrar_(yo, 'exporta datos', '');
    return {
      formato: 'cantina-export', version: 1, generado: ahora_(), nombre: ajustes_().nombre,
      resumen: { caja: d.admin.caja, cuentas: d.admin.cuentas.map(function (c) { return { nombre: c.nombre, usuario: c.usuario, saldo: c.saldo, semana: c.semana }; }) },
      tablas: t
    };
  }

  return { atender: atender_, datos: datos_, tablas: ['Productos', 'Fotos', 'Compras', 'Consumos', 'Listas', 'Cargos', 'Pagos', 'Invitaciones', 'Cierres', 'Peticiones', 'Gastos'] };
})();

/* ======================= VEHÍCULOS ======================= */

const VEHICULOS = (function () {
  const ESTADOS = ['OPERATIVO', 'OPERATIVO CONDICIONAL', 'INOPERATIVO'];
  const UBICACIONES = ['HANGARES', 'ESCALÓN'];
  const DOC2404 = ['DENTRO DE LA CARPETA', 'OFICINA TÉCNICA', 'ESCALÓN'];
  const CATEGORIAS = ['LEVE', 'GRAVE'];

  const LECTURA = {          // cualquiera con sesión
    datos: function (p, yo) { return datos_(yo); },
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

  function atender_(a, p, yo) {
    exige_(yo, 'veh_ver');
    if (Object.prototype.hasOwnProperty.call(LECTURA, a)) {
      const r = LECTURA[a](p, yo);
      return a === 'datos' ? r : { resultado: r, estado: a === 'paraPrograma' ? null : datosVeh_(yo) };
    }
    if (!Object.prototype.hasOwnProperty.call(EDICION, a)) throw new Error('Acción desconocida');
    exige_(yo, 'veh_editar');
    const r = EDICION[a](p, yo);
    return { resultado: r, estado: datosVeh_(yo) };
  }

  function datosVeh_(yo) { exige_(yo, 'veh_ver'); return datos_(yo); }

  function hist_(yo, vehId, texto) {
    agregar_('Hist', { fecha: ahora_(), usuario: yo ? yo.nombre : 'PROGRAMA', vehId: vehId, texto: texto_(texto, 300) });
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

  function datos_(yo) {
    const desdeKm = sumarDias_(hoy_(), -400);
    const desdeF = sumarDias_(hoy_(), -120);
    const quita = function (f) { const o = {}; Object.keys(f).forEach(function (k) { if (k !== 'cambiado') o[k] = f[k]; }); return o; };
    let tipos = [];
    try { tipos = JSON.parse(ajuste_('tipos', '[]')); } catch (e) {}
    const h = leer_('Hist');
    const out = {
      yo: { id: yo.id, nombre: yo.nombre, usuario: yo.usuario, rol: puede_(yo, 'veh_editar') ? 'vehiculos' : 'oficina', debeCambiar: yo.debeCambiar === '1' },
      hoy: hoy_(),
      version: '1.1',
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
    const r = { vehiculos: 0, nuevos: 0, fallos: 0, km: 0, mant: 0, dotacion: 0, material: 0, prestamos: 0, sinPasar: 0 };
    const envio = ajuste_('ultimoEnvio', '');
    // cambiado en la web y todavía sin llevar al programa: no se pisa
    const sinPasar = function (f) {
      if (!f || !f.cambiado || f.cambiado <= envio) return false;
      r.sinPasar++;
      return true;
    };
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
      if (v && sinPasar(v)) {
        if (c.appId && v.appId !== c.appId) cambiar_('Vehiculos', v, { appId: c.appId });
      } else if (v) {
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
      if (v.appId && v.activo === '1' && !enProg[v.id] && !sinPasar(v)) { cambiar_('Vehiculos', v, { activo: '0', cambiado: '' }); r.vehiculos++; }
    });
    const veh = function (app) { return vehDe[S(app)] || ''; };

    (d.F || []).forEach(function (x) {
      const vid = veh(x[2]);
      if (!vid) return;
      const c = { appId: S(x[0]), vehId: vid, categoria: S(x[3]), descripcion: S(x[4]), fecha: iso_(x[5]), resuelto: iso_(x[6]), cambiado: '' };
      const f = busca('Fallos', x[0], x[1]);
      if (sinPasar(f)) { if (f.appId !== c.appId) cambiar_('Fallos', f, { appId: c.appId }); } else if (f) { if (f.resuelto !== c.resuelto || f.appId !== c.appId || f.descripcion !== c.descripcion) { cambiar_('Fallos', f, c); r.fallos++; } }
      else { c.id = id_(); c.usuario = 'PROGRAMA'; agregar_('Fallos', c); r.fallos++; }
    });

    const dotVista = {};
    (d.D || []).forEach(function (x) {
      const vid = veh(x[2]);
      if (!vid) return;
      const c = { appId: S(x[0]), vehId: vid, nombre: S(x[3]), cantidad: S(x[4] || 1), nota: S(x[5]), borrado: '0', cambiado: '' };
      let f = busca('Dotacion', x[0], x[1]);
      if (sinPasar(f)) { if (f.appId !== c.appId) cambiar_('Dotacion', f, { appId: c.appId }); } else if (f) { if (f.nombre !== c.nombre || f.cantidad !== c.cantidad || f.nota !== c.nota || f.borrado === '1' || !f.appId) { cambiar_('Dotacion', f, c); r.dotacion++; } }
      else { c.id = id_(); f = agregar_('Dotacion', c); r.dotacion++; }
      dotVista[f.id] = 1;
    });
    if (!d.parcial) leer_('Dotacion').forEach(function (f) {
      if (f.appId && f.borrado !== '1' && enProg[f.vehId] && !dotVista[f.id] && !sinPasar(f)) { cambiar_('Dotacion', f, { borrado: '1', cambiado: '' }); r.dotacion++; }
    });

    (d.K || []).forEach(function (x) {
      const vid = veh(x[0]);
      const fecha = iso_(x[1]);
      if (!vid || !fecha) return;
      const ya = leer_('Km').filter(function (k) { return k.vehId === vid && k.fecha === fecha; })[0];
      if (sinPasar(ya)) return;
      if (ya) { if (ya.km !== S(x[2])) { cambiar_('Km', ya, { km: S(x[2]), auto: S(x[3] || 0), cambiado: '' }); r.km++; } }
      else { agregar_('Km', { vehId: vid, fecha: fecha, km: S(x[2]), auto: S(x[3] || 0), usuario: 'PROGRAMA', cambiado: '' }); r.km++; }
    });

    (d.M || []).forEach(function (x) {
      const vid = veh(x[2]);
      if (!vid) return;
      const c = { appId: S(x[0]), vehId: vid, fecha: iso_(x[3]), tipo: S(x[4]), km: S(x[5]), descripcion: S(x[6]), borrado: '0', cambiado: '' };
      const f = busca('Mant', x[0], x[1]);
      if (sinPasar(f)) { if (f.appId !== c.appId) cambiar_('Mant', f, { appId: c.appId }); } else if (f) { if (f.appId !== c.appId || f.descripcion !== c.descripcion || f.fecha !== c.fecha) { cambiar_('Mant', f, c); r.mant++; } }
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
      if (sinPasar(f)) { if (c.appId && f.appId !== c.appId) cambiar_('Material', f, { appId: c.appId }); } else if (f) { if (['tipo', 'nombre', 'codigo', 'nota', 'asignado', 'appId', 'activo'].some(function (k) { return f[k] !== c[k]; })) { cambiar_('Material', f, c); r.material++; } }
      else { c.id = id_(); f = agregar_('Material', c); r.material++; }
      matDe[S(x[0])] = f.id;
      matVisto[f.id] = 1;
    });
    if (!d.parcial) leer_('Material').forEach(function (f) {
      if (f.appId && f.activo === '1' && !matVisto[f.id] && !sinPasar(f)) { cambiar_('Material', f, { activo: '0', cambiado: '' }); r.material++; }
    });

    const presVisto = {};
    (d.P || []).forEach(function (x) {
      const ref = x[2] === 'x' ? matDe[S(x[3])] : veh(x[3]);
      if (!ref) return;
      const c = { appId: S(x[0]), clase: x[2] === 'x' ? 'x' : 'v', refId: ref, unidad: S(x[4]), responsable: S(x[5]), desde: iso_(x[6]),
                  prevista: iso_(x[7]), hasta: '', nota: S(x[8]), cambiado: '' };
      let f = busca('Prestamos', x[0], x[1]);
      if (sinPasar(f)) { if (f.appId !== c.appId) cambiar_('Prestamos', f, { appId: c.appId }); } else if (f) { if (f.appId !== c.appId || f.hasta || f.prevista !== c.prevista) { cambiar_('Prestamos', f, c); r.prestamos++; } }
      else { c.id = id_(); c.usuario = 'PROGRAMA'; f = agregar_('Prestamos', c); r.prestamos++; }
      presVisto[f.id] = 1;
    });
    if (!d.parcial) leer_('Prestamos').forEach(function (f) {      // devueltos en el programa
      if (f.appId && !f.hasta && !presVisto[f.id] && !sinPasar(f)) { cambiar_('Prestamos', f, { hasta: hoy_(), cambiado: '' }); r.prestamos++; }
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

  return { atender: atender_, datos: datosVeh_, tablas: ['Vehiculos', 'Fallos', 'Dotacion', 'Km', 'Mant', 'Material', 'Prestamos', 'Hist'] };
})();
