#!/usr/bin/env python3
"""lines.py NAME OUT.png [--min 120] [--crop x0,y0,x1,y1] [--k 1] [--thr 40]

Finds straight 2:1 iso edges in the plate (down-right lines: y constant; down-left lines: x constant) with a gradient
Hough in (u = sx + 2 sy, v = 2 sy - sx), prints each as a tile value (as if at floor height) with its screen extent, and
draws them numbered. A wall BASE is exact; an edge at height z reads  z/32  tiles too small (2z/64)."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import sobel, gaussian_filter
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import build_set as B

def main():
    a = sys.argv[1:]; name, out = a[0], a[1]
    opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
    spec = json.load(open(os.path.join(B.SETS, name + '-props.json'))); B.ORIGIN[:] = spec['origin']; ox, oy = spec['origin']
    img = Image.open(os.path.join(B.SETS, name + '-mockup.webp')).convert('RGB'); arr = np.asarray(img).astype(float)
    g = gaussian_filter(arr.mean(2), 1.0); gx, gy = sobel(g, axis=1), sobel(g, axis=0); mag = np.hypot(gx, gy)
    thr = float(opt('--thr', 40)); ang = np.degrees(np.arctan2(gy, gx))
    # gradient of a down-right edge (direction (2,1)) is along +-(-1,2): angle ~ 116.57 or -63.43 ; of a down-left edge (2,-1): along +-(1,2): 63.43 / -116.57
    def near(t): d = np.abs((ang - t + 180) % 360 - 180); return d < 9
    dr = (mag > thr) & (near(116.57) | near(-63.43)); dl = (mag > thr) & (near(63.43) | near(-116.57))
    H, W = g.shape; yy, xx = np.mgrid[0:H, 0:W]
    u0, v0 = ox + 2 * oy, 2 * oy - ox; res = []
    for kind, m in (('y', dr), ('x', dl)):  # 'y': constant-y line (down-right), v = 2sy - sx ; 'x': constant-x line, u = sx + 2sy
        key = (2 * yy - xx) if kind == 'y' else (xx + 2 * yy)
        ys, xs = np.nonzero(m); kv = key[ys, xs]
        h = np.bincount((kv - kv.min()).astype(int)); hs = np.convolve(h, np.ones(3), 'same')
        for i in np.nonzero(hs >= int(opt('--min', 120)) * 0.6)[0]:
            if hs[i] < hs[max(0, i - 3):i + 4].max(): continue
            val = i + kv.min(); sel = np.abs(kv - val) <= 1
            px = xs[sel]; py = ys[sel]; order = np.argsort(px if kind == 'y' else -px if False else px); px = px[order]; py = py[order]
            # runs along screen x with gaps <= 6 px
            start = 0
            for j in range(1, len(px) + 1):
                if j == len(px) or px[j] - px[j - 1] > 6:
                    if px[j - 1] - px[start] >= float(opt('--min', 120)) / 2:
                        tile = ((val - v0) if kind == 'y' else (val - u0)) / 64
                        res.append((kind, round(float(tile), 2), int(px[start]), int(py[start]), int(px[j - 1]), int(py[j - 1])))
                    start = j
    res.sort(key=lambda r: (r[0], r[1], r[2]))
    d = ImageDraw.Draw(img)
    for n, (kind, t, x0, y0, x1, y1) in enumerate(res):
        c = (255, 60, 60) if kind == 'y' else (60, 200, 255)
        d.line([(x0, y0), (x1, y1)], fill=c, width=2); d.text(((x0 + x1) / 2, (y0 + y1) / 2 - 8), '%s%d' % (kind, n), fill=(255, 255, 0))
        print('%3d %s=%-6s  px (%d,%d)->(%d,%d)' % (n, kind, t, x0, y0, x1, y1))
    if opt('--crop'): img = img.crop(tuple(int(v) for v in opt('--crop').split(',')))
    k = float(opt('--k', 1))
    if k != 1: img = img.resize((int(img.width * k), int(img.height * k)), Image.LANCZOS)
    img.save(out)

if __name__ == '__main__': main()
