# Deadalus: Overtime — playtest build

A fast isometric action-roguelike set in a bright 1990s office tower. You have been let go, and you fight your way
up four floors of coworkers to the executive suite. When you go down, the Exit Interview pays your severance and you
start again from the Sub-Basement Mailroom, a little better equipped. Plain office, no fantasy: interns, clerks,
security, HR, four managers and a VP.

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
| RMB (hold, release) | Primary weapon heavy (charge, guard, spin or yank, depending on the weapon) |
| Space | Dash: 2 charges (coffee cups; upgrades cap at 3), invincible, cancels any attack. Swing right after for a Dash Strike |
| Q / E | Utility (Stapler volley or Coffee Thermos lob) / Escalate (shove, stagger, deletes enemy projectiles) |
| F | Use whatever the prompt shows: swap weapons, coffee machine, water cooler, Stevie's counter, Mailroom desks, side doors, crates, terminals |
| P / Esc, M | Pause folder, mute |
| ↑ ↓ Enter, 1–4 | Menus, save slots, Performance Review cards, desk windows |
| `` ` `` | Dev panel: god mode, hitboxes, time scale, spawn enemies, skip floor |

Space, Q, E and F can be rebound in the Employee Handbook.

## A shift, start to finish

```
title ─▶ time-card slot ─▶ SELECT EMPLOYEE ─▶ SUB-BASEMENT MAILROOM ─freight elevator─▶ Floor 1 … Floor 4
                                                     ▲                                       │ waves → floor boss → exit door
                                                     │                                       │   (+ maybe a Supply Closet / Server Room door)
                                                     │                                       ▼
                                                     │                Performance Review ─▶ Stevie's Burger Joint ─elevator─▶ floor plan ─▶ next floor
                                                     │                                       │
                                                     └──── EXIT INTERVIEW ("YOU'RE FIRED") ◀─┘ HP 0: severance and commendations banked
