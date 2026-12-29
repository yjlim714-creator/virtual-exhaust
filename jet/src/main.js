import * as THREE from 'three';
import { seedNoise, rng, clamp, lerp, smooth } from './noise.js';
import { path, pathD, height, weights, route, zoneAt, zoneStart, zoneType, CHUNK } from './terrain.js';
import { detailTexture } from './textures.js';
import { World, dist } from './world.js';
import { GROUND_VS, GROUND_FS, PROP_VS, PROP_FS, WATER_VS, WATER_FS, SKY_VS, SKY_FS, TREE_VS, TREE_FS } from './glsl.js';
import { applySky } from './sky.js';
import { Jet } from './jet.js';
import { Post } from './post.js';
import { FX } from './fx.js';
import { Sound } from './audio.js';

const $ = i => document.getElementById(i), Q = new URLSearchParams(location.search);
const touch = matchMedia('(pointer:coarse)').matches, low = Q.has('low') || (touch && !Q.has('high'));
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('jet.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('jet.' + k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } } };

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' }); }
catch { $('nogl').hidden = false; $('menu').hidden = true; throw new Error('WebGL2 unavailable'); }
renderer.autoClear = true; renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

// ---- 노이즈 텍스처: R/G 구름 무늬, BA 노멀 ----
function noiseTexture() {
  const n = 512, r = rng(77), lat = [4, 8, 16, 32, 64, 128].map(k => { const a = new Float32Array(k * k); for (let i = 0; i < a.length; i++) a[i] = r(); return [k, a]; });
  const R = new Float32Array(n * n), G = new Float32Array(n * n);
  const add = (o, [k, a], amp, sh) => { for (let y = 0; y < n; y++) { const v = y / n * k, y0 = v | 0; let f = v - y0; f = f * f * (3 - 2 * f); const A = ((y0 + sh) % k) * k, B = ((y0 + 1 + sh) % k) * k; for (let x = 0; x < n; x++) { const u = x / n * k, x0 = u | 0; let e = u - x0; e = e * e * (3 - 2 * e); const x1 = (x0 + 1) % k; o[y * n + x] += amp * ((a[A + x0] * (1 - e) + a[A + x1] * e) * (1 - f) + (a[B + x0] * (1 - e) + a[B + x1] * e) * f); } } };
  lat.forEach((l, i) => { add(R, l, .5 ** (i + 1), 0); add(G, l, i < 2 ? .1 : .5 ** (i - 1) * .8, 3); });
  const norm = a => { let lo = 1e9, hi = -1e9; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) / (hi - lo); };
  norm(R); norm(G); const D = new Uint8Array(n * n * 4), at = (x, y) => G[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; D[i * 4] = R[i] * 255; D[i * 4 + 1] = G[i] * 255; D[i * 4 + 2] = clamp(.5 - (at(x + 1, y) - at(x - 1, y)) * 3.2, 0, 1) * 255; D[i * 4 + 3] = clamp(.5 - (at(x, y + 1) - at(x, y - 1)) * 3.2, 0, 1) * 255; }
  const t = new THREE.DataTexture(D, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = low ? 2 : 8; t.needsUpdate = true; return t;
}
const v3 = () => ({ value: new THREE.Vector3() }), f1 = v => ({ value: v });
const U = { uSun: v3(), uSunCol: v3(), uZen: v3(), uHor: v3(), uGlow: v3(), uAmbS: v3(), uAmbG: v3(), uFog: f1(.0002), uNight: f1(0), uTime: f1(0), uStars: f1(0), uCloud: f1(.5), uOrg: v3(), uNoise: f1(noiseTexture()), uDet: f1(detailTexture(low ? 512 : 1024, low ? 3 : 8)), uShadow: f1(null), uShadowM: f1(new THREE.Matrix4()) };
const SH = low ? 1024 : 2048, defines = { SHADOW: SH };
const mat = (vs, fs, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { ...U, ...(o.u || {}) }, defines, side: o.side ?? THREE.FrontSide, ...(o.d ? { defines: { ...defines, ...o.d } } : {}) });
const mats = { ground: mat(GROUND_VS, GROUND_FS, { side: THREE.DoubleSide }), props: mat(PROP_VS, PROP_FS, { side: THREE.DoubleSide }), tree: mat(TREE_VS, TREE_FS, { side: THREE.DoubleSide }), stone: mat(TREE_VS, TREE_FS, { d: { ROCKY: 1 } }) };
const jetU = { value: new THREE.Vector4() }, water = mat(WATER_VS, WATER_FS, { u: { uJet: jetU } });

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(66, 1, 1, 9000);
const sea = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000, 8, 8).rotateX(-Math.PI / 2), water); sea.renderOrder = 2; sea.frustumCulled = false; scene.add(sea);
const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, uniforms: U, side: THREE.BackSide, depthWrite: false })); dome.material.depthFunc = THREE.LessEqualDepth; dome.renderOrder = 3; dome.frustumCulled = false; scene.add(dome);
mats.ground.depthTest = true;
const world = new World(scene, mats, { low }), jet = new Jet(U, defines), fx = new FX(scene, U, low), post = new Post(renderer, low), snd = new Sound();
scene.add(jet.root);

