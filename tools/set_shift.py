#!/usr/bin/env python3
"""set_shift.py: find a copy offset (dx, dy) for a cleanup region over a repeating pattern (docs/SET_PIECES.md, step 2).

    python3 tools/set_shift.py NAME X0,Y0,X1,Y1 [RANGE] [AVOID_X0,Y0,X1,Y1 ...]

Exemplar inpainting smudges regular patterns: a checkered counter front, floor tiles, a booth's stripes. Copying the
whole region from one place further along the pattern keeps it intact. This tries every offset within RANGE px (default
90) and scores it on a 4 px ring around the rectangle: how well the shifted source continues the pixels that are
already there. AVOID rectangles keep the source off things that must not be copied (another person, a sign). Prints the
six best offsets; put the winner in NAME-clean.json as {"r": [...], "dx": DX, "dy": DY}, then look at the debug plate.
Offsets along the 2:1 grid (dx = 2·dy) usually win on floors and on anything that runs along a wall.
"""
import os, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def main():
    if len(sys.argv) < 3: print(__doc__); sys.exit(1)
    name, rect = sys.argv[1], sys.argv[2]
    a = np.asarray(Image.open(os.path.join(ROOT, 'assets', 'sets', name + '-mockup.webp')).convert('RGB')).astype(float)
    x0, y0, x1, y1 = map(int, rect.split(','))
    rng = int(sys.argv[3]) if len(sys.argv) > 3 else 90
    avoid = [tuple(map(int, s.split(','))) for s in sys.argv[4:]]
    H, W, _ = a.shape
    ring = np.zeros((H, W), bool); ring[max(0, y0 - 4):y1 + 4, max(0, x0 - 4):x1 + 4] = True; ring[y0:y1, x0:x1] = False
    ys, xs = np.nonzero(ring)
    best = []
    for dy in range(-rng, rng + 1):
        for dx in range(-rng, rng + 1):
            if abs(dx) < x1 - x0 and abs(dy) < y1 - y0: continue  # the source would overlap the hole
            sx0, sy0, sx1, sy1 = x0 + dx - 4, y0 + dy - 4, x1 + dx + 4, y1 + dy + 4
            if sx0 < 0 or sy0 < 0 or sx1 > W or sy1 > H: continue
            if any(not (sx1 <= b[0] or sx0 >= b[2] or sy1 <= b[1] or sy0 >= b[3]) for b in avoid): continue
            best.append((((a[ys + dy, xs + dx] - a[ys, xs]) ** 2).mean(), dx, dy))
    best.sort()
    for d, dx, dy in best[:6]: print('ring rms %5.1f   "dx": %d, "dy": %d' % (d ** 0.5, dx, dy))

if __name__ == '__main__':
    main()
