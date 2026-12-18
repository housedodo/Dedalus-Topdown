#!/usr/bin/env python3
"""origin.py NAME -> an origin that keeps the whole painted floor inside tiles 0..64 (wall tops are allowed ~8 tiles of x+y headroom)."""
import sys, numpy as np
from PIL import Image
a = np.asarray(Image.open('assets/sets/%s-mockup.webp' % sys.argv[1]).convert('RGB')).astype(int)
m = a.max(2) > 60
ys, xs = np.nonzero(m)
x0, x1 = xs.min(), xs.max(); OX = (x0 + x1) / 2
yl = ys[xs == x0].mean(); yr = ys[xs == x1].mean()
OYl = yl - 16 * (8 + 2 + (x0 - OX) / 32 * -1 * -1 * 1) if False else None
# left corner: x+y >= 10 and x-y = (x0-OX)/32  -> x = (xy + xmy)/2 >= 2
OY = min(yl - 16 * (4 - (x0 - OX) / 32 * 1 + 8) , yr - 16 * (4 + (x1 - OX) / 32 + 8))
print([round(OX), round(OY)], 'bbox', x0, x1, ys.min(), ys.max())
