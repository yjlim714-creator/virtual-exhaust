import * as THREE from 'three';
import { noise } from './noise.js';
// 구간 하나의 장애물 전부를 메시 하나로 합치는 도구 (그리기 호출을 아끼기 위해)
export const M = { ROCK: 0, FACADE: 1, SOLID: 2, GLOW: 3, LEAF: 4, BLINK: 5, SAND: 6, FALL: 7, PANEL: 8 };
export class Builder {
  constructor(s0) { this.s0 = s0; this.p = []; this.n = []; this.c = []; this.a = []; this.i = []; }
  v(x, y, s, nx, ny, ns, c, m, U = 0, V = 0, seed = 0) {
    this.p.push(x, y, -(s - this.s0)); this.n.push(nx, ny, -ns); this.c.push(c[0], c[1], c[2]); this.a.push(m, U, V, seed);
    return this.p.length / 3 - 1;
  }
  // yaw 만큼 돌아간 상자. taper: 윗면 축소 비율
  box(x, y, s, hx, hy, hs, yaw, c, m = M.SOLID, seed = 0, taper = 1, bottom = false) {
    const k = Math.cos(yaw), n = Math.sin(yaw);
    const P = (a, b) => [x + a * k + b * n, s - a * n + b * k];
    const F = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    for (const [fx, fs] of F) {
      const e = fx ? hs : hx, tx = -fs, ts = fx, A = [];
      for (const [q, h] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const t = h > 0 ? taper : 1;
        const [X, S] = P((fx * hx + tx * hx * q) * t, (fs * hs + ts * hs * q) * t);
        A.push(this.v(X, y + h * hy, S, fx * k + fs * n, 0, -fx * n + fs * k, c, m, q * e, y + h * hy, seed));
      }
      this.i.push(A[0], A[2], A[1], A[0], A[3], A[2]);
    }
    for (const h of bottom ? [1, -1] : [1]) {
      const t = h > 0 ? taper : 1, A = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
        const [X, S] = P(a * hx * t, b * hs * t); return this.v(X, y + h * hy, S, 0, h, 0, c, m, a * hx, b * hs, seed);
      });
      h > 0 ? this.i.push(A[0], A[1], A[2], A[0], A[2], A[3]) : this.i.push(A[0], A[2], A[1], A[0], A[3], A[2]);
    }
  }
  // 두 점을 잇는 관
  tube(ax, ay, as, bx, by, bs, r0, r1, c, m = M.SOLID, seg = 6, cap = false) {
    const d = new THREE.Vector3(bx - ax, by - ay, bs - as), L = d.length(); d.normalize();
    const u = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const e = u.clone().cross(d).normalize(), f = d.clone().cross(e), A = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg * Math.PI * 2, C = Math.cos(t), S = Math.sin(t), nx = e.x * C + f.x * S, ny = e.y * C + f.y * S, ns = e.z * C + f.z * S;
      A.push(this.v(ax + nx * r0, ay + ny * r0, as + ns * r0, nx, ny, ns, c, m, t, 0), this.v(bx + nx * r1, by + ny * r1, bs + ns * r1, nx, ny, ns, c, m, t, L));
    }
    for (let i = 0; i < seg; i++) { const a = A[i * 2], b = A[i * 2 + 1], g = A[i * 2 + 2], h = A[i * 2 + 3]; this.i.push(a, g, b, b, g, h); }
    if (cap) { const q = this.v(bx, by, bs, d.x, d.y, d.z, c, m); for (let i = 0; i < seg; i++) this.i.push(A[i * 2 + 1], A[i * 2 + 3], q); }
  }
  // 점 격자로 만든 곡면. fn(i,j) -> [x,y,s]. 노멀은 격자에서 계산
  grid(nu, nv, fn, c, m, flip = false) {
    const base = this.p.length / 3, Q = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) Q.push(fn(i, j));
    const at = (i, j) => Q[j * (nu + 1) + i], closed = Math.hypot(at(0, 1)[0] - at(nu, 1)[0], at(0, 1)[1] - at(nu, 1)[1], at(0, 1)[2] - at(nu, 1)[2]) < 0.01;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = at(i ? i - 1 : closed ? nu - 1 : 0, j), b = at(i < nu ? i + 1 : closed ? 1 : nu, j), d = at(i, Math.max(0, j - 1)), e = at(i, Math.min(nv, j + 1));
      const ax = b[0] - a[0], ay = b[1] - a[1], as = b[2] - a[2], bx = e[0] - d[0], by = e[1] - d[1], bs = e[2] - d[2];
      let x = ay * bs - as * by, y = as * bx - ax * bs, s = ax * by - ay * bx; const l = (Math.hypot(x, y, s) || 1) * (flip ? -1 : 1);
      const p = at(i, j); this.v(p[0], p[1], p[2], x / l, y / l, s / l, typeof c === 'function' ? c(i, j) : c, m, i / nu, j / nv);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1;
      flip ? this.i.push(a, b, d, b, e, d) : this.i.push(a, d, b, b, d, e);
    }
  }
  rock(x, s, y0, y1, r0, r1, c, m, seed, seg = 26, rings = 30) {
    this.grid(seg, rings, (i, j) => {
      const a = (i % seg) / seg * Math.PI * 2, t = j / rings, y = y0 + (y1 - y0) * Math.min(1, t * 1.06);
      let r = (r0 + (r1 - r0) * Math.pow(t, 0.7)) * (0.82 + 0.42 * noise(Math.cos(a) * 1.7 + seed, Math.sin(a) * 1.7 + t * 5 + seed) + 0.2 * noise(Math.cos(a) * 5 + seed, Math.sin(a) * 5 + t * 17) + 0.06 * Math.sin(t * 40 + seed) - 0.08);
      if (j === rings) r = 0.01;
      return [x + Math.cos(a) * r, y, s + Math.sin(a) * r];
    }, c, m, true);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(new Float32Array(this.a), 4));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i), 1));
    g.computeBoundingSphere();
    return g;
  }
}
