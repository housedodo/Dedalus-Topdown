"""build_boss_linda.py: sheet 07 (BOSS LINDA STERLING) -> the boss's frames, her reception desk and rage portrait.

    python3 tools/build_boss_linda.py [--debug DIR]

In:  assets/sheets/boss-linda-sterling-sheet-07.jpg   1024x1024, 4x4 labelled cells on #FF00FF
     01 phase1_desk_idle      02 phase1_alarm_reach    03 phase1_alarm_slam     04 phase1_alarm_recoil
     05 phase1_throw_windup   06 phase1_throw_release  07 phase1_throw_midair   08 phase1_desk_duck
     09 phase2_rage_stance    10 phase2_megaphone_blast 11 phase2_paper_cyclone 12 phase2_charge_strike
     13 phase2_hit_stagger    14 phase2_down_fall      15 phase2_defeat         16 phase2_rage_portrait
Out: src/bossart.js   DD.bossArt.linda = { slots: {'01 phase1_desk_idle': 'desk_idle', ...}, frames: { name: {src, w, h, ax, ay} }, desk: {src, w, h, ax, ay}, portrait }

What happens:
  1. key: #FF00FF goes to alpha (tolerant of JPEG noise), a magenta cast on the silhouette edge becomes the
     outline ink, bits touching the cell border (grid lines) are dropped; loose papers and sound rings stay.
  2. scale: one factor for the whole sheet, so the standing Linda of frame 09 is TARGET_H px tall (the floor
     bosses stand ~86 px); Lanczos on premultiplied colour, then hard alpha, so it reads as pixel art at 1x.
  3. anchor (ax, ay) = the floor point the boss's world position projects to, in frame px:
       desk frames (01-06, 08): the seat, a fixed point on the desk. Each desk frame is registered to frame 01 by
       its desk base, so the desk never jumps when the pose changes;
       standing frames: between the feet (the lowest rows of the figure); lying frames: under the hips.
  4. the desk alone (for when she has stepped out: frame 07 and phase 2) is frame 01 with Linda and her chair cut
     away above the desk's back edge and the desk top under her arms repainted. It shares the desk frames' anchor,
     so it lands exactly where the desk was drawn.
  5. frame 16 (the rage portrait) is kept at sheet size for the UI cards.
"""
import argparse, base64, io, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheetgrid import grid

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SRC = os.path.join(ROOT, 'assets', 'sheets', 'boss-linda-sterling-sheet-07.jpg')
OUT = os.path.join(ROOT, 'src', 'bossart.js')
COLS = ROWS = None         # cell rects, found from the sheet's own grid lines (tools/sheetgrid.py)
NAMES = ['desk_idle', 'alarm_reach', 'alarm_slam', 'alarm_recoil', 'throw_windup', 'throw_release', 'throw_midair', 'desk_duck',
         'rage_stance', 'megaphone_blast', 'paper_cyclone', 'charge_strike', 'hit_stagger', 'down_fall', 'defeat', 'rage_portrait']
# the sheet's own labelled slots (frame number + phase), kept in the output as art.slots: label -> frame name
SLOTS = ['%02d phase%d_%s' % (i + 1, 1 if i < 8 else 2, n) for i, n in enumerate(NAMES)]
DESK = {'desk_idle', 'alarm_reach', 'alarm_slam', 'alarm_recoil', 'throw_windup', 'throw_release', 'desk_duck'}
LYING = {'down_fall', 'defeat'}
TARGET_H = 88
INK = (40, 30, 44)
SEAT = (116, 124)          # frame 01 px: where Linda sits, on the floor under the desk's back edge (her world position)
# frame 01 px: Linda + chair above the desk's back edge (cut away), and the desk top under her arms (repainted)
CUT = [(78, 52), (154, 52), (154, 113), (140, 117), (115, 123), (95, 123), (78, 121)]
TOP = [(78, 121), (95, 123), (115, 123), (140, 117), (154, 113), (154, 139), (130, 145), (100, 146), (78, 143)]
EDGE = [(78, 121), (95, 123), (115, 123), (140, 117), (154, 113)]


