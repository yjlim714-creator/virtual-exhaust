{
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const rnd=n=>Math.floor(Math.random()*n);
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const dkey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const addDays=(n,d=new Date())=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);

/* ---------- 그림 ---------- */
// 클로드 캐릭터. mood: happy | sad | cheer | ask, combo(0~5)만큼 볼이 붉어지고 머리 위 꽃이 자란다.
function pal(mood='happy',combo=0){
  const cheer=mood==='cheer', sad=mood==='sad', c=Math.min(combo,5);
  const eye=x=>cheer?`<path d="M${x-9} 92q9-15 18 0" fill="none" stroke="#2c1a12" stroke-width="7" stroke-linecap="round"/>`
    :`<rect x="${x-6}" y="${sad?80:72}" width="12" height="${sad?20:28}" rx="5" fill="#2c1a12"/><circle cx="${x+2}" cy="${sad?85:79}" r="3" fill="#fff"/>`;
  const mouth=sad?'M91 117q9-9 18 0':mood==='ask'?'M95 112h10':'M89 107q11 12 22 0';
  const arm=(x,up)=>`<rect x="${x}" y="${up?58:92}" width="32" height="24" rx="8" fill="${x>100?'#bd5b3d':'#d97757'}"/>`;
  const f=c?`<g transform="translate(128 44) scale(${.45+c*.13})"><path d="M0 4V-26" stroke="#2f8f46" stroke-width="7"/><path d="M0-8q15-12 20-3-6 12-20 3" fill="#2f8f46"/>${bloom(0,-44,24)}</g>`:'';
  return `<svg class="pal" viewBox="0 -30 200 220" aria-hidden="true"><ellipse cx="100" cy="180" rx="72" ry="8" fill="#2c1a12" opacity=".18"/>
  ${[52,78,110,136].map((x,i)=>`<rect x="${x}" y="138" width="15" height="${sad?38:40}" rx="5" fill="${i%2?'#bd5b3d':'#c96a4b'}"/>`).join('')}
  ${arm(14,cheer)}${arm(154,cheer||mood==='ask')}
  <rect x="38" y="40" width="124" height="108" rx="16" fill="#d97757"/><path d="M146 40q16 0 16 16v76q0 16-16 16H54q-14 0-16-12h92q16 0 16-16z" fill="#c4633f"/><path d="M54 45h84" stroke="#f0a184" stroke-width="6" stroke-linecap="round"/>
  ${eye(74)}${eye(126)}
  <ellipse cx="58" cy="${sad?110:108}" rx="${8+c}" ry="${5+c*.8}" fill="#ff9d94" opacity="${.65+c*.07}"/><ellipse cx="140" cy="${sad?110:108}" rx="${8+c}" ry="${5+c*.8}" fill="#ff9d94" opacity="${.65+c*.07}"/>
  <path d="${mouth}" fill="none" stroke="#2c1a12" stroke-width="5" stroke-linecap="round"/>${sad?'<path d="M66 106q-7 12 0 14 7-2 0-14" fill="#8fd6ff"/>':''}${f}</svg>`;
}
function bloom(x,y,r,full=true){ // 벚꽃: 끝이 갈라진 꽃잎 다섯 장
  const p=`M${x} ${y}C${x-r*.62} ${y-r*.35} ${x-r*.5} ${y-r*.95} ${x-r*.14} ${y-r}L${x} ${y-r*.82}L${x+r*.14} ${y-r}C${x+r*.5} ${y-r*.95} ${x+r*.62} ${y-r*.35} ${x} ${y}`;
  const five=(f,o)=>[0,1,2,3,4].map(i=>`<path d="${p}" fill="${f}" transform="rotate(${i*72+o} ${x} ${y})"/>`).join('');
  return five(full?'#f0708f':'#f5a8bb',0)+`<g transform="translate(${x} ${y}) scale(.86) translate(${-x} ${-y})">${five(full?'#ffc2d1':'#ffe3ea',0)}</g>`+[0,1,2,3,4].map(i=>`<path d="M${x} ${y}V${y-r*.4}" stroke="#d14a70" stroke-width="${r*.05}" transform="rotate(${i*72+36} ${x} ${y})"/><circle cx="${x}" cy="${y-r*.42}" r="${r*.07}" fill="#e8a600" transform="rotate(${i*72+36} ${x} ${y})"/>`).join('')+`<circle cx="${x}" cy="${y}" r="${r*.13}" fill="#d14a70"/>`;
}
function plant(st){ // 0 잠김, 1 지금, 2 반쯤 핌, 3 활짝, 4 시험 준비, 5 시험 통과
  const leaves='<path d="M46 92V60" stroke="#2f8f46" stroke-width="7"/><path d="M46 84Q22 88 16 70q22-6 30 14M46 78q24 2 30-16-22-4-30 16" fill="#3da556"/>';
  if(st===0)return `<svg viewBox="0 0 92 92"><ellipse cx="46" cy="80" rx="30" ry="9" fill="#6b4a2c"/><path d="M46 80V56" stroke="#7d9a80" stroke-width="6"/><path d="M46 60Q28 58 28 42q18 0 18 18M46 60q18-2 18-18-18 0-18 18" fill="#96b39a"/></svg>`;
  if(st===1)return `<svg viewBox="0 0 92 92">${leaves}<path d="M46 66Q20 60 28 26q8 4 10 10 2-14 8-20 6 6 8 20 2-6 10-10 8 34-18 40" fill="#ff8fab"/><path d="M46 68Q20 64 25 40q12 2 21 26 9-24 21-26 5 24-21 28" fill="#3da556"/></svg>`;
  if(st===4||st===5||st===6)return `<svg viewBox="0 0 92 92"><path d="M20 20h52v20q0 26-26 28-26-2-26-28z" fill="${st===6?'#a9b3b8':'#ffc72c'}"/><path d="M58 20h14v20q0 26-26 28 12-8 12-28z" fill="${st===6?'#8d989e':'#d99400'}"/><path d="M20 26H8q0 22 18 24M72 26h12q0 22-18 24" fill="none" stroke="${st===6?'#8d989e':'#d99400'}" stroke-width="6"/><path d="M40 66h12v10h12v9H28v-9h12z" fill="#6b3d1c"/>${st===5?bloom(46,40,20):'<path d="M36 40l7 8 14-16" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'}</svg>`;
  return `<svg viewBox="0 0 92 92">${leaves}${bloom(46,38,st===3?34:26,st===3)}</svg>`;
}
const I={
  flame:on=>`<svg viewBox="0 0 24 24"><path d="M12 1q8 6 8 13a8 8 0 0 1-16 1q0-4 3-7 1 3 3 3 2-4 2-10" fill="${on?'#e8541f':'#a59b8e'}"/><path d="M12 12q4 3 4 6a4 4 0 0 1-8 0q0-3 4-6" fill="${on?'#ffc72c':'#cfc7bb'}"/></svg>`,
  seed:'<svg viewBox="0 0 24 24"><path d="M12 1q9 10 7 16-2 6-7 6t-7-6Q3 11 12 1" fill="#3b2a1b" stroke="#f3e6cf" stroke-width="1"/><path d="M12 4q3 9 0 17M8 10q0 6 1 10M16 10q0 6-1 10" stroke="#f3e6cf" stroke-width="1.6" fill="none"/></svg>',
  heart:'<svg viewBox="0 0 24 24"><path d="M12 22Q1 14 1 8a6 6 0 0 1 11-3.500A6 6 0 0 1 23 8q0 6-11 14" fill="#e5402a"/><path d="M5 8q0-3 3-3" stroke="#ffb3a6" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  ice:'<svg viewBox="0 0 24 24"><path d="M12 2l8 5v10l-8 5-8-5V7z" fill="#8ccdf0"/><path d="M12 2l8 5-8 5-8-5z" fill="#d3effd"/></svg>',
  spk:'<svg viewBox="0 0 24 24"><path d="M3 9h4l6-5v16l-6-5H3z" fill="currentColor"/><path d="M16 8q3 4 0 8M19 5q5 7 0 14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  mic:'<svg viewBox="0 0 24 24"><rect x="8" y="2" width="8" height="13" rx="4" fill="currentColor"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
  x:'<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>'};
const NAV=[['learn','학습','<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z" fill="#e8895f"/><path d="M9 15h6v6H9z" fill="#6b3d1c"/>'],
 ['practice','복습','<path d="M2 9h3v6H2zM19 9h3v6h-3zM5 6h4v12H5zM15 6h4v12h-4z" fill="#3e8fc4"/><path d="M9 10h6v4H9z" fill="#23618b"/>'],
 ['quests','퀘스트','<path d="M4 4h16v17H4z" fill="#ffc72c"/><path d="M8 2h8v4H8z" fill="#b87900"/><path d="M8 13l3 3 5-6" stroke="#2c2015" stroke-width="2.400" fill="none"/>'],
 ['league','리그','<path d="M9 7h6v14H9z" fill="#ffc72c"/><path d="M2 12h7v9H2z" fill="#a9b8c2"/><path d="M15 14h7v7h-7z" fill="#c4763f"/>'],
 ['me','나','<rect x="4" y="5" width="16" height="13" rx="2" fill="#d97757"/><path d="M8 9v4M16 9v4" stroke="#2c1a12" stroke-width="2"/><path d="M6 18v3M10 18v3M14 18v3M18 18v3" stroke="#c4633f" stroke-width="2"/>']];