```

- **Title**: the lobby at 5 PM in the rain. A red APPROVED rubber stamp is the menu cursor.
- **Select Employee**: every new shift picks who clocks in (male or female employee; ← → or hover, Enter or click).
  The pick is saved with the time card and preselected next time; the HUD ID photo follows it.
- **Save slots**: three punch-card time cards. Autosave at the start of every floor and on entering the breakroom.
- **Main menu**: Start Shift, Resume Work, Employee Handbook (audio channels incl. music, key rebinding, pixel scale,
  CRT filter), Personnel Files (Career Ledger, staff dossiers, benefits catalogue, service record), Clock Out.
- **Pause folder**: Return to Desk, Inventory, this shift's Performance Review ledger, Settings, Resign.
- Saves, settings and the career ledger live in `localStorage` (`dyscorp.slots`, `dyscorp.settings`, `dyscorp.meta`).

## The Sub-Basement Mailroom (meta progression)

Every shift starts here. The Exit Interview pays two currencies that carry over between shifts:

| Currency | Earned from | Spent at |
|---|---|---|
| **SEVERANCE_PAY ($)** | $25 per floor cleared, $1 per kill, 20% of the Budget you earned, $40 per manager | Severance Desk, Stevie |
| **COMMENDATIONS (★)** | 1 per floor, 2 per manager, 1 per floor finished under par | Commendation Board, IT Guy |

| Desk | Sells |
|---|---|
| **Severance Desk** (clerk) | Permanent upgrades, cost rises per rank: Dental Plan (+1 max HP), Ergonomic Shoes (+4% speed), Union Card (+8% damage), Expense Account (+$20 starting Budget), Coffee Club Card (coffee and coolers heal +1), Company Thermos (+1 dash charge) |
| **Commendation Board** | Starting primary for the next shift: Rolled Poster Club, Heavy Stapler (3 ★), Corded Telephone (6 ★) |
| **Stevie, day off** | Permanent lunch-break buffs: Free Refill, Combo Upgrade, Bagged Lunch (+1 max HP), Employee Discount (-20% at the counter) |
| **IT Guy** | Run modifiers, unlocked with ★, switched on or off before a shift. Each makes the shift harder and pays more severance: Firewall Down (+30% enemies), Legacy Hardware (slower dash recharge), Surprise Audit (par -25%), Admin Rights (random benefit, -2 max HP), Escalated Ticket (bosses +40% HP). From Supervisor, **Quarterly Targets**: Coffee Shortage, Hostile Takeover (more elites), Back-to-Back Meetings, Budget Cuts |

**Job titles** come from lifetime floors cleared: Intern 0 → Associate 4 (weapon variants at the Commendation Board)
→ Senior Associate 12 (combo upgrades show up more often) → Supervisor 24 (Quarterly Targets) → Manager 40 → Director 70.
**Weapon variants** (4 ★ each, one per weapon switched on): Laminated Poster, Vinyl Banner, Long-Reach Stapler, Steel
Clipboard, Packing Tape, Speakerphone. **Memos** sometimes lie on a floor's carpet ([F] to read); read memos are filed
in Personnel Files > Service record.

## Departments, rooms and the extra systems (`src/systems.js`)

- **Departments**: every System Update belongs to HR, IT, Facilities, Finance or Legal. Two or three from one
  department add a set bonus; one from each of two departments unlocks that pair's **combo upgrade** (10 in all) in reviews.
  - HR, *Written Up*: hits stack write-ups, three = **Terminated** (bonus damage, may heal or pay).
  - IT, *Packet Loss*: hits can jump to nearby enemies.
  - Facilities, *Slam*: knock enemies into furniture; broken props hit harder.
  - Finance, *Interest*: Budget you hold adds damage; crits and kills pay.
  - Legal, *On Hold*: stuns, reflected bullets, payouts on Close Calls.
- **Close Call**: get hit while dashing through it: a beat of slow motion and a dash charge back.
- **Finishers**: the last swing of a light chain hits harder; heavies and finishers freeze and shake longer.
- **Next-floor preview**: each Facilities card names what the next floor's exit pays (a department review, a Budget
  bonus, a health plan or a guaranteed combo) and its room type. The reward badge floats over the exit door.
- **Room types**: All-Hands Meeting (outlast 40 s, +1 upgrade), Fire Drill (exit within 15 s: +$40, heal 2), Surprise
  Audit (no damage: +1 upgrade).
- **Stay Late**: [F] at the open exit shuts it for one more wave in overtime (Budget x1.4). Survive it: +1 upgrade, +$40.
- **Fire alarm**: a red box on a wall. [F] turns the sprinklers on for 7 s: everyone slows down and the carpet gets wet.
- **Elites**: some staff turn up as a Middle Manager (speeds up and shields people nearby), Protected by Policy (light
  hits bounce off until a heavy, slam or Escalate voids it) or a Remote Worker (teleports away). They pay double Budget.

## Floors, the overtime clock and side rooms

A floor ends when every enemy is down: all its waves, then its manager (the boss). There are no other objectives.

| Floor | Look | Hazards | Waves | Boss | Par |
|---|---|---|---|---|---|
| 1 Ground Floor Atrium | Navy carpet, security line, reception, lounge | Turnstiles on a cycle, wet floors | 2 | **Linda**, Head of Reception | 2:30 |
| 2 IT Server Room | Rack hall behind a glass partition, NOC, repair bench | Cord tangles, steam alarms, sparking breaker boxes | 3 | **Gary**, Facilities Manager | 3:00 |
| 3 Call Center & HR Wing | Burgundy carpet, mezzanine, glass pods | Falling ceiling tiles, broadcasting arrays (sonic rings) | 4 | **Mrs. Kane**, Director of HR | 3:20 |
| 4 Software Dev & QA Labs | Cubicle field, hardware lab, glass meeting room | Cable fire lines, ceiling tiles, fire alarms | 3 | **Mr. Sterling**, VP of Hunting | 3:40 |

- **Exit door**: each floor picks a door on a back wall when it loads. It shows shut with a red EXIT sign until the
  boss is down, then opens. Stand on its mat to leave.
- **Par**: the clock counts down from the floor's par. Finish under it and the exit pays a Budget bonus
  (10 + 0.3 per second left), plus a commendation.
- **MANDATORY OVERTIME**: past par the lights go red, the music speeds up, spawns get faster and denser, security
  sends reinforcements every 7 s, and Budget drops are doubled.
- **Route map**: after each floor's review a Slay-the-Spire-style map offers three stops before the next floor: the Burger Joint (always) plus two of Casino / Server Room / Supply Closet (keys 1-3 or click). The whole run's map is rolled up front. Side rooms no longer appear as doors on the floors.
  - **Supply Closet**: $15 to Jimmy. Pry the crate: cash and one of two closet perks, or a 35% chance of an ambush
    first.
  - **Server Room**: jack into the terminal for one of two epic exploits. Each comes with **Red Tape**, a debuff that
    lasts 2 floors.
  - **Casino** (floors 2-4, 30% chance, free to enter): your Budget is the stake. Play **Overtime Slots** (three reels,
    returns about 93%) or **Blackjack** (6:5 on naturals, no splits, about a 2.4% house edge with sensible play, about 7%
    if you play like the dealer). Three risks: the house edge itself; **Pit Boss attention** (every dollar you win raises
    a meter, at 100 Security storms the room and you must clear the wave before the exit works again); and **the loan**
    (when you are broke you may borrow $50, the door collects $75; what you cannot pay becomes Garnished Wages, -40%
    Budget from tickets for 2 floors). A 777 or a 3-hand blackjack streak pays a VIP Update: pick one of two rare or epic
    System Updates. Keys in the games: Space spin/deal, B bet, M max, 1-4 chips, H/S/D, L loan, E leave.

Every floor is a 30 × 30 tile plate with low cut-away walls at the front and the carpet fading out beyond them; layouts
are randomly mirrored. Floors are randomly furnished with interactive props:
- **Swivel chairs**: hit or dash into them and they roll, bounce and bowl through enemies (3+ in one roll: STRIKE!).
- **Water coolers**: [F] for +1 HP, or smash them into a slip puddle.
- **Filing cabinets**: destructible cover that bursts into a paper storm.

## How the staff fight (`src/enemies.js`, tuning in `DATA.ai`)

- **Caught off guard.** A floor's first wave is already in the room when you arrive, busy: on the phone, getting
  coffee, dozing, or chatting in pairs. They notice you when you walk right up, when you stand in front of them with a
  clear line of sight (a yellow **?** fills first), or when they hear a swing or a fight nearby. A **!** and a short
  beat later they act, and they wake the people around them. Your first hit on someone still busy does double damage
  (**BLINDSIDED!**). Overtime wakes everyone.
- **Taking turns.** Only a few may wind up an attack at once: 2 on Floors 1-2, 3 on Floors 3-4, 4 deeper, +1 in
  overtime and at Heat 2+. Ranged wind-ups count as half. The rest wait a step further out, and interns sometimes
  fake a lunge. Bosses and the VP ignore the limit.
- **Surrounding you.** Interns and guards are given evenly spaced spots on a ring around you and walk round to them.
  They only attack from near their spot (or after 2.5 s of failing to reach it), so a crowd comes from several sides.
- **Shooters need a clear shot.** With a desk in the way they step to the nearest side spot that has one, or circle you.
- **Cornered backpedallers shove.** A shooter, IT Auditor or HR Rep pinned against a wall telegraphs a ring, shoves you
  back and slips out along the wall.
- **The HR Rep** shields the colleagues closest to you (the most hurt first) and runs from you toward the others.

## Bosses

| Boss | Phase 1 | Phase 2 (at half HP) |
|---|---|---|
| Linda (F1) | Throws visitor badges in fans from the front desk, rings the alarm for interns | Leaves the desk; guest-book slams down a line |
| Gary (F2) | Floor-buffer rushes that leave slip puddles, wrench swings | The buffer runs away on its own; he throws wet-floor signs |
| Mrs. Kane (F3) | Megaphone cone push, write-up adds (HR reps shield her), binder slam | MANDATORY TRAINING: expanding sound rings to dash through |
| Mr. Sterling (F4) | Briefcase charge (hits a wall: stunned), slam | Spin attacks, charge/slam chains, security backup |

Each boss gets an intro card, a boss bar, telegraphed attacks and a defeat pose left on the floor.

## Weapons

One primary (LMB / RMB) and one utility (Q). The starter primary comes from the Commendation Board. Others turn up as
pickups (walk over, press F) or behind Stevie's counter.

| Weapon | Style | LMB chain | RMB |
|---|---|---|---|
| Rolled Poster Club | sweep | Fast 110–170° sweeps | Charged swing, big knockback |
| Rolled Corporate Banner | banner | Huge 180–220° arcs, slow | 250° sweep, costs ½ cup |
| Heavy Stapler | stagger | Short, 2 damage, high poise damage | 5-damage slam, long stun, costs ½ cup |
| Clipboard Shield | guard | Light bashes | Hold to guard (bats bullets back); perfect guard = COUNTER! |
| Tape Dispenser Flail | flail | Heavy 190–230° swings | Spin, hits all around 3 times, costs 1 cup |
| Corded Telephone | whip | Long lash, receiver tip ×1.75 | Yank: pulls the target in and stuns it |
| Letter Opener | whip | 4 fast stabs that lunge, tip ×1.5 | Long lunging thrust |
| Rolled Newspaper | sweep | 4 fast, weak hits, paper everywhere | Wide paper-storm swing |
| Janitor's Mop | banner | Two drag-in sweeps, then a big shove | Huge sweep, big knockback |
| Office Putter | stagger | 2 slow swings, huge knockback | Charged drive: sends them flying |

| Utility | Q | Cooldown |
|---|---|---|
| Stapler Volley | Fan of 3 staples | 3 s |
| Coffee Thermos | Lobbed splash, scalds and stuns | 5.5 s |

**Combat feel**:
- Telegraph rings march red, then snap amber for the last 30%.
- Hits cost 40–60 ms of hit-stop and give a 1-frame white flash and a 2–3 px shake.
- Callouts read WHACK!, THUD!, COUNTER! and RING!, with paper flurries, daze stars and steam.
- The music follows the action: office muzak, combat, boss, then overtime.

## Breakroom: Stevie's Burger Joint

After every floor's Performance Review you step out of the lift into Stevie's Burger Joint, a painted set piece
(`breakroom`, 12 × 12 tiles at plate scale 0.6, so the cast is player-sized; see [docs/SET_PIECES.md](docs/SET_PIECES.md)): booths and diners on the left, the counter
and kitchen in the back, Stevie behind it, an officer on his break by the side counter.
- **Coffee vending machine** (F, the dark one by the window): $10, +3 HP. The **water cooler** by the bins: +1 HP once.
- **Stevie's counter** (F) opens the lunch counter window (Stevie in front of his kitchen, the menu board as cards,
  the specials as rows with gold price tags):
  - Coffee $10, Lunch $25 (+1 max HP), Donut $12 (+6% speed, up to 3 per shift).
  - Two daily specials (benefits you don't own).
  - One primary and one utility you don't carry.
- **Elevator** on the right back wall: on to the floor plan choice, then the next floor.

Stevie's day-off buffs from the Mailroom apply here (free first coffee, bigger combo, 20% off).

## HUD

- Top left: floor and location and a wave box (sized to its label).
- Top right: the par clock (OFF THE CLOCK, PAR TIME / UNDER PAR, then +mm:ss MANDATORY OVERTIME).
- Bottom left: ID badge, 10-segment HEALTH tag, coffee-cup dash charges and weapon diamonds.
- Bottom right: Budget and tickets.
- Also on screen: benefit and red-tape chips, the boss bar with hazard stripes, and optional CRT scanlines.

## Code map

Classic scripts on a global `DD` namespace (works from `file://`), in load order:

