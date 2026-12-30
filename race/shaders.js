// 화풍 번호는 픽셀마다 따로 정해진다. 게임에서 나오는 순서는 game.js의 STAGES가 정한다.
// 0 낙서 · 1 연필 스케치 · 2 색연필 · 5 초기 3D · 6 HD 3D · 7 실사 · 8 4K 밤거리 · 9 팝아트 · 10 애니 · 11 리얼(비 갠 아침)
// 12 수채화 · 13 카툰 · 14 판타지 일러스트 · 15 크라임 포스터 (3, 4는 비어 있다)
// 9번부터는 모델을 geo()가 정한 단계에서 빌려 온다. 11은 전용 모델(9)도 쓴다.
// 재질 계산은 비슷한 단계끼리 묶은 s(0,1,2,3=단색 음영,4=햇빛,6=밤)를 쓴다.
// 단계가 바뀌면 길 위 한 지점에 경계면이 선다. uWave는 거기까지 남은 거리(m). 그 너머는 새 화풍, 안쪽은 이전 화풍이고 차가 직접 지나간다.

const NOISE = /* glsl */`
// 휴대폰(LITE)에서는 흐림, 반사, 빛줄기를 만드는 횟수를 줄인다
#ifdef LITE
const int NAO=5,NBL=8,NRY=10,NRF=5,NHL=6;
#else
const int NAO=8,NBL=14,NRY=18,NRF=10,NHL=12;
#endif
// 휴대폰 GPU는 음수의 거듭제곱을 '숫자 아님'으로 내놓아 화면이 까매진다. 반올림으로 생긴 아주 작은 음수도 막는다
float spow(float x,float y){ return pow(max(x,0.),y); }
vec3 spow(vec3 x,vec3 y){ return pow(max(x,0.),y); }
float h11(float p){ p=fract(p*.1031); p*=p+33.33; return fract(p*(p+p)); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+7.1)*.27+vn(p*4.1+3.7)*.15+vn(p*8.3+1.3)*.08; }
`;

const COMMON = /* glsl */`
precision highp float;
uniform float uS0,uS1,uWave,uTime,uDist,uMirror;
uniform vec3 uSun; uniform sampler2D tSkyT;
const vec3 SUN11=vec3(-.359,.499,.789);
${NOISE}
vec2 skyUV(vec3 d){ float x=atan(d.x,-d.z)/3.14159265, y=asin(clamp(d.y,0.,1.))/1.5707963; const float k=8., q=2.776472; x*=k; y*=k; return vec2(.5+.5*sign(x)*log(abs(x)+sqrt(x*x+1.))/q, log(y+sqrt(y*y+1.))/q); }
vec3 skyT(vec3 d){ return textureLod(tSkyT,skyUV(d),0.).rgb; }

vec2 oct(vec3 n){ n/=abs(n.x)+abs(n.y)+abs(n.z)+1e-5; if(n.z<0.) n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.); return n.xy; }

// 6단계: 시선이 가로등 곁을 지날 때 생기는 빛무리
vec3 halo(vec3 o,vec3 d,float tm){
  vec3 c=vec3(0.); float first=floor((uDist+4.)/32.)*32.;
  for(int i=0;i<NHL;i++){ float sd=(i&1)==0?1.:-1.; float z=uDist-(first+float(i>>1)*32.+(sd<0.?16.:0.)); if(z>-4.) continue;
    vec3 l=vec3(sd*6.7,6.5,z)-o; float t=clamp(dot(l,d),0.,tm); vec3 q=l-d*t; q.y*=q.y>0.?.42:1.6; float h=dot(q,q); c+=vec3(1.,.62,.3)*(.05/(h+.16)+.020/(h*.35+1.))*smoothstep(0.,8.,tm)*smoothstep(-4.,-22.,z)*smoothstep(-float(NHL)*16.,-float(NHL)*16.+24.,z); }
  return c;
}
// 하늘. e 는 외곽선용 번호
vec3 sky(vec3 d,float s,out float e){
  e=0.; float az=atan(d.x,-d.z), y=d.y;
  float cl=fbm(vec2(az*3.2+uTime*.004,y*9.)+4.); 
  float cm=smoothstep(.56,.6,cl)*step(.08,y)*step(y,.62);
  float m1=.045+.05*vn(vec2(az*4.,1.))+.018*vn(vec2(az*13.,4.));
  float bi=floor(az*46.); float bh=.03+.085*spow(h11(bi+90.),2.2)*(.4+.6*vn(vec2(az*3.,9.)));
  bool mt=y<m1; bool bd=y<bh;
  vec2 sp=vec2(az+.24,y-.33); float sr=length(sp);
  if(s==11.) return skyT(d);
  if(s==12.){ // 수채화: 물을 많이 탄 하늘색과 번진 구름
    float ws=fbm(vec2(az*2.2,y*5.)+9.); vec3 c=mix(vec3(.93,.95,.93),vec3(.44,.70,.92),smoothstep(-.05,.5,y+(ws-.5)*.5)); c=mix(c,vec3(1.),smoothstep(.50,.66,cl)*step(.05,y)*.9);
    c=mix(c,vec3(1.,.80,.42),smoothstep(.10,.03,sr+(ws-.5)*.04)); if(sr<.055) e=3.;
    if(bd) c=mix(vec3(.62,.70,.84),vec3(.74,.70,.80),h11(bi)); if(mt) c=mix(vec3(.50,.70,.60),vec3(.62,.78,.78),ws); return c;
  }
  if(s==13.){ // 카툰: 세 겹 하늘과 동글동글한 구름
    vec3 c=y>.42?vec3(.16,.62,.98):y>.20?vec3(.34,.76,1.):vec3(.62,.90,1.); if(sr<.13) c=mix(c,vec3(1.,.97,.70),.55); if(sr<.09){ c=vec3(1.,.88,.22); e=3.; }
    vec2 q=vec2(az*3.4+uTime*.004,y*6.5); vec2 g=floor(q),f=fract(q)-.5; float h=h21(g+3.); if(h>.55&&g.y>0.&&g.y<4.){ vec2 o=f-vec2((h-.77)*.5,0.); float k=min(length(o*vec2(1.,1.25))-.17,min(length((o-vec2(.17,-.05))*vec2(1.,1.2))-.12,length((o+vec2(.18,.05))*vec2(1.,1.2))-.11)); if(k<0.&&o.y>-.10){ c=o.y<-.035?vec3(.78,.90,1.):vec3(1.); e=2.; } }
    if(bd){ c=mix(vec3(.52,.66,.95),vec3(.66,.60,.95),step(.5,h11(bi))); e=5.+mod(bi,3.)*.7; } if(mt){ c=vec3(.30,.78,.42); e=4.; } return c;
  }
  if(s==14.){ // 판타지: 청록과 보라가 섞인 하늘, 큰 달, 빛의 띠
    vec2 q=vec2(az*1.8+uTime*.006,y*3.6); float f=fbm(q*1.6+vec2(vn(q*2.),vn(q*2.+7.))*.9); vec3 c=mix(vec3(.98,.74,.62),vec3(.36,.52,.80),smoothstep(-.02,.26,y)); c=mix(c,vec3(.14,.16,.46),smoothstep(.2,.7,y));
    float md=length(vec2(az-.16,y-.36)); c+=vec3(.55,.80,1.)*exp(-md*5.)*.55; if(md<.115) c=mix(vec3(.80,.94,1.),vec3(1.,.99,.92),vn(vec2(az,y)*26.));
    float rb=exp(-abs(y-.44-.10*sin(az*3.+uTime*.10)-.05*vn(vec2(az*6.,uTime*.1)))*16.); c+=mix(vec3(.10,.85,.75),vec3(.62,.35,1.),vn(vec2(az*3.,1.)))*rb*.42;
    float k=smoothstep(.40,.72,f); c=mix(c,mix(vec3(.38,.34,.62),vec3(1.,.86,.80),smoothstep(.42,.78,f+.25*(.4-y))),k*.85); if(mt) c=mix(vec3(.22,.36,.48),vec3(.46,.56,.72),y/m1); if(bd) c=mix(c,vec3(.32,.38,.62),.75); return c;
  }
  if(s>14.5){ // 크라임 포스터: 노을과 커다란 해
    float ax=atan(uSun.x,-uSun.z); vec2 q=vec2(az-ax,y-.23); float r2=length(q); vec3 c=y<.10?vec3(1.,.70,.34):y<.21?vec3(1.,.54,.33):y<.34?vec3(.93,.36,.40):y<.50?vec3(.66,.24,.46):vec3(.36,.16,.42); float w=(vn(vec2(az*5.,y*22.))-.5)*.05; c=mix(c,y+w<.10?vec3(1.,.70,.34):y+w<.21?vec3(1.,.54,.33):y+w<.34?vec3(.93,.36,.40):y+w<.50?vec3(.66,.24,.46):vec3(.36,.16,.42),1.);
    if(r2<.17) c=mix(c,vec3(1.,.82,.45),.45); if(r2<.125){ c=vec3(1.,.95,.70); } if(fbm(vec2(az*2.4+uTime*.003,y*15.)+2.)>.60&&y>.06) c=mix(c,vec3(.55,.20,.42),.62);
    if(bd) c=mix(vec3(.46,.19,.38),vec3(.58,.25,.38),h11(bi)); if(mt) c=vec3(.40,.17,.36); return c;
  }
  if(s>9.5){ // 애니: 짙푸른 하늘과 솟아오른 뭉게구름
    vec3 c=mix(vec3(.72,.92,1.),vec3(.30,.66,.98),smoothstep(0.,.22,y)); c=mix(c,vec3(.07,.32,.82),smoothstep(.12,.62,y));
    vec2 q=vec2(az*2.4+uTime*.003,y*4.2); vec2 w=vec2(vn(q*3.1),vn(q*3.1+9.))-.5; 
    float tw=.10+.34*smoothstep(.40,.80,vn(vec2(az*1.7+3.,2.)))+.05*vn(vec2(az*7.,5.));
    float f=fbm(q*1.9+w*.5), bil=1.-abs(vn(q*7.+w)-.5)*1.4; float h=tw*(.62+.7*f)+bil*.035-y; 
    float md=smoothstep(.0,.006,h); float l2=fbm((q+vec2(-.09,.10))*1.9+w*.5); float lit=clamp((f-l2)*5.+.55+(y/tw-.5)*.7+(bil-.6)*.5,0.,1.);
    vec3 cc=mix(vec3(.56,.72,.94),vec3(.80,.90,1.),smoothstep(.34,.38,lit)); cc=mix(cc,vec3(1.,.995,.97),smoothstep(.56,.60,lit)); cc=mix(cc,vec3(.80,.93,1.),smoothstep(.10,.0,y)*.7); c=mix(c,cc,md);
    float ci=fbm(vec2(az*1.1+y*2.,y*17.)); c=mix(c,vec3(1.),smoothstep(.56,.72,ci)*smoothstep(.30,.5,y)*.55);
    if(mt){ c=y>m1-.022?vec3(.36,.66,.70):vec3(.24,.56,.56); e=4.; } if(bd){ c=mix(vec3(.50,.70,.90),vec3(.64,.82,.96),h11(bi)); e=5.; }
    return c;
  }
  if(s>8.5){ // 팝아트: 납작한 하늘과 만화 구름
    vec3 c=y>.24?vec3(.05,.62,.95):vec3(.45,.86,1.); float cc=smoothstep(.55,.552,cl)*step(.05,y); if(cc>.5){ c=vec3(1.); e=2.; } if(sr<.085){ c=vec3(1.,.86,.08); e=3.; }
    if(mt){ c=vec3(.12,.72,.35); e=4.; } if(bd){ c=h11(bi)>.5?vec3(1.,.45,.62):vec3(.45,.32,.85); e=5.+mod(bi,3.)*.7; } return c;
  }
  if(s<2.5){
    vec3 c = s>1.5 ? mix(vec3(.74,.88,.98),vec3(.45,.72,.95),clamp(y*1.7,0.,1.)) : vec3(1.);
    if(cm>.5){ e=2.; c=vec3(1.); }
    if(sr<.055){ e=3.; c= s>1.5?vec3(1.,.8,.3):vec3(.97); }
    if(s<1.5){ float a=atan(sp.y,sp.x); if(sr>.075&&sr<.11&&abs(fract(a*1.273+.5)-.5)<.06) e=3.; }
    if(mt){ e=4.; c= s>1.5?vec3(.56,.74,.5):vec3(s>.5?.72:1.); }
    if(s>.5&&bd){ e=5.+mod(bi,3.)*.7; c= s>1.5?vec3(.66,.68,.78):vec3(.6); }
    return c;
  }
  if(s<5.5){ // 초기 3D: 흐린 하늘과 저해상도 구름 텍스처
    vec2 q=floor(vec2(az*3.2,y*7.)*22.)/22.; float k=fbm(q+4.); vec3 c=mix(vec3(.66,.74,.80),vec3(.30,.45,.70),smoothstep(.02,.6,y)); c=mix(c,vec3(.88,.90,.92),smoothstep(.42,.68,k)*smoothstep(.04,.2,y)*.8); return c;
  }
  if(s<6.5){ // HD: 맑은 낮
    float mu=max(dot(d,vec3(-.483,.773,.408)),0.); vec3 c=mix(vec3(.62,.80,1.02),vec3(.10,.26,.66),smoothstep(0.,.55,y)); c+=vec3(1.,.9,.7)*spow(mu,40.)*.5;
    float cc=smoothstep(.44,.72,cl)*smoothstep(.02,.15,y); c=mix(c,mix(vec3(.62,.68,.78),vec3(1.5),smoothstep(.45,.75,cl)),cc*.85);
    if(mt) c=mix(vec3(.24,.36,.36),vec3(.56,.70,.86),.45); if(bd) c=mix(c,vec3(.38,.45,.58),.7); return c;
  }
  if(s<7.5){
    float mu=max(dot(d,uSun),0.);
    vec3 c=mix(vec3(1.05,.40,.15),vec3(.48,.29,.36),smoothstep(0.,.20,y)); c=mix(c,vec3(.06,.14,.36),smoothstep(.08,.46,y));
    c+=vec3(1.3,.5,.14)*spow(mu,14.)*.30+vec3(2.2,1.0,.35)*spow(mu,160.)*1.1;
    float cc=smoothstep(.46,.72,cl)*smoothstep(.02,.16,y)*(1.-.8*smoothstep(.97,.998,mu));
    c=mix(c,mix(vec3(.42,.22,.30),vec3(1.5,.62,.34),smoothstep(.75,.5,cl))*(.45+.75*spow(mu,4.)),cc*.8);
    c+=vec3(26.,17.,9.)*smoothstep(.9988,.9993,mu)*(1.-cc*.7);
    if(mt) c=mix(vec3(.34,.2,.22),vec3(.9,.42,.22),.35+.3*spow(mu,3.));
    if(bd) c=mix(c,vec3(.2,.13,.17)+.12*h11(bi),.72);
    return c;
  }
  vec3 c=mix(vec3(.060,.040,.075),vec3(.004,.007,.020),smoothstep(0.,.5,y));
  c+=vec3(.42,.19,.15)*exp(-max(y,0.)*9.)*.34+vec3(.10,.13,.26)*exp(-max(y,0.)*22.)*.6;
  vec2 sg=vec2(az*70.,y*70.); float st=h21(floor(sg)); c+=vec3(.9,.95,1.2)*step(.988,st)*smoothstep(.16,.0,length(fract(sg)-.5))*smoothstep(.08,.35,y)*(.6+.4*sin(uTime*3.+st*900.));
  float mr=length(vec2(az-.2,y-.36)); c+=vec3(1.7,1.75,1.9)*smoothstep(.0235,.0222,mr)*(.55+.7*fbm(vec2(az,y)*70.))*2.2+vec3(.10,.12,.20)*exp(-mr*16.);
  c=mix(c,mix(vec3(.10,.065,.07),vec3(.035,.035,.055),smoothstep(.05,.4,y)),smoothstep(.42,.75,cl)*.8*smoothstep(.0,.2,y));
  if(bd){ vec2 w=vec2(az*46.*5.,y*420.); vec2 wi=floor(w),wf=fract(w); float l=step(.62,h21(wi))*step(.2,wf.x)*step(.25,wf.y);
    c=vec3(.018,.016,.045)+l*mix(vec3(1.,.62,.28),vec3(.35,.7,1.),step(.7,h21(wi+9.)))*.75; }
  return c;
}
`;

