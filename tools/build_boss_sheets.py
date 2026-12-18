"""build_boss_sheets.py: sheets 08-11 (Ms. Tally, Judge Harlan, Mr. Ottis, Mr. Daedalus) -> src/bossart2.js

    python3 tools/build_boss_sheets.py [--debug DIR]

In:  assets/sheets/boss-{tally,harlan,ottis,daedalus}-sheet-{08..11}.jpg   1024x1024, 4x4 labelled cells on #FF00FF
Out: src/bossart2.js   DD.bossArt[id] = { scale, slots, frames: { name: {src,w,h,ax,ay} }, portrait }
Frame names are the sheet's labels without the number ('phase1_idle_stand', 'phase2_rage_stance', ...); the cell labelled
*_down_fall / *_defeat is also stored as 'down_fall' / 'defeat' (the corpse art), and *_rage_portrait is the card portrait.
Same keying / outline / anchor method as tools/build_boss_linda.py; one scale for every sheet so the bosses stand the same size.
  anchor: standing and floating frames = between the feet (lowest rows of the main figure); lying frames = under the hips.
"""
import argparse, base64, io, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
OUT = os.path.join(ROOT, 'src', 'bossart2.js')
INK = (40, 30, 44)
K = 0.66
SHEETS = {
    'tally': ('boss-tally-sheet-08.jpg', ['idle_stand', 'ladder_windup', 'ladder_push', 'tape_windup', 'tape_whip', 'balance_raise', 'balance_slam', 'exposed_recover',
              'rage_stance', 'stamp_windup', 'stamp_slam', 'double_ladder', 'hit_stagger', 'down_fall', 'defeat', 'rage_portrait'], [1] * 8 + [2] * 8),
    'harlan': ('boss-harlan-sheet-09.jpg', ['idle_stand', 'statement_windup', 'statement_throw', 'crossexam_point', 'gavel_raise', 'gavel_slam', 'objection', 'recover_breath',
              'rage_stance', 'verdict_windup', 'verdict_beam', 'summon_snap', 'hit_stagger', 'down_fall', 'defeat', 'rage_portrait'], [1] * 8 + [2] * 8),
    'ottis': ('boss-ottis-sheet-10.jpg', ['idle_stand', 'wrench_windup', 'wrench_swing', 'valve_stomp_windup', 'valve_stomp', 'charge_windup', 'charge_run', 'stunned',
              'rage_stance', 'vent_windup', 'vent_burst', 'wrench_slam', 'hit_stagger', 'down_fall', 'defeat', 'rage_portrait'], [1] * 8 + [2] * 8),
    'daedalus': ('boss-daedalus-sheet-11.jpg', ['idle_stand', 'report_windup', 'report_throw', 'cease_point', 'hit_stagger', 'idle_stand', 'server_cast', 'vent_point',
              'hit_stagger', 'transition_rise', 'rage_stance', 'pulse_windup', 'pulse_burst', 'parachute_shield', 'defeat', 'rage_portrait'], [1] * 5 + [2] * 5 + [3] * 6),
}
LYING = {'down_fall', 'defeat'}


CELLS = [(i * 256 + 2, i * 256 + 254) for i in range(4)]   # the sheets are exactly 4x4 cells of 256 px; 2 px off the grid lines
LABEL = 34                                                   # px at the top of a cell taken by its text label


