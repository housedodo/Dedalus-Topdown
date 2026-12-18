# Gemini prompts: the four new bosses (floors 5 to 8)

Paste **Part A** first (once per chat), then one boss prompt from **Part B** per image. Every boss is one **sheet**:
1024 x 1024 px, a 4 x 4 grid of 256 x 256 cells, each cell labelled with its number and name in small white text in the
top-left corner, on flat **#FF00FF** magenta (no gradient, no shadow on the background). The same format as the existing
boss sheet (Linda Sterling, sheet 07), so `tools/build_boss_*.py` can cut it without changes.

Bosses and where they fight (see `docs/LEVEL_DESIGNS_5_8.md` and the painted plates):

| Floor | Room | Boss | HP | Speed | Hitbox radius | Phases |
|---|---|---|---|---|---|---|
| 5 | Accounts Payable | Ms. Tally, Chief Accountant | 96 | 2.6 | 0.9 | 2 (at 50%) |
| 6 | Legal Department | Judge Harlan | 104 | 2.4 | 0.95 | 2 (at 50%) |
| 7 | Sub-basement Mechanical | Mr. Ottis, the Boiler | 118 | 2.2 | 1.0 | 2 (at 50%) |
| 8 | Executive Suite and Roof | Mr. Daedalus, the CEO | 130 | 3.0 | 0.95 | 3 (at 66% and 33%) |

HP, speed and radius are the values the game will use, so draw bodies that fit them: Ottis is the widest and slowest,
Daedalus the tallest and quickest.

---

## Part A: shared style and rules (paste first)

> You are drawing **boss character sheets** for a top-down isometric office-brawler called "Deadalus: Overtime": a dark,
> satirical corporate dystopia (the company is a labyrinth; the bosses are its middle-management minotaurs, but they
> look like ordinary, slightly too-intense office people). The art is **pixel-art-style, hand-inked**: a dark outline
> about 2 px thick, flat colour fills with 2 to 3 shades per material, no gradients, no anti-aliased blur, no
> photographic texture. Light comes from the top-left; the lit side is warmer.
>
> **Sheet format (strict)**
> - One PNG, **1024 x 1024 px**, a **4 x 4 grid** of 256 x 256 cells, **16 cells, numbered 01 to 16 left to right, top to bottom**.
> - Background of every cell: flat **#FF00FF**. Never use magenta, pink or purple-magenta on the character.
> - Each cell has a small white label in its top-left corner: the number and the pose name exactly as listed.
> - One pose per cell, **one character per cell**, centred, with at least 12 px of magenta margin on every side. Nothing
>   may touch the cell border, and nothing may cross into another cell (effects included).
> - **All characters face screen-right** (a three-quarter view from above, as if on an isometric floor), except
>   the portrait (cell 16), which is a front-facing head and shoulders.
> - **Same scale in every cell.** The standing boss is **about 200 px tall** in a 256 px cell (portrait excluded);
>   lying and crouching poses keep the same scale. Feet (or the base of the body, for lying poses) sit on a common
>   baseline about 28 px above the cell's bottom edge, so the frames line up when animated.
> - **Silhouette first.** Each pose must read at 1/3 size. Attack poses exaggerate the key limb; wind-up poses are
>   clearly different from the attack so a player can read the telegraph.
> - Effects (paper, sound rings, steam, light beams) are drawn in the same cell, in the same style, and use only
>   colours that are not magenta. Keep effects inside the cell.
> - No text on the character other than a name tag or a badge if the boss description asks for one.
>
> **Animation logic.** Frames are poses, not tweened strips: the game blends between them with squash/stretch and
> timers. So each pose must be a **key pose**: the extreme of its move, not a half-way blur.
>
> After you draw the sheet, add a **table** with: pose number, pose name, one-line note on what the pose is for.

---

## Part B: the boss prompts

Each prompt lists the sheet (16 poses), the abilities with exact timings the game will use, and a short art brief.
Timings are the telegraph (wind-up) before the hit; the player has 10 HP; "dmg" is hearts of damage.

