/* Lo que Orión lleva de cabeza: la guía de contactos, lo pendiente, el calendario, el consumo de cada IA, el tiempo y las tarjetas con las que propone cosas.
   Se guarda en este PC (pc/agenda.py). Solo en el programa de Windows; en la página web quedan las tarjetas. */
window.GUIA = (function () {
'use strict';
const pc = location.hostname === '127.0.0.1', api = { contactos: [], abiertos: [] };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const di = d => CAMPO.orden(d), $ = s => document.querySelector(s);
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fecha = d => { const x = new Date(d + 'T12:00'), h = new Date(); h.setHours(12, 0, 0, 0); const n = Math.round((x - h) / 864e5); return n === 0 ? 'hoy' : n === 1 ? 'mañana' : n > 1 && n < 7 ? 'el ' + DIAS[x.getDay()] : 'el ' + x.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }); };
api.fecha = fecha;
/** Se cargan al abrir y cada vez que cambian: el filtro de datos privados necesita los nombres. */
api.cargar = async function () {
  TAPAR.conoce(null, api.ocultar ? api.ocultar() : []);            // lo que se oculta siempre vale desde ya, sin esperar a que cargue la guía
  if (!pc) return;
  try { [api.contactos, api.abiertos] = [(await di({ que: 'contactos' })).contactos, (await di({ que: 'asuntos' })).asuntos]; } catch (e) { return; }
  TAPAR.conoce(api.contactos, api.ocultar ? api.ocultar() : []); const n = $('#t-pend'); if (n) { n.textContent = api.abiertos.length || ''; n.hidden = !api.abiertos.length; }
};
/** Lo que se cuenta a la IA de quien se nombra: nada de teléfonos, correos ni notas. */
api.paraIA = async function (t) {
  if (!pc || !api.contactos.length) return '';
  try { return (await di({ que: 'quien', frase: t.slice(0, 20000) })).contactos.map(c => c.nombre + [c.cargo && ', ' + c.cargo, c.trabajo && ', ' + c.trabajo, c.trato && '. Cómo escribirle: ' + c.trato, c.historial.length && '. Lo último que ha pedido: ' + c.historial.join('; ')].filter(Boolean).join('')).join('\n'); } catch (e) { return ''; }
};

/* ---------- tarjetas ---------- */
const mesa = () => document.getElementById('tarjetas');
/** Una tarjeta con botones: [[texto, clase, función]]. Devuelve cómo quitarla. */
api.tarjeta = function (html, botones, dura) {
  const d = document.createElement('div'); d.className = 'tarjeta'; d.innerHTML = '<div>' + html + '</div><div class="t-b"></div>'; const quita = () => d.remove();
  for (const [t, c, f] of botones) { const b = document.createElement('button'); b.type = 'button'; b.className = 'b ' + c; b.textContent = t; b.onclick = () => { if (f && f(b) === false) return; quita(); }; d.lastChild.append(b); }
  mesa().append(d); while (mesa().children.length > 4) mesa().firstChild.remove(); if (dura) setTimeout(quita, dura); return quita;
};
api.limpiarTarjetas = () => { mesa().innerHTML = ''; };
const linea = c => [c.cargo, c.trabajo, c.telefono, c.correo].filter(Boolean).join(' · ');
/** Lo que la IA ha visto que conviene guardar. Lo que se queda en este PC y se puede deshacer lo hace; lo del calendario, si no se ha pedido, lo pregunta. */
api.apuntar = async function (l, aviso) {
  if (!pc) return;
  for (const x of l) {
    try {
      if (x.que === 'contacto') {
        const antes = api.contactos.find(c => c.nombre.toLowerCase() === String(x.nombre || '').toLowerCase()), c = await di({ que: 'contacto', contacto: x }); if (antes && JSON.stringify(antes) === JSON.stringify(c)) continue;
        api.tarjeta('<b>' + (antes ? 'Completo la ficha de ' : 'Agrego a nuestra guía a ') + esc(c.nombre) + '</b>' + (linea(c) ? '<small>' + esc(linea(c)) + '</small>' : ''), [['Ver', 'sec', () => api.ver('guia', c.id)], ['Deshacer', 'sec', () => { (antes ? di({ que: 'contacto', contacto: antes }) : di({ que: 'olvidar', id: c.id })).then(api.cargar); }]], 25000);
      } else if (x.que === 'asunto' || x.que === 'espero') {
        const a = await di({ que: 'asunto', asunto: { quien: x.quien, que: x.pide, para: x.para, espero: x.que === 'espero' } });
        api.tarjeta('<b>' + (a.espero ? 'Quedo pendiente de ' + esc(a.quien || 'la respuesta') : 'Pendiente' + (a.quien ? ' con ' + esc(a.quien) : '')) + '</b><small>' + esc(a.que) + (a.para ? ', ' + fecha(a.para) : '') + '</small>', [['Ver', 'sec', () => api.ver('pendientes')], ['Deshacer', 'sec', () => { di({ que: 'olvidar', id: a.id }).then(api.cargar); }]], 25000);
      } else if (x.que === 'evento') {
        const pon = async () => { const e = await di({ que: 'evento', evento: x }); api.tarjeta('<b>En el calendario: ' + esc(e.titulo) + '</b><small>' + fecha(e.dia) + (e.hora ? ', a las ' + e.hora : '') + '</small>', [['Pasarlo a Google', 'sec', () => { di({ que: 'web', url: e.google }).catch(z => aviso(z.message, true)); }], ['Deshacer', 'sec', () => { di({ que: 'olvidar', id: e.id }); }]], 40000); };
        if (x.pedido) await pon(); else api.tarjeta('<b>' + esc(x.titulo) + '</b><small>' + fecha(x.dia) + (x.hora ? ', a las ' + esc(x.hora) : '') + (x.lugar ? ', ' + esc(x.lugar) : '') + '</small>', [['Al calendario', 'azul', () => { pon().catch(z => aviso(z.message, true)); }], ['Ahora no', 'sec']]);
      } else if (x.que === 'aviso') {
        const cuando = new Date(x.dia + 'T' + (/^\d{1,2}:\d{2}$/.test(x.hora || '') ? x.hora.padStart(5, '0') : '09:00')), pon = async () => { const r = await di({ que: 'avisar_en', texto: x.texto, cuando: cuando.getTime() / 1000 }); aviso('Te aviso ' + r.dicho + '.'); };
        if (isNaN(cuando)) continue; if (x.pedido) await pon(); else api.tarjeta('<b>¿Te lo recuerdo?</b><small>' + esc(x.texto) + ', ' + fecha(x.dia) + ' a las ' + cuando.toTimeString().slice(0, 5) + '</small>', [['Recuérdamelo', 'azul', () => { pon().catch(z => aviso(z.message, true)); }], ['No', 'sec']]);
      }
    } catch (e) { /* un dato mal leído no estropea la respuesta */ }
  }
  api.cargar();
};

