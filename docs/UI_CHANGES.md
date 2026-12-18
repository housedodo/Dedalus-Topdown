# UI pass: two fonts, readable text, real contrast

## The rule now

The game uses **exactly two typefaces**, everywhere (HTML, CSS and canvas text):

| Role | Font | Used for |
|---|---|---|
| Display | **Jersey 10** (pixel) | Titles, menu items, labels, numbers, banners, floating combat text, in-world signs and prompts. `var(--disp)` |
| Body | **IBM Plex Mono** (400 and 600) | Descriptions, tooltips, key hints, paragraphs. `var(--ui)` |

Before: five fonts on screen at once (Oswald, IBM Plex Mono, Press Start 2P, Jersey 10, Silkscreen), plus the browser's
`monospace` for some in-world labels. Press Start 2P at 5 to 9 px was the worst offender.

## How it is wired

- `src/fonts.js` embeds the two fonts as base64 `@font-face` (about 58 KB). The game no longer needs Google Fonts, works
  offline, and the single-file bundle keeps working. The source files are in `assets/fonts/` (OFL).
- Jersey 10 is declared with `font-weight: 100 900`, so the browser never fakes a bold of a pixel font.
- `index.html` has the old variables (`--pix`, `--chi`, `--micro`, `--serif`, `--display`) all pointing to `var(--disp)`. Old rules still work, they just resolve to one font.
- Canvas text (`render.js`, `decor.js`, `systems.js`) uses `"Jersey 10", Impact, sans-serif` at 11 to 26 px.
- The old `<link>` tags to Google Fonts were removed.

## Sizes

Jersey 10 is small for its nominal size, so sizes were scaled up when the pixel fonts were swapped:

| Old | New |
|---|---|
| Press Start 2P / Silkscreen, 7 to 12 px | 16 to 20 px |
| Oswald 10 to 22 px | x1.25, at least 15 px, then at least 16 px |
| IBM Plex Mono below 12 px | 12 px |
| In-world canvas text (labels, prompts) | 14 to 22 px; 11 px only inside the tiny EXIT / FIRE plates |

Floor minimums enforced by the audit: **Jersey 16 px, Plex Mono 12 px**.

## Contrast

Rule: **at least 4.5 : 1** between text and the surface it sits on.

- Disabled menu items (`.mi:disabled`) were 2.5 : 1 (grey on cream). Now `#5d5a52`, readable but clearly off.
- Banner subtitle (the line under "FLOOR 1") was gold on a busy scene. It now sits on a dark plate (`rgba(8,12,20,.78)`) with a thin gold border, and the title has a hard black outline.
- The HUD plates (wave box, par clock, budget, tickets) were already above 7 : 1.
- `.micro.big` and key labels (M1, Q, E) went from 12 px to 16 px.

## Small screens

New media queries at the end of the stylesheet:

- up to 640 px wide: floor name truncates instead of overlapping the clock, the clock moves below the wave box, the three skills sit in their own row above the health bar, Budget and Tickets move above the skills, the health bar takes the full width;
- up to 900 x 640 (800x600 monitors): Budget and Tickets shrink to 36% of the width and the key-hint bar sits higher.

## How to check

```bash
node tools/qa/uiaudit.js
```

It opens the title, handbook, files, HUD, pause, reward, shop and death screens at 1280x720 and fails when:

- a text uses a font that is not Jersey 10 or IBM Plex Mono,
- Jersey is under 16 px or Plex Mono under 12 px,
- contrast against the real background colour (alpha blended through its ancestors) is under 4.5 : 1.

Screenshots go to `$QA_OUT` (default `/tmp/dyscorp-qa`, named `audit_*.png`).

## Known limits

- The audit sees DOM text only. Text painted on the canvas (damage numbers, in-world signs) is checked by eye.
- Several screens (Performance Review cards, Stevie's menu, hub desks) are not yet in the audit; they inherit the same variables and sizes, but should be looked at once per release.
- Jersey 10 has no italics or true bold; emphasis in body copy uses Plex Mono 600.
- Press Start 2P's wide letters are gone, so some fixed-width boxes now have more spare room than before. Nothing clips; some paddings could be tightened.
