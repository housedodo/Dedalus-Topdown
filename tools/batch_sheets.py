"""batch_sheets.py: pack the sprites into a few labelled sheets an image model can redesign in one go, and cut the
redesigned sheets back into sprites.

    python3 tools/batch_sheets.py make <out-dir>          write sheet_NN_<group>.png + PROMPTS.md, and the layout
                                                          (assets/sheets/layout.json, kept in the repo)
    python3 tools/batch_sheets.py import <image> [...]    cut each returned sheet up and import every slot
          [--sheet NN]                                    (which sheet it is, if it can't be recognised)
          [--only key,key]                                (import just these slots)

A sheet is a square grid of slots. Each slot has a dark label band ("07 w_stapler") and a magenta field with the
sprite drawn at the sheet's shared scale, bottom-centred, with room around it. Every sprite on one sheet is at the
same scale, so the model sees their real relative sizes.

Import: the returned image is resized to the sheet's original size (x and y separately, so a model that changed the
aspect ratio slightly still lines up), recognised by its label bands if --sheet is not given, then each slot's
magenta field is keyed and de-spilled (lossy sheets leave a magenta cast in the art). The redesign is then refitted
to the OLD sprite's silhouette: scaled to the old visible height (narrower only if it would leave the canvas), same bottom-centre, on the
old canvas. However large or small the model drew it, the sprite keeps its in-game size and footprint. Then
import_sprites.convert scales it to the game size and cleans the outline.
Character animation sheets are not packed here: their grid is the layout (send them one by one, see PROMPTS.md).
"""
import json, math, os, re, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import import_sprites as IS

ROOT = IS.ROOT
LAYOUT = os.path.join(ROOT, 'assets', 'sheets', 'layout.json')
SIZE = 1536             # square sheets: image models keep a square input square
TITLE = 64              # title band at the top of every sheet
LABEL = 30              # label band at the top of every slot
LINE = 4                # grid line width
MAG = (255, 0, 255)
INK = (24, 26, 30)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

# groups: (name, description for the prompt, [(category, key-pattern)...]) in sheet order
GROUPS = [
    ('weapons', 'office supplies used as weapons (held in the hand, drawn diagonally where long)', [('ui', r'^w_')]),
    ('pickups', 'small pickups, rewards and HUD items', [('ui', r'^(badge|beacon|cash|coffeepot|cup|dice|keycard|lanyard|medal|mug|padlock|postertube|stamp|stapler|stopwatch|thermos|tie|tube|ot_sign)$'), ('icons', r'.')]),
    ('food', 'burger joint menu items', [('ui', r'^i_')]),
    ('fx', 'hit effects and particles (comic-book impact art)', [('ui', r'^fx_')]),
    ('menu-text', 'title logo and stamped screen titles', [('ui', r'^(logo|fired|terminated)$')]),
    ('boss-gary-kane', 'boss portraits and action poses (two bosses)', [('ui', r'^(gary|kane)_')]),
    ('boss-linda-sterling', 'boss portraits and action poses (two bosses)', [('ui', r'^(linda|sterl)_')]),
    ('npc-cook', 'the burger joint cook, poses and big portrait', [('ui', r'^cook_')]),
    ('npc-staff', 'office NPCs: Stevie, the clerk, the IT guy, the player ID photo', [('ui', r'^(stv_|clerk_|it_|portrait$|severed$)')]),
    ('world-broken', 'props in their kicked / broken state and side-room doors', [('ui', r'^(chair_|cab_burst|cooler_wreck|door_)')]),
    ('props-desks', 'desks, cubicles and chairs (isometric 2:1)', [('props', r'^(cubicle_|desk_chair|chair|swivel|clerkdesk)')]),
    ('props-equipment', 'office machines (isometric 2:1)', [('props', r'^(copier|printer|fax|shredder|coffeemaker|cooler|wcooler|vending|rack|powerstrip|lamp|clock|conveyor)')]),
    ('props-storage', 'storage, boxes, mailroom (isometric 2:1)', [('props', r'^(cabinet|filer|binders|box|pigeonhole|mail|parcels|pallet|wirecart|tray)')]),
    ('props-decor', 'plants, paper, bins and small decor (isometric 2:1)', [('props', r'^(fern|plant|palm|corkboard|floormat|papers|paperstack|clipboard|bin|pillar|diner_bin|dinerset)')]),
    ('props-burgerjoint', 'the burger joint counter (isometric 2:1)', [('props', r'^burgerjoint$')]),
    ('carpets', 'seamless office carpet tiles, each must tile in both directions', [('carpets', r'.')]),
]


def font(n):
    try:
        return ImageFont.truetype(FONT, n)
    except OSError:
        return ImageFont.load_default()


