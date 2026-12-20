/* render.js — frame composition. Reads game state, never changes it.
 *   art.js   = characters (ink + cel shading)      decor.js = baked environment + obstacles
 *   this file = layering, telegraphs, projectiles, slash arcs, particles, additive glow, decals, screen overlays.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const iso = DD.iso, A = DD.art;
  const R = (DD.render = { dt: 1 / 60 });
  const TAU = Math.PI * 2, sx = iso.sx, sy = iso.sy;
  const EX = 45.25; // world radius -> screen horizontal radius (sqrt(2) * 32)
  const INK = A.INK;

  let vigR = null, cv, ctx, dpr = 1, vw = 1, vh = 1, ground = null, dcv = null, dctx = null, front = null, vig = null, lastT = 0;

  R.init = function (canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    R.resize();
    window.addEventListener('resize', R.resize);
  };
  R.resize = function () {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    vw = cv.clientWidth || window.innerWidth; vh = cv.clientHeight || window.innerHeight;
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    iso.vw = vw; iso.vh = vh;
    const W = DD.world, S = W && W.def && W.def.set && DD.decor && DD.decor.set(W.def.set);
    if (S) { iso.zoom = Math.max(vw / S.a.w, vh / S.a.h); vig = null; return; } // set piece: the painted plate fills the screen, framed like the painting
    const raw = Math.min(vw / 1300, vh / 720) * 1.3, pick = DD.settings && DD.settings.scale; // Employee Handbook: pixel scale (auto = close camera like the reference shots)
    iso.zoom = pick && pick !== 'auto' ? +pick : Math.max(0.5, Math.min(2.5, Math.floor(raw * 4) / 4)); // snapped to quarter steps
    // art cohesion: on HiDPI screens snap to a whole number of device pixels per art pixel, so every sprite pixel is the
    // same size (a 1.25 zoom draws some art pixels 1 px wide and others 2, which makes clean pixel art look smeared)
    if ((!pick || pick === 'auto') && dpr >= 1.5) iso.zoom = Math.max(1, Math.round(raw * dpr)) / dpr;
    vig = null;
  };

  R.buildGround = function () {
    pickMood(DD.world.def.set ? 'set' : DD.world.def.id); amFor = null; cv.classList.toggle('setpiece', !!DD.world.def.set);
    ground = DD.decor.bake(DD.world, DD.world.def, DD.game.floorN || 1); R.resize(); // a set piece has its own zoom
    dcv = document.createElement('canvas'); dcv.width = ground.c.width; dcv.height = ground.c.height;
    dctx = dcv.getContext('2d'); dctx.translate(-ground.ox, -ground.oy);
    front = document.createElement('canvas'); front.width = ground.c.width; front.height = ground.c.height;
    const fg = front.getContext('2d'); fg.translate(-ground.ox, -ground.oy); for (const it of DD.decor.frontItems(DD.world)) DD.decor.drawFront(fg, DD.world, it);
  };

  // ── helpers ──────────────────────────────────────────────────────────────
  const P3 = (x, y, z) => [sx(x, y), sy(x, y) - (z || 0)];
  // Depth key (x+y) of a fixture, or of the slice [a, b] of a long one, for sorting against actors (keyed x+y at their
  // feet). Near the player the key is the slice's closest point to the player: anything north or west of the box then
  // sorts behind it and anything south or east in front, at the ends of long counters and thin partitions too. Further
  // away the slice centre is used, so enemies elsewhere keep a stable order. tools/qa/ysort.js audits this function.
  R.obstacleKey = function (o, a, b, px, py) {
    const along = o.w >= o.h, x0 = along ? o.x + o.w * a : o.x, x1 = along ? o.x + o.w * b : o.x + o.w, y0 = along ? o.y : o.y + o.h * a, y1 = along ? o.y + o.h : o.y + o.h * b;
    const ox = DD.clamp(px, o.x, o.x + o.w), oy = DD.clamp(py, o.y, o.y + o.h);
    if (Math.hypot(px - ox, py - oy) >= 2.5) return (x0 + x1) / 2 + (y0 + y1) / 2;
    const behind = py < o.y || px < o.x, front = py > o.y + o.h || px > o.x + o.w, pd = px + py;
    if (behind && !front) return Math.max(pd + 0.02, DD.clamp(px, x0, x1) + DD.clamp(py, y0, y1)); // every slice in front of the player
    if (front && !behind) return Math.min(pd - 0.02, DD.clamp(px, x0, x1) + DD.clamp(py, y0, y1)); // every slice behind
    return DD.clamp(px, x0, x1) + DD.clamp(py, y0, y1); // diagonal neighbours: closest point
  };
  // ── occluder fade ─────────────────────────────────────────────────────────
  // Anything drawn in front of the player that covers a good part of their sprite fades to OCC_ALPHA, so the player is
  // never lost behind cubicle partitions, glass walls or tall cabinets (tools/qa/layout.js measures how much floor that is).
  // A faded fixture is drawn to an offscreen layer first, so its own globalAlpha changes cannot undo the fade.
  const OCC_ALPHA = 0.3;
  const isoX = (x, y) => (x - y) * 32, isoY = (x, y) => (x + y) * 16;
  R.occludes = function (o, px, py) {
    if (o.broken || o.open || o.kind === 'rug' || o.kind === 'block') return false;
    if (!(px < o.x + o.w + 0.25 && py < o.y + o.h + 0.25) || px + py > o.x + o.w + o.y + o.h - 0.1) return false; // only things in front
    const S = o.spr && DD.propData && DD.propData[o.spr], hgt = S ? S.h - (S.fw + S.fh) * 16 : (o.z || 30);
    const L = isoX(o.x, o.y + o.h), Rr = isoX(o.x + o.w, o.y), top = isoY(o.x, o.y) - hgt - (o.zb || 0), bot = isoY(o.x + o.w, o.y + o.h);
    const cx = isoX(px, py), cy = isoY(px, py) - (W0().tiers.length ? W0().elevAt(px, py) : 0);
    const ox = Math.max(0, Math.min(cx + 11, Rr) - Math.max(cx - 11, L)) / 22, oy = Math.max(0, Math.min(cy - 8, bot) - Math.max(cy - 70, top)) / 62;
    return ox * oy > 0.3;
  };
  const W0 = () => DD.world;
  // the player and every living enemy count: a wall, partition or cabinet fades while anyone is hidden behind it
  function fadeStep(o, P, foes) { // the test; o.hide is then shared along a wall run and applied by fadeApply
    let hide = !P.dead && DD.game.state !== 'title' && R.occludes(o, P.x, P.y);
    if (!hide && DD.game.state !== 'title') for (const e of foes) if (R.occludes(o, e.x, e.y)) { hide = true; break; }
    o.hide = hide;
  }
  // A closed room's walls (NOC, QA lab, glass offices) are one thing: if one piece of the run hides somebody they all fade
  // together, so a room is either closed or cut open, never a patchwork of ghosted and solid wall pieces.
  let runs = null, runsFor = null;
  const isWall = (o) => !o.glass && !o.broken && o.kind === 'plate' && Math.min(o.w, o.h) <= 0.7 && Math.max(o.w, o.h) >= 2.5;
  function wallRuns(list) {
    if (runsFor === list && runs && runs.n === list.length) return runs.g;
    const walls = list.filter(isWall), g = [], seen = new Set();
    for (const a of walls) {
      if (seen.has(a)) continue; const run = [a]; seen.add(a);
      for (let i = 0; i < run.length; i++) for (const b of walls) if (!seen.has(b) && b.x < run[i].x + run[i].w + 0.4 && b.x + b.w > run[i].x - 0.4 && b.y < run[i].y + run[i].h + 0.4 && b.y + b.h > run[i].y - 0.4) { seen.add(b); run.push(b); }
      if (run.length > 1) g.push(run);
    }
    runs = { g, n: list.length }; runsFor = list; return g;
  }
  function fadeApply(o) {
    const want = o.hide ? OCC_ALPHA : 1;
    o.fadeK = o.fadeK === undefined ? want : o.fadeK + (want - o.fadeK) * 0.18;
    if (Math.abs(o.fadeK - want) < 0.01) o.fadeK = want;
  }
  let layer = null, lctx = null;
  function faded(o, f) {
    return () => {
      if (!(o.fadeK < 0.995)) return f();
      if (!layer || layer.width !== cv.width || layer.height !== cv.height) { layer = document.createElement('canvas'); layer.width = cv.width; layer.height = cv.height; lctx = layer.getContext('2d'); }
      lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, layer.width, layer.height); lctx.setTransform(ctx.getTransform()); lctx.imageSmoothingEnabled = false;
      const main = ctx; ctx = lctx; try { f(); } finally { ctx = main; }
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = o.fadeK; ctx.drawImage(layer, 0, 0); ctx.restore();
    };
  }
  // UI-sheet art (DD.uiArt) as images: weapon icons, hit FX, the cook
  const UIM = {};
  const uim = (k) => { let i = UIM[k]; if (!i) { i = UIM[k] = new Image(); i.src = (DD.uiArt && DD.uiArt[k]) || ''; } return i.complete && i.width ? i : null; };
  R.uim = uim;
  // world NPC art (Mailroom staff, Stevie) from the UI sheets: same cohesion pass as props and characters
  const UIC = {};
  R.uimc = (k) => { if (UIC[k]) return UIC[k]; const i = uim(k); if (!i) return null; try { return (UIC[k] = DD.crisp(i, { hard: true })); } catch (e) { return i; } };
  // a held weapon icon pre-shrunk to its in-hand size, so its pixels are as big as the character's (drawing the
  // full-size icon scaled down by 0.3 gave it three times finer pixels than everything around it)
  // UI-sheet art resampled to its on-screen device size (cached per scale); see the cook
  const DEV = {};
  function devArt(key, k) {
    const id = key + '@' + k.toFixed(3); if (DEV[id]) return DEV[id]; const im = uim(key); if (!im) return null;
    const w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k)), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); let src = im;
    if (k > 1) { // enlarging: whole-number nearest-neighbour first, then a smooth step down ("sharp bilinear"): crisp but even pixels
      const n = Math.ceil(k), u = document.createElement('canvas'); u.width = im.width * n; u.height = im.height * n;
      const ug = u.getContext('2d'); ug.imageSmoothingEnabled = false; ug.drawImage(im, 0, 0, u.width, u.height); src = u;
    }
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h); for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] >= 110 ? 255 : 0; g.putImageData(d, 0, 0);
    return (DEV[id] = c);
  }
  const HELD = {};
  function heldIcon(key, s) {
    const id = key + '@' + s; if (HELD[id]) return HELD[id]; const im = uim(key); if (!im) return null;
    const w = Math.max(1, Math.round(im.width * s)), h = Math.max(1, Math.round(im.height * s)), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h);
    try { return (HELD[id] = DD.crisp(c, { hard: true })); } catch (e) { return (HELD[id] = c); }
  }
  R.h = { P3: (x, y, z) => P3(x, y, z), groundCircle: (g, x, y, r) => groundCircle(g, x, y, r), INK, EX }; // for systems.js
  function blit(key, x, y, scale, rot, alpha, ax, ay) { // draw a UI-art image centred (or anchored at ax/ay 0..1) on a screen point
    const im = uim(key); if (!im) return;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (rot) ctx.rotate(rot); if (alpha !== undefined) ctx.globalAlpha = alpha;
    const w = im.width * (scale || 1), h = im.height * (scale || 1);
    ctx.drawImage(im, -w * (ax === undefined ? 0.5 : ax), -h * (ay === undefined ? 0.5 : ay), w, h); ctx.restore();
  }
  R.blit = (c, ...a) => { const o = ctx; ctx = c; blit(...a); ctx = o; };
  function poly(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); }
  function groundCircle(g, x, y, r) { g.beginPath(); g.ellipse(sx(x, y), sy(x, y), r * EX, r * EX * 0.5, 0, 0, TAU); }
  function sector(x, y, ang, range, arc, a0, a1, inner) {
    const pts = [], n = 14;
    for (let i = 0; i <= n; i++) { const a = ang - arc / 2 + arc * (a0 + (a1 - a0) * (i / n)); pts.push(P3(x + Math.cos(a) * range, y + Math.sin(a) * range)); }
    for (let i = n; i >= 0; i--) { const a = ang - arc / 2 + arc * (a0 + (a1 - a0) * (i / n)); pts.push(P3(x + Math.cos(a) * inner, y + Math.sin(a) * inner)); }
    return pts;
  }
  function rectPts(x, y, ang, len, w) {
    const c = Math.cos(ang), s = Math.sin(ang), px = -s * w / 2, py = c * w / 2;
    return [P3(x + px, y + py), P3(x + px + c * len, y + py + s * len), P3(x - px + c * len, y - py + s * len), P3(x - px, y - py)];
  }
  function shadow(r, a) { A.glow(ctx, 0, 0, r * EX * 1.1, r * EX * 0.55, '#000000', a === undefined ? 0.6 : a); }

  // ── decals painted onto a persistent canvas ──────────────────────────────
  function stamp(d) {
    const x = sx(d.x, d.y), y = sy(d.x, d.y), g = dctx, col = d.color || '#8a1f2a';
    g.save(); g.translate(x, y);
    if (d.kind === 'drop') {
      g.fillStyle = A.mix(col, '#000000', 0.25); g.globalAlpha = 0.85; g.beginPath(); g.ellipse(0, 0, 3.4 * d.size * 3 + 1, 1.8 * d.size * 3 + 0.6, 0, 0, TAU); g.fill();
    } else if (d.kind === 'splat') {
      g.globalAlpha = 0.85; g.fillStyle = A.mix(col, '#000000', 0.3);
      g.beginPath(); g.ellipse(0, 0, 20 * d.size, 10 * d.size, 0, 0, TAU); g.fill();
      for (let i = 0; i < 9; i++) { const a = DD.rand() * TAU, r = DD.rr(18, 46) * d.size; g.beginPath(); g.ellipse(Math.cos(a) * r, Math.sin(a) * r * 0.5, DD.rr(2, 7) * d.size, DD.rr(1, 3.5) * d.size, 0, 0, TAU); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.09)'; g.beginPath(); g.ellipse(-3 * d.size, -2 * d.size, 8 * d.size, 3 * d.size, 0, 0, TAU); g.fill();
    } else if (d.kind === 'glass' || d.kind === 'debris') {
      const glass = d.kind === 'glass', n = glass ? 34 : 20;
      g.globalAlpha = 0.5; g.fillStyle = glass ? '#0a1018' : '#0b0d10'; g.beginPath(); g.ellipse(0, 0, 40 * d.size, 20 * d.size, 0, 0, TAU); g.fill();
      for (let i = 0; i < n; i++) {
        const a = DD.rand() * TAU, r = DD.rr(4, 52) * d.size, px = Math.cos(a) * r, py = Math.sin(a) * r * 0.5, sz = DD.rr(2, 6);
        g.globalAlpha = 0.85; g.fillStyle = glass ? (i % 4 ? 'rgba(190,225,245,0.8)' : 'rgba(210,170,255,0.8)') : (i % 2 ? '#e8e4d6' : '#8a7a62');
        g.beginPath(); g.moveTo(px, py - sz * 0.5); g.lineTo(px + sz, py + sz * 0.2); g.lineTo(px + sz * 0.2, py + sz * 0.6); g.closePath(); g.fill();
        if (glass && i % 3 === 0) { g.globalAlpha = 0.5; g.fillStyle = '#ffffff'; g.fillRect(px, py - 1, 1.5, 1); }
      }
    } else if (d.kind === 'scorch') {
      g.globalAlpha = 0.55; g.fillStyle = '#06080a'; g.beginPath(); g.ellipse(0, 0, 44 * d.size, 22 * d.size, 0, 0, TAU); g.fill();
      g.globalAlpha = 0.45; g.fillStyle = '#0b0d10'; g.beginPath(); g.ellipse(0, 0, 60 * d.size, 30 * d.size, 0, 0, TAU); g.fill();
      g.globalAlpha = 0.7; g.fillStyle = d.color || '#ff7a2a'; for (let i = 0; i < 7; i++) { const a = DD.rand() * TAU, r = DD.rr(8, 40) * d.size; g.fillRect(Math.cos(a) * r, Math.sin(a) * r * 0.5, 2, 1.4); }
    }
    g.restore();
  }

  // ── per-entity visual state (facing, trailing cloth) ─────────────────────
  function updVis(o, wx, wy, aim, scale) {
    const v = o.vis || (o.vis = { px: wx, py: wy, vx: 0, vy: 0, flip: 1, tx: -9, ty: 7, hx: -12, hy: 4 }), dt = R.dt;
    const dxw = wx - v.px, dyw = wy - v.py; v.px = wx; v.py = wy;
    const svx = ((dxw - dyw) * 32) / dt, svy = ((dxw + dyw) * 16) / dt, k = Math.min(1, dt * 10);
    v.vx += (svx - v.vx) * k; v.vy += (svy - v.vy) * k;
    const fxs = Math.cos(aim) - Math.sin(aim);
    if (fxs > 0.12) v.flip = 1; else if (fxs < -0.12) v.flip = -1;
    const clampTo = (x, y, L) => { const l = Math.hypot(x, y); return l > L ? [x / l * L, y / l * L] : [x, y]; };
    let t = clampTo((-v.vx * 0.035) * v.flip - 9, -v.vy * 0.035 + 7, 20), h = clampTo((-v.vx * 0.05) * v.flip - 11, -v.vy * 0.05 + 5, 26);
    const e = Math.min(1, dt * 13); v.tx += (t[0] - v.tx) * e; v.ty += (t[1] - v.ty) * e; v.hx += (h[0] - v.hx) * e; v.hy += (h[1] - v.hy) * e;
    const fx = fxs, fy = (Math.cos(aim) + Math.sin(aim)) * 0.5, l = Math.hypot(fx, fy) || 1;
    v.lx = (fx / l) * v.flip; v.ly = fy / l;
    return v;
  }
  function baseH(v, flash, t) { return { c: (col) => (flash ? '#ffffff' : col), lx: v.lx, ly: v.ly, t, tx: v.tx, ty: v.ty, hx: v.hx, hy: v.hy, flip: v.flip, prog: 0, walk: 0, moving: false, dash: false, swing: 0, blade: 26, attacking: false, charging: false }; }


  // ── pixel-art sprites ────────────────────────────────────────────────────
  const SP = {};
  function loadOne(k, d, hand) {
    const img = new Image(), o = (SP[k] = { d, img, white: null, ready: false, hand: hand || null });
    img.onload = () => {
      let src = img;
      if (d.chroma) { // sheet keyed on #FF00FF: whatever magenta survived the cut goes to alpha 0 on load
        const k = document.createElement('canvas'); k.width = img.width; k.height = img.height; const g = k.getContext('2d'); g.drawImage(img, 0, 0);
        try {
          const id = g.getImageData(0, 0, k.width, k.height), p = id.data;
          for (let i = 0; i < p.length; i += 4) if (p[i] > 200 && p[i + 1] < 60 && p[i + 2] > 200) p[i] = p[i + 1] = p[i + 2] = p[i + 3] = 0;
          g.putImageData(id, 0, 0); src = k;
        } catch (e) { /* tainted canvas: keep the pre-keyed image */ }
      }
      try { o.img = DD.crisp(src, { hard: true, cw: d.cw, ch: d.ch }); } catch (e) { o.img = src; } // hard edges + full outline, like the props
      o.ready = true; const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(o.img, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); o.white = c; // hit-flash silhouette
    };
    img.src = d.src;
  }
  function loadSprites() {
    for (const k in (DD.spriteData || {})) {
      const ov = DD.overrides || {}, d0 = DD.spriteData[k], d = ov.characters && ov.characters[k] ? Object.assign({}, d0, { src: ov.characters[k] }) : d0; // redesigned atlas (src/overrides.js) wins
      loadOne(k, d, (ov.hand && ov.hand[k]) || d0.hand);
    }
    R.setLook(R.look);
  }
  // The playable look (src/players.js, chosen on the SELECT EMPLOYEE screen) replaces the player atlas and its grips.
  R.looks = () => Object.keys(DD.playerArt || {});
  R.look = 'male';
  R.setLook = function (name) {
    const L = DD.playerArt || {}, k = L[name] ? name : L.male ? 'male' : Object.keys(L)[0];
    if (!k) return; R.look = k;
    const a = L[k]; loadOne('player', { cw: a.cw, ch: a.ch, anims: a.anims, src: a.src }, a.hand);
  };
  R.lookArt = (name) => (DD.playerArt || {})[name] || null;
  loadSprites();
  function spr(key, anim, frame, flash) {
    const o = SP[key]; if (!o || !o.ready) return false;
    const a = o.d.anims[anim]; if (!a) return false;
    const f = ((Math.floor(frame) % a.n) + a.n) % a.n;
    ctx.drawImage(flash && o.white ? o.white : o.img, f * o.d.cw, a.row * o.d.ch, o.d.cw, o.d.ch, -o.d.cw / 2, -o.d.ch + 1, o.d.cw, o.d.ch);
    return true;
  }
  // The weapon in the hand: the player atlas is drawn with empty hands, and the current weapon's icon is drawn at the
  // per-frame grip point (overrides.js hand data: [x, y, angleDeg] in cell px) so a picked-up weapon shows instead.
  // HOLD: icon scale, grip point inside the icon (0..1) and the icon's own resting angle (r: degrees to add so the
  // icon's long axis follows the hand angle; the poster is drawn pointing up-right, so +45).
  const HOLD = {
    w_poster: { s: 0.34, ax: 0.16, ay: 0.84, r: 45 }, w_banner: { s: 0.32, ax: 0.18, ay: 0.86, r: 45 },
    w_stapler: { s: 0.3, ax: 0.22, ay: 0.62, r: 0 }, w_clip: { s: 0.27, ax: 0.5, ay: 0.9, r: 90 },
    w_tape: { s: 0.27, ax: 0.3, ay: 0.75, r: 0 }, w_phone: { s: 0.26, ax: 0.3, ay: 0.62, r: 0 },
    w_opener: { s: 0.27, ax: 0.12, ay: 0.9, r: 45 }, w_newspaper: { s: 0.27, ax: 0.18, ay: 0.78, r: 35 },
    w_mop: { s: 0.28, ax: 0.08, ay: 0.92, r: 45 }, w_putter: { s: 0.28, ax: 0.1, ay: 0.92, r: 45 },
  };
  function drawHeld(key, anim, frame, w) {
    const o = SP[key], hd = o && o.ready && o.hand && o.hand[anim], a = o && o.d.anims[anim];
    if (!hd || !a || !w || !w.icon) return;
    const h = hd[((Math.floor(frame) % a.n) + a.n) % a.n]; if (!h) return;
    const k = Object.assign({ s: 0.3, ax: 0.5, ay: 0.5, r: 45 }, HOLD[w.icon], w.hold);
    const im = heldIcon(w.icon, k.s); if (!im) return;
    ctx.save(); ctx.translate(Math.round(h[0] - o.d.cw / 2), Math.round(h[1] - o.d.ch + 1)); ctx.rotate((h[2] + k.r) * Math.PI / 180);
    ctx.drawImage(im, -Math.round(im.width * k.ax), -Math.round(im.height * k.ay)); ctx.restore();
  }
  R.held = () => { const o = SP.player; return { hand: !!(o && o.hand), weapon: DD.player && DD.player.weapon && DD.player.weapon().icon }; };
  const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  // Map each enemy's AI state to an animation row + frame. Returns [anim, frame, liftPx].
  function enemyPose(e, v) {
    const st = e.state, T = e.clock, pr = e.dur > 0 ? c01(e.t / e.dur) : 0, mv = Math.hypot(v.vx, v.vy) > 24, lp = (fps, n) => Math.floor(T * fps) % n;
    const hit = st === 'staggered' || e.stagger > 0, k = e.def.shape;
    if (k === 'intern') {
      if (hit) return ['hit', Math.min(3, Math.floor((1 - c01(e.stagger / 0.4)) * 4)), 0];
      if (st === 'windup') return ['attack', pr < 0.65 ? 0 : 1, 0];
      if (st === 'lunge') return ['attack', e.t < 0.08 ? 2 : 3, 0];
      if (st === 'recover') return ['attack', 4, 0];
      return mv ? ['run', lp(11, 4), 0] : ['idle', lp(5, 4), 0];
    }
    if (k === 'harpy') {
      const lift = 0;
      if (hit) return ['hit', Math.min(3, Math.floor((1 - c01(e.stagger / 0.4)) * 4)), lift];
      if (st === 'windup') return ['slash', pr < 0.6 ? 0 : 1, lift];
      if (st === 'recover') return ['slash', e.t < 0.2 ? 2 : 3, lift];
      return mv ? ['glide', lp(9, 4), lift] : ['idle', lp(7, 4), lift];
    }
    if (k === 'talos') {
      if (hit) return ['hit', Math.min(3, Math.floor((1 - c01(e.stagger / 0.4)) * 4)), 0];
      if (st === 'windup') return ['slam', pr < 0.55 ? 0 : 1, 0];
      if (st === 'recover') return ['slam', e.t < 0.15 ? 2 : e.t < 0.5 ? 3 : 4, 0];
      return mv ? ['march', lp(8, 4), 0] : ['idle', lp(5, 4), 0];
    }
    if (k === 'siren') {
      if (hit) return ['dodge', 0, 0];
      if (st === 'cast') return ['attack', Math.min(4, Math.floor(pr * 5)), 0];
      return mv ? ['walk', lp(8, 4), 0] : ['idle', lp(5, 4), 0];
    }
    if (k.startsWith('it_')) { // IT department: four painted poses (idle, wind-up, attack, hurt); walking = idle with a step bob
      if (hit || st === 'stun') return ['hit', 0, 0];
      if (st === 'windup' || st === 'cwind' || st === 'cast' || (st === 'swing' && pr < 0.6)) return ['wind', 0, 0];
      if (st === 'lunge' || st === 'swing' || st === 'charge' || (st === 'recover' && e.t < 0.35)) return ['attack', 0, 0];
      return mv ? ['idle', 0, Math.abs(Math.sin(T * 9)) * 3] : ['idle', 0, Math.round(Math.sin(T * 2.5) * 0.6)];
    }
    // vp
    if (st === 'stun') return ['hit', e.t < 0.35 ? 0 : 2 + (Math.floor(T * 3) % 2), 0];
    if (st === 'swing') return ['slam', pr < 0.85 ? 0 : 1, 0];
    if (st === 'cwind') return ['charge', 0, 0];
    if (st === 'charge') return ['charge', lp(14, 4), 0];
    if (st === 'recover') return ['slam', e.t < 0.2 ? 2 : e.t < 0.4 ? 3 : 4, 0];
    return mv ? ['charge', lp(8, 4), 0] : ['idle', lp(5, 4), 0];
  }

  // ── actors ───────────────────────────────────────────────────────────────
  // floor bosses: one painted pose per AI state (def.boss.frames[e.pose]); the art faces screen-right.
  // BOSS_AX = where the feet are as a fraction of the image width (props/effects stick out to the right).
  const BOSS_AX = { linda_throw: 0.24, kane_mega: 0.32, kane_double: 0.5, kane_point: 0.5, gary_ride: 0.4, gary_rush: 0.5, sterl_charge: 0.62, linda_desk: 0.42 };
  const WHITE = {};
  function whiteOf(key, im) { let c = WHITE[key]; if (!c) { c = WHITE[key] = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); } return c; }
  // sheet-cut bosses (src/bossart.js, DD.bossArt[def.boss.art]): one image per frame, each with its own floor anchor
  // (ax, ay). The AI names the frame in e.anim; e.lift raises it (a vault). Desk frames never flip (the desk is fixed).
  const BIMG = {};
  function bossImg(art, name, white) {
    const A = DD.bossArt && DD.bossArt[art], f = A && (name === '_desk' ? A.desk : A.frames[name]); if (!f) return null;
    const k = art + ':' + name; let o = BIMG[k];
    if (!o) { o = BIMG[k] = { f, im: new Image(), ready: false, white: null }; o.im.onload = () => { o.ready = true; }; o.im.src = f.src; }
    if (!o.ready) return null;
    if (white && !o.white) { const c = document.createElement('canvas'); c.width = o.im.width; c.height = o.im.height; const g = c.getContext('2d'); g.drawImage(o.im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); o.white = c; }
    return o;
  }
  function bossAnim(e) {
    if (e.state === 'staggered') return e.p2 ? 'hit_stagger' : 'desk_duck';
    return e.anim || 'desk_idle';
  }
  const DESK_ANIMS = { desk_idle: 1, alarm_reach: 1, alarm_slam: 1, alarm_recoil: 1, throw_windup: 1, throw_release: 1, desk_duck: 1 };
  function drawBossArt(e, white, flip) {
    const name = bossAnim(e), o = bossImg(e.def.boss.art, name); if (!o) return false;
    const f = o.f, lift = Math.round(e.lift || 0), bob = name === 'desk_idle' || name === 'rage_stance' ? Math.round(Math.sin(e.clock * 3) * 0.6) : 0;
    ctx.save(); if (DESK_ANIMS[name] && flip < 0) ctx.scale(-1, 1); // undo the facing flip: the desk is fixed
    const X = -f.ax, Y = -f.ay - lift + bob;
    ctx.drawImage(o.im, X, Y);
    if (white || e.flash > 0) { const w = bossImg(e.def.boss.art, name, true); if (w && w.white) { ctx.globalAlpha = white ? 1 : 0.35; ctx.drawImage(w.white, X, Y); ctx.globalAlpha = 1; } }
    ctx.restore(); return true;
  }
  R.drawBossDesk = function (c, o) { // Linda's desk once she has left it (or stepped out): the empty desk at its seat anchor
    const art = o.boss ? o.boss.def.boss.art : 'linda', b = bossImg(art, '_desk'); if (!b) return;
    const x = Math.round(sx(o.seatX, o.seatY)), y = Math.round(sy(o.seatX, o.seatY));
    c.drawImage(b.im, x - b.f.ax, y - b.f.ay);
  };
  function drawBossSprite(e, white) {
    if (e.def.boss.art && DD.bossArt && DD.bossArt[e.def.boss.art]) return drawBossArt(e, white, updVis(e, e.x, e.y, e.face).flip);
    const b = e.def.boss, key = b.frames[e.pose] || b.frames.idle, im = uim(key); if (!im) return false;
    const ax = BOSS_AX[key] || 0.5, bob = e.pose === 'idle' || e.pose === 'desk' ? Math.round(Math.sin(e.clock * 3) * 0.6) : 0;
    ctx.drawImage(white ? whiteOf(key, im) : im, Math.round(-im.width * ax), Math.round(-im.height + 3 + bob));
    if (e.flash > 0 && !white) { ctx.globalAlpha = 0.35; ctx.drawImage(whiteOf(key, im), Math.round(-im.width * ax), Math.round(-im.height + 3 + bob)); ctx.globalAlpha = 1; }
    return true;
  }
  // busy staff (enemies.js E.seedBusy): a small icon over the head; a yellow "?" grows as they start to notice
  function drawBusy(e) {
    const k = e.busy.kind, T = e.clock, hy = -e.def.hgt - 14, t2 = (s) => { ctx.strokeText(s, 0, 0); ctx.fillText(s, 0, 0); };
    ctx.save(); ctx.translate(0, hy); ctx.scale(1.4, 1.4); ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (e.sus > 0.2) { // half-noticed
      const k2 = Math.min(1, e.sus); ctx.font = '700 ' + Math.round(14 + k2 * 10) + 'px Oswald, Impact, sans-serif';
      ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.fillStyle = '#ffd35a'; ctx.globalAlpha = 0.5 + 0.5 * k2; t2('?');
    } else if (k === 'doze') { // z z z drifting up
      ctx.font = '700 12px Oswald, Impact, sans-serif'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.fillStyle = '#cfe0ff';
      for (let i = 0; i < 3; i++) { const p = (T * 0.6 + i / 3) % 1; ctx.save(); ctx.globalAlpha = Math.sin(p * Math.PI); ctx.translate(6 + p * 10, -p * 16); ctx.scale(0.7 + p * 0.5, 0.7 + p * 0.5); t2('z'); ctx.restore(); }
    } else if (k === 'coffee') { // mug with steam
      ctx.fillStyle = '#f4f1e8'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.fillRect(-5, -4, 10, 9); ctx.strokeRect(-5, -4, 10, 9);
      ctx.beginPath(); ctx.arc(6, 0, 3, -Math.PI / 2, Math.PI / 2); ctx.stroke(); ctx.fillStyle = '#7a4a2a'; ctx.fillRect(-4, -3, 8, 2);
      ctx.strokeStyle = 'rgba(240,240,240,0.8)'; ctx.lineWidth = 1.5;
      for (let i = -1; i <= 1; i += 2) { ctx.beginPath(); for (let j = 0; j <= 6; j++) { const y = -6 - j * 2, x = i * 2 + Math.sin(T * 4 + j * 0.9 + i) * 1.6; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
    } else { // phone / chat: a speech bubble with dots (chat partners take turns)
      const on = k === 'phone' || Math.floor(T * 0.8 + (e.seed > 3.14 ? 1 : 0)) % 2 === 0;
      if (on) {
        ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(0, -2, 11, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-3, 4); ctx.lineTo(-6, 9); ctx.lineTo(1, 4.5); ctx.fill();
        ctx.fillStyle = INK; const n = Math.floor(T * 3) % 4;
        for (let i = 0; i < n; i++) ctx.fillRect(-6 + i * 5, -3, 2.5, 2.5);
        if (k === 'phone') { ctx.fillStyle = '#2a2f3a'; ctx.fillRect(12, 2, 4, 8); }
      }
    }
    ctx.restore();
  }
  // frame-clip enemies (def.anim, e.g. sheet 08): one atlas laid out like the source sheet (frame i at column i % cols,
  // row floor(i / cols)), one anchor for every frame (the foot baseline). enemies.js steps the clip; this draws it.
  function drawClip(e, v, white) {
    const A = e.def.anim, o = SP[A.sheet], d = o.d, hit = e.state === 'staggered' || e.stagger > 0;
    const f = hit ? A.hit : DD.enemies.anim.frame(e), moving = Math.hypot(v.vx, v.vy) > 24 && !(e.ac && e.ac.req !== 'idle');
    const bob = moving ? Math.round(Math.abs(Math.sin(e.clock * 9)) * 3) : 0;
    ctx.drawImage(white && o.white ? o.white : o.img, (f % d.cols) * d.cw, Math.floor(f / d.cols) * d.ch, d.cw, d.ch, -d.ax, -d.ay - bob, d.cw, d.ch);
    return true;
  }
  let CRT = null;
  function crtImg() {
    const d = DD.spriteData && DD.spriteData.it_heavy; if (!d || !d.crt) return null;
    if (!CRT) { CRT = new Image(); CRT.src = d.crt.src; }
    return CRT.complete && CRT.naturalWidth ? CRT : null;
  }
  R.frameN = 0;
  function drawEnemy(e) {
    const x = sx(e.x, e.y), y = sy(e.x, e.y), v = updVis(e, e.x, e.y, e.face), boss = e.def.role === 'Boss';
    const white = e.whiteF >= R.frameN; // the 1-frame white hit flash (combat.js sets whiteF)
    const H = baseH(v, white, e.clock);
    H.prog = e.tele ? DD.clamp(e.tele.t / e.tele.T, 0, 1) : 0;
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); // whole art pixels: no sub-pixel drawImage
    shadow(e.r * (boss ? 1.5 : 1.1), boss ? 0.7 : 0.6);
    if (e.spawnT > 0) { const k = 1 - e.spawnT / 0.55; ctx.globalAlpha = k; ctx.translate(0, (1 - k) * 24); }
    ctx.save(); ctx.scale(v.flip, 1);
    if (boss) drawBossSprite(e, white);
    else {
      const clip = e.def.anim && SP[e.def.anim.sheet] && SP[e.def.anim.sheet].ready;
      const pose = !clip && SP[e.def.shape] && SP[e.def.shape].ready ? enemyPose(e, v) : null;
      if (clip) drawClip(e, v, white);
      else if (pose) { ctx.translate(0, -pose[2]); spr(e.def.shape, pose[0], pose[1], white); } else if (A.shapes[e.def.shape]) A.shapes[e.def.shape](ctx, e, H);
    }
    ctx.restore();
    if (e.shield > 0) {
      ctx.strokeStyle = 'rgba(143,232,255,0.85)'; ctx.fillStyle = 'rgba(143,232,255,0.12)'; ctx.lineWidth = 3; ctx.globalAlpha *= 0.7 + 0.3 * Math.sin(e.clock * 8);
      ctx.beginPath(); ctx.ellipse(0, -e.def.hgt * 0.5, e.r * 56 + 8, e.def.hgt * 0.62, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (e.busy) drawBusy(e); // unaware: what they're busy with, and the "?" while they half-notice the player
    if ((e.state === 'stun' || (e.state === 'staggered' && e.stagger > 0.4)) && e.spawnT <= 0) { // daze: stars + a swirl circling the head
      const hy = -e.def.hgt - 4, T = e.clock * 5;
      ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(220,226,236,0.85)'; ctx.beginPath(); ctx.ellipse(0, hy, 17, 5, 0, 0, TAU); ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const a = T + i * TAU / 3, px = Math.cos(a) * 17, py = hy + Math.sin(a) * 5, s5 = Math.sin(a) > 0 ? 5.5 : 4;
        ctx.fillStyle = INK; star5(px, py, s5 + 1.6); ctx.fillStyle = '#ffd35a'; star5(px, py, s5);
      }
      ctx.restore();
    }
    if (e.burnT > 0) for (let i = 0; i < 3; i++) { const ph = e.clock * 9 + i * 2.1, fh = ((ph % 2) / 2); ctx.fillStyle = i % 2 ? '#ffd35a' : '#ff7a2a'; ctx.globalAlpha = 1 - fh; ctx.beginPath(); ctx.arc(Math.sin(ph * 2) * 8, -e.def.hgt * 0.35 - fh * 26, 5 - fh * 3, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    if (e.spawnT <= 0) DD.sys.drawEnemy(ctx, e); // elite tag, write-up pips, On Hold
    if (e.hp < e.maxHp && e.spawnT <= 0 && e.def.role !== 'Elite' && !boss) {
      const bw = Math.max(28, e.r * 64), by = -e.def.hgt - 10;
      ctx.fillStyle = INK; ctx.fillRect(-bw / 2 - 2, by - 2, bw + 4, 8);
      ctx.fillStyle = '#5a1a1e'; ctx.fillRect(-bw / 2, by, bw, 4); ctx.fillStyle = e.vuln ? '#ffd35a' : '#e0453a'; ctx.fillRect(-bw / 2, by, bw * DD.clamp(e.hp / e.maxHp, 0, 1), 4);
    }
    ctx.restore();
  }

  function drawPlayer() {
    const P = DD.player, G = DD.game, x = sx(P.x, P.y), y = sy(P.x, P.y), v = updVis(P, P.x, P.y, P.aim);
    // dash afterimages: golden wisps
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const t of P.trail) { const k = 1 - t.t / 0.22; ctx.globalAlpha = 0.5 * k; ctx.fillStyle = '#ffcf6a'; const tx = sx(t.x, t.y), ty = sy(t.x, t.y); ctx.beginPath(); ctx.ellipse(tx, ty - 28, 8 * k + 2, 24 * k + 4, 0, 0, TAU); ctx.fill(); }
    ctx.restore(); ctx.globalAlpha = 1;
    const H = baseH(v, P.flash > 0, G.time);
    H.walk = P.walkT * 0.55; H.moving = P.moving && P.state !== 'dash'; H.dash = P.state === 'dash'; H.charging = P.state === 'charge';
    if (P.state === 'attack' && P.atk) {
      H.attacking = P.t >= P.atk.startup && P.t < P.atk.startup + P.atk.active + 0.08; H.blade = 26 + (H.attacking ? 12 : 0);
      const k = P.t < P.atk.startup ? -0.9 * (P.t / P.atk.startup) : DD.clamp((P.t - P.atk.startup) / P.atk.active, 0, 1) * 1.8 - 0.9;
      H.swing = k * (P.atk.kind === 'heavy' ? 1.2 : 1);
    } else if (P.state === 'charge') H.swing = -0.7;
    ctx.save(); ctx.translate(x, y);
    shadow(P.r * 1.5, 0.7);
    if (P.invuln > 0 && !P.dead && Math.floor(G.time * 24) % 2) ctx.globalAlpha = 0.45;
    if (P.state === 'charge') { // charge ring + aura
      const k = DD.clamp(P.chargeT / DD.DATA.player.charge.full, 0, 1), rr = 1.5 - k * 0.9;
      ctx.save(); ctx.scale(1, 0.5); ctx.strokeStyle = k >= 1 ? '#ffffff' : '#ffd37a'; ctx.lineWidth = 3.5; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(0, 0, (rr + 0.4) * EX, 0, TAU); ctx.stroke(); ctx.restore();
    }
    ctx.save(); ctx.scale(v.flip, 1);
    let pp = null;
    if (SP.player && SP.player.ready) {
      const a = P.atk, T = G.time;
      const An = SP.player.d.anims, n = (k) => (An[k] ? An[k].n : 1), at = (k, u) => Math.min(n(k) - 1, Math.floor(DD.clamp(u, 0, 0.999) * n(k)));
      if (P.state === 'dash') pp = ['dodge', at('dodge', P.t / DD.DATA.player.dash.time)];
      else if (P.state === 'charge') pp = ['slash', 1];
      else if (P.state === 'attack' && a) { // the swing spreads over the slash row: first third wind-up, middle the hit, last third recovery
        const e1 = a.startup, e2 = a.startup + a.active, ph = P.t < e1 ? P.t / e1 : P.t < e2 ? 1 + (P.t - e1) / a.active : 2 + (P.t - e2) / Math.max(a.recover, 1e-3);
        pp = ['slash', at('slash', ph / 3)];
      } else if (P.hurtT > 0 && An.hit) pp = ['hit', at('hit', 1 - P.hurtT / 0.36)];
      else pp = P.moving ? ['run', Math.floor(P.walkT * 0.2 * n('run'))] : ['idle', Math.floor(T * 1.25 * n('idle')) % n('idle')];
    }
    if (pp) { spr('player', pp[0], pp[1], P.flash > 0); if (P.state !== 'guard') drawHeld('player', pp[0], pp[1], P.weapon()); } else A.shapes.player(ctx, P, H);
    ctx.restore();
    if (P.state === 'guard') { // clipboard raised toward the cursor; the frontal arc it covers glows on the floor (amber = counter window)
      const w = P.weapon(), g = w.guard, perfect = P.guardT <= g.perfect, a = P.aim;
      ctx.save(); ctx.translate(-x, -y);
      ctx.fillStyle = perfect ? 'rgba(255,190,60,0.32)' : 'rgba(232,216,184,0.22)'; poly(ctx, sector(P.x, P.y, a, 1.25, g.arc, 0.45, 1, 0.3)); ctx.fill();
      ctx.strokeStyle = perfect ? '#ffb020' : '#e8d8b8'; ctx.lineWidth = 2.5; poly(ctx, sector(P.x, P.y, a, 1.25, g.arc, 0.45, 1, 0.3)); ctx.stroke();
      const q = P3(P.x + Math.cos(a) * 0.55, P.y + Math.sin(a) * 0.55, 34); blit('w_cliphold', q[0], q[1], 0.55, 0, 1);
      ctx.restore();
    }
    if (P.overtime > 0) { // OVERTIME: ink-black clock ring on the floor and a ticking timer over the head
      const k = DD.clamp(P.overtime / 5, 0, 1), t = G.time;
      ctx.save(); ctx.scale(1, 0.5); ctx.strokeStyle = 'rgba(127,224,208,' + (0.35 + 0.25 * Math.sin(t * 6)).toFixed(2) + ')'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.lineDashOffset = -t * 30; ctx.beginPath(); ctx.arc(0, 0, 36, 0, TAU); ctx.stroke(); ctx.restore();
      ctx.save(); ctx.translate(0, -96); ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(0, 0, 11.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#10201f'; ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#7fe0d0'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 9, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(t * 3) * 7, -Math.cos(t * 3) * 7); ctx.stroke(); ctx.restore();
    }
    ctx.restore();
  }

  // ── Hades-style crescent slash ───────────────────────────────────────────
  function drawSlash(s, P) {
    const k = DD.clamp(s.t / s.T, 0, 1), fade = (1 - k) * (1 - k), reveal = Math.min(1, s.t / (s.T * 0.38));
    const th = s.range * (s.kind === 'heavy' ? 0.62 : 0.5) * (1 - k * 0.45), n = 20;
    const wa = s.w && s.w.arc, hue = s.counter ? ['255,176,40', '255,240,160'] : s.strike ? ['255,176,40', '255,226,140'] : wa ? wa : s.kind === 'heavy' ? ['255,84,52', '255,200,150'] : ['255,150,60', '255,240,200'];
    if (s.spin) s = Object.assign({}, s, { ang: s.ang + k * TAU * 1.5, arc: Math.PI * 1.2 }); // flail spin: a whirl that keeps turning
    const prof = (u) => Math.pow(Math.sin(Math.PI * u), 0.6) * (0.5 + 0.5 * u);
    const crescent = (scale) => {
      const outer = [], inner = [], u1 = reveal, u0 = Math.max(0, u1 - 0.85);
      for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * (i / n), a = s.ang - s.arc / 2 + s.arc * u, r = s.range * (0.98 + 0.05 * Math.sin(u * 6)); outer.push(P3(P.x + Math.cos(a) * r, P.y + Math.sin(a) * r, 26)); }
      for (let i = n; i >= 0; i--) { const u = u0 + (u1 - u0) * (i / n), a = s.ang - s.arc / 2 + s.arc * u, r = s.range - th * scale * prof((u - u0) / Math.max(0.001, u1 - u0)); inner.push(P3(P.x + Math.cos(a) * r, P.y + Math.sin(a) * r, 26)); }
      return outer.concat(inner);
    };
    ctx.save(); ctx.lineJoin = 'round';
    ctx.globalAlpha = fade * 0.55; ctx.fillStyle = 'rgb(' + hue[0] + ')'; poly(ctx, crescent(1.25)); ctx.fill();
    ctx.globalAlpha = fade * 0.9; ctx.fillStyle = 'rgb(' + hue[1] + ')'; poly(ctx, crescent(0.8)); ctx.fill();
    ctx.globalAlpha = Math.min(1, fade * 1.4); ctx.fillStyle = '#ffffff'; poly(ctx, crescent(0.4)); ctx.fill();
    ctx.globalAlpha = fade * 0.9; ctx.strokeStyle = 'rgb(' + hue[1] + ')'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (const rr of [1.04, 0.9, 0.76]) { ctx.beginPath(); for (let i = 0; i <= 12; i++) { const u = Math.max(0, reveal - 0.7) + (reveal - Math.max(0, reveal - 0.7)) * (i / 12), a = s.ang - s.arc / 2 + s.arc * u, p = P3(P.x + Math.cos(a) * s.range * rr, P.y + Math.sin(a) * s.range * rr, 26); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); } ctx.stroke(); }
    ctx.restore();
    if (s.w && s.w.icon) { // the weapon itself rides the leading edge of the arc, pointing outward
      const ua = s.ang - s.arc / 2 + s.arc * reveal, rr = s.range * (s.w.style === 'whip' ? 0.92 : 0.62), q = P3(P.x + Math.cos(ua) * rr, P.y + Math.sin(ua) * rr, 26);
      const scr = Math.atan2((Math.cos(ua) + Math.sin(ua)) * 16, (Math.cos(ua) - Math.sin(ua)) * 32);
      blit(s.w.icon, q[0], q[1], s.w.style === 'banner' ? 0.62 : 0.5, scr + Math.PI / 4, Math.min(1, fade * 2));
    }
  }

  // ── projectiles ──────────────────────────────────────────────────────────
  function drawProj(p) {
    if (p.hideT > p.t) return; // still painted in the thrower's hand (sheet 08 frame 6)
    const x = sx(p.x, p.y), y = sy(p.x, p.y);
    A.glow(ctx, x, y, 8, 4, '#000000', 0.5);
    const tr = p.trail || [];
    if (p.friendly) {
      ctx.strokeStyle = 'rgba(255,233,168,0.7)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
      for (let i = 0; i < tr.length; i += 2) { const q = P3(tr[i], tr[i + 1], 20); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); } ctx.lineTo(x, y - 20); ctx.stroke();
      ctx.save(); ctx.translate(x, y - 20); ctx.rotate(Math.atan2((p.vx + p.vy) * 16, (p.vx - p.vy) * 32));
      ctx.fillStyle = '#fff4c8'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.fillRect(-8, -2.6, 16, 5.2); ctx.strokeRect(-8, -2.6, 16, 5.2); ctx.restore();
    } else if (p.look === 'paper' || (!p.friendly && (p.color === '#f2efe6' || p.color === '#d9a65a'))) { // Linda's files: tumbling sheets / folders
      const folder = p.color === '#d9a65a';
      ctx.save(); ctx.translate(Math.round(x), Math.round(y - 20)); ctx.rotate(p.t * (folder ? 6 : 11)); ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(p.t * 9)));
      ctx.fillStyle = folder ? '#c8924a' : '#f4f1e8'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.fillRect(-7, -9, 14, 18); ctx.strokeRect(-7, -9, 14, 18);
      ctx.fillStyle = folder ? '#e9c07a' : '#9aa6b4'; for (let i = 0; i < 3; i++) ctx.fillRect(-4, -5 + i * 4, 8, 1.5);
      ctx.restore();
    } else if (p.look === 'crt' && crtImg()) { // Server Closet Clerk: the monitor from sheet 08's throw, tumbling
      const im = crtImg(); ctx.save(); ctx.translate(Math.round(x), Math.round(y - 22)); ctx.rotate(Math.round(p.t * 7 / (Math.PI / 8)) * (Math.PI / 8)); // 16 steps a turn: reads as sprite frames
      ctx.drawImage(im, -Math.round(im.width / 2), -Math.round(im.height / 2)); ctx.restore();
    } else if (p.look === 'crt') { // (fallback while the sheet loads) a tumbling beige CRT monitor
      ctx.save(); ctx.translate(x, y - 22); ctx.rotate(p.t * 7);
      ctx.fillStyle = '#d9d2b8'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.fillRect(-9, -8, 18, 15); ctx.strokeRect(-9, -8, 18, 15);
      ctx.fillStyle = '#3c5a52'; ctx.fillRect(-6, -5, 12, 9); ctx.fillStyle = '#8fc4a8'; ctx.fillRect(-5, -4, 4, 2);
      ctx.fillStyle = '#b8b09a'; ctx.fillRect(-5, 7, 10, 3); ctx.restore();
    } else {
      const n = tr.length / 2;
      for (let i = 0; i < n; i++) { const q = P3(tr[i * 2], tr[i * 2 + 1], 18), k = (i + 1) / n; ctx.globalAlpha = k * 0.7; ctx.fillStyle = '#c93a9a'; ctx.beginPath(); ctx.arc(q[0], q[1] + (1 - k) * -4, 2 + k * 6, 0, TAU); ctx.fill(); ctx.globalAlpha = k * 0.8; ctx.fillStyle = '#ff9a52'; ctx.beginPath(); ctx.arc(q[0], q[1], 1 + k * 3.4, 0, TAU); ctx.fill(); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ff5ab4'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - 18, 8, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(x - 1, y - 19, 4, 0, TAU); ctx.fill();
    }
  }

  // ── ground decals: hazards, spawn markers, telegraphs ────────────────────
  const THEMES = {
    fire: { tele: '255,74,61', edge: '#ff5a46', act: '255,120,40', core: '255,226,140', rim: '#ffb347', spark: '#ffd35a', glow: '#ff8a3d' },
    sonic: { tele: '176,122,255', edge: '#c79bff', act: '150,90,255', core: '235,208,255', rim: '#d9b8ff', spark: '#f0dcff', glow: '#b07aff' },
    steam: { tele: '220,230,240', edge: '#e8eef4', act: '235,240,245', core: '255,255,255', rim: '#c9d4de', spark: '#ffffff', glow: '#dfe8f0' },
    vent: { tele: '255,122,42', edge: '#ff8a3d', act: '255,90,30', core: '255,214,122', rim: '#ff9a52', spark: '#ffd27a', glow: '#ff6a2a' },
  };
  function drawLitter() {
    const T = DD.game.time;
    for (const p of DD.live.litter) {
      const x = sx(p.x, p.y), y = sy(p.x, p.y), lift = p.z * 22;
      ctx.save(); ctx.translate(x, y - lift);
      if (lift > 1) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(0, lift, 5, 2.4, 0, 0, TAU); ctx.fill(); }
      ctx.transform(0.5, 0.25, -0.5, 0.25, 0, 0); ctx.rotate(p.rot); const s = p.s * 64 * 0.62;
      if (lift > 1) ctx.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(p.rot * 2 + T * 9)));
      ctx.fillStyle = p.c; ctx.strokeStyle = 'rgba(8,8,10,0.65)'; ctx.lineWidth = 1.2;
      if (p.crumple) { ctx.beginPath(); ctx.arc(0, 0, s * 0.55, 0, TAU); ctx.fill(); ctx.stroke(); } else { ctx.fillRect(-s, -s * 0.7, s * 2, s * 1.4); ctx.strokeRect(-s, -s * 0.7, s * 2, s * 1.4); ctx.fillStyle = 'rgba(20,20,30,0.28)'; ctx.fillRect(-s * 0.7, -s * 0.3, s * 1.2, 1); ctx.fillRect(-s * 0.7, s * 0.1, s * 0.9, 1); }
      ctx.restore();
    }
  }
  function drawBoat(h, t) {
    const a = t * 0.27, px = h.x + Math.cos(a) * h.r * 0.42, py = h.y + Math.sin(a) * h.r * 0.2, dir = Math.sin(a) > 0 ? -1 : 1, bob = Math.sin(t * 2.1) * 1.4;
    ctx.save(); ctx.translate(sx(px, py), sy(px, py) - 3 + bob); ctx.scale(dir, 1);
    ctx.strokeStyle = 'rgba(160,205,225,0.4)'; ctx.lineWidth = 1.6; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(-8 - i * 9, 6, 26 + i * 8, 7 + i * 2, 0, 0.2, Math.PI - 0.2); ctx.stroke(); }
    A.cel(ctx, A.poly([[-36, -8], [-30, 6], [26, 6], [40, -16], [33, -11], [-31, -13]]), '#5a3a22', { lw: 2.4 });
    ctx.strokeStyle = '#2c1c10'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-30, -2); ctx.lineTo(28, -2); ctx.stroke();
    A.cel(ctx, A.poly([[-5, -10], [-7, -32], [0, -42], [7, -32], [5, -10]]), '#0d0e12', { lw: 2 }); A.cel(ctx, A.ell(0, -42, 5.4, 6.4), '#15161b', { lw: 2 });
    A.line(ctx, 5, -28, 17, 8, 2.6, INK); A.line(ctx, 5, -28, 17, 8, 1.4, '#6a5a3a');
    ctx.globalCompositeOperation = 'lighter'; A.glow(ctx, 38, -14, 22, 18, '#7fe0d0', 0.5 + 0.2 * Math.sin(t * 5)); A.glow(ctx, 0, -42, 10, 8, '#7fe0d0', 0.3);
    ctx.restore();
  }
  function drawHazards() {
    const t = DD.game.time;
    for (const h of DD.hazards.list) {
      if (h.type === 'cloud') {
        const k = DD.clamp((h.life - h.t) / 1.2, 0, 1) * Math.min(1, h.t / 0.3), col = { toner: '#101215', puddle: '#8fc4d8', fire: '#ff7a22' }[h.fx] || '#888888';
        ctx.save(); if (h.fx === 'fire') ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 6; i++) { const a = i * 1.05 + t * (h.fx === 'puddle' ? 0.1 : 0.45), rr2 = h.r * (h.fx === 'puddle' ? 0.2 : 0.4); ctx.globalAlpha = k * (h.fx === 'toner' ? 0.5 : h.fx === 'puddle' ? 0.35 : 0.3); ctx.fillStyle = col; groundCircle(ctx, h.x + Math.cos(a) * rr2, h.y + Math.sin(a) * rr2, h.r * (h.fx === 'puddle' ? 0.6 : 0.5)); ctx.fill(); }
        if (h.fx === 'puddle') { ctx.globalAlpha = k * 0.6; ctx.strokeStyle = 'rgba(190,225,240,0.7)'; ctx.lineWidth = 1.4; groundCircle(ctx, h.x, h.y, h.r * (0.9 + 0.03 * Math.sin(t * 3))); ctx.stroke(); }
        ctx.restore(); continue;
      }
      if (h.type === 'styx' && h.boat) { /* drawn after the water below */ }
      if (h.type === 'styx') {
        const k = h.r;
        ctx.fillStyle = 'rgba(6,12,20,0.94)'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
        ctx.fillStyle = 'rgba(18,36,52,0.85)'; groundCircle(ctx, h.x, h.y, h.r * 0.82); ctx.fill();
        { // depth: black murk at the centre, teal sheen near the rim, a bright reflection of the ceiling lights sliding across the surface
          ctx.save(); const cx = sx(h.x, h.y), cy = sy(h.x, h.y), g2 = ctx.createRadialGradient(cx, cy, 0, cx, cy, h.r * EX);
          g2.addColorStop(0, 'rgba(0,0,0,0.55)'); g2.addColorStop(0.6, 'rgba(0,0,0,0.1)'); g2.addColorStop(1, 'rgba(60,180,170,0.22)');
          ctx.translate(cx, cy); ctx.scale(1, 0.5); ctx.translate(-cx, -cy); ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(cx, cy, h.r * EX, 0, TAU); ctx.fill(); ctx.restore();
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; groundCircle(ctx, h.x, h.y, h.r * 0.96); ctx.clip();
          const sh = Math.sin(t * 0.6 + h.x) * h.r * 0.35 * EX; A.glow(ctx, sx(h.x, h.y) + sh, sy(h.x, h.y) - 6, h.r * EX * 0.55, h.r * EX * 0.16, '#bfeee6', 0.22); ctx.restore();
        }
        ctx.lineWidth = 1.6; for (let i = 0; i < 3; i++) { const ph = (t * 0.35 + i / 3 + h.x * 0.13) % 1; ctx.strokeStyle = 'rgba(130,180,210,' + (0.32 * (1 - ph)).toFixed(2) + ')'; groundCircle(ctx, h.x, h.y, h.r * (0.2 + 0.75 * ph)); ctx.stroke(); }
        for (let i = 0; i < 4; i++) { const a = i * 1.7 + h.x, rr = h.r * (0.25 + 0.4 * ((i * 0.37) % 1)), q = P3(h.x + Math.cos(a + t * 0.12) * rr, h.y + Math.sin(a + t * 0.12) * rr, 0); ctx.fillStyle = 'rgba(232,228,214,0.55)'; ctx.fillRect(q[0] - 3, q[1] - 1.4, 6, 2.8); }
        ctx.strokeStyle = INK; ctx.lineWidth = 2.6; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke(); ctx.strokeStyle = 'rgba(120,170,200,0.4)'; ctx.lineWidth = 1.4; groundCircle(ctx, h.x, h.y, h.r * 0.97); ctx.stroke();
        if (h.boat) drawBoat(h, t);
      } else if (h.type === 'wet') { // wet-floor patch with a yellow caution cone (temporary puddles: no cone, fade as they dry)
        const dry = h.life ? DD.clamp((h.life - h.t) / 1.5, 0, 1) : 1; ctx.save(); ctx.globalAlpha = dry;
        ctx.fillStyle = 'rgba(170,215,240,0.32)'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
        ctx.save(); groundCircle(ctx, h.x, h.y, h.r); ctx.clip(); A.glow(ctx, sx(h.x, h.y) + Math.sin(t * 0.7) * 10, sy(h.x, h.y) - 3, h.r * 30, h.r * 9, '#ffffff', 0.35); ctx.restore();
        ctx.strokeStyle = 'rgba(120,170,200,0.55)'; ctx.lineWidth = 1.4; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke();
        if (!h.nocone) { const c = P3(h.x + h.r * 0.55, h.y - h.r * 0.2, 0); ctx.save(); ctx.translate(c[0], c[1]);
          ctx.fillStyle = '#ffd23a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.lineTo(3, -22); ctx.lineTo(-3, -22); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#141a2e'; ctx.fillRect(-4, -12, 8, 3); ctx.restore(); }
        ctx.restore();
      } else if (h.type === 'cord') { // tangle of extension cords
        ctx.save(); ctx.lineCap = 'round';
        for (let i = 0; i < 5; i++) { ctx.strokeStyle = ['#2a2f36', '#f2eee2', '#1f5f62', '#2a2f36', '#7a2a36'][i]; ctx.lineWidth = 2.2; ctx.beginPath();
          for (let k = 0; k <= 10; k++) { const a = k / 10 * TAU * 1.3 + i * 1.7 + h.x, rr = h.r * (0.25 + 0.65 * ((k * 0.37 + i * 0.21) % 1)), q = P3(h.x + Math.cos(a) * rr, h.y + Math.sin(a) * rr, 0); if (k) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }
          ctx.stroke(); }
        const pq = P3(h.x, h.y + h.r * 0.6, 0); ctx.fillStyle = '#f2eee2'; ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.fillRect(pq[0] - 6, pq[1] - 4, 12, 7); ctx.strokeRect(pq[0] - 6, pq[1] - 4, 12, 7);
        ctx.restore();
      } else if (h.type === 'shred') { // paper-shard spray cone
        const k = h.state === 'tele' ? DD.clamp(h.t / h.tele, 0, 1) : 1, n = 14, pts = [P3(h.x, h.y, 0)];
        for (let i = 0; i <= n; i++) { const a = h.ang - h.arc / 2 + h.arc * i / n; pts.push(P3(h.x + Math.cos(a) * h.len, h.y + Math.sin(a) * h.len, 0)); }
        ctx.fillStyle = h.state === 'tele' ? 'rgba(255,210,60,' + (0.1 + 0.12 * k).toFixed(2) + ')' : 'rgba(245,240,228,0.55)'; poly(ctx, pts); ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 4; poly(ctx, pts); ctx.stroke(); ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 2; poly(ctx, pts); ctx.stroke();
        const o = P3(h.x, h.y, 0); ctx.fillStyle = '#3a3f46'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.fillRect(o[0] - 11, o[1] - 20, 22, 20); ctx.strokeRect(o[0] - 11, o[1] - 20, 22, 20);
        ctx.fillStyle = '#f2eee2'; ctx.fillRect(o[0] - 7, o[1] - 23, 14, 4);
      } else if (h.type === 'tile') { // falling ceiling tile: shadow grows until impact
        const k = DD.clamp(h.t / h.tele, 0, 1), s2 = h.r * (0.4 + 0.6 * k);
        warnRing(h.x, h.y, h.r * 1.25, k);
        ctx.fillStyle = 'rgba(20,26,46,' + (0.15 + 0.4 * k).toFixed(2) + ')'; poly(ctx, [P3(h.x - s2, h.y - s2), P3(h.x + s2, h.y - s2), P3(h.x + s2, h.y + s2), P3(h.x - s2, h.y + s2)]); ctx.fill();
        ctx.strokeStyle = '#ff5a46'; ctx.lineWidth = 2; poly(ctx, [P3(h.x - h.r, h.y - h.r), P3(h.x + h.r, h.y - h.r), P3(h.x + h.r, h.y + h.r), P3(h.x - h.r, h.y + h.r)]); ctx.stroke();
        const z = (1 - k) * 260, q = P3(h.x, h.y, z); ctx.fillStyle = '#e8e4d6'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(q[0], q[1] - 14); ctx.lineTo(q[0] + 28, q[1]); ctx.lineTo(q[0], q[1] + 14); ctx.lineTo(q[0] - 28, q[1]); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (h.type === 'audit') { // IT Auditor: ACCESS DENIED field (slows the player)
        const f = DD.clamp((h.life - h.t) / 0.6, 0, 1), pul = 0.5 + 0.5 * Math.sin(t * 6); ctx.globalAlpha = f;
        ctx.fillStyle = 'rgba(160,40,40,' + (0.16 + 0.06 * pul).toFixed(2) + ')'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
        ctx.setLineDash([6, 5]); ctx.strokeStyle = '#d84a4a'; ctx.lineWidth = 2.4; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke(); ctx.setLineDash([]);
        const q = P3(h.x, h.y, 0); ctx.font = '8px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = INK;
        ctx.strokeText('ACCESS DENIED', q[0], q[1] + 3); ctx.fillStyle = '#ff9e9e'; ctx.fillText('ACCESS DENIED', q[0], q[1] + 3);
        ctx.globalAlpha = 1;
      } else if (h.type === 'debris') {
        const f = DD.clamp((h.life - h.t) / 0.8, 0, 1); ctx.globalAlpha = f;
        ctx.fillStyle = 'rgba(200,196,182,0.75)'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
        for (let i = 0; i < 7; i++) { const a = i * 0.9 + h.x, rr = h.r * ((i * 0.31) % 0.8), q = P3(h.x + Math.cos(a) * rr, h.y + Math.sin(a) * rr, 0); ctx.fillStyle = i % 2 ? '#f2eee2' : '#a8a292'; ctx.fillRect(q[0] - 5, q[1] - 3, 10, 6); }
        ctx.globalAlpha = 1;
      } else if (h.type === 'cable') { // server-cable fire line
        const c = Math.cos(h.ang), s2 = Math.sin(h.ang), hw = h.width / 2, L2 = h.len / 2;
        const pts = [P3(h.x - c * L2 - s2 * hw, h.y - s2 * L2 + c * hw), P3(h.x + c * L2 - s2 * hw, h.y + s2 * L2 + c * hw), P3(h.x + c * L2 + s2 * hw, h.y + s2 * L2 - c * hw), P3(h.x - c * L2 + s2 * hw, h.y - s2 * L2 - c * hw)];
        if (h.state === 'tele') { ctx.fillStyle = 'rgba(255,140,40,' + (0.12 + 0.12 * Math.sin(t * 30)).toFixed(2) + ')'; poly(ctx, pts); ctx.fill(); ctx.strokeStyle = '#ff8a3d'; ctx.setLineDash([10, 8]); ctx.lineWidth = 2.5; poly(ctx, pts); ctx.stroke(); ctx.setLineDash([]); }
        else { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,110,30,' + (0.45 + 0.15 * Math.sin(t * 25)).toFixed(2) + ')'; poly(ctx, pts); ctx.fill(); ctx.restore(); ctx.strokeStyle = INK; ctx.lineWidth = 3; poly(ctx, pts); ctx.stroke(); }
      } else if (h.type === 'coffee') {
        ctx.fillStyle = 'rgba(48,30,20,0.9)'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
        ctx.fillStyle = 'rgba(112,72,44,0.7)'; groundCircle(ctx, h.x - 0.1, h.y - 0.08, h.r * 0.72); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.1)'; groundCircle(ctx, h.x - 0.35, h.y - 0.25, h.r * 0.25); ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 2.4; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke();
      } else if (h.type === 'alarm') {
        const T0 = THEMES[h.theme || 'fire'];
        if (h.state === 'tele') {
          const k = DD.clamp(h.t / h.tele, 0, 1);
          ctx.fillStyle = 'rgba(' + T0.tele + ',0.12)'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
          ctx.fillStyle = 'rgba(' + T0.tele + ',' + (0.2 + 0.18 * Math.sin(t * 30)).toFixed(2) + ')'; groundCircle(ctx, h.x, h.y, h.r * k); ctx.fill();
          ctx.strokeStyle = INK; ctx.lineWidth = 6; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke(); ctx.strokeStyle = T0.edge; ctx.lineWidth = 3; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(' + T0.act + ',' + (0.4 + 0.15 * Math.sin(t * 25)).toFixed(2) + ')'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
          ctx.fillStyle = 'rgba(' + T0.core + ',0.55)'; groundCircle(ctx, h.x, h.y, h.r * 0.55); ctx.fill();
          ctx.strokeStyle = INK; ctx.lineWidth = 6; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke(); ctx.strokeStyle = T0.rim; ctx.lineWidth = 3; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke();
          if (h.theme === 'sonic') for (let i = 0; i < 3; i++) { const ph = (t * 1.6 + i / 3) % 1; ctx.strokeStyle = 'rgba(' + T0.core + ',' + (0.8 * (1 - ph)).toFixed(2) + ')'; ctx.lineWidth = 3; groundCircle(ctx, h.x, h.y, h.r * (0.25 + 0.75 * ph)); ctx.stroke(); }
          for (let i = 0; i < 6; i++) { const a = i * 1.05 + t * 2, rr = h.r * (0.2 + 0.7 * ((t * 1.3 + i * 0.17) % 1)); ctx.fillStyle = T0.spark; const p = P3(h.x + Math.cos(a) * rr, h.y + Math.sin(a) * rr, 8 + 18 * ((t * 1.3 + i * 0.17) % 1)); ctx.fillRect(p[0], p[1], 3, 3); }
        }
      } else if (h.type === 'scald') {
        const fade = DD.clamp((h.life - h.t) / 0.6, 0, 1);
        ctx.fillStyle = 'rgba(255,110,40,' + (0.32 * fade + 0.08 * Math.sin(t * 12)).toFixed(2) + ')'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
        ctx.strokeStyle = 'rgba(255,170,80,' + (0.9 * fade).toFixed(2) + ')'; ctx.lineWidth = 2.5; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke();
      } else if (h.type === 'lane') {
        const W = DD.world, len = h.axis === 'x' ? W.w : W.h, hw = h.width / 2;
        const pts = h.axis === 'x' ? [P3(0, h.pos - hw), P3(len, h.pos - hw), P3(len, h.pos + hw), P3(0, h.pos + hw)] : [P3(h.pos - hw, 0), P3(h.pos + hw, 0), P3(h.pos + hw, len), P3(h.pos - hw, len)];
        ctx.fillStyle = h.state === 'tele' ? 'rgba(255,200,40,' + (0.12 + 0.14 * Math.sin(t * 28)).toFixed(2) + ')' : 'rgba(255,200,40,0.1)'; poly(ctx, pts); ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 5; poly(ctx, pts); ctx.stroke(); ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 2.5; ctx.setLineDash([12, 9]); poly(ctx, pts); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }

  function drawLaneBlades() {
    for (const h of DD.hazards.list) {
      if (h.type !== 'lane' || h.state !== 'sweep') continue;
      const hw = h.width / 2, bx = h.bx, z = 34, cx = h.axis === 'x' ? bx : h.pos, cy = h.axis === 'x' ? h.pos : bx, a = h.axis === 'x' ? [0.9, hw] : [hw, 0.9];
      ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.lineJoin = 'round';
      ctx.fillStyle = '#7d8790'; poly(ctx, [P3(cx + a[0], cy - a[1], z), P3(cx + a[0], cy + a[1], z), P3(cx + a[0], cy + a[1], 0), P3(cx + a[0], cy - a[1], 0)]); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#a9b3bb'; poly(ctx, [P3(cx - a[0], cy + a[1], z), P3(cx + a[0], cy + a[1], z), P3(cx + a[0], cy + a[1], 0), P3(cx - a[0], cy + a[1], 0)]); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd35a'; poly(ctx, [P3(cx - a[0], cy - a[1], z), P3(cx + a[0], cy - a[1], z), P3(cx + a[0], cy + a[1], z), P3(cx - a[0], cy + a[1], z)]); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#2a2f33'; ctx.lineWidth = 3; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(...P3(cx + (h.axis === 'x' ? 0 : i * 0.2), cy + (h.axis === 'x' ? i * 0.2 : 0), z)); ctx.lineTo(...P3(cx + (h.axis === 'x' ? 0.3 : i * 0.2 + 0.3), cy + (h.axis === 'x' ? i * 0.2 + 0.3 : 0), z)); ctx.stroke(); }
    }
  }

  function drawExit(X) {
    const T = DD.game.time, x = sx(X.x, X.y), y = sy(X.x, X.y), p = 0.5 + 0.5 * Math.sin(T * 4), k = Math.min(1, X.t * 2);
    ctx.save(); ctx.translate(x, y);
    A.glow(ctx, 0, 0, 120, 60, '#ffd35a', 0.45 * k);
    ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(0, 0, 0, -150); g.addColorStop(0, 'rgba(255,216,110,' + (0.55 * k) + ')'); g.addColorStop(1, 'rgba(255,216,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 54, 27, 0, 0, TAU); ctx.lineTo(40, -150); ctx.lineTo(-40, -150); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#ffd35a'; ctx.lineWidth = 3 + p * 2; ctx.beginPath(); ctx.ellipse(0, 0, 50 + p * 4, 25 + p * 2, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 0, 36, 18, 0, 0, TAU * Math.min(1, X.in / 0.35 + 0.001)); ctx.stroke();
    ctx.font = '700 22px Oswald, "Arial Narrow", Impact, sans-serif'; ctx.textAlign = 'center'; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeText(X.label || 'EXIT', 0, -62 - p * 4); ctx.fillStyle = '#ffe9a0'; ctx.fillText(X.label || 'EXIT', 0, -62 - p * 4);
    ctx.restore();
  }
  function drawExitArrow() {
    const X = DD.game.exit; if (!X) return;
    const z = iso.zoom, px = (sx(X.x, X.y) - iso.camSX) * z + vw / 2, py = (sy(X.x, X.y) - iso.camSY) * z + vh / 2, m = 60;
    if (px > m && px < vw - m && py > m && py < vh - m) return;
    const ax = DD.clamp(px, m, vw - m), ay = DD.clamp(py, m, vh - 140), a = Math.atan2(py - vh / 2, px - vw / 2);
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(a); ctx.globalAlpha = 0.65 + 0.35 * Math.sin(DD.game.time * 6);
    ctx.fillStyle = '#ffd35a'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -12); ctx.lineTo(-4, 0); ctx.lineTo(-10, 12); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
  }
  function drawMarkers() {
    for (const m of DD.director.markers) {
      const k = 1 - m.t / m.T;
      ctx.strokeStyle = INK; ctx.lineWidth = 5; groundCircle(ctx, m.x, m.y, 0.9 * (1.2 - 0.3 * k)); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,90,70,' + (0.4 + 0.5 * k).toFixed(2) + ')'; ctx.lineWidth = 2.5; groundCircle(ctx, m.x, m.y, 0.9 * (1.2 - 0.3 * k)); ctx.stroke();
      ctx.fillStyle = 'rgba(255,90,70,' + (0.12 + 0.28 * k).toFixed(2) + ')'; groundCircle(ctx, m.x, m.y, 0.9 * k); ctx.fill();
    }
  }

  // Telegraphs: red dashed warning that marches while the wind-up builds, then snaps to a solid amber ring
  // (with an ink outline and a bright inner line) for the last 30% before the impact frame resolves.
  function warnStyle(p, soft) {
    const late = p >= 0.7;
    return { late, fill: soft ? '201,162,255' : late ? '255,170,40' : '230,50,40', edge: soft ? '#c9a2ff' : late ? '#ffb020' : '#e03a2c', hi: late ? '#fff0b0' : '#ff9a80' };
  }
  R.warnRing = (c, x, y, r, p, soft) => { const o = ctx; ctx = c; warnRing(x, y, r, p, soft); ctx = o; };
  function warnRing(x, y, r, p, soft) {
    const st = warnStyle(p, soft), t = DD.game.time;
    ctx.fillStyle = 'rgba(' + st.fill + ',0.12)'; groundCircle(ctx, x, y, r); ctx.fill();
    ctx.fillStyle = 'rgba(' + st.fill + ',' + (0.2 + p * 0.28).toFixed(2) + ')'; groundCircle(ctx, x, y, r * p); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(10,12,16,0.7)'; groundCircle(ctx, x, y, r); ctx.stroke();
    if (!st.late) { ctx.setLineDash([12, 8]); ctx.lineDashOffset = -t * 40; }
    ctx.lineWidth = 3; ctx.strokeStyle = st.edge; groundCircle(ctx, x, y, r); ctx.stroke(); ctx.setLineDash([]);
    if (st.late) { ctx.lineWidth = 1.4; ctx.strokeStyle = st.hi; groundCircle(ctx, x, y, r - 0.08); ctx.stroke(); }
  }
  function drawTele(t) {
    const p = DD.clamp(t.t / t.T, 0, 1), st = warnStyle(p, t.soft), col = st.fill, edge = st.edge;
    const outline = (pts) => {
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(10,12,16,0.7)'; poly(ctx, pts); ctx.stroke();
      if (!st.late) { ctx.setLineDash([12, 8]); ctx.lineDashOffset = -DD.game.time * 40; }
      ctx.lineWidth = 2.5; ctx.strokeStyle = edge; poly(ctx, pts); ctx.stroke(); ctx.setLineDash([]);
    };
    if (t.kind === 'line') {
      const full = rectPts(t.x, t.y, t.ang, t.len, t.w);
      ctx.fillStyle = 'rgba(' + col + ',0.14)'; poly(ctx, full); ctx.fill();
      ctx.fillStyle = 'rgba(' + col + ',' + (0.28 + p * 0.3).toFixed(2) + ')'; poly(ctx, rectPts(t.x, t.y, t.ang, t.len * p, t.w)); ctx.fill(); outline(full);
    } else if (t.kind === 'circle') {
      warnRing(t.x, t.y, t.r, p, t.soft);
    } else if (t.kind === 'cone') {
      const full = sector(t.x, t.y, t.ang, t.range, t.arc, 0, 1, 0.3);
      ctx.fillStyle = 'rgba(' + col + ',0.13)'; poly(ctx, full); ctx.fill();
      ctx.fillStyle = 'rgba(' + col + ',' + (0.22 + p * 0.3).toFixed(2) + ')'; poly(ctx, sector(t.x, t.y, t.ang, t.range * p, t.arc, 0, 1, 0.3)); ctx.fill(); outline(full);
    }
  }

  function drawTethers() {
    ctx.lineCap = 'round'; ctx.setLineDash([7, 6]);
    for (const e of DD.enemies.list) {
      if (e.dead || !e.tethers) continue;
      for (const t of e.tethers) { const a = [sx(e.x, e.y), sy(e.x, e.y) - 56], b = [sx(t.x, t.y), sy(t.x, t.y) - 34]; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.strokeStyle = '#c9a2ff'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    }
    ctx.setLineDash([]);
  }

  // ── particles / flashes / floats ─────────────────────────────────────────
  function drawFx() {
    const F = DD.fx;
    for (const r of F.rings) {
      const k = 1 - r.life / r.max, rad = r.r0 + (r.r1 - r.r0) * k;
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = 'rgba(10,12,16,0.6)'; ctx.lineWidth = r.width + 3; groundCircle(ctx, r.x, r.y, rad); ctx.stroke();
      ctx.strokeStyle = r.color; ctx.lineWidth = r.width; groundCircle(ctx, r.x, r.y, rad); ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.lineCap = 'round';
    for (const p of F.parts) {
      const k = p.life / p.max, x = sx(p.x, p.y), y = sy(p.x, p.y) - p.z;
      ctx.globalAlpha = Math.min(1, k * 1.6);
      if (p.streak) {
        const vxs = (p.vx - p.vy) * 32, vys = (p.vx + p.vy) * 16 - p.vz; ctx.strokeStyle = p.color; ctx.lineWidth = p.size; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - vxs * 0.045, y - vys * 0.045); ctx.stroke();
      } else if (p.steam) { ctx.globalAlpha = 0.42 * k; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x + Math.sin(p.life * 9 + p.x) * 3, y, p.size * (2 - k), 0, TAU); ctx.fill(); }
      else if (p.round) { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, p.size * (p.g ? 1 : 1.4 - k * 0.6), 0, TAU); ctx.fill(); }
      else { ctx.fillStyle = p.color; ctx.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size); }
    }
    ctx.globalAlpha = 1;
    for (const f of F.flashes) { // starburst
      const k = f.life / f.max, S = f.size * (1.1 + 0.4 * (1 - k)), x = sx(f.x, f.y), y = sy(f.x, f.y) - f.z, n = 8;
      ctx.save(); ctx.translate(x, y); ctx.rotate(f.rot); ctx.globalAlpha = Math.min(1, k * 1.5);
      for (const [sc, col] of [[1, f.color], [0.55, '#ffffff']]) { ctx.fillStyle = col; ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, r = (i % 2 ? 0.28 : 1) * S * sc * (i % 4 === 0 ? 1.25 : 0.85); ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.8); } ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    for (const q of F.sprites) { const k = q.life / q.max; blit(q.key, sx(q.x, q.y), sy(q.x, q.y) - q.z, q.scale * (1.15 - 0.25 * k), q.rot, Math.min(1, k * 2.2)); }
    for (const p of F.sheets) { // paper flurry: sheets tumble (squash on one axis to fake the flip)
      const x = sx(p.x, p.y), y = sy(p.x, p.y) - p.z, im = uim('fx_paper' + p.k); if (!im) continue;
      ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(p.rot); ctx.scale(0.5, 0.5 * (p.z > 0 ? 0.35 + 0.65 * Math.abs(Math.cos(p.ph)) : 0.55));
      ctx.globalAlpha = Math.min(1, p.life * 2); ctx.drawImage(im, -im.width / 2, -im.height / 2); ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.globalAlpha = 1;
  }

  function star5(x, y, r) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } ctx.closePath(); ctx.fill(); }
  function drawFloats() {
    for (const c of DD.fx.callouts) { // WHACK! / THUD!: overshoot pop, hold, fade
      const k = c.t / c.T, pop = k < 0.18 ? 0.6 + (k / 0.18) * 0.75 : 1.35 - Math.min(0.35, (k - 0.18) * 1.4), x = sx(c.x, c.y), y = sy(c.x, c.y) - c.z, a = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
      if (c.text) { // custom word (RING!, COUNTER!) on the burst
        blit('fx_burst', x, y, c.scale * pop * 1.2, c.rot, a * 0.9);
        ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(c.rot); ctx.font = '700 ' + Math.round(17 * c.scale * pop) + 'px Oswald, Impact, sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
        ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.strokeText(c.text, 0, 6); ctx.fillStyle = '#ffd35a'; ctx.fillText(c.text, 0, 6); ctx.restore();
      } else blit(c.key, x, y, c.scale * pop * 0.8, c.rot, a);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (const f of DD.fx.floats) {
      const k = f.t / f.T, x = sx(f.x, f.y), y = sy(f.x, f.y) - f.z - 40, pop = 1 + Math.max(0, 0.35 - k * 1.2);
      ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      ctx.font = '700 ' + Math.round(f.size * pop) + 'px Oswald, "Arial Narrow", Impact, sans-serif';
      ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeText(f.text, x, y); ctx.fillStyle = f.color; ctx.fillText(f.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  function drawReticle() {
    const P = DD.player, m = P.mouseW;
    if (P.dead || DD.game.state !== 'run' || !DD.input.mouseIn) return;
    ctx.strokeStyle = INK; ctx.lineWidth = 5; groundCircle(ctx, m.x, m.y, 0.3); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,211,122,0.95)'; ctx.lineWidth = 2.4; groundCircle(ctx, m.x, m.y, 0.3); ctx.stroke();
    ctx.fillStyle = '#ffd37a'; groundCircle(ctx, m.x, m.y, 0.07); ctx.fill();
  }

  function drawHitboxes() {
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#4fff7a'; groundCircle(ctx, DD.player.x, DD.player.y, DD.player.r); ctx.stroke();
    ctx.strokeStyle = '#ff4a3d'; for (const e of DD.enemies.list) { groundCircle(ctx, e.x, e.y, e.r); ctx.stroke(); }
    ctx.strokeStyle = '#ffd35a'; for (const p of DD.combat.projs) { groundCircle(ctx, p.x, p.y, p.r); ctx.stroke(); }
    ctx.strokeStyle = '#7fd0ff'; for (const o of DD.world.obstacles) { poly(ctx, [P3(o.x, o.y), P3(o.x + o.w, o.y), P3(o.x + o.w, o.y + o.h), P3(o.x, o.y + o.h)]); ctx.stroke(); }
    const W = DD.world, e = W.edge; ctx.strokeStyle = '#ffffff'; ctx.setLineDash([6, 6]); poly(ctx, [P3(e, e), P3(W.w - e, e), P3(W.w - e, W.h - e), P3(e, W.h - e)]); ctx.stroke(); ctx.setLineDash([]);
  }

  // additive light: everything that should look like it emits
  function drawGlows() {
    const P = DD.player, F = DD.fx, gl = (wx, wy, zp, rx, ry, col, a) => A.glow(ctx, sx(wx, wy), sy(wx, wy) - zp, rx, ry, col, a);
    ctx.globalCompositeOperation = 'lighter';
    if (!P.dead) gl(P.x, P.y, 26, 190, 120, '#ffc86a', 0.1 + (P.swing ? 0.1 : 0) + (P.state === 'dash' ? 0.1 : 0));
    for (const e of DD.enemies.list) {
      if (e.dead || e.spawnT > 0) continue;
      if (e.burnT > 0) gl(e.x, e.y, e.def.hgt * 0.4, 50, 50, '#ff9a3d', 0.4);
      if (e.shield > 0) gl(e.x, e.y, e.def.hgt * 0.5, 60, 60, '#8fe8ff', 0.25);
      if (e.state === 'windup' || e.state === 'cwind' || e.state === 'cast') gl(e.x, e.y, e.def.hgt * 0.5, 55, 55, e.state === 'cast' ? '#c9a2ff' : '#ff4a3d', 0.22);
    }
    for (const p of DD.combat.projs) { if (p.hideT > p.t) continue; if (p.friendly) gl(p.x, p.y, 20, 36, 36, '#ffd37a', 0.6); else if (p.look === 'crt') gl(p.x, p.y, 18, 34, 34, '#f0e6c8', 0.35); else gl(p.x, p.y, 18, 52, 52, '#ff4fb0', 0.85); }
    for (const h of DD.hazards.list) {
      if (h.type === 'alarm' && h.state === 'active') gl(h.x, h.y, 0, h.r * EX * 1.5, h.r * EX * 0.75, THEMES[h.theme || 'fire'].glow, 0.35);
      else if (h.type === 'scald') gl(h.x, h.y, 0, h.r * EX * 1.4, h.r * EX * 0.7, '#ff7a2a', 0.25 * DD.clamp((h.life - h.t) / 0.6, 0, 1));
      else if (h.type === 'lane' && h.state === 'sweep') gl(h.axis === 'x' ? h.bx : h.pos, h.axis === 'x' ? h.pos : h.bx, 16, 90, 70, '#ffd35a', 0.5);
    }
    for (const m of DD.director.markers) gl(m.x, m.y, 0, 70, 36, '#ff5a46', 0.2 * (1 - m.t / m.T));
    for (const o of DD.world.obstacles) {
      const cxo = o.x + o.w / 2, cyo = o.y + o.h / 2, tt = DD.game.time, fl = 0.85 + 0.15 * Math.sin(tt * 2 + cxo), K = o.kind, zb = o.zb || 0;
      if (K === 'pod') gl(cxo, cyo, 30 + zb, 60, 34, '#7fe8a8', 0.16 * fl);
      else if (K === 'plate' && o.gate) gl(cxo, cyo, 46, 18, 12, o.open ? '#4ad68a' : '#ff4a3d', 0.25);
      else if (K === 'turnstile') gl(cxo, cyo, 28 + zb, 22, 16, o.open ? '#4ad68a' : '#ff4a3d', 0.3);
      else if (o.fx) gl(cxo, cyo, (o.z || 40) + 16 + zb, 30, 30, { toner: '#c9ccd2', shock: '#7fe8ff', puddle: '#8fc4d8', fire: '#ff8a3d' }[o.fx] || '#f4f0e4', (o.fx === 'paperstorm' ? 0.08 : 0.3) * fl);
    }
    for (const l of ground.lamps || []) { const v = lampLevel(l, DD.game.time); if (v > 0.03) A.glow(ctx, l.x, l.y, l.rx, l.ry, l.col, l.a * v); }
    for (const f of F.flashes) gl(f.x, f.y, f.z, f.size * 2.4, f.size * 2.4, f.color, 0.55 * (f.life / f.max));
    ctx.globalCompositeOperation = 'source-over';
  }


  // ── shrinking-floor containment edge: hazard trim, energy line, colour shifts amber -> crimson with depth ──
  function drawBoundary() {
    const W = DD.world, e = W.edge;
    ctx.save(); ctx.fillStyle = 'rgba(20,24,32,0.10)';
    poly(ctx, [P3(W.w - e, 0), P3(W.w, 0), P3(W.w, W.h), P3(W.w - e, W.h)]); ctx.fill();
    poly(ctx, [P3(0, W.h - e), P3(W.w - e, W.h - e), P3(W.w - e, W.h), P3(0, W.h)]); ctx.fill();
    ctx.restore();
  }

  // ── per-floor mood: lightmap tint + drifting atmosphere ───────────────────
  // office-life lighting: bright, warm daylight + fluorescent; each floor rolls one of its variants per visit
  const MOOD = {
    set: { n: 10, v: [ // set pieces are painted already lit: only a breath of ambience on top
      { nm: 'As Painted', amb: '24,28,36', a: 0.02, grade: '#ffffff', ga: 0, fog: '#ffffff', fogA: 0.015, mote: '#fff8e0' }] },
    styx: { n: 22, v: [
      { nm: 'Morning Sun', amb: '40,30,18', a: 0.08, grade: '#fff1d2', ga: 0.5, fog: '#fff0c0', fogA: 0.05, mote: '#fff8e0' },
      { nm: 'Bright Lobby', amb: '24,28,36', a: 0.08, grade: '#eef4ff', ga: 0.4, fog: '#ffffff', fogA: 0.04, mote: '#ffffff' }] },
    bullpen: { n: 18, v: [
      { nm: 'Overcast Fluorescent', amb: '22,28,36', a: 0.11, grade: '#eef3ff', ga: 0.4, fog: '#f4f8ff', fogA: 0.03, mote: '#ffffff' },
      { nm: 'Midday', amb: '36,30,20', a: 0.09, grade: '#fff3dc', ga: 0.45, fog: '#fff2d0', fogA: 0.04, mote: '#fff8e0' }] },
    callcenter: { n: 18, v: [
      { nm: 'Afternoon', amb: '44,28,22', a: 0.12, grade: '#ffe6cc', ga: 0.5, fog: '#ffe0b8', fogA: 0.04, mote: '#ffeed8' },
      { nm: 'Screen Glow', amb: '30,24,40', a: 0.13, grade: '#f0e6ff', ga: 0.4, fog: '#efe2ff', fogA: 0.03, mote: '#f4ecff' }] },
    tartarus: { n: 18, v: [
      { nm: 'Storm Skyline', amb: '20,24,40', a: 0.16, grade: '#e2e8ff', ga: 0.4, fog: '#e8eeff', fogA: 0.03, mote: '#ffffff' },
      { nm: 'Golden Hour', amb: '48,28,14', a: 0.12, grade: '#ffe2b8', ga: 0.55, fog: '#ffd8a0', fogA: 0.05, mote: '#fff0d0' }] },
  };
  let curMood = Object.assign({ n: 30 }, MOOD.bullpen.v[0]);
  R.moodName = '';
  function pickMood(id) { const m = MOOD[id] || MOOD.bullpen; curMood = Object.assign({ n: m.n, ember: m.ember }, m.v[Math.floor(DD.rand() * m.v.length)]); R.moodName = curMood.nm; }
  // flickering fixtures: dying tubes stutter, screens pulse and glitch
  function lampLevel(l, t) {
    if (l.kind === 'screen' || l.kind === 'redscreen') return Math.max(0.1, 0.78 + 0.22 * Math.sin(t * 3 + l.ph) * Math.sin(t * 7.3 + l.ph) - (((t * 0.9 + l.ph) % 6) < 0.07 ? 0.55 : 0));
    const bad = l.kind === 'bad', cyc = (t + l.ph) % (bad ? 5.5 : 23);
    if (cyc < (bad ? 0.7 : 0.35)) return Math.sin(t * 95 + l.ph) > 0 ? 1 : 0.12;
    return 1 - (bad ? 0.1 : 0.02) * Math.sin(t * 40 + l.ph);
  }
  let grainPat = null;
  function grain() {
    if (!grainPat) { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), d = g.createImageData(128, 128); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); grainPat = ctx.createPattern(c, 'repeat'); }
    return grainPat;
  }
  let AM = [], amFor = null;
  function atmosInit(W) {
    const m = curMood; AM = [];
    for (let i = 0; i < m.n; i++) AM.push({ x: DD.rr(1, W.w - 1), y: DD.rr(1, W.h - 1), z: DD.rr(5, 110), vx: DD.rr(-0.25, 0.25), vy: DD.rr(-0.25, 0.25), vz: m.ember ? DD.rr(14, 40) : DD.rr(-3, 6), s: DD.rr(1, 2.4), ph: DD.rand() * 6.28, fog: i < 6 });
    amFor = W.def.id + ':' + W.w;
  }
  function drawAtmos() {
    const W = DD.world, m = curMood, dt = R.dt, t = DD.game.time;
    if (amFor !== W.def.id + ':' + W.w) atmosInit(W);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const p of AM) {
      p.x += (p.vx + Math.sin(t * 0.4 + p.ph) * 0.12) * dt; p.y += (p.vy + Math.cos(t * 0.35 + p.ph) * 0.12) * dt; p.z += p.vz * dt;
      if (p.z > 130 || p.z < 0 || p.x < 1 || p.y < 1 || p.x > W.w - 1 || p.y > W.h - 1) { p.x = DD.rr(1.5, W.w - 1.5); p.y = DD.rr(1.5, W.h - 1.5); p.z = m.ember ? DD.rr(0, 8) : DD.rr(5, 110); }
      const x = sx(p.x, p.y), y = sy(p.x, p.y) - p.z;
      if (p.fog) { A.glow(ctx, x, y + p.z * 0.8, 190, 70, m.fog, m.fogA * (0.7 + 0.3 * Math.sin(t * 0.5 + p.ph))); continue; }
      const tw = 0.5 + 0.5 * Math.sin(t * (m.ember ? 7 : 1.7) + p.ph);
      ctx.globalAlpha = (m.ember ? 0.9 : 0.5) * tw * Math.min(1, p.z / 14, (130 - p.z) / 30); ctx.fillStyle = m.mote;
      ctx.fillRect(x - p.s / 2, y - p.s / 2, p.s, p.s);
      if (p.s > 1.9) { ctx.globalAlpha *= 0.3; ctx.fillRect(x - p.s, y - p.s, p.s * 2, p.s * 2); }
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // soft contact shadow + cast shadow for every obstacle, painted on the floor under the depth-sorted pass
  function drawObstacleShadows() {
    for (const o of DD.world.obstacles) {
      if (o.kind === 'stanchions' || o.set) continue; // set-piece props carry the shadows they were painted with
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2, z = o.kind === 'sprite' ? Math.min(60, (DD.decor.sprite(o.spr) || { d: { h: 40 } }).d.h * 0.6) : o.kind === 'railing' ? 24 : o.z || 30;
      const glass = o.kind === 'pod' || o.kind === 'glasswall' || o.kind === 'railing';
      ctx.save(); if (o.zb) ctx.translate(0, -o.zb);
      A.glow(ctx, sx(cx, cy) + 2, sy(cx, cy) + 4, (o.w + o.h) * 20 + 16, (o.w + o.h) * 10 + 8, '#000000', glass ? 0.18 : 0.42);
      const L = z / 44, ox = L * 0.95, oy = L * 0.3, x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
      const c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      ctx.beginPath();
      for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; ctx.moveTo(...P3(a[0], a[1])); ctx.lineTo(...P3(b[0], b[1])); ctx.lineTo(...P3(b[0] + ox, b[1] + oy)); ctx.lineTo(...P3(a[0] + ox, a[1] + oy)); ctx.closePath(); }
      ctx.fillStyle = 'rgba(10,14,30,' + (glass ? 0.08 : 0.2) + ')'; ctx.fill();
      ctx.restore();
    }
  }

  // ── lightmap: dark indigo ambience with holes punched for everything that should be lit ──
  let lc = null, lg = null, lspr = null;
  function lightSprite() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,0.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return c;
  }
  function drawLightmap() {
    const S = 0.5, w = Math.ceil(vw * S), h = Math.ceil(vh * S), P = DD.player, n = DD.game.floorN || 1;
    if (!lc) { lc = document.createElement('canvas'); lg = lc.getContext('2d'); lspr = lightSprite(); }
    if (lc.width !== w || lc.height !== h) { lc.width = w; lc.height = h; }
    lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1; lg.clearRect(0, 0, w, h);
    const mood = curMood; lg.fillStyle = 'rgba(' + mood.amb + ',' + Math.min(0.3, mood.a + (DD.world.def && DD.world.def.set ? 0 : n * 0.006)).toFixed(3) + ')'; lg.fillRect(0, 0, w, h);
    lg.globalCompositeOperation = 'destination-out';
    const z = iso.zoom * S;
    const L = (wx, wy, zp, rad, a) => { // rad in world-ish screen px (pre-zoom)
      const x = (sx(wx, wy) - iso.camSX) * z + w / 2, y = (sy(wx, wy) - (zp || 0) - iso.camSY) * z + h / 2, r = rad * z;
      lg.globalAlpha = a; lg.drawImage(lspr, x - r, y - r * 0.8, r * 2, r * 1.6);
    };
    if (!P.dead) L(P.x, P.y, 20, 330, 0.95);
    for (const e of DD.enemies.list) if (!e.dead) L(e.x, e.y, 30, e.def.role === 'Elite' ? 190 : 110, 0.8);
    for (const p of DD.combat.projs) L(p.x, p.y, 18, 120, 0.9);
    if (DD.game.exit) { const X = DD.game.exit, x = (sx(X.x, X.y) - iso.camSX) * z + w / 2, y = (sy(X.x, X.y) - iso.camSY) * z + h / 2, r = 200 * z; lg.globalAlpha = 0.9; lg.drawImage(lspr, x - r, y - r * 0.8, r * 2, r * 1.6); }
    for (const l of ground.lamps || []) { const v = lampLevel(l, DD.game.time); if (v > 0.03) { const x = (l.x - iso.camSX) * z + w / 2, y = (l.y - iso.camSY) * z + h / 2, r = l.rx * 1.9 * z; lg.globalAlpha = 0.6 * v; lg.drawImage(lspr, x - r, y - r * 0.8, r * 2, r * 1.6); } }
    for (const o of DD.world.obstacles) if (o.kind === 'pod' || o.kind === 'table' || o.kind === 'counter') L(o.x + o.w / 2, o.y + o.h / 2, 30 + (o.zb || 0), 150, 0.5);
    for (const h of DD.hazards.list) { if (h.type === 'lane') L(h.axis === 'x' ? h.bx : h.pos, h.axis === 'x' ? h.pos : h.bx, 16, 200, 0.9); else if (h.type === 'cable' || h.type === 'shred') L(h.x, h.y, 0, 160, 0.6); else if (h.r && (h.type === 'alarm' || h.type === 'scald' || h.type === 'cloud')) L(h.x, h.y, 0, h.r * EX * 1.6, 0.8); }
    for (const m of DD.director.markers) L(m.x, m.y, 0, 130, 0.5);
    for (const f of DD.fx.flashes) L(f.x, f.y, f.z, f.size * 5, 0.8 * (f.life / f.max));
    // a few static pools so the room has its own pockets of light
    const W = DD.world, cx = W.w / 2, cy = W.h / 2; L(cx, cy, 0, 420, 0.4);
    lg.globalAlpha = 1; lg.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true; ctx.drawImage(lc, 0, 0, w, h, 0, 0, vw, vh);
  }

  // ── title backdrop: the lobby at five o'clock, sunset through the glass, rain on the windows ──
  const rain = [];
  function drawDusk() {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#e0a070'; ctx.fillRect(0, 0, vw, vh);           // warm 5 PM cast
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.22; ctx.fillStyle = '#283850'; ctx.fillRect(0, 0, vw, vh * 0.18); ctx.fillRect(0, vh * 0.86, vw, vh * 0.14); // dusk bands, no gradients
    ctx.globalAlpha = 1;
    if (!rain.length) for (let i = 0; i < 140; i++) rain.push({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 0.8 });
    ctx.fillStyle = 'rgba(190,210,232,0.38)';
    for (const d of rain) { d.y += 0.012 * d.s; d.x += 0.003 * d.s; if (d.y > 1) { d.y -= 1; d.x = Math.random(); } const x = Math.round(d.x * vw), y = Math.round(d.y * vh); for (let k = 0; k < 6; k++) ctx.fillRect(x + k, y + k * 3, 1, 3); }
    ctx.restore();
  }

  // ── supplies on the carpet, thermos lobs, Stevie, F prompts ───────────────
  function drawPickup(p) {
    const T = DD.game.time, x = sx(p.x, p.y), y = sy(p.x, p.y), b = Math.sin(T * 3 + p.v) * 4, pu = 0.5 + 0.5 * Math.sin(T * 5 + p.v);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x, y, 16, 8, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(10,12,16,0.7)'; ctx.lineWidth = 5; groundCircle(ctx, p.x, p.y, 0.62); ctx.stroke();
    ctx.strokeStyle = p.kind === 'weapon' ? '#ffd35a' : '#7fd0ff'; ctx.lineWidth = 2 + pu; groundCircle(ctx, p.x, p.y, 0.62); ctx.stroke();
    A.glow(ctx, x, y - 26 + b, 30, 22, p.kind === 'weapon' ? '#ffd35a' : '#7fd0ff', 0.25 + 0.15 * pu);
    const info = DD.loot.info(p.kind, p.id);
    blit(info.icon, x, y - 28 + b, 0.62, Math.sin(T * 2 + p.v) * 0.15);
    if ((T * 2 + p.v) % 3 < 0.25) blit('fx_spark', x + 12, y - 44 + b, 0.35);
  }
  function drawLob(l) {
    const k = DD.clamp(l.t / l.T, 0, 1), wx = l.x0 + (l.x1 - l.x0) * k, wy = l.y0 + (l.y1 - l.y0) * k, z = 26 + 70 * 4 * k * (1 - k);
    const gx = sx(wx, wy), gy = sy(wx, wy);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(gx, gy, 9, 4.5, 0, 0, TAU); ctx.fill();
    blit('w_thermos', gx, gy - z, 0.42, l.spin + k * 9);
    if (DD.rand() < 0.5) DD.fx.steam(wx, wy, 1, z);
  }
  function drawLobTargets() {
    for (const l of DD.combat.lobs) {
      const k = DD.clamp(l.t / l.T, 0, 1);
      ctx.save(); ctx.setLineDash([8, 6]); ctx.lineDashOffset = -DD.game.time * 30; ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,240,210,' + (0.4 + 0.5 * k).toFixed(2) + ')';
      groundCircle(ctx, l.x1, l.y1, l.u.radius); ctx.stroke(); ctx.restore();
    }
  }
  // Stevie stands inside the booth art. The booth sprite carries his mark (propData.burgerjoint.cook, from build_ui.py):
  // [head x, head top y, counter line y, full height] in sprite pixels. His frames are full-body, aligned on the head;
  // he is scaled to that full height and cut at the counter line, so the booth's counter hides his legs.
  // a set piece paints the counter into the plate: Stevie stands at def.cook (plate px: centre x, head top, full height h)
  // and is cut off at the counter top (cut), drawn first so everything in the room is in front of him
  function drawSetCook(c, im, key, at) {
    const org = DD.setArt[DD.world.def.set].origin, T = DD.game.time, sc = at.h / im.height, w = im.width * sc;
    const bx = at.x - org[0] + (c.state === 'wipe' ? Math.sin(T * 6) * 1.5 : 0), headY = at.top - org[1] + (c.state === 'idle' ? Math.sin(T * 2) * 0.6 : 0);
    const cropH = Math.min(im.height, (at.cut - at.top) / sc), k = sc * iso.zoom * dpr, sm = devArt(key, k);
    if (sm) {
      const D = iso.zoom * dpr, chp = Math.min(sm.height, Math.round(cropH * k));
      ctx.drawImage(sm, 0, 0, sm.width, chp, Math.round((bx - w / 2) * D) / D, Math.round(headY * D) / D, sm.width / D, chp / D);
    } else ctx.drawImage(im, 0, 0, im.width, cropH, Math.round(bx - w / 2), Math.round(headY), w, cropH * sc);
    c.head = [bx, headY];
  }
  function drawCook() {
    const B = DD.breakroom, c = B.cook, spot = B.cookSpot(); if (!c || !spot) return;
    const im = uim('cook_' + c.state) || uim('cook_idle'); if (!im) return;
    const Wd = DD.world.def; if (Wd && Wd.set && Wd.cook) return drawSetCook(c, im, uim('cook_' + c.state) ? 'cook_' + c.state : 'cook_idle', Wd.cook);
    const o = spot.o, S = DD.decor.sprite(o.spr), at = S && S.d.cook; if (!at) return;
    const T = DD.game.time, fx = sx(o.x + o.w, o.y + o.h), fy = sy(o.x + o.w, o.y + o.h);
    const sc = at[3] / im.height, w = im.width * sc, cropH = Math.min(im.height, (at[2] - at[1]) / sc);
    const bx = fx + (o.flip ? -1 : 1) * (at[0] - Math.round(S.d.ax)) + (c.state === 'wipe' ? Math.sin(T * 6) * 1.5 : 0);
    const headY = fy + at[1] - S.d.ay + (c.state === 'idle' ? Math.sin(T * 2) * 0.6 : 0);
    // Stevie's art is painted ~2x finer than he is drawn. Nearest-neighbour at a fractional scale dropped or doubled
    // pixels unevenly (soft, smeared face), so each frame is resampled once with a quality filter to exactly the device
    // pixels it covers, then drawn 1:1 on the screen grid.
    const key = uim('cook_' + c.state) ? 'cook_' + c.state : 'cook_idle', k = sc * iso.zoom * dpr, sm = devArt(key, k);
    ctx.save(); if (o.flip) { ctx.translate(Math.round(bx), 0); ctx.scale(-1, 1); ctx.translate(-Math.round(bx), 0); }
    if (sm) {
      const D = iso.zoom * dpr, chp = Math.min(sm.height, Math.round(cropH * k));
      ctx.drawImage(sm, 0, 0, sm.width, chp, Math.round((bx - w / 2) * D) / D, Math.round(headY * D) / D, sm.width / D, chp / D);
    } else ctx.drawImage(im, 0, 0, im.width, cropH, Math.round(bx - w / 2), Math.round(headY), w, cropH * sc);
    ctx.restore();
    c.head = [bx, headY]; // speech bubble anchor
  }
  function bubble(text, x, y) {
    ctx.save(); ctx.font = '8px "Press Start 2P", monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const words = text.split(' '), lines = []; let cur = '';
    for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (ctx.measureText(t).width > 190 && cur) { lines.push(cur); cur = wd; } else cur = t; }
    if (cur) lines.push(cur);
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 14, h = lines.length * 12 + 10;
    // keep the bubble on screen: below the HUD's top strip (84 px) and off the side edges (world units = px / zoom)
    const z = iso.zoom, top = iso.camSY + (-vh / 2 + 84) / z, left = iso.camSX + (-vw / 2 + 12) / z, right = iso.camSX + (vw / 2 - 12) / z;
    const bx = Math.round(DD.clamp(x - w / 2, left, right - w)), by = Math.round(Math.max(y - h - 12, top)), tx = DD.clamp(x, bx + 8, bx + w - 8);
    ctx.fillStyle = INK; ctx.fillRect(bx - 2, by - 2, w + 4, h + 4); ctx.fillStyle = '#fffaf0'; ctx.fillRect(bx, by, w, h);
    ctx.beginPath(); ctx.moveTo(tx - 6, by + h); ctx.lineTo(tx + 2, by + h + 10); ctx.lineTo(tx + 6, by + h); ctx.closePath(); ctx.fillStyle = INK; ctx.fill();
    ctx.fillStyle = '#283850'; lines.forEach((l, i) => ctx.fillText(l, bx + 7, by + 6 + i * 12));
    ctx.restore();
  }
  // ── pillar extras: side doors on the back walls, Kane's sound rings, boss corpses, Gary's runaway buffer ──
  // QA: room exits are doors in a back wall, not glowing pads in the middle of the carpet.
  // Drawn in wall-local pixels (x along the wall, y up), sheared onto the wall plane like the side doors.
  function drawWallExit(X) {
    const T = DD.game.time, zb = DD.world.wallBase(X.wall), o = X.wall === 'a' ? P3(X.wt, 0.02, zb) : P3(0.02, X.wt, zb), k = Math.min(1, X.t * 2), op = DD.clamp(X.in / 0.35, 0, 1);
    const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const W = X.door === 'freight' ? 60 : X.door === 'exit' ? 40 : 52, H = X.plate ? X.plate.h : X.door === 'exit' ? 70 : 74;
    if (X.setDoor) { if (X.locked) return; } // a set piece's painted doorway: its sheet-16 door art is drawn by drawSetDoors
    else if (X.plate) { // a set piece's painted elevator: the plate's own doors slide apart while you stand in front of them
      if (X.locked) return;
      const pl = X.plate, tm = (pl.t0 + pl.t1) / 2, gap = op * (pl.t1 - pl.t0) * 0.4;
      const Q = (a, b) => (X.wall === 'a' ? [P3(a, 0.02, zb), P3(b, 0.02, zb), P3(b, 0.02, zb + H), P3(a, 0.02, zb + H)] : [P3(0.02, a, zb), P3(0.02, b, zb), P3(0.02, b, zb + H), P3(0.02, a, zb + H)]);
      const dx = X.wall === 'a' ? 32 : -32, dy = 16;
      ctx.save(); poly(ctx, Q(pl.t0, pl.t1)); ctx.fillStyle = '#14171d'; ctx.fill();
      const lit = ctx.createLinearGradient(0, o[1] - H, 0, o[1]); lit.addColorStop(0, 'rgba(255,226,150,0.55)'); lit.addColorStop(1, 'rgba(255,226,150,0.05)'); ctx.fillStyle = lit; ctx.fill(); ctx.restore();
      for (const [a, b, sgn] of [[pl.t0, tm - gap, -1], [tm + gap, pl.t1, 1]]) {
        if (b - a < 0.02) continue;
        ctx.save(); poly(ctx, Q(a, b)); ctx.clip(); ctx.drawImage(ground.c, ground.ox + sgn * gap * dx, ground.oy + sgn * gap * dy); ctx.restore();
      }
      const ind = X.wall === 'a' ? P3(tm, 0.02, zb + H + 12) : P3(0.02, tm, zb + H + 12); // the floor indicator over the doors lights up
      A.glow(ctx, ind[0], ind[1], 26, 12, '#ffb020', (0.25 + 0.2 * Math.sin(T * 5)) * k);
    } else {
    ctx.save(); ctx.translate(o[0], o[1]); ctx.transform(1, X.wall === 'a' ? 0.5 : -0.5, 0, 1, 0, 0);
    R(-W / 2 - 5, -H - 6, W + 10, H + 6, INK); // frame
    if (X.door === 'freight') {
      for (let i = 0; i < (W + 8) / 8; i++) R(-W / 2 - 4 + i * 8, -H - 5, 4, 4, i % 2 ? '#1c2230' : '#e0b030'); // hazard header
      R(-W / 2 - 4, -H - 1, 4, H, '#e0b030'); R(W / 2, -H - 1, 4, H, '#e0b030');
    } else R(-W / 2 - 4, -H - 5, W + 8, H + 5, X.door === 'exit' ? '#6b4a2a' : '#8a9098');
    R(-W / 2, -H, W, H, '#14171d'); // the car / corridor behind the doors
    if (X.door === 'exit') { // plain office door, swings open a little while you stand in it
      const dw = W * (1 - op * 0.55); R(-W / 2, -H, dw, H, '#8a5a34'); R(-W / 2 + 3, -H + 4, dw - 6, H / 2 - 6, '#9a6a40'); R(-W / 2 + 3, -H / 2 + 2, dw - 6, H / 2 - 6, '#9a6a40');
      R(-W / 2 + dw - 9, -H * 0.5, 6, 3, '#d8d0b8');
      R(-15, -H - 22, 30, 12, INK); R(-14, -H - 21, 28, 10, X.locked ? '#7a1f1f' : '#1f8a3c'); ctx.fillStyle = X.locked ? '#ffb0a0' : '#d8ffe0'; ctx.font = '8px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.fillText('EXIT', 0, -H - 12);
    } else { // sliding doors part from the seam
      const gap = op * W * 0.32, dw = W / 2 - gap, steel = X.door === 'freight' ? '#9aa0a6' : '#bcc4cc', steel2 = X.door === 'freight' ? '#868c92' : '#a6aeb6';
      R(-W / 2, -H, dw, H, steel); R(W / 2 - dw, -H, dw, H, steel2);
      if (X.door === 'freight') for (let y = -H + 6; y < 0; y += 9) { R(-W / 2, y, dw, 2, '#6e7479'); R(W / 2 - dw, y, dw, 2, '#6e7479'); }
      else { R(-W / 2 + 3, -H + 3, 2, H - 6, 'rgba(255,255,255,0.35)'); R(W / 2 - dw + 3, -H + 3, 2, H - 6, 'rgba(255,255,255,0.25)'); }
      R(-gap - 1, -H, 2 + gap * 2, H, '#14171d');
      R(-10, -H - 17, 20, 9, INK); R(-9, -H - 16, 18, 7, '#2a2010'); // floor indicator
      ctx.fillStyle = Math.sin(T * 5) > 0 || op > 0 ? '#ffb020' : '#7a5410'; ctx.beginPath(); ctx.moveTo(-3, -H - 14); ctx.lineTo(3, -H - 14); ctx.lineTo(0, -H - 10); ctx.closePath(); ctx.fill();
      R(W / 2 + 7, -H * 0.55, 6, 12, INK); R(W / 2 + 8, -H * 0.55 + 1, 4, 10, '#c8ccd2'); R(W / 2 + 9, -H * 0.55 + 4, 2, 2, op > 0 ? '#ffd35a' : '#6a6e74'); // call button
    }
    ctx.restore();
    }
    if (X.locked) return; // shut until the floor is done: no mat, ring or label
    // floor: a lit mat in front, the hold-to-enter ring, the label over the door
    const fx = sx(X.x, X.y), fy = sy(X.x, X.y) - zb, p = 0.5 + 0.5 * Math.sin(T * 4);
    ctx.save(); ctx.translate(fx, fy);
    A.glow(ctx, 0, 0, 70, 35, '#ffd35a', 0.28 * k);
    ctx.strokeStyle = 'rgba(255,211,90,' + (0.5 + 0.3 * p).toFixed(2) + ')'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(0, 0, 34, 17, 0, 0, TAU); ctx.stroke();
    if (op > 0) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, 26, 13, 0, 0, TAU * op); ctx.stroke(); }
    ctx.restore();
    const lx = o[0], ly = o[1] - H - 30 - p * 3;
    // a plain exit door already carries its lit EXIT sign; a floating second "EXIT" over it read as a glitch
    if (X.door === 'exit' && (!X.label || X.label === 'EXIT')) return;
    ctx.save(); ctx.font = '700 18px Oswald, "Arial Narrow", Impact, sans-serif'; ctx.textAlign = 'center'; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.strokeText(X.label || 'EXIT', lx, ly); ctx.fillStyle = '#ffe9a0'; ctx.fillText(X.label || 'EXIT', lx, ly); ctx.restore();
  }
  // ── set-piece doors: sheet-16 door art (DD.iaArt) fitted onto a painted doorway ─────────────────────────────
  // door = { quad: [TL, TR, BL] plate px, art: { closed, opening, open, ... }, painted, flip, role: 'exit' | 'side', side }.
  // The art's own frame corners (iaArt quad) map onto the doorway by one affine transform; flip mirrors the art first
  // (sheet 16 draws its doors on a right-hand wall). Nothing is drawn while the door is in the state the plate shows.
  function doorState(d) {
    const G = DD.game;
    if (d.role === 'exit') { const X = G.exit; if (!X || X.locked) return 'closed'; return DD.clamp(X.in / 0.35, 0, 1) >= 0.5 ? 'open' : 'opening'; }
    if (d.role === 'auto') { // glass doors that slide open for whoever walks up to them
      const near = (a) => Math.hypot(a.x - d.at[0], a.y - d.at[1]) < 2.4;
      return near(DD.player) || DD.enemies.list.some((e) => !e.dead && near(e)) ? 'open' : 'closed';
    }
    if (d.role === 'side') return DD.sideroom.doors.some((s) => s.kind === d.side) ? 'open' : 'closed';
    return d.state || d.painted;
  }
  function drawSetDoor(d, st) {
    const key = d.art && d.art[st], a = key && DD.iaArt && DD.iaArt[key], im = key && DD.decor.ia(key); if (!im || !a) return;
    const org = DD.world.def && DD.setArt[DD.world.def.set].origin, q = d.quad.map((p) => [p[0] - org[0], p[1] - org[1]]);
    let s = a.quad;
    if (d.flip) { const [tl, tr, bl] = s, w = a.w; s = [[w - tr[0], tr[1]], [w - tl[0], tl[1]], [w - (tr[0] + bl[0] - tl[0]), tr[1] + bl[1] - tl[1]]]; }
    const ux = s[1][0] - s[0][0], uy = s[1][1] - s[0][1], vx = s[2][0] - s[0][0], vy = s[2][1] - s[0][1], det = ux * vy - uy * vx;
    const Ux = q[1][0] - q[0][0], Uy = q[1][1] - q[0][1], Vx = q[2][0] - q[0][0], Vy = q[2][1] - q[0][1];
    const ia = vy / det, ib = -vx / det, ic = -uy / det, id = ux / det; // [u v]^-1
    let m = [Ux * ia + Vx * ic, Uy * ia + Vy * ic, Ux * ib + Vx * id, Uy * ib + Vy * id]; // [U V][u v]^-1 as (a b c d)
    let e = q[0][0] - (m[0] * s[0][0] + m[2] * s[0][1]), f = q[0][1] - (m[1] * s[0][0] + m[3] * s[0][1]);
    ctx.save(); ctx.transform(m[0], m[1], m[2], m[3], e, f);
    if (d.flip) { ctx.translate(a.w, 0); ctx.scale(-1, 1); }
    ctx.imageSmoothingEnabled = true; ctx.drawImage(im, 0, 0); ctx.restore();
  }
  function drawSetDoors() {
    const Wd = DD.world.def, A = Wd && Wd.set && DD.setArt && DD.setArt[Wd.set]; if (!A || !A.doors) return;
    for (const d of A.doors) { const st = doorState(d); if (st && st !== d.painted) drawSetDoor(d, st); }
  }
  R.doorState = doorState;
  // the Casino's side door: a padded red double door under a flickering neon sign (drawn in wall-local pixels, origin at the base)
  function drawCasinoDoor(w, h) {
    const T = DD.game.time, R = (x, y, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); };
    R(-w / 2 - 3, -h - 3, w + 6, h + 3, INK); R(-w / 2, -h, w, h, '#c9a24a'); // brass frame
    R(-w / 2 + 3, -h + 3, w / 2 - 4, h - 3, '#7a1f2c'); R(1, -h + 3, w / 2 - 4, h - 3, '#7a1f2c'); // two padded leaves
    for (let i = 0; i < 3; i++) for (const sx of [-w / 4 - 1, w / 4 + 1]) R(sx - 3, -h + 14 + i * h * 0.27, 6, 6, '#b8404e'); // button tufting
    R(-1, -h + 3, 2, h - 3, INK); R(-w / 2 + 3, -h * 0.45, 5, 3, '#ffe9a0'); R(w / 2 - 8, -h * 0.45, 5, 3, '#ffe9a0'); // seam and handles
    const on = Math.sin(T * 9) > -0.8; // the neon sign flickers now and then
    R(-w / 2 - 2, -h - 17, w + 4, 13, INK); R(-w / 2, -h - 15, w, 9, on ? '#b0203c' : '#4a1020');
    ctx.save(); ctx.fillStyle = on ? '#ffe0e6' : '#8a5a64'; ctx.font = '8px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.fillText('CASINO', 0, -h - 7); ctx.restore();
    if (on) A.glow(ctx, 0, -h - 11, w * 0.9, 12, '#ff4a6a', 0.35);
  }
  function drawDoors() {
    const G = DD.game, X = G.exit; drawSetDoors();
    if (X && X.wall) drawWallExit(X);
    else if (!X && G.phase === 'floor' && G.exitSpot) drawWallExit({ wall: G.exitSpot.wall, wt: G.exitSpot.t, t: 0, in: 0, door: 'exit', locked: true, plate: G.exitSpot.plate, setDoor: G.exitSpot.art });
    const S = DD.sideroom; if (!S.doors.length || DD.game.phase !== 'floor') return;
    const spots = DD.world.def.spots || {};
    for (const d of S.doors) {
      if (spots[d.kind] && spots[d.kind].art) continue; // a painted doorway: drawSetDoors shows it open
      const im = d.kind === 'casino' ? { width: 70, height: 100 } : uim(d.kind === 'supply' ? 'door_supply' : 'door_server'); if (!im) continue;
      const t = d.wall === 'a' ? d.x : d.y, k = d.k || 0.78, w = im.width * k, h = im.height * k;
      const zb = DD.world.wallBase(d.wall), o = d.wall === 'a' ? P3(t, 0.02, zb) : P3(0.02, t, zb);
      ctx.save(); ctx.translate(o[0], o[1]); ctx.transform(1, d.wall === 'a' ? 0.5 : -0.5, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-w / 2 - 2, -h - 1, w + 4, h + 2); // recess
      if (d.kind === 'casino') drawCasinoDoor(w, h);
      else ctx.drawImage(im, Math.round(-w / 2), Math.round(-h), Math.round(w), Math.round(h));
      if (d.kind === 'supply' && !d.paid) { const pl = uim('padlock'); if (pl) ctx.drawImage(pl, Math.round(w * 0.18), Math.round(-h * 0.52), 18, 22); }
      ctx.restore();
      const g = 0.5 + 0.5 * Math.sin(DD.game.time * 3); // pulse on the floor in front: "you can go here"
      ctx.save(); ctx.globalAlpha = 0.25 + 0.2 * g; ctx.fillStyle = d.kind === 'supply' ? '#ffd35a' : d.kind === 'casino' ? '#ff6a8a' : '#7fe8ff'; groundCircle(ctx, d.x, d.y, 0.6); ctx.fill(); ctx.restore();
    }
  }
  function drawRings() {
    for (const r of DD.bosses.rings) {
      ctx.save(); ctx.strokeStyle = 'rgba(169,139,224,0.85)'; ctx.lineWidth = r.w * 22; ctx.globalAlpha = DD.clamp(1 - r.r / r.max, 0.15, 0.8);
      groundCircle(ctx, r.x, r.y, r.r); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.globalAlpha *= 0.8; groundCircle(ctx, r.x, r.y, r.r); ctx.stroke(); ctx.restore();
    }
  }
  function drawCorpse(c) {
    if (c.art) { // sheet-cut boss: the fall, then lying there
      const o = bossImg(c.art, c.t < 0.5 ? 'down_fall' : 'defeat'); if (!o) return;
      ctx.save(); ctx.translate(Math.round(sx(c.x, c.y)), Math.round(sy(c.x, c.y))); if (c.flip) ctx.scale(-1, 1);
      ctx.globalAlpha = 0.3; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, -1, o.f.w * 0.32, 8, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      ctx.drawImage(o.im, -o.f.ax, -o.f.ay); ctx.restore(); return;
    }
    const im = uim(c.key); if (!im) return; const x = sx(c.x, c.y), y = sy(c.x, c.y);
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); if (c.flip) ctx.scale(-1, 1);
    ctx.globalAlpha = 0.35; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, -2, im.width * 0.4, 9, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.drawImage(im, Math.round(-im.width / 2), Math.round(-im.height + 4)); ctx.restore();
  }
  function drawBuffer(b) {
    const im = uim('gary_spin'), x = sx(b.x, b.y), y = sy(b.x, b.y);
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); shadow(b.r, 0.6);
    if (im) { ctx.rotate(Math.sin(b.t * 20) * 0.08); ctx.drawImage(im, Math.round(-im.width / 2), Math.round(-im.height + 6)); }
    else { ctx.fillStyle = '#8a9098'; ctx.beginPath(); ctx.ellipse(0, -8, 22, 11, 0, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
  function drawPrompts() {
    const G = DD.game, P = DD.player;
    if (G.phase === 'hub' && G.state === 'run') for (const o of DD.hub.npcs) if (o.lineT > 0 && o.line && o.head) bubble(o.line, o.head[0] + 16, o.head[1] - 4);
    if (G.phase === 'breakroom' && DD.breakroom.cook) { const c = DD.breakroom.cook; if (c.lineT > 0 && c.line && c.head && G.state === 'run') bubble(c.line, c.head[0] + 20, c.head[1] - 30); }
    if (G.state !== 'run' || P.dead) return;
    const pr = DD.loot.prompt(P); if (!pr) return;
    const x = sx(pr.x, pr.y), y = sy(pr.x, pr.y) - pr.z - Math.sin(G.time * 4) * 2;
    ctx.font = '9px "Press Start 2P", monospace'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#0b0e14'; ctx.strokeText(pr.text, x, y); ctx.fillStyle = pr.col; ctx.fillText(pr.text, x, y);
  }
  R.personH = 74; // player sprite is ~74 px tall at zoom 1 (the booth art is scaled so Stevie stands ~69 px)

  // ── frame ────────────────────────────────────────────────────────────────
  R.draw = function () {
    const now = performance.now() / 1000; R.dt = DD.clamp(now - (lastT || now - 1 / 60), 0.001, 0.05); lastT = now; R.frameN++;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#1b212b'; ctx.fillRect(0, 0, vw, vh);
    if (!ground || !DD.world.palette) return;
    const W = DD.world, P = DD.player;
    for (const d of DD.fx.decals) stamp(d); DD.fx.decals.length = 0;
    ctx.save();
    { const zd = iso.zoom * dpr; // pixel-snapped camera: the world moves in whole device pixels, so sprites don't shimmer
      ctx.translate(Math.round(vw / 2 * dpr) / dpr, Math.round(vh / 2 * dpr) / dpr); ctx.scale(iso.zoom, iso.zoom);
      ctx.translate(-Math.round(iso.camSX * zd) / zd, -Math.round(iso.camSY * zd) / zd); }
    ctx.drawImage(ground.c, ground.ox, ground.oy);
    ctx.drawImage(dcv, ground.ox, ground.oy);
    drawDoors(); DD.sys.drawGround(ctx); drawObstacleShadows(); drawLitter();
    drawHazards(); drawRings(); drawMarkers();
    for (const e of DD.enemies.list) if (e.tele && !e.dead) { const z = W.tiers.length ? W.elevAt(e.tele.x, e.tele.y) : 0; if (z) { ctx.save(); ctx.translate(0, -z); drawTele(e.tele); ctx.restore(); } else drawTele(e.tele); }
    drawReticle(); drawLobTargets();

    const items = [], foes = DD.enemies.list.filter((e) => !e.dead && e.spawnT <= 0 && Math.abs(e.x - P.x) + Math.abs(e.y - P.y) < 30);
    for (const o of W.obstacles) fadeStep(o, P, foes);
    for (const run of wallRuns(W.obstacles)) if (run.some((o) => o.hide)) for (const o of run) o.hide = true;
    for (const o of W.obstacles) {
      fadeApply(o);
      if (o.draw) { items.push({ d: R.obstacleKey(o, 0, 1, P.x, P.y), f: faded(o, () => o.draw(ctx, o)) }); continue; } // chairs, mailroom NPCs
      const n = DD.decor.segments(o);
      if (n === 1) { items.push({ d: R.obstacleKey(o, 0, 1, P.x, P.y), f: faded(o, () => DD.decor.drawObstacle(ctx, o, W.palette)) }); continue; }
      for (let i = 0; i < n; i++) items.push({ d: R.obstacleKey(o, i / n, (i + 1) / n, P.x, P.y), f: faded(o, () => DD.decor.drawObstacle(ctx, o, W.palette, i / n, (i + 1) / n)) });
    }
    const lift = (x, y, f) => () => { const z = W.tiers.length ? W.elevAt(x, y) : 0; if (!z) return f(); ctx.save(); ctx.translate(0, -z); f(); ctx.restore(); };
    if (DD.game.exit && !DD.game.exit.wall) { const X = DD.game.exit; items.push({ d: X.x + X.y - 0.5, f: () => drawExit(X) }); } // wall exits draw with the walls (drawDoors)
    for (const p of DD.loot.list) items.push({ d: p.x + p.y, f: lift(p.x, p.y, () => drawPickup(p)) });
    for (const l of DD.combat.lobs) { const k = DD.clamp(l.t / l.T, 0, 1), wx = l.x0 + (l.x1 - l.x0) * k, wy = l.y0 + (l.y1 - l.y0) * k; items.push({ d: wx + wy + 0.3, f: () => drawLob(l) }); }
    if (DD.game.phase === 'breakroom' && DD.world.def.cook) items.push({ d: -1e9, f: drawCook }); // set piece: behind the painted counter
    else if (DD.game.phase === 'breakroom') { const sp = DD.breakroom.cookSpot(); if (sp) { const n = DD.decor.segments(sp.o); let d = -1e9; for (let i = 0; i < n; i++) d = Math.max(d, R.obstacleKey(sp.o, i / n, (i + 1) / n, P.x, P.y)); items.push({ d: d + 0.001, f: drawCook }); } } // the cook stands inside the booth art: always right after the counter's last slice, so the player's near-sort cannot bury him
    for (const e of DD.enemies.list) if (!e.dead) items.push({ d: e.x + e.y, f: lift(e.x, e.y, () => drawEnemy(e)) });
    for (const w of DD.props.wrecks) items.push({ d: w.x + w.y - 0.6, f: () => DD.props.drawWreck(ctx, w) });
    for (const c of DD.bosses.corpses) items.push({ d: c.x + c.y, f: () => drawCorpse(c) });
    for (const b of DD.bosses.buffers) items.push({ d: b.x + b.y, f: () => drawBuffer(b) });
    for (const p of DD.combat.projs) items.push({ d: p.x + p.y, f: lift(p.x, p.y, () => drawProj(p)) });
    if (DD.game.state !== 'title') items.push({ d: P.x + P.y, f: lift(P.x, P.y, drawPlayer) });
    for (const h of DD.hazards.list) if (h.type === 'lane' && h.state === 'sweep') items.push({ d: h.axis === 'x' ? h.bx + h.pos : h.pos + h.bx, f: drawLaneBlades });
    items.sort((a, b) => a.d - b.d);
    for (const it of items) it.f();
    ctx.drawImage(front, ground.ox, ground.oy); // front cut-away walls: nothing can stand in front of them, so they are cached and drawn last
    if (P.swing) lift(P.x, P.y, () => drawSlash(P.swing, P))();
    drawTethers(); drawFx(); DD.sys.drawTop(ctx); drawGlows(); drawAtmos(); drawFloats(); drawPrompts();
    if (DD.dev.hitboxes) drawHitboxes();
    ctx.restore();

    drawLightmap(); drawExitArrow();
    if (DD.game.state === 'title') drawDusk();
    if (!vig) { vig = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.3, vw / 2, vh / 2, Math.max(vw, vh) * 0.7); vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(20,24,32,0.32)'); vigR = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.34, vw / 2, vh / 2, Math.max(vw, vh) * 0.68); vigR.addColorStop(0, 'rgba(160,10,10,0)'); vigR.addColorStop(1, 'rgba(190,14,14,1)'); }
    ctx.save(); if (W.def && W.def.set) ctx.globalAlpha = 0.35; ctx.fillStyle = vig; ctx.fillRect(0, 0, vw, vh); ctx.restore(); // a set piece keeps the painting's own edges
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = curMood.ga * 0.12; ctx.fillStyle = curMood.grade; ctx.fillRect(0, 0, vw, vh);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.018; ctx.translate(Math.floor(Math.random() * 128), Math.floor(Math.random() * 128)); ctx.fillStyle = grain(); ctx.fillRect(-128, -128, vw + 256, vh + 256);
    ctx.restore();
    if (DD.game.overtime && DD.game.phase === 'floor' && !DD.game.clockOff && DD.game.state !== 'title') { // MANDATORY OVERTIME: red emergency lighting
      const pulse = 0.5 + 0.5 * Math.sin(DD.game.time * 4.2);
      ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgb(255,' + Math.round(158 + 40 * pulse) + ',' + Math.round(158 + 40 * pulse) + ')'; // pulses #ff9e9e <-> #ffc6c6 (render contract) ctx.fillRect(0, 0, vw, vh); ctx.restore();
      ctx.globalAlpha = 0.18 + 0.16 * pulse; ctx.fillStyle = vigR; ctx.fillRect(0, 0, vw, vh); ctx.globalAlpha = 1;
    }
    if (DD.fx.hurtFlash > 0) { ctx.fillStyle = 'rgba(255,40,30,' + (DD.fx.hurtFlash * 0.3).toFixed(3) + ')'; ctx.fillRect(0, 0, vw, vh); }
    if (!DD.dev.god && DD.game.state === 'run' && !P.dead && P.hp / P.maxHp <= 0.34) { ctx.globalAlpha = 0.28 + 0.2 * Math.sin(DD.game.time * 5.5); ctx.fillStyle = vigR; ctx.fillRect(0, 0, vw, vh); ctx.globalAlpha = 1; }
  };
})();
