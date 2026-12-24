// 실사 단계부터 쓰는 정밀 차량. 차체를 하나의 곡면으로 만들고 유리·틈·램프를 그 곡면 위에 얹는다.
import * as T from './three.module.min.js';
import { M } from './world.js';
const cr = (a, b, d, e, t) => .5 * (2*b + (d - a)*t + (2*a - 5*b + 4*d - e)*t*t + (3*b - a - 3*d + e)*t*t*t);
const hex = c => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
const K0 = 0x0d0d10, DK = 0x17181b;

class Surf { // st: [z, ...값], sec(값) → 위 가운데에서 아래로 내려가는 점들
  constructor(st, sec) { this.st = st; this.sec = sec; this.z0 = st[0][0]; this.z1 = st.at(-1)[0]; this.memo = new Map(); }
  cut(z) { // z에서 자른 단면. 같은 z를 여러 번 물으므로 기억해 둔다
    const hit = this.memo.get(z); if (hit) return hit; const S = this.st, n = S.length; let k = 0; while (k < n - 2 && z > S[k + 1][0]) k++; const t = (z - S[k][0]) / (S[k + 1][0] - S[k][0]);
    const f = q => { const p = S[k][q], r = S[k+1][q], h = S[k+1][0] - S[k][0], m0 = k ? (r - S[k-1][q]) / (S[k+1][0] - S[k-1][0]) * h : r - p, m1 = k < n - 2 ? (S[k+2][q] - p) / (S[k+2][0] - S[k][0]) * h : r - p, t2 = t*t, t3 = t2*t; return (2*t3 - 3*t2 + 1)*p + (t3 - 2*t2 + t)*m0 + (3*t2 - 2*t3)*r + (t3 - t2)*m1; };
    const P = this.sec(S[0].slice(1).map((_, q) => f(q + 1))); if (this.memo.size > 4000) this.memo.clear(); this.memo.set(z, P); return P;
  }
  at(z, u) {
    z = Math.min(this.z1, Math.max(this.z0, z)); const P = this.cut(z), s = Math.sign(u) || 1, a = Math.min(Math.abs(u), P.length - 1.0001), j = a | 0, w = a - j, g = i => i < 0 ? [-P[-i][0], P[-i][1]] : i >= P.length ? [-P[2*P.length - 2 - i][0], P[2*P.length - 2 - i][1]] : P[i];
    return [s * cr(g(j-1)[0], g(j)[0], g(j+1)[0], g(j+2)[0], w), cr(g(j-1)[1], g(j)[1], g(j+1)[1], g(j+2)[1], w), z];
  }
  nor(z, u) { const e = .012, a = this.at(z - e, u), b = this.at(z + e, u), c = this.at(z, u - e), d = this.at(z, u + e); const n = new T.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]).cross(new T.Vector3(d[0]-c[0], d[1]-c[1], 0)).normalize(); if (!isFinite(n.x) || n.lengthSq() < .5) n.set(0, 1, 0); const p = this.at(z, u), m = this.at(z, 0)[1] * .5 + this.at(z, 99)[1] * .5; if (n.x * p[0] + n.y * (p[1] - m) < 0) n.negate(); return n.toArray(); }
}
// 네 귀퉁이 (z,u)로 잡은 조각을 곡면에서 off만큼 띄워 붙인다. both면 좌우 대칭
function patch(g, S, c, nz, nu, off, col, m, both = true, uvm = false) {
  col = hex(col); for (const sd of both ? [1, -1] : [1]) { const id = [];
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= nu; j++) { const a = i / nz, b = j / nu, w = [(1-a)*(1-b), a*(1-b), a*b, (1-a)*b], z = c.reduce((s, p, k) => s + p[0]*w[k], 0), u = c.reduce((s, p, k) => s + p[1]*w[k], 0) * sd, p = S.at(z, u), n = S.nor(z, u); id.push(g.v(p.map((v, k) => v + n[k]*off), n, col, m, uvm ? [p[0], z] : [0, 0])); }
    for (let i = 0; i < nz; i++) for (let j = 0; j < nu; j++) { const k = i*(nu+1) + j; g.i.push(id[k], id[k+1], id[k+nu+2], id[k], id[k+nu+2], id[k+nu+1]); } }
}
// 곡면 위의 가는 줄 (문틈, 고무 몰딩)
function line(g, S, a, b, w, col, m = M.rubber, off = .0025, n = 16) { const dz = Math.abs(a[0] - b[0]) < 1e-3, y = u => 1, h = w / 2, k = dz ? [[a[0]-h,a[1]],[a[0]+h,a[1]],[b[0]+h,b[1]],[b[0]-h,b[1]]] : [[a[0],a[1]-w*4],[b[0],b[1]-w*4],[b[0],b[1]+w*4],[a[0],a[1]+w*4]]; patch(g, S, k, dz ? 1 : n, dz ? n : 1, off, col, m); }
function skin(g, S, nz, nu, max, col, m, holes = [], skip = null, caps = true) { // holes: [z, y, r] 바퀴집
  col = hex(col); const id = [], ins = []; const zs = Array.from({ length: nz + 1 }, (_, i) => { const t = i / nz, e = .5 - .5 * Math.cos(t * Math.PI); return S.z0 + (S.z1 - S.z0) * (t * .55 + e * .45); });
  for (const z of zs) for (let j = 0; j <= nu * 2; j++) { const u = (j - nu) / nu * max; let p = S.at(z, u), n = S.nor(z, u), q = false;
      if (Math.abs(u) > 2.6) for (const [hz, hy, r] of holes) { const a = p[2] - hz, b = p[1] - hy, d = Math.hypot(a, b); if (d < r && Math.abs(p[0]) > .45) { q = true; const s = r / (d || 1e-3); p = b < 0 ? [p[0], p[1], hz + (Math.sign(a) || 1) * Math.sqrt(r*r - b*b)] : [p[0], hy + b * s, hz + a * s]; } }
      id.push(g.v(p, n, col, m)); ins.push(q); }
  const W = nu * 2 + 1; for (let i = 0; i < nz; i++) for (let j = 0; j < W - 1; j++) { const a = i*W + j, k = [a, a+1, a+W+1, a+W]; if (k.every(v => ins[v])) continue; if (skip) { const u = (j + .5 - nu) / nu * max, z = (zs[i] + zs[i+1]) / 2; if (skip(z, Math.abs(u))) continue; } g.i.push(id[k[0]], id[k[1]], id[k[2]], id[k[0]], id[k[2]], id[k[3]]); }
  if (caps) for (const [z, s] of [[S.z0, -1], [S.z1, 1]].slice(0, caps === 1 ? 1 : 2)) { const t = S.at(z, 0), b = S.at(z, 99), o = g.v([0, (t[1] + b[1]) / 2, z + s * .012], [0, 0, s], col, m), e = []; for (let j = 0; j <= nu * 2; j++) { const u = (j - nu) / nu * max, p = S.at(z, u), n = S.nor(z, u); e.push(g.v(p, new T.Vector3(...n).multiplyScalar(.35).add(new T.Vector3(0, 0, s)).normalize().toArray(), col, m)); } for (let j = 0; j < nu * 2; j++) g.i.push(o, e[j], e[j+1]); }
}
// 회전체. prof: [반지름, 축방향 위치, 색, 재질]. ax 0 = x축, 2 = z축
function lathe(g, x, y, z, ax, prof, seg = 40, sg = 1, uv = false) {
  for (let k = 0; k < prof.length - 1; k++) { const [r0, l0, c0, m0] = prof[k], [r1, l1] = prof[k+1], c = hex(c0), dl = l1 - l0, dr = r1 - r0, L = Math.hypot(dl, dr) || 1, nr = dl / L, nl = -dr / L, ring = [];
    for (let j = 0; j <= seg; j++) { const a = j / seg * 6.28319, C = Math.cos(a), s = Math.sin(a), P = (r, l) => ax === 0 ? [x + sg*l, y + C*r, z + s*r] : [x + C*r, y + s*r, z + sg*l], N = ax === 0 ? [sg*nl, C*nr, s*nr] : [C*nr, s*nr, sg*nl]; const q = r => uv ? [.5 + C*r/uv*.5, .5 + s*r/uv*.5] : [0, 0]; ring.push(g.v(P(r0, l0), N, c, m0, q(r0)), g.v(P(r1, l1), N, c, m0, q(r1))); }
    for (let j = 0; j < seg; j++) { const a = j * 2; g.i.push(ring[a], ring[a+1], ring[a+3], ring[a], ring[a+3], ring[a+2]); } }
}
function extrude(g, prof, x0, x1, col, m, smooth = true) { // prof: [z, y] 닫힌 단면을 x 방향으로
  col = hex(col); const n = prof.length, cz = prof.reduce((a, p) => a + p[0], 0) / n, cy = prof.reduce((a, p) => a + p[1], 0) / n; const en = k => { const a = prof[k], b = prof[(k+1) % n]; let v = [b[1]-a[1], -(b[0]-a[0])]; const L = Math.hypot(...v) || 1; v = v.map(q => q / L); if (v[0] * ((a[0]+b[0])/2 - cz) + v[1] * ((a[1]+b[1])/2 - cy) < 0) v = v.map(q => -q); return v; }, E = prof.map((_, k) => en(k));
  const vn = k => { const a = E[(k + n - 1) % n], b = E[k]; return a[0]*b[0] + a[1]*b[1] > .5 ? [a[0]+b[0], a[1]+b[1]] : null; };
  for (let k = 0; k < n; k++) { const a = prof[k], b = prof[(k+1) % n], na = smooth && vn(k) || E[k], nb = smooth && vn((k+1) % n) || E[k], N = v => { const L = Math.hypot(...v); return [0, v[1]/L, v[0]/L]; }; const q = [g.v([x0,a[1],a[0]],N(na),col,m), g.v([x1,a[1],a[0]],N(na),col,m), g.v([x1,b[1],b[0]],N(nb),col,m), g.v([x0,b[1],b[0]],N(nb),col,m)]; g.i.push(q[0],q[1],q[2],q[0],q[2],q[3]); }
  for (const [x, s] of [[x0, -1], [x1, 1]]) { const S = s * Math.sign(x1 - x0), o = g.v([x,cy,cz],[S,0,0],col,m), e = prof.map(p => g.v([x,p[1],p[0]],[S,0,0],col,m)); e.forEach((v, k) => g.i.push(o, v, e[(k+1) % n])); }
}
function wheel(g, s, x, z, r, w, star) { // 타이어 옆면 곡률, 깊은 림, 살, 디스크, 캘리퍼
  const T0 = 0x141416, R0 = star ? 0xb9bdc3 : 0x9ea3aa, h = w / 2, rr = r * .70;
  lathe(g, s*x, r, z, 0, [[rr,-h,T0,9],[r*.93,-h,T0,9],[r*.985,-h*.86,T0,9],[r,-h*.6,T0,9],[r,h*.6,T0,9],[r*.985,h*.84,T0,9],[r*.93,h*1.0,T0,9],[r*.82,h*1.04,0x1b1b1e,9],[rr*1.02,h*.94,T0,9],[rr,h*.96,R0,12],[rr*.955,h*.98,R0,12],[rr*.93,h*.86,R0,12],[rr*.90,h*.05,0x55585d,12],[rr*.88,-h*.4,0x2a2b2e,0],[.02,-h*.42,0,0]], 52, s);
  for (const q of [-.55,-.2,.2,.55]) lathe(g, s*x, r, z, 0, [[r+.0015,h*q-.006,0x050506,9],[r+.0015,h*q+.006,0x050506,9]], 52, s);
  lathe(g, s*x, r, z, 0, [[rr*.80,h*.10,0x8b8f95,12],[rr*.42,h*.10,0x3a3c40,0],[rr*.41,h*.2,0x3a3c40,0],[.02,h*.2,0,0]], 44, s); g.box(s*(x+h*.14),r+rr*.28,z-rr*.56,.05,rr*.62,rr*.30,star?0x2a2b2e:0x8c1a1a,1);
  const N = star ? 5 : 10; for (let k = 0; k < N; k++) for (const q of star ? [-.17,.17] : [0]) { const a = k / N * 6.28319 + .3, c = (t, e, l) => [s*(x + l), r + Math.cos(a + e) * t, z + Math.sin(a + e) * t]; g.beam(c(rr*.12, q*3, h*.72), c(rr*.93, q*1.1, h*.86), star ? rr*.17 : rr*.13, R0, 12); if (star) g.beam(c(rr*.2, 0, h*.72), c(rr*.93, 0, h*.84), rr*.2, R0, 12); }
  lathe(g, s*x, r, z, 0, [[rr*.24,h*.5,R0,12],[rr*.22,h*.84,R0,12],[rr*.13,h*.90,0x6d7178,12],[rr*.11,h*1.02,0x6d7178,12],[.005,h*1.03,0x33363a,12]], 24, s);
}
function lip(g, S, hz, hy, r, col, w = .022) { // 바퀴집 테두리와 안쪽
  for (const s of [-1, 1]) { const P = a => { const y = hy + Math.sin(a) * r, z = hz + Math.cos(a) * r; let bx = .5; for (let u = 3; u <= 7; u += .1) { const p = S.at(z, u); if (Math.abs(p[1] - y) < .05) bx = Math.max(bx, p[0]); } return bx; }; const id = [], N = 40, c = hex(col), k = hex(0x08080a);
    for (let j = 0; j <= N; j++) { const a = -.45 + j / N * (Math.PI + .9), x = P(a), q = (rr, dx, n, cc, m) => g.v([s*(x+dx), hy + Math.sin(a)*rr, hz + Math.cos(a)*rr], n, cc, m), o = [s*.5, Math.sin(a)*.85, Math.cos(a)*.85]; id.push([q(r+w,-.004,o,c,1), q(r+w*.4,.010,[s,0,0],c,1), q(r,.002,[s*.5,-Math.sin(a),-Math.cos(a)],c,1), q(r-.002,-.02,[0,-Math.sin(a),-Math.cos(a)],k,9), q(r-.002,-.42,[0,-Math.sin(a),-Math.cos(a)],k,9)]); }
    for (let j = 0; j < N; j++) for (let i = 0; i < 4; i++) { const a = id[j], b = id[j+1]; g.i.push(a[i], b[i], b[i+1], a[i], b[i+1], a[i+1]); } }
}
function lamp(g, x, y, z, r, amber) { // 원형 램프: 검은 테, 크롬 링, 요철 렌즈. 바깥쪽은 주황 방향지시등
  const L = amber ? 0xf07a10 : 0xb00a10; lathe(g, x, y, z, 2, [[r*1.16,-.10,DK,9],[r*1.16,.010,DK,9],[r*1.06,.016,0x2b2c30,9],[r*1.03,-.012,0xc9ccd2,12],[r*.99,-.014,0xc9ccd2,12]], 44);
  lathe(g, x, y, z, 2, [[r,-.012,L,14],[r*.93,.012,L,14],[r*.72,.026,L,14],[r*.40,.034,L,14],[.002,.037,L,14]], 44, 1, r);
}
const body9 = ([wB,wS,yB,yS,yT,wT]) => [[0,yT],[wT*.6,yT-.002],[wT,yT+(yS-yT)*.45],[wS-.075,yS],[wS-.012,yS-.085],[wS,(yS+yB)*.5+.03],[wB+.03,yB+.12],[wB-.03,yB+.01],[0,yB]];
const cabin5 = ([wb,yb,wt,yt]) => [[0,yt],[wt*.66,yt-.006],[wt,yt-.034],[(wb+wt)*.5+.022,(yb+yt)*.5-.012],[wb,yb]];

