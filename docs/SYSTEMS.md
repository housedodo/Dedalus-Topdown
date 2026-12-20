# Systems: schemas, state machines, implementation

How the five gameplay pillars of *Deadalus: Overtime* are built, and how they plug into the HUD, floor progression and
Stevie's breakroom. Every number lives in `src/data.js`; the modules only read it.

1. Meta-progression: the Sub-Basement Mailroom (`hub.js`)
2. Overtime clock and side rooms (`main.js`, `sideroom.js`)
3. Interactive office props (`props.js`)
4. Floor bosses (`bosses.js`)
5. Combat feel and music states (`combat.js`, `fx.js`, `audio.js`)

---

## 1. Run-level state machine

Two variables drive the game. `G.state` says which screen owns input. `G.phase` says what kind of room the simulation is
running.

| `G.state` | Meaning | Simulation |
|---|---|---|
| `title` | Front end (menus.js) | Attract mode only |
| `run` | Walking around a room | Running |
| `paused` | Pause folder | Frozen |
| `reward` | Performance Review cards | Frozen |
| `shop` | Stevie's lunch menu | Frozen |
| `desk` | A Mailroom desk window | Frozen |
| `blueprint` | Floor plan choice | Frozen |
| `dead` | Exit Interview | Frozen |

| `G.phase` | Room | Clock |
|---|---|---|
| `hub` | Sub-Basement Mailroom | Off |
| `floor` | One of the four combat floors | Par countdown, then overtime |
| `side` | Supply Closet or Server Room | Off |
| `breakroom` | Stevie's Burger Joint | Off |

```
title ─START SHIFT / slot─▶ HUB ──freight elevator──▶ FLOOR n ──────────────────────────────┐
  ▲                         ▲  │ [F] desk ⇄ state 'desk'        │ waves → BOSS → exit        │
  │                         │  │                                ▼                            │
  │                         │  │                      exit door opens (+ side doors)         │
  │                         │  │                     ┌──────────┴───────────┐                │
  │                         │  │                     ▼                      ▼                │
  │                         │  │              SIDE (closet/server)    walk out of the exit   │
  │                         │  │                     └──────────┬───────────┘                │
  │                         │  │                                ▼                            │
  │                         │  │                     state 'reward' (Performance Review)     │
  │                         │  │                                ▼                            │
  │                         │  │                     BREAKROOM ⇄ state 'shop'                │
  │                         │  │                                ▼ elevator                   │
  │                         │  │                     state 'blueprint' → floorN++ ───────────┘
  │                         │  │
  │                         │  └─ any phase: player HP 0 → state 'dead' (Exit Interview: payout banked)
  │                         └──────────── [ RETURN TO SUB-BASEMENT MAILROOM ] ◀─┘
  └──────────────────────────────────────── [ CLOCK OUT ] ◀─────────────────────┘
```

### Transitions in code

| From | Trigger | Call | To |
|---|---|---|---|
| title | slot picked | `menus.startNew(i)` → `hub.enter()` | hub / run |
| hub | stand on freight elevator 0.35 s | `hub.leave()` → `G.newRun()`, `hub.applyCareer()`, `menus.onShiftStart()` | floor 1 / run |
| floor | every wave cleared | `G.floorDone()` → `G.startBoss(def.boss)` | floor / run, director `boss` |
| floor | boss dead for 1.8 s | `G.placeExit()`: stop clock, open exit door, `sideroom.rollDoors()` | director `clear` |
| floor | [F] on a side door | `sideroom.useDoor(d)` → `sideroom.enter(kind)` | side / run |
| floor or side | stand on exit 0.35 s | `G.toReward()` | reward |
| reward | card picked | `breakroom.enter()` | breakroom / run |
| breakroom | [F] counter | `breakroom.openCounter()` | shop |
| breakroom | stand on elevator 0.35 s | `breakroom.leave()` → `G.toBlueprint()` | blueprint |
| blueprint | plan picked | `G.floorN++`, `G.loadFloor()` | floor / run |
| any | HP 0 | `menus.onDeath()`: `hub.payout()`, `hub.bank()` | dead |
| dead | Return to Mailroom | `hub.enter()` | hub / run |

