"""export_sprites.py: dump every sprite the game draws into a folder you can redesign and hand back.

    python3 tools/export_sprites.py <out-dir>      (then zip it)

Writes, per category (characters, ui, props, carpets, icons):
  <cat>/<key>.png            the art exactly as the game uses it (transparent, 1x, current overrides applied)
  <cat>/<key>@Nx_magenta.png the same, scaled up N x (nearest) on #FF00FF: the canvas to paint over / send to an
                             image model. Any size works on the way back as long as the proportions stay the same.
  characters/<key>_guide.png sheet with the cell grid, the feet line and (player) the hand grip markers
  props/<key>_guide.png      prop with its anchor point (where the footprint's front corner meets the floor)
plus manifest.json (sizes, atlas rows / frame counts, prop anchors), index.html (contact sheet) and README.md.
Bring redesigns back with: python3 tools/import_sprites.py <folder or files>
"""
import base64, io, json, math, os, shutil, subprocess, sys
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OVR = os.path.join(ROOT, 'assets', 'overrides')
CATS = ['characters', 'ui', 'props', 'carpets', 'icons']
MAG = (255, 0, 255, 255)

ABOUT = {
    'characters': 'Animated characters. One row per animation, one cell per frame (cw x ch px), feet on the bottom '
                  'centre of every cell, facing RIGHT (the game mirrors for left). Keep the grid.',
    'ui': 'Menu / HUD / weapon / FX art (weapon icons w_*, NPC faces, logos, buttons, hit FX). Drawn as single images.',
    'props': 'Office furniture and objects in the world (isometric, 2:1). Anchor ax, ay = the pixel that sits on '
             'the floor at the front corner of the footprint; fw x fh = footprint in tiles.',
    'carpets': 'Seamless carpet tiles (repeat in both directions). Opaque, no transparency.',
    'icons': 'Small HUD glyphs (coin, tickets, cup).',
}


def stores():
    return json.loads(subprocess.run(['node', os.path.join(ROOT, 'tools', 'stores.js')], capture_output=True, check=True).stdout)


def decode(src):
    return Image.open(io.BytesIO(base64.b64decode(src.split(',', 1)[1]))).convert('RGBA')


def upscale_factor(im):
    m = max(im.size)
    return 8 if m <= 64 else 4 if m <= 160 else 2 if m <= 480 else 1


def on_magenta(im, n):
    a = im.copy(); al = a.getchannel('A').point(lambda v: 255 if v >= 128 else 0); a.putalpha(al)  # no pink-blended fringe
    big = a.resize((im.width * n, im.height * n), Image.NEAREST)
    bg = Image.new('RGBA', big.size, MAG); bg.alpha_composite(big)
    return bg.convert('RGB')


def main(out):
    S = stores()
    hands = {}
    for c in CATS:                                  # apply current overrides so the export is what the game shows
        d = os.path.join(OVR, c)
        if os.path.isdir(d):
            for f in os.listdir(d):
                k = f[:-4]
                if f.endswith('.png') and k in S[c]:
                    S[c][k]['src'] = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(d, f), 'rb').read()).decode()
                if f.endswith('.hand.json'):
                    j = json.load(open(os.path.join(d, f))); j.pop('_about', None); hands[f[:-10]] = j
    if os.path.isdir(out):
        shutil.rmtree(out)
    man = {'_how': 'Edit <cat>/<key>@Nx_magenta.png (or the 1x png), keep the file name and canvas proportions, '
                   'send it back. Sizes below are the in-game canvas in px.', 'categories': ABOUT}
    cards = []
    for c in CATS:
        os.makedirs(os.path.join(out, c), exist_ok=True)
        man[c] = {}
        for k in sorted(S[c]):
            e = S[c][k]; im = decode(e['src'])
            im.save(os.path.join(out, c, k + '.png'))
            n = upscale_factor(im)
            if c != 'carpets':
                on_magenta(im, n).save(os.path.join(out, c, '%s@%dx_magenta.png' % (k, n)))
            else:
                im.resize((im.width * n, im.height * n), Image.NEAREST).save(os.path.join(out, c, '%s@%dx.png' % (k, n)))
            meta = {'w': im.width, 'h': im.height}
            if c == 'characters':
                meta.update(cell=[e['cw'], e['ch']], anims={a: {'row': v['row'], 'frames': v['n']} for a, v in e['anims'].items()})
                if k in hands:
                    meta['hand'] = 'weapon drawn separately; grip per frame [x, y, angleDeg] in cell px (draw empty hands)'
                    meta['hand_points'] = hands[k]
                guide(im, e, hands.get(k)).save(os.path.join(out, c, k + '_guide.png'))
            if c == 'props':
                meta.update(anchor=[e['ax'], e['ay']], footprint_tiles=[e['fw'], e['fh']])
                g = upscale_factor(im)
                gi = on_magenta(im, g).convert('RGBA'); d = ImageDraw.Draw(gi)
                X, Y = e['ax'] * g, e['ay'] * g
                d.line([X - 12, Y, X + 12, Y], fill=(0, 255, 255), width=2); d.line([X, Y - 12, X, Y + 12], fill=(0, 255, 255), width=2)
                gi.save(os.path.join(out, c, k + '_guide.png'))
            man[c][k] = meta
            cards.append((c, k, '%s/%s.png' % (c, k), meta))
    json.dump(man, open(os.path.join(out, 'manifest.json'), 'w'), indent=1)
    open(os.path.join(out, 'README.md'), 'w').write(README)
    html = ['<!doctype html><meta charset="utf-8"><title>DYS-CORP sprites</title><style>body{font:13px system-ui;background:#2b3440;color:#e8e2d4;margin:16px}'
            'h2{margin:24px 0 8px}.g{display:flex;flex-wrap:wrap;gap:10px}.c{background:#3b4656;padding:8px;border-radius:6px;text-align:center}'
            '.c img{image-rendering:pixelated;max-width:240px;max-height:180px;display:block;margin:0 auto 6px;background:repeating-conic-gradient(#555 0 25%,#666 0 50%) 0 0/12px 12px}'
            'small{color:#a9b3c2}</style><h1>DYS-CORP: Overtime: every sprite</h1><p>File name = sprite key. Redesign, keep the name, send back.</p>']
    for c in CATS:
        html.append('<h2>%s</h2><p><small>%s</small></p><div class="g">' % (c, ABOUT[c]))
        for cc, k, p, m in cards:
            if cc == c:
                html.append('<div class="c"><img src="%s"><b>%s</b><br><small>%dx%d</small></div>' % (p, k, m['w'], m['h']))
        html.append('</div>')
    open(os.path.join(out, 'index.html'), 'w').write(''.join(html))
    print('exported', sum(len(S[c]) for c in CATS), 'sprites to', out)


