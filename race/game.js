import * as T from './three.module.min.js';
import { Renderer } from './render.js';
import { playerCar, trafficCar, TYPES, chunk, ground, CHUNK, flame, cone, barrier } from './world.js';
import { Sound } from './audio.js';

/* ---------- 조정값 ---------- */
export const STAGES = [ // 이 속도(km/h)를 넘으면 해당 그래픽으로 올라간다. id는 shaders.js의 화풍 번호
  { at: 0, id: 0, name: '낙서' }, { at: 55, id: 1, name: '연필 스케치' }, { at: 66, id: 2, name: '색연필' }, { at: 83, id: 12, name: '수채화' }, { at: 103, id: 5, name: '초기 3D' }, { at: 125, id: 9, name: '팝아트' }, { at: 149, id: 13, name: '카툰' },
  { at: 175, id: 10, name: '애니' }, { at: 203, id: 14, name: '판타지 일러스트' }, { at: 233, id: 15, name: '크라임 포스터' }, { at: 265, id: 6, name: 'HD 3D' }, { at: 300, id: 7, name: '실사' }, { at: 340, id: 8, name: '4K' }, { at: 385, id: 11, name: '제로의 영역' } ];
const DROP = 8, LAST = STAGES.length - 1;  // 문턱보다 이만큼 느려지면 그래픽이 한 단계 내려간다
const ACCEL = [3, 2.9, 2.9, 2.9, 2.9, 2.9, 3, 3, 3.1, 3.1, 3, 2.9, 2.6, 1.4]; // 단계별 자동 가속 (km/h 매초)
const WAVE = 760; // 화풍이 바뀌는 과정의 길이 (G.wave가 이만큼 차면 끝: 카메라까지 경계선을 다 지났다)
const SEE = 440;  // 경계가 처음 나타나는 가장 먼 거리(m)
const START = 45, MIN = 30, TOP = 430, BRAKE = 48;
const CLEAN = 10, BOOST = 1.3; // 이만큼(초) 안 부딪치면 속도가 BOOST배. 부딪치면 사라지고 다시 센다
// 부딪쳤을 때 잃는 속도 = 기본 + 현재 속도 × 비율. 남은 속도가 DEAD 아래면 끝난다
const LOSS = { cone: [6, .03], swipe: [12, .07], barrier: [20, .12], rear: [25, .14], head: [45, .2], rail: [6, .03] }, DEAD = 32;
const ZACC = 2; // 제로의 영역에서는 속도 한계 없이 매초 이만큼 계속 빨라진다
const ZONE = 385; // 제로의 영역에서는 이 아래로 느려지지 않는다
const ZGAIN = 3; // 제로의 영역에서는 앞에서 부딪쳤든 아니든 무조건 이 배수
const GAIN = .1; // 안 부딪치고 그림체가 바뀔 때마다 가속이 이만큼씩 더 붙는다: 1.1배, 1.2배 … 부딪치면 1배부터 다시 (그림이 바뀌는 속도는 그대로)
const LANES = [-5.25, -1.75, 1.75, 5.25]; // 왼쪽 둘은 마주 오는 차로
const FAR = 400, HALF_W = .93, HALF_L = 2.18;

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

// 거리 간판도 이 글꼴로 그리므로 먼저 읽어 둔다. 못 읽어도 3초 뒤에는 시작한다
await Promise.race([Promise.allSettled(['"Black Han Sans"', '"Nanum Pen Script"'].map(f => document.fonts.load(`40px ${f}`, '가A1'))), new Promise(r => setTimeout(r, 3000))]);
let R; try { R = new Renderer($('view')); } catch (e) { console.error(e); $('fail').hidden = false; throw e; }
const snd = new Sound(), u = R.u;
const G = { mode: 'title', v: 60, dist: 0, x: 1.75, vx: 0, steer: 0, stage: 0, best: 0, solo: clamp(+(store.get('sketchrun.solo') ?? -1), -1, LAST), pick: clamp(+(store.get('sketchrun.pick') ?? 3), 0, LAST), zoneD: 0, zoneS: 0, t: 0, next: 120, wave: 999, hit: 0, crashT: 0, top: 0, topStage: 0, bend: 0, auto: false, ups: 0 };
const gain = () => G.zone ? ZGAIN : 1 + GAIN * G.ups; // G.ups: 마지막으로 부딪친 뒤 그림이 올라간 횟수

/* ---------- 장면 ---------- */
const player = R.player = R.mesh(playerCar(), { cells: [.03, .06], r: 3 }); R.scene.add(player); R.scene.add(R.mesh(ground(), { r: 900 }));
const warmQ = [], makeChunk = k => { const [a, b] = chunk(k), m = R.mesh(a, { cells: [.05, .12], r: 62, z: 32, near: [60, 125] }), x = R.mesh(b, { cells: [.06, .15], r: 62, z: 32, near: [30, 100], extra: true }); m.add(x); Object.assign(m.userData, { at: k * CHUNK, kind: k % 4 }); R.scene.add(m); warmQ.push(m); return m; };
const chunks = Array.from({ length: 8 }, (_, k) => makeChunk(k)), spare = []; // 화면에 까는 여덟 토막과, 돌려 가며 바꿔 끼울 예비 동네
{ let k = 8; const more = () => { if (k > 15) return; if (G.mode !== 'play' && G.mode !== 'crash') { const m = makeChunk(k++); m.visible = false; m.position.z = -4000; spare.push(m); } setTimeout(more, 90); }; setTimeout(more, 500); } // 달리는 중에는 만들지 않는다
const pool = [];
for (const [t, cs] of [['sedan', [0xf2f2f0, 0x2f6fd0, 0x23262c, 0xf08a1c, 0xb8bec6]], ['suv', [0x2c7a5a, 0xf0c52e, 0x7a4fc0]], ['truck', [0x2a6fc9, 0x3f9a58]], ['bus', [0x2f7fd8, 0x35a853]], ['porter', [0x2c5fae, 0xe9e8e4]]])
  for (const c of cs) { const g = trafficCar(t, c, c === 0x2c5fae); for (let k = 0; k < (t === 'sedan' || t === 'porter' ? 2 : 1); k++) { const m = R.mesh(g, { cells: [.045, .10], r: TYPES[t][0] + 1, near: [16, 55] }); m.visible = false; R.scene.add(m); pool.push({ m, hl: TYPES[t][0], hw: TYPES[t][1], on: false }); } }

