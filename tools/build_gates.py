"""build_gates.py: sheet 10 (SECURITY TURNSTILE GATES) -> the Atrium's animated turnstile units.

    python3 tools/build_gates.py [--debug DIR]

In:  assets/sheets/turnstile-gates-sheet-10.webp   4 cols x 3 rows of labelled #FF00FF cells under section headers
       01 gate_closed      02 gate_unlock_ajar     03 gate_opening_mid   04 gate_fully_open
       05 gate_open_hold   06 gate_closing_start   07 gate_closing_mid   08 gate_shut_lock
       09 single_pedestal_left  10 single_pedestal_right  11 gate_lockdown_alarm  12 gate_broken_open
Out: src/gateart.js   DD.gateArt = { scale, d, s, w, len, slots: {'01 gate_closed': 'gate_closed', ...},
                                      frames: { name: { near, far, w, h, ax, ay } } }
       near / far: the frame split in two: the near cabinet with its flap, and the far one with its flap, so each
       is depth-sorted with its own cabinet (someone walking through the lane is in front of the far cabinet and
       behind the near one). Both halves share the frame's size and anchor.

A unit is two steel cabinets with the glass flaps between them: one lane. In the sheet the cabinets run along the
iso x axis (lanes along x) and the second cabinet sits one lane over along -y. Every frame keeps the cell's own
coordinates (the cabinets sit within a few px of the same place in all twelve cells), so one anchor serves them all:
(ax, ay) = the floor point under the lane's centre, in frame px. The engine mirrors a unit for a row whose lanes run
along y. d / w / len are the unit's lane spacing (cabinet centre to centre), cabinet thickness and cabinet length in
tiles at the game scale, which the Atrium's turnstile rows are laid out to (assets/sets/atrium-props.json).

What happens:
  1. cells from the sheet's grid lines (tools/sheetgrid.py): section headers and label strips are skipped;
  2. key: #FF00FF to alpha (the dark magenta fringe that touches it goes too), specks on the cell border dropped;
  3. glass: the flaps are see-through, so the sheet shows magenta through them. Those pixels (lavender / pink, light)
     become the engine's glass blue at partial alpha, keeping their light-dark structure;
  4. one scale: the cabinet spacing becomes D_TILES tiles.
"""
import argparse, base64, io, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheetgrid import grid

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SRC = os.path.join(ROOT, 'assets', 'sheets', 'turnstile-gates-sheet-10.webp')
OUT = os.path.join(ROOT, 'src', 'gateart.js')
NAMES = ['gate_closed', 'gate_unlock_ajar', 'gate_opening_mid', 'gate_fully_open', 'gate_open_hold', 'gate_closing_start',
         'gate_closing_mid', 'gate_shut_lock', 'single_pedestal_left', 'single_pedestal_right', 'gate_lockdown_alarm', 'gate_broken_open']
SLOTS = ['%02d %s' % (i + 1, n) for i, n in enumerate(NAMES)]
INK = (34, 30, 44)
# measured on frame 01/04 (cell px): the floor point under the lane centre, and the unit's geometry in sheet tiles
# (one sheet tile = 64 x 32 px at sheet scale is not assumed: these are fitted, see --debug's overlay)
LANE = (175.6, 124.2)       # cell px: floor under the middle of the lane (midway between the two cabinets' centres)
SHEET_D = 2.875             # cabinet centre spacing across the lane (y), in sheet tiles (64 x 32 px)
SHEET_S = 0.69              # the far cabinet sits this much further along the lane (x) than the near one
SHEET_W = 0.57              # cabinet thickness, sheet tiles
SHEET_LEN = 2.10            # cabinet length along the lane, sheet tiles
SHEET_H = 72                # cabinet height, sheet px (the near half's volume, for the depth split)
D_TILES = 1.4               # game: lane spacing (cabinet centre to centre across the lane)


