# Set pieces: from a painted mockup to a playable room

A set piece is a room that **is its mockup**. The painting is cleaned up (people and mock HUD painted out), laid on the
engine's isometric grid, cut into depth-sorted prop sprites, and given collision, doors and interactives. Six rooms
are built this way (the casino is the seventh and was done quick: no clean regions, three cut props, the rest blocks and fixtures):

| Room | Set name | Floor def | Props | Similarity to mockup (clean capture) | Old procedural floor |
|---|---|---|---|---|---|
| Ground Floor Atrium | `atrium` | `styx` (Floor 1) | 47 (35 cut) + 5 gates | 98.2 % | 36.2 % |
| Sub-basement Mailroom | `mailroom` | hub | 58 | 96.9 % | 35.3 % |
| IT Server Room | `servers` | `bullpen` (Floor 2) | 35 + 5 interactives | 97.5 % | 36.5 % |
| Call Center & HR Wing | `callcenter` | `callcenter` (Floor 3) | 33 + 3 arrays | 97.9 % | 35.0 % |
| Software Dev & QA Labs | `qalabs` | `tartarus` (Floor 4) | 28 + 3 rigs | 97.6 % | 26.2 % |
| Stevie's Burger Joint | `breakroom` | `breakroom` (lunch between floors) | 18 + counter + lift | 97.0 % | 36.3 % |
| Casino (side room) | `casino` | `casinoRoom` (side door from floor 2) | 3 cut + 4 slot fixtures + blackjack table | not scored | n/a |

Section 1 is the **style guide**: what a mockup must look like so it can be rebuilt quickly. Section 2 is the
**worksheet**: the steps, in order, with the commands. Section 3 is the JSON reference. A room that follows the style
guide takes about two hours, most of it measuring props in step 4.

Files per room, all in `assets/sets/`:

```
NAME-mockup.webp     the painting, 1344 wide; 756 tall, or less when a browser bar was cropped off (breakroom: 675)
NAME-clean.json      regions to paint out (people, spawn rings, mock HUD)
NAME-props.json      origin, props, walls, blocks, edge, doors, interactives
```

The builder writes `src/sets/NAME.js` (`DD.setArt.NAME`), which `index.html` loads after `src/art.js` and before
`src/sets/interactives.js`.

---

## 1. Style guide for mockups

Send these rules with every room request to the image generator or artist. Each rule exists because breaking it cost
time on one of the six rooms.

### Geometry (hard rules)

1. **Canvas 1344 x 756.** No letterboxing, no perspective, no fisheye.
2. **True 2:1 isometric.** One floor tile is 64 px wide and 32 px tall. Every floor seam, wall base and desk edge runs
   at exactly ±26.57° (1 px down for 2 px across). Vertical edges stay vertical.
3. **Back corner at the top centre.** The two back walls meet at the top of the frame:
   - wall **b** (x = 0) runs down-left;
   - wall **a** (y = 0) runs down-right.
   Only their inner faces show. There are no front walls, or only half walls of 45 px or less, so the player is never
   hidden.
4. **The whole floor fits inside the frame**, with dark void around it. A prop cut off by the frame edge cannot be
   measured or cut (`cu_g2` on Floor 4 lost its top). Keep big props at least 40 px inside the frame.
5. **One wall height per room**, 110–125 px for full walls. Interior walls and partitions use the same height or a
   clear half height (40–45 px).
6. **Raised areas (mezzanines) are one height everywhere** (66 px on Floor 3; measure it floor edge to floor, never from the handrail). Their edges follow the iso lines.
   Stairs go straight down one axis with a constant width. The Floor 3 mockup painted its two flights at different
   angles, so the engine's stairs only approximate the painting.
7. **Rooms are boxes on the grid.** Glass rooms, labs and offices are axis-aligned rectangles with walls on whole or
   half tiles.

### Content

8. **No people.** No NPCs, enemies, player, spawn rings or effects. Each person costs a cleanup region and leaves a
   smudge (Floor 3 had 20 callers). For staff who stand in a hub, paint the empty desk; the engine draws the NPC.
