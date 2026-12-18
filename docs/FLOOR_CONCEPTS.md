# Concept: more floors, more levels, more variety

Status: **design concepts only**. Nothing here is built. Each concept is written so it can be handed to an artist
(see `GEMINI_DESIGN_BRIEF.md`) and then built with the set-piece pipeline (`docs/SET_PIECES.md`).

Today's run: 4 floors (Atrium, IT Server Room, Call Center & HR Wing, Software Dev & QA Labs), one boss each (Linda
Sterling, Gary, Mrs. Kane, Mr. Sterling), with the Mailroom as the hub and Stevie's Burger Joint between floors.

## Design rules we keep

1. **One idea per floor.** A floor is a place with one rule that changes how you fight (the server room: breakers; the call center: arrays to shut down; QA: rigs).
2. **Every floor leans on a department.** The five departments (HR, IT, Facilities, Finance, Legal) each get a home floor so the Department review means something there.
3. **A floor is a plate.** 1344 x 756, true 2:1, back corner at top centre, aisles of at least 1.5 tiles, clear 3 x 3 patch for spawn and boss.
4. **New enemies come in groups of four** (rusher, ranged, bruiser, debuffer) plus an elite, like the IT set. That keeps `E.h` AI reusable and the waves readable.
5. **No dead ends without a payoff.** The playtest found aisles on floors 3 and 4 that led nowhere. Every dead end holds a prop you can break, a cash stack or a side door.

## Part A: Phase 2, floors 5 to 8 ("The Tower")

Unlocked after the first VP kill; selectable as an Extended Shift. Difficulty continues from floor 4 (heat +1 per floor).
Each floor has a **hazard**, a **new enemy kit**, a **boss**, and a **home department**.

### Floor 5: Accounts Payable (Finance)

- **Look:** green-shaded desk lamps, ledgers on rolling ladders, a glass counting room in the middle, pneumatic tubes along the walls. Palette: bottle green, brass, cream.
- **Rule:** **Invoices.** Paper stacks on desks release a timed "invoice" that explodes in 6 s unless you break the stack first. Breaking a stack pays $5; a late invoice costs the room's lights for 8 s (dark = enemies see you from further away).
- **Enemies (new kit):** *Auditor Intern* (rusher, drops a debt marker that slows you), *Expense Cop* (ranged, throws receipts that stick to you), *Controller* (bruiser, shield that only breaks on crits), *Shell Company* (debuffer, spawns two decoys), elite *CFO's Assistant*.
- **Boss:** **Ms. Tally, Chief Accountant.** Phase 1 she rolls a ladder across the arena and tallies (a line attack); phase 2 she "balances the books": every enemy on the floor gets a shield equal to damage you dealt in the last 10 s.
- **Interactives:** *pneumatic tube* (send a coin up, a drop comes back), *safe* (needs 3 keycards found on the floor), *shredder* (destroys a debt marker).
- **Reward lean:** Finance cards. Executive review is more likely here.

### Floor 6: Legal Department (Legal)

- **Look:** a law library with two stories of shelves, a mock courtroom at the back, marble and dark wood. Palette: oxblood, walnut, marble grey.
- **Rule:** **Objections.** Rolling library ladders and sliding shelves reconfigure the arena every 20 s (they were walls, now they are aisles). A telegraph shows which row moves.
- **Enemies:** *Paralegal* (rusher, serves papers: a bullet that roots you for 0.6 s on hit), *Process Server* (ranged, long cone), *Partner* (bruiser, "Sustained" counter-attack if you light-attack it five times in a row), *Clerk of Court* (debuffer, puts your dash on cooldown), elite *Judge* (hits create 2 s no-fire zones).
- **Boss:** **Judge Harlan.** The courtroom is the arena; the gallery benches block lines of fire; phases are *Opening Statement* (projectile fans), *Cross-Examination* (he targets one weapon and bans it for 8 s), *Verdict* (a big telegraphed circle, guilty means 3 damage).
- **Interactives:** *gavel* (stun everything for 1 s, once per floor), *evidence locker* (holds one free perk reroll), *sliding shelf* (push-able).
- **Reward lean:** Legal cards, shields, holds.

### Floor 7: Sub-basement Mechanical (Facilities)

