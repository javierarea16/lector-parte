/* La escena de Orión: los cinco de Javier alrededor de la hoguera, saliendo de lo negro. Son sus imágenes, cortadas en piezas (arte/hoguera.py y arte/baile.py) y movidas aquí.
   HOGUERA.montar(atras, fuego, delante): todo se pinta en «fuego»; las otras dos ya no hacen falta.
   .estado('reposo'|'escucha'|'piensa'|'busca'|'trabaja'|'habla'|'error'); .quien([gemini, claude, chatgpt, local]) quién trabaja; .colores([[r,g,b]…]) el de cada uno;
   .color([r,g,b]) tiñe las puntas de la llama; .sitio(x, suelo, alto) en píxeles; .destino({x,y}|null) adónde vuelan las chispas; .nivel(0..1) volumen de la voz; .golpe() llamarada.
   .campo(true|null): con campamento están los cinco; sin él, Orión y su fuego.
   Medidas: los píxeles de la imagen de los cinco (1672x941), con el fuego en FX,FY. */
window.HOGUERA = (function () {
'use strict';
const COMUN = `precision highp float;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),g=fract(p);g=g*g*(3.-2.*g);return mix(mix(h(i),h(i+vec2(1,0)),g.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),g.x),g.y);}
float b(vec2 p){return n(p)*.52+n(p*2.03+7.)*.28+n(p*4.1+3.)*.14+n(p*8.3)*.06;}
vec3 fin(vec3 c){c=max(c,0.)*1.3;c=c*(1.+c*.22)/(1.+c);c=pow(c,vec3(.4545));return c*c*(3.-2.*c)*.45+c*.55;}
`;
const VQ = 'attribute vec2 p;uniform vec4 q;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(q.xy+q.zw*u,0.,1.);}';
/* La llama de la imagen, subiendo: dos copias que se deslizan hacia arriba y se relevan, deshechas por el ruido. */
const LLAMA = `precision highp float;varying vec2 u;uniform sampler2D im,ru;float b(vec2 p){return texture2D(ru,p/16.).r;}
uniform float t,al,luz,frio,esp;uniform vec3 c;
vec3 toma(vec2 q,float a){float y=q.y;q.x+=(b(vec2(q.x*7.+a*3.,y*4.-t*1.5))-.5)*(.03+.17*y);q.y-=a*.16*smoothstep(.12,.55,y)+(b(vec2(q.x*9.,y*5.-t*2.1))-.5)*.10*y;
  vec2 e=smoothstep(vec2(0.),vec2(.03),q)*smoothstep(vec2(1.),vec2(.95,.76),q);return texture2D(im,clamp(q,0.,1.)).rgb*e.x*e.y;}
void main(){vec2 q=vec2((u.x-.5)*1.25*esp+.5,u.y*1.12/al);float a=fract(t*.85),k=fract(t*.85+.5);vec3 z=toma(q,a)*(1.-abs(a*2.-1.))+toma(q,k)*(1.-abs(k*2.-1.));
  z=pow(z,vec3(1.12))*luz*(.92+.16*b(vec2(q.x*5.,q.y*3.-t*3.)));float l=max(z.r,max(z.g,z.b));z.g*=mix(.50,1.,smoothstep(.15,.95,l));z.b*=mix(.35,1.,l);z=mix(z,c*l*1.1,smoothstep(.40,.95,q.y)*.34*(1.-smoothstep(.35,.80,l))+(1.-smoothstep(.0,.30,l))*.14);
  z=mix(z,vec3(l*.35),frio);gl_FragColor=vec4(z,min(1.,l*.85));}`;
const LUNA = COMUN + `varying vec2 u;
float cr(vec2 p,float e,float s){vec2 i=floor(p*e);float r=0.;for(int a=-1;a<2;a++)for(int o=-1;o<2;o++){vec2 k=i+vec2(a,o);if(h(k+s)<.45)continue;vec2 c=k+.25+.5*vec2(h(k+s+3.1),h(k+s+7.7));float m=.16+.26*h(k+s+1.7),d=length(p*e-c)/m;r+=(smoothstep(1.25,1.,d)*smoothstep(.72,1.,d)*1.1-smoothstep(1.,.2,d)*.75)*m*2.;}return r;}
float al(vec2 p){return b(p*2.3+4.)*.9+b(p*7.)*.22+cr(p,2.6,1.)*.16+cr(p,5.5,5.)*.10+cr(p,11.,9.)*.055;}
void main(){vec2 p=(u*2.-1.)*1.02;float r=dot(p,p);if(r>1.04){gl_FragColor=vec4(0.);return;}
  float z=sqrt(max(1.-r,0.));vec2 s=p/(.62+.38*z);vec2 e=vec2(.008,0.);float a=al(s);vec3 N=normalize(vec3(p.x-(al(s+e.xy)-a)*22.*z,p.y-(al(s+e.yx)-a)*22.*z,z+.25));
  float l=max(dot(N,normalize(vec3(-.62,.40,.68))),0.),ma=smoothstep(.42,.66,b(s*1.45+vec2(2.3,.4)));
  vec3 c=mix(vec3(.92,.90,.84),vec3(.44,.47,.56),ma)*(.78+.34*b(s*9.));c*=.055+1.25*l;
  gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),smoothstep(1.03,.97,r));}`;
/* Lo que asoma de la noche: el humo caliente encima del fuego, unas estrellas y la luna. A los lados, nada. */
const FONDO = COMUN + `varying vec2 u;uniform vec4 v;uniform float t,ve,f;uniform vec3 c,lu;uniform sampler2D humo,luna;
void main(){vec2 p=v.xy+v.zw*u,o=(p-vec2(0.,-330.))/vec2(760.,430.);float ce=exp(-dot(o,o)*1.9);vec3 z=texture2D(humo,u).rgb;z*=z;
  vec2 g=p/46.,i=floor(g),r=fract(g)-.5;float a=h(i);if(a>.80){vec2 k=(vec2(h(i+3.7),h(i+9.1))-.5)*.7;float m=h(i+1.3);z+=mix(vec3(.7,.82,1.),vec3(1.,.82,.62),h(i+5.))*(.10+.75*m*m)*(.65+.35*sin(t*(.5+m*1.3)+a*90.))*smoothstep(.05*(.5+m),0.,length(r-k))*smoothstep(.12,.7,ce)*smoothstep(-330.,-520.,p.y);}
  vec2 m=(p-lu.xy)/lu.z;float d=length(m);z+=vec3(.42,.52,.80)*(.075*exp(-d*.75)+.10*exp(-d*d*.5));if(d<1.05){vec4 L=texture2D(luna,m*vec2(.49,-.49)+.5);z=mix(z,L.rgb*L.rgb*.70,L.a);}
  gl_FragColor=vec4(sqrt(z)*ve+(h(gl_FragCoord.xy+fract(t))-.5)/300.*step(.003,z.r+z.b),1.);}`;
const HUMO = COMUN + `varying vec2 u;uniform vec4 v;uniform float t,f;uniform vec3 c;
void main(){vec2 p=v.xy+v.zw*u;p.y=-p.y;vec2 q=p/300.;float w=b(q*1.1+vec2(0.,-t*.10)),k=b(vec2(q.x*1.7+w*1.8,q.y*1.0-t*.22)+4.),s=exp(-pow(p.x/(250.+p.y*.45+f*120.),2.))*smoothstep(-40.,160.,p.y)*smoothstep(1050.,260.,p.y);
  gl_FragColor=vec4(sqrt(mix(vec3(.55,.16,.05),c*.6,.35)*smoothstep(.30,.85,k)*s*(.003+.026*f)),1.);}`;
/* Una pieza de imagen. Su luz ya viene pintada: lo cálido (el fuego) late con la llama, lo frío (la luna) toma el color de cada uno. */
const VT = 'attribute vec4 p;uniform vec4 m;varying vec2 u,P;void main(){u=p.zw;P=p.xy;gl_Position=vec4(m.x+m.y*p.x,m.z-m.w*p.y,0.,1.);}';
const PIEZA = `precision highp float;varying vec2 u,P;uniform sampler2D im;uniform vec3 co,fg;uniform vec4 lz;uniform vec2 px;uniform float ap,frio,pie,esp;uniform vec2 fu;
void main(){vec4 s=texture2D(im,u);if(s.a<.004)discard;vec3 z=s.rgb*s.rgb;float l=dot(z,vec3(.3,.5,.2)),w=clamp((s.r-s.b)*2.4+.12,0.,1.);
  vec2 d=fu-P;float di=length(d);
  if(pie<.5){z*=mix(vec3(lz.y),fg*lz.x,w);z+=co*l*(1.-w)*lz.z;}
  else{vec2 n=normalize(d);float at=texture2D(im,u+vec2(n.x*esp,n.y)*px*7.).a,a2=texture2D(im,u+vec2(n.x*esp*.6,-.8)*px*5.).a,ca=1./(.45+di*di/190000.);
    z=pow(z,vec3(1.12))*(fg*vec3(1.,.72,.50)*ca*lz.x+co*lz.y);z+=(fg*vec3(1.,.42,.12)*ca*1.05*(1.-at)+co*.55*(1.-a2))*s.a*lz.z*min(1.6,.02+l*5.);}
  z=mix(z,vec3(dot(z,vec3(.3,.5,.2)))*vec3(.7,.8,1.),frio*.8);z=z*(1.+z*.25)/(1.+z*.55);if(lz.w>0.)s.a*=smoothstep(lz.w,lz.w*.55,abs(P.x-fu.x));gl_FragColor=vec4(sqrt(z)*s.a,s.a)*ap;}`;
/* Un brillo redondo (ojos, runas), un párpado, o la esfera de Gemini por dentro. */
const BRILLO = COMUN + `varying vec2 u;uniform vec3 c;uniform float a,ti,t;
void main(){vec2 q=u*2.-1.;float d=length(q);if(d>1.)discard;if(ti<.5){gl_FragColor=vec4(c*(exp(-d*d*9.)+.28*exp(-d*3.2)*(1.-d))*a,0.);return;}
  if(ti<1.5){float m=smoothstep(1.,.55,d)*a;gl_FragColor=vec4(c*m,m);return;}
  float g=atan(q.y,q.x),s=0.;for(int i=0;i<2;i++){float k=float(i);vec2 r=vec2(g*3.2+t*(.35+k*.3)+k*9.,d*(9.-k*3.)),j=floor(r),o=fract(r)-.5;s+=step(.62,h(j+k))*smoothstep(.22,0.,length(o))*(.5+.5*sin(t*3.+h(j)*40.));}
  float e=exp(-d*d*7.)*.55+.16*exp(-pow((d-.72)/.06,2.));gl_FragColor=vec4(c*(s*.75*smoothstep(.74,.60,d)+e+.25*exp(-d*2.5)*(1.-d))*a,0.);}`;
const VP = 'attribute vec4 p;uniform vec2 r;varying float a;void main(){a=p.w;gl_Position=vec4(p.x/r.x*2.-1.,1.-p.y/r.y*2.,0.,1.);gl_PointSize=p.z;}';
const CHISPA = 'precision mediump float;varying float a;uniform vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(mix(c,vec3(1.,.9,.7),smoothstep(.5,0.,d))*(smoothstep(.4,.1,d)+.35*smoothstep(1.,.0,d))*a,0.);}';

const VS2 = 'attribute vec2 p;uniform vec4 q;varying vec2 u;void main(){u=p;gl_Position=vec4(q.xy+q.zw*(p*.5+.5),0.,1.);}';
const SOMBRA = 'precision mediump float;varying vec2 u;uniform float a;void main(){gl_FragColor=vec4(0.,0.,0.,a*smoothstep(1.,.1,length(u)));}';

//             llama, vueltas de la rueda, prisa
const RITMO = { apagada: [0, 0, .5], reposo: [.36, 0, .8], escucha: [1.05, 0, 1], piensa: [.86, 0, 1.2], busca: [.70, 0, 1], trabaja: [.84, 0, 1.4], habla: [.92, .24, 1.5], error: [.06, 0, .5] };
const mz = (a, b, u) => a + (b - a) * u, tope = (x, a, b) => Math.max(a, Math.min(b, x)), suave = u => u * u * (3 - 2 * u), quieto = matchMedia('(prefers-reduced-motion: reduce)');
const FX = 845, FY = 835, S = Math.sin, C = Math.cos, NOMBRES = ['gemini', 'claude', 'chatgpt', 'local', 'orion'];
let cansado = false, F, gl, vivo = false, listo = false, pr = {}, tx = {}, bu = {}, fb, bichos = [], baila = null, W = 0, HH = 0, calidad = 1, lentos = 0, cx = 0, sy = 0, al = 0, esc = 1, campo = null, meta = null, modo = 'reposo', antes = 0, reloj = 0, act = RITMO.reposo.slice(), col = [1, .3, .06], colM = col.slice(), cols = [[.23, .53, 1], [1, .48, .2], [.13, .84, .59], [.93, .9, .84], [1, .5, .16]], quien = [true, true, true, false], talla = 1, glo = 0, frio = 0, niv = 0, nivM = 0, rueda = 0, compas = 0, ve = 0, humoA = -1, chispas = [], enPie = 0, pesado = false;

/* ---------- los cinco, sentados ----------
   caja: dónde va su capa en la imagen. zonas: [x, y, radio x, radio y] lo que se mueve junto, alrededor de «eje». ojos: [x, y]. */
const SENTADO = {
  orion: { caja: [583, 182, 521, 622], cabeza: [[845, 290, 205, 150], [845, 372]], pelo: [[845, 400, 60, 90, 3.2], [700, 380, 110, 110, 1.6], [1000, 380, 110, 110, 1.6]], manos: [[[735, 488, 78, 74], [676, 478]], [[950, 502, 78, 74], [1008, 492]]], pecho: [845, 430, 270, 190], ojos: [[834, 293], [868, 293]], ojo: [1, .62, .12], piel: [.30, .11, .03], runa: [852, 269] },
  chatgpt: { caja: [325, 256, 321, 544], cabeza: [[490, 340, 140, 122], [470, 425]], pelo: [[375, 400, 70, 80, 3], [545, 440, 24, 34, 2]], manos: [[[532, 655, 46, 74], [514, 606]], [[492, 552, 44, 52], [540, 510]]], pecho: [440, 450, 150, 160], ojos: [[543, 382], [567, 391]], ojo: [.25, 1, .22], piel: [.26, .12, .03] },
  gemini: { caja: [1027, 253, 367, 555], cabeza: [[1185, 312, 150, 92], [1200, 392]], pelo: [[1090, 420, 80, 150, 6], [1070, 350, 60, 60, 4]], manos: [[[1296, 420, 116, 140], [1190, 520]]], pecho: [1180, 450, 130, 150], ojos: [[1200, 313]], ojo: [.75, .88, 1], piel: [.36, .19, .13], esfera: [1295, 407, 118] },
  claude: { caja: [0, 222, 494, 616], cabeza: [[222, 318, 150, 130], [180, 405]], pelo: [[232, 420, 50, 66, 2.6], [70, 420, 90, 150, 1.8]], manos: [[[300, 520, 140, 112], [240, 590]]], pecho: [150, 450, 190, 190], ojos: [[251, 373], [274, 380]], ojo: [1, .55, .20], piel: [.24, .10, .03], lentes: true },
  local: { caja: [1217, 276, 455, 568], cabeza: [[1480, 370, 190, 128], [1540, 440]], pelo: [[1455, 465, 56, 72, 2.6], [1590, 400, 90, 60, 1.6]], manos: [[[1492, 580, 78, 46], [1580, 565]]], pecho: [1560, 480, 170, 190], ojos: [[1438, 419], [1463, 405]], ojo: [1, .55, .10], piel: [.26, .11, .03], lentes: true }
}, ORDEN = ['orion', 'chatgpt', 'gemini', 'atras', 'claude', 'local'];
const peso = (z, x, y) => { const d = Math.hypot((x - z[0]) / z[2], (y - z[1]) / z[3]); return d < .62 ? 1 : d > 1.12 ? 0 : 1 - suave((d - .62) / .5); };
/** La malla de un rectángulo de imagen: x, y, u, v por punto. */
function malla(x, y, w, h, u0, v0, u1, v1, paso) {
  const nx = Math.max(2, Math.round(w / paso)), ny = Math.max(2, Math.round(h / paso)), v = new Float32Array((nx + 1) * (ny + 1) * 4), e = new Uint16Array(nx * ny * 6); let n = 0;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { v[n++] = x + w * i / nx; v[n++] = y + h * j / ny; v[n++] = u0 + (u1 - u0) * i / nx; v[n++] = v0 + (v1 - v0) * j / ny; } n = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; e[n++] = a; e[n++] = b; e[n++] = a + 1; e[n++] = a + 1; e[n++] = b; e[n++] = b + 1; }
  const m = { r: v, v: v.slice(), n: e.length, vao: gl.createVertexArray(), b: gl.createBuffer() };
  gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, e, gl.STATIC_DRAW); gl.bindVertexArray(null); return m;
}
const sube = m => { gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, m.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.v); };
function sentar(n, k) {
  const d = SENTADO[n], c = d.caja, m = malla(c[0], c[1], c[2], c[3], 0, 1, 1, 0, 17), q = m.r.length / 4, zonas = [d.cabeza[0]].concat(d.manos.map(z => z[0]), [d.pecho], d.pelo), p = zonas.map(z => Float32Array.from({ length: q }, (_, i) => peso(z, m.r[i * 4], m.r[i * 4 + 1])));
  return { n, k, d, m, p, br: 0, g: [0, 0, 0], manos: d.manos.map(() => [0, 0, 0]), parp: 1 + k, cierra: 0, mira: 0, miraM: 0, cambia: 0 };
}
/** Cómo está cada uno: g = cabeza [giro, x, y]; manos = [giro, x, y] de cada una. */
function gesto(b, t) {
  const k = b.k * 1.7, si = quien[b.k] || b.k === 4, r = S(t * 1.25 + k), g = [r * .008 + b.mira * .030, b.mira * 4, r * 1.2], m = b.manos.map((_, i) => [S(t * .8 + k + i * 2) * .025, 0, S(t * 1.1 + k + i) * 1.6]);
  if (modo === 'error' || modo === 'apagada') { g[0] = (b.n === 'orion' ? 0 : b.n === 'gemini' || b.n === 'local' ? -.06 : .06); g[2] = 13 + r; return [g, m.map(x => [x[0], 0, 8])]; }
  if (modo === 'escucha') { const s = { orion: 0, chatgpt: .05, gemini: .07, claude: .045, local: .045 }[b.n]; g[0] = s * (b.n === 'claude' || b.n === 'chatgpt' ? -1 : 1) + S(t * 1.6 + k) * .012; g[2] = -7 + r * 1.5; m.forEach((x, i) => { x[2] -= b.n === 'orion' ? 26 + S(t * 2.2 + i * 1.4) * 5 : 9; x[0] += b.n === 'orion' ? (i ? .14 : -.14) : 0; }); return [g, m]; }
  const v = si && modo !== 'reposo' ? (modo === 'trabaja' ? 2.2 : 1.6) : 1, u = t * v;
  if (b.n === 'orion') { g[0] += S(u * .43) * .016; g[2] += S(u * .9) * 1.6; m.forEach((x, i) => { x[0] += S(u * .9 + i * 2.1) * .05; x[2] += S(u * 1.15 + i * 1.3) * 6 - (v > 1 ? 8 : 0); }); }
  if (b.n === 'claude') { const l = (u * .35) % 1; g[0] += (l < .85 ? l / .85 : (1 - l) / .15) * .030 - .012; g[2] += S(u * .5) * 1.6; m[0][0] += S(u * .5 + 1) * .010; m[0][2] += S(u * .7) * 2; }
  if (b.n === 'chatgpt') { g[0] += S(u * .7) * .030; g[1] += S(u * .5) * 4; m[0][0] = S(u * 1.1) * .13 + (v > 1 ? S(u * 4) * .05 : 0); m[1][0] = Math.max(0, S(u * 3.4)) * .11 * (S(u * .6) > 0 ? 1 : .2); }
  if (b.n === 'gemini') { g[0] += S(u * .45) * .022; m[0][2] = S(u * .9) * 7; m[0][0] = S(u * .6) * .020; }
  if (b.n === 'local') { const a = Math.pow(Math.max(0, S(u * 3.1)), 3) * (S(u * .5) > -.3 ? 1 : 0); g[0] += S(u * .4) * .016 + a * .006; g[2] += a * 1.6; m[0][0] = a * .13; m[0][2] = -a * 13; m[0][1] = S(u * 1.3) * 3; }
  return [g, m];
}
function mueve(b, t, dt) {
  const [g, m] = gesto(b, t), q = Math.min(1, dt * 7); b.cambia -= dt; if (b.cambia < 0) { b.cambia = 2 + Math.random() * 5; b.miraM = Math.random() * 2 - 1; } b.mira = mz(b.mira, b.miraM, Math.min(1, dt * 1.6));
  b.g = b.g.map((x, i) => mz(x, g[i], q)); b.manos = b.manos.map((x, j) => x.map((y, i) => mz(y, m[j][i], Math.min(1, dt * 12))));
  const uno = quien.filter(Boolean).length < 4 && !quien[b.k] && b.k !== 4; b.br = mz(b.br, modo === 'apagada' ? 0 : modo === 'error' ? .30 : modo === 'escucha' ? 1 : uno ? .42 : 1, Math.min(1, dt * 3));
  b.parp -= dt; if (b.parp < 0) b.parp = 1.8 + Math.random() * 4.5; b.cierra = modo === 'apagada' ? 1 : b.parp < .16 ? S(b.parp / .16 * Math.PI) : 0;
  const d = b.d, r = b.m.r, v = b.m.v, p = b.p, nm = d.manos.length, ej = d.cabeza[1], c0 = C(b.g[0]) - 1, s0 = S(b.g[0]), re = S(t * 1.25 + b.k * 1.7), pi = nm + 1;
  for (let i = 0, o = 0; o < r.length; i++, o += 4) {
    const x = r[o], y = r[o + 1]; let dx = 0, dy = 0, w = p[0][i];
    if (w) { const a = x - ej[0], e = y - ej[1]; dx += w * (a * c0 - e * s0 + b.g[1]); dy += w * (a * s0 + e * c0 + b.g[2]); }
    for (let j = 0; j < nm; j++) { w = p[j + 1][i]; if (w) { const h = b.manos[j], e0 = d.manos[j][1], a = x - e0[0], e = y - e0[1], c = C(h[0]) - 1, s = S(h[0]); dx += w * (a * c - e * s + h[1]); dy += w * (a * s + e * c + h[2]); } }
    w = p[pi][i]; if (w) { dy -= w * re * 2.4; dx += w * re * (x - d.pecho[0]) * .006; }
    for (let j = 0; j < d.pelo.length; j++) { w = p[pi + 1 + j][i]; if (w) { const z = d.pelo[j][4] * w; dx += z * S(t * 1.5 + y * .030 + x * .012 + j); dy += z * .5 * S(t * 1.9 + x * .035 + j * 2); } }
    v[o] = x + dx; v[o + 1] = y + dy;
  }
}
/** Un punto de la cara (los ojos), movido con la cabeza. */
const enCara = (b, [x, y]) => { const e = b.d.cabeza[1], a = x - e[0], q = y - e[1], c = C(b.g[0]), s = S(b.g[0]); return [e[0] + a * c - q * s + b.g[1], e[1] + a * s + q * c + b.g[2]]; };

