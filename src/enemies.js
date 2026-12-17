/* enemies.js — enemy instances + AI behaviours.
 * Each AI is a small state machine registered under a key; enemies.json-style defs in data.js pick one via `ai:`.
 * To add a new enemy: add a def in data.js (+ a shape in render.js). To add a new BEHAVIOUR: add an entry to AI below.
 * Every attack follows the same readable rhythm: windup (telegraph on the floor) → active → recover.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const E = (DD.enemies = { list: [] });
  const AI = (E.AI = {});

  // telegraph length: generous in the lobby, tight in the executive suite, shrinking further on later loops; Heat shortens it too
  const AREA_TELE = [1.3, 1.12, 1.0, 0.88];
  const tempo = () => { const n = (DD.game.floorN || 1) - 1; return AREA_TELE[n % 4] * Math.max(0.8, 1 - 0.05 * Math.floor(n / 4)) * (1 - 0.08 * DD.game.heat); };

  function speedOf(e) {
    let s = e.def.speed;
    if (e.hasteT > 0) s *= e.hasteMul;
    if (e.slowT > 0) s *= 1 - e.slowAmt;
    return s;
  }
  const walk = (e, ang, speed, dt) => DD.world.move(e, Math.cos(ang) * speed * dt, Math.sin(ang) * speed * dt);
  // chasing: route via the stairs when the player is on the other level, side-step whatever we keep bumping into
  // melee only starts when attacker and player are on the same level (no lunging into the mezzanine railing)
  const sameLevel = (e) => { const W = DD.world, P = DD.player; return !W.tiers.length || Math.abs(W.elevAt(e.x, e.y) - W.elevAt(P.x, P.y)) < 8; };
  const chase = (e, ang, speed, dt) => { // only counts as stuck when we barely moved (sliding along a railing is fine)
    const P = DD.player, x0 = e.x, y0 = e.y, a = DD.world.steer(e, ang, P.x, P.y), b = walk(e, a, speed, dt);
    DD.world.noteBlocked(e, b && Math.hypot(e.x - x0, e.y - y0) < speed * dt * 0.35, dt); return b;
  };
  const hitCircle = (cx, cy, R) => { const P = DD.player; return Math.hypot(P.x - cx, P.y - cy) < R + P.r; };
  const inCone = (e, range, arc, ang) => {
    const P = DD.player, d = Math.hypot(P.x - e.x, P.y - e.y);
    return d < range + P.r && (d < e.r + 0.3 || Math.abs(DD.angleDiff(ang, Math.atan2(P.y - e.y, P.x - e.x))) < arc / 2);
  };

  E.h = { speedOf, walk, sameLevel, chase, hitCircle, inCone, tempo }; // shared with bosses.js
  E.clear = () => { E.list.length = 0; };
  E.aliveCount = () => { let n = 0; for (const e of E.list) if (!e.dead) n++; return n; };

  E.spawn = function (id, x, y, opts) {
    const def = DD.DATA.enemies[id];
    const hpScale = (1 + 0.06 * (DD.game.floorN - 1)) * (def.role === 'Boss' ? 1 + (DD.game.bossHpMul || 0) : 1); // gentle HP growth with depth (+ IT 'Escalated Ticket')
    const e = {
      id, def, x, y, r: def.r, hp: def.hp * hpScale, maxHp: def.hp * hpScale, kvx: 0, kvy: 0, state: 'chase', t: 0, dur: 0, cd: 0, face: 0, lock: 0,
      flash: 0, poise: def.poise, stagger: 0, shield: 0, shieldSrc: null, burnT: 0, burnDps: 0, burnAcc: 0, slowT: 0, slowAmt: 0, hasteT: 0, hasteMul: 1,
      spawnT: opts && opts.noEmerge ? 0 : 0.55, dead: false, tele: null, vuln: false, clock: DD.rand() * 10, seed: DD.rand() * 6.28, lastHit: -9, tethers: null,
    };
    AI[def.ai].init(e);
    DD.sys.maybeElite(e, opts); // Middle Manager / Protected by Policy / Remote Worker
    E.list.push(e);
    if (DD.menus) DD.menus.noteSeen(id); // Personnel Files: staff dossier unlocks
    return e;
  };

  E.update = function (dt) {
    const P = DD.player, list = E.list;
    for (const e of list) {
      if (e.dead) continue;
      e.clock += dt; e.flash = Math.max(0, e.flash - dt);
      if (e.spawnT > 0) { e.spawnT -= dt; continue; }
      if (e.burnT > 0) { // burn ticks every 0.5s
        e.burnT -= dt; e.burnAcc += dt;
        if (e.burnAcc >= 0.5) { e.burnAcc -= 0.5; DD.combat.damageEnemy(e, e.burnDps * 0.5, { dot: true }); if (e.dead) continue; DD.fx.spark(e.x, e.y, '#ffb347', 2, 2, 0.3, 24); }
      }
      if (e.slowT > 0) e.slowT -= dt;
      if (e.hasteT > 0) e.hasteT -= dt;
      if (e.def.poise > 0 && DD.game.time - e.lastHit > 2.5) e.poise = e.def.poise; // poise regenerates
      // knockback glide
      if (e.kvx || e.kvy) {
        const bumped = DD.world.move(e, e.kvx * dt, e.kvy * dt);
        if (e.splatT > 0) {
          e.splatT -= dt;
          if (bumped && Math.hypot(e.kvx, e.kvy) > 4) { // wall/desk splat: +2 damage and a 1 s stun
            e.splatT = 0; e.kvx = e.kvy = 0; DD.fx.addShake(4); DD.fx.puff(e.x, e.y, '#e8e4d6', 8, 3, 0.4, 20); DD.fx.float(e.x, e.y, 'SPLAT!', '#ffd35a', 16);
            DD.combat.damageEnemy(e, DD.sys.slamDmg(), { slam: true }); if (!e.dead && !e.noStagger) { e.stagger = Math.max(e.stagger || 0, 1); e.state = 'staggered'; }
            DD.sys.onSlam(e); // Facilities: slams write up / hold / pay
          }
        }
        const f = 1 - Math.min(1, dt * (DD.hazards.at('wet', e.x, e.y) ? 2.5 : 9)); e.kvx *= f; e.kvy *= f; // wet floor: knockback glides
        if (Math.abs(e.kvx) + Math.abs(e.kvy) < 0.05) e.kvx = e.kvy = 0;
      }
      if (e.def.role !== 'Boss' && e.def.poise < 10 && e.stagger <= 0 && (e.state === 'chase' || e.state === 'move' || e.state === 'lunge') && DD.hazards.at('wet', e.x, e.y) && DD.rand() < dt * (e.state === 'lunge' ? 6 : 0.9)) {
        DD.combat.stagger(e, 0.9); e.kvx += Math.cos(e.face) * 4; e.kvy += Math.sin(e.face) * 4; // slipped on the wet floor
        DD.fx.float(e.x, e.y, 'SLIP!', '#8fc4d8', 15); DD.fx.puff(e.x, e.y, '#8fc4d8', 6, 3, 0.4, 6); DD.audio.play('block');
      }
      if (e.stagger > 0) {
        e.stagger -= dt;
        if (e.stagger <= 0) { e.tele = null; AI[e.def.ai].reset(e); }
        continue;
      }
      AI[e.def.ai].update(e, dt);
    }
    // soft separation between enemies, and the player shoves enemies out of their body
    for (let i = 0; i < list.length; i++) {
      const a = list[i]; if (a.dead || a.spawnT > 0) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]; if (b.dead || b.spawnT > 0) continue;
        const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r, d2 = dx * dx + dy * dy;
        if (d2 < min * min && d2 > 1e-6) { const d = Math.sqrt(d2), p = (min - d) * 0.5; a.x -= (dx / d) * p; a.y -= (dy / d) * p; b.x += (dx / d) * p; b.y += (dy / d) * p; }
      }
      const px = a.x - P.x, py = a.y - P.y, pd = Math.hypot(px, py), pm = a.r + P.r * 0.8;
      if (pd < pm && pd > 1e-6) { a.x += (px / pd) * (pm - pd); a.y += (py / pd) * (pm - pd); }
      DD.world.resolve(a);
    }
    for (let i = list.length - 1; i >= 0; i--) if (list[i].dead) { list[i] = list[list.length - 1]; list.pop(); }
  };

  // ───────────────────────── RUSHER (Spartoi Intern) ─────────────────────────
  AI.rusher = {
    init(e) { e.state = 'chase'; e.cd = DD.rr(0.3, 1.0); },
    reset(e) { e.state = 'chase'; e.cd = Math.max(e.cd, 0.4); },
    update(e, dt) {
      const P = DD.player, d = e.def.rusher;
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      switch (e.state) {
        case 'chase':
          e.face = ang; e.cd -= dt;
          chase(e, ang + Math.sin(e.clock * 3 + e.seed) * 0.35, speedOf(e), dt);
          if (dist < d.range && e.cd <= 0 && sameLevel(e)) { e.state = 'windup'; e.t = 0; e.dur = d.windup * tempo(); e.lock = ang; }
          break;
        case 'windup':
          e.t += dt;
          if (e.t < e.dur * 0.7) e.lock = ang;
          e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: d.lungeSpeed * d.lungeTime, w: 0.9, t: e.t, T: e.dur };
          if (e.t >= e.dur) { e.state = 'lunge'; e.t = 0; e.tele = null; e.hit = false; }
          break;
        case 'lunge': {
          e.t += dt;
          const blocked = walk(e, e.lock, d.lungeSpeed, dt);
          if (!e.hit && hitCircle(e.x, e.y, e.r)) { e.hit = true; DD.combat.hurtPlayer(1, e.x, e.y); }
          if (blocked || e.t >= d.lungeTime) { e.state = 'recover'; e.t = 0; }
          break;
        }
        case 'recover':
          e.t += dt;
          if (e.t >= d.recover) { e.state = 'chase'; e.cd = d.cd; }
          break;
      }
    },
  };

  // ───────────────────────── SHOOTER (Karo Kevin) ─────────────────────────
  AI.shooter = {
    init(e) { e.state = 'move'; e.cd = DD.rr(0.6, 1.6); e.orbit = DD.rand() < 0.5 ? -1 : 1; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 0.6); },
    update(e, dt) {
      const P = DD.player, d = e.def.shooter;
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      switch (e.state) {
        case 'move': {
          e.face = ang;
          let mv = ang, sp = speedOf(e);
          if (dist < d.minD) { mv = ang + Math.PI; sp *= 1.15; }
          else if (dist > d.maxD) mv = ang;
          else { mv = ang + (e.orbit * Math.PI) / 2; sp *= 0.7; }
          if (walk(e, mv, sp, dt)) e.orbit *= -1;
          e.cd -= dt;
          if (e.cd <= 0 && dist < d.maxD + 3) { e.state = 'windup'; e.t = 0; e.dur = d.windup * tempo(); e.lock = ang; }
          break;
        }
        case 'windup':
          e.t += dt;
          if (e.t < e.dur * 0.7) e.lock = ang;
          e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: 14, w: 0.22, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            for (let i = 0; i < d.count; i++) {
              const a = e.lock + (i - (d.count - 1) / 2) * d.spread;
              DD.combat.fireProj({ x: e.x, y: e.y, ang: a, speed: d.speed, dmg: d.dmg, r: d.r || 0.2, life: 3, color: d.color || '#ff5a6e', look: d.look });
            }
            DD.audio.play('shoot');
            e.state = 'recover'; e.t = 0; e.tele = null;
          }
          break;
        case 'recover':
          e.t += dt;
          if (e.t >= d.recover) { e.state = 'move'; e.cd = d.cd * DD.rr(0.85, 1.15); }
          break;
      }
    },
  };

  // ───────────────────────── AUDITOR (IT Compliance) ─────────────────────────
  // keeps its distance; scans the player (telegraph ring follows, then locks), then stamps an ACCESS DENIED field that
  // slows the player for a few seconds and deals 1 if they are still inside when it lands
  AI.auditor = {
    init(e) { e.state = 'move'; e.cd = DD.rr(1.2, 2.4); e.orbit = DD.rand() < 0.5 ? -1 : 1; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 0.8); },
    update(e, dt) {
      const P = DD.player, d = e.def.auditor;
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      switch (e.state) {
        case 'move': {
          e.face = ang;
          let mv = ang + (e.orbit * Math.PI) / 2, sp = speedOf(e) * 0.7;
          if (dist < d.keepD - 1.5) { mv = ang + Math.PI; sp = speedOf(e); }
          else if (dist > d.keepD + 2.5) { mv = ang; sp = speedOf(e) * 0.9; }
          if (walk(e, mv, sp, dt)) e.orbit *= -1;
          e.cd -= dt;
          if (e.cd <= 0 && dist < d.range) { e.state = 'windup'; e.t = 0; e.dur = d.windup * tempo(); e.cx = P.x; e.cy = P.y; }
          break;
        }
        case 'windup':
          e.t += dt; e.face = Math.atan2(e.cy - e.y, e.cx - e.x);
          if (e.t < e.dur * 0.6) { e.cx += (P.x - e.cx) * Math.min(1, dt * 4); e.cy += (P.y - e.cy) * Math.min(1, dt * 4); } // tracks, then locks
          e.tele = { kind: 'circle', x: e.cx, y: e.cy, r: d.radius, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            e.tele = null; e.state = 'recover'; e.t = 0;
            DD.hazards.add({ type: 'audit', x: e.cx, y: e.cy, r: d.radius, t: 0, life: d.life, slow: d.slow });
            DD.fx.ring(e.cx, e.cy, 0.3, d.radius, '#ff5a6e', 0.35, 4); DD.fx.float(e.cx, e.cy, 'ACCESS DENIED', '#ff8a8a', 15); DD.audio.play('block');
            if (hitCircle(e.cx, e.cy, d.radius * 0.8)) DD.combat.hurtPlayer(d.dmg, e.cx, e.cy);
          }
          break;
        case 'recover':
          e.t += dt;
          if (e.t >= d.recover) { e.state = 'move'; e.cd = d.cd * DD.rr(0.85, 1.15); }
          break;
      }
    },
  };

  // ───────────────────────── BRUISER (Security Guard) ─────────────────────────
  AI.bruiser = {
    init(e) { e.state = 'chase'; e.cd = DD.rr(0.8, 1.6); },
    reset(e) { e.state = 'chase'; e.cd = Math.max(e.cd, 0.6); },
    update(e, dt) {
      const P = DD.player, d = e.def.bruiser;
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      switch (e.state) {
        case 'chase':
          e.face = ang; e.cd -= dt;
          chase(e, ang, speedOf(e), dt);
          if (dist < d.range && e.cd <= 0 && sameLevel(e)) {
            e.state = 'windup'; e.t = 0; e.dur = d.windup * tempo();
            e.cx = e.x + Math.cos(ang) * d.reach; e.cy = e.y + Math.sin(ang) * d.reach; e.face = ang;
          }
          break;
        case 'windup':
          e.t += dt;
          e.tele = { kind: 'circle', x: e.cx, y: e.cy, r: d.radius, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            e.tele = null; e.state = 'recover'; e.t = 0;
            DD.fx.addShake(9); DD.fx.addHitstop(0.05); DD.audio.play('slam');
            DD.fx.ring(e.cx, e.cy, 0.5, d.radius, '#ff8a3d', 0.35, 5); DD.fx.puff(e.cx, e.cy, '#c7a36a', 12, 5, 0.5, 8);
            DD.fx.flash(e.cx, e.cy, 70, '#ffd9a0', 6); DD.fx.decal('scorch', e.cx, e.cy, 1.5, '#ff7a2a'); DD.fx.spark(e.cx, e.cy, '#ffb347', 14, 8, 0.5, 8);
            if (hitCircle(e.cx, e.cy, d.radius)) DD.combat.hurtPlayer(d.dmg, e.cx, e.cy);
            DD.hazards.add({ type: 'scald', x: e.cx, y: e.cy, r: 1.5, state: 'active', t: 0, life: d.scaldLife, tick: 0.8, tickT: 0, dmg: 1 });
          }
          break;
        case 'recover':
          e.t += dt;
          if (e.t >= d.recover) { e.state = 'chase'; e.cd = d.cd; }
          break;
      }
    },
  };

  // ───────────────────────── BUFFER (HR Rep) ─────────────────────────
  AI.buffer = {
    init(e) { e.state = 'move'; e.cd = DD.rr(1.5, 3); e.tethers = []; e.orbit = DD.rand() < 0.5 ? -1 : 1; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 1); },
    update(e, dt) {
      const P = DD.player, d = e.def.buffer;
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      e.tethers = e.tethers.filter((t) => !t.dead && t.shield > 0 && t.shieldSrc === e);
      switch (e.state) {
        case 'move': {
          e.face = ang;
          let mv = ang + (e.orbit * Math.PI) / 2, sp = speedOf(e) * 0.6;
          if (dist < d.keepD - 1.5) { mv = ang + Math.PI; sp = speedOf(e); }
          else if (dist > d.keepD + 3) { mv = ang; sp = speedOf(e) * 0.8; }
          if (walk(e, mv, sp, dt)) e.orbit *= -1;
          e.cd -= dt;
          if (e.cd <= 0 && candidates(e, d).length) { e.state = 'cast'; e.t = 0; e.dur = d.windup * tempo(); }
          break;
        }
        case 'cast':
          e.t += dt;
          e.tele = { kind: 'circle', x: e.x, y: e.y, r: 1.3, t: e.t, T: e.dur, soft: true };
          if (e.t >= e.dur) {
            e.tele = null;
            const picks = candidates(e, d).slice(0, d.targets);
            for (const a of picks) {
              a.shield = d.shieldHits; a.shieldSrc = e; a.hasteT = d.hasteTime; a.hasteMul = d.haste;
              e.tethers.push(a);
              DD.fx.ring(a.x, a.y, 0.2, 1.2, '#c9a2ff', 0.35, 3);
            }
            DD.audio.play('block');
            e.state = 'move'; e.cd = d.cd;
          }
          break;
      }
    },
  };
  function candidates(e, d) {
    const out = [];
    for (const a of E.list) {
      if (a === e || a.dead || a.spawnT > 0 || a.shield > 0 || a.def.ai === 'buffer') continue;
      const dist = Math.hypot(a.x - e.x, a.y - e.y);
      if (dist < d.range) out.push([dist, a]);
    }
    out.sort((p, q) => p[0] - q[0]);
    return out.map((p) => p[1]);
  }

  // ───────────────────────── ELITE (VP of Hunting) ─────────────────────────
  AI.elite = {
    init(e) { e.state = 'idle'; e.cd = 1.2; e.enraged = false; e.swings = 0; },
    reset(e) { e.state = 'idle'; e.cd = 0.8; e.vuln = false; },
    update(e, dt) {
      const P = DD.player, d = e.def.elite;
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      if (!e.enraged && e.hp < e.maxHp * 0.5) { // phase 2: the Reorg
        e.enraged = true; e.flash = 0.3;
        DD.fx.ring(e.x, e.y, 0.5, 5, '#ff4a3d', 0.5, 6); DD.fx.addShake(10); DD.fx.float(e.x, e.y, 'REORG!', '#ff4a3d', 24);
        for (const id of ['talos', 'intern', 'intern']) { const p = DD.world.randomFreePoint(4, 2, P); E.spawn(id, p.x, p.y); } // security reinforcements
        DD.ui.banner('SECURITY TO THE EXECUTIVE FLOOR', 'The VP called for backup', 1600);
      }
      e.callT = (e.callT === undefined ? 14 : e.callT) - dt; // radios for a guard now and then while few are around
      if (e.callT <= 0) { e.callT = e.enraged ? 11 : 15; if (E.aliveCount() < 4) { const p = DD.world.randomFreePoint(4, 2, P); E.spawn(DD.rand() < 0.35 ? 'talos' : 'intern', p.x, p.y); DD.fx.float(e.x, e.y, 'SECURITY!', '#ffd35a', 16); } }
      const rate = e.enraged ? 0.75 : 1;
      switch (e.state) {
        case 'idle':
          e.face = ang; e.cd -= dt;
          chase(e, ang, speedOf(e) * (e.enraged ? 1.25 : 1), dt);
          if (e.cd <= 0) {
            if (dist < 3.6 && sameLevel(e) && DD.rand() < 0.65) { e.state = 'swing'; e.swings = 0; e.t = 0; e.dur = d.swingWindup * rate * tempo(); e.lock = ang; }
            else { e.state = 'cwind'; e.t = 0; e.dur = d.chargeWindup * rate * tempo(); e.lock = ang; }
          }
          break;
        case 'swing':
          e.t += dt;
          if (e.t < e.dur * 0.6) e.lock = ang;
          e.face = e.lock;
          e.tele = { kind: 'cone', x: e.x, y: e.y, ang: e.lock, range: d.swingRange, arc: d.swingArc, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            DD.fx.addShake(5); DD.audio.play('heavy');
            DD.fx.ring(e.x, e.y, 0.5, d.swingRange, '#ff8a3d', 0.2, 4);
            if (inCone(e, d.swingRange, d.swingArc, e.lock)) DD.combat.hurtPlayer(d.dmg, e.x, e.y);
            e.swings++; e.t = 0; e.tele = null;
            if (e.swings < 2) { e.dur = d.swingWindup * 0.8 * rate * tempo(); e.lock = ang; }
            else { e.state = 'recover'; }
          }
          break;
        case 'cwind':
          e.t += dt;
          if (e.t < e.dur * 0.6) e.lock = ang;
          e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: 26, w: 1.9, t: e.t, T: e.dur };
          if (e.t >= e.dur) { e.state = 'charge'; e.t = 0; e.tele = null; e.hit = false; DD.audio.play('charge'); }
          break;
        case 'charge': {
          e.t += dt;
          let blocked = walk(e, e.lock, d.chargeSpeed * (e.enraged ? 1.1 : 1), dt);
          if (blocked && DD.world.smashNear(e.x + Math.cos(e.lock) * 0.4, e.y + Math.sin(e.lock) * 0.4, e.r + 0.35, 99)) blocked = false; // barrels through glass and desks
          if (Math.random() < 0.5) DD.fx.puff(e.x, e.y, '#8a7a6a', 1, 1.5, 0.3, 6);
          if (!e.hit && hitCircle(e.x, e.y, e.r)) { e.hit = true; DD.combat.hurtPlayer(d.chargeDmg, e.x, e.y); }
          if (blocked && e.t > 0.1) {
            e.state = 'stun'; e.t = 0; e.vuln = true; e.kvx = e.kvy = 0;
            DD.fx.addShake(13); DD.fx.addHitstop(0.1); DD.audio.play('slam');
            DD.fx.float(e.x, e.y, 'STUNNED', '#ffd35a', 18); DD.fx.puff(e.x, e.y, '#c7a36a', 14, 5, 0.6, 9);
          } else if (e.t > 1.3) { e.state = 'recover'; e.t = 0; }
          break;
        }
        case 'stun':
          e.t += dt;
          if (e.t >= d.stunTime) { e.vuln = false; e.state = 'idle'; e.cd = 0.5; }
          break;
        case 'recover':
          e.t += dt;
          if (e.t >= 0.7) { e.state = 'idle'; e.cd = d.cd * rate; }
          break;
      }
    },
  };
})();
