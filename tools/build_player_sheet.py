"""build_player_sheet.py: turn a player animation sheet (sheet 05 / 06 layout) into the game's player atlas.

    python3 tools/build_player_sheet.py SHEET NAME [--debug DIR]

In:  SHEET  a 1344x756 sheet: 4 rows x 6 labelled cells on magenta
            row 1 idle_1..6 · row 2 run_1..6 · row 3 atk_wind1, atk_wind2, atk_swing, atk_strike, atk_follow, atk_recover
            row 4 dash_1, dash_2, slide_1, hit_1, hit_2, hit_recover
Out: assets/players/NAME.png        atlas, one anim per row: idle 6, run 6, slash 6, dodge 3, hit 3 (empty hands)
     assets/players/NAME.json       {cw, ch, anims, hand}: hand = per-frame [x, y, angleDeg] grip in cell px
     assets/players/NAME_idle.png   the idle row at sheet resolution with its keys, for the SELECT EMPLOYEE cards
     assets/players/NAME_face.png   64x64 head-and-shoulders photo for the HUD ID card
     src/players.js                 regenerated from every look in assets/players/ (DD.playerArt[name])

What happens to each cell:
  1. key: magenta goes, the cell label is blanked, the figure is the biggest blob plus bits within 14 px of it;
     a magenta cast on the silhouette edge is pulled back toward neutral.
  2. the held item comes out: every frame bakes in a letter opener + lanyard + keys (and a swing streak, a paper
     scrap or dust in some). Whites/pinks with a magenta cast (b >= g, which skin never has) and the gold keys are
     cut when they touch the background; small pink blobs at the head are face edges and stay. Item pixels with
     body all round (keys over the trousers) are filled from the nearest body pixel instead of left as holes.
     The game draws the equipped weapon in the hand instead, at the grip point found here: where the cut item met
     the hand, pointing along the item.
  3. scale + place: one scale per sheet (idle height -> TARGET_H px), Lanczos on premultiplied colour, hard alpha,
     outline edge (artfx.clean_edge). Feet sit on each row's lowest point at the cell bottom; frames are centred on
     the torso (the body between 25 % and 55 % of its height), so the figure does not slide when an arm swings out.
"""
import argparse, json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from artfx import clean_edge, OUTLINE

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUTDIR = os.path.join(ROOT, 'assets', 'players')
ROWS = [(76, 223), (253, 400), (430, 577), (607, 754)]
COLS = [(3, 223), (226, 446), (450, 670), (674, 894), (897, 1118), (1121, 1341)]
# (anim, [(sheet row, col), ...]) in atlas row order
ANIMS = [('idle', [(0, i) for i in range(6)]), ('run', [(1, i) for i in range(6)]), ('slash', [(2, i) for i in range(6)]),
         ('dodge', [(3, 0), (3, 1), (3, 2)]), ('hit', [(3, 3), (3, 4), (3, 5)])]
TARGET_H = 62          # idle height in game px (the previous player stood 61 px tall)
PAD = 2                # empty px around the widest frame
# grips the detector gets wrong (cell px, after placement): on the recover frame it locks onto the tie or the hair
FIX = {'female': {('slash', 5): (47, 36, 30)}, 'male': {('slash', 5): (47, 36, 30)}}


def bgmask(c):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    return ((r - g) > 90) & ((b - g) > 90) & (np.abs(r - b) < 90)


def cut(a, y0, y1, x0, x1):
    c = a[y0:y1, x0:x1]; bg = bgmask(c); r, g, b = c[..., 0], c[..., 1], c[..., 2]
    plum = (g < 70) & (r - g > 35) & (b - g > 25)          # dark magenta fringe: background where it touches background
    bg = ndimage.binary_propagation(bg, mask=bg | plum); fg = ~bg
    dk = c[12].sum(1) < 330                               # the label: a dark box in the top-left corner; its width is
    lw = 0                                                 # the dark run from the left edge (gaps of a few px allowed),
    while lw < len(dk) and dk[lw:lw + 6].any(): lw += 1    # not the hair that may cross the same row further right
    lw = lw + 3 if lw else 0
    fg[:27, :lw] = False
    lab, n = ndimage.label(fg); sizes = ndimage.sum(fg, lab, range(1, n + 1))
    body = lab == (np.argmax(sizes) + 1); near = ndimage.binary_dilation(body, iterations=14)
    keep = np.zeros_like(fg)
    for i, s in enumerate(sizes, 1):
        if s >= 6 and (near & (lab == i)).any(): keep |= lab == i
    return np.dstack([c, keep * 255]).astype(np.uint8)