### B1. Ms. Tally, Chief Accountant (floor 5, Accounts Payable)

> **Draw the boss sheet for "Ms. Tally, Chief Accountant".** Follow Part A exactly.
>
> **Character.** A tall, severe woman in her fifties: grey bun, half-moon glasses on a chain, a mint-green cardigan over a
> white blouse, a pencil skirt, sensible shoes, a green eyeshade visor, an old brass **adding machine** strapped to her
> left forearm like a gauntlet (its paper tape trails from it), and a **rolling library ladder** she uses as a weapon.
> Palette: ledger green #3e5a4a, brass #c9a24a, cream #e8dcc0, ink black. Satire: she audits everything; the longer
> the player stays alive, the bigger the numbers on her tape.
>
> **Abilities (what the poses are for).**
> 1. **Rolling Ladder** (phase 1, 0.9 s wind-up): she rolls a library ladder across the arena in a straight line, 1.4 tiles wide, speed 9 tiles/s, then it stays as a 6 s obstacle. dmg 2.
> 2. **Tape Whip** (phase 1, 0.7 s): she flings her paper tape in a 90 degree cone, range 5 tiles, pulls the player 1.5 tiles toward her. dmg 1.
> 3. **Balance the Books** (phase 1 and 2, 1.2 s, the signature): she slams the adding machine; every enemy in the room gains a shield equal to the damage the player dealt in the last 10 s (shown as a green ledger number). Uninterruptible but she is stationary and vulnerable for 2 s after.
> 4. **Audit Stamp** (phase 2, 0.8 s): three AUDITED stamps drop on the floor in 2.2 tile circles at the player's recent positions. dmg 1 each, 0.4 s apart.
> 5. **Overtime Spreadsheet** (phase 2 rage): she tears the tape off, rolls two ladders at once from opposite sides, and moves 25% faster.
>
> **Phase 2 trigger** at 50% HP: her bun comes undone, glasses crooked, cardigan sleeves shoved up; she is angrier, not bigger.
>
> **The 16 cells (use these exact names).**
> 01 phase1_idle_stand (arms crossed, tape draped over the machine)
> 02 phase1_ladder_windup (both hands gripping a ladder, leaning back)
> 03 phase1_ladder_push (shoving the ladder forward, mid-lunge, speed lines)
> 04 phase1_tape_windup (machine arm drawn back, a loop of tape in the air)
> 05 phase1_tape_whip (arm snapped forward, the tape a long taut diagonal)
> 06 phase1_balance_raise (machine held overhead, numbers glowing green around it)
> 07 phase1_balance_slam (machine slammed down, a green shockwave ring on the floor)
> 08 phase1_exposed_recover (bent over, panting, glasses slipped: the vulnerable moment)
> 09 phase2_rage_stance (bun undone, hair wild, sleeves up, fists clenched)
> 10 phase2_stamp_windup (a giant rubber stamp raised overhead)
> 11 phase2_stamp_slam (stamp hitting the floor, red AUDITED ink splash)
> 12 phase2_double_ladder (a ladder under each arm, charging)
> 13 phase2_hit_stagger (flinching back, one hand to her head, papers flying)
> 14 phase2_down_fall (falling backwards, adding machine sparking)
> 15 phase2_defeat (sitting against the machine, defeated, glasses cracked, receipt tape in her lap)
> 16 phase2_rage_portrait (front-facing head and shoulders, 192 x 192 within the cell, furious, a green number reflected in each lens)

### B2. Judge Harlan (floor 6, Legal Department)

