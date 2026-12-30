// Assembles ../index.html from page.html, core.js and the three recorded exhaust responses in ir/.
// Run: node src/build.js   (three.min.js already sits beside index.html)
const fs = require('fs'), path = require('path');
const W = require('./wav.js');
const FILES = { smooth: ['smooth_39.wav', 0.001], open1: ['minimal_muffling_01.wav', 0.01], open2: ['minimal_muffling_02.wav', 0.01] };
const irs = {};
for (const [key, [file, vol]] of Object.entries(FILES)) {
  const { raw } = W.readIR(path.join(__dirname, 'ir', file), vol);
  irs[key] = { vol, b64: Buffer.from(raw.buffer, raw.byteOffset, raw.length * 2).toString('base64') };
}
const core = fs.readFileSync(path.join(__dirname, 'core.js'), 'utf8');
if (core.includes('</script')) throw new Error('core contains a closing script tag');
let page = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8');
// pictures for the engine picker: thumbs/<engine key>.webp, taken from the page's own 3D view (see tests/shots.js)
const thumbs = {}, TD = path.join(__dirname, 'thumbs');
if (fs.existsSync(TD)) for (const f of fs.readdirSync(TD).sort()) if (f.endsWith('.webp')) thumbs[f.slice(0, -5)] = 'data:image/webp;base64,' + fs.readFileSync(path.join(TD, f)).toString('base64');
page = page.replace('/*CORE*/', () => core).replace('/*IRS*/', () => JSON.stringify(irs)).replace('/*THUMBS*/', () => JSON.stringify(thumbs));
fs.writeFileSync(path.join(__dirname, '..', 'index.html'), page);
console.log('index.html', (page.length / 1024).toFixed(0), 'KB; responses', Object.keys(irs).join(' '));
