import * as THREE from 'three';
import { rng, noise, clamp, lerp, smooth, fbm } from './noise.js';
import { CHUNK, path, pathD, weights, height, zoneAt, zoneStart, zoneType, zoneFrac, valleyW, riverU, canyonK, MOUNTAIN, SEA, CITY, DESERT } from './terrain.js';
import { Builder, M } from './builder.js';
import { dist, finish } from './colliders.js';
import { sunAt } from './sky.js';
import * as D from './decor.js';

const RED = [.62, .05, .03], WHITE = [.8, .8, .78], STEEL = [.2, .22, .25], CONC = [.36, .35, .33], ORANGE = [.75, .22, .03];
const CARGO = [[.45, .07, .05], [.05, .16, .34], [.07, .26, .2], [.55, .3, .06], [.4, .4, .4], [.5, .17, .04]];
const BALLOON = [[.75, .08, .05], [.85, .5, .05], [.06, .22, .5], [.5, .06, .3], [.05, .4, .35]];

export class World {
  constructor(scene, mats, q) {
    this.scene = scene; this.mats = mats; this.q = q; this.chunks = new Map(); this.seed = 1; this.job = null; this.origin = 0;
    this.view = q.low ? 11 : 13; this.passed = [];
    const us = [0]; let st = q.low ? 11 : 6.5, u = 0;
    while (u < 5600) { u += st; if (u > (q.low ? 260 : 330)) st *= q.low ? 1.11 : 1.065; us.push(u); }
    this.us = [...us.slice(1).reverse().map(v => -v), ...us];
    this.rows = q.low ? 32 : 52;
    const nu = this.us.length, idx = [];
    for (let j = 0; j < this.rows; j++) for (let i = 0; i < nu - 1; i++) {
      const a = j * nu + i, b = a + 1, c = a + nu, d = c + 1;
      (i + j) & 1 ? idx.push(a, b, c, b, d, c) : idx.push(a, b, d, a, d, c);
    }
    this.index = new THREE.BufferAttribute(new Uint32Array(idx), 1);
    this.rotorGeo = this.makeRotor(); this.pine = this.makePine(4, 14); this.pineFar = this.makePine(2, 5); this.stone = this.makeStone(); this.plants = D.plants();
    this.fxTime = 0;
  }
  // 높이 1로 정규화한 침엽수: 층마다 들쭉날쭉한 가지 끝
  makePine(tiers, seg) {
    const p = [], n = [], r = rng(9);
    for (let t = 0; t < tiers; t++) { const y0 = .1 + t / tiers * .74, y1 = Math.min(1, y0 + 1.0 / tiers * .74 + .2), R = .235 * (1 - t / tiers * .82), P = [];
      for (let i = 0; i < seg; i++) { const a = (i + t * .5) / seg * Math.PI * 2, k = R * (i & 1 ? .62 : 1) * (.86 + r() * .28); P.push([Math.cos(a) * k, y0 - (i & 1 ? -.03 : .035), Math.sin(a) * k, a]); }
      for (let i = 0; i < seg; i++) { const A = P[i], B = P[(i + 1) % seg]; p.push(0, y1, 0, B[0], B[1], B[2], A[0], A[1], A[2]); const m = (A[3] + (i === seg - 1 ? B[3] + Math.PI * 2 : B[3])) / 2; n.push(Math.cos(m) * .5, .85, Math.sin(m) * .5, Math.cos(B[3]), .45, Math.sin(B[3]), Math.cos(A[3]), .45, Math.sin(A[3])); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g;
  }
  makeStone() {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = .62 + .7 * noise(v.x * 1.7 + v.y * 2.3 + 9, v.z * 1.9 + v.y + 4); p.setXYZ(i, v.x * k * 1.2, v.y * k * .8 + .12, v.z * k); }
    g.computeVertexNormals(); return g;
  }
  // items: [x, y, s, 크기, 회전, r, g, b, 빛]
  instances(C, items, geos, mat, s0, shadow) {
    if (!items.length) return; const m = new Float32Array(items.length * 16), t = new Float32Array(items.length * 4);
    items.forEach((o, i) => { const [x, y, s, h, a, r, g, b, l, w = 1] = o, c = Math.cos(a) * h * w, n = Math.sin(a) * h * w; m.set([c, 0, -n, 0, 0, h, 0, 0, n, 0, c, 0, x, y, -(s - s0), 1], i * 16); t.set([r, g, b, l], i * 4); });
    const im = new THREE.InstancedBufferAttribute(m, 16), at = new THREE.InstancedBufferAttribute(t, 4), out = geos.map(src => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', src.attributes.position); g.setAttribute('normal', src.attributes.normal); g.setAttribute('aT', at); if (src.index) g.setIndex(src.index);
      const q = new THREE.InstancedMesh(g, mat, items.length); q.instanceMatrix = im; q.frustumCulled = false; if (shadow) q.layers.enable(1); C.group.add(q); return q; });
    C.inst.push(out);
  }
  makeRotor() {
    const b = new Builder(0);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.0944, C = Math.cos(a), S = Math.sin(a);
      b.tube(0, 0, 0, C * 14, S * 14, 0, 1.1, 1.9, WHITE, M.SOLID, 5); b.tube(C * 14, S * 14, 0, C * 52, S * 52, 0, 1.9, .3, WHITE, M.SOLID, 5, true);
      b.tube(C * 44, S * 44, 0, C * 48, S * 48, 0, .85, .7, RED, M.SOLID, 5);
    }
    b.tube(0, 0, -3, 0, 0, 3, 2.4, 1.4, WHITE, M.SOLID, 8, true);
    return b.geometry();
  }
  reset(seed) {
    for (const c of this.chunks.values()) this.drop(c);
    this.chunks.clear(); this.job = null; this.seed = seed; this.passed.length = 0;
  }
  drop(c) { this.scene.remove(c.group); c.ground.geometry.dispose(); c.props && c.props.geometry.dispose(); for (const l of c.inst) for (const m of l) { m.geometry.dispose(); m.dispose(); } }

  // 부족한 구간을 프레임마다 조금씩 만든다. budget: 이번 프레임에 쓸 ms
  update(s, budget, time) {
    this.origin = s; this.fxTime = time;
    this.hi = Math.max(s, this.hi || 0); if (this.hi - s > 300) this.hi = s; // 공중제비로 잠깐 뒤로 가도 다시 만들지 않는다
    const k0 = Math.floor(this.hi / CHUNK) - 1, k1 = k0 + this.view, end = performance.now() + budget;
    for (const [k, c] of this.chunks) if (k < k0) { this.drop(c); this.chunks.delete(k); }
    if (this.job && this.job.k < k0) this.job = null;
    let missing = 0;
    do {
      if (!this.job) {
        let k = k0; while (k <= k1 && this.chunks.has(k)) k++;
        if (k > k1) break;
        this.job = { k, gen: this.build(k) };
      }
      const r = this.job.gen.next();
      if (r.done) { this.chunks.set(this.job.k, r.value); this.scene.add(r.value.group); this.job = null; }
    } while (performance.now() < end || (this.job && this.job.k < k0 + 6));
    for (const [k, c] of this.chunks) {
      c.group.position.z = -(k * CHUNK - s);
      const far = k * CHUNK - s > (this.q.low ? 500 : 1000), behind = k * CHUNK + CHUNK < s - 60; for (const l of c.inst) { if (l.length > 1) { l[0].visible = !far && !behind; l[1].visible = far; } else l[0].visible = !behind && k * CHUNK - s < 1500; }
      for (const r of c.rotors) r.mesh.rotation.z = r.c.ph + time * r.c.sp;
    }
    for (let k = k0; k <= k1; k++) if (!this.chunks.has(k)) missing++;
    return missing;
  }

  *build(k) {
    const s0 = k * CHUNK, nu = this.us.length, R = this.rows, ds = CHUNK / R, us = this.us;
    const H = new Float32Array((R + 3) * nu), X = new Float64Array(R + 3), wts = [];
    for (let j = -1; j <= R + 1; j++) {
      const s = s0 + j * ds, c = path(s), w = weights(s, [0, 0, 0, 0]); X[j + 1] = c; wts.push(w);
      for (let i = 0; i < nu; i++) H[(j + 1) * nu + i] = height(c + us[i], s, w);
      if (j % 3 === 0) yield;
    }
    // 성긴 격자에서 산 그림자와 골짜기 음영을 구워 정점마다 넣는다
    const GS = 40, gu = us.filter((v, i) => Math.abs(v) < 3200 && i % 3 === 0), gn = gu.length, g0 = -4, gR = Math.ceil(CHUNK / GS) + 1, top = gR + 30, CH = new Float32Array((top - g0 + 1) * gn), sun = sunAt(s0 + CHUNK / 2, new THREE.Vector3());
    for (let j = g0; j <= top; j++) { const s = s0 + j * GS, c = path(s), w = weights(s, [0, 0, 0, 0]); for (let i = 0; i < gn; i++) CH[(j - g0) * gn + i] = Math.max(0, height(c + gu[i], s, w)); if (j % 6 === 0) yield; }
    const col = u => { let a = 0, b = gn - 1; if (u <= gu[0]) return 0; if (u >= gu[b]) return b - .001; while (b - a > 1) { const m = (a + b) >> 1; gu[m] <= u ? a = m : b = m; } return a + (u - gu[a]) / (gu[b] - gu[a]); };
    const samp = (A, x, y, w) => { y = clamp(y, 0, A.length / w - 1.001); const i = x | 0, j = y | 0, f = x - i, e = y - j, q = j * w + i; return (A[q] * (1 - f) + A[q + 1] * f) * (1 - e) + (A[q + w] * (1 - f) + A[q + w + 1] * f) * e; };
    const LS = new Float32Array((gR + 1) * gn), LA = new Float32Array((gR + 1) * gn), hz = Math.hypot(sun.x, sun.z) || 1, tx = sun.x / hz, ts = -sun.z / hz, el = sun.y / hz;
    for (let j = 0; j <= gR; j++) { const s = s0 + j * GS, x = path(s); for (let i = 0; i < gn; i++) {
      const h = CH[(j - g0) * gn + i]; let v = 1, m = 0;
      for (let t = 55; t < 1500; t *= 1.28) { const S = s + ts * t, d = h + 6 + el * t - samp(CH, col(x + gu[i] + tx * t - path(S)), (S - s0) / GS - g0, gn); v = Math.min(v, d / (t * .07) + .5); if (v <= 0) break; }
      for (let q = 0; q < 8; q++) { const a = q * .785, R = q & 1 ? 130 : 55; m += Math.max(0, (samp(CH, col(gu[i] + Math.cos(a) * R), (s + Math.sin(a) * R - s0) / GS - g0, gn) - h) / R); }
      LS[j * gn + i] = clamp(v, 0, 1); LA[j * gn + i] = 1 / (1 + m / 8 * 1.5); } }
    const cu = us.map(col), lit = (u, s, i) => { const x = i === undefined ? col(u) : cu[i], y = (s - s0) / GS; return [samp(LS, x, y, gn), samp(LA, x, y, gn)]; };
    yield;
    const n = (R + 1) * nu, li = new Float32Array(n * 2), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), zone = new Float32Array(n * 4), rd = new Float32Array(n * 2);
    let lo = 1e9, hi = -1e9;
    for (let j = 0; j <= R; j++) for (let i = 0; i < nu; i++) {
      const q = j * nu + i, J = j + 1, h = H[J * nu + i], a = Math.max(0, i - 1), b = Math.min(nu - 1, i + 1);
      const sx = (H[J * nu + b] - H[J * nu + a]) / (us[b] - us[a]);
      const ss = (H[(J + 1) * nu + i] - H[(J - 1) * nu + i]) / (2 * ds) - sx * (X[J + 1] - X[J - 1]) / (2 * ds);
      const l = Math.hypot(sx, ss, 1);
      pos[q * 3] = X[J] + us[i]; pos[q * 3 + 1] = h; pos[q * 3 + 2] = -j * ds;
      nor[q * 3] = -sx / l; nor[q * 3 + 1] = 1 / l; nor[q * 3 + 2] = ss / l;
      zone.set(wts[J], q * 4); { const L = lit(0, s0 + j * ds, i); li[q * 2] = L[0]; li[q * 2 + 1] = L[1]; } rd[q * 2] = us[i]; rd[q * 2 + 1] = j * ds;
      if (h < lo) lo = h; if (h > hi) hi = h;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('aZone', new THREE.BufferAttribute(zone, 4)); g.setAttribute('aLit', new THREE.BufferAttribute(li, 2)); g.setAttribute('aRoad', new THREE.BufferAttribute(rd, 2));
    g.setIndex(this.index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(X[1 + (R >> 1)], (lo + hi) / 2, -CHUNK / 2), Math.hypot(5900, CHUNK / 2, (hi - lo) / 2));
    const group = new THREE.Group(), ground = new THREE.Mesh(g, this.mats.ground);
    ground.layers.enable(1); group.add(ground);
    yield;
    const C = { k, group, ground, props: null, inst: [], lit, col: [], gates: [], rotors: [], parks: [], marks: [] };
    const b = new Builder(s0), r = rng(this.seed * 7919 + k * 104729);
    yield* this.populate(C, b, r, s0);
    if (b.i.length) {
      C.props = new THREE.Mesh(b.geometry(), this.mats.props); C.props.layers.enable(1); group.add(C.props);
    }
    for (const c of C.col) {
      finish(c);
      if (c.t === 'rotor') {
        const m = new THREE.Mesh(this.rotorGeo, this.mats.props); m.position.set(c.x, c.y, -(c.s - s0)); m.layers.enable(1); group.add(m); C.rotors.push({ mesh: m, c });
      }
    }
    return C;
  }

  *populate(C, b, r, s0) {
    const mid = s0 + CHUNK / 2, w = weights(mid, [0, 0, 0, 0]);
    let z = 0; for (let i = 1; i < 4; i++) if (w[i] > w[z]) z = i;
    const pure = w[z] > 0.93, early = s0 < 700;
    if (w[MOUNTAIN] > .3) yield* this.trees(C, r, s0, w[MOUNTAIN]); if (w[DESERT] > .6) this.scrub(C, r, s0);
    if (w[MOUNTAIN] > .3) yield* D.mountain(this, C, b, r, s0, w[MOUNTAIN], early); if (w[SEA] > .8) yield* D.sea(this, C, b, r, s0, early); if (w[DESERT] > .85) yield* D.desert(this, C, b, r, s0, early);
    if (z === CITY) { yield* this.city(C, b, r, s0, w[CITY]); if (w[CITY] > .55) yield* D.city(this, C, b, r, s0); }
    if (z === SEA && w[SEA] > .8 && r() < .5) this.farShips(C, b, r, s0);
    yield;
    if (early) return;
    if (!pure) { // 구간 경계에는 상징이 되는 구조물 하나
      const i = zoneAt(mid), e = zoneStart(i + 1), at = zoneStart(i);
      const nx = zoneType(i + 1);
      if (e - 480 >= s0 && e - 480 < s0 + CHUNK && nx === CITY) this.suspension(C, b, e - 480);
      if (at + 480 >= s0 && at + 480 < s0 + CHUNK && i > 0 && zoneType(i) === DESERT) this.arch(C, b, r, at + 480, path(at + 480), 75, 120, 17, [.55, .27, .13], M.SAND);
      return;
    }
    const slots = [s0 + 90 + r() * 60, s0 + 320 + r() * 60], dens = s0 < 14000 ? lerp(.4, .85, s0 / 14000) : clamp(.95 - s0 / 160000, .6, .85);
    for (const s of slots) if (r() < dens) { this.obstacle(z, C, b, r, s); yield; }
  }

  obstacle(z, C, b, r, s) {
    const c = path(s), pick = r(), side = r() < .5 ? -1 : 1;
    if (z === MOUNTAIN) {
      const w = valleyW(s), col = [.3, .28, .27];
      if (pick < .34) for (let i = 0, n = 1 + (r() * 2.4 | 0); i < n; i++) this.spire(C, b, r, s + i * 34, c + (r() * 1.7 - .85) * w * .8, 15 + r() * 14, 80 + r() * 170, col, M.ROCK);
      else if (pick < .52) this.arch(C, b, r, s, c + side * r() * w * .3, 44 + r() * 26, 70 + r() * 45, 12 + r() * 6, col, M.ROCK);
      else if (pick < .63) D.cableCar(this, C, b, r, s); else if (pick < .73) D.castle(this, C, b, r, s, side);
      else if (pick < .88) this.railBridge(C, b, r, s, 38 + r() * 55);
      else for (let i = 0; i < 4; i++) this.balloon(C, b, r, s + r() * 90, c + (r() * 2 - 1) * w, 45 + r() * 130);
    } else if (z === SEA) {
      if (pick < .28) this.ship(C, b, r, s, c + side * r() * 90, (r() - .5) * 1.1 + (r() < .4 ? 1.57 : 0));
      else if (pick < .5) { for (let i = -2; i <= 2; i++) if (r() < .8) this.turbine(C, b, r, s + r() * 60, c + i * 118 + r() * 24); }
      else if (pick < .62) this.rig(C, b, r, s, c + (r() * 2 - 1) * 60); else if (pick < .75) D.lighthouse(this, C, b, r, s, c + side * (45 + r() * 90));
      else if (pick < .88) for (let i = 0; i < 3; i++) this.spire(C, b, r, s + r() * 80, c + (r() * 2 - 1) * 170, 16 + r() * 20, 60 + r() * 110, [.2, .19, .18], M.ROCK);
      else this.arch(C, b, r, s, c + side * r() * 60, 50 + r() * 20, 75 + r() * 30, 15, [.22, .2, .19], M.ROCK);
    } else if (z === CITY) {
      if (pick < .34) this.skybridge(C, b, r, s, 55 + r() * 95);
      else if (pick < .54) this.crane(C, b, r, s, side);
      else if (pick < .66) D.blimp(this, C, b, r, s, c + (r() * 2 - 1) * 22, 75 + r() * 70);
      else if (pick < .84) this.midTower(C, b, r, s, c + (r() * 2 - 1) * 24);
      else this.overpass(C, b, s, 24 + r() * 8);
    } else {
      const ck = canyonK(s), col = [.56, .27, .13];
      if (ck > .5) {
        if (pick < .2) D.temple(this, C, b, r, s); else if (pick < .55) this.arch(C, b, r, s, c + side * r() * 25, 46 + r() * 16, 62 + r() * 45, 12 + r() * 8, col, M.SAND);
        else for (let i = 0; i < 2; i++) this.spire(C, b, r, s + i * 50, c + (r() * 2 - 1) * 62, 10 + r() * 9, 70 + r() * 120, col, M.SAND);
      } else if (pick < .3) for (let i = 0; i < 4; i++) this.spire(C, b, r, s + r() * 110, c + (r() * 2 - 1) * 180, 11 + r() * 15, 50 + r() * 110, col, M.SAND);
      else if (pick < .42) this.arch(C, b, r, s, c + side * r() * 60, 48 + r() * 30, 70 + r() * 40, 13 + r() * 6, col, M.SAND);
      else if (pick < .6) D.temple(this, C, b, r, s); else if (pick < .74) this.powerline(C, b, r, s);
      else if (pick < .87) this.pyramid(C, b, r, s, c + side * (95 + r() * 90), 85 + r() * 60);
      else for (let i = 0; i < 5; i++) this.balloon(C, b, r, s + r() * 120, c + (r() * 2 - 1) * 190, 40 + r() * 140);
    }
  }

  // ---- 장애물 부품 ----
  gate(C, s, x0, x1, y0, y1, name) { C.gates.push({ s, x0, x1, y0, y1, name, done: false }); }
  cap(C, ax, ay, as, bx, by, bs, r) { C.col.push({ t: 'cap', ax, ay, as, bx, by, bs, r }); }
  spire(C, b, r, s, x, rad, h, col, m) {
    const y = height(x, s), sd = r() * 90;
    b.rock(x, s, y - 14, y + h, rad * 1.25, rad * .5, (i, j) => { const k = .8 + .4 * noise(i * .9 + sd, j * 1.3); return [col[0] * k, col[1] * k, col[2] * k]; }, m, sd);
    C.col.push({ t: 'cyl', x, s, y0: y - 14, y1: y + h * .97, r0: rad * 1.2, r1: rad * .45 });
  }
  arch(C, b, r, s, x, half, top, th, col, m) {
    const g0 = height(x - half, s), g1 = height(x + half, s), base = Math.min(g0, g1) - 12, sd = r() * 90, N = 46, sg = 22, yaw = Math.atan(pathD(s));
    const cx = t => { const a = Math.PI * t, q = -Math.cos(a) * half * (1 + .18 * Math.pow(Math.abs(Math.cos(a)), 3)); return [x + q * Math.cos(yaw), base + Math.pow(Math.sin(a), .72) * (top + 12), s - q * Math.sin(yaw)]; };
    const rad = t => th * (.85 + 1.0 * Math.pow(Math.abs(t - .5) * 2, 2.5) + .5 * (noise(t * 7 + sd, 2) - .5));
    b.grid(sg, N, (i, j) => {
      const t = j / N, p = cx(t), e = .01, a = cx(Math.max(0, t - e)), d = cx(Math.min(1, t + e));
      let tx = d[0] - a[0], ty = d[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      const an = (i % sg) / sg * Math.PI * 2, R = rad(t) * (.8 + .45 * noise(Math.cos(an) * 1.6 + sd, Math.sin(an) * 1.6 + t * 9) + .16 * noise(Math.cos(an) * 5 + sd, Math.sin(an) * 5 + t * 40)), n = Math.cos(an) * R, o = Math.sin(an) * R * 1.15;
      return [p[0] - ty * n, p[1] + tx * n, p[2] + o];
    }, (i, j) => { const k = .8 + .4 * noise(i + sd, j * .8); return [col[0] * k, col[1] * k, col[2] * k]; }, m, true);
    for (let i = 0; i < 10; i++) { const p = cx(i / 10), q = cx((i + 1) / 10); this.cap(C, p[0], p[1], p[2], q[0], q[1], q[2], rad((i + .5) / 10) * .92); }
    this.gate(C, s, x - half, x + half, -5, base + top + 6, '아치 관통');
  }
  railBridge(C, b, r, s, h) {
    const c = path(s), yaw = Math.atan(pathD(s)), k = Math.cos(yaw), n = Math.sin(yaw), y = h + 6, L = 340, col = r() < .5 ? [.42, .09, .05] : STEEL;
    const at = q => [c + q * k, s - q * n];
    b.box(c, y, s, L, 1.6, 5, yaw, CONC, M.SOLID, 0, 1, true);
    C.col.push({ t: 'box', x: c, y, s, hx: L, hy: 2, hs: 5.2, yaw });
    for (const d of [-4.6, 4.6]) for (let q = -L; q < L; q += 17) {
      const [x0, a0] = at(q), [x1, a1] = at(q + 8.5), [x2, a2] = at(q + 17), ox = n * d, os = k * d;
      b.tube(x0 + ox, y + 1, a0 + os, x1 + ox, y + 11, a1 + os, .45, .45, col, M.SOLID, 4); b.tube(x1 + ox, y + 11, a1 + os, x2 + ox, y + 1, a2 + os, .45, .45, col, M.SOLID, 4);
      b.tube(x0 + ox - 8.5 * k, y + 11, a0 + os + 8.5 * n, x1 + ox, y + 11, a1 + os, .5, .5, col, M.SOLID, 4);
    }
    C.col.push({ t: 'box', x: c, y: y + 6, s, hx: L, hy: 6, hs: 5.2, yaw });
    const o = r() * 30 - 15;
    for (let q = -300 + o; q < 310; q += 100) {
      const [x, a] = at(q), g = height(x, a) - 6; if (g > y - 6) continue;
      b.box(x, (g + y) / 2, a, 4, (y - g) / 2, 5, yaw, CONC, M.SOLID, 0, .8); C.col.push({ t: 'box', x, y: (g + y) / 2, s: a, hx: 4, hy: (y - g) / 2, hs: 5, yaw });
    }
    this.gate(C, s, c - 300, c + 300, -5, y, '다리 밑 통과');
  }
  suspension(C, b, s) {
    const c = path(s), yaw = Math.atan(pathD(s)), k = Math.cos(yaw), n = Math.sin(yaw), at = q => [c + q * k, s - q * n], y = 52, T = 165, span = 210, L = 620, col = [.5, .09, .04];
    b.box(c, y, s, L, 2, 11, yaw, [.16, .16, .17], M.SOLID, 0, 1, true); C.col.push({ t: 'box', x: c, y, s, hx: L, hy: 2.4, hs: 11, yaw });
    for (const q of [-span, span]) for (const d of [-11, 11]) {
      const [x, a] = at(q), X = x + n * d, S = a + k * d;
      b.box(X, T / 2 - 20, S, 4, T / 2 + 20, 3, yaw, col, M.SOLID, 0, .8); C.col.push({ t: 'box', x: X, y: T / 2 - 20, s: S, hx: 4, hy: T / 2 + 20, hs: 3, yaw });
      if (d < 0) for (const h of [T - 6, T * .66]) b.box(x, h, a, 2.4, 3, 11, yaw, col);
      b.box(X, T + 1.5, S, .8, 1.5, .8, yaw, [6, .3, .2], M.BLINK);
    }
    const cab = q => { const m = Math.abs(q); return m < span ? y + 6 + (T - y - 6) * (m / span) ** 2 : lerp(T, y, (m - span) / (L - span)); };
    for (const d of [-11, 11]) for (let q = -L; q < L; q += 20) {
      const [x0, a0] = at(q), [x1, a1] = at(q + 20), ox = n * d, os = k * d;
      b.tube(x0 + ox, cab(q), a0 + os, x1 + ox, cab(q + 20), a1 + os, .7, .7, col, M.SOLID, 5);
      b.tube(x0 + ox, y, a0 + os, x0 + ox, cab(q), a0 + os, .16, .16, STEEL, M.SOLID, 3);
      b.box(x0 + ox, y + 6, a0 + os, .3, .3, .3, yaw, [4, 2.6, 1.2], M.GLOW);
      if (d < 0) this.cap(C, x0, cab(q), a0, x1, cab(q + 20), a1, 1);
    }
    this.gate(C, s, c - span, c + span, -5, y, '대교 밑 통과');
  }
  ship(C, b, r, s, x, yaw) {
    const k = Math.cos(yaw), n = Math.sin(yaw), at = (q, l) => [x + l * k + q * n, s - l * n + q * k], hull = r() < .5 ? [.03, .05, .09] : [.35, .05, .04];
    b.box(x, 4, s, 15, 9, 105, yaw, hull); b.box(x, 13.2, s, 15.2, .7, 105.4, yaw, [.3, .1, .07]);
    { const [X, S] = at(112, 0); b.box(X, 6, S, 8, 9, 14, yaw, hull, M.SOLID, 0, .9); }
    C.col.push({ t: 'box', x, y: 4, s, hx: 15, hy: 10, hs: 112, yaw });
    for (let q = -62; q < 98; q += 13.5) {
      const tiers = 2 + (r() * 4 | 0);
      for (let l = -12; l <= 12; l += 6) { const t = Math.max(1, tiers - (r() < .3 ? 1 : 0)); for (let y = 0; y < t; y++) { const [X, S] = at(q, l); b.box(X, 16.6 + y * 5.2, S, 2.85, 2.5, 6.3, yaw, CARGO[r() * 6 | 0]); } }
      const [X, S] = at(q, 0); C.col.push({ t: 'box', x: X, y: 14 + tiers * 2.6, s: S, hx: 15, hy: tiers * 2.6, hs: 6.4, yaw });
    }
    const [X, S] = at(-82, 0);
    b.box(X, 30, S, 14, 17, 7, yaw, WHITE, M.FACADE, .11); b.box(X, 48, S, 17, 2, 5, yaw, WHITE); b.tube(X, 50, S, X, 66, S, .7, .3, WHITE); b.box(X, 66.5, S, .7, .7, .7, 0, [6, .3, .2], M.BLINK);
    C.col.push({ t: 'box', x: X, y: 31, s: S, hx: 15, hy: 19, hs: 7, yaw });
  }
  farShips(C, b, r, s0) { const s = s0 + r() * 400, side = r() < .5 ? -1 : 1; this.ship(C, b, r, s, path(s) + side * (480 + r() * 900), r() * 3); }
  turbine(C, b, r, s, x) {
    const g = Math.min(0, height(x, s)) - 2, h = 82 + r() * 26, sp = (r() < .5 ? -1 : 1) * (.7 + r() * .7);
    b.tube(x, g, s, x, h, s, 3.6, 1.9, WHITE, M.SOLID, 10); b.tube(x, -2, s, x, 9, s, 4.6, 4.6, [.8, .5, .04], M.SOLID, 10); b.box(x, h + 1, s + 3, 2.2, 2.4, 6.5, 0, WHITE);
    b.box(x, h + 4, s + 7, .6, .6, .6, 0, [6, .3, .2], M.BLINK);
    C.col.push({ t: 'cyl', x, s, y0: -40, y1: h + 3, r0: 3.8, r1: 2.2 }, { t: 'rotor', x, y: h + 1, s: s - 5, R: 52, sp, ph: r() * 6 });
  }
  rig(C, b, r, s, x) {
    const D = 40, y = 40;
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const X = x + i * D, S = s + j * 26; b.tube(X, -40, S, X, y, S, 5, 4, [.75, .5, .06], M.SOLID, 12); C.col.push({ t: 'cyl', x: X, s: S, y0: -40, y1: y, r0: 5, r1: 4 });
    }
    for (const j of [-1, 1]) { b.tube(x - D, 26, s + j * 26, x + D, 26, s + j * 26, 1.2, 1.2, ORANGE, M.SOLID, 6); this.cap(C, x - D, 26, s + j * 26, x + D, 26, s + j * 26, 1.4); }
    b.box(x, y + 4, s, D + 10, 4, 36, 0, [.3, .31, .33], M.SOLID, 0, 1, true); b.box(x - 22, y + 18, s + 8, 20, 10, 22, 0, WHITE, M.FACADE, .3); b.box(x + 26, y + 13, s - 12, 15, 5, 14, 0, ORANGE);
    C.col.push({ t: 'box', x, y: y + 4, s, hx: D + 10, hy: 4.5, hs: 36, yaw: 0 }, { t: 'box', x: x - 22, y: y + 18, s: s + 8, hx: 20, hy: 10, hs: 22, yaw: 0 }, { t: 'cyl', x: x + 18, s: s + 14, y0: y + 6, y1: y + 78, r0: 10, r1: 2 });
    for (let l = 0; l < 6; l++) { const t = l / 6, q = (l + 1) / 6, a = 9 * (1 - t * .8), e = 9 * (1 - q * .8), Y = y + 8 + t * 70, Z = y + 8 + q * 70;
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.tube(x + 18 + i * a, Y, s + 14 + j * a, x + 18 + i * e, Z, s + 14 + j * e, .6, .5, RED, M.SOLID, 4); b.tube(x + 18 + i * a, Y, s + 14 + j * a, x + 18 - j * e, Z, s + 14 + i * e, .3, .3, RED, M.SOLID, 3); } }
    b.tube(x + 48, y + 6, s + 10, x + 88, y + 34, s + 10, 1.2, .8, STEEL, M.SOLID, 5); this.cap(C, x + 48, y + 6, s + 10, x + 88, y + 34, s + 10, 1.6);
    b.rock(x + 91, s + 10, y + 33, y + 50, 2.6, 1.2, [9, 3.2, .5], M.GLOW, 4, 8, 5);
    this.gate(C, s, x - D, x + D, -5, y, '시추선 밑 통과');
  }
  balloon(C, b, r, s, x, y) {
    const g = height(x, s); if (y < g + 34) y = g + 34 + r() * 30;
    const R = 10 + r() * 3, c = BALLOON[r() * 5 | 0], d = BALLOON[r() * 5 | 0], sg = 16;
    b.grid(sg, 10, (i, j) => { const a = (i % sg) / sg * Math.PI * 2, t = j / 10 * Math.PI, q = Math.sin(t) * R * (t < 1.57 ? .62 + .38 * Math.sin(t) : 1); return [x + Math.cos(a) * q, y - Math.cos(t) * R * 1.12, s + Math.sin(a) * q]; }, i => (i >> 1) & 1 ? c : d, M.SOLID, true);
    b.box(x, y - R - 7, s, 1.5, 1.3, 1.5, 0, [.2, .1, .04]); for (const i of [-1, 1]) for (const j of [-1, 1]) b.tube(x + i * 1.4, y - R - 6, s + j * 1.4, x + i * 2.6, y - R * .98, s + j * 2.6, .08, .08, STEEL, M.SOLID, 3);
    C.col.push({ t: 'sph', x, y, s, r: R, e: 1.1 }, { t: 'box', x, y: y - R - 5, s, hx: 1.8, hy: 4, hs: 1.8, yaw: 0 });
  }
  powerline(C, b, r, s) {
    const c = path(s), yaw = Math.atan(pathD(s)), k = Math.cos(yaw), n = Math.sin(yaw), T = 58 + r() * 14, col = [.4, .41, .42], P = [];
    for (let i = -3; i <= 3; i++) {
      const q = i * 165 + 82 - (r() * 20), x = c + q * k, S = s - q * n, g = height(x, S) - 1, a = 6; P.push([x, S, g]);
      for (let l = 0; l < 5; l++) { const t = l / 5, w = (l + 1) / 5, A = a * (1 - t * .78), B = a * (1 - w * .78);
        for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.tube(x + e * A, g + t * T, S + f * A, x + e * B, g + w * T, S + f * B, .32, .28, col, M.SOLID, 3); b.tube(x + e * A, g + t * T, S + f * A, x - f * B, g + w * T, S + e * B, .16, .16, col, M.SOLID, 3); } }
      for (const h of [.78, .98]) b.box(x, g + T * h, S, .5, .5, 11, yaw, col);
      b.box(x, g + T + 1.4, S, .6, .6, .6, 0, [6, .3, .2], M.BLINK);
      C.col.push({ t: 'cyl', x, s: S, y0: g, y1: g + T + 1, r0: 6, r1: 1.6 });
    }
    for (let i = 0; i < 6; i++) for (const h of [.78, .98]) for (const d of [-10, 10]) {
      const A = P[i], B = P[i + 1], y0 = A[2] + T * h, y1 = B[2] + T * h; let p = null;
      for (let l = 0; l <= 8; l++) { const t = l / 8, q = [lerp(A[0], B[0], t) + n * d, lerp(y0, y1, t) - 9 * 4 * t * (1 - t), lerp(A[1], B[1], t) + k * d];
        if (p) { b.tube(p[0], p[1], p[2], q[0], q[1], q[2], .16, .16, [.05, .05, .05], M.SOLID, 3); if (d < 0) this.cap(C, p[0], p[1], p[2] + 10, q[0], q[1], q[2] + 10, .5); }
        if (h > .9 && d < 0 && l % 2 === 1) b.rock(q[0], q[2], q[1] - 1.3, q[1] + 1.3, 1, 1.4, [.9, .16, .03], M.SOLID, 1, 7, 5); p = q; }
    }
    this.gate(C, s, c - 400, c + 400, -5, P[3][2] + T * .7, '송전선 밑 통과');
  }
  pyramid(C, b, r, s, x, w) {
    const g = height(x, s) - 8, h = w * 1.18, N = 16;
    for (let i = 0; i < N; i++) { const t = i / N, k = .92 + r() * .16; b.box(x, g + (t + .5 / N) * h, s, w * (1 - t), h / N / 2, w * (1 - t), 0, [.55 * k, .4 * k, .23 * k], M.SAND, 0, 1); }
    C.col.push({ t: 'pyr', x, s, y0: g, w, h });
  }

  // ---- 산: 숲과 바위, 사막: 덤불과 돌 ----
  *trees(C, r, s0, k) {
    const T = [], B = [], n = (this.q.low ? 700 : 2600) * k;
    for (let i = 0; i < n; i++) {
      const s = s0 + r() * CHUNK, u = (r() < .5 ? -1 : 1) * (58 + Math.pow(r(), 1.7) * 780), x = path(s) + u, d = fbm(x / 170, s / 170, 3);
      if (d < .47 + r() * .1 || Math.abs(u - riverU(s)) < 48) continue; const h = height(x, s); if (h < 4 || h > 270) continue;
      const sl = Math.hypot(height(x + 6, s) - h, height(x, s + 6) - h) / 6; if (sl > .85) continue;
      const H = (7 + r() * 13) * (h > 190 ? .65 : 1), g = .55 + r() * .8, L = C.lit(u, s), y = r();
      T.push([x, h - .5, s, H, r() * 6.3, .035 * g + .02 * y, .06 * g + .012 * y, .026 * g, L[0], .85 + r() * .4]);
      if (Math.abs(u) < 250) C.col.push({ t: 'cyl', x, s, y0: h, y1: h + H * .9, r0: H * .13, r1: .3, minor: true });
      if (i % 150 === 149) yield;
    }
    this.instances(C, T, [this.pine, this.pineFar], this.mats.tree, s0, true);
    for (let i = 0, m = this.q.low ? 80 : 260; i < m; i++) { const s = s0 + r() * CHUNK, u = (r() * 2 - 1) * 230, x = path(s) + u, h = height(x, s); if (h < 1) continue; const g = .13 + r() * .1, L = C.lit(u, s); B.push([x, h, s, .35 + Math.pow(r(), 3) * 1.5 + (Math.abs(u) > 90 ? r() * 1.5 : 0), r() * 6.3, g, g * .95, g * .88, L[0], .8 + r() * .7]); }
    this.instances(C, B, [this.stone], this.mats.stone, s0, false);
  }
  scrub(C, r, s0) {
    const B = [], S = [];
    for (let i = 0, m = this.q.low ? 110 : 380; i < m; i++) { const s = s0 + r() * CHUNK, u = (r() * 2 - 1) * 260, x = path(s) + u, h = height(x, s), L = C.lit(u, s), g = .7 + r() * .5; if (fbm(x / 90, s / 90, 2) < .45) continue;
      if (r() < .55) S.push([x, h - .2, s, .5 + r() * .8, r() * 6.3, .13 * g, .12 * g, .06 * g, L[0], 1.2 + r()]); else B.push([x, h, s, .3 + Math.pow(r(), 3) * 2.1, r() * 6.3, .4 * g, .2 * g, .1 * g, L[0], .8 + r() * .7]); }
    this.instances(C, S, [this.stone], this.mats.tree, s0, false); this.instances(C, B, [this.stone], this.mats.stone, s0, false);
  }

  // ---- 도시 ----
  *city(C, b, r, s0, w) {
    if (w < .55) return;
    const pitch = 96, cols = this.q.low ? 7 : 13;
    for (let j = 0; j < 5; j++) {
      const s = s0 + (j + .5) * pitch, f = zoneFrac(s), c = path(s), yaw = Math.atan(pathD(s)), k = Math.cos(yaw), n = Math.sin(yaw);
      const core = smooth(f, .04, .3) * (1 - smooth(f, .85, .98));
      for (const side of [-1, 1]) for (let i = 0; i < cols; i++) {
        const ui = 52 + i * 110, rowH = (.35 + .65 * core) * (.35 + noise(i * .6 + side * 9, s / 420) * 1.0);
        if (i === 0 && r() < .13) { const U = side * 94; D.park(this, C, b, r, c + U * k, s - U * n, k, n, yaw); continue; }
        const parts = i < 3 ? 2 : 1, hw = 42 / parts;
        for (let a = 0; a < parts; a++) for (let d = 0; d < parts; d++) {
          if (r() < (i === 0 ? .06 : .1)) continue;
          const U = side * (ui + hw * (2 * a + 1)), ds = (d - (parts - 1) / 2) * 35, x = c + U * k + ds * n, S = s - U * n + ds * k;
          if (height(x, S) < 1.5) continue;
          const v = r(), hx = hw * (.72 + r() * .24), hs = (35 / parts) * (.75 + r() * .22), H = 16 + Math.pow(v, 2.1) * 300 * rowH + 45 * rowH * r(), sd = r();
          if (H > 70 && r() < .16) D.roundTower(C, b, r, x, S, Math.min(hx, hs), H, sd, i < 3); else this.building(C, b, r, x, S, hx, hs, H, yaw, sd, i < 3, i === 0 && a === 0 ? side : 0);
        }
      }
      yield;
    }
    // 가로등과 신호: 저공에서 속도감을 준다
    for (let q = 0; q < CHUNK; q += 32) for (const e of [-44, 44]) {
      const s = s0 + q, x = path(s) + e; if (height(x, s) < 3) continue;
      b.tube(x, 4, s, x, 14, s, .22, .14, STEEL, M.SOLID, 4); b.tube(x, 14, s, x - Math.sign(e) * 5, 14.8, s, .14, .1, STEEL, M.SOLID, 3); b.box(x - Math.sign(e) * 5, 14.6, s, .9, .15, .4, 0, [5, 3.4, 1.7], M.GLOW, 0, 1, true);
    }
  }
  building(C, b, r, x, s, hx, hs, H, yaw, sd, near, front) {
    const g = [.32 + r() * .2, .32 + r() * .16, .3 + r() * .16], y0 = 2, add = (y, h, a, d) => { b.box(x, y + h / 2, s, a, h / 2, d, yaw, g, M.FACADE, sd); if (near) C.col.push({ t: 'box', x, y: y + h / 2, s, hx: a, hy: h / 2, hs: d, yaw }); };
    let top = y0 + H;
    if (H > 120 && r() < .6) { const h1 = H * (.5 + r() * .2), h2 = H * .84; add(y0, h1, hx, hs); add(y0 + h1, h2 - h1, hx * .78, hs * .78); add(y0 + h2, H - h2, hx * .5, hs * .5); } else add(y0, H, hx, hs);
    if (!near) return; const st = b.p.length && H > 120; D.roofs(b, r, x, s, st ? hx * .5 : hx, st ? hs * .5 : hs, top, yaw, H, st ? 0 : front);
    b.box(x + hx * .2, top + 1.6, s, hx * .3, 1.6, hs * .3, yaw, CONC);
    if (H > 150) { b.tube(x, top, s, x, top + 24, s, .7, .15, STEEL, M.SOLID, 4); this.cap(C, x, top, s, x, top + 24, s, .6); b.box(x, top + 24, s, .8, .8, .8, 0, [7, .3, .2], M.BLINK); }
    else if (r() < .3) { const c = [[.4, 3.2, 4.6], [4.4, .5, 2.4], [4.2, 2.3, .4], [.6, 1.2, 5]][r() * 4 | 0], k = Math.cos(yaw), n = Math.sin(yaw), e = x > path(s) ? -1 : 1, X = x + e * (hx + .5) * k, S = s - e * (hx + .5) * n; b.box(X, y0 + H * .62, S, .4, Math.min(20, H * .25), hs * .32, yaw, c, M.GLOW, r()); }
  }
  skybridge(C, b, r, s, y) {
    const c = path(s), yaw = Math.atan(pathD(s)), k = Math.cos(yaw), n = Math.sin(yaw);
    for (const e of [-1, 1]) { const x = c + e * 70 * k, S = s - e * 70 * n, h = y + 45 + r() * 50; b.box(x, h / 2, S, 18, h / 2, 16, yaw, [.4, .42, .45], M.FACADE, r()); C.col.push({ t: 'box', x, y: h / 2, s: S, hx: 18, hy: h / 2, hs: 16, yaw }); }
    b.box(c, y, s, 54, 4.5, 6, yaw, [.4, .42, .45], M.FACADE, .77, 1, true); b.box(c, y - 4.8, s, 54, .4, 6.2, yaw, [.5, 3, 4.2], M.GLOW, 0, 1, true);
    C.col.push({ t: 'box', x: c, y, s, hx: 54, hy: 5.2, hs: 6.2, yaw }); this.gate(C, s, c - 52, c + 52, -5, y, '구름다리 밑 통과');
  }
  midTower(C, b, r, s, x) {
    const H = 110 + r() * 170, yaw = Math.atan(pathD(s)), a = 11 + r() * 4;
    b.box(x, H / 2, s, a, H / 2, a, yaw, [.36, .4, .46], M.FACADE, r(), .72); b.tube(x, H, s, x, H + 40, s, 1, .15, STEEL, M.SOLID, 5); b.box(x, H + 40, s, .9, .9, .9, 0, [7, .3, .2], M.BLINK);
    C.col.push({ t: 'box', x, y: H / 4, s, hx: a, hy: H / 4, hs: a, yaw }, { t: 'box', x, y: H * .75, s, hx: a * .86, hy: H / 4, hs: a * .86, yaw }); this.cap(C, x, H, s, x, H + 40, s, .8);
  }
  crane(C, b, r, s, e) {
    const c = path(s), x = c + e * 42, H = 95 + r() * 70, y = [.8, .42, .03], T = (ax, ay, as, bx, by, bs, w) => b.tube(ax, ay, as, bx, by, bs, w, w, y, M.SOLID, 4);
    for (let h = 4; h < H; h += 6) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { T(x + i * 1.6, h, s + j * 1.6, x + i * 1.6, h + 6, s + j * 1.6, .28); T(x + i * 1.6, h, s + j * 1.6, x - j * 1.6, h + 6, s + i * 1.6, .16); }
    const L = 88, X = q => x - e * q;
    for (let q = -24; q < L; q += 6) { T(X(q), H, s - 1.3, X(q + 6), H, s - 1.3, .25); T(X(q), H, s + 1.3, X(q + 6), H, s + 1.3, .25); T(X(q), H, s - 1.3, X(q + 3), H + 2.6, s, .15); T(X(q + 3), H + 2.6, s, X(q + 6), H, s + 1.3, .15); T(X(q), H + 2.6, s, X(q + 6), H + 2.6, s, .22); }
    T(x, H, s, x, H + 13, s, .5); T(x, H + 13, s, X(L * .7), H + 2, s, .13); T(x, H + 13, s, X(-22), H + 2, s, .13); b.box(X(-21), H - 2, s, 3, 2.6, 2, 0, CONC); b.box(X(L), H + 3, s, .8, .8, .8, 0, [7, .3, .2], M.BLINK);
    const hk = X(40 + r() * 30), hl = 30 + r() * 25; b.tube(hk, H, s, hk, H - hl, s, .12, .12, [.05, .05, .05], M.SOLID, 3); b.box(hk, H - hl - 1.6, s, 5, 1.6, 1.6, 0, RED);
    this.cap(C, X(-24), H + 1, s, X(L), H + 1, s, 1.9); C.col.push({ t: 'box', x, y: H / 2, s, hx: 1.9, hy: H / 2, hs: 1.9, yaw: 0 }, { t: 'box', x: hk, y: H - hl - 1.6, s, hx: 5, hy: 1.7, hs: 1.7, yaw: 0 }); this.cap(C, hk, H, s, hk, H - hl, s, .3);
    this.gate(C, s, c - 40, c + 40, -5, H, '크레인 밑 통과');
  }
  overpass(C, b, s, y) {
    const c = path(s), yaw = Math.atan(pathD(s)), k = Math.cos(yaw), n = Math.sin(yaw);
    for (const [d, h] of [[0, y], [46, y + 14]]) {
      const S = s + d * k, X = c + d * n; b.box(X, h, S, 300, 1.4, 8, yaw, CONC, M.SOLID, 0, 1, true); C.col.push({ t: 'box', x: X, y: h + .6, s: S, hx: 300, hy: 2.2, hs: 8.2, yaw });
      for (const e of [-8, 8]) b.box(X + e * n, h + 2, S + e * k, 300, .7, .25, yaw, [.5, .5, .48]);
      for (let q = -290; q < 290; q += 13) b.box(X + q * k + 3 * n, h + 2, S - q * n + 3 * k, 1.8, .5, .8, yaw, q % 2 ? [5, 4, 2.8] : [4, .3, .15], M.GLOW);
      for (const e of [-26, 26]) { const x = X + e * k, a = S - e * n; b.box(x, h / 2, a, 2.2, h / 2, 2.6, yaw, CONC); C.col.push({ t: 'box', x, y: h / 2, s: a, hx: 2.2, hy: h / 2, hs: 2.6, yaw }); }
    }
    this.gate(C, s, c - 50, c + 50, -5, y, '고가도로 밑 통과');
  }

  // ---- 판정 ----
  nearby(s0, s1, out = []) {
    out.length = 0;
    for (let k = Math.floor(s0 / CHUNK) - 1, e = Math.floor(s1 / CHUNK) + 1; k <= e; k++) { const c = this.chunks.get(k); if (c) for (const o of c.col) if (o.s1 > s0 && o.s0 < s1) out.push(o); }
    return out;
  }
  gatesBetween(a, b) {
    const o = [];
    for (let k = Math.floor(a / CHUNK) - 1, e = Math.floor(b / CHUNK) + 1; k <= e; k++) { const c = this.chunks.get(k); if (c) for (const g of c.gates) if (!g.done && g.s > a && g.s <= b) { g.done = true; o.push(g); } }
    return o;
  }
}
export { dist };
