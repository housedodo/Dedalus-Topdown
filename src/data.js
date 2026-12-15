/* data.js — ALL tunable content lives here. Plain JS (not .json) so the game opens from file:// without a server.
 * To move to real JSON later: fetch() these objects and assign to DD.DATA before boot.
 * Rule of thumb: if a designer might want to change it, it's in this file, not in the logic.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const deg = (d) => (d * Math.PI) / 180;

  // ── layout helpers (centre-relative tiles) ──
  // A bank of n workstations side by side, all facing the camera, with a fabric spine behind and panels between,
  // like a real cubicle row. vert: the row runs along y instead (desks face +x).
  function bank(x, y, n, o) {
    o = o || {};
    const pitch = 2.85, a0 = -(n * pitch) / 2, out = [];
    const put = (u, v, e) => { if (o.vert) { e.cx = x + v; e.cy = y + u; if (e.w !== undefined) { const t = e.w; e.w = e.h; e.h = t; } if (e.spr) e.flip = true; } else { e.cx = x + u; e.cy = y + v; } out.push(e); };
    put(0, -0.85, { kind: 'partition', w: n * pitch, h: 0.22, deco: true, z: 46 });
    for (let i = 0; i < n; i++) put(a0 + pitch * (i + 0.5), 0, { spr: (i + (o.alt || 0)) % 2 ? 'desk_chair' : 'cubicle_desk', brk: true, opt: !!o.opt && i === n - 1 });
    for (let i = 0; i <= n; i++) put(a0 + pitch * i, -0.1, { kind: 'partition', w: 0.22, h: 1.5 });
    return out;
  }
  // an interior drywall run from (x0,y0) to (x1,y1) (axis-aligned) with doorway gaps [from,to] along it
  function wall(x0, y0, x1, y1, gaps, o) {
    o = o || {};
    const along = Math.abs(x1 - x0) >= Math.abs(y1 - y0), a = along ? Math.min(x0, x1) : Math.min(y0, y1), b = along ? Math.max(x0, x1) : Math.max(y0, y1), out = [];
    let t = a; const gs = (gaps || []).slice().sort((p, q) => p[0] - q[0]).concat([[b, b]]);
    for (const [g0, g1] of gs) {
      if (g0 - t > 0.4) { const c = (t + g0) / 2, L = g0 - t; out.push(Object.assign({ kind: o.kind || 'wall', z: o.z || 62 }, along ? { cx: c, cy: y0, w: L, h: 0.26 } : { cx: x0, cy: c, w: 0.26, h: L }, o.extra || {})); }
      t = g1;
    }
    return out;
  }

  DD.DATA = {
    meta: { title: 'DYS-CORP: OVERTIME', version: '0.1 playtest' },

    // ───────────────────────── RUN RULES ─────────────────────────
    run: {
      baseArena: { w: 30, h: 30 }, // tiles (floors are hand-built for this size)
      shrinkPerFloor: 0,           // ← the shrinking-floor hook. 0 = off (hand-built layouts need a fixed size). Tiles lost per floor (arena never below minArena).
      minArena: 12,
      threatPerDepth: 0.14,        // +14% threat budget per floor beyond the first
      heatThreat: 0.3,             // +30% threat per Heat level
      maxAlive: 14,                // concurrent enemy cap (readability + performance)
      healCost: 15,                // Budget for +1 HP at Facilities desk
      maxHeat: 3,
    },

    // ───────────────────────── PLAYER ─────────────────────────
    player: {
      hp: 10, speed: 6.4, radius: 0.32, invuln: 1.3, buffer: 0.14, comboReset: 0.55,
      dash: { charges: 2, time: 0.18, dist: 4.4, iframes: 0.15, recharge: 1.1, strikeWindow: 0.4 },
      charge: { moveMul: 0.45, full: 0.45 },
      stapler: { cd: 3.0, count: 3, spread: 0.26, speed: 16, dmg: 1, life: 0.75 },
      escalate: { cd: 8.0, radius: 3.0, dmg: 1, kb: 3.2, stagger: 0.8, iframe: 0.3 },
    },

    // ───────────────────────── WEAPONS (frame data, seconds) ─────────────────────────
    weapon: 'letterOpener',
    weapons: {
      letterOpener: {
        name: 'Letter Opener',
        light: [
          { startup: 0.06, active: 0.08, recover: 0.16, range: 2.0, arc: deg(110), dmg: 1, lunge: 0.7, kb: 0.5, hitstop: 0.04,  shake: 1.5, poise: 1 },
          { startup: 0.06, active: 0.08, recover: 0.18, range: 2.1, arc: deg(120), dmg: 1, lunge: 0.8, kb: 0.6, hitstop: 0.045, shake: 2,   poise: 1 },
          { startup: 0.10, active: 0.10, recover: 0.30, range: 2.4, arc: deg(170), dmg: 2, lunge: 1.4, kb: 1.5, hitstop: 0.075, shake: 4,   poise: 2 },
        ],
        heavy: { startup: 0.10, active: 0.11, recover: 0.34, range: 2.8, arc: deg(150), dmg: 3, lunge: 1.8, kb: 2.4, hitstop: 0.10, shake: 7, poise: 4, fullMul: 1.6, fullRange: 0.5 },
        dashStrike: { dmgMul: 1.6, rangeAdd: 0.5, arcAdd: deg(30), lunge: 2.6, poiseAdd: 2 },
      },
      fireExtinguisher: {
        name: 'Fire Extinguisher',
        light: [
          { startup: 0.12, active: 0.09, recover: 0.24, range: 1.9, arc: deg(110), dmg: 2, lunge: 0.6, kb: 1.4, hitstop: 0.06, shake: 3, poise: 2 },
          { startup: 0.12, active: 0.09, recover: 0.26, range: 2.0, arc: deg(120), dmg: 2, lunge: 0.7, kb: 1.5, hitstop: 0.06, shake: 3, poise: 2 },
          { startup: 0.16, active: 0.11, recover: 0.38, range: 2.3, arc: deg(180), dmg: 4, lunge: 1.2, kb: 2.6, hitstop: 0.09, shake: 6, poise: 3 },
        ],
        heavy: { startup: 0.14, active: 0.12, recover: 0.42, range: 2.7, arc: deg(160), dmg: 6, lunge: 1.6, kb: 3.4, hitstop: 0.12, shake: 9, poise: 6, fullMul: 1.5, fullRange: 0.5 },
        dashStrike: { dmgMul: 1.6, rangeAdd: 0.5, arcAdd: deg(30), lunge: 2.6, poiseAdd: 2 },
      },
      ringBinder: {
        name: 'Ring Binder',
        light: [
          { startup: 0.04, active: 0.07, recover: 0.10, range: 1.8, arc: deg(110), dmg: 1, lunge: 0.6, kb: 0.4, hitstop: 0.03, shake: 1, poise: 1 },
          { startup: 0.04, active: 0.07, recover: 0.11, range: 1.9, arc: deg(120), dmg: 1, lunge: 0.7, kb: 0.4, hitstop: 0.03, shake: 1, poise: 1 },
          { startup: 0.07, active: 0.09, recover: 0.20, range: 2.2, arc: deg(160), dmg: 2, lunge: 1.1, kb: 1.0, hitstop: 0.05, shake: 3, poise: 2 },
        ],
        heavy: { startup: 0.08, active: 0.1, recover: 0.24, range: 2.5, arc: deg(140), dmg: 2.5, lunge: 1.5, kb: 1.6, hitstop: 0.07, shake: 5, poise: 3, fullMul: 1.5, fullRange: 0.4 },
        dashStrike: { dmgMul: 1.6, rangeAdd: 0.5, arcAdd: deg(30), lunge: 2.6, poiseAdd: 2 },
      },
    },

    // ───────────────────────── ENEMIES ─────────────────────────
    // ai: key into DD.enemies AI table. shape: key into DD.render.shapes. cost: threat points.
    enemies: {
      intern: {
        name: 'Intern', role: 'Rushdown', ai: 'rusher', shape: 'intern', color: '#8a8f99',
        hp: 2, r: 0.34, speed: 3.7, cost: 1, sev: 2, poise: 0, kbResist: 0, hgt: 70, gore: '#8a1f2a',
        rusher: { range: 3.4, windup: 0.68, lungeSpeed: 11, lungeTime: 0.22, recover: 0.85, cd: 1.6 },
      },
      harpy: {
        name: 'Karo Kevin', role: 'Ranged', ai: 'shooter', shape: 'harpy', color: '#b8343a',
        hp: 3, r: 0.34, speed: 3.2, cost: 2, sev: 4, poise: 0, kbResist: 0.2, hgt: 66, gore: '#8a1f2a',
        shooter: { minD: 5, maxD: 8, cd: 3.1, windup: 0.8, count: 2, spread: 0.36, speed: 8, dmg: 1, recover: 0.5 },
      },
      talos: {
        name: 'Security Guard', role: 'Bruiser', ai: 'bruiser', shape: 'talos', color: '#b0762e',
        hp: 16, r: 0.8, speed: 2.1, cost: 4, sev: 9, poise: 4, kbResist: 0.85, hgt: 72, gore: '#ffb347', metal: true,
        bruiser: { range: 3.2, windup: 1.1, radius: 2.4, reach: 1.5, dmg: 1, recover: 1.0, cd: 1.4, scaldLife: 3.5 },
      },
      siren: {
        name: 'HR Rep', role: 'Buffer', ai: 'buffer', shape: 'siren', color: '#8d5fd3',
        hp: 5, r: 0.36, speed: 2.8, cost: 3, sev: 7, poise: 0, kbResist: 0, hgt: 66, gore: '#a98be0',
        buffer: { keepD: 7.5, cd: 5.0, windup: 0.8, targets: 2, shieldHits: 1, haste: 1.45, hasteTime: 4, range: 12 },
      },
      vp: {
        name: 'VP of Hunting', role: 'Elite', ai: 'elite', shape: 'vp', color: '#8a3a2e',
        hp: 46, r: 0.95, speed: 3.1, cost: 8, sev: 30, poise: 12, kbResist: 0.9, hgt: 84, gore: '#7a1c24', title: 'VP of Hunting — Overtime Review',
        elite: { cd: 1.0, chargeWindup: 1.0, chargeSpeed: 16, stunTime: 1.5, swingWindup: 0.45, swingRange: 3.0, swingArc: deg(130), dmg: 1, chargeDmg: 2 },
      },
    },

    // ───────────────────────── FLOORS ─────────────────────────
    // Layouts are hand-built for a 30 x 30 plate. Obstacle cx/cy are CENTRE-relative (usable area about -14.3..14.3);
    // tiers/stairs use absolute tiles from the back corner. spr: a sheet sprite from tiles.js (footprint comes from the
    // art); kind: a drawn fixture. bank() = a cubicle row, wall() = an interior drywall run with doorways (see top).
    // opt:true = removed by "Open Floor Plan". gate:true = security turnstile that opens and shuts on a timer.
    // Each visit the whole layout may be mirrored across the diagonal (world.js), so it reads fresh but stays designed.
    // Waves: budget = threat points spent from `pool` (weights). `fixed` = guaranteed spawns.
    floors: [
      {
        id: 'styx', name: 'Ground Floor Atrium', tag: 'Floor 1', blurb: 'Reception is closed. Please take a number.', size: { w: 30, h: 30 },
        scatter: { crate: [1, 2], cooler: [1, 1] },
        palette: { carpet: '#33406a', runner: '#26305a', trim: '#c9a24a', wall: '#efe5c8', wallB: '#ddd2b4', edge: '#d9cfb3', base: '#2f343c', partition: '#5f8a8c', wood: '#8a5a34', leather: '#8a4a2c', sun: '255,236,180' },
        decor: {
          carpet: 'check', contrast: 0.9, wallFirst: 'curtain', wall: ['curtain', 'curtain', 'picture', 'clock'], wallB: ['elevator', 'elevator', 'picture', 'clock', 'elevator', 'sign'], sign: 'RECEPTION',
          runners: [{ cx0: -1.8, cx1: 1.8, cy0: -14, cy1: 14 }, { cx0: -14, cx1: 14, cy0: -5.8, cy1: -3.3 }],
          mats: [[-5.4, -12.8], [4.4, -12.8]], litter: 8,
          strip: { palm: 1, plant: 1, cooler_a: 1, cabinet_beige: 3, bin: 1 },
        },
        obstacles: [
          // security line across the hall: rope, gates, x-ray, gates, rope
          { kind: 'stanchions', cx: -12.2, cy: 1, w: 4, h: 0.3 },
          { kind: 'turnstile', gate: true, cx: -9.4, cy: 1, w: 0.9, h: 0.5 }, { kind: 'turnstile', gate: true, cx: -8.2, cy: 1, w: 0.9, h: 0.5 }, { kind: 'turnstile', gate: true, cx: -7.0, cy: 1, w: 0.9, h: 0.5 },
          { kind: 'stanchions', cx: -5.4, cy: 1, w: 1.8, h: 0.3 }, { kind: 'xray', cx: -3.2, cy: 1, w: 1.6, h: 0.9 },
          { kind: 'turnstile', gate: true, cx: 4.8, cy: 1, w: 0.9, h: 0.5 }, { kind: 'turnstile', gate: true, cx: 6.0, cy: 1, w: 0.9, h: 0.5 }, { kind: 'turnstile', gate: true, cx: 7.2, cy: 1, w: 0.9, h: 0.5 },
          { kind: 'xray', cx: 3.2, cy: 1, w: 1.6, h: 0.9, opt: true },
          { kind: 'stanchions', cx: 8.8, cy: 1, w: 2.0, h: 0.3 }, { kind: 'stanchions', cx: 12.2, cy: 1, w: 4, h: 0.3 },
          // reception desks and the queue
          { kind: 'counter', cx: 0, cy: -10, w: 7, h: 1.2 }, { kind: 'counter', cx: 10.6, cy: -8.6, w: 1.2, h: 4.2, opt: true },
          { kind: 'stanchions', cx: -5.4, cy: -7, w: 4, h: 0.3, opt: true }, { kind: 'stanchions', cx: 5.4, cy: -7, w: 4, h: 0.3, opt: true },
          { spr: 'plant', cx: -4.4, cy: -10.2 }, { spr: 'plant', cx: 4.4, cy: -10.2 },
          // waiting lounge behind a low glazed wall
          ...wall(-14.3, 5, -5.5, 5, [[-9.6, -7.6]], { z: 28, extra: { glazed: 60 } }),
          { kind: 'sofa', cx: -10.8, cy: 7.2, w: 2.8, h: 0.95 }, { kind: 'sofa', cx: -13.6, cy: 10.4, w: 0.95, h: 2.8 }, { kind: 'ctable', cx: -10.6, cy: 10.2, w: 1.7, h: 1.0 },
          { kind: 'sofa', cx: -9.4, cy: 13.6, w: 2.8, h: 0.95, opt: true }, { spr: 'palm', cx: -6.4, cy: 6.4 },
          // a second lounge by the elevators
          { kind: 'sofa', cx: 10.4, cy: 12, w: 2.8, h: 0.95, opt: true }, { kind: 'ctable', cx: 10.4, cy: 9.8, w: 1.7, h: 1.0, opt: true },
          { spr: 'palm', cx: 13.6, cy: 7.4 }, { spr: 'palm', cx: 6.8, cy: 12.6 },
          { spr: 'cooler_a', brk: true, cx: 3.8, cy: 4.4 }, { spr: 'cabinet_grey', cx: 13.6, cy: -4, flip: true },
        ],
        hazards: [{ type: 'wet', cx: -5.5, cy: 4.4, r: 1.2 }, { type: 'wet', cx: 6.5, cy: -3.8, r: 1.1 }],
        rules: [],
        objective: { type: 'checkpoints', need: 3, label: 'Clock past turnstile checkpoints' }, // walk through 3 different open gates
        waves: [
          { budget: 6, pool: { intern: 3, talos: 1 } },
          { budget: 10, pool: { intern: 3, harpy: 1, talos: 1 } },
        ],
      },
      {
        id: 'bullpen', name: 'Open-Plan Bullpen', tag: 'Floor 2', blurb: 'Hot-desking was a mistake.', size: { w: 30, h: 30 },
        scatter: { crate: [2, 3], cooler: [0, 1] },
        palette: { carpet: '#4a6468', trim: '#2f6f72', wall: '#ece4ce', wallB: '#d9d0b8', edge: '#d6ccb2', base: '#2f343c', partition: '#5f8a8c', wood: '#8a5a34', sun: '255,240,196' },
        decor: {
          carpet: 'check', contrast: 0.85, wall: ['window', 'window', 'cork', 'window', 'clock', 'window'], wallB: ['window', 'cork', 'window', 'whiteboard', 'window'],
          runners: [{ worn: true, cx0: -2.2, cx1: 2.2, cy0: -14, cy1: 14 }, { worn: true, cx0: -14, cx1: 14, cy0: -2.2, cy1: -0.8 }], litter: 18,
          strip: { cabinet_grey: 4, copier: 1, cooler_a: 1, plant: 2, box_pallet: 1, bin_full: 1, printer: 1 },
        },
        obstacles: [
          // cubicle rows either side of the main aisle
          ...bank(-7.8, -10, 3), ...bank(-7.8, -4.6, 3, { alt: 1 }), ...bank(-7.8, 1.6, 3, { opt: true }),
          ...bank(7.8, -4.6, 3, { alt: 1 }), ...bank(7.8, 1.6, 3), ...bank(7.8, 7.2, 3, { alt: 1, opt: true }), ...bank(7.8, 12.4, 3),
          // manager's island at the head of the aisle
          { kind: 'counter', cx: 0, cy: -10.4, w: 3.4, h: 1.2 },
          // storage room (left corner): drywall, glazed front, a doorway in each
          ...wall(-14.3, 7, -6.4, 7, [[-10.6, -8.6]]),
          ...wall(-6.4, 7, -6.4, 14.3, [[9.6, 11.6]], { z: 26, extra: { glazed: 62 } }),
          { spr: 'box_pallet', brk: true, cx: -12.6, cy: 9.4 }, { spr: 'box', brk: true, cx: -13.6, cy: 12.6 }, { spr: 'box_b', brk: true, cx: -11.6, cy: 13.4 },
          { spr: 'cabinet_grey', cx: -13.6, cy: 8.2, flip: true }, { kind: 'server', brk: true, hp: 4, fx: 'shock', cx: -8, cy: 13.2, w: 0.9, h: 0.9, z: 70 },
          // copy room (right corner): glass front, copier, printer, shredder, water cooler
          ...wall(6.4, -14.3, 6.4, -7, [[-10.8, -8.8]]),
          ...wall(6.4, -7, 14.3, -7, [[9.4, 11.4]], { z: 26, extra: { glazed: 62 } }),
          { spr: 'copier', brk: true, obj: true, jammed: true, cx: 9.2, cy: -13 },
          { spr: 'copier', brk: true, obj: true, jammed: true, cx: -3.6, cy: 4.4 }, { spr: 'copier', brk: true, obj: true, jammed: true, cx: 2.8, cy: -8.6 }, { spr: 'printer', brk: true, cx: 11.6, cy: -13.4 }, { spr: 'shredder', brk: true, cx: 13.4, cy: -11.2, flip: true },
          { spr: 'cooler_b', brk: true, cx: 7.4, cy: -13.4 }, { spr: 'plant', cx: 13.6, cy: -8.2 },
          // break corner by the aisle
          { spr: 'cooler_a', brk: true, cx: -3.6, cy: 13.4 }, { spr: 'plant', cx: -5.2, cy: 13.6 }, { spr: 'cabinet_grey', cx: 2.4, cy: 13.8 },
        ],
        hazards: [{ type: 'cord', cx: 0.2, cy: -6.8, r: 1.0 }, { type: 'cord', cx: -4.4, cy: 4.4, r: 0.9 }, { type: 'cord', cx: 4.4, cy: 10, r: 0.9 }],
        rules: [{ type: 'shredder', every: 5.5 }, { type: 'alarm', every: 9, theme: 'steam' }],
        objective: { type: 'jammed', need: 3, label: 'Clear jammed Xerox stations' }, // smash the three jammed copiers
        waves: [
          { budget: 9, pool: { intern: 3, harpy: 2 } },
          { budget: 12, pool: { intern: 3, harpy: 2, talos: 1 } },
          { budget: 14, pool: { intern: 2, harpy: 3, siren: 1, talos: 1 } },
        ],
      },
      {
        id: 'callcenter', name: 'Call Center & HR Wing', tag: 'Floor 3', blurb: 'Your call is important to us. Please hold. Do not hold.', size: { w: 30, h: 30 },
        scatter: { crate: [1, 2], cooler: [1, 1] },
        palette: { carpet: '#6e2c3a', tierCarpet: '#7a3442', trim: '#8a5a34', wall: '#e8dcc4', wallB: '#d4c7ad', edge: '#d0c3a8', base: '#2f343c', partition: '#a49c88', wood: '#8a5a34', sun: '255,226,190' },
        decor: {
          carpet: 'check', contrast: 0.8, wall: ['foam', 'window', 'foam', 'sign', 'window', 'foam'], wallB: ['foam', 'window', 'foam', 'clock', 'glassdoor'], sign: 'CALL CENTER',
          runners: [{ worn: true, cx0: -8.8, cx1: 14, cy0: -3.2, cy1: -1.6 }], litter: 14,
          strip: { cabinet_grey: 3, cooler_b: 1, plant: 2, bin: 1, printer: 1 },
        },
        // mezzanine along both back walls: 6 tiles deep, 30 px up, one flight of stairs down from each wing
        tiers: [
          { x0: 0, y0: 0, x1: 30, y1: 6, z: 30, stairs: [{ x0: 14, x1: 17, y0: 6, y1: 8.6, dir: 'y' }] },
          { x0: 0, y0: 0, x1: 6, y1: 30, z: 30, stairs: [{ x0: 6, x1: 8.6, y0: 18, y1: 21, dir: 'x' }] },
        ],
        obstacles: [
          // glass balustrade along the mezzanine edge, open at the stairs
          { kind: 'railing', cx: -5, cy: -9.12, w: 8, h: 0.2 }, { kind: 'railing', cx: 8.2, cy: -9.12, w: 12.4, h: 0.2 },
          { kind: 'railing', cx: -9.12, cy: -3, w: 0.2, h: 12 }, { kind: 'railing', cx: -9.12, cy: 10.2, w: 0.2, h: 8.4 },
          // up on the mezzanine: a row of HR desks, a glass HR office, filing
          ...bank(4.6, -12.4, 3, { opt: true }),
          ...wall(10.4, -14.3, 10.4, -9.4, [[-12.4, -10.8]], { kind: 'glasswall', z: 62, extra: { brk: true } }),
          { spr: 'desk_chair', brk: true, cx: 12.6, cy: -12.8 },
          ...bank(-12.2, -2.2, 3, { vert: true, alt: 1 }),
          { spr: 'cabinet_beige', cx: -13.6, cy: 8.6, flip: true }, { spr: 'desk_chair', brk: true, cx: -12.6, cy: 12, flip: true, opt: true },
          // call floor: round glass booths and tight rows of desks
          { kind: 'pod', brk: true, cx: -4.4, cy: -4.6, w: 2.2, h: 2.2, z: 62 }, { kind: 'pod', brk: true, cx: 3.2, cy: -5, w: 2.2, h: 2.2, z: 62, opt: true },
          { kind: 'pod', brk: true, cx: -4, cy: 1.2, w: 2.2, h: 2.2, z: 62 },
          ...bank(8.4, -0.2, 3), ...bank(8.4, 4.8, 3, { alt: 1 }), ...bank(8.4, 9.8, 3), ...bank(-0.6, 11.8, 3, { alt: 1, opt: true }),
          { spr: 'printer', brk: true, cx: -6.8, cy: 13.8 }, { spr: 'cooler_b', brk: true, cx: 13.8, cy: 13.6 },
          // broadcasting arrays: PA towers that pulse sonic rings until they are smashed (one up on the mezzanine)
          { kind: 'array', brk: true, obj: true, hp: 6, cx: -0.4, cy: -1.6, w: 0.9, h: 0.9, z: 96 }, { kind: 'array', brk: true, obj: true, hp: 6, cx: 3.4, cy: 7.4, w: 0.9, h: 0.9, z: 96 },
          { kind: 'array', brk: true, obj: true, hp: 6, cx: -12.4, cy: 4.6, w: 0.9, h: 0.9, z: 96 },
        ],
        hazards: [],
        rules: [{ type: 'ceiling', every: 4.5 }],
        objective: { type: 'arrays', need: 3, label: 'Deactivate broadcasting arrays' },
        waves: [
          { budget: 9, pool: { intern: 3, harpy: 1, siren: 1 } },
          { budget: 11, pool: { intern: 3, harpy: 2, siren: 1 } },
          { budget: 13, pool: { intern: 2, harpy: 2, siren: 2, talos: 1 } },
          { budget: 15, pool: { intern: 2, harpy: 2, siren: 2, talos: 1 } },
        ],
      },
      {
        id: 'tartarus', name: 'Executive Boardrooms', tag: 'Floor 4', blurb: 'The view is incredible. The meeting is mandatory.', size: { w: 30, h: 30 },
        scatter: { server: [1, 2], cooler: [0, 1] },
        palette: { carpet: '#7a2228', runner: '#5e1a1e', trim: '#d6b45a', wall: '#efe3c6', wallB: '#ddcfb0', wainscot: '#6b3a24', edge: '#cdbf9f', base: '#2a1a14', wood: '#6b3a24', leather: '#5a2a1a', sun: '255,214,160' },
        decor: {
          carpet: 'plain', contrast: 0.8, wallFirst: 'city', wall: ['city', 'city', 'picture', 'city'], wallB: ['city', 'picture', 'sign', 'city', 'clock'], sign: 'BOARD ROOM', outside: 'city',
          runners: [{ cx0: -14, cx1: 14, cy0: -1.5, cy1: 1.5, tex: 'pattern' }, { cx0: -1.5, cx1: 1.5, cy0: 1.5, cy1: 14, tex: 'pattern' }], litter: 4,
          strip: { palm: 1, cabinet_beige: 4, plant: 1, cooler_b: 1 },
        },
        obstacles: [
          // two glass-walled boardrooms off the sky corridor, each with a door on the corridor and one on the side
          ...wall(-14.3, -3, -3.4, -3, [[-9.4, -7.4]], { kind: 'glasswall', z: 76, extra: { brk: true } }),
          ...wall(-3.4, -14.3, -3.4, -3, [[-7.4, -5.6]], { kind: 'glasswall', z: 76, extra: { brk: true } }),
          { kind: 'table', cx: -8.8, cy: -8.6, w: 4.8, h: 1.4 },
          ...wall(3.4, -3, 14.3, -3, [[7.4, 9.4]], { kind: 'glasswall', z: 76, extra: { brk: true } }),
          ...wall(3.4, -14.3, 3.4, -3, [[-7.4, -5.6]], { kind: 'glasswall', z: 76, extra: { brk: true } }),
          { kind: 'table', cx: 8.8, cy: -8.6, w: 1.4, h: 4.8 },
          // two corner offices out front, glazed above a wood-panelled base
          ...wall(-14.3, 5, -4, 5, [[-10.2, -8.2]], { z: 30, extra: { glazed: 72 } }),
          ...wall(-4, 5, -4, 14.3, [[9, 11]], { z: 30, extra: { glazed: 72 } }),
          { spr: 'desk_chair', brk: true, cx: -9.4, cy: 9.4 }, { spr: 'cabinet_beige', cx: -13.6, cy: 7.6, flip: true },
          { kind: 'sofa', cx: -10, cy: 13.6, w: 2.8, h: 0.95, opt: true }, { spr: 'palm', cx: -5.4, cy: 6.6 },
          ...wall(4, 5, 14.3, 5, [[8.2, 10.2]], { z: 30, extra: { glazed: 72 } }),
          ...wall(4, 5, 4, 14.3, [[9, 11]], { z: 30, extra: { glazed: 72 } }),
          { spr: 'desk_chair', brk: true, cx: 10, cy: 8.2, flip: true }, { kind: 'sofa', cx: 13.4, cy: 11.6, w: 0.95, h: 2.8, opt: true }, { kind: 'ctable', cx: 11.2, cy: 11.6, w: 0.9, h: 1.6, opt: true },
          { spr: 'plant', cx: 13.6, cy: 6.4 }, { spr: 'cabinet_beige', cx: 6.6, cy: 13.8 },
          // the sky corridor: palms and a secretary's desk
          { spr: 'palm', cx: -2.8, cy: 3.4 }, { spr: 'palm', cx: 2.8, cy: 3.4 }, { spr: 'palm', cx: -13.6, cy: 1.8 }, { spr: 'palm', cx: 13.6, cy: 1.8 },
          { kind: 'counter', cx: 0, cy: -10.6, w: 3.6, h: 1.2 }, { spr: 'plant', cx: -2.6, cy: -12.8 }, { spr: 'plant', cx: 2.6, cy: -12.8 },
        ],
        hazards: [],
        rules: [{ type: 'cable', every: 4.5 }, { type: 'ceiling', every: 6 }, { type: 'alarm', every: 8, theme: 'fire' }],
        waves: [
          { budget: 10, pool: { intern: 3, harpy: 2, talos: 1, siren: 1 } },
          { budget: 13, pool: { intern: 3, harpy: 2, talos: 2, siren: 1 } },
          { fixed: ['vp'], budget: 6, pool: { intern: 2, harpy: 1 } },
        ],
      },
    ],

    // ───────────────────────── SYSTEM UPDATES (boons) ─────────────────────────
    // mods are ADDED into the player's stat sheet (see P.blankStats). instant.heal heals on pick.
    // Slots: Attack / Dash / Skill / Passive. Tags drive synergy bonuses below.
    boons: [
      { id: 'letterhead', name: 'Priority Patch', benefit: 'offense', icon: 'tie', slot: 'System Update',  tag: 'Perk',   rarity: 'common', desc: 'Light attacks deal +25% damage.', mods: { lightDmg: 0.25 } },
      { id: 'rush',       name: 'Hot Deploy', benefit: 'mobility', icon: 'thermos',       slot: 'System Update',    tag: 'Network',  rarity: 'common', desc: 'Dashing through enemies deals 1 damage.', mods: { dashDamage: 1 } },
      { id: 'thirdwing',  name: 'Extra Thread Pool', benefit: 'mobility', icon: 'thermos',          slot: 'System Update',    tag: 'Network',  rarity: 'rare',   desc: '+1 dash charge.', mods: { dashCharges: 1 } },
      { id: 'tailwind',   name: 'Cache Warmup', benefit: 'mobility', icon: 'mug',       slot: 'System Update',    tag: 'Network',  rarity: 'common', desc: 'Dash charges recover 30% faster.', mods: { dashRecharge: -0.3 } },
      { id: 'hardlanding',name: 'Rollback Strike', benefit: 'mobility', icon: 'thermos',        slot: 'System Update',    tag: 'Network',  rarity: 'common', desc: 'Dash Strikes deal +60% damage.', mods: { dashStrike: 0.6 } },
      { id: 'meltedwax',  name: 'Thermal Throttle', benefit: 'offense', icon: 'postertube',          slot: 'System Update',  tag: 'Thermal',    rarity: 'common', desc: 'Hits set enemies burning (1.5 dmg/sec for 2.5s).', mods: { burnDps: 1.5 } },
      { id: 'waxseal',    name: 'Overclock', benefit: 'offense', icon: 'postertube',            slot: 'System Update',  tag: 'Thermal',    rarity: 'rare',   desc: 'Heavy attacks +50% damage and burn harder.', mods: { heavyDmg: 0.5, burnDps: 1 } },
      { id: 'redtape',    name: 'Rate Limiter', benefit: 'defense', icon: 'tie',            slot: 'System Update',  tag: 'Policy', rarity: 'common', desc: 'Hits slow enemies by 35% for 1.5s.', mods: { slowOnHit: 0.35 } },
      { id: 'fineprint',  name: 'Debug Mode', benefit: 'offense', icon: 'tie',          slot: 'System Update', tag: 'Policy', rarity: 'rare',   desc: '+20% chance to crit for double damage.', mods: { crit: 0.2 } },
      { id: 'exitint',    name: 'Exit Handler', benefit: 'offense', icon: 'stapler',      slot: 'System Update', tag: 'Thermal',    rarity: 'rare',   desc: 'Slain enemies explode for 2 damage nearby.', mods: { killExplode: 2 } },
      { id: 'dental',     name: 'Health Check', benefit: 'defense', icon: 'lanyard',         slot: 'System Update', tag: 'Perk',   rarity: 'common', desc: '+1 max HP and heal 1 HP. Heal 1 HP after each floor.', mods: { maxHp: 1, healOnClear: 1 } },
      { id: 'options',    name: 'Ticket Bonus', benefit: 'defense', icon: 'lanyard',       slot: 'System Update', tag: 'Perk',   rarity: 'common', desc: '+50% Budget from solved tickets.', mods: { sev: 0.5 } },
      { id: 'opendoor',   name: 'Escalation Service', benefit: 'defense', icon: 'lanyard',    slot: 'Service',   tag: 'Policy', rarity: 'common', desc: 'Escalate: 35% shorter cooldown, 30% wider.', mods: { escCd: -0.35, escRadius: 0.3 } },
      { id: 'bulk',       name: 'Batch Service', benefit: 'offense', icon: 'stapler',          slot: 'Service',   tag: 'Perk',   rarity: 'rare',   desc: 'Stapler fires +2 staples that pierce 1 enemy.', mods: { staples: 2, pierce: 1 } },
      { id: 'standing',   name: 'Turbo Boost', benefit: 'mobility', icon: 'thermos',       slot: 'System Update', tag: 'Network',  rarity: 'common', desc: '+12% move speed.', mods: { moveSpeed: 0.12 } },
      // the three Performance Review headliners from the UI sheet (numbers scaled to a 10-HP game)
      { id: 'coffeerefill', name: 'Coffee Refill',          benefit: 'mobility', icon: 'mug',        sub: 'Stamina boost', slot: 'Benefit', tag: 'Network', rarity: 'common', desc: '+25% dash stamina recovery. Increased caffeine absorption: shorter cooldown on your roll.', mods: { dashRecharge: -0.25 } },
      { id: 'postertube',   name: 'Reinforced Poster Tube', benefit: 'offense',  icon: 'postertube', sub: 'Damage boost',  slot: 'Benefit', tag: 'Perk',    rarity: 'common', desc: '+35% poster swing damage and more knockback. Heavy-duty archival mailing tube.', mods: { lightDmg: 0.35, kb: 0.35 } },
      { id: 'lanyard',      name: 'Lanyard Badge Pass',     benefit: 'defense',  icon: 'badge',      sub: 'Health / shield', slot: 'Benefit', tag: 'Policy', rarity: 'rare', desc: '+2 max HP, 10% chance to shrug off a hit, and the first hit each wave is blocked. Access level upgraded.', mods: { maxHp: 2, resist: 0.1, waveShield: 1 } },
      { id: 'firstaid',     name: 'First-Aid Cabinet',      benefit: 'defense',  icon: 'lanyard',    sub: 'Recovery', slot: 'Benefit', tag: 'Perk', rarity: 'common', desc: 'Coffee machines and water coolers restore +1 HP more.', mods: { coffeeBonus: 1 } },
      { id: 'espresso',   name: 'Overnight Build', benefit: 'offense', icon: 'mug',         slot: 'System Update', tag: 'Perk',   rarity: 'epic',   desc: '+18% attack speed.', mods: { attackSpeed: 0.18 } },
    ],
    rarityWeights: { common: 60, rare: 30, epic: 10 },
    // Performance Review: one card per benefit line, Hades style. Trim colours from the UI sheet.
    benefits: {
      mobility: { label: 'Mobility', trim: '#a02828', face: '#f3d6d0', ink: '#7a1c1c', emblem: 'mug' },
      offense:  { label: 'Offense',  trim: '#d89028', face: '#f6e4bd', ink: '#8a5a10', emblem: 'tube' },
      defense:  { label: 'Defense',  trim: '#3f8a8c', face: '#d4ebe8', ink: '#1f5a5c', emblem: 'badge' },
    },
    rerollCost: 25,

    tagColors: { Network: '#7fd0ff', Thermal: '#ffb347', Policy: '#c9a2ff', Perk: '#9be08a' },
    tagBonuses: {
      Network:  { 2: { desc: 'Dash recharge 15% faster', mods: { dashRecharge: -0.15 } }, 3: { desc: 'Dash deals +1 damage', mods: { dashDamage: 1 } } },
      Thermal:    { 2: { desc: 'Burn lasts 1.5s longer', mods: { burnTime: 1.5 } },         3: { desc: 'Burn +1 dmg/sec', mods: { burnDps: 1 } } },
      Policy: { 2: { desc: '+10% crit chance', mods: { crit: 0.1 } },                  3: { desc: 'Slow +15%', mods: { slowOnHit: 0.15 } } },
      Perk:   { 2: { desc: '+25% Budget', mods: { sev: 0.25 } },                    3: { desc: '+1 max HP', mods: { maxHp: 1 } } },
    },

    // ───────────────────────── FACILITIES BLUEPRINTS (next-floor modifiers) ─────────────────────────
    blueprints: [
      { id: 'standard',  name: 'Standard Layout',  desc: 'No changes. Facilities calls this "the control group".', threat: 0, sev: 0, walls: 'normal', rarityBoost: 0 },
      { id: 'open',      name: 'Open Floor Plan',  desc: 'Fewer walls. +25% enemies. +50% Budget.', threat: 0.25, sev: 0.5, walls: 'less', rarityBoost: 0 },
      { id: 'partition', name: 'Partitioned Wing', desc: 'More cover. 10% fewer enemies.', threat: -0.1, sev: 0, walls: 'more', rarityBoost: 0 },
      { id: 'reorg',     name: 'Surprise Reorg',   desc: '+40% enemies. Updates are rarer and better.', threat: 0.4, sev: 0.2, walls: 'normal', rarityBoost: 1 },
    ],
    daedalusLines: [
      'The floor plan is a suggestion. The ceiling tiles are a liability.',
      'Please badge in. Please badge out. Please stop badging in.',
      'Do not thank me. Sign the release form.',
      'Every blueprint is final. Until the next reorg.',
      'The elevator is under maintenance. It has been since 1994.',
      'Fire drill at three. Actual fire at four.',
    ],
  };
})();
