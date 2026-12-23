import * as T from './three.module.min.js';
import { Renderer } from './render.js';
import { playerCar, trafficCar, TYPES, chunk, ground, CHUNK } from './world.js';
import { Sound } from './audio.js';

/* ---------- 조정값 ---------- */
export const STAGES = [ // 이 속도(km/h)를 넘으면 해당 그래픽으로 올라간다
  { at: 0, name: '낙서' }, { at: 75, name: '연필 스케치' }, { at: 115, name: '색연필' }, { at: 160, name: '카툰' }, { at: 210, name: '노을 실사' }, { at: 265, name: '네온 나이트' } ];
const DROP = 12;                       // 문턱보다 이만큼 느려지면 그래픽이 한 단계 내려간다
const ACCEL = [5, 4, 3, 2.4, 2, 1];    // 단계별 자동 가속 (km/h 매초)
const START = 45, MIN = 30, TOP = 380, BRAKE = 48;
const LANES = [-5.25, -1.75, 1.75, 5.25]; // 왼쪽 둘은 마주 오는 차로
const FAR = 400, HALF_W = .93, HALF_L = 2.18;

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

let R; try { R = new Renderer($('view')); } catch (e) { console.error(e); $('fail').hidden = false; throw e; }
const snd = new Sound(), u = R.u;
const G = { mode: 'title', v: 60, dist: 0, x: 1.75, vx: 0, steer: 0, stage: 0, best: +store.get('sketchrun.best') || 0, t: 0, next: 120, wave: 999, hit: 0, crashT: 0, top: 0, topStage: 0, bend: 0, auto: false };

/* ---------- 장면 ---------- */
const player = R.mesh(playerCar()); R.scene.add(player); R.scene.add(R.mesh(ground()));
const chunks = Array.from({ length: 8 }, (_, k) => { const m = R.mesh(chunk(k)); m.userData.at = k * CHUNK; R.scene.add(m); return m; });
const pool = [];
for (const [t, cs] of [['sedan', [0xf2f2f0, 0x2f6fd0, 0x23262c, 0xf08a1c, 0xb8bec6]], ['suv', [0x2c7a5a, 0xf0c52e, 0x7a4fc0]], ['truck', [0x2a6fc9, 0x3f9a58]], ['bus', [0x2f7fd8, 0x35a853]]])
  for (const c of cs) { const g = trafficCar(t, c); for (let k = 0; k < (t === 'sedan' ? 2 : 1); k++) { const m = R.mesh(g); m.visible = false; R.scene.add(m); pool.push({ m, hl: TYPES[t][0], hw: TYPES[t][1], on: false }); } }

/* ---------- 조작 ---------- */
const inp = { key: 0, brakeKey: false, tilt: 0, tiltOn: false, tiltSeen: false, touches: new Map() };
const view = $('view');
view.addEventListener('pointerdown', e => { if (G.mode !== 'play') return; e.preventDefault(); try { view.setPointerCapture(e.pointerId); } catch {} inp.touches.set(e.pointerId, { x0: e.clientX, x: e.clientX, drag: false }); hint(); });
view.addEventListener('pointermove', e => { const t = inp.touches.get(e.pointerId); if (!t) return; t.x = e.clientX; if (Math.abs(t.x - t.x0) > 12) t.drag = true; const lim = dragLen(); if (t.x - t.x0 > lim) t.x0 = t.x - lim; if (t.x0 - t.x > lim) t.x0 = t.x + lim; });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(n, e => inp.touches.delete(e.pointerId));
view.addEventListener('contextmenu', e => e.preventDefault()); addEventListener('touchmove', e => e.preventDefault(), { passive: false });
const dragLen = () => clamp(innerWidth * .16, 48, 100);
const keys = new Set(); const kset = () => { inp.key = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0); inp.brakeKey = ['Space', 'ArrowDown', 'KeyS'].some(k => keys.has(k)); };
addEventListener('keydown', e => { if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') { if (G.mode === 'play') pause(); else if (G.mode === 'pause') resume(); return; }
  if ((e.code === 'Space' || e.code === 'Enter')) { if (G.mode === 'title' || (G.mode === 'over' && G.t - G.overAt > .6)) { begin(); return; } if (G.mode === 'pause') { resume(); return; } } keys.add(e.code); kset(); });
