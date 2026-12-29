// 외부 음원 없이 전부 합성: 엔진·바람·스침·음속 돌파·폭발·음악
export class Sound {
  constructor() { this.on = true; this.music = true; this.ctx = null; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.build(new AC());
    this.timer = setInterval(() => this.seq(), 60); return c;
  }
  build(c) {
    this.ctx = c; const G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }, F = (t, f, q, to) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    this.G = G; this.F = F;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 8; lim.attack.value = .003; lim.release.value = .18; lim.connect(c.destination);
    this.master = G(this.on ? .8 : 0, lim); this.sfx = G(1, this.master); this.eng = G(0, this.master); this.mus = G(this.music ? .34 : 0, this.master);
    const nb = this.nb = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const N = to => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; s.connect(to); s.start(0, Math.random() * 2); return s; };
    this.rumG = G(.9, this.eng); this.rum = F('lowpass', 130, .8, this.rumG); N(this.rum);
    this.roarG = G(.3, this.eng); this.roar = F('bandpass', 420, .55, this.roarG); N(this.roar);
    this.windG = G(.05, this.eng); this.wind = F('highpass', 1800, .3, this.windG); N(this.wind);
    // 저공일 때 지면에 반사되는 소리
    this.grdG = G(0, this.eng); this.grd = F('bandpass', 900, 1.6, this.grdG); N(this.grd);
    this.wG = G(.012, this.eng); this.osc = [1, 1.503, 2.01].map((m, i) => { const o = c.createOscillator(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = 900 * m; o.connect(this.wG); o.start(); o.m = m; return o; });
    // 프로펠러기: 배기음 두 겹을 저역 필터로 뭉갠다
    this.prG = G(0, this.eng); this.prF = F('lowpass', 900, 1.2, this.prG); this.pr = [1, .5, 2.01].map((m, i) => { const o = c.createOscillator(); o.type = i === 2 ? 'square' : 'sawtooth'; o.frequency.value = 110 * m; o.connect(this.prF); o.start(); o.m = m; return o; });
    this.step = 0; this.next = c.currentTime + .1; return c;
  }
  set(on, music) { this.on = on; this.music = music; if (this.ctx) { const t = this.ctx.currentTime; this.master.gain.setTargetAtTime(on ? .8 : 0, t, .05); this.mus.gain.setTargetAtTime(music ? .34 : 0, t, .1); } }
  engine(speed, boost, prox, alive, kind = 0, load = 0) {
    if (!this.ctx) return; const t = this.ctx.currentTime, k = Math.min(1, speed / 700), S = (p, v) => p.setTargetAtTime(v, t, .08);
    S(this.eng.gain, alive); S(this.rum.frequency, 90 + 130 * k + 60 * boost); S(this.roar.frequency, 280 + 620 * k); const pr = kind === 2, hz = 95 + speed * .32 + boost * 26 + load * 10; S(this.prG.gain, pr ? .2 : 0); S(this.prF.frequency, 700 + 900 * boost); for (const o of this.pr) S(o.frequency, hz * o.m); S(this.wG.gain, pr ? 0 : kind ? .016 : .012); S(this.rumG.gain, pr ? .25 : .9);
    S(this.roarG.gain, (.2 + .28 * boost + .12 * k) * (pr ? .25 : 1)); S(this.windG.gain, .02 + .1 * k); S(this.grdG.gain, prox * .38); S(this.grd.frequency, 600 + 1500 * k);
    for (const o of this.osc) S(o.frequency, (620 + 1500 * k + 160 * boost) * (kind ? 1.22 : 1) * o.m); this.lvl = Math.min(1, .25 + k * .9 + prox * .3); this.alive = alive;
  }
  noise(dur, type, f0, f1, q, vol, pan = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.nb; let out = this.sfx;
    if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.sfx); out = p; }
    g.connect(out); const f = this.F(type, f0, q, g); f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * .18); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f); s.start(t, Math.random()); s.stop(t + dur);
  }
  tone(f0, f1, dur, vol, type = 'sine', to, at) { if (!this.ctx) return; const c = this.ctx, t = at || c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(to || this.sfx); o.start(t); o.stop(t + dur); }
  pass(k, pan) { this.noise(.42, 'bandpass', 2600, 320, .9, .5 + .8 * k, pan); }
  gate() { this.noise(.6, 'bandpass', 1500, 180, .7, 1.3); this.tone(660, 1320, .16, .1); }
  sonic() { this.tone(95, 24, 1.1, 1.1); this.noise(1.3, 'lowpass', 1400, 60, .6, 1.6); }
  boom() { this.tone(80, 18, 1.8, 1.2); this.noise(2.6, 'lowpass', 2600, 40, .5, 2); this.noise(.3, 'highpass', 1500, 700, .4, .8); }
  zone() { for (const [i, f] of [220, 330, 440].entries()) this.tone(f, f, 1.4 + i * .2, .06, 'triangle'); }
  // 속도가 오르면 층이 쌓이는 반복 음악
  seq() {
    const c = this.ctx; if (!c || c.state !== 'running') return; if (this.next < c.currentTime - .5) this.next = c.currentTime + .05;
    while (this.next < c.currentTime + .18) { this.beat(this.step++, this.next); this.next += 60 / 132 / 4; }
  }
  beat(i, t) {
    if (!this.music || !this.on) return; const c = this.ctx, L = this.alive ? this.lvl || .3 : .15, bar = (i >> 4) % 8, root = [45, 45, 41, 41, 48, 48, 43, 43][bar], hz = n => 440 * 2 ** ((n - 69) / 12), q = i & 15, th = bar < 2 ? 15 : 16;
    const V = (type, f, dur, vol, cut) => { const o = c.createOscillator(), g = c.createGain(), b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.setValueAtTime(cut, t); b.frequency.exponentialRampToValueAtTime(Math.max(90, cut * .25), t + dur); b.Q.value = 4; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(b); b.connect(g); g.connect(this.mus); o.start(t); o.stop(t + dur + .02); };
    V('sawtooth', hz(root - 12 + (q % 4 === 2 ? 12 : 0)), .16, .3, 260 + 1300 * L);
    if (q === 0 && !(i & 16)) for (const n of [0, 7, th, 19]) V('sawtooth', hz(root + n), 3.4, .05, 500 + 1500 * L);
    if (L > .3 && q % 4 === 0) this.tone(150, 42, .17, .85, 'sine', this.mus, t);
    if (L > .5) { const a = [0, 7, 12, th, 19, th, 12, 7]; V('square', hz(root + 12 + a[(i * 3) & 7]), .13, .055, 900 + 3200 * L); }
    if (L > .42 && (q === 4 || q === 12 || (L > .7 && q % 2))) { const s = c.createBufferSource(), g = c.createGain(), sn = q === 4 || q === 12, f = this.F('highpass', sn ? 1400 : 7500, .5, g); s.buffer = this.nb; g.gain.setValueAtTime(sn ? .34 : .1, t); g.gain.exponentialRampToValueAtTime(.0001, t + (sn ? .15 : .045)); g.connect(this.mus); s.connect(f); s.start(t, Math.random() * 2); s.stop(t + .2); }
  }
}