9. **No HUD, or the standard HUD only.** If the generator insists, keep it in the standard boxes (title top-left,
   timer top-right, health and M1/Q/E bottom-left, budget and tickets bottom-right) over void or plain floor, never
   over props. The title over a wall top on Floor 4 left a mark that only the game's own title hides.
10. **Every prop has a 1 px dark ink outline.** The cutter separates prop from floor by colour and stops at that line.
11. **Props contrast with the floor.** Grey metal on grey floor, or a beige bank against a beige wall, defeats the
    floor cut (mailroom pigeonholes and filing cabinets; servers' racks). Those need `whole: true`, which keeps a
    sliver of floor in the sprite.
12. **Leave a walkable floor.** Aisles at least 1.5 tiles (96 px across) between desk banks. Spawn and boss areas need a
    clear 3 x 3 tile patch.
13. **Doors on the back walls only, in the sheet-16 style:** office door 1 tile wide, double server door 1.5 tiles,
    elevator 1.5 tiles. Paint them **closed**; the engine overlays the open art.
14. **Interactives that change state** (breaker boxes, lootable racks, turnstiles, arrays) are **not painted**. List
    where they go. The engine places sheet-16 sprites there. A painted one that is later "broken open" leaves its
    painted twin behind.
15. **Lighting:** light pools and soft wall shadows are fine. No cast shadows across walkways, which read as holes, and
    no strong vignette. The engine adds its own light.

### Prompt template

> Isometric pixel-art office room, true 2:1 dimetric projection (64 x 32 px floor tiles, edges at 26.57°), 1344 x 756
> canvas, back corner of the room at the top centre, two back walls only (left wall and right wall), no front walls,
> whole floor visible with dark navy void around it. ROOM DESCRIPTION. Wall height about 115 px. Every object has a 1 px
> dark outline. No people, no characters, no UI, no text overlays except signs painted on walls. Doors closed. Leave
> empty floor spots for: LIST OF INTERACTIVES.

---

## 2. Worksheet

Copy this table into the room's PR description and fill it in as you go.

```
Room:                       Set name:            Floor def id:
Mockup in assets/sets/:  [ ]   1344x756: [ ]   true 2:1 checked: [ ]
origin (px):                 room size (tiles):        wall height (px):
Left wall seam points:       (sx, sy) (sx, sy)  ->  sx + 2sy = ____
Right wall seam points:      (sx, sy) (sx, sy)  ->  2sy - sx = ____
HUD regions:     [ ]   people:   [ ]   rings/FX:   [ ]
Props measured (scr):  __ / __      whole:  __     glass:  __     on tier (z0):  __
Closed rooms -> blocks: ____________________________
Edge margins m [l,t,r,b]: ________   hud rects: __   out polygons: __
Doors: exit ____ (role exit)   auto ____   side ____
Interactives: ______________________
spawn: ______   bossAt: ______   exit spot: wall _ t ____
Build OK [ ]   debug cutouts checked [ ]   in game NO ERRORS [ ]   similarity ____ %
```

### Step 0: drop in the mockup (2 min)

- **A browser screenshot:** crop the browser's tab and address bars off the top and keep the game area as it is (the
  breakroom mockup came as 1344 x 756 with an 81 px bar, so its plate is 1344 x 675). Do not stretch it back to 756: the
  engine zooms a shorter plate to cover the screen (`render.js` `R.resize`), and `set_shot.js` sizes its clean capture to
  the plate.
- **A misspelled painted sign** (the generator wrote "SURGER JOINT"): repaint the letter before anything else, so the
  plate, the comparison reference and every sprite carry the fix:
  `python3 tools/fix_sign_letter.py SRC DST X0 Y0 W H FONT.ttf B` (see its header for the numbers).

