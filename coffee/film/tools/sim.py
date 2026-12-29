"""커피가 물에 퍼지는 과정을 미리 계산한다. 단위 cm, s.  sim.py N 끝시각 저장간격 출력폴더 [씨앗]"""
import sys,time,numpy as np
from numba import njit,prange
from scipy.fft import dctn,idctn
N=int(sys.argv[1]);T=float(sys.argv[2]);DS=float(sys.argv[3]);OUT=sys.argv[4];rng=np.random.default_rng(int(sys.argv[5]) if len(sys.argv)>5 else 3)
R=3.6;H=6.9;h=2*R/(N-4);NZ=int(np.ceil(H/h));M=2;f4=np.float32
NU=.0100;G=980.;TDS=.030;RJ=.13;POUR=.9
print('grid',N,N,NZ,'h',h,'dye',N*M,NZ*M,flush=True)
c=(np.arange(N)+.5-N/2)*h;X,Y=np.meshgrid(c,c,indexing='ij');RR=np.hypot(X,Y);solid=(RR>R)
# 엇갈린 격자: u[i]는 i칸의 왼쪽 면
u=np.zeros((N+1,N,NZ),f4);v=np.zeros((N,N+1,NZ),f4);w=np.zeros((N,N,NZ+1),f4);d=np.zeros((N*M,N*M,NZ*M),f4)
sig=.35/h/6;noise=lambda s:(rng.standard_normal(s)*.25).astype(f4);u+=noise(u.shape);v+=noise(v.shape)
from scipy.ndimage import gaussian_filter,zoom
u=gaussian_filter(u,6)*22;v=gaussian_filter(v,6)*22
@njit(inline='always')
def tri(a,x,y,z):
    nx,ny,nz=a.shape;x=min(max(x,0.),nx-1.001);y=min(max(y,0.),ny-1.001);z=min(max(z,0.),nz-1.001);i=int(x);j=int(y);k=int(z);x-=i;y-=j;z-=k
    return ((a[i,j,k]*(1-z)+a[i,j,k+1]*z)*(1-y)+(a[i,j+1,k]*(1-z)+a[i,j+1,k+1]*z)*y)*(1-x)+((a[i+1,j,k]*(1-z)+a[i+1,j,k+1]*z)*(1-y)+(a[i+1,j+1,k]*(1-z)+a[i+1,j+1,k+1]*z)*y)*x
@njit(inline='always')
def cub(a,b,c_,d_,t):
    # 단조 3차: 새 극값을 만들지 않아 얇은 막이 뭉개지지도, 튀지도 않는다
    D=c_-b;m0=.5*(c_-a);m1=.5*(d_-b)
    if D==0 or m0*D<0:m0=0.
    if D==0 or m1*D<0:m1=0.
    return b+t*(m0+t*((3*D-2*m0-m1)+t*(m0+m1-2*D)))
@njit(inline='always')
def tric(a,x,y,z):
    nx,ny,nz=a.shape;x=min(max(x,1.),nx-2.001);y=min(max(y,1.),ny-2.001);z=min(max(z,0.),nz-1.);i=int(x);j=int(y);k=int(z);x-=i;y-=j;z-=k
    k0=max(k-1,0);k2=min(k+1,nz-1);k3=min(k+2,nz-1)
    q=0.
    for p in range(8):q=max(q,a[i+(p&1),j+((p>>1)&1),k if p<4 else k2])
    if q<1e-5:return 0.
    def L(ii,jj):return cub(a[ii,jj,k0],a[ii,jj,k],a[ii,jj,k2],a[ii,jj,k3],z)
    def P(ii):return cub(L(ii,j-1),L(ii,j),L(ii,j+1),L(ii,j+2),y)
    return cub(P(i-1),P(i),P(i+1),P(i+2),x)
@njit(inline='always')
def vel(u,v,w,x,y,z):return tri(u,x,y-.5,z-.5),tri(v,x-.5,y,z-.5),tri(w,x-.5,y-.5,z)
@njit(parallel=True,fastmath=True)
def adv(a,u,v,w,s,ox,oy,oz,m):
    # m배 촘촘한 장을 속도 격자 좌표로 옮겨 거슬러 올라간다(3차 룽게-쿠타)
    b=np.empty_like(a);nx,ny,nz=a.shape
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                x=(i+ox)/m;y=(j+oy)/m;z=(k+oz)/m
                p,q,r=vel(u,v,w,x,y,z);p2,q2,r2=vel(u,v,w,x-.5*s*p,y-.5*s*q,z-.5*s*r);p3,q3,r3=vel(u,v,w,x-.75*s*p2,y-.75*s*q2,z-.75*s*r2)
                b[i,j,k]=tric(a,(x-s*(2*p+3*p2+4*p3)/9)*m-ox,(y-s*(2*q+3*q2+4*q3)/9)*m-oy,(z-s*(2*r+3*r2+4*r3)/9)*m-oz) if m>1 else tricv(a,(x-s*(2*p+3*p2+4*p3)/9)-ox,(y-s*(2*q+3*q2+4*q3)/9)-oy,(z-s*(2*r+3*r2+4*r3)/9)-oz)
    return b
