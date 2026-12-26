/* Repaso de lo que entra y sale. No sustituye a leerlo: no reconoce todos los nombres. */
window.REVISION = (function () {
'use strict';
const MARCA = /\[\[[A-Z]+(?:_[A-Z]+)*_\d+\]\]/g;
const GRADOS = 'general|coronel|teniente coronel|comandante|capit[áa]n|teniente|alf[ée]rez|subteniente|brigada|sargento(?: primero| 1º)?|cabo(?: primero| mayor| 1º)?|soldado';
const REGLAS = [
  ['DNI o NIE', /\b(?:\d{1,2}\.?\d{3}\.?\d{3}|[XYZ][ -]?\d{7})[ -]?[A-Z]\b/gi],
  ['Correo', /[\w.+-]+@[\w-]+\.[\w.-]+/g],
  ['Teléfono', /(?<![\w.])(?:(?:\+|00)34[ .-]?)?[6-9]\d{2}(?:[ .-]?\d{3}[ .-]?\d{3}|(?:[ .-]?\d{2}){3})(?![\w])/g],
  ['Matrícula', /\b(?:\d{4}[ -]?[BCDFGHJKLMNPRSTVWXYZ]{3}|(?:ET|EA|FN|PGC)[ -]?\d{4,6})\b/g],
  ['Cuenta bancaria', /\bES\d{2}(?:[ -]?\d{4}){5}\b/gi],
  ['Posible nombre', new RegExp('(?<![\\wáéíóúñ])(?:' + GRADOS + '|don|doña|d\\.|dña\\.)\\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ]+(?:\\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ]+)*', 'g')],
  ['Posible nombre', /(?<![\wáéíóúñÁÉÍÓÚÑ])[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?: (?:de |del |de la )?[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){1,3}/g]
];
const NORMALES = /^(Estado Mayor|Policía Militar|Fuerzas Armadas|Ejército de Tierra|Control de Accesos|Gestión de Servicios)$/;
/** Lo que parece un dato real y se ha quedado sin tapar. */
function sospechas(texto) {
  const limpio = texto.replace(MARCA, m => ' '.repeat(m.length)), vistas = new Map();
  for (const [que, re] of REGLAS) for (const m of limpio.matchAll(re)) {
    const v = m[0].trim();
    if (!NORMALES.test(v) && ![...vistas.keys()].some(k => k.includes(v))) vistas.set(v, que);
  }
  return [...vistas].map(([texto, que]) => ({ que, texto }));
}
/** Cambia por [dato tapado] lo que parece un dato real. Para lo que se lee en la pantalla del ordenador. */
const DE_PROGRAMA = /^(?:(?:Text|Editor|Google|Chrome|Drive|Docs|Sheets|Microsoft|Edge|Word|Excel|Outlook|Office|Windows|Explorer|File|Mozilla|Firefox|Libre|Writer|Calc|Bloc|Notas|Explorador|Archivos|Panel|Control|Barra|Herramientas|Estado|Direcciones|Desplazamiento|Tareas|Libro|Hoja|Documento|Nuevo|Nueva|Guardar|Como|Abrir|Cerrar|Buscar|Pestaña|Ventana|Menú|Inicio|Insertar|Archivo|Configuración|Ajustes|Descargas|Documentos|Imágenes|Escritorio|Este|Equipo|de|del|la)(?: |$))+$/;
function tapar(t) {
  if (!t) return t;
  for (const s of sospechas(t).filter(x => !DE_PROGRAMA.test(x.texto)).sort((a, b) => b.texto.length - a.texto.length)) t = t.split(s.texto).join('[dato tapado]');
  return t;
}
/** Lo dictado llega sin mayúsculas y con los números en letra: se busca de otra forma. */
const CIFRA = '(?:cero|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieci\\S+|veint\\S+|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|\\S+cientos|quinientos|mil|\\d+)';
const VOZ_REGLAS = [
  ['Posible nombre', new RegExp('(?<![\\wáéíóúñ])(?:(?:' + GRADOS + '|don|doña|señor|señora)|(?:se llama|me llamo))\\s+(?!(?:de|del|que|y|o|a|en|el|la|lo|los|las|al|con|para|por|es|está|no|se|un|una|primero|mayor|jefe)(?![\\wáéíóúñ]))[a-záéíóúñ]{3,}', 'gi')],
  ['Número largo', new RegExp('(?<![\\wáéíóúñ])' + CIFRA + '(?:\\s+(?:y\\s+)?' + CIFRA + '){3,}', 'gi')]
];
function sospechasVoz(t) { return sospechas(t).concat(VOZ_REGLAS.flatMap(([que, re]) => (t.replace(/en general/gi, '').match(re) || []).map(texto => ({ que, texto })))); }
const marcas = t => new Set(t.match(MARCA) || []);
/** Arregla las marcas conocidas que la IA ha escrito con otros corchetes o con «\_». */
function arreglar(texto, buenas) {
  return texto.replace(/\[{1,3}\s*([A-Z][A-Z_\\]*\d+)\s*\]{1,3}/g, (todo, x) => { const m = '[[' + x.replace(/\\/g, '') + ']]'; return buenas.has(m) ? m : todo; });
}
/** Compara las marcas del encargo con las del resultado. */
function comparar(a, despues) {
  const d = marcas(despues);
  // Lo que casi es una marca pero no lo es: el otro programa no la reconocería
  const rotas = (despues.replace(MARCA, '').match(/\[+[^\[\]\n]{1,40}\]+/g) || []).filter(x => /[A-Z]{2,}.*\d/.test(x));
  return { faltan: [...a].filter(x => !d.has(x)), nuevas: [...d].filter(x => !a.has(x)).concat([...new Set(rotas)]) };
}
return { MARCA, tapar, sospechas, sospechasVoz, marcas, arreglar, comparar };
})();