Save it as `assets/sets/NAME-mockup.webp`, 1344 x 756 (or the cropped height); `cwebp -q 92` or Pillow `quality=92` is fine. If the mockup is
not exactly 2:1, warp it first; see the atrium notes in [ART_PIPELINE.md](ART_PIPELINE.md#set-pieces-a-painted-floor).

### Step 1: find the origin (10 min)

`origin` is the screen pixel of world (0,0), the floor point of the back corner. Projection:

```
P(x, y, z) = (OX + (x - y)·32,  OY + (x + y)·16 - z)
inverse:     x - y = (sx - OX)/32,   x + y = (sy - OY)/16
```

1. Pick two points on the base of the **left** wall (x = 0), where the wall meets the floor. Along that line
   `sx + 2·sy` is constant: call it `L`.
2. Pick two points on the base of the **right** wall (y = 0). Along that line `2·sy - sx` is constant: call it `R`.
   Check that both points of each pair give the same value within 2 px; if not, the mockup is not 2:1.
3. Then `OX = (L - R) / 2` and `OY = (L + R) / 4`.
4. Room size in tiles: the far floor corners give `x = (sx - OX)/64 + (sy - OY)/32` and
   `y = (sy - OY)/32 - (sx - OX)/64`. Round up; the five floors and the hub use 31 x 33, the breakroom 20 x 20.

Write a first `NAME-props.json` with only `origin`, `props: []`, `blocks: []`, then overlay the grid:

```
python3 tools/set_grid.py NAME /tmp/grid.png --noedge
python3 tools/set_grid.py NAME /tmp/grid.png --noedge --origin 641.5,-13.25   # try an origin without editing the JSON
python3 tools/set_grid.py NAME /tmp/grid.png --noedge --crop 800,120,1344,500 --k 2   # zoom on one corner
```

`--plain` draws **no** grid (it is the bare plate for screenshots); `--noedge` hides the blue edge cells, which do not
exist yet. Once the grid sits right, the cyan lines are the wall bases y = 0 and x = 0.

``````

Nudge the origin by half pixels until the grid lines sit on the painted floor seams across the whole room, not just
near the corner. **Labels on the grid are at tile corners**: "12,4" marks P(12,4), not the centre of tile (12,4).
Reading them as centres puts every prop half a tile off.

### Step 2: clean the plate (15–40 min)

List every region to paint out in `NAME-clean.json`, in order. Start with the HUD, then people, then rings and FX.

- **Void and plain fills** (title text over the dark background): `"flat": [sample rect]` with `"text": 110`, so only
  the bright letter pixels are replaced.
- **People in front of furniture:** the default exemplar inpainting. If it copies the wrong thing (a whiteboard leg
  into the carpet), add `"box": [x0,y0,x1,y1]`, a source rectangle of the right texture nearby.
- **Lines through the region** (floor trim, desk edges): `trim`, `desk`, `mat`; see section 3.
- **Repeating patterns** (a checkered counter front, floor tiles, booth stripes): copy the whole region from further
  along the pattern with `"dx"`, `"dy"`. `python3 tools/set_shift.py NAME x0,y0,x1,y1` lists the offsets whose edges
  match best; preview the top few, they are close. Split a region where the pattern changes (the breakroom customer:
  counter face `dx 80, dy 40`, floor `dx 100, dy 50`, and a flat steel fill for the slanted counter top above).
- **When a person is not worth painting out,** keep them as part of a prop. Diners seated in a booth go with the booth
  sprite; a figure standing in front of several textures (the breakroom's officer against the side counter, a tiled
  pillar and the mat) becomes a solid prop of their own, with `blocks` closing the pocket behind them so nobody walks
  where the cut-out would wrongly cover them.
- **A character the engine animates in place** (Stevie behind his counter): paint the painted one out roughly. The
  engine draws its own frames over the spot, cut at the counter top (`cook` in the floor def), so the smudge is hidden.
- Build and look at `--debug DIR/NAME_plate.png`. Fix the worst smudge, rebuild, and stop when what is left is hidden
  by a prop or the HUD.

### Step 3: walls, closed rooms, edge (15 min)

- **Back walls** need nothing: the plate paints them, and the world starts at x = 0 and y = 0.
- **Interior walls the player can walk behind** (lab and NOC walls, glass partitions) are thin props with
  `whole: true` and the wall height as `h`, e.g. `"at": [16.85, 6.0, 17.2, 11.4], "h": 110`. Leave a gap where the
  door is. Glass walls add `glass: true`, which draws the cut at half opacity.
- **Rooms the player cannot enter** (an alcove behind a wall, a glass meeting room against the back wall) are
  `blocks`. They need no sprite when the player can never stand behind them.
- **`edge`** blocks everything outside the painted floor:
  - `m: [l, t, r, b]` are px margins from the frame;
  - `hud` rects keep the player out from under the game's own HUD panels;
  - `out` are screen polygons traced around floor the player must not reach (the dark area left of the servers'
    glass, for example).
  Check the blue cells in `set_grid.py` (without `--noedge`).

### Step 4: measure props (45–90 min; the bulk of the work)

For each free-standing object, read five numbers off a zoomed ruler crop:

```
python3 tools/set_grid.py NAME /tmp/r.png --ruler --crop 300,140,520,300 --k 3
```

`"scr": [Fx, Fy, Lx, Rx, Ty]`:

- `F`: the lowest base pixel, the front corner where the prop meets the floor;
- `Lx`: leftmost x;
- `Rx`: rightmost x;
- `Ty`: top y.

The builder turns this into the footprint `at` and height `h` and prints them. Override `h` where the top is
misleading:
- a monitor at the front makes the prop look taller;
- a prop cut by the frame makes it look shorter.

Rules of thumb, from six rooms:

| Prop | Flags |
|---|---|
| Desk, cubicle, crate, plant, bin | `sprite: true` (default floor cut) |
| Grey or beige prop on a matching floor or against a wall (racks, cabinets, pigeonholes, lockers) | `whole: true` |
| Glass pod, glass wall | `whole: true, glass: true` |
| Water cooler | `cooler: true` (drinkable) |
| Notice board, pigeonholes in a hub | `use: 'board'` |
| Prop on a mezzanine | `z0: 100` (the tier height), measured on the raised floor |
| Collision differs from art | `col: [x0,y0,x1,y1]` |
| Fixture you press [F] at but never walk behind (a counter in front of closed `blocks`) | no `sprite`, `use`, `solid: false`; reach its painted front |

Long thin walls sort by their centre against other props. Keep interactives at least 1 tile from a long wall's far end,
or they draw behind it (Floor 2's breaker_3).

### Step 5: tiers and stairs (only for raised floors; 20 min)

Put tiers in the floor def in `src/data.js`, and in `NAME-props.json` so `set_grid` draws them:

```js
tiers: [{ x0: 0, y0: 0, x1: 31, y1: 4.4, z: 100, stairs: [{ x0: 14.0, x1: 16.6, y0: 4.4, y1: 6.6, dir: 'y' }] }]
```

Stairs ramp from the full `z` at the tier edge down to the floor at `x1` or `y1`. Give railings thin `whole` props at
`z0: 100` plus `blocks` along the tier edge, with gaps only at the stairs.

### Step 6: doors (15 min)

Each door overlays sheet-16 art on the painted doorway when its state differs from the painted one:

```json
{"id": "exit", "quad": [[1066,103],[1135,138],[1066,205]], "art": {"opening": "server_door_open", "open": "server_door_open"},
 "painted": "closed", "role": "exit"}
```

- **`quad`** is the leaf's top-left, top-right and bottom-left screen px, read from the ruler crop.
- **`role`**:
  - `exit`: closed while locked, then opening/open with the exit timer;
  - `auto`: opens when the player or an enemy is within 2.4 tiles of `at`;
  - `side`: open when that side room is unlocked.
- **`flip`:** the art faces wall a (its top-right is lower than its top-left). A door on wall b, or on a constant-x
  interior wall, needs `flip: true`.
- Tie the exit to the floor def with `spots: { exit: { wall: 'a', t: 14.3, door: 'exit', art: 'exit' } }`. `wall` is
  `'a'` (y = 0) or `'b'` (x = 0); `t` is the tile along that wall (the door's centre); `art` names the door id.

### Step 7: interactives (10 min)

These are props with `ia` instead of `sprite`. They draw a sheet-16 sprite at the footprint's front corner, scaled by
`k`:

```json
{"id": "rig_1", "at": [25.0,7.0,25.7,7.7], "h": 100, "ia": "server_rack_door_closed", "done": "server_rack_open_looted",
 "k": 0.9, "hp": 4, "cash": 6}
```

- `hp`: breakable;
- `done`: the art it turns into when broken, and it stays as an obstacle;
- `spark`: sparks while live;
- `cash`: payout when broken.

| Key | Size px | Used as | k |
|---|---|---|---|
| `breaker_box_sparking_open` → `breaker_box_closed` | 98x90 / 60x82 | Floor 2 breakables (spark) | 0.55 |
| `server_rack_door_closed` → `server_rack_open_looted` | 67x109 / 146x118 | Floor 2 and Floor 4 loot | 0.9 |
| `server_door_closed/open/cracked/broken` | 105x117 quad | glass and double doors | — |
| `office_door_closed/open` | 59x102 quad | office and lab doors | — |
| `elevator_closed/opening/fully_open` | 105x108 quad | freight elevator | — |
| `turnstile_closed/spinning`, `elevator_panel_call` | 91x86, 59x89 | not used yet | — |

### Step 8: the floor def (10 min)

```js
{
  id: 'tartarus', name: 'Software Dev & QA Labs', tag: 'Floor 4', blurb: '…',
  set: 'qalabs', size: { w: 31, h: 33 }, edge: 0.3, mirror: false, noCoffee: true, scatter: {}, litter: 8,
  spawn: { x: 13.5, y: 9.0 }, bossAt: { x: 9.0, y: 20.0 },             // absolute tiles, on clear floor
  spots: { exit: { wall: 'a', t: 14.3, door: 'exit', art: 'exit' } },
  palette: { … },  decor: {},  obstacles: [],  hazards: [],            // hazards use centre-relative cx/cy
  rules: [ … ],                                                       // the floor ends when every enemy is down
  boss: 'sterling', par: 220, waves: [ … ],
}
```

A hub uses the same fields, plus NPCs at absolute `x`/`y` and `elevator: { wall, t, art }`. The breakroom (lunch
between floors) is like a hub: `elevator: { wall: 'a', t: 16.6, art: 'lift' }`, a `spawn` at least 1.2 tiles off the
lift (the exit ring would fire at once), and `cook: { x, top, h, cut }` in plate px: Stevie's centre x, head top, full
drawn height and the counter top he is cut at. Add
`<script src="src/sets/NAME.js"></script>` to `index.html` next to the others.

### Step 9: build and check (15 min, plus about 1 min of build per room)

```
python3 tools/build_set.py NAME --debug /tmp/build          # plate.png, cutouts.png (props green, doors orange)
node tools/set_shot.js /tmp/shots NAME 4                     # floor number, hub or lunch; prints NO ERRORS
python3 tools/set_compare.py NAME /tmp/shots/NAME_clean.png --diff /tmp/shots
node tools/qa/run.js
```

Look at:
- `cutouts.png`: every prop fully inside its hull;
- `NAME_hud.png`: the room as played;
- the `_diff.png` heat map: bright spots are smudges or misplaced sprites.

Accept at **95 % or better** on the clean capture. The six rooms score 96.9–98.2 %; what is left is inpainting
residue where people stood.

Then walk the room:
- the player goes behind every tall prop and is hidden correctly;
- no invisible walls in aisles;
- doors open;
- interactives can be hit.

---

## 3. JSON reference

### NAME-props.json

| Key | Meaning |
|---|---|
| `origin` | [OX, OY] screen px of world (0,0) |
| `props[]` | `id`, and `at` [x0,y0,x1,y1] + `h` **or** `scr` [Fx,Fy,Lx,Rx,Ty]; `sprite`, `whole`, `glass`, `cooler`, `coffee`, `use`, `solid` (false: art or [F] reach only), `z0`, `col`, `extra` (polygons added to the cut), `cut` (polygons removed), `tol` (floor-cut colour tolerance, default 16), `note`; interactives: `ia`, `done`, `k`, `hp`, `spark`, `cash` |
| `blocks[]` | invisible collision [x0,y0,x1,y1] |
| `edge` | `size` [X,Y], `m` [l,t,r,b] px, `step` (cell size, 0.5), `hud` [[sx0,sy0,sx1,sy1]], `out` [[sx,sy,…]] |
| `doors[]` | `id`, `quad` [TL,TR,BL], `art` {state: key}, `painted`, `role`, `at` (for auto), `flip`, `side` |
| `gates[]` | turnstile lanes (atrium only). Without `unit`: painted flaps, cut as sprites drawn while shut, on a 7 s timer. With `unit` {`o` lane centre, `flip` (lanes along y, art mirrored), `near`, `far` cabinet footprints, also in `blocks`}: a sheet-10 unit (`src/gateart.js`, `src/turnstiles.js`) that opens for whoever walks up |
| `gates_out[]` | old painted lanes whose flaps are painted out of the background (with the `out` props) |
| `props[].out` | painted out of the background and of every neighbour's cut-out (brass and red rope pixels excepted); no sprite |
| `refloor` | rebuilds the floor under what is painted out: `mats` [[x0,y0,x1,y1]] floor-mat rects, `lines_x` / `lines_y` floor stripes along y / along x, `redo` extra floor rects to rebuild. Each hole pixel is copied from floor elsewhere, moved by a world translation that keeps which mat it is on, its distance to that mat's edges and to each stripe (signed, clamped at 0.3 tiles), block by block so carpet comes from nearby; mat edges hidden all along are mirrored from the opposite edge. About 5 min for the atrium |
| `front[]` | screen polygons drawn above everything |
| `tiers` | copy of the floor def's tiers, for `set_grid` only |

### NAME-clean.json

A list of regions, applied in order: `{ "n": name, "r": [x0,y0,x1,y1] or polygon [x,y,…] }` plus one fill:

| Fill | Keys |
|---|---|
| exemplar inpainting (default) | `R` search radius (110), `box` source rect, `dist` locality weight, `redo` |
| straight copy | `dx`, `dy`; `dark` copies only dark cool pixels (a chair without its floor) |
| flat colour | `flat` sample rect, or `col` [r,g,b]; `noise` |
| text only | `text: threshold`: only pixels brighter than that (dilated 2 px) are filled |
| line repair (after) | `trim: [[sgn, c]]` brass line `2y - sgn·x = c`; `mat: {L, T}`; `desk: {x, front, lip}` or `{x, back, clear}` |

---

### `scale` (NAME-props.json)
Optional `"scale": 0.6` shrinks the whole set (images, origin, props, blocks, doors) in `build_set.py` (`rescale`). The camera zoom is `max(vw/plate.w, vh/plate.h)`, so a smaller plate makes the cast larger relative to the art. Remember to resize the floor def (`size`, `spawn`, `cook`, elevator) to match.

**Stairs**: the logic ramp (`stairs` in the floor def) must cover the painted treads exactly; an offset leaves the player at floor level under the mezzanine.

### Layer audit (`node tools/qa/layers.js`)
Uses the real sprite pixels. *feet-on-art* = the player would stand on painted furniture (footprint smaller than the painting); *hidden* = props drawn in front cover the player's body. Current numbers: atrium 3 %, servers 15 %, call center 7 %, QA labs 34 %; nearly all of the hidden share is the closed rooms' own front walls (`noc_wall_*`, `lab_wall_*`) and the call-center rails. `render.js` fades a connected wall run as one piece, so a closed room is either closed or cut open.

## 4. Known limits

- **Painted geometry wins.** If the mockup is not consistent iso (Floor 3's stairs and mezzanine edge), collision and
  stairs only approximate it.
- **Long walls sort by their centre** against other props. Keep props clear of a long wall's ends, or split the wall
  into two props.
- **Inpainting leaves soft residue** where people stood in front of detailed furniture. It is hidden in play by props
  and the HUD, but shows in the diff.
- **Size.** Each room adds about 1.8–2 MB of base64 PNG to the bundle. A lossy WebP plate would roughly halve that, at
  some loss of crispness.
