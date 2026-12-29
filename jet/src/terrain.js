import { noise, fbm, ridged, clamp, smooth } from './noise.js';
// 좌표계: s = 진행 거리(앞), u = 항로 중심에서 옆으로 떨어진 거리, x = 월드 가로 = path(s)+u
export const MOUNTAIN = 0, SEA = 1, CITY = 2, DESERT = 3;
export const CHUNK = 480;
const BLEND = 700;
export const route = { start: 0, a: 0, b: 0 };

export const path = s => 420 * Math.sin(s / 2100 + route.a) + 150 * Math.sin(s / 870 + route.b);
export const pathD = s => 0.2 * Math.cos(s / 2100 + route.a) + 0.1724 * Math.cos(s / 870 + route.b);

// 구간 i의 시작 지점. 속도가 붙는 만큼 구간도 길어진다.
export const zoneStart = i => i <= 0 ? 0 : 6240 * i + 720 * i * (i - 1);
export function zoneAt(s) { let i = 0; while (zoneStart(i + 1) <= s) i++; return i; }
export const zoneType = i => (i + route.start) % 4;
export const zoneLoop = i => Math.floor((i + route.start) / 4);

const W = [0, 0, 0, 0];
export function weights(s, out = W) {
  out[0] = out[1] = out[2] = out[3] = 0;
  const i = zoneAt(s), e = zoneStart(i + 1), b = zoneStart(i);
  let t = 0, j = i;
  if (e - s < BLEND) { t = 0.5 * smooth(s, e - BLEND, e + BLEND) * 2; j = i + 1; }
  else if (i > 0 && s - b < BLEND) { t = 1 - smooth(s, b - BLEND, b + BLEND); j = i - 1; }
  out[zoneType(i)] += 1 - t; out[zoneType(j)] += t;
  return out;
}
export const zoneFrac = s => { const i = zoneAt(s); return (s - zoneStart(i)) / (zoneStart(i + 1) - zoneStart(i)); };

export const riverU = s => 45 * Math.sin(s / 340) + 20 * Math.sin(s / 131);
export const valleyW = s => 100 + 75 * noise(s / 800, 3.7);
export const canyonK = s => { const f = zoneFrac(s); return smooth(f, 0.4, 0.5) * (1 - smooth(f, 0.78, 0.88)); };

function hMountain(x, u, s) {
  const au = Math.abs(u);
  const d = au - valleyW(s) + 55 * (noise(x / 150, s / 150) - 0.5);
  let h = 7 + 9 * noise(x / 110, s / 110);
  const r = Math.abs(u - riverU(s));
  if (r < 60) h -= 20 * (1 - smooth(r, 14, 52));
  if (d > 0) {
    const w = 1 - Math.exp(-d / 230), R = ridged(x / 1150, s / 1150, 5);
    h += w * (130 + 640 * R * (0.45 + 0.55 * w)) + w * 75 * (ridged(x / 210 + 9, s / 210, 3) - 0.35);
  }
  return h;
}
function hSea(x, u, s) {
  const k = smooth(Math.abs(u), 260, 620);
  if (k <= 0) return -40;
  const n = fbm(x / 900 + 40, s / 900, 4);
  const isl = Math.max(0, n - 0.56);
  return -40 + k * (isl > 0 ? 45 * smooth(isl, 0, 0.05) + isl * 1500 * (0.4 + 0.8 * ridged(x / 330, s / 330, 3)) : 0);
}
function hCity(x, u, s) {
  const au = Math.abs(u);
  if (au < 1700) return 5;
  return 5 + smooth(au, 1700, 3600) * 620 * ridged(x / 1400 + 3, s / 1400, 4);
}
const OA = 1900;
export const oasisAt = s => { const i = Math.floor(s / OA); return { s: i * OA + 1300, u: i & 1 ? 88 : -88 }; };
function hDesert(x, u, s) {
  const au = Math.abs(u), side = smooth(au, 110, 520);
  const wx = x + 90 * noise(x / 400, s / 400), ws = s + 160 * noise(x / 330 + 7, s / 330);
  let t = (ws * 0.92 + wx * 0.38) / 460; t -= Math.floor(t);
  const ridge = smooth(t, 0, 0.7) * (1 - smooth(t, 0.56, 1)) * 1.12;
  let h = 9 + ridge * (11 + 34 * side) * (0.45 + 0.9 * noise(x / 500 + 21, s / 500)) + 5 * noise(x / 60, s / 60) * side;
  const ck = canyonK(s);
  if (au > 150) {
    const m = fbm(x / 760 + 70, s / 760, 4);
    const mesa = smooth(m, 0.53, 0.575) * 120 + smooth(m, 0.6, 0.63) * 95 + smooth(m, 0.68, 0.7) * 70;
    h += mesa * smooth(au, 190, 380) * (1 - ck);
  }
  if (ck > 0) {
    const w = 78 + 50 * noise(s / 420, 8.1) + 46 * noise(x / 90, s / 90);
    const d = au - w;
    if (d > 0) h += ck * (smooth(d, 0, 26) * 62 + smooth(d, 34, 62) * 58 + smooth(d, 80, 120) * 60 + smooth(d, 100, 900) * 110 * fbm(x / 300, s / 300, 3));
  }
  if (au < 240 && ck < 1) { const o = oasisAt(s), d = Math.hypot(u - o.u, (s - o.s) * .8) + 14 * noise(x / 26, s / 26); if (d < 104) h += (-4 - h) * (1 - smooth(d, 34, 104)) * (1 - ck); }
  return h;
}
const FN = [hMountain, hSea, hCity, hDesert], TW = [0, 0, 0, 0];
export function height(x, s, w) {
  w = w || weights(s, TW);
  const u = x - path(s); let h = 0;
  for (let i = 0; i < 4; i++) if (w[i] > 0) h += w[i] * FN[i](x, u, s);
  return h;
}
export const surface = (x, s) => Math.max(0, height(x, s));
