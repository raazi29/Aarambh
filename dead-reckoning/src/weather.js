// Weather model: one wind slider drives sea, cloud, rain, haze and light. Clock drives the sun.
import * as THREE from 'three';
const tab = (T, x) => { if (x <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const a = T[i - 1], b = T[i], t = (x - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t; } return T[T.length - 1][1]; };
export const HS = [[0, 0.05], [3, 0.12], [7, 0.3], [11, 0.8], [14, 1.3], [16.5, 1.5], [21.5, 2.2], [27.5, 3.7], [32, 4.8], [34, 5.2], [37, 5.5], [44, 7], [52, 9], [60, 11.5], [66, 14], [80, 15.5]];
const FORCE = [1, 3.5, 6.5, 10.5, 16.5, 21.5, 27.5, 34.5, 40.5, 47.5, 55.5, 63.5];
export const force = k => { let f = 0; while (f < 12 && k >= FORCE[f]) f++; return f; };
export const FORCE_KTS = [0, 2, 5, 9, 13.5, 19, 24.5, 30.5, 37, 44, 52, 60, 68];
export const SEA_NAME = hs => hs < 0.15 ? 'CALM' : hs < 0.6 ? 'SMOOTH' : hs < 1.3 ? 'SLIGHT' : hs < 2.6 ? 'MODERATE' : hs < 6 ? 'ROUGH' : hs < 9 ? 'HIGH' : hs < 14 ? 'VERY HIGH' : 'PHENOMENAL';
const NAMES = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = d => NAMES[Math.round((((d % 360) + 360) % 360) / 22.5) % 16];

export class Weather {
  constructor() { this.kts = 18; this.target = 18; this.from = 45; this.hour = 6.2; this.shelter = 1; this.sunDir = new THREE.Vector3(); this.over = {}; this.flash = 0; this.flashAz = 0; this.gust = 0; this.compute(); }
  sun() {
    const o = this.over, lat = 51.95 * Math.PI / 180, dec = 18 * Math.PI / 180, H = (this.hour - 0.95 - 12) * 15 * Math.PI / 180;
    let el = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)); let az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H));
    if (o.sunAz !== undefined) az = o.sunAz * Math.PI / 180; if (o.sunEl !== undefined) el = o.sunEl * Math.PI / 180;
    this.sunEl = el; this.sunAz = az; this.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  }
  compute() {
    const k = this.kts, o = this.over; this.sun();
    this.windMs = k * 0.5144; const to = (this.from + 180) * Math.PI / 180; this.windTo = [Math.sin(to), -Math.cos(to)];
    this.force = force(k); this.hsOpen = tab(HS, k); this.hs = o.hs ?? this.hsOpen * this.shelter; this.young = 1; { const r = THREE.MathUtils.smoothstep(this.hs, 1.8, 4.6); this.tp = Math.max(2.2, (3.9 - 0.62 * r + 0.22 * THREE.MathUtils.smoothstep(this.hs, 5.5, 13)) * Math.sqrt(Math.max(this.hs, 0.12))); this.tail = 0.5 - 0.04 * r; this.smax = 9 + 11 * r; this.cross = 0.66 - 0.2 * r; this.crossA = 0.95 - 0.33 * r; }
    const storm = THREE.MathUtils.smoothstep(k, 26, 60); this.storm = storm; const low = 1 - THREE.MathUtils.smoothstep(this.sunEl, 0.05, 0.45);
    this.sunE = 21; this.mie = 4e-6 * (1.3 + low * 2.2 + storm * 1.2);
    this.cover = tab([[0, 0.44], [12, 0.62], [18, 0.70], [33, 0.78], [45, 0.9], [60, 1.0]], k); this.cdens = tab([[0, 0.4], [18, 0.5], [33, 0.7], [60, 2.0]], k); this.cbase = tab([[0, 1700], [18, 1400], [33, 1200], [60, 560]], k); this.cthick = tab([[0, 700], [14, 1100], [33, 1400], [60, 1900]], k);
    this.csoft = 0.42 + 0.08 * storm; this.cerode = 0.42 + 0.06 * storm; this.cscale = 0.64 + 0.16 * storm; this.roll = tab([[0, 0.4], [33, 1.2], [60, 4]], k); this.ctype = 0.6; this.cirrus = tab([[0, 0.5], [18, 0.8], [30, 0.9], [60, 0.5]], k); this.chaze = tab([[0, 1 / 56000], [33, 1 / 52000], [60, 1 / 18000]], k); this.chazeMix = 0.3 + THREE.MathUtils.smoothstep(k, 18, 33) * 0.35; this.shaft = tab([[0, 0.25], [18, 0.25], [33, 0.8], [60, 0.3]], k);
    this.rain = tab([[0, 0], [29, 0], [34, 0.28], [44, 0.55], [60, 0.95], [70, 1]], k); this.hazeD = tab([[0, 3.2e-5], [18, 4e-5], [33, 5.0e-5], [44, 7e-5], [52, 1.1e-4], [66, 2.1e-4]], k);
    this.gloom = THREE.MathUtils.smoothstep(o.cover ?? this.cover, 0.55, 0.9) * THREE.MathUtils.smoothstep(k, 20, 32); this.grey = 0.40 + 0.35 * this.gloom; this.mood = 0.3 + 0.6 * this.gloom; this.scon = 0.1 + 0.25 * this.gloom * (1 - 0.85 * storm); this.beam = 0.04 + 0.9 * this.gloom * (1 - storm) * (1 - storm); this.glow = 0.9 * low * (1 - this.gloom) * (1 - storm); this.grade = 0.45 * low * (1 - this.gloom) * (1 - storm); this.wakeK = 1; this.fill = 1 + 0.25 * low * (1 - this.gloom) + 0.3 * storm; this.key = 1 + 0.9 * low * (1 - this.gloom) * (1 - storm); this.gap = 0.3 * this.gloom * (1 - storm); this.massP = 0; this.disc = 0; this.lift = 1; this.mass = 0.9 * this.gloom * (1 - 0.35 * storm); this.ray = 1.2 * this.gloom * (1 - storm) * (1 - storm); this.halo = 1.6 * low * (1 - 0.8 * this.gloom) * (1 - storm); this.chaze *= 1 - 0.6 * this.gloom * (1 - storm); this.chazeMix += 0.2 * this.gloom; this.skyK = 0.56 - 0.14 * this.gloom + 0.03 * storm; this.lightning = THREE.MathUtils.smoothstep(k, 40, 58); this.rays = 0.09 * (1 - storm * 0.6); this.expo = 7.6 - 1.4 * this.gloom - 2.4 * storm; this.sat = 1.1 - storm * 0.25; this.con = 1.70 - 0.18 * storm; const cool = THREE.MathUtils.smoothstep(k, 20, 34); this.tintS = [0.965, 1.0, 1.045]; this.tintH = [1.0 - cool * 0.012, 1.0, 0.985 + cool * 0.03]; { const g = low * (1 - this.gloom), m = (a, b) => a + (b - a) * g; this.sat = m(this.sat, 1.27); this.tintS = [m(this.tintS[0], 0.965), 1, m(this.tintS[2], 1.05)]; this.tintH = [m(this.tintH[0], 1.012), m(1, 0.998), m(this.tintH[2], 0.985)]; } this.reflK = 0.54; this.body = [0.0095 + 0.004 * storm, 0.034 - 0.005 * storm, 0.043 - 0.006 * storm]; { const v = 1 - 0.5 * storm; this.sss = [0.022, 0.21 * v, 0.175 * v]; }
    this.foamAmt = tab([[0, 0], [12, 0.001], [20, 0.010], [34, 0.016], [45, 0.10], [55, 0.26], [66, 0.45]], k * Math.sqrt(this.shelter)); this.streak = tab([[0, 0], [30, 0], [37, 0.25], [46, 0.75], [54, 1.05], [66, 1.4]], k); this.night = 1 - THREE.MathUtils.smoothstep(this.sunEl, -0.12, 0.06);
    // breaking threshold on the smallest eigenvalue of the displacement jacobian
    this.brk = [tab([[0, 0.3], [8, 0.5], [14, 0.60], [18, 0.585], [24, 0.59], [34, 0.572], [44, 0.655], [52, 0.69], [66, 0.72]], k), 0, 1.7, tab([[0, 8], [33, 12], [66, 16]], k)]; this.brk[1] = this.brk[0] - tab([[14, 0.08], [34, 0.12], [66, 0.17]], k); // percentiles of the measured jacobian: about 0.3 % breaking at 14 kt, 3 % at 34 kt, 12 % at 66 kt
    { const g = o.grade ?? this.grade, m = (a, b) => a.map((v, i) => v + (b[i] - v) * g); this.tintS = m(this.tintS, [0.915, 1.0, 0.975]); this.tintH = m(this.tintH, [1.015, 1.0, 0.93]); this.sat *= 1 + 0.12 * g; }
    for (const n in o) if (n in this && !['sunAz', 'sunEl'].includes(n)) this[n] = o[n];
  }
  hsFor(k) { return tab(HS, k) * this.shelter; }
  update(dt) {
    const d = this.target - this.kts; if (Math.abs(d) > 0.01) this.kts += Math.sign(d) * Math.min(Math.abs(d), dt * (1.2 + Math.abs(d) * 0.12)); this.compute();
  }
}
