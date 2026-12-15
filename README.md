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
| LMB (hold) | Primary weapon light chain: 3 hits, the finisher is wide and knocks back |
| RMB (hold, release) | Primary weapon heavy (charge, guard, spin or yank, depending on the weapon, see below) |
| Space | Dash: 2 charges (coffee cups), invincible, cancels any attack. Swing right after for a Dash Strike |
| Q / E | Utility (Stapler volley or Coffee Thermos lob) / Escalate (shove, stagger, deletes enemy projectiles) |
| F | Swap with a weapon lying on the floor, use the coffee machine (+3 HP, 2 uses per floor), drink from a water cooler (+1 HP), or, in the breakroom, buy coffee / order at the counter |
| P / Esc, M | Pause folder, mute |
| ↑ ↓ Enter, 1–3 | Menus, save slots, Performance Review cards |

Space, Q, E and F can be rebound in the Employee Handbook.
| `` ` `` | Dev panel: god mode, hitboxes, time scale, spawn enemies, skip floor |

## Menus and flow

```
title ─START SHIFT─▶ time-card slot ─▶ floor ⇄ pause folder ─resign─▶ title
  │                                    floor ─exit─▶ Performance Review ─▶ breakroom (walkable) ─elevator─▶ floor plan ─▶ next floor
  ├─RESUME WORK─▶ slot ─▶ start of the saved floor (or the breakroom, if saved there)
  ├─EMPLOYEE HANDBOOK (audio channels, key rebinding, pixel scale, CRT filter)
  ├─PERSONNEL FILES (Corporate Perks bought with banked tickets, staff dossiers, benefits catalogue, service record)
  └─CLOCK OUT (time card stamped, then the tab tries to close)
floor ─death─▶ TERMINATED notice with shift results ─▶ clock back in | main menu
```

- **Title**: the lobby at 5 PM in the rain behind the DYS-CORP: OVERTIME logo. A red APPROVED rubber stamp is the
  menu cursor; confirming thumps it down with ink spatter.
- **Save slots**: three punch-card time cards (Shift 1/2/3). The game autosaves at the start of every floor and on
  entering the breakroom; death
  or resigning clears the card and banks that shift's tickets.
- **Performance Review**: three benefits packages, one per line: Mobility (crimson), Offense (amber), Defense
  (teal). Headliners from the UI sheet: Coffee Refill (+25% dash recovery), Reinforced Poster Tube (+35% swing
  damage, more knockback), Lanyard Badge Pass (+2 max HP, 10% chance to shrug off a hit, first hit each wave
  blocked). **Re-route Review** rerolls all three for $25.
- **Pause folder**: Return to Desk, Inventory / Supplies, Performance Review (this shift's ledger), Settings,
  Resign to Main Menu.
- Saves, settings and meta progress live in `localStorage` (`dyscorp.slots`, `dyscorp.settings`, `dyscorp.meta`).

## Weapons

One primary (LMB / RMB) and one utility (Q). You start with the Rolled Poster Club and the Stapler. Other weapons
turn up as **pickups** on the carpet (always one on floor 1, then about every other floor: walk over, press F, your
old one drops in its place) or **behind Stevie's counter** in the breakroom.

| Weapon | Style | LMB chain | RMB | Notes |
|---|---|---|---|---|
| Rolled Poster Club | sweep | Fast 110–170° sweeps, 2–2.4 tiles | Charged swing, 2.8 tiles, big knockback | The starter. WHACK! on the finisher |
| Rolled Corporate Banner | banner | Huge 180–220° arcs, 3–3.3 tiles, slow | 250° sweep, 3.6 tiles, costs ½ coffee cup | Pushes crowds into walls |
| Heavy Stapler | stagger | Short (1.7 tiles), 2 damage, high poise damage, long hit-stop, recoil | 5-damage slam, 1.4 s stun, costs ½ cup | THUD! Best against guards and the VP |
| Clipboard Shield | guard | Light bashes | **Hold**: guard a 130° front arc (blocks melee, bats bullets back, walk at 45%). **Release**: shield bash. Guard in the last 0.18 s before a hit = perfect: COUNTER!, next swing ×2 | Guard costs stamina per blocked hit; empty = guard break |
| Tape Dispenser Flail | flail | Heavy 190–230° swings | Spin: hits all around you 3 times over 0.5 s, costs 1 cup | Crowd clearing |
| Corded Telephone | whip | Long thin lash, 3.4–3.8 tiles; the receiver end (last 30%) hits ×1.75: RING! | Yank: 4.2-tile lash pulls the target to you and stuns it | Pick off ranged clerks |

| Utility | Q | Cooldown |
|---|---|---|
| Stapler Volley | Fan of 3 staples (Batch Service adds more and pierce) | 3 s |
| Coffee Thermos | Lobbed at the cursor (max 6.5 tiles): 2 damage splash in 1.8 tiles, scalds (burn), stuns, breaks props | 5.5 s |

Heavy attacks that list a cup cost spend dash charges; with too little you still swing, "winded", at 60% damage.

### Combat feedback

- **Telegraphs**: enemy wind-ups and falling ceiling tiles draw a red dashed ring/zone that marches while the
  wind-up builds, then snaps to solid amber for the last 30% (dodge now).
- **Hit sparks** scale with the hit (spark → burst), with comic callouts **WHACK!** (sweeps, finishers, crits) and
  **THUD!** (stapler, shield, thermos), and POISE BREAK / COUNTER! / RING! text. Callouts are rate-limited.
- **Paper flurry** when you hit desks, cabinets and copiers, or paper-carrying clerks. **Daze stars** circle stunned
  or staggered enemies. **Steam** rises from hot coffee: thermos splashes, the coffee machine, healing.

## Breakroom: Stevie's Burger Joint

After every floor's Performance Review you walk into a small diner (18 x 18 tiles, checkerboard floor):

- **Coffee vending machines** (F): $10, +3 HP right away, with steam and a heal sparkle. Refuses if you are full.
- **Stevie's counter** (F) opens the lunch menu:
  - `[ BUY COFFEE ]` $10 (heal 3 HP) · `[ ORDER LUNCH ]` $25 (+1 max HP, heals 1) · `[ BUY DONUT ]` $12 (+6% move
    speed, up to 3 a shift). Repeatable.
  - **Daily specials**: two benefits you don't own ($30 / $55 / $85 by rarity).
  - **Behind the counter**: one primary and one utility you don't carry ($45–60).
  - Every purchase shows the stat change (e.g. `HP 6/10 → 9/10`, `SPEED +0% → +6%`). Not enough budget: the button
    shakes, the line turns red ("INSUFFICIENT FUNDS — $10 short.") and Stevie says something dry.
- **Stevie** (sailor beanie, glasses, apron) works behind the counter: wipes it, grills, stares into space; greets
  you when you come close, serves and gives a thumbs-up when you buy, and has lines for browsing, buying, being
  broke and leaving.
- **Elevator** (the glowing ring by the plants): on to the floor plan choice, then the next floor.

Numbers are scaled to the 10-HP game: the sheet's "heal 5" would be half a health bar here.

### State machine

```
IN_FLOOR (G.phase 'floor', G.state 'run')
   └─ objective done + waves cleared → exit → G.toReward()        G.state 'reward'
        └─ pick a benefit → DD.breakroom.enter()                  BREAKROOM_SHOP: G.phase 'breakroom', G.state 'run'
              ├─ F at a vending machine → breakroom.buyCoffee()   (cost check → deduct → heal → FX; HUD reads P.hp / P.sev live)
              ├─ F at the counter → breakroom.openCounter()       G.state 'shop' (sim paused, lunch menu open)
              │     └─ purchase(item): block? → funds? → P.sev -= cost → item.buy() → stat diff → back to 'run' on leave
              └─ walk into the elevator → breakroom.leave() → G.toBlueprint()   G.state 'blueprint'
                    └─ choose a floor plan → G.floorN++ → G.loadFloor()       NEXT_FLOOR (G.phase 'floor')