def despill(t):
    t = t.copy(); c = t[..., :3].astype(int); al = t[..., 3] > 0
    edge = al & ndimage.binary_dilation(~al, iterations=2)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    spill = np.minimum(r, b) - g; fix = edge & (spill > 20); m = np.clip(spill - 20, 0, None)
    c[..., 0] = np.where(fix, r - m * 0.8, r); c[..., 2] = np.where(fix, b - m * 0.8, b)
    t[..., :3] = np.clip(c, 0, 255)
    t[..., 3] = np.where(edge & (spill > 70), 0, t[..., 3])
    return t


def itemmask(t):
    c = t[..., :3].astype(int); al = t[..., 3] > 0; r, g, b = c[..., 0], c[..., 1], c[..., 2]
    lum = c.mean(2)
    tint = (lum > 100) & (b >= g + 5) & (b <= r + 5) & (r > 130)        # blade, paper, ring, cord, streak, dust
    gold = ((r > 150) & (g > 130) & (r - b > 70) & (g - b > 60) & (abs(r - g) < 45)) | \
           ((g > b + 40) & (r >= g) & (r < 130) & (g > 35) & (b < 25))   # the keys and their dark outline
    cand = ndimage.binary_closing(al & (tint | gold), iterations=1) & al
    core = al & (((lum > 185) & (b >= g + 8)) | ((r > g + 60) & (b > g + 40) & (r > 170)) | gold)
    lab, n = ndimage.label(cand, structure=np.ones((3, 3)))
    out = np.zeros_like(cand); bgn = ndimage.binary_dilation(~al, iterations=1)
    body = al & ~cand; ys = np.nonzero(body.any(1))[0]; top = ys.min()
    hx = np.nonzero(body[top:top + 28].any(0))[0].mean(); hy = top + 8
    for i in range(1, n + 1):
        m = lab == i; cy, cx = ndimage.center_of_mass(m)
        if (gold & m).sum() >= 6 and (gold & m).sum() > 0.4 * m.sum(): out |= m; continue
        bright = (m & (lum > 205) & (b >= g)).sum()
        if np.hypot(cy - hy - 10, cx - hx) < 22 and bright < 6: continue   # face edge, not an item
        ring = ndimage.binary_dilation(m, iterations=1) & ~m
        if ring.sum() and (ring & bgn).sum() / ring.sum() > 0.2 and m.sum() >= 4 and (core & m).sum() >= 5: out |= m
    # grow the cut into the rest of the keys and the item's dark outline: olive / yellow shades (skin and blonde hair
    # are much redder: r - g > 35) and near-black ink that sits between the cut and the background
    olive = al & (g - b > 30) & (r - g < 35) & (r >= g - 5)
    ink = al & (lum < 70) & ndimage.binary_dilation(~al, iterations=1)
    ya = np.nonzero(al.any(1))[0]; head = np.zeros_like(al); head[:int(ya.min() + (ya.max() - ya.min()) * 0.22)] = True
    for _ in range(3):
        ring = ndimage.binary_dilation(out, iterations=1) & ~out
        out |= ring & (olive | ink) & ~head
    # the head keeps its hair: nothing dull is cut in the top 22 % of the figure (a raised blade is bright and goes)
    lab2, n2 = ndimage.label(out & head, structure=np.ones((3, 3)))
    for i in range(1, n2 + 1):
        m = lab2 == i
        if (m & (lum > 205) & (b >= g)).sum() < 6: out &= ~m
    # dust kicked up by the slide: light, unsaturated pixels at the feet (shoes are dark)
    sat = (c.max(2) - c.min(2)) / np.maximum(c.max(2), 1); ys = np.nonzero(al.any(1))[0]
    feet = np.zeros_like(al); feet[int(ys.max() - (ys.max() - ys.min()) * 0.14):] = True
    out |= feet & al & (lum > 140) & (sat < 0.25)
    return out


