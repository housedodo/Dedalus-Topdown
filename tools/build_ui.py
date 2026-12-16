#!/usr/bin/env python3
"""build_ui.py: cut the UI sheets (assets/ui-sheet-*.jpg: menus, review, breakroom, hub, bosses, props, overtime) into src/uiart.js.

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
          'b': Image.open(os.path.join(ROOT, 'assets', 'ui-sheet-breakroom.jpg')).convert('RGB'),
          'h': Image.open(os.path.join(ROOT, 'assets', 'ui-sheet-hub.jpg')).convert('RGB'),        # mailroom hub + NPCs
          'x': Image.open(os.path.join(ROOT, 'assets', 'ui-sheet-bosses.jpg')).convert('RGB'),     # floor bosses
          'p': Image.open(os.path.join(ROOT, 'assets', 'ui-sheet-props.jpg')).convert('RGB'),      # interactive props
          'o': Image.open(os.path.join(ROOT, 'assets', 'ui-sheet-overtime.jpg')).convert('RGB')}   # overtime / side rooms / fired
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
    # ── sheet 4 (hub): mailroom NPCs. Stevie off-shift, the IT guy, the severance clerk (scaled to stand next to the player) ──
    'stv_sit':    ('h', (305, 420, 390, 540), 24, False, 0.58),
    'stv_drink':  ('h', (186, 404, 282, 540), 24, False, 0.58),
    'stv_shrug':  ('h', (400, 404, 496, 540), 24, False, 0.58),
    'it_cross':   ('h', (42, 586, 98, 726), 24, False, 0.58),
    'it_desk':    ('h', (108, 588, 244, 726), 24, False, 0.58),
    'it_angry':   ('h', (246, 586, 344, 726), 24, False, 0.58),
    'it_yell':    ('h', (583, 590, 684, 726), 24, False, 0.58),
    'clerk_desk': ('h', (998, 598, 1138, 724), 24, False, 0.58),
    'clerk_stamp':('h', (888, 610, 997, 724), 24, False, 0.58),
    # ── sheet 5 (bosses): portrait for the intro card + five combat frames each, pre-scaled to boss size ──
    'linda_face': ('x', (70, 86, 174, 206), 24, False),
    'linda_desk': ('x', (256, 90, 434, 206), 24, False, 0.8),
    'linda_alarm':('x', (486, 90, 634, 206), 24, False, 0.8),
    'linda_throw':('x', (701, 90, 854, 206), 24, False, 0.8),
    'linda_slam': ('x', (916, 90, 1074, 206), 24, False, 0.8),
    'linda_down': ('x', (1146, 98, 1284, 206), 24, False, 0.8),
    'gary_face':  ('x', (56, 238, 194, 362), 24, False),
    'gary_ride':  ('x', (253, 243, 397, 362), 24, False, 0.8),
    'gary_rush':  ('x', (481, 243, 634, 362), 24, False, 0.8),
    'gary_wrench':('x', (696, 243, 864, 362), 24, False, 0.8),
    'gary_spin':  ('x', (926, 243, 1104, 362), 24, False, 0.8),
    'gary_down':  ('x', (1148, 243, 1274, 362), 24, False, 0.8),
    'kane_face':  ('x', (76, 391, 189, 509), 24, False),
    'kane_mega':  ('x', (281, 391, 414, 509), 24, False, 0.8),
    'kane_point': ('x', (501, 391, 629, 509), 24, False, 0.8),
    'kane_binder':('x', (716, 391, 844, 509), 24, False, 0.8),
    'kane_double':('x', (896, 391, 1104, 509), 24, False, 0.8),
    'kane_down':  ('x', (1161, 391, 1289, 509), 24, False, 0.8),
    'sterl_face': ('x', (61, 541, 179, 664), 24, False),
    'sterl_stand':('x', (298, 546, 377, 664), 24, False, 0.8),
    'sterl_charge':('x', (486, 546, 629, 664), 24, False, 0.8),
    'sterl_slam': ('x', (721, 546, 859, 664), 24, False, 0.8),
    'sterl_spin': ('x', (901, 546, 1084, 664), 24, False, 0.8),
    'sterl_down': ('x', (1146, 546, 1279, 664), 24, False, 0.8),
    # ── sheet 6 (props): broken states that are not obstacles any more, a sliding chair, the wet-floor sign ──
    'chair_tip':  ('p', (296, 234, 387, 304), 24, False, 0.58),
    'chair_tip2': ('p', (379, 234, 464, 304), 24, False, 0.58),
    'chair_spin': ('p', (554, 113, 632, 207), 24, False, 0.58),
    'cooler_wreck':('p', (856, 143, 960, 300), 24, False, 0.40),
    'cab_burst':  ('p', (943, 368, 1077, 510), 24, False, 0.56),
    'beacon':     ('p', (696, 583, 757, 642), 24, False),
    'ot_sign':    ('p', (1208, 573, 1304, 644), 24, False),
    # ── sheet 7 (overtime): side-room doors, padlock, keycard, run-end art ──
    'door_supply':('o', (708, 142, 852, 364), 24, False, 0.5),
    'door_server':('o', (951, 142, 1145, 364), 24, False, 0.5),
    'padlock':    ('o', (865, 202, 916, 264), 24, False),
    'keycard':    ('o', (1156, 287, 1201, 337), 24, False),
    'stopwatch':  ('o', (62, 166, 120, 232), 24, False),
    'coffeepot':  ('o', (154, 528, 236, 598), 24, False),
    'fired':      ('o', (818, 466, 1152, 554), 40, False),
    'severed':    ('o', (718, 551, 807, 667), 0, True),
    'cash':       ('o', (1041, 573, 1126, 640), 24, False),
    'medal':      ('o', (1187, 570, 1246, 644), 24, False),
}
# world props: (sheet, box, tol, scale); scale puts the sheet art at character size next to the player
PROPS = {
    'vending':    ('b', (48, 508, 184, 718), 22, 0.46),
    'burgerjoint':('b', (227, 502, 476, 724), 22, 0.7),
    'dinerset':   ('b', (556, 603, 682, 717), 22, 0.62),
    'chairstack': ('b', (500, 618, 555, 705), 22, 0.6),
    'diner_bin':  ('b', (673, 633, 732, 717), 22, 0.5),
    # ── mailroom hub ──
    'pigeonhole': ('h', (803, 116, 892, 247), 24, 0.68),
    'mailcart':   ('h', (923, 116, 1034, 240), 24, 0.55),
    'wirecart':   ('h', (1036, 118, 1147, 240), 24, 0.55),
    'conveyor':   ('h', (1146, 108, 1298, 247), 24, 0.6),
    'conveyor_l': ('h', (693, 276, 907, 392), 24, 0.6),
    'palletjack': ('h', (1075, 271, 1182, 379), 24, 0.55),
    'pallet':     ('h', (1193, 268, 1307, 374), 24, 0.55),
    'clerkdesk':  ('h', (1058, 386, 1214, 540), 24, 0.55),
    'rack':       ('h', (1223, 383, 1307, 540), 24, 0.56),
    'mailbins':   ('h', (693, 446, 802, 527), 24, 0.55),
    'parcels':    ('h', (807, 457, 900, 529), 24, 0.55),
    'pillar':     ('h', (441, 207, 493, 350), 24, 0.62),
    # ── interactive props (props.js): swivel chairs, water coolers, filing cabinets ──
    'swivel_a':   ('p', (36, 116, 101, 207), 24, 0.58),
    'swivel_b':   ('p', (99, 116, 164, 207), 24, 0.58),
    'swivel_c':   ('p', (219, 111, 284, 207), 24, 0.58),
    'wcooler':    ('p', (693, 133, 777, 300), 24, 0.40),  # QA: matched to the wall-strip cooler (~0.9x player)
    'wcooler_cr': ('p', (783, 133, 858, 300), 24, 0.40),
    'filer':      ('p', (693, 413, 764, 507), 24, 0.56),
    'filer_tall': ('p', (766, 366, 842, 507), 24, 0.56),
    'filer_dmg':  ('p', (853, 383, 942, 507), 24, 0.56),
}
lines = ['/* uiart.js — GENERATED by tools/build_ui.py from assets/ui-sheet-*.jpg. Do not edit by hand. */',
         "(function () { 'use strict'; const DD = (window.DD = window.DD || {}); DD.uiArt = {"]
for k, v in CUTS.items():
    s, box, tol, keep = v[:4]
    im = cut(s, box, tol or 30, keep, v[4] if len(v) > 4 else 1.0)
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
