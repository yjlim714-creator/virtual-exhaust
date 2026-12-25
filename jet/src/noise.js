// 결정적(시드 고정) 노이즈와 난수. 지형 높이를 충돌 판정과 화면이 똑같이 쓴다.
const P = new Uint8Array(512), G = new Float32Array(512);
export function seedNoise(seed) {
  const r = rng(seed), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) { P[i] = p[i & 255]; G[i] = P[i] / 255; }
}
export function rng(a) {
  a = (a ^ 0x9e3779b9) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 값 노이즈 0..1
export function noise(x, y) {
  const xf = Math.floor(x), yf = Math.floor(y);
  let fx = x - xf, fy = y - yf;
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const X = xf & 255, Y = yf & 255, A = P[X] + Y, B = P[(X + 1) & 255] + Y;
  const a = G[A], b = G[B], c = G[P[X] + ((Y + 1) & 255)], d = G[P[(X + 1) & 255] + ((Y + 1) & 255)];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbm(x, y, o) {
  let v = 0, a = 0.5, n = 0;
  for (let i = 0; i < o; i++) { v += a * noise(x, y); n += a; a *= 0.5; const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6 + 17.3; x = t + 5.1; }
  return v / n;
}
export function ridged(x, y, o) {
  let v = 0, a = 0.5, n = 0, w = 1;
  for (let i = 0; i < o; i++) {
    let r = 1 - Math.abs(noise(x, y) * 2 - 1); r *= r; v += a * r * w; n += a; w = Math.min(1, r * 1.6); a *= 0.5;
    const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6 + 9.7; x = t + 3.3;
  }
  return v / n;
}
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
