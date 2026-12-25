// Nautical chart renderer used by the ECDIS, the paper chart and the HUD mini map.
import { R, Lq, N, MOLES, CHANNEL, BERTH } from '../port/layout.js';
import { CH, worldToPort } from '../shots.js';
export const THEME = {
  ecdis: { sea: '#a9d8e8', shoal: '#7fbfd8', fair: '#e4f3f4', land: '#dcc66b', edge: '#6d6330', mole: '#8b7d4a', grid: 'rgba(60,90,110,.25)', track: '#1b8a3a', next: '#c23a34', text: '#23323c', chan: '#5a4a9a' },
  light: { sea: '#bfdfe8', shoal: '#a9d3df', fair: '#c9e6ee', land: '#a9bf92', edge: '#7d8d78', mole: '#a6a7a4', grid: null, track: '#2f6fae', next: '#2f6fae', text: '#33444f', chan: null },
  navy: { sea: '#1b3850', shoal: '#1b3850', fair: '#1b3850', land: '#3a5a4a', edge: '#6d8a80', mole: '#7f8c94', grid: 'rgba(150,190,220,.22)', track: '#9cc3da', next: '#a9c9dc', text: '#a9c4d8', chan: null },
  ocean: { sea: '#173a50', shoal: '#173a50', fair: '#173a50', land: '#4a6a5a', edge: '#7d9a90', mole: '#7f8c94', grid: 'rgba(150,200,220,.30)', track: '#d6e6ee', next: '#e6eef4', text: '#b9d4e2', chan: null },
  deep: { sea: '#24425a', shoal: '#24425a', fair: '#24425a', land: '#596b74', edge: '#83929a', mole: '#8b979d', grid: null, track: '#6cb8ee', next: '#d9e6ee', text: '#dfeaf1', chan: '#9fb4c2' },
  dusk: { sea: '#203b4f', shoal: '#203b4f', fair: '#203b4f', land: '#4d5f62', edge: '#74858a', mole: '#7f8c94', grid: null, track: '#6cb8ee', next: '#8fc6ea', text: '#dfeaf1', chan: '#8fa6b4' },
  dock: { sea: '#203142', shoal: '#203142', fair: '#203142', land: '#54667a', edge: '#8796a2', mole: '#7f8c94', grid: null, track: '#6cb8ee', next: '#8fc6ea', text: '#dfeaf1', chan: null },
  blue: { sea: '#3d7398', shoal: '#356788', fair: '#5f97b8', land: '#93a78a', edge: '#61735f', mole: '#b3b7b4', grid: null, track: '#f2f6f8', next: '#f2f6f8', text: '#dfeaf1', chan: null },
};
// o: {l,c: centre (port frame), mpp: metres per pixel, up: 'n'|'c' (north up / channel up) or radians, theme, ship, route}
export function drawChart(g, x, y, w, h, o) {
  const T = THEME[o.theme || 'light'], s = 1 / o.mpp; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = T.sea; g.fillRect(x, y, w, h); const up = o.up === 'n' ? -CH : typeof o.up === 'number' ? o.up : 0; // bearing of screen-up relative to channel axis
  const cu = Math.cos(up), su = Math.sin(up), ox = x + w * (o.ax ?? 0.5), oy = y + h * (o.ay ?? 0.5); const X = (l, c) => ox + ((l - o.l) * cu - (c - o.c) * su) * s, Y = (l, c) => oy - ((l - o.l) * su + (c - o.c) * cu) * s; const poly = pts => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(...p), Y(...p)) : g.moveTo(X(...p), Y(...p)))); };
  const near = Math.hypot(o.l, o.c) < 16000; if (near) { const u = Math.max(1, w / 330);
    g.lineJoin = 'round'; g.strokeStyle = T.shoal; for (const q of [R, Lq, N]) { poly(q); g.closePath(); g.lineWidth = 130 * s; g.stroke(); } for (const m of MOLES) { poly(m); g.lineWidth = 90 * s; g.stroke(); }
    poly(CHANNEL); g.strokeStyle = o.lane ? '#345d75' : T.fair; g.lineWidth = 190 * s; g.stroke(); if (T.chan) { g.setLineDash([6 * u, 5 * u]); g.lineWidth = u; g.strokeStyle = T.chan; for (const k of [-1, 1]) { poly(CHANNEL.map(p => [p[0] + k * 112, p[1]])); g.stroke(); } g.setLineDash([]); }
    for (const q of [R, Lq, N]) { poly(q); g.closePath(); g.fillStyle = o.land || T.land; g.fill(); g.lineWidth = 1.2 * u; g.strokeStyle = T.edge; g.stroke(); } g.lineCap = 'round'; for (const m of MOLES) { poly(m); const fw = Math.max(1.5 * u, (o.fat || 10) * s); if (o.fat) { const e = m[0]; g.beginPath(); g.arc(X(...e), Y(...e), fw * 0.85, 0, 7); g.lineWidth = 2.4; g.strokeStyle = T.edge; g.stroke(); poly(m); } g.lineWidth = fw + 0.9 * u; g.strokeStyle = T.edge; g.stroke(); g.lineWidth = fw; g.strokeStyle = T.mole; g.stroke(); if (o.fat) { const e = m[0]; g.fillStyle = T.mole; g.beginPath(); g.arc(X(...e), Y(...e), fw * 0.85, 0, 7); g.fill(); } }
    if (o.buoys) for (const b of o.buoys) { const a = X(b[0], b[1]), d = Y(b[0], b[1]); g.fillStyle = b[2] ? '#c5281c' : '#12834a'; g.beginPath(); g.arc(a, d, 2.2 * u, 0, 7); g.fill(); }
    if (o.vessels) for (const v of o.vessels) { g.save(); g.translate(X(v.l, v.c), Y(v.l, v.c)); g.rotate(v.a - up); const k = Math.max(3.5 * u, v.L * 0.5 * s); g.fillStyle = v.col || '#d8a02c'; g.strokeStyle = '#26313a'; g.lineWidth = u * 0.8; g.beginPath(); g.moveTo(0, -k); g.lineTo(k * 0.38, -k * 0.3); g.lineTo(k * 0.38, k); g.lineTo(-k * 0.38, k); g.lineTo(-k * 0.38, -k * 0.3); g.closePath(); g.fill(); g.stroke(); g.restore(); }
    if (o.berth) { g.strokeStyle = '#e8b23c'; g.lineWidth = 1.6 * u; g.setLineDash([4 * u, 3 * u]); g.save(); g.translate(X(...BERTH), Y(...BERTH)); g.rotate(-up); g.strokeRect(-18.5 * s, -150 * s, 37 * s, 300 * s); g.restore(); g.setLineDash([]); } }
  if (T.grid) { g.strokeStyle = T.grid; g.lineWidth = Math.max(1, w / 420); const st = w / (o.cells || 5); for (let i = 1; i < (o.cells || 5); i++) { g.beginPath(); g.moveTo(x + i * st, y); g.lineTo(x + i * st, y + h); g.stroke(); } for (let i = 1; i * st < h; i++) { g.beginPath(); g.moveTo(x, y + i * st); g.lineTo(x + w, y + i * st); g.stroke(); } }
  const u = Math.max(1, w / 330), a = (o.hdg || 0) - up; const line = (pts, dash, col, lw = 2) => { g.setLineDash(dash ? [6 * u, 5 * u] : []); g.strokeStyle = col; g.lineWidth = lw * u; poly(pts); g.stroke(); g.setLineDash([]); }; if (o.track && o.track.length > 1) line(o.track, false, T.track); if (o.route) line(o.route, true, T.next, 1.8);
  if (o.ship) { const k = Math.max(o.shipPx || 11 * u, 150 * s), b = o.shipPx ? k * 0.235 : Math.max(4 * u, 19 * s); g.save(); g.translate(X(o.ship[0], o.ship[1]), Y(o.ship[0], o.ship[1])); g.rotate(a); g.beginPath(); g.moveTo(0, -k); g.quadraticCurveTo(b, -k * 0.55, b, -k * 0.3); g.lineTo(b, k * 0.92); g.lineTo(-b, k * 0.92); g.lineTo(-b, -k * 0.3); g.quadraticCurveTo(-b, -k * 0.55, 0, -k); g.fillStyle = o.shipCol || '#f3f1ea'; g.fill(); g.strokeStyle = '#31414d'; g.lineWidth = 1.1 * u; g.stroke(); if (o.accent) { g.fillStyle = o.accent; g.beginPath(); g.moveTo(0, -k); g.quadraticCurveTo(b, -k * 0.55, b, -k * 0.3); g.lineTo(-b, -k * 0.3); g.quadraticCurveTo(-b, -k * 0.55, 0, -k); g.fill(); g.fillRect(-b, k * 0.72, 2 * b, k * 0.2); } g.restore(); }
  g.restore(); return { X, Y };
}
// chart inputs for the current game state
export function chartState(game) {
  const s = game.state, [l, c] = worldToPort(s.x, s.z); const hdg = s.psi - CH; const tr = (game.track || []).map(p => worldToPort(p[0], p[1])); if (tr.length < 2) { const k = game.shot ? 1 : 0; tr.length = 0; if (k) tr.push([l - Math.sin(hdg) * 9000, c - Math.cos(hdg) * 9000]); } tr.push([l, c]);
  const V = []; if (game.traffic && c > -9000 && Math.abs(l) < 12000) for (const v of game.traffic.list) { const [a, b] = worldToPort(v.x, v.z); V.push({ l: a, c: b, a: v.psi - CH, L: v.L }); }
  return { l, c, hdg, track: tr, ship: [l, c], vessels: V, open: c < -9000 || Math.abs(l) > 9000 };
}
export function routeAhead(st) { // remaining channel way-points from the ship onwards
  if (st.open) return [[st.l, st.c], [st.l + Math.sin(st.hdg) * 14000, st.c + Math.cos(st.hdg) * 14000]]; const r = [[st.l, st.c]]; const e = 260; r.push([st.l + Math.sin(st.hdg) * e, st.c + Math.cos(st.hdg) * e]); for (const p of CHANNEL) if (p[1] > st.c + 500) r.push(p); return r;
}
