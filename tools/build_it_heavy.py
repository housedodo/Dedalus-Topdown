"""build_it_heavy.py: sheet 08 (IT WORKERS - HEAVY ATTACK & SMASH) -> one frame atlas for the Server Closet Clerk and
the Sysadmin.

    python3 tools/build_it_heavy.py [--debug DIR]

In:  assets/sheets/it-workers-heavy-sheet-08.webp   6 cols x 4 rows of #FF00FF cells under a title bar
       frames  0-11  IT Clerk, CRT throw      (idle 0-1, lift 2-4, throw 5-8, recover 9-11)
       frames 12-23  IT Admin, keyboard smash (idle 12, windup 13-15, slam 16-17, debris 18-20, aftermath 21-23)
Out: src/itheavy.js   DD.spriteData.it_heavy = { cw, ch, cols: 6, n: 24, ax, ay, src, crt: {w, h, src} }
       crt = the monitor from frame 7, cut out of the throw: the Clerk's CRT projectile is drawn with it
       frame i sits at column i % 6, row floor(i / 6) of the atlas (the sheet's own order); every cell has the same
       size and the same anchor (ax, ay) = [0.5, 0.95] of the cell, the foot baseline. The clips (which frames, how
       long each, loop or one-shot, and on which frame the CRT leaves the hand / the keyboard lands) are in
       src/data.js under each enemy's `anim`, so timing can be tuned without cutting the sheet again.

What happens:
  1. the cell rects come from the sheet's grid lines (tools/sheetgrid.py), not from the image size: the title bar
     and the slightly uneven cells (221-223 px) would otherwise shift frames;
  2. frames 6-8: the monitor already flying away is cut out, the game's CRT projectile takes over from frame 6;
  2b. key: #FF00FF to alpha; the dark magenta fringe that touches the background goes with it; a magenta-tinted rim
     becomes outline ink; specks touching the cell border (grid line) are dropped, debris and keys are kept (the
     figures' feet nearly touch the line under them, so a big blob that reaches it keeps everything but the line);
  3. every cell is padded to the largest cell size (bottom/right), so frames share one size and one anchor;
  4. one scale for the whole sheet: the Clerk's idle figure is TARGET_H px tall (the other IT staff stand 68-72 px),
     premultiplied Lanczos, then hard alpha, so it reads as pixel art at 1x and stays crisp under the camera zoom.
"""
import argparse, base64, io, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sheetgrid import grid

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SRC = os.path.join(ROOT, 'assets', 'sheets', 'it-workers-heavy-sheet-08.webp')
OUT = os.path.join(ROOT, 'src', 'itheavy.js')
NC, NR = 6, 4
ANCHOR = (0.5, 0.95)
TARGET_H = 70
INK = (34, 28, 40)
LOOSE = {6, 7, 8}   # the monitor has left the hand: the game's CRT projectile (spawned on frame 6) is the one you see fly


def key(t):
    r, g, b = t[..., 0].astype(int), t[..., 1].astype(int), t[..., 2].astype(int)
    bg = ((r - g) > 80) & ((b - g) > 80) & (np.abs(r - b) < 100)
    plum = (g < 70) & (r - g > 35) & (b - g > 35)            # dark magenta fringe / grid-line colour
    bg = ndimage.binary_propagation(bg, mask=bg | plum)
    fg = ~bg; lab, n = ndimage.label(fg, structure=np.ones((3, 3)))
    keep = np.zeros_like(fg); H, W = fg.shape
    border = np.zeros_like(fg); border[:2] = border[-2:] = True; border[:, :2] = border[:, -2:] = True
    for k in range(1, n + 1):
        m = lab == k; ys, xs = np.nonzero(m)
        edge = ys.min() <= 1 or xs.min() <= 1 or ys.max() >= H - 2 or xs.max() >= W - 2
        if len(ys) < 6 or (edge and len(ys) < 400): continue   # specks / grid-line slivers; a figure may reach the line
        if edge: m &= ~border                                       # ...but not the line itself
        keep |= m
    out = t.copy()
    edge = keep & ~ndimage.binary_erosion(keep)
    out[edge & (r > g + 40) & (b > g + 40)] = INK
    return np.dstack([out, keep * 255]).astype(np.uint8)


