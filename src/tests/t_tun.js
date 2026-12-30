// The computed tunnel echo, looked at as numbers: build time, first reflections, how the energy is spread over time,
// how long each band takes to die away, level per band, left/right likeness and any repeating (flutter) pattern.
// node t_tun.js ['{json options}']
const C = require('../load.js');
const fs = 44100, opt = process.argv[2] ? JSON.parse(process.argv[2]) : {};
const t0 = Date.now(), [L, R] = C.tunnelResponse(fs, opt), ms = Date.now() - t0, n = L.length;
function fft(re, im) {
  const N = re.length; for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= N; len <<= 1) { const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < N; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const a = i + k, b = a + len / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
const db = x => (10 * Math.log10(x + 1e-30)).toFixed(1);
let eL = 0, eR = 0, x = 0, pk = 0; for (let i = 0; i < n; i++) { eL += L[i] * L[i]; eR += R[i] * R[i]; x += L[i] * R[i]; pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); }
console.log(`built in ${ms} ms | ${(n / fs).toFixed(2)} s | energy L ${eL.toFixed(3)} R ${eR.toFixed(3)} | largest sample ${pk.toFixed(3)} | left/right likeness ${(x / Math.sqrt(eL * eR)).toFixed(3)}`);
// first arrivals (left): the largest samples in the first 90 ms
const first = []; for (let i = 1; i < 0.09 * fs; i++) if (Math.abs(L[i]) > 0.4 * pk && Math.abs(L[i]) >= Math.abs(L[i - 1]) && Math.abs(L[i]) >= Math.abs(L[i + 1])) first.push((i / fs * 1000).toFixed(1) + 'ms ' + L[i].toFixed(3));
console.log('first reflections (left):', first.slice(0, 12).join(', '));
const W = [[0, 0.03], [0.03, 0.06], [0.06, 0.12], [0.12, 0.25], [0.25, 0.5], [0.5, 1], [1, 1.5], [1.5, 2.2]];
console.log('energy over time (dB of the whole):', W.map(([a, b]) => { let e = 0; for (let i = Math.round(a * fs); i < Math.min(n, Math.round(b * fs)); i++) e += L[i] * L[i]; return `${a * 1000}-${b * 1000}ms ${db(e / eL)}`; }).join(' | '));
// time to die away per band: energy per band from short spectra (2048 points, step 256), summed backwards, fitted between -5 and -25 dB
{
  const F = 2048, H = 256, frames = Math.floor((n - F) / H), cuts = [0, 250, 1000, 3000, 7000, 20000], names = ['<250', '250-1k', '1k-3k', '3k-7k', '>7k'];
  const E = names.map(() => new Float64Array(frames)), re = new Float64Array(F), im = new Float64Array(F);
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < F; i++) { re[i] = L[f * H + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / F)); im[i] = 0; }
    fft(re, im);
    for (let b = 0; b < 5; b++) { let e = 0; for (let k = Math.max(1, Math.round(cuts[b] * F / fs)); k < Math.round(cuts[b + 1] * F / fs); k++) e += re[k] * re[k] + im[k] * im[k]; E[b][f] = e; }
  }
  console.log('time to die away (60 dB):', names.map((nm, b) => {
    const edc = new Float64Array(frames); let acc = 0; for (let f = frames - 1; f >= 0; f--) { acc += E[b][f]; edc[f] = acc; }
    let i5 = -1, i25 = -1; for (let f = 0; f < frames; f++) { const d = 10 * Math.log10(edc[f] / edc[0] + 1e-30); if (i5 < 0 && d <= -5) i5 = f; if (d <= -25) { i25 = f; break; } }
    return `${nm} ${(3 * (i25 - i5) * H / fs).toFixed(2)}s`;
  }).join(' | '));
}
// level over frequency
const N = 262144, re = new Float64Array(N), im = new Float64Array(N); re.set(L); fft(re, im);
const B = [[20, 60], [60, 120], [120, 250], [250, 500], [500, 1000], [1000, 2000], [2000, 4000], [4000, 8000], [8000, 16000]];
let mx = 0, mxf = 0; for (let k = 1; k < N / 2; k++) { const m = re[k] * re[k] + im[k] * im[k]; if (m > mx) { mx = m; mxf = k * fs / N; } }
console.log('level by band (dB, 0 = as loud as dry):', B.map(([a, b]) => { let s = 0, c = 0; for (let k = Math.round(a * N / fs); k < Math.round(b * N / fs); k++) { s += re[k] * re[k] + im[k] * im[k]; c++; } return `${a}-${b} ${db(s / c)}`; }).join(' | '));
console.log(`steady (0 Hz) gain ${db(re[0] * re[0] + im[0] * im[0])} dB | strongest single frequency ${db(mx)} dB at ${Math.round(mxf)} Hz`);
// repeating pattern: self-likeness of the loudness curve between 80 and 700 ms, at shifts of 4 to 120 ms
const s0 = Math.round(0.08 * fs), s1 = Math.round(0.7 * fs), hop = 22, M = Math.floor((s1 - s0) / hop), env = new Float64Array(M);
for (let j = 0; j < M; j++) { let e = 0; for (let i = 0; i < hop * 2; i++) { const v = L[s0 + j * hop + i]; e += v * v; } env[j] = Math.sqrt(e); }
const sm = new Float64Array(M); for (let j = 0; j < M; j++) { let s = 0, c = 0; for (let k = Math.max(0, j - 200); k < Math.min(M, j + 200); k++) { s += env[k]; c++; } sm[j] = env[j] / (s / c) - 1; }
let best = 0, bl = 0, v0 = 0; for (let j = 0; j < M; j++) v0 += sm[j] * sm[j];
for (let lag = Math.round(0.004 * fs / hop); lag < Math.round(0.12 * fs / hop); lag++) { let s = 0; for (let j = 0; j + lag < M; j++) s += sm[j] * sm[j + lag]; const r = s / v0; if (r > best) { best = r; bl = lag * hop / fs * 1000; } }
console.log(`strongest repeat in the loudness curve: ${best.toFixed(3)} at ${bl.toFixed(1)} ms (below about 0.15 no rhythm stands out)`);
for (const a of [0.25, 0.5, 0.75, 1]) { const m = C.tunnelMix(a); console.log(`amount ${a * 100}%: dry ×${m.dry.toFixed(3)}, echo ×${m.wet.toFixed(3)} (${(20 * Math.log10(m.wet / m.dry)).toFixed(1)} dB against dry)`); }
