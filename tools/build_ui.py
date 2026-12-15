#!/usr/bin/env python3
"""build_ui.py: cut the UI sheets (assets/ui-sheet-menus.jpg, ui-sheet-review.jpg, ui-sheet-breakroom.jpg) into src/uiart.js.

Writes  DD.uiArt[key] = 'data:image/png;base64,...'  for the title logo, benefit-card emblems, supply icons, the rubber
stamp, the re-route dice, the ID-badge portrait, the HUD coffee cup, the TERMINATED stamp, the weapon icons, the hit
FX (sparks, WHACK!/THUD! callouts, paper sheets, coffee splash, heal sparkles), lunch items and the cook's frames.
It also merges the breakroom props (vending machine, Burger Joint counter, dining set, chair stack, bin) into
DD.propData so world.js / decor.js place and draw them like any other sheet prop (footprint from the silhouette).
Background is removed by flood-filling the sheet colour in from the crop border.

Usage: python3 tools/build_ui.py   (needs Pillow, numpy, scipy)
"""
import base64, io, os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHEETS = {'m': Image.open(os.path.join(ROOT, 'assets', 'ui-sheet-menus.jpg')).convert('RGB'),
          'r': Image.open(os.path.join(ROOT, 'assets', 'ui-sheet-review.jpg')).convert('RGB'),
          'b': Image.open(os.path.join(ROOT, 'assets', 'ui-sheet-breakroom.jpg')).convert('RGB')}
OUT = os.path.join(ROOT, 'src', 'uiart.js')

def uri(im):
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()

def cut(sheet, box, tol=30, keep_bg=False, scale=1.0):
    a = np.array(SHEETS[sheet].crop(box)).astype(int)
    if keep_bg:
        alpha = np.full(a.shape[:2], 255)
    else:
        border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
        bg = np.median(border, axis=0)
        close = np.abs(a - bg).max(2) < tol
        lab, n = ndimage.label(close)
        edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
        mask = ~np.isin(lab, list(edge))
        mask = ndimage.binary_opening(mask, iterations=1)
        mask = ndimage.binary_fill_holes(mask)
        ys, xs = np.where(mask)
        a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; mask = mask[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        alpha = mask * 255
    im = Image.fromarray(np.dstack([a, alpha]).astype(np.uint8), 'RGBA')
    if scale != 1.0: # premultiplied resize so cut edges do not go grey, then a hard alpha
        w, h = max(1, round(im.width * scale)), max(1, round(im.height * scale))
        pm = np.array(im).astype(float); pm[:, :, :3] *= pm[:, :, 3:4] / 255.0
        r = np.array(Image.fromarray(pm.astype(np.uint8), 'RGBA').resize((w, h), Image.LANCZOS)).astype(float)
        al = r[:, :, 3:4]; rgb = np.where(al > 0, r[:, :, :3] * 255.0 / np.maximum(al, 1), 0)
        im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.where(al[:, :, 0] >= 110, 255, 0)]).astype(np.uint8), 'RGBA')
    return im

def footprint(im):  # same rule as build_tiles.py: front corner = lowest pixel, footprint from the lower half's extent
    a = np.array(im)[:, :, 3] > 0
    ys, xs = np.where(a); yb = ys.max(); ax = float(xs[ys >= yb - 1].mean())
    half = ys >= (ys.min() + yb) / 2; xl, xr = xs[half].min(), xs[half].max() + 1
    return round(ax, 1), int(yb), round(max(0.25, (ax - xl) / 32.0), 2), round(max(0.25, (xr - ax) / 32.0), 2)