addEventListener('keyup', e => { keys.delete(e.code); kset(); });
function onTilt(e) { // 화면 방향과 상관없이 "핸들처럼 기울인 각도"만 뽑는다
  if (e.beta == null || e.gamma == null) return; const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, a = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;
  const up = -Math.cos(b) * Math.sin(g) * Math.cos(a) - Math.sin(b) * Math.sin(a), deg = Math.asin(clamp(-up, -1, 1)) * 57.3; if (Math.abs(b) + Math.abs(g) > .001 && !inp.tiltSeen) { inp.tiltSeen = true; ui(); }
  const m = Math.max(0, Math.abs(deg) - 2) / 20; inp.tilt = Math.sign(deg) * clamp(m, 0, 1);
}
let asked = false;
async function askTilt() { // iOS는 첫 터치 때 권한을 물어야 한다
  if (asked) return; asked = true;
  try {
    const D = window.DeviceOrientationEvent; if (!D) return;
    if (window.claude?.use && navigator.maxTouchPoints > 0) { const p = await window.claude.use('permissions'); if (p && await p.state('motion') === 'prompt') await p.request(['motion']); }
    if (D.requestPermission && await D.requestPermission() !== 'granted') return;
    addEventListener('deviceorientation', onTilt);
  } catch { asked = false; } // 다음 시작 때 다시 시도
}

/* ---------- 진행 ---------- */
let hintGone = false; function hint(show) { if (show) { hintGone = false; $('hint').hidden = false; } else if (!hintGone) { hintGone = true; setTimeout(() => $('hint').hidden = true, 1200); } }
function ui() {
  document.body.dataset.mode = G.mode; $('title').hidden = G.mode !== 'title'; $('over').hidden = G.mode !== 'over'; $('paused').hidden = G.mode !== 'pause'; $('hud').hidden = G.mode !== 'play' && G.mode !== 'crash';
  $('tiltb').hidden = !inp.tiltSeen; $('tiltb').setAttribute('aria-pressed', String(inp.tiltOn)); $('tiltb').textContent = inp.tiltOn ? '기울기 켜짐' : '기울기 꺼짐'; $('mute').textContent = snd.on ? '소리 켜짐' : '소리 꺼짐'; $('mute').setAttribute('aria-pressed', String(snd.on));
}
const fmt = m => m < 1000 ? `${Math.floor(m)} m` : `${(m / 1000).toFixed(2)} km`;
function setStage(n) { if (n === u.uS1.value && G.wave > 700) return; u.uS0.value = u.uS1.value; u.uS1.value = n; G.wave = 0; const up = n > G.stage; G.stage = n; document.body.dataset.stage = n; if (G.mode === 'play') { G.topStage = Math.max(G.topStage, n); snd.level(up, n); if (up) { const b = $('banner'); b.textContent = STAGES[n].name; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); } } }
function clearCars() { for (const c of pool) { c.on = false; c.m.visible = false; } }
function begin() {
  snd.start(); askTilt(); clearCars(); inp.touches.clear(); Object.assign(G, { mode: 'play', v: START, dist: 0, x: 1.75, vx: 0, steer: 0, next: 60, hit: 0, crashT: 0, top: 0, topStage: 0, off: chunkOff() }); player.rotation.set(0, 0, 0); player.position.y = 0;
  if (G.stage) setStage(0); $('hint').textContent = navigator.maxTouchPoints ? '좌우로 밀거나 기울여 조향 · 꾹 누르면 브레이크' : '← → 조향 · 스페이스 브레이크'; hint(true); setTimeout(() => hint(), 4500); document.activeElement?.blur(); ui();
}
let odo = 0; const chunkOff = () => 0; // odo: 배경용 누적 거리 (재시작해도 끊기지 않는다)
function pause() { if (G.mode !== 'play') return; G.mode = 'pause'; inp.touches.clear(); keys.clear(); kset(); snd.pause(true); ui(); }
function resume() { if (G.mode !== 'pause') return; G.mode = 'play'; snd.pause(false); ui(); }
function crash(c) {
  G.mode = 'crash'; G.crashT = 0; G.hit = 1; G.spin = (G.x < c.m.position.x ? 1 : -1) * (2 + G.v / 120); snd.crash(); navigator.vibrate?.(180); c.push = (c.m.position.x - G.x || .5) * 3; c.spin = -G.spin * .6;
}
function over() {
  G.mode = 'over'; G.overAt = G.t; const nb = G.dist > G.best; if (nb) { G.best = G.dist; store.set('sketchrun.best', String(Math.floor(G.best))); }
  $('odist').textContent = fmt(G.dist); $('obest').textContent = nb ? '최고 기록!' : `최고 ${fmt(G.best)}`; $('otop').textContent = `최고 속도 ${Math.round(G.top)} km/h · ${STAGES[G.topStage].name}까지 그림`; ui(); $('again').focus({ preventScroll: true });
}

