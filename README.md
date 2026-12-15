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
| 1 Reception Lobby | Morning sun, navy carpet, reception island, turnstiles | Wet floors (you slide) | Interns |
| 2 Open-Plan Bullpen | Overcast daylight, teal carpet, cubicle maze | Cord tangles (halve dash), shredder spray, copier steam | Paper Clerks, Security |
| 3 Call Center | Afternoon light, burgundy carpet, glass booths | Acoustic fields, falling ceiling tiles | HR Reps |
| 4 Executive Suite | Storm skyline, crimson carpet, boardroom | Server-cable fire lines, ceiling tiles, fire alarms | VP of Operations (boss) |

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

Punch-card health (each lost HP punches a hole), coffee-cup dash meter, a TIME WORKED clock that flips to OVERTIME
after two minutes on a floor, Budget and Tickets solved, and a light CRT scanline overlay.

## Code map

Classic scripts on a global `DD` namespace (works from `file://`): `util`, `data` (all tuning), `iso`, `input`,
`audio`, `fx`, `world`, `hazards`, `combat`, `player`, `enemies`, `interact`, `art`, `decor`, `sprites` (generated
pixel atlases), `render`, `ui`, `main`, `dev`. Internal ids (`styx`, `harpy`, `talos`, `siren`) are legacy keys only
and never shown to players.

## Design

The design bible (art direction, difficulty curve, per-floor plans, ability matrix and tileset sheet) is kept as a
shared doc outside the repo.
