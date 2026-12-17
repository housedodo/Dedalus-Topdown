#!/usr/bin/env python3
"""set_compare.py — score an in-game capture of a set-piece room against its mockup (docs/SET_PIECES.md, step 9).

  python3 tools/set_compare.py NAME SHOT.png [SHOT2.png ...] [--diff DIR]

NAME is the set (assets/sets/NAME-mockup.webp is the reference). Each SHOT is resized to 1344x756 if needed; use the
_clean capture of tools/set_shot.js for a set piece (pixel-aligned with the mockup). Everything NAME-clean.json cleans
out (people, spawn rings, the mock HUD) is masked: it is not part of the room and the game draws its own.

Metrics, each 0-100:
  ssim     structural similarity of luminance (Gaussian window sigma 1.5, Wang et al. 2004), mean over the mask
  dE<10    share of pixels whose CIELAB colour difference (CIE76) to the reference is below 10 (clearly the same colour)
  hist     colour-histogram intersection (16 bins per Lab channel, smoothed by one bin): layout-blind, "same palette?"
  edges    F1 of edge maps (Sobel magnitude, top 12% of pixels) with a 2 px tolerance: "do the lines line up?"
  overall  mean of the four
--diff DIR writes SHOTNAME_diff.png heat maps (dE 0..40 → black..white; masked pixels dark grey).
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, sobel, binary_dilation

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SETS = os.path.join(ROOT, 'assets', 'sets')


def rgb2lab(a):
    a = a / 255.0
    a = np.where(a > 0.04045, ((a + 0.055) / 1.055) ** 2.4, a / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = a @ M.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def room_mask(name, W, H):
    im = Image.new('L', (W, H), 1); d = ImageDraw.Draw(im)
    p = os.path.join(SETS, name + '-clean.json')
    for r in (json.load(open(p)) if os.path.exists(p) else []):
        q = r['r']
        if len(q) == 4: d.rectangle([q[0] - 6, q[1] - 6, q[2] + 6, q[3] + 6], fill=0)
        else: d.polygon([(q[i], q[i + 1]) for i in range(0, len(q), 2)], fill=0)
    return np.asarray(im).astype(bool)


def ssim_map(x, y):
    C1, C2, s = (0.01 * 255) ** 2, (0.03 * 255) ** 2, 1.5
    mx, my = gaussian_filter(x, s), gaussian_filter(y, s)
    vx, vy = gaussian_filter(x * x, s) - mx * mx, gaussian_filter(y * y, s) - my * my
    cxy = gaussian_filter(x * y, s) - mx * my
    return ((2 * mx * my + C1) * (2 * cxy + C2)) / ((mx * mx + my * my + C1) * (vx + vy + C2))


def edges(L):
    g = np.hypot(sobel(L, 0), sobel(L, 1)); return g > np.percentile(g, 88)


def hist(lab, m):
    v = lab[m]
    h1, _ = np.histogramdd(v[:, 1:], bins=16, range=[[-60, 60], [-60, 60]]); h2, _ = np.histogram(v[:, 0], bins=16, range=[0, 100])
    h1, h2 = gaussian_filter(h1, 1.0), gaussian_filter(h2, 1.0)
    return np.concatenate([h1.ravel() / h1.sum(), h2 / h2.sum()]) / 2


def main():
    args = sys.argv[1:]; diff = None
    if '--diff' in args: i = args.index('--diff'); diff = args[i + 1]; del args[i:i + 2]
    if len(args) < 2: print(__doc__); sys.exit(1)
    name, shots = args[0], args[1:]
    ref = np.asarray(Image.open(os.path.join(SETS, name + '-mockup.webp')).convert('RGB')).astype(np.float64)
    H, W, _ = ref.shape
    M = room_mask(name, W, H)
    rl = rgb2lab(ref); rL = ref @ [0.299, 0.587, 0.114]; rE = edges(rL); rh = hist(rl, M)
    out = {}
    for s in shots:
        im = np.asarray(Image.open(s).convert('RGB').resize((W, H))).astype(np.float64)
        il = rgb2lab(im); iL = im @ [0.299, 0.587, 0.114]
        ss = float(ssim_map(rL, iL)[M].mean())
        dE = np.linalg.norm(il - rl, axis=-1); de = float((dE[M] < 10).mean())
        hi = float(np.minimum(rh, hist(il, M)).sum())
        iE = edges(iL)
        prec = (iE & binary_dilation(rE, iterations=2) & M).sum() / max(1, (iE & M).sum())
        rec = (rE & binary_dilation(iE, iterations=2) & M).sum() / max(1, (rE & M).sum())
        f1 = float(2 * prec * rec / max(1e-9, prec + rec))
        k = os.path.splitext(os.path.basename(s))[0]
        out[k] = {m: round(v * 100, 1) for m, v in dict(ssim=ss, dE10=de, hist=hi, edges=f1, overall=(ss + de + hi + f1) / 4).items()}
        out[k]['meanDeltaE'] = round(float(dE[M].mean()), 2)
        if diff:
            os.makedirs(diff, exist_ok=True)
            hm = (np.clip(dE / 40, 0, 1) * 255).astype(np.uint8); hm[~M] = 40
            Image.fromarray(hm).save(os.path.join(diff, k + '_diff.png'))
    print(json.dumps(out, indent=1))
    print('masked share of frame:', round(1 - float(M.mean()), 3))


if __name__ == '__main__':
    main()