const GEO = /* glsl */`
float geo(float s){ return s<8.5?s:s<9.5?4.:s<10.5?6.:s<11.5?9.:s<12.5?2.:s<13.5?4.:6.; }
bool vis(float s,vec4 m){ float g=geo(s),h=m.z==8.?9.:m.z>9.5?6.:m.z; return g>=m.y&&g<=h; } // 위끝 8은 최고 단계까지, 10은 6단계까지만
`;
export const VERT = /* glsl */`
precision highp float;
in vec4 aM; in vec3 aC;
uniform vec2 uBend; uniform float uS0,uS1,uMirror,uWave;
out vec3 vW,vN,vC; out vec2 vUv; out float vD; flat out vec4 vM;
${GEO}
void main(){
  vec4 w=modelMatrix*vec4(position,1.);
  vW=w.xyz; vN=mat3(modelMatrix)*normal; vC=aC; vM=aM; vUv=uv;
#ifdef FIX
  bool a=vis(FIX,aM), b=a;
#else
  bool a=vis(uS0,aM), b=vis(uS1,aM);
#endif
  bool gnd=aM.x>2.5&&aM.x<5.5;
  if(uMirror>.5) w.y=-w.y;
  float d=max(0.,-w.z); w.x+=uBend.x*d*d; w.y+=uBend.y*d*d;
  vec4 v=viewMatrix*w; vD=-v.z; gl_Position=projectionMatrix*v;
  if((-vW.z>uWave?uS1:uS0)==5.&&gl_Position.w>.5){ vec2 g=vec2(130.,170.); gl_Position.xy=floor(gl_Position.xy/gl_Position.w*g+.5)/g*gl_Position.w; }
  if(!(a||b)||(uMirror>.5&&gnd)) gl_Position=vec4(0.,0.,2.,1.);
}`;

