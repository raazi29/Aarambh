// The breaking bow wave as a real surface: a streaked sheet climbs the hull, peels away, pitches outward in a curling lip and
// collapses into tumbling white water. A second strip is the roll of foam pushed around the bulb.
import * as THREE from 'three';
import { ENV_GLSL as ENV_, SHADOW_GLSL } from '../core/shared.js';
const ENV_GLSL = ENV_ + SHADOW_GLSL;
export const BOW_V = WATER => `${ENV_GLSL} ${WATER} attribute vec4 aP; varying vec3 vW,vN; varying vec4 vF; varying vec4 vQ; varying vec2 vL; uniform float uCalmK;
 float sd_,lay_;
 float bulb(float s){ float u=clamp((s-134.)/16.4,0.,1.); return uShipE.w>.5&&s>120.&&s<150.4?3.9*sqrt(max(0.,1.-pow(u,2.8))):0.; }
 float outl(float s){ float h=s>uShipE.x?0.:hbs(clamp(s,-uShipD.x+1.,uShipE.x),.9); return max(h,bulb(s)); }
 float nz(vec2 p,float l){ return textureLod(uNoise2,p,l).r-.5; } float nz2(vec2 p,float l){ return textureLod(uNoise2,p,l).g-.5; } float bl(vec2 p,float l){ return min(abs(textureLod(uNoise2,p,l).r-.5)*3.4,1.2); } /* rounded heads with sharp creases between them */
 // shape in the cross-section plane: distance out from the hull, height above the sea; also breaking amount, crest height, lump height
 vec4 shape(float x,float v,out float br,out float A,out float lump,out float W){ float U=uShipD.z, adv=x-uT*U*.62/uShipE.y; float big=uShipE.w; lump=0.;
  float w1=nz(vec2(adv/92.,sd_*.21+.1),3.), w2=nz(vec2(adv/33.,sd_*.37+.4),4.), w3=nz(vec2(adv/11.,sd_*.3+.7),5.);
  if(lay_>.5){ // roll around the bulb
   float fade=exp(-max(x-7.,0.)/13.); A=min(uShipD.w,3.2)*.50*fade*(1.+w2*1.0+w3*.9); W=(1.5+.04*x)*(.75+.4*A); br=1.; float a=v*3.14159; float o=1.35+x*.17+w2*1.1+w3*.6; float d=o+W*(-cos(a))*(1.+.25*sin(a)), y=A*pow(max(sin(a),0.),.8)-.22; vec2 q=vec2(adv/6.5,v*.55-uT*.16+sd_*.3); lump=bl(q,4.5)*.75+bl(q*2.3+.3,4.)*.42+bl(q*vec2(4.9,3.7)+.6,3.5)*.2-.42; float am=A*.62*sin(a); return vec4(d-cos(a)*lump*am,y+sin(a)*lump*am,a,0.); }
  float pk=mix(20.,25.,big); br=smoothstep(pk-5.,pk+8.,x+w2*9.+w3*4.); float env=smoothstep(3.,pk+1.,x); env*=x<pk+2.?1.:mix(exp(-(x-pk-2.)/24.),exp(-(x-pk-2.)/70.),.26); A=uShipD.w*env*max(.35,1.+w1*.9*smoothstep(8.,26.,x)+w2*.75*smoothstep(12.,30.,x)); float c=.12+max(x-pk*.62,0.)*.175+(w2*3.2+w3*1.0)*smoothstep(pk,pk+18.,x); W=mix(4.2+.10*x,1.5+1.05*A+.018*x,br);
  float inn=mix(1.,.10,smoothstep(pk*.7,pk+22.,x)); // water level against the hull behind the crest
  float d,y; float hc=.34; if(v<hc){ float t=v/hc; float e=t*t*(3.-2.*t); d=mix(-.35,c,t); y=A*mix(inn,1.,e*e); lump=(bl(vec2(adv/8.,t*c/9.+.4*sd_),4.)-.4)*br; y+=lump*.55*A*smoothstep(0.,.45,t)*smoothstep(1.,.55,t)*br; return vec4(d,y,0.,1.); }
  float f=(v-hc)/(1.-hc); // outer face
  vec2 ps=vec2(c+W*f,A*pow(1.-f,1.75)); // smooth concave ramp
  float a=f*1.5708; vec2 pb=vec2(c+W*pow(sin(a),.85)*(1.+.18*sin(a*2.)),A*pow(max(cos(a),0.),.72)); // broken, bulging
  float f2=f*f; vec2 t0=vec2(c,A),t1=vec2(c+.95*W+.4*A,A*1.22),t2=vec2(c-.05*W,A*.42),t3=vec2(c+W*.85,0.); float g=1.-f; vec2 pl=g*g*g*t0+3.*g*g*f*t1+3.*g*f2*t2+f2*f*t3; // pitching lip
  float pw=smoothstep(pk-7.,pk-1.,x+w2*7.)*(1.-smoothstep(pk+3.,pk+12.,x+w2*7.)); vec2 p=mix(mix(ps,pb,br),pl,pw*.85);
  vec2 q=vec2(adv/8.6,f*(W+A)/8.4-uT*.20+sd_*.37); lump=bl(q*.62,4.5)*.95+bl(q*vec2(1.5,1.7)+.3,4.)*.42+bl(q*vec2(3.9,4.3)+.6,3.5)*.09-.46; float am=A*.72*br*smoothstep(.02,.42,f)*smoothstep(1.02,.72,f); vec2 n2=normalize(vec2(.25+sin(a),.35+cos(a))); p+=n2*lump*am; return vec4(p,f,2.); }
 vec3 pos(float x,float v,vec3 wv,out float br,out float A,out float lump,out float W,out vec4 sh){ float sc=uShipE.y; float s=(uShipE.w>.5?150.4:uShipE.x)-x*sc; sh=shape(x,v,br,A,lump,W); float ds=.35*sc; float o=outl(s); vec2 nn; if(uShipE.w>.5){ float o1=outl(s+ds),o2=outl(s-ds); nn=normalize(vec2((o2-o1)/(2.*ds),1.)); } else { float o2=outl(s-ds); nn=normalize(vec2((o2-o)/ds,1.)); } if(o<.05) nn=vec2(1.,0.); if(lay_<.5) nn=normalize(mix(nn,vec2(.12,1.),smoothstep(10.,20.,x)));
  if(lay_<.5&&x>10.) o=max(o,hbs(clamp(s,-uShipD.x+1.,uShipE.x),clamp(sh.y,.5,8.))*step(.5,uShipE.w)); vec2 p=toW(s+nn.x*sh.x*sc,sd_*(o+nn.y*sh.x*sc)); return vec3(p.x+wv.x*.5,wv.y+sh.y*(uShipE.w>.5?1.:1.)-.12,p.y+wv.z*.5); }
 void main(){ sd_=aP.z; lay_=aP.w; float u=aP.x, v=aP.y; float x=lay_>.5?u*u*44.:3.+u*(.55+.45*u)*122.; float sc=uShipE.y; float s0=(uShipE.w>.5?150.4:uShipE.x)-x*sc; vec2 r0=toW(s0,sd_*(outl(s0)+3.*sc)); vec3 wv=waveAt(r0-uCam.xz);
  float br,A,lump,W,b2,a2,l2,w2; vec4 sh,s2; vec3 P=pos(x,v,wv,br,A,lump,W,sh); float ex=.22+.006*x, ev=.016; float vv=min(v,1.-ev); vec3 P0=vv==v?P:pos(x,vv,wv,b2,a2,l2,w2,s2); vec3 Px=pos(x+ex,vv,wv,b2,a2,l2,w2,s2), Pv=pos(x,vv+ev,wv,b2,a2,l2,w2,s2); vec3 n=cross(Px-P0,Pv-P0)*sd_; if(sh.w<1.5&&sh.w>.5) n=n.y<0.?-n:n; vN=length(n)>1e-7?normalize(n):vec3(0.,1.,0.);
  vW=P; vF=vec4(A,v,x,br); vQ=vec4(x-uT*uShipD.z*.62/sc,sh.x,lump,sh.z); vL=vec2(lay_,W); gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`;
