"""artfx.py: shared finishing passes so sprites from different sheets read as one art style.

The game mixes three sources: the office sheet (chunky ~2 px art pixels, flat tones, dark outline), the UI sheets and
the Burger Joint / Stevie art (generated at a finer pixel density, softer gradients), and procedural canvas drawing.
These passes pull the sprite art onto one grid and one finish:

  clean_edge(im)            light / background-tinted pixels on the silhouette edge become the outline colour
                            (removes the white fringe a cut-out leaves on dark carpet)
  pixelate(im, chunk)       box-downsample by `chunk`, hard alpha, nearest-neighbour back up: every art pixel becomes a
                            chunk x chunk block, matching the office sheet's pixel density in world pixels
  flatten(im, colors)       adaptive palette with no dither: soft gradients become 2-4 flat tones per material
  unify(im, chunk, colors)  all three, in the order that keeps edges crisp

Used by tools/build_tiles.py (edge only: the office sheet is the reference look) and tools/build_ui.py.
"""
import numpy as np
from PIL import Image
from scipy import ndimage

OUTLINE = (17, 27, 36)   # #111b24, the outline / ink colour used across the game and the UI


def clean_edge(im, lift=28):
    a = np.array(im.convert('RGBA')).astype(int)
    m = a[:, :, 3] > 0
    edge = m & ~ndimage.binary_erosion(m)
    lum = a[:, :, :3].sum(2) / 3.0
    inner = m & ~edge
    # median brightness of the art just inside each edge pixel (3x3 neighbourhood, inner pixels only)
    s = ndimage.uniform_filter(np.where(inner, lum, 0), 5) / np.maximum(ndimage.uniform_filter(inner.astype(float), 5), 1e-3)
    light = edge & (lum > s + lift)
    a[light, :3] = OUTLINE
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def pixelate(im, chunk):
    if chunk <= 1:
        return im
    w, h = im.size
    W, H = max(1, round(w / chunk)), max(1, round(h / chunk))
    pm = np.array(im.convert('RGBA')).astype(float); pm[:, :, :3] *= pm[:, :, 3:4] / 255.0
    r = np.array(Image.fromarray(pm.astype(np.uint8), 'RGBA').resize((W, H), Image.BOX)).astype(float)
    al = r[:, :, 3:4]; rgb = np.where(al > 0, r[:, :, :3] * 255.0 / np.maximum(al, 1), 0)
    small = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), np.where(al[:, :, 0] >= 120, 255, 0)]).astype(np.uint8), 'RGBA')
    return small.resize((W * chunk, H * chunk), Image.NEAREST)


def flatten(im, colors):
    if not colors:
        return im
    a = np.array(im.convert('RGBA')); alpha = a[:, :, 3]
    rgb = Image.fromarray(a[:, :, :3], 'RGB')
    q = rgb.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
    return Image.fromarray(np.dstack([np.array(q), alpha]).astype(np.uint8), 'RGBA')


def unify(im, chunk=1, colors=0):
    im = pixelate(im, chunk)
    im = flatten(im, colors)
    return clean_edge(im)
