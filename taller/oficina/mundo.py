"""La sala: se modela, se hornea la luz por partes (noche, día y la lámpara de cada mesa) y se saca en glb."""
import sys; sys.path.insert(0,'/tmp/of')
import sala as S; from sala import *
import numpy as np
RAP='rapido' in sys.argv
limpia(); ajusta(16); A=[]; B=[]
for o in list(D.objects): D.objects.remove(o)
_n=[0]
def marca(l):                                            # todo lo nuevo va al grupo l
    for o in D.objects:
        if o.type in('MESH','CURVE','FONT') and not o.get('g'): o['g']=l
mad=lambda n,c,e=9,r=.5: mat(n,c,r,esc=e)
OSC=mat('osc',(.030,.034,.040),.5); LAT=mat('lat',(.50,.30,.10),.4); PAR=mat('par',(.085,.120,.135),.9,esc=3); FRI=mat('fri',(.050,.076,.088),.6); ROB=mad('rob',(.30,.155,.068),6); NOG=mad('nog',(.150,.072,.034),8)
random.seed(4)
# ---------- suelo y paredes (A) ----------
X,Y0,Y1=7.2,-4.6,4.6
for i in range(36):
    x=-X+.2+i*.4; y=Y0-random.random()*1.2
    while y<Y1:
        l=1.5+random.random()*1.6; k=.72+random.random()*.55; a,b=max(y,Y0),min(y+l,Y1)
        if b-a>.02: caja((x,(a+b)/2,-.03),(.392,b-a-.008,.06),mad('tab%d'%random.randrange(7),(.190*k,.098*k,.048*k),7),bis=0)
        y+=l
caja((0,0,-.11),(2*X+.16,Y1-Y0+.16,.1),OSC,bis=0)
H=3.5
caja((0,Y1+.08,H/2),(2*X+.16,.16,H),PAR,bis=0)
# la pared del fondo tiene dos ventanas: se hacen con piezas encima (marco y hueco aparte)
caja((0,Y1-.03,.55),(2*X,.06,1.10),FRI,bis=0)
for i in range(37): caja((-X+.2+i*.4,Y1-.07,.56),(.045,.03,.96),FRI,bis=0)
caja((0,Y1-.06,1.11),(2*X,.10,.05),LAT,bis=0); caja((0,Y1-.06,.06),(2*X,.10,.12),OSC,bis=0)
for s in(-1,1):                                          # costados bajos, para ver dentro
    caja((s*(X+.04),0,.50),(.12,Y1-Y0,1.0),FRI,bis=0); caja((s*(X+.04),0,1.02),(.18,Y1-Y0,.05),NOG,bis=0)
    for k in range(4): caja((s*(X+.04),Y1-.05-k*1.5,1.02+.62*(4-k)/4*2),(.07,.07,1.24*(4-k)/4*2),OSC,bis=0)
    for k in range(3):                                   # el larguero baja en escalera
        pass
cil((0,2.75,.09),2.15,.18,NOG,v=72); cil((0,2.75,.155),2.165,.018,LAT,v=72)
cil((0,-.75,.010),3.95,.016,mat('alf',(.235,.050,.036),.95,esc=40),v=96); cil((0,-.75,.014),3.70,.018,mat('alfo',(.50,.30,.13),.95,esc=40),v=96); cil((0,-.75,.018),3.62,.020,mat('alf2',(.120,.030,.028),.95,esc=40),v=96)
caja((-5.35,3.0,.008),(2.9,2.5,.014),mat('alv',(.045,.105,.092),.95,esc=40),bis=0); caja((5.25,2.75,.008),(3.2,2.9,.014),mat('ala',(.050,.080,.145),.95,esc=40),bis=0)
marca('A')
# ---------- ventanas ----------
VX=3.15
for s in(-1,1):
    x=s*VX
    for dx in(-.82,0,.82): caja((x+dx,Y1-.05,2.25),(.07,.14,1.95),OSC,bis=0)
    for z in(1.28,2.45,3.20): caja((x,Y1-.05,z),(1.71,.14,.07),OSC,bis=0)
    caja((x,Y1-.14,1.24),(1.95,.30,.05),NOG)
    # cortina recogida
    for sx in(-1,1):
        for k in range(5): cil((x+sx*(.98+k*.055),Y1-.13+(k%2)*.05,2.24),.042,2.05,mat('cort',(.30,.055,.040),.95,esc=40),v=10)
    cil((x,Y1-.13,3.32),.022,2.75,LAT,rot=(0,R(90),0),v=12)
