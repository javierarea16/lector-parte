/* El filtro de datos privados. Antes de que un texto salga a internet cambia cada dato por una marca, [[PERSONA_1]], y al volver la respuesta pone el dato de verdad.
   Todo pasa aquí, en el equipo: qué hay detrás de cada marca no se envía ni se guarda. Mismas marcas y casi las mismas reglas que el filtro de Gestión de servicios IA.
   No lo reconoce todo: apodos, nombres raros o algo confidencial por lo que cuenta se le pueden escapar. */
window.TAPAR = (function () {
'use strict';
const MARCA = /\[\[([A-Z]+(?:_[A-Z]+)*_\d+)\]\]/g, llano = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), limpio = s => llano(s).replace(/[\s.,\-]+/g, ' ').trim();
const L = 'A-Za-zÁÉÍÓÚÜÑáéíóúüñ', MAY = '(?:[A-ZÁÉÍÓÚÑ][a-záéíóúüñ]+|[A-ZÁÉÍÓÚÑ]{3,})', NO = '(?<![' + L + '0-9])', SI = '(?![' + L + '0-9])';
const REGLAS = [
  ['CORREO', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ['CUENTA', /\bES\d{2}(?:[ -]?\d{4}){5}\b/gi], ['CUENTA', /\b\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{4}\b/g],
  ['DNI', /\b(?:\d{8}|\d{1,2}\.\d{3}\.\d{3})[ -]?[A-Za-z]\b|\b[XYZ][ -]?\d{7}[ -]?[A-Z]\b/g],
  ['TELEFONO', /(?<![\d/.])(?:(?:\+|00)34[ .-]?)?[6789]\d{2}[ .-]?(?:\d{3}[ .-]?\d{3}|\d{2}[ .-]?\d{2}[ .-]?\d{2})(?![\d/])/g],
  ['MATRICULA', /\bE\.?T\.?[ -]?\d{4,6}(?:[ -]?[A-Z]{1,2})?\b/g], ['MATRICULA', /\b\d{4}[ -]?[BCDFGHJKLMNPRSTVWXYZ]{3}\b/g], ['MATRICULA', /\b(?:EA|FN|PGC)[ -]?\d{4,6}\b/g],
  ['DIRECCION', new RegExp(NO + '(?:[Cc]/|[Cc]alle|[Aa]venida|[Aa]vda\\.?|[Pp]laza|[Pp]za\\.?|[Rr][úu]a|[Pp]aseo|[Cc]arretera|[Cc]amino) ?(?:(?:de|del|la|las|los|el|da|do) )*[A-ZÁÉÍÓÚÑ][' + L + ']*(?: (?:(?:de|del|la|las|los|da|do) )*[A-ZÁÉÍÓÚÑ][' + L + ']*){0,4}(?:,? ?(?:n[ºo°]\\.? ?|número )?\\d{1,4})?(?:,? ?\\d{1,2}[ºª°](?: ?[A-Za-z](?![' + L + ']))?)?', 'g')],
  ['LUGAR', /-?\d{1,2}[.,]\d{4,}[°º]?\s*[NS]?\s*[,;]\s*-?\d{1,3}[.,]\d{4,}[°º]?\s*[EWO]?/g],
  ['FECHA', /(?<=(?:nacid[oa] el|nacimiento:?|F\. nac\.:) )\d{1,2}(?:[/.-]\d{1,2}[/.-]\d{2,4}| de [a-z]+ (?:de|del) \d{4})/gi],
  ['SERIE', /(?<=(?:n\/s|s\/n|n[ºo] de serie|número de serie):? )[A-Z0-9][A-Z0-9./-]*[A-Z0-9]/gi]
];
const TRATO = new RegExp(NO + '(?:[Ss]r\\.?|[Ss]ra\\.?|[Ss]eñora?|[Dd]\\.|[Dd]ña\\.?|[Dd]on|[Dd]oña|[Ss]oldado|[Cc]abo(?: [Pp]rimero| 1[º°]| [Mm]ayor)?|[Ss]argento(?: [Pp]rimero| 1[º°])?|[Ss]gto\\.?|[Bb]rigada|[Ss]ubteniente|[Ss]tte\\.?|[Aa]lférez|[Tt]eniente(?: [Cc]oronel)?|[Tt]te\\.?|[Cc]apitán|[Cc]ap\\.|[Cc]omandante|[Cc]te\\.?|[Cc]oronel|[Gg]eneral) (' + MAY + '(?: (?:de |del |de la |de los |y )?' + MAY + '){0,3})', 'g');
const PROPIO = new RegExp(NO + '(' + MAY + ')((?: (?:de |del |de la |de los )?' + MAY + '){1,3})' + SI, 'g');
const PILA = new Set(('antonio jose manuel francisco juan david javier jesus daniel carlos miguel alejandro rafael pedro pablo angel sergio fernando luis alberto alvaro adrian diego raul ivan ruben enrique ramon vicente andres joaquin santiago victor eduardo roberto jaime mario ignacio alfonso salvador ricardo marcos jordi emilio julian guillermo gabriel tomas agustin martin iker hugo mateo lucas leo nicolas samuel felix gonzalo hector oscar cristian ismael xavier brais anxo xoan breixo uxio roi iago borja aitor unai jonathan jorge rodrigo cesar ernesto felipe german gregorio ' +
  'maria carmen ana isabel laura cristina marta dolores lucia pilar elena sara paula raquel rosa rosalia teresa beatriz nuria silvia patricia irene andrea rocio monica alba angela sonia sandra alicia susana marina yolanda natalia eva noelia claudia nerea iria antia sabela uxia noa carla sofia julia ines clara lorena veronica miriam esther olga vanesa tamara rebeca diana gloria consuelo mercedes carolina').split(' '));
const SITIOS = /^(?:santiago de compostela|san |santa |virgen )/;
const CORRIENTE = new Set('estado mayor policia militar puerta seguridad general lunes martes miercoles jueves viernes sabado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre documento informe parte servicio seccion jefe base brigada san santa santo orion del los las real sol paz mar'.split(' '));
const TIPOS = { PERSONA: 'Persona', DNI: 'DNI', TELEFONO: 'Teléfono', CORREO: 'Correo', DIRECCION: 'Dirección', FECHA: 'Fecha de nacimiento', MATRICULA: 'Matrícula', SERIE: 'Nº de serie', CUENTA: 'Cuenta', LUGAR: 'Lugar', OTRO: 'Otro' };
let mapa = {}, claves = {}, no = new Set(), siempre = [], gente = [];
const api = { TIPOS };
/** Preguntas que están fuera ahora mismo: mientras haya alguna no se olvidan las marcas, o volvería sin sus datos. */
api.fuera = 0;
api.nuevo = () => { if (!api.fuera) { mapa = {}; claves = {}; } no = new Set(); };
/** Lo que se sabe de antemano: los contactos y lo que la persona ha pedido ocultar siempre. */
api.conoce = (contactos, ocultar) => {
  siempre = (ocultar || []).filter(x => limpio(x).length > 1);
  if (contactos) gente = [...new Set(contactos.map(c => c.nombre).filter(n => limpio(n).length > 2))].sort((a, b) => b.length - a.length);
};
const persona = t => {                                 // «Figueroa» y «Ana Figueroa» son la misma marca
  const n = limpio(t);
  for (const k of Object.keys(claves)) if (k.startsWith('PERSONA=')) { const o = k.slice(8); if ((' ' + n + ' ').includes(' ' + o + ' ') || (' ' + o + ' ').includes(' ' + n + ' ')) return 'PERSONA=' + o; }
  return 'PERSONA=' + n;
};
function marca(tipo, real) {
  real = real.replace(/\s+/g, ' ').trim(); const k = tipo === 'PERSONA' ? persona(real) : tipo + '=' + llano(real).replace(/[\s.\-]/g, '');
  let m = claves[k];
  if (!m) { m = claves[k] = tipo + '_' + (1 + Math.max(0, ...Object.keys(mapa).filter(x => x.replace(/_\d+$/, '') === tipo).map(x => +x.match(/\d+$/)[0]))); mapa[m] = real; }
  else if (tipo === 'PERSONA' && real.length > mapa[m].length) mapa[m] = real;
  return '[[' + m + ']]';
}
const entre = (t, f) => { let out = '', i = 0; for (const m of t.matchAll(MARCA)) { out += f(t.slice(i, m.index)) + m[0]; i = m.index + m[0].length; } return out + f(t.slice(i)); };
const suelta = r => new RegExp(NO + limpio(r).split(' ').map(p => p.replace(/[^a-z0-9]/g, '\\$&')).join('[\\s.,\\-]+') + SI, 'g');
/** Busca en el texto sin tildes ni mayúsculas, y corta en el original. */
function cambia(x, re, tipo, vale) {
  const l = [...x].map(c => c.length > 1 ? '  ' : llano(c).slice(0, 1) || c).join('');   // mismo largo que el original, también con emojis
  let out = '', i = 0; for (const m of l.matchAll(re)) { const o = x.slice(m.index, m.index + m[0].length); if (vale && !vale(o)) continue; out += x.slice(i, m.index) + marca(tipo, o); i = m.index + m[0].length; } return out + x.slice(i);
}
/** «Salida de Ana Figueroa»: el nombre no siempre es la primera palabra con mayúscula → dónde empieza, o -1. */
const LLEVA = /^(?:hospital|clinica|calle|avenida|avda|plaza|paseo|colegio|instituto|universidad|parque|centro|cuartel|acuartelamiento|base|fundacion|premio|teatro|estadio)$/;
function nombreEn(m, a) {
  if (PILA.has(limpio(a))) return 0; if (LLEVA.test(limpio(a))) return -1;
  for (const w of m.matchAll(/ (?:(?:de |del |de la |de los )?)(\S+)(?= \S)/g)) if (PILA.has(limpio(w[1]))) return w.index + w[0].length - w[1].length;
  return -1;
}
const libre = d => !no.has(limpio(d));
/** Texto → texto con marcas. Se puede repetir sobre un texto ya limpio. */
api.limpiar = function (t) {
  if (!t) return t;
  if ([...t.matchAll(MARCA)].some(m => mapa[m[1]])) { const n = no; api.nuevo(); no = n; }                         // el texto trae marcas de otro programa con el mismo número: se empieza otra cuenta
  for (const m of t.matchAll(MARCA)) mapa[m[1]] = m[0];
  for (const s of siempre) if (libre(s)) t = entre(t, x => cambia(x, suelta(s), 'OTRO'));
  for (const [tipo, re] of REGLAS) t = entre(t, x => x.replace(re, m => libre(m) && m.trim() ? marca(tipo, m) + (m.match(/\s+$/) || [''])[0] : m));
  for (const g of gente) if (libre(g)) t = entre(t, x => cambia(x, suelta(g), 'PERSONA', o => / /.test(o.trim()) || o[0] !== o[0].toLowerCase()));
  t = entre(t, x => x.replace(TRATO, (m, n) => libre(n) && !CORRIENTE.has(limpio(n.split(' ')[0])) ? m.slice(0, m.length - n.length) + marca('PERSONA', n) : m));
  t = entre(t, x => x.replace(PROPIO, (m, a) => { const i = nombreEn(m, a), n = m.slice(i); return i >= 0 && !SITIOS.test(llano(n)) && libre(n) ? m.slice(0, i) + marca('PERSONA', n) : m; }));
  // un nombre descubierto en una frase se quita también en las demás, aunque vaya solo
  for (const k of Object.keys(claves)) if (k.startsWith('PERSONA=')) for (const w of [k.slice(8), ...k.slice(8).split(' ').filter(w => w.length > 2 && !CORRIENTE.has(w))]) if (libre(w)) t = entre(t, x => cambia(x, suelta(w), 'PERSONA', o => o[0] !== o[0].toLowerCase()));
  for (const m of Object.keys(mapa)) if (mapa[m] === '[[' + m + ']]') delete mapa[m];
  return t;
};
/** Respuesta con marcas → con los datos. enJSON: el texto es JSON, y un dato con comillas no puede romperlo. La IA a veces pierde un corchete. */
api.poner = (t, enJSON) => !t ? t : t.replace(/\[{1,2}\s?([A-Z]+(?:\\?_[A-Z]+)*\\{0,2}_\d+)\s?\]{1,2}/g, (todo, m) => { const v = mapa[m.replace(/\\/g, '')]; return v === undefined ? todo : enJSON ? JSON.stringify(v).slice(1, -1) : v; });
/** Los datos privados que hay en un texto y sobre los que la persona no ha decidido → [{ tipo, texto }] */
api.hallar = t => { const r = api.limpiar(t), l = new Map(); for (const m of r.matchAll(MARCA)) if (mapa[m[1]]) l.set(m[1], { tipo: m[1].replace(/_\d+$/, ''), texto: mapa[m[1]] }); return [...l.values()]; };
/** La persona dice que eso puede salir. */
api.permitir = d => { no.add(limpio(d)); for (const k of Object.keys(claves)) if (limpio(mapa[claves[k]] || '') === limpio(d)) { delete mapa[claves[k]]; delete claves[k]; } };
api.ocultar = d => { no.delete(limpio(d)); };
api.permitido = d => no.has(limpio(d));
return api;
})();
