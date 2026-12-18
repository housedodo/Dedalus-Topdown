# Four new levels, designed to the tile

Hand this file to Gemini together with `docs/GEMINI_DESIGN_BRIEF.md` (the style and technical rules). Each level below
is a complete design: placements in tiles and screen pixels, a top-down map, a prop table with footprints and heights,
the interactives to leave out of the painting, enemy markers, hazards, enemies, the boss, and a ready-to-paste image prompt.

The levels are Floors 5 to 8 of the "Tower" extension described in `docs/FLOOR_CONCEPTS.md`. Every number was checked by
`tools/level_design/check.py`: no two solid props overlap, nothing leaves the floor, the player
spawn, boss spot, exit and enemy markers are all connected, and the boss spot has a clear 3 x 3 patch.

## The grid used by all four rooms (read this first)

- **Floor:** a **19 x 19 tile square**. World x runs along the right-hand back wall (wall **a**, at y = 0) from left to right; world y runs along the left-hand back wall (wall **b**, at x = 0) from top to bottom.
- **Projection:** a point (x, y) on the floor is drawn at screen pixel `px = 672 + (x - y) * 32`, `py = 120 + (x + y) * 16` on the 1344 x 756 plate. A height of z px lifts it by z pixels.
- **Corners:** back (0, 0) at (672, 120), right (19, 0) at (1280, 424), left (0, 19) at (64, 424), front (19, 19) at (672, 728).
- **Walls:** about 115 px tall, so the back corner reaches y = 5. Only the two back walls are painted (no front walls).
- **HUD zones to keep free of important detail:** top-left (0..292, 0..90), top-right (1180..1344, 0..90), bottom-left (0..292, 668..756), bottom-right (1180..1344, 630..756). The diamond never reaches them.
- **Footprint size on screen:** a prop of w x d tiles is about (w + d) * 32 px wide and (w + d) * 16 px tall on the floor, plus its height.
- **Doors:** painted closed on the back walls. Office door = 1 tile, double door = 1.5 tiles, roll-up door = 2 tiles. The engine overlays the open art.
- **Clear patches:** a 3 x 3 tile patch at the player spawn and at the boss spot. Aisles at least 1.5 tiles wide wherever possible.
- **Props:** each solid prop must keep its footprint exactly (that is the collision). Taller art may overhang the footprint upward, never sideways.
- **Interactive objects are not painted** (they change state, the engine places them). Leave the marked floor spots empty.

## Level 5: Accounts Payable

**Department:** Finance  |  **Palette:** bottle green #2f6b4f, brass #c9a24a, cream #efe6cc, oxblood accent #7a2a2a

*The ledger floor. Green-shaded lamps, rolling ladders, a glass counting room in the centre, pneumatic tubes along the walls.*

**The rule of this level:** INVOICES: six paper stacks on the desks arm a 6-second fuse when the first wave spawns. Hit a stack to break it (+$5). An invoice that goes off blacks out the lights for 8 s.

### 1. Key points

| What | Tiles | Screen px (1344 x 756) |
|---|---|---|
| Back corner (0, 0) | (0, 0) | (672, 120) |
| Right corner (19, 0) | (19, 0) | (1280, 424) |
| Left corner (0, 19) | (0, 19) | (64, 424) |
| Front corner (19, 19) | (19, 19) | (672, 728) |
| Player spawn (clear 3 x 3) | (9.5, 16.0) | (464, 528) |
| Boss spot, Ms. Tally, Chief Accountant (clear 3 x 3) | (13.5, 13.5) | (672, 552) |
| Exit door, wall a (office door, 1 tile) | x = 14.5 | (1136, 352) |
| Staff door, wall b (office door: staff spawn) | y = 6.5 | (464, 224) |
| Staff door, wall b (office door: staff spawn) | y = 12.5 | (272, 320) |
| Staff door, wall a (office door: staff spawn) | x = 4.5 | (816, 192) |

### 2. Top-down map (1 character = 1 tile; `@` spawn, `B` boss)

x runs left to right along wall a (back-right wall); y runs top to bottom along wall b (back-left wall). Lower-case or repeated letters are non-solid floor decor.

```
     0123456789012345678
y= 0 ..bbbQQOOOObPPbbbb.
y= 1 AA...QQOOOO.PP.....
y= 2 AAIII.........LLLL.
y= 3 AAIII.........LLLL.
y= 4 AAIII.........LLLL.
y= 5 AA....CCCCCCC......
y= 6 AAJJJ.DHH...E..MMM.
y= 7 AAJJJ.D.GGG.E..MMM.
y= 8 AAJJJ.D.GGG.E..MMM.
y= 9 AA....D.GGG.E......
y=10 AA....D.....E....R.
y=11 AAKKK.DFFFFFF......
y=12 AAKKK..............
y=13 AA...........B..SSS
y=14 AA.....UU.......SSS
y=15 AANNNN.............
y=16 AANNNN...@.......T.
y=17 AA...............T.
y=18 ...................
```

Legend: `A` Ledger shelving wall, `B` Pneumatic tube bundle along wall a, `C` Counting room glass wall, `D` Counting room glass wall, `E` Counting room glass wall, `F` Counting room glass wall, `G` Counting table with coin trays, `H` Wall safe, `I` Desk pod A, `J` Desk pod B, `K` Desk pod C, `L` Desk pod D, `M` Desk pod E, `N` Desk pod F, `O` Filing cabinets, 4 wide, `P` Industrial shredder, `Q` Potted ficus, `R` Water cooler, `S` Waiting bench, `T` Potted palm, `U` Document trolley.

### 3. Props to paint (with placement)

Footprints are on the floor; "front corner" is where the prop touches the floor closest to the viewer (a good anchor for the sprite). Paint every solid prop with a 1 px dark outline; leave the footprint exactly as listed so collision matches.