export const FRAG = COMMON + /* glsl */`
// SOLID: 구멍 없는 면만 그리는 판. discard가 없어야 그래픽칩이 가려진 곳을 미리 건너뛴다. FIX: 한 화풍만 담은 가벼운 판
#ifdef SOLID
#define KILL
#else
#define KILL discard
#endif
uniform float uLite,uRL;
in vec3 vW,vN,vC; in vec2 vUv; in float vD; flat in vec4 vM;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN;
uniform vec4 uCars[9]; // x, z, 반길이, 방향(1 앞 / -1 마주 옴)
uniform float uBrake,uShadowOn,uReflOn,uSpeed;
uniform vec2 uRes; uniform sampler2D tShadow,tRefl,tSign; uniform mat4 uShadowM; uniform samplerCube tEnv; uniform float uEnvOn,uShadowS,uUp; uniform vec2 uShR; uniform sampler2D tLeaf,tDecal,tMark;
${GEO}

float shadow(vec3 p,vec3 n,float S){
  if(uShadowOn<.5||S!=uShadowS) return 1.;
  vec4 q=uShadowM*vec4(p+n*.07,1.); vec3 c=q.xyz*.5+.5;
  if(c.x<.01||c.x>.99||c.y<.01||c.y>.99||c.z>1.) return 1.;
  float s=0.; float r=uShR.x;
  for(int i=0;i<4;i++){ vec2 o=vec2(i&1,i>>1)*1.6-.8; s+=step(c.z-.0016,texture(tShadow,c.xy+o*r).r); }
  return s*.25;
}
// 부드러운 그림자: 가리는 물체가 멀수록 가장자리가 번진다
float shadow11(vec3 p,vec3 n,int N){
  if(uShadowOn<.5||uShadowS!=11.) return .85;
  vec3 c=(uShadowM*vec4(p+n*.09,1.)).xyz*.5+.5; vec2 e=abs(c.xy-.5); float ed=smoothstep(.44,.495,max(e.x,e.y)); if(ed>=1.||c.z>1.) return .8;
  float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283; float zb=0.,nb=0.;
  int B=N>12?10:N>4?5:3; for(int i=0;i<B;i++){ float t=a+float(i)*2.39996; float z=texture(tShadow,c.xy+vec2(cos(t),sin(t))*sqrt((float(i)+.5)/float(B))*.0075).r; if(z<c.z-.0012){ zb+=z; nb+=1.; } }
  if(nb<.5) return mix(1.,.8,ed);
  float pen=clamp((c.z-zb/nb)*260.*.022,.03,.75)/uShR.y, s=0.; float bi=.0005+pen*.14;
  for(int i=0;i<N;i++){ float t=a+float(i)*2.39996; s+=step(c.z-bi,texture(tShadow,c.xy+vec2(cos(t),sin(t))*sqrt((float(i)+.5)/float(N))*pen).r); }
  return mix(s/float(N),.8,ed);
}
float ggx(float nh,float r){ float a=r*r; a*=a; float d=nh*nh*(a-1.)+1.; return a/(3.1416*d*d+1e-6); }
vec3 envR(vec3 d,float lod){ return uEnvOn>.5?min(textureLod(tEnv,d,lod).rgb,vec3(12.)):mix(vec3(.30,.27,.23),skyT(vec3(d.x,max(d.y,.02),d.z)),smoothstep(-.1,.1,d.y)); }
vec3 lin(vec3 c){ return c*c*(c*.31+.69); }
float band(float x,float w){ float f=fwidth(x)+1e-4; return 1.-smoothstep(w-f*.5,w+f*.5,abs(x)); }

// 밤 조명: 가로등 + 전조등
vec3 night(vec3 p,vec3 n,float a){
  vec3 L=vec3(.028,.03,.06)*(.6+.4*n.y);
  for(int i=0;i<4;i++){
    float sd=i<2?-1.:1.; float off=sd<0.?16.:0.;
    float da=mod(a-off+16.,32.)-16.; if((i&1)==1) da+= da>0.?-32.:32.;
    vec3 l=vec3(sd*6.9-p.x,6.7-p.y,da); float d2=dot(l,l);
    float cone=smoothstep(-.1,.75,l.y/sqrt(d2));
    L+=vec3(1.,.60,.28)*max(dot(n,l)/sqrt(d2),0.)*cone*19./(d2+6.);
  }
  vec3 h=p-vec3(uCars[0].x,.7,-2.); float f=-h.z; 
  if(f>0.){ float c=exp(-spow(abs(h.x)/(1.1+f*.2),2.))*exp(-spow(max(h.y-.2,0.)/(.5+f*.07),2.)); L+=vec3(.95,.98,1.1)*c*(.35+.65*max(n.z,0.))*9./(3.+f*.32+f*f*.004); }
  return L;
}
// 6단계: 창 너머 방을 입체로 보이게 한다. p 창 안 위치(m), d 시선, sz 방 크기
// 가게 안: 그려 둔 그림을 유리 뒤 1.7m에 세워 시차를 준다
vec3 shopIn(vec2 p,vec3 d3,float hw,float lod){ vec2 b=p+d3.xy/d3.z*1.7; float kk=floor(hw*8.); vec2 w=clamp(b/vec2(4.4,3.0),0.,1.); vec2 at=(vec2(mod(kk,4.),2.+floor(kk/4.))+vec2(w.x*.98+.01,1.-(w.y*.97+.015)))*vec2(.25,.125); vec3 rm=spow(textureLod(tDecal,vec2(at.x,1.-at.y),lod).rgb,vec3(2.2)); rm=mix(vec3(dot(rm,vec3(.33))),rm,.72)*vec3(.92,.84,.72); vec2 ob=max(-b,b-vec2(4.4,3.0)); return rm*exp(-max(max(ob.x,ob.y),0.)*1.1)*(b.y<0.?.55:1.); }
vec3 room(vec2 p,vec3 d,vec3 sz,float h){
  vec3 iv=1./(abs(d)+1e-4); float tu=(d.x>0.?sz.x-p.x:p.x)*iv.x,tv=(d.y>0.?sz.y-p.y:p.y)*iv.y,td=sz.z*iv.z; float t=min(min(tu,tv),td); vec3 q=vec3(p,0.)+d*t;
  vec3 wl=mix(vec3(.80,.70,.58),mix(vec3(.55,.68,.72),vec3(.75,.5,.45),fract(h*17.)),step(.5,fract(h*7.))); vec3 c=wl;
  if(t==tv) c=d.y>0.?vec3(.95):vec3(.42,.28,.18); 
  else if(t==td){ vec2 b=q.xy/sz.xy; float f=step(b.y,.28+.3*fract(h*31.))*step(abs(b.x-.3-.4*fract(h*13.)),.22); c=mix(c,vec3(.16,.12,.10),f); float pic=step(abs(b.x-.7+.4*fract(h*13.)),.12)*step(abs(b.y-.62),.12); c=mix(c,vec3(.25,.4,.55)*(.6+h),pic); }
  vec3 l=q-vec3(sz.x*.5,sz.y*.96,sz.z*.45); float I=1.5/(.5+dot(l,l)*.42); if(t==tv&&d.y>0.&&dot(l.xz,l.xz)<.10) I=6.; return c*I;
}
vec3 env(vec3 r,float s,vec3 p,float a){ // s: 실제 단계
  if(s>6.5&&uEnvOn>.5) return min(textureLod(tEnv,r,.6).rgb,vec3(s>7.5?16.:7.))*1.1;
  if(s>6.5&&(uLite>.5||s<7.5)){ vec3 k=s<7.5?mix(vec3(.13,.11,.11),mix(vec3(1.15,.72,.46),vec3(.46,.42,.62),clamp(r.y*1.6,0.,1.)),smoothstep(-.06,.05,r.y)):vec3(.05,.035,.08); return k; } // 비친 상 속의 반사는 색만 맞춘다
  float e; vec3 c;
  if(s<7.5){ c=sky(normalize(vec3(r.x,max(r.y,.015),r.z)),s,e); c=mix(vec3(.13,.11,.11),c,smoothstep(-.06,.05,r.y)); 
    float bl=step(.15,abs(r.x))*smoothstep(.62,.5,r.y/(abs(r.x)+.15)); return mix(c,c*vec3(.35,.3,.33),bl*.75); }
  c=mix(vec3(.02,.018,.035),vec3(.05,.03,.1),smoothstep(-.1,.3,r.y));
  // 머리 위로 지나가는 가로등 줄무늬
  if(r.y>.03){ float t=(6.7-p.y)/r.y; vec3 q=p+r*t; float ha=a-r.z*t; 
    for(int i=0;i<2;i++){ float sd=i==0?-1.:1.; float da=mod(ha-(i==0?16.:0.)+16.,32.)-16.; float k=exp(-abs(q.x-sd*6.9)*.9)*exp(-abs(da)*.55); c+=vec3(5.,3.1,1.5)*k; } }
  float ng=vn(vec2((a-r.z*8./(abs(r.x)+.2))*.11,3.)); 
  c+=mix(vec3(.9,.08,.55),vec3(.05,.6,.95),step(.5,vn(vec2(a*.03,r.x*2.))))*smoothstep(.55,.8,ng)*smoothstep(.5,.0,abs(r.y-.18))*.8*step(.2,abs(r.x));
  return c;
}

void main(){
  float a=uDist-vW.z; // 도로를 따라 잰 절대 거리
  float r=-vW.z; r+=(vn(vec2(vW.x*.8,vW.y*.7))-.5)*1.4; // 경계면의 물결은 세상에 붙어 있어 차가 움직여도 흔들리지 않는다
  
#ifdef FIX
  const float G=FIX;
#else
  float G=r>uWave?uS1:uS0; if(!vis(G,vM)) KILL;
#endif
 
  bool pop=G==9.,top=G==11.,toon=G==13.,fan=G==14.,noir=G==15.,ani=G==10.||fan||noir; float S=pop||toon?4.:ani?6.:top?7.:G==12.?2.:G; float s=S<2.5?S:S<5.5?3.:S<7.5?4.:6.; bool ul=S>6.5;
  vec3 SD=top?SUN11:noir?uSun:S<6.5?vec3(-.483,.773,.408):uSun, LC=S<6.5?vec3(3.5,3.2,2.7):vec3(5.4,3.1,1.6);
  
#ifdef FIX
  const float rim=0.;
#else
  float rim=(uS0!=uS1)?exp(-abs(r-uWave)*4./(1.+max(uWave,0.)*.06)):0.;
#endif
 
  float m=floor(vM.x+.5), sd=vM.w; bool pl=sd>252.5&&m!=6., ug=sd>252.5&&sd<253.5;
  vec3 n=normalize(vN); vec3 V=normalize(cameraPosition-vW); if(uMirror>.5) V.y=-V.y;
  if(dot(n,V)<0.&&m!=10.) n=-n;
  vec3 alb=vC; float id=m; float emis=0.; float rough=.8,refl=0.; vec3 em=vec3(0.); float sunK=1.,cav=1.,metal=0.;
  bool rd=m==3.;
  float px=vD*.0016;

  if(rd){
    float x=vW.x, dash=step(mod(a,8.),3.6);
    float yl=max(band(x-.17,.07),band(x+.17,.07)); if(s<.5) yl=band(x,.09);
    float wl=band(abs(x)-3.5,.085)*dash; if(s>.5) wl=max(wl,band(abs(x)-7.1,.08));
    float cw=mod(a+60.,256.); if(s>.5&&cw<4.5) wl=max(wl,step(.5,fract(x*.8+.25))*step(abs(x),6.8));
    if(s>.5&&cw>-1.&&cw>250.4&&cw<250.9) wl=max(wl,step(0.,x)*step(x,6.9));
    if(s>.5&&abs(x)<7.){ // 노면 글씨와 화살표: 64m마다 차로별로
      float ln=floor(x/3.5), cel=floor(a/64.), h=h21(vec2(cel*3.1+7.,ln*5.3+2.)); vec2 mk=vec2((x-(ln+.5)*3.5)/2.3,(mod(a,64.)-23.-9.*step(0.,ln)*mod(ln,2.))/6.4)*(x<0.?-1.:1.); mk.x+=.5; mk.y+=x<0.?1.:0.;
      if(h<.72&&min(mk.x,mk.y)>.005&&max(mk.x,mk.y)<.995){ float ty=h<.2?0.:h<.42?1.:h<.56?(ln==1.||ln==-2.?2.:1.):3.; wl=max(wl,smoothstep(.35,.65,textureGrad(tMark,vec2((ty+mk.x)*.25,mk.y),dFdx(vec2(x/9.2,a/6.4)),dFdy(vec2(x/9.2,a/6.4))).r)); } }
    alb=vec3(.36,.37,.4); if(s==3.) alb=vec3(.34,.36,.46);
    if(s>=4.){
      float fa=exp(-vD*.018); float g=(h21(floor(vec2(x,a)*42.))-.5)*fa;
      float tr=0.;
      float lx=abs(mod(abs(x),3.5)-1.75); tr=exp(-(lx-.75)*(lx-.75)*12.7);
      float big=fbm(vec2(x*.35,a*.05)); float pat=step(.83,h21(floor(vec2(x/3.5+20.,a/11.))));
      alb=vec3(.235,.235,.245)+g*.09-tr*.035+(big-.5)*.07-pat*.035;
      float ck=abs(vn(vec2(x*1.1,a*.55)*1.4)-.5); alb*=1.-.45*(1.-smoothstep(.0,.022,ck))*fa*step(.52,big);
      if(ul){ float f2=exp(-vD*.05); float ag=vn(vec2(x,a)*70.)*.6+vn(vec2(x,a)*150.)*.4; alb*=1.+(ag-.5)*1.1*f2; alb+=step(.82,vn(vec2(x,a)*95.))*.10*f2; }
      float wear=smoothstep(.2,.55,vn(vec2(x*7.,a*3.))); yl*=mix(1.,.5+.5*wear,.7*fa); wl*=mix(1.,.45+.55*wear,.8*fa);
    }
    vec3 yc=s>=3.?vec3(1.,.72,.08):vec3(.96,.75,.2);
    alb=mix(alb,yc,yl); alb=mix(alb,vec3(.95),wl); if(max(yl,wl)>.5) id+=.5;
    if(s<2.) alb=vec3(s<.5?1.:.8+.2*wl);
    n=vec3(0.,1.,0.);
  }
  else if(m==4.){ // 인도
    if(s>=2.){ vec2 g=vec2(vW.x,a)/vec2(.8,1.6); vec2 f=fract(g); float ln=step(.94,max(f.x,f.y))*step(vD,60.);
      alb*=1.-.14*ln; if(s>=4.) alb*=.86+.2*h21(floor(g))*exp(-vD*.02)+.1*fbm(vec2(vW.x,a)*2.); }
    else alb=vec3(s<.5?1.:.93);
  }
  else if(m==5.){ // 땅
    if(s<2.) alb=vec3(s<.5?1.:.95); else if(s>=4.) alb*=(ul?.55:.75)*(.6+.7*fbm(vec2(vW.x,a)*.6));
  }
  else if(m==6.){ // 건물 외벽과 창
    if(top&&abs(n.y)<.5&&vW.y>4.6&&mod(sd,7.)<.5){ // 유리 외벽: 패널마다 조금씩 다른 각도로 하늘과 맞은편 건물을 비춘다
      bool sx=abs(n.x)>.5; float u=sx?a:vW.x+sd*3.; vec2 cs=vec2(1.5,3.4), g=vec2(u,vW.y)/cs, f=fract(g), gi=floor(g); float fw=max(fwidth(g.x),fwidth(g.y)), far=smoothstep(.15,.6,fw); vec2 e=min(f,1.-f)*cs; float h=h21(gi+sd), h2=h21(gi*1.7+3.);
      bool sp=f.y<.24; vec2 pw=max(vec2(fwidth(u),fwidth(vW.y)),1e-4); vec2 ln=clamp((.035+pw*.5-e)/pw,0.,1.)*min(vec2(1.),.10/pw); float l3=clamp((.03+pw.y*.5-abs(f.y-.24)*cs.y)/pw.y,0.,1.)*min(1.,.08/pw.y); float fr=max(max(ln.x,ln.y),l3); vec3 tint=mix(vec3(.05,.10,.12),vec3(.06,.09,.15),step(.5,fract(sd*.37)));
      alb=sp?tint*1.6:tint; rough=.03; refl=2.-fr*.45; cav=1.; alb=mix(alb,vec3(.40,.42,.44),fr);
      { em=(1.-fr)*(sp?vec3(0.):step(.80,h)*vec3(1.,.82,.6)*.10*(.4+f.y)+step(.55,h2)*smoothstep(.45,.5,f.y)*vec3(.10,.10,.095))*(1.-far*.6); n=normalize(n+vec3(h-.5,h2-.5,h21(gi+9.)-.5)*.022*(1.-far)+vec3(0.,(f.y-.5)*.012,0.)); }
    } else if(top&&abs(n.y)<.5){ // 벽 속으로 파인 창: 시선과 햇빛을 창틀 깊이만큼 따라간다
      bool sx=abs(n.x)>.5; float u=sx?a:vW.x+sd*3.; vec3 Tn=sx?vec3(0.,0.,-1.):vec3(1.,0.,0.), rv=-V; bool shp=vW.y<4.2; vec2 cs=shp?vec2(4.4,4.2):vec2(2.2+mod(sd,3.)*.7,3.2);
      vec2 g=shp?vec2(u,vW.y)/cs:vec2(u,vW.y-.5)/cs, f=fract(g), gi=floor(g); if(shp) gi.y=-3.; float fw=max(fwidth(u/cs.x),fwidth(vW.y/cs.y)), far=smoothstep(.12,.45,fw), nr=exp(-vD*.018);
      float kind=mod(sd,4.), hw=h21(gi+sd*7.3); vec2 lo=kind<1.?vec2(.08,.28):kind<2.?vec2(.2,.25):kind<3.?vec2(.04,.40):vec2(.26,.18);
      vec4 rc=shp?vec4(.22,.35,4.18,3.05):vec4(lo*cs,(1.-lo.x)*cs.x,.86*cs.y); vec2 p=f*cs; if(!sx&&!shp&&h11(gi.x*3.1+sd)<.42) rc=vec4(9.,9.,-9.,-9.); bool in0=all(greaterThan(p,rc.xy))&&all(lessThan(p,rc.zw))&&vW.y>.36;
      vec3 wa=mix(alb,vec3(dot(alb,vec3(.33)))*vec3(1.04,1.,.93),.66)*.84; float grime=fbm(vec2(u*.35,vW.y*.5)+sd); wa*=.80+.36*grime;
      if(kind<1.){ wa=mix(wa,mod(sd,8.)<4.?vec3(.52,.27,.20):vec3(.48,.42,.36),.75); vec2 bk=vec2(u*4.4,vW.y*13.); bk.x+=.5*mod(floor(bk.y),2.); vec2 bf=fract(bk); float q=smoothstep(.09,.05,min(bf.x,1.-bf.x)*.5)+smoothstep(.16,.08,min(bf.y,1.-bf.y)); q=min(q,1.)*exp(-vD*.05); wa*=1.+(h21(floor(bk))-.5)*.42*nr; wa=mix(wa,vec3(.60,.57,.53),q*.6); n=normalize(n+(Tn*(bf.x-.5)*.10+vec3(0.,(bf.y-.5)*.16,0.))*exp(-vD*.05)); }
      else if(kind<2.){ vec2 tl=vec2(u,vW.y)/vec2(1.1,.8), tf=fract(tl); wa*=1.-.35*max(step(.985,tf.x),step(.98,tf.y))*nr; wa*=.95+.1*h21(floor(tl)); rough=.45; }
      else wa*=1.+(vn(vec2(u,vW.y)*26.)-.5)*.16*nr;
      wa*=1.-.38*smoothstep(.5,.95,vn(vec2(u*2.6,vW.y*.10+sd)))*smoothstep(0.,6.,vW.y)*.8; wa*=mix(.72,1.,smoothstep(.0,1.6,vW.y)); if(!shp&&p.x>rc.x&&p.x<rc.z&&p.y<rc.y) wa*=1.-.22*vn(vec2(u*9.,vW.y*.7))*smoothstep(-.6,0.,p.y-rc.y);
      alb=wa;
      if(!in0&&!shp&&far<.9){ vec2 dd=max(rc.xy-p,p-rc.zw); float bd=max(dd.x,dd.y); if(bd<.11){ alb=mix(alb,vec3(.74,.72,.68),.8*(1.-far)); if(p.y<rc.y&&p.y>rc.y-.1) alb*=1.08; } }
      if(in0){
        float dep=shp?.30:.24; vec3 d3=vec3(dot(rv,Tn),rv.y,max(-dot(rv,n),.03)); vec2 q=p+d3.xy/d3.z*dep; vec3 st=vec3(dot(SD,Tn),SD.y,dot(SD,vec3(sign(vN.x)*float(sx),0.,sign(vN.z)*float(!sx))));
        bool gl=all(greaterThan(q,rc.xy))&&all(lessThan(q,rc.zw)); if(far>.6) { gl=true; q=p; }
        if(gl){ vec2 e2=min(q-rc.xy,rc.zw-q); float mu=shp?abs(fract(q.x/1.32+.5)-.5)*1.32:abs(q.x-.5*(rc.x+rc.z)); bool fr=min(e2.x,e2.y)<.055||mu<.03||(!shp&&hw>.4&&abs(q.y-rc.y-.55)<.025);
          vec2 q2=q+st.xy/max(st.z,.02)*dep; if(st.z<=0.||any(lessThan(q2,rc.xy))||any(greaterThan(q2,rc.zw))) sunK=0.;
          if(fr&&far<.8){ alb=mod(sd,5.)<2.?vec3(.14,.14,.15):vec3(.78,.78,.77); rough=.4; }
          else { float cur=shp?0.:step(.45,fract(hw*53.)); vec3 sz=shp?vec3(4.4,3.4,5.):vec3(cs,3.6); vec3 rm;
            if(shp) rm=shopIn(vec2(q.x,q.y-.3),d3,hw,clamp(log2(px*150.),0.,4.));
            else rm=room(q,d3,sz,hw)*vec3(1.,.86,.68)*(hw>.7?.22:.05); 
            float cx=(q.x-rc.x)/(rc.z-rc.x); float ct=step(abs(cx-.5),.5)*step(.22+.2*fract(hw*91.),abs(cx-.5)); vec3 cc=mix(vec3(.75,.72,.66),vec3(.55,.62,.66),fract(hw*19.))*(.55+.35*sin(cx*70.+hw*9.)*sin(cx*70.+hw*9.)); rm=mix(rm,cc*(.16+.5*sunK*step(0.,st.z)*st.z),ct*cur);
            alb=vec3(.02); em=rm*(1.-far*.7); rough=.03; refl=1.; n=normalize(n+vec3(0.,h21(gi+3.)-.5,h21(gi+5.)-.5)*.018); }
          cav=.8; }
        else { vec2 ov=max(rc.xy-q,q-rc.zw)/abs(d3.xy); cav=.55; if(ov.x>ov.y) n=Tn*-sign(d3.x); else n=vec3(0.,-sign(d3.y),0.); alb=wa*1.05; sunK=.25; }
      }
    } else if(abs(n.y)<.5){
      float u=abs(n.x)>.5?a:vW.x+sd*3.; vec2 cs= s<.5?vec2(5.,6.4):vec2(2.2+mod(sd,3.)*.7,3.2);
      vec2 g=vec2(u,vW.y-.5)/cs, f=fract(g), gi=floor(g); float fw=max(fwidth(g.x),fwidth(g.y)); float far=smoothstep(.25,.6,fw);
      float kind=mod(sd,4.); vec2 lo=kind<1.?vec2(.06,.3):kind<2.?vec2(.2,.25):kind<3.?vec2(.02,.42):vec2(.26,.18);
      bool win=f.x>lo.x&&f.x<1.-lo.x&&f.y>lo.y&&f.y<.86&&vW.y>1.2;
      if(vW.y<4.2&&s>=3.){ f=fract(vec2(u/4.4,0.)); win=f.x>.05&&f.x<.95&&vW.y>.5&&vW.y<3.2; gi=vec2(floor(u/4.4),-3.); }
      float hw=h21(gi+sd*7.3); if(s<.5&&hw<.5) win=false;
      if(s>=4.) alb*=.78+.34*fbm(vec2(u*.25,vW.y*.4)+sd)-.10*smoothstep(3.,0.,vW.y);
      if(ul){ float nr=exp(-vD*.02); vec2 bk=vec2(u*2.6,vW.y*7.5); bk.x+=.5*mod(floor(bk.y),2.); vec2 bf=fract(bk); float mo=max(step(.93,bf.x),step(.86,bf.y)); alb*=1.-mo*.32*nr*step(1.,kind); alb*=1.+(h21(floor(bk))-.5)*.28*nr*step(1.,kind);
        alb*=1.-.35*smoothstep(.45,.9,vn(vec2(u*2.2,vW.y*.12)))*nr; n=normalize(n+vec3(0.,(vn(vec2(u,vW.y)*14.)-.5)*.25*nr,0.)); }
      if(win&&far<.99){
        if(s<4.5) id+=.5;
        float fr=(s>=4.&&(abs(f.x-.5)<.018||f.x<lo.x+.03||f.x>.97-lo.x||f.y>.83))?1.:0.;
        vec3 gc= s<2.?vec3(s<.5?1.:.62):s<3.?vec3(.6,.78,.9):s<4.?mix(vec3(.3,.62,.88),vec3(.6,.86,1.),step(.5,fract(f.x*.6+f.y*.4+hw))):vec3(.05,.06,.075);
        alb=mix(alb,gc,(1.-far)*(1.-fr*.8));
        if(s>=4.&&fr<.5){ refl=.55*(1.-far); rough=.05; }
        if(S==7.){ if(hw>.86) em=vec3(.9,.5,.22)*.4; if(far<.9){ bool sh=vW.y<4.2; vec3 rd=-V; vec3 d3=vec3(abs(n.x)>.5?-rd.z:rd.x,rd.y,max(-dot(rd,n),.02)); vec3 sz=sh?vec3(4.4,3.4,5.):vec3(cs,3.6); em+=room(sh?vec2(f.x*4.4,vW.y-.2):f*cs,d3,sz,hw)*vec3(1.,.8,.62)*(hw>.8?.42:.10)*(1.-far)*(1.-fr); } }
        if(s>=5.){ float on=step(vW.y<4.2?.12:.56,hw); vec3 lc=hw>.9?vec3(.45,.75,1.):hw>.82?vec3(1.,.4,.75):vec3(1.,.64,.3);
          em=on*lc*(.35+.9*fract(hw*37.))*(.45+.55*f.y)*(1.-fr*.85)*(vW.y<4.2?1.5:.85); 
          if(s>5.5&&far<.9&&hw<.93){ bool sh=vW.y<4.2; vec3 rd=-V; vec3 d3=vec3(abs(n.x)>.5?-rd.z:rd.x,rd.y,max(-dot(rd,n),.02));
            vec2 wp=sh?vec2(f.x*4.4,vW.y-.2):f*cs; vec3 sz=sh?vec3(4.4,3.4,5.):vec3(cs,3.6); vec3 rm=sh?shopIn(vec2(wp.x,wp.y-.1),d3,hw,clamp(log2(px*150.),0.,4.))*1.5:room(wp,d3,sz,hw); 
            float bl=step(.80,fract(hw*53.))*(sh?0.:1.); rm=mix(rm,vec3(.55)*(.6+.4*step(.35,fract(vW.y*9.))),bl*step(f.y,.95)); em=mix(on*lc*rm*(sh?1.25:.85)*(1.-fr*.9),em,smoothstep(.25,.9,far)); }
          else em*=.7+.5*vn(vec2(u*3.,vW.y*2.)); }
      }
      if(s>=5.) em=mix(em,vec3(.07,.045,.04),far);
    } else if(s<2.) alb=vec3(1.);
  }
  else if(m==10.){ if(s>=4.){ float q=vn(vW.xz*vec2(3.4)+vW.y*2.7+uDist*vec2(0.,-3.4)); float q2=vn(vec2(vW.x+vW.y*1.7,a+vW.y)*5.5);
      if(q2<.33) KILL; alb*=.55+.9*q2; n=normalize(n+vec3(q-.5,q2-.4,q2-.5)*1.3); } }
  else if(m==16.){ vec4 lf=textureLod(tLeaf,vUv,clamp(log2(px*420.),0.,5.)); if(lf.a<mix(.5,.28,clamp(vD*.02,0.,1.))) KILL; alb=vC*(.55+.9*lf.r); rough=.42; }
  else if(m==17.){ vec2 h=vUv*vec2(62.,62.); h.x+=.5*mod(floor(h.y),2.); vec2 f=abs(fract(h)-.5); float w=fwidth(h.x)+fwidth(h.y); float hole=smoothstep(.40+w*.5,.40-w*.5,max(f.x,f.y)); hole=mix(hole,.62,smoothstep(.5,1.4,w)); if(ul&&w<.55&&hole>.5) KILL; alb=mix(vec3(.30,.31,.33),vec3(.012),hole); rough=mix(.4,.9,hole); refl=.2; } // 철망
  else if(m==19.){ vec2 q=vec2(atan(vN.x,vN.z)*3.2,vW.y*1.3); float b1=vn(q*vec2(2.6,1.6)+sd),b2=vn(q*vec2(7.,3.5)); float cr=smoothstep(.30,.62,b1*.65+b2*.45); alb=vC*mix(.38,1.15,cr)*(.85+.3*vn(vW.xy*9.)); n=normalize(n+vec3((b1-.5)*.9,0.,(b2-.5)*.9)*exp(-vD*.03)); rough=.95; } // 나무껍질
  else if(m==20.){ vec4 d=texture(tDecal,vUv); if(d.a<.4) KILL; alb=d.rgb/max(d.a,.4); rough=.35; if(vUv.x>.67&&vUv.y<.17&&vUv.y>.10&&s>=4.) em=lin(alb)*(s>5.?3.:1.2); else if(s>5.&&!top) em=lin(alb)*(vUv.y>.75?1.5:vUv.y>.4&&vUv.y<.5?.5:vUv.x<.67&&vUv.y<.25&&vUv.y>.13?.9:vUv.y>.25&&vUv.y<.4?.45:.03); }
  else if(m==21.){ float fo=vn(vec2(atan(vN.x,vN.z)*1.6+sd,vW.y*7.+vW.x*3.)); n=normalize(n+vec3(fo-.5,(vn(vW.zy*11.)-.5)*.7,fo-.5)*.55); alb=vC*(.80+.32*fo)*(.94+.12*vn(vW.xy*90.)); rough=.95; } // 천 주름
  else if(m==22.){ rough=.5; }
  else if(m==23.){ rough=.38; refl=.3; alb=vC*(.9+.2*vn(vW.xy*3.)); }
  else if(m==1.){ refl=1.; rough=.12; if(s>=4.&&!pl){ rough=.2; } }
  else if(m==2.){ refl=1.; rough=.03; if(s<2.) alb=vec3(s<.5?1.:.35); else if(s==3.){ float k=fract(vW.x*.55+vW.y*.7); alb=mix(vec3(.12,.2,.34),vec3(.55,.8,.95),step(.72,k)*step(k,.86)); } }
  else if(m==12.){ refl=1.5; rough=.08; }
  else if(m==7.||m==14.){ float on=m==14.?uBrake:0.; 
      em=vec3(1.,.006,.004)*(s>=5.?1.8+on*9.:s>=4.?.55+on*7.:0.); alb=mix(alb,vec3(1.,.12,.08),on*.8); if(s==3.) em=vec3(.35,.0,.0)*on; }
  if(m==14.&&ul&&vUv.x>0.){ vec2 l=vUv*2.-1.; float r1=length(l); vec2 pr=abs(fract(l*9.)-.5); float rib=.55+.9*smoothstep(.5,.05,max(pr.x,pr.y)), ring=smoothstep(.06,.0,abs(r1-.62)); bool am=vC.g>.3; alb=am?mix(vec3(1.,.93,.80),vec3(.98,.50,.06),smoothstep(.22,.34,r1))*mix(1.,.72,smoothstep(.6,1.,r1)):mix(vec3(.90,.06,.06),vec3(.62,.02,.03),smoothstep(.3,1.,r1)); alb*=mix(1.,rib,.35)*(1.-.35*ring); if(am) em*=.0; n=normalize(n+vec3((fract(l*9.)-.5)*.35,0.)); em*=rib*(.35+1.1*exp(-r1*r1*5.)); refl=.8; rough=.08; }
  if(m==18.){ vec2 q=abs(vN.y)>.6?vec2(vW.x-uCars[0].x,vW.z):abs(vN.z)>.6?vec2(vW.x-uCars[0].x,vW.y):vW.zy; q*=130.; vec2 c=floor(q); float tw=mod(c.x+c.y,4.); float k=smoothstep(1.4,.5,fwidth(q.x)+fwidth(q.y)); alb=vC*(s<4.||ani?1.:mix(.8,tw<2.?1.5:.45,k)); rough=.3; refl=.6; if(ul) n=normalize(n+(tw<2.?1.:-1.)*vec3(.05,.03,0.)*k); }
  if(m==8.){ em=vec3(1.,.97,.9)*(s>=5.?9.:s>=4.?1.6:0.); }
  else if(m==13.){ em=vec3(1.,.66,.34)*(s>=5.?12.:s>=4.?.8:0.); }
  else if(m==11.){ // 간판
      float t=texture(tSign,vUv).r; if(s<4.5&&t>.5) id+=.5;
      if(s<2.) alb=vec3(s<.5?1.:mix(.86,.25,t)); else { vec3 bg=alb; alb=mix(bg,vec3(1.),t); 
        if(s>=5.){ float fl=h11(sd)>.85?step(.2,vn(vec2(uTime*9.,sd))):1.; em=(mix(lin(bg)*1.1,lin(bg)*.7+vec3(2.2),t))*fl; if(pl) em*=.03; } } }
  else if(m==15.){ em=lin(vC)*(s>=5.?7.:s>=4.?4.:.25); } // 네온 띠
  if(s<1.) alb=vec3(1.);
  if(S==5.&&(m==6.||m==3.||m==4.||m==5.||m==10.)){ vec2 tq=m==6.?vec2(abs(vN.x)>.5?a:vW.x,vW.y):vec2(vW.x,a); alb*=.87+.24*h21(floor(tq*(m==3.?9.:5.))); if(m==6.) alb*=.92; }
  if(G==12.){ if(m==3.&&max(alb.r,alb.b)<.6) alb=vec3(.66,.68,.76); alb=mix(alb,vec3(1.),.14); }
  if(toon&&m==3.&&max(alb.r,alb.b)<.6) alb=vec3(.42,.46,.60);
  if(pop&&m==3.&&max(alb.r,alb.b)<.6) alb=vec3(.56,.50,.74);
  if(S<4.5&&S>2.5&&m==5.) alb=mod(floor(a/8.),2.)<.5?vec3(.30,.70,.28):vec3(.38,.78,.32);
  if(pl) id+=40.;

  float dl=max(dot(n,SD),0.); 
  // 차 아래 그림자
  float ao=1.; vec3 cl=vec3(0.);
  if(m>=3.&&m<=5.){
    for(int i=0;i<9;i++){ vec4 c=uCars[i]; if(c.z<.1) continue;
      vec2 q=vW.xz-c.xy; vec2 b=abs(q)-vec2(.82,c.z-.12); float d=length(max(b,0.));
      ao*=1.-(ul?.93*exp(-d*d*6.):.82*exp(-d*d*9.));
      if(s>=5.){ float bk=q.y*c.w-c.z; // 차 뒤쪽이 양수
        cl+=vec3(1.,.05,.03)*exp(-q.x*q.x*.5)*step(0.,bk)*exp(-max(bk,0.)*.55)*(i==0?.35+uBrake*1.6:.6);
        float fr=-q.y*c.w-c.z; if(i>0&&fr>0.) cl+=vec3(.9,.95,1.1)*exp(-q.x*q.x/((1.+fr*.18)*(1.+fr*.18)))*1.3/(1.+fr*.18); }
    }
  }
  vec3 col, R0=reflect(-V,n);
  if(top){
    vec3 A=lin(alb), Nn=normalize(vN); if(dot(Nn,V)<0.) Nn=-Nn; float cc=0.,spk=1.; vec3 F0=vec3(.04); float wet=0.,pd=0.; bool gd=m>=3.&&m<=5.;
    if(m==12.){ metal=1.; F0=A*.9; rough=.16; } else if(m==9.) rough=.55; else if(m==11.){ rough=.3; } else if(m==0.&&!pl) rough=.62;
    if(m==23.){ metal=.55; F0=mix(vec3(.04),A,.6)+.12; } if(m==0.&&!pl&&abs(sd-1.)>.5||m==11.) A=mix(A,vec3(dot(A,vec3(.33))),m==11.?.42:.34)*(m==11.?.66:.80);
    if(m==1.){ cc=1.; rough=.42; if(pl) A=A.r>A.g*3.?vec3(.150,.0042,.0016):A*.55; else A=mix(vec3(dot(A,vec3(.33))),A,.72)*.75; A*=1.+(h21(floor((vW.xy+vW.zz)*420.))-.5)*.2*exp(-vD*.10); }
    if(m==2.){ A=vec3(.006,.008,.010); cc=1.; } if(m==14.||m==7.||m==18.) cc=1.; if(m==14.&&vUv.x>0.) A*=.8;
    if(pl&&(m==1.||m==2.)&&vD<16.){ // 차체에 맺힌 빗방울
      vec3 lp=vW-vec3(uCars[0].x,0.,0.); vec3 an=abs(Nn); vec2 w2=an.y>.55?lp.xz:an.z>an.x?lp.xy:lp.zy; vec3 dn=vec3(0.); float fd=smoothstep(16.,7.,vD)*(an.y>.55?1.:.65);
      for(int i=0;i<2;i++){ float sc=i==0?30.:62.; vec2 g=w2*sc+float(i)*7.3, c=floor(g); float h=h21(c+3.1); vec2 o=fract(g)-.5-(vec2(h21(c+1.7),h21(c+9.2))-.5)*.5; float rr=.12+.24*h, l=length(o); if(h>(i==0?.72:.62)&&l<rr){ vec2 k=o/rr; dn+=an.y>.55?vec3(k.x,0.,k.y):an.z>an.x?vec3(k,0.):vec3(0.,k.y,k.x); spk*=1.-.12*smoothstep(.5,1.,l/rr); } }
      fd*=1.-smoothstep(.10,.30,fwidth(w2.x+w2.y)*30.); n=normalize(n+dn*.34*fd); spk=mix(1.,spk,fd); }
    if(gd){ float big=fbm(vec2(vW.x*.30,a*.07)+3.), fa=exp(-vD*.03); wet=smoothstep(.34,.60,big+.03); pd=smoothstep(.60,.655,big+(vn(vec2(vW.x,a)*2.6)-.5)*.05); float lx=abs(mod(abs(vW.x),3.5)-1.75); if(rd) wet*=1.-.45*exp(-(lx-.75)*(lx-.75)*10.);
      if(m!=3.){ pd*=.55; } if(m==5.){ pd=0.; wet*=.4; A*=.8; }
      vec2 ap=vec2(vW.x,a); if(rd){ float st=vn(ap*58.),s2=vn(ap*121.+3.); A=mix(A,A*(.55+.95*st*s2*1.9),fa); A+=vec3(.05,.048,.044)*step(.74,vn(ap*83.))*fa; vec2 mh=vec2(vW.x-(h11(floor(a/46.))>.5?3.4:-.9),mod(a,46.)-20.); float ml=length(mh); if(ml<.36){ A=vec3(.075,.07,.066)*(1.+.7*step(.5,fract(mh.x*11.))*step(.5,fract(mh.y*11.)))*smoothstep(.0,.03,abs(ml-.31)); rough=.35; metal=.5; F0=vec3(.3); }
        n=normalize(vec3((vn(ap*58.+vec2(.4,0.))-st),1.,(vn(ap*58.+vec2(0.,.4))-st))*vec3(.9*fa*(1.-pd),1.,.9*fa*(1.-pd))); }
      A*=mix(1.,.50,max(wet,pd)); rough=mix(rough,mix(.42,.05,pd),wet); }
    if(m==4.&&vW.y<.3){ vec2 g=vec2(vW.x*5.,a*2.5); g.x+=.0; g.y+=.5*mod(floor(g.x),2.); vec2 f=fract(g); float e=min(min(f.x,1.-f.x)/5.,min(f.y,1.-f.y)/2.5); float k=exp(-vD*.045); A*=1.-.55*smoothstep(.010,.002,e)*k; A*=mix(vec3(1.),mix(vec3(.82,.70,.62),vec3(.96,.95,.93),h21(floor(g))),k); A*=.62; }
    float NV=max(dot(n,V),.02); float dl2=dot(n,SD); vec3 LS=vec3(8.7,7.35,5.6); vec3 amb=max(envR(n,6.4),vec3(.12,.14,.17))*1.80; float sh=0.; float nd=max(dl2,0.);
    if(dl2>0.||m==16.||m==10.) sh=shadow11(vW,Nn*sign(dot(Nn,SD)+1e-4),uLite>.5?4:pl?20:11)*sunK;
    if(m==10.||m==16.){ A=mix(vec3(dot(A,vec3(.3,.6,.1))),A,.74)*vec3(.90,.80,.86); float w=.35; nd=clamp((dl2+w)/(1.+w),0.,1.); float tr=spow(max(dot(-V,SD),0.),3.)*.6+max(-dl2,0.)*.38; col=A*(LS*(nd*vec3(1.)+tr*vec3(1.0,.98,.40))*sh+amb*1.15); F0=vec3(.03); cav=.7; }
    else if(gd) { amb=mix(amb,vec3(dot(amb,vec3(.33)))*vec3(1.02,1.,.98),.62); col=A*(LS*nd*sh*mix(1.,.55,1.-ao)+amb*ao*cav); }
    else if(m==22.){ vec3 w=vec3(.42,.20,.14); vec3 nw=clamp((vec3(dl2)+w)/(1.+w),0.,1.); col=A*(LS*nw*nw*max(sh,step(dl2,0.)*.3)+amb*ao); }
    else if(cc>0.) amb=pl?mix(amb,vec3(dot(amb,vec3(.33))),.7)*vec3(1.45,1.25,1.15):amb*.62; col=A*(1.-metal)*(LS*nd*sh*mix(1.,.55,1.-ao)+amb*ao*cav);
    vec3 H=normalize(V+SD); float NH=max(dot(n,H),0.),VH=max(dot(V,H),0.); vec3 F=F0+(1.-F0)*spow(1.-VH,5.); 
    col+=LS*min(ggx(NH,max(rough,.09)),40.)*F*.25*nd*sh/max(NV,.25)*(gd?.5:1.);
    vec3 R=reflect(-V,n); vec3 Fe=F0+(max(vec3(1.-rough),F0)-F0)*spow(1.-NV,5.);
    if(!gd&&m!=10.) col+=envR(R,rough*7.)*Fe*ao*cav*(m==6.&&refl<.5?.5:1.);
    if(refl>1.5&&m==6.) col+=(refl-1.5)*2.*envR(R,.7)*(.30+.70*spow(1.-NV,5.))*vec3(.86,.95,1.); else if(refl>.5&&m==6.) col+=envR(R,.8)*(.10+.9*spow(1.-NV,5.))*.85;
    if(cc>0.){ vec3 nc=n; float nv=max(dot(nc,V),.02), fc=.045+.955*spow(1.-nv,5.); vec3 rc2=reflect(-V,nc); vec3 er=envR(rc2,.4); if(pl) er=mix(er,vec3(dot(er,vec3(.3,.59,.11))),.45); col=col*(1.-fc)*spk+er*(fc*(pl?.48:m==2.?2.2:1.15)+(m==2.&&!pl?.05:.012))*ao+(m==1.?envR(reflect(-V,n),4.)*A*.25:vec3(0.)); col+=LS*min(ggx(max(dot(nc,H),0.),.055),260.)*.25*fc*sh*step(0.,dl2)*1.2; }
    if(gd){ float fr=.02+.98*spow(1.-max(V.y,0.),5.); float nz=(vn(vec2(vW.x*7.,a*2.2)+uTime*.6)-.5);
      vec3 rf; if(uReflOn>.5){ vec2 q=gl_FragCoord.xy/uRes+vec2(nz*mix(.018,.0035,pd),nz*mix(.03,.004,pd)); rf=vec3(0.); float sp=mix(.05,.0,pd); for(int i=0;i<6;i++) rf+=min(textureLod(tRefl,q+vec2((fract(float(i)*.618+h21(gl_FragCoord.yx+3.))-.5)*sp*1.3,(float(i)-2.+h21(gl_FragCoord.xy)-.5)*sp*.3),max(mix(3.2,.3,pd)-uRL,0.)).rgb,vec3(7.))/6.; } else rf=envR(R,mix(4.,1.,pd));
      col=col*mix(1.,.55,pd)+rf*mix(1.,ao,.6)*(pd*(fr*1.15+.035)+(1.-pd)*wet*fr*.55); }
    if(ug){ vec3 ng=normalize(vec3(clamp((vW.x-uCars[0].x)*.35,-.3,.3),.93,.33)); float fr=.05+.95*spow(1.-max(dot(ng,V),0.),5.); col=col*.62+envR(reflect(-V,ng),.6)*fr*1.5; }
    if(m==15.) { col=(vec3(.75)+.25*lin(vC))*(amb*.8+LS*nd*sh*.25); em=vec3(0.); if(sd>.5&&!pl) col=vec3(.34,.34,.33)*(amb+LS*nd*sh); else if(vC.g>.98&&vC.r<.2) em=vec3(.25,4.5,1.7); else if(vC.r>.9&&vC.b<.2||vC.b>.98&&vC.r<.6) em=vC.b>.98?vec3(.5,1.4,4.):vec3(3.,.75,.10); } if(m==7.||m==14.) { em*=mix(.10,.8,uBrake*float(m==14.)); } col+=em; 
    float fg=1.-exp(-max(vD-12.,0.)*.0015); vec3 vd=normalize(vW-cameraPosition); vec3 fc2=skyT(normalize(vec3(vd.x,.045,vd.z))); fc2=mix(fc2,vec3(.62,.72,.84),.45); col=mix(col,fc2,fg);
  }
  else if(ani){ // 셀 애니: 두 단계 음영, 푸른 그림자, 붓 자국
    float dt=dot(n,SD); float sh=dt>0.?shadow(vW,n,G):0.; float k=smoothstep(.06,.10,dt)*smoothstep(.35,.65,sh)*step(.55,ao); 
    vec3 al=alb; float br=fbm(vec2(vW.x+vW.y*.7,a)*.55); if(m==6.||(m>=3.&&m<=5.)){ al=mix(al,vec3(dot(al,vec3(.33))),-.18); al*=.95+.12*floor(br*5.)/4.; } if(rd&&max(alb.r,alb.b)<.6) al=vec3(.50,.52,.60)*(.96+.08*floor(br*4.)/3.);
    if(m==5.) al=mix(vec3(.38,.70,.30),vec3(.52,.80,.34),step(.5,br)); if(m==10.) al=mix(vec3(.16,.48,.28),vec3(.48,.76,.28),smoothstep(-.1,.0,n.y+(br-.5)))*1.05; if(m==2.) al=vec3(.16,.30,.46);
    if(m==4.) al=mix(alb,vec3(.86,.83,.78),.5);
    vec3 shC=vec3(.52,.58,.86), liC=vec3(1.10,1.05,.96); if(m==10.) shC=vec3(.55,.72,.85);
    if(fan){ k=smoothstep(-.10,.55,dt)*mix(.25,1.,sh)*mix(.6,1.,ao); shC=vec3(.34,.40,.62); liC=vec3(1.24,1.04,.80); al*=.80+.42*fbm(vec2(vW.x+vW.y*.8,a+vW.y*.5)*1.3); if(rd&&max(alb.r,alb.b)<.6) al*=vec3(.80,.92,1.10); }
    if(noir){ shC=vec3(.30,.20,.40); liC=vec3(1.38,.92,.62); if(rd&&max(alb.r,alb.b)<.6) al=vec3(.46,.43,.50); if(m==6.) k=max(k,.35*step(.5,-n.z)); }
    col=al*mix(shC,liC,k); if(fan) col+=vec3(.20,.62,.85)*spow(1.-max(dot(n,V),0.),3.)*(pl?.55:.30)*(m>=3.&&m<=5.?.25:1.);
    if(m==1.||m==2.||m==12.){ vec3 H=normalize(V+SD); col+=smoothstep(.0,.02,spow(max(dot(n,H),0.),m==2.?60.:90.)-.45)*.75*step(.3,sh); float fy=R0.y; if(m!=2.) col=mix(col,vec3(.72,.90,1.),.30*smoothstep(.10,.13,fy)*smoothstep(.62,.58,fy)); else col=mix(col,vec3(.80,.94,1.),.75*step(.62,fract(vW.x*.7+vW.y*.9+.2))*step(.25,fy)+.25*step(.0,fy)); col+=vec3(.9,.95,1.)*step(.80,1.-max(dot(n,V),0.))*.28; }
    if(m==6.&&refl>0.){ float g2=fract((vW.y+a*.35+vW.x*.35)*.13); vec3 ga=vec3(.26,.50,.74),gb=vec3(.66,.88,.98); if(fan){ ga=vec3(.12,.22,.42); gb=vec3(.42,.86,.92); } if(noir){ ga=vec3(.20,.13,.30); gb=vec3(1.,.62,.36); } col=mix(ga,gb,step(.55,g2))*mix(vec3(.82,.86,1.),vec3(1.),k); }
    col+=min(em,vec3(1.))*.8; col=mix(col,fan?vec3(.62,.62,.80):noir?vec3(.96,.50,.36):vec3(.66,.86,.98),smoothstep(noir?40.:60.,430.,vD)*(noir?.85:.75));
  }
  else if(s<2.5){ vec3 L=normalize(vec3(-.45,.7,.55)); float sh=.62+.38*step(0.,dot(n,L))*(.5+.5*dot(n,L)); if(n.y>.8) sh=1.;
    if(m==11.||m==7.||m==14.||m==8.) sh=1.;
    col=alb*sh*mix(1.,ao,s<.5?0.:.75); }
  else if(s<3.5){ vec3 L=normalize(vec3(-.5,.75,.42)); float d=dot(n,L); float sh=d>.05?1.:.66; if(m!=6.&&d>.8&&m==1.) sh=1.18; if(m>=3.&&m<=5.) sh=1.;
    if(ao<.6) sh*=.58; vec3 tn=mix(vec3(.72,.7,1.),vec3(1.03,1.,.95),step(.9,sh)); col=alb*sh*tn;
    if(S==5.){ float gd=.55+.55*max(d,0.); if(m>=3.&&m<=5.) gd=ao<.6?.55:1.; col=alb*gd*vec3(.92,.94,.98); if(m==1.||m==2.) col+=.16*step(.5,vn(R0.xy*3.+vec2(0.,a*.12)))*max(R0.y,0.); }
    else if(m==1.){ float sp=spow(max(dot(reflect(-L,n),V),0.),26.); col+=step(.45,sp)*.55; float rm=1.-max(dot(n,V),0.); col+=step(.72,rm)*step(0.,d)*.12; }
    col+=em; if(S==5.) col=mix(col,vec3(.66,.74,.80),smoothstep(45.,190.,vD)); else col=mix(col,vec3(.66,.9,1.),smoothstep(90.,420.,vD)*(S<3.5?.45:.75)); }
  else {
    vec3 A=lin(alb); float F=.04+.96*spow(1.-max(dot(n,V),0.),5.);
    vec3 R=reflect(-V,n);
    if(s<4.5){
      float sh=dl>0.?shadow(vW,n,S):0.;
      vec3 amb=(S<6.5?mix(vec3(.30,.30,.30),vec3(.62,.78,1.05),n.y*.5+.5):mix(vec3(.30,.19,.15),vec3(.42,.46,.66),n.y*.5+.5)*.95)*ao;
      if(ul&&uEnvOn>.5) amb=mix(amb,min(textureLod(tEnv,n,6.).rgb,vec3(2.))*1.1*ao+amb*.35,.5);
      if(ul) amb+=vec3(.5,.26,.14)*max(-n.z,0.)*.5+vec3(.24,.27,.36)*max(n.z,0.);
      col=A*(amb+LC*dl*sh);
      vec3 H=normalize(V+SD); float gl=mix(260.,18.,rough);
      col+=LC*spow(max(dot(n,H),0.),gl)*sh*(rough<.3?2.2:.05)*step(.0001,dl);
      if(m==10.&&ul) col+=A*vec3(2.4,1.7,.6)*spow(max(dot(-V,SD),0.),2.)*sh;
      if(rd&&ul){ col=mix(vec3(dot(col,vec3(.33))),col,.62); float gr=spow(max(dot(R,SD),0.),14.); col+=vec3(1.5,.75,.32)*gr*sh*(.35+.5*fbm(vec2(vW.x,a*.3)*2.))*F*3.; }
      if(refl>0.) col=mix(col,col*.55,min(refl,1.)*.35)+env(R,S,vW,a)*refl*(m==12.?.42:F*.9+(m==2.?.10:.035));
      col+=em; float fg=1.-exp(-vD*.0030); vec3 vd=normalize(vW-cameraPosition); 
      if(!ul) col=mix(col,vec3(.60,.74,.92),fg*.8); else col=mix(col,vec3(.62,.33,.27)+vec3(1.,.45,.15)*spow(max(dot(vd,SD),0.),7.)*.5,fg*.5);
    } else {
      vec3 L=night(vW,n,a)*ao+cl; col=A*L*(m==1.?.55:m==4.?.6:1.);
      if(s>5.5){ if(uEnvOn>.5) col+=A*min(textureLod(tEnv,n,6.).rgb,vec3(2.))*.26*ao; // 간판·창문 빛이 주변을 물들인다
        vec3 sn=n; float gls=m==1.||m==2.?420.:m==12.?160.:m==3.||m==4.?90.:22.; if(rd) sn=normalize(n+vec3(vn(vec2(vW.x,a)*38.)-.5,0.,vn(vec2(vW.x,a)*38.+9.)-.5)*.16*exp(-vD*.03));
        for(int i=0;i<4;i++){ float sd2=i<2?-1.:1.; float da=mod(a-(sd2<0.?16.:0.)+16.,32.)-16.; if((i&1)==1) da+=da>0.?-32.:32.; vec3 l=vec3(sd2*6.7-vW.x,6.9-vW.y,da); float d2=dot(l,l); l/=sqrt(d2);
          col+=vec3(1.,.64,.34)*spow(max(dot(sn,normalize(l+V)),0.),gls)*(gls+8.)*.045/(1.+d2*.05)*(m==1.||m==2.||m==12.?1.:.16)*ao; }
        if(m==1.) col+=A*step(.95,h21(floor((vW.xy+vW.zz)*300.)))*.07*exp(-vD*.12); }
      if(refl>0.) col+=env(R,S,vW,a)*refl*(m==12.?.42:F*(m==1.&&s>5.5?.55:1.)+(m==1.?(s>5.5?.075:.10):.06));
      if(rd||m==4.){ // 젖은 노면 반사
        float pd=smoothstep(.36,.62,fbm(vec2(vW.x*.32,a*.09)+3.)); if(m==4.) pd*=.45;
        if(rd&&uReflOn>.5){ vec2 q=gl_FragCoord.xy/uRes; float nz=(vn(vec2(vW.x*5.,a*1.6))-.5)*mix(.030,.006,pd);
          vec3 rf=vec3(0.); float sp=mix(.045,.012,pd); for(int i=0;i<NRF;i++){ float k=float(i)*10./float(NRF)-3.+(h21(gl_FragCoord.xy+fract(uTime)*37.)-.5); rf+=min(textureLod(tRefl,q+vec2(nz,k*sp*.28+nz),max(mix(2.6,1.2,pd)-uRL,0.)).rgb,vec3(5.))/float(NRF); }
          float Fr=.10+.9*spow(1.-max(V.y,0.),4.); col=col*mix(1.,.62,pd)+rf*Fr*mix(.42,1.,pd)*mix(1.,ao,.55);
        } else col+=env(R,S,vW,a)*F*.6; }
      col+=em; float fg=1.-exp(-vD*.0040); col=mix(col,vec3(.075,.050,.062),fg*.6); if(uMirror<.5&&uEnvOn>.5) col+=halo(cameraPosition,normalize(vW-cameraPosition),vD)*.38;
    }
  }
  if(rim>.02){ if(S<2.5) { if(rim>.55) id+=9.; } if(uUp>.5&&!pl) col+=uS1==11.?vec3(.55,.95,1.5)*rim*2.2:vec3(1.,.62,.28)*rim*(S>5.5?.7:S>2.5?.4:0.); }
  if(ul&&abs(sd-1.)<.1) id=32.; oC=vec4(min(max(col,0.),vec3(60.)),G); oN=vec4(oct(n),id,vD);
}`;