def grip(t, item):
    """Grip point and angle: where the biggest item blob meets the body, pointing to the blob's far end."""
    al = t[..., 3] > 0; body = al & ~item
    lab, n = ndimage.label(item, structure=np.ones((3, 3)))
    if not n: return None
    ys = np.nonzero(body.any(1))[0]; top = ys.min(); hx = np.nonzero(body[top:top + 28].any(0))[0].mean()
    sizes = ndimage.sum(item, lab, range(1, n + 1))
    lum = t[..., :3].astype(int).mean(2)
    for i in range(n):                                        # dull blobs at the head are hair fringe, never the hand
        m = lab == i + 1; cy, cx = ndimage.center_of_mass(m)
        if np.hypot(cy - top - 18, cx - hx) < 26 and (m & (lum > 205)).sum() < 6: sizes[i] = 0
        if cy > ys.max() - (ys.max() - top) * 0.14: sizes[i] = 0       # slide dust at the feet
    if sizes.max() == 0: return None
    big = lab == (np.argmax(sizes) + 1)
    touch = big & ndimage.binary_dilation(body, iterations=2)
    if touch.sum() < 2: return None
    gy, gx = ndimage.center_of_mass(touch)
    ys, xs = np.nonzero(big); d = np.hypot(ys - gy, xs - gx); far = d >= np.percentile(d, 85)
    fy, fx = ys[far].mean(), xs[far].mean()
    return gx, gy, float(np.degrees(np.arctan2(fy - gy, fx - gx)))


def unitem(t, item):
    """Remove the item: inside the body it is filled from the nearest body pixel, outside it becomes transparent."""
    t = t.copy(); al = t[..., 3] > 0; body = al & ~item
    hull = ndimage.binary_fill_holes(ndimage.binary_closing(body, iterations=2, border_value=0))
    fill = item & hull; t[item & ~hull, 3] = 0
    if fill.any():
        _, (iy, ix) = ndimage.distance_transform_edt(~body, return_indices=True)
        t[fill] = t[iy[fill], ix[fill]]
    a = t[..., 3] > 0                                         # drop crumbs left behind
    lab, n = ndimage.label(a)
    if n > 1:
        s = ndimage.sum(a, lab, range(1, n + 1)); big = np.argmax(s) + 1
        keep = (lab == big) | np.isin(lab, [i + 1 for i in range(n) if s[i] >= 80])   # dust, scraps and cut-off ends go
        t[~keep, 3] = 0
    return t


def scale(t, k):
    h, w = t.shape[:2]; W, H = max(1, round(w * k)), max(1, round(h * k))
    a = t[..., 3:4].astype(np.float32) / 255; pm = np.dstack([t[..., :3] * a, a * 255]).astype(np.float32)
    ch = [np.asarray(Image.fromarray(pm[..., i]).resize((W, H), Image.LANCZOS)) for i in range(4)]
    al = np.clip(ch[3], 0, 255); rgb = np.dstack(ch[:3]) / np.maximum(al[..., None] / 255, 1e-3)
    out = np.dstack([np.clip(rgb, 0, 255), np.where(al > 110, 255, 0)]).astype(np.uint8)
    return out