/* ---------- pantallas ---------- */
const CAMPOS = [['nombre', 'Nombre'], ['cargo', 'Cargo'], ['trabajo', 'Dónde trabaja'], ['telefono', 'Teléfono'], ['correo', 'Correo'], ['trato', 'Cómo escribirle'], ['notas', 'Notas']];
api.abierto = '';
api.pintarGuia = async function (d, aviso) {
  await api.cargar(); if (!d.isConnected) return; let q = '';
  const ficha = c => '<form class="bloque" data-ficha="' + (c.id || '') + '">' + CAMPOS.map(([k, t]) => '<label class="et">' + t + (k === 'trato' || k === 'notas' ? '<textarea class="cj corto" name="' + k + '"' + (k === 'trato' ? ' placeholder="De usted, breve, firmar con nombre y cargo"' : '') + '>' + esc(c[k]) + '</textarea>' : '<input class="cj" name="' + k + '" value="' + esc(c[k]) + '">') + '</label>').join('') + '<div data-hist></div><div class="acciones"><button class="b azul">Guardar</button><button type="button" class="b sec" data-cierra>Cerrar</button>' + (c.id ? '<button type="button" class="b mal" data-quita>Quitar de la guía</button>' : '') + '</div></form>';
  const pon = () => {
    const l = api.contactos.filter(c => !q || CAMPOS.some(([k]) => String(c[k] || '').toLowerCase().includes(q)));
    d.querySelector('[data-l]').innerHTML = (api.abierto === 'nuevo' ? ficha({}) : '') + (l.map(c => c.id === api.abierto ? ficha(c) : '<button type="button" class="persona" data-p="' + c.id + '"><b>' + esc(c.nombre) + '</b><span>' + esc([c.cargo, c.trabajo].filter(Boolean).join(' · ') || 'Sin más datos') + '</span><small>' + esc([c.telefono, c.correo].filter(Boolean).join(' · ')) + '</small></button>').join('') || '<p class="nota">' + (q ? 'Nadie con eso.' : 'Todavía no hay nadie. Pásame un correo y saco de la firma quién es, o dime «apunta a Marta, de la oficina de personal, de usted y muy breve».') + '</p>');
    d.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => { api.abierto = b.dataset.p; pon(); }; });
    const f = d.querySelector('[data-ficha]'); if (!f) return; const id = f.dataset.ficha;
    if (id) di({ que: 'historial', nombre: api.contactos.find(c => c.id === id).nombre }).then(r => { if (r.asuntos.length && f.isConnected) f.querySelector('[data-hist]').innerHTML = '<p class="et">Lo que ha pasado con esta persona</p>' + r.asuntos.reverse().map(a => '<div class="lin"><span>' + esc(a.que) + '<br><small style="color:var(--dim)">' + (a.espero ? 'Se lo pediste ' : 'Te lo pidió ') + fecha(a.dia) + (a.hecho ? ', hecho' : ', pendiente') + '</small></span></div>').join(''); }).catch(() => {});
    f.onsubmit = async e => { e.preventDefault(); try { await di({ que: 'contacto', contacto: Object.assign({ id }, Object.fromEntries(new FormData(f))) }); api.abierto = ''; await api.cargar(); pon(); } catch (x) { aviso(x.message, true); } };
    f.querySelector('[data-cierra]').onclick = () => { api.abierto = ''; pon(); };
    const x = f.querySelector('[data-quita]'); if (x) x.onclick = async () => { if (!x.dataset.va) { x.dataset.va = 1; x.textContent = '¿Seguro?'; return; } await di({ que: 'olvidar', id }); api.abierto = ''; await api.cargar(); pon(); };
    f.scrollIntoView({ block: 'nearest' });
  };
  d.innerHTML = '<div class="mem-b"><input class="cj" aria-label="Buscar en la guía" placeholder="Nombre, oficina, teléfono"><button type="button" class="b azul" data-nuevo>Añadir</button></div><div data-l></div><p class="nota">Se guarda en este PC. Si nombras a alguien, la IA de internet solo sabe su cargo, dónde trabaja y cómo escribirle; el nombre le llega oculto, y el teléfono, el correo y las notas no salen.</p>';
  d.querySelector('input').oninput = e => { q = e.target.value.trim().toLowerCase(); pon(); }; d.querySelector('[data-nuevo]').onclick = () => { api.abierto = 'nuevo'; pon(); }; pon();
};
api.pintarPendientes = async function (d, aviso, mandar) {
  await api.cargar(); const ev = (await di({ que: 'eventos', dias: 21 }).catch(() => ({ eventos: [] }))).eventos; if (!d.isConnected) return;
  const fila = a => '<div class="lin"><span style="flex:1;overflow-wrap:anywhere"><b>' + esc(a.que) + '</b><br><small style="color:var(--dim)">' + esc([a.quien, a.para ? 'para ' + fecha(a.para) : (a.espero ? 'se lo pediste ' : 'te lo pidió ') + fecha(a.dia)].filter(Boolean).join(', ')) + '</small></span><button type="button" class="b sec mini" data-resp="' + a.id + '">' + (a.espero ? 'Recordárselo' : 'Preparar respuesta') + '</button><button type="button" class="b azul mini" data-ya="' + a.id + '">Hecho</button></div>';
  const mio = api.abiertos.filter(a => !a.espero), suyo = api.abiertos.filter(a => a.espero);
  d.innerHTML = '<section class="bloque"><p class="et">Lo que te piden</p>' + (mio.map(fila).join('') || '<p class="nota">Nada pendiente. Pásame los correos que te lleguen y apunto aquí lo que piden y para cuándo.</p>') + '</section><section class="bloque"><p class="et">Lo que esperas de otros</p>' + (suyo.map(fila).join('') || '<p class="nota">Nada. Dime «le he pedido a Marta el listado» y te aviso si pasan los días sin respuesta.</p>') + '</section>' +
    '<section class="bloque"><p class="et">Calendario, próximas tres semanas</p>' + (ev.map(e => '<div class="lin"><span style="flex:1;overflow-wrap:anywhere"><b>' + esc(e.que) + '</b><br><small style="color:var(--dim)">' + fecha(e.dia) + (e.hora ? ', a las ' + e.hora : '') + (e.donde ? ', ' + esc(e.donde) : '') + '</small></span>' + (e.google ? '<button type="button" class="b sec mini" data-g="' + esc(e.google) + '">A Google</button><button type="button" class="b sec mini" data-qe="' + e.id + '">Quitar</button>' : '') + '</div>').join('') || '<p class="nota">Nada apuntado. Dime «pon una reunión el jueves a las diez».</p>') + '</section>';
  const otra = () => api.pintarPendientes(d, aviso, mandar), todos = (s, f) => d.querySelectorAll(s).forEach(b => { b.onclick = () => f(b); });
  todos('[data-ya]', b => di({ que: 'hecho_asunto', id: b.dataset.ya }).then(otra)); todos('[data-qe]', b => di({ que: 'olvidar', id: b.dataset.qe }).then(otra)); todos('[data-g]', b => di({ que: 'web', url: b.dataset.g }).catch(e => aviso(e.message, true)));
  todos('[data-resp]', b => { const a = api.abiertos.find(x => x.id === b.dataset.resp); mandar(a.espero ? 'Prepárame un correo breve y amable a ' + (a.quien || 'quien corresponda') + ' para recordarle esto que le pedí: ' + a.que : 'Prepárame la respuesta a ' + (a.quien || 'quien lo pidió') + ' sobre: ' + a.que); });
};

