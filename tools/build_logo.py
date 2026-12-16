#!/usr/bin/env python3
"""build_logo.py: draws the title logo word "DEADALUS" in the style of the original logo art.

Chrome-over-red letter faces with a light rim, a dark slate extrusion to the lower right and a 2 px ink outline, set
over the original "OVERTIME" ribbon (taken from the base logo in src/uiart.js). The result is written as a ui override,
assets/overrides/ui/logo.png (same 536x180 canvas as the base logo), and src/overrides.js is rebuilt.

    python3 tools/build_logo.py [WORD]
"""
import base64, io, os, re, subprocess, sys
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'overrides', 'ui', 'logo.png')
W, H = 536, 180            # logo canvas (base art size)
TOP = 114                  # rows above this hold the word; the ribbon starts below
GH, GW, S, C = 92, 50, 18, 13   # glyph height, width, stroke, corner chamfer
GAP, EXT = 9, 6           # letter gap, extrusion depth
INK = (17, 27, 36)


def chamfer(m, corners, c=C):
    h, w = m.shape; y, x = np.mgrid[0:h, 0:w]
    if 'tl' in corners: m &= ~(x + y < c)
    if 'tr' in corners: m &= ~((w - 1 - x) + y < c)
    if 'bl' in corners: m &= ~(x + (h - 1 - y) < c)
    if 'br' in corners: m &= ~((w - 1 - x) + (h - 1 - y) < c)
    return m


def glyph(ch):
    m = np.ones((GH, GW), bool); mid0, mid1 = GH // 2 - S // 2, GH // 2 + S // 2
    cut = lambda x0, y0, x1, y1: m.__setitem__((slice(y0, y1), slice(x0, x1)), False)
    if ch == 'D':
        cut(S, S, GW - S, GH - S); m = chamfer(m, ('tr', 'br'), C + 4)
    elif ch == 'E':
        cut(S, S, GW, mid0); cut(S, mid1, GW, GH - S); cut(GW - 10, mid0, GW, mid1)
    elif ch == 'A':
        cut(S, S, GW - S, mid0); cut(S, mid1, GW - S, GH); m = chamfer(m, ('tl', 'tr'), C + 4)
    elif ch == 'L':
        cut(S, 0, GW, GH - S)
    elif ch == 'U':
        cut(S, 0, GW - S, GH - S); m = chamfer(m, ('bl', 'br'), C + 4)
    elif ch == 'S':
        cut(S, S, GW, mid0); cut(0, mid1, GW - S, GH - S); m = chamfer(m, ('tl', 'br'), C + 4)
        m = chamfer(m, ('tr', 'bl'), C - 4)
    else:
        raise SystemExit('no glyph for %r' % ch)
    return m


def shift(m, dx, dy):
    o = np.zeros_like(m); h, w = m.shape
    o[dy:, dx:] = m[:h - dy, :w - dx]; return o


def grow(m, r):
    o = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            o |= np.roll(np.roll(m, dy, 0), dx, 1)
    return o


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def base_logo():
    s = open(os.path.join(ROOT, 'src', 'uiart.js')).read()
    b = re.search(r"logo: 'data:image/png;base64,([^']+)'", s).group(1)
    return Image.open(io.BytesIO(base64.b64decode(b))).convert('RGBA')


def main():
    word = (sys.argv[1] if len(sys.argv) > 1 else 'DEADALUS').upper()
    tw = len(word) * GW + (len(word) - 1) * GAP
    x0 = (W - tw - EXT) // 2; y0 = (TOP - GH - EXT) // 2
    face = np.zeros((H, W), bool)
    for i, ch in enumerate(word):
        x = x0 + i * (GW + GAP); face[y0:y0 + GH, x:x + GW] |= glyph(ch)
    body = face.copy()
    for k in range(1, EXT + 1):
        body |= shift(face, k, k)
    side = body & ~face
    ink = grow(body, 2) & ~body
    rim = face & ~(~grow(~face, 2))        # 2 px band inside the face edge
    top = face & ~shift(face, 0, 1)         # top edge row of each stroke
    horizon = y0 + int(GH * 0.52)

    out = np.array(base_logo()); out[:TOP] = 0
    for y in range(TOP):
        if y < horizon:
            t = min(1, max(0, (y - y0) / max(1, horizon - y0)))
            fc = lerp((44, 60, 78), (176, 190, 202), t ** 1.4); rc = lerp((120, 140, 158), (226, 232, 238), t)
        else:
            t = min(1, max(0, (y - horizon) / max(1, y0 + GH - horizon)))
            fc = lerp((74, 26, 36), (200, 70, 64), t ** 0.8); rc = lerp((170, 80, 86), (232, 140, 134), t)
        sc = lerp((58, 72, 92), (26, 34, 48), min(1, max(0, (y - y0) / (GH + EXT))))
        row = out[y]
        row[side[y]] = sc + (255,)
        row[face[y]] = fc + (255,)
        row[rim[y]] = rc + (255,)
        row[top[y]] = (236, 240, 244, 255)
        row[ink[y]] = INK + (255,)
    # darker band right at the horizon, like the base art's chrome/red seam
    seam = face[horizon] & ~rim[horizon]; out[horizon][seam] = (40, 34, 50, 255)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    Image.fromarray(out, 'RGBA').save(OUT)
    print('wrote', os.path.relpath(OUT, ROOT), word)
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'import_sprites.py')], check=True)   # no args: rebuild overrides.js


if __name__ == '__main__':
    main()
