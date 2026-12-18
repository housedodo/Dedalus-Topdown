#!/usr/bin/env python3
"""show.py NAME OUT.png [--crop x0,y0,x1,y1] [--k 0.5] — the plate with the free floor shaded green and prop footprints red:
what the player can actually reach."""
import sys, json, numpy as np
sys.path.insert(0, 'tools'); sys.path.insert(0, 'tools/level_build')
import build_set as B, floorplan as F
from PIL import Image, ImageDraw
a = sys.argv[1:]; name, out = a[0], a[1]; opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
spec = json.load(open('assets/sets/%s-props.json' % name)); B.ORIGIN[:] = spec['origin']; P = B.P
img = Image.open('assets/sets/%s-mockup.webp' % name).convert('RGBA'); arr = np.asarray(img.convert('RGB')).astype(int)
reach, st, wall, void, bad = F.compute(spec, arr, P)
ov = Image.new('RGBA', img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov, 'RGBA')
N = reach.shape[0]
for j in range(N):
    for i in range(N):
        if reach[j, i]:
            x0, y0, x1, y1 = i * st, j * st, (i + 1) * st, (j + 1) * st
            d.polygon([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], fill=(40, 255, 80, 60))
for p in spec.get('props', []):
    if 'scr' in p: B.from_screen(p)
    x0, y0, x1, y1 = p.get('col') or p['at']; d.polygon([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], fill=(255, 40, 40, 110), outline=(255, 255, 255, 200))
comp = Image.alpha_composite(img, ov)
if opt('--crop'): comp = comp.crop(tuple(int(v) for v in opt('--crop').split(',')))
k = float(opt('--k', 0.5)); comp = comp.resize((int(comp.width * k), int(comp.height * k)), Image.LANCZOS); comp.convert('RGB').save(out)
