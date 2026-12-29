/* Orión en miniatura: la hoguera y una línea para mandarle, en una ventanita siempre encima. Todo lo hace la ventana grande; aquí se enseña y se pide. */
(function () {
'use strict';
const c = new BroadcastChannel('orion'), $ = i => document.getElementById(i), mic = $('mic');
HOGUERA.montar($('atras'), $('fuego'), $('delante'));
const medir = () => { const e = $('escena'), w = e.clientWidth, h = e.clientHeight, al = Math.min(h * .80, w * .95); HOGUERA.sitio(w / 2, h - al * .12, al); };
new ResizeObserver(medir).observe($('escena')); medir();
c.onmessage = e => {
  const d = e.data; if (d.de !== 'grande') return;
  HOGUERA.colores(d.colores); HOGUERA.color(d.color); HOGUERA.quien(d.quien); HOGUERA.estado(d.modo); if (d.golpe) HOGUERA.golpe();
  document.documentElement.style.setProperty('--c', d.color.map(x => Math.round(x * 255)).join()); $('di').textContent = d.di; mic.classList.toggle('on', d.modo === 'escucha');
};
const pide = d => c.postMessage(Object.assign({ de: 'mini' }, d));
mic.onpointerdown = e => { mic.setPointerCapture(e.pointerId); pide({ que: 'aprieta' }); }; mic.onpointerup = mic.onpointercancel = () => pide({ que: 'suelta' });
$('f').onsubmit = e => { e.preventDefault(); const t = $('t').value.trim(); if (t) { $('t').value = ''; pide({ que: 'orden', t }); } };
pide({ que: 'hola' });
})();
