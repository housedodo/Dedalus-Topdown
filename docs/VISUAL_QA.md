# Visual QA: layout, rendering and HUD audit

Audit of the rendered scenes against the 16-bit isometric office target:
- Dithered SNES carpet with seams and worn paths.
- A clean room shell.
- One sprite scale throughout.
- Contact shadows.
- Correct y-sort.
- Collision and prompts that agree.
- A readable HUD.

**Scope.** The reference screenshot named in the brief was not available, so the audit ran on live renders of every
room:
- The four combat floors, the Mailroom, Stevie's Burger Joint, the Supply Closet and the Server Room.
- Resolutions 1280×720 and 1024×576.

**Result.** 15 defects found and fixed. The checks below now pass, and `node tools/qa/run.js` repeats the whole audit.

## 1. Defect and mismatch report (by severity)

### High

| # | Defect | Where | Fix |
|---|---|---|---|
| H1 | **Floating slab.** Small rooms (breakroom, mailroom, side rooms) sat on a thick tiled lip over a black void. The room read as a platform in space, not an office. | `decor.js` room shell | `apron()`: 3 tiles of dimmed carpet continue past the low front walls, keeping the seams. Then 12 fade bands run to `VOID #1b212b`. The slab lip is gone and the bake bounds grow by the apron. |
| H2 | **Checkerboard floor.** The breakroom used a 1-tile black/cream checkerboard (`checker: true`), the loudest texture on screen. It had no seams or wear and no SNES dither. | `data.js breakroom` | Navy/teal dithered carpet (`carpet '#2f4a5c'`, `'pattern'`, contrast 0.55), a burgundy rug to the counter (`runner '#7a2a36'`) and two worn lanes from the lift and the door. |
| H3 | **Exits as floor pads.** Every elevator (breakroom, mailroom), side-room exit and floor exit was a glowing ring with a light shaft in the middle of the carpet. | `world.js`, `render.js`, `main.js`, `data.js` | `W.wallSpot`/`W.exitFrom`: room defs give `elevator: { wall, t }` and the exit is a door in the back wall. Doors come in three kinds: sliding lift doors, a freight lift with a hazard frame, and an office door with an EXIT sign. A lit mat and the hold ring sit at the threshold. Combat floors pick their exit door at load (`planExit`): on a back wall, clear of furniture, reachable from the spawn and in the far half of the floor. The doorway is reserved, and the door shows shut with a red sign until the floor is done. |
| H4 | **Wrong draw order.** 71 of 2,258 player placements around fixtures sorted on the wrong side. Cases: the ends of long counters, thin partitions, glass walls, railings and sofas. Fixtures were keyed by their centre (or slice centre), so a player behind one end could be drawn in front. | `render.js` | `R.obstacleKey(o, a, b, px, py)`. Within 2.5 tiles of the player, a fixture north or west of the player sorts in front of them and one south or east sorts behind. Diagonal neighbours use the closest point. Further away the slice centre is kept. 0 of 2,544 placements wrong now. |
| H5 | **One press, two fixtures.** One [F] next to a water cooler and a coffee machine drank from both (HP 2 → 6). | `player.js` | The coffee loop stops when the press is already consumed. |

### Medium

