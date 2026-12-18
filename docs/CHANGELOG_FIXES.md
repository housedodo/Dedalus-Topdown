# Fix pass: what was broken, what changed, in what order

Source: the four godmode playtests (enemies, levels, perks, bugs). Fixes are listed in **dependency order**: a fix
only appears after everything it relies on. Each entry names the files touched and the check that proves it.
Regression checks live in `tools/qa/fixes.js` (`node tools/qa/fixes.js` prints `FIXES OK`).

## Stage 1: things that stopped a run

| # | Problem | Fix | Files |
|---|---|---|---|
| 1.1 | Floor 4 boss spawn point sat inside the `cu_f` cubicle, so the VP spawned in a wall. | `bossAt` moved to `{ x: 5.6, y: 17.6 }`. | `src/data.js` |
| 1.2 | After dying, the hub kept slow-motion, the dead player flag, old boons, Red Tape, donuts and lunches. The mailroom started frozen or with a half-dead player. | `H.enter` resets `timeScale`, `slowT`, `deadT`, mods, bonus HP, donuts, lunches, red tape, then `P.reset()`. | `src/hub.js` |
| 1.3 | Lunch combo had no cap, so it stacked +1 max HP for ever. | Capped at 4 per run (`lunch.max`), price rises $10 per purchase, shop shows "out of the combo". `lunches` is saved and restored with the run. | `src/data.js`, `src/breakroom.js`, `src/main.js`, `src/menus.js` |

## Stage 2: engine fixes (everything later relies on these)

| # | Problem | Fix | Files |
|---|---|---|---|
| 2.1 | An enemy could be pushed outside the map (y = 33.34 on a 33-tile map). `W.resolve` pushed entities out of the edge void-blocks **outward**, past the world edge. | `W.resolve` only exits through sides that stay inside the map and clamps to `[0, W]`. `E.update` clamps every enemy each frame. | `src/world.js`, `src/enemies.js` |
| 2.2 | Enemies could stay stuck inside solid ground for ever. | `W.unstick(e)`: spiral search for the nearest free, reachable spot, used when a non-boss has been inside solid ground more than 0.6 s. | `src/world.js`, `src/enemies.js` |
| 2.3 | Spawn points could land on unreachable ground (behind desks, mezzanine). | `W.buildNav()` builds a 0.5-tile walkability grid and floods it from the player spawn. `randomFreePoint` and `addMarker` require a reachable cell. | `src/world.js`, `src/main.js` |
| 2.4 | Chasers walked straight into furniture and stayed there. | A BFS distance field (`W.navUpdate`, rebuilt about every 0.3 s) steers an enemy around obstacles when the straight line is blocked. Melee only starts when the line is free (`sameLevel` needs `!e.needNav`). An intern behind the Floor 1 reception desk now reaches the player in about 3 s (was never). | `src/world.js`, `src/enemies.js` |
| 2.5 | The last enemy of a floor could stall the floor, so the exit never opened. | After 14 s with at most 2 enemies left and nothing queued, `E.rescue()` moves stragglers to a reachable spot near the player. | `src/main.js`, `src/enemies.js` |

2.3 had to come before 2.4 and 2.5: the flow field and the rescue both need to know which cells are reachable.

## Stage 3: balance and text mismatches

| # | Problem | Fix |
|---|---|---|
| 3.1 | **Formal Warning** terminated after 3 write-ups, which trivialised the early game. | Now 4 write-ups, 3 damage. Text and HR department blurb updated. `src/systems.js`, `src/data.js` |
| 3.2 | Boss fights were too short for a god-mode-free player with a good build. | Linda 64 to 80, Gary 78 to 98, Kane 72 to 90, Sterling 90 to 112 HP, with poise raised to match. |
| 3.3 | Stacking move speed made the player uncatchable. | Move speed bonus is capped at +50% (`player.moveCap`). |
| 3.4 | Two Server Room exploits out-scaled everything else. | Overclocked Hardware +50% to +40% damage, Privilege Escalation +35% to +30% crit. |
| 3.5 | Dash recharge descriptions said the wrong numbers. | Cache Warmup "-30%", Coffee Refill "-25%". |
| 3.6 | Facilities repair gave only 1 HP for $15. | +2 HP for $15 (`run.healAmt`). |
| 3.7 | Only three starting weapons to unlock. | Six starters (Poster Club free, then Clipboard 3, Banner 4, Phone Cord 4, Tape Flail 5, Heavy Stapler 6 shifts). Heavy Stapler $60 to $75, Phone Cord $50 to $45. |
| 3.8 | The last floor rolled side doors for Red Tape that could never be used. | `S.plan` returns early on the last floor. |
| 3.9 | Server-room exploit looked temporary but lasted the whole shift. | Card text now says "Yours for the whole shift. Red tape lasts N floors." |
| 3.10 | The "Reorg" blueprint description said nothing true. | "Updates are better: more rares and epics." |

## Stage 4: robustness

| # | Problem | Fix | Files |
|---|---|---|---|
| 4.1 | A corrupt `dyscorp.meta`, settings or slot record bricked boot (bug B2). | `store.get` rejects wrong-typed records; settings, meta and save slots are sanitised field by field; `resume()` ignores an empty slot. | `src/menus.js` |
| 4.2 | `dist/` output had no `<!DOCTYPE html>`, so browsers used quirks mode. | `tools/bundle.js` writes the doctype first. | `tools/bundle.js` |
| 4.3 | HUD overlapped at 800x600 and on a portrait phone (bug B6). | New small-screen CSS: floor name truncates, the clock drops below the wave box, skills move to their own row, Budget/Tickets sit above them, health bar goes full width. | `index.html` |

## Not changed, and why

- **Layouts never vary between runs.** Needs new set-piece variants, not a bugfix; see `FLOOR_CONCEPTS.md`.
- **IT enemies are re-skins.** Needs new art and AI; briefs are in `GEMINI_DESIGN_BRIEF.md`.
- **Floors 3 and 4 are about 50 % solid.** The aisle fixes from the first pass opened the main routes; the rest is level design.
- **Scald puddle and HR Rep damage.** Left as is; flagged for a second balance pass after the new content lands.

## Tests added or changed

- `tools/qa/fixes.js` (new): reachable spawns on floors 1 to 4, boss clearance, hub reset, lunch cap, bounds clamp, nav, rescue, balance values, all new perks.
- `tools/qa/uiaudit.js` (new): font count, text size and contrast on every main screen.
- `tools/qa/systems.js`: Formal Warning test follows the 4 write-up rule.
