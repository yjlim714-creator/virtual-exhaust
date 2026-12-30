// Tunnel echo in the browser: default state, wiring, the echo left behind once the engine's sound is cut, switching off and on,
// the slider, what is stored, and the same on the backup audio path.  node t_tunb.js <page url> [folder for a screenshot]
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2];
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const fallback of [false, true]) {
    const cx = await b.newContext({ viewport: { width: 412, height: 900 }, hasTouch: true }), pg = await cx.newPage();
    const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    if (fallback) await pg.addInitScript(() => { const P = window.AudioContext && AudioContext.prototype; if (P) Object.defineProperty(P, 'audioWorklet', { get() { return { addModule: () => Promise.reject(new Error('off')) }; } }); });
    await pg.addInitScript(() => { const P = AudioContext.prototype, f = P.createChannelSplitter; P.createChannelSplitter = function (...a) { return (window.__split = f.apply(this, a)); }; });   // test only: lets the engine's sound be cut and joined again
    await pg.goto(url); await pg.waitForTimeout(800);
    console.log(fallback ? '--- backup audio path ---' : '--- normal audio path ---');
    console.log('before start: switch', await pg.evaluate(() => document.getElementById('tunBtn').getAttribute('aria-pressed')), '| slider shown', await pg.evaluate(() => !document.getElementById('tunBox').hidden), '| amount', await pg.evaluate(() => document.getElementById('tunAmtV').textContent));
    await pg.click('#startBtn'); await pg.waitForTimeout(3500);
    const g = () => pg.evaluate(() => tun ? `fed ${tun.fed}, dry ${tun.dry.gain.value.toFixed(3)}, echo ${tun.wet.gain.value.toFixed(3)}, tunnel path ${tun.out.gain.value.toFixed(3)}, straight path ${direct.gain.value.toFixed(3)}` : 'no tunnel nodes');
    console.log('running:', await g(), '| echo worked out in', await pg.evaluate(() => Math.round(tun.ms)), 'ms,', await pg.evaluate(() => `${tun.conv.buffer.numberOfChannels} ch × ${(tun.conv.buffer.duration).toFixed(2)} s`), '| worklet', await pg.evaluate(() => useWorklet), '| rpm', await pg.evaluate(() => Math.round(tele.rpm)));
    // level meter on the final output
    await pg.evaluate(() => { window.meter = () => { const a = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(a); let s = 0, p = 0; for (const v of a) { s += v * v; if (Math.abs(v) > p) p = Math.abs(v); } return [Math.sqrt(s / a.length), p]; };
      window.watch = ms => new Promise(r => { let p = 0, s = 0, n = 0; const t0 = performance.now(), iv = setInterval(() => { const m = meter(); s += m[0] * m[0]; n++; if (m[1] > p) p = m[1]; if (performance.now() - t0 > ms) { clearInterval(iv); r([Math.sqrt(s / n), p]); } }, 25); }); });
    const drive = async label => {
      await pg.evaluate(() => { const t = document.getElementById('thr'); t.value = 100; t.dispatchEvent(new Event('input')); }); await pg.waitForTimeout(2500);
      const full = await pg.evaluate(() => watch(1500));
      await pg.evaluate(() => { const t = document.getElementById('thr'); t.value = 0; t.dispatchEvent(new Event('input')); });
      const lift = await pg.evaluate(() => watch(3500));
      console.log(`${label}: full throttle rms ${full[0].toFixed(3)} peak ${full[1].toFixed(3)} | after lift rms ${lift[0].toFixed(3)} peak ${lift[1].toFixed(3)} | cpu ${await pg.evaluate(() => tele.cpu.toFixed(2))}`);
      return full;
    };
    const cutTail = async label => {                          // full throttle, then the engine's sound is cut off at its source: what is left is echo
      await pg.evaluate(() => { const t = document.getElementById('thr'); t.value = 100; t.dispatchEvent(new Event('input')); }); await pg.waitForTimeout(2500);
      const ref = await pg.evaluate(() => watch(400));
      await pg.evaluate(() => engNode.disconnect());
      const out = []; let t = 0; for (const at of [150, 400, 800, 1300, 1900, 2600]) { await pg.waitForTimeout(at - t); t = at; const m = await pg.evaluate(() => watch(120)); t += 120; out.push(`${at}ms ${(20 * Math.log10(m[0] / ref[0] + 1e-9)).toFixed(0)}dB`); }
      console.log(`${label}: after the source is cut → ${out.join(', ')}`);
      await pg.evaluate(() => { engNode.connect(window.__split); const t = document.getElementById('thr'); t.value = 0; t.dispatchEvent(new Event('input')); }); await pg.waitForTimeout(1500);
    };
    await drive('tunnel on 50% ');
    await cutTail('tunnel on 50% ');
    await pg.click('#tunBtn'); await pg.waitForTimeout(800);
    console.log('switched off:', await g(), '| slider shown', await pg.evaluate(() => !document.getElementById('tunBox').hidden));
    await drive('tunnel off    ');
    await cutTail('tunnel off    ');
    await pg.click('#tunBtn'); await pg.waitForTimeout(300);
    await pg.evaluate(() => { const t = document.getElementById('tunAmt'); t.value = 100; t.dispatchEvent(new Event('input')); }); await pg.waitForTimeout(400);
    console.log('on again, slider at 100%:', await g(), '| stored:', await pg.evaluate(() => { const s = JSON.parse(localStorage.getItem('coyote-v2')); return s.tunnel + ' ' + s.tunAmt; }));
    await drive('tunnel on 100%');
    if (process.argv[3] && !fallback) { await pg.evaluate(() => document.getElementById('tunBtn').scrollIntoView({ block: 'center' })); await pg.waitForTimeout(200); await pg.screenshot({ path: process.argv[3] + '/tun-phone.png' }); }
    await pg.reload(); await pg.waitForTimeout(700);
    console.log('after reload: switch', await pg.evaluate(() => document.getElementById('tunBtn').getAttribute('aria-pressed')), '| amount', await pg.evaluate(() => document.getElementById('tunAmtV').textContent), '| overflow', await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth), '| errors:', errs.length ? errs.slice(0, 4) : 'none');
    await cx.close();
  }
  await b.close();
})();
