// 엔진 소리: 저장소의 V8 물리 계산 합성기(EngineC)를 그대로 옮겨 쓴다.
class EngineC{
  constructor(sr){
    this.sr=sr; this.rpm=800; this.thr=0; this.rpmT=800; this.thrT=0; this.cp=0; this.seed=24680135;
    this.idle=800; this.redline=7000; this.c=null; this.env=1e9; this.g=0; this.bn=0; this.spool=0; this.wph=0; this.wl=0;
  }
  rnd(){ this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0; return this.seed/2147483648-1; }
  vol(ph){ const th=ph*12.566371, s=Math.sin(th), r=this.r; return this.Vc+this.Ap*(r*(1-Math.cos(th))+this.rod-Math.sqrt(this.rod*this.rod-r*r*s*s)); }
  fl(pu,Tu,pd,A){                                   // 밸브 틈을 지나는 압축성 유량 (kg/s)
    let pr=pd/pu; if(pr<.5283) pr=.5283;
    const f = pr>.98 ? .1672*(1-pr)*50 : Math.sqrt(5*(Math.pow(pr,1.42857)-Math.pow(pr,1.71429)));
    return A*pu/Math.sqrt(287*Tu)*1.1832*f;
  }
  setPreset(c,idle,redline){
    this.idle=idle; this.redline=redline; const sr=this.sr, n=c.n, cs=520;
    const key=JSON.stringify([n,c.run,c.col,c.inLen,c.twin,c.bore,c.stroke,c.cr]), same=this.c&&key===this.key; this.c=c; this.key=key;
    this.Ap=.7854*c.bore*c.bore; this.r=c.stroke/2; this.rod=c.stroke*1.65; this.Vc=this.Ap*c.stroke/(c.cr-1);
    this.Aex=.13*c.bore*c.bore*(c.exv||1); this.Ain=.16*c.bore*c.bore;
    this.Zm=cs/(.7854*c.runD*c.runD)*(c.zs||.5);
    const ov=(c.cam||0)/720; this.evo=(140-(c.cam||0)*.5)/720; this.evc=370/720+ov*.5; this.ivo=350/720-ov*.5; this.ivc=590/720+ov*.3;
    if(same) return;                                  // 길이·치수가 그대로면 소리를 끊지 않고 값만 바꾼다
    const nb=c.twin?2:1; this.bk=[];
    for(let b=0;b<nb;b++){ const nc=Math.max(8,Math.round(c.col[b%c.col.length]/cs*sr));
      this.bk.push({n:nc,p:0,F:new Float32Array(nc),B:new Float32Array(nc),cnt:0,sum:0,lr:0,l1:0,l2:0,pv:0,nl:0,y:0,ac:0}); }
    this.cy=[];
    for(let i=0;i<n;i++){ const nr=Math.max(4,Math.round(c.run[i%c.run.length]/cs*sr)), bank=c.twin?c.bank[i]:0; this.bk[bank].cnt++;
      const V=this.vol(i/n);
      this.cy.push({off:i/n, bank, n:nr, p:0, F:new Float32Array(nr), B:new Float32Array(nr), V, m:101325*V/(287*350)*.5, T:350,
        Q:0, bs:0, bd:.076, xb:1, prev:i/n, a:0, arm:0, pk:0}); }
    this.ni=Math.max(4,Math.round((c.inLen||.35)/340*sr)); this.IB=new Float32Array(this.ni); this.ip=0; this.il=0; this.ipv=0;
    this.env=1e9; this.g=0;
  }
  process(L,R,len){
    const c=this.c, sr=this.sr, dt=1/sr, cy=this.cy, n=cy.length, bk=this.bk, nb=bk.length, PA=101325, Zm=this.Zm;
    const ks=1-Math.exp(-1/(.025*sr)), ksp=1-Math.exp(-1/(.45*sr)), kEnv=1-Math.exp(-1/(.12*sr)), kG=1-Math.exp(-1/(.03*sr));
    const kPk=Math.exp(-1/(.004*sr)), kR=1-Math.exp(-6.2832*(c.endLp||900)/sr), dN=sr/1885, Yc=c.yc||2.2, Rp=c.rp||.93, Rend=c.rend||.7;
    const evo=this.evo, evc=this.evc, ivo=this.ivo, ivc=this.ivc, Aex=this.Aex, Ain=this.Ain;
    for(let s=0;s<len;s++){
      const cut=this.thrT<0; this.rpm+=(this.rpmT-this.rpm)*ks; this.thr+=((cut?0:this.thrT)-this.thr)*ks;
      const thr=this.thr, rpm=this.rpm, rn=Math.min(1,Math.max(0,(rpm-this.idle)/(this.redline-this.idle)));
      this.cp+=rpm/(sr*120); if(this.cp>=1) this.cp-=1;
      let pman=PA*(.30+.70*thr);
      if(c.turbo){ this.spool+=(thr*(.25+.75*rn)-this.spool)*ksp; pman+=PA*(c.boost||.8)*this.spool; }
      for(let b=0;b<nb;b++){ bk[b].sum=0; bk[b].ac=bk[b].B[bk[b].p]; }
      let sumI=0; const wn=this.rnd();
      for(let i=0;i<n;i++){
        const q=cy[i]; let ph=this.cp+q.off; if(ph>=1) ph-=1;
        if(ph<q.prev){                                   // 새 사이클: 갇힌 공기량만큼 연소 에너지를 정한다
          const r1=this.rnd(), r2=this.rnd();
          q.Q=q.m*2.0e6*(c.cylQ?c.cylQ[i]:1)*(1+r1*(.05+.10*(1-thr))*(c.vary==null?1:c.vary)); q.bs=0; q.bd=.076*(1+r2*.15); q.xb=0; if(cut) q.Q=0;                     // 연료 없이 스타터로만 도는 중
          if(this.bn>0 && r2>-.3){ this.bn--; q.arm=.55+.45*Math.abs(r1); }               // 이번 배기 때 매니폴드에서 터진다
          if(thr<.08 && rn>.12){                         // 감속 중: 약한 연소와 가끔 늦게 타는 후연소(팝)
            if(r1>1-.3*(c.pop==null?1:c.pop)){ q.bs=.16+.04*Math.abs(r2); q.bd=.07; q.Q*=.7; } else if(r2>0) q.Q*=.3;
          }
        }
        q.prev=ph;
        const V=this.vol(ph), dV=V-q.V; let m=q.m, T=q.T; const P=m*287*T/q.V;
        let dQ=0;
        if(q.xb<1 && ph>=q.bs){ const x=(ph-q.bs)/q.bd; const xb=x>=1?1:1-Math.exp(-5*x*x*x); dQ=q.Q*(xb-q.xb); q.xb=xb; }
        const bw=q.B[q.p]; q.a=q.F[q.p];
        let dmE=0, md=0;
        if(ph>evo && ph<evc){
          let l=Math.sin(3.14159*(ph-evo)/(evc-evo)); l*=l; const A=Aex*l;
          let pp=PA+2*bw; if(pp<.2*PA) pp=.2*PA; else if(pp>4*PA) pp=4*PA;
          const d=P-pp;
          if(d>1||d<-1){
            const m0 = d>0 ? this.fl(P,T,pp,A) : -this.fl(pp,900,P,A);
            md=m0/(1+m0/d*Zm); dmE=md*dt;
            const mx=.45*(d<0?-d:d)*q.V/(287*T); if(dmE>mx){ dmE=mx; md=mx*sr; } else if(dmE<-mx){ dmE=-mx; md=-mx*sr; }
          }
        }
        if(q.arm && ph>evo+.03){ q.pk=q.arm*PA*(c.popA||.5)*(c.pop==null?1:Math.min(1.6,c.pop)); q.arm=0; }
        let pkv=0; if(q.pk>50){ pkv=q.pk*(.55+.45*wn); q.pk*=kPk; }
        q.F[q.p]=bw*Rp+Zm*md*(1+wn*c.rasp)+pkv;
        let dmI=0;
        if(ph>ivo && ph<ivc){
          let l=Math.sin(3.14159*(ph-ivo)/(ivc-ivo)); l*=l; const A=Ain*l, d=pman-P;
          if(d>1||d<-1){
            const m0 = d>0 ? this.fl(pman,310,P,A) : -this.fl(P,T,pman,A);
            dmI=m0*dt; const mx=.45*(d<0?-d:d)*q.V/(287*T); if(dmI>mx) dmI=mx; else if(dmI<-mx) dmI=-mx;
            sumI+=dmI*sr;
          }
        }
        const dU=-P*dV+dQ-6*(T-450)*dt+(dmI>0?1005*310:1005*T)*dmI-(dmE>0?1005*T:1005*900)*dmE;
        let m2=m+dmI-dmE; if(m2<1e-7) m2=1e-7;
        T=(m*718*T+dU)/(m2*718); if(T<250) T=250; else if(T>3600) T=3600;
        q.m=m2; q.T=T; q.V=V; bk[q.bank].sum+=q.a;
      }
      let o0=0, o1=0; const xm=nb>1?(c.xmix||0):0;
      for(let b=0;b<nb;b++){ const k=bk[b]; k.ae=k.F[k.p]; k.lr+=(k.ae-k.lr)*kR; }
      for(let b=0;b<nb;b++){
        const k=bk[b], pj=2*(k.sum+Yc*k.ac)/(k.cnt+Yc); k.pj=pj;
        const ae=k.ae; k.F[k.p]=pj-k.ac;
        const rb=-Rend*(xm?k.lr*(1-xm)+bk[1-b].lr*xm:k.lr); k.B[k.p]=rb; if(++k.p>=k.n) k.p=0;
        const u=ae-rb, km=1-Math.exp(-6.2832*(c.bright*(.4+.6*thr)+400)/sr);   // 머플러: 밟을수록 밝게 열린다
        k.l1+=(u-k.l1)*km; k.l2+=(k.l1-k.l2)*km;
        k.nl+=(wn-k.nl)*.35;
        const y=(k.l2-k.pv)*dN*c.edge+k.l2*c.body+(wn-k.nl)*(k.l2<0?-k.l2:k.l2)*c.hiss; k.pv=k.l2;
        if(b) o1=y; else o0=y;
      }
      for(let i=0;i<n;i++){ const q=cy[i]; q.B[q.p]=(bk[q.bank].pj-q.a)*.985; if(++q.p>=q.n) q.p=0; }
      this.il+=(sumI-this.il)*.18; let yi=(this.il-this.ipv)*dN; this.ipv=this.il;
      yi+=.55*this.IB[this.ip]; this.IB[this.ip]=yi; if(++this.ip>=this.ni) this.ip=0;
      yi*=Zm*.25*c.intake;
      if(xm){ const t=o0; o0=o0*(1-xm)+o1*xm; o1=o1*(1-xm)+t*xm; }
      let l,r; if(nb>1){ l=o0*.8+o1*.45+yi; r=o1*.8+o0*.45+yi; } else { l=r=o0+yi; }
      this.env+=((l*l+r*r)*.5-this.env)*kEnv;                               // 자동 음량: 페달·회전수에 따른 목표 크기로 맞춘다
      const tgt=c.level*(c.offG+(1-c.offG)*thr)*(.5+.5*rn)*(cut?.3:rpm<this.idle*.7?.3+.7*rpm/(this.idle*.7):1); let g=tgt/Math.sqrt(this.env+1); if(g>1e-3) g=1e-3;
      this.g+=(g-this.g)*kG;
      l=Math.tanh(l*this.g)*.7; r=Math.tanh(r*this.g)*.7;
      if(c.turbo){ const q=this.spool; this.wph+=(1700+q*7200)/sr; if(this.wph>=1) this.wph-=1;
        this.wl+=(wn-this.wl)*.2; const w=Math.sin(6.283185*this.wph)*q*q*.04+(wn-this.wl)*q*.018; l+=w; r+=w; }
      L[s]=l; R[s]=r;
    }
  }
}
const V8 = {bore:.0922, stroke:.0927, cr:11, twin:true, phys:true, n:8, bank:[0,1,1,0,1,0,0,1], run:[.40,.56,.47,.62,.43,.58,.50,.38], col:[2.7,3.5],
  cylQ:[1.18,.86,1.1,.9,1.14,.84,1.06,.92], vary:2, runD:.045, cam:22, rp:.94, rend:.86, endLp:430, bright:2600, edge:.4, body:1.5, hiss:.5, rasp:.3, intake:.25, level:.42, offG:.62};

