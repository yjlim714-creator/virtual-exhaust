// 도형 만들기: 모든 정점에 "어느 그래픽 단계부터 어느 단계까지 보이는가"(lo, hi)를 심어 둔다.
import * as T from './three.module.min.js';
import { heroCar, STROKES, PIPES, realCar, realBig, realPorter, lathe } from './cars.js';
import { walker, signal, scooter, uvSign, uvText, uvPost, uvRoad, uvWall, footbridge, limb } from './street.js';

export const M = { matte:0, paint:1, glass:2, road:3, walk:4, ground:5, wall:6, tail:7, head:8, rubber:9, leaf:10, sign:11, chrome:12, lamp:13, brake:14, neon:15, leafcard:16, mesh:17, carbon:18, bark:19, decal:20, cloth:21, skin:22, metal:23 };
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hex = c => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];

export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.a = []; this.u = []; this.i = []; this.lo = 0; this.hi = 8; this.seed = 0; }
  at(lo, hi = 8) { this.lo = lo; this.hi = hi; return this; } // 모델 단계(0~9)를 그대로 지정. hi 8 = 끝까지, 10 = 최고 단계(9)만 빼고
  lv(lo, hi = 6) { return this.at([0, 1, 2, 6, 7, 8, 8][lo], [0, 1, 5, 6, 7, 7, 8][hi]); } // 모델 정밀도(0~6): 연필부터 초기 3D까지는 같은 저해상도 모델을 쓴다
  v(p, n, c, m, u = [0, 0]) { this.p.push(...p); this.n.push(...n); this.c.push(...c); this.a.push(m, this.lo, this.hi, this.seed); this.u.push(...u); return this.p.length / 3 - 1; }
  quad(a, b, c, d, n, col, m, uv) { const k = [a, b, c, d].map((p, j) => this.v(p, n, col, m, uv && uv[j])); this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); }
  box(x, y, z, w, h, d, c, m = 0) { // 중심 좌표와 크기
    c = hex(c); const X = w / 2, Y = h / 2, Z = d / 2, q = (a, b, e, f, n) => this.quad(...[a, b, e, f].map(v => [x + v[0] * X, y + v[1] * Y, z + v[2] * Z]), n, c, m);
    q([-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],[0,0,1]); q([1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1],[0,0,-1]);
    q([1,-1,1],[1,-1,-1],[1,1,-1],[1,1,1],[1,0,0]); q([-1,-1,-1],[-1,-1,1],[-1,1,1],[-1,1,-1],[-1,0,0]);
    q([-1,1,1],[1,1,1],[1,1,-1],[-1,1,-1],[0,1,0]); q([-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1],[0,-1,0]);
  }
  beam(a, b, w, c, m = 0) { // 두 점을 잇는 막대
    c = hex(c); const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A).normalize(), s = new T.Vector3().crossVectors(d, Math.abs(d.y) > .9 ? new T.Vector3(1,0,0) : new T.Vector3(0,1,0)).normalize(), t = new T.Vector3().crossVectors(d, s);
    const cs = [[1,1],[-1,1],[-1,-1],[1,-1]].map(([i, j]) => s.clone().multiplyScalar(i * w / 2).addScaledVector(t, j * w / 2));
    for (let k = 0; k < 4; k++) { const o = cs[k], q = cs[(k + 1) % 4], n = o.clone().add(q).normalize().toArray(); this.quad(A.clone().add(o).toArray(), A.clone().add(q).toArray(), B.clone().add(q).toArray(), B.clone().add(o).toArray(), n, c, m); }
  }
  cyl(x, y, z, r, len, ax, c, m = 0, seg = 16, r2 = r) { // ax: 축 0=x 1=y 2=z
    c = hex(c); const P = (a, rr, l) => { const q = [Math.cos(a) * rr, Math.sin(a) * rr]; return ax === 0 ? [x + l, y + q[0], z + q[1]] : ax === 1 ? [x + q[0], y + l, z + q[1]] : [x + q[0], y + q[1], z + l]; };
    const N = a => { const q = [Math.cos(a), Math.sin(a)]; return ax === 0 ? [0, ...q] : ax === 1 ? [q[0], 0, q[1]] : [...q, 0]; }, E = s => ax === 0 ? [s,0,0] : ax === 1 ? [0,s,0] : [0,0,s];
    for (let k = 0; k < seg; k++) { const a = k / seg * 6.28319, b = (k + 1) / seg * 6.28319;
      const q = [this.v(P(a, r, -len/2), N(a), c, m), this.v(P(b, r, -len/2), N(b), c, m), this.v(P(b, r2, len/2), N(b), c, m), this.v(P(a, r2, len/2), N(a), c, m)]; this.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      for (const s of [-1, 1]) { const R = s < 0 ? r : r2; this.i.push(this.v(P(0, 0, s*len/2), E(s), c, m), this.v(P(a, R, s*len/2), E(s), c, m), this.v(P(b, R, s*len/2), E(s), c, m)); } }
  }
  ball(x, y, z, r, c, m = 0, d = 1, sq = 1) {
    c = hex(c); const g = new T.IcosahedronGeometry(1, d), q = g.attributes.position; const b = this.p.length / 3;
    for (let k = 0; k < q.count; k++) { const n = [q.getX(k), q.getY(k), q.getZ(k)]; this.v([x + n[0]*r, y + n[1]*r*sq, z + n[2]*r], n, c, m); this.i.push(b + k); } g.dispose();
  }
  // 단면을 이어 차체 만들기. st: [z, 반폭, 아래 y, 위 y, 위쪽 좁아짐]
  loft(st, c, m, ring = 24, sub = 4, pw = 5) {
    c = hex(c); const S = [], cr = (a, b, d, e, t) => .5 * (2*b + (d - a)*t + (2*a - 5*b + 4*d - e)*t*t + (3*b - a - 3*d + e)*t*t*t);
    for (let k = 0; k < st.length - 1; k++) for (let j = 0; j < sub; j++) S.push(st[k].map((_, q) => cr(st[Math.max(0, k-1)][q], st[k][q], st[k+1][q], st[Math.min(st.length-1, k+2)][q], j / sub))); S.push(st.at(-1));
    const R = S.map(([z, w, a, b, tp = 0]) => { const o = []; for (let k = 0; k < ring; k++) { const t = (k + .5) / ring * 6.28319, C = Math.cos(t), s = Math.sin(t), e = 2 / pw; const X = Math.sign(C) * Math.abs(C) ** e, Y = Math.sign(s) * Math.abs(s) ** e; o.push([X * w * (1 - tp * (Y * .5 + .5)), (a + b) / 2 + Y * (b - a) / 2, z]); } return o; });
    const g = new T.BufferGeometry(), pos = R.flat(2), ix = []; for (let k = 0; k < R.length - 1; k++) for (let j = 0; j < ring; j++) { const a = k*ring + j, b = k*ring + (j+1) % ring; ix.push(a, b, b + ring, a, b + ring, a + ring); }
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); const nn = g.attributes.normal, b0 = this.p.length / 3;
    for (let k = 0; k < pos.length / 3; k++) this.v(pos.slice(k*3, k*3 + 3), [nn.getX(k), nn.getY(k), nn.getZ(k)], c, m); for (const k of ix) this.i.push(b0 + k);
    for (const [r, s] of [[R[0], -1], [R.at(-1), 1]]) { const y = r.reduce((a, v) => a + v[1], 0) / ring, o = this.v([0, y, r[0][2]], [0,0,s], c, m), e = r.map(v => this.v(v, [0,0,s], c, m)); for (let j = 0; j < ring; j++) this.i.push(o, e[j], e[(j+1) % ring]); }
  }
  cap(h) { for (let k = 0; k < this.a.length; k += 4) { if (this.a[k+1] > h) this.a[k+1] = 99; else this.a[k+2] = Math.min(this.a[k+2], h); } return this; } // h단계까지만 보이게 한다
  build() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); const V = this.p.length / 3, N = new Int16Array(V * 4), C = new Uint8Array(V * 4); // 방향과 색은 작은 정수로 줄여 메모리와 올리는 시간을 아낀다
    for (let k = 0; k < V; k++) { const x = this.n[k*3], y = this.n[k*3+1], z = this.n[k*3+2], l = 32767 / (Math.hypot(x, y, z) || 1); N[k*4] = x * l; N[k*4+1] = y * l; N[k*4+2] = z * l; for (let j = 0; j < 3; j++) { const c = this.c[k*3+j]; if (c > 1.001) Geo.over = Math.max(Geo.over || 0, c); C[k*4+j] = Math.max(0, Math.min(255, Math.round(c * 255))); } }
    g.setAttribute('normal', new T.BufferAttribute(N, 4, true)); g.setAttribute('aC', new T.BufferAttribute(C, 4, true)); g.setAttribute('aM', new T.Uint8BufferAttribute(this.a, 4)); g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); return g; }
}

