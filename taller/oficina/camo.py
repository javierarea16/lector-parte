import sys; sys.path.insert(0,'/tmp/of/lib'); import numpy as np; from PIL import Image
r=np.random.default_rng(5); N=128
def ruido(e):
    f=np.fft.fftfreq(N)*N; k=np.sqrt(f[:,None]**2+(f[None,:]*.8)**2); a=np.fft.ifft2(np.fft.fft2(r.normal(size=(N,N)))*np.exp(-(k/e)**2)).real; return (a-a.mean())/a.std()
c=np.zeros((N,N,3)); c[:]=(104,112,70)
for e,u,col in((7,.35,(70,82,48)),(8,.75,(92,70,46)),(7,1.05,(142,134,92)),(9,1.15,(38,38,30))): c[(ruido(e)+.35*ruido(40))>u]=col
Image.fromarray(c.astype(np.uint8)).save('/tmp/of/camo.png'); Image.fromarray(c.astype(np.uint8)).resize((512,512),0).save('/tmp/of/camo_g.png')
