// 모든 재질이 함께 쓰는 하늘·안개·빛·그림자 계산
export const COMMON = /* glsl */`
precision highp float; precision highp sampler2DShadow;
uniform vec3 uSun,uSunCol,uZen,uHor,uGlow,uAmbS,uAmbG; uniform float uFog,uNight,uTime,uStars,uCloud; uniform vec3 uOrg; uniform sampler2D uNoise,uDet;
#ifdef SHADOW
uniform sampler2DShadow uShadow; uniform mat4 uShadowM;
#endif
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 sky(vec3 d){
  float y=max(d.y,0.),m=max(dot(d,uSun),0.);
  vec3 c=mix(uHor,uZen,1.-exp(-y*4.2));
  float low=exp(-y*3.);
  c+=uGlow*(pow(m,6.)*.34*low+pow(m,28.)*.55+pow(m,240.)*1.1);
  return c;
}
vec3 fog(vec3 c,vec3 P){ // P: 카메라 기준 위치
  float d=length(P);vec3 v=P/d;float h=cameraPosition.y,t=v.y*.0045;
  float dens=uFog*(1.+1.1*exp(-h*.0045)*(abs(t*d)<.001?1.:(1.-exp(-t*d))/(t*d)));
  float x=d*dens,f=1.-exp(-x*x*.55-x*.35); f=mix(f,1.,smoothstep(4700.,5700.,d));
  return mix(c,sky(vec3(v.x,max(v.y,0.015),v.z)),f);
}
float shadow(vec3 W,vec3 N){
#ifdef SHADOW
  vec4 q=uShadowM*vec4(W+N*.9,1.);vec3 p=q.xyz;float e=max(abs(p.x-.5),abs(p.y-.5));
  if(e>.5||p.z>1.)return 1.;float s=0.,t=1.1/float(SHADOW);
  s+=texture(uShadow,vec3(p.xy+vec2(-t,-t*.4),p.z-.0008));s+=texture(uShadow,vec3(p.xy+vec2(t*.4,-t),p.z-.0008));
  s+=texture(uShadow,vec3(p.xy+vec2(t,t*.4),p.z-.0008));s+=texture(uShadow,vec3(p.xy+vec2(-t*.4,t),p.z-.0008));
  return mix(s*.25,1.,smoothstep(.4,.5,e));
#else
  return 1.;
#endif
}
vec3 light(vec3 a,vec3 N,vec3 V,float ro,float f0,float metal,float sh,float ao){
  float nl=sat(dot(N,uSun)),nv=max(dot(N,V),.05);vec3 H=normalize(uSun+V);float nh=sat(dot(N,H)),vh=sat(dot(V,H));
  vec3 amb=mix(uAmbG,uAmbS,N.y*.5+.5)*ao;
  float r2=ro*ro,r4=r2*r2,dn=nh*nh*(r4-1.)+1.,D=r4/(3.14159*dn*dn),k=(ro+1.)*(ro+1.)/8.,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);
  vec3 F0=mix(vec3(f0),a,metal),F=F0+(1.-F0)*pow(1.-vh,5.);
  vec3 R=reflect(-V,N);float g=1.-ro;vec3 Fe=F0+(max(vec3(g),F0)-F0)*pow(1.-nv,5.);
  vec3 env=mix(mix(uAmbG,uAmbS,R.y*.5+.5),mix(uAmbG*1.2,sky(R),smoothstep(-.12,.06,R.y)),g*g);
  return a*(1.-metal)*(uSunCol*nl*sh+amb)+uSunCol*F*min(D*G,40.)*nl*sh+env*Fe*ao;
}
`;
export const GROUND_VS = /* glsl */`
attribute vec4 aZone;attribute vec2 aRoad,aLit;varying vec3 vP,vN,vW;varying vec4 vZ;varying vec2 vR,vL;uniform vec3 uOrg;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=normal;vW=vec3(w.x,w.y,w.z+uOrg.z);vZ=aZone;vR=aRoad;vL=aLit;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const GROUND_FS = COMMON + /* glsl */`
varying vec3 vP,vN,vW;varying vec4 vZ;varying vec2 vR,vL;
vec4 T(vec2 p){return texture2D(uNoise,p);}
void main(){
  vec3 P=vP-cameraPosition,V=-normalize(P),N=normalize(vN);float d=length(P),fade=exp(-d/900.),slope=1.-N.y;
  vec2 g=vW.xz;
  vec4 n1=T(g/1024.),n2=T(g/128.),n3=T(g/16.);
  // 경사면은 세 방향에서 투영해 늘어짐을 막는다
  vec3 bw=pow(abs(N),vec3(5.));bw/=bw.x+bw.y+bw.z;
  vec2 sx=vec2(vW.z,vW.y),sz=vec2(vW.x,vW.y);
  #define TRI(s) (texture2D(uDet,sx/s)*bw.x+texture2D(uDet,g/s)*bw.y+texture2D(uDet,sz/s)*bw.z)
  vec4 rA=TRI(150.),rB=TRI(37.),rC=TRI(9.3);float n4=exp(-d/420.);
  vec4 r1=T(abs(N.x)>abs(N.z)?sx/256.:sz/256.);
  float cr=rA.r*.45+rB.r*.35+mix(.5,rC.r,n4)*.2,gr=mix(.45,texture2D(uDet,g/11.).g,exp(-d/260.))*.6+texture2D(uDet,g.yx/67.+.3).g*.4;
  float st=smoothstep(.14,.34,slope+.22*(rA.r-.5));
  vec2 rn=(rA.ba-.5)*1.5+(rB.ba-.5)*1.5*exp(-d/2600.)+(rC.ba-.5)*1.2*n4,gn=(n2.ba-.5)*.7+(n3.ba-.5)*.8*fade;
  vec3 Nd=normalize(N+mix(vec3(gn.x,0.,gn.y),bw.x*vec3(0.,rn.y,rn.x)+bw.y*vec3(rn.x,0.,rn.y)+bw.z*vec3(rn.x,rn.y,0.),st));
  vec3 a=vec3(0.);float ro=.95,f0=.03,ao=vL.y*mix(.72+.4*gr,.42+.85*cr,st);vec3 em=vec3(0.);
  if(vZ.x>.001){ // 산
    vec3 grass=mix(vec3(.05,.072,.024),vec3(.135,.125,.05),smoothstep(.3,.75,n1.r+.35*(n2.g-.5)));
    grass=mix(grass,vec3(.026,.042,.018),smoothstep(.42,.62,n1.g+.2*(n2.r-.5))*smoothstep(430.,160.,vW.y));
    grass=mix(grass,vec3(.17,.15,.1),smoothstep(.6,.8,n2.r)*.5);grass*=.42+1.25*gr;
    vec3 rock=mix(vec3(.085,.08,.078),vec3(.27,.25,.232),smoothstep(.2,.85,cr));rock*=.78+.5*T(vec2(vW.y/70.+r1.r*.5,.3)).g;rock=mix(rock,rock*vec3(1.12,.95,.78),smoothstep(.45,.7,r1.g));
    vec3 c=mix(grass,rock,st);
    c=mix(c,vec3(.2,.185,.16)*(.5+cr),smoothstep(5.5,1.8,vW.y));
    float fl=texture2D(uDet,g/2.7+.2).g,fz=smoothstep(.52,.66,n1.b+.3*(n2.r-.5))*(1.-st)*smoothstep(90.,30.,vW.y)*exp(-d/190.);c=mix(c,mix(vec3(.6,.46,.05),mix(vec3(.5,.1,.28),vec3(.62,.6,.66),step(.5,n3.r)),step(.5,n2.g)),fz*smoothstep(.62,.75,fl)*.85);
    float sn=smoothstep(245.,400.,vW.y+170.*(n1.g-.5)+80.*(rA.r-.5))*smoothstep(.6,.36,slope+.35*(rB.r-.5));
    c=mix(c,vec3(.8,.85,.92),sn);ao=mix(ao,vL.y,sn*.7);a+=vZ.x*c;ro=mix(ro,.5,sn*vZ.x);
  }
  if(vZ.y>.001){ // 섬과 해변
    vec3 c=mix(vec3(.05,.1,.03),vec3(.13,.15,.05),n1.r);c*=.5+1.1*gr;c=mix(c,vec3(.25,.215,.18)*(.35+1.1*cr),st);
    c=mix(c,vec3(.62,.52,.36),smoothstep(9.,4.,vW.y+4.*n2.r));a+=vZ.y*c;
  }
  if(vZ.z>.001){ // 도시: 블록 단위 도로를 그린다
    vec3 c;float au=abs(vR.x);
    if(au<1650.){
      float lu=mod(au-52.,110.),ls=mod(vR.y,96.);float ave=step(au,46.),rd=max(ave,max(step(84.,lu)*step(52.,au),step(83.,abs(ls-48.)*2.)*step(46.,au)));
      vec3 asp=vec3(.045,.046,.05)*(.75+.5*n2.r+.2*n3.g),pav=vec3(.23,.225,.21)*(.75+.45*n3.r);
      c=mix(pav,asp,rd);
      float park=step(.86,hash(floor(vec2((vR.x-52.*sign(vR.x))/110.,floor((vW.z)/96.)))));
      float lane=abs(fract(au/7.6)-.5),fw=fwidth(au/7.6);
      float ln=smoothstep(.02+fw,.02,abs(lane-.5))*step(3.,au)*step(au,42.)*step(.45,fract(vR.y/12.));
      ln=max(ln,smoothstep(.5+fwidth(au)*1.,.5,abs(au-1.1))*step(au,3.));ln=max(ln,smoothstep(.3+fwidth(au),.3,abs(au-42.)));
      float cw=step(43.,abs(ls-48.))*step(abs(ls-48.),47.)*step(.5,fract(au/1.6))*step(4.,au)*step(au,42.)*fade;
      c=mix(c,vec3(.7,.68,.6),max(ln*ave*.75,cw*.6));
      // 흐르는 차량 불빛
      float L=floor(au/7.6),dir=vR.x>0.?1.:-1.,sp2=16.+L*3.;float z=(vR.y+dir*uTime*sp2*-1.)/26.+hash(vec2(L,dir))*9.;
      float on=step(.45,hash(vec2(floor(z),L+dir*7.))),cx=abs(fract(au/7.6)-.5)*7.6;
      float cz=(fract(z)-.5)*26.,cq=(fract(au/7.6)-.5)*7.6,lane2=on*step(au,42.)*step(3.,au);
      float body=smoothstep(1.15,.95,abs(cq))*smoothstep(2.5,2.2,abs(cz));c=mix(c,vec3(.03,.035,.045)+.25*hash(vec2(floor(z),L))*vec3(1.,.9,.8)*step(abs(cz+.2),1.1),lane2*body);
      float lamp=smoothstep(.42,.1,length(vec2((abs(cq)-.78),(cz-2.1)*.7))),beam=smoothstep(2.2,.0,abs(cq))*smoothstep(2.,3.5,-cz*(dir<0.?-1.:1.)*-1.)*smoothstep(13.,3.,abs(cz));
      em+=vZ.z*lane2*(dir<0.?vec3(7.,6.,4.6):vec3(6.5,.28,.12))*lamp*(.3+uNight);em+=vZ.z*lane2*beam*(dir<0.?vec3(.5,.42,.3):vec3(.16,.012,.006))*uNight*.7;
      float pool=smoothstep(17.,0.,length(vec2(au-39.,mod(vR.y+16.,32.)-16.)));em+=vZ.z*pool*pool*vec3(.5,.31,.14)*uNight*.55;
      em+=vZ.z*rd*(1.-ave)*vec3(.55,.3,.11)*uNight*(.25+.5*n2.r);
      ro=mix(ro,.32+.4*n2.r,rd*vZ.z*.85);f0=.04;
    }else c=mix(vec3(.05,.075,.03),vec3(.16,.14,.12),smoothstep(.15,.4,slope));
    a+=vZ.z*c;
  }
  if(vZ.w>.001){ // 사막
    vec3 sand=mix(vec3(.43,.255,.135),vec3(.6,.415,.255),n1.r);sand*=.86+.28*gr*fade+.1*n2.g;
    float rp=T(vec2(g.x*.35+g.y*.9,g.y*.12-g.x*.1)/46.+n2.rg*.05).r;sand*=.9+.22*rp*fade+.05*n3.g;
    Nd=normalize(mix(Nd,normalize(N+vec3(0.,0.,(rp-.5)*.55*fade)+vec3(gn.x,0.,gn.y)*.25),vZ.w*(1.-st)));
    float b=vW.y/13.+2.2*(r1.r-.5)+n1.g;vec3 rk=mix(vec3(.42,.17,.075),vec3(.66,.36,.18),T(vec2(b*.11,.37)).g);
    rk=mix(rk,vec3(.72,.5,.33),smoothstep(.7,.95,sin(b*2.1)*.5+.5)*.55);rk*=.38+1.05*cr;
    sand=mix(sand,mix(vec3(.05,.09,.02),vec3(.14,.16,.045),gr),smoothstep(7.6,4.2,vW.y+2.2*(n2.r-.5)));
    a+=vZ.w*mix(sand,rk,smoothstep(.15,.3,slope+.16*(rA.r-.5)));
  }
  float wet=smoothstep(2.6,.4,vW.y);a*=1.-.5*wet;ro=mix(ro,.3,wet);
  float sh=min(shadow(vP,N),vL.x);
  vec3 c=light(a,Nd,V,ro,f0,0.,sh,ao)+em;
  gl_FragColor=vec4(fog(c,P),1.);
}`;
export const PROP_VS = /* glsl */`
attribute vec3 aCol;attribute vec4 aMat;varying vec3 vP,vN,vC,vW;varying vec4 vM;uniform vec3 uOrg;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*normal;vW=vec3(w.x,w.y,w.z+uOrg.z);vC=aCol;vM=aMat;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const PROP_FS = COMMON + /* glsl */`
varying vec3 vP,vN,vC,vW;varying vec4 vM;
void main(){
  vec3 P=vP-cameraPosition,V=-normalize(P),N=normalize(vN);float d=length(P);int m=int(vM.x+.5);
  vec3 a=vC,em=vec3(0.);float ro=.7,f0=.04,ao=1.,mt=0.;
  if(m==0||m==6){
    vec3 bw=pow(abs(N),vec3(5.));bw/=bw.x+bw.y+bw.z;vec2 g=vW.xz,sx=vec2(vW.z,vW.y),sz=vec2(vW.x,vW.y);
    #define TRI(s) (texture2D(uDet,sx/s)*bw.x+texture2D(uDet,g/s)*bw.y+texture2D(uDet,sz/s)*bw.z)
    vec4 rA=TRI(75.),rB=TRI(17.),r1=texture2D(uNoise,sx/180.);float cr=rA.r*.55+rB.r*.45;
    a*=.3+1.25*cr;vec2 rn=(rA.ba-.5)*1.7+(rB.ba-.5)*1.5*exp(-d/1200.);
    N=normalize(N+bw.x*vec3(0.,rn.y,rn.x)+bw.y*vec3(rn.x,0.,rn.y)+bw.z*vec3(rn.x,rn.y,0.));ro=.9;ao=.35+.85*cr;
    if(m==6){float b=vW.y/11.+2.*(r1.r-.5);a*=mix(vec3(1.),vec3(1.25,1.35,1.5),smoothstep(.6,.95,sin(b*2.1)*.5+.5)*.5)*(.85+.3*texture2D(uNoise,vec2(b*.1,.4)).g);}
  }else if(m==1){ // 건물 외벽
    float sd=vM.w;
    if(N.y<.5){
      vec2 cell=sd<.34?vec2(3.4,3.7):sd<.67?vec2(1.7,3.7):vec2(5.2,4.1);vec2 q=vM.yz/cell,id=floor(q),f=fract(q),fw=fwidth(q);
      vec2 mg=sd<.34?vec2(.2,.2):sd<.67?vec2(.09,.13):vec2(.05,.3);
      vec2 e=smoothstep(mg-fw,mg+fw,f)*smoothstep(mg-fw,mg+fw,1.-f);float win=mix(e.x*e.y,(1.-2.*mg.x)*(1.-2.*mg.y),smoothstep(.3,1.1,max(fw.x,fw.y)));
      float h=hash(id+floor(sd*977.)),fl=hash(vec2(id.y,floor(sd*531.)));
      float occ=smoothstep(.25,.8,texture2D(uNoise,id/61.+sd*7.).r);float lit=step(1.-.5*uNight*occ,h)*step(.2,fl);lit=mix(lit,.2*uNight,smoothstep(.5,1.6,max(fw.x,fw.y)));
      vec3 warm=mix(vec3(1.7,1.05,.5),vec3(1.05,1.25,1.5),step(.72,hash(id.yx+sd*31.)));
      em=win*lit*warm*(.12+1.1*pow(hash(id+3.7),2.2))*(.7+.5*f.y);
      a=mix(a*(.8+.3*texture2D(uNoise,vM.yz/90.).r),vec3(.018,.026,.036),win);ro=mix(.75,.1,win);f0=mix(.04,.16,win);
      N=normalize(N+win*(vec3(hash(id+sd),hash(id+sd+9.),hash(id+sd+5.))-.5)*.035);
      ao=.5+.5*smoothstep(0.,45.,vM.z);
      float cr=smoothstep(.0,.4,sin(vM.z*.085+sd*60.)-.965);em+=cr*uNight*vec3(.4,1.3,1.8)*step(.8,sd);
    }else{a=vec3(.14)*(.6+.8*texture2D(uNoise,vM.yz/40.).r);}
  }else if(m==2){a*=.82+.3*texture2D(uNoise,(abs(N.y)>.5?vW.xz:vec2(vW.x+vW.z,vW.y))/38.).r;ro=.5;f0=.05;}
  else if(m==7){float w=abs(vM.y),fo=texture2D(uNoise,vec2(vM.y*.11+vW.z*.004,vM.z/62.+uTime*-.42)).r,f2=texture2D(uNoise,vec2(vM.y*.31,vM.z/17.-uTime*.9)).r;if(fo*.6+f2*.4<.1+w*w*.62)discard;a=mix(vec3(.32,.46,.52),vec3(.9,.94,.97),smoothstep(.35,.6,fo*.5+f2*.5));ro=.45;N=normalize(N+vec3(0.,.4,0.));ao=.9;}
  else if(m==8){vec2 q=abs(fract(vW.xz/vec2(1.75,1.8))-.5);a=mix(a,vec3(.3),step(.47,max(q.x,q.y))*exp(-d/160.));ro=.08;f0=.09;}
  else if(m==4){a*=.6+.9*texture2D(uNoise,vW.xz/9.+vW.y/7.).r;ro=.95;N=normalize(N+vec3(0.,.35,0.));}
  float sh=shadow(vP,N);vec3 c;
  if(m==3||m==5){float k=m==5?smoothstep(.55,.9,sin(uTime*3.4+vW.x*.13)*.5+.5):1.;float bar=vM.w>0.?.55+.75*step(.35,fract(vM.z*.32+uTime*.35))*step(.25,hash(floor(vec2(vM.y*.7,vM.z*.32+uTime*.35)))):1.;c=vC*k*bar*(.35+.75*uNight);}
  else c=light(a,N,V,ro,f0,mt,sh,ao)+em;
  gl_FragColor=vec4(fog(c,P),1.);
}`;
export const WATER_VS = /* glsl */`varying vec3 vP,vW;uniform vec3 uOrg;void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vW=vec3(w.x,0.,w.z+uOrg.z);gl_Position=projectionMatrix*viewMatrix*w;}`;
export const WATER_FS = COMMON + /* glsl */`
varying vec3 vP,vW;uniform vec4 uJet;
void main(){
  vec3 P=vP-cameraPosition,V=-normalize(P);float d=length(P),t=uTime;vec2 g=vW.xz;
  vec4 a=texture2D(uNoise,g/256.+vec2(t*.012,t*.02)),b=texture2D(uNoise,g.yx/128.+vec2(-t*.03,t*.018)),c=texture2D(uNoise,g/32.+vec2(t*.07,-t*.05)),e=texture2D(uNoise,g/8.+vec2(-t*.13,t*.11));
  float f=1./(1.+d*.0016);
  vec2 n=(a.ba-.5)*.38+(b.ba-.5)*.34+(c.ba-.5)*.3*f+(e.ba-.5)*.26*exp(-d/140.);n*=.35+.65*f;
  // 저공으로 지나간 자리의 파문
  vec2 jp=vP.xz-uJet.xy;float bk=jp.y,ww=abs(jp.x)-(3.+bk*.16);float wk=uJet.z*smoothstep(-4.,6.,bk)*exp(-bk/260.);
  n.x+=wk*sin(ww*.8)*exp(-ww*ww*.05)*.22*sign(jp.x);
  vec3 N=normalize(vec3(n.x,1.,n.y));float nv=max(dot(N,V),.02),F=.02+.98*pow(1.-nv,5.);F=mix(F,min(F,.62),.8);
  vec3 R=reflect(-V,N);R.y=abs(R.y);R=normalize(R+vec3(0.,.03,0.));
  vec3 refl=sky(R);refl*=1.-.35*smoothstep(.5,.7,texture2D(uNoise,R.xz/(R.y+.25)*.12+.2).r)*uCloud;
  float sh=shadow(vP,vec3(0.,1.,0.));
  vec3 deep=mix(vec3(.004,.022,.034),vec3(.01,.07,.075),sat(a.r*1.1-.2))*(uAmbS*2.2+uSunCol*.28*max(uSun.y,.1)*sh);
  float sho=smoothstep(.56,.72,texture2D(uNoise,g/1700.+.13).r+.12*(a.r-.5));deep+=sho*vec3(.012,.15,.15)*(uAmbS*1.1+uSunCol*.22*max(uSun.y,.1)*sh)*(.7+.6*b.r);
  deep+=vec3(.02,.12,.11)*uSunCol*.12*smoothstep(.45,.8,b.r)*max(dot(-V,uSun),0.)*sh;
  vec3 H=normalize(uSun+V);float nh=sat(dot(N,H)),ro=mix(.09,.2,1.-f),r4=ro*ro;r4*=r4*4.;float dn=nh*nh*(r4-1.)+1.;float sp=min(r4/(3.14*dn*dn),160.)*(.04+.5*pow(1.-sat(dot(V,H)),5.));
  vec3 col=mix(deep,refl,F)+uSunCol*sp*sh*.35;
  float fo=smoothstep(.62,.8,a.r*.5+b.g*.35+c.r*.32)*(.35+.65*e.r);fo=max(fo*.75,wk*smoothstep(2.6,0.,abs(ww))*(.1+1.1*e.r*c.r));
  col=mix(col,vec3(.8)*(uSunCol*.3*max(uSun.y,.15)*sh+uAmbS),sat(fo)*.8);
  gl_FragColor=vec4(fog(col,P),1.);
}`;
export const SKY_VS = /* glsl */`varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`;
export const SKY_FS = COMMON + /* glsl */`
varying vec3 vD;
float cl(vec2 p){vec4 a=texture2D(uNoise,p*.055),b=texture2D(uNoise,p*.21+.3),c=texture2D(uNoise,p*.83);return a.r*.62+b.r*.27+c.r*.13;}
void main(){
  vec3 d=normalize(vD);vec3 c=sky(d);float m=dot(d,uSun);
  if(uStars>.01&&d.y>0.){
    vec2 q=vec2(atan(d.x,d.z)*90.,d.y*140.),i=floor(q),f=fract(q)-.5;float h=hash(i);vec2 o=(vec2(hash(i+3.),hash(i+7.))-.5)*.6;
    c+=uStars*step(.86,h)*smoothstep(.13,0.,length(f-o))*(h-.8)*7.*smoothstep(.02,.25,d.y)*vec3(.85,.92,1.1);
    float mw=exp(-pow(dot(d,normalize(vec3(.6,.35,.55))),2.)*14.);c+=uStars*mw*vec3(.05,.055,.085)*texture2D(uNoise,q*.006).r;
    float w=texture2D(uNoise,vec2(d.x*.35+uTime*.004,.2)).r,au=d.y-.16-w*.38;float ray=texture2D(uNoise,vec2(d.x*2.2+uTime*.012,.6)).r;
    c+=uStars*step(0.,au)*exp(-au*7.)*smoothstep(0.,.03,au)*ray*vec3(.05,.55,.33)*smoothstep(.3,-.6,d.z);
  }
  c+=uSunCol*mix(9.,2.6,uStars)*smoothstep(.99985-.00025*uStars,.99993,m);
  if(d.y>.004){
    vec2 p=d.xz/(d.y+.06)*2.6+vec2(uTime*.02,-uOrg.y*.00022);float cv=mix(.68,.44,uCloud),n=cl(p),k=smoothstep(cv,cv+.2,n);
    vec3 L=normalize(vec3(uSun.x,0.,uSun.z)+1e-4);float n2=cl(p+L.xz*.55);float sh=exp(-max(0.,n2-cv+.05)*5.5);
    vec3 cc=uAmbS*1.15+uHor*.22+uSunCol*(.13+.5*pow(max(m,0.),6.))*sh;
    c=mix(c,cc,k*.92*smoothstep(.004,.13,d.y));
    float ci=texture2D(uNoise,p*vec2(.03,.12)+.6).r;c+=smoothstep(.5,.85,ci)*.2*(uHor*.5+uSunCol*.05)*smoothstep(.05,.3,d.y)*(1.-k);
  }
  gl_FragColor=vec4(c,1.);
}`;

