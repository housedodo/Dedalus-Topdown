#!/usr/bin/env python3
"""floorplan.py NAME OUT.png --seeds x,y;x,y [--wallh 120] [--step 0.25] [--n 64] [--dil 1] [--band r0,r1,g0,g1,b0,b1] [--void 46]

Derives the walkable floor of a painted level from its plate:
  1. the wall tops are one light grey-teal band (the 'band' colour range); thin floor stripes are opened away;
  2. every band pixel is un-projected at the wall height (--wallh px above the floor) into a world cell: the wall's footprint;
  3. cells whose floor point P(x, y, 0) is the dark void are blocked too;
  4. the free floor is the flood from the seeds (tile coords) through unblocked cells.
Writes OUT.png (top-down: red wall, black void, green reachable, grey unreachable) and OUT.npy (bool grid [j][i], step tiles)."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_opening, binary_dilation, binary_erosion, binary_fill_holes, label
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import build_set as B

def band_mask(arr, band):
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    r0, r1, g0, g1, b0, b1 = band[:6]; lo, hi, gb = (band[6:9] + [10, 40, -4][len(band) - 6:]) if len(band) > 6 else (10, 40, -4)
    return (r > r0) & (r < r1) & (g > g0) & (g < g1) & (b > b0) & (b < b1) & (g - r > lo) & (g - r < hi) & (g >= b + gb)

def compute(spec, arr, P, opts=None):
    """spec['plan']: seeds [[x,y]], wallh, dil, step, n, band, open [[x0,y0,x1,y1]] (force free), shut [[...]] (force blocked).
    Returns (reach bool[N][N], step)."""
    pl = dict(spec.get('plan', {})); pl.update(opts or {})
    if pl.get('mode') == 'rects':  # hand-picked walkable rects (tile coords) in spec['walk'] / pl['walk']; minus pl['shut']; nothing is detected
        N = int(pl.get('n', 64) / pl.get('step', 0.25)); st = pl.get('step', 0.25)
        reach = np.zeros((N, N), bool)
        rr = lambda r, v: reach.__setitem__((slice(int(round(r[1] / st)), int(round(r[3] / st))), slice(int(round(r[0] / st)), int(round(r[2] / st)))), v)
        for r in spec.get('walk', []): rr(r, True)
        for r in pl.get('shut', []): rr(r, False)
        for r in pl.get('open', []): rr(r, True)
        z = np.zeros((N, N), bool)
        return reach, st, z, z, []

    H, W = arr.shape[:2]; ox, oy = spec['origin']
    st = pl.get('step', 0.25); n = pl.get('n', 64); N = int(n / st); wh = pl.get('wallh', 120); dil = pl.get('dil', 1)
    m = band_mask(arr, pl.get('band', [84, 128, 106, 150, 92, 140])); m = binary_opening(m, structure=np.ones((pl.get('open_px', 6), 1), bool))
    yy_, xx_ = np.mgrid[-5:6, -5:6]; disc = (xx_ ** 2 + yy_ ** 2) <= 25
    big = binary_erosion(m, structure=disc); lab_m, nm = label(m, structure=np.ones((3, 3)))
    blob = np.isin(lab_m, np.unique(lab_m[big])); m = m & ~blob   # glass panels and other solid blobs are not wall tops
    ys, xs = np.nonzero(m)
    u = (xs - ox) / 32.0; v = (ys + wh - oy) / 16.0; wx = (u + v) / 2; wy = (v - u) / 2
    wall = np.zeros((N, N), bool); ci = np.floor(wx / st).astype(int); cj = np.floor(wy / st).astype(int)
    ok = (ci >= 0) & (ci < N) & (cj >= 0) & (cj < N); wall[cj[ok], ci[ok]] = True
    if dil: wall = binary_dilation(wall, iterations=dil)
    vt = pl.get('void', 46); dark = binary_opening(arr.max(2) < vt, iterations=pl.get('void_open', 2)); ld, nd = label(dark)
    edge_ids = set(np.unique(np.concatenate([ld[0], ld[-1], ld[:, 0], ld[:, -1]])).tolist()) - {0}
    sizes = np.bincount(ld.ravel()); vmask = np.isin(ld, [i for i in range(1, nd + 1) if i in edge_ids or sizes[i] > 20000])
    void = np.zeros((N, N), bool)
    for j in range(N):
        for i in range(N):
            sx, sy = P((i + 0.5) * st, (j + 0.5) * st)
            void[j, i] = not (2 <= sx < W - 2 and 2 <= sy < H - 2) or bool(vmask[int(sy), int(sx)])
    rect = lambda a, val, g: g.__setitem__((slice(int(round(a[1] / st)), int(round(a[3] / st))), slice(int(round(a[0] / st)), int(round(a[2] / st)))), val)
    for r in pl.get('open', []): rect(r, False, wall); rect(r, False, void)
    for r in pl.get('shut', []): rect(r, True, wall)
    free = ~wall & ~void
    lab, _ = label(free); keep = set(); bad = []
    for sx_, sy_ in pl.get('seeds', []):
        k = lab[int(sy_ / st), int(sx_ / st)]
        if k: keep.add(k)
        else: bad.append((sx_, sy_))
    reach = np.isin(lab, list(keep))
    # 'visonly': in tall dense shelving (a library) only floor you can actually see counts: cells whose floor point shows the floor colours
    vr = pl.get('visonly', [])
    if vr:
        cols = np.array([arr[y - 2:y + 3, x - 2:x + 3].reshape(-1, 3).mean(0) for x, y in pl.get('floor_pts', [])])
        vis = np.zeros((N, N), bool)
        for j in range(N):
            for i in range(N):
                sx, sy = P((i + 0.5) * st, (j + 0.5) * st); n_ok = 0
                for dx, dy in ((0, 0), (-4, 0), (4, 0), (0, -2), (0, 2)):
                    qx, qy = int(sx + dx), int(sy + dy)
                    if 0 <= qx < W and 0 <= qy < H and np.abs(cols - arr[qy, qx]).max(1).min() < pl.get('vtol', 26): n_ok += 1
                vis[j, i] = n_ok >= 4
        for r in vr:
            sl = (slice(int(round(r[1] / st)), int(round(r[3] / st))), slice(int(round(r[0] / st)), int(round(r[2] / st))))
            reach[sl] &= vis[sl]
        for r in pl.get('open', []):  # a doorway stays open whatever the shelves hide
            sl = (slice(int(round(r[1] / st)), int(round(r[3] / st))), slice(int(round(r[0] / st)), int(round(r[2] / st))))
            reach[sl] |= free[sl]
    hole, nh = label(~reach); sz = np.bincount(hole.ravel())
    for k in range(1, nh + 1):  # tiny unreachable specks inside a room (a chair read as void, a stray band pixel) are floor
        if sz[k] * st * st < pl.get('speck', 3.0) and not (hole[0] == k).any() and not (hole[-1] == k).any() and not (hole[:, 0] == k).any() and not (hole[:, -1] == k).any(): reach[hole == k] = True
    return reach, st, wall, void, bad

def merge_blocks(blocked, st):
    """greedy rectangle cover of a bool grid [j][i] -> [[x0,y0,x1,y1]] tiles (runs along x, then stacked along y)."""
    N = blocked.shape[0]; M = blocked.shape[1]; used = np.zeros_like(blocked); out = []
    for j in range(N):
        i = 0
        while i < M:
            if blocked[j, i] and not used[j, i]:
                k = i
                while k < M and blocked[j, k] and not used[j, k]: k += 1
                j2 = j + 1
                while j2 < N and blocked[j2, i:k].all() and not used[j2, i:k].any(): j2 += 1
                used[j:j2, i:k] = True; out.append([i * st, j * st, k * st, j2 * st]); i = k
            else: i += 1
    return out

def main():
    a = sys.argv[1:]; name, out = a[0], a[1]
    opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
    spec = json.load(open(os.path.join(B.SETS, name + '-props.json'))); B.ORIGIN[:] = spec['origin']; ox, oy = spec['origin']
    arr = np.asarray(Image.open(os.path.join(B.SETS, name + '-mockup.webp')).convert('RGB')).astype(int); H, W = arr.shape[:2]
    st = float(opt('--step', 0.25)); n = int(opt('--n', 64)); N = int(n / st); wh = float(opt('--wallh', 120)); dil = int(opt('--dil', 1))
    band = [int(v) for v in (opt('--band') or '84,128,106,150,92,140').split(',')]
    m = band_mask(arr, band); m = binary_opening(m, structure=np.ones((int(opt('--open', 6)), 1), bool))
    ys, xs = np.nonzero(m)
    u = (xs - ox) / 32.0; v = (ys + wh - oy) / 16.0; wx = (u + v) / 2; wy = (v - u) / 2
    wall = np.zeros((N, N), bool); ci = np.floor(wx / st).astype(int); cj = np.floor(wy / st).astype(int)
    ok = (ci >= 0) & (ci < N) & (cj >= 0) & (cj < N); wall[cj[ok], ci[ok]] = True
    wall = binary_dilation(wall, iterations=dil) if dil else wall
    void = np.zeros((N, N), bool); vt = int(opt('--void', 46))
    for j in range(N):
        for i in range(N):
            sx, sy = B.P((i + 0.5) * st, (j + 0.5) * st)
            void[j, i] = not (2 <= sx < W - 2 and 2 <= sy < H - 2) or arr[int(sy), int(sx)].max() < vt
    free = ~wall & ~void
    lab, _ = label(free)
    keep = set()
    for s in (opt('--seeds') or '').split(';'):
        if not s: continue
        x, y = (float(t) for t in s.split(',')); k = lab[int(y / st), int(x / st)]
        if k: keep.add(k)
        else: print('seed', s, 'is blocked')
    reach = np.isin(lab, list(keep))
    # 'visonly': in tall dense shelving (a library) only floor you can actually see counts: cells whose floor point shows the floor colours
    vr = pl.get('visonly', [])
    if vr:
        cols = np.array([arr[y - 2:y + 3, x - 2:x + 3].reshape(-1, 3).mean(0) for x, y in pl.get('floor_pts', [])])
        vis = np.zeros((N, N), bool)
        for j in range(N):
            for i in range(N):
                sx, sy = P((i + 0.5) * st, (j + 0.5) * st); n_ok = 0
                for dx, dy in ((0, 0), (-4, 0), (4, 0), (0, -2), (0, 2)):
                    qx, qy = int(sx + dx), int(sy + dy)
                    if 0 <= qx < W and 0 <= qy < H and np.abs(cols - arr[qy, qx]).max(1).min() < pl.get('vtol', 26): n_ok += 1
                vis[j, i] = n_ok >= 4
        for r in vr:
            sl = (slice(int(round(r[1] / st)), int(round(r[3] / st))), slice(int(round(r[0] / st)), int(round(r[2] / st))))
            reach[sl] &= vis[sl]
    np.save(out.replace('.png', '.npy'), reach)
    cs = 16; td = Image.new('RGB', (n * cs + 40, n * cs + 40), (30, 30, 30)); d = ImageDraw.Draw(td)
    for j in range(N):
        for i in range(N):
            col = (230, 60, 60) if wall[j, i] else (0, 0, 0) if void[j, i] else (60, 200, 90) if reach[j, i] else (120, 120, 120)
            d.rectangle([40 + i * cs * st, 40 + j * cs * st, 40 + (i + 1) * cs * st - 1, 40 + (j + 1) * cs * st - 1], fill=col)
    for t in range(0, n + 1, 2):
        d.line([(40 + t * cs, 34), (40 + t * cs, 40)], fill=(255, 255, 255)); d.line([(34, 40 + t * cs), (40, 40 + t * cs)], fill=(255, 255, 255))
        if t % 4 == 0: d.text((40 + t * cs - 6, 20), str(t), fill=(255, 255, 0)); d.text((6, 40 + t * cs - 5), str(t), fill=(255, 255, 0))
    td.save(out)
    print('reachable cells', int(reach.sum()), ' = %.0f tiles' % (reach.sum() * st * st))

if __name__ == '__main__': main()