| Group | Modules |
|---|---|
| Core | `util`, `data` (all tuning), `tiles`/`uiart` (generated art), `iso`, `input`, `audio` (sfx + music states), `fx` |
| Simulation | `world` (arena, collision, wall door spots), `turnstiles` (sheet-10 gate units), `hazards`, `combat`, `player`, `enemies`, `bosses` |
| Interaction | `interact`, `loot` ([F] targets and prompts) |
| Rooms | `breakroom`, `props`, `sideroom`, `systems` (departments, rooms, elites, Stay Late, alarm, memos, ranks, variants), `hub` |
| Drawing | `art`, `decor` (baked room shell), `sprites`, `players` (the playable looks), `render` (depth-sorted frame) |
| Screens and flow | `ui` (HUD, in-run screens), `menus` (front end, saves, career ledger), `main` (run state machine), `dev` |

- **[docs/SYSTEMS.md](docs/SYSTEMS.md)**: data schemas, state machine and transitions, and implementation steps for
  the meta hub, overtime clock and side rooms, props, bosses, and combat feel/music.
- **[docs/VISUAL_QA.md](docs/VISUAL_QA.md)**: the visual QA audit (defects by severity with fixes), coordinate
  reference and the repeatable checklist.

**Weapon schema** (`data.js` → `weapons`): `{ name, style, icon, arc, cost, desc, light: [frame×3], heavy: frame,
dashStrike }`. A frame is `{ startup, active, recover, range, arc, dmg, lunge, kb, hitstop, shake, poise, hitstun }`
plus optional `callout`, `paper`, `recoil`, `sweet`, and on heavies `fullMul`, `fullRange`, `stamina`, `ticks`.

