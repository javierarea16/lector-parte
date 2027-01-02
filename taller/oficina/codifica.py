"""Quita el ruido de la luz horneada y la guarda en webp: raíz de (luz/8). Las tres lámparas van en los tres canales de una sola imagen."""
import sys; sys.path.insert(0,'/tmp/of/lib'); import numpy as np, os; from PIL import Image; from pyoidn import denoise
os.makedirs('/tmp/of/sal',exist_ok=True)
L=lambda p,x: np.load('/tmp/of/h_%s_%s.npy'%(p,x))[...,:3].astype(np.float32)
def limpio(a): return np.maximum(denoise(np.ascontiguousarray(a),hdr=True,filter_type='RTLightmap') if 1 else a,0)
def g(a,n,q=86): Image.fromarray((np.clip(np.sqrt(a/8),0,1)*255+.5).astype(np.uint8)).save('/tmp/of/sal/%s.webp'%n,quality=q,method=6)
for x in 'ab':
    for p in sys.argv[1:]:
        if p=='color': Image.fromarray((np.clip(np.where(L(p,x)<=.0031308,L(p,x)*12.92,1.055*np.maximum(L(p,x),1e-9)**(1/2.4)-.055),0,1)*255+.5).astype(np.uint8)).save('/tmp/of/sal/color_%s.webp'%x,quality=84,method=6)
        elif p=='lamparas': g(np.stack([limpio(L(q,x)).mean(2) for q in('gemini','claude','chatgpt')],2),'lamparas_'+x,82)
        else: g(limpio(L(p,x)),p+'_'+x)