// ---- 그림자 ----
const shRT = new THREE.WebGLRenderTarget(SH, SH, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); shRT.depthTexture = new THREE.DepthTexture(SH, SH, THREE.UnsignedIntType); shRT.depthTexture.compareFunction = THREE.LessEqualCompare; shRT.depthTexture.minFilter = shRT.depthTexture.magFilter = THREE.LinearFilter; U.uShadow.value = shRT.depthTexture;
const shCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 3000); shCam.layers.set(1);
const shMat = new THREE.ShaderMaterial({ vertexShader: `void main(){vec4 p=vec4(position,1.);
#ifdef USE_INSTANCING
p=instanceMatrix*p;
#endif
gl_Position=projectionMatrix*viewMatrix*modelMatrix*p;}`, fragmentShader: 'void main(){gl_FragColor=vec4(1.);}', side: THREE.DoubleSide });
const BI = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3();
function shadows() {
  const E = 340, sun = U.uSun.value, c = vA.set(P.x, Math.max(0, P.y - 40), -250);
  shCam.left = shCam.bottom = -E; shCam.right = shCam.top = E; shCam.updateProjectionMatrix();
  shCam.position.copy(c).addScaledVector(sun, 1500); shCam.lookAt(c); shCam.updateMatrixWorld();
  // 원점이 계속 움직이므로 월드 기준 격자에 맞춰 그림자 떨림을 막는다
  const tx = 2 * E / SH, r = vB.setFromMatrixColumn(shCam.matrixWorld, 0), u = vC.setFromMatrixColumn(shCam.matrixWorld, 1), wz = c.z - P.s;
  const a = c.x * r.x + c.y * r.y + wz * r.z, b = c.x * u.x + c.y * u.y + wz * u.z;
  shCam.position.addScaledVector(r, Math.round(a / tx) * tx - a).addScaledVector(u, Math.round(b / tx) * tx - b); shCam.updateMatrixWorld();
  U.uShadowM.value.copy(BI).multiply(shCam.projectionMatrix).multiply(shCam.matrixWorldInverse);
  scene.overrideMaterial = shMat; U.uShadow.value = null; renderer.setRenderTarget(shRT); renderer.render(scene, shCam); scene.overrideMaterial = null; U.uShadow.value = shRT.depthTexture;
}

// ---- 상태 ----
const P = { s: 0, u: 0, x: 0, y: 60, vu: 0, vy: 0, speed: 200, boost: 0, bank: 0, pitch: 0, yaw: 0, elev: 0, ail: 0, roll: 0, rollDir: 0, dash: 0 };
const cam = { ox: 0, oy: 0, yaw: 0, pit: 0, roll: 0, back: 0, h: 5, shake: 0, fov: 66, orbit: 0, intro: 0, kick: 0, v0: 150, acc: 0, a: 0 };
const opt = { inv: store.get('inv', false), snd: store.get('snd', true), mus: store.get('mus', true) };
let mode = 'menu', T = 0, run = 0, score = 0, mult = 1, multT = 0, best = store.get('best', 0), prox = 0, minD = 99, alt = 60, top = 0, zoneI = -1, mach = false, vapor = 0, flash = 0, deadT = 0, slow = 1, zoneSel = 0, near = [], stats = { near: 0, gate: 0 }, paused = false, lowT = 0;
let scale = 1, frameMs = 16, ground = 0;

function begin(zone, play) {
  route.start = zone; const seed = Q.has('seed') ? +Q.get('seed') : (Math.random() * 1e9) | 0; const r = rng(seed); route.a = r() * 6.28; route.b = r() * 6.28;
  seedNoise(seed); world.reset(seed); fx.clear();
  Object.assign(P, { s: Q.has('s') ? +Q.get('s') : 40, u: 0, vu: 0, vy: 0, speed: 150, boost: 0, bank: 0, pitch: 0, yaw: 0, roll: 0, dash: 0 });
  P.y = Math.max(0, height(path(P.s), P.s)) + 55; P.x = path(P.s); Object.assign(cam, { ox: 0, oy: 0, yaw: 0, pit: 0, roll: 0, shake: 0, kick: 0, v0: P.speed, acc: 0, intro: play ? 1 : 0 }); ease.b = ease.v = 0; inp.x = inp.y = 0;
  run = 0; score = 0; mult = 1; multT = 0; top = 0; zoneI = -1; mach = false; vapor = 0; deadT = 0; slow = 1; stats = { near: 0, gate: 0 }; auto.t = 0; jet.root.visible = true;
  world.update(P.s, play ? 60 : 30, T); mode = play ? 'play' : 'menu'; document.body.dataset.mode = mode;
}

