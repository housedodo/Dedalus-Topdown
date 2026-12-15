/* main.js — game flow + loop. Owns the state machine:
 *   title → run ⇄ (reward → blueprint) → run … → dead
 * and the Director, which turns a floor's wave data into spawns.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const D = () => DD.DATA;
  const G = (DD.game = { state: 'title', time: 0, floorN: 1, heat: 0, bp: null, runStats: { kills: 0, sev: 0 }, timeScale: 1, floorLabel: '', waveLabel: '' });
  const dir = (DD.director = { state: 'idle', wave: -1, queue: [], markers: [], t: 0, idle: 0, relT: 0 });
  const STEP = 1 / 120;

  // ── Director: waves ──────────────────────────────────────────────────────
  function threatScale() {
    return (1 + D().run.threatPerDepth * (G.floorN - 1)) * (1 + D().run.heatThreat * G.heat) * (1 + G.bp.threat) * DD.dev.threatMul;
  }
  function buildWave(w) {
    const list = w.fixed ? w.fixed.slice() : [];
    let budget = (w.budget || 0) * threatScale();
    const pool = Object.keys(w.pool || {}).map((id) => [id, w.pool[id]]);
    for (let guard = 0; budget > 0.5 && pool.length && guard < 80; guard++) {
      const ok = pool.filter((p) => D().enemies[p[0]].cost <= budget + 0.01);
      if (!ok.length) break;
      const id = DD.weighted(ok);
      list.push(id); budget -= D().enemies[id].cost;
    }
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(DD.rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  }
  dir.start = function (def) {
    dir.def = def; dir.wave = -1; dir.queue = []; dir.markers = []; dir.state = 'intro'; dir.t = 1.4; dir.idle = 0; dir.relT = 0;
    G.waveLabel = '';
  };
  function nextWave() {
    dir.wave++;
    if (dir.wave >= dir.def.waves.length) { dir.state = 'clear'; G.clearT = 0; DD.fx.float(DD.player.x, DD.player.y, 'FLOOR CLEARED', '#ffd35a', 26); heal(); G.placeExit(); return; }
    dir.queue = buildWave(dir.def.waves[dir.wave]); dir.state = 'fight'; dir.idle = 0;
    G.waveLabel = 'Wave ' + (dir.wave + 1) + ' / ' + dir.def.waves.length;
  }
  function heal() { const h = DD.player.stats.healOnClear; if (h > 0) { DD.player.hp = Math.min(DD.player.maxHp, DD.player.hp + h); DD.fx.float(DD.player.x, DD.player.y - 0.5, '+' + h + ' HP', '#9be08a', 18); } }
  function addMarker(id) {
    const p = DD.world.randomFreePoint(6, 2, DD.player);
    dir.markers.push({ id, x: p.x, y: p.y, t: 0.9, T: 0.9 }); DD.audio.play('spawn');
  }
  dir.update = function (dt) {
    if (dir.state === 'intro') { dir.t -= dt; if (dir.t <= 0) nextWave(); return; }
    if (dir.state === 'between') { dir.t -= dt; if (dir.t <= 0) nextWave(); return; }
    if (dir.state !== 'fight') return;
    const alive = DD.enemies.aliveCount() + dir.markers.length;
    if (dir.queue.length && alive < D().run.maxAlive) { dir.relT -= dt; if (dir.relT <= 0) { addMarker(dir.queue.shift()); dir.relT = 0.2; } }
    for (let i = dir.markers.length - 1; i >= 0; i--) {
      const m = dir.markers[i]; m.t -= dt;
      if (m.t <= 0) { DD.enemies.spawn(m.id, m.x, m.y); DD.fx.puff(m.x, m.y, '#8a7a6a', 6, 3, 0.4, 6); dir.markers.splice(i, 1); }
    }
    const nowAlive = DD.enemies.aliveCount() + dir.markers.length;
    if (!dir.queue.length && nowAlive === 0) { dir.state = 'between'; dir.t = 0.9; return; }
    if (!dir.queue.length && nowAlive <= 2 && dir.wave < dir.def.waves.length - 1) { // pressure: don't let the player stall on stragglers
      dir.idle += dt;
      if (dir.idle > 6) { dir.idle = 0; dir.state = 'between'; dir.t = 0; }
    } else dir.idle = 0;
  };

  // ── Flow ─────────────────────────────────────────────────────────────────
  G.newRun = function () {
    DD.player.bonusHp = 0; DD.player.reset(); DD.fx.reset(); DD.input.reset();
    D().weapon = 'letterOpener'; G.floorN = 1; G.heat = 0; G.bp = D().blueprints[0]; G.time = 0; G.timeScale = 1; G.runStats = { kills: 0, sev: 0 };
    G.loadFloor(); DD.audio.unlock(); DD.audio.play('ui');
  };

  G.placeExit = function () {
    const W = DD.world, P = DD.player; let best = null;
    for (let i = 0; i < 40; i++) {
      const p = W.randomFreePoint(0, 3, null), d = Math.hypot(p.x - P.x, p.y - P.y);
      if (W.hitsObstacle(p.x, p.y, 1.3) || DD.hazards.styxAt && DD.hazards.styxAt(p.x, p.y)) continue;
      if (!best || d > best.d) best = { x: p.x, y: p.y, d };
    }
    if (!best) best = { x: W.w / 2, y: W.h / 2, d: 0 };
    G.exit = { x: best.x, y: best.y, r: 1.2, t: 0, in: 0 };
    G.waveLabel = 'Floor clear — reach the exit';
    DD.ui.banner('EXIT OPEN', 'Find the glowing door to continue', 2200);
  };
  G.loadFloor = function () {
    G.exit = null;
    const defs = D().floors, def = defs[(G.floorN - 1) % defs.length], W = DD.world, P = DD.player;
    W.load(def, G.floorN, G.bp);
    DD.enemies.clear(); DD.combat.clear(); DD.hazards.reset(); DD.fx.reset(); DD.input.reset();
    P.x = W.w / 2; P.y = W.h / 2 + 5; P.state = 'free'; P.t = 0; P.atk = null; P.swing = null; P.trail.length = 0; P.charges = P.maxCharges(); P.invuln = 1; P.iframe = 0;
    W.resolve(P);
    DD.render.buildGround(); DD.live.reset(W);
    dir.start(def);
    G.floorLabel = 'Floor ' + G.floorN + ' • ' + def.name;
    G.state = 'run'; G.clearT = 0; G.deadT = 0; G.timeScale = 1; G.floorStart = G.time;
    DD.ui.hide(); DD.ui.banner('FLOOR ' + G.floorN + ' — ' + def.name.toUpperCase(), def.blurb, 2600);
  };

  function rollPatents() {
    const owned = new Set(DD.player.boons.map((b) => b.id)), pool = D().boons.filter((b) => !owned.has(b.id));
    const boost = G.bp.rarityBoost + G.heat * 0.6, rw = D().rarityWeights, out = [];
    while (out.length < 3 && pool.length) {
      const w = pool.map((b) => [b, rw[b.rarity] * (b.rarity === 'common' ? Math.max(0.3, 1 - 0.25 * boost) : 1 + 0.5 * boost)]);
      const pick = DD.weighted(w);
      out.push(pick); pool.splice(pool.indexOf(pick), 1);
    }
    return out;
  }

  G.toReward = function () {
    G.state = 'reward';
    const choices = rollPatents();
    if (!choices.length) { G.toBlueprint(); return; }
    DD.ui.showReward(choices, (b) => { DD.player.addBoon(b); if (G.floorN % 2 === 0) G.toShop(); else G.toBlueprint(); });
  };

  // Stevie's Burger Joint: the lunch break, after every second floor
  G.toShop = function () {
    G.state = 'shop'; const D = D_(), P = DD.player, price = { common: 30, rare: 55, epic: 85 };
    const owned = new Set(P.boons.map((b) => b.id)), pool = D.boons.filter((b) => !owned.has(b.id)), stock = [];
    stock.push({ id: 'coffee', name: 'Classic Burger', slot: 'Meal', desc: 'Restores 4 HP.', cost: 15, repeat: true, buy: () => { P.hp = Math.min(P.maxHp, P.hp + 4); } });
    stock.push({ id: 'chair', name: 'Super-Size Combo', slot: 'Meal', desc: '+2 max HP (also heals 2). Comes with fries.', cost: 50, buy: () => { P.bonusHp = (P.bonusHp || 0) + 2; P.recompute(); } });
    for (let i = 0; i < 2 && pool.length; i++) { const b = DD.pick(pool); pool.splice(pool.indexOf(b), 1); stock.push({ id: 'b_' + b.id, name: b.name, slot: 'Daily special', tag: b.tag, rarity: b.rarity, desc: b.desc, cost: price[b.rarity] || 40, buy: () => P.addBoon(b) }); }
    for (const w of ['fireExtinguisher', 'ringBinder']) if (D.weapon !== w && DD.rand() < 0.9) stock.push({ id: 'w_' + w, name: D.weapons[w].name, slot: 'Behind the counter', desc: w === 'fireExtinguisher' ? 'Slow, heavy hits and big knockback.' : 'Very fast combos, lighter hits.', cost: 60, buy: () => { D.weapon = w; DD.fx.float(P.x, P.y, 'Equipped: ' + D.weapons[w].name, '#ffd35a', 16); } });
    if (D.weapon !== 'letterOpener') stock.push({ id: 'w_lo', name: D.weapons.letterOpener.name, slot: 'Behind the counter', desc: 'The balanced classic.', cost: 20, buy: () => { D.weapon = 'letterOpener'; } });
    DD.ui.showShop({ stock, onLeave: () => G.toBlueprint() });
  };
  const D_ = () => DD.DATA;

  G.toBlueprint = function () {
    G.state = 'blueprint';
    const opts = D().blueprints.slice(); for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(DD.rand() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    DD.ui.showBlueprint({
      line: DD.pick(D().daedalusLines), options: opts.slice(0, 2),
      onChoose: (bp) => { G.bp = bp; G.floorN++; G.loadFloor(); },
    });
  };

  G.onPlayerDeath = function () { G.deadT = 1.3; G.timeScale = 0.3; DD.fx.addShake(14); };
  G.skipFloor = function () { for (const e of DD.enemies.list) e.dead = true; dir.queue = []; dir.markers = []; dir.wave = dir.def.waves.length - 1; dir.state = 'between'; dir.t = 0; };
  G.pause = function (on) {
    if (on && G.state === 'run') { G.state = 'paused'; DD.ui.show('pause'); }
    else if (!on && G.state === 'paused') { G.state = 'run'; DD.ui.hide(); DD.input.reset(); }
  };

  // ── Simulation step (fixed 1/120 s) ──────────────────────────────────────
  function simStep(dt) {
    if (DD.fx.hitstop > 0) { DD.fx.hitstop -= dt; return; }
    G.time += dt;
    DD.player.update(dt);
    DD.enemies.update(dt);
    DD.combat.update(dt);
    DD.hazards.update(dt); DD.live.update(dt); DD.world.update(dt);
    dir.update(dt);
    DD.fx.update(dt);
    if (dir.state === 'clear' && G.state === 'run' && G.exit) { const X = G.exit, Pl = DD.player; X.t += dt; if (!Pl.dead && Math.hypot(Pl.x - X.x, Pl.y - X.y) < X.r) { X.in += dt; if (X.in > 0.35) { G.exit = null; G.toReward(); } } else X.in = Math.max(0, X.in - dt); }
    if (DD.player.dead && G.state === 'run') {
      G.deadT -= dt;
      if (G.deadT <= 0) { G.state = 'dead'; DD.ui.showDead({ floor: G.floorN, kills: G.runStats.kills, sev: G.runStats.sev, patents: DD.player.boons.length }); }
    }
  }

  // ── Camera ───────────────────────────────────────────────────────────────
  function updateCamera(dt, snap) {
    const P = DD.player, iso = DD.iso;
    const tx = P.x + Math.cos(P.aim) * 1.2, ty = P.y + Math.sin(P.aim) * 1.2;
    const k = snap ? 1 : 1 - Math.exp(-dt * 7);
    G.camX = (G.camX === undefined || snap) ? tx : G.camX + (tx - G.camX) * k;
    G.camY = (G.camY === undefined || snap) ? ty : G.camY + (ty - G.camY) * k;
    const sh = DD.fx.shake;
    iso.camSX = iso.sx(G.camX, G.camY) + (sh ? (Math.random() - 0.5) * sh * 2 : 0);
    iso.camSY = iso.sy(G.camX, G.camY) + (sh ? (Math.random() - 0.5) * sh * 2 : 0);
  }

  // ── Main loop ────────────────────────────────────────────────────────────
  let last = 0, acc = 0, fpsT = 0, fpsN = 0, fps = 0;
  function frame(ts) {
    const now = ts / 1000, real = Math.min(0.1, now - (last || now));
    last = now;
    fpsT += real; fpsN++;
    if (fpsT >= 0.5) { fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; G.fps = fps; }
    if (G.state === 'run') {
      acc += real * DD.dev.timeScale * G.timeScale;
      for (let n = 0; acc >= STEP && n < 16; n++) { simStep(STEP); acc -= STEP; }
      if (acc > STEP * 16) acc = 0;
    }
    DD.fx.updateReal(real);
    if (G.state !== 'title') updateCamera(real, false);
    DD.render.draw();
    DD.ui.update();
    if (DD.dev.update) DD.dev.update(fps);
    requestAnimationFrame(frame);
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.code === 'KeyP' || e.code === 'Escape') { if (G.state === 'run') G.pause(true); else if (G.state === 'paused') G.pause(false); }
    if (e.code === 'KeyM') { DD.audio.muted = !DD.audio.muted; }
  });

  DD.boot = function () {
    DD.render.init(document.getElementById('game'));
    DD.player.reset();
    // Show a lit-but-idle arena behind the title screen.
    G.bp = D().blueprints[0]; G.floorN = 1;
    DD.world.load(D().floors[0], 1, G.bp); DD.hazards.reset(); DD.render.buildGround();
    DD.player.x = DD.world.w / 2; DD.player.y = DD.world.h / 2 + 5; updateCamera(0, true);
    document.getElementById('btn-start').addEventListener('click', () => G.newRun());
    document.getElementById('btn-retry').addEventListener('click', () => G.newRun());
    document.getElementById('btn-resume').addEventListener('click', () => G.pause(false));
    document.getElementById('btn-quit').addEventListener('click', () => { G.state = 'title'; DD.ui.show('title'); });
    DD.ui.show('title');
    requestAnimationFrame(frame);
  };
})();
