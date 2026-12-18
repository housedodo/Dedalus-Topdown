#!/usr/bin/env python3
"""addprops.py NAME ITEMS.txt — hand-read solid props. One per line: id ox oy Fx Fy Lx Rx Ty  (pixel numbers read off a crop whose top-left is plate px ox,oy:
Fx,Fy = lowest point, Lx/Rx = leftmost/rightmost x, Ty = top y). Added as footprint-only blocks (the art stays in the plate); replaces earlier m_* entries."""
import sys, json
name, items = sys.argv[1], sys.argv[2]
path = 'assets/sets/%s-props.json' % name; spec = json.load(open(path))
new = []
for ln in open(items):
    t = ln.split('#')[0].split()
    if len(t) != 8: continue
    i, ox, oy, fx, fy, lx, rx, ty = t; ox, oy = float(ox), float(oy)
    new.append({'id': 'm_' + i, 'scr': [float(fx) + ox, float(fy) + oy, float(lx) + ox, float(rx) + ox, float(ty) + oy]})
spec['props'] = [p for p in spec.get('props', []) if not p['id'].startswith('m_')] + new
json.dump(spec, open(path, 'w'), indent=1); print(len(new), 'props')
