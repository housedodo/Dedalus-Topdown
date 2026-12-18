/* main.js — game flow + loop. Owns the state machine:
 *   title → run[hub] (⇄ desk) → run[floor] → reward → run[breakroom] (⇄ shop) → blueprint → run[floor] … → dead → run[hub]
 *                                    └─ cleared: exit │ side door → run[side] (⇄ reward) → reward
 * G.state is the screen ('title','run','paused','reward','shop','desk','blueprint','dead','won'); G.phase says what 'run' is:
 * 'hub' = Sub-Basement Mailroom (hub.js), 'floor' = IN_FLOOR, 'side' = Supply Closet / Server Room (sideroom.js),
 * 'breakroom' = BREAKROOM_SHOP (breakroom.js).
 * The Director turns a floor's wave data into spawns:
 *   intro → fight ⇄ between → boss → clear(exit open): a floor ends when every enemy, its manager included, is down
 * The shift clock runs from floor start to exit-open. Past G.par it flips to MANDATORY OVERTIME (G.overtime).
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const D = () => DD.DATA;
  const G = (DD.game = { state: 'title', phase: 'floor', time: 0, floorN: 1, heat: 0, bp: null, runStats: { kills: 0, sev: 0, bosses: 0, underPar: 0 }, timeScale: 1, floorLabel: '', waveLabel: '',
    par: 0, overtime: false, clockOff: false, clockAt: 0, modThreat: 0, parMul: 1, bossHpMul: 0, modSev: 0, mods: [], slowT: 0 });
  const dir = (DD.director = { state: 'idle', wave: -1, queue: [], markers: [], t: 0, idle: 0, relT: 0 });
  const STEP = 1 / 120;

  // ── Director: waves ──────────────────────────────────────────────────────
  function threatScale() {
    return (1 + D().run.threatPerDepth * (G.floorN - 1)) * (1 + D().run.heatThreat * G.heat) * (1 + G.bp.threat) * (1 + (G.modThreat || 0)) * (1 + (G.reward && G.reward.room && D().roomTypes[G.reward.room] ? D().roomTypes[G.reward.room].threat || 0 : 0)) * DD.dev.threatMul;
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
  dir.buildWave = buildWave; // systems.js: Stay Late builds one more wave
  dir.start = function (def) {
    dir.def = def; dir.wave = -1; dir.queue = []; dir.markers = []; dir.state = 'intro'; dir.t = 1.4; dir.idle = 0; dir.relT = 0;
    dir.plan = def.waves.map(buildWave); // planned up front so the HUD can show TICKETS x / total
    G.waveLabel = ''; G.floorKills = 0; G.ticketGoal = dir.plan.reduce((n, l) => n + l.length, 0);
  };
  function nextWave() {
    dir.wave++;
    if (dir.wave >= dir.def.waves.length && G.phase === 'floor' && DD.sys.holdWaves()) { // All-Hands Meeting: the last wave goes round again
      dir.wave = dir.def.waves.length - 1; dir.plan[dir.wave] = buildWave(dir.def.waves[dir.wave]);
    }
    if (dir.wave >= dir.def.waves.length) {
      dir.state = 'clear'; G.clearT = 0; DD.fx.float(DD.player.x, DD.player.y, 'WAVES CLEARED', '#ffd35a', 26); heal();
      if (G.phase === 'side') { DD.sideroom.onWavesDone(); return; }
      G.floorDone();
      return;
    }
    dir.queue = dir.plan[dir.wave].slice(); dir.state = 'fight'; dir.idle = 0;
    DD.player.shield = DD.player.stats.waveShield;
    G.waveLabel = 'Wave ' + (dir.wave + 1) + ' / ' + dir.def.waves.length;
  }
  function heal() { const h = DD.player.stats.healOnClear; if (h > 0) { DD.player.hp = Math.min(DD.player.maxHp, DD.player.hp + h); DD.fx.float(DD.player.x, DD.player.y - 0.5, '+' + h + ' HP', '#9be08a', 18); } }
  function addMarker(id) {
    let p = DD.world.randomFreePoint(6, 2, DD.player);
    for (let i = 0; i < 6 && DD.world.tiers.length && DD.world.elevAt(p.x, p.y) > 0 && DD.rand() < 0.6; i++) p = DD.world.randomFreePoint(6, 2, DD.player); // most arrivals use the ground floor, a few take the mezzanine
    const T = G.overtime ? D().overtime.markerTime : 0.9;
    dir.markers.push({ id, x: p.x, y: p.y, t: T, T }); DD.audio.play('spawn');
  }
  function updateMarkers(dt) {
    for (let i = dir.markers.length - 1; i >= 0; i--) {
      const m = dir.markers[i]; m.t -= dt;
      if (m.t <= 0) { DD.enemies.spawn(m.id, m.x, m.y); DD.fx.puff(m.x, m.y, '#8a7a6a', 6, 3, 0.5, 6); dir.markers.splice(i, 1); }
    }
  }
  function reinforce(dt) { // MANDATORY OVERTIME: the building keeps sending people up
    const OT = D().overtime; if (!G.overtime || G.phase !== 'floor' || DD.sys.stayOn()) return; // Stay Late is one wave, not an endless one
    dir.otT = (dir.otT || 0) - dt;
    if (dir.otT <= 0) { dir.otT = OT.reinforceEvery; if (DD.enemies.aliveCount() + dir.markers.length < D().run.maxAlive + OT.extraAlive) addMarker(DD.pick(OT.reinforce)); }
  }
  dir.update = function (dt) {
    if (dir.state === 'intro') { dir.t -= dt; if (dir.t <= 0) nextWave(); return; }
    if (dir.state === 'between') { dir.t -= dt; if (dir.t <= 0) nextWave(); return; }
    if (dir.state === 'boss') { // the floor's manager; adds come from the boss AI, overtime still sends reinforcements
      reinforce(dt); updateMarkers(dt);
      if (!DD.bosses.alive()) { dir.t -= dt; if (dir.t <= 0) { G.bossBeaten = true; dir.state = 'clear'; heal(); G.placeExit(); } } else dir.t = 1.8;
      return;
    }
    if (dir.state !== 'fight') return;
    const OT = D().overtime, alive = DD.enemies.aliveCount() + dir.markers.length, cap = D().run.maxAlive + (G.overtime ? OT.extraAlive : 0);
    if (dir.queue.length && alive < cap) { dir.relT -= dt; if (dir.relT <= 0) { addMarker(dir.queue.shift()); dir.relT = G.overtime ? OT.spawnGap : 0.2; } }
    reinforce(dt); updateMarkers(dt);
    const nowAlive = DD.enemies.aliveCount() + dir.markers.length;
    if (!dir.queue.length && nowAlive === 0) { dir.state = 'between'; dir.t = 0.9; return; }
    if (!dir.queue.length && nowAlive <= 2 && dir.wave < dir.def.waves.length - 1) { // pressure: don't let the player stall on stragglers
      dir.idle += dt;
      if (dir.idle > 6) { dir.idle = 0; dir.state = 'between'; dir.t = 0; }
    } else if (!dir.queue.length && nowAlive > 0 && nowAlive <= 2 && G.phase === 'floor') { // final wave: a straggler that cannot reach you is moved next to the action
      dir.idle += dt; if (dir.idle > 14) { dir.idle = 0; DD.enemies.rescue(); }
    } else dir.idle = 0;
  };

  // ── Flow ─────────────────────────────────────────────────────────────────
  G.newRun = function () {
    DD.player.bonusHp = 0; DD.player.donuts = 0; DD.player.lunches = 0; DD.player.reset(); DD.fx.reset(); DD.input.reset();
    D().weapon = 'posterClub'; D().utility = 'stapler'; G.floorN = 1; G.heat = 0; G.bp = D().blueprints[0]; G.time = 0; G.timeScale = 1; G.runStats = { kills: 0, sev: 0, bosses: 0, underPar: 0 };
    DD.player.redTape = []; G.modThreat = 0; G.parMul = 1; G.bossHpMul = 0; G.modSev = 0; G.mods = []; G.slowT = 0; DD.sys.newRun();
    G.loadFloor(); DD.audio.unlock(); DD.audio.play('ui');
  };

  // every wave cleared: the floor's manager walks in (once), otherwise the exit opens
  G.floorDone = function () {
    const id = dir.def && dir.def.boss;
    if (G.phase === 'floor' && id && D().enemies[id] && !G.bossBeaten) { G.startBoss(id); return; }
    G.placeExit();
  };
  G.startBoss = function (id) {
    const def = D().enemies[id];
    dir.state = 'boss'; dir.t = 1.8; DD.bosses.spawn(id);
    DD.ui.bossIntro(def, G.floorN); DD.audio.play('alarm'); if (DD.menus) DD.menus.noteSeen(id);
    G.waveLabel = 'Review: ' + def.name;
  };
  // the shift clock stops when the exit opens. Under par pays a Budget bonus.
  function stopClock() {
    if (G.clockOff) return; const t = G.time - (G.floorStart || 0), P = DD.player, OT = D().overtime;
    G.clockOff = true; G.clockAt = t;
    if (!G.overtime && G.par) {
      const bonus = Math.round(OT.bonusBase + OT.bonusPerSec * (G.par - t));
      P.sev += bonus; G.runStats.sev += bonus; G.runStats.underPar = (G.runStats.underPar || 0) + 1;
      DD.fx.float(P.x, P.y - 0.8, 'UNDER PAR +$' + bonus, '#9be08a', 20); DD.audio.play('pick');
    }
    // red tape counts down per cleared floor
    if (P.redTape && P.redTape.length) {
      for (const r of P.redTape) r.left--;
      const gone = P.redTape.filter((r) => r.left <= 0); P.redTape = P.redTape.filter((r) => r.left > 0);
      if (gone.length) { P.recompute(); DD.fx.float(P.x, P.y - 1.2, 'RED TAPE CLEARED', '#cfd6dc', 15); }
    }
  }
  G.placeExit = function () {
    if (G.phase === 'floor') stopClock();
    const W = DD.world, P = DD.player; let best = null;
    if (G.phase === 'floor' && G.exitSpot) { G.exit = W.exitFrom(G.exitSpot, 'EXIT', G.exitSpot.door || 'exit'); G.exit.plate = G.exitSpot.plate || null; G.exit.setDoor = G.exitSpot.art || null; } // the door planned at load opens
    else { // fallback: a lit pad on the floor, as far from the player as possible
      for (let i = 0; i < 40; i++) {
        const p = W.randomFreePoint(0, 3, null), d = Math.hypot(p.x - P.x, p.y - P.y);
        if (W.hitsObstacle(p.x, p.y, 1.3) || DD.hazards.styxAt && DD.hazards.styxAt(p.x, p.y)) continue;
        if (!best || d > best.d) best = { x: p.x, y: p.y, d };
      }
      if (!best) best = { x: W.w / 2, y: W.h / 2, d: 0 };
      G.exit = { x: best.x, y: best.y, r: 1.2, t: 0, in: 0 };
    }
    G.waveLabel = 'Floor clear — reach the exit';
    if (G.phase === 'floor') { DD.sideroom.rollDoors(G.floorN); DD.sys.onExitOpen(); }
    DD.ui.banner('EXIT OPEN', DD.sideroom.doors.length ? 'Exit is open. A side door just unlocked.' : 'Find the glowing door to continue', 2200, true);
  };
  // The floor's exit door is chosen when the floor loads: on a back wall, clear of furniture, reachable from the spawn
  // and far from it. Its doorway is reserved so baked wall decor and side doors leave it alone; it is drawn shut (red
  // EXIT sign) until the floor is done, then placeExit opens it.
  function planExit() {
    const W = DD.world; G.exitSpot = null;
    const fixed = W.def.spots && W.def.spots.exit; // a set piece's exit is one of its painted doors
    if (fixed) { G.exitSpot = Object.assign({}, fixed); if (fixed.x === undefined) W.reserved.push(Object.assign({}, W.wallSpot(fixed.wall, fixed.t).rect, { exit: true })); return; } // {x, y}: a door that is not on a back wall (the big painted levels)
    // reachability is tested from where the player will actually stand: the raw spawn point can sit inside a cubicle
    // (W.resolve pushes the player out later), and a blocked start cell failed every candidate (bullpen: 6 of 9 loads)
    let sx0 = W.spawn.x, sy0 = W.spawn.y;
    for (let rad = 0; rad < 6 && W.hitsObstacle(sx0, sy0, 0.45); rad += 0.5)
      for (let a = 0; a < 12; a++) { const x = W.spawn.x + Math.cos(a * Math.PI / 6) * rad, y = W.spawn.y + Math.sin(a * Math.PI / 6) * rad; if (!W.hitsObstacle(x, y, 0.45)) { sx0 = x; sy0 = y; break; } }
    // small loose props (plants, bins, coolers, filing cabinets, boxes) may be cleared out of a doorway; fixtures may not
    const loose = (o) => !o.use && !o.tier && o.kind !== 'wall' && o.w * o.h < 2.2 &&
      !/partition|wall|counter|cubicle|glass|rail|server|rack|array|pod|desk|table|stanch|turnstile|conveyor/.test(o.spr || o.kind || '');
    const hits = (r, pad) => W.obstacles.filter((o) => o.x < r.x + r.w + pad && o.x + o.w > r.x - pad && o.y < r.y + r.h + pad && o.y + o.h > r.y - pad);
    const scan = (clear) => {
      const out = [];
      for (let i = 0; i < 140; i++) {
        const wall = DD.rand() < 0.5 ? 'a' : 'b', t = DD.rr(4, (wall === 'a' ? W.w : W.h) - 4), s = W.wallSpot(wall, t), r = s.rect;
        const block = hits(r, clear ? 0.7 : 0); // when clearing, also take out props crowding the threshold
        if (block.length && (!clear || !block.every(loose))) continue;
        if (!W.wallLevel(wall, t)) continue;
        if (!clear && W.hitsObstacle(s.x, s.y, 0.6)) continue;
        out.push({ wall, t, r, d: Math.hypot(s.x - sx0, s.y - sy0), block });
      }
      return out;
    };
    let cand = scan(false);
    if (!cand.length) cand = scan(true); // QA: the bullpen's walls are lined with furniture and 6 of 9 loads got no door
    if (!cand.length) return;
    const far = cand.reduce((m, c) => Math.max(m, c.d), 0) * 0.7; // somewhere in the back half of the floor, not always the same corner
    const pool = cand.filter((c) => c.d >= far).sort(() => DD.rand() - 0.5).concat(cand.filter((c) => c.d < far).sort((a, b) => b.d - a.d));
    const best = pool.find((c) => {
      if (!c.block.length) return W.reachable(sx0, sy0, W.wallSpot(c.wall, c.t).x, W.wallSpot(c.wall, c.t).y, 0.4);
      const keep = W.obstacles; W.obstacles = keep.filter((o) => !c.block.includes(o)); // try it with the doorway cleared
      const ok = W.reachable(sx0, sy0, W.wallSpot(c.wall, c.t).x, W.wallSpot(c.wall, c.t).y, 0.4);
      if (!ok) W.obstacles = keep;
      return ok;
    });
    if (!best) return;
    G.exitSpot = { wall: best.wall, t: best.t }; W.reserved.push(Object.assign({}, best.r, { exit: true }));
  }
  G.loadFloor = function () {
    G.exit = null; G.phase = 'floor';
    const defs = D().floors, def = defs[(G.floorN - 1) % defs.length], W = DD.world, P = DD.player;
    W.load(def, G.floorN, G.bp);
    DD.enemies.clear(); DD.combat.clear(); DD.hazards.reset(); DD.fx.reset(); DD.input.reset();
    DD.props.reset(); DD.bosses.reset(); DD.sideroom.reset(); DD.props.spawnFloor(def); planExit(); DD.sideroom.plan(G.floorN); DD.sys.onFloorLoad();
    G.par = Math.round((def.par || 0) * (G.parMul || 1)); G.overtime = false; G.clockOff = false; G.clockAt = 0; G.bossBeaten = false; G.slowT = 0; dir.otT = 0;
    P.x = W.spawn.x; P.y = W.spawn.y; P.state = 'free'; P.t = 0; P.atk = null; P.swing = null; P.trail.length = 0; P.charges = P.maxCharges(); P.invuln = 1; P.iframe = 0;
    W.resolve(P);
    DD.render.buildGround(); DD.live.reset(W); DD.loot.spawnFloor(G.floorN); DD.fix.reset(def);
    dir.start(def);
    if (dir.plan.length) DD.enemies.seedBusy(dir.plan[0]); // the first wave is already in the room, busy (wave 1 queue keeps the rest)
    G.floorLabel = 'Floor ' + G.floorN + ' • ' + def.name;
    G.state = 'run'; G.clearT = 0; G.deadT = 0; G.timeScale = 1; G.floorStart = G.time;
    if (DD.menus) DD.menus.autosave(); // time card punched at the start of every floor
    DD.ui.hide(); DD.ui.banner('FLOOR ' + G.floorN + ' — ' + def.name.toUpperCase(), def.blurb, 2600);
  };

  // Performance Review: one benefits package per line (mobility / offense / defense), weighted by rarity
  function rollReview(exclude, opts) {
    const owned = new Set(DD.player.boons.map((b) => b.id)), skip = new Set((exclude || []).map((b) => b.id));
    const boost = G.bp.rarityBoost + G.heat * 0.6, rw = D().rarityWeights, out = [];
    const weight = (b) => rw[b.rarity] * (b.rarity === 'common' ? Math.max(0.3, 1 - 0.25 * boost) : 1 + 0.5 * boost);
    for (const line of ['mobility', 'offense', 'defense']) {
      let pool = D().boons.filter((b) => b.benefit === line && !owned.has(b.id) && !skip.has(b.id));
      if (!pool.length) pool = D().boons.filter((b) => b.benefit === line && !owned.has(b.id));
      if (opts && opts.rare) { const hi = pool.filter((b) => b.rarity !== 'common'); if (hi.length) pool = hi; } // Executive review: rare or better
      if (!pool.length) pool = D().boons.filter((b) => !owned.has(b.id) && out.indexOf(b) < 0);
      if (pool.length) out.push(DD.weighted(pool.map((b) => [b, weight(b)])));
    }
    return DD.sys.shapeReview(out, opts); // department review swaps in two of that department; a combo upgrade may take a slot
  }
  G.rollReview = rollReview;

  G.toReward = function () {
    // the last floor's exit ends the shift: Exit Interview with a full payout instead of a fifth lap of the building
    if (G.floorN >= D().floors.length) { G.state = 'won'; G.runStats.won = true; DD.menus.onWin(); return; }
    G.state = 'reward';
    if (G.phase === 'floor' || G.phase === 'side') DD.sys.onExitReached(); // fire drill, budget / health rewards
    const r = G.reward || {}, opts = { dept: r.reward === 'dept' ? r.dept : null, combo: r.reward === 'combo', rare: r.reward === 'rare' };
    review(opts, null);
  };
  // one Performance Review; bonus picks (meeting, audit, Stay Late) chain more reviews before the lunch break
  function review(opts, sub) {
    const choices = rollReview(null, opts);
    if (!choices.length) { G.bonusPicks = 0; DD.breakroom.enter(); return; }
    DD.ui.showReview({
      choices, from: G.floorN, sub, dept: opts.dept,
      reroll: (cur) => { const P = DD.player, c = D().rerollCost; if (G.freeRerolls > 0) G.freeRerolls--; else { if (P.sev < c) return null; P.sev -= c; } return rollReview(cur, opts); },
      onPick: (b) => {
        DD.player.addBoon(b); if (DD.menus) DD.menus.notePicked(b.id);
        if (G.bonusPicks > 0) { G.bonusPicks--; review({}, 'BONUS REVIEW · ' + (G.bonusPicks + 1) + ' LEFT · SIGN ONE PACKAGE (1 / 2 / 3)'); }
        else DD.breakroom.enter(); // NEXT: the lunch break
      },
    });
  }


  G.toBlueprint = function () {
    G.state = 'blueprint';
    const opts = D().blueprints.slice(); for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(DD.rand() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    const options = opts.slice(0, 2).map((bp) => Object.assign({}, bp, { next: DD.sys.rollNext(G.floorN + 1) })); // each card also names the next floor's reward + room
    DD.ui.showBlueprint({
      line: DD.pick(D().daedalusLines), options,
      onChoose: (bp) => { G.next = bp.next; G.bp = D().blueprints.find((b) => b.id === bp.id) || bp; G.floorN++; G.loadFloor(); },
    });
  };

  G.toTitle = function () { // back to the lobby at 5 PM (title backdrop)
    G.state = 'title'; G.phase = 'floor'; G.exit = null; DD.loot.reset(); dir.state = 'idle'; dir.def = null;
    DD.props.reset(); DD.bosses.reset(); DD.sideroom.reset(); G.overtime = false; G.clockOff = false; G.par = 0;
    DD.player.reset(); DD.enemies.clear(); DD.combat.clear(); DD.fx.reset(); G.bp = D().blueprints[0]; G.floorN = 1;
    DD.world.load(D().floors[0], 1, G.bp); DD.hazards.reset(); DD.render.buildGround(); DD.live.reset(DD.world);
    DD.player.x = DD.world.spawn.x; DD.player.y = DD.world.spawn.y;
  };
  G.onPlayerDeath = function () { G.deadT = 1.3; G.timeScale = 0.3; DD.fx.addShake(14); };
  G.skipFloor = function () { if (DD.sys.meet) DD.sys.meet.left = 0; for (const e of DD.enemies.list) e.dead = true; dir.queue = []; dir.markers = []; dir.wave = dir.def.waves.length - 1; dir.state = 'between'; dir.t = 0; };
  G.pause = function (on) {
    if (on && G.state === 'run') { G.state = 'paused'; DD.menus.showPause(); }
    else if (!on && G.state === 'paused') { G.state = 'run'; DD.ui.hide(); DD.input.reset(); }
  };

  // ── Simulation step (fixed 1/120 s) ──────────────────────────────────────
  function simStep(dt) {
    if (DD.fx.hitstop > 0) { DD.fx.hitstop -= dt; return; }
    G.time += dt;
    DD.player.update(dt);
    DD.enemies.update(dt);
    DD.combat.update(dt);
    DD.hazards.update(dt); DD.live.update(dt); DD.world.update(dt); DD.loot.update(dt); DD.breakroom.update(dt);
    DD.props.update(dt); DD.bosses.update(dt); DD.hub.update(dt); DD.sys.update(dt); DD.fix.update(dt);
    dir.update(dt);
    DD.fx.update(dt);
    // MANDATORY OVERTIME: past par with the exit still shut
    if (G.phase === 'floor' && !G.clockOff && G.par && !G.overtime && G.time - G.floorStart > G.par) {
      G.overtime = true; DD.audio.play('alarm'); DD.fx.addShake(5);
      DD.ui.banner('MANDATORY OVERTIME', 'Emergency staffing in effect. Budget drops doubled.', 2400);
    }
    if (dir.state === 'clear' && G.state === 'run' && G.phase === 'floor' && !G.exit && !DD.bosses.alive()) G.floorDone();
    if (dir.state === 'clear' && G.state === 'run' && G.exit) {
      const X = G.exit, Pl = DD.player; X.t += dt;
      if (!Pl.dead && Math.hypot(Pl.x - X.x, Pl.y - X.y) < X.r) {
        X.in += dt;
        if (X.in > 0.35) { G.exit = null; if (G.phase === 'breakroom') DD.breakroom.leave(); else if (G.phase === 'side') DD.sideroom.leave(); else if (G.phase === 'hub') DD.hub.leave(); else G.toReward(); }
      } else X.in = Math.max(0, X.in - dt);
    }
    if (DD.player.dead && G.state === 'run') {
      G.deadT -= dt;
      if (G.deadT <= 0) { G.state = 'dead'; DD.menus.onDeath(); }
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
    iso.camSX = iso.sx(G.camX, G.camY); iso.camSY = iso.sy(G.camX, G.camY); setClamp();
    if (sh) { iso.camSX += (Math.random() - 0.5) * sh * 2; iso.camSY += (Math.random() - 0.5) * sh * 2; }
  }
  // a set-piece floor is one painted plate: the view never leaves it (render.js zooms so the plate covers the screen)
  function setClamp() {
    const W = DD.world, S = W.def && W.def.set && DD.decor.set(W.def.set), iso = DD.iso; if (!S || (G.phase !== 'floor' && G.phase !== 'hub')) return;
    const z = iso.zoom, hw = iso.vw / 2 / z, hh = iso.vh / 2 / z, x0 = -S.a.origin[0], y0 = -S.a.origin[1], x1 = x0 + S.a.w, y1 = y0 + S.a.h;
    iso.camSX = hw * 2 >= S.a.w ? (x0 + x1) / 2 : DD.clamp(iso.camSX, x0 + hw, x1 - hw);
    iso.camSY = hh * 2 >= S.a.h ? (y0 + y1) / 2 : DD.clamp(iso.camSY, y0 + hh, y1 - hh);
  }

  // which track: muzak off the clock, synth-bass combat on a floor, its own track for a boss and for overtime
  function musicState() {
    if (G.state === 'title' || G.phase === 'hub' || G.phase === 'breakroom') return 'muzak';
    if (dir.state === 'boss') return 'boss';
    if (dir.state === 'clear' || G.state === 'reward' || G.state === 'blueprint') return 'muzak';
    return G.overtime && G.phase === 'floor' ? 'overtime' : 'combat';
  }

  // ── Main loop ────────────────────────────────────────────────────────────
  let titleT = 0, last = 0, acc = 0, fpsT = 0, fpsN = 0, fps = 0;
  function frame(ts) {
    const now = ts / 1000, real = Math.min(0.1, now - (last || now));
    last = now;
    fpsT += real; fpsN++;
    if (fpsT >= 0.5) { fps = Math.round(fpsN / fpsT); fpsT = 0; fpsN = 0; G.fps = fps; }
    if (G.state === 'run') {
      if (G.slowT > 0) G.slowT -= real; // boss let go: a beat of slow motion
      acc += real * DD.dev.timeScale * G.timeScale * (G.slowT > 0 ? 0.35 : 1);
      for (let n = 0; acc >= STEP && n < 16; n++) { simStep(STEP); acc -= STEP; }
      if (acc > STEP * 16) acc = 0;
    }
    DD.fx.updateReal(real);
    if (G.state !== 'title') updateCamera(real, false);
    else { titleT += real; const W = DD.world; G.camX = W.w / 2 + Math.sin(titleT * 0.05) * 6; G.camY = W.h / 2 + Math.cos(titleT * 0.037) * 4; DD.iso.camSX = DD.iso.sx(G.camX, G.camY); DD.iso.camSY = DD.iso.sy(G.camX, G.camY); setClamp(); } // slow lobby pan behind the title
    DD.render.draw();
    DD.ui.update();
    DD.audio.music(musicState(), G.state === 'paused' || G.state === 'dead');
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
    DD.player.x = DD.world.spawn.x; DD.player.y = DD.world.spawn.y; updateCamera(0, true);
    DD.menus.boot();
    requestAnimationFrame(frame);
  };
})();
