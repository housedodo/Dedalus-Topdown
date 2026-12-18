/* world.js — the arena: bounds, obstacles, raised tiers, circle-vs-rect collision. Pure 2D, no rendering.
 * Obstacles come from the floor's hand-made layout (data.js). Sprite props (o.spr) take their footprint from the art
 * (DD.propData, built by tools/build_tiles.py); fixtures (partitions, glass walls, counters...) give w/h in the data.
 * Every visit the layout may be mirrored across the room's diagonal, so the same floor is never quite the same.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  // art cohesion: carpets above ~0.38 HSL saturation out-shout the sprites standing on them; cap them (the hue stays)
  const CARPET_SAT = 0.38;
  function calmHex(hex) {
    const n = parseInt(hex.slice(1), 16); let r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (s <= CARPET_SAT) return hex;
    const k = CARPET_SAT / s, to = (c) => Math.round(Math.max(0, Math.min(1, l + (c - l) * k)) * 255);
    return '#' + ((1 << 24) | (to(r) << 16) | (to(g) << 8) | to(b)).toString(16).slice(1);
  }
  function calmCarpet(p) {
    const o = Object.assign({}, p);
    for (const k of ['carpet', 'runner', 'tierCarpet']) if (typeof o[k] === 'string' && o[k][0] === '#') o[k] = calmHex(o[k]);
    return o;
  }
  const W = (DD.world = { w: 26, h: 26, edge: 1, obstacles: [], staticHazards: [], rules: [], palette: null, def: null, tiers: [], mirrored: false }); // edge = unwalkable baseboard strip

  const BRK_HP = { pod: 4, glasswall: 5, desk: 6, sprite: 5, array: 6 };
  // sprite props that break, and what they do when they go
  const SPR_FX = { copier: 'toner', printer: 'toner', fax: 'toner', cooler_a: 'puddle', cooler_b: 'puddle', shredder: 'shock' };

  function footprint(key, flip) {
    const d = DD.propData && DD.propData[key];
    if (!d) return { w: 1, h: 1 };
    return flip ? { w: d.fh, h: d.fw } : { w: d.fw, h: d.fh };
  }
  W.footprint = footprint;

  // mirror a centre-relative layout entry across the diagonal x = y (walls a and b swap, the room stays a room)
  function mirror(o) {
    const m = Object.assign({}, o);
    m.cx = o.cy; m.cy = o.cx;
    if (o.w !== undefined) { m.w = o.h; m.h = o.w; }
    if (o.spr) m.flip = !o.flip;
    if (o.x0 !== undefined) { m.x0 = o.y0; m.y0 = o.x0; m.x1 = o.y1; m.y1 = o.x1; }
    if (o.dir) m.dir = o.dir === 'x' ? 'y' : 'x';
    return m;
  }

  // a set piece's fixtures come from its prop list (assets/sets/*-props.json, carried in DD.setArt): absolute world
  // footprints, never mirrored. Cut-out props draw their plate sprite; the rest are invisible collision over the plate.
  function setObstacles(def) {
    const A = DD.setArt && DD.setArt[def.set], out = []; if (!A) return out;
    const mk = (p, kind) => {
      const [x0, y0, x1, y1] = p.col || p.at; // col: collision footprint where it differs from the cut-out's
      const o = { kind, set: def.set, id: p.id, x: x0, y: y0, w: x1 - x0, h: y1 - y0, z: p.h || 40, brk: false, hp: 0, maxHp: 0, hitT: -9, v: DD.rand(), zb: 0, fixed: true,
        gate: !!p.gate, open: p.solid === false, drink: !!p.cooler, glass: !!p.glass }; // solid:false = art only (railings over a tier edge the blocks already close)
      if (p.use) o.use = p.use; // a hub desk or board: [F] opens its panel
      if (p.coffee) Object.assign(o, { coffee: true, charges: 2 }); // a painted coffee maker: [F] brews, like the procedural machine
      if (p.ia) { // an interactive from sheet 16 (DD.iaArt), drawn over the plate: breakers, racks. Hit it hp times and it
        Object.assign(o, { art: p.ia, done: p.done || null, k: p.k || 1, brk: !!p.hp, hp: p.hp || 0, maxHp: p.hp || 0, spark: !!p.spark, cash: p.cash || 0 }); // swaps to its done art (it stays put)
      }
      return o;
    };
    for (const p of A.props) out.push(mk(p, p.ia ? 'ia' : A.sprites[p.id] && p.sprite ? 'plate' : 'block'));
    for (const p of A.gates) {
      if (p.unit && DD.turnstiles) { const o = mk(Object.assign({ gate: true }, p), 'gateunit'); out.push(o, ...DD.turnstiles.make(p, o)); } // sheet-10 unit: sensor gate
      else out.push(mk(Object.assign({ gate: true }, p), 'plate')); // painted flaps on the 7 s timer
    }
    for (const b of A.blocks || []) out.push(mk({ id: 'block', at: b }, 'block'));
    return out;
  }
  W.load = function (def, n, bp) {
    const D = DD.DATA.run, base = def.size || D.baseArena, shrink = def.set ? 0 : D.shrinkPerFloor * (n - 1); // a set piece is painted at one size
    W.w = Math.max(D.minArena, base.w - shrink);
    W.h = Math.max(D.minArena, base.h - shrink);
    W.def = def; W.palette = calmCarpet(def.palette);
    W.reserved = []; // wall stretches the baked decor must leave bare (wall elevators, side doors)
    if (def.elevator && def.elevator.wall) W.reserved.push(W.wallSpot(def.elevator.wall, def.elevator.t).rect);
    W.mirrored = def.mirror !== false && !def.set && DD.rand() < 0.5;
    W.edge = def.edge !== undefined ? def.edge : 1;
    const cx = W.w / 2, cy = W.h / 2, mir = (o) => (W.mirrored ? mirror(o) : o);
    W.spawn = def.spawn ? { x: def.spawn.x, y: def.spawn.y } : { x: cx, y: cy + 5 }; // where the player starts

    // raised tiers (mezzanine): absolute tile rectangles measured from the back corner, with stairs down to the floor
    W.tiers = (def.tiers || []).map((t0) => {
      const t = mir(t0);
      return { x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, z: t.z, stairs: (t.stairs || []).map((s0) => { const s = W.mirrored ? mirror(s0) : s0; return { x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1, dir: s.dir }; }) };
    });

    W.obstacles = [];
    const spawn = W.spawn;
    for (const o of (def.set ? setObstacles(def) : [])) W.obstacles.push(o); // (set-piece props are painted into the plate, so blueprints cannot remove them: Open Floor Plan only changes the numbers there)
    for (const o00 of def.obstacles) {
      if (bp.walls === 'less' && o00.opt) continue;
      const o = mir(o00);
      let w = o.w, h = o.h;
      if (o.spr) { const f = footprint(o.spr, o.flip); w = f.w; h = f.h; }
      const kind = o.spr ? 'sprite' : o.kind;
      const r = { kind, spr: o.spr || null, flip: !!o.flip, x: cx + o.cx - w / 2, y: cy + o.cy - h / 2, w, h, z: o.z || (o.spr ? 40 : 30), brk: !!o.brk, hp: 0, hitT: -9, gate: !!o.gate, open: false, v: DD.rand(), fx: o.fx || (o.spr && o.brk ? SPR_FX[o.spr] || null : null), deco: o.deco || null, glazed: o.glazed || 0, jammed: !!o.jammed, use: o.use || null, pulseT: 2 + DD.rand() * 3 };
      if (r.brk) r.hp = o.hp || BRK_HP[kind] || 6;
      r.maxHp = r.hp;
      r.zb = W.elevRect(r);
      if (r.x < 0.6 || r.y < 0.6 || r.x + r.w > W.w - 0.6 || r.y + r.h > W.h - 0.6) continue;
      if (Math.hypot(r.x + r.w / 2 - spawn.x, r.y + r.h / 2 - spawn.y) < 1.6) continue; // never build into the spawn point
      W.obstacles.push(r);
    }
    // the Burger Joint booth is open at the side: keep the wall strip props out of the corner behind it
    for (const o of W.obstacles) if (o.use === 'counter') W.reserved.push({ x: 0, y: 0, w: o.x + o.w, h: o.y + o.h });
    if (bp.walls === 'more') { // "Partitioned Wing": a few extra cubicle panels
      for (let i = 0, tries = 0; i < 4 && tries < 80; tries++) {
        const along = DD.rand() < 0.5, w = along ? 2.4 : 0.22, h = along ? 0.22 : 2.4, x = DD.rr(3, W.w - 3 - w), y = DD.rr(3, W.h - 3 - h);
        if (Math.hypot(x - cx, y - (cy + 5)) < 4 || W.elevAt(x, y) > 0) continue;
        const keep = [def.bossAt, def.exit, def.spots && def.spots.exit]; // a spare panel must never close the boss spot or the exit in
        if (keep.some((k) => k && k.x !== undefined && Math.hypot(x + w / 2 - k.x, y + h / 2 - k.y) < 4.5)) continue;
        const cand = { kind: 'partition', x, y, w, h, z: 40, brk: false, hp: 0, maxHp: 0, hitT: -9, zb: 0 };
        let ok = true;
        for (const o of W.obstacles) if (cand.x < o.x + o.w + 1.4 && cand.x + cand.w > o.x - 1.4 && cand.y < o.y + o.h + 1.4 && cand.y + cand.h > o.y - 1.4) ok = false;
        if (ok) { W.obstacles.push(cand); i++; }
      }
    }
    // scatter: breakable props that move between visits
    const SC = {
      crate: { spr: ['box', 'box_b', 'box_open', 'box_pallet'], hp: 3 },
      toner: { spr: ['copier'], hp: 3, fx: 'toner' },
      cooler: { spr: ['cooler_a', 'cooler_b'], hp: 2, fx: 'puddle' },
      server: { kind: 'server', w: 0.9, h: 0.9, z: 70, hp: 4, fx: 'shock' },
    };
    const clear = (x, y, w, h, pad) => {
      for (const o of W.obstacles) if (x < o.x + o.w + pad && x + w > o.x - pad && y < o.y + o.h + pad && y + h > o.y - pad) return false;
      for (const s2 of (def.hazards || [])) if (Math.hypot(x + w / 2 - (cx + s2.cx), y + h / 2 - (cy + s2.cy)) < s2.r + pad) return false;
      for (const t of W.tiers) for (const s of t.stairs) if (x < s.x1 + 0.6 && x + w > s.x0 - 0.6 && y < s.y1 + 0.6 && y + h > s.y0 - 0.6) return false;
      return true;
    };
    for (const kind in (def.scatter || {})) {
      const [a, b] = def.scatter[kind], cnt = a + Math.floor(DD.rand() * (b - a + 1)), d = SC[kind];
      if (!d) continue;
      for (let i = 0, tries = 0; i < cnt && tries < 80; tries++) {
        const flip = DD.rand() < 0.5, key = d.spr ? DD.pick(d.spr) : null, f = key ? footprint(key, flip) : { w: d.w, h: d.h };
        // keep loose props tidy: stacked against a wall, never dumped in the middle of an aisle
        const side = Math.floor(DD.rand() * 4), along = DD.rr(2.2, (side & 1 ? W.h : W.w) - 2.2 - 1.5), off = DD.rr(1.15, 2.0);
        const x = side === 0 ? along : side === 1 ? off : side === 2 ? along : W.w - off - f.w, y = side === 0 ? off : side === 1 ? along : side === 2 ? W.h - off - f.h : along;
        if (Math.hypot(x + f.w / 2 - spawn.x, y + f.h / 2 - spawn.y) < 4.5 || !clear(x, y, f.w, f.h, 1.1)) continue;
        const o = { kind: key ? 'sprite' : d.kind, spr: key, flip, x, y, w: f.w, h: f.h, z: d.z || 40, brk: true, hp: d.hp, maxHp: d.hp, hitT: -9, fx: d.fx || null, v: DD.rand() };
        o.zb = W.elevRect(o); W.obstacles.push(o); i++;
      }
    }
    // one coffee machine per floor, a short walk from the spawn, on the main floor
    for (let tries = 0; tries < 300 && !def.noCoffee; tries++) {
      const w = 1.0, h = 0.8, x = DD.rr(3, W.w - 3 - w), y = DD.rr(3, W.h - 3 - h), d = Math.hypot(x + w / 2 - spawn.x, y + h / 2 - spawn.y);
      if (d < 3.5 || d > 9 || W.elevAt(x, y) > 0 || W.elevAt(x + w, y + h) > 0 || !clear(x, y, w, h, 1.3)) continue;
      W.obstacles.push({ kind: 'coffee', x, y, w, h, z: 58, brk: false, hp: 0, maxHp: 0, hitT: -9, charges: 2, v: DD.rand(), zb: 0 }); break;
    }
    tidy();
    W.staticHazards = (def.hazards || []).map(mir);
    W.rules = (def.rules || []).map((r) => Object.assign({ timer: 0 }, r));
    W.gateT = 0; W.gatesOpen = false;
    W.buildNav();
  };

  // ── walk grid + navigation ───────────────────────────────────────────────────────────────────────────────────────
  // A half-tile grid of cells a walker (r 0.4) can stand in. Gates count as open (they open for anyone who walks up).
  // W.reach marks the cells connected to the spawn: spawn picking only uses those, so nothing is born in a sealed pocket.
  // W.navField is a BFS distance field from the player: chasers whose straight line is blocked follow it round furniture.
  const NAV = 0.5, NAV_R = 0.4;
  function buildWalk() {
    const gw = Math.ceil(W.w / NAV), gh = Math.ceil(W.h / NAV), walk = new Uint8Array(gw * gh), m = W.edge, r = NAV_R;
    const rects = W.obstacles.filter((o) => !o.open && !o.gate && !o.ghost); // gate lanes are passable: they open for whoever walks up
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const x = (i + 0.5) * NAV, y = (j + 0.5) * NAV; let ok = !(x < r + m || y < r + m || x > W.w - r - m || y > W.h - r - m);
      for (let k = 0; ok && k < rects.length; k++) { const o = rects[k], px = DD.clamp(x, o.x, o.x + o.w), py = DD.clamp(y, o.y, o.y + o.h); if ((x - px) * (x - px) + (y - py) * (y - py) < r * r) ok = false; }
      walk[i + j * gw] = ok ? 1 : 0;
    }
    W.walk = { gw, gh, cells: walk, n: W.obstacles.length };
  }
  function floodFrom(sx, sy, out) { // 4-way flood over W.walk from the nearest free cell; returns the cells reached
    const g = W.walk, q = []; let si = Math.floor(sx / NAV), sj = Math.floor(sy / NAV);
    if (!g.cells[si + sj * g.gw]) { let f = null; for (let d = 1; d <= 4 && !f; d++) for (let di = -d; di <= d && !f; di++) for (let dj = -d; dj <= d && !f; dj++) { const a = si + di, b = sj + dj; if (a >= 0 && b >= 0 && a < g.gw && b < g.gh && g.cells[a + b * g.gw]) f = [a, b]; } if (!f) return 0; [si, sj] = f; }
    let n = 0; out[si + sj * g.gw] = 1; q.push(si + sj * g.gw);
    while (q.length) { const c = q.pop(), i = c % g.gw, j = (c - i) / g.gw; n++; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= g.gw || b >= g.gh) continue; const k = a + b * g.gw; if (g.cells[k] && !out[k]) { out[k] = 1; q.push(k); } } }
    return n;
  }
  W.buildNav = function () {
    buildWalk(); const reach = new Uint8Array(W.walk.cells.length), sp = W.spawn || { x: W.w / 2, y: W.h / 2 };
    W.reach = floodFrom(sp.x, sp.y, reach) > 40 ? reach : null; W.navField = null; W.navKey = -1;
  };
  W.reachAt = function (x, y) { if (!W.reach || !W.walk) return true; const i = Math.floor(x / NAV), j = Math.floor(y / NAV); return i >= 0 && j >= 0 && i < W.walk.gw && j < W.walk.gh && !!W.reach[i + j * W.walk.gw]; };
  // distance field from (tx, ty): recomputed when the target moves to another cell, at most every 0.3 s
  W.navUpdate = function (dt, tx, ty) {
    if (!W.walk || W.walk.n !== W.obstacles.length) { buildWalk(); W.navField = null; }
    W.navT = (W.navT || 0) - dt; const g = W.walk, ti = Math.floor(tx / NAV), tj = Math.floor(ty / NAV), key = ti + tj * g.gw;
    if (W.navField && (key === W.navKey || W.navT > 0)) return; W.navT = 0.3; W.navKey = key;
    const f = W.navField && W.navField.length === g.cells.length ? W.navField : (W.navField = new Int16Array(g.cells.length)); f.fill(-1);
    let si = ti, sj = tj; if (!g.cells[si + sj * g.gw]) { let best = null; for (let d = 1; d <= 3 && !best; d++) for (let di = -d; di <= d && !best; di++) for (let dj = -d; dj <= d && !best; dj++) { const a = ti + di, b = tj + dj; if (a >= 0 && b >= 0 && a < g.gw && b < g.gh && g.cells[a + b * g.gw]) best = [a, b]; } if (!best) return; [si, sj] = best; }
    const q = [si + sj * g.gw]; f[q[0]] = 0;
    for (let h = 0; h < q.length; h++) { const c = q[h], i = c % g.gw, j = (c - i) / g.gw, d = f[c] + 1; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= g.gw || b >= g.gh) continue; const k = a + b * g.gw; if (g.cells[k] && f[k] < 0) { f[k] = d; q.push(k); } } }
  };
  // heading for an entity at (x, y) that wants to reach the field's target; null if it has no better cell to step to
  W.navAngle = function (x, y) {
    const f = W.navField, g = W.walk; if (!f || !g) return null;
    const i = DD.clamp(Math.floor(x / NAV), 0, g.gw - 1), j = DD.clamp(Math.floor(y / NAV), 0, g.gh - 1); let here = f[i + j * g.gw];
    if (here < 0) { let bd = 1e9; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= g.gw || b >= g.gh) continue; const v = f[a + b * g.gw]; if (v >= 0 && v < bd) bd = v; } if (bd === 1e9) return null; here = bd + 1; }
    let best = null, bv = here;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= g.gw || b >= g.gh) continue; const v = f[a + b * g.gw]; if (v < 0) continue;
      if (di && dj && (!g.cells[a + j * g.gw] || !g.cells[i + b * g.gw])) continue; // no cutting corners
      const score = v + (di && dj ? 0.4 : 0); if (score < bv) { bv = score; best = [a, b]; }
    }
    return best ? Math.atan2((best[1] + 0.5) * NAV - y, (best[0] + 0.5) * NAV - x) : null;
  };


  // ── raised tiers ─────────────────────────────────────────────────────────
  // height (px) of the floor under a point: tier top, a stair ramp, or 0
  W.elevAt = function (x, y) {
    for (const t of W.tiers) {
      if (x >= t.x0 && x < t.x1 && y >= t.y0 && y < t.y1 && !inTierCut(t, x, y)) return t.z;
      for (const s of t.stairs) if (x >= s.x0 && x < s.x1 && y >= s.y0 && y < s.y1) {
        const k = s.dir === 'x' ? (x - s.x0) / (s.x1 - s.x0) : (y - s.y0) / (s.y1 - s.y0); // 0 at the tier edge, 1 at the floor
        return t.z * (1 - DD.clamp(k, 0, 1));
      }
    }
    return 0;
  };
  function inTierCut(t, x, y) { return t.cut && x >= t.cut.x0 && y >= t.cut.y0; }
  W.elevRect = (o) => W.elevAt(o.x + o.w / 2, o.y + o.h / 2);
  W.levelOf = (x, y) => (W.elevAt(x, y) > 0 ? 1 : 0);
  const onStairs = (x, y) => !!stairAt(x, y, 0.2);

  function stairAt(x, y, m) { for (const t of W.tiers) for (const s of t.stairs) if (x >= s.x0 - m && x < s.x1 + m && y >= s.y0 - m && y < s.y1 + m) return s; return null; }
  // Chasing AIs call this: when the target is on the other level, walk into the nearest flight of stairs, then out the far end.
  W.steer = function (e, ang, tx, ty) {
    if (W.tiers.length) {
      const tl = W.levelOf(tx, ty), here = stairAt(e.x, e.y, 0.15);
      let wp = null;
      if (here) {
        if (!stairAt(tx, ty, 0.3)) { // climbing (target up) or descending: leave by the end that is on the target's level
          const up = tl === 1, mx = (here.x0 + here.x1) / 2, my = (here.y0 + here.y1) / 2;
          wp = here.dir === 'x' ? [up ? here.x0 - 0.8 : here.x1 + 0.8, my] : [mx, up ? here.y0 - 0.8 : here.y1 + 0.8];
        }
      } else if (W.levelOf(e.x, e.y) !== tl) {
        const down = W.levelOf(e.x, e.y) === 0; let bd = 1e9;
        for (const t of W.tiers) for (const s of t.stairs) {
          const mx = (s.x0 + s.x1) / 2, my = (s.y0 + s.y1) / 2;
          // entry point just inside the flight, on our own level's end
          const p = s.dir === 'x' ? [down ? s.x1 - 0.35 : s.x0 + 0.35, my] : [mx, down ? s.y1 - 0.35 : s.y0 + 0.35];
          const d = Math.hypot(p[0] - e.x, p[1] - e.y) + Math.hypot(tx - mx, ty - my) * 0.6;
          if (d < bd) { bd = d; wp = p; }
        }
      }
      else if (tl === 1) { // up on the mezzanine but still standing in a stair gap: step back from the railing first
        for (const t of W.tiers) for (const s of t.stairs) {
          const mx = (s.x0 + s.x1) / 2, my = (s.y0 + s.y1) / 2, top = s.dir === 'x' ? [s.x0, my] : [mx, s.y0];
          if (Math.hypot(e.x - top[0], e.y - top[1]) < 1.3 && Math.hypot(tx - top[0], ty - top[1]) > 3) wp = s.dir === 'x' ? [s.x0 - 1.8, my] : [mx, s.y0 - 1.8];
        }
      }
      if (wp) ang = Math.atan2(wp[1] - e.y, wp[0] - e.x);
    }
    if (!W.tiers.length || Math.abs(W.elevAt(e.x, e.y) - W.elevAt(tx, ty)) < 8) { // same level: if furniture is in the way, follow the distance field round it
      e.navT = (e.navT || 0) - 0.016; if (e.navT <= 0) { e.navT = 0.2 + DD.rand() * 0.1; e.needNav = !lineFree(e.x, e.y, tx, ty); }
      if (e.needNav) { const a = W.navAngle(e.x, e.y); if (a !== null) return a; }
    }
    if (e.detourT > 0) ang += e.detour; // briefly side-step around whatever we bumped into
    return ang;
  };
  function lineFree(ax, ay, bx, by) { const d = Math.hypot(bx - ax, by - ay); if (d < 1.2) return true; for (let t = 0.2 / d; t < 1 - 0.6 / d; t += 0.3 / d) if (W.hitsObstacle(ax + (bx - ax) * t, ay + (by - ay) * t, 0.45)) return false; return true; }
  W.noteBlocked = function (e, blocked, dt) {
    if (e.detourT > 0) e.detourT -= dt;
    if (!blocked) { e.stuck = 0; return; }
    e.stuck = (e.stuck || 0) + dt;
    if (e.stuck > 0.35 && !(e.detourT > 0)) { e.detour = (DD.rand() < 0.5 ? -1 : 1) * DD.rr(0.9, 1.4); e.detourT = DD.rr(0.4, 0.8); e.stuck = 0; }
  };

  // security gates: sheet-10 turnstile units open for whoever walks up (turnstiles.js); painted ones run on a timer
  W.update = function (dt) {
    const P = DD.player, G = DD.game, fighting = DD.director.state === 'fight' || DD.director.state === 'clear';
    for (const o of W.obstacles) {
      if (o.kind === 'array' && fighting) { // broadcasting array: a sonic ring every few seconds while it stands
        o.pulseT -= dt;
        if (o.pulseT <= 0) { o.pulseT = DD.rr(5, 7); DD.hazards.add({ type: 'alarm', theme: 'sonic', x: o.x + o.w / 2, y: o.y + o.h / 2, r: 2.8, state: 'tele', tele: 1.2, t: 0, life: 1.8, tick: 0.5, tickT: 0, dmg: 1 }); DD.audio.play('alarm'); }
      }
    }
    if (DD.player && !DD.player.dead && DD.game.phase !== 'hub') W.navUpdate(dt, DD.player.x, DD.player.y);
    if (DD.turnstiles) DD.turnstiles.update(dt, W.obstacles);
    let any = false; for (const o of W.obstacles) if (o.gate && !o.ts) { any = true; break; }
    if (!any) return;
    W.gateT += dt;
    const cyc = 7, openNow = (W.gateT % cyc) > cyc * 0.55;
    if (openNow !== W.gatesOpen) { W.gatesOpen = openNow; for (const o of W.obstacles) if (o.gate && !o.ts) o.open = openNow; if (DD.audio) DD.audio.play('ui'); }
  };

  const solid = (o) => !o.open;

  // Push a circle entity (needs x, y, r) out of walls and obstacles. Returns true if anything pushed back.
  W.resolve = function (e) {
    let blocked = false;
    const r = e.r, m = W.edge;
    if (e.x < r + m) { e.x = r + m; blocked = true; }
    if (e.y < r + m) { e.y = r + m; blocked = true; }
    if (e.x > W.w - r - m) { e.x = W.w - r - m; blocked = true; }
    if (e.y > W.h - r - m) { e.y = W.h - r - m; blocked = true; }
    for (const o of W.obstacles) {
      if (!solid(o)) continue;
      const px = DD.clamp(e.x, o.x, o.x + o.w), py = DD.clamp(e.y, o.y, o.y + o.h);
      const dx = e.x - px, dy = e.y - py, d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      blocked = true;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), p = r - d; e.x += (dx / d) * p; e.y += (dy / d) * p; }
      else {
        // centre inside the rect: leave by the nearest side that stays inside the map (never out through the edge into the void)
        const BIG = 1e9, l = o.x - r >= m ? e.x - o.x : BIG, rt = o.x + o.w + r <= W.w - m ? o.x + o.w - e.x : BIG, t = o.y - r >= m ? e.y - o.y : BIG, b = o.y + o.h + r <= W.h - m ? o.y + o.h - e.y : BIG, mn = Math.min(l, rt, t, b);
        if (mn === BIG) { /* boxed in on every side: leave it to W.unstick */ } else if (mn === l) e.x = o.x - r; else if (mn === rt) e.x = o.x + o.w + r; else if (mn === t) e.y = o.y - r; else e.y = o.y + o.h + r;
      }
    }
    e.x = DD.clamp(e.x, 0, W.w); e.y = DD.clamp(e.y, 0, W.h);
    return blocked;
  };
  // an entity whose centre sits inside solid ground (spawned or shoved into the void blocks): the nearest free, reachable spot
  W.unstick = function (e) {
    for (let d = 0.5; d < 14; d += 0.5) for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d;
      if (x > 1 && y > 1 && x < W.w - 1 && y < W.h - 1 && !W.hitsObstacle(x, y, 0.5) && W.reachAt(x, y)) { e.x = x; e.y = y; return true; }
    }
    return false;
  };

  // ── destructible obstacles ───────────────────────────────────────────────
  W.obstacleAt = function (x, y, r) {
    for (const o of W.obstacles) {
      if (!solid(o)) continue;
      const px = DD.clamp(x, o.x, o.x + o.w), py = DD.clamp(y, o.y, o.y + o.h);
      if ((x - px) * (x - px) + (y - py) * (y - py) < r * r) return o;
    }
    return null;
  };
  const isGlass = (o) => o.kind === 'pod' || o.kind === 'glasswall';
  // a set piece's painted doorway by id (DD.setArt[set].doors): the sheet-16 door art fitted onto it
  W.setDoor = function (id) { const A = W.def && W.def.set && DD.setArt && DD.setArt[W.def.set]; return (A && id && (A.doors || []).find((d) => d.id === id)) || null; };
  W.breakObstacle = function (o) {
    const i = W.obstacles.indexOf(o); if (i < 0) return;
    if (o.done) { o.art = o.done; o.done = null; o.brk = false; o.spark = false; o.spent = true; } // an interactive swaps to its done art and stays
    else W.obstacles.splice(i, 1);
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2, F = DD.fx, glass = isGlass(o);
    F.addShake(glass ? 6 : 4); F.addHitstop(0.04);
    F.decal(glass ? 'glass' : 'debris', cx, cy, Math.max(o.w, o.h) * 0.8, glass ? '#b8dcf0' : '#c9c4b4');
    const n = glass ? 26 : 14;
    for (let k = 0; k < n; k++) F.spark(cx + DD.rr(-o.w / 2, o.w / 2) * 0.8, cy + DD.rr(-o.h / 2, o.h / 2) * 0.8, glass ? (k % 3 ? '#cfeaff' : '#ffffff') : (k % 2 ? '#f2eee2' : '#9a8a70'), 1, glass ? 9 : 6, DD.rr(0.35, 0.8), DD.rr(8, (o.z || 40) * 0.8));
    F.ring(cx, cy, 0.3, glass ? 2.4 : 1.6, glass ? '#cfeaff' : '#d8c9a8', 0.35, 4);
    F.puff(cx, cy, glass ? '#9fc4dc' : '#8a7a6a', 8, 4, 0.5, 8);
    DD.audio.play(glass ? 'crit' : 'slam');
    if (o.fx && DD.live) DD.live.propBreak(o, cx, cy);
    if (DD.props) DD.props.onBreak(o, cx, cy); // wreck sprites, paper storm
    if (o.cash) { DD.player.sev += o.cash; F.float(cx, cy - 0.5, '+$' + o.cash, '#ffd35a', 15); } // a looted rack pays out
    if (DD.live) DD.live.blast(cx, cy, 2.6, 5);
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
    if (DD.props && o.hp > 0) DD.props.onHurt(o);
    DD.fx.spark(o.x + o.w / 2, o.y + o.h / 2, isGlass(o) ? '#cfeaff' : '#e8e4d6', 4, 6, 0.3, (o.z || 40) * 0.5);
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
  // a doorway in a back wall: wall 'a' is the y = 0 plane, 'b' the x = 0 plane; t = tiles along it.
  // x, y = where you stand to use it (just past the 1-tile baseboard strip); rect = floor kept clear in front.
  // height (px) the back wall stands on: a mezzanine that runs the full length of a wall lifts the wall onto it
  // (floor 3), so the wall, its decor and any door on it keep their full height above the floor you walk on
  W.wallBase = function (wall) {
    for (const t of W.tiers) {
      if (wall === 'a' && t.y0 <= 0 && t.x0 <= 0 && t.x1 >= W.w) return t.z;
      if (wall === 'b' && t.x0 <= 0 && t.y0 <= 0 && t.y1 >= W.h) return t.z;
    }
    return 0;
  };
  // a door at wall position t is usable if the floor in front of it is level with the wall's base (not on stairs)
  W.wallLevel = function (wall, t) {
    const s = W.wallSpot(wall, t), z = W.wallBase(wall), dx = wall === 'b' ? 1 : 0, dy = wall === 'a' ? 1 : 0;
    return W.elevAt(s.x, s.y) === z && W.elevAt(s.x + dx, s.y + dy) === z && W.elevAt(s.x - dy * 1.1, s.y - dx * 1.1) === z && W.elevAt(s.x + dy * 1.1, s.y + dx * 1.1) === z;
  };
  W.wallSpot = function (wall, t) {
    return wall === 'a' ? { wall, t, x: t, y: 2.05, rect: { x: t - 1.1, y: 0, w: 2.2, h: 2.6 } } : { wall, t, x: 2.05, y: t, rect: { x: 0, y: t - 1.1, w: 2.6, h: 2.2 } };
  };
  // where a room's exit is: a wall door ({wall, t}) or a spot on the floor ({cx, cy} from the centre)
  W.exitFrom = function (e, label, door) {
    if (e.x !== undefined) return { x: e.x, y: e.y, r: 1.0, t: 0, in: 0, label, door: door || 'exit', abs: true };
    if (e.wall) { const s = W.wallSpot(e.wall, e.t); return { x: s.x, y: s.y, r: 1.0, t: 0, in: 0, label, wall: s.wall, wt: s.t, door: door || 'elevator' }; }
    return { x: W.w / 2 + e.cx, y: W.h / 2 + e.cy, r: 1.2, t: 0, in: 0, label };
  };
  // can a body of radius r walk from a to b? Flood fill on a half-tile grid (tiers count as walkable; stairs connect them)
  W.reachable = function (ax, ay, bx, by, r) {
    const s = 0.5, gw = Math.ceil(W.w / s), gh = Math.ceil(W.h / s), seen = new Uint8Array(gw * gh), rr = r || 0.4;
    const cell = (x, y) => [Math.floor(x / s), Math.floor(y / s)], [tx, ty] = cell(bx, by);
    const ok = (i, j) => i >= 0 && j >= 0 && i < gw && j < gh && !W.hitsObstacle((i + 0.5) * s, (j + 0.5) * s, rr);
    let [sx0, sy0] = cell(ax, ay);
    // the start cell's centre can sit in furniture even when the start point is free (mirrored bullpen spawn): begin from
    // the nearest free cell within a tile instead of reporting everything unreachable
    if (!ok(sx0, sy0)) { let f = null; for (let d = 1; d <= 2 && !f; d++) for (let di = -d; di <= d && !f; di++) for (let dj = -d; dj <= d && !f; dj++) if (ok(sx0 + di, sy0 + dj)) f = [sx0 + di, sy0 + dj]; if (!f) return false; [sx0, sy0] = f; }
    const q = [sx0 + sy0 * gw]; seen[q[0]] = 1;
    while (q.length) {
      const c = q.pop(), i = c % gw, j = (c - i) / gw;
      if (Math.abs(i - tx) <= 1 && Math.abs(j - ty) <= 1) return true;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, nj = j + dj, n = ni + nj * gw; if (!seen[n] && ok(ni, nj)) { seen[n] = 1; q.push(n); } }
    }
    return false;
  };
  // ── placement tidy (tools/qa/layout.js checks the result) ──────────────────────────────────────────────
  // 1. wall furniture within half a tile of a back wall sits flush against it (a sliver gap reads as floating in iso).
  // 2. squeeze lanes: a gap between two fixtures that the player body just fits through (2r .. 2r+0.45) jams crowds
  //    and snags the player on diagonals. The smaller movable piece is nudged to open the lane to 2r+0.55, or, if
  //    that would collide, pushed flush to close it.
  const WALL_FURN = /cabinet|vending|cooler|server|rack|pigeonhole|shelf|bookcase|copier|printer|counter|burgerjoint|conveyor|board|filer/;
  const MOVABLE = /plant|palm|swivel|chair|filer|cooler|bin|box|parcel|pallet|cart|cabinet|printer|copier|sofa|npc|stack|diner|shredder/;
  function tidy() {
    const m = W.edge, r = (DD.DATA.player && DD.DATA.player.radius) || 0.4, d = 2 * r;
    const nm = (o) => o.spr || o.kind || '', solid = (o) => o.kind !== 'rug' && !o.gate;
    const fits = (o, x, y) => x >= m && y >= m && x + o.w <= W.w - m && y + o.h <= W.h - m && !W.obstacles.some((q) => q !== o && solid(q) && x < q.x + q.w + 0.05 && x + o.w > q.x - 0.05 && y < q.y + q.h + 0.05 && y + o.h > q.y - 0.05);
    for (const o of W.obstacles) {
      if (!solid(o) || !WALL_FURN.test(nm(o))) continue;
      const gb = o.x - m, ga = o.y - m;
      if (gb > 0.02 && gb < 0.5 && gb <= ga && fits(o, m, o.y)) o.x = m;
      else if (ga > 0.02 && ga < 0.5 && fits(o, o.x, m)) o.y = m;
    }
    for (let pass = 0; pass < 2; pass++) for (const o of W.obstacles) for (const q of W.obstacles) {
      if (o === q || !solid(o) || !solid(q)) continue;
      const gx = Math.max(q.x - (o.x + o.w), o.x - (q.x + q.w)), gy = Math.max(q.y - (o.y + o.h), o.y - (q.y + q.h));
      if (gx > 0 && gy > 0) continue;                               // diagonal neighbours: no lane between them
      const g = Math.max(gx, gy); if (g < d || g >= d + 0.45) continue;
      const mv = MOVABLE.test(nm(q)) && (!MOVABLE.test(nm(o)) || q.w * q.h <= o.w * o.h) ? q : MOVABLE.test(nm(o)) ? o : null;
      if (!mv) continue;
      const other = mv === o ? q : o, onX = gx >= gy, sgn = onX ? Math.sign(mv.x - other.x) : Math.sign(mv.y - other.y), push = d + 0.55 - g, pull = -(g - 0.07); // pull stops 0.07 short: fits() keeps a 0.05 clearance, so a true flush pull never fit
      for (const dlt of [push, pull]) {
        const nx = onX ? mv.x + sgn * dlt : mv.x, ny = onX ? mv.y : mv.y + sgn * dlt;
        if (fits(mv, nx, ny)) { mv.x = nx; mv.y = ny; break; }
      }
    }
  }
  W.hitsObstacle = function (x, y, r) {
    const m = W.edge;
    if (x < r + m || y < r + m || x > W.w - r - m || y > W.h - r - m) return true;
    for (const o of W.obstacles) {
      if (!solid(o)) continue;
      const px = DD.clamp(x, o.x, o.x + o.w), py = DD.clamp(y, o.y, o.y + o.h);
      if ((x - px) * (x - px) + (y - py) * (y - py) < r * r) return true;
    }
    return false;
  };

  W.randomFreePoint = function (minFrom, margin, from) {
    for (let i = 0; i < 60; i++) {
      const x = DD.rr(margin, W.w - margin), y = DD.rr(margin, W.h - margin);
      if (W.hitsObstacle(x, y, 0.9) || onStairs(x, y) || !W.reachAt(x, y)) continue; // never into a sealed pocket
      if (from && Math.hypot(x - from.x, y - from.y) < minFrom) continue;
      return { x, y };
    }
    for (let i = 0; i < 40; i++) { // nothing fit the rules: any reachable free spot beats the (possibly solid) map centre
      const x = DD.rr(margin, W.w - margin), y = DD.rr(margin, W.h - margin);
      if (!W.hitsObstacle(x, y, 0.5) && W.reachAt(x, y)) return { x, y };
    }
    return { x: W.w / 2, y: W.h / 2 };
  };
})();
