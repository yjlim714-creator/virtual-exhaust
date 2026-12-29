import * as THREE from 'three';
import { rng, noise, clamp, lerp, smooth, fbm } from './noise.js';
import { CHUNK, path, pathD, height, valleyW, riverU, canyonK, oasisAt } from './terrain.js';
import { M } from './builder.js';
// 풍경 꾸미기. 반복되는 것은 인스턴스로, 나머지는 구간 메시 하나에 합친다.
const WHITE = [.8, .8, .78], DARK = [.05, .05, .055], WOOD = [.2, .11, .05], STONE = [.34, .32, .29], WARM = [4.2, 2.4, .9], RED = [.62, .05, .03], STEEL = [.2, .22, .25];
const pick = (r, a) => a[r() * a.length | 0];

// ---- 높이 1로 맞춘 식물 모양 ----
function blob(p, n, cx, cy, cz, R, d, sd) {
  const g = new THREE.IcosahedronGeometry(1, d), q = g.attributes.position;
  for (let i = 0; i < q.count; i += 3) { const T = []; for (let j = 0; j < 3; j++) { const x = q.getX(i + j), y = q.getY(i + j), z = q.getZ(i + j), k = R * (.55 + .95 * noise(x * 2.1 + y * 1.7 + sd, z * 2.3 - y + sd)); T.push([x, y, z, k]); }
    for (const [x, y, z, k] of T) { p.push(cx + x * k, cy + y * k * .86, cz + z * k); n.push(x, y, z); } }
}
const geo = (p, n) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; };
function stick(p, n, a, b, r0, r1, seg = 5) {
  for (let i = 0; i < seg; i++) { const t = i / seg * 6.2832, u = (i + 1) / seg * 6.2832, P = (e, q, r) => [e[0] + Math.cos(q) * r, e[1], e[2] + Math.sin(q) * r], A = P(a, t, r0), B = P(a, u, r0), C = P(b, u, r1), D = P(b, t, r1);
    p.push(...A, ...C, ...B, ...A, ...D, ...C); const N = q => [Math.cos(q), .1, Math.sin(q)]; n.push(...N(t), ...N(u), ...N(u), ...N(t), ...N(t), ...N(u)); }
}
export function plants() {
  const mk = f => { const p = [], n = []; f(p, n); return geo(p, n); };
  return {
    leaf: mk((p, n) => { stick(p, n, [0, 0, 0], [0, .42, 0], .035, .022); blob(p, n, 0, .66, 0, .32, 1, 1); blob(p, n, .19, .5, .07, .22, 1, 5); blob(p, n, -.16, .52, -.12, .22, 1, 8); }),
    leafFar: mk((p, n) => { blob(p, n, 0, .6, 0, .36, 1, 1); }),
    palm: mk((p, n) => {
      const T = t => [.12 * t * t, t * .84, 0]; for (let i = 0; i < 4; i++) stick(p, n, T(i / 4), T((i + 1) / 4), .026 - i * .003, .023 - i * .003);
      const c = T(1); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283 + (i & 1) * .2, up = i & 1 ? .16 : .06, ca = Math.cos(a), sa = Math.sin(a), at = (t, e) => [c[0] + ca * t * .4 - sa * e * .055 * Math.sin(Math.min(1, t * 1.1 + .1) * 2.8), c[1] + up * Math.sin(t * 2.2) - t * t * .26 - Math.abs(e) * .03, c[2] + sa * t * .4 + ca * e * .055 * Math.sin(Math.min(1, t * 1.1 + .1) * 2.8)];
        for (let j = 0; j < 4; j++) for (const e of [-1, 1]) { const A = at(j / 4, 0), B = at(j / 4, e), C = at((j + 1) / 4, e), D = at((j + 1) / 4, 0); p.push(...A, ...B, ...C, ...A, ...C, ...D); for (let q = 0; q < 6; q++) n.push(-sa * e * .35, .9, ca * e * .35); } }
    }),
    palmFar: mk((p, n) => { stick(p, n, [0, 0, 0], [.12, .84, 0], .026, .014, 3); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, c = Math.cos(a), s = Math.sin(a); p.push(.12, .86, 0, .12 + c * .22 - s * .06, .9, s * .22 + c * .06, .12 + c * .38, .66, s * .38); n.push(0, 1, 0, 0, 1, 0, 0, 1, 0); } }),
    cactus: mk((p, n) => { stick(p, n, [0, 0, 0], [0, .92, 0], .075, .07, 7); stick(p, n, [0, .92, 0], [0, 1, 0], .07, .01, 7); for (const [e, h, t] of [[1, .4, .78], [-1, .52, .86]]) { stick(p, n, [e * .06, h, 0], [e * .22, h + .06, 0], .05, .05, 6); stick(p, n, [e * .22, h + .04, 0], [e * .22, t, 0], .052, .048, 6); stick(p, n, [e * .22, t, 0], [e * .22, t + .05, 0], .048, .01, 6); } }),
    bird: mk((p, n) => { for (const e of [-1, 1]) { p.push(0, 0, -.22, e * .5, .06, -.02, 0, 0, .14, e * .5, .06, -.02, e, 0, .12, e * .42, .04, .1); for (let i = 0; i < 6; i++) n.push(0, 1, 0); } p.push(-.06, 0, .1, .06, 0, .1, 0, 0, .36, -.05, 0, -.1, .05, 0, -.1, 0, .02, -.42); for (let i = 0; i < 6; i++) n.push(0, 1, 0); }),
  };
}

