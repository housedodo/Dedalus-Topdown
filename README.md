# Daedalus, Inc.: playtest build

A fast isometric action-roguelike set in a corporate Labyrinth. This is the first playable slice: tight combat,
five enemy roles, Updates (boons), Facilities' Blueprint choice and Heat. **Arena size is fixed for now.**

## Run it

Open `index.html` in a desktop browser. No build step, no server, no dependencies.
(`node tools/bundle.js out.html` produces a single self-contained file.)

## Controls

| Input | Action |
|---|---|
| WASD | Move (screen-relative) |
| Mouse | Aim |
| LMB (hold) | Light chain (3 hits, finisher is wide and hits hard) |
| RMB (hold, release) | Heavy. Full charge (ring flashes) = +60% damage, bigger arc, poise break |
| Space | Dash: 2 charges, i-frames, **cancels any attack**. Swing right after for a Dash Strike |
| Q / E | Stapler volley / Escalate (shove, stagger, deletes enemy bullets) |
| P / Esc, M | Pause, mute |
| `` ` `` | Dev panel: god mode, hitboxes, time scale, spawn any enemy, skip floor, give Updates, Heat |

## What to look at while playtesting

- **Dash rhythm:** dash → light swing = Dash Strike. Dash cancels startup and recovery. Is it too generous or too stingy?
- **Telegraphs:** every enemy attack draws its danger shape on the floor and fills as it winds up.
- **Poise:** Talos and the VP shrug off light hits. Heavy attacks and Escalate break poise.
- **Siren:** tethered allies are shielded. Kill the Siren and the shields drop.
- **VP of Hunting:** its line charge stuns it when it hits a wall. Bait it, then punish.
- **Heat / Blueprints:** the between-floor desk is where run-level risk and reward lives.

## Architecture

Classic scripts on one `DD` namespace, so it opens from `file://`. Simulation is flat 2D in tile units; isometric is
only a render projection (`iso.js` + `render.js`).

| File | Job |
|---|---|
| `src/data.js` | **All content and tuning**: player, weapon frame data, enemies, floors, waves, Updates, Blueprints |
| `src/player.js` | Player state machine (free / attack / charge / dash), stat sheet built from Updates |
| `src/enemies.js` | Enemy instances + one AI state machine per behaviour (`rusher`, `shooter`, `bruiser`, `buffer`, `elite`) |
| `src/combat.js` | Damage rules: hits, poise, shields, burn/slow, kills, projectiles |
| `src/hazards.js` | Coffee slow, fire alarm, shredder lane, scald |
| `src/world.js` | Arena, obstacles, circle-vs-rect collision |
| `src/main.js` | Run flow, wave Director, fixed 120 Hz sim step, camera |
| `src/render.js` | All canvas drawing; enemy silhouettes are the `SH.*` functions |
| `src/fx.js` / `audio.js` | Hitstop, shake, particles / synthesized sfx |
| `src/ui.js` / `dev.js` | DOM HUD and screens / tuning panel |

## Swap-out points

1. **Theme:** names, blurbs and palettes are in `data.js`; silhouettes in `render.js` (`SH.*`).
2. **Weapon:** add an entry under `weapons` (frame data), point `weapon:` at it.
3. **Enemies:** add a def under `enemies` (pick an `ai` and `shape`), then list it in a floor's wave `pool`.
4. **New behaviour:** add a state machine to `AI` in `enemies.js`.
5. **Floors:** `floors[]` holds layouts (center-relative obstacles), hazards, rules and waves.
6. **Shrinking floors:** set `run.shrinkPerFloor` (e.g. `2`) in `data.js`. Layouts are center-relative and are clipped as the arena shrinks.
7. **Updates:** `boons[]` are `mods` added to the player stat sheet. New effect = new stat key + one read in the game code.
8. **Risk system:** Heat is `run.heatThreat` plus the rarity and Budget bonuses. Replace it with any difficulty dial.
9. **Seeded runs:** all randomness goes through `DD.rand`; `DD.seed(n)` makes a run reproducible.
10. **Projection:** change `iso.js` and `render.js` to move to straight top-down. The sim doesn't care.


## Art pipeline
- `src/art.js` — characters: ink outlines, 3-tone cel shading, rim light, flowing cloth (`DD.art.shapes`).
- `src/decor.js` — baked environment per floor (carpet, walls, props, outer rooms) + obstacle drawing.
- `src/render.js` — layering, telegraphs, crescent slashes, projectile trails, additive glow, floor decals.

- Lighting: `render.js` draws a half-res dark lightmap (holes punched for player, enemies, projectiles, pillars, hazards). Shrink hook is now `shrinkPerFloor: 1.5` in data.js (set 0 to disable).

