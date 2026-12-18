/* hazards.js — office hazards. Static (wet floor, cord tangles), timed (alarms, copier steam, shredder spray, falling ceiling tiles,
 * server-cable fires), enemy-made (scald), debris left behind. */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const H = (DD.hazards = { list: [] });

  H.reset = function () {
    H.list.length = 0;
    const W = DD.world;
    for (const s of W.staticHazards) H.list.push({ type: s.type, x: W.w / 2 + s.cx + DD.rr(-0.8, 0.8), y: W.h / 2 + s.cy + DD.rr(-0.8, 0.8), r: s.r * DD.rr(0.88, 1.18), state: 'active', t: 0, life: Infinity, slow: s.slow || (s.type === 'styx' ? 0.55 : 0.5) });
    const sty = H.list.filter((h) => h.type === 'styx'); if (sty.length) sty[Math.floor(sty.length / 2)].boat = true; // legacy flood zones (unused)
    for (const r of W.rules) r.timer = r.every * 0.7;
  };
  H.add = (h) => { H.list.push(h); return h; };

  H.slowAt = (x, y) => {
    let m = 1;
    for (const h of H.list) if ((h.type === 'coffee' || h.type === 'debris' || h.type === 'audit') && Math.hypot(x - h.x, y - h.y) < h.r) m = Math.min(m, h.slow || 0.7);
    return m;
  };

  H.at = (type, x, y) => { for (const h of H.list) if (h.type === type && Math.hypot(x - h.x, y - h.y) < h.r) return h; return null; };
  H.styxAt = (x, y) => { for (const h of H.list) if (h.type === 'styx' && Math.hypot(x - h.x, y - h.y) < h.r) return true; return false; };

  function spawnRule(r) {
    const W = DD.world, P = DD.player;
    if (r.type === 'alarm') {
      const near = DD.rand() < 0.6;
      const x = DD.clamp(near ? P.x + DD.rr(-4, 4) : DD.rr(2, W.w - 2), 2, W.w - 2);
      const y = DD.clamp(near ? P.y + DD.rr(-4, 4) : DD.rr(2, W.h - 2), 2, W.h - 2);
      H.add({ type: 'alarm', theme: r.theme || 'fire', x, y, r: 2.2, state: 'tele', tele: 1.3, t: 0, life: 2.0, tick: 0.5, tickT: 0, dmg: 1 });
      DD.audio.play('alarm');
    } else if (r.type === 'shredder') { // a shredder jams and sprays a cone of paper shards at the player
      const a0 = DD.rand() * Math.PI * 2, d = DD.rr(2.5, 3.5), x = DD.clamp(P.x + Math.cos(a0) * d, 1.5, W.w - 1.5), y = DD.clamp(P.y + Math.sin(a0) * d, 1.5, W.h - 1.5);
      H.add({ type: 'shred', x, y, ang: Math.atan2(P.y - y, P.x - x), len: 3.4, arc: Math.PI / 2, state: 'tele', tele: 0.6, t: 0, life: 0.35, dmg: 1, hit: false });
      DD.audio.play('alarm');
    } else if (r.type === 'ceiling') { // a ceiling tile comes loose: a growing shadow, then impact and a debris patch
      const x = DD.clamp(P.x + DD.rr(-2.2, 2.2), 1.5, W.w - 1.5), y = DD.clamp(P.y + DD.rr(-2.2, 2.2), 1.5, W.h - 1.5);
      H.add({ type: 'tile', x, y, r: 0.95, state: 'tele', tele: 0.75, t: 0, dmg: 2 });
    } else if (r.type === 'cable') { // exposed server cabling flares along a line
      const ang = DD.rand() < 0.5 ? 0 : Math.PI / 2;
      H.add({ type: 'cable', x: DD.clamp(P.x + DD.rr(-1.5, 1.5), 2, W.w - 2), y: DD.clamp(P.y + DD.rr(-1.5, 1.5), 2, W.h - 2), ang, len: 7, width: 0.8, state: 'tele', tele: 0.6, t: 0, life: 1.2, tick: 0.6, tickT: 0, dmg: 2 });
      DD.audio.play('alarm');
    } else if (r.type === 'lane') {
      const axis = DD.rand() < 0.5 ? 'x' : 'y'; // 'x' = blade travels along x at a fixed y
      const pos = DD.clamp((axis === 'x' ? P.y : P.x) + DD.rr(-2.5, 2.5), 1.5, (axis === 'x' ? W.h : W.w) - 1.5);
      H.add({ type: 'lane', axis, pos, dir: DD.rand() < 0.5 ? 1 : -1, width: 1.6, state: 'tele', tele: 1.1, t: 0, speed: 18, bx: 0 });
      DD.audio.play('alarm');
    }
  }

  function damageZone(h, dt) {
    const P = DD.player;
    h.tickT = Math.max(0, h.tickT - dt);
    if (Math.hypot(P.x - h.x, P.y - h.y) < h.r + P.r * 0.4 && h.tickT === 0) {
      h.tickT = h.tick;
      DD.combat.hurtPlayer(h.dmg, h.x, h.y);
    }
  }

  H.update = function (dt) {
    const W = DD.world, P = DD.player;
    if (DD.director.state === 'fight') {
      for (const r of W.rules) {
        r.timer -= dt;
        if (r.timer <= 0) { r.timer = r.every * DD.rr(0.85, 1.2); spawnRule(r); }
      }
    }
    for (let i = H.list.length - 1; i >= 0; i--) {
      const h = H.list[i];
      h.t += dt;
      if (h.type === 'wet' && h.life && h.t >= h.life) { H.list.splice(i, 1); continue; } // temporary puddles (coolers, Gary) dry up
      if (h.type === 'alarm') {
        if (h.state === 'tele') {
          if (h.t >= h.tele) { h.state = 'active'; h.t = 0; h.tickT = 0; DD.fx.addShake(3); DD.fx.puff(h.x, h.y, '#ff9a3d', 10, 4, 0.5, 7); if (h.theme === 'sonic') W.smashNear(h.x, h.y, h.r + 0.4, 4); }
        } else {
          if (h.t >= h.life) { H.list.splice(i, 1); continue; }
          damageZone(h, dt);
        }
      } else if (h.type === 'cloud') { // lingering effect fields left by broken props: act on enemies (and the player for fire)
        if (h.t >= h.life) { H.list.splice(i, 1); continue; }
        h.tickT = (h.tickT || 0) - dt;
        if (h.tickT <= 0) {
          h.tickT = 0.5;
          for (const e of DD.enemies.list) {
            if (e.dead || e.spawnT > 0 || Math.hypot(e.x - h.x, e.y - h.y) > h.r + e.r) continue;
            if (h.fx === 'puddle') { e.slowT = 1.2; e.slowAmt = 0.5; }
            else if (h.fx === 'toner') { e.slowT = 0.8; e.slowAmt = 0.25; DD.combat.damageEnemy(e, 0.5, { dot: true }); }
            else if (h.fx === 'fire') { e.burnT = 2; e.burnDps = 1.5; DD.combat.damageEnemy(e, 0.5, { dot: true }); }
          }
          if (h.fx === 'fire' && Math.hypot(P.x - h.x, P.y - h.y) < h.r) DD.combat.hurtPlayer(1, h.x, h.y);
        }
      } else if (h.type === 'shred') {
        if (h.state === 'tele') { if (h.t >= h.tele) { h.state = 'active'; h.t = 0; for (let k = 0; k < 14; k++) { const a = h.ang + DD.rr(-h.arc / 2, h.arc / 2), v = DD.rr(4, 9); DD.fx.spark(h.x + Math.cos(a) * 0.4, h.y + Math.sin(a) * 0.4, '#f4f0e4', 1, v, 0.4, 14); } } }
        else {
          if (h.t >= h.life) { H.list.splice(i, 1); continue; }
          const dx = P.x - h.x, dy = P.y - h.y, d = Math.hypot(dx, dy), da = Math.abs(((Math.atan2(dy, dx) - h.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
          if (!h.hit && d < h.len && da < h.arc / 2) { h.hit = true; DD.combat.hurtPlayer(h.dmg, h.x, h.y); }
        }
      } else if (h.type === 'tile') {
        if (h.t >= h.tele) {
          H.list.splice(i, 1); DD.fx.addShake(3); DD.fx.puff(h.x, h.y, '#e8e4d6', 12, 4, 0.6, 10);
          if (Math.hypot(P.x - h.x, P.y - h.y) < h.r + P.r * 0.4) DD.combat.hurtPlayer(h.dmg, h.x, h.y);
          for (const e of DD.enemies.list) if (!e.dead && e.spawnT <= 0 && Math.hypot(e.x - h.x, e.y - h.y) < h.r + e.r) DD.combat.damageEnemy(e, 2, {});
          H.add({ type: 'debris', x: h.x, y: h.y, r: 1.0, t: 0, life: 4, slow: 0.65 });
        }
      } else if (h.type === 'debris' || h.type === 'audit') { // audit: IT Auditor's ACCESS DENIED field, slows the player
        if (h.t >= h.life) { H.list.splice(i, 1); continue; }
      } else if (h.type === 'cable') {
        if (h.state === 'tele') { if (h.t >= h.tele) { h.state = 'active'; h.t = 0; h.tickT = 0; DD.fx.addShake(2); } }
        else {
          if (h.t >= h.life) { H.list.splice(i, 1); continue; }
          h.tickT = Math.max(0, h.tickT - dt);
          const c = Math.cos(h.ang), s2 = Math.sin(h.ang), dx = P.x - h.x, dy = P.y - h.y, along = dx * c + dy * s2, across = -dx * s2 + dy * c;
          if (Math.abs(along) < h.len / 2 && Math.abs(across) < h.width / 2 + P.r * 0.5 && h.tickT === 0) { h.tickT = h.tick; DD.combat.hurtPlayer(h.dmg, P.x - c * 0.5, P.y - s2 * 0.5); }
          if (DD.rand() < 0.5) { const u = DD.rr(-h.len / 2, h.len / 2); DD.fx.spark(h.x + c * u, h.y + s2 * u, DD.rand() < 0.5 ? '#ffb347' : '#ff5a2a', 1, 2, 0.4, 8); }
        }
      } else if (h.type === 'scald') {
        if (h.t >= h.life) { H.list.splice(i, 1); continue; }
        if (!h.arm || h.t >= h.arm) damageZone(h, dt);
      } else if (h.type === 'lane') {
        const len = h.axis === 'x' ? W.w : W.h;
        if (h.state === 'tele') {
          if (h.t >= h.tele) { h.state = 'sweep'; h.t = 0; h.bx = h.dir > 0 ? -1 : len + 1; DD.fx.addShake(2); }
        } else {
          h.bx += h.dir * h.speed * dt;
          const along = h.axis === 'x' ? P.x : P.y, across = h.axis === 'x' ? P.y : P.x;
          if (Math.abs(along - h.bx) < 0.9 + P.r && Math.abs(across - h.pos) < h.width / 2 + P.r) DD.combat.hurtPlayer(1, h.axis === 'x' ? h.bx : h.pos, h.axis === 'x' ? h.pos : h.bx);
          if ((h.dir > 0 && h.bx > len + 2) || (h.dir < 0 && h.bx < -2)) H.list.splice(i, 1);
        }
      }
    }
  };
})();
