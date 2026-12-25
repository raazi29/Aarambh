// Mesh builder: accumulates primitives into one merged geometry with per-vertex colour and material parameters.
import * as THREE from 'three';
import { patch } from './shared.js';

// roughness, metalness, rust amount, emissive strength
export const MAT = {
  paint: [0.52, 0, 0.35, 0], clean: [0.45, 0, 0.12, 0], white: [0.5, 0, 0.42, 0], deck: [0.82, 0, 0.55, 0], steel: [0.42, 0.75, 0.35, 0], rusty: [0.8, 0.25, 1.0, 0], galv: [0.45, 0.7, 0.15, 0], rubber: [0.88, 0, 0.0, 0],
  black: [0.55, 0, 0.1, 0], plastic: [0.42, 0, 0, 0], concrete: [0.93, 0, 0.12, 0], stone: [0.95, 0, 0.0, 0], brass: [0.28, 0.95, 0.12, 0], chrome: [0.12, 1, 0, 0], glass: [0.08, 0.0, 0, 0], lamp: [0.5, 0, 0, 1], cloth: [0.95, 0, 0, 0], leather: [0.6, 0, 0, 0],
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color(), _nm = new THREE.Matrix3();
const cache = new Map(); const geo = (k, f) => { let g = cache.get(k); if (!g) { g = f(); cache.set(k, g); } return g; };

export class Builder {
  constructor(cap = 4096) { this.cap = cap; this.nv = 0; this.ni = 0; this.P = new Float32Array(cap * 3); this.N = new Int8Array(cap * 4); this.C = new Float32Array(cap * 3); this.M = new Float32Array(cap * 4); this.I = new Uint32Array(cap * 2); this.stack = [new THREE.Matrix4()]; this.boxes = []; this.solid = false; }
  get mx() { return this.stack[this.stack.length - 1]; }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) { _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')); const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, typeof s === 'number' ? new THREE.Vector3(s, s, s) : s); this.stack.push(this.mx.clone().multiply(m)); return this; }
  pop() { this.stack.pop(); return this; }
  grow(v, i) {
    if (this.nv + v > this.cap) { while (this.nv + v > this.cap) this.cap *= 2; const g = (a, n, T) => { const b = new T(this.cap * n); b.set(a); return b; }; this.P = g(this.P, 3, Float32Array); this.N = g(this.N, 4, Int8Array); this.C = g(this.C, 3, Float32Array); this.M = g(this.M, 4, Float32Array); }
    if (this.ni + i > this.I.length) { let n = this.I.length; while (this.ni + i > n) n *= 2; const b = new Uint32Array(n); b.set(this.I); this.I = b; }
  }
  geo(g, mat, color, local) {
    const m = local ? _m.multiplyMatrices(this.mx, local) : _m.copy(this.mx); _nm.getNormalMatrix(m); const p = g.attributes.position, n = g.attributes.normal, idx = g.index; const flip = m.determinant() < 0; const v0 = this.nv; this.grow(p.count, idx ? idx.count : p.count);
    const M = Array.isArray(mat) ? mat : MAT[mat]; if (!M) throw new Error('mat ' + mat); _c.set(color); const gc = g.attributes.color;
    for (let i = 0; i < p.count; i++) { const o = this.nv++; _v.fromBufferAttribute(p, i).applyMatrix4(m); this.P[o * 3] = _v.x; this.P[o * 3 + 1] = _v.y; this.P[o * 3 + 2] = _v.z; _n.fromBufferAttribute(n, i).applyMatrix3(_nm).normalize(); this.N[o * 4] = _n.x * 127; this.N[o * 4 + 1] = _n.y * 127; this.N[o * 4 + 2] = _n.z * 127; this.C[o * 3] = _c.r * (gc ? gc.getX(i) : 1); this.C[o * 3 + 1] = _c.g * (gc ? gc.getY(i) : 1); this.C[o * 3 + 2] = _c.b * (gc ? gc.getZ(i) : 1); this.M.set(M, o * 4); }
    const cnt = idx ? idx.count : p.count; for (let i = 0; i < cnt; i += 3) { const a = idx ? idx.getX(i) : i, b = idx ? idx.getX(i + 1) : i + 1, c = idx ? idx.getX(i + 2) : i + 2; this.I[this.ni++] = v0 + a; this.I[this.ni++] = v0 + (flip ? c : b); this.I[this.ni++] = v0 + (flip ? b : c); }
    return this;
  }
  tr(x, y, z, rx, ry, rz, sx, sy, sz) { _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0, 'YXZ')); return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q, new THREE.Vector3(sx, sy, sz)); }
  // centre + size; o: {ry,rx,rz,bev,solid}
  box(x, y, z, sx, sy, sz, mat, color, o = {}) {
    if (o.bev) { const b = o.bev, k = `bb${sx.toFixed(2)},${sy.toFixed(2)},${sz.toFixed(2)},${b}`; this.geo(geo(k, () => bevBox(sx, sy, sz, b)), mat, color, this.tr(x, y, z, o.rx, o.ry, o.rz, 1, 1, 1)); }
    else this.geo(geo('box', () => new THREE.BoxGeometry(1, 1, 1)), mat, color, this.tr(x, y, z, o.rx, o.ry, o.rz, sx, sy, sz));
    if (o.solid || (this.solid && o.solid !== false)) this.collide(x, y, z, sx, sy, sz, o.ry || 0); return this;
  }
  collide(x, y, z, sx, sy, sz) { const b = new THREE.Box3(new THREE.Vector3(x - sx / 2, y - sy / 2, z - sz / 2), new THREE.Vector3(x + sx / 2, y + sy / 2, z + sz / 2)).applyMatrix4(this.mx); this.boxes.push([b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]); }
  // box from min/max corners
  bb(x0, y0, z0, x1, y1, z1, mat, color, o) { return this.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, mat, color, o); }
  cyl(x, y, z, rt, rb, h, seg, mat, color, o = {}) { const k = `cy${(rt / rb).toFixed(3)},${seg},${o.open ? 1 : 0}`; const big = Math.max(rt, rb); void big; this.geo(geo(k, () => new THREE.CylinderGeometry(rt / rb, 1, 1, seg, 1, !!o.open)), mat, color, this.tr(x, y, z, o.rx, o.ry, o.rz, rb * (o.sx || 1), h, rb * (o.sz || 1))); if (o.solid || (this.solid && o.solid !== false)) this.collide(x, y, z, rb * 2, h, rb * 2); return this; }
  sph(x, y, z, r, mat, color, o = {}) { const k = `sp${o.seg || 14},${o.half ? 1 : 0}`; this.geo(geo(k, () => new THREE.SphereGeometry(1, o.seg || 14, (o.seg || 14) * 0.6 | 0, 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI)), mat, color, this.tr(x, y, z, o.rx, o.ry, o.rz, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 1))); return this; }
  torus(x, y, z, R, r, mat, color, o = {}) { this.geo(geo(`to${(r / R).toFixed(3)},${o.seg || 24},${o.arc || 0},${o.ts || 8}`, () => new THREE.TorusGeometry(1, r / R, o.ts || 8, o.seg || 24, o.arc || Math.PI * 2)), mat, color, this.tr(x, y, z, o.rx, o.ry, o.rz, R, R, R)); return this; }
  // beam between two points: round (seg) or square when seg = 0
  bar(ax, ay, az, bx, by, bz, r, mat, color, seg = 5, r2) {
    const d = new THREE.Vector3(bx - ax, by - ay, bz - az), l = d.length(); if (l < 1e-5) return this; const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l)); if (!seg && Math.abs(d.y) < 0.999) { const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), d, new THREE.Vector3(0, 1, 0)); q.setFromRotationMatrix(m).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0))); }
    const m = new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), q, seg ? new THREE.Vector3(r, l, r) : new THREE.Vector3(r * 2, l, (r2 || r) * 2));
    return this.geo(seg ? geo('bar' + seg, () => new THREE.CylinderGeometry(1, 1, 1, seg, 1, seg < 7)) : geo('box', () => new THREE.BoxGeometry(1, 1, 1)), mat, color, m);
  }
  path(pts, r, mat, color, seg = 5) { for (let i = 1; i < pts.length; i++) this.bar(...pts[i - 1], ...pts[i], r, mat, color, seg); return this; }
  // railing along points: top rail, mid rails, stanchions; collider wall
  rail(pts, o = {}) {
    const h = o.h || 1.08, c = o.color || 0xe6e8e6, r = o.r || 0.024, mat = o.mat || 'white', n = o.bars || 3, sp = o.sp || 1.5;
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (l < 0.05) continue; for (let k = 1; k <= n; k++) { const y = (h * k) / n; this.bar(a[0], a[1] + y, a[2], b[0], b[1] + y, b[2], k === n ? r * 1.25 : r * 0.8, mat, c, 5); } const m = Math.max(1, Math.round(l / sp)); for (let j = 0; j <= m; j++) { if (j === m && i < pts.length - 1) continue; const t = j / m, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, z = a[2] + (b[2] - a[2]) * t; this.bar(x, y, z, x, y + h, z, r, mat, c, 5); }
      if (o.solid !== false) { const flat = Math.abs(b[1] - a[1]) < 0.2; if (flat) { const steps = Math.abs(b[0] - a[0]) > 0.3 && Math.abs(b[2] - a[2]) > 0.3 ? Math.ceil(l / 0.8) : 1; for (let s = 0; s < steps; s++) { const t0 = s / steps, t1 = (s + 1) / steps; const x0 = a[0] + (b[0] - a[0]) * t0, x1 = a[0] + (b[0] - a[0]) * t1, z0 = a[2] + (b[2] - a[2]) * t0, z1 = a[2] + (b[2] - a[2]) * t1; this.collide((x0 + x1) / 2, a[1] + h / 2, (z0 + z1) / 2, Math.abs(x1 - x0) + 0.06, h, Math.abs(z1 - z0) + 0.06); } } } } return this;
  }
  // straight stair from (x0,y0,z0) up to (x1,y1,z1), width w; registers a ramp for walking
  stair(x0, y0, z0, x1, y1, z1, w, o = {}) {
    const c = o.color || 0x6d7478, dx = x1 - x0, dz = z1 - z0, H = y1 - y0, R = Math.hypot(dx, dz), n = Math.max(2, Math.round(H / 0.22)); const ax = dx / R, az = dz / R, px = -az * w / 2, pz = ax * w / 2;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; const along = Math.abs(ax) > Math.abs(az); this.box(x0 + dx * t, y0 + (H * (i + 1)) / n - 0.02, z0 + dz * t, along ? R / n + 0.02 : w, 0.035, along ? w : R / n + 0.02, o.mat || 'galv', c, { solid: false }); }
    for (const s of [-1, 1]) { this.bar(x0 + px * s, y0 + 0.02, z0 + pz * s, x1 + px * s, y1 - 0.02, z1 + pz * s, 0.03, o.smat || 'white', o.scolor || 0xdfe2e0, 0, 0.12); if (o.rails !== false) { this.bar(x0 + px * s, y0 + 1.0, z0 + pz * s, x1 + px * s, y1 + 1.0, z1 + pz * s, 0.026, 'white', o.scolor || 0xdfe2e0, 5); this.bar(x0 + px * s, y0 + 0.55, z0 + pz * s, x1 + px * s, y1 + 0.55, z1 + pz * s, 0.018, 'white', o.scolor || 0xdfe2e0, 5); for (let i = 0; i <= 3; i++) { const t = i / 3; this.bar(x0 + dx * t + px * s, y0 + H * t, z0 + dz * t + pz * s, x0 + dx * t + px * s, y0 + H * t + 1.0, z0 + dz * t + pz * s, 0.022, 'white', o.scolor || 0xdfe2e0, 5); } } }
    const a = new THREE.Vector3(x0, y0, z0).applyMatrix4(this.mx), b = new THREE.Vector3(x1, y1, z1).applyMatrix4(this.mx); (this.ramps || (this.ramps = [])).push([a.x, a.y, a.z, b.x, b.y, b.z, w]); return this;
  }
  // extrude a polygon (xz plane, CCW from above) between y0,y1
  prism(poly, y0, y1, mat, color, o = {}) { const sh = new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], -p[1]))); const g = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); this.geo(f, mat, color); void o; return this; }
  tri(a, b, c, mat, color) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...a, ...b, ...c]), 3)); g.computeVertexNormals(); return this.geo(g, mat, color); }
  quad(a, b, c, d, mat, color) { this.tri(a, b, c, mat, color); return this.tri(a, c, d, mat, color); }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, this.nv * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, this.nv * 4), 4, true)); const c8 = new Uint8Array(this.nv * 4); for (let i = 0; i < this.nv; i++) { for (let k = 0; k < 3; k++) c8[i * 4 + k] = Math.min(255, Math.sqrt(Math.max(0, this.C[i * 3 + k])) * 255); } g.setAttribute('aCol', new THREE.BufferAttribute(c8, 4, true)); const m8 = new Uint8Array(this.nv * 4); for (let i = 0; i < this.nv * 4; i++) m8[i] = Math.min(255, this.M[i] * 255); g.setAttribute('aMat', new THREE.BufferAttribute(m8, 4, true));
    g.setIndex(new THREE.BufferAttribute(this.nv < 65536 ? new Uint16Array(this.I.subarray(0, this.ni)) : this.I.slice(0, this.ni), 1)); g.computeBoundingSphere(); this.P = this.N = this.C = this.M = this.I = null; return g;
  }
}
function bevBox(sx, sy, sz, b) { // chamfered box, catches highlights along edges
  const hx = sx / 2, hy = sy / 2, hz = sz / 2; b = Math.min(b, hx * 0.95, hy * 0.95, hz * 0.95); const P = [], q = (a, c, d, e) => P.push(...a, ...c, ...d, ...a, ...d, ...e); const X = hx - b, Y = hy - b, Z = hz - b;
  for (const s of [1, -1]) { const f = (a, c, d, e) => (s > 0 ? q(a, c, d, e) : q(e, d, c, a)); f([s * hx, -Y, Z], [s * hx, -Y, -Z], [s * hx, Y, -Z], [s * hx, Y, Z]); f([-X, s * hy, Z], [X, s * hy, Z], [X, s * hy, -Z], [-X, s * hy, -Z]); f([-X, -Y, s * hz], [X, -Y, s * hz], [X, Y, s * hz], [-X, Y, s * hz]); }
  for (const a of [1, -1]) for (const c of [1, -1]) { const w = a * c > 0; const f = (p, r, t, u) => (w ? q(p, r, t, u) : q(u, t, r, p)); f([a * hx, c * Y, -Z], [a * X, c * hy, -Z], [a * X, c * hy, Z], [a * hx, c * Y, Z]); f([-X, a * hy, c * Z], [-X, a * Y, c * hz], [X, a * Y, c * hz], [X, a * hy, c * Z]); f([c * X, -Y, a * hz], [c * hx, -Y, a * Z], [c * hx, Y, a * Z], [c * X, Y, a * hz]); for (const e of [1, -1]) { const v = a * c * e > 0; const t = [[a * hx, c * Y, e * Z], [a * X, c * hy, e * Z], [a * X, c * Y, e * hz]]; if (!v) t.reverse(); P.push(...t[0], ...t[1], ...t[2]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.computeVertexNormals(); return g;
}

// Uber material reading the per-vertex parameters; o.interior selects cabin lighting
export function uberMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ side: o.side || THREE.FrontSide }); 
  return patch(m, { key: 'uber' + (o.key || ''), interior: o.interior, uniforms: o.uniforms, noHaze: o.interior,
    vpars: `attribute vec4 aCol; attribute vec4 aMat; varying vec3 vC; varying vec4 vM;`, vert: `vC=aCol.rgb*aCol.rgb; vM=aMat;`,
    pars: `varying vec3 vC; varying vec4 vM; ${o.pars || ''}`,
    color: `diffuseColor.rgb=vC; roughnessFactor=vM.x; metalnessFactor=vM.y; { vec3 an=normalize(vLN); vec4 g1=tri(uGrunge,vLP,an,.11), g2=tri(uGrunge,vLP,an,.55); float up=abs(an.y); vec2 sv=vec2(dot(vLP.xz,vec2(1.,1.))*.09,vLP.y*.055); float st=texture(uNoise,sv).a; float st2=texture(uNoise,sv*vec2(3.7,1.6)+.3).a;
       float ru=smoothstep(1.02-vM.z*.42,1.16-vM.z*.36,g1.r*.62+g2.r*.45+(1.-up)*(st*.5+st2*.25-.32)*.55); float lum=dot(vC,vec3(.3,.6,.1)); float nearK=mix(.42,1.,smoothstep(.004,.05,length(fwidth(vLP)))); float lightK=mix(1.,.62,smoothstep(.35,.7,lum)); diffuseColor.rgb*=1.-(.16*(1.-g1.b)+.10*(1.-g2.b)*nearK+.12*smoothstep(.45,.8,st)*(1.-up))*min(1.,vM.z*2.2+.25)*lightK; vec3 rc=mix(vec3(.20,.075,.03),vec3(.085,.032,.016),g2.g); rc=mix(rc,vec3(.33,.16,.07),.35*g1.g); 
       ${o.interior ? '' : `{ // plate by plate tone, weld seams, rust weeping from seams, chalked paint, stained concrete with a wet foot
         float wh=step(abs(vM.z-.42),.012), pa=step(abs(vM.z-.35),.012)*step(abs(vM.x-.52),.02), co=step(.9,vM.x)*step(abs(vM.z-.12),.012), sd=1.-smoothstep(.45,.75,up); float al=dot(vLP.xz,normalize(vec2(-an.z,an.x)+1e-4)); float fpx=length(fwidth(vLP)); vec2 ps=mix(vec2(3.3,2.7),vec2(6.1,2.2),co); vec2 pp=vec2(al,vLP.y)/ps; pp.x+=floor(pp.y)*.37*(1.-co); vec2 pf=fract(pp); float hv=fract(sin(dot(floor(pp),vec2(12.98,78.23)))*43758.5), hc=fract(sin(floor(pp.x)*91.7)*4375.5);
         float drip=texture(uNoise,vec2(al*.31+.17*hc,vLP.y*.018+hc)).a, drip2=texture(uNoise,vec2(al*1.3,vLP.y*.035)).a; float sm=min(min(pf.x,1.-pf.x)*ps.x,min(pf.y,1.-pf.y)*ps.y); float seam=(1.-smoothstep(.008,.03+fpx,sm))*smoothstep(.25,.03,fpx)*sd;
         diffuseColor.rgb*=1.+sd*(wh+pa*.6)*(hv-.5)*.13; diffuseColor.rgb*=1.-seam*(wh*.22+pa*.10+co*.45*step(min(pf.x,1.-pf.x)*ps.x,.05+fpx));
         float run=smoothstep(.60,.90,drip*.62+drip2*.42)*pf.y*pf.y*sd; diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*vec3(.78,.60,.42),vec3(.24,.105,.045),.25+.4*g2.r),run*(wh*.62+pa*.40)*mix(1.,.6,smoothstep(.02,.25,fpx)));
         float chalk=smoothstep(.45,.85,g1.g*.6+g2.g*.5)*pa; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(lum)*1.1+.035,chalk*.32); roughnessFactor+=chalk*.12+pa*.05;
         float h_=vWP.y+(g1.b-.5)*1.4+(drip-.5)*1.6; float foot=co*sd*smoothstep(2.6,.7,h_); diffuseColor.rgb*=1.-co*sd*(.42*smoothstep(.45,.85,drip)+.24*smoothstep(.5,.9,drip2)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.030,.034,.024)*(.6+.8*g2.b),foot*.9); roughnessFactor=mix(roughnessFactor,.34,foot*.8); }`}
       float streak=smoothstep(.62,.9,st*.7+st2*.3)*(1.-up)*vM.z; diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.80,.66,.52),streak*.55*step(.08,lum)); diffuseColor.rgb=mix(diffuseColor.rgb,rc,ru*.88); roughnessFactor=mix(roughnessFactor+(g2.b-.5)*.18,.92,ru); metalnessFactor*=1.-ru*.8; roughnessFactor=clamp(roughnessFactor,.05,1.); float wet=uWet*(.55+.45*up); roughnessFactor=mix(roughnessFactor,.16+.2*g2.b,wet*.75*step(.3,vM.x)); diffuseColor.rgb*=1.-wet*.35*step(vM.y,.5); totalEmissiveRadiance+=vC*vM.w*(${o.interior ? '14.' : '8.+30.*uNight'}); ${o.color || ''} }`,
    normal: `{ vec3 an=normalize(vLN); vec4 g2=tri(uGrunge,vLP,an,.55); float hgt=(g2.a*.6+g2.r*.4)*.012*min(1.,vM.z*3.+.1)*mix(1.,.16,smoothstep(.35,.7,dot(vC,vec3(.3,.6,.1)))); vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition); float fw=length(fwidth(vLP)); float hx=dFdx(hgt), hy=dFdy(hgt); vec3 r1=cross(dpy,normal), r2=cross(normal,dpx); float det=dot(dpx,r1); vec3 gd=sign(det)*(hx*r1+hy*r2); normal=normalize(abs(det)*normal-gd*smoothstep(.25,.02,fw)); }`,
    light: o.light, out: o.out, interiorIrr: o.interiorIrr,
  });
}
export function meshOf(b, mat, { cast = true, reflect = true } = {}) { const m = new THREE.Mesh(b.build ? b.build() : b, mat); if (cast) m.layers.enable(2); if (reflect) m.layers.enable(3); return m; }