```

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
icons for the equipped primary (M1), utility (Q) and Escalate (E). Bottom right: BUDGET $000 and TICKETS solved/total for the floor. Boss bar with
hazard stripes. CRT scanlines and aperture grille (toggle in the Handbook).

## Code map

Classic scripts on a global `DD` namespace (works from `file://`): `util`, `data` (all tuning), `iso`, `input`,
`audio`, `fx`, `world`, `hazards`, `combat`, `player`, `enemies`, `interact`, `loot` (weapon pickups, F-to-use
fixtures), `breakroom` (lunch break: room, Stevie, purchases), `art`, `decor`, `sprites` (generated pixel atlases),
`uiart` (generated UI art), `render`, `ui` (HUD + in-run screens incl. the lunch menu), `menus` (front end, saves,
settings, meta progression), `main` (run state machine), `dev`.

**Weapon schema** (`data.js` → `weapons`): `{ name, style, icon, arc: [rgb, rgb], cost, desc, light: [frame×3],
heavy: frame, dashStrike }`. A frame is `{ startup, active, recover, range, arc, dmg, lunge, kb, hitstop, shake,
poise, hitstun }` plus optional `callout` ('whack'|'thud'), `paper` (sheets on hit), `recoil` (tiles pushed back),
`sweet: { from, mul, text }` (whip tip), and on heavies `fullMul`, `fullRange`, `stamina` (dash cups), `ticks`
(spin hits). `style` picks the RMB behaviour: sweep/banner/stagger = charge, `guard` = hold to block (`guard: { arc,
moveMul, perfect, counter, counterMul, cost }`), `flail` = spin, `whip` = sweet spot + yank (negative `kb` pulls).
**Utilities** (`utilities`): `{ name, kind: 'volley'|'lob', icon, cost, cd, ... }`. To add a weapon: add an entry,
cut an icon in `tools/build_ui.py`, done: pickups and the counter roll from these tables. Old saves map retired ids
through `weaponAlias`.

**Breakroom data** (`data.js` → `lunch`, `breakroom`): prices, heal/max-HP/speed amounts, stock counts, Stevie's
lines, and the room layout (props with `use: 'vending'|'counter'` are interactable).

Office props, carpet tiles and HUD icons come from the level-builder sheet `assets/office-sheet.webp`.
`python3 tools/build_tiles.py` (needs Pillow, numpy, scipy) cuts it into `src/tiles.js` (generated, embedded
images with footprints). `decor.js` builds walls, windows, carpet and stairs from those tiles; `world.js` holds
obstacles, mezzanine tiers, gates and enemy stair routing. In `data.js`, `bank()` builds a cubicle row and `wall()`
builds an interior drywall run with doorways.
Menu art (logo, benefit emblems, item icons, stamp, TERMINATED notice), weapon icons, hit-spark/callout/paper/heal
sprites, the breakroom props and Stevie's frames are cut from `assets/ui-sheet-*.jpg` by
`python3 tools/build_ui.py` into `src/uiart.js`. Internal ids (`styx`, `harpy`, `talos`, `siren`) are legacy keys only
and never shown to players.

## Design

The design bible (art direction, difficulty curve, per-floor plans, ability matrix and tileset sheet) is kept as a
shared doc outside the repo.