> **Draw the boss sheet for "Judge Harlan".** Follow Part A exactly.
>
> **Character.** A very large, slow, imposing man in his sixties in a black judicial robe with a red sash, white
> collar bands, white mutton-chop sideburns, and a powdered curled wig that is slightly crooked. He carries an oversized
> **gavel** (as long as his arm). Palette: robe black #1c1a22, sash oxblood #7a2f34, gold trim #c9a24a, wig cream #e8e0d0,
> walnut #6b4226. Satire: everything is a ruling; he objects to your existence.
>
> **Abilities.**
> 1. **Opening Statement** (phase 1, 0.8 s): he thrusts out a rolled document and fires a fan of five legal-paper projectiles, 60 degree spread, speed 7, dmg 1 each.
> 2. **Cross-Examination** (phase 1, 1.0 s): he points a finger at the player; their **currently held weapon is banned for 8 s** (the weapon slot shows a locked gavel). A visual beam from finger to player is the telegraph. dmg 0, but it forces weapon swaps.
> 3. **Sustained!** (phase 1, 0.9 s): he bangs the gavel; a 3-tile circular shockwave around him; knocks back 3 tiles. dmg 1.
> 4. **Verdict** (phase 2, 1.2 s, the signature): a **large 4.5-tile circle** marked on the floor around the player; after the wind-up a golden light beam falls on it. dmg 3 (the only 3 damage hit in the game outside of hazards), so the telegraph must be extremely readable.
> 5. **Contempt of Court** (phase 2): he stands and summons two Paralegals (small enemies) with a snap, then fans the Opening Statement with seven papers.
>
> **Phase 2 trigger** at 50% HP: the wig falls off, revealing a bald head; he stands from a hunch to full height and the robe flares; eyes glow white.
>
> **The 16 cells.**
> 01 phase1_idle_stand (heavy, gavel resting on the shoulder)
> 02 phase1_statement_windup (document pulled back, mouth open mid-shout)
> 03 phase1_statement_throw (arm thrust forward, five papers fanning out)
> 04 phase1_crossexam_point (finger pointing, a thin red beam leaves the fingertip)
> 05 phase1_gavel_raise (both hands lifting the gavel overhead)
> 06 phase1_gavel_slam (gavel down, shock ring and a crack in the floor)
> 07 phase1_objection (one hand flat, "talk to the hand", brows down)
> 08 phase1_recover_breath (leaning on the gavel, panting)
> 09 phase2_rage_stance (wig gone, standing tall, robe flaring, glowing white eyes)
> 10 phase2_verdict_windup (arms raised, a golden glow gathering above his hands)
> 11 phase2_verdict_beam (arms slamming down, a column of golden light, the ring on the floor)
> 12 phase2_summon_snap (fingers snapped, two small shadows rising from the floor at his side)
> 13 phase2_hit_stagger (flinching, wig and papers flying)
> 14 phase2_down_fall (collapsing backwards, gavel dropping from his hand)
> 15 phase2_defeat (sitting on the floor, bald, gavel in two pieces beside him)
> 16 phase2_rage_portrait (front-facing head and shoulders, bald, furious, white-glow eyes, 192 x 192 within the cell)

### B3. Mr. Ottis, the Boiler (floor 7, Sub-basement Mechanical)

