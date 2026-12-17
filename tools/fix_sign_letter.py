#!/usr/bin/env python3
"""fix_sign_letter.py: repaint one letter of a painted sign on a set-piece mockup (the breakroom's "SURGER JOINT" -> "BURGER").

    python3 tools/fix_sign_letter.py SRC DST X0 Y0 W H FONT.ttf [LETTER]

The sign runs along wall a, so its letters are upright and sheared down-right by 1/2 (y' = y + x/2). X0, Y0 are the
plate px of the old letter's cap box top-left (unsheared), W x H its width and cap height. The old letter is filled with
the sign colour sampled just left of it, row by row along the shear; the new one is rendered 8x in FONT, sheared and
downsampled, with the sign's own dark drop shadow, orange edge and cream fill. Breakroom: 553.5 51 15 23 DejaVuSans-Bold.
"""
import sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
src, dst = sys.argv[1], sys.argv[2]
X0, Y0 = float(sys.argv[3]), float(sys.argv[4])    # top-left of S cap box (unsheared origin)
W, H = float(sys.argv[5]), float(sys.argv[6])      # letter width, cap height
im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(float)
def P(u, v): return X0 + u, Y0 + v + 0.5 * u
# 1) erase S: fill parallelogram u∈[-1,W+1], v∈[-2,H+3] with red sampled per v at u=-2.5
out = a.copy()
for v10 in range(-25, int((H + 4) * 10)):
    v = v10 / 10
    sx, sy = P(-2.5, v); ref = a[int(round(sy)), int(round(sx))]
    sx2, sy2 = P(-3.5, v); ref = (ref + a[int(round(sy2)), int(round(sx2))]) / 2
    for u10 in range(-10, int((W + 1.5) * 10)):
        x, y = P(u10 / 10, v); out[int(round(y)), int(round(x))] = ref
# 2) render B at 8x, unsheared, then shear and downsample
S = 8; pad = 4
font = ImageFont.truetype(sys.argv[7], 400)
g = Image.new('L', (600, 600), 0); ImageDraw.Draw(g).text((50, 0), sys.argv[8] if len(sys.argv) > 8 else 'B', font=font, fill=255)
bb = g.getbbox(); g = g.crop(bb)
gw, gh = int((W - 2) * S), int((H - 2) * S)
g = g.resize((gw, gh), Image.LANCZOS)
cw, ch = int((W + 2 * pad) * S), int((H + 2 * pad) * S)
def layer(img, dx, dy):
    c = Image.new('L', (cw, ch), 0); c.paste(img, (int((pad + 1 + dx) * S), int((pad + 1 + dy) * S))); return c
fill = layer(g, 0, 0)
outline = fill.filter(ImageFilter.MaxFilter(13))  # ~0.8 px edge at 1x
shadow = layer(g, 1.2, 1.0).filter(ImageFilter.MaxFilter(13))
def shear(m):  # y' = y + 0.5x, then downsample by S
    m = m.transform((cw, ch + cw // 2), Image.AFFINE, (1, 0, 0, -0.5, 1, 0), Image.BICUBIC)
    return np.asarray(m.resize((cw // S, (ch + cw // 2) // S), Image.LANCZOS)).astype(float) / 255
F, O, Sh = shear(fill), shear(outline), shear(shadow)
cream = np.array([255, 210, 152]); edge = np.array([196, 112, 52]); dark = np.array([96, 42, 34])
ox, oy = int(round(X0 - pad)), int(round(Y0 - pad))
for j in range(F.shape[0]):
    for i in range(F.shape[1]):
        y, x = oy + j, ox + i
        if not (0 <= y < out.shape[0] and 0 <= x < out.shape[1]): continue
        c = out[y, x]
        c = c * (1 - Sh[j, i] * .85) + dark * Sh[j, i] * .85
        c = c * (1 - O[j, i]) + edge * O[j, i]
        c = c * (1 - F[j, i]) + cream * F[j, i]
        out[y, x] = c
Image.fromarray(out.clip(0, 255).astype('uint8')).save(dst)
