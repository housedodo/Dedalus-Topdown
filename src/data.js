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
    meta: { title: 'DEADALUS: OVERTIME', version: '0.1 playtest' },

    // ───────────────────────── RUN RULES ─────────────────────────
    run: {
      baseArena: { w: 30, h: 30 }, // tiles (floors are hand-built for this size)
      shrinkPerFloor: 0,           // ← the shrinking-floor hook. 0 = off (hand-built layouts need a fixed size). Tiles lost per floor (arena never below minArena).
      minArena: 12,
      threatPerDepth: 0.14,        // +14% threat budget per floor beyond the first
      heatThreat: 0.3,             // +30% threat per Heat level
      maxAlive: 14,                // concurrent enemy cap (readability + performance)
      healCost: 15, healAmt: 2,    // Budget for +2 HP at Facilities desk (coffee is $10 for 3 but only after a floor; this works any time)
      maxHeat: 3,
    },

    // ───────────────────────── ENEMY CROWD AI (enemies.js) ─────────────────────────
    ai: {
      tokens: [2, 2, 3, 3, 4],     // attacks allowed at once, by floor (the last entry for deeper floors); +1 in overtime, +1 at Heat 2+
      rangedWeight: 0.5,           // a shooter / auditor wind-up uses half a token
      waitR: 1.4,                  // melee without a token wait this much further out than their attack range
      feint: 0.3,                  // chance a refused intern fakes a lunge
      ringEvery: 0.25,             // seconds between surround-ring reassignments
      ringNear: 9,                 // only chasers within this many tiles join the ring
      slotTol: 0.6,                // radians off their ring spot a melee may still start an attack from
      cornered: 0.45,              // seconds a backpedaller can be pinned before it shoves
      shove: { windup: 0.45, r: 1.5, push: 1.8, dmg: 0, cd: 3.5, escape: 0.45 },
      flee: { r: 3.6, time: 1.2, speed: 1.3, cd: 3.5 }, // HR Rep runs when the player gets this close
      busy: {
        wave0: true,               // the first wave of each floor starts unaware
        minFrom: 8,                // placed at least this far from the player's entrance
        pair: 0.45,                // chance the next one is chatting with the previous one
        hear: 3.0,                 // walks right up to them: noticed
        see: 7,                    // sight range, inside a cone in front of them, with a clear line
        cone: deg(120),
        notice: 2.6,               // how fast being in sight fills the "?" meter
        noise: 6.5,                // a swing is heard this far
        shout: 5,                  // someone who notices wakes the people this close
        alert: 0.5,                // the "!" beat before they act
        sneak: 2,                  // damage multiplier on the first hit while unaware
        maxT: 30,                  // they look up on their own after this long
      },
    },

    // ───────────────────────── PLAYER ─────────────────────────
    player: {
      hp: 10, speed: 6.4, moveCap: 0.5, radius: 0.32, invuln: 1.3, buffer: 0.14, comboReset: 0.55,
      dash: { charges: 2, time: 0.18, dist: 4.4, iframes: 0.15, recharge: 1.1, strikeWindow: 0.4 },
      charge: { moveMul: 0.45, full: 0.45 },
      stapler: { cd: 3.0, count: 3, spread: 0.26, speed: 16, dmg: 1, life: 0.75 },
      escalate: { cd: 8.0, radius: 3.0, dmg: 1, kb: 3.2, stagger: 0.8, iframe: 0.3 },
    },

    // ───────────────────────── WEAPONS ─────────────────────────
    // PRIMARY (LMB light chain / RMB heavy) and UTILITY (Q) slots. One schema for every weapon:
    //   style   sweep | banner | stagger | guard | flail | whip  (selects the RMB behaviour + swing look in player.js / render.js)
    //   icon    DD.uiArt key (pickups, shop, inventory, the sprite drawn at the head of the swing)
    //   arc     swing-trail colours [outer, inner] as 'r,g,b'
    //   light[] chain frames, heavy = RMB frame. Frame fields (seconds / tiles / radians):
    //     startup active recover | range arc | dmg lunge kb (knockback impulse, <0 pulls) | hitstop shake
    //     poise (stagger damage vs poise bars) | hitstun (stagger s on poise-0 enemies) | recoil (player pushback on hit)
    //     sweet {from, mul, text} (whip tip bonus) | ticks (multi-hit spins: hits per target) | stamina (coffee cups spent)
    //     callout 'whack' | 'thud' (comic callout on hit) | paper n (sheets thrown on hit)
    //   guard   (style 'guard') {arc, moveMul, perfect, counter, counterMul, cost}
    // Old ids from saves map through weaponAlias.
    weapon: 'posterClub',
    weaponAlias: { letterOpener: 'posterClub', fireExtinguisher: 'heavyStapler', ringBinder: 'clipboard' },
    weapons: {
      posterClub: {
        name: 'Rolled Poster Club', style: 'sweep', icon: 'w_poster', arc: ['200,226,255', '244,250,255'], cost: 0,
        desc: 'Fast close-range sweeps. Three-hit chain, wide finisher.',
        light: [
          { startup: 0.06, active: 0.08, recover: 0.16, range: 2.0, arc: deg(110), dmg: 1, lunge: 0.7, kb: 0.5, hitstop: 0.04,  shake: 1.5, poise: 1, hitstun: 0.28 },
          { startup: 0.06, active: 0.08, recover: 0.18, range: 2.1, arc: deg(120), dmg: 1, lunge: 0.8, kb: 0.6, hitstop: 0.045, shake: 2,   poise: 1, hitstun: 0.28 },
          { startup: 0.10, active: 0.10, recover: 0.30, range: 2.4, arc: deg(170), dmg: 2, lunge: 1.4, kb: 1.5, hitstop: 0.075, shake: 4,   poise: 2, hitstun: 0.4, callout: 'whack' },
        ],
        heavy: { startup: 0.10, active: 0.11, recover: 0.34, range: 2.8, arc: deg(150), dmg: 3, lunge: 1.8, kb: 2.4, hitstop: 0.10, shake: 7, poise: 4, hitstun: 0.6, fullMul: 1.6, fullRange: 0.5, callout: 'whack' },
        dashStrike: { dmgMul: 1.6, rangeAdd: 0.5, arcAdd: deg(30), lunge: 2.6, poiseAdd: 2 },
      },
      banner: {
        name: 'Rolled Corporate Banner', style: 'banner', icon: 'w_banner', arc: ['255,236,200', '255,250,235'], cost: 55,
        desc: 'Long reach, huge arcs, big knockback. Slower to swing.',
        light: [
          { startup: 0.10, active: 0.10, recover: 0.22, range: 2.9, arc: deg(180), dmg: 1, lunge: 0.5, kb: 1.1, hitstop: 0.05, shake: 2, poise: 1, hitstun: 0.32 },
          { startup: 0.10, active: 0.10, recover: 0.24, range: 3.0, arc: deg(190), dmg: 1, lunge: 0.5, kb: 1.2, hitstop: 0.05, shake: 2, poise: 1, hitstun: 0.32 },
          { startup: 0.14, active: 0.12, recover: 0.36, range: 3.3, arc: deg(220), dmg: 2.5, lunge: 0.9, kb: 2.4, hitstop: 0.08, shake: 5, poise: 3, hitstun: 0.5, callout: 'whack' },
        ],
        heavy: { startup: 0.16, active: 0.14, recover: 0.42, range: 3.6, arc: deg(250), dmg: 3.5, lunge: 1.0, kb: 3.2, hitstop: 0.11, shake: 8, poise: 4, hitstun: 0.7, fullMul: 1.5, fullRange: 0.4, stamina: 0.5, callout: 'whack' },
        dashStrike: { dmgMul: 1.5, rangeAdd: 0.4, arcAdd: deg(20), lunge: 2.2, poiseAdd: 2 },
      },
      heavyStapler: {
        name: 'Heavy Stapler', style: 'stagger', icon: 'w_stapler', arc: ['150,160,176', '230,236,244'], cost: 75,
        desc: 'Short, punchy, high stagger. Crisp hit-stop and recoil.',
        light: [
          { startup: 0.07, active: 0.07, recover: 0.20, range: 1.7, arc: deg(95), dmg: 2, lunge: 0.6, kb: 0.9, hitstop: 0.08, shake: 3, poise: 3, hitstun: 0.5, recoil: 0.25 },
          { startup: 0.07, active: 0.07, recover: 0.22, range: 1.7, arc: deg(95), dmg: 2, lunge: 0.6, kb: 0.9, hitstop: 0.08, shake: 3, poise: 3, hitstun: 0.5, recoil: 0.25 },
          { startup: 0.12, active: 0.09, recover: 0.34, range: 1.9, arc: deg(120), dmg: 3, lunge: 1.0, kb: 1.8, hitstop: 0.12, shake: 6, poise: 5, hitstun: 0.8, recoil: 0.4, callout: 'thud' },
        ],
        heavy: { startup: 0.14, active: 0.10, recover: 0.44, range: 2.1, arc: deg(130), dmg: 5, lunge: 1.2, kb: 2.2, hitstop: 0.16, shake: 10, poise: 8, hitstun: 1.4, fullMul: 1.4, fullRange: 0.3, recoil: 0.5, stamina: 0.5, callout: 'thud' },
        dashStrike: { dmgMul: 1.6, rangeAdd: 0.3, arcAdd: deg(20), lunge: 2.4, poiseAdd: 3 },
      },
      clipboard: {
        name: 'Clipboard Shield', style: 'guard', icon: 'w_clip', arc: ['168,112,64', '240,222,190'], cost: 50,
        desc: 'Hold RMB to guard your front (blocks hits and bats bullets back). Release to bash. A last-moment guard opens a counter.',
        light: [
          { startup: 0.06, active: 0.08, recover: 0.18, range: 1.8, arc: deg(120), dmg: 1, lunge: 0.6, kb: 1.0, hitstop: 0.05, shake: 2, poise: 2, hitstun: 0.35 },
          { startup: 0.06, active: 0.08, recover: 0.20, range: 1.8, arc: deg(120), dmg: 1, lunge: 0.6, kb: 1.0, hitstop: 0.05, shake: 2, poise: 2, hitstun: 0.35 },
          { startup: 0.09, active: 0.09, recover: 0.30, range: 2.0, arc: deg(140), dmg: 2, lunge: 1.0, kb: 1.8, hitstop: 0.07, shake: 4, poise: 3, hitstun: 0.5, callout: 'thud', paper: 3 },
        ],
        heavy: { startup: 0.05, active: 0.10, recover: 0.30, range: 2.0, arc: deg(140), dmg: 2, lunge: 1.4, kb: 2.6, hitstop: 0.09, shake: 6, poise: 6, hitstun: 1.0, fullMul: 1, fullRange: 0, callout: 'thud', paper: 5 },
        guard: { arc: deg(130), moveMul: 0.45, perfect: 0.18, counter: 1.0, counterMul: 2, cost: 0.35 },
        dashStrike: { dmgMul: 1.5, rangeAdd: 0.3, arcAdd: deg(20), lunge: 2.4, poiseAdd: 2 },
      },
      tapeFlail: {
        name: 'Tape Dispenser Flail', style: 'flail', icon: 'w_tape', arc: ['214,196,150', '250,240,214'], cost: 55,
        desc: 'Heavy wide swings. RMB spins it around you and hits everything three times (1 coffee cup).',
        light: [
          { startup: 0.11, active: 0.10, recover: 0.24, range: 2.6, arc: deg(190), dmg: 1.5, lunge: 0.4, kb: 1.4, hitstop: 0.06, shake: 3, poise: 2, hitstun: 0.4 },
          { startup: 0.11, active: 0.10, recover: 0.26, range: 2.6, arc: deg(190), dmg: 1.5, lunge: 0.4, kb: 1.4, hitstop: 0.06, shake: 3, poise: 2, hitstun: 0.4 },
          { startup: 0.15, active: 0.12, recover: 0.36, range: 2.8, arc: deg(230), dmg: 2.5, lunge: 0.6, kb: 2.2, hitstop: 0.09, shake: 5, poise: 3, hitstun: 0.5, callout: 'whack' },
        ],
        heavy: { startup: 0.10, active: 0.50, recover: 0.30, range: 2.5, arc: Math.PI * 2, dmg: 1.2, lunge: 0, kb: 1.2, hitstop: 0.03, shake: 3, poise: 2, hitstun: 0.4, fullMul: 1.3, fullRange: 0.3, ticks: 3, stamina: 1, callout: 'whack' },
        dashStrike: { dmgMul: 1.5, rangeAdd: 0.3, arcAdd: deg(30), lunge: 2.2, poiseAdd: 2 },
      },
      phoneCord: {
        name: 'Corded Telephone', style: 'whip', icon: 'w_phone', arc: ['70,84,104', '170,190,214'], cost: 45,
        desc: 'A long, thin lash. The receiver end hits hardest. RMB yanks a target to you and stuns it.',
        light: [
          { startup: 0.09, active: 0.07, recover: 0.20, range: 3.4, arc: deg(36), dmg: 1, lunge: 0.2, kb: 0.4, hitstop: 0.05, shake: 2, poise: 1, hitstun: 0.32, sweet: { from: 0.7, mul: 1.75, text: 'RING!' } },
          { startup: 0.09, active: 0.07, recover: 0.22, range: 3.4, arc: deg(36), dmg: 1, lunge: 0.2, kb: 0.4, hitstop: 0.05, shake: 2, poise: 1, hitstun: 0.32, sweet: { from: 0.7, mul: 1.75, text: 'RING!' } },
          { startup: 0.12, active: 0.08, recover: 0.30, range: 3.8, arc: deg(60), dmg: 2, lunge: 0.4, kb: 1.0, hitstop: 0.07, shake: 3, poise: 2, hitstun: 0.45, sweet: { from: 0.7, mul: 1.75, text: 'RING!' }, callout: 'whack' },
        ],
        heavy: { startup: 0.12, active: 0.09, recover: 0.36, range: 4.2, arc: deg(44), dmg: 2, lunge: 0, kb: -2.6, hitstop: 0.09, shake: 5, poise: 5, hitstun: 1.2, fullMul: 1.4, fullRange: 0.6, stamina: 0.5, callout: 'thud' },
        dashStrike: { dmgMul: 1.5, rangeAdd: 0.4, arcAdd: deg(10), lunge: 2.0, poiseAdd: 2 },
      },
    },
    // UTILITY slot (Q). kind 'volley' = straight projectiles, 'lob' = thrown arc that splashes where it lands.
    utility: 'stapler',
    utilities: {
      stapler: { name: 'Stapler Volley', kind: 'volley', icon: 'w_staplerf', cost: 0, desc: 'Q fires a fan of staples.' },
      thermos: { name: 'Coffee Thermos', kind: 'lob', icon: 'w_thermos', cost: 45, cd: 5.5, range: 6.5, flight: 0.45, radius: 1.8, dmg: 2, burn: 2, kb: 1.2, poise: 3, hitstun: 0.6,
                 desc: 'Q lobs a hot thermos at the cursor: 2 damage splash, scalds (burn) and stuns.' },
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
        hp: 4, r: 0.34, speed: 3.2, cost: 2, sev: 4, poise: 0, kbResist: 0.2, hgt: 66, gore: '#8a1f2a', paper: true,
        shooter: { minD: 5, maxD: 8, cd: 2.6, windup: 0.8, count: 3, spread: 0.36, speed: 8, dmg: 1, recover: 0.5 },
      },
      talos: {
        name: 'Security Guard', role: 'Bruiser', ai: 'bruiser', shape: 'talos', color: '#b0762e',
        hp: 16, r: 0.8, speed: 2.1, cost: 4, sev: 9, poise: 4, kbResist: 0.85, hgt: 72, gore: '#ffb347', metal: true,
        bruiser: { range: 3.2, windup: 1.1, radius: 2.4, reach: 1.5, dmg: 1, recover: 1.0, cd: 1.4, scaldLife: 3.5 },
      },
      siren: {
        name: 'HR Rep', role: 'Buffer', ai: 'buffer', shape: 'siren', color: '#8d5fd3',
        hp: 6, r: 0.36, speed: 2.8, cost: 3, sev: 7, poise: 0, kbResist: 0, hgt: 66, gore: '#a98be0',
        buffer: { keepD: 7.5, cd: 4.2, windup: 0.8, targets: 2, shieldHits: 2, haste: 1.45, hasteTime: 5, range: 12 },
      },
      vp: {
        name: 'VP of Hunting', role: 'Elite', ai: 'elite', shape: 'vp', color: '#8a3a2e',
        hp: 46, r: 0.95, speed: 3.1, cost: 8, sev: 30, poise: 12, kbResist: 0.9, hgt: 84, gore: '#7a1c24', title: 'VP of Hunting — Overtime Review',
        elite: { cd: 1.0, chargeWindup: 1.0, chargeSpeed: 16, stunTime: 1.5, swingWindup: 0.45, swingRange: 3.0, swingArc: deg(130), dmg: 1, chargeDmg: 2 },
      },
      // ── IT DEPARTMENT (tools/build_it.py cuts assets/it-dept-sheet.webp). Server-room staff; they also turn up on floors 3-4.
      it_help: {
        name: 'Help Desk Junior', role: 'Rushdown', ai: 'rusher', shape: 'it_help', color: '#7fa6d0',
        hp: 3, r: 0.34, speed: 3.6, cost: 1, sev: 3, poise: 0, kbResist: 0, hgt: 68, gore: '#8a1f2a', reboot: 0.6, // turned off and on again: gets up once at 60% HP
        rusher: { range: 3.2, windup: 0.7, lungeSpeed: 10, lungeTime: 0.24, recover: 0.9, cd: 1.7 },
      },
      it_clerk: {
        name: 'Server Closet Clerk', role: 'Ranged', ai: 'shooter', shape: 'it_clerk', color: '#b8443a',
        hp: 4, r: 0.36, speed: 2.9, cost: 2, sev: 5, poise: 0, kbResist: 0.2, hgt: 68, gore: '#8a1f2a',
        shooter: { minD: 4.5, maxD: 8, cd: 3.4, windup: 0.95, count: 1, spread: 0, speed: 6.5, dmg: 1, recover: 0.7, r: 0.34, color: '#d9d2b8', look: 'crt', drain: 1 }, // drain: a hit also blue-screens your dash (loses a charge)
        // sheet 08 (src/itheavy.js): frame lists into the 6x4 atlas, ms per frame. `states` picks the clip for an AI state
        // (anything else plays idle); the lift holds its last frame (CRT overhead) until the wind-up telegraph ends;
        // the CRT projectile leaves the hand on frame 6. hit = the frame shown while staggered.
        anim: { sheet: 'it_heavy', hit: 10, states: { windup: 'lift', throw: 'throw', recover: 'recover' }, clips: {
          idle: { f: [0, 1], ms: 180, loop: true },
          lift: { f: [2, 3, 4], ms: 110 },
          throw: { f: [5, 6, 7, 8], ms: 90, ev: { 6: 'release' } },
          recover: { f: [9, 10, 11], ms: 120 },
        } },
      },
      it_admin: {
        name: 'Sysadmin', role: 'Bruiser', ai: 'bruiser', shape: 'it_admin', color: '#5a6a3a',
        hp: 12, r: 0.6, speed: 2.4, cost: 3, sev: 8, poise: 3, kbResist: 0.7, hgt: 72, gore: '#8a1f2a', dmgCap: 2, // access control: no single hit does more than 2 (crits and explosions are capped)
        bruiser: { range: 2.8, windup: 0.95, radius: 1.9, reach: 1.2, dmg: 1, recover: 0.9, cd: 1.5, scaldLife: 2.0 },
        // sheet 08: keyboard raised (held on frame 15 through the telegraph), slam, the keyboard bursts on frame 17
        // (AoE, debris, shake), then debris_follow runs straight into aftermath during the recovery
        anim: { sheet: 'it_heavy', hit: 21, states: { windup: 'windup', slam: 'slam', recover: 'debris_follow' }, clips: {
          idle: { f: [12], ms: 200, loop: true },
          windup: { f: [13, 14, 15], ms: 110 },
          slam: { f: [16, 17], ms: 80, ev: { 17: 'smash' } },
          debris_follow: { f: [18, 19, 20], ms: 90, next: 'aftermath' },
          aftermath: { f: [21, 22, 23], ms: 140 },
        } },
      },
      it_audit: {
        name: 'IT Auditor', role: 'Debuffer', ai: 'auditor', shape: 'it_audit', color: '#c9c2b0',
        hp: 5, r: 0.34, speed: 2.7, cost: 3, sev: 7, poise: 0, kbResist: 0, hgt: 68, gore: '#8a1f2a', paper: true,
        auditor: { keepD: 6.5, range: 10, cd: 4.2, windup: 1.0, radius: 1.8, life: 3.5, slow: 0.55, dmg: 1, recover: 0.8 },
      },
      it_cio: {
        name: 'CIO Sterling', role: 'Elite', ai: 'elite', shape: 'it_cio', color: '#2a3550', title: 'Chief Information Officer — CIO Sterling',
        hp: 40, r: 0.7, speed: 3.0, cost: 8, sev: 28, poise: 10, kbResist: 0.9, hgt: 82, gore: '#7a1c24',
        elite: { cd: 1.1, chargeWindup: 1.0, chargeSpeed: 14, stunTime: 1.4, swingWindup: 0.5, swingRange: 2.8, swingArc: deg(140), dmg: 1, chargeDmg: 2 },
      },
      // ── FLOOR BOSSES (bosses.js). role 'Boss' = boss bar + intro card + defeat pose; boss.frames maps AI poses → DD.uiArt keys.
      //    Two phases each: the second starts at boss.phase2 (fraction of HP) with a banner. All attacks telegraph on the floor.
      linda: { // Linda Sterling (sheet 07, src/bossart.js): desk-bound at reception, then out on the floor
        name: 'Linda Sterling', role: 'Boss', ai: 'linda', shape: 'boss', color: '#9a4a5e', title: 'Head of Reception — Linda Sterling',
        hp: 80, r: 0.85, speed: 2.6, cost: 10, sev: 45, poise: 20, kbResist: 0.95, hgt: 86, gore: '#8a1f2a', paper: true,
        boss: { floor: 1, face: 'linda_face', art: 'linda', line: 'Do you have an appointment? You do not have an appointment.', phase2: 0.5,
                p2: 'LINDA LEAVES THE DESK', p2sub: 'Overtime enforcement is now in effect', p2line: 'THAT IS IT. I am coming OVER there.',
                frames: { desk: 'linda_desk', alarm: 'linda_alarm', idle: 'linda_throw', throw: 'linda_throw', slam: 'linda_slam', down: 'linda_down' } },
        linda: {
          // phase 1, at the desk: idle → (throw volley | alarm | duck) → idle
          idle: 1.1, alarmEvery: 3, adds: ['intern', 'intern'], maxAdds: 5,
          alarmReach: 0.9, alarmSlam: 0.35, alarmRecoil: 0.45,                  // 02 reach (telegraph) → 03 slam (adds) → 04 recoil
          throwWind: 0.7, throwRelease: 0.3, throwMid: 0.55,                    // 05 windup → 06 release (fan) → 07 step out (wide spread)
          files: 5, filesMid: 7, spread: 0.95, spreadMid: 1.5, speed: 7.5, step: 0.55,
          duckAfter: 6, duckWindow: 1.6, duck: 1.4, duckCut: 0.3,              // 08: after 6 dmg in 1.6 s she ducks; hits do 30 %
          // the switch: duck, vault the counter, land on the lobby floor, 09 rage stance
          vault: 0.6, land: 0.9, landR: 2.2,
          // phase 2, on the floor: 09 stance/walk → 10 megaphone | 11 cyclone | 12 charge; 13 stagger; 14 → 15 defeat
          cd: 1.2, megaWind: 0.75, megaShow: 0.45, megaRange: 5.2, megaArc: 1.2, push: 1.4,
          cycWind: 0.5, cycTime: 2.4, cycR: 1.9, cycTick: 0.55, cycSpeed: 1.6, cycBurst: 12,
          chargeWind: 0.75, chargeSpeed: 12.5, chargeTime: 0.85, chargeDmg: 2, stun: 1.3,
          dmg: 1,
        },
      },
      gary: {
        name: 'Gary', role: 'Boss', ai: 'gary', shape: 'boss', color: '#7a6a4a', title: 'Regional Facilities Manager — Gary',
        hp: 98, r: 0.85, speed: 2.4, cost: 10, sev: 50, poise: 23, kbResist: 0.95, hgt: 86, gore: '#8a1f2a',
        boss: { floor: 2, face: 'gary_face', line: 'Who tracked toner across MY carpet?', phase2: 0.5, p2: 'THE BUFFER GOT AWAY FROM HIM', p2sub: 'Runaway floor buffer — watch the puddles',
                frames: { ride: 'gary_ride', idle: 'gary_ride', rush: 'gary_rush', wrench: 'gary_wrench', foot: 'gary_wrench', stun: 'gary_down', down: 'gary_down' } },
        gary: { rushWind: 0.9, rushSpeed: 11, rushTime: 1.1, rushW: 1.7, puddleEvery: 0.55, puddleLife: 9, wrenchRange: 2.7, wrenchArc: deg(120), wrenchWind: 0.6, signCd: 3.2, stun: 1.3, buffer: { speed: 6.5, r: 0.9, dmg: 1 }, dmg: 1, rushDmg: 2 },
      },
      kane: {
        name: 'Mrs. Kane', role: 'Boss', ai: 'kane', shape: 'boss', color: '#5a3a7a', title: 'Director of Human Resources — Mrs. Kane',
        hp: 90, r: 0.8, speed: 2.9, cost: 10, sev: 55, poise: 21, kbResist: 0.95, hgt: 84, gore: '#a98be0', paper: true,
        boss: { floor: 3, face: 'kane_face', line: 'This conversation is being documented.', phase2: 0.5, p2: 'MANDATORY TRAINING', p2sub: 'Dash through the sound waves',
                frames: { idle: 'kane_point', mega: 'kane_mega', point: 'kane_point', binder: 'kane_binder', double: 'kane_double', down: 'kane_down' } },
        kane: { keepD: 6.5, megaWind: 0.9, megaRange: 7.5, megaArc: deg(55), push: 3.2, pointWind: 0.8, adds: ['siren', 'intern'], maxAdds: 4, binderR: 2.5, binderWind: 0.8, ringEvery: 7, ringSpeed: 6, ringW: 0.7, ringR: 13, dmg: 1 },
      },
      sterling: {
        name: 'Mr. Sterling', role: 'Boss', ai: 'sterling', shape: 'boss', color: '#2a3a5a', title: 'VP of Hunting — Mr. Sterling',
        hp: 112, r: 0.95, speed: 3.1, cost: 12, sev: 70, poise: 26, kbResist: 0.95, hgt: 88, gore: '#7a1c24', paper: true,
        boss: { floor: 4, face: 'sterl_face', line: 'Let\'s circle back. Then let\'s circle you.', phase2: 0.5, p2: 'HOSTILE TAKEOVER', p2sub: 'Security is on the way up',
                frames: { idle: 'sterl_stand', cwind: 'sterl_charge', charge: 'sterl_charge', slam: 'sterl_slam', spin: 'sterl_spin', stun: 'sterl_stand', down: 'sterl_down' } },
        sterling: { cd: 1.0, chargeWind: 1.0, chargeSpeed: 16, stun: 1.5, slamWind: 0.75, slamR: 2.7, spinTime: 2.2, spinR: 1.7, spinSpeed: 3.4, dmg: 1, chargeDmg: 2 },
      },
      // ── floors 5-8 bosses (AI in src/bosses.js; docs/GEMINI_BOSS_PROMPTS.md). Frames are borrowed from the older bosses until their own sheets exist.
      tally: {
        name: 'Ms. Tally', role: 'Boss', ai: 'tally', shape: 'boss', color: '#3e5a4a', title: 'Chief Accountant — Ms. Tally',
        hp: 96, r: 0.9, speed: 2.6, cost: 11, sev: 60, poise: 22, kbResist: 0.95, hgt: 86, gore: '#6adf9a', paper: true,
        boss: { floor: 5, face: 'kane_face', line: 'Your numbers do not add up. Neither do you.', phase2: 0.5, p2: 'THE AUDIT', p2sub: 'AUDITED stamps drop where you stood',
                art: 'tally', pmap: { idle: { 1: 'phase1_idle_stand', 2: 'phase2_rage_stance' }, ladder: { 1: ['phase1_ladder_windup', 'phase1_ladder_push'], 2: ['phase1_ladder_windup', 'phase2_double_ladder'] },
                  tape: ['phase1_tape_windup', 'phase1_tape_whip'], balance: ['phase1_balance_raise', 'phase1_balance_slam'], exposed: 'phase1_exposed_recover',
                  stamp: 'phase2_stamp_windup', stampfire: 'phase2_stamp_slam', stagger: { 1: 'phase1_exposed_recover', 2: 'phase2_hit_stagger' } },
                frames: { idle: 'kane_point', ladder: 'kane_mega', tape: 'kane_mega', balance: 'kane_binder', stamp: 'kane_double', down: 'kane_down' } },
        tally: { keepD: 5.5, ladderWind: 0.9, ladderSpeed: 9, ladderLife: 1.5, ladderW: 1.4, ladderDmg: 2, tapeWind: 0.7, tapeRange: 5, tapeArc: deg(90), pull: 1.5, balWind: 1.2, shield: 2, exposed: 2, stampWind: 0.8, stampN: 3, stampGap: 0.4, stampR: 1.6, dmg: 1 },
      },
      harlan: {
        name: 'Judge Harlan', role: 'Boss', ai: 'harlan', shape: 'boss', color: '#7a2f34', title: 'Presiding Judge — Harlan',
        hp: 104, r: 0.95, speed: 2.4, cost: 11, sev: 65, poise: 24, kbResist: 0.95, hgt: 90, gore: '#a03a44', paper: true,
        boss: { floor: 6, face: 'sterl_face', line: 'Objection. Overruled. Terminated.', phase2: 0.5, p2: 'CONTEMPT OF COURT', p2sub: 'The Verdict is a circle. Leave it.',
                art: 'harlan', pmap: { idle: { 1: 'phase1_idle_stand', 2: 'phase2_rage_stance' }, statement: ['phase1_statement_windup', 'phase1_statement_throw'], cross: ['phase1_objection', 'phase1_crossexam_point'],
                  gavel: ['phase1_gavel_raise', 'phase1_gavel_slam'], verdict: ['phase2_verdict_windup', 'phase2_verdict_beam'], summon: 'phase2_summon_snap',
                  stagger: { 1: 'phase1_recover_breath', 2: 'phase2_hit_stagger' } },
                frames: { idle: 'sterl_stand', statement: 'sterl_slam', cross: 'sterl_charge', gavel: 'sterl_slam', verdict: 'sterl_spin', down: 'sterl_down' } },
        harlan: { keepD: 4.5, stmtWind: 0.8, stmtN: 5, stmtSpread: deg(60), stmtSpeed: 7, crossWind: 1.0, gag: 8, gavelWind: 0.9, gavelR: 3, gavelPush: 3, verdictWind: 1.2, verdictR: 4.5, verdictDmg: 3, dmg: 1 },
      },
      ottis: {
        name: 'Mr. Ottis', role: 'Boss', ai: 'ottis', shape: 'boss', color: '#3c5a7a', title: 'The Boiler — Mr. Ottis',
        hp: 118, r: 1.0, speed: 2.2, cost: 12, sev: 70, poise: 28, kbResist: 0.97, hgt: 92, gore: '#8a5a2a',
        boss: { floor: 7, face: 'gary_face', line: 'Forty years down here. Nobody asked.', phase2: 0.5, p2: 'PRESSURE RELEASE', p2sub: 'The gauge is in the red. Mind the steam.',
                art: 'ottis', pmap: { idle: { 1: 'phase1_idle_stand', 2: 'phase2_rage_stance' }, wrench: { 1: ['phase1_wrench_windup', 'phase1_wrench_swing'], 2: ['phase1_wrench_windup', 'phase2_wrench_slam'] },
                  foot: ['phase1_valve_stomp_windup', 'phase1_valve_stomp'], cwind: 'phase1_charge_windup', rush: 'phase1_charge_run', stun: 'phase1_stunned',
                  vent: ['phase2_vent_windup', 'phase2_vent_burst'], stagger: { 1: 'phase1_stunned', 2: 'phase2_hit_stagger' } },
                frames: { idle: 'gary_ride', rush: 'gary_rush', wrench: 'gary_wrench', foot: 'gary_wrench', stun: 'gary_down', down: 'gary_down' } },
        ottis: { wrenchWind: 0.7, wrenchRange: 3, wrenchArc: deg(120), wrenchDmg: 2, valveWind: 1.0, steamLen: 10, steamLife: 2.5, chargeWind: 1.0, chargeSpeed: 12, chargeTime: 0.75, chargeDmg: 2, stun: 1.4, ventWind: 1.2, ventR: 3.5, ventDmg: 1, steamEvery: 7 },
      },
      daedalus: {
        name: 'Mr. Daedalus', role: 'Boss', ai: 'daedalus', shape: 'boss', color: '#2a2f3a', title: 'Chief Executive — Mr. Daedalus',
        hp: 130, r: 0.95, speed: 3.0, cost: 12, sev: 80, poise: 30, kbResist: 0.97, hgt: 92, gore: '#c9a24a', paper: true,
        boss: { floor: 8, face: 'sterl_face', line: 'You are not lost. You are exactly where the maze wants you.', phase2: 0.66, phase3: 0.33, p2: 'IT AND FACILITIES', p2sub: 'The building itself is on his side', p3: 'HR AND ALL OF THE ABOVE', p3sub: 'Mandatory fun. Dash through the rings.',
                art: 'daedalus', pmap: { idle: { 1: 'phase1_idle_stand', 2: 'phase2_idle_stand', 3: 'phase3_rage_stance' }, report: ['phase1_report_windup', 'phase1_report_throw'], cease: 'phase1_cease_point',
                  cast: 'phase2_server_cast', vent: 'phase2_vent_point', rise: 'phase2_transition_rise', pulse: ['phase3_pulse_windup', 'phase3_pulse_burst'], chute: 'phase3_parachute_shield',
                  stagger: { 1: 'phase1_hit_stagger', 2: 'phase2_hit_stagger', 3: 'phase3_rage_stance' } },
                frames: { idle: 'sterl_stand', report: 'sterl_slam', cease: 'sterl_charge', cast: 'sterl_charge', vent: 'sterl_slam', pulse: 'sterl_spin', chute: 'sterl_spin', down: 'sterl_down' } },
        daedalus: { keepD: 5.5, reportWind: 0.8, reportSpread: deg(40), reportSpeed: 7.5, ceaseWind: 0.9, ceaseR: 2.5, root: 0.8, crashWind: 1.0, crashR: 1.5, ventWind: 0.8, ventLen: 8, pulseWind: 1.2, ringSpeed: 6, ringDmg: 2, restructureWind: 1.0, chuteAt: 0.2, chuteTime: 4, dmg: 1 },
      },

      // ── Finance kit (floor 5): sheet 12 (src/kit_finance.js, tools/build_enemy_kit.py). Frames per row: idle, walk, windup, attack, hurt, down.
      fin_intern: {
        name: 'Auditor Intern', role: 'Rushdown', ai: 'rusher', shape: 'fin_intern', color: '#2f5d46',
        hp: 3, r: 0.34, speed: 3.6, cost: 1, sev: 3, poise: 0, kbResist: 0, hgt: 70, gore: '#8a1f2a', paper: true,
        rusher: { range: 3.4, windup: 0.6, lungeSpeed: 11, lungeTime: 0.22, recover: 0.85, cd: 1.6, debt: { r: 1.0, life: 4, slow: 0.6 } }, // debt: a marker left where the lunge ends
        anim: { sheet: 'kit_finance', hit: 4, states: { chase: 'walk', feint: 'walk', windup: 'windup', lunge: 'attack', recover: 'recover' }, clips: {
          idle: { f: [0], ms: 200, loop: true }, walk: { f: [1], ms: 200, loop: true }, windup: { f: [2], ms: 120 }, attack: { f: [3], ms: 200 }, recover: { f: [0], ms: 200 },
        } },
      },
      fin_cop: {
        name: 'Expense Cop', role: 'Ranged', ai: 'shooter', shape: 'fin_cop', color: '#2f5d46',
        hp: 4, r: 0.36, speed: 3.0, cost: 2, sev: 5, poise: 0, kbResist: 0.2, hgt: 68, gore: '#8a1f2a', paper: true,
        shooter: { minD: 5, maxD: 8, cd: 3.0, windup: 0.8, count: 1, spread: 0, speed: 7, dmg: 1, recover: 0.6, r: 0.3, color: '#efe8d0', stick: 2 }, // stick: a hit also glues a receipt to you (-30% speed, 2 s)
        anim: { sheet: 'kit_finance', hit: 10, states: { move: 'walk', windup: 'windup', throw: 'throw', recover: 'recover' }, clips: {
          idle: { f: [6], ms: 200, loop: true }, walk: { f: [7], ms: 200, loop: true }, windup: { f: [8], ms: 120 }, attack: { f: [9], ms: 200 }, recover: { f: [6], ms: 200 }, throw: { f: [9], ms: 260, ev: { 9: 'release' } },
        } },
      },
      fin_controller: {
        name: 'Controller', role: 'Bruiser', ai: 'bruiser', shape: 'fin_controller', color: '#5a4a2a',
        hp: 14, r: 0.65, speed: 2.2, cost: 4, sev: 9, poise: 4, kbResist: 0.8, hgt: 76, gore: '#8a1f2a', paper: true, guard: 0.35, // the ledger: only crits and heavy hits get through in full
        bruiser: { range: 3.0, windup: 1.0, radius: 2.0, reach: 1.4, dmg: 2, recover: 1.0, cd: 1.4, scaldLife: 0, sparks: '#efe8d0' },
        anim: { sheet: 'kit_finance', hit: 16, states: { chase: 'walk', windup: 'windup', slam: 'slam', recover: 'recover' }, clips: {
          idle: { f: [12], ms: 200, loop: true }, walk: { f: [13], ms: 200, loop: true }, windup: { f: [14], ms: 120 }, attack: { f: [15], ms: 200 }, recover: { f: [12], ms: 200 }, slam: { f: [15], ms: 280, ev: { 15: 'smash' } },
        } },
      },
      fin_shell: {
        name: 'Shell Company', role: 'Debuffer', ai: 'shell', shape: 'fin_shell', color: '#2f5d46',
        hp: 5, r: 0.34, speed: 2.8, cost: 3, sev: 7, poise: 0, kbResist: 0, hgt: 68, gore: '#8a1f2a', paper: true,
        shell: { keepD: 6.5, range: 10, cd: 5, windup: 1.0, decoys: 2, decoyLife: 6, recover: 0.8 },
        anim: { sheet: 'kit_finance', hit: 22, states: { move: 'walk', cast: 'windup', recover: 'attack' }, clips: {
          idle: { f: [18], ms: 200, loop: true }, walk: { f: [19], ms: 200, loop: true }, windup: { f: [20], ms: 120 }, attack: { f: [21], ms: 200 }, recover: { f: [18], ms: 200 },
        } },
      },
      fin_decoy: {
        name: 'Shell Company (decoy)', role: 'Decoy', ai: 'decoy', shape: 'fin_shell', color: '#2f5d46',
        hp: 1, r: 0.34, speed: 3.0, cost: 0, sev: 0, poise: 0, kbResist: 0, hgt: 68, gore: '#e8dcc0', paper: true,
        anim: { sheet: 'kit_finance', hit: 22, states: { chase: 'walk' }, clips: {
          idle: { f: [18], ms: 200, loop: true }, walk: { f: [19], ms: 200, loop: true }, windup: { f: [20], ms: 120 }, attack: { f: [21], ms: 200 }, recover: { f: [18], ms: 200 },
        } },
      },
      fin_cfo: {
        name: "CFO's Assistant", role: 'Elite', ai: 'elite', shape: 'fin_cfo', color: '#2f5d46', title: "Executive Assistant — CFO's Office",
        hp: 44, r: 0.7, speed: 3.1, cost: 8, sev: 28, poise: 10, kbResist: 0.9, hgt: 82, gore: '#7a1c24', paper: true,
        elite: { cd: 1.1, chargeWindup: 1.0, chargeSpeed: 14, stunTime: 1.4, swingWindup: 0.5, swingRange: 2.8, swingArc: deg(130), dmg: 1, chargeDmg: 2, adds: ['fin_controller', 'fin_intern', 'fin_intern'], banner: ['AUDIT IN PROGRESS', "The CFO's office sent help"] },
        anim: { sheet: 'kit_finance', hit: 28, states: { idle: 'walk', swing: 'windup', cwind: 'windup', charge: 'attack', stun: 'recover', recover: 'recover' }, clips: {
          idle: { f: [24], ms: 200, loop: true }, walk: { f: [25], ms: 200, loop: true }, windup: { f: [26], ms: 120 }, attack: { f: [27], ms: 200 }, recover: { f: [24], ms: 200 },
        } },
      },

      // ── Legal kit (floor 6): sheet 13 (src/kit_legal.js). Rows: paralegal, process server, partner, clerk of court, judge.
      leg_paralegal: {
        name: 'Paralegal', role: 'Rushdown', ai: 'rusher', shape: 'leg_paralegal', color: '#5a5f6a',
        hp: 3, r: 0.34, speed: 3.7, cost: 1, sev: 3, poise: 0, kbResist: 0, hgt: 70, gore: '#8a1f2a', paper: true,
        rusher: { range: 4.2, windup: 0.6, lungeSpeed: 9, lungeTime: 0.45, recover: 0.9, cd: 1.7, serve: { speed: 9, range: 4, root: 0.6 } }, // serves papers: a hit roots you for 0.6 s
        anim: { sheet: 'kit_legal', hit: 4, states: { chase: 'walk', feint: 'walk', windup: 'windup', lunge: 'attack', recover: 'recover' }, clips: {
          idle: { f: [0], ms: 200, loop: true }, walk: { f: [1], ms: 200, loop: true }, windup: { f: [2], ms: 120 }, attack: { f: [3], ms: 200 }, recover: { f: [3, 0], ms: 320 },
        } },
      },
      leg_server: {
        name: 'Process Server', role: 'Ranged', ai: 'shooter', shape: 'leg_server', color: '#8a6a40',
        hp: 4, r: 0.36, speed: 3.0, cost: 2, sev: 5, poise: 0, kbResist: 0.2, hgt: 70, gore: '#8a1f2a', paper: true,
        shooter: { minD: 5, maxD: 9, cd: 3.2, windup: 0.9, count: 5, spread: 0.17, speed: 10, dmg: 1, recover: 0.6, r: 0.2, color: '#f0e8d0' }, // a fan of papers: the long thin cone
        anim: { sheet: 'kit_legal', hit: 10, states: { move: 'walk', windup: 'windup', throw: 'throw', recover: 'recover' }, clips: {
          idle: { f: [6], ms: 200, loop: true }, walk: { f: [7], ms: 200, loop: true }, windup: { f: [8], ms: 120 }, attack: { f: [9], ms: 200 }, recover: { f: [6], ms: 200 }, throw: { f: [9], ms: 260, ev: { 9: 'release' } },
        } },
      },
      leg_partner: {
        name: 'Partner', role: 'Bruiser', ai: 'bruiser', shape: 'leg_partner', color: '#2a2f3a',
        hp: 16, r: 0.7, speed: 2.1, cost: 4, sev: 9, poise: 4, kbResist: 0.8, hgt: 78, gore: '#8a1f2a', paper: true, counter: 5, // five light hits in a row and he counters
        bruiser: { range: 3.2, windup: 1.1, radius: 2.2, reach: 1.5, dmg: 2, recover: 1.0, cd: 1.4, scaldLife: 0, sparks: '#1c1c24' },
        anim: { sheet: 'kit_legal', hit: 16, states: { chase: 'walk', windup: 'windup', slam: 'slam', recover: 'recover' }, clips: {
          idle: { f: [12], ms: 200, loop: true }, walk: { f: [13], ms: 200, loop: true }, windup: { f: [14], ms: 120 }, attack: { f: [15], ms: 200 }, recover: { f: [12], ms: 200 }, slam: { f: [15], ms: 280, ev: { 15: 'smash' } },
        } },
      },
      leg_clerk: {
        name: 'Clerk of Court', role: 'Debuffer', ai: 'auditor', shape: 'leg_clerk', color: '#2a2f3a',
        hp: 5, r: 0.34, speed: 2.7, cost: 3, sev: 7, poise: 0, kbResist: 0, hgt: 68, gore: '#8a1f2a', paper: true,
        auditor: { keepD: 6.5, range: 10, cd: 4.5, windup: 1.0, radius: 1.5, life: 1.2, slow: 1, dmg: 0, dashLock: 3, label: 'INJUNCTION', recover: 0.8 }, // lands on you: your dash is locked for 3 s
        anim: { sheet: 'kit_legal', hit: 22, states: { move: 'walk', windup: 'windup', recover: 'attack' }, clips: {
          idle: { f: [18], ms: 200, loop: true }, walk: { f: [19], ms: 200, loop: true }, windup: { f: [20], ms: 120 }, attack: { f: [21], ms: 200 }, recover: { f: [18], ms: 200 },
        } },
      },
      leg_judge: {
        name: 'Associate Judge', role: 'Elite', ai: 'elite', shape: 'leg_judge', color: '#2a2f3a', title: 'Associate Judge — Legal Department',
        hp: 46, r: 0.75, speed: 3.0, cost: 8, sev: 30, poise: 12, kbResist: 0.9, hgt: 84, gore: '#7a1c24', paper: true,
        elite: { cd: 1.0, chargeWindup: 1.0, chargeSpeed: 15, stunTime: 1.5, swingWindup: 0.45, swingRange: 3.0, swingArc: deg(130), dmg: 1, chargeDmg: 2, gag: 2, adds: ['leg_paralegal', 'leg_paralegal', 'leg_partner'], banner: ['COURT IS IN SESSION', 'Counsel for the prosecution'] }, // gag: a hit silences Q and E for 2 s
        anim: { sheet: 'kit_legal', hit: 28, states: { idle: 'walk', swing: 'windup', cwind: 'windup', charge: 'attack', stun: 'recover', recover: 'recover' }, clips: {
          idle: { f: [24], ms: 200, loop: true }, walk: { f: [25], ms: 200, loop: true }, windup: { f: [26], ms: 120 }, attack: { f: [27], ms: 200 }, recover: { f: [24], ms: 200 },
        } },
      },

      // ── Facilities kit (floor 7): sheet 14 (src/kit_facilities.js). Rows: custodian, welder, forklift operator, inspector, director.
      fac_custodian: {
        name: 'Custodian', role: 'Rushdown', ai: 'rusher', shape: 'fac_custodian', color: '#5a6a7a',
        hp: 3, r: 0.34, speed: 3.6, cost: 1, sev: 3, poise: 0, kbResist: 0, hgt: 70, gore: '#8a1f2a',
        rusher: { range: 3.4, windup: 0.6, lungeSpeed: 11, lungeTime: 0.22, recover: 0.85, cd: 1.6, puddle: 5 }, // a slippery puddle where the lunge ends
        anim: { sheet: 'kit_facilities', hit: 4, states: { chase: 'walk', feint: 'walk', windup: 'windup', lunge: 'attack', recover: 'recover' }, clips: {
          idle: { f: [0], ms: 200, loop: true }, walk: { f: [1], ms: 200, loop: true }, windup: { f: [2], ms: 120 }, attack: { f: [3], ms: 200 }, recover: { f: [0], ms: 200 },
        } },
      },
      fac_welder: {
        name: 'Welder', role: 'Ranged', ai: 'shooter', shape: 'fac_welder', color: '#8a5a2e',
        hp: 4, r: 0.36, speed: 2.9, cost: 2, sev: 5, poise: 0, kbResist: 0.2, hgt: 68, gore: '#8a1f2a', metal: true,
        shooter: { minD: 4, maxD: 6.5, cd: 3.0, windup: 0.8, count: 1, spread: 0, speed: 15, dmg: 1, recover: 0.6, r: 0.25, color: '#bfe8ff' }, // the short bright beam: a very fast bolt
        anim: { sheet: 'kit_facilities', hit: 10, states: { move: 'walk', windup: 'windup', throw: 'throw', recover: 'recover' }, clips: {
          idle: { f: [6], ms: 200, loop: true }, walk: { f: [7], ms: 200, loop: true }, windup: { f: [8], ms: 120 }, attack: { f: [9], ms: 200 }, recover: { f: [6], ms: 200 }, throw: { f: [9], ms: 260, ev: { 9: 'release' } },
        } },
      },
      fac_forklift: {
        name: 'Forklift Operator', role: 'Bruiser', ai: 'rusher', shape: 'fac_forklift', color: '#c9a02a',
        hp: 15, r: 0.75, speed: 2.2, cost: 4, sev: 9, poise: 4, kbResist: 0.8, hgt: 76, gore: '#8a1f2a', metal: true,
        rusher: { range: 6, windup: 1.0, lungeSpeed: 12, lungeTime: 0.5, recover: 1.3, cd: 2.0, dmg: 2, lineW: 1.5 }, // charges in straight lines
        anim: { sheet: 'kit_facilities', hit: 16, states: { chase: 'walk', feint: 'walk', windup: 'windup', lunge: 'attack', recover: 'recover' }, clips: {
          idle: { f: [12], ms: 200, loop: true }, walk: { f: [13], ms: 200, loop: true }, windup: { f: [14], ms: 120 }, attack: { f: [15], ms: 200 }, recover: { f: [12], ms: 200 },
        } },
      },
      fac_inspector: {
        name: 'Safety Inspector', role: 'Debuffer', ai: 'auditor', shape: 'fac_inspector', color: '#e8742a',
        hp: 5, r: 0.34, speed: 2.7, cost: 3, sev: 7, poise: 0, kbResist: 0, hgt: 68, gore: '#8a1f2a',
        auditor: { keepD: 6.5, range: 10, cd: 4.5, windup: 1.0, radius: 1.8, life: 3.5, slow: 1, dmg: 0, osha: true, label: 'OSHA', recover: 0.8 }, // a zone where you take +25% damage
        anim: { sheet: 'kit_facilities', hit: 22, states: { move: 'walk', windup: 'windup', recover: 'attack' }, clips: {
          idle: { f: [18], ms: 200, loop: true }, walk: { f: [19], ms: 200, loop: true }, windup: { f: [20], ms: 120 }, attack: { f: [21], ms: 200 }, recover: { f: [18], ms: 200 },
        } },
      },
      fac_director: {
        name: 'Facilities Director', role: 'Elite', ai: 'elite', shape: 'fac_director', color: '#e8742a', title: 'Facilities Director — Sub-basement',
        hp: 50, r: 0.8, speed: 3.0, cost: 8, sev: 32, poise: 12, kbResist: 0.9, hgt: 86, gore: '#7a1c24', metal: true,
        elite: { cd: 1.0, chargeWindup: 1.0, chargeSpeed: 15, stunTime: 1.5, swingWindup: 0.45, swingRange: 3.0, swingArc: deg(130), dmg: 1, chargeDmg: 2, steam: true, adds: ['fac_custodian', 'fac_custodian', 'fac_forklift'], banner: ['MAINTENANCE REQUIRED', 'The Director called the crew'] },
        anim: { sheet: 'kit_facilities', hit: 28, states: { idle: 'walk', swing: 'windup', cwind: 'windup', charge: 'attack', stun: 'recover', recover: 'recover' }, clips: {
          idle: { f: [24], ms: 200, loop: true }, walk: { f: [25], ms: 200, loop: true }, windup: { f: [26], ms: 120 }, attack: { f: [27], ms: 200 }, recover: { f: [24], ms: 200 },
        } },
      },

      // ── Directors (floor 8): sheet 15 (src/kit_directors.js), one row.
      hr_director: {
        name: 'HR Director', role: 'Elite', ai: 'elite', shape: 'hr_director', color: '#8d5fd3', title: 'Director of Human Resources',
        hp: 48, r: 0.7, speed: 3.0, cost: 8, sev: 30, poise: 12, kbResist: 0.9, hgt: 84, gore: '#a98be0', paper: true,
        elite: { cd: 1.1, chargeWindup: 1.0, chargeSpeed: 14, stunTime: 1.4, swingWindup: 0.5, swingRange: 2.8, swingArc: deg(130), dmg: 1, chargeDmg: 2, shieldAllies: { n: 2, cd: 6 }, adds: ['siren', 'intern', 'intern'], banner: ['WELLNESS CHECK', 'Everyone is fine. Everyone is shielded.'] },
        anim: { sheet: 'kit_directors', hit: 4, states: { idle: 'walk', swing: 'windup', cwind: 'windup', charge: 'attack', stun: 'recover', recover: 'recover' }, clips: {
          idle: { f: [0], ms: 200, loop: true }, walk: { f: [1], ms: 200, loop: true }, windup: { f: [2], ms: 120 }, attack: { f: [3], ms: 200 }, recover: { f: [0], ms: 200 },
        } },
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
        id: 'styx', name: 'Ground Floor Atrium', tag: 'Floor 1', blurb: 'Reception is closed. Please take a number.',
        // a set piece: the lobby is one painted plate (assets/sets/atrium-mockup.webp, cleaned and cut up by
        // tools/build_set.py into src/sets/atrium.js). Its fixtures, gates and walls come from assets/sets/atrium-props.json
        // in absolute tiles from the back corner, so nothing here is mirrored, shrunk or scattered.
        set: 'atrium', size: { w: 23.55, h: 26.9 }, edge: 0.3, mirror: false, noCoffee: true, scatter: {}, litter: 12,
        spawn: { x: 10.3, y: 12.8 }, bossAt: { x: 9.3, y: 4.5 }, // Linda keeps her seat behind the reception desk
        spots: { // painted doors on the elevator wall (wall a): the exit is the left elevator
          exit: { wall: 'a', t: 8.4, door: 'elevator', plate: { t0: 7.72, t1: 9.06, h: 95 } },
          supply: { wall: 'a', t: 10.0, k: 0.6 }, alarm: { wall: 'a', t: 13.0 },
        },
        palette: { carpet: '#33406a', runner: '#26305a', trim: '#c9a24a', wall: '#efe5c8', wallB: '#ddd2b4', edge: '#d9cfb3', base: '#2f343c', partition: '#5f8a8c', wood: '#8a5a34', leather: '#8a4a2c', sun: '255,236,180' },
        decor: {},
        obstacles: [],
        hazards: [{ type: 'wet', cx: -1.8, cy: -6.3, r: 1.0 }, { type: 'wet', cx: 5.3, cy: -7.25, r: 1.0 }], // on the mockup's two yellow floor rings
        rules: [],
        boss: 'linda', par: 150, // no loose props: the painted lobby is furnished already
        waves: [
          { budget: 6, pool: { intern: 3, talos: 1 } },
          { budget: 10, pool: { intern: 3, harpy: 1, talos: 1 } },
        ],
      },
      {
        id: 'bullpen', name: 'IT Server Room', tag: 'Floor 2', blurb: 'Have you tried turning it off and on again?',
        // a set piece (assets/sets/servers-mockup.webp → tools/build_set.py → src/sets/servers.js): rack hall behind a glass
        // partition, the Network Operations Centre and the repair bench. Its sheet-16 interactives are in servers-props.json:
        // three sparking breaker boxes (hit one until it snaps shut), two server racks to loot, and glass
        // doors in the partition that slide open for whoever walks up. The id stays 'bullpen' for saves and QA.
        set: 'servers', size: { w: 31, h: 33 }, edge: 0.3, mirror: false, noCoffee: true, scatter: {}, litter: 8,
        spawn: { x: 13.8, y: 13.0 }, bossAt: { x: 6.0, y: 12.0 },
        spots: { exit: { wall: 'a', t: 12.55, door: 'exit', art: 'exit' } }, // the painted door on the back wall; no side rooms
        palette: { carpet: '#4a5a6a', trim: '#e0b030', wall: '#e8dcc0', wallB: '#d8ccb0', edge: '#c8bca0', base: '#2a3038', partition: '#5f7a8c', wood: '#8a5a34', sun: '200,230,255' },
        decor: {},
        obstacles: [],
        hazards: [{ type: 'cord', cx: -2.0, cy: -10.5, r: 0.9 }, { type: 'cord', cx: -1.7, cy: 0.5, r: 0.9 }, { type: 'cord', cx: 9.0, cy: -5.0, r: 0.9 }],
        rules: [{ type: 'alarm', every: 9, theme: 'steam' }],
        boss: 'gary', par: 180,
        waves: [
          { budget: 9, pool: { intern: 3, harpy: 2 } },
          { budget: 12, pool: { intern: 3, harpy: 2, talos: 1 } },
          { budget: 14, pool: { intern: 2, harpy: 3, siren: 1, talos: 1 } },
        ],
      },
      {
        id: 'callcenter', name: 'Call Center & HR Wing', tag: 'Floor 3', blurb: 'Your call is important to us. Please hold. Do not hold.',
        // a set piece (assets/sets/callcenter-mockup.webp → tools/build_set.py → src/sets/callcenter.js; the mockup's twenty
        // callers and Kane's sound rings are painted out). The mezzanine is two tiers 100 px up along both back walls, one
        // flight of stairs down from each wing where the plate paints them; its props and railings carry z0 100.
        set: 'callcenter', size: { w: 31, h: 33 }, edge: 0.3, mirror: false, noCoffee: true, scatter: {}, litter: 10,
        spawn: { x: 13.0, y: 12.0 }, bossAt: { x: 11.0, y: 8.5 }, cache: { x: 25.3, y: 12.7 }, // dead-end payoff: a supply cache waits at the end of the east pocket
        spots: { exit: { wall: 'a', t: 15.9, door: 'exit' } }, // an office door under the CALL CENTER sign, up on the mezzanine
        palette: { carpet: '#6e2c3a', tierCarpet: '#7a3442', trim: '#8a5a34', wall: '#e8dcc4', wallB: '#d4c7ad', edge: '#d0c3a8', base: '#2f343c', partition: '#a49c88', wood: '#8a5a34', sun: '255,226,190' },
        decor: {},
        tiers: [
          { x0: 0, y0: 0, x1: 31, y1: 4.4, z: 100, stairs: [{ x0: 14.0, x1: 16.6, y0: 4.4, y1: 6.6, dir: 'y' }] },
          { x0: 0, y0: 0, x1: 5.4, y1: 33, z: 100, stairs: [{ x0: 5.4, x1: 7.6, y0: 15.6, y1: 18.4, dir: 'x' }] },
        ],
        obstacles: [
          // broadcasting arrays: PA towers that pulse sonic rings until they are smashed (one up on the mezzanine)
          { kind: 'array', brk: true, hp: 6, cx: -3.0, cy: -7.0, w: 0.9, h: 0.9, z: 96 }, { kind: 'array', brk: true, hp: 6, cx: -4.0, cy: 1.0, w: 0.9, h: 0.9, z: 96 },
          { kind: 'array', brk: true, hp: 6, cx: -7.5, cy: -13.9, w: 0.9, h: 0.9, z: 96 },
        ],
        hazards: [],
        rules: [{ type: 'ceiling', every: 4.5 }],
        boss: 'kane', par: 200,
        waves: [
          { budget: 9, pool: { intern: 3, harpy: 1, siren: 1 } },
          { budget: 11, pool: { intern: 3, harpy: 2, siren: 1 } },
          { budget: 13, pool: { intern: 2, harpy: 2, siren: 2, talos: 1, it_help: 2, it_clerk: 1 } },
          { budget: 15, pool: { intern: 2, harpy: 2, siren: 2, talos: 1, it_help: 2, it_clerk: 1, it_audit: 1 } },
        ],
      },
      {
        id: 'tartarus', name: 'Software Dev & QA Labs', tag: 'Floor 4', blurb: 'It works on my machine. Your machine is on fire.',
        // a set piece (assets/sets/qalabs-mockup.webp → tools/build_set.py → src/sets/qalabs.js). The back wall is stepped: the
        // QA alcove and the glass meeting room sit behind the QA LAB wall and are closed off; the hardware lab on the right is
        // walled with one door that opens for whoever walks up. Three test rigs (sheet-16 racks) break open for cash.
        // The id stays 'tartarus' for saves and QA.
        set: 'qalabs', size: { w: 31, h: 33 }, edge: 0.3, mirror: false, noCoffee: true, scatter: {}, litter: 8,
        spawn: { x: 13.5, y: 9.0 }, bossAt: { x: 5.6, y: 17.6 }, cache: { x: 17.0, y: 21.0 }, // dead-end payoff // open floor beside the cubicle banks (was inside cu_f)
        spots: { exit: { wall: 'a', t: 14.3, door: 'exit', art: 'exit' } }, // the DEBUG DEPT. double door on the back wall
        palette: { carpet: '#3e4e5e', trim: '#8a5a34', wall: '#e8dcc0', wallB: '#d8ccb0', edge: '#c8bca0', base: '#232a33', partition: '#b0a68e', wood: '#8a5a34', sun: '220,235,255' },
        decor: {},
        obstacles: [],
        hazards: [],
        rules: [{ type: 'cable', every: 4.5 }, { type: 'ceiling', every: 6 }, { type: 'alarm', every: 8, theme: 'fire' }],
        boss: 'sterling', par: 220,
        waves: [
          { budget: 10, pool: { intern: 3, harpy: 2, talos: 1, siren: 1, it_help: 2, it_clerk: 1 } },
          { budget: 13, pool: { intern: 2, harpy: 2, talos: 1, siren: 1, it_admin: 2, it_audit: 1, it_cio: 1 } },
          { budget: 12, pool: { intern: 2, harpy: 2, talos: 1, siren: 1, it_clerk: 1, it_audit: 1 } },
        ],
      },
      {
        id: 'ledger', fixtures: ['invoice','invoice','invoice','invoice','tube','card','card','card','safe','shredder'], name: 'Accounts Payable', tag: 'Floor 5', blurb: 'Net 90. Gross misconduct.',
        // a big painted level (assets/sets/accounts-mockup.webp, the Gemini painting upscaled 2x; docs/LEVEL_BUILD.md): library wing,
        // glass-walled offices, the open-plan ledger hall with the glass audit cube, and the vault wing. The plate is bigger than the
        // screen (view 1344x756), so the camera scrolls. Walls come from the plate's wall tops, props are cut out of it.
        set: 'accounts', size: { w: 64, h: 64 }, edge: 0.3, mirror: false, noCoffee: true, scatter: {}, litter: 14,
        spawn: { x: 28, y: 24 }, bossAt: { x: 35, y: 44 },
        spots: { exit: { x: 15.6, y: 35.4, door: 'exit', art: 'exit' } }, // the foyer elevator beside the library arch
        palette: { carpet: '#3e5a4a', trim: '#c9a24a', wall: '#e8dcc0', wallB: '#d8ccb0', edge: '#c8bca0', base: '#232a33', partition: '#a49c88', wood: '#8a5a34', sun: '255,236,180' },
        decor: {}, obstacles: [], hazards: [],
        rules: [{ type: 'cable', every: 6 }, { type: 'ceiling', every: 7 }],
        boss: 'tally', par: 300,
        waves: [
          { budget: 12, pool: { fin_intern: 3, fin_cop: 2, fin_controller: 1 } },
          { budget: 15, pool: { fin_intern: 3, fin_cop: 2, fin_controller: 1, fin_shell: 1 } },
          { budget: 17, pool: { fin_intern: 2, fin_cop: 2, fin_controller: 2, fin_shell: 1, siren: 1 } },
          { budget: 18, pool: { fin_intern: 2, fin_cop: 2, fin_controller: 1, fin_shell: 1, fin_cfo: 1 } },
        ],
      },
      {
        id: 'docket', fixtures: ['shelf','shelf','shelf2','gavel','locker'], name: 'Legal Department', tag: 'Floor 6', blurb: 'Objection. Overruled. Terminated.',
        // painted level, see docs/LEVEL_BUILD.md (assets/sets/legal-mockup.webp, view 1344x756, scrolling camera)
        set: 'legal', size: { w: 64, h: 64 }, edge: 0.3, mirror: false, noCoffee: true, scatter: {}, litter: 14,
        spawn: { x: 27, y: 42 }, bossAt: { x: 38, y: 28 },
        spots: { exit: { x: 60, y: 37, art: 'exit' } },
        palette: { carpet: '#7a2f34', trim: '#c9a24a', wall: '#e8dcc0', wallB: '#d8ccb0', edge: '#c8bca0', base: '#3a2418', partition: '#a49c88', wood: '#8a5a34', sun: '255,226,170' },
        decor: {}, obstacles: [], hazards: [],
        rules: [{ type: 'cable', every: 6 }, { type: 'ceiling', every: 7 }],
        boss: 'harlan', par: 330,
        waves: [
          { budget: 14, pool: { leg_paralegal: 3, leg_server: 2, leg_partner: 1 } },
          { budget: 17, pool: { leg_paralegal: 3, leg_server: 2, leg_partner: 1, leg_clerk: 1 } },
          { budget: 19, pool: { leg_paralegal: 2, leg_server: 2, leg_partner: 2, leg_clerk: 1, siren: 1 } },
          { budget: 21, pool: { leg_paralegal: 2, leg_server: 2, leg_partner: 1, leg_clerk: 1, leg_judge: 1 } },
        ],
      },
      {
        id: 'boilers', fixtures: ['valve','valve','valve','valve','fuse','dump'], name: 'Sub-basement Mechanical', tag: 'Floor 7', blurb: 'Steam, sparks and severance.',
        // painted level, see docs/LEVEL_BUILD.md (assets/sets/boiler-mockup.webp, view 1344x756, scrolling camera)
        set: 'boiler', size: { w: 64, h: 64 }, edge: 0.3, mirror: false, noCoffee: true, scatter: {}, litter: 14,
        spawn: { x: 31, y: 40 }, bossAt: { x: 40, y: 15 },
        spots: { exit: { x: 20, y: 8, art: 'exit' } },
        palette: { carpet: '#4a4d52', trim: '#d9b43a', wall: '#8b8f94', wallB: '#7c8085', edge: '#6a6e73', base: '#1d2024', partition: '#7c8085', wood: '#6b4a2e', sun: '255,170,90' },
        decor: {}, obstacles: [], hazards: [],
        rules: [{ type: 'cable', every: 6 }, { type: 'ceiling', every: 7 }],
        boss: 'ottis', par: 360,
        waves: [
          { budget: 16, pool: { fac_custodian: 3, fac_welder: 2, fac_forklift: 1 } },
          { budget: 19, pool: { fac_custodian: 3, fac_welder: 2, fac_forklift: 1, fac_inspector: 1 } },
          { budget: 21, pool: { fac_custodian: 2, fac_welder: 2, fac_forklift: 2, fac_inspector: 1, siren: 1 } },
          { budget: 23, pool: { fac_custodian: 2, fac_welder: 2, fac_forklift: 1, fac_inspector: 1, fac_director: 1 } },
        ],
      },
      {
        id: 'suite', fixtures: ['chute','door'], name: 'Executive Suite', tag: 'Floor 8', blurb: 'The corner office. The last stop.',
        // painted level, see docs/LEVEL_BUILD.md (assets/sets/suite-mockup.webp, view 1344x756, scrolling camera)
        set: 'suite', size: { w: 64, h: 64 }, edge: 0.3, mirror: false, noCoffee: true, scatter: {}, litter: 14,
        spawn: { x: 27, y: 44 }, bossAt: { x: 23, y: 27.5 },
        spots: { exit: { x: 50, y: 26, art: 'exit' } },
        palette: { carpet: '#2c3140', trim: '#c9a24a', wall: '#2a2f3a', wallB: '#242832', edge: '#3a4050', base: '#14171d', partition: '#5a6272', wood: '#3a2e24', sun: '255,200,120' },
        decor: {}, obstacles: [], hazards: [],
        rules: [{ type: 'cable', every: 6 }, { type: 'ceiling', every: 7 }],
        boss: 'daedalus', par: 420,
        waves: [
          { budget: 18, pool: { leg_paralegal: 2, fin_intern: 2, fac_custodian: 2, fin_cop: 1, leg_partner: 1, hr_director: 1 } },
          { budget: 21, pool: { leg_server: 2, fin_cop: 2, fac_welder: 2, leg_partner: 1, fin_controller: 1, leg_judge: 1 } },
          { budget: 23, pool: { fac_custodian: 1, leg_server: 2, fin_controller: 2, fac_forklift: 1, fin_shell: 1, fin_cfo: 1, it_cio: 1 } },
          { budget: 26, pool: { leg_server: 2, fac_welder: 2, fin_controller: 1, fac_forklift: 1, leg_clerk: 1, fac_inspector: 1, fac_director: 1, hr_director: 1 } },
        ],
      },
    ],

    // ───────────────────────── THE BREAKROOM (between every floor) ─────────────────────────
    // State machine: IN_FLOOR → (exit) Performance Review → BREAKROOM_SHOP (walkable) → (elevator) floor plan → NEXT_FLOOR.
    // Numbers are scaled to a 10-HP game (the sheet's "$10 heal 5" would be half a health bar here).
    lunch: {
      coffee: { cost: 10, heal: 3 },                  // vending machine or counter: instant heal + steam
      lunch:  { cost: 25, maxHp: 1, heal: 1, step: 10, max: 4 }, // ORDER LUNCH: +1 max HP (also heals 1). Price climbs by `step` per order, `max` orders a run
      donut:  { cost: 12, speed: 0.06, max: 3 },      // BUY DONUT: +6% move speed, up to 3 a run
      specialCost: { common: 30, rare: 55, epic: 85 }, // daily specials = benefits off the review list
      weaponStock: 1, utilityStock: 1,                // "behind the counter": one primary + one utility you don't own
      lines: {
        hello:  ['Welcome to Stevie\'s. Lunch is thirty minutes. The clock is already running.', 'Grill\'s hot. Coffee\'s burnt. What\'ll it be?', 'You look like you closed a lot of tickets. Or a lot of tickets closed you.', 'Order at the counter. Tray return is on the honour system.'],
        browse: ['What can I get ya? Everything is extra.', 'Take your time. Not too much time.', 'The special is the same as yesterday. It is always the same as yesterday.', 'Fries are extra. Everything is extra.', 'Cash, budget, or meal voucher. No IOUs since the Hendricks incident.'],
        buy:    ['Order up.', 'One lunch, coming right out.', 'Good choice. Statistically.', 'Here you go. Don\'t tell Accounting.', 'Careful, the coffee is hot. Legal made me say that.'],
        broke:  ['Budget\'s a little light there, chief.', 'Card declined. The card is a napkin.', 'Can\'t comp it. Corporate audits the ketchup.', 'Close some more tickets and come back.'],
        leave:  ['Back to work. Tray goes in the bin.', 'See you at the next break. If there is one.', 'Elevator\'s by the plants. Don\'t press 13.', 'Stay hydrated. Stay billable.'],
      },
    },
    breakroom: {
      // a set piece (assets/sets/breakroom-mockup.webp → tools/build_set.py → src/sets/breakroom.js): Stevie's Burger Joint
      // as painted. The kitchen behind the counter is closed off by blocks, the counter is an invisible use:'counter'
      // fixture, and the booths, tables, vending machines and the officer on his break are plate cut-outs
      // (assets/sets/breakroom-props.json). The lift's doors are sheet-16 art fitted onto the painted doorway (doors[].id 'lift').
      id: 'breakroom', name: 'Breakroom', tag: 'Lunch', blurb: 'Stevie\'s Burger Joint. Thirty minutes. Clock is running.',
      set: 'breakroom', size: { w: 20, h: 20 }, edge: 0.3, mirror: false, noCoffee: true, spawn: { x: 16.6, y: 3.3 },
      // Stevie behind the counter, in plate px: centre x, head top, full drawn height, and the counter top he is cut at
      cook: { x: 656, top: 224, h: 124, cut: 313 },
      palette: { carpet: '#c9b896', runner: '#3c4a5a', trim: '#c9a24a', wall: '#f0e6cc', wallB: '#ddd0b0', edge: '#d9cfb3', base: '#3a3f48', partition: '#507878', wood: '#8a5a34', leather: '#8a4a2c', sun: '255,232,176' },
      decor: {},
      obstacles: [],
      elevator: { wall: 'a', t: 16.6, art: 'lift' },  // the lift down to the next floor, right of the bins
      hazards: [], rules: [], waves: [],
    },

    // ───────────────────────── CAREER: META PROGRESSION (Sub-Basement Mailroom, see hub.js) ─────────────────────────
    // A shift ends in the Exit Interview ("YOU'RE FIRED"). It pays two persistent currencies:
    //   SEVERANCE_PAY ($)   → the Severance Desk (permanent stat upgrades) and Stevie (permanent lunch buffs)
    //   COMMENDATIONS (*)   → the Commendation Board (starter weapons) and the IT Guy (run modifiers)
    career: {
      payout: { perFloor: 25, perKill: 1, budgetPct: 0.2, perBoss: 40 },        // Severance = sum x (1 + active IT modifiers' sev)
      commend: { perFloor: 1, perBoss: 2, underPar: 1 },
      upgrades: [ // Severance Desk. cost = base x (rank + 1)
        { id: 'dental',  name: 'Dental Plan',      icon: 'lanyard', desc: '+1 max HP per rank.', base: 40, max: 5, mods: { maxHp: 1 } },
        { id: 'shoes',   name: 'Ergonomic Shoes',  icon: 'thermos', desc: '+4% move speed per rank.', base: 50, max: 3, mods: { moveSpeed: 0.04 } },
        { id: 'union',   name: 'Union Card',       icon: 'tie',     desc: '+8% damage per rank.', base: 60, max: 3, mods: { lightDmg: 0.08, heavyDmg: 0.08 } },
        { id: 'expense', name: 'Expense Account',  icon: 'cash',    desc: 'Start every shift with +$20 Budget per rank.', base: 35, max: 3, start: 20 },
        { id: 'cards',   name: 'Coffee Club Card', icon: 'mug',     desc: 'Coffee machines and coolers heal +1 more per rank.', base: 45, max: 2, mods: { coffeeBonus: 1 } },
        { id: 'thermos', name: 'Company Thermos',  icon: 'coffeepot', desc: '+1 dash charge.', base: 220, max: 1, mods: { dashCharges: 1 } },
      ],
      starters: [ // Commendation Board: starting primary for the next shift
        { id: 'posterClub', cost: 0 }, { id: 'clipboard', cost: 3 }, { id: 'banner', cost: 4 }, { id: 'phoneCord', cost: 4 }, { id: 'tapeFlail', cost: 5 }, { id: 'heavyStapler', cost: 6 },
      ],
      stevie: [ // Stevie off the clock: permanent lunch buffs (Severance)
        { id: 'refill',   name: 'Free Refill',       icon: 'i_coffee', desc: 'The first coffee of every lunch break is on the house.', cost: 35 },
        { id: 'combo',    name: 'Combo Upgrade',     icon: 'i_burger', desc: 'Lunch Combo heals 2 more HP.', cost: 90 },
        { id: 'bagged',   name: 'Bagged Lunch',      icon: 'i_soda',   desc: 'Start every shift with +1 max HP.', cost: 60 },
        { id: 'discount', name: 'Employee Discount', icon: 'i_donut',  desc: 'Everything at the counter costs 20% less.', cost: 110 },
      ],
      it: [ // IT Guy: run modifiers. Unlock with Commendations, toggle before a shift. sev = Severance bonus while active
        { id: 'firewall', name: 'Firewall Down',    desc: '+30% enemies on every floor.', cost: 2, sev: 0.25, threat: 0.3 },
        { id: 'legacy',   name: 'Legacy Hardware',  desc: 'Dash charges recover 40% slower.', cost: 3, sev: 0.2, mods: { dashRecharge: 0.4 } },
        { id: 'audit',    name: 'Surprise Audit',   desc: 'Shift par times are 25% shorter.', cost: 3, sev: 0.2, par: 0.75 },
        { id: 'admin',    name: 'Admin Rights',     desc: 'Start with a random benefit. -2 max HP.', cost: 4, sev: 0, startBoon: true, mods: { maxHp: -2 } },
        { id: 'escalate', name: 'Escalated Ticket', desc: 'Floor bosses have +40% HP.', cost: 5, sev: 0.35, bossHp: 0.4 },
        // Quarterly Targets: unlocked at the rank of Supervisor
        { id: 'beans',    name: 'Coffee Shortage',  desc: 'Coffee machines start every floor empty.', cost: 3, sev: 0.25, noCoffee: true, rank: 3 },
        { id: 'takeover', name: 'Hostile Takeover', desc: '+20% chance for staff to show up as elites.', cost: 4, sev: 0.3, elite: 0.2, rank: 3 },
        { id: 'meetings', name: 'Back-to-Back Meetings', desc: 'Every floor is an All-Hands Meeting.', cost: 4, sev: 0.3, room: 'meeting', rank: 3 },
        { id: 'cuts',     name: 'Budget Cuts',      desc: 'Everything at the lunch counter costs 50% more.', cost: 3, sev: 0.25, prices: 0.5, rank: 3 },
      ],
      // job titles: lifetime floors cleared. Each title can unlock something at the Mailroom desks.
      ranks: [
        { name: 'Intern', floors: 0 },
        { name: 'Associate', floors: 4, unlock: 'Weapon variants at the Commendation Board' },
        { name: 'Senior Associate', floors: 12, unlock: 'Combo upgrades show up more often' },
        { name: 'Supervisor', floors: 24, unlock: 'Quarterly Targets at IT Support' },
        { name: 'Manager', floors: 40 },
        { name: 'Director', floors: 70 },
      ],
      // weapon variants (Commendation Board, from Associate): a different way to swing the same weapon.
      // mul: multipliers on every light/heavy frame field; add: added to every frame; guard: merged into the guard block.
      variants: [
        { id: 'laminated', weapon: 'posterClub',   name: 'Laminated Poster',   cost: 4, desc: 'Slower swings that hit 35% harder and break poise.', mul: { dmg: 1.35, startup: 1.3, recover: 1.15 }, add: { poise: 1.5 } },
        { id: 'vinyl',     weapon: 'banner',       name: 'Vinyl Banner',       cost: 4, desc: 'Reaches 0.6 tiles further, 15% less damage.', mul: { dmg: 0.85 }, add: { range: 0.6 } },
        { id: 'longreach', weapon: 'heavyStapler', name: 'Long-Reach Stapler', cost: 4, desc: 'Reaches 0.5 tiles further, 30% less knockback.', mul: { kb: 0.7 }, add: { range: 0.5 } },
        { id: 'steelclip', weapon: 'clipboard',    name: 'Steel Clipboard',    cost: 4, desc: 'Perfect guard window 50% longer, counters x1 more, +15% damage.', mul: { dmg: 1.15 }, guard: { perfectMul: 1.5, counterAdd: 1 } },
        { id: 'packing',   weapon: 'tapeFlail',    name: 'Packing Tape',       cost: 4, desc: 'Spins hit 2 more times, 20% less damage each.', mul: { dmg: 0.8 }, add: { ticks: 2 } },
        { id: 'speaker',   weapon: 'phoneCord',    name: 'Speakerphone',       cost: 4, desc: 'Reaches 0.4 further; the cord tip hits 50% harder.', add: { range: 0.4 }, sweet: 0.5 },
      ],
      // memos: one may lie on the carpet of a floor ([F] to read). Read memos are filed in Personnel Files > Records.
      memoChance: 0.45,
      memos: [
        { id: 'm01', title: 'RE: RE: RE: Fridge', text: 'Whoever keeps labelling the yogurt "PROPERTY OF THE BOARD" — the Board does not eat yogurt. Please stop.' },
        { id: 'm02', title: 'Parking update', text: 'Level P2 is closed for resurfacing. Level P3 is closed for being Level P2. Please park on P2.' },
        { id: 'm03', title: 'Synergy Week', text: 'Synergy Week has been postponed indefinitely due to a lack of synergy between the planning committees.' },
        { id: 'm04', title: 'Badge reminder', text: 'Badges must be visible at all times. Employees found without a badge will be asked to wear two.' },
        { id: 'm05', title: 'Printer 4B', text: 'Printer 4B is not broken. Printer 4B is "differently available". Please route jobs to Printer 4B.' },
        { id: 'm06', title: 'Overtime policy', text: 'Overtime is voluntary. Volunteers will be chosen at random every evening at 5:01 PM.' },
        { id: 'm07', title: 'From the desk of Mr. Sterling', text: 'Productivity is up 3%. Morale is down 40%. These numbers are unrelated. Do not relate them.' },
        { id: 'm08', title: 'Lost and found', text: 'Found: one stapler, heavy, slightly bloodied. Owner may claim it at the Mailroom. No questions will be asked twice.' },
        { id: 'm09', title: 'Facilities notice', text: 'The ceiling tiles on floor 3 are load-bearing. Do not ask which load. Do not look up.' },
        { id: 'm10', title: 'IT ticket #40112', text: 'Issue: computer "makes the noise again". Resolution: noise is now a scheduled feature. Closing ticket.' },
        { id: 'm11', title: 'HR reminder', text: 'Write-ups are not a punishment. They are a documented journey. Three journeys complete your employment.' },
        { id: 'm12', title: 'Burger Joint', text: 'Stevie\'s is not an official vendor. Stevie\'s is not an official anything. The pickles, however, are excellent.' },
        { id: 'm13', title: 'Legal hold', text: 'Please preserve all documents relevant to the matter. All documents are relevant to the matter. Please preserve the building.' },
        { id: 'm14', title: 'Budget season', text: 'Departments that spend their full budget will receive the same budget. Departments that do not will receive less budget, and a talk.' },
        { id: 'm15', title: 'The Mailroom', text: 'Everybody ends up in the mailroom eventually. This is not a threat. It is the org chart.' },
        { id: 'm16', title: 'Exit interviews', text: 'Exit interviews are now held on entry, to save time.' },
      ],
      lines: {
        clerk:  ['Sign here. And here. And here. Severance is processed in the order it was not received.', 'Your file says "promising". It was crossed out.', 'Pay stub, final notice, parking validation. Not in that order.'],
        it:     ['Did you try turning the company off and on again?', 'I can disable the safety limits. I am not supposed to tell you that.', 'Every ticket you close opens two. That is not a bug.'],
        stevie: ['Day off. Do not tell Corporate where I keep the good mustard.', 'Bring me severance and I can bring you real lunch.', 'They fired you too? Sit. Have a pickle.'],
        board:  ['COMMENDATION BOARD: requisition a starting primary.'],
      },
    },

    // ───────────────────────── OVERTIME CLOCK ─────────────────────────
    // Each floor has a par (floors[].par seconds, stopped when the exit opens). Under par: Budget bonus.
    // Over par: MANDATORY OVERTIME — red emergency lighting, faster/denser spawns, reinforcements, x2 Budget drops.
    overtime: { bonusBase: 10, bonusPerSec: 0.3, spawnGap: 0.08, extraAlive: 4, markerTime: 0.6, budgetMul: 2, reinforceEvery: 7, reinforce: ['intern', 'harpy', 'intern'] },

    // ───────────────────────── SIDE ROOMS (sideroom.js) ─────────────────────────
    // When a floor clears, a door may appear on a back wall next to the exit. Going in replaces the walk to the exit:
    // the side room's own exit leads to the Performance Review.
    sideRooms: {
      chance: { supply: 0.5, server: 0.35 },   // floor 1 always has a Supply Closet
      supply: { cost: 15, ambush: 0.35, ambushBudget: 7, cash: [30, 70], lines: ['Fifteen bucks and I never saw you. — Jimmy'],
        perks: [
          { id: 'sc_caffeine', name: 'Caffeine Stash',  icon: 'coffeepot', benefit: 'mobility', tag: 'IT', rarity: 'rare', desc: '+25% movement speed. Hot breakroom brew, jittery footwork.', mods: { moveSpeed: 0.25 } },
          { id: 'sc_toner',    name: 'Spare Toner',     icon: 'stapler',   benefit: 'defense',  tag: 'HR', rarity: 'rare', desc: '+2 max HP and a full heal.', mods: { maxHp: 2 }, heal: 99 },
          { id: 'sc_staples',  name: 'Bulk Staples',    icon: 'w_staplerf', benefit: 'offense', tag: 'Facilities', rarity: 'rare', desc: 'Stapler fires +3 staples.', mods: { staples: 3 } },
          { id: 'sc_bands',    name: 'Rubber Band Ball', icon: 'tie',      benefit: 'offense',  tag: 'Facilities', rarity: 'rare', desc: '+30% knockback and heavy attacks +20% damage.', mods: { kb: 0.3, heavyDmg: 0.2 } },
        ] },
      server: { floors: 2, audit: 0.5, auditBudget: 8, // Red Tape lasts this many floors; audit = chance IT storms in after the exploit
        exploits: [
          { id: 'sx_overclock', name: 'Overclocked Hardware', icon: 'postertube', benefit: 'offense', tag: 'IT', rarity: 'epic', desc: '+40% attack damage.', mods: { lightDmg: 0.4, heavyDmg: 0.4 } },
          { id: 'sx_root',      name: 'Root Access',          icon: 'thermos',    benefit: 'mobility', tag: 'IT', rarity: 'epic', desc: '+2 dash charges.', mods: { dashCharges: 2 } },
          { id: 'sx_flood',     name: 'Packet Flood',         icon: 'w_staplerf', benefit: 'offense', tag: 'IT', rarity: 'epic', desc: 'Stapler fires +4 staples that pierce 2.', mods: { staples: 4, pierce: 2 } },
          { id: 'sx_priv',      name: 'Privilege Escalation', icon: 'badge',      benefit: 'offense', tag: 'Finance', rarity: 'epic', desc: '+30% crit chance.', mods: { crit: 0.3 } },
        ],
        redTape: [
          { id: 'rt_audit',  name: 'Compliance Audit',   desc: '-20% max HP.', mods: { maxHpPct: -0.2 } },
          { id: 'rt_freeze', name: 'Expense Freeze',     desc: '-50% Budget from tickets.', mods: { sev: -0.5 } },
          { id: 'rt_train',  name: 'Mandatory Training', desc: 'Dash recharges 50% slower.', mods: { dashRecharge: 0.5 } },
          { id: 'rt_micro',  name: 'Micromanagement',    desc: '-15% move speed.', mods: { moveSpeed: -0.15 } },
        ] },
    },
    supplyRoom: {
      id: 'supply', name: 'Supply Closet', tag: 'Side room', blurb: 'Fifteen bucks to Jimmy. No questions.', size: { w: 12, h: 12 }, mirror: false, noCoffee: true,
      palette: { carpet: '#6a6458', runner: '#4a4438', trim: '#a08a5a', wall: '#d8cdb0', wallB: '#c8bc9c', edge: '#c9bf9f', base: '#2a2620', wood: '#7a5a34', leather: '#5a3a20', sun: '255,226,170' },
      decor: { carpet: 'plain', contrast: 0.7, wall: ['plain', 'cork', 'plain'], wallB: ['plain', 'sign'], sign: 'SUPPLIES', litter: 3 },
      obstacles: [
        { spr: 'pigeonhole', cx: -2.6, cy: -3.2 }, { spr: 'pigeonhole', cx: -1.3, cy: -3.2 }, { spr: 'mailbins', cx: 3.2, cy: -3.0 },
        { spr: 'parcels', cx: 3.4, cy: 2.6 }, { spr: 'pallet', use: 'chest', cx: 0.4, cy: -0.6 },
      ],
      elevator: { wall: 'b', t: 8.8 }, hazards: [], rules: [], waves: [],
    },
    serverRoom: {
      id: 'server', name: 'Server Room', tag: 'Side room', blurb: 'Authorized personnel only. You are not authorized.', size: { w: 12, h: 12 }, mirror: false, noCoffee: true,
      palette: { carpet: '#3a4048', runner: '#2a3038', trim: '#5fd0ff', wall: '#b8c0c8', wallB: '#a8b0b8', edge: '#9aa2aa', base: '#1a1e24', wood: '#4a5058', leather: '#2a3038', sun: '160,220,255' },
      decor: { carpet: 'check', contrast: 0.5, wall: ['plain'], wallB: ['plain', 'sign'], sign: 'SERVERS', litter: 1 },
      obstacles: [
        { spr: 'rack', cx: -3.2, cy: -3.2 }, { spr: 'rack', cx: -2.2, cy: -3.2 }, { spr: 'rack', cx: -1.2, cy: -3.2 }, { spr: 'rack', cx: 1.8, cy: -3.2 },
        { spr: 'rack', cx: -3.2, cy: -0.6, flip: true }, { spr: 'rack', cx: -3.2, cy: 0.6, flip: true },
        { spr: 'rack', use: 'terminal', cx: 0.6, cy: -0.6 },
      ],
      elevator: { wall: 'b', t: 9.0 }, hazards: [], rules: [], waves: [],
    },

    // ───────────────────────── THE MAILROOM (hub.js) ─────────────────────────
    mailroom: {
      // a set piece (assets/sets/mailroom-mockup.webp → tools/build_set.py → src/sets/mailroom.js): the painted plate is
      // the room. Its furniture, the breakroom walls and the off-plate floor come from assets/sets/mailroom-props.json;
      // the pigeonholes left of the clerk carry use:'board' there. The freight elevator's doors are sheet-16 art fitted
      // onto the painted doorway (doors[].id 'freight'): ajar while it waits, open while you stand in front of it.
      id: 'mailroom', name: 'Sub-Basement Mailroom', tag: 'Hub', blurb: 'Everybody ends up in the mailroom eventually.',
      set: 'mailroom', size: { w: 31, h: 33 }, edge: 0.3, mirror: false, noCoffee: true, spawn: { x: 4.4, y: 12.8 },
      palette: { carpet: '#8a8a84', runner: '#6a6a64', trim: '#e0b030', wall: '#c8c4b8', wallB: '#b8b4a8', edge: '#a8a498', base: '#2a2a28', wood: '#7a5a34', leather: '#5a3a20', sun: '255,236,200' },
      decor: {},
      obstacles: [],
      npcs: [ // NPCs: drawn from DD.uiArt (their art brings its own desk), solid footprint w x h at absolute tile x, y; [F] opens their panel
        { id: 'clerk',  use: 'severance', art: ['clerk_desk', 'clerk_stamp'], x: 4.2, y: 5.6, w: 1.7, h: 0.9 },
        { id: 'it',     use: 'it',        art: ['it_desk', 'it_desk', 'it_yell'], x: 12.2, y: 3.3, w: 0.9, h: 1.5 },
        { id: 'stevie', use: 'stevie',    art: ['stv_sit', 'stv_drink', 'stv_shrug'], x: 18.9, y: 3.65, w: 0.8, h: 0.8 },
      ],
      elevator: { wall: 'b', t: 14.5, art: 'freight' }, hazards: [], rules: [], waves: [],
    },

    // ───────────────────────── SYSTEM UPDATES (boons) ─────────────────────────
    // mods are ADDED into the player's stat sheet (see P.blankStats). instant.heal heals on pick.
    // Slots: Attack / Dash / Skill / Passive. Tags drive synergy bonuses below.
    boons: [
      { id: 'letterhead', name: 'Priority Patch', benefit: 'offense', icon: 'tie', slot: 'System Update',  tag: 'HR',   rarity: 'common', desc: 'Light attacks deal +25% damage.', mods: { lightDmg: 0.25 } },
      { id: 'rush',       name: 'Hot Deploy', benefit: 'mobility', icon: 'thermos',       slot: 'System Update',    tag: 'IT',  rarity: 'common', desc: 'Dashing through enemies deals 1 damage.', mods: { dashDamage: 1 } },
      { id: 'thirdwing',  name: 'Extra Thread Pool', benefit: 'mobility', icon: 'thermos',          slot: 'System Update',    tag: 'IT',  rarity: 'rare',   desc: '+1 dash charge.', mods: { dashCharges: 1 } },
      { id: 'tailwind',   name: 'Cache Warmup', benefit: 'mobility', icon: 'mug',       slot: 'System Update',    tag: 'IT',  rarity: 'common', desc: 'Dash recharge time -30%.', mods: { dashRecharge: -0.3 } },
      { id: 'hardlanding',name: 'Rollback Strike', benefit: 'mobility', icon: 'thermos',        slot: 'System Update',    tag: 'IT',  rarity: 'common', desc: 'Dash Strikes deal +60% damage.', mods: { dashStrike: 0.6 } },
      { id: 'meltedwax',  name: 'Thermal Throttle', benefit: 'offense', icon: 'postertube',          slot: 'System Update',  tag: 'Facilities',    rarity: 'common', desc: 'Hits set enemies burning (1.5 dmg/sec for 2.5s).', mods: { burnDps: 1.5 } },
      { id: 'waxseal',    name: 'Overclock', benefit: 'offense', icon: 'postertube',            slot: 'System Update',  tag: 'Facilities',    rarity: 'rare',   desc: 'Heavy attacks +50% damage and burn harder.', mods: { heavyDmg: 0.5, burnDps: 1 } },
      { id: 'redtape',    name: 'Rate Limiter', benefit: 'defense', icon: 'tie',            slot: 'System Update',  tag: 'Legal', rarity: 'common', desc: 'Hits slow enemies by 35% for 1.5s.', mods: { slowOnHit: 0.35 } },
      { id: 'fineprint',  name: 'Debug Mode', benefit: 'offense', icon: 'tie',          slot: 'System Update', tag: 'Finance', rarity: 'rare',   desc: '+20% chance to crit for double damage.', mods: { crit: 0.2 } },
      { id: 'exitint',    name: 'Exit Handler', benefit: 'offense', icon: 'stapler',      slot: 'System Update', tag: 'Facilities',    rarity: 'rare',   desc: 'Slain enemies explode for 2 damage nearby.', mods: { killExplode: 2 } },
      { id: 'dental',     name: 'Health Check', benefit: 'defense', icon: 'lanyard',         slot: 'System Update', tag: 'HR',   rarity: 'common', desc: '+1 max HP and heal 1 HP. Heal 1 HP after each floor.', mods: { maxHp: 1, healOnClear: 1 } },
      { id: 'options',    name: 'Ticket Bonus', benefit: 'defense', icon: 'lanyard',       slot: 'System Update', tag: 'Finance',   rarity: 'common', desc: '+50% Budget from solved tickets.', mods: { sev: 0.5 } },
      { id: 'opendoor',   name: 'Escalation Service', benefit: 'defense', icon: 'lanyard',    slot: 'Service',   tag: 'Legal', rarity: 'common', desc: 'Escalate: 35% shorter cooldown, 30% wider.', mods: { escCd: -0.35, escRadius: 0.3 } },
      { id: 'bulk',       name: 'Batch Service', benefit: 'offense', icon: 'stapler',          slot: 'Service',   tag: 'Facilities',   rarity: 'rare',   desc: 'Stapler fires +2 staples that pierce 1 enemy.', mods: { staples: 2, pierce: 1 } },
      { id: 'standing',   name: 'Turbo Boost', benefit: 'mobility', icon: 'thermos',       slot: 'System Update', tag: 'IT',  rarity: 'common', desc: '+12% move speed.', mods: { moveSpeed: 0.12 } },
      // the three Performance Review headliners from the UI sheet (numbers scaled to a 10-HP game)
      { id: 'coffeerefill', name: 'Coffee Refill',          benefit: 'mobility', icon: 'mug',        sub: 'Stamina boost', slot: 'Benefit', tag: 'IT', rarity: 'common', desc: 'Dash recharge time -25%. Increased caffeine absorption: shorter cooldown on your roll.', mods: { dashRecharge: -0.25 } },
      { id: 'postertube',   name: 'Reinforced Poster Tube', benefit: 'offense',  icon: 'postertube', sub: 'Damage boost',  slot: 'Benefit', tag: 'Facilities',    rarity: 'common', desc: '+35% poster swing damage and more knockback. Heavy-duty archival mailing tube.', mods: { lightDmg: 0.35, kb: 0.35 } },
      { id: 'lanyard',      name: 'Lanyard Badge Pass',     benefit: 'defense',  icon: 'badge',      sub: 'Health / shield', slot: 'Benefit', tag: 'Legal', rarity: 'rare', desc: '+2 max HP, 10% chance to shrug off a hit, and the first hit each wave is blocked. Access level upgraded.', mods: { maxHp: 2, resist: 0.1, waveShield: 1 } },
      { id: 'firstaid',     name: 'First-Aid Cabinet',      benefit: 'defense',  icon: 'lanyard',    sub: 'Recovery', slot: 'Benefit', tag: 'HR', rarity: 'common', desc: 'Coffee machines and water coolers restore +1 HP more.', mods: { coffeeBonus: 1 } },
      { id: 'espresso',   name: 'Overnight Build', benefit: 'offense', icon: 'mug',         slot: 'System Update', tag: 'IT',   rarity: 'epic',   desc: '+18% attack speed.', mods: { attackSpeed: 0.18 } },
      // department statuses (systems.js)
      { id: 'hr_warning', name: 'Formal Warning',     benefit: 'offense', icon: 'stamp',     slot: 'System Update', tag: 'HR',         rarity: 'common', desc: 'Hits write enemies up. At 4 write-ups they are Terminated for 3 damage.', mods: { writeUp: 1, termDmg: 3 } },
      { id: 'hr_trail',   name: 'Paper Trail',        benefit: 'offense', icon: 'stamp',     slot: 'System Update', tag: 'HR',         rarity: 'rare',   desc: 'Heavy attacks write up twice. Terminations deal +3.', mods: { writeUpHeavy: 1, termDmg: 3 } },
      { id: 'hr_exit',    name: 'Exit Paperwork',     benefit: 'defense', icon: 'lanyard',   slot: 'System Update', tag: 'HR',         rarity: 'rare',   desc: 'Each Termination has a 30% chance to heal 1 HP.', mods: { termHeal: 0.3 } },
      { id: 'it_packet',  name: 'Packet Loss',        benefit: 'offense', icon: 'keycard',   slot: 'System Update', tag: 'IT',         rarity: 'common', desc: '25% of hits jump to 2 nearby enemies for 1 damage.', mods: { chainChance: 0.25, chainN: 2, chainDmg: 1 } },
      { id: 'it_mesh',    name: 'Mesh Network',       benefit: 'offense', icon: 'keycard',   slot: 'System Update', tag: 'IT',         rarity: 'rare',   desc: '+20% jump chance; jumps reach 1 more enemy and deal +1.', mods: { chainChance: 0.2, chainN: 1, chainDmg: 1 } },
      { id: 'fa_load',    name: 'Load-Bearing Wall',  benefit: 'offense', icon: 'beacon',    slot: 'System Update', tag: 'Facilities', rarity: 'common', desc: 'Any hit can slam enemies into furniture and walls. Slams deal +3.', mods: { slamAlways: 1, slamDmg: 3 } },
      { id: 'fa_press',   name: 'Hydraulic Press',    benefit: 'offense', icon: 'beacon',    slot: 'System Update', tag: 'Facilities', rarity: 'rare',   desc: '+40% knockback. Broken props (servers, coolers, copiers) deal double damage.', mods: { kb: 0.4, propDmg: 1 } },
      { id: 'fi_interest',name: 'Compound Interest',  benefit: 'offense', icon: 'cash',      slot: 'System Update', tag: 'Finance',    rarity: 'common', desc: '+1% damage for every $10 of Budget you hold (up to +40%).', mods: { interest: 0.01 } },
      { id: 'fi_bonus',   name: 'Quarterly Bonus',    benefit: 'defense', icon: 'cash',      slot: 'System Update', tag: 'Finance',    rarity: 'common', desc: 'Kills pay +$2. Crits pay +$1.', mods: { killPay: 2, critPay: 1 } },
      { id: 'fi_lever',   name: 'Leveraged Position', benefit: 'offense', icon: 'cash',      slot: 'System Update', tag: 'Finance',    rarity: 'epic',   desc: '+15% crit chance. Crits deal triple damage instead of double.', mods: { crit: 0.15, critMul: 1 } },
      { id: 'le_object',  name: 'Objection!',         benefit: 'defense', icon: 'padlock',   slot: 'System Update', tag: 'Legal',      rarity: 'rare',   desc: 'A Close Call or a perfect guard sends every enemy bullet near you back.', mods: { reflect: 1 } },
      { id: 'le_cease',   name: 'Cease and Desist',   benefit: 'defense', icon: 'padlock',   slot: 'Service',       tag: 'Legal',      rarity: 'common', desc: 'Escalate puts everyone it hits On Hold: stunned for 1.5s.', mods: { holdOnEsc: 1.5 } },
      { id: 'le_injunct', name: 'Injunction',         benefit: 'mobility', icon: 'padlock',  slot: 'System Update', tag: 'Legal',      rarity: 'rare',   desc: 'Hits have a 15% chance to put enemies On Hold for 1s.', mods: { holdChance: 0.15 } },
      // ── v2 additions (see docs/NEW_PERKS.md) ──
      { id: 'fast_lane',   name: 'Fast Lane',          benefit: 'mobility', icon: 'thermos',   slot: 'System Update', tag: 'IT',         rarity: 'common', desc: 'Kills grant +30% move speed for 2s.', mods: { killHaste: 0.3 } },
      { id: 'last_mile',   name: 'Last Mile Delivery', benefit: 'mobility', icon: 'thermos',   slot: 'System Update', tag: 'IT',         rarity: 'rare',   desc: 'Dash travels 25% farther.', mods: { dashDist: 0.25 } },
      { id: 'ghost_proto', name: 'Ghost Protocol',     benefit: 'mobility', icon: 'keycard',   slot: 'System Update', tag: 'IT',         rarity: 'epic',   desc: 'Dashes keep you untouchable 0.12s longer.', mods: { dashIframes: 0.12 } },
      { id: 'hr_flex',     name: 'Flex Time',          benefit: 'mobility', icon: 'stamp',     slot: 'System Update', tag: 'HR',         rarity: 'common', desc: '+8% move speed. Heal 1 HP after each floor.', mods: { moveSpeed: 0.08, healOnClear: 1 } },
      { id: 'it_zeroday',  name: 'Zero-Day Exploit',   benefit: 'offense',  icon: 'keycard',   slot: 'System Update', tag: 'IT',         rarity: 'rare',   desc: 'The first hit on every enemy deals +3 damage.', mods: { opener: 3 } },
      { id: 'fa_crunch',   name: 'Crunch Time',        benefit: 'offense',  icon: 'beacon',    slot: 'System Update', tag: 'Facilities', rarity: 'common', desc: '+30% damage while at half HP or less.', mods: { lowHpDmg: 0.3 } },
      { id: 'fi_takeover', name: 'Hostile Takeover',   benefit: 'offense',  icon: 'cash',      slot: 'System Update', tag: 'Finance',    rarity: 'epic',   desc: 'Hits finish regular staff at or below 20% HP.', mods: { execute: 0.2 } },
      { id: 'le_nda',      name: 'NDA',                benefit: 'defense',  icon: 'padlock',   slot: 'System Update', tag: 'Legal',      rarity: 'common', desc: 'After a hit you stay untouchable 0.5s longer.', mods: { hitInvuln: 0.5 } },
      { id: 'le_clause',   name: 'Fine Print',         benefit: 'defense',  icon: 'padlock',   slot: 'System Update', tag: 'Legal',      rarity: 'rare',   desc: 'Block the first hit of every wave. 6% chance to shrug off a hit.', mods: { waveShield: 1, resist: 0.06 } },
      { id: 'hr_wellness', name: 'Wellness Program',   benefit: 'defense',  icon: 'lanyard',   slot: 'System Update', tag: 'HR',         rarity: 'rare',   desc: 'Every 20 kills heal 1 HP.', mods: { killHeal: 1 } },
      { id: 'fi_expense',  name: 'Expense Account',    benefit: 'defense',  icon: 'cash',      slot: 'System Update', tag: 'Finance',    rarity: 'common', desc: 'Start every floor with +$20.', mods: { floorCash: 20 } },
      { id: 'fa_boots',    name: 'Steel-Toe Boots',    benefit: 'defense',  icon: 'beacon',    slot: 'System Update', tag: 'Facilities', rarity: 'common', desc: '+1 max HP and 8% chance to shrug off a hit.', mods: { maxHp: 1, resist: 0.08 } },
    ],
    rarityWeights: { common: 60, rare: 30, epic: 10 },
    // Performance Review: one card per benefit line, Hades style. Trim colours from the UI sheet.
    benefits: {
      mobility: { label: 'Mobility', trim: '#a02828', face: '#f3d6d0', ink: '#7a1c1c', emblem: 'mug' },
      offense:  { label: 'Offense',  trim: '#d89028', face: '#f6e4bd', ink: '#8a5a10', emblem: 'tube' },
      defense:  { label: 'Defense',  trim: '#3f8a8c', face: '#d4ebe8', ink: '#1f5a5c', emblem: 'badge' },
      combo:    { label: 'Combo',    trim: '#7a3fb0', face: '#ece0f6', ink: '#4a1f70', emblem: 'badge' },
    },
    rerollCost: 25,

    // ───────────────────────── DEPARTMENTS (upgrade families) ─────────────────────────
    // Every System Update belongs to a department (its `tag`). Each department has its own status effect; owning 2 / 3
    // updates from one department adds the set bonus below, and owning updates from two departments unlocks their
    // combo upgrade (duos) in Performance Reviews. Statuses are resolved in systems.js (DD.sys.onHit / onSlam / ...).
    departments: {
      HR:         { name: 'Human Resources', color: '#e8829e', icon: 'stamp',   status: 'Written Up', blurb: 'Hits write enemies up. Four write-ups and they are Terminated.' },
      IT:         { name: 'IT',              color: '#7fd0ff', icon: 'keycard', status: 'Packet Loss', blurb: 'Hits jump to nearby enemies. Dash and speed upgrades.' },
      Facilities: { name: 'Facilities',      color: '#ffb347', icon: 'beacon',  status: 'Slam',        blurb: 'Knock enemies into furniture. Burns and broken props hit harder.' },
      Finance:    { name: 'Finance',         color: '#9be08a', icon: 'cash',    status: 'Interest',    blurb: 'Budget becomes damage. Crits and kills pay.' },
      Legal:      { name: 'Legal',           color: '#c9a2ff', icon: 'padlock', status: 'On Hold',     blurb: 'Slows, shields, counters, reflected bullets and stuns.' },
    },
    tagColors: { HR: '#e8829e', IT: '#7fd0ff', Facilities: '#ffb347', Finance: '#9be08a', Legal: '#c9a2ff', Combo: '#ffe066' },
    tagBonuses: {
      HR:         { 2: { desc: 'Terminations deal +2', mods: { termDmg: 2 } },           3: { desc: '+1 max HP, heal 1 after each floor', mods: { maxHp: 1, healOnClear: 1 } }, 4: { desc: 'Terminations deal +2 and may heal', mods: { termDmg: 2, termHeal: 0.2 } } },
      IT:         { 2: { desc: 'Dash recharge 15% faster', mods: { dashRecharge: -0.15 } }, 3: { desc: '+10% jump chance, dash deals +1', mods: { chainChance: 0.1, dashDamage: 1 } }, 4: { desc: '+1 dash charge, +10% jump chance', mods: { dashCharges: 1, chainChance: 0.1 } } },
      Facilities: { 2: { desc: 'Burn lasts 1.5s longer', mods: { burnTime: 1.5 } },        3: { desc: 'Slams +2, burn +1 dmg/sec', mods: { slamDmg: 2, burnDps: 1 } }, 4: { desc: 'Broken props hit 50% harder, slams +2', mods: { propDmg: 0.5, slamDmg: 2 } } },
      Finance:    { 2: { desc: '+25% Budget', mods: { sev: 0.25 } },                       3: { desc: '+10% crit chance', mods: { crit: 0.1 } }, 4: { desc: '+10% crit chance, kills pay +$1', mods: { crit: 0.1, killPay: 1 } } },
      Legal:      { 2: { desc: '5% chance to shrug off a hit', mods: { resist: 0.05 } },   3: { desc: 'Block the first hit of every wave', mods: { waveShield: 1 } }, 4: { desc: '5% shrug chance, hits may put enemies On Hold', mods: { resist: 0.05, holdChance: 0.1 } } },
    },
    // Combo upgrades: offered when you own at least one update from both departments (one card per review, 40%).
    duos: [
      { id: 'd_replyall',  req: ['HR', 'IT'],          name: 'Reply-All',             icon: 'stamp',   desc: 'Terminations spread: the 2 nearest enemies are written up twice.', mods: { replyAll: 1 } },
      { id: 'd_hearing',   req: ['HR', 'Legal'],       name: 'Disciplinary Hearing',  icon: 'padlock', desc: 'Written-up enemies are slowed by 35%.', mods: { writeSlow: 0.35 } },
      { id: 'd_package',   req: ['HR', 'Finance'],     name: 'Severance Package',     icon: 'cash',    desc: 'Every Termination pays $4.', mods: { termPay: 4 } },
      { id: 'd_accident',  req: ['HR', 'Facilities'],  name: 'Workplace Incident',    icon: 'beacon',  desc: 'Slams write enemies up twice.', mods: { slamWrite: 2 } },
      { id: 'd_surge',     req: ['IT', 'Facilities'],  name: 'Power Surge',           icon: 'keycard', desc: 'Packet Loss jumps knock enemies back hard enough to slam.', mods: { chainSlam: 1 } },
      { id: 'd_mining',    req: ['IT', 'Finance'],     name: 'Crypto Mining',         icon: 'cash',    desc: 'Every Packet Loss jump pays $1.', mods: { chainPay: 1 } },
      { id: 'd_firewall',  req: ['IT', 'Legal'],       name: 'Firewall',              icon: 'keycard', desc: 'Dashing through enemy bullets sends them back.', mods: { dashReflect: 1 } },
      { id: 'd_claim',     req: ['Facilities', 'Finance'], name: 'Insurance Claim',   icon: 'cash',    desc: 'Slams and broken props pay $2.', mods: { slamPay: 2 } },
      { id: 'd_code',      req: ['Facilities', 'Legal'], name: 'Building Code',       icon: 'padlock', desc: 'Slammed enemies are put On Hold for 1.5s.', mods: { slamHold: 1.5 } },
      { id: 'd_billable',  req: ['Finance', 'Legal'],  name: 'Billable Hours',        icon: 'stopwatch', desc: 'Every Close Call and perfect guard pays $5 and heals 1 HP.', mods: { closePay: 5 } },
    ],

    // ───────────────────────── FLOOR REWARDS + ROOM TYPES (shown on the Facilities cards and over the exit door) ─────────
    // reward: what the floor's exit pays on top of the Performance Review. dept = the review leans on that department.
    floorRewards: [
      { id: 'dept',   w: 6, icon: null,      label: 'Department review', desc: 'Two of the three packages come from {dept}.' },
      { id: 'budget', w: 2, icon: 'cash',    label: 'Budget bonus',      desc: '+$50 on top of the review.', cash: 50 },
      { id: 'health', w: 2, icon: 'lanyard', label: 'Health plan',       desc: '+1 max HP and heal 3.', maxHp: 1, heal: 3 },
      { id: 'rare',   w: 1, icon: 'medal',   label: 'Executive review',  desc: 'Every package on offer is Rare or better.' },
      { id: 'combo',  w: 1, icon: 'medal',   label: 'Combo review',      desc: 'A combo upgrade is guaranteed if you qualify.', needDuo: true },
    ],
    roomTypes: {
      standard:  { name: 'Standard shift', desc: 'Clear the floor.', w: 5 },
      meeting:   { name: 'All-Hands Meeting', desc: 'Enemies keep coming for 40s. Outlast it: +1 extra upgrade.', w: 2, time: 40 },
      firedrill: { name: 'Fire Drill', desc: 'Reach the exit within 15s of it opening: +$40 and heal 2.', w: 2, time: 15, cash: 40, heal: 2 },
      nightshift:{ name: 'Night Shift', desc: 'The lights are off. 20% more enemies, +30% Budget.', w: 2, threat: 0.2, budget: 1.3 },
      audit:     { name: 'Surprise Audit', desc: 'Take no damage before the exit opens: +1 extra upgrade.', w: 2 },
    },
    stayLate: { cash: 40, budget: 1.4, desc: 'One more wave in Mandatory Overtime. Survive it: +1 upgrade and +$40.' },
    closeCall: { slow: 0.45, cd: 1.2, refund: 1 },
    fireAlarm: { time: 7, enemySlow: 0.4, playerSlow: 0.1, puddles: 6 },

    // ───────────────────────── ELITE MODIFIERS (regular staff, systems.js) ─────────────────────────
    elites: {
      chance: 0.04, perFloor: 0.04, sevMul: 2,
      mods: [
        { id: 'manager', name: 'Middle Manager',       color: '#ffd35a', hp: 1.6, desc: 'Nearby staff move 25% faster and take 25% less damage.', aura: 3.5 },
        { id: 'policy',  name: 'Protected by Policy',  color: '#8fe8ff', hp: 1.3, desc: 'Ignores light hits until a heavy attack, slam or Escalate voids the policy.' },
        { id: 'remote',  name: 'Remote Worker',        color: '#c9a2ff', hp: 1.3, desc: 'Teleports away when you get close.', range: 2.3, cd: 4.5 },
      ],
    },

    // ───────────────────────── FACILITIES BLUEPRINTS (next-floor modifiers) ─────────────────────────
    blueprints: [
      { id: 'standard',  name: 'Standard Layout',  desc: 'No changes. Facilities calls this "the control group".', threat: 0, sev: 0, walls: 'normal', rarityBoost: 0 },
      { id: 'open',      name: 'Open Floor Plan',  desc: 'Crowded shift: +25% enemies. +50% Budget.', threat: 0.25, sev: 0.5, walls: 'less', rarityBoost: 0 },
      { id: 'partition', name: 'Partitioned Wing', desc: 'More cover. 10% fewer enemies.', threat: -0.1, sev: 0, walls: 'more', rarityBoost: 0 },
      { id: 'reorg',     name: 'Surprise Reorg',   desc: '+40% enemies. Updates are better: more rares and epics.', threat: 0.4, sev: 0.2, walls: 'normal', rarityBoost: 1 },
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
