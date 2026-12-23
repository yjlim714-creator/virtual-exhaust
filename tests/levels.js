// 음량 점검: 음색마다 여러 회전수·페달 조건에서 출력이 유한하고, 찌그러지지 않으며, 페달을 뗐을 때 음량이 밟았을 때의 40~80%인지 본다
const fs=require('fs'),path=require('path');const h=fs.readFileSync(process.env.APP||path.resolve(__dirname,'../index.html'),'utf8');
const src=h.slice(h.indexOf('const PRESETS'),h.indexOf('const GEAR_TOP'))+h.slice(h.indexOf('class EngineDSP'),h.indexOf('/* ---------- 오디오 그래프'));
const {PRESETS,EngineSel}=new Function(src+';return {PRESETS,EngineSel}')();const sr=48000;let fail=0;
for(const k of Object.keys(PRESETS)){const P=PRESETS[k],d=new EngineSel(sr);d.setPreset(Object.assign({},P.dsp,{pop:0}),P.idle,P.redline);const r={};
 for(const [name,rpm,thr] of [['공회전',P.idle,0],['4500 뗌',4500,0],['4500 밟음',4500,1],['고회전 뗌',P.redline-200,0],['고회전 밟음',P.redline-200,1]]){
  d.rpmT=rpm;d.thrT=thr;const N=sr*1.5,L=new Float32Array(N),R=new Float32Array(N);d.process(L,R,N);let pk=0,sq=0,bad=0;
  for(let i=sr;i<N;i++){const v=L[i];if(!isFinite(v))bad++;pk=Math.max(pk,Math.abs(v));sq+=v*v}
  r[name]=Math.sqrt(sq/(N-sr));if(bad||pk>=1){fail=1;console.log(k,name,'출력 이상',bad,pk)}}
 const a=r['4500 뗌']/r['4500 밟음'],b=r['고회전 뗌']/r['고회전 밟음'],ok=a>.4&&a<.8&&b>.4&&b<.8&&r['공회전']>.02;if(!ok)fail=1;
 console.log(ok?'통과':'실패',k,Object.entries(r).map(([n,v])=>n+' '+v.toFixed(3)).join(', '),'| 뗌/밟음',a.toFixed(2),b.toFixed(2))}
process.exit(fail)
