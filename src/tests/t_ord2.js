// Engine orders in the sound at steady full throttle. node t_ord2.js <engine> <exhaust> [rpm list] ; env SYN, ENG (json overrides), XMIX, LUMP
const path = require('path'), C = require('../load.js'), W = require('../wav.js');
const key = process.argv[2] || 'v12', ex = process.argv[3] || 'gintani', rpms = (process.argv[4] || '2000,4000,6000,8000').split(',').map(Number), fs = 44100;
const pr = C.exhaustPresets(key)[ex];
const FILES = { smooth: ['smooth_39.wav', 0.001], open1: ['minimal_muffling_01.wav', 0.01], open2: ['minimal_muffling_02.wav', 0.01] };
const { ir } = W.readIR(path.join(__dirname, '..', 'ir', FILES[process.env.IRKEY || pr.ir][0]), FILES[process.env.IRKEY || pr.ir][1]);
const ORD = key === 'v12' ? [1.5, 3, 4.5, 6, 9, 12, 15, 18, 24] : [0.5, 1, 1.5, 2, 2.5, 3, 4, 6, 8, 12];
console.log(key, ex, '| orders:', ORD.join(' '), '| then: share of power in whole multiples of half order up to 40, centroid Hz, raw peak (for ref)');
for (const rpm of rpms) {
  const host = new C.EngineHost(fs, Object.assign(C.engines()[key].params(), process.env.ENG ? JSON.parse(process.env.ENG) : {}), {});
  host.message({ t: 'exhaust', xmix: process.env.XMIX !== undefined ? +process.env.XMIX : pr.xmix, synth: Object.assign({}, pr.synth, process.env.SYN ? JSON.parse(process.env.SYN) : {}) });
  if (process.env.LUMP !== undefined) host.message({ t: 'lump', v: +process.env.LUMP });
  const s = host.ea.sim; s.ignition = true; s.pedal = +(process.env.PEDAL || 1); s.driveRpm = rpm; s.omega = rpm * Math.PI / 30;
  const N = Math.round(fs * 1.6), L = new Float64Array(N), R = new Float64Array(N); host.ea.render(L, R, N);
  const cL = W.convolveFFT(L, ir), cR = W.convolveFFT(R, ir), n0 = Math.round(fs * 0.8), n = N - n0, f0 = rpm / 60;
  const x = new Float64Array(n); let tot = 0, pk = 0, mean = 0;
  for (let i = 0; i < n; i++) { x[i] = cL[n0 + i] + cR[n0 + i]; mean += x[i] / n; const a = Math.abs(cL[n0 + i] * 1.3 + cR[n0 + i] * 0.7); if (a > pk) pk = a; }
  for (let i = 0; i < n; i++) { x[i] -= mean; tot += x[i] * x[i]; }
  const pw = o => { let c = 0, q = 0; const w = 2 * Math.PI * o * f0 / fs; for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n); c += x[i] * h * Math.cos(w * i); q += x[i] * h * Math.sin(w * i); } return (c * c + q * q) * 4 / (n * n) / 0.25 / 2 * n; };   // power of that line, same scale as tot
  const lines = ORD.map(pw), mx = Math.max(...lines); let harm = 0; for (let o = 0.5; o <= 40; o += 0.5) harm += pw(o);
  // centroid from a plain DFT at coarse resolution
  let num = 0, den = 0; for (let f = 50; f <= 8000; f += 25) { const p = pw(f / f0); num += f * p; den += p; }
  console.log(String(rpm).padStart(5), lines.map(v => (10 * Math.log10(v / mx + 1e-12)).toFixed(0).padStart(4)).join(''), ' |', (100 * harm / tot).toFixed(0).padStart(3) + '%', (num / den).toFixed(0).padStart(5), pk.toExponential(2));
}