CUTS = {
    'logo':       ('m', (55, 150, 610, 350), 34, False),
    'mug':        ('r', (343, 458, 399, 504), 0, True),    # benefit-card emblems keep their coloured frame
    'tube':       ('r', (648, 458, 703, 504), 0, True),
    'badge':      ('r', (950, 458, 1005, 504), 0, True),
    'stapler':    ('m', (994, 470, 1059, 530), 26, False),
    'thermos':    ('m', (1074, 470, 1139, 532), 26, False),
    'tie':        ('m', (1154, 470, 1217, 532), 26, False),
    'lanyard':    ('m', (1233, 470, 1297, 532), 26, False),
    'postertube': ('m', (1074, 606, 1139, 668), 26, False),
    'stamp':      ('m', (1218, 130, 1282, 200), 30, False),
    'dice':       ('r', (846, 702, 879, 731), 0, True),
    'portrait':   ('m', (352, 482, 417, 546), 0, True),
    'cup':        ('m', (288, 478, 343, 523), 30, False),
    'terminated': ('m', (1162, 602, 1298, 645), 40, False),
    # ── sheet 3: weapons (inventory / shop / pickup icons + the swing sprite) ──
    'w_poster':   ('b', (42, 140, 116, 212), 22, False),
    'w_poster2':  ('b', (120, 138, 198, 213), 22, False),
    'w_posterb':  ('b', (40, 210, 118, 288), 22, False),
    'w_tube':     ('b', (120, 210, 198, 288), 22, False),
    'w_stapler':  ('b', (247, 150, 328, 203), 22, False),
    'w_staplerf': ('b', (247, 218, 390, 270), 22, False),
    'w_clip':     ('b', (412, 150, 481, 238), 22, False),
    'w_cliphold': ('b', (482, 150, 550, 239), 22, False),
    'w_clipbash': ('b', (549, 152, 645, 245), 22, False),
    'w_banner':   ('b', (40, 330, 128, 410), 22, False),
    'w_thermos':  ('b', (250, 335, 325, 415), 22, False),
    'w_mug':      ('b', (335, 348, 410, 408), 22, False),
    'w_tape':     ('b', (442, 348, 537, 422), 22, False),
    'w_phone':    ('b', (548, 345, 647, 425), 22, False),
    # ── hit FX ──
    'fx_spark':   ('b', (955, 145, 1007, 197), 16, False),
    'fx_burst':   ('b', (955, 200, 1015, 257), 16, False),
    'fx_whack':   ('b', (1018, 140, 1102, 202), 22, False),
    'fx_thud':    ('b', (1022, 203, 1100, 256), 22, False),
    'fx_paper1':  ('b', (1208, 160, 1243, 190), 18, False),
    'fx_paper2':  ('b', (1250, 160, 1282, 197), 18, False),
    'fx_paper3':  ('b', (1225, 222, 1268, 255), 18, False),
    'fx_splash':  ('b', (1130, 370, 1187, 422), 22, False),
    'fx_heal':    ('b', (1248, 368, 1300, 418), 14, False),
    # ── lunch items (shop cards) ──
    'i_burger':   ('b', (500, 510, 590, 575), 22, False),
    'i_soda':     ('b', (590, 505, 627, 572), 22, False),
    'i_coffee':   ('b', (630, 508, 670, 577), 22, False),
    'i_donut':    ('b', (672, 510, 735, 575), 22, False),
    # ── the cook: portrait + five counter frames (idle, wiping, grilling, serving, thumbs up) ──
    'cook_big':   ('b', (773, 483, 874, 604), 22, False),
    'cook_idle':  ('b', (889, 503, 964, 601), 22, False),
    'cook_wipe':  ('b', (970, 505, 1047, 601), 22, False),
    'cook_grill': ('b', (1052, 500, 1138, 603), 22, False),
    'cook_serve': ('b', (1144, 503, 1219, 601), 22, False),
    'cook_thumb': ('b', (1227, 503, 1303, 601), 22, False),
}
# world props: (sheet, box, tol, scale); scale puts the sheet art at character size next to the player
PROPS = {
    'vending':    ('b', (48, 508, 184, 718), 22, 0.46),
    'burgerjoint':('b', (227, 502, 476, 724), 22, 0.7),
    'dinerset':   ('b', (556, 603, 682, 717), 22, 0.62),
    'chairstack': ('b', (500, 618, 555, 705), 22, 0.6),
    'diner_bin':  ('b', (673, 633, 732, 717), 22, 0.5),
}
lines = ['/* uiart.js — GENERATED by tools/build_ui.py from assets/ui-sheet-*.jpg. Do not edit by hand. */',
         "(function () { 'use strict'; const DD = (window.DD = window.DD || {}); DD.uiArt = {"]
for k, (s, box, tol, keep) in CUTS.items():
    im = cut(s, box, tol or 30, keep)
    print('  %-11s %dx%d' % (k, im.width, im.height))
    lines.append("  %s: '%s'," % (k, uri(im)))
lines.append('};')
lines.append('  Object.assign(DD.propData || (DD.propData = {}), {')
for k, (sh, box, tol, sc) in PROPS.items():
    im = cut(sh, box, tol, False, sc); ax, ay, fw, fh = footprint(im)
    print('  %-11s %dx%d  foot %.2f x %.2f' % (k, im.width, im.height, fw, fh))
    lines.append("    %s: { src: '%s', w: %d, h: %d, ax: %s, ay: %d, fw: %s, fh: %s }," % (k, uri(im), im.width, im.height, ax, ay, fw, fh))
lines.append('  });')
lines.append('})();')
open(OUT, 'w').write('\n'.join(lines) + '\n')
print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')
