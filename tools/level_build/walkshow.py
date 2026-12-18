#!/usr/bin/env python3
"""walkshow.py NAME WALK.json OUT.png [--crop x0,y0,x1,y1] [--k 0.5] — the game's real collision over the plate:
green = reachable from the spawn, red = a body cannot stand there, yellow = free but cut off from the spawn."""
import sys, json
sys.path.insert(0, 'tools'); import build_set as B
from PIL import Image, ImageDraw
a = sys.argv[1:]; name, jf, out = a[:3]; opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
spec = json.load(open('assets/sets/%s-props.json' % name)); B.ORIGIN[:] = spec['origin']; P = B.P
w = json.load(open(jf)); gw, gh, s = w['gw'], w['gh'], w['s']
img = Image.open('assets/sets/%s-mockup.webp' % name).convert('RGBA'); ov = Image.new('RGBA', img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov, 'RGBA')
for j in range(gh):
    for i in range(gw):
        k = i + j * gw; fr, rc = w['free'][k] == '1', w['reach'][k] == '1'
        col = (40, 255, 80, 70) if rc else (255, 220, 0, 110) if fr else None
        if col: x0, y0, x1, y1 = i * s, j * s, (i + 1) * s, (j + 1) * s; d.polygon([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], fill=col)
for key, c in (('spawn', (0, 160, 255, 255)), ('boss', (255, 0, 255, 255)), ('exit', (255, 255, 255, 255)), ('cache', (255, 160, 0, 255))):
    pt = w.get(key)
    if pt: x, y = P(pt['x'], pt['y']); d.ellipse([x - 8, y - 8, x + 8, y + 8], outline=c, width=3)
comp = Image.alpha_composite(img, ov)
if opt('--crop'): comp = comp.crop(tuple(int(v) for v in opt('--crop').split(',')))
k = float(opt('--k', 0.5)); comp.resize((int(comp.width * k), int(comp.height * k)), Image.LANCZOS).convert('RGB').save(out)
