/* QR común entre los programas y la web.
   Cada código es: PM1 <número> <total> <lote> <suma> <datos>
   Datos = JSON comprimido (zlib) en base32. Solo mayúsculas, números y espacios: así un lector USB
   lo escribe igual con el teclado en español. También reúne los de vehículos (GSVEH1). */
window.QR = (function () {
'use strict';
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function aB32(u) { let s = '', v = 0, n = 0; for (const x of u) { v = (v << 8) | x; n += 8; while (n >= 5) { s += B32[(v >>> (n - 5)) & 31]; n -= 5; } v &= (1 << n) - 1; } if (n) s += B32[(v << (5 - n)) & 31]; return s; }
function deB32(s) { const out = []; let v = 0, n = 0; for (const c of s) { const i = B32.indexOf(c); if (i < 0) throw new Error('Código dañado'); v = (v << 5) | i; n += 5; if (n >= 8) { out.push((v >>> (n - 8)) & 255); n -= 8; } v &= (1 << n) - 1; } return new Uint8Array(out); }
function crc(u) { let c = ~0; for (const x of u) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return (~c >>> 0).toString(16).toUpperCase().padStart(8, '0'); }
async function flujo(bytes, Clase) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Clase('deflate'))).arrayBuffer()); }
const RE = /PM1 (\d+) (\d+) ([0-9A-F]{4}) ([0-9A-F]{8}) ([A-Z2-7]+)/g;
const RE_VEH = /GSVEH(\d+) ([ZJ]) (\d+)\/(\d+) ([0-9a-f]{4}) ([A-Za-z0-9+/=]+)/g;

async function codificar(obj, tam) {
  if (!window.CompressionStream) throw new Error('Este navegador es antiguo y no puede sacar los códigos. Actualiza el móvil.');
  const z = await flujo(new TextEncoder().encode(JSON.stringify(obj)), CompressionStream);
  const b = aB32(z), T = tam || 480, n = Math.max(1, Math.ceil(b.length / T)), suma = crc(z);
  const lote = Math.floor(Math.random() * 65536).toString(16).toUpperCase().padStart(4, '0');
  return Array.from({ length: n }, (_, k) => 'PM1 ' + (k + 1) + ' ' + n + ' ' + lote + ' ' + suma + ' ' + b.slice(k * T, (k + 1) * T));
}
/** Añade lo leído a «acum» y devuelve el envío más completo. */
function juntar(texto, acum) {
  let m; RE.lastIndex = 0; RE_VEH.lastIndex = 0;
  while ((m = RE.exec(texto))) { const L = acum[m[3] + m[4]] = acum[m[3] + m[4]] || { n: +m[2], lote: m[3], suma: m[4], t: {} }; L.t[+m[1]] = m[5]; }
  while ((m = RE_VEH.exec(texto))) { const L = acum[m[5]] = acum[m[5]] || { n: +m[4], modo: m[2], veh: 1, t: {} }; L.t[+m[3]] = m[6]; }
  return Object.values(acum).sort((a, b) => falta(a) - falta(b))[0];
}
const partes = L => Array.from({ length: L.n }, (_, i) => 'PM1 ' + (i + 1) + ' ' + L.n + ' ' + L.lote + ' ' + L.suma + ' ' + L.t[i + 1]);
const falta = L => L.n - Object.keys(L.t).length;
async function decodificar(L) {
  let b = ''; for (let i = 1; i <= L.n; i++) b += L.t[i];
  if (!window.DecompressionStream) throw new Error('Este navegador es antiguo y no puede leer estos códigos. Actualiza el móvil.');
  let u;
  if (L.veh) { const s = atob(b); u = Uint8Array.from(s, c => c.charCodeAt(0)); if (L.modo === 'J') return JSON.parse(new TextDecoder().decode(u)); }
  else { u = deB32(b); if (crc(u) !== L.suma) throw new Error('Los códigos no se han leído bien; prueba otra vez'); }
  return JSON.parse(new TextDecoder().decode(await flujo(u, DecompressionStream)));
}