/* ---------- 저장 ---------- */
const KEY='claude-japanese-v1', LKEY=KEY+'-lesson', HEART_MS=30*60e3;
const fresh=()=>({v:1,epoch:0,t:0,xp:0,seeds:50,hearts:5,hAt:0,done:{},days:{},ice:[],freeze:1,words:{},miss:[],goal:30,quest:{},league:{},perfect:0,sessions:0,best:0,
  set:{inf:false,sfx:true,slow:false,listen:true,speak:true,pron:true},offL:0,offS:0});
const heal=o=>{const f=fresh();return {...f,...o,set:{...f.set,...(o&&o.set)}}};
let S; try{S=heal(JSON.parse(localStorage.getItem(KEY)))}catch{S=fresh()}
let remote=null, pend=false, busy=false;
function save(){S.t=Date.now();store()}
function store(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch{} push()}
function merge(a,b){ // 두 기기의 기록을 합친다. 초기화(epoch)가 더 나중이면 그쪽만 남긴다.
  if(a.epoch!==b.epoch)return a.epoch>b.epoch?a:b;
  const n=a.t>=b.t?a:b,o=n===a?b:a,m={...n};
  for(const k of['done','days']){m[k]={...o[k]};for(const i in n[k])m[k][i]=Math.max(n[k][i],o[k][i]||0)}
  m.words={...o.words,...n.words};m.xp=Math.max(a.xp,b.xp);m.best=Math.max(a.best,b.best);m.sessions=Math.max(a.sessions,b.sessions);m.perfect=Math.max(a.perfect,b.perfect);
  m.ice=[...new Set([...a.ice,...b.ice])];return m;
}
async function push(){
  pend=true;if(!remote||busy)return;busy=true;
  while(pend){await new Promise(r=>setTimeout(r,1200));pend=false;try{await remote.set(JSON.parse(JSON.stringify(S)))}catch{break}}
  busy=false;
}
let claudeTts=null;
async function connect(){
  const use=window.claude&&window.claude.use;if(!use)return;
  use('tts').then(t=>{claudeTts=t}).catch(()=>{});
  use('permissions').then(async p=>{if(p&&await p.state('speech')==='unavailable')canMic=false}).catch(()=>{});
  try{
    const [db,user]=await Promise.all([use('db'),use('user')]);if(!db||!user)return;
    const id=await user.id();if(!id)return;
    const doc=db.doc('data/users/'+id+'/progress');
    let snap=await doc.get();if(snap.metadata&&snap.metadata.fromCache&&!snap.exists)return;
    if(snap.exists)S=merge(S,heal(JSON.parse(JSON.stringify(snap.data()))));
    remote=doc;daily();store();if(!L)render();
  }catch{}
}

/* ---------- 게임 규칙 ---------- */
const active=k=>S.days[k]>0||S.ice.includes(k);
function streak(){let n=0,i=active(dkey())?0:-1;while(active(dkey(addDays(i)))){if(S.days[dkey(addDays(i))]>0)n++;i--}return n}
function hearts(){
  if(S.hearts<5){const n=Math.floor((Date.now()-S.hAt)/HEART_MS);if(n>0){S.hearts=Math.min(5,S.hearts+n);S.hAt+=n*HEART_MS}}
  return S.hearts;
}
function loseHeart(){if(S.set.inf)return;if(hearts()===5)S.hAt=Date.now();S.hearts=Math.max(0,S.hearts-1)}
const monday=(d=new Date())=>addDays(-((d.getDay()+6)%7),d);
const TIERS=['새싹','잎사귀','꽃봉오리','벚꽃','겹벚꽃'];
const BOTS=['수달 모모','부엉이 두부','고양이 치즈','펭귄 뽀각','너구리 감자','토끼 솜이','거북이 느림','여우 단풍','곰 우엉'];
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>15;h=Math.imul(h,2246822507);return((h^h>>>13)>>>0)/4294967296};
function board(wk,tier,frac){
  const mon=new Date(wk+'T00:00'),mine=Array.from({length:7},(_,i)=>S.days[dkey(addDays(i,mon))]||0).reduce((a,b)=>a+b,0);
  const r=BOTS.map(n=>({n,x:Math.round((70+tier*70)*(.25+1.6*hash(n+wk))*Math.max(0,frac-hash(wk+n)*.08)/5)*5}));
  r.push({n:'나',x:mine,me:true});return r.sort((a,b)=>b.x-a.x||(b.me?1:-1));
}
function daily(){ // 날짜·주가 바뀌었을 때 할 일
  const td=dkey(),wk=dkey(monday());let gap=[];
  for(let i=-1;i>-8;i--){const k=dkey(addDays(i));if(active(k))break;gap.push(k)}
  if(gap.length&&gap.length<7&&gap.length<=S.freeze){S.freeze-=gap.length;S.ice.push(...gap);setTimeout(()=>toast(`연속 학습 보호 ${gap.length}개를 써서 기록을 지켰어요.`),600)}
  if(S.quest.day!==td)S.quest={day:td,les:0,combo:0,listen:0,perfect:0,got:[]};
  if(S.league.wk!==wk){
    let tier=S.league.tier||0;
    if(S.league.wk){const b=board(S.league.wk,tier,1),i=b.findIndex(r=>r.me);
      if(b[i].x>0){const nt=i<3?Math.min(4,tier+1):i>7?Math.max(0,tier-1):tier;S.league.note=`지난주 ${i+1}위. ${nt>tier?TIERS[nt]+' 리그로 올라왔어요!':nt<tier?TIERS[nt]+' 리그로 내려왔어요.':'이번 주도 같은 리그예요.'}`;tier=nt}}
    S.league={wk,tier,note:S.league.note};
  }
}
const QUESTS=()=>{const third=[['combo','5문제 연속으로 맞히기',5],['listen','듣기 문제 4개 맞히기',4],['perfect','한 번도 안 틀리고 레슨 끝내기',1]][new Date().getDate()%3];
  return [{id:'xp',t:`오늘 ${S.goal} XP 얻기`,n:S.goal,v:S.days[dkey()]||0,r:20},{id:'les',t:'레슨 2번 끝내기',n:2,v:S.quest.les,r:15},{id:third[0],t:third[1],n:third[2],v:S.quest[third[0]],r:15}]};
const LAST=k=>k.split('-').map(Number);
const cleared=(u,l)=>(S.done[u+'-'+l]||0)>0;
function open(u,l){return l>0?cleared(u,l-1):u===0||cleared(u-1,4)}
function current(){for(let u=0;u<COURSE.length;u++)for(let l=0;l<5;l++)if(!cleared(u,l))return[u,l];return null}

/* ---------- 소리 ---------- */
let ac;function beep(notes){if(!S.set.sfx)return;try{ac=ac||new (window.AudioContext||webkitAudioContext)();ac.resume();let t=ac.currentTime;
  for(const [f,d] of notes){const o=ac.createOscillator(),g=ac.createGain();o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.2,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+d*1.8);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d*2);t+=d}}catch{}}
const SFX={ok:()=>beep([[660,.09],[990,.16]]),no:()=>beep([[220,.12],[165,.2]]),end:()=>beep([[523,.11],[659,.11],[784,.11],[1047,.3]])};
let voice=null;const synth=window.speechSynthesis;
function findVoice(){if(!synth)return;const v=synth.getVoices().filter(v=>/^ja/i.test(v.lang));
  voice=v.find(x=>/kyoko|o-ren|google|nanami/i.test(x.name))||v[0]||null}
findVoice();if(synth&&synth.addEventListener)synth.addEventListener('voiceschanged',findVoice);
// 미리 녹음한 음성: audio/index.json = {소문자 문장: [단원, 시작 바이트, 길이]}, audio/u단원.mp3 = 조각을 이어 붙인 것
let clips=null;const packs={},urls={},player=new Audio();player.preload='auto';
const akey=t=>t.replace(/ /g,'');
const pack=u=>packs[u]=packs[u]||fetch(`audio/u${u}.mp3`).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).catch(e=>{delete packs[u];throw e});
const loadClips=fetch('audio/index.json').then(r=>r.ok?r.json():null).then(j=>{clips=j;if(j){const c=current();pack(c?c[0]:0).catch(()=>{})}}).catch(()=>{});
// 휴대폰은 첫 터치 안에서 한 번 재생해야 그다음부터 자동 재생을 허락한다
addEventListener('click',()=>{if(player.src)return;player.src='data:audio/wav;base64,UklGRkQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';player.play().catch(()=>{})},{capture:true,once:true});
let turn=0;
async function playClip(t,slow){
  const id=++turn,k=akey(t),[u,at,n]=clips[k];
  if(!urls[k]){const buf=await pack(u);urls[k]=URL.createObjectURL(new Blob([buf.slice(at,at+n)],{type:'audio/mpeg'}))}
  if(id!==turn)return;
  player.src=urls[k];player.preservesPitch=player.webkitPreservesPitch=true;player.defaultPlaybackRate=player.playbackRate=slow?.7:1;
  try{await player.play()}catch(e){if(id===turn&&e.name!=='AbortError')throw e}
}
const hear=()=>!!(clips||voice||claudeTts);
const canListen=()=>S.set.listen&&hear()&&Date.now()>S.offL;
let canMic=!!(window.SpeechRecognition||window.webkitSpeechRecognition);
const canSpeak=()=>S.set.speak&&canMic&&Date.now()>S.offS;
function say(t,slow,tell){
  slow=slow||S.set.slow;
  if(clips&&clips[akey(t)])return playClip(t,slow).catch(()=>{if(tell)device(t,slow)});
  device(t,slow);
}
function device(t,slow){
  if(claudeTts)claudeTts.speak(yomi(t).replace(/ /g,''),{language:'ja',rate:slow?.7:1}).catch(e=>{if(e&&e.code==='rate_limited')toast('음성을 잠시 쉬고 있어요. 조금 뒤에 다시 눌러 주세요.')});
  else if(voice){synth.cancel();const u=device.u=new SpeechSynthesisUtterance(plain(t));u.voice=voice;u.lang=voice.lang;u.rate=slow?.6:.92;setTimeout(()=>synth.speak(u),0)}
  else toast('소리를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.');
}
function hush(){turn++;player.pause();if(synth)synth.cancel();if(claudeTts)try{claudeTts.stop()}catch{}}

