// src/ 와 three.js를 index.html 한 파일로 묶는다: npm install && npm run build
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'esm', target: 'es2021', write: false, legalComments: 'inline' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
writeFileSync('index.html', readFileSync('index.src.html', 'utf8').replace('/*BUNDLE*/', () => js));
console.log('index.html', (js.length / 1024 | 0) + ' KB');
