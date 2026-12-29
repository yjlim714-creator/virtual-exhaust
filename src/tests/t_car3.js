// Car link without an audio worklet (main-thread fallback).
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: 400, height: 850 }, deviceScaleFactor: 3, hasTouch: true });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => { const P = window.AudioContext && AudioContext.prototype; if (P) Object.defineProperty(P, 'audioWorklet', { get() { return { addModule: () => Promise.reject(new Error('off')) }; } }); });
  await pg.addInitScript('window.FAKE_OPTS = {deadFirst:false};' + fs.readFileSync(__dirname + '/fake_dongle.js', 'utf8'));
  await pg.goto(process.argv[2]); await pg.waitForTimeout(900);
  await pg.click('#carBtn'); await pg.waitForFunction(() => CAR.on, null, { timeout: 15000 }); await pg.click('#carStill');
  await pg.evaluate(() => { window.mx = { peak: 0, top: 0 }; setInterval(() => { mx.peak = Math.max(mx.peak, lvlTele.peak); mx.top = Math.max(mx.top, tele.rpm); }, 15); });
  await pg.waitForTimeout(15000);
  console.log('fallback car:', await pg.evaluate(() => `worklet ${useWorklet}, rate ${CAR.rate.toFixed(1)}/s, top rpm ${Math.round(mx.top)}, pops ${tele.popCount}, peak ${mx.peak.toFixed(3)}, cpu ${tele.cpu.toFixed(2)}`), '| errors:', errs.length ? errs : 'none');
  await b.close();
})();
