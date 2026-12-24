// Atlas of torn water: each of the 2x2 cells is one splash seen side-on, thrown along +v. R = droplets and strings, G = soft mist.
import * as THREE from 'three';
export function splatCanvas(size = 1024) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d', { willReadFrequently: true });
  let s = 771; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), gs = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
  g.fillStyle = '#000'; g.fillRect(0, 0, size, size); g.globalCompositeOperation = 'lighter'; const C = size / 2;
  const dot = (x, y, r, a, ch) => { const q = g.createRadialGradient(x, y, 0, x, y, r), c = ch ? '0,255,0' : '255,0,0'; q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(0.45, `rgba(${c},${a * 0.72})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  for (let cy = 0; cy < 2; cy++) for (let cx = 0; cx < 2; cx++) {
    const ox = cx * C, oy = cy * C; g.save(); g.beginPath(); g.rect(ox + 2, oy + 2, C - 4, C - 4); g.clip();
    // canvas y runs down; the splash is thrown towards -y so that after flipY it points along +v
    const P = (u, v) => [ox + C * (0.5 + 0.5 * u), oy + C * (0.5 - 0.5 * v)];
    for (let i = 0; i < 150; i++) { const v = gs() * 0.8, w = 0.95 * Math.sqrt(Math.max(0, 1 - v * v)) * (0.65 + 0.35 * v), [x, y] = P(gs() * w, v); dot(x, y, C * (0.025 + 0.11 * rnd()), 0.10, 1); }
    const strings = 64; for (let k = 0; k < strings; k++) {
      const u0 = gs() * 0.75, v0 = -0.7 + 0.8 * rnd(), an = gs() * 0.7 + u0 * 0.8, L = 0.35 + 0.85 * rnd(), curl = gs() * 0.5, w = 0.35 + 1.1 * rnd() * rnd(), n = 90;
      for (let i = 0; i < n; i++) { const t = i / n, a = an + curl * t * t, u = u0 + Math.sin(a) * L * t, v = v0 + Math.cos(a) * L * t; if (u * u + v * v > 0.86) break; const br = t < 0.35 ? 1 : rnd() > (t - 0.35) * 1.25 ? 1 : 0; if (!br) continue; const j = 0.006 + 0.05 * t * t, [x, y] = P(u + gs() * j, v + gs() * j); dot(x, y, (C / 512) * w * (3.4 - 2.2 * t) * (0.6 + 0.8 * rnd()), 0.55 * (1 - 0.45 * t), 0); }
    }
    for (let i = 0; i < 2600; i++) { const t = rnd(), u = gs() * (0.6 + 0.6 * t), v = -0.75 + 1.5 * t + gs() * 0.25, r2 = u * u + v * v; if (r2 > 0.88) continue; const [x, y] = P(u, v), q = rnd(); dot(x, y, (C / 512) * (0.8 + 2.6 * q * q * q * q), 0.35 + 0.6 * rnd(), 0); }
    g.restore();
  }
  return cv;
}
export function splatTexture(size) { const t = new THREE.CanvasTexture(splatCanvas(size)); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; return t; }
