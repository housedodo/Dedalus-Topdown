#!/usr/bin/env python3
"""tp.py NAME x,y x,y ... [--k 2] -> tile coords of floor-level image points (x,y in the picture you looked at: --k 2 = a 1344px-wide view of the 2688 plate)."""
import sys, json
a = sys.argv[1:]; name = a[0]; k = float(a[a.index('--k') + 1]) if '--k' in a else 2.0
ox, oy = json.load(open('assets/sets/%s-props.json' % name))['origin']
for t in a[1:]:
    if t.startswith('--') or ',' not in t: continue
    x, y = (float(v) * k for v in t.split(','))
    u, v = (x - ox) / 32, (y - oy) / 16; print(t, '->', round((u + v) / 2, 1), round((v - u) / 2, 1))