/* ---------- los cinco, de pie, bailando ----------
   Cada uno tiene cinco vistas (de frente, tres cuartos, perfil, tres cuartos de espalda y espalda) y siempre se ve la que mira al fuego. */
const TALLA = { orion: 545, claude: 505, chatgpt: 455, gemini: 525, local: 420 }, VISTA = ['ba', 'tb', 'la', 'tf', 'fr'], TACTO = 1.4;
const CORRO = [['ba', 1], ['tb', 1], ['la', -1], ['tf', -1], ['fr', 1], ['tf', 1], ['la', 1], ['tb', -1]];   // por octavos de vuelta, desde delante del fuego; -1 = en espejo
function levantar(n, k, d) {
  const b = { n, k, capa: d.capa, e: TALLA[n] / d.fr.alto, v: {}, x: 0, y: 0, ve: null, va: null, cr: 1, caras: [] };
  const trozo = (v, p) => { const w = d[v], [hx, hy, a, h, x, y] = w.piezas[p], H = w.hoja; return { tx: 'b_' + n + '_' + v, px: [1 / H[0], 1 / H[1]], m: malla(x, y, a / w.z, h / w.z, hx / H[0], 1 - hy / H[1], (hx + a) / H[0], 1 - (hy + h) / H[1], p === 'fondo' || p === 'torso' ? 13 : 8) }; };
  for (const v of VISTA) {
    const w = d[v], F = w.mira || 0, P = w.piezas, hu = w.hu, it = {}, sep = hu.hombroD && hu.hombroI ? hu.hombroD[0] - hu.hombroI[0] : 0;
    // lo que en la lámina no se ve (el brazo o la pierna de atrás) se toma del otro lado o de la vista de frente
    for (const [q, js] of [['brazo', ['hombro', 'codo', 'mano']], ['pierna', ['cadera', 'rodilla', 'tobillo']]]) for (const l of ['I', 'D']) {
      let de = v, ld = l, esp = 1; const vale = P[q + l] && !(q === 'brazo' && l === 'D' && (v === 'tf' || v === 'la'));
      if (!vale) { if (P[q + 'I']) { ld = 'I'; esp = F ? 1 : -1; } else de = 'fr'; }
      const J = js.map(x => d[de].hu[x + ld].slice()), o = J[0][0]; if (esp < 0) J.forEach(x => { x[0] = 2 * o - x[0]; });
      let en = hu[js[0] + l]; if (!en) { const c = hu[js[0] + 'I']; en = q === 'brazo' ? [c[0] + F * 6, c[1] - 2] : !F ? [2 * hu.pelvis[0] - c[0], c[1]] : [c[0] + (v === 'tb' ? sep * .5 : -F * 6), c[1] - 2]; }
      it[q + l] = Object.assign(trozo(de, q + ld), { q, l, J, en, esp, o, luz: l === 'D' && F ? .62 : 1 });
    }
    for (const q of ['fondo', 'torso', 'cabeza']) if (P[q]) it[q] = Object.assign(trozo(v, q), { q, luz: 1 });
    const or = { fr: 'fondo piernaI piernaD torso brazoI brazoD cabeza', tf: 'brazoD fondo piernaD piernaI brazoI cabeza', la: d.capa ? 'brazoD fondo piernaD piernaI cabeza brazoI' : 'brazoD piernaD fondo piernaI cabeza brazoI' }[v] || (d.capa ? 'piernaD piernaI brazoD brazoI fondo cabeza' : 'piernaD piernaI fondo brazoD brazoI cabeza');
    b.v[v] = { F, hu, pie: w.pie, it: or.split(' ').map(x => it[x]), kp: F ? (v === 'la' ? 1 : .75) : 0 };
  }
  return b;
}
const gira = (p, o, a) => { const c = C(a), s = S(a), x = p[0] - o[0], y = p[1] - o[1]; return [o[0] + x * c - y * s, o[1] + x * s + y * c]; };
/** El baile, por golpes de tambor (n). Todos hacen la misma figura de ocho golpes a la vez, como en un corro; nunca despegan los dos pies.
    brazos = [hombro, codo] desde colgando, hacia el fuego o hacia fuera; cae = inclinarse hacia el fuego; ladea = de lado; entra = acercarse; paso = cuánto levanta el pie; corre = cuánto avanza el corro. */