# ---------- archivo: la memoria ----------
LOM=[(.42,.085,.05),(.06,.17,.25),(.50,.33,.11),(.10,.22,.14),(.26,.17,.11),(.52,.46,.36)]
def estante(x,y,rz,an,pisos=5,lleno=.9):
    v=vacio((x,y,0),rz); al=pisos*.50+.08
    caja((0,.17,al/2),(an,.03,al),OSC,v,bis=0)
    for s in(-1,1): caja((s*an/2,0,al/2),(.05,.36,al),NOG,v,bis=0)
    for k in range(pisos+1): caja((0,0,.05+k*.50),(an,.36,.04),NOG,v,bis=0)
    for k in range(pisos):
        a=-an/2+.05
        while a<an/2-.10:
            g=.045+random.random()*.05; h=.28+random.random()*.12; r=random.random()
            if r<lleno: caja((a+g/2,-.02,.07+k*.5+h/2),(g-.006,.25,h),mat('lom%d'%random.randrange(6),LOM[random.randrange(6)],.7),v,rot=(0,random.choice([0,0,0,0,.09]),0),bis=0)
            elif r<lleno+.05 and a<an/2-.4: caja((a+.16,-.02,.07+k*.5+.12),(.30,.26,.24),mat('caja',(.34,.22,.12),.9,esc=12),v); g=.33
            a+=g
estante(-6.1,4.25,0,1.9); estante(-6.95,2.65,R(90),1.9); estante(-6.95,.65,R(90),1.7,4)
# mueble de fichas con tiradores
v=vacio((-4.72,4.22,0)); caja((0,0,.60),(.80,.46,1.2),ROB,v)
for a in range(3):
    for b in range(5): caja((-.255+a*.255,-.235,.15+b*.225),(.235,.02,.20),NOG,v,bis=.006); cil((-.255+a*.255,-.255,.15+b*.225),.016,.03,LAT,v,rot=(R(90),0,0),v=10)
for k in range(4): caja((-.1,0,1.23+k*.05),(.32,.24,.046),mat('lom%d'%k,LOM[k]),v,rot=(0,0,.2*k),bis=0)
# escalera
for s in(-1,1): tubo([(-6.52,2.95+s*.2,0),(-6.80,2.95+s*.2,2.45)],[.024,.024],ROB)
for k in range(7): cil((-6.55-.035*k,2.95,.3+k*.31),.016,.40,ROB,rot=(R(90),0,0),v=8)
# mesa de lectura
cil((-5.0,2.3,.70),.52,.05,ROB,v=48); cil((-5.0,2.3,.35),.05,.68,OSC,v=16); cil((-5.0,2.3,.02),.28,.04,OSC,v=32)
caja((-5.12,2.22,.735),(.24,.32,.02),mat('pap',(.80,.75,.65),.9),rot=(0,0,.12),bis=0); caja((-4.87,2.22,.735),(.24,.32,.02),mat('pap',(0,0,0)),rot=(0,0,.12),bis=0)
def flexo(x,y,z,g=0,par=None):
    w=vacio((x,y,z),g); w.parent=par; cil((0,0,.012),.085,.025,OSC,w,v=24); tubo([(0,0,.02),(-.06,.05,.33),(.10,-.02,.55)],[.012]*3,LAT,w,8); cil((.15,-.03,.52),.105,.13,mat('pantalla_lampara',(.10,.24,.19),.4),w,rot=(0,R(28),0),r2=.035,v=28); return w
