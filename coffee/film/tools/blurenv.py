import OpenEXR,numpy as np
from scipy.ndimage import gaussian_filter
c=OpenEXR.File('../work/k3.exr').channels();a=c[list(c)[0]].pixels[...,:3].astype(np.float32)
b=np.stack([gaussian_filter(np.minimum(a[...,i],60),(a.shape[1]/2048*4.5,)*2,mode=('nearest','wrap')) for i in range(3)],-1)
OpenEXR.File({'type':OpenEXR.scanlineimage},{'RGB':b}).write('kb.exr')