const FIGURAS = [
  (n, h) => { const s = S(n * Math.PI); return { bI: [2.0 + s * .30, .45 + S(n * Math.PI - .9) * .30], bD: [2.0 - s * .30, .45 - S(n * Math.PI - .9) * .30], cae: .06 + h * .06, ladea: -s * .11, cab: h * .10, tuerce: s * .10, baja: .10 + h * .09, peso: 1, entra: 0, paso: .15, corre: 1 }; },
  n => { const u = .5 - .5 * C(n * Math.PI / 4), h = Math.pow(1 - n % 1, 2); return { bI: [mz(.55, 2.65, suave(u)), mz(1.25, .20, u)], bD: [mz(.55, 2.65, suave(u)), mz(1.25, .20, u)], cae: mz(.36, -.14, suave(u)), ladea: -S(n * Math.PI) * .06, cab: mz(.22, -.16, u), tuerce: 0, baja: mz(.24, .06, u) + h * .07, peso: .7, entra: u, paso: .14, corre: .12 }; },
  (n, h) => { const s = S(n * Math.PI), u = suave(s * .5 + .5); return { bI: [mz(.75, 2.75, u), mz(1.75, .15, u)], bD: [mz(2.75, .75, u), mz(.15, 1.75, u)], cae: .16 + h * .12, ladea: -s * .17, cab: h * .20, tuerce: s * .16, baja: .17 + h * .13, peso: 1.2, entra: .25, paso: .40, corre: .30 }; },
  (n, h, i) => { const q = n * Math.PI / 2 - i * .55, s = S(q); return { bI: [1.75 - s * .95, .50 + S(q - 1) * .45], bD: [1.75 - s * .95 + S(q * 2) * .10, .50 + S(q - 1) * .45], cae: .10 + s * .30, ladea: -S(n * Math.PI / 2) * .13, cab: S(q - .5) * .22, tuerce: S(n * Math.PI / 2) * .12, baja: .12 + s * .09 + h * .04, peso: .8, entra: .1, paso: .10, corre: .45 }; }
];
const junta = (a, b, u) => { const r = {}; for (const k in a) r[k] = Array.isArray(a[k]) ? a[k].map((x, i) => mz(x, b[k][i], u)) : mz(a[k], b[k], u); return r; };
function figura(n, i) { const h = Math.pow(1 - n % 1, 2), a = Math.floor(n / 8), u = n / 8 - a, P = FIGURAS[a % 4](n, h, i); return u > .86 ? junta(P, FIGURAS[(a + 1) % 4](n, h, i), suave((u - .86) / .14)) : P; }
function pierna([A, R, T], s, cad, pie) {                               // cadera y pie puestos: la rodilla sale hacia «s»
  const l1 = Math.hypot(R[0] - A[0], R[1] - A[1]), l2 = Math.hypot(T[0] - R[0], T[1] - R[1]); let x = pie[0] - cad[0], y = pie[1] - cad[1], d = Math.hypot(x, y) || 1; const D = tope(d, Math.abs(l1 - l2) + 2, (l1 + l2) * .999);
  x /= d; y /= d; const a = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), K = [cad[0] + x * a + (s > 0 ? y : -y) * h, cad[1] + y * a + (s > 0 ? -x : x) * h], E = [cad[0] + x * D, cad[1] + y * D];
  return [K, E, Math.atan2(K[1] - cad[1], K[0] - cad[0]) - Math.atan2(R[1] - A[1], R[0] - A[0]), Math.atan2(E[1] - K[1], E[0] - K[0]) - Math.atan2(T[1] - R[1], T[0] - R[0])];
}
/** Pone una vista en su postura. pies = [izquierdo, derecho]: lo que se han movido en pantalla y lo que se levantan. */
function posar(b, V, espejo, p, pies, X, Y, e, ancho, t, i) {
  const { hu, F, kp } = V, L = V.pie - hu.pelvis[1], kr = 1 - kp * .75, tu = F * p.cae * kp + p.ladea * kr, encoge = 1 - .24 * p.cae * (1 - kp), lado = -S(p.n * Math.PI) * p.peso * L * .13 * kr, pel = [hu.pelvis[0] + lado - F * p.cae * L * .12, hu.pelvis[1] + p.baja * L * .55], ex = e * espejo * ancho;
  const cuerpo = q => { const y = q[1] - hu.pelvis[1]; return gira([q[0] - hu.pelvis[0] + pel[0], pel[1] + (y < 0 ? y * encoge : y)], pel, tu * (y < 0 ? 1 : .4)); };
  const cada = (m, f) => { const r = m.r, v = m.v; for (let o = 0; o < r.length; o += 4) { const q = f(r[o], r[o + 1]); v[o] = X + (q[0] - hu.pelvis[0]) * ex; v[o + 1] = Y + (q[1] - V.pie) * e; } };
  for (const z of V.it) {
    if (z.q === 'fondo') cada(z.m, (x, y) => {                          // la capa cuelga, se abre con los brazos y va con retraso
      const ca = tope((y - hu.cuello[1]) / (V.pie - hu.cuello[1]), 0, 1), w = ca * ca, la = x < hu.pelvis[0] ? -1 : 1; let q = [x, y];
      if (!F) { const br = (la < 0 ? p.bI : p.bD)[0], ho = hu[la < 0 ? 'hombroI' : 'hombroD'], f = suave(tope((Math.abs(x - hu.pelvis[0]) - Math.abs(ho[0] - hu.pelvis[0]) * .72) / 26, 0, 1)); if (f > .001) q = gira(q, ho, -la * Math.max(0, br - .5) * (V === b.v.ba ? .09 : .26) * f * (b.capa ? 1 : .55)); }
      q = cuerpo(q); return [q[0] - tu * w * L * .55 - p.vaiven * 11 * w + S(t * 2.6 + y * .045 + la) * 3.5 * w, q[1] + S(p.n * Math.PI * 2 - 1.2 - ca * 2) * 2.2 * w];
    });
    else if (z.q === 'torso') cada(z.m, (x, y) => { const ca = tope((y - hu.pelvis[1]) / 70, 0, 1), q = cuerpo([x, y]); return [q[0] - ca * ca * (p.vaiven * 9 + tu * 22), q[1]]; });
    else if (z.q === 'cabeza') { const cu = cuerpo(hu.cuello), a = tu + F * p.cab * kp + p.tuerce * kr, hunde = p.cab * (1 - kp) * 14; cada(z.m, (x, y) => { const v = Math.max(0, y - hu.cuello[1] + 4) / 30, q = gira([x - hu.cuello[0] + cu[0], y - hu.cuello[1] + cu[1]], cu, a); return [q[0] - (a - tu) * 9 * v * v, q[1] + hunde]; }); }
    else {
      const [A, R, T] = z.J, l = z.l, s = l === 'I' ? -1 : 1, de = z.esp < 0 ? x => 2 * z.o - x : x => x, ca = cuerpo(z.en);
      if (z.q === 'pierna') {
        const f = pies[l === 'I' ? 0 : 1], pie = [z.en[0] + T[0] - A[0] + f.x * espejo / e + (F ? F * f.alza * L * .22 : s * L * (.05 + f.alza * .12)), z.en[1] + T[1] - A[1] + f.y / e - f.alza * L], [K, E, a1, a2] = pierna(z.J, F || s, ca, pie), dob = (F || s) * f.alza * 1.1;
        cada(z.m, (x, y) => { x = de(x); const u1 = suave(tope((y - R[1]) / 16 + .5, 0, 1)), u2 = suave(tope((y - T[1]) / 14 + .5, 0, 1)), q = gira([x - A[0] + ca[0], y - A[1] + ca[1]], ca, a1), w = gira([x - R[0] + K[0], y - R[1] + K[1]], K, a2), g = gira([x - T[0] + E[0], y - T[1] + E[1]], E, dob); return [mz(mz(q[0], w[0], u1), g[0], u2), mz(mz(q[1], w[1], u1), g[1], u2)]; });
      } else {
        const br = l === 'I' ? p.bI : p.bD, h = F || s, mas = F && l === 'D' ? .28 : 0, r1 = Math.atan2(R[1] - A[1], R[0] - A[0]), r2 = Math.atan2(T[1] - R[1], T[0] - R[0]), g1 = Math.PI / 2 - h * (br[0] * (F ? .92 : 1) + mas), g2 = g1 - h * br[1], b1 = g1 - r1 + tu, b2 = g2 - r2 + tu, c0 = gira([R[0] - A[0] + ca[0], R[1] - A[1] + ca[1]], ca, b1), ux = C(r1), uy = S(r1), lo = Math.hypot(R[0] - A[0], R[1] - A[1]);
        cada(z.m, (x, y) => { x = de(x); const u1 = suave(tope((((x - A[0]) * ux + (y - A[1]) * uy) - lo) / 13 + .5, 0, 1)), q = gira([x - A[0] + ca[0], y - A[1] + ca[1]], ca, b1), w = gira([x - R[0] + c0[0], y - R[1] + c0[1]], c0, b2); return [mz(q[0], w[0], u1), mz(q[1], w[1], u1)]; });
      }
    }
    sube(z.m);
  }
}
function bailar(b, t, dt, i, n) {
  const p = figura(compas, i), g = rueda + i / n * 6.2832, oct = g / (Math.PI / 4), cual = Math.round(oct), va = CORRO[((cual % 8) + 8) % 8], cerca = 1 - .24 * p.entra, rx = Math.max(130, Math.min(campo ? 560 : 330, Math.min(cx, W - cx) / esc - 105)) * cerca, ry = 50 * (1 - .4 * p.entra), prof = C(g), X = FX + S(g) * rx, Y = FY + 6 + prof * ry;
  const e = b.e * (campo ? 1 : .74) * (1 + prof * .13) * (.55 + .45 * suave(Math.min(1, enPie * 1.2))), a = .43 * act[1] * p.corre; p.n = compas; p.vaiven = -S(compas * Math.PI - .9) * p.peso;
  // un pie pisa en los golpes pares y el otro en los impares; el que pisa se queda clavado en el suelo mientras el cuerpo avanza
  const pies = [0, .5].map(d => { const f = (compas / 2 + d) % 1, v = f < .62 ? 0 : (f - .62) / .38, k = f < .62 ? a - 2 * a * f / .62 : -a + 2 * a * suave(v); return { x: (S(g + k) - S(g)) * rx, y: (C(g + k) - C(g)) * ry, alza: v ? S(v * Math.PI) * p.paso * (b.n === 'local' ? .75 : 1) : 0 }; });
  if (!b.va) { b.va = va; b.cr = 1; } else if (va !== b.va) { b.ve = b.va; b.va = va; b.cr = 0; } b.cr = Math.min(1, b.cr + dt / .20);
  const gi = oct - cual, ancho = 1 - .36 * gi * gi; b.caras = [];
  if (b.cr < 1 && b.ve && b.ve[0] !== b.va[0]) { b.caras.push([b.v[b.ve[0]], b.ve[1], Math.min(1, 2 - b.cr * 2)]); posar(b, b.v[b.ve[0]], b.ve[1], p, pies, X, Y, e, ancho, t, i); }
  b.caras.push([b.v[b.va[0]], b.va[1], b.caras.length ? Math.min(1, b.cr * 2) : 1]); posar(b, b.v[b.va[0]], b.va[1], p, pies, X, Y, e, ancho, t, i);
  b.prof = prof; b.x = X; b.y = Y; b.e2 = e;
}

