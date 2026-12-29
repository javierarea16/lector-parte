/* Oír y hablar. En la página web oye el navegador (puede pasar por Apple o Google).
   En el programa de Windows (pc/orion.py) la voz se reconoce en el propio PC y no sale de él. */
window.VOZ = (function () {
'use strict';
const SR = window.SpeechRecognition || window.webkitSpeechRecognition, tts = window.speechSynthesis;
const PC = location.hostname === '127.0.0.1';
let rec = null, turno = 0;

/** Si apuntar lo que ha dicho tarda, se enseña: que no parezca que no ha oído. */
async function entendiendo(p) {
  const reloj = setTimeout(() => api.entiendo(true), 450);
  const t0 = performance.now();
  try { const r = await p; if (r && r.texto && api.tarda) api.tarda('oir', performance.now() - t0); return r; } finally { clearTimeout(reloj); api.entiendo(false); }
}
async function pedir(u, body) { const r = await fetch(u, { method: 'POST', body }); if (!r.ok) throw new Error(r.status); return r.json(); }

/** Mismo trato que SpeechRecognition, pero manda el sonido al programa que corre en este PC. */
class Local {
  async start() {
    let id = '', nodo, antes = [], cola = Promise.resolve();
    try {
      this.flujo = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (this.fuera) return this.cerrar();
      this.ctx = new AudioContext({ sampleRate: 16000 });
      await this.ctx.audioWorklet.addModule('micro.js');
      nodo = new AudioWorkletNode(this.ctx, 'micro');
      nodo.port.onmessage = e => antes.push(e.data);          // lo que se diga mientras arranca también cuenta
      this.ctx.createMediaStreamSource(this.flujo).connect(nodo);
      id = (await pedir('/api/voz/nueva' + (this.aprende ? '?aprende=1' : ''))).id;
      if (this.fuera) return this.cerrar();
    } catch (e) {
      this.cerrar(); if (this.fuera) return;
      this.onerror({ error: e.name === 'NotAllowedError' ? 'not-allowed' : e.name === 'NotFoundError' ? 'audio-capture' : 'local' }); return this.onend();
    }
    const mandar = (datos, fin) => { cola = cola.then(async () => {
      if (this.fuera || this.hecho) return;
      const r = await entendiendo(pedir('/api/voz/' + id + (fin ? '?fin=1' : ''), datos));
      if (this.fuera) return;
      if (r.habla && this.onvoz) this.onvoz();
      if (r.fin && this.aprende) this.aprende(r);
      if (r.texto) this.onresult({ results: [[{ transcript: r.texto }]] });
      if (r.fin) this.acabar();
    }).catch(() => { if (!this.fuera && !this.hecho) { this.onerror({ error: 'local' }); this.acabar(); } }); };
    this.mandar = mandar;
    antes.forEach(x => mandar(x, false)); nodo.port.onmessage = e => mandar(e.data, false);
  }
  cerrar() { if (this.flujo) this.flujo.getTracks().forEach(t => t.stop()); if (this.ctx && this.ctx.state !== 'closed') this.ctx.close(); }
  acabar() { if (this.hecho) return; this.hecho = true; this.cerrar(); this.onend(); }
  stop() { if (this.mandar) { this.cerrar(); this.mandar(new ArrayBuffer(0), true); } else { this.abort(); this.onend(); } }
  abort() { this.fuera = true; this.cerrar(); }
}
/** Micrófono abierto hasta que se apaga (solo en el programa: todo se transcribe en este PC). Cada frase va a frase(texto, cuándo empezó).
    Mientras atiende() sea false no se escucha: así no se oye a sí mismo. */
let abierto = null;
async function siempre(frase, atiende, voz, fallo) {
  apagar();
  const yo = abierto = { flujo: null, ctx: null }, vale = () => abierto === yo;
  const cae = e => { if (!vale()) return; apagar(); fallo(e && e.name === 'NotAllowedError' ? ERRORES['not-allowed'] : e && e.name === 'NotFoundError' ? ERRORES['audio-capture'] : ERRORES.local); };
  let id = '', antes = [], cola = Promise.resolve(), empezo = 0, sordo = false;
  const cerrarYo = () => { if (yo.flujo) yo.flujo.getTracks().forEach(t => t.stop()); if (yo.ctx && yo.ctx.state !== 'closed') yo.ctx.close(); };
  yo.cerrar = cerrarYo;
  const mandar = datos => { cola = cola.then(async () => {
    if (!vale()) return;
    if (!id) id = (await pedir('/api/voz/nueva?siempre=1')).id;
    let r; try { r = await entendiendo(pedir('/api/voz/' + id + (api.llamado() ? '' : '?nombre=' + encodeURIComponent(api.nombre())), datos)); } catch (e) { if (e.message !== '410') throw e; id = ''; return; }      // el PC ha estado suspendido
    if (!vale()) return;
    if (r.habla) { if (!empezo) empezo = Date.now(); voz(); }
    // si conoce la voz de la persona, las demás no cuentan
    if (r.fin) { id = ''; const t0 = empezo; empezo = 0; if (r.texto && r.suya !== false && atiende()) frase(r.texto, t0); }
  }).catch(cae); };
  try {
    yo.flujo = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (!vale()) return cerrarYo();
    yo.flujo.getTracks()[0].onended = () => cae({ name: 'NotFoundError' });
    yo.ctx = new AudioContext({ sampleRate: 16000 });
    await yo.ctx.audioWorklet.addModule('micro.js');
    if (!vale()) return cerrarYo();
    const nodo = new AudioWorkletNode(yo.ctx, 'micro');
    nodo.port.onmessage = e => { if (atiende()) { sordo = false; mandar(e.data); } else if (!sordo) { sordo = true; cola = cola.then(() => { id = ''; empezo = 0; }); } };
    yo.ctx.createMediaStreamSource(yo.flujo).connect(nodo);
  } catch (e) { cae(e); }
}
function apagar() { const a = abierto; abierto = null; if (a && a.cerrar) a.cerrar(); }
/** ¿Le hablan a él? → lo que han dicho sin el nombre ('' si solo lo han llamado) o null. Se compara por cómo suena. */
const suena = s => s.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '').replace(/^(?:ch|ll|y|g(?=[aeiou])|h|j)/, 'j').replace(/v/g, 'b').replace(/z|c(?=[ei])/g, 's').replace(/ck|qu|c/g, 'k').replace(/h/g, '').replace(/y/g, 'i').replace(/(.)\1/g, '$1');
function lejos(a, b) {
  let f = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const g = [i]; for (let j = 1; j <= b.length; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] !== b[j - 1])); f = g; }
  return f[b.length];
}
function llamada(t, nombre) {
  const p = t.trim().split(/\s+/), n = suena(nombre), es = s => { const x = suena(s); return x === n || (n.length > 4 && x.length === n.length + 1 && x.slice(1) === n) || (n.length > 4 && Math.abs(x.length - n.length) < 2 && x.slice(1, 3) === n.slice(1, 3) && lejos(x, n) < 2); };
  const limpio = l => l.join(' ').replace(/^[\s,.;:¡!-]+|[\s,;:-]+$/g, '');
  if (n === 'orion' && p.length === 1 && suena(t) === 'abion') return '';                               // solo «Orión», a veces, se oye «avión»
  for (let i = 0; i < p.length; i++) for (const k of n.length > 4 ? [1, 2] : [1]) {                 // «O Rión» también vale
    const fin = i + k === p.length; if (i + k > p.length || (i > 2 && !fin) || !es(p.slice(i, i + k).join(''))) continue;
    return fin && i ? (/^(oye|hola|eh|ey|hey|a ver|venga)[,.]?$/i.test(limpio(p.slice(0, i))) ? '' : limpio(p.slice(0, i))) : limpio(p.slice(i + k));
  }
  return null;
}
const Oido = PC ? Local : SR;
const ERRORES = { 'not-allowed': 'No tengo permiso para usar el micrófono.', 'service-not-allowed': 'El dictado está apagado en este equipo. En el iPhone se activa en Ajustes, General, Teclado.', 'audio-capture': 'No encuentro ningún micrófono.', local: 'No funciona el reconocimiento de voz de este PC. Puedes escribirme.', network: 'El reconocimiento de voz no tiene conexión.' };

