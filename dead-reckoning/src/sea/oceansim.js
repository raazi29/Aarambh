// GPU FFT ocean: JONSWAP + swell, 4 cascades packed in one 2x2 atlas, results in mipmapped texture arrays.
import { rng } from '../core/gp.js';
export const G = 9.81;
export const PATCH = [2003, 397, 83, 17.3];
const BAND = [0, 1, 2].map(i => (6 * 2 * Math.PI) / PATCH[i + 1]);
export const CUT = [1e-4, ...BAND, 1e3];

const SPECTRUM = `
uniform vec4 uSea;    // wp, gamma, alpha, smax
uniform vec4 uSwell;  // wp, gamma, alpha, smax
uniform vec4 uDirs;   // wind dir xz, swell dir xz
uniform float uDepth;
const float GR=9.81;
float tailK(float k){ return exp(-k*k*1.6e-4)/(1.+pow(k/1.6,1.1)*.9); } // short waves saturate: keeps the mean square slope at the values measured at sea
float qnorm(float s){ float s2=s*s; float s3=s2*s; float s4=s3*s; return s<5. ? -0.000564*s4+0.00776*s3-0.044*s2+0.192*s+0.163 : -4.80e-08*s4+1.07e-05*s3-9.53e-04*s2+5.90e-02*s+3.93e-01; }
uniform float uTail; // energy left above twice the peak frequency: lower = cleaner, longer-crested seas
float jon(float w, vec4 p){ float sg=w<=p.x?0.07:0.09; float r=exp(-(w-p.x)*(w-p.x)/(2.*sg*sg*p.x*p.x)); float q=p.x/w; return p.z*GR*GR*pow(w,-5.)*exp(-1.25*q*q*q*q)*pow(p.y,r)*mix(1.,uTail,smoothstep(1.4,2.7,w/p.x)); }
float spread(float w, vec4 p, vec2 kd, vec2 d){ float s = w<=p.x ? p.w*pow(w/p.x,5.) : p.w*pow(w/p.x,-2.5); s=clamp(s,0.9,60.); float c=dot(kd,d); float c2=max(0.,0.5+0.5*c); return qnorm(s)*pow(c2,s); }
float S2D(vec2 k){ float kl=length(k); float th=min(1.,tanh(min(kl*uDepth,15.))); float w=sqrt(GR*kl*th); float dw=GR*(th + kl*uDepth*(1.-th*th))/(2.*w); vec2 kd=k/kl;
  float e = jon(w,uSea)*spread(w,uSea,kd,uDirs.xy) + (uSwell.z>0.? jon(w,uSwell)*spread(w,uSwell,kd,uDirs.zw):0.);
  return e*dw/kl*tailK(kl); }
`;
const TILE = `
uniform int N; uniform vec4 uPatch; uniform vec4 uCutLo; uniform vec4 uCutHi;
void tile(out ivec2 n, out int c, out vec2 k){ ivec2 p=ivec2(gl_FragCoord.xy); ivec2 t=p/N; c=t.x+t.y*2; n=p-t*N; ivec2 m=n; if(m.x>=N/2)m.x-=N; if(m.y>=N/2)m.y-=N; k=vec2(m)*6.28318530718/uPatch[c]; }
`;

const tailJS = (x, T) => { const t = Math.min(1, Math.max(0, (x - 1.4) / 1.3)); return 1 + (T - 1) * t * t * (3 - 2 * t); };
export function seaParams({ hs, tp, gamma = 3.3, smax = 12, tail = 1 }) {
  const wp = (2 * Math.PI) / tp; let m0 = 0; const dw = wp / 60;
  for (let w = wp * 0.4; w < wp * 12; w += dw) {
    const sg = w <= wp ? 0.07 : 0.09, r = Math.exp(-((w - wp) ** 2) / (2 * sg * sg * wp * wp));
    m0 += G * G * w ** -5 * Math.exp(-1.25 * (wp / w) ** 4) * gamma ** r * dw * tailJS(w / wp, tail);
  }
  return [wp, gamma, hs > 0 ? (hs / 4) ** 2 / m0 : 0, smax];
}
const jonJS = (w, p, T = 1) => { const sg = w <= p[0] ? 0.07 : 0.09, r = Math.exp(-((w - p[0]) ** 2) / (2 * sg * sg * p[0] * p[0])); return p[2] * G * G * w ** -5 * Math.exp(-1.25 * (p[0] / w) ** 4) * p[1] ** r * tailJS(w / p[0], T); };

