/*
 * Virtual engine core.
 *
 * The gas model, combustion model and audio recipe in this file are a JavaScript port of
 * Engine Simulator (https://github.com/ange-yaghi/engine-sim).
 *
 * MIT License — Copyright (c) 2022 AngeTheGreat (Ange Yaghi)
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software
 * and associated documentation files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use, copy, modify, merge, publish,
 * distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
 * Software is furnished to do so, subject to the following conditions: The above copyright notice
 * and this permission notice shall be included in all copies or substantial portions of the
 * Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
 * INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE
 * AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
 * DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 *
 * Differences from the original: the crank is a single rotating inertia driven by the summed gas
 * torque (no rigid-body piston/rod solver), and the cylinder layout is described by firing angles.
 * The exhaust choices, the overrun maps with afterfire in the pipes, and the output stage (LevelHost) are additions.
 */
'use strict';

const R_GAS = 8.31446261815324, AIR_M = 0.02897, ATM = 101325, HCR = 1.4, DOF = 5;
const CH_LIM = Math.pow(2 / (HCR + 1), HCR / (HCR - 1));
const CH_RATE = Math.sqrt(HCR) * Math.pow(2 / (HCR + 1), (HCR + 1) / (2 * (HCR - 1)));
const T25 = 298.15, T90 = 363.15, FOURPI = 4 * Math.PI, DEG = Math.PI / 180;
const SCFM = 0.002641 * 453.59237 / 60, INHG = 3386.3886666666713, INH2O = INHG * 0.0734824;
const INCH = 0.0254, THOU = 0.0000254;

function flowConstant(target, P, drop, T) {
  const pr = (P - drop) / P;
  let fr;
  if (pr <= CH_LIM) fr = CH_RATE;
  else fr = Math.sqrt((2 * HCR) / (HCR - 1) * (1 - Math.pow(pr, (HCR - 1) / HCR))) * Math.pow(pr, 1 / HCR);
  fr *= P / Math.sqrt(R_GAS * T);
  return target / fr;
}
const k28 = scfm => flowConstant(scfm * SCFM, ATM, 28 * INH2O, T25);
const kCarb = scfm => flowConstant(scfm * SCFM, ATM, 1.5 * INHG, T25);

