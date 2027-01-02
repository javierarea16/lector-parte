"""La oficina de Orión: sala, mesas y personajes. python3 sala.py prueba|base|... """
import bpy, math, sys, random
from mathutils import Vector, Euler, Matrix
R=math.radians
C=bpy.context; D=bpy.data
def limpia():
    bpy.ops.wm.read_factory_settings(use_empty=True)
mats={}
def mat(n,c,r=.6,m=0,e=None,f=0,ss=0,esc=0):
    if n in mats and mats[n]: return mats[n]
    x=D.materials.new(n); x.use_nodes=True; b=x.node_tree.nodes['Principled BSDF']; s=lambda k,v:b.inputs[k].__setattr__('default_value',v)
    s('Base Color',(*c,1)); s('Roughness',r); s('Metallic',m)
    if e: s('Emission Color',(*e,1)); s('Emission Strength',f)
    if ss: s('Subsurface Weight',ss); s('Subsurface Radius',(.15,.06,.04))
    if esc:                                               # veta o grano
        t=x.node_tree; no=t.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=esc; no.inputs['Detail'].default_value=6
        mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[6].default_value=(*[k*.62 for k in c],1); mx.inputs[7].default_value=(*[min(1,k*1.25) for k in c],1)
        t.links.new(no.outputs['Fac'],mx.inputs[0]); t.links.new(mx.outputs[2],b.inputs['Base Color'])
        bu=t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=.25; t.links.new(no.outputs['Fac'],bu.inputs['Height']); t.links.new(bu.outputs['Normal'],b.inputs['Normal'])
    mats[n]=x; return x
def pon(o,m,par=None,liso=True):
    o.data.materials.clear(); o.data.materials.append(m)
    if liso and o.type=='MESH':
        for p in o.data.polygons: p.use_smooth=True
    if par: o.parent=par
    return o
def caja(p,t,m,par=None,rot=(0,0,0),bis=.015):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p,rotation=rot); o=C.object; o.scale=t
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bis: b=o.modifiers.new('b','BEVEL'); b.width=min(bis,min(t)*.45); b.segments=3; 
    return pon(o,m,par,False)
def bola(p,t,m,par=None,rot=(0,0,0),s=32):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=s,ring_count=s//2,location=p,rotation=rot); o=C.object; o.scale=t if hasattr(t,'__len__') else (t,)*3; return pon(o,m,par)
def cil(p,r,h,m,par=None,rot=(0,0,0),r2=None,v=40):
    bpy.ops.mesh.primitive_cone_add(vertices=v,radius1=r,radius2=r if r2 is None else r2,depth=h,location=p,rotation=rot); o=C.object; pon(o,m,par,False)
    b=o.modifiers.new('b','BEVEL'); b.width=.008; b.segments=2
    return o
def tubo(pts,rad,m,par=None,res=12):
    """Curva por puntos con su radio en cada uno: cuernos, brazos, flexos."""
    cu=D.curves.new('t','CURVE'); cu.dimensions='3D'; cu.bevel_depth=1; cu.bevel_resolution=6; cu.resolution_u=res; cu.use_fill_caps=True
    s=cu.splines.new('BEZIER'); s.bezier_points.add(len(pts)-1)
    for q,p,r in zip(s.bezier_points,pts,rad): q.co=p; q.radius=r; q.handle_left_type=q.handle_right_type='AUTO'
    o=D.objects.new('t',cu); C.collection.objects.link(o); cu.materials.append(m)
    if par: o.parent=par
    return o
def vacio(p,rz=0):
    o=D.objects.new('v',None); C.collection.objects.link(o); o.location=p; o.rotation_euler=(0,0,rz); return o
def luz(tipo,p,f,c,t=.2,mira=None,par=None,ang=None):
    l=D.lights.new('l',tipo); l.energy=f; l.color=c
    if tipo=='AREA': l.size=t
    else: l.shadow_soft_size=t
    if tipo=='SPOT' and ang: l.spot_size=ang; l.spot_blend=.6
    o=D.objects.new('l',l); C.collection.objects.link(o); o.location=p
    if mira is not None: o.rotation_euler=(Vector(mira)-Vector(p)).to_track_quat('-Z','Y').to_euler()
    if par: o.parent=par
    return o

COL={'orion':(1,.29,.05),'gemini':(.10,.34,1),'claude':(1,.33,.09),'chatgpt':(.05,.78,.42)}
SITIO={'orion':((0,1.15,.18),0),'gemini':((-3.35,-.55,0),R(24)),'claude':((0,-2.15,0),0),'chatgpt':((3.35,-.55,0),R(-24))}