/* ---------- 자동차 ---------- */
function wheels(g, zs, x, r, w, lo) {
  for (const z of zs) for (const s of [-1, 1]) {
    g.lv(0, 0).cyl(s * x, r, z, r, w, 0, 0x333333, M.rubber, 8);
    g.lv(1, 3).cyl(s * x, r, z, r, w, 0, 0x26262b, M.rubber, 14); g.at(2, 5).cyl(s * (x + w/2), r, z, r * .70, .03, 0, 0x2f3238, M.rubber, 16);
    g.at(1, 5); { const X = s * (x + w/2 + .012); for (let k = 0; k < 5; k++) { const a = k * 1.2566 + .3; g.beam([X, r, z], [X, r + Math.cos(a) * r * .62, z + Math.sin(a) * r * .62], .075, 0xc4c9d2, M.matte); } g.cyl(X, r, z, r * .16, .05, 0, 0xdfe3e8, M.matte, 8); // 다섯 갈래 살과 바깥 테
      for (let k = 0; k < 14; k++) { const a = k / 14 * 6.28319, b = (k + 1) / 14 * 6.28319, q = r * .68; g.beam([X, r + Math.cos(a) * q, z + Math.sin(a) * q], [X, r + Math.cos(b) * q, z + Math.sin(b) * q], .035, 0xc4c9d2, M.matte); } }
    g.lv(4).cyl(s * x, r, z, r, w, 0, 0x18181a, M.rubber, 26); g.cyl(s * (x + w/2 - .01), r, z, r * .72, .03, 0, 0x6d7178, M.matte, 20);
    for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.beam([s * (x + w/2 + .015), r, z], [s * (x + w/2 + .015), r + Math.cos(a) * r * .66, z + Math.sin(a) * r * .66], .085, 0xc9ccd2, M.chrome); }
    g.cyl(s * (x + w/2 + .02), r, z, .05, .03, 0, 0xd8dade, M.chrome, 8);
    g.lv(6); g.cyl(s * (x + w/2 - .002), r, z, r * .52, .02, 0, 0x8c9096, M.chrome, 40); // 브레이크 디스크, 림 테두리, 트레드
    for (let k = 0; k < 40; k++) { const a = k / 40 * 6.28319, b = (k + 1) / 40 * 6.28319, q = r * .7; g.beam([s * (x + w/2 + .012), r + Math.cos(a) * q, z + Math.sin(a) * q], [s * (x + w/2 + .012), r + Math.cos(b) * q, z + Math.sin(b) * q], .028, 0xd8dade, M.chrome); }
    for (let k = 0; k < 36; k++) { const a = k / 36 * 6.28319; g.beam([s * x - w * .46, r + Math.cos(a) * (r + .001), z + Math.sin(a) * (r + .001)], [s * x + w * .46, r + Math.cos(a + .09) * (r + .001), z + Math.sin(a + .09) * (r + .001)], .012, 0x060607, M.rubber); }
  }
}
function arches(g, zs, x, r) { g.lv(3); for (const z of zs) for (const s of [-1, 1]) g.cyl(s * x, r + .02, z, r, .04, 0, 0x0c0c0e, M.rubber, 22);
  g.at(1, 5); for (const z of zs) for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { const a = -1.45 + k * .3222, b = a + .3222, q = r + .012, y = r - .03; g.beam([s * x, y + Math.cos(a) * q, z + Math.sin(a) * q], [s * x, y + Math.cos(b) * q, z + Math.sin(b) * q], .045, 0x101014, M.rubber); } } // 바퀴집 테두리