// ---- 입력 ----
const keys = {}, inp = { x: 0, y: 0 }, ptr = { on: false, x: 0, y: 0, sx: 0, sy: 0, mouse: false, tap: 0 };
const KEY = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
addEventListener('keydown', e => {
  if (KEY[e.code] || e.code === 'Space') e.preventDefault();
  if (KEY[e.code]) { keys[KEY[e.code]] = 1; ptr.mouse = false; }
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'Enter') { if (mode === 'play') roll(); else if (mode === 'menu') launch(); else if (deadT > .7) launch(); }
  if (e.code === 'KeyQ') roll(-1); if (e.code === 'KeyE') roll(1);
  if (e.code === 'KeyP' || e.code === 'Escape') pause(!paused); if (e.code === 'KeyM') toggle('mus');
});
addEventListener('keyup', e => { if (KEY[e.code]) keys[KEY[e.code]] = 0; });
const cv = $('c');
cv.addEventListener('pointerdown', e => {
  if (paused) return pause(false);
  if (mode === 'dead' && deadT > .7) return launch(); if (mode !== 'play') return;
  const n = performance.now(); if (n - ptr.tap < 280) roll(); ptr.tap = n;
  if (e.pointerType !== 'mouse') { ptr.on = true; ptr.id = e.pointerId; ptr.sx = e.clientX; ptr.sy = e.clientY; ptr.x = ptr.y = 0; const k = $('stick'); k.style.left = e.clientX + 'px'; k.style.top = e.clientY + 'px'; k.hidden = false; }
});
addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 1) ptr.mouse = true; const m = Math.min(innerWidth, innerHeight) * .4; ptr.x = clamp((e.clientX - innerWidth / 2) / m, -1, 1); ptr.y = clamp(-(e.clientY - innerHeight / 2) / m, -1, 1); return; }
  if (!ptr.on || e.pointerId !== ptr.id) return; const R = 54; let x = (e.clientX - ptr.sx) / R, y = -(e.clientY - ptr.sy) / R; const l = Math.hypot(x, y);
  if (l > 1) { ptr.sx += (x - x / l) * R; ptr.sy -= (y - y / l) * R; x /= l; y /= l; const k = $('stick'); k.style.left = ptr.sx + 'px'; k.style.top = ptr.sy + 'px'; }
  ptr.x = x; ptr.y = y; $('knob').style.transform = `translate(${x * 38}px,${-y * 38}px)`;
});
const up = e => { if (e.pointerId === ptr.id) { ptr.on = false; ptr.x = ptr.y = 0; $('stick').hidden = true; } }; addEventListener('pointerup', up); addEventListener('pointercancel', up);
function input(dt) {
  let x = (keys.r || 0) - (keys.l || 0), y = (keys.u || 0) - (keys.d || 0);
  if (!x && !y) { if (ptr.on) { x = ptr.x; y = ptr.y; } else if (ptr.mouse && !touch) { const c = v => Math.sign(v) * Math.pow(Math.max(0, Math.abs(v) - .05) / .95, 1.3); x = c(ptr.x); y = c(ptr.y); } }
  const g = navigator.getGamepads && [...navigator.getGamepads()].find(Boolean); if (g) { if (Math.hypot(g.axes[0], g.axes[1]) > .15) { x = g.axes[0]; y = -g.axes[1]; } const b = g.buttons[0].pressed; if (b && !g0) { if (mode === 'play') roll(); else if (mode === 'menu' || deadT > .7) launch(); } g0 = b; }
  if (opt.inv) y = -y; const k = 1 - Math.exp(-dt * 24); inp.x += (x - inp.x) * k; inp.y += (y - inp.y) * k;
}
let g0 = false;
function roll(d) { if (mode !== 'play' || paused || P.roll > 0) return; P.rollDir = d || (inp.x < 0 ? -1 : 1); P.roll = 1; P.dash = P.rollDir; snd.noise(.4, 'bandpass', 700, 1900, .8, .5, P.rollDir * .5); }

// ---- 자동 조종: 메뉴 배경과 자동 점검에 쓴다 ----
const human = Q.get('bot') === 'human', lagQ = []; // 점검용: 0.22초 늦게 반응하는 키보드 플레이어
const auto = { t: 0, u: 0, y: 60 }, probe = [];
function autopilot(dt, skim) {
  auto.t -= dt;
  if (auto.t <= 0) {
    auto.t = .1; const g00 = Math.max(0, height(P.x, P.s)), v = P.speed, L = world.nearby(P.s, P.s + v * 2.6, probe).filter(o => o.t !== 'cyl' || !o.minor); let bs = 1e9;
    for (let i = -7; i <= 7; i++) for (const h of [14, 24, 38, 56, 80, 110, 150, 200]) {
      const u = i * 17; let c = Math.abs(u) * .03 + (skim ? h * .25 : Math.abs(h - 42) * .22) + Math.abs(u - auto.u) * .05 + Math.abs(h - auto.y) * .04;
      for (let k = 1; k <= 12 && c < bs; k++) {
        const t = k * .2, s = P.s + v * t, q = Math.min(1, Math.max(0, t - (human ? .22 : .08)) * (58 + v * .17) / (Math.abs(h - P.y + g00) + 1)), dl = human ? .22 : .08, u0 = P.u + P.vu * Math.min(t, dl), mv = LAT(v) * Math.max(0, t - dl), uu = u0 + clamp(u - u0, -mv, mv), x = path(s) + uu, g = Math.max(0, height(x, s)), y = P.y + (Math.max(g, 0) + h - P.y) * q;
        let d = Math.min(99, y - g); for (const o of L) if (o.s1 > s - 26 && o.s0 < s + 26) d = Math.min(d, dist(o, x, y, clamp(s, o.s0, o.s1), T + t));
        if (d < 15) c += (15 - d) * 22 / (.4 + t * .4);
      }
      if (c < bs) { bs = c; auto.u = u; auto.y = h; }
    }
  }
  const g = Math.max(0, height(path(P.s + P.speed * .3) + P.u, P.s + P.speed * .3));
  inp.x = clamp((auto.u - P.u) / 14 - P.vu / 220, -1, 1); inp.y = clamp((g + auto.y - P.y) / 16 - P.vy / 220, -1, 1);
  if (human) { const pu = P.u + P.vu * .2, py = P.y + P.vy * .2; inp.x = clamp((auto.u - pu) / 14, -1, 1); inp.y = clamp((g + auto.y - py) / 14, -1, 1); const w = [Math.abs(inp.x) > .35 ? Math.sign(inp.x) : 0, Math.abs(inp.y) > .35 ? Math.sign(inp.y) : 0]; lagQ.push(w); const o = lagQ.length > 13 ? lagQ.shift() : [0, 0]; inp.x = o[0]; inp.y = o[1]; }
}

