"""Los cuatro militares: una malla por persona, con huesos. gente.py <quien> ; deja /tmp/of/p_<quien>.blend y .glb"""
import sys; sys.path.insert(0,'/tmp/of')
from sala import *
import numpy as np, bmesh
Q=sys.argv[1]; limpia(); random.seed(7)
X=mat('x',(1,1,1))
T={'orion':dict(piel=(.56,.315,.205),pelo=(.215,.205,.195),ojo=(.10,.055,.025),ancho=1.10,alto=1.05),
   'claude':dict(piel=(.70,.415,.285),pelo=(.300,.080,.024),ojo=(.06,.16,.085),ancho=1.0,alto=1.0),
   'gemini':dict(piel=(.60,.335,.215),pelo=(.032,.018,.012),ojo=(.085,.040,.018),ancho=.90,alto=.965),
   'chatgpt':dict(piel=(.345,.165,.085),pelo=(.016,.011,.009),ojo=(.045,.022,.012),ancho=.99,alto=1.02)}[Q]
AN=T['ancho']; mujer=Q=='gemini'
VEST=(.060,.066,.030); NEG=(.020,.019,.018); BOTA=(.050,.030,.018)
partes=[]      # (objeto, material, función de pesos)
def une(l,vox,suave=6,dec=.3,ruido=0):
    bpy.ops.object.select_all(action='DESELECT'); l2=[]
    for o in l:
        if o.type=='CURVE': C.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.convert(target='MESH'); o=C.object; o.select_set(False)
        l2.append(o)
    for o in l2: o.select_set(True)
    C.view_layer.objects.active=l2[0]; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    if len(l2)>1: bpy.ops.object.join()
    o=C.object
    if vox:
        r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=vox; r.use_smooth_shade=True
        s=o.modifiers.new('s','SMOOTH'); s.factor=.5; s.iterations=suave
        if dec<1: d=o.modifiers.new('d','DECIMATE'); d.ratio=dec
        bpy.ops.object.convert(target='MESH'); o=C.object
    for p in o.data.polygons: p.use_smooth=True
    return o
def corta(o,f,ajusta=None):
    b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b,geom=[v for v in b.verts if f(v.co)],context='VERTS')
    if ajusta:                                           # el borde del pelo se mete en la piel: no se ve el canto
        bo={v for e in b.edges if e.is_boundary for v in e.verts}; ve={w.other_vert(v) for v in bo for w in v.link_edges}-bo
        for v in bo: v.co+=(Vector((0,.01,1.60))-v.co).normalized()*ajusta
        for v in ve: v.co+=(Vector((0,.01,1.60))-v.co).normalized()*ajusta*.35
    b.to_mesh(o.data); b.free(); return o
def mete(o,m,peso): pon(o,m); partes.append((o,peso)); return o
ss=lambda a,b,x: (lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))
V=Vector
# ---------- huesos ----------
HO=V((.185*AN,0,1.355)); CO=V((.185*AN+.145,.012,1.120)); MU=V((.185*AN+.262,-.030,.895)); CA=V((.095,0,.90)); RO=V((.108,-.012,.485)); TO=V((.112,.012,.09))
es=lambda v,s: V((v.x*s,v.y,v.z))
HUE={'cadera':(V((0,0,.90)),V((0,0,1.06)),None),'pecho':(V((0,0,1.06)),V((0,0,1.40)),'cadera'),'cabeza':(V((0,.005,1.43)),V((0,0,1.62)),'pecho')}
for s,n in((1,'d'),(-1,'i')):
    HUE['brazo_'+n]=(es(HO,s),es(CO,s),'pecho'); HUE['ante_'+n]=(es(CO,s),es(MU,s),'brazo_'+n); HUE['mano_'+n]=(es(MU,s),es(MU+V((.045,-.02,-.085)),s),'ante_'+n)
    HUE['muslo_'+n]=(es(CA,s),es(RO,s),'cadera'); HUE['pierna_'+n]=(es(RO,s),es(TO,s),'muslo_'+n); HUE['pie_'+n]=(es(TO,s),es(TO+V((.01,-.14,-.05)),s),'pierna_'+n)