flexo(-4.72,2.55,.725,R(200))
# ---------- sala de mapas: las reuniones ----------
mx,my=5.25,2.75
cil((mx,my,.70),.98,.09,NOG,v=64); cil((mx,my,.745),.90,.02,OSC,v=64); cil((mx,my,.34),.30,.66,OSC,v=32,r2=.18); cil((mx,my,.03),.52,.05,OSC,v=48)
for k in range(5):
    a=R(36+72*k); x,y=mx+math.cos(a)*1.38,my+math.sin(a)*1.38
    cil((x,y,.46),.19,.09,mat('tapiz',(.36,.085,.050),.8,esc=30),v=28); cil((x,y,.22),.022,.44,OSC,v=12); cil((x,y,.015),.16,.03,OSC,v=24)
# mapa grande en la pared, con relieve
caja((5.25,Y1-.08,2.25),(2.1,.05,1.45),NOG)
# ---------- tablón y bandeja ----------
tv=vacio((-5.75,-1.75,0),R(38))
for s in(-1,1): caja((s*.98,0,.95),(.07,.07,1.9),NOG,tv); caja((s*.98,0,.04),(.07,.60,.07),NOG,tv)
caja((0,0,1.25),(1.96,.06,1.20),NOG,tv); caja((0,-.034,1.25),(1.84,.02,1.08),mat('corcho',(.46,.27,.13),.95,esc=60),tv,bis=0)
bv=vacio((5.70,-1.75,0),R(-38))
caja((0,0,.45),(1.70,.55,.90),ROB,bv); caja((0,0,.92),(1.82,.64,.05),NOG,bv); caja((0,-.285,.45),(1.5,.02,.62),NOG,bv); caja((0,-.27,.03),(1.70,.04,.07),OSC,bv,bis=0)
for s in(-1,0,1):                                        # tres bandejas de madera
    for k in(0,1):
        z=.965+k*.13; caja((s*.55,0,z),(.44,.36,.015),LAT if k else OSC,bv,bis=0)
        for a,b,c,d in((-.22,0,.012,.36),(.22,0,.012,.36),(0,.18,.44,.012)): caja((s*.55+a,b,z+.03),(c,d,.06),LAT if k else OSC,bv,bis=0)
    for a in(-.21,.21): cil((s*.55+a,.17,1.03),.008,.14,OSC,bv,v=8)
# ---------- jardineras ----------
def sans(x,y,z,n,an,fo,al=.75):
    for k in range(n):
        a=random.random()*6.28; px,py=x+(random.random()-.5)*an,y+(random.random()-.5)*fo; h=al*(.6+random.random()*.5); l=.05+random.random()*.12
        o=tubo([(px,py,z),(px+math.cos(a)*l*.5,py+math.sin(a)*l*.5,z+h*.55),(px+math.cos(a)*l,py+math.sin(a)*l,z+h)],[.030,.042,.002],mat('hoj%d'%(k%3),[(.060,.20,.085),(.095,.27,.10),(.045,.15,.085)][k%3],.5),res=4)
        o.data.bevel_resolution=1
def jard(x,y,rz,l):
    v=vacio((x,y,0),rz); caja((0,0,.22),(l,.36,.44),ROB,v); caja((0,0,.445),(l-.06,.30,.02),mat('tierra',(.05,.03,.02),1),v,bis=0)
    for k in range(int(l*9)): px=(random.random()-.5)*(l-.14); c,s=math.cos(rz),math.sin(rz); py=(random.random()-.5)*.2; sans(x+px*c-py*s,y+px*s+py*c,.43,1,0,0)
jard(-3.45,3.55,R(90),1.7); jard(3.25,3.70,R(90),1.5); jard(-6.9,-3.6,R(90),1.6); jard(6.9,-3.6,R(90),1.6)
def maceta(x,y,e=1):
    cil((x,y,.24*e),.20*e,.48*e,mat('barro',(.42,.17,.085),.8,esc=20),r2=.27*e,v=32); cil((x,y,.475*e),.25*e,.02,mat('tierra',(0,0,0)),v=24)
    for k in range(13):
        a=k*2.4; h=(.7+random.random()*.8)*e; l=(.30+random.random()*.42)*e
        o=tubo([(x,y,.45*e),(x+math.cos(a)*l*.35,y+math.sin(a)*l*.35,.45*e+h*.75),(x+math.cos(a)*l,y+math.sin(a)*l,.45*e+h*.78)],[.014,.050,.003],mat('hoj%d'%(k%3),(0,0,0)),res=5); o.data.bevel_resolution=1