function spawn() { // 듬성듬성, 그리고 반드시 빠져나갈 차로를 남긴다
  const free = pool.filter(c => !c.on); if (!free.length) return false;
  const ms = G.v / 3.6, lane = Math.random() < .35 ? LANES.reduce((a, l, k) => Math.abs(l - G.x) < Math.abs(LANES[a] - G.x) ? k : a, 0) : Math.random() * 4 | 0, fwd = lane > 1;
  const sp = fwd ? clamp(ms * lerp(.38, .6, Math.random()), 7, 30) : lerp(10, 20, Math.random()), close = fwd ? ms - sp : ms + sp; if (close < 2) return false;
  const eta = FAR / close; const others = new Set(); for (const c of pool) if (c.on) { const e = -c.m.position.z / Math.max(1, ms - c.sp); if (Math.abs(e - eta) < .75) others.add(c.lane); if (c.lane === lane && c.m.position.z < -FAR + 40) return false; } others.add(lane); if (others.size > (G.dist < 6000 ? 2 : 3)) return false;
  const c = free[Math.random() * free.length | 0]; Object.assign(c, { on: true, lane, sp: fwd ? sp : -sp, dir: fwd ? 1 : -1, near: false, push: 0, spin: 0 }); c.m.visible = true; c.m.position.set(LANES[lane] + (Math.random() - .5) * .3, 0, -FAR); c.m.rotation.set(0, fwd ? 0 : Math.PI, 0); return true;
}
function autopilot() { // 자동 주행: 첫 화면 배경과 난이도 점검에 쓴다
  const ms = G.v / 3.6; let best = -1e9, bx = 1.75; for (let k = 0; k < 4; k++) { let s = k > 1 ? 3 : 0; s -= Math.abs(LANES[k] - G.x) * .8; const lo = Math.min(LANES[k], G.x) - 2, hi = Math.max(LANES[k], G.x) + 2; for (const c of pool) if (c.on) { const e = (-c.m.position.z - c.hl - 3) / Math.max(1, ms - c.sp), p = c.m.position; if (p.z < 5 + c.hl) { if (c.lane === k && e < 2.6) s -= (2.6 - e) * 12; if (p.x > lo && p.x < hi && e < .45) s -= 14; } } if (s > best) { best = s; bx = LANES[k]; } } return clamp((bx - G.x) * .9, -1, 1);
}

