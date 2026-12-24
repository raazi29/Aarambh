# Left/right sheet for people: python3 -I tools/pair.py REF SHOT OUT [mirror]   (reference left, game right)
import sys
from PIL import Image, ImageDraw, ImageFont, ImageOps
ref, shot, out = sys.argv[1:4]
a, b = (Image.open(p).convert('RGB').resize((1920, 1080), Image.LANCZOS) for p in (ref, shot))
if len(sys.argv) > 4: a = ImageOps.mirror(a)
s = Image.new('RGB', (3856, 1140), (14, 18, 24)); s.paste(a, (0, 60)); s.paste(b, (1936, 60)); d = ImageDraw.Draw(s); f = ImageFont.load_default(36)
d.text((16, 8), 'REFERENCE' + (' (mirrored)' if len(sys.argv) > 4 else ''), fill=(220, 228, 236), font=f); d.text((1952, 8), 'GAME', fill=(220, 228, 236), font=f); s.save(out, quality=88)