/** parcial(texto) mientras se habla; fin(texto, error) una sola vez al acabar. */
function oir(parcial, fin) {
  callar(); dejar();
  const r = rec = new Oido(); let dicho = '', error = '';
  r.lang = 'es-ES'; r.interimResults = true; r.continuous = false;
  r.onresult = e => { dicho = Array.from(e.results, x => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim(); parcial(dicho); };
  r.onvoz = () => parcial(dicho);
  r.onerror = e => { error = ERRORES[e.error] || ''; };
  r.onend = () => { if (rec !== r) return; rec = null; fin(dicho, error); };
  try { r.start(); } catch (e) { rec = null; fin('', 'No he podido abrir el micrófono.'); }
}
/** Una frase para aprender la voz → { faltan, corta?, distinta? } o null si no se ha oído nada. */
function aprender() {
  return new Promise((ok, mal) => {
    callar(); dejar(); const r = rec = new Local(); let sale = null;
    r.aprende = x => { sale = x; }; r.onresult = () => {}; r.onerror = e => mal(new Error(ERRORES[e.error] || ERRORES.local)); r.onend = () => { if (rec === r) rec = null; ok(sale && 'faltan' in sale ? sale : null); }; r.start();
  });
}
function dejar() { const r = rec; rec = null; if (r) try { r.abort(); } catch (e) { /* ya parado */ } }
const acabar = () => { if (rec) rec.stop(); };

function voz() {
  const v = tts.getVoices().filter(x => /^es/i.test(x.lang)), p = x => (/^es[-_]ES/i.test(x.lang) ? 4 : 0) + (x.localService ? 8 : 0) + (/enhanced|premium|mejorad|natural/i.test(x.name) ? 2 : 0) + (/jorge|pablo|[áa]lvaro/i.test(x.name) ? 1 : 0);
  return v.sort((a, b) => p(b) - p(a))[0];
}
const decible = t => t.replace(/\[\[([A-Z_]+)_(\d+)\]\]/g, (_, a, n) => a.toLowerCase().replace(/_/g, ' ') + ' ' + n).replace(/^[-*]\s+/gm, '').replace(/[#*|]/g, ' ').replace(/[ \t]+/g, ' ').trim();
/** Una boca que va hablando mientras el texto todavía se está escribiendo. di(texto hasta ahora) dice las frases que ya están completas; acaba(texto) el resto, y al terminar llama a fin.
    En el programa de Windows la frase siguiente se prepara mientras suena la anterior. */
let sonando = null;
function boca(palabra, fin) {
  callar(); const mio = turno, cola = []; let pos = 0, cerrada = false, avisa = null, dicho = '', roto = false;
  const despierta = () => { if (avisa) { avisa(); avisa = null; } };
  const mete = t => { for (const x of decible(t).match(/[^.!?:\n]+(?:[.!?:]+(?!\s|$)[^.!?:\n]+)*[.!?:]*/g) || []) if (/[\wáéíóúñ]/i.test(x)) cola.push({ t: x.trim() }); despierta(); };
  const sonido = x => x.url || (x.url = fetch('/api/voz/decir', { method: 'POST', body: JSON.stringify({ texto: x.t, mujer: api.mujer }) }).then(async r => { if (!r.ok) throw new Error(r.status); return URL.createObjectURL(await r.blob()); }));
  const suena = async i => {
    const url = await sonido(cola[i]); if (mio !== turno) return URL.revokeObjectURL(url);
    if (cola[i + 1]) sonido(cola[i + 1]).catch(() => {});
    const a = sonando = new Audio(url), pulso = setInterval(palabra, 230);
    try { await new Promise((ok, mal) => { a.onended = a.onpause = ok; a.onerror = mal; a.play().catch(mal); }); } finally { clearInterval(pulso); URL.revokeObjectURL(url); }
  };
  const suenaWeb = i => new Promise(ok => {
    const t = cola[i].t, u = new SpeechSynthesisUtterance(t), v = voz(), tope = setTimeout(ok, 4000 + t.length * 130); u.lang = 'es-ES'; if (v) u.voice = v; u.rate = 1.03;
    u.onboundary = palabra; u.onend = u.onerror = () => { clearTimeout(tope); ok(); }; window._frase = u; tts.speak(u);   // sin guardarla, Chrome puede perder el aviso de que ha terminado
  });
  (async () => {
    try {
      for (let i = 0; ; i++) {
        while (i >= cola.length) { if (cerrada) { if (mio === turno) fin(); return; } await new Promise(ok => { avisa = ok; }); if (mio !== turno) return; }
        await (PC ? suena : suenaWeb)(i); if (mio !== turno) return;
      }
    } catch (e) { roto = true; if (cerrada && mio === turno) fin(); }   // sin altavoces o sin modelo: se queda escrito
  })();
  return {
    di(t) {
      if (cerrada) return; dicho = t; const r = t.slice(pos); let n = 0;
      for (const m of r.matchAll(/[.!?…:]+(?=\s)|\n/g)) n = m.index + m[0].length;
      if (!n && !pos && r.length > 70) { const m = r.slice(0, -1).match(/^[^]{35,}[,;](?=\s)/); if (m) n = m[0].length; }      // una primera frase larga empieza a sonar en la primera coma
      if (n) { mete(r.slice(0, n)); pos += n; }
    },
    /** Si el texto del final no es el que se iba diciendo, se dice solo si no había empezado. */
    acaba(t) { if (cerrada) return; cerrada = true; if (roto) { if (mio === turno) fin(); return; } if (t.startsWith(dicho.slice(0, pos))) mete(t.slice(pos)); despierta(); },
    vale: () => mio === turno
  };
}
function hablar(texto, palabra, fin) { boca(palabra, fin).acaba(texto); }
function callar() { turno++; if (sonando) { sonando.pause(); sonando = null; } if (tts) tts.cancel(); }
/** iPhone solo deja hablar después de un toque: se llama al tocar. */
let abierta = false;
function abrir() { if (!abierta && tts) { abierta = true; tts.speak(new SpeechSynthesisUtterance('')); } }
if (tts) tts.getVoices();
/* llamado(): ya se está hablando con él. Si no, el programa solo mira si dicen su nombre, que gasta mucho menos. */
const api = { mujer: false, entiendo: () => {}, llamado: () => true, nombre: () => 'Orión', pc: PC, puedeOir: !!Oido, puedeHablar: PC || !!tts, boca, sinVoz: () => !PC && !!tts && tts.getVoices().length > 0 && !voz(), oir, dejar, acabar, aprender, oyendo: () => !!rec, hablar, callar, abrir, siempre, apagar, llamada, abierto: () => !!abierto };
return api;
})();
