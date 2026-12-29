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
/** Una respuesta que llega según se escribe: líneas {"t": trozo} y al final {"texto": todo} o {"error": …}. va(texto hasta ahora) puede devolver false para cortarla. */
api.directo = async function (url, d, va, caido) {
  const corte = new AbortController(); let r;
  try { r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ va: true }, d)), signal: corte.signal }); } catch (e) { throw new Error('El programa no responde. Ciérralo y ábrelo otra vez.'); }
  if (!/ndjson/.test(r.headers.get('content-type') || '')) { const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || caido), { limite: !!j.limite }); return j.texto; }
  const l = r.body.getReader(), dec = new TextDecoder(); let resto = '', t = '';
  for (;;) {
    let x; try { x = await l.read(); } catch (e) { throw new Error(caido); } if (x.done) throw new Error(caido);
    resto += dec.decode(x.value, { stream: true }); const f = resto.split('\n'); resto = f.pop(); let sale = false;
    for (const y of f) { if (!y) continue; const j = JSON.parse(y); if (j.error) throw Object.assign(new Error(j.error), { limite: !!j.limite }); if ('texto' in j) return j.texto; if (j.t) { t += j.t; sale = true; } }
    if (sale && va(t) === false) { corte.abort(); return ''; }
  }
};
/** nivel: 0 contesta enseguida, 1 piensa un poco, 2 piensa a fondo. */
api.pedir = async function (sistema, texto, json, imagen, nivel, va) {
  if (!api.lista) throw new Error('La IA de este PC no está instalada. Se instala en Ajustes.');
  if (IAS.turno) IAS.turno('local');
  const d = { que: 'pedir', sistema, texto, json: !!json, imagen: imagen || '', nivel: nivel || 0 }; let corta = false;
  const t = va ? await api.directo('/api/ia', d, x => { const si = va(x); if (si === false) corta = true; return si; }, 'La IA de este PC se ha parado. Prueba otra vez.') : (await api.orden(d)).texto;
  if (corta) return '';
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
  if (!e.bajando && e.opciones) {                    // otro tamaño: por ejemplo, para llevarlo en la carpeta a otro PC
    const s = document.createElement('select'); s.className = 'cj'; s.dataset.tam = ''; s.setAttribute('aria-label', 'Tamaño de la IA');
    s.innerHTML = (e.modelo ? '' : '<option value="">Elige una</option>') + e.opciones.map(o => '<option value="' + o.id + '"' + (o.id === e.modelo ? ' selected' : '') + '>' + o.nombre + ', ' + gb(o.peso) + (o.id === e.mejor ? ' (recomendada)' : '') + (o.lista ? ' (descargada)' : '') + '</option>').join('');
    s.onchange = () => { if (s.value) api.pintar(donde, aviso, alAcabar, { que: 'elegir', modelo: s.value }); }; tx.before(s);
  }
  if (!e.modelo) tx.textContent = 'Este PC no tiene memoria suficiente para llevar una IA dentro. Usa una de internet.';
  else if (e.bajando) { tx.textContent = 'Descargando: ' + gb(e.van) + ' de ' + gb(e.total) + '. Puedes seguir usando Orión.'; boton('Parar la descarga', 'sec', 'cortar'); setTimeout(() => { if (donde.isConnected) api.pintar(donde, aviso, alAcabar); }, 1500); }
  else if (e.lista) { tx.textContent = 'Instalada: ' + e.nombre + '. Entra sola cuando la IA de internet llega a su tope o no hay conexión. Para que nada salga de este PC, elígela arriba en «IA».'; boton('Quitarla', 'mal', 'quitar'); }
  else { tx.textContent = (e.fallo ? e.fallo + ' ' : '') + (e.modelo === e.mejor ? 'La más capaz para este PC es ' + e.nombre + '.' : e.nombre + '. Para este PC no es la recomendada: puede ir muy lenta o no arrancar.') + ' Es menos inteligente que las de internet, pero no tiene tope de uso y no envía nada.' + (e.vram < 3.5 ? ' Sin una gráfica potente irá lenta.' : ''); boton((e.van || e.fallo ? 'Seguir descargando' : 'Instalar') + ' (' + gb(e.total) + ')', 'azul', 'instalar'); }
  if (api.lista !== antes && alAcabar) alAcabar();
};
api.inicio = api.pc ? api.orden({ que: 'estado' }).catch(() => {}) : Promise.resolve();
return api;
})();
