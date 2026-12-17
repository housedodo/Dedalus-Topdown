# Art pipeline: Gemini (Nano Banana) → game

These are rules for generating art so it can be dropped into the game exactly, with no guessing on my side.
The short version: one clean asset on a flat background, true 2:1 isometric, at a known pixel scale, as PNG.

## 1. What to ask Gemini for

Paste this, then fill in the `[...]` parts. Attach one in-game screenshot and one existing sprite as style references.

```
Pixel-art game asset for an isometric office roguelike. Match the attached screenshot's style exactly:
16-bit SNES-era pixel art, muted corporate palette (navy carpet, cream walls, grey-blue steel),
1-pixel dark outline (#111b24) on the outer silhouette only, light from the top-left,
flat cel shading with 2–3 tones per material, no gradients, no blur, no glow (except neon signs).

Subject: [e.g. "a fast-food booth called BURGER JOINT: tiled counter, steel kitchen behind, red sign on a flat dark roof"]
Footprint: [e.g. "2 tiles deep × 4 tiles long"]; it stands with its back against the [left / right] wall.

PROJECTION, strict: true 2:1 isometric (dimetric). Every floor-parallel edge rises 1 pixel per 2 pixels across
(26.57°). Vertical edges stay perfectly vertical. No perspective, no vanishing points.
The long side faces down-right, the short side faces down-left. The lowest point of the object is its front corner.

SCALE: one floor tile is a 64×32 px diamond; a standing person is 74 px tall.
Draw at that native size, then upscale ×4 with nearest-neighbour (every art pixel = a crisp 4×4 block).

OUTPUT: the object alone, centred, on a flat pure magenta (#FF00FF) background, with at least 64 px of empty
margin on every side. No floor, no walls, no cast shadow, no people, no text labels, no other objects.
PNG, lossless.
```

For several assets at once, add:

```
Lay them out as a sheet in a grid with at least 64 px of magenta between items, in this order: [list].
Every item uses the same scale and the same light direction.
```

For characters and animation frames, add:

```
Sprite sheet: [N] frames in one row, each frame the same size ([W]×[H] px before upscaling),
the feet on the same baseline in every frame, the character centred horizontally in its frame.
Frames: [e.g. idle ×4, serve ×4, wipe ×4].
```

## 2. Things that break an exact copy (avoid them)

