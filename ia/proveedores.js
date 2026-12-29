/* Conexión con la IA. Para añadir otra IA basta con sumar una entrada a IAS:
   { nombre, modelos: [[id, texto]], pedir(clave, modelo, sistema, texto, json, imagen, probando, nivel 0-2) → Promise<texto> }
   y permitir su dirección en la línea Content-Security-Policy de index.html. */
window.IAS = (function () {
'use strict';
/** La respuesta llega según se escribe. va(texto hasta ahora) puede devolver false para cortarla: ya se sabe lo que hacía falta.
    plazo: lo que se espera a la primera palabra; después, que no se pare más de 30 s. */
async function llamar(url, opciones, plazo, va, corte) {
  corte = corte || new AbortController(); let reloj = setTimeout(() => corte.abort(), plazo), basta = false;
  try {
    const r = await fetch(url, Object.assign({ signal: corte.signal, referrerPolicy: 'strict-origin', cache: 'no-store' }, opciones));
    if (!r.ok || !/event-stream/.test(r.headers.get('content-type') || '')) return { ok: r.ok, estado: r.status, datos: await r.json().catch(() => ({})) };
    const lector = r.body.getReader(), dec = new TextDecoder(); let resto = '', texto = '', fin = '', fallo = null;
    for (;;) {
      const { done, value } = await lector.read(); if (done) break;
      clearTimeout(reloj); reloj = setTimeout(() => corte.abort(), 30000);
      resto += dec.decode(value, { stream: true }); const l = resto.split(/\r?\n/); resto = l.pop();
      for (const x of l) {
        if (!x.startsWith('data:')) continue; let d; try { d = JSON.parse(x.slice(5)); } catch (e) { continue; }
        if (d.error) { fallo = d; continue; }
        const c = (d.candidates || [])[0]; if (!c) continue; if (c.finishReason) fin = c.finishReason;
        texto += ((c.content && c.content.parts) || []).filter(p => !p.thought).map(p => p.text || '').join('');
      }
      if (texto && va && va(texto) === false) { basta = true; corte.abort(); break; }
    }
    if (fallo && !texto) return { ok: false, estado: fallo.error.code || 500, datos: fallo };
    return { ok: true, estado: 200, datos: { candidates: [{ finishReason: fin, content: { parts: [{ text: texto }] } }] } };
  } catch (e) {
    if (basta) return { ok: true, estado: 200, datos: {} };
    throw Object.assign(new Error(e.name === 'AbortError' ? 'La IA ha tardado demasiado. Prueba otra vez.' : 'No hay conexión con la IA. Mira si tienes internet y prueba otra vez.'), { limite: true, red: e.name !== 'AbortError' });
  } finally { clearTimeout(reloj); }
}

/** Google no deja preguntar cuánto queda: se cuentan aquí las peticiones de cada modelo. El tope se sabe cuando él mismo lo dice al llegar. Su día empieza a medianoche en California. */
const CONSUMO = window.CONSUMO = {
  hoy: () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }),
  leer() { let d; try { d = JSON.parse(localStorage.orion_consumo || '{}'); } catch (e) { d = {}; } if (d.dia !== this.hoy()) d = { dia: this.hoy(), n: {}, tope: d.tope || {}, lleno: {} }; return d; },
  apunta(modelo, r) {
    try {
      const d = this.leer(); if (r.ok) d.n[modelo] = (d.n[modelo] || 0) + 1;
      if (r.estado === 429) for (const x of ((r.datos.error || {}).details || []).flatMap(y => y.violations || [])) if (/PerDay/i.test(x.quotaId || '')) { d.lleno[modelo] = 1; if (+x.quotaValue && /Request/i.test(x.quotaId)) d.tope[modelo] = +x.quotaValue; }
      localStorage.orion_consumo = JSON.stringify(d);
    } catch (e) { /* sin sitio donde apuntar, no se cuenta */ }
  },
  /** → [{ nombre, n, tope, lleno }] de lo usado hoy */
  gemini() { const d = this.leer(), N = { 'gemini-4-hydrogen': 'Gemini 4', 'gemini-3.8-flash': 'Gemini 3.8', 'gemini-3.6-flash': 'Gemini 3.6', 'gemini-3.5-flash-lite': 'Flash-Lite, lo rápido' }; return [...new Set(Object.keys(d.n).concat(Object.keys(d.lleno)))].map(m => ({ nombre: N[m] || m, n: d.n[m] || 0, tope: d.tope[m] || 0, lleno: !!d.lleno[m] })); }
};
const una = im => { const x = Array.isArray(im) ? im.find(y => typeof y === 'string' || /^image/.test(y.tipo)) : im; return !x ? '' : typeof x === 'string' ? x : x.datos; };      // Claude, ChatGPT y la de este PC: una imagen cada vez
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
const PLAZO = [9000, 40000, 120000], RELEVO = 2600;       // hasta la primera palabra · cuándo se pregunta también a otro modelo si el rápido no arranca
const gemini = {
  nombre: 'Gemini (Google)',
  modelos: [['auto', 'Automático: rápido, y piensa más si hace falta'], ['listo', 'Siempre el más listo: tarda bastante más'], ['rapido', 'Siempre el más rápido']],
  /** Si un modelo ha gastado su límite gratuito o no responde, se sigue con el siguiente y, al final, con la IA del PC. */
  async pedir(clave, modo, sistema, texto, json, imagen, probando, nivel, va) {
    const n = modo === 'listo' ? 2 : modo === 'rapido' ? 0 : nivel === undefined ? 1 : nivel;
    if (!clave && LOCAL.lista) return LOCAL.pedir(sistema, texto, json, una(imagen), n, va);
    try { return await this.solo(clave, n, sistema, texto, json, imagen, va); }
    catch (e) {
      if (!e.limite || !LOCAL.lista || probando) throw e;
      if (IAS.avisar) IAS.avisar('Google no responde o ha llegado a su tope. Sigo con la IA de este PC.');
      return LOCAL.pedir(sistema, texto, json, una(imagen), n, va);
    }
  },
  /** Solo Google: prueba sus modelos por orden. */
  async solo(clave, n, sistema, texto, json, imagen, va) {
    if (IAS.turno) IAS.turno('gemini');
    const ahora = Date.now();
    const libres = RUTAS[n].filter(x => !(this.agotados[x[0]] > ahora)); let ultimo;
    const l = libres.length ? libres : RUTAS[n], una = ([m, piensa], suya, corte) => this.uno(clave, m, piensa, PLAZO[n], sistema, texto, json, imagen, suya, corte).catch(e => { if (e.limite && !e.red && !(corte && corte.dejado)) this.agotados[m] = Date.now() + (e.dia ? 1800000 : 60000); throw e; });
    let i = 0;
    if (!n && va && l.length > 1) {                                // lo rápido tiene que ser rápido: si no arranca, compite otro modelo y gana el primero que hable
      try { return await this.carrera(una, l, va); } catch (e) { if (!e.limite || e.red) throw e; ultimo = e; i = 2; }
    }
    for (; i < l.length; i++) {
      try { return await una(l[i], va); } catch (e) { if (!e.limite) throw e; ultimo = e; if (e.red) break; }
    }
    throw ultimo;
  },
  carrera(una, l, va) {
    return new Promise((ok, mal) => {
      const cortes = [new AbortController(), new AbortController()]; let gana = -1, vivos = 1, salio = false;
      const corre = k => una(l[k], t => { if (gana < 0) { gana = k; clearTimeout(reloj); const o = cortes[1 - k]; o.dejado = true; o.abort(); } return gana === k ? va(t) : false; }, cortes[k])
        .then(r => { if (gana < 0) gana = k; if (gana === k) { clearTimeout(reloj); cortes[1 - k].dejado = true; cortes[1 - k].abort(); ok(r); } }, e => { vivos--; if (gana === k || !e.limite) return mal(e); if (gana < 0 && !salio) { clearTimeout(reloj); segundo(); } else if (!vivos) mal(e); });
      const segundo = () => { if (salio || gana >= 0) return; salio = true; vivos++; corre(1); }, reloj = setTimeout(segundo, RELEVO);
      corre(0);
    });
  },
  agotados: {}, usado: '',
  /** Busca en Google y contesta con lo que encuentra → { texto, fuentes: [[nombre, dirección]], busquedas: [] }. No todos los modelos lo dan gratis: se queda con el que conteste. */
  async buscar(clave, sistema, texto) {
    const todos = ['gemini-2.5-flash', L, F6, 'gemini-2.5-flash-lite'], va = localStorage.orion_buscador, l = va && todos.includes(va) ? [va, ...todos.filter(x => x !== va)] : todos; let mal;
    for (const m of l) {
      let r; try {
        r = await llamar('https://generativelanguage.googleapis.com/v1beta/models/' + m + ':generateContent', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
          body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: [{ role: 'user', parts: [{ text: texto }] }], tools: [{ google_search: {} }] }) }, 25000);
      } catch (e) { mal = e; if (e.red) break; continue; }
      if (!r.ok) { mal = new Error(errorGemini(r.estado, r.datos)); if (r.estado === 401) break; continue; }
      const c = (r.datos.candidates || [])[0] || {}, t = ((c.content || {}).parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim(), g = c.groundingMetadata || {};
      if (!t || !(g.webSearchQueries || g.groundingChunks || []).length) { mal = new Error('No ha buscado.'); continue; }
      CONSUMO.apunta(m, r); localStorage.orion_buscador = m;
      return { texto: t, fuentes: (g.groundingChunks || []).filter(x => x.web && /^https:/.test(x.web.uri)).map(x => [x.web.title || x.web.uri, x.web.uri]), busquedas: g.webSearchQueries || [] };
    }
    throw mal || new Error('No he podido buscar.');
  },
  async uno(clave, modelo, piensa, plazo, sistema, texto, json, imagen, va, corte) {
    const fotos = (Array.isArray(imagen) ? imagen : imagen ? [imagen] : []).map(x => ({ inlineData: typeof x === 'string' ? { mimeType: 'image/jpeg', data: x } : { mimeType: x.tipo, data: x.datos } }));
    const mandar = pensar => llamar('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(modelo) + (va ? ':streamGenerateContent?alt=sse' : ':generateContent'), {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': clave },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sistema }] }, contents: [{ role: 'user', parts: fotos.concat({ text: texto }) }],
        generationConfig: Object.assign({}, json && { responseMimeType: 'application/json' }, pensar && { thinkingConfig: { thinkingLevel: pensar } }) })
    }, va ? plazo : plazo * 2, va, corte);
    let r = await mandar(piensa);
    if (r.estado === 400 && /think/i.test(JSON.stringify(r.datos))) r = await mandar('');      // un modelo que no admite ese nivel
    CONSUMO.apunta(modelo, r);
    if (!r.ok) throw Object.assign(new Error(errorGemini(r.estado, r.datos)), { limite: r.estado === 429 || r.estado === 404 || r.estado >= 500, dia: /PerDay/i.test(JSON.stringify(r.datos)) });
    this.usado = modelo; if (r.datos && !r.datos.candidates && va) return '';
    const c = (r.datos.candidates || [])[0];
    const t = c && c.content && (c.content.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
    if (!t) throw new Error('La IA no ha querido o no ha podido responder a este encargo. Prueba a pedirlo de otra forma.');
    if (c.finishReason === 'MAX_TOKENS') throw new Error('La respuesta era demasiado larga y ha quedado cortada. Pide algo más breve.');
    return t;
  }
};
/** Claude y ChatGPT: solo en el programa de Windows, con la cuenta de la persona (pc/nube.py). Si llegan a su tope se sigue con la IA de este PC. */
const conCuenta = (cual, nombre) => ({
  nombre, cuenta: cual, modelos: [['auto', 'Automático: piensa más si hace falta'], ['listo', 'Siempre el más listo: gasta antes tu plan'], ['rapido', 'Siempre el más rápido']],
  puede: () => NUBE.lista(cual),
  async pedir(c, modo, sistema, texto, json, imagen, probando, nivel, va) {
    const n = modo === 'listo' ? 2 : modo === 'rapido' ? 0 : nivel === undefined ? 1 : nivel;
    try { return await NUBE.pedir(cual, sistema, texto, n, una(imagen), va); }
    catch (e) {
      if (!e.limite || !LOCAL.lista || probando) throw e;
      if (IAS.avisar) IAS.avisar(e.message + ' Sigo con la IA de este PC.');
      return LOCAL.pedir(sistema, texto, json, una(imagen), n, va);
    }
  }
});
const claude = conCuenta('claude', 'Claude, con tu cuenta'), chatgpt = conCuenta('chatgpt', 'ChatGPT, con tu cuenta');
/** Las tres a la vez: cada cosa a la que mejor le va, y si una llega a su tope, la siguiente. */
const todas = {
  nombre: 'Alternar entre Gemini, Claude y ChatGPT', modelos: [['auto', 'Automático: Gemini para lo rápido, Claude y ChatGPT para lo difícil'], ['equipo', 'En equipo: una redacta y las otras lo corrigen. Tarda y gasta más'], ['turnos', 'Por turnos: reparte lo difícil entre las tres']],
  puede: claves => !!claves.gemini || claude.puede() || chatgpt.puede(), agotadas: {}, turno: 0, usado: '',
  /** Las que no han escrito el documento, para que lo repasen: { nombre, pedir(sistema, texto) }. */
  revisores(claves) {
    const ahora = Date.now();
    return ['chatgpt', 'claude', 'gemini'].filter(k => (k === 'gemini' ? claves.gemini : IAS[k].puede()) && !(this.agotadas[k] > ahora)).map(k => ({ clave: k, nombre: { gemini: 'Gemini', claude: 'Claude', chatgpt: 'ChatGPT' }[k],
      pedir: (s, t) => k === 'gemini' ? gemini.solo(claves.gemini, 1, s, t, true, '') : NUBE.pedir(k, s, t, 1, '') }));
  },
  async pedir(claves, modo, sistema, texto, json, imagen, probando, nivel, va) {
    const n = nivel === undefined ? 1 : nivel, ahora = Date.now(); let orden = n ? ['claude', 'chatgpt', 'gemini'] : ['gemini', 'chatgpt', 'claude'], ultimo;
    if (n && modo === 'turnos') { const k = this.turno++ % 3; orden = orden.slice(k).concat(orden.slice(0, k)); }
    orden = orden.filter(k => k === 'gemini' ? claves.gemini : IAS[k].puede());
    const libres = orden.filter(k => !(this.agotadas[k] > ahora));
    for (const k of libres.length ? libres : orden) {
      try { const t = k === 'gemini' ? await gemini.solo(claves.gemini, n, sistema, texto, json, imagen, va) : await NUBE.pedir(k, sistema, texto, n, una(imagen), va); this.usado = k; return t; }
      catch (e) { if (!e.limite) throw e; ultimo = e; this.agotadas[k] = Date.now() + 600000; if (IAS.avisar) IAS.avisar((k === 'gemini' ? 'Gemini: ' : '') + e.message + ' Paso a otra.'); }
    }
    if (!LOCAL.lista || probando) throw ultimo || new Error('No hay ninguna IA conectada. Conecta una en Ajustes.');
    if (IAS.avisar) IAS.avisar('Las IA de internet no responden. Sigo con la de este PC.');
    return LOCAL.pedir(sistema, texto, json, una(imagen), n, va);
  }
};
const enPC = { nombre: 'La de este PC: no envía nada a internet', modelos: [['local', 'Automático: piensa más en lo difícil'], ['listo', 'Siempre pensando a fondo: tarda bastante más']], puede: () => LOCAL.lista,
  pedir: (c, m, sistema, texto, json, imagen, probando, nivel, va) => LOCAL.pedir(sistema, texto, json, una(imagen), m === 'listo' ? 2 : nivel === undefined ? 1 : nivel, va) };
return LOCAL.pc ? { gemini, claude, chatgpt, todas, local: enPC } : { gemini };
})();
