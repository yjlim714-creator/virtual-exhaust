// Browser check of the pop volume slider, with the audio worklet and with the main-thread fallback.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const fallback of [false, true]) {
    const pg = await b.newPage({ viewport: { width: 1440, height: 860 } });
    const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    if (fallback) await pg.addInitScript(() => { const P = window.AudioContext && AudioContext.prototype; if (P) Object.defineProperty(P, 'audioWorklet', { get() { return { addModule: () => Promise.reject(new Error('off')) }; } }); });
    await pg.goto(process.argv[2]); await pg.waitForTimeout(900);
    await pg.click('#startBtn'); await pg.waitForTimeout(3500);
    await pg.evaluate(() => { window.mx = 0; setInterval(() => { mx = Math.max(mx, lvlTele.peak); }, 15); });
    const set = (id, v) => pg.evaluate(([id, v]) => { const t = document.getElementById(id); t.value = v; t.dispatchEvent(new Event('input')); }, [id, v]);
    const take = () => pg.evaluate(() => { const v = mx; mx = 0; return +v.toFixed(3); });
    for (const pv of [100, 25, 300]) {
      await set('popVol', pv); await take();
      await set('thr', 100); await pg.waitForTimeout(2300); const full = await take();
      await set('thr', 0); await pg.waitForTimeout(3200); const lift = await take();
      console.log(fallback ? 'fallback' : 'worklet ', 'pop volume', pv + '%: full throttle peak', full, '| after lift', lift, '| pops', await pg.evaluate(() => tele.popCount), '| note:', await pg.evaluate(() => document.getElementById('popVolNote').textContent.slice(0, 60)));
    }
    console.log('  worklet in use:', await pg.evaluate(() => useWorklet), '| overflow', await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth), '| errors:', errs.length ? errs.slice(0, 4) : 'none');
    if (!fallback) await pg.screenshot({ path: process.argv[3], clip: { x: 0, y: 0, width: 330, height: 860 } });
    await pg.close();
  }
  await b.close();
})();