export const SKY_VERT = /* glsl */`
precision highp float; out vec3 vDir; uniform mat4 uIPV; uniform vec3 uCam;
void main(){ vec4 p=uIPV*vec4(position.xy,1.,1.); vDir=p.xyz/p.w-uCam; gl_Position=vec4(position.xy,.99999,1.); }`;
export const SKY_FRAG = COMMON + /* glsl */`
#define uCam0 cameraPosition
in vec3 vDir; uniform float uEnvOn; layout(location=0) out vec4 oC; layout(location=1) out vec4 oN;
void main(){ vec3 d=normalize(vDir); if(uMirror>.5) d.y=-d.y;
  float hg=90.*clamp((440.-uWave)/70.,0.,1.)*(.9+.2*vn(d.xz*7.)); float s=uWave<=0.||d.z<0.&&uWave*max(d.y,0.)<-d.z*hg?uS1:uS0; float e; // 경계면은 높이 90m의 문: 가까워질수록 하늘을 크게 덮는다
  vec3 c=sky(vec3(d.x,max(d.y,.001),d.z),s,e); if(d.y<.001&&uMirror<.5) e=4.;
  if(s==8.&&uMirror<.5&&uEnvOn>.5) c+=halo(uCam0,d,900.)*.55;
  oC=vec4(c,s); oN=vec4(0.,0.,20.+e,900.); }`;

