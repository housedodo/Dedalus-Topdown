"""build_player.py: take the rolled poster (and the baked swing streak) out of the original player atlas, so the
weapon can be drawn separately in the hand and change when another weapon is picked up.

In:  assets/player-armed.png            the original player atlas (78x66 cells; rows idle 4, run 4, slash 5, dodge 4)
Out: assets/overrides/characters/player.png        the same atlas with empty hands
     assets/overrides/characters/player.hand.json  per-frame hand point + weapon angle (cell pixels, degrees, 0 = right, y down)
Then run `python3 tools/import_sprites.py` (no arguments) to regenerate src/overrides.js.

How the weapon is removed: inside a hand-placed box per frame, paper-coloured pixels (light, low saturation) and the
grey rim around them are cut. A cut pixel with body on both sides (the poster crossed the legs or chest) is filled
from the nearest remaining pixel; the rest becomes transparent, loose leftovers are dropped and the new silhouette
edge gets the outline colour. Only needed once: a redesigned player sheet should simply be drawn with empty hands.

Run: python3 tools/build_player.py
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from artfx import OUTLINE

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SRC = os.path.join(ROOT, 'assets', 'player-armed.png')
OUT = os.path.join(ROOT, 'assets', 'overrides', 'characters', 'player.png')
HAND = os.path.join(ROOT, 'assets', 'overrides', 'characters', 'player.hand.json')
CW, CH = 78, 66
ANIMS = [('idle', 4), ('run', 4), ('slash', 5), ('dodge', 4)]

# boxes (x0, y0, x1, y1 in cell px, end-exclusive) that contain the poster / streak, per (anim, frame)
IDLE_A = [(17, 37, 44, 56)]
IDLE_B = [(16, 35, 44, 57)]
BOXES = {
    ('idle', 0): IDLE_A, ('idle', 1): IDLE_A, ('idle', 2): IDLE_B, ('idle', 3): IDLE_B,
    ('run', 0): [(52, 11, 72, 44)], ('run', 1): [(57, 11, 72, 43)],
    ('run', 2): [(14, 25, 29, 45), (29, 36, 40, 45)], ('run', 3): [],
    ('slash', 0): [(13, 3, 31, 34)], ('slash', 1): [(15, 3, 27, 24)],
    ('slash', 2): [(16, 1, 38, 19), (49, 8, 77, 48)], ('slash', 3): [(48, 10, 73, 54)],
    ('slash', 4): IDLE_B,
}
DODGE_OF_RUN = [1, 2, 3, 0]   # the dodge row is the run row shifted by one frame
for i, j in enumerate(DODGE_OF_RUN):
    BOXES[('dodge', i)] = BOXES[('run', j)]

# after stripping, copy a clean region from a sibling frame (the run-0 motion smear ate into the back of the head)
PATCH = {('run', 0): (('run', 1), (49, 0, 78, 44)), ('dodge', 3): (('run', 1), (49, 0, 78, 44))}

# hand: grip point (cell px) and the direction the weapon points from the grip, in degrees (screen, y down)
H_IDLE_A, H_IDLE_B = [25, 44, 25], [24, 43, 30]
HAND_PTS = {
    'idle': [H_IDLE_A, H_IDLE_A, H_IDLE_B, H_IDLE_B],
    'run': [[65, 30, -95], [64, 30, -95], [24, 35, 30], [26, 36, 30]],
    'slash': [[17, 22, -75], [18, 22, -80], [22, 17, -45], [47, 41, 25], H_IDLE_B],
}
HAND_PTS['dodge'] = [HAND_PTS['run'][j] for j in DODGE_OF_RUN]


def paper(c):
    rgb = c[..., :3].astype(float)
    mx, mn = rgb.max(2), rgb.min(2)
    lum, sat = rgb.mean(2), (mx - mn) / np.maximum(mx, 1)
    return (c[..., 3] > 0) & (lum > 110) & (sat < 0.33)


def between(keep, d):
    """pixels with body on both sides (left and right, or above and below) within d px"""
    def side(m, axis, rev):
        m = np.flip(m, axis) if rev else m
        shape = (-1, 1) if axis == 0 else (1, -1)
        pos = np.arange(m.shape[axis]).reshape(shape)
        last = np.maximum.accumulate(np.where(m, pos, -10 ** 6), axis=axis)
        ok = (pos - last) <= d
        return np.flip(ok, axis) if rev else ok
    return (side(keep, 1, False) & side(keep, 1, True)) | (side(keep, 0, False) & side(keep, 0, True))


def strip(cell, boxes):
    c = cell.copy()
    op = c[..., 3] > 0
    inbox, clear = np.zeros(op.shape, bool), np.zeros(op.shape, bool)
    for b in boxes:                                          # a box marked 'clear' is never filled back in
        x0, y0, x1, y1 = b[:4]
        inbox[y0:y1, x0:x1] = True
        if len(b) > 4:
            clear[y0:y1, x0:x1] = True
    cut = paper(c) & inbox
    if not cut.any():
        return c
    lab, n = ndimage.label(cut, np.ones((3, 3)))           # ignore stray single highlights
    sizes = ndimage.sum(cut, lab, range(1, n + 1))
    cut = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 4])
    rgb = c[..., :3].astype(float)
    lum, sat = rgb.mean(2), (rgb.max(2) - rgb.min(2)) / np.maximum(rgb.max(2), 1)
    cut |= ndimage.binary_dilation(cut, iterations=2) & inbox & ~clear & op & (lum < 115) & (sat < 0.32)
    keep = op & ~cut
    fill = cut & between(keep, 14) & ~clear
    _, (iy, ix) = ndimage.distance_transform_edt(~keep, return_indices=True)
    c[fill] = c[iy[fill], ix[fill]]
    gone = cut & ~fill
    c[gone] = 0
    final = c[..., 3] > 0
    lab, n = ndimage.label(final, np.ones((3, 3)))         # leftovers of the weapon outline, no longer on the body
    if n > 1:
        sizes = ndimage.sum(final, lab, range(1, n + 1))
        c[final & ~np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= 60])] = 0
        final = c[..., 3] > 0
    near = ndimage.binary_dilation(gone, iterations=2)
    c[final & near & ~ndimage.binary_opening(final, np.ones((2, 2)))] = 0   # 1 px lines left of the weapon rim
    final = c[..., 3] > 0
    for _ in range(2):                                       # one-pixel spurs the cut left on the silhouette
        nb = ndimage.convolve(final.astype(int), np.ones((3, 3), int), mode='constant') - 1
        c[final & (nb <= 1) & near] = 0
        final = c[..., 3] > 0
    newedge = final & ndimage.binary_dilation(gone, np.ones((3, 3))) & ~ndimage.binary_erosion(final)
    c[newedge, :3] = OUTLINE
    return c


def main():
    a = np.array(Image.open(SRC).convert('RGBA'))
    out = a.copy()
    for row, (name, n) in enumerate(ANIMS):
        for f in range(n):
            sl = (slice(row * CH, (row + 1) * CH), slice(f * CW, (f + 1) * CW))
            out[sl] = strip(a[sl], BOXES[(name, f)])
    cell = lambda name, f: (slice([n for n, _ in ANIMS].index(name) * CH, [n for n, _ in ANIMS].index(name) * CH + CH),
                            slice(f * CW, f * CW + CW))
    for (name, f), ((sn, sf), (x0, y0, x1, y1)) in PATCH.items():
        dst, src = out[cell(name, f)], out[cell(sn, sf)]
        dst[y0:y1, x0:x1] = src[y0:y1, x0:x1]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    Image.fromarray(out, 'RGBA').save(OUT)
    with open(HAND, 'w') as fh:
        json.dump({'_about': 'per-frame [x, y, angle]: grip point in cell pixels (cell 78x66, feet at bottom-centre, '
                             'facing right) and the direction the weapon points from the grip in degrees (0 = right, '
                             '90 = down). Edit if a redesigned player sheet moves the hands.',
                   **HAND_PTS}, fh, indent=1)
    print('wrote assets/overrides/characters/player.png and player.hand.json')


if __name__ == '__main__':
    main()
