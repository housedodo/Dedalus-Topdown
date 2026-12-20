/* sideroom.js — optional risk/reward rooms off a cleared floor.
 *
 *   floor cleared ─▶ exit opens + maybe a door on a back wall (also a CASINO door from floor 2: casino.js)
 *        │ [F] SUPPLY CLOSET ($15 to Jimmy)            │ [F] SERVER ROOM (free)
 *        ▼                                             ▼
 *   closet: [F] crate ─▶ 65% loot ─────────┐       server: [F] terminal ─▶ pick 1 of 2 EXPLOITS
 *                    └▶ 35% AMBUSH (wave) ─┤                (epic boon + temporary RED TAPE debuff)
 *                                          ▼
 *                    cash + pick 1 of 2 closet perks ─▶ room EXIT ─▶ Performance Review (as the floor exit would)
 *
 * G.phase is 'side' while inside; G.state stays 'run'. Door spots are planned at floor load (S.plan → W.reserved keeps the baked
 * wall decor out of the doorway) and revealed into S.doors when the exit opens (drawn by render.js on the wall).
 * Closet perks and exploits are boon-shaped (mods, tag, rarity) so they stack, save and show on the HUD like boons.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const S = (DD.sideroom = { doors: [], kind: null, used: false, ambush: false });
  const D = () => DD.DATA, CFG = () => D().sideRooms;

  S.reset = function () { S.doors.length = 0; S.planned = []; if (DD.world && DD.world.reserved) DD.world.reserved = DD.world.reserved.filter((r) => !r.side); };
  // every boon-shaped thing a side room can hand out (menus.js resolves saved ids through this)
  S.allPerks = () => CFG().supply.perks.concat(CFG().server.exploits);

  // ── doors: planned when the floor loads (so the baked wall decor leaves the doorway bare), revealed on clear ──
  S.plan = function (floorN) {
    S.reset();
    const W = DD.world, C = CFG().chance, kinds = [];
    if (DD.rand() < C.supply) kinds.push('supply');
    if (floorN > 1 && DD.rand() < C.server) kinds.push('server');
    if (floorN > 1 && DD.rand() < (C.casino || 0)) kinds.push('casino');
    for (const kind of kinds) {
      const fix = W.def.spots && W.def.spots[kind]; // a set piece names its side doors' spots
      if (fix) { const x = fix.wall === 'a' ? fix.t : 2.05, y = fix.wall === 'a' ? 2.05 : fix.t; S.planned.push({ kind, wall: fix.wall, x, y, t: 0, paid: false, k: fix.k }); W.reserved.push(Object.assign(W.wallSpot(fix.wall, fix.t).rect, { side: true })); continue; }
      if (W.def.spots) continue; // ...and has no wall to spare for the others
      for (let i = 0; i < 60; i++) {
        const wall = DD.rand() < 0.5 ? 'a' : 'b', t = DD.rr(3.5, (wall === 'a' ? W.w : W.h) - 3.5);
        const x = wall === 'a' ? t : 2.05, y = wall === 'a' ? 2.05 : t; // front point: where you stand to use it (just past the baseboard strip)
        const r = Object.assign(W.wallSpot(wall, t).rect, { side: true });
        if (W.obstacles.some((o) => o.x < r.x + r.w && o.x + o.w > r.x && o.y < r.y + r.h && o.y + o.h > r.y)) continue; // keep the doorway clear
        if (W.hitsObstacle(x, y, 0.6) || !W.wallLevel(wall, t)) continue;
        if (S.planned.some((d) => Math.hypot(d.x - x, d.y - y) < 4)) continue;
        if (W.reserved.some((q) => q.exit && q.x < r.x + r.w + 1.5 && q.x + q.w > r.x - 1.5 && q.y < r.y + r.h + 1.5 && q.y + q.h > r.y - 1.5)) continue; // not on top of the exit door
        S.planned.push({ kind, wall, x, y, t: 0, paid: false }); W.reserved.push(r); break;
      }
    }
  };
  S.rollDoors = function () {
    S.doors = S.planned.slice();
    if (S.doors.length) DD.fx.float(DD.player.x, DD.player.y - 0.6, S.doors.length > 1 ? 'SIDE DOORS UNLOCKED' : ({ supply: 'SUPPLY CLOSET UNLOCKED', server: 'SERVER ROOM UNLOCKED', casino: 'CASINO UNLOCKED' })[S.doors[0].kind], '#ffd35a', 15);
  };
  S.nearest = function (P) { let best = null, bd = 1.35; for (const d of S.doors) { const k = Math.hypot(P.x - d.x, P.y - d.y); if (k < bd) { bd = k; best = d; } } return best; };
  S.prompt = function (d) {
    if (d.kind === 'supply') { const c = CFG().supply.cost; return { text: d.paid ? '[F] SUPPLY CLOSET' : '[F] SUPPLY CLOSET — $' + c + ' TO JIMMY', col: DD.player.sev >= c || d.paid ? '#ffd35a' : '#ff8a7a' }; }
    if (d.kind === 'casino') return { text: '[F] CASINO — THE HOUSE ALWAYS COLLECTS', col: '#ff7a9a' };
    return { text: '[F] SERVER ROOM — AUTHORIZED ONLY', col: '#7fe8ff' };
  };
  S.useDoor = function (d) {
    const P = DD.player, c = CFG().supply.cost;
    if (d.kind === 'supply' && !d.paid) {
      if (P.sev < c) { DD.fx.float(P.x, P.y - 0.5, 'INSUFFICIENT FUNDS', '#ff8a7a', 15); DD.audio.play('block'); return; }
      P.sev -= c; d.paid = true; DD.fx.float(P.x, P.y - 0.5, '-$' + c + ' TO JIMMY', '#ffd35a', 15);
    }
    DD.audio.play('pick'); S.enter(d.kind);
  };

  // ── entering / leaving ───────────────────────────────────────────────────
  S.enter = function (kind) {
    const G = DD.game, W = DD.world, P = DD.player, dir = DD.director, def = kind === 'supply' ? D().supplyRoom : kind === 'casino' ? D().casinoRoom : D().serverRoom;
    G.phase = 'side'; S.kind = kind; S.used = false; S.ambush = false;
    W.load(def, G.floorN, D().blueprints[0]);
    DD.enemies.clear(); DD.combat.clear(); DD.hazards.reset(); DD.fx.reset(); DD.input.reset(); DD.loot.reset(); DD.props.reset(); DD.bosses.reset(); S.reset();
    P.x = def.spawn ? def.spawn.x : W.w / 2 - 1.6; P.y = def.spawn ? def.spawn.y : W.h / 2 + 3; P.state = 'free'; P.t = 0; P.atk = null; P.swing = null; P.trail.length = 0; P.invuln = 0.6; P.iframe = 0; P.vx = P.vy = 0;
    W.resolve(P); DD.render.buildGround(); DD.live.reset(W);
    dir.state = 'clear'; dir.def = def; dir.queue = []; dir.markers = []; dir.wave = -1;
    S.placeExit();
    G.floorLabel = def.name + ' • Floor ' + G.floorN; G.waveLabel = kind === 'supply' ? 'Open the supply crate' : kind === 'casino' ? 'Try your luck' : 'Use the terminal';
    G.clockOff = true;
    if (kind === 'casino') DD.casino.enter();
    DD.ui.banner(def.name.toUpperCase(), def.blurb, 2000);
  };
  S.placeExit = function () { const W = DD.world, e = DD.game.exit = W.exitFrom(W.def.elevator, 'EXIT', 'exit'); e.setDoor = W.def.elevator.art || null; };
  S.leave = function () { if (S.kind === 'casino') DD.casino.settle(); const G = DD.game; G.exit = null; if (G.viaMap) G.toBlueprint(); else G.toReward(); }; // the side room's exit counts as the floor's exit

  // ── the crate / the terminal ─────────────────────────────────────────────
  function pickTwo(list) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(DD.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, 2); }
  function offer(choices, sub, then) {
    const G = DD.game; G.state = 'reward'; DD.input.reset();
    DD.ui.showReview({ choices, from: G.floorN, sub, noReroll: true, onPick: (b) => { G.state = 'run'; DD.input.reset(); then(b); } });
  }
  function grant(b) {
    const P = DD.player, base = S.allPerks().find((x) => x.id === b.id) || b;
    if (!P.boons.some((x) => x.id === base.id)) P.addBoon(base);
    if (base.heal) P.hp = P.maxHp;
    DD.fx.heal(P.x, P.y, false); DD.fx.float(P.x, P.y - 0.5, base.name.toUpperCase(), '#ffd35a', 16);
  }
  function closetLoot() {
    const P = DD.player, c = CFG().supply, cash = c.cash[0] + Math.floor(DD.rand() * (c.cash[1] - c.cash[0] + 1)) + (S.ambush ? 30 : 0);
    P.sev += cash; DD.fx.float(P.x, P.y - 0.4, '+$' + cash, '#ffd35a', 18); DD.audio.play('pick');
    const owned = new Set(P.boons.map((b) => b.id)), pool = c.perks.filter((p) => !owned.has(p.id));
    if (pool.length) offer(pickTwo(pool), 'SUPPLY CLOSET · CHOOSE ONE PERK (1 / 2)', grant);
    DD.game.waveLabel = 'Exit when ready';
  }
  S.useChest = function (o) {
    if (S.used) { DD.fx.float(o.x + o.w / 2, o.y + o.h / 2, 'Empty. Jimmy got here first.', '#aab', 14); return; }
    S.used = true; const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    DD.fx.puff(cx, cy, '#c9a870', 10, 3, 0.5, 8); DD.fx.paper(cx, cy, 6, 30); DD.audio.play('heavy');
    if (DD.rand() < CFG().supply.ambush) { // AMBUSH: the closet was a trap. Clear the wave, then loot.
      S.ambush = true; DD.game.exit = null; DD.fx.addShake(8);
      DD.ui.banner('IT\'S AN AUDIT!', 'Security was waiting in the closet', 1800); DD.audio.play('alarm');
      const th = 1 + D().run.threatPerDepth * (DD.game.floorN - 1);
      DD.director.start({ waves: [{ budget: CFG().supply.ambushBudget * th, pool: { intern: 3, harpy: 2, talos: 1 } }] });
      DD.game.waveLabel = 'Ambush!';
    } else closetLoot();
  };
  S.onWavesDone = function () { if (S.ambush) { S.placeExit(); if (S.kind === 'supply') closetLoot(); else if (S.kind === 'casino') DD.casino.afterAmbush(); } }; // main.js: side-room waves finished
  S.useTerminal = function (o) {
    if (S.used) { DD.fx.float(o.x + o.w / 2, o.y + o.h / 2, 'ACCESS REVOKED', '#ff8a7a', 14); return; }
    const P = DD.player, sv = CFG().server, owned = new Set(P.boons.map((b) => b.id));
    const pool = sv.exploits.filter((x) => !owned.has(x.id)); if (!pool.length) { S.used = true; return; }
    const cards = pickTwo(pool).map((x) => { const rt = DD.pick(sv.redTape); return Object.assign({}, x, { sub: 'Server exploit', desc: x.desc + ' Red tape lasts ' + sv.floors + ' floors.', rt }); });
    DD.fx.spark(o.x + o.w / 2, o.y + o.h / 2, '#7fe8ff', 12, 5, 0.4, 50); DD.audio.play('alarm');
    offer(cards, 'SERVER ROOM · CHOOSE ONE EXPLOIT (1 / 2) · COMPLIANCE WARNING ISSUED', (b) => {
      S.used = true; grant(b);
      P.redTape = (P.redTape || []).concat([{ id: b.rt.id, name: b.rt.name, desc: b.rt.desc, mods: b.rt.mods, left: sv.floors }]); P.recompute();
      DD.ui.banner('RED TAPE: ' + b.rt.name.toUpperCase(), b.rt.desc + ' Expires in ' + sv.floors + ' floors.', 2200);
      DD.game.waveLabel = 'Exit when ready';
      if (DD.rand() < (sv.audit || 0)) { // the compliance warning was real: the IT department comes through the door
        S.ambush = true; DD.game.exit = null; DD.fx.addShake(8);
        DD.ui.banner('COMPLIANCE AUDIT', 'IT has noticed the unauthorized change', 1800); DD.audio.play('alarm');
        const th = 1 + D().run.threatPerDepth * (DD.game.floorN - 1), late = DD.game.floorN >= 3;
        DD.director.start({ waves: [{ budget: (sv.auditBudget || 8) * th, pool: late ? { it_help: 2, it_clerk: 2, it_admin: 1, it_audit: 1, it_cio: 1 } : { it_help: 3, it_clerk: 2, it_audit: 1 } }] });
        DD.game.waveLabel = 'IT audit!';
      }
    });
  };
})();
