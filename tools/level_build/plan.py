#!/usr/bin/env python3
"""plan.py — propose a walkable floor plan for a painted level plate by classifying the plate colour under every cell.

  python3 tools/level_build/plan.py NAME OUT.png [--seeds x,y;x,y;...] [--tol 26] [--step 0.5] [--n 64] [--crop x0,y0,x1,y1] [--k 1] [--lines 2]

Reads assets/sets/NAME-mockup.webp and the origin in NAME-props.json. A cell is 'floor' when most of 5 samples around its
centre P(x, y, 0) are close to one of the seed colours (taken from the plate at the --seeds points, plate px).
Draws the cells as dots over the plate (green = floor, red = not floor) and a labelled tile grid every --lines tiles.
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import build_set as B

def main():
    a = sys.argv[1:]; name, out = a[0], a[1]
    opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
    spec = json.load(open(os.path.join(B.SETS, name + '-props.json'))); B.ORIGIN[:] = spec['origin']; P = B.P
    img = Image.open(os.path.join(B.SETS, name + '-mockup.webp')).convert('RGB'); arr = np.asarray(img).astype(float)
    H, W = arr.shape[:2]; st = float(opt('--step', 0.5)); n = int(opt('--n', 64)); tol = float(opt('--tol', 26))
    seeds = [tuple(int(v) for v in s.split(',')) for s in (opt('--seeds') or '').split(';') if s]
    cols = np.array([arr[y - 2:y + 3, x - 2:x + 3].reshape(-1, 3).mean(0) for x, y in seeds]) if seeds else np.zeros((0, 3))
    ov = img.convert('RGBA'); d = ImageDraw.Draw(ov, 'RGBA')
    ix = int(opt('--lines', 2))
    for i in range(0, n + 1, ix):
        d.line([P(i, 0), P(i, n)], fill=(255, 255, 255, 60)); d.line([P(0, i), P(n, i)], fill=(255, 255, 255, 60))
    d.line([P(0, 0), P(0, n)], fill=(0, 255, 255, 255), width=2); d.line([P(0, 0), P(n, 0)], fill=(0, 255, 255, 255), width=2)
    mask = {}
    for j in range(int(n / st)):
        for i in range(int(n / st)):
            x, y = (i + 0.5) * st, (j + 0.5) * st; cx, cy = P(x, y)
            ok = 0
            for dx, dy in ((0, 0), (-3, 0), (3, 0), (0, -2), (0, 2)):
                px, py = int(cx + dx), int(cy + dy)
                if 0 <= px < W and 0 <= py < H and len(cols) and np.min(np.abs(cols - arr[py, px]).max(1)) < tol: ok += 1
            fl = ok >= 4; mask[(i, j)] = fl
            if 0 <= cx < W and 0 <= cy < H: d.ellipse([cx - 3, cy - 3, cx + 3, cy + 3], fill=(0, 255, 0, 200) if fl else (255, 0, 0, 120))
    for i in range(0, n, ix * 2):
        for j in range(0, n, ix * 2):
            cx, cy = P(i, j)
            if 0 <= cx < W and 0 <= cy < H: d.text((cx - 10, cy - 14), '%d,%d' % (i, j), fill=(255, 255, 0, 255))
    # top-down map of the cells: floor = green, void = black, other (wall, prop, gold trim) = orange
    cs = 8; td = Image.new('RGB', (int(n / st) * cs + 40, int(n / st) * cs + 40), (30, 30, 30)); dd = ImageDraw.Draw(td)
    for (i, j), fl in mask.items():
        cx, cy = P((i + 0.5) * st, (j + 0.5) * st); px, py = int(min(max(cx, 0), W - 1)), int(min(max(cy, 0), H - 1))
        voidc = arr[py, px].max() < 46 or not (0 <= cx < W and 0 <= cy < H)
        dd.rectangle([40 + i * cs, 40 + j * cs, 40 + i * cs + cs - 2, 40 + j * cs + cs - 2], fill=(60, 200, 90) if fl else (0, 0, 0) if voidc else (230, 140, 40))
    for t in range(0, n + 1, 2):
        dd.line([(40 + t / st * cs, 36), (40 + t / st * cs, 40)], fill=(255, 255, 255)); dd.line([(36, 40 + t / st * cs), (40, 40 + t / st * cs)], fill=(255, 255, 255))
        if t % 4 == 0: dd.text((40 + t / st * cs - 6, 24), str(t), fill=(255, 255, 0)); dd.text((8, 40 + t / st * cs - 5), str(t), fill=(255, 255, 0))
    # walkable guess: visible floor, plus non-floor cells that are NOT connected to the void through non-floor cells (props inside a room)
    from scipy.ndimage import label as _lab
    N = int(n / st); fl = np.zeros((N, N), bool); vd = np.zeros((N, N), bool)
    for (i, j), f in mask.items():
        cx, cy = P((i + 0.5) * st, (j + 0.5) * st); fl[j, i] = f
        vd[j, i] = not (0 <= cx < W and 0 <= cy < H) or arr[int(cy), int(cx)].max() < 46
    nonfl = ~fl; lab, nl = _lab(nonfl)
    touch = set(np.unique(lab[vd & nonfl]).tolist()) - {0}
    walk = fl | (nonfl & ~np.isin(lab, list(touch)))
    td2 = td.copy(); d2 = ImageDraw.Draw(td2)
    for j in range(N):
        for i in range(N):
            if walk[j, i] and not fl[j, i]: d2.rectangle([40 + i * cs, 40 + j * cs, 40 + i * cs + cs - 2, 40 + j * cs + cs - 2], fill=(60, 120, 230))
    td2.save(out.replace('.png', '_walk.png')); np.save(out.replace('.png', '_walk.npy'), walk)
    td.save(out.replace('.png', '_td.png'))
    if opt('--crop'): ov = ov.crop(tuple(int(v) for v in opt('--crop').split(',')))
    k = float(opt('--k', 1))
    if k != 1: ov = ov.resize((int(ov.width * k), int(ov.height * k)), Image.LANCZOS)
    ov.convert('RGB').save(out)
    json.dump({'step': st, 'floor': [[i, j] for (i, j), v in mask.items() if v]}, open(out + '.json', 'w'))

if __name__ == '__main__': main()