EZ=1.592; EX=.0385; EY=-.0985
HUE['parpados']=(V((0,EY+.016,EZ)),V((0,EY-.02,EZ)),'cabeza'); HUE['cejas']=(V((0,-.11,EZ+.045)),V((0,-.14,EZ+.045)),'cabeza'); HUE['boca']=(V((0,-.118,1.503)),V((0,-.15,1.503)),'cabeza'); HUE['ojos']=(V((0,EY+.014,EZ)),V((0,EY-.05,EZ)),'cabeza')
def brazo(p,n,s):
    h=es(HO,s); c=es(CO,s); m=es(MU,s); d=(c-h).normalized(); t=(p-h).dot(d); L=(c-h).length
    ej=h+d*max(-.02,min(L,t)); dist=(p-ej).length; a=ss(-.045,.055,t)*(1 if p.x*s>.215*AN+.02 else ss(.125,.085,dist)); f=ss(-.045,.045,(p-c).dot(((m-c).normalized()+d).normalized())); return a,f
def w_torso(p):
    s=1 if p.x>=0 else -1; n='d' if s>0 else 'i'; a,f=brazo(p,n,s); z=ss(1.00,1.15,p.z); return {'brazo_'+n:a*(1-f),'ante_'+n:a*f,'pecho':(1-a)*z,'cadera':(1-a)*(1-z)}
def w_pierna(p):
    a=ss(.93,.80,p.z); m=ss(-.035,.035,p.x); k=ss(.535,.435,p.z); r={'cadera':1-a}
    for n,l in(('d',m),('i',1-m)): r['muslo_'+n]=a*l*(1-k); r['pierna_'+n]=a*l*k
    return r
rig=lambda h: lambda p:{h:1}
lado=lambda h: lambda p:{h+('_d' if p.x>0 else '_i'):1}
# ---------- guerrera ----------
t=[bola((0,.005,1.245),(.178*AN,.118,.185),X),bola((0,.0,1.06),(.150*AN,.108,.17),X),bola((0,.004,.935),(.168*(1.03 if mujer else 1),.122,.115),X),bola((0,.012,1.37),(.135*AN,.080,.065),X)]
for s in(-1,1):
    t+=[bola((s*.168*AN,.002,1.345),(.072,.070,.066),X),tubo([es(HO,s),es(CO,s),es(MU+(CO-MU)*.10,s)],[.066,.056,.047],X), bola((s*.082*AN,-.088 if mujer else -.078,1.265),(.072,.045 if mujer else .034,.062),X)]
o=une(t,.0095,9,.20)
mete(o,mat('camo',VEST,.9),w_torso)
# faldón, bolsillos inclinados, solapa central, cuello y puños
pz=[]
for s in(-1,1):
    pz.append(caja((s*.088*AN,-.123 if mujer else -.112,1.262),(.098,.016,.100),X,rot=(R(-9),R(s*-16),R(s*16)),bis=.006)); pz.append(caja((s*.088*AN,-.132 if mujer else -.121,1.302),(.104,.014,.030),X,rot=(R(-9),R(s*-16),R(s*16)),bis=.005))
    d=(es(MU,s)-es(CO,s)).normalized(); c=es(MU,s)-d*.030; o=cil(c,.046,.036,X,rot=d.to_track_quat('Z','Y').to_euler(),v=20); pz.append(o)
    c2=es(HO,s)+(es(CO,s)-es(HO,s))*.0
pz.append(caja((0,-.116,1.16),(.034,.018,.36),X,rot=(R(-3),0,0),bis=.005))
for o in pz:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active=o; bpy.ops.object.convert(target='MESH'); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); mete(C.object,mat('camo',(0,0,0)),w_torso)
for s in(-1,1):                                          # cuello camisero abierto
    o=tubo([(s*.012,-.098,1.372),(s*.062,-.062,1.418),(s*.070,.018,1.436),(0,.070,1.440)],[.016,.022,.021,.020],X); o=une([o],0); mete(o,mat('camo',(0,0,0)),rig('pecho'))