export const DEPTH_VERT = /* glsl */`
precision highp float; in vec4 aM; uniform float uShadowS; out vec2 vUv; flat out float vK; ${GEO}
void main(){ gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); vUv=uv; vK=aM.x;
  if(!vis(uShadowS,aM)||(aM.x>2.5&&aM.x<5.5)) gl_Position=vec4(0.,0.,2.,1.); }`;
export const DEPTH_FRAG = `precision highp float; in vec2 vUv; flat in float vK; uniform sampler2D tLeaf; out vec4 o; void main(){ if(vK>15.5&&vK<16.5&&textureLod(tLeaf,vUv,1.).a<.45) discard; o=vec4(1.); }`;

export const QUAD_VERT = `precision highp float; out vec2 q; void main(){ q=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
export const BRIGHT = /* glsl */`precision highp float; in vec2 q; out vec4 o; uniform sampler2D t; uniform vec2 d;
void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec4 a=texture(t,q+(vec2(i&1,i>>1)-.5)*d*2.); if(a.a>5.6&&(a.a<8.5||a.a>10.5&&a.a<11.5)){ vec3 k=min(a.rgb,vec3(14.)); c+=k*smoothstep(.9,2.2,max(k.r,max(k.g,k.b))); } } if(any(isnan(c))) c=vec3(0.); o=vec4(c*.25,1.); }`;
export const BLUR = /* glsl */`precision highp float; in vec2 q; out vec4 o; uniform sampler2D t; uniform vec2 d;
void main(){ vec3 c=texture(t,q).rgb*.227; c+=(texture(t,q+d*1.385).rgb+texture(t,q-d*1.385).rgb)*.316; c+=(texture(t,q+d*3.231).rgb+texture(t,q-d*3.231).rgb)*.0703; o=vec4(c,1.); }`;

export const FINAL = /* glsl */`
precision highp float; in vec2 q; out vec4 o;
uniform sampler2D tC,tN,tB1,tB2; uniform vec2 uRes,uVP; uniform float uTime,uK,uSpeed,uHit,uGlitch,uBoost,uRing,uShadowOn,uShadowS; uniform vec3 uSunS,uCam,uFwd; uniform mat4 uIPV,uShadowM; uniform sampler2D tShadow; uniform vec4 uPlume[9],uFire; uniform vec2 uEye,uRush; /* uRush: x 빛의 파도가 지나간 뒤 흐른 시간(초), y 버틸수록 차오르는 기운 0~1 */ uniform vec4 uZone; // 제로의 영역: x 들어와 있는 정도, y 들어온 뒤 흐른 시간(초), z 번쩍임 세기, w 빨려드는 세기
${NOISE}
vec3 un(vec2 e){ vec3 n=vec3(e,1.-abs(e.x)-abs(e.y)); if(n.z<0.) n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.); return normalize(n); }
// 깊이·법선·재질 번호 차이로 외곽선을 찾는다
float edge(vec2 p,float w){
  vec2 d=w/uRes; vec4 c=texture(tN,p),a=texture(tN,p+vec2(d.x,0.)),b=texture(tN,p-vec2(d.x,0.)),e=texture(tN,p+vec2(0.,d.y)),f=texture(tN,p-vec2(0.,d.y));
  float ic=1./c.w; float z=max(abs(1./a.w+1./b.w-2.*ic),abs(1./e.w+1./f.w-2.*ic))*c.w;
  vec3 n=un(c.xy); float nd=0.; if(c.w<140.) nd=max(max(1.-dot(n,un(a.xy)),1.-dot(n,un(b.xy))),max(1.-dot(n,un(e.xy)),1.-dot(n,un(f.xy))));
  float i=max(max(abs(a.z-c.z),abs(b.z-c.z)),max(abs(e.z-c.z),abs(f.z-c.z)));
  return max(max(smoothstep(.10,.22,z),smoothstep(.32,.6,nd)),smoothstep(.2,.4,i)*smoothstep(330.,120.,min(c.w,min(a.w,min(b.w,min(e.w,f.w)))) * step(c.z,19.5)));
}
float hatch(vec2 p,float ang,float sp,float b){ float c=cos(ang),s=sin(ang); vec2 r=vec2(c*p.x+s*p.y,-s*p.x+c*p.y);
  float x=r.x/sp+vn(r*vec2(.02,.012)/uK*1.+b)*1.6; float l=abs(fract(x)-.5)*2.; return smoothstep(.62,.95,l)*(.45+.55*vn(vec2(floor(x)*7.3,r.y*.035/uK)+b)); }
