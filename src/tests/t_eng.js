// Both engines in the browser: load each, look for errors, take a picture of the 3D view, switch engines through the picker.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const out = process.argv[3], url = process.argv[2];
  for (const [name, vp] of [['desk', { width: 1440, height: 860 }], ['phone', { width: 412, height: 900 }]]) {
    const pg = await b.newPage({ viewport: vp, deviceScaleFactor: 1 });
    const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.goto(url); await pg.waitForTimeout(1500);
    await pg.screenshot({ path: `${out}/eng-${name}-1-coyote.png` });
    await pg.click('#engBtn'); await pg.waitForTimeout(300);
    await pg.screenshot({ path: `${out}/eng-${name}-2-picker.png` });
    console.log(name, 'picker cards:', await pg.evaluate(() => [...document.querySelectorAll('#pickList .card')].map(c => c.dataset.k + (c.getAttribute('aria-checked') === 'true' ? '*' : '') + ' ' + Math.round(c.getBoundingClientRect().width) + 'x' + Math.round(c.getBoundingClientRect().height)).join(', ')));
    await pg.click('#pickList .card[data-k="v12"]'); await pg.waitForTimeout(1800);
    await pg.screenshot({ path: `${out}/eng-${name}-3-v12.png` });
    console.log(name, 'after choosing v12: name', await pg.evaluate(() => document.getElementById('engName').textContent), '| picker hidden', await pg.evaluate(() => document.getElementById('pick').hidden), '| exhausts', await pg.evaluate(() => [...document.getElementById('exh').children].map(x => x.dataset.k + (x.getAttribute('aria-checked') === 'true' ? '*' : '')).join(' ')), '| lump', await pg.evaluate(() => state.lump), '| red part', await pg.evaluate(() => document.getElementById('rpmRed').style.width));
    if (name === 'phone') await pg.evaluate(() => { const t = [...document.querySelectorAll('#tabs button')].find(x => x.dataset.tab === 'set'); if (t) t.click(); });
    await pg.click('#startBtn'); await pg.waitForTimeout(3500);
    const idle = await pg.evaluate(() => Math.round(tele.rpm));
    await pg.evaluate(() => { window.mx = 0; setInterval(() => { mx = Math.max(mx, lvlTele.peak); window.topRpm = Math.max(window.topRpm || 0, tele.rpm); }, 15); const t = document.getElementById('thr'); t.value = 100; t.dispatchEvent(new Event('input')); });
    await pg.waitForTimeout(4500);
    const full = await pg.evaluate(() => { const v = [Math.round(window.topRpm), +mx.toFixed(3), +tele.cpu.toFixed(2), tele.nc]; mx = 0; return v; });
    await pg.evaluate(() => { const t = document.getElementById('thr'); t.value = 0; t.dispatchEvent(new Event('input')); });
    await pg.waitForTimeout(3500);
    console.log(name, 'v12 running: idle', idle, '| full throttle: top rpm', full[0], 'peak', full[1], 'cpu', full[2], 'cylinders', full[3], '| after lift: peak', await pg.evaluate(() => +mx.toFixed(3)), 'pops', await pg.evaluate(() => tele.popCount), '| worklet', await pg.evaluate(() => useWorklet));
    await pg.evaluate(() => setCut(true)); await pg.waitForTimeout(1500);
    await pg.screenshot({ path: `${out}/eng-${name}-4-v12-cut.png` });
    await pg.evaluate(() => { setCut(false); setEngine('coyote'); }); await pg.waitForTimeout(3000);
    console.log(name, 'back to coyote while running: rpm', await pg.evaluate(() => Math.round(tele.rpm)), 'cylinders', await pg.evaluate(() => tele.nc), 'exhaust', await pg.evaluate(() => state.exhaust), 'lump', await pg.evaluate(() => state.lump), '| overflow', await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth), '| errors:', errs.length ? errs.slice(0, 5) : 'none');
    await pg.close();
  }
  await b.close();
})();
