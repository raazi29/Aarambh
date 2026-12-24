// Ship dynamics. Horizontal plane: MMG model (hull + propeller + rudder) with KCS-type derivatives scaled to this ship,
// plus wind, thrusters, anchor, mooring lines and contact. Vertical plane: strip integration of the rendered sea surface.
import { R, Lq, N, MOLES, CHANNEL, BERTH } from '../port/layout.js';
import { CH, portToWorld, worldToPort } from '../shots.js';
import { hb } from '../ship/hullform.js';
import { clamp } from '../core/gp.js';
export const KN = 0.514444;
const RHO = 1025, G = 9.81, L = 287, B = 37, D = 11.5, CB = 0.66;
const VOL = CB * L * B * D, M = RHO * VOL; // 82,600 t
const QA = 0.5 * RHO * L * D; // force scale (times U^2)
const mx = 0.0044, my = 0.1299, m0 = M / (0.5 * RHO * L * L * D), IzJ = 0.0104 + 0.0077; // non-dimensional masses
const PROP = { D: 8.6, tP: 0.207, w: 0.355, k: [0.5228, -0.439, -0.0609] };
const RUD = { A: 74, f: 2.95, tR: 0.258, aH: 0.361, xH: -0.436, x: -0.5, eps: 0.956, kap: 0.62, eta: 0.84, lR: -0.755 };
export const ORDERS = [['FULL ASTERN', -62], ['HALF ASTERN', -48], ['SLOW ASTERN', -34], ['DEAD SLOW ASTERN', -24], ['STOP', 0], ['DEAD SLOW AHEAD', 24], ['SLOW AHEAD', 34], ['HALF AHEAD', 64], ['FULL AHEAD', 74]];
export const THR_MAX_KN = 5;
const DEPTHS = [[-46000, 2840], [-34000, 1900], [-22000, 420], [-14000, 95], [-8000, 44], [-3000, 28], [-1250, 24.5], [-820, 24.5], [-330, 22.8], [-140, 21.8], [133, 21.4], [570, 16.8], [4000, 16.4]];
export function depthAt(x, z) { const [l, c] = worldToPort(x, z); const k = c - Math.max(0, Math.abs(l) - 3000) * 1.0; let i = 1; while (i < DEPTHS.length - 1 && k > DEPTHS[i][0]) i++; const a = DEPTHS[i - 1], b = DEPTHS[i], t = clamp((k - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * t; }
export function shelterAt(x, z) { const [l, c] = worldToPort(x, z); const d = Math.hypot(Math.max(0, Math.abs(l) - 900), 0); const t = clamp((c + 900) / 1500); return 1 - 0.7 * t * t * (3 - 2 * t) * Math.exp(-d / 2500); }
// distance to land: signed (negative inside) with outward normal, port frame
const POLY = [R, Lq, N].map(p => p.map(a => a));
const segNear = (a, b, p) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)); const x = a[0] + dx * t, y = a[1] + dy * t; return [Math.hypot(p[0] - x, p[1] - y), x, y]; };
export function land(l, c) {
  let best = [1e9, 0, 0], ins = false, sl = false; for (const P of POLY) { let inn = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if (a[1] > c !== b[1] > c && l < ((b[0] - a[0]) * (c - a[1])) / (b[1] - a[1]) + a[0]) inn = !inn; const s = segNear(a, b, [l, c]); if (s[0] < best[0]) { best = s; sl = false; } } if (inn) ins = true; }
  for (const Mo of MOLES) for (let i = 1; i < Mo.length; i++) { const s = segNear(Mo[i - 1], Mo[i], [l, c]); const d = s[0] - 16; if (d < best[0]) { best = [Math.max(d, 0), s[1], s[2]]; sl = d < 0; if (sl) { best[0] = -d; ins = true; } } }
  const nx = l - best[1], ny = c - best[2], n = Math.hypot(nx, ny) || 1; const k = ins && !sl ? -1 : 1; return { d: ins ? -best[0] : best[0], n: [(k * nx) / n, (k * ny) / n], p: [best[1], best[2]] };
}
export class ShipDynamics {
  constructor(game) {
    this.game = game; this.stations = []; const n = 21; for (let i = 0; i < n; i++) { const s = -143 + (i * 283) / (n - 1), b = hb(s, 0); const w = b * 2 * (283 / (n - 1)); this.stations.push({ s, b, w }); }
    let A = 0, I = 0, S = 0; for (const k of this.stations) { A += k.w; S += k.w * k.s; I += k.w * k.s * k.s; } this.Aw = A; this.xf = S / A; this.Il = I;
    this.reset();
  }
  reset() { Object.assign(this, { order: 4, helm: 0, bowT: 0, sternT: 0, auto: false, setHdg: 0, anchor: null, anchorLen: 0, lines: [], wh: 0, wp: 0, wr: 0, hold: 0, contact: 0, slam: 0, peak: { p: 0, r: 0 }, _pp: 0, _pr: 0, ipsi: 0 }); }
  get s() { return this.game.state; }
  orderName() { return ORDERS[this.order][0]; }
  thrOk() { return Math.abs(this.s.u) / KN < THR_MAX_KN; }
  // ---- autopilot: line-of-sight guidance on the fairway, plain heading hold offshore
  pilot(dt) {
    const s = this.s; const [l, c] = worldToPort(s.x, s.z); let want = this.setHdg; if (Math.abs(l) < 900 && c > -9000 && c < 2600 && Math.cos(s.psi - CH) > 0.2) { let best = 1e9, bi = 0, bt = 0; for (let i = 1; i < CHANNEL.length; i++) { const q = segNear(CHANNEL[i - 1], CHANNEL[i], [l, c]); if (q[0] < best) { best = q[0]; bi = i; bt = q; } } void bt; let look = 620, i = bi; let p = [bt[1], bt[2]]; while (i < CHANNEL.length) { const b = CHANNEL[i], d = Math.hypot(b[0] - p[0], b[1] - p[1]); if (d > look) { p = [p[0] + ((b[0] - p[0]) * look) / d, p[1] + ((b[1] - p[1]) * look) / d]; break; } look -= d; p = b; i++; } want = CH + Math.atan2(p[0] - l, p[1] - c); this.setHdg = want; }
    let e = want - s.psi; e = Math.atan2(Math.sin(e), Math.cos(e)); this.ipsi = clamp(this.ipsi + e * dt * 0.004, -0.08, 0.08); const u = Math.max(2, Math.abs(s.u)); const g = clamp(8 / u, 0.8, 2); this.helm = clamp(((e * 1.15 + this.ipsi) * g - s.r * 62 * g) * 57.3, -30, 30);
  }
  step(dt) {
    const s = this.s, w = this.game.w; if (this.auto) this.pilot(dt);
    // rudder gear 2.4 deg/s, engine governor with load-up programme and a pause before reversing
    s.rudder += clamp(this.helm - s.rudder, -2.4 * dt, 2.4 * dt); const tgt = ORDERS[this.order][1]; if (tgt * s.rpm < 0 || (tgt !== 0 && Math.abs(s.rpm) < 0.5 && Math.sign(tgt) !== this.dir)) { if (Math.abs(s.rpm) > 0.5) { s.rpm -= Math.sign(s.rpm) * Math.min(Math.abs(s.rpm), 0.9 * dt); this.hold = 5; } else { s.rpm = 0; this.hold -= dt; if (this.hold <= 0) { this.dir = Math.sign(tgt); s.rpm = this.dir * 1; } } } else { const up = Math.abs(tgt) > Math.abs(s.rpm); const rate = up ? (Math.abs(s.rpm) < 40 ? 0.75 : Math.abs(s.rpm) < 60 ? 0.42 : 0.16) : 0.8; s.rpm += clamp(tgt - s.rpm, -rate * dt, rate * dt); if (Math.abs(s.rpm) > 1) this.dir = Math.sign(s.rpm); }
    const ok = this.thrOk(); s.bow += clamp((ok ? this.bowT : 0) - s.bow, -14 * dt, 14 * dt); s.stern += clamp((ok ? this.sternT : 0) - s.stern, -14 * dt, 14 * dt);
    // ---- MMG in ship axes: u forward, v to starboard, r clockwise
    const u = s.u, v = s.v, r = s.r, U2 = u * u + v * v, U = Math.sqrt(U2), Un = Math.max(U, 0.35); const vm = v / Un, rn = clamp((r * L) / Un, -2.5, 2.5); const sgn = Math.sign(u) || 1; const low = clamp(U / 1.2);
    let X = -0.0118 * u * Math.abs(u) * QA + (-0.0549 * vm * vm - 0.1084 * vm * rn - 0.012 * rn * rn - 0.0417 * vm ** 4) * U2 * QA; let Y = (-0.2252 * vm + 0.0398 * rn - 1.7179 * vm ** 3 - 0.4832 * vm * vm * rn - 0.8341 * vm * rn * rn - 0.005 * rn ** 3) * U2 * QA * low; let Nz = (-0.1111 * vm * sgn - 0.0465 * rn - 0.1752 * vm ** 3 * sgn - 0.6168 * vm * vm * rn - 0.0512 * vm * rn * rn * sgn - 0.0387 * rn ** 3) * U2 * QA * L * low;
    // cross-flow drag takes over at manoeuvring speed
    const cf = 1 - low * 0.85, Cd = 0.5 * RHO * D * 0.95; for (let i = 0; i < 9; i++) { const xs = ((i + 0.5) / 9 - 0.5) * L, vl = v + r * xs, f = -Cd * vl * Math.abs(vl) * (L / 9) * cf; Y += f; Nz += f * xs; } Nz -= r * 2.2e10 * cf * 0.06;
    // propeller
    const n = s.rpm / 60, nD = n * PROP.D; let T = 0; if (Math.abs(n) > 0.01) { const J = clamp((u * (1 - PROP.w)) / nD, -0.6, 1.05); const kt = PROP.k[0] + PROP.k[1] * J + PROP.k[2] * J * J; T = RHO * n * Math.abs(n) * PROP.D ** 4 * kt * (n > 0 ? 1 : 0.62); X += T * (1 - PROP.tP); if (n < 0) { Y -= T * -0.045 * -1; Nz += T * -0.045 * 0.48 * L * -1 * -1; } }
    // rudder in the propeller race
    const wR = 1 - PROP.w, uP = u * wR; const race = T > 0 ? Math.sqrt(Math.max(0, uP * uP + (8 * T) / (Math.PI * RHO * PROP.D * PROP.D))) : Math.abs(uP); const uR = n > 0 ? RUD.eps * Math.sqrt(RUD.eta * (Math.max(uP, 0) + RUD.kap * (race - Math.max(uP, 0))) ** 2 + (1 - RUD.eta) * uP * uP) : uP * 0.7; const vR = 0.45 * (v + RUD.lR * r * L); const del = (s.rudder * Math.PI) / 180, aR = del + Math.atan2(vR, Math.max(Math.abs(uR), 0.3)) * (u >= -0.2 ? 1 : -0.4); const FN = 0.5 * RHO * RUD.A * RUD.f * (uR * uR + vR * vR) * Math.sin(clamp(aR, -0.7, 0.7)) * Math.sign(uR || 1);
    X -= (1 - RUD.tR) * Math.abs(FN * Math.sin(del)); const YR = -(1 + RUD.aH) * FN * Math.cos(del); Y += YR; Nz += -(RUD.x + RUD.aH * RUD.xH) * L * FN * Math.cos(del) * -1 * -1;
    // tunnel thrusters lose their grip as the hull gathers way
    const eff = clamp(1 - (Math.abs(u) / (THR_MAX_KN * KN)) ** 2), Fb = (s.bow / 100) * 5.6e5 * eff, Fs = (s.stern / 100) * 4.4e5 * eff; Y += Fb + Fs; Nz += (Fb * 0.41 - Fs * 0.42) * L;
    // wind on hull and stacks, wave drift and added resistance
    const sp = Math.sin(s.psi), cp = Math.cos(s.psi), wx = w.windTo[0] * w.windMs * (0.55 + 0.45 * w.shelter), wz = w.windTo[1] * w.windMs * (0.55 + 0.45 * w.shelter); const wf = wx * sp - wz * cp - u, wsd = wx * cp + wz * sp - v, W2 = Math.hypot(wf, wsd); X += 0.5 * 1.23 * 1250 * 0.8 * wf * W2; const Yw = 0.5 * 1.23 * 7600 * 0.85 * wsd * W2; Y += Yw; Nz += Yw * L * (0.03 + 0.05 * (wf / (W2 + 0.1)) * -1);
    const hd = w.windTo[0] * sp - w.windTo[1] * cp, sd = w.windTo[0] * cp + w.windTo[1] * sp, Dw = RHO * G * w.hs * w.hs * B * 0.055; X += Dw * hd * (hd < 0 ? 1.3 : 0.5) * clamp(U / 4, 0.25, 1); Y += Dw * sd * 2.4; Nz += Dw * sd * hd * L * 0.12;
    this.contact = 0; const ext = this.ground(); X += ext[0]; Y += ext[1]; Nz += ext[2]; const an = this.tethers(dt); X += an[0]; Y += an[1]; Nz += an[2];
    const mm = 0.5 * RHO * L * L * D, Mu = (m0 + mx) * mm, Mv = (m0 + my) * mm, Iz = IzJ * mm * L * L; s.u += (X + Mv * v * r * 0.55) / Mu * dt; s.v += (Y - Mu * u * r) / Mv * dt; s.r += (Nz / Iz) * dt; s.u = clamp(s.u, -6, 13); s.v = clamp(s.v, -5, 5); s.r = clamp(s.r, -0.03, 0.03); if (!isFinite(s.u + s.v + s.r)) s.u = s.v = s.r = 0;
    s.psi += s.r * dt; s.x += (s.u * sp + s.v * cp) * dt; s.z += (-s.u * cp + s.v * sp) * dt; this.seaway(dt, YR + Yw);
  }
  // heave, pitch and roll from the pressure of the same surface the player sees
  seaway(dt, side) {
    const s = this.s, sim = this.game.sim, w = this.game.w, sn = Math.sin(s.psi), cs = Math.cos(s.psi); let F = 0, Mp = 0, Mr = 0; const smith = 1.02; let bowGap = 0;
    for (const k of this.stations) { const cx = s.x + sn * k.s, cz = s.z - cs * k.s, o = k.b * 0.62; const a = sim.height(cx + cs * o, cz + sn * o, false), b = sim.height(cx - cs * o, cz - sn * o, false); const e = (a + b) * 0.5 * smith; const dr = e - (s.heave + k.s * s.pitch); F += k.w * dr; Mp += k.w * k.s * dr; Mr += (a - b) * k.w * k.b * 0.31 * smith; if (k.s > 120) bowGap = Math.max(bowGap, a, b) - (s.heave + k.s * s.pitch) * 0 ; }
    const mh = M * 2.0, kh = RHO * G; this.wh += ((F * kh) / mh - this.wh * 0.46) * dt; const Ip = M * (0.25 * L) ** 2 * 1.95; this.wp += ((Mp * kh) / Ip - this.wp * 0.42) * dt; s.heave += this.wh * dt; s.pitch += this.wp * dt;
    const GM = 1.35, Ir = M * (0.38 * B) ** 2 * 1.2; const heel = (-side * 9 + M * s.u * s.r * 7) ; this.wr += ((-Mr * RHO * G * 0.55 - M * G * GM * s.roll + heel) / Ir - this.wr * 0.036 - this.wr * Math.abs(this.wr) * 1.1) * dt; s.roll += this.wr * dt; s.roll = clamp(s.roll, -0.5, 0.5); s.pitch = clamp(s.pitch, -0.2, 0.2);
    // peak-hold inclinometer, as on a real conning display
    if (Math.sign(this.wp) !== Math.sign(this._wp || 0)) this.peak.p = s.pitch; if (Math.sign(this.wr) !== Math.sign(this._wr || 0)) this.peak.r = s.roll; this._wp = this.wp; this._wr = this.wr;
    // bow: relative motion at the stem drives bow wave, slamming spray and shipped water
    const bs = 139, bx = s.x + sn * bs, bz = s.z - cs * bs, h = sim.height(bx, bz), y = s.heave + bs * s.pitch, rel = h - y, vel = (rel - (this.relP ?? rel)) / Math.max(dt, 1e-3); this.relP = rel; this.relV = (this.relV || 0) + (vel - (this.relV || 0)) * Math.min(1, dt * 6); this.rel = rel; const Uk = Math.max(0, s.u);
    const amp = 0.27 * Uk * Math.min(1, Uk / 5) + clamp(rel, 0, 9) * 0.42 * clamp(Uk / 5) + w.hs * 0.1 * clamp(Uk / 5); s.bowAmp += (Math.min(amp, 3.1) - s.bowAmp) * Math.min(1, dt * 1.6); this.cool = Math.max(0, (this.cool || 0) - dt); const hit = this.relV * clamp(0.42 + Uk / 9, 0.42, 1.3); this.gcool = Math.max(0, (this.gcool || 0) - dt);
    // a sea that will top the bulwark: it comes aboard in one piece, whatever the last slam did
    { const over = rel + Math.max(0, this.relV) * 0.55 - 7.6; if (over > 0 && rel > 5.4 && this.gcool <= 0) { this.gcool = 7; const k = clamp(0.55 + over * 0.22, 0.6, 1.7); if (this.game.spray) this.game.spray.burst(this.game.time, clamp(0.8 + over * 0.16, 0.8, 1.9), 1); if (this.game.onGreen) this.game.onGreen(k); } }
    if (hit > 1.6 && rel > 0.4 && this.cool <= 0) { const big = clamp((w.hs - 6) / 7), k = clamp((hit - 1.2) / (3.4 - 0.9 * big) + rel * 0.06, 0.25, 1.5 + 0.7 * big); this.slam = k; this.cool = 2.6; if (this.game.spray) this.game.spray.burst(this.game.time, k, 0.35 + 0.65 * clamp((k - 0.5) / 1.1)); if (this.game.onSlam) this.game.onSlam(k); }
    this.slam *= Math.exp(-dt * 0.9); this.green = Math.max(0, rel - 7.7);
  }
  // hull outline against quay walls, moles and banks
  ground() {
    const s = this.s, o = [0, 0, 0]; const [l0, c0] = worldToPort(s.x, s.z); if (c0 < -4200 || Math.abs(l0) > 2500) { this.quay = null; return o; } const a = s.psi - CH, sn = Math.sin(a), cs = Math.cos(a); let q = null;
    for (const x of [142, 120, 85, 45, 0, -45, -90, -130, -148]) for (const sd of [-1, 1]) { const y = sd * hb(Math.max(-149, x), 2), l = l0 + sn * x + cs * y, c = c0 + cs * x - sn * y; const g = land(l, c); if (!q || g.d < q.d) q = { d: g.d, n: g.n, p: g.p, side: sd, x }; const pen = 2.2 - g.d; if (pen > 0) { const nf = g.n[0] * sn + g.n[1] * cs, nr = g.n[0] * cs - g.n[1] * sn; const vf = s.u - s.r * y * 0, vs = s.v + s.r * x, vn = vf * nf + vs * nr; const f = Math.max(0, 1.5e6 * pen + 4e6 * Math.max(0, pen - 1.6) - 1.4e6 * vn); const tf = vf * -nr + vs * nf, mu = -clamp(tf * 1.5e6, -0.35 * f, 0.35 * f); const fx = nf * f - nr * mu * 1, fy = nr * f + nf * mu; o[0] += fx; o[1] += fy; o[2] += fy * x; this.contact = Math.max(this.contact, Math.abs(vn)); } }
    this.quay = q; if (this.contact > 0.7 && !this.bumped) { this.bumped = 3; if (this.game.onBump) this.game.onBump(this.contact); } if (this.bumped) this.bumped = Math.max(0, this.bumped - 1 / 30); return o;
  }
  tethers(dt) {
    const s = this.s, o = [0, 0, 0], sn = Math.sin(s.psi), cs = Math.cos(s.psi); const pull = (x, y, tx, tz, rest, k, max) => { const px = s.x + sn * x + cs * y, pz = s.z - cs * x + sn * y, dx = tx - px, dz = tz - pz, d = Math.hypot(dx, dz); if (d <= rest) return 0; const T = Math.min(max, k * (d - rest)); const fx = (dx * sn - dz * cs) / d, fy = (dx * cs + dz * sn) / d; o[0] += fx * T; o[1] += fy * T; o[2] += (fy * x - fx * y) * T; return T; };
    if (this.anchor) { const dep = this.game.depth; this.anchorLen = Math.min(this.anchorLen + 2.4 * dt, dep * 5 + 60); const reach = Math.sqrt(Math.max(1, this.anchorLen ** 2 - (dep + 18) ** 2)); this.anchorT = pull(134, this.anchor.side * 10, this.anchor.x, this.anchor.z, reach * 0.82, 6e4, 2.6e6); o[0] -= s.u * 1.2e5; o[1] -= s.v * 1.2e5; if (this.anchorT > 2.5e6) { const px = s.x + sn * 134, pz = s.z - cs * 134; this.anchor.x += (px - this.anchor.x) * 0.004; this.anchor.z += (pz - this.anchor.z) * 0.004; } }
    for (const m of this.lines) { m.rest = Math.max(m.len0 * 0.94, m.rest - 0.03 * dt); m.T = pull(m.x, m.y, m.tx, m.tz, m.rest, 3.2e5, 9e5); } if (this.lines.length) { o[0] -= s.u * 2.2e6; o[1] -= s.v * 2.6e6; o[2] -= s.r * 1.6e10; } return o;
  }
  // ---- orders; each returns a short message for the log line
  telegraph(d) { const p = this.order; this.order = clamp(this.order + d, 0, ORDERS.length - 1); if (p !== this.order && this.lines.length && this.order !== 4) { return 'Lines are still fast. Cast off first (M)'; } return null; }
  toggleAuto() { this.auto = !this.auto; this.setHdg = this.s.psi; this.ipsi = 0; if (!this.auto) this.helm = 0; return this.auto ? `Autopilot on, holding ${String(Math.round((((this.setHdg * 57.29578) % 360) + 360) % 360)).padStart(3, '0')}°` : 'Autopilot off, manual helm'; }
  toggleAnchor() {
    const s = this.s; if (this.anchor) { this.anchor = null; return 'Anchor aweigh'; } if (this.game.depth > 95) return `Too deep to anchor here (${Math.round(this.game.depth)} m)`; if (Math.abs(s.u) > 4 * KN) return 'Too fast to let go the anchor. Slow below 4 knots'; const sn = Math.sin(s.psi), cs = Math.cos(s.psi); this.anchor = { side: -1, x: s.x + sn * 134 - cs * 10, z: s.z - cs * 134 - sn * 10 }; this.anchorLen = this.game.depth + 20; return 'Port anchor let go';
  }
  toggleMooring() {
    const s = this.s; if (this.lines.length) { this.lines = []; return 'Cast off, all lines clear'; } const q = this.quay; if (!q || q.d > 32) return 'No quay within reach of the lines'; if (Math.hypot(s.u, s.v) > 0.7) return 'Too fast to pass lines. Slow below 1.4 knots'; const sn = Math.sin(s.psi), cs = Math.cos(s.psi); const out = []; for (const [x, k] of [[140, 34], [132, -46], [118, 0], [-126, 0], [-138, 46], [-147, -30]]) { const y = q.side * hb(Math.min(x, 128), 13) * 0.96, px = s.x + sn * x + cs * y, pz = s.z - cs * x + sn * y; const [l, c] = worldToPort(px + sn * k, pz - cs * k), g = land(l, c); if (g.d > 60) continue; const b = [g.p[0] - g.n[0] * 2.2, g.p[1] - g.n[1] * 2.2], [tx, tz] = portToWorld(b[0], b[1]); const d = Math.hypot(tx - px, tz - pz); out.push({ x, y, tx, tz, rest: d, len0: d, T: 0 }); } if (out.length < 3) return 'No quay within reach of the lines'; this.lines = out; this.order = 4; return `Moored, ${out.length} lines fast`;
  }
  distBerth() { const [l, c] = worldToPort(this.s.x, this.s.z); return Math.hypot(l - BERTH[0], c - BERTH[1]); }
}