// ---- 부품 ----
const slope = (x, s, h) => Math.hypot(height(x + 6, s) - h, height(x, s + 6) - h) / 6;
const minor = (C, x, s, y0, y1, r0) => C.col.push({ t: 'cyl', x, s, y0, y1, r0, r1: r0 * .7, minor: true });
function gable(b, x, y, s, hx, hy, hs, yaw, wall, roof, rh, m = M.SOLID) { // 박공지붕 집: 용마루는 s축 방향
  b.box(x, y + hy - 1.5, s, hx, hy + 1.5, hs, yaw, wall, m, .4);
  const k = Math.cos(yaw), n = Math.sin(yaw), P = (a, h, d) => [x + a * k + d * n, h, s - a * n + d * k], Y = y + hy * 2, o = 1.18, ox = hx * o, os = hs * 1.12, l = Math.hypot(ox, rh);
  const V = (p, N, c) => b.v(p[0], p[1], p[2], N[0], N[1], N[2], c, M.SOLID, 0, 0);
  for (const e of [-1, 1]) { const N = [e * rh / l * k, ox / l, -e * rh / l * n], q = [P(e * ox, Y - .5, -os), P(e * ox, Y - .5, os), P(0, Y + rh, os), P(0, Y + rh, -os)].map(p => V(p, N, roof)); b.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    const F = [e * n, 0, e * k], t = [P(-hx, Y - .2, e * hs), P(hx, Y - .2, e * hs), P(0, Y + rh * .96, e * hs)].map(p => V(p, F, wall)); b.i.push(t[0], t[1], t[2]); }
}
const win = (b, x, y, s, hx, hs, yaw, r) => { const k = Math.cos(yaw), n = Math.sin(yaw); for (const e of [-1, 1]) if (r() < .7) b.box(x + e * hx * .45 * k - hs * n * 1.01, y, s - e * hx * .45 * n - hs * k * 1.01, .55, .65, .08, yaw, [WARM[0] * .5, WARM[1] * .5, WARM[2] * .5], M.GLOW); };
function dome(b, x, y, s, R, c, k = 1) { b.grid(12, 5, (i, j) => { const a = (i % 12) / 12 * 6.2832, t = j / 5 * 1.5708; return [x + Math.cos(a) * Math.cos(t) * R, y + Math.sin(t) * R * k, s + Math.sin(a) * Math.cos(t) * R]; }, c, M.SOLID, true); }
function birds(W, C, r, s0, n, u, y, white) {
  const L = [], s = s0 + r() * CHUNK, c = path(s) + u; for (let i = 0; i < n; i++) L.push([c + (r() - .5) * 90, y + (r() - .5) * 34, s + (r() - .5) * 70, 1.5 + r() * .8, r() * 6.3, r() * 6.3, 8 + r() * 22, white ? .75 : .05, 1]);
  W.instances(C, L, [W.plants.bird], W.mats.bird, s0, false);
}