| Id | Prop | Footprint tiles `[x0, y0, x1, y1]` | Size (tiles) | Height | Solid | Front corner (px) | Look |
|---|---|---|---|---|---|---|---|
| `ledger_wall` | Ledger shelving wall (rolling ladder rail on top) | `[0.2, 1.0, 1.2, 17.5]` | 1.0 x 16.5 | 110 px | yes | (150, 419) | floor-to-ceiling shelves of green and tan ledgers, brass ladder rail, one ladder leaning at y=9. 1 long strip; paint as 3 sections |
| `tube_run` | Pneumatic tube bundle along wall a | `[2.0, 0.2, 17.5, 0.9]` | 15.5 x 0.7 | 100 px | no | (1203, 414) | brass tubes on the upper wall, 3 parallel, small station at x=9. wall dressing, not solid |
| `count_wall_n` | Counting room glass wall (north) | `[6.5, 5.5, 12.5, 5.9]` | 6.0 x 0.4 | 95 px | yes | (883, 414) | green-tinted glass panes with brass frame, half see-through. door gap at x 8.9-10.7 painted as open frame |
| `count_wall_w` | Counting room glass wall (west) | `[6.5, 5.9, 6.9, 11.5]` | 0.4 x 5.6 | 95 px | yes | (525, 414) | same glass. door gap at y 8.5-10.0 |
| `count_wall_e` | Counting room glass wall (east) | `[12.1, 5.9, 12.5, 11.5]` | 0.4 x 5.6 | 95 px | yes | (704, 504) | same glass. solid |
| `count_wall_s` | Counting room glass wall (south) | `[6.9, 11.1, 12.1, 11.5]` | 5.2 x 0.4 | 95 px | yes | (691, 498) | same glass. door gap at x 8.9-10.7 |
| `count_table` | Counting table with coin trays | `[8.3, 7.5, 10.7, 9.3]` | 2.4 x 1.8 | 42 px | yes | (717, 440) | long oak table, brass coin sorters, a mechanical adding machine. inside the room |
| `safe` | Wall safe (big, round door, closed) | `[7.3, 5.95, 8.6, 6.7]` | 1.3 x 0.75 | 70 px | yes | (733, 365) | green steel safe with brass wheel, stands against the room glass inside. interactive position; paint closed |
| `pod_a` | Desk pod A | `[1.8, 2.2, 5.0, 4.6]` | 3.2 x 2.4 | 48 px | yes | (685, 274) | two facing oak desks, green banker lamps, paper stacks, a CRT. invoice stack #1 on the left desk |
| `pod_b` | Desk pod B | `[1.8, 6.4, 5.0, 8.8]` | 3.2 x 2.4 | 48 px | yes | (550, 341) | same style. invoice stack #2 |
| `pod_c` | Desk pod C | `[1.8, 10.6, 5.0, 13.0]` | 3.2 x 2.4 | 48 px | yes | (416, 408) | same style. invoice stack #3 |
| `pod_d` | Desk pod D | `[14.4, 2.0, 17.6, 4.4]` | 3.2 x 2.4 | 48 px | yes | (1094, 472) | same style, facing the exit door. invoice stack #4 |
| `pod_e` | Desk pod E | `[14.6, 6.2, 17.8, 8.6]` | 3.2 x 2.4 | 48 px | yes | (966, 542) | same style. invoice stack #5 |
| `pod_f` | Desk pod F | `[2.0, 14.6, 5.2, 17.0]` | 3.2 x 2.4 | 48 px | yes | (294, 475) | same style, near spawn. invoice stack #6 |
| `cabs_n` | Filing cabinets, 4 wide | `[6.8, 0.3, 10.8, 1.3]` | 4.0 x 1.0 | 60 px | yes | (976, 314) | grey-green steel cabinets with brass labels, against wall a |
| `shred` | Industrial shredder | `[11.6, 0.3, 13.2, 1.4]` | 1.6 x 1.1 | 50 px | yes | (1050, 354) | grey steel, paper confetti spilling. interactive: destroys a debt marker |
| `plant_1` | Potted ficus | `[5.4, 0.4, 6.2, 1.2]` | 0.8 x 0.8 | 55 px | yes | (832, 238) | in a brass pot |
| `cooler` | Water cooler | `[17.2, 10.2, 18.0, 11.0]` | 0.8 x 0.8 | 45 px | yes | (896, 584) | against wall (east side) |
| `couch` | Waiting bench (two seats) | `[16.0, 13.0, 18.2, 14.2]` | 2.2 x 1.2 | 30 px | yes | (800, 638) | oxblood leather, brass studs. the clear 3x3 boss patch is just west of it |
| `plant_2` | Potted palm | `[16.6, 16.4, 17.6, 17.4]` | 1.0 x 1.0 | 70 px | yes | (678, 680) |  |
| `trolley` | Document trolley | `[7.0, 13.8, 8.8, 14.6]` | 1.8 x 0.8 | 32 px | yes | (486, 494) | brass cart with ledgers. near spawn, cover |

### 4. Interactive objects (do NOT paint these; leave the floor clear)

| Object | Where | Note |
|---|---|---|
| invoice stacks x6 | on pods A-F as listed | engine-placed; paint pods WITHOUT the stacks, leave a 0.5x0.5 tile clear spot on each desk |
| pneumatic tube station | [8.6,0.3,9.4,1.0] | engine-placed |
| safe door | safe prop above | engine-placed state change |

### 5. Enemy spawn markers (floor spots to keep clear)

(3.0, 14.0) = (320, 392) px, (17.0, 15.5) = (720, 640) px, (16.0, 9.5) = (880, 528) px, (5.5, 2.0) = (784, 240) px, (10, 13) = (576, 488) px

### 6. Gameplay notes

- **Hazards:** Invoice fuse (6 s). Late invoice = lights out 8 s: the engine darkens the room, so paint the room fully lit.
- **Enemies:** Auditor Intern (rusher, drops a debt marker that slows you), Expense Cop (ranged, sticky receipts), Controller (bruiser, shield breaks only on crits), Shell Company (debuffer, 2 decoys), elite CFO's Assistant. Boss: Ms. Tally, rolls a ladder across the arena, then "balances the books" (shields every enemy for the damage you dealt in the last 10 s).
- **Mood and light:** warm lamp pools on a cool green floor; brass highlights; paper everywhere.
- **Floor:** dark green carpet #2f4a40 with a thin brass inlay border; tiled marble inside the counting room.
- **Layout check (computed):** spawn, boss spot, exit and every marker are connected for a 0.9-tile-wide body; the main route is about 1.0 to 1.5 tiles wide in places, so a boss-sized body (1.7 wide) needs the clear patches around the boss spot; keep the aisles as drawn.
- **Walkable floor:** about 40% of the 19 x 19 floor is free for a player-sized body.

### 7. Image prompt for the room plate

```
Isometric pixel-art office room, true 2:1 dimetric projection (64 x 32 px floor tiles, edges at 26.57 degrees), 1344 x 756 canvas, back corner of the room at the top centre at about (672, 5), two back walls only (left wall b runs down-left, right wall a runs down-right), no front walls, whole floor visible as a diamond with dark navy void around it. The floor is a 19 x 19 tile square: its corners are at about (672, 120) back, (1280, 424) right, (64, 424) left, (672, 728) front. Wall height about 115 px. THEME: Accounts Payable: The ledger floor. Green-shaded lamps, rolling ladders, a glass counting room in the centre, pneumatic tubes along the walls. PALETTE: bottle green #2f6b4f, brass #c9a24a, cream #efe6cc, oxblood accent #7a2a2a. FLOOR: dark green carpet #2f4a40 with a thin brass inlay border; tiled marble inside the counting room. Place these objects exactly (tile footprints given as [x0, y0, x1, y1], x along the right wall, y along the left wall): Ledger shelving wall (rolling ladder rail on top) at [0.2, 1.0, 1.2, 17.5]; Pneumatic tube bundle along wall a at [2.0, 0.2, 17.5, 0.9]; Counting room glass wall (north) at [6.5, 5.5, 12.5, 5.9]; Counting room glass wall (west) at [6.5, 5.9, 6.9, 11.5]; Counting room glass wall (east) at [12.1, 5.9, 12.5, 11.5]; Counting room glass wall (south) at [6.9, 11.1, 12.1, 11.5]; Counting table with coin trays at [8.3, 7.5, 10.7, 9.3]; Wall safe (big, round door, closed) at [7.3, 5.95, 8.6, 6.7]; Desk pod A at [1.8, 2.2, 5.0, 4.6]; Desk pod B at [1.8, 6.4, 5.0, 8.8]; Desk pod C at [1.8, 10.6, 5.0, 13.0]; Desk pod D at [14.4, 2.0, 17.6, 4.4]; Desk pod E at [14.6, 6.2, 17.8, 8.6]; Desk pod F at [2.0, 14.6, 5.2, 17.0]; Filing cabinets, 4 wide at [6.8, 0.3, 10.8, 1.3]; Industrial shredder at [11.6, 0.3, 13.2, 1.4]; Potted ficus at [5.4, 0.4, 6.2, 1.2]; Water cooler at [17.2, 10.2, 18.0, 11.0]; Waiting bench (two seats) at [16.0, 13.0, 18.2, 14.2]; Potted palm at [16.6, 16.4, 17.6, 17.4]; Document trolley at [7.0, 13.8, 8.8, 14.6]. Leave the floor clear (no objects) at the player spawn (9.5, 16.0), the boss spot (13.5, 13.5) (3 x 3 tiles), and these interactive spots: invoice stacks x6 on pods A-F as listed; pneumatic tube station [8.6,0.3,9.4,1.0]; safe door safe prop above. Aisles at least 1.5 tiles wide. Every object has a 1 px dark outline (#111b24). No people, no characters, no UI, no text overlays except signs painted on walls. Doors painted closed on the back walls at: wall b y=6.5; wall b y=12.5; wall a x=4.5 and the exit at wall a x=14.5. Light from the top-left, flat cel shading, no gradients, no blur.
```


---

## Level 6: Legal Department: Courtroom and Library

