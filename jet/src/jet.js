import * as THREE from 'three';
import { COMMON } from './glsl.js';
// 전투기: 앞 = -z. 단면을 이어 붙인 동체 + 판 형태의 날개
const JET_VS = /* glsl */`attribute float aPart;varying vec3 vP,vN,vO;varying float vK;
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*normal;vO=position;vK=aPart;gl_Position=projectionMatrix*viewMatrix*w;}`;
const JET_FS = COMMON + /* glsl */`
varying vec3 vP,vN,vO;varying float vK;uniform float uHeat;
float ln(float x,float w){float f=abs(fract(x-.5)-.5),e=fwidth(x);return 1.-smoothstep(w,w+e,f)*1.;}
void main(){
  vec3 P=vP-cameraPosition,V=-normalize(P),N=normalize(vN);if(dot(N,V)<-.25)N=-N;int k=int(vK+.5);
  vec4 n=texture2D(uNoise,vO.xz/9.),n2=texture2D(uNoise,vO.zx/2.3);
  vec3 a=mix(vec3(.05,.056,.064),vec3(.1,.11,.123),smoothstep(.47,.53,texture2D(uNoise,vO.xz/31.+.17).r+.02*(n2.r-.5)));
  float ro=.36+.2*n.r,f0=.09,mt=.35,ao=1.;vec3 em=vec3(0.);
  if(k==0||k==1){
    float w=.004,p=max(ln(vO.z*.62+.2*step(1.1,abs(vO.x)),w),ln((abs(vO.x)-abs(vO.z)*.08*float(k))*.8+.3,w));
    a*=1.-.42*p*exp(-length(P)/40.);a*=.86+.28*n2.r;
    a=mix(a,vec3(.045),smoothstep(5.,8.6,vO.z)*.55*(k==0?1.:0.));
    if(k==0&&vO.z<-8.6)a=vec3(.05,.052,.058);
  }else if(k==2){ // 캐노피
    a=vec3(.025,.02,.012);ro=.05;f0=.32;mt=0.;float fr=1.-smoothstep(.06,.085,abs(vO.z+5.72));a=mix(a,vec3(.07),fr);ro=mix(ro,.5,fr);em=vec3(.05,.032,.008);
  }else if(k==3){a=vec3(.16,.14,.13)*(.6+.8*n2.r);ro=.33;mt=.9;float r=smoothstep(8.3,9.7,vO.z);em=vec3(1.5,.3,.05)*r*r*r*uHeat*.4;}
  else if(k==4){a=vec3(.006);ro=.95;f0=.0;mt=0.;}
  else if(k==5){em=mix(vec3(.6,.1,.02),vec3(3.2,1.9,1.2),uHeat)*(.3+uHeat*.8);a=vec3(0.);}
  else if(k==6){a=mix(a,vec3(.62,.05,.025),step(2.75,vO.y)*step(vO.y,3.12));a*=.9+.2*n2.r;}
  else if(k==7){em=vec3(.25,3.4,1.1);}else if(k==8){em=vec3(4.2,.16,.1);}
  vec3 c=light(a,N,V,ro,f0,mt,shadow(vP,N*.6),ao)+em;
  gl_FragColor=vec4(c,1.);
}`;
class Geo {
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
  constructor(uniforms, defines) {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.heat = { value: .5 };
    const mat = new THREE.ShaderMaterial({ vertexShader: JET_VS, fragmentShader: JET_FS, uniforms: { ...uniforms, uHeat: this.heat }, defines, side: THREE.DoubleSide });
    this.mat = mat;
    const g = new Geo(), SEG = 28;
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
    this.body.add(g.done(mat));
    this.stab = [-1, 1].map(e => {
      const s = new Geo(); s.wing(...[[0, 0, -1.5], [0, 0, 1.5], [2.9, -.05, .9], [2.9, -.05, 2.0]].map(p => mir(p, e)), .1, .025, [0, 1, 0], 1);
      const m = s.done(mat); m.position.set(1.95 * e, .02, 7.0); this.body.add(m); return m;
    });
    // 애프터버너 불꽃
    this.flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: uniforms.uTime, uB: { value: .5 } },
      vertexShader: `varying vec2 vU;varying float vF;uniform float uB;void main(){vU=uv;vec3 p=position;float t=1.-uv.y;p.z*=1.;vec4 w=modelMatrix*vec4(p,1.);vec3 n=normalize(mat3(modelMatrix)*normal);vF=abs(dot(n,normalize(cameraPosition-w.xyz)));gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying vec2 vU;varying float vF;uniform float uT,uB;void main(){float t=vU.y;float d=.5+.5*cos(t*(30.-8.*uB)-.6);d=pow(d,3.)*exp(-t*2.2);float fl=.88+.12*sin(uT*90.+t*20.);vec3 c=mix(vec3(1.,.52,.2),vec3(.32,.42,1.),smoothstep(.0,.55,t));float a=pow(vF,1.6)*(exp(-t*3.3)*1.1+d*1.8)*(1.-t)*fl;gl_FragColor=vec4(c*a*(.7+1.7*uB),1.);}` });
    this.flames = [-1, 1].map(e => {
      const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(.56 * (1 + .25 * Math.sin(t * 3)) * (1 - t * t * .93), t)); }
      const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), this.flameMat); m.geometry.rotateX(Math.PI / 2); m.position.set(.98 * e, 0, 8.75); m.frustumCulled = false; this.body.add(m); return m;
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
    for (const f of this.flames) { f.scale.set(1, 1, (3 + boost * 5.5) * (.95 + .06 * Math.sin(t * 71))); }
    this.stab[0].rotation.x = -p.elev * .3 - p.ail * .25; this.stab[1].rotation.x = -p.elev * .3 + p.ail * .25;
  }
}
