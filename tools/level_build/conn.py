#!/usr/bin/env python3
"""conn.py NAME — which seeds are connected through the free floor (door gaps), and where the wall separates them."""
import sys, json, numpy as np
sys.path.insert(0, 'tools'); sys.path.insert(0, 'tools/level_build')
import build_set as B, floorplan as F
from PIL import Image
from scipy.ndimage import label
name = sys.argv[1]
spec = json.load(open('assets/sets/%s-props.json' % name)); B.ORIGIN[:] = spec['origin']
arr = np.asarray(Image.open('assets/sets/%s-mockup.webp' % name).convert('RGB')).astype(int)
reach, st, wall, void, bad = F.compute(spec, arr, B.P)
lab, n = label(reach)
print('seeds not free:', bad)
groups = {}
for s in spec['plan']['seeds']: groups.setdefault(int(lab[int(s[1] / st), int(s[0] / st)]), []).append(s)
print('components:', len(groups)); [print(' ', k, v) for k, v in groups.items()]