function lerpTable(xs, ys, x) {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let i = 1;
  while (xs[i] < x) i++;
  const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
  return ys[i - 1] + (ys[i] - ys[i - 1]) * t;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- gas system (port of GasSystem) ----------
   State of every gas volume lives in one Float64Array, 9 numbers per volume:
   n (mol), E (J), V (m3), fuel / inert / oxygen fractions, momentum x, momentum y,
   and (addition) the share of the gas that is fresh mixture no flame has passed through yet. */
const GS = 9;
function gInit(G, a, P, V, T) {
  const n = P * V / (R_GAS * T);
  G[a] = n; G[a + 1] = T * (2.5 * n * R_GAS); G[a + 2] = V; G[a + 3] = 0; G[a + 4] = 1; G[a + 5] = 0; G[a + 6] = 0; G[a + 7] = 0; G[a + 8] = 0;
}
function gReset(G, a, P, T, pf, pi, po, live) {
  const n = P * G[a + 2] / (R_GAS * T);
  G[a] = n; G[a + 1] = T * (2.5 * n * R_GAS); G[a + 3] = pf; G[a + 4] = pi; G[a + 5] = po; G[a + 6] = 0; G[a + 7] = 0; G[a + 8] = live || 0;
}
function gP(G, a) { return G[a + 1] / (2.5 * G[a + 2]); }
function gT(G, a) { const n = G[a]; return n === 0 ? 0 : G[a + 1] / (2.5 * n * R_GAS); }
function gDyn(G, a, dx, dy) {
  const n = G[a], e = G[a + 1];
  if (n === 0 || e === 0) return 0;
  const m = AIR_M * n, v = (dx * G[a + 6] + dy * G[a + 7]) / m;
  if (v <= 0) return 0;
  const sp = e / (2.5 * G[a + 2]);
  const x = 1 + 0.2 * (v * v / (0.56 * e / m));
  const x2 = x * x, x3 = x2 * x;
  return sp * (Math.sqrt(x3 * x3 * x) - 1);
}
function gDissipate(G, a) {
  const n = G[a];
  if (n === 0) return;
  const mx = G[a + 6], my = G[a + 7];
  if (mx === 0 && my === 0) return;
  const m = AIR_M * n, v2 = (mx * mx + my * my) / (m * m);
  const e = G[a + 1], c2 = e === 0 ? 0 : 0.56 * e / m;
  if (c2 >= v2) return;
  const k = Math.sqrt(c2 / v2);
  G[a + 6] = mx * k; G[a + 7] = my * k;
  const ne = e + 0.5 * m * (v2 - c2);
  G[a + 1] = ne < 0 ? 0 : ne;
}
/* updateVelocity for a volume whose axis is x: the dynamic pressure of the moving gas pushes back on it */
function gUpdateVelocity(G, a, dt, beta, w, h) {
  const n = G[a];
  if (n === 0) return;
  const mx = G[a + 6], my = G[a + 7];
  if (mx === 0 && my === 0) return;
  const depth = G[a + 2] / (w * h), m = AIR_M * n, im = 1 / m;
  let dmx = 0, dmy = 0;
  if (mx > 0) dmx = gDyn(G, a, 1, 0) * h * depth; else if (mx < 0) dmx = -gDyn(G, a, -1, 0) * h * depth;
  if (my > 0) dmy = gDyn(G, a, 0, 1) * w * depth; else if (my < 0) dmy = -gDyn(G, a, 0, -1) * w * depth;
  const nx = mx - dmx * dt * beta, ny = my - dmy * dt * beta;
  G[a + 6] = nx; G[a + 7] = ny;
  const e = G[a + 1] - 0.5 * im * (nx * nx - mx * mx) - 0.5 * im * (ny * ny - my * my);
  G[a + 1] = e < 0 ? 0 : e;
}
/* 25 O2 + 2 C8H16 -> 16 CO2 + 18 H2O */
function gReact(G, a, n, pf, po) {
  const lf = pf * n, lo = po * n, sn = G[a];
  const sf = G[a + 3] * sn, si = G[a + 4] * sn, so = G[a + 5] * sn;
  const af = Math.min(Math.min(sf, lf), (2 / 25) * lo);
  const ao = Math.min(Math.min(so, lo), (25 / 2) * lf);
  const reactants = af + ao, products = (34 / 27) * reactants, dn = products - reactants;
  const nn = sn + dn;
  G[a] = nn;
  if (nn !== 0) { G[a + 3] = (sf - af) / nn; G[a + 4] = (si + products) / nn; G[a + 5] = (so - ao) / nn; }
  else { G[a + 3] = G[a + 4] = G[a + 5] = 0; }
  return af;
}

const PLAN_PHI = Math.PI * 10 / 3;
const FT_N = 1024, FT_SCALE = FT_N / (1 - CH_LIM), FT = new Float64Array(FT_N + 2);
for (let i = 0; i <= FT_N + 1; i++) {
  const u = i / FT_SCALE, pr = 1 - u, s = Math.pow(Math.max(pr, 0), 1 / HCR);
  FT[i] = u === 0 ? Math.SQRT2 : Math.sqrt(Math.max(7 * s * (s - pr), 0) / u);
}

/* port of GasSystem::flowRate + GasSystem::flow(FlowParameters) */
function gasFlow(G, s0, s1, k, dt, A0, A1, dirx, diry) {
  if (k === 0) return 0;
  const P_0 = G[s0 + 1] / (2.5 * G[s0 + 2]) + gDyn(G, s0, dirx, diry);
  const P_1 = G[s1 + 1] / (2.5 * G[s1 + 2]) + gDyn(G, s1, -dirx, -diry);
  let src, snk, p0, pT, dx, dy, sA, kA, dir;
  if (P_0 > P_1) { src = s0; snk = s1; p0 = P_0; pT = P_1; dx = dirx; dy = diry; sA = A0; kA = A1; dir = 1; }
  else { src = s1; snk = s0; p0 = P_1; pT = P_0; dx = -dirx; dy = -diry; sA = A1; kA = A0; dir = -1; }
  const sn = G[src];
  if (sn === 0) return 0;
  const sE = G[src + 1], T_0 = sE / (2.5 * sn * R_GAS);
  const pr = pT / p0;
  let fr;
  if (pr <= CH_LIM) fr = CH_RATE / Math.sqrt(R_GAS * T_0);
  else {
    // sqrt(7 s (s - pr)) with s = pr^(1/1.4), read from a table as sqrt(u) * h(u), u = 1 - pr
    const u = 1 - pr, x = u * FT_SCALE, i = x | 0, h = FT[i] + (FT[i + 1] - FT[i]) * (x - i);
    fr = h * Math.sqrt(u / (R_GAS * T_0));
  }
  let flow = dt * fr * p0 * k;
  const lim = 0.9 * sn;
  if (flow > lim) flow = lim;
  if (!(flow > 0)) return 0;
  const fraction = flow / sn;
  const fractionVolume = fraction * G[src + 2], fractionMass = fraction * AIR_M * sn;
  const kn = G[snk];
  let smx = G[src + 6], smy = G[src + 7], kmx = G[snk + 6], kmy = G[snk + 7];
  const eb0 = 0.5 * (smx * smx + smy * smy) / (AIR_M * sn) + (kn === 0 ? 0 : 0.5 * (kmx * kmx + kmy * kmy) / (AIR_M * kn));
  const epm = sE / sn, kn1 = kn + flow, sn1 = sn - flow;
  // sink gains gas, energy and the source's mixture
  let kE = G[snk + 1] + flow * epm;
  G[snk] = kn1;
  G[snk + 3] = (G[snk + 3] * kn + flow * G[src + 3]) / kn1;
  G[snk + 4] = (G[snk + 4] * kn + flow * G[src + 4]) / kn1;
  G[snk + 5] = (G[snk + 5] * kn + flow * G[src + 5]) / kn1;
  G[snk + 8] = (G[snk + 8] * kn + flow * G[src + 8]) / kn1;
  let sE1 = sE - epm * flow;
  G[src] = sn1;
  const dpx = smx * fraction, dpy = smy * fraction;
  smx -= dpx; smy -= dpy; kmx += dpx; kmy += dpy;
  const sM = AIR_M * sn1, kM = AIR_M * kn1;
  kE -= (0.5 * (smx * smx + smy * smy) / sM + 0.5 * (kmx * kmx + kmy * kmy) / kM) - eb0;
  // the moved slug of gas carries velocity set by the cross-sections it leaves and enters
  if (kA !== 0) {
    let v = (fractionVolume / kA) / dt;
    const c2 = kE > 0 ? 0.56 * kE / kM : 0;
    if (v * v > c2) v = Math.sqrt(c2);
    const nx = kmx + v * dx * fractionMass, ny = kmy + v * dy * fractionMass;
    kE -= 0.5 * (nx * nx - kmx * kmx) / kM + 0.5 * (ny * ny - kmy * kmy) / kM;
    kmx = nx; kmy = ny;
  }
  if (sA !== 0) {
    let v = (fractionVolume / sA) / dt;
    const c2 = sE1 > 0 ? 0.56 * sE1 / sM : 0;
    if (v * v > c2) v = Math.sqrt(c2);
    const nx = smx + v * dx * fractionMass, ny = smy + v * dy * fractionMass;
    sE1 -= 0.5 * (nx * nx - smx * smx) / sM + 0.5 * (ny * ny - smy * smy) / sM;
    smx = nx; smy = ny;
  }
  G[src + 1] = sE1 < 0 ? 0 : sE1; G[snk + 1] = kE < 0 ? 0 : kE;
  G[src + 6] = smx; G[src + 7] = smy; G[snk + 6] = kmx; G[snk + 7] = kmy;
  return flow * dir;
}

/* ---------- default engine: Ford Coyote 5.0 (Gen 3, 2018+ Mustang GT) ---------- */
function coyoteDefaults() {
  return {
    name: 'Ford Coyote 5.0 V8',
    // geometry (m)
    bore: 0.093, stroke: 0.0927, rod: 0.1507, cr: 12.0,
    // Ford numbering: 1-4 right bank, 5-8 left bank. Order below = firing sequence.
    firingOrder: [1, 5, 4, 8, 6, 3, 7, 2],
    bankOf: [0, 0, 0, 0, 1, 1, 1, 1],          // index = cylinder number - 1
    // valve train (crank degrees, lift in mm)
    inDur: 222, inLift: 13.0, inCenter: 114, exDur: 224, exLift: 13.0, exCenter: 116, lobeGamma: 1.1,
    // head flow bench (scfm @ 28 inH2O) per 50 thou of lift
    inFlow: [0, 1, 103, 156, 214, 249, 268, 280, 290, 298, 303],
    exFlow: [0, 1, 72, 113, 160, 196, 222, 235, 245, 250, 252],
    flowScale: 0.92,
    inRunnerVol: 149.6e-6, inRunnerArea: (2.2 * INCH) * (2.2 * INCH),
    exRunnerVol: 50e-6, exRunnerArea: (1.75 * INCH) * (1.75 * INCH),
    // intake
    plenumVol: 1.325e-3, plenumArea: 20e-4, throttleCfm: 750, runnerCfm: 105, runnerLen: 12 * INCH,
    idlePlate: 0.996, throttleGamma: 2.0, intakeDecay: 0.5,
    // exhaust (per bank)
    primaryLen: 29 * INCH, headerStep: 2 * INCH, primaryCfm: 500, outletCfm: 1000,
    collectorArea: Math.PI * (2 * INCH) * (2 * INCH), pipeLen: [2.54, 4.37], exhaustDecay: 1.0,
    // how much quieter the far bank is than the near one (1 = equal). The uneven firing of each bank only shows when they differ.
    lump: 0.29,
    audioVolume: 4.0,
    // ignition
    timingRpm: [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000],
    timingAdv: [18, 18, 28, 34, 40, 40, 40, 40, 40],
    revLimit: 7500, limiterDuration: 0.1,
    // fuel (Engine Simulator defaults for its V8)
    fuelMolMass: 0.1, fuelEnergy: 48.1e6, molAfr: 12.5, burnEff: 0.62, burnRandom: 0.5,
    lowEffAtt: 0.6, maxTurb: 2.0, maxDilution: 10.0,
    flameX: [0, 5, 10, 15, 20, 25, 30, 35, 40, 45],
    flameY: [3, 7.5, 17.5, 30, 40, 50, 60, 70, 80, 90],
    // afterfire in the exhaust (addition): how unburnt mixture lights and burns once it is in the pipes
    abEff: 0.45,            // share of the fuel energy that ends up as heat in the pipe
    abA: 1.0e8, abTa: 15000,// self-ignition rate A*exp(-Ta/T): about 1 ms at 1300 K, 30 ms at 1000 K, never below 800 K
    abHot: 1250,            // cylinder gas hotter than this (K), or still burning, lights the pocket it is blown into
    abFlame: 3000,          // how quickly a flame that reaches a pocket lights it (1/s)
    abMix: 0.08,            // an unlit pocket mixes into the burnt gas around it in about this time (s)
    abTau: 0.0004, abLref: 0.16,   // burn time of a 16 cm pocket (s): a fast flame, as in a confined pipe; longer pockets take longer
    abMinP: 1.2e-3, abMinC: 6e-3,  // smallest pocket that will light, in a primary and in a bank's pipe (mol)
    // crank
    inertia: 0.32, fricC0: 22, fricC1: 0.05, idleRpm: 700, idleKp: 0.002, idleKi: 0.0008, starterTorque: 270, starterRpm: 220,
    // simulation
    simHz: 10000, fluidSteps: 4
  };
}

/* Lamborghini 6.5 V12 (L539, Aventador SVJ), built the same way as the V8 above: published geometry (bore, stroke, compression,
   60 degree banks, firing order, rev limit), the rest (rod length, cams, port flow, pipe lengths) estimated so that the calculated
   torque and power land near the published 720 N·m at 6,750 rpm and 770 PS at 8,500 rpm. Anything not listed is as for the V8. */
function v12Defaults() {
  return Object.assign(coyoteDefaults(), {
    name: 'Lamborghini 6.5 V12',
    bore: 0.095, stroke: 0.0764, rod: 0.141, cr: 11.8,
    // numbering: 1-6 right bank, 7-12 left bank, both counted from the front. Each bank on its own fires evenly, like a straight six.
    firingOrder: [1, 12, 4, 9, 2, 11, 6, 7, 3, 10, 5, 8],
    bankOf: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1],
    inDur: 246, inLift: 11.6, inCenter: 110, exDur: 242, exLift: 10.8, exCenter: 112,
    flowScale: 1.06,
    inRunnerVol: 120e-6, inRunnerArea: (1.9 * INCH) * (1.9 * INCH),
    exRunnerVol: 45e-6, exRunnerArea: (1.6 * INCH) * (1.6 * INCH),
    plenumVol: 2.6e-3, plenumArea: 30e-4, throttleCfm: 1400, runnerCfm: 215, runnerLen: 0.11,
    // equal-length headers, six into one on each bank, and equal pipes: the two banks then fill each other's gaps exactly,
    // which is what puts the pitch of a V12 at six pulses per turn of the crank
    primaryLen: 22 * INCH, headerStep: 0.004, primaryCfm: 1000, outletCfm: 1500,
    collectorArea: Math.PI * (1.75 * INCH) * (1.75 * INCH), pipeLen: [1.25, 1.25],
    lump: 0.8, audioVolume: 1.0,
    timingRpm: [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000],
    timingAdv: [14, 16, 24, 30, 34, 37, 38, 38, 38, 38],
    revLimit: 8700, limiterDuration: 0.08,
    idlePlate: 0.9985, idleI0: 0.004,
    inertia: 0.24, fricC0: 28, fricC1: 0.07, idleRpm: 900, starterTorque: 300, starterRpm: 250,
    speedLoad: 7.2e-4
  });
}

/* The engines this page can run. exhaust: the choice a new visitor starts with; rpmMax: right end of the rev bar. */
function engines() {
  return {
    coyote: { params: coyoteDefaults, exhaust: 'borla', rpmMax: 8000 },
    v12: { params: v12Defaults, exhaust: 'gintani', rpmMax: 9000 }
  };
}