def cell(a, rows, cols, i, portrait=False):
    (y0, y1), (x0, x1) = rows[i // 4], cols[i % 4]
    t = a[y0:y1, x0:x1].copy(); r, g, b = t[..., 0], t[..., 1], t[..., 2]
    bg = ((r - g) > 90) & ((b - g) > 90) & (np.abs(r - b) < 90)
    plum = (g < 80) & (r - g > 35) & (b - g > 25)
    bg = ndimage.binary_propagation(bg, mask=bg | plum)
    fg = ~bg
    fg[:LABEL, :] = False
    lab, n = ndimage.label(fg, structure=np.ones((3, 3)))
    keep = np.zeros_like(fg); H, W = fg.shape
    for k in range(1, n + 1):
        m = lab == k; ys, xs = np.nonzero(m)
        if portrait: keep |= m; continue
        touch = ys.min() <= 1 or xs.min() <= 1 or ys.max() >= H - 2 or xs.max() >= W - 2
        if len(ys) < 12 or (touch and len(ys) < 1500): continue   # grid-line bits go; a big figure that touches the edge stays
        keep |= m
    edge = keep & ~ndimage.binary_erosion(keep)
    t[edge & (r > g + 30) & (b > g + 30)] = INK
    return np.dstack([t, keep * 255]).astype(np.uint8)


def scale(t, k):
    h, w = t.shape[:2]; W, H = max(1, round(w * k)), max(1, round(h * k))
    a = t[..., 3:4].astype(np.float32) / 255; pm = np.dstack([t[..., :3] * a, a * 255]).astype(np.float32)
    ch = [np.asarray(Image.fromarray(pm[..., i]).resize((W, H), Image.LANCZOS)) for i in range(4)]
    al = np.clip(ch[3], 0, 255); rgb = np.dstack(ch[:3]) / np.maximum(al[..., None] / 255, 1e-3)
    return np.dstack([np.clip(rgb, 0, 255), np.where(al > 110, 255, 0)]).astype(np.uint8)


def feet(t, lying):
    al = t[..., 3] > 0; lab, n = ndimage.label(al, structure=np.ones((3, 3)))
    body = lab == (np.argmax(ndimage.sum(al, lab, range(1, n + 1))) + 1)
    ys, xs = np.nonzero(body); lo = ys.max()
    if lying:
        sel = ys > ys.min() + (lo - ys.min()) * 0.5; return float(xs[sel].mean()), float(lo - 3)
    sel = ys >= lo - 6; return float(xs[sel].mean()), float(lo)


def png(t):
    b = io.BytesIO(); Image.fromarray(t, 'RGBA').quantize(256, method=Image.FASTOCTREE, dither=Image.NONE).save(b, 'PNG', optimize=True); return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--debug'); A = ap.parse_args()
    out, dbg = {}, {}
    for bid, (fn, names, phases) in SHEETS.items():
        a = np.asarray(Image.open(os.path.join(ROOT, 'assets', 'sheets', fn)).convert('RGB')).astype(int)
        cols = rows = CELLS
        slots, frames, por, dl = {}, {}, None, []
        for i, n in enumerate(names):
            full = 'phase%d_%s' % (phases[i], n); slots['%02d %s' % (i + 1, full)] = full
            t = cell(a, rows, cols, i, n == 'rage_portrait')
            if n == 'rage_portrait':
                ys, xs = np.nonzero(t[..., 3]); por = t[ys.min():ys.max() + 1, xs.min():xs.max() + 1]; continue
            ax, ay = feet(t, n in LYING); s = scale(t, K)
            ys, xs = np.nonzero(s[..., 3]); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
            s = s[y0:y1, x0:x1]; sax, say = ax * K - x0, ay * K - y0
            f = {'src': png(s), 'w': int(s.shape[1]), 'h': int(s.shape[0]), 'ax': int(round(sax)), 'ay': int(round(say))}
            frames[full] = f
            if n in LYING: frames[n] = f
            dl.append((full, s, sax, say))
        out[bid] = {'scale': K, 'slots': slots, 'frames': frames, 'portrait': png(por)}; dbg[bid] = dl
        print(bid, 'frames', len(frames), 'tallest', max(f['h'] for f in frames.values()))
    with open(OUT, 'w') as o:
        o.write('/* bossart2.js: Ms. Tally, Judge Harlan, Mr. Ottis, Mr. Daedalus (sheets 08-11), generated by tools/build_boss_sheets.py. Do not edit by hand. */\n'
                '(function () {\n  const DD = (window.DD = window.DD || {}); DD.bossArt = DD.bossArt || {};\n')
        for bid, art in out.items(): o.write('  DD.bossArt.%s = %s;\n' % (bid, json.dumps(art)))
        o.write('})();\n')
    print('bytes', os.path.getsize(OUT) // 1024, 'KB')
    if A.debug:
        os.makedirs(A.debug, exist_ok=True)
        for bid, dl in dbg.items():
            W = Image.new('RGBA', (8 * 130, 2 * 135), (70, 90, 70, 255)); D = ImageDraw.Draw(W)
            for i, (name, s, ax, ay) in enumerate(dl):
                ox, oy = (i % 8) * 130 + 65, (i // 8) * 135 + 115
                W.alpha_composite(Image.fromarray(s, 'RGBA'), (int(ox - round(ax)), int(oy - round(ay))))
                D.line([(ox - 4, oy), (ox + 4, oy)], fill=(255, 255, 0, 255)); D.text((ox - 60, oy + 8), name[:20], fill=(255, 255, 255, 255))
            W.resize((W.width * 2, W.height * 2), Image.NEAREST).save(os.path.join(A.debug, bid + '_frames.png'))


if __name__ == '__main__':
    main()
