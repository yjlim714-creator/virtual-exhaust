// 그릴 양 줄이기: 같은 점들을 쓰면서 삼각형 목록만 다르게 한 묶음을 미리 만든다
//  all  전부 (화풍이 바뀌는 순간)   lo  앞 단계(0~6)용   hi[0..2]  실사 단계(7~9)용, 멀수록 성기게
import * as T from './three.module.min.js';

const CUT = [10, 16, 17, 20]; // 구멍이 뚫리는 재질(잎, 철망, 그림). 나머지는 가려진 곳을 건너뛸 수 있게 따로 모은다
export const EMPTY = new T.BufferGeometry();

function pack(src, ix) { // 재질별로 나눠 담는다: 0 막힌 면, 1 구멍 뚫린 면
  const a = src.attributes.aM.array, V = src.attributes.position.count, out = V > 65535 ? new Uint32Array(ix.length) : new Uint16Array(ix.length); let n = 0;
  const isCut = new Uint8Array(256); for (const m of CUT) isCut[m] = 1;
  for (const c of [0, 1]) { for (let i = 0; i < ix.length; i += 3) if (isCut[a[ix[i] * 4]] === c) { out[n++] = ix[i]; out[n++] = ix[i+1]; out[n++] = ix[i+2]; } if (!c) pack.o = n; }
  const g = new T.BufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
  g.setIndex(new T.BufferAttribute(out, 1)); if (pack.o) g.addGroup(0, pack.o, 0); if (n > pack.o) g.addGroup(pack.o, n - pack.o, 1); return g;
}
function cluster(src, ix, cell) { // 한 칸(cell) 안의 점들을 하나로 모으고, 찌그러져 사라진 삼각형을 뺀다
  const p = src.attributes.position.array, nr = src.attributes.normal.array, a = src.attributes.aM.array, col = src.attributes.aC.array, V = src.attributes.position.count;
  let size = 1024; while (size < V * 2) size *= 2; const key1 = new Int32Array(size), key2 = new Int32Array(size), val = new Int32Array(size).fill(-1), rep = new Int32Array(V).fill(-1), q = 1 / cell;
  const find = v => { const x = Math.floor(p[v*3] * q) + 2048, y = Math.floor(p[v*3+1] * q) + 64, z = Math.floor(p[v*3+2] * q) + 2048, o = (nr[v*4] > 9000 ? 2 : nr[v*4] < -9000 ? 1 : 0) * 9 + (nr[v*4+1] > 9000 ? 2 : nr[v*4+1] < -9000 ? 1 : 0) * 3 + (nr[v*4+2] > 9000 ? 2 : nr[v*4+2] < -9000 ? 1 : 0);
    const k1 = (x << 16) ^ (z & 65535), k2 = (((y << 5) | o) << 14) ^ (a[v*4] << 9) ^ ((col[v*4] >> 6) << 6 | (col[v*4+1] >> 6) << 3 | col[v*4+2] >> 6);
    let h = (Math.imul(k1, 73856093) ^ Math.imul(k2, 19349663)) >>> 0; h = (h ^ (h >>> 15)) & (size - 1); while (val[h] >= 0) { if (key1[h] === k1 && key2[h] === k2) return val[h]; h = (h + 1) & (size - 1); } key1[h] = k1; key2[h] = k2; return val[h] = v; };
  const out = [], r = v => rep[v] < 0 ? rep[v] = find(v) : rep[v], keep = new Uint8Array(256); for (const m of CUT) keep[m] = 1; // 잎과 그림은 모양이 무늬에 달려 있어 그대로 둔다
  for (let i = 0; i < ix.length; i += 3) { const u = ix[i], v = ix[i+1], w = ix[i+2]; if (keep[a[u*4]]) { out.push(u, v, w); continue; } const A = r(u), B = r(v), C = r(w); if (A !== B && B !== C && A !== C) out.push(A, B, C); }
  return out;
}
const cache = new WeakMap();
export function levels(geo, cells) {
  let L = cache.get(geo); if (L) return L; const ix = geo.index.array, a = geo.attributes.aM.array, lo = [], hi = [];
  for (let i = 0; i < ix.length; i += 3) { const k = ix[i] * 4, l = a[k+1], h = a[k+2] === 8 ? 9 : a[k+2] > 9 ? 6 : a[k+2]; if (l <= 6 && l <= h) lo.push(ix[i], ix[i+1], ix[i+2]); if (h >= 7 && l <= 9) hi.push(ix[i], ix[i+1], ix[i+2]); }
  L = { all: lo.length ? pack(geo, ix) : null, lo: lo.length ? pack(geo, lo) : EMPTY, hi: [pack(geo, hi), ...cells.map(c => pack(geo, cluster(geo, hi, c)))] }; if (!L.all) L.all = L.hi[0]; while (L.hi.length < 3) L.hi.push(L.hi.at(-1)); cache.set(geo, L); return L;
}