float bayer(vec2 c){ ivec2 i=ivec2(c)&3; int k=i.x+i.y*4; const float b[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.); return (b[k]+.5)/16.-.5; }
// AgX 톤매핑: 밝은 색이 자연스럽게 하얘진다
vec3 agx(vec3 v){ v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v;
  v=(clamp(log2(max(v,1e-6)),-12.47393,4.026069)+12.47393)/16.499999; vec3 a=v*v,b=a*a; v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
  float l=dot(v,vec3(.2126,.7152,.0722)); v=spow(max(v,0.),vec3(1.62)); l=spow(max(l,0.),1.62); v=l+1.30*(v-l);
  return clamp(mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v,0.,1.); }
float erfa(float x){ x=clamp(1.2025*x,-5.,5.); float a=exp(x),b=exp(-x); return (a-b)/(a+b); }
// 배기 불꽃: 관 두 개에서 뒤로 뻗는 축과 시선 사이의 거리로 밝기를 정한다
vec3 flameAt(vec3 o,vec3 d,float T){ vec3 sum=vec3(0.); float L=.16+.62*uFire.w; for(int i=0;i<2;i++){ vec3 A=uFire.xyz+vec3((float(i)*2.-1.)*.235,0.,0.); float fl=.8+.4*vn(vec2(uTime*31.,float(i)*7.)); float l=L*fl; vec3 q=o-A; float b=d.z,d0=dot(d,q),den=max(1.-b*b,1e-3); float z=clamp((q.z-b*d0)/den,0.,l); vec3 P=A+vec3(0.,0.,z); float t=dot(P-o,d); if(t>T+.05) continue;
    float r=length(o+d*t-P); if(r>1.2) continue; float k=clamp(z/l,0.,1.), n=vn(vec2(z*16.-uTime*46.,float(i)*5.+r*18.)); float w=.040*(1.+k*.5)*(.65+.7*n); float f=exp(-r*r/(w*w))*(1.-k)*(.6+.8*n); float c=exp(-r*r/(w*w*.22))*spow(1.-k,2.2)*(.7+.5*sin(z*62.));
    sum+=vec3(2.6,.72,.13)*f+vec3(.55,1.1,3.2)*c*1.3+vec3(1.,.36,.10)*exp(-r*7.)*.10; } return sum*min(uFire.w*3.,1.); }
// 물보라: 타원체 안개를 시선이 지나는 길이만큼 적분한다
float plume(vec3 o,vec3 d,float T,vec4 c,out vec3 at){ vec3 k=vec3(.95,1.7,.36); vec3 q=(o-c.xyz)*k,e=d*k; float a=length(e); e/=a; float tm=-dot(q,e); vec3 n=q+e*tm; at=o+d*(tm/a); float I=erfa(T*a-tm)-erfa(-tm); return exp(-dot(n,n))*I*.886/a*c.w; }
const vec3 POP[12]=vec3[12](vec3(1.,.99,.95),vec3(.06,.05,.09),vec3(1.,.87,.05),vec3(.93,.08,.14),vec3(.05,.62,.95),vec3(.45,.86,1.),vec3(1.,.45,.62),vec3(.45,.32,.85),vec3(.12,.72,.35),vec3(1.,.52,.10),vec3(1.,.84,.66),vec3(.74,.70,.93));
float dots(vec2 p,float ang,float sp,float amt){ float c=cos(ang),s=sin(ang); vec2 g=fract(vec2(c*p.x+s*p.y,-s*p.x+c*p.y)/sp)-.5; float r=sqrt(clamp(amt,0.,1.))*.62; float w=1.1/sp; return smoothstep(r+w,r-w,length(g)); }
// 계단 현상 줄이기: 밝기 경계의 방향을 찾아 그 방향으로만 섞는다
float lm(vec3 c){ return dot(c/(1.+max(c.r,max(c.g,c.b))),vec3(.3,.59,.11)); }
vec3 smoothEdge(vec2 u,vec3 c){ vec2 d=1./uRes; float M=lm(c),a=lm(texture(tC,u+vec2(-.5,-.5)*d).rgb),b=lm(texture(tC,u+vec2(.5,-.5)*d).rgb),e=lm(texture(tC,u+vec2(-.5,.5)*d).rgb),f=lm(texture(tC,u+vec2(.5,.5)*d).rgb);
  float lo=min(M,min(min(a,b),min(e,f))),hi=max(M,max(max(a,b),max(e,f))); if(hi-lo<max(.02,hi*.10)) return c;
  vec2 g=vec2(-((a+b)-(e+f)),(a+e)-(b+f)); float k=1./(min(abs(g.x),abs(g.y))+max((a+b+e+f)*.03125,.0078)); g=clamp(g*k,-6.,6.)*d;
  vec3 A=min(texture(tC,u-g*.1667).rgb,vec3(20.))*.5+min(texture(tC,u+g*.1667).rgb,vec3(20.))*.5, B=A*.5+(min(texture(tC,u-g*.5).rgb,vec3(20.))+min(texture(tC,u+g*.5).rgb,vec3(20.)))*.25; float l=lm(B); return l<lo||l>hi?A:B; }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec2 uv=q; if(uHit>0.) uv+=(vec2(vn(vec2(uTime*31.,1.)),vn(vec2(uTime*27.,5.)))-.5)*.03*uHit;
  if(uGlitch>.01){ float bk=h21(vec2(floor(uv.y*26.),floor(uTime*24.))); uv.x+=(bk-.5)*step(.55,bk)*.22*uGlitch; }
  if(uZone.x>.001&&uZone.y<2.5){ vec2 z=uv-uVP; float zr=length(z*vec2(uRes.x/uRes.y,1.)), d=zr-uZone.y*.95; uv-=z*exp(-d*d*90.)*.16*exp(-uZone.y*1.3)*uZone.z; } // 공간이 물결처럼 밀려난다
  float zk=uZone.x*uZone.w, ze=0.;
  if(uZone.x>.001){ vec2 z=uv-uVP; ze=length(z*vec2(1.75,1.2)); uv-=z*zk*.20*smoothstep(.42,1.25,ze); } // 가장자리일수록 바깥으로 길게 늘어난다
  vec2 p=uv*uRes; vec4 C=texture(tC,uv); 
#ifdef FIX
  const float s=FIX;
#else
  float s=floor(C.a+.5);
