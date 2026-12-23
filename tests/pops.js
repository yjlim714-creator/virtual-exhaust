// 팝콘음 크기: 감속 중 배경(팝 없음) 대비 팝이 터질 때의 음량
const fs=require('fs'),path=require('path');const h=fs.readFileSync(process.env.APP||path.resolve(__dirname,'../index.html'),'utf8');
const src=h.slice(h.indexOf('const PRESETS'),h.indexOf('const GEAR_TOP'))+h.slice(h.indexOf('class EngineEV'),h.indexOf('/* ---------- 오디오 그래프'));
const {PRESETS,EngineSel}=new Function(src+';return {PRESETS,EngineSel}')();const sr=48000;let fail=0;
const st=a=>{let pk=0,sq=0,bad=0;for(const v of a){if(!isFinite(v))bad++;pk=Math.max(pk,Math.abs(v));sq+=v*v}return [Math.sqrt(sq/a.length),pk,bad]};
for(const k of ['i4','v6','v8','v8hr','v12','r6']){const P=PRESETS[k];const run=(pop,burst)=>{const d=new EngineSel(sr);d.setPreset(Object.assign({},P.dsp,{pop,popAmp:1.5*Math.pow(pop,2.6)}),P.idle,P.redline);
  d.rpmT=4500;d.thrT=1;let L=new Float32Array(sr),R=new Float32Array(sr);d.process(L,R,sr);d.thrT=0;d.process(L,R,sr);if(burst)d.burst(burst);L=new Float32Array(sr/2);d.process(L,new Float32Array(sr/2),sr/2);return st(L)};
 const amp=p=>1.5*Math.pow(p,2.6);const b=run(0,0),a=run(1,6),m=run(2,6);if(m[1]>1.11||m[2])fail=1;if(a[2]||b[2]||a[1]>1.11)fail=1;
 console.log(k,'| 팝 없음 rms',b[0].toFixed(3),'최대',b[1].toFixed(2),'| 팝 rms',a[0].toFixed(3),'최대',a[1].toFixed(2),'| 배율',(a[1]/b[1]).toFixed(2),'| 슬라이더 최대일 때 최대',m[1].toFixed(2),'배율',(m[1]/b[1]).toFixed(2),a[2]||b[2]?'NaN!':'')}
process.exit(fail)
