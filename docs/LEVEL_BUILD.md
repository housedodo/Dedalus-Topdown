# Building a painted level from a plate

1. Upscale the Gemini plate 2x (Lanczos + light unsharp) to `assets/sets/NAME-mockup.webp`. The world tile stays 64x32 plate px; set `"view": [1344,756]` in props.json so the camera scrolls over the big plate. `"lossy": 86` keeps the script small.
2. `NAME-props.json`: `origin` (plate px of tile 0,0), `plan` (see below), `doors`, `props`.
3. `python3 tools/level_build/autoprops.py NAME` then `adopt.py NAME` turns non-floor objects into sprite props with footprints.
4. `plan` is the automatic walk plan (`tools/level_build/floorplan.py`): wall-top band colour -> blocked cells, flood from `seeds`.
   Keys: `seeds`, `wallh`, `dil`, `step`, `open` (force-free rects, e.g. door/arch gaps; they also override `visonly`), `shut` (force-blocked), `visonly` + `floor_pts` (only visible floor counts, for tall shelving).
5. `python3 tools/build_set.py NAME` writes `src/sets/NAME.js`; add the script tag to `index.html` and a floor def to `src/data.js` (exits may use absolute `{x,y,door,art}` spots).
6. Check: `node tools/level_build/walk.js FLOOR out.json 0.3` (spawn / boss / exit reachable, `boss3` clear), `walkshow.py` for a green/red/yellow map, `probe.js FLOOR x0,y0,x1,y1` to list what blocks a spot.

## Two ways to get the walk plan

- **Wall-top detection** (`plan` with `seeds`, `band`, ...): used for floor 5 (accounts). It needs one clean wall-top colour band and a quiet floor.
  Noisy plates (grey concrete, glass, dark void) leak, so they use:
- **Hand-picked rects** (`plan.mode = 'rects'`, tile rects in top-level `walk`, doorways in `plan.open`, extra walls in `plan.shut`): floors 6-8. Read the rects off a grid overlay:
  `python3 tools/level_build/ov.py NAME out.png --crop x0,y0,x1,y1 --k 1 --step 1 --label 4 --walk` (labels are tile x,y), or convert picture points with `tp.py NAME x,y ...`.
  `origin.py NAME` suggests an origin; keep every painted floor tile at x,y >= 2 (suite uses `[1346,-130]`).
  Furniture is listed as footprint-only blocks in `NAME-items.txt` (`id ox oy Fx Fy Lx Rx Ty`, read off a crop) and loaded with `addprops.py`; the art stays in the plate.

Checks: `walk.js` (real collision, reach), `clear.py WALK.json x y R` (nearest clear square for a boss/spawn), `walkshow.py` (green reachable, yellow cut off).

Status: floors 5-8 (accounts, legal, boiler, suite) are built. Wall and prop positions are read by eye (about 0.3-0.5 tile); glass partitions are only modelled where listed in `plan.shut`.