#endif
   vec4 N=texture(tN,uv); vec3 col;
  vec2 vp=uv-uVP; float asp=uRes.x/uRes.y; vec2 vq=vec2(vp.x*asp,vp.y); float rad=length(vq); float an=atan(vq.y,vq.x);
  bool pl=N.z>35.;
  if(s==12.){ // 수채화: 번진 물감, 종이결, 마르며 진해진 가장자리
    vec2 g=p/uK; vec2 w=(vec2(vn(g*.035),vn(g*.035+50.))-.5)*9.*uK/uRes; vec3 a=texture(tC,uv+w).rgb,b=a; for(int i=0;i<5;i++){ float t=float(i)*1.2566; b+=texture(tC,uv+w+vec2(cos(t),sin(t))*6.*uK/uRes).rgb; } b/=6.;
    vec3 k=mix(a,b,.6); float lum=dot(k,vec3(.3,.59,.11)); k=clamp(mix(vec3(lum),k,1.55),0.,1.); float gr=vn(g*1.1)*.6+h21(floor(g*.9))*.4, pool=fbm(g*.016+3.); vec3 paper=vec3(.99,.98,.95)-.03*vn(g*.8);
    float den=clamp(.42+(1.-lum)*.75+(pool-.5)*1.1,.12,1.); col=paper*mix(vec3(1.),k,den); col*=1.-min(length(a-b)*.9,.30); col*=.94+.10*gr; col=mix(col,col*col,.22*smoothstep(.45,.75,pool));
    float ln=edge(uv+w*.7,(pl?.9:.7)*uK)*smoothstep(.25,.6,vn(g*.06+9.)*.7+gr*.5); col=mix(col,vec3(.22,.22,.36),ln*(pl?.7:.5));
    float bo=min(min(q.x,1.-q.x)*asp,min(q.y,1.-q.y)); col=mix(paper,col,smoothstep(0.,.035,bo+(pool-.5)*.07)); float sl=smoothstep(.95,.99,vn(vec2(an*24.,floor(uTime*10.)*7.)))*smoothstep(.36,.62,rad)*uSpeed; if(!pl) col=mix(col,paper,sl*.6);
  } else if(s==13.){ // 카툰: 굵은 검은 선과 쨍한 색
    col=C.rgb; float l=dot(col,vec3(.3,.59,.11)); col=clamp(mix(vec3(l),col,1.42)*1.06,0.,1.); float fd=smoothstep(300.,30.,N.w); float e=edge(uv,(pl?2.3:mix(.8,1.9,fd))*uK); col=mix(col,vec3(.07,.05,.12),e*mix(.55,1.,fd));
    float sl=step(.90,vn(vec2(an*30.,floor(uTime*10.)*7.)))*step(.50,rad)*step(.05,uSpeed); if(!pl) col=mix(col,vec3(1.),sl*.6);
  } else if(s==14.){ // 판타지 일러스트: 네 방향 중 가장 고른 쪽 색을 골라 붓자국을 만든다
    vec2 g=p/uK; float ta=vn(g*.02)*6.28, R=(pl?2.0:4.2)*uK*mix(1.,.55,smoothstep(40.,300.,N.w)); vec2 ax=vec2(cos(ta),sin(ta))*R/uRes, ay=vec2(-sin(ta),cos(ta))*R/uRes*vec2(1.,1.); float bv=1e9; col=C.rgb;
    for(int i=0;i<4;i++){ vec2 d1=(i&1)==0?ax:-ax,d2=(i>>1)==0?ay:-ay; vec3 a=texture(tC,uv+d1*.5+d2*.1).rgb,b=texture(tC,uv+d2*.6+d1*.2).rgb,c=texture(tC,uv+d1+d2).rgb, mn=(C.rgb+a+b+c)*.25; vec3 v=abs(a-mn)+abs(b-mn)+abs(c-mn)+abs(C.rgb-mn); float vv=v.r+v.g+v.b; if(vv<bv){ bv=vv; col=mn; } }
    vec3 gl=vec3(0.); for(int i=0;i<6;i++){ float t=float(i)*1.0472+.4; gl+=max(texture(tC,uv+vec2(cos(t),sin(t))*11.*uK/uRes).rgb-.70,0.); } col+=gl/6.*vec3(.75,.85,1.);
    float e=edge(uv,.75*uK)*smoothstep(200.,20.,N.w); col=mix(col,col*col*vec3(.42,.36,.60),e*(pl?.75:.5)); float l=dot(col,vec3(.3,.59,.11)); col=clamp(mix(vec3(l),col,1.16),0.,1.); col*=mix(vec3(.80,.94,1.14),vec3(1.10,1.02,.90),smoothstep(.12,.72,l)); col=min(col,1.); col=mix(col,col*col*(3.-2.*col),.55);
    col*=.95+.10*vn(vec2(dot(g,vec2(.8,.6))*.10,dot(g,vec2(-.6,.8))*.55)); vec2 mg=vec2(uv.x*asp,uv.y-uTime*.03)*9.; vec2 mi=floor(mg); float mh=h21(mi); vec2 mo=fract(mg)-.5-(vec2(h21(mi+4.),h21(mi+8.))-.5)*.6; if(mh>.80&&!pl) col+=vec3(.45,.95,1.)*exp(-dot(mo,mo)*420.)*(.5+.5*sin(uTime*3.+mh*90.))*.9; // 떠다니는 빛가루
    float sl=smoothstep(.93,.98,vn(vec2(an*26.,floor(uTime*12.)*7.)))*smoothstep(.36,.62,rad)*uSpeed; if(!pl) col=mix(col,vec3(.70,.95,1.),sl*.55); vec2 v=q-.5; col*=1.-dot(v,v)*.75;
  } else if(s==15.){ // 크라임 포스터: 몇 겹으로 나눈 명암과 가는 먹선
    vec2 g=p/uK; col=C.rgb; float l=max(dot(col,vec3(.3,.59,.11)),.02); float lq=(floor(l*6.+(vn(g*.10)-.5)*(N.z>2.8&&N.z<5.?.0:.30)+.5))/6.; col*=mix(1.,clamp(lq/l,.35,1.8),.78); col=mix(vec3(dot(col,vec3(.3,.59,.11))),col,1.18); col=mix(col,col*col*(3.-2.*clamp(col,0.,1.)),.6);
    float fd=smoothstep(260.,25.,N.w), e=edge(uv,(pl?1.35:1.05)*uK); col=mix(col,vec3(.08,.03,.10),e*mix(.25,.94,fd)); col+=(h21(floor(g*1.2))-.5)*.035;
    float sl=smoothstep(.94,.98,vn(vec2(an*30.,floor(uTime*12.)*7.)))*smoothstep(.38,.64,rad)*uSpeed; if(!pl) col=mix(col,vec3(1.,.90,.70),sl*.6); vec2 v=q-.5; col*=1.-dot(v,v)*.55;
  } else if(s<2.5){
    float b=floor(uTime*(s<.5?7.:5.)); vec2 g=p/uK;
    float amp=(s<.5?5.5:s<1.5?2.4:1.6)*uK*(pl?.62:1.);
    vec2 w=vec2(vn(g*.028+b*3.1),vn(g*.028+b*5.7+40.))-.5, w2=vec2(vn(g*.11+b*7.),vn(g*.11+b*9.+20.))-.5;
    vec2 off=(w*2.+w2*.35)*amp/uRes;
    float gr=vn(g*1.35)*.6+h21(floor(g*1.1))*.4; // 종이결
    vec3 paper=vec3(.985,.972,.94)-.035*vn(g*.9)-.02*fbm(g*.012);
    float e1=edge(uv+off,(s<.5?1.25:.95)*uK), e2=0.;
    if(s<1.5){ vec2 v=vec2(vn(g*.02+b*2.3+70.),vn(g*.02+b*4.1+90.))-.5; e2=edge(uv+v*amp*2.6/uRes,.8*uK)*(s<.5?.55:.35); }
    float ln=max(e1,e2)*(.62+.38*smoothstep(.15,.5,gr))*(.72+.4*vn(g*.05+3.));
    vec4 K=texture(tC,uv+off*.8); float lum=dot(K.rgb,vec3(.3,.59,.11));
    vec3 ink=vec3(.17,.17,.20);
    if(s<.5){ col=paper; if(pl){ float h=hatch(p,.9,8.*uK,b*.37); col=mix(col,ink,h*.42*step(.2,gr)); } col=mix(col,ink,clamp(ln*1.05,0.,.95)); }
    else if(s<1.5){ float t=0.; float hb=b*.21;
      t=max(t,hatch(p,.8,6.5*uK,hb)*smoothstep(.93,.62,lum)); t=max(t,hatch(p,2.2,6.*uK,hb+4.)*smoothstep(.66,.38,lum)); t=max(t,hatch(p,1.5,4.5*uK,hb+8.)*smoothstep(.45,.15,lum));
      if(pl) t=max(t,hatch(p,.35,5.*uK,hb)*.75);
      col=mix(paper*mix(1.,.9,smoothstep(.9,.3,lum)),ink,t*.62*smoothstep(.12,.45,gr)); col=mix(col,ink,clamp(ln,0.,.95)); }
    else { float hb=b*.13; vec3 k=K.rgb; float sat=max(k.r,max(k.g,k.b))-min(k.r,min(k.g,k.b));
      float t=.62+.42*hatch(p,.75,5.2*uK,hb); t*=.72+.42*smoothstep(.2,.6,gr); t=clamp(t+.12*(1.-lum),0.,1.);
      vec3 pc=k*(.96+.08*vn(g*.03)); pc=mix(vec3(dot(pc,vec3(.33))),pc,1.25);
      col=mix(paper,pc,clamp(t*(.45+sat+1.-lum),0.,.96)); col*=1.-.25*hatch(p,2.3,5.*uK,hb+5.)*smoothstep(.55,.25,lum);
      col=mix(col,vec3(.22,.15,.14),clamp(ln*.95,0.,.9)); }
    float sl=smoothstep(.965,.99,vn(vec2(an*26.,floor(uTime*12.)*7.)))*smoothstep(.34,.62,rad)*uSpeed; if(!pl) col=mix(col,ink,sl*.5);
  } else if(s==9.){ // 팝아트: 굵은 잉크선, 몇 가지 원색, 망점
    vec3 k=texture(tC,uv).rgb; float lum=dot(k,vec3(.3,.59,.11)); float mx=max(k.r,max(k.g,k.b)); vec3 kk=k/max(mx,.05)*mix(mx,1.,.45); float bd=9.; vec3 a=kk,b2=kk; float sat=mx-min(k.r,min(k.g,k.b));
    for(int i=0;i<12;i++){ vec3 e=(kk-POP[i])*vec3(.9,1.1,.8); float dd=dot(e,e); if(dd<bd){ bd=dd; a=POP[i]; } }
    bool sk=N.z>19.&&N.z<30.; float dsp=(pl?6.5:8.5)*uK; float sd=smoothstep(.62,.28,mx)*.55; if(sk) sd=smoothstep(.62,.12,uv.y-uVP.y+.30)*.0+smoothstep(.0,.5,abs(uv.y-uVP.y-.30))*.42;
    vec3 dk=sk?vec3(1.):a*a*vec3(.62,.50,.78); if(a==POP[0]) { dk=vec3(.45,.86,1.); sd=max(sd,.30*smoothstep(1.,.80,lum)); if(sk) sd=.0; } if(a==POP[2]&&!sk) dk=vec3(1.,.45,.12);
    col=mix(a,dk,dots(p,.5,dsp,sd)); 
    vec2 mis=vec2(1.8,-1.2)*uK/uRes; float e1=edge(uv+mis,(pl?1.5:1.25)*uK); float e0=edge(uv+mis+vec2(1.3)*uK/uRes,1.1*uK); float fd=smoothstep(260.,60.,N.w); col=mix(col,vec3(.05,.04,.08),clamp(max(e1,e0*.8)*mix(.35,1.,fd),0.,1.));
    float ry=step(.5,fract(an*4.4563+.13)); if(sk&&rad<.9&&a!=POP[0]) col=mix(col,vec3(1.,.87,.05),ry*step(vn(vec2(an*3.,2.))*.12+.16,rad)*0.);
    float sl=smoothstep(.90,.95,vn(vec2(an*46.,floor(uTime*8.)*7.)))*smoothstep(.55,.85,rad)*step(.05,uSpeed); if(!pl) col=mix(col,vec3(1.),sl*.7); // 속도선은 가늘고 희게: 검고 굵으면 가운데만 남고 화면이 깜빡인다
    col*=.985+.03*vn(p/uK*.9);
  } else if(s==10.){ // 애니: 가늘고 색이 있는 선, 햇빛 번짐
    col=C.rgb; vec3 g=vec3(0.); for(int i=0;i<8;i++){ float t=float(i)*2.4; g+=max(texture(tC,uv+vec2(cos(t),sin(t))*sqrt(float(i)+.7)*7.*uK/uRes).rgb-.72,0.); } col+=g/8.*.55*vec3(1.,.97,.9);
    float e=edge(uv,(pl?.85:.7)*uK)*smoothstep(260.,30.,N.w); vec3 li=col*col*vec3(.30,.26,.42); col=mix(col,li,e*(pl?.92:.72));
    float l=dot(col,vec3(.3,.59,.11)); col=mix(vec3(l),col,1.14); col=mix(col,1.-(1.-col)*(1.-vec3(.30,.22,.10)),smoothstep(.2,1.1,uv.y)*.35*(1.-uv.x));
    float sl=smoothstep(.93,.97,vn(vec2(an*34.,floor(uTime*14.)*7.)))*smoothstep(.36,.62,rad)*uSpeed; if(!pl) col=mix(col,vec3(1.),sl*.75);
  } else if(s<5.5){ // 초기 3D: 큰 점으로 묶고 색 수를 줄인다
    float cell=max(1.,floor(min(uRes.x,uRes.y*.72)/290.+.5)); vec2 c=floor(p/cell), pc=(c+.5)*cell; float o4=cell*.25;
    vec3 k=vec3(0.); for(int i=0;i<4;i++){ vec2 u2=(pc+(vec2(i&1,i>>1)*2.-1.)*o4)/uRes; k+=texture(tC,u2).rgb; } k*=.25;
    k=mix(vec3(dot(k,vec3(.33))),k,.92); col=floor(k*24.+bayer(c)+.5)/24.;
    vec2 f=fract(p/cell); if(cell>2.5){ float gl=max(step(1.-1.01/cell,f.x),step(f.y,1.01/cell)); col*=1.-gl*.08; }
  } else {
    float zf=1.-smoothstep(.42,.60,ze*min(zk*1.4,1.)); col=s>5.5&&zf>0.?smoothEdge(uv,C.rgb):C.rgb; // zf: 길게 흐려지는 가장자리는 잔손질을 건너뛴다
    if(s>6.5&&N.w<90.&&zf>0.){ // 틈새 음영: 평면에서는 0이 되는 역깊이 비교
      float ic=1./N.w, oc=0.; float rr=min(.42/N.w*uRes.y,.09*uRes.y); float ja=h21(p)*3.14;
      for(int i=0;i<NAO;i++){ float t=ja+float(i)*2.4; vec2 d=vec2(cos(t),sin(t))*rr*sqrt((float(i)+.6)/float(NAO))/uRes; float z1=texture(tN,uv+d).w,z2=texture(tN,uv-d).w; float k=((1./z1+1./z2)*.5-ic)*N.w; oc+=clamp(k*26.-.05,0.,1.)*smoothstep(.22,.06,k); }
      col*=1.-.62*zf*oc/float(NAO); }
    // 최고 단계의 블러는 실제 카메라처럼 가까운 것만 흐른다
    if(!pl){ bool tp=s>6.5; float bl=tp?min(uSpeed*.72/N.w,.062)*smoothstep(.0,.12,rad):(s>7.5?.05:s>6.5?.07:.035)*uSpeed*smoothstep(.04,.75,rad); if(tp&&N.z>31.) bl*=.2; if(s>10.5) bl+=zk*.17*smoothstep(.26,.95,ze); int bn=tp?(bl*rad*uRes.y>3.?NBL:0):NBL/2; vec3 sm=col; float ws=1.; float j=h21(p+fract(uTime)*91.);
      for(int i=0;i<bn;i++){ vec2 u2=uv-vp*bl*(float(i)+j)/float(bn); if(texture(tN,u2).z<35.){ sm+=min(texture(tC,u2).rgb,vec3(20.)); ws+=1.; } } col=sm/ws; }
    if(s>6.5&&s<7.5&&uSunS.z>.5){ // 빛줄기: 해까지 가는 길에 하늘이 얼마나 보이는가
      vec2 sv=uSunS.xy-uv; float g=0.,jj=h21(p+7.); for(int i=0;i<NRY;i++){ vec2 u3=uv+sv*(float(i)+jj)/float(NRY); g+=step(500.,texture(tN,clamp(u3,.001,.999)).w); } g/=float(NRY); float dd=length(vec2(sv.x*asp,sv.y)); col+=vec3(1.5,.72,.28)*g*g*exp(-dd*3.2)*(pl?.08:.36); }
    if(s>10.5){ // 물보라와 입체 빛
      vec4 w=uIPV*vec4(uv*2.-1.,1.,1.); vec3 d=normalize(w.xyz/w.w-uCam); float T=min(N.w/max(dot(d,uFwd),.1),400.);
      if(uShadowOn>.5&&uShadowS==11.){ float TM=min(T,70.), g=0., j=fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); for(int i=0;i<8;i++){ float t=TM*(float(i)+j)/8.; vec3 x=uCam+d*t; vec3 c=(uShadowM*vec4(x,1.)).xyz*.5+.5; vec2 e=abs(c.xy-.5); float v=max(e.x,e.y)>.495?.7:step(c.z-.0008,texture(tShadow,c.xy).r); g+=v*exp(-max(x.y,0.)*.10); } 
        float sc=.35+.65*spow(max(dot(d,vec3(-.359,.499,.789))*.5+.5,0.),2.); col=col*exp(-TM*.0012)+vec3(1.5,1.22,.86)*g/8.*TM*.0007*sc; }
      for(int i=0;i<9;i++){ if(uPlume[i].w<.01) continue; vec3 at; float k=plume(uCam,d,pl&&i==0?min(T,N.w):T,uPlume[i],at); if(k<.004) continue; vec2 q3=vec2(at.x*1.9+at.y*1.3,at.z*.9-uTime*13.); float nz=vn(q3)*.6+vn(q3*2.7+vec2(uTime*5.,at.y*4.))*.4; float dr=smoothstep(.80,.92,vn(vec2(at.x*70.+at.y*52.,at.z*6.-uTime*70.)))*.09; k*=.20+.80*smoothstep(.22,.92,nz)+dr*.8; float op=1.-exp(-k); col=mix(col,vec3(1.15,1.16,1.18),min(op,.62)); }
    }
    if(uFire.w>.01){ vec4 w=uIPV*vec4(uv*2.-1.,1.,1.); vec3 d=normalize(w.xyz/w.w-uCam); col+=flameAt(uCam,d,N.w/max(dot(d,uFwd),.1))*(s>10.5?2.4:s==8.?1.4:2.); }
    if(s==8.||s==11.){ vec3 nb=(texture(tC,uv+vec2(1.2,0.)/uRes).rgb+texture(tC,uv-vec2(1.2,0.)/uRes).rgb+texture(tC,uv+vec2(0.,1.2)/uRes).rgb+texture(tC,uv-vec2(0.,1.2)/uRes).rgb)*.25; if((rad<.35&&zf>0.)||pl) col=max(col+clamp(C.rgb-nb,-1.,1.)*(s>10.5?.30:.35),0.); }
    vec3 bm=texture(tB1,uv).rgb*.55+texture(tB2,uv).rgb*.75; col+=bm*(s>10.5?.07:s>7.5?.42:s>6.5?.2:.12);
    if(s>10.5) col=agx(col*1.42); else { col=aces(col*(s>7.5?1.35:s>6.5?.68:.80)); col=spow(col,vec3(1./2.2)); }
    if(s>10.5) col=mix(col,col*col*(3.-2.*col),.15); else if(s<6.5) col=mix(col,col*col*(3.-2.*col),.25); else if(s<7.5) col=mix(col,col*col*(3.-2.*col),.38)*vec3(1.02,1.,.97); else col=mix(col,col*col*(3.-2.*col),.22)*vec3(.99,1.,1.03);
    vec2 v=q-.5; col*=1.-dot(v,v)*(s>10.5?.32:s>7.5?.5:s>6.5?.7:.35); col+=(h21(p+fract(uTime)*50.)-.5)*(s>7.5?.008:.014);
  }
  if(uBoost>.01||uRing<1.5){ // 무충돌 부스트: 바람줄기와 퍼지는 고리
    float b2=floor(uTime*16.); float ln=smoothstep(.86,.93,vn(vec2(an*30.+b2*3.1,b2*1.7)))*smoothstep(.36,.60,rad+.10*vn(vec2(an*50.,b2)))*uBoost;
    vec3 ink=s<1.5?vec3(.17,.17,.2):s<2.5?vec3(1.,.42,.25):s==9.?vec3(1.,.87,.05):s<5.5?vec3(1.):vec3(.78,.92,1.); if(s==5.||s==13.) ln=step(.5,ln);
    if(!pl) col=mix(col,ink,ln*(s>5.5&&s<8.5||s==11.?.34:.62));
    float rg=exp(-abs(rad-uRing*1.3)*26./(1.+uRing))*smoothstep(1.2,.1,uRing); if(s==5.||s==13.) rg=step(.45,rg); col=mix(col,ink,rg*.45);
    if(s>5.5&&s<10.5&&!(s==9.)){ vec2 ca=vp*.012*uBoost*smoothstep(.25,.7,rad); if(s==10.) { col.r=mix(col.r,texture(tC,uv-ca).r,.5*uBoost); } else { float a0=dot(texture(tC,uv).rgb,vec3(.33)); vec3 cR=texture(tC,uv-ca).rgb,cB=texture(tC,uv+ca).rgb; if(s<6.5) col.r*=clamp(1.+(cR.r-C.r)/(a0+.4)*.16,.86,1.14); if(s<6.5) col.b*=clamp(1.+(cB.b-C.b)/(a0+.4)*.16,.86,1.14); } }
  }
  if(uZone.x>.001){ // 제로의 영역: 번쩍인 뒤 빛깔이 빠진 세상이 가운데부터 되살아나고, 빛줄기가 뒤로 흐른다
    float T=uZone.y; vec2 dr=vq/max(rad,1e-3); float ray=vn(dr*26.+7.)*.6+vn(dr*61.)*.4, run=vn(vec2(ray*40.,rad*5.-uTime*9.)); float st=smoothstep(.60,.78,ray)*smoothstep(.35,.8,run);
    float gone=1.-smoothstep(-.30,.05,(T-1.0)*.85-rad), l=dot(col,vec3(.3,.59,.11)); vec3 ice=mix(vec3(.02,.05,.12),vec3(.80,.96,1.10),smoothstep(.04,.85,l)); if(!pl) col=mix(col,ice,gone*.94);
    float d=rad-T*.95; col+=vec3(.55,.85,1.)*exp(-d*d*260.)*exp(-T*1.1)*.9*uZone.z; float dd2=rad-T*.95+.16; col+=vec3(.55,.35,1.)*exp(-dd2*dd2*420.)*exp(-T*1.3)*.6*uZone.z;
    float edge2=smoothstep(.22,.75,rad); if(!pl) col+=vec3(.62,.88,1.)*st*(smoothstep(.10,.5,rad)*exp(-T*1.15)*1.1+edge2*.16*uZone.x); 
    if(!pl&&zk>.01){ // 시공간 터널: 가운데 한 점에서 뻗어 나와 옆으로 스쳐 가는 빛줄기
      float a01=an*.1591549+.5, dz=.34/max(ze,.04); vec3 lt=vec3(0.);
      for(int i=0;i<3;i++){ float fi=float(i), n=i==0?46.:i==1?88.:150., c=a01*n, id=floor(c), h=h21(vec2(id,fi*7.+3.)), g=h21(vec2(id+31.,fi*3.+11.)); if(h<.50-.24*uRush.y) continue;
        float seg=fract(dz*(.35+.5*g)+uTime*(1.1+1.5*g)+h*17.), w=(.10+.34*g)*smoothstep(.05,.7,ze), ln=smoothstep(w,w*.2,abs(fract(c)-.5))*(1.+uEye.y*.55)*smoothstep(0.,.06,seg)*smoothstep(.62,.08,seg); 
        lt+=ln*(g<.45?vec3(.45,.85,1.35):g<.8?vec3(1.05,1.08,1.15):vec3(.95,.50,1.40))*(.55+.45*fi*.5); }
      col=col*mix(vec3(1.),vec3(.50,.66,1.10),zk*smoothstep(.45,1.15,ze)*.75)+lt*zk*smoothstep(.22,.85,ze)*(.74+.50*uRush.y); // 바깥은 푸르게 가라앉고
      { vec2 ca=vp*(.014+.022*uRush.y)*smoothstep(.40,1.1,ze)*uZone.x; float a0=dot(C.rgb,vec3(.33))+.25; col.r*=clamp(1.+(texture(tC,uv-ca).r-C.r)/a0*.55,.6,1.7); col.b*=clamp(1.+(texture(tC,uv+ca).b-C.b)/a0*.55,.6,1.7); } // 가장자리에서 빛이 갈라진다
      { float gd=.22/max(ze,.05), g1=fract(gd*1.15+uTime*.95), arc=.35+.65*smoothstep(.35,.75,vn(vec2(an*2.2+floor(gd*1.15+uTime*.95)*5.3,3.))); col+=mix(vec3(.25,.80,1.30),vec3(1.05,.35,1.35),.5+.5*sin(an*2.+uTime*.7))*exp(-g1*g1*150.)*smoothstep(0.,.05,g1)*arc*smoothstep(.40,.95,ze)*zk*(.10+.42*uRush.y)*(1.+uEye.y*.8); } // 빛의 문을 잇달아 통과한다
      { float au=.5+.5*sin(an*3.+uTime*.55+vn(vec2(an*2.,uTime*.4))*4.); col+=mix(vec3(.05,.42,.85),vec3(.62,.12,.90),au)*smoothstep(.62,1.35,ze)*zk*(.08+.30*uRush.y); } // 가장자리에 오로라가 차오른다
      col+=vec3(.75,.90,1.)*exp(-rad*rad*95.)*zk*.16; } // 빨려 들어가는 한 점은 빛난다
    if(uRush.x<1.8){ float R=uRush.x, w1=rad-R*1.05, w2=rad-R*1.05+.13, f=smoothstep(.10,.36,R)*exp(-R*1.25)*1.15*uZone.z*uZone.x*(pl?.35:1.); col+=(vec3(.60,.92,1.10)*exp(-w1*w1*300.)*.85+vec3(.80,.35,1.15)*exp(-w2*w2*160.)*.55)*f; if(!pl) col=mix(col,vec3(dot(col,vec3(.3,.59,.11)))*vec3(.72,.95,1.22),smoothstep(.0,-.10,w1)*f*.55); } // 빛의 파도: 앞길을 가리지 않게 가운데를 벗어난 뒤 밝아지고, 나가며 세상의 빛깔을 잠깐 바꾼다
    if(!pl){ float r0=mix(1.30,.60,uEye.x)-uEye.y*(.05+.07*uEye.x); float dk=smoothstep(r0-.30,r0+.28,ze)*(.35+.60*uEye.x)*uZone.x; col=mix(col,col*col*vec3(.05,.06,.14),dk); } // 버틸수록 시야가 좁아지고, 심장이 뛸 때마다 조여 온다
    col*=1.-edge2*.22*uZone.x; col=mix(col,vec3(.90,.97,1.),clamp(exp(-T*3.4)*1.05,0.,1.)*uZone.z);
  }
  if(uGlitch>.01){ float gb=h21(vec2(floor(q.y*60.),floor(uTime*30.))); col=mix(col,col.gbr,step(1.-.35*uGlitch,gb)); col+=uGlitch*.10*step(.5,fract(q.y*uRes.y*.25)); }
  o=vec4(clamp(col,0.,1.),1.);
}`;

// 최고 단계 하늘: 비구름이 물러가는 아침. 부피 구름을 한 번만 계산해 텍스처로 굽는다 (tSkyT)
export const SKY_BAKE = /* glsl */`
precision highp float; in vec2 q; out vec4 o; uniform vec2 uRes; const vec3 SUN=vec3(-.359,.499,.789);
${NOISE}
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0.,1.);
  return mix(mix(mix(h31(i),h31(i+e.yxx),f.x),mix(h31(i+e.xyx),h31(i+e.yyx),f.x),f.y),mix(mix(h31(i+e.xxy),h31(i+e.yxy),f.x),mix(h31(i+e.xyy),h31(i+e.yyy),f.x),f.y),f.z); }