@njit(inline='always')
def cr(a,b,c_,d_,t):return b+.5*t*(c_-a+t*(2*a-5*b+4*c_-d_+t*(3*(b-c_)+d_-a)))
@njit(inline='always')
def tricv(a,x,y,z):
    nx,ny,nz=a.shape;x=min(max(x,1.),nx-2.001);y=min(max(y,1.),ny-2.001);z=min(max(z,0.),nz-1.);i=int(x);j=int(y);k=int(z);x-=i;y-=j;z-=k
    k0=max(k-1,0);k2=min(k+1,nz-1);k3=min(k+2,nz-1)
    def L(ii,jj):return cr(a[ii,jj,k0],a[ii,jj,k],a[ii,jj,k2],a[ii,jj,k3],z)
    def P(ii):return cr(L(ii,j-1),L(ii,j),L(ii,j+1),L(ii,j+2),y)
    return cr(P(i-1),P(i),P(i+1),P(i+2),x)
@njit(parallel=True,fastmath=True)
def visc(a,k):
    b=a.copy()
    for i in prange(1,a.shape[0]-1):
        for j in range(1,a.shape[1]-1):
            for q in range(1,a.shape[2]-1):b[i,j,q]+=k*(a[i-1,j,q]+a[i+1,j,q]+a[i,j-1,q]+a[i,j+1,q]+a[i,j,q-1]+a[i,j,q+1]-6*a[i,j,q])
    return b
e=lambda n:2-2*np.cos(np.pi*np.arange(n)/n);lam=(e(N)[:,None,None]+e(N)[None,:,None]+e(NZ)[None,None,:]).astype(f4);lam[0,0,0]=1
mu=np.zeros((N+1,N),bool);mu[1:N]=solid[1:]|solid[:-1];mu[0]=mu[N]=True;mv=np.zeros((N,N+1),bool);mv[:,1:N]=solid[:,1:]|solid[:,:-1];mv[:,0]=mv[:,N]=True
def project(it):
    for _ in range(it):
        u[mu]=0;v[mv]=0;w[solid]=0;w[:,:,0]=0;w[:,:,-1]=0
        q=(u[1:]-u[:-1])+(v[:,1:]-v[:,:-1])+(w[:,:,1:]-w[:,:,:-1]);q=dctn(q,workers=4,overwrite_x=True);q/=-lam;q[0,0,0]=0;q=idctn(q,workers=4,overwrite_x=True)
        u[1:N]-=q[1:]-q[:-1];v[:,1:N]-=q[:,1:]-q[:,:-1];w[:,:,1:NZ]-=q[:,:,1:]-q[:,:,:-1]
# 수면을 뚫는 줄기 하나와, 튄 방울 여섯: (x, y, 시작, 길이, 반지름, 속도)
src=[(.15,-.1,0,POUR,RJ,24.)];
for k in range(6):
    a=k*1.047+rng.uniform(-.4,.4);r=rng.uniform(.7,1.9);src+=[(r*np.cos(a),r*np.sin(a),rng.uniform(.05,POUR),rng.uniform(.03,.07),rng.uniform(.07,.11),rng.uniform(9,15))]
cd=(np.arange(N*M)+.5-N*M/2)*h/M;Xd,Yd=np.meshgrid(cd,cd,indexing='ij');zd=H-(np.arange(NZ*M)+.5)*h/M;zc=H-(np.arange(NZ)+.0)*h
t=0.;n=0;fr=0;t0=time.time()
def dump():
    global fr
    np.savez_compressed(f'{OUT}/{fr:04d}.npz',d=(np.clip(d,0,1)*255+.5).astype(np.uint8),t=t,h=h/M);print(f'frame {fr} t={t:.3f} step {n} mass {d.sum()*(h/M)**3:.3f}ml vmax {abs(w).max():.1f} wall {time.time()-t0:.0f}s',flush=True);fr+=1
dump()
while t<T-1e-6:
    vm=max(abs(u).max(),abs(v).max(),abs(w).max(),8.);dt=min(2.2*h/vm,.012,fr*DS-t+1e-9);dt=max(dt,1e-4);s=dt/h
    un=adv(u,u,v,w,s,0.,.5,.5,1);vn=adv(v,u,v,w,s,.5,0.,.5,1);wn=adv(w,u,v,w,s,.5,.5,0.,1);d=adv(d,u,v,w,s,.5,.5,.5,M)
    k=NU*dt/h**2;u,v,w=visc(un,k),visc(vn,k),visc(wn,k)
    dc=d.reshape(N,M,N,M,NZ,M).mean((1,3,5));w[:,:,1:NZ]-=(G*TDS*dt*.5)*(dc[:,:,1:]+dc[:,:,:-1])
    u[:,:,0]*=.6;v[:,:,0]*=.6 # 바닥에 닿은 물은 거의 멈춘다
    for x,y,a,l,r,V in src:
        if a<=t<a+l:
            wob=.05*np.array([np.sin(t*31+x*9),np.cos(t*23+y*7)]);q=np.hypot(X-x-wob[0],Y-y-wob[1])<r*1.3;qd=np.hypot(Xd-x-wob[0],Yd-y-wob[1])<r
            z=(zc<.22);z[-1]=True;I=np.ix_(*np.where(q.any(1))[:1],*np.where(q.any(0))[:1]);
            for kk in np.where(np.append(z,True))[0]:
                L=w[:,:,kk];L[q]=-V
            for kk in np.where(zd<.22)[0]:
                L=d[:,:,kk];L[qd]=1.
    project(2);t+=dt;n+=1
    if t>=fr*DS-1e-6:dump()