def key(t):
    r, g, b = t[..., 0].astype(int), t[..., 1].astype(int), t[..., 2].astype(int)
    bg = ((r - g) > 80) & ((b - g) > 80) & (np.abs(r - b) < 100) & (g < 120)
    plum = (g < 70) & (r - g > 35) & (b - g > 35)
    bg = ndimage.binary_propagation(bg, mask=bg | plum)
    fg = ~bg; lab, n = ndimage.label(fg, structure=np.ones((3, 3)))
    keep = np.zeros_like(fg); H, W = fg.shape
    for k in range(1, n + 1):
        m = lab == k; ys, xs = np.nonzero(m)
        if len(ys) < 10 or ys.min() <= 1 or xs.min() <= 1 or ys.max() >= H - 2 or xs.max() >= W - 2: continue
        keep |= m
    out = np.dstack([t, keep * 255]).astype(np.float64)
    # glass: light, magenta-tinted, not steel and not a coloured lamp
    L = t.mean(2); sat = (t.max(2) - t.min(2)).astype(float)
    pinkish = keep & (r - g > 22) & (b - g > 22) & (np.abs(r - b) < 70) & (L > 95)
    lamp = (r > 200) & (g < 120) & (b < 120)
    gl = pinkish & ~lamp
    lum = L[gl]
    out[gl, 0] = np.clip(120 + (lum - 120) * 0.7, 60, 235)
    out[gl, 1] = np.clip(170 + (lum - 120) * 0.7, 90, 245)
    out[gl, 2] = np.clip(200 + (lum - 120) * 0.6, 120, 255)
    out[gl, 3] = np.clip(110 + (lum - 120) * 0.6, 90, 190)
    edge = keep & ~ndimage.binary_erosion(keep) & ~gl
    out[edge & (r > g + 40) & (b > g + 40), :3] = INK
    # despill: the magenta backdrop bleeds into steel and glass edges; take the cast out (lamps keep their red)
    rest = keep & ~gl & ~lamp
    m = np.clip(np.minimum(out[..., 0], out[..., 2]) - out[..., 1], 0, None) * rest
    out[..., 0] -= m; out[..., 2] -= 0.6 * m
    return out.astype(np.uint8)


def P(x, y, z=0):
    return (LANE[0] + (x - y) * 32, LANE[1] + (x + y) * 16 - z)


def box(cx, cy, L, W):
    return cx - L / 2, cx + L / 2, cy - W / 2, cy + W / 2


NEAR = box(-SHEET_S / 2, SHEET_D / 2, SHEET_LEN, SHEET_W)
FAR = box(SHEET_S / 2, -SHEET_D / 2, SHEET_LEN, SHEET_W)


