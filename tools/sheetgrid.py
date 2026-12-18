"""sheetgrid.py: find the cell rectangles of a labelled sprite sheet from its pixels.

    from sheetgrid import grid
    cols, rows = grid(rgb_array, ncols, nrows)      # [(x0, x1), ...], [(y0, y1), ...]  (x1/y1 exclusive)

    python3 tools/sheetgrid.py SHEET NCOLS NROWS     # prints the rectangles

The sheets are #FF00FF cells divided by thin dark grid lines, often under a title bar and with a label strip at the top
of each cell. Raw image width/height divided by the cell count is wrong for those, so:
  1. the grid area is the rows/columns where bright magenta covers more than 30% of the line (the title bar is not);
  2. each boundary between two cells is searched for within a window around where an even split would put it: the
     separator is the run of lines with the least magenta there (a grid line, or a grid line plus a label strip);
  3. a cell is the span between two separators.
"""
import sys
import numpy as np
from PIL import Image


def magenta(a):
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    return ((r - g) > 90) & ((b - g) > 90) & (r > 160)


def _axis(frac, n, win, lum=None):
    """frac: magenta fraction per line (lum: mean brightness per line). Returns n spans [(lo, hi)) between separators.
    A separator is the run with the least magenta near each even-split boundary; where the grid line is itself a
    darker magenta (no dip in the magenta fraction), the darkest narrow run there instead."""
    inside = np.nonzero(frac > 0.3)[0]; lo, hi = int(inside.min()), int(inside.max()) + 1
    step = (hi - lo) / n; spans = []; start = lo
    for k in range(1, n):
        c = int(round(lo + k * step)); w0, w1 = max(lo, c - win), min(hi, c + win + 1)
        seg = frac[w0:w1]; m = int(np.argmin(seg)) + w0; thr = frac[m] + 0.12
        if lum is not None and frac[m] > 0.6 * np.median(frac[lo:hi]):    # no real dip: a magenta-on-magenta line
            ls = lum[w0:w1]; m = int(np.argmin(ls)) + w0
            a = m
            while a - 1 >= w0 and lum[a - 1] < lum[m] + 6: a -= 1
            b = m
            while b + 1 < w1 and lum[b + 1] < lum[m] + 6: b += 1
            spans.append((start, a)); start = b + 1; continue
        a = m
        while a - 1 >= w0 and frac[a - 1] < thr: a -= 1
        b = m
        while b + 1 < w1 and frac[b + 1] < thr: b += 1
        spans.append((start, a)); start = b + 1
    spans.append((start, hi))
    return spans


def grid(a, ncols, nrows):
    mg = magenta(a)
    rf = mg.mean(1); inside = np.nonzero(rf > 0.3)[0]
    body = mg[inside.min():inside.max() + 1]
    L = a.astype(float).mean(2)
    cols = _axis(body.mean(0), ncols, int(a.shape[1] / ncols * 0.18), L[inside.min():inside.max() + 1].mean(0))
    x0, x1 = cols[0][0], cols[-1][1]
    sub = mg[:, x0:x1].mean(1)
    rows = _axis(sub, nrows, int(a.shape[0] / nrows * 0.18))
    return cols, rows


if __name__ == '__main__':
    a = np.asarray(Image.open(sys.argv[1]).convert('RGB'))
    c, r = grid(a, int(sys.argv[2]), int(sys.argv[3]))
    print('COLS', c); print('ROWS', r)
