/* Qué se le ha mandado a cada IA, cuándo y cuánto. Se queda en este equipo. El texto se guarda como salió: ya sin los datos privados que se tapan. */
window.REGISTRO = (function () {
'use strict';
const CUANTAS = 120, hoy = () => new Date().toLocaleDateString('en-CA'), TOPE = { gemini: 200, claude: 60, chatgpt: 60 };
let d; try { d = JSON.parse(localStorage.orion_registro || '{}'); } catch (e) { d = {}; }
d = Object.assign({ dia: '', hoy: {}, l: [], topes: {} }, d);
const dia = () => { if (d.dia !== hoy()) { d.dia = hoy(); d.hoy = {}; } };
function guarda() { try { localStorage.orion_registro = JSON.stringify(d); } catch (e) { d.l = d.l.slice(-20); try { localStorage.orion_registro = JSON.stringify(d); } catch (x) { /* sin sitio: se pierde al cerrar */ } } }
const api = {
  alCambiar: () => {},
  apunta(q, sale, entra, ms, ok) {
    dia(); const h = d.hoy[q] = d.hoy[q] || { n: 0, ms: 0, sale: 0, entra: 0 }; h.n++; h.ms += ms; h.sale += sale.length; h.entra += entra;
    d.l.push({ t: Date.now(), q, c: sale.length, r: entra, ms: Math.round(ms), ok, que: q === 'local' ? '' : sale.slice(0, 500) }); d.l = d.l.slice(-CUANTAS); guarda(); api.alCambiar(q);
  },
  /** Lo de hoy → { n consultas, ms, fichas (aprox.) } */
  hoy(q) { dia(); const h = d.hoy[q] || { n: 0, ms: 0, sale: 0, entra: 0 }; return { n: h.n, ms: h.ms, fichas: Math.round((h.sale + h.entra) / 3.6) }; },
  tope: q => q === 'local' ? Infinity : d.topes[q] === undefined ? TOPE[q] || Infinity : d.topes[q], ponTope(q, n) { d.topes[q] = Math.max(0, Math.round(+n) || 0); guarda(); api.alCambiar(q); },
  queda: q => api.tope(q) - api.hoy(q).n,
  ultimos: (q, n) => d.l.filter(x => x.q === q).slice(-n).reverse(),
  /** Apunta todo lo que pase por esa función. quien: clave o función de los argumentos; i: cuál es el texto. */
  vigila(o, f, quien, i) {
    const antes = o[f]; o[f] = function (...a) {
      const t = performance.now(), q = typeof quien === 'function' ? quien(a) : quien, s = String(a[i] || ''), fin = (n, ok) => api.apunta(q, s, n, performance.now() - t, ok);
      const p = antes.apply(this, a); p.then(r => fin(String(r && r.texto !== undefined ? r.texto : r || '').length, true), e => { if (!e.red) fin(0, false); }); return p;
    };
  }
};
return api;
})();
