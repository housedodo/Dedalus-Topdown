/* loot.js — things you pick up or walk up to and press F on.
 *   • Supply pickups: a spare primary weapon or utility lying on the carpet. F swaps it with what you carry
 *     (yours drops in its place, so you can change your mind).
 *   • Breakroom fixtures: the coffee vending machine (instant heal) and Stevie's counter (opens the lunch menu).
 * Drawing lives in render.js (R.drawPickup); this file is state + rules only.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const L = (DD.loot = { list: [] });
  const D = () => DD.DATA;

  L.reset = function () { L.list.length = 0; };
  const USE_R = 1.15; // [F] reach from a fixture's footprint edge; render.js draws the prompt only inside it

  // name / icon / blurb of a supply (kind 'weapon' | 'utility')
  L.info = function (kind, id) {
    const d = kind === 'weapon' ? D().weapons[id] : D().utilities[id];
    return d ? { name: d.name, icon: d.icon, desc: d.desc || '' } : { name: id, icon: 'w_poster', desc: '' };
  };
  L.equipped = (kind) => (kind === 'weapon' ? D().weapon : D().utility);
  L.equip = function (kind, id) {
    if (kind === 'weapon') D().weapon = id; else D().utility = id;
    const P = DD.player; P.qcd = 0; P.counterUntil = 0;
    if (P.state === 'guard' || P.state === 'charge') P.state = 'free';
  };
  // a supply the player doesn't already have (weapons other than the equipped one)
  L.rollSupply = function (kind, exclude) {
    const pool = Object.keys(kind === 'weapon' ? D().weapons : D().utilities).filter((id) => id !== L.equipped(kind) && (!exclude || exclude.indexOf(id) < 0));
    return pool.length ? DD.pick(pool) : null;
  };
  L.drop = function (kind, id, x, y) { L.list.push({ kind, id, x, y, t: 0, v: DD.rand() * 6 }); };

  // one supply cache per combat floor: always on floor 1 (so the system is seen), then about every other floor
  L.spawnFloor = function (n) {
    L.reset();
    const ck = DD.world.def && DD.world.def.cache; // a floor can hide its cache at the end of a dead-end aisle: always there, the reward for going looking
    if (ck && DD.world.reachAt(ck.x, ck.y) && !DD.world.hitsObstacle(ck.x, ck.y, 0.4)) { const k = DD.rand() < 0.65 ? 'weapon' : 'utility', i = L.rollSupply(k); if (i) { L.drop(k, i, ck.x, ck.y); return; } }
    if (n > 1 && DD.rand() > 0.5) return;
    const kind = n === 1 || DD.rand() < 0.65 ? 'weapon' : 'utility', id = L.rollSupply(kind);
    if (!id) return;
    const W = DD.world, P = DD.player;
    for (let i = 0; i < 80; i++) {
      const p = W.randomFreePoint(0, 2.5, null), d = Math.hypot(p.x - P.x, p.y - P.y);
      if (d < 2.5 || d > 7.5 || W.hitsObstacle(p.x, p.y, 1.0) || W.elevAt(p.x, p.y) > 0) continue;
      L.drop(kind, id, p.x, p.y); return;
    }
  };

  L.update = function (dt) { for (const p of L.list) p.t += dt; };

  // nearest thing to press F on, for the prompt and for interact()
  L.nearest = function (P) {
    let best = null, bd = 1e9;
    for (const p of L.list) { const d = Math.hypot(p.x - P.x, p.y - P.y); if (d < 1.25 && d < bd) { bd = d; best = { type: 'pickup', p }; } }
    for (const o of DD.world.obstacles) {
      if (!o.use) continue;
      const cx = DD.clamp(P.x, o.x, o.x + o.w), cy = DD.clamp(P.y, o.y, o.y + o.h), d = Math.hypot(P.x - cx, P.y - cy);
      if (d < USE_R && d < bd) { bd = d; best = { type: o.use, o }; }
    }
    if (DD.fix && DD.game.phase === 'floor') { const q = DD.fix.nearest(P); if (q && q.d < bd) { bd = q.d; best = { type: 'fix', f: q.f }; } }
    if (DD.sys) { const s = DD.sys.nearest(P); if (s && s.d < bd) { bd = s.d; best = { type: 'sys', s }; } } // fire alarm, memo, Stay Late
    if (DD.sideroom && DD.game.phase === 'floor') { const dr = DD.sideroom.nearest(P); if (dr) { const d = Math.hypot(P.x - dr.x, P.y - dr.y); if (d < bd) { bd = d; best = { type: 'door', d: dr }; } } }
    return best;
  };
  L.prompt = function (P) {
    const n = L.nearest(P); if (!n) return null;
    if (n.type === 'pickup') { const i = L.info(n.p.kind, n.p.id); return { x: n.p.x, y: n.p.y, z: 46, text: '[F] ' + (n.p.kind === 'weapon' ? 'SWAP WEAPON' : 'SWAP UTILITY') + ': ' + i.name.toUpperCase(), col: '#ffd35a' }; }
    if (n.type === 'fix') return DD.fix.prompt(n.f);
    if (n.type === 'sys') return DD.sys.prompt(n.s);
    const c = D().lunch;
    if (n.type === 'vending') return { x: n.o.x + n.o.w / 2, y: n.o.y + n.o.h / 2, z: 104, text: '[F] BUY COFFEE $' + c.coffee.cost + ' (+' + c.coffee.heal + ' HP)', col: P.sev >= c.coffee.cost ? '#cfeaff' : '#ff8a7a' };
    if (n.type === 'counter') return { x: n.o.x + n.o.w / 2, y: n.o.y + n.o.h / 2, z: 18, text: '[F] ORDER AT THE COUNTER', col: '#ffd35a' };
    if (n.type === 'door') { const q = DD.sideroom.prompt(n.d); return { x: n.d.x, y: n.d.y, z: 70, text: q.text, col: q.col }; }
    if (n.type === 'chest') return { x: n.o.x + n.o.w / 2, y: n.o.y + n.o.h / 2, z: 40, text: DD.sideroom.used ? 'EMPTY CRATE' : '[F] PRY OPEN THE CRATE', col: DD.sideroom.used ? '#aab' : '#ffd35a' };
    if (n.type === 'terminal') return { x: n.o.x + n.o.w / 2, y: n.o.y + n.o.h / 2, z: 90, text: DD.sideroom.used ? 'ACCESS REVOKED' : '[F] JACK INTO THE TERMINAL', col: DD.sideroom.used ? '#ff8a7a' : '#7fe8ff' };
    if (DD.hub && ['severance', 'board', 'it', 'stevie'].indexOf(n.type) >= 0) { const q = DD.hub.prompt(n.o); return { x: n.o.x + n.o.w, y: n.o.y + n.o.h, z: -22, text: q.text, col: q.col }; } // under the feet: the speech bubble owns the space above
    return null;
  };

  L.interact = function (P) {
    const n = L.nearest(P); if (!n) return false;
    if (n.type === 'pickup') {
      const p = n.p, old = L.equipped(p.kind), info = L.info(p.kind, p.id);
      L.equip(p.kind, p.id);
      L.list.splice(L.list.indexOf(p), 1);
      if (old && old !== p.id) L.drop(p.kind, old, p.x, p.y);
      DD.audio.play('pick'); DD.fx.addShake(2);
      DD.fx.sprite(info.icon, P.x, P.y, 40, { vz: 60, life: 0.6, scale: 0.9 });
      DD.fx.float(P.x, P.y, 'EQUIPPED: ' + info.name.toUpperCase(), '#ffd35a', 16);
      DD.ui.banner(info.name.toUpperCase(), info.desc, 1800);
      return true;
    }
    if (n.type === 'fix') return DD.fix.interact(n.f);
    if (n.type === 'sys') { DD.sys.use(n.s); return true; }
    if (n.type === 'vending') { if (DD.breakroom) DD.breakroom.buyCoffee(n.o); return true; }
    if (n.type === 'counter') { if (DD.breakroom) DD.breakroom.openCounter(); return true; }
    if (n.type === 'door') { DD.sideroom.useDoor(n.d); return true; }
    if (n.type === 'chest') { DD.sideroom.useChest(n.o); return true; }
    if (n.type === 'terminal') { DD.sideroom.useTerminal(n.o); return true; }
    if (['severance', 'board', 'it', 'stevie'].indexOf(n.type) >= 0) { DD.hub.use(n.o); return true; }
    return false;
  };
})();
