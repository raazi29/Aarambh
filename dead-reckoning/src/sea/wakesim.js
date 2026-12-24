// World-anchored interaction layer: wakes and bow waves (height) and a persistent foam field that lingers where ships and breakers leave it.
import { kelvinWake } from './kelvin.js';
import { PATCH } from './oceansim.js';
export const MAXV = 4;
const VESSEL = `
uniform vec4 uV0[${MAXV}]; // x,z rel centre, sin, cos (heading)
uniform vec4 uV1[${MAXV}]; // half length, half breadth, speed, kelvin layer
uniform vec4 uV2[${MAXV}]; // kelvin amp, bow amp, curvature, prop wash
uniform vec4 uV3[${MAXV}]; // kelvin scale, seed, stem s, distance run
uniform int uVN; uniform sampler2D uHullTex, uNoise; uniform highp sampler2DArray uKel; uniform vec4 uKelInfo; // w*dx, h*dx, s0
float hbreadth(int i,float s){ vec4 a=uV1[i]; if(i==0) return texture(uHullTex,vec2((s+152.)/304.,(0.6+12.)/34.)).r; float q=abs(s-a.x*.0)/a.x; float fw=s>0.?2.6:5.5; return q>=1.?0.:a.y*pow(1.-pow(q,fw),.5); }
`;
export class WakeSim {
  constructor(gp, tex, hullTex, hbShip, q) {
    this.gp = gp; this.tex = tex; this.hullTex = hullTex; const gl = gp.gl; const S = this.S = q.wakeRes; this.texel = q.wakeSpan / S; this.span = q.wakeSpan;
    this.raw = gp.tex2D(S, S, 'rgba16f'); this.out = gp.tex2D(S, S, 'rgba16f', { mips: true });
    const F = this.F = q.foamRes; this.fTexel = [q.foamSpan / F, (q.foamSpan * 4) / F];
    this.foam = [0, 1].map(() => gp.texArray(F, F, 2, 'rgba16f', { wrap: gl.REPEAT, linear: false })); this.pp = [0, 0]; this.cur = gp.texArray(F, F, 2, 'rgba16f', { wrap: gl.REPEAT, mips: true, aniso: 4 });
    this.acc = [0, 0]; this.tick = 0; this.fc = [[0, 0], [0, 0]]; this.fprev = [null, null];
    // Kelvin layers: 0-3 ship at 4 speeds, 4 tug
    const W = 512, H = 256; const all = new Float32Array(W * H * 5);
    this.speeds = [3.5, 5.6, 7.4, 9.2]; this.kdx = 2.4;
    this.speeds.forEach((U, i) => { const k = kelvinWake({ U, hb: hbShip, w: W, h: H, dx: 2.4, shift: 0.17, smooth: 1.7 }); all.set(k.data, W * H * i); this.kinfo = [W * 2.4, H * 2.4, k.s0]; });
    const tug = kelvinWake({ U: 5.6, hb: s => (Math.abs(s) < 16 ? 5.6 * Math.sqrt(1 - (Math.abs(s) / 16) ** (s > 0 ? 2.4 : 5)) : 0), w: W, h: H, dx: 0.5, shift: 0.12, smooth: 0.6 }); all.set(tug.data, W * H * 4); this.tinfo = [W * 0.5, H * 0.5, tug.s0];
    this.kel = gp.texArray(W, H, 5, 'r32f', { data: all });
    this.pRaw = gp.program('wake', `${VESSEL} uniform float uSpan,uT,uSeaR; uniform vec2 uCenM; uniform vec4 uKelT; layout(location=0) out vec4 o;
      float kel(float lay, vec2 sn, vec4 inf, float sc){ vec2 uv=vec2((sn.x/sc+inf.z)/inf.x, sn.y/sc/inf.y+.5); if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) return 0.; float a=floor(lay); float f=lay-a; float h=texture(uKel,vec3(uv,a)).r; if(f>.001) h=mix(h,texture(uKel,vec3(uv,a+1.)).r,f); return h; }
      void main(){ vec2 p=(vUv-.5)*uSpan; float H=0.,E=0.,B=0.,Lc=0.; float n1=texture(uNoise,(p+uCenM)/47.).r, n2=texture(uNoise,(p+uCenM)/19.+vec2(0.,uT*.05)).g, n3=texture(uNoise,(p+uCenM)/7.3-vec2(uT*.07,0.)).b;
       for(int i=0;i<uVN;i++){ vec2 d=p-uV0[i].xy; vec2 sc=uV0[i].zw; float s=d.x*sc.x-d.y*sc.y; float n=d.x*sc.y+d.y*sc.x; vec4 a=uV1[i], b=uV2[i], c=uV3[i]; float U=a.z; float back=max(0.,-s); n+=b.z*back*back*.5; 
        H+=kel(a.w,vec2(s,n),i==0?uKelInfo:uKelT,c.x)*b.x; if(U<.15&&b.w<.01) continue;
        if(a.x<40.){ /* tugs and launches: rolled bow arms, streaked wash down the sides, ribbed propeller fan */
          float hs=hbreadth(i,clamp(s,-a.x+.3,a.x-.3)), an=abs(n), sd=sign(n)*.37, xs=a.x-s, k=clamp(U/2.6,0.,1.25), run=s+c.w; float hm=xs>a.x*.9?a.y:hs; hs=s>a.x-.3?0.:hs;
          vec2 rn=vec2(run,n); float na=texture(uNoise,vec2(run/80.,n/9.+sd)).r, nb=texture(uNoise,vec2(run/40.+.3,n/5.+sd)).g, nc=texture(uNoise,vec2(run/20.,sd)).r;
          float off=.5+max(xs-2.,0.)*.36+((nc-.5)*3.4+(nb-.5)*2.2)*smoothstep(3.,16.,xs), e=an-hm-off, w=.7+xs*.022; float arm=smoothstep(-1.5,3.,xs)*exp(-max(xs-14.,0.)/26.)*k;
          float cr=e>0.?exp(-e*e/(w*w*.35)):exp(-e*e/(w*w*2.2)); H+=arm*cr*.85*(.6+.8*nc); E=max(E,arm*cr*(.30+1.0*smoothstep(.35,.7,nc*.5+nb*.5)));
          float in_=smoothstep(.3,-.6,e)*smoothstep(-.8,.1,an-hs)*smoothstep(-1.,4.,xs)*exp(-max(xs-20.,0.)/30.)*k; float sk=smoothstep(.36,.66,na*.55+nb*.45); E=max(E,in_*(.12+.62*sk)); B=max(B,in_*.75); Lc=max(Lc,in_*(.35+.6*nb)); H+=in_*((nb-.5)*.9+(na-.5)*.9);
          float ap=smoothstep(7.+xs*.25,.0,e)*smoothstep(3.,14.,xs)*exp(-max(xs-20.,0.)/60.)*k; Lc=max(Lc,ap*.55*nb*1.3);
          float xa=-a.x+3.-s; if(xa>0.){ float wa=a.y*.8+xa*.50, q=n/wa, aq=abs(q); float r1=texture(uNoise,vec2(run/160.+.1,q*.62+c.y)).r, r2=texture(uNoise,vec2(run/80.+.6,q*1.5+c.y)).g, r3=texture(uNoise,vec2(run/40.,q*3.1)).r; float env=smoothstep(1.25,.75,aq)*smoothstep(0.,4.,xa)*clamp(b.w*1.5+k*.5,0.,1.2); float rib=smoothstep(.36,.64,r1*.5+r2*.5);
            float fall=exp(-xa/(20.+9.*U)); E=max(E,env*(fall*(.16+.72*rib)+.42*exp(-xa/(60.+28.*U))*smoothstep(.45,.7,r2*.6+r3*.4))); B=max(B,env*exp(-xa/60.)*(.6+.5*rib)); Lc=max(Lc,env*exp(-xa/(80.+30.*U))*(.35+.6*r2)); H+=env*exp(-xa/46.)*((r1-.5)*3.4+(r2-.5)*2.9+(r3-.5)*1.5); }
          continue; }
        float hb=hbreadth(i,clamp(s,-a.x+.5,a.x)); float an=abs(n); float big=a.x/150.; float k=clamp(U/6.5,0.,1.4); k*=k;
        // --- breaking bow wave peeling off the stem
        float x=c.z-s; float sz=max(b.y,0.); if(sz>.01){ float xs=x/mix(.34,1.,big); float wd=mix(.38,1.,big); float side=sign(n)*7.+c.y; float wob=texture(uNoise,vec2((xs-uT*U*1.0)/88.,side*.13)).r-.5; float wob2=texture(uNoise,vec2((xs-uT*U*1.0)/31.,side*.31+.2)).r-.5; float wb3=texture(uNoise,vec2((xs-uT*U*.8)/11.,side*.17+.5)).r-.5;
          float hs=hbreadth(i,clamp(s,-a.x,c.z)); float off=(1.8+xs*.115+wob*3.2*smoothstep(4.,30.,xs)+wb3*1.2)*wd; float e=an-hs-off; float wdt=(2.1+xs*.032)*wd; float prof=e>0.?exp(-e*e/(wdt*wdt*.32)):exp(-e*e/(wdt*wdt*3.4)); float env=smoothstep(-5.,9.,xs)*exp(-max(xs-13.,0.)/38.)*(1.+wob*1.1+wob2*.7); env=max(env,0.);
          H+=sz*env*prof; float inr=smoothstep(hs+off+wdt*1.0,hs+off-wdt*.1,an)*smoothstep(-6.,1.,xs)*step(-7.,xs); float tail=exp(-max(xs-20.,0.)/50.); float crest=exp(-e*e/(wdt*wdt*.75)); float fo=(crest*1.5*(.55+n2)+inr*(.35+1.05*smoothstep(.42,.75,n2+n3*.25))*exp(-xs/36.))*tail*clamp(sz/(1.1*wd),0.,1.6)*smoothstep(-6.,1.,xs)*mix(1.,.62,big); E=max(E,fo); B=max(B,inr*tail*.8*clamp(sz*.6,0.,1.));
          // splash collar on the bulb
          vec2 bb=vec2((s-c.z-3.*big)/(8.*wd),n/(6.5*wd)); float rb=length(bb); E=max(E,smoothstep(1.25,.6,rb)*smoothstep(.2,1.2,sz/wd)*(.45+n2)); H+=sz*.35*exp(-rb*rb*1.6); }
        float calm=mix(.85,1.,uSeaR); if(U>1.){ float xs=x/mix(.34,1.,big), wd=mix(.38,1.,big); float hs=hbreadth(i,clamp(s,-a.x,c.z)); float n4=texture(uNoise,(p+uCenM)/83.).g; float sp=clamp(U/5.,0.,1.3); float o2=(2.5+xs*mix(.16,.088,big)+(n1-.5)*(4.+xs*.03))*wd, w2=(2.2+xs*.034)*wd*mix(2.1,1.25,big); float e3=an-hs-o2; float fr2=e3>0.?exp(-e3*e3/(w2*w2*.22)):exp(-e3*e3/(w2*w2*2.6)); float al=smoothstep(4.,22.,xs)*exp(-max(xs-60.,0.)/170.); Lc=max(Lc,calm*min(1.,fr2*al*sp*(.70+.9*smoothstep(.34,.62,n4*.6+n1*.4)))); E=max(E,fr2*al*sp*exp(-max(xs-90.,0.)/90.)*1.6*smoothstep(.38,.62,n4*.35+n1*.3+n2*.35)); 
          float e4=an-hs; if(s>-a.x-4.) Lc=max(Lc,calm*smoothstep(15.*wd,.5,e4+(n1-.5)*9.*wd)*step(-1.,e4)*sp*(.05+.55*smoothstep(.46,.72,n4*.5+n2*.5))*smoothstep(0.,14.,xs));
          // in a seaway the hull slams a wide apron of broken water out along both sides
          if(uSeaR>0.&&s>-a.x-10.){ float ap=(4.+min(xs,70.)*.22)*wd*(.55+.9*n4); float pat=smoothstep(.40,.66,n4*.35+n1*.35+n2*.30); float pu=.45+.75*smoothstep(.35,.65,texture(uNoise,vec2((s+uT*U*0.)/140.+c.y*.1,sign(n)*.3)).r); float q=smoothstep(ap,ap*.25,e4)*step(-1.,e4)*smoothstep(2.,16.,xs)*uSeaR*pu; E=max(E,q*(.25+1.0*pat)*exp(-max(xs-70.,0.)/110.)); Lc=max(Lc,q*(.5+.7*pat)); B=max(B,q*.7); } }
        // turbulent boundary layer along the sides
        float e2=an-hb; if(abs(s)<a.x&&e2>-1.){ float wl=mix(1.6,4.5,smoothstep(a.x,-a.x,s))*mix(.45,1.,big); float ts=smoothstep(wl,wl*.2,e2+ (n1-.5)*wl*1.6); E=max(E,ts*(.12+.95*smoothstep(.48,.8,n2*.7+n3*.45))*k*mix(.85,.62,big)); B=max(B,ts*.35*k); }
        // propeller race and transom wake
        float xa=-a.x-s; if(xa>-6.*big&&xa<a.x*4.){ float wa=a.y*mix(.85,.62,big)+max(xa,0.)*mix(.13,.10,big)+(n1-.5)*5.*big; float q=an/max(wa,.1); float core=smoothstep(1.15,.35,q)*exp(-max(xa,0.)/(a.x*1.1)); float w=max(b.w,k*.55); float bl=texture(uNoise,vec2((s+uT*1.2)/34.,n/21.+.3)).g; float bo=smoothstep(.36,.66,n2*.34+n3*.24+bl*.42); E=max(E,core*w*mix(1.15*exp(-max(xa,0.)/22.)+.25,1.3,big)*mix(.30+1.3*smoothstep(.38,.8,n2*.6+n3*.6),.06+.94*bo*bo*(1.-.45*exp(-max(xa,0.)/9.)*0.),big)); B=max(B,smoothstep(1.3,.2,q)*w*1.5*exp(-max(xa,0.)/(a.x*2.2)));
          Lc=max(Lc,smoothstep(1.35,.6,q)*(.30+.9*smoothstep(.35,.65,n2*.5+n1*.5))*exp(-max(xa,0.)/(a.x*3.))*clamp(w*1.5,0.,1.)); float edge=exp(-pow((q-1.05)*3.2,2.))*exp(-max(xa,0.)/(a.x*1.6)); E=max(E,edge*k*mix(1.7,1.2,big)*(.3+.9*n2)); H+=core*w*(n3-.5)*1.1*mix(.5,1.,big)+core*w*(n2-.5)*1.3*mix(.4,1.,big); }
       }
       vec2 ed=abs(vUv-.5)*2.; float f=1.-smoothstep(.86,.99,max(ed.x,ed.y)); o=vec4(H*f,E,B,Lc*f); }`);
    this.pSlope = gp.program('wslope', `uniform sampler2D uRaw; uniform float uTx; layout(location=0) out vec4 o; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); ivec2 m=textureSize(uRaw,0)-1; 
      #define T(a,b) texelFetch(uRaw,clamp(p+ivec2(a,b),ivec2(0),m),0).r
      vec4 c=texelFetch(uRaw,p,0); o=vec4(c.r,(T(1,0)-T(-1,0))/(2.*uTx),(T(0,1)-T(0,-1))/(2.*uTx),c.g); }`);
    this.pFoam = gp.program('foamsim', `uniform highp sampler2DArray uPrev,uDisp,uDeriv; uniform sampler2D uWake,uNoise; uniform int uF; uniform float uLay,uTexel,uDt,uChop,uWakeSpan,uClear; uniform ivec2 uC,uCp; uniform vec4 uMx,uMz; uniform vec2 uWc; uniform vec4 uBrk; // hi, lo, tauFresh, tauLace
      uniform vec4 uPatch; layout(location=0) out vec4 o;
      void main(){ ivec2 p=ivec2(gl_FragCoord.xy); ivec2 o0=uC-uF/2; ivec2 r=(p-o0)%uF; r+=ivec2(r.x<0?uF:0,r.y<0?uF:0); ivec2 w=o0+r; vec2 rel=(vec2(w-uC)+.5)*uTexel; vec4 dv=vec4(0.); float xz=0.; float h=0.;
       for(int i=0;i<3;i++){ vec3 uv=vec3(rel.x/uPatch[i]+uMx[i],rel.y/uPatch[i]+uMz[i],float(i)); float ld=max(0.,log2(uTexel/(uPatch[i]/256.))); vec4 a=textureLod(uDeriv,uv,ld), b=textureLod(uDisp,uv,ld); dv+=a; xz+=b.a; h+=b.g; }
       float jx=1.+uChop*dv.z, jz=1.+uChop*dv.w, jo=uChop*xz; float tr=.5*(jx+jz); float ev=tr-sqrt(max(0.,.25*(jx-jz)*(jx-jz)+jo*jo));
       float nz=texture(uNoise,rel/61.+vec2(uMx.x,uMz.x)*33.).r; float off=(nz-.5)*.16+float(uLay)*.045, br=uBrk.x<-5.?0.:smoothstep(uBrk.x+off,uBrk.y+off,ev);
       vec4 wk=vec4(0.); vec2 wu=(rel-uWc)/uWakeSpan+.5; if(all(greaterThan(wu,vec2(.002)))&&all(lessThan(wu,vec2(.998)))) wk=textureLod(uWake,wu,0.);
       ivec2 q=w-(uCp-uF/2); bool ok=uClear<.5&&all(greaterThanEqual(q,ivec2(0)))&&all(lessThan(q,ivec2(uF))); vec4 pv=ok?texelFetch(uPrev,ivec3(p,int(uLay)),0):vec4(br,br*.8,0.,0.);
       if(ok){ int L=int(uLay); vec4 av=.25*(texelFetch(uPrev,ivec3((p+ivec2(1,0))%uF,L),0)+texelFetch(uPrev,ivec3((p+ivec2(uF-1,0))%uF,L),0)+texelFetch(uPrev,ivec3((p+ivec2(0,1))%uF,L),0)+texelFetch(uPrev,ivec3((p+ivec2(0,uF-1))%uF,L),0)); pv=mix(pv,av,clamp(uDt*.35/uTexel,0.,.3)); }
       float fr=pv.r*exp(-uDt/uBrk.z), la=pv.g*exp(-uDt/uBrk.w), bu=pv.b*exp(-uDt/(uBrk.w*.9)); float src=max(br,wk.g);
       fr=max(fr,min(src,1.)); la=max(la,min(max(fr*.92,src*.9),1.)); bu=max(bu,min(1.,max(wk.b,br*.55))); float dz=fract(sin(dot(gl_FragCoord.xy+uMx.xy*91.,vec2(12.9898,78.233)))*43758.5453)-.5; float wl=ok?max(0.,pv.a*exp(-uDt/62.)+dz*.0006):0.; wl=max(wl,min(1.,max(wk.a,wk.g*.8))); o=vec4(fr,la,bu,wl); }`);
  }
  // vessels: world positions (double); centre: focus position
  update(ocean, vessels, center, dt, t, brk) {
    const { gp } = this; const S = this.S, tx = this.texel; const cx = Math.round(center.x / tx) * tx, cz = Math.round(center.z / tx) * tx; this.center = [cx, cz];
    const v0 = new Float32Array(MAXV * 4), v1 = new Float32Array(MAXV * 4), v2 = new Float32Array(MAXV * 4), v3 = new Float32Array(MAXV * 4);
    vessels.slice(0, MAXV).forEach((v, i) => {
      const U = Math.abs(v.u); v0.set([v.x - cx, v.z - cz, Math.sin(v.psi), Math.cos(v.psi)], i * 4); let lay = 4, sc = 1, amp;
      if (v.ship) { const sp = this.speeds; const u = Math.min(sp[3], Math.max(sp[0], U)); let k = 0; while (k < 2 && u > sp[k + 1]) k++; lay = k + (u - sp[k]) / (sp[k + 1] - sp[k]); amp = ((0.5 * U * U) / 19.62) * Math.min(1, U / 3); }
      else { sc = Math.max(0.35, (U / 5.6) ** 2) * 0.5 + 0.5; amp = ((0.62 * U * U) / 19.62) * 1.0; }
      v1.set([v.L / 2, v.B / 2, U, lay], i * 4); v2.set([amp, v.bowAmp, v.kappa || 0, v.wash || 0], i * 4); this.run ||= [0, 0, 0, 0]; this.run[i] = (this.run[i] + v.u * dt) % 1600; v3.set([sc, i * 3.7, v.stem, this.run[i]], i * 4);
    });
    const M = 4096; const mod = (a, b) => ((a % b) + b) % b;
    gp.run(this.pRaw, [this.raw], [0, 0, S, S], { uSeaR: this.rough || 0, uV0: v0, uV1: v1, uV2: v2, uV3: v3, uVN: Math.min(MAXV, vessels.length), uHullTex: this.hullTex, uNoise: this.tex.noise, uKel: this.kel, uKelInfo: [...this.kinfo, 0], uKelT: [...this.tinfo, 0], uSpan: this.span, uT: t, uCenM: [mod(cx, 47 * 19 * 7.3), mod(cz, 47 * 19 * 7.3)] });
    void M;
    gp.run(this.pSlope, [this.out], [0, 0, S, S], { uRaw: this.raw, uTx: tx }); gp.mips(this.out);
    for (let l = 0; l < 2; l++) {
      // the two foam scales take turns (about 30 Hz each); half-float decay needs steps this large
      this.acc[l] += dt; if (!this.force && this.tick % 2 !== l) continue;
      const ddt = this.acc[l]; this.acc[l] = 0;
      const ft = this.fTexel[l], C = [Math.round(center.x / ft), Math.round(center.z / ft)], P = this.fprev[l] || C; const wx = C[0] * ft, wz = C[1] * ft; const i = this.pp[l];
      gp.run(this.pFoam, [{ tex: this.foam[1 - i], layer: l }], [0, 0, this.F, this.F], { uPrev: this.foam[i], uDisp: ocean.disp, uDeriv: ocean.deriv, uWake: this.raw, uNoise: this.tex.noise, uF: this.F, uLay: l, uTexel: ft, uDt: ddt, uChop: ocean.chop, uWakeSpan: this.span, uClear: this.fprev[l] ? 0 : 1, uC: C, uCp: P, uPatch: PATCH, uMx: PATCH.map(L => mod(wx / L, 1)), uMz: PATCH.map(L => mod(wz / L, 1)), uWc: [cx - wx, cz - wz], uBrk: brk });
      this.pp[l] = 1 - i; this.fprev[l] = C; this.fc[l] = [wx, wz];
      // publish into the sampled array (mipmapped)
      const gl = gp.gl; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, gp.target([{ tex: this.foam[1 - i], layer: l }])); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.cur.t); gl.copyTexSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, l, 0, 0, this.F, this.F);
    }
    this.tick++; gp.mips(this.cur);
  }
}