def sala():
    mad=mat('suelo',(.085,.042,.022),.42,esc=9); pared=mat('pared',(.030,.045,.060),.9,esc=3); zoc=mat('zoc',(.020,.028,.036),.5); lat=mat('laton',(.55,.33,.12),.28,1)
    # tarima de tablas
    random.seed(4)
    for i in range(27):
        x=-6.5+i*.5
        y=-5.2+random.random()*1.2
        while y<3.2:
            l=1.6+random.random()*1.4; k=.75+random.random()*.5
            caja((x,y+l/2,-.03),(.485,l-.012,.06),mat('tabla%d'%random.randrange(5),(.085*k,.042*k,.022*k),.38,esc=7)); y+=l
    caja((0,3.25,2.1),(13.2,.16,4.4),pared,bis=0); caja((0,3.12,.55),(13.2,.10,1.1),mat('friso',(.022,.034,.046),.45),bis=.02)
    for i in range(22): caja((-6.3+i*.6,3.06,.55),(.05,.05,.98),zoc)
    caja((0,3.05,1.12),(13.2,.10,.06),lat); caja((0,3.03,.06),(13.2,.10,.14),zoc)
    # ventanas con noche
    for sx in (-1,1):
        x=sx*3.55
        caja((x,3.17,2.5),(1.9,.06,2.1),mat('cielo',(.01,.02,.05),1,e=(.035,.085,.23),f=1.1),bis=0)
        for k in range(36): bola((x-.9+random.random()*1.8,3.13,1.9+random.random()*1.6),.004+random.random()*.006,mat('estrella',(1,1,1),1,e=(.8,.88,1),f=9),s=8)
        for dx in (-.95,-.02,.95): caja((x+dx,3.10,2.5),(.06,.10,2.15),zoc)
        for z in (1.42,2.72,3.56): caja((x,3.10,z),(1.96,.10,.06),zoc)
        # montes
        for k in range(5): bola((x-.85+k*.42,3.15,1.42),(.34,.02,.20+.22*random.random()),mat('monte',(.004,.008,.014),1),s=16)
    # estantería de archivadores, a cada lado
    for sx in (-1,1):
        x=sx*5.65
        caja((x,2.85,1.5),(1.3,.05,3),zoc)
        for z in (.05,.78,1.5,2.22,2.95): caja((x,2.66,z),(1.3,.42,.045),mat('balda',(.09,.045,.022),.5,esc=8))
        for dx in (-.65,.65): caja((x+dx,2.66,1.5),(.045,.42,3),mat('balda',(0,0,0)))
        for z in (.08,.81,1.53,2.25):
            a=x-.58
            while a<x+.5:
                g=.05+random.random()*.06; h=.42+random.random()*.14
                if random.random()<.86: caja((a+g/2,2.62,z+h/2),(g-.008,.30,h),mat('lomo%d'%random.randrange(6),random.choice([(.16,.03,.02),(.03,.07,.11),(.20,.13,.05),(.05,.09,.06),(.10,.07,.05),(.22,.20,.16)]),.7),rot=(0,random.choice([0,0,0,.08]),0),bis=.006)
                a+=g
    # alfombra y estrado del jefe
    cil((0,-.35,.008),3.0,.012,mat('alf',(.095,.016,.012),.95,esc=40),v=96); cil((0,-.35,.012),2.72,.013,mat('alf2',(.045,.010,.010),.95,esc=40),v=96)
    cil((0,1.45,.08),1.95,.16,mat('estr',(.06,.030,.016),.4,esc=8),v=96); cil((0,1.45,.155),1.97,.02,lat,v=96)
    # plantas
    for x,y in ((-5.9,.9),(5.9,.9)):
        cil((x,y,.28),.24,.56,mat('tiesto',(.05,.05,.055),.5),r2=.30)
        for k in range(15):
            a=k*2.4; h=.9+random.random()*.9; l=.35+random.random()*.45
            tubo([(x,y,.5),(x+math.cos(a)*l*.35,y+math.sin(a)*l*.35,.5+h*.7),(x+math.cos(a)*l,y+math.sin(a)*l,.5+h*.72)],[.016,.05,.003],mat('hoja',(.018,.075,.030),.45))
    # rótulo de neón
    f=D.curves.new('ORION','FONT'); f.body='ORIÓN'; f.align_x='CENTER'; f.align_y='CENTER'; f.size=.98; f.space_character=1.16; f.extrude=.02; f.bevel_depth=.006
    import glob
    fu=glob.glob('/tmp/of/*.ttf')
    if fu: f.font=D.fonts.load(fu[0])
    o=D.objects.new('ORION',f); C.collection.objects.link(o); o.location=(0,3.02,2.72); o.rotation_euler=(R(90),0,0); f.materials.append(mat('neon',(1,.3,.06),.4,e=(1,.20,.03),f=5.5))
    luz('AREA',(0,2.7,2.7),26,(1,.28,.07),1.9,(0,3.2,2.6))

