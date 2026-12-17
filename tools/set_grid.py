#!/usr/bin/env python3
"""set_grid.py — the measuring worksheet for a set piece: the mockup with the world grid and everything placed so far.

  python3 tools/set_grid.py NAME OUT.png [--origin X,Y] [--crop x0,y0,x1,y1] [--k 2] [--every 1] [--plain] [--noedge] [--ruler]

Draws on assets/sets/NAME-mockup.webp (or the cleaned plate with --plate PNG):
  - the floor grid of world tiles (64 x 32 px diamonds), every tile thin, every 2nd labelled with its (x,y)
  - the two back-wall base lines x = 0 and y = 0 (cyan), which must sit on the painted wall/floor seams
  - props from NAME-props.json: footprint (red) and screen hull (green = cut as sprite, yellow = collision only),
    blocks (blue), tiers (magenta), doors (orange quads)
--ruler draws an image-pixel ruler instead (cyan every 50 px, labelled "x,y"; grey every 10 px): read a prop's
"scr" = [Fx, Fy, Lx, Rx, Ty] off it (its lowest base point, leftmost x, rightmost x, top y), see build_set.from_screen.
Or read a prop's footprint straight off the grid: the tile corners under its four feet. Heights come from how far its
top rises above its footprint's front corner (px). --origin overrides the JSON while you are still finding it.
"""
import json, os, sys
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_set as B

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    a = sys.argv[1:]
    name, out = a[0], a[1]
    opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
    path = os.path.join(B.SETS, name + '-props.json')
    spec = json.load(open(path)) if os.path.exists(path) else {'origin': [672, 0]}
    if opt('--origin'): spec['origin'] = [float(v) for v in opt('--origin').split(',')]
    B.ORIGIN[:] = spec['origin']; P = B.P
    img = Image.open(opt('--plate') or os.path.join(B.SETS, name + '-mockup.webp')).convert('RGBA')
    ov = Image.new('RGBA', img.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    n = int(opt('--n', 40))
    if '--ruler' in a:  # image-pixel ruler instead of the world grid: read scr points (F, Lx, Rx, Ty) straight off it
        for v in range(0, max(img.size), 10):
            c = (0, 255, 255, 150) if v % 50 == 0 else (255, 255, 255, 45)
            d.line([(v, 0), (v, img.height)], fill=c); d.line([(0, v), (img.width, v)], fill=c)
        for x in range(0, img.width, 50):
            for y in range(0, img.height, 50): d.text((x + 2, y + 1), '%d,%d' % (x, y), fill=(0, 255, 255, 230))
    elif '--plain' not in a:
        for i in range(-2, n + 1):
            col = (255, 255, 255, 70) if i % 2 else (255, 255, 255, 130)
            d.line([P(i, -2), P(i, n)], fill=col); d.line([P(-2, i), P(n, i)], fill=col)
        st = int(opt('--every', 2))
        for i in range(0, n, st):
            for j in range(0, n, st):
                x, y = P(i, j)
                if 0 <= x < img.width and 0 <= y < img.height: d.text((x - 8, y - 5), '%d,%d' % (i, j), fill=(255, 255, 0, 200))
        d.line([P(0, -2), P(0, n)], fill=(0, 255, 255, 255), width=2); d.line([P(-2, 0), P(n, 0)], fill=(0, 255, 255, 255), width=2)
    for t in spec.get('tiers', []):
        z = t.get('z', 0); d.polygon([P(t['x0'], t['y0'], z), P(t['x1'], t['y0'], z), P(t['x1'], t['y1'], z), P(t['x0'], t['y1'], z)], outline=(255, 0, 255, 255))
    for p in spec.get('props', []):
        if 'scr' in p: B.from_screen(p)
    for p in spec.get('props', []) + spec.get('gates', []):
        z0 = p.get('z0', 0); x0, y0, x1, y1 = p['at']
        d.polygon(B.hull(p['at'], p.get('h', 40), z0), outline=(0, 255, 0, 220) if p.get('sprite') else (255, 255, 0, 220))
        d.polygon([P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)], outline=(255, 60, 60, 255))
        cx, cy = P((x0 + x1) / 2, (y0 + y1) / 2, z0); d.text((cx - 10, cy - 4), p['id'], fill=(255, 120, 120, 255))
    blocks = spec.get('blocks', []) + (B.edge_blocks(spec['edge'], img.width, img.height) if 'edge' in spec and '--noedge' not in a else [])
    for bl in blocks:
        x0, y0, x1, y1 = bl[:4]; d.polygon([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], outline=(80, 160, 255, 255))
    for dr in spec.get('doors', []):
        (ax, ay), (bx, by), (cx, cy) = dr['quad']; d.polygon([(ax, ay), (bx, by), (bx + cx - ax, by + cy - ay), (cx, cy)], outline=(255, 160, 0, 255))
    for poly in spec.get('front', []): d.polygon(B.poly_pts(poly), outline=(255, 200, 0, 255))
    comp = Image.alpha_composite(img, ov)
    if opt('--crop'): comp = comp.crop(tuple(int(v) for v in opt('--crop').split(',')))
    k = float(opt('--k', 1))
    if k != 1: comp = comp.resize((int(comp.width * k), int(comp.height * k)), Image.NEAREST)
    comp.convert('RGB').save(out)


if __name__ == '__main__':
    main()
