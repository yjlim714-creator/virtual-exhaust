// 브라우저 점검: 시동 순서, 가상 주행, 소리 조절, 가짜 동글 연결(회전수 변환, 화면 갱신이 멈춘 상태)
const {chromium}=require('playwright'),path=require('path');
const URL='file://'+(process.env.APP||path.resolve(__dirname,'../index.html'));let fail=0;
const check=(name,ok,info)=>{console.log(ok?'통과':'실패',name,info===undefined?'':JSON.stringify(info));if(!ok)fail=1};
const open=async(b,init)=>{const p=await b.newPage({viewport:{width:1100,height:1400}});p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(m.type()==='error')p.errs.push(m.text())});if(init)await p.addInitScript(init);await p.goto(URL);return p};
(async()=>{const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']});
 // 1. 시동 순서와 가상 주행
 let p=await open(b);await p.evaluate(()=>{const r=document.getElementById('p-v8');r.checked=true;r.dispatchEvent(new Event('change'))});
 await p.click('#power');const tr=[];for(let i=0;i<40;i++){await p.waitForTimeout(100);tr.push(Math.round(await p.evaluate(()=>S.rpm)))}
 const pk=Math.max(...tr),ip=tr.indexOf(pk);
 check('시동: 크랭킹 후 5,000rpm 부근까지 오른다',tr[2]<400&&pk>4500&&pk<5300,{pk});
 check('시동: 정점에서 머물지 않고 내려온다',tr[ip+2]<pk-600&&tr[ip+10]<2600&&tr[39]<1300,tr.slice(ip,ip+11));
 await p.keyboard.down('ArrowUp');await p.waitForTimeout(3000);const s=await p.evaluate(()=>({v:S.v*3.6,rpm:S.rpm,ctx:A.ctx.state}));await p.keyboard.up('ArrowUp');
 check('가상 주행: 가속하고 소리가 재생 중이다',s.v>40&&s.ctx==='running',s);
 // 2. 소리 조절
 await p.evaluate(()=>{for(const k of ['col','bright','rasp','cam','pop','wet']){const e=document.getElementById('t-'+k);e.value=85;e.dispatchEvent(new Event('input'))}});
 await p.waitForTimeout(300);
 const t=await p.evaluate(()=>({tune:S.tune.v8,ex:S.ex.v8,saved:JSON.parse(localStorage.getItem('exhaust-sim'))}));
 check('소리 조절: 값이 적용되고 저장된다',t.tune.col===85&&t.saved.tune.v8.pop===85,t.tune);
 // 브랜드 풍 프리셋, 팝콘음 최대, 바이크 음색
 await p.click('[data-brand="b:atak"]');await p.waitForTimeout(200);const br=await p.evaluate(()=>({brand:S.brand.v8,ex:S.ex.v8,hype:S.tune.v8.hype,shown:document.getElementById('t-hype').value}));
 check('브랜드 풍 프리셋: 배기 구성과 슬라이더가 함께 바뀐다',br.brand==='atak'&&br.ex==='straight'&&br.hype===72&&br.shown==='72',br);
 check('배기 고르기: 순정과 브랜드만 있고 현재 선택이 표시된다',await p.evaluate(()=>{const b=[...document.querySelectorAll('#brandChips button')];return b.length===11&&b[0].dataset.brand==='base'&&document.getElementById('tuneNow').textContent.includes('볼라 ATAK')}));
 await p.evaluate(()=>{for(const [k,v] of [['pop',100],['hype',100],['tunnel',100]]){const e=document.getElementById('t-'+k);e.value=v;e.dispatchEvent(new Event('input'))}
  const r=document.getElementById('p-r6');r.checked=true;r.dispatchEvent(new Event('change'))});
 await p.evaluate(()=>{const e=document.getElementById('m-p');e.checked=true;e.dispatchEvent(new Event('change'))});
 await p.keyboard.down('w');await p.waitForTimeout(1800);const r6=await p.evaluate(()=>({rpm:Math.round(S.rpm),opts:document.querySelectorAll('#brandChips button').length-1}));await p.keyboard.up('w');await p.waitForTimeout(500);
 check('바이크 음색: 고회전까지 돌고 전용 프리셋이 보인다',r6.rpm>13000&&r6.opts===7,r6);
 check('오류 없음 (가상 주행)',p.errs.length===0,p.errs);await p.close();
 // 3. 가짜 동글
 p=await open(b,()=>{const t0=performance.now();let cb=null;const log=[];window.__log=log;
  const ch={properties:{notify:true,writeWithoutResponse:true},addEventListener:(n,f)=>{cb=f},startNotifications:async()=>{},
   writeValueWithoutResponse:async d=>{const c=new TextDecoder().decode(d).trim();log.push(c);const t=(performance.now()-t0)/1000;
    const rpm=Math.round((800+Math.min(3000,t*500))*4),hx=(v,n)=>v.toString(16).toUpperCase().padStart(n,'0');
    let r='?';if(c.startsWith('AT'))r='OK';else if(c==='0100')r='41 00 BE 3E B8 11';else if(c.startsWith('010C'))r='41 0C '+hx(rpm>>8,2)+' '+hx(rpm&255,2);
    else if(c.startsWith('0111'))r='41 11 '+hx(t>2?200:45,2);else if(c.startsWith('010D'))r='41 0D 32';
    setTimeout(()=>{const e=new TextEncoder().encode(r+'\r\r>');cb({target:{value:new DataView(e.buffer)}})},25)}};
  const dev={gatt:{connected:true,connect:async()=>({getPrimaryServices:async()=>[{getCharacteristics:async()=>[ch]}]}),disconnect(){}},addEventListener(){}};
  Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>dev}})});
 await p.click('#power');await p.click('#obdBtn');await p.waitForTimeout(3500);
 const near=()=>p.evaluate(()=>{const P=PRESETS[S.preset],want=mapRpm(OBD.rpm,P);return {live:S.live,car:Math.round(OBD.rpm),want:Math.round(want),got:Math.round(S.rpm),rate:document.getElementById('obdRate').textContent}});
 let o=await near();check('동글: 연결되어 회전수를 읽는다',o.live&&/초당 \d+회/.test(o.rate),o);
 check('회전수 변환: 내 차 회전수가 음색 범위로 늘어난다',o.want>o.car*1.1&&Math.abs(o.got-o.want)<o.want*.08,o);
 await p.evaluate(()=>{window.requestAnimationFrame=()=>0});await p.waitForTimeout(2500);o=await near();
 check('화면 갱신이 멈춰도 소리가 회전수를 따라간다',Math.abs(o.got-o.want)<o.want*.08&&o.car>2500,o);
 await p.evaluate(()=>{const e=document.getElementById('mapOn');e.checked=false;e.dispatchEvent(new Event('change'))});await p.waitForTimeout(600);o=await near();
 check('회전수 변환을 끄면 그대로 쓴다',Math.abs(o.got-o.car)<o.car*.08,o);
 await p.click('#obdBtn');await p.waitForTimeout(300);check('동글: 연결을 끊는다',!(await p.evaluate(()=>S.live)));
 check('오류 없음 (동글)',p.errs.length===0,p.errs);await b.close();process.exit(fail)})();