class EngineSim {
  constructor(params) {
    this.P = Object.assign(coyoteDefaults(), params || {});
    this.rand = mulberry(12345);
    this.build();
    this.omega = 0; this.theta = 0; this.pedal = 0; this.ignition = false; this.starter = false;
    this.limTimer = 0; this.idleI = this.P.idleI0 || 0.006; this.mode = 0; this.driveRpm = -1;
    this.gearInertia = 1.0; this.speedLoad = this.P.speedLoad || 7e-4; this.brakeTorque = 0;
    this.map = null; this.mapOn = false; this.liftT = 99; this.popAir = 1; this.cnPhase = 0; this.cnT = 0; this.abArm = 0;
    this.abEvents = []; this.abCount = 0; this.abHeat = 0; this.popMark = 0;
    this.torque = 0; this.torqueAvg = 0; this.out = new Float64Array(2);
    this.cycleTorque = 0; this.cycleSteps = 0; this.lastCycleTorque = 0;
    this.cycleAir = 0; this.lastCycleAir = 0;
    this.SN = 360;
    this.snapStride = 3 * this.nc + 4;
    this.snap = new Float32Array(this.SN * this.snapStride);
    this.snapDone = new Float32Array(this.SN * this.snapStride);
    this.snapReady = false; this.snapIdx = -1;
  }

  build() {
    const P = this.P, nc = P.firingOrder.length;
    this.nc = nc; this.dt = 1 / P.simHz;
    this.r = P.stroke / 2; this.A = Math.PI * P.bore * P.bore / 4;
    this.Vd = this.A * P.stroke; this.Vc = this.Vd / (P.cr - 1);
    // firing angle of each cylinder in the 720 degree cycle
    this.fire = new Float64Array(nc);
    for (let k = 0; k < nc; k++) this.fire[P.firingOrder[k] - 1] = k * (FOURPI / nc);
    this.bank = P.bankOf.slice(0, nc);
    this.nb = Math.max.apply(null, this.bank) + 1;
    // header primary length differs along the bank (front cylinder has the longest pipe)
    this.header = new Float64Array(nc);
    const perBank = [];
    for (let c = 0; c < nc; c++) {
      const b = this.bank[c];
      perBank[b] = (perBank[b] || 0);
      const pos = perBank[b]++;
      this.header[c] = Math.max(0, (nc / this.nb - 1 - pos)) * P.headerStep + 0.02 + 0.01 * ((c * 7) % 4);
    }
    // valve tables over the cycle
    const TN = 1440; this.TN = TN;
    this.kIn = new Float64Array(TN + 1); this.kEx = new Float64Array(TN + 1);
    this.liftIn = new Float32Array(TN + 1); this.liftEx = new Float32Array(TN + 1);
    const lobe = (dur, lift, gamma) => {
      const angle = dur * DEG / 4;
      const s = Math.pow(2 * 50 * THOU / lift, 1 / gamma) - 1;
      const k = Math.acos(Math.max(-1, Math.min(1, s))) / angle;
      const ext = Math.PI / k;
      return x => (Math.abs(x) >= ext ? 0 : lift * Math.pow(0.5 + 0.5 * Math.cos(k * x), gamma));
    };
    const li = lobe(P.inDur, P.inLift * 1e-3, P.lobeGamma), le = lobe(P.exDur, P.exLift * 1e-3, P.lobeGamma);
    const fx = P.inFlow.map((_, i) => i * 50 * THOU);
    const kin = P.inFlow.map(f => k28(f * P.flowScale)), kex = P.exFlow.map(f => k28(f * P.flowScale));
    const wrap = a => { a = a % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; if (a >= Math.PI) a -= 2 * Math.PI; return a; };
    for (let i = 0; i <= TN; i++) {
      const phi = (i / TN) * FOURPI;
      const lI = li(wrap((phi - (360 + P.inCenter) * DEG) / 2));
      const lE = le(wrap((phi - (360 - P.exCenter) * DEG) / 2));
      this.liftIn[i] = lI; this.liftEx[i] = lE;
      this.kIn[i] = lerpTable(fx, kin, lI); this.kEx[i] = lerpTable(fx, kex, lE);
    }
    // gas volumes: cylinders, intake runners, exhaust primaries, plenum, two atmospheres, one pipe per bank
    const count = 3 * nc + 3 + this.nb;
    const G = this.G = new Float64Array(count * GS);
    this.gw = new Float64Array(count); this.gh = new Float64Array(count);
    const geo = (a, w, h) => { this.gw[a / GS] = w; this.gh[a / GS] = h; };
    this.iIn = nc * GS; this.iEx = 2 * nc * GS; this.iPl = 3 * nc * GS;
    this.iAtI = this.iPl + GS; this.iAtE = this.iAtI + GS; this.iES = this.iAtE + GS;
    const cw = Math.sqrt(this.A);
    for (let c = 0; c < nc; c++) {
      const V0 = this.volumeAt(-this.fire[c]);
      gInit(G, c * GS, ATM, V0, T25); geo(c * GS, cw, V0 / this.A);
      const iv = P.inRunnerVol + P.inRunnerArea * P.runnerLen;
      gInit(G, this.iIn + c * GS, ATM, iv, T25); geo(this.iIn + c * GS, iv / P.inRunnerArea, Math.sqrt(P.inRunnerArea));
      const ev = P.exRunnerVol + P.exRunnerArea * (P.primaryLen + this.header[c]);
      gInit(G, this.iEx + c * GS, ATM, ev, T25); geo(this.iEx + c * GS, ev / P.exRunnerArea, Math.sqrt(P.exRunnerArea));
    }
    gInit(G, this.iPl, ATM, P.plenumVol, T25); geo(this.iPl, Math.sqrt(P.plenumArea), P.plenumVol / P.plenumArea);
    gInit(G, this.iAtI, ATM, 1000, T25); gInit(G, this.iAtE, ATM, 1000, T25);
    for (let b = 0; b < this.nb; b++) {
      const len = P.pipeLen[b], a = this.iES + b * GS;
      gInit(G, a, ATM, P.collectorArea * len, T25); geo(a, len, Math.sqrt(P.collectorArea));
    }
    this.kThrottle = kCarb(P.throttleCfm); this.kRunner = kCarb(P.runnerCfm);
    this.kPrimary = kCarb(P.primaryCfm); this.kOutlet = kCarb(P.outletCfm);
    // flame state per cylinder
    this.lit = new Uint8Array(nc); this.fLastV = new Float64Array(nc); this.fX = new Float64Array(nc);
    this.fY = new Float64Array(nc); this.fEff = new Float64Array(nc); this.fSpeed = new Float64Array(nc);
    this.fPf = new Float64Array(nc); this.fPo = new Float64Array(nc); this.burn = new Float32Array(nc);
    this.kI = new Float64Array(nc); this.kE = new Float64Array(nc);
    // spark plan per cylinder (overrun map) and afterfire state per exhaust volume: nc primaries, then one pipe per bank
    this.cutC = new Uint8Array(nc); this.advC = new Float64Array(nc).fill(-10); this.phiP = new Float64Array(nc);
    const nv = nc + this.nb;
    this.abOn = new Uint8Array(nv); this.abFl = new Uint8Array(nv); this.abT = new Float64Array(nv); this.abN0 = new Float64Array(nv);
    this.abX = new Float64Array(nv); this.abTauV = new Float64Array(nv); this.abLen = new Float64Array(nv); this.abMin = new Float64Array(nv);
    for (let c = 0; c < nc; c++) { this.abLen[c] = P.primaryLen + this.header[c]; this.abMin[c] = P.abMinP; }
    for (let b = 0; b < this.nb; b++) { this.abLen[nc + b] = P.pipeLen[b]; this.abMin[nc + b] = P.abMinC; }
    // sound delays (pipe length / speed of sound, at simulation rate)
    this.delay = []; this.dpos = new Int32Array(nc); this.gainC = new Float64Array(nc);
    for (let c = 0; c < nc; c++) {
      const L = this.header[c] + P.pipeLen[this.bank[c]];
      const n = Math.max(1, Math.round((L / 343) * P.simHz));
      this.delay.push(new Float64Array(n));
    }
    this.setLump(P.lump);
    // intake mixture (slightly rich, as in the original)
    const idealAfr = 0.8 * P.molAfr * 4, pAir = idealAfr / (1 + idealAfr);
    this.mixF = 1 - pAir; this.mixI = pAir * 0.75; this.mixO = pAir * 0.25;
  }

  volumeAt(phi) {
    const r = this.r, L = this.P.rod, s = Math.sin(phi);
    return this.Vc + this.A * (r + L - (r * Math.cos(phi) + Math.sqrt(L * L - r * r * s * s)));
  }

  rpm() { return this.omega * 30 / Math.PI; }
  cylP(c) { return gP(this.G, c * GS); }
  cylT(c) { return gT(this.G, c * GS); }
  exP(c) { return gP(this.G, this.iEx + c * GS); }
  exT(c) { return gT(this.G, this.iEx + c * GS); }
  mapP() { return gP(this.G, this.iPl); }
  pipeP(b) { return gP(this.G, this.iES + b * GS); }

  ignite(c) {
    if (this.lit[c]) return;
    const G = this.G, a = c * GS, P = this.P;
    const pf = G[a + 3], pi = G[a + 4], po = G[a + 5];
    if (pf === 0) return;
    const afr = po / pf, er = afr / P.molAfr;
    if (er < 0.5 || er > 1.9) return;
    const dilution = (pi / (po / 0.7)) - 1;
    this.fLastV[c] = G[a + 2]; this.fX[c] = 0; this.fY[c] = 0;
    this.fPf[c] = pf; this.fPo[c] = po; this.lit[c] = 1; this.burn[c] = 0;
    const mps = 2 * P.stroke * this.omega / (2 * Math.PI);
    const turbulence = 0.5 * Math.min(mps, 29);
    const cl = x => (x < 0 ? 0 : x > 1 ? 1 : x);
    const mixing = 1 - cl(turbulence / P.maxTurb) * cl(1 - dilution / P.maxDilution);
    const randS = P.lowEffAtt * ((1 - P.burnRandom) + P.burnRandom * this.rand());
    this.fEff[c] = (mixing * randS + (1 - mixing)) * P.burnEff;
    // laminar burning velocity of gasoline, scaled by a turbulence table
    const alpha = 2.4 - 0.271 * Math.pow(er, 3.51), beta = -0.357 + 0.14 * Math.pow(er, 2.77);
    const SL0 = 0.305 - 0.549 * (er - 1.21) * (er - 1.21);
    const SL = SL0 * Math.pow(gT(G, a) / 298, alpha) * Math.pow(gP(G, a) / ATM, beta);
    this.fSpeed[c] = SL > 0 ? lerpTable(P.flameX, P.flameY, turbulence / SL) * SL : 0;
  }

