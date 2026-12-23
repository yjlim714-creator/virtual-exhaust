// 잡음 점검: 전체 음량 중 6kHz 위쪽(시시거리는 대역)이 차지하는 비율. 직관·거친 설정에서 잰다
const fs=require('fs'),path=require('path');const h=fs.readFileSync(process.env.APP||path.resolve(__dirname,'../index.html'),'utf8');
const src=h.slice(h.indexOf('const PRESETS'),h.indexOf('const GEAR_TOP'))+h.slice(h.indexOf('class EngineEV'),h.indexOf('/* ---------- 오디오 그래프'));
const {PRESETS,EngineSel}=new Function(src+';return {PRESETS,EngineSel}')();const sr=48000;let fail=0;
const hf=a=>{let l1=0,l2=0,q=0,qh=0;const k=1-Math.exp(-6.2832*6000/sr);for(let i=0;i<a.length;i++){l1+=(a[i]-l1)*k;l2+=(l1-l2)*k;const hi=a[i]-l2;q+=a[i]*a[i];qh+=hi*hi}return Math.sqrt(qh/q)};
for(const k of ['i4','v6','v8','v8hr','v12','r6']){const P=PRESETS[k];const run=(m)=>{const c=Object.assign({},P.dsp,{pop:0});c.rasp*=m;c.hiss*=m;c.bright*=2.4;c.muf=1.02;
  const d=new EngineSel(sr);d.setPreset(c,P.idle,P.redline);d.rpmT=P.redline*.8;d.thrT=1;let L=new Float32Array(sr);d.process(L,new Float32Array(sr),sr);L=new Float32Array(sr);d.process(L,new Float32Array(sr),sr);return hf(L)};
 const clean=run(0),base=run(1),rough=run(2.5),ok=rough<clean+.12;if(!ok)fail=1;
 console.log(ok?'통과':'실패',k,'잡음 없음',clean.toFixed(3),'기본',base.toFixed(3),'거칠기 최대 근처',rough.toFixed(3))}
process.exit(fail)
