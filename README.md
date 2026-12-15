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
| F | Use the coffee machine (+3 HP, 2 uses per floor) or drink from a water cooler (+1 HP, once each) |
| P / Esc, M | Pause folder, mute |
| ↑ ↓ Enter, 1–3 | Menus, save slots, Performance Review cards |

Space, Q, E and F can be rebound in the Employee Handbook.
| `` ` `` | Dev panel: god mode, hitboxes, time scale, spawn enemies, skip floor |

## Menus and flow

```
title ─START SHIFT─▶ time-card slot ─▶ floor ⇄ pause folder ─resign─▶ title
  │                                    floor ─exit─▶ Performance Review ─▶ [Stevie's, every 2nd floor] ─▶ floor plan ─▶ next floor
  ├─RESUME WORK─▶ slot ─▶ start of the saved floor
  ├─EMPLOYEE HANDBOOK (audio channels, key rebinding, pixel scale, CRT filter)
  ├─PERSONNEL FILES (Corporate Perks bought with banked tickets, staff dossiers, benefits catalogue, service record)
  └─CLOCK OUT (time card stamped, then the tab tries to close)
floor ─death─▶ TERMINATED notice with shift results ─▶ clock back in | main menu
```

- **Title**: the lobby at 5 PM in the rain behind the DYS-CORP: OVERTIME logo. A red APPROVED rubber stamp is the
  menu cursor; confirming thumps it down with ink spatter.
- **Save slots**: three punch-card time cards (Shift 1/2/3). The game autosaves at the start of every floor; death
  or resigning clears the card and banks that shift's tickets.
- **Performance Review**: three benefits packages, one per line: Mobility (crimson), Offense (amber), Defense
  (teal). Headliners from the UI sheet: Coffee Refill (+25% dash recovery), Reinforced Poster Tube (+35% swing
  damage, more knockback), Lanyard Badge Pass (+2 max HP, 10% chance to shrug off a hit, first hit each wave
  blocked). **Re-route Review** rerolls all three for $25.
- **Pause folder**: Return to Desk, Inventory / Supplies, Performance Review (this shift's ledger), Settings,
  Resign to Main Menu.
- Saves, settings and meta progress live in `localStorage` (`dyscorp.slots`, `dyscorp.settings`, `dyscorp.meta`).

## Floors

| Floor | Look | Hazards | Objective (exit opens when done) |
|---|---|---|---|
| 1 Ground Floor Atrium | Navy carpet with brass runners, a security line with x-rays, reception desks, stanchion queues, a lounge behind a glazed half-wall | Security turnstiles that open and close on a cycle, wet floors, water coolers heal | Clock past 3 turnstile checkpoints, clear 2 waves (interns, security) |
| 2 Open-Plan Bullpen | Teal carpet with worn lanes, rows of cubicles either side of the main aisle, a storage room and a glass-fronted copy room | Cord tangles (halve dash), shredder spray, copier steam | Clear 3 jammed Xerox stations (red light, PAPER JAM), purge 3 waves |
| 3 Call Center & HR Wing | Burgundy carpet, raised mezzanine with HR desks, a glass HR office, stairs and glass railings, glass isolation pods, rows of call desks | Falling ceiling tiles, sonic alarms from the arrays | Deactivate 3 broadcasting arrays (ON AIR masts), clear 4 waves |
| 4 Executive Boardrooms | Crimson carpet, mahogany, two glass-walled boardrooms, two glazed corner offices, city skyline | Server-cable fire lines, ceiling tiles, fire alarms | Defeat the VP of Hunting, who radios Security for backup |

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
| VP of Hunting | Boss, desk-smashing line charge | Charge line on the floor; sidestep so he hits a wall and is stunned. At half health he calls a guard and two interns, and keeps calling single guards while few are around |

## HUD

Palette from the UI sheets: beige #D8D0C0, teal-grey #507878, navy #283850, manila #E8D8B8, with crimson, amber and
CRT green accents. Top left: `FLOOR N • LOCATION`, a wave box with a progress bar, and the floor objective
counter. Top right: green TIME WORKED clock (flips to OVERTIME after two minutes on a floor). Bottom left: ID-badge
portrait, manila HEALTH tag with 10 segments that flash red when low, coffee-cup dash charges, Q/E diamonds with
stapler and poster-tube icons. Bottom right: BUDGET $000 and TICKETS solved/total for the floor. Boss bar with
hazard stripes. CRT scanlines and aperture grille (toggle in the Handbook).

## Code map

Classic scripts on a global `DD` namespace (works from `file://`): `util`, `data` (all tuning), `iso`, `input`,
`audio`, `fx`, `world`, `hazards`, `combat`, `player`, `enemies`, `interact`, `art`, `decor`, `sprites` (generated
pixel atlases), `uiart` (generated UI art), `render`, `ui` (HUD + in-run screens), `menus` (front end, saves,
settings, meta progression), `main` (run state machine), `dev`.

Office props, carpet tiles and HUD icons come from the level-builder sheet `assets/office-sheet.webp`.
`python3 tools/build_tiles.py` (needs Pillow, numpy, scipy) cuts it into `src/tiles.js` (generated, embedded
images with footprints). `decor.js` builds walls, windows, carpet and stairs from those tiles; `world.js` holds
obstacles, mezzanine tiers, gates and enemy stair routing. In `data.js`, `bank()` builds a cubicle row and `wall()`
builds an interior drywall run with doorways.
Menu art (logo, benefit emblems, item icons, stamp, TERMINATED notice) is cut from `assets/ui-sheet-*.jpg` by
`python3 tools/build_ui.py` into `src/uiart.js`. Internal ids (`styx`, `harpy`, `talos`, `siren`) are legacy keys only
and never shown to players.

## Design

The design bible (art direction, difficulty curve, per-floor plans, ability matrix and tileset sheet) is kept as a
shared doc outside the repo.