def torso_x(t):
    a = t[..., 3] > 0; ys = np.nonzero(a.any(1))[0]; y0, y1 = ys.min(), ys.max()
    band = a[int(y0 + (y1 - y0) * 0.25): int(y0 + (y1 - y0) * 0.55) + 1]
    return np.nonzero(band)[1].mean()


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('sheet'); ap.add_argument('name'); ap.add_argument('--debug')
    A = ap.parse_args()
    a = np.asarray(Image.open(A.sheet).convert('RGB')).astype(int)
    cells = {}
    for _, fr in ANIMS:
        for (ri, ci) in fr:
            t = despill(cut(a, *ROWS[ri], *COLS[ci])); m = itemmask(t)
            cells[(ri, ci)] = (unitem(t, m), grip(t, m), m)
    idle_h = np.median([np.ptp(np.nonzero(cells[(0, i)][0][..., 3].any(1))[0]) for i in range(6)])
    k = TARGET_H / idle_h
    # scale every cell; per sheet row, the lowest foot of the row sits on the cell bottom
    placed = {}
    for key, (t, g, _) in cells.items():
        s = scale(t, k); ys, xs = np.nonzero(s[..., 3]); placed[key] = (s, g, ys, xs)
    rowfoot = {r: max(p[2].max() for kk, p in placed.items() if kk[0] == r) for r in range(4)}
    half, top = 0, 0
    for (r, c), (s, g, ys, xs) in placed.items():
        tx = torso_x(s); half = max(half, tx - xs.min(), xs.max() - tx); top = max(top, rowfoot[r] - ys.min())
    CW = int(np.ceil(half)) * 2 + PAD * 2; CH = int(top) + 1 + PAD
    atlas = np.zeros((CH * len(ANIMS), CW * 6, 4), np.uint8); hand = {}; anims = {}
    for row, (name, fr) in enumerate(ANIMS):
        anims[name] = {'row': row, 'n': len(fr)}; hand[name] = []
        for f, key in enumerate(fr):
            s, g, ys, xs = placed[key]
            ox = int(round(CW / 2 - torso_x(s))); oy = CH - 1 - rowfoot[key[0]]
            y0, x0 = row * CH, f * CW
            for yy, xx in zip(ys, xs):
                Y, X = yy + oy, xx + ox
                if 0 <= Y < CH and 0 <= X < CW: atlas[y0 + Y, x0 + X] = s[yy, xx]
            hand[name].append(None if g is None else [round(g[0] * k + ox, 1), round(g[1] * k + oy, 1), round(g[2])])
        known = [h for h in hand[name] if h]                     # a frame with no item borrows its neighbour's grip
        for f in range(len(fr)):
            if hand[name][f] is None:
                j = min((abs(i - f), i) for i, h in enumerate(hand[name]) if h)[1] if known else None
                hand[name][f] = list(hand[name][j]) if j is not None else [CW / 2, CH * 0.6, 30]
    # the magenta fringe that survives keying (pink on blonde hair, plum on dark hair) becomes the outline colour
    al = atlas[..., 3] > 0; edge = al & ~ndimage.binary_erosion(al); c = atlas[..., :3].astype(int)
    cast = edge & (c[..., 2] > c[..., 1] + 8) & (c[..., 0] > c[..., 1] + 8)
    atlas[cast, :3] = OUTLINE
    # The baked item is a lanyard on a letter opener, so its direction swings with the keys and would spin the drawn
    # weapon from frame to frame. Only the attack keeps the measured direction; elsewhere a raised front hand
    # (right of the torso, upper half) points the weapon up, any other hand holds it forward-down, as before.
    for name, hs in hand.items():
        for f, h in enumerate(hs):
            if name == 'slash' and f in (0, 1, 3, 4): continue
            h[2] = -95 if (h[0] > CW / 2 + 8 and h[1] < CH * 0.5) else 30
    sl = hand['slash']; sl[2] = [sl[1][0], sl[1][1], -100]       # the swing frame: arm still up, blade coming over
    for (name, f), v in FIX.get(A.name, {}).items(): hand[name][f] = list(v)
    img = clean_edge(Image.fromarray(atlas, 'RGBA'))
    os.makedirs(OUTDIR, exist_ok=True)
    img.save(os.path.join(OUTDIR, A.name + '.png'))
    json.dump({'cw': CW, 'ch': CH, 'anims': anims, 'hand': hand}, open(os.path.join(OUTDIR, A.name + '.json'), 'w'), indent=1)
    portrait(a, A.name)
    print(A.name, 'scale %.3f' % k, 'cell', CW, CH)
    write_js()
    if A.debug:
        os.makedirs(A.debug, exist_ok=True)
        rev = Image.new('RGBA', (atlas.shape[1], atlas.shape[0]), (70, 90, 70, 255)); rev.alpha_composite(img)
        from PIL import ImageDraw
        d = ImageDraw.Draw(rev)
        for row, (name, fr) in enumerate(ANIMS):
            for f in range(len(fr)):
                x, y, ang = hand[name][f]; X, Y = f * CW + x, row * CH + y
                d.line([(X, Y), (X + 8 * np.cos(np.radians(ang)), Y + 8 * np.sin(np.radians(ang)))], fill=(255, 0, 0, 255))
                d.point([(X, Y)], fill=(255, 255, 0, 255))
        rev.resize((rev.width * 4, rev.height * 4), Image.NEAREST).save(os.path.join(A.debug, A.name + '_review.png'))


