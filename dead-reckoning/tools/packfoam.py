# Turns the baked speck densities into ranks (0..1), so a threshold of 1-q covers exactly the fraction q of the water.
import numpy as np, sys
from PIL import Image
d, out = sys.argv[1], sys.argv[2]
def g(a, s):
    k = np.arange(-int(s*3), int(s*3)+1); w = np.exp(-k*k/(2*s*s)); w /= w.sum()
    for ax in (0, 1): a = sum(np.roll(a, int(i), ax)*x for i, x in zip(k, w))
    return a
def rank(a): return (np.searchsorted(np.sort(a.ravel()), a.ravel()) / a.size).reshape(a.shape).astype(np.float32)
ch = []
for i in (1, 2, 3):
    a = np.log(np.fromfile(f'{d}/s{i}.f32', np.float32).reshape(2048, 2048) + .02); e = rank(a)
    m = np.clip((e - .35) / .3, 0, 1); m2 = np.clip((e - .6) / .25, 0, 1); lo = g(a, 5.); mi = g(a, 1.8); ch.append(rank((lo*(1-m) + mi*m)*(1-m2) + a*m2 + g(a, 2.4)*1e-3))
im = Image.fromarray((np.stack(ch, -1)*255).clip(0, 255).astype(np.uint8)); im.save(out + '/foam2k.webp', quality=88, method=6); im.resize((1024, 1024), Image.LANCZOS).save(out + '/foam1k.webp', quality=88, method=6)