// ---- 비행 ----
let brush = false;
const pts = [[0, 0, 9], [0, .3, 0], [0, 0, -8], [5.2, 0, -2], [-5.2, 0, -2]];
function clearance(s, u, y, bank, list) { // 가장 가까운 물체까지의 거리
  const cx = path(s) + u, C = Math.cos(bank), S = Math.sin(bank), dx = pathD(s); let g = 1e9, o = 1e9;
  for (const [a, h, f] of pts) { const x = cx + a * C + f * dx, Y = y - a * S + h, z = s + f; g = Math.min(g, y - a * S * .7 + h - Math.max(0, height(x, z)) - .5);
    for (const c of list) if (c.s1 > z - 60 && c.s0 < z + 60) { const d = dist(c, x, Y, z, T) - .4; if (d < c.near) c.near = d; if (c.minor && d <= 0) { if (!c.hit) { c.hit = true; brush = true; } continue; } if (d < o) o = d; } }
  return [g, o];
}
function fly(dt) {
  const v = P.speed; run += dt;
  const lat = LAT(v), vert = 58 + v * .17;
  let tu = inp.x * lat, ty = inp.y * vert;
  if (P.dash) tu += P.dash * lat * .95;
  const lim = 225; if (Math.abs(P.u) > lim) tu -= Math.sign(P.u) * (Math.abs(P.u) - lim) * 2.6;
  const g0 = Math.max(0, height(P.x, P.s)), h0 = P.y - g0, ceil = 330; if (h0 > ceil) ty -= (h0 - ceil) * 1.5;
  // 지형 추종: 위아래 입력이 없으면 지면 위 높이를 유지하고, 바닥 바로 위에는 얇은 쿠션이 있어 스치듯 날 수 있다
  const la = 6 + v * .16, g1 = Math.max(0, height(path(P.s + la) + P.u + P.vu * .16, P.s + la)), sl = clamp((g1 - g0) / la, -.5, .55), fol = smooth(h0, 170, 60);
  const skim = 4.2 + 4.6 * Math.abs(Math.sin(ease.b)); // 기울인 만큼 날개 끝 여유를 둔다
  ty = Math.max(ty, -Math.max(0, h0 - skim) * 3.4) + sl * v * fol; if (h0 < skim) ty += (skim - h0) * 8;
  // 가속은 빠르게, 멈춤은 더 빠르게
  const rate = (now, want) => 1 - Math.exp(-dt * (Math.abs(want) < Math.abs(now) || want * now < 0 ? 12.5 : 9.5));
  P.vu += (tu - P.vu) * rate(P.vu, tu); P.vy += (ty - P.vy) * (1 - Math.exp(-dt * 11));
  if (P.roll > 0) { P.roll -= dt / .62; if (P.roll < .35) P.dash = 0; if (P.roll <= 0) { P.roll = 0; P.dash = 0; } }
  const n = Math.max(1, Math.ceil(v * dt / 2.5)), h = dt / n; world.nearby(P.s - 80, P.s + v * dt + 90, near); let g = 1e9, o = 1e9;
  for (let i = 0; i < n; i++) {
    P.s += v * h; P.u += P.vu * h; P.y += P.vy * h;
    const c = clearance(P.s, P.u, P.y, P.bank, near); g = Math.min(g, c[0]); o = Math.min(o, c[1]);
    if (c[0] <= 0 && c[1] > 0) { // 완만한 땅이나 수면은 긁고 튕겨 오르고, 가파른 벽만 치명적이다
      const x = path(P.s) + P.u, a = height(x, P.s), G1 = (height(x, P.s + 14) - a) / 14, G2 = (height(x + 7, P.s) - height(x - 7, P.s)) / 14;
      if (Math.max(0, height(x, P.s + 14)) < 1 || (G1 < .75 && Math.abs(G2) < 1.1)) { P.y += 1.1 - c[0]; P.vy = Math.max(P.vy, G1 * v + 13); if (T - lastHit > .5) { lastHit = T; if (mode === 'play') scrape(); } continue; }
    }
    if (c[0] <= 0 || c[1] <= 0) { if (Q.has('god')) { P.y += 1.2; continue; } P.x = path(P.s) + P.u; if (mode === 'play') { crash(c[1] <= 0); return; } }
  }
  if (brush) { brush = false; if (T - lastHit > .35) { lastHit = T; if (mode === 'play') { scrape(); for (let i = 0; i < 26; i++) fx.emit(P.x + Math.random() * 6 - 3, P.y, 2, Math.random() * 50 - 25, Math.random() * 26 - 4, -P.speed * (.3 + Math.random() * .5), .9, .5, 1.4, .05, .09, .03, .9, 1.6, 12); } } }
  P.x = path(P.s) + P.u; alt = P.y - g0; minD = Math.min(g, o);
  // 핵심 규칙: 기본 속도는 시간에 따라 오르고, 가까울수록 부스트가 쌓인다
  const pr = Math.pow(clamp(1 - (minD - 3) / 47, 0, 1), 1.5); prox += (pr - prox) * (1 - Math.exp(-dt * 9));
  P.boost = clamp(P.boost + (pr > .06 ? pr * .17 : -.08 - P.boost * .16) * dt, 0, 1);
  const base = 150 + 150 * (1 - Math.exp(-run / 130)) + run * .75, target = base + P.boost * (105 + Math.min(run, 160) * .9);
  P.speed += (target - P.speed) * (1 - Math.exp(-dt * 1.7)); top = Math.max(top, P.speed);
  multT -= dt; if (multT < 0 && mult > 1) { mult = Math.max(1, mult - 1); multT = 1.2; }
  score += v * dt * .1 * (1 + pr * 5) * mult;
  if (alt < 11 && mode === 'play') { lowT += dt; if (lowT > 2) { lowT = 0; bonus('초저공 유지', 400); } } else lowT = 0;
  for (const c of near) if (!c.done && c.s1 < P.s - 12) { c.done = true; if (c.near < 11 && !c.minor && mode === 'play' && T - lastNear > .25) { lastNear = T; stats.near++; mult = Math.min(9, mult + 1); multT = 5; bonus(c.near < 4 ? '종이 한 장 차이' : '스침', c.near < 4 ? 700 : 300, `${c.near.toFixed(1)}m`); snd.pass(1 - c.near / 11, Math.sign((c.x ?? c.ax) - P.x) * .7); cam.shake = Math.max(cam.shake, 1.3 - c.near * .08); cam.kick = Math.sign(P.x - (c.x ?? c.ax)) * (2.4 - c.near * .16); P.boost = Math.min(1, P.boost + .07); buzz(18); } }
  for (const q of world.gatesBetween(P.s - v * dt, P.s)) if (P.x > q.x0 && P.x < q.x1 && P.y > q.y0 && P.y < q.y1 && mode === 'play') { stats.gate++; mult = Math.min(9, mult + 1); multT = 5; bonus(q.name, 1000); snd.gate(); P.boost = Math.min(1, P.boost + .12); buzz(30); }
  if (!mach && P.speed > 340) { mach = true; vapor = 1; cam.shake = 2.2; if (mode === 'play') { snd.sonic(); banner('음속 돌파', 'MACH 1'); buzz(60); } } if (mach && P.speed < 325) mach = false; vapor = Math.max(0, vapor - dt / 1.7);
  // 자세
  // 기수와 날개는 속도보다 입력을 먼저 따라가야 손에 붙는다
  const tb = clamp(inp.x * .72 + P.vu / lat * .38, -1.25, 1.25) * .98; ease.v += ((tb - ease.b) * 150 - ease.v * 19) * dt; ease.b += ease.v * dt;
  P.bank = ease.b + (P.roll > 0 ? P.rollDir * (1 - smooth(P.roll, 0, 1)) * Math.PI * 2 : 0);
  P.pitch += (Math.atan2(P.vy, v * 1.15) + inp.y * .07 - P.pitch) * (1 - Math.exp(-dt * 12)); const q = 1 - Math.exp(-dt * 14); P.elev += (inp.y - P.elev) * q; P.ail += (inp.x - P.ail) * q; P.yaw = Math.atan(pathD(P.s) + P.vu / v * .8);
}
const ease = { b: 0, v: 0 }, LAT = v => 74 + v * .21; let lastNear = 0, lastHit = 0;
function scrape() { P.speed *= .93; P.boost *= .55; mult = 1; cam.shake = Math.max(cam.shake, 2.2); snd.noise(.35, 'bandpass', 900, 260, 1.2, 1.4); buzz(40); const wet = height(P.x, P.s) < 0; for (let i = 0; i < 34; i++) wet ? fx.emit(P.x + Math.random() * 8 - 4, .5, 4, Math.random() * 40 - 20, 8 + Math.random() * 22, -P.speed * .4, .9, 2, 9, .5, .55, .6, .5, 1.4, 22) : fx.emit(P.x + Math.random() * 3 - 1.5, P.y - .8, 6, Math.random() * 40 - 20, 6 + Math.random() * 24, -P.speed * (.5 + Math.random() * .4), .5 + Math.random() * .5, .5, .15, 12, 5, 1.2, 0, .6, 40); }
const buzz = n => { try { navigator.vibrate && navigator.vibrate(n); } catch { /* 미지원 */ } };