| # | Defect | Where | Fix |
|---|---|---|---|
| M1 | **Sprite scale.** Water coolers stood 84 px and filing cabinets 90 px, next to a 74 px player. | `tools/build_tiles.py`, `tools/build_ui.py` | Coolers `S×0.85 → S×0.68` (about 0.9× the player, top face included). Cabinets `S×0.82 → S×0.72` (shoulder height). The breakroom/wreck coolers go `0.46 → 0.40` to match. Atlases rebuilt. |
| M2 | **Mezzanine walls (floor 3).** Both back walls stand on the mezzanine (`z 30`), leaving 62 px of wall. No side door could be placed there (logs showed `floor 3 doors []` on every run), and any door art would poke through the wall top. | `world.js`, `decor.js`, `render.js` | `W.wallBase(wall)`: a tier that spans a whole back wall lifts that wall onto it, so there is a full 92 px of wall above the floor you walk on. Doors draw at the wall base. `W.wallLevel` only accepts doorways on level floor, never on stairs. Floor 3 now gets exit and side doors. |
| M3 | **Doors over wall decor.** Side doors were drawn over the baked cabinets and plants along the wall. | `sideroom.js`, `decor.js` | Door and exit spots are planned at floor load into `W.reserved`, and the wall strip skips them. |
| M4 | **Stacked prompts.** The cooler and coffee prompts drew even when a pickup or another fixture would take the press. The cooler offered "DRINK" at full HP. | `decor.js` | A world prompt is drawn only for the fixture the press would use. The priority is the same as `player.js`: `loot.interact` → cooler → coffee machine. Full HP shows a grey "NOT THIRSTY". |
| M5 | **Clipped wave label.** "FLOOR CLEAR — REACH THE EXI…", and long objectives at 1024×576 (16 clipped strings). | `index.html .wavebox` | The box sizes to its label (`width: max-content`, min 240 px, max 46vw) with an ellipsis only past that. |

### Low

| # | Defect | Where | Fix |
|---|---|---|---|
| L1 | Aim reticle parked at screen (0, 0) when the mouse is outside the window: a stray glyph in the top-left corner. | `input.js`, `render.js` | `I.mouseIn`; the reticle only draws while the pointer is in the window. |
| L2 | Mailroom NPC prompt overlapped the speech bubble. | `loot.js` | The prompt sits at the NPC's feet (`z -22`); the bubble owns the space above. |
| L3 | Boss bar covered the benefit chips. | `index.html #bossbar` | `bottom: 112px`, `width: min(620px, 56vw)`. |
| L4 | Exit Interview floor value wrapped. | `index.html`, `menus.js` | Split into FLOOR REACHED / LAST FLOOR rows. |
| L5 | Fixtures crowded the walk lines in small rooms: the diner bin by the lift, parcels and mail bins by the exits. Side-room data said 9×9 while the engine pads rooms to 12×12. | `data.js` | Fixtures moved (diner bin `-3.4,4.4 → -0.6,5.3`, parcels `-3.2 → 3.4`, mail bins `-6.0,6.0 → -4.2,6.4`); side rooms declared 12×12. All rooms are 63–70% walkable with every fixture reachable. |

### Checked, no change needed

- **Contact shadows.**
  - Every obstacle gets a soft contact shadow plus a cast shadow (`drawObstacleShadows`), recomputed per frame so kicked chairs carry theirs.
  - Actors and bosses have foot shadows.
  - Mezzanine props offset their shadow by the tier height.
- **Collision vs. prompts.** Every [F] prompt uses the same reach as its action:

  | Fixture | Reach |
  |---|---|
  | Pickups | 1.25 tiles from centre |
  | Fixtures, NPCs, crate, terminal | `USE_R` 1.15 from the footprint edge |
  | Side doors | 1.35 |
  | Water cooler | 1.5 |
  | Coffee machine | 2.1 |

  Walking out from a cooler: in at 1.30 and 1.49, out at 1.51 and 1.80, on all four floors.
- **Anchors.** Sprites are anchored at the footprint's front corner (`DD.propData` footprints). Bosses use `BOSS_AX`
  per pose, and wall art uses the onWall shear `transform(1, ±0.5, 0, 1)`.

## 2. Coordinate and layout reference