// ---- 산 ----
const roadU = s => riverU(s) + 66;
export function* mountain(W, C, b, r, s0, k, early) {
  const low = W.q.low, L = [];
  // 강을 따라가는 길
  if (k > .9) { const N = low ? 40 : 60, at = (j, e) => { const s = s0 + j / N * CHUNK, x = path(s) + roadU(s) + e * 4.2, m = path(s) + roadU(s); return [x, Math.max(height(x, s), height(m, s), height(m - e * 3, s)) + .75, s]; };
    b.grid(3, N, (i, j) => { const p = at(j, i === 0 ? -1 : i === 1 ? -.9 : i === 2 ? .9 : 1); if (i === 0 || i === 3) p[1] -= .9; return p; }, [.1, .1, .105], M.SOLID, true);
    for (let j = 1; j < N; j += 2) { const p = at(j, 0); b.box(p[0], p[1] + .06, p[2], .14, .04, 1.8, Math.atan(pathD(p[2])), [.7, .66, .5]); }
    for (let i = 0; i < 4; i++) { const p = at(r() * N, r() < .5 ? -.5 : .5), y = Math.atan(pathD(p[2])); b.box(p[0], p[1] + .9, p[2], .95, .6, 2.2, y, pick(r, [[.5, .05, .03], [.05, .12, .3], [.6, .6, .6], [.03, .03, .04]])); b.box(p[0], p[1] + 1.7, p[2], .8, .35, 1.1, y, [.03, .04, .05]); }
    yield;
  }
  // 활엽수: 골짜기 바닥의 푸른 잎과 단풍
  for (let i = 0, n = (low ? 160 : 520) * k; i < n; i++) { const s = s0 + r() * CHUNK, u = (r() * 2 - 1) * 330, x = path(s) + u, d = fbm(x / 120 + 30, s / 120, 2); if (d < .5 || Math.abs(u - riverU(s)) < 40 || Math.abs(u - roadU(s)) < 11) continue; const h = height(x, s); if (h < 4 || h > 150 || slope(x, s, h) > .75) continue;
    const H = 6 + r() * 8, a = noise(x / 90 + 50, s / 90), g = .7 + r() * .6, c = a > .6 ? [.33 * g, .1 * g, .018] : a > .5 ? [.36 * g, .22 * g, .025] : [.07 * g, .115 * g, .025 * g]; L.push([x, h - .3, s, H, r() * 6.3, ...c, C.lit(u, s)[0], .9 + r() * .4]); if (Math.abs(u) < 230) minor(C, x, s, h, h + H * .85, H * .2); if (i % 120 === 119) yield; }
  W.instances(C, L, [W.plants.leaf, W.plants.leafFar], W.mats.tree, s0, true); yield;
  // 폭포: 비탈을 타고 내려오는 물줄기
  if (k > .9 && r() < .55) { const e = r() < .5 ? -1 : 1, s = s0 + 80 + r() * 300, w0 = valleyW(s), c = path(s), N = low ? 40 : 70, len = 300, wob = t => s + 46 * (noise(t * 2.2 + s, 3) - .5) + 9 * (noise(t * 9 + s, 7) - .5), wd = 5 + r() * 4; C.marks.push(['폭포', s, e * w0]);
    const pt = (i, j) => { const t = j / N, u = e * (w0 + len * (1 - t) + 2), q = wob(t) + (i / 4 - .5) * 2 * wd * (.55 + t * 1.3) * (.7 + .6 * noise(t * 13 + s, 1)), x = c + u; return [x, height(x, q) + 1.5 + (i > 0 && i < 4 ? .9 : 0), q]; };
    const at = b.p.length / 3; b.grid(4, N, pt, WHITE, M.FALL, e > 0); for (let j = 0; j <= N; j++) for (let i = 0; i <= 4; i++) { const q = (at + j * 5 + i) * 4; b.a[q + 1] = i / 2 - 1; b.a[q + 2] = j / N * len; } }
  if (early) return;
  // 마을
  if (k > .9 && r() < .42) { const s1 = s0 + 100 + r() * 220, e = r() < .5 ? -1 : 1, n = low ? 14 : 26; C.marks.push(['마을', s1, e > 0 ? roadU(s1) + 40 : riverU(s1) - 80]);
    for (let i = 0; i < n; i++) { const s = s1 + (r() - .5) * 230, u = roadU(s) + (e > 0 ? 13 + r() * 60 : -114 - r() * 60), x = path(s) + u, h = height(x, s); if (h < 4 || h > 60 || slope(x, s, h) > .42) continue;
      const hx = 3.6 + r() * 1.8, hy = 2.6 + r() * 1.3, hs = 4.6 + r() * 2.4, yaw = r() * 6.3; gable(b, x, h, s, hx, hy, hs, yaw, r() < .55 ? [.62, .57, .48] : WOOD, pick(r, [[.3, .07, .04], [.16, .08, .05], [.12, .13, .15]]), 3 + r() * 1.6); win(b, x, h + hy * 1.1, s, hx, hs, yaw, r); b.box(x + 1.2, h + hy * 2 + 2.6, s, .45, 1.3, .45, yaw, STONE); minor(C, x, s, h, h + hy * 2 + 3, 5); }
    const s = s1 + 30, x = path(s) + roadU(s) + 34 * e - (e < 0 ? 100 : 0), h = height(x, s); if (h > 3 && h < 70) { gable(b, x, h, s, 5, 5, 10, 0, WHITE, [.14, .15, .18], 5.5); b.box(x, h + 11, s - 12, 3, 13, 3, 0, WHITE); b.box(x, h + 31, s - 12, 3.5, 7.5, 3.5, 0, [.14, .16, .2], M.SOLID, 0, .02); b.box(x, h + 40, s - 12, .16, 1.6, .16, 0, [.8, .6, .1]); C.col.push({ t: 'box', x, y: h + 12, s: s - 12, hx: 3.2, hy: 22, hs: 3.2, yaw: 0 }); minor(C, x, s, h, h + 14, 7); }
    yield;
  }
  if (r() < .5) birds(W, C, r, s0, low ? 10 : 22, (r() - .5) * 260, 90 + r() * 70, false);
}
export function castle(W, C, b, r, s, side) {
  C.marks.push(['성', s, side * (valleyW(s) + 26)]); const c = path(s), x = c + side * (valleyW(s) + 26), g = height(x, s), ST = [.36, .33, .29], RF = [.12, .17, .24], T = (X, S, R, h, cone) => { const y = Math.min(g, height(X, S)) - 14; b.tube(X, y, S, X, g + h, S, R, R * .94, ST, M.SOLID, 12); b.tube(X, g + h, S, X, g + h + 1.6, S, R * 1.16, R * 1.16, ST, M.SOLID, 12, true); if (cone) { b.tube(X, g + h + 1.6, S, X, g + h + R * 3.4, S, R * 1.25, .05, RF, M.SOLID, 12); b.tube(X, g + h + R * 3.4, S, X, g + h + R * 3.4 + 4, S, .12, .1, STEEL, M.SOLID, 3); b.box(X + 1.6, g + h + R * 3.4 + 3, S, 1.5, .8, .06, 0, RED); } for (let i = 0; i < 3; i++) b.box(X, g + h * (.45 + i * .18), S - R, .5, 1.1, .2, 0, [2.2, 1.2, .4], M.GLOW); C.col.push({ t: 'cyl', x: X, s: S, y0: y, y1: g + h + R * 2, r0: R, r1: R * .8 }); };
  const D = 20; for (const [i, j, h] of [[-1, -1, 26], [1, -1, 32], [1, 1, 28], [-1, 1, 24]]) T(x + i * D, s + j * D, 4.6, h, true);
  for (const [i, j] of [[0, -1], [0, 1]]) b.box(x, g + 2, s + j * D, D, 15, 1.6, 0, ST); for (const i of [-1, 1]) b.box(x + i * D, g + 2, s, 1.6, 15, D, 0, ST);
  for (let q = -16; q <= 16; q += 4) { b.box(x + q, g + 18, s - D, 1, 1, 1.6, 0, ST); b.box(x - side * D, g + 18, s + q, 1.6, 1, 1, 0, ST); }
  b.box(x, g + 14, s + 3, 9, 24, 9, 0, ST, M.SOLID, 0, .95); T(x, s + 3, 5.4, 58, true); C.col.push({ t: 'box', x, y: g + 10, s, hx: D, hy: 24, hs: D, yaw: 0 });
}
export function cableCar(W, C, b, r, s) {
  C.marks.push(['케이블카', s, 0]); const c = path(s), w = valleyW(s) + 95, E = [-1, 1].map(e => { const x = c + e * w, g = height(x, s); return [x, g + 26, g]; }), sag = 26 + r() * 14, y = t => lerp(E[0][1], E[1][1], t) - sag * 4 * t * (1 - t);
  for (const [x, Y, g] of E) { for (const j of [-1, 1]) for (const i of [-1, 1]) b.tube(x + i * 4, g - 8, s + j * 4, x + i, Y, s + j * 5, .5, .4, [.55, .1, .04], M.SOLID, 5); b.box(x, Y, s, 1.6, .8, 7, 0, [.55, .1, .04]); C.col.push({ t: 'cyl', x, s, y0: g, y1: Y + 1, r0: 5, r1: 4 }); }
  for (let i = 0; i < 16; i++) { const a = i / 16, d = (i + 1) / 16, X = t => lerp(E[0][0], E[1][0], t); for (const j of [-5, 5]) b.tube(X(a), y(a), s + j, X(d), y(d), s + j, .17, .17, DARK, M.SOLID, 3); C.col.push({ t: 'cap', ax: X(a), ay: y(a), as: s, bx: X(d), by: y(d), bs: s, r: .6 }); }
  for (let i = 0; i < 7; i++) { const t = (i + .3 + r() * .4) / 7, X = lerp(E[0][0], E[1][0], t), Y = y(t), S = s + (i & 1 ? 5 : -5), k = pick(r, [RED, [.75, .4, .03], [.04, .2, .4]]); b.tube(X, Y, S, X, Y - 3, S, .14, .14, STEEL, M.SOLID, 4); b.box(X, Y - 5, S, 2.4, 2, 1.9, 0, k); b.box(X, Y - 4.4, S, 2.45, .8, 1.95, 0, [.03, .05, .07]); b.box(X, Y - 6.9, S, 2.1, .12, 1.6, 0, WHITE); C.col.push({ t: 'box', x: X, y: Y - 4.4, s: S, hx: 2.6, hy: 2.8, hs: 2.1, yaw: 0 }); }
  W.gate(C, s, c - w, c + w, -5, y(.5) - 7, '케이블카 밑 통과');
}

