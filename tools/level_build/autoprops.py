#!/usr/bin/env python3
"""autoprops.py NAME [--hmax 170] [--tol 22] [--min 220] [--out props_auto.json] [--png OUT.png --crop .. --k ..]

Finds free-standing props on the plate: everything in the walkable floor's screen column that is not floor colour, not void,
not cream wall face and not a wall-top band, as 8-connected components. Each becomes a prop with 'scr' = [Fx, Fy, Lx, Rx, Ty]
(lowest pixel, leftmost x, rightmost x, top y), the same five numbers docs/SET_PIECES.md has you read off a ruler.
Writes the list to --out (default: NAME-auto.json next to the props) and a numbered overlay."""
import sys, json, os, numpy as np
sys.path.insert(0, 'tools'); sys.path.insert(0, 'tools/level_build')
import build_set as B, floorplan as F
from PIL import Image, ImageDraw
from scipy.ndimage import binary_opening, binary_closing, binary_dilation, label, find_objects

a = sys.argv[1:]; name = a[0]; opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
spec = json.load(open('assets/sets/%s-props.json' % name)); B.ORIGIN[:] = spec['origin']; P = B.P
img = Image.open('assets/sets/%s-mockup.webp' % name).convert('RGB'); arr = np.asarray(img).astype(int); H, W = arr.shape[:2]
reach, st, wall, void, bad = F.compute(spec, arr, P)
hmax = int(opt('--hmax', 170)); tol = float(opt('--tol', 22)); amin = int(opt('--min', 220))
fm = Image.new('L', (W, H), 0); d = ImageDraw.Draw(fm); N = reach.shape[0]
for j in range(N):
    for i in range(N):
        if reach[j, i]: x0, y0, x1, y1 = i * st, j * st, (i + 1) * st, (j + 1) * st; d.polygon([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], fill=255)
FM = np.asarray(fm) > 0
ER = FM.copy()
for k in range(4, hmax, 4): ER[:-k] |= FM[k:]
# floor palette: common colours of the floor pixels
q = (arr[FM] // 10) * 10 + 5; key = q[:, 0] * 65536 + q[:, 1] * 256 + q[:, 2]; vals, cnt = np.unique(key, return_counts=True)
share = cnt / key.size; pal = np.array([[v >> 16, (v >> 8) & 255, v & 255] for v, s in zip(vals, share) if s > float(opt('--share', 0.012))], float)
print('floor palette', len(pal), 'colours'); Fl = np.zeros((H, W), bool)
for c in pal: Fl |= np.abs(arr - c).max(2) < tol
trim = B.gold_lines(arr.astype(float)); Fl |= trim
r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
band = F.band_mask(arr, spec.get('plan', {}).get('band', [84, 128, 106, 150, 92, 140]))
cream = (r > 185) & (g > 175) & (b > 130) & (r - b < 75) & (r - b > 12)
dark = arr.max(2) < 46
C = ER & ~Fl & ~band & ~cream & ~dark
C = binary_opening(C, iterations=1); C = binary_closing(C, iterations=2)
lab, n = label(C, structure=np.ones((3, 3))); out = []
for k, sl in enumerate(find_objects(lab), 1):
    m = lab[sl] == k
    if m.sum() < amin: continue
    ys, xs = np.nonzero(m); ys += sl[0].start; xs += sl[1].start
    fy = ys.max(); fx = int(np.mean(xs[ys >= fy - 2]))
    if not FM[min(fy, H - 1), fx] and not FM[max(fy - 6, 0), fx]: continue
    out.append({'id': 'p%03d' % len(out), 'scr': [int(fx), int(fy), int(xs.min()), int(xs.max()), int(ys.min())], 'area': int(m.sum())})
json.dump(out, open(opt('--out', 'assets/sets/%s-auto.json' % name), 'w'), indent=0)
print(len(out), 'components')
if opt('--png'):
    im = img.convert('RGBA'); ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); dd = ImageDraw.Draw(ov, 'RGBA')
    ov_arr = np.zeros((H, W, 4), np.uint8); ov_arr[C] = (255, 0, 255, 70); ov = Image.fromarray(ov_arr, 'RGBA'); dd = ImageDraw.Draw(ov, 'RGBA')
    for p in out:
        B.from_screen(p); x0, y0, x1, y1 = p['at']
        dd.polygon([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], outline=(255, 255, 0, 255)); cx, cy = P((x0 + x1) / 2, (y0 + y1) / 2); dd.text((cx - 10, cy - 4), p['id'][1:], fill=(255, 255, 255, 255))
    comp = Image.alpha_composite(im, ov)
    if opt('--crop'): comp = comp.crop(tuple(int(v) for v in opt('--crop').split(',')))
    k = float(opt('--k', 0.5)); comp.resize((int(comp.width * k), int(comp.height * k)), Image.LANCZOS).convert('RGB').save(opt('--png'))
