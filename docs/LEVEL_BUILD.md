# Building a painted level from a plate

1. Upscale the Gemini plate 2x (Lanczos + light unsharp) to `assets/sets/NAME-mockup.webp`. The world tile stays 64x32 plate px; set `"view": [1344,756]` in props.json so the camera scrolls over the big plate. `"lossy": 86` keeps the script small.
2. `NAME-props.json`: `origin` (plate px of tile 0,0), `plan` (see below), `doors`, `props`.
3. `python3 tools/level_build/autoprops.py NAME` then `adopt.py NAME` turns non-floor objects into sprite props with footprints.
4. `plan` is the automatic walk plan (`tools/level_build/floorplan.py`): wall-top band colour -> blocked cells, flood from `seeds`.
   Keys: `seeds`, `wallh`, `dil`, `step`, `open` (force-free rects, e.g. door/arch gaps; they also override `visonly`), `shut` (force-blocked), `visonly` + `floor_pts` (only visible floor counts, for tall shelving).
5. `python3 tools/build_set.py NAME` writes `src/sets/NAME.js`; add the script tag to `index.html` and a floor def to `src/data.js` (exits may use absolute `{x,y,door,art}` spots).
6. Check: `node tools/level_build/walk.js FLOOR out.json 0.3` (spawn / boss / exit reachable, `boss3` clear), `walkshow.py` for a green/red/yellow map, `probe.js FLOOR x0,y0,x1,y1` to list what blocks a spot.

Status: floor 5 (accounts) is built. legal, boiler and suite plates are in `assets/sets/*-mockup.webp` but not built yet: their origin, wall height, seeds and doors still have to be found.