**Department:** Legal  |  **Palette:** oxblood #6a2a2a, walnut #6b4528, marble grey #b8b8b0, brass #c9a24a

*Two-storey law library wrapped around a mock courtroom. Dark wood, marble, green banker lamps, a gavel that has seen things.*

**The rule of this level:** OBJECTIONS: three sliding library shelves change position every 20 s (telegraphed 2 s earlier by a flashing floor strip). A shelf that slides onto you deals 1 damage and pushes you along the track.

### 1. Key points

| What | Tiles | Screen px (1344 x 756) |
|---|---|---|
| Back corner (0, 0) | (0, 0) | (672, 120) |
| Right corner (19, 0) | (19, 0) | (1280, 424) |
| Left corner (0, 19) | (0, 19) | (64, 424) |
| Front corner (19, 19) | (19, 19) | (672, 728) |
| Player spawn (clear 3 x 3) | (9.5, 16.5) | (448, 536) |
| Boss spot, Judge Harlan (clear 3 x 3) | (9.5, 4.5) | (832, 344) |
| Exit door, wall b (double oak door, 1.5 tiles) | y = 4.5 | (528, 192) |
| Staff door, wall a (oak door: staff spawn) | x = 16.5 | (1200, 384) |
| Staff door, wall a (oak door: staff spawn) | x = 3.5 | (784, 176) |
| Staff door, wall b (oak door: staff spawn) | y = 13.5 | (240, 336) |

### 2. Top-down map (1 character = 1 tile; `@` spawn, `B` boss)

x runs left to right along wall a (back-right wall); y runs top to bottom along wall b (back-left wall). Lower-case or repeated letters are non-solid floor decor.

```
     0123456789012345678
y= 0 .BBBBBBOCCCCCDD....
y= 1 .BBBBBB.CCCCCDD....
y= 2 ...................
y= 3 ......EE.......FFF.
y= 4 .........B.....FFF.
y= 5 ...GGGG....HHHHFFF.
y= 6 AA.GGGG....HHHHFFF.
y= 7 AA.............FFF.
y= 8 AA.............FFF.
y= 9 AA.IIIIII..JJJJJ...
y=10 AA.................
y=11 AA.KKKKK...LLLLL...
y=12 AA.KKKKK...LLLLL...
y=13 AA...............PP
y=14 AA.MMMMM...NNNNN.PP
y=15 AA.................
y=16 AA.......@...SS....
y=17 AAQ..............R.
y=18 ...................
```

Legend: `A` Two-storey library wall with gallery walkway, `B` Library shelves along wall a, `C` Judge's bench, `D` Witness stand, `E` Clerk's desk, `F` Jury box, `G` Plaintiff table, `H` Defendant table, `I` Courtroom bar railing, west, `J` Courtroom bar railing, east, `K` Gallery bench row 1, `L` Gallery bench row 2, `M` Gallery bench row 3, `N` Gallery bench row 4, `O` US flag and state flag on poles, `P` Lady Justice statue on a plinth, `Q` Floor lamp, `R` Floor lamp, `S` Book return cart.

### 3. Props to paint (with placement)

Footprints are on the floor; "front corner" is where the prop touches the floor closest to the viewer (a good anchor for the sprite). Paint every solid prop with a 1 px dark outline; leave the footprint exactly as listed so collision matches.

| Id | Prop | Footprint tiles `[x0, y0, x1, y1]` | Size (tiles) | Height | Solid | Front corner (px) | Look |
|---|---|---|---|---|---|---|---|
| `library_wall` | Two-storey library wall with gallery walkway (decor) | `[0.2, 6.0, 1.4, 18.0]` | 1.2 x 12.0 | 115 px | yes | (141, 430) | dark wood shelves of leather books, a brass rail walkway halfway up (not walkable), rolling ladder. paint along wall b from y=6 to y=18 |
| `library_back` | Library shelves along wall a | `[1.5, 0.2, 6.5, 1.3]` | 5.0 x 1.1 | 100 px | yes | (838, 245) | same shelves, ladder at x=4 |
| `bench_judge` | Judge's bench | `[8.0, 0.3, 12.4, 2.0]` | 4.4 x 1.7 | 75 px | yes | (1005, 350) | raised walnut bench with brass trim, a gavel, scales of justice on the wall behind. boss stands in front of it |
| `witness` | Witness stand | `[13.2, 0.4, 14.8, 1.8]` | 1.6 x 1.4 | 55 px | yes | (1088, 386) | small walnut box with a microphone |
| `clerk` | Clerk's desk | `[5.6, 2.6, 7.6, 3.6]` | 2.0 x 1.0 | 40 px | yes | (800, 299) | low walnut desk, brass nameplate, stacks of folders |
| `jury` | Jury box (two rows of chairs, railing) | `[14.8, 3.2, 18.0, 8.4]` | 3.2 x 5.2 | 50 px | yes | (979, 542) | raised walnut box with 12 oxblood chairs, brass railing. solid as one block |
| `table_p` | Plaintiff table | `[3.4, 5.4, 6.4, 6.8]` | 3.0 x 1.4 | 38 px | yes | (659, 331) | walnut table, two chairs, a stack of binders. cover for the player |
| `table_d` | Defendant table | `[11.2, 5.4, 14.2, 6.8]` | 3.0 x 1.4 | 38 px | yes | (909, 456) | mirror of the plaintiff table, a lone water jug. cover |
| `bar_w` | Courtroom bar railing, west | `[3.2, 9.0, 8.4, 9.35]` | 5.2 x 0.35 | 36 px | yes | (642, 404) | walnut railing with brass posts. gap x 8.4-10.6 is the gate, painted open |
| `bar_e` | Courtroom bar railing, east | `[10.6, 9.0, 15.4, 9.35]` | 4.8 x 0.35 | 36 px | yes | (866, 516) | same |
| `pews_a` | Gallery bench row 1 | `[3.4, 11.2, 8.0, 12.1]` | 4.6 x 0.9 | 30 px | yes | (541, 442) | walnut pew, oxblood cushion |
| `pews_b` | Gallery bench row 2 | `[11.0, 11.2, 15.6, 12.1]` | 4.6 x 0.9 | 30 px | yes | (784, 563) | same. aisle x 8.0-11.0 |
| `pews_c` | Gallery bench row 3 | `[3.4, 13.6, 8.0, 14.5]` | 4.6 x 0.9 | 30 px | yes | (464, 480) | same |
| `pews_d` | Gallery bench row 4 | `[11.0, 13.6, 15.6, 14.5]` | 4.6 x 0.9 | 30 px | yes | (707, 602) | same |
| `flag_us` | US flag and state flag on poles | `[6.8, 0.3, 7.6, 0.9]` | 0.8 x 0.6 | 95 px | yes | (886, 256) | gold fringe |
| `statue` | Lady Justice statue on a plinth | `[17.0, 13.0, 18.2, 14.2]` | 1.2 x 1.2 | 85 px | yes | (800, 638) | marble, blindfold, a coffee cup in her scale (joke) |
| `lamp_a` | Floor lamp (green shade) | `[2.2, 16.8, 2.8, 17.4]` | 0.6 x 0.6 | 65 px | yes | (205, 443) | brass stand |
| `lamp_b` | Floor lamp (green shade) | `[17.0, 16.6, 17.6, 17.2]` | 0.6 x 0.6 | 65 px | yes | (685, 677) | brass stand |
| `cart` | Book return cart | `[13.0, 16.0, 14.6, 16.8]` | 1.6 x 0.8 | 34 px | yes | (602, 622) | brass cart, leather books. cover near spawn |

### 4. Interactive objects (do NOT paint these; leave the floor clear)