def mesa(q,enc=True,rojo=False):
    p,rz=SITIO[q]; v=vacio(p,rz); c=COL[q]; jefe=q=='orion'
    mad=mat('mesa',(.17,.080,.034),.34,esc=6); osc=mat('pata',(.018,.020,.024),.4,.5)
    an=2.25 if jefe else 1.75
    caja((0,-.42,.74),(an,.80,.06),mad,v,bis=.02)
    if jefe:
        caja((0,-.74,.37),(an-.1,.06,.70),mat('frente',(.12,.055,.024),.4,esc=6),v)
        for s in (-1,1): caja((s*(an/2-.12),-.40,.36),(.10,.66,.72),mad,v)
        for s in (-.68,0,.68): caja((s,-.775,.37),(.52,.02,.46),mat('panel',(.15,.07,.03),.4,esc=6),v)
    else:
        caja((0,-.70,.50),(an-.16,.03,.36),mat('frente',(.12,.055,.024),.4,esc=6),v)
        for sx in (-1,1):
            for y in (-.10,-.74): cil((sx*(an/2-.08),y,.36),.022,.72,osc,v)
    # placa con su color
    caja((0,-.80 if jefe else -.725,.50 if jefe else .52),(.46,.02,.07),mat('placa_'+q+('1' if enc else '0')+('r' if rojo else ''),c,.5,e=(1,.02,.02) if rojo else c,f=(4 if enc else .05) if not rojo else 5),v,bis=.008)
    # pantalla, de espaldas y a un lado, para que se le vea la cara
    px=.62 if jefe else .52; pv=vacio((px,-.42,.77),R(-26)); pv.parent=v
    caja((0,0,.015),(.30,.20,.02),osc,pv); cil((0,.02,.12),.02,.22,osc,pv)
    caja((0,0,.38),(.66,.035,.40),osc,pv,rot=(R(-6),0,0),bis=.014)
    if enc: caja((0,.022,.38),(.62,.004,.36),mat('pant_'+q,c,.5,e=c,f=3.2),pv,rot=(R(-6),0,0),bis=0); luz('AREA',(0,.10,.40),9,c,.5,(-.5,1.0,.35),pv)
    caja((0,-.021,.38),(.07,.004,.07),mat('logo_'+q+str(enc),c,.5,e=c,f=2.5 if enc else .03),pv,rot=(R(-6),0,0),bis=.002)
    # teclado, papeles, taza
    caja((-.02,-.34,.785),(.46,.15,.022),osc,v); 
    for a in range(11):
        for b in range(4): caja((-.215+a*.039,-.392+b*.034,.80),(.031,.027,.012),mat('tecla',(.07,.075,.085),.5),v,bis=.004)
    for k in range(4): caja((-.60,-.44,.775+k*.006),(.24,.32,.005),mat('papel',(.62,.58,.50),.9),v,rot=(0,0,R(8+5*k)),bis=0)
    cil((.24,-.62,.82),.042,.10,mat('taza_'+q,tuple(.15+.5*x for x in c),.3),v)
    # flexo
    lx=-.78 if not jefe else -.95
    cil((lx,-.34,.78),.085,.025,osc,v); tubo([(lx,-.34,.79),(lx-.06,-.26,1.10),(lx+.12,-.42,1.33)],[.012,.012,.012],osc,v)
    cil((lx+.17,-.44,1.30),.10,.13,mat('pant',(.10,.13,.10),.35,.6),v,rot=(0,R(28),0),r2=.035)
    if enc and not rojo:
        bola((lx+.195,-.44,1.255),.040,mat('bomb',(1,.7,.4),1,e=(1,.55,.22),f=30),v,s=16)
        luz('SPOT',(lx+.19,-.44,1.25),58,(1,.62,.30),.05,(lx+.52,-.36,.3),v,R(125))
        luz('POINT',(lx+.25,-.44,1.18),5,(1,.60,.30),.12,par=v)
    if rojo: bola((an/2-.12,-.62,.80),.045,mat('rojo',(1,.02,.01),.3,e=(1,.015,.01),f=14),v,s=20); luz('POINT',(an/2-.12,-.62,.95),7,(1,.04,.02),.1,par=v)
    # silla
    sil=mat('silla',(.030,.022,.022),.55); caja((0,.42,.50),(.56,.52,.10),sil,v,bis=.045); cil((0,.42,.25),.03,.42,osc,v)
    for k in range(5): a=k*1.2566; caja((math.cos(a)*.15,.42+math.sin(a)*.15,.05),(.32,.045,.04),osc,v,rot=(0,0,a))
    al=1.25 if jefe else .74
    caja((0,.72,.55+al/2),(.66 if jefe else .54,.10,al),mat('resp',(.16,.022,.014),.45) if jefe else sil,v,rot=(R(-5),0,0),bis=.05)
    if jefe:
        for s in (-1,1): bola((s*.30,.69,1.84),.055,mat('laton',(0,0,0)),v,s=20)
    return v

