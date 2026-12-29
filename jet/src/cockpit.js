import * as THREE from 'three';
import { COMMON } from './glsl.js';
import { Geo } from './jet.js';
import { clamp } from './noise.js';
// 1인칭 조종석. 눈이 원점, 앞 = -z, 단위 m.
// 바깥 풍경의 근거리 절단면(1m)보다 가까운 물체라, 깊이를 맨 앞 구간으로 눌러 같은 렌더에 끼워 넣는다.
const NEAR = `vec4 pj(vec4 q){vec4 c=projectionMatrix*q;const float n=.04,f=12.;c.z=(-(f+n)*q.z-2.*f*n)/(f-n);c.z=c.z*.012-.987*c.w;return c;}`;
const VS = `attribute float aPart;varying vec3 vP,vN,vO;varying float vK;${NEAR}
void main(){vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vN=mat3(modelMatrix)*normal;vO=position;vK=aPart;gl_Position=pj(viewMatrix*w);}`;
const FS = COMMON + `varying vec3 vP,vN,vO;varying float vK;uniform vec3 uPaint;
void main(){vec3 V=normalize(cameraPosition-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;int k=int(vK+.5);
  float n=texture2D(uNoise,vO.xz*3.).r,m=texture2D(uNoise,vO.xy*7.+vO.z*3.).r;vec3 a=vec3(.02,.021,.023)*(.75+.5*m);float ro=.82,f0=.035,mt=0.;
  if(k==1){a=vec3(.045,.049,.055)*(.8+.4*m);ro=.6;vec2 g=abs(fract(vO.xy*vec2(7.,8.))-.5);a*=1.-.35*smoothstep(.47,.49,max(g.x,g.y));}
  else if(k==2){a=vec3(.05,.053,.058)*(.8+.4*n);ro=.42;f0=.08;mt=.3;}
  else if(k==3){a=uPaint;ro=.3;f0=.05;}
  else if(k==4){a=vec3(.035,.037,.04)*(.7+.6*m);ro=.7;}
  float ao=smoothstep(-.78,-.24,vO.y)*.85+.15,sh=shadow(vP+uSun*11.,vec3(0.))*(k==1?.12:smoothstep(-.6,-.27,vO.y));
  gl_FragColor=vec4(light(a,N,V,ro,f0,mt,sh,ao),0.);}`; // 알파 0: 후처리의 모션블러에서 빠진다