// 레퍼런스: F40 컴페티치오네 뒷모습. 6단계(HD·애니)는 차체와 큰 부품, 7단계는 틈·휠·램프, 8단계는 엔진룸·철망, 9단계는 리벳·카본·배선까지
export function realF40(g) {
  g.seed = 255; const C = 0xd6141c, Z = [-1.32, 1.22], CB = 0x1a1b1e;
  const B = new Surf([[-2.19,.55,.66,.24,.36,.39,.42],[-2.13,.72,.80,.18,.41,.45,.5],[-1.95,.83,.895,.14,.475,.52,.56],[-1.65,.865,.945,.13,.60,.585,.56],[-1.32,.87,.968,.13,.705,.64,.54],[-1.0,.87,.962,.13,.735,.70,.56],[-.7,.885,.948,.12,.745,.745,.62],[-.2,.895,.945,.12,.765,.77,.66],[.4,.90,.955,.12,.795,.80,.66],[.8,.91,.985,.12,.855,.835,.66],[1.22,.925,1.01,.13,.905,.86,.68],[1.6,.925,1.008,.16,.912,.865,.70],[1.95,.92,.995,.20,.90,.862,.72],[2.10,.91,.985,.24,.885,.855,.74],[2.15,.90,.972,.26,.868,.845,.74]], body9);
  const H = new Surf([[-.88,.70,.71,.60,.722],[-.70,.72,.73,.60,.80],[-.40,.735,.745,.585,.962],[-.12,.74,.755,.565,1.072],[.15,.745,.765,.555,1.116],[.42,.745,.775,.55,1.122],[.65,.74,.79,.545,1.10],[1.0,.735,.80,.55,1.02],[1.4,.72,.82,.56,.94],[1.72,.70,.835,.56,.878],[1.86,.68,.835,.55,.852]], cabin5);
  const holes = [[Z[0],.325,.372],[Z[1],.345,.40]], win = (z, u, k = 1) => { const d = (z - 1.12) / (.55 * k); return Math.abs(d) ** (d < 0 ? 5 : 2.5) + Math.abs(u / (1.74 * k)) ** 3.2 < 1; };
  g.at(6,6); skin(g, B, 56, 22, 7.9, C, M.paint, holes, null, 1); skin(g, H, 36, 14, 3.98, C, M.paint, [], (z, u) => win(z, u), false);
  g.at(7); skin(g, B, 130, 48, 7.9, C, M.paint, holes, null, 1); skin(g, H, 100, 36, 3.98, C, M.paint, [], (z, u) => win(z, u), false);
  g.at(6); for (const h of holes) lip(g, B, ...h, C); for (const s of [-1, 1]) { wheel(g, s, .835, Z[0], .325, .245, true); wheel(g, s, .82, Z[1], .34, .345, true); }
  // 유리
  patch(g, H, [[-.80,-1.98],[-.80,1.98],[-.10,1.90],[-.10,-1.90]], 24, 14, .004, 0x0a0c10, M.glass, false); patch(g, H, [[-.52,3.72],[-.10,2.35],[.36,2.35],[.40,3.72]], 14, 14, .004, 0x0a0c10, M.glass);
  patch(g, H, [[.47,3.65],[.45,2.4],[.80,2.45],[.98,3.55]], 10, 10, .003, K0, M.rubber); for (let k = 0; k < 5; k++) patch(g, H, [[.49+k*.095,3.6],[.47+k*.075,2.45],[.51+k*.075,2.45],[.55+k*.095,3.6]], 2, 8, .016, C, M.paint);
  g.at(7); for (const [a, b] of [[[-.56,3.82],[-.12,2.22]],[[-.12,2.22],[.38,2.22]],[[.42,2.22],[.42,3.82]],[[-.56,3.86],[.42,3.86]]]) { const h = .016; patch(g, H, a[1] === b[1] ? [[a[0],a[1]-.05],[b[0],b[1]-.05],[b[0],b[1]+.05],[a[0],a[1]+.05]] : [[a[0]-h,a[1]],[a[0]+h,a[1]],[b[0]+h,b[1]],[b[0]-h,b[1]]], 8, 8, .005, K0, M.rubber); }
  // 엔진 덮개: 검은 테두리와 위쪽 루버, 그 아래는 투명 판(253번 = 유리 밑이라는 표시)
  g.at(6); { const N = 96, id = [], c = hex(0x101114), q = (k, th) => { const Cs = Math.cos(th), Sn = Math.sin(th), nz = Cs < 0 ? 5 : 2.5; let r = 1.6; for (let i = 0; i < 24; i++) { const z = 1.12 + Cs * r * .55, u = Sn * r * 1.74; r += win(z, u) ? .8 / 2 ** (i + 1) : -.8 / 2 ** (i + 1); } return [1.12 + Cs * r * .55 * k, Sn * r * 1.74 * k]; };
    for (let j = 0; j <= N; j++) { const th = j / N * 6.28319; for (const [k, off] of [[.955,.001],[.975,.010],[1.035,.010],[1.05,.001]]) { const [z, u] = q(k, th); const p = H.at(z, u), n = H.nor(z, u); id.push(g.v(p.map((v, i) => v + n[i] * off), n, c, M.rubber)); } } for (let j = 0; j < N; j++) for (let i = 0; i < 3; i++) { const a = j*4+i; g.i.push(id[a], id[a+1], id[a+5], id[a], id[a+5], id[a+4]); } }
  for (let k = 0; k < 5; k++) { const z = .615 + k*.082, w = 1.62, id = [], c = hex(0x0c0e12); for (let j = 0; j <= 20; j++) { const u = (j/10 - 1) * w, a = H.at(z, u), b = H.at(z + .062, u), n = H.nor(z, u); n[2] = .10; id.push(g.v([a[0],a[1]+.012,a[2]], n, c, M.glass), g.v([b[0],b[1]+.016,b[2]], n, c, M.glass)); } for (let j = 0; j < 20; j++) g.i.push(id[j*2],id[j*2+1],id[j*2+3],id[j*2],id[j*2+3],id[j*2+2]); }
  g.at(6,7); patch(g, H, [[1.0,-1.60],[1.0,1.60],[1.60,1.05],[1.60,-1.05]], 10, 14, -.01, 0x0a0c10, M.glass, false); g.at(6); g.box(0,.70,1.14,1.30,.03,1.12,0x08080a,M.rubber);
  g.at(8); g.seed = 253; { const AL = 0xb9bdc2, DA = 0x3b3e43; for (const s of [-1,1]) { g.box(s*.60,.80,1.14,.03,.2,1.1,0x101012,M.rubber); g.loft([[.92,.10,.775,.87],[.98,.13,.765,.885],[1.36,.13,.765,.875],[1.42,.10,.775,.86]], AL, M.chrome, 20, 4, 4); for (let k = g.p.length - 3, n = 0; k >= 0 && Math.abs(g.p[k]) < .2 && g.p[k+1] < .9 && g.p[k+1] > .76 && n < 5000; k -= 3, n++) g.p[k] += s * .20;
      for (let k = 0; k < 7; k++) g.box(s*.20,.888-k*.0015,1.0+k*.055,.20,.010,.014,DA,M.matte); g.box(s*.45,.80,1.06,.17,.12,.34,AL,M.chrome); for (let k=0;k<12;k++) g.box(s*.45,.866,.91+k*.027,.165,.012,.008,0x5a5e64,M.chrome); lathe(g,s*.40,.80,1.50,2,[[.05,-.10,AL,12],[.105,-.07,AL,12],[.115,.0,AL,12],[.105,.07,AL,12],[.06,.09,DA,12],[.01,.09,0x18181a,0]],28); g.beam([s*.45,.85,1.22],[s*.40,.87,1.42],.07,0x222327,M.rubber); g.beam([s*.33,.86,1.30],[s*.14,.86,1.50],.055,AL,M.chrome); g.beam([s*.10,.83,1.42],[s*.10,.83,1.62],.05,0x9c7a5a,M.chrome); g.box(s*.17,.83,.86,.22,.06,.10,0x8c1218,M.paint); }
    g.box(0,.86,1.18,.05,.05,.62,DA,M.chrome); g.beam([-.62,.89,1.46],[.62,.89,1.46],.028,0xd0d4d8,M.chrome); g.beam([-.60,.87,.93],[.60,.87,.93],.026,0x9a1016,M.paint); }
  g.at(9); for (let k = 0; k < 6; k++) { const s = k % 2 ? 1 : -1, c = [0x18191c,0xb01a20,0x2a4f9a][k >> 1]; for (let j = 0; j < 6; j++) { const f = t => [s*(.08+.42*t), .90+.02*Math.sin(t*5+k), 1.02+k*.07+.12*Math.sin(t*4+k)]; g.beam(f(j/6), f((j+1)/6), .011, c, M.rubber); } } for (const s of [-1,1]) for (let k=0;k<4;k++) lathe(g, s*.20, .885, 1.02+k*.10, 2, [[.012,-.004,0xd0d4d8,12],[.012,.004,0xd0d4d8,12],[.001,.004,0xd0d4d8,12]], 8);
  g.seed = 255; g.at(9); patch(g, H, [[.97,-.012],[.97,.012],[1.66,.012],[1.66,-.012]], 10, 1, .003, 0x8a8f96, M.chrome, false);
  // 문틈, 몰딩, 덕트
  g.at(7); for (const z of [-.60, .47]) line(g, B, [z,2.9], [z,6.3], .009, 0x1a0305); line(g, B, [-.60,6.3], [.47,6.3], .008, 0x1a0305); line(g, B, [-.92,0], [-.92,3.4], .008, 0x1a0305); line(g, B, [.62,2.9], [.62,4.9], .008, 0x1a0305);
  line(g, B, [-.93,5.15], [.80,5.15], .013, K0, M.rubber, .004, 40); g.at(6); patch(g, B, [[.50,5.05],[.80,4.35],[.80,5.95],[.56,5.75]], 10, 10, .003, 0x050506, M.rubber); g.at(7); patch(g, B, [[.485,5.0],[.52,4.95],[.58,5.8],[.545,5.85]], 2, 8, .014, C, M.paint); patch(g, B, [[-.40,5.45],[.02,5.25],[.02,5.9],[-.40,5.52]], 10, 4, .003, 0x050506, M.rubber);
  patch(g, B, [[-1.62,1.55],[-1.40,1.35],[-1.40,2.0],[-1.62,1.62]], 6, 6, .003, 0x050506, M.rubber); for (let k = 0; k < 6; k++) patch(g, B, [[-1.42+k*.05,3.02],[-1.42+k*.05,3.55],[-1.395+k*.05,3.55],[-1.395+k*.05,3.02]], 1, 6, .003, 0x080809, M.rubber);
  for (let k = 0; k < 6; k++) patch(g, B, [[1.70+k*.045,4.0],[1.70+k*.045,5.1],[1.722+k*.045,5.1],[1.722+k*.045,4.0]], 1, 8, .003, 0x060607, M.rubber); // 뒤 펜더 세로 슬롯
  g.at(6); for (let k = 0; k < 3; k++) patch(g, B, [[1.885+k*.052,.70-k*.03],[1.885+k*.052,2.35],[1.907+k*.052,2.35],[1.907+k*.052,.70-k*.03]], 1, 14, .003, 0x050506, M.rubber); g.at(7); for (let k = 0; k < 3; k++) patch(g, B, [[1.878+k*.052,.68-k*.03],[1.878+k*.052,2.38],[1.886+k*.052,2.38],[1.886+k*.052,.68-k*.03]], 1, 14, .009, C, M.paint);
  g.at(7); line(g, B, [1.80,0], [1.80,3.6], .006, 0x1a0305);
  // 사이드미러
  g.at(6); for (const s of [-1,1]) { g.beam([s*.78,.80,-.58],[s*.95,.90,-.60],.034,K0,M.rubber); const k0 = g.p.length; g.loft([[-.74,.035,.90,.94],[-.69,.075,.875,.968],[-.60,.098,.865,.978],[-.555,.095,.868,.974]], CB, M.paint, 22, 5, 3); for (let k = k0; k < g.p.length; k += 3) g.p[k] += s*1.03; g.box(s*1.03,.921,-.552,.165,.086,.004,0xb8c2cc,M.chrome); }
  // 앞
  g.box(0,.27,-2.185,1.0,.10,.03,0x050506,M.rubber); for (const s of [-1,1]) { g.box(s*.62,.34,-2.13,.24,.07,.05,0xfdf6e6,M.head); patch(g,B,[[-1.98,2.1],[-1.72,2.1],[-1.72,3.1],[-1.98,3.1]],6,6,.004,0xc9d2da,M.glass); }
  // 뒷판: 차체 윤곽에서 둥근 사각 구멍까지 잇고, 구멍 안쪽으로 벽을 판다
  { const N = 160, c = hex(C), k = hex(0x0a0a0b), cy = .672, id = [], out = []; for (let j = 0; j <= 400; j++) { const u = -8 + j / 25, p = B.at(2.15, Math.max(-7.99, Math.min(7.99, u))); out.push([Math.atan2(p[1] - cy, p[0]), p[0], p[1]]); } const outer = a => { let b = out[0], m = 9; for (const o of out) { const d = Math.abs(Math.atan2(Math.sin(o[0] - a), Math.cos(o[0] - a))); if (d < m) { m = d; b = o; } } return [b[1], b[2]]; };
    const inner = (a, gx = 0) => { const W = .865 + gx, Hh = .125 + gx, n = 7, x = Math.cos(a), y = Math.sin(a), r = 1 / ((Math.abs(x) / W) ** n + (Math.abs(y) / Hh) ** n) ** (1 / n); return [x * r, cy + y * r]; };
    for (let j = 0; j <= N; j++) { const q = j / N * 6.28319, a = Math.atan2(Math.sin(q) * .16, Math.cos(q)), o = outer(a), m = inner(a, .022), i = inner(a), e = [Math.cos(q) * .55, Math.sin(q) * .55]; const nn = (x, y, z) => { const L = Math.hypot(x, y, z); return [x/L, y/L, z/L]; };
      id.push([g.v([o[0], o[1], 2.15], nn(e[0]*1.6, e[1]*1.6, 1), c, M.paint), g.v([o[0]*.975, cy + (o[1]-cy)*.955, 2.172], nn(e[0]*.5, e[1]*.5, 1), c, M.paint), g.v([m[0], m[1], 2.178], [0, 0, 1], c, M.paint), g.v([i[0], i[1], 2.166], nn(-e[0], -e[1], .8), c, M.paint), g.v([i[0], i[1], 2.155], nn(-e[0], -e[1], .1), k, M.rubber), g.v([i[0], i[1], 1.86], nn(-e[0], -e[1], .1), k, M.rubber)]); }
    for (let j = 0; j < N; j++) for (let i = 0; i < 5; i++) { if (i === 3) continue; const a = id[j], b = id[j+1]; g.i.push(a[i], b[i], b[i+1], a[i], b[i+1], a[i+1]); } for (let j = 0; j < N; j++) { const a = id[j], b = id[j+1]; g.i.push(a[3], b[3], b[4], a[3], b[4], a[4]); }
    g.at(6,7); g.box(0,.672,2.10,1.74,.26,.01,0x0c0c0e,M.rubber); g.at(8); g.box(0,.672,1.86,1.74,.27,.01,0x060607,M.rubber); // 안쪽 벽
    // 변속기와 배관
    g.box(0,.65,1.93,.26,.20,.14,0x6c7076,M.chrome); g.box(0,.65,2.005,.20,.15,.02,0x83878d,M.chrome); for (const s of [-1,1]) { for (let j=0;j<4;j++) lathe(g,s*(j%2?.09:.05),.585+j*.043,2.012,2,[[.011,0,0xc8ccd0,12],[.011,.012,0xc8ccd0,12],[.001,.012,0xc8ccd0,12]],8); g.beam([s*.14,.60,1.95],[s*.42,.56,1.98],.05,0xa58a6c,M.chrome); g.beam([s*.42,.56,1.98],[s*.44,.76,1.95],.05,0xa58a6c,M.chrome); lathe(g,s*.30,.70,1.93,2,[[.075,-.05,0x8f949a,12],[.085,0,0xa9adb2,12],[.075,.05,0x8f949a,12],[.03,.055,0x2a2b2e,12],[.001,.055,0x111111,0]],24); g.beam([s*.10,.77,1.96],[s*.62,.62,1.97],.016,0xc4c8cc,M.chrome); g.beam([s*.12,.56,1.99],[s*.60,.75,1.93],.014,0x26272a,M.rubber); g.box(s*.62,.66,1.92,.16,.16,.08,0x33363a,M.chrome); }
    g.at(8); g.quad([-.86,.55,2.115],[.86,.55,2.115],[.86,.795,2.115],[-.86,.795,2.115],[0,0,1],hex(0x0a0a0b),M.mesh,[[0,0],[1.72,0],[1.72,.245],[0,.245]]);
    g.at(6); extrude(g, [[2.09,.545],[2.172,.545],[2.176,.56],[2.176,.785],[2.172,.80],[2.09,.80]], -.017, .017, C, M.paint); }
  for (const s of [-1,1]) for (const [x, i] of [[.735,1],[.525,0]]) lamp(g, s*x, .672, 2.150, .088, i);
  // 범퍼: 양쪽은 내려오고 가운데는 파였다가 배기구 자리만 다시 내려온다
  { const c = hex(C), X = 150, Y = 14, W = .985, sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x-a)/(b-a))); return x*x*(3-2*x); }, bot = x => { x = Math.abs(x); return .232 + .098 * (1 - sm(.62,.70,x)) - .090 * (1 - sm(.185,.245,x)); }, F = (i, j) => { const x = (i / X * 2 - 1) * W, t = j / Y, yb = bot(x), y = .515 + (yb - .515) * t, ax = Math.abs(x), rd = ax > .90 ? .085 * ((ax - .90) / .085) ** 2.2 : 0; return [x * (1 - .012 * t), y, 2.176 + .052 * sm(0,.16,t) - .012 * t - rd - (t > .93 ? .02 : 0)]; }, id = [];
    for (let i = 0; i <= X; i++) for (let j = 0; j <= Y; j++) { const p = F(i, j), a = F(Math.min(X,i+1), j), b = F(Math.max(0,i-1), j), d = F(i, Math.min(Y,j+1)), e = F(i, Math.max(0,j-1)); const n = new T.Vector3(a[0]-b[0],a[1]-b[1],a[2]-b[2]).cross(new T.Vector3(e[0]-d[0],e[1]-d[1],e[2]-d[2])).normalize(); if (n.z < 0) n.negate(); id.push(g.v(p, n.toArray(), c, M.paint)); }
    for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) { const a = i*(Y+1)+j; g.i.push(id[a],id[a+1],id[a+Y+2],id[a],id[a+Y+2],id[a+Y+1]); }
    g.at(7); g.box(0,.519,2.178,1.86,.006,.012,0x1a0305,M.rubber); g.at(6); g.box(0,.25,2.05,1.62,.20,.12,0x070708,M.rubber); }
  // 배기구 셋
  extrude(g, Array.from({length:32},(_,k)=>{ const a=k/32*6.28319; return [2.216, 0]; }).slice(0,0).concat([[2.214,.245],[2.226,.245],[2.226,.357],[2.214,.357]]), -.18, .18, 0x0a0a0b, M.rubber, false);
  for (const x of [-.112,0,.112]) lathe(g, x, .301, 2.10, 2, [[.050,0,0xa9adb3,12],[.050,.185,0xd8dbdf,12],[.0485,.192,0xeef0f2,12],[.043,.190,0xd0b8a0,12],[.042,.12,0x6a5446,12],[.040,-.02,0x030303,9],[.002,-.02,0x020202,9]], 36);
  // 디퓨저 날
  extrude(g, [[1.70,.12],[2.12,.20],[2.13,.215],[1.70,.145]], -.80, .80, 0x141517, M.rubber, false); for (const s of [-1,1]) for (const x of [.27,.47,.64]) extrude(g, [[1.75,.085],[2.17,.105],[2.235,.13],[2.20,.34],[2.05,.34],[1.75,.2]], s*x-.006, s*x+.006, CB, M.carbon, false);
  g.at(8); for (const s of [-1,1]) { if (s < 0) { g.beam([-.66,.448,2.222],[-.66,.425,2.255],.010,0xe03030,M.paint); g.beam([-.60,.448,2.222],[-.60,.425,2.255],.010,0xe03030,M.paint); g.beam([-.665,.425,2.255],[-.595,.425,2.255],.011,0xe03030,M.paint); } else lathe(g,.56,.43,2.20,2,[[.030,0,0x26272a,9],[.030,.034,0x26272a,9],[.018,.036,0x050505,9],[.001,.03,0x050505,9]],20); lathe(g, s*.925, .492, 2.17, 2, [[.010,0,0xc4c8cc,12],[.010,.03,0xc4c8cc,12],[.001,.032,0xc4c8cc,12]], 10); }
  // 카본 띠와 리벳
  g.at(6); patch(g, B, [[2.055,-3.25],[2.055,3.25],[2.149,3.25],[2.149,-3.25]], 5, 60, .005, CB, M.carbon, false); { const id=[],N=60; for (let j=0;j<=N;j++){ const p=B.at(2.149,(j/N*2-1)*3.25); id.push(g.v([p[0],p[1]+.005,2.156],[0,.5,.85],hex(CB),M.carbon),g.v([p[0]*.995,p[1]-.030,2.178],[0,.05,1],hex(CB),M.carbon)); } for(let j=0;j<N;j++) g.i.push(id[j*2],id[j*2+1],id[j*2+3],id[j*2],id[j*2+3],id[j*2+2]); }
  g.at(9); for (let k = 0; k < 9; k++) { const x = (k - 4) * .205, p = B.at(2.10, x / .74 * 2 * .92); lathe(g, x, p[1] - .004, 2.177, 2, [[.0075,0,0xc4c8cc,12],[.006,.004,0xc4c8cc,12],[.001,.0045,0xc4c8cc,12]], 10); }
  // LM 윙: 붉은 지느러미 위에 카본 받침과 넓은 날개
  g.at(6); for (const s of [-1,1]) { const x = s*.925; extrude(g, [[1.38,.88],[2.12,.85],[2.15,.90],[2.13,1.00],[2.05,1.03],[1.90,1.01],[1.62,.93]], x-.030, x+.030, C, M.paint); extrude(g, [[1.90,.96],[2.12,.96],[2.19,1.20],[2.16,1.255],[1.98,1.245],[1.93,1.16]], x-.013, x+.013, CB, M.carbon); extrude(g, [[1.90,1.155],[2.25,1.175],[2.265,1.19],[2.26,1.305],[2.24,1.32],[1.93,1.29],[1.90,1.27]], s*.985-.008, s*.985+.008, CB, M.carbon); }
  extrude(g, [[1.925,1.232],[1.935,1.250],[1.975,1.264],[2.05,1.270],[2.14,1.264],[2.225,1.250],[2.228,1.243],[2.14,1.236],[2.03,1.222],[1.95,1.218]], -.978, .978, 0x26282c, M.carbon); g.box(0,1.262,2.226,1.95,.026,.006,0xd4d7da,M.matte); g.at(8); g.beam([-.32,1.12,.50],[-.33,1.40,.68],.007,K0,M.rubber); g.beam([0,.895,1.70],[.34,1.115,.60],.010,0xb9bdc2,M.chrome);
}