export function playerCar() { // 우리만의 차: 물방울 지붕, 부푼 뒤 펜더, 가운데 지느러미와 갈매기 날개, 펜 자국 램프, 붓 줄무늬
  const g = new Geo(); g.seed = 255; const C = 0xdc2412, W = 0xf1efe8, K0 = 0x0d0d10, Z = [-1.32, 1.22];
  const quadZ = (P, z, c, m) => { g.quad(...P.map(p => [...p, z]), [0,0,1], hex(c), m); }, stroke = (z, c, m, k = 1) => { for (const s of [-1, 1]) for (const q of STROKES) { const x = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4; quadZ(q.map(p => [s * (x + (p[0] - x) * k), .625 + (p[1] - .625) * (1 + (k - 1) * .3)]), z, c, m); } };
  const wing = t => { for (const s of [-1, 1]) { g.beam([0,1.20,2.02],[s*.72,1.09,2.05],t,C,M.paint); g.beam([s*.72,1.09,2.05],[s*.90,1.17,2.07],t,C,M.paint); g.beam([0,1.20,2.17],[s*.72,1.09,2.17],t*.7,C,M.paint); g.quad([0,1.222,2.0],[s*.72,1.112,2.03],[s*.72,1.112,2.18],[0,1.222,2.18],[0,1,0],hex(C),M.paint); g.quad([s*.72,1.112,2.03],[s*.90,1.19,2.05],[s*.90,1.19,2.16],[s*.72,1.112,2.18],[0,1,0],hex(C),M.paint); g.beam([s*.6,.88,1.95],[s*.6,1.1,2.05],t*.6,K0,M.rubber); } };
  const fin = t => { g.quad([t,1.10,.4],[t,.90,1.9],[t,1.19,2.14],[t,1.16,.95],[1,0,0],hex(C),M.paint); g.quad([-t,1.10,.4],[-t,.90,1.9],[-t,1.19,2.14],[-t,1.16,.95],[-1,0,0],hex(C),M.paint); };
  // 0단계: 상자와 물방울 지붕, 날개, 펜 자국
  g.lv(0, 0); g.box(0,.54,.05,1.9,.58,4.2, C, M.paint); g.loft([[-1.0,.7,.82,.9],[-.1,.66,.82,1.14],[.5,.6,.82,1.14],[1.85,.3,.82,.92]], 0xffffff, M.glass, 8, 1, 6); wing(.07); fin(.02); g.lv(0, 0); stroke(2.17, C, M.brake, 1.15);
  for (const s of [-1, 1]) { g.beam([s*.72,.80,-.58],[s*.99,.93,-.56],.035, K0, M.rubber); g.box(s*1.06,.95,-.55,.24,.12,.12, C, M.paint); g.cyl(s*PIPES,.30,2.2,.08,.16,2, 0xb9bcc2, M.chrome, 12); g.beam([s*.955,.80,-.55],[s*.955,.30,-.55],.012,K0,M.rubber); g.beam([s*.955,.80,.30],[s*.955,.30,.30],.012,K0,M.rubber); g.beam([s*.955,.68,.12],[s*.955,.68,.24],.03,K0,M.rubber); } // 거울, 배기구, 문과 손잡이
  quadZ([[-.24,.50],[.24,.50],[.24,.62],[-.24,.62]], 2.18, 0xffffff, M.sign); g.beam([-.62,.40,2.165],[.62,.40,2.165],.014,K0,M.rubber);
  const B = [[-2.2,.66,.22,.40],[-2.08,.84,.16,.48],[-1.75,.95,.13,.64],[-1.3,.985,.13,.765],[-.75,.935,.13,.745],[0,.905,.13,.765],[.5,.94,.13,.83],[1.15,1.015,.14,.92],[1.7,1.0,.18,.915],[2.05,.95,.24,.90],[2.16,.925,.27,.895]];
  const G1 = [[-1.02,.68,.66,.74,.1],[-.42,.72,.70,.98,.2],[0,.71,.7,1.11,.26],[.5,.66,.7,1.11,.28],[1.1,.52,.75,1.02,.25],[1.85,.34,.8,.925,.1]], RF = [[-.16,.54,.98,1.085],[.05,.52,1.02,1.132],[.5,.47,1.02,1.132],[.85,.40,.96,1.085]];
  for (const [lo, hi, r, n] of [[1,2,10,1],[3,3,16,2],[4,5,36,6]]) { g.lv(lo, hi).loft(B, C, M.paint, r, n, 5.2); g.loft(G1, hi < 3 ? 0x33414f : 0x0a0c10, M.glass, r, n, 4.2); g.loft(RF, C, M.paint, Math.min(r, 20), n, 5); }
  wheels(g, [Z[0]], .865, .325, .25); wheels(g, [Z[1]], .845, .34, .33); arches(g, [Z[0]], .965, .355); arches(g, [Z[1]], .995, .40);
  g.lv(1); wing(.055); fin(.018); for (const s of [-1, 1]) { g.lv(1);
    g.beam([s*.70,.76,-1.0],[s*.54,1.085,-.14],.06, C, M.paint); g.beam([s*.50,1.07,.58],[s*.585,.86,.92],.13, C, M.paint); g.beam([s*.43,1.06,.8],[s*.34,.90,1.8],.10, C, M.paint); // 앞·뒤 기둥
    g.beam([s*.70,.775,-.60],[s*.98,.915,-.56],.034, K0, M.rubber); { const k0 = g.p.length; g.loft([[-.72,.035,.90,.95],[-.64,.105,.875,.97],[-.52,.135,.868,.978],[-.47,.132,.870,.976]], C, M.paint, 12, 2, 3.4); for (let k = k0; k < g.p.length; k += 3) g.p[k] += s*1.06; g.box(s*1.06,.923,-.466,.225,.078,.006, 0xc3d3de, M.matte); } // 사이드미러: 받침대, 유선형 몸통, 거울면
    g.at(1, 5); g.beam([s*.945,.755,-.62],[s*.935,.26,-.50],.011, K0, M.rubber); g.beam([s*.955,.79,.36],[s*.945,.26,.30],.011, K0, M.rubber); g.beam([s*.935,.26,-.50],[s*.945,.26,.30],.011, K0, M.rubber); g.beam([s*.962,.655,.13],[s*.966,.665,.27],.024, K0, M.rubber); // 문틈과 손잡이
    g.at(2, 5); g.box(s*.93,.16,-.05,.10,.07,1.75, K0, M.rubber); g.box(s*.56,.23,2.13,.02,.17,.16, K0, M.rubber); g.box(s*.40,.23,2.13,.02,.17,.16, K0, M.rubber); g.lv(1); // 문턱과 뒤 바람날
    g.beam([s*.52,.475,-2.13],[s*.86,.60,-1.86],.05, 0xffffff, M.head);
    g.lv(2); g.beam([s*.935,.76,.70],[s*.925,.42,.42],.16, K0, M.rubber); // 옆 흡기구
    g.lv(3); g.box(s*.93,.18,-.05,.09,.09,1.7, K0, M.rubber); g.lv(4); g.beam([s*.93,.3,-.52],[s*.93,.70,-.64],.014, 0x4a060a, M.rubber); g.beam([s*.93,.3,.24],[s*.93,.74,.34],.014, 0x4a060a, M.rubber);
  }
  // 붓 줄무늬
  g.lv(2); for (const [x0, x1] of [[.13,.27],[.30,.34]]) for (const [z0, y0, z1, y1] of [[-2.0,.545,-1.75,.652],[-1.75,.652,-1.3,.778],[-1.3,.778,-1.05,.772],[-.10,1.115,.05,1.143],[.05,1.143,.5,1.143]]) g.quad([x0,y0,z0],[x1,y0,z0],[x1,y1,z1],[x0,y1,z1],[0,.97,-.2],hex(W),M.paint);
  // 뒷모습: 검은 판, 빛줄과 펜 자국 램프, 번호판, 범퍼, 배기구 둘
  g.lv(1); quadZ([[-.80,.78],[.80,.78],[.66,.46],[-.66,.46]], 2.176, K0, M.rubber); stroke(2.184, 0xc01018, M.brake, 1.25); g.at(2); g.box(0,.755,2.182,1.36,.022,.012, 0xd01410, M.brake); g.at(2, 5); g.box(0,.31,2.10,1.36,.13,.17, K0, M.rubber); g.box(0,.86,1.55,.9,.012,.03,K0,M.rubber); g.box(0,.875,1.42,.84,.012,.03,K0,M.rubber); g.lv(3);
  g.lv(2); g.quad([-.23,.53,2.186],[.23,.53,2.186],[.23,.65,2.186],[-.23,.65,2.186],[0,0,1],hex(0x0b5e38),M.sign,hUV(15)); // 옛 초록 번호판
  g.lv(3); g.box(0,.29,2.1,1.5,.19,.2, K0, M.rubber); g.lv(4); for (const s of [-1,1]) for (let k=0;k<2;k++) g.box(s*(.40+k*.16),.26,2.14,.02,.2,.2, 0x050506, M.rubber);
  g.lv(1); for (const s of [-1,1]) { g.cyl(s*PIPES,.30,2.2,.078,.16,2, 0xb9bcc2, M.chrome, 14); g.cyl(s*PIPES,.30,2.282,.058,.01,2, 0x030303, M.rubber, 12); }
  g.cap(5); heroCar(g); return g.build();
}