/* ---------- pintar ---------- */
function programa(vs, fs) {
  const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
  ['p'].forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p); const u = {}; for (let i = 0, k = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < k; i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); } return { p, u };
}
const usa = (n, d) => { const p = pr[n]; gl.useProgram(p.p); for (const k of Object.keys(d)) { const v = d[k], u = p.u[k]; if (!u) continue; if (typeof v === 'number') gl.uniform1f(u, v); else gl['uniform' + v.length + 'fv'](u, v); } return p; };
const tex = (k, n, p, u) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, tx[n]); gl.uniform1i(p.u[u || n], k); };
function textura(n, im, w, h) {
  tx[n] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx[n]); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, im ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  if (im) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
}
const cuadro = q => { gl.bindVertexArray(bu.cuadro); if (q) gl.uniform4fv(q.u.q, q.q); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
const enTex = (n, w, h, f) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx[n], 0); gl.viewport(0, 0, w, h); f(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };
const CW = 192, CH = 108, LL = 384;
function pintar(ahora) {
  if (!vivo) return; requestAnimationFrame(pintar);
  const activo = modo !== 'reposo' && modo !== 'apagada', tapado = document.body.classList.contains('chat'), pausa = tapado ? 700 : !document.hasFocus() && modo !== 'escucha' && modo !== 'habla' ? 90 : pesado ? (activo ? 200 : 450) : cansado && modo !== 'escucha' ? 66 : activo && quien[3] && modo !== 'habla' && modo !== 'escucha' ? 31 : activo || glo > .05 || enPie > .01 ? 0 : 31, pasa = ahora - antes; if (pasa < pausa - 2) return; antes = ahora;
  const lento = quieto.matches ? .15 : 1, dt = Math.min(pesado ? .22 : .07, pasa / 1000); reloj += dt * lento; const t = reloj;
  // si el equipo no llega, se baja la resolución antes que la soltura
  if (listo && !pausa && ve > .99) { if (calidad <= .5 && lentos > 45) pesado = true; lentos = mz(lentos, pasa, .05); if (lentos > 25 && calidad > .5) { calidad -= .12; lentos = 16; } else if (lentos < 17.6 && calidad < 1 && Math.random() < .002) calidad = Math.min(1, calidad + .06); }
  const w = F.clientWidth, h = F.clientHeight; if (!w || !h || !al) return;
  const k = Math.min(devicePixelRatio || 1, 1.5, 1950 / w) * calidad, pw = Math.round(w * k), ph = Math.round(h * k); if (F.width !== pw || F.height !== ph) { F.width = pw; F.height = ph; } W = w; HH = h; esc = campo ? al / 640 : al / 700;
  const R = RITMO[modo], q = Math.min(1, dt * 3.4); act = act.map((x, i) => mz(x, R[i], q)); col = col.map((x, i) => mz(x, colM[i], q)); glo *= Math.pow(.05, dt); frio = mz(frio, modo === 'error' ? 1 : 0, q); talla = mz(talla, modo === 'escucha' ? 1.75 : modo === 'habla' ? 1.22 : 1, Math.min(1, dt * 4)); if (modo === 'habla') nivM = .4 + .4 * S(t * 9) * S(t * 3.1); niv = mz(niv, nivM, Math.min(1, dt * 12)); if (enPie > .01) { compas += dt * TACTO * lento; rueda += dt * act[1] * figura(compas, 0).corre * lento; } else compas = 0;
  const quiere = modo === 'habla' && baila ? 1 : 0; if (quiere && enPie < .02 && glo < .5) glo = 1; enPie = tope(enPie + (quiere ? dt * 1.25 : -dt * 1.6), 0, 1); ve = listo ? Math.min(1, ve + dt * .8) : 0;
  const f = Math.min(1.15, act[0] + glo * .4 + niv * .16), tiembla = 1 + .09 * S(t * 11) * S(t * 7.3) + .06 * S(t * 23) + .05 * S(t * 3.7), fz = (.50 + f * .95) * (.7 + talla * .3) * tiembla, fg = [mz(1, col[0], .06), mz(1, col[1], .06), mz(1, col[2], .06)].map(v => v * fz);
  const M = [(cx - FX * esc) / w * 2 - 1, esc / w * 2, 1 - (sy - FY * esc) / h * 2, esc / h * 2], q4 = (x, y, a, b) => [M[0] + M[1] * x, M[2] - M[3] * (y + b), M[1] * a, M[3] * b], v = [-cx / esc, (h - sy) / esc, w / esc, -h / esc]; let p;
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.viewport(0, 0, pw, ph); gl.clearColor(0, 0, 0, listo ? 1 : 0); gl.clear(gl.COLOR_BUFFER_BIT); if (!listo) return;
  if (Math.abs(ahora - humoA) > 60) { humoA = ahora; enTex('humo', CW, CH, () => { p = usa('humo', { t, c: col, v, f }); cuadro({ u: p.u, q: [-1, -1, 2, 2] }); }); gl.viewport(0, 0, pw, ph); }
  const ly = Math.max(-sy / esc + 78, -760), lu = campo ? [Math.min(430, (w - cx) / esc - 90), ly, 40] : [Math.min(230, (w - cx) / esc - 60), Math.max(-sy / esc + 60, -800), 30];
  p = usa('fondo', { t, v, c: col, lu, ve, f }); tex(0, 'humo', p); tex(1, 'luna', p); cuadro({ u: p.u, q: [-1, -1, 2, 2] });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const sale = suave(tope(enPie * 2.2 - .9, 0, 1)), queda = suave(tope(1 - enPie * 2, 0, 1)), n0 = ve * (modo === 'apagada' ? 1 : 1), pared = tope((f - .42) * 1.7, 0, 1) * n0;
  // la llamarada grande sale por detrás de Orión
  const llama = (ti, alto, an, tall, luz, lado) => { p = usa('llama', { t: ti, al: alto, esp: lado, luz: luz * ve * tiembla, frio, c: col, q: q4(FX - 20 * lado - an / 2, FY + 35 - tall, an, tall) }); tex(0, 'llama', p, 'im'); tex(1, 'ruido', p, 'ru'); cuadro(); };
  if (pared > .01) { const g = tope((talla - 1) / .75, 0, 1); llama(t * 1.05 + 3.3, 1, mz(900, 1500, g), mz(520, 900, g), pared * mz(.45, .80, g), -1); if (g > .02) { llama(t * 1.4 + 1.7, 1, 1050, mz(500, 1080, g), g * 1.0, 1); llama(t * 1.2 + 7.1, 1, 760, mz(600, 1260, g), g * 1.05, -1); } else llama(t * 1.25 + 7.1, 1, 700, 600, pared * .7, 1); }
  const pieza = (tx1, m, o) => { p = usa('pieza', Object.assign({ m: M, fg, co: [0, 0, 0], lz: [1, 1, 0, 0], px: [0, 0], ap: 1, frio, pie: 0, esp: 1, fu: [FX, FY - 170] }, o)); tex(0, tx1, p, 'im'); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); };
  const brillo = (x, y, a, b, c, i, ti = 0) => { p = usa('brillo', { c, a: i, ti, t, q: q4(x - a, y - b, a * 2, b * 2) }); cuadro(); };
  if (queda > .004) for (const n of ORDEN) {
    if (n === 'atras') { if (campo) pieza('atras', bu.atras, { ap: ve, lz: [.9, .8, 0, 0] }); continue; }
    if (!campo && n !== 'orion') continue; const b = bichos.find(x => x.n === n), c = cols[b.k] || cols[4], d = b.d; mueve(b, t, dt * lento); sube(b.m); const el = b.br * queda * ve, sel = quien[b.k] && quien.filter(Boolean).length === 1 ? 1 : .35;
    pieza(n, b.m, { co: c, lz: [el * (n === 'orion' ? .92 : 1), el * .85, (.35 + 1.5 * sel) * b.br * queda, 0], ap: ve });
    const pu = .72 + .28 * S(t * 1.7 + b.k), oj = (.25 + .75 * b.br) * queda * ve * (modo === 'escucha' ? 1.7 : modo === 'reposo' ? .8 : 1.15) * (1 - b.cierra);
    for (const o of d.ojos) { const [x, y] = enCara(b, o); if (b.cierra > .02 && !d.lentes) brillo(x, y + 1, 11, 7, d.piel.map(z => z * el), Math.min(1, b.cierra * 1.4), 1); brillo(x, y, 22, 17, d.ojo, oj * pu * (d.lentes ? .55 : .85)); brillo(x, y, 7, 4.5, d.ojo, oj * (d.lentes ? .4 : .9)); }
    if (d.runa) { const [x, y] = enCara(b, d.runa); brillo(x, y, 26, 26, col, (.18 + f * .5) * queda * ve); }
    if (d.esfera) { const m = b.manos[0], x = d.esfera[0] + m[1], y = d.esfera[1] + m[2]; brillo(x, y, d.esfera[2], d.esfera[2], [.35, .60, 1], (.30 + (quien[0] && activo ? .75 : .25) * (.8 + .2 * S(t * 2.6))) * b.br * queda * ve, 2); }
  }
  if (enPie > .01 && baila) { baila.forEach((b, i) => { bailar(b, t, dt * lento, i, baila.length); }); } else if (baila) baila.forEach(b => { b.va = null; });
  const danza = b => { const cerca = b.prof > 0 ? b.prof : 0, c = cols[b.k] || cols[4], s = b.e2 / 1.9; p = usa('sombra', { a: .55 * sale, q: q4(b.x - 120 * s, b.y - 16 * s, 240 * s, 32 * s) }); cuadro();
    for (const [V, esp, ap] of b.caras) for (const z of V.it) pieza(z.tx, z.m, { co: c, pie: 1, esp, ap: sale * ap, lz: [(1.15 - cerca * .72) * .62 * z.luz, (.10 + cerca * .10) * z.luz, (.55 + cerca * .9) * (z.q === 'fondo' ? (b.capa ? .22 : .5) : 1) * z.luz, 0], px: z.px, fg: fg.map(q => q * 1.1) }); };
  const fila = sale > .004 ? baila.slice().sort((a, b) => a.prof - b.prof) : [];
  fila.filter(b => b.prof <= 0).forEach(danza);
  // el fuego: la llama de la imagen y, cuando crece, otra por delante
  const alto = tope(Math.min(.76 + f * .42, .30 + f * 2), .3, 1.12) * (1 + (talla - 1) * .26) * (.985 + .03 * S(t * 5.1)); brillo(FX, FY - 60, 520, 300, [.42 * fg[0], .13 * fg[1], .03 * fg[2]], .55 * ve * (1 - frio));
  if (act[0] > .015) llama(t * (.9 + f * .35), Math.min(1, alto), 662, 493 * Math.max(1, alto), Math.min(1.1, .62 + f * .75), 1);
  if (enPie > .01) llama(t * 1.2 + 5, 1, 620, 640, sale * .75, -1);
  pieza('delante', campo ? bu.delante : bu.delanteS, { ap: ve, lz: [1, .8, 0, campo ? 0 : 365] });
  fila.filter(b => b.prof > 0).forEach(danza); vuelan(t, dt * lento, f, w, h, k);
}
function vuelan(t, dt, f, w, h, k) {
  if (chispas.length < 170 && act[0] > .05) for (let n = dt * (10 + f * 34 + glo * 90); n > 0; n--) if (Math.random() < n) { const m = meta && Math.random() < .5 ? meta : null; chispas.push({ x: cx + (Math.random() - .5) * esc * 640 * .20 * talla, y: sy - esc * 640 * (.08 + Math.random() * .4) * talla, v: 0, l: m ? 1.1 + Math.random() * .8 : 1.2 + Math.random() * 2.2, k: Math.random() * 6.3, s: .5 + Math.random(), m }); Object.assign(chispas[chispas.length - 1], { x0: chispas[chispas.length - 1].x, y0: chispas[chispas.length - 1].y }); }
  chispas = chispas.filter(c => { c.v += dt / c.l; return c.v < 1; }); if (!chispas.length) return; const d = new Float32Array(chispas.length * 4);
  chispas.forEach((c, i) => {
    if (c.m) { const u = suave(c.v), bx = (c.x0 + c.m.x) / 2 + S(c.k) * al * .25, by = Math.min(c.y0, c.m.y) - al * .1; c.x = (1 - u) * (1 - u) * c.x0 + 2 * u * (1 - u) * bx + u * u * c.m.x; c.y = (1 - u) * (1 - u) * c.y0 + 2 * u * (1 - u) * by + u * u * c.m.y; }
    else { c.x += (S(t * 2.4 + c.k) * .09 + S(t * .7 + c.k * 3) * .05) * esc * 640 * .6 * dt; c.y -= esc * 640 * .30 * c.s * dt * (1 - c.v * .5); }
    d.set([c.x, c.y, Math.max(2, (c.m ? .018 : .0085 + .006 * c.s) * esc * 640 * k * (1 - c.v * .5)), c.m ? 1 : Math.min(1, (1 - c.v) * 1.8) * (.6 + .4 * S(t * 17 + c.k))], i * 4);
  });
  if (!pr.chispa) return; gl.blendFunc(gl.ONE, gl.ONE); usa('chispa', { r: [w, h], c: [mz(1, col[0], .45), mz(.42, col[1], .45), mz(.10, col[2], .45)] }); gl.bindVertexArray(bu.puntos); gl.bindBuffer(gl.ARRAY_BUFFER, bu.p); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.drawArrays(gl.POINTS, 0, chispas.length);
}


