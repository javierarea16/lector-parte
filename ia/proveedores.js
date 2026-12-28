/* Conexión con la IA. Para añadir otra IA basta con sumar una entrada a IAS:
   { nombre, modelos: [[id, texto]], pedir(clave, modelo, sistema, texto, json, imagen, probando, nivel 0-2) → Promise<texto> }
   y permitir su dirección en la línea Content-Security-Policy de index.html. */
window.IAS = (function () {
'use strict';
async function llamar(url, opciones, plazo) {
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), plazo);
  try {
    const r = await fetch(url, Object.assign({ signal: corte.signal, referrerPolicy: 'strict-origin', cache: 'no-store' }, opciones));
    const datos = await r.json().catch(() => ({}));
    return { ok: r.ok, estado: r.status, datos };
  } catch (e) {
    throw Object.assign(new Error(e.name === 'AbortError' ? 'La IA ha tardado demasiado. Prueba otra vez.' : 'No hay conexión con la IA. Mira si tienes internet y prueba otra vez.'), { limite: true, red: e.name !== 'AbortError' });
  } finally { clearTimeout(reloj); }
}

function errorGemini(estado, datos) {
  const e = datos.error || {}, motivo = JSON.stringify(e.details || '');
  if (/API_KEY_INVALID/.test(motivo) || estado === 401) return 'La clave no es válida. Cópiala otra vez en Ajustes.';
  if (estado === 403) return 'Google no deja usar esta clave. Revisa en Google AI Studio que esté activa.';
  if (estado === 404) return 'Ese modelo ya no está disponible. Elige otro en Ajustes.';
  if (estado === 429) return 'Has llegado al límite gratuito de hoy o de este minuto. Espera un poco o usa «Hacerlo con otra IA».';
  if (estado >= 500) return 'La IA está saturada ahora mismo. Prueba dentro de un minuto.';
  return 'La IA ha respondido con un error (' + estado + '). ' + (e.message || '');
}

/** Cuánto hay que pensar cada cosa: [modelo, nivel de pensamiento], por orden. Sin nivel, Gemini 4 piensa casi al máximo y tarda unos 20 s en empezar a contestar. */
const H = 'gemini-4-hydrogen', F8 = 'gemini-3.8-flash', F6 = 'gemini-3.6-flash', L = 'gemini-3.5-flash-lite';
const RUTAS = [
  [[L, 'minimal'], [F6, 'minimal'], [H, 'low'], [F8, 'low']],                 // 0: charla y pasos fáciles
  [[H, 'low'], [F6, 'low'], [F8, 'low'], [L, 'low']],                         // 1: redactar, planear una tarea
  [[H, 'medium'], [F8, 'medium'], [F6, 'medium'], [L, 'medium']]              // 2: cuando algo se atasca, o si se pide lo más listo
];
const PLAZO = [20000, 60000, 150000];
const gemini = {
  nombre: 'Gemini (Google)',
  modelos: [['auto', 'Automático: rápido, y piensa más si hace falta'], ['listo', 'Siempre el más listo: tarda bastante más'], ['rapido', 'Siempre el más rápido']],
  /** Si un modelo ha gastado su límite gratuito o no responde, se sigue con el siguiente y, al final, con la IA del PC. */
  async pedir(clave, modo, sistema, texto, json, imagen, probando, nivel) {
    if (!clave && LOCAL.lista) return LOCAL.pedir(sistema, texto, json, imagen);
    const n = modo === 'listo' ? 2 : modo === 'rapido' ? 0 : nivel === undefined ? 1 : nivel, ahora = Date.now();
    const libres = RUTAS[n].filter(x => !(this.agotados[x[0]] > ahora)); let ultimo;
    for (const [m, piensa] of libres.length ? libres : RUTAS[n]) {
      try { return await this.uno(clave, m, piensa, PLAZO[n], sistema, texto, json, imagen); }
      catch (e) { if (!e.limite) throw e; ultimo = e; if (e.red) break; this.agotados[m] = Date.now() + (e.dia ? 1800000 : 60000); }
    }
    if (!LOCAL.lista || probando) throw ultimo;
    if (IAS.avisar) IAS.avisar('Google no responde o ha llegado a su tope. Sigo con la IA de este PC.');
    return LOCAL.pedir(sistema, texto, json, imagen);
  },
  agotados: {}, usado: '',
  async uno(clave, modelo, piensa, plazo, sistema, texto, json, imagen) {
    const mandar = pensar => llamar('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelo) + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: [{ role: 'user', parts: (imagen ? [{ inlineData: { mimeType: 'image/jpeg', data: imagen } }] : []).concat({ text: texto }) }],
        generationConfig: Object.assign({}, json && { responseMimeType: 'application/json' }, pensar && { thinkingConfig: { thinkingLevel: pensar } }) })
    }, plazo);
    let r = await mandar(piensa);
    if (r.estado === 400 && /think/i.test(JSON.stringify(r.datos))) r = await mandar('');      // un modelo que no admite ese nivel
    if (!r.ok) throw Object.assign(new Error(errorGemini(r.estado, r.datos)), { limite: r.estado === 429 || r.estado === 404 || r.estado >= 500, dia: /PerDay/i.test(JSON.stringify(r.datos)) });
    this.usado = modelo;
    const c = (r.datos.candidates || [])[0];
    const t = c && c.content && (c.content.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
    if (!t) throw new Error('La IA no ha querido o no ha podido responder a este encargo. Prueba a pedirlo de otra forma.');
    if (c.finishReason === 'MAX_TOKENS') throw new Error('La respuesta era demasiado larga y ha quedado cortada. Pide algo más breve.');
    return t;
  }
};
const enPC = { nombre: 'La de este PC: no envía nada a internet', modelos: [['local', 'La mejor que cabe en este PC']], pedir: (c, m, sistema, texto, json, imagen) => LOCAL.pedir(sistema, texto, json, imagen) };
return LOCAL.pc ? { gemini, local: enPC } : { gemini };
})();
