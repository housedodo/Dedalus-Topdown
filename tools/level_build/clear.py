#!/usr/bin/env python3
"""clear.py WALK.json x y [R=3] -> the reachable cell nearest (x,y) with a (2R+1)^2 cell clear square (R=3 is ~3.5 tiles)."""
import sys, json
d = json.load(open(sys.argv[1])); gw = d['gw']; r = d['reach']; X = float(sys.argv[2]); Y = float(sys.argv[3]); R = int(sys.argv[4]) if len(sys.argv) > 4 else 3
best = None
for cy in range(R, gw - R):
    for cx in range(R, gw - R):
        if all(r[(cy + j) * gw + cx + i] == '1' for j in range(-R, R + 1) for i in range(-R, R + 1)):
            dd = (cx * d['s'] - X) ** 2 + (cy * d['s'] - Y) ** 2
            if best is None or dd < best[0]: best = (dd, cx * d['s'], cy * d['s'])
print(best)