### Director (combat-floor sub-machine, `DD.director.state`)

```
intro ─▶ fight (wave k: budgeted spawns, markers) ─▶ between (pause) ─▶ fight (wave k+1) … ─▶ boss ─▶ clear
                      ▲ overtime: spawnGap ×0.08, +4 alive, markers 0.6 s, reinforcements every 7 s
```

`clear` with no exit yet calls `G.floorDone()`: a floor ends when every enemy is down, with no other objective. That starts the boss once per floor, and a boss
already beaten (`G.bossBeaten`) goes straight to `placeExit()`.

---

## 2. Data schemas

### 2.1 Career ledger (persistent, `localStorage['dyscorp.meta']`)

```js
meta = {
  severance: 0,          // SEVERANCE_PAY ($) banked across shifts
  commend: 0,            // COMMENDATIONS (★)
  upg: { dental: 2 },    // Severance Desk ranks
  starters: { phoneCord: 1 }, starter: 'phoneCord',   // Commendation Board unlocks, next shift's primary
  stevie: { refill: 1 }, // Stevie's permanent lunch buffs
  itOwned: { audit: 1 }, itOn: { audit: 1 },          // IT Guy run modifiers: unlocked, switched on
  seen: {}, picked: {},  // Personnel Files: dossiers met, benefits ever picked
  record: { shifts, best, tickets, budget, vp, bosses, floors },  // Career Ledger tab; floors (lifetime) → job title
  memos: { m01: 1 },     // memos read on the carpet
  variants: { laminated: 1 }, variantOn: { posterClub: 'laminated' },  // Commendation Board weapon variants
  migrated: 1            // old saves: ticket bank → severance, old perks → matching upg ranks
}
```

### 2.2 Career catalogue (`DATA.career`)

```js
career: {
  payout:  { perFloor: 25, perKill: 1, budgetPct: 0.2, perBoss: 40 },  // Severance = sum × (1 + Σ active IT sev)
  commend: { perFloor: 1, perBoss: 2, underPar: 1 },
  upgrades: [{ id, name, icon, desc, base, max, mods?: StatMods, start?: number }],  // cost = base × (rank + 1)
  starters: [{ id: weaponId, cost }],
  stevie:   [{ id, name, icon, desc, cost }],
  it:       [{ id, name, desc, cost, sev, threat?, par?, bossHp?, startBoon?, mods?, rank?,  // rank 3 = Quarterly Target
               noCoffee?, elite?, room?, prices? }],
  ranks:    [{ name, floors, unlock? }],                 // job titles by lifetime floors (systems.rankIdx)
  variants: [{ id, weapon, name, cost, desc, mul?: {frameKey: x}, add?: {frameKey: n}, guard?: { perfectMul, counterAdd }, sweet? }],
  memoChance: 0.45, memos: [{ id, title, text }],
  lines:    { clerk: [], it: [], stevie: [], board: [] },
}
```

`StatMods` is any subset of the player stat block in `player.js` (`maxHp`, `maxHpPct`, `moveSpeed`, `lightDmg`,
`heavyDmg`, `dashCharges`, `dashRecharge`, `crit`, `staples`, `pierce`, `kb`, `sev`, `coffeeBonus`, …). Additive mods
stack. `hub.careerMods()` sums upgrades × rank, Bagged Lunch and active IT mods into `P.perkMods`.

### 2.3 Floors (`DATA.floors[]`, the pillar fields)

```js
{ id, name, size: { w: 30, h: 30 }, waves: [...],
  boss: 'linda',                                   // key into DATA.enemies, role 'Boss'
  par: 150,                                        // seconds; × G.parMul (Surprise Audit 0.75)
  props: { chairs: [3, 4], coolers: [1, 2], cabinets: [2, 3] },  // [min, max] interactive props
  tiers: [{ x0, y0, x1, y1, z, stairs: [...] }] }  // mezzanine; a tier spanning a whole back wall lifts that wall
```

### 2.4 Overtime (`DATA.overtime`)