| Object | Where | Note |
|---|---|---|
| sliding shelf A | track y=3.2..4.0 along x 1.5..8.5; shelf block 2.0x0.8 tiles h 90 | engine-placed; paint the track as a brass floor groove 0.4 tile wide |
| sliding shelf B | track x=2.6..3.4 along y 10..16; block 0.8x2.0 | engine-placed |
| sliding shelf C | track y=16.0..16.8 along x 4..12; block 2.0x0.8 | engine-placed |
| gavel | [9.6,2.1,10.4,2.7] on the bench | engine-placed; stuns all for 1 s, once per floor |
| evidence locker | [17.2,10.4,18.0,11.2] against wall (east) | engine-placed; free perk reroll |

### 5. Enemy spawn markers (floor spots to keep clear)

(3, 3) = (672, 216) px, (14.5, 2.5) = (1056, 392) px, (4, 17) = (256, 456) px, (16, 17) = (640, 648) px, (10, 10.5) = (656, 448) px

### 6. Gameplay notes

- **Hazards:** Sliding shelves (telegraphed). Verdict: boss circle (see enemies).
- **Enemies:** Paralegal (rusher, serves papers: a bullet that roots 0.6 s), Process Server (ranged, long cone), Partner (bruiser, counters a 5-hit light chain), Clerk of Court (debuffer: puts your dash on cooldown), elite Judge-in-training (hits create 2 s no-fire zones). Boss: Judge Harlan: Opening Statement (projectile fans), Cross-Examination (bans one weapon for 8 s), Verdict (large telegraphed circle, 3 damage).
- **Mood and light:** dark wood and green lamp glow, cool marble floor in the well of the court.
- **Floor:** marble tile (grey/cream checker 1x1 tile) in the well and aisle; dark red carpet #5a2424 in the gallery; walnut parquet in the library strip.
- **Layout check (computed):** spawn, boss spot, exit and every marker are connected for a 0.9-tile-wide body; a 1.5-tile-wide body also gets from spawn to the boss and to the exit.
- **Walkable floor:** about 42% of the 19 x 19 floor is free for a player-sized body.

### 7. Image prompt for the room plate

```
Isometric pixel-art office room, true 2:1 dimetric projection (64 x 32 px floor tiles, edges at 26.57 degrees), 1344 x 756 canvas, back corner of the room at the top centre at about (672, 5), two back walls only (left wall b runs down-left, right wall a runs down-right), no front walls, whole floor visible as a diamond with dark navy void around it. The floor is a 19 x 19 tile square: its corners are at about (672, 120) back, (1280, 424) right, (64, 424) left, (672, 728) front. Wall height about 115 px. THEME: Legal Department: Courtroom and Library: Two-storey law library wrapped around a mock courtroom. Dark wood, marble, green banker lamps, a gavel that has seen things. PALETTE: oxblood #6a2a2a, walnut #6b4528, marble grey #b8b8b0, brass #c9a24a. FLOOR: marble tile (grey/cream checker 1x1 tile) in the well and aisle; dark red carpet #5a2424 in the gallery; walnut parquet in the library strip. Place these objects exactly (tile footprints given as [x0, y0, x1, y1], x along the right wall, y along the left wall): Two-storey library wall with gallery walkway (decor) at [0.2, 6.0, 1.4, 18.0]; Library shelves along wall a at [1.5, 0.2, 6.5, 1.3]; Judge's bench at [8.0, 0.3, 12.4, 2.0]; Witness stand at [13.2, 0.4, 14.8, 1.8]; Clerk's desk at [5.6, 2.6, 7.6, 3.6]; Jury box (two rows of chairs, railing) at [14.8, 3.2, 18.0, 8.4]; Plaintiff table at [3.4, 5.4, 6.4, 6.8]; Defendant table at [11.2, 5.4, 14.2, 6.8]; Courtroom bar railing, west at [3.2, 9.0, 8.4, 9.35]; Courtroom bar railing, east at [10.6, 9.0, 15.4, 9.35]; Gallery bench row 1 at [3.4, 11.2, 8.0, 12.1]; Gallery bench row 2 at [11.0, 11.2, 15.6, 12.1]; Gallery bench row 3 at [3.4, 13.6, 8.0, 14.5]; Gallery bench row 4 at [11.0, 13.6, 15.6, 14.5]; US flag and state flag on poles at [6.8, 0.3, 7.6, 0.9]; Lady Justice statue on a plinth at [17.0, 13.0, 18.2, 14.2]; Floor lamp (green shade) at [2.2, 16.8, 2.8, 17.4]; Floor lamp (green shade) at [17.0, 16.6, 17.6, 17.2]; Book return cart at [13.0, 16.0, 14.6, 16.8]. Leave the floor clear (no objects) at the player spawn (9.5, 16.5), the boss spot (9.5, 4.5) (3 x 3 tiles), and these interactive spots: sliding shelf A track y=3.2..4.0 along x 1.5..8.5; shelf block 2.0x0.8 tiles h 90; sliding shelf B track x=2.6..3.4 along y 10..16; block 0.8x2.0; sliding shelf C track y=16.0..16.8 along x 4..12; block 2.0x0.8; gavel [9.6,2.1,10.4,2.7] on the bench; evidence locker [17.2,10.4,18.0,11.2] against wall (east). Aisles at least 1.5 tiles wide. Every object has a 1 px dark outline (#111b24). No people, no characters, no UI, no text overlays except signs painted on walls. Doors painted closed on the back walls at: wall a x=16.5; wall a x=3.5; wall b y=13.5 and the exit at wall b y=4.5. Light from the top-left, flat cel shading, no gradients, no blur.
```


---

## Level 7: Sub-basement Mechanical

**Department:** Facilities  |  **Palette:** rust #9a5a34, caution yellow #e0b030, steel #6a7684, steam white

*Boilers, steam pipes, a loading dock and a forklift lane. Everything hisses.*

**The rule of this level:** PRESSURE: four valves build pressure over time. At 100% the nearest pipe vents a scalding line of steam (telegraphed, 1 s). Hold F at a valve to bleed it and slow nearby enemies.

### 1. Key points

| What | Tiles | Screen px (1344 x 756) |
|---|---|---|
| Back corner (0, 0) | (0, 0) | (672, 120) |
| Right corner (19, 0) | (19, 0) | (1280, 424) |
| Left corner (0, 19) | (0, 19) | (64, 424) |
| Front corner (19, 19) | (19, 19) | (672, 728) |
| Player spawn (clear 3 x 3) | (10.5, 17.2) | (458, 563) |
| Boss spot, Mr. Ottis, the Boiler (clear 3 x 3) | (9.5, 9.5) | (672, 424) |
| Exit door, wall a (roll-up loading door, 2 tiles, painted closed) | x = 16.0 | (1184, 376) |
| Staff door, wall b (steel door: staff spawn) | y = 5.5 | (496, 208) |
| Staff door, wall b (steel door: staff spawn) | y = 13.5 | (240, 336) |
| Staff door, wall a (steel door: staff spawn) | x = 3.5 | (784, 176) |

### 2. Top-down map (1 character = 1 tile; `@` spawn, `B` boss)

x runs left to right along wall a (back-right wall); y runs top to bottom along wall b (back-left wall). Lower-case or repeated letters are non-solid floor decor.

```
     0123456789012345678
y= 0 ccccccccccccccccccc
y= 1 .AAAAA........ssss.
y= 2 .AAAAA.......Rssss.
y= 3 .AAAAA.......RMMM..
y= 4 .AAAAAD.......MMM..
y= 5 ......D.......MMM..
y= 6 ......D.......NNN..
y= 7 ......DJF..G..NNN..
y= 8 .......J...........
y= 9 .....T.J.Bl........
y=10 .....T.J.ll.....OO.
y=11 .....T.J....E...OO.
y=12 .......HH..IE......
y=13 .BBBB.......E....PP
y=14 .BBBB.......E....PP
y=15 .BBBB..QQQ..E....PP
y=16 .BBBB..QQQ.........
y=17 ..........@........
y=18 ...................
```