export function flame() { // 변속할 때 배기구에서 나오는 불꽃
  const g = new Geo(); g.at(3); for (const x of [-PIPES, PIPES]) { g.cyl(x,0,.28,.055,.56,2,0xff7a18,M.neon,10,.004); g.cyl(x,0,.13,.035,.26,2,0x7fc0ff,M.neon,10,.004); } return g.build();
}
export function cone() { const g = new Geo(); g.seed = 1; g.at(0).box(0,.03,0,.42,.06,.42,0xe85a18); g.cyl(0,.38,0,.16,.66,1,0xf0621c,M.matte,14,.035); g.at(2).cyl(0,.42,0,.115,.16,1,0xf6f6f2,M.matte,14,.085); return g.build(); }
export function barrier() { // 공사 구간 막이
  const g = new Geo(); g.seed = 1; g.at(0); for (const s of [-1, 1]) { g.box(s*.95,.55,0,.09,1.1,.09,0xd8dade); g.box(s*.95,.05,0,.12,.1,.8,0x55585e); } g.box(0,.95,0,2.3,.32,.07,0xf2f2ee); g.box(0,.5,0,2.3,.28,.07,0xf2f2ee);
  g.at(1); for (let k = 0; k < 5; k++) { g.box(-.92+k*.46,.95,.04,.23,.32,.03,0xe8401c); g.box(-.69+k*.46,.5,.04,.23,.28,.03,k<4?0xe8401c:0xf2f2ee); }
  for (const s of [-1, 1]) g.box(s*.95,1.2,0,.17,.2,.14,0xffb020,M.neon); return g.build();
}
export const TYPES = { sedan:[2.3,.9], suv:[2.35,.95], truck:[3.6,1.08], bus:[5.2,1.2], porter:[2.52,.88] }; // 반길이, 반폭
export function trafficCar(type, C, load = false) {
  const g = new Geo(), [hl, hw] = TYPES[type]; g.seed = 1;
  const lights = (y, x, w, h, z = hl) => { for (const s of [-1, 1]) { g.lv(0).box(s*x, y, z + .02, w, h, .05, 0xc01818, M.tail); g.box(s*x, y - .02, -z - .02, w, h, .05, 0xfff6dc, M.head); } g.lv(2).box(0, y - .2, z + .03, .5, .13, .03, 0xf4f4ee); };
  if (type === 'sedan' || type === 'suv') {
    const u = type === 'suv' ? .32 : 0, Z = [-1.42, 1.4], T0 = 1.42 + u, r = .33 + u * .15;
    g.lv(0, 0); g.box(0,.6+u*.4,0,hw*2,.6+u*.5,hl*2,C,M.paint); g.box(0,1.15+u*.8,.15,hw*1.5,.5+u*.4,2.2+u*2,0xffffff,M.glass);
    const y1 = .93 + u*.6, B = [[-hl,.74,.32,.62+u*.7],[-hl+.18,.85,.25,.74+u*.7],[-1.0,hw,.22,y1-.03],[.4,hw,.22,y1],[1.6,hw,.22,y1+.02],[hl-.12,.86,.26,y1],[hl,.78,.34,y1-.1]];
    const e = type === 'suv' ? 2.2 : 1.85, K = [[-1.05,.72,y1-.12,y1-.02,.05],[-.35,.76,y1-.1,T0-.06,.16],[.3,.76,y1-.1,T0,.16],[1.0+u*2,.75,y1-.1,T0-.05,.16],[e,.68,y1-.1,y1+(type==='suv'?.18:.03),.1]];
    const rf = [[-.36,.655,T0-.14,T0-.03],[.3,.655,T0-.1,T0+.03],[1.02+u*2,.64,T0-.15,T0-.02]];
    [[1,2,8,1],[3,3,16,2],[4,6,28,4]].forEach(([a,b,ri,su]) => { g.lv(a,b).loft(B,C,M.paint,ri,su,5); g.loft(K,0x10141a,M.glass,ri,su,4.5); g.loft(rf,C,M.paint,ri,su,5); });
    wheels(g, Z, hw - .1, r, .22); arches(g, Z, hw - .005, r + .06);
    g.lv(1); for (const s of [-1,1]) { g.beam([s*.7,y1,-1.0],[s*.63,T0-.06,-.34],.06,C,M.paint); g.beam([s*.63,T0-.08,1.0+u*2],[s*.67,y1,e],.1,C,M.paint); g.lv(3).beam([s*.76,y1,.35],[s*.655,T0-.05,.35],.06,0x111114,M.rubber); g.lv(1).box(s*(hw+.09),y1+.06,-.7,.18,.13,.1,C,M.paint); }
    lights(y1 - .2, .6, .38, .16, hl); g.lv(3).box(0,.34,hl-.03,1.5,.16,.12,0x18181c,M.rubber); g.box(0,.42,-hl+.02,1.2,.2,.12,0x18181c,M.rubber);
    g.lv(4); g.box(0,y1-.08,hl+.0,.7,.03,.05,0xc9ccd2,M.chrome); for (const s of [-1,1]) { g.box(s*(hw),y1-.13,.1,.03,.025,1.9,0xc9ccd2,M.chrome); g.cyl(s*.55,.3,hl,.045,.12,2,0xc9ccd2,M.chrome,10); }
    if (C === 0xf08a1c) { g.lv(0).box(0,T0+.12,.2,.5,.17,.2,0xffe9a0,M.lamp); }
    g.cap(5); realCar(g, type, C);
  } else if (type === 'porter') {
    g.lv(0,2); g.box(0,.95,-1.75,1.70,.95,1.5,C,M.paint); g.box(0,1.62,-1.55,1.42,.60,1.1,0x18202a,M.glass); g.box(0,1.93,-1.45,1.46,.08,1.0,C,M.paint);
    g.lv(3); g.loft([[-2.5,.70,.38,1.00],[-2.3,.84,.32,1.14],[-1.0,.86,.32,1.16]],C,M.paint,16,2,5); g.loft([[-2.32,.72,1.05,1.16,.05],[-1.9,.74,1.05,1.80,.12],[-1.0,.74,1.05,1.86,.12]],0x10141a,M.glass,16,2,5); g.loft([[-1.92,.70,1.76,1.88],[-1.4,.70,1.78,1.95],[-1.0,.70,1.76,1.92]],C,M.paint,16,2,5);
    g.lv(0); g.box(0,.72,.8,1.72,.18,3.42,0x7a7f84); for (const s of [-1,1]) g.box(s*.85,1.0,.8,.06,.38,3.42,C,M.paint); g.box(0,1.0,2.49,1.72,.38,.06,C,M.paint); if (load) { g.box(-.2,1.18,.1,1.2,.70,1.5,0xb08a5c); g.box(.15,1.08,1.6,1.2,.52,1.3,0xa67f52); }
    g.lv(1); for (const y of [1.4,1.86]) g.box(0,y,-.9,1.62,.05,.05,0xb4b8bd); wheels(g,[-1.62,1.55],.76,.33,.22); lights(.72,.62,.26,.15,2.5); g.lv(2).box(0,.46,-2.52,1.4,.18,.08,0x22252a,M.rubber);
    g.cap(5); realPorter(g, C, load);
  } else if (type === 'truck') {
    g.lv(0); g.box(0,1.05,-2.75,2.0,1.5,1.6,C,M.paint); g.box(0,1.55,-3.56,1.8,.62,.05,0x18202a,M.glass); g.box(0,.62,.2,1.3,.2,6.4,0x3a3d44); g.box(0,1.95,.75,2.16,2.3,5.5,0xe9ebee,M.paint);
    for (const s of [-1,1]) g.lv(2).box(s*1.01,1.5,-2.8,.03,.5,.8,0x18202a,M.glass);
    wheels(g,[-2.6,1.7,2.65],.92,.46,.28); lights(.72,.85,.26,.16,3.52); g.lv(1).box(0,1.95,3.52,.04,2.2,.03,0x777a80); g.lv(2).box(0,.62,3.5,2.1,.16,.12,0x2a2c31);
    g.lv(3); for (const x of [-.35,.35]) g.box(x,1.95,3.54,.05,2.1,.04,0xc9ccd2,M.chrome); for (let k=0;k<4;k++) g.box(0,1.1+k*.55,3.525,2.0,.03,.02,0xaab0b8); g.box(0,2.5,.75,2.18,.22,5.52,C,M.paint); g.box(0,2.05,-2.6,1.9,.5,1.1,C,M.paint);
    g.lv(4); for (let k=0;k<6;k++) g.box(-.9+k*.36,.62,3.57,.18,.12,.02,k%2?0xf2c200:0xc01818,k%2?0:M.tail); for (const s of [-1,1]) { g.box(s*1.2,1.7,-3.4,.12,.42,.18,0x18181c,M.rubber); for (let k=0;k<9;k++) g.box(s*1.09,1.95,-1.7+k*.6,.02,2.1,.03,0xc4c8ce); }
  } else {
    g.lv(0,0).box(0,1.75,0,2.4,2.7,10.4,C,M.paint); const B=[[-5.2,1.05,.45,2.9],[-5.0,1.17,.4,3.08],[0,1.2,.4,3.12],[5.0,1.17,.4,3.08],[5.2,1.08,.5,2.95]];
    [[1,2,8,1],[3,3,16,1],[4,6,28,3]].forEach(([a,b,r,s])=>g.lv(a,b).loft(B,C,M.paint,r,s,9));
    g.lv(1); for (const s of [-1,1]) g.box(s*1.19,2.12,.1,.05,.95,9.2,0x16202a,M.glass); g.box(0,2.2,5.2,1.8,.8,.05,0x16202a,M.glass); g.box(0,1.95,-5.2,2.0,1.5,.05,0x16202a,M.glass);
    wheels(g,[-3.2,3.0],1.04,.5,.28); lights(1.0,.9,.24,.36,5.2); g.lv(3).box(0,2.85,5.21,1.2,.24,.04,0xffa21a,M.neon); g.box(0,.55,5.2,2.2,.25,.1,0x22252a,M.rubber); for (let k=0;k<8;k++) for (const s of [-1,1]) g.box(s*1.22,2.12,-4+k*1.15,.03,.95,.08,0x111418,M.rubber);
    g.lv(4).box(0,1.35,5.22,1.4,.5,.03,0x15171b,M.rubber); g.box(0,3.2,1.4,1.6,.2,2.2,0xdfe3e8,M.paint);
  }
  if (type === 'truck' || type === 'bus') { g.cap(5); realBig(g, type, C); }
  return g.build();
}

