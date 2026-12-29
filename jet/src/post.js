import * as THREE from 'three';
// 후처리: 블룸 → 빛줄기 → 방사형 모션블러 → 필름 톤 → 색 보정
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  constructor(r, low) {
    this.r = r; this.low = low; this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: low ? 2 : 4 });
    this.down = Array.from({ length: low ? 4 : 6 }, () => new THREE.WebGLRenderTarget(4, 4, o)); this.up = this.down.map(() => new THREE.WebGLRenderTarget(4, 4, o));
    const M = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.mDown = M(`varying vec2 v;uniform sampler2D t;uniform vec2 px;uniform float first;void main(){vec3 c=texture2D(t,v).rgb*.25;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i%2==0?-1.:1.);c+=texture2D(t,v+o*px).rgb*.125;c+=texture2D(t,v+(i<2?vec2(o.y*1.6,0.):vec2(0.,o.y*1.6))*px).rgb*.0625;}if(first>.5){c=min(c,vec3(24.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.4,l);}gl_FragColor=vec4(max(c,0.),1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.mUp = M(`varying vec2 v;uniform sampler2D t,b;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture2D(t,v+vec2(x,y)*px).rgb*(x==0?2.:1.)*(y==0?2.:1.)/16.;gl_FragColor=vec4(texture2D(b,v).rgb+c*.85,1.);}`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() } });
    this.mFin = M(`varying vec2 v;uniform sampler2D t,b,g;uniform vec2 c,sun;uniform vec3 sunC,tintLo,tintHi;uniform float blur,ray,time,ex,asp,flash,dead,sat,ca;
      vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      float h(vec2 p){return fract(sin(dot(p,vec2(12.99,78.23)))*43758.5);}
      void main(){vec2 d=v-c;float r=length(d*vec2(asp,1.)),n=fract(52.98*fract(dot(gl_FragCoord.xy+mod(floor(time*60.),8.)*5.59,vec2(.0671,.00584)))),gr=h(gl_FragCoord.xy+fract(time)*61.);float A0=step(.5,texture2D(t,v).a),W=1e-4,k=blur*smoothstep(.2,1.,r)*A0;vec3 s=vec3(0.);
        for(int i=0;i<${low ? 7 : 14};i++){float q=(float(i)+.5+(n-.5)*.7)/${low ? 7 : 14}.;vec2 p=v-d*k*q;float e=ca*r*r*.006*(1.+q);vec4 m=texture2D(t,p);float y=A0>.5?step(.5,m.a):1.;e*=A0;s+=vec3(texture2D(t,p-d*e).r,m.g,texture2D(t,p+d*e).b)*y;W+=y;}s=W>.5?s/W:texture2D(t,v).rgb;
        s+=texture2D(b,v).rgb*.13;
        if(ray>.01){vec2 e=(sun-v)/14.;vec3 q=vec3(0.);float w=1.;for(int i=0;i<14;i++){q+=texture2D(g,v+e*(float(i)+n*.3)).rgb*w;w*=.9;}s+=q*ray*.0085*sunC;}
        s*=ex*(1.-.42*smoothstep(.35,1.15,length((v-.5)*vec2(asp*.75,1.))));s+=flash;
        vec3 o=aces(s);float l=dot(o,vec3(.3,.59,.11));o=mix(vec3(l),o,sat*(1.-dead*.5));o*=mix(tintLo,tintHi,smoothstep(0.,.75,l));o=pow(o,vec3(1./2.2));o=mix(o,o*o*(3.-2.*o),.34);
        o+=(gr-.5)*.012;gl_FragColor=vec4(o,1.);}`,
      { t: { value: null }, b: { value: null }, g: { value: null }, c: { value: new THREE.Vector2(.5, .5) }, sun: { value: new THREE.Vector2() }, sunC: { value: new THREE.Color() }, tintLo: { value: new THREE.Vector3(.94, .99, 1.07) }, tintHi: { value: new THREE.Vector3(1.04, 1, .95) }, blur: { value: 0 }, ray: { value: 0 }, time: { value: 0 }, ex: { value: 1 }, asp: { value: 1 }, flash: { value: 0 }, dead: { value: 0 }, sat: { value: 1.08 }, ca: { value: 1 } });
  }
  size(w, h) {
    this.main.setSize(w, h); let a = w, b = h;
    this.down.forEach((t, i) => { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); this.up[i].setSize(a, b); });
    this.mFin.uniforms.asp.value = w / h;
  }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  finish() {
    const D = this.down, U = this.up; let src = this.main;
    D.forEach((t, i) => { const u = this.mDown.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.first.value = i ? 0 : 1; this.pass(this.mDown, t); src = t; });
    let last = D[D.length - 1];
    for (let i = D.length - 2; i >= 0; i--) { const u = this.mUp.uniforms; u.t.value = last.texture; u.b.value = D[i].texture; u.px.value.set(1 / last.width, 1 / last.height); this.pass(this.mUp, U[i]); last = U[i]; }
    const f = this.mFin.uniforms; f.t.value = this.main.texture; f.b.value = last.texture; f.g.value = D[2].texture; this.pass(this.mFin, null);
  }
}