  chamberFlow(c, dt) {
    const P = this.P, G = this.G, g = c * GS, ir = this.iIn + g, er = this.iEx + g, es = this.iES + this.bank[c] * GS;
    const volume = G[g + 2], height = volume / this.A;
    // heat lost to the cylinder walls (90 C)
    G[g + 1] += (T90 - gT(G, g)) * (height * Math.PI * P.bore + this.A * 2) * 100 * dt;
    gasFlow(G, this.iPl, ir, this.kRunner, dt, P.plenumArea, P.inRunnerArea, 1, 0);
    gDissipate(G, ir);
    const kI = this.kI[c], kE = this.kE[c];
    let inFlow = 0;
    if (kI !== 0) { inFlow = gasFlow(G, ir, g, kI, dt, P.inRunnerArea, this.A, 1, 0); gDissipate(G, ir); }
    gDissipate(G, g);
    if (kE !== 0) {
      const fe = gasFlow(G, g, er, kE, dt, this.A, P.exRunnerArea, 1, 0); gDissipate(G, g);
      if (fe > 0 && this.abArm > 0 && (this.lit[c] || gT(G, g) > P.abHot)) this.abFl[c] = 1;
    }
    gDissipate(G, er);
    const fp = gasFlow(G, er, es, this.kPrimary, dt, P.exRunnerArea, P.collectorArea, 1, 0);
    if (this.abArm > 0) {
      const jp = this.nc + this.bank[c];
      if (fp > 0) { if (this.abOn[c]) this.abFl[jp] = 1; } else if (fp < 0 && this.abOn[jp]) this.abFl[c] = 1;
    }
    const gi = this.gw, gh = this.gh, q = c + this.nc, q2 = c + 2 * this.nc;
    gUpdateVelocity(G, ir, dt, P.intakeDecay, gi[q], gh[q]);
    gUpdateVelocity(G, g, dt, 0.5, gi[c], gh[c]);
    gUpdateVelocity(G, er, dt, P.exhaustDecay, gi[q2], gh[q2]);
    this.cycleAir += inFlow;
    if (this.lit[c]) {
      if (inFlow > 1e-9 || inFlow < -1e-9) { this.lit[c] = 0; return; }
      // flame front grows sideways and downwards from the plug at the flame speed
      const tx = P.bore / 2, ty = volume / this.A;
      const lx = this.fX[c], ly = this.fY[c] * (volume / this.fLastV[c]), fs = this.fSpeed[c];
      const nx = Math.min(lx + dt * fs, tx), ny = Math.min(ly + dt * fs, ty);
      this.fX[c] = nx; this.fY[c] = ny;
      if (lx < nx || ly < ny) {
        const litVolume = Math.PI * (nx * nx * ny - lx * lx * ly);
        const fuel = gReact(G, g, (litVolume / volume) * G[g] * this.fEff[c], this.fPf[c], this.fPo[c]);
        G[g + 1] += fuel * P.fuelMolMass * P.fuelEnergy;
        const b0 = this.burn[c], b1 = Math.min(1, (nx * nx * ny) / (tx * tx * ty));
        if (b1 > b0) G[g + 8] *= b0 < 1 ? (1 - b1) / (1 - b0) : 0;
        this.burn[c] = b1;
      } else { this.lit[c] = 0; G[g + 8] = 0; }
      this.fLastV[c] = volume;
    }
  }

  /* Afterfire (addition). Fresh mixture that reaches an exhaust volume unburnt sits there as a pocket. It lights by
     itself if the gas around it is hot enough, or when a flame is blown into it; then it burns over the time a flame
     needs to cross it, and the heat goes into that volume's gas. The pressure that follows is what is heard. */
  afterburn(j, a, dt) {
    const G = this.G, P = this.P, n = G[a];
    const flame = this.abFl[j]; this.abFl[j] = 0;
    let lv = G[a + 8];
    if (!(lv > 0) || n <= 0) { G[a + 8] = 0; this.abOn[j] = 0; return; }
    if (!this.abOn[j]) {
      lv -= lv * (1 - lv) * dt / P.abMix; G[a + 8] = lv;
      const live = lv * n;
      if (this.abArm <= 0 || live < this.abMin[j]) return;
      let rate = P.abA * Math.exp(-P.abTa / (G[a + 1] / (2.5 * n * R_GAS)));
      if (flame) rate += P.abFlame;
      if (this.rand() >= rate * dt) return;
      this.abOn[j] = 1; this.abT[j] = 0; this.abN0[j] = live; this.abX[j] = 0;
      this.abTauV[j] = P.abTau * Math.sqrt(Math.max(0.02, lv * this.abLen[j] / P.abLref));
      const pipe = j >= this.nc, size = live / (pipe ? 0.08 : 0.012);
      if (size > 0.15) {
        this.abCount++; this.popMark = 1;
        if (this.abEvents.length < 64) this.abEvents.push({ b: pipe ? j - this.nc : this.bank[j], a: size > 1.5 ? 1.5 : size, k: pipe ? 3 : 0, c: pipe ? -1 : j });
      }
    }
    this.abT[j] += dt;
    const u = this.abT[j] / this.abTauV[j], x1 = 1 - Math.exp(-5 * u * u * u), live = G[a + 8] * n;
    let dn = (x1 - this.abX[j]) * this.abN0[j];
    this.abX[j] = x1;
    if (dn > live) dn = live;
    const fuel = gReact(G, a, dn, this.mixF, this.mixO), q = fuel * P.fuelMolMass * P.fuelEnergy * P.abEff;
    G[a + 1] += q; this.abHeat += q;
    const n1 = G[a], left = live - dn;
    G[a + 8] = n1 > 0 && left > 0 ? left / n1 : 0;
    if (u > 1.2) this.abOn[j] = 0;      // burnt out; what arrives afterwards gathers as a new pocket
  }

  /* Overrun map (addition): what the control unit does with one cylinder's next cycle while the map is active.
     Fuel off (air only), spark off (the whole charge goes out unburnt) or a late spark (still burning when the valve opens). */
  planSpark(c) {
    this.cutC[c] = 0; this.advC[c] = -10;
    const M = this.map, G = this.G, g = c * GS;
    if (!M) return;
    // at the rev limit the charge is treated as unfuelled, so the limiter does not load the pipes with mixture
    if (this.limTimer > 0) { G[g + 4] += G[g + 3]; G[g + 3] = 0; G[g + 8] = 0; return; }
    if (!this.mapOn) return;
    const R = this.rand;
    let mode;
    if (M.kind === 3) mode = this.cnPhase === 0 ? 2 : this.cnPhase === 1 ? 1 : 0;
    else { const r = R(); mode = r < M.lean ? 2 : r < M.lean + M.cut ? 1 : r < M.lean + M.cut + M.late ? 0 : 3; }
    if (mode === 3) return;                 // an ordinary cycle
    if (mode === 2) { G[g + 4] += G[g + 3]; G[g + 3] = 0; G[g + 8] = 0; this.cutC[c] = 1; }
    else if (mode === 1) this.cutC[c] = 1;
    else this.advC[c] = -(M.ret + M.retJ * R()) * DEG;
  }
  setMap(m) {
    this.map = m; this.mapOn = false; this.cutC.fill(0); this.advC.fill(-10); this.abOn.fill(0); this.abArm = 0;
    for (let c = 0; c < this.nc; c++) this.G[this.iEx + c * GS + 8] = 0;
    for (let b = 0; b < this.nb; b++) this.G[this.iES + b * GS + 8] = 0;
  }

  /* Level of the far bank against the near one. The two together keep the loudness of the original's V8 (ratio 0.354). */
  setLump(ratio) {
    const P = this.P, nc = this.nc, norm = 1.354 / (1 + ratio);
    this.P.lump = ratio;
    for (let c = 0; c < nc; c++) {
      const L = this.header[c] + P.pipeLen[0];
      this.gainC[c] = P.audioVolume / nc / (L * L) * norm * (this.bank[c] ? ratio : 1);
    }
  }

  throttleOpen() {
    const P = this.P;
    const plate = P.idlePlate * (1 - Math.pow(this.pedal, P.throttleGamma));
    let open = Math.cos(plate * Math.PI / 2);
    if (this.ignition) {
      // idle air control: a small extra opening that holds the idle speed with the pedal released
      // (with the speed given from outside the slow trim in step() does not run, the rest is the same)
      const e = (P.idleRpm - this.rpm()) / 1000;
      let idle = this.idleI + P.idleKp * e;
      if (this.fixedIdle !== undefined) idle = this.fixedIdle;
      if (idle < 0.002) idle = 0.002; else if (idle > 0.08) idle = 0.08;
      if (idle > open) open = idle;
    }
    if (this.mapOn) {
      // the map holds the throttle open a little so air and fuel keep going through; scaled with speed to keep the charge per cycle steady
      let o = this.map.air * this.popAir * this.rpm() / 4000;
      if (this.map.kind === 3 && this.cnPhase === 2) o *= 0.5;
      if (o > 0.3) o = 0.3;
      if (o > open) open = o;
    }
    return open;
  }

