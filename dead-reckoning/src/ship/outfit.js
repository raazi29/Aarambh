// Everything bolted to the hull: decks, hatches, lashing bridges, foredeck gear, superstructure, funnel, masts, boats.
// Ship space: x starboard, y up from the waterline, z aft (z = -s).
import * as THREE from 'three';
import { hb, DECK, FCS } from './hullform.js';
import { topY } from './hull.js';
import { BAYS, CL, ROW, BASE } from './containers.js';
export const LV = k => DECK + k * 3.7143; // deck levels: 0 main deck ... 7 bridge deck (39.0)
export const WX = 4; // how far the wing tips stand outboard of the hull side, for the docking view
export const BR = LV(7), ROOF = BR + 3.05;
const RED = 0x733d36, REDK = 0x59302a, WHT = 0xdcdedb, GRY = 0x7d8488, DGRN = 0x34483f, DECKR = 0x6b3d35, BLK = 0x17191b, NAVY = 0x1c2f3e;

function decks(b) {
  // main deck and forecastle deck plates follow the hull
  const strip = (s0, s1, n, y, inset, mat, c) => { let p = null; for (let i = 0; i <= n; i++) { const s = s0 + ((s1 - s0) * i) / n, w = Math.max(0.02, hb(s, y) - inset); if (p) b.quad([-p.w, y, -p.s], [p.w, y, -p.s], [w, y, -s], [-w, y, -s], mat, c); p = { s, w }; } };
  strip(-149.9, 116, 60, DECK, 0.03, 'deck', DECKR); strip(112.5, 148.6, 30, FCS, 0.05, 'deck', DECKR);
  b.collide(0, DECK - 0.25, 17, 37, 0.5, 266); b.collide(0, FCS - 0.25, -130.5, 37, 0.5, 36);
  // step between the decks
  b.quad([-hb(112.5, FCS), DECK, -112.5], [hb(112.5, DECK), DECK, -112.5], [hb(112.5, FCS), FCS, -112.5], [-hb(112.5, FCS), FCS, -112.5], 'paint', RED); b.collide(0, 16.1, -113, 34, 6.1, 0.3); for (const sd of [-1, 1]) { const x = sd * (hb(112, DECK) - 0.95); b.stair(x, DECK, -106.4, x, FCS, -112.45, 0.9, { scolor: 0x8a4336, color: 0x6b352b }); }
}
function sideRails(b) {
  for (const sd of [-1, 1]) {
    // sheer-strake rail along the passageway
    const pts = []; for (let s = -149.5; s <= 108; s += 5.15) pts.push([sd * (hb(s, DECK) - 0.16), DECK, -s]);
    b.rail(pts, { h: 1.1, bars: 3, sp: 2.6, color: 0x7a3a2e, mat: 'paint', r: 0.028 }); b.box(sd * 0, 0, 0, 0.001, 0.001, 0.001, 'paint', RED);
    // deck pipes and vents along the passage
    for (const [dx, y, r, c] of [[2.6, 13.35, 0.11, 0x6d3127], [2.9, 13.6, 0.08, 0x8b8f90], [2.75, 15.35, 0.07, 0x6d3127]]) { const q = []; for (let s = -142; s <= 106; s += 12) q.push([sd * (hb(s, DECK) - dx), y, -s]); b.path(q, r, 'paint', c, 6); }
  }
  b.rail([[-hb(-149.8, DECK) + 0.1, DECK, 149.75], [hb(-149.8, DECK) - 0.1, DECK, 149.75]], { h: 1.1, sp: 2, color: 0x7a3a2e, mat: 'paint' });
}
const stackTop = (bay, k) => (bay.t ? bay.t[k] : 5);
function hatches(b) {
  BAYS.forEach(y => {
    const z0 = -y.s0, z1 = -(y.s0 + CL), zc = (z0 + z1) / 2, hw = Math.min(14.9, ((y.n - 2) * ROW) / 2 - 0.05);
    b.box(0, 14.1, zc, hw * 2, 2.2, CL + 0.7, 'paint', REDK, { solid: true }); b.box(0, 15.5, zc, hw * 2 + 0.35, 0.72, CL + 0.4, 'paint', RED, { solid: true });
    for (const sd of [-1, 1]) { for (let i = 0; i <= 8; i++) b.box(sd * (hw + 0.12), 14.1, z1 + 0.4 + (i * (CL - 0.8)) / 8, 0.28, 2.0, 0.09, 'paint', REDK, { solid: false }); // coaming stays
      // pedestals carry the outboard stacks over the side passage
      const xo = sd * (((y.n - 1) * ROW) / 2 + 0.9), xi = sd * (((y.n - 1) * ROW) / 2 - 0.95); for (const z of [z0 - 0.25, z0 - CL * 0.5, z1 + 0.25]) { b.box(xo, 14.35, z, 0.42, 2.7, 0.5, 'paint', RED); b.box(xo - sd * 0.9, 15.55, z, 2.5, 0.42, 0.42, 'paint', RED); b.bar(xo, 13.1, z, xo - sd * 1.0, 15.4, z, 0.09, 'paint', RED, 0); void xi; }
      b.box(xo, 15.72, zc, 0.34, 0.34, CL, 'paint', RED); b.box(xo - sd * 1.9, 15.72, zc, 0.3, 0.3, CL, 'paint', RED); }
  });
  // lashing bridges between the bays
  b.ladders = [];
  BAYS.forEach(y => {
    const s = y.s0 + CL + 1.2; if ((y.fwd && y.i === 11) || (!y.fwd && y.i === 0)) return; const z = -s, w = ((y.n - 1) * ROW) / 2 + 1.05, H = [18.5, 21.1]; if (hb(s, 13) < w - 0.5) return;
    for (const dz of [-0.55, 0.55]) for (let k = 0; k <= y.n; k++) { const x = -w + (k * 2 * w) / y.n; b.box(x, 17.1, z + dz, 0.2, 8.2, 0.2, 'paint', RED); }
    for (const h of [BASE - 0.1, ...H]) { b.box(0, h, z, 2 * w, 0.09, 1.25, 'paint', 0x6b352b, { solid: true }); for (const dz of [-0.6, 0.6]) { b.box(0, h - 0.12, z + dz, 2 * w, 0.24, 0.08, 'paint', RED); b.bar(-w, h + 1.05, z + dz, w, h + 1.05, z + dz, 0.025, 'paint', 0x8a4336, 4); b.bar(-w, h + 0.55, z + dz, w, h + 0.55, z + dz, 0.018, 'paint', 0x8a4336, 4); } }
    for (const sd of [-1, 1]) { for (const dz of [-0.55, 0.55]) { b.bar(sd * w, 13, z + dz, sd * w, 15.8, z - dz, 0.05, 'paint', RED, 4); b.bar(sd * w, 15.9, z + dz, sd * w, 18.4, z - dz, 0.05, 'paint', RED, 4); b.bar(sd * w, 18.5, z - dz, sd * w, 21, z + dz, 0.05, 'paint', RED, 4); } for (let i = 0; i < 24; i++) b.box(sd * (w - 0.35), 13.4 + i * 0.32, z, 0.4, 0.03, 0.05, 'paint', 0xa34f3e, { solid: false }); }
    for (const sd of [-1, 1]) b.ladders.push({ x: sd * (w - 0.35), z: z + 0.1, y0: 13, y1: 21.15, nx: 0, nz: -1 }); { const k = Math.max(1, Math.floor(y.n * 0.3)); for (const kk of [k, y.n - 1 - k]) { const x = -((y.n - 1) / 2) * ROW + kk * ROW, zt = z + 0.78, yt = BASE + stackTop(y, kk) * 2.605; b.ladders.push({ x, z: zt, y0: 21.15, y1: yt, nx: 0, nz: 1 }); for (const e of [-0.2, 0.2]) b.bar(x + e, 21.1, zt - 0.05, x + e, yt + 0.9, zt - 0.05, 0.022, 'galv', 0xb9bdbd, 6); for (let r = 0; r < (yt - 21.1) / 0.3; r++) b.bar(x - 0.2, 21.4 + r * 0.3, zt - 0.05, x + 0.2, 21.4 + r * 0.3, zt - 0.05, 0.014, 'galv', 0xb9bdbd, 5); } }
    for (let k = 0; k < y.n; k += 2) { const x = -w + ((k + 0.5) * 2 * w) / y.n; b.bar(x - 1.1, 15.9, z - 0.58, x + 1.1, 18.4, z - 0.58, 0.035, 'galv', 0x7e6a62, 4); b.bar(x + 1.1, 15.9, z + 0.58, x - 1.1, 18.4, z + 0.58, 0.035, 'galv', 0x7e6a62, 4); }
  });
  // stern frame that carries the last bay over the mooring deck
  const z = 149.2; for (let k = 0; k <= 14; k++) { const x = -16.4 + k * 2.343; b.box(x, 14.4, z, 0.36, 2.9, 0.5, 'paint', RED); if (k < 14) { b.bar(x, 13.1, z, x + 2.34, 15.6, z, 0.07, 'paint', REDK, 4); b.bar(x + 2.34, 13.1, z, x, 15.6, z, 0.07, 'paint', REDK, 4); } } b.box(0, 15.68, z, 33.4, 0.42, 0.6, 'paint', RED); b.box(0, 14.3, z - 0.2, 33, 0.14, 0.4, 'paint', RED);
}
function winch(b, x, z, ry, s = 1) {
  b.push(x, 0, z, ry, 0, 0, s); b.box(0, 0.16, 0, 4.6, 0.32, 2.0, 'paint', REDK); const drum = (dx, w, r, c, ro) => { b.cyl(dx, 1.15, 0, r, r, w, 18, 'paint', c, { rz: Math.PI / 2 }); for (const e of [-1, 1]) b.cyl(dx + (e * w) / 2, 1.15, 0, 0.98, 0.98, 0.09, 22, 'paint', 0x7f3a2b, { rz: Math.PI / 2 }); for (let i = 0; i < 9; i++) b.torus(dx - w / 2 + 0.1 + (i * (w - 0.2)) / 8, 1.15, 0, r + 0.02, 0.055, 'cloth', ro, { ry: Math.PI / 2, seg: 18, ts: 5 }); };
  drum(-1.15, 1.25, 0.62, 0x7f3a2b, 0xb9ad93); drum(0.45, 1.1, 0.62, 0x7f3a2b, 0xc4c0b4); b.cyl(1.75, 1.15, 0, 0.34, 0.46, 0.7, 16, 'steel', 0x8f8a82, { rz: Math.PI / 2 }); b.box(-2.15, 0.95, 0, 0.55, 1.4, 1.3, 'paint', 0x7f3a2b); b.cyl(-2.15, 1.75, 0.2, 0.3, 0.3, 0.7, 12, 'paint', 0x54616a); for (const dx of [-1.85, -0.35, 1.15]) b.box(dx, 0.7, 0, 0.16, 1.1, 1.1, 'paint', RED); b.collide(0, 0.8, 0, 4.6, 1.8, 2); b.pop();
}
const bitts = (b, x, y, z, ry = 0, c = 0x1b1d1f, top = 0xb98a1c) => { b.push(x, y, z, ry); b.box(0, 0.08, 0, 1.9, 0.16, 0.8, 'paint', REDK); for (const e of [-0.55, 0.55]) { b.cyl(e, 0.62, 0, 0.24, 0.24, 1.0, 14, 'paint', c); b.cyl(e, 1.14, 0, 0.3, 0.3, 0.09, 14, 'paint', top); } b.collide(0, 0.6, 0, 1.7, 1.2, 0.7); b.pop(); };
const roller = (b, x, y, z) => { b.cyl(x, y + 0.3, z, 0.36, 0.42, 0.6, 14, 'paint', REDK); b.cyl(x, y + 0.72, z, 0.27, 0.3, 0.3, 14, 'steel', 0x7d7770); b.collide(x, y + 0.4, z, 0.8, 0.9, 0.8); };
const vent = (b, x, y, z, h, r = 0.35, c = 0x7d3529) => { b.cyl(x, y + h / 2, z, r * 0.7, r * 0.7, h, 12, 'paint', c); b.cyl(x, y + h, z, r * 1.25, r * 1.25, 0.32, 14, 'paint', c); b.collide(x, y + h / 2, z, r * 1.6, h, r * 1.6); };

