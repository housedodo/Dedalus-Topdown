#!/usr/bin/env python3
"""adopt.py NAME [--min 1500] [--maxdim 6] [--minh 14] — copy the sane auto-detected components into NAME-props.json props
(sprite: true, id a_NNN), replacing earlier a_* entries. Hand-made props keep their own ids."""
import sys, json
sys.path.insert(0, 'tools'); import build_set as B
a = sys.argv[1:]; name = a[0]; opt = lambda k, d=None: a[a.index(k) + 1] if k in a else d
path = 'assets/sets/%s-props.json' % name; spec = json.load(open(path)); B.ORIGIN[:] = spec['origin']
auto = json.load(open('assets/sets/%s-auto.json' % name)); keep = []
for p in auto:
    B.from_screen(p); x0, y0, x1, y1 = p['at']; w, d = x1 - x0, y1 - y0
    if p['area'] < int(opt('--min', 1500)) or max(w, d) > float(opt('--maxdim', 6)) or min(w, d) < 0.45 or p['h'] < int(opt('--minh', 14)): continue
    keep.append({'id': 'a_' + p['id'][1:], 'scr': p['scr'], 'sprite': True})
spec['props'] = [q for q in spec.get('props', []) if not q['id'].startswith('a_')] + keep
json.dump(spec, open(path, 'w')); print(len(keep), 'auto props adopted')
