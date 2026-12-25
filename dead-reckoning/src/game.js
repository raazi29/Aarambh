// DEAD RECKONING core: owns the renderer, simulation clock and frame graph.
import * as THREE from 'three';
import { GP, clamp } from './core/gp.js';
import { Smoke } from './ship/smoke.js';
import { makeTextures, loadLace } from './core/textures.js';
import { U, SunShadows, ENV_GLSL } from './core/shared.js';
import { FS, Post } from './core/post.js';
import { pickQuality } from './core/quality.js';
import { OceanSim } from './sea/oceansim.js';
import { WakeSim } from './sea/wakesim.js';
import { Ocean } from './sea/ocean.js';
import { Sky } from './sky/sky.js';
import { Weather, SEA_NAME } from './weather.js';
import { hb, hullTable, STEMW } from './ship/hullform.js';
import { Ship } from './ship/ship.js';
import { SHOTS, CH } from './shots.js';
import { Port } from './port/port.js';
import { Traffic } from './port/traffic.js';
import { Spray } from './sea/spray.js';
import { Bridge } from './ship/bridge.js';

const D2R = Math.PI / 180;
export class Game {
  constructor(canvas, opt) { this.canvas = canvas; this.opt = opt; this.time = 0; this.origin = { x: 0, z: 0 }; this.q = pickQuality(opt.q); if (opt.scale) this.q.scale = +opt.scale; if (opt.msaa !== undefined) this.q.msaa = +opt.msaa; }
  async init(progress) {
    const q = this.q; const r = (this.r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, reversedDepthBuffer: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!this.opt.shot }));
    r.setPixelRatio(1); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false; r.shadowMap.enabled = false;
    if (!r.capabilities.isWebGL2 || !r.getContext().getExtension('EXT_color_buffer_float')) throw new Error('WebGL2 with float render targets is required');
    const gl = r.getContext(); gl.getExtension('OES_texture_float_linear'); this.rev = r.capabilities.reversedDepthBuffer;
    const gp = (this.gp = new GP(gl)); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true; this.cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.18, 70000); this.cam.layers.enable(0);
    await progress(0.05, 'Mixing paint and foam'); gp.begin(); const tex = (this.tex = makeTextures(gp, q)); tex.lace = await loadLace(gp, q); gp.begin();
    await progress(0.15, 'Raising the sea'); this.sim = new OceanSim(gp, { N: q.N, float32: q.f32 });
    const ht = hullTable(); this.hullTex = gp.tex2D(ht.w, ht.h, 'r32f', { data: ht.d }); this.wake = new WakeSim(gp, tex, this.hullTex, s => hb(s, 0.6), q);
    await progress(0.3, 'Building the weather'); this.sky = new Sky(gp, tex, q); this.w = new Weather();
    U.uPano.value.sourceTexture = this.sky.pano.t; U.uNoise.value.sourceTexture = tex.noise.t; U.uGrunge.value.sourceTexture = tex.grunge.t; U.uPanoLod.value = Math.log2(this.sky.W / 24); U.uSH.value = this.sky.sh;
    this.reset();
    this.ocean = new Ocean(this.sim, this.wake, tex, this.sky, q); this.scene.add(this.ocean.mesh); this.shadows = new SunShadows(q.shadow); this.fs = new FS(); this.post = new Post(r, this.fs, q); this.makeDome();
    await progress(0.4, 'Laying the keel'); this.ship = new Ship(this); this.scene.add(this.ship.group);
    this.bridge = new Bridge(this); this.bridge.screens.init(this.gp); this.ship.group.add(this.bridge.group); this.reset();
    this.noiseT = U.uNoise.value; this.spray = new Spray(this); this.scene.add(this.spray.group); this.smoke = new Smoke(this); this.scene.add(this.smoke.mesh);
    await progress(0.55, 'Building the port'); if (this.opt.port !== '0') { this.port = new Port(this); this.scene.add(this.port.group); this.traffic = new Traffic(this); this.scene.add(this.traffic.group); }
    this.state = { x: 0, z: 0, psi: CH, u: 5, v: 0, r: 0, heave: 0, pitch: 0, roll: 0, rpm: 0, rudder: 0, bow: 0, stern: 0, bowAmp: 0 };
    this.hdr = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.msaa, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) }); this.refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true }); const px = v => { const t = new THREE.DataTexture(new Float32Array([v, v, v, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }; this.noScene = px(0); this.noDepth = px(this.rev ? 0 : 1); this.rcam = new THREE.PerspectiveCamera(); this.rcam.layers.set(3);
    addEventListener('resize', () => this.resize()); this.resize(); await progress(0.95, 'Casting off');
  }
  reset() { const r = this.r, d = r.state.buffers.depth; r.resetState(); if (this.rev) { d.setReversed(true); d.setClear(0.5); d.setClear(1); } }
  resize() {
    const w = Math.max(2, Math.round(innerWidth * Math.min(devicePixelRatio, 2) * this.q.scale)), h = Math.max(2, Math.round(innerHeight * Math.min(devicePixelRatio, 2) * this.q.scale)); this.W = w; this.H = h;
    this.r.setSize(w, h, false); this.hdr.setSize(w, h); this.post.size(w, h); const k = this.q.reflect; if (k) this.refl.setSize(Math.round(w * k), Math.round(h * k)); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.ocean.u.uRes.value.set(w, h);
  }
  makeDome() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const u = { uInv: { value: new THREE.Matrix4() }, uFar: { value: this.rev ? 0 : 1 }, uSunVis: { value: 1 }, uSunDisc: { value: new THREE.Color() }, uBolt: { value: new THREE.Vector3(0, 0.2, -1) }, uBeam: { value: new THREE.Vector4() }, uStorm: { value: 0 } }; for (const k in U) u[k] = U[k];
    const m = new THREE.ShaderMaterial({ uniforms: u, depthWrite: false, depthTest: true, vertexShader: `uniform mat4 uInv; uniform float uFar; varying vec3 vD; void main(){ gl_Position=vec4(position.xy,uFar,1.); vec4 p=uInv*vec4(position.xy,.5,1.); vD=p.xyz/p.w-cameraPosition; }`,
      fragmentShader: `varying vec3 vD; ${ENV_GLSL} uniform vec3 uSunDisc,uBolt; uniform vec4 uBeam; uniform float uStorm; uniform sampler2D uNoise;
      vec4 panoC(vec2 uv){ vec2 R=vec2(textureSize(uPano,0)), q=uv*R-.5, f=fract(q); q-=f; vec2 w0=(1.-f)*(1.-f)*(1.-f)/6., w1=(4.-6.*f*f+3.*f*f*f)/6., w3=f*f*f/6., w2=1.-w0-w1-w3, g0=w0+w1, g1=w2+w3, h0=(q-.5+w1/g0)/R, h1=(q+1.5+w3/g1)/R; return (textureLod(uPano,h0,0.)*g0.x+textureLod(uPano,vec2(h1.x,h0.y),0.)*g1.x)*g0.y+(textureLod(uPano,vec2(h0.x,h1.y),0.)*g0.x+textureLod(uPano,h1,0.)*g1.x)*g1.y; } // cubic, so magnified texels never show
      void main(){ vec3 d=normalize(vD); vec4 p=panoC(dirToPano(vec3(d.x,max(abs(d.y),.0015),d.z))); float lk=uPanoLod-7.; { vec3 lo=textureLod(uPano,dirToPano(normalize(vec3(d.x,.03,d.z))),4.5+lk).rgb; p.rgb=mix(lo,p.rgb,smoothstep(.0,.035,abs(d.y))); } { vec3 av=textureLod(uPano,dirToPano(normalize(vec3(d.x,max(abs(d.y),.05),d.z))),5.+lk).rgb; float lm=dot(p.rgb,vec3(.3,.6,.1)), la=dot(av,vec3(.3,.6,.1))*1.12; float ex=max(lm/la-1.,0.); p.rgb*=mix(1.,(1.+ex/(1.+ex*9.))*la/max(lm,1e-5),uStorm*step(la,lm)); } vec3 c=p.rgb; float a=acos(clamp(dot(d,uSunDir),-1.,1.)); c*=uHazeTint; c+=halo(vec3(d.x,abs(d.y),d.z))*(.55+.60*p.a); c+=uSunDisc*(smoothstep(.0052,.0044,a)*260.+exp(-a*70.)*2.2+exp(-a*16.)*.22)*p.a*p.a; /* shafts fanning down from the break in front of the sun */ if(uBeam.a>0.&&d.y>0.){ vec3 sx=normalize(cross(uSunDir,vec3(0.,1.,0.))), sy=cross(sx,uSunDir); float th=atan(dot(d,sx),-dot(d,sy)); float bn=textureLod(uNoise,vec2(th*.62+uTime*1e-4,.37),4.).r*.62+textureLod(uNoise,vec2(th*1.7-uTime*2e-4,.71),3.).r*.38; float bm=smoothstep(.40,.68,bn)*smoothstep(1.25,.1,abs(th))*exp(-a*1.1)*smoothstep(.03,.25,a)*(.35+.65*smoothstep(0.,.14,d.y)); c+=uBeam.rgb*bm*uBeam.a; } c+=uFlash.rgb*uFlash.a*(.10+1.5*exp(-3.2*length(d-normalize(uBolt))))*(.35+min(dot(p.rgb,vec3(.3,.6,.1))*3.,1.2)); if(d.y<0.) c*=mix(1.,.5,smoothstep(0.,-.1,d.y)); gl_FragColor=vec4(c,1.); }` });
    const mesh = (this.dome = new THREE.Mesh(g, m)); mesh.frustumCulled = false; mesh.renderOrder = 1000; this.scene.add(mesh); this.domeR = mesh;
  }
  // ---- simulation -------------------------------------------------------
  setSea() { this.wake.rough = Math.min(1, Math.max(0, (this.w.hs - 1.6) / 2.6)); const w = this.w, a = w.crossA, d = [w.windTo[0] * Math.cos(a) - w.windTo[1] * Math.sin(a), w.windTo[0] * Math.sin(a) + w.windTo[1] * Math.cos(a)]; // long sea plus a younger, steeper sea crossing it at 24 degrees
    this.sim.setSea({ hs: w.hs * Math.sqrt(1 - w.cross * w.cross), tp: w.tp * 0.94, gamma: 3.0, smax: w.smax, tail: w.tail, dir: w.windTo }, { hs: w.hs * w.cross * w.young, tp: w.tp * 0.64, gamma: 2.2, smax: 9, tail: w.tail, dir: d }, this.depth || 200); }
  vessels() { const s = this.state; const list = [{ x: s.x, z: s.z, psi: s.psi, u: s.u, L: 300, B: 37, ship: true, bowAmp: s.bowAmp, kappa: 0, wash: Math.abs(s.rpm) / 90, stem: STEMW }]; if (this.traffic) for (const t of this.traffic.wakes()) list.push(t); return list; }
  simulate(dt) {
    const { gp, w } = this; this.time += dt; w.update(dt); this.setSea(); gp.begin();
    this.sim.update(this.time); this.sim.readback(!!this.shot); const s = this.state; const f = this.focus || s; this.wake.update(this.sim, this.vessels(), { x: f.x, z: f.z }, dt, this.time, w.brk);
  }
  // ---- frame ------------------------------------------------------------
  syncOrigin() { const s = this.state; this.origin.x = Math.round(s.x / 64) * 64; this.origin.z = Math.round(s.z / 64) * 64; this.ship.pose(s, this.origin); if (this.port) this.port.group.position.set(-this.origin.x, 0, -this.origin.z); }
  lighting() {
    const { w, sky } = this; U.uTime.value = this.time; U.uSunDir.value.copy(w.sunDir); const vis = w.over.sunVis ?? clamp(sky.sunVis * 1.15) * (1 - 0.85 * w.storm); this.sunVis = this.sunVis === undefined || this.shot ? vis : this.sunVis + (vis - this.sunVis) * 0.05;
    { const g = w.glow, c = sky.sunGround, l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1, m = (a, b) => a + (b - a) * 0.5; U.uSunCol.value.setRGB(m(c.r * (1 + 0.1 * g), l * 1.1), m(c.g * (1 - 0.04 * g), l * 0.98), m(c.b * (1 - 0.32 * g), l * 0.8)); } // a camera balances most of the orange out of a low sun U.uSunK.value = this.sunVis; U.uHazeD.value = w.hazeD; U.uHazeTint.value.setScalar(w.skyK); U.uHalo.value.setRGB(1.42, 0.92, 0.45).multiplyScalar((sky.ref ?? sky.avg) * w.skyK * w.halo * Math.min(1.4, this.sunVis + 0.3)); U.uWet.value = clamp(w.rain * 1.6 + (w.wet || 0)); U.uNight.value = w.night; this.dome.material.uniforms.uStorm.value = w.storm; this.dome.material.uniforms.uSunDisc.value.copy(sky.sunGround).multiplyScalar(0.05); { const c = sky.sunC, l = c.r * 0.3 + c.g * 0.6 + c.b * 0.1, k = Math.min(1, w.gloom * 1.5); this.dome.material.uniforms.uBeam.value.set(l * (1.06 - 0.14 * k), l, l * (0.9 + 0.16 * k), w.beam * w.skyK * 0.16); }
    w.skyAvg = sky.avg; const e = (0.2 / Math.max(sky.avg, 0.02)) * w.expo; this.exposure = this.exposure === undefined || this.shot ? e : this.exposure * Math.pow(e / this.exposure, 0.03);
  }
  render() {
    const { r, cam, scene, hdr, ocean, w, q } = this; r.info.reset(); cam.updateMatrixWorld(true); U.uCam.value.copy(cam.position); U.uSunView.value.copy(U.uSunDir.value).transformDirection(cam.matrixWorldInverse); scene.updateMatrixWorld(true); scene.matrixWorldAutoUpdate = false;
    const s = this.state, o = this.origin; U.uShipInv.value.copy(this.ship.group.matrixWorld).invert();
    // sun shadows: near camera, ship halves, everything
    const sc = new THREE.Vector3(s.x - o.x, 12, s.z - o.z); const fw = new THREE.Vector3(Math.sin(s.psi), 0, -Math.cos(s.psi)); const cf = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); const near = cam.position.clone().addScaledVector(cf, 22);
    const mid = sc.clone().addScaledVector(fw, clamp(cam.position.clone().sub(sc).dot(fw), -80, 80)); this.shadows.render(r, scene, U.uSunDir.value, [{ center: near, r: 30 }, { center: mid, r: 95 }, { center: sc, r: 210 }, { center: sc, r: 1500 }], !!this.shot);
    // sky dome matrices
    const inv = this.dome.material.uniforms.uInv.value; inv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert();
    const clear = (t, a = 1) => { r.setRenderTarget(t); r.setClearColor(0x000000, a); r.clear(true, true, false); };
    const on = q.reflect && this.reflectOn !== false; ocean.u.uReflOn.value = 0;
    if (on) { this.mirror(cam); clear(this.refl, 0); U.uClip.value = -0.4; const v = U.uCam.value.clone(), sv = U.uSunView.value.clone(); U.uCam.value.copy(this.rcam.position); U.uSunView.value.copy(U.uSunDir.value).transformDirection(this.rcam.matrixWorldInverse); r.render(scene, this.rcam); U.uCam.value.copy(v); U.uSunView.value.copy(sv); U.uClip.value = -1e5; ocean.u.uReflOn.value = 1; ocean.u.uRefl.value = this.refl.texture; }
    clear(hdr); cam.layers.set(0); r.render(scene, cam); this.post.frame(cam, this.rev); this.post.depth.value = hdr.depthTexture; this.post.applyAO(hdr, 1.7);
    // water and other transparents read the finished opaque frame
    const u = ocean.u; if (q.msaa) { u.uScene.value = hdr.texture; u.uDepth.value = hdr.depthTexture; } else { u.uScene.value = this.noScene; u.uDepth.value = this.noDepth; } u.uNF.value.copy(this.post.nf.value); this.oceanUniforms(); this.smoke.update(this.origin); this.spray.update(this.origin, this.camVel); this.spray.syncBursts(ocean); ocean.update(cam, o.x, o.z); cam.layers.set(1); r.setRenderTarget(hdr); r.render(scene, cam); cam.layers.set(0);
    this.post.render(hdr.texture, hdr.depthTexture, cam, w, this.exposure, null); scene.matrixWorldAutoUpdate = true;
  }
  mirror(cam) {
    const c = this.rcam; c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near; c.far = cam.far; const p = cam.position; c.position.set(p.x, -p.y, p.z); const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); f.y *= -1; u.y *= -1; u.negate(); c.up.copy(u); c.lookAt(c.position.clone().add(f)); c.updateMatrixWorld(true); c.updateProjectionMatrix(); this.ocean.u.uReflM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  }
  oceanUniforms() { { const k = THREE.MathUtils.smoothstep(this.w.hs, 1.8, 4.5); this.ocean.u.uRip.value.set(1.0, 1.0 + 0.15 * k); }
    const u = this.ocean.u, w = this.w; u.uWind.value.set(w.windTo[0], w.windTo[1], w.windMs, w.streak); u.uBrk.value.set(w.brk[0], w.brk[1]); u.uHs.value = Math.max(0.3, w.hs); u.uWakeK.value = w.wakeK; u.uFoamAmt.value = w.foamAmt; u.uCrest.value.set(w.hs * 0.12, w.hs * 0.62, 1, 0); u.uReflK.value = w.reflK; u.uCalm.value = clamp(1.15 - w.hs * 0.3, 0.25, 1); { const o = this.origin, k = THREE.MathUtils.smoothstep(Math.hypot(o.x, o.z), 3500, 14000), m = (a, b) => a.map((v, i) => v + (b[i] - v) * k); u.uBody.value.setRGB(...m(w.over.body || [0.0135, 0.031, 0.0325], w.body)); u.uSSS.value.setRGB(...m([0.020, 0.066, 0.054], w.sss)); u.uBub.value.setRGB(...m([0.10, 0.172, 0.152], [0.085, 0.205, 0.19])); } 
  }
  // ---- cameras ----------------------------------------------------------
  // panorama window seen by the camera: [u0, u1, top v], or null when it looks far up or down
  viewSector() {
    const c = this.cam, az = Math.atan2(-c.matrixWorld.elements[8], c.matrixWorld.elements[10]) / (2 * Math.PI) + 0.5; let a = 0, top = 0; const v = new THREE.Vector3();
    for (let i = 0; i <= 8; i++) for (const y of [-1, 0, 1]) { v.set(i / 4 - 1, y, 0.5).unproject(c).sub(c.position).normalize(); let u = Math.atan2(v.x, -v.z) / (2 * Math.PI) + 0.5 - az; u -= Math.round(u); a = Math.max(a, Math.abs(u)); top = Math.max(top, Math.asin(v.y)); }
    if (a > 0.3 || top > 1.1) return null; return [az - a - 0.012, az + a + 0.012, Math.min(1, Math.sqrt(top / (Math.PI / 2)) + 0.03)];
  }
  placeCam(c) {
    const cam = this.cam, s = this.state, o = this.origin, sx = s.x - o.x, sz = s.z - o.z; const e = new THREE.Euler(c.look[1] * D2R, -c.look[0] * D2R, 0, 'YXZ'), q = new THREE.Quaternion().setFromEuler(e);
    if (c.rel === 'ship') { const g = this.ship.group; g.updateMatrixWorld(true); cam.position.set(...c.p).applyMatrix4(g.matrixWorld); cam.quaternion.copy(g.quaternion).multiply(q); if (c.level) cam.quaternion.setFromEuler(new THREE.Euler(c.look[1] * D2R, -s.psi - c.look[0] * D2R, 0, 'YXZ')); }
    else { const yaw = c.rel === 'port' ? CH : s.psi; const b = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -yaw); cam.position.set(...c.p).applyQuaternion(b); if (c.rel === 'port') cam.position.add(new THREE.Vector3(-o.x, 0, -o.z)); else cam.position.add(new THREE.Vector3(sx, 0, sz)); cam.quaternion.copy(b).multiply(q); }
    if (c.roll) cam.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), c.roll * D2R)); if (cam.fov !== c.fov) { cam.fov = c.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(true);
  }
  async shotMode(n, pre) {
    const K = this.opt.kts === undefined ? null : +this.opt.kts; const S = (this.shot = K === null ? SHOTS[n] : { ...SHOTS[n], kts: K, over: { sunAz: SHOTS[n].over.sunAz, sunEl: SHOTS[n].over.sunEl }, burst: [], pitch: 0, roll: 0, heave: 0, disp: undefined }); const w = this.w, s = this.state; /* ?kts= keeps a shot's camera but gives it any wind, with the ship floating freely */ w.kts = w.target = S.kts; w.from = S.from; w.hour = S.hour; w.over = { ...S.over }; w.shelter = S.shelter ?? 1; w.compute(); this.depth = S.depth;
    const T = pre ?? 12, dt = 0.25, long = this.opt.long === undefined ? 80 : +this.opt.long, U_ = S.sog * 0.5144, h = S.hdg * D2R; this.time = S.t0 - T; Object.assign(s, { psi: h, u: U_, rpm: S.rpm, rudder: S.rudder, bow: S.bow, stern: S.stern, pitch: S.pitch * D2R, roll: S.roll * D2R, heave: S.heave || 0, bowAmp: S.bowAmp ?? 0.27 * U_ * Math.min(1, U_ / 5) + Math.min(3, w.hs * 0.32) });
    if (this.traffic) this.traffic.shot(n, S);
    const n_ = Math.round(T / dt); this.wake.force = true;
    // lay the old wake quickly (no wave breaking), then run the last seconds in full detail
    this.setSea(); this.gp.begin(); this.sim.update(this.time); this.sim.readback(true); for (let k = T + long; k > T; k -= 2) { s.x = S.pos.x - Math.sin(h) * U_ * k; s.z = S.pos.z + Math.cos(h) * U_ * k; if (this.traffic) this.traffic.back(k); this.gp.begin(); const f = this.focus || s; this.wake.update(this.sim, this.vessels(), { x: f.x, z: f.z }, 2, S.t0 - k, [-9, -9, w.brk[2], w.brk[3]]); }
    for (let i = 1; i <= n_; i++) { const k = T - i * dt; s.x = S.pos.x - Math.sin(h) * U_ * k; s.z = S.pos.z + Math.cos(h) * U_ * k; if (this.traffic) this.traffic.back(k); this.simulate(dt); if (K !== null && this.dyn) for (let j = 0; j < 4; j++) this.dyn.seaway(dt / 4, 0); if (i % 10 === 0) await new Promise(r => setTimeout(r, 0)); }
    (S.burst || []).forEach((b, i) => this.spray.bursts.value[i].set((this.time % 3600) - b[0], b[1], 3 + i * 7.3, b[2] || 0));
    this.r.getContext().finish(); window.__t.push(['preroll', Math.round(performance.now())]); this.syncOrigin(); if (this.port) this.port.group.visible = n > 2; this.placeCam(S.cam); if (this.traffic) this.traffic.pose(this.origin, 0, true); this.bridge.update(s, w, 0); this.gp.begin(); this.bridge.screens.upload(true); const wc = { x: this.cam.position.x + this.origin.x, z: this.cam.position.z + this.origin.z, view: this.viewSector() }, np = +(this.opt.sky || 8), off = this.sky.off.clone(); const key = JSON.stringify([this.sky.hash(), this.q.panoW, this.q.cloudSteps, np, n, wc.x | 0, wc.z | 0, w.sunDir.toArray(), ['mie', 'cover', 'cdens', 'cbase', 'cthick', 'cerode', 'cscale', 'roll', 'ctype', 'chaze', 'chazeMix', 'cirrus', 'shaft', 'sunE', 'grey', 'glow', 'mood', 'csoft', 'scon'].map(k => +w[k].toFixed(8)), off.toArray().map(Math.round)]);
    window.__t.push([await this.sky.cached(key, skip => this.sky.update(w, wc, 0, np, skip)), 0]); this.reset(); this.lighting(); window.__t.push(['sky', Math.round(performance.now())]);
  }
  async start() {
    if (this.opt.shot) { await this.shotMode(+this.opt.shot, this.opt.pre && +this.opt.pre); this.render(); this.r.getContext().finish(); this.err = this.r.getContext().getError(); window.__t.push(['frame', Math.round(performance.now())]); window.__ready = true; }
  }
}
export { SEA_NAME };
