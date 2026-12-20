#!/usr/bin/env python3
"""build_set.py — turn a painted room mockup into a playable set piece.

  python3 tools/build_set.py NAME [NAME ...] [--debug DIR]     # e.g. atrium, mailroom, servers, callcenter, qalabs
  python3 tools/build_set.py --all [--debug DIR]

Input (assets/sets/)
  NAME-mockup.webp   the 1344x756 mockup; its floor must be true 2:1 iso (64 x 32 px per tile), world (0,0) = origin px
  NAME-clean.json    regions to clean out of it (people, spawn rings, the mock HUD), in order        (optional)
  NAME-props.json    origin, every prop's world footprint (tiles) and height (px), gates, front overlay, blocks
Output
  src/sets/NAME.js   DD.setArt.NAME = { origin, w, h, bg, sprites: {id: {src, x, y}}, front, props, gates, blocks, doors }

Steps (see docs/SET_PIECES.md for the worksheet)
  1. clean   block-wise exemplar inpainting (FFT SSD search, onion order) over each region of NAME-clean.json;
             a region may instead be a straight copy (dx, dy), a flat fill (flat/col) or a search inside a box.
             Straight lines behind a removed figure are rebuilt afterwards (trim, mat, desk).
  2. gates   glass flaps in gate lanes are found by colour and inpainted out: the background is the gates-open plate,
             and each closed flap is a sprite drawn on top while its gate is shut (atrium turnstiles).
  3. sprites every free-standing prop with sprite:true is cut out of the plate as its own sprite, so actors
             depth-sort against it: the cut is the screen hull of its footprint box (footprint x height, lifted by z0
             when it stands on a raised tier), minus the floor connected to the hull edge (a colour model of the floor
             sampled just outside, stopped by the 1 px ink outline every prop has).
  4. front   polygons that are always drawn in front of everything (front walls, half walls).
"""
import base64, glob, io, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.signal import fftconvolve
from scipy.ndimage import binary_dilation, binary_erosion, binary_fill_holes, label
from scipy.spatial import cKDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SETS = os.path.join(ROOT, 'assets', 'sets')
OUTDIR = os.path.join(ROOT, 'src', 'sets')
ORIGIN = [0, 0]
def P(x, y, z=0): return (ORIGIN[0] + (x - y) * 32, ORIGIN[1] + (x + y) * 16 - z)


# ── 1. clean ──────────────────────────────────────────────────────────────────
def poly_pts(r): return [tuple(r[i:i + 2]) for i in range(0, len(r), 2)]

def region_mask(m, W, H, img):
    im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im); r = m['r']
    if len(r) == 4: d.rectangle(r, fill=255)
    else: d.polygon(poly_pts(r), fill=255)
    a = np.asarray(im) > 0
    if 'text' in m: a = a & binary_dilation(img.mean(2) > m['text'], iterations=2)
    return a