const obst = []; // 공사 막이와 고깔
{ const b = barrier(), c = cone(); for (let k = 0; k < 11; k++) { const m = R.mesh(k < 3 ? b : c, { r: 2 }); m.visible = false; R.scene.add(m); obst.push({ m, kind: k < 3 ? 'barrier' : 'cone', hl: k < 3 ? .12 : .18, hw: k < 3 ? 1.1 : .18, on: false, sp: 0, dir: 0 }); } }
const tmpF = player.position.clone(), fire = R.mesh(flame()); fire.position.set(0, .3, 2.3); fire.visible = false; player.add(fire); R.loose = [fire];
// 불똥: 진행 방향으로 늘어난 작은 조각들
const SP = 60, sparks = Array.from({ length: SP }, () => ({ t: 0, p: [0, 0, 0], v: [0, 0, 0] })); let spk = 0; const sg = new T.BufferGeometry(), spos = new T.BufferAttribute(new Float32Array(SP * 12), 3); spos.setUsage(T.DynamicDrawUsage);
{ const n = [], c = [], a = [], i = []; for (let k = 0; k < SP; k++) { for (let j = 0; j < 4; j++) { n.push(0, 0, 1); c.push(1, .45 + (k % 5) * .1, .1); a.push(15, 0, 8, 0); } const b = k * 4; i.push(b, b+1, b+2, b, b+2, b+3); }
  sg.setAttribute('position', spos); sg.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); sg.setAttribute('aC', new T.Float32BufferAttribute(c, 3)); sg.setAttribute('aM', new T.Uint8BufferAttribute(a, 4)); sg.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(SP * 8), 2)); sg.setIndex(i); const m = R.mesh(sg); R.scene.add(m); R.loose.push(m); }
function spray(x, y, z, n, pow) { for (let k = 0; k < n; k++) { const s = sparks[spk = (spk + 1) % SP]; s.t = .35 + Math.random() * .5; s.p = [x, y, z]; s.v = [(Math.random() - .5) * pow, Math.random() * pow * .7, (Math.random() - .1) * pow * 1.4]; } }
function stepSparks(dt) { const A = spos.array; sparks.forEach((s, k) => { const o = k * 12; if (s.t <= 0) { A.fill(0, o, o + 12); return; } s.t -= dt; s.v[1] -= 14 * dt; for (let j = 0; j < 3; j++) s.p[j] += s.v[j] * dt; if (s.p[1] < .03) { s.p[1] = .03; s.v[1] *= -.4; } const [x, y, z] = s.p, w = .022 + s.t * .025, l = .045; A.set([x-w,y,z, x+w,y,z, x+w-s.v[0]*l,y+w-s.v[1]*l,z-s.v[2]*l, x-w-s.v[0]*l,y+w-s.v[1]*l,z-s.v[2]*l], o); }); spos.needsUpdate = true; }

/* ---------- 조작 ---------- */
const bars = STAGES.map(() => { const d = document.createElement('div'), i = document.createElement('i'); d.append(i); $('track').append(d); return i; });
const inp = { key: 0, brakeKey: false, tilt: 0, tiltOn: false, tiltSeen: false, touches: new Map() };
const view = $('view');
view.addEventListener('pointerdown', e => { if (G.mode !== 'play') return; e.preventDefault(); try { view.setPointerCapture(e.pointerId); } catch {} inp.touches.set(e.pointerId, { x0: e.clientX, x: e.clientX, drag: false, held: 0 }); hint(); });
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
  document.body.dataset.mode = G.mode; $('title').hidden = G.mode !== 'title'; $('over').hidden = G.mode !== 'over'; $('paused').hidden = G.mode !== 'pause' || !!G.zone; $('hud').hidden = G.mode !== 'play' && G.mode !== 'crash' && !(G.mode === 'pause' && G.zone);
  $('tiltb').hidden = !inp.tiltSeen; $('tiltb').setAttribute('aria-pressed', String(inp.tiltOn)); $('tiltb').textContent = inp.tiltOn ? '기울기 켜짐' : '기울기 꺼짐'; $('mute').textContent = snd.on ? '소리 켜짐' : '소리 꺼짐'; $('mute').setAttribute('aria-pressed', String(snd.on));
}
const text = (id, v) => { const e = $(id); if (e.val !== v) e.textContent = e.val = v; }; // 글자가 바뀔 때만 고쳐 쓴다
const fmt = m => m < 1000 ? `${Math.floor(m)} m` : `${(m / 1000).toFixed(2)} km`;
const stageFor = v => { let s = 0; while (s < LAST && v >= STAGES[s + 1].at) s++; return s; };
function setStage(n) { const id = STAGES[n].id; if (id === u.uS1.value) return; if (G.wave < WAVE * .7 && u.uS0.value !== u.uS1.value) { if (u.uS0.value === id) u.uS1.value = id; } else u.uS0.value = u.uS1.value; u.uS1.value = id; G.wave = 0; u.uWave.value = SEE; /* 지난 경계선 값이 남아 있으면 첫 순간 온 화면이 새 화풍으로 번쩍인다 */ const up = n > G.stage; { const ms = G.v / 3.6, wait = up ? lerp(3.2, 5, clamp((G.v - 60) / 240, 0, 1)) : 1.8; G.lineD = G.line = clamp(ms * wait, 45, SEE - 10); G.lineT = 0; G.crossed = false; if (n === LAST && G.mode === 'play') snd.rise(wait); if (n < LAST) leaveZone(); } /* 경계선을 세울 지점: 지금 속도로 몇 초 앞의 길 위 */ u.uUp.value = up ? 1 : 0; G.stage = n; if (G.mode === 'play') { G.topStage = Math.max(G.topStage, n); } }
const smooth01 = x => (x = clamp(x, 0, 1), x * x * (3 - 2 * x));
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
// 제로의 영역: 마지막 경계선을 넘으면 속도만 남고, 브레이크와 일시정지가 사라진다. 부딪쳐 밀려나면 풀린다
function enterZone() {
  G.beat = 0; G.dub = true; G.pulse = 0; G.rush = 9; G.nextSurge = 5; G.zone = true; G.zoneT = 0; G.slow = 1.1; inp.touches.forEach(t => t.drag = true); document.body.dataset.zone = ''; for (const id of ['banner', 'loss']) $(id).classList.remove('go'); /* 영역이 풀릴 때 지난 글자가 다시 뜨지 않게 */ snd.zone(true); navigator.vibrate?.([70, 60, 180]);
  for (const c of [...pool, ...obst]) if (c.on && c.m.position.z > -150) c.on = c.m.visible = false; // 번쩍이는 동안 억울하게 부딪치지 않게 앞을 비운다
}
function leaveZone() { if (!G.zone) return; G.zone = false; delete document.body.dataset.zone; snd.zone(false); }
function cross() { // 차가 경계선을 넘는 순간: 이름과 소리, 글자 모양이 바뀐다
  const n = G.stage, up = !!u.uUp.value; G.crossed = true; if (G.mode === 'play' && G.solo < 0) G.ups = Math.max(0, G.ups + (up ? 1 : -1)); document.body.dataset.stage = u.uS1.value; if (G.mode === 'play' && n === LAST) enterZone(); else if (G.mode === 'play') { snd.level(up, n, STAGES[n].id); { const b = $('banner'); b.textContent = STAGES[n].name; if (G.ups) { const s = document.createElement('small'); s.textContent = `가속 ×${gain().toFixed(1)}`; b.append(s); } b.classList.toggle('down', !up); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); } } }
