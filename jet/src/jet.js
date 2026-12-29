import * as THREE from 'three';
import { COMMON } from './glsl.js';
// 전투기: 앞 = -z. 단면을 이어 붙인 동체 + 판 형태의 날개
const JET_VS = /* glsl */`attribute float aPart;varying vec3 vP,vN,vO;varying float vK;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*normal;vO=position;vK=aPart;gl_Position=projectionMatrix*viewMatrix*w;}`;
const JET_FS = COMMON + /* glsl */`
varying vec3 vP,vN,vO;varying float vK;uniform float uHeat,uSty,uCut;uniform vec2 uNz;
float ln(float x,float w){float f=abs(fract(x-.5)-.5),e=fwidth(x);return 1.-smoothstep(w,w+e,f)*1.;}
void main(){
  vec3 P=vP-cameraPosition,V=-normalize(P),N=normalize(vN);if(dot(N,V)<-.25)N=-N;int k=int(vK+.5);if(uCut>.5&&(k==2||gl_FragCoord.z<.02))discard;
  vec4 n=texture2D(uNoise,vO.xz/9.),n2=texture2D(uNoise,vO.zx/2.3);
  vec3 a=mix(vec3(.05,.056,.064),vec3(.1,.11,.123),smoothstep(.47,.53,texture2D(uNoise,vO.xz/31.+.17).r+.02*(n2.r-.5)));
  if(uSty>.5)a=mix(vec3(.17,.185,.2),vec3(.27,.285,.3),smoothstep(.46,.54,texture2D(uNoise,vO.xz/27.+.4).r+.02*(n2.r-.5)));
  if(uSty>1.5){vec3 wh=vec3(.47,.465,.45),or=vec3(.78,.13,.02),nv=vec3(.03,.05,.13);a=wh;
    if(k==0){float y=vO.y-.02-.05*vO.z,b=.1+.05*(vO.z+3.);a=mix(a,or,step(abs(y+.16),b));a=mix(a,nv,step(abs(y+.16+b+.05),.03));a=mix(a,or,step(vO.z,-2.45));a=mix(a,nv,step(abs(vO.z+2.41),.035));}
    else if(k==1){float x=abs(vO.x);a=mix(a,or,step(2.55,x));a=mix(a,nv,step(abs(x-2.45),.06)+step(abs(x-2.2),.03));}}
  float ro=.36+.2*n.r,f0=.09,mt=.35,ao=1.;vec3 em=vec3(0.);
  if(k==0||k==1){
    float w=.004,p=max(ln(vO.z*.62+.2*step(1.1,abs(vO.x)),w),ln((abs(vO.x)-abs(vO.z)*.08*float(k))*.8+.3,w));
    a*=1.-(uSty>1.5?.1:.42)*p*exp(-length(P)/40.);a*=.86+.28*n2.r;
    a=mix(a,vec3(.045),smoothstep(5.,8.6,vO.z)*.55*(k==0&&uSty<1.5?1.:0.));
    if(k==0&&vO.z<(uSty>.5?-7.9:-8.6))a=uSty>.5?vec3(.1,.105,.11):vec3(.05,.052,.058);if(uSty>1.5){ro=.22;mt=0.;f0=.06;}
  }else if(k==2){ // 캐노피
    a=vec3(.025,.02,.012);ro=.05;f0=.32;mt=0.;float fr=1.-smoothstep(.06,.085,abs(vO.z+(uSty<.5?5.72:uSty<1.5?2.95:.62)));a=mix(a,vec3(.07),fr);ro=mix(ro,.5,fr);em=uSty>1.5?vec3(.01,.02,.03):vec3(.05,.032,.008)*(uSty>.5?1.7:1.);
  }else if(k==3){a=vec3(.16,.14,.13)*(.6+.8*n2.r);ro=.33;mt=.9;float r=smoothstep(uNz.x,uNz.y,vO.z);em=vec3(1.5,.3,.05)*r*r*r*uHeat*.4;}
  else if(k==4){a=vec3(.006);ro=.95;f0=.0;mt=0.;}
  else if(k==5){em=mix(vec3(.6,.1,.02),vec3(3.2,1.9,1.2),uHeat)*(.3+uHeat*.8);a=vec3(0.);}
  else if(k==6&&uSty>.5){if(uSty>1.5)a=mix(vec3(.47,.465,.45),vec3(.78,.13,.02),step(.95,vO.y));else a=mix(a,vec3(.03),step(3.25,vO.y));}
  else if(k==9){a=vec3(.018);ro=.75;f0=.04;mt=0.;}else if(k==10){a=vec3(.5);ro=.18;f0=.5;mt=1.;}
  else if(k==6){a=mix(a,vec3(.62,.05,.025),step(2.75,vO.y)*step(vO.y,3.12));a*=.9+.2*n2.r;}
  else if(k==7){em=vec3(.25,3.4,1.1);}else if(k==8){em=vec3(4.2,.16,.1);}
  vec3 c=light(a,N,V,ro,f0,mt,shadow(vP,N*.6),ao)+em;
  gl_FragColor=vec4(c,1.);
}`;
export class Geo {
  constructor() { this.p = []; this.n = []; this.k = []; }
  tri(a, b, c, k, na, nb, nc) {
    if (!na) { const u = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), v = new THREE.Vector3(...c).sub(new THREE.Vector3(...a)); const n = u.cross(v).normalize(); na = nb = nc = [n.x, n.y, n.z]; }
    this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc); this.k.push(k, k, k);
  }
  quad(a, b, c, d, k) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
  // rings: 점 고리의 배열. 매끈한 노멀을 계산해 잇는다
  loft(R, k) {
    const m = R[0].length, N = R.map((r, j) => r.map((_, i) => {
      const a = r[(i + m - 1) % m], b = r[(i + 1) % m], c = R[Math.max(0, j - 1)][i], d = R[Math.min(R.length - 1, j + 1)][i];
      const x = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - c[0], d[1] - c[1], d[2] - c[2])).normalize(); return [x.x, x.y, x.z];
    }));
    for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < m; i++) { const q = (i + 1) % m;
      this.tri(R[j][i], R[j][q], R[j + 1][q], k, N[j][i], N[j][q], N[j + 1][q]); this.tri(R[j][i], R[j + 1][q], R[j + 1][i], k, N[j][i], N[j + 1][q], N[j + 1][i]); }
  }
  // 익형 판: 뿌리/끝의 앞전·뒷전 점과 두께. up: 두께 방향
  wing(rl, rt, tl, tt, th0, th1, up, k) {
    const sec = (l, t, h) => { const m = q => [l[0] + (t[0] - l[0]) * q, l[1] + (t[1] - l[1]) * q, l[2] + (t[2] - l[2]) * q], o = (p, e) => [p[0] + up[0] * e, p[1] + up[1] * e, p[2] + up[2] * e];
      return [l, o(m(.22), h), o(m(.68), h * .85), t, o(m(.68), -h * .6), o(m(.22), -h * .7)]; };
    const A = sec(rl, rt, th0), B = sec(tl, tt, th1);
    // 판의 넓은 면 노멀에 살짝만 곡률을 섞어 종이접기처럼 각져 보이지 않게 한다
    const U = new THREE.Vector3(...up).normalize(), F = new THREE.Vector3(rl[0] - rt[0], rl[1] - rt[1], rl[2] - rt[2]).normalize(), nn = [1, .3, -.1, 1, -.1, .3].map((f, i) => { const s = i < 3 ? 1 : -1, v = U.clone().multiplyScalar(i === 3 ? .5 : i === 0 ? .5 : s).addScaledVector(F, i === 0 ? .8 : i === 3 ? -.8 : f * .35).normalize(); return [v.x, v.y, v.z]; });
    for (let i = 0; i < 6; i++) { const q = (i + 1) % 6; this.tri(A[i], A[q], B[q], k, nn[i], nn[q], nn[q]); this.tri(A[i], B[q], B[i], k, nn[i], nn[q], nn[i]); }
    for (let i = 1; i < 5; i++) { this.tri(B[0], B[i], B[i + 1], k); this.tri(A[0], A[i + 1], A[i], k); }
  }
  done(mat) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(this.k, 1));
    // 바깥을 향하도록 노멀을 정리하지 않고 앞뒤 모두 그린다
    const m = new THREE.Mesh(g, mat); m.layers.enable(1); m.frustumCulled = false; return m;
  }
}
const mir = (p, e) => [p[0] * e, p[1], p[2]];
export class Jet {
  constructor(uniforms, defines, M) {
    this.M = M; this.cut = { value: 0 };
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.heat = { value: .5 };
    const mat = new THREE.ShaderMaterial({ vertexShader: JET_VS, fragmentShader: JET_FS, uniforms: { ...uniforms, uHeat: this.heat, uSty: { value: M.id }, uCut: this.cut, uNz: { value: new THREE.Vector2(...(M.id ? [7.9, 9.4] : [8.3, 9.7])) } }, defines, side: THREE.DoubleSide });
    this.mat = mat;
    const g = new Geo(); this.stab = []; this.flames = []; [regular, lazer, stunt][M.id].call(this, g, mat, uniforms);
    this.body.add(g.done(mat));
    this.common(uniforms);
  }
  tail(mat, x, y, z, q) { for (const e of [-1, 1]) { const s = new Geo(); s.wing(...q.map(p => mir(p, e)), .1 * this.M.size, .025, [0, 1, 0], 1); const m = s.done(mat); m.position.set(x * e, y, z); this.body.add(m); this.stab.push(m); } }
  common(uniforms) {
    // 애프터버너 불꽃
    this.flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: uniforms.uTime, uB: { value: .5 } },
      vertexShader: `varying vec2 vU;varying float vF;uniform float uB;void main(){vU=uv;vec3 p=position;float t=1.-uv.y;p.z*=1.;vec4 w=modelMatrix*vec4(p,1.);vec3 n=normalize(mat3(modelMatrix)*normal);vF=abs(dot(n,normalize(cameraPosition-w.xyz)));gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying vec2 vU;varying float vF;uniform float uT,uB;void main(){float t=vU.y;float d=.5+.5*cos(t*(30.-8.*uB)-.6);d=pow(d,3.)*exp(-t*2.2);float fl=.88+.12*sin(uT*90.+t*20.);vec3 c=mix(vec3(1.,.52,.2),vec3(.32,.42,1.),smoothstep(.0,.55,t));float a=pow(vF,1.6)*(exp(-t*3.3)*1.1+d*1.8)*(1.-t)*fl;gl_FragColor=vec4(c*a*(.7+1.7*uB),1.);}` });
    this.flames = [[-1, 1], [0], []][this.M.id].map(e => { const R = this.M.id ? .74 : .56, Z = this.M.id ? 8.5 : 8.75;
      const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(R * (1 + .25 * Math.sin(t * 3)) * (1 - t * t * .93), t)); }
      const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), this.flameMat); m.geometry.rotateX(Math.PI / 2); m.position.set(.98 * e, 0, Z); m.frustumCulled = false; this.body.add(m); return m;
    });
    // 음속 돌파 증기 원뿔
    this.coneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uNoise: uniforms.uNoise, uT: uniforms.uTime, uC: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `varying vec2 vU;varying float vF;void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vec3 n=normalize(mat3(modelMatrix)*normal);vF=abs(dot(n,normalize(cameraPosition-w.xyz)));gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform sampler2D uNoise;uniform float uA,uT;uniform vec3 uC;varying vec2 vU;varying float vF;void main(){float n=texture2D(uNoise,vec2(vU.x*2.,vU.y*.4-uT*2.)).r;float a=uA*smoothstep(0.,.25,vU.y)*smoothstep(1.,.62,vU.y)*(.35+.9*n)*(1.-vF*.6);gl_FragColor=vec4(uC*a,a);}`, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const cp = []; for (let i = 0; i <= 10; i++) { const t = i / 10; cp.push(new THREE.Vector2(1.4 + 8.6 * Math.pow(t, .8), t * 7)); }
    this.cone = new THREE.Mesh(new THREE.LatheGeometry(cp, 40), this.coneMat); this.cone.geometry.rotateX(Math.PI / 2); this.cone.position.z = -1.5; this.cone.visible = false; this.cone.frustumCulled = false; this.root.add(this.cone);
  }
  update(p, dt, boost, t) {
    this.root.rotation.set(0, 0, 0); this.root.rotation.order = 'YXZ'; this.root.rotation.y = -p.yaw; this.root.rotation.x = p.pitch; this.body.rotation.z = -p.bank;
    const e = Math.min(1, .35 + boost * .65); this.heat.value = e; this.flameMat.uniforms.uB.value = boost;
    for (const f of this.flames) { f.scale.set(1, 1, (3 + boost * 5.5) * (this.M.id ? 1.15 : 1) * (.95 + .06 * Math.sin(t * 71))); }
    this.stab[0].rotation.x = -p.elev * .3 - p.ail * .25; this.stab[1].rotation.x = -p.elev * .3 + p.ail * .25; if (this.prop) this.prop.material.uniforms.uA.value = t * 31;
  }
}

