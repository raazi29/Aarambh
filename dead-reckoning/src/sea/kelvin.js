// Linear ship-wave (Kelvin wake) solver: steady free surface behind a hull-shaped source sheet, solved in Fourier space.
function fft1(re, im, off, stride, n, inv) {
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const a = off + i * stride, c = off + j * stride; let t = re[a]; re[a] = re[c]; re[c] = t; t = im[a]; im[a] = im[c]; im[c] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inv ? 2 : -2) * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang), h = len >> 1;
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < h; k++) { const a = off + (i + k) * stride, b = a + h * stride; const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr; re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
function fft2(re, im, w, h, inv) { for (let j = 0; j < h; j++) fft1(re, im, j * w, 1, w, inv); for (let i = 0; i < w; i++) fft1(re, im, i, w, h, inv); }

// hb(s): waterline half breadth at s (m from midship, bow +). Returns Float32Array w*h of heights, normalised to max |bow wave| = 1
export function kelvinWake({ U, hb, w = 512, h = 256, dx = 2.4, shift = 0.3, smooth = 3 }) {
  const re = new Float64Array(w * h), im = new Float64Array(w * h), Lx = w * dx, Ly = h * dx;
  // hull mask gradient as source; ship midpoint sits at `shift` from the leading edge of the domain
  const s0 = Lx * (1 - shift);
  const mask = (s, n) => { const b = hb(s); return b > 0 ? 1 / (1 + Math.exp((Math.abs(n) - b) / (dx * 0.7))) : 0; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s = i * dx - s0, n = (j - h / 2) * dx; re[j * w + i] = -U * (mask(s + dx, n) - mask(s - dx, n)) / (2 * dx); }
  fft2(re, im, w, h, false);
  const eps = (2.6 * U) / Lx, g = 9.81;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const kx = (2 * Math.PI * (i < w / 2 ? i : i - w)) / Lx, ky = (2 * Math.PI * (j < h / 2 ? j : j - h)) / Ly, k = Math.hypot(kx, ky), o = j * w + i;
    // (eps - iUkx)^2 + g k
    const a = eps, b = -U * kx, dr = a * a - b * b + g * k, di = 2 * a * b, m = dr * dr + di * di + 1e-9;
    const f = Math.exp(-0.5 * k * k * smooth * smooth); const nr = (a * dr + b * di) / m, ni = (b * dr - a * di) / m; const r = re[o], q = im[o];
    re[o] = (r * nr - q * ni) * f; im[o] = (r * ni + q * nr) * f;
  }
  fft2(re, im, w, h, true);
  const out = new Float32Array(w * h); let mx = 1e-9;
  for (let o = 0; o < w * h; o++) mx = Math.max(mx, Math.abs(re[o]));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const n = Math.abs(j - h / 2) / (h / 2), s = i / w; const edge = Math.min(1, (1 - n) * 6) * Math.min(1, s * 8) * Math.min(1, (1 - s) * 12);
    out[j * w + i] = (re[j * w + i] / mx) * edge;
  }
  return { data: out, w, h, dx, s0 };
}