float bl(vec3 p){ return 1.-abs(n3(p)*2.-1.)*0.-spow(1.-abs(n3(p)*2.-1.),2.)*.9; }
float pf(vec3 p){ return 1.-abs(n3(p)*2.-1.); }
float f3(vec3 p){ return n3(p)*.30+bl(p*2.03+5.)*.27+(1.-pf(p*4.3+9.))*.20+(1.-pf(p*9.1+2.))*.13+(1.-pf(p*19.7))*.07+(1.-pf(p*41.))*.04; }
const float B0=.9,B1=2.25; const vec2 OFF=vec2(22.9,40.1);
float dens(vec3 p,bool hi){ float h=(p.y-B0)/(B1-B0); if(h<0.||h>1.) return 0.; vec2 pc=p.xz+OFF; float cv=vn(pc*.42)*.44+vn(pc*1.05+1.7)*.36+vn(pc*2.7+4.)*.20; cv=smoothstep(.45,.72,cv);
  float top=mix(.16,1.,cv*clamp(.30+.52*vn(pc*2.3+1.)+.42*vn(pc*5.1+3.),0.,1.)); float pr=smoothstep(0.,.07,h)*smoothstep(top,top*.35,h); float b=hi?f3(p*1.55+7.):n3(p*1.55+7.)*.42+.36; return clamp((cv*pr-(1.-b)*.80)*9.,0.,1.); }
vec3 base(vec3 d){ float y=max(d.y,0.); vec3 c=mix(vec3(.78,.92,1.12),vec3(.24,.47,.95),smoothstep(0.,.28,y)); c=mix(c,vec3(.055,.17,.56),smoothstep(.12,.85,y)); float mu=max(dot(d,SUN),0.); c+=vec3(1.,.74,.44)*spow(mu,8.)*.5+vec3(1.,.85,.6)*spow(mu,64.)*1.6; return c; }
float ridge(float az,float f,float a,float sd){ return a*(vn(vec2(az*f,sd))*.62+vn(vec2(az*f*2.7,sd+4.))*.24+vn(vec2(az*f*7.,sd+8.))*.10+vn(vec2(az*f*21.,sd+8.))*.03); }
void main(){
  const float k=8.,A=2.776472; float x=(q.x-.5)*2.; float az=sign(x)*sinh(abs(x)*A)/k*3.14159265, el=sinh(q.y*A)/k*1.5707963;
  vec3 d=vec3(sin(az)*cos(el),sin(el),-cos(az)*cos(el)); vec3 c=base(d);
  // 멀어지는 비구름
  float st=smoothstep(.55,-.1,abs(az-.42)-.25)*smoothstep(.55,.02,el); c=mix(c,vec3(.24,.32,.44),st*.42);
  // 새털구름
  float ci=fbm(vec2(d.x/(d.y+.12)*1.1,d.z/(d.y+.12)*.42)*2.2); c=mix(c,vec3(1.25,1.22,1.18),smoothstep(.50,.78,ci)*.30*smoothstep(.06,.4,d.y));
  if(d.y>.008){ // 뭉게구름
    float t0=B0/d.y,t1=min(B1/d.y,60.); if(t0<60.){ const int NS=150; float dt=min((t1-t0)/float(NS),.15), t=t0+dt*h21(gl_FragCoord.xy); float T=1.; vec3 L=vec3(0.); float mu=dot(d,SUN); float ph=.62+.5*spow(max(mu,0.),6.)+.25*spow(max(-mu,0.),2.); float da=0.;
      for(int i=0;i<NS;i++){ vec3 p=d*t; float de=dens(p,true); if(de>.01){ float od=0.; float ls=.10; vec3 lp=p; for(int j=0;j<5;j++){ lp+=SUN*ls; od+=dens(lp,j<2)*ls; ls*=1.65; }
            float h=(p.y-B0)/(B1-B0); float be=exp(-od*11.)*.70+exp(-od*2.6)*.26; float pw=1.-exp(-de*9.)*.55; vec3 S=vec3(2.75,2.35,1.92)*be*pw*ph+mix(vec3(.24,.29,.38),vec3(.44,.55,.74),h)*.72; float a=1.-exp(-de*dt*9.); vec3 fogc=base(vec3(d.x,.03,d.z)); S=mix(S,fogc*.95,1.-exp(-t*.055)); L+=T*a*S; T*=1.-a; if(T<.01) break; }
        t+=dt; if(t>t1) break; }
      c=c*T+L; } }
  // 무지개: 해의 반대쪽 42도, 바깥에 흐린 두 번째 무지개
  float ra=acos(clamp(dot(d,-SUN),-1.,1.))*57.2958; float rb=smoothstep(0.,.05,el)*(.35+.65*smoothstep(-.5,.5,az+.2)); vec3 w=vec3((ra-42.2),(ra-41.4),(ra-40.5)); c+=exp(-w*w*2.2)*vec3(.95,.72,.95)*.42*rb; c+=vec3(.05)*smoothstep(41.,34.,ra)*rb; w=vec3(ra-50.4,ra-51.6,ra-53.); c+=exp(-w*w*1.1)*.055*rb;
  // 산 능선 세 겹과 남산타워
  vec3 hz=vec3(.68,.80,.94); for(int i=0;i<3;i++){ float fi=float(i); float hh=.030+ridge(az,3.2+fi*1.9,.125-fi*.034,fi*17.+2.); float e=(hh-el)*500.; if(e>0.){ float sl=ridge(az+.004,3.2+fi*1.9,.125-fi*.034,fi*17.+2.)-ridge(az-.004,3.2+fi*1.9,.125-fi*.034,fi*17.+2.); float tx=fbm(vec2(az*90.,el*240.)+fi*9.); vec3 g=mix(vec3(.10,.17,.12),vec3(.30,.40,.20),clamp(.5+sl*90.+(tx-.5)*1.3,0.,1.))*1.35; vec3 m=mix(g,hz,.82-fi*.17); m=mix(m,hz*1.02,smoothstep(.05,.0,el)*.55); c=mix(c,m,min(e,1.)); } }
  { vec2 p=vec2(az+.115,el-(.030+ridge(-.115,7.,.057,36.))); float w1=p.y<.030?.0011:p.y<.040?.0032:p.y<.050?.0016:.0005; if(p.y>-.01&&p.y<.068&&abs(p.x)<w1) c=mix(vec3(.72,.70,.68)*(p.x<0.?1.1:.7),hz,.35); }
  // 먼 빌딩 숲
  for(int i=0;i<3;i++){ float fi=float(i),nb=70.+fi*-14.; float bi=floor(az*nb+fi*.37),bf=fract(az*nb+fi*.37); float r=h11(bi+fi*71.+300.); float hh=(.022+.075*r*r*(.35+.65*vn(vec2(az*3.,fi*5.+9.))))*(1.+fi*.12); float wd=.5*(.62+.36*h11(bi+7.)); if(abs(bf-.5)<wd&&el<hh){ vec2 wv=vec2(bf*(5.+floor(r*5.)),el*(420.-fi*70.)); vec2 wf=fract(wv); float wn=step(.25,wf.x)*step(.35,wf.y); vec3 b=mix(vec3(.62,.58,.54),vec3(.46,.54,.62),step(.5,h11(bi+2.)))*(.75+.5*h11(bi+5.)); b*=bf<.5+(h11(bi+11.)-.5)*.5?1.15:.62; b=mix(b,mix(vec3(.18,.24,.32),vec3(.75,.85,1.),step(.86,h21(floor(wv)+bi))),wn*.6); c=mix(b,hz,.66-fi*.13+.2*smoothstep(.03,0.,el)); } }
  o=vec4(max(c,0.),1.); }`;
