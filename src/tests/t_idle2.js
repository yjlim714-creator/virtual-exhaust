// Start, idle, blip in neutral, lift, idle; then a pull under load to the limiter. node t_idle2.js <engine key> ['{"override":1}']
const C = require('../load.js');
const key = process.argv[2] || 'v12', e = new C.EngineSim(Object.assign({}, C.engines()[key].params(), process.argv[3] ? JSON.parse(process.argv[3]) : {}));
e.ignition = true; e.starter = true; e.mode = 0;
let s = '', bad = 0, mx = 0;
const hz = e.P.simHz / 10;
const run = (n, label) => { s += label + ': '; for (let t = 0; t < n; t++) { for (let i = 0; i < hz; i++) { e.step(); if (!isFinite(e.out[0])) bad++; if (e.rpm() > mx) mx = e.rpm(); } s += Math.round(e.rpm()) + ' '; } s += ' [idle trim ' + e.idleI.toFixed(4) + ', MAP ' + (e.mapP() / 1000).toFixed(0) + ' kPa]\n'; };
run(30, 'start (0.1 s steps)'); run(30, 'idle'); e.pedal = 1; run(8, 'blip, neutral'); e.pedal = 0; run(40, 'lift'); run(20, 'idle');
e.mode = 1; e.pedal = 1; run(45, 'full throttle under load'); s += 'highest speed ' + Math.round(mx) + '\n'; e.pedal = 0; run(40, 'lift under load');
console.log(s + 'bad samples: ' + bad);
