# Design brief for Gemini: levels, enemies, weapons and interactive objects

**How to use this file.** Paste the whole document into Gemini as the system prompt (or the first message). Then send
one *task* from Part 8 (a level, an enemy, a weapon or an interactive object). Always attach two references: one
in-game screenshot and one existing sprite from `assets/` (the IT-department sheet `assets/it-dept-sheet.webp` is the
best style match for characters; `assets/sets/atrium-mockup.webp` for rooms).

Everything Gemini returns is either **an image** (follow Part 3) or **a design sheet** (follow the templates in Part 8,
which map one-to-one to what the game needs). Stay inside the numbers in Part 6; they come from the game's data.

---

## Part 1: The game in one paragraph

**Deadalus: Overtime** is a single-screen isometric office brawler with roguelike runs. You are an employee who has
been "let go" and fights up a corporate tower floor by floor to reach the executive floor. Tone: **dry corporate
satire**, slapstick violence with no blood (paper, coffee, sparks), everything is paperwork, passive-aggressive memos
and middle management. Think *Hades* run structure, *Streets of Rage* melee, *Severance* and *Office Space* mood.
The player swings office supplies, dashes, uses one utility (stapler volley, coffee thermos) and picks "System
Updates" (perks) between floors. Each floor ends with a boss.

## Part 2: Art style (the "look")

Match the attached screenshot exactly.

- **16-bit SNES-era pixel art.** Muted corporate palette: navy carpet, cream walls, grey-blue steel, with one strong accent per object.
- **1 px dark outline** (`#111b24`) on the outer silhouette only. No inner outlines.
- **Light from the top-left.** Flat cel shading, 2 to 3 tones per material. **No gradients, no blur, no glow** except neon signs and screens.
- **No anti-aliasing.** Every art pixel is a crisp block.
- **Reference palette:** outline `#111b24`, carpet navy `#44545a` / `#475968`, wall cream `#e1d1b2` (shade `#c2b197`), baseboard `#2e404f`, void `#232631`, flat roof grey `#454852`. HUD palette: beige `#D8D0C0`, teal `#507878`, navy `#283850`, crimson `#A02828`, amber `#D89028`, phosphor green `#38A850`.
- **Department colours** (use them for accents so a player reads the department at a glance): HR `#e8829e` pink, IT `#7fd0ff` cyan, Facilities `#ffb347` orange, Finance `#9be08a` green, Legal `#c9a2ff` purple.
- **Typography in any text you paint** (signs, labels): chunky pixel capitals only. The game's own fonts are *Jersey 10* (display) and *IBM Plex Mono* (body). No other typefaces.

## Part 3: Technical spec for every image (strict)

1. **True 2:1 isometric (dimetric).** Every floor-parallel edge rises 1 px per 2 px across (26.57°). Vertical edges stay perfectly vertical. No perspective, no vanishing points, no fisheye.
2. **One floor tile is a 64 x 32 px diamond.** A standing person is **74 px tall** at native size. Draw at native size, then upscale x4 with nearest-neighbour (every art pixel becomes a crisp 4 x 4 block).
3. **Background of single assets: flat pure magenta `#FF00FF`**, at least 64 px of empty margin on every side. Nothing else in the frame: no floor, no walls, no cast shadow, no people, no text labels. **PNG, lossless** (not JPEG or WebP).
4. **World axes.** `sx = (x - y) * 32`, `sy = (x + y) * 16`. World x runs down-right, world y runs down-left. The long side of an object faces down-right, the short side faces down-left. The lowest point of an object is its front corner.
5. **Characters** face **screen-right**. Feet on the bottom-centre of every frame, same baseline in every frame, character centred horizontally. Sheets are **one row per character, four poses in order: idle, wind-up, attack (with its effect), hurt.** Same cell size for every pose.
6. **Never bake a character into a prop** or props into a room (the engine draws people, state-changing props and effects itself).
7. Use `#FF00FF` only as background; do not use pink anywhere in the art that touches it (a department pink `#e8829e` is fine, it is far from magenta).

