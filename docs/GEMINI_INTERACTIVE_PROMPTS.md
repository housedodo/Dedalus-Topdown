# Gemini prompts: the interactive objects for floors 5 to 8

## What is missing

The four new levels were painted **without** their interactive objects on purpose (they change state, so the engine
places them on the empty floor spots listed in `docs/LEVEL_DESIGNS_5_8.md`). None of them exist as art yet, and none exist in
the code either. The existing interactives (doors, turnstiles, server racks, breaker box, elevator) are in sheet 16 and
stay as they are.

| Floor | Room | Objects (14 sprites) |
|---|---|---|
| 5 | Accounts Payable | invoice stack x6 (the floor's timed rule), pneumatic tube station, wall safe, shredder, keycard (the safe needs three) |
| 6 | Legal Department | sliding shelf (long and short orientation), shelf track groove, gavel, evidence locker |
| 7 | Sub-basement Mechanical | valve x4 (the floor's pressure rule), fuse box, dumpster |
| 8 | Executive Suite and Roof | golden parachute case (also used on the roof), corner-office door |

(The rotor-wash lanes on the roof are drawn by the engine as yellow telegraphs, so they need no sprite.)

Each object has **six states** (what the player sees as it changes). Three sheets cover everything.

## How to use this file

Paste **Part A** once per chat, then one **sheet prompt from Part B** per image.

**Sheet format (strict):** one image, **1536 x 1280 px**, a grid of **6 columns x 5 rows** of **256 x 256 px** cells,
numbered 01 to 30 left to right, top to bottom. **Row = one object, column = one state**, the same order as listed. All cells
on flat **#FF00FF** magenta. If Gemini cannot do the full 6 x 5 in one image, ask for rows 1 to 3 and rows 4 to 5 as two images of
the same cell size; the cutter only needs a regular grid.

---

## Part A: shared style and rules (paste first)

> You are drawing **interactive object sprites** for a top-down isometric office-brawler called "Deadalus: Overtime": a dark,
> satirical corporate dystopia. The art is **pixel-art-style, hand-inked**: a dark outline about 2 px thick, flat colour fills
> with 2 to 3 shades per material, no gradients, no anti-aliased blur, no photographic texture. Light comes from the
> top-left; the lit side is warmer. The objects must look like they belong in a real, slightly tired office, only a little
> exaggerated, with chunky readable shapes.
>
> **Camera.** True isometric 2:1 dimetric, as in a city-builder game: floor tiles are 64 x 32 px diamonds, you see the top and two
> sides of every object. Free-standing objects show their **front face to the lower right** (their long side runs along the
> floor diamond's lower-right edge). **Wall-mounted objects** (safe, evidence locker, fuse box, corner-office door, pneumatic
> tube, shredder) are drawn **as if standing against the left wall** with their front face pointing to the lower right;
> the game mirrors them for the right wall. Do not draw any wall behind them: the object only.
>
> **Sheet format (strict)**
> - One image, **1536 x 1280 px**, **6 x 5 grid** of **256 x 256 px** cells numbered 01 to 30. **Each row is one object, each column
>   one state, in the order given.**
> - Background of every cell: flat **#FF00FF**. Never use magenta or pink on the object.
> - Each cell has a small white label in its top-left corner: the number and the name exactly as given.
> - One object per cell, centred horizontally, with at least 12 px of magenta margin on every side. Nothing may touch the cell
>   border or cross into another cell (effects included).
> - **Same scale and same footprint in every state of an object.** The object's base (the lowest point of its footprint) sits on a
>   common baseline **36 px above the cell's bottom edge** in every state, so the game can swap the frames in place. Size: a
>   1 x 1 tile footprint is about 64 px wide at the base; use the sizes given for each object (the cell is 256 px, the object
>   should fill at most about 200 px of it).
> - **State changes must be obvious at 1/3 size**: a different silhouette, a clear colour change (red, amber, green lights) or a
>   visible effect. Effects (steam, sparks, paper, glow, shock rings) are drawn in the same cell, same style, no magenta.
> - No text except short labels on the object itself (a sticker, a sign) where the prompt asks.
>
> After the image, add a **table**: cell number, name, one-line note on what the state means in the game.

---

## Part B: the three sheets

### Sheet 1. FINANCE (floor 5, Accounts Payable). Palette: bottle green `#2f5d46`, brass `#b8923a`, cream `#e8dcc0`, alarm red `#d23a3a`

> Draw the **Finance interactives** sheet, 5 rows (objects) x 6 columns (states).
>
> **Row 1, `invoice_stack`** (cells 01 to 06). A stack of invoices sitting on a desk; footprint **0.5 x 0.5 tile, 30 px high**.
> *Game use:* six of them sit on the desks. Each starts a 6 s fuse; if it is not broken (hit) in time it explodes and the room's
> lights go out for 8 s. Breaking one pays $5. The fuse stages must read as rising danger.
> 01 `invoice_idle` a neat stack of cream pages with a small green "NET 90" tag / 02 `invoice_armed` a red timer sticker appears
> on top and the stack twitches (small motion lines) / 03 `invoice_fuse_hot` red glow, a curl of smoke, the top page curling /
> 04 `invoice_critical` pages bulging, sparks, bright red-white glow (about to blow) / 05 `invoice_exploded` a burst of loose pages
> and confetti, a scorch ring, the stack gone / 06 `invoice_paid` flattened and tidy with a green "PAID" stamp and a tick.
>
> **Row 2, `pneumatic_tube`** (07 to 12). A brass pneumatic tube station: a post with a glass dome, a funnel and a capsule
> chute, a pipe running up; footprint **0.8 x 0.7 tile, 70 px high**; against a wall.
> *Game use:* press F to send a coin up the tube; after a short wait a drop (cash, ticket or a card) comes back.
> 07 `tube_idle` capsule parked in the dome, green lamp / 08 `tube_loaded` a gold coin dropped in, the capsule glowing amber /
> 09 `tube_sending` the capsule shooting up the pipe, speed lines, a puff of air / 10 `tube_waiting` amber lamp, the pipe
> rattling, tiny vibration marks / 11 `tube_delivered` the capsule back in the dome with coins and a receipt spilling out, green
> lamp, sparkle / 12 `tube_jammed` smoke, a red lamp, the dome cracked.
>
> **Row 3, `safe`** (13 to 18). A green steel wall safe with a big round door and a brass wheel; footprint **1.3 x 0.75 tile, 70 px
> high**; against a wall. Three small LED slots on its front, one per keycard.
> *Game use:* needs three keycards found on the floor; opens for a big reward.
> 13 `safe_locked` shut, three red LEDs / 14 `safe_one_card` one green LED, two red / 15 `safe_ready` three green LEDs, the wheel
> gleaming / 16 `safe_opening` the door ajar, golden light spilling out / 17 `safe_open` the door wide open, gold and cash visible
> inside / 18 `safe_looted` door wide open, empty inside, dust, LEDs dark.
>
> **Row 4, `shredder`** (19 to 24). An industrial paper shredder with a wide feed slot and a bin; footprint **1.6 x 1.1 tile, 50 px
> high**; against a wall.
> *Game use:* destroys a debt marker if you throw it in; sometimes jams.
> 19 `shredder_idle` grey steel, a green lamp, a little confetti in the bin / 20 `shredder_humming` the lamp bright, small vibration
> marks / 21 `shredder_feeding` pages going into the slot, motion lines / 22 `shredder_shredding` confetti shooting from the
> bin, the whole body shaking / 23 `shredder_jammed` smoke and a red lamp, a page stuck in the slot / 24 `shredder_emptied` a clean
> empty bin, a green lamp.
>
> **Row 5, `keycard`** (25 to 30). A green plastic access card with a brass chip and a stripe, a tiny "F" logo; a floor pickup, footprint
> **0.4 x 0.4 tile, 20 px high**.
> *Game use:* three are hidden on the floor; collecting each lights an LED on the safe.
> 25 `card_floor` lying flat on the floor / 26 `card_glint` the same with a bright star glint on one corner / 27 `card_float` hovering a
> few pixels up, a soft glow and a small shadow / 28 `card_icon` front-facing flat icon, **no floor, centred**, for the HUD / 29 `card_pickup`
> a burst of sparkles and a ring where it was / 30 `card_gone` just a faint dust mark and a tiny shine on the floor.

---

### Sheet 2. LEGAL (floor 6, Legal Department). Palette: oxblood `#6e2630`, walnut `#5a3a24`, marble grey `#b9bcc4`, brass `#c9a24a`

> Draw the **Legal interactives** sheet, 5 rows x 6 columns.
>
> **Row 1, `sliding_shelf_long`** (01 to 06). A heavy wooden library shelf block on rollers, full of law books; footprint **2.0 x 0.8
> tile, 90 px high**, the long side facing lower-right.
> *Game use:* every 20 s one row slides along a brass floor groove and blocks or opens a lane; a telegraph shows which.
> 01 `shelf_idle` still, full of books / 02 `shelf_warn_a` amber warning lights on its ends, books rattling / 03 `shelf_warn_b` the
> same with brighter lights and a lift of dust / 04 `shelf_sliding` motion blur lines along the long side, wheels turning, a few books
> shaking loose / 05 `shelf_stopped` a heavy stop: a dust puff and two books tumbling / 06 `shelf_spilled` books scattered on the
> floor in front of it.
>
> **Row 2, `sliding_shelf_short`** (07 to 12). The same shelf turned: footprint **0.8 x 2.0 tile**, 90 px high, the long side
> running along the floor diamond's **lower-left** edge. The same six states in the same order: `shelf2_idle`, `shelf2_warn_a`,
> `shelf2_warn_b`, `shelf2_sliding`, `shelf2_stopped`, `shelf2_spilled`.
>
> **Row 3, `shelf_track`** (13 to 18). A floor groove for the shelves, a **brass inlaid channel 0.4 tile wide**, drawn as **1 tile long
> floor pieces** (flat on the floor, no height). 13 `track_long_dir` straight piece running along the lower-right direction / 14
> `track_short_dir` straight piece running along the lower-left direction / 15 `track_end_a` a rounded end cap, long direction /
> 16 `track_end_b` a rounded end cap, short direction / 17 `track_lit_long` the long piece glowing amber (telegraph) / 18 `track_lit_short`
> the short piece glowing amber.
>
> **Row 4, `gavel`** (19 to 24). A big wooden judge's gavel on a brass sound block, sitting on the bench; footprint **0.8 x 0.6 tile, 40 px
> high**.
> *Game use:* press F once per floor to stun every enemy for 1 s.
> 19 `gavel_ready` resting, a faint gold glow / 20 `gavel_raised` lifted high / 21 `gavel_strike` the head hitting the block, a big impact
> flash / 22 `gavel_shock` the head resting on the block, with a ring of shock stars and sound lines around it / 23 `gavel_spent` dull,
> no glow, a hairline crack on the block / 24 `gavel_reset` the gold glow coming back.
>
> **Row 5, `evidence_locker`** (25 to 30). A grey steel evidence locker with a barred window and a red tag, **footprint 0.8 x 0.8 tile, 70 px
> high**; against a wall.
> *Game use:* opens once to give a free perk reroll.
> 25 `locker_locked` shut, a red light, a "SEALED" tag / 26 `locker_unlocking` the red light turning green, the door unlatching / 27 `locker_open`
> the door wide, three glowing cards inside / 28 `locker_reroll` the cards fanning out of the locker in the air, sparkles / 29 `locker_empty`
> open and empty, the light off / 30 `locker_used` shut again with a green "REVIEWED" sticker and a dark light.

---

### Sheet 3. FACILITIES AND EXECUTIVE (floors 7 and 8). Palette: rust `#9a5a2e`, caution yellow `#e0b22a`, steel `#6b7684`, executive gold `#c9a24a`, slate `#3a4250`

> Draw the **Facilities and Executive interactives** sheet, 5 rows x 6 columns.
>
> **Row 1, `valve`** (01 to 06). A red hand-wheel valve on a short steel pipe stub with a round pressure gauge; footprint **0.8 x 0.8 tile,
> 50 px high**.
> *Game use:* four valves build pressure over time; at 100% the nearest pipe vents scalding steam. Hold F to turn one and bleed the pressure.
> 01 `valve_low` the gauge needle in green, calm / 02 `valve_mid` the needle in amber, a thin wisp of steam / 03 `valve_high` the needle deep
> in red, the gauge glowing, hot hissing steam lines / 04 `valve_venting` a strong white steam jet shooting out sideways / 05 `valve_turning`
> the wheel mid-spin with motion blur, a hand-sized grip mark / 06 `valve_shut` the wheel locked, the gauge blue and the pipe lightly frosted.
>
> **Row 2, `fuse_box`** (07 to 12). A grey metal fuse box with a hinged door, hazard sticker and a thick cable, **footprint 0.4 x 0.7 tile,
> 60 px high**; on a wall.
> *Game use:* pull it to kill the lights for a while (it also spoils enemies' ranged accuracy).
> 07 `fuse_closed` shut, a tiny green light / 08 `fuse_open` the door open, a row of glowing switches / 09 `fuse_pulled` one big lever pulled
> down, a bright spark / 10 `fuse_dark` all lights off, a thin curl of smoke, dead dark / 11 `fuse_sparking` sparks flying, the door
> hanging / 12 `fuse_reset` shut again with a dim amber light.
>
> **Row 3, `dumpster`** (13 to 18). A green steel dumpster with a hinged lid and caster wheels, scuffed and dented; footprint **1.8 x 1.8 tile,
> 62 px high**.
> *Game use:* hide in it for 3 s: enemies lose track of you.
> 13 `dump_closed` the lid shut / 14 `dump_lid_up` the lid lifting, a dark gap / 15 `dump_occupied` the lid shut, a subtle bulge and a tiny glowing
> lantern-slit in the front (so it is clear someone is inside) / 16 `dump_hiding` the lid a hand's width ajar with a pair of eyes peeking out
> / 17 `dump_popped` the lid flung open, trash flying / 18 `dump_dented` shut, a fresh big dent and a few scattered bags.
>
> **Row 4, `parachute_case`** (19 to 24). The golden parachute: a gold rucksack-parachute pack on a marble pedestal inside a glass case;
> footprint **1.2 x 1.2 tile, 70 px high**.
> *Game use:* cash out of the run for a bonus. Also used on the roof, on a plain plinth in the open (the game hides the glass there).
> 19 `chute_intact` the pack glowing gently in an intact glass case / 20 `chute_hover` the glow pulsing, light rays, a "GOLDEN PARACHUTE" plate / 21
> `chute_cracking` cracks across the glass / 22 `chute_open` the glass slid up, the pack freed, bright glow / 23 `chute_lifted` the pack rising
> off the pedestal, sparkles / 24 `chute_empty` the pedestal and an empty open case, dust.
>
> **Row 5, `corner_office_door`** (25 to 30). A secret door in a wall: a single heavy door **1 tile wide, 90 px high**, built into a panelled
> wall; **only the door, no wall behind it**. Wall-mounted, front face to the lower right.
> *Game use:* a hidden route that skips a wave and pays double. It looks like plain wall at first.
> 25 `door_disguised` a plain walnut wall panel with only a very faint seam / 26 `door_seam_glow` the seam glowing gold, a hint of brass hinge / 27
> `door_ajar` a gold-lit door a hand ajar / 28 `door_open` swung wide with a gold-lit room beyond and a plaque "CEO" / 29 `door_closed` the door
> shut, locked, a red light / 30 `door_sign` the door shut, with a large engraved brass sign "BY APPOINTMENT".

---

## Part C: checklist for vetting the returned sheets

- 30 cells, each labelled, on flat #FF00FF, nothing crossing a cell border.
- Each row is one object: the same footprint, scale, outline and base position in all six states.
- States are readable at 1/3 size and ordered as listed.
- Wall-mounted objects have no wall behind them; free-standing ones face lower-right.
- No magenta on the objects. No text except the short labels listed.

**Save as:** `assets/sheets/interactive-finance-sheet-16.jpg`, `interactive-legal-sheet-17.jpg`, `interactive-facilities-exec-sheet-18.jpg`.
Send them back and I will cut them into `DD.iaArt` like sheet 16, then write the behaviour (the invoice fuse and blackout, pneumatic
tube, safe and keycards, shredder, sliding shelves, gavel, evidence locker, the valve pressure system, fuse box, dumpster hiding,
golden parachute and the corner-office route) and place them on the floor spots in `docs/LEVEL_DESIGNS_5_8.md`.

---

## Status: sheets 16–18 are in the game

Art: `assets/sheets/interactive-*-sheet-16/17/18.jpg` → `tools/build_fixtures.py` → `src/fixart.js`. Rules: `src/fixtures.js` (`DD.fix`), listed per floor in `def.fixtures` in `src/data.js`. QA: `tools/qa/fixtures.js`.

Positions are **not** the coordinates in this doc or `LEVEL_DESIGNS_5_8.md` (those were for 20×20 drafts). Each object is placed deterministically on free, reachable floor away from spawn, boss and exit, 5.5 tiles apart.

| Object | Implemented | Approximation |
|---|---|---|
| Invoice stack ×4 | arms in fights, 6 s fuse, slap it for $5, else blast + 8 s blackout | – |
| Pneumatic tube | $5 coin, refund $12 after 5 s, 20% jam | – |
| Keycards ×3 + safe | walk over cards; 3 opens safe: $40 + 1 HP | – |
| Shredder | clears sticky receipt, root, gag, debt marks; 25 s cooldown | no enemy "paper jam" effect |
| Sliding shelves ×3 | warn, slide 3 tiles, shove + 1 damage | – |
| Gavel | once: all enemies near-frozen for 1.5 s | – |
| Evidence locker | once: one free perk re-route | not a free *perk*, a free re-roll |
| Valves ×4 | shared pressure gauge, hold F to bleed, vents scald | – |
| Fuse box | 10 s blackout, enemies slowed | enemies get slower, not less accurate |
| Dumpster | hide 3 s: invulnerable, rooted, hidden | enemies do not lose track, you are just immune |
| Golden parachute | press F twice: +$150 and the run ends as a win | – |
| Corner-office door | $60 + full heal, once | does not skip a wave |
