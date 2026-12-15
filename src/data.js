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
      baseArena: { w: 26, h: 26 }, // tiles
      shrinkPerFloor: 1.5,         // ← the shrinking-floor hook. 0 = off. Tiles lost per floor (arena never below minArena).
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
    // Obstacles are CENTER-RELATIVE so the layout survives arena resizing. opt:true = removed by "Open Floor Plan".
    // Waves: budget = threat points spent from `pool` (weights). `fixed` = guaranteed spawns.
    floors: [
      {
        id: 'styx', name: 'Reception Lobby', tag: 'Floor 1', blurb: 'Reception is closed. Please take a number.',
        scatter: { crate: [2, 4], cooler: [1, 2], toner: [1, 1], server: [0, 1] },
        palette: { floorA: '#34426a', floorB: '#3a4974', border: '#26304e', seam: 'rgba(0,0,0,0.22)', rug: '#2c3a60', rugLine: '#c9a24a', wall: '#e8dcc0', wallB: '#d6c8a8', wallLow: '#b8a988', trim: '#c9a24a', lip: '#5a5f68', light: '#fff4d6', obsTop: '#d8d2c4', obsA: '#b9b3a6', obsB: '#8f97a3' },
        decor: { floor: 'carpet', noRug: true, stencil: 'QUEUE HERE', wall: ['screen', 'poster', 'plain', 'board', 'window', 'screen'], strip: { kiosk: 3, bench: 2, plant: 2, cooler: 1, cabinet: 1, trophy: 1, bin: 1 }, low: { stanchion: 5, mat: 1, wetsign: 1 }, outer: { kiosk: 2, bench: 2, cabinet: 2, boxes: 2, plant: 1, pallet: 1, chairs: 1 } },
        obstacles: [
          { kind: 'desk', brk: true, cx: 0, cy: -9, w: 5, h: 1.4, z: 30, opt: true },
          { kind: 'turnstile', cx: -7.5, cy: 3.5, w: 1.0, h: 0.7, z: 38 }, { kind: 'turnstile', cx: -6.2, cy: 3.5, w: 1.0, h: 0.7, z: 38 }, { kind: 'turnstile', cx: -4.9, cy: 3.5, w: 1.0, h: 0.7, z: 38 },
          { kind: 'turnstile', cx: 4.9, cy: 3.5, w: 1.0, h: 0.7, z: 38 }, { kind: 'turnstile', cx: 6.2, cy: 3.5, w: 1.0, h: 0.7, z: 38 }, { kind: 'turnstile', cx: 7.5, cy: 3.5, w: 1.0, h: 0.7, z: 38 },
          { kind: 'kiosk', cx: -8, cy: -7.5, w: 1.0, h: 0.9, z: 66 }, { kind: 'kiosk', cx: 8, cy: -7.5, w: 1.0, h: 0.9, z: 66 },
          { kind: 'pillar', cx: -7, cy: 8, w: 1.6, h: 1.6, z: 72 }, { kind: 'pillar', cx: 7, cy: 8, w: 1.6, h: 1.6, z: 72 },
        ],
        hazards: [{ type: 'wet', cx: -5, cy: -2, r: 1.2 }, { type: 'wet', cx: 5, cy: 2.5, r: 1.1 }],
        rules: [],
        waves: [
          { budget: 5, pool: { intern: 1 } },
          { budget: 8, pool: { intern: 3, harpy: 1 } },
          { budget: 10, pool: { intern: 3, harpy: 2 } },
        ],
      },
      {
        id: 'bullpen', name: 'Open-Plan Bullpen', tag: 'Floor 2', blurb: 'Hot-desking was a mistake.',
        scatter: { toner: [2, 3], crate: [2, 4], cooler: [1, 2], server: [0, 1] },
        palette: { floorA: '#7b8c84', floorB: '#83948b', border: '#5e6e67', seam: 'rgba(0,0,0,0.18)', rug: '#6f8079', rugLine: '#1f5f62', wall: '#e6e0d0', wallB: '#d4cdb9', wallLow: '#b9b29d', trim: '#1f5f62', lip: '#5c6168', light: '#f4f8ff', obsTop: '#c9cfd6', obsA: '#a8b0ba', obsB: '#7d8aa0' },
        decor: { floor: 'carpet', noRug: true, lanes: true, stencil: 'LANE B', cables: true, wall: ['plain', 'board', 'board', 'board', 'vent', 'poster'], strip: { cabinet: 4, copier: 1, bin: 2, boxes: 1, plant: 1, extinguisher: 1 }, low: { shreds: 3, lowbox: 1, mat: 1 }, outer: { cabinet: 3, chairs: 3, boxes: 2, rack: 1, pallet: 1, bin: 1 } },
        obstacles: [
          { kind: 'wall', cx: -5, cy: -5, w: 7, h: 0.8, z: 46 }, { kind: 'wall', cx: -8.4, cy: -2, w: 0.8, h: 6, z: 46 },
          { kind: 'wall', cx: 5, cy: 5, w: 7, h: 0.8, z: 46 }, { kind: 'wall', cx: 8.4, cy: 2, w: 0.8, h: 6, z: 46 },
          { kind: 'wall', cx: 4.5, cy: -4.5, w: 0.8, h: 5, z: 46 }, { kind: 'wall', cx: -4.5, cy: 4.5, w: 0.8, h: 5, z: 46 },
          { kind: 'desk', brk: true, cx: -3, cy: -2, w: 2.6, h: 1.2, z: 28, opt: true }, { kind: 'desk', brk: true, cx: 3, cy: 2, w: 2.6, h: 1.2, z: 28, opt: true },
          { kind: 'pillar', cx: 0, cy: 0, w: 1.7, h: 1.7, z: 84 },
          { kind: 'pillar', cx: -9.5, cy: 9, w: 1.6, h: 1.6, z: 78, opt: true }, { kind: 'pillar', cx: 9.5, cy: -9, w: 1.6, h: 1.6, z: 78, opt: true },
        ],
        hazards: [{ type: 'cord', cx: -2, cy: 6.5, r: 1.0 }, { type: 'cord', cx: 6.5, cy: -2, r: 1.0 }, { type: 'cord', cx: -6.5, cy: 1.5, r: 0.9 }],
        rules: [{ type: 'shredder', every: 5.5 }, { type: 'alarm', every: 9, theme: 'steam' }],
        waves: [
          { budget: 9, pool: { intern: 3, harpy: 2 } },
          { budget: 12, pool: { intern: 3, harpy: 2, talos: 1 } },
          { budget: 14, pool: { intern: 2, harpy: 3, siren: 1, talos: 1 } },
        ],
      },
      {
        id: 'callcenter', name: 'Call Center', tag: 'Floor 3', blurb: 'Your call is important to us. Please hold. Do not hold.',
        scatter: { server: [1, 2], cooler: [1, 2], crate: [1, 3], toner: [0, 1] },
        palette: { floorA: '#7a3a44', floorB: '#83414b', border: '#5a2a32', seam: 'rgba(0,0,0,0.2)', rug: '#6e3440', rugLine: '#1f5f62', wall: '#ddd4c6', wallB: '#cbc1b1', wallLow: '#aea493', trim: '#7a2a36', lip: '#555a62', light: '#ffe6cc', obsTop: '#cfc8d6', obsA: '#aaa2b4', obsB: '#7d758e' },
        decor: { floor: 'carpet', noRug: true, waves: true, stencil: 'PLEASE HOLD', wall: ['foam', 'foam', 'wave', 'door', 'foam', 'window'], strip: { cabinet: 2, sofa: 2, cooler: 1, plant: 2, bin: 1, extinguisher: 1 }, low: { mat: 2, wetsign: 1, cone: 1 }, outer: { cabinet: 2, chairs: 3, sofa: 1, plant: 1, boxes: 1 } },
        obstacles: [
          { kind: 'pillar', cx: 0, cy: 0, w: 1.4, h: 1.4, z: 78 }, { kind: 'pillar', cx: -7.5, cy: -6.5, w: 1.2, h: 1.2, z: 72, opt: true }, { kind: 'pillar', cx: 7.5, cy: 6.5, w: 1.2, h: 1.2, z: 72, opt: true },
          { kind: 'glasspod', brk: true, cx: -5, cy: 4.5, w: 2.4, h: 2.4, z: 60 }, { kind: 'glasspod', brk: true, cx: 5, cy: -4.5, w: 2.4, h: 2.4, z: 60 },
          { kind: 'glasspod', brk: true, cx: -5.5, cy: -2.5, w: 2.2, h: 2.2, z: 60, opt: true }, { kind: 'glasspod', brk: true, cx: 5.5, cy: 2.5, w: 2.2, h: 2.2, z: 60, opt: true },
          { kind: 'desk', brk: true, cx: 0, cy: 8.5, w: 4.2, h: 1.2, z: 28, opt: true },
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
        id: 'tartarus', name: 'Executive Suite', tag: 'Floor 4', blurb: 'The view is incredible. The meeting is mandatory.',
        scatter: { cooler: [1, 2], server: [1, 2], crate: [1, 2] },
        palette: { floorA: '#8a2a2e', floorB: '#932f33', border: '#5e1c20', seam: 'rgba(0,0,0,0.2)', rug: '#7a2428', rugLine: '#d6b45a', wall: '#7a4a30', wallB: '#6a3e28', wallLow: '#55311f', trim: '#d6b45a', lip: '#3e2a20', light: '#ffe2b8', obsTop: '#a8744a', obsA: '#8a5a3a', obsB: '#6b4a36' },
        decor: { floor: 'carpet', stencil: 'EXECUTIVE ONLY', noRug: true, wall: ['city', 'city', 'redscreen', 'plain', 'city'], strip: { server: 2, trophy: 2, plant: 1, plant: 1, cabinet: 1 }, low: { mat: 1, wetsign: 1, shreds: 1 }, outer: { server: 2, cabinet: 2, boxes: 1, chairs: 2 } },
        obstacles: [
          { kind: 'table', cx: 0, cy: -1, w: 7, h: 2.2, z: 28 },
          { kind: 'desk', brk: true, cx: -6.5, cy: 6, w: 3.2, h: 1.3, z: 28 }, { kind: 'desk', brk: true, cx: 6.5, cy: 6, w: 3.2, h: 1.3, z: 28, opt: true },
          { kind: 'kiosk', cx: -7.5, cy: -5.5, w: 1.0, h: 1.0, z: 40 }, { kind: 'kiosk', cx: 7.5, cy: -5.5, w: 1.0, h: 1.0, z: 40 },
          { kind: 'pillar', cx: -7.5, cy: -8.5, w: 1.5, h: 1.5, z: 72, opt: true }, { kind: 'pillar', cx: 7.5, cy: -8.5, w: 1.5, h: 1.5, z: 72, opt: true },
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
