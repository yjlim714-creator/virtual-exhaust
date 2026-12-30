// Pictures for the engine picker, taken from the page's own 3D view: node shots.js <page url> <folder for the .webp files>
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  await pg.goto(process.argv[2]); await pg.waitForTimeout(1200);
  const keys = await pg.evaluate(() => Object.keys(ENGINE_UI));
  for (const k of keys) {
    await pg.evaluate(k => { if (state.engine !== k) setEngine(k); }, k); await pg.waitForTimeout(900);
    const url = await pg.evaluate(() => view.shot(640, 480));
    const buf = Buffer.from(url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(process.argv[3], k + '.webp'), buf);
    console.log(k, url.slice(0, 22), (buf.length / 1024).toFixed(1), 'KB');
  }
  await b.close();
})();
