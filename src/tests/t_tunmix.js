// The tunnel mixed into a real drive, the way the page does it: idle, full throttle, lift with pops, then ignition off.
// Reports loudness and peaks with the tunnel off and at several amounts, how often the soft limit works, and how the echo
// dies away after the engine is switched off.  env: ENGKEY, EX, MAP, VOL, AMTS, OUT (folder for wav files)
const path = require('path');
const C = require('../load.js'), W = require('../wav.js');
const fs = 44100, EK = process.env.ENGKEY || 'coyote', PRE = C.exhaustPresets(EK), ex = process.env.EX || C.engines()[EK].exhaust, pr = PRE[ex], map = +(process.env.MAP || 1), vol = +(process.env.VOL || 70);
const FILES = { smooth: ['smooth_39.wav', 0.001], open1: ['minimal_muffling_01.wav', 0.01], open2: ['minimal_muffling_02.wav', 0.01] };
const { ir } = W.readIR(path.join(__dirname, '..', 'ir', FILES[pr.ir][0]), FILES[pr.ir][1]);
const host = new C.EngineHost(fs, { key: EK }, {});
host.message({ t: 'exhaust', xmix: pr.xmix, synth: pr.synth }); host.message({ t: 'pop', v: map }); host.message({ t: 'mode', v: 1 }); host.message({ t: 'start' });
const T = [[0, 0], [4, 1], [6.5, 0], [11, 0]], OFF = 11, END = 14.5, N = Math.round(fs * END), L = new Float32Array(N), R = new Float32Array(N), P = new Float32Array(N);
let seg = 0, off = false;
for (let i = 0; i < N; i += 128) {
  const t = i / fs; while (seg + 1 < T.length && t >= T[seg + 1][0]) { seg++; host.message({ t: 'pedal', v: T[seg][1] }); }
  if (!off && t >= OFF) { off = true; host.message({ t: 'stop' }); }
  const m = Math.min(128, N - i); host.render(L.subarray(i, i + m), R.subarray(i, i + m), m, P.subarray(i, i + m));
}
const cL = W.convolveFFT(L, ir), cR = W.convolveFFT(R, ir);
const level = pr.level * Math.pow(vol / 100, 2) * 1.4, on = map > 0;
const lh = new C.LevelHost(fs); lh.message({ level, ref: pr.ref, hold: on ? 0.3 : 0, dynMax: on ? 1.7 : 1, popVol: 1, base: 1 });
const dL = new Float32Array(N), dR = new Float32Array(N); let duck = false;
for (let i = 0; i < N; i += 128) {
  if (!duck && i / fs >= OFF) { duck = true; lh.message({ duck: 0.12 }); }   // the page turns the output down once the ignition is off
  const m = Math.min(128, N - i); lh.process(cL.subarray(i, i + m), cR.subarray(i, i + m), dL.subarray(i, i + m), dR.subarray(i, i + m), m, P.subarray(i, i + m));
}
const [tL, tR] = C.tunnelResponse(fs), wL = W.convolveFFT(dL, tL).subarray(0, N), wR = W.convolveFFT(dR, tR).subarray(0, N);
const soft = a => { const m = Math.abs(a); return m <= 0.8 ? a : Math.sign(a) * (0.8 + 0.2 * Math.tanh((m - 0.8) / 0.2)); };
const stat = (x, a, b) => { let p = 0, s = 0, c = 0; for (let i = Math.round(a * fs); i < Math.round(b * fs); i++) { const v = Math.abs(x[i]); if (v > p) p = v; s += v * v; c++; } return { pk: p, rms: Math.sqrt(s / c) }; };
const f3 = x => x.toFixed(3), dB = x => (20 * Math.log10(x + 1e-12)).toFixed(1);
console.log(EK, ex, 'map', map, 'volume', vol + '%', '| pockets lit', host.ea.sim.abCount);
{ const a = stat(dL, 5.3, 6.4), b = stat(dL, 6.6, 10.5), c = stat(wL, 5.3, 6.4), d = stat(wL, 6.6, 10.5);
  console.log(`echo alone against dry (same gain): full throttle rms ${dB(c.rms / a.rms)} dB, peak ${dB(c.pk / a.pk)} dB | after lift rms ${dB(d.rms / b.rms)} dB, peak ${dB(d.pk / b.pk)} dB`); }
for (const amt of [0].concat((process.env.AMTS || '0.25,0.5,0.75,1').split(',').map(Number))) {
  const m = amt ? C.tunnelMix(amt) : { dry: 1, wet: 0 }, oL = new Float32Array(N), oR = new Float32Array(N); let over = 0, hard = 0;
  for (let i = 0; i < N; i++) { const a = m.dry * dL[i] + m.wet * wL[i], b = m.dry * dR[i] + m.wet * wR[i]; if (Math.abs(a) > 0.8) over++; if (Math.abs(a) > 1) hard++; oL[i] = amt ? soft(a) : a; oR[i] = amt ? soft(b) : b; }
  const idle = stat(oL, 2.5, 3.9), full = stat(oL, 5.3, 6.4), lift = stat(oL, 6.6, 10.5);
  const tail = [0.1, 0.3, 0.6, 1.0, 1.5, 2.0].map(t => dB(stat(oL, OFF + 0.35 + t - 0.05, OFF + 0.35 + t + 0.05).rms / full.rms));
  console.log(`tunnel ${String(Math.round(amt * 100)).padStart(3)}%: idle rms ${f3(idle.rms)} | full throttle rms ${f3(full.rms)} peak ${f3(full.pk)} | after lift rms ${f3(lift.rms)} peak ${f3(lift.pk)} | samples past 0.8: ${over} (sum past 1.0 before the soft limit: ${hard}) | after switch-off (dB re full throttle) ${tail.join(' ')}`);
  if (process.env.OUT) W.writeWav(path.join(process.env.OUT, `tun_${EK}_${ex}_${Math.round(amt * 100)}.wav`), oL, oR, fs);
}
