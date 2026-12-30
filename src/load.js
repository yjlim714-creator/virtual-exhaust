// Loads core.js into Node for offline checks.
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'core.js'), 'utf8');
module.exports = new Function(src + '\nreturn {EngineSim, EngineAudio, SynthPre, Leveler, Butter4, popMaps, exhaustPresets, coyoteDefaults, v12Defaults, engines, synthDefaults, EngineHost, LevelHost, dynoPoint, lerpTable, tunnelResponse, tunnelMix, softLimitCurve, ATM, FOURPI, DEG};')();
