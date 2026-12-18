"""edit_set.py: patch a built set piece without the 1-minute rebuild (needs no scipy).
Applies the same edit to assets/sets/NAME-props.json and the generated src/sets/NAME.js so the two never drift.
  from edit_set import edit; edit('servers', lambda props: ...)   # props = the list of prop dicts, mutated in place
"""
import json, os, re
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

def edit(name, fn):
    jp = os.path.join(ROOT, 'assets', 'sets', name + '-props.json')
    txt = open(jp).read(); d = json.loads(txt); old = json.loads(txt)['props']; fn(d['props'])
    lines = txt.split('\n')  # the JSON keeps one prop per line: rewrite only the lines whose prop changed, so diffs stay small
    for p, o in zip(d['props'], old):
        if p != o:
            one = [k for k, l in enumerate(lines) if l.lstrip().startswith('{"id": "%s"' % o['id'])]
            if one:
                i = one[0]; lines[i] = lines[i][:len(lines[i]) - len(lines[i].lstrip())] + json.dumps(p) + (',' if lines[i].rstrip().endswith(',') else '')
            else:  # multi-line style (atrium): only added keys are supported, inserted after the id line
                i = next(k for k, l in enumerate(lines) if l.strip().startswith('"id": "%s"' % o['id']))
                ind = lines[i][:len(lines[i]) - len(lines[i].lstrip())]
                for key in p:
                    if key not in o: lines.insert(i + 1, ind + json.dumps(key) + ': ' + json.dumps(p[key]) + ','); i += 1
    open(jp, 'w').write('\n'.join(lines))
    sp = os.path.join(ROOT, 'src', 'sets', name + '.js'); s = open(sp).read()
    m = re.search(r'DD\.setArt\.' + name + r' = ', s); obj, end = json.JSONDecoder().raw_decode(s, m.end())
    fn(obj['props']); open(sp, 'w').write(s[:m.end()] + json.dumps(obj, separators=(',', ':')) + s[end:])

def find(props, pid):
    return next(p for p in props if p['id'] == pid)