function crash() {
  mode = 'dead'; document.body.dataset.mode = mode; deadT = 0; flash = .9; slow = .22; cam.shake = 4; cam.a = 0; jet.root.visible = false; fx.boom(P.x, Math.max(1, P.y), 0, -P.speed * .5); P.speed *= .1; snd.boom(); buzz([80, 40, 200]); $('stick').hidden = true; ptr.on = false;
  const sc = Math.round(score), rec = sc > best; if (rec) { best = sc; store.set('best', best); }
  $('rScore').textContent = sc.toLocaleString(); $('rBest').textContent = rec ? '최고 기록 갱신' : `최고 ${best.toLocaleString()}`; $('rBest').className = rec ? 'rec' : '';
  $('rDist').textContent = (P.s / 1000).toFixed(1) + ' km'; $('rTop').textContent = Math.round(top * 3.6).toLocaleString() + ' km/h'; $('rNear').textContent = stats.near + '회'; $('rGate').textContent = stats.gate + '회';
}
function launch() { snd.start(); snd.set(opt.snd, opt.mus); inp.x = inp.y = 0; ptr.x = ptr.y = 0; ptr.mouse = false; begin(zoneSel, true); snd.zone(); }
function pause(v) { if (mode !== 'play') v = false; paused = v; $('pause').hidden = !v; if (snd.ctx) v ? snd.ctx.suspend() : snd.ctx.resume(); last = 0; }
addEventListener('blur', () => mode === 'play' && !Q.has('bot') && pause(true)); document.addEventListener('visibilitychange', () => document.hidden && pause(true));