const ell = (n, f) => Array.from({ length: n }, (_, i) => f(Math.cos(i / n * Math.PI * 2), Math.sin(i / n * Math.PI * 2)));
const pw = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
function regular(g, mat) {
  const SEG = 28;
    const F = [[-10.4, .03, .02, .02, -.12], [-9.9, .2, .13, .11, -.11], [-9, .47, .33, .27, -.07], [-7.8, .8, .56, .43, 0], [-6.4, 1.06, .74, .56, .06], [-5, 1.3, .86, .68, .1], [-3.6, 1.62, .93, .76, .12], [-2.2, 2.15, .97, .8, .12], [0, 2.5, .98, .8, .1], [2.5, 2.55, .9, .74, .08], [5, 2.4, .72, .64, .04], [7, 2.12, .52, .52, .02], [8.3, 1.9, .34, .4, 0]];
  g.loft(F.map(([z, w, t, b, y]) => Array.from({ length: SEG }, (_, i) => { const a = i / SEG * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [w * Math.sign(c) * Math.pow(Math.abs(c), .86), y + (s > 0 ? t : -b) * Math.pow(Math.abs(s), 1.18), z]; })), 0);
  // 등뼈
  g.loft([[-3.2, .5, .5], [-1.5, .62, .42], [1.5, .6, .34], [4.5, .42, .24], [7.4, .1, .05]].map(([z, w, h]) => Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2; return [w * Math.cos(a), .84 - Math.max(0, z) * .045 + h * Math.sin(a), z]; })), 0);
  g.loft([[-7.75, .06, .05, .5], [-7.3, .3, .26, .56], [-6.6, .47, .47, .62], [-5.7, .55, .62, .68], [-4.7, .54, .64, .74], [-3.8, .46, .55, .8], [-2.9, .28, .32, .86]].map(([z, w, h, y]) => Array.from({ length: 20 }, (_, i) => { const a = i / 20 * Math.PI * 2; return [w * Math.cos(a), y + h * Math.sin(a), z]; })), 2);
  for (const e of [-1, 1]) {
    const q = (...P) => P.map(p => mir(p, e)), up = [0, 1, 0];
    // 흡입구
    const I = [[1.12, .34], [2.42, .22], [2.12, -.98], [1.24, -.86]], ring = (z, k = 1, dz = [0, 0, 0, 0]) => I.map(([x, y], i) => [(1.72 + (x - 1.72) * k) * e, -.3 + (y + .3) * k, z + dz[i]]);
    const f = ring(-3.9, 1, [0, .75, 1.15, .4]), o = [ring(-1.6, 1.02), ring(1.4, .95), ring(4.6, .55)];
    [f, ...o].reduce((a, b) => { for (let i = 0; i < 4; i++) { const n = (i + 1) & 3; g.quad(a[i], a[n], b[n], b[i], 0); } return b; });
    const inn = ring(-3.7, .9, [0, .75, 1.15, .4]), deep = ring(-1.2, .8);
    for (let i = 0; i < 4; i++) { const n = (i + 1) & 3; g.quad(f[i], f[n], inn[n], inn[i], 0); g.quad(inn[i], inn[n], deep[n], deep[i], 4); } g.quad(...deep, 4);
    g.wing(...q([1.0, .12, -6.6], [2.2, .1, 0], [2.32, .1, -2.0], [2.5, .1, 0]), .07, .05, up, 1);
    g.wing(...q([2.05, .1, -2.7], [2.2, .08, 5.0], [6.75, -.06, 2.75], [6.75, -.06, 4.05]), .2, .035, up, 1);
    g.wing(...q([6.72, -.06, 2.7], [6.72, -.06, 4.1], [6.82, -.06, 3.1], [6.82, -.06, 4.1]), .06, .03, up, 1);
    g.wing(...q([1.75, .3, 3.5], [1.75, .3, 7.5], [3.15, 3.7, 6.5], [3.15, 3.7, 8.2]), .11, .03, [e, -.41, 0], 6);
    // 노즐
    const cx = .98 * e, noz = (z, r) => Array.from({ length: 18 }, (_, i) => { const a = i / 18 * Math.PI * 2; return [cx + Math.cos(a) * r, Math.sin(a) * r * .92, z]; });
    g.loft([noz(7.2, .86), noz(8.2, .88), noz(8.9, .8), noz(9.55, .64)], 3); g.loft([noz(9.55, .62), noz(9, .66), noz(8.4, .6)], 3);
    const d = noz(8.6, .6); for (let i = 0; i < 18; i++) g.tri(d[i], d[(i + 1) % 18], [cx, 0, 8.6], 5);
    const L = mir([6.83, -.06, 3.35], e); g.loft([.02, .09, .02].map((r, i) => Array.from({ length: 6 }, (_, j) => [L[0] + Math.cos(j * 1.047) * r, L[1] + Math.sin(j * 1.047) * r, L[2] + (i - 1) * .35])), e > 0 ? 7 : 8);
  }
  this.tail(mat, 1.95, .02, 7, [[0, 0, -1.5], [0, 0, 1.5], [2.9, -.05, .9], [2.9, -.05, 2.0]]);
}
// 레이저: F-16 동체와 물방울 캐노피, 아래쪽 쌍 흡입구, 바깥으로 기운 쌍둥이 꼬리날개, 단발 노즐
function lazer(g, mat) {
  const F = [[-9.7, .02, .02, .02, -.06], [-9.2, .17, .15, .13, -.05], [-8.2, .43, .35, .32, -.02], [-7, .67, .54, .5, .02], [-5.6, .86, .68, .66, .06], [-4, 1, .76, .74, .1], [-2, 1.16, .86, .8, .1], [0, 1.28, .9, .84, .08], [2.5, 1.3, .9, .86, .05], [5, 1.2, .9, .88, .02], [6.8, 1.06, .92, .92, 0], [7.9, .98, .94, .94, 0]];
  g.loft(F.map(([z, w, t, b, y]) => ell(28, (c, s) => [w * pw(c, .92), y + (s > 0 ? t : b) * pw(s, 1.05), z])), 0);
  g.loft([[-3.1, .46, .58], [-1.6, .5, .5], [1, .46, .42], [4, .34, .34], [6.8, .12, .16]].map(([z, w, h]) => ell(16, (c, s) => [w * c, .82 + h * s, z])), 0);
  g.loft([[-7.1, .05, .04, .5], [-6.7, .3, .26, .54], [-6, .5, .52, .6], [-5.1, .6, .76, .64], [-4.2, .6, .8, .7], [-3.3, .52, .68, .76], [-2.6, .36, .46, .82]].map(([z, w, h, y]) => ell(22, (c, s) => [w * c, y + h * s, z])), 2);
  g.loft([[-10.9, .015], [-9.6, .035]].map(([z, r]) => ell(6, (c, s) => [c * r, -.06 + s * r, z])), 10);
  const noz = (z, r) => ell(24, (c, s) => [c * r, s * r, z]);
  g.loft([noz(7.6, 1), noz(8.2, .99), noz(8.8, .92), noz(9.4, .78)], 3); g.loft([noz(9.4, .76), noz(8.8, .82), noz(8.2, .78)], 3); const D = noz(8.4, .78); for (let i = 0; i < 24; i++) g.tri(D[i], D[(i + 1) % 24], [0, 0, 8.4], 5);
  for (const e of [-1, 1]) {
    const q = (...P) => P.map(p => mir(p, e)), up = [0, 1, 0];
    const I = [[.42, -.36], [1.5, -.2], [1.42, -1.02], [.5, -1.22]], ring = (z, k = 1, dz = [0, 0, 0, 0], y0 = 0) => I.map(([x, y], i) => [(.95 + (x - .95) * k) * e, -.7 + (y + .7) * k + y0, z + dz[i]]);
    const f = ring(-3.7, 1, [0, .1, .85, .75]), o = [ring(-1.4, 1.04), ring(2.2, .98, undefined, .05), ring(5.8, .5, undefined, .22)];
    [f, ...o].reduce((a, b) => { for (let i = 0; i < 4; i++) { const n = (i + 1) & 3; g.quad(a[i], a[n], b[n], b[i], 0); } return b; });
    const inn = ring(-3.55, .88, [0, .1, .85, .75]), deep = ring(-1.4, .8); for (let i = 0; i < 4; i++) { const n = (i + 1) & 3; g.quad(f[i], f[n], inn[n], inn[i], 0); g.quad(inn[i], inn[n], deep[n], deep[i], 4); } g.quad(...deep, 4);
    g.wing(...q([.62, .14, -6.1], [1.6, .1, .2], [2.0, .1, -1.3], [2.1, .1, .2]), .06, .05, up, 1); // 앞전 확장부
    g.wing(...q([1.05, .1, -1.6], [1.1, .08, 4.1], [5.55, .02, 2.25], [5.55, .02, 3.75]), .17, .04, up, 1);
    g.wing(...q([.85, .6, 3.9], [.85, .6, 7.3], [2.1, 3.7, 6.5], [2.1, 3.7, 7.9]), .1, .03, [e, -.4, 0], 6);
    g.wing(...q([.75, -.75, 4.6], [.75, -.7, 6.6], [1.2, -1.65, 5.6], [1.2, -1.65, 6.7]), .05, .02, [e, .4, 0], 1);
    // 날개끝·날개밑 미사일
    for (const [x, y, z, k] of [[5.68, .02, 1.0, 1], [3.6, -.42, .7, 1.15], [2.35, -.46, .2, 1.15]]) {
      g.loft([[0, .01], [.35, .085], [.9, .1], [3.1, .1], [3.3, .07]].map(([d, r]) => ell(10, (c, s) => [x * e + c * r * k, y + s * r * k, z + d * k - .6])), 10);
      for (const a of [.785, 2.356, 3.927, 5.498]) for (const [d, l, h] of [[2.75, .5, .3], [.75, .25, .2]]) { const c = Math.cos(a), s = Math.sin(a), r = .08; g.quad([x * e + c * r, y + s * r, z + d - .6], [x * e + c * (r + h), y + s * (r + h), z + d + l * .6 - .6], [x * e + c * (r + h), y + s * (r + h), z + d + l - .6], [x * e + c * r, y + s * r, z + d + l - .6], 1); }
      if (x < 5) g.wing(...q([x, .02, z + .1], [x, .02, z + 2], [x, y, z + .3], [x, y, z + 1.7]), .05, .05, [e, 0, 0], 1);
    }
    g.loft([[-6.3, .03], [-5.6, .08], [-4.6, .08], [-4.2, .02]].map(([z, r]) => ell(8, (c, s) => [(.76 + (z + 6.3) * .1) * e + c * r, .22 + s * r, z])), 9); // 기수 양옆 기관포
    const L = [5.62 * e, .02, 3.9]; g.loft([.02, .08, .02].map((r, i) => ell(6, (c, s) => [L[0] + c * r, L[1] + s * r, L[2] + (i - 1) * .3])), e > 0 ? 7 : 8);
  }
  this.tail(mat, 1.0, -.02, 6.6, [[0, 0, -1.5], [0, 0, 1.4], [2.75, -.12, .7], [2.75, -.12, 1.75]]);
}
// 스턴트: 넓적한 기수, 프로펠러, 뒤로 물러난 물방울 캐노피, 앞쪽 고정 바퀴를 단 소형 경주기
function stunt(g, mat, U) {
  const F = [[-3.12, .4, .3, .3, 0], [-3.0, .58, .37, .38, -.01], [-2.5, .66, .43, .46, -.02], [-1.8, .6, .45, .5, -.02], [-1, .5, .46, .5, 0], [0, .46, .46, .48, .02], [1, .38, .4, .4, .06], [2, .25, .28, .28, .12], [3, .12, .17, .16, .18], [3.6, .04, .1, .08, .22]];
  g.loft(F.map(([z, w, t, b, y]) => ell(24, (c, s) => [w * pw(c, .85), y + (s > 0 ? t : b) * pw(s, .95), z])), 0);
  g.loft([[-3.72, .01], [-3.6, .12], [-3.4, .2], [-3.12, .25]].map(([z, r]) => ell(16, (c, s) => [c * r, s * r, z])), 10);
  g.loft([[-.95, .04, .03, .4], [-.7, .22, .19, .42], [-.3, .33, .36, .42], [.2, .35, .44, .42], [.7, .3, .37, .42], [1.3, .17, .2, .42], [1.8, .04, .05, .4]].map(([z, w, h, y]) => ell(18, (c, s) => [w * c, y + h * s, z])), 2);
  for (const e of [-1, 1]) {
    const q = (...P) => P.map(p => mir(p, e)), up = [0, 1, 0];
    const o = [.36 * e, .02]; g.quad([o[0] - .16, .16, -3.08], [o[0] + .16, .16, -3.08], [o[0] + .16, -.14, -3.1], [o[0] - .16, -.14, -3.1], 4); // 냉각구
    g.wing(...q([.35, -.22, -1.25], [.35, -.22, .35], [4.2, -.12, -.85], [4.2, -.12, .12]), .11, .05, up, 1); g.wing(...q([4.2, -.12, -.85], [4.2, -.12, .12], [4.35, -.1, -.5], [4.35, -.1, .1]), .05, .02, up, 1);
    g.wing(...q([.35, -.36, -1.75], [.35, -.36, -1.5], [1.0, -1.05, -1.8], [1.0, -1.05, -1.6]), .035, .03, [e * .7, .7, 0], 0); // 바퀴다리
    g.loft([[-2.25, .02, .03], [-2.05, .11, .15], [-1.7, .13, .19], [-1.3, .08, .12], [-.95, .01, .02]].map(([z, w, h]) => ell(12, (c, s) => [1.0 * e + w * c, -1.12 + h * s, z])), 0);
    const W = d => ell(16, (c, s) => [1.0 * e + d, -1.2 + s * .19, -1.72 + c * .19]); g.loft([W(-.05), W(.05)], 9);
    g.loft([.01, .045, .01].map((r, i) => ell(6, (c, s) => [4.36 * e + c * r, -.1 + s * r, -.3 + (i - 1) * .15])), e > 0 ? 7 : 8);
  }
  g.wing([0, .28, 2.35], [0, .28, 3.65], [0, 1.45, 3.25], [0, 1.45, 3.85], .05, .025, [1, 0, 0], 6);
  g.loft([[2.9, .02], [3.05, .08], [3.2, .08], [3.35, .02]].map(([z, r]) => ell(8, (c, s) => [c * .035, -.16 + s * r, z])), 9);
  this.tail(mat, .08, .22, 3.1, [[0, 0, -.45], [0, 0, .5], [1.25, .03, -.1], [1.25, .03, .42]]);
  // 회전하는 프로펠러 원판
  this.prop = new THREE.Mesh(new THREE.CircleGeometry(1.12, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uA: { value: 0 }, uAmbS: U.uAmbS, uSunCol: U.uSunCol }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 p;uniform float uA;uniform vec3 uAmbS,uSunCol;void main(){float r=length(p)/1.12,a=atan(p.y,p.x);float b=pow(.5+.5*cos(a*2.-uA),14.)+.6*pow(.5+.5*cos(a*2.+uA*.37),10.);float k=(.07+.26*b)*smoothstep(.14,.3,r)*smoothstep(1.,.97,r);vec3 c=mix(vec3(.03),vec3(.8,.35,.02),smoothstep(.88,.9,r));gl_FragColor=vec4(c*(uAmbS+uSunCol*.25)*k,k);}' }));
  this.prop.position.z = -3.36; this.prop.renderOrder = 4; this.body.add(this.prop);
}