/* 모드: G.solo가 -1이면 속도에 따라 그림이 진화하고, 0 이상이면 그 장면 하나로 끝까지 달린다 */
const bestKey = () => G.solo < 0 ? 'sketchrun.best' : `sketchrun.best.${STAGES[G.solo].id}`;
function show(n) { // 경계선 없이 바로 그 장면으로 바꾼다
  if (n === LAST && !R.skyReady) return; G.stage = n; u.uS0.value = u.uS1.value = STAGES[n].id; G.wave = WAVE + 1; G.crossed = true; document.body.dataset.stage = STAGES[n].id; }
function menu() { // 첫 화면의 모드와 장면 고르기
  const one = G.solo >= 0; if (one) G.solo = G.pick; store.set('sketchrun.solo', String(G.solo)); store.set('sketchrun.pick', String(G.pick)); $('m0').setAttribute('aria-pressed', String(!one)); $('m1').setAttribute('aria-pressed', String(one)); $('pickrow').hidden = !one; $('pname').textContent = STAGES[G.pick].name;
  G.best = +store.get(bestKey()) || 0; $('tbest').textContent = G.best ? `최고 기록 ${fmt(G.best)}` : one ? '이 장면은 아직 기록이 없습니다' : '빨라질수록 세상이 그려집니다'; $('tnote').textContent = !one ? '부딪치면 느려지고 그래픽도 떨어집니다' : G.pick === LAST ? '브레이크도 일시정지도 없습니다. 부딪치면 끝' : '고른 장면 하나로 끝까지 달립니다';
  const wait = one && G.pick === LAST && !R.skyReady; $('go').disabled = wait; $('go').textContent = wait ? '그리는 중…' : '출발'; show(one ? G.pick : 0); }
function home() { leaveZone(); clearCars(); endBoost(); player.rotation.set(0, 0, 0); player.position.y = 0; Object.assign(G, { mode: 'title', glitch: 0, hit: 0, inv: 0, kx: 0, wob: 0, next: 60 }); menu(); ui(); }
function clearCars() { for (const c of [...pool, ...obst]) { c.on = false; c.m.visible = false; } }
function begin() {
  leaveZone();  snd.start(); askTilt(); clearCars(); inp.touches.clear(); Object.assign(G, { mode: 'play', ups: 0, v: START, dist: 0, x: 1.75, vx: 0, steer: 0, next: 60, hit: 0, crashT: 0, top: 0, topStage: 0, inv: 0, wob: 0, kx: 0, hits: 0, slow: 0, glitch: 0, nextOb: 420, clean: 0, bk: 1, on: false, boost: 0, ring: 9 }); $('boost').classList.remove('on'); player.rotation.set(0, 0, 0); player.position.y = 0;
  Object.assign(G, { zoneD: 0, zoneS: 0, best: +store.get(bestKey()) || 0 }); document.body.toggleAttribute('data-solo', G.solo >= 0);
  if (G.solo >= 0) { show(G.solo); G.topStage = G.solo; if (G.solo === LAST) { G.v = ZONE; enterZone(); } } else if (G.stage) setStage(0); $('hint').textContent = navigator.maxTouchPoints ? '좌우로 밀거나 기울여 조향, 꾹 누르면 브레이크' : '← → 조향, 스페이스 브레이크'; hint(true); setTimeout(() => hint(), 4500); document.activeElement?.blur(); ui();
}
let odo = 0; // odo: 배경용 누적 거리 (재시작해도 끊기지 않는다)
function pause(force) { if (G.mode !== 'play' || G.zone && force !== true) return; // 제로의 영역에서는 손으로 멈출 수 없다. 전화가 오거나 앱을 벗어나면(force) 멈춘다
  G.mode = 'pause'; clearInterval(cnt); $('count').hidden = true; inp.touches.clear(); keys.clear(); kset(); snd.pause(true); ui(); }