// ---- 화면 글자 ----
const ZN = [['산', '계곡 바닥을 따라'], ['바다', '파도 위 10미터'], ['도시', '빌딩 사이로'], ['사막', '모래언덕을 스치며']];
let bT = 0, pop = [];
function banner(a, b) { $('bA').textContent = a; $('bB').textContent = b; const e = $('banner'); e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }
function bonus(n, p, x = '') { const v = p * mult; score += v; const e = document.createElement('div'); e.innerHTML = '<b></b><i></i>'; e.firstChild.textContent = '+' + v.toLocaleString(); e.lastChild.textContent = n + (x ? ' ' + x : ''); $('pops').prepend(e); setTimeout(() => e.remove(), 1500); while ($('pops').children.length > 3) $('pops').lastChild.remove(); }
const txt = {}, set = (i, v) => { if (txt[i] !== v) { txt[i] = v; $(i).textContent = v; } };
function hud() {
  set('spd', Math.round(P.speed * 3.6).toLocaleString()); set('mach', 'M ' + (P.speed / 340).toFixed(2)); set('alt', Math.max(0, Math.round(alt)) + ' m'); set('score', Math.round(score).toLocaleString()); set('mult', '×' + mult); set('dist', (P.s / 1000).toFixed(1) + ' km');
  $('bar').style.transform = `scaleX(${P.boost.toFixed(3)})`; $('hud').style.setProperty('--p', prox.toFixed(2)); $('mult').style.opacity = mult > 1 ? 1 : .35; document.body.classList.toggle('hot', prox > .45);
  const D = 260; vA.set(path(P.s + D) * 1 + P.u + P.vu * D / P.speed, P.y + P.vy * D / P.speed, -D).project(camera); $('aim').style.transform = `translate(${((vA.x * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - vA.y * .5) * innerHeight).toFixed(1)}px)`;
  const cu = $('cur'), on = ptr.mouse && !touch; if (cu.hidden === on) cu.hidden = !on; if (on) { const m = Math.min(innerWidth, innerHeight) * .4; cu.style.transform = `translate(${innerWidth / 2 + ptr.x * m}px,${innerHeight / 2 - ptr.y * m}px)`; }
  const z = zoneAt(P.s); if (z !== zoneI) { zoneI = z; const [a, b] = ZN[zoneType(z)]; banner(a, b); if (z) snd.zone(); }
}

// ---- 카메라 ----
function view(dt) {
  const v = P.speed, sp = clamp((v - 150) / 450, 0, 1), portrait = clamp(1.25 - camera.aspect, 0, .8), E = r => 1 - Math.exp(-dt * r), dx = pathD(P.s), noi = (f, o) => Math.sin(T * f + o) * .5 + Math.sin(T * f * 1.73 + o * 2.1) * .3 + Math.sin(T * f * 2.9 + o * 3.7) * .2;
  const floor = (x, z) => Math.max(0, height(x, P.s - z));
  cam.shake *= Math.exp(-dt * 3); cam.kick *= Math.exp(-dt * 5);
  if (mode === 'menu') { cam.orbit += dt * .11; const a = 2.55 + Math.sin(cam.orbit) * .75, R = 23 + portrait * 27; camera.position.set(P.x + Math.sin(a) * R, P.y + 3.2 + Math.sin(cam.orbit * 1.7) * 2.2, -Math.cos(a) * R); camera.position.y = Math.max(camera.position.y, floor(camera.position.x, camera.position.z) + 3); camera.lookAt(P.x, P.y + (camera.aspect > 1.1 ? .5 : -5), -2); cam.fov = 52; }
  else if (mode === 'dead') { // 추락 지점을 천천히 돌며 물러난다
    cam.a += dt * .5; const R = 34 + portrait * 16 + deadT * 7, a = cam.a; const x = P.x - dx * R + Math.sin(a) * R * .5, z = Math.cos(a * .6) * R; camera.position.set(x + noi(41, 0) * cam.shake * .5, Math.max(P.y + 7 + deadT * 3.4, floor(x, z) + 4) + noi(47, 2) * cam.shake * .5, z); camera.lookAt(P.x, P.y + 3, -4); cam.fov += (58 - cam.fov) * E(2);
  } else {
    // 기체가 먼저 움직이고 카메라가 뒤따른다. 뒤처지는 폭을 제한해 화면 밖으로 밀리지 않게 한다
    const nx = P.vu / LAT(v), ny = clamp(P.vy / (58 + v * .17), -1.2, 1.2);
    cam.ox += (clamp(nx, -1.3, 1.3) * -5.6 - cam.ox) * E(4.2); cam.oy += (ny * -2.6 - cam.oy) * E(4.5);
    cam.yaw += (Math.atan(P.vu / v) * .42 - cam.yaw) * E(5); cam.pit += (Math.atan(P.vy / v) * .4 - cam.pit) * E(4.5); cam.roll += (-ease.b * .2 - cam.roll) * E(5.5);
    cam.acc += (clamp((v - cam.v0) / Math.max(dt, .001) / 40, -1, 1.4) - cam.acc) * E(2.4); cam.v0 = v;
    const low2 = smooth(alt, 34, 5); cam.h += (6.4 - low2 * 2.3 + portrait * 3 - cam.h) * E(3); cam.back += (25 + sp * 2 + cam.acc * 5 + portrait * 17 - cam.back) * E(3.5);
    let bx = P.x - dx * cam.back + cam.ox + cam.kick * .5, by = P.y + cam.h + cam.oy, bz = cam.back; by = Math.max(by, floor(bx, bz) + 2.2);
    const sh = cam.shake * .16 + prox * prox * .05 + sp * .02; bx += noi(43, 0) * sh; by += noi(51, 1.7) * sh;
    const A = 170, yaw = Math.atan((path(P.s + A) - path(P.s - cam.back)) / (A + cam.back)) + cam.yaw, pit = cam.pit - .066 + low2 * .03; camera.position.set(bx, by, bz);
    camera.rotation.set(pit + noi(37, 4) * sh * .012, -yaw + noi(33, 5) * sh * .01, cam.roll - cam.kick * .02 + noi(39, 6) * sh * .02, 'YXZ');
    if (cam.intro > 0) { // 출격: 기수 옆에서 뒤로 돌아 들어온다
      cam.intro -= dt / 2.1; const t = 1 - smooth(1 - cam.intro, 0, 1), a = t * 2.5, R = lerp(cam.back, 17 + portrait * 14, t); vA.set(P.x + Math.sin(a) * R, P.y + lerp(cam.h, 1.4, t), Math.cos(a) * R); vA.y = Math.max(vA.y, floor(vA.x, vA.z) + 2); const q1 = camera.quaternion.clone(), p1 = camera.position.clone(); camera.position.copy(vA).lerp(p1, 1 - smooth(t, 0, .35)); camera.lookAt(P.x, P.y + 1, 0); camera.quaternion.slerp(q1, 1 - smooth(t, 0, .45));
    }
    cam.fov += (60 + sp * 22 + P.boost * 8 + low2 * 5 + portrait * 10 - cam.fov) * E(3);
  }
  const off = mode === 'menu' && camera.aspect > 1.1; if (off) camera.setViewOffset(1000, 1000, -190, 0, 1000, 1000); else if (camera.view && camera.view.enabled) camera.clearViewOffset(); const asp = innerWidth / innerHeight; camera.aspect = asp;
  camera.fov = cam.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
}

