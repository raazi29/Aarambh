// Container stacks: one instanced box, everything else (corrugation, doors, castings, rust, liveries) is resolved in the shader.
import * as THREE from 'three';
import { patch } from '../core/shared.js';
import { rng } from '../core/gp.js';
export const CL = 12.19, CH_ = 2.591, CW = 2.438, ROW = 2.52, TIER = 2.605, BASE = 15.9;
// fictional shipping lines
const NAMES = ['NORDLINE', 'OCEANIS', 'KESTREL', 'TRANSVARA', 'BALTIK', 'HALYARD', 'MERIDIA', 'SOLANO', 'VANTAR', 'CORMORANT', 'TIDEWAY', 'AURELIA', 'POLARIS SEA', 'EASTMARK', 'GANNET', 'LODESTAR'];
let atlas;
export function logoAtlas() {
  if (atlas) return atlas; const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.strokeStyle = '#fff';
  NAMES.forEach((n, i) => { // 16 cells 512x96 (2 columns, 8 rows)
    const x = (i % 2) * 512, y = Math.floor(i / 2) * 96; g.save(); g.beginPath(); g.rect(x + 2, y + 2, 508, 92); g.clip(); const st = i % 4; g.font = `${st === 1 ? 'italic ' : ''}${st === 2 ? 900 : 700} ${n.length > 9 ? 58 : 70}px ${st === 3 ? 'Georgia,serif' : 'Arial,Helvetica,sans-serif'}`; let tx = x + 18;
    if (i % 3 === 0) { g.lineWidth = 9; g.beginPath(); g.arc(x + 46, y + 48, 28, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x + 24, y + 58); g.quadraticCurveTo(x + 46, y + 32, x + 68, y + 58); g.stroke(); tx = x + 92; } else if (i % 3 === 1 && n.length < 9) { g.beginPath(); g.moveTo(x + 14, y + 74); g.lineTo(x + 44, y + 20); g.lineTo(x + 74, y + 74); g.lineTo(x + 58, y + 74); g.lineTo(x + 44, y + 48); g.lineTo(x + 30, y + 74); g.fill(); tx = x + 90; }
    g.fillText(n, tx, y + 51, 500 - (tx - x)); g.restore();
  });
  // ids and data plates: 8 cells 256x64 at y=768
  const r = rng(5); g.font = '600 30px "Arial Narrow",Arial,sans-serif'; for (let i = 0; i < 16; i++) { const x = (i % 4) * 256, y = 776 + Math.floor(i / 4) * 62; const L = () => String.fromCharCode(65 + Math.floor(r() * 26)); g.fillText(`${L()}${L()}${L()}U ${100000 + Math.floor(r() * 899999)} ${Math.floor(r() * 10)}`, x + 6, y + 16, 244); g.fillText('45G1', x + 6, y + 46); }
  // door hardware sheet, 256x272 at the lower right is drawn analytically instead
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; return (atlas = t);
}
// weathered liveries: [colour, weight]
const PAL = [[[0.23, 0.054, 0.034], 21], [[0.27, 0.080, 0.040], 17], [[0.15, 0.040, 0.027], 11], [[0.020, 0.052, 0.100], 11], [[0.045, 0.115, 0.180], 12], [[0.33, 0.315, 0.28], 9], [[0.19, 0.22, 0.23], 9], [[0.33, 0.128, 0.050], 6], [[0.30, 0.20, 0.08], 2], [[0.045, 0.155, 0.17], 5], [[0.10, 0.20, 0.24], 6], [[0.042, 0.105, 0.068], 4]];
for (const p of PAL) { const l = p[0][0] * 0.3 + p[0][1] * 0.6 + p[0][2] * 0.1; p[2] = p[0].map(v => (v + (l - v) * 0.2) * 0.86); } // sun-faded, matt
const TOT = PAL.reduce((a, p) => a + p[1], 0);
export function pickColor(r) { let k = r() * TOT; for (const p of PAL) { k -= p[1]; if (k <= 0) return p[2]; } return PAL[0][2]; }