/* ---------- 거리 ---------- */
const SIGNS = ['치킨호프','노래방','24시 국밥','PC방','약국','카페 온','분식천국','당구장','편의점','삼겹살','세탁소','모텔','만화카페','부동산','포차','서울 40'];
export function signTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0,0,512,1024); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const f = '"Black Han Sans","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif';
  SIGNS.forEach((s, k) => { x.font = `800 44px ${f}`; x.fillText(s, 128 + (k & 1) * 256, 34 + (k >> 1) * 64, 236);
    const t = [...s.replace(' ', '')].slice(0, 4), h = 236 / t.length; x.font = `800 ${Math.min(50, h)}px ${f}`; t.forEach((ch, j) => x.fillText(ch, 32 + (k % 8) * 64, 512 + (k >> 3) * 256 + 12 + h * (j + .5), 54)); });
  const t = new T.CanvasTexture(c); t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t;
}
const hUV = k => { const x = (k & 1) * .5, y = 1 - ((k >> 1) + 1) / 16; return [[x, y], [x + .5, y], [x + .5, y + .0625], [x, y + .0625]]; };
const vUV = k => { const x = (k % 8) / 8, y = .25 - (k >> 3) * .25; return [[x, y], [x + .125, y], [x + .125, y + .25], [x, y + .25]]; };