export const BOW_F = `${ENV_GLSL} varying vec3 vW,vN; varying vec4 vF,vQ; varying vec2 vL; uniform sampler2D uFoamTex,uNoise2; uniform vec3 uBody,uSSS,uBub; uniform float uFoamK,uT; uniform vec4 uShip,uShipD,uShipE;
 float w_(vec2 p,float l){ return textureLod(uNoise2,p,l).r-.5; }
 void main(){ vec3 V=normalize(uCam-vW); vec3 N=normalize(vN); if(!(dot(N,N)>.5)) N=vec3(0.,1.,0.); float A=vF.x,v=vF.y,x=vF.z,br=vF.w,adv=vQ.x,lump=vQ.z; bool col_=vL.x>.5; bool inner=!col_&&v<.34; float f=col_?abs(v*2.-1.):clamp((v-.34)/.66,0.,1.); float yy=(vF.y);
  // lines of foam drawn up the sheet by the flow
  float k=adv+uT*0.-9.*(1.-f); vec2 s1=vec2(k/2.6,f*vL.y/17.+adv*.012), s2=vec2(k/7.3+.3,f*vL.y/29.+adv*.02); vec4 t1=texture(uFoamTex,s1), t2=texture(uFoamTex,s2); float str=max(t1.r*.95,t2.r)*.7+t1.g*.35;
  vec2 q=vec2(adv,vQ.y+vQ.w*2.); if(col_){ vec2 lp=vW.xz-uShip.xy; float ls=dot(lp,vec2(uShip.z,-uShip.w)), ln=dot(lp,vec2(uShip.w,uShip.z)); q=vec2((150.4-ls)/uShipE.y-uT*uShipD.z*.62/uShipE.y,ln/uShipE.y+vW.y*1.1); } vec4 a=texture(uFoamTex,q/5.3), b=texture(uFoamTex,q.yx/2.1+.37), c=texture(uFoamTex,q/14.+.6); float den=a.g*.45+b.g*.35+c.g*.2;
  float sheet=smoothstep(.52,.98,str+(c.r-.5)*.6+.50*smoothstep(.30,0.,f)+.38*smoothstep(.70,1.,f)*(1.-br)-.12); float white=smoothstep(.12,.62,br+(den-.5)*.8+(c.r-.5)*.4); if(inner) white*=smoothstep(.0,.8,v/.34*.8+.25+(den-.5)); float foam=mix(sheet*.92,1.,white); if(inner) foam=max(foam,smoothstep(.55,.9,den*.7+t2.r*.5)*.8); if(col_) foam=1.; foam*=uFoamK;
  // fine relief of the broken water
  vec2 qb=q+vec2(w_(q/9.,3.),w_(q.yx/8.+.4,3.))*2.2; float b1=min(abs(textureLod(uNoise2,qb/11.5,3.5).r-.5)*3.4,1.2), b2=min(abs(textureLod(uNoise2,qb/4.6+.27,3.5).r-.5)*3.4,1.2), b3=min(abs(textureLod(uNoise2,qb/1.9+.61,3.5).r-.5)*3.4,1.2); float puff=b1*.56+b2*.31+b3*.13; float hf=(b1*.62+b2*.17+b3*.03)*foam; vec3 dpx=dFdx(vW),dpy=dFdy(vW); float hx=dFdx(hf),hy=dFdy(hf); vec3 r1=cross(dpy,N),r2=cross(N,dpx); float dt=dot(dpx,r1); vec3 gd=sign(dt)*(hx*r1+hy*r2); vec3 Nf=normalize(abs(dt)*N-gd*.85+1e-9*N); if(dot(Nf,V)<0.) Nf=normalize(Nf+V*(-dot(Nf,V)+.05));
  vec3 Nw=normalize(N+vec3(t1.b-.5,0.,t2.b-.5)*.22); if(dot(Nw,V)<0.02) Nw=normalize(Nw+V*(.04-dot(Nw,V)));
  float sh=sunShadow(vW,N); vec3 sunC=uSunCol*sh; vec3 E=shIrr(Nf), E0=shIrr(vec3(0.,1.,0.));
  // white water: bright on the lumps, blue-green light in the hollows
  float cav=clamp(.46+lump*.62+(b1-.45)*.34+(b2-.45)*.20+(den-.5)*.30,0.,1.2); float occ=mix(.58,1.06,smoothstep(.12,.95,cav)); float nl=dot(Nf,uSunDir), ng=dot(N,uSunDir); vec3 fc=vec3(.96,.985,.985)*.3183*(E*1.20*occ+sunC*(max(nl*.6+ng*.4,0.)*.72+.14+.16*max(uSunDir.y,0.))*mix(.78,1.08,smoothstep(.1,.85,cav))); fc=mix(fc*vec3(.66,.86,.87),fc,smoothstep(.05,.62,cav)); // multiply scattered light fills the hollows, so white water never goes black
  // green sheet
  float nv=max(dot(Nw,V),0.); float F=.02+.98*pow(1.-nv,5.); vec3 R=reflect(-V,Nw); R.y=abs(R.y)+.01; vec3 rf=textureLod(uPano,dirToPano(normalize(R)),2.2).rgb*.62; float bk=pow(max(dot(-V,uSunDir)*.5+.5,0.),3.); float hh=clamp(1.-f,0.,1.); vec3 wc=(uBody*1.05+uSSS*(.05+.17*hh*hh)+uBub*.16*(1.-f))*(E0+sunC*(.15+bk))*.3183; wc=wc*(1.-F)+rf*F; vec3 H=normalize(uSunDir+V); wc+=sunC*pow(max(dot(Nw,H),0.),260.)*5.;
  float edge=(den-.5)*.55+(c.r-.5)*.35+(b.r-.5)*.25; float al=col_?smoothstep(.0,.30,1.-f+edge*.9)*smoothstep(.10,.42,A+edge*.5):smoothstep(0.,mix(.22,.16,br),1.-f+edge*mix(.18,.55,br)); if(inner) al=1.; al*=smoothstep(.05,.40,A+edge*.45); al*=smoothstep(100.,56.,x+edge*46.+(puff-.45)*22.); { float sil=abs(dot(N,V)); al*=mix(1.,smoothstep(.02,.34,sil+(puff-.45)*.35),foam*max(br,col_?1.:0.)); } if(!col_) al*=smoothstep(3.,8.,x);
  if(al<.02) discard; vec3 col=mix(wc,fc,clamp(foam,0.,1.))+uFlash.rgb*uFlash.a*.3; col=haze(col,vW); if(!(col.r+col.g+col.b<1e6)) discard; gl_FragColor=vec4(min(col,vec3(400.)),clamp(al,0.,1.)); }`;
export function bowGeometry(phone) {
  const P = [], I = []; const strip = (nx, ny, sd, lay) => { const b = P.length / 4; for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) P.push(i / nx, j / ny, sd, lay); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = b + i * (ny + 1) + j, c = a + ny + 1; I.push(a, c, a + 1, c, c + 1, a + 1); } };
  for (const sd of [-1, 1]) { strip(phone ? 120 : 340, phone ? 20 : 54, sd, 0); strip(phone ? 40 : 120, phone ? 8 : 22, sd, 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('aP', new THREE.Float32BufferAttribute(P, 4)); const z = new Float32Array((P.length / 4) * 3); g.setAttribute('position', new THREE.BufferAttribute(z, 3)); g.setIndex(I); return g;
}
