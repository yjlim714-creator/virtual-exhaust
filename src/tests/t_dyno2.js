// Dyno for any engine in the list: node t_dyno2.js <engine key> ['{"override":1}'] [pedal] [rpm list]
const C = require('../load.js');
const key = process.argv[2] || 'v12', over = process.argv[3] ? JSON.parse(process.argv[3]) : {}, pedal = process.argv[4] !== undefined ? +process.argv[4] : 1;
const base = C.engines()[key].params();
const rpms = process.argv[5] ? process.argv[5].split(',').map(Number) : key === 'v12' ? [1000, 2000, 3000, 4000, 5000, 6000, 6750, 7500, 8000, 8500] : [1000, 2000, 3000, 4000, 4600, 5500, 6500, 7000, 7400];
console.log('rpm   torque(Nm)  power(PS)  VE%   peakP(bar) MAP(kPa) exT(K)  ms/simsec');
for (const rpm of rpms) {
  const e = new C.EngineSim(Object.assign({}, base, over));
  e.ignition = true; e.pedal = pedal; e.driveRpm = rpm; e.omega = rpm * Math.PI / 30;
  const t0 = Date.now(), secs = 1.4, steps = e.P.simHz * secs;
  let tq = 0, air = 0, cyc = 0, peak = 0, map = 0, mapn = 0, bad = false;
  for (let i = 0; i < steps; i++) {
    e.step();
    if (i > steps / 2) { const p = e.cylP(0); if (p > peak) peak = p; map += e.mapP(); mapn++; if (e.snapReady) { e.snapReady = false; tq += e.lastCycleTorque; air += e.lastCycleAir; cyc++; } } else e.snapReady = false;
    if (!isFinite(e.out[0]) || !isFinite(e.torque)) { bad = true; break; }
  }
  const ms = (Date.now() - t0) / secs; tq /= Math.max(1, cyc); air /= Math.max(1, cyc);
  const net = tq - (e.P.fricC0 + e.P.fricC1 * e.omega), nIdeal = e.nc * C.ATM * e.Vd / (8.314462 * 298.15);
  console.log(String(rpm).padEnd(5), net.toFixed(0).padStart(8), (net * e.omega / 735.5).toFixed(0).padStart(10), (100 * air / nIdeal).toFixed(0).padStart(6), (peak / 1e5).toFixed(0).padStart(9), (map / mapn / 1000).toFixed(0).padStart(9), e.exT(0).toFixed(0).padStart(7), ms.toFixed(0).padStart(8), bad ? 'NaN!' : '');
}