### Rooms (levels) additionally

A room is one painted plate. **Canvas 1344 x 756.**

- **Back corner at the top centre.** Two back walls only: wall **b** (x = 0) runs down-left, wall **a** (y = 0) runs down-right. Only their inner faces show. No front walls (or half walls of 45 px or less).
- **The whole floor is visible**, with dark void around it. Big props at least 40 px inside the frame.
- **One wall height per room**: 110 to 125 px. Partitions: the same height or a clear half height (40 to 45 px). Raised areas (mezzanines): one height everywhere (100 px).
- **Rooms are boxes on the grid** (axis-aligned rectangles, walls on whole or half tiles).
- **No people, no HUD, no spawn rings, no effects.** Doors are painted **closed**, on the back walls only: office door 1 tile wide, double door 1.5 tiles, elevator 1.5 tiles.
- **Every prop has a 1 px dark outline**, and contrasts with the floor (grey steel on grey carpet breaks the cut-out).
- **Leave walkable floor:** aisles at least **1.5 tiles (96 px)** wide between desk banks, a clear **3 x 3 tile** patch for the player spawn and for the boss.
- **Leave empty floor spots** for the interactives you list (the engine places them).
- Lighting: soft light pools and wall shadows are fine; no cast shadows across walkways (they read as holes), no strong vignette.
- Hard limits of the tool chain: a room that follows these rules takes about two hours to build. Breaking them (people painted in, perspective, a cropped floor) costs a day.

## Part 4: Game systems you design against

- **Camera:** fixed isometric. The player sees the entire room.
- **Player:** 10 HP, dash with 2 charges (0.15 s invulnerable, recharge 1.1 s), light and heavy attacks (hold), one utility (Q), one "Escalate" panic move (E). Perks add stats.
- **Waves:** a Director spawns waves of enemies from doors and markers. A floor ends when the last enemy dies and the exit door opens. Room types: Standard, All-Hands Meeting (survive 40 s), Fire Drill (reach the exit within 15 s), Surprise Audit (take no damage).
- **Departments:** HR (write-ups, terminations), IT (chain jumps, dashes), Facilities (slams into furniture, burns), Finance (budget becomes damage, crits), Legal (slows, holds, reflected bullets). Perks, enemies and rooms can belong to one.
- **Telegraphs:** every enemy attack has a visible wind-up. Attacks are **circle**, **line** or **cone** zones on the floor (red, filling up) before they hit. Design attacks that can be read in 0.3 to 0.7 s.
- **Poise and stagger:** heavy enemies resist knockback (high poise); light enemies fly. Slams into furniture add damage, so room props matter for combat.
- **Statuses already in the game:** burning, slowed, written up (HR), on hold (stun), packet loss (IT chain), shielded, enraged.

## Part 5: What exists already (do not duplicate; do not contradict)

### Floors and bosses

| Floor | Room | Boss | Hook |
|---|---|---|---|
| 1 | Ground Floor Atrium | Linda Sterling (receptionist, paper/stamp attacks) | turnstile gates, scanners, reception desks |
| 2 | IT Server Room | Gary (IT manager) | breakers, lootable racks, server partitions |
| 3 | Call Center & HR Wing | Mrs. Kane (HR) | broadcasting arrays to shut down, mezzanine and stairs |
| 4 | Software Dev & QA Labs | Mr. Sterling (VP) | test rigs, glass labs, cubicle rows |
| Hub | Sub-basement Mailroom | none | upgrades, selection of weapons |
| Between floors | Stevie's Burger Joint | none | food, healing, shop |

### Enemies

