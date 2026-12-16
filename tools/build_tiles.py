#!/usr/bin/env python3
"""build_tiles.py: cut the office level-builder sheet (assets/office-sheet.webp) into game assets.

Writes src/tiles.js with
  DD.propData[key]  = { src, w, h, ax, ay, fw, fh }   cut-out iso props, scaled to character size.
                        (ax, ay) = pixel of the footprint's front (bottom) corner; fw/fh = footprint in tiles.
  DD.carpetData[key] = { src, n }                    flat (de-skewed) carpet textures, grey-scale, n x n px = 2 x 2 tiles.
  DD.iconData[key]   = src                           HUD icons at native size.

Usage: python3 tools/build_tiles.py   (needs Pillow, numpy, scipy)
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from artfx import clean_edge
import base64, io, json, os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHEET = os.path.join(ROOT, 'assets', 'office-sheet.webp')
OUT = os.path.join(ROOT, 'src', 'tiles.js')

src = Image.open(SHEET).convert('RGB')
A = np.array(src).astype(int)

# ── background mask: the sheet's light blue-grey panels (big connected near-grey areas) ──
mx, mn = A.max(2), A.min(2)
near = (mn > 196) & (mx - mn < 20) & (A[:, :, 2] >= A[:, :, 0])
lab, n = ndimage.label(near)
sizes = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1))
BG = np.isin(lab, 1 + np.where(sizes > 3000)[0])
# soft grey cast shadows under chairs/characters count as background too
shadowish = (mx - mn < 14) & (mn > 150) & (mn <= 200)

def png_uri(im):
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()

def cut(rect, keep='all', drop_shadow=False):
    x0, y0, x1, y1 = rect
    rgb = A[y0:y1, x0:x1]
    m = ~BG[y0:y1, x0:x1]
    if drop_shadow:
        m &= ~shadowish[y0:y1, x0:x1]
    m = ndimage.binary_opening(m, iterations=1)
    l, k = ndimage.label(m)
    if k == 0:
        raise SystemExit('empty crop %r' % (rect,))
    areas = ndimage.sum(m, l, range(1, k + 1))
    big = max(areas)
    keepset = [i + 1 for i, a in enumerate(areas) if a >= big * (0.04 if keep == 'all' else 0.999)]
    m = np.isin(l, keepset)
    m = ndimage.binary_fill_holes(m)
    m = ndimage.binary_erosion(m, iterations=1)  # drop the anti-aliased light fringe
    ys, xs = np.where(m)
    m = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    rgb = rgb[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    rgba = np.dstack([rgb, m * 255]).astype(np.uint8)
    return Image.fromarray(rgba, 'RGBA')

def scale(im, s):
    if abs(s - 1) < 1e-3:
        return im
    w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
    a = np.array(im).astype(float)
    pm = a.copy(); pm[:, :, :3] *= pm[:, :, 3:4] / 255.0           # premultiply so edges do not go grey
    r = np.array(Image.fromarray(pm.astype(np.uint8), 'RGBA').resize((w, h), Image.LANCZOS)).astype(float)
    al = r[:, :, 3:4]
    rgb = np.where(al > 0, r[:, :, :3] * 255.0 / np.maximum(al, 1), 0)
    out = np.dstack([np.clip(rgb, 0, 255), np.where(al[:, :, 0] >= 110, 255, 0)]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')

def footprint(im):
    a = np.array(im)[:, :, 3] > 0
    ys, xs = np.where(a)
    yb = ys.max()
    low = xs[ys >= yb - 1]
    ax = float(low.mean())
    half = ys >= (ys.min() + yb) / 2
    xl, xr = xs[half].min(), xs[half].max() + 1
    # left vertex P(x, y+h) -> bottom vertex P(x+w, y+h) spans the x extent; bottom -> right vertex spans y
    fw = max(0.25, (ax - xl) / 32.0)
    fh = max(0.25, (xr - ax) / 32.0)
    return round(ax, 1), int(yb), round(fw, 2), round(fh, 2)

S = 0.86  # sheet pixels -> world pixels (props drawn a bit larger than the sheet ratio, like the reference shots)
PROPS = {
    # key: (rect x0,y0,x1,y1 on the sheet, scale, options)
    'cubicle_panel': ((22, 410, 90, 522), S, {}),
    'cubicle_corner': ((95, 394, 207, 523), S, {}),
    'cubicle_desk': ((206, 394, 358, 522), S, {}),
    'desk_chair': ((364, 394, 517, 523), S, {}),
    'chair_a': ((561, 390, 613, 463), S * 0.9, {'shadow': True}),
    'chair_b': ((526, 438, 577, 519), S * 0.9, {'shadow': True}),
    'chair_c': ((580, 449, 632, 522), S * 0.9, {'shadow': True}),
    'cabinet_beige': ((638, 400, 724, 523), S * 0.72, {}),  # QA: 4-drawer cabinet reads ~shoulder height
    'cabinet_grey': ((724, 396, 820, 523), S * 0.72, {}),
    'copier': ((825, 414, 905, 519), S, {}),
    'fax': ((907, 392, 981, 459), S * 0.8, {}),
    'printer': ((906, 459, 978, 524), S * 0.8, {}),
    'shredder': ((978, 413, 1078, 515), S * 0.82, {}),
    'cooler_a': ((1081, 408, 1133, 523), S * 0.68, {}),  # QA: ~0.9x player height incl. top face (was 0.85: as tall as the player)
    'cooler_b': ((1131, 408, 1181, 523), S * 0.68, {}),
    'box': ((1190, 400, 1250, 459), S, {'one': True}),
    'box_pallet': ((1249, 398, 1323, 462), S, {'one': True}),
    'box_b': ((1190, 461, 1250, 523), S, {'one': True}),
    'box_open': ((1249, 459, 1321, 524), S, {'one': True}),
    'plant': ((24, 566, 82, 654), S * 0.95, {}),
    'fern': ((80, 586, 147, 654), S * 0.95, {}),
    'palm': ((134, 559, 207, 654), S * 1.05, {}),
    'bin': ((214, 561, 253, 609), S, {}),
    'bin_full': ((214, 608, 253, 655), S, {}),
    'tray': ((254, 566, 309, 610), S, {}),
    'papers': ((257, 613, 306, 655), S, {}),
    'paperstack': ((309, 557, 363, 610), S, {}),
    'binders': ((309, 609, 363, 662), S, {}),
    'lamp': ((368, 556, 411, 607), S, {}),
    'corkboard': ((411, 555, 484, 607), S, {}),
    'coffeemaker': ((411, 603, 457, 656), S, {}),
    'clock': ((482, 559, 525, 604), S, {}),
    'clipboard': ((482, 604, 525, 654), S, {}),
    'powerstrip': ((1053, 101, 1174, 181), S, {}),
    'floormat': ((771, 120, 871, 181), S, {'one': True}),
}

prop_data = {}
for key, (rect, s, opt) in PROPS.items():
    im = cut(rect, keep='one' if opt.get('one') else 'all', drop_shadow=opt.get('shadow', False))
    im = clean_edge(scale(im, s))   # artfx: fringe -> outline colour
    ax, ay, fw, fh = footprint(im)
    prop_data[key] = {'src': png_uri(im), 'w': im.width, 'h': im.height, 'ax': ax, 'ay': ay, 'fw': fw, 'fh': fh}

# ── carpet: de-skew a diamond tile into a flat square, keep luminance only (floors colour it) ──
CARPETS = {'check': (22, 93, 169, 180), 'plain': (171, 93, 317, 180), 'pattern': (319, 93, 465, 181), 'worn': (467, 93, 612, 180), 'seam': (615, 93, 761, 180)}
N = 128  # texture covers 2 x 2 tiles (64 ground units per tile)
carpet_data = {}
for key, (x0, y0, x1, y1) in CARPETS.items():
    m = ~BG[y0:y1, x0:x1]
    ys, xs = np.where(m)
    top = (xs[ys == ys.min()].mean() + x0, ys.min() + y0)
    left = (xs.min() + x0, ys[xs == xs.min()].mean() + y0)
    right = (xs.max() + x0, ys[xs == xs.max()].mean() + y0)
    # the diamond's bottom vertex mirrors the top one (the slab edge below it is skipped)
    lum = np.zeros((N, N))
    gray = A.mean(2)
    for j in range(N):
        for i in range(N):
            u, v = 0.05 + 0.9 * (i + 0.5) / N, 0.05 + 0.9 * (j + 0.5) / N
            px = top[0] + u * (right[0] - top[0]) + v * (left[0] - top[0])
            py = top[1] + u * (right[1] - top[1]) + v * (left[1] - top[1])
            lum[j, i] = gray[int(py), int(px)]
    lo, hi = np.percentile(lum, 2), np.percentile(lum, 98)
    g = np.clip((lum - lo) / max(1, hi - lo), 0, 1)
    carpet_data[key] = {'src': png_uri(Image.fromarray((g * 255).astype(np.uint8), 'L')), 'n': N}

ICONS = {'coin': (884, 691, 929, 734), 'tickets': (670, 690, 712, 736), 'cup': (1022, 695, 1069, 737)}
icon_data = {k: png_uri(cut(r)) for k, r in ICONS.items()}

with open(OUT, 'w') as f:
    f.write('/* tiles.js: GENERATED by tools/build_tiles.py from assets/office-sheet.webp. Do not edit by hand. */\n')
    f.write('(function () {\n  const DD = (window.DD = window.DD || {});\n')
    f.write('  DD.propData = ' + json.dumps(prop_data, separators=(',', ':')) + ';\n')
    f.write('  DD.carpetData = ' + json.dumps(carpet_data, separators=(',', ':')) + ';\n')
    f.write('  DD.iconData = ' + json.dumps(icon_data, separators=(',', ':')) + ';\n')
    f.write('})();\n')

print('props', len(prop_data), 'carpets', len(carpet_data), 'icons', len(icon_data), 'bytes', os.path.getsize(OUT))
for k, d in prop_data.items():
    print('  %-15s %3dx%-3d  foot %.2f x %.2f' % (k, d['w'], d['h'], d['fw'], d['fh']))