export class OceanSim {
  constructor(gp, { N = 256, float32 = true } = {}) {
    this.gp = gp; this.N = N; const gl = gp.gl;
    const A = N * 2; this.A = A; this.stages = Math.log2(N);
    const kind = float32 ? 'rgba32f' : 'rgba16f';
    // Gaussian numbers laid out by signed wave number so N=128 and N=256 show the same sea
    const g = new Float32Array(A * A * 4);
    for (let c = 0; c < 4; c++) {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const mi = i >= N / 2 ? i - N : i, mj = j >= N / 2 ? j - N : j;
        const r = rng((mi + 4096) * 73856093 ^ (mj + 4096) * 19349663 ^ (c + 11) * 83492791); r();
        const u1 = Math.max(1e-9, r()), u2 = r(); const m = Math.sqrt(-2 * Math.log(u1));
        const o = ((j + (c >> 1) * N) * A + i + (c & 1) * N) * 4;
        g[o] = m * Math.cos(2 * Math.PI * u2); g[o + 1] = m * Math.sin(2 * Math.PI * u2);
      }
    }
    this.gauss = gp.tex2D(A, A, 'rgba32f', { linear: false, data: g });
    this.h0 = gp.tex2D(A, A, kind, { linear: false });
    this.ping = [0, 1].map(() => [gp.tex2D(A, A, kind, { linear: false }), gp.tex2D(A, A, kind, { linear: false })]);
    const o = { mips: true, wrap: gl.REPEAT, aniso: 8 };
    this.disp = gp.texArray(N, N, 4, 'rgba16f', o);
    this.deriv = gp.texArray(N, N, 4, 'rgba16f', o);
    this.pInit = gp.program('h0', `${TILE}${SPECTRUM} uniform sampler2D uGauss; layout(location=0) out vec4 o;
      vec2 amp(ivec2 n, ivec2 t, vec2 k, int c){ float kl=length(k); if(kl<uCutLo[c]||kl>=uCutHi[c]) return vec2(0.); float dk=6.28318530718/uPatch[c]; vec2 g=texelFetch(uGauss, t*N+n,0).xy; return g*0.70710678*sqrt(S2D(k)*dk*dk*0.5); }
      void main(){ ivec2 n; int c; vec2 k; tile(n,c,k); ivec2 t=ivec2(c&1,c>>1); vec2 a=amp(n,t,k,c); ivec2 m=(N-n)%N; vec2 b=amp(m,t,-k,c); o=vec4(a,b.x,-b.y); }`);
    this.pEvolve = gp.program('evolve', `${TILE} uniform sampler2D uH0; uniform float uT, uDepth; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      vec2 ci(vec2 a,vec2 b){ return vec2(a.x-b.y,a.y+b.x); } vec2 im(vec2 a,float s){ return vec2(-a.y,a.x)*s; }
      void main(){ ivec2 n; int c; vec2 k; tile(n,c,k); float kl=max(length(k),1e-6); vec4 h0=texelFetch(uH0,ivec2(gl_FragCoord.xy),0);
       float w=sqrt(9.81*kl*(1.+kl*kl*7.4e-6)*tanh(min(kl*uDepth,15.))); float ph=mod(w*uT,6.28318530718); float cs=cos(ph), sn=sin(ph);
       vec2 h=vec2(h0.x*cs+h0.y*sn, h0.y*cs-h0.x*sn)+vec2(h0.z*cs-h0.w*sn, h0.w*cs+h0.z*sn);
       if(n.x==N/2||n.y==N/2) h=vec2(0.);
       vec2 Dx=im(h,k.x/kl), Dz=im(h,k.y/kl); vec2 Dxz=-h*k.x*k.y/kl, Dxx=-h*k.x*k.x/kl, Dzz=-h*k.y*k.y/kl; vec2 hx=im(h,k.x), hz=im(h,k.y);
       o0=vec4(ci(h,Dx),ci(Dz,Dxz)); o1=vec4(ci(hx,hz),ci(Dxx,Dzz)); }`);
    this.pFFT = gp.program('fft', `uniform sampler2D uA,uB; uniform int N; uniform int uSub; uniform bool uHor; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      vec4 cm(vec4 a, vec2 w){ return vec4(a.x*w.x-a.y*w.y,a.x*w.y+a.y*w.x,a.z*w.x-a.w*w.y,a.z*w.y+a.w*w.x); }
      void main(){ ivec2 p=ivec2(gl_FragCoord.xy); ivec2 t=(p/N)*N; ivec2 n=p-t; int i=uHor?n.x:n.y; int hs=uSub/2; int e=(i/uSub)*hs+(i%hs); int od=e+N/2;
       ivec2 pe=uHor?ivec2(e,n.y):ivec2(n.x,e); ivec2 po=uHor?ivec2(od,n.y):ivec2(n.x,od); float a=6.28318530718*float(i%uSub)/float(uSub); vec2 w=vec2(cos(a),sin(a));
       o0=texelFetch(uA,t+pe,0)+cm(texelFetch(uA,t+po,0),w); o1=texelFetch(uB,t+pe,0)+cm(texelFetch(uB,t+po,0),w); }`);
    this.pAsm = gp.program('asm', `uniform sampler2D uA,uB; uniform ivec2 uOff; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
      void main(){ ivec2 p=ivec2(gl_FragCoord.xy)+uOff; vec4 a=texelFetch(uA,p,0), b=texelFetch(uB,p,0); o0=vec4(a.y,a.x,a.z,a.w); o1=b; }`);
    this.key = '';
    this.chop = 1.2;
    this.mss = [0, 0, 0, 0];
    this.readbackInit();
  }
  // sea: {hs,tp,gamma,smax,dir:[x,z]}, swell likewise
  setSea(sea, swell, depth = 400) {
    const key = JSON.stringify([sea, swell, depth]);
    if (key === this.key) return; this.key = key; this.dirty = true; this.tail = sea.tail ?? 1;
    this.pSea = seaParams(sea); this.pSwell = swell && swell.hs > 0.01 ? seaParams(swell) : [1, 1, 0, 1];
    this.dirs = [sea.dir[0], sea.dir[1], ...(swell ? swell.dir : sea.dir)]; this.depth = depth; this.hs = Math.hypot(sea.hs, swell ? swell.hs : 0);
    for (let c = 0; c < 4; c++) { // mean square slope of each band drives the unresolved roughness
      let s = 0; const lo = Math.max(CUT[c], 0.003), hi = Math.min(CUT[c + 1], 180), n = 160;
      for (let i = 0; i < n; i++) { const k = lo * (hi / lo) ** ((i + 0.5) / n), dk = k * Math.log(hi / lo) / n, w = Math.sqrt(G * k), dwdk = G / (2 * w); s += k * k * (jonJS(w, this.pSea, sea.tail) + (this.pSwell[2] ? jonJS(w, this.pSwell, sea.tail) : 0)) * dwdk * dk * Math.exp(-k * k * 1.6e-4) / (1 + (k / 1.6) ** 1.1 * 0.9); }
      this.mss[c] = s;
    }
  }
  update(t) {
    const { gp, N, A } = this; const vp = [0, 0, A, A];
    const common = { N, uPatch: PATCH, uCutLo: CUT.slice(0, 4), uCutHi: CUT.slice(1, 5), uDepth: this.depth };
    if (this.dirty) { this.dirty = false; gp.run(this.pInit, [this.h0], vp, { ...common, uSea: this.pSea, uSwell: this.pSwell, uTail: this.tail, uDirs: this.dirs, uGauss: this.gauss }); }
    let s = 0;
    gp.run(this.pEvolve, this.ping[0], vp, { ...common, uH0: this.h0, uT: t });
    for (const hor of [1, 0]) for (let i = 0; i < this.stages; i++) {
      gp.run(this.pFFT, this.ping[1 - s], vp, { N, uSub: 2 << i, uHor: hor, uA: this.ping[s][0], uB: this.ping[s][1] }); s = 1 - s;
    }
    for (let c = 0; c < 4; c++) gp.run(this.pAsm, [{ tex: this.disp, layer: c }, { tex: this.deriv, layer: c }], [0, 0, N, N], { uA: this.ping[s][0], uB: this.ping[s][1], uOff: [(c & 1) * N, (c >> 1) * N] });
    gp.mips(this.disp); gp.mips(this.deriv);
  }
  // --- physics readback: the ship floats on exactly the displacement the player sees
  readbackInit() {
    const gl = this.gp.gl; const M = this.M = 128; this.lvl = Math.log2(this.N / M);
    this.cpu = [new Float32Array(M * M * 4), new Float32Array(M * M * 4)]; this.cpuNext = [new Float32Array(M * M * 4), new Float32Array(M * M * 4)];
    this.rfb = [0, 1].map(c => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.disp.t, this.lvl, c); return f; });
    this.pbo = [0, 1].map(() => { const b = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.bufferData(gl.PIXEL_PACK_BUFFER, M * M * 16, gl.STREAM_READ); return b; });
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.sync = null; this.ready = false;
  }
  readback(blocking) {
    const gl = this.gp.gl, M = this.M;
    if (this.sync) {
      const st = gl.clientWaitSync(this.sync, gl.SYNC_FLUSH_COMMANDS_BIT, 0);
      if (!blocking && st === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(this.sync); this.sync = null;
      if (!blocking) { this.fetch(); }
    }
    for (let c = 0; c < 2; c++) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.rfb[c]); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo[c]); gl.readPixels(0, 0, M, M, gl.RGBA, gl.FLOAT, 0); }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    if (blocking) this.fetch(); else { this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); }
  }
  fetch() {
    const gl = this.gp.gl;
    for (let c = 0; c < 2; c++) { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo[c]); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.cpu[c]); }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.ready = true;
  }
  tap(c, x, z, out) {
    const M = this.M, L = PATCH[c], d = this.cpu[c];
    let u = (x / L) * M - 0.5, v = (z / L) * M - 0.5; const i = Math.floor(u), j = Math.floor(v); u -= i; v -= j;
    const i0 = ((i % M) + M) % M, i1 = (i0 + 1) % M, j0 = ((j % M) + M) % M, j1 = (j0 + 1) % M;
    const a = (j0 * M + i0) * 4, b = (j0 * M + i1) * 4, e = (j1 * M + i0) * 4, f = (j1 * M + i1) * 4;
    const wa = (1 - u) * (1 - v), wb = u * (1 - v), wc = (1 - u) * v, wd = u * v;
    for (let k = 0; k < 3; k++) out[k] += d[a + k] * wa + d[b + k] * wb + d[e + k] * wc + d[f + k] * wd;
  }
  // height of the choppy surface above world point (x,z)
  height(x, z, fine = true) {
    if (!this.ready) return 0; const o = this._o || (this._o = [0, 0, 0]); let px = x, pz = z;
    for (let it = 0; it < 3; it++) { o[0] = o[1] = o[2] = 0; this.tap(0, px, pz, o); if (fine) this.tap(1, px, pz, o); if (it < 2) { px = x - o[0] * this.chop; pz = z - o[2] * this.chop; } }
    return o[1];
  }
}
