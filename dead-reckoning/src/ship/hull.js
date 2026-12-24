// Hull shell, bulb, decks: generated from the hull lines.
import * as THREE from 'three';
import { hb, stem, keel, deckY, DECK, FCS, T } from './hullform.js';
import { patch } from '../core/shared.js';
export const topY = s => { const k = Math.min(1, Math.max(0, (s - 109) / 9)); return DECK + (FCS + 1.15 - DECK) * k * k * (3 - 2 * k) + 0.9 * Math.max(0, (s - 122) / 28) ** 2; };
const S = []; for (let s = -150; s < -100; s += 2.5) S.push(s); for (let s = -100; s < 60; s += 8) S.push(s); for (let s = 60; s < 104; s += 3) S.push(s); for (let s = 104; s <= 120; s += 1) S.push(s);
export function makeHull(game) {
  const P = [], N = [], I = [], UV = []; const rows = 46, bow = 34; const nx = S.length + bow; const pt = (i, j) => {
    const v = j / rows; let y = -T + (FCS + 2.6 + T) * v; let s; if (i < S.length) s = S[i]; else { const t = (i - S.length + 1) / bow; const e = 1 - (1 - t) ** 1.6; s = 120 + (stem(y) - 120) * e; }
    const ty = topY(s), kb = keel(s); y = Math.min(ty, Math.max(kb, y)); if (i >= S.length) { const t = (i - S.length + 1) / bow; const e = 1 - (1 - t) ** 1.6; s = 120 + (stem(y) - 120) * e; if (t === 1) return [0, y, -s]; } return [y <= kb + 1e-4 && s > -92 && i >= S.length ? 0 : hb(s, y), y, -s]; };
  for (const side of [1, -1]) {
    const o = P.length / 3; for (let i = 0; i < nx; i++) for (let j = 0; j <= rows; j++) { const p = pt(i, j); P.push(p[0] * side, p[1], p[2]); UV.push(-p[2], p[1]); }
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < rows; j++) { const a = o + i * (rows + 1) + j, b = a + rows + 1; if (side > 0) I.push(a, b, b + 1, a, b + 1, a + 1); else I.push(a, b + 1, b, a, a + 1, b + 1); }
  }
  // transom
  const o = P.length / 3; for (let j = 0; j <= rows; j++) { const p = pt(0, j); P.push(p[0], p[1], p[2], -p[0], p[1], p[2]); UV.push(-150, p[1], -150, p[1]); } for (let j = 0; j < rows; j++) { const a = o + j * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); void N; void UV;
  const mat = patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), { key: 'hull', color: `
    vec3 q=vLP; float s=-q.z; vec3 navy=vec3(.014,.028,.058), red=vec3(.24,.040,.030); vec3 an=normalize(vLN); vec4 g1=tri(uGrunge,q,an,.045), g2=tri(uGrunge,q,an,.31); float st=texture(uNoise,vec2(s*.035,q.y*.02)).a, st2=texture(uNoise,vec2(s*.13+.3,q.y*.045)).a;
    float wl=3.2+(g2.b-.5)*.04; float isRed=smoothstep(wl+.03,wl-.03,q.y); vec3 c=mix(navy,red,isRed); c*=.82+.36*g1.b; roughnessFactor=mix(.42,.6,isRed)+(g2.b-.5)*.2; metalnessFactor=0.; diffuseColor.rgb=c;
  ` });
  const m = new THREE.Mesh(g, mat); m.layers.enable(2); m.layers.enable(3); void deckY; return m;
}
