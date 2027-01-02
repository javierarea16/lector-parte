"""Hornea: color, luz de noche, luz de día y una lámpara por canal. Uso: hornea.py <pase> [muestras] [lado]"""
import sys; sys.path[:0]=['/tmp/of']; import bpy, numpy as np, math
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath='/tmp/of/mundo.blend'); C=bpy.context; D=bpy.data
p,ms,lado=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); s=C.scene; s.render.engine='CYCLES'; s.cycles.samples=ms; s.cycles.use_denoising=False; s.cycles.max_bounces=6; s.cycles.diffuse_bounces=5; s.cycles.use_adaptive_sampling=False; s.cycles.sample_clamp_indirect=8
R=math.radians
lam=[o for o in D.objects if o.type=='LIGHT']
# cada lámpara se reconoce por la mesa que tiene más cerca
SIT={'orion':(0,2.75),'gemini':(-3.05,-.35),'claude':(0,-1.55),'chatgpt':(3.05,-.35)}
def de(o): return min(SIT,key=lambda q:(o.location.x-SIT[q][0])**2+(o.location.y-SIT[q][1])**2)
for o in lam: o['q']=de(o)
def solo(f):
    for o in lam: o.hide_render=not f(o)
def nueva(t,l,f,c,tam=.2,mira=None,sy=None):
    d=D.lights.new('n',t); d.energy=f; d.color=c; o=D.objects.new('n',d); C.collection.objects.link(o); o.location=l
    if t=='AREA': d.size=tam; 
    elif t=='SUN': d.angle=tam
    else: d.shadow_soft_size=tam
    if t=='AREA' and sy: d.shape='RECTANGLE'; d.size_y=sy
    if mira: o.rotation_euler=(Vector(mira)-Vector(l)).to_track_quat('-Z','Y').to_euler()
    return o
w=D.worlds.new('w'); s.world=w; w.use_nodes=True; fo=w.node_tree.nodes['Background']
def mundo(c,f): fo.inputs[0].default_value=(*c,1); fo.inputs[1].default_value=f
mundo((0,0,0),0)
if p=='noche':
    solo(lambda o:o['q']=='orion'); mundo((.12,.22,.50),.30)
    for o in lam: o.data.color=(1,.60,.28)
    nueva('AREA',(0,4.1,2.35),48,(1,.26,.06),3.2,(0,0,1.2),.7)
    nueva('SPOT',(5.25,2.75,2.36),170,(1,.62,.30),.12,(5.25,2.75,0)).data.spot_size=R(140)
    nueva('SPOT',(-5.0,2.3,2.36),150,(1,.60,.28),.12,(-5.0,2.3,0)).data.spot_size=R(150)
    nueva('POINT',(-4.75,2.5,1.15),5,(1,.6,.28),.08)
    for x in(-3.15,3.15): nueva('AREA',(x,4.5,2.25),22,(.40,.58,1),1.5,(x*.8,0,.4),1.8)
    nueva('AREA',(-5,-5.5,6.5),150,(.38,.55,1),4,(0,0,0)); nueva('AREA',(5,-6,6),70,(1,.66,.42),4,(1,0,0))
    nueva('SPOT',(-5.2,-2.6,3.1),60,(1,.68,.38),.15,(-5.75,-1.75,1.1)).data.spot_size=R(70); nueva('SPOT',(5.2,-2.6,3.1),60,(1,.68,.38),.15,(5.7,-1.75,.9)).data.spot_size=R(70)
elif p=='dia':
    solo(lambda o:False); mundo((.72,.84,1),1.0); nueva('SUN',(-6,-5,9),3.1,(1,.90,.74),.05,(1.2,1.5,0))
    for x in(-3.15,3.15): nueva('AREA',(x,4.5,2.25),60,(.9,.95,1),1.5,(x*.8,0,.4),1.8)
elif p in SIT: solo(lambda o:o['q']==p)
elif p=='color': solo(lambda o:False)
ims={}
for o in [D.objects['sala_a'],D.objects['sala_b']]:
    im=D.images.new('b_'+o.name,lado,lado,float_buffer=True,alpha=True); ims[o.name]=im
    for i in range(len(o.data.materials)): o.data.materials[i]=o.data.materials[i].copy()      # cada malla con los suyos: el horno mira la imagen del material
    for m in o.data.materials:
        n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=im; m.node_tree.nodes.active=n
for o in D.objects:                                     # las piezas que brillan no tapan la luz
    if o.type=='MESH' and not o.name.startswith('sala'): o.hide_render=True
for o in [D.objects['sala_'+x] for x in (sys.argv[4] if len(sys.argv)>4 else 'ab')]:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); C.view_layer.objects.active=o
    bpy.ops.object.bake(type='DIFFUSE',pass_filter={'COLOR'} if p=='color' else {'DIRECT','INDIRECT'},margin=6,use_clear=True)
    im=ims[o.name]; a=np.empty(lado*lado*4,np.float32); im.pixels.foreach_get(a); np.save('/tmp/of/h_%s_%s.npy'%(p,o.name[-1]),a.reshape(lado,lado,4)[::-1].astype(np.float16)); print(p,o.name,'media',a.reshape(-1,4)[:,:3].mean(),'max',a.max())
