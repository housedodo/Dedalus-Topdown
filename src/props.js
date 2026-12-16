/* props.js — interactive office props placed on every combat floor (floors[].props in data.js):
 *   • Swivel chairs  — solid. Any melee hit or a dash kicks them; they roll, spin, bounce off walls and bowl through
 *                      enemies (damage scales with speed, 3+ pins in one roll = STRIKE!). Chairs knock other chairs on.
 *   • Water coolers  — [F] drink once for +1 HP (+ Coffee Club ranks), or smash (3 HP) into a slip puddle: anyone on it
 *                      slides, enemies running through it can fall over. Water shorts out nearby servers.
 *   • Filing cabinets — destructible cover (6 HP, 9 HP for the tall one). They block movement and bullets, dent at half
 *                      HP and burst into a paper storm (with a little Budget in the drawers) when they go.
 * Everything here is an entry in DD.world.obstacles so collision, bullets and depth sorting just work; o.draw lets
 * render.js hand the drawing back to this file. Wrecks are floor sprites with no collision.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const PR = (DD.props = { wrecks: [] });
  const CHAIRS = ['swivel_a', 'swivel_b', 'swivel_c'];
  const KICK = { light: 9, heavy: 14, dash: 8 }; // tiles/s given to a chair
  const FRICTION = 2.6;                            // speed lost per second (x speed)

  const foot = (k) => DD.world.footprint(k, false);
  const ctr = (o) => [o.x + o.w / 2, o.y + o.h / 2];

  PR.reset = function () { PR.wrecks.length = 0; };

  // ── placement ────────────────────────────────────────────────────────────
  function free(W, x, y, w, h, pad) {
    if (x < 1.6 || y < 1.6 || x + w > W.w - 1.6 || y + h > W.h - 1.6) return false;
    for (const o of W.obstacles) if (x < o.x + o.w + pad && x + w > o.x - pad && y < o.y + o.h + pad && y + h > o.y - pad) return false;
    for (const h2 of DD.hazards.list) if (Math.hypot(x + w / 2 - h2.x, y + h / 2 - h2.y) < (h2.r || 1) + pad) return false;
    if (W.elevAt(x + w / 2, y + h / 2) > 0) return false;
    for (const t of W.tiers) for (const s of t.stairs) if (x < s.x1 + 0.8 && x + w > s.x0 - 0.8 && y < s.y1 + 0.8 && y + h > s.y0 - 0.8) return false;
    return true;
  }
  function place(W, key, near, pad, spawnClear) {
    const f = foot(key), P = DD.player;
    for (let i = 0; i < 160; i++) {
      let x, y;
      if (near && i < 110) { // next to existing furniture: chairs by desks, cabinets along partitions
        const o = DD.pick(W.obstacles); if (!o || o.prop) continue;
        const side = Math.floor(DD.rand() * 4);
        x = side === 0 ? o.x - f.w - 0.15 : side === 1 ? o.x + o.w + 0.15 : o.x + DD.rand() * Math.max(0.1, o.w - f.w);
        y = side === 2 ? o.y - f.h - 0.15 : side === 3 ? o.y + o.h + 0.15 : o.y + DD.rand() * Math.max(0.1, o.h - f.h);
      } else { x = DD.rr(2, W.w - 2 - f.w); y = DD.rr(2, W.h - 2 - f.h); }
      if (!free(W, x, y, f.w, f.h, pad)) continue;
      if (Math.hypot(x + f.w / 2 - P.x, y + f.h / 2 - P.y) < spawnClear) continue;
      return { x, y, w: f.w, h: f.h };
    }
    return null;
  }
  const base = (spot, extra) => Object.assign({ kind: 'sprite', flip: false, x: spot.x, y: spot.y, w: spot.w, h: spot.h, z: 40, brk: false, hp: 0, maxHp: 0, hitT: -9, v: DD.rand(), zb: 0, prop: true }, extra);
  const roll = (r) => (r ? r[0] + Math.floor(DD.rand() * (r[1] - r[0] + 1)) : 0);

  PR.spawnFloor = function (def) {
    PR.reset();
    const W = DD.world, cfg = def.props; if (!cfg) return;
    for (let i = 0, n = roll(cfg.chairs); i < n; i++) {
      const key = DD.pick(CHAIRS), s = place(W, key, true, 0.35, 2.2); if (!s) continue;
      const o = base(s, { spr: key, chair: true, vx: 0, vy: 0, spin: 0, wob: 0, kicked: null, pins: 0, z: 30 }); o.draw = drawChair; W.obstacles.push(o);
    }
    for (let i = 0, n = roll(cfg.coolers); i < n; i++) {
      const s = place(W, 'wcooler', true, 0.9, 3); if (!s) continue;
      if (W.obstacles.some((o) => /cooler/.test(o.spr || '') && Math.hypot(o.x + o.w / 2 - (s.x + s.w / 2), o.y + o.h / 2 - (s.y + s.h / 2)) < 2.8)) continue; // two [F] DRINK prompts would overlap
      W.obstacles.push(base(s, { spr: 'wcooler', cooler: true, brk: true, hp: 3, maxHp: 3, fx: 'puddle', z: 60 }));
    }
    for (let i = 0, n = roll(cfg.cabinets); i < n; i++) {
      const tall = DD.rand() < 0.5, key = tall ? 'filer_tall' : 'filer', s = place(W, key, true, 0.7, 3); if (!s) continue;
      W.obstacles.push(base(s, { spr: key, cabinet: true, brk: true, hp: tall ? 9 : 6, maxHp: tall ? 9 : 6, fx: 'paperstorm', z: tall ? 70 : 46 }));
    }
    unseal(W);
  };
  // random props must never wall off a corner (layout QA found filing cabinets / chairs closing a gap between fixed
  // furniture). Flood the floor from the player spawn; any random prop touching a sealed pocket is removed.
  function unseal(W) {
    const s = 0.5, gw = Math.ceil(W.w / s), gh = Math.ceil(W.h / s), r = (DD.DATA.player && DD.DATA.player.radius) || 0.32;
    for (let pass = 0; pass < 3; pass++) {
      const free = new Uint8Array(gw * gh), seen = new Uint8Array(gw * gh);
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) free[i + j * gw] = W.hitsObstacle((i + 0.5) * s, (j + 0.5) * s, r) ? 0 : 1;
      let st = -1; const cx = Math.floor(W.w / 2 / s), cy = Math.floor((W.h / 2 + 5) / s);
      for (let d = 0; d < 8 && st < 0; d++) for (let a = -d; a <= d && st < 0; a++) for (let c = -d; c <= d && st < 0; c++) { const k = cx + a + (cy + c) * gw; if (free[k]) st = k; }
      if (st < 0) return;
      const q = [st]; seen[st] = 1;
      while (q.length) { const k = q.pop(), i = k % gw, j = (k - i) / gw; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + a, nj = j + c, n = ni + nj * gw; if (ni >= 0 && nj >= 0 && ni < gw && nj < gh && free[n] && !seen[n]) { seen[n] = 1; q.push(n); } } }
      const sealed = []; for (let k = 0; k < free.length; k++) if (free[k] && !seen[k]) sealed.push([(k % gw + 0.5) * s, (Math.floor(k / gw) + 0.5) * s]);
      if (!sealed.length) return;
      const near = (o, x, y) => x > o.x - 1.2 && x < o.x + o.w + 1.2 && y > o.y - 1.2 && y < o.y + o.h + 1.2;
      const drop = W.obstacles.filter((o) => o.prop && sealed.some(([x, y]) => near(o, x, y)));
      if (!drop.length) return; // sealed by fixed furniture: that's the layout audit's job
      W.obstacles = W.obstacles.filter((o) => drop.indexOf(o) < 0);
    }
  }

  // ── chairs ───────────────────────────────────────────────────────────────
  // kick a chair along ang; src 'light' | 'heavy' | 'dash'. Returns true if it moved.
  PR.kick = function (o, ang, src) {
    const sp = KICK[src] || 9;
    o.vx = Math.cos(ang) * sp; o.vy = Math.sin(ang) * sp; o.spinV = (DD.rand() < 0.5 ? -1 : 1) * DD.rr(10, 16); o.kicked = new Set(); o.pins = 0;
    const c = ctr(o); DD.fx.puff(c[0], c[1], '#c9c2b0', 5, 2, 0.4, 6); DD.audio.play(src === 'heavy' ? 'heavy' : 'block'); DD.fx.addShake(2);
    if (src === 'heavy') DD.fx.callout('fx_whack', c[0], c[1], 0.6, 'KICK!');
    return true;
  };
  // chairs within a melee swing (player.js calls this from meleeHit)
  PR.swingHits = function (P, a, hitSet) {
    for (const o of DD.world.obstacles) {
      if (!o.chair || hitSet.has(o)) continue;
      const px = DD.clamp(P.x, o.x, o.x + o.w), py = DD.clamp(P.y, o.y, o.y + o.h), d = Math.hypot(px - P.x, py - P.y);
      if (d > a.range + 0.3 || (d > 0.3 && Math.abs(DD.angleDiff(P.atkAng, Math.atan2(py - P.y, px - P.x))) > a.arc / 2 + 0.6)) continue;
      hitSet.add(o); PR.kick(o, P.atkAng, a.kind === 'heavy' ? 'heavy' : 'light');
    }
  };
  PR.dashHits = function (P, hitSet) {
    for (const o of DD.world.obstacles) {
      if (!o.chair || hitSet.has(o)) continue;
      const px = DD.clamp(P.x, o.x, o.x + o.w), py = DD.clamp(P.y, o.y, o.y + o.h);
      if (Math.hypot(px - P.x, py - P.y) < P.r + 0.25) { hitSet.add(o); PR.kick(o, P.dashDir, 'dash'); }
    }
  };
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  function moveChair(o, dt) {
    const W = DD.world, sp = Math.hypot(o.vx, o.vy);
    if (sp < 0.4) { o.vx = o.vy = 0; o.kicked = null; return; }
    const steps = Math.ceil(sp * dt / 0.12);
    for (let s = 0; s < steps; s++) {
      const h = dt / steps;
      for (const axis of ['x', 'y']) {
        const v = axis === 'x' ? o.vx : o.vy; if (!v) continue;
        o[axis] += v * h;
        const lim = axis === 'x' ? W.w : W.h, size = axis === 'x' ? o.w : o.h;
        let bump = null;
        if (o[axis] < W.edge || o[axis] + size > lim - W.edge) bump = 'wall';
        else for (const q of W.obstacles) if (q !== o && !q.open && overlap(o, q)) { bump = q; break; }
        if (!bump) continue;
        o[axis] -= v * h;
        if (bump !== 'wall' && bump.chair) { // bowling: hand most of the speed to the chair we hit
          if (axis === 'x') { bump.vx += o.vx * 0.85; bump.vy += o.vy * 0.4; } else { bump.vy += o.vy * 0.85; bump.vx += o.vx * 0.4; }
          bump.spinV = -(o.spinV || 10); bump.kicked = new Set(); bump.pins = 0;
          o.vx *= 0.25; o.vy *= 0.25; DD.audio.play('block');
        } else {
          if (axis === 'x') o.vx = -o.vx * 0.5; else o.vy = -o.vy * 0.5;
          if (bump !== 'wall' && bump.brk && sp > 6) W.hurtObstacle(bump, 1);
          if (sp > 5) { const c = ctr(o); DD.fx.spark(c[0], c[1], '#e8e4d6', 4, 4, 0.25, 14); DD.audio.play('hit'); DD.fx.addShake(1.5); }
        }
      }
    }
    // pins: enemies in the chair's path take a hit scaled by speed, get shoved and spun around
    const c = ctr(o), r = Math.max(o.w, o.h) * 0.55;
    for (const e of DD.enemies.list) {
      if (e.dead || e.spawnT > 0 || (o.kicked && o.kicked.has(e)) || Math.hypot(e.x - c[0], e.y - c[1]) > r + e.r) continue;
      if (o.kicked) o.kicked.add(e);
      const sp2 = Math.hypot(o.vx, o.vy), ang = Math.atan2(o.vy, o.vx);
      DD.combat.playerHit(e, Math.max(1, Math.round(sp2 / 5)), { kb: 1.2, ang, poise: 3, stagger: 0.7, hitstop: 0.05, shake: 2, callout: 'thud' });
      o.vx *= 0.8; o.vy *= 0.8; o.pins++;
      if (o.pins === 3) { DD.fx.callout('fx_whack', c[0], c[1], 1.1, 'STRIKE!'); DD.fx.addShake(5); DD.audio.play('crit'); }
    }
    const k = Math.max(0, 1 - FRICTION * dt); o.vx *= k; o.vy *= k;
    o.spin += (o.spinV || 0) * dt * Math.min(1, sp / 6);
    if (DD.rand() < dt * sp * 0.6) DD.fx.puff(c[0], c[1], '#b8b0a0', 1, 1, 0.3, 4);
  }

  // ── coolers + cabinets ───────────────────────────────────────────────────
  PR.onHurt = function (o) { // world.hurtObstacle → dented sprites
    if (o.cooler && o.hp > 0 && o.hp < o.maxHp) o.spr = 'wcooler_cr';
    if (o.cabinet && o.hp > 0 && o.hp <= o.maxHp / 2 && o.spr !== 'filer_dmg') { o.spr = 'filer_dmg'; const c = ctr(o); DD.fx.paper(c[0], c[1], 4, 40); }
  };
  PR.onBreak = function (o, cx, cy) { // world.breakObstacle → wreck sprite + what the prop does
    if (o.cooler) { PR.wrecks.push({ key: 'cooler_wreck', x: o.x + o.w, y: o.y + o.h, t: 0 }); return; }
    if (o.cabinet) {
      PR.wrecks.push({ key: 'cab_burst', x: o.x + o.w, y: o.y + o.h, t: 0 });
      DD.fx.paper(cx, cy, 26, 50); DD.live.blast(cx, cy, 4, 8); DD.fx.float(cx, cy, 'PAPER STORM', '#f4f0e4', 15);
      for (const e of DD.enemies.list) if (!e.dead && e.spawnT <= 0 && Math.hypot(e.x - cx, e.y - cy) < 2.2 + e.r) { e.slowT = 1.6; e.slowAmt = 0.4; DD.combat.damageEnemy(e, 1, { kb: 0.6, ang: Math.atan2(e.y - cy, e.x - cx), poise: 2, paper: 4 }); }
      const cash = 3 + Math.floor(DD.rand() * 5); DD.player.sev += cash; DD.fx.float(cx, cy - 0.5, '+$' + cash, '#ffd35a', 15);
    }
  };

  PR.update = function (dt) {
    for (const o of DD.world.obstacles) if (o.chair && (o.vx || o.vy)) moveChair(o, dt);
    for (const w of PR.wrecks) w.t += dt;
  };

  // ── drawing (called by render.js through o.draw) ─────────────────────────
  function drawChair(g, o) {
    const im = DD.render.uim('chair_spin'), sp = Math.hypot(o.vx || 0, o.vy || 0), iso = DD.iso;
    const fx = iso.sx(o.x + o.w, o.y + o.h), fy = iso.sy(o.x + o.w, o.y + o.h);
    if (sp > 2.5 && im) { // rolling: the spinning-chair frame, wobbling about its post
      g.save(); g.translate(Math.round(fx - o.w * 16), Math.round(fy - 6)); g.rotate(Math.sin(o.spin) * 0.18);
      g.drawImage(im, -im.width / 2, -im.height, im.width, im.height); g.restore();
      return;
    }
    const spr = DD.decor.sprite(o.spr); if (!spr || !spr.img.width) return;
    g.save(); g.translate(Math.round(fx), Math.round(fy));
    if (Math.cos(o.spin || 0) < 0) g.scale(-1, 1); // the chair stays facing where it stopped spinning
    g.drawImage(spr.img, -Math.round(spr.d.ax), -spr.d.ay); g.restore();
  }
  PR.drawWreck = function (g, w) {
    const im = DD.render.uim(w.key); if (!im) return;
    const x = DD.iso.sx(w.x, w.y), y = DD.iso.sy(w.x, w.y);
    g.drawImage(im, Math.round(x - im.width * 0.62), Math.round(y - im.height + 4));
  };
})();
