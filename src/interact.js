/* interact.js — the living room: loose litter that actors kick around, flickering lamps, ambient events (drips, sparks, lava pops, wind),
 * and what interactive props do when they are smashed (toner cloud, server shock, cooler flood, fuel-drum fire). Sim only; render.js draws it. */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const L = (DD.live = { litter: [], lamps: [], t: 0, wind: null });
  const rr = (a, b) => DD.rr(a, b);
  const PAPER = ['#ebe7d8', '#d9d3bd', '#f4f0e4', '#c9d6dc', '#e8d36a', '#e9c9c0'];

  L.reset = function (W) {
    const id = W.def.id;
    L.litter.length = 0; L.t = 0; L.wind = null; L.next = { drip: rr(1, 3), spark: rr(2, 5), pop: rr(0.5, 2), gust: rr(6, 12), step: 0 };
    const n = id === 'bullpen' ? 90 : id === 'tartarus' ? 40 : 60;
    for (let i = 0; i < n; i++) {
      // clustered along walls and in corners: chaos, not a scatter plot
      const wall = DD.rand() < 0.55, x = wall ? (DD.rand() < 0.5 ? rr(1.6, 3.2) : rr(1.6, W.w - 1.6)) : rr(2, W.w - 2), y = wall ? (DD.rand() < 0.5 ? rr(1.6, W.h - 1.6) : rr(1.6, 3.2)) : rr(2, W.h - 2);
      L.litter.push({ x, y, z: 0, vx: 0, vy: 0, vz: 0, rot: rr(0, 6.28), vr: 0, s: rr(0.07, 0.13), c: PAPER[Math.floor(DD.rand() * PAPER.length)], crumple: DD.rand() < 0.12 });
    }
  };

  // push every loose sheet away from a point (explosions, shatters, gusts)
  L.blast = function (x, y, r, force) {
    for (const p of L.litter) {
      const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
      if (d > r || d < 0.01) continue;
      const k = (1 - d / r) * force;
      p.vx += (dx / d) * k * 1.4; p.vy += (dy / d) * k * 1.4; p.vz = Math.max(p.vz, k * 0.9); p.vr += rr(-8, 8) * (1 - d / r);
    }
  };

  // ── interactive props ──
  L.propBreak = function (o, cx, cy) {
    const F = DD.fx, H = DD.hazards, C = DD.combat, P = DD.player, W = DD.world, fx = o.fx;
    const hitEnemies = (r, dmg, o2) => { for (const e of DD.enemies.list) { if (e.dead || e.spawnT > 0) continue; if (Math.hypot(e.x - cx, e.y - cy) < r + e.r) C.damageEnemy(e, dmg, Object.assign({ kb: 0.8, ang: Math.atan2(e.y - cy, e.x - cx), poise: 2, hitstop: 0.03 }, o2)); } };
    const chain = (r, dmg) => { for (const q of W.obstacles.slice()) if (q.brk && q !== o && Math.hypot(q.x + q.w / 2 - cx, q.y + q.h / 2 - cy) < r) W.hurtObstacle(q, dmg); };
    if (fx === 'toner') {
      F.puff(cx, cy, '#15171a', 16, 4, 0.9, 12); F.puff(cx, cy, '#3a3c40', 10, 3, 0.9, 10); F.float(cx, cy, 'TONER SPILL', '#c9ccd2', 13);
      H.add({ type: 'cloud', fx: 'toner', x: cx, y: cy, r: 2.0, t: 0, life: 6, tickT: 0 });
    } else if (fx === 'shock') {
      F.ring(cx, cy, 0.3, 2.8, '#7fe8ff', 0.35, 5); F.ring(cx, cy, 0.2, 1.6, '#ffffff', 0.25, 3); F.spark(cx, cy, '#7fe8ff', 22, 10, 0.6, 30); F.flash(cx, cy, 60, '#9ff0ff', 30);
      F.float(cx, cy, 'SHORT CIRCUIT', '#7fe8ff', 14); F.addShake(6);
      hitEnemies(2.8, 2, { stagger: 1.0 });
      if (Math.hypot(P.x - cx, P.y - cy) < 1.8) C.hurtPlayer(1, cx, cy);
      chain(2.6, 4);
    } else if (fx === 'puddle') {
      F.puff(cx, cy, '#8fc4d8', 12, 4, 0.6, 9); F.ring(cx, cy, 0.3, 1.8, '#8fc4d8', 0.4, 3); F.float(cx, cy, 'FLOODED', '#8fc4d8', 13);
      H.add({ type: 'cloud', fx: 'puddle', x: cx, y: cy, r: 1.9, t: 0, life: 10, tickT: 0 });
      for (const q of W.obstacles.slice()) if (q.fx === 'shock' && Math.hypot(q.x + q.w / 2 - cx, q.y + q.h / 2 - cy) < 4.5) W.hurtObstacle(q, 4); // water finds the servers
    } else if (fx === 'fire') {
      F.ring(cx, cy, 0.3, 2.6, '#ffb347', 0.35, 6); F.puff(cx, cy, '#ff7a22', 18, 7, 0.6, 10); F.spark(cx, cy, '#ffd27a', 20, 9, 0.6, 24); F.flash(cx, cy, 70, '#ff9a3d', 24);
      F.float(cx, cy, 'BOOM', '#ffb347', 18); F.addShake(9); F.addHitstop(0.06);
      hitEnemies(2.4, 3, { stagger: 0.8 }); for (const e of DD.enemies.list) if (!e.dead && Math.hypot(e.x - cx, e.y - cy) < 2.4 + e.r) { e.burnT = 2.5; e.burnDps = 1.5; }
      if (Math.hypot(P.x - cx, P.y - cy) < 1.7) C.hurtPlayer(1, cx, cy);
      H.add({ type: 'cloud', fx: 'fire', x: cx, y: cy, r: 1.6, t: 0, life: 4.5, tickT: 0 });
      chain(2.8, 4); L.blast(cx, cy, 5, 9); DD.fx.decal('scorch', cx, cy, 1.1, '#ff7a2a');
    }
  };

  L.update = function (dt) {
    const W = DD.world, P = DD.player, F = DD.fx, id = W.def && W.def.id, N = L.next;
    if (!N) return;
    L.t += dt;
    // ── litter reacts to anyone walking through it ──
    const actors = [P]; for (const e of DD.enemies.list) if (!e.dead) actors.push(e);
    for (const a of actors) { const sp = Math.hypot(a.x - (a._lx === undefined ? a.x : a._lx), a.y - (a._ly === undefined ? a.y : a._ly)) / Math.max(dt, 1e-3); a._sp = sp; a._lx = a.x; a._ly = a.y; }
    const wind = L.wind;
    for (const p of L.litter) {
      for (const a of actors) {
        const dx = p.x - a.x, dy = p.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 > 1.0 || a._sp < 1.2) continue;
        const d = Math.sqrt(d2) || 0.01, k = (1 - d) * Math.min(a._sp, 10) * 0.9;
        p.vx += (dx / d) * k * dt * 6; p.vy += (dy / d) * k * dt * 6; p.vz = Math.max(p.vz, k * 0.18); p.vr += (DD.rand() - 0.5) * k * dt * 30;
      }
      if (wind) { p.vx += wind.x * dt * 3; p.vy += wind.y * dt * 3; if (p.z <= 0.01 && DD.rand() < dt * 2) p.vz = 1.6; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.z > 0 || p.vz > 0) { p.z += p.vz * 60 * dt; p.vz -= 5 * dt; if (p.z <= 0) { p.z = 0; p.vz = 0; } else { p.vx += Math.sin(L.t * 9 + p.rot) * dt * 1.5; } }
      const fr = Math.pow(p.z > 0 ? 0.4 : 0.02, dt); p.vx *= fr; p.vy *= fr; p.vr *= Math.pow(0.05, dt);
      if (p.x < 1.3 || p.x > W.w - 1.3) { p.x = DD.clamp(p.x, 1.3, W.w - 1.3); p.vx *= -0.3; }
      if (p.y < 1.3 || p.y > W.h - 1.3) { p.y = DD.clamp(p.y, 1.3, W.h - 1.3); p.vy *= -0.3; }
    }
    if (wind) { wind.t -= dt; if (wind.t <= 0) L.wind = null; }

    // ── wading through the river leaves ripples ──
    if (!P.dead && DD.hazards.styxAt(P.x, P.y) && P._sp > 1.5) { N.step -= dt; if (N.step <= 0) { N.step = 0.22; F.ring(P.x, P.y, 0.1, 0.9, '#8fc4d8', 0.45, 2); F.puff(P.x, P.y, '#6a9fb0', 2, 1.5, 0.3, 4); } }

    // ── ambient events: the room is never still ──
    if (DD.game.state !== 'run') return;
    if ((N.gust -= dt) <= 0) { N.gust = rr(9, 18); const a = rr(0, 6.28); L.wind = { x: Math.cos(a) * rr(2, 4), y: Math.sin(a) * rr(2, 4), t: rr(1.2, 2.4) }; }
    if (id !== 'tartarus' && (N.drip -= dt) <= 0) { N.drip = rr(1.2, 4); const x = rr(2, W.w - 2), y = rr(2, W.h - 2); F.ring(x, y, 0.05, 0.45, '#9fc4d0', 0.55, 1.6); F.spark(x, y, '#cfe8f0', 2, 1.5, 0.3, 4); }
    if ((N.spark -= dt) <= 0) { // frayed wiring spitting out of the walls
      N.spark = rr(2.5, 7); const onA = DD.rand() < 0.5, t = rr(2, (onA ? W.w : W.h) - 2), x = onA ? t : 0.25, y = onA ? 0.25 : t;
      F.spark(x, y, '#ffd27a', 8, 6, 0.55, rr(40, 90)); F.flash(x, y, 30, '#ffd27a', rr(40, 90));
    }
    if (id === 'tartarus' && (N.pop -= dt) <= 0) { // magma bubbling through the cracks
      N.pop = rr(0.4, 1.6); const e = DD.rand() < 0.5, x = e ? rr(1.4, W.w - 1.4) : (DD.rand() < 0.5 ? 1.5 : W.w - 1.5), y = e ? (DD.rand() < 0.5 ? 1.5 : W.h - 1.5) : rr(1.4, W.h - 1.4);
      F.puff(x, y, '#ff7a2a', 3, 3, 0.5, 5); F.spark(x, y, '#ffd27a', 5, 6, 0.8, 8);
    }
    if (id === 'styx' && (N.pop -= dt) <= 0) { N.pop = rr(1, 3); const h = DD.hazards.list.find((q) => q.type === 'styx' && DD.rand() < 0.4); if (h) { const a = rr(0, 6.28), r = rr(0.2, h.r * 0.8); F.ring(h.x + Math.cos(a) * r, h.y + Math.sin(a) * r, 0.05, 0.7, '#8fc4d8', 0.7, 1.6); } }
  };
})();