Legend: `A` Boiler tank 1, `B` Boiler tank 2, `C` Overhead pipe run, `D` Floor pipe, thick, crossing, `E` Floor pipe, thick, crossing, `F` Boiler bunker wall north, west part, `G` Boiler bunker wall north, east part, `H` Boiler bunker wall south, west part, `I` Boiler bunker wall south, east part, `J` Boiler bunker wall west, `K` Boiler bunker wall east, `L` Furnace grate, `M` Crate stack, `N` Pallet with barrels, `O` Parked forklift, `P` Workers' lockers, `Q` Workbench with vice, `R` Oil drum cluster, `S` Dock ramp to the roll-up door, `T` Parts cage.

### 3. Props to paint (with placement)

Footprints are on the floor; "front corner" is where the prop touches the floor closest to the viewer (a good anchor for the sprite). Paint every solid prop with a 1 px dark outline; leave the footprint exactly as listed so collision matches.

| Id | Prop | Footprint tiles `[x0, y0, x1, y1]` | Size (tiles) | Height | Solid | Front corner (px) | Look |
|---|---|---|---|---|---|---|---|
| `boiler_1` | Boiler tank 1 (big) | `[1.2, 1.2, 5.2, 4.8]` | 4.0 x 3.6 | 105 px | yes | (685, 280) | riveted rust-red tank, pressure gauge, a ladder up the side |
| `boiler_2` | Boiler tank 2 (big) | `[1.2, 13.0, 4.6, 16.6]` | 3.4 x 3.6 | 105 px | yes | (288, 459) | same style, one gauge cracked |
| `pipe_a` | Overhead pipe run (decor) | `[0.2, 0.2, 18.8, 0.8]` | 18.6 x 0.6 | 110 px | no | (1248, 434) | three steel pipes with yellow bands and valves on the wall a side. wall dressing, not solid |
| `pipe_b` | Floor pipe, thick, crossing | `[6.4, 3.6, 6.9, 7.6]` | 0.5 x 4.0 | 28 px | yes | (650, 352) | steel pipe on floor brackets with ramp-over rail at both ends. player may not cross |
| `pipe_c` | Floor pipe, thick, crossing | `[12.4, 11.4, 12.9, 15.2]` | 0.5 x 3.8 | 28 px | yes | (598, 570) | same |
| `bunker_n1` | Boiler bunker wall north, west part (half height) | `[7.0, 7.0, 8.9, 7.4]` | 1.9 x 0.4 | 45 px | yes | (720, 381) | concrete wall with caution stripes. boss arena; 1.8-tile gap between n1 and n2 at x 8.9-10.7 |
| `bunker_n2` | Boiler bunker wall north, east part | `[10.7, 7.0, 12.0, 7.4]` | 1.3 x 0.4 | 45 px | yes | (819, 430) | same |
| `bunker_s1` | Boiler bunker wall south, west part | `[7.0, 12.0, 8.9, 12.4]` | 1.9 x 0.4 | 45 px | yes | (560, 461) | same. gap at x 8.9-10.7 |
| `bunker_s2` | Boiler bunker wall south, east part | `[10.7, 12.0, 12.0, 12.4]` | 1.3 x 0.4 | 45 px | yes | (659, 510) | same |
| `bunker_w` | Boiler bunker wall west | `[7.0, 7.4, 7.4, 12.0]` | 0.4 x 4.6 | 45 px | yes | (525, 430) | same |
| `bunker_e` | Boiler bunker wall east | `[11.6, 7.4, 12.0, 12.0]` | 0.4 x 4.6 | 45 px | yes | (672, 504) | same |
| `core` | Furnace grate (centre of bunker, floor decor) | `[8.8, 8.8, 10.2, 10.2]` | 1.4 x 1.4 | 3 px | no | (672, 446) | glowing orange grate set in the floor; walkable, the boss stands on it. the clear 3x3 [8,8,11,11] is the boss arena |
| `crates_a` | Crate stack | `[14.2, 3.0, 16.6, 5.2]` | 2.4 x 2.2 | 60 px | yes | (1037, 469) | wooden crates, stencilled FACILITIES. loading dock side |
| `pallet` | Pallet with barrels | `[14.4, 6.4, 16.2, 8.0]` | 1.8 x 1.6 | 40 px | yes | (934, 507) | yellow barrels |
| `forklift` | Parked forklift | `[15.6, 9.6, 17.8, 11.4]` | 2.2 x 1.8 | 55 px | yes | (877, 587) | yellow, facing down-left |
| `locker` | Workers' lockers (4) | `[17.2, 13.2, 18.7, 15.8]` | 1.5 x 2.6 | 70 px | yes | (765, 672) | grey lockers, one open |
| `workbench` | Workbench with vice | `[7.0, 15.2, 10.0, 16.4]` | 3.0 x 1.2 | 38 px | yes | (467, 542) | steel bench, tools on pegboard on the wall behind (decor only). cover near spawn |
| `drum` | Oil drum cluster | `[12.6, 2.2, 14.0, 3.4]` | 1.4 x 1.2 | 44 px | yes | (1011, 398) | 3 drums |
| `dock_ramp` | Dock ramp to the roll-up door (floor decor) | `[14.5, 0.9, 17.5, 2.4]` | 3.0 x 1.5 | 4 px | no | (1155, 438) | sloped concrete, yellow edge stripes. walkable |
| `cage` | Parts cage (chain-link) | `[4.6, 9.0, 6.0, 11.2]` | 1.4 x 2.2 | 55 px | yes | (506, 395) | chain-link locker with boxes |

### 4. Interactive objects (do NOT paint these; leave the floor clear)

| Object | Where | Note |
|---|---|---|
| valve 1 | [2.0,6.0,2.8,6.8] | engine-placed; red wheel on a pipe stub |
| valve 2 | [5.6,15.6,6.4,16.4] | engine-placed |
| valve 3 | [13.8,9.0,14.6,9.8] | engine-placed |
| valve 4 | [17.4,1.6,18.2,2.4] | engine-placed |
| fuse box | [0.1,10.5,0.5,11.2] on wall b | engine-placed; kills the lights |
| dumpster | [16.8,16.0,18.6,17.8] | engine-placed; hide for 3 s |

### 5. Enemy spawn markers (floor spots to keep clear)

(3, 8) = (512, 296) px, (16.5, 14.0) = (752, 608) px, (10, 3) = (896, 328) px, (5, 17) = (288, 472) px

### 6. Gameplay notes

- **Hazards:** Steam lines (one per valve, along floor pipe tracks, telegraphed). Slippery oil puddles from the Custodian.
- **Enemies:** Custodian (rusher with a mop, leaves slippery puddles), Welder (ranged, short bright beam), Forklift Operator (bruiser, straight-line charges), Safety Inspector (debuffer: OSHA marks a circle, +25% damage taken), elite Facilities Director. Boss: Mr. Ottis fights from the bunker; when two valves are shut he opens the third and the floor steams.
- **Mood and light:** orange furnace glow against steel blue shadow; steam wisps; yellow caution stripes pop.
- **Floor:** poured concrete grey #5a626c with yellow safety lane stripes and a few oil stains; diamond-plate steel inside the bunker.
- **Layout check (computed):** spawn, boss spot, exit and every marker are connected for a 0.9-tile-wide body; the main route is about 1.0 to 1.5 tiles wide in places, so a boss-sized body (1.7 wide) needs the clear patches around the boss spot; keep the aisles as drawn.
- **Walkable floor:** about 50% of the 19 x 19 floor is free for a player-sized body.

### 7. Image prompt for the room plate

