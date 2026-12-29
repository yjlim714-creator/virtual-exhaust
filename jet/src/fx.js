import * as THREE from 'three';
const MAX = 1600;
// 입자(물보라·모래·폭발), 날개끝 비행운, 속도선
export class FX {
  constructor(scene, U, low) {
    this.n = low ? 900 : MAX; this.i = 0; const n = this.n;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.max = new Float32Array(n).fill(1); this.s0 = new Float32Array(n); this.s1 = new Float32Array(n); this.col = new Float32Array(n * 3); this.al = new Float32Array(n); this.drag = new Float32Array(n); this.grav = new Float32Array(n);
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position);
    this.aP = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); this.aC = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', this.aP); g.setAttribute('aC', this.aC);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uNoise: U.uNoise }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aP,aC;varying vec2 v;varying vec4 c;varying float r;void main(){v=position.xy*2.;c=aC;r=float(gl_InstanceID)*.137;float a=r*9.;mat2 m=mat2(cos(a),sin(a),-sin(a),cos(a));vec4 p=viewMatrix*vec4(aP.xyz,1.);p.xy+=m*position.xy*aP.w;c*=smoothstep(1.,6.+aP.w*.45,-p.z);gl_Position=aP.w>0.?projectionMatrix*p:vec4(2.,2.,2.,1.);}`,
      fragmentShader: `uniform sampler2D uNoise;varying vec2 v;varying vec4 c;varying float r;void main(){float d=dot(v,v);if(d>1.)discard;float a=(1.-d);a*=a*smoothstep(.12,.72,texture2D(uNoise,v*.11+r).r+.35*(1.-d));gl_FragColor=c*a;}` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
    // 비행운
    this.TR = 34; const tn = this.TR, tg = new THREE.BufferGeometry(); this.tp = new THREE.BufferAttribute(new Float32Array(tn * 2 * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage); this.ta = new THREE.BufferAttribute(new Float32Array(tn * 2 * 2), 1).setUsage(THREE.DynamicDrawUsage);
    const ix = []; for (let t = 0; t < 2; t++) for (let i = 0; i < tn - 1; i++) { const a = (t * tn + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    tg.setIndex(ix); tg.setAttribute('position', this.tp); tg.setAttribute('a', this.ta);
    this.tc = { value: new THREE.Color(1, 1, 1) };
    this.trail = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { c: this.tc }, vertexShader: `attribute float a;varying float k;void main(){k=a;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragmentShader: `varying float k;uniform vec3 c;void main(){gl_FragColor=vec4(c,k);}` }));
    this.trail.frustumCulled = false; this.trail.renderOrder = 4; scene.add(this.trail);
    this.th = [[], []];
    // 속도선
    const L = this.L = low ? 90 : 170, lg = new THREE.BufferGeometry(), seed = new Float32Array(L * 4 * 3), e = new Float32Array(L * 4 * 2), li = [];
    for (let i = 0; i < L; i++) { const a = [Math.random(), Math.random(), Math.random()]; for (let j = 0; j < 4; j++) { seed.set(a, (i * 4 + j) * 3); e.set([j & 1 ? 1 : -1, j >> 1], (i * 4 + j) * 2); } const b = i * 4; li.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    lg.setIndex(li); lg.setAttribute('position', new THREE.BufferAttribute(seed, 3)); lg.setAttribute('e', new THREE.BufferAttribute(e, 2));
    this.lu = { uD: { value: 0 }, uLen: { value: 1 }, uA: { value: 0 }, uC: { value: new THREE.Vector3() }, c: { value: new THREE.Color(1, 1, 1) } };
    this.lines = new THREE.Mesh(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.lu, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec2 e;uniform float uD,uLen,uA;uniform vec3 uC;varying float k;void main(){float R=170.;vec3 p=vec3((position.x-.5)*R,(position.y-.5)*R*.7,-mod(position.z*R*2.-uD*1.,R*2.)+30.);if(length(p.xy)<9.)p.xy+=normalize(p.xy+.01)*9.;p.z-=e.y*uLen;p.xy+=uC.xy;vec3 d=normalize(p-cameraPosition),s=normalize(cross(d,vec3(0.,0.,1.)));p+=s*e.x*.045;k=uA*(1.-e.y)*smoothstep(-330.,-90.,p.z);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);if(p.y<.5)k=0.;}`,
      fragmentShader: `varying float k;uniform vec3 c;void main(){gl_FragColor=vec4(c*k,1.);}` })); this.lines.frustumCulled = false; this.lines.renderOrder = 6; scene.add(this.lines);
  }
  emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, drag = 1, grav = 0) {
    const i = this.i; this.i = (i + 1) % this.n; this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.col.set([r, g, b], i * 3);
    this.life[i] = this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.al[i] = a; this.drag[i] = drag; this.grav[i] = grav;
  }
  clear() { this.life.fill(0); this.th = [[], []]; }
  // ds: 이번 프레임 전진 거리. 화면 원점이 기체를 따라가므로 모든 것을 뒤로 민다
  update(dt, ds, tips, alpha, cam) {
    const A = this.aP.array, C = this.aC.array;
    for (let i = 0; i < this.n; i++) {
      const L = this.life[i]; if (L <= 0) { A[i * 4 + 3] = 0; continue; }
      this.life[i] = L - dt; const k = i * 3, d = Math.exp(-this.drag[i] * dt);
      this.v[k] *= d; this.v[k + 1] = this.v[k + 1] * d - this.grav[i] * dt; this.v[k + 2] *= d;
      this.p[k] += this.v[k] * dt; this.p[k + 1] = Math.max(.3, this.p[k + 1] + this.v[k + 1] * dt); this.p[k + 2] += this.v[k + 2] * dt + ds;
      const t = 1 - Math.max(0, L - dt) / this.max[i], f = Math.min(1, t * 12) * (1 - t) * (1 - t);
      A[i * 4] = this.p[k]; A[i * 4 + 1] = this.p[k + 1]; A[i * 4 + 2] = this.p[k + 2]; A[i * 4 + 3] = this.life[i] > 0 ? this.s0[i] + (this.s1[i] - this.s0[i]) * Math.sqrt(t) : 0;
      C[i * 4] = this.col[k] * f; C[i * 4 + 1] = this.col[k + 1] * f; C[i * 4 + 2] = this.col[k + 2] * f; C[i * 4 + 3] = this.al[i] * f;
    }
    this.aP.needsUpdate = this.aC.needsUpdate = true;
    const P = this.tp.array, K = this.ta.array, n = this.TR;
    for (let t = 0; t < 2; t++) {
      const h = this.th[t]; for (const q of h) q[2] += ds; const e = tips[t]; h.unshift([e.x, e.y, e.z, alpha]); if (h.length > n) h.pop();
      for (let i = 0; i < n; i++) { const q = h[Math.min(i, h.length - 1)], o = (t * n + i) * 2, w = .035 + i * .006; P.set([q[0] - w, q[1], q[2], q[0] + w, q[1] + w * .5, q[2]], o * 3); K[o] = K[o + 1] = i < h.length ? q[3] * (1 - i / n) * (1 - i / n) : 0; }
    }
    this.tp.needsUpdate = this.ta.needsUpdate = true;
  }
  boom(x, y, z, vz) {
    const R = Math.random;
    for (let i = 0; i < 90; i++) { const a = R() * 6.28, q = 6 + R() * 34, g = .03 + R() * .05; this.emit(x, y + 3, z - 6, Math.cos(a) * q, 6 + R() * 34, Math.sin(a) * q + vz * R() * .2, 2 + R() * 2.4, 8, 34 + R() * 30, g, g, g, .5, 1.5, -3); }
    for (let i = 0; i < 150; i++) { const a = R() * 6.28, b = R() * 1.4, q = 10 + R() * 60, h = R(); this.emit(x + R() * 6 - 3, y + R() * 4, z + R() * 8, Math.cos(a) * Math.cos(b) * q, Math.sin(b) * q, Math.sin(a) * Math.cos(b) * q + vz * R() * .35, .5 + R() * 1.3, 4, 16 + R() * 20, 1.5 * (1.2 - h * .7), .42 * (1 - h * .7), .05 * (1 - h * .6), .6, 2.2, -5); }
    for (let i = 0; i < 110; i++) { const a = R() * 6.28, q = 30 + R() * 130; this.emit(x, y + 2, z, Math.cos(a) * q, 15 + R() * 75, Math.sin(a) * q + vz * .3, .8 + R() * 1.6, .9, .25, 14, 6, 1.4, 0, .5, 55); }
  }
}