mete(une([bola((0,-.045,1.395),(.052,.048,.05),X)],0),mat('camiseta',(.045,.052,.026),.9),rig('pecho'))
# cinturón
bpy.ops.mesh.primitive_torus_add(major_radius=1,minor_radius=.055,major_segments=40,minor_segments=8,location=(0,.002,.985)); o=C.object; o.scale=(.154*AN+.004,.1135,.34); bpy.ops.object.transform_apply(scale=True,location=True); mete(o,mat('cinto',(.040,.044,.022),.7),w_torso)
o=une([caja((0,-.126,.985),(.050,.014,.040),X,bis=.005)],0); mete(o,mat('negro',NEG,.4),rig('cadera'))
# ---------- pantalón y botas ----------
t=[bola((0,.006,.915),(.155*(1.05 if mujer else 1),.116,.10),X)]
for s in(-1,1): t+=[tubo([es(CA+V((0,0,.03)),s),es(CA*.5+RO*.5,s),es(RO,s),es(RO*.45+TO*.55,s),es(TO+V((0,0,.125)),s)],[.094,.086,.070,.069,.066],X),bola((s*.168,.004,.665),(.032,.062,.078),X)]
o=une(t,.0098,8,.20); mete(o,mat('camo',(0,0,0)),w_pierna)
for s in(-1,1):
    b=une([cil((s*.112,.014,.155),.053,.17,X,r2=.058,v=24),bola((s*.112,.012,.065),(.050,.062,.058),X),bola((s*.116,-.075,.046),(.049,.095,.045),X),bola((s*.117,-.120,.044),(.049,.055,.042),X)],.0085,5,.4); mete(b,mat('bota',BOTA,.5),rig('pie_'+('d' if s>0 else 'i')))
    b=une([bola((s*.1145,.022,.012),(.050,.060,.012),X),bola((s*.1165,-.070,.012),(.054,.112,.012),X)],0); mete(b,mat('suela',(.012,.011,.010),.8),rig('pie_'+('d' if s>0 else 'i')))
# ---------- cabeza ----------
mj=.92 if mujer else 1.0
h=[bola((0,.012,1.625),(.098,.114,.108),X),bola((0,-.014,1.556),(.0835*mj,.0935,.083),X),bola((0,-.040,1.515),(.062*mj,.066,.052),X),bola((0,-.074,1.497),(.032*mj,.030,.024),X),tubo([(0,.018,1.38),(0,.012,1.50)],[.056*mj,.055*mj],X)]
for s in(-1,1):
    h+=[bola((s*.042*mj,-.062,1.556),(.034,.037,.030),X),bola((s*.100,.012,1.585),(.011,.024,.034),X,rot=(R(-10),0,R(s*16)))]
h+=[tubo([(0,-.100,1.612),(0,-.117,1.580),(0,-.128,1.558)],[.011,.013,.017],X),bola((-.013,-.117,1.553),(.011,.012,.010),X),bola((.013,-.117,1.553),(.011,.012,.010),X),bola((0,-.086,1.630),(.066,.022,.022),X)]
o=une(h,.0052,11,.22)
# cuencas: hunde un poco la piel donde va el ojo
for v in o.data.vertices:
    for s in(-1,1):
        d=(v.co-V((s*EX,EY-.008,EZ))); k=math.exp(-(d.x**2/.0185**2+d.z**2/.0145**2)); v.co.y+=.020*k if v.co.y<0 else 0
mete(o,mat('piel',T['piel'],.55),rig('cabeza'))
pc=mat('piel',(0,0,0)); pel=mat('pelo',T['pelo'],.75)
for s in(-1,1):
    e=V((s*EX,EY+.014,EZ))
    mete(une([bola(e,(.0205,.0205,.0185),X,s=20)],0),mat('blanco',(.78,.76,.73),.15),rig('ojos'))
    mete(une([bola(e+V((-s*.001,-.0155,0)),(.0108,.0062,.0112),X,s=16)],0),mat('iris',T['ojo'],.1),rig('ojos')); mete(une([bola(e+V((-s*.001,-.0192,0)),(.0060,.0036,.0064),X,s=12)],0),mat('pupila',(.004,.003,.003),.05),rig('ojos'))
    mete(une([bola(e+V((s*.0035,-.0212,.0045)),(.0022,.0015,.0022),X,s=8)],0),mat('chispa',(1,1,1),.1),rig('ojos'))
    o=une([bola(e,(.0228,.0228,.0212),X,s=24)],0); corta(o,lambda c:c.z<EZ+.0085 or c.y>EY+.030); mete(o,pc,rig('parpados'))
    o=une([bola(e,(.0222,.0218,.0205),X,s=24)],0); corta(o,lambda c:c.z>EZ-.0095 or c.y>EY+.030); mete(o,pc,rig('cabeza'))
    if mujer: mete(une([tubo([(s*(EX-.019),EY+.001,EZ+.0075),(s*EX,EY-.0115,EZ+.0118),(s*(EX+.024),EY+.002,EZ+.0095)],[.0008,.0019,.0012],X)],0),pel,rig('parpados'))
    g=.0042 if mujer else .0068; mete(une([tubo([(s*.014,-.116,EZ+.034),(s*.038,-.117,EZ+.042),(s*.066,-.092,EZ+.030)],[g,g*1.05,g*.4],X)],0),pel,rig('cejas'))
