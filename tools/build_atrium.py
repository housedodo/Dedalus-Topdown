#!/usr/bin/env python3
"""build_atrium.py — Floor 1 (Ground Floor Atrium) set piece from the art-direction mockup.

  python3 tools/build_atrium.py [--debug DIR]

Input
  assets/sets/atrium-mockup.webp   the 1344x756 mockup; its floor is already true 2:1 iso, world (0,0) at origin px
  assets/sets/atrium-clean.json    regions to clean out of it (people, spawn rings, the mock HUD), in order
  assets/sets/atrium-props.json    every prop's world footprint (tiles) and height (px)
Output
  src/setart.js                    DD.setArt.atrium = { origin, bg, sprites: {id: {src, x, y}}, front: {...} }

Steps
  1. clean   block-wise exemplar inpainting (FFT SSD search, onion order) over each region of atrium-clean.json;
             a region may instead be a straight copy (dx, dy), a flat fill (flat/col) or a search inside a box.
  2. gates   the glass flaps in the five gate lanes are found by colour and inpainted out: the background is the
             gates-open plate, and each closed flap is a sprite drawn on top while its gate is shut.
  3. sprites every free-standing prop is cut out of the plate as its own sprite, so actors depth-sort against it:
             the cut is the screen hull of its footprint box (footprint x height), minus the carpet connected to the
             hull edge (a colour flood from outside, stopped by the 1 px ink outline every prop has).
  4. front   the front-right wall with the glass doors and the closed-off bottom lounge are always in front.
"""
import base64, io, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.signal import fftconvolve
from scipy.ndimage import binary_dilation, binary_erosion, binary_fill_holes, label
from scipy.spatial import cKDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SETS = os.path.join(ROOT, 'assets', 'sets')
DEBUG = sys.argv[sys.argv.index('--debug') + 1] if '--debug' in sys.argv else None

SPEC = json.load(open(os.path.join(SETS, 'atrium-props.json')))
OX, OY = SPEC['origin']
def P(x, y, z=0): return (OX + (x - y) * 32, OY + (x + y) * 16 - z)


# ── 1. clean ──────────────────────────────────────────────────────────────────
def region_mask(m, W, H, img):
    im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im); r = m['r']
    if len(r) == 4: d.rectangle(r, fill=255)
    else: d.polygon([tuple(r[i:i + 2]) for i in range(0, len(r), 2)], fill=255)
    a = np.asarray(im) > 0
    if 'text' in m: a = a & binary_dilation(img.mean(2) > m['text'], iterations=2)
    return a

def inpaint(img, regions, masks=None, BS=6, RG=6, SR=110):
    """img float HxWx3 (modified in place). regions: list of dicts (see atrium-clean.json)."""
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


