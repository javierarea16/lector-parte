/**
 * LA CANTINA · servidor (Google Apps Script)
 *
 * Pega este archivo en Extensiones > Apps Script de una Hoja de cálculo de Google
 * y publícalo como Aplicación web (Ejecutar como: Yo · Acceso: Cualquier usuario).
 * Las pestañas de la hoja se crean solas la primera vez.
 *
 * La página (GitHub Pages) habla con este script enviando JSON por POST.
 */

const ZONA = 'Europe/Madrid';
const VERSION = '1.3';
const DIAS_SESION = 60;
const MINUTOS_DESHACER = 15;

const TABLAS = {
  Usuarios: ['id', 'usuario', 'nombre', 'rol', 'hash', 'sal', 'activo', 'cumple', 'debeCambiar', 'creado'],
  Sesiones: ['token', 'usuarioId', 'expira'],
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
  Ajustes: ['clave', 'valor'],
  Registro: ['fecha', 'usuario', 'accion', 'detalle']
};

const AJUSTES_DEFECTO = {
  nombre: 'Cantinilla',
  diaCobro: '5',          // 0 domingo … 5 viernes
  avisoDeuda: '25',       // € a partir de los que se avisa
  semanasAviso: '2',      // semanas seguidas sin pagar
  diasInvitacion: '30',   // caducidad de las invitaciones
  margen: '20'            // % sugerido sobre el coste al crear productos
};

const SOLO_CONSULTA = { hola: 1, datos: 1, fotos: 1 };     // acciones que no escriben nada
const SIN_COPIA = { Fotos: 1 };                    // pestañas que no van a la copia rápida
const ULTIMAS = { Registro: 300 };      // historiales a los que solo se añade: se leen las últimas filas

/* ======================= entrada ======================= */

function doGet() {
  return json_({ ok: true, app: 'cantina', version: VERSION });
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
    throw new Error('La cantina está ocupada, prueba otra vez');
  }
  try { return f(); } finally { lock.releaseLock(); }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

const PUBLICAS = {
  hola: function () { return { hayUsuarios: leer_('Usuarios').length > 0, nombre: ajustes_().nombre }; },
  primerAdmin: primerAdmin_,
  entrar: entrar_
};

const USUARIO = {
  datos: function (p, yo) { return datos_(yo); },
  fotos: function () {
    const f = {};
    leer_('Fotos').forEach(function (x) { if (x.datos) f[x.productoId] = x.datos; });
    return { sinDatos: true, fotos: f };
  },
  salir: salir_,
  cambiarClave: cambiarClave_,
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
  guardarUsuario: guardarUsuario_,
  reiniciarClave: reiniciarClave_,
  registrarPago: registrarPago_,
  anularPago: anularPago_,
  cargoManual: cargoManual_,
  cerrarSemana: cerrarSemana_,
  registrarGasto: registrarGasto_,
  guardarAjustes: guardarAjustes_,
  estadoPeticion: estadoPeticion_,
  exportar: exportar_
};

