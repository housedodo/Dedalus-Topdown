/* world.js — the arena: bounds, obstacles, circle-vs-rect collision. Pure 2D, no rendering. */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const W = (DD.world = { w: 26, h: 26, edge: 1, obstacles: [], staticHazards: [], rules: [], palette: null, def: null }); // edge = unwalkable baseboard strip (props live there)

  W.load = function (def, n, bp) {
    const D = DD.DATA.run, base = def.size || D.baseArena, shrink = D.shrinkPerFloor * (n - 1);
    W.w = Math.max(D.minArena, base.w - shrink);
    W.h = Math.max(D.minArena, base.h - shrink);
    W.def = def; W.palette = def.palette;
    const cx = W.w / 2, cy = W.h / 2;

    W.obstacles = [];
    for (const o of def.obstacles) {
      if (bp.walls === 'less' && o.opt) continue;
      const r = { kind: o.kind, x: cx + o.cx - o.w / 2, y: cy + o.cy - o.h / 2, w: o.w, h: o.h, z: o.z, brk: !!o.brk, hp: o.brk ? (o.kind === 'glasspod' ? 4 : 6) : 0, hitT: -9 };
      r.maxHp = r.hp;
      if (r.x < 1.2 || r.y < 1.2 || r.x + r.w > W.w - 1.2 || r.y + r.h > W.h - 1.2) continue; // dropped when the arena shrinks past it
      W.obstacles.push(r);
    }
    if (bp.walls === 'more') {
      for (let i = 0, tries = 0; i < 4 && tries < 60; tries++) {
        const x = DD.rr(3, W.w - 5), y = DD.rr(3, W.h - 5);
        if (Math.hypot(x - cx, y - (cy + 6)) < 4) continue; // keep the spawn area clear
        const cand = { kind: 'desk', x, y, w: 1.8, h: 1.8, z: 30, brk: true, hp: 6, maxHp: 6, hitT: -9 };
        let ok = true;
        for (const o of W.obstacles) if (cand.x < o.x + o.w + 1.2 && cand.x + cand.w > o.x - 1.2 && cand.y < o.y + o.h + 1.2 && cand.y + cand.h > o.y - 1.2) ok = false;
        if (ok) { W.obstacles.push(cand); i++; }
      }
    }
    W.staticHazards = def.hazards || [];
    W.rules = (def.rules || []).map((r) => Object.assign({ timer: 0 }, r));
  };

  // Push a circle entity (needs x, y, r) out of walls and obstacles. Returns true if anything pushed back.
  W.resolve = function (e) {
    let blocked = false;
    const r = e.r, m = W.edge;
    if (e.x < r + m) { e.x = r + m; blocked = true; }
    if (e.y < r + m) { e.y = r + m; blocked = true; }
    if (e.x > W.w - r - m) { e.x = W.w - r - m; blocked = true; }
    if (e.y > W.h - r - m) { e.y = W.h - r - m; blocked = true; }
    for (const o of W.obstacles) {
      const px = DD.clamp(e.x, o.x, o.x + o.w), py = DD.clamp(e.y, o.y, o.y + o.h);
      const dx = e.x - px, dy = e.y - py, d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      blocked = true;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), p = r - d; e.x += (dx / d) * p; e.y += (dy / d) * p; }
      else {
        const l = e.x - o.x, rt = o.x + o.w - e.x, t = e.y - o.y, b = o.y + o.h - e.y, mn = Math.min(l, rt, t, b);
        if (mn === l) e.x = o.x - r; else if (mn === rt) e.x = o.x + o.w + r; else if (mn === t) e.y = o.y - r; else e.y = o.y + o.h + r;
      }
    }
    return blocked;
  };

  // ── destructible obstacles (glass pods, desks) ───────────────────────────
  W.obstacleAt = function (x, y, r) {
    for (const o of W.obstacles) {
      const px = DD.clamp(x, o.x, o.x + o.w), py = DD.clamp(y, o.y, o.y + o.h);
      if ((x - px) * (x - px) + (y - py) * (y - py) < r * r) return o;
    }
    return null;
  };
  W.breakObstacle = function (o) {
    const i = W.obstacles.indexOf(o); if (i < 0) return;
    W.obstacles.splice(i, 1);
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2, F = DD.fx, glass = o.kind === 'glasspod';
    F.addShake(glass ? 6 : 4); F.addHitstop(0.04);
    F.decal(glass ? 'glass' : 'debris', cx, cy, Math.max(o.w, o.h) * 0.8, glass ? '#b8dcf0' : '#c9c4b4');
    const n = glass ? 26 : 14;
    for (let k = 0; k < n; k++) F.spark(cx + DD.rr(-o.w / 2, o.w / 2) * 0.8, cy + DD.rr(-o.h / 2, o.h / 2) * 0.8, glass ? (k % 3 ? '#cfeaff' : '#c79bff') : (k % 2 ? '#f2eee2' : '#9a8a70'), 1, glass ? 9 : 6, DD.rr(0.35, 0.8), DD.rr(8, (o.z || 40) * 0.8));
    F.ring(cx, cy, 0.3, glass ? 2.4 : 1.6, glass ? '#cfeaff' : '#d8c9a8', 0.35, 4);
    F.puff(cx, cy, glass ? '#9fc4dc' : '#8a7a6a', 8, 4, 0.5, 8);
    DD.audio.play(glass ? 'crit' : 'slam');
    if (glass) { // the shatter bursts outward and cuts anything standing near
      for (const e of DD.enemies.list) {
        if (e.dead || e.spawnT > 0) continue;
        const d = Math.hypot(e.x - cx, e.y - cy);
        if (d < 2.0 + Math.max(o.w, o.h) / 2) DD.combat.damageEnemy(e, 1.5, { kb: 0.7, ang: Math.atan2(e.y - cy, e.x - cx), poise: 1, hitstop: 0.02, shake: 0 });
      }
      F.float(cx, cy, 'SHATTER', '#cfeaff', 14);
    }
  };
  W.hurtObstacle = function (o, dmg) {
    if (!o || !o.brk) return false;
    o.hp -= dmg; o.hitT = DD.game ? DD.game.time : 0;
    DD.fx.spark(o.x + o.w / 2, o.y + o.h / 2, o.kind === 'glasspod' ? '#cfeaff' : '#e8e4d6', 4, 6, 0.3, (o.z || 40) * 0.5);
    DD.audio.play('hit');
    if (o.hp <= 0) W.breakObstacle(o);
    return true;
  };
  // damage every destructible whose footprint is within r of (x,y); returns how many were touched
  W.smashNear = function (x, y, r, dmg) {
    let n = 0;
    for (const o of W.obstacles.slice()) {
      if (!o.brk) continue;
      const px = DD.clamp(x, o.x, o.x + o.w), py = DD.clamp(y, o.y, o.y + o.h);
      if ((x - px) * (x - px) + (y - py) * (y - py) < r * r) { W.hurtObstacle(o, dmg); n++; }
    }
    return n;
  };

  W.move = function (e, dx, dy) { e.x += dx; e.y += dy; return W.resolve(e); };

  // Does a circle at (x,y,r) overlap an obstacle or leave the arena? (projectiles, spawn picking)
  W.hitsObstacle = function (x, y, r) {
    const m = W.edge;
    if (x < r + m || y < r + m || x > W.w - r - m || y > W.h - r - m) return true;
    for (const o of W.obstacles) {
      const px = DD.clamp(x, o.x, o.x + o.w), py = DD.clamp(y, o.y, o.y + o.h);
      if ((x - px) * (x - px) + (y - py) * (y - py) < r * r) return true;
    }
    return false;
  };

  W.randomFreePoint = function (minFrom, margin, from) {
    for (let i = 0; i < 50; i++) {
      const x = DD.rr(margin, W.w - margin), y = DD.rr(margin, W.h - margin);
      if (W.hitsObstacle(x, y, 0.9)) continue;
      if (from && Math.hypot(x - from.x, y - from.y) < minFrom) continue;
      return { x, y };
    }
    return { x: W.w / 2, y: W.h / 2 };
  };
})();