> **Draw the boss sheet for "Mr. Ottis, the Boiler".** Follow Part A exactly.
>
> **Character.** A massive, round, soot-covered man in his fifties, forty years in the basement: a grimy yellow hard hat
> with a headlamp, oil-stained blue coveralls with a rank patch, a thick grey moustache, a **huge pipe wrench** the size of
> a baseball bat and a **steam pressure gauge** strapped to his chest that points to red when he is angry. Heavy
> boots, thick gloves. Palette: coverall blue #3c5a7a, hard-hat yellow #d9b43a, soot #2a2c30, copper #b8693a, steam white #e8eef0.
> He is the widest boss; fill the cell width with him. Satire: no one has ever asked how he is doing.
>
> **Abilities.**
> 1. **Wrench Swing** (phase 1, 0.7 s): a 120 degree overhead-to-side arc, range 3 tiles, knockback 2 tiles. dmg 2.
> 2. **Valve Turn** (phase 1, 1.0 s): he stomps a floor valve; a **steam line** erupts along a floor pipe track for 2.5 s, width 1.2 tiles, length up to 10 tiles. The track is lit orange 1.0 s before. dmg 1 per 0.5 s while standing in it.
> 3. **Boiler Charge** (phase 1, 1.0 s): lowers his head and charges in a straight line, speed 12, length 9 tiles, stuns himself 1.4 s if he hits a wall or pillar. dmg 2.
> 4. **Pressure Release** (phase 2, 1.2 s, the signature): the gauge hits red; steam vents in a **3.5-tile circle** around him (dmg 1, then lingers as a slow-moving fog for 5 s that blocks the player's vision slightly but does no damage).
> 5. **Third Valve** (phase 2): when two valves in the arena have been shut by the player (a level interaction), he opens the third by himself and the whole floor steams on a repeating 4 s on, 3 s off pattern.
>
> **Phase 2 trigger** at 50% HP: his coverall rips open at the shoulders, the gauge needle jams in the red and his headlamp flickers wildly; steam leaks from his collar and sleeves all the time.
>
> **The 16 cells.**
> 01 phase1_idle_stand (wrench over the shoulder, gauge in the green)
> 02 phase1_wrench_windup (wrench pulled back behind the head, knees bent)
> 03 phase1_wrench_swing (full side swing, a motion arc behind the wrench)
> 04 phase1_valve_stomp_windup (foot lifted high, pointing down at a small floor valve)
> 05 phase1_valve_stomp (boot on the valve wheel, jets of steam at his feet)
> 06 phase1_charge_windup (head down, shoulders forward, one boot scuffing the floor)
> 07 phase1_charge_run (mid-charge, body low and leaning, dust trail)
> 08 phase1_stunned (slumped against nothing, dizzy stars, hard hat knocked sideways)
> 09 phase2_rage_stance (coverall torn open, gauge in the red, steam from collar and sleeves)
> 10 phase2_vent_windup (arms spread wide, chest swelling, gauge needle shaking)
> 11 phase2_vent_burst (a huge ring of steam bursting out around him, white clouds)
> 12 phase2_wrench_slam (two-handed overhead slam, the wrench head cracking the floor)
> 13 phase2_hit_stagger (flinching back, hard hat flying)
> 14 phase2_down_fall (falling backwards on his back, the wrench dropping)
> 15 phase2_defeat (sitting against a pipe, the gauge pointing to green, a very small smile)
> 16 phase2_rage_portrait (front-facing head and shoulders, hard hat, headlamp, furious, steam around the head, 192 x 192 within the cell)

### B4. Mr. Daedalus, the CEO (floor 8, Executive Suite and Roof)

> **Draw the boss sheet for "Mr. Daedalus, the CEO".** Follow Part A exactly. This boss has **three phases**: the cells are
> grouped as phase 1 (01-05), phase 2 (06-10), phase 3 (11-15) and the portrait (16).
>
> **Character.** The founder: a tall, thin, impeccably groomed man in his sixties with swept-back silver hair, a
> charcoal three-piece suit with a gold tie pin shaped like a labyrinth, a gold pocket-watch chain, a silver-topped
> cane (a **gold-capped cane** he uses as a staff and a sceptre), and the faintest hint of **minotaur horns** in his silhouette:
> two small gold horn-shaped cufflinks and a pair of shadows on the wall behind him that are bigger than he is.
> Palette: slate #2a2f3a, gold #c9a24a, cold silver #aeb6c4, sunset orange #e0743a (rim light only), ink black.
> He is calm in phase 1, theatrical in phase 2, and in phase 3 loses the jacket, sleeves rolled, tie loose, shadow horns now a
> real silhouette. Satire: the company's "culture" is a maze he designed and you are the rat.
>
> **Abilities.**
> *Phase 1 "Finance and Legal":*
> 1. **Quarterly Report** (0.8 s): throws a fan of three report folders in a 40 degree spread, each splits into two. dmg 1.
> 2. **Cease and Desist** (0.9 s): a 2.5 tile restraining circle appears under the player, they are rooted for 0.8 s if still inside when it closes. dmg 0.
> *Phase 2 "IT and Facilities" (at 66% HP):*
> 3. **Server Crash** (1.0 s): three lightning-blue floor squares (2 tiles) blink and then strike, dmg 1 each, then leave a 3 s slowed (packet loss) patch.
> 4. **Steam Vent** (0.8 s): points the cane at a floor line; a steam jet of 8 tiles. dmg 1 per 0.5 s.
> *Phase 3 "HR and All of the Above" (at 33% HP, moves to the roof):*
> 5. **Mandatory Fun** (1.2 s, the signature): a **rotor-wash pulse**, a ring expanding from him at speed 6 that the player must dash through. dmg 2.
> 6. **Restructure** (1.0 s): he summons two Directors (elite enemies) and **teleports** 6 tiles away (a gold flash).
> 7. **Golden Parachute** (once, 33% to 10%): he goes invulnerable for 4 s with a gold shield and rains reports; the player must survive.
>
> **The 16 cells.**
> 01 phase1_idle_stand (calm, cane planted, one hand in a pocket)
> 02 phase1_report_windup (an arm sweeping back holding three folders)
> 03 phase1_report_throw (arm snapping forward, folders flying in a fan)
> 04 phase1_cease_point (cane pointing, a circle of light rising from the floor under it)
> 05 phase1_hit_stagger (straightening his tie after a hit, eyebrow raised, not in pain)
> 06 phase2_idle_stand (jacket open, cane in both hands like a staff, a gold edge to his shadow)
> 07 phase2_server_cast (cane raised, three small blue sparks above his hand)
> 08 phase2_vent_point (cane pointing down the floor, a thin jet of steam leaving its tip)
> 09 phase2_hit_stagger (leaning back, cane sparking, still smiling)
> 10 phase2_transition_rise (pushed off the ground by a gold light, jacket flying, the roof behind him implied by a sunset glow)
> 11 phase3_rage_stance (jacket off, sleeves rolled, tie loose, a pair of huge horn shadows across the cell behind him)
> 12 phase3_pulse_windup (both arms crossed over the chest, a ring of light gathering)
> 13 phase3_pulse_burst (arms flung wide, a gold shockwave ring and rotor-wash lines)
> 14 phase3_parachute_shield (a golden parachute canopy open over him like a shield, a gold sphere, coins falling)
> 15 phase3_defeat (kneeling, cane broken, sunset light behind him, the horn shadows fading, a very tired human face)
> 16 phase3_rage_portrait (front-facing head and shoulders, silver hair, gold eyes, slight horn shadows, 192 x 192 within the cell)

---

## Part C: after Gemini answers

Check each sheet against this list before sending it back:
- 1024 x 1024, 16 cells, magenta background everywhere, labels present, nothing touching cell borders.
- The same standing height and the same baseline in every cell.
- No magenta on the character.
- Every telegraph pose is visibly different from the matching attack pose.
- The portrait is front-facing and not cropped.

Save them as `assets/sheets/boss-<name>-sheet-NN.jpg` (tally = 08, harlan = 09, ottis = 10, daedalus = 11); I will then write
`tools/build_boss_<name>.py` (cut, scale, anchor, as for Linda), the boss AI in `src/bosses.js`, and the `data.js` entries.
Until then floors 5 to 8 use stand-in bosses (Kane, Linda, Gary and Sterling).

---

## Status: sheets 08–11 are in the game

The four returned sheets are saved as `assets/sheets/boss-{tally,harlan,ottis,daedalus}-sheet-{08..11}.jpg` and cut by
`python3 tools/build_boss_sheets.py [--debug DIR]` into `src/bossart2.js` (`DD.bossArt[id]`, same method as Linda's sheet).
Each boss's `def.boss.pmap` in `src/data.js` maps an AI pose to a frame: a name, `[windup, action]` (the action frame shows after 60% of the
windup), or `{1:…, 2:…, 3:…}` per phase. `node tools/qa/bossart.js --shots DIR` checks every mapped frame exists and screenshots each boss.
Cell 16 of each sheet is the portrait used on the intro / phase cards.