# ---------- personajes ----------
PIEL={'orion':(.075,.036,.026),'gemini':(.055,.13,.36),'claude':(.46,.125,.045),'chatgpt':(.060,.25,.12)}
ROPA={'orion':(.055,.030,.022),'gemini':(.028,.040,.095),'claude':(.16,.055,.030),'chatgpt':(.030,.060,.045)}
def funde(l,m,par,vox=.018,suave=8):
    """Une las piezas en una sola piel."""
    bpy.ops.object.select_all(action='DESELECT')
    l2=[]
    for o in l:
        if o.type=='CURVE':
            C.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.convert(target='MESH'); o=C.object; o.select_set(False)
        l2.append(o)
    for o in l2: o.select_set(True)
    C.view_layer.objects.active=l2[0]; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); bpy.ops.object.join(); o=C.object
    r=o.modifiers.new('r','REMESH'); r.mode='VOXEL'; r.voxel_size=vox; r.use_smooth_shade=True
    s=o.modifiers.new('s','SMOOTH'); s.factor=.6; s.iterations=suave
    pon(o,m); o.parent=par; return o
def brazo(h,c,ma,r):  return tubo([h,c,ma],[r*1.15,r*.92,r*.78],mat('x',(1,1,1)))
def bicho(q,pose):
    """pose: {'i','d': manos (x,y,z); 'cab': (inclina, gira, ladea); 'ojo': 0-1 abiertos; 'boca'}"""
    p,rz=SITIO[q]; v=vacio((p[0],p[1],p[2]),rz); j=q=='orion'; e=1.28 if j else 1.0
    b=vacio((0,.34,.52),0); b.parent=v; b.scale=(e,)*3
    piel=mat('piel_'+q,PIEL[q],.48,ss=.25,esc=26); hueso=mat('cuerno_'+q,{'orion':(.10,.075,.055),'gemini':(.30,.36,.48),'claude':(.30,.20,.12),'chatgpt':(.16,.17,.11)}[q],.38,esc=18)
    ropa=mat('ropa_'+q,ROPA[q],.85,esc=32); cu=COL[q]
    X=mat('x',(1,1,1))
    # tronco vestido
    t=[bola((0,0,.22),(.27,.20,.30),X),bola((0,.01,.44),(.25,.17,.16),X),bola((-.20,0,.47),.105,X),bola((.20,0,.47),.105,X)]
    hi,hd=Vector((-.245,-.01,.47)),Vector((.245,-.01,.47)); mi=Vector(pose['i']); md=Vector(pose['d'])
    def codo(h,m,s):
        c=(h+m)/2+Vector((s*.11,.05,-.09 if m.z<h.z+.1 else .0)); return c
    ci,cd=codo(hi,mi,-1),codo(hd,md,1)
    funde(t+[tubo([hi,ci],[.088,.072],X),tubo([hd,cd],[.088,.072],X)],ropa,b)
    # brazos y manos
    man=[]
    for c,m,s in ((ci,mi,-1),(cd,md,1)):
        man+= [tubo([c+(c-m)*.08,(c+m)/2+Vector((0,0,.006)),m],[.056,.050,.040],X),bola(m,(.058,.066,.040) if m.z<.5 else (.060,.032,.066),X,s=16)]
        arr=m.z>.55
        for k in range(4):
            a=(k-1.5)*.34
            d=Vector((math.sin(a)*.085,0,math.cos(a)*.10)) if arr else Vector((math.sin(a)*.07,-.085*math.cos(a),-.022+pose.get('ded',[0,0,0,0])[k]*(1 if s>0 else .6)))
            man.append(tubo([m,m+d*.6+Vector((0,0,0 if arr else .018)),m+d*1.12],[.020,.018,.012],X,res=6))
        d=Vector((-s*.085,0,.035)) if arr else Vector((-s*.06,-.03,-.01)); man.append(tubo([m,m+d],[.022,.015],X,res=6))
    funde(man,piel,b,vox=.0095,suave=5)
    # cabeza
    inc,gir,lad=pose.get('cab',(0,0,0)); h=vacio((0,-.02,.66)); h.parent=b; h.rotation_euler=(R(inc),R(lad),R(gir)); 
    cab=[bola((0,0,.15),(.205,.185,.20),X),bola((0,-.06,.07),(.155,.14,.105),X),bola((-.075,-.145,.215),(.075,.045,.032),X,rot=(0,R(14),0)),bola((.075,-.145,.215),(.075,.045,.032),X,rot=(0,R(-14),0)),bola((0,-.195,.115),(.036,.042,.032),X),tubo([(0,0,.05),(0,.02,-.12)],[.10,.11],X)]
    for s in (-1,1):                                      # orejas
        l={'orion':.13,'gemini':.19,'claude':.15,'chatgpt':.27}[q]; z={'chatgpt':.05,'gemini':.10}.get(q,.0)
        cab.append(tubo([(s*.17,.0,.13),(s*(.17+l*.6),.02,.13+z*.6),(s*(.17+l),.035,.13+z)],[.045,.040,.006],X))
    if q=='chatgpt': cab.append(bola((0,.0,.27),(.15,.15,.12),X))
    funde(cab,piel,h,vox=.0115,suave=6)
    # ojos
    ab=pose.get('ojo',1)
    for s in (-1,1):
        g=.050 if q!='chatgpt' else .060
        bola((s*.078,-.150,.158),(g,g*.72,g*max(.10,ab)),mat('ojo_'+q,(.02,.02,.02),.06,e=tuple(min(1,x*.9+.10) for x in cu),f=3.6 if ab>.3 else .4),h,s=24)
        if ab>.3:
            mx,mz=pose.get('mira',(0,-.004)); bola((s*.078+mx,-.190,.158+mz),(.014,.008,.030*ab),mat('pupila',(0,0,0),.05),h,s=16); bola((s*.078+.016+mx,-.192,.176+mz),.0075,mat('brillo',(1,1,1),.1,e=(1,1,1),f=5),h,s=8)
    bo=pose.get('boca',0); 
    if bo: bola((0,-.190,.045),(.040,.020,.012+.022*bo),mat('boca',(.03,.006,.006),.5),h,s=20)
    else: tubo([(-.055,-.176,.052),(0,-.196,.040),(.055,-.176,.052)],[.004,.006,.004],mat('boca',(.03,.006,.006),.5),h)
    for s in (-1,1):                                      # colmillos
        if q in('orion','claude'): tubo([(s*.046,-.188,.046),(s*.048,-.198,.072)],[.011,.001],mat('diente',(.75,.68,.55),.3),h)
    # cuernos
    for s in (-1,1):
        if q=='orion': pts=[(.11,-.02,.29),(.25,.02,.42),(.40,.03,.38),(.43,-.03,.23),(.35,-.09,.17)]; rr=[.062,.056,.043,.026,.004]
        elif q=='claude': pts=[(.12,.0,.28),(.25,.07,.33),(.33,.07,.20),(.27,-.03,.10),(.20,-.11,.15)]; rr=[.056,.052,.042,.027,.004]
        elif q=='gemini': pts=[(.08,-.03,.31),(.11,.02,.47),(.07,.06,.62),(.13,.05,.75)]; rr=[.040,.032,.021,.003]
        else: pts=[(.07,-.06,.36),(.10,-.07,.44),(.14,-.05,.49)]; rr=[.034,.024,.003]
        tubo([(s*a,y,z) for a,y,z in pts],rr,hueso,h,res=20)
    # lo suyo de cada uno
    if j:
        pelo=mat('pelo',(.055,.026,.016),.7)
        random.seed(9)
        for k in range(46):
            a=(k/45-.5)*2.3; r=.15; lx=math.sin(a); l=.20+.20*math.cos(a*1.1)+random.random()*.05
            tubo([(lx*r,-.05-.13*math.cos(a),.055),(lx*(r+.015),-.10-.14*math.cos(a),.055-l*.5),(lx*(r-.045)+random.uniform(-.02,.02),-.09-.11*math.cos(a),.055-l)],[.020,.022,.002],pelo,h,res=6)
        capa=mat('capa',(.050,.022,.016),.95,esc=40)
        funde([bola((0,.06,.50),(.33,.20,.13),X),bola((-.27,.02,.46),(.15,.15,.14),X),bola((.27,.02,.46),(.15,.15,.14),X)],capa,b)
        for s in (-1,1): bola((s*.185,-.135,.475),(.045,.022,.045),mat('laton',(0,0,0)),b,s=24)
    if q=='gemini':                                       # cuello alto
        bpy.ops.mesh.primitive_torus_add(major_radius=.135,minor_radius=.042,location=(0,-.005,.565)); pon(C.object,ropa,b)
        bola((0,-.165,.265),(.022,.016,.040),mat('gema_'+q,cu,.1,e=cu,f=5),h,s=16)
    if q=='claude':                                       # pañuelo
        bpy.ops.mesh.primitive_torus_add(major_radius=.15,minor_radius=.055,location=(0,-.01,.555)); pon(C.object,mat('panuelo',(.50,.14,.030),.85,esc=34),b)
    if q=='chatgpt':                                      # chaleco y corbata
        caja((0,-.172,.42),(.055,.02,.20),mat('corbata',(.02,.20,.11),.6),b,rot=(R(-14),0,0),bis=.012)
        for s in (-1,1): caja((s*.045,-.150,.535),(.075,.02,.045),mat('papel',(0,0,0)),b,rot=(R(-20),R(s*26),0),bis=.006)
    return v