/* ---------- consumo y tiempo ---------- */
const barra = (t, v, n) => '<div class="m"><span>' + esc(t) + '</span><u style="--v:' + v + '%"></u><span>' + n + '</span></div>';
api.pintarConsumo = async function (d) {
  const g = window.CONSUMO ? CONSUMO.gemini() : []; let l = {}; if (pc) try { l = await NUBE.orden({ que: 'limites' }); } catch (e) { /* sin esas cuentas no hay nada que preguntar */ }
  const hora = s => { const x = new Date(s * 1000); return x.toDateString() === new Date().toDateString() ? 'a las ' + x.toTimeString().slice(0, 5) : 'el ' + x.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }); };
  const plan = (k, n) => l[k] ? '<p class="et">' + n + '</p>' + l[k].ventanas.map(v => barra(v.que, v.usado, v.usado + ' %') + (v.vuelve > Date.now() / 1000 ? '<small>Se renueva ' + hora(v.vuelve) + '</small>' : '')).join('') : NUBE.lista(k) ? '<p class="et">' + n + '</p><small>Lo sabré cuando conteste una vez.</small>' : '';
  d.innerHTML = '<h2>Consumo</h2><p class="et">Gemini, hoy</p>' + (g.map(x => x.tope ? barra(x.nombre, Math.min(100, Math.round(x.n / x.tope * 100)), x.n + ' de ' + x.tope) : '<div class="m dos"><span>' + esc(x.nombre) + '</span><span>' + (x.lleno ? 'tope alcanzado' : x.n + (x.n === 1 ? ' petición' : ' peticiones')) + '</span></div>').join('') || '<small>Sin usar todavía.</small>') + (pc ? plan('claude', 'Claude') + plan('chatgpt', 'ChatGPT') : '') + '<small class="al-pie">Google no dice cuánto queda: cuento lo que gasto yo. Su día empieza sobre las nueve de la mañana.</small>';
};
const ICONO = c => {
  const nube = '<path d="M7 17h10a3.600 3.600 0 0 0 .4-7.200A5.400 5.400 0 0 0 7 9.300 3.900 3.900 0 0 0 7 17z"/>', sol = '<circle cx="12" cy="12" r="4.200"/><path d="M12 3v2.200M12 18.800V21M3 12h2.200M18.800 12H21M5.600 5.600l1.600 1.600M16.800 16.800l1.600 1.600M18.400 5.600l-1.600 1.600M7.200 16.800l-1.600 1.600"/>';
  const luna = '<path d="M19 14.500A7.600 7.600 0 0 1 9.500 5 7.600 7.600 0 1 0 19 14.500z"/>', h = new Date().getHours(), noche = h < 7 || h > 20;
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (c <= 1 ? (noche ? luna : sol) : c <= 48 ? nube : '<g transform="translate(0 -3)">' + nube + '</g>' + (c >= 95 ? '<path d="M12.500 15l-2 3.500h3L11.500 22"/>' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? '<path d="M8 18.500v.1M12 20v.1M16 18.500v.1M10 22v.1M14 22v.1"/>' : '<path d="M8.500 17l-1 3.500M12.500 17l-1 3.500M16.500 17l-1 3.500"/>')) + '</svg>';
};
/** El tiempo, en pequeño: ahora, y las próximas horas con una columna por hora según lo que pueda llover. */
api.tiempo = async function (abrirAjustes) {
  const d = $('#tiempo'); if (!pc || !d) return; let t; try { t = await di({ que: 'horas' }); } catch (e) { d.hidden = !/ciudad/.test(e.message); if (!d.hidden) { d.innerHTML = '<span class="t-s">Pon tu ciudad y verás aquí el tiempo</span>'; d.onclick = abrirAjustes; } return; }
  d.hidden = false; d.onclick = null; d.title = t.sitio + ', ' + t.es;
  d.innerHTML = '<span class="t-a">' + ICONO(t.cod) + '<b>' + t.ahora + '°</b><span class="t-s">' + esc(t.di) + '</span></span><span class="t-h">' + t.horas.map((h, i) => '<i' + (h.ll >= 40 ? ' class="ll"' : '') + ' title="' + h.hora + ':00, ' + h.t + '°, lluvia ' + h.ll + ' %"><u style="height:' + Math.max(4, h.ll) + '%"></u><em>' + (i % 2 ? '' : h.hora) + '</em></i>').join('') + '</span>';
};
return api;
})();