const keepA = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return [c.getContext('2d'), t]; };
const FONT = '"Saira Condensed","Arial Narrow",sans-serif', G = '#7dffb0';
export class Cockpit {
  constructor(U, defines, M) {
    this.M = M; this.root = new THREE.Group(); this.tick = 0; const st = M.id === 2, lz = M.id === 1;
    const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...U, uPaint: { value: new THREE.Vector3(...(st ? [.4, .4, .385] : [.2, .21, .22])) } }, defines, side: THREE.DoubleSide, blending: THREE.NoBlending });
    const g = new Geo(), arch = (n, f) => Array.from({ length: n }, (_, i) => f(Math.cos(i / n * Math.PI * 2), Math.sin(i / n * Math.PI * 2)));
    // 눈부심 가리개
    const hw = st ? .33 : .43, ht = st ? -.275 : -.27;
    g.loft([[-.6, hw, .05], [-.63, hw + .015, .07], [-.8, hw, .068], [-1.05, hw * .86, .05], [-1.25, hw * .6, .01]].map(([z, w, h]) => arch(36, (c, s) => [w * Math.sign(c) * Math.pow(Math.abs(c), .5), ht - .04 + (s > 0 ? h : -.02) * Math.pow(Math.abs(s), .8) * Math.sign(s) * (s > 0 ? 1 : -1), z])), 0);
    // 계기판과 바닥 쪽 막음판
    g.quad([-.6, -.3, -.66], [.6, -.3, -.66], [.6, -1.1, -.52], [-.6, -1.1, -.52], 1);
    // 측면 턱과 콘솔
    const sx = st ? .4 : .5, sy = lz ? -.33 : st ? -.27 : -.28;
    for (const e of [-1, 1]) {
      const rail = [[sx - .03, sy - .02], [sx, sy + .012], [sx + .07, sy], [sx + .11, sy - .06], [sx + .02, sy - .12]];
      g.loft([-1.35, -.9, -.4, .2, .9].map((z, i) => rail.map(([x, y]) => [e * (x - (i === 0 ? .2 : i === 1 ? .045 : 0)), y - (i === 0 ? .05 : 0), z])), st ? 3 : 2);
      g.quad([e * (sx + .02), sy - .08, -1.1], [e * (sx + .02), sy - .08, .9], [e * (sx + .02), -1.1, .9], [e * (sx + .02), -1.1, -1.1], 4);
      g.quad([e * .26, -.56, -.6], [e * (sx + .05), -.54, -.6], [e * (sx + .05), -.54, .6], [e * .26, -.56, .6], 1);
    }
    const tube = (pts, r, k) => g.loft(pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(0, 0, 1).addScaledVector(t, -t.z).normalize(), v = t.clone().cross(u); return arch(8, (c, s) => [p[0] + (u.x * c + v.x * s) * r, p[1] + (u.y * c + v.y * s) * r, p[2] + (u.z * c + v.z * s) * r * 1.5]); }), k);
    const bow = (ax, ay, z, lean, r, k) => tube(Array.from({ length: 21 }, (_, i) => { const a = i / 20 * Math.PI; return [Math.cos(a) * ax, sy + Math.pow(Math.sin(a), .85) * (ay - sy), z + Math.sin(a) * lean]; }), r, k);
    if (!lz) bow(sx + .035, st ? .36 : .47, st ? -.62 : -.8, st ? .2 : .22, st ? .011 : .017, st ? 3 : 2); // 레이저는 F-16처럼 앞 프레임이 없다
    if (!st) { // 전방 표시창 받침
      g.loft([[-.63, .075], [-.68, .07], [-.82, .05]].map(([z, w]) => [[-w, -.3, z], [w, -.3, z], [w * .9, -.2, z], [-w * .9, -.2, z]]), 1); g.quad([-.075, -.3, -.63], [.075, -.3, -.63], [.0675, -.2, -.63], [-.0675, -.2, -.63], 1);
      for (const e of [-1, 1]) tube([[e * .1, -.26, -.7], [e * .15, -.17, -.7], [e * .162, -.03, -.68], [e * .152, .09, -.66]], .0035, 2);
    }
    this.root.add(this.mesh(g.done(mat)));
    // 화면
    const scr = (w, h, x, y, z, tilt, m) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, z); q.rotation.x = tilt; this.root.add(this.mesh(q)); return q; };
    const T = `varying vec2 vU;varying vec3 vW;${NEAR}void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=pj(viewMatrix*w);}`;
    [this.pc, this.pt] = canvas(768, 256);
    scr(.5, .167, 0, -.415, -.6, -.3, new THREE.ShaderMaterial({ vertexShader: T, fragmentShader: 'varying vec2 vU;uniform sampler2D t;void main(){vec3 c=texture2D(t,vU).rgb;gl_FragColor=vec4(c*c*1.5+.004,0.);}', uniforms: { t: { value: this.pt } }, blending: THREE.NoBlending, side: THREE.DoubleSide }));
    this.hud = null;
    if (!st) {
      [this.hc, this.ht] = canvas(512, 420); this.hu = { t: { value: this.ht }, F: { value: new THREE.Vector3() }, R: { value: new THREE.Vector3() }, Y: { value: new THREE.Vector3() }, uB: { value: 1 } };
      // 고도 사다리는 시선의 실제 고각으로 그려 지평선과 항상 겹친다
      this.hud = scr(.31, .26, 0, -.045, -.67, -.12, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...keepA, uniforms: this.hu, vertexShader: T, fragmentShader: `varying vec2 vU;varying vec3 vW;uniform sampler2D t;uniform vec3 F,R,Y;uniform float uB;
        float seg(float d){float w=fwidth(d);return 1.-smoothstep(w*.7,w*1.7,abs(d));}
        void main(){vec3 d=normalize(vW-cameraPosition);float el=asin(clamp(d.y,-1.,1.))*57.3,fa=dot(d,F);vec2 h=normalize(vec2(F.x,F.z)+1e-4),dh=vec2(d.x,d.z);float az=atan(h.x*dh.y-h.y*dh.x,dot(h,dh))*57.3*sqrt(max(0.,1.-d.y*d.y));
          float n=floor(el/10.+.5),e=el-n*10.,ax=abs(az),lim=n==0.?9.:5.,l=seg(e)*step(2.4,ax)*step(ax,lim)*(n<0.?step(.4,fract(ax*1.4)):1.);
          if(n!=0.)l+=seg(ax-lim)*step(abs(e+sign(n)*.45),.45);
          vec2 q=vec2(dot(d,R),dot(d,Y))/fa*57.3;l+=seg(length(q)-.65);l+=seg(q.y)*step(.65,abs(q.x))*step(abs(q.x),1.9)+seg(q.x)*step(.65,q.y)*step(q.y,1.5);
          vec2 b=min(vU,1.-vU);float m=smoothstep(0.,.05,min(b.x,b.y));float x=texture2D(t,vU).g;
          vec3 c=vec3(.2,1.,.42)*(min(l,1.)*m*(1.-step(.5,texture2D(t,vU).r))+x)*uB*2.6+vec3(.012,.03,.02);gl_FragColor=vec4(c,0.);}` }));
      this.hud.renderOrder = 9;
    }
    // 캐노피 유리의 옅은 반사
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI * .5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, ...keepA, uniforms: { ...U }, vertexShader: `varying vec3 n,p,w;${NEAR}void main(){p=position;n=mat3(modelMatrix)*normal;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=pj(viewMatrix*q);}`,
      fragmentShader: `varying vec3 n,p,w;uniform sampler2D uNoise;uniform vec3 uSun,uSunCol,uHor;void main(){vec3 N=normalize(n),V=normalize(w-cameraPosition);float f=pow(1.-abs(dot(N,V)),3.);float s=texture2D(uNoise,p.xz*vec2(1.3,.22)+.3).r;float g=pow(max(0.,dot(V,uSun)),24.);float sc=smoothstep(.62,.7,texture2D(uNoise,p.xy*vec2(3.,19.)).r);gl_FragColor=vec4(uHor*f*.1*(.4+s)+uSunCol*g*(.012+.05*sc),0.);}` }));
    dome.scale.set(sx + .07, st ? .42 : .6, 2.8); dome.position.y = sy; dome.renderOrder = 8; this.root.add(this.mesh(dome));
    this.root.visible = false;
  }
  mesh(m) { m.frustumCulled = false; m.layers.set(0); return m; }
  // o: 속도·고도 등 표시값, list: 앞쪽 장애물
  update(o, A, X, list) {
    if (this.hud) { const f = X.f, r = X.r, u = X.u; this.hu.F.value.set(f[0], f[1], -f[2]); this.hu.R.value.set(r[0], r[1], -r[2]); this.hu.Y.value.set(u[0], u[1], -u[2]); this.hu.uB.value = o.night ? .55 : 1; }
    if (this.tick++ % 4) return;
    const c = this.pc, T = (x, s, px, py, al = 'center', col = G, k = c) => { k.fillStyle = col; k.font = `700 ${s}px ${FONT}`; k.textAlign = al; k.fillText(x, px, py); };
    c.fillStyle = '#050708'; c.fillRect(0, 0, 768, 256);
    const kmh = Math.round(o.v * 3.6), st = this.M.id === 2, horizon = (x, y, R) => {
      c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.clip(); c.translate(x, y); c.rotate(-A.bank); const p = Math.atan2(Math.sin(A.theta), Math.abs(Math.cos(A.theta))) * R * 1.7, fl = Math.cos(A.theta) < 0; if (fl) c.rotate(Math.PI);
      c.fillStyle = '#2f7fc4'; c.fillRect(-R * 2, -R * 4, R * 4, R * 4 + p); c.fillStyle = '#7a4a22'; c.fillRect(-R * 2, p, R * 4, R * 6); c.fillStyle = '#fff'; c.fillRect(-R * 2, p - 1.5, R * 4, 3); for (let i = -3; i <= 3; i++) if (i) c.fillRect(-R * .22, p + i * R * .296, R * .44, 2); c.restore();
      c.strokeStyle = '#ffc93d'; c.lineWidth = 5; c.beginPath(); c.moveTo(x - R * .6, y); c.lineTo(x - R * .2, y); c.moveTo(x + R * .2, y); c.lineTo(x + R * .6, y); c.stroke(); c.fillStyle = '#ffc93d'; c.fillRect(x - 3, y - 3, 6, 6); };
    if (st) {
      const dial = (x, v, max, n, lab, txt) => { c.strokeStyle = '#cfd6da'; c.lineWidth = 3; for (let i = 0; i <= n; i++) { const a = 2.36 + i / n * 4.71, l = i % 2 ? 92 : 84; c.beginPath(); c.moveTo(x + Math.cos(a) * 102, 128 + Math.sin(a) * 102); c.lineTo(x + Math.cos(a) * l, 128 + Math.sin(a) * l); c.stroke(); if (i % 2 === 0) T(Math.round(i / n * max), 24, x + Math.cos(a) * 66, 136 + Math.sin(a) * 66, 'center', '#cfd6da'); }
        const a = 2.36 + clamp(v / max, 0, 1) * 4.71; c.strokeStyle = '#ff5a1f'; c.lineWidth = 6; c.beginPath(); c.moveTo(x - Math.cos(a) * 16, 128 - Math.sin(a) * 16); c.lineTo(x + Math.cos(a) * 92, 128 + Math.sin(a) * 92); c.stroke(); T(txt, 42, x, 214, 'center', '#fff'); T(lab, 20, x, 238, 'center', '#9aa4aa'); };
      dial(128, kmh, 800, 16, 'km/h', kmh); horizon(384, 128, 108); dial(640, o.alt, 400, 16, 'm', Math.round(o.alt));
    } else {
      // 왼쪽: 추력, 가운데: 자세, 오른쪽: 전방 레이더
      T('BOOST', 24, 24, 40, 'left'); T(Math.round(o.boost * 100) + '%', 40, 232, 46, 'right', '#fff'); c.fillStyle = '#16301f'; c.fillRect(24, 60, 208, 26); c.fillStyle = o.boost > .7 ? '#ff5a1f' : '#ffc93d'; c.fillRect(24, 60, 208 * o.boost, 26);
      T('SPEED', 24, 24, 132, 'left'); T(kmh, 52, 232, 140, 'right', '#fff'); T('ALT', 24, 24, 184, 'left'); T(Math.round(o.alt), 52, 232, 192, 'right', o.alt < 15 ? '#ffc93d' : '#fff'); T(`MACH ${(o.v / 340).toFixed(2)}`, 24, 24, 232, 'left');
      horizon(384, 128, 112);
      c.save(); c.beginPath(); c.rect(528, 14, 226, 228); c.clip(); const mx = (x, d) => 641 + clamp((x - o.x) * Math.cos(o.c) - d * Math.sin(o.c), -400, 400) * .42, my = (x, d) => 226 - ((x - o.x) * Math.sin(o.c) + d * Math.cos(o.c)) * .2;
      c.strokeStyle = '#1f5a38'; c.lineWidth = 2; for (const r of [70, 140, 210]) { c.beginPath(); c.arc(641, 226, r, 3.4, 6.03); c.stroke(); }
      c.fillStyle = '#ff9a4a'; for (const b of list) { if (b.minor) continue; const d = (b.s0 + b.s1) / 2 - o.s; if (d < -20) continue; const x = b.x ?? b.ax; if (!isFinite(x)) continue; c.fillRect(mx(x, d) - 4, my(x, d) - 4, 8, 8); }
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(641, 212); c.lineTo(650, 232); c.lineTo(632, 232); c.fill(); c.restore();
      const h = this.hc; h.clearRect(0, 0, 512, 420); h.fillStyle = '#000'; h.fillRect(0, 0, 512, 420); const box = (x, w, t, l) => { h.fillStyle = '#f00'; h.fillRect(x - 4, 168, w + 8, 66); h.fillStyle = '#000'; h.fillStyle = 'rgb(255,0,0)'; T(t, 72, x + w / 2, 226, 'center', 'rgb(255,255,0)', h); T(l, 26, x + w / 2, 262, 'center', 'rgb(0,220,0)', h); };
      box(14, 120, kmh, 'km/h'); box(378, 120, Math.round(o.alt), 'm'); T(`M ${(o.v / 340).toFixed(2)}`, 32, 20, 390, 'left', 'rgb(0,230,0)', h); T(`×${o.mult}`, 40, 494, 392, 'right', 'rgb(0,230,0)', h);
      h.fillStyle = 'rgb(0,110,0)'; h.fillRect(156, 372, 200, 5); h.fillStyle = 'rgb(0,255,0)'; h.fillRect(156, 364, 200 * o.boost, 16); this.ht.needsUpdate = true;
    }
    c.strokeStyle = '#1b2126'; c.lineWidth = 10; for (const x of [0, 256, 512]) c.strokeRect(x + 5, 5, 246, 246); this.pt.needsUpdate = true;
  }
}