/* ---------- 채점 ---------- */
// 원문 표기: 漢字[かんじ] + 타일 경계의 띄어쓰기
const RB=/([一-龯々]+)\[([ぁ-ん]+)\]/g,JA=/[ぁ-んァ-ヶー一-龯々]/;
const plain=t=>t.replace(RB,'$1').replace(/ /g,''), yomi=t=>t.replace(RB,'$2');
const T=t=>{t=String(t);if(!JA.test(t))return esc(t);
  const [a,...b]=t.split(' = '); // "일본어 = 뜻"은 일본어 쪽 띄어쓰기만 없앤다
  const j=x=>`<span lang="ja">${esc(x).replace(/([ぁ-んァ-ヶー一-龯々、。？！\]]) (?=[ぁ-んァ-ヶー一-龯々、。？！])/g,'$1').replace(RB,'<ruby>$1<rt>$2</rt></ruby>')}</span>`;
  return j(a)+(b.length?' = '+esc(b.join(' = ')):'')};
const hira=t=>t.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
const norm=s=>plain(s).toLowerCase().replace(/[、。？！.,?!~「」\s]/g,'');
// 한글 발음
const HG={};'あ아い이う우え에お오か카き키く쿠け케こ코さ사し시す스せ세そ소た타ち치つ츠て테と토な나に니ぬ누ね네の노は하ひ히ふ후へ헤ほ호ま마み미む무め메も모や야ゆ유よ요ら라り리る루れ레ろ로わ와を오が가ぎ기ぐ구げ게ご고ざ자じ지ず즈ぜ제ぞ조だ다ぢ지づ즈で데ど도ば바び비ぶ부べ베ぼ보ぱ파ぴ피ぷ푸ぺ페ぽ포'.match(/../g).forEach(p=>HG[p[0]]=p[1]);
const mk=(a,v,z=0)=>String.fromCharCode(44032+a*588+v*28+z);
const vowel=c=>{for(const [v,l] of Object.entries({'あ':'かさたなはまやらわがざだばぱゃ','い':'きしちにひみりぎじびぴ','う':'くすつぬふむゆるぐずぶぷゅ','え':'けせてねへめれげでべぺ','お':'こそとのほもよろをごぞどぼぽょ'}))if(c===v||l.includes(c))return v;return''};
function hangul(t){if(/^(\S )+\S$/.test(t))t=t.replace(/ /g,'');return yomi(t).replace(/こんにちは/g,'こんにちわ').split(/\s+/).map(w=>{
  const pt=w.match(/^(.*?)([、。？！]*)$/),x=pt[1]==='は'?'わ':pt[1]==='へ'?'え':hira(pt[1]);let o='',prev='';
  for(const c of x){const last=o.at(-1),L0=last&&/[가-힣]/.test(last)?last.charCodeAt(0)-44032:-1;
    if('ゃゅょ'.includes(c)&&L0>=0)o=o.slice(0,-1)+mk(Math.floor(L0/588),{'ゃ':2,'ゅ':17,'ょ':12}[c]);
    else if(c==='っ'||c==='ん'){const z=c==='っ'?19:4;if(L0>=0&&L0%28===0)o=o.slice(0,-1)+String.fromCharCode(44032+L0+z);else o+=c==='ん'?'응':'읏'}
    else if(c==='ー'||(c==='う'&&'おう'.includes(vowel(prev))&&prev))o+='-';
    else o+=HG[c]||c;
    prev=c}
  return o+pt[2].replace(/、/g,',').replace(/。/g,'.').replace(/？/g,'?')}).join(' ').replace(/ (?=[?.])/g,'')}
// 채점: 한자, 가나, 로마자 어느 쪽으로 써도 받아 준다
const ROM={};'a あ i い u う e え o お ka か ki き ku く ke け ko こ sa さ shi し si し su す se せ so そ ta た chi ち ti ち tsu つ tu つ te て to と na な ni に nu ぬ ne ね no の ha は hi ひ fu ふ hu ふ he へ ho ほ ma ま mi み mu む me め mo も ya や yu ゆ yo よ ra ら ri り ru る re れ ro ろ wa わ wo を ga が gi ぎ gu ぐ ge げ go ご za ざ ji じ zi じ zu ず ze ぜ zo ぞ da だ de で do ど di ぢ du づ ba ば bi び bu ぶ be べ bo ぼ pa ぱ pi ぴ pu ぷ pe ぺ po ぽ sha しゃ shu しゅ sho しょ sya しゃ syu しゅ syo しょ cha ちゃ chu ちゅ cho ちょ tya ちゃ tyu ちゅ tyo ちょ ja じゃ ju じゅ jo じょ zya じゃ zyu じゅ zyo じょ jya じゃ jyu じゅ jyo じょ'.split(' ').forEach((x,i,a)=>{if(i%2)ROM[a[i-1]]=x});
for(const [r,k] of Object.entries({k:'き',g:'ぎ',n:'に',h:'ひ',b:'び',p:'ぴ',m:'み',r:'り'}))for(const [v,y] of [['a','ゃ'],['u','ゅ'],['o','ょ']])ROM[r+'y'+v]=k+y;
function kana(t){let o='';t=t.toLowerCase().replace(/[āâ]/g,'aa').replace(/[īî]/g,'ii').replace(/[ūû]/g,'uu').replace(/[ēê]/g,'ee').replace(/[ōô]/g,'ou');
  for(let i=0;i<t.length;){const c=t[i];if(!/[a-z]/.test(c)){o+=c==='-'?'ー':c==="'"?'':c;i++;continue}
    if(c===t[i+1]&&!/[aeioun]/.test(c)||(c==='t'&&t.startsWith('tch',i))){o+='っ';i++;continue}
    let n=[4,3,2,1].find(n=>ROM[t.slice(i,i+n)]);if(n){o+=ROM[t.slice(i,i+n)];i+=n}else if(c==='n'||c==='m'){o+='ん';i+=t[i+1]==='n'&&!/[aeiouy]/.test(t[i+2]||'')?2:1}else{o+=c;i++}}
  return o}
function fold(t){let o='';for(let c of hira(t)){const v=vowel(o.at(-1)||'');if(c==='ー')c=v;else if(c==='う'&&v==='お')c='お';else if(c==='い'&&v==='え')c='え';o+={'を':'お','づ':'ず','ぢ':'じ'}[c]||c}return o}
function dist(a,b){let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=c}return p[b.length]}
function typed(ans,got){const strip=t=>t.normalize('NFKC').replace(/[、。？！.,?!\s]/g,''),g0=strip(got),g=hira(kana(g0));
  let forms=[''];const parts=ans.replace(/こんにちは/g,'こんにち は').split(' ').flatMap(w=>{w=w.replace(/[、。？！]/g,'');if(w==='は')return[['は','わ']];if(w==='へ')return[['へ','え']];const out=[];let i=0;for(const m of w.matchAll(RB)){if(m.index>i)out.push([hira(w.slice(i,m.index))]);out.push([m[1],m[2]]);i=m.index+m[0].length}if(i<w.length)out.push([hira(w.slice(i))]);return out});
  for(const p of parts){forms=forms.flatMap(f=>p.map(x=>f+x));if(forms.length>512)forms=forms.slice(0,512)}
  return forms.some(f=>fold(f)===fold(g))?'ok':'no'}