// ---- 물보라·모래바람·비행운 ----
const tips = [new THREE.Vector3(), new THREE.Vector3()]; let em = 0;
function effects(dt, ds) {
  const W = weights(P.s, [0, 0, 0, 0]), g = height(P.x, P.s), wet = g < 0; ground = Math.max(0, g); const a = P.y - ground, sun = U.uSunCol.value, am = U.uAmbS.value, R = Math.random;
  const f = mode === 'dead' ? 0 : smooth(a, 30, 5); jetU.value.set(P.x, 0, wet ? f : 0, 0);
  if (f > 0) {
    em += dt * (low ? 90 : 190) * f; const c = wet ? [.75, .8, .85] : W[3] > .5 ? [.62, .4, .22] : W[2] > .5 ? [.3, .29, .28] : [.34, .3, .24], L = [am.x + sun.x * .16, am.y + sun.y * .16, am.z + sun.z * .16], big = W[3] > .5 ? 1.5 : 1;
    while (em > 1) { em--; const e = R() < .5 ? -1 : 1, z = 7 + R() * Math.min(26, ds * 1.5 + 4), x = P.x + e * (2 + R() * 5), al = (wet ? .5 : .42 * big) * (.4 + .6 * f); fx.emit(x, ground + .4, z, e * (9 + R() * 22), (wet ? 9 : 5) + R() * (wet ? 17 : 9), -P.speed * (.06 + R() * .16), .55 + R() * 1.1, 1.6, (7 + R() * 11) * big, c[0] * L[0] * al * 1.25, c[1] * L[1] * al * 1.25, c[2] * L[2] * al * 1.25, al, 1.4, wet ? 20 : 3); }
  }
  jet.root.updateMatrixWorld(); for (let i = 0; i < 2; i++) tips[i].set(i ? 6.8 : -6.8, -.06, 3.9).applyMatrix4(jet.body.matrixWorld);
  const load = Math.abs(P.vu) / LAT(P.speed) * .8 + Math.abs(inp.y) * .35 + (P.roll > 0 ? .5 : 0); fx.tc.value.setRGB(am.x + sun.x * .2, am.y + sun.y * .2, am.z + sun.z * .2);
  fx.update(dt, ds, tips, mode === 'dead' ? 0 : clamp((load - .45) * .6, 0, .3), camera);
  fx.lu.uD.value = (fx.lu.uD.value - ds) % 340 + 340; fx.lu.uD.value = lineS = (lineS + ds) % 340; fx.lu.uLen.value = 2 + P.speed * .028; fx.lu.uA.value = mode === 'menu' ? .05 : clamp((P.speed - 150) / 400, 0, 1) * .34 + prox * .1; fx.lu.uC.value.set(camera.position.x, camera.position.y, 0); fx.lu.c.value.setRGB(am.x + sun.x * .12, am.y + sun.y * .12, am.z + sun.z * .12);
  jet.cone.visible = vapor > 0; jet.coneMat.uniforms.uA.value = Math.sin(Math.min(1, vapor * 1.15) * Math.PI) * .6; jet.coneMat.uniforms.uC.value.copy(fx.tc.value); jet.cone.scale.setScalar(1.25 - vapor * .4);
}
let lineS = 0;