  step() {
    const P = this.P, G = this.G, dt = this.dt, nc = this.nc;
    // externally driven speed (OBD mode)
    if (this.driveRpm >= 0) { this.omega += (this.driveRpm * Math.PI / 30 - this.omega) * Math.min(1, dt * 40); if (this.driveRpm === 0 && this.omega < 0.5) this.omega = 0; }
    const th0 = this.theta;
    let th1 = th0 + this.omega * dt;
    // overrun map: active for a while after the pedal is released, above a set speed
    const M = this.map;
    if (this.pedal < 0.05) this.liftT += dt; else this.liftT = 0;
    let on = false;
    if (M && this.ignition && !this.starter && this.pedal < 0.05 && this.liftT < M.dur) on = this.rpm() > (this.mapOn ? M.rpmLo : M.rpmLo + 200);
    if (on && !this.mapOn) { this.cnPhase = 0; this.cnT = M.purge || 0; }
    this.mapOn = on;
    if (on) {
      this.abArm = 0.4;
      if (M.kind === 3) {
        this.cnT -= dt;
        if (this.cnT <= 0) {
          this.cnPhase = (this.cnPhase + 1) % 3;
          this.cnT = this.cnPhase === 0 ? M.purge : this.cnPhase === 1 ? M.acc[0] + (M.acc[1] - M.acc[0]) * this.rand() : M.fire;
        }
      }
    } else if (this.abArm > 0) this.abArm -= dt;
    // ignition
    if (this.ignition && this.limTimer === 0 && this.omega > 0) {
      const tadv = lerpTable(P.timingRpm, P.timingAdv, this.rpm()) * DEG;
      for (let c = 0; c < nc; c++) {
        if (this.cutC[c]) continue;
        const adv = this.advC[c] > -9 ? this.advC[c] : tadv;
        let a = (this.fire[c] - adv) % FOURPI;
        if (a < 0) a += FOURPI;
        if ((a >= th0 && a < th1) || (a + FOURPI >= th0 && a + FOURPI < th1)) { this.ignite(c); if (this.advC[c] > -9) this.popMark = 1; }   // a late spark of the overrun map counts as a pop for the pop volume
      }
    }
    this.limTimer -= dt;
    if (this.rpm() > P.revLimit) this.limTimer = P.limiterDuration;
    if (this.limTimer < 0) this.limTimer = 0;
    let wrapped = false;
    if (th1 >= FOURPI) { th1 -= FOURPI; wrapped = true; }
    this.theta = th1;
    // piston motion: volume change does work on the gas, valves follow the cams
    let tq = 0;
    const r = this.r, L = P.rod, TN = this.TN;
    for (let c = 0; c < nc; c++) {
      let phi = th1 - this.fire[c];
      if (phi < 0) phi += FOURPI;
      const sn = Math.sin(phi), cs = Math.cos(phi), q = Math.sqrt(L * L - r * r * sn * sn);
      const V = this.Vc + this.A * (r + L - (r * cs + q));
      const a = c * GS, pr = G[a + 1] / (2.5 * G[a + 2]);
      const e = G[a + 1] - (V - G[a + 2]) * pr;
      G[a + 1] = e < 0 ? 0 : e; G[a + 2] = V;
      tq += (pr - ATM) * this.A * (r * sn + r * r * sn * cs / q);
      const f = phi / FOURPI * TN, i = f | 0, t = f - i;
      this.kI[c] = this.kIn[i] + (this.kIn[i + 1] - this.kIn[i]) * t;
      this.kE[c] = this.kEx[i] + (this.kEx[i + 1] - this.kEx[i]) * t;
      // 60 degrees after the intake stroke ends: the valve is as good as shut, decide this cycle's fuel and spark
      if (this.phiP[c] < PLAN_PHI && phi >= PLAN_PHI && (M || this.cutC[c] || this.advC[c] > -9)) this.planSpark(c);
      this.phiP[c] = phi;
    }
    // fluid sub-steps
    const fdt = dt / P.fluidSteps, open = this.throttleOpen() * this.kThrottle;
    const nG = 3 * nc;
    for (let s = 0; s < P.fluidSteps; s++) {
      for (let b = 0; b < this.nb; b++) {
        const es = this.iES + b * GS;
        gReset(G, this.iAtE, ATM, T25, 0, 1, 0);
        gasFlow(G, this.iAtE, es, this.kOutlet, fdt, P.collectorArea, 10, 1, 0);
        gDissipate(G, es);
        gUpdateVelocity(G, es, fdt, P.exhaustDecay, this.gw[nG + 3 + b], this.gh[nG + 3 + b]);
      }
      gReset(G, this.iAtI, ATM, T25, this.mixF, this.mixI, this.mixO, 1);
      gasFlow(G, this.iAtI, this.iPl, open, fdt, 10, P.plenumArea, 0, -1);
      gDissipate(G, this.iPl);
      gUpdateVelocity(G, this.iPl, fdt, P.intakeDecay, this.gw[nG], this.gh[nG]);
      for (let c = 0; c < nc; c++) this.chamberFlow(c, fdt);
    }
    if (M || this.abArm > 0) {
      for (let c = 0; c < nc; c++) this.afterburn(c, this.iEx + c * GS, dt);
      for (let b = 0; b < this.nb; b++) this.afterburn(nc + b, this.iES + b * GS, dt);
    }
    // crank: gas torque against friction and inertia
    this.torque = tq;
    this.torqueAvg += (tq - this.torqueAvg) * dt * 8;
    this.cycleTorque += tq; this.cycleSteps++;
    if (this.driveRpm < 0) {
      let net = tq;
      if (this.omega > 0.5) net -= P.fricC0 + P.fricC1 * this.omega;
      if (this.starter) {
        const lim = P.starterRpm * Math.PI / 30;
        if (this.omega < lim) net += P.starterTorque * (1 - this.omega / lim);
      }
      let I = P.inertia;
      if (this.mode === 1) {
        // under load: extra inertia and a brake that grows with speed squared, so each throttle opening settles at its own speed
        I += this.gearInertia; net -= this.speedLoad * this.omega * this.omega;
        if (this.pedal < 0.02 && this.rpm() > P.idleRpm + 300) net -= this.brakeTorque;
      }
      this.omega += net / I * dt;
      if (this.omega < 0) this.omega = 0;
      if (this.starter && this.rpm() > P.starterRpm * 2) this.starter = false;
      if (this.ignition && this.pedal < 0.02 && this.rpm() < P.idleRpm + 150) {
        // slow trim, only near idle, so coasting down from high revs does not wind it away
        this.idleI += (P.idleRpm - this.rpm()) / 1000 * dt * P.idleKi;
        if (this.idleI < 0.003) this.idleI = 0.003; else if (this.idleI > 0.03) this.idleI = 0.03;
      }
    }
    // sound: exhaust primary pressure of every cylinder, delayed by its pipe length
    const rp = Math.min(this.rpm(), 40) / 40, att = rp * rp * rp;
    const o = this.out; o[0] = 0; o[1] = 0;
    for (let c = 0; c < nc; c++) {
      const er = this.iEx + c * GS;
      const sig = att * 1600 * ((gP(G, er) - ATM) + 0.1 * gDyn(G, er, 1, 0) + 0.1 * gDyn(G, er, -1, 0));
      const d = this.delay[c]; let p = this.dpos[c];
      const delayed = d[p]; d[p] = sig; p++; if (p >= d.length) p = 0; this.dpos[c] = p;
      o[this.bank[c]] += this.gainC[c] * delayed;
    }
    // per-cycle snapshot for the visualisation (every 2 degrees)
    const si = (th1 / FOURPI * this.SN) | 0;
    if (si !== this.snapIdx) {
      this.snapIdx = si;
      let q = si * this.snapStride; const S = this.snap;
      for (let c = 0; c < nc; c++) {
        S[q++] = gP(G, c * GS); S[q++] = gP(G, this.iEx + c * GS);
        S[q++] = this.lit[c] ? this.burn[c] : -1;
      }
      S[q++] = o[0]; S[q++] = o[1]; S[q++] = gP(G, this.iPl); S[q++] = tq;
    }
    if (wrapped) {
      this.lastCycleTorque = this.cycleTorque / Math.max(1, this.cycleSteps);
      this.cycleTorque = 0; this.cycleSteps = 0;
      this.lastCycleAir = this.cycleAir; this.cycleAir = 0;
      this.snapDone.set(this.snap); this.snapReady = true;
    }
  }
}