/* ---------- 문제 만들기 ---------- */
const word=(u,l,i)=>{const [en,ko]=COURSE[u].l[l].w[i].split('=');return{en,ko,k:`${u}-${l}-${i}`}};
const sent=(u,l,i)=>{const [en,ko]=COURSE[u].l[l].s[i].split('=');return{en,ko,k:`${u}-${l}-${i}`,w:words(u,l).filter(w=>has(en,w.en)).map(w=>w.k)}};
const words=(u,l)=>COURSE[u].l[l].w.map((_,i)=>word(u,l,i));
const has=(s,w)=>s.split(' ').some(t=>norm(t)===norm(w));
const uwords=u=>COURSE[u].l.flatMap((_,l)=>words(u,l));
const toks=s=>s.replace(/[.,?!、。？！]/g,'').split(/\s+/).filter(Boolean),etoks=toks,isKana=k=>!!COURSE[LAST(k)[0]].kana;
function others(w,key,n){const seen=new Set([w[key],w.en]);const out=[];
  for(const o of [...shuf(uwords(LAST(w.k)[0])),...shuf(uwords(rnd(COURSE.length)))]){if(out.length>=n)break;if(seen.has(o[key])||o.ko===w.ko||o.en===w.en||out.some(x=>x===o[key]))continue;out.push(o[key])}return out}
const pick=(o,ans,wrong)=>({k:'pick',...o,ans,opts:shuf([ans,...wrong])});
const G={
  enko:w=>pick({h:isKana(w.k)?'어떻게 읽을까요?':'무슨 뜻일까요?',kana:isKana(w.k),en:w.en,auto:1,w:[w.k]},w.ko,others(w,'ko',3)),
  koen:w=>pick({h:isKana(w.k)?'알맞은 글자를 고르세요':'일본어로 무엇일까요?',kana:isKana(w.k),ko:w.ko,talk:1,w:[w.k]},w.en,others(w,'en',3)),
  hearw:w=>pick({h:isKana(w.k)?'들리는 글자를 고르세요':'들리는 단어를 고르세요',kana:isKana(w.k),snd:w.en,listen:1,w:[w.k],full:`${w.en} = ${w.ko}`},w.en,others(w,'en',3)),
  typew:w=>({k:'type',h:'일본어로 써 보세요',ko:w.ko,ans:w.en,hint:isKana(w.k)?'로마자로 써도 돼요. 예: か는 ka':`${yomi(w.en)[0]}로 시작해요. 로마자도 돼요.`,w:[w.k]}),
  match:ws=>({k:'match',h:'짝을 맞추세요',pairs:ws.map(w=>[w.en,w.ko]),l:shuf(ws.map(w=>w.en)),r:shuf(ws.map(w=>w.ko)),w:ws.map(w=>w.k)}),
  toko:s=>isKana(s.k)?pick({h:'무슨 뜻일까요?',kana:true,en:s.en,auto:1,w:s.w,s:s.k},s.ko,shuf(COURSE[LAST(s.k)[0]].l.flatMap(l=>l.s).map(x=>x.split('=')[1]).filter(x=>x!==s.ko)).slice(0,3)):tiles({h:'한국어로 옮겨 보세요',en:s.en,auto:1},s,'ko'),
  toen:s=>tiles({h:isKana(s.k)?'글자를 이어 단어를 만드세요':'일본어로 옮겨 보세요',ko:s.ko},s,'en'),
  hears:s=>tiles({h:isKana(s.k)?'들은 단어를 만드세요':'들은 문장을 완성하세요',snd:s.en,listen:1,full:s.ko},s,'en'),
  dict:s=>({k:'type',h:'들은 대로 쓰세요',hint:'히라가나, 한자, 로마자 모두 괜찮아요.',snd:s.en,listen:1,ans:s.en,full:s.ko,s:s.k,w:s.w}),
  fill:s=>{const [u,l]=LAST(s.k),t=s.en.split(' '),ws=words(u,l).filter(w=>!w.en.includes(' ')&&t.some(x=>norm(x)===norm(w.en)));
    if(!ws.length)return G.toen(s);const w=ws[rnd(ws.length)],i=t.findIndex(x=>norm(x)===norm(w.en)),tail=t[i].match(/[.,?!、。？！]*$/)[0];
    return pick({h:'빈칸에 들어갈 말은?',blank:[t.slice(0,i).join(' '),tail+' '+t.slice(i+1).join(' ')],ko:s.ko,full:s.en,s:s.k,w:[w.k]},w.en,others(w,'en',3))},
  typef:s=>{const q=G.fill(s);if(q.k!=='pick')return q;return{k:'type',h:'빈칸에 들어갈 말을 쓰세요',blank:q.blank,ko:s.ko,full:s.en,ans:q.ans,hint:isKana(s.k)?'로마자로 써도 돼요.':`${yomi(q.ans)[0]}로 시작해요. 로마자도 돼요.`,s:s.k,w:q.w}},
  speak:s=>({k:'speak',h:'소리 내어 말해 보세요',en:s.en,ko:s.ko,ans:s.en,s:s.k,w:s.w}),
  talk:d=>pick({h:'알맞은 대답을 고르세요',en:d[0],auto:1,w:[]},d[1],[d[2],d[3]])
};
function tiles(o,s,lang){
  const f=lang==='en'?etoks:toks,ans=f(s[lang]),[u,l]=LAST(s.k),pool=[...new Set(shuf(COURSE[u].l).flatMap(x=>shuf(x.s)).flatMap(x=>f(x.split('=')[lang==='en'?0:1])))].filter(t=>!ans.some(a=>norm(a)===norm(t)));
  return{k:'tiles',...o,lang,ans,bank:shuf([...ans,...pool.slice(0,Math.max(2,Math.min(4,8-ans.length)))]),s:s.k,w:s.w};
}
function build(u,l,hard){
  const w=shuf(words(u,l)),s=shuf([0,1,2,3]).map(i=>sent(u,l,i)),d=COURSE[u].q[rnd(3)],E=canListen(),M=canSpeak()&&!COURSE[u].kana;
  return hard
   ?[G.match(w),E?G.hearw(w[0]):G.koen(w[0]),G.toen(s[0]),G.typew(w[1]),E?G.hears(s[1]):G.fill(s[1]),G.typef(s[2]),M?G.speak(s[0]):G.toko(s[3]),G.talk(d),G.typew(w[2]),G.toen(s[3]),E?G.dict(s[1]):G.toen(s[1]),G.toen(s[2])]
   :[G.enko(w[0]),G.enko(w[1]),G.koen(w[2]),G.toko(s[0]),E?G.hearw(w[3]):G.koen(w[3]),G.fill(s[1]),G.enko(w[4]),G.toen(s[0]),G.match(w),G.toko(s[2]),E?G.hears(s[1]):G.toen(s[1]),M?G.speak(s[2]):G.fill(s[2]),G.talk(d),G.toen(s[3])];
}
function test(u){const E=canListen(),q=[];for(let l=0;l<4;l++){const s=shuf([0,1,2,3]).map(i=>sent(u,l,i)),w=shuf(words(u,l));q.push(G.toen(s[0]),E?G.hears(s[1]):G.toko(s[1]),G.fill(s[2]),l%2?G.typew(w[0]):G.koen(w[0]))}return[...shuf(q),G.talk(COURSE[u].q[rnd(3)])]}
const weak=()=>Object.entries(S.words).filter(([k,v])=>v.d<=Date.now()&&valid(k)).sort((a,b)=>a[1].s-b[1].s||a[1].d-b[1].d).map(([k])=>word(...LAST(k)));
const valid=k=>{const [u,l,i]=LAST(k);return!!COURSE[u]?.l[l]?.w[i]};
const learnedSents=()=>Object.keys(S.done).flatMap(k=>{const [u,l]=LAST(k);return l<4&&COURSE[u]?[0,1,2,3].map(i=>sent(u,l,i)):[]});
function practice(kind){
  const ss=shuf(learnedSents()),known=Object.keys(S.words).filter(valid).map(k=>word(...LAST(k)));
  if(kind==='miss')return shuf(S.miss.filter(k=>COURSE[LAST(k)[0]])).slice(0,10).flatMap(k=>{const s=sent(...LAST(k));return[rnd(2)?G.toen(s):G.fill(s)]});
  if(kind==='listen')return ss.slice(0,10).map((s,i)=>i%3===2?G.dict(s):G.hears(s));
  if(kind==='speak')return ss.filter(s=>!isKana(s.k)).slice(0,8).map(G.speak);
  const due=weak(),w=[...due,...shuf(known.filter(x=>!due.some(y=>y.k===x.k)))].slice(0,10);
  const q=w.map((x,i)=>[G.koen,G.enko,canListen()?G.hearw:G.koen,G.typew][i%4](x));
  const five=w.filter((x,i)=>w.findIndex(y=>y.ko===x.ko||y.en===x.en)===i).slice(0,5);
  if(five.length===5)q.splice(4,0,G.match(five));ss.slice(0,3).forEach(s=>q.push(G.toen(s)));return q;
}
function grade(ks,ok){for(const k of ks||[]){const w=S.words[k]||{s:0,d:0,n:0};w.n++;w.s=ok?Math.min(5,w.s+1):Math.max(0,w.s-2);w.d=Date.now()+(ok?[0,1,2,4,8,16][w.s]*864e5:0)-36e5;S.words[k]=w}}