- **Look:** boilers, steam pipes, a loading dock, yellow caution tape. Palette: rust, caution yellow, steel.
- **Rule:** **Pressure.** Valves around the room build pressure over time. At 100% a pipe vents scalding steam in a line. Turning a valve (hold F) lowers it and slows nearby enemies.
- **Enemies:** *Custodian* (rusher with a mop that leaves slippery puddles), *Welder* (ranged, a short bright beam), *Forklift Operator* (bruiser, charges in straight lines), *Safety Inspector* (debuffer: "OSHA": you take +25% damage in a marked circle), elite *Facilities Director*.
- **Boss:** **The Boiler (Mr. Ottis).** Fights from a bunker of three valves; you must keep pressure low while fighting. When two valves are shut he opens the third and the whole floor steams.
- **Interactives:** *valve*, *fuse box* (kills the lights, also the enemies' ranged accuracy), *dumpster* (hide for 3 s: enemies lose you).
- **Reward lean:** Facilities cards (slams, burns, props). Nice with Hydraulic Press and Load-Bearing Wall.

### Floor 8: The Executive Suite and Roof (all departments)

- **Look:** open-plan glass floor with a skyline, a long boardroom table, a helipad on the roof for the finale. Palette: slate, gold, sunset orange on the roof.
- **Rule:** **Org Chart.** Each wave is led by a different department's elite; killing it gives you its status for the rest of the floor (a temporary perk).
- **Enemies:** reuses all five departments' elites as "Directors".
- **Boss:** **The CEO, Mr. Daedalus.** Three phases, one per previous boss attack set (a remix, so players recognise the patterns). The roof is a second arena with a timer.
- **Interactives:** *golden parachute* (cash-out: end the run with a bonus), *corner-office door* (secret route that skips a wave and pays double).

## Part B: Variants for existing floors (fixes "layouts never vary")

All variants reuse the existing plate and props; they change **blocks, doors, spawns and lighting** only, so each costs hours, not days.

| Variant | Applies to | Change |
|---|---|---|
| **Mirrored** | all four | Flip the plate and the collision horizontally. Painted signs would read backwards, so it needs a sign-repaint pass first. |
| **Night Shift** | all four | **Built** as a room type (`roomTypes.nightshift`): lights off, +20% enemies, +30% Budget. |
| **Renovation** | 1, 3, 4 | Drop-cloths, scaffolding and plastic sheeting close some aisles and open others (swap two `blocks` sets). |
| **Fire Drill Layout** | 2, 3 | Every door is wedged open. Waves arrive from 3 sides instead of 2. |
| **Open Floor Plan** | 3, 4 | Cannot remove props: they are painted into the plate (tried; collision vanished, picture stayed). Needs the plate painted twice, with and without the cubicles. |

## Part C: Mid-floor encounters

Short, reusable events that can happen on any floor, in place of the Standard room type (`roomTypes` in `data.js`).

1. **Hostile Takeover (Merger):** a second group of enemies, in a different colour, spawns and fights the first. Survive; the winners come for you. Pays an extra card.
2. **Pizza Party:** a table of pizza appears; every slice heals 1 HP but rings a bell that calls a wave. Risk and reward.
3. **Surprise Inspection:** a clipboard-holding inspector walks the floor; if he sees you break a prop you get a write-up (-$20). Break things behind his back.
4. **Printer Jam Marathon:** three printers each need to be cleared in 90 s while enemies keep coming. Reward: one Facilities card.
5. **Power Outage:** the floor goes dark for 25 s; the only light is the player's and a few emergency lights; enemies hunt by sound (dash and sprint noise).

## Part D: Side rooms

Existing: Supply Closet (perk or bonus), Server Room (exploits), Mailroom hub. New ideas:

| Room | Idea |
|---|---|
| **HR Office** | Trade 2 max HP for a Rare card, or the reverse ("sign this form"). |
| **Lost & Found** | A random weapon from the full list, one try; hold it for the next floor only. |
| **Vending Row** | Three machines; each is a gamble (heal, cash, or a cheap debuff). |
| **Roof Smoking Area** | A free dash-charge perk for the floor, but a guard walks in after 20 s. |
| **Archive** | Reveals the next floor's layout, room type, reward and boss before you choose a door. |

## Suggested build order

1. **Variants** (Part B): cheapest, fixes the biggest complaint (sameness).
2. **Floor 5 Accounts Payable**: reuses Finance perks, one new hazard, a clean test of the pipeline.
3. **Part C events**: data-driven, no art needed except pizza and inspector.
4. **Floors 6 to 8**: one at a time, each with its kit.
5. **Part D side rooms** between releases.

Every floor needs, at minimum: the mockup plate, its `props.json`, four enemy sheets, one boss sheet, three
interactives, and entries in `data.js` (floor def, enemies, boss, blueprint weights). The brief to hand to the image
generator is `GEMINI_DESIGN_BRIEF.md`.