| Id | Name | Role | HP | Speed | Notes |
|---|---|---|---|---|---|
| intern | Intern | Rushdown | 2 | 3.7 | fast, weak |
| harpy | Karo Kevin | Ranged | 3 | 3.2 | throws things |
| talos | Security Guard | Bruiser | 16 | 2.1 | big, slow |
| siren | HR Rep | Buffer | 5 | 2.8 | shields allies |
| vp | VP of Hunting | Elite | 46 | 3.1 | |
| it_help | Help Desk Junior | Rushdown | 3 | 3.6 | |
| it_clerk | Server Closet Clerk | Ranged | 4 | 2.9 | |
| it_admin | Sysadmin | Bruiser | 12 | 2.4 | |
| it_audit | IT Auditor | Debuffer | 5 | 2.7 | |
| it_cio | CIO Sterling | Elite | 40 | 3.0 | |
| linda / gary / kane / sterling | the four floor bosses | Boss | 80 / 98 / 90 / 112 | 2.4 to 3.1 | two phases at 50% HP |

Elite modifiers on regular staff: Middle Manager (aura), Protected by Policy (ignores light hits), Remote Worker (teleports).

### Weapons (player)

| Id | Name | Style |
|---|---|---|
| posterClub | Rolled Poster Club | sweep (starter) |
| banner | Rolled Corporate Banner | wide sweep |
| heavyStapler | Heavy Stapler | stagger (slow, heavy) |
| clipboard | Clipboard Shield | guard (blocks) |
| tapeFlail | Tape Dispenser Flail | flail (long arc) |
| phoneCord | Corded Telephone | whip (long, narrow) |
| Utilities | Stapler Volley (fan of staples), Coffee Thermos (lob, burn) | |

### Interactive objects

Turnstile gates, coffee machines and water coolers (heal), copiers (paper jam), servers (lootable), partitions (movable),
broadcasting arrays (objective), fire alarm (sprinklers), memo board, breaker boxes, supply door, side doors, elevator.

## Part 6: Numbers to stay inside

Balance is tuned for **one standard run**: 4 floors, par times 150 + 180 + 200 + 220 s (about 12.5 minutes).

| Thing | Allowed range |
|---|---|
| Player HP | 10 (never design a hit for more than 3 outside boss attacks) |
| Regular enemy HP | 2 to 16 (rusher 2 to 4, ranged 3 to 5, bruiser 12 to 20, debuffer 4 to 6) |
| Elite HP | 40 to 55 |
| Boss HP | 80 to 130 |
| Enemy speed | 2.0 to 3.9 tiles/s (player walks 6.4) |
| Enemy damage | 1 per hit for regular enemies, 2 for bruisers, 1 to 3 for bosses |
| Wind-up (telegraph) | 0.3 to 0.7 s regular, 0.6 to 1.0 s for big hits |
| Attack zone | circle radius 0.8 to 2.5 tiles; line length 3 to 7 tiles; cone 60° to 120° |
| Enemy radius (hitbox) | 0.34 (human) to 0.95 (boss) tiles |
| Cost (spawn budget) | 1 (intern) to 4 (bruiser), 8 elite, 10 to 12 boss |
| Weapon light attack | startup 0.06 to 0.11 s, active 0.07 to 0.10 s, recover 0.16 to 0.24 s, damage 1 to 2 |
| Weapon range | 1.7 to 3.4 tiles; arc 35° to 190° |
| Shop price (weapons) | $45 to $75; starter unlock 0 to 6 shifts |
| Prop footprint | 1 x 1 up to 4 x 2 tiles; heights 20 to 110 px |
| Perk | one sentence, one number; rarity common 60% / rare 30% / epic 10% |

## Part 7: Output formats

### 7.1 Enemy sheet (design)

```
ID:                (snake_case, department prefix for kits: it_, fin_, leg_, fac_)
Name:              (Corporate title or nickname)
Role:              Rushdown | Ranged | Bruiser | Buffer | Debuffer | Elite | Boss
Department:        HR | IT | Facilities | Finance | Legal | None
Silhouette:        one sentence, readable at 74 px tall
HP / speed / radius / height(px): numbers from Part 6
Behaviour:         3 to 5 bullet points the AI can do (approach, circle, retreat, call allies...)
Attack 1:          name, shape (circle/line/cone), size, wind-up s, damage, knockback, "tell" (what the player sees)
Attack 2:          (optional)
Weakness / counter: what a good player does
Interaction with level: uses props? gets slammed? ignores?
Visual poses:      idle / wind-up / attack (with effect) / hurt, one sentence each
Palette:           3 to 5 hex colours, one department accent
Voice line:        one short line of dry corporate speech (shown as a callout)
```