```js
overtime: { bonusBase: 10, bonusPerSec: 0.3,       // under par: Budget += round(10 + 0.3 × seconds left)
            spawnGap: 0.08, extraAlive: 4, markerTime: 0.6, budgetMul: 2,
            reinforceEvery: 7, reinforce: ['intern', 'harpy', 'intern'] }
```

Run state: `G.par`, `G.clockAt`, `G.clockOff`, `G.overtime`, `G.runStats.underPar`.

### 2.4b Route map (`route.js`, `G.route`)
`G.route = [{opts:[k,k,k], pick}]`, one entry per gap between floors, rolled in `G.newRun` (`DD.route.roll`) and saved by `M.autosave`.
Flow: review → `G.toMap()` → `DD.route.open()` → pick → `breakroom.enter()` / `sideroom.enter(kind)` with `G.viaMap` set → leaving goes to
`G.toBlueprint()` (floor plan, heat, repairs) → next floor. `DATA.sideRooms.chance` is 0 so floors no longer spawn side doors.

### Combat pacing and field hygiene
Committed enemies (windup/lunge/slam/throw/cast/shove) only stagger from heavy/finisher/strike hits (or poise 3+), then are immune for the stagger time + 0.5 s.
Light swings need a fresh click; chains open at 55% of recovery. `W.move` sub-steps (≤ 0.15 tile) and `W.settle` revert any body found inside a solid or outside the room.
Gore, callouts, flashes and paper bursts are no-ops in `fx.js`; render fades any obstacle hiding the player or a living enemy.

### 2.5 Side rooms (`DATA.sideRooms`, `DATA.supplyRoom`, `DATA.serverRoom`)

```js
sideRooms: {
  chance: { supply: 0.5, server: 0.35, casino: 0.3 }, // floor 1 always rolls a Supply Closet; the Casino starts at floor 2
  supply: { cost: 15, ambush: 0.35, ambushBudget: 7, cash: [30, 70], perks: [Boon] },
  server: { floors: 2, exploits: [Boon], redTape: [{ id, name, desc, mods }] },
}
Boon = { id, name, icon, benefit: 'offense'|'defense'|'mobility', tag, rarity, desc, mods, heal? }
P.redTape = [{ ...redTapeEntry, left: floorsRemaining }]   // ticks down in stopClock(), saved with the run
```

**Casino** (`sideRooms.casino`, `casinoRoom`, `src/casino.js`, set piece `casino`). A third side room: `chance.casino` (floor 2+),
a door spot per set floor (`spots.casino`, floors 2-4 each name a bare wall stretch; `S.plan` skips kinds a set floor has no spot for).
Chips are Budget (`P.sev`). Slots: `slots.symbols` give weights and `pair` (first two reels) / `trip` multipliers; RTP is
sum over outcomes of p x pay, about 0.93 for the shipped table: re-run that sum if you touch a weight or a payout (jackpot is `jackpot: true`).
Blackjack: 6-deck shoe, dealer stands on all 17, naturals pay `bjPays` (1.2), double on two cards, no splits or insurance.
Risk loop: `heat.perProfit` per dollar won (losses cool by `coolPerLoss`); heat 100 calls `startAmbush` (a one-wave side-room ambush, then
`afterAmbush` resets heat to `heat.reset`); `loan` lets you borrow when below `min`; `settle()` runs on the way out and turns an unpaid
debt into the `garnish` red tape. VIP prize = `vip()`: pick 1 of 2 rare/epic boons not owned. The UI is one DOM overlay (`#casino`), art keys
`cas_*` in `assets/overrides/ui` (cards, symbols, reels, lever, chips; cut from generated sheets). The game freezes (`G.state = 'reward'`) while it is open.

The room layouts (`supplyRoom`, `serverRoom`, `casinoRoom`, `mailroom`, `breakroom`) are ordinary room defs. Their
`elevator: { wall: 'a'|'b', t }` puts the exit on a back wall (`W.exitFrom`).

### 2.6 Interactive props (`props.js`, world obstacles)