```
Isometric pixel-art office room, true 2:1 dimetric projection (64 x 32 px floor tiles, edges at 26.57 degrees), 1344 x 756 canvas, back corner of the room at the top centre at about (672, 5), two back walls only (left wall b runs down-left, right wall a runs down-right), no front walls, whole floor visible as a diamond with dark navy void around it. The floor is a 19 x 19 tile square: its corners are at about (672, 120) back, (1280, 424) right, (64, 424) left, (672, 728) front. Wall height about 115 px. THEME: Sub-basement Mechanical: Boilers, steam pipes, a loading dock and a forklift lane. Everything hisses. PALETTE: rust #9a5a34, caution yellow #e0b030, steel #6a7684, steam white. FLOOR: poured concrete grey #5a626c with yellow safety lane stripes and a few oil stains; diamond-plate steel inside the bunker. Place these objects exactly (tile footprints given as [x0, y0, x1, y1], x along the right wall, y along the left wall): Boiler tank 1 (big) at [1.2, 1.2, 5.2, 4.8]; Boiler tank 2 (big) at [1.2, 13.0, 4.6, 16.6]; Overhead pipe run (decor) at [0.2, 0.2, 18.8, 0.8]; Floor pipe, thick, crossing at [6.4, 3.6, 6.9, 7.6]; Floor pipe, thick, crossing at [12.4, 11.4, 12.9, 15.2]; Boiler bunker wall north, west part (half height) at [7.0, 7.0, 8.9, 7.4]; Boiler bunker wall north, east part at [10.7, 7.0, 12.0, 7.4]; Boiler bunker wall south, west part at [7.0, 12.0, 8.9, 12.4]; Boiler bunker wall south, east part at [10.7, 12.0, 12.0, 12.4]; Boiler bunker wall west at [7.0, 7.4, 7.4, 12.0]; Boiler bunker wall east at [11.6, 7.4, 12.0, 12.0]; Furnace grate (centre of bunker, floor decor) at [8.8, 8.8, 10.2, 10.2]; Crate stack at [14.2, 3.0, 16.6, 5.2]; Pallet with barrels at [14.4, 6.4, 16.2, 8.0]; Parked forklift at [15.6, 9.6, 17.8, 11.4]; Workers' lockers (4) at [17.2, 13.2, 18.7, 15.8]; Workbench with vice at [7.0, 15.2, 10.0, 16.4]; Oil drum cluster at [12.6, 2.2, 14.0, 3.4]; Dock ramp to the roll-up door (floor decor) at [14.5, 0.9, 17.5, 2.4]; Parts cage (chain-link) at [4.6, 9.0, 6.0, 11.2]. Leave the floor clear (no objects) at the player spawn (10.5, 17.2), the boss spot (9.5, 9.5) (3 x 3 tiles), and these interactive spots: valve 1 [2.0,6.0,2.8,6.8]; valve 2 [5.6,15.6,6.4,16.4]; valve 3 [13.8,9.0,14.6,9.8]; valve 4 [17.4,1.6,18.2,2.4]; fuse box [0.1,10.5,0.5,11.2] on wall b; dumpster [16.8,16.0,18.6,17.8]. Aisles at least 1.5 tiles wide. Every object has a 1 px dark outline (#111b24). No people, no characters, no UI, no text overlays except signs painted on walls. Doors painted closed on the back walls at: wall b y=5.5; wall b y=13.5; wall a x=3.5 and the exit at wall a x=16.0. Light from the top-left, flat cel shading, no gradients, no blur.
```


---

## Level 8: The Executive Suite (and Rooftop Helipad)

**Department:** All departments  |  **Palette:** slate #3a4658, gold #d8b050, glass sky blue #9fc4e0, sunset orange #ff9a4a (roof)

*A glass boardroom floor above the city, ending on a helipad at sunset.*

**The rule of this level:** ORG CHART: every wave is led by a different department's elite; killing it grants that department's status for the rest of the floor. After the boss's second phase, the fight moves to the roof plate (8B).

### 1. Key points

| What | Tiles | Screen px (1344 x 756) |
|---|---|---|
| Back corner (0, 0) | (0, 0) | (672, 120) |
| Right corner (19, 0) | (19, 0) | (1280, 424) |
| Left corner (0, 19) | (0, 19) | (64, 424) |
| Front corner (19, 19) | (19, 19) | (672, 728) |
| Player spawn (clear 3 x 3) | (9.5, 16.5) | (448, 536) |
| Boss spot, Mr. Daedalus, the CEO (clear 3 x 3) | (9.5, 5.2) | (810, 355) |
| Exit door, wall a (gold double door, 1.5 tiles; leads to the roof) | x = 16.0 | (1184, 376) |
| Staff door, wall b (office door: staff spawn) | y = 8.0 | (416, 248) |
| Staff door, wall b (office door: staff spawn) | y = 14.0 | (224, 344) |
| Staff door, wall a (office door: staff spawn) | x = 3.5 | (784, 176) |

### 2. Top-down map (1 character = 1 tile; `@` spawn, `B` boss)

x runs left to right along wall a (back-right wall); y runs top to bottom along wall b (back-left wall). Lower-case or repeated letters are non-solid floor decor.

```
     0123456789012345678
y= 0 .eeeeeBBBBBBBeeeee.
y= 1 d..................
y= 2 d.II....CCCC.......
y= 3 d.II....CCCC...HHH.
y= 4 d..............HHH.
y= 5 d........B.....HHH.
y= 6 d..KKnnnnnnnnnn....
y= 7 d..KKAAAAAAAAAn....
y= 8 d...nAAAAAAAAAn....
y= 9 d...nAAAAAAAAAnL...
y=10 d...nAAAAAAAAAnL...
y=11 d..................
y=12 dFFFF..........GGG.
y=13 dFFFF..........GGG.
y=14 d.....O.....P......
y=15 d.MMM..............
y=16 d.MMM....@......JJ.
y=17 d...............JJ.
y=18 ...................
```

Legend: `A` Boardroom table, `B` Giant wall screen with the company logo, `C` CEO's desk, `D` Floor-to-ceiling glass, `E` Floor-to-ceiling glass, `F` Lounge sofa set, `G` Lounge sofa set, `H` Wet bar with whisky shelf, `I` Large indoor tree, `J` Large indoor tree, `K` Abstract sculpture on a plinth, `L` Abstract sculpture on a plinth, `M` Assistant's desk, `N` Gold-bordered rug under the table, `O` Marble column, `P` Marble column.

### 3. Props to paint (with placement)

Footprints are on the floor; "front corner" is where the prop touches the floor closest to the viewer (a good anchor for the sprite). Paint every solid prop with a 1 px dark outline; leave the footprint exactly as listed so collision matches.