// ---- 바다 ----
export function* sea(W, C, b, r, s0, early) {
  const low = W.q.low, P = [], T = [];
  // 섬의 숲과 야자수
  for (let i = 0, n = low ? 900 : 2600; i < n; i++) { const s = s0 + r() * CHUNK, u = (r() < .5 ? -1 : 1) * (280 + Math.pow(r(), 1.4) * 1300), x = path(s) + u, h = height(x, s); if (h < 2.2) continue; const g = .7 + r() * .6, l = C.lit(u, s)[0];
    if (h < 11) { if (r() < .6) P.push([x, h - .2, s, 9 + r() * 6, r() * 6.3, .1 * g, .15 * g, .035 * g, l, 1]); } else if (h < 230 && slope(x, s, h) < 1 && fbm(x / 110, s / 110, 2) > .44) T.push([x, h - .5, s, 8 + r() * 8, r() * 6.3, .045 * g, .1 * g, .025 * g, l, 1.1 + r() * .5]); if (i % 150 === 149) yield; }
  W.instances(C, P, [W.plants.palm, W.plants.palmFar], W.mats.tree, s0, true); W.instances(C, T, [W.plants.leaf, W.plants.leafFar], W.mats.tree, s0, true); yield;
  // 비탈에 층층이 붙은 하얀 마을
  let hub = null; if (noise(s0 / 900 + 5, 2.2) > .3) for (let i = 0, n = low ? 300 : 500, m = 0; i < n && m < (low ? 45 : 90); i++) { let e = r() < .5 ? -1 : 1, s = s0 + 60 + r() * 360, u = e * (290 + r() * 420); if (hub) { const a = r() * 6.3, d = Math.sqrt(r()) * 105; s = hub[0] + Math.cos(a) * d; u = hub[1] + Math.sin(a) * d; e = Math.sign(u); } const x = path(s) + u, h = height(x, s); if (h < 4 || h > 85 || slope(x, s, h) > (hub ? 1 : .5)) continue; if (!hub) hub = [s, u]; if (++m === 9) C.marks.push(['섬마을', s, u]);
    const a = 3.5 + r() * 3, d = 3.5 + r() * 3, H = 2.8 + r() * 2.6, y = r() * .5 + (e > 0 ? 0 : .3); b.box(x, h + H - 2.5, s, a, H + 2.5, d, y, r() < .8 ? [.78, .77, .74] : [.72, .52, .36]); const q = r(); if (q < .22) dome(b, x, h + H * 2, s, Math.min(a, d) * .8, [.03, .16, .42]); else if (q < .55) gable(b, x, h, s, a, H, d, y, [.78, .77, .74], [.48, .17, .07], 2); b.box(x - e * a, h + H * 1.1, s, .12, .8, .6, y, [.03, .12, .3]); if (i % 40 === 39) yield; }
  // 요트
  for (let i = 0, n = low ? 3 : 6; i < n; i++) { const s = s0 + r() * CHUNK, u = (r() < .5 ? -1 : 1) * (35 + r() * r() * 520), x = path(s) + u; if (height(x, s) > -8 || (early && Math.abs(u) < 90)) continue; const q = .8 + r() * .7, yaw = r() * 6.3; yacht(b, x, s, q, yaw, r); minor(C, x, s, 0, 17 * q, 2.6 * q); }
  // 항로 부표
  for (let i = 0; i < 4; i++) for (const e of [-1, 1]) { const s = s0 + i * 120 + 20, x = path(s) + e * 58, c = e < 0 ? RED : [.03, .35, .12]; if (height(x, s) > -8) continue; b.tube(x, -1, s, x, 1.3, s, 2, 2, c, M.SOLID, 9, true); b.tube(x, 1.3, s, x, 5.2, s, 1.1, .35, c, M.SOLID, 7); b.box(x, 5.7, s, .4, .45, .4, 0, e < 0 ? [7, .4, .2] : [.3, 6, 1.4], M.BLINK); minor(C, x, s, 0, 6, 1.6); }
  birds(W, C, r, s0, low ? 10 : 24, (r() - .5) * 420, 16 + r() * 45, true);
}
function yacht(b, x, s, q, yaw, r) {
  const k = Math.cos(yaw), n = Math.sin(yaw), P = (a, h, d) => [x + a * k + d * n, h, s - a * n + d * k], hull = pick(r, [WHITE, [.03, .07, .2], [.5, .06, .04]]), sail = pick(r, [[.85, .84, .8], [.85, .84, .8], [.75, .14, .05], [.08, .3, .5]]);
  b.grid(8, 6, (i, j) => { const t = j / 6, w = 1.75 * Math.pow(Math.sin(Math.min(1, .16 + t * .95) * 2.9), .8) * q, a = i / 8 * Math.PI; return P(-Math.cos(a) * w, (1.35 - Math.sin(a) * 1.9 + t * .5) * q, (t - .42) * 12 * q); }, hull, M.SOLID); { const m = P(0, 1.35 * q, -.4 * q); b.box(m[0], m[1], m[2], 1.25 * q, .18 * q, 4 * q, yaw, [.42, .27, .13]); b.box(m[0], m[1] + .6 * q, m[2], .8 * q, .5 * q, 1.8 * q, yaw, WHITE); }
  const a = P(0, 1.2 * q, .8 * q), d = P(0, 17 * q, .8 * q); b.tube(...a, ...d, .1, .07, STEEL, M.SOLID, 4);
  for (const [z0, z1, h0, h1, o] of [[.6, -4.6, 2.6, 16.4, .9], [1.2, 5.9, 1.9, 14.5, .7]]) b.grid(3, 6, (i, j) => { const t = j / 6, f = i / 3; return P(Math.sin(f * 2.6) * Math.sin(t * 2.9 + .1) * o * q, lerp(h0, h1, t) * q, lerp(z0, lerp(z1, z0, t), f) * q); }, sail, M.SOLID);
}
export function lighthouse(W, C, b, r, s, x) {
  C.marks.push(['등대', s, x - path(s)]); const sd = r() * 90; b.rock(x, s, -20, 11, 34, 15, [.26, .24, .21], M.ROCK, sd, 24, 14); b.rock(x + 26, s + 15, -20, 5, 18, 5, [.24, .22, .2], M.ROCK, sd + 4, 14, 8); C.col.push({ t: 'cyl', x, s, y0: -20, y1: 11, r0: 33, r1: 14 });
  const H = 48 + r() * 14; for (let i = 0; i < 6; i++) { const t = i / 6, q = (i + 1) / 6; b.tube(x, 9 + t * H, s, x, 9 + q * H, s, 5.2 - t * 2, 5.2 - q * 2, i & 1 ? [.6, .05, .03] : WHITE, M.SOLID, 16); }
  const y = 9 + H; b.tube(x, y, s, x, y + .8, s, 4.6, 4.6, DARK, M.SOLID, 14, true); b.tube(x, y + .8, s, x, y + 4.4, s, 2.1, 2.1, [9, 7, 3.6], M.GLOW, 10); for (let i = 0; i < 8; i++) { const a = i * .785; b.tube(x + Math.cos(a) * 2.5, y + .8, s + Math.sin(a) * 2.5, x + Math.cos(a) * 2.5, y + 4.4, s + Math.sin(a) * 2.5, .12, .12, DARK, M.SOLID, 3); } dome(b, x, y + 4.4, s, 2.9, [.5, .05, .03]);
  gable(b, x - 11, 10, s - 5, 3.4, 2.4, 4.6, .3, WHITE, [.42, .12, .05], 2.4); C.col.push({ t: 'cyl', x, s, y0: 5, y1: y + 7, r0: 5.4, r1: 3 });
}

