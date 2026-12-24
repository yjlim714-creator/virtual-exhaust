import sys,re,io,base64,numpy as np,OpenEXR
from PIL import Image
ch=OpenEXR.File(sys.argv[1]).channels();k='RGB' if 'RGB' in ch else 'RGBA';a=ch[k].pixels[...,:3].astype('f4');h,w,_=a.shape
wt=np.cos((.5-(np.arange(h)+.5)/h)*np.pi)[:,None]
m=np.array([(a[...,i]*wt).sum()/(wt.sum()*w) for i in range(3)]);wb=(m.mean()/m)**.45;a=a*wb;a*=.49/((a.mean(-1)*wt).sum()/(wt.sum()*w));print('wb',wb,'max',a.max())
v=np.log2(1+30*np.clip(a,0,24))/np.log2(1+30*24);print('ENC',np.log2(1+720))
im=Image.fromarray(np.uint8(np.clip(v*255+np.random.default_rng(1).random(v.shape),0,255)));im=im.resize((2048,1024),3) if w!=2048 else im
b=io.BytesIO();im.save(b,'WEBP',quality=88,method=6);print(len(b.getvalue()))
src=open(sys.argv[2]).read();st=re.search(r"stone:'([^']+)'",src).group(1)
open(sys.argv[2],'w').write("// env: 직접 만든 3D 주방을 Blender Cycles로 렌더링한 HDR 파노라마(로그 인코딩). stone: 생성한 석재 무늬.\nwindow.COFFEE_ASSETS={env:'data:image/webp;base64,"+base64.b64encode(b.getvalue()).decode()+"',\nstone:'"+st+"'};\n")