**Art pipeline**:
- `python3 tools/build_tiles.py` (Pillow, numpy, scipy) cuts `assets/office-sheet.webp` into `src/tiles.js`.
- `python3 tools/build_ui.py` cuts `assets/ui-sheet-*.jpg` (menus, weapons, FX, breakroom, Mailroom, bosses, props,
  overtime UI) into `src/uiart.js`.
- `python3 tools/build_set.py NAME [NAME ...]` builds a painted set piece (atrium = Floor 1, servers = Floor 2,
  callcenter = Floor 3, qalabs = Floor 4, mailroom = the hub, breakroom = Stevie's Burger Joint) from `assets/sets/NAME-mockup.webp` into
  `src/sets/NAME.js`: it paints out the regions in `NAME-clean.json` (people, mock HUD), cuts the props listed in
  `NAME-props.json` into depth-sorted sprites and writes collision, doors and interactives.
  `python3 tools/build_interactives.py` cuts sheet 16 (doors, elevator, breakers, racks, turnstiles) into
  `src/sets/interactives.js`. The style guide for new mockups and the step-by-step worksheet (with `tools/set_grid.py`,
  `tools/set_shot.js`, `tools/set_compare.py`, `tools/set_shift.py` and `tools/fix_sign_letter.py`) are in
  [docs/SET_PIECES.md](docs/SET_PIECES.md).
- `python3 tools/build_player_sheet.py assets/sheets/player-sheet-05.webp male` (and `player-sheet-06-female.webp
  female`) turns a player animation sheet (4 rows x 6 labelled cells on magenta: idle, run, attack, dash/slide/hit)
  into `assets/players/NAME.png` + `.json` (atlas: idle 6, run 6, slash 6, dodge 3, hit 3, with per-frame grip
  points), the idle portrait strip and the HUD ID photo, and regenerates `src/players.js`. The letter opener and keys
  baked into every frame are cut out, so the equipped weapon is drawn in the hand instead; a frame whose grip the
  detector gets wrong is pinned in the tool's `FIX` table. `python3 tools/build_select_backdrop.py` turns
  `assets/sheets/select-employee-mockup.webp` into the SELECT EMPLOYEE backdrop and pointer (`src/selectart.js`).
- `python3 tools/build_boss_linda.py [--debug DIR]` cuts boss sheet 07
  (`assets/sheets/boss-linda-sterling-sheet-07.jpg`, 4x4 labelled cells on magenta) into Linda Sterling's 16 frames,
  keys the magenta to alpha, scales them to the floor's art scale with a floor anchor per frame (desk frames share
  her seat), builds the empty-desk prop she leaves behind and writes `src/bossart.js` (`DD.bossArt.linda`). Phase 1
  (frames 01-08) runs from behind the reception desk: alarm 02-04 calls interns, throws 05-07, duck 08 for cover
  (damage taken drops to 30%). At half health she ducks and vaults the counter into phase 2 (09-12: megaphone cone,
  paper cyclone, briefcase charge, 13 when she hits a wall); 14-15 are her fall and corpse, 16 the rage callout.