def drop_loose(t, keep=None):
    """Remove big detached pieces (the flying monitor), keep the figure and the small debris. With a list in `keep`,
    the biggest removed piece is appended to it (frame 7's monitor becomes the CRT projectile's art)."""
    al = t[..., 3] > 0; lab, n = ndimage.label(al, structure=np.ones((3, 3)))
    sz = ndimage.sum(al, lab, range(1, n + 1)); body = int(np.argmax(sz)) + 1
    t = t.copy(); big = None
    for k in range(1, n + 1):
        if k != body and sz[k - 1] >= 150:
            if big is None or sz[k - 1] > sz[big - 1]: big = k
    if keep is not None and big:
        ys, xs = np.nonzero(lab == big); piece = t[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy()
        piece[..., 3] = np.where((lab == big)[ys.min():ys.max() + 1, xs.min():xs.max() + 1], piece[..., 3], 0); keep.append(piece)
    for k in range(1, n + 1):
        if k != body and sz[k - 1] >= 150: t[lab == k, 3] = 0
    return t


def scale(t, k, W, H):
    a = t[..., 3:4].astype(np.float32) / 255; pm = np.dstack([t[..., :3] * a, a * 255]).astype(np.float32)
    ch = [np.asarray(Image.fromarray(pm[..., i]).resize((W, H), Image.LANCZOS)) for i in range(4)]
    al = np.clip(ch[3], 0, 255); rgb = np.dstack(ch[:3]) / np.maximum(al[..., None] / 255, 1e-3)
    return np.dstack([np.clip(rgb, 0, 255), np.where(al > 110, 255, 0)]).astype(np.uint8)


def body_h(t):
    al = t[..., 3] > 0; lab, n = ndimage.label(al, structure=np.ones((3, 3)))
    body = lab == (np.argmax(ndimage.sum(al, lab, range(1, n + 1))) + 1); ys = np.nonzero(body.any(1))[0]
    return ys.max() - ys.min() + 1


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--debug'); A = ap.parse_args()
    a = np.asarray(Image.open(SRC).convert('RGB'))
    cols, rows = grid(a, NC, NR)
    cw0 = max(x1 - x0 for x0, x1 in cols); ch0 = max(y1 - y0 for y0, y1 in rows)
    cells, crt = [], []
    for i in range(NC * NR):
        (x0, x1), (y0, y1) = cols[i % NC], rows[i // NC]
        t = key(a[y0:y1, x0:x1])
        if i in LOOSE: t = drop_loose(t, crt if i == 7 else None)
        pad = np.zeros((ch0, cw0, 4), np.uint8); pad[:t.shape[0], :t.shape[1]] = t
        cells.append(pad)
    k = TARGET_H / body_h(cells[0])
    cw, ch = round(cw0 * k), round(ch0 * k)
    atlas = np.zeros((ch * NR, cw * NC, 4), np.uint8)
    for i, c in enumerate(cells):
        s = scale(c, k, cw, ch); atlas[(i // NC) * ch:(i // NC + 1) * ch, (i % NC) * cw:(i % NC + 1) * cw] = s
    ax, ay = round(cw * ANCHOR[0]), round(ch * ANCHOR[1])
    b = io.BytesIO(); Image.fromarray(atlas, 'RGBA').save(b, 'PNG', optimize=True)
    m = crt[0]; mh, mw = round(m.shape[0] * k), round(m.shape[1] * k); ms = scale(m, k, mw, mh)
    b2 = io.BytesIO(); Image.fromarray(ms, 'RGBA').save(b2, 'PNG')
    d = {'chroma': True, 'crt': {'w': mw, 'h': mh, 'src': 'data:image/png;base64,' + base64.b64encode(b2.getvalue()).decode()}, 'cw': cw, 'ch': ch, 'cols': NC, 'n': NC * NR, 'ax': ax, 'ay': ay, 'src': 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()}
    with open(OUT, 'w') as o:
        o.write('/* itheavy.js: GENERATED by tools/build_it_heavy.py from assets/sheets/it-workers-heavy-sheet-08.webp. Do not edit by hand.\n'
                ' * IT Clerk (frames 0-11) and IT Admin (12-23); frame i = column i % 6, row floor(i / 6); anchor (ax, ay) = foot baseline.\n'
                ' * Clips and timings: src/data.js, it_clerk.anim / it_admin.anim. */\n'
                '(function () {\n  const DD = (window.DD = window.DD || {}); DD.spriteData = DD.spriteData || {};\n'
                '  DD.spriteData.it_heavy = ' + json.dumps(d) + ';\n})();\n')
    print('cells', cols, rows); print('scale %.3f cell %dx%d anchor %d,%d admin idle h %d' % (k, cw, ch, ax, ay, body_h(scale(cells[12], k, cw, ch))),
          'bytes', os.path.getsize(OUT) // 1024, 'KB')
    if A.debug:
        os.makedirs(A.debug, exist_ok=True)
        im = Image.new('RGBA', (atlas.shape[1], atlas.shape[0]), (70, 90, 70, 255)); im.alpha_composite(Image.fromarray(atlas, 'RGBA'))
        D = ImageDraw.Draw(im)
        for i in range(NC * NR):
            ox, oy = (i % NC) * cw + ax, (i // NC) * ch + ay
            D.line([(ox - 5, oy), (ox + 5, oy)], fill=(255, 255, 0, 255)); D.text(((i % NC) * cw + 2, (i // NC) * ch + 1), str(i), fill=(255, 255, 255, 255))
        im.resize((im.width * 3, im.height * 3), Image.NEAREST).save(os.path.join(A.debug, 'it_heavy.png'))


if __name__ == '__main__':
    main()