# manos en coordenadas del cuerpo (base: asiento). La mesa queda a z≈.29 para los normales
def poses(q):
    j=q=='orion'; z=.235 if j else .315; y=-.52 if j else -.60
    te=lambda a,b,d,cab,**k:dict(i=(-.10,y+.02,z+a),d=(.10,y+.02,z+b),ded=d,cab=cab,**k)
    return {
     'libre0':dict(i=(-.09,y+.12,z),d=(.09,y+.12,z),cab=(0,0,0)),
     'libre1':dict(i=(-.09,y+.12,z),d=(.09,y+.12,z),cab=(0,0,0),ojo=.06),
     'libre2':dict(i=(-.09,y+.12,z),d=(.09,y+.12,z),cab=(3,14,4),mira=(.010,0)),
     'trab0':te(.0,.045,[0,0,.01,0],(13,-9,0),mira=(.008,-.014)),
     'trab1':te(.045,.0,[.01,0,0,.01],(15,-9,1),mira=(.008,-.014)),
     'trab2':te(.01,.03,[0,.014,0,0],(12,-15,-2),mira=(.014,-.008)),
     'pide0':dict(i=(-.09,y+.12,z),d=(.40,-.12,.96),cab=(-5,0,-7),boca=.5),
     'pide1':dict(i=(-.09,y+.12,z),d=(.48,-.12,.93),cab=(-5,0,-9),boca=1),
    }