// 제로의 영역에서 앱을 벗어났다가 돌아오면 멈춤 화면 없이 셋을 세고 바로 이어 달린다
let cnt = 0; function back() { if (G.mode !== 'pause' || !G.zone || document.hidden) return; clearInterval(cnt); let n = 3; $('count').textContent = n; $('count').hidden = false; cnt = setInterval(() => { if (--n) { $('count').textContent = n; return; } clearInterval(cnt); $('count').hidden = true; resume(); }, 700); }
function resume() { if (G.mode !== 'pause') return; G.mode = 'play'; snd.pause(false); ui(); }
function endBoost() { G.clean = 0; G.on = false; G.bk = 1; $('boost').classList.remove('on'); }
function startBoost() { G.on = true; G.ring = 0; G.fire = .8; snd.boost(); navigator.vibrate?.(40); $('boost').classList.add('on'); }
function hit(kind, c) { // 부딪친 만큼 느려지고, 느려진 만큼 그래픽이 낮아진다
  const [a, b] = LOSS[kind], before = G.v, keep = G.v / G.bk, loss = before - keep + a + b * keep, bump = a + b * keep, side = Math.sign(G.x - (c ? c.m.position.x : Math.sign(G.x) * 9)) || 1; G.hits++; G.ups = 0; $('banner').classList.remove('go'); const boosted = G.on; endBoost();
  if (c) { c.hit = true; const ms = G.v / 3.6; spray((G.x + c.m.position.x) / 2, .6, clamp(c.m.position.z / 2, -2.4, 2), kind === 'cone' ? 4 : 26, 5 + G.v / 40); }
  if ((G.zone || G.v - loss < DEAD) && kind !== 'cone' && kind !== 'rail') { crash(c); return; } // 제로의 영역에서는 한 번의 사고로 끝난다
  G.v = Math.max(G.zone ? ZONE : MIN, G.v - loss); G.inv = kind === 'cone' ? .15 : 1.2; G.hit = Math.min(1, bump / 60); G.glitch = Math.min(1, bump / 55 + (boosted ? .15 : 0)); G.slow = kind === 'cone' || kind === 'rail' ? 0 : .32; G.br = 1; snd.bump(bump / 60); navigator.vibrate?.(Math.min(160, bump * 2));
  if (c) { const ms = before / 3.6, p = kind === 'cone' ? 6 : kind === 'swipe' ? 3 : 5; c.push = -side * p * (.7 + Math.random() * .6); c.spin = -side * (kind === 'swipe' ? .8 : 2.6 + Math.random() * 2); c.vy = kind === 'cone' ? 5 + ms * .05 : kind === 'swipe' ? 0 : 2.2 + ms * .025; c.sp = kind === 'head' ? -c.sp * .1 : ms * (kind === 'cone' ? 1.25 : kind === 'swipe' ? .55 : 1.02) + 3; }
  G.kx = side * (kind === 'cone' ? 0 : kind === 'rail' ? 0 : 4.5); G.wob = side * Math.min(.5, bump / 130);
  const n = $('loss'); n.textContent = `-${Math.round(before - G.v)} km/h`; n.classList.remove('go'); void n.offsetWidth; n.classList.add('go');
  if (G.solo < 0 && stageFor(G.v) < G.stage) setStage(stageFor(G.v));
}
function crash(c) {
  leaveZone();  G.mode = 'crash'; G.crashT = 0; G.hit = 1; G.glitch = 1; G.spin = (G.x < c.m.position.x ? 1 : -1) * (2 + G.v / 120); snd.crash(); navigator.vibrate?.(180); c.push = (c.m.position.x - G.x || .5) * 3; c.spin = -G.spin * .6; c.vy = 2; c.sp = Math.abs(c.sp) * .3;
}
function over() {
  G.mode = 'over'; G.overAt = G.t; const nb = G.dist > G.best; if (nb) { G.best = G.dist; store.set(bestKey(), String(Math.floor(G.best))); }
  $('odist').textContent = fmt(G.dist); $('obest').textContent = nb ? '최고 기록!' : `최고 ${fmt(G.best)}`; $('otop').textContent = `최고 속도 ${Math.round(G.top)} km/h · ${STAGES[G.topStage].name}${G.solo < 0 ? '까지 발전' : ''}`;
  { const z = G.zoneS > 0, b = +store.get('sketchrun.zbest') || 0, nz = G.zoneD > b; if (z && nz) store.set('sketchrun.zbest', String(Math.floor(G.zoneD))); $('ozone').hidden = !z; $('ozone').textContent = z ? `제로의 영역 ${fmt(G.zoneD)} · ${Math.floor(G.zoneS)}초${nz ? ' 신기록!' : ''}` : ''; } ui(); $('again').focus({ preventScroll: true });
}

function laneBusy(eta) { const s = new Set(), ms = G.v / 3.6; for (const c of [...pool, ...obst]) if (c.on && !c.hit && c.kind !== 'cone') { const e = -c.m.position.z / Math.max(1, ms - c.sp); if (Math.abs(e - eta) < .75) s.add(c.lane); } return s; }
function put(c, lane, x, z) { Object.assign(c, { on: true, lane, sp: 0, dir: 0, near: true, push: 0, spin: 0, vy: 0, hit: false }); c.m.visible = true; c.m.position.set(x, 0, z); c.m.rotation.set(0, 0, 0); }
function spawnWork() { // 공사 구간: 우리 쪽 한 차로를 막고 고깔로 미리 알린다
  const b = obst.find(o => !o.on && o.kind === 'barrier'), cs = obst.filter(o => !o.on && o.kind === 'cone'); if (!b || cs.length < 4) return false; const lane = 2 + (Math.random() * 2 | 0), busy = laneBusy(FAR / (G.v / 3.6)); busy.add(lane); if (busy.size > 2) return false;
  if (pool.some(c => c.on && c.lane === lane && c.m.position.z < -FAR + 60)) return false; put(b, lane, LANES[lane], -FAR); const s = lane === 3 ? -1 : 1; for (let k = 0; k < 4; k++) put(cs[k], lane, LANES[lane] - s * 1.3 + s * k * .85, -FAR + 6 + (3 - k) * 5); return true;
}
function spawn() { // 듬성듬성, 그리고 반드시 빠져나갈 차로를 남긴다
  const free = pool.filter(c => !c.on); if (!free.length) return false;
  const ms = G.v / 3.6, lane = Math.random() < .35 ? LANES.reduce((a, l, k) => Math.abs(l - G.x) < Math.abs(LANES[a] - G.x) ? k : a, 0) : Math.random() * 4 | 0, fwd = lane > 1;
  const sp = fwd ? clamp(ms * lerp(.38, .6, Math.random()), 7, 30) : lerp(10, 20, Math.random()), close = fwd ? ms - sp : ms + sp; if (close < 2) return false;
  const eta = FAR / close; const others = laneBusy(eta); for (const c of [...pool, ...obst]) if (c.on && c.lane === lane && c.m.position.z < -FAR + 40) return false; others.add(lane); if (others.size > (G.dist < 6000 ? 2 : 3)) return false;
  const c = free[Math.random() * free.length | 0]; Object.assign(c, { on: true, lane, sp: fwd ? sp : -sp, dir: fwd ? 1 : -1, near: false, push: 0, spin: 0, vy: 0, hit: false }); c.m.visible = true; c.m.position.set(LANES[lane] + (Math.random() - .5) * .3, 0, -FAR); c.m.rotation.set(0, fwd ? 0 : Math.PI, 0); return true;
}
function autopilot() { // 자동 주행: 첫 화면 배경과 난이도 점검에 쓴다
  const ms = G.v / 3.6; let best = -1e9, bx = 1.75; for (let k = 0; k < 4; k++) { let s = k > 1 ? 3 : 0; s -= Math.abs(LANES[k] - G.x) * .8; const lo = Math.min(LANES[k], G.x) - 2, hi = Math.max(LANES[k], G.x) + 2; for (const c of [...pool, ...obst]) if (c.on && !c.hit) { const e = (-c.m.position.z - c.hl - 3) / Math.max(1, ms - c.sp), p = c.m.position; if (p.z < 5 + c.hl) { if (c.lane === k && e < 2.6) s -= (2.6 - e) * 12; if (p.x > lo && p.x < hi && e < .45) s -= 14; } } if (s > best) { best = s; bx = LANES[k]; } } return clamp((bx - G.x) * .9, -1, 1);
}