/* ---------- audio: port of Synthesizer ---------- */
class Butter4 {
  constructor(fc, fs) { this.x = [0, 0, 0, 0]; this.y = [0, 0, 0, 0]; this.a = [1, 0, 0, 0, 0]; this.f4 = 0; this.set(fc, fs); }
  set(fc, fs) {
    const f = Math.tan(Math.PI * Math.min(fc, fs * 0.49) / fs), f2 = f * f, f3 = f2 * f, f4 = f2 * f2;
    const m = -2 * Math.cos(5 * Math.PI / 8), n = -2 * Math.cos(7 * Math.PI / 8);
    const a0 = 1 + (m + n) * f + (2 + n * m) * f2 + (m + n) * f3 + f4;
    this.a[0] = a0;
    this.a[1] = (-4 - 2 * (n + m) * f + 2 * (m + n) * f3 + 4 * f4) / a0;
    this.a[2] = (6 - 2 * (2 + m * n) * f2 + 6 * f4) / a0;
    this.a[3] = (-4 + 2 * (m + n) * f - 2 * (m + n) * f3 + 4 * f4) / a0;
    this.a[4] = (1 - (n + m) * f + (2 + m * n) * f2 - (m + n) * f3 + f4) / a0;
    this.f4 = f4;
  }
  f(s) {
    const x = this.x, y = this.y, a = this.a;
    s += 1e-18;
    const out = this.f4 / a[0] * (s + 4 * x[0] + 6 * x[1] + 4 * x[2] + x[3])
      - a[1] * y[0] - a[2] * y[1] - a[3] * y[2] - a[4] * y[3];
    x[3] = x[2]; x[2] = x[1]; x[1] = x[0]; x[0] = s;
    y[3] = y[2]; y[2] = y[1]; y[1] = y[0]; y[0] = out;
    return out;
  }
}

const SP_RING = 512, SP_DELAY = 160, SP_LATE = 320;
function synthDefaults() {
  return { hfGain: 0.01, noise: 1.0, jitter: 0.6, jitterCut: 10000, noiseCut: 2000, inputCut: 1900, steep: 0, steepRef: 2e6, steepMin: 0.3 };
}

/* Stage before the exhaust impulse response: turns the simulated pipe pressure into the
   signal that excites the exhaust (one channel per bank). */
class SynthPre {
  constructor(fs, channels, params, seed) {
    this.fs = fs; this.nch = channels; this.S = Object.assign(synthDefaults(), params || {});
    this.rand = mulberry(seed || 777);
    this.ch = [];
    for (let i = 0; i < channels; i++) {
      this.ch.push({
        aa: new Butter4(this.S.inputCut, fs), jn: new Butter4(this.S.jitterCut, fs), an: new Butter4(this.S.noiseCut, fs),
        hist: new Float64Array(10), off: 0, dc: 0, prev: 0,
        sbuf: new Float64Array(SP_RING), sn: 0, sa: SP_DELAY, sx: 0
      });
    }
    this.dcAlpha = (1 / fs) / (1 / (10 * 2 * Math.PI) + 1 / fs);
  }
  retune() {
    for (const c of this.ch) { c.aa.set(this.S.inputCut, this.fs); c.jn.set(this.S.jitterCut, this.fs); c.an.set(this.S.noiseCut, this.fs); }
  }
  /* Addition (not in Engine Simulator): a strong pressure wave travels faster than a weak one, so on the way down an open
     pipe the front of each pulse catches up with its foot and gets steeper. Every sample is sent on with an arrival time
     that is earlier the higher its pressure (steep = samples earlier at steepRef); samples may not overtake, they bunch up
     (steepMin = closest spacing), which is the steep front. What comes out repeats with the engine: it is not noise. */
  steepen(c, x) {
    const S = this.S, n = ++c.sn;
    let adv = S.steep * x / S.steepRef;
    if (adv > SP_DELAY - 2) adv = SP_DELAY - 2; else if (adv < -SP_LATE) adv = -SP_LATE;
    let a = n + SP_DELAY - adv;
    const amin = c.sa + S.steepMin;
    if (a < amin) a = amin;
    const span = a - c.sa, x0 = c.sx, buf = c.sbuf;
    for (let m = Math.floor(c.sa) + 1; m <= a; m++) buf[m & (SP_RING - 1)] = x0 + (x - x0) * ((m - c.sa) / span);
    c.sa = a; c.sx = x;
    if (n > 1e9) { c.sn -= 1 << 30; c.sa -= 1 << 30; }
    return buf[n & (SP_RING - 1)];
  }
  f(i, sample) {
    const c = this.ch[i], S = this.S, MJ = 10;
    let x = c.aa.f(sample);
    if (S.steep > 0) x = this.steepen(c, x);
    // jitter: read the last few samples at a randomly wandering position
    c.hist[c.off] = x; c.off++; if (c.off >= MJ) c.off = 0;
    let s = c.jn.f(this.rand() * (MJ - 1) * S.jitter);
    let s0 = Math.floor(s), s1 = Math.ceil(s);
    if (s0 < 0) s0 = 0; else if (s0 > MJ - 1) s0 = MJ - 1;
    if (s1 < 0) s1 = 0; else if (s1 > MJ - 1) s1 = MJ - 1;
    const fr = s - s0;
    let i0 = s0 + c.off, i1 = s1 + c.off;
    if (i0 >= MJ) i0 -= MJ; if (i1 >= MJ) i1 -= MJ;
    const fin = c.hist[i1] * fr + c.hist[i0] * (1 - fr);
    c.dc = this.dcAlpha * fin + (1 - this.dcAlpha) * c.dc;
    const f = fin - c.dc;
    const fp = (fin - c.prev) * this.fs; c.prev = fin;
    const r = c.an.f(2 * this.rand() - 1);
    const rm = S.noise * r + (1 - S.noise);
    return fp * S.hfGain + f * rm * (1 - S.hfGain);
  }
}

/* Stage after the impulse response: port of LevelingFilter (values in 16-bit scale). */
class Leveler {
  constructor() { this.peak = 30000; this.att = 1; this.target = 30000; this.maxGain = 1.9; this.minGain = 0.00001; this.hold = 0; this.slow = 0; this.slowK = 0.99985; }
  f(mono) {
    this.peak *= 0.999;
    const a = Math.abs(mono);
    if (a > this.peak) this.peak = a;
    if (this.peak < 1e-6) this.peak = 1e-6;
    let pk = this.peak;
    if (this.hold > 0) {
      // addition: after a loud moment the gain is not allowed to shoot straight back up, so what follows a pop stays quieter than the pop
      this.slow *= this.slowK; if (a > this.slow) this.slow = a;
      const h = this.slow * this.hold; if (h > pk) pk = h;
    }
    let g = this.target / pk;
    if (g < this.minGain) g = this.minGain; else if (g > this.maxGain) g = this.maxGain;
    this.att = 0.9 * this.att + 0.1 * g;
    return this.att;
  }
}

/* ---------- exhaust choices (additions) ----------
   Each choice is one recorded impulse response plus how bright the signal feeding it is, how much the
   two banks are blended before the mufflers (H-pipe: little, X-pipe: more) and how loud it ends up.
   ref is the raw level this exhaust reaches at full throttle; the output stage measures loudness against it. */
function exhaustPresets(key) {
  const all = {
    coyote: {
      stock: { ir: 'smooth', level: 0.6, ref: 3.2e6, xmix: 0.15, synth: { inputCut: 1500, noise: 1.0, jitter: 0.6 } },
      borla: { ir: 'open1', level: 0.85, ref: 1.85e7, xmix: 0.3, synth: { inputCut: 2200, noise: 1.0, jitter: 0.1, jitterCut: 4000, steep: 60 } },
      corsa: { ir: 'open2', level: 0.9, ref: 2.8e7, xmix: 0.3, synth: { inputCut: 2300, noise: 0.85, jitter: 0.6 } }
    },
    // both banks of the V12 meet in one silencer, so they are mixed far more than on the V8
    v12: {
      stock: { ir: 'smooth', level: 0.7, ref: 1.8e6, xmix: 0.5, synth: { inputCut: 2600, noise: 1.0, jitter: 0.3 } },
      akra: { ir: 'open2', level: 0.88, ref: 1.0e7, xmix: 0.5, synth: { inputCut: 3800, noise: 0.9, jitter: 0.25, steep: 30 } },
      gintani: { ir: 'open1', level: 0.92, ref: 1.2e7, xmix: 0.5, synth: { inputCut: 5200, noise: 0.9, jitter: 0.1, jitterCut: 4000, steep: 60 } }
    }
  };
  return all[key || 'coyote'];
}

/* ---------- overrun maps (addition) ----------
   Pops are not a sound that is added: they come out of the engine calculation. Each map only says what the
   control unit does after the pedal is released (see planSpark); what that does to the pipe pressure is computed.
   air: throttle held open (share of full flow at 4000 rpm); lean / cut: share of cycles with fuel off / spark off;
   ret + retJ: how late the remaining sparks are (degrees after top dead centre); dur: how long the map stays on (s).
   kind 3 works in rounds: air only (cools the pipes), then fuel with no spark (the pipes fill), then sparks (it goes off). */
function popMaps() {
  return [
    null,
    { kind: 1, rpmLo: 1500, dur: 3.5, air: 0.030, lean: 0.50, cut: 0.06, late: 0.10, ret: 14, retJ: 16 },
    { kind: 2, rpmLo: 1400, dur: 5.0, air: 0.042, lean: 0.42, cut: 0.11, late: 0.15, ret: 18, retJ: 18 },
    { kind: 3, rpmLo: 1900, dur: 3.4, air: 0.085, purge: 0.17, acc: [0.13, 0.40], fire: 0.05, ret: 22, retJ: 8 }
  ];
}

