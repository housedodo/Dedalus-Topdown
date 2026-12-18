#!/usr/bin/env python3
"""ov.py NAME OUT.png --crop x0,y0,x1,y1 [--k 1] [--step 1] [--label 2] [--walk] [--props] [--plate PNG]

Tile grid (every --step tiles, labelled every --label tiles) over the plate, plus the level's walkable rectangles
('walk' in NAME-props.json, yellow) and prop footprints (red) when asked."""
import json, os, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import build_set as B

def main():
    a = sys.argv[1:]; name, out = a[0], a[1]
    opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
    spec = json.load(open(os.path.join(B.SETS, name + '-props.json'))); B.ORIGIN[:] = spec['origin']; P = B.P
    img = Image.open(opt('--plate') or os.path.join(B.SETS, name + '-mockup.webp')).convert('RGBA'); W, H = img.size
    ov = Image.new('RGBA', img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov, 'RGBA')
    n = int(opt('--n', 70)); st = float(opt('--step', 1)); lab = float(opt('--label', 2))
    i = 0.0
    while i <= n:
        c = (255, 255, 255, 110) if abs(i % lab) < 1e-6 else (255, 255, 255, 45)
        d.line([P(i, 0), P(i, n)], fill=c); d.line([P(0, i), P(n, i)], fill=c); i += st
    d.line([P(0, 0), P(0, n)], fill=(0, 255, 255, 255), width=2); d.line([P(0, 0), P(n, 0)], fill=(0, 255, 255, 255), width=2)
    if '--walk' in a:
        for r in spec.get('walk', []): x0, y0, x1, y1 = r[:4]; d.polygon([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], fill=(0, 255, 90, 70), outline=(255, 230, 0, 255))
    if '--props' in a:
        for p in spec.get('props', []):
            if 'scr' in p: B.from_screen(p)
            x0, y0, x1, y1 = p['at']; z0 = p.get('z0', 0)
            d.polygon([P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)], outline=(255, 60, 60, 255))
            d.polygon(B.hull(p['at'], p.get('h', 40), z0), outline=(0, 255, 0, 160))
            cx, cy = P((x0 + x1) / 2, (y0 + y1) / 2, z0); d.text((cx - 12, cy - 5), p['id'], fill=(255, 255, 255, 255))
    if '--blocks' in a:
        for b in spec.get('blocks', []): x0, y0, x1, y1 = b[:4]; d.polygon([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], outline=(80, 160, 255, 255))
    comp = Image.alpha_composite(img, ov); dd = ImageDraw.Draw(comp)
    i = 0.0
    while i <= n:
        j = 0.0
        while j <= n:
            x, y = P(i, j)
            if 0 <= x < W and 0 <= y < H and abs(i % lab) < 1e-6 and abs(j % lab) < 1e-6:
                t = '%g,%g' % (i, j)
                for ox, oy in ((-1, 0), (1, 0), (0, -1), (0, 1)): dd.text((x - 10 + ox, y - 5 + oy), t, fill=(0, 0, 0, 255))
                dd.text((x - 10, y - 5), t, fill=(255, 255, 0, 255))
            j += lab
        i += lab
    if opt('--crop'): comp = comp.crop(tuple(int(v) for v in opt('--crop').split(',')))
    k = float(opt('--k', 1))
    if k != 1: comp = comp.resize((int(comp.width * k), int(comp.height * k)), Image.LANCZOS)
    comp.convert('RGB').save(out)

if __name__ == '__main__': main()
