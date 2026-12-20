#!/usr/bin/env python3
"""build_select_portraits.py: the SELECT EMPLOYEE idle animation from the four-frame idle sheets.

  python3 tools/build_select_portraits.py            # both looks
  python3 tools/build_select_portraits.py male

In:   assets/players/src/select_NAME.png   one row of four idle frames (idle_a..idle_d) on flat magenta, 1344 x 756,
                                           cells split by thin purple lines, a white "01 idle_a" label in each corner
Out:  assets/players/NAME_idle.png         the four frames side by side, feet on one line, character centred, true alpha
      assets/players/NAME_face.png         64 x 64 ID-card photo cut from frame a (head and shoulders)
      assets/players/NAME.json             portrait {w, h, n, seq}: seq = [[frame, ms], ...] (the loop, with a blink)
      src/players.js                       regenerated (tools/build_player_sheet.write_js)

The old strip was the 66 x 128 game sprite blown up 3x; these sheets are painted at card size, so the portrait is cut at
about 330 px tall and drawn smoothed. Background removal only takes magenta that is connected to the cell border, so the
pink gem on the poster tube (enclosed by its own outline) survives.
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'players')
SRC = os.path.join(OUT, 'src')
H_OUT = 330           # character height in the strip (the card shows it at ~0.83 of a 417 px screen)
OUTLINE = (30, 26, 40)
STEEL = (157, 181, 194)
# cell boxes (x0, y0, x1, y1) read off the sheets' grid lines; the label strip above the figure is skipped by size filtering
CELLS = {
    'male':   [(28, 108, 348, 648), (350, 108, 671, 648), (673, 108, 994, 648), (996, 108, 1316, 648)],
    'female': [(3, 196, 335, 560), (338, 196, 671, 560), (673, 196, 1006, 560), (1009, 196, 1341, 560)],
}
# the loop: breathe a-b, smirk d, back, and a blink (c) every few seconds
SEQ = [[0, 480], [1, 480], [3, 520], [1, 480], [0, 480], [1, 480], [2, 150], [1, 480]]


def magenta(a):
    """True where a pixel is the key colour or a darker shade of it (the floor shadow and the grid lines)."""
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    return (r - g > 70) & (b - g > 70) & (abs(r - b) < 60)


def cut_frame(a):
    h, w = a.shape[:2]
    mg = magenta(a)
    lab, n = ndimage.label(mg)
    border = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    # key colour is also trapped in pockets (arm against the torso, between the legs): any sizeable patch goes too; only
    # small enclosed patches (the pink gem on the tube) stay
    sizes0 = ndimage.sum(mg, lab, range(1, n + 1))
    rb = ndimage.mean(np.abs(a[..., 0].astype(int) - a[..., 2].astype(int)), lab, range(1, n + 1))  # key colour has r == b; the gem is pinker (r > b)
    for i in range(1, n + 1):
        if rb[i - 1] < 22: border.add(i)
    bg = np.isin(lab, list(border))
    fg = ~bg
    # keep the big connected figure (and anything of real size beside it); drops the white corner label and specks
    lab2, n2 = ndimage.label(ndimage.binary_dilation(fg, iterations=2))
    sizes = ndimage.sum(fg, lab2, range(1, n2 + 1))
    big = int(np.argmax(sizes)) + 1
    keep = np.zeros_like(fg)
    for i in range(1, n2 + 1):
        if i == big or sizes[i - 1] > 0.04 * sizes[big - 1]:
            keep |= (lab2 == i)
    fg &= keep
    alpha = fg.copy()
    # edge pixels still tinted by the key colour take the outline colour (as the in-game sprites do)
    rgb = a.copy().astype(int)
    edge = alpha & ~ndimage.binary_erosion(alpha, iterations=2)
    tint = (rgb[..., 0] - rgb[..., 1] > 28) & (rgb[..., 2] - rgb[..., 1] > 28)
    fix = edge & tint
    # a pink gem is tinted too but sits inside; only fix pixels that touch the outside
    rgb[fix] = OUTLINE
    out = np.zeros((h, w, 4), np.uint8)
    out[..., :3] = np.clip(rgb, 0, 255); out[..., 3] = alpha * 255
    return out


def build(name):
    sheet = np.array(Image.open(os.path.join(SRC, 'select_%s.png' % name)).convert('RGB'))
    frames = []
    for (x0, y0, x1, y1) in CELLS[name]:
        f = cut_frame(sheet[y0:y1, x0:x1])
        ys, xs = np.nonzero(f[..., 3])
        f = f[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        frames.append(f)
    hs = [f.shape[0] for f in frames]
    k = H_OUT / max(hs)                       # one scale for all four frames (a-d differ by a few pixels of breathing)
    scaled = []
    for f in frames:
        im = Image.fromarray(f, 'RGBA').resize((max(1, round(f.shape[1] * k)), max(1, round(f.shape[0] * k))), Image.LANCZOS)
        a = np.array(im)
        a[..., 3] = np.where(a[..., 3] >= 128, 255, 0)   # crisp edge again after the resample
        scaled.append(a)
    # centre on the feet: x of the lowest 12% of the figure
    def foot_x(a):
        ys = np.nonzero(a[..., 3].any(1))[0]; lo = a[ys.max() - int(len(ys) * 0.12):ys.max() + 1]
        xs = np.nonzero(lo[..., 3].any(0))[0]; return (xs.min() + xs.max()) / 2
    cx = [foot_x(a) for a in scaled]
    half = max(max(cx[i], a.shape[1] - cx[i]) for i, a in enumerate(scaled))
    W = int(np.ceil(half)) * 2 + 6; H = max(a.shape[0] for a in scaled) + 2
    strip = np.zeros((H, W * len(scaled), 4), np.uint8)
    for i, a in enumerate(scaled):
        ox = int(round(W / 2 - cx[i])); oy = H - 1 - a.shape[0]          # feet on one baseline
        h, w = a.shape[:2]
        x0 = max(0, ox); x1 = min(W, ox + w)
        strip[oy:oy + h, i * W + x0:i * W + x1] = a[:, x0 - ox:x1 - ox]
    Image.fromarray(strip, 'RGBA').save(os.path.join(OUT, name + '_idle.png'))
    # ID-card photo: head and shoulders of frame a
    f0 = strip[:, :W]; ys = np.nonzero(f0[..., 3].any(1))[0]; top = ys.min()
    hxs = np.nonzero(f0[top:top + int(H * 0.12), :, 3].any(0))[0]; hx = (hxs.min() + hxs.max()) // 2
    S = int(H * 0.30); x0 = hx - S // 2; crop = np.zeros((S, S, 4), np.uint8)
    for yy in range(S):
        Y = top - int(S * 0.08) + yy
        if 0 <= Y < H:
            xs0 = max(0, x0); xs1 = min(W, x0 + S)
            if xs1 > xs0: crop[yy, xs0 - x0:xs1 - x0] = f0[Y, xs0:xs1]
    ph = Image.new('RGBA', (S, S), STEEL + (255,)); ph.alpha_composite(Image.fromarray(crop, 'RGBA'))
    face = Image.new('RGBA', (64, 64), STEEL + (255,)); face.alpha_composite(ph.resize((62, 62), Image.LANCZOS), (1, 2))
    face.convert('RGB').save(os.path.join(OUT, name + '_face.png'))
    meta = os.path.join(OUT, name + '.json'); d = json.load(open(meta))
    d['portrait'] = {'w': int(W), 'h': int(H), 'n': len(scaled), 'seq': SEQ}
    json.dump(d, open(meta, 'w'), indent=1)
    print(name, 'frames', [f.shape[:2] for f in frames], 'scale %.3f' % k, 'strip', strip.shape[1], 'x', H)


if __name__ == '__main__':
    names = sys.argv[1:] or ['male', 'female']
    for n in names: build(n)
    import build_player_sheet as B
    B.write_js()
    print('wrote src/players.js')
