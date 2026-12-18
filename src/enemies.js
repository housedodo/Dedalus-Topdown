/* enemies.js — enemy instances + AI behaviours.
 * Each AI is a small state machine registered under a key; enemies.json-style defs in data.js pick one via `ai:`.
 * To add a new enemy: add a def in data.js (+ a shape in render.js). To add a new BEHAVIOUR: add an entry to AI below.
 * Every attack follows the same readable rhythm: windup (telegraph on the floor) → active → recover.
 *
 * Crowd rules on top of the per-enemy machines (tuning in DATA.ai):
 *   attack tokens  only a few enemies may wind up at once (melee weigh 1, ranged 0.5); the rest wait a step further out
 *                  and sometimes feint. Bosses and the VP ignore the limit.
 *   surround ring  melee chasers are given evenly spaced spots on a ring around the player and walk round to them,
 *                  so a crowd comes from several sides instead of queueing behind each other.
 *   ranged sense   shooters only fire with a clear line (they side-step to find one); anyone backpedalling into a
 *                  corner shoves the player off and slips out; the HR Rep shields whoever is nearest the player
 *                  and runs from the player toward her colleagues.
 *   unaware        the first wave of a floor starts busy (phone, coffee, dozing, chatting). They notice the player
 *                  by sight (cone + clear line), by hearing (close by, or a swing nearby) or by being hit (double
 *                  damage: BLINDSIDED). A "!" and a short alert beat, then they shout and wake those around them.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const E = (DD.enemies = { list: [] });
  const AI = (E.AI = {});
  const CFG = () => DD.DATA.ai;
  const TAU = Math.PI * 2;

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
  const sameLevel = (e) => { const W = DD.world, P = DD.player; return (!W.tiers.length || Math.abs(W.elevAt(e.x, e.y) - W.elevAt(P.x, P.y)) < 8) && !e.needNav; }; // needNav: furniture is in the way, walk round it before swinging
  const chase = (e, ang, speed, dt) => { // only counts as stuck when we barely moved (sliding along a railing is fine)
    const P = DD.player, x0 = e.x, y0 = e.y, a = DD.world.steer(e, ang, P.x, P.y), b = walk(e, a, speed, dt);
    DD.world.noteBlocked(e, b && Math.hypot(e.x - x0, e.y - y0) < speed * dt * 0.35, dt); return b;
  };
  const hitCircle = (cx, cy, R) => { const P = DD.player; return Math.hypot(P.x - cx, P.y - cy) < R + P.r; };
  const inCone = (e, range, arc, ang) => {
    const P = DD.player, d = Math.hypot(P.x - e.x, P.y - e.y);
    return d < range + P.r && (d < e.r + 0.3 || Math.abs(DD.angleDiff(ang, Math.atan2(P.y - e.y, P.x - e.x))) < arc / 2);
  };
  // can a thrown/fired object get from a to b? Samples the obstacle map along the segment, skipping both bodies
  function clearLine(ax, ay, bx, by, r0, r1) {
    const W = DD.world, d = Math.hypot(bx - ax, by - ay); if (d < 0.01) return true;
    const t0 = (r0 + 0.05) / d, t1 = 1 - (r1 || 0) / d;
    for (let t = t0; t < t1; t += 0.25 / d) if (W.hitsObstacle(ax + (bx - ax) * t, ay + (by - ay) * t, 0.12)) return false;
    return true;
  }
  const seesPlayer = (e) => { const P = DD.player; return clearLine(e.x, e.y, P.x, P.y, e.r, P.r); };

  // ── frame clips (def.anim, e.g. sheet 08): the sim steps them, the renderer only reads the frame ──────────────────
  // e.ac = { req: clip the AI state asked for, name: clip playing (a clip's `next` chains on), i, t (ms), done }.
  // Frame timers run on the clamped sim dt in whole frames, so every frame of a clip shows and every event fires
  // exactly once, on the frame it is keyed to (an AI's onFrame(e, event)).
  const ANIM = (E.anim = {
    play(e, name) { e.ac = { req: name, name, i: 0, t: 0, done: false }; animEvent(e); },
    frame(e) { const A = e.def.anim, ac = e.ac; if (!ac) return A.clips.idle.f[0]; return A.clips[ac.name].f[ac.i]; },
    update(e, dt) {
      const A = e.def.anim, want = A.states[e.state] || 'idle';
      if (!e.ac || e.ac.req !== want) ANIM.play(e, want);
      const ac = e.ac; ac.t += Math.min(dt, 0.1) * 1000;
      for (let c = A.clips[ac.name]; !ac.done && ac.t >= c.ms; c = A.clips[ac.name]) {
        ac.t -= c.ms;
        if (ac.i + 1 < c.f.length) ac.i++;
        else if (c.loop) ac.i = 0;
        else if (c.next) { ac.name = c.next; ac.i = 0; }
        else { ac.done = true; ac.t = 0; break; }
        animEvent(e);
      }
    },
  });
  function animEvent(e) {
    const c = e.def.anim.clips[e.ac.name], ev = c.ev && c.ev[c.f[e.ac.i]], ai = AI[e.def.ai];
    if (ev && ai.onFrame) ai.onFrame(e, ev);
  }
  const clipDone = (e, name) => e.ac && e.ac.req === name && e.ac.done;

  E.h = { speedOf, walk, sameLevel, chase, hitCircle, inCone, tempo, clearLine }; // shared with bosses.js
  E.clear = () => { E.list.length = 0; E.ringT = 0; };
  E.aliveCount = () => { let n = 0; for (const e of E.list) if (!e.dead) n++; return n; };

  E.spawn = function (id, x, y, opts) {
    const def = DD.DATA.enemies[id];
    const hpScale = (1 + 0.06 * (DD.game.floorN - 1)) * (def.role === 'Boss' ? 1 + (DD.game.bossHpMul || 0) : 1); // gentle HP growth with depth (+ IT 'Escalated Ticket')
    const e = {
      id, def, x, y, r: def.r, hp: def.hp * hpScale, maxHp: def.hp * hpScale, kvx: 0, kvy: 0, state: 'chase', t: 0, dur: 0, cd: 0, face: 0, lock: 0,
      flash: 0, poise: def.poise, stagger: 0, shield: 0, shieldSrc: null, burnT: 0, burnDps: 0, burnAcc: 0, slowT: 0, slowAmt: 0, hasteT: 0, hasteMul: 1,
      spawnT: opts && opts.noEmerge ? 0 : 0.55, dead: false, tele: null, vuln: false, clock: DD.rand() * 10, seed: DD.rand() * 6.28, lastHit: -9, tethers: null,
      cornerT: 0, shoveCd: 0, fleeCd: 0, busy: null, sus: 0, wakeT: -1, alertT: 0,
    };
    AI[def.ai].init(e);
    DD.sys.maybeElite(e, opts); // Middle Manager / Protected by Policy / Remote Worker
    if (opts && opts.busy && def.role !== 'Boss') { e.busy = { kind: opts.busy, t: 0 }; e.state = 'busy'; e.face = opts.face !== undefined ? opts.face : DD.rand() * TAU; }
    E.list.push(e);
    if (DD.menus) DD.menus.noteSeen(id); // Personnel Files: staff dossier unlocks
    return e;
  };

  // ── unaware staff: the first wave of a floor is caught doing something else ──────────────────────────
  const BUSY = ['phone', 'coffee', 'doze', 'phone', 'coffee'];
  E.seedBusy = function (ids) { // spawns the planned first wave in place, busy, away from the player; returns how many
    const B = CFG().busy, W = DD.world, P = DD.player; if (!B.wave0 || !ids || !ids.length) return 0;
    let prev = null, n = 0;
    const freeAt = (x, y) => !W.hitsObstacle(x, y, 0.9) && Math.hypot(x - P.x, y - P.y) >= B.minFrom;
    while (ids.length && n < DD.DATA.run.maxAlive) {
      const id = ids.shift(); let spot = null, face, kind = DD.pick(BUSY);
      if (prev && !prev.paired && DD.rand() < B.pair) { // a colleague stops by for a chat
        for (let i = 0; i < 10 && !spot; i++) { const a = DD.rand() * TAU, d = DD.rr(1.2, 1.7), x = prev.x + Math.cos(a) * d, y = prev.y + Math.sin(a) * d; if (freeAt(x, y)) spot = { x, y }; }
        if (spot) { face = Math.atan2(prev.y - spot.y, prev.x - spot.x); kind = 'chat'; prev.busy.kind = 'chat'; prev.face = face + Math.PI; prev.paired = true; }
      }
      if (!spot) spot = W.randomFreePoint(B.minFrom, 2.5, P);
      const e = E.spawn(id, spot.x, spot.y, { noEmerge: true, busy: kind, face });
      prev = e; n++;
    }
    return n;
  };
  function wake(e, delay) { if (e.busy && e.wakeT < 0) e.wakeT = Math.max(0, delay || 0); }
  E.noise = function (x, y, R) { // a swing, a hit, a shout: busy staff within R look up (the nearer, the sooner)
    for (const e of E.list) if (e.busy && !e.dead) { const d = Math.hypot(e.x - x, e.y - y); if (d < R) wake(e, 0.08 + d * 0.05); }
  };
  E.ambush = function (e) { // combat.js: the first hit on someone busy. Returns the damage multiplier.
    if (!e.busy) return 1;
    e.busy = null; e.wakeT = -1; e.state = 'alert'; e.alertT = 0.01; E.noise(e.x, e.y, CFG().busy.shout);
    DD.fx.float(e.x, e.y - 0.6, 'BLINDSIDED!', '#ffd35a', 18);
    return CFG().busy.sneak;
  };
  function busyUpdate(e, dt) {
    const B = CFG().busy, P = DD.player, G = DD.game, dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy);
    e.busy.t += dt;
    if (e.wakeT >= 0) { e.wakeT -= dt; if (e.wakeT <= 0) alert(e); return; }
    if (G.overtime || e.busy.t > B.maxT || dist < B.hear) { wake(e, 0.15); return; }
    let seen = false;
    if (dist < B.see && e.busy.kind !== 'doze' && Math.abs(DD.angleDiff(e.face, Math.atan2(dy, dx))) < B.cone / 2) {
      e.losT = (e.losT || 0) - dt;
      if (e.losT <= 0) { e.losT = 0.15; e.losOk = seesPlayer(e); }
      seen = e.losOk;
    }
    e.sus = seen ? e.sus + dt * B.notice * (1.4 - dist / B.see) : Math.max(0, e.sus - dt * 0.6);
    if (e.sus >= 1) wake(e, 0);
  }
  function alert(e) {
    e.busy = null; e.wakeT = -1; e.sus = 0; e.state = 'alert'; e.alertT = CFG().busy.alert;
    DD.fx.float(e.x, e.y - 0.7, '!', '#ff5a46', 26); DD.audio.play('ui');
    E.noise(e.x, e.y, CFG().busy.shout); // "HEY!" — the people around them look up too
  }

  // ── attack tokens: how many may be winding up / attacking at the same moment ──────────────────────────
  const ATK = { windup: 1, lunge: 1, swing: 1, cwind: 1, charge: 1, throw: 1, slam: 1 };
  const weightOf = (e) => (e.def.ai === 'shooter' || e.def.ai === 'auditor' ? CFG().rangedWeight : 1);
  function tokenCap() {
    const c = CFG().tokens, G = DD.game, n = (G.floorN || 1) - 1;
    return c[Math.min(n, c.length - 1)] + (G.overtime ? 1 : 0) + (G.heat >= 2 ? 1 : 0);
  }
  function mayAttack(e) {
    if (e.def.role === 'Boss' || e.def.ai === 'elite') return true;
    let used = 0;
    for (const a of E.list) if (a !== e && !a.dead && a.def.role !== 'Boss' && ATK[a.state]) used += weightOf(a);
    return used + weightOf(e) <= tokenCap() + 0.01;
  }

  // ── surround ring: evenly spaced spots around the player for the melee chasers ─────────────────────────
  const RINGED = { rusher: 1, bruiser: 1 };
  function assignRing() {
    const P = DD.player, m = [];
    for (const e of E.list) if (!e.dead && e.spawnT <= 0 && !e.busy && e.state !== 'alert' && RINGED[e.def.ai] && sameLevel(e) && Math.hypot(e.x - P.x, e.y - P.y) < CFG().ringNear) m.push(e);
    for (const e of E.list) if (!m.includes(e)) e.slotA = undefined;
    const n = m.length; if (!n) return;
    for (const e of m) e.ringA = Math.atan2(e.y - P.y, e.x - P.x);
    m.sort((a, b) => a.ringA - b.ringA);
    const step = TAU / n; let cx = 0, cy = 0;
    m.forEach((e, i) => { const o = e.ringA - i * step; cx += Math.cos(o); cy += Math.sin(o); });
    const base = n > 1 ? Math.atan2(cy, cx) : m[0].ringA; // rotate the ring to sit closest to where everyone already is
    m.forEach((e, i) => { e.slotA = base + i * step; });
  }
  // melee may only start an attack from (near) its own ring spot, so a crowd really does come from several sides.
  // A spot it cannot reach in 2.5 s stops mattering.
  function onStation(e, dt) {
    if (e.slotA === undefined) { e.offT = 0; return true; }
    const P = DD.player, off = Math.abs(DD.angleDiff(Math.atan2(e.y - P.y, e.x - P.x), e.slotA)) > CFG().slotTol;
    e.offT = off ? (e.offT || 0) + dt : 0;
    return !off || e.offT > 2.5;
  }
  // walk toward this enemy's ring spot at radius R; goes round the player rather than through them.
  // Far away, or with no spot, it is a plain chase with the old wobble.
  function approach(e, dist, ang, R, speed, dt) {
    const P = DD.player, W = DD.world;
    if (e.slotA === undefined || dist > R + 7) { chase(e, ang + Math.sin(e.clock * 3 + e.seed) * 0.35, speed, dt); return; }
    let a = e.slotA, ok = false;
    for (const off of [0, 0.45, -0.45, 0.9, -0.9]) { // the spot may be in a desk or the wall: try either side of it
      const t = a + off; if (!W.hitsObstacle(P.x + Math.cos(t) * R, P.y + Math.sin(t) * R, e.r)) { a = t; ok = true; break; }
    }
    if (!ok) { chase(e, ang, speed, dt); return; }
    const cur = Math.atan2(e.y - P.y, e.x - P.x), diff = DD.angleDiff(a, cur);
    if (Math.abs(diff) > 0.8 && dist < R + 2.5) a = cur + Math.sign(diff) * 0.8; // go round, along the ring
    const tx = P.x + Math.cos(a) * R, ty = P.y + Math.sin(a) * R, d = Math.hypot(tx - e.x, ty - e.y);
    if (d < 0.3) return; // on station
    chase(e, Math.atan2(ty - e.y, tx - e.x), speed * (d < 1 ? 0.55 : 1), dt);
  }

  // ── backpedallers: cornered → shove and slip out ───────────────────────────────────────────────────────
  // call with the result of the retreat walk; returns true when it started a shove
  function cornered(e, blocked, dist, dt) {
    const C = CFG();
    e.cornerT = blocked ? e.cornerT + dt : Math.max(0, e.cornerT - dt * 2);
    if (e.cornerT > C.cornered && dist < C.shove.r + 1.4 && e.shoveCd <= 0) {
      e.state = 'shove'; e.t = 0; e.dur = C.shove.windup * tempo(); e.cornerT = 0; return true;
    }
    return false;
  }
  // shared states for shooter / auditor / buffer. Returns true when it ran this frame.
  function defensive(e, dt, ang, dist) {
    const C = CFG(), P = DD.player, W = DD.world;
    e.shoveCd -= dt; e.fleeCd -= dt;
    if (e.state === 'shove') {
      e.t += dt; e.face = ang;
      e.tele = { kind: 'circle', x: e.x, y: e.y, r: C.shove.r, t: e.t, T: e.dur };
      if (e.t >= e.dur) {
        e.tele = null; e.shoveCd = C.shove.cd;
        DD.fx.ring(e.x, e.y, 0.3, C.shove.r, '#ffd35a', 0.25, 3); DD.audio.play('block');
        if (hitCircle(e.x, e.y, C.shove.r)) {
          W.move(P, Math.cos(ang) * C.shove.push, Math.sin(ang) * C.shove.push); DD.fx.float(P.x, P.y, 'SHOVED', '#ffd35a', 14);
          if (C.shove.dmg > 0) DD.combat.hurtPlayer(C.shove.dmg, e.x, e.y);
        }
        // slip out along the wall, on whichever side has room
        let best = ang + Math.PI;
        for (const s of [1, -1]) { const a = ang + s * Math.PI / 2; if (!W.hitsObstacle(e.x + Math.cos(a) * 2, e.y + Math.sin(a) * 2, e.r)) { best = a; break; } }
        e.state = 'escape'; e.t = 0; e.lock = best;
      }
      return true;
    }
    if (e.state === 'escape') {
      e.t += dt; e.face = e.lock;
      if (walk(e, e.lock, speedOf(e) * 1.8, dt) || e.t > C.shove.escape) { e.state = 'move'; e.cd = Math.max(e.cd, 0.5); }
      return true;
    }
    if (e.state === 'flee') {
      e.t += dt;
      let away = ang + Math.PI, n = 0, cx = 0, cy = 0;
      for (const a of E.list) if (a !== e && !a.dead && !a.busy && a.def.ai !== 'buffer') { cx += a.x; cy += a.y; n++; }
      if (n) { // run away, leaning toward the colleagues (they'll cover her)
        const ta = Math.atan2(cy / n - e.y, cx / n - e.x);
        if (Math.abs(DD.angleDiff(ta, ang)) > 1.2) away = Math.atan2(Math.sin(away) + Math.sin(ta) * 0.8, Math.cos(away) + Math.cos(ta) * 0.8);
      }
      e.face = away;
      const b = walk(e, away, speedOf(e) * C.flee.speed, dt);
      if (cornered(e, b, dist, dt)) return true;
      if (e.t > C.flee.time || dist > e.def.buffer.keepD) { e.state = 'move'; e.fleeCd = C.flee.cd; }
      return true;
    }
    return false;
  }

  E.rescue = function () { // last-wave stall: put every straggler on a reachable spot a few tiles from the player
    for (const e of E.list) if (!e.dead && e.def.role !== 'Boss' && !e.busy) { const p = DD.world.randomFreePoint(5, 2, DD.player); e.x = p.x; e.y = p.y; e.stuck = 0; e.detourT = 0; DD.fx.puff(p.x, p.y, '#8a7a6a', 6, 3, 0.5, 6); }
  };
  E.update = function (dt) {
    const P = DD.player, list = E.list;
    { const W = DD.world, m = W.edge; for (const e of list) if (!e.dead) { // nothing ever ends up outside the map or stays inside solid ground
    e.x = DD.clamp(e.x, m, W.w - m); e.y = DD.clamp(e.y, m, W.h - m);
    if (e.def.role !== 'Boss' && W.hitsObstacle(e.x, e.y, 0.05)) { e.inSolid = (e.inSolid || 0) + dt; if (e.inSolid > 0.6) { W.unstick(e); e.inSolid = 0; } } else e.inSolid = 0;
  } }
    E.ringT = (E.ringT || 0) - dt;
    if (E.ringT <= 0) { E.ringT = CFG().ringEvery; assignRing(); }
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
      if (e.busy) { busyUpdate(e, dt); continue; } // on the phone, at the coffee machine, dozing, chatting
      if (e.def.role !== 'Boss' && e.def.poise < 10 && e.stagger <= 0 && (e.state === 'chase' || e.state === 'move' || e.state === 'lunge') && DD.hazards.at('wet', e.x, e.y) && DD.rand() < dt * (e.state === 'lunge' ? 6 : 0.9)) {
        DD.combat.stagger(e, 0.9); e.kvx += Math.cos(e.face) * 4; e.kvy += Math.sin(e.face) * 4; // slipped on the wet floor
        DD.fx.float(e.x, e.y, 'SLIP!', '#8fc4d8', 15); DD.fx.puff(e.x, e.y, '#8fc4d8', 6, 3, 0.4, 6); DD.audio.play('block');
      }
      if (e.stagger > 0) {
        e.stagger -= dt;
        if (e.stagger <= 0) { e.tele = null; e.alertT = 0; AI[e.def.ai].reset(e); }
        continue;
      }
      if (e.alertT > 0) { // the "!" beat after noticing the player: turn, no attack yet
        e.alertT -= dt; e.face = Math.atan2(P.y - e.y, P.x - e.x);
        if (e.alertT <= 0) { e.alertT = 0; AI[e.def.ai].reset(e); }
        continue;
      }
      AI[e.def.ai].update(e, dt);
      if (e.def.anim && !e.dead) ANIM.update(e, dt);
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
  // takes a ring spot just inside lunge range; without a token it waits a step further out and now and then feints
  AI.rusher = {
    init(e) { e.state = 'chase'; e.cd = DD.rr(0.3, 1.0); e.waitT = 0; },
    reset(e) { e.state = 'chase'; e.cd = Math.max(e.cd, 0.4); },
    update(e, dt) {
      const P = DD.player, d = e.def.rusher, C = CFG();
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      switch (e.state) {
        case 'chase': {
          e.face = ang; e.cd -= dt; e.waitT -= dt;
          if (dist < d.range && e.cd <= 0 && sameLevel(e) && onStation(e, dt)) {
            if (mayAttack(e)) { e.state = 'windup'; e.t = 0; e.dur = d.windup * tempo(); e.lock = ang; break; }
            e.cd = DD.rr(0.25, 0.55); e.waitT = 0.8; // no token: hang back
            if (DD.rand() < C.feint) { e.state = 'feint'; e.t = 0; e.lock = ang; break; }
          }
          const R = e.waitT > 0 ? d.range + C.waitR : d.range * 0.8;
          approach(e, dist, ang, R, speedOf(e) * (e.waitT > 0 && dist < R ? 0.7 : 1), dt);
          break;
        }
        case 'feint': // a twitch toward the player and straight back: no telegraph, no hit
          e.t += dt; e.face = e.lock;
          walk(e, e.t < 0.12 ? e.lock : e.lock + Math.PI, speedOf(e) * (e.t < 0.12 ? 2.2 : 1.4), dt);
          if (e.t >= 0.32) { e.state = 'chase'; }
          break;
        case 'windup':
          e.t += dt;
          if (e.t < e.dur * 0.7) e.lock = ang;
          e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: d.lungeSpeed * d.lungeTime, w: d.lineW || 0.9, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            e.tele = null;
            if (d.serve) { // Paralegal: serves papers instead of lunging; a hit roots you
              DD.combat.fireProj({ x: e.x + Math.cos(e.lock) * 0.5, y: e.y + Math.sin(e.lock) * 0.5, ang: e.lock, speed: d.serve.speed, dmg: 1, r: 0.25, life: d.serve.range / d.serve.speed, color: '#e8e0d0', root: d.serve.root });
              DD.audio.play('shoot'); e.state = 'recover'; e.t = 0; break;
            }
            e.state = 'lunge'; e.t = 0; e.hit = false;
          }
          break;
        case 'lunge': {
          e.t += dt;
          const blocked = walk(e, e.lock, d.lungeSpeed, dt);
          if (!e.hit && hitCircle(e.x, e.y, e.r)) { e.hit = true; DD.combat.hurtPlayer(d.dmg || 1, e.x, e.y); }
          if (blocked || e.t >= d.lungeTime) {
            e.state = 'recover'; e.t = 0;
            if (d.puddle) { DD.hazards.add({ type: 'wet', x: e.x, y: e.y, r: 1.0, t: 0, life: d.puddle, nocone: true, state: 'active' }); DD.fx.puff(e.x, e.y, '#9ad0e8', 6, 2, 0.4, 4); } // Custodian: a slippery puddle
            if (d.debt) { DD.hazards.add({ type: 'debris', x: e.x, y: e.y, r: d.debt.r, t: 0, life: d.debt.life, slow: d.debt.slow }); DD.fx.float(e.x, e.y, '-$', '#e0453a', 14); } // Auditor Intern: a debt marker on the floor
          }
          break;
        }
        case 'recover':
          e.t += dt;
          if (e.t >= d.recover) { e.state = 'chase'; e.cd = d.cd; }
          break;
        default: e.state = 'chase';
      }
    },
  };

  // ───────────────────────── SHOOTER (Karo Kevin) ─────────────────────────
  // keeps to its band; fires only with a clear line, otherwise side-steps until it has one
  AI.shooter = {
    init(e) { e.state = 'move'; e.cd = DD.rr(0.6, 1.6); e.orbit = DD.rand() < 0.5 ? -1 : 1; e.losT = 0; e.losOk = true; e.blindT = 0; e.peek = null; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 0.6); },
    update(e, dt) {
      const P = DD.player, d = e.def.shooter;
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      if (defensive(e, dt, ang, dist)) return;
      switch (e.state) {
        case 'move': {
          e.face = ang;
          e.losT -= dt; if (e.losT <= 0) { e.losT = 0.15; e.losOk = seesPlayer(e); }
          let mv = ang, sp = speedOf(e), retreat = false;
          if (dist < d.minD) { mv = ang + Math.PI; sp *= 1.15; retreat = true; }
          else if (!e.losOk && dist < d.maxD + 4) { // blocked: head for the nearest side spot that has a clear shot
            e.blindT -= dt;
            if (e.blindT <= 0 || !e.peek) { e.blindT = 0.5; e.peek = peekSpot(e, ang); }
            if (e.peek) { mv = Math.atan2(e.peek.y - e.y, e.peek.x - e.x); if (Math.hypot(e.peek.x - e.x, e.peek.y - e.y) < 0.3) e.peek = null; }
            else { mv = ang + (e.orbit * Math.PI) / 2; e.searchT = (e.searchT || 0) + dt; if (e.searchT > 2.2) { e.searchT = 0; e.orbit *= -1; } } // none: circle the player, turning back now and then
          }
          else if (dist > d.maxD) mv = DD.world.steer(e, ang, DD.player.x, DD.player.y);
          else { mv = ang + (e.orbit * Math.PI) / 2; sp *= 0.7; }
          if (e.losOk) { e.blindT = 0; e.peek = null; }
          const b = walk(e, mv, sp, dt);
          if (retreat) { if (cornered(e, b, dist, dt)) break; } else if (b) e.orbit *= -1;
          e.cd -= dt;
          if (e.cd <= 0 && dist < d.maxD + 3) {
            if (!e.losOk) e.cd = 0.15;
            else if (mayAttack(e)) { e.state = 'windup'; e.t = 0; e.dur = d.windup * tempo(); e.lock = ang; }
            else e.cd = DD.rr(0.3, 0.6);
          }
          break;
        }
        case 'windup':
          e.t += dt;
          if (e.t < e.dur * 0.7) e.lock = ang;
          e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: 14, w: 0.22, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            if (e.def.anim) { e.state = 'throw'; e.t = 0; e.fired = false; break; } // the throw clip lets go on its release frame
            shooterFire(e); e.state = 'recover'; e.t = 0;
          }
          break;
        case 'throw': // sheet 08 Clerk: wind back and hurl; onFrame('release') fires, then recover once the clip ends
          e.t += dt; e.face = e.lock;
          if (clipDone(e, 'throw') || e.t > 1) { if (!e.fired) shooterFire(e); e.state = 'recover'; e.t = 0; }
          break;
        case 'recover':
          e.t += dt;
          if (e.t >= d.recover) { e.state = 'move'; e.cd = d.cd * DD.rr(0.85, 1.15); }
          break;
        default: e.state = 'move';
      }
    },
  };

  function shooterFire(e) {
    const d = e.def.shooter, fwd = e.def.anim ? 0.55 : 0; // an animated throw lets go from the hand, in front of the body
    for (let i = 0; i < d.count; i++) {
      const a = e.lock + (i - (d.count - 1) / 2) * d.spread;
      DD.combat.fireProj({ x: e.x + Math.cos(e.lock) * fwd, y: e.y + Math.sin(e.lock) * fwd, ang: a, speed: d.speed, dmg: d.dmg, r: d.r || 0.2, life: 3, color: d.color || '#ff5a6e', look: d.look, drain: d.drain || 0,
        hideT: e.def.anim ? e.def.anim.clips.throw.ms / 1000 : 0 }); // the hitbox is live from frame 6, the art takes over on frame 7
    }
    DD.audio.play('shoot'); e.tele = null; e.fired = true;
  }
  AI.shooter.onFrame = (e, ev) => { if (ev === 'release' && e.state === 'throw' && !e.fired) shooterFire(e); };

  // the nearest free spot beside the shooter (1.2 to 4 tiles out, either side) with a clear line to the player
  function peekSpot(e, ang) {
    const P = DD.player, W = DD.world;
    for (const r of [1.2, 2.2, 3.2, 4.2]) for (const s of [e.orbit, -e.orbit]) {
      const a = ang + s * Math.PI / 2, x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r;
      if (!W.hitsObstacle(x, y, e.r + 0.05) && clearLine(e.x, e.y, x, y, e.r, 0) && clearLine(x, y, P.x, P.y, e.r, P.r)) { e.orbit = s; return { x, y }; }
    }
    return null;
  }

  // ───────────────────────── AUDITOR (IT Compliance) ─────────────────────────
  // keeps its distance; scans the player (telegraph ring follows, then locks), then stamps an ACCESS DENIED field that
  // slows the player for a few seconds and deals 1 if they are still inside when it lands
  AI.auditor = {
    init(e) { e.state = 'move'; e.cd = DD.rr(1.2, 2.4); e.orbit = DD.rand() < 0.5 ? -1 : 1; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 0.8); },
    update(e, dt) {
      const P = DD.player, d = e.def.auditor;
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      if (defensive(e, dt, ang, dist)) return;
      switch (e.state) {
        case 'move': {
          e.face = ang;
          let mv = ang + (e.orbit * Math.PI) / 2, sp = speedOf(e) * 0.7, retreat = false;
          if (dist < d.keepD - 1.5) { mv = ang + Math.PI; sp = speedOf(e); retreat = true; }
          else if (dist > d.keepD + 2.5) { mv = DD.world.steer(e, ang, DD.player.x, DD.player.y); sp = speedOf(e) * 0.9; }
          const b = walk(e, mv, sp, dt);
          if (retreat) { if (cornered(e, b, dist, dt)) break; } else if (b) e.orbit *= -1;
          e.cd -= dt;
          if (e.cd <= 0 && dist < d.range) {
            if (mayAttack(e)) { e.state = 'windup'; e.t = 0; e.dur = d.windup * tempo(); e.cx = P.x; e.cy = P.y; }
            else e.cd = DD.rr(0.3, 0.6);
          }
          break;
        }
        case 'windup':
          e.t += dt; e.face = Math.atan2(e.cy - e.y, e.cx - e.x);
          if (e.t < e.dur * 0.6) { e.cx += (P.x - e.cx) * Math.min(1, dt * 4); e.cy += (P.y - e.cy) * Math.min(1, dt * 4); } // tracks, then locks
          e.tele = { kind: 'circle', x: e.cx, y: e.cy, r: d.radius, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            e.tele = null; e.state = 'recover'; e.t = 0;
            DD.hazards.add({ type: 'audit', x: e.cx, y: e.cy, r: d.radius, t: 0, life: d.life, slow: d.slow, osha: !!d.osha });
            DD.fx.ring(e.cx, e.cy, 0.3, d.radius, d.osha ? '#ffd35a' : '#ff5a6e', 0.35, 4); DD.fx.float(e.cx, e.cy, d.label || 'ACCESS DENIED', d.osha ? '#ffd35a' : '#ff8a8a', 15); DD.audio.play('block');
            if (d.dashLock && hitCircle(e.cx, e.cy, d.radius * 0.8)) { DD.player.dashLockT = d.dashLock; DD.player.charges = 0; } // Clerk of Court: an injunction on your dash
            if (d.dmg > 0 && hitCircle(e.cx, e.cy, d.radius * 0.8)) DD.combat.hurtPlayer(d.dmg, e.cx, e.cy);
          }
          break;
        case 'recover':
          e.t += dt;
          if (e.t >= d.recover) { e.state = 'move'; e.cd = d.cd * DD.rr(0.85, 1.15); }
          break;
        default: e.state = 'move';
      }
    },
  };

  // ───────────────────────── SHELL COMPANY (Finance debuffer) ─────────────────────────
  // keeps its distance; opens the briefcase (telegraph ring) and two decoys of itself spring out, then it slips away.
  // The decoys are harmless 1-HP copies that crowd you and soak your swings until they time out (AI.decoy).
  AI.shell = {
    init(e) { e.state = 'move'; e.cd = DD.rr(1.4, 2.6); e.orbit = DD.rand() < 0.5 ? -1 : 1; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 1.0); },
    update(e, dt) {
      const P = DD.player, d = e.def.shell;
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      switch (e.state) {
        case 'move': {
          e.face = ang; e.cd -= dt;
          let mv = ang, sp = speedOf(e);
          if (dist < d.keepD - 1) { mv = ang + Math.PI; sp *= 1.1; } else if (dist > d.keepD + 1.5) mv = DD.world.steer(e, ang, DD.player.x, DD.player.y); else { mv = ang + (e.orbit * Math.PI) / 2; sp *= 0.6; }
          if (walk(e, mv, sp, dt)) e.orbit *= -1;
          if (e.cd <= 0 && dist < d.range && seesPlayer(e)) { e.state = 'cast'; e.t = 0; e.dur = d.windup * tempo(); }
          break;
        }
        case 'cast':
          e.t += dt; e.face = ang; e.tele = { kind: 'circle', x: e.x, y: e.y, r: 1.5, t: e.t, T: e.dur, soft: true };
          if (e.t >= e.dur) {
            e.tele = null; let n = 0;
            for (let i = 0; i < d.decoys; i++) {
              const a = ang + (i ? -1 : 1) * 1.1, x = e.x + Math.cos(a) * 1.3, y = e.y + Math.sin(a) * 1.3;
              if (DD.world.hitsObstacle(x, y, 0.35)) continue;
              const c = E.spawn('fin_decoy', x, y, { noEmerge: true }); c.life = d.decoyLife; c.face = e.face; n++;
              DD.fx.puff(x, y, '#e8dcc0', 6, 2, 0.4, 5);
            }
            DD.fx.paper(e.x, e.y, 8, 40); DD.audio.play('escalate'); DD.fx.float(e.x, e.y, n ? 'SHELL COMPANY' : 'OUT OF SHELLS', '#e8dcc0', 15);
            e.state = 'recover'; e.t = 0;
          }
          break;
        case 'recover':
          e.t += dt; e.face = ang; walk(e, ang + Math.PI, speedOf(e) * 1.4, dt);
          if (e.t >= d.recover) { e.state = 'move'; e.cd = d.cd * DD.rr(0.85, 1.15); }
          break;
        default: e.state = 'move';
      }
    },
  };
  // a decoy: walks toward you, never hurts, vanishes when its timer runs out or the real staff are all gone
  AI.decoy = {
    init(e) { e.state = 'chase'; e.life = 6; },
    reset(e) { e.state = 'chase'; },
    update(e, dt) {
      const P = DD.player, dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      e.life -= dt; let real = 0; for (const a of E.list) if (!a.dead && a.def.ai !== 'decoy' && a.spawnT <= 0) real++;
      if (e.life <= 0 || !real) { e.dead = true; DD.fx.puff(e.x, e.y, '#e8dcc0', 8, 2, 0.4, 5); DD.fx.paper(e.x, e.y, 4, 30); return; }
      e.face = ang; if (dist > 1.6) walk(e, ang, speedOf(e) * 0.8, dt);
    },
  };

  // ───────────────────────── BRUISER (Security Guard) ─────────────────────────
  AI.bruiser = {
    init(e) { e.state = 'chase'; e.cd = DD.rr(0.8, 1.6); e.waitT = 0; },
    reset(e) { e.state = 'chase'; e.cd = Math.max(e.cd, 0.6); },
    update(e, dt) {
      const P = DD.player, d = e.def.bruiser, C = CFG();
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      switch (e.state) {
        case 'chase': {
          e.face = ang; e.cd -= dt; e.waitT -= dt;
          if (dist < d.range && e.cd <= 0 && sameLevel(e) && onStation(e, dt)) {
            if (mayAttack(e)) {
              e.state = 'windup'; e.t = 0; e.dur = d.windup * tempo();
              e.cx = e.x + Math.cos(ang) * d.reach; e.cy = e.y + Math.sin(ang) * d.reach; e.face = ang;
              break;
            }
            e.cd = DD.rr(0.3, 0.6); e.waitT = 0.9;
          }
          const R = e.waitT > 0 ? d.range + C.waitR : d.range * 0.75;
          approach(e, dist, ang, R, speedOf(e), dt);
          break;
        }
        case 'windup':
          e.t += dt;
          e.tele = { kind: 'circle', x: e.cx, y: e.cy, r: d.radius, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            if (e.def.anim) { e.state = 'slam'; e.t = 0; e.smashed = false; break; } // the slam clip lands on its smash frame
            bruiserSmash(e); e.state = 'recover'; e.t = 0;
          }
          break;
        case 'slam': // sheet 08 Sysadmin: the keyboard comes down; onFrame('smash') lands it, then recover once the clip ends
          e.t += dt;
          e.tele = e.smashed ? null : { kind: 'circle', x: e.cx, y: e.cy, r: d.radius, t: e.dur, T: e.dur };
          if (clipDone(e, 'slam') || e.t > 0.6) { if (!e.smashed) bruiserSmash(e); e.state = 'recover'; e.t = 0; }
          break;
        case 'recover':
          e.t += dt;
          if (e.t >= d.recover) { e.state = 'chase'; e.cd = d.cd; }
          break;
        default: e.state = 'chase';
      }
    },
  };

  function bruiserSmash(e) {
    const d = e.def.bruiser; e.tele = null; e.smashed = true;
    DD.fx.addShake(9); DD.fx.addHitstop(0.05); DD.audio.play('slam');
    DD.fx.ring(e.cx, e.cy, 0.5, d.radius, '#ff8a3d', 0.35, 5); DD.fx.puff(e.cx, e.cy, '#c7a36a', 12, 5, 0.5, 8);
    DD.fx.flash(e.cx, e.cy, 70, '#ffd9a0', 6); DD.fx.decal('scorch', e.cx, e.cy, 1.5, '#ff7a2a'); DD.fx.spark(e.cx, e.cy, '#ffb347', 14, 8, 0.5, 8);
    if (e.def.anim) DD.fx.spark(e.cx, e.cy, d.sparks || '#e8e2cc', 12, 7, 0.55, 10); // flying keycaps / ledger pages
    if (hitCircle(e.cx, e.cy, d.radius)) DD.combat.hurtPlayer(d.dmg, e.cx, e.cy);
    if (d.scaldLife > 0) DD.hazards.add({ type: 'scald', x: e.cx, y: e.cy, r: 1.25, state: 'active', t: 0, arm: 0.55, life: d.scaldLife + 0.55, tick: 0.8, tickT: 0, dmg: 1 }); // arm: a half-second warning before it hurts
  }
  AI.bruiser.onFrame = (e, ev) => { if (ev === 'smash' && e.state === 'slam' && !e.smashed) bruiserSmash(e); };

  // ───────────────────────── BUFFER (HR Rep) ─────────────────────────
  // shields the colleagues nearest the player (the weakest first among equals); runs from the player toward the others
  AI.buffer = {
    init(e) { e.state = 'move'; e.cd = DD.rr(1.5, 3); e.tethers = []; e.orbit = DD.rand() < 0.5 ? -1 : 1; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 1); },
    update(e, dt) {
      const P = DD.player, d = e.def.buffer, C = CFG();
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
      e.tethers = e.tethers.filter((t) => !t.dead && t.shield > 0 && t.shieldSrc === e);
      if (defensive(e, dt, ang, dist)) return;
      switch (e.state) {
        case 'move': {
          e.face = ang;
          if (dist < C.flee.r && e.fleeCd <= 0) { e.state = 'flee'; e.t = 0; DD.fx.float(e.x, e.y - 0.5, 'NOPE', '#c9a2ff', 13); break; }
          let mv = ang + (e.orbit * Math.PI) / 2, sp = speedOf(e) * 0.6, retreat = false;
          if (dist < d.keepD - 1.5) { mv = ang + Math.PI; sp = speedOf(e); retreat = true; }
          else if (dist > d.keepD + 3) { mv = DD.world.steer(e, ang, DD.player.x, DD.player.y); sp = speedOf(e) * 0.8; }
          const b = walk(e, mv, sp, dt);
          if (retreat) { if (cornered(e, b, dist, dt)) break; } else if (b) e.orbit *= -1;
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
        default: e.state = 'move';
      }
    },
  };
  // who gets the shield: in range of the HR Rep, ranked by how close they are to the player, weakest first among equals
  function candidates(e, d) {
    const P = DD.player, out = [];
    for (const a of E.list) {
      if (a === e || a.dead || a.spawnT > 0 || a.busy || a.shield > 0 || a.def.ai === 'buffer') continue;
      if (Math.hypot(a.x - e.x, a.y - e.y) >= d.range) continue;
      out.push([Math.hypot(a.x - P.x, a.y - P.y) + 3 * (a.hp / a.maxHp), a]);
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
        for (const id of d.adds || ['talos', 'intern', 'intern']) { const p = DD.world.randomFreePoint(4, 2, P); E.spawn(id, p.x, p.y); } // reinforcements
        DD.ui.banner(d.banner ? d.banner[0] : 'SECURITY TO THE EXECUTIVE FLOOR', d.banner ? d.banner[1] : 'The VP called for backup', 1600);
      }
      e.callT = (e.callT === undefined ? 14 : e.callT) - dt; // radios for a guard now and then while few are around
      if (e.callT <= 0) { e.callT = e.enraged ? 11 : 15; if (E.aliveCount() < 4) { const p = DD.world.randomFreePoint(4, 2, P); E.spawn(DD.rand() < 0.35 ? 'talos' : 'intern', p.x, p.y); DD.fx.float(e.x, e.y, 'SECURITY!', '#ffd35a', 16); } }
      if (d.shieldAllies) { // HR Director: shields her colleagues now and then
        e.shT = (e.shT === undefined ? 3 : e.shT) - dt;
        if (e.shT <= 0) {
          e.shT = d.shieldAllies.cd; const near = E.list.filter((a) => a !== e && !a.dead && a.spawnT <= 0 && a.def.ai !== 'decoy' && !(a.shield > 0)).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y)).slice(0, d.shieldAllies.n);
          for (const a of near) { a.shield = Math.min(4, (a.shield || 0) + 2); DD.fx.ring(a.x, a.y, 0.3, 1.2, '#b89af0', 0.4, 4); }
          if (near.length) { DD.fx.float(e.x, e.y, 'WELLNESS CHECK', '#c8b0ff', 15); DD.audio.play('escalate'); }
        }
      }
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
            if (d.steam) DD.hazards.add({ type: 'scald', x: e.x + Math.cos(e.lock) * d.swingRange * 0.6, y: e.y + Math.sin(e.lock) * d.swingRange * 0.6, r: 1.0, state: 'active', t: 0, arm: 0.4, life: 2.4, tick: 0.8, tickT: 0, dmg: 1 }); // Facilities Director: steam where the wrench lands
            if (inCone(e, d.swingRange, d.swingArc, e.lock) && DD.combat.hurtPlayer(d.dmg, e.x, e.y) && d.gag) { P.gagT = Math.max(P.gagT || 0, d.gag); DD.fx.float(P.x, P.y - 0.9, 'GAVELED', '#c9a24a', 14); } // Judge: a hit silences your Q and E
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
        default: e.state = 'idle';
      }
    },
  };
})();
