/* data.js — ALL tunable content lives here. Plain JS (not .json) so the game opens from file:// without a server.
 * To move to real JSON later: fetch() these objects and assign to DD.DATA before boot.
 * Rule of thumb: if a designer might want to change it, it's in this file, not in the logic.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const deg = (d) => (d * Math.PI) / 180;

  DD.DATA = {
    meta: { title: 'DAEDALUS, INC.', version: '0.1 playtest' },

    // ───────────────────────── RUN RULES ─────────────────────────
    run: {
      baseArena: { w: 26, h: 26 }, // tiles
      shrinkPerFloor: 1.5,         // ← the shrinking-floor hook. 0 = off. Tiles lost per floor (arena never below minArena).
      minArena: 12,
      threatPerDepth: 0.22,        // +22% threat budget per floor beyond the first
      heatThreat: 0.3,             // +30% threat per Heat level
      maxAlive: 14,                // concurrent enemy cap (readability + performance)
      healCost: 15,                // Severance for +1 HP at Daedalus's desk
      maxHeat: 3,
    },

    // ───────────────────────── PLAYER ─────────────────────────
    player: {
      hp: 6, speed: 6.4, radius: 0.32, invuln: 0.9, buffer: 0.14, comboReset: 0.55,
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
    },

    // ───────────────────────── ENEMIES ─────────────────────────
    // ai: key into DD.enemies AI table. shape: key into DD.render.shapes. cost: threat points.
    enemies: {
      intern: {
        name: 'Spartoi Intern', role: 'Rushdown', ai: 'rusher', shape: 'intern', color: '#c4364a',
        hp: 2, r: 0.34, speed: 3.7, cost: 1, sev: 2, poise: 0, kbResist: 0, hgt: 66, gore: '#8a1f2a',
        rusher: { range: 3.4, windup: 0.5, lungeSpeed: 12, lungeTime: 0.22, recover: 0.75, cd: 1.1 },
      },
      harpy: {
        name: 'Paper Harpy', role: 'Ranged', ai: 'shooter', shape: 'harpy', color: '#d9d2bd',
        hp: 3, r: 0.34, speed: 3.2, cost: 2, sev: 4, poise: 0, kbResist: 0.2, hgt: 80, gore: '#f2eee2', paper: true,
        shooter: { minD: 5, maxD: 8, cd: 2.3, windup: 0.65, count: 3, spread: 0.36, speed: 8, dmg: 1, recover: 0.5 },
      },
      talos: {
        name: 'Talos Security', role: 'Bruiser', ai: 'bruiser', shape: 'talos', color: '#b0762e',
        hp: 16, r: 0.8, speed: 2.1, cost: 4, sev: 9, poise: 4, kbResist: 0.85, hgt: 100, gore: '#ffb347', metal: true,
        bruiser: { range: 3.2, windup: 0.95, radius: 2.4, reach: 1.5, dmg: 2, recover: 1.0, cd: 1.4, scaldLife: 3.5 },
      },
      siren: {
        name: 'HR Siren', role: 'Buffer', ai: 'buffer', shape: 'siren', color: '#8d5fd3',
        hp: 5, r: 0.36, speed: 2.8, cost: 3, sev: 7, poise: 0, kbResist: 0, hgt: 84, gore: '#a98be0',
        buffer: { keepD: 7.5, cd: 5.0, windup: 0.8, targets: 2, shieldHits: 1, haste: 1.45, hasteTime: 4, range: 12 },
      },
      vp: {
        name: 'VP of Hunting', role: 'Elite', ai: 'elite', shape: 'vp', color: '#8a3a2e',
        hp: 46, r: 0.95, speed: 3.1, cost: 8, sev: 30, poise: 12, kbResist: 0.9, hgt: 130, gore: '#7a1c24', title: 'Vice President of Hunting',
        elite: { cd: 1.0, chargeWindup: 1.0, chargeSpeed: 16, stunTime: 1.5, swingWindup: 0.45, swingRange: 3.0, swingArc: deg(130), dmg: 1, chargeDmg: 2 },
      },
    },

    // ───────────────────────── FLOORS ─────────────────────────
    // Obstacles are CENTER-RELATIVE so the layout survives arena resizing. opt:true = removed by "Open Floor Plan".
    // Waves: budget = threat points spent from `pool` (weights). `fixed` = guaranteed spawns.
    floors: [
      {
        id: 'lobby', name: 'Lobby', tag: 'Floor 1', blurb: 'Reception is closed. The Spartoi are not.',
        palette: { floorA: '#3b4144', floorB: '#40474a', border: '#2c3235', seam: 'rgba(0,0,0,0.3)', rug: '#4d575a', rugLine: '#c2b790', wall: '#66707a', wallB: '#555f68', wallLow: '#434c54', trim: '#c2b790', lip: '#262c30', light: '#dcefe4', obsTop: '#97a0a5', obsA: '#7d868b', obsB: '#69737a' },
        decor: { wall: ['window', 'poster', 'plain', 'board', 'vent'], strip: { plant: 3, bust: 1, cabinet: 1, bin: 1, cooler: 1, extinguisher: 1 } },
        obstacles: [
          { kind: 'desk', cx: 0, cy: 0, w: 5, h: 1.5, z: 30, opt: true },
          { kind: 'pillar', cx: -7, cy: -7, w: 1.6, h: 1.6, z: 72 }, { kind: 'pillar', cx: 7, cy: -7, w: 1.6, h: 1.6, z: 72 },
          { kind: 'pillar', cx: -7, cy: 7, w: 1.6, h: 1.6, z: 72 },  { kind: 'pillar', cx: 7, cy: 7, w: 1.6, h: 1.6, z: 72 },
        ],
        hazards: [{ type: 'coffee', cx: -4, cy: 3.5, r: 1.5 }, { type: 'coffee', cx: 5, cy: -3, r: 1.3 }, { type: 'coffee', cx: 2, cy: 7.5, r: 1.2 }],
        rules: [],
        waves: [
          { budget: 5, pool: { intern: 1 } },
          { budget: 8, pool: { intern: 3, harpy: 1 } },
          { budget: 10, pool: { intern: 3, harpy: 2 } },
        ],
      },
      {
        id: 'openplan', name: 'Open Plan', tag: 'Floor 2', blurb: 'Collaborative workspace. Fire alarm test in progress.',
        palette: { floorA: '#363c46', floorB: '#3b424d', border: '#2a2f38', seam: 'rgba(0,0,0,0.3)', rug: '#46505e', rugLine: '#9fb2cc', wall: '#5f6b7c', wallB: '#4f5a69', wallLow: '#3e4756', trim: '#9fb2cc', lip: '#232830', light: '#d8e6f4', obsTop: '#8f9ba8', obsA: '#76828f', obsB: '#636f7c' },
        decor: { wall: ['window', 'window', 'board', 'poster', 'clock', 'vent'], strip: { cabinet: 3, copier: 2, cooler: 2, boxes: 2, plant: 2, bin: 1, vending: 1 } },
        obstacles: [
          { kind: 'desk', cx: -6.5, cy: -4, w: 3.2, h: 1.3, z: 28 }, { kind: 'desk', cx: -6.5, cy: 4, w: 3.2, h: 1.3, z: 28 },
          { kind: 'desk', cx: 6.5, cy: -4, w: 3.2, h: 1.3, z: 28 },  { kind: 'desk', cx: 6.5, cy: 4, w: 3.2, h: 1.3, z: 28 },
          { kind: 'desk', cx: 0, cy: -8.5, w: 4.5, h: 1.3, z: 28, opt: true }, { kind: 'desk', cx: 0, cy: 8.5, w: 4.5, h: 1.3, z: 28, opt: true },
          { kind: 'pillar', cx: 0, cy: 0, w: 1.6, h: 1.6, z: 72 },
        ],
        hazards: [],
        rules: [{ type: 'alarm', every: 5.5 }],
        waves: [
          { budget: 8, pool: { intern: 3, harpy: 1, siren: 1 } },
          { budget: 11, pool: { intern: 2, harpy: 2, siren: 1, talos: 1 } },
          { budget: 13, pool: { intern: 3, harpy: 2, talos: 2, siren: 1 } },
        ],
      },
      {
        id: 'cubicles', name: 'Cubicle Maze', tag: 'Floor 3', blurb: 'Daedalus built this part himself. He is not proud of it.',
        palette: { floorA: '#3a4039', floorB: '#3f453e', border: '#2c312c', seam: 'rgba(0,0,0,0.3)', rug: '#4b5348', rugLine: '#bcc28a', wall: '#646d62', wallB: '#545c52', wallLow: '#424a40', trim: '#bcc28a', lip: '#252a25', light: '#e3efd6', obsTop: '#939d8e', obsA: '#7a8478', obsB: '#667062' },
        decor: { wall: ['plain', 'board', 'board', 'vent', 'poster', 'window'], strip: { cabinet: 3, boxes: 3, rack: 2, copier: 1, bin: 1, extinguisher: 1 }, outer: { rack: 3, boxes: 3, cabinet: 2, pallet: 2, barrel: 2, pipe: 1, chairs: 2 } },
        obstacles: [
          { kind: 'wall', cx: -5, cy: -3.5, w: 7, h: 0.8, z: 46 }, { kind: 'wall', cx: 5, cy: 3.5, w: 7, h: 0.8, z: 46 },
          { kind: 'wall', cx: -3.5, cy: 5.5, w: 0.8, h: 6, z: 46 }, { kind: 'wall', cx: 3.5, cy: -5.5, w: 0.8, h: 6, z: 46 },
          { kind: 'pillar', cx: -9, cy: 0, w: 1.6, h: 1.6, z: 72 }, { kind: 'pillar', cx: 9, cy: 0, w: 1.6, h: 1.6, z: 72 },
          { kind: 'pillar', cx: 0, cy: -9, w: 1.6, h: 1.6, z: 72, opt: true }, { kind: 'pillar', cx: 0, cy: 9, w: 1.6, h: 1.6, z: 72, opt: true },
        ],
        hazards: [],
        rules: [{ type: 'lane', every: 6 }, { type: 'alarm', every: 9 }],
        waves: [
          { budget: 10, pool: { intern: 3, harpy: 2, talos: 1, siren: 1 } },
          { budget: 13, pool: { intern: 3, harpy: 2, talos: 1, siren: 1 } },
          { fixed: ['vp'], budget: 6, pool: { intern: 2, harpy: 1 } },
        ],
      },
    ],

    // ───────────────────────── PATENTS (boons) ─────────────────────────
    // mods are ADDED into the player's stat sheet (see P.blankStats). instant.heal heals on pick.
    // Slots: Attack / Dash / Skill / Passive. Tags drive synergy bonuses below.
    boons: [
      { id: 'letterhead', name: 'Embossed Letterhead', slot: 'Attack',  tag: 'Perk',   rarity: 'common', desc: 'Light attacks deal +25% damage.', mods: { lightDmg: 0.25 } },
      { id: 'rush',       name: 'Rush Delivery',       slot: 'Dash',    tag: 'Wings',  rarity: 'common', desc: 'Dashing through enemies deals 1 damage.', mods: { dashDamage: 1 } },
      { id: 'thirdwing',  name: 'Third Wing',          slot: 'Dash',    tag: 'Wings',  rarity: 'rare',   desc: '+1 dash charge.', mods: { dashCharges: 1 } },
      { id: 'tailwind',   name: 'Tailwind Memo',       slot: 'Dash',    tag: 'Wings',  rarity: 'common', desc: 'Dash charges recover 30% faster.', mods: { dashRecharge: -0.3 } },
      { id: 'hardlanding',name: 'Hard Landing',        slot: 'Dash',    tag: 'Wings',  rarity: 'common', desc: 'Dash Strikes deal +60% damage.', mods: { dashStrike: 0.6 } },
      { id: 'meltedwax',  name: 'Melted Wax',          slot: 'Attack',  tag: 'Wax',    rarity: 'common', desc: 'Hits set enemies burning (1.5 dmg/sec for 2.5s).', mods: { burnDps: 1.5 } },
      { id: 'waxseal',    name: 'Wax Seal',            slot: 'Attack',  tag: 'Wax',    rarity: 'rare',   desc: 'Heavy attacks +50% damage and burn harder.', mods: { heavyDmg: 0.5, burnDps: 1 } },
      { id: 'redtape',    name: 'Red Tape',            slot: 'Attack',  tag: 'Thread', rarity: 'common', desc: 'Hits slow enemies by 35% for 1.5s.', mods: { slowOnHit: 0.35 } },
      { id: 'fineprint',  name: 'Fine Print',          slot: 'Passive', tag: 'Thread', rarity: 'rare',   desc: '+20% chance to crit for double damage.', mods: { crit: 0.2 } },
      { id: 'exitint',    name: 'Exit Interview',      slot: 'Passive', tag: 'Wax',    rarity: 'rare',   desc: 'Slain enemies explode for 2 damage nearby.', mods: { killExplode: 2 } },
      { id: 'dental',     name: 'Dental Plan',         slot: 'Passive', tag: 'Perk',   rarity: 'common', desc: '+1 max HP and heal 1 HP. Heal 1 HP after each floor.', mods: { maxHp: 1, healOnClear: 1 } },
      { id: 'options',    name: 'Stock Options',       slot: 'Passive', tag: 'Perk',   rarity: 'common', desc: '+50% Severance from kills.', mods: { sev: 0.5 } },
      { id: 'opendoor',   name: 'Open Door Policy',    slot: 'Skill',   tag: 'Thread', rarity: 'common', desc: 'Escalate: 35% shorter cooldown, 30% wider.', mods: { escCd: -0.35, escRadius: 0.3 } },
      { id: 'bulk',       name: 'Bulk Order',          slot: 'Skill',   tag: 'Perk',   rarity: 'rare',   desc: 'Stapler fires +2 staples that pierce 1 enemy.', mods: { staples: 2, pierce: 1 } },
      { id: 'standing',   name: 'Standing Desk',       slot: 'Passive', tag: 'Wings',  rarity: 'common', desc: '+12% move speed.', mods: { moveSpeed: 0.12 } },
      { id: 'espresso',   name: 'Espresso IV',         slot: 'Passive', tag: 'Perk',   rarity: 'epic',   desc: '+18% attack speed.', mods: { attackSpeed: 0.18 } },
    ],
    rarityWeights: { common: 60, rare: 30, epic: 10 },

    tagColors: { Wings: '#7fd0ff', Wax: '#ffb347', Thread: '#c9a2ff', Perk: '#9be08a' },
    tagBonuses: {
      Wings:  { 2: { desc: 'Dash recharge 15% faster', mods: { dashRecharge: -0.15 } }, 3: { desc: 'Dash deals +1 damage', mods: { dashDamage: 1 } } },
      Wax:    { 2: { desc: 'Burn lasts 1.5s longer', mods: { burnTime: 1.5 } },         3: { desc: 'Burn +1 dmg/sec', mods: { burnDps: 1 } } },
      Thread: { 2: { desc: '+10% crit chance', mods: { crit: 0.1 } },                  3: { desc: 'Slow +15%', mods: { slowOnHit: 0.15 } } },
      Perk:   { 2: { desc: '+25% Severance', mods: { sev: 0.25 } },                    3: { desc: '+1 max HP', mods: { maxHp: 1 } } },
    },

    // ───────────────────────── DAEDALUS'S BLUEPRINTS (next-floor modifiers) ─────────────────────────
    blueprints: [
      { id: 'standard',  name: 'Standard Layout',  desc: 'No changes. Daedalus calls this "the control group".', threat: 0, sev: 0, walls: 'normal', rarityBoost: 0 },
      { id: 'open',      name: 'Open Floor Plan',  desc: 'Fewer walls. +25% enemies. +50% Severance.', threat: 0.25, sev: 0.5, walls: 'less', rarityBoost: 0 },
      { id: 'partition', name: 'Partitioned Wing', desc: 'More cover. 10% fewer enemies.', threat: -0.1, sev: 0, walls: 'more', rarityBoost: 0 },
      { id: 'reorg',     name: 'Surprise Reorg',   desc: '+40% enemies. Patents are rarer and better.', threat: 0.4, sev: 0.2, walls: 'normal', rarityBoost: 1 },
    ],
    daedalusLines: [
      'The floor plan is a suggestion. The ceiling is a liability.',
      'I built this place to keep one monster in. Management had other ideas.',
      'Wax is cheap. Feathers are not. Choose carefully.',
      'Do not thank me. Sign the release form.',
      'My son flew too high. Keep it to the middle path.',
      'Every blueprint is final. Until the next reorg.',
    ],
  };
})();