function foredeck(b) {
  const y = FCS; b.push(0, y, 0);
  winch(b, -6.6, -131.2, 0.18); winch(b, 6.6, -131.2, -0.18); winch(b, -7.6, -125.4, Math.PI + 0.1, 0.92); winch(b, 7.6, -125.4, Math.PI - 0.1, 0.92);
  // windlasses with chain running to the spurling pipes and hawse
  for (const sd of [-1, 1]) { b.push(sd * 3.4, 0, -134.6, 0); b.box(0, 0.15, 0, 2.6, 0.3, 2.4, 'paint', REDK); b.cyl(0, 1.15, 0, 0.85, 0.85, 0.6, 14, 'rusty', 0x6a4a3a, { rz: Math.PI / 2 }); b.cyl(-0.62, 1.15, 0, 1.12, 1.12, 0.26, 24, 'paint', 0x7f3a2b, { rz: Math.PI / 2 }); b.cyl(0.62, 1.15, 0, 1.12, 1.12, 0.26, 24, 'paint', 0x7f3a2b, { rz: Math.PI / 2 }); b.box(1.15, 0.9, 0, 0.5, 1.5, 1.4, 'paint', 0x7f3a2b); b.collide(0, 1, 0, 2.6, 2, 2.4); b.pop(); for (let i = 0; i < 17; i++) { const t = i / 16; b.torus(sd * (3.4 + t * 1.6), 1.25 - t * 1.0 + Math.sin(t * 3) * 0.1, -135.6 - t * 5.0, 0.17, 0.052, 'rusty', 0x5a4a40, { ry: 0.3 * sd, rx: 0.2, rz: i % 2 ? Math.PI / 2 : 0, seg: 10, ts: 5 }); } b.cyl(sd * 5.1, 0.25, -140.8, 0.62, 0.72, 0.5, 16, 'paint', REDK, { rx: -0.5 }); }
  for (const sd of [-1, 1]) { for (const [s, k] of [[121.8, 1.9], [126.6, 1.9], [133.2, 2.0], [139.4, 1.9]]) bitts(b, sd * (hb(s, FCS) - k), 0, -s, sd * 0.35 * ((s - 118) / 25)); for (const s of [124, 129.6, 136.2, 142]) roller(b, sd * (hb(s, FCS) - 1.5), 0, -s);
    for (let i = 0; i < 26; i++) { const s = 119.2 + i * 1.12; const w = hb(s, FCS + 0.5); if (w < 1.2) continue; const h = topY(s) - FCS - 0.06; const nx = sd * (w - 0.05); b.tri([nx, 0.0, -s], [sd * (w - 0.72), 0.0, -s], [sd * (hb(s, FCS + h) - 0.05), h, -s], 'paint', 0x7a3529); b.tri([nx, 0.0, -s - 0.02], [sd * (hb(s, FCS + h) - 0.05), h, -s - 0.02], [sd * (w - 0.72), 0.0, -s - 0.02], 'paint', 0x7a3529); }
    const cap = []; for (let s = 114; s <= 149.4; s += 1.4) cap.push([sd * (hb(s, topY(s) - 0.02) - 0.04), topY(s) - FCS, -s]); b.path(cap, 0.11, 'paint', RED, 6); for (let i = 1; i < cap.length; i++) { const p = cap[i - 1], q = cap[i]; b.collide((p[0] + q[0]) / 2, 0.6, (p[2] + q[2]) / 2, Math.abs(p[0] - q[0]) + 0.2, 1.4, 1.4); }
    vent(b, sd * 2.1, 0, -126.4, 1.5); vent(b, sd * 9.6, 0, -122.8, 1.3); b.box(sd * 11.2, 0.5, -121.6, 1.2, 1.0, 0.8, 'paint', 0x7f3a2b, { solid: true }); b.cyl(sd * 5.6, 0.6, -122, 0.22, 0.22, 1.2, 10, 'paint', 0xb03a22); }
  b.box(0, 0.55, -124.2, 2.0, 1.1, 1.5, 'paint', 0x7f3a2b, { solid: true }); b.box(0, 1.14, -124.2, 2.2, 0.1, 1.7, 'paint', REDK);
  // foremast: white tube with two platforms, ladder, lights and stays
  const mz = -128.2; b.cyl(0, 7.8, mz, 0.42, 0.56, 15.6, 20, 'white', WHT, { solid: true }); b.cyl(0, 17.4, mz, 0.17, 0.3, 4.2, 12, 'white', WHT); for (const [h, r] of [[9.4, 1.35], [15.3, 1.5]]) { b.cyl(0, h, mz, r, r, 0.1, 20, 'white', WHT); b.cyl(0, h - 0.45, mz, r * 0.9, 0.5, 0.8, 16, 'white', WHT, { open: true }); const ring = []; for (let i = 0; i <= 14; i++) ring.push([Math.cos((i / 14) * 6.283) * r, h, mz + Math.sin((i / 14) * 6.283) * r]); b.rail(ring, { h: 1.0, sp: 0.7, solid: false, r: 0.02 }); }
  for (const dx of [-0.22, 0.22]) b.bar(dx, 0, mz + 0.95, dx, 15.4, mz + 0.62, 0.025, 'white', WHT, 4); for (let i = 0; i < 48; i++) b.bar(-0.22, 0.3 + i * 0.32, mz + 0.95 - i * 0.0068, 0.22, 0.3 + i * 0.32, mz + 0.95 - i * 0.0068, 0.014, 'white', WHT, 4); for (let i = 0; i < 9; i++) b.torus(0, 2.6 + i * 1.5, mz + 1.05, 0.4, 0.018, 'white', WHT, { rx: Math.PI / 2, seg: 14, ts: 4 });
  b.bar(-1.5, 17.6, mz, 1.5, 17.6, mz, 0.05, 'white', WHT); b.cyl(0, 19.6, mz, 0.14, 0.14, 0.5, 10, 'black', BLK); b.sph(0, 15.9, mz - 0.8, 0.17, 'lamp', 0xfff0d0); b.cyl(0, 15.9, mz - 0.62, 0.2, 0.2, 0.34, 10, 'black', BLK);
  for (const [x, zz] of [[-9.5, -120.6], [9.5, -120.6], [-1.5, -146.5], [1.5, -146.5]]) b.bar(0, 15.2, mz, x, x * x > 9 ? 4.1 : 1.4, zz, 0.016, 'steel', 0x4a4d50, 4);
  b.collide(0, 0.7, -149.6, 6.4, 1.6, 1.4); // the plating closes across the stem
  b.bar(0, 0, -146.8, 0, 3.6, -146.8, 0.045, 'white', WHT); // jackstaff
  // breakwater
  const w = 14.2; const A = [-w, 0, -119.4], B = [w, 0, -119.4], C = [w - 1.9, 4.35, -121.2], D = [-w + 1.9, 4.35, -121.2]; { // plating with a doorway each side, so the crew can reach the bow
    const e = h => w - (1.9 * h) / 4.35, z = h => -119.2 - (1.8 * h) / 4.35, hd = 2.1; const plate = (a0, a1, b0, b1, h0, h1) => { b.quad([a0, h0, z(h0)], [a1, h0, z(h0)], [b1, h1, z(h1)], [b0, h1, z(h1)], 'paint', RED); b.quad([a1, h0, z(h0) - 0.2], [a0, h0, z(h0) - 0.2], [b0, h1, z(h1) - 0.2], [b1, h1, z(h1) - 0.2], 'paint', RED); };
    plate(-e(hd), e(hd), -e(4.35), e(4.35), hd, 4.35); plate(-e(0), -9.75, -e(hd), -9.75, 0, hd); plate(-8.65, 8.65, -8.65, 8.65, 0, hd); plate(9.75, e(0), 9.75, e(hd), 0, hd);
    for (const sd of [-1, 1]) { for (const x of [8.65, 9.75]) b.bar(sd * x, 0, z(0) - 0.1, sd * x, hd, z(hd) - 0.1, 0.13, 'paint', REDK); b.bar(sd * 8.6, hd, z(hd) - 0.1, sd * 9.8, hd, z(hd) - 0.1, 0.13, 'paint', REDK); } } b.bar(D[0], 4.35, -121.1, C[0], 4.35, -121.1, 0.12, 'paint', RED); for (const e of [[A, D], [B, C]]) b.bar(...e[0], ...e[1], 0.13, 'paint', RED); for (let i = -6; i <= 6; i++) { b.tri([i * 2.05, 0, -119.2], [i * 2.05, 0, -117.6], [i * 2.05, 3.9, -120.9], 'paint', REDK); b.tri([i * 2.05 + 0.03, 0, -117.6], [i * 2.05 + 0.03, 0, -119.2], [i * 2.05 + 0.03, 3.9, -120.9], 'paint', REDK); } for (let i = -5; i <= 5; i++) { if (i === 0) continue; for (const h of [1.5, 3.1]) b.cyl(i * 2.05 + 1.0, h, -119.4 - (h / 4.35) * 1.8 - 0.03, 0.17, 0.17, 0.04, 12, 'black', 0x120c0a, { rx: Math.PI / 2 - 0.39 }); } b.collide(0, 2.1, -119.9, 2 * w - 1, 4.2, 1.6);
  b.pop();
  // anchors in their bolsters
  for (const sd of [-1, 1]) { const s = 131.6, yy = 10.4, x = hb(s, yy); const n = new THREE.Vector3(1, -0.62, -0.42).normalize(); b.push(sd * (x - 0.3), yy, -s, 0, 0, 0, new THREE.Vector3(sd, 1, 1)); const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), 'YXZ'); b.cyl(0.35, -0.2, -0.1, 1.28, 1.72, 2.6, 26, 'paint', 0x1d2c46, { rx: q.x, ry: q.y, rz: q.z }); b.torus(0.35 + n.x * 1.3, -0.2 + n.y * 1.3, -0.1 + n.z * 1.3, 1.24, 0.13, 'rusty', 0x2a3550, { rx: q.x + Math.PI / 2, ry: q.y, rz: q.z, seg: 26 }); b.cyl(0.35 + n.x * 1.2, -0.2 + n.y * 1.2, -0.1 + n.z * 1.2, 1.1, 1.1, 0.3, 20, 'black', 0x0a0b0d, { rx: q.x, ry: q.y, rz: q.z });
    b.push(0.35 + n.x * 1.75, -0.2 + n.y * 1.75 - 0.2, -0.1 + n.z * 1.75, 0.38, 0, 0.42); b.box(-0.1, 0.7, 0, 0.36, 2.6, 0.42, 'rusty', 0x6f4b2f); b.box(0, -0.62, 0, 0.95, 0.72, 2.0, 'rusty', 0x74492a, { bev: 0.14 }); for (const e of [-1, 1]) { b.bar(0.22, -0.7, e * 0.78, 0.34, 1.05, e * 1.22, 0.24, 'rusty', 0x7a4d2c, 0, 0.17); b.tri([0.1, 0.5, e * 0.86], [0.62, 0.6, e * 1.04], [0.4, 1.75, e * 1.38], 'rusty', 0x7a4d2c); b.tri([0.62, 0.6, e * 1.04], [0.1, 0.5, e * 0.86], [0.4, 1.75, e * 1.38], 'rusty', 0x7a4d2c); b.box(0.38, 1.0, e * 1.2, 0.12, 1.3, 0.6, 'rusty', 0x7a4d2c, { rx: e * 0.25 }); } b.pop(); b.pop(); }
}

