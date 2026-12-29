// Browser check of the car link with the stand-in dongle: set-up, following, fallbacks, lost link, key off, layout, errors.
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const url = process.argv[2], out = process.argv[3], fake = fs.readFileSync(__dirname + '/fake_dongle.js', 'utf8');
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  async function open(name, W, H, dpr, opts) {
    const cx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dpr, hasTouch: W < 1000 });
    await cx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    const pg = await cx.newPage();
    pg.errs = []; pg.on('pageerror', e => pg.errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') pg.errs.push(m.text()); });
    await pg.addInitScript('window.FAKE_OPTS = ' + JSON.stringify(opts || {}) + ';' + fake);
    await pg.goto(url); await pg.waitForTimeout(900);
    await pg.evaluate(() => { window.mx = { peak: 0, top: 0, low: 1e9 }; setInterval(() => { mx.peak = Math.max(mx.peak, lvlTele.peak); mx.top = Math.max(mx.top, tele.rpm); mx.low = Math.min(mx.low, tele.rpm); }, 15); });
    pg.take = () => pg.evaluate(() => { const r = { car: CAR.on, busy: CAR.busy, rpm: Math.round(tele.rpm), carRpm: Math.round(CAR.rpm), top: Math.round(mx.top), low: Math.round(mx.low), ped: +CAR.ped.toFixed(2), rate: +CAR.rate.toFixed(1), lag: Math.round(CAR.lag), pops: tele.popCount, peak: +mx.peak.toFixed(3), cpu: +tele.cpu.toFixed(2), ign: tele.ign, quiet,
      stat: document.getElementById('carStat').textContent, ovf: document.documentElement.scrollWidth - innerWidth, h: document.documentElement.scrollHeight - innerHeight }; mx.peak = 0; mx.top = 0; mx.low = 1e9; return JSON.stringify(r); });
    pg.log = () => pg.evaluate(() => CAR.log.join('\n'));
    return pg;
  }
  // 1. everything supported; desktop
  let pg = await open('desktop', 1440, 860, 1, {});
  await pg.click('#carBtn'); await pg.waitForTimeout(600); console.log('1 connecting', await pg.take());
  await pg.waitForFunction(() => CAR.on, null, { timeout: 15000 }); console.log('1 connected after set-up');
  await pg.waitForTimeout(15000); console.log('1 one drive cycle', await pg.take());
  console.log(await pg.log());
  console.log('1 asked for', await pg.evaluate(() => JSON.stringify(FAKE.asked).slice(0, 200)));
  console.log('1 manual controls: start disabled', await pg.evaluate(() => document.getElementById('startBtn').disabled + ', inert groups ' + document.querySelectorAll('.manual[inert]').length));
  await pg.screenshot({ path: out + '-desktop.png' });
  await pg.click('#carCopy'); await pg.waitForTimeout(200); console.log('1 copy:', await pg.evaluate(() => document.getElementById('carStat').textContent), '| clipboard chars', await pg.evaluate(() => navigator.clipboard.readText().then(t => t.length, e => 'x ' + e.message)));
  // lost link → back
  await pg.evaluate(() => FAKE.unplug()); await pg.waitForTimeout(700); console.log('1 unplugged', await pg.take());
  await pg.waitForFunction(() => /다시 연결됨/.test(document.getElementById('carStat').textContent), null, { timeout: 20000 }); await pg.waitForTimeout(2500); console.log('1 back', await pg.take());
  // key off → on
  await pg.evaluate(() => { FAKE.keyOff = true; }); await pg.waitForTimeout(3000); console.log('1 key off', await pg.take());
  await pg.evaluate(() => { FAKE.keyOff = false; }); await pg.waitForTimeout(2500); console.log('1 key on', await pg.take());
  // disconnect by button; manual engine still works afterwards
  await pg.click('#carBtn'); await pg.waitForTimeout(1200); console.log('1 after disconnect', await pg.take());
  await pg.click('#startBtn'); await pg.waitForTimeout(4500); console.log('1 manual start again', await pg.take());
  console.log('1 errors:', pg.errs.length ? pg.errs.slice(0, 6) : 'none'); await pg.context().close();
  // 2. poor dongle/car: no two-in-one request, no quick answer, throttle only; phone
  pg = await open('phone', 400, 850, 3, { multi: false, one: false, pids: [0x04, 0x0C, 0x0D, 0x11], delay: 45, deadFirst: false });
  await pg.click('#carBtn'); await pg.waitForFunction(() => CAR.on, null, { timeout: 15000 }); await pg.waitForTimeout(15000); console.log('2 phone, basic dongle', await pg.take());
  console.log((await pg.log()).split('\n').filter(l => /페달|빠른|회전수 →|읽기 초당/.test(l)).join('\n'));
  await pg.screenshot({ path: out + '-phone.png' });
  await pg.evaluate(() => { document.getElementById('carLogBox').open = true; document.getElementById('carBox').scrollIntoView(); }); await pg.waitForTimeout(300); await pg.screenshot({ path: out + '-phone-log.png' });
  console.log('2 layout', await pg.take()); console.log('2 errors:', pg.errs.length ? pg.errs.slice(0, 6) : 'none'); await pg.context().close();
  // 3. chooser cancelled; 4. no Bluetooth at all; 5. car silent (key off) at set-up; 6. link lost for good
  pg = await open('cancel', 400, 850, 3, { cancel: true }); await pg.click('#carBtn'); await pg.waitForTimeout(500); console.log('3 cancelled', await pg.take()); console.log('3 errors:', pg.errs.length ? pg.errs : 'none'); await pg.context().close();
  pg = await open('none', 400, 850, 3, { none: true }); console.log('4 no bluetooth: note shown', await pg.evaluate(() => !document.getElementById('carNoBt').hidden)); await pg.click('#carBtn'); await pg.waitForTimeout(300); console.log('4', await pg.take()); await pg.screenshot({ path: out + '-nobt.png' }); console.log('4 errors:', pg.errs.length ? pg.errs : 'none'); await pg.context().close();
  pg = await open('keyoff', 400, 850, 3, { keyOff: true }); await pg.click('#carBtn'); await pg.waitForFunction(() => !CAR.busy && !CAR.on, null, { timeout: 40000 }); console.log('5 key off at set-up', await pg.take()); console.log((await pg.log()).split('\n').slice(-4).join('\n')); console.log('5 errors:', pg.errs.length ? pg.errs : 'none'); await pg.context().close();
  pg = await open('lost', 400, 850, 3, {}); await pg.click('#carBtn'); await pg.waitForFunction(() => CAR.on, null, { timeout: 15000 }); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { FAKE.noReconnect = true; FAKE.unplug(); }); await pg.waitForFunction(() => !CAR.on, null, { timeout: 30000 }); await pg.waitForTimeout(500); console.log('6 lost for good', await pg.take()); console.log('6 errors:', pg.errs.length ? pg.errs : 'none'); await pg.context().close();
  await b.close();
})();
