// Car rpm stretched to the virtual engine's range: with the stand-in dongle (idle 780, pull to 4,300 rpm, lift), for both engines
// and for two slider settings. node t_map.js <page url> [folder for a screenshot]
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const url = process.argv[2], fake = fs.readFileSync(__dirname + '/fake_dongle.js', 'utf8');
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const eng of ['coyote', 'v12']) {
    const pg = await b.newPage({ viewport: { width: 400, height: 850 }, deviceScaleFactor: 1, hasTouch: true });
    const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await pg.addInitScript('window.FAKE_OPTS = {deadFirst:false};' + fake);
    await pg.goto(url + '?engine=' + eng); await pg.waitForTimeout(900);
    console.log(eng, '| slider:', await pg.evaluate(() => document.getElementById('carTopV').textContent + ' / ' + document.getElementById('carTopNote').textContent));
    await pg.click('#carBtn'); await pg.waitForFunction(() => CAR.on, null, { timeout: 15000 });
    await pg.click('#carStill');
    for (const top of [6000, 2000]) {
      await pg.evaluate(v => { const t = document.getElementById('carTop'); t.value = v; t.dispatchEvent(new Event('input')); }, top);
      await pg.waitForFunction(() => CAR.rpm < 900 && tele.rpm < 1500, null, { timeout: 20000 });   // start counting at idle, so one whole drive cycle falls under this setting
      await pg.evaluate(v => { window.S = { carLo: 1e9, carHi: 0, lo: 1e9, hi: 0, lim: 0, n: 0, pk: 0 }; clearInterval(window.iv);
        window.iv = setInterval(() => { const s = window.S; if (CAR.rpm > 0) { s.carLo = Math.min(s.carLo, CAR.rpm); s.carHi = Math.max(s.carHi, CAR.rpm); } if (tele.rpm > 100) { s.lo = Math.min(s.lo, tele.rpm); s.hi = Math.max(s.hi, tele.rpm); } if (tele.lim) s.lim++; s.n++; s.pk = Math.max(s.pk, lvlTele.peak); }, 20); }, top);
      await pg.waitForTimeout(14500);
      const s = await pg.evaluate(() => window.S);
      console.log(`  slider ${top}: car ${Math.round(s.carLo)}~${Math.round(s.carHi)} rpm → virtual ${Math.round(s.lo)}~${Math.round(s.hi)} rpm | limiter seen in ${s.lim} of ${s.n} samples | peak ${s.pk.toFixed(2)} | pops ${await pg.evaluate(() => tele.popCount)}`);
    }
    console.log('  last log line:', await pg.evaluate(() => CAR.log[CAR.log.length - 1]));
    if (process.argv[3] && eng === 'v12') { await pg.evaluate(() => document.getElementById('carBox').scrollIntoView()); await pg.screenshot({ path: process.argv[3] + '/map-phone.png' }); }
    console.log('  overflow', await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth), '| errors:', errs.length ? errs.slice(0, 4) : 'none');
    await pg.close();
  }
  await b.close();
})();