/* Runs the engine at the simulation rate and resamples its output to the audio rate. */
class EngineAudio {
  constructor(fs, engineParams, synthParams) {
    this.fs = fs; this.sim = new EngineSim(engineParams);
    this.pre = new SynthPre(fs, this.sim.nb, synthParams);
    this.xmix = 0;
    this.acc = 0; this.prev = new Float64Array(2); this.cur = new Float64Array(2);
    this.pop = 0; this.popHold = 0; this.popHoldN = Math.round(0.035 * fs); this.popK = Math.exp(-1 / (0.06 * fs));
  }
  /* Pop marker (addition): 1 from the moment a pocket lights in the exhaust, held for 35 ms, then falling away over about 60 ms,
     which covers the time the pipe response rings. It is not heard; the output stage uses it to turn pops up or down. */
  mark() {
    if (this.sim.popMark) { this.sim.popMark = 0; this.pop = 1; this.popHold = this.popHoldN; }
    else if (this.popHold > 0) this.popHold--;
    else if (this.pop > 0) { this.pop *= this.popK; if (this.pop < 1e-4) this.pop = 0; }
    return this.pop;
  }
  /* L, Rr: signal per bank, before the impulse response; Pc (optional): the pop marker */
  render(L, Rr, n, Pc) {
    const sim = this.sim, inc = sim.P.simHz / this.fs, pv = this.prev, cu = this.cur, m = this.xmix;
    if (sim.omega === 0 && !sim.starter && sim.driveRpm <= 0) {
      // engine at rest: nothing moves, let the filters ring out
      for (let i = 0; i < n; i++) { L[i] = this.pre.f(0, 0); Rr[i] = this.pre.f(1, 0); const c = this.mark(); if (Pc) Pc[i] = c; }
      pv[0] = pv[1] = cu[0] = cu[1] = 0;
      return;
    }
    for (let i = 0; i < n; i++) {
      this.acc += inc;
      while (this.acc >= 1) {
        this.acc -= 1; pv[0] = cu[0]; pv[1] = cu[1];
        sim.step(); cu[0] = sim.out[0]; cu[1] = sim.out[1];
      }
      const f = this.acc, a = pv[0] * (1 - f) + cu[0] * f, b = pv[1] * (1 - f) + cu[1] * f;
      L[i] = this.pre.f(0, a + m * (b - a));
      Rr[i] = this.pre.f(1, b + m * (a - b));
      const c = this.mark(); if (Pc) Pc[i] = c;
    }
  }
}

/* ---------- hosts: the same code runs in the audio worklet and in the main-thread fallback ---------- */
class EngineHost {
  /* engineParams: a full set of engine numbers, or { key } naming one of engines() */
  constructor(fs, engineParams, synthParams) {
    if (engineParams && engineParams.key) engineParams = engines()[engineParams.key].params();
    this.fs = fs; this.ea = new EngineAudio(fs, engineParams, synthParams);
    this.busy = 0; this.frames = 0; this.clock = 0; this.car = null;
  }
  message(m) {
    const s = this.ea.sim;
    if (m.t === 'car') {
      // readings from a real car (OBD): engine speed in rpm (already stretched by the page to this engine's range) and pedal 0..1,
      // each whenever it arrives; top: the speed never to go past (just under the rev limit); off: back to the page's controls
      if (m.off) { if (this.car) { this.car = null; s.driveRpm = -1; s.ignition = false; s.starter = false; s.pedal = 0; } return; }
      let c = this.car;
      if (!c) c = this.car = { rpm: m.rpm || 0, out: m.rpm || 0, slope: 0, gap: 0.1, t: this.clock, pedal: m.pedal || 0, pout: m.pedal || 0 };
      if (m.rpm !== undefined) {
        const dt = (this.clock - c.t) / this.fs;
        if (dt > 0.004) { c.slope += ((m.rpm - c.rpm) / dt - c.slope) * 0.6; c.gap += (Math.min(dt, 0.5) - c.gap) * 0.3; }
        c.rpm = m.rpm; c.t = this.clock;
      }
      if (m.pedal !== undefined) c.pedal = m.pedal;
      if (m.top !== undefined) c.top = m.top;
      return;
    }
    if (m.t === 'pedal') s.pedal = m.v;
    else if (m.t === 'start') { s.ignition = true; s.starter = true; }
    else if (m.t === 'stop') { s.ignition = false; s.starter = false; }
    else if (m.t === 'mode') s.mode = m.v;
    else if (m.t === 'drive') s.driveRpm = m.v;
    else if (m.t === 'synth') { Object.assign(this.ea.pre.S, m.v); this.ea.pre.retune(); }
    else if (m.t === 'exhaust') { this.ea.xmix = m.xmix; Object.assign(this.ea.pre.S, synthDefaults(), m.synth); this.ea.pre.retune(); }
    else if (m.t === 'pop') s.setMap(popMaps()[m.v] || null);
    else if (m.t === 'popAir') s.popAir = m.v;
    else if (m.t === 'lump') s.setLump(m.v);
    else if (m.t === 'engine') {
      // another engine (by its key in engines()). It keeps the pedal, the load setting and the map; if the old one was running,
      // the new one is cranked and started
      const E = engines()[m.key]; if (!E) return;
      const n = new EngineSim(E.params()), ea = this.ea;
      n.pedal = s.pedal; n.ignition = s.ignition; n.starter = s.ignition && s.driveRpm < 0; n.mode = s.mode; n.driveRpm = s.driveRpm; n.popAir = s.popAir; n.setMap(s.map);
      ea.sim = n; ea.acc = 0; ea.prev.fill(0); ea.cur.fill(0);
    }
  }
  /* Car readings come 10 to 30 times a second. Between two of them the speed is carried on along its last slope (only when it
     is clearly rising or falling, so an idling engine does not flutter) and smoothed over 30 ms, so the sound moves without steps. */
  follow(m) {
    const c = this.car, s = this.ea.sim, el = (this.clock - c.t) / this.fs, k = 1 - Math.exp(-m / this.fs / 0.03);
    const a = Math.abs(c.slope), w = a < 250 ? 0 : a > 900 ? 1 : (a - 250) / 650;
    let target = el > 1.5 ? c.rpm : c.rpm + c.slope * w * 0.8 * Math.min(el, c.gap * 1.2, 0.2);
    if (target < 0) target = 0; else if (c.top && target > c.top) target = c.top;
    c.out += (target - c.out) * k; c.pout += (c.pedal - c.pout) * k;
    if (target === 0 && c.out < 20) c.out = 0;
    s.driveRpm = c.out; s.pedal = c.pout; s.ignition = c.out > 250; s.starter = false;
  }
  render(L, Rr, n, Pc) {
    const t0 = Date.now();
    if (!this.car) { this.ea.render(L, Rr, n, Pc); this.clock += n; }
    else for (let i = 0; i < n; i += 128) { const m = Math.min(128, n - i); this.follow(m); this.ea.render(L.subarray(i, i + m), Rr.subarray(i, i + m), m, Pc ? Pc.subarray(i, i + m) : undefined); this.clock += m; }
    this.busy += Date.now() - t0; this.frames += n;
  }
  telemetry() {
    const s = this.ea.sim, P = s.P;
    let hot = 0;
    for (let c = 0; c < s.nc; c++) hot += s.exT(c);
    const exT = hot / s.nc;
    hot = (exT - 500) / 900;
    const fr = s.omega > 0.5 ? P.fricC0 + P.fricC1 * s.omega : 0;
    const t = {
      rpm: s.rpm(), tq: s.lastCycleTorque - fr, map: s.mapP(), thr: s.throttleOpen(), lim: s.limTimer > 0,
      ign: s.ignition, starter: s.starter, cpu: this.frames ? (this.busy / 1000) / (this.frames / this.fs) : 0, snap: null,
      adv: lerpTable(P.timingRpm, P.timingAdv, s.rpm()), heat: hot < 0 ? 0 : hot > 1 ? 1 : hot, over: s.mapOn ? 1 : 0, phase: s.mapOn && s.map.kind === 3 ? s.cnPhase : -1,
      lifted: s.pedal < 0.05, pops: s.abEvents, popCount: s.abCount, exT: exT, car: !!this.car, nc: s.nc
    };
    s.abEvents = [];
    this.busy = 0; this.frames = 0;
    if (s.snapReady) { s.snapReady = false; t.snap = new Float32Array(s.snapDone); }
    return t;
  }
}

/* Output stage. The signal goes through the leveler (port of LevelingFilter) and a slower stage that gives back
   part of the loud/quiet difference the leveler removes. Pops are part of the same signal. */
