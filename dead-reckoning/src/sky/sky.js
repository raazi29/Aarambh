// Physically based sky: atmosphere LUT + ray-marched clouds into a panorama shared by dome, water and materials.
import * as THREE from 'three';
import { PANO, HASH } from '../core/glsl.js';
import { make3D } from '../core/textures.js';

const ATMO = `
const float RE=6360e3; const float HR=8000.; const float HM=1200.; const vec3 BR=vec3(5.802,13.558,33.1)*1e-6; const vec3 BO=vec3(0.65,1.881,0.085)*1e-6; uniform float uMie;
vec3 dens(float h){ return vec3(exp(-h/HR),exp(-h/HM),max(0.,1.-abs(h-25e3)/15e3)); }
vec3 ext(vec3 d){ return BR*d.x+vec3(uMie*1.11)*d.y+BO*d.z; }
float atm(float h,float mu,float R){ float r=RE+h; return -r*mu+sqrt(max(0.,r*r*(mu*mu-1.)+R*R)); }
vec3 sunT(float h,float mu){ float L=atm(h,mu,RE+60e3); float r=RE+h; float dip=-sqrt(max(0.,1.-(RE/r)*(RE/r))); vec3 od=vec3(0.); float ds=L/10.; for(int i=0;i<10;i++){ float s=(float(i)+.5)*ds; float hh=sqrt(r*r+s*s+2.*r*s*mu)-RE; od+=ext(dens(max(hh,0.)))*ds; } vec3 T=exp(-od); T=mix(T,vec3(dot(T,vec3(.35,.5,.15))),.46); return T*smoothstep(dip-.012,dip+.012,mu); }
float hg(float c,float g){ float k=1.+g*g-2.*g*c; return (1.-g*g)/(12.566371*k*sqrt(k)); }
`;
const CLOUD = `
uniform sampler3D uN3; uniform sampler2D uN2; uniform vec4 uCloud; // coverage, density, base, thickness
uniform vec3 uCloudOff; uniform float uCSoft; uniform vec4 uCloud2; // detail erosion, scale, storm roll, type
float rmp(float x,float a,float b,float c,float d){ return c+(clamp(x,min(a,b),max(a,b))-a)/(b-a)*(d-c); }
vec4 n3(vec3 u,float lod){ float R=float(textureSize(uN3,0).x); u=u*R+.5; vec3 i=floor(u), f=u-i; u=(i+f*f*f*(f*(f*6.-15.)+10.)-.5)/R; return textureLod(uN3,u,lod); } // quintic weights hide the texel lattice
uniform vec2 uCamOff; const float WD=4200.;
// p is camera relative. Distant cloud is drawn from a compressed domain, so masses keep their size towards the horizon instead of shrinking into rows of dots
vec3 warpD(vec3 p){ float r=length(p.xz); return vec3(p.xz*(WD*log(1.+r/WD)/max(r,1.))+uCamOff,p.y).xzy; }
// Stratocumulus: wide, connected, flat-based sheets. A 2D weather map sets how thick the sheet is, smooth 3D noise lumps its edge, and the density ramps up
// slowly from the edge, so there is no hard surface for the march to step across. The vertical noise axis shrinks with the domain, or far cloud turns into ribs.
// mode 1: light rays (no fine detail), 2: full detail
uniform vec3 uGap; // sun bearing and how far the deck thins out towards it
float gP=0.; // sheet strength at the last sample: how much cloud stands above it
float cloudD(vec3 p,float h,float lod,int mode){
  if(h<=0.||h>=1.) return 0.;
  float r=length(p.xz), k=WD*log(1.+r/WD)/max(r,1.); vec2 g=p.xz*k+uCamOff+uCloudOff.xz; float sc=uCloud2.y, y=h*uCloud.w*k;
  float c=uCloud.x-.5+(textureLod(uN2,g/(43000.*sc),0.).r-.5)*1.15+(textureLod(uN2,g.yx/(vec2(15000.,17500.)*sc)+.37,0.).r-.5)*.80+(textureLod(uN2,g/(6100.*sc)+.11,0.).r-.5)*.36; c-=uGap.z*exp((dot(p.xz,uGap.xy)/max(r,1.)-1.)*11.)*smoothstep(1000.,3000.,r)*smoothstep(34000.,14000.,r); c=min(c*1.9,1.3); gP=c; if(c<=0.) return 0.;
  vec4 n=n3(vec3(g.x,y*1.15+uCloudOff.y,g.y)/(3000.*sc),0.);
  float er=(1.-n.y)*.62+(1.-n.x)*.38;
  if(mode==2){ float N=float(textureSize(uN3,0).x); vec3 u=vec3(g.x,y*1.15+uCloudOff.y,g.y); vec4 e=textureLod(uN3,u/(1150.*sc)+.3,max(log2(max(lod*k,1.)*N/1150.),0.)), e2=textureLod(uN3,u/430.+.6,max(log2(max(lod*k,1.)*N/430.),0.)); float el=atan(p.y,r); vec3 av3=vec3(atan(p.z,p.x)*1.4323945,el*3.1,log(r+500.)*.45); vec4 a=textureLod(uN3,av3,0.), a2=textureLod(uN3,vec3(av3.x*4.,av3.y*3.3,av3.z*2.)+.21,0.); /* puffs of even size in the view, so low cloud keeps lumps where the world noise is squeezed into streaks */ float av=smoothstep(1.1,.6,el); er+=((1.-e.y)*.55+(1.-e.z)*.45-.45)*mix(.95,.28,av)+((1.-e2.y)-.45)*mix(.36,.05,av)+((1.-a.y)*.45+(1.-a.z)*.35+(1.-a.w)*.20-.45)*1.35*av+((1.-a2.y)*.6+(1.-a2.z)*.4-.45)*.55*av; }
  float f=c-er*uCloud2.x*1.7+.16; gP=f; f=min(f,1.)-h*h*.9-(1.-h)*(1.-h)*.10;
  return smoothstep(0.,mix(.22,.75,uCSoft),f)*smoothstep(0.,.16,h-.10*er)*uCloud.y; }
`;