def inpaint(img, regions, masks=None, BS=6, RG=6, SR=110):
    """img float HxWx3 (modified in place). regions: list of dicts (see docs/SET_PIECES.md, 'Cleanup regions')."""
    H, W, _ = img.shape
    per = masks if masks is not None else [region_mask(m, W, H, img) for m in regions]
    hole = np.zeros((H, W), bool)
    for a in per: hole |= a
    for m, a in zip(regions, per):
        if not a.any(): continue
        if 'flat' in m:
            fx0, fy0, fx1, fy1 = m['flat']; smp = img[fy0:fy1, fx0:fx1].reshape(-1, 3)
            med = np.array(m['col'], float) if 'col' in m else np.median(smp, 0)
            py, px = np.nonzero(a); rng = np.random.default_rng(len(py))
            img[py, px] = med + rng.normal(0, m.get('noise', 4), (len(py), 1)); hole[py, px] = False; continue
        if 'dx' in m:
            py, px = np.nonzero(a)
            if 'dark' in m:  # copy only the source's dark pixels (a chair without the floor around it)
                sv = img[py + m['dy'], px + m['dx']]; k = (sv.mean(1) < m['dark']) & (sv[:, 2] >= sv[:, 0]); py, px = py[k], px[k]  # dark and cool: not the brown desk edge
            img[py, px] = img[py + m['dy'], px + m['dx']]; hole[py, px] = False; continue
        if m.get('redo'): hole |= a  # fill again pixels an earlier region already wrote
        sr = m.get('R', SR); ys, xs = np.nonzero(a)
        todo = {(by, bx) for by in range(ys.min(), ys.max() + 1, BS) for bx in range(xs.min(), xs.max() + 1, BS) if a[by:by + BS, bx:bx + BS].any()}
        def known(b):
            by, bx = b; y0, x0 = max(0, by - RG), max(0, bx - RG)
            return (~hole[y0:by + BS + RG, x0:bx + BS + RG]).mean()
        guard = 0
        while todo and guard < 100000:
            guard += 1
            b = max(todo, key=known); todo.remove(b); by, bx = b
            y0, x0 = max(0, by - RG), max(0, bx - RG); y1, x1 = min(H, by + BS + RG), min(W, bx + BS + RG)
            T = img[y0:y1, x0:x1]; w = (~hole[y0:y1, x0:x1]).astype(float)
            if w.sum() < 4: todo.add(b); continue
            th, tw = T.shape[:2]
            sy0, sx0, sy1, sx1 = max(0, y0 - sr), max(0, x0 - sr), min(H, y1 + sr), min(W, x1 + sr)
            if 'box' in m:
                bx0, by0, bx1, by1 = m['box']
                sy0, sx0, sy1, sx1 = max(0, by0), max(0, bx0), min(H, max(by1, by0 + th + 1)), min(W, max(bx1, bx0 + tw + 1))
            S = img[sy0:sy1, sx0:sx1]; Sh = hole[sy0:sy1, sx0:sx1].astype(float)
            ssd = np.zeros((S.shape[0] - th + 1, S.shape[1] - tw + 1)); wf = w[::-1, ::-1]
            for c in range(3):
                t = T[..., c]; s = S[..., c]
                ssd += fftconvolve(s * s, wf, 'valid') - 2 * fftconvolve(s, (w * t)[::-1, ::-1], 'valid') + (w * t * t).sum()
            bad = fftconvolve(Sh, np.ones((th, tw)), 'valid') > 0.5
            ssd = ssd / max(w.sum(), 1)
            oy, ox = np.mgrid[0:ssd.shape[0], 0:ssd.shape[1]]
            ssd += m.get('dist', 0.15) * np.hypot(oy + sy0 - y0, ox + sx0 - x0)
            ssd[bad] = np.inf
            if not np.isfinite(ssd).any(): continue
            k = np.argmin(ssd); py, px = np.unravel_index(k, ssd.shape); py += sy0; px += sx0
            blk = np.zeros((y1 - y0, x1 - x0), bool); blk[by - y0:by - y0 + BS, bx - x0:bx - x0 + BS] = True
            fill = hole[y0:y1, x0:x1] & blk & a[y0:y1, x0:x1]
            src = img[py:py + th, px:px + tw]
            img[y0:y1, x0:x1][fill] = src[fill]; hole[y0:y1, x0:x1][fill] = False
    return img

