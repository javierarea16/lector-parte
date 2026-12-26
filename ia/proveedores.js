/* Conexión con la IA. Para añadir otra IA basta con sumar una entrada a IAS:
   { nombre, modelos: [[id, texto]], pedir(clave, modelo, sistema, texto, json) → Promise<texto> }
   y permitir su dirección en la línea Content-Security-Policy de index.html. */
window.IAS = (function () {
'use strict';
const ESPERA = 150000;

async function llamar(url, opciones) {
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), ESPERA);
  try {
    const r = await fetch(url, Object.assign({ signal: corte.signal, referrerPolicy: 'strict-origin', cache: 'no-store' }, opciones));
    const datos = await r.json().catch(() => ({}));
    return { ok: r.ok, estado: r.status, datos };
  } catch (e) {
    throw Object.assign(new Error(e.name === 'AbortError' ? 'La IA ha tardado demasiado. Prueba otra vez.' : 'No hay conexión con la IA. Mira si tienes internet y prueba otra vez.'), { limite: true, red: true });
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

const gemini = {
  nombre: 'Gemini (Google)',
  modelos: [['gemini-4-hydrogen', 'Gemini 4 Hydrogen: el más inteligente'], ['gemini-3.8-flash', 'Gemini 3.8 Flash: más rápido'], ['gemini-3.6-flash', 'Gemini 3.6 Flash'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite: más sencillo y rápido']],
  /** Si el modelo elegido ha gastado su límite gratuito o no responde, se sigue con el siguiente de la lista y, al final, con la IA del PC. */
  async pedir(clave, modelo, sistema, texto, json, imagen, probando) {
    if (!clave && LOCAL.lista) return LOCAL.pedir(sistema, texto, json, imagen);
    const orden = [modelo].concat(this.modelos.map(m => m[0]).filter(m => m !== modelo && !(this.agotados[m] > Date.now())));
    for (const m of this.agotados[modelo] > Date.now() && orden.length > 1 ? orden.slice(1) : orden) {
      try { return await this.uno(clave, m, sistema, texto, json, imagen); }
      catch (e) { if (!e.limite) throw e; this.agotados[m] = Date.now() + 90000; var ultimo = e; if (e.red) { this.agotados = {}; break; } }
    }
    if (!LOCAL.lista || probando) throw ultimo;
    if (IAS.avisar) IAS.avisar('Google no responde o ha llegado a su tope. Sigo con la IA de este PC.');
    return LOCAL.pedir(sistema, texto, json, imagen);
  },
  agotados: {},
  async uno(clave, modelo, sistema, texto, json, imagen) {
    const r = await llamar('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelo) + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: [{ role: 'user', parts: (imagen ? [{ inlineData: { mimeType: 'image/jpeg', data: imagen } }] : []).concat({ text: texto }) }], generationConfig: json ? { responseMimeType: 'application/json' } : undefined })
    });
    if (!r.ok) throw Object.assign(new Error(errorGemini(r.estado, r.datos)), { limite: r.estado === 429 || r.estado === 404 || r.estado >= 500 });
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
