# Usage: python3 tools/bakelace.py OUTDIR preview.png [cuts.png]   (needs numpy, scipy, pillow)
# Bakes the tileable sea-foam lace: warped cell walls at three scales, stored as ranks (0..1) so a cut at 1-q covers the fraction q of the water.
# R young foam (walls of every size, small holes), G settling lace, B old lace (only the large walls, thin and broken)
import numpy as np, sys
from scipy.spatial import cKDTree
from PIL import Image
N = 2048; rng = np.random.default_rng(7); yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N
def noise(k0, k1, slope, seed):  # periodic random field from its spectrum, unit variance
    r = np.random.default_rng(seed); f = np.fft.fft2(r.standard_normal((N, N)).astype(np.float32)); k = np.hypot(*np.meshgrid(np.fft.fftfreq(N, 1/N), np.fft.fftfreq(N, 1/N))); a = np.where((k >= k0) & (k <= k1), np.maximum(k, 1) ** slope, 0); g = np.fft.ifft2(f * a).real; return (g / g.std()).astype(np.float32)
def warp(amp, k0, k1, seed):  # divergence-free, so the walls are stirred but never crushed
    s = noise(k0, k1, -2.6, seed); gy, gx = np.gradient(s); m = np.sqrt((gx**2 + gy**2).mean()); return gy / m * amp, -gx / m * amp
wx, wy = warp(.017, 2, 8, 1); vx, vy = warp(.0034, 10, 40, 2); X = xx + wx + vx; Y = yy + wy + vy
def cells(n, seed, spread, junction):  # wall distance in cell widths; walls thicken where three cells meet
    r = np.random.default_rng(seed); p = r.random((n * 6, 2)); den = noise(2, 6, -1.2, seed + 50); keep = r.random(n * 6) < 1 / 6 * np.exp(spread * den[(p[:, 1] * N).astype(int) % N, (p[:, 0] * N).astype(int) % N]) ; p = p[keep]
    t = cKDTree(p, boxsize=1.0); q = np.stack([X % 1.0, Y % 1.0], -1).reshape(-1, 2).astype(np.float64); q[q >= 1] = 0
    d, _ = t.query(q, k=3, workers=4); d = d.astype(np.float32).reshape(N, N, 3); loc = (d[..., 2] + d[..., 1]) * .5; a = d[..., 1] - d[..., 0]; b = d[..., 2] - d[..., 0]
    return 1 / (1 / (a + 1e-5) + junction / (b + 1e-5)), loc
c1, l1 = cells(95, 11, .55, .9); c2, l2 = cells(520, 12, .6, .7); c3, l3 = cells(4200, 13, .35, .5)
n1 = noise(2, 10, -1.3, 21); n2 = noise(8, 48, -1.1, 22); n3 = noise(50, 400, -.9, 23); n4 = noise(3, 14, -1.2, 24)
def wall(c, w): return np.exp(-c / w)
def rank(a): return (np.searchsorted(np.sort(a.ravel()), a.ravel()) / a.size).reshape(a.shape).astype(np.float32)
A = wall(c1, .015 * (1 + .20 * np.clip(n2, -1.8, 1.8))); B = wall(c2, .0068 * (1 + .20 * np.clip(n2, -1.8, 1.8))); C = wall(c3, .0034)
s2 = np.clip(.55 + .38 * n1, .08, 1.05); s3 = np.clip(.45 + .32 * n4, .05, 1.)
g = 1 / (1 + np.exp(-(n1 * .9 + n4 * .5))) # 0..1 where the lace is busy
old = A * (.86 + .28 * g + .07 * n2) + .16 * B * g + .025 * n3 * A
mid = np.maximum(A * (.90 + .16 * g + .05 * n2), B * (.50 + .48 * g + .05 * n2)) + .22 * A * B + .10 * C * s3 * B + .03 * n3 * np.maximum(A, B)
new = np.maximum(np.maximum(A, B * (.72 + .36 * g)), C * (.46 + .46 * s3)) + .25 * np.maximum(A, B) * C + .06 * n2 + .04 * n3
im = Image.fromarray((np.stack([rank(new), rank(mid), rank(old)], -1) * 255).clip(0, 255).astype(np.uint8)); out = sys.argv[1]
im.save(out + '/foam2k.webp', quality=90, method=4); im.resize((1024, 1024), Image.LANCZOS).save(out + '/foam1k.webp', quality=88, method=4); im.crop((0, 0, 900, 900)).save(sys.argv[2])
if len(sys.argv) > 3:
    a = np.asarray(im, np.float32) / 255; W = []
    for q, c in ((.12, 2), (.25, 1), (.40, 1), (.60, 0)): d = a[:900, :900, c]; w = .16; W.append(np.clip((d - (1 - q - w * .4)) / w, 0, 1))
    Image.fromarray((np.concatenate(W, 1) * 255).astype(np.uint8)).resize((2000, 500), Image.LANCZOS).save(sys.argv[3])
