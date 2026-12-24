# Side-by-side sheet and tone statistics: python3 -I tools/compare.py REF SHOT OUT [mirror]
import sys
import numpy as np
from PIL import Image, ImageOps
ref, shot, out = sys.argv[1:4]
a = Image.open(ref).convert('RGB').resize((1920, 1080), Image.LANCZOS)
b = Image.open(shot).convert('RGB').resize((1920, 1080), Image.LANCZOS)
if len(sys.argv) > 4: a = ImageOps.mirror(a)
s = Image.new('RGB', (1920, 2160)); s.paste(a, (0, 0)); s.paste(b, (0, 1080)); s.save(out, quality=92)
def st(im, box):
    x = np.asarray(im.crop(box), float).reshape(-1, 3); l = x @ [.2126, .7152, .0722]; return 'mean %s  p5/50/95 %s' % (x.mean(0).round().astype(int), np.percentile(l, [5, 50, 95]).round().astype(int))
for n, box in (('sky', (400, 160, 1520, 300)), ('mid', (400, 380, 1520, 780)), ('low', (400, 820, 1500, 1020))): print(n, 'ref', st(a, box), '| got', st(b, box))