| Id | Prop | Footprint tiles `[x0, y0, x1, y1]` | Size (tiles) | Height | Solid | Front corner (px) | Look |
|---|---|---|---|---|---|---|---|
| `table` | Boardroom table (long, glossy) | `[5.0, 7.0, 14.0, 10.2]` | 9.0 x 3.2 | 40 px | yes | (794, 507) | black lacquer with gold inlay, 10 chairs around it, a single glass of water at the head. the chairs are part of the sprite; solid |
| `screen` | Giant wall screen with the company logo | `[6.5, 0.3, 12.5, 1.0]` | 6.0 x 0.7 | 90 px | yes | (1040, 336) | on wall a, shows a rising line chart |
| `desk_ceo` | CEO's desk | `[7.8, 2.4, 11.2, 3.6]` | 3.4 x 1.2 | 42 px | yes | (915, 357) | massive dark desk, gold nameplate, two phones. boss fights in front of it; clear 3x3 patch [8,3.7,11,6.7] |
| `glass_w` | Floor-to-ceiling glass (decor, left) | `[0.15, 1.0, 0.35, 17.5]` | 0.2 x 16.5 | 115 px | no | (123, 406) | window wall with city skyline beyond, sunset glow. wall b; skyline painted outside |
| `glass_e` | Floor-to-ceiling glass (decor, right) | `[1.0, 0.15, 17.5, 0.35]` | 16.5 x 0.2 | 115 px | no | (1221, 406) | window wall, skyline. wall a, behind the screen |
| `sofa_l` | Lounge sofa set (left) | `[1.4, 12.0, 4.4, 13.6]` | 3.0 x 1.6 | 35 px | yes | (378, 408) | charcoal leather sofas, glass coffee table |
| `sofa_r` | Lounge sofa set (right) | `[14.8, 12.0, 17.8, 13.6]` | 3.0 x 1.6 | 35 px | yes | (806, 622) | same, mirrored |
| `bar` | Wet bar with whisky shelf | `[15.2, 3.0, 17.8, 5.4]` | 2.6 x 2.4 | 70 px | yes | (1069, 491) | gold-edged counter, bottles lit from below |
| `plant_l` | Large indoor tree | `[1.6, 2.4, 3.2, 4.0]` | 1.6 x 1.6 | 100 px | yes | (646, 235) | in a slate pot |
| `plant_r` | Large indoor tree | `[15.8, 15.6, 17.4, 17.2]` | 1.6 x 1.6 | 100 px | yes | (678, 674) |  |
| `art_a` | Abstract sculpture on a plinth | `[3.0, 6.0, 4.2, 7.2]` | 1.2 x 1.2 | 70 px | yes | (576, 302) | gold swirl |
| `art_b` | Abstract sculpture on a plinth | `[14.8, 9.4, 16.0, 10.6]` | 1.2 x 1.2 | 70 px | yes | (845, 546) | gold swirl |
| `desk_pa` | Assistant's desk | `[2.0, 15.0, 4.8, 16.4]` | 2.8 x 1.4 | 40 px | yes | (301, 459) | slate, a lamp, a spotless keyboard. cover near spawn |
| `rug` | Gold-bordered rug under the table (floor decor) | `[4.2, 6.2, 14.8, 11.0]` | 10.6 x 4.8 | 2 px | no | (794, 533) | deep navy with a gold border. walkable |
| `column_a` | Marble column | `[6.0, 13.6, 6.8, 14.4]` | 0.8 x 0.8 | 115 px | yes | (429, 459) |  |
| `column_b` | Marble column | `[12.2, 13.6, 13.0, 14.4]` | 0.8 x 0.8 | 115 px | yes | (627, 558) |  |

### 4. Interactive objects (do NOT paint these; leave the floor clear)

| Object | Where | Note |
|---|---|---|
| golden parachute | [16.6,1.2,17.8,2.4] in a glass case | engine-placed; cash out of the run for a bonus |
| corner-office door | wall b at y=2.0, 1 tile | engine-placed; secret route that skips a wave |
| elevator (entry) | wall a at x=2.5 | engine-placed |

### 5. Enemy spawn markers (floor spots to keep clear)

(3, 9) = (480, 312) px, (16, 8) = (928, 504) px, (9.5, 13) = (560, 480) px, (5, 3) = (736, 248) px

### 6. Gameplay notes

- **Hazards:** Phase 2 (8B roof): rotor wash lines (see Roof plate).
- **Enemies:** Each department's elite as a "Director": HR Director, CIO Sterling, Facilities Director, CFO, General Counsel. Boss: Mr. Daedalus, three phases: (1) Finance and Legal attacks, (2) IT and Facilities, (3) HR plus all of the above, then the roof.
- **Mood and light:** cold slate interior against a hot sunset skyline; gold reflects everywhere.
- **Floor:** dark slate stone tiles (2x2 tile slabs) with a gold inlay line; the rug is the only warm colour.
- **Layout check (computed):** spawn, boss spot, exit and every marker are connected for a 0.9-tile-wide body; a 1.5-tile-wide body also gets from spawn to the boss and to the exit.
- **Walkable floor:** about 53% of the 19 x 19 floor is free for a player-sized body.

### 7. Image prompt for the room plate

```
Isometric pixel-art office room, true 2:1 dimetric projection (64 x 32 px floor tiles, edges at 26.57 degrees), 1344 x 756 canvas, back corner of the room at the top centre at about (672, 5), two back walls only (left wall b runs down-left, right wall a runs down-right), no front walls, whole floor visible as a diamond with dark navy void around it. The floor is a 19 x 19 tile square: its corners are at about (672, 120) back, (1280, 424) right, (64, 424) left, (672, 728) front. Wall height about 115 px. THEME: The Executive Suite (and Rooftop Helipad): A glass boardroom floor above the city, ending on a helipad at sunset. PALETTE: slate #3a4658, gold #d8b050, glass sky blue #9fc4e0, sunset orange #ff9a4a (roof). FLOOR: dark slate stone tiles (2x2 tile slabs) with a gold inlay line; the rug is the only warm colour. Place these objects exactly (tile footprints given as [x0, y0, x1, y1], x along the right wall, y along the left wall): Boardroom table (long, glossy) at [5.0, 7.0, 14.0, 10.2]; Giant wall screen with the company logo at [6.5, 0.3, 12.5, 1.0]; CEO's desk at [7.8, 2.4, 11.2, 3.6]; Floor-to-ceiling glass (decor, left) at [0.15, 1.0, 0.35, 17.5]; Floor-to-ceiling glass (decor, right) at [1.0, 0.15, 17.5, 0.35]; Lounge sofa set (left) at [1.4, 12.0, 4.4, 13.6]; Lounge sofa set (right) at [14.8, 12.0, 17.8, 13.6]; Wet bar with whisky shelf at [15.2, 3.0, 17.8, 5.4]; Large indoor tree at [1.6, 2.4, 3.2, 4.0]; Large indoor tree at [15.8, 15.6, 17.4, 17.2]; Abstract sculpture on a plinth at [3.0, 6.0, 4.2, 7.2]; Abstract sculpture on a plinth at [14.8, 9.4, 16.0, 10.6]; Assistant's desk at [2.0, 15.0, 4.8, 16.4]; Gold-bordered rug under the table (floor decor) at [4.2, 6.2, 14.8, 11.0]; Marble column at [6.0, 13.6, 6.8, 14.4]; Marble column at [12.2, 13.6, 13.0, 14.4]. Leave the floor clear (no objects) at the player spawn (9.5, 16.5), the boss spot (9.5, 5.2) (3 x 3 tiles), and these interactive spots: golden parachute [16.6,1.2,17.8,2.4] in a glass case; corner-office door wall b at y=2.0, 1 tile; elevator (entry) wall a at x=2.5. Aisles at least 1.5 tiles wide. Every object has a 1 px dark outline (#111b24). No people, no characters, no UI, no text overlays except signs painted on walls. Doors painted closed on the back walls at: wall b y=8.0; wall b y=14.0; wall a x=3.5 and the exit at wall a x=16.0. Light from the top-left, flat cel shading, no gradients, no blur.
```


---

## Level 8B (second plate of Level 8): 8B: Rooftop Helipad (second arena)

**Department:** All  |  **Palette:** sunset orange #ff9a4a, slate #3a4658, concrete grey #6a727c, gold #d8b050

*The roof at sunset: a helipad, a parked helicopter, the whole city below.*

**The rule of this level:** Arena for phase 3. No walls on the front sides: the edge of the roof is a hard void (blocks painted as dark sky). Rotor wash: two lines sweep across the pad every 6 s (telegraphed as yellow lanes).

### 1. Key points

| What | Tiles | Screen px (1344 x 756) |
|---|---|---|
| Back corner (0, 0) | (0, 0) | (672, 120) |
| Right corner (19, 0) | (19, 0) | (1280, 424) |
| Left corner (0, 19) | (0, 19) | (64, 424) |
| Front corner (19, 19) | (19, 19) | (672, 728) |
| Player spawn (clear 3 x 3) | (9.5, 16.0) | (464, 528) |
| Boss spot, Mr. Daedalus (phase 3) (clear 3 x 3) | (9.5, 9.5) | (672, 424) |
| Exit door, wall a (none: the fight ends here) | x = 16.0 | (1184, 376) |

### 2. Top-down map (1 character = 1 tile; `@` spawn, `B` boss)

x runs left to right along wall a (back-right wall); y runs top to bottom along wall b (back-left wall). Lower-case or repeated letters are non-solid floor decor.

