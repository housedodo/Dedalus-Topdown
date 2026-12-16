"""import_sprites.py: drop redesigned sprites into the game without touching the generated stores.

    python3 tools/import_sprites.py <file-or-folder> [...]   import images, then rebuild src/overrides.js
    python3 tools/import_sprites.py                          just rebuild src/overrides.js from assets/overrides/
    python3 tools/import_sprites.py --remove <key>           drop an override (the original art comes back)

Name every file after the sprite key it replaces, exactly as in the export (sprite_export/manifest.json):
    player.png, w_poster@4x.png, cubicle_panel_magenta.png, props/desk_a.png ...
Suffixes `@2x`/`@4x`/`@8x`, `_magenta`, `_guide` and any extension (png, webp, jpg) are ignored. When a key exists in two
stores (only `cup`: ui and icons), put the file in a folder named after the category (icons/cup.png).

What happens to each image:
  1. background: a transparent PNG is used as is; an image with no transparency is keyed on magenta #FF00FF
     (tolerant of JPEG noise), pink fringe on the silhouette becomes the outline colour.
  2. size: the WHOLE canvas is scaled to the original sprite's canvas (any multiple works: 1x, 2x, 4x, 3.7x...).
     Keep the export's framing: same canvas proportions, character feet / prop footprint in the same place, sheet
     cells in the same grid. If the proportions differ by more than 3%, the art is fitted inside the original canvas,
     bottom-centred, and you get a warning (props would then stand slightly off their footprint).
  3. finish: premultiplied Lanczos scale, hard alpha, light edge pixels become the outline (tools/artfx.py).
     Carpets are opaque tiles and are only scaled.
The result is saved to assets/overrides/<category>/<key>.png and src/overrides.js is regenerated. The game loads
src/overrides.js right after the base stores, so replaced art wins; re-running the base builders never clobbers it.
"""
import base64, io, json, os, re, subprocess, sys
import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from artfx import clean_edge, OUTLINE

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OVR = os.path.join(ROOT, 'assets', 'overrides')
OUT_JS = os.path.join(ROOT, 'src', 'overrides.js')
CATS = ['characters', 'ui', 'props', 'carpets', 'icons']
PLAIN = {'carpets'}   # opaque floor tiles: scale only
EXTS = ('.png', '.webp', '.jpg', '.jpeg')


def stores():
    out = subprocess.run(['node', os.path.join(ROOT, 'tools', 'stores.js')], capture_output=True, check=True).stdout
    return json.loads(out)


def decode(src):
    return Image.open(io.BytesIO(base64.b64decode(src.split(',', 1)[1]))).convert('RGBA')


def key_of(path):
    k = os.path.splitext(os.path.basename(path))[0]
    k = re.sub(r'@\d+(\.\d+)?x$', '', k)
    for suf in ('_magenta', '_guide', '_transparent'):
        if k.endswith(suf):
            k = k[:-len(suf)]
    return re.sub(r'@\d+(\.\d+)?x$', '', k)


def resolve(path, S):
    k = key_of(path)
    parts = [p.lower() for p in os.path.normpath(path).split(os.sep)]
    hits = [c for c in CATS if k in S[c]]
    pref = [c for c in hits if c in parts]
    if pref:
        return pref[-1], k
    if len(hits) == 1:
        return hits[0], k
    if len(hits) > 1:
        return ('ui' if 'ui' in hits else hits[0]), k
    return None, k


def magenta_key(a):
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    loose = (r > 130) & (b > 130) & (np.minimum(r, b) - g > 55)
    strict = (r > 215) & (b > 215) & (g < 75)
    lab, n = ndimage.label(loose)                              # pink in the art survives unless it touches real #FF00FF
    bg = np.isin(lab, np.unique(lab[strict & (lab > 0)])) if n else loose
    m = ~bg
    lab, n = ndimage.label(m)                                  # drop specks the key leaves behind
    if n:
        sizes = ndimage.sum(m, lab, range(1, n + 1))
        m = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= max(6, m.size // 40000)])
    a = a.copy()
    edge = m & ~ndimage.binary_erosion(m, iterations=2)
    pink = (np.minimum(r, b) - g > 30)
    a[edge & pink, :3] = OUTLINE
    a[..., 3] = np.where(m, 255, 0)
    return a


def scale_to(im, w, h):
    pm = np.array(im).astype(float); pm[..., :3] *= pm[..., 3:4] / 255.0
    r = np.array(Image.fromarray(pm.astype(np.uint8), 'RGBA').resize((w, h), Image.LANCZOS)).astype(float)
    al = r[..., 3:4]; rgb = np.where(al > 0, r[..., :3] * 255.0 / np.maximum(al, 1), 0)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.where(al[..., 0] >= 110, 255, 0)]).astype(np.uint8), 'RGBA')