/* ---------- 화면 ---------- */
const TABS=NAV.map(n=>n[0]);let tab='learn';
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),3200)}
function sheet(html,on={}){const d=$('#sheet');d.innerHTML=html;d.onclick=e=>{const b=e.target.closest('[data-a]');if(e.target===d&&!on.lock)return d.close();if(b){d.close();(on[b.dataset.a]||(()=>{}))()}};d.oncancel=e=>{if(on.lock)e.preventDefault()};if(!d.open)d.showModal();d.scrollTop=0}
function top(){
  const n=streak(),on=S.days[dkey()]>0;
  $('#top').innerHTML=`<div class="stats"><button data-go="me" aria-label="연속 ${n}일">${I.flame(on)}${n}</button><button data-go="quests" aria-label="씨앗 ${S.seeds}개">${I.seed}${S.seeds}</button><button id="hbtn" aria-label="하트">${I.heart}${S.set.inf?'∞':hearts()}</button></div>`;
  $('#nav').innerHTML='<b>클로드랑 일본어</b>'+NAV.map(([k,t,s])=>`<button data-go="${k}" ${k===tab?'aria-current="page"':''}><svg viewBox="0 0 24 24">${s}</svg>${t}</button>`).join('');
}
function render(){daily();top();$('#view').innerHTML=VIEW[tab]();if(tab==='me')bindMe();}
function go(t){tab=TABS.includes(t)?t:'learn';render();scrollTo(0,0);if(tab==='learn')toNow()}
function toNow(){const n=$('.node.now');if(n&&!n.closest('[data-first]'))n.scrollIntoView({block:'center'})}
const XS=[50,28,50,72,50];
const VIEW={
  learn(){const cur=current();
    return COURSE.map((c,u)=>{const on=open(u,0),mine=cur&&cur[0]===u;
      const nodes=[0,1,2,3,4].map(l=>{const d=S.done[u+'-'+l]||0,o=open(u,l),now=mine&&cur[1]===l;
        const st=l===4?(d?5:o?4:6):d>=2?3:d?2:o?1:0,n=l<4?(c.kana?c.l[l].n.replace(/ /g,''):c.l[l].n):'단원 시험';
        return `<button class="node ${now?'now':''}" data-n="${u}-${l}" ${o?'':'disabled'} style="left:${XS[l]}%;top:${24+l*126}px" aria-label="${n}${o?'':', 잠김'}">${plant(st)}<span>${now?'시작: ':''}${n}</span></button>`}).join('');
      const y=l=>78+l*126,vine=[0,1,2,3].map(l=>`<path vector-effect="non-scaling-stroke" d="M${XS[l]} ${y(l)}C${XS[l]} ${y(l)+70} ${XS[l+1]} ${y(l+1)-70} ${XS[l+1]} ${y(l+1)}" fill="none" stroke="${cleared(u,l)?'#2f8f46':'var(--vine)'}" style="stroke:${cleared(u,l)?'#2f8f46':'var(--vine)'}" stroke-width="12" stroke-linecap="round"/>`).join('');
      return `<section class="u" ${u===0?'data-first':''}><div class="unit ${on?'':'off'}"><div><div class="g"><h2>${u+1}. ${c.t}</h2><p>${c.d}</p></div><button class="btn" data-${on?'guide':'jump'}="${u}">${on?'가이드':'건너뛰기'}</button></div></div>
      <div class="path"><svg viewBox="0 0 100 660" preserveAspectRatio="none">${vine}</svg>${nodes}<div class="mascot" style="${u%2?'left:4%;top:420px':'right:3%;top:44px'}">${pal(mine?'cheer':on?'happy':'ask',mine?3:on?5:0)}</div></div></section>`}).join('')},
  practice(){const n=weak().length,m=S.miss.length,any=Object.keys(S.words).length;
    const it=(a,t,d,dis)=>`<div class="row"><div class="g"><h3>${t}</h3><p class="dim">${d}</p></div><button class="btn" data-p="${a}" ${dis?'disabled':''}>시작</button></div>`;
    const ws=Object.keys(S.words).filter(valid).map(k=>({...word(...LAST(k)),s:S.words[k].s})).sort((a,b)=>a.s-b.s);
    return `<div class="wrap"><div class="hero">${pal(any?'happy':'ask',any?2:0)}<div><h1>복습</h1><p>${any?(n?`잊기 전에 볼 단어가 ${n}개 있어요.`:'급한 복습은 없어요. 가볍게 한 판 해도 좋아요.'):'첫 레슨을 끝내면 배운 단어가 여기 모여요.'} 복습을 끝내면 하트가 하나 차요.</p></div></div>
    <div class="card list">${it('words','단어 복습','약해진 단어부터 골라 줘요',!any)}${it('miss','틀린 문장 다시',m?`모인 문장 ${m}개`:'아직 틀린 문장이 없어요',!m)}${it('listen','듣기 집중',hear()?'듣고 완성하고 받아쓰기':'이 기기에서 일본어 음성을 찾지 못했어요',!any||!hear())}${it('speak','말하기 집중',canMic?'문장을 소리 내어 읽어요':'이 앱 화면에서는 마이크를 쓸 수 없어요',!any||!canMic)}</div>
    ${any?`<div class="card"><div class="row"><h2 class="g">내 단어장</h2><span class="dim">${ws.length} / ${COURSE.length*20}</span></div><input id="find" type="search" placeholder="뜻이나 한글 발음으로 찾기" aria-label="단어 찾기" style="width:100%;margin:14px 0"><div class="list" id="wl">${ws.map(w=>`<div class="row" data-f="${esc(plain(w.en)+' '+yomi(w.en)+' '+w.ko+' '+hangul(w.en))}"><button class="spk" data-say="${esc(w.en)}" aria-label="${esc(plain(w.en))} 듣기">${I.spk}</button><div class="g"><b>${T(w.en)}</b><div class="dim">${w.ko}${isKana(w.k)?'':' · '+hangul(w.en)}</div></div><span class="str" title="기억 ${w.s}/5">${[1,2,3,4,5].map(i=>`<i class="${i<=w.s?'f':''}"></i>`).join('')}</span></div>`).join('')}</div></div>`:''}</div>`},
  quests(){return `<div class="wrap"><h1>오늘의 퀘스트</h1><div class="card list">${QUESTS().map(q=>{const v=Math.min(q.v,q.n),got=S.quest.got.includes(q.id);return `<div><div class="row"><div class="g"><h3>${q.t}</h3></div><button class="btn" data-q="${q.id}" ${v<q.n||got?'disabled':''}>${got?'받았어요':`씨앗 ${q.r}`}</button></div><div class="row" style="margin-top:10px"><div class="bar g"><i style="width:${v/q.n*100}%"></i></div><span class="dim">${v} / ${q.n}</span></div></div>`}).join('')}</div>
    <h2 style="margin-top:32px">씨앗 가게</h2><div class="card list">
    <div class="row">${I.heart.replace('<svg','<svg width="44"')}<div class="g"><h3>하트 가득 채우기</h3><p class="dim">지금 ${S.set.inf?'무제한':hearts()+'개'}</p></div><button class="btn" data-buy="heart" ${S.set.inf||hearts()>4||S.seeds<40?'disabled':''}>씨앗 40</button></div>
    <div class="row">${I.ice.replace('<svg','<svg width="44"')}<div class="g"><h3>연속 학습 보호</h3><p class="dim">하루 쉬어도 연속 기록이 안 끊겨요. ${S.freeze} / 2개</p></div><button class="btn" data-buy="ice" ${S.freeze>1||S.seeds<60?'disabled':''}>씨앗 60</button></div></div></div>`},
  league(){const t=S.league.tier,now=new Date(),frac=(now-monday())/6048e5,b=board(S.league.wk,t,frac),left=Math.ceil(7-frac*7);
    return `<div class="wrap"><div class="hero"><svg width="110" viewBox="0 0 92 92" style="flex:none">${bloom(46,46,42)}</svg><div><h1>${TIERS[t]} 리그</h1><p>${left>1?left+'일 남았어요.':'오늘이 마지막 날이에요.'} 3위까지 다음 리그로 올라가요.</p></div></div>${S.league.note?`<p style="margin-top:14px"><b>${S.league.note}</b></p>`:''}
    <div class="card list">${b.map((r,i)=>`<div class="row ${r.me?'me':''}"><span class="rank">${i+1}</span><span class="g">${r.n}</span><b>${r.x} XP</b></div>`).join('')}</div><p class="dim" style="margin-top:14px">함께 겨루는 동물 친구들은 실제 사람이 아니라 앱이 움직이는 경쟁자예요.</p></div>`},
  me(){const now=new Date(),y=now.getFullYear(),m=now.getMonth(),pad=(new Date(y,m,1).getDay()+6)%7,len=new Date(y,m+1,0).getDate(),n=streak(),td=S.days[dkey()]||0,full=Object.values(S.done).filter(v=>v>1).length;
    const A=[['첫 꽃','레슨 하나 끝내기',Object.keys(S.done).length>0],['일주일 정원사','7일 연속 학습',S.best>=7],['한 달 정원사','30일 연속 학습',S.best>=30],['무결점','안 틀리고 끝내기 10번',S.perfect>=10],['단어 부자','단어 100개 배우기',Object.keys(S.words).length>=100],['활짝 핀 정원','레슨 10개 만개',full>=10],['졸업','모든 단원 시험 통과',COURSE.every((_,u)=>cleared(u,4))]];
    const sw=(id,t,v)=>`<label class="set" for="${id}">${t}<input type="checkbox" id="${id}" ${v?'checked':''}></label>`;
    return `<div class="wrap"><div class="hero">${pal(n?'cheer':'happy',Math.min(n,5))}<div class="g"><h1>${n?`${n}일 연속 학습 중`:'오늘부터 시작해요'}</h1><p>오늘 ${td} / ${S.goal} XP</p><div class="bar" style="margin-top:8px"><i style="width:${Math.min(100,td/S.goal*100)}%"></i></div></div></div>
    <div class="card grid3"><div><b>${S.xp}</b>모은 XP</div><div><b>${Object.keys(S.words).length}</b>배운 단어</div><div><b>${S.best}일</b>최고 연속</div></div>
    <div class="card"><h2>${m+1}월</h2><div class="cal" style="margin-top:14px">${['월','화','수','목','금','토','일'].map(d=>`<span class="dim">${d}</span>`).join('')}${'<span></span>'.repeat(pad)}${Array.from({length:len},(_,i)=>{const k=dkey(new Date(y,m,i+1));return `<i class="${S.days[k]?'hit':S.ice.includes(k)?'ice':''} ${k===dkey()?'td':''}">${i+1}</i>`}).join('')}</div></div>
    <div class="card"><h2>업적</h2><div class="list" style="margin-top:14px">${A.map(a=>`<div class="row"><svg width="48" viewBox="0 0 92 92" style="${a[2]?'':'filter:grayscale(1);opacity:.45'}">${bloom(46,46,42)}</svg><div class="g"><h3>${a[0]}</h3><p class="dim">${a[1]}</p></div>${a[2]?'<b>달성</b>':''}</div>`).join('')}</div></div>
    <div class="card"><h2>설정</h2><label class="set" for="goal">하루 목표<select id="goal">${[[10,'가볍게'],[30,'보통'],[60,'열심히'],[100,'아주 열심히']].map(([v,t])=>`<option value="${v}" ${v===S.goal?'selected':''}>${t} (${v} XP)</option>`).join('')}</select></label>
    ${sw('inf','하트 무제한',S.set.inf)}${sw('sfx','효과음',S.set.sfx)}${sw('slow','일본어를 천천히 읽기',S.set.slow)}${sw('pron','한글 발음 보이기',S.set.pron)}${sw('listen','듣기 문제',S.set.listen)}${sw('speak','말하기 문제',S.set.speak)}<div class="set"><span>소리 확인</span><button class="btn line" id="snd">들어 보기</button></div><button class="link" id="reset">학습 기록 지우고 처음부터</button><p class="dim">음성: VOICEVOX:四国めたん</p></div></div>`}
};
function bindMe(){
  $('#goal').onchange=e=>{S.goal=+e.target.value;save();render()};
  for(const k of['inf','sfx','slow','pron','listen','speak'])$('#'+k).onchange=e=>{S.set[k]=e.target.checked;if(k==='listen')S.offL=0;if(k==='speak')S.offS=0;save();top()};
  $('#snd').onclick=()=>{say('ありがとう ございます。',false,true);toast('안 들리면 기기 음량과 무음 모드, 블루투스 연결을 확인해 주세요.')};
  $('#reset').onclick=()=>sheet(`${pal('sad')}<h2>기록을 모두 지울까요?</h2><p>XP, 연속 기록, 단어장이 사라지고 되돌릴 수 없어요.</p><button class="btn wide" data-a="n">그대로 두기</button><button class="btn red wide" data-a="y">모두 지우기</button>`,{y(){const set=S.set;S=fresh();S.set=set;S.epoch=Date.now();save();go('learn')}});
}
function heartSheet(){const f=S.set.inf||hearts()>4,m=Math.ceil((S.hAt+HEART_MS-Date.now())/6e4);
  sheet(`<h2>하트 ${S.set.inf?'무제한':hearts()+' / 5'}</h2><p>${f?'틀릴 때마다 하나씩 줄어요. 지금은 가득 차 있어요.':`다음 하트까지 ${m}분. 30분마다 하나씩 차요.`}</p>${f?'':'<button class="btn wide" data-a="p">복습하고 하트 받기</button>'}<button class="btn line wide" data-a="i">${S.set.inf?'하트 제한 켜기':'하트 무제한으로 쓰기'}</button>`,{p:()=>startPractice('words'),i(){S.set.inf=!S.set.inf;save();render()}})}
