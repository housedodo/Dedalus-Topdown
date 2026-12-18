# New perks, bonuses and set bonuses

All of this is live in the game (`src/data.js`, effects in `src/systems.js`, `src/player.js`, `src/combat.js`) and covered
by `node tools/qa/fixes.js`. The pool grew from 33 to **45 System Updates**.

## Why these

The playtests found three gaps:

1. **Mobility was only dashes.** Almost every mobility card was a dash perk or flat speed. Three of the new cards change how you *move*, not how you dash.
2. **Defense was passive.** Nothing rewarded playing well while hurt, or surviving a hit.
3. **Set bonuses stopped at 3.** A run with 4 or more updates from one department got nothing extra.

## System Updates (12 new)

| Card | Dept | Line | Rarity | Effect | Implementation |
|---|---|---|---|---|---|
| Fast Lane | IT | Mobility | Common | Kills grant +30% move speed for 2 s. | `killHaste`; `S.onKill` sets `P.hasteT`, `player.js` multiplies speed. Haste is applied on top of, and not limited by, the +50% move speed cap; it is short and needs a kill. |
| Last Mile Delivery | IT | Mobility | Rare | Dash travels 25% farther. | `dashDist`, applied to dash speed. |
| Ghost Protocol | IT | Mobility | Epic | Dashes keep you untouchable 0.12 s longer (0.15 to 0.27 s). | `dashIframes`, added in `startDash`. |
| Flex Time | HR | Mobility | Common | +8% move speed, heal 1 HP after each floor. | existing `moveSpeed` + `healOnClear`. |
| Zero-Day Exploit | IT | Offense | Rare | The first hit on every enemy deals +3 damage. | `opener`; `S.preHit` marks `e.opened`. Not triggered by chain, termination or explosion damage. |
| Crunch Time | Facilities | Offense | Common | +30% damage at half HP or less. | `lowHpDmg` in `S.preHit`. |
| Hostile Takeover | Finance | Offense | Epic | Hits finish regular staff at or below 20% HP. Bosses are immune. | `execute` in `S.onHit`; shows "ACQUIRED". |
| NDA | Legal | Defense | Common | After a hit you stay untouchable 0.5 s longer (1.3 to 1.8 s). | `hitInvuln` in `C.hurtPlayer`. |
| Fine Print | Legal | Defense | Rare | Block the first hit of every wave, plus 6% chance to shrug off a hit. | existing `waveShield` + `resist`. |
| Wellness Program | HR | Defense | Rare | Every 20 kills heal 1 HP. | `killHeal`; counter in `P.killCount`. |
| Expense Account | Finance | Defense | Common | Start every floor with +$20. | `floorCash`; paid in `S.onFloorLoad`. |
| Steel-Toe Boots | Facilities | Defense | Common | +1 max HP and 8% chance to shrug off a hit. | existing `maxHp` + `resist`. |

Pool by line, before and after: mobility 7 to 11, offense 16 to 19, defense 10 to 15.

### Synergies worth testing

- **Fast Lane + Zero-Day**: every first hit is a near-kill on small staff, the kill gives haste, haste reaches the next enemy.
- **Crunch Time + NDA + Wellness**: a low-HP build that is hard to finish off and heals slowly. Intentionally risky.
- **Hostile Takeover + Formal Warning**: write-ups chip HP, the execute finishes it; both live in different departments so you need Finance + HR for the *Severance Package* combo too.
- **Ghost Protocol + Last Mile + Close Call**: dashing is longer and safer, so Close Call (dodging a hit by a hair) triggers more.

## Set bonuses: a fourth tier

Owning 4 updates from the same department now adds a bonus (`tagBonuses[dept][4]`). It is pure data, `P.recompute` already loops over every tier.

| Department | 4-update bonus |
|---|---|
| HR | Terminations deal +2 and may heal (20%). |
| IT | +1 dash charge, +10% jump chance. |
| Facilities | Broken props hit 50% harder, slams +2. |
| Finance | +10% crit chance, kills pay +$1. |
| Legal | 5% extra shrug chance, hits may put enemies On Hold (10%). |

## Floor reward: Executive review

A new floor exit reward (`floorRewards`, weight 1): **every package on offer is Rare or better**. It falls back to commons only when a line has no rare or epic left. Implementation: `rollReview(…, { rare: true })` in `src/main.js`.

## Numbers still to watch

- Wellness Program heals at most about 2 to 4 HP over a full run. If it feels invisible, lower the threshold from 20 to 14 (`systems.js`, `S.onKill`).
- Hostile Takeover plus a fast weapon (Phone Cord) executes almost every Intern; check that it does not hollow out the combat.
- Expense Account is +$20 per floor. With Compound Interest this is a small compounding loop; cap if needed.

## Ideas not built yet

- A real **Utility** tier: a third Q item (the data has `stapler` and `thermos`).
- **Curses** (a bad card that pays extra) for the Heat system.
- Weapon-specific perks (Clipboard Shield: guard radius; Banner: pull enemies in).