// ---- 도시 ----
export function* city(W, C, b, r, s0) { // 가로수
  const L = [], low = W.q.low; for (let q = 8; q < CHUNK; q += low ? 32 : 16) for (const e of [-49.5, 49.5]) { if (q % 32 < 3) continue; const s = s0 + q, x = path(s) + e, h = height(x, s); if (h < 3) continue; const g = .8 + r() * .5; L.push([x, h - .2, s, 7 + r() * 3, r() * 6.3, .07 * g, .12 * g, .03 * g, 1, .85]); minor(C, x, s, h, h + 8, 1.6); }
  for (const p of C.parks) { const c = p.wheel; for (let i = 0; i < (low ? 9 : 26); i++) { const a = r() * 2 - 1, d = r() * 2 - 1; if (c && Math.abs(d) < .3) continue; const x = p.x + (a * 38) * p.k + d * 32 * p.n, s = p.s - a * 38 * p.n + d * 32 * p.k, g = .8 + r() * .5, m = r(); L.push([x, 4.8, s, 8 + r() * 6, r() * 6.3, ...(m > .8 ? [.4 * g, .16 * g, .2 * g] : [.06 * g, .13 * g, .03 * g]), 1, 1.1]); minor(C, x, s, 5, 16, 2.4); } }
  W.instances(C, L, [W.plants.leaf, W.plants.leafFar], W.mats.tree, s0, true); yield;
}
export function park(W, C, b, r, x, s, k, n, yaw) { // 빌딩 사이의 공원, 때로는 대관람차
  const wheel = r() < .34; C.parks.push({ x, s, k, n, wheel }); C.marks.push([wheel ? '관람차' : '공원', s, x - path(s)]); b.box(x, 4.75, s, 41, .6, 35, yaw, [.05, .1, .03]); b.box(x, 5.4, s, 41, .06, 2.4, yaw, [.42, .36, .28]); b.box(x, 5.4, s, 2.4, .07, 35, yaw, [.42, .36, .28]);
  if (!wheel) { b.tube(x, 5, s, x, 6.6, s, 7, 7, STONE, M.SOLID, 18); b.tube(x, 6, s, x, 6.3, s, 6.6, 6.6, [.04, .5, .8], M.GLOW, 18, true); b.rock(x, s, 6, 15, 1.2, .3, [.8, 1.2, 1.5], M.GLOW, 3, 8, 6); return; }
  const R = 38, cy = R + 13, K = [[4, .4, 1.8], [.4, 2.4, 4], [4, 2.4, .5]], N = 28, at = (a, d = 0) => [x + Math.cos(a) * R * k + d * n, cy + Math.sin(a) * R, s - Math.cos(a) * R * n + d * k], col = pick(r, K);
  for (const d of [-2, 2]) for (let i = 0; i < N; i++) { const p = at(i / N * 6.2832, d), q = at((i + 1) / N * 6.2832, d); b.tube(...p, ...q, .45, .45, col, M.GLOW, 4); if (i % 2 === 0) b.tube(x + d * n, cy, s + d * k, ...p, .14, .14, WHITE, M.SOLID, 3); }
  for (let i = 0; i < N; i += 2) { const p = at(i / N * 6.2832), q = at((i + 2) / N * 6.2832); b.box(p[0], p[1] - 2.2, p[2], 1.7, 1.6, 1.6, yaw, pick(r, [RED, [.7, .45, .04], [.05, .25, .5]])); b.box(p[0], p[1] - 1.9, p[2], 1.75, .6, 1.65, yaw, WARM, M.GLOW); C.col.push({ t: 'cap', ax: p[0], ay: p[1], as: p[2], bx: q[0], by: q[1], bs: q[2], r: 2.6 }); if (i % 4 === 0) C.col.push({ t: 'cap', ax: x, ay: cy, as: s, bx: p[0], by: p[1], bs: p[2], r: .8 }); }
  for (const d of [-5, 5]) for (const e of [-1, 1]) { const X = x + e * 15 * k + d * n, S = s - e * 15 * n + d * k; b.tube(X, 4, S, x + d * .5 * n, cy, s + d * .5 * k, .9, .6, WHITE, M.SOLID, 6); C.col.push({ t: 'cap', ax: X, ay: 4, as: S, bx: x, by: cy, bs: s, r: 1 }); } b.box(x, cy, s, 1.8, 1.8, 3.4, yaw, col, M.GLOW);
}
export function roundTower(C, b, r, x, s, R, H, sd, near) { // 원형 유리 타워
  const g = [.3 + r() * .15, .33 + r() * .14, .36 + r() * .14], N = 22, seg = (y0, y1, a, d) => { const V = []; for (let i = 0; i <= N; i++) { const t = i / N * 6.2832, c = Math.cos(t), n = Math.sin(t); for (const [y, q] of [[y0, a], [y1, d]]) V.push(b.v(x + c * q, y, s + n * q, c, 0, n, g, M.FACADE, t * R, y, sd)); } for (let i = 0; i < N; i++) { const q = i * 2; b.i.push(V[q], V[q + 1], V[q + 2], V[q + 1], V[q + 3], V[q + 2]); } };
  seg(2, 2 + H * .8, R, R); seg(2 + H * .8, 2 + H, R * .96, R * .62); b.tube(x, 1.8 + H, s, x, 2 + H, s, R * .62, R * .62, [.1, .1, .11], M.SOLID, N, true); b.tube(x, 1.6 + H * .8, s, x, 3 + H * .8, s, R * 1.02, R * 1.02, pick(r, [[.4, 2.2, 4], [4, 2.2, .6], [3.6, .4, 2.2]]), M.GLOW, N);
  if (near) { b.tube(x, 2 + H, s, x, 26 + H, s, .7, .12, STEEL, M.SOLID, 5); b.box(x, 26 + H, s, .8, .8, .8, 0, [7, .3, .2], M.BLINK); C.col.push({ t: 'cyl', x, s, y0: 0, y1: 2 + H * .8, r0: R, r1: R }, { t: 'cyl', x, s, y0: 2 + H * .8, y1: 2 + H, r0: R * .96, r1: R * .62 }, { t: 'cap', ax: x, ay: H, as: s, bx: x, by: H + 26, bs: s, r: .6 }); }
}
export function roofs(b, r, x, s, hx, hs, top, yaw, H, front) { // 옥상 설비, 네온 테두리, 거리 쪽 세로 간판
  const k = Math.cos(yaw), n = Math.sin(yaw), at = (a, d) => [x + a * k + d * n, s - a * n + d * k], NE = [[.35, 2.6, 4.2], [4.2, .4, 2.2], [4, 2, .35], [.5, 3.6, 1.6], [2.6, .8, 4.4]];
  if (H > 80 && r() < .34) b.box(x, top - 1.2, s, hx + .35, .45, hs + .35, yaw, pick(r, NE), M.GLOW);
  for (let i = 0; i < 2; i++) { const [X, S] = at((r() * 1.4 - .7) * hx, (r() * 1.4 - .7) * hs); r() < .3 ? (b.tube(X, top + 2, S, X, top + 6, S, 1.9, 1.9, WOOD, M.SOLID, 9), b.tube(X, top + 6, S, X, top + 7.6, S, 2.1, .1, [.1, .1, .1], M.SOLID, 9)) : b.box(X, top + 1, S, 1.6 + r() * 2, 1, 1.4 + r() * 1.5, yaw, [.42, .42, .4]); }
  if (front && H > 26 && r() < .5) { const e = front, h = 6 + r() * Math.min(14, H * .16), [X, S] = at(-e * (hx + 2.1), (r() - .5) * hs), y = 14 + h + r() * Math.min(30, Math.max(0, H - 20 - h * 2)), c = pick(r, NE); b.box(X, y, S, 1.7, h, .35, yaw, c, M.GLOW, r()); b.box(X, y, S, 1.95, h + .3, .22, yaw, DARK); }
}
export function blimp(W, C, b, r, s, x, y) {
  C.marks.push(['비행선', s, x - path(s)]); const L = 34, R = 11, yaw = Math.atan(pathD(s)) + (r() - .5) * .5, k = Math.cos(yaw), n = Math.sin(yaw), P = (a, h, d) => [x + a * k + d * n, y + h, s - a * n + d * k], c = pick(r, [[.75, .75, .73], [.12, .2, .42], [.62, .1, .06]]), sc = pick(r, [[.4, 2.4, 4], [4, .6, 2.2], [4, 2.6, .6]]);
  b.grid(20, 18, (i, j) => { const t = j / 18, a = (i % 20) / 20 * 6.2832, q = R * Math.pow(Math.sin(t * Math.PI), .62) * (1 - .22 * (1 - t)); return P(Math.cos(a) * q, Math.sin(a) * q, (t * 2 - 1) * L); }, i => i % 5 === 0 ? [.5, .5, .5] : c, M.SOLID, true);
  for (const e of [-1, 1]) { const p = P(e * R * .97, 0, 2); b.box(...p, .3, 4.6, 15, yaw, sc, M.GLOW, .7); const f = P(e * 7, 0, -27); b.box(...f, 6, .3, 5, yaw, c); } { const f = P(0, 8, -27), g = P(0, -R - 1.4, 4); b.box(...f, .3, 6, 5, yaw, c); b.box(...g, 1.8, 1.7, 6, yaw, [.16, .17, .18]); b.box(g[0], g[1] + .3, g[2], 1.85, .5, 6.05, yaw, WARM, M.GLOW); }
  const a = P(0, 0, -24), d = P(0, 0, 24); C.col.push({ t: 'cap', ax: a[0], ay: a[1], as: a[2], bx: d[0], by: d[1], bs: d[2], r: R * .97 }); { const g = P(0, -R - 1.4, 4); C.col.push({ t: 'box', x: g[0], y: g[1], s: g[2], hx: 1.8, hy: 1.8, hs: 6, yaw }); } W.gate(C, s, x - 45, x + 45, -5, y - R, '비행선 밑 통과');
}