function step(dt) {
  G.t += dt; const live = G.mode === 'play', crashing = G.mode === 'crash', demo = G.mode === 'title' || G.auto;
  let drag = 0, brake = false; if (live) { let anyDrag = false, held = false; for (const t of inp.touches.values()) { if (t.drag) { anyDrag = true; drag = clamp((t.x - t.x0) / dragLen(), -1, 1); } else if ((t.held += dt) > .12) held = true; } brake = !G.zone && (held || inp.brakeKey); // 누르고만 있으면 브레이크, 옆으로 밀면 조향
    if (!anyDrag && inp.tiltOn) drag = inp.tilt; }
  const want = demo && !crashing ? autopilot() : live ? clamp(drag + inp.key, -1, 1) : 0;
  G.steer += (want - G.steer) * (1 - Math.exp(-dt * 11));
  if (live) { G.clean += dt; if (!G.on && !G.zone && G.clean >= CLEAN) startBoost();
    const k0 = G.bk; if (G.on) G.bk = Math.min(BOOST, G.bk + dt * (BOOST - 1) / 1.4); // 1.4초에 걸쳐 1.3배가 된다
    G.v = clamp(G.v * G.bk / k0 + (brake ? -BRAKE : G.inv > .6 ? 0 : (G.zone ? ZACC : ACCEL[G.solo < 0 ? G.stage : stageFor(G.v)]) * gain()) * dt, G.zone ? ZONE : MIN, G.zone ? Infinity : TOP); G.top = Math.max(G.top, G.v); }
  else if (crashing) { G.crashT += dt; G.v *= Math.exp(-dt * 2.2); } else if (G.mode === 'over') G.v *= Math.exp(-dt * 2); else G.v = 62;
  const ms = G.v / 3.6, adv = ms * dt; if (live) { G.dist += adv; if (G.zone) { G.zoneD += adv; G.zoneS += dt; } } odo += adv;
  const vx = G.steer * (5.2 + ms * .1); if (!crashing && G.mode !== 'over') { G.vx = vx; G.x += (vx + (G.kx || 0)) * dt; G.kx = (G.kx || 0) * Math.exp(-dt * 5); G.inv = Math.max(0, (G.inv || 0) - dt);
    if (Math.abs(G.x) > 6.75) { const s = Math.sign(G.x); G.x = s * 6.75; if (live && !G.rail) { G.rail = true; if (Math.abs(vx) > 4 && G.v > 50) { hit('rail'); spray(G.x + s, .3, .5, 16, 6); } } if (live && G.v > 50 && Math.abs(want) > .2) { G.v = Math.max(G.zone ? ZONE : MIN, G.v - 16 * dt); if (Math.random() < dt * 30) spray(G.x + s * .95, .25, 1, 2, 5); } } else if (Math.abs(G.x) < 6.3) G.rail = false; }
  // 도로 굽이
  const b = Math.sin(odo * .0031) * .00042 + Math.sin(odo * .0013 + 2) * .0005; u.uBend.value.set(b, -.00012 + Math.sin(odo * .0019) * .00016);
  R.px = G.x; // 플레이어 자세
  G.br = lerp(G.br || 0, brake || crashing ? 1 : 0, 1 - Math.exp(-dt * 14)); u.uBrake.value = G.br; player.position.x = G.x;
  if (crashing || G.mode === 'over') { if (crashing) { player.rotation.y += G.spin * dt * Math.exp(-G.crashT * 1.6) * 2.2; player.position.y = Math.max(0, Math.sin(Math.min(1, G.crashT * 2.2) * Math.PI) * .55); player.rotation.z = Math.sin(Math.min(1, G.crashT * 2.2) * Math.PI) * .22 * Math.sign(G.spin); } }
  else { G.wob = (G.wob || 0) * Math.exp(-dt * 3.2); player.rotation.y = -G.steer * .13 + Math.sin(G.t * 13) * G.wob; player.rotation.z = G.steer * .035; player.rotation.x = G.br * .012; player.position.y = Math.abs(G.wob) * .12 * Math.abs(Math.sin(G.t * 9)) + Math.sin(G.t * 31) * .004 * Math.min(1, G.v / 150); }
  // 배경 토막
  for (let k = 0; k < chunks.length; k++) { let m = chunks[k]; if (odo - m.userData.at > CHUNK + 24) { const at = m.userData.at + chunks.length * CHUNK, j = spare.findIndex(c => c.userData.ready && c.userData.kind === m.userData.kind); // 건널목 자리는 같은 종류끼리만 바꾼다
      if (j >= 0) { m.visible = false; m.position.z = -4000; m.userData.ready = true; spare.push(m); m = chunks[k] = spare.splice(j, 1)[0]; m.visible = true; } m.userData.at = at; } m.position.z = odo - m.userData.at; }
  // 다른 차
  if (G.mode !== 'over' && !crashing) { G.next -= adv; if (G.next <= 0) G.next = spawn() ? lerp(.75, 1.35, Math.random()) * (42 + ms * .75) * lerp(1, .62, clamp(G.dist / 15000, 0, 1)) : 12; }
  if (G.mode === 'play' && G.dist > 350) { G.nextOb -= adv; if (G.nextOb <= 0) G.nextOb = spawnWork() ? 450 + Math.random() * 600 + ms * 4 : 25; }
  const near = [], all = [...pool, ...obst];
  for (const c of all) if (c.on) { const p = c.m.position;
    if (c.dir > 0 && !c.hit) for (const o of all) if (o !== c && o.on && !o.hit && o.kind !== 'cone' && o.lane === c.lane && o.m.position.z < p.z && p.z - o.m.position.z < o.hl + c.hl + 9 && o.sp < c.sp) c.sp = o.sp; // 앞차를 따라간다
    p.z += (ms - (crashing || G.mode === 'over' ? c.sp * .6 : c.sp)) * dt; if (c.push) { p.x += c.push * dt; c.push *= Math.exp(-dt * 2); c.m.rotation.y += c.spin * dt; c.spin *= Math.exp(-dt * 1.6); }
    if (c.hit) { c.vy -= 13 * dt; p.y = Math.max(0, p.y + c.vy * dt); if (p.y > 0) { c.m.rotation.z += c.spin * dt * .5; c.m.rotation.x -= Math.abs(c.spin) * dt * (c.kind ? 1.6 : .1); } else { c.vy = c.vy < -2 ? -c.vy * .3 : 0; c.m.rotation.z *= Math.exp(-dt * 8); c.m.rotation.x *= Math.exp(-dt * 8); } c.sp *= Math.exp(-dt * .55); }
    if (c.hit && !c.kind && p.z + c.hl > R.cam.position.z - 5.5 && Math.abs(p.x - R.cam.position.x) < c.hw + 1.6 + (c.hl - c.hw) * Math.abs(Math.sin(c.m.rotation.y))) { c.on = c.m.visible = false; continue; } // 튕겨 나온 차가 카메라를 덮치면 화면이 까매지므로 치운다
    if (p.z > 16 || p.z < -FAR - 60) { c.on = c.m.visible = false; continue; }
    const dx = Math.abs(p.x - G.x), dz = Math.abs(p.z); if (live && G.mode === 'play' && !c.hit && G.inv <= (c.kind ? .9 : 0) && dx < HALF_W + c.hw - .1 && dz < HALF_L + c.hl - .15) hit(c.kind || (HALF_W + c.hw - dx < .55 && dz < HALF_L + c.hl - .6 ? 'swipe' : c.dir > 0 ? 'rear' : 'head'), c);
    if (live && !c.hit && !c.near && dz < 2.5 && dx < 3.4) { c.near = true; snd.burst(900 + G.v * 4, 260, .32, .25 + G.v / 700, Math.sign(p.x - G.x) * .8); }
    if (c.kind !== 'cone') near.push(c); }
  near.sort((a, b) => Math.abs(a.m.position.z) - Math.abs(b.m.position.z)); const uc = u.uCars.value; uc[0].set(G.x, 0, HALF_L, 1); for (let k = 0; k < 8; k++) { const c = near[k]; c ? uc[k + 1].set(c.m.position.x, c.m.position.z, c.hl, c.dir) : uc[k + 1].set(0, 0, 0, 1); }
  // 그래픽 단계
  if (G.wave <= WAVE) { // 경계선은 길 위에 멈춰 있고, 차가 달린 만큼만 가까워진다. 거의 멈췄거나 사고가 났을 때만 스스로 다가온다
    G.line -= dt * Math.max(ms, G.lineD / 9, live ? 0 : 130); G.lineT += dt; const W = G.line * (G.line > 0 ? (SEE / G.lineD) ** (1 - Math.min(1, G.lineT / .9)) : 1), end = -(R.cam.position.z + 1.3); // 처음 0.9초는 먼 곳부터 그 지점까지 새 세상이 펼쳐진다
    u.uWave.value = W; G.wave = W < end ? WAVE + 1 : WAVE * clamp(1 - (G.line - end) / (G.lineD - end), 0, 1); if (G.line < 0 && !G.crossed) cross(); if (G.wave > WAVE) u.uS0.value = u.uS1.value;
  } else { u.uS0.value = u.uS1.value; if (!G.crossed) cross(); }
  if (live && G.solo < 0 && G.wave > WAVE) { const s = G.stage; if (s < LAST && G.v >= STAGES[s + 1].at) { if (STAGES[s + 1].id !== 11 || R.skyReady) setStage(s + 1); } else if (s > 0 && G.v < STAGES[s].at - DROP) setStage(s - 1); }
  if (crashing && G.crashT > .75 && G.stage > 0 && G.solo < 0) setStage(0); if (crashing && G.crashT > 1.7) over();
  G.boost = lerp(G.boost || 0, G.on && live ? 1 : 0, 1 - Math.exp(-dt * 4)); G.ring = (G.ring ?? 9) + dt * 1.5; R.fu.uBoost.value = G.boost; R.fu.uRing.value = G.ring;
  { const w = clamp((ms - 12) / 50, 0, 1), ps = u.uPlume.value, uv = u.uCars.value, bb = u.uBend.value; for (let k = 0; k < 9; k++) { const c = uv[k]; if (!c.z) { ps[k].set(0, 0, 0, 0); continue; } const v = k ? .8 : 1, z = c.y + (k ? c.w : 1) * (c.z + 1.9), d = Math.max(0, -z); ps[k].set(c.x + bb.x * d * d, .42 + bb.y * d * d, z, (k ? .42 : .17) * w * v * (z > 7 ? 0 : 1)); } }
  stepSparks(dt); G.glitch = (G.glitch || 0) * Math.exp(-dt * 4.5); R.fu.uGlitch.value = G.glitch; G.hit *= Math.exp(-dt * 4); R.fu.uHit.value = G.hit; u.uTime.value = G.t % 1000; u.uDist.value = odo % 16384; u.uSpeed.value = G.mode === 'title' || G.mode === 'over' ? 0 : clamp((G.v - 60) / 300, 0, 1);
  // 카메라
  const por = innerHeight > innerWidth, k = u.uSpeed.value, cam = R.cam; if (G.zone) G.zoneT += dt / (G.slow > 0 ? .4 : 1); G.zk = lerp(G.zk || 0, G.zone ? 1 : 0, G.zone && G.zoneT < .1 ? 1 : 1 - Math.exp(-dt * 6)); if (G.zone && live && G.zoneT > G.nextSurge) { G.rush = 0; G.nextSurge = G.zoneT + 4.5 + Math.random() * 3; snd.surge(); } G.rush = Math.min(9, (G.rush ?? 9) + dt); // 몇 초마다 빛의 파도가 지나간다. 카메라는 건드리지 않는다: 확 멀어졌다 당겨지면 어지럽다
  const long = G.zone ? clamp((G.zoneT - 3) / 110, 0, 1) : 0; G.eye = lerp(G.eye || 0, long, 1 - Math.exp(-dt * 3)); G.pulse = (G.pulse || 0) * Math.exp(-dt * 7); // 심장: 분당 62번에서 시작해 2분쯤이면 155번
  if (G.zone && live && G.zoneT > 2.6) { G.beat += dt * lerp(62, 155, long) / 60; if (G.beat >= 1) { G.beat -= 1; G.dub = false; G.pulse = 1; snd.heart(long); } else if (!G.dub && G.beat > .3) { G.dub = true; G.pulse = Math.max(G.pulse, .55); snd.heart(long, true); } } R.fu.uEye.value.set(G.eye, G.zone ? G.pulse * (calm ? .2 : 1) : 0);
  const pull = G.zk * (calm ? .3 : 1), deep = G.zone ? smooth01(G.zoneT / 2.2) * (.78 + .42 * clamp(G.zoneT / 100, 0, 1)) : .8; R.fu.uZone.value.set(G.zk, G.zone ? G.zoneT : 9, calm ? .35 : 1, (calm ? .3 : 1) * deep); R.fu.uRush.value.set(G.rush ?? 9, (calm ? .3 : 1) * smooth01(((G.zone ? G.zoneT : 0) - 1.5) / 45));
  cam.fov = (por ? 64 : 50) + k * 16 + G.boost * 5 + pull * 13 * deep; cam.position.set(G.x * .82, lerp(por ? 3.7 : 2.7, por ? 2.75 : 2.05, k), lerp(por ? 8.6 : 7.4, por ? 7.3 : 6.3, k)); if (k > .5) { const j = (k - .5) * .03; cam.position.x += Math.sin(G.t * 47) * j; cam.position.y += Math.sin(G.t * 39 + 1) * j; }
  if (pull > .001) { cam.position.z -= pull * 1.25 * deep; cam.position.y -= pull * .35 * deep; } // 낮고 가깝게 붙는다
  cam.lookAt(G.x * .88, por ? .9 : 1.1, -9); cam.rotation.z -= G.steer * (.022 + pull * .03) - pull * Math.sin(G.t * .9) * .012; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const vp = new T.Vector3(b * 22500, 1 + u.uBend.value.y * 22500, -150).project(cam); R.fu.uVP.value.set(vp.x * .5 + .5, vp.y * .5 + .5);
  // 소리: 가상 변속
  const gears = [0, 62, 108, 165, 235, 320, 440]; let g = 1; while (g < 6 && G.v > gears[g]) g++; if (live && g > G.gear) { G.fire = .22; snd.pop(); } G.gear = g; G.fire = Math.max(0, (G.fire || 0) - dt); fire.visible = G.fire > 0 || (G.on && live && Math.sin(G.t * 9) > .2); fire.scale.set(1, 1, .5 + Math.random() * 1.1); const f = (G.v - gears[g - 1] * .55) / (gears[g] - gears[g - 1] * .55); if (G.on) { fire.scale.z *= .62; fire.scale.x = fire.scale.y = .8; } { const hd = [6, 7, 8, 11].includes(u.uS1.value), on = fire.visible || (G.on && live), f = R.fu.uFire.value; if (hd) fire.visible = false; player.updateMatrixWorld(); fire.getWorldPosition(tmpF); f.set(tmpF.x, tmpF.y, tmpF.z, on && hd ? Math.min(1, Math.max(.45, fire.scale.z)) : 0); } snd.update(1100 + 5600 * clamp(f, 0, G.zone ? 1.12 : 1), brake ? 0 : crashing ? 0 : 1, G.v, G.stage, live ? 1 : crashing ? .3 : 0);
  if (live) { text('dist', fmt(G.dist)); text('kmh', String(Math.round(G.v))); const s = G.stage, a = STAGES[s].at, z = s < LAST ? STAGES[s + 1].at : TOP; for (let k = 0; k <= LAST; k++) { const w = k < s ? 1 : k > s ? 0 : clamp((G.v - a) / (z - a), .04, 1).toFixed(2); if (bars[k].w !== w) bars[k].style.transform = `scaleX(${bars[k].w = w})`; } text('nx', G.solo >= 0 ? STAGES[s].name : s < LAST ? `다음 그래픽까지 ${Math.max(0, Math.ceil(z - G.v))} km/h` : '마지막 경계선이 다가옵니다'); $('bk').classList.toggle('on', brake); { const m = G.solo < 0 ? (G.ups ? `가속 ×${gain().toFixed(1)}` : '') : G.on ? `부스트 ×${BOOST}` : ''; if (G.mul !== m) { G.mul = m; const b = $('boost'); b.classList.toggle('lit', !!m); b.classList.remove('pop'); if (m) { $('mul').textContent = m; void b.offsetWidth; b.classList.add('pop'); } } } /* 지금 가속 배수. 한 장면 모드에는 배수가 없어 부스트만 알린다 */ $('cl').style.transform = `scaleX(${G.on ? 1 : clamp(G.clean / CLEAN, 0, 1)})`; }
}

