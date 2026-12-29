/* Claude y ChatGPT con la cuenta de la persona (solo en el programa de Windows). Quien habla con ellos es pc/nube.py, a través de sus programas oficiales. */
window.NUBE = (function () {
'use strict';
const api = { pc: location.hostname === '127.0.0.1', estado: {} };
api.orden = async function (d) {
  let r; try { r = await fetch('/api/nube', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }); } catch (e) { throw new Error('El programa no responde. Ciérralo y ábrelo otra vez.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Esa IA ha fallado.'), { limite: !!j.limite });
  if (j.claude && 'instalado' in j.claude) api.estado = j;
  return j;
};
api.lista = cual => !!(api.estado[cual] && api.estado[cual].lista);
api.pedir = async (cual, sistema, texto, nivel, imagen, va) => {
  if (IAS.turno) IAS.turno(cual); const d = { que: 'pedir', cual, sistema, texto, nivel, imagen: imagen || '' };
  return va ? LOCAL.directo('/api/nube', d, va, 'Esa IA ha fallado.') : (await api.orden(d)).texto;
};
const NOTAS = {
  claude: 'Hace falta Claude Pro o superior. Gasta del mismo límite que cuando lo usas en su web.',
  chatgpt: 'Usa Codex, el programa oficial de OpenAI. Gasta de tu plan; con el gratis, si te deja entrar, el tope es pequeño.'
};
/** Apartado de Ajustes: conectar, comprobar y salir. */
api.pintar = async function (donde, aviso, alAcabar) {
  const fila = k => {
    const e = api.estado[k] || {};
    return '<div class="lin"><span style="flex:1"><b>' + (k === 'claude' ? 'Claude' : 'ChatGPT') + '</b>: ' + (e.lista ? 'conectado' : e.instalado ? 'falta entrar con tu cuenta' : 'sin conectar') + '<br><small style="color:var(--dim)">' + NOTAS[k] + '</small></span>' +
      (e.lista ? '<button class="b sec mini" data-sa="' + k + '">Salir</button>' : '<button class="b azul mini" data-co="' + k + '">Conectar</button>') + '</div>';
  };
  const pon = mirando => {
    donde.innerHTML = '<section class="bloque"><p class="et">Claude y ChatGPT, con tu cuenta y sin pagar aparte</p>' + fila('claude') + fila('chatgpt') + '<div class="acciones"><button class="b sec" data-mi>' + (mirando ? 'Comprobando…' : 'Ya he entrado, comprobar') + '</button></div>' +
      '<p class="nota">«Conectar» abre una ventana negra que instala su programa oficial y te lleva a su página para entrar. Orión no ve tu contraseña. Es para ti: no lo compartas con compañeros.</p></section>';
    donde.querySelector('[data-mi]').disabled = mirando; donde.querySelector('[data-mi]').onclick = mira;
    donde.querySelectorAll('[data-co]').forEach(b => b.onclick = async () => { b.disabled = true; try { await api.orden({ que: 'conectar', cual: b.dataset.co }); aviso('Sigue los pasos en la ventana que se ha abierto. Al acabar, vuelve y pulsa «Ya he entrado, comprobar».'); } catch (e) { b.disabled = false; aviso(e.message, true); } });
    donde.querySelectorAll('[data-sa]').forEach(b => b.onclick = async () => { b.disabled = true; try { await api.orden({ que: 'salir', cual: b.dataset.sa }); } catch (e) { aviso(e.message, true); } if (donde.isConnected) pon(false); alAcabar(); });
  };
  const mira = async () => { pon(true); const antes = JSON.stringify(api.estado); try { await api.orden({ que: 'estado' }); } catch (e) { aviso(e.message, true); } if (!donde.isConnected) return; pon(false); if (JSON.stringify(api.estado) !== antes) alAcabar(); };
  if (api.estado.claude) pon(false); else await mira();
};
let templado = 0;
/** Tener a Claude arrancado antes de que se le pregunte. cuanto() → el nivel que se va a usar, o -1 si no toca. */
api.cuanto = () => -1;
api.templa = () => { const n = api.pc && api.lista('claude') ? api.cuanto() : -1; if (n < 0 || Date.now() - templado < 60000) return; templado = Date.now(); api.orden({ que: 'calentar', nivel: n }).catch(() => {}); };
api.inicio = api.pc ? api.orden({ que: 'estado' }).catch(() => {}) : Promise.resolve();
return api;
})();