const KEY = 0x123456, made = {};
export function realCar(g, type, C) { // 모양은 종류마다 한 번만 만들고, 색만 바꿔 옮긴다
  const t = made[type] ??= (() => { const q = new g.constructor(); shape(q, type, KEY); return q; })(), b = g.p.length / 3, k = hex(KEY), c = hex(C);
  for (const n of ['p', 'n', 'a', 'u']) for (const v of t[n]) g[n].push(v); for (let i = 0; i < t.c.length; i += 3) t.c[i] === k[0] && t.c[i+1] === k[1] && t.c[i+2] === k[2] ? g.c.push(...c) : g.c.push(t.c[i], t.c[i+1], t.c[i+2]); for (const i of t.i) g.i.push(b + i);
  if (C === 0xf08a1c) { g.at(6); g.box(0,1.50,.2,.52,.13,.19,0xffe9a0,M.lamp); g.box(0,1.445,.2,.56,.03,.22,0x1b1c1f,M.rubber); } // 택시등
}
function shape(g, type, C) { // 요즘 세단과 SUV
  g.at(6); g.seed = 1; const suv = type === 'suv', Z = [-1.42, 1.4], r = suv ? .37 : .335; let bs, hs;
  if (!suv) { bs = [[-2.30,.58,.66,.30,.56,.60,.42],[-2.24,.74,.79,.23,.63,.69,.5],[-2.0,.82,.865,.19,.74,.80,.58],[-1.42,.835,.898,.18,.855,.885,.6],[-.95,.845,.90,.17,.905,.945,.64],[0,.85,.90,.17,.935,.95,.66],[1.0,.85,.902,.17,.965,.98,.66],[1.4,.85,.905,.18,.975,1.0,.66],[1.9,.835,.888,.20,.97,1.03,.64],[2.18,.81,.86,.24,.95,1.035,.62],[2.27,.77,.82,.28,.91,1.01,.58],[2.30,.72,.78,.31,.87,.96,.54]];
    hs = [[-1.18,.70,.92,.62,.935],[-.75,.745,.935,.605,1.13],[-.28,.765,.945,.585,1.345],[.15,.77,.955,.575,1.432],[.70,.77,.965,.57,1.43],[1.2,.75,.98,.56,1.335],[1.65,.72,.99,.55,1.16],[1.95,.68,1.0,.55,1.045]]; }
  else { bs = [[-2.35,.62,.72,.36,.76,.80,.5],[-2.28,.78,.86,.29,.84,.90,.56],[-2.0,.86,.925,.25,.93,.99,.62],[-1.42,.875,.95,.24,1.0,1.045,.64],[-.95,.885,.95,.23,1.04,1.09,.66],[0,.89,.95,.23,1.075,1.09,.68],[1.0,.89,.952,.23,1.10,1.11,.68],[1.4,.89,.955,.24,1.105,1.12,.68],[1.9,.875,.94,.27,1.10,1.13,.68],[2.22,.85,.92,.31,1.08,1.13,.66],[2.32,.81,.88,.36,1.04,1.10,.62],[2.35,.77,.84,.39,1.0,1.06,.58]];
    hs = [[-1.18,.74,1.06,.66,1.08],[-.80,.79,1.08,.65,1.28],[-.35,.81,1.09,.64,1.56],[.10,.815,1.10,.635,1.685],[.9,.815,1.105,.63,1.70],[1.55,.80,1.11,.62,1.665],[1.92,.785,1.115,.60,1.60],[2.12,.77,1.115,.62,1.36],[2.24,.75,1.115,.64,1.12]]; }
  const B = new Surf(bs, body9), H = new Surf(hs, cabin5), hl = bs.at(-1)[0], holes = Z.map(z => [z, r + .015, r + .052]); skin(g, B, 84, 32, 7.9, C, M.paint, holes); skin(g, H, 44, 20, 3.98, C, M.paint, [], null, false);
  for (const h of holes) { lip(g, B, ...h, suv ? 0x1b1c1f : C, suv ? .05 : .018); for (const s of [-1,1]) wheel(g, s, suv ? .835 : .79, h[0], r, .225, false); }
  const GL = 0x0a0d11; patch(g, H, [[-1.10,-1.95],[-1.10,1.95],[suv?-.24:-.18,1.86],[suv?-.24:-.18,-1.86]], 14, 12, .004, GL, M.glass, false); suv ? patch(g, H, [[1.99,-1.9],[1.99,1.9],[2.20,1.95],[2.20,-1.95]], 12, 12, .004, GL, M.glass, false) : patch(g, H, [[1.22,-1.84],[1.22,1.84],[1.88,1.92],[1.88,-1.92]], 14, 12, .004, GL, M.glass, false);
  const e = suv ? 1.92 : 1.42, et = suv ? 1.68 : 1.02; patch(g, H, [[-.70,3.75],[-.16,2.28],[.32,2.28],[.36,3.75]], 12, 10, .004, GL, M.glass); patch(g, H, [[.43,3.75],[.39,2.28],[suv?1.18:et,2.28],[suv?1.24:e,3.75]], 12, 10, .004, GL, M.glass); if (suv) patch(g, H, [[1.33,3.75],[1.27,2.28],[et,2.3],[e,3.75]], 6, 8, .004, GL, M.glass);
  patch(g, H, [[-.78,3.92],[e+.1,3.92],[e+.06,3.78],[-.72,3.78]], 24, 1, .007, 0xc4c8cd, M.chrome); patch(g, H, [[.355,3.75],[.315,2.28],[.395,2.28],[.435,3.75]], 1, 10, .005, K0, M.rubber);
  for (const z of [-.72, .40, suv ? 1.30 : 1.12]) line(g, B, [z,3.0], [z,6.5], .008, 0x0c0c0e); line(g, B, [-.72,6.5], [1.05,6.5], .007, 0x0c0c0e); line(g, B, [-.98,0], [-.98,3.2], .008, 0x0c0c0e); if (!suv) line(g, B, [1.96,0], [1.96,3.2], .007, 0x0c0c0e);
  for (const z of [.22, suv ? 1.16 : 1.0]) for (const s of [-1,1]) { const p = B.at(z, 4.35 * s); g.box(p[0]+s*.012,p[1],z,.028,.026,.19,C,M.paint); g.box(p[0]+s*.003,p[1]-.022,z,.01,.02,.15,0x08080a,M.rubber); }
  patch(g, B, [[-1.0,6.45],[1.0,6.45],[1.0,7.2],[-1.0,7.2]], 20, 4, .006, 0x17181b, M.rubber);
  for (const s of [-1,1]) { const y = bs[4][4] + .05, x = s*(bs[4][2]+.10); g.beam([s*.80,y-.02,-.70],[x-s*.05,y+.01,-.72],.04,K0,M.rubber); const k0 = g.p.length; g.loft([[-.83,.03,y+.02,y+.07],[-.79,.08,y-.005,y+.10],[-.71,.105,y-.015,y+.115],[-.68,.10,y-.01,y+.11]],C,M.paint,18,4,3.2); for (let k = k0; k < g.p.length; k += 3) g.p[k] += x; g.box(x,y+.05,-.677,.17,.095,.004,0xb0bac4,M.chrome); }
  // 뒷면: 가로로 이어진 램프, 번호판 홈, 범퍼, 디퓨저
  const ty = suv ? .93 : .835, z = hl, w = bs.at(-1)[2]; for (const s of [-1,1]) { patch(g, B, [[hl-.26,3.75],[hl-.005,3.35],[hl-.005,4.55],[hl-.22,4.35]], 8, 8, .006, 0xa00a10, M.tail); for (let k = 0; k < 3; k++) g.box(s*(w-.22),ty-.035+k*.036,z+.018,.34,.016,.02,0xd01018,M.brake); g.box(s*(w-.22),ty,z+.010,.40,.135,.018,0x3a0508,M.glass); g.box(s*(w-.10),ty-.09,z+.014,.12,.03,.018,0xf08a1c,M.matte); }
  g.box(0,ty+.02,z+.014,(w-.40)*2,.022,.014,0xc01018,M.tail); g.box(0,ty+.055,z+.016,.9,.012,.014,0xc9ccd2,M.chrome); g.cyl(0,ty+.055,z+.022,.036,.012,2,0xd8dade,M.chrome,20);
  g.box(0,ty-.19,z+.006,.62,.17,.012,0x0c0d0f,M.rubber); g.box(0,ty-.19,z+.016,.50,.115,.008,0xf0f0ec,M.matte); for (let k = 0; k < 7; k++) g.box(-.18+k*.058+(k>2?.02:0),ty-.19,z+.021,.032,.062,.002,0x1a1c22,M.matte);
  const by = bs.at(-1)[3]; extrude(g, [[z-.12,by-.02],[z+.02,by+.01],[z+.045,by+.05],[z+.045,by+.13],[z+.02,by+.17],[z-.08,by+.18]], -w-.02, w+.02, suv ? 0x1c1d20 : C, suv ? M.rubber : M.paint); extrude(g, [[z-.25,by-.06],[z+.0,by-.03],[z+.03,by+.03],[z-.1,by+.05]], -.66, .66, 0x141518, M.rubber); for (const s of [-1,1]) { g.box(s*.60,by+.09,z+.047,.16,.028,.006,0x8c0a10,M.matte); lathe(g,s*.50,by-.005,z-.02,2,[[.045,0,0xb4b8bd,12],[.045,.06,0xd0d3d7,12],[.037,.058,0x4a4c50,12],[.035,-.02,0x040404,9],[.002,-.02,0x040404,9]],20); for (const x of [.15,.32]) g.box(s*x,by-.01,z-.03,.012,.07,.12,0x0c0c0e,M.rubber); }
  // 앞면
  const f = -hl, fy = suv ? .78 : .60; g.quad([.52,fy-.17,f-.018],[-.52,fy-.17,f-.018],[-.56,fy+.03,f-.018],[.56,fy+.03,f-.018],[0,0,-1],hex(0x0a0a0b),M.mesh,[[0,0],[1.04,0],[1.08,.2],[0,.2]]); for (let k = 0; k < 4; k++) g.box(0,fy-.13+k*.045,f-.022,1.02,.010,.012,0xc4c8cd,M.chrome); g.cyl(0,fy-.06,f-.03,.05,.014,2,0xe0e3e6,M.chrome,20); g.box(0,fy-.27,f-.0,1.1,.10,.06,0x0c0c0e,M.rubber); g.box(0,fy-.24,f-.036,.50,.11,.008,0xf0f0ec,M.matte);
  for (const s of [-1,1]) { patch(g, B, [[f+.01,3.1],[f+.34,3.35],[f+.30,4.0],[f+.01,4.3]].map(p => [p[0], p[1]*s]), 8, 6, .005, 0x11151b, M.glass, false); for (let k = 0; k < 2; k++) { const p = B.at(f+.05+k*.10, 3.75*s), n = B.nor(f+.05+k*.10, 3.75*s); g.ball(p[0]+n[0]*.005,p[1]+n[1]*.005,p[2]+n[2]*.005-.01,.038,0xfff6e4,M.head,2); } patch(g, B, [[f+.01,3.02],[f+.34,3.27],[f+.34,3.36],[f+.01,3.14]].map(p => [p[0], p[1]*s]), 8, 1, .008, 0xffffff, M.head, false); }
  if (suv) for (const s of [-1,1]) g.beam([s*.60,1.688,-.02],[s*.585,1.690,1.40],.03,0xb4b8bd,M.chrome); else g.box(0,1.40,1.02,.05,.045,.13,C,M.paint);
}
