/* La IA que corre dentro del PC (solo en el programa de Windows). El motor y la descarga están en pc/ia_local.py. */
window.LOCAL = (function () {
'use strict';
const api = { pc: location.hostname === '127.0.0.1', lista: false, estado: null };
api.orden = async function (d) {
  let r; try { r = await fetch('/api/ia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }); } catch (e) { throw new Error('El programa no responde. Ciérralo y ábrelo otra vez.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'La IA de este PC ha fallado.');
  if ('lista' in j) { api.estado = j; api.lista = j.lista; }
  return j;
};
api.pedir = async function (sistema, texto, json, imagen) {
  if (!api.lista) throw new Error('La IA de este PC no está instalada. Se instala en Ajustes.');
  const t = (await api.orden({ que: 'pedir', sistema, texto, json: !!json, imagen: imagen || '' })).texto;
  if (!t) throw new Error('La IA de este PC no ha respondido nada. Pídelo de otra forma.');
  return t;
};
const gb = n => (n / 1e9).toFixed(1).replace('.', ',') + ' GB';
/** Apartado de Ajustes: qué PC es, instalar, cómo va la descarga y quitarla. */
api.pintar = async function (donde, aviso, alAcabar, d) {
  let e; const antes = api.lista;
  try { e = await api.orden(d || { que: 'estado' }); } catch (x) { aviso(x.message, true); if (!d) return; e = await api.orden({ que: 'estado' }).catch(() => null); if (!e) return; }
  if (!donde.isConnected) return;
  const eq = (e.grafica ? e.grafica + ' de ' + Math.round(e.vram) + ' GB' : 'Sin gráfica NVIDIA') + ', ' + Math.round(e.ram) + ' GB de memoria';
  donde.innerHTML = '<section class="bloque"><p class="et">IA dentro de este PC</p><p class="nota" data-eq></p><p class="nota" data-tx></p><div class="acciones"></div></section>';
  donde.querySelector('[data-eq]').textContent = eq;
  const tx = donde.querySelector('[data-tx]'), ac = donde.querySelector('.acciones');
  const boton = (t, c, que) => { const b = document.createElement('button'); b.className = 'b ' + c; b.textContent = t; b.dataset.ia = que; b.onclick = () => { b.disabled = true; api.pintar(donde, aviso, alAcabar, { que }); }; ac.append(b); };
  if (!e.modelo) tx.textContent = 'Este PC no tiene memoria suficiente para llevar una IA dentro. Usa la de Google.';
  else if (e.bajando) { tx.textContent = 'Descargando: ' + gb(e.van) + ' de ' + gb(e.total) + '. Puedes seguir usando Jarvis.'; boton('Parar la descarga', 'sec', 'cortar'); setTimeout(() => { if (donde.isConnected) api.pintar(donde, aviso, alAcabar); }, 1500); }
  else if (e.lista) { tx.textContent = 'Instalada: Qwen3.5 ' + e.modelo + '. Entra sola cuando Google llega a su tope o no hay internet. Para que nada salga de este PC, elígela arriba en «IA».'; boton('Quitarla', 'mal', 'quitar'); }
  else { tx.textContent = (e.fallo ? e.fallo + ' ' : '') + 'Le va Qwen3.5 ' + e.modelo + '. Es menos inteligente que la de Google, pero no tiene tope de uso y no envía nada.' + (e.vram < 3.5 ? ' Sin una gráfica potente irá lenta.' : ''); boton((e.van || e.fallo ? 'Seguir descargando' : 'Instalar') + ' (' + gb(e.total) + ')', 'azul', 'instalar'); }
  if (api.lista !== antes && alAcabar) alAcabar();
};
api.inicio = api.pc ? api.orden({ que: 'estado' }).catch(() => {}) : Promise.resolve();
return api;
})();
