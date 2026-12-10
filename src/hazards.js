/* hazards.js — floor hazards. Static (coffee), timed (fire alarm), lane sweeps (shredder), enemy-made (scald). */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const H = (DD.hazards = { list: [] });

  H.reset = function () {
    H.list.length = 0;
    const W = DD.world;
    for (const s of W.staticHazards) H.list.push({ type: s.type, x: W.w / 2 + s.cx + DD.rr(-0.8, 0.8), y: W.h / 2 + s.cy + DD.rr(-0.8, 0.8), r: s.r * DD.rr(0.88, 1.18), state: 'active', t: 0, life: Infinity, slow: s.slow || (s.type === 'styx' ? 0.55 : 0.5) });
    const sty = H.list.filter((h) => h.type === 'styx'); if (sty.length) sty[Math.floor(sty.length / 2)].boat = true; // the ferryman works the middle channel
    for (const r of W.rules) r.timer = r.every * 0.7;
  };
  H.add = (h) => { H.list.push(h); return h; };

  H.slowAt = (x, y) => {
    let m = 1;
    for (const h of H.list) if ((h.type === 'coffee' || h.type === 'styx') && Math.hypot(x - h.x, y - h.y) < h.r) m = Math.min(m, h.slow);
    return m;
  };

  H.styxAt = (x, y) => { for (const h of H.list) if (h.type === 'styx' && Math.hypot(x - h.x, y - h.y) < h.r) return true; return false; };

  function spawnRule(r) {
    const W = DD.world, P = DD.player;
    if (r.type === 'alarm') {
      const near = DD.rand() < 0.6;
      const x = DD.clamp(near ? P.x + DD.rr(-4, 4) : DD.rr(2, W.w - 2), 2, W.w - 2);
      const y = DD.clamp(near ? P.y + DD.rr(-4, 4) : DD.rr(2, W.h - 2), 2, W.h - 2);
      H.add({ type: 'alarm', theme: r.theme || 'fire', x, y, r: 2.2, state: 'tele', tele: 1.3, t: 0, life: 2.0, tick: 0.5, tickT: 0, dmg: 1 });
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
      } else if (h.type === 'scald') {
        if (h.t >= h.life) { H.list.splice(i, 1); continue; }
        damageZone(h, dt);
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
