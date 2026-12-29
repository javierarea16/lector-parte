/* Dónde puede mirar Orión cuando no está en el PC (la página, en el móvil): el BOE, la Wikipedia y el tiempo, directos y sin pasar por nadie más.
   Internet en general lo busca Google con la clave de la persona (app.js, traeInternet). En el programa de Windows esto no se usa: allí mira pc/. */
window.MOVIL = (function () {
'use strict';
const llano = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), lista = x => x == null ? [] : Array.isArray(x) ? x : [x], z = n => String(n).padStart(2, '0');
const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'], MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const VACIAS = /^(?:boe|boletin|oficial|estado|para|sobre|que|los|las|del|una|unos|unas|con|por|hay|sale|salido|busca|buscar|ultimos|dias|hoy|nuevo|nueva|nuevos|nuevas)$/;
const api = { pausa: 700 }, vistos = {};
async function trae(u, plazo) {
  const c = new AbortController(), r = setTimeout(() => c.abort(), plazo || 12000);
  try { const x = await fetch(u, { signal: c.signal, headers: { Accept: 'application/json' }, referrerPolicy: 'no-referrer' }); if (x.status === 404) return null; if (!x.ok) throw new Error('error ' + x.status); return await x.json(); } finally { clearTimeout(r); }
}
/** El sumario de un día → [{id, depto, epigrafe, titulo}], o null si ese día no hubo. Donde solo hay uno, el BOE pone un objeto suelto. */
api.desmonta = function (j) {
  const s = j && j.data && j.data.sumario; if (!s) return null; const out = [];
  const baja = (n, dep, epi) => {
    for (const i of lista(n.item)) if (i && i.identificador) out.push({ id: i.identificador, depto: dep, epigrafe: epi, titulo: String(i.titulo || '').replace(/\s+/g, ' ').trim() });
    for (const e of lista(n.epigrafe)) baja(e, dep, e.nombre || epi);
    for (const t of lista(n.texto)) if (t && typeof t === 'object') baja(t, dep, epi);
  };
  for (const d of lista(s.diario)) for (const x of lista(d.seccion)) { baja(x, '', ''); for (const p of lista(x.departamento)) baja(p, p.nombre || '', ''); }
  return out;
};
async function dia(d) {
  const k = '' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()); if (k in vistos) return vistos[k];
  const l = api.desmonta(await trae('https://www.boe.es/datosabiertos/api/boe/sumario/' + k)); if (l || d.toDateString() !== new Date().toDateString()) vistos[k] = l; return l;
}
const dicho = d => d.getDate() + ' de ' + MESES[d.getMonth()], atras = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
/** «hoy», «el lunes», «3 de marzo» → fecha, o null si son palabras. */
api.fecha = function (q) {
  const l = llano(q).replace(/\b(?:boe|boletin|oficial|estado|del|de la|el|que|hay|trae|en|dia)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (!l || l === 'hoy' || l === 'de hoy') return atras(0); if (/^(?:de )?ayer$/.test(l)) return atras(1); if (/^(?:de )?anteayer$/.test(l)) return atras(2);
  const s = DIAS.indexOf(l.replace(/^de /, '')); if (s >= 0) return atras((new Date().getDay() - s + 7) % 7);
  const m = /^(?:de )?(\d{1,2}) de ([a-z]+)(?: (?:de )?(\d{4}))?$/.exec(l); if (!m || MESES.indexOf(m[2]) < 0) return null;
  const d = new Date(m[3] ? +m[3] : new Date().getFullYear(), MESES.indexOf(m[2]), +m[1], 12); if (!m[3] && d > Date.now() + 864e5) d.setFullYear(d.getFullYear() - 1); return d;
};
const web = id => 'https://www.boe.es/diario_boe/txt.php?id=' + id, linea = x => '- ' + [x.depto, x.epigrafe].filter(Boolean).join(', ') + ': ' + x.titulo + ' (' + x.id + ')';
async function boe(q) {
  let d = api.fecha(q);
  if (d) {
    let l = await dia(d), nota = ''; if (!l) { const pide = d; for (let i = 1; i < 4 && !l; i++) { d = new Date(pide); d.setDate(d.getDate() - i); await new Promise(r => setTimeout(r, api.pausa)); l = await dia(d); } nota = 'El ' + dicho(pide) + ' no hay BOE publicado. Este es el anterior.\n'; }
    if (!l) return { di: 'No encuentro el BOE de ese día.' };
    const def = l.filter(x => /DEFENSA/i.test(x.depto)), otros = l.filter(x => !def.includes(x)), u = 'https://www.boe.es/boe/dias/' + d.getFullYear() + '/' + z(d.getMonth() + 1) + '/' + z(d.getDate()) + '/';
    return { trozos: [{ clave: 'boe' + u, titulo: 'BOE del ' + dicho(d) + ', sumario', de: 'BOE del ' + dicho(d), texto: nota + l.length + ' anuncios.\nDE DEFENSA, ' + def.length + ':\n' + (def.map(linea).join('\n').slice(0, 7000) || 'ninguno') + '\nDE LOS DEMÁS:\n' + otros.map(linea).join('\n').slice(0, 9000), enlaces: [['BOE del ' + dicho(d), u]] }] };
  }
  const pal = llano(q).split(/[^a-z0-9ñ]+/).filter(p => p.length > 2 && !VACIAS.test(p)).map(p => p.length > 6 ? p.slice(0, -2) : p.length > 4 ? p.slice(0, -1) : p); if (!pal.length) return { di: 'Dime qué busco en el BOE.' };
  const sale = []; let mirados = 0, fallo = null;
  for (let i = 0; i < 7 && mirados < 5; i++) {
    const f = atras(i); if (!f.getDay()) continue; if (mirados) await new Promise(r => setTimeout(r, api.pausa));
    try { const l = await dia(f); mirados++; for (const x of l || []) { const t = llano(x.depto + ' ' + x.epigrafe + ' ' + x.titulo), n = pal.filter(p => t.includes(p)).length; if (n >= Math.max(1, Math.ceil(pal.length * .7))) sale.push({ ...x, n, d: dicho(f) }); } } catch (e) { fallo = e; break; }
  }
  if (!mirados) throw fallo || new Error('sin BOE');
  sale.sort((a, b) => b.n - a.n);
  return sale.length ? { trozos: sale.slice(0, 12).map(x => ({ clave: x.id, titulo: 'BOE del ' + x.d, de: 'BOE del ' + x.d, texto: linea(x), enlaces: [['BOE del ' + x.d + ', ' + x.id, web(x.id)]] })) } : { di: 'En los títulos del BOE de los últimos ' + mirados + ' días no sale. Para algo más antiguo, busca en internet.' };
}
async function wikipedia(q) {
  const j = await trae('https://es.wikipedia.org/w/api.php?origin=*&format=json&action=query&generator=search&gsrlimit=3&prop=extracts&explaintext=1&exlimit=3&exintro=1&gsrsearch=' + encodeURIComponent(q.slice(0, 200)));
  const l = Object.values((j && j.query && j.query.pages) || {}).sort((a, b) => a.index - b.index).filter(x => x.extract); if (!l.length) return { di: 'En la Wikipedia no sale nada.' };
  return { trozos: l.map(x => ({ clave: 'w' + x.pageid, titulo: 'Wikipedia / ' + x.title, de: '«' + x.title + '», en la Wikipedia', texto: x.extract.slice(0, 5000), enlaces: [[x.title + ', Wikipedia', 'https://es.wikipedia.org/wiki/' + encodeURIComponent(x.title.replace(/ /g, '_'))]] })) };
}
async function tiempo(x) {
  const c = String(x.ciudad || '').trim() || x.buscar.replace(/\b(?:hoy|mañana|pasado|el tiempo|en|para|este|fin de semana|(?:el )?(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo))\b/gi, ' ').trim(); if (!c) return { di: 'Hace falta saber de qué ciudad. Pregúntaselo.' };
  const g = ((await trae('https://geocoding-api.open-meteo.com/v1/search?language=es&count=10&name=' + encodeURIComponent(c)) || {}).results || []), s = g.find(y => y.country_code === 'ES') || g[0]; if (!s) return { di: 'No encuentro esa ciudad.' };
  const d = (await trae('https://api.open-meteo.com/v1/forecast?timezone=auto&forecast_days=7&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_gusts_10m_max&latitude=' + s.latitude + '&longitude=' + s.longitude)).daily;
  return { trozos: [{ clave: 't' + s.id, titulo: 'Previsión en ' + s.name + (s.admin1 ? ', ' + s.admin1 : ''), de: '', texto: d.time.map((t, i) => { const f = new Date(t + 'T12:00'); return DIAS[f.getDay()] + ' ' + dicho(f) + ': de ' + Math.round(d.temperature_2m_min[i]) + ' a ' + Math.round(d.temperature_2m_max[i]) + ' grados, lluvia ' + d.precipitation_probability_max[i] + ' %, ' + d.precipitation_sum[i] + ' mm, rachas de ' + Math.round(d.wind_gusts_10m_max[i]) + ' km/h'; }).join('\n') }] };
}
api.sitios = {
  boe: 'el Boletín Oficial del Estado: sus títulos de los últimos días. En "buscar", «hoy», «ayer» o un día para ver qué trae, o palabras clave sueltas. Para leer un anuncio entero o algo antiguo, usa internet',
  wikipedia: 'historia, biografías, geografía, ciencia, conceptos', tiempo: 'la previsión de los próximos siete días. Añade "ciudad"; si no sabes cuál, pregúntala'
};
api.nota = 'Estás en el móvil de la persona. Aquí sí tienes internet. Lo que solo se puede hacer en su PC, con el programa Orión de Windows: leer sus archivos y su memoria guardada, su calendario, el BOD, la web de la unidad, los encargos largos por detrás y manejar programas. Si te pide algo de eso, díselo en una frase y dile que en el PC, o por Telegram con el PC encendido, sí.';
api.ve = async x => {
  try { return await { boe: () => boe(x.buscar), wikipedia: () => wikipedia(x.buscar), tiempo: () => tiempo(x) }[x.en](); }
  catch (e) { return { di: 'Ahora no he podido abrir ' + { boe: 'el BOE', wikipedia: 'la Wikipedia', tiempo: 'el tiempo' }[x.en] + '. Mira en internet.' }; }
};
return api;
})();