export class Sound {
  constructor() { this.on = true; }
  async start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
    const x = this.ctx = new Ctx({ latencyHint: 'interactive' }); x.resume();
    this.master = x.createGain(); this.master.gain.value = this.on ? .8 : 0; const cp = x.createDynamicsCompressor(); this.master.connect(cp); cp.connect(x.destination);
    // 그래픽 단계가 낮으면 소리도 먹먹하고, 올라갈수록 트인다
    this.lp = x.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 500; this.eg = x.createGain(); this.eg.gain.value = 0; this.lp.connect(this.eg); this.eg.connect(this.master);
    const nb = this.nb = x.createBuffer(1, x.sampleRate * 2, x.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const w = x.createBufferSource(); w.buffer = nb; w.loop = true; this.wf = x.createBiquadFilter(); this.wf.type = 'bandpass'; this.wf.Q.value = .6; this.wg = x.createGain(); this.wg.gain.value = 0; w.connect(this.wf); this.wf.connect(this.wg); this.wg.connect(this.master); w.start();
    try {
      const src = EngineC.toString() + `;registerProcessor('v8',class extends AudioWorkletProcessor{constructor(){super();this.e=new EngineC(sampleRate);this.e.setPreset(${JSON.stringify(V8)},650,7500);this.port.onmessage=m=>{this.e.rpmT=m.data[0];this.e.thrT=m.data[1];};}process(i,o){const c=o[0];this.e.process(c[0],c[1]||c[0],c[0].length);return true;}});`;
      await x.audioWorklet.addModule(URL.createObjectURL(new Blob([src], { type: 'application/javascript' })));
      const n = new AudioWorkletNode(x, 'v8', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] }); n.connect(this.lp); this.send = (r, t) => n.port.postMessage([r, t]);
    } catch (e) {
      const c = new EngineC(x.sampleRate); c.setPreset(V8, 650, 7500); const n = this.keep = x.createScriptProcessor(1024, 0, 2); n.onaudioprocess = ev => { const b = ev.outputBuffer; c.process(b.getChannelData(0), b.getChannelData(1), b.length); }; n.connect(this.lp); this.send = (r, t) => { c.rpmT = r; c.thrT = t; };
    }
  }
  update(rpm, thr, kmh, stage, vol) {
    if (!this.ctx) return; const t = this.ctx.currentTime; if (this.send) this.send(rpm, thr);
    const za = this.zin ? Math.max(0, Math.min(1, (t - this.zin - 1.1) / 1)) : 1; if (this.zin) vol *= .12 + .55 * za; // 제로의 영역: 엔진 소리가 물속처럼 멀어졌다가 낮게 돌아온다
    this.lp.frequency.setTargetAtTime((.03 + .97 * za) * [420, 650, 900, 1200, 1600, 2100, 2800, 3800, 5200, 7000, 9500, 13500, 18000, 20000][stage], t, za < 1 ? .05 : .15); this.eg.gain.setTargetAtTime(vol * [.45, .49, .53, .56, .6, .64, .68, .73, .78, .83, .88, .94, 1, 1][stage], t, .1);
    this.wf.frequency.setTargetAtTime(300 + kmh * 5, t, .1); this.wg.gain.setTargetAtTime(vol * Math.min(.22, (kmh / 380) ** 2 * .3), t, .1);
  }
  burst(freq, to, dur, gain, pan = 0) {
    if (!this.ctx || this.ctx.state !== 'running') return; const x = this.ctx, t = x.currentTime, s = x.createBufferSource(), f = x.createBiquadFilter(), g = x.createGain(); s.buffer = this.nb; f.type = 'bandpass'; f.Q.value = .9; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * .2); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(f); f.connect(g); if (x.createStereoPanner) { const p = x.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.master); } else g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur);
  }
  boost() { this.burst(500, 7000, .9, .55); this.burst(120, 60, .5, .5); }
  level(up, stage, id) { this.burst(up ? 300 : 2500, up ? 5000 : 200, .8, .5); if (!this.ctx || !up) return; const x = this.ctx, t = x.currentTime; [0, 4, 7, 12].forEach((n, k) => { const o = x.createOscillator(), g = x.createGain(); o.type = id === 5 || id === 13 ? 'square' : id > 4 && id < 9 ? 'sawtooth' : 'triangle'; o.frequency.value = 330 * 2 ** ((n + stage) / 12); g.gain.setValueAtTime(0, t + k * .06); g.gain.linearRampToValueAtTime(.07, t + k * .06 + .01); g.gain.exponentialRampToValueAtTime(.0005, t + k * .06 + .5); o.connect(g); g.connect(this.master); o.start(t + k * .06); o.stop(t + k * .06 + .5); }); }
  rise(sec) { this.burst(180, 5200, sec, .4); } // 마지막 경계선이 다가오는 소리
  heart(k, second) { // k 0~1: 오래 버틸수록 크고 또렷하다
    if (!this.ctx || this.ctx.state !== 'running') return; const x = this.ctx, t = x.currentTime, o = x.createOscillator(), h = x.createOscillator(), hg = x.createGain(), g = x.createGain(), v = (second ? .55 : .85) * (.75 + .5 * k); o.frequency.setValueAtTime((second ? 72 : 92) + 24 * k, t); o.frequency.exponentialRampToValueAtTime(36, t + .16); h.type = 'triangle'; h.frequency.setValueAtTime(210, t); h.frequency.exponentialRampToValueAtTime(90, t + .07); hg.gain.setValueAtTime(.32, t); hg.gain.exponentialRampToValueAtTime(.001, t + .09); // 작은 휴대폰 스피커에서도 들리도록 높은 소리를 살짝 얹는다
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .24); o.connect(g); h.connect(hg); hg.connect(g); g.connect(this.master); o.start(t); h.start(t); o.stop(t + .26); h.stop(t + .26); }
  surge() { this.burst(260, 3600, 1.1, .34); this.burst(90, 46, .9, .5); } // 한 번 더 빨려 드는 순간
  zone(on) { // 제로의 영역: 쿵 하고 가라앉은 뒤 심장 소리와 맑은 울림만 남는다
    if (!this.ctx) return; const x = this.ctx, t = x.currentTime;
    if (!on) { this.zin = 0; if (this.pad) { const p = this.pad; this.pad = null; p.g.gain.cancelScheduledValues(t); p.g.gain.setTargetAtTime(0, t, .12); p.o.forEach(o => o.stop(t + 1)); } return; }
    if (this.pad) return; this.zin = t; this.burst(6000, 90, 1.1, .9);
    const beat = (at, f, v) => { const o = x.createOscillator(), g = x.createGain(); o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(34, at + .22); g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(v, at + .012); g.gain.exponentialRampToValueAtTime(.0001, at + .34); o.connect(g); g.connect(this.master); o.start(at); o.stop(at + .36); };
    beat(t, 150, 1.1); beat(t + .55, 80, .8); beat(t + .78, 70, .6); beat(t + 1.45, 80, .8); beat(t + 1.68, 70, .6);
    const g = x.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.13, t + 1); g.gain.setTargetAtTime(.045, t + 2.2, 1.6); g.connect(this.master);
    this.pad = { g, o: [220, 329.6, 440.7, 659.3, 987.8].map((f, k) => { const o = x.createOscillator(), a = x.createGain(); o.frequency.value = f; a.gain.value = [1, .8, .6, .4, .22][k]; o.connect(a); a.connect(g); o.start(t); return o; }) };
  }
  bump(g) { this.burst(1400, 120, .35, .5 + g); this.burst(180, 50, .3, .6 + g); }
  pop() { this.burst(420, 110, .13, .8); }
  crash() { this.burst(1800, 90, .9, 1.6); this.burst(200, 50, .5, 2); this.burst(5000, 1500, .5, .6); }
  mute(v) { this.on = !v; if (this.master) this.master.gain.setTargetAtTime(v ? 0 : .8, this.ctx.currentTime, .05); }
  pause(v) { if (this.ctx) v ? this.ctx.suspend() : this.ctx.resume(); }
}