/* ---------- 버튼과 반복 ---------- */
$('m0').onclick = () => { G.solo = -1; menu(); }; $('m1').onclick = () => { G.solo = G.pick; menu(); }; for (const [id, d] of [['prev', -1], ['next', 1]]) $(id).onclick = () => { G.pick = (G.pick + d + STAGES.length) % STAGES.length; menu(); };
const policy = on => { $('privacy').hidden = !on; $(on ? 'pvx' : 'pv').focus({ preventScroll: true }); }; $('pv').onclick = () => policy(true); $('pvx').onclick = () => policy(false);
$('home1').onclick = $('home2').onclick = home; $('go').onclick = begin; $('again').onclick = begin; $('pause').onclick = pause; $('resume').onclick = resume;
snd.on = store.get('sketchrun.mute') !== '1'; $('mute').onclick = () => { snd.mute(snd.on); store.set('sketchrun.mute', snd.on ? '0' : '1'); ui(); }; inp.tiltOn = store.get('sketchrun.tilt') !== '0'; $('tiltb').onclick = () => { inp.tiltOn = !inp.tiltOn; store.set('sketchrun.tilt', inp.tiltOn ? '1' : '0'); ui(); };
window.appBack = () => { if (!$('privacy').hidden) { policy(false); return true; } if (G.mode === 'play') { pause(); return true; } if (G.mode === 'crash') return true; if (G.mode === 'over') { home(); return true; } return false; }; // 안드로이드 뒤로 가기
document.addEventListener('visibilitychange', () => { document.hidden ? pause(true) : back(); }); window.appPause = () => pause(true); window.appResume = back; let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => R.dirty = true, 80); });
// 거리 소품을 미리 하나씩 그래픽 메모리에 올려 두어, 단계나 동네가 바뀔 때 끊기지 않게 한다
let tick = 0; function draw() {
  const m = warmQ.length && G.stage >= 1 && ++tick % 20 === 0 ? warmQ.shift() : null; if (m) { m.visible = true; R.warm = m.children[0]; } R.render(); if (m) { R.warm = null; m.userData.ready = true; if (spare.includes(m)) m.visible = false; }
}
/* ---------- 화질 자동 조절 ---------- */
// 가볍게 시작해서, 여유가 있으면 해상도를 올리고 버거우면 내린다. 찾아낸 값은 저장해 두고 다음에 그대로 시작한다
const QM = ['자동', '부드럽게', '최고'], tune = { mode: clamp(+store.get('sketchrun.qm') || 0, 0, 2), t: [], sum: 0, good: 0, upAt: -9, ceil: [9, 9], lock: [false, false], from: [1, 0], bad: 0, dud: 0, was: 0, fps: 0 };
const QTOP = () => R.coarse ? 1.5 : 1;
function quality(save) {
  if (tune.mode === 1) { R.q = R.coarse ? .6 : .72; R.qU = .33; R.eco = 1; } else if (tune.mode === 2) { R.qU = 1; R.q = R.coarse ? 1.5 : 1; R.eco = 0; } else if (!save) { const [a, b, e] = (store.get('sketchrun.q4') || '').split(',').map(Number); R.q = a >= .45 && a <= QTOP() ? a : 1; R.qU = b >= .26 && b <= 1 ? b : .55; R.eco = e > 0 && e < 3 ? e : R.coarse ? 1 : 0; }
  Object.assign(tune, { good: 0, bad: 0, dud: 0, was: 0, ceil: [9, 9], lock: [false, false] }); if (save) store.set('sketchrun.qm', String(tune.mode)); R.dirty = true; $('qual').textContent = `화질 ${QM[tune.mode]}`;
}
const roomy = () => R.gpu > 0 && R.gpu < 16 && [7, 8, 11].includes(u.uS1.value); // 휴대폰은 무거운 화풍에서도 그래픽칩이 절반 넘게 쉴 때만 해상도를 올린다 (올렸다 내렸다 하며 끊기고 뜨거워지지 않게)
function adapt(raw) {
  if (raw > .5 || G.mode !== 'play' || G.wave < 120) { tune.t.length = tune.sum = 0; return; } // 멈췄다 돌아온 순간과 단계가 바뀌는 순간은 재지 않는다
  tune.t.push(raw); tune.sum += raw; if (tune.sum < .8 || tune.t.length < 8) return;
  const a = tune.t.sort((x, y) => x - y), n = Math.max(3, Math.floor(a.length * .88)); let avg = 0; for (let k = 0; k < n; k++) avg += a[k] / n; tune.fps = Math.round(a.length / tune.sum); tune.t = []; tune.sum = 0; if (tune.mode) return;
  const U = R.ultra ? 1 : 0, key = U ? 'qU' : 'q', q = R[key], min = U ? .26 : .45, now = G.t; let ch = false;
  if (avg > .0365) { tune.good = 0; if (++tune.bad < 2 && avg < .045) return; tune.bad = 0;
    if (tune.lock[U]) return; if (tune.was && avg > tune.was * .93) tune.dud++; else { tune.dud = 0; tune.from = [q, R.eco]; } tune.was = avg;
    if (tune.dud > 1) { tune.lock[U] = true; R[key] = tune.from[0] * .9; R.eco = Math.min(1, tune.from[1]); R.dirty = true; return; } // 줄여도 빨라지지 않는 기기(절전 모드 등)는 흐리게 만들지 않고 되돌린다
    if (now - tune.upAt < 6) tune.ceil[U] = q * .95;
    const cut = clamp(Math.sqrt(.031 / avg), .62, .93);
    if (R.eco < 1 && (q < (U ? .5 : .85) || avg > .05)) { R.eco = 1; ch = true; } else if (R.eco < 2 && q <= (U ? .34 : .62)) { R.eco = 2; ch = true; }
    if (q > min) { R[key] = Math.max(min, q * cut); ch = true; }
  } else { tune.bad = 0; tune.was = 0; if (G.wave > WAVE && avg < .0345 && (!R.coarse || roomy()) && ++tune.good >= 8 && q < QTOP() && q * 1.12 < tune.ceil[U]) { tune.good = 0; tune.upAt = now; R[key] = Math.min(QTOP(), q * 1.12); ch = true; } }
  if (ch) { R.dirty = true; store.set('sketchrun.q4', [R.q.toFixed(3), R.qU.toFixed(3), R.eco].join()); }
}
$('qual').onclick = () => { tune.mode = (tune.mode + 1) % 3; quality(true); if (!tune.mode) quality(); }; quality();
let last = 0, due = 0; const TICK = 1000 / 30; // 초당 30장. 한 장이 늦어도 다음 장은 원래 박자에 맞춘다
function frame(now) {
  requestAnimationFrame(frame); if (now < due - 4) return; due = now - due > TICK * 1.5 ? now + TICK : due + TICK; const raw = (now - last) / 1000; last = now; if (G.manual) return;
  if (G.mode !== 'pause') { let dt = Math.abs(raw - 1 / 30) < .009 ? 1 / 30 : Math.min(raw, .1); if (G.mode === 'crash' && G.crashT < .5) dt *= .45; if (G.slow > 0) { G.slow -= dt; dt *= .4; } const n = Math.ceil(dt / Math.min(.02, 10.8 / G.v)) || 1; /* 한 번에 3m 넘게 건너뛰어 차를 뚫고 지나가지 않게 */ for (let k = 0; k < n; k++) step(dt / n); if (!R.skyReady) { const w = G.mode === 'title' && G.solo === LAST; R.bakeSky(w ? 3 : 1); if (w && R.skyReady) menu(); } draw(); } else if (R.dirty) R.render(); // 멈춘 동안 화질이나 창 크기가 바뀌면 한 번만 다시 그린다. 최고 단계의 하늘은 시작 화면에서부터 조금씩 그려 둔다
  adapt(raw);
}
document.body.dataset.stage = 0; menu(); ui(); requestAnimationFrame(t => { last = t; frame(t); });
window.game = { STAGES, obst, G, R, step, begin, setStage, pool, chunks, spare, warmQ, draw, adapt, tune, quality, home, show };
R.prepare().catch(e => console.warn(e));
