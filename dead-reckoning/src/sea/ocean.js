// Ocean surface: quadtree LOD mesh + physically based water shading.
import * as THREE from 'three';
import { U, ENV_GLSL, SHADOW_GLSL, ext } from '../core/shared.js';
import { PATCH, CUT } from './oceansim.js';

const GRID = 32, MAXT = 1400, LEAF = 8, LEVELS = 13;
const COMMON = `
uniform highp sampler2DArray uDisp,uDeriv; uniform vec4 uPatch,uMx,uMz; uniform float uChop; uniform vec3 uCamW; uniform float uK;
uniform sampler2D uWake; uniform vec4 uWakeR; // rel centre xz, span
float wrapN(float l){ return l; }
`;
const VERT = `
${COMMON}
attribute vec3 aTile; // rel x,z , size
varying vec2 vXZ; varying vec3 vW; varying float vH; varying float vD;
void main(){
  vec2 g=position.xz*${GRID}.; float cell=aTile.z/${GRID}.; vec2 w=aTile.xy+g*cell; 
  // continuous geomorph through successive grid levels
  float d0=length(vec3(w,uCam.y)); float s=cell; vec2 lat=aTile.xy;
  for(int k=0;k<3;k++){ float r=s*${GRID}.*uK; float m=clamp((d0/r-.62)/.33,0.,1.); if(m<=0.) break; vec2 idx=(w+uMorphO)/s; vec2 od=fract(idx*.5+.0005)*2.; w-=floor(od+.5)*s*m*step(.4,od); s*=2.; if(m<1.) break; }
  float dist=length(vec3(w,uCam.y)); vD=dist; float sp=max(${(LEAF / GRID).toFixed(4)},dist/(${GRID}.*uK*.8));
  vec3 D=vec3(0.); for(int i=0;i<4;i++){ float ld=log2(sp*${'${N}'}/uPatch[i]); if(ld<5.5) D+=textureLod(uDisp,vec3(w.x/uPatch[i]+uMx[i],w.y/uPatch[i]+uMz[i],float(i)),max(ld,0.)).xyz; }
  vXZ=w; vec2 wu=(w-uWakeR.xy)/uWakeR.z+.5; float wh=0.; if(all(greaterThan(wu,vec2(0.)))&&all(lessThan(wu,vec2(1.)))) { vec2 we=smoothstep(vec2(.5),vec2(.44),abs(wu-.5)); wh=textureLod(uWake,wu,max(0.,log2(sp/uWakeR.w))).r*we.x*we.y; }
  vec3 P=vec3(w.x+D.x*uChop,D.y+wh,w.y+D.z*uChop); vH=P.y; P.y-=dot(P.xz,P.xz)/(2.*6371000.); P.xz+=uCam.xz; vW=P; gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;
const FRAG = `
${COMMON}
${SHADOW_GLSL}
uniform highp sampler2DArray uFoam; uniform float uReflK,uShelf; uniform sampler2D uLace,uFoamTex,uNoise,uScene,uDepth,uRefl,uCShadow,uHullTex; uniform vec4 uFoamR0,uFoamR1; uniform vec4 uMss; uniform mat4 uReflM; uniform vec2 uRes; uniform vec4 uNF; uniform mat4 uShipInv; uniform vec4 uTug[4]; uniform vec4 uTugD[4]; uniform vec4 uBurstS[4];
uniform vec3 uBody,uSSS,uBub; uniform vec4 uCrest; uniform vec4 uWind; uniform vec2 uBrk; uniform vec2 uRip; uniform float uHs,uWakeK,uShaftSz,uPxAng,uFoamAmt,uReflOn,uCalm; uniform vec2 uFmod;
varying vec2 vXZ; varying vec3 vW; varying float vH; varying float vD;
/* foam cover. uLace holds ranks from a simulation of drifting foam at three ages, so cutting it at 1-q covers the fraction q with real membranes, junctions and holes */
float age(vec3 c,float q){ return mix(mix(c.b,c.g,smoothstep(.10,.30,q)),c.r,smoothstep(.34,.70,q)); }
float cover(float D,float q,float w){ float s=clamp(q/w*2.,0.,1.); return smoothstep(1.-q-w*.5*s,1.-q-w*.5*s+w,D)*smoothstep(0.,.035,q); }
float linD(float d){ return uNF.z>.5? uNF.x*uNF.y/(d*(uNF.y-uNF.x)+uNF.x) : uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
void main(){
  vec3 V=uCam-vW; float dist=length(V); V/=dist;
  // hull and tug interiors stay dry
  vec3 sp=(uShipInv*vec4(vW,1.)).xyz; if(abs(sp.z)<151.&&abs(sp.x)<22.&&sp.y<24.){ float hb=texture(uHullTex,vec2((-sp.z+152.)/304.,(clamp(sp.y,-11.,21.5)+12.)/34.)).r; if(hb>.05&&abs(sp.x)<hb-.12) discard; }
  for(int i=0;i<4;i++){ vec2 q=vW.xz-uTug[i].xy; if(uTugD[i].x<=0.) continue; float s=q.x*uTug[i].z-q.y*uTug[i].w, n=q.x*uTug[i].w+q.y*uTug[i].z; float a=abs(s)/uTugD[i].x, b=abs(n)/uTugD[i].y; if(a<1.&&b*b<1.-pow(a,s>0.?2.6:6.)) discard; }
  vec2 dX=dFdx(vXZ), dY=dFdy(vXZ); float l1=length(dX), l2=length(dY); float mj=max(l1,l2), mn=max(1e-5,abs(dX.x*dY.y-dX.y*dY.x)/mj);
  // gusts and slicks: the wind never roughens the sea evenly, and this hides the repeat of the wave patches
  vec2 gp_=vXZ+uFW; float gu=texture(uNoise,gp_/413.+.2).r*.45+texture(uNoise,gp_.yx/167.+.6).r*.35+texture(uNoise,(gp_+gp_.yx*vec2(.6,-.6))/71.).g*.20; float gust=mix(.42,1.42,smoothstep(.34,.66,gu)); gust=mix(gust,mix(.8,1.15,smoothstep(.34,.66,gu)),smoothstep(1.2,3.,uHs));
  float hK=smoothstep(1.2,4.,uHs), dK=smoothstep(90.,900.,dist); vec2 rz=mix(mix(vec2(.80,.52),vec2(.42,.26),smoothstep(110.,420.,dist)),mix(vec2(.74,.50),vec2(.42,.25),dK),hK); /* the eye reads the 5 to 30 m waves: finer ones only soften the reflection */ vec4 dv=vec4(0.); float xz=0.; float hh=0.; float unres=uMss.w*.25; float fpp=max(mn,mj/6.);
  for(int i=0;i<4;i++){ vec2 uv=vec2(vXZ.x/uPatch[i]+uMx[i],vXZ.y/uPatch[i]+uMz[i]); vec2 gx=dX/uPatch[i], gy=dY/uPatch[i]; float kh=i==0?${CUT[1].toFixed(4)}:i==1?${CUT[2].toFixed(4)}:i==2?${CUT[3].toFixed(4)}:60.; float kl=i==0?.02:i==1?${CUT[1].toFixed(4)}:i==2?${CUT[2].toFixed(4)}:${CUT[3].toFixed(4)};
    float kn=3.14159/max(fpp,1e-4); float lost=clamp(log2(kh/kn)/log2(kh/kl),0.,1.); float gi=i==0?1.:i==1?mix(1.,gust,.6):gust; unres+=uMss[i]*lost*gi*gi; if(lost<1.){ vec4 a=textureGrad(uDeriv,vec3(uv,float(i)),gx,gy); a.xy*=gi; if(i>1) a.xy*=i==2?uRip.x:uRip.y; a.xy*=i==1?1.18:i==2?rz.x:i==3?rz.y:1.; dv+=a; if(i<3) xz+=textureGrad(uDisp,vec3(uv,float(i)),gx,gy).a; } }
  float jx=1.+uChop*dv.z, jz=1.+uChop*dv.w; float tr=.5*(jx+jz); float ev=tr-sqrt(max(0.,.25*(jx-jz)*(jx-jz)+uChop*uChop*xz*xz));
  vec2 slope=vec2(dv.x/max(jx,.35),dv.y/max(jz,.35)); vec2 slopeS=slope; float unS=unres; { /* only part of the slope tilts the mirror; the rest widens its lobe, so the total roughness is kept but facets change tone softly instead of flipping between sky and black */ float sk=mix(.60,.92,smoothstep(1.0,2.6,uHs))*mix(1.,mix(.46,.86,hK),smoothstep(70.,650.,dist))*mix(mix(1.,.42,smoothstep(500.,2200.,dist)),1.,hK); float tot=dot(uMss,vec4(1.)); unres+=max(tot-unres,0.)*(1.-sk*sk)*.8+hK*(uMss.z*(1.-rz.x*rz.x)+uMss.w*(1.-rz.y*rz.y))*.7; slope*=sk; }
  vec4 wk=vec4(0.); vec2 wu=(vXZ-uWakeR.xy)/uWakeR.z+.5; if(all(greaterThan(wu,vec2(0.)))&&all(lessThan(wu,vec2(1.)))){ vec2 we=smoothstep(vec2(.5),vec2(.44),abs(wu-.5)); wk=texture(uWake,wu)*(we.x*we.y); slope+=wk.yz; }
  // ---- foam fields: near simulation, wide simulation, statistical whitecaps beyond
  vec2 f0=(vXZ-uFoamR0.xy), f1=(vXZ-uFoamR1.xy); float e0=max(abs(f0.x),abs(f0.y))/uFoamR0.z, e1=max(abs(f1.x),abs(f1.y))/uFoamR1.z;
  float br=smoothstep(uBrk.x,uBrk.y,ev); vec4 fF=vec4(vec3(br,br*.85,br*.4)*smoothstep(1.4,.2,mj/9.),0.); float spread_=clamp(mj/14.,0.,1.); fF+=(uFoamAmt*spread_*spread_*(.15+2.6*smoothstep(uHs*.12,uHs*.42,vH)))*vec4(1.,1.,.3,0.);
  if(e1<.49){ vec4 a=texture(uFoam,vec3((vXZ+uFoamR1.w*0.+vec2(0.))/ (uFoamR1.z)+uFmod.y*0.+vec2(uF1.x,uF1.y),1.)); fF=mix(a,fF,smoothstep(.42,.49,e1)); }
  if(e0<.49){ vec4 a=texture(uFoam,vec3(vXZ/uFoamR0.z+vec2(uF0.x,uF0.y),0.)); fF=mix(a,fF,smoothstep(.42,.49,e0)); }
  vec2 fw=vXZ+uFW; vec2 wdir=uWind.xy; vec2 wuv=vec2(dot(fw,vec2(-wdir.y,wdir.x)),dot(fw,wdir));
  // storm streaks aligned with the wind
  float stk=texture(uFoamTex,vec2(wuv.x/70.,wuv.y/170.)).b*.6+texture(uFoamTex,vec2(wuv.x/23.,wuv.y/75.)+.3).b*.4; float streak=smoothstep(.62-uWind.w*.28,.86-uWind.w*.25,stk+.10*clamp(vH/max(uHs,.5),-1.,1.))*uWind.w; 
  vec4 t1=texture(uFoamTex,fw/21.), t2=texture(uFoamTex,fw.yx/7.7+.4), t3=texture(uFoamTex,fw/3.1+.17); float web=max(t1.r,t2.r*.8*(.6+.5*t1.a)); float dense=t2.g*.6+t1.g*.4; float far=smoothstep(.12,.7,mj);
  // foam pattern resampled coarser with distance, so patches keep their membranes instead of blurring into pale discs
  float clump=smoothstep(.30,.70,texture(uFoamTex,fw/97.).a*.6+texture(uFoamTex,fw/41.).a*.4);
  float fr=clamp(fF.r,0.,1.), lc=smoothstep(.30,1.18,fF.g)*.92, wl=clamp(fF.a,0.,1.);
  float qF=fr*fr*.98, qL=pow(lc,.8)*.40*(.45+1.0*clump), qW=wl*wl*(3.-2.*wl)*.64*(.62+.55*clump)*mix(1.,.85,smoothstep(2.,4.,uHs))*uWakeK; float qB=0.;
  // white water thrown down around the bow by each burst: spreads outward, then thins to lace
  if(abs(sp.x)<80.&&sp.z<-20.){ float s0=-sp.z, hb0=s0>138.?0.:texture(uHullTex,vec2((s0+152.)/304.,.36)).r, dd=s0>138.?length(vec2(sp.x,s0-138.)):abs(sp.x)-hb0; for(int i=0;i<4;i++){ vec4 b=uBurstS[i]; if(b.y<.01||b.x<=0.) continue; float a=b.x; if(b.w>=2.){ if((b.w>=4.?1.:-1.)*sp.x<-2.) continue; b.w=mod(b.w,2.); } float ra=mix(5.,46.*mix(.7,2.1,b.w*b.w),1.-exp(-a*.60))*b.y; float al=smoothstep(-4.,6.,138.+4.-s0)*smoothstep(0.,1.,(s0-(24.-a*10.))/40.); float q=smoothstep(ra*1.15,ra*.35,dd+(dense-.5)*ra*.9)*al*smoothstep(.15,.9,a)*exp(-max(a-4.,0.)*.28); qB=max(qB,q*min(b.y,1.)); } qB*=smoothstep(68.,30.,abs(sp.x)+(dense-.5)*22.)*smoothstep(32.,84.,s0+(dense-.5)*22.); /* torn edge */ }
  float q=1.-(1.-qF)*(1.-qL)*(1.-qW)*(1.-qB*.92); q=min(q,.97); float foam=0., thick=0., fine=.5, wmilk=1.-(1.-qW)*(1.-qB*.9)*(1.-qF*.35);
  float qS=streak*.62;
  if(q>.012||qS>.01){ vec2 fp=fw+(texture(uNoise,fw/117.).rg-.5)*10.+(texture(uNoise,fw/39.+.3).rg-.5)*3.4;
    float ft=sqrt(mj*mn), kl=max(0.,log2(ft/.27+1e-4)), k0=floor(kl), kf=smoothstep(.3,.7,kl-k0), sB=mix(40.,19.,smoothstep(1.3,2.4,uHs)), s0=sB*exp2(k0*.75), s1=sB*exp2((k0+1.)*.75); vec2 gX=dFdx(fw), gY=dFdy(fw); float shr=min(1.,mn*2.6/mj); vec2 dA=l1>l2?gX*shr:gX, dB=l1>l2?gY:gY*shr;
    #define LC(p,a,b,z) textureGrad(uLace,(p)/(z),(a)/(z),(b)/(z)).rgb
    #define RT(v) vec2((v).x*.8-(v).y*.6,(v).x*.6+(v).y*.8)
    vec2 fR=RT(fp)+7.7, aR=RT(dA), bR=RT(dB); float mk=smoothstep(.42,.58,texture(uNoise,fw/71.+.5).g);
    vec3 g0=mix(LC(fp,dA,dB,s0),LC(fR,aR,bR,s0*1.37),mk), g1=mix(LC(fp,dA,dB,s1),LC(fR,aR,bR,s1*1.37),mk), h0=LC(fR.yx,aR.yx,bR.yx,s0*.31), h1=LC(fR.yx,aR.yx,bR.yx,s1*.31);
    float cl_=1.-smoothstep(1.3,2.4,uHs); if(cl_>0.){ /* calm water: an even net of thin walls instead of drifts */ vec3 b0=mix(LC(fp,dA*14.,dB*14.,s0),LC(fR,aR*14.,bR*14.,s0*1.37),mk); g0=mix(g0,clamp(.50+(g0-b0)*1.35,0.,1.),.85*cl_); g1=mix(g1,clamp(.50+(g1-b0)*1.35,0.,1.),.7*cl_); }
    vec3 big=mix(g0,g1,kf), fin=mix(h0,h1,kf); float nr_=1.-smoothstep(.05,.20,ft); float D=mix(age(big,q),mix(big.g,big.r,smoothstep(.45,.85,q)),cl_)+(age(fin,q)-.5)*mix(mix(.16,.07,cl_),.30,nr_); if(nr_>.01) D+=(LC(fp.yx,dA.yx,dB.yx,2.1).r-.5)*.30*nr_*smoothstep(.02,.25,q); D=clamp(D,0.,1.); /* bubbles ravel the edges up close */ float ls=mix(s0,s1,kf); float wd=clamp(.13+ft*16./ls,.13,1.);
    foam=cover(D,q,wd); thick=smoothstep(0.,.55,D-1.+q); fine=mix(age(fin,.5),.5,far*.7); foam*=mix(.80,1.,max(thick,far*.6))*mix(1.,.88,far);
    if(qS>.01){ vec2 wp=vec2(wuv.x/21.,wuv.y/126.); vec2 wa=vec2(dot(gX,vec2(-wdir.y,wdir.x))/21.,dot(gX,wdir)/126.), wb=vec2(dot(gY,vec2(-wdir.y,wdir.x))/21.,dot(gY,wdir)/126.); float Ds=textureGrad(uLace,wp,wa,wb).g; float cs_=cover(Ds,qS,clamp(.2+ft*26./60.,.2,1.)); foam=max(foam,cs_*.8); }
  }
  foam=max(foam,min(streak,1.)*.55*far); float solid=clamp(thick*smoothstep(.35,.8,q),0.,1.);
  float fh=(foam*(dense-.45)); vec2 fs=vec2(dFdx(fh),dFdy(fh)); 
  slope*=1.-.35*solid; float sig2=unres; float sig=sqrt(max(sig2*.5,1e-5));
  vec3 N=normalize(vec3(-slope.x,1.,-slope.y)); float side=dot(N,V); if(side<.02) N=normalize(N+V*(.02-side+.01));
  vec2 vh=normalize(V.xz+1e-5); float gz=1.-smoothstep(.0,.42,V.y); vec3 Nr=normalize(N+vec3(vh.x,0.,vh.y)*sig*gz*1.05); float nv=clamp(dot(Nr,V),0.,1.);
  float rough=clamp(sqrt(sig2)*1.05+.012,.012,.8);
  float Fm=.02+.98*pow(1.-nv,5.*exp(-2.69*rough))/(1.+22.7*pow(rough,1.5)); /* crests seen edge-on hide behind each other: they never show the full mirror of the horizon */ float nearK=1.-smoothstep(500.,2600.,dist); Fm=Fm/(1.+nearK*uShelf*Fm);
  // ---- lighting
  vec3 sh2=vec3(vW.x,vW.y,vW.z); float cs=texture(uCShadow,(vW.xz-uCam.xz)/uShaftSz+.5).r; float ship=sunShadow(vW,vec3(0.,1.,0.)); vec3 sunC=uSunCol*cs*ship; vec3 L=uSunDir;
  vec3 R=reflect(-V,Nr); R.y=abs(R.y)+.004+.16*nearK*uShelf*.6; R=normalize(R); float lodR=log2(1.+sig*uPanoLod*22.); vec3 refl=textureLod(uPano,dirToPano(R),clamp(lodR,0.,6.)).rgb+halo(R)*.5;
  // planar reflection of ship and port, smeared by the waves
  if(uReflOn>.5){ vec4 rp=uReflM*vec4(vW.x,min(vW.y,0.)*0.,vW.z,1.); vec2 ruv=rp.xy/rp.w*.5+.5; vec2 off=-(N.xz)*vec2(1.); vec3 vr=(viewMatrix*vec4(N.x,0.,N.z,0.)).xyz; ruv.x+=vr.x*.42*uCalm; ruv.y+=-abs(vr.z)*.25*uCalm+vr.y*.3*uCalm; vec4 acc=vec4(0.); float st=(.012+sig*.16); for(int i=0;i<5;i++){ float k=(float(i)-1.2)*st; acc+=texture(uRefl,clamp(ruv+vec2(sin(float(i)*2.4)*st*.12,k),.001,.999)); } acc*=.2; float in_=smoothstep(0.,.04,ruv.y)*smoothstep(1.,.9,ruv.y); float tilt=dot(slope,vh); refl=mix(refl,acc.rgb/max(acc.a,.02),acc.a*in_*uReflOn*mix(.88,.30,smoothstep(.02,.26,abs(tilt)+unres*.6))); } /* tilted facets look past the hull and catch the open sky */
  // sun glitter, energy-conserving over resolved + unresolved slopes
  vec3 H=normalize(L+V); vec3 Ns=normalize(vec3(-slopeS.x-wk.y,1.,-slopeS.y-wk.z)); float nh=clamp(dot(Ns,H),.02,1.); float al=max(unS*.8+.0009,.0009); float t2h=(1.-nh*nh)/(nh*nh); float Dm=exp(-t2h/al)/(3.14159*al*nh*nh*nh*nh); float vh2=clamp(dot(V,H),0.,1.); float Fs=.02+.98*pow(1.-vh2,5.); float nl=max(dot(N,L),0.); float gv=clamp(dot(N,V),.12,1.); vec3 spec=sunC*min(Dm*Fs/(4.*gv)*smoothstep(0.,.08,L.y+.05),220.)*smoothstep(-.02,.05,nl+.03); { /* the sun path is a crowd of separate glints: fine cells switch on and off, sparser towards the eye */ vec2 gd=vec2(dot(vXZ+uFW,vec2(vh.y,-vh.x)),dot(vXZ+uFW,vh)); float cw=max(1.1,mn*3.); float o_=floor(log2(cw)), c0=exp2(o_), cf=fract(log2(cw)); vec2 st_=vec2(1.,max(1.6,min(mj/mn,14.)*.8)); float g1=texture(uNoise,gd/(c0*st_*26.)+slopeS*.35).g*.55+texture(uNoise,gd.yx/(c0*st_.yx*11.)-slopeS.yx*.5).r*.45, g2=texture(uNoise,gd/(c0*2.*st_*26.)+slopeS*.35).g*.55+texture(uNoise,gd.yx/(c0*2.*st_.yx*11.)-slopeS.yx*.5).r*.45; float gg=mix(g1,g2,cf); float low=1.-smoothstep(.10,.38,L.y); spec*=mix(1.,smoothstep(.50,.72,gg)*2.4*mix(.30,1.,smoothstep(120.,1100.,dist)),low); }
  // water body: upwelling light, crest transmission, bubbles
  float lw_=1.-smoothstep(.10,.38,L.y); /* a low sun leaves the water to the sky */ vec3 E=shIrr(vec3(0.,1.,0.)); vec3 Es=E+sunC*max(L.y,.05)*.9; vec3 body=uBody*Es*.3183;
  float crest=smoothstep(uCrest.x,uCrest.y,vH); float thin=clamp(1.-ev,0.,1.); float back=pow(max(dot(normalize(vec3(L.x,.0,L.z)),-V)*.5+.5,0.),3.); float facing=pow(clamp(dot(N,V),0.,1.),1.2); float slopeT=clamp(length(slope)*1.6,0.,1.);
  vec3 sss=uSSS*(E*.55*(.35+.65*slopeT)+sunC*(.25+1.6*back))*.3183*(crest*(.25+.9*thin)+.35*thin*crest+.10*clamp(vH/uHs+.4,0.,1.))*facing*uCrest.z*mix(1.,.72,hK); body+=sss;
  float bub=clamp(fF.b,0.,1.); bub*=.35+.65*smoothstep(.2,.7,t1.a*.6+texture(uFoamTex,fw/47.).a*.5); bub=max(max(bub*.85,wmilk*.72),smoothstep(.06,.75,wl)*.80*min(uWakeK,1.)); body*=mix(vec3(1.75,1.10,1.02),mix(vec3(1.0,.98,.95),vec3(1.46,1.28,1.16),1.-smoothstep(1.2,2.1,uHs)),1.-smoothstep(2.,4.,uHs)); body=mix(body,uBub*vec3(1.08,1.12,1.04)*mix(1.25,1.,smoothstep(1.3,2.4,uHs))*Es*.3183,bub*mix(.72,.80,smoothstep(1.3,2.4,uHs)));
  // see the hull through the thin skin of water
  vec2 suv=gl_FragCoord.xy/uRes; vec2 rfo=(viewMatrix*vec4(N.x,0.,N.z,0.)).xy*.03; float zf=1./gl_FragCoord.w; float zs=linD(texture(uDepth,suv+rfo).r); if(zs<zf){ rfo=vec2(0.); zs=linD(texture(uDepth,suv).r); } float th=max(0.,(zs-zf))*dist/zf; vec3 tr3=exp(-th*vec3(.62,.30,.30)); if(th<14.) body=mix(body,texture(uScene,suv+rfo).rgb*.9,tr3*(1.-bub*.8));
  refl=mix(refl,vec3(dot(refl,vec3(.25,.6,.15)))*mix(vec3(.99,1.,1.02),vec3(.94,1.01,.98),hK),.55); float big_=smoothstep(1.8,7.,uHs)*.66; float hv=clamp(vH/max(uHs,.5)+.5+slope.x*0.,0.,1.); float tro=mix(1.,mix(.70,1.22,hv*hv*(3.-2.*hv)),big_); /* deep troughs see less sky */ body=mix(body,dot(body,vec3(.25,.6,.15))*vec3(.80,1.02,1.12),.35*hK); body*=tro; refl*=tro; { float rL=dot(refl,vec3(.25,.6,.15))/(dot(E,vec3(.25,.6,.15))*.3183+1e-4); if(rL>1.) refl*=mix(1.,(1.+.55*log(rL))/rL,hK); } /* a rough sea spreads the bright part of the sky, so it never turns to white slabs */ /* roll the glitter off so a low sun lays a golden track, not a white slab */ spec=mix(spec,dot(spec,vec3(.25,.6,.15))*vec3(.92,1.,1.05),.9*hK)*mix(1.,.006,hK); spec/=1.+dot(spec,vec3(.25,.6,.15))/(mix(.8,.12,hK)*dot(E,vec3(.25,.6,.15))+1e-4); { /* by day the calm sea pales towards the light and stays deep blue away from it */ float sd=smoothstep(-.15,.75,dot(-vh,normalize(L.xz+1e-5))), dy=(1.-lw_)*(1.-hK)*smoothstep(1.4,1.1,uHs); refl*=1.+dy*(2.1*sd*smoothstep(110.,420.,dist)-.30*(1.-sd)*smoothstep(500.,1500.,dist)); body*=mix(vec3(1.),vec3(1.25,1.45,1.15),dy*sd); }
  vec3 col=body*(1.-Fm)+refl*Fm*mix(uReflK*mix(mix(1.05,mix(.42,.95,lw_),smoothstep(.8,.94,uHs)),.44,smoothstep(1.1,2.6,uHs)),min(mix(mix(1.,1.6,lw_),1.,smoothstep(1.2,2.4,uHs)),uReflK*mix(mix(1.5,3.,lw_),1.15,smoothstep(1.2,3.,uHs))),smoothstep(mix(180.,60.,max(lw_,hK)),mix(480.,1000.,max(hK,1.-lw_)),dist))+spec*(1.-foam*.9);
  // foam
  vec3 fN=normalize(N+vec3(fs.x,0.,fs.y)*0.+vec3((t2.g-.5)*.5,0.,(t1.g-.5)*.5)*solid); float fl=max(dot(fN,L)*.6+.4*max(L.y,.0)+.06,0.); vec3 fE=shIrr(fN)*(.82+.18*dense)+sunC*fl*.72; vec2 sx=normalize(L.xz+1e-4)*.17; float rel_=(t3.g-texture(uFoamTex,(fw+sx)/3.1+.17).g)*.35+(t2.g-texture(uFoamTex,(fw+sx*2.4).yx/7.7+.4).g)*.8; rel_*=1.-far; float puff=(.52+.62*fine)*(.80+.40*texture(uFoamTex,fw.yx/14.+.2).g);  float stw=mix(1.,.62+.85*texture(uFoamTex,fw/29.+.3).g*.6+.5*texture(uFoamTex,fw.yx/11.+.1).g,smoothstep(.1,.5,wl)*(1.-far*.6)); vec3 fc=vec3(1.10,1.14,1.14)*stw*fE*.3183*mix(puff,1.,far*.5)*clamp(1.+rel_,.45,1.6); fc*=mix(.80,1.06,thick); fc=mix(fc,fc*vec3(.74,.90,.89),(1.-thick)*.5); fc*=mix(1.,tro,.7)*mix(1.,.80,lw_*smoothstep(2.4,1.,uHs)); fc*=1.-.44*clamp(uWind.w,0.,1.); /* storm foam is thin, wet and wind-blown: greyer than fresh foam */
  // edge foam where water meets structure
  float ef=smoothstep(1.6,.1,th)*step(th,1.6)*smoothstep(.25,.7,dense+.2*t1.a)*.55*clamp(uHs*.8,.2,1.); foam=max(foam,ef);
  col=mix(col,fc,foam*.96);
  col+=uFlash.rgb*uFlash.a*(Fm*.7+foam*.35);
  float hz=hazeF(dist,uCam.y,0.); col=mix(col,hazeCol(-V),hz);
  if(!(col.r+col.g+col.b<1e6)) col=refl; gl_FragColor=vec4(clamp(col,0.,900.),1.);
}`;

export class Ocean {
  constructor(sim, wake, tex, sky, q) {
    this.sim = sim; this.wake = wake; this.K = q.oceanK;
    const g = new THREE.PlaneGeometry(1, 1, GRID, GRID).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
    const ig = this.geo = new THREE.InstancedBufferGeometry(); ig.index = g.index; ig.setAttribute('position', g.attributes.position);
    this.tiles = new THREE.InstancedBufferAttribute(new Float32Array(MAXT * 3), 3); this.tiles.setUsage(THREE.DynamicDrawUsage); ig.setAttribute('aTile', this.tiles);
    const x = v => ({ value: v }); const e = t => { const o = new THREE.ExternalTexture(t.t); return { value: o }; };
    const u = this.u = {
      uDisp: e(sim.disp), uDeriv: e(sim.deriv), uFoam: e(wake.cur), uWake: e(wake.out), uHullTex: e(wake.hullTex), uBurstS: x([0,1,2,3].map(() => new THREE.Vector4())), uFoamTex: e(tex.foam), uLace: e(tex.lace), uCShadow: e(sky.shadow),
      uPatch: x(new THREE.Vector4(...PATCH)), uMx: x(new THREE.Vector4()), uMz: x(new THREE.Vector4()), uChop: x(1), uCamW: x(new THREE.Vector3()), uK: x(q.oceanK), uMorphO: x(new THREE.Vector2()),
      uWakeR: x(new THREE.Vector4()), uFoamR0: x(new THREE.Vector4()), uFoamR1: x(new THREE.Vector4()), uF0: x(new THREE.Vector2()), uF1: x(new THREE.Vector2()), uFW: x(new THREE.Vector2()), uFmod: x(new THREE.Vector2()),
      uMss: x(new THREE.Vector4()), uScene: x(null), uDepth: x(null), uRefl: x(null), uReflM: x(new THREE.Matrix4()), uReflOn: x(0), uRes: x(new THREE.Vector2()), uNF: x(new THREE.Vector4()),
      uTug: x([0, 1, 2, 3].map(() => new THREE.Vector4())), uTugD: x([0, 1, 2, 3].map(() => new THREE.Vector4())),
      uWakeK: x(1), uBody: x(new THREE.Color(0.012, 0.045, 0.05)), uBub: x(new THREE.Color(0.105, 0.2, 0.182)), uSSS: x(new THREE.Color(0.03, 0.2, 0.17)), uCrest: x(new THREE.Vector4(0.5, 3, 1, 0)), uWind: x(new THREE.Vector4(1, 0, 10, 0)), uBrk: x(new THREE.Vector2(0.4, 0.1)), uHs: x(2), uShaftSz: x(sky.shadowSize), uPxAng: x(0.001), uFoamAmt: x(0.01), uCalm: x(1), uReflK: x(1), uShelf: x(1.3), uRip: x(new THREE.Vector2(0.78, 0.55)),
    };
    for (const k of Object.keys(U)) u[k] = U[k];
    const N = sim.N;
    const m = this.mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: `uniform vec3 uCam; uniform vec2 uMorphO;\n` + VERT.replaceAll('${N}', N + '.'), fragmentShader: `uniform vec2 uF0,uF1,uFW;\n${ENV_GLSL}\n` + FRAG });
    this.mesh = new THREE.Mesh(ig, m); this.mesh.frustumCulled = false; this.mesh.layers.set(1);
    this.frustum = new THREE.Frustum(); this.box = new THREE.Box3(); this.pm = new THREE.Matrix4();
  }
  // cam: render camera; ox,oz: world offset of the render origin (double precision)
  update(cam, ox, oz) {
    const wx = cam.position.x + ox, wz = cam.position.z + oz, mod = (a, b) => ((a % b) + b) % b; const u = this.u, w = this.wake;
    PATCH.forEach((L, i) => { u.uMx.value.setComponent(i, mod(wx / L, 1)); u.uMz.value.setComponent(i, mod(wz / L, 1)); });
    u.uChop.value = this.sim.chop; u.uMss.value.fromArray(this.sim.mss);
    u.uWakeR.value.set(w.center[0] - wx, w.center[1] - wz, w.span, w.texel);
    [0, 1].forEach(l => { const span = w.F * w.fTexel[l]; u['uFoamR' + l].value.set(w.fc[l][0] - wx, w.fc[l][1] - wz, span, 0); u['uF' + l].value.set(mod(wx / span, 1), mod(wz / span, 1)); });
    u.uFW.value.set(mod(wx, 21 * 7.7 * 47 * 2), mod(wz, 21 * 7.7 * 47 * 2));
    // morph lattice anchored to the world so vertices never swim
    const Q = 4096; const mx = mod(wx, Q), mz = mod(wz, Q); u.uMorphO.value.set(mx, mz);
    this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.pm, THREE.WebGLCoordinateSystem, cam.reversedDepth);
    let n = 0; const arr = this.tiles.array, K = this.K, cy = cam.position.y, H = this.sim.hs * 1.3 + 4, box = this.box, fr = this.frustum, cx = cam.position.x, cz = cam.position.z;
    const rec = (x, z, size, l) => { // x,z = tile corner rel to camera
      const dx = Math.max(x, 0, -(x + size)), dz = Math.max(z, 0, -(z + size)), d = Math.sqrt(dx * dx + dz * dz + cy * cy);
      const curv = (d * d) / 12.74e6; box.min.set(x + cx - H, -H - curv - size * size / 6e6, z + cz - H); box.max.set(x + size + cx + H, H, z + size + cz + H); if (!fr.intersectsBox(box)) return;
      if (l === 0 || d > (size / 2) * K) { if (n < MAXT) { arr[n * 3] = x; arr[n * 3 + 1] = z; arr[n * 3 + 2] = size; n++; } return; }
      const h = size / 2; rec(x, z, h, l - 1); rec(x + h, z, h, l - 1); rec(x, z + h, h, l - 1); rec(x + h, z + h, h, l - 1);
    };
    const S = LEAF * 2 ** LEVELS; const bx = Math.floor(wx / S) * S - wx, bz = Math.floor(wz / S) * S - wz;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) rec(bx + i * S, bz + j * S, S, LEVELS);
    this.tiles.needsUpdate = true; this.tiles.clearUpdateRanges(); this.tiles.addUpdateRange(0, n * 3); this.geo.instanceCount = n; this.count = n;
  }
}