export function containerMaterial(o = {}) {
  return patch(new THREE.MeshStandardMaterial(), { key: 'cont' + (o.key || ''), uniforms: { uLogo: { value: logoAtlas() } },
    vpars: `attribute vec3 iSize; attribute vec4 iCol; attribute vec4 iPar; attribute vec4 iDep; varying vec3 vCP; varying vec3 vCN; varying vec3 vCS; varying vec4 vCol; varying vec4 vPar; varying vec4 vDep;`,
    vert: `vCN=objectNormal; transformed*=iSize; vCP=transformed; vCS=iSize; vCol=iCol; vPar=iPar; vDep=iDep;`,
    pars: `uniform sampler2D uLogo; varying vec3 vCP; varying vec3 vCN; varying vec3 vCS; varying vec4 vCol; varying vec4 vPar; varying vec4 vDep; vec3 cBump; float cH;
     float trap(float x,float p,out float d){ float f=fract(x/p); float a=smoothstep(.06,.22,f), b=smoothstep(.56,.72,f); d=(f>.06&&f<.22?1.:0.)-(f>.56&&f<.72?1.:0.); return a-b; }
     float txt(vec2 p, vec4 r, vec4 uv){ vec2 q=(p-r.xy)/r.zw; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) return 0.; return textureGrad(uLogo,vec2(mix(uv.x,uv.z,q.x),1.-mix(uv.w,uv.y,q.y)),dFdx(p)/r.zw*(uv.zw-uv.xy),dFdy(p)/r.zw*(uv.zw-uv.xy)).r; }`,
    color: `
     vec3 hs=vCS*.5; vec3 q=vCP; vec3 n=vCN; vec3 col=vCol.rgb; float seed=vPar.x; float d=0.; cBump=vec3(0.); float edge; float relief=0.; float px=length(fwidth(q)); float frame=0.; float dk=1.; vec3 lp=q+seed*37.;
     if(abs(n.x)>.5){ // long side: deep trapezoidal corrugation between rails
       float ez=hs.z-abs(q.z), ey=min(q.y+hs.y,hs.y-q.y); frame=max(step(ez,.13),max(step(hs.y-q.y,.075),step(q.y+hs.y,.17))); float h=trap(q.z+seed,.278,d); float f=1.-smoothstep(.05,.14,px); if(frame<.5){ relief=1.; cBump.z=-d*.62*f; dk=mix(.90,mix(.76,1.04,h),f); } else dk=.93+.1*smoothstep(.0,.03,ey); edge=min(ez,ey);
       float sd=sign(n.x); vec2 p=vec2(-q.z*sd,q.y); 
       if(vPar.y>=0.&&hs.z>4.){ float id=floor(vPar.y+.5); float w=mix(4.6,7.4,fract(seed*7.3)); vec4 r=vec4(fract(seed*3.1)>.4?-hs.z+.7:-w*.5, .12, w, w*.1875); float m=txt(p,r,vec4(mod(id,2.)*.5,floor(id*.5)*.09375,mod(id,2.)*.5+.5,floor(id*.5)*.09375+.09375)); float lum=dot(col,vec3(.3,.6,.1)); vec3 ink=lum>.14?mix(vec3(.02,.03,.05),vec3(.02,.06,.16),step(.5,fract(seed*9.))):vec3(.55,.55,.52); col=mix(col,ink,m*(.86-.2*(1.-h)*relief)); }
       { float id=floor(fract(seed*13.7)*16.); vec4 r=vec4(hs.z-1.95,hs.y-.62,1.55,.36); float m=txt(p,r,vec4(mod(id,4.)*.25,.7578+floor(id*.25)*.0605,mod(id,4.)*.25+.25,.7578+floor(id*.25)*.0605+.0605)); col=mix(col,dot(col,vec3(.3,.6,.1))>.16?vec3(.03):vec3(.55),m*.7); }
     } else if(abs(n.y)>.5){ // roof
       float ez=hs.z-abs(q.z), ex=hs.x-abs(q.x); frame=max(step(ez,.16),step(ex,.07)); float h=trap(q.z+seed,.209,d); float f=1.-smoothstep(.04,.10,px); if(frame<.5){ relief=.6; cBump.z=-d*.30*f; dk=mix(.96,mix(.90,1.02,h),f); } edge=min(ez,ex);
       col=mix(col,vec3(dot(col,vec3(.33)))*1.05+.02,.03+.08*fract(seed*5.7)); // sun-bleached
     } else { // ends
       bool door=(n.z>0.)==(vPar.z>.5); float ex=hs.x-abs(q.x), ey=min(q.y+hs.y,hs.y-q.y); edge=min(ex,ey); frame=max(step(ex,.10),max(step(hs.y-q.y,.11),step(q.y+hs.y,.15)));
       if(door){ float ax=abs(q.x); float gap=smoothstep(.022,.010,ax)+smoothstep(.02,.008,abs(ex-.12)); float bar=0.; float db=0.; for(int i=0;i<2;i++){ float bx=i==0?.30:.80; float t=(ax-bx)/.024; if(abs(t)<1.){ bar=1.; db=t*sign(q.x); } } float br=0.; for(int i=0;i<4;i++){ float by=-hs.y+.35+float(i)*.62; br=max(br,step(abs(q.y-by),.035)*step(min(abs(ax-.30),abs(ax-.80)),.075)); } float hd=step(abs(q.y+.28),.022)*step(abs(ax-.55),.22)*step(.5,frame<.5?1.:0.); float pn=step(.5,fract((q.y+hs.y)/.52))*0.; float rb=smoothstep(.03,.0,abs(fract((q.y+hs.y-.2)/.58)-.5)*.58-.02);
          if(frame<.5){ dk=.90-.10*rb*(1.-bar)+pn; dk*=1.-.75*gap; if(bar>.5||br>.5||hd>.5){ col=mix(col,vec3(.30,.31,.31),.62); dk=1.; cBump.x=bar>.5?db*.8:0.; } else { dk*=1.-.25*smoothstep(.075,.03,min(abs(ax-.33),abs(ax-.83))); }
           { float id=floor(fract(seed*13.7)*16.); vec2 p=vec2(q.x*sign(n.z),q.y); vec4 r=vec4(.12,.55,1.0,.30); float m=txt(p,r,vec4(mod(id,4.)*.25,.7578+floor(id*.25)*.0605,mod(id,4.)*.25+.25,.7578+floor(id*.25)*.0605+.0605)); r=vec4(.36,.02,.42,.34); vec2 b=abs(p-vec2(.57,.22)); m=max(m,step(max(b.x-.17,b.y-.14),0.)*.55); m=max(m,step(abs(p.x+.55),.20)*step(abs(p.y-.72),.12)*.5); col=mix(col,dot(col,vec3(.3,.6,.1))>.16?vec3(.035):vec3(.50),m*.65*(1.-bar)); } } }
       else { float h=trap(q.x+seed,.25,d); float f=1.-smoothstep(.04,.12,px); if(frame<.5){ relief=1.; cBump.x=-d*.55*f; dk=mix(.90,mix(.78,1.03,h),f); } }
     }
     // corner castings
     vec3 cc=hs-abs(q); float cast_=step(max(cc.x,.0),.17)*step(cc.y,.125)*step(cc.z,.18); if(cast_>.5){ col*=.55; float hole=step(.05,abs(n.x)>.5?cc.z:cc.x)*step(abs(n.x)>.5?cc.z:cc.x,.12)*step(.03,cc.y)*step(cc.y,.09); col*=1.-hole*.9; }
     // weathering: streaks, grime, chalking, rust from seams and scrapes
     vec4 g1=tri(uGrunge,lp,n,.10), g2=tri(uGrunge,lp,n,.46), g3=tri(uGrunge,lp,n,1.7); vec2 sv=vec2((q.z+q.x)*.33+seed*3.,q.y*.10+seed); float st=texture(uNoise,sv).a; float st2=texture(uNoise,sv*vec2(2.9,1.7)).a; float up=abs(n.y);
     float wr=vPar.w; float lum=dot(col,vec3(.3,.6,.1)); col=mix(col,vec3(lum)*1.10+.006,.05+.22*g1.b*wr); { float dn=texture(uNoise,vec2((q.z+q.x)*.21+seed*5.,q.y*.27+seed)).r; col*=.90+.22*dn; cBump.z+=(dn-.5)*.0; float bt=smoothstep(.55,.0,q.y+hs.y)*(1.-up); col=mix(col,col*vec3(.62,.52,.44),bt*(.35+.5*wr)); float run=smoothstep(.62,.88,st*.55+st2*.5)*smoothstep(-.6*hs.y,hs.y,q.y)*(1.-up); col=mix(col,vec3(.22,.10,.05),run*.42*wr); if(up>.5){ float pd=smoothstep(.50,.78,g2.r*.55+dn*.5); col=mix(col,col*vec3(.70,.62,.55),pd*.55); col*=1.-.25*smoothstep(.35,.0,min(hs.z-abs(q.z),(hs.x-abs(q.x))*2.)); } } col*=.80+.34*g1.b+.10*(g2.b-.5); col*=1.-(1.-up)*.20*smoothstep(.45,.85,st)*(.4+wr); dk*=mix(mix(.30,.72,smoothstep(.08,.55,px)),1.,smoothstep(-.01,max(.075,min(px*1.1,.55)),edge)); col=mix(col,col*vec3(.72,.60,.50),(1.-up)*smoothstep(.6,.9,st2)*.55*wr);
     float ru=smoothstep(.12,.0,edge)*.34+g1.r*.42+g2.r*.44+(1.-up)*(st2-.5)*.22; ru=smoothstep(1.02-wr*.26,1.15-wr*.20,ru+frame*.08+(1.-dk)*.12); vec3 rc=mix(vec3(.21,.082,.034),vec3(.085,.036,.020),g3.b); col=mix(col,rc,ru*.86); float sc=smoothstep(.75,.95,g2.g)*step(.45,g1.g+wr*.3); col=mix(col,mix(rc,vec3(.3),.4),sc*.35);
     // occlusion from neighbouring stacks: iDep = depth below the neighbour's top on +x,-x,+z,-z (0 = open)
     float dep=n.x>.5?vDep.x:n.x<-.5?vDep.y:n.z>.5?vDep.z:n.z<-.5?vDep.w:-1.; float gp=abs(n.x)>.5?.20:2.1; if(dep>=0.){ float dd=max(0.,dep+hs.y-q.y); if(dep>.01) occl=mix(.03,1.,1./(1.+dd/gp*.9)); }
     occl*=1.-.45*smoothstep(.10,.0,q.y+hs.y)*(1.-up); diffuseColor.rgb=col*dk; roughnessFactor=mix(.50,.72,g2.b)+ru*.25; float wet=uWet*(.5+.5*up); roughnessFactor=mix(roughnessFactor,.36+.22*g2.b,wet*.7); diffuseColor.rgb*=1.-wet*(.24+.22*up); roughnessFactor=mix(roughnessFactor,max(roughnessFactor,.60),wet*up); metalnessFactor=0.; cH=(g2.a*.7+g1.a)*.018*relief;`,
    normal: `{ vec3 nn=normalize(vCN+ (abs(vCN.x)>.5?vec3(0.,0.,cBump.z):abs(vCN.y)>.5?vec3(0.,0.,cBump.z):vec3(cBump.x,0.,0.))); vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition); vec3 qx=dFdx(vCP), qy=dFdy(vCP); 
       // rebuild an object->view rotation from the position derivatives
       vec3 nv=normal; vec3 qn=normalize(vCN); float a=dot(qx,qx),b=dot(qx,qy),c=dot(qy,qy); float dt=max(a*c-b*b,1e-12); vec3 tn=nn-qn*dot(nn,qn); float ex=dot(tn,qx),ey=dot(tn,qy); vec3 tv=((c*ex-b*ey)*dpx+(a*ey-b*ex)*dpy)/dt; normal=normalize(nv*max(dot(nn,qn),.05)+tv);
       float fw=length(fwidth(vCP)); float hx=dFdx(cH), hy=dFdy(cH); vec3 r1=cross(dpy,normal), r2=cross(normal,dpx); float det=dot(dpx,r1); normal=normalize(abs(det)*normal-sign(det)*(hx*r1+hy*r2)*smoothstep(.2,.04,fw)); }`,
    ...o.patch });
}
// boxes: [x, yBottom, z, lengthM, color, logo, doorSide, wear, seed, dep[4]]
export function containerMesh(list, mat, q) {
  const g0 = new THREE.BoxGeometry(1, 1, 1); const g = new THREE.InstancedBufferGeometry(); g.index = g0.index; g.setAttribute('position', g0.attributes.position); g.setAttribute('normal', g0.attributes.normal); const n = list.length;
  const M = new THREE.InstancedMesh(g, mat, n), sz = new Float32Array(n * 3), co = new Float32Array(n * 4), pa = new Float32Array(n * 4), de = new Float32Array(n * 4), m = new THREE.Matrix4(); let r = 0; const c = new THREE.Vector3();
  list.forEach((b, i) => { m.makeRotationY(b.ry || 0); m.setPosition(b.x, b.y + CH_ / 2, b.z); M.setMatrixAt(i, m); sz.set([CW, CH_, b.len], i * 3); co.set([...b.col, 1], i * 4); pa.set([b.seed, b.logo, b.door, b.wear], i * 4); de.set(b.dep, i * 4); c.x += b.x / n; c.y += b.y / n; c.z += b.z / n; });
  list.forEach(b => { r = Math.max(r, Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z) + 8); }); g.setAttribute('iSize', new THREE.InstancedBufferAttribute(sz, 3)); g.setAttribute('iCol', new THREE.InstancedBufferAttribute(co, 4)); g.setAttribute('iPar', new THREE.InstancedBufferAttribute(pa, 4)); g.setAttribute('iDep', new THREE.InstancedBufferAttribute(de, 4));
  M.boundingSphere = new THREE.Sphere(c, r); M.layers.enable(2); if (q.reflect) M.layers.enable(3); return M;
}
// shadow pass uses MeshBasicMaterial without iSize, so give casters a scaled stand-in
export function shadowProxy(list) { const M = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ colorWrite: false }), list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(); list.forEach((b, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.ry || 0); m.compose(new THREE.Vector3(b.x, b.y + CH_ / 2, b.z), q, new THREE.Vector3(CW, CH_, b.len)); M.setMatrixAt(i, m); }); M.layers.set(2); return M; }