### 7.2 Weapon sheet

```
ID / Name / Style (sweep | stagger | guard | flail | whip | thrust | slam | ranged)
Fantasy:     one sentence (what office object, why it is funny)
Light chain: 3 hits: range, arc, damage, startup, active, recover, knockback, "feel"
Heavy:       hold and release: charge time, range, damage, special effect
Special:     (optional) guard / counter / pull / burn
Unlock:      shifts needed (0 to 6) and shop price ($45 to $75)
Perk synergy: which of the 5 departments it works best with and why
Icon:        one 64 x 64 px item icon on magenta
Held sprite: the weapon at a 74 px character's hand, facing right, at rest and mid-swing
Swing arc colours: two "r,g,b" strings (see weapons in data.js)
```

### 7.3 Interactive object sheet

```
ID / Name
Footprint (tiles) / height (px) / stands against wall a | b | free
States:        list (e.g. intact, active, broken) and the trigger for each
Interaction:   "F to use" | "walk into" | "break by hitting" | "slam target"
Effect:        what it gives or does, in numbers (heal 1, +$20, stun 1 s, objective +1)
Cooldown / uses per floor
Telegraph:     how the player knows it is ready
Risk:          what the player gives up
Sprites:       one PNG per state on magenta, same footprint and anchor
Sound idea:    one sentence
```

### 7.4 Level sheet

```
Room name / floor number / department
One-line rule:   the single mechanic that makes this floor different
Footprint:       tiles (width x depth), spawn point, boss spot (3 x 3 clear), exit door (wall a or b)
Layout:          3 to 6 zones, each with purpose (arena, chokepoint, flank, loot nook), aisles >= 1.5 tiles
Props list:      name, footprint, height, count, solid or walkable, destroyable?
Interactives:    from 7.3
Hazards:         telegraphed, avoidable, tied to the rule
Enemies:         new kit (4) plus elite, plus which existing enemies fit
Boss:            name, arena notes, 3 attacks, phase 2 trigger
Palette + mood:  six hex colours and one sentence of lighting
Spawn doors:     2 to 4 locations, markers for ambush spawn points
Image prompt:    ready to paste into an image model (use the template in Part 8.1)
```

## Part 8: Tasks (copy one, fill the brackets)

### 8.1 Image prompt template (every image task starts from this)

```
Pixel-art game asset for an isometric office roguelike. Match the attached screenshot's style exactly:
16-bit SNES-era pixel art, muted corporate palette, 1-pixel dark outline (#111b24) on the outer silhouette only,
light from the top-left, flat cel shading with 2-3 tones per material, no gradients, no blur, no glow
(except neon signs and screens).

Subject: [WHAT]
Footprint: [W x D tiles]; it stands [against wall a | against wall b | free-standing].

PROJECTION, strict: true 2:1 isometric (dimetric). Every floor-parallel edge rises 1 pixel per 2 pixels across
(26.57 degrees). Vertical edges stay perfectly vertical. No perspective. The long side faces down-right, the short
side faces down-left. The lowest point of the object is its front corner.

SCALE: one floor tile is a 64x32 px diamond; a standing person is 74 px tall. Draw at that native size, then
upscale x4 with nearest-neighbour.

OUTPUT: the object alone, centred, on flat pure magenta (#FF00FF), at least 64 px of margin on every side.
No floor, no walls, no cast shadow, no people, no text labels, no other objects. PNG, lossless.
```

### 8.2 New level

