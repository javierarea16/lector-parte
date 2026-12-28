/* La memoria (solo en el programa de Windows): carpetas con archivos, qué es cada una y buscar dentro de ellos sin internet.
   Los archivos, el índice y los permisos los lleva pc/memoria.py. Aquí solo está la pantalla. */
window.MEMORIA = (function () {
'use strict';
const api = { pc: location.hostname === '127.0.0.1', carpeta: '', busqueda: null };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const peso = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(1).replace('.', ',') + ' MB';
const CAIDO = 'El programa no responde. Ciérralo y ábrelo otra vez.';
async function pedir(url, opciones) {
  let r; try { r = await fetch(url, Object.assign({ method: 'POST' }, opciones)); } catch (e) { throw new Error(CAIDO); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'No he podido hacerlo.'); return j;
}
api.orden = d => pedir('/api/memoria', { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
api.leer = f => pedir('/api/memoria/leer?nombre=' + encodeURIComponent(f.name), { headers: { 'Content-Type': 'application/octet-stream' }, body: f });
api.subir = (carpeta, f) => pedir('/api/memoria/subir?carpeta=' + encodeURIComponent(carpeta) + '&nombre=' + encodeURIComponent(f.name), { headers: { 'Content-Type': 'application/octet-stream' }, body: f });

/** Pinta la memoria en «donde». aviso(texto, mal) enseña un mensaje. */
api.pintar = async function (donde, aviso) {
  let e = null, subiendo = '', aqui = () => donde.isConnected;
  const $ = s => donde.querySelector(s), todos = (s, f) => donde.querySelectorAll(s).forEach(f);
  const hacer = async (d, dicho) => { try { const r = await api.orden(d); if (r.carpetas) e = r; if (dicho) aviso(dicho); if (aqui()) pon(); return r; } catch (x) { aviso(x.message, true); if (aqui()) pon(); return null; } };
  const segura = (b, f) => { b.onclick = () => { if (b.dataset.va) return f(); b.dataset.va = 1; const t = b.textContent; b.textContent = '¿Seguro?'; b.classList.add('mal'); setTimeout(() => { if (b.isConnected) { delete b.dataset.va; b.textContent = t; b.classList.remove('mal'); } }, 4000); }; };
  const pregunta = (tras, etiqueta, valor, boton, f) => {              // una casilla en la propia página, sin ventanas emergentes
    todos('[data-preg]', x => x.remove());
    const d = document.createElement('form'); d.dataset.preg = ''; d.className = 'mem-preg';
    d.innerHTML = '<label class="et">' + esc(etiqueta) + '<input class="cj" value="' + esc(valor) + '"></label><button class="b azul">' + boton + '</button>';
    tras.after(d); const i = d.querySelector('input'); i.focus(); i.select();
    d.onsubmit = x => { x.preventDefault(); const v = i.value.trim(); if (v) f(v); };
  };
  async function entrar(archivos) {
    const l = [...archivos]; if (!l.length || subiendo) return;
    if (!api.carpeta) return aviso('Abre antes la carpeta donde lo quieres guardar, o crea una.', true);
    const c = api.carpeta, mal = []; let bien = 0;
    for (const f of l) {
      subiendo = 'Guardando ' + (bien + mal.length + 1) + ' de ' + l.length + ': ' + f.name; if (aqui()) pon();
      try { await api.subir(c, f); bien++; } catch (x) { mal.push(x.message); if (x.message === CAIDO) break; }
    }
    subiendo = ''; await hacer({ que: 'estado' });
    aviso((bien ? (bien === 1 ? 'Guardado.' : 'Guardados ' + bien + ' archivos.') : '') + (mal.length ? ' ' + mal.slice(0, 2).join(' ') : ''), !!mal.length);
  }
  function archivo(a) {
    const nota = a.estado === 'leyendo' ? 'leyéndolo…' : a.estado === 'escaneado, sin texto' ? 'escaneado: no puedo buscar dentro' : a.estado === 'no se busca dentro' ? 'guardado, pero no busco dentro' : a.estado;
    return '<div class="lin mem-a" data-r="' + esc(a.ruta) + '"><span style="flex:1;overflow-wrap:anywhere">' + esc(a.nombre) + '<br><small style="color:var(--dim)">' + peso(a.peso) + (nota ? ' · ' + esc(nota) : '') + '</small></span>' +
      '<button class="b sec mini" data-ab>Abrir</button><button class="b sec mini" data-mo>Mover</button><button class="b sec mini" data-no>Nombre</button><button class="b sec mini" data-qu>Quitar</button></div>';
  }
  const carpeta = c => '<button class="mem-c" data-c="' + esc(c.ruta) + '"><b>' + esc(c.nombre) + '</b><span>' + esc(c.es || 'Sin descripción') + '</span><small>' + (c.archivos === 1 ? '1 archivo' : c.archivos + ' archivos') + ' · ' + (c.fuera ? 'puede salir a internet' : 'solo en este PC') + '</small></button>';
  function resultados(r) {
    return '<section class="bloque"><p class="et">Lo que hay sobre «' + esc(r.que) + '»</p>' + (r.trozos.map(t => '<div class="lin mem-t" data-r="' + esc(t.ruta) + '"><span style="flex:1;overflow-wrap:anywhere"><b>' + esc(t.nombre) + '</b>' + (t.donde ? ', ' + esc(t.donde) : '') + '<br><small style="color:var(--dim)">' + esc(t.carpeta) + '</small><br>' + esc(t.texto.length > 330 ? t.texto.slice(0, 330) + '…' : t.texto) + '</span><button class="b sec mini" data-ab>Abrir</button></div>').join('') || '<p class="vacio">No encuentro nada con esas palabras.</p>') +
      '<div class="acciones"><button class="b sec" data-limpia>Volver a las carpetas</button></div></section>';
  }
  function pon() {
    const c = e.carpetas.find(x => x.ruta === api.carpeta); if (!c) api.carpeta = '';
    const hijas = e.carpetas.filter(x => x.ruta.split('/').slice(0, -1).join('/') === api.carpeta), arch = e.archivos.filter(a => a.carpeta === api.carpeta);
    const migas = api.carpeta ? '<nav class="mem-m"><button data-c="">Memoria</button>' + api.carpeta.split('/').map((x, i, l) => ' › <button data-c="' + esc(l.slice(0, i + 1).join('/')) + '">' + esc(x) + '</button>').join('') + '</nav>' : '';
    donde.innerHTML = '<form class="mem-b"><input class="cj" id="mem-q" placeholder="Buscar dentro de los archivos" aria-label="Buscar en la memoria" value="' + esc(api.busqueda ? api.busqueda.que : '') + '"><button class="b sec">Buscar</button></form>' +
      (e.otra ? '<div class="alerta"><b>Tienes tu memoria en otra carpeta de Orión</b>' + esc(e.otra) + '<div class="acciones"><button class="b azul" data-traer>Traerla aquí</button></div></div>' : '') +
      (e.onedrive ? '<div class="alerta"><b>Esta carpeta se copia a internet</b>Orión está dentro de OneDrive. Para que la memoria se quede solo en el PC, cierra Orión y mueve su carpeta a otro sitio, por ejemplo C:\\Orión.</div>' : '') +
      (api.busqueda ? resultados(api.busqueda) : migas +
      (c ? '<section class="bloque"><label class="et" for="mem-es">Qué hay en esta carpeta</label><input class="cj" id="mem-es" maxlength="300" placeholder="Por ejemplo: informe anual de la nave 2, con sus presupuestos" value="' + esc(c.es) + '">' +
        '<label class="casilla"><input type="checkbox" id="mem-fuera"' + (c.fuera ? ' checked' : '') + '><span>Las IA de internet pueden leer esta carpeta<br><small style="color:var(--dim)">Sin marcar, solo la usa la IA de este PC. No la marques si hay nombres o datos confidenciales.</small></span></label></section>' : '') +
      (hijas.length ? '<div class="mem-l">' + hijas.map(carpeta).join('') + '</div>' : '') +
      (c ? '<section class="bloque mem-s"><p style="margin:0">' + (subiendo ? esc(subiendo) : 'Arrastra aquí los archivos: PDF, Word, Excel, texto o imágenes') + '</p><div class="acciones"><button class="b azul" data-sube' + (subiendo ? ' disabled' : '') + '>Elegir archivos</button></div><input type="file" multiple hidden></section>' : '') +
      (arch.length ? '<section class="bloque">' + arch.map(archivo).join('') + '</section>' : '') +
      (!c && !hijas.length ? '<section class="bloque"><p style="margin-top:0">Crea una carpeta para cada asunto, di qué es y mete dentro sus archivos. Luego pregúntame por ellos.</p></section>' : '') +
      (c ? '' : '<section class="bloque" data-sig></section>') +
      '<div class="acciones" data-pie><button class="b ' + (c ? 'sec' : 'azul') + '" data-nueva>' + (c ? 'Carpeta dentro de esta' : 'Nueva carpeta') + '</button>' + (c ? '<button class="b sec" data-renombra>Cambiar nombre</button><button class="b sec" data-quita>Quitar carpeta</button>' : '') + '<button class="b sec" data-win>Ver en Windows</button></div>' +
      '<p class="nota">Está en ' + esc(e.sitio) + '. Lo que quites va a la Papelera de Windows.' + (e.leyendo ? ' Leyendo ' + e.leyendo + (e.leyendo === 1 ? ' archivo.' : ' archivos.') : '') + '</p>');
    $('.mem-b').onsubmit = x => { x.preventDefault(); const q = $('#mem-q').value.trim(); if (q) api.buscar(q).then(() => aqui() && pon(), z => aviso(z.message, true)); else { api.busqueda = null; pon(); } };
    todos('[data-c]', b => b.onclick = () => { api.carpeta = b.dataset.c; pon(); });
    todos('[data-r]', l => {
      const r = l.dataset.r, b = s => l.querySelector(s);
      b('[data-ab]').onclick = () => api.orden({ que: 'abrir', ruta: r }).catch(x => aviso(x.message, true));
      if (!b('[data-mo]')) return;
      b('[data-no]').onclick = () => pregunta(l, 'Nombre nuevo', r.split('/').pop(), 'Cambiar', v => hacer({ que: 'renombrar', ruta: r, nombre: v }));
      b('[data-mo]').onclick = () => {
        todos('[data-preg]', x => x.remove()); const d = document.createElement('div'); d.dataset.preg = ''; d.className = 'mem-preg';
        d.innerHTML = '<label class="et">Mover a<select class="cj"><option value="">Elige carpeta</option>' + e.carpetas.filter(x => x.ruta !== api.carpeta).map(x => '<option value="' + esc(x.ruta) + '">' + esc(x.ruta.replace(/\//g, ' › ')) + (x.fuera ? ' (puede salir a internet)' : '') + '</option>').join('') + '</select></label>';
        l.after(d); d.querySelector('select').onchange = x => x.target.value && hacer({ que: 'mover', ruta: r, carpeta: x.target.value }, 'Movido.');
      };
      segura(b('[data-qu]'), () => hacer({ que: 'quitar', ruta: r }, 'Está en la Papelera de Windows.'));
    });
    if ($('[data-limpia]')) $('[data-limpia]').onclick = () => { api.busqueda = null; pon(); };
    if ($('[data-traer]')) $('[data-traer]').onclick = x => { x.target.disabled = true; x.target.textContent = 'Copiando…'; hacer({ que: 'traer' }, 'Ya está aquí. La de la otra carpeta sigue donde estaba.'); };
    if (api.busqueda) return;
    significado(); $('[data-win]').onclick = () => api.orden({ que: 'abrir', ruta: api.carpeta }).catch(x => aviso(x.message, true));
    $('[data-nueva]').onclick = () => pregunta($('[data-pie]'), 'Nombre de la carpeta', '', 'Crear', async v => { const r = await hacer({ que: 'crear', nombre: v, ruta: api.carpeta }); if (r) { api.carpeta = r.nueva; pon(); const i = $('#mem-es'); if (i) i.focus(); } });
    if (!c) return;
    $('#mem-es').onchange = () => hacer({ que: 'describir', ruta: c.ruta, es: $('#mem-es').value }, 'Apuntado.');
    $('#mem-fuera').onchange = x => hacer({ que: 'describir', ruta: c.ruta, fuera: x.target.checked }, x.target.checked ? 'Las IA de internet ya pueden leer esta carpeta. Sus subcarpetas se marcan aparte.' : 'Ahora solo la usa la IA de este PC.');
    $('[data-renombra]').onclick = () => pregunta($('[data-pie]'), 'Nombre nuevo de la carpeta', c.nombre, 'Cambiar', async v => { const r = await hacer({ que: 'renombrar', ruta: c.ruta, nombre: v }); if (r) { api.carpeta = r.nueva; pon(); } });
    segura($('[data-quita]'), () => { api.carpeta = c.ruta.split('/').slice(0, -1).join('/'); hacer({ que: 'quitar', ruta: c.ruta }, 'Está en la Papelera de Windows.'); });
    const f = $('input[type=file]'); $('[data-sube]').onclick = () => f.click(); f.onchange = () => entrar(f.files);
  }
  /* buscar por el significado: un modelo pequeño que se descarga una vez y trabaja dentro del PC */
  async function significado(accion) {
    const d = $('[data-sig]'); if (!d) return; let s;
    try { s = await api.orden({ que: 'significado', accion: accion || 'estado' }); } catch (x) { return aviso(x.message, true); }
    if (!d.isConnected) return;
    d.innerHTML = '<p class="et">Buscar por el significado</p><p class="nota">' + (s.bajando ? 'Descargando: ' + peso(s.van) + ' de ' + peso(s.total) + '.' : s.lista ? 'Encendido: encuentro lo que quieres decir aunque uses otras palabras. No sale nada de este PC.' : (s.fallo ? esc(s.fallo) + ' ' : '') + 'Si preguntas «quién arregla el tejado», encuentro también «el contratista de la cubierta». Todo se queda en este PC.') + '</p><div class="acciones"><button type="button" class="b ' + (s.bajando ? 'sec' : s.lista ? 'mal' : 'azul') + '">' + (s.bajando ? 'Parar' : s.lista ? 'Quitarlo' : (s.van ? 'Seguir descargando' : 'Descargar') + ' (' + peso(s.total) + ')') + '</button></div>';
    d.querySelector('button').onclick = () => significado(s.bajando ? 'cortar' : s.lista ? 'quitar' : 'instalar');
    if (s.bajando) setTimeout(() => d.isConnected && significado(), 1500);
  }
  donde.ondragover = x => { x.preventDefault(); const s = $('.mem-s'); if (s) s.classList.add('on'); };
  donde.ondragleave = x => { const s = $('.mem-s'); if (s && !donde.contains(x.relatedTarget)) s.classList.remove('on'); };
  donde.ondrop = x => { x.preventDefault(); entrar(x.dataTransfer.files); };
  try { e = await api.orden({ que: 'estado' }); } catch (x) { return aviso(x.message, true); }
  if (aqui()) pon();
  // mientras lee archivos nuevos, se va actualizando, salvo que se esté escribiendo
  (async function sigue() {
    await new Promise(z => setTimeout(z, 2000)); if (!aqui()) return;
    if (e.archivos.some(a => a.estado === 'leyendo') && !subiendo) { try { e = await api.orden({ que: 'estado' }); if (aqui() && !donde.contains(document.activeElement) && !$('[data-preg]')) pon(); } catch (x) { return; } }
    sigue();
  })();
};
/** Busca en todo, sin IA y sin que salga nada de este PC. */
api.buscar = async function (q, carpeta) {
  const r = await api.orden({ que: 'consultar', buscar: q, carpeta: carpeta || '', dentro: true, tope: 12000 });
  api.busqueda = { que: q, trozos: r.trozos.slice(0, 12) }; return api.busqueda;
};
return api;
})();