function step(dt) {
  G.t += dt; const live = G.mode === 'play', crashing = G.mode === 'crash', demo = G.mode === 'title' || G.auto;
  let drag = 0, brake = false; if (live) { let anyDrag = false, held = false; for (const t of inp.touches.values()) { if (t.drag) { anyDrag = true; drag = clamp((t.x - t.x0) / dragLen(), -1, 1); } else held = true; } brake = held || inp.brakeKey; // 누르고만 있으면 브레이크, 옆으로 밀면 조향
    if (!anyDrag && inp.tiltOn) drag = inp.tilt; }
  const want = demo && !crashing ? autopilot() : live ? clamp(drag + inp.key, -1, 1) : 0;
  G.steer += (want - G.steer) * (1 - Math.exp(-dt * 11));
  if (live) { G.v = clamp(G.v + (brake ? -BRAKE : G.v < 330 ? ACCEL[G.stage] : .5) * dt, MIN, TOP); G.top = Math.max(G.top, G.v); }
  else if (crashing) { G.crashT += dt; G.v *= Math.exp(-dt * 2.2); } else if (G.mode === 'over') G.v *= Math.exp(-dt * 2); else G.v = 62;
  const ms = G.v / 3.6, adv = ms * dt; if (live) G.dist += adv; odo += adv;
  const vx = G.steer * (5.2 + ms * .1); if (!crashing && G.mode !== 'over') { G.vx = vx; G.x += vx * dt; if (Math.abs(G.x) > 6.75) { G.x = Math.sign(G.x) * 6.75; if (live && Math.abs(want) > .2 && G.v > 60) G.v -= 14 * dt; } }
  // 도로 굽이
  const b = Math.sin(odo * .0031) * .00042 + Math.sin(odo * .0013 + 2) * .0005; u.uBend.value.set(b, -.00012 + Math.sin(odo * .0019) * .00016);
  // 플레이어 자세
  G.br = lerp(G.br || 0, brake || crashing ? 1 : 0, 1 - Math.exp(-dt * 14)); u.uBrake.value = G.br; player.position.x = G.x;
  if (crashing || G.mode === 'over') { if (crashing) { player.rotation.y += G.spin * dt * Math.exp(-G.crashT * 1.6) * 2.2; player.position.y = Math.max(0, Math.sin(Math.min(1, G.crashT * 2.2) * Math.PI) * .55); player.rotation.z = Math.sin(Math.min(1, G.crashT * 2.2) * Math.PI) * .22 * Math.sign(G.spin); } }
  else { player.rotation.y = -G.steer * .13; player.rotation.z = G.steer * .035; player.rotation.x = G.br * .012; player.position.y = Math.sin(G.t * 31) * .004 * Math.min(1, G.v / 150); }
  // 배경 토막
  for (const m of chunks) { let z = odo - m.userData.at; if (z > CHUNK + 24) { m.userData.at += chunks.length * CHUNK; z = odo - m.userData.at; } m.position.z = z; }
  // 다른 차
  if (G.mode !== 'over' && !crashing) { G.next -= adv; if (G.next <= 0) G.next = spawn() ? lerp(.75, 1.35, Math.random()) * (42 + ms * .75) * lerp(1, .62, clamp(G.dist / 15000, 0, 1)) : 12; }
  const near = [];
  for (const c of pool) if (c.on) { const p = c.m.position;
    if (c.dir > 0) for (const o of pool) if (o !== c && o.on && o.lane === c.lane && o.m.position.z < p.z && p.z - o.m.position.z < o.hl + c.hl + 9 && o.sp < c.sp) c.sp = o.sp; // 앞차를 따라간다
    p.z += (ms - (crashing || G.mode === 'over' ? c.sp * .6 : c.sp)) * dt; if (c.push) { p.x += c.push * dt; c.push *= Math.exp(-dt * 2); c.m.rotation.y += c.spin * dt; c.spin *= Math.exp(-dt * 2); }
    if (p.z > 16 || p.z < -FAR - 60) { c.on = c.m.visible = false; continue; }
    const dx = Math.abs(p.x - G.x), dz = Math.abs(p.z); if (live && dx < HALF_W + c.hw - .1 && dz < HALF_L + c.hl - .15) { crash(c); }
    if (live && !c.near && dz < 2.5 && dx < 3.4) { c.near = true; snd.burst(900 + G.v * 4, 260, .32, .25 + G.v / 700, Math.sign(p.x - G.x) * .8); }
    near.push(c); }
  near.sort((a, b) => Math.abs(a.m.position.z) - Math.abs(b.m.position.z)); const uc = u.uCars.value; uc[0].set(G.x, 0, HALF_L, 1); for (let k = 0; k < 8; k++) { const c = near[k]; c ? uc[k + 1].set(c.m.position.x, c.m.position.z, c.hl, c.dir) : uc[k + 1].set(0, 0, 0, 1); }
  // 그래픽 단계
  G.wave += dt * (120 + G.wave * 3.2); u.uWave.value = G.wave; if (G.wave > 760) u.uS0.value = u.uS1.value;
  if (live && G.wave > 760) { const s = G.stage; if (s < 5 && G.v >= STAGES[s + 1].at) setStage(s + 1); else if (s > 0 && G.v < STAGES[s].at - DROP) setStage(s - 1); }
  if (crashing && G.crashT > .75 && G.stage > 0 && G.wave > 760) setStage(0); if (crashing && G.crashT > 1.7) over();
  G.hit *= Math.exp(-dt * 4); R.fu.uHit.value = G.hit; u.uTime.value = G.t % 1000; u.uDist.value = odo % 16384; u.uSpeed.value = G.mode === 'title' || G.mode === 'over' ? 0 : clamp((G.v - 60) / 270, 0, 1);
  // 카메라
  const por = innerHeight > innerWidth, k = u.uSpeed.value, cam = R.cam; cam.fov = (por ? 64 : 50) + k * 16; cam.position.set(G.x * .82, (por ? 3.7 : 2.7) - k * .5, (por ? 8.6 : 7.4) - k * .7); if (k > .5) { const j = (k - .5) * .03; cam.position.x += Math.sin(G.t * 47) * j; cam.position.y += Math.sin(G.t * 39 + 1) * j; }
  cam.lookAt(G.x * .88, por ? .9 : 1.1, -9); cam.rotation.z -= G.steer * .022; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const vp = new T.Vector3(b * 22500, 1 + u.uBend.value.y * 22500, -150).project(cam); R.fu.uVP.value.set(vp.x * .5 + .5, vp.y * .5 + .5);
  // 소리: 가상 변속
  const gears = [0, 62, 108, 160, 220, 290, 390]; let g = 1; while (g < 6 && G.v > gears[g]) g++; const f = (G.v - gears[g - 1] * .55) / (gears[g] - gears[g - 1] * .55); snd.update(1100 + 5600 * clamp(f, 0, 1), brake ? 0 : crashing ? 0 : 1, G.v, G.stage, live ? 1 : crashing ? .3 : 0);
  if (live) { $('dist').textContent = fmt(G.dist); $('kmh').textContent = Math.round(G.v); const s = G.stage, a = STAGES[s].at, z = s < 5 ? STAGES[s + 1].at : TOP; $('bar').style.transform = `scaleX(${clamp((G.v - a) / (z - a), 0, 1)})`; $('nx').textContent = s < 5 ? `다음 그림까지 ${Math.max(0, Math.ceil(z - G.v))} km/h` : '최고 그래픽'; $('bk').classList.toggle('on', brake); }
}

