// Reading rate with the 3D drawing on and stopped (the test browser draws in software, so drawing is very slow here).
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const url = process.argv[2], fake = fs.readFileSync(__dirname + '/fake_dongle.js', 'utf8');
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: 400, height: 850 }, deviceScaleFactor: 3, hasTouch: true });
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript('window.FAKE_OPTS = {deadFirst:false};' + fake);
  await pg.goto(url); await pg.waitForTimeout(900);
  await pg.click('#carBtn'); await pg.waitForFunction(() => CAR.on, null, { timeout: 15000 });
  await pg.waitForTimeout(6000); console.log('3D on :', await pg.evaluate(() => `rate ${CAR.rate.toFixed(1)}/s, answer ${Math.round(CAR.lag)} ms, frames ${Math.round(fpsShown)}/s`));
  console.log('buttons while connected:', await pg.evaluate(() => [...document.querySelectorAll('#carTools button')].filter(b => !b.hidden).map(b => b.textContent).join(' | ')));
  await pg.click('#carStill'); await pg.waitForTimeout(14500);
  console.log('3D stopped:', await pg.evaluate(() => `rate ${CAR.rate.toFixed(1)}/s, answer ${Math.round(CAR.lag)} ms, engine rpm ${Math.round(tele.rpm)}, pops ${tele.popCount}, cpu ${tele.cpu.toFixed(2)}`));
  console.log(await pg.evaluate(() => CAR.log.slice(-3).join('\n')));
  await pg.click('#carBtn'); await pg.waitForTimeout(500);
  console.log('after disconnect, buttons:', await pg.evaluate(() => [...document.querySelectorAll('#carTools button')].filter(b => !b.hidden).map(b => b.textContent).join(' | ')), '| overflow', await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  console.log('errors:', errs.length ? errs : 'none');
  await b.close();
})();
