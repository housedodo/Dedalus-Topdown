#!/usr/bin/env python3
"""colors.py NAME — the dominant plate colours (quantised), each with a sample pixel, to pick floor seeds for plan.py."""
import os, sys
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import build_set as B
name = sys.argv[1]; k = int(sys.argv[2]) if len(sys.argv) > 2 else 14
arr = np.asarray(Image.open(os.path.join(B.SETS, name + '-mockup.webp')).convert('RGB')).astype(int)
q = (arr // 12) * 12 + 6; key = q[..., 0] * 65536 + q[..., 1] * 256 + q[..., 2]
vals, idx, cnt = np.unique(key.ravel(), return_index=True, return_counts=True)
order = np.argsort(-cnt)[:k]
for o in order:
    y, x = divmod(idx[o], arr.shape[1]); v = vals[o]
    # a sample pixel in the middle of a big run of this colour: take the median position of all pixels with this key
    ys, xs = np.nonzero(key == v); m = len(ys) // 2; sel = np.argsort(ys)[m]
    print('rgb %3d,%3d,%3d  %5.1f%%  sample %d,%d' % (v >> 16, (v >> 8) & 255, v & 255, 100 * cnt[o] / key.size, xs[sel], ys[sel]))