function despachar_(p) {
  const a = String(p.accion || '');
  if (PUBLICAS[a]) return PUBLICAS[a](p);
  const yo = sesion_(p.token);
  if (USUARIO[a]) {
    const r = USUARIO[a](p, yo);
    return a === 'datos' || a === 'salir' || a === 'fotos' ? r : { resultado: r, estado: datos_(usuarioPorId_(yo.id)) };
  }
  if (ADMIN[a]) {
    if (yo.rol !== 'admin') throw new Error('Solo el administrador puede hacer esto');
    const r = ADMIN[a](p, yo);
    if (a === 'exportar') return r;
    return { resultado: r, estado: datos_(usuarioPorId_(yo.id)) };
  }
  throw new Error('Acción desconocida: ' + a);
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

function ajustes_() {
  const a = {};
  Object.keys(AJUSTES_DEFECTO).forEach(function (k) { a[k] = AJUSTES_DEFECTO[k]; });
  leer_('Ajustes').forEach(function (f) { if (f.clave) a[f.clave] = f.valor; });
  return a;
}

function usuarioPorId_(id) {
  const u = leer_('Usuarios').filter(function (x) { return x.id === id; })[0];
  if (!u) throw new Error('Usuario no encontrado');
  return u;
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
  const usuario = texto_(p.usuario, 30).toLowerCase();
  if (!usuario || String(p.clave || '').length < 4) throw new Error('Pon un usuario y una contraseña de al menos 4 caracteres');
  const sal = id_();
  const u = agregar_('Usuarios', {
    id: id_(), usuario: usuario, nombre: texto_(p.nombre, 40) || usuario, rol: 'admin',
    hash: hash_(String(p.clave), sal), sal: sal, activo: '1', cumple: '', debeCambiar: '0', creado: ahora_()
  });
  registrar_(u, 'primer administrador', u.usuario);
  return { token: crearSesion_(u) };
}

function entrar_(p) {
  const usuario = texto_(p.usuario, 30).toLowerCase();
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
    version: VERSION,
    sello: SELLO_,
    pedidoHoy: pedidoHoy,
    rango: rangos[yo.id] || rango_(0),
    rangos: Object.keys(rangos).map(function (id) { return { id: id, corto: rangos[id].corto, nivel: rangos[id].nivel }; }),
    logros: logros_(yo, saldos),
    resumenMes: resumenMes_(yo),
    stockBajo: yo.rol === 'admin' ? stockBajo : [],
    yo: { id: yo.id, usuario: yo.usuario, nombre: yo.nombre, rol: yo.rol, cumple: yo.cumple, debeCambiar: yo.debeCambiar === '1' },
    ajustes: aj,
    hoy: hoy,
    proximoCobro: proximoCobro_(),
    ultimoCierre: ultimoCierre_() ? ultimoCierre_().fecha : '',
    productos: productos.filter(function (p) { return p.activo || yo.rol === 'admin'; }).map(function (p) {
      if (yo.rol === 'admin') return p;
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
  if (yo.rol === 'admin') r.admin = datosAdmin_(saldos, sem, debe, inv, productos, nom);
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
      return { id: u.id, nombre: u.nombre, usuario: u.usuario, rol: u.rol, activo: u.activo === '1', cumple: u.cumple,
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
  if (yo.rol !== 'admin') {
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
  if (yo.rol !== 'admin' && !pagadores.length) pagadores = [yo.id];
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
  return yo.rol === 'admin' || l.creadorId === yo.id || lista_(l.pagadores).indexOf(yo.id) >= 0;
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
  if (!i || (i.deId !== yo.id && yo.rol !== 'admin')) throw new Error('Invitación no encontrada');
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

function guardarUsuario_(p, yo) {
  const usuario = texto_(p.usuario, 30).toLowerCase().replace(/\s+/g, '');
  const nombre = texto_(p.nombre, 40);
  if (!usuario || !nombre) throw new Error('Faltan el usuario o el nombre');
  const otro = leer_('Usuarios').filter(function (u) { return u.usuario === usuario && u.id !== p.id; })[0];
  if (otro) throw new Error('Ese usuario ya existe');
  const cumple = texto_(p.cumple, 5);
  if (cumple && !/^\d{2}-\d{2}$/.test(cumple)) throw new Error('Cumpleaños con formato MM-DD');
  const rol = p.rol === 'admin' ? 'admin' : 'usuario';
  if (p.id) {
    const u = usuarioPorId_(p.id);
    if (u.id === yo.id && (rol !== 'admin' || p.activo === false)) throw new Error('No puedes quitarte a ti mismo el rol de administrador');
    cambiar_('Usuarios', u, { usuario: usuario, nombre: nombre, rol: rol, activo: p.activo === false ? '0' : '1', cumple: cumple });
    if (p.activo === false) borrarFilas_('Sesiones', function (s) { return s.usuarioId === u.id; });
    registrar_(yo, 'edita usuario', nombre);
    return { id: u.id };
  }
  const provisional = claveProvisional_();
  const sal = id_();
  const u = agregar_('Usuarios', { id: id_(), usuario: usuario, nombre: nombre, rol: rol, hash: hash_(provisional, sal), sal: sal,
                                   activo: '1', cumple: cumple, debeCambiar: '1', creado: ahora_() });
  registrar_(yo, 'crea usuario', nombre);
  return { id: u.id, usuario: usuario, provisional: provisional };
}

function claveProvisional_() {
  const s = 'abcdefghjkmnpqrstuvwxyz23456789';
  let c = '';
  for (let i = 0; i < 6; i++) c += s.charAt(Math.floor(Math.random() * s.length));
  return c;
}

function reiniciarClave_(p, yo) {
  const u = usuarioPorId_(p.id);
  const provisional = claveProvisional_();
  const sal = id_();
  cambiar_('Usuarios', u, { hash: hash_(provisional, sal), sal: sal, debeCambiar: '1' });
  borrarFilas_('Sesiones', function (s) { return s.usuarioId === u.id; });
  registrar_(yo, 'reinicia contraseña', u.nombre);
  return { usuario: u.usuario, provisional: provisional };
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
  const quitar = { hash: 1, sal: 1 };
  const t = {};
  ['Usuarios', 'Productos', 'Compras', 'Consumos', 'Listas', 'Cargos', 'Pagos', 'Invitaciones', 'Cierres', 'Gastos', 'Peticiones'].forEach(function (n) {
    t[n] = leer_(n).map(function (f) {
      const o = {};
      Object.keys(f).forEach(function (k) { if (!quitar[k]) o[k] = f[k]; });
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
