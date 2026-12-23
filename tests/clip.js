// 찌그러짐 점검: 출력이 한계(1.1) 근처에 눌려 붙는 시간의 비율. 꾸준히 밟을 때와 갑자기 밟은 직후를 잰다
const fs=require('fs'),path=require('path');const h=fs.readFileSync(process.env.APP||path.resolve(__dirname,'../index.html'),'utf8');
const src=h.slice(h.indexOf('const PRESETS'),h.indexOf('const GEAR_TOP'))+h.slice(h.indexOf('class EngineEV'),h.indexOf('/* ---------- 오디오 그래프'));
const {PRESETS,EngineSel}=new Function(src+';return {PRESETS,EngineSel}')();const sr=48000;let fail=0;
const frac=(a,i,j)=>{let n=0;for(let k=i;k<j;k++)if(Math.abs(a[k])>.95)n++;return n/(j-i)};
for(const k of ['i4','v6','v8','v8hr','v12','r6']){const P=PRESETS[k],d=new EngineSel(sr);d.setPreset(Object.assign({},P.dsp,{pop:0}),P.idle,P.redline);
 d.rpmT=P.redline*.6;d.thrT=0;let L=new Float32Array(sr*2);d.process(L,new Float32Array(sr*2),sr*2);
 d.thrT=1;L=new Float32Array(sr*2);d.process(L,new Float32Array(sr*2),sr*2);
 const stab=frac(L,0,sr*.3),steady=frac(L,sr,sr*2),ok=stab<.01&&steady<.002;if(!ok)fail=1;
 console.log(ok?'통과':'실패',k,'밟은 직후 눌린 비율',(stab*100).toFixed(2)+'%','꾸준히 밟을 때',(steady*100).toFixed(2)+'%')}
process.exit(fail)
