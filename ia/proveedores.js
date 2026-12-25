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
    throw new Error(e.name === 'AbortError' ? 'La IA ha tardado demasiado. Prueba otra vez.' : 'No hay conexión con la IA. Mira si tienes internet y prueba otra vez.');
  } finally { clearTimeout(reloj); }
}

function errorGemini(estado, datos) {
  const e = datos.error || {}, motivo = JSON.stringify(e.details || '');
  if (/API_KEY_INVALID/.test(motivo) || estado === 401) return 'La clave no es válida. Cópiala otra vez en Ajustes.';
  if (estado === 403) return 'Google no deja usar esta clave. Revisa en Google AI Studio que esté activa.';
  if (estado === 404) return 'Ese modelo ya no está disponible. Elige otro en Ajustes.';
  if (estado === 429) return 'Has llegado al límite gratuito de este modelo. Espera un poco, cambia de modelo en Ajustes o usa «Hacerlo con otra IA».';
  if (estado >= 500) return 'La IA está saturada ahora mismo. Prueba dentro de un minuto.';
  return 'La IA ha respondido con un error (' + estado + '). ' + (e.message || '');
}

const gemini = {
  nombre: 'Gemini (Google)',
  modelos: [['gemini-3.8-flash', 'Gemini 3.8 Flash: escribe mejor'], ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite: más sencillo y rápido']],
  async pedir(clave, modelo, sistema, texto, json) {
    const r = await llamar('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelo) + ':generateContent', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: [{ role: 'user', parts: [{ text: texto }] }], generationConfig: json ? { responseMimeType: 'application/json' } : undefined })
    });
    if (!r.ok) throw new Error(errorGemini(r.estado, r.datos));
    const c = (r.datos.candidates || [])[0];
    const t = c && c.content && (c.content.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
    if (!t) throw new Error('La IA no ha querido o no ha podido responder a este encargo. Prueba a pedirlo de otra forma.');
    if (c.finishReason === 'MAX_TOKENS') throw new Error('La respuesta era demasiado larga y ha quedado cortada. Pide algo más breve.');
    return t;
  }
};
return { gemini };
})();
