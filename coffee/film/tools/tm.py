import sys,OpenEXR,numpy as np
from PIL import Image
def load(p):
    c=OpenEXR.File(p).channels();return c[list(c)[0]].pixels[...,:3].astype(np.float32)
def tm(a,e):
    x=np.maximum(a*e,0);return np.clip((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0,1)**(1/2.2)
if __name__=='__main__':Image.fromarray((np.concatenate([tm(load(p),float(sys.argv[2])) for p in sys.argv[3:]],1)*255).astype('uint8')).save(sys.argv[1])