// ship stowage plan. Returns visible boxes plus the bay table used for collision and lashing bridges.
export const BAYS = []; for (let i = 0; i < 12; i++) BAYS.push({ s0: -59.4 + i * 14.6, fwd: true, i }); for (let i = 0; i < 4; i++) BAYS.push({ s0: -90.6 - CL - i * 14.6, fwd: false, i });
export function stow(hbf, seed = 11) {
  const r = rng(seed), out = []; const plan = [4, 5, 5, 6, 6, 6, 6, 6, 6, 6, 5, 4], aft = [6, 6, 6, 5];
  BAYS.forEach(b => {
    const nMax = Math.min(14, Math.floor((2 * (Math.min(hbf(b.s0 + CL, 13), hbf(b.s0, 13)) + 0.35)) / ROW)); b.n = b.fwd && b.i === 11 ? Math.min(nMax, 10) : nMax; /* the foremost bay leaves the forecastle stairs clear */ const base = b.fwd ? plan[b.i] : aft[b.i]; b.t = [];
    // stacks vary in blocks of a few rows, like real stowage
    let k = 0; while (k < b.n) { const w = 1 + Math.floor(r() * 5); const q = r(), v = b.fwd ? (q < 0.70 ? 0 : q < 0.93 ? -1 : -2) : q < 0.46 ? 0 : q < 0.80 ? -1 : -2; for (let j = 0; j < w && k < b.n; j++, k++) b.t.push(Math.max(1, base + v)); }
    b.x0 = (-(b.n - 1) / 2) * ROW; b.split = Array.from({ length: b.n }, () => r() < 0.2);
  });
  const sorted = BAYS.slice().sort((a, b) => a.s0 - b.s0); const topAt = (b, x) => { if (!b) return 0; const k = Math.round((x - b.x0) / ROW); return k < 0 || k >= b.n ? 0 : b.t[k]; };
  sorted.forEach((b, bi) => {
    const nf = sorted[bi + 1] && sorted[bi + 1].s0 - b.s0 < 16 ? sorted[bi + 1] : null, na = sorted[bi - 1] && b.s0 - sorted[bi - 1].s0 < 16 ? sorted[bi - 1] : null;
    const line = pickColor(r);
    for (let k = 0; k < b.n; k++) { const x = b.x0 + k * ROW, T = b.t[k]; const tl = k > 0 ? b.t[k - 1] : 0, tr = k < b.n - 1 ? b.t[k + 1] : 0, tf = topAt(nf, x), ta = topAt(na, x);
      for (let t = 0; t < T; t++) {
        const dp = h => (h > t ? (h - t - 1) * TIER + 0.02 : 0); const vis = t === T - 1 || tl <= t || tr <= t || t >= T - 3 || !nf || !na || tf <= t + 1 || ta <= t + 1; if (!vis && !b.split[k]) continue;
        const parts = b.split[k] ? [[b.s0 + 3.03, 6.058], [b.s0 + CL - 3.03, 6.058]] : [[b.s0 + CL / 2, CL]];
        for (const [sc, len] of parts) { const c = r() < 0.16 ? line : pickColor(r); const v = 0.76 + r() * 0.42; out.push({ x, y: BASE + t * TIER, z: -sc, len, col: c.map(q => q * v), logo: r() < 0.58 ? Math.floor(r() * 16) : -1, door: r() < 0.5 ? 1 : 0, wear: 0.25 + r() * r() * 0.95, seed: r(), dep: [dp(tr), dp(tl), dp(ta), dp(tf)] }); }
      } }
  });
  return out;
}
