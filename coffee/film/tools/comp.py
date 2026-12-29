"""깨끗한 화면 위에 커피를 얹는다. 화소마다 빛이 유리·물에서 꺾이는 길을 한 번 구해 두고, 그 길을 따라 농도를 더한다.
comp.py 농도폴더 물화면.exr 줄기화면.exr 출력폴더 시작 끝 간격 노출"""
import sys,os,numpy as np
from numba import njit,prange
from PIL import Image
from tm import load,tm
D,P0,P1,OUT=sys.argv[1:5];A,B,ST=map(int,sys.argv[5:8]);EX=float(sys.argv[8]);os.makedirs(OUT,exist_ok=True)
WB=np.array([.955,1.,1.085],np.float32);pl=load(P0)*WB;pp=load(P1)*WB;H,W=pl.shape[:2]
E=np.array([0,-42,9.2]);F=np.array([0,0,6.0])-E;F/=np.linalg.norm(F);Rt=np.cross(F,[0,0,1]);Rt/=np.linalg.norm(Rt);Up=np.cross(Rt,F);k=36/98/2
RO,RI,ZW=3.94,3.6,6.9
@njit
def refr(d,n,e):
    c=-(d[0]*n[0]+d[1]*n[1]+d[2]*n[2]);s=1-e*e*(1-c*c)
    if s<0:return d+2*c*n,False
    return e*d+(e*c-np.sqrt(s))*n,True
@njit
def cyl(o,d,r,far):
    a=d[0]**2+d[1]**2;b=o[0]*d[0]+o[1]*d[1];c=o[0]**2+o[1]**2-r*r;q=b*b-a*c
    if q<0:return -1.
    return (-b+np.sqrt(q))/a if far else (-b-np.sqrt(q))/a
@njit(parallel=True)
def paths(W,H,E,F,Rt,Up,k):
    S=np.zeros((H,W,2,6),np.float32)
    for j in prange(H):
        for i in range(W):
            d=F+Rt*((i+.5)/W*2-1)*k+Up*(1-(j+.5)/H*2)*k*H/W;d=d/np.sqrt((d**2).sum());o=E.copy();t=cyl(o,d,RO,False)
            if t<0:continue
            o=o+t*d
            if o[2]>8.72 or o[2]<-.75:continue
            d,_=refr(d,np.array([o[0]/RO,o[1]/RO,0.]),1/1.5);t=cyl(o,d,RI,False)
            tz=-o[2]/d[2] if d[2]!=0 else -1.
            if t<0:
                continue
            q=o+t*d;wet=False
            if q[2]<0: # 두꺼운 바닥 안을 지난다: 위로 가는 빛만 물로 들어간다
                if d[2]>0 and tz>0:
                    o=o+tz*d
                    if o[0]**2+o[1]**2<RI*RI:d,wet=refr(d,np.array([0.,0.,-1.]),1.5/1.333)
            elif q[2]<ZW:o=q;d,wet=refr(d,np.array([o[0]/RI,o[1]/RI,0.]),1.5/1.333)
            else:
                o=q;d,ok=refr(d,np.array([o[0]/RI,o[1]/RI,0.]),1.5)
                if ok and d[2]<0:
                    t=(ZW-o[2])/d[2];q=o+t*d
                    if q[0]**2+q[1]**2<RI*RI:o=q;d,wet=refr(d,np.array([0.,0.,1.]),1/1.333)
            if not wet:continue
            for s in range(2):
                t=cyl(o,d,RI,True);hit=0
                if d[2]>0 and (ZW-o[2])/d[2]<t:t=(ZW-o[2])/d[2];hit=1
                if d[2]<0 and -o[2]/d[2]<t:t=-o[2]/d[2];hit=2
                q=o+t*d;S[j,i,s,:3]=o.astype(np.float32);S[j,i,s,3:]=q.astype(np.float32)
                if hit!=1:break
                d2,out=refr(d,np.array([0.,0.,-1.]),1.333)
                if out:break
                o=q-np.array([0,0,1e-4]);d=d2 # 수면 밑면에서 전반사
    return S
@njit(inline='always')
def tri(a,x,y,z):
    nx,ny,nz=a.shape;x=min(max(x,0.),nx-1.001);y=min(max(y,0.),ny-1.001);z=min(max(z,0.),nz-1.001);i=int(x);j=int(y);k=int(z);x-=i;y-=j;z-=k
    return ((a[i,j,k]*(1-z)+a[i,j,k+1]*z)*(1-y)+(a[i,j+1,k]*(1-z)+a[i,j+1,k+1]*z)*y)*(1-x)+((a[i+1,j,k]*(1-z)+a[i+1,j,k+1]*z)*(1-y)+(a[i+1,j+1,k]*(1-z)+a[i+1,j+1,k+1]*z)*y)*x
