# Render contract: 16-bit SNES look

The Lead Graphics brief asks for a Three.js renderer with an orthographic iso camera. This game draws with the HTML5 Canvas 2D API, and the decision (v24) was to keep that engine and hold it to the same contract. This file maps each clause to where it is met, and what changed in the v24 audit.

| Contract clause | Three.js wording | How the Canvas renderer meets it | Where |
|---|---|---|---|
| No antialiasing, crisp pixels | `antialias: false`, `NearestFilter`, no mipmaps | `imageSmoothingEnabled = false` every frame; `image-rendering: pixelated; crisp-edges` on `#game` (added in v24) and on all `img` | `src/render.js` `R.draw`, `index.html` |
| True 2:1 isometric | Ortho camera, yaw 45°, pitch −26.565° | The projection is exact by construction: `sx = (x − y)·32`, `sy = (x + y)·16`, so one tile is a 64×32 diamond | `src/iso.js`, `src/render.js` |
| Whole-pixel camera | `Math.round` on pan | Camera translation snapped to device pixels; on HiDPI the zoom snaps to whole device pixels per art pixel | `src/render.js` `R.draw`, `R.resize` |
| Magenta keying with bleed | `#FF00FF` → alpha 0, bleed RGB | Magenta key + despill (edge pixels leaning magenta → outline ink) in all builders | `tools/build_ui.py` `keyed()`, `tools/build_it.py` `cut()`, `tools/artfx.py` |
| Bottom-centre pivot | `pivot [0.5, 0]` | Character atlases store feet at the bottom-centre of each cell; props are drawn from their front footprint corner with a measured anchor | `src/render.js` `spr()`, `tools/build_tiles.py` prop data |
| Contact shadows | dark oval, `depthWrite false`, `renderOrder 1` | Every actor gets a ground oval before its sprite; every obstacle gets a soft footprint shadow, drawn before the depth-sorted pass | `shadow()`, `drawObstacleShadows()` |
| Decals never Z-fight | `y = 0.01`, `renderOrder` | Draw order is the layer order: ground canvas → baked decals → hazards/telegraphs → shadows → depth-sorted actors and props → FX → overlays | `R.draw` |
| Sprite strips by frame index | `offset.x = frame/n` | `spr(key, anim, frame)` slices cells by row and frame index on a shared baseline; Stevie's poses share one anchor | `src/render.js`, `tools/build_ui.py` `stevie()` |
| Footprint collision + depth | tile AABBs, Y-sort | Every obstacle is an AABB footprint used by collision, reachability and depth keys; the booth's counter slices sort in front of Stevie, the grill behind | `src/world.js`, `R.obstacleKey`, `DD.decor.segments` |
| Flat cel colour | `MeshBasicMaterial`, `alphaTest 0.5` | Sprites are drawn unlit; alpha is hardened to 0/255 at build time (threshold 110–120) | builders |
| Overtime tint | global `#ff9e9e` pulse | Multiply pass pulsing `#ff9e9e` ↔ `#ffc6c6` plus a red vignette (colour aligned in v24) | `R.draw` overlay |
| Pixel HUD in the corporate palette | `#D8D0C0 #507878 #283850 #A02828 #D89028 #38A850` | DOM overlay; CSS variables `--beige --tealg --navy --crimson --amber --phos` are exactly these | `index.html` `:root` |

## Not carried over

- **A WebGL scene graph, materials and `renderOrder`.** Canvas 2D draws in painter's order, so the layer list above is the render order.
- **Real 3D lighting.** Not needed for a pre-rendered sprite game; it would be the main reason to port later.

## Checks

`node tools/qa/run.js` runs the regression suite. `ysort` covers depth order against every fixture, `layout` covers footprints and lanes, and `floors` covers scale.
