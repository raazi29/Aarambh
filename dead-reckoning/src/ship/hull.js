// Hull shell generated from the hull lines, with plating, paint, rust and markings evaluated in ship space.
import * as THREE from 'three';
import { hb, stem, keel, DECK, FCS, T } from './hullform.js';
import { patch } from '../core/shared.js';
export const topY = s => { const k = Math.min(1, Math.max(0, (s - 101.5) / 16.5)), e = 0.62 * k + 0.38 * k * k * (3 - 2 * k); return DECK + (FCS + 1.15 - DECK) * e + 0.9 * Math.max(0, (s - 122) / 28) ** 2; };
const S = []; for (let s = -150; s < -100; s += 2.5) S.push(s); for (let s = -100; s < 60; s += 8) S.push(s); for (let s = 60; s < 104; s += 3) S.push(s); for (let s = 104; s <= 120; s += 1) S.push(s);

// white markings: draught scales, bulb and thruster symbols, tug points. Atlas cells are painted once on a canvas.
function decals() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.strokeStyle = g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '600 26px "Arial Narrow",sans-serif'; for (let i = 0; i < 24; i++) { g.fillText(String(16 - Math.floor(i / 2)) + (i % 2 ? '' : 'M'), 48, 22 + i * 42); g.fillRect(84, 20 + i * 42, 16, 5); if (i % 2) g.clearRect(0, 0, 0, 0); }
  g.lineWidth = 13; g.save(); g.translate(128, 0); g.beginPath(); g.moveTo(40, 40); g.lineTo(150, 40); g.lineTo(150, 130); g.bezierCurveTo(210, 128, 236, 160, 222, 196); g.bezierCurveTo(205, 226, 120, 214, 40, 214); g.closePath(); g.stroke(); g.restore(); // bulb
  g.save(); g.translate(512, 128); g.beginPath(); g.arc(0, 0, 92, 0, 7); g.stroke(); g.beginPath(); g.ellipse(-34, -34, 44, 17, Math.PI / 4, 0, 7); g.ellipse(34, 34, 44, 17, Math.PI / 4, 0, 7); g.fill(); g.beginPath(); g.ellipse(34, -34, 44, 17, -Math.PI / 4, 0, 7); g.ellipse(-34, 34, 44, 17, -Math.PI / 4, 0, 7); g.fill(); g.restore(); // thruster
  g.save(); g.translate(768, 128); g.fillRect(-10, -80, 20, 160); g.beginPath(); g.moveTo(-40, 40); g.lineTo(0, 100); g.lineTo(40, 40); g.fill(); g.font = '700 46px "Arial Narrow",sans-serif'; g.fillText('TUG', 62, -50); g.restore(); // tug point
  g.save(); g.translate(300, 420); g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 80, 0, 7); g.moveTo(-120, 0); g.lineTo(120, 0); g.stroke(); g.restore(); // load line
  g.font = '700 118px "Arial Narrow","Liberation Sans Narrow",sans-serif'; g.fillText('DEAD RECKONING', 600, 620, 800); g.font = '700 84px "Arial Narrow",sans-serif'; g.fillText('ROTTERDAM', 600, 740, 520);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