@njit(parallel=True)
def integ(S,a,h,ds):
    H,W=S.shape[:2];o=np.zeros((H,W),np.float32);c=a.shape[0]/2
    for j in prange(H):
        for i in range(W):
            q=0.
            for s in range(S.shape[2]):
                p=S[j,i,s];dx=p[3]-p[0];dy=p[4]-p[1];dz=p[5]-p[2];L=np.sqrt(dx*dx+dy*dy+dz*dz)
                if L<1e-3:continue
                n=int(L/ds)+1;r=0.
                for m in range(n):
                    f=(m+.5)/n;r+=tri(a,(p[0]+dx*f)/h+c-.5,(p[1]+dy*f)/h+c-.5,(p[2]+dz*f)/h-.5)
                q+=r*L/n
            o[j,i]=q/255.
    return o
S=paths(W,H,E,F,Rt,Up,k);np.save('S.npy',S[::8,::8])
# 상판에 드리우는 커피빛 그늘: 조명을 향해 되짚어 본다
LP=np.array([-38,24,34.]);st=6;hh,ww=H//st,W//st;G=np.zeros((hh,ww,1,6),np.float32);yy,xx=np.mgrid[0:hh,0:ww];dr=F+Rt*(((xx+.5)/ww*2-1)*k)[...,None]+Up*((1-(yy+.5)/hh*2)*k*H/W)[...,None]
t=(-.752-E[2])/np.where(dr[...,2]<-1e-4,dr[...,2],np.nan);T=E+dr*t[...,None];ld=LP-T;ld/=np.linalg.norm(ld,axis=-1,keepdims=True);ld[...,2]*=1.25
a=(ld[...,:2]**2).sum(-1);b=(T[...,:2]*ld[...,:2]).sum(-1);c=(T[...,:2]**2).sum(-1)-RI**2;q=b*b-a*c;ok=(q>0)&np.isfinite(t)&(T[...,1]<14)&(-b+np.sqrt(np.maximum(q,0))>0)
s0=np.maximum((-b-np.sqrt(np.maximum(q,0)))/a,.752/ld[...,2]);s1=np.minimum((-b+np.sqrt(np.maximum(q,0)))/a,(ZW+.752)/ld[...,2]);ok&=s1>s0
G[...,0,:3]=np.where(ok[...,None],T+ld*s0[...,None],0);G[...,0,3:]=np.where(ok[...,None],T+ld*s1[...,None],0)
table=np.asarray(Image.fromarray((np.isfinite(t)&(T[...,1]<14)).astype(np.float32)).resize((W,H),2));cup=(S[...,0,3:]!=S[...,0,:3]).any(-1)
from scipy.ndimage import gaussian_filter
K=np.array([3.0,7.4,15.5],np.float32)*2.3;SC=np.array([.020,.0085,.0035],np.float32)
def row(z):
    q=np.array([.15,-.1,z])-E;return (1-(q@Up)/(q@F)/(k*H/W))*H/2
rr=np.arange(H)[:,None,None]
def stream(t):
    # 줄기: 앞머리가 내려와 닿고(-.10~0초), 다 부으면 끊긴 끝이 떨어진다(.86초~)
    top=row(11.6);lo=row(6.7)
    if t<0:e=top+(lo-top)*np.clip((t+.10)/.10,0,1)**1.5;m=np.clip((e-rr)/6,0,1)
    elif t<.84:m=np.ones_like(rr,float)
    else:e=top+(lo-top)*np.clip((t-.84)/.11,0,1)**1.5;m=np.clip((rr-e)/6,0,1)
    return pl+(pp-pl)*(m if t<.95 else 0)
PRE=16
for f in range(A,B,ST):
    if os.path.exists(f'{OUT}/{f:04d}.png'):continue
    g0=max(f-PRE,0);p=f'{D}/{g0:04d}.npz'
    if not os.path.exists(p):break
    z=np.load(p);d=z['d'];h=float(z['h']);tt=(f-PRE)*.0125 if f<PRE else float(z['t'])
    Q=integ(S,d,h,.03);Tr=np.exp(-Q[...,None]*K);base=stream(tt).astype(np.float32)
    im=base*Tr+SC*(1-np.exp(-Q[...,None]*6))
    g=gaussian_filter(integ(G,d,h,.1),2.5);g=np.asarray(Image.fromarray(g).resize((W,H),3))[...,None];im*=1-(table*~cup)[...,None]*.55*(1-np.exp(-g*K*.7))
    Image.fromarray((tm(im,EX)*255+.5).astype('uint8')).save(f'{OUT}/{f:04d}.png')