maceta(6.75,4.15,1.15); maceta(-6.8,-.9); maceta(6.8,.1)
# bandera junto al jefe
bx,by=-1.75,3.55
cil((bx,by,.24),.19,.10,LAT,v=32); cil((bx,by,1.35),.018,2.3,ROB,v=12); cil((bx,by,2.56),.035,.14,LAT,r2=.002,v=12)
vs=[];fs=[];nu,nv=49,17
for b in range(nv):
    t=b/(nv-1); an=.10+.46*t**.7
    for a in range(nu):
        u=a/(nu-1); vs.append((bx+.02+(u-.18)*an*.9, by-.03-.055*math.sin(u*17+t*1.2)*(.35+t*.75)-.03*math.sin(u*6), 2.42-1.45*t-.10*u*(1-t)-.05*math.sin(u*9)*t))
for b in range(nv-1):
    for a in range(nu-1): i=b*nu+a; fs.append((i,i+1,i+nu+1,i+nu))
me=D.meshes.new('bandera'); me.from_pydata(vs,[],fs); o=D.objects.new('bandera',me); C.collection.objects.link(o)
me.materials.append(mat('rojo',(.62,.018,.022),.85)); me.materials.append(mat('gualda',(.95,.52,.02),.85))
for k,p in enumerate(me.polygons): p.use_smooth=True; u=(k%(nu-1))/(nu-1); p.material_index=1 if .25<=u<.75 else 0
# mapa de la pared: la península en relieve
PEN=[(-8.9,43.1),(-8.2,43.7),(-7.0,43.6),(-5.8,43.6),(-4.0,43.4),(-2.9,43.4),(-1.8,43.4),(-.7,42.9),(.7,42.8),(1.7,42.5),(3.2,42.4),(3.1,41.9),(2.1,41.3),(.9,40.9),(.2,40.2),(-.3,39.5),(.1,38.7),(-.7,37.9),(-1.6,37.3),(-2.2,36.8),(-3.6,36.7),(-4.6,36.5),(-5.6,36.0),(-6.3,36.7),(-7.0,37.2),(-7.9,37.0),(-8.9,37.0),(-8.7,38.4),(-9.4,38.8),(-8.9,40.2),(-8.7,41.2),(-8.8,42.1)]
def penin(pos,e,gr,m,rot=(0,0,0),par=None):
    cu=D.curves.new('pen','CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'; cu.extrude=gr; s=cu.splines.new('POLY'); s.points.add(len(PEN)-1); s.use_cyclic_u=True
    for q,(a,b) in zip(s.points,PEN): q.co=((a+3.1)*.77*e,(b-39.9)*e,0,1)
    o=D.objects.new('pen',cu); C.collection.objects.link(o); o.location=pos; o.rotation_euler=rot; cu.materials.append(m); return o
caja((5.25,Y1-.105,2.25),(1.98,.01,1.33),mat('mar',(.045,.110,.155),.8),bis=0)
penin((5.25,Y1-.115,2.25),.148,.012,mat('tierra_mapa',(.42,.33,.17),.9,esc=5),(R(90),0,0))
for a,b in((-8.64,42.43),(-3.7,40.4),(-.9,41.65),(-4.8,37.9)): bola((5.25+(a+3.1)*.77*.148,Y1-.14,2.25+(b-39.9)*.148),.016,mat('rojo',(0,0,0)),s=10)
marca('B')
# ---------- mesas ----------
SITIO={'orion':((0,2.75,.19),0),'gemini':((-3.05,-.35,.02),R(20)),'claude':((0,-1.55,.02),0),'chatgpt':((3.05,-.35,.02),R(-20))}
LAMP={}; BRI=[]
def brillo(o,n): o['g']=n; o.name=n; BRI.append(o); return o
for q,(p,rz) in SITIO.items():
    v=vacio(p,rz); j=q=='orion'; an=2.3 if j else 1.8; c=COL[q]
    caja((0,-.42,.745),(an,.84,.055),ROB,v,bis=.02)
    if j:
        caja((0,-.76,.37),(an-.1,.06,.70),NOG,v)
        for s in(-1,1): caja((s*(an/2-.13),-.40,.36),(.20,.72,.72),NOG,v)
        for s in(-.68,0,.68): caja((s,-.795,.37),(.56,.02,.50),ROB,v); 
    else:
        caja((0,-.72,.48),(an-.16,.03,.42),NOG,v)
        for sx in(-1,1):
            caja((sx*(an/2-.09),-.42,.36),(.06,.06,.70),OSC,v); caja((sx*(an/2-.09),-.42,.03),(.07,.74,.05),OSC,v)
        caja((an/2-.33,-.45,.48),(.36,.50,.44),NOG,v)
        for k in range(3): caja((an/2-.33,-.19,.335+k*.145),(.32,.02,.125),ROB,v); cil((an/2-.33,-.175,.335+k*.145),.014,.03,LAT,v,rot=(R(90),0,0),v=10)
    px=.60; pv=vacio((px,-.50,.772),R(-24)); pv.parent=v
    caja((0,0,.01),(.28,.19,.018),OSC,pv); cil((0,-.02,.12),.018,.22,OSC,pv,v=12); mo=caja((0,0,.36),(.68,.035,.42),OSC,pv,rot=(R(-6),0,0),bis=.012)
    marca('B')
    brillo(caja((0,.0215,.36),(.64,.004,.38),OSC,pv,rot=(R(-6),0,0),bis=0),'pantalla_'+q)
    brillo(caja((0,-.0215,.37),(.085,.004,.085),OSC,pv,rot=(R(-6),R(45),0),bis=0),'sello_'+q)
    brillo(caja((0,-.812 if j else -.742,.55 if j else .56),(.50,.014,.075),OSC,v,bis=0),'placa_'+q)
    kb=caja((0,-.235,.783),(.44,.145,.018),OSC,v,bis=.006)
    for a in range(11):
        for b in range(4): caja((-.190+a*.038,-.287+b*.034,.795),(.031,.027,.010),mat('tecla',(.14,.15,.17),.5),v,bis=0)
    for k in range(4): caja((-.50,-.42,.776+k*.005),(.23,.31,.004),mat('pap',(0,0,0)),v,rot=(0,0,R(6+6*k)),bis=0)
    cil((.27,-.52,.825),.042,.10,mat('taza_'+q,tuple(.10+.55*x for x in c),.4),v,v=24); cil((.27,-.52,.870),.036,.012,mat('cafe',(.05,.025,.012)),v,v=20)
    cil((-.34,-.62,.82),.038,.10,OSC,v,v=16)
    for k in range(4): tubo([(-.34,-.62,.80),(-.37+k*.02,-.62+(k%2)*.03,.96)],[.006,.006],mat('lap%d'%k,LOM[k]),v,4)
    bo=[bola((0,0,.028),(.125,.120,.030),OSC,s=24),bola((.045,.01,.030),(.105,.110,.026),OSC,s=24)]
    for o in bo: pon(o,mat('boina',(.052,.066,.036),.95,esc=50)); o.parent=v; o.location=Vector(o.location)+Vector((-.10 if not j else -.72,-.68 if not j else -.60,.772))
    bola(((-.10 if not j else -.72)-.085,(-.68 if not j else -.60)-.075,.812),(.018,.010,.018),LAT,v,s=12)
    lx=-(an/2-.14); flexo(lx,-.34,.772,0,v)
    # silla
    sil=mat('tapiz',(0,0,0)) if j else mat('sil',(.075,.085,.095),.8,esc=30)
    caja((0,.28,.50),(.52,.48,.09),sil,v,bis=.04); cil((0,.28,.26),.03,.42,OSC,v,v=12)
    for k in range(5): a=k*1.2566; caja((math.cos(a)*.14,.28+math.sin(a)*.14,.05),(.30,.045,.04),OSC,v,rot=(0,0,a))
    al=.80 if j else .55; caja((0,.56,.66+al/2),(.64 if j else .48,.08,al),sil,v,rot=(R(-6),0,0),bis=.045); caja((0,.53,.58),(.08,.05,.24),OSC,v)
    if j:
        for s in(-1,1): bola((s*.28,.60,1.49),.05,LAT,v,s=16)
    marca('B')
    brillo(bola((lx+.172,-.372,1.262),.038,OSC,v,s=14),'bombilla_'+q)
    if not j: brillo(bola((an/2-.10,-.74,.805),.036,OSC,v,s=14),'piloto_'+q)
    C.view_layer.update(); w=v.matrix_world
    LAMP[q]=[luz('SPOT',w@Vector((lx+.172,-.372,1.24)),75,(1,1,1),.04,w@Vector((lx+.42,-.34,.5)),None,R(138)),luz('POINT',w@Vector((lx+.22,-.38,1.16)),6,(1,1,1),.10)]
# rótulo
import glob
f=D.curves.new('ORION','FONT'); f.body='ORIÓN'; f.align_x='CENTER'; f.align_y='CENTER'; f.size=1.0; f.space_character=1.18; f.extrude=.02; f.bevel_depth=.008; f.bevel_resolution=1; f.resolution_u=5
t=glob.glob('/tmp/of/*.ttf'); 
if t: f.font=D.fonts.load(t[0])
o=D.objects.new('rotulo',f); C.collection.objects.link(o); o.location=(0,Y1-.07,2.35); o.rotation_euler=(R(90),0,0); f.materials.append(OSC); brillo(o,'rotulo')
# lámparas colgadas de la sala de mapas y del archivo
for n,(x,y,z) in {'mapas':(mx,my,2.5),'archivo':(-5.0,2.3,2.5)}.items():
    o=cil((x,y,z),.34,.20,mat('pantalla_lampara',(0,0,0)),r2=.10,v=32); cil((x,y,z+.9),.008,1.6,OSC,v=6); marca('B'); brillo(bola((x,y,z-.06),.07,OSC,s=16),'bombilla_'+n)
C.view_layer.update()
# ---------- a mallas ----------
def junta(g,n):
    bpy.ops.object.select_all(action='DESELECT'); l=[o for o in D.objects if o.get('g')==g]
    for o in l: o.select_set(True)
    C.view_layer.objects.active=l[0]; bpy.ops.object.convert(target='MESH'); l=[o for o in C.selected_objects]
    C.view_layer.objects.active=l[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); bpy.ops.object.join(); o=C.object; o.name=o.data.name=n; o['g']=''; return o
oa=junta('A','sala_a'); ob=junta('B','sala_b')
for o in BRI: junta(o.name,o.name)
# caras que nunca se ven (abajo del suelo, tras la pared): fuera
import bmesh
def poda(o,f):
    b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b,geom=[x for x in b.faces if f(x)],context='FACES'); b.to_mesh(o.data); b.free()
poda(oa,lambda f:f.normal.z<-.9 or f.normal.y>.9 or (f.calc_center_median().z<-.005 and f.normal.z<.5 and abs(f.calc_center_median().x)<X-.02 and f.calc_center_median().y>Y0+.02))
poda(ob,lambda f:f.normal.z<-.9 and f.calc_center_median().z<.12)
for o in(oa,ob): print(o.name,'triangulos',sum(len(p.vertices)-2 for p in o.data.polygons))
for o,mg in((oa,.002),(ob,.0012)):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active=o
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=R(60),island_margin=mg,area_weight=0,scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.wm.save_as_mainfile(filepath='/tmp/of/mundo.blend')
print('guardado')