# ── geometry helpers ──────────────────────────────────────────────────────────
def hull(at, h):
    x0, y0, x1, y1 = at
    pts = [P(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (0, h)]
    # convex hull (monotone chain)
    pts = sorted(set(pts))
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
    """Brass trim lines inlaid in the carpet run along the iso axes (slope +-1/2); brass stanchion posts stand vertical."""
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
    way: the inside slides along the long axis, the short edge along itself."""
    H, W, _ = img.shape
    masks = [region_mask(m, W, H, img) for m in regions]
    hole = np.zeros((H, W), bool)
    for a in masks: hole |= a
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
    hole = np.zeros((H, W), bool)  # regions with 'trim': [[sgn, c], ...] list the brass lines 2y - sgn*x = c through them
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

def floor_cut(img, inside, tol=20, ring=4, others=None, forced=None):
    """Pixels of `inside` that are carpet connected to its edge (flood from outside through floor-coloured pixels)."""
    outer = binary_dilation(inside, iterations=30) & ~binary_dilation(inside, iterations=6)  # carpet near, not touching
    if others is not None: outer &= ~binary_dilation(others, iterations=3)
    samp = img[outer].astype(np.float32)
    q, cnt = np.unique((samp / 10).round(), axis=0, return_counts=True)   # common carpet colours only: a scrap of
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
    big = {i for i in range(1, n + 1) if sizes[i] >= 120}  # carpet seen between rope posts: not enclosed by ink, just big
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


def main():
    src = np.asarray(Image.open(os.path.join(SETS, 'atrium-mockup.webp')).convert('RGB')).astype(np.float64)
    H, W, _ = src.shape
    clean = json.load(open(os.path.join(SETS, 'atrium-clean.json')))
    plate = post_fix(src, inpaint(src.copy(), clean), clean)
    print('cleaned', len(clean), 'regions')

    # 2. gates: find the glass flaps in each gate lane, inpaint them out of the background
    r, g, b = plate[..., 0], plate[..., 1], plate[..., 2]; L = plate.mean(2)
    glass = (b - r > 18) & (L > 105) & (g - r > 8)
    gray = (np.abs(r - b) < 14) & (L > 95)  # pedestal steel: never part of a flap
    gates, open_masks, open_regions = SPEC.get('gates', []), [], []
    for gt in gates:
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
    sprites, dbg = {}, Image.fromarray(plate.clip(0, 255).astype(np.uint8)).convert('RGBA')
    tint = np.zeros((H, W, 4), np.uint8)
    trim = gold_lines(plate)
    pad = lambda a, k=0.12: [a[0] - k, a[1] - k, a[2] + k, a[3] + k]
    hulls = {p['id']: poly_mask(hull(pad(p['at']), p.get('h', 40) + 8), W, H) for p in SPEC['props']}
    for p in SPEC['props']:
        if not p.get('sprite'): continue
        inside = hulls[p['id']].copy()
        others = np.zeros((H, W), bool)
        for k, hm in hulls.items():
            if k != p['id']: others |= hm
        for ex in p.get('extra', []): inside |= poly_mask([tuple(ex[i:i + 2]) for i in range(0, len(ex), 2)], W, H)
        for ex in p.get('cut', []): inside &= ~poly_mask([tuple(ex[i:i + 2]) for i in range(0, len(ex), 2)], W, H)
        alpha = inside & ~floor_cut(plate, inside, p.get('tol', 16), others=others, forced=trim)
        alpha = binary_fill_holes(alpha) & inside
        alpha = binary_erosion(binary_dilation(alpha, iterations=1), iterations=1) & inside  # close 1 px gaps
        lab, n = label(alpha)                                                              # drop lone specks
        for i in range(1, n + 1):
            if (lab == i).sum() < 12: alpha[lab == i] = False
        if not alpha.any(): print('EMPTY', p['id']); continue
        im, x, y = rgba_crop(plate, alpha)
        sprites[p['id']] = {'src': data_url(im), 'x': x, 'y': y}
        tint[alpha] = [255, 0, 255, 90]
    for gt in gates:
        m = gt['_mask']
        if not m.any(): print('NO FLAP', gt['id']); continue
        im, x, y = rgba_crop(plate, m)
        sprites[gt['id']] = {'src': data_url(im), 'x': x, 'y': y}
        tint[m] = [0, 255, 255, 120]

    # 4. front overlay
    fm = np.zeros((H, W), bool)
    for poly in SPEC.get('front', []): fm |= poly_mask([tuple(poly[i:i + 2]) for i in range(0, len(poly), 2)], W, H)
    front = None
    if fm.any():
        im, x, y = rgba_crop(plate, fm); front = {'src': data_url(im), 'x': x, 'y': y}
        tint[fm] = [255, 200, 0, 70]

    bgim = Image.fromarray(bg.clip(0, 255).astype(np.uint8))
    keep = lambda p: {k: p[k] for k in ('id', 'at', 'col', 'h', 'sprite', 'cooler') if k in p}
    out = {'origin': [OX, OY], 'w': W, 'h': H, 'bg': data_url(bgim), 'sprites': sprites, 'front': front,
           'props': [keep(p) for p in SPEC['props']], 'gates': [keep(g) for g in gates], 'blocks': SPEC.get('blocks', [])}
    js = ('/* setart.js — generated by tools/build_atrium.py from assets/sets/atrium-*.json + the mockup. Do not edit. */\n'
          '(function () { const DD = (window.DD = window.DD || {}); DD.setArt = DD.setArt || {};\n'
          '  DD.setArt.atrium = ' + json.dumps(out, separators=(',', ':')) + ';\n})();\n')
    open(os.path.join(ROOT, 'src', 'setart.js'), 'w').write(js)
    print('wrote src/setart.js', round(len(js) / 1024), 'KB,', len(sprites), 'sprites')
    if DEBUG:
        os.makedirs(DEBUG, exist_ok=True)
        Image.fromarray(plate.clip(0, 255).astype(np.uint8)).save(os.path.join(DEBUG, 'plate.png'))
        bgim.save(os.path.join(DEBUG, 'bg_open.png'))
        comp = Image.alpha_composite(dbg, Image.fromarray(tint, 'RGBA')); d = ImageDraw.Draw(comp)
        for p in SPEC['props'] + gates:
            hp = hull(p['at'], p.get('h', 40)); d.polygon(hp, outline=(0, 255, 0, 255) if p.get('sprite') or p in gates else (255, 255, 0, 255))
            x0, y0, x1, y1 = p['at']; d.polygon([P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)], outline=(255, 60, 60, 255))
        comp.save(os.path.join(DEBUG, 'cutouts.png'))


if __name__ == '__main__':
    main()