function guide(u){const c=COURSE[u];sheet(`<h2>${c.t} 가이드</h2>${c.tip.map(t=>`<div class="tip"><h3>${t[0]}</h3><p style="margin:6px 0">${T(t[1])}</p><p class="en">${T(t[2])}</p></div>`).join('')}<button class="btn wide" data-a="x">알겠어요</button>`)}
$('#app').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.go){if(location.hash.slice(1)===d.go)go(d.go);else location.hash=d.go}
  else if(b.id==='hbtn')heartSheet();
  else if(d.guide)guide(+d.guide);
  else if(d.jump){const u=+d.jump;sheet(`${pal('ask')}<h2>${COURSE[u].t}까지 건너뛰기</h2><p>바로 앞 단원의 시험을 봐요. 틀릴 수 있는 횟수는 3번이고, 통과하면 앞 단원이 모두 열려요.</p><button class="btn wide" data-a="y">시험 보기</button><button class="btn line wide" data-a="n">나중에</button>`,{y:()=>start({m:'test',u:u-1,l:4,jump:1},test(u-1))})}
  else if(d.n){const [u,l]=LAST(d.n);if(l===4)return sheet(`${pal('cheer',5)}<h2>${COURSE[u].t} 단원 시험</h2><p>17문제이고 3번까지 틀려도 돼요. 하트는 줄지 않아요.</p><button class="btn wide" data-a="y">시험 보기, 20 XP</button>`,{y:()=>start({m:'test',u,l},test(u))});
    const n=S.done[d.n]||0,L0=COURSE[u].l[l];sheet(`<h2>${L0.n}</h2><p>${n===0?'새 단어를 만나는 첫 번째 판이에요.':n===1?'두 번째 판은 직접 쓰고 듣는 문제가 많아요. 끝내면 꽃이 활짝 펴요.':'활짝 핀 꽃이에요. 다시 풀면 XP를 받아요.'}</p><p class="en">${L0.w.map(w=>T(w.split('=')[0])).join(', ')}</p><button class="btn wide" data-a="y">${n?'한 판 더':'시작'}, 10 XP</button>`,{y:()=>{if(!S.set.inf&&hearts()<1)return heartSheet();start({m:'lesson',u,l},build(u,l,n>0))}})}
  else if(d.p)startPractice(d.p);
  else if(d.say)say(d.say,false,true);
  else if(d.q){const q=QUESTS().find(x=>x.id===d.q);if(q&&q.v>=q.n&&!S.quest.got.includes(q.id)){S.quest.got.push(q.id);S.seeds+=q.r;SFX.end();save();render()}}
  else if(d.buy==='heart'&&S.seeds>=40){S.seeds-=40;S.hearts=5;save();render()}
  else if(d.buy==='ice'&&S.seeds>=60&&S.freeze<2){S.seeds-=60;S.freeze++;save();render()}
});
$('#view').addEventListener('input',e=>{if(e.target.id==='find'){const v=e.target.value.trim().toLowerCase();$$('#wl>*').forEach(r=>r.hidden=!r.dataset.f.toLowerCase().includes(v))}});
function startPractice(k){const q=practice(k);if(q.length)start({m:'practice'},q);else toast(k==='speak'?'첫인사 단원부터 말하기를 연습할 수 있어요.':'첫 레슨을 먼저 끝내면 복습할 수 있어요.')}