/* ---------- arrancar ---------- */
const donde = (document.currentScript && document.currentScript.src || '').replace(/[^/]*$/, '') + 'escena/', trae = {};
const imagen = n => trae[n] || (trae[n] = new Promise((si, no) => { const i = new Image(); i.onload = () => si(i); i.onerror = () => no(new Error('Falta ' + n)); i.src = donde + n + '.webp'; }));
/** El ruido de la llama, hecho una vez: calcularlo en cada punto es lo que más cuesta en un equipo sencillo. */
function ruido() {
  const L = 256, d = new Uint8Array(L * L * 4), f = new Float32Array(L * L); for (const [n, g] of [[16, .52], [32, .28], [64, .14], [128, .06]]) { const r = Float32Array.from({ length: n * n }, Math.random), e = n / L; for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) { const i = Math.floor(x * e), j = Math.floor(y * e), u = suave(x * e - i), v = suave(y * e - j), a = (i + 1) % n, b = (j + 1) % n * n; f[y * L + x] += g * mz(mz(r[j * n + i], r[j * n + a], u), mz(r[b + i], r[b + a], u), v); } }
  f.forEach((v, i) => { d[i * 4] = v * 255; d[i * 4 + 3] = 255; }); tx.ruido = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx.ruido); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, L, L, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.generateMipmap(gl.TEXTURE_2D);
}
async function preparar() {
  listo = false; baila = null; pr = { llama: programa(VQ, LLAMA), chispa: programa(VP, CHISPA), humo: programa(VQ, HUMO), lunaP: programa(VQ, LUNA), fondo: programa(VQ, FONDO), pieza: programa(VT, PIEZA), brillo: programa(VQ, BRILLO), sombra: programa(VS2, SOMBRA) };
  bu.cuadro = gl.createVertexArray(); gl.bindVertexArray(bu.cuadro); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  bu.puntos = gl.createVertexArray(); gl.bindVertexArray(bu.puntos); bu.p = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bu.p); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); fb = gl.createFramebuffer();
  const N = ORDEN.concat('delante', 'llama'), im = await Promise.all(N.map(imagen)); if (gl.isContextLost()) return; N.forEach((n, i) => textura(n, im[i]));
  ruido(); textura('humo', null, CW, CH); textura('luna', null, LL, LL); gl.disable(gl.BLEND); enTex('luna', LL, LL, () => { const p = usa('lunaP', {}); cuadro({ u: p.u, q: [-1, -1, 2, 2] }); }); gl.bindTexture(gl.TEXTURE_2D, tx.luna); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
  bu.atras = malla(0, 660, 1672, 170, 0, 1, 1, 0, 200); bu.delante = malla(0, 640, 1672, 301, 0, 1, 1, 0, 200); bu.delanteS = malla(470, 640, 750, 301, 470 / 1672, 1, 1220 / 1672, 0, 200);
  bichos = NOMBRES.map(sentar); listo = true;
  // los del baile llegan después: no retrasan la primera imagen
  const VS = NOMBRES.flatMap(n => VISTA.map(v => 'b_' + n + '_' + v)), [d, ...b] = await Promise.all([trae.d || (trae.d = fetch(donde + 'baile.json?v=2').then(r => { if (!r.ok) throw new Error('Falta el baile'); return r.json(); }))].concat(VS.map(imagen))); if (gl.isContextLost()) return;
  for (let i = 0; i < VS.length; i++) { textura(VS[i], b[i]); await new Promise(r => setTimeout(r, 12)); if (gl.isContextLost()) return; } baila = [4, 0, 3, 1, 2].map(i => levantar(NOMBRES[i], i, d[NOMBRES[i]]));
}
let dormida = false;
const andar = () => { if (!vivo && !dormida && !document.hidden && gl && !gl.isContextLost()) { vivo = true; antes = performance.now(); requestAnimationFrame(pintar); } };
return {
  montar(x, y, z) {
    F = y; for (const c of [x, z]) if (c) c.style.display = 'none'; F.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0'; F.parentNode.prepend(F);
    gl = F.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) { F.style.background = '#000 url(' + donde + 'orion.webp) center / auto 60% no-repeat'; return true; }
    const i = gl.getExtension('WEBGL_debug_renderer_info'); if (i && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(i.UNMASKED_RENDERER_WEBGL))) { pesado = true; calidad = .5; }   // sin tarjeta gráfica pinta el procesador, que hace falta para pensar
    const va = () => { preparar().catch(e => console.warn('Orión, escena: ' + e.message)); andar(); }; va();
    F.addEventListener('webglcontextlost', e => { e.preventDefault(); vivo = false; listo = false; }); F.addEventListener('webglcontextrestored', va); document.addEventListener('visibilitychange', () => { if (document.hidden) vivo = false; else andar(); }); return true;
  },
  /** Dónde queda un punto de la imagen de los cinco en la pantalla, para los letreros. */
  punto: (x, y) => { const e = campo ? al / 640 : al / 700; return [cx + (x - FX) * e, sy + (y - FY) * e]; },
  apagar() { modo = 'apagada'; act = RITMO.apagada.slice(); },
  estado(m) { modo = RITMO[m] ? m : 'reposo'; nivM = 0; }, quien(l) { quien = l.slice(); }, campo(d) { campo = d; }, colores(l) { cols = l.length > 3 ? l : l.concat(cols.slice(l.length)); }, color(c) { colM = c.slice(); }, sitio(x, y, h) { cx = x; sy = y; al = h; }, destino(d) { meta = d; }, nivel(v) { nivM = v; }, golpe() { glo = 1; },
  /** Con otra interfaz delante no se pinta nada. */
  duerme(si) { dormida = si; if (si) vivo = false; else andar(); },
  /** El procesador va a tope: menos cuadros por segundo, para dejárselo a la voz y a la IA. */
  cansa(v) { cansado = !!v; },
  ver: () => ({ cansado, listo: listo && !!baila, calidad, lentos, pesado, enPie, bichos: bichos.map(b => [b.n, +b.br.toFixed(2)]) })
};
})();