def collect(S):
    used, groups = set(), []
    for name, desc, rules in GROUPS:
        items = []
        for cat, pat in rules:
            for k in sorted(S[cat]):
                if (cat, k) not in used and re.search(pat, k):
                    used.add((cat, k)); items.append((cat, k))
        if items:
            groups.append((name, desc, items))
    left = [(c, k) for c in ('ui', 'props', 'icons', 'carpets') for k in sorted(S[c]) if (c, k) not in used]
    for i in range(0, len(left), 12):
        groups.append(('misc-%d' % (i // 12 + 1), 'assorted art', left[i:i + 12]))
    return groups


def layout_sheet(n, imgs):
    cols = math.ceil(math.sqrt(n)); rows = math.ceil(n / cols)
    sw, sh = (SIZE - LINE) / cols, (SIZE - TITLE - LINE) / rows
    fw, fh = sw - LINE - 2 * 0.12 * sw, sh - LINE - LABEL - 2 * 0.1 * sh     # field minus breathing room
    mw, mh = max(i.width for i in imgs), max(i.height for i in imgs)
    k = min(fw / mw, fh / mh)
    k = math.floor(k) if k >= 2 else k                                     # integer where possible: crisp pixels
    return cols, rows, sw, sh, k


def make(out):
    S = IS.stores()
    os.makedirs(out, exist_ok=True)
    groups = collect(S)
    L = {'size': SIZE, 'sheets': []}
    prompts = [PROMPT_HEAD]
    for si, (name, desc, items) in enumerate(groups, 1):
        imgs = [IS.decode(S[c][k]['src']) for c, k in items]
        cols, rows, sw, sh, k = layout_sheet(len(items), imgs)
        sheet = Image.new('RGB', (SIZE, SIZE), INK); d = ImageDraw.Draw(sheet)
        d.text((16, 14), 'SHEET %02d  %s   keep grid, labels, magenta' % (si, name.upper()), font=font(30), fill=(235, 235, 235))
        slots = []
        for i, ((c, key), im) in enumerate(zip(items, imgs)):
            r, q = divmod(i, cols)
            x0, y0 = round(LINE + q * sw), round(TITLE + LINE + r * sh)
            x1, y1 = round(LINE + (q + 1) * sw) - LINE, round(TITLE + LINE + (r + 1) * sh) - LINE
            d.rectangle([x0, y0, x1 - 1, y0 + LABEL - 1], fill=(52, 56, 64))
            d.text((x0 + 8, y0 + 4), '%02d %s' % (i + 1, key), font=font(19), fill=(240, 240, 240))
            fy0 = y0 + LABEL
            d.rectangle([x0, fy0, x1 - 1, y1 - 1], fill=MAG)
            w, h = max(1, round(im.width * k)), max(1, round(im.height * k))
            a = im.copy(); a.putalpha(a.getchannel('A').point(lambda v: 255 if v >= 128 else 0))
            big = a.resize((w, h), Image.NEAREST if k == int(k) else Image.LANCZOS)
            if c == 'carpets':
                big = im.resize((w, h), Image.NEAREST).convert('RGBA')
            bx = round((x0 + x1) / 2 - w / 2); by = round(y1 - 0.1 * sh - h)
            sheet.paste(big, (bx, by), big)
            slots.append({'n': i + 1, 'cat': c, 'key': key, 'slot': [x0, fy0, x1, y1], 'box': [bx, by, bx + w, by + h]})
        fn = 'sheet_%02d_%s.png' % (si, name)
        sheet.save(os.path.join(out, fn))
        L['sheets'].append({'id': si, 'name': name, 'file': fn, 'scale': k, 'slots': slots})
        prompts.append(PROMPT_SHEET.format(id=si, name=name, file=fn, desc=desc, n=len(items),
                                           carpet=CARPET_NOTE if name == 'carpets' else ''))
    os.makedirs(os.path.dirname(LAYOUT), exist_ok=True)
    json.dump(L, open(LAYOUT, 'w'), indent=1)
    chars = sorted(S['characters'])
    prompts.append(PROMPT_CHARS.format(chars=', '.join(chars)))
    open(os.path.join(out, 'PROMPTS.md'), 'w').write('\n'.join(prompts))
    print('wrote %d sheets (%d sprites) to %s; layout in assets/sheets/layout.json'
          % (len(L['sheets']), sum(len(s['slots']) for s in L['sheets']), out))


def bands(a, sh):
    """grey image of just the dark label/title bands: what survives a redesign and identifies a sheet"""
    m = np.zeros(a.shape[:2], bool); m[:TITLE] = True
    for s in sh['slots']:
        x0, y0, x1, _ = s['slot']; m[y0 - LABEL:y0, x0:x1] = True
    return a.mean(2)[m]


def identify(img, L, S):
    best = None
    for sh in L['sheets']:
        ref = np.array(sheet_image(sh, S)).astype(float)
        got = np.array(img.resize((L['size'], L['size']), Image.LANCZOS).convert('RGB')).astype(float)
        e = np.abs(bands(ref, sh) - bands(got, sh)).mean()
        if best is None or e < best[0]:
            best = (e, sh)
    return best


_cache = {}


def sheet_image(sh, S):
    """the original sheet: re-made from the current stores (only the bands matter for recognition)"""
    if sh['id'] not in _cache:
        tmp = Image.new('RGB', (SIZE, SIZE), INK); d = ImageDraw.Draw(tmp)
        d.text((16, 14), 'SHEET %02d  %s   keep grid, labels, magenta' % (sh['id'], sh['name'].upper()), font=font(30), fill=(235, 235, 235))
        for s in sh['slots']:
            x0, y0, x1, y1 = s['slot']
            d.rectangle([x0, y0 - LABEL, x1 - 1, y0 - 1], fill=(52, 56, 64))
            d.text((x0 + 8, y0 - LABEL + 4), '%02d %s' % (s['n'], s['key']), font=font(19), fill=(240, 240, 240))
            d.rectangle([x0, y0, x1 - 1, y1 - 1], fill=MAG)
        _cache[sh['id']] = tmp
    return _cache[sh['id']]


def despill(a):
    """Lossy sheets (WebP/JPEG) leave a magenta cast in the art next to the keyed field: pull r and b back to g where
    both sit above it. Real pink/purple art is rare in this office and a cast is always r ~ b > g."""
    a = a.copy(); r, g, b = (a[..., i].astype(int) for i in range(3))
    lo = np.minimum(r, b); cast = (a[..., 3] > 0) & (lo - g > 18) & (np.abs(r - b) < 70)
    d = np.where(cast, lo - g, 0)
    a[..., 0] = np.clip(r - d, 0, 255); a[..., 2] = np.clip(b - d, 0, 255)
    return a


def fit_silhouette(keyed, m, orig):
    """Scale the redesign to the old sprite's visible height (narrower if it would not fit the width; same bottom-centre), on a canvas
    with the old sprite's proportions. However large the model drew it, the sprite keeps its in-game footprint.
    Returns (image at sheet resolution, old px per sheet px)."""
    oa = np.array(orig.convert('RGBA'))[..., 3] > 0
    oys, oxs = np.where(oa)
    ox0, ox1, oy0, oy1 = oxs.min(), oxs.max() + 1, oys.min(), oys.max() + 1
    ys, xs = np.where(m)
    nx0, nx1, ny0, ny1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    W, H = orig.size
    # height decides (props and people stand on the floor at a set height); width only if it would leave the canvas
    sc = min((oy1 - oy0) / (ny1 - ny0), W / (nx1 - nx0))                  # old px per sheet px
    cw, ch = max(1, round(W / sc)), max(1, round(H / sc))
    out = np.zeros((ch, cw, 4), np.uint8)
    dx = round((ox0 + ox1) / 2 / sc - (nx0 + nx1) / 2)                 # sheet px -> canvas px offset
    dy = round(oy1 / sc - ny1)
    src = keyed
    for y in range(max(0, ny0), ny1):
        ty = y + dy
        if 0 <= ty < ch:
            x0, x1 = max(nx0, -dx), min(nx1, cw - dx)
            if x1 > x0: out[ty, x0 + dx:x1 + dx] = src[y, x0:x1]
    return Image.fromarray(out, 'RGBA'), sc


def sharpen(im, percent=90, colors=48):
    """--sharpen: for painted redesigns that read soft at game size (Stevie in the Mailroom). A light unsharp mask on the
    colour (alpha untouched), then a flat palette of `colors` tones with no dither, so gradients become crisp steps
    without the pink halo a stronger sharpen leaves on edges."""
    a = np.array(im.convert('RGBA'))
    rgb = Image.fromarray(a[..., :3]).filter(ImageFilter.UnsharpMask(radius=1, percent=percent, threshold=1))
    q = rgb.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    return Image.fromarray(np.dstack([np.array(q), a[..., 3]]), 'RGBA')


def cut(img, sh, S, only, crisp=()):
    a = np.array(img.resize((SIZE, SIZE), Image.LANCZOS).convert('RGBA'))
    done = []
    for s in sh['slots']:
        if only and s['key'] not in only:
            continue
        x0, y0, x1, y1 = s['slot']
        field = a[y0 + 2:y1 - 2, x0 + 2:x1 - 2].copy(); ox, oy = x0 + 2, y0 + 2
        if s['cat'] == 'carpets':
            bx0, by0, bx1, by1 = s['box']
            crop = Image.fromarray(a[by0:by1, bx0:bx1], 'RGBA')
        else:
            keyed = IS.magenta_key(field)
            m = keyed[..., 3] > 0
            if not m.any():
                print('empty %-10s %-22s slot %02d: nothing left after the magenta key, skipped' % (s['cat'], s['key'], s['n'])); continue
            orig = IS.decode(S[s['cat']][s['key']]['src'])
            crop, sc = fit_silhouette(despill(keyed), m, orig)
            g = (s['box'][2] - s['box'][0]) / orig.size[0] * sc  # drawn size vs the old sprite at the sheet's scale
            if abs(g - 1) > 0.15:
                print('note  %-10s %-22s slot %02d: redesign drawn at %.0f%% of the old size, refitted to the old silhouette' % (s['cat'], s['key'], s['n'], 100 * g))
        if s['cat'] == 'carpets': orig = IS.decode(S[s['cat']][s['key']]['src'])
        res, note = IS.convert(crop, s['cat'], orig)
        if s['key'] in crisp:
            res = sharpen(res); note += ' (sharpened)'
        os.makedirs(os.path.join(IS.OVR, s['cat']), exist_ok=True)
        res.save(os.path.join(IS.OVR, s['cat'], s['key'] + '.png'))
        done.append(s['key'])
        print('ok    %-10s %-22s slot %02d -> %dx%d%s' % (s['cat'], s['key'], s['n'], res.width, res.height, note))
    return done


def do_import(args):
    sheet_id, only, files, crisp = None, set(), [], set()
    it = iter(args)
    for a in it:
        if a == '--sheet':
            sheet_id = int(next(it))
        elif a == '--only':
            only = set(next(it).split(','))
        elif a == '--sharpen':
            crisp = set(next(it).split(','))
        else:
            files.append(a)
    L = json.load(open(LAYOUT)); S = IS.stores()
    for f in files:
        img = Image.open(f).convert('RGBA')
        m = re.search(r'sheet_(\d+)', os.path.basename(f))
        sid = sheet_id or (int(m.group(1)) if m else None)
        if sid:
            sh = next(s for s in L['sheets'] if s['id'] == sid); why = 'given'
        else:
            e, sh = identify(img, L, S); why = 'recognised by its labels (difference %.0f)' % e
        print('%s: sheet %02d %s, %s' % (os.path.basename(f), sh['id'], sh['name'], why))
        cut(img, sh, S, only, crisp)
    IS.build_js()


PROMPT_HEAD = """# Redesigning the sprite sheets with Gemini

One sheet = one request. Attach the sheet, paste its prompt, and send me the image that comes back. File names don't
matter: I recognise each sheet by its labels. Attach a style reference (a screenshot of the game, or a sheet you
already redesigned) to every request so the whole set stays in one style.

Rules that apply to every sheet:
- keep the grid, the dark label bands and the text in them exactly as they are
- keep the magenta #FF00FF background inside every slot; no shadows, floor or glow on the magenta
- one object per slot, roughly the same size and position as now (standing on the same spot, bottom-centre)
- same object, same viewing angle; facing the same way
- no text inside the slots unless the original has it (logo, stamps)
"""

PROMPT_SHEET = """
## Sheet {id:02d}: {name}  (`{file}`, {n} slots)

> Redesign every object on this sheet: {desc}. Bland, slightly worn 1990s corporate office, clean 16-bit pixel-art
> look with a dark outline, muted colours, top-left light. Keep the sheet layout exactly: same grid, same dark label
> bands and their text, the magenta #FF00FF background in every slot, one object per slot at the same size and
> position, same viewing angle. Do not add shadows or anything on the magenta.{carpet}
"""

CARPET_NOTE = """ Each tile fills its whole box edge to edge and must repeat seamlessly left-right and top-bottom."""

PROMPT_CHARS = """
## Characters (one at a time, not packed)

Animated sheets: {chars}. Use `characters/<name>@Nx_magenta.png` from the sprite export, one per request.

> Redesign this character sprite sheet. Keep the exact grid: same number of rows and frames per row, every frame in
> its own cell, the character's feet on the same bottom line, centred in the cell, facing right. Same poses in the
> same order, only the look changes. Magenta #FF00FF background, no shadow. Player: empty hands, the game draws
> the weapon in the hand.

Check the frame count before you send it back; a sheet with a missing or extra frame can't be cut correctly.
"""

if __name__ == '__main__':
    if len(sys.argv) > 2 and sys.argv[1] == 'make':
        make(sys.argv[2])
    elif len(sys.argv) > 2 and sys.argv[1] == 'import':
        do_import(sys.argv[2:])
    else:
        print(__doc__)