class LevelHost {
  constructor(fs) {
    this.fs = fs || 44100;
    this.lev = new Leveler(); this.lev.maxGain = 10; this.keep = 0.3; this.ref = 2.0e7; this.width = 0.3; this.env = 0; this.dyn = 1; this.dynMax = 1;
    this.on = true; this.gain = 1; this.k = 0; this.outPeak = 0; this.relK = 0.0001; this.level = 1; this.over = 0; this.duck = 1; this.duckT = 1;
    this.popVol = 1; this.base = 1; this.pc = 0;
    this.lev.slowK = Math.exp(-1 / (0.15 * this.fs));
  }
  message(m) {
    if (m.keep !== undefined) this.keep = m.keep;
    if (m.width !== undefined) this.width = m.width;
    if (m.maxGain !== undefined) this.lev.maxGain = m.maxGain;
    if (m.on !== undefined) this.on = m.on;
    if (m.level !== undefined) this.level = m.level;
    if (m.ref !== undefined) this.ref = m.ref;
    if (m.hold !== undefined) this.lev.hold = m.hold;
    if (m.dynMax !== undefined) this.dynMax = m.dynMax;
    if (m.duck !== undefined) this.duckT = m.duck;
    if (m.popVol !== undefined) this.popVol = m.popVol;
    if (m.base !== undefined) this.base = m.base;
  }
  /* pc (optional): the pop marker from the engine. Pop volume (addition): while a pop sounds the output is multiplied by popVol,
     otherwise by 1; base lowers everything by the same factor when a louder pop would not fit under the output limit, so the
     pop keeps its place and the exhaust steps back instead. With popVol 1 and base 1 nothing changes. */
  process(aL, aR, oL, oR, n, pc) {
    const lev = this.lev, w = this.width, pv1 = this.popVol - 1, base = this.base;
    for (let i = 0; i < n; i++) {
      const a = aL[i], b = aR ? aR[i] : 0;
      const g = lev.f(a + b);
      // slower envelope of the raw level: keeps part of the loud/quiet difference the leveler removes
      this.env += (lev.peak - this.env) * (lev.peak > this.env ? 0.002 : this.relK);
      if ((this.k++ & 31) === 0) this.dyn = this.keep > 0 ? Math.min(this.dynMax, Math.pow(Math.max(this.env, 1) / this.ref, this.keep)) : 1;
      // duck: while the starter turns the engine, or it runs down with the ignition off, there is almost no real signal and the
      // leveler would lift the rounding of the calculation up to listening level; the page turns the output down for that time
      this.duck += (this.duckT - this.duck) * 0.0004;
      let k = (this.on ? g : 1e-5) * this.dyn * this.duck * 0.58 * this.level / (32768 * (1 + w));
      if (pv1 !== 0 || base !== 1) {
        const c = pc ? pc[i] : 0;
        this.pc += (c - this.pc) * (c > this.pc ? 0.2 : 1);
        k *= base * (1 + pv1 * this.pc);
      }
      let l = k * (a * (1 + w) + b * (1 - w)), r = k * (a * (1 - w) + b * (1 + w));
      const al = l < 0 ? -l : l, ar = r < 0 ? -r : r;
      if (al > 0.8) { l = (l < 0 ? -1 : 1) * (0.8 + 0.2 * Math.tanh((al - 0.8) / 0.2)); this.over++; }
      if (ar > 0.8) r = (r < 0 ? -1 : 1) * (0.8 + 0.2 * Math.tanh((ar - 0.8) / 0.2));
      oL[i] = l; oR[i] = r;
      if (l > this.outPeak) this.outPeak = l; else if (-l > this.outPeak) this.outPeak = -l;
    }
    this.gain = lev.att;
  }
  telemetry() { const t = { gain: this.gain, dyn: this.dyn, peak: this.outPeak, raw: lev_raw(this.lev), over: this.over }; this.outPeak = 0; this.over = 0; return t; }
}
function lev_raw(l) { return l.peak; }

/* ---------- tunnel (addition) ----------
   The echo of a road tunnel, worked out from its shape instead of taken from a recording. The tunnel is a long straight tube
   with a rectangular cross-section (w wide, h high). The tailpipes are at (sx, sy) in that cross-section and the sound is picked
   up at two points to the left and right of the driver, dz further along. Every reflection off the walls, the roof and the road
   is a mirror image of the tailpipes; each one arrives after its distance / speed of sound, weaker by 1 / distance, and loses
   more of its highs the further it travelled (rt: seconds for each band to fade by 60 dB; tone: how much of each band the
   walls give back at all). late lifts the far reflections above what an endless, perfectly straight tube would return (0: none;
   0.5: the echo fades evenly, as it does when bends, portals and other traffic send sound back). The first few arrive exactly where
   the geometry puts them; later ones are moved about at random (a real tunnel is arched and rough, a perfect box would ring at
   one pitch) and get a random sign, which leaves a dense, smooth tail. The direct sound and the bare road reflection are left
   out: the dry signal already is that. Returns [left, right], each scaled so that below 1 kHz it is on average as loud as the dry signal. */
function tunnelResponse(fs, o) {
  o = Object.assign({ w: 9.5, h: 6.0, sx: 6.3, sy: 0.35, lx: [5.6, 7.0], ly: 1.15, dz: 2.5, len: 2.2, late: 0.5,
    rt: [2.4, 2.2, 1.8, 1.2, 0.7], tone: [1, 1, 0.85, 0.6, 0.35], cuts: [250, 1000, 3000, 7000], lowCut: 60, seed: 20261230 }, o);
  const C = 343, n = Math.round(o.len * fs), rmax = o.len * C, nb = o.rt.length, out = [];
  const d0 = Math.sqrt(o.dz * o.dz + (o.lx[0] - o.sx) * (o.lx[0] - o.sx) + (o.ly - o.sy) * (o.ly - o.sy));
  const kb = o.rt.map(rt => 6.908 / (C * rt));              // amplitude loss per metre in each band
  const fall = 1 - o.late;
  for (let ch = 0; ch < 2; ch++) {
    const rnd = mulberry(o.seed + 7919 * ch), bands = []; for (let b = 0; b < nb; b++) bands.push(new Float32Array(n));
    const gauss = () => { let u = 0; for (let k = 0; k < 6; k++) u += rnd(); return (u - 3) * 1.4142; };
    const mMax = Math.ceil(rmax / (2 * o.w)) + 1, nMax = Math.ceil(rmax / (2 * o.h)) + 1, lx = o.lx[ch];
    for (let m = -mMax; m <= mMax; m++) for (let px = 0; px < 2; px++) {
      const x = 2 * m * o.w + (px ? -o.sx : o.sx), ox = px ? Math.abs(2 * m - 1) : Math.abs(2 * m), dx = x - lx;
      if (Math.abs(dx) > rmax) continue;
      for (let q = -nMax; q <= nMax; q++) for (let py = 0; py < 2; py++) {
        const y = 2 * q * o.h + (py ? -o.sy : o.sy), oy = py ? Math.abs(2 * q - 1) : Math.abs(2 * q), order = ox + oy;
        if (order === 0 || (ox === 0 && py === 1 && q === 0)) continue;   // the direct sound; the road reflection alone
        const dy = y - o.ly;
        let r = Math.sqrt(dx * dx + dy * dy + o.dz * o.dz);
        if (order > 1) r += gauss() * Math.min(4, 0.5 * (order - 1));
        if (r > rmax || r < d0) continue;
        const i = Math.round(r / C * fs); if (i >= n) continue;
        const sign = order > 2 && rnd() < 0.5 ? -1 : 1, a = sign * Math.pow(d0 / r, fall), dr = r - d0;
        for (let b = 0; b < nb; b++) bands[b][i] += a * o.tone[b] * Math.exp(-kb[b] * dr);
      }
    }
    // each band keeps only its own part of the spectrum, then they are added up
    const y = new Float32Array(n);
    for (let b = 0; b < nb; b++) {
      const lo = b > 0 ? new Butter4(o.cuts[b - 1], fs) : null, hi = b < nb - 1 ? new Butter4(o.cuts[b], fs) : null, x = bands[b];
      for (let i = 0; i < n; i++) { const v = x[i]; y[i] += (hi ? hi.f(v) : v) - (lo ? lo.f(v) : 0); }
    }
    // no rumble below the engine's lowest notes, and a soft end instead of a cut
    const k = Math.exp(-2 * Math.PI * o.lowCut / fs), fade = Math.round(0.15 * fs);
    for (let pass = 0; pass < 2; pass++) { let lp = 0; for (let i = 0; i < n; i++) { lp = k * lp + (1 - k) * y[i]; y[i] -= lp; } }
    for (let i = 0; i < fade; i++) y[n - 1 - i] *= i / fade;
    out.push(y);
  }
  // loudness: the part below 1 kHz, where the engine's notes are, carries as much as the dry signal does there
  for (let ch = 0; ch < 2; ch++) {
    const lp = new Butter4(1000, fs), y = out[ch]; let e = 0;
    for (let i = 0; i < y.length; i++) { const v = lp.f(y[i]); e += v * v; }
    const g = Math.sqrt((1000 / (fs / 2)) / e);
    for (let i = 0; i < y.length; i++) y[i] *= g;
  }
  return out;
}
/* How the page mixes the tunnel in. amount 0..1 → the echo's level against the dry sound (wet), with both turned down together
   (dry) so the total stays about as loud as without the tunnel. */
function tunnelMix(amount) {
  const w = 1.25 * Math.pow(Math.max(0, Math.min(1, amount)), 1.2), d = 1 / Math.sqrt(1 + w * w);
  return { dry: d, wet: w * d };
}
/* The same soft limit as the output stage (straight up to 0.8, then bending towards 1), as a table for sums as large as ±2:
   the dry sound and the echo are added after the output stage, and their sum must not run into the hard end of the scale. */
function softLimitCurve(points) {
  const c = new Float32Array(points);
  for (let i = 0; i < points; i++) { const a = 4 * i / (points - 1) - 2, m = a < 0 ? -a : a; c[i] = m <= 0.8 ? a : (a < 0 ? -1 : 1) * (0.8 + 0.2 * Math.tanh((m - 0.8) / 0.2)); }
  return c;
}

/* Holds the engine at fixed speeds with the pedal down and measures torque (used for the dyno chart). */
function dynoPoint(params, rpm) {
  const e = new EngineSim(params);
  e.ignition = true; e.pedal = 1; e.driveRpm = rpm; e.omega = rpm * Math.PI / 30;
  const steps = Math.round(e.P.simHz * 1.3);
  let tq = 0, cyc = 0;
  for (let i = 0; i < steps; i++) {
    e.step();
    if (e.snapReady) { e.snapReady = false; if (i > steps * 0.45) { tq += e.lastCycleTorque; cyc++; } }
  }
  const net = tq / Math.max(1, cyc) - (e.P.fricC0 + e.P.fricC1 * e.omega);
  return { rpm: rpm, tq: net, hp: net * e.omega / 745.7 };
}