```js
obstacle = { kind: 'sprite', spr: 'swivel_a'|'cooler_b'|'cabinet_grey'|…, x, y, w, h, prop: 'chair'|'cooler'|'cabinet',
             brk, hp, maxHp, vx?, vy?, spin?, drunk?, draw?: fn }   // o.draw hands drawing back to props.js
wreck    = { spr, x, y, flip }                                         // floor sprite, no collision
hazard   = { type: 'wet', x, y, r, life: 12, nocone: true }           // smashed cooler puddle: slide + trip
```

### 2.7 Bosses (`DATA.enemies.<id>` with `role: 'Boss'`)

```js
linda: { name, role: 'Boss', ai: 'linda', hp, r, speed, poise, kbResist, hgt, title,
  boss: { floor, face, line, phase2: 0.5, p2, p2sub, frames: { pose: uiArtKey } },
  linda: { /* per-AI tuning: throwCd, badges, alarmEvery, adds, slamLen, ... */ } }
```

Runtime fields: `e.phase` (1 or 2), `e.pose` (picks `frames[pose]`), `e.whiteF` (frame number of the 1-frame white
flash).

### 2.8 Feel and music

| Setting | Value | Where |
|---|---|---|
| Hit-stop | 0.04–0.06 s (+0.01 on crit or poise break) | `combat.js` |
| Screen shake | 2–3 px (4 on crit or break) | `combat.js` |
| White flash | 1 frame (`e.whiteF = R.frameN + 1`) | `combat.js`, `render.js` |
| Music tracks | `muzak` 88 bpm, `combat` 132, `boss` 144, `overtime` 150, crossfaded | `audio.js` |
| Track choice | `musicState()` | `main.js` |

---

## 3. Implementation steps (module by module)

Each step only adds to existing modules, so the HUD, saves and breakroom keep working at every stage.

1. **Ledger first** (`menus.js`). Add `meta.severance/commend/upg/starters/stevie/itOwned/itOn`, migrate old saves and
   export `saveMeta()`. The Personnel Files tab becomes the read-only Career Ledger.
2. **Hub room** (`hub.js`, `data.js mailroom`).
   - The hub is a normal room def loaded through `W.load`.
   - NPCs are obstacles with `use` and `draw`. `loot.nearest` gives them [F].
   - `UI.showDesk(ctx)` renders every desk window from one card list.
   - `hub.applyCareer()` is the only place career numbers enter a run.
3. **Exit Interview** (`menus.onDeath`, `index.html #screen-dead`). Compute `hub.payout()`, bank it and show the rows,
   then route the retry button to `hub.enter()`.
4. **Par clock** (`main.js`, `ui.js`).
   - `loadFloor` sets `G.par`. `stopClock()` runs when the exit opens and pays the under-par bonus.
   - At `par` the director gets the overtime multipliers and `G.overtime` turns on the red grade, the banner and the
     ×2 Budget.
   - The HUD clock has four modes: off, par, ot and up.
5. **Side rooms** (`sideroom.js`).
   - `plan()` at floor load reserves door spots on the back walls; `rollDoors()` reveals them when the exit opens.
   - `enter(kind)` loads the room def with `G.phase = 'side'`. Its exit leads to the same `G.toReward()` as a floor.
   - Rewards are boon-shaped, so they save, stack and show in the HUD chips. Red tape is a timed mods list in
     `P.recompute()`.
6. **Props** (`props.js`). `spawnFloor(def)` places chairs near desks and cabinets along partitions; they are obstacles,
   so collision, bullets and depth sorting come free. Hooks: `swingHits` and `dashHits` from `player.js`, plus
   `onHurt`/`onBreak` from `world.js`.
7. **Bosses** (`bosses.js`). Per-boss AI goes in `enemies.AI`; `G.startBoss` spawns the boss and shows `UI.bossIntro`. Phase 2
   comes from HP; death leaves a corpse sprite and `bossBeaten`. The boss bar prefers role `Boss`.
8. **Feel and music** (`combat.js`, `audio.js`). Clamp hit-stop and shake, add the 1-frame white flash, and run the
   four music loops with per-track gain crossfades driven by `musicState()` every frame.
