// 밟는 순간의 강약: 페달을 갑자기 밟은 직후 0.2초의 음량이 그 뒤 안정된 음량보다 얼마나 큰지 (1.0이면 평평함)
const fs=require('fs'),path=require('path');const h=fs.readFileSync(process.env.APP||path.resolve(__dirname,'../index.html'),'utf8');
const src=h.slice(h.indexOf('const PRESETS'),h.indexOf('const GEAR_TOP'))+h.slice(h.indexOf('class EngineEV'),h.indexOf('/* ---------- 오디오 그래프'));
const {PRESETS,EngineSel}=new Function(src+';return {PRESETS,EngineSel}')();const sr=48000;let fail=0;
const rms=(a,i,j)=>{let q=0,pk=0;for(let k=i;k<j;k++){q+=a[k]*a[k];pk=Math.max(pk,Math.abs(a[k]))}return [Math.sqrt(q/(j-i)),pk]};
for(const k of ['i4','v6','v8','v8hr','v12','r6']){const P=PRESETS[k],d=new EngineSel(sr);d.setPreset(Object.assign({},P.dsp,{pop:0}),P.idle,P.redline);
 d.rpmT=3000;d.thrT=0;let L=new Float32Array(sr*2);d.process(L,new Float32Array(sr*2),sr*2);
 d.thrT=1;L=new Float32Array(sr*2);d.process(L,new Float32Array(sr*2),sr*2);
 const a=rms(L,sr*.03,sr*.23),b=rms(L,sr*1.5,sr*2),r=a[0]/b[0];if(!(r>1.05)||a[1]>=1)fail=1;
 console.log(r>1.05?'통과':'실패',k,'밟은 직후',a[0].toFixed(3),'안정 후',b[0].toFixed(3),'배율',r.toFixed(2),'최대',a[1].toFixed(2))}
process.exit(fail)