| Item | Value |
|---|---|
| Projection | `sx = (x − y) × 32`, `sy = (x + y) × 16`; wall a is the `y = 0` plane, wall b the `x = 0` plane |
| Wall height | `WALLH 92` px above the wall base (`W.wallBase`: 0, or the tier `z` when a mezzanine spans that wall) |
| Baseboard strip | `W.edge = 1` tile, not walkable |
| Door spot | `W.wallSpot(wall, t)`: front point 2.05 tiles off the wall; doorway rect 2.2 × 2.6 tiles, reserved |
| Room sizes | Floors 30×30, Mailroom 15×15, Breakroom 13×13, side rooms 12×12 (minimum arena 12) |
| Apron | 3 tiles of dimmed carpet past the front walls, 12 fade bands |
| Depth key | Actors `x + y` at the feet; fixtures `R.obstacleKey` |
| Player | 74 px tall, radius 0.35 |
| Cooler | 0.9× the player |
| Cabinet | Shoulder height |

## 3. Repeatable verification checklist

Run from the repository root (needs Playwright with Chromium). Screenshots go to `$QA_OUT`, by default
`<tmp>/dyscorp-qa`.

```
node tools/qa/run.js
```

| Check | Script | Passes when |
|---|---|---|
| rooms | `tools/qa/qa.js` | All four small rooms load with no page errors. Every interactive fixture has a free tile next to it and every exit is clear. Prints walkable % and saves a hitbox overlay. |
| ysort | `tools/qa/ysort.js` | For every fixture in all 8 rooms, the player on each side (ends and middle, every slice within reach) sorts behind when north/west and in front when south/east. |
| hud | `tools/qa/hudfit.js` | Every wave label, review label and objective fits its box at 1280×720 and 1024×576 and stays clear of the clock. |
| floors | `tools/qa/floorqa.js` | Floors 1–4 load without errors. Saves front-corner (apron), cooler and cabinet shots for scale, and walks the cooler prompt edge. |
| exits | `tools/qa/exitqa.js` | 24 floor loads: exit door on a back wall, reachable, side doors never on top of it. Walking into the open door leads to the Performance Review. |
| onepress | `tools/qa/onepress.js` | One [F] between a cooler and the coffee machine uses exactly one of them. |
| layout | `tools/qa/layout.js` | Placement audit (built on the playtest ideas of the web-game-playtest skill: drive the game through `window.render_game_to_text()`, assert on state, never on pixels). Floors 1–4 in both mirror states plus breakroom, side rooms and mailroom: open-floor ratio, walk-lane connectivity at player radius + 0.45, sealed pockets, unreachable interactables or exit, tight gaps a player snags on, furniture floating off a wall, F-prompt clashes, and the share of the floor hidden behind props. |
| smoke | `tools/qa/smoke.js` | Title → five floors with combat, rewards, breakroom and shop, then death: no errors. |
| held | `tools/qa/held.js` | Equips every primary weapon in turn: the hand-grip data loads and the icon drawn in the player's hand follows the equipped weapon (close-up screenshots `held-*.png`). |
| systems | `tools/qa/systems.js` | Every rule in `src/systems.js`, one line each: floor reward and room rolls, Close Call, HR Termination, IT Packet Loss, combo and department reviews, Interest, elites (policy blocks light hits, a heavy voids it), fire alarm, memos, Stay Late (exit shuts, wave, exit reopens, +1 pick), bonus review, Facilities next-floor preview, All-Hands Meeting, fire drill, audit, ranks, weapon variants, Quarterly Target gating. Prints SYSTEMS OK. Screenshots `systems-*.png`. |
| career | `tools/qa/pillars.js` | Mailroom purchases → four floors with bosses, overtime, props, both side rooms and lunch perks → Exit Interview payout → back in the Mailroom. |

Manual pass for each release (2 minutes):
1. Each room: the apron fades into the void with no hard slab edge, and the carpet shows seams and wear.
2. Stand behind and in front of a long counter, a partition run and a sofa. You should vanish behind them and draw over
   them.
3. Each [F] prompt appears only when F does something, and only one prompt at a time.
4. Floor 3: the exit door and any side doors stand on the mezzanine with their full height and the wall above intact.
5. Shrink the window to 1024×576: no HUD text is cut off.

## Layout and cohesion pass