def near_mask(shape):
    """Pixels of the near cabinet, its flap and the near half of the lane: the screen hull of the volume from the lane's
    centre line to the near cabinet's outer face, cabinet length (+ a margin) long, cabinet height (+ lamps) tall."""
    x0, x1 = NEAR[0] - 0.15, NEAR[1] + 0.15; y0, y1 = 0.0, NEAR[3] + 0.08; zt = SHEET_H + 14
    pts = [P(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (0, zt)]
    from scipy.spatial import ConvexHull
    hp = np.array(pts); hull = hp[ConvexHull(hp).vertices]
    m = Image.new('L', (shape[1], shape[0]), 0); ImageDraw.Draw(m).polygon([tuple(p) for p in hull], fill=255)
    below = Image.new('L', (shape[1], shape[0]), 0)   # anything lower on screen than the lane's centre line (signs, debris)
    ImageDraw.Draw(below).polygon([P(-9, 0), P(9, 0), (P(9, 0)[0], shape[0] + 50), (P(-9, 0)[0], shape[0] + 50)], fill=255)
    return (np.asarray(m) > 0) | (np.asarray(below) > 0)


def scale(t, k):
    h, w = t.shape[:2]; W, H = max(1, round(w * k)), max(1, round(h * k))
    a = t[..., 3:4].astype(np.float32) / 255; pm = np.dstack([t[..., :3] * a, a * 255]).astype(np.float32)
    ch = [np.asarray(Image.fromarray(pm[..., i]).resize((W, H), Image.LANCZOS)) for i in range(4)]
    al = np.clip(ch[3], 0, 255); rgb = np.dstack(ch[:3]) / np.maximum(al[..., None] / 255, 1e-3)
    al = np.where(al > 200, 255, np.where(al < 40, 0, al))   # steel hard-edged, glass stays see-through
    return np.dstack([np.clip(rgb, 0, 255), al]).astype(np.uint8)


def png(t):
    b = io.BytesIO(); Image.fromarray(t, 'RGBA').save(b, 'PNG', optimize=True); return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--debug'); A = ap.parse_args()
    a = np.asarray(Image.open(SRC).convert('RGB'))
    cols, rows = grid(a, 4, 3)
    cw0 = min(x1 - x0 for x0, x1 in cols); ch0 = min(y1 - y0 for y0, y1 in rows)
    k = D_TILES / SHEET_D
    frames, dbg = {}, []
    nm = near_mask((ch0, cw0))
    for i, name in enumerate(NAMES):
        (x0, x1), (y0, y1) = cols[i % 4], rows[i // 4]
        t = key(a[y0:y0 + ch0, x0:x0 + cw0])
        tn, tf = t.copy(), t.copy(); tn[~nm, 3] = 0; tf[nm, 3] = 0
        sn, sf = scale(tn, k), scale(tf, k)
        frames[name] = {'near': png(sn), 'far': png(sf), 'w': int(sn.shape[1]), 'h': int(sn.shape[0]), 'ax': int(round(LANE[0] * k)), 'ay': int(round(LANE[1] * k))}
        dbg.append((name, sn, sf))
    art = {'scale': round(k, 4), 'd': D_TILES, 's': round(SHEET_S * k, 3), 'w': round(SHEET_W * k, 3), 'len': round(SHEET_LEN * k, 3),
           'slots': {l: n for l, n in zip(SLOTS, NAMES)}, 'frames': frames}
    with open(OUT, 'w') as o:
        o.write('/* gateart.js: GENERATED by tools/build_gates.py from assets/sheets/turnstile-gates-sheet-10.webp. Do not edit by hand.\n'
                ' * Atrium turnstile units (one lane each); anchor (ax, ay) = floor point under the lane centre. */\n'
                '(function () {\n  const DD = (window.DD = window.DD || {});\n  DD.gateArt = ' + json.dumps(art) + ';\n})();\n')
    print('scale %.3f' % k, 'frame', frames['gate_closed']['w'], frames['gate_closed']['h'], 'anchor', frames['gate_closed']['ax'], frames['gate_closed']['ay'],
          'w %.2f len %.2f' % (art['w'], art['len']), os.path.getsize(OUT) // 1024, 'KB')
    if A.debug:
        os.makedirs(A.debug, exist_ok=True)
        # sheet-scale overlay of the fitted footprint on frame 01 and 04: two cabinet boxes and the lane centre
        for fn in ('gate_closed', 'gate_fully_open', 'gate_lockdown_alarm'):
            i = NAMES.index(fn); (x0, x1), (y0, y1) = cols[i % 4], rows[i // 4]
            im = Image.new('RGBA', (cw0, ch0), (60, 80, 60, 255)); im.alpha_composite(Image.fromarray(key(a[y0:y0 + ch0, x0:x0 + cw0]), 'RGBA'))
            D = ImageDraw.Draw(im)
            for bx0, bx1, by0, by1 in (NEAR, FAR):
                D.polygon([P(bx0, by0), P(bx1, by0), P(bx1, by1), P(bx0, by1)], outline=(255, 255, 0, 255))
            ov = Image.new('RGBA', im.size, (0, 0, 0, 0)); ov.putalpha(Image.fromarray((nm * 60).astype(np.uint8))); im.alpha_composite(ov)
            D.ellipse([LANE[0] - 3, LANE[1] - 3, LANE[0] + 3, LANE[1] + 3], outline=(0, 255, 255, 255))
            im.resize((cw0 * 3, ch0 * 3), Image.NEAREST).save(os.path.join(A.debug, 'fit_' + fn + '.png'))
        W = Image.new('RGBA', (4 * 120, 3 * 110), (60, 80, 60, 255)); D = ImageDraw.Draw(W)
        for i, (name, sn, sf) in enumerate(dbg):
            ox, oy = (i % 4) * 120 + 60, (i // 4) * 110 + 75; f = frames[name]
            W.alpha_composite(Image.fromarray(sf, 'RGBA'), (ox - f['ax'], oy - f['ay']))
            W.alpha_composite(Image.fromarray(sn, 'RGBA'), (ox - f['ax'], oy - f['ay']))
            D.line([(ox - 4, oy), (ox + 4, oy)], fill=(255, 255, 0, 255)); D.text((ox - 58, oy + 18), name, fill=(255, 255, 255, 255))
        W.resize((W.width * 2, W.height * 2), Image.NEAREST).save(os.path.join(A.debug, 'gates.png'))


if __name__ == '__main__':
    main()