```
     0123456789012345678
y= 0 FFFFFFFFFFFFFFFFFFF
y= 1 ...................
y= 2 ..............EEEE.
y= 3 ..CC..........EEEE.
y= 4 ..CCi..............
y= 5 .....aaaaaaaaa.....
y= 6 .....aaaaaaaaa.....
y= 7 .....aaaaaaaaa..GG.
y= 8 ..HH.aaaaaaaaa.....
y= 9 ..HH.aaaaBaaaa.....
y=10 .....aaaaaaaaa.....
y=11 .....aaaaaaaaa.....
y=12 ..DD.aaaaaaaaBBBBB.
y=13 ..DD.aaaaaaaaBBBBB.
y=14 .............BBBBB.
y=15 .............BBBBB.
y=16 .........@.........
y=17 ...................
y=18 ...................
```

Legend: `A` Helipad, `B` Executive helicopter, `C` Rooftop vent stack, `D` Rooftop vent stack, `E` Air conditioning units, `F` Parapet wall, `G` Radio mast, `H` Maintenance crates, `I` Landing light, `J` Landing light, `K` Landing light.

### 3. Props to paint (with placement)

Footprints are on the floor; "front corner" is where the prop touches the floor closest to the viewer (a good anchor for the sprite). Paint every solid prop with a 1 px dark outline; leave the footprint exactly as listed so collision matches.

| Id | Prop | Footprint tiles `[x0, y0, x1, y1]` | Size (tiles) | Height | Solid | Front corner (px) | Look |
|---|---|---|---|---|---|---|---|
| `pad` | Helipad (circle, painted floor) | `[5.0, 5.0, 14.0, 14.0]` | 9.0 x 9.0 | 2 px | no | (672, 568) | yellow H in a white circle on grey concrete, painted flat; walkable |
| `chopper` | Executive helicopter (parked, rotor still) | `[12.8, 11.6, 17.4, 16.0]` | 4.6 x 4.4 | 95 px | yes | (717, 654) | sleek black, gold stripe; the CEO's exit |
| `vent_a` | Rooftop vent stack | `[1.6, 3.0, 3.2, 4.6]` | 1.6 x 1.6 | 55 px | yes | (627, 245) | steel |
| `vent_b` | Rooftop vent stack | `[1.8, 12.4, 3.4, 14.0]` | 1.6 x 1.6 | 55 px | yes | (333, 398) |  |
| `ac` | Air conditioning units (2 x 1) | `[14.4, 2.0, 17.4, 3.6]` | 3.0 x 1.6 | 50 px | yes | (1114, 456) | grey units with fans |
| `rail` | Parapet wall (half height) along both back edges | `[0.2, 0.2, 18.8, 0.8]` | 18.6 x 0.6 | 38 px | yes | (1248, 434) | concrete, city lights beyond; and the same along wall b |
| `antenna` | Radio mast | `[16.4, 7.0, 17.2, 7.8]` | 0.8 x 0.8 | 120 px | yes | (973, 520) | red warning light on top |
| `crates` | Maintenance crates | `[2.0, 8.0, 3.6, 9.6]` | 1.6 x 1.6 | 40 px | yes | (480, 331) |  |
| `light_a` | Landing light (floor lamp) | `[4.0, 4.0, 4.4, 4.4]` | 0.4 x 0.4 | 12 px | no | (672, 261) | blinking amber |
| `light_b` | Landing light | `[14.6, 4.0, 15.0, 4.4]` | 0.4 x 0.4 | 12 px | no | (1011, 430) |  |
| `light_c` | Landing light | `[4.0, 14.6, 4.4, 15.0]` | 0.4 x 0.4 | 12 px | no | (333, 430) |  |

### 4. Interactive objects (do NOT paint these; leave the floor clear)

| Object | Where | Note |
|---|---|---|
| rotor wash lanes | two lanes 2 tiles wide crossing the pad (x 8.5-10.5 along y, y 8.5-10.5 along x) | engine-drawn yellow telegraph; paint the pad without them |
| golden parachute | [9.0,16.5,10.0,17.5] | engine-placed |

### 5. Enemy spawn markers (floor spots to keep clear)

(3.5, 2.5) = (704, 216) px, (16.0, 4.5) = (1040, 448) px, (3, 16) = (256, 424) px, (16.0, 16.5) = (656, 640) px, (9.5, 2.5) = (896, 312) px

### 6. Gameplay notes

- **Hazards:** Rotor wash lanes (telegraphed).
- **Enemies:** Mr. Daedalus alone with his elite Directors respawning at the markers.
- **Mood and light:** hot orange sky, long shadows, city lights coming on.
- **Floor:** grey concrete slabs with expansion joints; a white-circled yellow H.
- **Layout check (computed):** spawn, boss spot, exit and every marker are connected for a 0.9-tile-wide body; the main route is about 1.0 to 1.5 tiles wide in places, so a boss-sized body (1.7 wide) needs the clear patches around the boss spot; keep the aisles as drawn.
- **Walkable floor:** about 67% of the 19 x 19 floor is free for a player-sized body.

### 7. Image prompt for the room plate

```
Isometric pixel-art office room, true 2:1 dimetric projection (64 x 32 px floor tiles, edges at 26.57 degrees), 1344 x 756 canvas, back corner of the room at the top centre at about (672, 5), two back walls only (left wall b runs down-left, right wall a runs down-right), no front walls, whole floor visible as a diamond with dark navy void around it. The floor is a 19 x 19 tile square: its corners are at about (672, 120) back, (1280, 424) right, (64, 424) left, (672, 728) front. Wall height about 115 px. THEME: 8B: Rooftop Helipad (second arena): The roof at sunset: a helipad, a parked helicopter, the whole city below. PALETTE: sunset orange #ff9a4a, slate #3a4658, concrete grey #6a727c, gold #d8b050. FLOOR: grey concrete slabs with expansion joints; a white-circled yellow H. Place these objects exactly (tile footprints given as [x0, y0, x1, y1], x along the right wall, y along the left wall): Helipad (circle, painted floor) at [5.0, 5.0, 14.0, 14.0]; Executive helicopter (parked, rotor still) at [12.8, 11.6, 17.4, 16.0]; Rooftop vent stack at [1.6, 3.0, 3.2, 4.6]; Rooftop vent stack at [1.8, 12.4, 3.4, 14.0]; Air conditioning units (2 x 1) at [14.4, 2.0, 17.4, 3.6]; Parapet wall (half height) along both back edges at [0.2, 0.2, 18.8, 0.8]; Radio mast at [16.4, 7.0, 17.2, 7.8]; Maintenance crates at [2.0, 8.0, 3.6, 9.6]; Landing light (floor lamp) at [4.0, 4.0, 4.4, 4.4]; Landing light at [14.6, 4.0, 15.0, 4.4]; Landing light at [4.0, 14.6, 4.4, 15.0]. Leave the floor clear (no objects) at the player spawn (9.5, 16.0), the boss spot (9.5, 9.5) (3 x 3 tiles), and these interactive spots: rotor wash lanes two lanes 2 tiles wide crossing the pad (x 8.5-10.5 along y, y 8.5-10.5 along x); golden parachute [9.0,16.5,10.0,17.5]. Aisles at least 1.5 tiles wide. Every object has a 1 px dark outline (#111b24). No people, no characters, no UI, no text overlays except signs painted on walls. Doors painted closed on the back walls at:  and the exit at wall a x=16.0. Light from the top-left, flat cel shading, no gradients, no blur.
```


---

## How to build one of these (for the maintainer)

1. Generate the plate from section 7 of the level, then check it against the table in section 1 (the corner points must land within about 4 px).
2. Cut the room with `docs/SET_PIECES.md`: the footprints above go straight into `NAME-props.json` as `at`, the heights as `h`, the door positions into `doors`, the interactives into `ia` props.
3. Add the floor definition (`id`, `set`, `size: { w: 19, h: 19 }`, `spawn`, `bossAt`, `spots.exit`, waves) to `src/data.js`.
4. Enemy kits and bosses come from `docs/GEMINI_DESIGN_BRIEF.md` (tasks 8.3 and 8.4).
