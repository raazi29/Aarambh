// Moving things: escort tugs, an outbound coaster and the channel buoys. All of them ride the simulated waves.
import * as THREE from 'three';
import { CH, portToWorld, worldToPort } from '../shots.js';
import { tug, bulkShip } from './ships.js';
import { buoy } from './structures.js';
import { clamp } from '../core/gp.js';
export const BUOYS = [[-75, -1063, 1], [236, -1083, 0], [186, -563, 0]]; for (const c of [-3400, -2600, -1900, -260]) BUOYS.push([-118, c, 1], [118, c, 0]); BUOYS.push([-58, 80, 1], [128, -60, 0], [-90, 212, 1], [205, 170, 0], [-320, 306, 1], [118, 323, 0], [-560, 520, 1], [-400, 830, 1], [128, 800, 0], [-215, 1000, 1], [-190, 1500, 1], [-150, 2100, 1], [-160, 2900, 1]);
// [ship-relative placement per shot]: port frame l, c, heading offset, speed factor, bow wave
const PLACE = {
  3: [[30, -96, 0, 1]], 4: [[76, -344, 0.02, 1]], 5: [[142, 60, 0.03, 1], [6, -17, -0.06, 1]], 6: [[61, 586, -0.06, 1.35]], 7: [[-57, -790, 0.02, 1]], 8: [[95.5, 96, -2.05, 1.15, 0, 1.22], [-124, 330, 2.35, 1, 'coaster']], 1: [], 2: [],
};
export class Traffic {
  constructor(game) {
    this.game = game; const q = game.q; this.group = new THREE.Group(); this.list = [];
    this.tugs = [tug(game, 0x6a3a2d, 0), tug(game, 0x3c5a34, 1)]; this.coaster = bulkShip(game, { L: 118, B: 18, hull: 0x20262b }); for (const g of [...this.tugs, this.coaster]) { g.rotation.order = 'YXZ'; g.visible = false; this.group.add(g); }
    const refl = !!q.reflect; const mk = red => { const n = BUOYS.filter(b => !!b[2] === red).length; const m = new THREE.InstancedMesh(buoy(red), game.ship.uber, n); m.layers.enable(2); if (refl) m.layers.enable(3); m.frustumCulled = false; this.group.add(m); return m; }; this.red = mk(true); this.green = mk(false); this.bs = BUOYS.map(b => { const [x, z] = portToWorld(b[0], b[1]); return { x, z, red: !!b[2], y: 0, tx: 0, tz: 0 }; });
  }
  // place vessels for a reference shot; back(k) rewinds them k seconds so wakes develop
  shot(n, S) {
    this.list = []; let t = 0; for (const p of PLACE[n] || []) { const [x, z] = portToWorld(p[0], p[1]); const co = p[4] === 'coaster'; const g = co ? this.coaster : this.tugs[t++]; const psi = CH + p[2], sc = p[5] || 1; g.scale.setScalar(sc); this.list.push({ g, x, z, x1: x, z1: z, psi, u: S.sog * 0.5144 * p[3], L: co ? 118 : 31 * sc, B: co ? 18 : 11.4 * sc, co, y: 0, pit: 0, rol: 0 }); }
    for (const g of [...this.tugs, this.coaster]) g.visible = this.list.some(l => l.g === g); this.S = S;
  }
  back(k) { const s = this.S.sog * 0.5144; for (const v of this.list) { const sp = Math.max(v.u, s * 0.6); v.x = v.x1 - Math.sin(v.psi) * sp * k; v.z = v.z1 + Math.cos(v.psi) * sp * k; } }
  wakes() { return this.list.slice(0, 3).map(v => ({ x: v.x, z: v.z, psi: v.psi, u: v.u, L: v.L, B: v.B, bowAmp: v.co ? 0.7 : clamp(0.16 * v.u, 0, 0.95), kappa: 0, wash: v.co ? 0.5 : 1.1, stem: v.L / 2 - (v.co ? 4 : 1.2) })); }
  // interactive mode: tugs keep station near the ship while she is in harbour waters
  update(dt, s) {
    const [l, c] = worldToPort(s.x, s.z); const near = c > -2600 && c < 2600 && Math.abs(l) < 900; if (near && this.list.length < 2) { this.list = this.tugs.map((g, i) => ({ g, x: s.x + (i ? -1 : 1) * Math.cos(s.psi) * 80, z: s.z + (i ? -1 : 1) * Math.sin(s.psi) * 80, psi: s.psi, u: s.u, L: 31, B: 11.4, y: 0, pit: 0, rol: 0, off: i ? [-62, 70] : [62, -30] })); this.tugs.forEach(g => { g.visible = true; g.scale.setScalar(1); }); }
    if (!near && c < -3200 && this.list.length) { this.list = []; for (const g of [...this.tugs, this.coaster]) g.visible = false; }
    for (const v of this.list) { if (v.co) { v.x += Math.sin(v.psi) * v.u * dt; v.z -= Math.cos(v.psi) * v.u * dt; continue; } if (!v.off) { const dx = v.x - s.x, dz = v.z - s.z; v.off = [dx * Math.cos(s.psi) + dz * Math.sin(s.psi), dx * Math.sin(s.psi) - dz * Math.cos(s.psi)]; if (Math.abs(v.off[0]) < 34) v.off[0] = 34 * Math.sign(v.off[0] || 1); }
      const tx = s.x + Math.cos(s.psi) * v.off[0] + Math.sin(s.psi) * v.off[1], tz = s.z + Math.sin(s.psi) * v.off[0] - Math.cos(s.psi) * v.off[1]; const dx = tx - v.x, dz = tz - v.z; const along = dx * Math.sin(v.psi) - dz * Math.cos(v.psi), side = dx * Math.cos(v.psi) + dz * Math.sin(v.psi); const want = clamp(s.u + along * 0.08, 0, 7); v.u += clamp(want - v.u, -0.35 * dt, 0.35 * dt); let dp = s.psi + clamp(side * 0.02, -0.5, 0.5) - v.psi; dp = Math.atan2(Math.sin(dp), Math.cos(dp)); v.psi += clamp(dp, -0.22 * dt, 0.22 * dt); v.x += Math.sin(v.psi) * v.u * dt; v.z -= Math.cos(v.psi) * v.u * dt; }
  }
  // pose everything on the water, render space = world - origin
  pose(o, dt, snap) {
    const h = (x, z) => this.game.sim.height(x, z), k = snap ? 1 : 1 - Math.exp(-dt * 3.2);
    for (const v of this.list) { const sn = Math.sin(v.psi), cs = Math.cos(v.psi), a = v.L * 0.36, w = v.B * 0.4; const f = h(v.x + sn * a, v.z - cs * a), b = h(v.x - sn * a, v.z + cs * a), r = h(v.x + cs * w, v.z + sn * w), l = h(v.x - cs * w, v.z - sn * w); v.y += ((f + b + r + l) / 4 - v.y) * k; v.pit += (Math.atan2(f - b, 2 * a) * 0.8 + (v.co ? 0 : v.u * 0.006) - v.pit) * k; v.rol += (Math.atan2(l - r, 2 * w) * 0.6 - v.rol) * k; v.g.position.set(v.x - o.x, v.y, v.z - o.z); v.g.rotation.set(v.pit, -v.psi, -v.rol); }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1.5, 1.5, 1.5); let i = 0, j = 0; const cam = this.game.cam.position; for (const b of this.bs) { const x = b.x - o.x, z = b.z - o.z; const d = Math.hypot(x - cam.x, z - cam.z); if (d < 2500) { const y0 = h(b.x, b.z), d1 = h(b.x + 2.5, b.z), d2 = h(b.x, b.z + 2.5); b.y += (y0 - b.y) * k; b.tz += (Math.atan2(d1 - y0, 2.5) - b.tz) * k; b.tx += (-Math.atan2(d2 - y0, 2.5) - b.tx) * k; } q.setFromEuler(e.set(b.tx, 0.7, b.tz)); m.compose(new THREE.Vector3(x, b.y, z), q, one); if (b.red) this.red.setMatrixAt(i++, m); else this.green.setMatrixAt(j++, m); } this.red.instanceMatrix.needsUpdate = this.green.instanceMatrix.needsUpdate = true;
    const u = this.game.ocean.u; for (let n = 0; n < 4; n++) { const v = this.list[n]; if (v) { u.uTug.value[n].set(v.x - o.x, v.z - o.z, Math.sin(v.psi), Math.cos(v.psi)); u.uTugD.value[n].set(v.L / 2 - 0.3, v.B / 2 - 0.35, 0, 0); } else u.uTugD.value[n].set(0, 0, 0, 0); }
  }
}
