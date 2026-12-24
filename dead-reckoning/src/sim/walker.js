// First-person walking. Everything is solved in the ship's own frame, so the deck can heave and roll without any jitter:
// the player only ever feels it as tilted gravity.
import * as THREE from 'three';
import { clamp } from '../core/gp.js';
import { hb, DECK, FCS } from '../ship/hullform.js';
import { BR, ROOF, WH, LV, WX } from '../ship/outfit.js';
import { BASE, TIER, ROW, CL, BAYS } from '../ship/containers.js';
export const SPOTS = [
  { n: 'Bridge', p: [0.2, BR, 65.2], yaw: 0 }, { n: 'Starboard wing', p: [16.9 + WX, BR, 64.4], yaw: 0.25 }, { n: 'Port wing', p: [-16.9 - WX, BR, 64.4], yaw: -0.25 }, { n: 'Monkey island', p: [2.4, ROOF + 0.23, 64.6], yaw: 0 }, { n: 'Main deck', p: [16.9, DECK, 40], yaw: 0 }, { n: 'Container tops', p: [1.26, 40, -8], yaw: 0, top: true }, { n: 'Bow', p: [0.6, FCS, -141.5], yaw: 0 }, { n: 'Stern', p: [0, DECK, 148.2], yaw: Math.PI }, { n: 'Engine room', p: [8.45, 6.5, 68.2], yaw: Math.PI, er: true },
];
const RAD = 0.29, H = 1.78, STEP = 0.46;
const cut = (b, c) => { // axis-aligned box minus door opening
  if (b[0] >= c[3] || b[3] <= c[0] || b[1] >= c[4] || b[4] <= c[1] || b[2] >= c[5] || b[5] <= c[2]) return [b]; const o = []; let [x0, y0, z0, x1, y1, z1] = b;
  if (x0 < c[0]) { o.push([x0, y0, z0, c[0], y1, z1]); x0 = c[0]; } if (x1 > c[3]) { o.push([c[3], y0, z0, x1, y1, z1]); x1 = c[3]; } if (z0 < c[2]) { o.push([x0, y0, z0, x1, y1, c[2]]); z0 = c[2]; } if (z1 > c[5]) { o.push([x0, y0, c[5], x1, y1, z1]); z1 = c[5]; } if (y1 > c[4]) o.push([x0, c[4], z0, x1, y1, z1]); if (y0 < c[1]) o.push([x0, y0, z0, x1, c[1], z1]); return o;
};
export class Walker {
  constructor(game) {
    this.game = game; const ship = game.ship; this.p = new THREE.Vector3(...SPOTS[0].p); this.v = new THREE.Vector3(); this.yaw = 0; this.pitch = -0.12; this.eye = 1.68; this.knock = 0; this.ground = true; this.grab = null; this.ladder = null; this.near = null; this.bob = 0; this.er = false; this.lean = 0;
    let boxes = ship.boxes.concat(game.bridge.collide); const doors = [[-9.75, BR + 0.02, 69.15, -8.9, BR + 2.08, 70.15], [8.9, BR + 0.02, 69.15, 9.75, BR + 2.08, 70.15], [7.95, DECK + 0.02, 73, 8.95, DECK + 2.1, 78.4], [-9.8, 19.1, -120.9, -8.6, 21.3, -118.9], [8.6, 19.1, -120.9, 9.8, 21.3, -118.9]]; for (const d of doors) boxes = boxes.flatMap(b => cut(b, d));
    // stowed boxes: one collider per stack
    this.tops = []; for (const b of BAYS) for (let k = 0; k < b.n; k++) { const x = b.x0 + k * ROW, t = BASE + b.t[k] * TIER; boxes.push([x - 1.26, BASE - 0.2, -(b.s0 + CL), x + 1.26, t, -b.s0]); this.tops.push([x, t, -(b.s0 + CL / 2)]); }
    this.boxes = boxes; this.erBoxes = game.engineRoom.boxes; this.ramps = ship.ramps; this.erRamps = game.engineRoom.ramps; this.ladders = ship.ladders; const grid = bs => { const m = new Map(); bs.forEach(b => { for (let i = Math.floor(b[2] / 4); i <= Math.floor(b[5] / 4); i++) { let l = m.get(i); if (!l) m.set(i, (l = [])); l.push(b); } }); return m; }; this.g0 = grid(boxes); this.g1 = grid(this.erBoxes); const top = SPOTS.find(s => s.top); top.p = [...top.p]; top.p[1] = this.floorAt(top.p[0], top.p[2], 60, 60);
  }
  near4(z) { const g = this.er ? this.g1 : this.g0, i = Math.floor(z / 4); const o = []; for (let k = i - 1; k <= i + 1; k++) { const l = g.get(k); if (l) o.push(l); } return o; }
  floorAt(x, z, y, step = STEP, r = RAD * 0.55) {
    let f = -1e9; for (const l of this.near4(z)) for (const b of l) if (b[4] <= y + step && b[4] > f && x > b[0] - r && x < b[3] + r && z > b[2] - r && z < b[5] + r) f = b[4];
    for (const q of this.er ? this.erRamps : this.ramps) { const dx = q[3] - q[0], dz = q[5] - q[2], L2 = dx * dx + dz * dz; if (L2 < 0.01) continue; const t = ((x - q[0]) * dx + (z - q[2]) * dz) / L2; if (t < -0.04 || t > 1.04) continue; const side = Math.abs((x - q[0]) * dz - (z - q[2]) * dx) / Math.sqrt(L2); if (side > q[6] / 2 + 0.1) continue; const h = q[1] + (q[4] - q[1]) * clamp(t); if (h <= y + step + 0.25 && h > y - 0.9 && h > f) f = h; } return f;
  }
  solve(h) { // push the capsule out of walls
    const p = this.p; let hit = false; for (let it = 0; it < 3; it++) for (const l of this.near4(p.z)) for (const b of l) { if (b[4] <= p.y + STEP || b[1] >= p.y + h) continue; const cx = clamp(p.x, b[0], b[3]), cz = clamp(p.z, b[2], b[5]); let dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d >= RAD) continue; hit = true; if (d > 1e-5) { p.x = cx + (dx / d) * RAD; p.z = cz + (dz / d) * RAD; } else { const e = [p.x - b[0], b[3] - p.x, p.z - b[2], b[5] - p.z]; const m = Math.min(...e), i = e.indexOf(m); if (i === 0) p.x = b[0] - RAD; else if (i === 1) p.x = b[3] + RAD; else if (i === 2) p.z = b[2] - RAD; else p.z = b[5] + RAD; } } return hit;
  }
  goto(i) { const s = SPOTS[i]; this.er = !!s.er; this.p.set(...s.p); this.v.set(0, 0, 0); this.yaw = s.yaw; this.pitch = -0.1; this.knock = 0; this.ladder = null; this.release(); const f = this.floorAt(this.p.x, this.p.z, this.p.y + 0.3); if (f > -100) this.p.y = f; this.solve(H); return s.n; }
  get inCab() { const p = this.p; return !this.er && p.y > BR - 0.5 && p.y < ROOF && Math.abs(p.x) < WH.x2 && p.z > WH.zf && p.z < WH.za; }
  forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }
  update(dt, inp) {
    const g = this.game, s = g.state, w = g.w, p = this.p, v = this.v; const f = this.forward(), r = new THREE.Vector3(-f.z, 0, f.x);
    this.yaw += inp.lookX; this.pitch = clamp(this.pitch - inp.lookY, -1.45, 1.45); if (this.knock > 0) this.knock -= dt;
    // hands on a control: feet stay put
    if (this.grab) { this.operate(dt, inp); inp = { ...inp, mx: 0, mz: 0, jump: false }; }
    const run = inp.run ? 4.6 : 1.9; const want = new THREE.Vector3().addScaledVector(f, inp.mz).addScaledVector(r, inp.mx); if (want.lengthSq() > 1) want.normalize(); want.multiplyScalar(this.knock > 0 ? 0 : run);
    if (this.ladder) { const L = this.ladder; p.x += (L.x - L.nx * 0.34 - p.x) * Math.min(1, dt * 9); p.z += (L.z - L.nz * 0.34 - p.z) * Math.min(1, dt * 9); p.y += inp.mz * 1.7 * dt; v.set(0, 0, 0); this.bob += Math.abs(inp.mz) * dt * 5; if (p.y >= L.y1 - 0.02) { p.y = L.y1 + 0.02; p.x = L.x + L.nx * 0.45; p.z = L.z + L.nz * 0.45; this.ladder = null; } else if (p.y <= L.y0) { p.y = L.y0; this.ladder = null; } else if (inp.jump) this.ladder = null; this.eye += (1.6 - this.eye) * Math.min(1, dt * 6); return; }
    // gravity in deck axes
    const gx = Math.sin(s.roll) * 9.81, gz = Math.sin(s.pitch) * 9.81; const wet = this.er || this.inCab ? 0 : clamp(U_wet(g)); const grip = this.ground ? (this.knock > 0 ? 1.1 : 9 - 3.5 * wet) : 0.6;
    v.x += (want.x - v.x) * Math.min(1, grip * dt) + (this.ground ? gx * (this.knock > 0 ? 0.9 : 0.16) : 0) * dt; v.z += (want.z - v.z) * Math.min(1, grip * dt) + (this.ground ? gz * (this.knock > 0 ? 0.9 : 0.16) : 0) * dt;
    // wind pressure, lee side sheltered
    this.wind = 0; if (!this.er && !this.inCab) { const sp = Math.sin(s.psi), cp = Math.cos(s.psi), ax = w.windTo[0] * w.windMs - s.u * sp, az = w.windTo[1] * w.windMs + s.u * cp; const lx = ax * cp + az * sp, lz = -(ax * sp - az * cp), m = Math.hypot(lx, lz) || 1; const lee = this.blocked(p.x, p.y + 1.1, p.z, -lx / m, -lz / m, 5.5) ? 0.22 : 1; const gust = 0.8 + 0.35 * Math.sin(g.time * 1.7) * Math.sin(g.time * 0.63 + 1) + 0.15 * Math.sin(g.time * 4.1); const q = m * m * 0.0052 * lee * gust; this.wind = m * lee * gust; v.x += (lx / m) * q * dt * (this.knock > 0 ? 0.6 : 1); v.z += (lz / m) * q * dt * (this.knock > 0 ? 0.6 : 1); this.lean += (clamp(((lx * r.x + lz * r.z) / m) * q * 0.018, -0.12, 0.12) - this.lean) * dt * 2; } else this.lean *= 1 - dt * 2;
    // shipped water
    const dw = this.er || this.inCab ? null : g.green && g.green.at(p.x, p.y, p.z); if (dw && dw.d > 0.12) { v.z += (dw.v - v.z) * Math.min(1, dt * clamp(dw.d * 2.6, 0, 6)); if (dw.d > 0.55 && this.knock <= 0) { this.knockdown(); } }
    if (this.ground) { if (inp.jump && this.knock <= 0) { v.y = 3.1; this.ground = false; } else v.y = 0; } else v.y -= 9.81 * dt;
    const h = this.knock > 0 ? 0.6 : H; const n = Math.max(1, Math.ceil((Math.hypot(v.x, v.z) * dt) / 0.2)); for (let i = 0; i < n; i++) { p.x += (v.x * dt) / n; p.z += (v.z * dt) / n; if (this.solve(h)) { /* wall contact removes the normal part next step */ } }
    p.y += v.y * dt; const fl = this.floorAt(p.x, p.z, p.y); if (p.y <= fl + 0.001 || (this.ground && fl > p.y - 0.42)) { if (!this.ground && v.y < -9) this.knockdown(1.8); const up = fl - p.y; p.y += this.ground ? up * Math.min(1, dt * 16) : up; if (p.y < fl - 0.3) p.y = fl; this.ground = true; if (!this.wasGround && g.audio) g.audio.step(1); v.y = 0; } else this.ground = false; this.wasGround = this.ground;
    // over the side
    if (!this.er && p.y < 6) { g.say('Overboard. The crew hauled you back to the bridge'); this.goto(0); } if (this.er && p.y < -12) this.goto(8);
    const sp2 = Math.hypot(v.x, v.z); if (this.ground && sp2 > 0.4 && this.knock <= 0) { const b0 = Math.floor(this.bob / Math.PI); this.bob += sp2 * dt * 2.05; if (Math.floor(this.bob / Math.PI) !== b0 && g.audio) g.audio.step(clamp(sp2 / 4)); } const te = this.knock > 0.6 ? 0.34 : 1.68; this.eye += (te - this.eye) * Math.min(1, dt * (this.knock > 0 ? 7 : 2.6));
    this.portals(); this.look(inp);
  }
  blocked(x, y, z, dx, dz, dist) { for (let t = 0.5; t < dist; t += 0.5) { const px = x + dx * t, pz = z + dz * t; for (const l of this.near4(pz)) for (const b of l) if (px > b[0] && px < b[3] && pz > b[2] && pz < b[5] && y > b[1] && y < b[4]) return true; } return false; }
  knockdown(t = 2.6) { this.knock = t; this.release(); this.game.say('Knocked down by a sea'); if (this.game.audio) this.game.audio.splash(1); }
  portals() { const p = this.p; if (!this.er && p.y < DECK + 1 && p.x > 7.9 && p.x < 9 && p.z < 77.55 && p.z > 73) { this.er = true; p.z = Math.min(p.z, 77.3); } else if (this.er && p.y > DECK - 0.4 && p.z > 77.62) { this.er = false; p.z = 78.1; } if (this.er && this.game.engineRoom) p.x = clamp(p.x, -11.6, 11.6); }
  // what is within reach and in view
  look(inp) {
    this.near = null; const e = this.p.clone(); e.y += this.eye; const d = this.dir(); if (this.grab) { if (inp.use) this.release(); return; }
    if (this.inCab) { let best = 0.955; for (const c of this.game.bridge.controls) { const q = c.p.clone().sub(e), l = q.length(); if (l > 2.0) continue; const k = q.normalize().dot(d); if (k > best) { best = k; this.near = { label: c.label, c }; } } }
    if (!this.near && !this.er) for (const L of this.ladders) { const dx = this.p.x - L.x, dz = this.p.z - L.z; if (Math.hypot(dx, dz) < 0.95 && this.p.y > L.y0 - 0.3 && this.p.y < L.y1 + 0.3) { this.near = { label: this.p.y > L.y1 - 0.4 ? 'Climb down' : 'Climb ladder', L }; break; } }
    if (this.near && inp.use) { if (this.near.L) { const L = this.near.L; this.ladder = L; if (this.p.y > L.y1 - 0.4) this.p.y = L.y1 - 0.35; } else this.use(this.near.c); }
  }
  dir() { const c = Math.cos(this.pitch); return new THREE.Vector3(Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); }
  use(c) { const g = this.game; if (['auto', 'horn', 'anchor', 'mooring', 'wiper'].includes(c.id)) { g.command(c.id); return; } if (c.id === 'compass') { g.say(`Compass ${String(Math.round(((g.state.psi * 57.3) % 360 + 360) % 360)).padStart(3, '0')}°`); return; } this.grab = c; this.gt = 0; g.say(({ telegraph: 'W / S moves the telegraph, E lets go', wheel: 'A / D turns the wheel, E lets go' })[c.id] || 'A / D pushes the lever, E lets go'); }
  operate(dt, inp) { const d = this.game.dyn, c = this.grab.id; if (c === 'telegraph') { this.gt -= dt; if (Math.abs(inp.mz) > 0.4 && this.gt <= 0) { this.game.command(inp.mz > 0 ? 'ahead' : 'astern'); this.gt = 0.32; } if (Math.abs(inp.mz) < 0.2) this.gt = 0; } else if (c === 'wheel' || c === 'nfu') { if (Math.abs(inp.mx) > 0.1) { d.auto = false; d.helm = clamp(d.helm + inp.mx * 14 * dt, -35, 35); } } else if (c === 'bow') d.bowT = clamp(d.bowT + inp.mx * 60 * dt, -100, 100); else if (c === 'stern') d.sternT = clamp(d.sternT + inp.mx * 60 * dt, -100, 100); if (inp.x) { if (c === 'bow') d.bowT = 0; if (c === 'stern') d.sternT = 0; if (c === 'wheel' || c === 'nfu') d.helm = 0; } }
  release() { this.grab = null; }
  camera(cam, o) { // composed in ship space, then carried by the ship's matrix
    const g = this.game.ship.group; const e = this.p.clone(); const b = this.knock > 0 ? 0 : 1; e.y += this.eye + Math.sin(this.bob * 2) * 0.022 * b; const k = clamp(this.knock * 1.6, 0, 1); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch + k * 0.25, -this.yaw, -this.lean + k * 0.75, 'YXZ')); void o; cam.position.copy(e).applyMatrix4(g.matrixWorld); cam.quaternion.copy(g.quaternion).multiply(q);
  }
}
const U_wet = g => g.w.rain * 1.4 + g.w.hs * 0.05; void hb; void LV;
