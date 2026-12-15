# DYS-CORP: Overtime — playtest build

A fast isometric action-roguelike set in a bright 1990s office tower. You have been let go, and you fight your way
up four floors of coworkers to the executive suite. Plain office, no fantasy: interns, clerks, security, HR and a VP.

## Run it

Open `index.html` in a desktop browser. No build step, no server, no dependencies.
`dist/daedalus-inc.html` is a single self-contained file to share with colleagues
(`node tools/bundle.js out.html` rebuilds one).

## Controls

| Input | Action |
|---|---|
| WASD | Move (screen-relative) |
| Mouse | Aim |
| LMB (hold) | Light chain: 3 hits, the finisher is wide and knocks back |
| RMB (hold, release) | Heavy ("Final Notice"). Full charge = more damage; knocks enemies into walls and desks |
| Space | Dash: 2 charges (coffee cups), invincible, cancels any attack. Swing right after for a Dash Strike |
| Q / E | Stapler volley / Escalate (shove, stagger, deletes enemy projectiles) |
| F | Use the coffee machine (+3 HP, 2 uses per floor) |
| P / Esc, M | Pause, mute |
| `` ` `` | Dev panel: god mode, hitboxes, time scale, spawn enemies, skip floor |

## The run

1. Clear the waves on a floor; a glowing **EXIT** opens (an arrow points to it if it is off screen).
2. Walk in and pick a **system update** or **service** (upgrades).
3. After every second floor: lunch break at **Stevie's Burger Joint** — spend Budget on burgers (+4 HP),
   a Super-Size Combo (+2 max HP), daily-special updates and weapons (Fire Extinguisher, Ring Binder).
4. Facilities offers two floor plans for the next floor; sign the Overtime Clause for Heat (harder, more Budget).

## Floors

| Floor | Look | Hazards | New enemies |
|---|---|---|---|
| 1 Ground Floor Atrium | Navy carpet with brass runners, a security line with x-rays, reception desks, stanchion queues, a lounge behind a glazed half-wall | Security turnstiles that open and close on a cycle, wet floors | Interns |
| 2 Open-Plan Bullpen | Teal carpet with worn lanes, rows of cubicles either side of the main aisle, a storage room and a glass-fronted copy room | Cord tangles (halve dash), shredder spray, copier steam | Paper Clerks, Security |
| 3 Call Center & HR Wing | Burgundy carpet, raised mezzanine with HR desks, a glass HR office, stairs and glass railings, glass isolation pods, rows of call desks | Acoustic fields, falling ceiling tiles | HR Reps |
| 4 Executive Boardrooms | Crimson carpet, mahogany, two glass-walled boardrooms, two glazed corner offices, city skyline | Server-cable fire lines, ceiling tiles, fire alarms | VP of Operations (boss) |

Every floor is a 30 x 30 tile plate with low cut-away walls along the front edges; the camera sits close, as in the reference shots. Each layout is randomly mirrored, so a floor does not always face the same way.
Copiers, coolers, boxes, cabinets, plants and glass walls can be broken (copiers spill toner, coolers spill water,
shredders spark). On floor 3 enemies take the stairs to reach you on the mezzanine.
Attack telegraphs are longest on floor 1 and shortest on floor 4, then shrink a little more on each loop.

## Enemies

| Enemy | Role | Tell / counter |
|---|---|---|
| Intern | Rusher with a laser pointer | Crouches and the tip glows; sidestep and punish the recovery |
| Paper Clerk | Ranged, throws files | Files raised overhead; close in around cover |
| Security Guard | Bruiser, ground slam | Ring drawn on the floor; hit him from behind during recovery |
| HR Rep | Support, shields allies | Tethers to allies; take her out first |
| VP of Operations | Boss, line charge | Charge line on the floor; sidestep so he hits a wall and is stunned |

## HUD

16-bit pixel font throughout. Top left: `FLOOR N • LOCATION` and `WAVE X / Y`. Top right: green TIME WORKED clock
that flips to OVERTIME after two minutes on a floor. Bottom left: segmented green HEALTH bar, coffee-cup dash
charges and the Q/E skill diamonds. Bottom right: Budget (gold coin) and Tickets solved (clipboard). Light CRT
scanline overlay.

## Code map

Classic scripts on a global `DD` namespace (works from `file://`): `util`, `data` (all tuning), `iso`, `input`,
`audio`, `fx`, `world`, `hazards`, `combat`, `player`, `enemies`, `interact`, `art`, `decor`, `sprites` (generated
pixel atlases), `render`, `ui`, `main`, `dev`.

Office props, carpet tiles and HUD icons come from the level-builder sheet `assets/office-sheet.webp`.
`python3 tools/build_tiles.py` (needs Pillow, numpy, scipy) cuts it into `src/tiles.js` (generated, embedded
images with footprints). `decor.js` builds walls, windows, carpet and stairs from those tiles; `world.js` holds
obstacles, mezzanine tiers, gates and enemy stair routing. In `data.js`, `bank()` builds a cubicle row and `wall()`
builds an interior drywall run with doorways. Internal ids (`styx`, `harpy`, `talos`, `siren`) are legacy keys only
and never shown to players.

## Design

The design bible (art direction, difficulty curve, per-floor plans, ability matrix and tileset sheet) is kept as a
shared doc outside the repo.