lab=(T['piel'][0]*.80,T['piel'][1]*(.50 if mujer else .62),T['piel'][2]*(.52 if mujer else .62)); ml=mat('labio',lab,.5)
mete(une([tubo([(-.027,-.097,1.507),(-.010,-.1115,1.5068),(0,-.1115,1.5052),(.010,-.1115,1.5068),(.027,-.097,1.507)],[.0012,.0040,.0035,.0040,.0012],X)],0),ml,rig('cabeza'))
mete(une([tubo([(-.025,-.097,1.504),(0,-.1115,1.4985),(.025,-.097,1.504)],[.0012,.0052,.0012],X)],0),ml,rig('cabeza'))
mete(une([bola((0,-.1050,1.5030),(.0195,.0125,.0022),X,s=16)],0),mat('dentro',(.05,.012,.010),.6),rig('boca'))
# ---------- pelo ----------
if Q=='orion':
    p=une([bola((0,.016,1.632),(.1035,.1195,.111),X),bola((-.02,-.045,1.712),(.072,.062,.030),X),bola((.03,-.030,1.716),(.060,.066,.028),X)],.0058,3,.4); corta(p,lambda c:(c.y<-.052 and c.z<1.690) or (c.y<-.006 and c.z<1.615) or (c.y<.040 and c.z<1.565) or c.z<1.500+max(0,.10-c.y)*.5,.011); mete(p,pel,rig('cabeza'))
    b=une([bola((0,-.022,1.535),(.0905,.0955,.074),X),bola((0,-.078,1.487),(.047,.041,.036),X)],.0055,3,.45); corta(b,lambda c:c.y>.022 or (c.z>1.522+max(0,abs(c.x)-.034)*1.55) or (abs(c.x)<.029 and c.z>1.494 and c.y<-.08),.011); mete(b,pel,rig('cabeza'))
    for s in(-1,1): mete(une([tubo([(s*.002,-.1235,1.5245),(s*.020,-.1165,1.5195),(s*.036,-.094,1.502)],[.0062,.0066,.0035],X)],0),pel,rig('cabeza'))
elif Q=='claude':
    l=[bola((0,.018,1.636),(.1045,.1195,.112),X)]
    for k in range(9): a=-.062+k*.0165; l.append(tubo([(-.058,-.010+k*.004,1.708),(a*.6+.01,-.062,1.734-.002*abs(k-3)),(a+.026,-.092,1.698-.0030*k)],[.018,.019,.010],X))
    p=une(l,.0056,3,.4); corta(p,lambda c:(c.y<-.055 and c.z<1.682) or (c.y<-.008 and c.z<1.618) or (c.y<.038 and c.z<1.560) or c.z<1.492,.011); mete(p,pel,rig('cabeza'))
    for s in(-1,1):
        bpy.ops.mesh.primitive_torus_add(major_radius=.0262,minor_radius=.0016,major_segments=32,minor_segments=6,location=(s*EX,-.1235,EZ-.001),rotation=(R(90),0,R(s*7))); mete(une([C.object],0),mat('gafa',(.42,.24,.07),.3),rig('cabeza'))
        mete(une([tubo([(s*(EX+.0255),-.120,EZ+.004),(s*.098,-.055,EZ+.008),(s*.103,.014,EZ+.004)],[.0016]*3,X)],0),mat('gafa',(0,0,0)),rig('cabeza'))
    mete(une([tubo([(-.0135,-.1245,EZ+.004),(0,-.1285,EZ+.007),(.0135,-.1245,EZ+.004)],[.0016]*3,X)],0),mat('gafa',(0,0,0)),rig('cabeza'))