// panorama width and the strips one live refresh is split into: a wider sky in more strips costs the same per frame
const PANO_SIZE = { high: [5120, 160], medium: [4096, 200], phone: [1536, 72] };
export class Sky {
  constructor(gp, tex, q) {
    this.gp = gp; this.tex = tex; this.q = q; const gl = gp.gl;
    [this.W, this.strips] = PANO_SIZE[q.name] || [q.panoW, q.panoStrips]; this.H = this.W / 4;
    this.n3 = make3D(gp, q.noise3D);
    this.lut = gp.tex2D(256, 128, 'rgba16f', { wrapS: gl.REPEAT });
    this.pano = gp.tex2D(this.W, this.H, 'rgba16f', { mips: true, wrapS: gl.REPEAT });
    this.shadow = gp.tex2D(q.cloudShadow, q.cloudShadow, 'rg16f', { mips: true });
    this.low = gp.tex2D(this.W >> 2, this.H >> 2, 'rgba16f', { wrapS: gl.REPEAT });
    this.small = gp.tex2D(32, 12, 'rgba16f', { linear: false });
    this.shadowSize = 26000; this.build();
    this.sh = Array.from({ length: 9 }, () => new THREE.Vector3());
    this.smallData = new Float32Array(32 * 12 * 4); this.strip = 0; this.seed = 1; this.fresh = true;
    this.avg = 1; this.horizon = new THREE.Color(); this.zenith = new THREE.Color(); this.sunC = new THREE.Color(); this.sunGround = new THREE.Color();
    this.sunVis = 1; this.off = new THREE.Vector3();
  }
  build() {
    const { gp } = this;
    this.pLut = gp.program('skylut', `${PANO}${ATMO} uniform vec3 uSun; uniform float uSunE; layout(location=0) out vec4 o;
      void main(){ vec3 d=panoToDir(vUv); float c=dot(d,uSun); float L=atm(2.,d.y,RE+60e3); vec3 T=vec3(1.),S=vec3(0.); float pr=0.0596831*(1.+c*c); float pm=mix(hg(c,.76),hg(c,.2),.25); float s0=0.; const int N=28;
       for(int i=0;i<N;i++){ float f=(float(i)+1.)/float(N); float s1=L*f*f; float ds=s1-s0; float s=(s0+s1)*.5; s0=s1; float r=RE+2.; float h=sqrt(r*r+s*s+2.*r*s*d.y)-RE; vec3 up=normalize(vec3(0.,r,0.)+d*s); float mu=dot(up,uSun); vec3 dn=dens(max(h,0.)); vec3 e=ext(dn); vec3 st=sunT(max(h,0.),mu); 
         vec3 sc=BR*dn.x, sm=vec3(uMie)*dn.y; vec3 ms=mix(st,sunT(max(h,0.)+6000.,mu+.12),.55)*.105; vec3 In=(sc*pr+sm*pm)*st+(sc+sm)*ms*(1.+1.2*exp(-h/6000.)); vec3 Tr=exp(-e*ds); S+=T*In*(1.-Tr)/max(e,vec3(1e-9)); T*=Tr; }
       o=vec4(S*uSunE,1.); }`);
    this.pPano = gp.program('pano', `${PANO}${HASH}${ATMO}${CLOUD} uniform sampler2D uLut,uShadow; uniform vec3 uSun,uSunC,uAmbT,uAmbB; uniform vec2 uCon; uniform vec4 uHaze; uniform float uGlow,uMood,uStormy; uniform float uSeed,uCirrus,uShaft,uShSize; uniform int uSteps; uniform vec4 uMass; layout(location=0) out vec4 o;
      // billows laid out in the view, not on the ground plane: under a storm deck the eye sees rounded masses down to a few degrees above the sea
      float bill(vec3 q){ vec4 a=textureLod(uN3,q,0.), b=textureLod(uN3,vec3(q.xy*2.,q.z)+.37,0.), e=textureLod(uN3,vec3(q.xy*5.,q.z)+.71,0.), g=textureLod(uN3,vec3(q.xy*12.,q.z)+.23,0.); return (1.-a.y)*.46+(1.-b.y)*.29+(1.-e.y)*.17+(1.-g.y)*.08; }
      const vec3 LW=vec3(.24,.62,.14); const float SIG=.017;
      void main(){ vec3 d=panoToDir(vUv); float c=dot(d,uSun); float up=max(d.y,0.);
       vec3 gloom=mix(vec3(1.),mix(mix(mix(vec3(.46,.50,.55),vec3(.13,.145,.165),uStormy),mix(vec3(.50,.54,.59),vec3(.30,.33,.37),uStormy),smoothstep(.0,.05,d.y)),vec3(.80),smoothstep(.03,.34,d.y))*(1.+.7*pow(max(c,0.),10.)),uHaze.z);
       vec3 sky=texture(uLut,vUv).rgb*gloom*mix(vec3(1.),vec3(.80,.97,1.20),(1.-uHaze.z)*smoothstep(.03,.22,d.y)*smoothstep(.985,.60,c)); vec3 rnd=.2+.6*hash3i(ivec3(gl_FragCoord.xy,int(uSeed)));
       // high cirrus and altostratus veil
       float tc=atm(0.,d.y,RE+7500.); vec2 cp=(d*tc).xz+uCloudOff.xz*1.4; vec2 cw=(textureLod(uN2,cp/31000.,0.).rg-.5)*5200.; float ci=texture(uN2,(cp+cw)/vec2(52000.,21000.)).r*.6+texture(uN2,(cp+cw)/vec2(9000.,17000.)).r*.3+texture(uN2,(cp+cw*.4)/3900.).b*.1;
       ci=smoothstep(.60-uCirrus*.42,.86-uCirrus*.2,ci)*uCirrus; float toS=pow(max(c*.5+.5,0.),16.); vec3 sunV=mix(dot(uSunC,LW)*vec3(.80,.95,1.16),uSunC,toS); vec3 cic=sunV*(hg(c,.7)*1.4+.15)+uAmbT*.8; /* ice cloud only takes the colour of the sun close to it */ float cfade=exp(-tc/90e3); sky=mix(sky,cic,ci*.95*cfade);
       // under heavy weather the gaps open onto a second, smooth layer, not onto clear sky
       { float vn=texture(uN2,cp/vec2(64000.,30000.)+.31).r; vec3 veil=vec3(dot(uSunC,vec3(.3,.6,.1)))*(.045+.11*smoothstep(.30,.70,vn)*(.35+.65*pow(max(c*.5+.5,0.),3.))+.32*pow(max(c,0.),10.))*vec3(.93,1.,1.07); sky=mix(sky,veil,uHaze.z*.88*cfade); }
       // cumulus deck
       float t0=atm(0.,d.y,RE+uCloud.z), t1=atm(0.,d.y,RE+uCloud.z+uCloud.w); vec3 L=vec3(0.); float T=1.,dist=0.,wsum=0.;
       float p0=mix(hg(c,.80),hg(c,-.22),.32), p1=mix(hg(c,.45),.0796,.35), p2=mix(hg(c,.18),.0796,.6);
       if(t0<90000.){ float tm=min(t1,t0+18000.), N=float(uSteps), ds=(tm-t0)/N, t=t0+ds*rnd.x; float sl=min(uCloud.w*1.5/max(uSun.y,.1),3600.)/26.;
        for(int i=0;i<uSteps;i++,t+=ds){ vec3 p=d*t; float alt=length(vec3(p.x,p.y+RE,p.z))-RE, h=(alt-uCloud.z)/uCloud.w; vec3 wp=vec3(p.x,alt,p.z); float de=cloudD(wp,h,ds*.5,2); if(de<=.001) continue; float th=max(gP,0.);
         float Tc=exp(-th*min(uCloud.w*uCloud.y*.0105,4.6)*(1.-.75*h)), od=0.,ls=sl*(.9+.2*rnd.z); vec3 lp=wp; for(int j=0;j<5;j++){ vec3 mp=lp+uSun*ls*.5; lp+=uSun*ls; float lh=(mp.y-uCloud.z)/uCloud.w; if(lh>1.) break; od+=cloudD(mp,lh,30.,1)*ls; ls*=1.8; } od*=SIG;
         // three scattering orders: the first makes the bright edge, the others carry light into the body
         float b0=p0*exp(-od), b1=.50*p1*exp(-od*.30)+.40*p2*exp(-od*.10), e=de*SIG;
         vec3 amb=uAmbT*(.16+.58*Tc)+uAmbB*.10+sunV*.075*Tc; // sky light soaks through thin sheet, so thickness draws the grey belly
         vec3 S=(mix(sunV,uSunC,.45)*b0*(1.-.65*uHaze.z)+mix(sunV,uSunC,.25)*b1)*12.566*.36+amb*vec3(.59,.70,.82);
         float Ts=exp(-e*ds); L+=T*S*(1.-Ts); float w=T*(1.-Ts); dist+=t*w; wsum+=w; T*=Ts; if(T<.012) break; } }
       // aerial perspective
       float cd=wsum>0.?dist/wsum:t0; float fog=1.-exp(-pow(cd*uHaze.x,1.15)); vec3 hz=texture(uLut,vec2(vUv.x,max(vUv.y,.09))).rgb*gloom; float A=1.-T; vec3 fgc=mix(hz,uAmbB*1.1,uHaze.y); L=mix(L,fgc*A,fog); sky=mix(sky,fgc,fog*uHaze.z);
       float farC=smoothstep(35000.,88000.,t0)*max(uHaze.z,min(uCloud.x*1.3,.85)); L=mix(L,fgc,farC); T*=1.-farC; L*=mix(1.,.50+.30*smoothstep(.05,.5,d.y)*(1.-T)+.5*pow(max(c,0.),14.),uHaze.z);
       // broad light and dark masses
       { vec2 mp=(d*max(t0,1.)).xz+uCloudOff.xz+uCamOff; float mb=textureLod(uN2,mp/vec2(31000.,24000.)+.13,0.).r*.62+textureLod(uN2,mp.yx/9800.+.51,0.).r*.38; float md=smoothstep(.34,.66,mb+.20*pow(max(c,0.),3.)-.06); L*=mix(1.,mix(.55,1.40,md),uMood*smoothstep(90000.,30000.,t0)); }
       vec3 col=sky*T+L;
       if(uMass.x>0.){ float el=asin(clamp(d.y,0.,1.)); vec3 q=vec3(atan(d.z,d.x)*.79577,el*1.75,uCloudOff.x*1.6e-5+.17+uMass.z); q.xy+=(textureLod(uN3,q+.4,0.).xy-.5)*.10;
         float m=bill(q), rim=m-bill(q+vec3(0.,.03,0.)), nr=pow(max(c,0.),24.); float body=smoothstep(.44,.60,m);
         float k=mix(1.38,.50,body*(1.-.55*nr))*(1.+clamp(rim*5.,-.45,.75)*(1.+nr)); k*=1.+uMass.y*.55*pow(max(c,0.),40.); col*=mix(vec3(1.),vec3(.955,1.005,1.035)*max(k,.2),uMass.x*smoothstep(.015,.09,d.y)); }
       if(uMass.y>0.&&d.y>0.){ // rays fanning out of the break
         vec3 sx=normalize(cross(uSun,vec3(0.,1.,0.))), sy=cross(sx,uSun); float th=atan(dot(d,sx),-dot(d,sy)), a=acos(clamp(c,-1.,1.));
         float n=textureLod(uN2,vec2(th*.55,.37),1.).r*.45+textureLod(uN2,vec2(th*1.5,.71),1.).r*.33+textureLod(uN2,vec2(th*3.7,.13),1.).r*.22;
         float b=smoothstep(.42,.66,n)*smoothstep(1.15,.35,abs(th))*smoothstep(.03,.16,a)*exp(-a*2.6)*(.45+.55*smoothstep(0.,.10,d.y)); col+=uCon.x*vec3(.90,1.,1.09)*b*uMass.y; }
       float lc=dot(col,LW); col=mix(col,lc*mix(vec3(.87,1.,1.14),vec3(.975,1.,1.03),smoothstep(.5,2.2,lc/uCon.x)),uHaze.w*(1.-.9*pow(max(c*.5+.5,0.),44.)));
       { float ca=.5+.5*dot(normalize(d.xz+1e-5),normalize(uSun.xz+1e-5)); float lowB=exp(-up*9.); float g=min(uGlow*(lowB*lowB*(.03+.90*pow(ca,9.))+.45*pow(max(c,0.),34.)),1.); col*=mix(mix(vec3(1.),vec3(.985,.995,1.06),uGlow),vec3(1.26,.975,.70),g); }
       { float lr=max(dot(col,vec3(.3,.6,.1)),1e-4)/uCon.x; col*=pow(clamp(lr,.12,4.),uCon.y)*mix(1.,.92,uCon.y); }
       float skyT=T*(1.-ci*.7); if(uMass.w>0.){ float a=acos(clamp(c,-1.,1.)); skyT=mix(skyT,.92,uMass.w*smoothstep(.030,.009,a)); col=mix(col,uCon.x*vec3(1.5,1.12,.66),uMass.w*.55*exp(-a*a*900.)); }
       // crepuscular rays: single scattering in the haze below cloud base, shadowed by the cloud map
       if(uShaft>0.){ float tb=min(t0,22000.); float ds=tb/20.; float t=ds*rnd.y; float acc=0.,tr=1.; for(int i=0;i<20;i++){ vec3 p=d*t; vec2 g=p.xz-uSun.xz/max(uSun.y,.06)*p.y; vec2 gu=abs(g/uShSize); float sh=mix(textureLod(uShadow,g/uShSize+.5,1.5).r,1.-min(uCloud.x,1.)*.92,smoothstep(.36,.48,max(gu.x,gu.y))); float k=uShaft*3.2e-5*exp(-p.y/1400.); acc+=tr*k*ds*mix(sh*sh,smoothstep(.35,.97,sh)*1.6,uHaze.z); tr*=exp(-k*ds*.6); t+=ds; } float pm=mix(hg(c,.68),hg(c,.1),.4); col+=mix(uSunC,dot(uSunC,vec3(.3,.6,.1))*vec3(.88,1.,1.11),min(uHaze.z*1.5,1.))*acc*pm*5.*mix(1.,.25+.75*smoothstep(0.,.07,d.y),uHaze.z); }
       o=vec4(min(col,vec3(400.)),skyT); }`);
    this.pShadow = gp.program('cshadow', `${HASH}${ATMO}${CLOUD} uniform vec3 uSun; uniform float uShSize; layout(location=0) out vec4 o;
      void main(){ vec2 g=(vUv-.5)*uShSize; float mu=max(uSun.y,.06); float t0=uCloud.z/mu, t1=(uCloud.z+uCloud.w)/mu; t1=min(t1,t0+9000.); float ds=(t1-t0)/18.; float od=0.; vec3 L=normalize(vec3(uSun.x,mu,uSun.z)); for(int i=0;i<18;i++){ float t=t0+(float(i)+.5)*ds; vec3 p=vec3(g.x,0.,g.y)+L*t; float h=(p.y-uCloud.z)/uCloud.w; if(h<1.) od+=cloudD(p,h,1.,1)*ds; } float T=exp(-od*.0060); o=vec4(T,od,0.,1.); }`);
    this.pSmall = gp.program('small', `uniform sampler2D uPano; uniform float uLod; layout(location=0) out vec4 o; void main(){ o=textureLod(uPano,vUv,uLod); }`);
  }
  hash() { let h = 7; for (const c of this.pPano.src + this.pLut.src) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return h; }
  // test mode: keep finished panoramas in IndexedDB so repeated captures of one sky are quick
  async cached(key, make) {
    const gl = this.gp.gl, W = this.W, H = this.H; const db = await new Promise((ok, no) => { const r = indexedDB.open('dr-sky', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = no; });
    const io = (m, f) => new Promise((ok, no) => { const r = f(db.transaction('p', m).objectStore('p')); r.onsuccess = () => ok(r.result); r.onerror = no; }); const hit = await io('readonly', o => o.get(key));
    if (hit && hit.length === W * H * 4) { make(true); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.pano.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W, H, gl.RGBA, gl.HALF_FLOAT, hit); this.gp.mips(this.pano); this.gp.begin(); this.readSmall(this._w, true); this.fresh = false; return 'hit'; }
    make(false); const d = new Uint16Array(W * H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, this.gp.target([this.pano])); gl.readPixels(0, 0, W, H, gl.RGBA, gl.HALF_FLOAT, d); await io('readwrite', o => o.put(d, key)); return 'miss';
  }
  // transmittance of sunlight to height h (JS twin of sunT)
  sunT(h, mu, mie) {
    const RE = 6360e3, R = RE + 60e3, r = RE + h; const L = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + R * R)); const od = [0, 0, 0], n = 24, ds = L / n;
    for (let i = 0; i < n; i++) { const s = (i + 0.5) * ds, hh = Math.max(0, Math.sqrt(r * r + s * s + 2 * r * s * mu) - RE); const a = Math.exp(-hh / 8000), b = Math.exp(-hh / 1200), c = Math.max(0, 1 - Math.abs(hh - 25e3) / 15e3); od[0] += (5.802e-6 * a + mie * 1.11 * b + 0.65e-6 * c) * ds; od[1] += (13.558e-6 * a + mie * 1.11 * b + 1.881e-6 * c) * ds; od[2] += (33.1e-6 * a + mie * 1.11 * b + 0.085e-6 * c) * ds; }
    const dip = -Math.sqrt(Math.max(0, 1 - (RE / r) ** 2)); const x = Math.min(1, Math.max(0, (mu - dip + 0.012) / 0.024)), f = x * x * (3 - 2 * x);
    const e = od.map(v => Math.exp(-v)), l = e[0] * 0.35 + e[1] * 0.5 + e[2] * 0.15; return e.map(v => (v + (l - v) * (this.desat ?? 0.24)) * f);
  }
  uniforms(w, cam) {
    return { uSun: w.sunDir, uSunE: w.sunE, uMie: w.mie, uN3: this.n3, uN2: this.tex.noise, uCloud: [w.cover, w.cdens, w.cbase, w.cthick], uCloud2: [w.cerode, w.cscale, w.roll, w.ctype], uCloudOff: this.off, uCSoft: w.csoft, uCamOff: [cam.x, cam.z], uShSize: this.shadowSize, uGap: [Math.sin(w.sunAz), -Math.cos(w.sunAz), w.gap], uMass: [w.mass, w.ray, w.massP, w.disc] };
  }
  // full = render the whole panorama now (loading / test mode); otherwise one strip per frame
  update(w, cam, dt, full = 0, skip = false) {
    const { gp } = this; this._w = w;
    { // a cut to another camera must not move the clouds, or old and new strips would not meet: only steady travel shifts them
      const P = this.camP || (this.camP = { x: cam.x, z: cam.z, rx: 0, rz: 0 }), dx = cam.x - P.x, dz = cam.z - P.z; P.x = cam.x; P.z = cam.z;
      if (full) P.rx = P.rz = 0; else if (dx * dx + dz * dz > 144) { P.rx -= dx; P.rz -= dz; }
      cam = { x: cam.x + P.rx, z: cam.z + P.rz, view: cam.view };
    }
    this.off.x -= w.windTo[0] * w.windMs * 1.6 * dt; this.off.z -= w.windTo[1] * w.windMs * 1.6 * dt; this.off.y += w.roll * dt * 6;
    const u = this.uniforms(w, cam); const nStrip = full ? 1 : this.strips;
    if (full || this.strip === 0) {
      const t = this.sunT(w.cbase + w.cthick * 0.5, w.sunDir.y, w.mie), g = this.sunT(20, w.sunDir.y, w.mie);
      { const g = w.glow; t[0] *= 1 + 0.08 * g; t[1] *= 1 - 0.04 * g; t[2] *= 1 + 0.02 * g; } this.sunC.setRGB(...t).multiplyScalar(w.sunE); this.sunGround.setRGB(...g).multiplyScalar(w.sunE);
      gp.run(this.pLut, [this.lut], [0, 0, 256, 128], u);
      const S = this.q.cloudShadow; gp.run(this.pShadow, [this.shadow], [0, 0, S, S], u); gp.mips(this.shadow);
      if (!this.ambT) { this.ambT = new THREE.Vector3(); this.ambB = new THREE.Vector3(); }
      this.readLut(w);
    }
    if (skip) return; const passes = full || 1; if (full && w.scon) { const k = w.scon; w.scon = 0; this.update(w, { x: cam.x, z: cam.z }, 0, 1); w.scon = k; this.ref = this.avg; this.fresh = true; this.seed = 1; } else this.ref = this.ref === undefined ? this.avg : this.ref + (this.avg - this.ref) * 0.002; // cloud contrast pivots on the mean brightness, so it does not drift
    const gl = gp.gl, box = (x0, x1, y1) => { gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, 0, x1 - x0, y1); };
    const uu = () => ({ ...u, uLut: this.lut, uShadow: this.shadow, uSunC: this.sunC, uAmbT: this.ambT, uAmbB: this.ambB, uHaze: [w.chaze, w.chazeMix, w.gloom, w.grey], uSeed: this.seed, uGlow: w.glow, uMood: w.mood, uStormy: Math.min(1, Math.max(0, (w.storm - 0.2) / 0.5)), uCon: [Math.max(this.ref, 1e-3), w.scon], uCirrus: w.cirrus, uShaft: w.shaft, uSteps: this.q.cloudSteps });
    if (!full) { // whole pixels: no column may be skipped
      box(Math.round(this.strip * this.W / nStrip), Math.round((this.strip + 1) * this.W / nStrip), this.H); gp.run(this.pPano, [this.pano], [0, 0, this.W, this.H], uu(), this.fresh ? 0 : 0.35); gl.disable(gl.SCISSOR_TEST);
    } else { // a quarter-size sky everywhere, then full detail where the camera looks; in play the strips sharpen the rest within two seconds
      gp.run(this.pPano, [this.low], [0, 0, this.W >> 2, this.H >> 2], uu()); gp.run(this.pSmall, [this.pano], [0, 0, this.W, this.H], { uPano: this.low, uLod: 0 }); this.seed++;
      const V = cam.view, W = this.W; if (V) { const x0 = Math.floor(V[0] * W), x1 = Math.ceil(V[1] * W), y1 = Math.ceil(V[2] * this.H), R = x1 - x0 >= W ? [[0, W]] : x0 < 0 ? [[0, x1], [x0 + W, W]] : x1 > W ? [[x0, W], [0, x1 - W]] : [[x0, x1]];
        for (let i = 0; i < passes; i++) { for (const [a, b] of R) { box(a, b, y1); gp.run(this.pPano, [this.pano], [0, 0, this.W, this.H], uu(), i ? 1 / (i + 1) : 0); gl.disable(gl.SCISSOR_TEST); } this.seed++; } }
      this.fresh = !V; this.strip = 0;
    }
    if (!full) { this.strip = (this.strip + 1) % nStrip; if (this.strip === 0) { this.seed++; this.fresh = false; } }
    if (full || this.strip === 0) { gp.mips(this.pano); this.readSmall(w, !!full); }
  }
  readLut(w) {
    // ambient colours for cloud shading straight from the LUT (tiny synchronous read, once per sky cycle)
    const gl = this.gp.gl; const b = this._b || (this._b = new Float32Array(16 * 4)); this.gp.run(this.pSmall, [this.small], [0, 0, 16, 1], { uPano: this.lut, uLod: 0 });
    // sample LUT analytically instead: use sun transmittance and rayleigh tint
    const d = Math.max(0, Math.min(1, (w.sunDir.y + 0.1) / 0.5)); const s = this.sunC;
    const day = 0.055 * (0.35 + 0.65 * d);
    this.ambT.set(s.r * 0.35 + w.sunE * 0.30 * (0.25 + d), s.g * 0.35 + w.sunE * 0.42 * (0.25 + d), s.b * 0.35 + w.sunE * 0.62 * (0.25 + d)).multiplyScalar(day * 2.2);
    this.ambB.copy(this.ambT).multiplyScalar(0.55); void b; void gl;
  }
  readSmall(w, sync) {
    const gl = this.gp.gl; const lod = Math.log2(this.W / 32); this.gp.run(this.pSmall, [this.small], [0, 0, 32, 12], { uPano: this.pano, uLod: Math.max(0, lod - 1) });
    if (!this.pb) { this.pb = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pb); gl.bufferData(gl.PIXEL_PACK_BUFFER, 32 * 12 * 16, gl.STREAM_READ); }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pb);
    if (!sync && this.pend) { gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.smallData); this.project(w); } // previous cycle, long finished
    gl.readPixels(0, 0, 32, 12, gl.RGBA, gl.FLOAT, 0); this.pend = true;
    if (sync) { gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.smallData); this.project(w); }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  }
  project(w) {
    // spherical harmonics irradiance (upper sky + sea bounce below the horizon) and exposure statistics
    const d = this.smallData, sh = this.sh; sh.forEach(v => v.set(0, 0, 0)); const hz = [0, 0, 0], ze = [0, 0, 0]; let hzn = 0, zen = 0, lum = 0, lw = 0, vis = 0, vw = 0;
    const add = (x, y, z, r, g, b, dw) => { const Y = [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)]; for (let i = 0; i < 9; i++) { const k = Y[i] * dw; sh[i].x += r * k; sh[i].y += g * k; sh[i].z += b * k; } };
    const bn = 0.13 + 0.17 * (w.gloom || 0); // broken water throws more light up under the flare
    for (let j = 0; j < 12; j++) {
      const v = (j + 0.5) / 12, e = v * v * Math.PI / 2, e0 = (j / 12) ** 2 * Math.PI / 2, e1 = ((j + 1) / 12) ** 2 * Math.PI / 2, dw = (Math.sin(e1) - Math.sin(e0)) * Math.PI * 2 / 32;
      for (let i = 0; i < 32; i++) {
        const az = ((i + 0.5) / 32 - 0.5) * Math.PI * 2, c = Math.cos(e), x = Math.sin(az) * c, y = Math.sin(e), z = -Math.cos(az) * c, o = (j * 32 + i) * 4;
        const r = Math.min(d[o], 60), g = Math.min(d[o + 1], 60), b = Math.min(d[o + 2], 60);
        add(x, y, z, r, g, b, dw); add(x, -y, z, r * bn, g * bn * 1.12, b * bn * 1.15, dw); // sea/deck bounce
        const l = r * 0.21 + g * 0.72 + b * 0.07; if (e < 0.9) { lum += Math.log(l + 1e-3) * dw; lw += dw; }
        if (j >= 2 && j <= 4) { hz[0] += r; hz[1] += g; hz[2] += b; hzn++; } if (j > 9) { ze[0] += r; ze[1] += g; ze[2] += b; zen++; }
        const s = x * w.sunDir.x + y * w.sunDir.y + z * w.sunDir.z; if (s > 0.94) { vis += d[o + 3] * (s - 0.94); vw += s - 0.94; }
      }
    }
    { const f = (w.fill ?? 1) * (0.94 + 0.3 * (w.gloom || 0) * (1 - (w.storm || 0))); sh.forEach(v => v.multiplyScalar(f)); } // under a broken grey deck shadows fill from everywhere
    this.horizon.setRGB(hz[0] / hzn, hz[1] / hzn, hz[2] / hzn); this.zenith.setRGB(ze[0] / zen, ze[1] / zen, ze[2] / zen); this.avg = Math.exp(lum / lw); this.sunVis = vw ? vis / vw : 1;
  }
}
