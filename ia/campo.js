/* Lo que se hace sin ninguna IA (solo en el programa de Windows): órdenes al instante, recordatorios, vigilancias, calendario, tiempo, noticias, rutinas y mensajes del móvil.
   El trabajo lo hacen pc/ya.py, pc/avisos.py y pc/conectores.py. Aquí se entiende la frase y se pintan las pantallas. */
window.CAMPO = (function () {
'use strict';
const pc = location.hostname === '127.0.0.1', api = { pc, rutinas: {} };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
async function mandar(url, d) {
  let r; try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }); } catch (e) { throw new Error('El programa no responde. Ciérralo y ábrelo otra vez.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'No he podido hacerlo.'); return j;
}
api.orden = d => mandar('/api/campo', d);
const ya = (valor, n) => mandar('/api/pc', { que: 'ya', valor, n: n || 0 });
const DEC = { diez: 10, quince: 15, veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, cinco: 5, cero: 0, mitad: 50, maximo: 100, tope: 100, minimo: 5 };
const cuanto = x => x in DEC ? DEC[x] : parseInt(x, 10);
const NUM = '(\\d{1,3}|' + Object.keys(DEC).join('|') + ')', DIA = '(?:hoy|manana|pasado manana|esta semana|(?:la )?semana que viene|(?:la )?proxima semana|(?:el |este )?(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo))', EL = '(?: (?:el|la|al|del))?';
const ANTES = '(?:como |igual que )?((?:el |la |este |ultima |anterior )*(?:hoy|ayer|anteayer|semana pasada|vez|otra vez|lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?: pasad[oa]| anterior)?)';
const re = s => new RegExp('^' + s + '$');
async function estadoPC() {
  const s = await mandar('/api/pc', { que: 'salud' }), t = []; let b = null; try { b = (await ya('bateria')).bateria; } catch (e) { /* no es Windows */ }
  if (s.cpu != null) t.push('El procesador va al ' + s.cpu + ' %' + (s.cpu > 85 ? ', muy cargado' : '')); if (s.ram != null) t.push('la memoria al ' + s.ram + ' %' + (s.ram > 88 ? ', casi llena: cierra algún programa' : ''));
  if (s.disco != null) t.push('en el disco ' + s.nombre + ' quedan ' + s.libre + ' GB' + (s.disco > 92 ? ', y conviene hacer sitio' : '')); if (b) t.push('la batería está al ' + b.tanto + ' %' + (b.enchufado ? ', enchufada' : b.minutos ? ', para unos ' + b.minutos + ' minutos' : ''));
  return t.join('; ') + '.';
}
async function vigilar(real) {
  const m = real.match(/^vigila(?: (?:la )?(?:p[aá]gina|web))? (.+?)(?:,? y (?:av[ií]same|dime)(?: (?:si|cuando)(?: ya)? (?:sale|salga|aparece|aparezca|pone|ponga|hay|haya) (.+?)| (?:si|cuando) cambi[ae])?)?$/i); if (!m) return null;
  const c = m[1].match(/^(?:la )?carpeta (?:de )?(.+)$/i), web = /^\S+\.\S+$/.test(m[1]);
  if (!c && !web) return 'Dime la dirección de la página o el nombre de la carpeta. Por ejemplo, «vigila la carpeta Descargas».';
  const r = await api.orden(c ? { que: 'vigilar', carpeta: c[1].replace(/ y av[ií]same.*$/i, '') } : { que: 'vigilar', donde: m[1], si: (m[2] || '').replace(/[«»"]/g, '') });
  return c ? 'Vigilo esa carpeta. Te aviso cuando llegue algo nuevo.' : r.ya ? 'Eso ya sale en la página. Te avisaré si deja de salir y vuelve.' : 'La miro cada media hora y te aviso' + (m[2] ? ' cuando salga «' + m[2] + '».' : ' si cambia.');
}
/* ---------- actualizar el programa (pc/actualizar.py) ---------- */
const version = accion => mandar('/api/pc', { que: 'version', accion });
let V = null, mirando = 0;
async function actualizar(ya) {
  const v = await version('buscar'); verVersion(v);
  if (!v.nueva) return v.fase ? 'Estoy en ello.' : 'Tienes la última versión, la ' + v.version + '.';
  if (!v.puede || !ya) return 'Tengo la ' + v.version + ' y ya está la ' + v.nueva + '. ' + (v.puede ? 'Di «actualízate» y la pongo.' : 'Descárgala de la página del programa.');
  verVersion(await version('instalar')); return 'Descargo la ' + v.nueva + '. Cuando esté, me cierro y vuelvo a abrirme solo. Tu memoria no se toca.';
}
const MB = n => Math.round(n / 1e6) + ' MB';
/** Pinta la versión en la pantalla principal, si hay algo que decir, y en Ajustes. Mientras prepara una, sigue mirando cómo va. */
function verVersion(v) {
  V = v; const en = { bajando: 'Descargando la ' + v.nueva + ': ' + MB(v.van) + ' de ' + MB(v.total), preparando: 'Preparando la versión nueva', lista: 'Lista. Me cierro y vuelvo en un momento', cambiando: 'Cambiando de versión. No apagues el PC' }[v.fase];
  const barra = v.fase ? '<p role="status">' + esc(en) + '</p><div class="m uno"><u style="--v:' + (v.fase === 'bajando' ? Math.round(v.van / (v.total || 1) * 100) : 100) + '%"></u></div>' + (v.fase === 'bajando' ? '<button type="button" class="b sec" data-v="cortar">Cancelar</button>' : '') : '';
  const fallo = v.fallo ? '<p class="alerta mala">' + esc(v.fallo) + '</p>' : '', p = document.getElementById('version'), a = document.querySelector('[data-version]');
  p.hidden = !(v.fase || v.fallo || (v.nueva && v.puede)); p.innerHTML = '<h2>Versión nueva</h2>' + (barra || fallo + (v.nueva ? '<p>Ya está la ' + esc(v.nueva) + '. Se descarga y se instala sola, y tu memoria no se toca.</p><button type="button" class="b azul" data-v="instalar">Actualizar</button>' : ''));
  if (a) a.innerHTML = '<p class="et" style="margin-top:0">Versión de Orión</p><p>Tienes la ' + esc(v.version) + (v.nueva ? ' y ya está la ' + esc(v.nueva) + '.' : '.') + '</p>' + (barra || fallo + '<div class="acciones">' + (v.nueva && v.puede ? '<button type="button" class="b azul" data-v="instalar">Actualizar a la ' + esc(v.nueva) + '</button>' : '<button type="button" class="b sec" data-v="buscar">Buscar actualización</button>') + '<button type="button" class="b sec" data-v="archivo">Actualizar desde un archivo…</button></div>') +
    '<p class="nota">Una vez al día mira si hay versión nueva en la página de descargas. No envía nada tuyo. Al actualizar, el programa se cierra y se vuelve a abrir solo; Memoria, Datos e IA se quedan como están.</p>';
  for (const s of [p, a]) if (s) s.querySelectorAll('[data-v]').forEach(b => { b.onclick = async () => { b.disabled = true; try { const r = await version(b.dataset.v); verVersion(r); if (b.dataset.v === 'buscar' && !r.nueva) api.brindis('Tienes la última versión.'); } catch (e) { b.disabled = false; api.brindis(e.message, true); } }; });
  clearTimeout(mirando); if (v.fase === 'cambiando') volver(); else if (v.fase) mirando = setTimeout(async () => { try { verVersion(await version(V.fase === 'lista' && !api.ocupado() ? 'aplicar' : 'estado')); } catch (e) { mirando = setTimeout(() => verVersion(V), 2000); } }, 800);
}
/** El programa se está cerrando: se espera a que conteste el nuevo y se recarga la página. */
async function volver() {
  let caido = false;
  for (let i = 0; i < 400; i++) { await new Promise(r => setTimeout(r, 700)); try { const v = await (await fetch('/api/vivo')).json(); if (caido || v.orion !== V.version) return location.reload(); } catch (e) { caido = true; } }
}
api.pintarVersion = d => { d.dataset.version = ''; return version('estado').then(verVersion); };
api.mirarVersion = async () => { try { const v = await version(Date.now() - (+localStorage.orion_mirada || 0) > 72e6 ? 'buscar' : 'estado'); if (!v.fase) localStorage.orion_mirada = v.nueva ? 0 : Date.now(); verVersion(v); } catch (e) { /* sin internet se mira otro día */ } };
/** [frase sin tildes ni signos, qué hacer]. Lo que devuelven es lo que se dice. */
/** Lo que sale de la web de la unidad lleva «casa»: se dice y se enseña aquí, pero ni pasa a la IA de internet ni al móvil. «fuera» es lo mismo sin eso. */
const deCasa = r => r.casa ? r : r.di;
/** Tras una respuesta de la web, lo corto sigue con ella: «¿y la siguiente?», «mañana», «¿y de puerta?». */
let trasWeb = 0;
const SIGUE = /^(?:y\b.{2,40}|(?:(?:el|la|los|las|de|en|para|a|este|esta|pasado|fin|dia|proxim[oa]) )*(?:ma[nm]a\w{1,3}|hoy|semana|mes|finde|siguiente|lunes|martes|miercoles|jueves|viernes|sabado|domingo|\d{1,2}(?: de [a-z]+)?)(?: que viene| siguiente)?)$/;
/** Preguntas sobre la web de la unidad (servicios, cantina, vehículos, caducidades). La frase la entiende pc/web_unica.py; null si no iba de eso. */
async function preguntarWeb(real) {
  const r = await api.orden({ que: 'preguntar_web', frase: real }); if (!r.di) return null; trasWeb = Date.now();
  if (r.lista && r.lista.length) api.lista(r.titulo, r.lista); return r;
}
const PREGUNTA = /^(?:y )?(?:(?:dime|ensename|mira|sabes|me dices|a ver) )?(?:a |en |de |hasta )?(?:que|quien|quienes|cuando|cuant[oa]s?|cual|cuales|como|donde|tengo|tenemos|estoy|estamos|debo|hay|esta|quedan?|me (?:toca|quedan?|caduca)|(?:el |los |las |la |mis? )?(?:proxim[oa]s?|servicios?|guardias?|cantina|saldo|vehiculos|caducidades|festivos?|eventos|lista de ordenanza|ordenanza|itv|ap|dias libres))\b/;
const YA = [
  [re('(sube|baja)(?:le)?(?: un poco)?' + EL + ' (?:volumen|sonido)'), async m => { await ya(m[1]); return m[1] === 'sube' ? 'Más alto.' : 'Más bajo.'; }],
  [re('(?:pon|sube|baja|deja)' + EL + ' (?:volumen|sonido)(?: al| a| a la| en)* ' + NUM + '(?: por ciento)?'), async m => { await ya('volumen', cuanto(m[1])); return 'Volumen al ' + cuanto(m[1]) + '.'; }],
  [/^(?:silencia|quita|activa|pon)(?: el| la)? ?(?:sonido|volumen|ordenador|pc)?(?: en silencio| al ordenador| del ordenador)?$/, async m => { if (!/silenc|sonido|volumen/.test(m[0])) return null; await ya('calla'); return ''; }],
  [/^(?:pausa|para|sigue|continua|reanuda|quita|pon|dale a)(?: con)?(?: la| el)? (?:musica|cancion|video|play)$/, async () => { await ya('musica'); return ''; }],
  [/^(?:pon |pasa a |pasa )?(?:la )?(siguiente|anterior)(?: cancion| video)?$/, async m => { await ya(m[1]); return ''; }],
  [/^(?:sube|baja|mas|menos)(?: el| de)? brillo$/, async m => 'Brillo al ' + (await ya(/^(sube|mas)/.test(m[0]) ? 'mas_brillo' : 'menos_brillo')).n + '.'],
  [re('(?:pon|sube|baja|deja)' + EL + ' brillo(?: al| a| en)* ' + NUM + '(?: por ciento)?'), async m => 'Brillo al ' + (await ya('brillo', cuanto(m[1]))).n + '.'],
  [/^bloquea(?: el| la| mi)?(?: pc| ordenador| pantalla| equipo)?$/, async () => { await ya('bloquea'); return ''; }],
  [/^(?:minimiza todo|ensename el escritorio|muestra el escritorio|ve al escritorio)$/, async () => { await ya('escritorio'); return ''; }],
  [/^(?:que hora es|dime la hora|la hora|que hora tienes)$/, () => { const d = new Date(), h = d.getHours() % 12 || 12, m = d.getMinutes(); return (h === 1 ? 'Es la una' : 'Son las ' + h) + (m ? ' y ' + m : ' en punto') + '.'; }],
  [/^(?:que dia es(?: hoy)?|a que (?:dia )?estamos|que fecha es(?: hoy)?)$/, () => 'Hoy es ' + new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + '.'],
  [/^(?:cuanta |como va la |que )?bateria(?: queda| me queda| tengo| hay)?$/, async () => { const b = (await ya('bateria')).bateria; return b ? 'Queda un ' + b.tanto + ' %' + (b.enchufado ? ', y está enchufado.' : '.') : 'Este PC no tiene batería.'; }],
  [/^(?:como (?:esta|va)|revisa|haz una revision|que tal (?:esta|va))(?: de| del| el| mi)* (?:pc|ordenador|equipo)$/, estadoPC],
  [/^(?:que (?:me )?ocupa (?:mas )?(?:sitio|espacio).*|(?:ensename |busca )?(?:los )?archivos (?:mas )?grandes)$/, async () => { const l = (await ya('grandes')).grandes; if (!l.length) return 'No veo archivos grandes en Descargas, Escritorio, Documentos ni Vídeos.'; api.lista('Lo que más ocupa', l.map(x => [x.nombre, x.gb + ' GB · ' + x.donde])); return 'Lo que más ocupa es ' + l[0].nombre + ', con ' + String(l[0].gb).replace('.', ',') + ' gigas. Yo no borro nada: míralo tú.'; }],
  [/^(?:limpia el (?:pc|ordenador|disco)|libera (?:espacio|sitio)|haz sitio(?: en el disco)?)$/, async () => { await ya('limpieza'); return 'Te abro la limpieza de Windows, que es la segura. Tú eliges qué quitar.'; }],
  [re('(?:que (?:tengo|hay)|tengo algo|que me toca|mi agenda|agenda|calendario|mira (?:el|mi) calendario|que (?:citas|reuniones) tengo)(?: en (?:el|mi) calendario)?(?: (?:para |de )?(' + DIA + '))?(?: en (?:el|mi) calendario)?'), async m => deCasa(await api.orden({ que: 'agenda', frase: m[1] || 'hoy' }))],
  [re('(?:que tiempo (?:hace|hara|va a hacer|hay)|como (?:esta|estara) el tiempo|el tiempo|va a llover|llueve|llovera|hace frio|que temperatura (?:hace|hay|hara))(?: (?:para |de )?' + DIA + ')?'), async m => (await api.orden({ que: 'tiempo', frase: m[0] })).di],
  [/^(?:(?:que |dime |leeme |ponme |ensename |hay )?(?:las |los )?(?:noticias|titulares|novedades|notas de prensa)(?: hay)?(?: nuevas)?|que (?:hay|cuenta|dice)(?: de nuevo)?) (?:del?|en|sobre)?(?: ?el| ?la)? ?(?:ministerio de )?(defensa|ejercito(?: de tierra)?|isfas)(?: hoy)?$/, async m => {
    const r = await api.orden({ que: 'oficiales', cual: m[1].split(' ')[0] }), l = r.lista; api.lista('Noticias de ' + r.de.replace(/^el /, ''), l.map(x => [x.titulo, x.dicho]));
    return 'Lo último que publica ' + r.de + (l[0].dicho ? ' es del ' + l[0].dicho : '') + ': ' + l[0].titulo.replace(/\.$/, '') + '.' + (r.nota ? ' ' + r.nota : '');
  }],
  [/^(?:noticias|titulares|las noticias|que noticias hay|dime las noticias|leeme las noticias|ponme las noticias)(?: de hoy)?$/, async () => { const r = await api.orden({ que: 'noticias' }), l = r.titulares; api.lista('Titulares', l.map(x => [x, ''])); return l.slice(0, 3).join('. ') + '.' + (r.nota ? ' ' + r.nota : ''); }],
  [/^(?:buenos dias|(?:dame |hazme )?(?:el )?resumen (?:de la manana|del dia|de hoy)|ponme al dia)$/, async () => deCasa(await api.orden({ que: 'resumen' }))],
  [/^(?:mis |ver |que |ensename (?:los |mis )?|abre (?:la )?)?(?:avisos|recordatorios|torre)(?: tengo| hay)?$/, () => { api.abrir(); return ''; }],
  [/^(?:que (?:has hecho|hiciste|hicimos)|(?:ensename|abre|cuentame|ver)(?: el| tu)? diario|(?:el )?diario)(?: tu)?(?: (.+))?$/, async m => { const r = await api.orden({ que: 'diario', frase: m[1] || (/diario/.test(m[0]) ? 'todo' : 'hoy') }); if (r.lista.length > 1) api.lista('Lo que he hecho', r.lista); return r.di; }],
  [/^(?:borra|olvida|vacia)(?: el| tu)? diario$/, async () => { await api.orden({ que: 'borrar_diario' }); return 'Diario borrado.'; }],
  [/^repite (?:la |el |lo )?(?:numero )?(\d|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)$/, m => api.repetir(+m[1] || ['una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve'].indexOf(m[1]) + 1)],
  [re('(?:repite|haz|vuelve a hacer)(?: la misma tarea| la tarea| lo mismo| lo)?(?: (?:de|del|que))?(?: hiciste)? ' + ANTES), m => api.repetir(m[1], '')],
  [re('(.{4,}?) (?:igual que|como|lo mismo que)(?: hiciste| lo hiciste)? ' + ANTES), async m => { try { return await api.repetir(m[2], m[1]); } catch (e) { return null; } }],
  [/^(?:repite|vuelve a hacer|haz otra vez)(?: la)?(?: ultima)? (?:tarea|lo ultimo)$/, () => api.repetir('la ultima vez', '')],
  [/^(?:actualizate|actualiza(?: el programa| orion)?|instala la (?:version nueva|nueva version|actualizacion))$/, () => actualizar(true)],
  [/^(?:busca|hay|mira si hay|comprueba si hay|tienes)(?: alguna| una)? (?:actualizaciones|actualizacion|version nueva|nueva version)$|^(?:que version (?:eres|tienes)|que version es esta)$/, () => actualizar(false)],
  [/^vigila .+/, (m, real) => vigilar(real)],
  [/^(?:recuerdame|avisame|(?:pon|ponme|crea|creame) (?:una? )?(?:alarma|recordatorio|aviso|temporizador)|despiertame|temporizador|(?:todos los|cada|de lunes) .+ (?:recuerdame|avisame)) ?.*/, async (m, real) => {
    if (/^avisame (?:si|cuando)\b/.test(m[0])) return 'Para eso dime «vigila», y la página o la carpeta. Por ejemplo, «vigila la carpeta Descargas».';
    const r = await api.orden({ que: 'avisar', frase: real }); if (window.Notification && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    return 'Te aviso ' + r.dicho + (r.texto === 'Es la hora' ? '.' : ': ' + r.texto + '.');
  }],
  [/^(?:crea|haz|guarda|nueva)(?: la| una)? rutina .+/, (m, real) => {
    const x = real.match(/rutina(?: llamada)? (.+?)(?::| que haga | para | con )\s*(.+)$/i); if (!x) return 'Dímelo así: «crea la rutina trabajo: abre Word, pon el volumen al 20».';
    const pasos = x[2].split(/\s*(?:,|;| y luego | y despu[eé]s | y (?=(?:abre|pon|sube|baja|dime|abre)\b))\s*/i).filter(Boolean).slice(0, 12); api.rutinas[llano(x[1])] = pasos; api.guardar(); return 'Hecha. Di «rutina ' + x[1] + '» y hago ' + (pasos.length === 1 ? 'eso.' : 'las ' + pasos.length + ' cosas.');
  }],
  /* la guía de contactos y los pendientes */
  [/^(?:(?:dame|dime|cual es|busca|ensename) )?(?:el )?(telefono|numero|movil|correo|email)(?: de| del) (?:telefono de )?(.+)$/, async m => {
    const l = (await api.orden({ que: 'quien', frase: m[2] })).contactos, k = /correo|email/.test(m[1]) ? 'correo' : 'telefono'; if (!l.length) return 'No tengo a nadie con ese nombre en la guía.';
    return l.slice(0, 3).map(c => c[k] ? (k === 'correo' ? 'El correo de ' : 'El teléfono de ') + c.nombre + ' es ' + c[k] + '.' : 'De ' + c.nombre + ' no tengo ' + (k === 'correo' ? 'el correo' : 'el teléfono') + '.').join(' ');
  }],
  [/^quien (?:es|era) (.+)$/, async m => {
    const c = (await api.orden({ que: 'quien', frase: m[1] })).contactos[0]; if (!c) return null;
    return c.nombre + (c.cargo ? ', ' + c.cargo : '') + (c.trabajo ? ', de ' + c.trabajo : '') + '.' + (c.telefono ? ' Teléfono, ' + c.telefono + '.' : '') + (c.historial.length ? ' Lo último, ' + c.historial[c.historial.length - 1] + '.' : '') + (c.notas ? ' ' + c.notas : '');
  }],
  [/^a (.+?) (?:escribele|hablale|tratal[oa]|tratale|contestale) (.+)$/, async (m, real) => {
    const l = (await api.orden({ que: 'quien', frase: m[1] })).contactos, x = real.match(/(?:escr[ií]bele|h[aá]blale|tr[aá]tal[oae]|cont[eé]stale) (.+)$/i); if (l.length > 1) return 'Hay varias personas con ese nombre: ' + l.map(c => c.nombre).join(', ') + '. Dime el nombre completo.';
    const c = await api.orden({ que: 'contacto', contacto: { id: l[0] ? l[0].id : '', nombre: l[0] ? l[0].nombre : real.slice(2).split(/ (?:escr[ií]|h[aá]bl|tr[aá]t|cont)/i)[0], trato: x ? x[1] : m[2] } }); GUIA.cargar(); return 'Apuntado. A ' + c.nombre + ' le escribo ' + (x ? x[1] : m[2]) + '.';
  }],
  [/^(?:abre |ver |ensename )?(?:la |mi |nuestra )?(?:guia|contactos|agenda de contactos|guia de contactos)$/, () => { GUIA.ver('guia'); return ''; }],
  [/^(?:abre |ver |ensename |dime )?(?:los |mis )?(?:pendientes|asuntos pendientes)$|^que (?:tengo|hay|me queda) pendiente$/, async () => { const l = (await api.orden({ que: 'asuntos' })).asuntos, u = l.find(a => !a.espero && a.para) || l.find(a => !a.espero); GUIA.ver('pendientes'); return l.length ? (l.length === 1 ? 'Hay una cosa pendiente. ' : 'Hay ' + l.length + ' cosas pendientes. ') + (u ? 'La primera, ' + u.que + (u.quien ? ', de ' + u.quien : '') + (u.para ? ', para ' + GUIA.fecha(u.para) : '') + '.' : '') : 'No hay nada pendiente.'; }],
  [/^(?:borra|quita|olvida)(?: la)? rutina (.+)$/, m => { if (!api.rutinas[m[1]]) return 'No tengo esa rutina.'; delete api.rutinas[m[1]]; api.guardar(); return 'Olvidada.'; }],
  [/^(?:haz |pon |empieza |ejecuta )?(?:la )?(?:rutina|modo) (?:de )?(.+)$/, m => { const l = api.rutinas[m[1]]; if (!l) return /^\S*\s*rutina/.test(m[0]) ? 'No tengo ninguna rutina que se llame así.' : null; return api.correr(l); }]
];
/* webs que se abren por su nombre, y buscar en ellas */
const WEBS = { youtube: 'www.youtube.com', gmail: 'mail.google.com', correo: 'mail.google.com', google: 'www.google.com', maps: 'www.google.com/maps', 'google maps': 'www.google.com/maps', drive: 'drive.google.com', 'google drive': 'drive.google.com', calendar: 'calendar.google.com', 'google calendar': 'calendar.google.com', wikipedia: 'es.wikipedia.org', whatsapp: 'web.whatsapp.com', 'whatsapp web': 'web.whatsapp.com', telegram: 'web.telegram.org', twitch: 'www.twitch.tv', netflix: 'www.netflix.com', amazon: 'www.amazon.es', facebook: 'www.facebook.com', instagram: 'www.instagram.com', twitter: 'x.com', x: 'x.com', spotify: 'open.spotify.com', outlook: 'outlook.live.com', claude: 'claude.ai', chatgpt: 'chatgpt.com', gemini: 'gemini.google.com', notion: 'www.notion.so', marca: 'www.marca.com', aemet: 'www.aemet.es', boe: 'www.boe.es' };
const BUSCA = { google: 'www.google.com/search?q=', internet: 'www.google.com/search?q=', youtube: 'www.youtube.com/results?search_query=', wikipedia: 'es.wikipedia.org/w/index.php?search=', maps: 'www.google.com/maps/search/', 'google maps': 'www.google.com/maps/search/', amazon: 'www.amazon.es/s?k=' };
const web = async u => { await api.orden({ que: 'web', url: 'https://' + u }); };
const SITIO = '(' + Object.keys(WEBS).sort((a, b) => b.length - a.length).join('|') + ')', DONDE = '(' + Object.keys(BUSCA).filter(x => x !== 'internet').sort((a, b) => b.length - a.length).join('|') + ')';
const quitaFin = (real, re) => { const m = re.exec(real); return m ? m[1].trim() : ''; };
YA.push(
  [re('(?:abre|abreme|ve a|entra en|pon)(?: el| la| mi)?(?: (?:web|pagina)(?: de)?)? ' + SITIO), async m => {
    const r = await mandar('/api/pc', { que: 'programa', valor: m[1] }); if (!r.no) return 'Abro ' + r.nombre + '.'; await web(WEBS[m[1]]); return 'Abro ' + m[1][0].toUpperCase() + m[1].slice(1) + '.'; }],
  [re('(?:busca|buscame|pon|ponme) en ' + DONDE + ' (.+)'), async (m, real) => { const q = quitaFin(real, new RegExp('^\\S+ en (?:google maps|\\S+) (.+)$', 'i')) || m[2]; await web(BUSCA[m[1]] + encodeURIComponent(q)); return 'Aquí lo tienes.'; }],
  [re('(?:busca|buscame|pon|ponme) (.+) en ' + DONDE), async (m, real) => { const q = quitaFin(real, /^\S+ (.+) en (?:google maps|\S+)$/i) || m[1]; await web(BUSCA[m[2]] + encodeURIComponent(q)); return 'Aquí lo tienes.'; }]
);
api.antes = l => YA.unshift(...l);
/** Para pulsar y no tener que adivinar qué se le puede pedir. */
const EJEMPLOS = [['Que trabaje solo', ['Encárgate de comparar tres hoteles en Cuenca para el puente', 'Encárgate cada lunes a las 8 de mirar si hay cursos nuevos en el BOE', '¿Cómo van las misiones?', '¿Por qué vas lento?']], ['Tu trabajo', ['¿Qué tengo pendiente?', '¿Dónde estaba la orden de vacaciones?', 'Pon una reunión el jueves a las diez en el calendario', 'Prepara un correo para pedir un presupuesto de pintura', 'Hazme una tabla con los turnos de la semana', 'Redacta un oficio para pedir material de pintura', 'Apunta a Marta, de la oficina de personal, de usted y muy breve']], ['La web de la unidad (conéctala en Ajustes)', ['¿Qué servicio tengo mañana?', '¿Quién está de servicio hoy?', '¿Cuánto debo en la cantina?', '¿Qué vehículos fallan?', '¿Qué me caduca?']],
  ['Tu día', ['Buenos días', '¿Qué tengo mañana?', '¿Va a llover mañana?', 'Recuérdame en diez minutos que llame al taller', 'Estoy libre', 'Noticias', 'Noticias de Defensa']], ['Boletines y saber', ['¿Qué hay hoy en el BOE?', 'Avísame si en el BOE sale policía militar', 'Busca ayudas de vivienda en el BOE', 'Investiga qué ayudas hay para cambiar las ventanas de casa', '¿Qué funciona sin internet?', 'Haz una copia de seguridad']],
  ['En el PC', ['Abre YouTube', 'Busca recetas de lentejas en internet', 'Pon el volumen al 30', 'Baja la página', 'Siguiente pestaña', 'Más zoom', 'Pulsa Aceptar', 'Busca vuelos baratos en YouTube', 'Enséñame paso a paso a poner un índice en Word', 'En Word, usa siempre Arial 12', '¿Cómo está el ordenador?', 'Vigila la carpeta Descargas', 'Maneja el ordenador para abrir el Bloc de notas y escribir la lista de la compra']],
  ['Quién piensa', ['Usa Gemini', 'Alterna entre las tres', 'Trabaja sin internet', 'Aprende mi voz']]];
api.pintarEjemplos = function (d, mandarla) {
  d.innerHTML = EJEMPLOS.map(([t, l]) => '<section class="bloque"><p class="et">' + t + '</p><div class="chips">' + l.map(x => '<button type="button" class="b sec" data-ej>' + esc(x) + '</button>').join('') + '</div></section>').join('') + '<p class="nota">Puedes decirlo con tus palabras. Para un correo, cópialo y pégalo abajo. Los Word, PDF, Excel, PowerPoint, correos y fotos, con el clip o soltándolos en cualquier sitio. Con Ctrl + Alt + espacio me llamas desde otro programa.</p>';
  d.querySelectorAll('[data-ej]').forEach(b => { b.onclick = () => mandarla(b.textContent); });
};
const llano = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[¿?¡!.,;:«»"]/g, '').replace(/\s+/g, ' ').trim();
/** → una promesa con lo que hay que decir ('' si nada), o null si la frase no es de estas. */
api.ya = function (t, movil, yaMirado) {
  if (!pc) return null;
  const real = t.replace(/[¿?¡!]/g, '').replace(/^(?:oye |hola )?(?:ori[oó]n),? /i, '').replace(/[.,\s]+$/, '').replace(/,? por favor$/i, '').trim(), l = llano(real);
  if (!movil && !yaMirado && Date.now() - trasWeb < 9e5 && SIGUE.test(l)) return preguntarWeb(real).then(r => r || api.ya(t, movil, true));
  for (const [r, f] of YA) { const m = r.exec(l); if (m) { const x = f(m, real); if (x !== null) return Promise.resolve(x); } }
  if (!movil && l.length < 300) { const x = CONTROL.ya(real); if (x !== null) return Promise.resolve(x); }
  if (!movil && l.length < 130 && PREGUNTA.test(l)) return preguntarWeb(real);
  return null;
};
/* ---------- pantallas ---------- */
const fila = (t, n, boton) => '<div class="lin"><span style="flex:1;overflow-wrap:anywhere">' + esc(t) + (n ? '<br><small style="color:var(--dim)">' + esc(n) + '</small>' : '') + '</span>' + (boton || '') + '</div>';
/** La torre: recordatorios, resumen de la mañana, vigilancias y rutinas. */
api.pintarTorre = async function (d, aviso) {
  const e = await api.orden({ que: 'estado' }); if (!d.isConnected) return;
  const quita = id => '<button class="b sec mini" data-q="' + id + '">Quitar</button>', r = e.avisos.find(a => a.accion === 'resumen'), h = r ? new Date(r.cuando * 1000).toTimeString().slice(0, 5) : '';
  d.innerHTML = '<section class="bloque"><p class="et">Recordatorios</p>' + (e.avisos.filter(a => !a.accion).map(a => fila(a.texto, a.dicho, quita(a.id))).join('') || '<p class="nota">Ninguno. Dime «recuérdame mañana a las nueve que llame al taller».</p>') +
    '<form class="mem-b" data-f="avisar" style="margin:12px 0 0"><input class="cj" aria-label="Nuevo recordatorio" placeholder="En diez minutos, sacar la ropa"><button class="b azul">Añadir</button></form></section>' +
    '<section class="bloque"><label class="casilla" style="margin-top:0"><input type="checkbox" id="rm"' + (r ? ' checked' : '') + '><span>Contarme cada mañana el tiempo, el calendario, los recordatorios y los titulares</span></label><label class="et" for="rh">A qué hora</label><input class="cj" id="rh" type="time" style="max-width:150px" value="' + (h || '08:00') + '"></section>' +
    '<section class="bloque"><p class="et">Lo que vigilo</p>' + (e.vigias.map(v => fila(v.donde + (v.si ? ': «' + v.si + '»' : ''), v.fallo || (v.vista ? 'Mirado el ' + v.vista : 'Lo miro enseguida'), quita(v.id))).join('') || '<p class="nota">Nada. Puedo mirar una página web cada media hora, o una carpeta, y avisarte cuando cambie.</p>') +
    '<form class="mem-b" data-f="vigilar" style="margin:12px 0 0"><input class="cj" aria-label="Página o carpeta" placeholder="https://… o la carpeta Descargas"><button class="b azul">Vigilar</button></form></section>' +
    '<section class="bloque"><p class="et">Rutinas</p>' + (Object.keys(api.rutinas).map(k => fila(k, api.rutinas[k].join(' · '), '<button class="b sec mini" data-ru="' + esc(k) + '">Hacer</button><button class="b sec mini" data-rq="' + esc(k) + '">Quitar</button>')).join('') || '<p class="nota">Ninguna. Dime «crea la rutina trabajo: abre Word, pon el volumen al 20».</p>') + '</section><p class="nota">Aviso mientras Orión está abierto. Si lo cierras, te digo al abrirlo lo que se haya pasado.</p>';
  const otra = () => api.pintarTorre(d, aviso), prueba = f => f().then(t => { if (t) aviso(t); return otra(); }).catch(x => aviso(x.message, true));
  d.querySelectorAll('[data-q]').forEach(b => { b.onclick = () => prueba(async () => { await api.orden({ que: 'quitar', id: b.dataset.q }); }); });
  d.querySelectorAll('[data-ru]').forEach(b => { b.onclick = () => api.correr(api.rutinas[b.dataset.ru]); }); d.querySelectorAll('[data-rq]').forEach(b => { b.onclick = () => { delete api.rutinas[b.dataset.rq]; api.guardar(); otra(); }; });
  d.querySelector('[data-f=avisar]').onsubmit = x => { x.preventDefault(); const v = x.target.querySelector('input').value.trim(); if (v) prueba(async () => 'Te aviso ' + (await api.orden({ que: 'avisar', frase: v })).dicho + '.'); };
  d.querySelector('[data-f=vigilar]').onsubmit = x => { x.preventDefault(); const v = x.target.querySelector('input').value.trim(); if (v) prueba(() => vigilar('vigila ' + (/^\S+\.\S+/.test(v) || /carpeta/i.test(v) ? v : 'la carpeta ' + v))); };
  const res = () => prueba(async () => { const si = d.querySelector('#rm').checked; await api.orden({ que: 'hora_resumen', hora: si ? d.querySelector('#rh').value || '08:00' : '' }); return si ? 'Te lo contaré cada mañana.' : 'Ya no te lo cuento.'; });
  d.querySelector('#rm').onchange = res; d.querySelector('#rh').onchange = () => { if (d.querySelector('#rm').checked) res(); };
};
const CON = [
  ['web', 'La web de la unidad', '', 'Con tu usuario y tu contraseña de la web. Solo leo, nunca cambio nada. Pregúntame «¿qué servicio tengo mañana?», «¿quién está de puerta el viernes?», «¿cuánto debo en la cantina?» o «¿qué vehículos fallan?». Contesto yo en este PC: los nombres no van a ninguna IA de internet ni al móvil. La contraseña no la guardo.'],
  ['calendario', 'Calendario', 'Dirección secreta en formato iCal', 'En Google Calendar, desde el ordenador: Ajustes, tu calendario, «Integrar el calendario», y copia la «Dirección secreta en formato iCal». Solo lo leo. No se manda a ninguna IA.'],
  ['tiempo', 'El tiempo', 'Tu ciudad', 'Lo da Open-Meteo. Solo le llega dónde está esa ciudad.'],
  ['noticias', 'Noticias', 'Dirección RSS del periódico', 'Sin poner nada uso la portada de El Mundo. Vale cualquier periódico que tenga RSS.'],
  ['telegram', 'Telegram, para hablarme desde el móvil', 'Clave de tu bot', 'En Telegram habla con @BotFather, escríbele /newbot, sigue los pasos y pega aquí la clave. Desde el móvil puedes preguntar, escribiendo o con notas de voz, buscar en internet y en el BOE, poner recordatorios y recibir los avisos, con Orión abierto en el PC. No maneja el ordenador ni lee carpetas privadas.'],
  ['notion', 'Notion', 'Clave de la integración', 'En notion.so/my-integrations crea una integración, comparte con ella las páginas que quieras y pega aquí su clave. Copio las páginas en la memoria, en una carpeta privada.']
];
/** Apartado de Ajustes: conexiones y la voz de la persona. */
api.pintarConexiones = async function (d, aviso) {
  const e = await api.orden({ que: 'estado' }), c = e.conexiones, tg = c.telegram; if (!d.isConnected) return;
  const puesto = { web: c.web, calendario: c.calendario && 'Conectado', tiempo: c.tiempo, noticias: c.noticias, notion: c.notion && 'Conectado', telegram: tg.bot && (tg.unido ? 'Unido a @' + tg.bot : 'Falta unir tu móvil: abre @' + tg.bot + ' en Telegram y mándale este número: ' + tg.codigo) + (tg.fallo ? '. ' + tg.fallo : '') };
  d.innerHTML = '<section class="bloque"><p class="et">Conexiones</p>' + CON.map(x => '<details data-con="' + x[0] + '"' + (x[0] === 'telegram' && tg.codigo ? ' open' : '') + '><summary><b>' + x[1] + '</b>' + (puesto[x[0]] ? ': ' + esc(x[0] === 'telegram' && tg.codigo ? 'falta un paso' : puesto[x[0]]) : '') + '</summary><p class="nota">' + x[3] + '</p>' +
      (puesto[x[0]] ? '<p>' + esc(puesto[x[0]]) + '</p><div class="acciones">' + (x[0] === 'notion' ? '<button class="b azul" data-trae>Copiar las páginas</button>' : '') + (x[0] === 'telegram' && tg.codigo ? '<button class="b azul" data-mira>Ya lo he mandado</button>' : '') + '<button class="b sec" data-des>Desconectar</button></div>' : x[0] === 'web' ? '<form style="margin:10px 0"><input class="cj" name="usuario" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Usuario de la web" placeholder="Usuario"><input class="cj" name="clave" type="password" autocomplete="off" aria-label="Contraseña de la web" placeholder="Contraseña" style="margin:8px 0"><button class="b azul">Conectar</button></form>' : '<form class="mem-b" style="margin:10px 0"><input class="cj" autocomplete="off" spellcheck="false"' + (/Clave|secreta/.test(x[2]) ? ' type="password"' : '') + ' aria-label="' + x[2] + '" placeholder="' + x[2] + '"><button class="b azul">Conectar</button></form>') + '</details>').join('') +
    '<details><summary><b>Google Drive, OneDrive o Dropbox</b></summary><p class="nota">Instala su programa oficial en este PC. Crea una carpeta normal de Windows con tus archivos: añádela aquí debajo, en «Carpetas que puede usar», y los busco y los leo como los demás.</p></details></section>' +
    '<section class="bloque"><p class="et">Tu voz</p><p style="margin:0">' + (e.voz ? 'La conozco. Con «Escuchar siempre» encendido, solo te hago caso a ti.' : 'Todavía no la conozco: con «Escuchar siempre» encendido hago caso a cualquiera que diga mi nombre.') + '</p><p class="nota">Guardo un resumen de tu voz, no el sonido, y no sale de este PC. Filtra a otros, pero no es una contraseña: una grabación podría engañarme.</p><div class="acciones"><button class="b azul" data-voz>' + (e.voz ? 'Enseñármela otra vez' : 'Enseñarme tu voz') + '</button>' + (e.voz ? '<button class="b sec" data-olvida>Olvidarla</button>' : '') + '</div></section>';
  const otra = () => api.pintarConexiones(d, aviso), prueba = (b, f) => { b.disabled = true; return f().then(t => { if (t) aviso(t); return otra(); }).catch(x => { b.disabled = false; aviso(x.message, true); }); };
  d.querySelectorAll('[data-con]').forEach(x => {
    const k = x.dataset.con, f = x.querySelector('form'), q = x.querySelector('[data-des]'), n = x.querySelector('[data-trae]'), m = x.querySelector('[data-mira]');
    if (f && k === 'web') f.onsubmit = z => { z.preventDefault(); const u = f.usuario.value.trim(), c = f.clave.value; if (u && c) prueba(f.querySelector('button'), async () => { await api.orden({ que: 'conectar', cual: k, usuario: u, clave: c }); f.clave.value = ''; return 'Conectada.'; }); };
    else if (f) f.onsubmit = z => { z.preventDefault(); const v = f.querySelector('input').value.trim(); if (v) prueba(f.querySelector('button'), async () => { await api.orden({ que: 'conectar', cual: k, valor: v }); return k === 'telegram' ? '' : 'Conectado.'; }); };
    if (q) q.onclick = () => prueba(q, async () => { await api.orden({ que: 'desconectar', cual: k }); return 'Desconectado.'; });
    if (n) n.onclick = () => prueba(n, async () => 'Páginas copiadas en la memoria: ' + (await api.orden({ que: 'notion' })).paginas + '.'); if (m) m.onclick = otra;
  });
  d.querySelector('[data-voz]').onclick = () => api.ensenarVoz(otra); const o = d.querySelector('[data-olvida]'); if (o) o.onclick = () => prueba(o, async () => { await api.orden({ que: 'olvidar_voz' }); return 'Olvidada.'; });
};
return api;
})();
