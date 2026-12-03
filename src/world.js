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
      const r = { kind: o.kind, x: cx + o.cx - o.w / 2, y: cy + o.cy - o.h / 2, w: o.w, h: o.h, z: o.z };
      if (r.x < 1.2 || r.y < 1.2 || r.x + r.w > W.w - 1.2 || r.y + r.h > W.h - 1.2) continue; // dropped when the arena shrinks past it
      W.obstacles.push(r);
    }
    if (bp.walls === 'more') {
      for (let i = 0, tries = 0; i < 4 && tries < 60; tries++) {
        const x = DD.rr(3, W.w - 5), y = DD.rr(3, W.h - 5);
        if (Math.hypot(x - cx, y - (cy + 6)) < 4) continue; // keep the spawn area clear
        const cand = { kind: 'desk', x, y, w: 1.8, h: 1.8, z: 30 };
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