// ---- 크기와 해상도 자동 조절 ----
function resize() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, low ? 2 : 1.6) * scale; renderer.setPixelRatio(1); renderer.setSize(Math.max(2, Math.round(w * d)), Math.max(2, Math.round(h * d)), false); post.size(renderer.domElement.width, renderer.domElement.height); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize);
let adT = 0; function adapt(ms) { if (Q.has('fixed') || document.hidden) return; frameMs += (Math.min(ms, 100) - frameMs) * .04; adT += ms; if (adT < 1500) return; adT = 0; if (frameMs > 21 && scale > .66) { scale = Math.max(.66, scale - (frameMs > 30 ? .2 : .1)); resize(); } else if (frameMs < 13.5 && scale < 1) { scale = Math.min(1, scale + .06); resize(); } }

// ---- 루프 ----
let last = 0;
function step(dt) {
  T += dt; U.uTime.value = T; const s0 = P.s;
  if (mode === 'dead') { deadT += dt / slow; slow = Math.min(1, slow + dt * .5); P.speed *= Math.exp(-dt * 2.8); P.s += P.speed * dt; P.x = path(P.s) + P.u; prox *= .95; }
  else { if (mode === 'menu') { autopilot(dt, false); } else if (Q.has('bot')) autopilot(dt, Q.get('bot') === 'skim'); else input(dt); fly(dt); if (mode === 'menu') { P.speed = Math.min(P.speed, 235); run = Math.min(run, 5); P.boost = Math.min(P.boost, .5); } }
  flash *= Math.exp(-dt * 7); return P.s - s0;
}
function draw(dt, ds) {
  world.update(P.s, low ? 3 : 4, T); U.uOrg.value.set(0, P.s, -P.s); sea.position.set(P.x, 0, -3000); 
  const ex = applySky(U, P.s); jet.root.position.set(P.x, P.y, 0); jet.update(P, dt, mode === 'menu' ? .45 : clamp(.25 + P.boost * .75, 0, 1), T);
  view(dt); effects(dt, ds); shadows();
  renderer.setRenderTarget(post.main); renderer.render(scene, camera);
  const f = post.mFin.uniforms, sp = clamp((P.speed - 150) / 450, 0, 1); vA.set(path(P.s + 900) + P.u * .5, P.y, -900).project(camera); f.c.value.set(clamp(vA.x * .5 + .5, .2, .8), clamp(vA.y * .5 + .5, .25, .75));
  f.blur.value = mode === 'menu' ? .015 : .02 + sp * .055 + prox * .03 + P.boost * .025; f.ca.value = .25 + sp * .5 + cam.shake * .8; f.ex.value = ex; f.flash.value = flash; f.time.value = T; f.dead.value = mode === 'dead' ? smooth(deadT, .4, 2) : 0;
  vB.copy(U.uSun.value).multiplyScalar(1000).add(camera.position); const front = vC.copy(U.uSun.value).transformDirection(camera.matrixWorldInverse).z < -.1; vB.project(camera); f.sun.value.set(vB.x * .5 + .5, vB.y * .5 + .5); const off = Math.max(Math.abs(vB.x), Math.abs(vB.y)); f.ray.value = front ? smooth(off, 1.7, .7) * (1 - U.uStars.value * .7) : 0; const c = U.uSunCol.value, m = Math.max(c.x, c.y, c.z); f.sunC.value.setRGB(c.x / m, c.y / m, c.z / m);
  post.finish(); if (mode === 'play') hud(); snd.engine(P.speed, P.boost, prox, mode === 'play' ? .85 : mode === 'menu' ? .25 : 0);
}
function loop(now) {
  requestAnimationFrame(loop); if (!last) { last = now; return; } const ms = now - last; last = now; if (paused) return; adapt(ms);
  const dt = Math.min(ms / 1000, .05) * (mode === 'dead' ? slow : 1); draw(dt, step(dt));
}

// ---- 메뉴 ----
const toggle = k => { opt[k] = !opt[k]; store.set(k, opt[k]); snd.set(opt.snd, opt.mus); paint(); };
function paint() { for (const k of ['inv', 'snd', 'mus']) document.querySelectorAll(`[data-t=${k}]`).forEach(b => b.setAttribute('aria-pressed', opt[k])); document.querySelectorAll('[data-z]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.z === zoneSel)); $('mBest').textContent = best ? `최고 ${best.toLocaleString()}` : ''; }
document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { toggle(b.dataset.t); b.blur(); });
document.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { zoneSel = +b.dataset.z; if (mode !== 'play') begin(zoneSel, false); paint(); b.blur(); });
$('go').onclick = launch; $('again').onclick = launch; $('home').onclick = () => { begin(zoneSel, false); paint(); }; $('resume').onclick = () => pause(false); $('quit').onclick = () => { pause(false); begin(zoneSel, false); paint(); }; $('pbtn').onclick = () => pause(true);
document.body.classList.toggle('touch', touch);
zoneSel = clamp(+(Q.get('zone') || 0), 0, 3); resize(); paint(); begin(zoneSel, Q.has('bot') || Q.has('god'));
$('load').remove(); window.__jet = { renderer, cam: view, P, world, step, draw, begin, info: () => ({ mode, s: P.s, y: P.y, alt, u: P.u, speed: P.speed, boost: P.boost, minD, score, run, scale, frameMs, stats, calls: renderer.info.render }), hold() { paused = true; $('pause').hidden = true; }, set: (k, v) => { if (k === 'vapor') vapor = v; } };
requestAnimationFrame(loop);
