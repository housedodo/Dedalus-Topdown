/* breakroom.js — the lunch break between floors: a small walkable diner with a coffee vending machine,
 * Stevie's Burger Joint counter and an elevator down to the next floor.
 *
 *   IN_FLOOR ──(exit)──▶ Performance Review ──▶ BREAKROOM_SHOP ──(elevator)──▶ floor plan ──▶ NEXT_FLOOR
 *                                                  │   ▲
 *                                       [F] counter ▼   │ [BACK TO THE BREAKROOM]
 *                                                 lunch menu (G.state 'shop')
 *
 * G.phase is 'floor' or 'breakroom'; G.state stays 'run' while walking around in here, so the normal
 * player/HUD loop runs. Stevie (the cook) is an NPC with five frames: idle, wipe, grill, serve, thumb.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const B = (DD.breakroom = { cook: null, stock: [], visits: 0 });
  const D = () => DD.DATA;
  const LUNCH = () => D().lunch;

  // ── Stevie ───────────────────────────────────────────────────────────────
  function newCook() { return { state: 'idle', t: 0, hold: 0, line: '', lineT: 0, greeted: false, cycle: 0 }; }
  B.say = function (kind, T) { const c = B.cook; if (!c) return ''; const l = DD.pick(LUNCH().lines[kind]); c.line = l; c.lineT = T || 3.2; return l; };
  B.act = function (state, hold) { const c = B.cook; if (!c) return; c.state = state; c.t = 0; c.hold = hold || 0; };
  const AMBIENT = ['idle', 'wipe', 'idle', 'grill', 'grill', 'idle', 'wipe'];

  B.counter = () => DD.world.obstacles.find((o) => o.use === 'counter');
  // where Stevie stands, in world tiles: behind the counter's long front face (for the grill steam and the greeting range).
  // He is drawn from the booth art's own mark, or on a set piece at def.cook (render.js drawCook), so this only needs to be close.
  B.cookSpot = function () {
    const o = B.counter(); if (!o) return null;
    return o.w >= o.h ? { x: o.x + o.w * 0.45, y: o.y + o.h - 1.1, o } : { x: o.x + o.w - 1.1, y: o.y + o.h * 0.45, o };
  };
  const toCounter = (o, x, y) => Math.hypot(x - DD.clamp(x, o.x, o.x + o.w), y - DD.clamp(y, o.y, o.y + o.h));

  B.update = function (dt) {
    const c = B.cook, G = DD.game; if (!c || G.phase !== 'breakroom') return;
    c.t += dt; c.lineT = Math.max(0, c.lineT - dt);
    const spot = B.cookSpot(), P = DD.player, near = spot && toCounter(spot.o, P.x, P.y) < 2.4;
    if (near && !c.greeted) { c.greeted = true; B.act('idle', 1.5); B.say('hello', 3.6); }
    if (c.hold > 0) { c.hold -= dt; if (c.hold <= 0) B.act(c.state === 'serve' ? 'thumb' : 'idle', c.state === 'serve' ? 1.2 : 0); return; }
    // ambient loop: wipe the counter, flip a patty, stare into the middle distance
    const len = c.state === 'grill' ? 3.2 : c.state === 'wipe' ? 2.6 : near ? 4 : 2.2;
    if (c.t > len) { c.cycle++; B.act(near && c.cycle % 2 ? 'idle' : AMBIENT[c.cycle % AMBIENT.length]); }
    if (c.state === 'grill' && spot && DD.rand() < dt * 3) DD.fx.steam(spot.x - 0.2, spot.y - 0.6, 1, 46);
  };

  // ── stock (rolled once per visit) ────────────────────────────────────────
  function rollStock() {
    const P = DD.player, L = LUNCH(), out = [];
    const owned = new Set(P.boons.map((b) => b.id)), pool = D().boons.filter((b) => !owned.has(b.id));
    for (let i = 0; i < 2 && pool.length; i++) {
      const b = DD.pick(pool); pool.splice(pool.indexOf(b), 1);
      out.push({ id: 'b_' + b.id, group: 'special', name: b.name, icon: b.icon, desc: b.desc, rarity: b.rarity, cost: price(L.specialCost[b.rarity] || 40), buy: () => P.addBoon(b) });
    }
    for (const kind of ['weapon', 'utility']) {
      const n = kind === 'weapon' ? L.weaponStock : L.utilityStock;
      for (let i = 0, ex = []; i < n; i++) {
        const id = DD.loot.rollSupply(kind, ex); if (!id) break; ex.push(id);
        const d = kind === 'weapon' ? D().weapons[id] : D().utilities[id];
        out.push({ id: 'w_' + id, group: 'counter', kind, name: d.name, icon: d.icon, desc: d.desc, cost: price(d.cost || 50), buy: () => { const old = DD.loot.equipped(kind); DD.loot.equip(kind, id); return old; } });
      }
    }
    return out;
  }
  // Stevie's permanent unlocks (bought in the Mailroom on his day off, hub.js)
  const perk = (id) => !!(DD.hub && DD.hub.has('stevie', id));
  const price = (c) => Math.round((perk('discount') ? c * 0.8 : c) * (1 + ((DD.game.mods || []).indexOf('cuts') >= 0 ? DD.DATA.career.it.find((m) => m.id === 'cuts').prices : 0))); // Quarterly Target: Budget Cuts
  // the three menu-board items from the UI sheet
  function menuBoard() {
    const P = DD.player, L = LUNCH();
    return [
      { id: 'coffee', group: 'menu', label: 'BUY COFFEE', name: 'Coffee', icon: 'i_coffee', get cost() { return perk('refill') && !B.refillUsed ? 0 : price(L.coffee.cost); }, get sub() { return (perk('refill') && !B.refillUsed ? 'FREE REFILL · ' : '') + 'HEAL ' + L.coffee.heal + ' HP'; }, repeat: true,
        block: () => (P.hp >= P.maxHp ? 'Already at full health.' : null),
        buy: () => { if (perk('refill')) B.refillUsed = true; P.hp = Math.min(P.maxHp, P.hp + L.coffee.heal); DD.fx.heal(P.x, P.y, true); } },
      { id: 'lunch', group: 'menu', label: 'ORDER LUNCH', name: 'Lunch Combo', icon: 'i_burger', cost: price(L.lunch.cost + L.lunch.step * (P.lunches || 0)), sub: perk('combo') ? 'MAX HP UP · COMBO+' : 'MAX HP UP', repeat: true,
        block: () => ((P.lunches || 0) >= L.lunch.max ? 'Kitchen is out of the combo. ' + L.lunch.max + ' a shift.' : null),
        buy: () => { P.lunches = (P.lunches || 0) + 1; P.bonusHp = (P.bonusHp || 0) + L.lunch.maxHp; P.recompute(); P.hp = Math.min(P.maxHp, P.hp + L.lunch.heal + (perk('combo') ? 2 : 0)); DD.fx.heal(P.x, P.y, false); } },
      { id: 'donut', group: 'menu', label: 'BUY DONUT', name: 'Donut', icon: 'i_donut', cost: price(L.donut.cost), sub: 'SPEED BOOST', repeat: true,
        block: () => ((P.donuts || 0) >= L.donut.max ? 'Stevie cut you off. ' + L.donut.max + ' donuts a shift.' : null),
        buy: () => { P.donuts = (P.donuts || 0) + 1; P.recompute(); DD.fx.sprite('i_donut', P.x, P.y, 50, { life: 0.6, vz: 40, scale: 0.8, rot: 0 }); } },
    ];
  }

  // ── enter / leave ────────────────────────────────────────────────────────
  B.enter = function () {
    B.refillUsed = false;
    const G = DD.game, def = D().breakroom, W = DD.world, P = DD.player, dir = DD.director;
    G.phase = 'breakroom'; G.exit = null; G.floorKills = 0; G.ticketGoal = 0;
    W.load(def, G.floorN, D().blueprints[0]);
    DD.enemies.clear(); DD.combat.clear(); DD.hazards.reset(); DD.fx.reset(); DD.input.reset(); DD.loot.reset();
    DD.props.reset(); DD.bosses.reset(); DD.sideroom.reset(); G.clockOff = true; G.overtime = false;
    const sp = def.spawn || { x: 10.4, y: 3.3 }; P.x = sp.x; P.y = sp.y; // just stepped out of the lift
    P.state = 'free'; P.t = 0; P.atk = null; P.swing = null; P.trail.length = 0; P.charges = P.maxCharges(); P.invuln = 1; P.iframe = 0; P.overtime = 0;
    W.resolve(P);
    DD.render.buildGround(); DD.live.reset(W);
    dir.state = 'clear'; dir.def = def; dir.queue = []; dir.markers = []; dir.wave = -1;
    G.exit = W.exitFrom(def.elevator, 'ELEVATOR', 'elevator'); G.exit.setDoor = def.elevator.art || null; // set piece: the painted lift's sheet-16 doors
    G.floorLabel = 'Lunch break • Stevie\'s Burger Joint'; G.waveLabel = 'Elevator when ready';
    G.state = 'run'; G.clearT = 0; G.deadT = 0; G.timeScale = 1;
    B.cook = newCook(); B.stock = rollStock(); B.visits++;
    if (DD.menus) DD.menus.autosave();
    DD.ui.hide(); DD.ui.banner('LUNCH BREAK', 'Coffee machine, Stevie\'s counter, elevator down when you are done.', 2600);
  };
  B.leave = function () { // the elevator: on to the floor plan for the next floor
    const G = DD.game; G.exit = null; B.say('leave', 2); G.toBlueprint();
  };

  // ── buying ───────────────────────────────────────────────────────────────
  // returns { ok, msg } — shared by the vending machine and the counter menu
  B.menuBoard = menuBoard; // exposed for tools/qa/fixes.js
  B.purchase = function (it) {
    const P = DD.player;
    const why = it.block && it.block();
    if (why) return { ok: false, msg: why, kind: 'block' };
    if (P.sev < it.cost) { B.act('idle', 1.4); return { ok: false, msg: 'INSUFFICIENT FUNDS — $' + (it.cost - P.sev) + ' short.', kind: 'broke', line: B.say('broke') }; }
    const before = B.snapshot();
    P.sev -= it.cost; const old = it.buy();
    B.act('serve', 0.8); const line = B.say('buy');
    DD.audio.play('pick');
    if (it.group === 'counter' && old) DD.fx.float(P.x, P.y, 'EQUIPPED: ' + it.name.toUpperCase(), '#ffd35a', 16);
    return { ok: true, msg: B.diff(before, B.snapshot()), line };
  };
  B.snapshot = function () {
    const P = DD.player;
    return { HP: Math.ceil(P.hp) + '/' + P.maxHp, SPEED: '+' + Math.round(P.stats.moveSpeed * 100) + '%', PRIMARY: P.weapon().name, UTILITY: P.utility().name, BENEFITS: String(P.boons.length), BUDGET: '$' + P.sev };
  };
  B.diff = function (a, b) {
    const out = []; for (const k in a) if (a[k] !== b[k]) out.push(k + ' ' + a[k] + ' → ' + b[k]);
    return out.join('   ·   ');
  };

  B.buyCoffee = function (o) {
    const P = DD.player, L = LUNCH(), cx = o.x + o.w / 2, cy = o.y + o.h / 2;
    const r = B.purchase(menuBoard()[0]);
    if (r.ok) { DD.fx.steam(cx, cy, 8, 60); DD.fx.float(P.x, P.y - 0.4, '+' + L.coffee.heal + ' HP', '#9be08a', 20); }
    else { DD.fx.float(P.x, P.y - 0.4, r.kind === 'broke' ? 'INSUFFICIENT FUNDS' : r.msg.toUpperCase(), '#ff8a7a', 15); DD.fx.addShake(2); DD.audio.play('block'); }
  };

  B.openCounter = function () {
    const G = DD.game; if (G.state !== 'run' || G.phase !== 'breakroom') return;
    G.state = 'shop'; DD.input.reset(); B.act('idle');
    DD.ui.showLunch({
      menu: menuBoard(), stock: B.stock, line: B.say('browse', 99),
      purchase: B.purchase, snapshot: B.snapshot,
      onLeave: () => { G.state = 'run'; DD.input.reset(); B.say('leave', 3); B.act('thumb', 1); },
    });
  };
})();