elif Q=='gemini':
    l=[bola((0,.020,1.634),(.1055,.1205,.113),X),bola((0,.030,1.575),(.099,.100,.075),X)]
    for s in(-1,1): l.append(tubo([(s*.010,-.082,1.712),(s*.066,-.072,1.685),(s*.098,-.022,1.632),(s*.092,.060,1.560)],[.018,.022,.020,.014],X))
    p=une(l,.0056,3,.4); corta(p,lambda c:(c.y<-.030 and c.z<1.650-max(0,abs(c.x)-.075)*2) or (c.y<.030 and c.z<1.585) or c.z<1.512,.011); mete(p,pel,rig('cabeza'))
    bu=[bola((0,.135,1.555),(.046,.040,.044),X)]+[tubo([(math.cos(a)*.030,.150,1.555+math.sin(a)*.030),(math.cos(a+1.1)*.046,.140,1.555+math.sin(a+1.1)*.044),(math.cos(a+2.2)*.032,.118,1.555+math.sin(a+2.2)*.032)],[.010,.013,.008],X) for a in(0,1.57,3.14,4.71)]
    mete(une(bu,.0055,2,.4),pel,rig('cabeza'))
else:
    p=une([bola((0,.016,1.633),(.1020,.1180,.1105),X),bola((0,-.008,1.690),(.080,.094,.050),X)],.0056,3,.4); corta(p,lambda c:(c.y<-.060 and c.z<1.680) or (c.y<-.018 and c.z<1.628) or (c.y<.036 and c.z<1.575) or c.z<1.520,.011); mete(p,pel,rig('cabeza'))
# ---------- manos ----------
for s,n in((1,'d'),(-1,'i')):
    m=es(MU,s); d=(es(MU,s)-es(CO,s)).normalized(); out=V((s*1.0,0,0)); nor=V((s*.62,.35,.0)); nor=(nor-d*nor.dot(d)).normalized(); lat=d.cross(nor).normalized()   # nor: dorso; lat: a lo ancho
    if lat.y>0: lat=-lat                                # lat mira adelante: lado del pulgar
    q=[tubo([m-d*.035,m+d*.010],[.027,.029],X)]
    for k in range(5): q.append(tubo([m+d*.012+lat*(.026-.013*k),m+d*.080+lat*(.029-.0145*k)],[.0135,.0125],X,res=4))
    for k in range(4):
        b=m+d*.080+lat*(.031-.0205*k); L=[.062,.070,.064,.050][k]; q.append(tubo([b,b+d*L*.5-nor*.006,b+d*L*.95-nor*.022],[.0108,.0100,.0078],X,res=6))
    b=m+d*.030+lat*.030; q.append(tubo([b,b+d*.030+lat*.022-nor*.004,b+d*.062+lat*.030-nor*.012],[.0135,.0118,.0085],X,res=6))
    mete(une(q,.0048,4,.20),pc,rig('mano_'+n))