| Problem | Why it hurts | Ask for instead |
|---|---|---|
| The asset painted into a game screenshot | Wall, carpet and HUD have to be traced out by hand; anything overlapping it (a player's head, Stevie) has to be painted out | The asset alone on magenta |
| JPEG / WebP | Compression leaves a light fringe around the cut edge | PNG |
| A background colour that is also in the art (grey, cream, dark navy) | The cut eats into the art | Pure magenta #FF00FF |
| An almost-isometric angle (base edges at 0.35–0.45 instead of 0.5) | The object looks tilted against the carpet | "strict 2:1, 1 px up per 2 px across" |
| A character baked into a prop | They can't animate, talk or sort in depth | Characters on their own sheet |
| Unknown size | Props end up too big or too small next to the player | "tile 64×32, person 74 px", upscaled ×4 nearest-neighbour |
| Parts that should go in front of characters drawn in one piece | A character behind the counter can't be layered between the back wall and the sign | Optionally a second image with only the front parts (sign, roof edge, counter front) |

## 3. What to send back to me

1. The PNG (or PNGs).
2. For each asset: its name, its footprint in tiles, and which wall it stands against, or "free-standing".
3. If someone stands inside or behind it (Stevie in the booth): a mark or a sentence saying where their feet go.
4. For animations: the frame order and the frame size.
5. Optionally, a mock-up screenshot showing how it should look in the room, like the Burger Joint one.
   I use it as the reference for placement and scale, not as the source of the art.

From those I cut the art (`tools/build_ui.py` / `tools/build_tiles.py`), straighten any remaining slope to 2:1,
remove edge fringes, scale it to the 74 px person and wire it into the game.

## Worked example: the Burger Joint

- `assets/burgerjoint.jpg`: the booth on magenta, already true 2:1. It faces down-left, so the breakroom is laid out
  with the booth against wall a (the right back wall) and the lift beside it, instead of mirroring the art (that would reverse the text).
- `assets/stevie-sheet.jpg`: four full-body frames (idle, wipe, grill, serve). `stevie()` aligns them on the head.
- `BOOTH_COOK` in `tools/build_ui.py` marks where Stevie stands in the booth art: head top, the counter line that hides
  his legs, and his full height. The game draws him from that mark, so he always lands behind the counter.
- JPEG is fine on magenta: the pink rim from compression is despilled. Lossless PNG is still slightly cleaner.

## What the build does to your art

`tools/artfx.py` runs on every sprite: light pixels on the cut-out edge become the outline ink `#111b24`, so a white or pink fringe never shows on dark carpet. Detail, colours and resolution are otherwise kept as painted. (A 2 px re-grid and palette flatten was tried in v22 and removed in v24: it made the art too pixelated.)

Magenta sheets (`#FF00FF`) are keyed out with despill: edge pixels that still lean magenta become the outline ink. New enemy sheets follow the IT-department layout (`tools/build_it.py`): one row per character, four poses per row (idle, wind-up, attack, hurt), a title line above each row.

## Set pieces: a painted floor

Floors 1-4 and the Mailroom hub are not procedural: each is its painted mockup, laid on the engine's grid. A floor
def opts in with `set: 'NAME'` plus a fixed `size`, `spawn`, `bossAt` and `spots` (exit, supply door, alarm). The
style guide for new mockups and the full worksheet are in [SET_PIECES.md](SET_PIECES.md). Rebuild after editing any
of the room's JSON files:

```
python3 tools/build_set.py NAME [NAME ...] [--debug OUTDIR]   # about 1 min a room; --debug writes plate.png, bg_open.png, cutouts.png
```

- **Grid.** The mockup must be exact 2:1 isometric (32 × 16 px per tile). `origin` in `NAME-props.json` is the
  pixel of world (0,0); every footprint is in tiles.
- **Cleanup** (`NAME-clean.json`, applied in order). A region is a rect or polygon `r` and one fill:
  exemplar inpainting (default; `R` search radius, `box` source rect, `dist` locality, `redo` to refill pixels an
  earlier region wrote), `dx`/`dy` copy (`dark` copies only dark cool pixels: a chair without its floor), or `flat`
  with `col` and `noise`. Straight lines are rebuilt afterwards: `trim: [[sgn, c]]` slides the brass line
  `2y - sgn·x = c` through the region, `mat: {L, T}` rebuilds a floor mat, `desk: {x, front, lip}` copies a counter's
  front edge along its own 2:1 line, `desk: {x, back, clear}` turns warm smears above a desk's back edge into carpet.
- **Props.** Each prop has a footprint `at: [x0, y0, x1, y1]` and height `h`. With `sprite: true` it is cut from the
  plate (convex hull of the footprint box minus a carpet colour model) and depth-sorted with actors; `col` overrides
  its collision box. `gates` are turnstiles (flap sprite drawn while shut), `front` is one polygon drawn above
  everything (front walls, lounge), `blocks` are invisible collision.
- **Engine.** The set floor gets a neutral light mood, no CSS colour grade (`#game.setpiece`), zoom = cover and a
  camera clamped to the painting. `litter` in the floor def sets how many loose sheets spawn (Floor 1: 12).

## Reference palette (sampled from the game)

| Role | Hex |
|---|---|
| Outline / ink | `#111b24` |
| Carpet navy | `#44545a` / `#475968` |
| Wall cream | `#e1d1b2` |
| Wall cream, shade | `#c2b197` |
| Baseboard | `#2e404f` |
| Ceiling void | `#232631` |
| Flat roof grey | `#454852` |

## Redesigning existing sprites (export → redesign → import)

Every sprite the game draws lives in one of five stores: `characters` (`DD.spriteData`), `ui` (`DD.uiArt`),
`props` (`DD.propData`), `carpets` (`DD.carpetData`), `icons` (`DD.iconData`). The key is the file name.

- `python3 tools/export_sprites.py <dir>`: dumps every sprite as `key.png` (1x, transparent), `key@Nx_magenta.png`
  (blown up on #FF00FF, the canvas to paint over), `_guide.png` for characters (grid, feet line, hand grips) and props
  (floor anchor), plus `manifest.json`, `index.html` and a README for the artist.
- `python3 tools/import_sprites.py <files or folders>`: keys magenta (only magenta regions that touch real #FF00FF,
  so pink in the art survives), scales the whole canvas back to the original size (keep the proportions; a mismatch
  is fitted bottom-centre with a warning), cleans the outline and saves `assets/overrides/<category>/<key>.png`.
  It then regenerates `src/overrides.js`, which loads right after the base stores and wins over them. The generated
  base stores are never edited, so re-running the other builders cannot lose a redesign.
  `--remove <key>` drops an override; no arguments just rebuilds `src/overrides.js`.
- Round trip (export → import with no edits) reproduces the art: same alpha, mean colour drift under 5/255.

## The weapon in the hand

The player atlas is drawn with empty hands; render.js `drawHeld()` blits the equipped weapon's icon (`w_*` in `ui`)
at a per-frame grip point from `assets/overrides/characters/player.hand.json` (`[x, y, angleDeg]` in cell px, 0° =
right, 90° = down). `HOLD` in render.js sets each icon's scale, grip point inside the icon and resting angle (the
poster/banner are drawn lower-left → upper-right, so +45°); a weapon def can override it with a `hold` field.
`tools/build_player.py` made the empty-handed sheet from the original (`assets/player-armed.png`): it cuts the paper
pixels inside hand-placed boxes, fills the parts that crossed the body from nearby pixels and re-outlines the edge.
A redesigned player sheet should simply be drawn with empty hands near the grip markers (`player_guide.png`).

## Batch sheets for an image model

`python3 tools/batch_sheets.py make <dir>` packs the 166 non-animated sprites into 16 square 1536 px sheets by theme
(weapons, pickups, food, FX, menu text, bosses, NPCs, broken props, four prop groups, burger joint, carpets), each slot
a dark label band (`07 w_stapler`) over a magenta field with the sprite at the sheet's shared scale. It writes
`PROMPTS.md` (one prompt per sheet plus the character-sheet prompt) and the layout to `assets/sheets/layout.json`.

`python3 tools/batch_sheets.py import <images>` resizes each returned sheet to 1536x1536 (x and y separately),
recognises it by its label bands (or `--sheet NN`), keys each slot and takes everything drawn in it (a
redesign may spill out of its old box). The magenta cast that WebP/JPEG leaves on edges is despilled, then the sprite is
refitted to the old sprite's silhouette: scaled so its height matches the old one (capped by the canvas width), centred
on the old centre and standing on the old baseline. Canvas size, hitboxes and placement in game therefore stay the same;
the importer prints a note when a redesign was drawn much larger or smaller than its slot.
Each cut goes through the same `convert()` as `import_sprites.py`. `--only key,key` imports selected slots. `--sharpen key,key` gives painted redesigns that read soft at game size a light unsharp mask and a flat 48-tone palette (used for Stevie in the Mailroom: `--only stv_drink,stv_shrug,stv_sit --sharpen stv_drink,stv_shrug,stv_sit`).
Re-running `make` changes the layout file, so only re-make the sheets when you are not waiting on redesigns.
Tested: renamed, resized (1024x1060) and JPEG'd sheets are recognised and round-trip with a median shape match of 0.99.

## Title logo

`python3 tools/build_logo.py [WORD]` draws the title word (default `DEADALUS`) in the base logo's style (chrome-over-red
faces, slate extrusion, ink outline) over the original OVERTIME ribbon, and saves it as the `ui/logo` override. Glyphs
exist for D, E, A, L, U and S; add one to `glyph()` for other words.