def convert(src, cat, orig):
    im = (src if isinstance(src, Image.Image) else Image.open(src)).convert('RGBA')
    W, H = orig.size
    a = np.array(im)
    if cat not in PLAIN and a[..., 3].min() == 255:
        a = magenta_key(a)
    im = Image.fromarray(a, 'RGBA')
    note = ''
    ra, rb = im.width / im.height, W / H
    if cat == 'characters' and abs(ra / rb - 1) > 0.03:
        note = ' WARNING: sheet proportions %.3f vs original %.3f, stretched to keep the frame grid' % (ra, rb)
    if abs(ra / rb - 1) <= 0.03 or cat == 'characters':   # a character sheet keeps its grid, even if slightly stretched
        out = im.resize((W, H), Image.LANCZOS) if cat in PLAIN else scale_to(im, W, H)
    else:
        s = min(W / im.width, H / im.height)
        w, h = max(1, round(im.width * s)), max(1, round(im.height * s))
        part = im.resize((w, h), Image.LANCZOS) if cat in PLAIN else scale_to(im, w, h)
        out = Image.new('RGBA', (W, H), (0, 0, 0, 0)); out.paste(part, ((W - w) // 2, H - h))
        note = ' WARNING: canvas proportions %.3f vs original %.3f, fitted bottom-centre' % (ra, rb)
    if cat not in PLAIN:
        out = clean_edge(out)
    return out, note


def build_js():
    data = {c: {} for c in CATS}
    hands = {}
    for c in CATS:
        d = os.path.join(OVR, c)
        if not os.path.isdir(d):
            continue
        for f in sorted(os.listdir(d)):
            p = os.path.join(d, f)
            if f.endswith('.hand.json'):
                j = json.load(open(p)); j.pop('_about', None); hands[f[:-len('.hand.json')]] = j
            elif f.lower().endswith('.png'):
                data[c][f[:-4]] = 'data:image/png;base64,' + base64.b64encode(open(p, 'rb').read()).decode()
    n = sum(len(v) for v in data.values())
    lines = ['/* overrides.js: GENERATED by tools/import_sprites.py from assets/overrides/. Do not edit by hand.',
             ' * Redesigned sprites that replace the base art (same keys, same canvas sizes). Loaded right after the base',
             ' * stores: ui/props/carpets/icons are swapped here, characters are swapped when render.js loads its atlases.',
             ' * hand: per-frame weapon grip [x, y, angleDeg] for character atlases drawn with a separate weapon. */',
             '(function () {', "  'use strict';", '  const DD = (window.DD = window.DD || {});',
             '  const O = (DD.overrides = ' + json.dumps({'characters': data['characters'], 'hand': hands}) + ');',
             '  const ui = ' + json.dumps(data['ui']) + ';',
             '  const props = ' + json.dumps(data['props']) + ';',
             '  const carpets = ' + json.dumps(data['carpets']) + ';',
             '  const icons = ' + json.dumps(data['icons']) + ';',
             '  if (DD.uiArt) Object.assign(DD.uiArt, ui);',
             '  if (DD.propData) for (const k in props) if (DD.propData[k]) DD.propData[k].src = props[k];',
             '  if (DD.carpetData) for (const k in carpets) if (DD.carpetData[k]) DD.carpetData[k].src = carpets[k];',
             '  if (DD.iconData) Object.assign(DD.iconData, icons);',
             '  O.count = ' + str(n) + ';',
             '})();', '']
    open(OUT_JS, 'w').write('\n'.join(lines))
    print('src/overrides.js: %d override(s)%s' % (n, (', hand data for ' + ', '.join(hands)) if hands else ''))


def main(argv):
    if argv[:1] == ['--remove']:
        S = stores()
        for k in argv[1:]:
            for c in CATS:
                for p in (os.path.join(OVR, c, k + '.png'),):
                    if os.path.exists(p):
                        os.remove(p); print('removed', os.path.relpath(p, ROOT))
        build_js(); return
    files = []
    for a in argv:
        if os.path.isdir(a):
            for dp, _, fs in os.walk(a):
                files += [os.path.join(dp, f) for f in fs if f.lower().endswith(EXTS) and '_guide' not in f]
        else:
            files.append(a)
    if files:
        S = stores()
        # several files for the same key (e.g. @4x and _magenta from the export): take the largest
        best = {}
        for f in files:
            c, k = resolve(f, S)
            if not c:
                print('skip  %s: no sprite called "%s" (check manifest.json)' % (f, k)); continue
            sz = os.path.getsize(f)
            if (c, k) not in best or sz > best[(c, k)][1]:
                best[(c, k)] = (f, sz)
        for (c, k), (f, _) in sorted(best.items()):
            orig = decode(S[c][k]['src'])
            out, note = convert(f, c, orig)
            os.makedirs(os.path.join(OVR, c), exist_ok=True)
            out.save(os.path.join(OVR, c, k + '.png'))
            print('ok    %-10s %-22s %s -> %dx%d%s' % (c, k, os.path.basename(f), out.width, out.height, note))
    build_js()


if __name__ == '__main__':
    main(sys.argv[1:])
