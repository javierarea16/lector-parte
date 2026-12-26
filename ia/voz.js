/* Oír y hablar. En la página web oye el navegador (puede pasar por Apple o Google).
   En el programa de Windows (pc/jarvis.py) la voz se reconoce en el propio PC y no sale de él. */
window.VOZ = (function () {
'use strict';
const SR = window.SpeechRecognition || window.webkitSpeechRecognition, tts = window.speechSynthesis;
const PC = location.hostname === '127.0.0.1';
let rec = null, turno = 0;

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
      id = (await pedir('/api/voz/nueva')).id;
      if (this.fuera) return this.cerrar();
    } catch (e) {
      this.cerrar(); if (this.fuera) return;
      this.onerror({ error: e.name === 'NotAllowedError' ? 'not-allowed' : e.name === 'NotFoundError' ? 'audio-capture' : 'local' }); return this.onend();
    }
    const mandar = (datos, fin) => { cola = cola.then(async () => {
      if (this.fuera || this.hecho) return;
      const r = await pedir('/api/voz/' + id + (fin ? '?fin=1' : ''), datos);
      if (this.fuera) return;
      if (r.habla && this.onvoz) this.onvoz();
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
function dejar() { const r = rec; rec = null; if (r) try { r.abort(); } catch (e) { /* ya parado */ } }
const acabar = () => { if (rec) rec.stop(); };

function voz() {
  const v = tts.getVoices().filter(x => /^es/i.test(x.lang)), p = x => (/^es[-_]ES/i.test(x.lang) ? 4 : 0) + (x.localService ? 8 : 0) + (/enhanced|premium|mejorad|natural/i.test(x.name) ? 2 : 0) + (/jorge|pablo|[áa]lvaro/i.test(x.name) ? 1 : 0);
  return v.sort((a, b) => p(b) - p(a))[0];
}
const decible = t => t.replace(/\[\[([A-Z_]+)_(\d+)\]\]/g, (_, a, n) => a.toLowerCase().replace(/_/g, ' ') + ' ' + n).replace(/^[-*]\s+/gm, '').replace(/[#*|]/g, ' ').replace(/[ \t]+/g, ' ').trim();
/** Voz del programa de Windows: la frase siguiente se prepara mientras suena la anterior. */
let sonando = null;
async function hablarPC(texto, palabra, fin) {
  callar();
  const mio = turno, frases = decible(texto).match(/[^.!?:\n]+[.!?:]*/g) || [];
  const pedirla = async t => { const r = await fetch('/api/voz/decir', { method: 'POST', body: JSON.stringify({ texto: t.trim(), mujer: api.mujer }) }); if (!r.ok) throw new Error(r.status); return URL.createObjectURL(await r.blob()); };
  let sig = frases.length ? pedirla(frases[0]) : null; if (sig) sig.catch(() => {});
  try {
    for (let i = 0; i < frases.length; i++) {
      const url = await sig; if (mio !== turno) return URL.revokeObjectURL(url);
      if (i + 1 < frases.length) { sig = pedirla(frases[i + 1]); sig.catch(() => {}); }
      const a = sonando = new Audio(url), pulso = setInterval(palabra, 230);
      try { await new Promise((ok, mal) => { a.onended = a.onpause = ok; a.onerror = mal; a.play().catch(mal); }); } finally { clearInterval(pulso); URL.revokeObjectURL(url); }
      if (mio !== turno) return;
    }
  } catch (e) { /* sin altavoces o sin modelo: se queda escrito */ }
  if (mio === turno) fin();
}
function hablar(texto, palabra, fin) {
  if (PC) return hablarPC(texto, palabra, fin);
  callar();
  const mio = turno, trozos = decible(texto).match(/[^.!?\n]+[.!?]*/g) || [], v = voz();   // por frases: algunos navegadores cortan los textos largos
  const listo = () => { if (mio === turno) fin(); };
  (function otra(i) {
    if (mio !== turno) return;
    if (i >= trozos.length) return listo();
    const u = new SpeechSynthesisUtterance(trozos[i].trim()); u.lang = 'es-ES'; if (v) u.voice = v; u.rate = 1.03;
    u.onboundary = palabra; let paso = false;
    const sigue = () => { if (!paso) { paso = true; clearTimeout(tope); otra(i + 1); } };
    const tope = setTimeout(sigue, 4000 + trozos[i].length * 130);
    u.onend = u.onerror = sigue; window._frase = u;   // sin guardarla, Chrome puede perder el aviso de que ha terminado
    tts.speak(u);
  })(0);
}
function callar() { turno++; if (sonando) { sonando.pause(); sonando = null; } if (tts) tts.cancel(); }
/** iPhone solo deja hablar después de un toque: se llama al tocar. */
let abierta = false;
function abrir() { if (!abierta && tts) { abierta = true; tts.speak(new SpeechSynthesisUtterance('')); } }
if (tts) tts.getVoices();
const api = { mujer: false, pc: PC, puedeOir: !!Oido, puedeHablar: PC || !!tts, sinVoz: () => !PC && !!tts && tts.getVoices().length > 0 && !voz(), oir, dejar, acabar, oyendo: () => !!rec, hablar, callar, abrir };
return api;
})();
