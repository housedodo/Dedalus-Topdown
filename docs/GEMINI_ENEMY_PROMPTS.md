# Gemini prompts: the missing enemies (floors 5 to 8)

## What is missing

Floors 1 to 4 have their enemies painted and in the game: Intern, Karo Kevin, Security Guard, HR Rep, VP of Hunting and the
IT kit (Help Desk Junior, Server Closet Clerk, Sysadmin, IT Auditor, CIO Sterling). The four new floors (5 to 8) have a
level, a boss and a boss sheet, but **their waves still reuse those old enemies**. `docs/FLOOR_CONCEPTS.md` promises each
floor its own kit of four enemies plus an elite. None of them exist yet:

| Floor | Department | Rusher | Ranged | Bruiser | Debuffer | Elite |
|---|---|---|---|---|---|---|
| 5 Accounts Payable | Finance | Auditor Intern | Expense Cop | Controller | Shell Company | CFO's Assistant |
| 6 Legal Department | Legal | Paralegal | Process Server | Partner | Clerk of Court | Associate Judge |
| 7 Sub-basement | Facilities | Custodian | Welder | Forklift Operator | Safety Inspector | Facilities Director |
| 8 Executive Suite | all | (reuses the four kits' elites as "Directors") | | | | HR Director (new) |

That is **16 characters**: 12 regulars, 3 elites and the HR Director. Floor 8's other Directors are the CIO (exists),
and the CFO's Assistant, Associate Judge and Facilities Director, which the game tints and enlarges in code. No extra art needed.

Not covered here (also still missing, but not enemies): the floor interactives (pneumatic tube, safe, shredder, gavel,
evidence locker, valve, fuse box, dumpster, golden parachute, corner-office door). Ask and I will write that prompt too.

## How to use this file

Paste **Part A** once per chat, then paste **one kit prompt from Part B** per image. Each kit is one **sheet**.

**Sheet format (strict):** one image, **1152 x 960 px**, a grid of **6 columns x 5 rows** of **192 x 192 px** cells.
Row = one character, column = one pose. All 30 cells are on flat **#FF00FF** magenta. If Gemini cannot produce a 6 x 5
grid in one image, ask for the top three rows and the bottom two rows as two images of the same cell size; the cutter
only needs the grid to be regular.

Stats below are what the game will use, so draw bodies that fit them (radius = footprint on the floor, height = pixels
tall at native size, the player is about 74 px tall).

---

## Part A: shared style and rules (paste first)

> You are drawing **enemy sprite sheets** for a top-down isometric office-brawler called "Deadalus: Overtime": a dark,
> satirical corporate dystopia (the company is a labyrinth; the staff are its minions, ordinary office people who are
> slightly too keen to hurt you). The art is **pixel-art-style, hand-inked**: a dark outline about 2 px thick, flat colour
> fills with 2 to 3 shades per material, no gradients, no anti-aliased blur, no photographic texture. Light comes from
> the top-left; the lit side is warmer. Match the look of the existing cast: slightly large heads, chunky hands, readable
> faces, tiny shoes.
>
> **Sheet format (strict)**
> - One image, **1152 x 960 px**, a **6 x 5 grid** of **192 x 192 px** cells: **30 cells, numbered 01 to 30 left to right,
>   top to bottom**. Row 1 is character 1 (cells 01 to 06), row 2 is character 2 (07 to 12), and so on.
> - **Columns, the same in every row:** 1 idle, 2 walk, 3 wind-up, 4 attack, 5 hurt, 6 down. Poses are **key poses**:
>   the extreme of the move, not a half-way blur. The game blends between them.
> - Background of every cell: flat **#FF00FF**. Never use magenta, pink or purple-magenta on a character.
> - Each cell has a small white label in its top-left corner: the number and the name exactly as given in the prompt.
> - One character per cell, centred, with at least 10 px of magenta margin on every side. Nothing may touch the cell
>   border or cross into another cell (effects included).
> - **All characters face screen-right** (three-quarter view from above, as on an isometric floor).
> - **Same scale in every cell.** Regulars are **about 150 px tall** in a 192 px cell (that is 74 px in the game at half
>   size); bruisers and elites up to **170 px**. Feet sit on a common baseline **22 px above the cell's bottom edge**,
>   so frames line up. Lying poses (06 down) keep the same scale, with the body's centre on that baseline.
> - **Silhouette first.** Each character must read at 1/3 size and differ from the other four in the kit by shape and by
>   colour. The wind-up pose must look clearly different from the attack pose: it is the telegraph the player reacts to.
> - Effects (paper, goo, sparks, steam) are drawn in the same cell, same style, no magenta, inside the cell.
> - No text on the characters except a name badge or a stamp where the prompt asks for one.
>
> After the image, add a **table**: cell number, name, one-line note on what the pose is for.

---

## Part B: the kit prompts

### Kit 1. FINANCE (floor 5, Accounts Payable). Palette: bottle green `#2f5d46`, brass `#b8923a`, cream `#e8dcc0`, accent ink `#1c2a24`

> Draw the **Finance kit** sheet, 5 rows in this order. Names in the labels use the id plus the pose.
>
> **Row 1, `fin_auditor_intern`: Auditor Intern (rusher).** A skinny, eager intern in a too-big green visor and sleeve
> garters, clutching a clipboard and a rubber stamp. Stats: HP 3, speed 3.6, radius 0.34, height 70 px, cost 1.
> Behaviour: runs at you, lunges after a 0.6 s wind-up, then drops a **debt marker** (a red "-$" sticker on the floor,
> radius 1.0 tile, lasts 4 s, slows anything standing on it by 40%).
> Poses: idle (clipboard hugged to chest, shifty eyes) / walk (mid-stride, leaning forward) / wind-up (crouched, stamp
> pulled back over the shoulder) / attack (lunging, stamp thrust forward, a small red "-$" sticker flying off the stamp)
> / hurt (flinching, papers fly out of the clipboard) / down (on his back, glasses off, clipboard on his face).
>
> **Row 2, `fin_expense_cop`: Expense Cop (ranged).** A stern woman in a green blazer with a brass badge, a receipt
> printer slung at her hip like a holster. Stats: HP 4, speed 3.0, radius 0.36, height 68 px, cost 2.
> Behaviour: keeps 5 to 8 tiles away, aims for 0.8 s, then throws **one sticky receipt** (a long curling paper strip,
> speed 7). A hit makes you stick for 2 s (movement -30%).
> Poses: idle (arms folded, eyebrow raised) / walk (side-step, hand on the printer) / wind-up (printer raised and aimed,
> receipt tongue hanging out) / attack (arm extended, a long receipt strip flying right) / hurt (stumbling, badge
> flashing) / down (sitting against nothing, printer in her lap, receipt spilling).
>
> **Row 3, `fin_controller`: Controller (bruiser).** A wide man in a vest and arm sleeves, carrying a huge open
> ledger like a tower shield. Stats: HP 14, speed 2.2, radius 0.65, height 76 px, cost 4.
> Behaviour: walks slowly with the ledger up. The ledger **blocks normal hits**; only **critical hits and heavy
> attacks** break through. Slams the ledger down after a 1.0 s wind-up: circle, radius 2.0, 2 damage, small knockback.
> Poses: idle (ledger held in front like a shield, calm face) / walk (heavy step, ledger forward) / wind-up (ledger
> raised high overhead with both hands) / attack (ledger slammed down, a ring of papers and a brass shock ring) / hurt
> (ledger knocked sideways, wincing) / down (flat on his back, ledger on his chest).
>
> **Row 4, `fin_shell_company`: Shell Company (debuffer).** A shifty man in a green pinstripe suit with a **briefcase
> that has a brass "Inc." plate**, and a coat so big another person could hide in it. Stats: HP 5, speed 2.8, radius
> 0.34, height 68 px, cost 3.
> Behaviour: keeps 6 to 7 tiles away; after a 1.0 s cast, makes **two decoys** of himself (1 HP, harmless, last 6 s)
> and slips away. The decoys must look like him but a little too perfect (slightly pale, faint outline glow).
> Poses: idle (holding the briefcase, looking sideways) / walk (sneaking, hunched) / wind-up (opens the briefcase, a
> green paper shimmer pouring out) / attack (flings the briefcase open, two paper-cut-out copies of him appear beside
> him) / hurt (hat flying off, briefcase dropped) / down (face down, briefcase open and empty).
>
> **Row 5, `fin_cfo_assistant`: CFO's Assistant (elite).** A tall, immaculate assistant in a dark green three-piece suit
> with a gold lanyard, a stack of binders under one arm and a calculator wielded like a mace. Stats: HP 44, speed 3.1,
> radius 0.7, height 84 px, cost 8.
> Behaviour: strikes in a 130 degree swing (range 2.8 tiles, 0.45 s wind-up, 1 damage) and charges (1.0 s wind-up,
> 2 damage, then is stunned 1.4 s: the player's opening). Wears a faint gold glow on the lanyard.
> Poses: idle (perfect posture, binders under arm) / walk (brisk stride) / wind-up (calculator raised behind the head,
> lean back) / attack (calculator swing with a brass arc, binders flying) / hurt (adjusts glasses, one binder dropped) /
> down (sitting up, dazed, calculator cracked, lanyard askew).

---

### Kit 2. LEGAL (floor 6, Legal Department). Palette: oxblood `#6e2630`, walnut `#5a3a24`, marble grey `#b9bcc4`, accent gold `#c9a24a`

> Draw the **Legal kit** sheet, 5 rows in this order.
>
> **Row 1, `leg_paralegal`: Paralegal (rusher).** A quick young clerk in a grey suit with a lanyard and an overstuffed
> accordion folder. Stats: HP 3, speed 3.7, radius 0.34, height 70 px, cost 1.
> Behaviour: sprints at you and **serves papers**: after a 0.6 s wind-up, shoots a rolled summons forward (speed 9,
> range 4); a hit **roots you for 0.6 s**. Then retreats.
> Poses: idle (folder clutched, tapping a foot) / walk (running stance, folder under arm) / wind-up (arm pulled back,
> holding a rolled scroll tied with a red ribbon) / attack (scroll thrown forward, a red ribbon trailing) / hurt (folder
> bursting, papers everywhere) / down (face down, folder spilled).
>
> **Row 2, `leg_process_server`: Process Server (ranged).** A trench-coated man with a wide-brimmed hat and sunglasses,
> holding a **long brass tube** (a document launcher) like a bazooka. Stats: HP 4, speed 3.0, radius 0.36, height 70 px,
> cost 2.
> Behaviour: stays 6 to 9 tiles away, aims for 0.9 s, fires a **long, thin cone** (length 7 tiles, 40 degrees) of
> flying papers, 1 damage.
> Poses: idle (tube resting on his shoulder, hat low) / walk (stealthy crouch-walk) / wind-up (tube levelled at the
> viewer's right, one eye closed) / attack (tube recoiling, a long fan of papers shooting out) / hurt (hat flying, coat
> flaring) / down (sitting, tube across his knees).
>
> **Row 3, `leg_partner`: Partner (bruiser).** A heavy, silver-haired senior partner in a double-breasted pinstripe suit
> with a fat gold pen like a club and a gold watch chain. Stats: HP 16, speed 2.1, radius 0.7, height 78 px, cost 4.
> Behaviour: slow, with a 1.1 s wind-up pen smash (circle, radius 2.2, 2 damage). If you light-attack him **five times
> in a row** he **counters** ("Sustained!"): a quick shove, 1 damage.
> Poses: idle (hands clasped over his belly, smug) / walk (slow strut) / wind-up (pen raised like a hammer) / attack (pen
> slammed on the floor, a ring of ink splatter and cracks) / hurt (hand on the lapel, shocked) / down (slumped, pen
> broken).
>
> **Row 4, `leg_clerk_of_court`: Clerk of Court (debuffer).** A small, round person with a powdered bailiff wig, a long
> black robe, and a **stamp the size of a loaf**. Stats: HP 5, speed 2.7, radius 0.34, height 68 px, cost 3.
> Behaviour: stays 6 to 7 tiles away; after a 1.0 s cast stamps a marker on you: **your dash is on cooldown for 3 s**
> ("Injunction!"). The tell is a red ring that shrinks onto the player.
> Poses: idle (stamp held to chest, wig slightly crooked) / walk (shuffling) / wind-up (stamp raised, a small red ring
> around the stamp) / attack (stamp thrust forward, a red "DENIED" mark flying out) / hurt (wig flying off) / down (face
> down, stamp rolling away).
>
> **Row 5, `leg_judge`: Associate Judge (elite).** A tall, stern judge in a black robe with oxblood trim, a short
> powdered wig and a **gavel** the size of a mallet. Stats: HP 46, speed 3.0, radius 0.75, height 84 px, cost 8.
> Behaviour: 130 degree gavel swing (range 3.0, 0.45 s wind-up, 1 damage) and a charge (2 damage, then stunned 1.5 s).
> Every hit leaves a **no-fire zone** (a gold circle, radius 1.5, 2 s) where ranged weapons cannot fire.
> Poses: idle (gavel on the shoulder, chin up) / walk (heavy, robe swaying) / wind-up (gavel raised high with both
> hands) / attack (gavel slammed, a gold ring and cracks) / hurt (wig askew, robe flaring) / down (sitting on the floor,
> gavel snapped in two).

---

### Kit 3. FACILITIES (floor 7, Sub-basement Mechanical). Palette: rust `#9a5a2e`, caution yellow `#e0b22a`, steel `#6b7684`, accent hi-vis orange `#e8742a`

> Draw the **Facilities kit** sheet, 5 rows in this order.
>
> **Row 1, `fac_custodian`: Custodian (rusher).** A wiry custodian in a grey jumpsuit and cap, pushing a mop like a
> spear and a yellow bucket on a belt hook. Stats: HP 3, speed 3.6, radius 0.34, height 70 px, cost 1.
> Behaviour: charges, lunges after 0.6 s with the mop, and **leaves a slippery puddle** behind him (radius 1.0 tile, 5
> s): enemies and you slide.
> Poses: idle (leaning on the mop, tired) / walk (jogging, mop at the ready) / wind-up (mop pulled back like a javelin)
> / attack (mop thrust forward, water splash) / hurt (bucket tipped, water splashing) / down (flat in a puddle, cap
> over his eyes).
>
> **Row 2, `fac_welder`: Welder (ranged).** A stocky welder with a flip-down dark visor and a leather apron, an
> acetylene torch in one hand. Stats: HP 4, speed 2.9, radius 0.36, height 68 px, cost 2.
> Behaviour: keeps 4 to 6 tiles away; after a 0.8 s wind-up, fires a **short, bright beam** (length 5 tiles, thin, 1
> damage). The tell is a blue-white spark at the nozzle.
> Poses: idle (visor up, torch pointing down) / walk (swaggering) / wind-up (visor snapped down, torch pointed forward,
> a small blue flame) / attack (a bright blue-white beam shooting forward, sparks) / hurt (visor knocked up, sparks) /
> down (sitting, torch smoking).
>
> **Row 3, `fac_forklift`: Forklift Operator (bruiser).** A big, hi-vis-vested operator in a hard hat, riding a **tiny,
> beaten-up mini-forklift** that he wears like a walker or pushes. Stats: HP 15, speed 2.2, radius 0.75, height 76 px,
> cost 4.
> Behaviour: charges in **straight lines** (wind-up 1.0 s, line length 5 tiles, 2 damage, then stuck 1.2 s if he hits a
> wall: the opening).
> Poses: idle (leaning on the forklift's mast, thumbs up) / walk (rolling forward) / wind-up (revving: forks lowered, a
> puff of exhaust, leaning back) / attack (full speed charge, forks forward, dust cloud behind) / hurt (hard hat flying)
> / down (the forklift tipped on its side, him sitting beside it).
>
> **Row 4, `fac_inspector`: Safety Inspector (debuffer).** A thin inspector with a white hard hat, a clipboard, a
> whistle and a hi-vis vest with a badge. Stats: HP 5, speed 2.7, radius 0.34, height 68 px, cost 3.
> Behaviour: stays 6 to 7 tiles away; after a 1.0 s cast blows the whistle and marks an area: **"OSHA"**, a yellow-black
> hazard circle on the floor, radius 1.8, lasts 3.5 s: you take **+25% damage** inside it.
> Poses: idle (clipboard up, pen ready) / walk (brisk) / wind-up (whistle in mouth, clipboard raised) / attack (a loud
> whistle blast, yellow-black hazard rings) / hurt (clipboard flying) / down (sitting, whistle in the hand, hat off).
>
> **Row 5, `fac_director`: Facilities Director (elite).** A barrel-chested director in a hi-vis blazer over a shirt and
> tie, white hard hat, with a huge **pipe wrench** on his shoulder and a ring of keys. Stats: HP 50, speed 3.0, radius
> 0.8, height 86 px, cost 8.
> Behaviour: 130 degree wrench swing (range 3.0, 0.45 s wind-up, 1 damage) and a charge (2 damage, then stunned 1.5 s).
> Every swing sheds a puff of steam (a scalding cloud, radius 1.0, 2 s).
> Poses: idle (wrench on the shoulder, keys jingling) / walk (heavy stride) / wind-up (wrench raised over his head) /
> attack (wrench smashed down, steam bursting) / hurt (hard hat askew, grimace) / down (sitting, wrench across his
> knees, steam rising).

---

### Kit 4. THE DIRECTORS (floor 8, Executive Suite): one new elite. Palette: slate `#3a4250`, gold `#c9a24a`, lavender `#8d5fd3`

> Draw one extra **single-row** sheet: **1152 x 192 px, 6 cells in a row** (same rules as Part A, cells 01 to 06, columns
> idle, walk, wind-up, attack, hurt, down).
>
> **`hr_director`: HR Director (elite).** A poised, soft-spoken director in a lavender blazer with a name lanyard and
> a gold "HR" pin, carrying a **tablet** like a tray and wearing a perfectly calm smile. The most menacing character
> in the kit because she is so nice. Stats: HP 48, speed 3.0, radius 0.7, height 84 px, cost 8.
> Behaviour: swing (range 2.8, 130 degrees, 0.5 s wind-up, 1 damage) and a charge (2 damage, stunned 1.4 s). She also
> **shields two nearby enemies** (a lavender bubble, 2 hits) every few seconds, like the HR Rep.
> Poses: idle (tablet held in front, gentle smile) / walk (glide-like steps) / wind-up (tablet raised overhead, lavender
> glow) / attack (tablet swung down like a blade, a lavender arc, paper flying) / hurt (smile cracking, tablet
> flickering) / down (sitting, tablet dark, a single tear of eyeliner).

---

## Part C: checklist for vetting the returned sheets

- 30 cells (or 6 for Kit 4), each labelled, on flat #FF00FF, nothing crossing a cell border.
- Everyone faces right, the same scale in every row, feet on the same baseline.
- The wind-up and attack poses differ clearly. The five characters in a kit differ in silhouette and colour.
- Nothing in the characters is magenta or pink. No text except badges.

**Save as (next free sheet numbers):** `assets/sheets/enemy-finance-sheet-12.jpg`, `enemy-legal-sheet-13.jpg`,
`enemy-facilities-sheet-14.jpg`, `enemy-directors-sheet-15.jpg`. Send them back and I will cut them, add the enemy
definitions and AI (the debt markers, root, sticky receipts, decoys, dash-lock, OSHA zone, no-fire zones and the rest all
reuse the existing rusher/shooter/bruiser/auditor/elite helpers), and swap the floor 5 to 8 waves over to the new kits.

---

## Status

**Kit 1, Finance: in the game.** Sheet saved as `assets/sheets/enemy-finance-sheet-12.jpg` (it came back 1113 x 928, a regular 6 x 5 grid),
cut by `python3 tools/build_enemy_kit.py finance` into `src/kit_finance.js`. Enemies `fin_intern`, `fin_cop`, `fin_controller`,
`fin_shell`, `fin_decoy`, `fin_cfo` are in `src/data.js`, and the floor 5 waves use them. Frame clips: idle / walk / windup / attack / hurt
(the "down" frames are cut but unused: enemies vanish when killed, like the IT kit). Mechanics: debt marker (slow patch after the lunge),
sticky receipt (-30% speed for 2 s), the Controller's ledger guard (light non-crit hits do 35%), the Shell Company's two decoys
(`AI.shell` / `AI.decoy`), CFO's Assistant summons Controller + 2 Interns at half HP. `node tools/qa/enemykit.js` covers all of it.

**Kits 2 to 4: in the game too.** Sheets saved as `enemy-legal-sheet-13.jpg`, `enemy-facilities-sheet-14.jpg`, `enemy-directors-sheet-15.jpg`
(`python3 tools/build_enemy_kit.py legal|facilities|directors` -> `src/kit_*.js`). Floors 5 to 8 now use only the new enemies (floor 8 mixes
all four departments with a Director per wave). Mechanics: Paralegal serves papers (root 0.6 s), Process Server fires a fan of papers, Partner
counters the fifth light hit, Clerk of Court locks your dash for 3 s, Judge's hit silences Q and E for 2 s (approximation of the "no-fire zone"),
Custodian leaves a puddle, Welder fires a very fast bolt (approximation of the short beam), Forklift Operator charges in straight lines,
Inspector marks an OSHA zone (+25% damage as whole hearts), Facilities Director leaves steam where the wrench lands, HR Director shields two colleagues
every 6 s. `node tools/qa/enemykit.js` covers all 16.
