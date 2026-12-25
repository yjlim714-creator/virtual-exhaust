// 장애물까지의 거리(부호 있는 거리장). 충돌과 '초근접' 판정이 같은 값을 쓴다.
const segD = (px, py, ps, ax, ay, as, bx, by, bs) => {
  const dx = bx - ax, dy = by - ay, ds = bs - as, L = dx * dx + dy * dy + ds * ds || 1;
  let t = ((px - ax) * dx + (py - ay) * dy + (ps - as) * ds) / L; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - ax - dx * t, py - ay - dy * t, ps - as - ds * t);
};
const boxD = (a, b, c) => Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0);
export function dist(c, x, y, s, time) {
  switch (c.t) {
    case 'box': {
      const dx = x - c.x, ds = s - c.s, k = Math.cos(c.yaw), n = Math.sin(c.yaw);
      return boxD(Math.abs(dx * k - ds * n) - c.hx, Math.abs(y - c.y) - c.hy, Math.abs(dx * n + ds * k) - c.hs);
    }
    case 'cyl': {
      const k = Math.min(1, Math.max(0, (y - c.y0) / (c.y1 - c.y0)));
      const a = Math.hypot(x - c.x, s - c.s) - (c.r0 + (c.r1 - c.r0) * k), b = Math.max(y - c.y1, c.y0 - y);
      return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0);
    }
    case 'cap': return segD(x, y, s, c.ax, c.ay, c.as, c.bx, c.by, c.bs) - c.r;
    case 'sph': return Math.hypot(x - c.x, (y - c.y) / c.e, s - c.s) - c.r;
    case 'pyr': {
      const a = Math.max(Math.abs(x - c.x), Math.abs(s - c.s)) - c.w * (1 - (y - c.y0) / c.h);
      return y > c.y0 + c.h ? Math.hypot(x - c.x, y - c.y0 - c.h, s - c.s) : a * 0.79;
    }
    case 'rotor': {
      let d = 1e9;
      for (let i = 0; i < 3; i++) {
        const a = c.ph + time * c.sp + i * 2.0944;
        d = Math.min(d, segD(x, y, s, c.x, c.y, c.s, c.x + Math.cos(a) * c.R, c.y + Math.sin(a) * c.R, c.s));
      }
      return d - 1.4;
    }
  }
  return 1e9;
}
export function finish(c) { // 진행 방향 범위를 미리 구해 둔다
  let a, b;
  if (c.t === 'box') { const e = Math.abs(Math.sin(c.yaw)) * c.hx + Math.abs(Math.cos(c.yaw)) * c.hs; a = c.s - e; b = c.s + e; }
  else if (c.t === 'cyl') { const r = Math.max(c.r0, c.r1); a = c.s - r; b = c.s + r; }
  else if (c.t === 'cap') { a = Math.min(c.as, c.bs) - c.r; b = Math.max(c.as, c.bs) + c.r; }
  else if (c.t === 'pyr') { a = c.s - c.w; b = c.s + c.w; }
  else if (c.t === 'rotor') { a = c.s - 2; b = c.s + 2; }
  else { a = c.s - c.r; b = c.s + c.r; }
  c.s0 = a; c.s1 = b; c.near = 1e9; c.done = false;
  return c;
}