def cell(a, i):
    (y0, y1), (x0, x1) = ROWS[i // 4], COLS[i % 4]
    t = a[y0:y1, x0:x1].copy(); r, g, b = t[..., 0], t[..., 1], t[..., 2]
    bg = ((r - g) > 90) & ((b - g) > 90) & (np.abs(r - b) < 90)
    plum = (g < 80) & (r - g > 35) & (b - g > 25)          # dark magenta fringe, background where it touches background
    bg = ndimage.binary_propagation(bg, mask=bg | plum)
    fg = ~bg; lab, n = ndimage.label(fg, structure=np.ones((3, 3)))
    keep = np.zeros_like(fg); H, W = fg.shape
    for k in range(1, n + 1):
        m = lab == k; ys, xs = np.nonzero(m)
        if len(ys) < 12 or ys.min() <= 2 or xs.min() <= 2 or ys.max() >= H - 3 or xs.max() >= W - 3: continue
        keep |= m
    edge = keep & ~ndimage.binary_erosion(keep)
    cast = edge & (r > g + 30) & (b > g + 30)                 # magenta-tinted rim -> ink
    t[cast] = INK
    return np.dstack([t, keep * 255]).astype(np.uint8)


def desk_base(t):
    """The desk's bottom-left: lowest opaque row and the leftmost column of the desk body (for registration)."""
    al = t[..., 3] > 0; c = t[..., :3].astype(int)
    wood = al & (c[..., 0] > 120) & (c[..., 0] - c[..., 2] > 40) & (c[..., 1] > 70) & (c[..., 1] < 175)
    ys, xs = np.nonzero(wood)
    lo = ys.max(); band = wood[lo - 40:lo + 1]
    return np.nonzero(band.any(0))[0].min(), lo


def empty_desk(t):
    t = t.copy(); c = t[..., :3].astype(int)
    def poly(p):
        m = Image.new('L', (t.shape[1], t.shape[0]), 0); ImageDraw.Draw(m).polygon(p, fill=255); return np.asarray(m) > 0
    cut = poly(CUT); top = poly(TOP) & ~cut
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    tan = (r > 200) & (g > 165) & (b > 110) & (b < 185) & (r - b > 45)
    ref = np.zeros_like(tan); ref[95:135, 175:200] = True
    c0 = np.median(c[tan & ref], 0)
    lum = c.mean(2); sat = (c.max(2) - c.min(2)) / np.maximum(c.max(2), 1); paper = (lum > 200) & (sat < 0.15)
    ys, xs = np.nonzero(top & ~paper)
    for y, x in zip(ys, xs): t[y, x, :3] = np.clip(c0 * (1.04 - 0.08 * (y - 113) / 33.0), 0, 255)
    t[cut, 3] = 0
    im = Image.fromarray(t, 'RGBA'); ImageDraw.Draw(im).line(EDGE, fill=(110, 78, 52, 255), width=1)
    return np.asarray(im).copy()


def scale(t, k):
    h, w = t.shape[:2]; W, H = max(1, round(w * k)), max(1, round(h * k))
    a = t[..., 3:4].astype(np.float32) / 255; pm = np.dstack([t[..., :3] * a, a * 255]).astype(np.float32)
    ch = [np.asarray(Image.fromarray(pm[..., i]).resize((W, H), Image.LANCZOS)) for i in range(4)]
    al = np.clip(ch[3], 0, 255); rgb = np.dstack(ch[:3]) / np.maximum(al[..., None] / 255, 1e-3)
    return np.dstack([np.clip(rgb, 0, 255), np.where(al > 110, 255, 0)]).astype(np.uint8)


def crop(t, ax, ay):
    ys, xs = np.nonzero(t[..., 3]); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return t[y0:y1, x0:x1], ax - x0, ay - y0


def feet(t, name):
    al = t[..., 3] > 0; lab, n = ndimage.label(al, structure=np.ones((3, 3)))
    body = lab == (np.argmax(ndimage.sum(al, lab, range(1, n + 1))) + 1)   # the figure, not the papers round her
    ys, xs = np.nonzero(body); lo = ys.max()
    if name in LYING:                                       # under the hips: the middle of the body's lower half
        sel = ys > ys.min() + (lo - ys.min()) * 0.5; return float(xs[sel].mean()), float(lo - 3)
    sel = ys >= lo - 6; return float(xs[sel].mean()), float(lo)


def png(t):
    b = io.BytesIO(); Image.fromarray(t, 'RGBA').save(b, 'PNG'); return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--debug'); A = ap.parse_args()
    global COLS, ROWS
    a = np.asarray(Image.open(SRC).convert('RGB')).astype(int)
    COLS, ROWS = grid(a.astype(np.uint8), 4, 4)
    cells = {NAMES[i]: cell(a, i) for i in range(16)}
    # scale from the rage stance: the figure (largest blob) is TARGET_H px tall in game
    al = cells['rage_stance'][..., 3] > 0; lab, n = ndimage.label(al, structure=np.ones((3, 3)))
    body = lab == (np.argmax(ndimage.sum(al, lab, range(1, n + 1))) + 1); ys = np.nonzero(body.any(1))[0]
    k = TARGET_H / (ys.max() - ys.min() + 1)
    bx0, by0 = desk_base(cells['desk_idle'])
    frames, dbg = {}, []
    for name in NAMES[:15]:
        t = cells[name]
        if name in DESK:                                    # registered on the desk base of frame 01, anchored at the seat
            dx, dy = desk_base(t); ax, ay = SEAT[0] + dx - bx0, SEAT[1] + dy - by0
        else: ax, ay = feet(t, name)
        s = scale(t, k); s, sax, say = crop(s, ax * k, ay * k)
        frames[name] = {'src': png(s), 'w': int(s.shape[1]), 'h': int(s.shape[0]), 'ax': int(round(sax)), 'ay': int(round(say))}
        dbg.append((name, s, sax, say))
    d = scale(empty_desk(cells['desk_idle']), k); d, dax, day = crop(d, SEAT[0] * k, SEAT[1] * k)
    # the desk's floor footprint in tiles around the seat (front panel extents), for its collision box
    desk = {'src': png(d), 'w': int(d.shape[1]), 'h': int(d.shape[0]), 'ax': int(round(dax)), 'ay': int(round(day))}
    por = cells['rage_portrait']; ys, xs = np.nonzero(por[..., 3]); por = por[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    art = {'scale': round(k, 4), 'slots': {l: n for l, n in zip(SLOTS, NAMES)}, 'frames': frames, 'desk': desk, 'portrait': png(por)}
    with open(OUT, 'w') as o:
        o.write('/* bossart.js: Linda Sterling (sheet 07), generated by tools/build_boss_linda.py. Do not edit by hand. */\n'
                '(function () {\n  const DD = (window.DD = window.DD || {}); DD.bossArt = DD.bossArt || {};\n'
                '  DD.bossArt.linda = ' + json.dumps(art) + ';\n})();\n')
    print('scale %.3f' % k, 'desk', desk['w'], desk['h'], 'anchor', desk['ax'], desk['ay'], 'bytes', os.path.getsize(OUT) // 1024, 'KB')
    if A.debug:
        os.makedirs(A.debug, exist_ok=True)
        W = Image.new('RGBA', (8 * 130, 2 * 130 + 130), (70, 90, 70, 255)); D = ImageDraw.Draw(W)
        for i, (name, s, ax, ay) in enumerate(dbg):
            ox, oy = (i % 8) * 130 + 65, (i // 8) * 130 + 115
            W.alpha_composite(Image.fromarray(s, 'RGBA'), (int(ox - round(ax)), int(oy - round(ay))))
            D.line([(ox - 4, oy), (ox + 4, oy)], fill=(255, 255, 0, 255)); D.text((ox - 60, oy + 4), name, fill=(255, 255, 255, 255))
        ox, oy = 65, 375; W.alpha_composite(Image.fromarray(d, 'RGBA'), (ox - desk['ax'], oy - desk['ay'])); D.line([(ox - 4, oy), (ox + 4, oy)], fill=(255, 255, 0, 255))
        W.resize((W.width * 2, W.height * 2), Image.NEAREST).save(os.path.join(A.debug, 'linda_frames.png'))


if __name__ == '__main__':
    main()