def camara(w=1800,h=1180):
    c=D.cameras.new('c'); o=D.objects.new('c',c); C.collection.objects.link(o); c.lens=62; o.location=(0,-13.4,8.3); o.rotation_euler=(Vector((0,-.20,1.02))-o.location).to_track_quat('-Z','Y').to_euler()
    s=C.scene; s.camera=o; r=s.render; r.resolution_x=w; r.resolution_y=h; r.resolution_percentage=100
    return o
def ajusta(muestras=48):
    s=C.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=muestras; s.cycles.use_denoising=True; s.cycles.denoiser='OPENIMAGEDENOISE'; s.cycles.max_bounces=5; s.cycles.use_adaptive_sampling=True; s.cycles.sample_clamp_indirect=4
    s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Medium High Contrast'; s.view_settings.exposure=.55
    w=D.worlds.new('w'); s.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.02,.035,.07,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
    luz('AREA',(-5,-6,7.5),150,(.35,.50,1),5,(0,0,0)); luz('AREA',(5.5,-5,7),90,(1,.62,.35),5,(0,0,0))
def foto(f,caja=None):
    s=C.scene; r=s.render; r.filepath=f; r.image_settings.file_format='PNG'
    if caja: r.use_border=True; r.use_crop_to_border=True; r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=caja
    else: r.use_border=False
    bpy.ops.render.render(write_still=True)
