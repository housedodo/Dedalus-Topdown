/* data.js — ALL tunable content lives here. Plain JS (not .json) so the game opens from file:// without a server.
 * To move to real JSON later: fetch() these objects and assign to DD.DATA before boot.
 * Rule of thumb: if a designer might want to change it, it's in this file, not in the logic.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const deg = (d) => (d * Math.PI) / 180;

  DD.DATA = {
    meta: { title: 'DYS-CORP: OVERTIME', version: '0.1 playtest' },

    // ───────────────────────── RUN RULES ─────────────────────────
    run: {
      baseArena: { w: 28, h: 28 }, // tiles (floors are hand-built for this size)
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
        name: 'VP of Operations', role: 'Elite', ai: 'elite', shape: 'vp', color: '#8a3a2e',
        hp: 46, r: 0.95, speed: 3.1, cost: 8, sev: 30, poise: 12, kbResist: 0.9, hgt: 84, gore: '#7a1c24', title: 'Vice President of Operations',
        elite: { cd: 1.0, chargeWindup: 1.0, chargeSpeed: 16, stunTime: 1.5, swingWindup: 0.45, swingRange: 3.0, swingArc: deg(130), dmg: 1, chargeDmg: 2 },
      },
    },

    // ───────────────────────── FLOORS ─────────────────────────
    // Layouts are hand-built for a 28 x 28 plate. Obstacle cx/cy are CENTRE-relative; tiers/stairs use absolute tiles
    // from the back corner. spr: a sheet sprite from tiles.js (footprint comes from the art); kind: a drawn fixture.
    // opt:true = removed by "Open Floor Plan". gate:true = security turnstile that opens and shuts on a timer.
    // Each visit the whole layout may be mirrored across the diagonal (world.js), so it reads fresh but stays designed.
    // Waves: budget = threat points spent from `pool` (weights). `fixed` = guaranteed spawns.
    floors: [
      {
        id: 'styx', name: 'Ground Floor Atrium', tag: 'Floor 1', blurb: 'Reception is closed. Please take a number.', size: { w: 28, h: 28 },
        scatter: { crate: [1, 3], cooler: [1, 1] },
        palette: { carpet: '#33406a', runner: '#26305a', trim: '#c9a24a', wall: '#efe5c8', wallB: '#ddd2b4', edge: '#d9cfb3', base: '#2f343c', partition: '#5f8a8c', wood: '#8a5a34', leather: '#8a4a2c', sun: '255,236,180' },
        decor: {
          carpet: 'check', contrast: 0.9, wallFirst: 'curtain', wall: ['curtain', 'curtain', 'picture', 'clock'], wallB: ['elevator', 'elevator', 'picture', 'clock', 'elevator', 'sign'], sign: 'RECEPTION',
          runners: [{ cx0: -1.7, cx1: 1.7, cy0: -13, cy1: 13 }, { cx0: -13, cx1: 13, cy0: -5.3, cy1: -2.9 }],
          mats: [[-5, -11.6], [4, -11.6]], litter: 10,
          strip: { palm: 2, plant: 2, cooler_a: 1, cabinet_beige: 1, bin: 1 },
        },
        obstacles: [
          // security line: rope, gates, x-ray, gates, rope, with open lanes between
          { kind: 'stanchions', cx: -11, cy: 0.6, w: 3, h: 0.3 },
          { kind: 'turnstile', gate: true, cx: -8.9, cy: 0.6, w: 0.9, h: 0.5 }, { kind: 'turnstile', gate: true, cx: -7.7, cy: 0.6, w: 0.9, h: 0.5 }, { kind: 'turnstile', gate: true, cx: -6.5, cy: 0.6, w: 0.9, h: 0.5 },
          { kind: 'xray', cx: -2.6, cy: 0.6, w: 1.6, h: 0.9 },
          { kind: 'turnstile', gate: true, cx: 4.6, cy: 0.6, w: 0.9, h: 0.5 }, { kind: 'turnstile', gate: true, cx: 5.8, cy: 0.6, w: 0.9, h: 0.5 }, { kind: 'turnstile', gate: true, cx: 7.0, cy: 0.6, w: 0.9, h: 0.5 },
          { kind: 'stanchions', cx: 11, cy: 0.6, w: 3, h: 0.3 },
          // reception
          { kind: 'counter', cx: 0, cy: -9, w: 6, h: 1.1 }, { kind: 'counter', cx: 9.4, cy: -7.6, w: 1.1, h: 3.6, opt: true },
          { kind: 'stanchions', cx: -4.8, cy: -6.3, w: 3.6, h: 0.3, opt: true }, { kind: 'stanchions', cx: 4.8, cy: -6.3, w: 3.6, h: 0.3, opt: true },
          // waiting lounges
          { kind: 'sofa', cx: -9.6, cy: 6.6, w: 2.6, h: 0.95 }, { kind: 'sofa', cx: -11.6, cy: 9.4, w: 0.95, h: 2.6 }, { kind: 'ctable', cx: -9.4, cy: 9.2, w: 1.6, h: 1.0 },
          { kind: 'sofa', cx: 9.4, cy: 10.6, w: 2.6, h: 0.95, opt: true }, { kind: 'ctable', cx: 9.4, cy: 8.4, w: 1.6, h: 1.0, opt: true },
          { spr: 'palm', cx: -12, cy: 5.4 }, { spr: 'palm', cx: 12, cy: 6.6 }, { spr: 'plant', cx: -4.6, cy: -9 }, { spr: 'plant', cx: 4.6, cy: -9 },
          { spr: 'cooler_a', brk: true, cx: 3.6, cy: 3.4 }, { spr: 'cabinet_grey', cx: 12, cy: -3.6, flip: true },
        ],
        hazards: [{ type: 'wet', cx: -5, cy: 4, r: 1.2 }, { type: 'wet', cx: 6, cy: -3.5, r: 1.1 }],
        rules: [],
        waves: [
          { budget: 5, pool: { intern: 1 } },
          { budget: 8, pool: { intern: 3, harpy: 1 } },
          { budget: 10, pool: { intern: 3, harpy: 2 } },
        ],
      },
      {
        id: 'bullpen', name: 'Open-Plan Bullpen', tag: 'Floor 2', blurb: 'Hot-desking was a mistake.', size: { w: 28, h: 28 },
        scatter: { crate: [2, 4], toner: [0, 1], cooler: [0, 1] },
        palette: { carpet: '#4a6468', trim: '#2f6f72', wall: '#ece4ce', wallB: '#d9d0b8', edge: '#d6ccb2', base: '#2f343c', partition: '#5f8a8c', wood: '#8a5a34', sun: '255,240,196' },
        decor: {
          carpet: 'check', contrast: 0.85, wall: ['window', 'window', 'cork', 'whiteboard', 'clock', 'window'], wallB: ['window', 'cork', 'window', 'vent', 'whiteboard'],
          runners: [{ worn: true, cx0: -1.5, cx1: 1.5, cy0: -13, cy1: 13 }, { worn: true, cx0: -13, cx1: 13, cy0: -0.9, cy1: 1.9 }], litter: 22,
          strip: { cabinet_grey: 3, copier: 1, cooler_a: 1, plant: 1, box_pallet: 1, bin_full: 1, printer: 1, fern: 1 },
        },
        obstacles: [].concat(
          ...[[-7.4, -9], [7.4, -9], [-7.4, -3.4], [7.4, -3.4], [-7.4, 5.6], [7.4, 5.6]].map(([x, y], i) => [ // cubicle pod: back spine, two desks, side panels
            { kind: 'partition', cx: x, cy: y - 0.75, w: 4.8, h: 0.22, deco: true },
            { spr: i % 2 ? 'desk_chair' : 'cubicle_desk', brk: true, cx: x - 1.2, cy: y },
            { spr: i % 2 ? 'cubicle_desk' : 'desk_chair', brk: true, cx: x + 1.2, cy: y, opt: true },
            { kind: 'partition', cx: x - 2.5, cy: y + 0.05, w: 0.22, h: 1.8 }, { kind: 'partition', cx: x + 2.5, cy: y + 0.05, w: 0.22, h: 1.8 },
          ]),
          [
            // Xerox hubs and the water cooler
            { spr: 'copier', brk: true, cx: 3.4, cy: -7.4 }, { spr: 'shredder', brk: true, cx: 3.4, cy: -5.4 }, { spr: 'printer', brk: true, cx: -3.4, cy: -7.2 },
            { spr: 'copier', brk: true, cx: -3.4, cy: 8.6, opt: true }, { spr: 'cooler_b', brk: true, cx: 3.4, cy: 8.8 },
            { spr: 'cabinet_grey', cx: -3.6, cy: -11.2 }, { spr: 'plant', cx: 3.6, cy: -11.4 },
            { spr: 'box', brk: true, cx: -11.6, cy: 1.2 }, { spr: 'box_open', brk: true, cx: 11.6, cy: -0.4 },
          ]),
        hazards: [{ type: 'cord', cx: -1.6, cy: -6.2, r: 1.0 }, { type: 'cord', cx: 6.5, cy: 0.6, r: 1.0 }, { type: 'cord', cx: -6.5, cy: 0.9, r: 0.9 }],
        rules: [{ type: 'shredder', every: 5.5 }, { type: 'alarm', every: 9, theme: 'steam' }],
        waves: [
          { budget: 9, pool: { intern: 3, harpy: 2 } },
          { budget: 12, pool: { intern: 3, harpy: 2, talos: 1 } },
          { budget: 14, pool: { intern: 2, harpy: 3, siren: 1, talos: 1 } },
        ],
      },
      {
        id: 'callcenter', name: 'Call Center & HR Wing', tag: 'Floor 3', blurb: 'Your call is important to us. Please hold. Do not hold.', size: { w: 28, h: 28 },
        scatter: { crate: [1, 2], cooler: [1, 1], toner: [0, 1] },
        palette: { carpet: '#6e2c3a', tierCarpet: '#7a3442', trim: '#8a5a34', wall: '#e8dcc4', wallB: '#d4c7ad', edge: '#d0c3a8', base: '#2f343c', partition: '#a49c88', wood: '#8a5a34', sun: '255,226,190' },
        decor: {
          carpet: 'check', contrast: 0.8, wall: ['foam', 'window', 'foam', 'sign', 'whiteboard', 'foam'], wallB: ['foam', 'window', 'foam', 'clock', 'glassdoor'], sign: 'CALL CENTER',
          runners: [{ worn: true, cx0: -6, cx1: 13, cy0: -0.6, cy1: 2.2 }], litter: 16,
          strip: { cabinet_grey: 2, cooler_b: 1, plant: 2, fern: 1, bin: 1, printer: 1 },
        },
        // mezzanine along both back walls: 6 tiles deep, 30 px up, one flight of stairs down from each wing
        tiers: [
          { x0: 0, y0: 0, x1: 28, y1: 6, z: 30, stairs: [{ x0: 13, x1: 16, y0: 6, y1: 8.6, dir: 'y' }] },
          { x0: 0, y0: 0, x1: 6, y1: 28, z: 30, stairs: [{ x0: 6, x1: 8.6, y0: 17, y1: 20, dir: 'x' }] },
        ],
        obstacles: [
          // glass balustrade along the mezzanine edge, open at the stairs
          { kind: 'railing', cx: -4.5, cy: -8.12, w: 7, h: 0.2 }, { kind: 'railing', cx: 7.5, cy: -8.12, w: 11, h: 0.2 },
          { kind: 'railing', cx: -8.12, cy: -2.6, w: 0.2, h: 10.8 }, { kind: 'railing', cx: -8.12, cy: 9.5, w: 0.2, h: 7 },
          // up on the mezzanine: HR desks and filing
          { spr: 'cubicle_desk', brk: true, cx: -1.5, cy: -11.2 }, { spr: 'desk_chair', brk: true, cx: 4.6, cy: -11.2 }, { spr: 'cubicle_desk', brk: true, cx: 9.6, cy: -11.2, opt: true },
          { spr: 'desk_chair', brk: true, cx: -11.2, cy: -1, flip: true }, { spr: 'cubicle_desk', brk: true, cx: -11.2, cy: 8, flip: true, opt: true },
          { spr: 'cabinet_beige', cx: -10.4, cy: 3.4, flip: true },
          // call floor: round glass booths and tight rows of desks
          { kind: 'pod', brk: true, cx: -2.2, cy: -3.4, w: 2.2, h: 2.2, z: 62 }, { kind: 'pod', brk: true, cx: 3.8, cy: -2.2, w: 2.2, h: 2.2, z: 62 },
          { kind: 'pod', brk: true, cx: -3.8, cy: 3.4, w: 2.2, h: 2.2, z: 62, opt: true },
          ...[2.6, 4.9, 7.2, 9.5, 11.8].map((x, i) => ({ spr: i % 2 ? 'desk_chair' : 'cubicle_desk', brk: true, cx: x, cy: 7.2, opt: i === 4 })),
          ...[2.6, 4.9, 7.2, 9.5, 11.8].map((x, i) => ({ spr: i % 2 ? 'cubicle_desk' : 'desk_chair', brk: true, cx: x, cy: 10.4 })),
          { kind: 'partition', cx: 7.2, cy: 6.45, w: 11.4, h: 0.22 }, { kind: 'partition', cx: 7.2, cy: 9.65, w: 11.4, h: 0.22, deco: true },
        ],
        hazards: [],
        rules: [{ type: 'alarm', every: 6, theme: 'sonic' }, { type: 'ceiling', every: 4 }],
        waves: [
          { budget: 10, pool: { intern: 3, harpy: 1, siren: 1 } },
          { budget: 13, pool: { intern: 2, harpy: 2, siren: 2, talos: 1 } },
          { budget: 15, pool: { intern: 2, harpy: 2, siren: 2, talos: 1 } },
        ],
      },
      {
        id: 'tartarus', name: 'Executive Boardrooms', tag: 'Floor 4', blurb: 'The view is incredible. The meeting is mandatory.', size: { w: 28, h: 28 },
        scatter: { server: [1, 2], cooler: [0, 1], crate: [0, 1] },
        palette: { carpet: '#7a2228', runner: '#5e1a1e', trim: '#d6b45a', wall: '#efe3c6', wallB: '#ddcfb0', wainscot: '#6b3a24', edge: '#cdbf9f', base: '#2a1a14', wood: '#6b3a24', leather: '#5a2a1a', sun: '255,214,160' },
        decor: {
          carpet: 'plain', contrast: 0.8, wallFirst: 'city', wall: ['city', 'city', 'picture', 'city'], wallB: ['city', 'picture', 'sign', 'city', 'clock'], sign: 'BOARD ROOM', outside: 'city',
          runners: [{ cx0: -13, cx1: 13, cy0: -1.4, cy1: 1.4, tex: 'pattern' }, { cx0: -1.4, cx1: 1.4, cy0: 1.4, cy1: 13, tex: 'pattern' }], litter: 6,
          strip: { palm: 2, cabinet_beige: 1, plant: 2, cooler_b: 1 },
        },
        obstacles: [
          // two glass-walled boardrooms off the sky corridor, each with a door on the corridor and one on the side
          { kind: 'glasswall', brk: true, cx: -10.8, cy: -2.8, w: 3.6, h: 0.2 }, { kind: 'glasswall', brk: true, cx: -5.6, cy: -2.8, w: 3.4, h: 0.2 },
          { kind: 'glasswall', brk: true, cx: -3.8, cy: -10.4, w: 0.2, h: 4.4 }, { kind: 'glasswall', brk: true, cx: -3.8, cy: -4.6, w: 0.2, h: 3.4, opt: true },
          { kind: 'table', cx: -8.4, cy: -7.6, w: 4.4, h: 1.3 },
          { kind: 'glasswall', brk: true, cx: 5.6, cy: -2.8, w: 3.4, h: 0.2 }, { kind: 'glasswall', brk: true, cx: 10.8, cy: -2.8, w: 3.6, h: 0.2 },
          { kind: 'glasswall', brk: true, cx: 3.8, cy: -10.4, w: 0.2, h: 4.4, opt: true }, { kind: 'glasswall', brk: true, cx: 3.8, cy: -4.6, w: 0.2, h: 3.4 },
          { kind: 'table', cx: 8.4, cy: -7.6, w: 1.3, h: 4.4 },
          // executive desks and a lounge out front
          { spr: 'desk_chair', brk: true, cx: -8.6, cy: 6.2 }, { spr: 'desk_chair', brk: true, cx: 8.8, cy: 5.4, flip: true },
          { kind: 'sofa', cx: -9.6, cy: 10.8, w: 2.6, h: 0.95, opt: true }, { kind: 'ctable', cx: -9.6, cy: 8.9, w: 1.5, h: 0.9, opt: true },
          { kind: 'sofa', cx: 10.8, cy: 10, w: 0.95, h: 2.6 },
          { spr: 'palm', cx: -2.6, cy: 3.4 }, { spr: 'palm', cx: 2.6, cy: 3.4 }, { spr: 'palm', cx: -12, cy: 1.6 }, { spr: 'palm', cx: 12, cy: 1.6 },
          { kind: 'pillar', cx: -5, cy: 11, w: 1.1, h: 1.1, z: 92, opt: true }, { kind: 'pillar', cx: 5, cy: 11, w: 1.1, h: 1.1, z: 92, opt: true },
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
      { id: 'letterhead', name: 'Priority Patch', slot: 'System Update',  tag: 'Perk',   rarity: 'common', desc: 'Light attacks deal +25% damage.', mods: { lightDmg: 0.25 } },
      { id: 'rush',       name: 'Hot Deploy',       slot: 'System Update',    tag: 'Network',  rarity: 'common', desc: 'Dashing through enemies deals 1 damage.', mods: { dashDamage: 1 } },
      { id: 'thirdwing',  name: 'Extra Thread Pool',          slot: 'System Update',    tag: 'Network',  rarity: 'rare',   desc: '+1 dash charge.', mods: { dashCharges: 1 } },
      { id: 'tailwind',   name: 'Cache Warmup',       slot: 'System Update',    tag: 'Network',  rarity: 'common', desc: 'Dash charges recover 30% faster.', mods: { dashRecharge: -0.3 } },
      { id: 'hardlanding',name: 'Rollback Strike',        slot: 'System Update',    tag: 'Network',  rarity: 'common', desc: 'Dash Strikes deal +60% damage.', mods: { dashStrike: 0.6 } },
      { id: 'meltedwax',  name: 'Thermal Throttle',          slot: 'System Update',  tag: 'Thermal',    rarity: 'common', desc: 'Hits set enemies burning (1.5 dmg/sec for 2.5s).', mods: { burnDps: 1.5 } },
      { id: 'waxseal',    name: 'Overclock',            slot: 'System Update',  tag: 'Thermal',    rarity: 'rare',   desc: 'Heavy attacks +50% damage and burn harder.', mods: { heavyDmg: 0.5, burnDps: 1 } },
      { id: 'redtape',    name: 'Rate Limiter',            slot: 'System Update',  tag: 'Policy', rarity: 'common', desc: 'Hits slow enemies by 35% for 1.5s.', mods: { slowOnHit: 0.35 } },
      { id: 'fineprint',  name: 'Debug Mode',          slot: 'System Update', tag: 'Policy', rarity: 'rare',   desc: '+20% chance to crit for double damage.', mods: { crit: 0.2 } },
      { id: 'exitint',    name: 'Exit Handler',      slot: 'System Update', tag: 'Thermal',    rarity: 'rare',   desc: 'Slain enemies explode for 2 damage nearby.', mods: { killExplode: 2 } },
      { id: 'dental',     name: 'Health Check',         slot: 'System Update', tag: 'Perk',   rarity: 'common', desc: '+1 max HP and heal 1 HP. Heal 1 HP after each floor.', mods: { maxHp: 1, healOnClear: 1 } },
      { id: 'options',    name: 'Ticket Bonus',       slot: 'System Update', tag: 'Perk',   rarity: 'common', desc: '+50% Budget from solved tickets.', mods: { sev: 0.5 } },
      { id: 'opendoor',   name: 'Escalation Service',    slot: 'Service',   tag: 'Policy', rarity: 'common', desc: 'Escalate: 35% shorter cooldown, 30% wider.', mods: { escCd: -0.35, escRadius: 0.3 } },
      { id: 'bulk',       name: 'Batch Service',          slot: 'Service',   tag: 'Perk',   rarity: 'rare',   desc: 'Stapler fires +2 staples that pierce 1 enemy.', mods: { staples: 2, pierce: 1 } },
      { id: 'standing',   name: 'Turbo Boost',       slot: 'System Update', tag: 'Network',  rarity: 'common', desc: '+12% move speed.', mods: { moveSpeed: 0.12 } },
      { id: 'espresso',   name: 'Overnight Build',         slot: 'System Update', tag: 'Perk',   rarity: 'epic',   desc: '+18% attack speed.', mods: { attackSpeed: 0.18 } },
    ],
    rarityWeights: { common: 60, rare: 30, epic: 10 },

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