## Load-time cohesion pass (`DD.crisp`, src/util.js)

Every world sprite goes through one pass when it decodes, so art from different sources ends up with the same edge:
- **Characters** (player and enemy atlases, per cell) and **Mailroom NPCs**: soft alpha edges are made hard (alpha >= 110
  kept), then the outline is completed.
- **Props**: the 1 px `#111b24` outline is completed around the outer silhouette where the art has gaps (old keying left
  only scattered dots on pillars, carts and pallets). Holes inside a sprite (cart mesh, chair backs) stay open, and
  edges that are already ink are not doubled.
- **Held weapon**: the icon is shrunk to its in-hand size once (smoothly), hardened and outlined, then drawn at 1:1, so
  its pixels are the same size as the character's instead of three times finer.
Nothing is written back to the files: a redesign dropped into `assets/overrides/` gets the same treatment automatically.

## Retired decor (sheet 14)

The props on sheet 14 (`bin`, `bin_full`, `clipboard`, `corkboard`, `diner_bin`, `dinerset`, `fern`, `floormat`, `palm`,
`papers`, `paperstack`, `pillar`, `plant`) have no redesign yet, so no layout places them: they were taken out of the
floor, Mailroom and Burger Joint layouts, the back-wall `strip` weights and the entrance mats. Their base art is still
in `src/tiles.js`, so a redesigned sheet 14 can be imported and the props placed again.
`assets/redesign/sheet_03_food.png` had a sliver of the thermos from slot 02 painted out of the donut slot.
