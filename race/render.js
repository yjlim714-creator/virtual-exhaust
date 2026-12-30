// 렌더링 순서: 그림자 → 물웅덩이 반사(5단계) → 본 장면(색 + 법선/깊이) → 번짐 → 단계별 화풍 합성
import * as T from './three.module.min.js';
import * as S from './shaders.js';
import { signTexture, leafTexture } from './world.js';
import { decalTexture, markTexture } from './street.js';
import { levels, EMPTY } from './lod.js';

const TOP = [0, 1, 2, 12, 5, 9, 13, 10, 14, 15, 6, 7, 8, 11]; // 화풍마다 그 화풍만 담은 가벼운 셰이더를 따로 만든다 (나오는 순서대로)
const GEO = { 9: 4, 10: 6, 11: 9, 12: 2, 13: 4, 14: 6, 15: 6 }, geo = n => GEO[n] ?? n; // shaders.js의 geo()와 같다

export class Renderer {
  constructor(canvas) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' });
    this.gl.autoClear = false; this.extra = []; this.gl.toneMapping = T.NoToneMapping;
    if (!this.gl.extensions.has('EXT_color_buffer_float') && !this.gl.extensions.has('EXT_color_buffer_half_float')) throw new Error('no float target');
    this.scene = new T.Scene(); this.scene.matrixWorldAutoUpdate = true; this.cam = new T.PerspectiveCamera(65, 1, .3, 700);
    this.sun = new T.Vector3(-.10, .30, -.95).normalize(); this.noon = new T.Vector3(-.45,.72,.38).normalize(); this.q = 1; this.qU = .55; this.gpu = 0; this.eco = 0; this.tier = 0; this.ultra = false; this.px = 0; this.items = []; this.fr = new T.Frustum(); this.pv = new T.Matrix4(); this.sp = new T.Sphere();
    this.black = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    const coarse = this.coarse = matchMedia('(pointer:coarse)').matches, depth = n => { const t = new T.WebGLRenderTarget(n, n); t.depthTexture = new T.DepthTexture(n, n, T.UnsignedIntType); return t; };
    this.shadowA = depth(coarse ? 1024 : 1536); this.shadowB = null; this.shadowN = coarse ? 1536 : 3072; this.sun11 = new T.Vector3(-.359, .499, .789).normalize();
    this.skyW = coarse ? 3072 : 4096; this.skyH = this.skyW / 4; this.skyK = 0; this.skyN = 192;
    const co = { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter };
    this.cube = new T.WebGLCubeRenderTarget(coarse ? 256 : 384, co); this.cube0 = new T.WebGLCubeRenderTarget(4, co); this.cc = new T.CubeCamera(.4, 260, this.cube); this.cc.coordinateSystem = this.gl.coordinateSystem; this.cc.updateCoordinateSystem(); this.face = 0;
    this.sc = new T.OrthographicCamera(-34, 34, 34, -34, 1, 260);
    this.u = { uS0:{value:0}, uS1:{value:0}, uWave:{value:999}, uTime:{value:0}, uDist:{value:0}, uMirror:{value:0}, uSun:{value:this.sun}, uBend:{value:new T.Vector2()},
      uCars:{value:Array.from({length:9},()=>new T.Vector4())}, uBrake:{value:0}, uShadowOn:{value:0}, uReflOn:{value:0}, uSpeed:{value:0}, uRes:{value:new T.Vector2()},
      tShadow:{value:this.shadowA.depthTexture}, uShR:{value:new T.Vector2(1/1536, 68)}, uUp:{value:1}, tSkyT:{value:this.black}, tLeaf:{value:leafTexture()}, tDecal:{value:decalTexture()}, tMark:{value:markTexture()}, uFwd:{value:new T.Vector3()}, uPlume:{value:Array.from({length:9},()=>new T.Vector4())}, tRefl:{value:this.black}, tSign:{value:signTexture()}, uShadowM:{value:new T.Matrix4()}, tEnv:{value:this.cube0.texture}, uEnvOn:{value:0}, uShadowS:{value:0}, uIPV:{value:new T.Matrix4()}, uCam:{value:new T.Vector3()}, uLite:{value:0}, uRL:{value:0} };
    const lite = coarse ? { LITE: 1 } : {};
    const mk = (v, f, o) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: v, fragmentShader: f, uniforms: this.u, side: T.DoubleSide, ...o, defines: { ...lite, ...o?.defines } });
    this.mat = mk(S.VERT, S.FRAG); this.solid = mk(S.VERT, S.FRAG, { defines: { SOLID: 1 } }); this.depthO = mk(S.DEPTH_VERT, 'precision highp float; out vec4 o; void main(){ o=vec4(1.); }'); this.depthMat = mk(S.DEPTH_VERT, S.DEPTH_FRAG);
    this.mats = [this.mat, this.mat]; this.fix = {}; for (const n of TOP) this.fix[n] = { o: mk(S.VERT, S.FRAG, { defines: { SOLID: 1, FIX: n + '.' } }), c: mk(S.VERT, S.FRAG, { defines: { FIX: n + '.' } }), ready: false };
    this.sets = { mix: [this.mat, this.mat] }; for (const n of TOP) this.sets[n] = [this.fix[n].o, this.fix[n].c]; this.tri = new T.BufferGeometry(); this.tri.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0], 3));
    this.skyMesh = new T.Mesh(this.tri, mk(S.SKY_VERT, S.SKY_FRAG, { depthWrite: false, depthFunc: T.LessEqualDepth })); this.skyMesh.frustumCulled = false; this.skyMesh.renderOrder = 9; this.scene.add(this.skyMesh);
    const pm = (f, u) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: S.QUAD_VERT, fragmentShader: f, uniforms: u, defines: { ...lite }, depthTest: false, depthWrite: false });
    this.bright = pm(S.BRIGHT, { t:{value:null}, d:{value:new T.Vector2()} }); this.blur = pm(S.BLUR, { t:{value:null}, d:{value:new T.Vector2()} });
    this.fu = { tC:{value:null}, tN:{value:null}, tB1:{value:this.black}, tB2:{value:this.black}, uRes:{value:new T.Vector2()}, uVP:{value:new T.Vector2(.5,.6)}, uTime:this.u.uTime, uK:{value:1}, uSpeed:this.u.uSpeed, uHit:{value:0}, uGlitch:{value:0}, uSunS:{value:new T.Vector3()}, uBoost:{value:0}, uRing:{value:9}, uShadowOn:this.u.uShadowOn, uShadowS:this.u.uShadowS, uShadowM:this.u.uShadowM, tShadow:this.u.tShadow, uIPV:this.u.uIPV, uCam:this.u.uCam, uFwd:this.u.uFwd, uPlume:this.u.uPlume, uFire:{value:new T.Vector4()}, uEye:{value:new T.Vector2()}, uRush:{value:new T.Vector2(9, 0)}, uZone:{value:new T.Vector4(0, 9, 1, 0)} };
    this.final = pm(S.FINAL, this.fu); for (const n of TOP) { const m = this.fix[n].f = pm(S.FINAL, this.fu); m.defines = { ...lite, FIX: n + '.' }; } this.bake = pm(S.SKY_BAKE, { uRes:{value:new T.Vector2()} }); this.quad = new T.Mesh(this.tri, this.final); this.quad.frustumCulled = false; this.qs = new T.Scene(); this.qs.add(this.quad); this.qc = new T.Camera();
    this.resize();
  }
  // cells: 멀어졌을 때 점을 모으는 칸 크기 두 가지(m). near: 어느 거리부터 줄일지. r: 겉크기, z: 중심이 앞쪽으로 치우친 거리
  mesh(geo, o) {
    const m = new T.Mesh(geo, this.mat); m.frustumCulled = false; if (!o) return m;
    m.material = this.mats; m.userData.lod = { L: levels(geo, o.cells || []), r: 5, z: 0, near: [30, 75], ...o }; m.geometry = m.userData.lod.L.lo; this.items.push(m); return m;
  }
  // 이번에 그릴 모델 고르기. mode: main 본 장면, shadow, cube 주변 풍경, refl 바닥 반사
  // 화풍이 바뀌는 동안에는 경계 너머(새 화풍), 안쪽(이전 화풍), 걸친 것을 따로 골라 무거운 모델과 셰이더를 겹쳐 쓰지 않는다
  pick(mode, cam) {
    const S0 = this.u.uS0.value, S1 = this.u.uS1.value, W = mode !== 'shadow' && S0 !== S1 ? this.u.uWave.value : null, set = n => this.fix[n]?.ready ? this.sets[n] : this.sets.mix;
    const g = geo, a = g(this.u.uS0.value), b = g(this.u.uS1.value), hi = mode === 'shadow' ? geo(this.u.uShadowS.value) > 6 : a > 6 && b > 6, lo = mode === 'shadow' ? !hi : a <= 6 && b <= 6;
    const cull = mode !== 'main' && mode !== 'refl'; if (cull) this.fr.setFromProjectionMatrix(this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const cz = this.cam.position.z, eco = this.eco;
    for (const m of this.items) {
      const { L, r, z, near, extra } = m.userData.lod, p = (extra ? m.parent : m).position, front = -p.z - (z ? 0 : r); // front: 가장 가까운 면까지의 거리
      let only = null; if (W !== null) { const nr = -p.z - (z ? 0 : r) - 4, fr = -p.z + (z ? 2 * z : r) + 4; only = nr > W ? S1 : fr < W ? S0 : null; } m.material = W === null ? this.mats : only === null ? this.sets.mix : set(only);
      const H = only === null ? hi : g(only) > 6, Q = only === null ? lo : !H; let G = Q ? L.lo : L.all, k = front > near[1] ? 2 : front > near[0] ? 1 : 0; if (mode !== 'main') k = Math.max(k, front < (this.coarse ? 14 : 40) ? 1 : 2); else if (eco && front > 8) k = Math.min(2, k + 1);
      if (H || extra) G = L.hi[k];
      if (!cull && p.z - 2 * z - (z ? 0 : r) > cz || extra && (Q || mode === 'cube' || front > (mode === 'refl' ? 110 : eco ? 230 : 999))) G = EMPTY;
      if (this.coarse && mode === 'refl' && front > 140) G = EMPTY; // 먼 곳의 바닥 반사는 거의 보이지 않는다
      if (G !== EMPTY && cull) { this.sp.center.set(p.x, 1, p.z - z); this.sp.radius = r; if (!this.fr.intersectsSphere(this.sp)) G = EMPTY; }
      if (this.warm === m && mode === 'main') G = L.hi[0];
      m.geometry = G;
    }
  }
  setMats(o, c) { this.mats[0] = o; this.mats[1] = c; }
  // 최고 화풍용 셰이더를 뒤에서 미리 준비한다. 끝날 때까지는 여러 화풍이 다 든 셰이더로 그린다
  async prepare() {
    const s = new T.Scene(), m = new T.Mesh(this.tri, this.mat); m.frustumCulled = false; s.add(m);
    const go = async (mat, rt) => { m.material = mat; const old = this.gl.getRenderTarget(); this.gl.setRenderTarget(rt); const p = this.gl.compileAsync(s, this.qc); this.gl.setRenderTarget(old); await p; await new Promise(r => setTimeout(r, 50)); };
    for (const n of TOP) { const f = this.fix[n]; await go(f.o, this.main); await go(f.c, this.main); await go(f.f, null); f.ready = true; }
  }
  resize() {
    this.dirty = false; const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2); const base = Math.min(dpr, Math.sqrt((this.coarse ? 8.5e5 : 1.5e6) / (w * h))) * this.q; let s = base;
    if (this.ultra) { // 4K 단계: PC는 긴 변 3840픽셀, 휴대폰은 화면 원래 해상도까지. 가볍게 시작해서 여유가 있으면 qU를 올린다
      const long = Math.min(3840, this.gl.capabilities.maxTextureSize) / Math.max(w, h), want = matchMedia('(pointer:coarse)').matches ? Math.min(long, devicePixelRatio || 1) : long;
      s = Math.min(want, Math.sqrt(8.3e6 / (w * h))) * this.qU;
    }
    const W = Math.max(2, w * s | 0), H = Math.max(2, h * s | 0); this.gl.setPixelRatio(1); this.gl.setSize(W, H, false);
    const o = { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    for (const k of ['main', 'refl', 'b1', 'b1t', 'b2', 'b2t']) this[k]?.dispose();
    this.main = new T.WebGLRenderTarget(W, H, { ...o, count: 2, samples: this.eco > 1 ? 0 : this.tier || this.coarse ? 2 : 4 }); this.main.textures[1].minFilter = this.main.textures[1].magFilter = T.NearestFilter;
    const m = Math.max(1, s / base), rk = Math.min(.5, Math.sqrt(4.5e5 / (W * H))); this.u.uRL.value = Math.log2(.5 / rk); this.refl = new T.WebGLRenderTarget(W * rk | 0, H * rk | 0, { ...o, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); for (const [k, d] of [['b1', 4], ['b1t', 4], ['b2', 10], ['b2t', 10]]) this[k] = new T.WebGLRenderTarget(Math.max(2, W / d / m | 0), Math.max(2, H / d / m | 0), { ...o, depthBuffer: false });
    this.u.uRes.value.set(W, H); this.fu.uRes.value.set(W, H); this.fu.uK.value = s * Math.max(.8, Math.min(1.35, Math.min(w, h) / 480)); this.fu.tC.value = this.main.textures[0]; this.fu.tN.value = this.main.textures[1];
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  get skyReady() { return this.skyK >= this.skyN; }
  bakeSky(n) { // 최고 단계의 하늘을 여러 프레임에 나눠 굽는다
    if (!this.skyRT) this.skyRT = new T.WebGLRenderTarget(this.skyW, this.skyH, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false });
    const w = Math.ceil(this.skyW / this.skyN), rt = this.skyRT; rt.scissorTest = true;
    while (n-- > 0 && !this.skyReady) { rt.scissor.set(this.skyK++ * w, 0, w, this.skyH); this.pass(this.bake, rt); }
    if (this.skyReady) { rt.scissorTest = false; this.u.tSkyT.value = rt.texture; }
  }
  pass(mat, target) { this.quad.material = mat; this.gl.setRenderTarget(target); this.gl.render(this.qs, this.qc); }
  look(c) { this.u.uCam.value.setFromMatrixPosition(c.matrixWorld); this.u.uIPV.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).invert(); }
  // 그래픽칩이 한 장 그리는 데 걸린 시간(ms). 지원하지 않는 기기에서는 gpu가 0으로 남는다
  clock(on) {
    const g = this.gl.getContext(), x = this.tx ??= g.getExtension('EXT_disjoint_timer_query_webgl2') || 0; if (!x) return;
    if (!on) { if (this.tq?.on) { g.endQuery(x.TIME_ELAPSED_EXT); this.tq.on = false; } return; }
    const t = this.tq; if (t) { if (!g.getQueryParameter(t.q, g.QUERY_RESULT_AVAILABLE)) return; const ms = g.getQueryParameter(t.q, g.QUERY_RESULT) / 1e6; if (!g.getParameter(x.GPU_DISJOINT_EXT) && ms > .1 && ms < 500) this.gpu = this.gpu ? this.gpu * .9 + ms * .1 : ms; g.deleteQuery(t.q); }
    this.tq = { q: g.createQuery(), on: true }; g.beginQuery(x.TIME_ELAPSED_EXT, this.tq.q);
  }
  render() {
    if (this.dirty) this.resize(); // 크기를 바꾸면 화면이 지워지므로, 반드시 새 그림을 그리기 바로 앞에서만 한다
    const want = !this.coarse && [8, 11].some(n => this.u.uS0.value === n || this.u.uS1.value === n); const tier = want ? 2 : !this.coarse && this.u.uS1.value === 7 ? 1 : 0; // 휴대폰은 화풍이 바뀌어도 화면 크기를 그대로 둔다 (바꿀 때 끊긴다)
    if (tier !== this.tier) { this.tier = tier; this.ultra = want; this.resize(); }
    const { u, gl } = this, real = [u.uS0.value, u.uS1.value].some(n => n > 5 && n < 9 || n === 11), has = n => u.uS0.value === n || u.uS1.value === n, still = u.uS0.value === u.uS1.value, F = still ? this.fix[u.uS1.value] : null, fx = F && F.ready ? F : null, O = fx ? fx.o : still ? this.solid : this.mat, C = fx ? fx.c : this.mat;
    this.clock(true); this.cam.updateMatrixWorld(); this.cam.getWorldDirection(u.uFwd.value); if (has(11)) this.bakeSky(this.skyN);
    const near = u.uWave.value > 25; const sh = (near ? [u.uS0.value, u.uS1.value] : [u.uS1.value, u.uS0.value]).find(n => n === 6 || n === 7 || n === 10 || n === 11 || n > 13); u.uShadowOn.value = sh ? 1 : 0;
    const sp = this.sun.clone().multiplyScalar(500).add(this.cam.position).project(this.cam); this.fu.uSunS.value.set(sp.x * .5 + .5, sp.y * .5 + .5, 1);
    if (sh) {
      const big = sh === 11, W = big ? 55 : 34, cz = big ? -40 : -24, dir = big ? this.sun11 : sh === 7 || sh === 15 ? this.sun : this.noon; if (big && !this.shadowB) { this.shadowB = new T.WebGLRenderTarget(this.shadowN, this.shadowN); this.shadowB.depthTexture = new T.DepthTexture(this.shadowN, this.shadowN, T.UnsignedIntType); }
      const rt = big ? this.shadowB : this.shadowA; u.uShR.value.set(1 / rt.width, W * 2); Object.assign(this.sc, { left: -W, right: W, top: W, bottom: -W }); this.sc.updateProjectionMatrix();
      u.uShadowS.value = sh; this.sc.position.set(0, 0, cz).addScaledVector(dir, 130); this.sc.lookAt(0, 0, cz); this.sc.updateMatrixWorld(); u.uShadowM.value.multiplyMatrices(this.sc.projectionMatrix, this.sc.matrixWorldInverse);
      this.skyMesh.visible = false; this.setMats(this.depthO, this.depthMat); for (const m of this.loose || []) m.userData.v = m.visible, m.visible = false; this.pick('shadow', this.sc); u.tShadow.value = null; gl.setRenderTarget(rt); gl.clear(); gl.render(this.scene, this.sc); for (const m of this.loose || []) m.visible = m.userData.v; this.skyMesh.visible = true; u.tShadow.value = rt.depthTexture;
    }
    this.setMats(O, C); const ev = (has(7) || has(8) || has(11)) ; u.uEnvOn.value = 0; u.uReflOn.value = 0;
    if (!ev) this.face = -6;
    if (ev) { // 차체에 비칠 주변 풍경: 매 프레임 한 면씩 새로 찍는다
      this.cc.position.set(this.px, 1, 0); this.cc.updateMatrixWorld(true); this.player.visible = false; u.uLite.value = 1; u.tEnv.value = this.cube0.texture; u.tRefl.value = this.black;
      // 휴대폰은 처음에도 한 면씩 나눠 찍고(여섯 면이 다 찰 때까지는 쓰지 않는다), 그 뒤로는 두 장에 한 번만 찍는다
      const lite = this.coarse, n = lite ? (this.face < 0 || (this.odd = !this.odd) ? 1 : 0) : this.face < 0 ? 6 : 1; if (!lite && this.face < 0) this.face = 0;
      for (let k = 0; k < n; k++) { const f = (this.face + 6) % 6; this.face = this.face < 0 ? this.face + 1 : (f + 1) % 6; const c = this.cc.children[f]; this.pick('cube', c); this.look(c); gl.setRenderTarget(this.cube, f); gl.clear(); gl.render(this.scene, c); }
      this.player.visible = true; u.uLite.value = 0; if (this.face >= 0) { u.tEnv.value = this.cube.texture; u.uEnvOn.value = 1; }
    }
    this.look(this.cam);
    const rf = (has(8) || has(11)) && this.eco < 2; u.uReflOn.value = rf ? 1 : 0;
    if (rf) { u.uMirror.value = 1; u.tRefl.value = this.black; u.uLite.value = 1; this.pick('refl', this.cam); gl.setRenderTarget(this.refl); gl.clear(); gl.render(this.scene, this.cam); u.uLite.value = u.uMirror.value = 0; u.tRefl.value = this.refl.texture; }
    this.pick('main', this.cam);
    gl.setRenderTarget(this.main); gl.clear(); gl.render(this.scene, this.cam);
    if (real) {
      const b = (src, dst, tmp) => { this.bright.uniforms.t.value = src; const x = 1 / dst.width, y = 1 / dst.height; for (let k = 0; k < 2; k++) { this.blur.uniforms.t.value = dst.texture; this.blur.uniforms.d.value.set(x * (1 + k), 0); this.pass(this.blur, tmp); this.blur.uniforms.t.value = tmp.texture; this.blur.uniforms.d.value.set(0, y * (1 + k)); this.pass(this.blur, dst); } };
      for (const [d, t] of [[this.b1, this.b1t], [this.b2, this.b2t]]) { this.bright.uniforms.t.value = this.main.textures[0]; this.bright.uniforms.d.value.set(.5 / d.width, .5 / d.height); this.pass(this.bright, d); b(null, d, t); }
      this.fu.tB1.value = this.b1.texture; this.fu.tB2.value = this.b2.texture;
    }
    this.pass(fx ? fx.f : this.final, null); this.clock(false);
  }
}