// ---- superstructure ------------------------------------------------------
const Zf = 64, Za = 78, HX = 13.6; // block front, aft, half width
function windowRow(b, x0, x1, y, z, n, out, w = 0.55, h = 0.75) { for (let i = 0; i < n; i++) { const x = x0 + ((i + 0.5) * (x1 - x0)) / n; b.box(x, y, z + out * 0.02, w + 0.16, h + 0.16, 0.07, 'white', 0xc9ccca); b.box(x, y, z + out * 0.06, w, h, 0.03, 'glass', 0x0d1418); } }
function sideWindows(b, z0, z1, y, x, n, out, w = 0.55, h = 0.75) { for (let i = 0; i < n; i++) { const z = z0 + ((i + 0.5) * (z1 - z0)) / n; b.box(x + out * 0.02, y, z, 0.07, h + 0.16, w + 0.16, 'white', 0xc9ccca); b.box(x + out * 0.06, y, z, 0.03, h, w, 'glass', 0x0d1418); } }
const door = (b, x, y, z, ry, c = 0xcfd2cf) => { b.push(x, y, z, ry); b.box(0, 1.02, 0.03, 0.98, 2.04, 0.08, 'white', 0xb9bdbb); b.box(0, 1.02, 0.08, 0.82, 1.86, 0.05, 'white', c, { bev: 0.02 }); b.box(0, 1.45, 0.115, 0.3, 0.34, 0.02, 'glass', 0x0d1418); b.box(0.3, 0.98, 0.13, 0.05, 0.16, 0.06, 'steel', 0x888888); b.pop(); };
const bulkhead = (b, x, y, z, s = 1) => { b.box(x, y, z, 0.24 * s, 0.16, 0.2, 'galv', 0x9a9a96); b.sph(x, y - 0.1, z, 0.1, 'lamp', 0xffd9a0, { seg: 8 }); };
function louver(b, x, y, z, w, h, ry, c = 0xb9a67e) { b.push(x, y, z, ry); b.box(0, 0, 0.02, w + 0.18, h + 0.18, 0.08, 'white', c); b.box(0, 0, 0.06, w, h, 0.03, 'black', 0x14130f); const n = Math.round(h / 0.17); for (let i = 0; i < n; i++) b.box(0, -h / 2 + ((i + 0.5) * h) / n, 0.1, w, 0.075, 0.04, 'white', c, { rx: 0.7 }); b.pop(); }

