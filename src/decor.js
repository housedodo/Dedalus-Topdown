/* decor.js — environment art, baked once per floor into a cached canvas, in the 16-bit office style of the
 * level-builder sheet (assets/office-sheet.webp → src/tiles.js).
 *   bake:  dithered carpet (sheet tiles, coloured per floor) → walkway runners → sunlight through blinds →
 *          raised mezzanine + stairs → cream drywall back walls with windows/boards/elevators → sheet props along the walls
 *   drawObstacle: per-frame, depth-sorted with the actors: sheet sprites (o.spr) and drawn fixtures
 *          (cubicle partitions, glass walls, railings, reception counters, security gates, x-ray, stanchions, sofas,
 *          boardroom tables, round glass pods, columns, server racks, the coffee machine).
 * No grime, no cracks, no ceiling: a clean cut-away office, lit like a working day.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const A = DD.art, D = (DD.decor = {});
  const INK = '#20242c', TAU = Math.PI * 2;
  const WALLH = 92, WT = 0.3, LIP = 24;
  let ZB = 0; // base elevation in px for whatever is being drawn (mezzanine)

  const sx = (x, y) => (x - y) * 32, sy = (x, y) => (x + y) * 16;
  const P = (x, y, z) => [sx(x, y), sy(x, y) - (z || 0) - ZB];
  const quadX = (x, y0, y1, z0, z1) => [P(x, y0, z1), P(x, y1, z1), P(x, y1, z0), P(x, y0, z0)]; // plane x=const
  const quadY = (y, x0, x1, z0, z1) => [P(x0, y, z1), P(x1, y, z1), P(x1, y, z0), P(x0, y, z0)]; // plane y=const
  function poly(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); }
  function fillPoly(g, pts, col, lw) { poly(g, pts); g.fillStyle = col; g.fill(); if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke(); } }
  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const dark = (c, k) => A.dark(c, k), lite = (c, k) => A.lite(c, k);

  // box with three visible faces; o.left/right/top override the face colours
  function box(g, x, y, w, h, z, col, o) {
    o = o || {};
    const z0 = o.z0 || 0, lw = o.lw === undefined ? 1.6 : o.lw, x1 = x + w, y1 = y + h;
    fillPoly(g, quadX(x1, y, y1, z0, z), o.left || dark(col, 0.16), lw);
    fillPoly(g, quadY(y1, x, x1, z0, z), o.right || col, lw);
    fillPoly(g, [P(x, y, z), P(x1, y, z), P(x1, y1, z), P(x, y1, z)], o.top || lite(col, 0.22), lw);
  }

  // ── sheet assets ─────────────────────────────────────────────────────────
  const IMG = {}, CARPET = {};
  let pending = 0, bakedEarly = false;
  function loaded() { if (--pending === 0 && bakedEarly && DD.render && DD.world.def) { bakedEarly = false; DD.render.buildGround(); } }
  for (const k in (DD.propData || {})) { // each prop gets the art-cohesion pass (DD.crisp: full outer outline) once it decodes
    const d = DD.propData[k], img = new Image(), o = (IMG[k] = { d, img, white: null }); pending++;
    img.onload = () => { try { o.img = DD.crisp(img); } catch (e) { o.img = img; } o.ok = true; loaded(); }; img.onerror = loaded; img.src = d.src;
  }
  for (const k in (DD.carpetData || {})) { const img = new Image(); pending++; img.onload = () => { const c = mk(img.width, img.height), g = c.getContext('2d'); g.drawImage(img, 0, 0); CARPET[k] = g.getImageData(0, 0, img.width, img.height); loaded(); }; img.onerror = loaded; img.src = DD.carpetData[k].src; }
  // set-piece floors (DD.setArt, built by tools/build_set.py into src/sets/, see docs/SET_PIECES.md): a painted background plate, depth-sorted prop cut-outs
  // and an always-on-top front overlay, all in plate pixels; world (0,0) sits at plate pixel origin.
  const SET = {};
  for (const name in (DD.setArt || {})) {
    const a = DD.setArt[name], S = (SET[name] = { a, bg: null, front: null, spr: {} });
    const load = (src, put) => { const img = new Image(); pending++; img.onload = () => { put(img); loaded(); }; img.onerror = loaded; img.src = src; };
    load(a.bg, (img) => (S.bg = img));
    if (a.front) load(a.front.src, (img) => (S.front = img));
    for (const k in a.sprites) load(a.sprites[k].src, (img) => (S.spr[k] = img));
  }
  const IA = {}; // sheet-16 interactives (DD.iaArt): doors, racks, breakers
  for (const k in (DD.iaArt || {})) { const img = new Image(); pending++; img.onload = () => { IA[k] = img; loaded(); }; img.onerror = loaded; img.src = DD.iaArt[k].src; }
  D.ia = (k) => IA[k] || null;
  D.set = (name) => SET[name] || null;
  D.ready = () => pending === 0;
  D.sprite = (k) => IMG[k];

  function whiteOf(o) {
    if (o.white) return o.white;
    const c = mk(o.img.width, o.img.height), g = c.getContext('2d'); g.drawImage(o.img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
    return (o.white = c);
  }
  // draw a sheet sprite so its footprint's front corner sits on world (fx, fy) at the current elevation
  function drawSprite(g, key, flip, fx, fy, z, flashK, scale) {
    const o = IMG[key]; if (!o || !o.ok || !o.img.width) return false;
    const s = scale || 1, p = P(fx, fy, z || 0);
    g.save(); g.translate(Math.round(p[0]), Math.round(p[1])); if (flip) g.scale(-1, 1); if (s !== 1) g.scale(s, s);
    g.drawImage(o.img, -Math.round(o.d.ax), -o.d.ay);
    if (flashK > 0) { g.globalAlpha = flashK; g.drawImage(whiteOf(o), -Math.round(o.d.ax), -o.d.ay); }
    g.restore();
    return true;
  }

  // carpet: grey-scale sheet tile → 4-tone dithered ramp of the floor's colour, 64 px = 2 x 2 tiles
  function carpetTex(key, base, contrast) {
    const src = CARPET[key], c = mk(64, 64);
    if (!src) { const g = c.getContext('2d'); g.fillStyle = base; g.fillRect(0, 0, 64, 64); return c; }
    const k = contrast || 1, ramp = [dark(base, 0.3 * k), dark(base, 0.14 * k), base, lite(base, 0.12 * k)].map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    const g = c.getContext('2d'), out = g.createImageData(64, 64), n = src.width;
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {
      const L = src.data[((j * 2) * n + i * 2) * 4] / 255, idx = L < 0.22 ? 0 : L < 0.48 ? 1 : L < 0.82 ? 2 : 3, q = (j * 64 + i) * 4, col = ramp[idx];
      out.data[q] = col[0]; out.data[q + 1] = col[1]; out.data[q + 2] = col[2]; out.data[q + 3] = 255;
    }
    g.putImageData(out, 0, 0); return c;
  }
  // fill a ground-plane rectangle (tiles) with a carpet texture at the current elevation
  function groundFill(g, tex, x0, y0, x1, y1, clipPts) {
    g.save(); poly(g, clipPts || [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)]); g.clip();
    const o = P(0, 0); g.translate(o[0], o[1]); g.transform(0.5, 0.25, -0.5, 0.25, 0, 0); g.scale(2, 2);
    g.fillStyle = g.createPattern(tex, 'repeat'); g.fillRect(x0 * 32 - 64, y0 * 32 - 64, (x1 - x0) * 32 + 128, (y1 - y0) * 32 + 128);
    g.restore();
  }
  // draw in a flat space lying on the ground plane (64 units per tile)
  function onGround(g, x0, y0, fn) { const o = P(x0, y0); g.save(); g.translate(o[0], o[1]); g.transform(0.5, 0.25, -0.5, 0.25, 0, 0); fn(g); g.restore(); }

  // ── wall features, drawn in wall-local space: x along the wall (64 px per tile), y = -height ──
  function onWall(g, wall, ta, tb, fn) {
    const o = wall === 'a' ? P(ta, 0, 0) : P(0, tb, 0);
    g.save(); g.translate(o[0], o[1]); g.transform(0.5, wall === 'a' ? 0.25 : -0.25, 0, 1, 0, 0); fn(g, (tb - ta) * 64); g.restore();
  }
  const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  // [F] priority mirrors player.js: loot.interact (pickups, vending, counter, doors, NPCs) → water cooler → coffee machine.
  // A world-space prompt is drawn only for the fixture a press would actually use, so prompts never stack.
  const fPrompted = (pl) => !!(DD.loot && DD.loot.nearest(pl));
  const coolerInReach = (pl) => DD.world.obstacles.some((o) => o.kind === 'sprite' && /cooler/.test(o.spr) && !/wreck/.test(o.spr) && !o.drunk && Math.hypot(pl.x - (o.x + o.w / 2), pl.y - (o.y + o.h / 2)) <= 1.5);
  function frame(g, x, z0, w, z1, outer, inner) { R(g, x - 3, -z1 - 3, w + 6, z1 - z0 + 6, INK); R(g, x - 2, -z1 - 2, w + 4, z1 - z0 + 4, outer); if (inner) R(g, x, -z1, w, z1 - z0, inner); }
  function blinds(g, x, z0, w, z1, down, warm) {
    const zb = z1 - (z1 - z0) * down; // blinds cover from the top down to zb
    for (let z = z1; z > zb; z -= 4) { R(g, x, -z, w, 3, warm ? '#f2e6c4' : '#e6e2d6'); R(g, x, -z + 3, w, 1, warm ? '#bfae84' : '#a8a497'); }
    R(g, x, -zb - 1, w, 2, '#8d8670');
    R(g, x + w * 0.5 - 1, -z1, 1, z1 - zb, 'rgba(60,50,30,0.35)'); // cord
  }
  function sky(g, x, z0, w, z1, top, bot) { const gr = g.createLinearGradient(0, -z1, 0, -z0); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(x, -z1, w, z1 - z0); }
  function trees(g, x, z0, w, r, h) { for (let i = 0; i < w / 9; i++) { const cx = x + r() * w, cz = z0 + 4 + r() * h, rr = 6 + r() * 9; g.fillStyle = r() < 0.5 ? '#5d8a4e' : '#4a7340'; g.beginPath(); g.arc(cx, -cz, rr, 0, TAU); g.fill(); g.fillStyle = 'rgba(180,220,140,0.35)'; g.beginPath(); g.arc(cx - rr * 0.3, -cz - rr * 0.3, rr * 0.45, 0, TAU); g.fill(); } }
  function skyline(g, x, z0, w, r, golden) {
    let t = x; while (t < x + w) { const bw = 10 + r() * 16, bh = 12 + r() * 30; R(g, t, -(z0 + bh), Math.min(bw, x + w - t), bh, golden ? '#6a4a5a' : '#7d94a8'); for (let k = 0; k < bh / 6 - 1; k++) for (let q = 2; q < bw - 3; q += 5) if (r() < 0.45) R(g, t + q, -(z0 + bh) + 3 + k * 6, 2, 2, golden ? '#ffd88a' : '#dfe9f0'); t += bw + 1; }
  }

  const FEATURE = {
    window(g, L, r, pal) {
      const n = Math.max(1, Math.round(L / 52)), pw = L / n;
      frame(g, 6, 26, L - 12, 84, '#5a626c');
      sky(g, 6, 26, L - 12, 84, '#9fcbe6', '#fff1cf');
      if (pal.outside !== 'city') trees(g, 6, 26, L - 12, r, 14); else skyline(g, 6, 26, L - 12, r, false);
      blinds(g, 6, 26, L - 12, 84, 0.45 + r() * 0.5, true);
      for (let i = 1; i < n; i++) R(g, 6 + i * pw - 2, -84, 4, 58, '#5a626c');
      R(g, 2, -26, L - 4, 3, '#efe9da'); R(g, 2, -23, L - 4, 1, INK); // sill
      return 'window';
    },
    curtain(g, L, r) { // lobby: floor-to-ceiling glass with bronze mullions and planting outside
      frame(g, 2, 2, L - 4, WALLH - 6, '#8a6a3a');
      sky(g, 2, 2, L - 4, WALLH - 6, '#a9d3ea', '#f6f0d8');
      trees(g, 2, 2, L - 4, r, 30); R(g, 2, -14, L - 4, 12, '#6f8a5a');
      g.save(); g.globalAlpha = 0.25; g.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) { const sx0 = 10 + r() * (L - 30); g.beginPath(); g.moveTo(sx0, -WALLH + 10); g.lineTo(sx0 + 10, -WALLH + 10); g.lineTo(sx0 - 12, -10); g.lineTo(sx0 - 22, -10); g.fill(); } g.restore();
      for (let x = 2; x <= L - 4; x += 32) R(g, x - 2, -(WALLH - 6), 4, WALLH - 8, '#8a6a3a');
      R(g, 2, -32, L - 4, 3, '#8a6a3a'); R(g, 2, -64, L - 4, 3, '#8a6a3a');
      return 'window';
    },
    city(g, L, r) { // executive floor: golden-hour skyline behind half-raised blinds
      frame(g, 4, 20, L - 8, 86, '#3a2a22');
      sky(g, 4, 20, L - 8, 86, '#f0a86a', '#ffe0a0');
      skyline(g, 4, 20, L - 8, r, true);
      blinds(g, 4, 20, L - 8, 86, 0.25 + r() * 0.3, true);
      for (let x = 4 + 40; x < L - 8; x += 40) R(g, x - 2, -86, 4, 66, '#3a2a22');
      return 'city';
    },
    cork(g, L, r) {
      const w = Math.min(L - 16, 60), x = (L - w) / 2; frame(g, x, 36, w, 68, '#8a5a2c', '#c99a5c');
      for (let i = 0; i < 40; i++) R(g, x + r() * w, -36 - r() * 32, 1, 1, 'rgba(90,60,20,0.4)');
      for (let i = 0; i < 5; i++) { const px = x + 3 + r() * (w - 14), pz = 40 + r() * 18, c = ['#f4f1e6', '#f2e07a', '#bfe0f0', '#f4c6d0'][i % 4]; R(g, px, -pz - 11, 10, 11, INK); R(g, px + 1, -pz - 10, 8, 9, c); R(g, px + 2, -pz - 7, 5, 1, '#8a8a8a'); R(g, px + 4, -pz - 11, 2, 2, '#d03a3a'); }
    },
    whiteboard(g, L, r) {
      const w = Math.min(L - 14, 78), x = (L - w) / 2; frame(g, x, 34, w, 74, '#9aa3ab', '#f6f7f4');
      g.strokeStyle = '#d0342c'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 6, -60); for (let i = 1; i < 6; i++) g.lineTo(x + 6 + i * (w - 12) / 5, -60 + i * 2.6 + (r() - 0.3) * 6); g.stroke();
      g.strokeStyle = '#2a5aa8'; g.lineWidth = 1; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x + 6, -46 + i * 4); g.lineTo(x + 10 + r() * (w * 0.5), -46 + i * 4); g.stroke(); }
      R(g, x, -35, w, 2, '#6c747b');
    },
    clock(g, L) { const cx = L / 2; g.fillStyle = INK; g.beginPath(); g.arc(cx, -70, 10, 0, TAU); g.fill(); g.fillStyle = '#f4f2ea'; g.beginPath(); g.arc(cx, -70, 8, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx, -70); g.lineTo(cx, -76); g.moveTo(cx, -70); g.lineTo(cx + 4, -68); g.stroke(); },
    elevator(g, L, r) {
      const w = Math.min(L - 10, 56), x = (L - w) / 2;
      frame(g, x, 0, w, 72, '#8d969e', '#5a636b');
      R(g, x + 2, -70, w / 2 - 3, 68, '#b4bec6'); R(g, x + w / 2 + 1, -70, w / 2 - 3, 68, '#aab4bc'); R(g, x + w / 2 - 1, -70, 2, 70, INK);
      R(g, x + 6, -66, 2, 60, 'rgba(255,255,255,0.4)'); R(g, x + w / 2 + 5, -66, 2, 60, 'rgba(255,255,255,0.3)');
      R(g, x + w / 2 - 12, -84, 24, 9, INK); R(g, x + w / 2 - 11, -83, 22, 7, '#1d2a20'); g.fillStyle = '#5fe08a'; g.font = '11px "Jersey 10", Impact, sans-serif'; g.fillText(String(1 + Math.floor(r() * 9)) + '▲', x + w / 2 - 8, -77);
      R(g, x + w + 5, -44, 6, 12, INK); R(g, x + w + 6, -43, 4, 10, '#c9ced2'); R(g, x + w + 7, -41, 2, 2, '#ffd35a'); R(g, x + w + 7, -37, 2, 2, '#ffd35a');
    },
    glassdoor(g, L) {
      const w = Math.min(L - 12, 50), x = (L - w) / 2;
      frame(g, x, 0, w, 74, '#3e464e', 'rgba(170,210,232,0.75)');
      R(g, x + w / 2 - 1, -74, 2, 74, '#3e464e'); R(g, x + w / 2 - 6, -40, 2, 12, '#d8dde0'); R(g, x + w / 2 + 4, -40, 2, 12, '#d8dde0');
      g.save(); g.globalAlpha = 0.35; g.fillStyle = '#ffffff'; g.fillRect(x + 4, -70, 4, 60); g.fillRect(x + w / 2 + 5, -70, 3, 60); g.restore();
    },
    exit(g, L) {
      const w = Math.min(L - 14, 34), x = (L - w) / 2;
      frame(g, x, 0, w, 70, '#5a3e2a', '#8a5e3c'); R(g, x + w - 8, -38, 4, 3, '#e0c070');
      R(g, x + w / 2 - 12, -86, 24, 10, INK); R(g, x + w / 2 - 11, -85, 22, 8, '#1d8a4a'); g.fillStyle = '#e6ffe9'; g.font = '11px "Jersey 10", Impact, sans-serif'; g.fillText('EXIT', x + w / 2 - 8, -79);
    },
    picture(g, L, r) {
      const w = Math.min(L - 20, 44), x = (L - w) / 2; frame(g, x, 44, w, 72, '#5a3e2a');
      sky(g, x, 44, w, 72, '#a9cfe6', '#eaf2e0'); g.fillStyle = '#6f9a5a'; g.beginPath(); g.moveTo(x, -44); g.quadraticCurveTo(x + w * 0.4, -62, x + w, -48); g.lineTo(x + w, -44); g.fill();
    },
    foam(g, L, r) { // call centre acoustic panels
      const x = 4, w = L - 8; R(g, x - 1, -84, w + 2, 66, INK);
      for (let z = 18; z < 82; z += 8) for (let u = 0; u < w; u += 8) { const k = ((u / 8) + (z / 8)) & 1; R(g, x + u, -(z + 8), Math.min(8, w - u), 8, k ? '#5a3462' : '#4a2a52'); R(g, x + u, -(z + 8), Math.min(8, w - u), 1, 'rgba(255,255,255,0.12)'); }
    },
    sign(g, L, r, pal) {
      const txt = pal.sign || 'OFFICE', w = Math.min(L - 10, txt.length * 6 + 14), x = (L - w) / 2;
      R(g, x - 1, -79, w + 2, 18, INK); R(g, x, -78, w, 16, '#f4f2ea'); R(g, x, -78, w, 3, pal.accent || '#2a5aa8');
      g.fillStyle = INK; g.font = '11px "Jersey 10", Impact, sans-serif'; g.fillText(txt, x + 6, -66);
    },
    vent(g, L) { const x = L / 2 - 14; R(g, x - 1, -86, 30, 12, INK); R(g, x, -85, 28, 10, '#c9ccc4'); for (let i = 0; i < 4; i++) R(g, x + 2, -83 + i * 2.4, 24, 1, '#7d8288'); },
    plain() {},
  };

  function drawWall(g, wall, t0, t1, pal, dc, seed, shafts) {
    const Q = wall === 'a' ? (ta, tb, z0, z1) => quadY(0, ta, tb, z0, z1) : (ta, tb, z0, z1) => quadX(0, ta, tb, z0, z1);
    const face = wall === 'a' ? pal.wall : pal.wallB;
    fillPoly(g, Q(t0, t1, 0, WALLH), face, 0);
    if (pal.wainscot) { fillPoly(g, Q(t0, t1, 0, 34), wall === 'a' ? pal.wainscot : dark(pal.wainscot, 0.12), 0); fillPoly(g, Q(t0, t1, 33, 36), pal.trim, 0); }
    // 16-bit shading: a few dithered bands darkening toward the floor and toward the corner
    onWall(g, wall, t0, t1, (gg, L) => {
      for (let z = 0; z < 22; z += 2) for (let x = (z / 2) & 1; x < L; x += 2) if (((x * 7 + z * 3) % 5) < 2 - z / 14) R(gg, x, -z - 8, 1, 1, 'rgba(0,0,0,0.12)');
      for (let z = 8; z < WALLH; z += 2) for (let x = 0; x < 18; x += 2) if (((x + z) & 2) === 0 && x < 18 - z * 0.05) R(gg, wall === 'a' ? x : L - x, -z, 1, 1, 'rgba(0,0,0,0.1)');
    });
    fillPoly(g, Q(t0, t1, 0, 7), pal.base || '#2f343c', 0); fillPoly(g, Q(t0, t1, 7, 8), 'rgba(255,255,255,0.18)', 0); // rubber baseboard
    // features at irregular spacing
    const names = (wall === 'b' && dc.wallB) || dc.wall || ['window', 'plain', 'cork', 'window'], rw = rng32(seed ^ (wall === 'a' ? 0x9e37 : 0x7f4a));
    const firstOnA = dc.wallFirst, usedOnce = {};
    for (let t = t0 + 0.4 + rw() * 0.5, first = true; t < t1 - 1.3;) {
      let name = first && wall === 'a' && firstOnA ? firstOnA : names[Math.floor(rw() * names.length)];
      if (name === 'sign' || name === 'elevator') { if (usedOnce[name] >= (name === 'sign' ? 1 : 2)) name = 'plain'; usedOnce[name] = (usedOnce[name] || 0) + 1; }
      const span = name === 'curtain' ? 3.5 + rw() * 3 : name === 'window' || name === 'city' || name === 'foam' ? 1.8 + rw() * 2 : name === 'clock' || name === 'vent' ? 0.7 : 1.4 + rw() * 0.6;
      const ta = t, tb = Math.min(t1 - 0.25, t + span); first = false;
      if (tb - ta >= 0.6) {
        const rf = rng32((rw() * 1e9) | 0); let lit = null;
        onWall(g, wall, ta, tb, (gg, L) => { lit = FEATURE[name](gg, L, rf, Object.assign({ sign: dc.sign, accent: pal.trim, outside: dc.outside }, pal)); });
        if (lit) shafts.push([wall, ta, tb, lit]);
      }
      t = tb + 0.3 + rw() * 1.4;
    }
    // top of the wall: a dark cap with a lighter edge (cut-away view, no ceiling)
    const cap = wall === 'a' ? [P(t0, -WT, WALLH), P(t1, -WT, WALLH), P(t1, 0, WALLH), P(t0, 0, WALLH)] : [P(-WT, t0, WALLH), P(0, t0, WALLH), P(0, t1, WALLH), P(-WT, t1, WALLH)];
    fillPoly(g, cap, '#3a404a', 0);
    g.strokeStyle = '#6a727e'; g.lineWidth = 1; g.beginPath(); g.moveTo(...(wall === 'a' ? P(t0, 0, WALLH) : P(0, t0, WALLH))); g.lineTo(...(wall === 'a' ? P(t1, 0, WALLH) : P(0, t1, WALLH))); g.stroke();
    // outline
    g.lineWidth = 2; g.strokeStyle = INK; g.lineJoin = 'round';
    poly(g, Q(t0, t1, 0, WALLH)); g.stroke(); poly(g, cap); g.stroke();
    // far end of the wall: its thickness shows
    if (wall === 'a') fillPoly(g, quadX(t1, -WT, 0, 0, WALLH), dark(pal.wall, 0.2), 2); else fillPoly(g, quadY(t1, -WT, 0, 0, WALLH), dark(pal.wallB, 0.25), 2);
  }

  // sunlight through blinds: striped warm patches thrown across the carpet from each window
  function sunPatches(g, shafts, w, h, warm) {
    g.save(); poly(g, [P(0, 0), P(w, 0), P(w, h), P(0, h)]); g.clip(); g.globalCompositeOperation = 'lighter';
    for (const [wall, ta, tb, kind] of shafts) {
      const L = kind === 'city' ? 6 : 5, sk = 0.55, col = kind === 'city' ? '255,170,90' : warm;
      for (let d = 0.2, k = 0; d < L; d += 0.34, k++) {
        const d1 = d + 0.22, a = (0.15 * Math.pow(1 - d / L, 1.3)).toFixed(3);
        const pts = wall === 'a' ? [P(ta + d * sk, d), P(tb + d * sk, d), P(tb + d1 * sk, d1), P(ta + d1 * sk, d1)] : [P(d, ta + d * sk), P(d, tb + d * sk), P(d1, tb + d1 * sk), P(d1, ta + d1 * sk)];
        fillPoly(g, pts, 'rgba(' + col + ',' + a + ')', 0);
      }
    }
    g.restore();
  }

  // stairs from a tier edge down to the floor
  function drawStairs(g, s, z, tex, pal) {
    const n = 5, horiz = s.dir === 'x';
    for (let k = 0; k < n; k++) {
      const a = k / n, b = (k + 1) / n, zt = z * (1 - b), zr = z * (1 - a);
      const x0 = horiz ? s.x0 + (s.x1 - s.x0) * a : s.x0, x1 = horiz ? s.x0 + (s.x1 - s.x0) * b : s.x1, y0 = horiz ? s.y0 : s.y0 + (s.y1 - s.y0) * a, y1 = horiz ? s.y1 : s.y0 + (s.y1 - s.y0) * b;
      fillPoly(g, horiz ? quadX(x0, y0, y1, zt, zr) : quadY(y0, x0, x1, zt, zr), dark(pal.carpet, 0.35), 1); // riser
      ZB = zt; groundFill(g, tex, x0, y0, x1, y1); ZB = 0;
      g.strokeStyle = 'rgba(255,240,200,0.35)'; g.lineWidth = 1; g.beginPath(); const e0 = P(x0, y0, zt), e1 = horiz ? P(x0, y1, zt) : P(x1, y0, zt); g.moveTo(...e0); g.lineTo(...e1); g.stroke(); // nosing
    }
    // the open side of the flight
    const side = horiz ? [P(s.x0, s.y1, z), P(s.x1, s.y1, 0), P(s.x0, s.y1, 0)] : [P(s.x1, s.y0, z), P(s.x1, s.y1, 0), P(s.x1, s.y0, 0)];
    fillPoly(g, side, dark(pal.wall, 0.08), 1.6);
  }

  // ── props along the walls (baked) ────────────────────────────────────────
  function pickWeighted(r, table) { let tot = 0; for (const k in table) tot += table[k]; let v = r() * tot; for (const k in table) { v -= table[k]; if (v <= 0) return k; } return Object.keys(table)[0]; }

  // ── bake ─────────────────────────────────────────────────────────────────
  const APRON = 3, VOID = '#1b212b'; // render.js clears to VOID
  function apron(g, w, h, pal, dc) {
    const A = APRON, L = (d0, d1) => [[P(0, h + d0), P(w + d1, h + d0), P(w + d1, h + d1), P(0, h + d1)], [P(w + d0, 0), P(w + d1, 0), P(w + d1, h + d0), P(w + d0, h + d0)]];
    const tex = carpetTex(dc.carpet || 'plain', dark(pal.carpet, 0.35), (dc.contrast || 0.6) * 0.5);
    groundFill(g, tex, 0, h, w + A, h + A); groundFill(g, tex, w, 0, w + A, h);
    g.save(); g.strokeStyle = 'rgba(0,0,0,0.18)'; g.lineWidth = 1; // the seams carry on too
    for (let i = 1; i <= w + A; i++) { g.beginPath(); g.moveTo(...P(Math.min(i, w + A), i < w ? h : 0)); g.lineTo(...P(i, h + A)); g.stroke(); }
    for (let j = 1; j <= h + A; j++) { g.beginPath(); g.moveTo(...P(j < h ? w : 0, j)); g.lineTo(...P(w + A, j)); g.stroke(); }
    g.restore();
    const N = 12; // fade bands: shadow right under the front wall, then into the void
    for (let k = 0; k < N; k++) { const d0 = k * A / N, d1 = d0 + A / N + 0.01, a = Math.min(1, 0.28 + 0.72 * Math.pow((k + 1) / N, 1.4)); g.fillStyle = VOID; g.globalAlpha = a; for (const q of L(d0, d1)) { poly(g, q); g.fill(); } }
    g.globalAlpha = 1;
  }
  D.bake = function (W, def, floorN) {
    if (!D.ready()) bakedEarly = true;
    if (def.set && SET[def.set]) { // set piece: the plate is the whole floor, walls and all
      const S = SET[def.set], c = mk(S.a.w, S.a.h), g = c.getContext('2d');
      if (S.bg) g.drawImage(S.bg, 0, 0);
      return { c, ox: -S.a.origin[0], oy: -S.a.origin[1], lamps: [], set: S };
    }
    const w = W.w, h = W.h, pal = W.palette, dc = def.decor || {}, seed = hash(def.id) + floorN * 7919 + ((Math.random() * 1e9) | 0), r = rng32(seed);
    const AP = APRON, minX = -(h + AP) * 32 - 40, maxX = (w + AP) * 32 + 40, minY = -(WALLH + 40 + Math.max(W.wallBase('a'), W.wallBase('b'))), maxY = (w + h + 2 * AP) * 16 + 20;
    const cw = Math.ceil(maxX - minX), ch = Math.ceil(maxY - minY), shafts = [];
    const c = mk(cw, ch), g = c.getContext('2d'); g.translate(-minX, -minY); g.imageSmoothingEnabled = false;
    ZB = 0;

    // 1) the floor carries on past the front walls into the unlit rest of the building (QA: no floating slab).
    //    A dimmed copy of the room's carpet fades to the backdrop colour over APRON tiles.
    apron(g, w, h, pal, dc);

    // 2) carpet
    const base = carpetTex(dc.carpet || 'check', pal.carpet, dc.contrast);
    groundFill(g, base, 0, 0, w, h);
    g.save(); poly(g, [P(0, 0), P(w, 0), P(w, h), P(0, h)]); g.clip(); // square carpet tiles: faint checker + a seam on every tile
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if ((i + j) & 1) { g.fillStyle = dc.checker ? pal.checker : 'rgba(255,255,255,0.035)'; poly(g, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]); g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,0.13)'; g.lineWidth = 1;
    for (let i = 1; i < w; i++) { g.beginPath(); g.moveTo(...P(i, 0)); g.lineTo(...P(i, h)); g.stroke(); }
    for (let j = 1; j < h; j++) { g.beginPath(); g.moveTo(...P(0, j)); g.lineTo(...P(w, j)); g.stroke(); }
    g.restore();
    // walkway runners: patterned carpet with trim lines (lobby, boardrooms) or worn lanes (bullpen, call centre)
    for (const rn of (dc.runners || [])) {
      const x0 = w / 2 + (W.mirrored ? rn.cy0 : rn.cx0), x1 = w / 2 + (W.mirrored ? rn.cy1 : rn.cx1), y0 = h / 2 + (W.mirrored ? rn.cx0 : rn.cy0), y1 = h / 2 + (W.mirrored ? rn.cx1 : rn.cy1);
      if (rn.worn) { g.save(); g.globalAlpha = 0.22; groundFill(g, carpetTex('worn', lite(pal.carpet, 0.18)), x0, y0, x1, y1); g.restore(); continue; }
      groundFill(g, carpetTex(rn.tex || 'pattern', rn.col || pal.runner || dark(pal.carpet, 0.2), 0.8), x0, y0, x1, y1);
      g.strokeStyle = pal.trim; g.lineWidth = 2; poly(g, [P(x0 + 0.12, y0 + 0.12), P(x1 - 0.12, y0 + 0.12), P(x1 - 0.12, y1 - 0.12), P(x0 + 0.12, y1 - 0.12)]); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; poly(g, [P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1)]); g.stroke();
    }
    // floor marks: a little paper, nothing more (the entrance mats were retired with the decor sheet)
    for (let n = 0; n < (dc.litter || 14); n++) {
      const x = 1.5 + r() * (w - 3), y = 1.5 + r() * (h - 3);
      if (W.elevAt(x, y) > 0) continue;
      onGround(g, x, y, (gg) => { gg.rotate(r() * TAU); gg.fillStyle = INK; gg.fillRect(-6, -4.5, 12, 9); gg.fillStyle = r() < 0.7 ? '#f2efe4' : '#f0e08a'; gg.fillRect(-5, -3.5, 10, 7); gg.fillStyle = 'rgba(40,40,60,0.3)'; for (let l = 0; l < 3; l++) gg.fillRect(-4, -2 + l * 2, 6 + r() * 2, 1); });
    }
    // contact shadow where the carpet meets the walls
    for (let k = 0; k < 6; k++) { const a = (0.22 * Math.pow(1 - k / 6, 2)).toFixed(3), d0 = k * 0.16, d1 = d0 + 0.17; g.fillStyle = 'rgba(0,0,0,' + a + ')'; poly(g, [P(0, d0), P(w, d0), P(w, d1), P(0, d1)]); g.fill(); poly(g, [P(d0, 0), P(d1, 0), P(d1, h), P(d0, h)]); g.fill(); }

    // 3) back walls (features register sunlight shafts)
    for (const wl of ['a', 'b']) { ZB = W.wallBase(wl); drawWall(g, wl, 0, wl === 'a' ? w : h, pal, dc, seed, shafts); ZB = 0; } // a wall on a mezzanine stands on it
    sunPatches(g, shafts, w, h, pal.sun || '255,236,180');

    // 4) mezzanine: front faces, stairs, raised carpet
    for (const t of W.tiers) {
      g.save(); g.fillStyle = 'rgba(0,0,0,0.18)'; // shade on the lower floor at the tier's foot
      if (t.x1 < w) { poly(g, [P(t.x1, t.y0), P(t.x1 + 0.6, t.y0), P(t.x1 + 0.6, t.y1), P(t.x1, t.y1)]); g.fill(); }
      if (t.y1 < h) { poly(g, [P(t.x0, t.y1), P(t.x1, t.y1), P(t.x1, t.y1 + 0.6), P(t.x0, t.y1 + 0.6)]); g.fill(); }
      g.restore();
      if (t.x1 < w) { fillPoly(g, quadX(t.x1, t.y0, t.y1, 0, t.z), pal.wallB, 2); fillPoly(g, quadX(t.x1, t.y0, t.y1, 0, 6), pal.base || '#2f343c', 0); fillPoly(g, quadX(t.x1, t.y0, t.y1, t.z - 4, t.z), pal.trim, 0); }
      if (t.y1 < h) { fillPoly(g, quadY(t.y1, t.x0, t.x1, 0, t.z), pal.wall, 2); fillPoly(g, quadY(t.y1, t.x0, t.x1, 0, 6), pal.base || '#2f343c', 0); fillPoly(g, quadY(t.y1, t.x0, t.x1, t.z - 4, t.z), pal.trim, 0); }
    }
    const tierTex = carpetTex(dc.tierCarpet || dc.carpet || 'check', pal.tierCarpet || lite(pal.carpet, 0.05), dc.contrast);
    for (const t of W.tiers) { ZB = t.z; groundFill(g, tierTex, t.x0, t.y0, t.x1, t.y1); ZB = 0; }
    for (const t of W.tiers) for (const s of t.stairs) drawStairs(g, s, t.z, tierTex, pal);

    // 5) props along the back walls (sheet sprites; facing into the room)
    const list = [], stripT = dc.strip || { cabinet_grey: 2, cooler_a: 1, box: 1 };
    for (const wall of ['a', 'b']) {
      const len = wall === 'a' ? w : h;
      let prev = null;
      for (let t = 1.0 + r() * 0.8; t < len - 1.2;) {
        if (r() < 0.1) { t += 0.8 + r() * 1.2; prev = null; continue; }
        let key = prev && /^cabinet/.test(prev) && r() < 0.6 ? prev : pickWeighted(r, stripT); // filing cabinets come in runs, nothing else repeats
        if (key === prev && !/^cabinet/.test(key)) key = pickWeighted(r, stripT);
        const d = IMG[key] && IMG[key].d; if (!d) { t += 1; continue; }
        prev = key;
        const flip = wall === 'b', fw = flip ? d.fh : d.fw, fh = flip ? d.fw : d.fh;
        const x = wall === 'a' ? t : 0.06, y = wall === 'a' ? 0.06 : t;
        if (!W.obstacles.concat(W.reserved || []).some((o) => x < o.x + o.w + 0.3 && x + fw > o.x - 0.3 && y < o.y + o.h + 0.3 && y + fh > o.y - 0.3)) list.push({ key, flip, x: x + fw, y: y + fh, z: W.elevAt(x + fw / 2, y + fh / 2) });
        t += (wall === 'a' ? fw : fh) + 0.06 + (r() < 0.2 ? 0.6 + r() * 1.0 : r() * 0.25);
      }
    }
    list.sort((p, q) => p.x + p.y - q.x - q.y);
    for (const it of list) { g.save(); A.glow(g, ...P(it.x - 0.35, it.y - 0.35, it.z), 26, 12, '#000000', 0.25); g.restore(); drawSprite(g, it.key, it.flip, it.x, it.y, it.z); }
    ZB = 0;
    return { c, ox: minX, oy: minY, lamps: [] };
  };

  // ── front cut-away walls ─────────────────────────────────────────────────
  const FH = 34;
  D.frontItems = function (W) {
    if (W.def && W.def.set && SET[W.def.set]) return [{ set: SET[W.def.set] }];
    const out = [];
    for (let t = 0; t < W.h; t++) out.push({ d: W.w - 0.15 + t + 0.5, side: 'x', t0: t, t1: Math.min(W.h, t + 1) });
    for (let t = 0; t < W.w; t++) out.push({ d: W.h - 0.15 + t + 0.5, side: 'y', t0: t, t1: Math.min(W.w, t + 1) });
    return out;
  };
  D.drawFront = function (g, W, it) {
    if (it.set) { const S = it.set, f = S.a.front; if (S.front && f) g.drawImage(S.front, f.x - S.a.origin[0], f.y - S.a.origin[1]); return; }
    const pal = W.palette, X = W.w, Y = W.h, T = 0.3; ZB = 0;
    if (it.side === 'x') {
      fillPoly(g, quadX(X, it.t0, it.t1, 0, FH), pal.wallB || dark(pal.wall, 0.1), 0); fillPoly(g, quadX(X, it.t0, it.t1, 0, 7), pal.base || '#2f343c', 0);
      fillPoly(g, [P(X - T, it.t0, FH), P(X, it.t0, FH), P(X, it.t1, FH), P(X - T, it.t1, FH)], '#4a505a', 0);
      g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(...P(X, it.t0, FH)); g.lineTo(...P(X, it.t1, FH)); g.moveTo(...P(X - T, it.t0, FH)); g.lineTo(...P(X - T, it.t1, FH)); g.stroke();
    } else {
      fillPoly(g, quadY(Y, it.t0, it.t1, 0, FH), pal.wall, 0); fillPoly(g, quadY(Y, it.t0, it.t1, 0, 7), pal.base || '#2f343c', 0);
      fillPoly(g, [P(it.t0, Y - T, FH), P(it.t1, Y - T, FH), P(it.t1, Y, FH), P(it.t0, Y, FH)], '#4a505a', 0);
      g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.moveTo(...P(it.t0, Y, FH)); g.lineTo(...P(it.t1, Y, FH)); g.moveTo(...P(it.t0, Y - T, FH)); g.lineTo(...P(it.t1, Y - T, FH)); g.stroke();
      if (it.t1 >= X) { g.beginPath(); g.moveTo(...P(X, Y, 0)); g.lineTo(...P(X, Y, FH)); g.stroke(); }
    }
  };

  // ── per-frame obstacles ──────────────────────────────────────────────────
  // long fixtures are drawn in slices so actors depth-sort correctly against them
  const SEG = { partition: 1, glasswall: 1, railing: 1, counter: 1, table: 1, stanchions: 1, wall: 1 };
  D.segments = (o) => (SEG[o.kind] ? Math.max(1, Math.round(Math.max(o.w, o.h) / 1.2)) : 1);

  // rack of servers (vector, the sheet has none)
  function rack(g, x, y, w, h, z, r) {
    box(g, x, y, w, h, z, '#2b3138', { top: '#3c444c' });
    for (let i = 0; i < 8; i++) { fillPoly(g, quadY(y + h, x + w * 0.08, x + w * 0.92, 6 + i * 7.6, 11 + i * 7.6), '#1a1f24', 0); fillPoly(g, quadY(y + h, x + w * 0.12, x + w * 0.2, 7.5 + i * 7.6, 9.5 + i * 7.6), r() > 0.3 ? '#4ad68a' : '#ffb347', 0); }
  }
  function beacon(g, o, tNow) { // readable "this is volatile" marker above breakable hazard props
    const col = { toner: '#c9ccd2', shock: '#7fe8ff', puddle: '#8fc4d8', fire: '#ff8a3d' }[o.fx], c = P(o.x + o.w / 2, o.y + o.h / 2, (o.spr && IMG[o.spr] ? IMG[o.spr].d.h * 0.85 : o.z) + 10 + Math.sin(tNow * 3 + o.x) * 2.5);
    g.save(); g.translate(c[0], c[1]); g.fillStyle = INK; g.beginPath(); g.moveTo(0, -7); g.lineTo(6, 0); g.lineTo(0, 7); g.lineTo(-6, 0); g.closePath(); g.fill();
    g.fillStyle = col; g.beginPath(); g.moveTo(0, -4.5); g.lineTo(3.8, 0); g.lineTo(0, 4.5); g.lineTo(-3.8, 0); g.closePath(); g.fill(); g.restore();
  }
  function glassPanel(g, pts, a) { fillPoly(g, pts, 'rgba(176,214,236,' + (a || 0.32) + ')', 0); }

  D.drawObstacle = function (g, o, pal, s0, s1) {
    ZB = o.zb || 0; s0 = s0 || 0; s1 = s1 === undefined ? 1 : s1;
    const tNow = (DD.game && DD.game.time) || 0, hitK = o.brk ? Math.max(0, 1 - (tNow - o.hitT) / 0.14) : 0;
    const along = o.w >= o.h, x = along ? o.x + o.w * s0 : o.x, y = along ? o.y : o.y + o.h * s0, w = along ? o.w * (s1 - s0) : o.w, h = along ? o.h : o.h * (s1 - s0), z = o.z;
    const first = s0 <= 0.001, last = s1 >= 0.999;
    if (hitK > 0) { g.save(); g.translate((Math.random() - 0.5) * 4 * hitK, (Math.random() - 0.5) * 2 * hitK); }
    switch (o.kind) {
      case 'block': break; // invisible collision (the plate already shows the wall or the edge of the floor)
      case 'ia': { // a sheet-16 interactive over the plate, anchored at its footprint's front corner (bottom centre of the art)
        const im = IA[o.art], d = DD.iaArt && DD.iaArt[o.art]; if (!im) break;
        const k = o.k || 1, p = P(o.x + o.w, o.y + o.h, 0);
        if (hitK > 0) { g.save(); g.filter = 'brightness(' + (1 + hitK * 0.8).toFixed(2) + ')'; }
        g.drawImage(im, Math.round(p[0] - d.ax * k), Math.round(p[1] - d.ay * k), Math.round(d.w * k), Math.round(d.h * k));
        if (hitK > 0) g.restore();
        if (o.spark) { // live: it crackles
          const on = Math.sin(tNow * 23 + o.v * 9) > 0.55, c = P(o.x + o.w / 2, o.y + o.h / 2, d.h * k * 0.55);
          A.glow(g, c[0], c[1], 22, 18, '#9fdcff', on ? 0.55 : 0.18);
          if (on) { g.strokeStyle = '#e8f8ff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(c[0] - 6, c[1] - 8); g.lineTo(c[0] + 2, c[1] - 1); g.lineTo(c[0] - 3, c[1] + 2); g.lineTo(c[0] + 6, c[1] + 9); g.stroke(); }
        }
        break;
      }
      case 'plate': { // a cut-out from a set piece's plate, drawn where it was painted
        const S = SET[o.set], im = S && S.spr[o.id], a = S && S.a.sprites[o.id];
        if (o.gate) { // turnstile flaps: shut, they block the lane; open, the plate (gates-open background) shows through
          if (!o.open && im) g.drawImage(im, a.x - S.a.origin[0], a.y - S.a.origin[1]);
          const c = P(o.x + o.w / 2, o.y + o.h / 2, 46); g.fillStyle = INK; g.fillRect(Math.round(c[0]) - 3, Math.round(c[1]) - 3, 6, 6);
          g.fillStyle = o.open ? '#4ad68a' : '#e0443a'; g.fillRect(Math.round(c[0]) - 2, Math.round(c[1]) - 2, 4, 4);
          break;
        }
        if (im) {
          if (hitK > 0) { g.save(); g.filter = 'brightness(' + (1 + hitK * 0.8).toFixed(2) + ')'; }
          if (o.glass) { g.save(); g.globalAlpha = 0.5; } // a glass partition: whoever is behind it shows through
          g.drawImage(im, a.x - S.a.origin[0], a.y - S.a.origin[1]);
          if (o.glass) g.restore();
          if (hitK > 0) g.restore();
        }
        if (o.drink && !o.drunk) { const pl = DD.player; if (pl && !pl.dead && !fPrompted(pl) && Math.hypot(pl.x - (o.x + o.w / 2), pl.y - (o.y + o.h / 2)) < 1.5) { const t2 = P(o.x + o.w / 2, o.y + o.h / 2, 90), full = pl.hp >= pl.maxHp, msg = full ? 'NOT THIRSTY' : '[F] DRINK +' + (1 + (pl.stats.coffeeBonus || 0)) + ' HP'; g.font = '15px "Jersey 10", Impact, sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#0b0e14'; g.strokeText(msg, t2[0], t2[1]); g.fillStyle = full ? '#aab' : '#cfeaff'; g.fillText(msg, t2[0], t2[1]); } }
        break;
      }
      case 'sprite': {
        drawSprite(g, o.spr, o.flip, o.x + o.w, o.y + o.h, 0, hitK * 0.8);
        if (o.brk && o.hp < o.maxHp && o.hp > 0) { const k = 1 - o.hp / o.maxHp, c = P(o.x + o.w / 2, o.y + o.h / 2, 0); g.save(); g.globalAlpha = 0.5 * k; A.glow(g, c[0], c[1] - 12, 18, 12, '#000000', 0.6); g.restore(); }
        if (o.fx) beacon(g, o, tNow);
        if (o.jammed) { // jammed Xerox: blinking red error light and paper spewing out of the tray
          const c = P(o.x + o.w * 0.5, o.y + o.h * 0.5, (IMG[o.spr] ? IMG[o.spr].d.h * 0.62 : 40)), on = Math.sin(tNow * 9) > 0;
          g.fillStyle = INK; g.fillRect(c[0] - 4, c[1] - 4, 8, 8); g.fillStyle = on ? '#ff3a2a' : '#6a1a14'; g.fillRect(c[0] - 3, c[1] - 3, 6, 6);
          for (let i = 0; i < 3; i++) { const ph = (tNow * 0.9 + i / 3 + o.v) % 1, px = c[0] + 10 + ph * 16, py = c[1] + 2 + ph * ph * 22; g.save(); g.translate(px, py); g.rotate(ph * 4 + i); g.fillStyle = INK; g.fillRect(-4, -3, 8, 6); g.fillStyle = '#f4f1e6'; g.fillRect(-3, -2, 6, 4); g.restore(); }
          const t2 = P(o.x + o.w / 2, o.y + o.h / 2, (IMG[o.spr] ? IMG[o.spr].d.h : 60) + 16 + Math.sin(tNow * 3) * 2);
          g.font = '14px "Jersey 10", Impact, sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = INK; g.strokeText('PAPER JAM', t2[0], t2[1]); g.fillStyle = '#ffd35a'; g.fillText('PAPER JAM', t2[0], t2[1]);
        }
        if (/cooler/.test(o.spr) && !/wreck/.test(o.spr) && !o.drunk) /* wcooler props too: F already worked on them */ { const pl = DD.player; if (pl && !pl.dead && !fPrompted(pl) && Math.hypot(pl.x - (o.x + o.w / 2), pl.y - (o.y + o.h / 2)) < 1.5) { const t2 = P(o.x + o.w / 2, o.y + o.h / 2, 84), full = pl.hp >= pl.maxHp, msg = full ? 'NOT THIRSTY' : '[F] DRINK +' + (1 + (pl.stats.coffeeBonus || 0)) + ' HP'; g.font = '15px "Jersey 10", Impact, sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#0b0e14'; g.strokeText(msg, t2[0], t2[1]); g.fillStyle = full ? '#aab' : '#cfeaff'; g.fillText(msg, t2[0], t2[1]); } }
        break;
      }
      case 'array': { // broadcasting array: equipment cabinet, mast, two PA horns, a red beacon; rings when it is about to pulse
        const cx = o.x + o.w / 2, cy = o.y + o.h / 2, zt = z || 96, warn = o.pulseT < 1.3;
        box(g, o.x + 0.05, o.y + 0.05, o.w - 0.1, o.h - 0.1, 26, '#8d969e', { top: '#5a636b' });
        fillPoly(g, quadY(o.y + o.h - 0.05, o.x + 0.2, o.x + o.w - 0.2, 9, 21), '#102418', 1); fillPoly(g, quadY(o.y + o.h - 0.05, o.x + 0.26, o.x + 0.5, 12, 18), '#38a850', 0);
        const b0 = P(cx, cy, 26), b1 = P(cx, cy, zt); g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(...b0); g.lineTo(...b1); g.stroke(); g.strokeStyle = '#b8c0c8'; g.lineWidth = 3; g.stroke();
        for (let k = 0; k < 3; k++) { const q = P(cx, cy, 34 + k * 18); g.strokeStyle = '#6a727a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(q[0] - 6, q[1] + 4); g.lineTo(q[0] + 6, q[1] - 4); g.stroke(); }
        const horn = (dx, dy, zz) => { const a = P(cx, cy, zz), e = P(cx + dx, cy + dy, zz + 2); g.fillStyle = INK; g.beginPath(); g.moveTo(a[0], a[1] - 3); g.lineTo(e[0], e[1] - 8); g.lineTo(e[0], e[1] + 6); g.lineTo(a[0], a[1] + 3); g.closePath(); g.fill(); g.fillStyle = '#d8dde0'; g.beginPath(); g.moveTo(a[0], a[1] - 2); g.lineTo(e[0] - 1, e[1] - 6); g.lineTo(e[0] - 1, e[1] + 4); g.lineTo(a[0], a[1] + 2); g.closePath(); g.fill(); g.fillStyle = '#3a404a'; g.fillRect(e[0] - 2, e[1] - 6, 3, 10); };
        horn(0.7, 0, zt - 16); horn(0, 0.7, zt - 16);
        const on = warn ? Math.sin(tNow * 22) > 0 : Math.sin(tNow * 4) > 0.4, tp = P(cx, cy, zt + 4);
        g.fillStyle = INK; g.fillRect(tp[0] - 4, tp[1] - 5, 8, 7); g.fillStyle = on ? '#ff3a2a' : '#6a1a14'; g.fillRect(tp[0] - 3, tp[1] - 4, 6, 5);
        if (warn) { g.strokeStyle = 'rgba(201,162,255,0.8)'; g.lineWidth = 2; for (let k = 0; k < 3; k++) { const rr = 10 + k * 9 + ((tNow * 40) % 9); g.beginPath(); g.ellipse(b1[0], b1[1] + 14, rr, rr * 0.5, 0, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); } }
        if (o.hp < o.maxHp) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(b0[0] - 10, b0[1] - 22, 20 * (1 - o.hp / o.maxHp), 3); }
        const t2 = P(cx, cy, zt + 22 + Math.sin(tNow * 3) * 2); g.font = '14px "Jersey 10", Impact, sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = INK; g.strokeText('ON AIR', t2[0], t2[1]); g.fillStyle = '#ff6a5a'; g.fillText('ON AIR', t2[0], t2[1]);
        break;
      }
      case 'partition': { // teal fabric cubicle panel with a cream frame
        const zt = z || 40, fab = pal.partition || '#5f8a8c';
        fillPoly(g, quadX(x + w, y, y + h, 0, zt), dark(fab, 0.2), 0); fillPoly(g, quadY(y + h, x, x + w, 0, zt), fab, 0);
        for (let k = 0; k < 3; k++) { const zz = 6 + k * 11; fillPoly(g, along ? quadY(y + h, x, x + w, zz, zz + 1) : quadX(x + w, y, y + h, zz, zz + 1), 'rgba(255,255,255,0.07)', 0); }
        fillPoly(g, [P(x, y, zt), P(x + w, y, zt), P(x + w, y + h, zt), P(x, y + h, zt)], '#e2dac4', 0);
        fillPoly(g, along ? quadY(y + h, x, x + w, zt - 3, zt) : quadX(x + w, y, y + h, zt - 3, zt), '#cfc6ae', 0);
        g.strokeStyle = INK; g.lineWidth = 1.4; g.beginPath();
        if (along) { g.moveTo(...P(x, y + h, zt)); g.lineTo(...P(x + w, y + h, zt)); g.moveTo(...P(x, y + h, 0)); g.lineTo(...P(x + w, y + h, 0)); }
        else { g.moveTo(...P(x + w, y, zt)); g.lineTo(...P(x + w, y + h, zt)); g.moveTo(...P(x + w, y, 0)); g.lineTo(...P(x + w, y + h, 0)); }
        if (last) { g.moveTo(...P(x + w, y + h, 0)); g.lineTo(...P(x + w, y + h, zt)); }
        g.stroke();
        if (o.deco && last) { const c2 = P(x + w * 0.5, y + h * 0.5, zt - 14); g.fillStyle = INK; g.fillRect(c2[0] - 5, c2[1] - 6, 10, 9); g.fillStyle = '#f2e07a'; g.fillRect(c2[0] - 4, c2[1] - 5, 8, 7); }
        break;
      }
      case 'glasswall': case 'railing': {
        const rail = o.kind === 'railing', zt = rail ? 30 : z || 76, post = rail ? '#8a5a34' : '#4a525c';
        glassPanel(g, quadX(x + w, y, y + h, 2, zt), rail ? 0.28 : 0.3); glassPanel(g, quadY(y + h, x, x + w, 2, zt), rail ? 0.24 : 0.26);
        fillPoly(g, [P(x, y, zt), P(x + w, y, zt), P(x + w, y + h, zt), P(x, y + h, zt)], post, 0);
        g.strokeStyle = post; g.lineWidth = rail ? 3 : 2.4; g.beginPath();
        if (along) { g.moveTo(...P(x, y + h, zt)); g.lineTo(...P(x + w, y + h, zt)); g.moveTo(...P(x, y + h, 1)); g.lineTo(...P(x + w, y + h, 1)); }
        else { g.moveTo(...P(x + w, y, zt)); g.lineTo(...P(x + w, y + h, zt)); g.moveTo(...P(x + w, y, 1)); g.lineTo(...P(x + w, y + h, 1)); }
        g.stroke();
        g.lineWidth = 2; g.strokeStyle = post; g.beginPath(); // posts
        const L = along ? w : h, n = Math.max(1, Math.round(L / 1.2));
        for (let i = first ? 0 : 1; i <= n; i++) { const u = i / n, p0 = along ? P(x + w * u, y + h, 0) : P(x + w, y + h * u, 0), p1 = along ? P(x + w * u, y + h, zt) : P(x + w, y + h * u, zt); g.moveTo(...p0); g.lineTo(...p1); }
        g.stroke();
        g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#ffffff'; g.lineWidth = 1.2; g.beginPath(); // sheen
        const a0 = along ? P(x + w * 0.3, y + h, zt - 6) : P(x + w, y + h * 0.3, zt - 6), a1 = along ? P(x + w * 0.15, y + h, 8) : P(x + w, y + h * 0.15, 8); g.moveTo(...a0); g.lineTo(...a1); g.stroke(); g.restore();
        if (o.brk && o.hp < o.maxHp) { g.strokeStyle = 'rgba(235,248,255,0.9)'; g.lineWidth = 1.2; const rc = rng32(Math.floor(x * 97 + y * 31)); for (let c2 = 0; c2 < Math.ceil((1 - o.hp / o.maxHp) * 4); c2++) { let u = 0.2 + rc() * 0.6, zz = 20 + rc() * 30; g.beginPath(); const pt = (uu, z2) => along ? P(x + uu * w, y + h, z2) : P(x + w, y + uu * h, z2); g.moveTo(...pt(u, zz)); for (let k = 0; k < 3; k++) { u = DD.clamp(u + (rc() - 0.5) * 0.3, 0, 1); zz = DD.clamp(zz + (rc() - 0.5) * 26, 4, zt - 4); g.lineTo(...pt(u, zz)); } g.stroke(); } }
        break;
      }
      case 'wall': { // interior drywall: cream faces, rubber baseboard, dark cap; glazed walls carry a glass band on top
        const zt = z || 62, gz = o.glazed || 0, top = Math.max(zt, gz), pl = DD.player;
        let fade = false;
        if (pl && !pl.dead && pl.x + pl.y < x + w / 2 + y + h / 2) { // see-through when the player stands behind it
          const a = P(x, y + h, 0), b = P(x + w, y + h, 0), c = P(x + w, y, 0), q = P(pl.x, pl.y, 30 + (DD.world.tiers.length ? DD.world.elevAt(pl.x, pl.y) : 0));
          const xl = Math.min(a[0], b[0], c[0]) - 14, xr = Math.max(a[0], b[0], c[0]) + 14, yb = Math.max(a[1], b[1], c[1]) + 4, yt = Math.min(a[1], b[1], c[1]) - top - 10;
          fade = q[0] > xl && q[0] < xr && q[1] > yt && q[1] < yb;
        }
        if (fade) { g.save(); g.globalAlpha = 0.42; }
        fillPoly(g, quadX(x + w, y, y + h, 0, zt), pal.wallB || dark(pal.wall, 0.1), 0); fillPoly(g, quadY(y + h, x, x + w, 0, zt), pal.wall, 0);
        fillPoly(g, quadX(x + w, y, y + h, 0, 6), pal.base || '#2f343c', 0); fillPoly(g, quadY(y + h, x, x + w, 0, 6), pal.base || '#2f343c', 0);
        if (pal.wainscot) { fillPoly(g, quadX(x + w, y, y + h, 6, Math.min(zt, 30)), dark(pal.wainscot, 0.12), 0); fillPoly(g, quadY(y + h, x, x + w, 6, Math.min(zt, 30)), pal.wainscot, 0); }
        if (gz > zt) {
          glassPanel(g, quadX(x + w, y, y + h, zt, gz), 0.3); glassPanel(g, quadY(y + h, x, x + w, zt, gz), 0.26);
          g.strokeStyle = '#5a626c'; g.lineWidth = 2; g.beginPath();
          const L = along ? w : h, n = Math.max(1, Math.round(L / 1.2));
          for (let i = first ? 0 : 1; i <= n; i++) { const u = i / n, p0 = along ? P(x + w * u, y + h, zt) : P(x + w, y + h * u, zt), p1 = along ? P(x + w * u, y + h, gz) : P(x + w, y + h * u, gz); g.moveTo(...p0); g.lineTo(...p1); }
          g.stroke();
          g.save(); g.globalAlpha = 0.5; g.strokeStyle = '#ffffff'; g.lineWidth = 1.2; g.beginPath(); const s0p = along ? P(x + w * 0.35, y + h, gz - 5) : P(x + w, y + h * 0.35, gz - 5), s1p = along ? P(x + w * 0.2, y + h, zt + 4) : P(x + w, y + h * 0.2, zt + 4); g.moveTo(...s0p); g.lineTo(...s1p); g.stroke(); g.restore();
          fillPoly(g, [P(x, y, gz), P(x + w, y, gz), P(x + w, y + h, gz), P(x, y + h, gz)], '#5a626c', 0);
        }
        fillPoly(g, [P(x, y, zt), P(x + w, y, zt), P(x + w, y + h, zt), P(x, y + h, zt)], gz > zt ? '#e8dfc8' : '#4a505a', 0);
        g.strokeStyle = INK; g.lineWidth = 1.6; g.lineJoin = 'round'; g.beginPath();
        if (along) { g.moveTo(...P(x, y + h, zt)); g.lineTo(...P(x + w, y + h, zt)); g.moveTo(...P(x, y + h, 0)); g.lineTo(...P(x + w, y + h, 0)); if (gz > zt) { g.moveTo(...P(x, y + h, gz)); g.lineTo(...P(x + w, y + h, gz)); } }
        else { g.moveTo(...P(x + w, y, zt)); g.lineTo(...P(x + w, y + h, zt)); g.moveTo(...P(x + w, y, 0)); g.lineTo(...P(x + w, y + h, 0)); if (gz > zt) { g.moveTo(...P(x + w, y, gz)); g.lineTo(...P(x + w, y + h, gz)); } }
        if (last) { g.moveTo(...P(x + w, y + h, 0)); g.lineTo(...P(x + w, y + h, top)); }
        if (first) { const e0 = along ? P(x, y + h, 0) : P(x + w, y, 0), e1 = along ? P(x, y + h, top) : P(x + w, y, top); g.moveTo(...e0); g.lineTo(...e1); }
        g.stroke();
        if (!gz && o.v > 0.5 && last && (along ? w : h) > 0.8) { const c2 = along ? P(x + w * 0.5, y + h, zt * 0.62) : P(x + w, y + h * 0.5, zt * 0.62); g.fillStyle = INK; g.fillRect(c2[0] - 7, c2[1] - 8, 14, 11); g.fillStyle = o.v > 0.75 ? '#f4f1e6' : '#cfe3ef'; g.fillRect(c2[0] - 6, c2[1] - 7, 12, 9); g.fillStyle = 'rgba(40,40,60,0.4)'; g.fillRect(c2[0] - 4, c2[1] - 4, 8, 1); g.fillRect(c2[0] - 4, c2[1] - 2, 6, 1); }
        if (fade) g.restore();
        break;
      }
      case 'counter': { // reception desk: wood front, cream top, CRTs
        const zt = z || 34, wood = pal.wood || '#8a5a34';
        fillPoly(g, quadX(x + w, y, y + h, 0, zt), dark(wood, 0.18), 1.4); fillPoly(g, quadY(y + h, x, x + w, 0, zt), wood, 1.4);
        const L = along ? w : h; for (let i = 0; i < Math.round(L * 1.3); i++) { const u0 = (i + 0.15) / Math.round(L * 1.3), u1 = (i + 0.85) / Math.round(L * 1.3); fillPoly(g, along ? quadY(y + h, x + w * u0, x + w * u1, 6, zt - 8) : quadX(x + w, y + h * u0, y + h * u1, 6, zt - 8), lite(wood, 0.08), 0); }
        fillPoly(g, [P(x - 0.05, y - 0.05, zt), P(x + w + 0.05, y - 0.05, zt), P(x + w + 0.05, y + h + 0.05, zt), P(x - 0.05, y + h + 0.05, zt)], '#efe6d2', 1.6);
        fillPoly(g, along ? quadY(y + h + 0.05, x - 0.05, x + w + 0.05, zt - 3, zt) : quadX(x + w + 0.05, y - 0.05, y + h + 0.05, zt - 3, zt), '#d8cdb4', 0);
        if (o.v > 0.2) { const mx = along ? x + w * 0.5 : x + w * 0.4, my = along ? y + h * 0.4 : y + h * 0.5; box(g, mx - 0.2, my - 0.2, 0.4, 0.4, zt + 16, '#d8d0bc', { z0: zt, lw: 1.2 }); fillPoly(g, along ? quadY(my + 0.2, mx - 0.14, mx + 0.14, zt + 4, zt + 13) : quadX(mx + 0.2, my - 0.14, my + 0.14, zt + 4, zt + 13), '#5fa8c0', 0); }
        break;
      }
      case 'turnstile': {
        // slim steel pedestal + a glass flap across the lane that retracts when the gate opens
        const open = o.open, lc = open ? '#4ad68a' : '#ff4a3d', pw = 0.26, fl = open ? 0.18 : 1;
        if (along) {
          glassPanel(g, quadY(y + h * 0.5, x + w * pw, x + w * pw + (w * (1 - pw)) * fl, 12, 30), 0.55);
          g.strokeStyle = '#e8f4fa'; g.lineWidth = 1; g.beginPath(); g.moveTo(...P(x + w * pw, y + h * 0.5, 30)); g.lineTo(...P(x + w * pw + w * (1 - pw) * fl, y + h * 0.5, 30)); g.stroke();
          box(g, x, y, w * pw, h, 34, '#9aa4ac', { top: '#3a404a' });
          fillPoly(g, quadX(x + w * pw, y + h * 0.3, y + h * 0.7, 26, 30), lc, 0.8);
        } else {
          glassPanel(g, quadX(x + w * 0.5, y + h * pw, y + h * pw + (h * (1 - pw)) * fl, 12, 30), 0.55);
          g.strokeStyle = '#e8f4fa'; g.lineWidth = 1; g.beginPath(); g.moveTo(...P(x + w * 0.5, y + h * pw, 30)); g.lineTo(...P(x + w * 0.5, y + h * pw + h * (1 - pw) * fl, 30)); g.stroke();
          box(g, x, y, w, h * pw, 34, '#9aa4ac', { top: '#3a404a' });
          fillPoly(g, quadY(y + h * pw, x + w * 0.3, x + w * 0.7, 26, 30), lc, 0.8);
        }
        break;
      }
      case 'xray': {
        box(g, x - 0.5 * (along ? 1 : 0), y - 0.5 * (along ? 0 : 1), along ? w + 1 : w, along ? h : h + 1, 14, '#4a525c', { top: '#2a2f36' }); // conveyor
        box(g, x + (along ? w * 0.2 : 0), y + (along ? 0 : h * 0.2), along ? w * 0.6 : w, along ? h : h * 0.6, 46, '#dfe3e6', { top: '#eef0f1' });
        fillPoly(g, along ? quadY(y + h, x + w * 0.32, x + w * 0.68, 14, 34) : quadX(x + w, y + h * 0.32, y + h * 0.68, 14, 34), '#1a1f24', 1);
        const lt = (Math.sin(tNow * 4) > 0) ? '#ff5a3a' : '#7a2a20'; fillPoly(g, along ? quadY(y + h, x + w * 0.4, x + w * 0.6, 38, 43) : quadX(x + w, y + h * 0.4, y + h * 0.6, 38, 43), lt, 0.8);
        break;
      }
      case 'stanchions': { // brass posts and red rope
        const L = along ? w : h, n = Math.max(1, Math.round(L / 1.3)), pts = [];
        for (let i = 0; i <= n; i++) { const u = i / n; pts.push(along ? [x + w * u, y + h / 2] : [x + w / 2, y + h * u]); }
        g.lineCap = 'round';
        for (let i = 0; i < pts.length - 1; i++) { const a = P(pts[i][0], pts[i][1], 22), b = P(pts[i + 1][0], pts[i + 1][1], 22), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 7]; g.strokeStyle = INK; g.lineWidth = 3.6; g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(...m, ...b); g.stroke(); g.strokeStyle = '#b52a2e'; g.lineWidth = 2; g.stroke(); }
        for (const [px, py] of pts) { const b = P(px, py, 0), t = P(px, py, 26); g.fillStyle = INK; g.beginPath(); g.ellipse(b[0], b[1], 5, 2.5, 0, 0, TAU); g.fill(); g.strokeStyle = INK; g.lineWidth = 3.4; g.beginPath(); g.moveTo(...b); g.lineTo(...t); g.stroke(); g.strokeStyle = '#d6b45a'; g.lineWidth = 1.8; g.stroke(); g.fillStyle = '#e6c870'; g.beginPath(); g.arc(t[0], t[1], 2.6, 0, TAU); g.fill(); }
        break;
      }
      case 'sofa': {
        const lea = pal.leather || '#8a4a2c', bk = along ? { x, y, w, h: h * 0.3 } : { x, y, w: w * 0.3, h };
        box(g, x, y, w, h, 13, lea, { top: lite(lea, 0.14) });
        box(g, bk.x, bk.y, bk.w, bk.h, 28, dark(lea, 0.05), { z0: 13 });
        const L = along ? w : h; for (let i = 1; i < Math.round(L / 0.7); i++) { const u = i / Math.round(L / 0.7); g.strokeStyle = dark(lea, 0.35); g.lineWidth = 1; g.beginPath(); g.moveTo(...(along ? P(x + w * u, y + h * 0.3, 13) : P(x + w * 0.3, y + h * u, 13))); g.lineTo(...(along ? P(x + w * u, y + h, 13) : P(x + w, y + h * u, 13))); g.stroke(); }
        break;
      }
      case 'ctable': {
        box(g, x, y, w, h, 15, pal.wood || '#8a5a34', { top: '#a7744a' });
        fillPoly(g, [P(x + w * 0.2, y + h * 0.3, 15.5), P(x + w * 0.5, y + h * 0.25, 15.5), P(x + w * 0.55, y + h * 0.6, 15.5), P(x + w * 0.25, y + h * 0.65, 15.5)], '#f2eee2', 1);
        break;
      }
      case 'table': { // boardroom table with chairs on both long sides
        const wood = pal.wood || '#6b3a24', zt = 26, L = along ? w : h, n = Math.max(1, Math.round(L / 1.1));
        const chairs = (side) => { for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, cx = along ? x + w * u : (side ? x + w + 0.55 : x - 0.25), cy = along ? (side ? y + h + 0.55 : y - 0.25) : y + h * u; drawSprite(g, side ? 'chair_c' : 'chair_a', !along, cx + 0.2, cy + 0.2, 0); } };
        chairs(0);
        box(g, x, y, w, h, zt, wood, { top: lite(wood, 0.22) });
        fillPoly(g, [P(x + (along ? 0 : w * 0.1), y + (along ? h * 0.1 : 0), zt + 0.5), P(x + (along ? w : w * 0.3), y + (along ? h * 0.1 : 0), zt + 0.5), P(x + (along ? w : w * 0.3), y + (along ? h * 0.3 : h), zt + 0.5), P(x + (along ? 0 : w * 0.1), y + (along ? h * 0.3 : h), zt + 0.5)], 'rgba(255,240,210,0.18)', 0); // gloss
        for (let i = 0; i < n; i++) if (((i * 7 + Math.floor(o.v * 10)) % 3) !== 0) { const u = (i + 0.5) / n, px = along ? x + w * u : x + w * 0.5, py = along ? y + h * 0.5 : y + h * u; fillPoly(g, [P(px - 0.18, py - 0.14, zt + 0.6), P(px + 0.18, py - 0.14, zt + 0.6), P(px + 0.18, py + 0.14, zt + 0.6), P(px - 0.18, py + 0.14, zt + 0.6)], '#f4f1e6', 1); }
        chairs(1);
        break;
      }
      case 'pod': { // round glass phone booth with a desk and a glowing CRT inside
        const cx = o.x + o.w / 2, cy = o.y + o.h / 2, rr = Math.min(o.w, o.h) / 2, zt = z || 62, c0 = P(cx, cy, 0), c1 = P(cx, cy, zt), RX = rr * 45.25, RY = RX * 0.5;
        g.fillStyle = '#4a525c'; g.beginPath(); g.ellipse(c0[0], c0[1], RX + 2, RY + 1, 0, 0, TAU); g.fill();
        g.fillStyle = 'rgba(176,214,236,0.18)'; g.beginPath(); g.ellipse(c0[0], c0[1], RX, RY, 0, 0, TAU); g.fill();
        box(g, cx - 0.45, cy - 0.3, 0.9, 0.6, 22, '#b98a5a', { top: '#d4a874' });
        box(g, cx - 0.2, cy - 0.25, 0.36, 0.3, 36, '#d8d0bc', { z0: 22, lw: 1 }); fillPoly(g, quadY(cy + 0.05, cx - 0.14, cx + 0.12, 25, 34), '#5fe08a', 0);
        g.fillStyle = 'rgba(176,214,236,0.3)'; g.beginPath(); g.ellipse(c0[0], c0[1], RX, RY, 0, 0, Math.PI); g.lineTo(c1[0] - RX, c1[1]); g.ellipse(c1[0], c1[1], RX, RY, 0, Math.PI, 0, true); g.closePath(); g.fill();
        g.strokeStyle = '#4a525c'; g.lineWidth = 2.4; g.beginPath(); g.ellipse(c1[0], c1[1], RX, RY, 0, 0, TAU); g.stroke();
        g.beginPath(); g.moveTo(c0[0] - RX, c0[1]); g.lineTo(c1[0] - RX, c1[1]); g.moveTo(c0[0] + RX, c0[1]); g.lineTo(c1[0] + RX, c1[1]); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(c0[0] - RX * 0.55, c0[1] + RY * 0.8); g.lineTo(c1[0] - RX * 0.55, c1[1] + RY * 0.8); g.stroke();
        if (o.hp < o.maxHp) { g.strokeStyle = 'rgba(235,248,255,0.9)'; g.lineWidth = 1.2; const rc = rng32(Math.floor(cx * 97 + cy * 31)); for (let k = 0; k < Math.ceil((1 - o.hp / o.maxHp) * 6); k++) { let px = c0[0] + (rc() - 0.5) * RX * 1.4, py = c0[1] - 10 - rc() * (zt - 20); g.beginPath(); g.moveTo(px, py); for (let q = 0; q < 3; q++) { px += (rc() - 0.5) * 14; py += (rc() - 0.5) * 14; g.lineTo(px, py); } g.stroke(); } }
        break;
      }
      case 'pillar': {
        const col = pal.wall;
        box(g, x, y, w, h, z || 92, col, { left: dark(col, 0.12), right: dark(col, 0.04), top: '#3a404a' });
        fillPoly(g, quadX(x + w, y, y + h, 0, 7), pal.base || '#2f343c', 0); fillPoly(g, quadY(y + h, x, x + w, 0, 7), pal.base || '#2f343c', 0);
        break;
      }
      case 'server': rack(g, x, y, w, h, z || 70, rng32(Math.floor(x * 131 + y * 71))); if (o.fx) beacon(g, o, tNow); break;
      case 'coffee': {
        const brew = Math.max(0, 1 - (tNow - (o.brewT || -9)) / 1.4);
        box(g, x - 0.05, y - 0.05, w + 0.1, h + 0.1, 30, pal.wood || '#8a5a34', { top: '#efe6d2' }); // little counter
        drawSprite(g, 'coffeemaker', false, x + w * 0.7, y + h * 0.75, 30, 0, 1.15); // ~2 px art pixels like the office sheet
        const on = o.charges > 0, c = P(x + w / 2, y + h / 2, 30);
        g.save(); g.translate(c[0], c[1]);
        if (brew > 0 || on) { g.globalAlpha = 0.5; for (let i = 0; i < 3; i++) { const ph = (tNow * 0.8 + i / 3) % 1; g.fillStyle = '#f4f6f8'; g.beginPath(); g.arc(Math.sin(tNow * 2 + i * 2) * 4, -40 - ph * 22, 2.5 + ph * 3.5, 0, TAU); g.fill(); } g.globalAlpha = 1; }
        // charges live in the prompt (a pip strip under the machine read as a broken health bar); steam = still has beans
        const pl = DD.player; if (pl && Math.hypot(pl.x - (x + w / 2), pl.y - (y + h / 2)) < 2.1 && !pl.dead && !fPrompted(pl) && !coolerInReach(pl)) {
          g.font = '17px "Jersey 10", Impact, sans-serif'; g.textAlign = 'center'; g.strokeStyle = '#0b0e14'; g.lineWidth = 4;
          const msg = o.charges <= 0 ? 'OUT OF BEANS' : pl.hp >= pl.maxHp ? 'FULLY CAFFEINATED' : '[F] BREW +3 HP  (' + o.charges + ' LEFT)'; g.strokeText(msg, 0, -66); g.fillStyle = '#ffe9b0'; g.fillText(msg, 0, -66);
        }
        g.restore();
        break;
      }
      default: box(g, x, y, w, h, z || 30, '#9aa3ab');
    }
    if (hitK > 0) g.restore();
    ZB = 0;
  };
})();
