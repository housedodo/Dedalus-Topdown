/* bosses.js — the four floor bosses + the boss encounter flow.
 *
 *   Floor 1  Linda Sterling, Reception      desk: file volleys, alarm adds, ducks for cover → vaults the counter: megaphone,
 *                                           paper cyclone, briefcase charge (sheet 07 frames, see AI.linda)
 *   Floor 2  Gary, Facilities Manager       floor-buffer rushes that leave slip puddles, wrench → buffer runs away, sign tosses
 *   Floor 3  Mrs. Kane, Director of HR      megaphone cone push, write-up adds, binder slam → MANDATORY TRAINING rings
 *   Floor 4  Mr. Sterling, VP of Hunting    briefcase charge (stuns on walls), slam → spin + charge/slam chains, security
 *   Floor 5  Ms. Tally, Chief Accountant     rolling ladders, tape pull, balance the books (shields) → AUDITED stamps
 *   Floor 6  Judge Harlan                    paper fans, cross-examination (gags Q/E), gavel → verdict circle, contempt
 *   Floor 7  Mr. Ottis, the Boiler           wrench, steam lines, boiler charge → pressure release + the third valve
 *   Floor 8  Mr. Daedalus, the CEO           3 phases: report/cease → server crash/steam → pulse/restructure/golden parachute
 *
 * Encounter: waves cleared → G.startBoss() (main.js) → intro card (ui.js) while the boss holds →
 * fight (boss bar) → phase 2 at def.boss.phase2 HP → defeat pose left on the floor, adds clock out → exit opens.
 * Each AI sets e.pose; render.js draws def.boss.frames[e.pose] (DD.uiArt) anchored on the floor, flipped to face.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const E = DD.enemies, AI = E.AI, h = E.h;
  const B = (DD.bosses = { buffers: [], rings: [], corpses: [] });

  B.reset = function () { B.buffers.length = 0; B.rings.length = 0; B.corpses.length = 0; if (DD.player) { DD.player.rootT = 0; DD.player.gagT = 0; } };
  const geo = (e) => { const P = DD.player, dx = P.x - e.x, dy = P.y - e.y; return { P, dist: Math.hypot(dx, dy), ang: Math.atan2(dy, dx) }; };
  const T = (e, s) => s * h.tempo() * (e.p2 ? 0.85 : 1);

  // intro hold + phase-2 switch shared by every boss. Returns true while the boss is still holding.
  function common(e, dt, onP2) {
    if (e.hold > 0) { e.hold -= dt; e.tele = null; return true; }
    const b = e.def.boss;
    if (!e.p2 && e.hp < e.maxHp * b.phase2) {
      e.p2 = true; e.tele = null;
      DD.fx.ring(e.x, e.y, 0.5, 5, '#ff4a3d', 0.5, 6); DD.fx.addShake(8); DD.fx.addHitstop(0.08);
      DD.fx.float(e.x, e.y, b.p2 + '!', '#ff4a3d', 20); DD.ui.banner(b.p2, b.p2sub, 1800); DD.audio.play('escalate');
      if (onP2) onP2(e);
    }
    return false;
  }
  function adds(e, ids, max) {
    if (E.aliveCount() >= (max || 6)) return 0;
    let n = 0; for (const id of ids) { const p = DD.world.randomFreePoint(3, 2, DD.player); E.spawn(id, p.x, p.y); n++; }
    return n;
  }
  function fan(e, ang, n, spread, speed, color, r) {
    for (let i = 0; i < n; i++) { const a = ang + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0); DD.combat.fireProj({ x: e.x + Math.cos(a) * 0.6, y: e.y + Math.sin(a) * 0.6, ang: a, speed, dmg: 1, color, r: r || 0.22, life: 2.2 }); }
    DD.audio.play('shoot');
  }
  function slamCircle(e, r, dmg, paper) {
    const P = DD.player;
    DD.fx.ring(e.x, e.y, 0.4, r, '#ffb347', 0.3, 5); DD.fx.puff(e.x, e.y, '#c9c2b0', 14, 5, 0.5, 9); DD.fx.addShake(6); DD.audio.play('slam');
    if (paper) DD.fx.paper(e.x, e.y, paper, 30);
    if (Math.hypot(P.x - e.x, P.y - e.y) < r + P.r * 0.5) DD.combat.hurtPlayer(dmg, e.x, e.y);
    DD.world.smashNear(e.x, e.y, r * 0.6, 2);
  }
  // a run of slam impacts along a line (Linda's turnstiles)
  function slamLine(e, ang, len, w, dmg) {
    const P = DD.player, c = Math.cos(ang), s = Math.sin(ang), dx = P.x - e.x, dy = P.y - e.y, along = dx * c + dy * s, across = -dx * s + dy * c;
    for (let u = 0.8; u < len; u += 1.1) { DD.fx.puff(e.x + c * u, e.y + s * u, '#9aa2aa', 3, 2, 0.4, 7); DD.fx.spark(e.x + c * u, e.y + s * u, '#e8e4d6', 2, 4, 0.3, 20); }
    DD.fx.addShake(6); DD.audio.play('slam');
    if (along > 0 && along < len && Math.abs(across) < w / 2 + P.r * 0.5) DD.combat.hurtPlayer(dmg, P.x - c, P.y - s);
  }

  // ───────────────────────── LINDA STERLING ─────────────────────────
  // Sheet 07 (src/bossart.js). e.anim names the frame render.js draws; e.atDesk says the frame carries the desk.
  //   PHASE 1, behind the reception desk (her own curved desk, inside the painted counter; the desk is solid):
  //     desk_idle ─cd→ alarm_reach (telegraph) → alarm_slam (SECURITY: interns) → alarm_recoil ─┐
  //               ─cd→ throw_windup (cone) → throw_release (file fan) → throw_midair (steps out: wide spread) ─┤→ desk_idle
  //               ─6 dmg in 1.6 s→ desk_duck (cover: hits do 30 %) → pops up straight into a throw ─────────────┘
  //   SWITCH at phase2 HP: desk_duck → vault over the counter (arc) → lands on the lobby floor (shock ring) with the
  //     rage portrait card → rage_stance. The desk stays where it was, empty, and stays solid.
  //   PHASE 2, on the floor: rage_stance (walks) ─cd→ megaphone_blast (cone, shove) | paper_cyclone (orbiting papers,
  //     then a burst) | charge_strike (briefcase dash; a wall stuns her: hit_stagger, vulnerable)
  //   Any stagger shows desk_duck at the desk / hit_stagger on the floor. Death: down_fall → defeat (B.onDeath).
  const LD = (e) => e.def.linda;
  function deskOf(e) { // her desk: solid footprint in front of the seat, drawn empty whenever she is not drawn sitting at it
    const W = DD.world, art = DD.bossArt && DD.bossArt.linda; if (!art) return null;
    const o = { kind: 'bossdesk', x: e.ax - 0.55, y: e.ay + 0.35, w: 1.55, h: 0.7, z: 46, brk: false, hp: 0, maxHp: 0, hitT: -9, v: 0, zb: 0, fixed: true, gate: false, open: false,
      boss: e, seatX: e.ax, seatY: e.ay, draw: (c, o) => { if (!(o.boss && !o.boss.dead && o.boss.atDesk)) DD.render.drawBossDesk(c, o); } };
    W.obstacles.push(o); return o;
  }
  function landingSpot(e) { // in front of the counter, toward the player, on free floor
    const W = DD.world, P = DD.player, a0 = Math.atan2(P.y - e.ay, P.x - e.ax);
    for (const dist of [3.4, 4.2, 5.0, 2.8, 6.0]) for (const da of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
      const x = e.ax + Math.cos(a0 + da) * dist, y = e.ay + Math.sin(a0 + da) * dist;
      if (x < 1 || y < 1 || x > W.w - 1 || y > W.h - 1 || W.hitsObstacle(x, y, e.r + 0.15)) continue;
      return { x, y };
    }
    return { x: P.x, y: P.y };
  }
  function lindaDeskState(e, st, dur, anim) { e.state = st; e.t = 0; e.dur = dur; e.anim = anim; }
  AI.linda = {
    init(e) {
      e.ax = e.x; e.ay = e.y; e.atDesk = true; e.anim = 'desk_idle'; e.pose = 'desk'; e.state = 'desk'; e.cd = 1.4; e.n = 0; e.coverK = 0;
      e.hurtLog = []; e.lastHp = e.hp; e.desk = deskOf(e);
    },
    reset(e) { // after a stagger
      e.coverK = 0; e.lift = 0;
      if (e.p2) { e.state = 'walk'; e.anim = 'rage_stance'; e.cd = Math.max(e.cd, 0.6); }
      else { e.x = e.ax; e.y = e.ay; e.kvx = e.kvy = 0; lindaDeskState(e, 'desk', 0, 'desk_idle'); e.cd = Math.max(e.cd, 0.6); }
    },
    update(e, dt) {
      const d = LD(e), W = DD.world, P = DD.player;
      // recent damage (for the duck)
      if (e.hp < e.lastHp) e.hurtLog.push({ t: e.clock, d: e.lastHp - e.hp }); e.lastHp = e.hp;
      while (e.hurtLog.length && e.clock - e.hurtLog[0].t > d.duckWindow) e.hurtLog.shift();
      if (common(e, dt, () => { // the switch: duck, then vault the counter
        e.coverK = 0; e.noStagger = true; e.atDesk = true; e.x = e.ax; e.y = e.ay; lindaDeskState(e, 'duckout', 0.35, 'desk_duck');
      })) { e.anim = 'desk_idle'; e.atDesk = true; return; }
      const { dist, ang } = geo(e);
      switch (e.state) {
        // ── phase 1 ──
        case 'desk': {
          e.x = e.ax; e.y = e.ay; e.kvx = e.kvy = 0; e.atDesk = true; e.anim = 'desk_idle'; e.face = ang; e.cd -= dt;
          const recent = e.hurtLog.reduce((a, h) => a + h.d, 0);
          if (recent >= d.duckAfter) { e.hurtLog.length = 0; lindaDeskState(e, 'duck', d.duck, 'desk_duck'); e.coverK = d.duckCut; DD.fx.float(e.x, e.y, 'TAKES COVER', '#cfd6dc', 14); break; }
          if (e.cd <= 0) {
            e.n++; e.lock = ang;
            if (e.n % d.alarmEvery === 0) lindaDeskState(e, 'reach', T(e, d.alarmReach), 'alarm_reach');
            else lindaDeskState(e, 'windup', T(e, d.throwWind), 'throw_windup');
          }
          break;
        }
        case 'reach': // 02: arm up toward the dome, the alert telegraphs on the floor
          e.t += dt; e.tele = { kind: 'circle', x: e.x, y: e.y, r: 2.2, t: e.t, T: e.dur, soft: true };
          if (e.t >= e.dur) {
            e.tele = null; lindaDeskState(e, 'slam', d.alarmSlam, 'alarm_slam');
            DD.audio.play('alarm'); DD.fx.addShake(5); DD.fx.ring(e.x, e.y, 0.3, 3.2, '#ff4a3d', 0.45, 5); DD.fx.flash(e.x + 0.6, e.y - 0.6, 46, '#ff5a46', 50);
            DD.fx.float(e.x, e.y, 'SECURITY TO RECEPTION!', '#ff6a5a', 16); adds(e, d.adds, d.maxAdds);
          }
          break;
        case 'slam': // 03: the burst around the dome
          e.t += dt; if (e.t >= e.dur) lindaDeskState(e, 'recoil', d.alarmRecoil, 'alarm_recoil');
          break;
        case 'recoil': // 04
          e.t += dt; if (e.t >= e.dur) { lindaDeskState(e, 'desk', 0, 'desk_idle'); e.cd = T(e, d.idle); }
          break;
        case 'windup': // 05: clipboard up, the cone shows where the files go
          e.t += dt; if (e.t < e.dur * 0.7) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'cone', x: e.x, y: e.y, ang: e.lock, range: 6, arc: d.spread, t: e.t, T: e.dur };
          if (e.t >= e.dur) { e.tele = null; fan(e, e.lock, d.files, d.spread, d.speed, '#f2efe6', 0.24); lindaDeskState(e, 'release', d.throwRelease, 'throw_release'); }
          break;
        case 'release': // 06
          e.t += dt; if (e.t >= e.dur) { // 07: she steps out beside the desk and throws everything she has left
            lindaDeskState(e, 'midair', d.throwMid, 'throw_midair'); e.atDesk = false;
            const sa = -Math.PI / 4; e.x = e.ax + Math.cos(sa) * d.step; e.y = e.ay + Math.sin(sa) * d.step; // a step to screen-right, still inside the counter
            e.lock = Math.atan2(P.y - e.y, P.x - e.x); e.face = e.lock;
            fan(e, e.lock, d.filesMid, d.spreadMid, d.speed * 0.85, '#d9a65a', 0.26); DD.fx.paper(e.x, e.y, 10, 50); DD.audio.play('heavy');
          }
          break;
        case 'midair':
          e.t += dt; if (e.t >= e.dur) { e.x = e.ax; e.y = e.ay; e.atDesk = true; lindaDeskState(e, 'desk', 0, 'desk_idle'); e.cd = T(e, d.idle); }
          break;
        case 'duck': // 08: behind the desk, hits barely land; pops straight up into a throw
          e.t += dt; e.x = e.ax; e.y = e.ay;
          if (e.t >= e.dur) { e.coverK = 0; e.lock = ang; lindaDeskState(e, 'windup', T(e, d.throwWind) * 0.7, 'throw_windup'); }
          break;
        // ── the switch ──
        case 'duckout':
          e.t += dt; if (e.t >= e.dur) {
            const L = landingSpot(e); e.vx0 = e.x; e.vy0 = e.y; e.vx1 = L.x; e.vy1 = L.y;
            lindaDeskState(e, 'vault', d.vault, 'throw_midair'); e.atDesk = false; e.air = true; DD.audio.play('heavy'); DD.fx.paper(e.x, e.y, 14, 60);
          }
          break;
        case 'vault': { // over the counter in an arc; she is untouchable in the air
          e.t += dt; const k = Math.min(1, e.t / e.dur);
          e.x = e.vx0 + (e.vx1 - e.vx0) * k; e.y = e.vy0 + (e.vy1 - e.vy0) * k; e.lift = Math.sin(k * Math.PI) * 46; e.face = Math.atan2(e.vy1 - e.vy0, e.vx1 - e.vx0);
          e.tele = { kind: 'circle', x: e.vx1, y: e.vy1, r: d.landR, t: e.t, T: e.dur };
          if (k >= 1) {
            e.lift = 0; e.air = false; e.tele = null; lindaDeskState(e, 'land', d.land, 'rage_stance');
            DD.fx.ring(e.x, e.y, 0.4, d.landR + 0.6, '#ff4a3d', 0.45, 6); DD.fx.puff(e.x, e.y, '#c9c2b0', 14, 5, 0.5, 9); DD.fx.paper(e.x, e.y, 18, 30); DD.fx.addShake(9); DD.audio.play('slam');
            if (Math.hypot(P.x - e.x, P.y - e.y) < d.landR + P.r * 0.5) { DD.combat.hurtPlayer(d.dmg, e.x, e.y); W.move(P, Math.cos(ang) * d.push, Math.sin(ang) * d.push); }
            if (DD.ui.bossRage) DD.ui.bossRage(e.def, DD.game.floorN);
          }
          break;
        }
        case 'land': // 09: the rage stance, a beat to read the change
          e.t += dt; e.face = ang; if (e.t >= e.dur) { e.noStagger = false; e.state = 'walk'; e.anim = 'rage_stance'; e.cd = d.cd * 0.6; }
          break;
        // ── phase 2 ──
        case 'walk':
          e.anim = 'rage_stance'; e.face = ang; e.cd -= dt; h.chase(e, ang, h.speedOf(e), dt);
          if (e.cd <= 0) {
            e.n++; e.t = 0; e.lock = ang; const r = DD.rand();
            if (dist < d.megaRange - 0.6 && r < 0.4) { e.state = 'mega'; e.dur = T(e, d.megaWind); e.anim = 'rage_stance'; }
            else if (dist < 3.2 && r < 0.75) { e.state = 'cycwind'; e.dur = T(e, d.cycWind); e.anim = 'paper_cyclone'; }
            else { e.state = 'cwind'; e.dur = T(e, d.chargeWind); e.anim = 'charge_strike'; }
          }
          break;
        case 'mega': // 10: aims, then the blast: a cone that hurts and shoves
          e.t += dt; if (e.t < e.dur * 0.6) e.lock = ang; e.face = e.lock;
          e.anim = e.t < e.dur * 0.5 ? 'rage_stance' : 'megaphone_blast';
          e.tele = { kind: 'cone', x: e.x, y: e.y, ang: e.lock, range: d.megaRange, arc: d.megaArc, t: e.t, T: e.dur, theme: 'sonic' };
          if (e.t >= e.dur) {
            e.tele = null; e.state = 'megashow'; e.t = 0; e.anim = 'megaphone_blast'; DD.audio.play('escalate'); DD.fx.addShake(6);
            for (let i = 1; i <= 3; i++) DD.fx.ring(e.x + Math.cos(e.lock) * i * 1.2, e.y + Math.sin(e.lock) * i * 1.2, 0.2, 0.6 + i * 0.4, '#c79bff', 0.3 + i * 0.05, 3);
            DD.fx.float(e.x, e.y, 'OVERTIME IS MANDATORY!', '#d9b8ff', 15);
            if (h.inCone(e, d.megaRange, d.megaArc, e.lock) && DD.combat.hurtPlayer(d.dmg, e.x, e.y)) W.move(P, Math.cos(e.lock) * d.push, Math.sin(e.lock) * d.push);
          }
          break;
        case 'megashow':
          e.t += dt; if (e.t >= d.megaShow) { e.state = 'walk'; e.cd = d.cd; }
          break;
        case 'cycwind': // 11: arms out, the papers start to turn
          e.t += dt; e.face = ang; e.tele = { kind: 'circle', x: e.x, y: e.y, r: d.cycR, t: e.t, T: e.dur };
          if (e.t >= e.dur) { e.tele = null; e.state = 'cyclone'; e.t = 0; e.tick = 0; DD.audio.play('charge'); }
          break;
        case 'cyclone': // the vortex: drifts at you, anything inside it gets papercuts; ends in a burst
          e.t += dt; e.tick -= dt; e.face = ang; e.anim = 'paper_cyclone'; h.chase(e, ang, d.cycSpeed, dt);
          if (Math.floor(e.t * 8) !== Math.floor((e.t - dt) * 8)) DD.fx.paper(e.x, e.y, 2, 40);
          if (e.tick <= 0 && Math.hypot(P.x - e.x, P.y - e.y) < d.cycR + P.r * 0.4) { e.tick = d.cycTick; DD.combat.hurtPlayer(d.dmg, e.x, e.y); }
          if (e.t >= d.cycTime) {
            for (let i = 0; i < d.cycBurst; i++) { const a = (i / d.cycBurst) * Math.PI * 2 + e.clock; DD.combat.fireProj({ x: e.x + Math.cos(a) * 0.8, y: e.y + Math.sin(a) * 0.8, ang: a, speed: 6.5, dmg: 1, color: '#f2efe6', r: 0.22, life: 1.6, look: 'paper' }); }
            DD.audio.play('shoot'); DD.fx.addShake(4); e.state = 'walk'; e.cd = d.cd;
          }
          break;
        case 'cwind': // 12: briefcase up, the lane she will take
          e.t += dt; if (e.t < e.dur * 0.65) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: d.chargeSpeed * d.chargeTime, w: 1.3, t: e.t, T: e.dur };
          if (e.t >= e.dur) { e.tele = null; e.state = 'charge'; e.t = 0; e.hit = false; DD.audio.play('charge'); }
          break;
        case 'charge': {
          e.t += dt; e.anim = 'charge_strike';
          let blocked = h.walk(e, e.lock, d.chargeSpeed, dt);
          if (blocked && W.smashNear(e.x + Math.cos(e.lock) * 0.5, e.y + Math.sin(e.lock) * 0.5, e.r + 0.3, 99)) blocked = false;
          if (Math.floor(e.t * 20) !== Math.floor((e.t - dt) * 20)) DD.fx.puff(e.x, e.y, '#c9c2b0', 2, 2, 0.3, 6);
          if (!e.hit && h.hitCircle(e.x, e.y, e.r)) { e.hit = true; DD.combat.hurtPlayer(d.chargeDmg, e.x, e.y); }
          if (blocked && e.t > 0.08) { e.state = 'stun'; e.t = 0; e.vuln = true; e.anim = 'hit_stagger'; DD.fx.addShake(10); DD.audio.play('slam'); DD.fx.paper(e.x, e.y, 12, 50); DD.fx.float(e.x, e.y, 'STUNNED', '#ffd35a', 18); }
          else if (e.t > d.chargeTime) { e.state = 'walk'; e.cd = d.cd * 0.8; }
          break;
        }
        case 'stun': // 13: ran into something; takes 1.5x damage
          e.t += dt; e.anim = 'hit_stagger'; if (e.t >= d.stun) { e.vuln = false; e.state = 'walk'; e.cd = 0.5; }
          break;
      }
    },
  };

  // ───────────────────────── GARY ─────────────────────────
  AI.gary = {
    init(e) { e.state = 'move'; e.cd = 1.4; e.pose = 'ride'; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 0.5); e.vuln = false; },
    update(e, dt) {
      const d = e.def.gary, W = DD.world;
      if (common(e, dt, () => { // the buffer gets away from him and keeps going on its own
        B.buffers.push({ x: e.x, y: e.y, r: d.buffer.r, vx: Math.cos(e.face) * d.buffer.speed, vy: Math.sin(e.face) * d.buffer.speed, t: 0, puddleT: 0, hitT: 0, owner: e, dmg: d.buffer.dmg });
        e.state = 'move'; e.cd = 1.0;
      })) { e.pose = 'ride'; return; }
      const { P, dist, ang } = geo(e), foot = e.p2;
      switch (e.state) {
        case 'move':
          e.pose = foot ? 'foot' : 'ride'; e.face = ang; e.cd -= dt; h.chase(e, ang, h.speedOf(e) * (foot ? 1.25 : 1), dt);
          if (e.cd <= 0) {
            e.t = 0; e.lock = ang;
            if (dist < d.wrenchRange + 0.6 && DD.rand() < 0.7) { e.state = 'wrench'; e.dur = T(e, d.wrenchWind); }
            else if (foot) { e.state = 'sign'; e.dur = T(e, 0.6); }
            else { e.state = 'rwind'; e.dur = T(e, d.rushWind); }
          }
          break;
        case 'rwind':
          e.pose = 'rush'; e.t += dt; if (e.t < e.dur * 0.6) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: d.rushSpeed * d.rushTime, w: d.rushW, t: e.t, T: e.dur };
          if (e.t >= e.dur) { e.tele = null; e.state = 'rush'; e.t = 0; e.hit = false; e.puddleT = 0; DD.audio.play('charge'); }
          break;
        case 'rush': {
          e.pose = 'rush'; e.t += dt; e.puddleT -= dt;
          let blocked = h.walk(e, e.lock, d.rushSpeed, dt);
          if (blocked && W.smashNear(e.x + Math.cos(e.lock) * 0.5, e.y + Math.sin(e.lock) * 0.5, e.r + 0.3, 99)) blocked = false;
          if (DD.props) DD.props.dashHits({ x: e.x, y: e.y, r: e.r, dashDir: e.lock }, new Set());
          if (e.puddleT <= 0) { e.puddleT = d.puddleEvery; DD.hazards.add({ type: 'wet', x: e.x, y: e.y, r: 0.85, t: 0, life: d.puddleLife, nocone: true, state: 'active' }); }
          if (!e.hit && h.hitCircle(e.x, e.y, e.r)) { e.hit = true; DD.combat.hurtPlayer(d.rushDmg, e.x, e.y); }
          if (blocked && e.t > 0.1) { e.state = 'stun'; e.t = 0; e.vuln = true; DD.fx.addShake(10); DD.audio.play('slam'); DD.fx.float(e.x, e.y, 'STUNNED', '#ffd35a', 18); }
          else if (e.t > d.rushTime) { e.state = 'move'; e.cd = 1.0; }
          break;
        }
        case 'stun':
          e.pose = 'stun'; e.t += dt; if (e.t >= d.stun) { e.vuln = false; e.state = 'move'; e.cd = 0.6; }
          break;
        case 'wrench':
          e.pose = 'wrench'; e.t += dt; if (e.t < e.dur * 0.6) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'cone', x: e.x, y: e.y, ang: e.lock, range: d.wrenchRange, arc: d.wrenchArc, t: e.t, T: e.dur };
          if (e.t >= e.dur) { e.tele = null; DD.audio.play('heavy'); DD.fx.addShake(4); if (h.inCone(e, d.wrenchRange, d.wrenchArc, e.lock)) DD.combat.hurtPlayer(d.dmg, e.x, e.y); e.state = 'move'; e.cd = foot ? 0.8 : 1.3; }
          break;
        case 'sign': // tosses a WET FLOOR sign: slow, heavy, leaves a puddle where it lands
          e.pose = 'wrench'; e.t += dt; e.face = ang; e.tele = { kind: 'line', x: e.x, y: e.y, ang, len: 6, w: 0.8, t: e.t, T: e.dur };
          if (e.t >= e.dur) { e.tele = null; DD.combat.fireProj({ x: e.x, y: e.y, ang, speed: 7.5, dmg: 1, color: '#ffd23a', r: 0.36, life: 1.4, sign: true }); e.state = 'move'; e.cd = d.signCd * 0.5; }
          break;
      }
      void P;
    },
  };

  // ───────────────────────── MRS. KANE ─────────────────────────
  AI.kane = {
    init(e) { e.state = 'move'; e.cd = 1.5; e.ringT = 3; e.pose = 'idle'; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 0.6); },
    update(e, dt) {
      const d = e.def.kane;
      if (common(e, dt, () => { e.ringT = 0.5; })) { e.pose = 'idle'; return; }
      const { P, dist, ang } = geo(e);
      if (e.p2) e.ringT -= dt;
      switch (e.state) {
        case 'move': {
          e.pose = 'idle'; e.face = ang; e.cd -= dt;
          const want = dist < d.keepD - 1.5 ? ang + Math.PI : dist > d.keepD + 2 ? ang : ang + Math.PI / 2 * (Math.sin(e.clock * 0.7) > 0 ? 1 : -1);
          h.chase(e, want, h.speedOf(e), dt);
          if (e.cd <= 0) {
            e.t = 0; e.lock = ang;
            if (dist < 3) { e.state = 'binder'; e.dur = T(e, d.binderWind); }
            else if (e.p2 && e.ringT <= 0) { e.state = 'double'; e.dur = T(e, 0.9); }
            else if (DD.rand() < 0.6) { e.state = 'mega'; e.dur = T(e, d.megaWind); }
            else { e.state = 'point'; e.dur = T(e, d.pointWind); }
          }
          break;
        }
        case 'mega': // megaphone: a cone that hurts and shoves you across the room
          e.pose = 'mega'; e.t += dt; if (e.t < e.dur * 0.6) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'cone', x: e.x, y: e.y, ang: e.lock, range: d.megaRange, arc: d.megaArc, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            e.tele = null; DD.audio.play('escalate');
            for (let i = 1; i <= 3; i++) DD.fx.ring(e.x + Math.cos(e.lock) * i * 1.6, e.y + Math.sin(e.lock) * i * 1.6, 0.2, 0.9 + i * 0.4, '#c9a2ff', 0.35, 3);
            if (h.inCone(e, d.megaRange, d.megaArc, e.lock) && DD.combat.hurtPlayer(d.dmg, e.x, e.y)) DD.world.move(P, Math.cos(e.lock) * d.push, Math.sin(e.lock) * d.push);
            e.state = 'move'; e.cd = 1.4;
          }
          break;
        case 'point': // write-up: calls HR over, or throws the paperwork herself when the room is full
          e.pose = 'point'; e.t += dt; e.face = ang;
          if (e.t >= e.dur) { if (!adds(e, d.adds, d.maxAdds)) fan(e, ang, 3, 0.5, 8.5, '#c9a2ff', 0.24); else DD.fx.float(e.x, e.y, 'WRITE-UP!', '#c9a2ff', 16); e.state = 'move'; e.cd = 1.6; }
          break;
        case 'binder':
          e.pose = 'binder'; e.t += dt; e.tele = { kind: 'circle', x: e.x, y: e.y, r: d.binderR, t: e.t, T: e.dur };
          if (e.t >= e.dur) { e.tele = null; slamCircle(e, d.binderR, d.dmg, 10); e.state = 'move'; e.cd = 1.2; }
          break;
        case 'double': // MANDATORY TRAINING: an expanding sound ring; dash through it
          e.pose = 'double'; e.t += dt; e.tele = { kind: 'circle', x: e.x, y: e.y, r: 2.2, t: e.t, T: e.dur, soft: true };
          if (e.t >= e.dur) { e.tele = null; B.rings.push({ x: e.x, y: e.y, r: 0.4, speed: d.ringSpeed, w: d.ringW, max: d.ringR, hit: false }); DD.audio.play('escalate'); DD.fx.addShake(4); e.ringT = d.ringEvery; e.state = 'move'; e.cd = 1.0; }
          break;
      }
    },
  };

  // ───────────────────────── MR. STERLING ─────────────────────────
  AI.sterling = {
    init(e) { e.state = 'idle'; e.cd = 1.2; e.pose = 'idle'; },
    reset(e) { e.state = 'idle'; e.cd = Math.max(e.cd, 0.6); e.vuln = false; },
    update(e, dt) {
      const d = e.def.sterling;
      if (common(e, dt, () => { adds(e, ['talos', 'intern', 'intern']); e.callT = 12; })) { e.pose = 'idle'; return; }
      const { dist, ang } = geo(e);
      if (e.p2) { e.callT -= dt; if (e.callT <= 0) { e.callT = 12; if (adds(e, [DD.rand() < 0.4 ? 'talos' : 'intern'], 5)) DD.fx.float(e.x, e.y, 'SECURITY!', '#ffd35a', 16); } }
      switch (e.state) {
        case 'idle':
          e.pose = 'idle'; e.face = ang; e.cd -= dt; h.chase(e, ang, h.speedOf(e) * (e.p2 ? 1.2 : 1), dt);
          if (e.cd <= 0) {
            e.t = 0; e.lock = ang;
            if (dist < 3.2 && DD.rand() < 0.55) { e.state = 'slam'; e.dur = T(e, d.slamWind); }
            else if (e.p2 && DD.rand() < 0.4) { e.state = 'spin'; e.dur = d.spinTime; e.tickT = 0; }
            else { e.state = 'cwind'; e.dur = T(e, d.chargeWind); }
          }
          break;
        case 'cwind':
          e.pose = 'cwind'; e.t += dt; if (e.t < e.dur * 0.6) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: 26, w: 1.9, t: e.t, T: e.dur };
          if (e.t >= e.dur) { e.tele = null; e.state = 'charge'; e.t = 0; e.hit = false; DD.audio.play('charge'); }
          break;
        case 'charge': {
          e.pose = 'charge'; e.t += dt;
          let blocked = h.walk(e, e.lock, d.chargeSpeed, dt);
          if (blocked && DD.world.smashNear(e.x + Math.cos(e.lock) * 0.4, e.y + Math.sin(e.lock) * 0.4, e.r + 0.35, 99)) blocked = false;
          if (DD.props) DD.props.dashHits({ x: e.x, y: e.y, r: e.r, dashDir: e.lock }, new Set());
          if (DD.rand() < 0.5) DD.fx.puff(e.x, e.y, '#8a7a6a', 1, 1.5, 0.3, 6);
          if (!e.hit && h.hitCircle(e.x, e.y, e.r)) { e.hit = true; DD.combat.hurtPlayer(d.chargeDmg, e.x, e.y); }
          if (blocked && e.t > 0.1) { e.state = 'stun'; e.t = 0; e.vuln = true; DD.fx.addShake(12); DD.fx.addHitstop(0.06); DD.audio.play('slam'); DD.fx.float(e.x, e.y, 'STUNNED', '#ffd35a', 18); }
          else if (e.t > 1.3) { if (e.p2) { e.state = 'slam'; e.t = 0; e.dur = T(e, d.slamWind) * 0.8; } else { e.state = 'idle'; e.cd = d.cd; } }
          break;
        }
        case 'stun':
          e.pose = 'stun'; e.t += dt; if (e.t >= d.stun) { e.vuln = false; e.state = 'idle'; e.cd = 0.5; }
          break;
        case 'slam':
          e.pose = 'slam'; e.t += dt; e.tele = { kind: 'circle', x: e.x, y: e.y, r: d.slamR, t: e.t, T: e.dur };
          if (e.t >= e.dur) { e.tele = null; slamCircle(e, d.slamR, d.dmg, 16); if (e.p2) fan(e, ang, 6, Math.PI * 2 * 5 / 6, 7, '#f4f0e4', 0.2); e.state = 'idle'; e.cd = d.cd; }
          break;
        case 'spin': // briefcase whirlwind: chases you, hurts on a tick
          e.pose = 'spin'; e.t += dt; e.tickT -= dt; e.face = ang;
          h.chase(e, ang, d.spinSpeed, dt); e.tele = { kind: 'circle', x: e.x, y: e.y, r: d.spinR, t: 0.5, T: 1, soft: true };
          if (DD.rand() < dt * 10) DD.fx.paper(e.x, e.y, 1, 30);
          if (e.tickT <= 0 && h.hitCircle(e.x, e.y, d.spinR - DD.player.r)) { e.tickT = 0.6; DD.combat.hurtPlayer(d.dmg, e.x, e.y); }
          if (e.t >= e.dur) { e.tele = null; e.state = 'idle'; e.cd = d.cd; }
          break;
      }
    },
  };

  // ───────────────────────── FLOORS 5-8 (docs/GEMINI_BOSS_PROMPTS.md) ─────────────────────────
  // Placeholder frames: each boss borrows the pose keys of an existing boss until its own sheet is cut (def.boss.frames).
  const pointAt = (e, ang, u) => ({ x: e.x + Math.cos(ang) * u, y: e.y + Math.sin(ang) * u });
  // a steam jet along a line: a string of scald circles that arm after the telegraph
  function steamLine(x, y, ang, len, arm, life) {
    for (let u = 1.0; u <= len; u += 1.1) { const p = { x: x + Math.cos(ang) * u, y: y + Math.sin(ang) * u }; if (DD.world.hitsObstacle(p.x, p.y, 0.2)) break; DD.hazards.add({ type: 'scald', x: p.x, y: p.y, r: 0.8, state: 'active', t: 0, arm, life: life + arm, tick: 0.5, tickT: 0, dmg: 1 }); }
  }
  const shove = (e, ang, d) => DD.world.move(DD.player, Math.cos(ang) * d, Math.sin(ang) * d);
  const noStep = (e) => { e.tele = null; };

  // ── MS. TALLY, Chief Accountant (floor 5) ──
  //   move ─cd→ ladder (rolls 1-2 big ladders) | tape (cone, pulls you in) | stamp (p2: 3 AUDITED circles) | every 4th: balance
  //   balance: shields every other enemy, then she is EXPOSED (vuln, takes +50%) for d.exposed s
  AI.tally = {
    init(e) { e.state = 'move'; e.cd = 1.4; e.n = 0; e.pose = 'idle'; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 0.6); e.vuln = false; },
    update(e, dt) {
      const d = e.def.tally;
      if (common(e, dt, () => { e.n = 0; })) { e.pose = 'idle'; return; }
      const { P, dist, ang } = geo(e);
      switch (e.state) {
        case 'move': {
          e.pose = 'idle'; e.face = ang; e.cd -= dt;
          const want = dist < d.keepD - 1.5 ? ang + Math.PI : dist > d.keepD + 2 ? ang : ang + Math.PI / 2 * (Math.sin(e.clock * 0.6) > 0 ? 1 : -1);
          h.chase(e, want, h.speedOf(e) * (e.p2 ? 1.25 : 1), dt);
          if (e.cd <= 0) {
            e.t = 0; e.lock = ang; e.n++;
            if (e.n % 4 === 0 && E.aliveCount() > 1) { e.state = 'balance'; e.dur = T(e, d.balWind); }
            else if (dist < d.tapeRange - 0.5 && DD.rand() < 0.55) { e.state = 'tape'; e.dur = T(e, d.tapeWind); }
            else if (e.p2 && DD.rand() < 0.5) { e.state = 'stamp'; e.dur = T(e, d.stampWind); }
            else { e.state = 'ladder'; e.dur = T(e, d.ladderWind); }
          }
          break;
        }
        case 'ladder': // a library ladder rolled down the room: a wide fast projectile
          e.pose = 'ladder'; e.t += dt; if (e.t < e.dur * 0.6) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: d.ladderSpeed * d.ladderLife, w: d.ladderW, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            noStep(e); DD.audio.play('charge');
            for (const da of e.p2 ? [-0.3, 0.3] : [0]) { const a = e.lock + da, p = pointAt(e, a, 0.8); DD.combat.fireProj({ x: p.x, y: p.y, ang: a, speed: d.ladderSpeed, dmg: d.ladderDmg, color: '#c9a24a', r: d.ladderW / 2, life: d.ladderLife, pierce: 99 }); }
            e.state = 'move'; e.cd = 1.5;
          }
          break;
        case 'tape': // adding-machine tape: a cone that drags you in
          e.pose = 'tape'; e.t += dt; if (e.t < e.dur * 0.6) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'cone', x: e.x, y: e.y, ang: e.lock, range: d.tapeRange, arc: d.tapeArc, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            noStep(e); DD.audio.play('heavy'); DD.fx.paper(e.x, e.y, 10, 40);
            if (h.inCone(e, d.tapeRange, d.tapeArc, e.lock) && DD.combat.hurtPlayer(d.dmg, e.x, e.y)) shove(e, e.lock + Math.PI, Math.min(d.pull, Math.max(0, dist - e.r - 0.6)));
            e.state = 'move'; e.cd = 1.2;
          }
          break;
        case 'balance': // BALANCE THE BOOKS: every other enemy is shielded; she is exposed afterwards
          e.pose = 'balance'; e.t += dt; e.face = ang; e.tele = { kind: 'circle', x: e.x, y: e.y, r: 3, t: e.t, T: e.dur, soft: true };
          if (e.t >= e.dur) {
            noStep(e); let n = 0;
            for (const a of E.list) if (!a.dead && a !== e && a.spawnT <= 0) { a.shield = Math.min(4, (a.shield || 0) + d.shield); n++; DD.fx.ring(a.x, a.y, 0.3, 1.2, '#6adf9a', 0.4, 3); }
            DD.fx.ring(e.x, e.y, 0.4, 4, '#6adf9a', 0.5, 5); DD.fx.addShake(5); DD.audio.play('escalate'); DD.fx.float(e.x, e.y, n ? 'BOOKS BALANCED' : 'NOTHING TO AUDIT', '#6adf9a', 16);
            e.state = 'exposed'; e.t = 0; e.vuln = true;
          }
          break;
        case 'exposed':
          e.pose = 'exposed'; e.t += dt; e.face = ang; if (e.t >= d.exposed) { e.vuln = false; e.state = 'move'; e.cd = 0.8; }
          break;
        case 'stamp': // AUDITED: stamps drop where you were standing
          e.pose = 'stamp'; e.t += dt; e.face = ang; e.tele = { kind: 'circle', x: e.x, y: e.y, r: 2, t: e.t, T: e.dur, soft: true };
          if (e.t >= e.dur) { noStep(e); e.state = 'stampfire'; e.t = 0; e.left = d.stampN; }
          break;
        case 'stampfire':
          e.pose = 'stampfire'; e.t -= dt;
          if (e.t <= 0) { e.t = d.stampGap; e.left--; DD.hazards.add({ type: 'tile', x: P.x, y: P.y, r: d.stampR, state: 'tele', tele: 0.8, t: 0, dmg: d.dmg }); DD.audio.play('shoot'); }
          if (e.left <= 0) { e.state = 'move'; e.cd = 1.8; }
          break;
      }
    },
  };

  // ── JUDGE HARLAN (floor 6) ──
  //   move ─cd→ statement (paper fan) | cross (finger beam: gags your Q/E for 8 s) | gavel (shock circle + shove)
  //   p2: verdict (4.5-tile circle, 3 damage, wide telegraph) and contempt (summons + 7-paper fan)
  AI.harlan = {
    init(e) { e.state = 'move'; e.cd = 1.6; e.n = 0; e.pose = 'idle'; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 0.6); },
    update(e, dt) {
      const d = e.def.harlan;
      if (common(e, dt, () => { e.n = 0; e.cd = 0.8; })) { e.pose = 'idle'; return; }
      const { P, dist, ang } = geo(e);
      switch (e.state) {
        case 'move': {
          e.pose = 'idle'; e.face = ang; e.cd -= dt;
          const want = dist < d.keepD - 1.5 ? ang + Math.PI : dist > d.keepD + 2 ? ang : ang + Math.PI / 2 * (Math.sin(e.clock * 0.5) > 0 ? 1 : -1);
          h.chase(e, want, h.speedOf(e), dt);
          if (e.cd <= 0) {
            e.t = 0; e.lock = ang; e.n++;
            if (dist < 3.2) { e.state = 'gavel'; e.dur = T(e, d.gavelWind); }
            else if (e.p2 && e.n % 3 === 0) { e.state = 'verdict'; e.dur = T(e, d.verdictWind); e.vx = P.x; e.vy = P.y; }
            else if (e.p2 && e.n % 4 === 1) { e.state = 'contempt'; e.dur = T(e, 0.9); }
            else if (!(P.gagT > 0) && e.n % 3 === 1) { e.state = 'cross'; e.dur = T(e, d.crossWind); }
            else { e.state = 'statement'; e.dur = T(e, d.stmtWind); }
          }
          break;
        }
        case 'statement':
          e.pose = 'statement'; e.t += dt; if (e.t < e.dur * 0.6) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'cone', x: e.x, y: e.y, ang: e.lock, range: 7, arc: d.stmtSpread, t: e.t, T: e.dur, soft: true };
          if (e.t >= e.dur) { noStep(e); fan(e, e.lock, e.p2 ? d.stmtN + 2 : d.stmtN, d.stmtSpread, d.stmtSpeed, '#e8e0d0', 0.24); DD.fx.paper(e.x, e.y, 8, 40); e.state = 'move'; e.cd = 1.6; }
          break;
        case 'cross': // CROSS-EXAMINATION: a beam; if it finds you, your utilities are gagged
          e.pose = 'cross'; e.t += dt; if (e.t < e.dur * 0.7) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: 12, w: 1.0, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            noStep(e); const c = Math.cos(e.lock), s = Math.sin(e.lock), dx = P.x - e.x, dy = P.y - e.y, along = dx * c + dy * s, across = -dx * s + dy * c;
            DD.audio.play('escalate'); for (let u = 1; u < 12; u += 1.4) DD.fx.spark(e.x + c * u, e.y + s * u, '#ff6a5a', 2, 3, 0.3, 12);
            if (along > 0 && along < 12 && Math.abs(across) < 0.5 + P.r * 0.5) { P.gagT = d.gag; DD.fx.float(P.x, P.y - 0.6, 'OBJECTION! Q / E BANNED', '#ff6a5a', 16); DD.ui.banner('OBJECTION', 'Utilities are banned for ' + d.gag + ' s', 1400); }
            e.state = 'move'; e.cd = 1.4;
          }
          break;
        case 'gavel': // SUSTAINED: shock circle, shoves you out
          e.pose = 'gavel'; e.t += dt; e.face = ang; e.tele = { kind: 'circle', x: e.x, y: e.y, r: d.gavelR, t: e.t, T: e.dur };
          if (e.t >= e.dur) { noStep(e); const near = dist < d.gavelR + P.r * 0.5; slamCircle(e, d.gavelR, d.dmg, 10); if (near) shove(e, ang, d.gavelPush); e.state = 'move'; e.cd = 1.3; }
          break;
        case 'verdict': // a golden column falls on the circle that was marked at the start of the wind-up
          e.pose = 'verdict'; e.t += dt; e.face = ang; e.tele = { kind: 'circle', x: e.vx, y: e.vy, r: d.verdictR, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            noStep(e); DD.fx.ring(e.vx, e.vy, 0.4, d.verdictR, '#ffd35a', 0.5, 7); DD.fx.puff(e.vx, e.vy, '#ffe9a0', 16, 5, 0.6, 12); DD.fx.addShake(10); DD.fx.addHitstop(0.06); DD.audio.play('slam');
            if (Math.hypot(P.x - e.vx, P.y - e.vy) < d.verdictR + P.r * 0.4) DD.combat.hurtPlayer(d.verdictDmg, e.vx, e.vy);
            e.state = 'move'; e.cd = 2.0;
          }
          break;
        case 'contempt':
          e.pose = 'summon'; e.t += dt; e.face = ang;
          if (e.t >= e.dur) { if (adds(e, ['intern', 'intern'], 6)) DD.fx.float(e.x, e.y, 'CONTEMPT OF COURT!', '#ff6a5a', 16); fan(e, ang, 7, 1.3, d.stmtSpeed, '#e8e0d0', 0.24); e.state = 'move'; e.cd = 1.8; }
          break;
      }
    },
  };

  // ── MR. OTTIS, the Boiler (floor 7) ──
  //   move ─cd→ wrench (cone) | valve (steam line, lit before it fires) | charge (stuns himself on walls)
  //   p2: vent (3.5-tile steam burst, lingering fog) + the third valve (periodic steam clusters near you)
  AI.ottis = {
    init(e) { e.state = 'move'; e.cd = 1.4; e.n = 0; e.pose = 'idle'; e.steamT = 6; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 0.6); e.vuln = false; },
    update(e, dt) {
      const d = e.def.ottis, W = DD.world;
      if (common(e, dt, () => { e.steamT = 2; e.cd = 0.8; })) { e.pose = 'idle'; return; }
      const { P, dist, ang } = geo(e);
      if (e.p2 && e.state !== 'stun') {
        e.steamT -= dt;
        if (e.steamT <= 0) { // THIRD VALVE: the floor steams around you
          e.steamT = d.steamEvery;
          for (let i = 0; i < 4; i++) { const a = DD.rand() * Math.PI * 2, u = DD.rr(1.5, 5), x = P.x + Math.cos(a) * u, y = P.y + Math.sin(a) * u; if (!W.hitsObstacle(x, y, 0.5) && W.reachAt(x, y)) DD.hazards.add({ type: 'scald', x, y, r: 1.0, state: 'active', t: 0, arm: 1.0, life: 3.5, tick: 0.5, tickT: 0, dmg: 1 }); }
          DD.fx.float(e.x, e.y, 'THE THIRD VALVE', '#e8eef0', 14); DD.audio.play('escalate');
        }
      }
      switch (e.state) {
        case 'move':
          e.pose = 'idle'; e.face = ang; e.cd -= dt; h.chase(e, ang, h.speedOf(e) * (e.p2 ? 1.15 : 1), dt);
          if (e.cd <= 0) {
            e.t = 0; e.lock = ang; e.n++;
            if (dist < d.wrenchRange + 0.5) { e.state = 'wrench'; e.dur = T(e, d.wrenchWind); }
            else if (e.p2 && e.n % 3 === 0) { e.state = 'vent'; e.dur = T(e, d.ventWind); }
            else if (e.n % 3 === 1) { e.state = 'valve'; e.dur = T(e, d.valveWind); }
            else { e.state = 'cwind'; e.dur = T(e, d.chargeWind); }
          }
          break;
        case 'wrench':
          e.pose = 'wrench'; e.t += dt; if (e.t < e.dur * 0.6) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'cone', x: e.x, y: e.y, ang: e.lock, range: d.wrenchRange, arc: d.wrenchArc, t: e.t, T: e.dur };
          if (e.t >= e.dur) { noStep(e); DD.audio.play('heavy'); DD.fx.addShake(5); if (h.inCone(e, d.wrenchRange, d.wrenchArc, e.lock) && DD.combat.hurtPlayer(d.wrenchDmg, e.x, e.y)) shove(e, e.lock, 2); e.state = 'move'; e.cd = 1.2; }
          break;
        case 'valve': // stomp a valve: a steam line along the floor
          e.pose = 'foot'; e.t += dt; if (e.t < e.dur * 0.7) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: d.steamLen, w: 1.4, t: e.t, T: e.dur };
          if (e.t >= e.dur) { noStep(e); steamLine(e.x, e.y, e.lock, d.steamLen, 0.2, d.steamLife); DD.fx.addShake(4); DD.audio.play('slam'); e.state = 'move'; e.cd = 1.5; }
          break;
        case 'cwind':
          e.pose = 'cwind'; e.t += dt; if (e.t < e.dur * 0.6) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: d.chargeSpeed * d.chargeTime, w: 1.9, t: e.t, T: e.dur };
          if (e.t >= e.dur) { noStep(e); e.state = 'charge'; e.t = 0; e.hit = false; DD.audio.play('charge'); }
          break;
        case 'charge': {
          e.pose = 'rush'; e.t += dt;
          let blocked = h.walk(e, e.lock, d.chargeSpeed, dt);
          if (blocked && W.smashNear(e.x + Math.cos(e.lock) * 0.5, e.y + Math.sin(e.lock) * 0.5, e.r + 0.3, 99)) blocked = false;
          if (DD.props) DD.props.dashHits({ x: e.x, y: e.y, r: e.r, dashDir: e.lock }, new Set());
          if (DD.rand() < 0.6) DD.fx.puff(e.x, e.y, '#e8eef0', 1, 1.5, 0.4, 7);
          if (!e.hit && h.hitCircle(e.x, e.y, e.r)) { e.hit = true; DD.combat.hurtPlayer(d.chargeDmg, e.x, e.y); }
          if (blocked && e.t > 0.1) { e.state = 'stun'; e.t = 0; e.vuln = true; DD.fx.addShake(12); DD.audio.play('slam'); DD.fx.float(e.x, e.y, 'STUNNED', '#ffd35a', 18); }
          else if (e.t > d.chargeTime) { e.state = 'move'; e.cd = 1.0; }
          break;
        }
        case 'stun':
          e.pose = 'stun'; e.t += dt; if (e.t >= d.stun) { e.vuln = false; e.state = 'move'; e.cd = 0.6; }
          break;
        case 'vent': // PRESSURE RELEASE
          e.pose = 'vent'; e.t += dt; e.face = ang; e.tele = { kind: 'circle', x: e.x, y: e.y, r: d.ventR, t: e.t, T: e.dur };
          if (e.t >= e.dur) {
            noStep(e); DD.fx.ring(e.x, e.y, 0.5, d.ventR, '#e8eef0', 0.6, 8); DD.fx.puff(e.x, e.y, '#e8eef0', 24, 5, 0.9, 14); DD.fx.addShake(8); DD.audio.play('slam');
            if (dist < d.ventR + P.r * 0.4) DD.combat.hurtPlayer(d.ventDmg, e.x, e.y);
            DD.hazards.add({ type: 'debris', x: e.x, y: e.y, r: d.ventR * 0.85, t: 0, life: 5, slow: 0.7 });
            e.state = 'move'; e.cd = 1.8;
          }
          break;
      }
    },
  };

  // ── MR. DAEDALUS, the CEO (floor 8): three phases (p2 at def.boss.phase2, p3 at def.boss.phase3) ──
  //   P1 report fan + cease & desist (root) | P2 + server crash (tile strikes) + steam jet | P3 mandatory-fun ring, restructure
  //   (summon + teleport), and ONE golden parachute: 4 s of invulnerability while reports rain.
  AI.daedalus = {
    init(e) { e.state = 'move'; e.cd = 1.4; e.n = 0; e.pose = 'idle'; e.chuteDone = false; },
    reset(e) { e.state = 'move'; e.cd = Math.max(e.cd, 0.6); e.vuln = false; if (e.shield > 100) e.shield = 0; },
    update(e, dt) {
      const d = e.def.daedalus, W = DD.world;
      if (common(e, dt, () => { e.n = 0; e.cd = 0.8; })) { e.pose = 'idle'; return; }
      if (!e.p3 && e.hp < e.maxHp * e.def.boss.phase3) {
        e.p3 = true; e.tele = null; e.state = 'move'; e.cd = 1.2;
        DD.fx.ring(e.x, e.y, 0.5, 6, '#ffd35a', 0.6, 7); DD.fx.addShake(10); DD.fx.addHitstop(0.08); DD.ui.banner(e.def.boss.p3, e.def.boss.p3sub, 1800); DD.audio.play('escalate');
      }
      const { P, dist, ang } = geo(e);
      if (e.p3 && !e.chuteDone && e.hp < e.maxHp * d.chuteAt && e.state !== 'chute') { e.state = 'chute'; e.t = 0; e.tele = null; e.shield = 999; e.shieldSrc = null; e.chuteDone = true; e.rainT = 0; DD.fx.float(e.x, e.y, 'GOLDEN PARACHUTE', '#ffd35a', 18); DD.audio.play('escalate'); }
      switch (e.state) {
        case 'move': {
          e.pose = 'idle'; e.face = ang; e.cd -= dt;
          const want = dist < d.keepD - 1.5 ? ang + Math.PI : dist > d.keepD + 2 ? ang : ang + Math.PI / 2 * (Math.sin(e.clock * 0.8) > 0 ? 1 : -1);
          h.chase(e, want, h.speedOf(e) * (e.p3 ? 1.15 : 1), dt);
          if (e.cd <= 0) {
            e.t = 0; e.lock = ang; e.n++;
            const pick = e.p3 ? ['pulse', 'restructure', 'report', 'crash', 'cease'][e.n % 5] : e.p2 ? ['crash', 'report', 'vent', 'cease'][e.n % 4] : ['report', 'cease'][e.n % 2];
            e.state = pick; e.dur = T(e, d[pick + 'Wind'] || 0.9); e.vx = P.x; e.vy = P.y;
          }
          break;
        }
        case 'report':
          e.pose = 'report'; e.t += dt; if (e.t < e.dur * 0.6) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'cone', x: e.x, y: e.y, ang: e.lock, range: 7, arc: d.reportSpread, t: e.t, T: e.dur, soft: true };
          if (e.t >= e.dur) { noStep(e); fan(e, e.lock, e.p3 ? 5 : 3, d.reportSpread, d.reportSpeed, '#e8dcc0', 0.26); DD.fx.paper(e.x, e.y, 8, 40); e.state = 'move'; e.cd = 1.3; }
          break;
        case 'cease': // restraining circle: still inside when it closes = rooted
          e.pose = 'cease'; e.t += dt; e.face = ang; e.tele = { kind: 'circle', x: e.vx, y: e.vy, r: d.ceaseR, t: e.t, T: e.dur };
          if (e.t >= e.dur) { noStep(e); DD.fx.ring(e.vx, e.vy, 0.3, d.ceaseR, '#aeb6c4', 0.5, 5); DD.audio.play('block'); if (Math.hypot(P.x - e.vx, P.y - e.vy) < d.ceaseR + P.r * 0.3) { P.rootT = d.root; DD.fx.float(P.x, P.y - 0.6, 'CEASE AND DESIST', '#aeb6c4', 15); } e.state = 'move'; e.cd = 1.2; }
          break;
        case 'crash': // SERVER CRASH: tile strikes on you and around you
          e.pose = 'cast'; e.t += dt; e.face = ang; e.tele = { kind: 'circle', x: e.x, y: e.y, r: 1.6, t: e.t, T: e.dur, soft: true };
          if (e.t >= e.dur) {
            noStep(e);
            for (let i = 0; i < 3; i++) { const a = i === 0 ? 0 : (i === 1 ? 1 : -1) * 1.6, u = i === 0 ? 0 : 2.4; DD.hazards.add({ type: 'tile', x: P.x + Math.cos(a) * u, y: P.y + Math.sin(a) * u, r: d.crashR, state: 'tele', tele: 1.0, t: 0, dmg: d.dmg }); }
            DD.audio.play('shoot'); e.state = 'move'; e.cd = 1.6;
          }
          break;
        case 'vent': // steam jet down a line
          e.pose = 'vent'; e.t += dt; if (e.t < e.dur * 0.7) e.lock = ang; e.face = e.lock;
          e.tele = { kind: 'line', x: e.x, y: e.y, ang: e.lock, len: d.ventLen, w: 1.4, t: e.t, T: e.dur };
          if (e.t >= e.dur) { noStep(e); steamLine(e.x, e.y, e.lock, d.ventLen, 0.2, 2.5); DD.audio.play('slam'); e.state = 'move'; e.cd = 1.4; }
          break;
        case 'pulse': // MANDATORY FUN: a rotor-wash ring you must dash through
          e.pose = 'pulse'; e.t += dt; e.face = ang; e.tele = { kind: 'circle', x: e.x, y: e.y, r: 2.6, t: e.t, T: e.dur, soft: true };
          if (e.t >= e.dur) { noStep(e); B.rings.push({ x: e.x, y: e.y, r: 0.4, speed: d.ringSpeed, w: 0.9, max: 14, hit: false, dmg: d.ringDmg }); DD.audio.play('escalate'); DD.fx.addShake(6); e.state = 'move'; e.cd = 1.5; }
          break;
        case 'restructure': // two Directors on the floor, and he is across the room
          e.pose = 'rise'; e.t += dt; e.face = ang;
          if (e.t >= e.dur) {
            noStep(e); const n = adds(e, ['siren', 'talos'], 5); if (n) DD.fx.float(e.x, e.y, 'RESTRUCTURING!', '#ffd35a', 16);
            const p = W.randomFreePoint(6, 3, P); if (p) { DD.fx.puff(e.x, e.y, '#ffd35a', 14, 4, 0.5, 9); e.x = p.x; e.y = p.y; e.kvx = e.kvy = 0; DD.fx.puff(e.x, e.y, '#ffd35a', 14, 4, 0.5, 9); }
            e.state = 'move'; e.cd = 1.6;
          }
          break;
        case 'chute': // invulnerable; reports rain on the floor around you
          e.pose = 'chute'; e.t += dt; e.face = ang; e.rainT -= dt;
          if (e.rainT <= 0) { e.rainT = 0.45; const a = DD.rand() * Math.PI * 2, u = DD.rr(0, 4); DD.hazards.add({ type: 'tile', x: P.x + Math.cos(a) * u, y: P.y + Math.sin(a) * u, r: 1.3, state: 'tele', tele: 0.9, t: 0, dmg: 1 }); }
          if (e.t >= d.chuteTime) { e.shield = 0; e.shieldSrc = null; e.state = 'move'; e.cd = 1.0; DD.fx.float(e.x, e.y, 'THE CHUTE IS CUT', '#ffd35a', 16); }
          break;
      }
    },
  };

  // ── runaway buffers + sound rings (sim) ──────────────────────────────────
  B.update = function (dt) {
    const P = DD.player, W = DD.world;
    for (let i = B.buffers.length - 1; i >= 0; i--) {
      const b = B.buffers[i]; b.t += dt; b.puddleT -= dt; b.hitT = Math.max(0, b.hitT - dt);
      if (b.owner.dead) { DD.fx.puff(b.x, b.y, '#9aa2aa', 10, 3, 0.5, 8); B.buffers.splice(i, 1); continue; }
      for (const ax of ['x', 'y']) {
        const v = ax === 'x' ? b.vx : b.vy; b[ax] += v * dt;
        if (W.hitsObstacle(b.x, b.y, b.r)) { b[ax] -= v * dt; if (ax === 'x') b.vx = -b.vx; else b.vy = -b.vy; DD.fx.spark(b.x, b.y, '#e8e4d6', 4, 4, 0.25, 10); DD.fx.addShake(1); }
      }
      const sp = Math.hypot(b.vx, b.vy), want = b.owner.def.gary.buffer.speed; if (sp > 0.01) { b.vx *= want / sp; b.vy *= want / sp; }
      if (b.puddleT <= 0) { b.puddleT = 0.45; DD.hazards.add({ type: 'wet', x: b.x, y: b.y, r: 0.8, t: 0, life: 7, nocone: true, state: 'active' }); }
      if (b.hitT === 0 && Math.hypot(P.x - b.x, P.y - b.y) < b.r + P.r) { b.hitT = 0.9; DD.combat.hurtPlayer(b.dmg, b.x, b.y); }
      for (const e of DD.enemies.list) if (!e.dead && e !== b.owner && e.spawnT <= 0 && Math.hypot(e.x - b.x, e.y - b.y) < b.r + e.r && !(e.bufT > DD.game.time)) { e.bufT = DD.game.time + 0.8; DD.combat.damageEnemy(e, 1, { kb: 1, ang: Math.atan2(e.y - b.y, e.x - b.x), poise: 2 }); }
    }
    for (let i = B.rings.length - 1; i >= 0; i--) {
      const r = B.rings[i]; r.r += r.speed * dt;
      if (r.r > r.max) { B.rings.splice(i, 1); continue; }
      const d = Math.hypot(P.x - r.x, P.y - r.y);
      if (!r.hit && Math.abs(d - r.r) < r.w / 2 + P.r * 0.6 && P.iframe <= 0 && P.state !== 'dash') { r.hit = true; DD.combat.hurtPlayer(r.dmg || 1, r.x, r.y); }
    }
    for (const c of B.corpses) c.t += dt;
  };

  // ── encounter hooks ──────────────────────────────────────────────────────
  B.alive = () => DD.enemies.list.find((e) => !e.dead && e.def.role === 'Boss') || null;
  B.spawn = function (id) {
    const P = DD.player, W = DD.world; let best = W.def && W.def.bossAt ? { x: W.def.bossAt.x, y: W.def.bossAt.y } : null; // a set piece seats its boss
    for (let i = 0; i < 50 && !(W.def && W.def.bossAt); i++) { const p = W.randomFreePoint(6, 3, P), d = Math.hypot(p.x - P.x, p.y - P.y); if (W.elevAt(p.x, p.y) > 0) continue; if (!best || Math.abs(d - 8) < Math.abs(best.d - 8)) best = { x: p.x, y: p.y, d }; }
    if (!best) best = { x: W.w / 2, y: W.h / 2 - 5 };
    const e = DD.enemies.spawn(id, best.x, best.y); e.hold = 2.4; e.face = Math.atan2(P.y - e.y, P.x - e.x);
    DD.fx.ring(e.x, e.y, 0.3, 3, '#ffd35a', 0.6, 5); DD.fx.addShake(6);
    return e;
  };
  B.onDeath = function (e) {
    const G = DD.game, b = e.def.boss;
    B.corpses.push({ key: b.frames.down, art: b.art || null, x: e.x, y: e.y, flip: Math.cos(e.face) - Math.sin(e.face) < 0, t: 0 }); // art: 14 down_fall → 15 defeat
    if (e.desk) e.desk.boss = null; // an empty desk from now on
    B.buffers.length = 0; B.rings.length = 0; if (DD.player) { DD.player.rootT = 0; DD.player.gagT = 0; }
    G.runStats.bosses = (G.runStats.bosses || 0) + 1; G.slowT = 0.9;
    DD.fx.addHitstop(0.14); DD.fx.addShake(10); DD.fx.ring(e.x, e.y, 0.4, 5, '#ffd35a', 0.6, 6); DD.fx.paper(e.x, e.y, 24, 50);
    DD.ui.banner(e.def.name.toUpperCase() + ' HAS BEEN LET GO', 'Effective immediately. Collect your things.', 2400);
    for (const a of DD.enemies.list) if (!a.dead && a !== e) { a.dead = true; DD.fx.puff(a.x, a.y, '#8a7a6a', 8, 3, 0.5, 8); DD.fx.float(a.x, a.y, 'CLOCKED OUT', '#cfd6dc', 13); } // the adds go home
    DD.combat.projs.length = 0;
  };
})();