def refloor(img, hole, spec, floor_ok, trim=None):
    """Fill `hole` (floor seen once a prop is gone) by copying floor from elsewhere, moved by a world
    translation that keeps every pixel's floor 'signature': which mat it lies on and how far it is from
    that mat's edges and from the floor stripes (all clamped at C tiles). So mat borders, mat weave,
    stripes and carpet each continue as straight lines. spec: {'mats': [[x0,y0,x1,y1]], 'lines_x': [x],
    'lines_y': [y], 'redo': [[x0,y0,x1,y1]] (visible floor to rebuild as well)}. floor_ok: pixels that show plain floor (no prop, no hole) and may be copied."""
    H, W = hole.shape; C = 0.3; Q = 40
    yy, xx = np.mgrid[0:H, 0:W]
    u = (xx - ORIGIN[0]) / 32.; v = (yy - ORIGIN[1]) / 16.
    wx = (u + v) / 2; wy = (v - u) / 2
    mats = spec.get('mats', [])
    mid = np.zeros((H, W), np.int16)  # nearest mat within C (outline and the carpet next to it count too)
    for i, (x0, y0, x1, y1) in enumerate(mats):
        mid[(wx >= x0 - C) & (wx < x1 + C) & (wy >= y0 - C) & (wy < y1 + C)] = i + 1
    q = lambda d: np.round(np.clip(d, -C, C) * Q).astype(np.int16)  # signed: inside and outside differ
    cols = [mid]
    for i, (x0, y0, x1, y1) in enumerate(mats):
        on = mid == i + 1
        cols += [np.where(on, q(d), 0) for d in (wx - x0, x1 - wx, wy - y0, y1 - wy)]
    cols += [q(wx - x) for x in spec.get('lines_x', [])] + [q(wy - y) for y in spec.get('lines_y', [])]  # signed: the carpet differs each side
    sig = np.unique(np.stack([c.ravel() for c in cols], 1), axis=0, return_inverse=True)[1].reshape(H, W)
    if trim is not None:  # warm pixels not on a listed stripe (other stripes, brass, litter) are never copied into the floor
        near = np.zeros((H, W), bool)
        for x in spec.get('lines_x', []): near |= np.abs(wx - x) < C
        for y in spec.get('lines_y', []): near |= np.abs(wy - y) < C
        floor_ok = floor_ok & ~(binary_dilation(trim, iterations=3) & ~near)
    # translations: world steps of 1/16 tile = whole screen pixels (2, 1) / (-2, 1), nearest first
    cand = sorted({(a, b) for a in range(-64, 65) for b in range(-64, 65) if (a or b)}, key=lambda t: t[0] ** 2 + t[1] ** 2)
    left = hole.copy(); out = img.copy(); BS = 24
    ys0, xs0 = np.nonzero(hole)
    for by in range(ys0.min() // BS * BS, ys0.max() + 1, BS):  # block by block, so carpet comes from nearby
        for bx in range(xs0.min() // BS * BS, xs0.max() + 1, BS):
            blk = np.zeros((H, W), bool); blk[by:by + BS, bx:bx + BS] = True
            reg = blk & hole
            if not reg.any(): continue
            for s_ in np.unique(sig[reg]):
                todo = reg & (sig == s_) & left
                while todo.any():
                    ys, xs = np.nonzero(todo); best = None
                    for a_, b_ in cand:
                        dx, dy = 2 * (a_ - b_), a_ + b_
                        sy, sx = ys + dy, xs + dx
                        ok = (sy >= 0) & (sy < H) & (sx >= 0) & (sx < W)
                        ok[ok] &= floor_ok[sy[ok], sx[ok]] & (sig[sy[ok], sx[ok]] == s_)
                        if ok.all(): best = (dx, dy, ok); break
                        if best is None or ok.sum() > best[2].sum(): best = (dx, dy, ok)
                    dx, dy, ok = best
                    if not ok.any(): break
                    out[ys[ok], xs[ok]] = img[ys[ok] + dy, xs[ok] + dx]
                    left[ys[ok], xs[ok]] = False; todo[ys[ok], xs[ok]] = False
    # mat edges hidden all along their length: mirror the mat (across y, across x, then both) and copy that
    for i, (x0, y0, x1, y1) in enumerate(mats):
        for fx, fy in ((0, 1), (1, 0), (1, 1)):
            ys, xs = np.nonzero(left & (mid == i + 1))
            if not len(ys): break
            mx = np.where(fx, x0 + x1 - wx[ys, xs], wx[ys, xs]); my = np.where(fy, y0 + y1 - wy[ys, xs], wy[ys, xs])
            sx = np.round(ORIGIN[0] + (mx - my) * 32).astype(int); sy = np.round(ORIGIN[1] + (mx + my) * 16).astype(int)
            ok = (sy >= 0) & (sy < H) & (sx >= 0) & (sx < W)
            ok[ok] &= floor_ok[sy[ok], sx[ok]]
            out[ys[ok], xs[ok]] = img[sy[ok], sx[ok]]; left[ys[ok], xs[ok]] = False
    return out, left


# ── geometry helpers ──────────────────────────────────────────────────────────
def hull(at, h, z0=0):
    x0, y0, x1, y1 = at
    pts = [P(x, y, z + z0) for x in (x0, x1) for y in (y0, y1) for z in (0, h)]
    pts = sorted(set(pts))  # convex hull (monotone chain)
    def cross(o, a, b): return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]

def poly_mask(pts, W, H):
    im = Image.new('L', (W, H), 0); ImageDraw.Draw(im).polygon([tuple(map(float, p)) for p in pts], fill=255)
    return np.asarray(im) > 0

def gold_lines(img):
    """Brass trim and yellow floor paint run along the iso axes (slope +-1/2): always floor, never part of a prop."""
    r, g, b = img[..., 0], img[..., 1], img[..., 2]
    G = ((r - b > 26) & (g - b > 18) & (r > 140)).astype(float)
    out = np.zeros(G.shape, bool)
    for sgn in (1, -1):
        k = np.zeros((11, 21))
        for i in range(21): k[5 + sgn * int(round((i - 10) / 2)), i] = 1
        out |= fftconvolve(G, k, 'same') >= 15
    return binary_dilation(out & (G > 0), iterations=1)

def post_fix(src, img, regions):
    """Straight iso lines that ran behind a removed figure are rebuilt by sliding along themselves: exemplar inpainting
    breaks them into steps. A region lists the brass trim lines through it by intercept (2y - x or 2y + x is constant
    along a 2:1 line, and a step of (2, +-1) keeps it); every hole pixel in a line's band takes the nearest clean pixel
    along the line. A region with 'mat' (corner L, corner T of a floor mat's short edge) rebuilds the mat the same
    way: the inside slides along the long axis, the short edge along itself. 'desk' rebuilds a counter's edges."""
    H, W, _ = img.shape
    masks = [region_mask(m, W, H, img) for m in regions]
    yy, xx = np.mgrid[0:H, 0:W]
    def slide(py, px, sx, sy, inside, nmax=80, dirs=(1, -1)):  # each pixel from the nearest pixel along (sx, sy) (or back) not `inside`
        out = img.copy()
        for y, x in zip(py, px):
            for k in range(1, nmax):
                hit = None
                for d in dirs:
                    qx, qy = int(round(x + d * k * sx)), int(round(y + d * k * sy))
                    if 0 <= qx < W and 0 <= qy < H and not inside[qy, qx]: hit = (qy, qx); break
                if hit: out[y, x] = img[hit]; break
        img[:] = out
    for m, a in zip(regions, masks):  # floor mats first: the trim pass may then cross them
        if 'mat' not in m: continue
        L, T = np.array(m['mat']['L'], float), np.array(m['mat']['T'], float)
        A, Bv = np.array([2.0, 1.0]), T - L
        inv = np.linalg.inv(np.stack([A, Bv], 1))
        ab = np.einsum('ij,jyx->iyx', inv, np.stack([xx - L[0], yy - L[1]]))
        on = a & (ab[1] > -0.14) & (ab[1] < 1.14)
        edge = on & (np.abs(ab[0]) <= 2.2); body = on & (ab[0] > 2.2)
        py, px = np.nonzero(body); slide(py, px, 2, 1, a, dirs=(1,))  # into the mat, never out of it
        n = Bv / np.linalg.norm(Bv); py, px = np.nonzero(edge); slide(py, px, n[0], n[1], a, dirs=(-1,))  # toward the visible corner L
    hole = np.zeros((H, W), bool)  # regions with 'trim': [[sgn, c], ...] list the lines 2y - sgn*x = c through them
    for m, a in zip(regions, masks):
        if m.get('trim'): hole |= a
    for m, a in zip(regions, masks):
        for sgn, c in m.get('trim', []):
            band = np.abs(2 * yy - sgn * xx - c) <= 5
            py, px = np.nonzero(band & a); slide(py, px, 2, sgn, hole)
    for m in regions:  # counter tops: redraw the back outline and copy the front lip along its own 2:1 line
        d = m.get('desk')
        if not d: continue
        lerp = lambda s, x: s[1] + (x - s[0]) * (s[3] - s[1]) / (s[2] - s[0])
        for x in range(d['x'][0], d['x'][1] + 1):
            if 'back' in d:
                yb = int(round(lerp(d['back'], x)))
                warm = lambda q: int(q[0]) > int(q[2]) + 12  # desk tops are warm, the carpet and chairs are cool
                for y in range(yb - d.get('clear', 4), yb):  # the old fill may have poked above the outline: carpet from above
                    if warm(img[y, x]):
                        k = y - 1
                        while warm(img[k, x]): k -= 1
                        img[y, x] = img[k - 2, x]
                if 'ink' in d:
                    img[yb, x] = d['ink']
                    for y in range(yb + 1, yb + 3):
                        if img[y, x].astype(int).mean() < 160: img[y, x] = d['top']
            if 'front' in d:
                yf = int(round(lerp(d['front'], x))); dx, dy = d['lip']
                for y in range(yf - d.get('up', 3), yf + d.get('down', 4) + 1): img[y, x] = img[y + dy, x + dx]
    return img

def floor_cut(img, inside, tol=20, others=None, forced=None):
    """Pixels of `inside` that are floor connected to its edge (flood from outside through floor-coloured pixels)."""
    outer = binary_dilation(inside, iterations=30) & ~binary_dilation(inside, iterations=6)  # floor near, not touching
    if others is not None: outer &= ~binary_dilation(others, iterations=3)
    if outer.sum() < 50: outer = binary_dilation(inside, iterations=30) & ~binary_dilation(inside, iterations=6)
    samp = img[outer].astype(np.float32)
    q, cnt = np.unique((samp / 10).round(), axis=0, return_counts=True)   # common floor colours only: a scrap of
    keep = q[cnt >= max(2, 0.004 * len(samp))]                              # paper or a brass post in the ring is not floor
    samp = np.unique((samp / 3).round(), axis=0) * 3
    samp = samp[cKDTree(keep * 10).query(samp, k=1)[0] <= 8]
    tree = cKDTree(samp)
    ys, xs = np.nonzero(inside)
    d, _ = tree.query(img[ys, xs].astype(np.float32), k=1)
    floor = np.zeros(inside.shape, bool); floor[ys[d < tol], xs[d < tol]] = True
    if forced is not None: floor |= forced & inside
    edge = inside & binary_dilation(~inside, iterations=1)
    lab, n = label(floor)
    touch = set(np.unique(lab[edge & floor]).tolist()) - {0}
    sizes = np.bincount(lab.ravel())
    big = {i for i in range(1, n + 1) if sizes[i] >= 120}  # floor seen between rope posts: not enclosed by ink, just big
    return np.isin(lab, list(touch | big))


def rgba_crop(img, alpha):
    ys, xs = np.nonzero(alpha)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    out = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
    out[..., :3] = img[y0:y1, x0:x1].clip(0, 255).astype(np.uint8)
    out[..., 3] = np.where(alpha[y0:y1, x0:x1], 255, 0)
    return Image.fromarray(out, 'RGBA'), int(x0), int(y0)

def data_url(im, fmt='WEBP'):  # lossless WebP: about half the size of PNG, every pixel kept
    b = io.BytesIO(); im.save(b, fmt, optimize=True) if fmt == 'PNG' else im.save(b, fmt, lossless=True, quality=100, method=6)
    return 'data:image/%s;base64,' % fmt.lower() + base64.b64encode(b.getvalue()).decode()


BUILD_ONLY = {'refloor', 'gates_out', 'extra', 'cut', 'tol', 'R', 'note', 'why', 'nosprite', 'scr'}

def from_screen(p):
    """'scr': [Fx, Fy, Lx, Rx, Ty] -> 'at' and 'h'. F = the footprint's front corner on the floor (its lowest base pixel),
    Lx / Rx = the prop's leftmost / rightmost screen x, Ty = its topmost screen y. For a box: F = P(x1, y1),
    Lx = P(x0, y1).x, Rx = P(x1, y0).x and Ty = P(x0, y0, h).y, so the footprint and height follow."""
    Fx, Fy, Lx, Rx, Ty = p['scr']; z0 = p.get('z0', 0)  # on a raised tier the floor point sits z0 px higher
    u, v = (Fx - ORIGIN[0]) / 32, (Fy + z0 - ORIGIN[1]) / 16
    x1, y1 = (u + v) / 2, (v - u) / 2
    x0, y0 = x1 - (Fx - Lx) / 32, y1 - (Rx - Fx) / 32
    r = lambda t: round(t * 20) / 20
    p.setdefault('at', [r(x0), r(y0), r(x1), r(y1)])
    p.setdefault('h', max(8, int(round(P(x0, y0, z0)[1] - Ty))))

def edge_blocks(e, W, H):
    """'edge': {'size': [X, Y], 'm': [left, top, right, bottom] px, 'step': 0.5, 'hud': [[sx0,sy0,sx1,sy1]], 'out': [[sx,sy,...]]}:
    invisible blocks over every world cell whose centre falls off the plate (or under the HUD margins), merged into
    runs along x. The plate's painted floor simply ends there."""
    X, Y = e['size']; l, t, r, b = e.get('m', [24, 24, 24, 60]); st = e.get('step', 0.5)
    hud = e.get('hud', [])  # extra screen rectangles to keep the player out of (mock HUD that covered the floor)
    outs = [poly_mask(poly_pts(o), W, H) for o in e.get('out', [])]  # screen polygons traced around closed-off rooms
    def off(x, y):
        sx, sy = P(x, y)
        if sx < l or sx > W - r or sy < t or sy > H - b: return True
        if any(o[int(sy), int(sx)] for o in outs): return True
        return any(h[0] <= sx <= h[2] and h[1] <= sy <= h[3] for h in hud)
    out = []
    ny, nx = int(round(Y / st)), int(round(X / st))
    for j in range(ny):
        i = 0
        while i < nx:
            if off((i + 0.5) * st, (j + 0.5) * st):
                k = i
                while k < nx and off((k + 0.5) * st, (j + 0.5) * st): k += 1
                out.append([i * st, j * st, k * st, (j + 1) * st]); i = k
            else: i += 1
    return out

def rescale(out, k):
    """spec 'scale': k. The painted people and furniture came out k times too big next to the 74 px player, so the finished
    set is shrunk: every image is resampled by k and every number that is plate pixels or world tiles is multiplied by k.
    The engine zooms a set piece so its plate fills the screen (render.js), so the shrunk room is drawn zoomed in and the
    player, enemies and Stevie keep their size next to it. The floor def in data.js (size, spawn, exit, cook) is scaled by hand."""
    def img(url, fmt):
        raw = base64.b64decode(url.split(',', 1)[1]); im = Image.open(io.BytesIO(raw)).convert('RGBA')
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        if fmt == 'PNG' or 'sprite' in fmt:
            a = np.array(im); a[..., 3] = np.where(a[..., 3] >= 128, 255, 0); im = Image.fromarray(a, 'RGBA')
        return data_url(im.convert('RGB') if fmt == 'bg' else im)
    r = lambda v: round(v * k, 2)
    out['origin'] = [r(v) for v in out['origin']]; out['w'] = round(out['w'] * k); out['h'] = round(out['h'] * k)
    out['bg'] = img(out['bg'], 'bg')
    for sp in out['sprites'].values(): sp['src'] = img(sp['src'], 'sprite'); sp['x'] = round(sp['x'] * k); sp['y'] = round(sp['y'] * k)
    if out.get('front'): out['front']['src'] = img(out['front']['src'], 'sprite'); out['front']['x'] = round(out['front']['x'] * k); out['front']['y'] = round(out['front']['y'] * k)
    for p in out['props'] + out['gates']:
        p['at'] = [r(v) for v in p['at']]
        for f in ('h', 'z0'):
            if f in p: p[f] = round(p[f] * k)
    out['blocks'] = [[r(v) for v in b[:4]] + list(b[4:]) for b in out['blocks']]
    for d in out['doors']: d['quad'] = [[round(v * k) for v in q] for q in d['quad']]
    out['scale'] = k
    return out


def build(name, debug=None):
    spec = json.load(open(os.path.join(SETS, name + '-props.json')))
    ORIGIN[:] = spec['origin']
    src = np.asarray(Image.open(os.path.join(SETS, name + '-mockup.webp')).convert('RGB')).astype(np.float64)
    H, W, _ = src.shape
    cpath = os.path.join(SETS, name + '-clean.json')
    clean = json.load(open(cpath)) if os.path.exists(cpath) else []
    plate = post_fix(src, inpaint(src.copy(), clean), clean) if clean else src.copy()
    print(name + ': cleaned', len(clean), 'regions')

    # 2. gates: find the glass flaps in each gate lane, inpaint them out of the background
    r, g, b = plate[..., 0], plate[..., 1], plate[..., 2]; L = plate.mean(2)
    glass = (b - r > 18) & (L > 105) & (g - r > 8)
    gray = (np.abs(r - b) < 14) & (L > 95)  # pedestal steel: never part of a flap
    gates, open_masks, open_regions = spec.get('gates', []), [], []
    # gates drawn from sheet 10 (unit: true) have no painted flaps; 'gates_out' = old painted lanes whose flaps go
    for gt in [g for g in gates if not g.get('unit')]:
        lane = poly_mask(hull(gt['at'], gt.get('h', 58)), W, H)
        lab, n = label(glass & lane)
        keep = np.zeros_like(lane)
        for i in range(1, n + 1):
            c = lab == i
            if c.sum() >= 25: keep |= c
        m = binary_dilation(keep, iterations=2) & lane & ~gray
        gt['_mask'] = m
        open_masks.append(m); open_regions.append({'n': gt['id'], 'r': [0, 0, 1, 1], 'R': gt.get('R', 70)})
    bg = inpaint(plate.copy(), open_regions, masks=open_masks) if gates else plate.copy()

    # 3. sprites
    props = spec.get('props', [])
    for p in props:
        if 'scr' in p: from_screen(p)
    blocks = list(spec.get('blocks', [])) + (edge_blocks(spec['edge'], W, H) if 'edge' in spec else [])
    sprites, dbg = {}, Image.fromarray(plate.clip(0, 255).astype(np.uint8)).convert('RGBA')
    tint = np.zeros((H, W, 4), np.uint8)
    trim = gold_lines(plate)
    pad = lambda a, k=0.12: [a[0] - k, a[1] - k, a[2] + k, a[3] + k]
    hulls = {p['id']: poly_mask(hull(pad(p['at']), p.get('h', 40) + 8, p.get('z0', 0)), W, H) for p in props}
    # what goes: the 'out' props' own pixels and the old lanes' glass flaps. Cut those first, so no neighbour's
    # cut-out (a rope, a glass panel) keeps a piece of a pedestal that is no longer painted
    gone = np.zeros((H, W), bool); warm = (plate[..., 0] - plate[..., 2] > 15)
    for g in spec.get('gates_out', []): gone |= binary_dilation(glass & poly_mask(hull(g['at'], g.get('h', 58)), W, H), iterations=1)
    for p in sorted(props, key=lambda p: not p.get('out')):
        if not p.get('sprite'): continue
        inside = hulls[p['id']].copy()
        others = np.zeros((H, W), bool)
        for k, hm in hulls.items():
            if k != p['id']: others |= hm
        for ex in p.get('extra', []): inside |= poly_mask(poly_pts(ex), W, H)
        for ex in p.get('cut', []): inside &= ~poly_mask(poly_pts(ex), W, H)
        if p.get('whole'): alpha = inside.copy()  # glass, railings: keep the whole hull, floor and all
        else:
            alpha = inside & ~floor_cut(plate, inside, p.get('tol', 16), others=others, forced=trim)
            alpha = binary_fill_holes(alpha) & inside
            alpha = binary_erosion(binary_dilation(alpha, iterations=1), iterations=1) & inside  # close 1 px gaps
            lab, n = label(alpha)                                                              # drop lone specks
            for i in range(1, n + 1):
                if (lab == i).sum() < 12: alpha[lab == i] = False
        if not alpha.any(): print('  EMPTY', p['id']); continue
        if p.get('out'):  # painted out of the background: the engine draws something else here (sheet-10 turnstiles)
            p['_out'] = inside; gone |= binary_dilation(alpha, iterations=1); tint[inside] = [255, 120, 0, 120]; continue
        alpha &= ~(gone & ~warm)  # brass posts and red ropes are never pedestal steel or flap glass: they stay
        im, x, y = rgba_crop(plate, alpha)
        sprites[p['id']] = {'src': data_url(im), 'x': x, 'y': y}
        tint[alpha] = [255, 0, 255, 90]
    # whole hulls of the 'out' props and the old lanes ('gates_out') go in one fill, so no hole is filled
    # from a pedestal or flap that is about to go too; sprites cut from the plate (ropes) still draw over it
    outs = [(p['id'], p['_out']) for p in props if '_out' in p]
    outs += [(g['id'], poly_mask(hull(pad(g['at']), g.get('h', 58) + 8), W, H)) for g in spec.get('gates_out', [])]
    if outs:
        one = np.zeros((H, W), bool)
        for _, m in outs: one |= m
        if 'refloor' in spec:  # rebuild mats, stripes and carpet straight, then patch what is left
            for x0, y0, x1, y1 in spec['refloor'].get('redo', []):  # floor the plate got wrong: rebuild it too
                one |= poly_mask([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], W, H)
            busy = np.zeros((H, W), bool)
            for hm in hulls.values(): busy |= hm
            for gt in gates: busy |= poly_mask(hull(pad(gt['at']), gt.get('h', 58) + 8), W, H)
            bg, one = refloor(bg, one, spec['refloor'], ~busy & ~one, (plate[..., 0] - plate[..., 2] > 15) & (plate[..., 0] > 100))  # warm: stripes, litter, brass
            print('  refloor left', int(one.sum()), 'px for the patch fill')
        if one.any(): bg = inpaint(bg, [{'n': 'out', 'r': [0, 0, 1, 1], 'R': 90}], masks=[one])
        print('  painted out', len(outs), 'props and lanes')
    for gt in [g for g in gates if not g.get('unit')]:
        m = gt['_mask']
        if not m.any(): print('  NO FLAP', gt['id']); continue
        im, x, y = rgba_crop(plate, m)
        sprites[gt['id']] = {'src': data_url(im), 'x': x, 'y': y}
        tint[m] = [0, 255, 255, 120]

    # 4. front overlay
    fm = np.zeros((H, W), bool)
    for poly in spec.get('front', []): fm |= poly_mask(poly_pts(poly), W, H)
    front = None
    if fm.any():
        im, x, y = rgba_crop(plate, fm); front = {'src': data_url(im), 'x': x, 'y': y}
        tint[fm] = [255, 200, 0, 70]

    bgim = Image.fromarray(bg.clip(0, 255).astype(np.uint8))
    keep = lambda p: {k: v for k, v in p.items() if k not in BUILD_ONLY and not k.startswith('_')}
    out = {'origin': ORIGIN[:], 'w': W, 'h': H, 'bg': data_url(bgim), 'sprites': sprites, 'front': front,
           'props': [keep(p) for p in props if not p.get('out')], 'gates': [keep(g) for g in gates], 'blocks': blocks,
           'doors': spec.get('doors', [])}
    if spec.get('scale'): out = rescale(out, float(spec['scale']))
    js = ('/* ' + name + '.js — generated by tools/build_set.py from assets/sets/' + name + '-*.json + the mockup. Do not edit. */\n'
          '(function () { const DD = (window.DD = window.DD || {}); DD.setArt = DD.setArt || {};\n'
          '  DD.setArt.' + name + ' = ' + json.dumps(out, separators=(',', ':')) + ';\n})();\n')
    os.makedirs(OUTDIR, exist_ok=True)
    open(os.path.join(OUTDIR, name + '.js'), 'w').write(js)
    print('  wrote src/sets/%s.js %d KB, %d sprites' % (name, round(len(js) / 1024), len(sprites)))
    if debug:
        os.makedirs(debug, exist_ok=True)
        Image.fromarray(plate.clip(0, 255).astype(np.uint8)).save(os.path.join(debug, name + '_plate.png'))
        bgim.save(os.path.join(debug, name + '_bg.png'))
        comp = Image.alpha_composite(dbg, Image.fromarray(tint, 'RGBA')); d = ImageDraw.Draw(comp)
        for p in props + gates:
            z0 = p.get('z0', 0)
            hp = hull(p['at'], p.get('h', 40), z0); d.polygon(hp, outline=(0, 255, 0, 255) if p.get('sprite') or p in gates else (255, 255, 0, 255))
            x0, y0, x1, y1 = p['at']; d.polygon([P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0)], outline=(255, 60, 60, 255))
        for bl in blocks:
            x0, y0, x1, y1 = bl[:4]; d.polygon([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], outline=(80, 160, 255, 255))
        for dr in spec.get('doors', []):
            q = dr['quad']; d.polygon([tuple(q[0]), tuple(q[1]), (q[1][0] + q[2][0] - q[0][0], q[1][1] + q[2][1] - q[0][1]), tuple(q[2])], outline=(255, 150, 0, 255))
        comp.save(os.path.join(debug, name + '_cutouts.png'))
        print('  props:', ', '.join('%s %s h%s' % (p['id'], p['at'], p.get('h')) for p in props if 'scr' in p))


def main():
    args = [a for a in sys.argv[1:]]
    debug = None
    if '--debug' in args: i = args.index('--debug'); debug = args[i + 1]; del args[i:i + 2]
    names = sorted(os.path.basename(f)[:-len('-props.json')] for f in glob.glob(os.path.join(SETS, '*-props.json'))) if '--all' in args else args
    if not names: print(__doc__); sys.exit(1)
    for n in names: build(n, debug)


if __name__ == '__main__':
    main()