/* ---------- 버튼과 반복 ---------- */
$('go').onclick = begin; $('again').onclick = begin; $('pause').onclick = pause; $('resume').onclick = resume;
$('mute').onclick = () => { snd.mute(snd.on); ui(); }; inp.tiltOn = store.get('sketchrun.tilt') !== '0'; $('tiltb').onclick = () => { inp.tiltOn = !inp.tiltOn; store.set('sketchrun.tilt', inp.tiltOn ? '1' : '0'); ui(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }); let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => R.resize(), 80); });
if (G.best) $('tbest').textContent = `최고 기록 ${fmt(G.best)}`;
let last = 0, slow = 0, cnt = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (G.manual) return;
  if (G.mode !== 'pause') { let dt = Math.min(raw, .1); if (G.mode === 'crash' && G.crashT < .5) dt *= .45; const n = Math.ceil(dt / .02) || 1; for (let k = 0; k < n; k++) step(dt / n); R.render(); }
  // 느린 기기에서는 해상도를 낮춘다
  if (raw < .2 && G.mode === 'play') { slow += raw; if (++cnt === 60) { const avg = slow / 60; if (avg > .0235 && R.q > .5) { R.q *= .85; if (R.q < .65) R.noRefl = true; R.resize(); } slow = cnt = 0; } }
}
document.body.dataset.stage = 0; ui(); requestAnimationFrame(t => { last = t; frame(t); });
window.game = { G, R, step, begin, setStage, pool };