- Sprites: `src/sprites.js` is generated (base64 atlases, one row per animation) from the approved Gemini sheets via the codixel pipeline. `render.js` maps AI/player states to atlas rows (`enemyPose`); characters fall back to the vector shapes in `art.js` if an atlas fails to load. Zoom snaps to 0.5/0.75/1/2 so sprite pixels stay crisp.

## Floors (v5)
Four themed floors cycle: Styx Lobby (slowing ink pools, turnstiles), Labyrinth Bullpen (cubicle partitions, bull pillars, cable troughs), Siren Call Center (glass pods, lyre pedestals, sonic-ring alarms), Tartarus Sky-Suite (lava-cracked marble, braziers, conference table, VP boss). Alarm hazards take a `theme` (fire/sonic/vent). 
Sprite atlases: empty-row gaps in VP charge and Talos slam frames were filled.

## v6: Overtime, destructibles, environment depth
- **Overtime:** standing in a Styx pool sets a 5s debuff that lingers after you leave (-20% swing speed, slower dash recharge, -12% move speed). HUD chip top-left, clock over the player's head.
- **Destructibles:** glass pods (4 HP) and desks (6 HP) are `brk` obstacles. Light/heavy swings, Stapler, Escalate, sonic rings and the VP's charge all damage them. Shattering a pod cuts nearby enemies. Cracks grow with damage.
- **Environment depth:** bevelled tiles, marble veining + window sheen, carpet fibre and foot-traffic wear, painted lanes / acoustic ripples / floor stencils, wainscot panels, wall light cones and floor-AO, window light shafts, cast + contact shadows for every obstacle, per-floor lightmap tint and drifting atmosphere (mist, dust, embers), reflections on marble.

## v7: chaos, moods, living world
- **Chaos:** every floor visit is rearranged: obstacles nudged/resized/rotated, pools and hazards jittered, random scatter props, noise-driven tile tone, random grime, cracks, litter clusters, irregular wall features, broken lane paint, dead/flickering lights. Nothing sits on a grid.
- **Moods:** each floor has three colour grades picked at random per visit (e.g. Styx: Drowned / Sickly Neon / Pale Morgue; Tartarus: Ember / Ashfall / Blood Moon) driving lightmap tint, grade, fog, motes. `DD.render.moodName` exposes the pick. Plus film grain.
- **Interactive world** (`src/interact.js`): litter is physical (kicked by actors, blown by gusts and blasts); flickering tubes and screens; drips, wall sparks, lava pops, river ripples; ferryman boat on the middle Styx channel. Scatter props (all breakable, marked by a floating diamond): toner copier (ink cloud), server rack (shock burst, chains), water cooler (flood slows enemies, shorts servers), fuel drum (explosion + fire, chains), crates (cover).

## v8 — gentler, more office, exits & coffee
- **More life / easier:** 10 HP (was 6), longer hit-invulnerability, slower threat growth, slower enemy attack cadence, Security Guard slam does 1 dmg.
- **Normal people:** enemies are now office staff — Intern, **Karo Kevin** (plaid-shirt ranged guy, replaces the harpy), HR Rep, Security Guard, VP of Operations. Intern/Kevin/VP sprites are procedurally generated pixel people (simpler than the earlier hand-art ones).
- **Blue player:** blue shirt, navy trousers.
- **System updates & services** replace patents (slots: System Update / Service; tags Network / Thermal / Policy / Perk); HUD shows Budget and **Tickets solved**.
- **Exits:** clearing the last wave opens a glowing EXIT door (edge arrow if off-screen). Walk in to pick your system update, then the next floor.
- **Coffee machine** (one per floor, 2 charges): press **F** next to it for +3 HP.

### v8b — bland office pass
- New hand-drawn sprite sheet (player, intern, paper clerk, security, HR, VP) replaces the procedural people; the plaid-shirt "Karo Kevin" is now the Paper Clerk.
- Removed the Styx slow pools (and the Overtime trigger with them), boat, Greek-key rug/labyrinth inlay, lava cracks, lyres and braziers. Floors renamed Reception Lobby / Open-Plan Bullpen / Call Center / Executive Suite; title is "Downsized, Inc."
- **Stevie's Burger Joint** (lunch break) opens after every second floor: spend Budget on burgers (+4 HP), a Super-Size Combo (+2 max HP), daily-special system updates, and swappable weapons (Fire Extinguisher: slow/heavy, Ring Binder: fast/light).
- Stevie's Burger Joint replaces the IT shop; sprites rebuilt from the 16-bit sheet (real run/prep/attack/hit frames, painted floor shadows and fringe removed so they sit in the world's lighting and shadows).
- Sprites rebuilt again from the 12-frame sheet: 2 idle, 4 run, 2 prep, 2 attack, dodge and hit frames; enemies and the Paper Clerk now play a proper hit reaction when staggered.
