// Hull lines of the 300 m container ship as a pure function: half breadth at (s, y).
// s = metres forward of midship (bow +150, transom -150). y = metres above the running waterline.
export const L = 300, B = 43, T = 11.5, DECK = 13, FCS = 19.2, STEMW = 138.5;
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)); const mix = (a, b, t) => a + (b - a) * t; const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export function stem(y) { // raked, flared stem profile
  if (y <= -2) return 138 + (y + 2) * 0.25; if (y < 3) return 138 + (y + 2) * 0.16; const t = cl((y - 3) / 16.2); return 138.8 + 11.2 * Math.pow(t, 1.25);
}
export function sternS() { return -150; }
export function keel(s) { let k = -T; if (s < -92) { const t = cl((-92 - s) / 58); k = mix(-T, 0.9, Math.pow(t, 1.5)); } return k; }
export function deckY(s) { return s > 116 ? FCS + 0.6 * ss(120, 150, s) : DECK; }
export function hb(s, y) {
  const kb = keel(s); if (y < kb - 1e-6 || s < -150) return 0; const S = stem(y); if (s >= S) return 0;
  const f = cl((y + 1) / 20); const E = mix(94, 56, Math.pow(f, 0.8)), n = mix(1.75, 2.25, f), m = mix(1.0, 0.62, Math.pow(f, 1.2)); const t = cl((S - s) / E); let b = 21.5 * Math.pow(1 - Math.pow(1 - t, n), m);
  // run aft: lines draw in near and below the waterline, full width at deck
  if (s < -70) { const a = cl((-70 - s) / 80); const yy = cl((y + 6) / 14); b *= 1 - (1 - yy) * 0.35 * a * a; b *= 1 - 0.07 * Math.pow(a, 3); }
  const r = s < -92 ? mix(3.2, 9.5, cl((-92 - s) / 50)) : mix(3.2, 7.5, cl((s - 60) / 70)); const h = cl((y - kb) / r); const rx = s < -92 ? mix(3.2, 15, cl((-92 - s) / 55)) : Math.min(b, mix(3.2, 10, cl((s - 60) / 70)));
  const k = Math.sqrt(Math.max(0, 1 - (1 - h) * (1 - h))); return Math.max(0, b - rx * (1 - k));
}
export function hullTable(w = 304, h = 34) { // texture for shaders: s in [-152,152], y in [-12,22]
  const d = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = -152 + ((i + 0.5) / w) * 304, y = -12 + ((j + 0.5) / h) * 34; d[j * w + i] = y > deckY(s) + 1.6 ? hb(s, deckY(s)) : hb(s, y); } return { d, w, h };
}