- `python3 tools/build_it_heavy.py [--debug DIR]` cuts sheet 08 (`assets/sheets/it-workers-heavy-sheet-08.webp`, 6x4
  cells under a title bar) into one atlas laid out like the sheet (`src/itheavy.js`, `DD.spriteData.it_heavy`): frame
  i at column i % 6, row floor(i / 6), one cell size and one foot-baseline anchor [0.5, 0.95]. Frames 0-11 are the
  Server Closet Clerk's CRT throw, 12-23 the Sysadmin's keyboard smash. The clips (frames, ms per frame, loop or
  one-shot, event frames) are in `src/data.js` under each enemy's `anim`; enemies.js steps them on the sim clock
  (`DD.enemies.anim`), the CRT leaves the hand on frame 6 and the keyboard lands (AoE, debris, shake) on frame 17.
  The flying monitor is cut out of frames 6-8 and frame 7's monitor is the CRT projectile's art. Cell rects on
  both boss and IT sheets come from the grid lines (`tools/sheetgrid.py`), not from the image size.
- `python3 tools/build_gates.py [--debug DIR]` cuts sheet 10 (`assets/sheets/turnstile-gates-sheet-10.webp`, 4x3
  labelled cells, grid lines found by `tools/sheetgrid.py`, which falls back to brightness where the lines are magenta
  too) into `src/gateart.js` (`DD.gateArt`): each of the 12 frames as a near and a far half of one size and one anchor
  (the floor under the lane centre), keyed, glass kept see-through, magenta spill taken out, scaled to the floor art.
  The Atrium's turnstile rows are these units now (`assets/sets/atrium-props.json` `gates[].unit`; the painted
  pedestals and flaps are painted out). `src/turnstiles.js` runs them: anyone (player or non-boss enemy) within 2
  tiles opens a lane, 01-02-03-04 at 80 ms, passable from 04; it holds on 05 while anyone is near and closes 0.6 s
  after the last one leaves, 06-07-08-01 at 90 ms, solid again from 07, and never on someone in the lane. The two
  halves are separate depth items, so whoever walks through sorts between the cabinets. Frames 09-12 (single
  pedestals, lockdown, broken) are cut but not used yet.
- `python3 tools/build_lunch_backdrop.py` cuts the kitchen behind Stevie's portrait in the lunch counter window out of
  the breakroom mockup into `src/lunchart.js`.
- Internal enemy ids `styx`, `harpy`, `talos`, `siren` are legacy keys only and never shown to players.

## Testing

```
node tools/qa/run.js
```

Runs the room, y-sort, HUD-fit, floor, exit, one-press, smoke, layout, held-weapon, systems and full-career checks in a headless browser (needs
Playwright with Chromium). See [docs/VISUAL_QA.md](docs/VISUAL_QA.md#3-repeatable-verification-checklist).

## Design

The design bible (art direction, difficulty curve, per-floor plans, ability matrix, systems) is kept as a shared doc
outside the repo.