def guide(im, e, hand):
    n = 4
    g = on_magenta(im, n).convert('RGBA'); d = ImageDraw.Draw(g)
    cw, ch = e['cw'] * n, e['ch'] * n
    for x in range(0, g.width + 1, cw):
        d.line([x, 0, x, g.height], fill=(0, 0, 0), width=2)
    for y in range(0, g.height + 1, ch):
        d.line([0, y, g.width, y], fill=(0, 0, 0), width=2)
    for a in e['anims'].values():
        y = (a['row'] + 1) * ch - n
        for f in range(a['n']):
            x0 = f * cw
            d.line([x0 + 4, y, x0 + cw - 4, y], fill=(0, 220, 255), width=2)             # feet line
            d.line([x0 + cw // 2, y - 10, x0 + cw // 2, y + 2], fill=(0, 220, 255), width=2)  # centre
    if hand:
        for name, a in e['anims'].items():
            for f, h in enumerate(hand.get(name, [])[:a['n']]):
                X, Y = f * cw + h[0] * n, a['row'] * ch + h[1] * n
                d.ellipse([X - 7, Y - 7, X + 7, Y + 7], outline=(255, 230, 0), width=3)
                d.line([X, Y, X + math.cos(math.radians(h[2])) * 40, Y + math.sin(math.radians(h[2])) * 40], fill=(255, 230, 0), width=3)
    return g


README = """# DYS-CORP: Overtime: sprite export

Every image the game draws, one file per sprite. **The file name is the sprite key**, which is how the game
finds it again. Walls, floors (apart from the carpet tiles), shadows, telegraph rings and text are drawn in code,
so they are not here.

## What is in each folder

| folder | what it is | rules |
|---|---|---|
| `characters/` | animated sheets (player, enemies, bosses) | keep the grid: same rows, same number of frames, feet on the cyan line in the middle of every cell, facing **right** |
| `ui/` | menu, HUD, weapon icons (`w_*`), faces, FX | single image; keep the canvas proportions |
| `props/` | furniture in the world (isometric 2:1) | keep the framing: the cyan cross in `_guide.png` is where the object meets the floor |
| `carpets/` | seamless floor tiles | opaque, must tile in both directions |
| `icons/` | tiny HUD glyphs | single image |

Each sprite comes three ways:
- `key.png`: what the game uses now (transparent, 1x)
- `key@4x_magenta.png` (2x, 4x or 8x): the same, blown up on a #FF00FF background. Paint over this one or give it to
  your image model as the reference. Return it on magenta or with real transparency, either works.
- `key_guide.png` (characters and props): grid, feet line, hand grip markers, prop anchor. Reference only, not imported.

`manifest.json` lists every key with its size, animation rows / frame counts and prop anchors.
`index.html` is a contact sheet of everything.

## The player and weapons

The player sheet now has **empty hands**: the weapon is drawn on top by the game, at the grip point of each frame
(yellow circle + line in `characters/player_guide.png`: the circle is the hand, the line is the direction the weapon
points). Whatever weapon is equipped is the weapon shown in the hand, using its `ui/w_*` icon.
- Redesigning the player: draw him with empty hands, the hand roughly where the yellow circles are.
- Redesigning a weapon: edit `ui/w_poster`, `w_banner`, `w_stapler`, `w_clip`, `w_tape`, `w_phone`. Keep the poster
  and banner on the diagonal, lower-left to upper-right (the handle is the lower-left end); the game rotates them.

## Sending redesigns back

1. Keep the file name (suffixes like `@4x` and `_magenta` don't matter). Only send the files you changed.
2. Keep the canvas proportions (any size: 1x, 4x, 1000 px wide... all fine). Don't crop to the object.
3. Background: magenta #FF00FF or transparent. JPEG works but PNG keys cleaner.
4. Paste them into the chat. They go through `python3 tools/import_sprites.py <files>`, which keys the background,
   scales to the game's size, cleans the outline and stores them in `assets/overrides/` (originals untouched, and
   any override can be removed again).
"""

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'sprite_export')