9. **Room shell and QA** (`world.js`, `decor.js`, `render.js`).
   - Exits are wall doors (`W.wallSpot`, `W.exitFrom`, `planExit`).
   - Back walls stand on full-length mezzanines (`W.wallBase`).
   - Fixtures sort against the player by closest point (`R.obstacleKey`).
   - Verified by `node tools/qa/run.js`; see [VISUAL_QA.md](VISUAL_QA.md).

10. **Run-shaping systems** (`systems.js`, `DD.sys`; data in `data.js`: `departments`, `tagBonuses`, `duos`,
    `floorRewards`, `roomTypes`, `stayLate`, `closeCall`, `fireAlarm`, `elites`). Hooks, one line each in the host module:
    - `combat.playerHit` → `sys.preHit` (Interest, crit ×(2 + critMul), critPay) and `sys.onHit` (write-ups, Packet Loss,
      On Hold). `damageEnemy` → `sys.eliteDamage` (policy, manager aura) and `sys.slamThreshold`. `killEnemy` → `sys.onKill`
      (killPay, elite ×2, Stay Late ×1.4). `hurtPlayer` → `sys.closeCall` (dashing with i-frames) and `sys.onPlayerHurt` (audit).
    - `enemies.spawn` → `sys.maybeElite`; the furniture splat → `sys.slamDmg` + `sys.onSlam`.
    - `main.js`: `loadFloor` → `sys.onFloorLoad` (reward from the chosen Facilities card, alarm + memo spots, Coffee
      Shortage); `placeExit` → `sys.onExitOpen` (audit, fire drill, Stay Late done); `toReward` → `sys.onExitReached`
      (drill, Budget / health rewards) then `review()` chains `G.bonusPicks`; `nextWave` repeats the last wave while
      `sys.holdWaves()` (All-Hands Meeting); `rollReview` → `sys.shapeReview` (department focus, combo card).
    - `loot.nearest/prompt/interact` → `sys.nearest/prompt/use` (fire alarm, memo, Stay Late).
    - `render.js` → `sys.drawGround` (alarm box, memo), `sys.drawTop` (zaps, sprinkler rain, exit reward badge),
      `sys.drawEnemy` (elite ring + tag, write-up pips, On Hold padlock).
    - `player.weapon()` → `sys.applyVariant` (cached merge of the switched-on variant). `hub.applyCareer` fills
      `DATA.variantOn`; `hub.activeMods` drops Quarterly Targets below the rank.
    - Verified by `tools/qa/systems.js`.

### Adding content

| To add | Edit |
|---|---|
| A Severance upgrade | One entry in `career.upgrades` (any `StatMods`) |
| An IT modifier | One entry in `career.it`; new effect keys need a read in `hub.applyCareer()` |
| A System Update | One `Boon` in `boons` with `tag` = a department id; new stat keys go in `player.blankStats()` and are read in `systems.js` |
| A combo upgrade | One entry in `duos` (`req: [deptA, deptB]`, `mods`) |
| A room type | One entry in `roomTypes` + its rule in `systems.js` (`onFloorLoad` / `onExitOpen` / `update`) |
| An elite modifier | One entry in `elites.mods` + its behaviour in `systems.update` / `eliteDamage` |
| A memo | One `{ id, title, text }` in `career.memos` |
| A weapon variant | One entry in `career.variants` (`mul` / `add` on frame fields) |
| A side-room perk or exploit | One `Boon` in `sideRooms.supply.perks` / `server.exploits` |
| A boss | Enemy def with `role: 'Boss'` + `boss{}`, an `AI.<id>` in `bosses.js`, frames cut in `tools/build_ui.py`, and `boss: '<id>'` on a floor |
| A prop type | A sprite in `tools/build_tiles.py` and a branch in `props.js` (`spawnFloor`, `onHurt`, `onBreak`) |

## Balance caps (player.js `P.recompute`, data.js)

Stats from boons, department sets, red tape and perks are summed, then clamped so nothing stacks past the design:
dash charges 3 (`player.dash.maxCharges`), crit chance 40%, shrug chance (`resist`) 25%, wave shields 2.
Dental Plan is capped at 3 ranks (also enforced when a career is loaded, so old saves with rank 4 or 5 count as 3).
Crits do 2x damage; Leveraged Position raises that to 2.5x (`critMul: 0.5`), not triple.
