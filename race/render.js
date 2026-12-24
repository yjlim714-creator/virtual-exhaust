// 렌더링 순서: 그림자 → 물웅덩이 반사(5단계) → 본 장면(색 + 법선/깊이) → 번짐 → 단계별 화풍 합성
import * as T from './three.module.min.js';
import * as S from './shaders.js';
import { signTexture, leafTexture } from './world.js';
import { decalTexture, markTexture } from './street.js';

export class Renderer {
  constructor(canvas) {
    this.gl = new T.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' });
    this.gl.autoClear = false; this.extra = []; this.gl.toneMapping = T.NoToneMapping;
    if (!this.gl.extensions.has('EXT_color_buffer_float') && !this.gl.extensions.has('EXT_color_buffer_half_float')) throw new Error('no float target');
    this.scene = new T.Scene(); this.scene.matrixWorldAutoUpdate = true; this.cam = new T.PerspectiveCamera(65, 1, .3, 700);
    this.sun = new T.Vector3(-.10, .30, -.95).normalize(); this.noon = new T.Vector3(-.45,.72,.38).normalize(); this.q = 1; this.qU = 1; this.far = 999; this.ultra = false; this.px = 0;
    this.black = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true;
    const coarse = matchMedia('(pointer:coarse)').matches, depth = n => { const t = new T.WebGLRenderTarget(n, n); t.depthTexture = new T.DepthTexture(n, n, T.UnsignedIntType); return t; };
    this.shadowA = depth(1536); this.shadowB = null; this.shadowN = coarse ? 2048 : 3072; this.sun11 = new T.Vector3(-.359, .499, .789).normalize();
    this.skyW = coarse ? 3072 : 4096; this.skyH = this.skyW / 4; this.skyK = 0; this.skyN = 192;
    const co = { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter };
    this.cube = new T.WebGLCubeRenderTarget(coarse ? 256 : 512, co); this.cube0 = new T.WebGLCubeRenderTarget(4, co); this.cc = new T.CubeCamera(.4, 260, this.cube); this.cc.coordinateSystem = this.gl.coordinateSystem; this.cc.updateCoordinateSystem(); this.face = 0;
    this.sc = new T.OrthographicCamera(-34, 34, 34, -34, 1, 260);
    this.u = { uS0:{value:0}, uS1:{value:0}, uWave:{value:999}, uTime:{value:0}, uDist:{value:0}, uMirror:{value:0}, uSun:{value:this.sun}, uBend:{value:new T.Vector2()},
      uCars:{value:Array.from({length:9},()=>new T.Vector4())}, uBrake:{value:0}, uShadowOn:{value:0}, uReflOn:{value:0}, uSpeed:{value:0}, uRes:{value:new T.Vector2()},
      tShadow:{value:this.shadowA.depthTexture}, uShR:{value:new T.Vector2(1/1536, 68)}, uUp:{value:1}, tSkyT:{value:this.black}, tLeaf:{value:leafTexture()}, tDecal:{value:decalTexture()}, tMark:{value:markTexture()}, uFwd:{value:new T.Vector3()}, uPlume:{value:Array.from({length:9},()=>new T.Vector4())}, tRefl:{value:this.black}, tSign:{value:signTexture()}, uShadowM:{value:new T.Matrix4()}, tEnv:{value:this.cube0.texture}, uEnvOn:{value:0}, uShadowS:{value:0}, uIPV:{value:new T.Matrix4()}, uCam:{value:new T.Vector3()} };
    const mk = (v, f, o) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: v, fragmentShader: f, uniforms: this.u, side: T.DoubleSide, ...o });
    this.mat = mk(S.VERT, S.FRAG); this.depthMat = mk(S.DEPTH_VERT, S.DEPTH_FRAG);
    this.tri = new T.BufferGeometry(); this.tri.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0], 3));
    this.skyMesh = new T.Mesh(this.tri, mk(S.SKY_VERT, S.SKY_FRAG, { depthWrite: false, depthFunc: T.LessEqualDepth })); this.skyMesh.frustumCulled = false; this.skyMesh.renderOrder = 9; this.scene.add(this.skyMesh);
    const pm = (f, u) => new T.ShaderMaterial({ glslVersion: T.GLSL3, vertexShader: S.QUAD_VERT, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.bright = pm(S.BRIGHT, { t:{value:null}, d:{value:new T.Vector2()} }); this.blur = pm(S.BLUR, { t:{value:null}, d:{value:new T.Vector2()} });
    this.fu = { tC:{value:null}, tN:{value:null}, tB1:{value:this.black}, tB2:{value:this.black}, uRes:{value:new T.Vector2()}, uVP:{value:new T.Vector2(.5,.6)}, uTime:this.u.uTime, uK:{value:1}, uSpeed:this.u.uSpeed, uHit:{value:0}, uGlitch:{value:0}, uSunS:{value:new T.Vector3()}, uBoost:{value:0}, uRing:{value:9}, uShadowOn:this.u.uShadowOn, uShadowS:this.u.uShadowS, uShadowM:this.u.uShadowM, tShadow:this.u.tShadow, uIPV:this.u.uIPV, uCam:this.u.uCam, uFwd:this.u.uFwd, uPlume:this.u.uPlume, uFire:{value:new T.Vector4()} };
    this.final = pm(S.FINAL, this.fu); this.bake = pm(S.SKY_BAKE, { uRes:{value:new T.Vector2()} }); this.quad = new T.Mesh(this.tri, this.final); this.quad.frustumCulled = false; this.qs = new T.Scene(); this.qs.add(this.quad); this.qc = new T.Camera();
    this.resize();
  }
  mesh(geo) { const m = new T.Mesh(geo, this.mat); m.frustumCulled = false; return m; }
  resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2); const base = Math.min(dpr, Math.sqrt(1.5e6 / (w * h))) * this.q; let s = base;
    if (this.ultra) { // 4K 단계: PC는 긴 변 3840픽셀, 휴대폰은 화면 원래 해상도까지. 버거우면 qU로 낮춘다
      const long = Math.min(3840, this.gl.capabilities.maxTextureSize) / Math.max(w, h), want = matchMedia('(pointer:coarse)').matches ? Math.min(long, devicePixelRatio || 1) : long;
      s = Math.max(base, Math.min(want, Math.sqrt(8.3e6 / (w * h))) * this.qU);
    }
    const W = Math.max(2, w * s | 0), H = Math.max(2, h * s | 0); this.gl.setPixelRatio(1); this.gl.setSize(W, H, false);
    const o = { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    for (const k of ['main', 'refl', 'b1', 'b1t', 'b2', 'b2t']) this[k]?.dispose();
    this.main = new T.WebGLRenderTarget(W, H, { ...o, count: 2, samples: W * H > 5e6 ? 2 : 4 }); this.main.textures[1].minFilter = this.main.textures[1].magFilter = T.NearestFilter;
    const m = s / base; this.refl = new T.WebGLRenderTarget(W >> 1, H >> 1, { ...o, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); for (const [k, d] of [['b1', 4], ['b1t', 4], ['b2', 10], ['b2t', 10]]) this[k] = new T.WebGLRenderTarget(Math.max(2, W / d / m | 0), Math.max(2, H / d / m | 0), { ...o, depthBuffer: false });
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
  render() {
    const want = [8, 11].some(n => this.u.uS0.value === n || this.u.uS1.value === n); if (want !== this.ultra) { this.ultra = want; this.resize(); }
    const { u, gl } = this, real = [u.uS0.value, u.uS1.value].some(n => n > 5 && n < 9 || n === 11), has = n => u.uS0.value === n || u.uS1.value === n;
    const detail = d => { const on = has(7) || has(8) || has(11); for (const m of this.extra) m.visible = on && m.parent.position.z > -d; if (this.warm) this.warm.visible = true; };
    this.cam.updateMatrixWorld(); this.cam.getWorldDirection(u.uFwd.value); if (has(11)) this.bakeSky(this.skyN); detail(this.far);
    const sh = [u.uS1.value, u.uS0.value].find(n => n === 6 || n === 7 || n === 10 || n === 11); u.uShadowOn.value = sh ? 1 : 0;
    const sp = this.sun.clone().multiplyScalar(500).add(this.cam.position).project(this.cam); this.fu.uSunS.value.set(sp.x * .5 + .5, sp.y * .5 + .5, 1);
    if (sh) {
      const big = sh === 11, W = big ? 55 : 34, cz = big ? -40 : -24, dir = big ? this.sun11 : sh === 7 ? this.sun : this.noon; if (big && !this.shadowB) { this.shadowB = new T.WebGLRenderTarget(this.shadowN, this.shadowN); this.shadowB.depthTexture = new T.DepthTexture(this.shadowN, this.shadowN, T.UnsignedIntType); }
      const rt = big ? this.shadowB : this.shadowA; u.uShR.value.set(1 / rt.width, W * 2); Object.assign(this.sc, { left: -W, right: W, top: W, bottom: -W }); this.sc.updateProjectionMatrix();
      u.uShadowS.value = sh; this.sc.position.set(0, 0, cz).addScaledVector(dir, 130); this.sc.lookAt(0, 0, cz); this.sc.updateMatrixWorld(); u.uShadowM.value.multiplyMatrices(this.sc.projectionMatrix, this.sc.matrixWorldInverse);
      this.skyMesh.visible = false; this.scene.overrideMaterial = this.depthMat; u.tShadow.value = null; gl.setRenderTarget(rt); gl.clear(); gl.render(this.scene, this.sc); this.scene.overrideMaterial = null; this.skyMesh.visible = true; u.tShadow.value = rt.depthTexture;
    }
    const ev = (has(7) || has(8) || has(11)) && !this.noEnv; u.uEnvOn.value = 0; u.uReflOn.value = 0;
    if (!ev) this.face = -6;
    if (ev) { // 차체에 비칠 주변 풍경: 매 프레임 두 면씩 새로 찍는다
      this.cc.position.set(this.px, 1, 0); this.cc.updateMatrixWorld(true); this.player.visible = false; for (const m of this.extra) m.visible = false; u.tEnv.value = this.cube0.texture; u.tRefl.value = this.black;
      const n = this.face < 0 ? 6 : 2; if (this.face < 0) this.face = 0;
      for (let k = 0; k < n; k++) { const f = this.face; this.face = (f + 1) % 6; const c = this.cc.children[f]; this.look(c); gl.setRenderTarget(this.cube, f); gl.clear(); gl.render(this.scene, c); }
      this.player.visible = true; detail(this.far); u.tEnv.value = this.cube.texture; u.uEnvOn.value = 1;
    }
    this.look(this.cam);
    const rf = (has(8) || has(11)) && !this.noRefl; u.uReflOn.value = rf ? 1 : 0;
    if (rf) { u.uMirror.value = 1; u.tRefl.value = this.black; gl.setRenderTarget(this.refl); gl.clear(); detail(150); gl.render(this.scene, this.cam); u.uMirror.value = 0; u.tRefl.value = this.refl.texture; detail(this.far); }
    gl.setRenderTarget(this.main); gl.clear(); gl.render(this.scene, this.cam);
    if (real) {
      const b = (src, dst, tmp) => { this.bright.uniforms.t.value = src; const x = 1 / dst.width, y = 1 / dst.height; for (let k = 0; k < 2; k++) { this.blur.uniforms.t.value = dst.texture; this.blur.uniforms.d.value.set(x * (1 + k), 0); this.pass(this.blur, tmp); this.blur.uniforms.t.value = tmp.texture; this.blur.uniforms.d.value.set(0, y * (1 + k)); this.pass(this.blur, dst); } };
      for (const [d, t] of [[this.b1, this.b1t], [this.b2, this.b2t]]) { this.bright.uniforms.t.value = this.main.textures[0]; this.bright.uniforms.d.value.set(.5 / d.width, .5 / d.height); this.pass(this.bright, d); b(null, d, t); }
      this.fu.tB1.value = this.b1.texture; this.fu.tB2.value = this.b2.texture;
    }
    this.pass(this.final, null);
  }
}