def portrait(a, name):
    """The idle row at sheet resolution, item and all, for the SELECT EMPLOYEE cards: NAME_idle.png (6 frames)."""
    fr = []
    for i in range(6):
        t = despill(cut(a, *ROWS[0], *COLS[i])); al = t[..., 3] > 0
        edge = al & ~ndimage.binary_erosion(al); c = t[..., :3].astype(int)
        t[edge & (c[..., 2] > c[..., 1] + 8) & (c[..., 0] > c[..., 1] + 8), :3] = OUTLINE
        fr.append(t)
    foot = max(np.nonzero(t[..., 3].any(1))[0].max() for t in fr)
    top = min(np.nonzero(t[..., 3].any(1))[0].min() for t in fr)
    cx = [torso_x(t) for t in fr]; half = max(max(cx[i] - np.nonzero(t[..., 3].any(0))[0].min(), np.nonzero(t[..., 3].any(0))[0].max() - cx[i]) for i, t in enumerate(fr))
    W = int(np.ceil(half)) * 2 + 4; H = foot - top + 3
    out = np.zeros((H, W * 6, 4), np.uint8)
    for i, t in enumerate(fr):
        ox = int(round(W / 2 - cx[i])); ys, xs = np.nonzero(t[..., 3])
        for yy, xx in zip(ys, xs):
            X = xx + ox
            if 0 <= X < W: out[yy - top + 1, i * W + X] = t[yy, xx]
    Image.fromarray(out, 'RGBA').save(os.path.join(OUTDIR, name + '_idle.png'))
    # the HUD ID-card photo: head and shoulders of the first idle frame on the badge's steel blue, 64x64
    f0 = out[:, :W]; a0 = f0[..., 3] > 0; ys = np.nonzero(a0.any(1))[0]; top = ys.min()
    hxs = np.nonzero(a0[top:top + 30].any(0))[0]; hx = int(round((hxs.min() + hxs.max()) / 2))
    S = 62; x0 = hx - S // 2; crop = np.zeros((S, S, 4), np.uint8)
    for yy in range(S):
        for xx in range(S):
            Y, X = top - 4 + yy, x0 + xx
            if 0 <= Y < f0.shape[0] and 0 <= X < W: crop[yy, xx] = f0[Y, X]
    face = Image.new('RGBA', (64, 64), (157, 181, 194, 255)); face.alpha_composite(Image.fromarray(crop, 'RGBA'), (1, 2))
    face.convert('RGB').save(os.path.join(OUTDIR, name + '_face.png'))
    meta = os.path.join(OUTDIR, name + '.json'); d = json.load(open(meta)); d['portrait'] = {'w': int(W), 'h': int(H), 'n': 6}
    json.dump(d, open(meta, 'w'), indent=1)


def write_js():
    import base64
    looks = {}
    for f in sorted(os.listdir(OUTDIR)):
        if not f.endswith('.json'): continue
        n = f[:-5]; d = json.load(open(os.path.join(OUTDIR, f)))
        d['src'] = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(OUTDIR, n + '.png'), 'rb').read()).decode()
        pi = os.path.join(OUTDIR, n + '_idle.png')
        pf = os.path.join(OUTDIR, n + '_face.png')
        if os.path.exists(pf): d['face'] = 'data:image/png;base64,' + base64.b64encode(open(pf, 'rb').read()).decode()
        if 'portrait' in d and os.path.exists(pi):
            d['portrait']['src'] = 'data:image/png;base64,' + base64.b64encode(open(pi, 'rb').read()).decode()
        looks[n] = d
    with open(os.path.join(ROOT, 'src', 'players.js'), 'w') as o:
        o.write('/* players.js: the playable looks (atlas + per-frame grip), generated by tools/build_player_sheet.py.\n'
                ' * Do not edit by hand; rebuild from the sheets in assets/sheets/. */\n'
                '(function () {\n  const DD = (window.DD = window.DD || {});\n  DD.playerArt = ' + json.dumps(looks) + ';\n})();\n')


if __name__ == '__main__':
    main()