Run after the art-cohesion request. What changed and why:

- **Layout audit (`layout.js`).** Reports per room; limits are 0 sealed pockets, 0 unreachable interactables, ≤6 tight gaps, 0 off-wall furniture, 0 prompt clashes. Strip props are scattered at random, so about one load in ten can land one tight gap over the limit; rerun before treating that as a regression.
- **Placement tidy (`world.js` `tidy()`).** Wall furniture within 0.5 tiles of a wall snaps flush. Movable props that leave a 1–1.5 player-width gap (a snag, not a lane) are either opened to a clean lane or closed flush.
- **Occluder fade (`render.js`).** Any prop in front of the player whose sprite covers ≥30 % of the player's box fades to 42 % opacity. The audit measured 20–32 % of the walkable floor hidden behind props on the big floors before this.
- **Art cohesion (`tools/artfx.py`).** Every sprite sheet goes through one finish: light cut-out fringes become the outline ink `#111b24`. (v22 also re-gridded UI-sheet props, the booth and Stevie to a 2 px art pixel with a flattened palette; v24 removed that because it read as too pixelated.)
- **Shared grade (`index.html`).** `#game { filter: saturate(.86) contrast(.94) sepia(.07) brightness(1.02) }` sits over the world canvas only; the DOM HUD stays crisp. Carpets are capped at 0.38 HSL saturation (`world.js` `calmCarpet`). The CRT lines are fainter and at a 4 px pitch so they don't beat against the zoom.
- **Pixel grid.** On HiDPI screens auto zoom snaps to whole device pixels per art pixel, and the camera moves in whole device pixels. At 1× DPR the quarter-step zoom stays (1.25 at 1280×720), so some art pixels are 1 px and some 2 px: the cost of keeping the framing.
- **Fixes from the review.** Breakroom vending machines unflipped (their text was mirrored). No floating second EXIT over side-room doors that already have a lit sign. No TICKETS counter in rooms without tickets. Coffee-machine charges moved into its prompt (the pip strip read as a broken health bar). The lunch-menu LUNCH BREAK sign no longer sits under Stevie's bubble.

### Gameplay playtest follow-up

A subagent played the game with real keys and mouse (web-game-playtest runner). Fixed from its report:

- **Held keys survived nothing.** Any pause or room change cleared held movement keys and auto-repeat was ignored, so a player still holding S stood still. Resets now drop actions and mouse buttons only; keyup and window blur still release keys.
- **Standalone file encoding.** `tools/bundle.js` stripped the charset; the bundle now starts with `<meta charset="utf-8">`.
- **Breakroom entry.** The player reset was commented out by a stray `//`, and the spawn was inside a diner table across the room. The player now steps out of the lift at (10.4, 3.3) with dash charges and invulnerability reset.
- **An ending.** Floor 4's exit now ends the shift: Exit Interview, SHIFT COMPLETE, full payout with every floor counted. Previously the run looped back to floor 1 forever.
- **Floor 2 exit door.** `W.reachable` gave up when the start cell's centre sat in furniture, so the mirrored bullpen never got a door. It now starts from the nearest free cell, and the exit planner may clear loose props (plants, bins, boxes) out of one doorway. A real door now appears on 12 of 12 loads on every floor.
- **Water coolers** placed at random now show their [F] prompt.
- **EXIT OPEN** is a small notice high on the screen, not a headline over the player.
- **Movement.** Steering is in screen space: up/down moves at 0.7 of left/right on screen (it was 0.5) and diagonals run near 35°. In world units, straight up/down is now 1.4× faster than before.
- **Small fixes.** The ticket counter stops at its goal. One breakroom table moved to widen the lane by the vending machines. The mailroom pillar moved off the Severance Desk clerk.

Not changed (design calls, listed for later): the camera is not clamped to the room, the HUD covers the bottom of the play area at 1024×600, desk descriptions are small, and spawn/warning circles are faint on floor 4's red carpet.