function superstructure(b) {
  // main block with a recessed base
  b.bb(-HX, DECK + 2.1, Zf, HX, BR - 0.35, Za, 'white', WHT, { solid: false }); b.bb(-HX, DECK, Zf, 7.98, DECK + 2.1, Za, 'white', WHT, { solid: false }); b.bb(8.92, DECK, Zf, HX, DECK + 2.1, Za, 'white', WHT, { solid: false }); b.bb(7.98, DECK, Zf, 8.92, DECK + 2.1, 74, 'white', WHT, { solid: false }); b.quad([7.98, DECK + 2.1, 74], [8.92, DECK + 2.1, 74], [8.92, DECK + 2.1, Za], [7.98, DECK + 2.1, Za], 'white', WHT); b.bb(7.98, DECK, 74, 8.92, DECK + 0.03, Za, 'deck', DGRN); // walls are re-registered for collision with the stairwell left open
  for (const y of [1, 2, 3, 4, 5, 6]) { b.box(0, LV(y), Zf - 0.03, 2 * HX + 0.05, 0.05, 0.05, 'white', 0xc4c7c4); for (const sd of [-1, 1]) b.box(sd * (HX + 0.03), LV(y), (Zf + Za) / 2, 0.05, 0.05, Za - Zf, 'white', 0xc4c7c4); }
  for (let k = 1; k < 7; k++) { windowRow(b, -HX + 1, HX - 1, LV(k) + 1.75, Zf, k === 6 ? 8 : 6, -1); for (const sd of [-1, 1]) sideWindows(b, Zf + 1.2, Za - 1.2, LV(k) + 1.75, sd * HX, 3, sd); }
  // bridge deck slab, wings with triangular brackets
  b.bb(-HX - 0.4, BR - 0.35, Zf - 2.4, HX + 0.4, BR, Za + 0.2, 'white', WHT, { solid: true }); b.bb(-HX - 0.35, BR, Zf - 2.35, HX + 0.35, BR + 0.02, Za + 0.15, 'deck', DGRN);
  const wz0 = Zf - 2.4, wz1 = Zf + 3.2, W = 18.3 + WX;
  for (const sd of [-1, 1]) {
    b.push(0, 0, 0, 0, 0, 0, new THREE.Vector3(sd, 1, 1)); b.bb(HX + 0.4, BR - 0.42, wz0, W, BR, wz1, 'white', WHT); b.bb(HX + 0.4, BR, wz0 + 0.05, W - 0.05, BR + 0.02, wz1 - 0.05, 'deck', DGRN); b.collide((HX + W) / 2 + 0.2, BR - 0.2, (wz0 + wz1) / 2, W - HX, 0.4, wz1 - wz0);
    // bracket: tapering box from the wing tip into the block
    for (const z of [wz0 + 0.5, wz1 - 0.9]) { b.quad([HX, BR - 4.6, z], [HX, BR - 0.4, z], [W - 0.4, BR - 0.4, z], [W - 0.4, BR - 1.0, z], 'white', WHT); b.quad([HX, BR - 4.6, z + 0.4], [W - 0.4, BR - 1.0, z + 0.4], [W - 0.4, BR - 0.4, z + 0.4], [HX, BR - 0.4, z + 0.4], 'white', WHT); b.quad([HX, BR - 4.6, z], [W - 0.4, BR - 1.0, z], [W - 0.4, BR - 1.0, z + 0.4], [HX, BR - 4.6, z + 0.4], 'white', WHT); }
    b.rail([[W, BR, wz1 - 0.05], [HX + 0.35, BR, wz1 - 0.05], [HX + 0.35, BR, Za + 0.1]], { h: 1.12 }); b.torus(W + 0.02, BR + 0.6, wz1 - 0.42, 0.27, 0.06, 'plastic', 0xe0521c, { ry: Math.PI / 2 }); b.pop();
  }
}
// aft balconies with switchback stairs, both sides of the funnel casing
function balconies(b) {
  for (const sd of [-1, 1]) {
    b.push(0, 0, 0, 0, 0, 0, new THREE.Vector3(sd, 1, 1)); const x0 = 6.6, x1 = HX, z0 = Za, zi = Za + 1.55, zo = Za + 2.75;
    for (let k = 1; k <= 7; k++) { const y = LV(k); const s = k < 7 ? WHT : WHT; b.bb(x0, y - 0.14, z0, x1, y, zi, 'white', s, { solid: true }); b.bb(x1 - 1.3, y - 0.14, zi, x1, y, zo, 'white', s, { solid: true }); b.bb(x0, y - 0.14, zi, x0 + 0.35, y, zo, 'white', s, { solid: true }); b.bb(x0, y, z0, x1, y + 0.015, zi, 'deck', DGRN); b.rail([[x0 + 1.35, y, zi], [x1 - 1.3, y, zi]], { h: 1.08, sp: 1.3 }); /* gap at the foot of the next flight */ if (k > 0) b.rail([[x0 + 0.05, y, zo], [x1 - 0.05, y, zo], [x1 - 0.05, y, z0 + 0.1]], { h: 1.08, sp: 1.3 }); door(b, 8.4, y, z0 - 0.02, 0); b.box(10.6, y + 1.75, z0 + 0.02, 0.7, 0.75, 0.06, 'white', 0xc9ccca); b.box(10.6, y + 1.75, z0 + 0.06, 0.55, 0.6, 0.03, 'glass', 0x0d1418); bulkhead(b, 9.4, y + 2.45, z0 + 0.12); bulkhead(b, 12.6, y + 2.45, z0 + 0.12); }
    if (sd < 0) door(b, 8.4, DECK, z0 - 0.02, 0); else { b.bb(7.9, DECK, z0 - 0.02, 7.98, DECK + 2.18, z0 + 0.06, 'white', 0xc6c9c6); b.bb(8.92, DECK, z0 - 0.02, 9.0, DECK + 2.18, z0 + 0.06, 'white', 0xc6c9c6); b.bb(7.9, DECK + 2.1, z0 - 0.02, 9.0, DECK + 2.18, z0 + 0.06, 'white', 0xc6c9c6); } b.box(11.6, DECK + 1.5, z0 + 0.1, 0.6, 0.8, 0.22, 'paint', 0xb02418); bulkhead(b, 9.6, DECK + 2.4, z0 + 0.12);
    for (let k = 0; k < 7; k++) b.stair(x0 + 0.45, LV(k), (zi + zo) / 2, x1 - 1.32, LV(k + 1), (zi + zo) / 2, 1.0);
    for (const x of [x0 + 0.1, x1 - 0.1]) b.box(x, (DECK + BR) / 2, zo - 0.05, 0.16, BR - DECK, 0.16, 'white', WHT);
    b.pop();
  }
}
function funnel(b) {
  const x = 6.4, z0 = Za, z1 = Za + 8.6, H = BR + 7.3, BE = 0xc6b083; b.bb(-x, DECK, z0, x, BR + 0.6, z1, 'white', WHT, { solid: true });
  b.bb(-3.6, BR + 0.6, z0 + 0.6, 3.6, H, z1 - 0.8, 'white', BE, { solid: true }); b.bb(-3.7, H - 1.15, z0 + 0.5, 3.7, H + 0.05, z1 - 0.7, 'black', 0x1b1d20); b.bb(-3.8, H + 0.05, z0 + 0.4, 3.8, H + 0.16, z1 - 0.6, 'black', 0x111214);
  for (const sd of [-1, 1]) { for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) louver(b, sd * 3.62, BR + 1.65 + j * 1.18, z0 + 2.6 + i * 2.5, 1.9, 0.86, (sd * Math.PI) / 2, BE); for (let j = 0; j < 4; j++) louver(b, sd * 1.75, BR + 1.65 + j * 1.18, z1 - 0.78, 2.6, 0.86, 0, BE); }
  for (const [px, pz, r, h] of [[-1.7, 2.2, 0.62, 2.1], [0, 2.4, 0.82, 2.7], [1.75, 2.2, 0.5, 1.9], [-1.3, 4.6, 0.36, 1.7], [0.3, 4.8, 0.36, 1.9], [1.6, 4.6, 0.3, 1.5]]) { b.cyl(px, H + h / 2, z0 + pz, r, r, h, 18, 'black', 0x131416); b.cyl(px, H + h, z0 + pz + 0.35 * r, r, r, r * 2.2, 18, 'black', 0x0e0f10, { rx: 1.05 }); }
  for (const sd of [-1, 1]) { b.rail([[sd * 3.7, H + 0.16, z0 + 0.5], [sd * 3.7, H + 0.16, z1 - 0.7]], { h: 1, sp: 1.4, solid: false }); for (let i = 0; i < 3; i++) b.box(sd * 5.2, BR + 1.0, z0 + 2 + i * 2.2, 1.4, 0.8, 1.3, 'galv', 0x9ea3a3, { solid: true }); }
  b.rail([[-x, BR + 0.6, z1], [x, BR + 0.6, z1]], { h: 1.05 }); for (const sd of [-1, 1]) b.rail([[sd * x, BR + 0.6, z0 + 0.6], [sd * x, BR + 0.6, z1]], { h: 1.05 });
  for (const p of [[-5.4, 0.16], [-5.0, 0.1], [5.3, 0.13]]) b.bar(p[0], DECK, z1 + 0.2, p[0], BR + 0.4, z1 + 0.2, p[1], 'white', 0xc9ccc9, 8);
  b.box(3.6, DECK + 1, z1 + 0.6, 1.5, 2, 0.9, 'galv', 0x596468, { solid: true }); b.box(1.6, DECK + 0.8, z1 + 0.6, 1.2, 1.6, 0.9, 'galv', 0x6a7378, { solid: true }); b.box(-2.6, DECK + 0.6, z1 + 0.6, 2, 1.2, 0.9, 'paint', 0x7f3a2b, { solid: true });
}
function boats(b) {
  for (const sd of [-1, 1]) {
    b.push(0, 0, 0, 0, 0, 0, new THREE.Vector3(sd, 1, 1)); const y = LV(1) + 0.4, zc = 72.2;
    // platform outboard of the block
    b.bb(HX, y - 0.16, 65.2, 18.4, y, 79.5, 'white', WHT, { solid: true }); b.bb(HX, y, 65.25, 18.35, y + 0.015, 79.45, 'deck', DGRN); b.rail([[HX, y, 65.25], [18.3, y, 65.25], [18.3, y, 67.4]], {}); b.rail([[18.3, y, 77.2], [18.3, y, 79.4], [HX, y, 79.4]], {}); for (const z of [65.6, 72, 78.9]) { b.box(18.1, (DECK + y) / 2, z, 0.26, y - DECK, 0.26, 'white', WHT, { solid: true }); b.bar(18.1, y - 1.9, z, 15.6, y - 0.15, z, 0.1, 'white', WHT, 0); }
    // davits
    for (const z of [68.6, 75.8]) { b.box(14.9, y + 0.5, z, 1.7, 1.0, 0.7, 'white', 0xd2d5d2, { solid: true }); b.bar(14.9, y + 0.6, z, 16.0, y + 4.6, z, 0.24, 'white', 0xd2d5d2, 0, 0.2); b.bar(16.0, y + 4.6, z, 18.1, y + 5.2, z, 0.2, 'white', 0xd2d5d2, 0, 0.17); b.bar(14.4, y + 0.9, z, 17.0, y + 4.8, z, 0.09, 'steel', 0x6a6f72, 6); b.bar(18.0, y + 5.15, z, 17.6, y + 3.9, z, 0.03, 'steel', 0x333638, 4); }
    b.box(14.7, y + 0.7, zc, 1.5, 1.4, 2.0, 'galv', 0x8c9292, { solid: true });
    // totally enclosed lifeboat
    b.push(17.45, y + 2.6, zc); const OR = 0xd4521c; b.sph(0, 0, 0, 1, 'plastic', OR, { seg: 24, sx: 1.35, sy: 1.28, sz: 4.35 }); b.sph(0, 0.35, 0.3, 1, 'plastic', 0xd95a20, { seg: 20, sx: 1.12, sy: 1.35, sz: 3.2 }); b.sph(0, 1.25, 1.9, 1, 'plastic', OR, { seg: 14, sx: 0.62, sy: 0.72, sz: 0.85 }); for (const e of [-1, 1]) { b.box(e * 0.5, 1.45, 1.55, 0.05, 0.3, 0.6, 'glass', 0x0b0f12, { rz: e * -0.3 }); for (let i = 0; i < 3; i++) b.box(e * 1.08, 0.65, -1.6 + i * 1.1, 0.06, 0.28, 0.42, 'glass', 0x0b0f12, { rz: e * -0.35 }); } b.box(0, -0.02, 0, 2.74, 0.16, 7.6, 'plastic', 0x2a2c2e, { bev: 0.07 }); b.box(0, -1.2, 0.2, 0.18, 0.5, 6, 'plastic', 0xb8481b); b.torus(0, -0.7, 4.0, 0.4, 0.07, 'steel', 0x55585a, {}); b.collide(0, 0, 0, 2.6, 2.6, 8.4); b.pop();
    // liferaft canisters
    for (let i = 0; i < 3; i++) { b.cyl(14.8, y + 0.75, 66.3 + i * 0.0 + (i > 1 ? 11.6 : i * 0.9), 0.32, 0.32, 1.3, 14, 'plastic', 0xe4e6e2, { rz: Math.PI / 2 }); }
    b.stair(14.6, DECK, 80.6, 14.6 + 0.001, y, 80.6 - 0.001 - 0, 0.01, { rails: false }); b.pop();
  }
}
// wheelhouse shell with real window openings, plus the monkey island above it
export const WH = { zf: Zf - 2.15, x1: 5.5, x2: 9.4, zs: 65.05, za: 73.4, sill: BR + 0.86, head: BR + 2.5 };
export function wheelhouseOutline() { const { zf, x1, x2, zs, za } = WH; return [[-x2, za], [-x2, zs], [-x1, zf], [x1, zf], [x2, zs], [x2, za]]; }
function wheelhouse(b, bi) {
  const o = wheelhouseOutline(), S0 = WH.sill, H0 = WH.head, top = ROOF; const t = 0.16; const W2 = 0xd9dbd8;
  const wall = (p, q, wins, door) => { // segment p->q (port to starboard order seen from above), wins: [[t0,t1]...] glazed spans in metres
    const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), ry = -Math.atan2(dz, dx); b.push(p[0], 0, p[1], ry); bi.push(p[0], 0, p[1], ry); const put = (x0, x1, y0, y1, solid = true) => { if (x1 - x0 < 0.01) return; b.bb(x0, y0, 0, x1, y1, t * 0.5, 'white', W2, { solid }); bi.bb(x0, y0, t * 0.5, x1, y1, t, 'clean', 0x34383d, { solid: false }); };
    if (!wins.length) put(-0.02, l + 0.02, BR, top); else { if (door) { put(-0.02, door[0], BR, S0); put(door[1], l + 0.02, BR, S0); } else put(-0.02, l + 0.02, BR, S0); put(-0.02, l + 0.02, H0, top); let x = -0.02; const seg = (a, c) => { if (door && door[0] >= a - 0.03 && door[1] <= c + 0.03) { put(a, door[0], S0, H0); put(door[1], c, S0, H0); put(door[0], door[1], BR + 2.08, H0); } else put(a, c, S0, H0); }; for (const w of wins) { seg(x, w[0]); x = w[1]; } seg(x, l + 0.02); b.collide(l / 2, (S0 + H0) / 2, t / 2, l, H0 - S0, t); }
    for (const w of wins) { // rounded steel frames with bolts, inside and out
      const fw = 0.075, r = 0.13; const fr = (B, z0, z1, mat, c) => { const x0 = w[0], x1 = w[1]; B.bb(x0, S0, z0, x0 + fw, H0, z1, mat, c, { solid: false }); B.bb(x1 - fw, S0, z0, x1, H0, z1, mat, c, { solid: false }); B.bb(x0, S0, z0, x1, S0 + fw, z1, mat, c, { solid: false }); B.bb(x0, H0 - fw, z0, x1, H0, z1, mat, c, { solid: false }); for (const [cx, cy, a] of [[x0 + fw + r, S0 + fw + r, Math.PI], [x1 - fw - r, S0 + fw + r, 1.5 * Math.PI], [x1 - fw - r, H0 - fw - r, 0], [x0 + fw + r, H0 - fw - r, Math.PI / 2]]) { const n = 6; for (let i = 0; i < n; i++) { const a0 = a + (i / n) * Math.PI / 2, a1 = a + ((i + 1) / n) * Math.PI / 2; const px = cx + (Math.cos(a + Math.PI / 4) > 0 ? r : -r), py = cy + (Math.sin(a + Math.PI / 4) > 0 ? r : -r); const A = [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r], C = [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r]; B.quad([px, py, z1], [A[0], A[1], z1], [C[0], C[1], z1], [px, py, z1], mat, c); B.quad([px, py, z0], [C[0], C[1], z0], [A[0], A[1], z0], [px, py, z0], mat, c); B.quad([A[0], A[1], z0], [C[0], C[1], z0], [C[0], C[1], z1], [A[0], A[1], z1], mat, c); } } };
      fr(b, -0.05, 0.05, 'paint', 0x7d8080); fr(bi, t - 0.03, t + 0.035, 'clean', 0x464a4e); { const gk = 0.018, x0 = w[0] + 0.075, x1 = w[1] - 0.075, y0 = S0 + 0.075, y1 = H0 - 0.075; bi.bb(x0, y0 + 0.13, t - 0.06, x0 + gk, y1 - 0.13, t + 0.037, 'rubber', 0x1c1e20, { solid: false }); bi.bb(x1 - gk, y0 + 0.13, t - 0.06, x1, y1 - 0.13, t + 0.037, 'rubber', 0x1c1e20, { solid: false }); bi.bb(x0 + 0.13, y0, t - 0.06, x1 - 0.13, y0 + gk, t + 0.037, 'rubber', 0x1c1e20, { solid: false }); bi.bb(x0 + 0.13, y1 - gk, t - 0.06, x1 - 0.13, y1, t + 0.037, 'rubber', 0x1c1e20, { solid: false }); for (const [cx, cy, a] of [[x0 + 0.13, y0 + 0.13, Math.PI], [x1 - 0.13, y0 + 0.13, 1.5 * Math.PI], [x1 - 0.13, y1 - 0.13, 0], [x0 + 0.13, y1 - 0.13, Math.PI / 2]]) for (let i = 0; i < 6; i++) { const P = (r, j) => [cx + Math.cos(a + (j / 6) * Math.PI / 2) * r, cy + Math.sin(a + (j / 6) * Math.PI / 2) * r, t + 0.037]; bi.quad(P(0.112, i), P(0.1305, i), P(0.1305, i + 1), P(0.112, i + 1), 'rubber', 0x1c1e20); } } for (let k = 0; k < 2; k++) { const n = Math.round((w[1] - w[0]) / 0.17); for (let i = 1; i < n; i++) bi.cyl(w[0] + (i * (w[1] - w[0])) / n, k ? H0 - 0.035 : S0 + 0.035, t + 0.04, 0.006, 0.006, 0.007, 6, 'clean', 0x3c4044, { rx: Math.PI / 2 }); const m = Math.round((H0 - S0) / 0.17); for (let i = 1; i < m; i++) bi.cyl(k ? w[1] - 0.035 : w[0] + 0.035, S0 + (i * (H0 - S0)) / m, t + 0.04, 0.006, 0.006, 0.007, 6, 'clean', 0x3c4044, { rx: Math.PI / 2 }); }
    }
    b.pop(); bi.pop(); return { p, ry, l, wins };
  };
  const glazed = []; const f = 0.045; glazed.push(wall(o[1], o[2], [[f, Math.hypot(o[2][0] - o[1][0], o[2][1] - o[1][1]) - f]])); glazed.push(wall(o[2], o[3], [[0, 2], [2, 4], [4, 7], [7, 9], [9, 11]].map(([a, c]) => [a + f, c - f]))); glazed.push(wall(o[3], o[4], [[f, Math.hypot(o[4][0] - o[3][0], o[4][1] - o[3][1]) - f]]));
  const sl = WH.za - WH.zs; glazed.push(wall(o[0], o[1], [[sl - 2.6, sl - 0.15]], [WH.za - 70.1, WH.za - 69.2])); glazed.push(wall(o[4], o[5], [[0.15, 2.6]], [69.2 - WH.zs, 70.1 - WH.zs])); // side doors aft of these windows
  wall(o[5], o[0], []);
  // roof and eyebrow
  const roof = (dz, y0, y1, mat, c) => { const p = o.map(([x, z]) => [x + Math.sign(x) * dz, z + (z < 70 ? -dz : dz)]); b.prism(p.map(q => q), y0, y1, mat, c); }; roof(0.42, top, top + 0.2, 'white', WHT); roof(0.36, top + 0.2, top + 0.225, 'deck', 0x6d7a78); b.collide(0, top + 0.1, (WH.zf + WH.za) / 2, 2 * WH.x2 + 0.6, 0.25, WH.za - WH.zf + 0.8);
  // window-washing catwalk ahead of the starboard half
  b.bb(-5.9, BR - 0.05, WH.zf - 1.15, 5.9, BR, WH.zf - 0.05, 'galv', 0x8a9090, { solid: true }); b.rail([[-9.6, BR + 0.02, WH.zs - 1.05], [-5.9, BR + 0.02, WH.zf - 1.12], [5.9, BR + 0.02, WH.zf - 1.12], [9.6, BR + 0.02, WH.zs - 1.05]], { h: 0.82, bars: 2, sp: 1.75, r: 0.021 });
  return glazed;
}
function island(b) {
  const y = ROOF + 0.22, zc = 69; const X = WH.x2 + 0.1; b.rail([[-X, y, 65.2], [-5.5, y, 62.1], [5.5, y, 62.1], [X, y, 65.2], [X, y, 73.6], [-1.4, y, 73.6]], { h: 1.05, sp: 1.5 }); b.rail([[-3.2, y, 73.6], [-X, y, 73.6], [-X, y, 65.2]], { h: 1.05, sp: 1.5 }); b.stair(-6.8, BR, 74.4, -2.4, y, 74.4, 0.9); b.bb(-2.6, y - 0.12, 73.5, -1.3, y, 74.9, 'white', WHT, { solid: true });
  // radar mast
  b.box(0, y + 2.6, zc, 1.0, 5.2, 1.3, 'white', WHT, { bev: 0.12, solid: true }); b.box(0, y + 5.3, zc, 4.2, 0.12, 2.6, 'white', WHT); b.rail([[-2.05, y + 5.35, zc - 1.25], [2.05, y + 5.35, zc - 1.25], [2.05, y + 5.35, zc + 1.25], [-2.05, y + 5.35, zc + 1.25], [-2.05, y + 5.35, zc - 1.25]], { h: 0.95, sp: 0.9, solid: false }); b.cyl(0, y + 7.6, zc, 0.16, 0.34, 4.6, 14, 'white', WHT); b.box(0, y + 7.4, zc, 3.4, 0.1, 0.1, 'white', WHT); b.box(0, y + 8.6, zc, 2.4, 0.08, 0.08, 'white', WHT); for (const e of [-1, 1]) { b.bar(e * 1.7, y + 7.4, zc, 0, y + 6.1, zc, 0.035, 'white', WHT, 5); b.bar(e * 1.6, y + 7.4, zc, e * 1.6, y + 8.4, zc, 0.012, 'black', BLK, 4); b.sph(e * 1.2, y + 8.75, zc, 0.09, 'lamp', 0xfff2dd, { seg: 8 }); } b.cyl(0, y + 10.1, zc, 0.03, 0.05, 1.4, 6, 'white', WHT); b.sph(0, y + 9.95, zc + 0.2, 0.12, 'lamp', 0xfff2dd, { seg: 8 });
  for (let i = 0; i < 15; i++) b.bar(-0.24, y + 0.3 + i * 0.33, zc + 0.75, 0.24, y + 0.3 + i * 0.33, zc + 0.75, 0.014, 'white', WHT, 4);
  // lattice signal masts, satellite domes, whips, magnetic compass, searchlights
  for (const x of [-6.4, 6.4]) { for (const [dx, dz] of [[-0.35, -0.3], [0.35, -0.3], [0, 0.4]]) b.bar(x + dx, y, 72 + dz, x, y + 6.4, 72, 0.045, 'white', WHT, 5); for (let i = 1; i < 6; i++) { const k = 1 - i / 6.4; b.bar(x - 0.35 * k, y + i, 72 - 0.3 * k, x + 0.35 * k, y + i, 72 - 0.3 * k, 0.02, 'white', WHT, 4); b.bar(x + 0.35 * k, y + i, 72 - 0.3 * k, x, y + i, 72 + 0.4 * k, 0.02, 'white', WHT, 4); b.bar(x, y + i, 72 + 0.4 * k, x - 0.35 * k, y + i, 72 - 0.3 * k, 0.02, 'white', WHT, 4); } b.bar(x - 0.9, y + 5, 72, x + 0.9, y + 5, 72, 0.03, 'white', WHT, 5); b.cyl(x, y + 7.4, 72, 0.012, 0.03, 2.2, 5, 'white', WHT); }
  b.cyl(4.2, y + 1.0, 71.6, 0.16, 0.22, 2.0, 12, 'white', WHT, { solid: true }); b.sph(4.2, y + 2.75, 71.6, 0.95, 'clean', 0xeef0ee, { seg: 20 }); b.cyl(4.2, y + 2.1, 71.6, 0.75, 0.6, 0.35, 18, 'clean', 0xeef0ee); b.cyl(-3.4, y + 0.6, 70.8, 0.1, 0.14, 1.2, 10, 'white', WHT); b.sph(-3.4, y + 1.55, 70.8, 0.45, 'clean', 0xeef0ee, { seg: 16 });
  for (const [x, z, h] of [[-7.6, 66.6, 4.5], [7.6, 66.6, 5], [2.5, 73, 6], [-4.8, 73, 5.5]]) b.cyl(x, y + h / 2, z, 0.008, 0.02, h, 5, 'white', 0xf0f2f0); b.cyl(0, y + 0.55, 64.6, 0.2, 0.26, 1.1, 12, 'white', WHT); b.sph(0, y + 1.2, 64.6, 0.22, 'brass', 0xb08a3c, { seg: 12 });
  for (const x of [-7.4, 7.4]) { b.cyl(x, y + 0.5, 65.4, 0.05, 0.05, 1, 6, 'white', WHT); b.cyl(x, y + 1.15, 65.3, 0.26, 0.2, 0.42, 14, 'galv', 0x9ba0a0, { rx: Math.PI / 2 }); }
  for (const z of [62.4]) for (let i = -2; i <= 2; i++) b.cyl(i * 2.2, ROOF + 0.05, z, 0.05, 0.05, 0.2, 6, 'galv', 0x9ba0a0);
}
// Bridge wings: control cab, raked windscreen, docking console, stiffened bulwark and tip railing. Local x is outboard.
export const WING = { x: 17.05 + WX, z: 63.25 };
function dial(b, x, y, z, r, needle, c = 0xd9dcda) { b.box(x, y, z + 0.004, r * 2.35, r * 2.35, 0.018, 'black', 0x1b1d20, { bev: 0.006 }); b.cyl(x, y, z + 0.014, r, r, 0.006, 28, 'black', 0x0c0d0f, { rx: Math.PI / 2 }); b.torus(x, y, z + 0.016, r, r * 0.07, 'black', 0x33373b, { seg: 28, ts: 6 }); for (let i = 0; i <= 24; i++) { const a = -2.35 + (i / 24) * 4.7, L = i % 4 ? 0.10 : 0.2; b.box(x + Math.sin(a) * r * (0.9 - L / 2), y + Math.cos(a) * r * (0.9 - L / 2), z + 0.0185, r * (i % 4 ? 0.025 : 0.045), r * L, 0.001, 'clean', c, { rz: -a }); } b.box(x + Math.sin(needle) * r * 0.33, y + Math.cos(needle) * r * 0.33, z + 0.021, r * 0.05, r * 0.8, 0.002, 'clean', 0xf2efe6, { rz: -needle }); b.cyl(x, y, z + 0.022, r * 0.1, r * 0.1, 0.008, 10, 'black', 0x2a2c2e, { rx: Math.PI / 2 }); }
function wingConsole(b) { // origin: deck level at the operator's edge, forward is -z
  const G = 0xb9c0be, GD = 0x9ea6a4, w = 0.65; const pts = [[0.0, 0.84], [0.0, 0.97], [-0.5, 1.06], [-0.6, 1.4], [-0.76, 1.4], [-0.86, 0.84]];
  b.bb(-0.57, 0, -0.84, 0.57, 0.1, -0.08, 'paint', 0x24463a); b.bb(-0.55, 0.1, -0.82, 0.55, 0.85, -0.1, 'white', G, { solid: false }); b.collide(0, 0.65, -0.43, 1.3, 1.3, 0.86);
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; b.quad([w, p[1], p[0]], [w, q[1], q[0]], [-w, q[1], q[0]], [-w, p[1], p[0]], 'white', G); }
  for (const e of [1, -1]) for (const f of [[0, 1, 2, 5], [2, 3, 4, 5]]) { const P = f.map(k => [e * w, pts[k][1], pts[k][0]]); if (e < 0) b.quad(P[0], P[1], P[2], P[3], 'white', GD); else b.quad(P[3], P[2], P[1], P[0], 'white', GD); }
  // cabinet doors, louvres, latches
  for (const e of [-1, 1]) { b.box(e * 0.265, 0.47, -0.094, 0.5, 0.66, 0.016, 'white', 0xb1b8b6, { bev: 0.005 }); b.cyl(e * 0.06, 0.6, -0.08, 0.016, 0.016, 0.02, 10, 'steel', 0x8d9294, { rx: Math.PI / 2 }); for (let i = 0; i < 5; i++) b.box(e * 0.17, 0.2 + i * 0.03, -0.082, 0.17, 0.012, 0.012, 'white', 0x7c8482, { rx: 0.5 }); }
  // grab rail
  b.bar(-0.56, 0.9, 0.075, 0.56, 0.9, 0.075, 0.021, 'chrome', 0xd3d6d8, 12); for (const e of [-1, 1]) { b.bar(e * 0.5, 0.9, 0.075, e * 0.62, 0.9, 0.075, 0.028, 'rubber', 0x17181a, 12); b.bar(e * 0.6, 0.9, 0.075, e * 0.6, 0.9, 0.0, 0.02, 'black', 0x1a1b1d, 8); }
  // sloping desk: telegraph, thruster and rudder tillers, lamps
  b.push(0, 1.015, -0.25, 0, 0.178); const pan = (x, z, sx, sz) => b.box(x, 0.004, z, sx, 0.012, sz, 'black', 0x202327, { bev: 0.004 }); pan(-0.42, -0.01, 0.36, 0.34); pan(-0.02, -0.02, 0.36, 0.34); pan(0.4, -0.01, 0.34, 0.34);
  b.cyl(-0.42, 0.01, 0, 0.115, 0.115, 0.2, 28, 'black', 0x17191b, { rz: Math.PI / 2 }); for (const e of [-1, 1]) { b.cyl(-0.42 + e * 0.103, 0.01, 0, 0.125, 0.125, 0.012, 28, 'black', 0x23262a, { rz: Math.PI / 2 }); for (let i = 0; i < 9; i++) { const a = -1.2 + i * 0.3; b.box(-0.42 + e * 0.045, 0.01 + Math.cos(a) * 0.1165, Math.sin(a) * 0.1165, 0.05, 0.002, 0.004, 'clean', 0xd8dad8, { rx: a }); } const a = -0.55 - (e > 0 ? 0.06 : 0); b.bar(-0.42 + e * 0.07, 0.01 + Math.cos(a) * 0.1, Math.sin(a) * 0.1, -0.42 + e * 0.07, 0.01 + Math.cos(a) * 0.225, Math.sin(a) * 0.225, 0.009, 'chrome', 0xc8ccce, 8); b.bar(-0.42 + e * 0.07 - 0.05, 0.01 + Math.cos(a) * 0.23, Math.sin(a) * 0.23, -0.42 + e * 0.07 + 0.05, 0.01 + Math.cos(a) * 0.23, Math.sin(a) * 0.23, 0.017, 'black', 0x141517, 10); }
  const stick = (x, z, h, t = 0.0) => { b.cyl(x, 0.018, z, 0.045, 0.055, 0.025, 18, 'rubber', 0x141517); b.cyl(x, 0.035, z, 0.026, 0.042, 0.03, 14, 'rubber', 0x1b1c1f); b.bar(x, 0.04, z, x + t, h, z - 0.01, 0.009, 'chrome', 0xaeb2b4, 8); b.sph(x + t, h, z - 0.01, 0.024, 'black', 0x141517, { seg: 14, sy: 1.25 }); };
  stick(0.4, 0.05, 0.16, 0.012); stick(0.5, -0.11, 0.12); stick(0.02, -0.08, 0.1); for (const x of [-0.11, -0.02, 0.07]) { b.cyl(x, 0.018, 0.07, 0.02, 0.024, 0.016, 14, 'black', 0x17181b); b.bar(x, 0.02, 0.07, x + 0.004, 0.075, 0.055, 0.0075, 'black', 0x232528, 8); b.sph(x + 0.004, 0.08, 0.055, 0.013, 'black', 0x141517, { seg: 10 }); }
  for (const [x, z, c, l] of [[0.1, -0.13, 0xe8641e, 1], [0.15, -0.13, 0x34c26a, 0], [-0.14, -0.13, 0xd8392a, 1], [-0.09, -0.13, 0xc9cdca, 0], [0.28, -0.13, 0xe8a01e, 0], [0.33, -0.13, 0xd8392a, 0], [0.28, 0.1, 0x35b765, 1], [0.32, 0.1, 0xd9dcda, 0]]) b.cyl(x, 0.016, z, 0.0125, 0.0125, 0.016, 12, l ? [0.4, 0, 0, 0.35] : 'plastic', c); for (const [x, z, sx] of [[-0.02, 0.13, 0.3], [0.4, 0.135, 0.26], [-0.02, -0.165, 0.3]]) b.box(x, 0.011, z, sx, 0.001, 0.012, 'clean', 0x9aa09e); b.pop();
  // raked instrument face
  b.push(0, 1.235, -0.546, 0, -0.286); dial(b, -0.4, 0.0, 0, 0.082, -0.6); dial(b, -0.02, 0.0, 0, 0.128, 0.05); b.torus(-0.02, 0, 0.018, 0.074, 0.0016, 'clean', 0xbfc4c2, { seg: 28, ts: 4 }); b.box(0.39, 0.0, 0.004, 0.24, 0.2, 0.02, 'black', 0x24272b, { bev: 0.006 }); b.box(0.365, 0.01, 0.0155, 0.155, 0.115, 0.004, [0.2, 0, 0, 0.12], 0x7f9a93); for (let i = 0; i < 4; i++) b.box(0.345, 0.045 - i * 0.024, 0.0182, i % 2 ? 0.07 : 0.1, 0.006, 0.001, 'clean', 0x1d2826); for (let i = 0; i < 3; i++) b.cyl(0.478, 0.05 - i * 0.045, 0.016, 0.011, 0.011, 0.01, 10, 'plastic', 0x5b6165, { rx: Math.PI / 2 }); b.pop();
  // sound-powered telephone on the outboard cheek
  b.box(w + 0.035, 0.98, -0.32, 0.07, 0.2, 0.15, 'galv', 0x9da5a5, { bev: 0.012 }); b.bar(w + 0.1, 0.9, -0.2, w + 0.1, 1.13, -0.2, 0.017, 'black', 0x131416, 10); b.sph(w + 0.09, 0.9, -0.2, 0.034, 'black', 0x131416, { seg: 12, sy: 0.8 }); b.sph(w + 0.09, 1.13, -0.2, 0.034, 'black', 0x131416, { seg: 12, sy: 0.8 }); b.box(w + 0.03, 1.02, -0.2, 0.08, 0.07, 0.05, 'black', 0x1b1d20); let P = null; for (let i = 0; i <= 90; i++) { const t = i / 90, a = i * 1.05; const q = [w + 0.06 + 0.09 * Math.sin(t * Math.PI) + Math.cos(a) * 0.011, 0.88 - 0.42 * Math.sin(t * Math.PI) * (1 - 0.25 * t), -0.2 - 0.1 * t + Math.sin(a) * 0.011]; if (P) b.bar(...P, ...q, 0.0042, 'black', 0x17181a, 4); P = q; }
}
function wings(b) {
  b.wingGlass = []; const xo = 18.3 + WX, zF = Zf - 2.34, H = 1.13, y = BR;
  for (const sd of [-1, 1]) { b.push(0, 0, 0, 0, 0, 0, new THREE.Vector3(sd, 1, 1)); const x0 = 12.5 + WX, x1 = 14.9 + WX, z0 = zF, z1 = Zf + 1.6, h = 2.58, sl = y + 1.28, hd = y + 2.26; const gq = (...p) => b.wingGlass.push(p.map(q => new THREE.Vector3(...q).applyMatrix4(b.mx)));
    // cab walls with window openings outboard and forward
    b.bb(x0, y, z0, x0 + 0.1, y + h, z1, 'white', WHT); b.bb(x0, y, z1 - 0.1, x1, y + h, z1, 'white', WHT); b.bb(x0, y, z0, x1, sl, z0 + 0.1, 'white', WHT); b.bb(x0, hd, z0, x1, y + h, z0 + 0.1, 'white', WHT); for (const x of [x0, x1 - 0.22]) b.bb(x, sl, z0, x + 0.22, hd, z0 + 0.1, 'white', WHT); const w0 = z0 + 0.3, w1 = z0 + 1.62; b.bb(x1 - 0.1, y, z0, x1, sl, z1, 'white', WHT); b.bb(x1 - 0.1, hd, z0, x1, y + h, z1, 'white', WHT); b.bb(x1 - 0.1, sl, z0, x1, hd, w0, 'white', WHT); b.bb(x1 - 0.1, sl, w1, x1, hd, z1, 'white', WHT); b.collide((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2, x1 - x0, h, z1 - z0);
    const zm = (w0 + w1) / 2, ym = (sl + hd) / 2; b.box(x1 + 0.015, ym, zm, 0.06, hd - sl + 0.2, w1 - w0 + 0.2, 'white', 0xd3d6d3, { bev: 0.028 }); b.box(x1 + 0.043, ym, zm, 0.02, hd - sl + 0.05, w1 - w0 + 0.05, 'rubber', 0x1a1c1e, { bev: 0.009 }); b.box(x1 + 0.05, ym, zm, 0.02, hd - sl - 0.02, w1 - w0 - 0.02, 'glass', 0x182326, { bev: 0.009 }); b.box((x0 + x1) / 2, ym, z0 - 0.02, x1 - x0 - 0.4, hd - sl, 0.04, 'glass', 0x101a1d);
    b.box(x1 + 0.09, hd + 0.17, zm - 0.1, 0.13, 0.1, 0.2, 'black', 0x17191b, { bev: 0.012 }); for (const o of [0, 0.045]) b.bar(x1 + 0.12, hd + 0.16, zm - 0.12 + o, x1 + 0.09, sl + 0.42, zm + 0.36 + o * 0.5, 0.011, 'black', 0x17181a, 6); b.bar(x1 + 0.075, sl + 0.82, zm + 0.2, x1 + 0.075, sl + 0.08, zm + 0.5, 0.015, 'rubber', 0x0f1011, 6); for (let i = 0; i < 9; i++) { b.cyl(x1 + 0.05, hd + 0.075, w0 + 0.05 + i * 0.152, 0.01, 0.01, 0.01, 6, 'steel', 0x9aa09f, { rz: Math.PI / 2 }); b.cyl(x1 + 0.05, sl - 0.075, w0 + 0.05 + i * 0.152, 0.01, 0.01, 0.01, 6, 'steel', 0x9aa09f, { rz: Math.PI / 2 }); }
    // roof slab with bevelled fascia, rail on top
    b.prism([[x0 - 0.35, z1 + 0.3], [x0 - 0.35, z0 - 0.45], [x1 + 0.4, z0 - 0.45], [x1 + 0.4, z1 + 0.3]], y + h, y + h + 0.1, 'white', WHT); { const a = [[x0 - 0.35, z0 - 0.45], [x1 + 0.4, z0 - 0.45], [x1 + 0.4, z1 + 0.3], [x0 - 0.35, z1 + 0.3]], c = [[x0 - 0.2, z0 - 0.3], [x1 + 0.25, z0 - 0.3], [x1 + 0.25, z1 + 0.15], [x0 - 0.2, z1 + 0.15]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad([a[j][0], y + h + 0.1, a[j][1]], [a[i][0], y + h + 0.1, a[i][1]], [c[i][0], y + h + 0.3, c[i][1]], [c[j][0], y + h + 0.3, c[j][1]], 'white', WHT); } b.bb(c[0][0], y + h + 0.28, c[0][1], c[1][0], y + h + 0.3, c[2][1], 'white', 0xd8dbd8, { solid: false }); }
    b.rail([[x0 - 0.1, y + h + 0.3, z0 - 0.2], [x1 + 0.15, y + h + 0.3, z0 - 0.2], [x1 + 0.15, y + h + 0.3, z1 + 0.05], [x0 - 0.1, y + h + 0.3, z1 + 0.05]], { h: 0.95, sp: 0.8, r: 0.028, solid: false }); for (const [px, pz] of [[x1 - 0.5, z0 + 0.6], [x1 - 1.4, z0 + 0.3]]) b.cyl(px, y + h + 1.4, pz, 0.008, 0.016, 2.4, 6, 'white', 0xf0f2f0); b.box(x1 + 0.004, y + 0.08, (z0 + z1) / 2, 0.03, 0.16, z1 - z0, 'paint', 0x24463a);
    // forward bulwark: plating, capping, stiffeners, shelf angle, skirting
    b.bb(9.0, y, zF - 0.05, xo, y + H, zF + 0.05, 'white', WHT, { solid: true }); b.bb(9.0, y + H, zF - 0.1, xo + 0.04, y + H + 0.05, zF + 0.12, 'white', 0xd8dbd8); b.bb(x1, y, zF + 0.05, xo - 0.05, y + 0.15, zF + 0.075, 'paint', 0x24463a); b.bb(x1, y + 0.56, zF + 0.05, xo - 0.05, y + 0.585, zF + 0.17, 'white', 0xd3d6d3); for (const x of [9.6, 10.9, 12.2, 13.6, 15, 15.62 + WX, 17.42 + WX]) b.bb(x, y, zF + 0.05, x + 0.09, y + H, zF + 0.17, 'white', 0xdcdfdc);
    // tip bulwark with the sidelight recess
    b.bb(xo - 0.09, y - 0.95, zF - 0.05, xo + 0.03, y + H, Zf - 0.62, 'white', WHT, { solid: true }); b.bb(xo - 0.12, y + H, zF - 0.1, xo + 0.06, y + H + 0.05, Zf - 0.58, 'white', 0xd8dbd8); b.bb(xo - 0.15, y, zF, xo - 0.09, y + 0.15, Zf - 0.62, 'paint', 0x24463a); b.box(xo + 0.035, y + 0.2, zF + 0.78, 0.03, 0.78, 0.92, 'white', 0xdfe2df, { bev: 0.01 }); b.box(xo + 0.045, y + 0.2, zF + 0.78, 0.025, 0.66, 0.8, 'black', 0x24282a); b.bb(xo + 0.03, y - 0.2, zF + 0.34, xo + 0.3, y - 0.16, zF + 1.22, 'white', 0xd8dbd8); b.cyl(xo + 0.13, y + 0.02, zF + 0.62, 0.085, 0.085, 0.24, 14, 'lamp', sd > 0 ? 0x0f8a40 : 0xa81c10); for (const e of [-0.1, 0.16]) b.cyl(xo + 0.13, y + e, zF + 0.62, 0.1, 0.1, 0.05, 14, 'black', 0x1a1c1e);
    // raked windscreens: three forward, one along the tip
    const yb = y + H + 0.05, yt = y + 1.71, rk = -0.33, X = [x1 + 0.06, x1 + 1.14, x1 + 2.24, xo - 0.03]; for (const x of X) b.bar(x, yb, zF + 0.02, x, yt, zF + rk, 0.022, 'galv', 0xc3c9c9, 0); b.bar(X[0], yt, zF + rk, X[3], yt, zF + rk, 0.02, 'galv', 0xcdd2d2, 0); b.bar(X[0], yb + 0.015, zF + 0.02, X[3], yb + 0.015, zF + 0.02, 0.022, 'galv', 0xc3c9c9, 0); for (let i = 0; i < 3; i++) gq([X[i] + 0.03, yb + 0.03, zF + 0.01], [X[i + 1] - 0.03, yb + 0.03, zF + 0.01], [X[i + 1] - 0.03, yt, zF + rk], [X[i] + 0.03, yt, zF + rk]);
    const za = Zf - 0.68; b.bar(X[3], yb, za, X[3], yt + 0.02, za - 0.5, 0.026, 'galv', 0xcdd2d2, 0); b.bar(X[3], yt + 0.02, za - 0.5, X[3], yt, zF + rk, 0.02, 'galv', 0xcdd2d2, 0); b.bar(X[3], yb + 0.01, za, X[3], yb + 0.01, zF + 0.02, 0.022, 'galv', 0xc3c9c9, 0); gq([X[3], yb + 0.02, za], [X[3], yb + 0.02, zF + 0.02], [X[3], yt, zF + rk], [X[3], yt, za - 0.5]);
    for (let i = 0; i < 4; i++) { const xa = 9.2 + i * 1.8, xb = xa + 1.75; b.bar(xa, yb, zF + 0.02, xa, yt, zF + rk, 0.022, 'galv', 0xc3c9c9, 0); b.bar(xa, yt, zF + rk, xb, yt, zF + rk, 0.02, 'galv', 0xcdd2d2, 0); gq([xa + 0.03, yb + 0.03, zF + 0.01], [xb, yb + 0.03, zF + 0.01], [xb, yt, zF + rk], [xa + 0.03, yt, zF + rk]); }
    // tip railing aft of the screen: heavy round bars on flat stanchions
    const zr0 = Zf - 0.6, zr1 = Zf + 3.14; for (const k of [0.4, 0.77, 1.13]) b.bar(xo - 0.02, y + k, zr0, xo - 0.02, y + k, zr1, k > 1 ? 0.036 : 0.024, 'white', 0xe9ebe8, 12); for (let i = 0; i < 4; i++) { const z = zr0 + 0.55 + i * 1.02; b.box(xo - 0.02, y + 0.55, z, 0.03, 1.12, 0.085, 'white', 0xe6e8e5); b.bar(xo - 0.05, y + 0.02, z, xo - 0.05, y + 0.02, z, 0.02, 'white', WHT, 0); } b.collide(xo - 0.02, y + 0.56, (zr0 + zr1) / 2, 0.08, 1.12, zr1 - zr0); b.bb(xo - 0.09, y, zr0, xo + 0.02, y + 0.12, zr1, 'white', WHT);
    // junction boxes with conduit
    b.box(x1 + 0.42, y + 0.8, zF + 0.13, 0.2, 0.32, 0.14, 'galv', 0x9ea8a0, { bev: 0.012 }); for (const [k, c] of [[0.09, 0xc23526], [0, 0x2fae5a], [-0.09, 0x2fae5a]]) b.cyl(x1 + 0.4, y + 0.8 + k, zF + 0.21, 0.022, 0.022, 0.025, 12, 'plastic', c, { rx: Math.PI / 2 }); b.bar(x1 + 0.45, y + 0.64, zF + 0.1, x1 + 0.45, y + 0.05, zF + 0.1, 0.014, 'black', 0x232527, 6); b.box(xo - 0.62, y + 0.82, zF + 0.13, 0.22, 0.24, 0.13, 'galv', 0x9aa2a2, { bev: 0.012 }); b.bar(xo - 0.62, y + 0.7, zF + 0.1, xo - 0.62, y + 0.05, zF + 0.1, 0.012, 'galv', 0x9aa2a2, 6);
    b.push(WING.x, y + 0.02, WING.z); wingConsole(b); b.pop(); b.pop(); }
}
function sternGear(b) { b.push(0, DECK, 0); winch(b, -11, 147.0, 0, 0.8); winch(b, 11, 147.0, 0, 0.8); for (const x of [-15.4, -5, 5, 15.4]) bitts(b, x, 0, 148.6); b.pop(); for (const sd of [-1, 1]) for (let s = -140; s < 106; s += 29.2) { b.push(sd * (hb(s, DECK) - 0.62), DECK, -s, Math.PI / 2, 0, 0, 0.8); bitts(b, 0, 0, 0); b.pop(); } }
function rudder(b) { b.box(0, -5.0, 147.2, 0.9, 11.2, 5.4, 'paint', 0x7c3527, { bev: 0.4 }); b.cyl(0, 0.4, 146.4, 0.5, 0.6, 2.4, 14, 'paint', 0x7c3527); b.box(0, -6.4, 138, 1.6, 4, 9, 'paint', 0x7c3527, { bev: 0.7 }); b.cyl(0, -7.2, 142.2, 0.5, 0.95, 2.2, 16, 'brass', 0xa88440, { rx: Math.PI / 2 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.push(0, -7.2, 142.4, 0, 0, a); b.box(0, 2.3, 0, 1.6, 3.9, 0.12, 'brass', 0xa88440, { ry: 0.55, bev: 0.05 }); b.pop(); } }

export function outfit(b, bi) {
  decks(b); sideRails(b); hatches(b); foredeck(b); superstructure(b); balconies(b); funnel(b); boats(b); const glazed = wheelhouse(b, bi); island(b); wings(b); sternGear(b); rudder(b);
  // superstructure walls for walking: leave door openings into the stairwell on every level
  for (let k = 0; k < 7; k++) { const y0 = LV(k), y1 = LV(k + 1) - 0.4; const h = y1 - y0, yc = y0 + h / 2; b.collide(0, yc, Zf, 2 * HX, h, 0.2); for (const sd of [-1, 1]) b.collide(sd * HX, yc, (Zf + Za) / 2, 0.2, h, Za - Zf); }
  return glazed;
}
