// Pop volume: the same drive (idle, full throttle, lift) rendered once, then put through the output stage at several pop volumes.
// Reports the exhaust peak at full throttle, the pop peak after the lift, their ratio, and how often the soft limit is touched.
const path = require('path');
const C = require('../load.js'), W = require('../wav.js');
const fs = 44100, EK = process.env.ENGKEY || 'coyote', PRE = C.exhaustPresets(EK), ex = process.env.EX || C.engines()[EK].exhaust, pr = PRE[ex], map = +(process.env.MAP || 1), vol = +(process.env.VOL || 70);
const FILES = { smooth: ['smooth_39.wav', 0.001], open1: ['minimal_muffling_01.wav', 0.01], open2: ['minimal_muffling_02.wav', 0.01] };
const { ir } = W.readIR(path.join(__dirname, '..', 'ir', FILES[pr.ir][0]), FILES[pr.ir][1]);
const host = new C.EngineHost(fs, { key: EK }, {});
host.message({ t: 'exhaust', xmix: pr.xmix, synth: pr.synth }); host.message({ t: 'pop', v: map }); host.message({ t: 'mode', v: 1 }); host.message({ t: 'start' });
const T = [[0, 0], [4, 1], [6.5, 0], [11, 0]], N = Math.round(fs * 11), L = new Float32Array(N), R = new Float32Array(N), P = new Float32Array(N);
let seg = 0;
for (let i = 0; i < N; i += 128) {
  const t = i / fs; while (seg + 1 < T.length && t >= T[seg + 1][0]) { seg++; host.message({ t: 'pedal', v: T[seg][1] }); }
  const m = Math.min(128, N - i); host.render(L.subarray(i, i + m), R.subarray(i, i + m), m, P.subarray(i, i + m));
}
let marked = 0; for (let i = 0; i < N; i++) if (P[i] > 0.5) marked++;
console.log(EK, ex, 'map', map, 'volume', vol + '%', '| pockets lit', host.ea.sim.abCount, '| marker above half for', (marked / fs).toFixed(2), 's');
const cL = W.convolveFFT(L, ir), cR = W.convolveFFT(R, ir);
const volGain = Math.pow(vol / 100, 2) * 1.4, level = pr.level * volGain, on = map > 0;
function run(pv, withMarker) {
  const lh = new C.LevelHost(fs), room = Math.max(1, 0.8 / (level * 1.7)), base = pv > 1 ? Math.min(1, room / pv) : 1;
  lh.message({ level, ref: pr.ref, hold: on ? 0.3 : 0, dynMax: on ? 1.7 : 1, popVol: pv, base });
  const oL = new Float32Array(N), oR = new Float32Array(N);
  for (let i = 0; i < N; i += 128) { const m = Math.min(128, N - i); lh.process(cL.subarray(i, i + m), cR.subarray(i, i + m), oL.subarray(i, i + m), oR.subarray(i, i + m), m, withMarker ? P.subarray(i, i + m) : undefined); }
  const pk = (a, b) => { let p = 0; for (let i = Math.round(a * fs); i < Math.round(b * fs); i++) { const v = Math.abs(oL[i]); if (v > p) p = v; } return p; };
  const rms = (a, b) => { let s = 0, n = 0; for (let i = Math.round(a * fs); i < Math.round(b * fs); i++) { s += oL[i] * oL[i]; n++; } return Math.sqrt(s / n); };
  let over = 0; for (let i = 0; i < N; i++) if (Math.abs(oL[i]) > 0.8) over++;
  return { oL, base, full: pk(5.3, 6.4), fullRms: rms(5.3, 6.4), idle: pk(2.5, 3.9), pop: pk(6.6, 10.5), liftRms: rms(6.6, 10.5), over };
}
const ref = run(1, true), plain = run(1, false);
let same = true; for (let i = 0; i < N; i++) if (ref.oL[i] !== plain.oL[i]) { same = false; break; }
console.log('at 100% the output is', same ? 'identical' : 'DIFFERENT', 'to the output stage without a marker');
for (const pv of (process.env.PVS || '0.25,0.5,1,1.5,2,3').split(',').map(Number)) {
  const r = run(pv, true);
  console.log(`pop volume ${String(Math.round(pv * 100)).padStart(3)}%: exhaust peak ${r.full.toFixed(3)} (rms ${r.fullRms.toFixed(3)}), idle peak ${r.idle.toFixed(3)}, pop peak ${r.pop.toFixed(3)}, pop/exhaust ${(r.pop / r.full).toFixed(2)} (${(r.pop / r.full / (ref.pop / ref.full)).toFixed(2)}x of 100%), lift rms ${r.liftRms.toFixed(3)}, samples over 0.8: ${r.over}, exhaust factor ${r.base.toFixed(2)}`);
}