/* ---------- 레슨 진행 ---------- */
let L=null; // {m,u,l,q:[문제],i,total,right,combo,max,wrong,miss,t0,st:답 상태}
const keep=()=>{try{L?localStorage.setItem(LKEY,JSON.stringify({...L,at:Date.now()})):localStorage.removeItem(LKEY)}catch{}};
function start(meta,q){for(const u of new Set(q.flatMap(x=>x.w||[]).map(k=>LAST(k)[0])))if(clips)pack(u).catch(()=>{});L={...meta,q,i:0,total:q.length,right:0,combo:0,max:0,wrong:0,t0:Date.now(),lis:0};show()}
function show(){
  const box=$('#lesson');box.hidden=false;$('#app').inert=true;
  L.st=L.st||{};
  if(L.i>=L.q.length)return finish();
  const q=L.q[L.i];keep();
  box.innerHTML=`<div class="lhead"><button id="quit" aria-label="레슨 그만두기">${I.x}</button><div class="bar" role="progressbar" aria-label="진행" aria-valuenow="${L.right}" aria-valuemax="${L.total}"><i style="width:${L.right/L.total*100}%"></i></div><span class="h">${life()}</span></div><div class="lbody"><div class="q"></div></div><div class="lfoot"></div>`;
  $('#quit').onclick=()=>sheet(`${pal('sad')}<h2>여기서 그만할까요?</h2><p>이번 판의 XP는 받을 수 없어요.</p><button class="btn wide" data-a="n">계속하기</button><button class="btn line wide" data-a="y">그만하기</button>`,{y:quit});
  draw(q);
  if((q.auto||q.snd)&&hear()&&!L.st.res)setTimeout(()=>L&&L.q[L.i]===q&&say(q.snd||q.en),250);
}
const life=()=>L.m==='practice'?'':L.m==='test'?`${I.heart}${4-L.wrong}`:`${I.heart}${S.set.inf?'∞':hearts()}`;
function quit(){hush();stopMic();L=null;keep();$('#lesson').hidden=true;$('#app').inert=false;render();if(tab==='learn')toNow()}
function draw(q){
  const el=$('.q'),st=L.st,b=t=>`<button class="spk" data-say="${esc(t)}" aria-label="듣기">${I.spk}</button>`;
  let h=`<h2>${q.h}</h2>`;
  if(q.snd)h+=`<div class="row"><button class="spk big" data-say="${esc(q.snd)}" aria-label="듣기">${I.spk}</button><button class="btn line" data-slow="${esc(q.snd)}">천천히</button></div>`;
  else if(q.blank)h+=`<p class="blank">${T(q.blank[0])}<u></u>${T(q.blank[1])}</p><p class="dim">${esc(q.ko)}</p>`;
  else if(q.k!=='match')h+=`<div class="ask">${pal(L.combo?'happy':'ask',L.combo)}<div class="bub">${q.en&&hear()?b(q.en):''}<span ${q.kana&&q.en?'class="big1"':''}>${T(q.en||q.ko)}${q.en&&!q.kana&&S.set.pron?`<span class="pron">${esc(hangul(q.en))}</span>`:''}${q.k==='speak'?`<br><span class="dim">${esc(q.ko)}</span>`:''}</span></div></div>`;
  if(q.k==='pick')h+=`<div class="opts">${q.opts.map((o,i)=>`<button class="opt ${q.kana?'kana':''}" data-o="${i}"><kbd>${i+1}</kbd><span>${T(o)}</span></button>`).join('')}</div>`;
  if(q.k==='tiles')h+=`<div class="answer" aria-label="내 답"></div><div class="bank">${q.bank.map((t,i)=>`<button class="tile" data-t="${i}">${T(t)}</button>`).join('')}</div>`;
  if(q.k==='type')h+=`<div><input id="ans" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" lang="ja" placeholder="히라가나나 로마자로 쓰기" aria-label="답">${q.hint?`<p class="dim" style="margin-top:8px">${esc(q.hint)}</p>`:''}</div>`;
  if(q.k==='match')h+=`<div class="pairs">${q.l.map((x,i)=>`<button class="opt" data-s="0" data-v="${esc(x)}">${T(x)}</button><button class="opt" data-s="1" data-v="${esc(q.r[i])}">${esc(q.r[i])}</button>`).join('')}</div>`;
  if(q.k==='speak')h+=`<div style="display:grid;justify-items:center;gap:12px;text-align:center"><button class="spk big" id="mic" aria-label="말하기 시작">${I.mic}</button><p id="heard" role="status">버튼을 누르고 문장을 읽어 주세요.</p></div>`;
  el.innerHTML=h;
  if(q.k==='tiles'){st.pick=st.pick||[];sync()}
  if(q.k==='pick'&&st.sel!=null)$(`[data-o="${st.sel}"]`).classList.add('sel');
  if(q.k==='type'){const n=$('#ans');n.value=st.txt||'';n.oninput=()=>{st.txt=n.value;keep();foot()};if(matchMedia('(pointer:fine)').matches)n.focus()}
  if(q.k==='match'){st.ok=st.ok||[];$$('.pairs .opt').forEach(x=>{if(st.ok.includes(x.dataset.v))fade(x)})}
  if(st.res)result(st.res,true);else foot();
}
const fade=x=>{x.classList.add('gone');x.disabled=true};
function sync(){const q=L.q[L.i],p=L.st.pick;$('.answer').innerHTML=p.map((t,i)=>`<button class="tile" data-u="${i}">${T(q.bank[t])}</button>`).join('');$$('.bank .tile').forEach((x,i)=>x.disabled=p.includes(i)||!!L.st.res);keep()}
function ready(){const q=L.q[L.i],s=L.st;return q.k==='pick'?s.sel!=null:q.k==='tiles'?s.pick.length>0:q.k==='type'?!!(s.txt||'').trim():false}
function foot(){
  const q=L.q[L.i],f=$('.lfoot');f.className='lfoot';
  const alt=q.listen?'<button class="link" data-f="offL">지금은 못 들어요</button>':q.k==='speak'?'<button class="link" data-f="offS">지금은 말할 수 없어요</button>':q.k==='match'?'':'<button class="link" data-f="skip">모르겠어요</button>';
  f.innerHTML=`<div><div class="two">${alt||'<span></span>'}${q.k==='speak'||q.k==='match'?'':`<button class="btn" data-f="check" ${ready()?'':'disabled'}>확인</button>`}</div></div>`;
}
function check(giveUp){
  const q=L.q[L.i],s=L.st;if(s.res||(!giveUp&&!ready()))return;let r='no';
  if(!giveUp){
    if(q.k==='pick')r=q.opts[s.sel]===q.ans?'ok':'no';
    if(q.k==='type')r=typed(q.ans,s.txt);
    if(q.k==='tiles'){const g=s.pick.map(i=>q.bank[i]);r=norm(g.join(' '))===norm(q.ans.join(' '))?'ok':
      q.lang==='ko'&&g.at(-1)===q.ans.at(-1)&&[...g].sort().join()===[...q.ans].sort().join()?'order':'no'}
  }
  result(r,false,giveUp);
}
function result(r,again,gave){
  const q=L.q[L.i],s=L.st,ok=r!=='no';
  if(!again){s.res=r;
    grade(q.w,ok);
    if(ok){L.right++;L.combo++;L.max=Math.max(L.max,L.combo);S.quest.combo=Math.max(S.quest.combo||0,L.combo);if(q.listen)S.quest.listen=(S.quest.listen||0)+1;if(q.s&&L.m==='practice')S.miss=S.miss.filter(k=>k!==q.s);SFX.ok()}
    else{s.prev=L.combo;L.combo=0;L.wrong++;if(L.m==='lesson'){s.paid=!S.set.inf;loseHeart()}if(q.s&&!S.miss.includes(q.s)){S.miss=[...S.miss,q.s].slice(-60);s.added=1}if(L.m!=='test')L.q.push(q);SFX.no()}
    save();keep()}
  const full=q.k==='tiles'?(q.lang==='ko'?LineOf(q).ko:LineOf(q).en):q.blank?q.full:q.ans||'';
  const mean=q.k==='match'?'':q.blank?q.ko:q.full||(q.k==='tiles'?(q.lang==='ko'?q.en:q.ko):q.k==='pick'&&q.w.length?(q.ko||q.en):q.ko||'');
  const jp=q.k==='match'?'':JA.test(full)?full:q.en||'';
  $('.lhead .bar i').style.width=Math.min(100,L.right/L.total*100)+'%';$('.lhead .h').innerHTML=life();
  if(q.k==='pick')$$('.opts .opt').forEach((x,i)=>{x.disabled=true;x.classList.remove('sel');if(q.opts[i]===q.ans)x.classList.add('ok');else if(i===s.sel&&!ok)x.classList.add('no')});
  if(q.k==='tiles')$$('.tile').forEach(x=>{if(x.dataset.u!=null)x.disabled=false;else x.disabled=true});
  if(q.k==='type')$('#ans').readOnly=true;
  const art=$('.ask>svg');if(art)art.outerHTML=pal(ok?'cheer':'sad',L.combo);
  const msg={ok:L.combo>=5?`${L.combo}문제 연속 정답!`:L.combo>=3?'좋아요, 계속 가요!':'맞았어요!',typo:'맞았어요. 철자만 살짝 볼까요?',order:'맞았어요. 보통은 이 순서로 말해요.',no:gave?'이렇게 말해요':'아쉬워요. 정답은'}[r];
  const f=$('.lfoot');f.className='lfoot '+(ok?'ok':'no');
  f.innerHTML=`<div role="status"><div class="row"><div class="g"><h3>${msg}</h3><p class="en">${T(full)}</p>${S.set.pron&&JA.test(jp)?`<p class="dim">${esc(hangul(jp))}</p>`:''}<p>${T(mean||'')}</p></div>${hear()&&(q.snd||q.en||q.talk||q.lang==='en'||q.blank)?`<button class="spk" data-say="${esc(q.snd||(q.lang==='ko'?q.en:q.blank?q.full:q.ko?q.ans:q.en))}" aria-label="듣기">${I.spk}</button>`:''}</div><div class="two">${!ok&&!gave&&(q.k==='tiles'||q.k==='type')?'<button class="link" data-f="mine">내 답도 맞아요</button>':'<span></span>'}<button class="btn ${ok?'green':'red'}" data-f="next">계속</button></div></div>`;
}
const LineOf=q=>sent(...LAST(q.s));
function next(){
  hush();stopMic();
  if(L.m==='test'&&L.wrong>3)return fail();
  L.i++;L.st={};
  if(L.m==='lesson'&&!S.set.inf&&hearts()<1&&L.i<L.q.length){keep();
    return sheet(`${pal('sad')}<h2>하트를 다 썼어요</h2><p>복습으로 하나 얻거나, 씨앗으로 채우고 이어서 할 수 있어요. 30분마다 하나씩 저절로 차기도 해요.</p><button class="btn wide" data-a="s" ${S.seeds<40?'disabled':''}>씨앗 40개로 채우고 계속 (보유 ${S.seeds}개)</button><button class="btn line wide" data-a="i">하트 무제한으로 바꾸고 계속</button><button class="btn line wide" data-a="p">복습하고 하트 받기</button><button class="link" data-a="q">그만하기</button>`,
      {lock:1,s(){S.seeds-=40;S.hearts=5;save();show()},i(){S.set.inf=true;save();show()},p(){L=null;Object.keys(S.words).length?startPractice('words'):quit()},q:quit})}
  show();
}
function endScreen(h){$('#lesson').innerHTML=`<div class="end">${h}<button class="btn" id="bye">계속</button></div>`;$('#bye').onclick=quit;$('#bye').focus()}
function fail(){const u=L.u;L.q=[];try{localStorage.removeItem(LKEY)}catch{}SFX.no();endScreen(`${pal('sad')}<h1>다음엔 될 거예요</h1><p>네 번 틀려서 시험을 멈췄어요. ${COURSE[u].t} 가이드를 훑어보고 다시 도전해 봐요.</p>`)}
function finish(){
  const before=streak(),first=!(S.days[dkey()]>0),perfect=L.wrong===0,bonus=Math.min(5,Math.floor(L.max/2)),xp=(L.m==='test'?20:10)+bonus+(perfect?5:0),k=dkey();
  S.xp+=xp;S.days[k]=(S.days[k]||0)+xp;S.sessions++;let seeds=5;
  if(perfect){S.perfect++;S.quest.perfect=1}
  if(L.m==='lesson'){const i=L.u+'-'+L.l;S.done[i]=Math.min(2,(S.done[i]||0)+1);S.quest.les++}
  if(L.m==='test'){seeds=20;S.quest.les++;for(let u=L.jump?0:L.u;u<=L.u;u++)for(let l=0;l<5;l++)S.done[u+'-'+l]=Math.max(1,S.done[u+'-'+l]||0)}
  if(L.m==='practice'&&!S.set.inf&&hearts()<5)S.hearts++;
  S.seeds+=seeds;const n=streak();S.best=Math.max(S.best,n);
  const acc=Math.round(L.total/(L.total+L.wrong)*100),sec=Math.round((Date.now()-L.t0)/1000),m=L.m;
  save();try{localStorage.removeItem(LKEY)}catch{}SFX.end();
  endScreen(`${pal('cheer',5)}<h1>${m==='test'?'시험 통과!':perfect?'하나도 안 틀렸어요!':m==='practice'?'복습 끝!':'레슨 끝!'}</h1><div class="nums"><div><b>+${xp}</b>XP</div><div><b>${acc}%</b>정답률</div><div><b>${sec<3600?Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'):'-'}</b>시간</div></div><p>씨앗 ${seeds}개를 받았어요.${first?` 연속 학습 ${n}일째예요.`:''}</p>`);
}
/* 말하기 */
let rec=null;function stopMic(){if(rec){const r=rec;rec=null;try{r.abort()}catch{}}}
function mic(){
  if(rec){rec.stop();return}
  const R=window.SpeechRecognition||window.webkitSpeechRecognition,q=L.q[L.i],out=$('#heard'),btn=$('#mic');hush();
  const r=rec=new R();r.lang='ja-JP';r.maxAlternatives=4;let got=false;
  r.onresult=e=>{got=true;const A=[norm(q.ans),hira(norm(yomi(q.ans)))];let best=0,txt=''; // 한자 표기와 읽는 법 중 더 가까운 쪽으로 본다
    for(const a of e.results[0]){const g=norm(a.transcript);for(const x of A){const n=1-dist(x,x===A[1]?hira(g):g)/Math.max(x.length,g.length,1);if(n>best||!txt){best=n;txt=a.transcript}}}
    if(L.st.res)return;if(best>=.6){out.textContent=`들린 말: ${txt}`;result('ok')}
    else{L.st.try=(L.st.try||0)+1;keep();out.textContent=`이렇게 들렸어요: ${txt}. ${L.st.try>1?'어려우면 아래에서 넘어가도 돼요.':'한 번 더 해 볼까요?'}`}};
  r.onerror=e=>{got=true;out.textContent=/not-allowed|service/.test(e.error)?'마이크를 쓸 수 없어요. 권한을 허용하거나 아래에서 넘어가 주세요.':e.error==='audio-capture'?'마이크를 찾지 못했어요.':'잘 안 들렸어요. 다시 눌러 주세요.'};
  r.onend=()=>{if(rec===r)rec=null;btn.classList.remove('on');if(!got&&out.isConnected)out.textContent='잘 안 들렸어요. 다시 눌러 주세요.'};
  try{r.start();btn.classList.add('on');out.textContent='듣고 있어요.'}catch{rec=null;out.textContent='마이크를 켜지 못했어요.'}
}
$('#lesson').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||!L)return;const d=b.dataset,s=L.st,q=L.q[L.i];
  if(d.say)return say(d.say,false,true);if(d.slow)return say(d.slow,true,true);
  if(b.id==='mic')return mic();
  if(d.f==='next')return next();
  if(d.f==='mine'){L.wrong--;L.right++;L.combo=(s.prev||0)+1;L.max=Math.max(L.max,L.combo);if(s.paid)S.hearts=Math.min(5,S.hearts+1);if(s.added)S.miss=S.miss.filter(k=>k!==q.s);if(L.m!=='test')L.q.pop();grade(q.w,true);s.res='ok';save();return next()}
  if(s.res)return;
  if(d.o!=null){s.sel=+d.o;$$('.opts .opt').forEach(x=>x.classList.toggle('sel',x===b));if(q.talk&&hear())say(q.opts[s.sel]);keep();foot()}
  else if(d.t!=null){s.pick.push(+d.t);if(q.lang==='en'&&!q.listen){const t=q.bank[+d.t],p=isKana(q.s)?t:{'は':'わ','へ':'え'}[t]||t;if(clips&&clips[akey(p)])say(p)};sync();foot()}
  else if(d.u!=null){s.pick.splice(+d.u,1);sync();foot()}
  else if(d.s!=null){
    if(q.pairs.some(p=>p[0]===d.v)&&d.s==='0'&&hear())say(d.v);
    const old=$('.pairs .sel');if(!old||old.dataset.s===d.s){if(old)old.classList.remove('sel');if(old!==b)b.classList.add('sel');return}
    old.classList.remove('sel');const [x,y]=d.s==='0'?[b,old]:[old,b];
    if(q.pairs.some(p=>p[0]===x.dataset.v&&p[1]===y.dataset.v)){s.ok.push(x.dataset.v,y.dataset.v);[x,y].forEach(z=>{z.classList.add('ok');fade(z)});keep();if(s.ok.length===q.pairs.length*2)result('ok')}
    else{[x,y].forEach(z=>{z.classList.add('no');setTimeout(()=>z.classList.remove('no'),500)})}
  }
  else if(d.f==='check')check();
  else if(d.f==='skip')check(true);
  else if(d.f==='offL'||d.f==='offS'){const f=d.f==='offL'?'listen':0;S[d.f]=Date.now()+36e5;save();toast(`한 시간 동안 ${f?'듣기':'말하기'} 문제를 빼 둘게요.`);
    const rest=L.q.slice(L.i).filter(x=>f?!x.listen:x.k!=='speak');L.total-=L.q.length-L.i-rest.length;L.q=[...L.q.slice(0,L.i),...rest];L.st={};hush();stopMic();
    if(!L.right&&!rest.length)return quit();L.total=Math.max(L.total,1);show()}
});
addEventListener('keydown',e=>{
  if(!L||$('#sheet').open||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;const q=L.q[L.i];if(!q)return;
  if(e.key==='Enter'&&e.keyCode!==229){const a=document.activeElement;if(!L.st.res&&a&&a.matches('#lesson button'))return;if(L.st.res){e.preventDefault();next()}else if(ready()){e.preventDefault();check()}}
  else if(q.k==='pick'&&!L.st.res&&/^[1-4]$/.test(e.key))$(`[data-o="${e.key-1}"]`)?.click();
  else if(q.k==='tiles'&&!L.st.res&&e.key==='Backspace'&&L.st.pick.length){L.st.pick.pop();sync();foot()}
});
addEventListener('hashchange',()=>go(location.hash.slice(1)));
let day=dkey();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!L&&day!==dkey()){day=dkey();render()}});
setInterval(()=>{if(!L&&!$('#sheet').open)top()},60e3);

/* ---------- 시작 ---------- */
go(location.hash.slice(1));
try{const o=JSON.parse(localStorage.getItem(LKEY));if(o&&o.q&&o.i<o.q.length&&Date.now()-o.at<36e5){L=o;show()}else localStorage.removeItem(LKEY)}catch{L=null}
if(!S.aud){S.aud=1;S.offL=0;store()} // 음성이 안 나오던 때 꺼 둔 듣기 문제를 되살린다
connect();loadClips.then(()=>{if(!L&&tab==='practice')render()});
}