export function makeHull(q) {
  const P = [], I = []; const rows = 60, bow = 40, nx = S.length + bow, TOP = FCS + 2.6;
  const pt = (i, j) => {
    let y = -T + (TOP + T) * (j / rows), s; const st = yy => { const t = (i - S.length + 1) / bow, e = 1 - (1 - t) ** 1.6; return 120 + (stem(yy) - 120) * e; };
    s = i < S.length ? S[i] : st(y); y = Math.min(topY(s), Math.max(keel(s), y)); if (i >= S.length) { s = st(y); if (i === nx - 1) return [0, y, -s]; } return [hb(s, y), y, -s];
  };
  for (const side of [1, -1]) {
    const o = P.length / 3; for (let i = 0; i < nx; i++) for (let j = 0; j <= rows; j++) { const p = pt(i, j); P.push(p[0] * side, p[1], p[2]); }
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < rows; j++) { const a = o + i * (rows + 1) + j, b = a + rows + 1; if (side > 0) I.push(a, b, b + 1, a, b + 1, a + 1); else I.push(a, b + 1, b, a, a + 1, b + 1); }
  }
  const o = P.length / 3; for (let j = 0; j <= rows; j++) { const p = pt(0, j); P.push(p[0], p[1], p[2], -p[0], p[1], p[2]); } for (let j = 0; j < rows; j++) { const a = o + j * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  // bulbous bow: swept ellipse sections that melt into the forefoot
  const NB = 26, MB = 30, ob = P.length / 3; for (let i = 0; i <= NB; i++) { const t = i / NB, s = 118 + 33.5 * t; const u = Math.max(0, (s - 134) / 17.5); const k = Math.sqrt(Math.max(0, 1 - Math.pow(u, 3.1))); const gr = Math.min(1, Math.max(0, (s - 118) / 16)); const ry = 5.1 * k * (0.5 + 0.5 * gr), rx = 4.35 * k * (0.35 + 0.65 * gr), cy = -3.1 + 1.5 * u * u - 2 * (1 - gr); for (let j = 0; j <= MB; j++) { const a = (j / MB) * Math.PI * 2; const sy = Math.sin(a); P.push(Math.cos(a) * rx * (1 - 0.12 * sy), cy + sy * ry * (sy > 0 ? 1 : 0.95), -s); } }
  for (let i = 0; i < NB; i++) for (let j = 0; j < MB; j++) { const a = ob + i * (MB + 1) + j, b = a + MB + 1; I.push(a, b + 1, b, a, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const mat = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), { key: 'hull', uniforms: { uDecal: { value: decals() } },
    pars: `uniform sampler2D uDecal; uniform mat4 uShipInv; vec3 hN; vec3 hTint; float hgtH; vec2 hU; float hE; float dent(vec2 p){ return texture(uNoise,vec2(p.x*.019,p.y*.043)).r*.045+texture(uNoise,vec2(p.x*.071+.2,p.y*.11)).r*.018+.0016*cos(p.x*6.28318/3.1); }
     float box2(vec2 p,vec2 b,float r){ vec2 d=abs(p)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
     float dec(vec2 p, vec4 r, vec4 uv, float flip){ vec2 q=(p-r.xy)/r.zw; vec2 fw=fwidth(p)/r.zw; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) return 0.; if(flip<0.) q.x=1.-q.x; return texture(uDecal,vec2(mix(uv.x,uv.z,q.x),1.-mix(uv.w,uv.y,q.y))).r; }`,
    color: `
    vec3 q=vLP; float s=-q.z; float sd=sign(q.x); vec3 an=normalize(vLN); bool inner=!gl_FrontFacing; 
    vec3 navy=vec3(.0092,.0128,.0172), red=vec3(.225,.056,.042); vec4 g1=tri(uGrunge,q,an,.043), g2=tri(uGrunge,q,an,.29), g3=tri(uGrunge,q,an,1.3); float u=s+q.x*.3; float us=s+.55*(13.-q.y)*smoothstep(100.,114.,s); /* runs follow the flare, so they read as plumb */
    float st=texture(uNoise,vec2(us*.045,q.y*.012)).a, st2=texture(uNoise,vec2(us*.21+.3,q.y*.03)).a, st3=texture(uNoise,vec2(us*.9+.3,q.y*.06)).a, bl=texture(uNoise,vec2(u*.011,q.y*.02+.4)).r;
    float wl=3.1+(g2.b-.5)*.05; float isRed=smoothstep(wl+.04,wl-.04,q.y);
    // plating: seams every 2.9 m high, 11.6 m long, staggered
    float pr=floor((q.y+11.5)/2.9); vec2 pl=vec2(fract(u/11.6+pr*.37)*11.6,fract((q.y+11.5)/2.9)*2.9); vec2 fp=fwidth(vec2(u,q.y))+1e-4; float sm=min(min(pl.x,11.6-pl.x)/max(fp.x,.018),min(pl.y,2.9-pl.y)/max(fp.y,.018)); float seam=(1.-smoothstep(.0,1.3,sm))*clamp(.03/max(fp.x,fp.y),.12,1.); vec2 pid=floor(vec2(u/11.6+pr*.37,pr)); float pt=fract(sin(dot(pid,vec2(12.98,78.23)))*43758.5);
    navy*=.84+.32*pt; navy=mix(navy,navy*vec3(1.35,1.38,1.40)+.002,smoothstep(.40,.85,bl)*.35); navy=mix(navy,navy+vec3(.010,.013,.016),smoothstep(.62,.95,st*.45+st3*.5)*.22);
    red*=.80+.30*pt; red=mix(red,vec3(.23,.062,.046),smoothstep(.45,.85,bl)*.5); red=mix(red,vec3(.38,.13,.095),smoothstep(.55,.9,st3)*.30);
    red=mix(red,vec3(.42,.046,.026),smoothstep(126.,136.,s)*.8); vec3 c=mix(navy,red,isRed); c*=.80+.40*g1.b*.6+.40*g2.b*.4; c*=1.-.50*seam;
    // rust: weeping from the deck edge and seams, scars at the bow, tide line
    float top=smoothstep(3.,13.,q.y); float ru=smoothstep(.80,1.0,st3*.62+st2*.22+g2.r*.26)*(.15+.60*top); ru=max(ru,smoothstep(.90,1.0,g1.r*.5+g2.r*.6)*.45); ru*=1.-.75*smoothstep(.06,.30,fp.x);
    // thin runs below the scuppers and freeing ports: one dark-edged streak each, tapering with length
    if(s>-149.2){ float cw=8.7; float ci=floor(us/cw), rr=fract(sin(ci*91.7+sd*13.1)*4375.5), r2=fract(rr*57.3); float x0=(.2+.6*rr)*cw; float yt=s>104.?mix(12.9,17.6,smoothstep(104.,114.,s)):12.4; float ln=1.6+8.5*r2*r2; float t=clamp((yt-q.y)/ln,0.,1.); float w=mix(.17,.05,t)+max(fp.x,.0)*.6; float dx=abs(fract(us/cw)*cw-x0+(st-.5)*.12*t); float k=smoothstep(w,w*.25,dx)*step(q.y,yt)*(1.-t)*(.45+.55*g3.b)*(s>104.?step(.62,r2):1.); ru=max(ru,k*smoothstep(.15,.5,rr+.25)*.95); c*=1.-.25*(s>104.?0.:1.)*smoothstep(.45,.0,dx)*step(q.y,yt)*(1.-t); }
    ru=max(ru,smoothstep(.66,.92,st3*.6+g2.r*.45)*smoothstep(.55,.0,abs(q.y-3.3))*.5); ru=max(ru,seam*smoothstep(.5,.8,g2.r+st2*.3)*.7);
    // chafe and rust under the anchors and along the shoulder
    vec2 ap=vec2(s-131.5,q.y-9.); ru=max(ru,smoothstep(3.,.2,abs(ap.x-(9.-q.y)*.10))*smoothstep(1.,-1.,ap.y)*smoothstep(-8.,-1.,ap.y)*smoothstep(.22,.58,st3*.5+g2.r*.5)); 
    vec3 rc=mix(vec3(.20,.080,.030),vec3(.10,.042,.022),g3.b); c=mix(c,rc,clamp(ru,0.,1.)*.80);
    // slime and salt
    float wetL=smoothstep(1.6+(st2-.5)*1.6,.2,q.y); c=mix(c,c*vec3(.55,.62,.55)+vec3(.0,.006,.003),wetL*.55); c+=vec3(.022)*smoothstep(.70,.95,st3)*smoothstep(7.,3.,q.y)*smoothstep(2.,3.2,q.y)*.6;
    // markings
    vec2 p2=vec2(s,q.y); float mk=0.; if(abs(q.x)>.4){ mk=max(mk,dec(p2,vec4(134.0,-8.,1.9,16.5),vec4(.03,.0,.115,1.),sd)); mk=max(mk,dec(p2,vec4(112.,-8.,1.9,16.5),vec4(.03,.0,.115,1.),sd)); mk=max(mk,dec(p2,vec4(-138.,-8.,1.5,13.),vec4(.03,.0,.115,1.),sd)); mk=max(mk,dec(p2,vec4(-1.,-6.,1.5,13.),vec4(.03,.0,.115,1.),sd));
      mk=max(mk,dec(p2,vec4(125.4,7.0,2.7,2.4),vec4(.125,.0,.375,.25),-sd)); mk=max(mk,dec(p2,vec4(117.4,7.3,2.4,2.4),vec4(.39,.0,.61,.25),sd)); for(int i=0;i<4;i++) mk=max(mk,dec(p2,vec4(82.-float(i)*52.,5.2,1.5,2.3),vec4(.68,.0,.86,.25),sd)); }
    if(s<-149.){ mk=max(mk,dec(vec2(q.x,q.y),vec4(-8.4,4.6,16.8,3.7),vec4(.17,.52,1.,.78),1.)); mk=max(mk,dec(vec2(q.x,q.y),vec4(-.55,-8.6,1.1,13.),vec4(.03,.0,.115,1.),1.)); float ts=texture(uNoise,vec2(q.x*.42,q.y*.022)).a, ts2=texture(uNoise,vec2(q.x*1.3+.4,q.y*.05)).a; float ox=abs(q.x-floor(q.x/6.6+.5)*6.6); float bel=step(abs(q.x),15.6)*smoothstep(2.6,1.8,ox)*smoothstep(9.45,9.2,q.y); c=mix(c,vec3(.085,.098,.108),bel*smoothstep(.50,.80,ts*.6+ts2*.4)*smoothstep(4.5,9.3,q.y)*.55); c=mix(c,vec3(.17,.066,.026),bel*smoothstep(.52,.74,ts2*.7+ts*.3)*smoothstep(2.2,8.4,q.y)*.95); }
    { float bt=smoothstep(4.6,3.2,q.y)*smoothstep(1.2,2.6,q.y); float sc=smoothstep(.52,.82,texture(uNoise,vec2(u*.021,q.y*.9)).g*.6+g2.g*.45)*bt; c=mix(c,vec3(.27,.17,.145),sc*.16); float fm=smoothstep(.60,.80,texture(uNoise,vec2(u*.05+.7,q.y*.018)).a)*smoothstep(3.2,5.,q.y)*smoothstep(10.5,7.,q.y); c*=1.-.10*fm; c=mix(c,vec3(.085,.09,.092),smoothstep(.6,.85,g2.g*.6+g3.g*.4)*fm*.08); }
    float worn=smoothstep(.15,.55,g2.r*.5+g3.b*.6); c=mix(c,vec3(.62,.62,.58),mk*(.72+.28*worn)*(1.-ru*.5));
    // mooring deck openings in the stern: deep recesses with a lit interior and rails
    vec2 op=vec2(0.); float hole=1e3; if(s<-149.4){ for(int i=-2;i<=2;i++) hole=min(hole,box2(vec2(q.x-float(i)*6.6,q.y-10.35),vec2(i==0?1.9:2.35,1.0),.35)); op=vec2(q.x,q.y-9.35); } else if(s<-134.&&abs(q.x)>8.){ for(int i=0;i<3;i++) hole=min(hole,box2(vec2(s+137.6+float(i)*4.1,q.y-10.35),vec2(1.35,1.0),.35)); op=vec2(s,q.y-9.35); }
    if(hole<.12){ float in_=smoothstep(.02,-.02,hole); float oy=op.y, cx=s<-149.4?(q.x-floor(q.x/6.6+.5)*6.6):op.x-floor(op.x/4.1+.5)*4.1; vec3 rec=mix(vec3(.10,.040,.026),vec3(.028,.022,.018),smoothstep(.2,1.7,oy))*(.6+.6*g2.b);
      float wh=smoothstep(.02,-.04,box2(vec2(cx-.55,oy-.42),vec2(.62,.42),.18)); rec=mix(rec,vec3(.05,.03,.024),wh); float gl=exp(-length(vec2(cx+.5,(oy-1.75)*1.25))*1.15); float lampS=smoothstep(.13+fp.y,.05,length(vec2(cx+.5,oy-1.72)));
      float aw=fp.y*.7; float rl=step(oy,1.06)*max(max(smoothstep(.055+aw,.03,abs(oy-1.0)),smoothstep(.04+aw,.02,abs(oy-.55))),smoothstep(.045+aw,.02,abs(fract(op.x/1.1)-.5)*1.1)); rec=mix(rec,vec3(.62,.62,.59),rl*.9); totalEmissiveRadiance+=in_*(1.-rl*.7)*(vec3(1.,.56,.22)*gl*(.55-.35*wh)+vec3(1.,.82,.52)*lampS*7.)*(1.+3.*uNight);
      c=mix(mix(c,vec3(.02,.022,.026),smoothstep(.12,.04,hole)),rec,in_); sunK*=1.-in_*(1.-rl*.8); occl*=mix(1.,mix(.35,.8,rl),in_); }
    // chocks at the bow
    if(q.y>9.&&s>108.&&!inner){ float h2=1e3, rd=1e3; for(int i=0;i<7;i++){ float cs=110.5+float(i)*5.4+(i>3?-1.2:0.); float hs=fract(sin(float(i)*37.7+sd*5.3)*437.5), h3=fract(hs*17.31); if(hs>.42){ float ln=1.8+7.*h3, tt=clamp((18.4-q.y)/ln,0.,1.); rd=min(rd,abs(us+.55*5.4-cs-(hs-.7)*1.6)/mix(.62,.20,tt)+tt*.55); } h2=min(h2,box2(vec2(s-cs,q.y-18.75-smoothstep(130.,150.,s)*.7),vec2(.75,.42),.2)); } c=mix(c,rc,smoothstep(1.,.25,rd)*step(q.y,18.6)*smoothstep(.30,.60,st3*.55+g2.r*.45)*.75); c=mix(c,vec3(.16,.055,.03)*(.6+.6*g2.b),smoothstep(.22,.16,h2)); c=mix(c,vec3(.012),smoothstep(.02,-.02,h2)); }
    if(inner){ c=vec3(.165,.062,.050)*(.7+.5*g2.b); c=mix(c,rc,smoothstep(.75,1.,g1.r*.6+g2.r*.5)*.7); }
    roughnessFactor=mix(.33,.34,isRed)+(g2.b-.5)*.02+(bl-.5)*.02+ru*.10-wetL*.20; roughnessFactor=clamp(mix(roughnessFactor,.22,uWet*.5),.12,.95); metalnessFactor=0.; diffuseColor.rgb=c;
    // plate distortion between frames
    hgtH=inner?0.:1.; hTint=inner?vec3(1.):mix(vec3(.50,.58,.70),vec3(1.,.50,.40),isRed); hU=vec2(u,q.y); hE=max(.35,length(fp)*1.5);`,
    light: `reflectedLight.directSpecular*=hTint; radiance*=hTint;`,
    normal: `if(hgtH>.5){ float h0=dent(hU); vec2 gr=vec2(dent(hU+vec2(hE,0.))-h0,dent(hU+vec2(0.,hE))-h0)/hE; mat3 R=mat3(viewMatrix)*transpose(mat3(uShipInv)); normal=normalize(normal-R*vec3(0.,gr.y,-gr.x)*.42); }`,
  });
  const m = new THREE.Mesh(g, mat); m.layers.enable(2); if (q.reflect) m.layers.enable(3); return m;
}