> Design **a level** for the floor concept "[PASTE ONE CONCEPT FROM `docs/FLOOR_CONCEPTS.md`, or invent one]".
> Return the Level sheet (7.4), then **one** room image: use the **room rules in Part 3** and this prompt:
>
> *Isometric pixel-art office room, true 2:1 dimetric projection (64 x 32 px floor tiles, edges at 26.57 degrees),
> 1344 x 756 canvas, back corner of the room at the top centre, two back walls only (left wall and right wall), no
> front walls, whole floor visible with dark navy void around it. [ROOM DESCRIPTION]. Wall height about 115 px. Every
> object has a 1 px dark outline. No people, no characters, no UI, no text overlays except signs painted on walls.
> Doors closed. Leave empty floor spots for: [LIST OF INTERACTIVES]. Aisles at least 1.5 tiles wide.*
>
> Then list every prop as a table (name, footprint at `[x0, y0, x1, y1]` in tiles, height px, solid yes/no) so it can be
> measured against the picture.

### 8.3 New enemy kit

> Design **four enemies and one elite** for the floor "[NAME]" (department: [DEPT]): a rusher, a ranged unit, a
> bruiser, a debuffer and an elite. Each must differ in silhouette, in tell and in how the player answers it.
> Return one Enemy sheet (7.1) each, then **one image**: a sprite sheet, five rows (one per character), four poses
> per row in the order idle, wind-up, attack (with effect), hurt, on flat magenta, all characters facing screen-right,
> 74 px tall at native size (bruiser and elite up to 84 px), same cell size, feet on a common baseline.

### 8.4 New boss

> Design **the boss of "[FLOOR]"**: a satirical corporate figure, 80 to 130 HP, two phases (change at 50% HP).
> Three attacks per phase, each a circle, line or cone with a 0.6 to 1.0 s wind-up. Return the Enemy sheet (7.1) plus a
> phase table, then one **boss sheet**: a portrait (head and shoulders, 192 x 192 px native) and one full-body pose each for
> idle, telegraph, attack, hurt and phase-2 rage, facing screen-right, on magenta.

### 8.5 New weapon

> Design **[N] new weapons** for the player, each an ordinary office object used in a way that is funny but
> mechanically distinct from the existing six (Part 5): [PREFERRED STYLES]. Return a Weapon sheet (7.2) each, then
> one image: a sheet with a 64 x 64 icon, the weapon held at rest and mid-swing, for each, on magenta.

### 8.6 New interactive objects

> Design **[N] interactive objects** for floor "[NAME]" that connect to the floor's rule: "[RULE]". Return an
> Interactive sheet (7.3) each. Then one image per object with **one PNG per state**, on magenta, same footprint and
> anchor in every state.

### 8.7 Batch of props (set dressing)

> Draw **[LIST OF PROPS]** as a sheet: a grid with at least 64 px of magenta between items, in this order: [LIST].
> Every item uses the same scale and the same light direction. For each: footprint in tiles, height in px, solid yes/no.

## Part 9: What to send back, and how it gets built

For every asset: (1) the PNG(s), (2) name and footprint in tiles, (3) which wall it stands against or "free-standing",
(4) for animations the frame order and size, (5) optionally a mockup screenshot showing it in the room (reference only).

Build path (done by the game's maintainer, not by Gemini):

| Asset | Tool | Result |
|---|---|---|
| Room plate | `python3 tools/build_set.py NAME` (see `docs/SET_PIECES.md`) | `src/sets/NAME.js`, collision, doors |
| Enemy sheet | `python3 tools/build_it.py` style builder | `DD.spriteData` atlas, entry in `data.enemies` |
| Props and icons | `python3 tools/import_sprites.py FILES` | `assets/overrides/`, loaded after the base art |
| Perks, weapons, enemy stats | edit `src/data.js` | no code needed for numbers within Part 6 |

## Part 10: Self-check before you answer

1. Is every edge 2:1? Are vertical edges vertical?
2. Is a person 74 px tall and a floor tile 64 x 32 at native size?
3. Magenta background, margins, no shadow, no text, PNG?
4. Aisles at least 1.5 tiles; a clear 3 x 3 patch for spawn and boss?
5. Are all numbers inside Part 6?
6. Does every attack have a tell of at least 0.3 s?
7. Does the new thing differ from everything in Part 5 in silhouette *and* behaviour?
8. Does it stay in tone: dry, corporate, no blood?
