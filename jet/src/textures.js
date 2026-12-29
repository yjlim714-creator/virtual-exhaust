import * as THREE from 'three';
import { rng, clamp } from './noise.js';
// 가까이서 보이는 표면 질감: R 갈라진 바위 높이, G 풀, BA 바위 노멀. 전부 이음매 없이 반복된다
export function detailTexture(n, aniso) {
  const r = rng(4242), H = new Float32Array(n * n);
  const lat = k => { const a = new Float32Array(k * k); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  for (let o = 0, k = 4; k <= n / 4; k *= 2, o++) {
    const a = lat(k), amp = .55 ** o; for (let y = 0; y < n; y++) { const v = y / n * k, y0 = v | 0; let f = v - y0; f = f * f * (3 - 2 * f); const A = y0 * k, B = (y0 + 1) % k * k; for (let x = 0; x < n; x++) { const u = x / n * k, x0 = u | 0, x1 = (x0 + 1) % k; let e = u - x0; e = e * e * (3 - 2 * e); const q = (a[A + x0] * (1 - e) + a[A + x1] * e) * (1 - f) + (a[B + x0] * (1 - e) + a[B + x1] * e) * f; H[y * n + x] += amp * (1 - Math.abs(q * 2 - 1)) * .55; } }
  }
  const cell = (k, amp, w) => { const px = lat(k), py = lat(k), hh = lat(k); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = y * n + x, u = x / n * k + H[q] * .35, v = y / n * k * 1.0 + H[q] * .3, cx = Math.floor(u), cy = Math.floor(v); let a = 9, b = 9, id = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = cx + i, Y = cy + j, g = ((Y % k + k) % k) * k + (X % k + k) % k, dx = X + px[g] - u, dy = Y + py[g] - v, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; id = g; } else if (d < b) b = d; } const e = Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) / w); H[q] += amp * (e * .7 + hh[id] * .6); } };
  cell(7, .5, .16); cell(23, .26, .2);
  let lo = 1e9, hi = -1e9; for (const v of H) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < H.length; i++) H[i] = (H[i] - lo) / (hi - lo);
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#555'; g.fillRect(0, 0, n, n); g.lineCap = 'round';
  for (let i = 0, N = n * 34; i < N; i++) { const t = i / N, l = 40 + t * 70 + r() * 95 | 0, x = r() * n, y = r() * n, a = -1.57 + (r() - .5) * 2.4, L = n * (.006 + r() * .015), ex = Math.cos(a) * L, ey = Math.sin(a) * L; g.strokeStyle = `rgb(${l},${l},${l})`; g.lineWidth = n / 1024 * (.8 + r() * 1.5); for (const ox of [0, x + ex < 9 ? n : x > n - 20 ? -n : 0]) for (const oy of [0, y + ey < 9 ? n : 0]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + ex * .5, y + oy + ey * .7, x + ox + ex, y + oy + ey); g.stroke(); if (!oy) break; } }
  const G = g.getImageData(0, 0, n, n).data, D = new Uint8Array(n * n * 4), at = (x, y) => H[((y + n) % n) * n + (x + n) % n], k = n / 1024 * 3.6;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; D[i] = H[i >> 2] * 255; D[i + 1] = G[i]; D[i + 2] = clamp(.5 - (at(x + 1, y) - at(x - 1, y)) * k, 0, 1) * 255; D[i + 3] = clamp(.5 - (at(x, y + 1) - at(x, y - 1)) * k, 0, 1) * 255; }
  const t = new THREE.DataTexture(D, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t;
}