/** Cámara, foto o archivo dentro de «caja». Llama a alTener(datos) cuando está todo leído. Devuelve la función que la para. */
function lector(caja, alTener) {
  caja.innerHTML = '<div class="camara"><video playsinline muted></video><div class="marco"></div></div><div class="progreso"></div><p class="peq" data-msg style="text-align:center"></p>' +
    '<div class="acciones"><label class="b sec" style="text-align:center">Hacer foto<input type="file" accept="image/*" capture="environment" data-foto hidden></label>' +
    '<label class="b sec" style="text-align:center">Abrir archivo<input type="file" accept=".txt,text/plain" data-arch hidden></label></div>';
  const video = caja.querySelector('video'), cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  const msg = t => { caja.querySelector('[data-msg]').textContent = t; };
  let acum = {}, stream = null, vivo = true, hecho = false;
  const parar = () => { vivo = false; if (stream) stream.getTracks().forEach(t => t.stop()); };
  async function texto(t) {
    if (hecho) return;
    const L = juntar(t, acum);
    if (!L) return msg('Ese código no es de los programas');
    caja.querySelector('.progreso').innerHTML = Array.from({ length: L.n }, (_, i) => '<i class="' + (L.t[i + 1] ? 'si' : '') + '"></i>').join('');
    const f = Array.from({ length: L.n }, (_, i) => i + 1).filter(i => !L.t[i]);
    msg('Leídos ' + (L.n - f.length) + ' de ' + L.n + (f.length ? '. Faltan: ' + f.slice(0, 12).join(', ') + (f.length > 12 ? '…' : '') : ''));
    if (falta(L)) return;
    hecho = true;
    let d;
    try { d = await decodificar(L); } catch (e) { hecho = false; acum = {}; return msg(e.message); }
    parar(); alTener(d, partes(L));
  }
  const mirar = (src, w, h, sx, sy, sl) => {
    cv.width = w; cv.height = h;
    if (sl) cx.drawImage(src, sx, sy, sl, sl, 0, 0, w, h); else cx.drawImage(src, 0, 0, w, h);
    const r = jsQR(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
    return r && r.data;
  };
  caja.querySelector('[data-arch]').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(texto); };
  caja.querySelector('[data-foto]').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image();
    img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)); const t = mirar(img, Math.round(img.width * k), Math.round(img.height * k)); URL.revokeObjectURL(img.src); if (t) texto(t); else msg('No se ve ningún código en la foto; acércate más'); };
    img.src = URL.createObjectURL(f);
  };
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) msg('Este navegador no deja usar la cámara: usa «Hacer foto».');
  else navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }).then(s => {
    if (!vivo) { s.getTracks().forEach(t => t.stop()); return; }
    stream = s; video.srcObject = s; video.play();
    let ultimo = '';
    (function paso() {
      if (!vivo) return;
      if (video.readyState >= 2) {
        const vw = video.videoWidth || 640, vh = video.videoHeight || 480, k = Math.min(1, 960 / Math.max(vw, vh)), l = Math.min(vw, vh) * 0.7;
        const t = mirar(video, Math.round(vw * k), Math.round(vh * k)) || mirar(video, 720, 720, (vw - l) / 2, (vh - l) / 2, l);
        if (t && t !== ultimo) { ultimo = t; if (navigator.vibrate) navigator.vibrate(40); texto(t); }
      }
      setTimeout(() => requestAnimationFrame(paso), 60);
    })();
  }).catch(() => msg('No se puede usar la cámara: usa «Hacer foto» o «Abrir archivo».'));
  return parar;
}

/** Enseña los códigos en «caja». Devuelve la función que para el paso automático. */
function ensenar(caja, textos, archivo) {
  let i = 0, auto = null;
  caja.innerHTML = '<div class="qr" data-q></div><p data-n style="text-align:center;font-weight:600"></p>' +
    (textos.length > 1 ? '<div class="acciones"><button class="b sec" data-m="-1">◀</button><button class="b sec" data-a>Pasar solos</button><button class="b sec" data-m="1">▶</button></div>' : '') +
    '<div class="acciones"><button class="b sec" data-f>Descargar archivo</button></div>';
  const pinta = () => {
    const q = qrcode(0, 'L'); q.addData(textos[i], 'Alphanumeric'); q.make();
    caja.querySelector('[data-q]').innerHTML = q.createImgTag(6, 24);
    caja.querySelector('[data-n]').textContent = 'Código ' + (i + 1) + ' de ' + textos.length;
  };
  const mover = k => { i = (i + k + textos.length) % textos.length; pinta(); };
  const parar = () => { clearInterval(auto); auto = null; };
  caja.querySelectorAll('[data-m]').forEach(b => b.onclick = () => mover(+b.dataset.m));
  const a = caja.querySelector('[data-a]');
  if (a) a.onclick = () => { if (auto) { parar(); a.textContent = 'Pasar solos'; } else { auto = setInterval(() => mover(1), 2500); a.textContent = 'Parar'; } };
  caja.querySelector('[data-f]').onclick = () => { const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob([textos.join('\n')], { type: 'text/plain' })); l.download = archivo; l.click(); };
  pinta();
  return parar;
}
return { codificar, juntar, decodificar, lector, ensenar };
})();