export function leafTexture() { // 잎 뭉치 네 가지: R 밝기, A 잎 모양
  const N = 1024, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), r = rng(5); 
  for (let q = 0; q < 4; q++) { const ox = (q & 1) * N / 2, oy = (q >> 1) * N / 2; x.save(); x.beginPath(); x.rect(ox + 3, oy + 3, N / 2 - 6, N / 2 - 6); x.clip();
    x.strokeStyle = 'rgb(70,70,70)'; for (let k = 0; k < 9; k++) { const a = r() * 6.28; x.lineWidth = 3; x.beginPath(); x.moveTo(ox + 256, oy + 256); x.lineTo(ox + 256 + Math.cos(a) * 190, oy + 256 + Math.sin(a) * 190); x.stroke(); }
    for (let k = 0; k < 165; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * 212, s = 17 + r() * 15, v = 60 + k * .72 + r() * 60 | 0; x.save(); x.translate(ox + 256 + Math.cos(a) * d, oy + 256 + Math.sin(a) * d); x.rotate(a + (r() - .5) * 2.2); x.scale(1, .52 + r() * .25);
      x.fillStyle = `rgb(${v},${v},${v})`; x.beginPath(); x.moveTo(-s, 0); x.quadraticCurveTo(-s * .2, -s * .95, s * 1.15, 0); x.quadraticCurveTo(-s * .2, s * .95, -s, 0); x.fill(); x.strokeStyle = `rgba(255,255,255,.28)`; x.lineWidth = 1.6; x.beginPath(); x.moveTo(-s, 0); x.lineTo(s, 0); x.stroke(); x.restore(); }
    x.restore(); }
  const t = new T.CanvasTexture(c); t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; return t;
}
function cards(g, r, cx, cy, cz, rx, ry, n, size, cols) { // 수관 표면 가까이에 잎 뭉치 판을 심는다. 법선은 수관 중심에서 바깥쪽
  for (let k = 0; k < n; k++) { const u = r() * 2 - 1, a = r() * 6.28318, s = Math.sqrt(1 - u * u), d = .55 + .45 * Math.sqrt(r()), D = new T.Vector3(s * Math.cos(a), u, s * Math.sin(a)), P = [cx + D.x * rx * d, cy + D.y * ry * d, cz + D.z * rx * d];
    const f = new T.Vector3(r() - .5, r() * .6 - .3, r() - .5).addScaledVector(D, .7).normalize(), e = new T.Vector3(r() - .5, r() - .5, r() - .5).cross(f).normalize(), h = new T.Vector3().crossVectors(f, e), z = size * (.75 + r() * .5) / 2, q = r() * 4 | 0, U = (q & 1) * .5, V = (q >> 1) * .5;
    const pt = (i, j) => [P[0] + e.x * i * z + h.x * j * z, P[1] + e.y * i * z + h.y * j * z, P[2] + e.z * i * z + h.z * j * z], nn = [D.x, D.y * .8 + .25, D.z], c = hex(cols[r() * cols.length | 0]).map(v => v * (.62 + .38 * d) * (.8 + .25 * (u * .5 + .5)));
    g.quad(pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1), nn, c, M.leafcard, [[U, V], [U + .5, V], [U + .5, V + .5], [U, V + .5]]); }
}
function leafTree(g, r, x, z, h) {
  const bark = 0x5a4a3c, lean = (r() - .5) * .4, tz = z + (r() - .5) * .4; limb(g, [[x,.0,z],[x,.12,z],[x,.4,z],[x+lean*.2,h*.15,z],[x+lean*.4,h*.28,(z*2+tz)/3],[x+lean*.8,h*.42,tz],[x+lean,h*.62,tz]], [.30,.24,.19,.165,.15,.10,.04], bark, M.bark, 14);
  const cols = r() < .25 ? [0x76823f, 0x858c40, 0x66763a] : [0x4c6a36, 0x58783c, 0x425e32, 0x647f42];
  const L = [[0, .74, 0, .23]]; for (let k = 0; k < 5; k++) { const a = k * 1.2566 + r(), q = .15 + r() * .06; L.push([Math.cos(a) * q, .56 + r() * .13, Math.sin(a) * q, .16 + r() * .05]); }
  for (const [a, b, c, q] of L) { const p = [x + a * h, b * h, z + c * h]; if (a || c) limb(g, [[x + lean * .3, h * .25, z], [x + a * h * .35, h * .36, z + c * h * .35], [x + a * h * .8, b * h * .9, z + c * h * .8], p], [.085,.07,.045,.02], bark, M.bark, 8); cards(g, r, p[0], p[1], p[2], q * h, q * h * .82, 46, h * .135, cols); }
}
function bush(g, r, x, z, s) { cards(g, r, x, s * .5, z, s * .8, s * .55, 16, s * .75, [0x4d7a36, 0x5c8a3c, 0x3f6a30]); }
export const CHUNK = 64;
export function chunk(seed) { // 64m 길이의 거리 한 토막 (z: 0 ~ -64)
  const X = new Geo(), Y = rng(seed * 331 + 7), g = new Geo(), R = rng(seed * 977 + 13), pick = a => a[R() * a.length | 0], W = [0xf0c9a4,0xe58f73,0xd9d3c4,0x9fc4d8,0xf3e2b3,0xb9a4cf,0x8fbf9f,0xc7625a,0xe8e6e0,0x7f94b5], SC = [0xe02848,0x0b8fe0,0xf08a00,0x12a566,0x8a3ff0,0xe0208f,0x00a8b8];
  const pick2 = a => a[Y() * a.length | 0]; const park = seed % 4 === 3; X.at(7); X.rnd = Y; const XX = X; // X: 실사 단계부터 쓰는 모델
  const tree = (x, z, h) => {
    g.lv(0,1).box(x,h*.22,z,.28,h*.45,.28,0x7a5a3c); g.ball(x,h*.68,z,h*.3,0x4f9a4a,M.leaf,1);
    g.lv(2,3).cyl(x,h*.22,z,.2,h*.46,1,0x7d5a3a,0,8,.13); for (const [a,b,c,r] of [[0,.7,0,.27],[.16,.56,.1,.2],[-.16,.58,-.08,.21]]) g.ball(x+a*h,b*h,z+c*h,r*h,b>.6?0x58b04e:0x469a48,M.leaf,2);
    leafTree(X, X.rnd, x, z, h);
    g.at(7,10).cyl(x,h*.24,z,.19,h*.5,1,0x4c382a,0,10,.1); for (let k=0;k<9;k++) { const a=k*2.4, q=.19*Math.sqrt(k/9); g.ball(x+Math.cos(a)*q*h,h*(.55+.3*((k*5)%9)/9),z+Math.sin(a)*q*h,h*(.13+R()*.05),k%3?0x3f6b2c:0x56803a,M.leaf,2); }
  };
  for (const s of [-1, 1]) {
    // 가로등
    const lz = s < 0 ? [-16,-48] : [0.0,-32]; for (const z of lz) {
      g.lv(0,2).beam([s*8.6,0,z],[s*8.6,6.9,z],.16,0x6d737d); g.beam([s*8.6,6.9,z],[s*6.7,7.1,z],.14,0x6d737d); g.box(s*6.7,7.0,z,.7,.16,.3,0xfff0c0,M.lamp);
      g.lv(3).cyl(s*8.6,3.5,z,.11,7,1,0x4a5058,0,10,.07); g.cyl(s*8.6,.3,z,.2,.6,1,0x3a3f46,0,10); g.beam([s*8.6,6.9,z],[s*7.5,7.25,z],.09,0x4a5058); g.beam([s*7.5,7.25,z],[s*6.5,7.15,z],.09,0x4a5058); g.box(s*6.7,7.12,z,1.0,.1,.34,0x33373d); g.box(s*6.7,7.05,z,.8,.05,.26,0xffe2b0,M.lamp);
    }
    // 연석과 난간
    const rail = (x, y, w, h, c) => { for (let z=-2;z>-64;z-=4) g.box(x,y,z,w,h,4,c); }; // 도로가 휘므로 짧게 나눈다
    g.lv(0); rail(s*7.7,.05,.3,.26,0xc9c9c4); g.lv(4); for (let z=-4;z>-64;z-=8) g.box(s*7.6,.012,z,.36,.02,.7,0x202124);
    if (park || R() < .4) { g.lv(1); for (let z=-2;z>-64;z-=4) g.box(s*8.05,.5,z,.07,.8,.07,0xd7dbe0); rail(s*8.05,.88,.06,.07,0xd7dbe0); g.lv(3); rail(s*8.05,.55,.05,.05,0xd7dbe0); }
    // 전봇대와 전선
    if (s > 0) for (const z of [-20,-52]) { g.lv(1).cyl(s*11.3,4.6,z,.17,9.2,1,0x9a958c,0,8,.12); g.box(s*11.3,8.4,z,2.0,.1,.1,0x6b6560); g.lv(3).cyl(s*11.3,7.3,z+.35,.26,.8,1,0x7a7f86,0,12); g.lv(1);
      for (const x of [-.85,0,.85]) for (let k=0;k<6;k++) { const y=t=>8.5-3.6*t*(1-t); g.beam([s*11.3+x,y(k/6),z-k*32/6],[s*11.3+x,y((k+1)/6),z-(k+1)*32/6],.035,0x2c2c30,M.rubber); } }
    // 최고 단계 전용: 볼라드, 화단, 배수구
    for (let z=-3;z>-64;z-=6.4) if (!park) { X.cyl(s*8.15,.62,z+1.5,.055,.9,1,0x8c9298,M.chrome,12); X.cyl(s*8.15,1.08,z+1.5,.062,.05,1,0x2b2e33,0,12); X.cyl(s*8.15,.9,z+1.5,.058,.09,1,0xe8c43a,0,12); }
    for (let z=-4;z>-64;z-=16) for (let k=0;k<7;k++) X.box(s*7.38,.012,z-k*.09,.42,.016,.045,0x3a3c40,M.chrome);
    if (park) { for (let k=0;k<46;k++) bush(X, Y, s*(9.6+Y()*2.6), -Y()*64, .55+Y()*.6); }
    if (park) {
      for (let k=0;k<13;k++) tree(s*(12.5+R()*20), -2-k*4.8-R()*2, 5+R()*4);
      g.at(6,10); for (let k=0;k<16;k++) g.ball(s*(11.8+R()*1.2),.35,-k*4-R()*3,.5+R()*.3,0x5a9a46,M.leaf,1,.8);
      const z=-20-R()*24, x=s*(24+R()*4), c=pick(W); g.seed=R()*250|0; g.lv(0).box(x,2.2,z,9,4.4,9,c,M.wall); g.lv(0); // 박공지붕 집
      const rc=hex(0xb5523c), q=(a,b,c2,d,n)=>g.quad(a,b,c2,d,n,rc,0); q([x-5,4.3,z+5],[x+5,4.3,z+5],[x+5,7,z],[x-5,7,z],[0,.87,.49]); q([x+5,4.3,z-5],[x-5,4.3,z-5],[x-5,7,z],[x+5,7,z],[0,.87,-.49]); q([x-5,4.3,z+5],[x-5,7,z],[x-5,7,z],[x-5,4.3,z-5],[-1,0,0]); q([x+5,4.3,z+5],[x+5,7,z],[x+5,7,z],[x+5,4.3,z-5],[1,0,0]);
      continue;
    }
    let z = 0; while (z > -58) {
      const d = Math.min(64 + z, 12 + R() * 10), h = 9 + R() ** 2 * 40, w = 13 + R() * 8, c = pick(W), x0 = 12.6 + R() * 1.6, x = s * (x0 + w/2), zc = z - d/2, sd = (q => h > 24 && q % 5 < 3 ? q - q % 7 + 7 : q % 7 ? q : q + 1)(Math.max(2, R() * 240 | 0)), f = s * x0, gl = sd % 7 === 0; g.seed = sd; const D = d - .6; // gl: 유리 외벽 건물
      g.lv(0).box(x,h/2,zc,w,h,D,c,M.wall);
      g.lv(1).box(x,h+.25,zc,w+.5,.5,D+.3,0x9b968e); 
      g.lv(3); g.box(f - s*.05,4.3,zc,.5,.35,D,0x6b665f); if (!gl) for (let y=7.4;y<h-2;y+=sd%2?3.2:6.4) g.box(f-s*.04,y,zc,.22,.14,D+.1,0xd9d4ca);
      g.lv(2).box(x-s*w*.1,h+1.4,zc,3.4,2.2,3.2,0xb8b2a8); g.lv(3).cyl(x+s*w*.2,h+1.5,zc+D*.2,1.1,1.9,1,sd%3?0xe8c23a:0x4aa0d8,0,14); // 옥탑과 물탱크
      g.lv(4); g.beam([x,h+2.5,zc],[x,h+6,zc],.07,0x44474c); g.beam([x-1,h+5,zc],[x+1,h+5,zc],.05,0x44474c);
      for (let k=0;k<Math.min(9,h/3);k++) { const y=5.6+(R()*(h-7)/3.2|0)*3.2, zz=zc+(R()-.5)*(D-2); if (gl) continue; g.box(f-s*.3,y,zz,.5,.62,.95,0xd4d6d8); g.cyl(f-s*.56,y,zz,.23,.03,0,0x4a4d52,0,12); } // 실외기
      if (!gl) for (const q of [-1,1]) g.box(f-s*.03,h/2,zc+q*(D/2-.18),.2,h,.3,0xcfc9bf);
      { // 최고 단계 전용: 발코니, 옥상 난간, 배관, 화분, 접시 안테나
        const fl = Math.floor((h - 6) / 3.2), bw = Math.min(D - 1.5, 4.4 + Y() * 4), bz = zc + (Y() - .5) * (D - bw - 1);
        if (!gl && sd % 3 !== 1) for (let k = 0; k < fl; k++) { const y = 3.72 + (k + 1) * 3.2; if (y > h - 3) break; X.box(f-s*.62,y,bz,1.24,.16,bw,0xb8b4ac); for (let j = 0; j <= bw / .14; j++) X.box(f-s*1.2,y+.55,bz-bw/2+j*.14,.022,.98,.022,sd%2?0x24262a:0xd2d5d8,M.chrome); X.box(f-s*1.2,y+1.06,bz,.06,.05,bw,sd%2?0x24262a:0xd2d5d8,M.chrome); for (const q of [-1,1]) X.box(f-s*.62,y+1.06,bz+q*bw/2,1.2,.05,.05,sd%2?0x24262a:0xd2d5d8,M.chrome); if (Y() < .55) { const zz = bz + (Y() - .5) * (bw - 1); X.box(f-s*1.0,y+.22,zz,.28,.28,.8,0x9a5a3c); cards(X, Y, f-s*1.0, y+.55, zz, .38, .3, 7, .5, [0x4d7a36,0x6a9340,0xb8485a]); } if (Y() < .4) { const zz = bz + (Y() - .5) * (bw - 2); X.box(f-s*.9,y+.9,zz,.02,.75,1.1,pick2([0xe9e6e0,0x7fa3c4,0xd98a7a])); } }
        for (let j = 0; j <= D / .9; j++) X.box(f+s*.12,h+.95,zc-D/2+j*.9,.035,.9,.035,0x9aa0a6,M.chrome); X.box(f+s*.12,h+1.4,zc,.05,.05,D,0x9aa0a6,M.chrome); X.box(f-s*.10,h+.12,zc,.5,.14,D+.3,0xd8d3c8);
        X.cyl(f-s*.12,h/2,zc+D/2-.7,.07,h,1,0x8f959b,0,10); for (let y = 2; y < h; y += 3) X.box(f-s*.09,y,zc+D/2-.7,.2,.05,.2,0x6b7076);
        if (Y() < .7) { const dz=zc+(Y()-.5)*D*.6, dy=h+1.55, dx=f+s*.3; lathe(X, dx, dy, dz, 2, [[.02,-.10,0xd9dbdd,M.metal],[.22,-.07,0xd9dbdd,M.metal],[.40,.03,0xd9dbdd,M.metal],[.41,.04,0xd9dbdd,M.metal],[.38,.03,0xc9ccd0,M.metal],[.2,-.05,0xc9ccd0,M.metal],[.01,-.08,0xc9ccd0,M.metal]], 28); X.beam([dx,dy-.05,dz-.08],[dx,h+.4,dz-.12],.05,0x8f959b,M.metal); X.beam([dx,dy-.36,dz],[dx,dy,dz+.38],.02,0x8f959b,M.metal); X.box(dx,dy,dz+.40,.07,.07,.10,0x2b2d31,M.metal); } X.box(f-s*.5,3.32,zc,1.0,.10,D,0x4a4d52); for (let j=0;j<D/2.2;j++) X.box(f-s*.5,3.26,zc-D/2+1.1+j*2.2,.5,.03,.18,0xfff2d8,M.lamp);
      }
      if (h > 18) { const ww = w * .62, y = h - 5.2, t = uvWall(gl ? 1 : sd & 3), zf = zc + D/2 + (gl ? .03 : .33); if (!gl) { X.box(x, y+ww*.142, zc+D/2+.16, ww+.7, ww*.293+.5, .30, 0xe9e8e2, M.matte); X.box(x, y+ww*.293+.33, zc+D/2+.19, ww+.8, .10, .38, 0x5a5d62, M.matte); } X.quad([x-ww/2,y,zf],[x+ww/2,y,zf],[x+ww/2,y+ww*.293,zf],[x-ww/2,y+ww*.293,zf],[0,0,1],[1,1,1],M.decal,t); }
      // 간판: 가로와 세로
      const n = d > 15 ? 2 : 1; for (let k=0;k<n;k++) { const zz=zc+(n>1?(k-.5)*D*.5:0), L=Math.min(6.2,D/n-.8), kx=R()*15|0, col=pick(SC), X=f-s*.36;
        { XX.box(f-s*.2,3.75,zz,.32,1.30,L+.1,0x2b2d31,M.metal); const e=f-s*.37, uv=uvSign(kx); XX.quad([e,3.12,zz-s*L/2],[e,3.12,zz+s*L/2],[e,4.38,zz+s*L/2],[e,4.38,zz-s*L/2],[-s,0,0],[1,1,1],M.decal,uv); for (const y of [3.09,4.41]) XX.box(e,y,zz,.05,.05,L+.08,0x9aa0a6,M.metal); for (let j=0;j<3;j++) { const lz2=zz+(j-1)*L*.36; XX.beam([f-s*.3,4.45,lz2],[f-s*.85,4.62,lz2],.03,0x22242a,M.metal); XX.box(f-s*.88,4.60,lz2,.14,.07,.34,0x22242a,M.metal); }
          if (h > 9.5 && Y() < .8) { const t=uvText(Y()*8|0), ww=Math.min(3.6,D-1.6); XX.quad([f-s*.035,5.25,zz-s*ww/2],[f-s*.035,5.25,zz+s*ww/2],[f-s*.035,5.25+ww*.19,zz+s*ww/2],[f-s*.035,5.25+ww*.19,zz-s*ww/2],[-s,0,0],[1,1,1],M.decal,t); }
          for (let j=0;j<3;j++) if (Y()<.6) { const q=zz-s*(L/2-.5)+s*(Y()*1.6), y=1.1+Y()*.7; XX.quad([f-s*.03,y,q-s*.24],[f-s*.03,y,q+s*.24],[f-s*.03,y+.68,q+s*.24],[f-s*.03,y+.68,q-s*.24],[-s,0,0],[1,1,1],M.decal,uvPost(Y()*8|0)); }
          if (Y()<.45) { const bz=zz+(Y()-.5)*L; XX.box(f-s*1.0,.72,bz,.05,1.0,.62,0x2b2d31,M.metal); for (const q of [1,-1]) XX.quad([f-s*1.0-.03*q,.26,bz-.28*-q],[f-s*1.0-.03*q,.26,bz+.28*-q],[f-s*1.0-.03*q,1.18,bz+.28*-q],[f-s*1.0-.03*q,1.18,bz-.28*-q],[-q,0,0],[1,1,1],M.decal,uvPost(Y()*8|0)); } }
        g.at(1,10).box(f-s*.2,3.75,zz,.3,1.35,L+.1,0x3a3d44); const p0=[X,3.15,zz-s*L/2], p1=[X,3.15,zz+s*L/2]; g.quad(p0,p1,[p1[0],4.35,p1[2]],[p0[0],4.35,p0[2]],[-s,0,0],hex(col),M.sign,hUV(kx));
        g.lv(3); const ac=pick([0xd94b3c,0x2f8f6a,0x3a6fc4]); g.quad([f,3.05,zz-L/2],[f,3.05,zz+L/2],[f-s*1.3,2.55,zz+L/2],[f-s*1.3,2.55,zz-L/2],[-s*.36,.93,0],hex(ac),0); }
      if (h > 13 && R() < .85) { const kx=R()*15|0, col=pick(SC), zz=zc+(R()-.5)*D*.7, H=5.2, y=6.2, w2=1.35, X=f-s*1.05; g.lv(1).box(X,y+H/2,zz,w2+.12,H+.12,.3,0x2c2e34);
        for (const q of [1,-1]) g.quad([X-q*w2/2,y,zz+q*.17],[X+q*w2/2,y,zz+q*.17],[X+q*w2/2,y+H,zz+q*.17],[X-q*w2/2,y+H,zz+q*.17],[0,0,q],hex(col),M.sign,vUV(kx)); g.lv(3).box(f-s*.2,y+.5,zz,.5,.1,.1,0x55585e); g.box(f-s*.2,y+H-.5,zz,.5,.1,.1,0x55585e); }
      if (R() < .6) { const nc=pick([0x18d8ff,0xff2a90,0x9a4bff,0xffb020,0x30ffa0]); g.lv(5); g.box(f-s*.12,h-.2,zc,.1,.12,D,nc,M.neon); if (R()<.6) for (const q of [-1,1]) g.box(f-s*.16,h/2+2,zc+q*(D/2-.05),.1,h-4.4,.1,nc,M.neon); }
      z -= d;
    }
    for (let k=0;k<3;k++) { const zz=-8-k*21-R()*4; g.seed=0; const th=4.2+R()*1.4; if (k === 2 && [2, 5, 12].includes(seed)) continue; tree(s*9.7,zz,th); g.lv(4).box(s*9.7,.19,zz,1.3,.04,1.3,0x3a3026); }
    if (!park) for (let k=0;k<2;k++) { const zz=-16-k*21-Y()*5; X.box(s*9.0,.36,zz,.8,.42,3.2,0x8a8378); for (let j=0;j<6;j++) bush(X, Y, s*9.0, zz-1.35+j*.54, .72); }
    g.lv(3); if (R()<.6) { const zz=-10-R()*40; g.box(s*9.3,.62,zz,.5,.8,.5,0x2f7d4f); g.lv(4).cyl(s*9.0,.5,zz+4,.16,.7,1,0xd8372c,0,12); }
  }
  // 사람들과 버스 정류장
  for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { const x = s*(8.9+R()*2.6), z = -4-k*12-R()*9, c = pick([0xd8453a,0x2f6fd0,0xf0c040,0x3aa06a,0x8a5ac0,0xe8e6e0,0x30343c]), pc = pick([0x2b3350,0x4a4a50,0x8a7a60]), sk = pick([0xf0c8a0,0xd8a47c]), w = .16+R()*.14; g.seed = 0;
    g.at(0,1); g.beam([x,.85,z],[x,1.42,z],.05,0x333333); g.beam([x,.87,z],[x-.05,.17,z-w],.05,0x333333); g.beam([x,.87,z],[x+.05,.17,z+w],.05,0x333333); g.beam([x,1.35,z],[x-.1,.9,z+w],.04,0x333333); g.beam([x,1.35,z],[x+.1,.9,z-w],.04,0x333333); g.ball(x,1.62,z,.17,0xffffff,0,1);
    g.at(2,6); g.box(x,1.2,z,.44,.62,.26,c); g.beam([x-.1,.95,z],[x-.1,.17,z-w],.17,pc); g.beam([x+.1,.95,z],[x+.1,.17,z+w],.17,pc); g.beam([x-.27,1.45,z],[x-.29,.92,z+w],.11,c); g.beam([x+.27,1.45,z],[x+.29,.92,z-w],.11,c); g.ball(x,1.67,z,.15,sk,0,1); g.ball(x,1.73,z+.03,.155,0x2a2220,0,1,.8);
    walker(X, Y, x, z, Y() < .5 ? 1 : -1, Y() < .25); if (Y() < .3) walker(X, Y, x + .62, z + .1, 1, 0);
    g.at(7,10); g.cyl(x,1.26,z,.17,.46,1,c,0,16,.21); g.cyl(x,1.0,z,.165,.14,1,pc,0,16,.17); g.ball(x,1.46,z,.205,c,0,2,.42); for (const q of [-1,1]) { g.beam([x+q*.09,.98,z],[x+q*.09,.56,z+q*w*.35],.135,pc); g.beam([x+q*.09,.58,z+q*w*.35],[x+q*.09,.2,z+q*w],.105,pc); g.box(x+q*.09,.2,z+q*w-.05,.09,.08,.25,0x1c1c20); g.beam([x+q*.22,1.44,z],[x+q*.25,1.16,z-q*w*.5],.085,c); g.beam([x+q*.25,1.17,z-q*w*.5],[x+q*.23,.92,z-q*w*1.1],.065,sk); }
    g.cyl(x,1.54,z,.05,.12,1,sk,0,10); g.ball(x,1.68,z,.105,sk,0,2,1.2); g.ball(x,1.72,z+.022,.113,pick([0x1c1614,0x3a2a1e,0x6a4a2c]),0,2,1.05); if (R()<.4) g.box(x,1.24,z+.2,.26,.36,.14,pick([0x303848,0xa03828]));
  }
  if (seed % 4 !== 3) { const s = seed % 2 ? 1 : -1, z = -38, x = s*10.6; g.seed = 0; g.at(1); g.box(x,2.55,z,1.7,.1,4.4,0x3a4048); for (const q of [-1,1]) g.beam([x+s*.7,.17,z+q*2],[x+s*.7,2.55,z+q*2],.09,0x3a4048); g.box(x+s*.4,.6,z,.45,.07,2.6,0xb08050); g.at(2).box(x+s*.72,1.4,z,.04,1.8,4.0,0x9fc0cc,M.glass); g.quad([x-.7,.5,z+2.25],[x+.6,.5,z+2.25],[x+.6,2.3,z+2.25],[x-.7,2.3,z+2.25],[0,0,1],hex(0x1a7fd0),M.sign,vUV(5)); X.quad([x-.62,.58,z+2.27],[x+.52,.58,z+2.27],[x+.52,2.22,z+2.27],[x-.62,2.22,z+2.27],[0,0,1],[1,1,1],M.decal,uvPost(seed%8)); g.box(x-.05,1.4,z+2.18,1.4,1.95,.1,0x2c3036); }
  if (seed % 5 === 1) { // 도로 안내판
    g.seed = 0; g.lv(0); g.beam([8.4,0,-58],[8.4,7.6,-58],.24,0x8b9097); g.beam([8.4,7.4,-58],[.4,7.4,-58],.2,0x8b9097); g.box(3.6,6.9,-57.8,5.4,2.0,.12,0x12804a); X.quad([.7,5.98,-57.73],[6.5,5.98,-57.73],[6.5,7.82,-57.73],[.7,7.82,-57.73],[0,0,1],[1,1,1],M.decal,uvRoad(seed>>1&1)); for (const y of [6.3,7.5]) X.box(3.6,y,-57.9,5.7,.09,.09,0x8b9097,M.metal); g.at(1,10); g.box(2.4,7.15,-57.72,2.0,.32,.03,0xffffff); g.box(2.4,6.6,-57.72,1.4,.22,.03,0xffffff); g.beam([5.0,6.3,-57.72],[5.0,7.4,-57.72],.13,0xffffff); g.beam([5.0,7.45,-57.72],[4.6,7.05,-57.72],.13,0xffffff); g.beam([5.0,7.45,-57.72],[5.4,7.05,-57.72],.13,0xffffff);
  }
  if (park) signal(X, -9.8);
  if ([2, 5, 12].includes(seed)) footbridge(g, X, -60, seed & 1);
  else for (const s of [-1, 1]) for (let k = 0; k < 3; k++) if (Y() < .55) { const zz = -9 - k * 20 - Y() * 6; for (let j = 0; j < 1 + Y() * 3; j++) scooter(X, Y, s * 11.7, zz - j * .95, s * (1.35 + Y() * .3)); }
  return [g.build(), X.build()];
}
export function ground() { // 플레이어를 따라다니는 바닥
  const g = new Geo(), strip = (x0, x1, y, m, c, nx) => { c = hex(c); const N = 90; for (let k=0;k<N;k++) { const z = t => 25 - 465 * Math.pow(t / N, 1.6); for (let j=0;j<nx;j++) { const a = x0 + (x1-x0)*j/nx, b = x0 + (x1-x0)*(j+1)/nx; g.quad([a,y,z(k)],[b,y,z(k)],[b,y,z(k+1)],[a,y,z(k+1)],[0,1,0],c,m); } } };
  strip(-7.65,7.65,0,M.road,0x606268,2); for (const s of [-1,1]) { const a = s*7.7, b = s*12.4, c = s*160; strip(Math.min(a,b),Math.max(a,b),.17,M.walk,0xcfc9bd,1); strip(Math.min(b,c),Math.max(b,c),.12,M.ground,0x93b56a,2); }
  return g.build();
}