export const TREE_VS = /* glsl */`
attribute vec4 aT;varying vec3 vP,vN;varying vec4 vT;varying vec2 vH;
void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vP=w.xyz;vN=normalize(mat3(instanceMatrix)*normal);vT=aT;vH=vec2(position.y,length(position.xz));gl_Position=projectionMatrix*viewMatrix*w;}`;
export const TREE_FS = COMMON + /* glsl */`
varying vec3 vP,vN;varying vec4 vT;varying vec2 vH;
void main(){
  vec3 P=vP-cameraPosition,V=-normalize(P),N=normalize(vN);
  #ifdef ROCKY
  vec4 t=texture2D(uDet,(vP.xz+vec2(0.,uOrg.z)+vP.y)/5.);vec3 a=vT.rgb*(.4+t.r);N=normalize(N+vec3(t.b-.5,0.,t.a-.5));float ao=.4+.6*smoothstep(-.3,.6,vH.x);
  #else
  float nz=texture2D(uNoise,vec2(vP.x+vP.z+uOrg.z,vP.y)/5.).r;float edge=smoothstep(.02,.24,vH.y/(1.05-vH.x*.92)*.24);
  vec3 a=vT.rgb*(.45+1.*nz)*(.55+.75*vH.x);N=normalize(N+vec3(0.,.45,0.)+(nz-.5)*.7);float ao=(.3+.7*edge)*(.45+.55*vH.x);
  a+=a*vec3(.9,1.,.3)*pow(max(dot(-V,uSun),0.),4.)*edge*vT.a*.9;
  #endif
  float sh=min(shadow(vP,vec3(0.,1.,0.)),vT.a);
  gl_FragColor=vec4(fog(light(a,N,V,.95,.02,0.,sh,ao),P),1.);
}`;

// 새 떼: 제자리 둘레를 돌며 날갯짓한다. aT = 위상, 반경, 밝기
export const BIRD_VS = `attribute vec4 aT;varying vec3 vP;varying float vK;uniform float uTime;void main(){vec3 p=position;float w=uTime*(.5+.2*sin(aT.x*7.))+aT.x;p.y+=abs(p.x)*sin(uTime*(8.+3.*sin(aT.x*5.))+aT.x*9.)*.55;float h=instanceMatrix[1][1],c=cos(w),s=sin(w);p*=h;p=vec3(c*p.x-s*p.z,p.y,s*p.x+c*p.z);vec4 q=modelMatrix*vec4(p+instanceMatrix[3].xyz+vec3(c*aT.y,sin(w*2.)*2.,s*aT.y),1.);vP=q.xyz;vK=aT.z;gl_Position=projectionMatrix*viewMatrix*q;}`;
export const BIRD_FS = COMMON + `varying vec3 vP;varying float vK;void main(){gl_FragColor=vec4(fog(vec3(vK)*(uAmbS*1.2+uSunCol*.3),vP-cameraPosition),1.);}`;
