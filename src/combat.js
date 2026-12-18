/* combat.js — damage rules shared by everything: hitting enemies, hurting the player, projectiles, kills. */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const C = (DD.combat = { projs: [], lobs: [] });

  C.clear = () => { C.projs.length = 0; C.lobs.length = 0; };

  // ── Thrown utilities (Coffee Thermos): a lob that flies over cover and splashes where it lands ──
  C.lob = function (o) { C.lobs.push(Object.assign({ t: 0, spin: DD.rand() * 6 }, o)); };
  function splash(l) {
    const u = l.u, x = l.x1, y = l.y1;
    DD.fx.splash(x, y); DD.fx.ring(x, y, 0.3, u.radius, '#a0683a', 0.35, 4); DD.fx.addShake(5); DD.audio.play('hit');
    DD.fx.steam(x, y, 6); DD.world.smashNear(x, y, u.radius * 0.7, 1);
    for (const e of DD.enemies.list) {
      if (e.dead || e.spawnT > 0 || Math.hypot(e.x - x, e.y - y) > u.radius + e.r) continue;
      if (C.playerHit(e, u.dmg, { kb: u.kb, ang: Math.atan2(e.y - y, e.x - x), poise: u.poise, stagger: u.hitstun, hitstop: 0.05, callout: 'thud' }) && !e.dead) { e.burnT = Math.max(e.burnT, u.burn); e.burnDps = Math.max(e.burnDps, 1); }
    }
  }

  // ── Clipboard Shield: does a guard in front of the player stop a hit coming from (fx, fy)? ──
  C.guardBlocks = function (fx, fy) {
    const P = DD.player; if (P.state !== 'guard') return false;
    const w = P.weapon(), g = w.guard; if (!g) return false;
    if (Math.abs(DD.angleDiff(P.aim, Math.atan2(fy - P.y, fx - P.x))) > g.arc / 2) return false;
    if (P.charges < g.cost) { // out of coffee: the guard breaks
      P.state = 'free'; DD.fx.float(P.x, P.y - 0.4, 'GUARD BREAK', '#ff8a6a', 16); DD.audio.play('hurt'); return false;
    }
    P.charges -= g.cost; P.flash = 0.06;
    const perfect = P.guardT <= g.perfect, cx = P.x + Math.cos(P.aim) * 0.6, cy = P.y + Math.sin(P.aim) * 0.6;
    DD.fx.sprite('fx_spark', cx, cy, 34, { life: 0.16, scale: perfect ? 1.2 : 0.8 }); DD.fx.paper(cx, cy, perfect ? 5 : 2, 34);
    if (perfect) { DD.sys.onDefend(fx, fy); P.counterUntil = DD.game.time + g.counter; DD.fx.callout('fx_whack', cx, cy, 1.0, 'COUNTER!'); DD.fx.addHitstop(0.1); DD.fx.addShake(5); DD.audio.play('crit'); }
    else { DD.fx.float(cx, cy, 'BLOCKED', '#e8d8b8', 15); DD.fx.addHitstop(0.04); DD.audio.play('block'); }
    return true;
  };

  // ── Projectiles (both sides) ─────────────────────────────────────────────
  C.fireProj = function (o) {
    C.projs.push(Object.assign({ r: 0.2, life: 1.5, t: 0, pierce: 0, hit: [], dmg: 1, friendly: false, color: '#ff5a5a' }, o, { vx: Math.cos(o.ang) * o.speed, vy: Math.sin(o.ang) * o.speed }));
  };

  C.update = function (dt) {
    const P = DD.player, W = DD.world;
    for (let i = C.projs.length - 1; i >= 0; i--) {
      const p = C.projs[i];
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      p.tt = (p.tt || 0) + dt;
      if (p.tt >= 0.016) { p.tt = 0; (p.trail || (p.trail = [])).push(p.x, p.y); if (p.trail.length > 16) p.trail.splice(0, 2); }
      let dead = p.t >= p.life;
      if (!dead && W.hitsObstacle(p.x, p.y, p.r * 0.6)) { dead = true; DD.fx.spark(p.x, p.y, p.color, 4, 3, 0.25); if (p.friendly) W.hurtObstacle(W.obstacleAt(p.x, p.y, p.r * 0.6 + 0.05), 1); }
      if (!dead) {
        if (p.friendly) {
          for (const e of DD.enemies.list) {
            if (e.dead || e.spawnT > 0 || p.hit.indexOf(e) >= 0) continue;
            if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r) {
              p.hit.push(e);
              C.playerHit(e, p.dmg, { kb: 0.3, ang: Math.atan2(p.vy, p.vx), poise: 0.5, hitstop: 0.025, shake: 0.5 });
              if (p.pierce-- <= 0) { dead = true; break; }
            }
          }
        } else if (Math.hypot(P.x - p.x, P.y - p.y) < P.r + p.r + (P.state === 'guard' ? 0.35 : 0)) {
          if (C.guardBlocks(p.x - p.vx, p.y - p.vy)) { // batted back: the bullet becomes yours
            p.friendly = true; p.vx = -p.vx * 1.2; p.vy = -p.vy * 1.2; p.ang = Math.atan2(p.vy, p.vx); p.t = 0; p.hit = []; p.color = '#ffd37a';
          } else if (C.hurtPlayer(p.dmg, p.x - p.vx, p.y - p.vy)) { dead = true; if (p.root) { P.rootT = Math.max(P.rootT || 0, p.root); DD.fx.float(P.x, P.y - 0.7, 'SERVED', '#e8e0d0', 14); } if (p.stick) { P.stickT = Math.max(P.stickT || 0, p.stick); DD.fx.float(P.x, P.y - 0.7, 'RECEIPT', '#efe8d0', 14); } if (p.drain && P.charges > 0) { P.charges = Math.max(0, P.charges - p.drain); DD.fx.float(P.x, P.y - 0.7, 'BLUE SCREEN', '#7fa6ff', 15); } }
          else if (P.iframe > 0) { if (P.state === 'dash' && P.stats.dashReflect > 0) DD.sys.reflect(p); } else dead = true; // dashed through it (Firewall sends it back)
        }
      }
      if (dead && p.sign) { // Gary's WET FLOOR sign: lands in a puddle
        DD.hazards.add({ type: 'wet', x: p.x, y: p.y, r: 1.0, t: 0, life: 8, nocone: true, state: 'active' }); DD.fx.puff(p.x, p.y, '#9ad0e8', 6, 2, 0.4, 4);
      }
      if (dead) { C.projs[i] = C.projs[C.projs.length - 1]; C.projs.pop(); }
    }
    for (let i = C.lobs.length - 1; i >= 0; i--) { const l = C.lobs[i]; l.t += dt; if (l.t >= l.T) { splash(l); C.lobs.splice(i, 1); } }
  };

  // ── Player side ──────────────────────────────────────────────────────────
  // Applies crit + on-hit statuses (burn, slow) from Patents, then damages.
  C.playerHit = function (e, dmg, o) {
    const S = DD.player.stats;
    o = Object.assign({}, o);
    dmg = DD.sys.preHit(e, dmg, o); // Interest, crits (Finance)
    const ok = C.damageEnemy(e, dmg, o);
    if (ok && !e.dead) {
      if (S.burnDps > 0) { e.burnT = 2.5 + S.burnTime; e.burnDps = S.burnDps; }
      if (S.slowOnHit > 0) { e.slowT = 1.5; e.slowAmt = Math.min(0.7, S.slowOnHit); }
    }
    if (ok) DD.sys.onHit(e, o); // write-ups, Packet Loss, On Hold
    return ok;
  };

  C.damageEnemy = function (e, dmg, o) {
    o = o || {};
    if (e.dead || e.spawnT > 0 || e.air) return false; // air: a boss mid-vault (Linda over her counter)
    const G = DD.game, def = e.def;
    if (e.shield > 0 && !o.dot) { // HR Rep shield soaks one hit
      e.shield--; e.flash = 0.08;
      DD.fx.ring(e.x, e.y, 0.3, 1.2, '#8fe8ff', 0.25, 3);
      DD.fx.float(e.x, e.y, 'BLOCKED', '#8fe8ff', 13);
      DD.audio.play('block'); DD.fx.addHitstop(0.03);
      if (e.shield <= 0) e.shieldSrc = null;
      return false;
    }
    if (e.elite || e.auraT > 0) { dmg = DD.sys.eliteDamage(e, dmg, o); if (dmg < 0) return false; } // policy / manager aura
    if (e.busy && !o.dot) dmg *= DD.enemies.ambush(e); // hit while on the phone / dozing: BLINDSIDED
    if (e.vuln) dmg *= 1.5;
    if (def.guard && !o.crit && !o.heavy && !o.slam && !o.term && !o.dot) { dmg *= def.guard; DD.fx.float(e.x, e.y - 0.5, 'GUARDED', '#cfd6dc', 12); } // the Controller's ledger: only crits and heavy hits get through in full
    if (e.def.dmgCap && !o.term) dmg = Math.min(dmg, e.def.dmgCap);
    if (e.coverK > 0 && !o.dot) { dmg *= e.coverK; DD.fx.float(e.x, e.y - 0.4, 'COVER', '#cfd6dc', 12); DD.audio.play('block'); } // ducked behind a desk
    if (def.counter && !o.dot && !o.heavy && !o.term) { // Partner: five light hits in a row and he counters ("Sustained!")
      e.lightN = (G.time - (e.lastLight || -9) < 1.6 ? e.lightN || 0 : 0) + 1; e.lastLight = G.time;
      if (e.lightN >= def.counter) { e.lightN = 0; DD.fx.float(e.x, e.y - 0.6, 'SUSTAINED!', '#ffd35a', 16); if (Math.hypot(DD.player.x - e.x, DD.player.y - e.y) < e.r + 2.4) { C.hurtPlayer(1, e.x, e.y); DD.fx.addShake(5); } }
    }
    e.hp -= dmg; e.flash = 0.09; e.lastHit = G.time; e.whiteF = (DD.render.frameN || 0) + 1; // 1 frame solid white, then the tint
    DD.fx.float(e.x, e.y, (Math.round(dmg * 10) / 10) + (o.crit ? '!' : ''), o.crit ? '#ffd35a' : o.dot ? '#ffb347' : '#ffffff', o.crit ? 22 : 16);

    if (!o.dot) {
      const ang = o.ang === undefined ? 0 : o.ang;
      const kb = (o.kb || 0) * (1 - def.kbResist);
      e.kvx += Math.cos(ang) * kb * 9; e.kvy += Math.sin(ang) * kb * 9;
      if (kb >= DD.sys.slamThreshold()) e.splatT = 0.45; // Final Notice: a hard knockback can slam them into furniture
      let broke = false;
      if (def.poise > 0) {
        e.poise -= o.poise || 1;
        if (e.poise <= 0 && e.state !== 'stun') {
          e.poise = def.poise; C.stagger(e, Math.max(0.7, o.stagger || 0)); broke = true;
          DD.fx.float(e.x, e.y, 'POISE BREAK', '#ffd35a', 13); DD.fx.ring(e.x, e.y, 0.3, 1.6, '#ffd35a', 0.3, 3);
        }
      } else if (e.state !== 'stun') {
        C.stagger(e, o.stagger || 0.28);
      }
      // ── readability layer: sprite sparks + comic callouts scaled by how hard the hit landed ──
      const sev = dmg * (o.crit ? 2 : 1) + (o.poise || 0) * 0.35 + Math.abs(o.kb || 0) * 0.4, z = def.hgt * 0.5;
      DD.fx.sprite(sev >= 3 ? 'fx_burst' : 'fx_spark', e.x, e.y, z, { life: 0.12 + Math.min(0.1, sev * 0.02), scale: DD.clamp(0.5 + sev * 0.16, 0.55, 1.5) });
      if (o.sweet) DD.fx.callout('fx_whack', e.x, e.y, 0.7, o.sweet);
      else if (o.crit || broke || o.callout) DD.fx.callout(o.callout === 'thud' || broke ? 'fx_thud' : 'fx_whack', e.x, e.y, DD.clamp(0.55 + sev * 0.09, 0.6, 1.2));
      if (o.paper || def.paper) DD.fx.paper(e.x, e.y, o.paper || 3, z);
      // 16-bit feel: every landed hit freezes 40–60 ms and nudges the camera ~2 px (heavier hits up to 4)
      // heavies and chain finishers are allowed a longer freeze (up to 90 ms) and a harder shove of the camera
      const big = o.heavy || o.finisher;
      DD.fx.addHitstop(DD.clamp(o.hitstop || 0.04, 0.04, big ? 0.09 : 0.06) + (o.crit || broke ? 0.01 : 0));
      DD.fx.addShake(DD.clamp(o.shake || 2, 2, big ? 6 : o.crit || broke ? 4 : 3));
      DD.fx.spark(e.x, e.y, o.crit ? '#ffd35a' : '#ffe9c0', o.crit ? 12 : 7, 7, 0.32);
      DD.fx.flash(e.x, e.y, (o.crit ? 30 : 20) + (o.kb || 0) * 6, o.crit ? '#ffd35a' : '#ffffff', def.hgt * 0.45);
      if (def.metal) DD.fx.spark(e.x, e.y, '#ffb347', 6, 6, 0.4, def.hgt * 0.4);
      else DD.fx.gore(e.x, e.y, ang, def.paper ? 5 : 3, def.gore, false);
      DD.audio.play(o.crit ? 'crit' : 'hit');
    }
    if (!o.dot) DD.enemies.noise(e.x, e.y, DD.DATA.ai.busy.shout); // a fight is heard by whoever is near
    if (e.hp <= 0) C.killEnemy(e, o);
    return true;
  };

  C.stagger = function (e, t) {
    if (e.noStagger) return; // mid-transition (a boss changing phase) plays out
    e.stagger = Math.max(e.stagger, t); e.tele = null;
    if (e.state !== 'stun') e.state = 'staggered';
  };

  C.killEnemy = function (e, o) {
    if (e.dead) return;
    if (e.def.reboot && !e.rebooted && !(o && o.term)) { // Help Desk Junior: "have you tried turning it off and on again?"
      e.rebooted = true; e.hp = Math.max(1, Math.ceil(e.maxHp * e.def.reboot)); e.shield = 0; C.stagger(e, 1.1);
      DD.fx.float(e.x, e.y - 0.5, 'REBOOTING...', '#7fa6d0', 15); DD.fx.ring(e.x, e.y, 0.3, 1.1, '#7fa6d0', 0.4, 3); return;
    }
    e.dead = true;
    const G = DD.game, P = DD.player, S = P.stats;
    const amt = Math.max(1, Math.round(e.def.sev * (1 + S.sev + G.bp.sev + 0.25 * G.heat) * (G.overtime && !G.clockOff ? DD.DATA.overtime.budgetMul : 1))) + DD.sys.onKill(e);
    if (e.id === 'vp' && DD.menus) DD.menus.onVpDown();
    if (e.def.role === 'Boss') DD.bosses.onDeath(e);
    P.sev += amt; G.runStats.kills++; G.runStats.sev += amt; G.floorKills = (G.floorKills || 0) + 1;
    DD.fx.float(e.x, e.y - 0.3, '+' + amt + (G.overtime && !G.clockOff ? ' x2' : ''), G.overtime && !G.clockOff ? '#ff8a5a' : '#ffd35a', 13);
    DD.fx.spark(e.x, e.y, e.def.color, 14, 7, 0.55, 22);
    DD.fx.puff(e.x, e.y, '#2a2d33', 6, 2.5, 0.6, 8);
    DD.fx.flash(e.x, e.y, 46, '#ffffff', e.def.hgt * 0.45);
    DD.fx.decal(e.def.metal ? 'scorch' : 'splat', e.x, e.y, 0.6 + e.r * 1.4, e.def.gore);
    if (!e.def.metal) DD.fx.gore(e.x, e.y, DD.rand() * 6.28, 9, e.def.gore, true);
    DD.audio.play('kill'); DD.fx.addHitstop(e.def.cost >= 4 ? 0.12 : 0.045); DD.fx.addShake(e.def.cost >= 4 ? 6 : 2);
    if (e.tethers) for (const t of e.tethers) if (t.shieldSrc === e) { t.shield = 0; t.shieldSrc = null; DD.fx.ring(t.x, t.y, 0.3, 1.2, '#c9a2ff', 0.3, 3); }
    if (S.killExplode > 0 && !(o && o.explosion)) {
      DD.fx.ring(e.x, e.y, 0.3, 2.2, '#ffb347', 0.3, 4); DD.fx.puff(e.x, e.y, '#ff9a3d', 8, 5, 0.4, 7);
      for (const t of DD.enemies.list) if (!t.dead && t !== e && Math.hypot(t.x - e.x, t.y - e.y) < 2.2 + t.r) C.damageEnemy(t, S.killExplode, { explosion: true, kb: 0.8, ang: Math.atan2(t.y - e.y, t.x - e.x), poise: 1 });
    }
  };

  // ── Player takes damage ──────────────────────────────────────────────────
  C.hurtPlayer = function (dmg, fx, fy) {
    const P = DD.player;
    if (P.iframe > 0 && P.state === 'dash' && !P.dead && DD.game.state === 'run') DD.sys.closeCall(fx, fy); // dodged it by a hair
    if (P.dead || P.invuln > 0 || P.iframe > 0 || DD.dev.god || DD.game.state !== 'run') return false;
    if (C.guardBlocks(fx, fy)) return false; // Clipboard Shield
    if (P.shield > 0 || (P.stats.resist > 0 && DD.rand() < P.stats.resist)) { // Lanyard Badge Pass: blocked at the turnstile
      if (P.shield > 0) P.shield--;
      P.invuln = DD.DATA.player.invuln * 0.6; P.flash = 0.1;
      DD.fx.ring(P.x, P.y, 0.3, 1.4, '#7fe0d0', 0.3, 3); DD.fx.float(P.x, P.y, 'ACCESS DENIED', '#7fe0d0', 16); DD.audio.play('block');
      return false;
    }
    for (const h of DD.hazards.list) if (h.osha && Math.hypot(P.x - h.x, P.y - h.y) < h.r + P.r * 0.4) { // Safety Inspector's OSHA zone: +25% damage, carried as whole hearts
      P.oshaCarry = (P.oshaCarry || 0) + dmg * 0.25; if (P.oshaCarry >= 1) { dmg += 1; P.oshaCarry -= 1; DD.fx.float(P.x, P.y - 0.9, 'OSHA VIOLATION', '#ffd35a', 13); } break;
    }
    P.hp -= dmg; P.invuln = DD.DATA.player.invuln + (P.stats.hitInvuln || 0); P.flash = 0.2; P.hurtT = 0.36; DD.sys.onPlayerHurt();
    const a = Math.atan2(P.y - fy, P.x - fx);
    DD.world.move(P, Math.cos(a) * 0.5, Math.sin(a) * 0.5);
    DD.fx.addHitstop(0.1); DD.fx.addShake(9); DD.fx.hurtFlash = 1;
    DD.fx.spark(P.x, P.y, '#ff5a5a', 12, 7, 0.4);
    DD.fx.flash(P.x, P.y, 44, '#ff6a5a', 30);
    DD.fx.gore(P.x, P.y, a, 6, '#a3262e', false);
    DD.fx.float(P.x, P.y, '-' + dmg, '#ff5a5a', 22);
    DD.audio.play('hurt');
    if (P.hp <= 0) { P.hp = 0; P.dead = true; DD.game.onPlayerDeath(); }
    return true;
  };
})();