// ---- 사막 ----
export function* desert(W, C, b, r, s0, early) {
  const low = W.q.low, P = [], K = [], o = oasisAt(s0 + CHUNK / 2);
  if (o.s >= s0 && o.s < s0 + CHUNK && canyonK(o.s) < .1) { // 오아시스: 물가의 야자수와 천막
    C.marks.push(['오아시스', o.s, o.u]);
    for (let i = 0, n = low ? 46 : 120; i < n; i++) { const a = r() * 6.3, d = 44 + r() * r() * 70, u = o.u + Math.cos(a) * d, s = o.s + Math.sin(a) * d * 1.2, x = path(s) + u, h = height(x, s), g = .75 + r() * .5; if (h < .8) continue; if (r() < .7) { P.push([x, h - .2, s, 9 + r() * 8, r() * 6.3, .1 * g, .15 * g, .035 * g, 1, 1]); minor(C, x, s, h, h + 12, 1.2); } }
    for (let i = 0; i < 8; i++) { const a = r() * 6.3, d = 92 + r() * 34, x = path(o.s) + o.u + Math.cos(a) * d, s = o.s + Math.sin(a) * d, h = height(x, s), q = 3.6 + r() * 2.6, c = pick(r, [[.62, .56, .44], [.5, .1, .05], [.1, .2, .34], [.6, .36, .1]]); b.box(x, h + 1.2, s, q, 1.6, q, a, c); b.box(x, h + 4.3, s, q * 1.15, 1.7, q * 1.15, a, c, M.SOLID, 0, .06); minor(C, x, s, h, h + 6, q); }
    camels(b, r, o.s - 70, o.u - Math.sign(o.u) * 105, 7); yield;
  } else if (!early && canyonK(s0 + 240) < .3) { const q = r(); if (q < .36) { village(W, C, b, r, s0 + 120 + r() * 200, (r() < .5 ? -1 : 1) * (75 + r() * 60)); yield; } else if (q < .58) { const e = r() < .5 ? -1 : 1; C.marks.push(['태양광', s0 + 200, e * 110]); solar(b, s0 + 60, e, low); } else if (q < .76) { const s = s0 + r() * 300, u = (r() * 2 - 1) * 90; C.marks.push(['낙타', s + 30, u]); camels(b, r, s, u, 9); } else if (q < .92) wreck(C, b, r, s0 + 200, (r() < .5 ? -1 : 1) * (45 + r() * 60)); }
  for (let i = 0, n = low ? 40 : 120; i < n; i++) { const s = s0 + r() * CHUNK, u = (r() * 2 - 1) * 330, x = path(s) + u; if (fbm(x / 140 + 4, s / 140, 2) < .53) continue; const h = height(x, s), g = .8 + r() * .5; if (h < 7 || slope(x, s, h) > .6) continue; const H = 4 + r() * 6; K.push([x, h - .3, s, H, r() * 6.3, .07 * g, .1 * g, .04 * g, C.lit(u, s)[0], 1]); if (Math.abs(u) < 230) minor(C, x, s, h, h + H, .9); }
  W.instances(C, K, [W.plants.cactus], W.mats.tree, s0, true); W.instances(C, P, [W.plants.palm, W.plants.palmFar], W.mats.tree, s0, true);
  if (r() < .3) birds(W, C, r, s0, 9, (r() - .5) * 200, 70 + r() * 60, false);
}
function camels(b, r, s1, u, n) {
  for (let i = 0; i < n; i++) { const s = s1 + i * 8.5, x = path(s) + u + Math.sin(i * .8) * 2.5, h = height(x, s), c = [.34, .2, .1], L = (a, d) => b.tube(x + a, h - .3, s + d, x + a * .8, h + 1.9, s + d, .13, .22, c, M.SOLID, 4); if (h < 1.5) continue; L(-.4, -1); L(.4, -1); L(-.4, 1); L(.4, 1); b.rock(x, s, h + 1.7, h + 3.1, .75, .7, c, M.SOLID, 2, 9, 6); b.box(x, h + 2.3, s, .6, .55, 1.35, 0, c); b.tube(x, h + 2.4, s + 1.2, x, h + 3.9, s + 2.2, .32, .2, c, M.SOLID, 5); b.box(x, h + 4, s + 2.6, .2, .22, .5, 0, c); if (i % 3) { b.box(x, h + 3, s, .78, .3, .7, 0, pick(r, [RED, [.05, .2, .4], [.7, .45, .05]])); b.box(x, h + 3.9, s, .28, .65, .25, 0, pick(r, [WHITE, [.06, .1, .25]])); } }
}
function village(W, C, b, r, s1, u1) {
  C.marks.push(['흙마을', s1, u1]);
  const A = [[.56, .37, .2], [.62, .44, .27], [.5, .3, .16]]; for (let i = 0, n = W.q.low ? 12 : 24; i < n; i++) { const s = s1 + (r() - .5) * 130, x = path(s) + u1 + (r() - .5) * 90, h = height(x, s), a = 3.5 + r() * 3.5, d = 3.5 + r() * 3.5, H = 2.4 + r() * 3, c = pick(r, A), y = (r() - .5) * .5; if (h < 6) continue; b.box(x, h + H - 2, s, a, H + 2, d, y, c, M.SOLID, 0, .95); if (r() < .4) dome(b, x, h + H * 2, s, Math.min(a, d) * .75, c, .9); else { b.box(x, h + H * 2 + .3, s, a, .35, .3, y, c); if (r() < .4) b.box(x + 1, h + H * 2 + 1.3, s, a * .5, 1.4, d * .5, y, c); } b.box(x, h + 1.4, s - d * .99, .6, 1.3, .1, y, [.05, .03, .02]); b.box(x + a * .5, h + H * 1.4, s - d * .98, .35, .5, .12, y, [1.8, 1, .35], M.GLOW); minor(C, x, s, h, h + H * 2 + 1, Math.max(a, d)); }
  const s = s1, x = path(s) + u1, h = height(x, s) - 2, c = [.66, .5, .32]; b.tube(x, h, s, x, h + 34, s, 3, 2.1, c, M.SOLID, 12); b.tube(x, h + 34, s, x, h + 35.2, s, 3.4, 3.4, c, M.SOLID, 12, true); b.tube(x, h + 35, s, x, h + 40, s, 1.6, 1.6, c, M.SOLID, 10); dome(b, x, h + 40, s, 2.1, [.04, .3, .3], 1.5); b.box(x, h + 37.5, s, 1.65, .6, .4, 0, WARM, M.GLOW); C.col.push({ t: 'cyl', x, s, y0: h, y1: h + 43, r0: 3.2, r1: 2.2 });
  b.box(x + 14, h + 6, s + 4, 8, 7, 8, 0, c); dome(b, x + 14, h + 13, s + 4, 7.2, [.04, .3, .3], 1.05); C.col.push({ t: 'box', x: x + 14, y: h + 8, s: s + 4, hx: 8, hy: 9, hs: 8, yaw: 0 });
}
function solar(b, s1, e, low) { for (let j = 0; j < (low ? 14 : 22); j++) for (let i = 0; i < 4; i++) { const s = s1 + j * (low ? 25 : 16), u = e * (95 + i * 34), x = path(s) + u, h = Math.max(height(x - 14, s), height(x + 14, s)); b.grid(1, 1, (a, d) => [x - 14 + a * 28, h + 1 + d * 4.2, s + d * 7], [.016, .035, .1], M.PANEL); for (const q of [-9, 9]) b.tube(x + q, h - 5, s + 3.5, x + q, h + 3, s + 3.5, .22, .22, STEEL, M.SOLID, 3); } }
function wreck(C, b, r, s, u) { // 모래에 묻힌 여객기
  C.marks.push(['잔해', s, u]); const x = path(s) + u, g = height(x, s), W1 = [.6, .59, .56], ring = (q, R, y) => { b.tube(x + q * .25, g + y, s + q, x + (q + 11) * .25, g + y - .5, s + q + 11, R, R, W1, M.SOLID, 16); b.box(x + (q + 5) * .25 - R * .97, g + y + .5, s + q + 5, .1, .4, 4.6, .24, [.02, .02, .03]); }; ring(-26, 3.1, 1.6); ring(-15, 3.1, 1.2); ring(1, 3.1, .8); ring(12, 3, .4); b.rock(x + 7, s + 27, g - 4, g + 3.4, 3.2, 1.5, W1, M.SOLID, 2, 12, 6);
  b.grid(1, 3, (i, j) => [x - j * 8, g + 1 + j * 1.3, s - 4 - j * 5 + i * (7 - j * 1.6)], W1, M.SOLID); b.grid(1, 3, (i, j) => [x + 4 + j * 7, g + .6 - j * .3, s - 6 - j * 5 + i * (7 - j * 1.6)], W1, M.SOLID); b.grid(1, 3, (i, j) => [x - 6.5 + j * .5, g + 3 + j * 3.4, s - 27 - j * 2 + i * (6 - j * 1.1)], [.5, .08, .04], M.SOLID);
  C.col.push({ t: 'cap', ax: x - 6, ay: g + 1.4, as: s - 26, bx: x + 6, by: g + .5, bs: s + 24, r: 3 }, { t: 'cap', ax: x - 6.5, ay: g + 3, as: s - 24, bx: x - 5, by: g + 13, bs: s - 30, r: 1.6 });
}
export function temple(W, C, b, r, s) { // 신전 기둥길
  C.marks.push(['신전', s, 0]); const col = [.6, .43, .26], N = 6, g = Math.max(...[-30, 0, 30].map(u => height(path(s) + u, s + 70))), H = 34; for (let i = 0; i < N; i++) { const S = s + i * 30, yaw = Math.atan(pathD(S)), k = Math.cos(yaw), n = Math.sin(yaw), c = path(S), full = [r() < .82, r() < .82]; [-1, 1].forEach((e, j) => { const x = c + e * 30 * k, a = S - e * 30 * n, y = height(x, a), top = full[j] ? g + H : y + 7 + r() * 15; b.box(x, y, a, 4.6, 2.6, 4.6, yaw, col, M.SAND); for (let q = y + 2, d = 0; q < top; q += 5.6, d++) b.tube(x, q, a, x, Math.min(top, q + 5.5), a, 3.2 - (d & 1) * .12, 3.1, col, M.SAND, 14, true); if (full[j]) b.box(x, top + 1, a, 4.3, 1.4, 4.3, yaw, col, M.SAND); C.col.push({ t: 'cyl', x, s: a, y0: y - 3, y1: top + 2, r0: 3.5, r1: 3.3 }); }); if (full[0] && full[1]) { b.box(c, g + H + 4.6, S, 36, 2.6, 4, yaw, col, M.SAND, 0, 1, true); C.col.push({ t: 'box', x: c, y: g + H + 4.6, s: S, hx: 36, hy: 2.8, hs: 4.2, yaw }); if (i === 2 || i === 3) W.gate(C, S, c - 28, c + 28, -5, g + H, '신전 관통'); } }
}