# ---------- distintivos: brazalete PM en el izquierdo, galleta, divisa ----------
def banda(c,d,r0,r1,l,n,peso,seg=28):
    """Tubo abierto con su dibujo: u da la vuelta, v a lo largo."""
    z=d.normalized(); x=V((0,-1,0)); x=(x-z*x.dot(z)).normalized(); y=z.cross(x); vs=[];fs=[];uv=[]
    for a in range(seg+1):
        g=a/seg*2*math.pi; e=x*math.cos(g)+y*math.sin(g); vs+=[c-z*l/2+e*r0,c+z*l/2+e*r1]
    for a in range(seg): fs.append((a*2,a*2+2,a*2+3,a*2+1))
    me=D.meshes.new(n); me.from_pydata(vs,[],fs); u=me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices: v=me.loops[li].vertex_index; u.data[li].uv=((v//2)/seg,1-(v%2))
    o=D.objects.new(n,me); C.collection.objects.link(o); mete(o,mat(n,(1,1,1),.8),peso); return o
hi,ci=es(HO,1),es(CO,1)                                 # su izquierda es +x: mira hacia -y
d=(ci-hi); banda(hi+d*.50,d,.0655,.0605,.135,'brazalete',lambda p:{'brazo_d':1})
def chapa(c,t,rot,n,h):
    me=D.meshes.new(n); a,b=t[0]/2,t[1]/2; me.from_pydata([(-a,0,-b),(a,0,-b),(a,0,b),(-a,0,b)],[],[(0,1,2,3)]); u=me.uv_layers.new(name='UVMap')
    for li,q in zip(range(4),((0,0),(1,0),(1,1),(0,1))): u.data[li].uv=q
    o=D.objects.new(n,me); C.collection.objects.link(o); o.location=c; o.rotation_euler=rot; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active=o; bpy.ops.object.transform_apply(location=True,rotation=True); mete(o,mat(n,(1,1,1),.8),rig(h)); return o
yp=-.1415 if mujer else -.1305
chapa((-.088*AN,yp+.002,1.334),(.108,.026),(R(-20),R(0),R(-16)),'galleta','pecho'); chapa((.088*AN,yp+.002,1.334),(.108,.026),(R(-20),R(0),R(16)),'ejercito','pecho')
chapa((0,-.1290 if mujer else -.1265,1.262),(.050,.050),(R(-4),0,0),'divisa','pecho')
# ---------- esqueleto, pesos, UV y sombra propia ----------
ad=D.armatures.new('huesos'); ao=D.objects.new('persona_'+Q,ad); C.collection.objects.link(ao); C.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
for n,(a,b,pa) in HUE.items():
    e=ad.edit_bones.new(n); e.head=a; e.tail=b
    if pa: e.parent=ad.edit_bones[pa]
bpy.ops.object.mode_set(mode='OBJECT')
for o,peso in partes:
    for n in HUE: o.vertex_groups.new(name=n)
    for v in o.data.vertices:
        w=peso(o.matrix_world@v.co); s=sum(w.values()) or 1
        for n,x in w.items():
            if x/s>.01: o.vertex_groups[n].add([v.index],x/s,'REPLACE')
    me=o.data
    if not me.uv_layers or me.materials[0].name.startswith('camo'):
        while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        u=me.uv_layers.new(name='UVMap')
        for p in me.polygons:                            # proyección por la cara que más mira: el pixelado queda a su tamaño
            a=p.normal; e=max(range(3),key=lambda k:abs(a[k])+(.25 if k==1 else 0))
            for li in p.loop_indices: c=me.vertices[me.loops[li].vertex_index].co; u.data[li].uv=((c.y if e==0 else c.x)/.46,(c.y if e==2 else c.z)/.46)
    else: me.uv_layers[0].name='UVMap'
bpy.ops.object.select_all(action='DESELECT')
for o,_ in partes: o.select_set(True)
C.view_layer.objects.active=partes[0][0]; bpy.ops.object.join(); o=C.object; o.name=o.data.name='cuerpo_'+Q; me=o.data
ca=me.color_attributes.new('Color','FLOAT_COLOR','CORNER'); me.color_attributes.active_color=ca; me.color_attributes.render_color_index=0
s=C.scene; s.render.engine='CYCLES'; s.cycles.samples=40; w=D.worlds.new('w'); s.world=w; w.light_settings.distance=.35
for p in me.materials: p.use_nodes=True
bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
n=len(me.loops); a=np.empty(n*4,np.float32); ca.data.foreach_get('color',a); a=a.reshape(-1,4); ao_=a[:,:1]*.72+.28
base=np.ones((n,3),np.float32); TEX=('camo','brazalete','galleta','ejercito','divisa')
cols=[(1,1,1) if m.name.split('.')[0] in TEX else tuple(m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value)[:3] for m in me.materials]
mi=np.empty(len(me.polygons),np.int32); me.polygons.foreach_get('material_index',mi); lt=np.empty(len(me.polygons),np.int32); me.polygons.foreach_get('loop_total',lt); base=np.array(cols,np.float32)[np.repeat(mi,lt)]
vi=np.empty(n,np.int32); me.loops.foreach_get('vertex_index',vi); co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)[vi]; nm=np.array([m.name.split('.')[0] for m in me.materials])[np.repeat(mi,lt)]
piel=(nm=='piel'); cara=piel&(co[:,2]>1.47)
def mancha(cx,cy,cz,r,tono,f):                           # mejillas, nariz y orejas con más color
    d=((co-np.array([cx,cy,cz]))**2).sum(1); k=(np.exp(-d/r**2)*f*cara)[:,None]; base[:]=base*(1-k)+base*np.array(tono)*k
ro=(1.10,.72,.70)
for s_ in(-1,1): mancha(s_*.050,-.088,1.552,.024,ro,.55); mancha(s_*.105,.012,1.585,.030,ro,.5); mancha(s_*EX,-.105,EZ+.006,.017,(.80,.66,.66),.5)
mancha(0,-.135,1.556,.018,ro,.6)
if Q=='chatgpt': k=(cara&(co[:,2]<1.545)&(co[:,1]<.02))[:,None]; base=base*(1-.10*k)
pl=(nm=='pelo')[:,None]; an=np.arctan2(co[:,0],-co[:,1]+.02); base=np.where(pl,base*(1+.22*np.sin(an*58+co[:,2]*40)[:,None]),base)
a[:,:3]=base*ao_; a[:,3]=1; ca.data.foreach_set('color',a.ravel())
# solo quedan estos materiales: liso (color por vértice), camo y los distintivos
fin=['liso','camo','brazalete','galleta','ejercito','divisa']; idx=np.array([fin.index(m.name.split('.')[0]) if m.name.split('.')[0] in fin else 0 for m in me.materials],np.int32)[mi]
ms=[mat('f_'+x,(1,1,1),.7) for x in fin]; me.materials.clear(); [me.materials.append(m) for m in ms]; me.polygons.foreach_set('material_index',idx)
for m in ms:
    nt=m.node_tree; vc=nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name='Color'; nt.links.new(vc.outputs[0],nt.nodes['Principled BSDF'].inputs['Base Color'])
mo=o.modifiers.new('arma','ARMATURE'); mo.object=ao; o.parent=ao; print(Q,'triangulos',sum(len(p.vertices)-2 for p in me.polygons))
bpy.ops.wm.save_as_mainfile(filepath='/tmp/of/p_%s.blend'%Q)
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ao.select_set(True)
bpy.ops.export_scene.gltf(filepath='/tmp/of/p_%s.glb'%Q,use_selection=True,export_format='GLB',export_animations=False,export_vertex_color='ACTIVE',export_yup=True,export_skins=True,export_all_influences=False)
# foto de prueba
ajusta(14); s.view_settings.exposure=.2
luz('AREA',(-1.5,-2,2.6),60,(1,.9,.8),1.2,(0,0,1.4)); luz('AREA',(1.8,-1,2.2),25,(.7,.8,1),1,(0,0,1.3)); w=s.world; s.world.node_tree.nodes['Background'].inputs[1].default_value=3
im=D.images.load('/tmp/of/camo.png') if __import__('os').path.exists('/tmp/of/camo.png') else None
if im:
    nt=ms[1].node_tree; ti=nt.nodes.new('ShaderNodeTexImage'); ti.image=im; ti.interpolation='Closest'; mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; nt.links.new(ti.outputs[0],mx.inputs[6]); nt.links.new([n for n in nt.nodes if n.type=='VERTEX_COLOR'][0].outputs[0],mx.inputs[7]); nt.links.new(mx.outputs[2],nt.nodes['Principled BSDF'].inputs['Base Color'])
c=D.cameras.new('c'); co_=D.objects.new('c',c); C.collection.objects.link(co_); s.camera=co_; c.lens=85
for k,(l,m,an_,al_) in enumerate([((.55,-1.35,1.66),(0,0,1.56),420,420),((.9,-4.6,1.5),(0,0,.88),360,640)]):
    co_.location=l; co_.rotation_euler=(V(m)-V(l)).to_track_quat('-Z','Y').to_euler(); s.render.resolution_x=an_; s.render.resolution_y=al_; foto('/tmp/of/f_%s_%d.png'%(Q,k))
