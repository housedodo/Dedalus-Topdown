/* fixtures.js — the interactive objects of floors 5-8 (sheets 16-18, art in fixart.js).
 *   Floor 5 Accounts : invoice stacks (arm, fuse, blackout), pneumatic tube, 3 keycards + safe, shredder
 *   Floor 6 Docket   : sliding shelves, gavel, evidence locker
 *   Floor 7 Boilers  : pressure valves, fuse box, dumpster
 *   Floor 8 Suite    : golden-parachute case, corner-office door
 * def.fixtures = ['invoice', ...] lists the types per floor; spots are picked deterministically from free, reachable floor.
 * Rules only here; drawing is called from render.js (F.draw), prompts and F presses go through loot.js.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const F = (DD.fix = { list: [], dark: 0, pressure: 0, hideT: 0, cards: 0 });
  const W = () => DD.world, P = () => DD.player, G = () => DD.game;
  const keyF = () => !!(DD.input && DD.input.keys && DD.input.keys['KeyF']);

  // type → footprint (tiles), solid, F reach
  const T = {
    invoice: { w: 0.7, h: 0.7, solid: true, art: 'invoice' },
    tube: { w: 0.8, h: 0.8, solid: true, art: 'tube' },
    card: { w: 0, h: 0, art: 'card' },
    safe: { w: 0.9, h: 0.9, solid: true, art: 'safe', wall: true },
    shredder: { w: 0.9, h: 0.7, solid: true, art: 'shredder' },
    shelf: { w: 2.0, h: 0.8, art: 'shelf', slide: 'x' },
    shelf2: { w: 0.8, h: 2.0, art: 'shelf2', slide: 'y' },
    gavel: { w: 0.7, h: 0.7, solid: true, art: 'gavel' },
    locker: { w: 0.9, h: 0.8, solid: true, art: 'locker', wall: true },
    valve: { w: 0.7, h: 0.7, solid: true, art: 'valve' },
    fuse: { w: 0.8, h: 0.6, solid: true, art: 'fuse', wall: true },
    dump: { w: 1.2, h: 0.8, solid: true, art: 'dump' },
    chute: { w: 0.9, h: 0.8, solid: true, art: 'chute' },
    door: { w: 0.9, h: 0.5, solid: true, art: 'door', wall: true },
  };
  const NAME = {
    invoice: { idle: 'idle', armed: 'armed', hot: 'fuse_hot', crit: 'critical', boom: 'exploded', paid: 'paid' },
    tube: { idle: 'idle', loaded: 'loaded', sending: 'sending', waiting: 'waiting', delivered: 'delivered', jammed: 'jammed' },
    safe: { locked: 'locked', one: 'one_card', ready: 'ready', opening: 'opening', open: 'open', looted: 'looted' },
    shredder: { idle: 'idle', hum: 'humming', feed: 'feeding', shred: 'shredding', jammed: 'jammed', empty: 'emptied' },
    card: { floor: 'floor', gone: 'gone' },
    shelf: { idle: 'idle', wa: 'warn_a', wb: 'warn_b', slide: 'sliding', stop: 'stopped', spill: 'spilled' },
    gavel: { ready: 'ready', raised: 'raised', strike: 'strike', shock: 'shock', spent: 'spent' },
    locker: { locked: 'locked', unlock: 'unlocking', open: 'open', reroll: 'reroll', empty: 'empty', used: 'used' },
    valve: { low: 'low', mid: 'mid', high: 'high', vent: 'venting', turn: 'turning', shut: 'shut' },
    fuse: { closed: 'closed', open: 'open', pulled: 'pulled', dark: 'dark', spark: 'sparking', reset: 'reset' },
    dump: { closed: 'closed', up: 'lid_up', occ: 'occupied', hide: 'hiding', pop: 'popped', dent: 'dented' },
    chute: { intact: 'intact', hover: 'hover', crack: 'cracking', open: 'open', lifted: 'lifted', empty: 'empty' },
    door: { disg: 'disguised', glow: 'seam_glow', ajar: 'ajar', open: 'open', closed: 'closed' },
  };
  NAME.shelf2 = NAME.shelf;
  const FLOAT = (x, y, t, c, s) => DD.fx.float(x, y, t, c || '#ffd35a', s || 14);
  const pay = (n, x, y, t) => { const p = P(); p.sev += n; G().runStats.sev += n; FLOAT(x, y - 0.4, '+$' + n + (t ? ' ' + t : ''), '#9be08a', 13); };
  const heal = (n) => { const p = P(); p.hp = Math.min(p.maxHp, p.hp + n); };

  // ── placement ──
  let seed = 1; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  function free(x, y, r) { const w = W(); return !w.hitsObstacle(x, y, r) && w.reachAt(x, y) && !(w.elevAt && w.tiers && w.tiers.length && w.elevAt(x, y) > 0); }
  function spotOk(x, y, spec, taken) {
    const w = W(), d = w.def || {}, sp = w.spawn;
    if (Math.hypot(x - sp.x, y - sp.y) < 5) return false;
    const far = (p, r) => p && Math.hypot(x - (p.x != null ? p.x : p[0]), y - (p.y != null ? p.y : p[1])) < r;
    if (far(d.bossAt, 7) || far(d.exit, 6.5) || far(d.spots && d.spots.exit, 6.5)) return false;
    for (const t of taken) if (Math.hypot(t.x - x, t.y - y) < 5.5) return false;
    if (spec.slide) { // track: clear for the whole travel
      for (let k = -4; k <= 4; k += 0.5) { const px = x + (spec.slide === 'x' ? k : 0), py = y + (spec.slide === 'y' ? k : 0); if (!free(px, py, 0.9)) return false; }
      return true;
    }
    if (!free(x, y, spec.wall ? 0.9 : spec.solid ? 1.6 : 0.8)) return false; // open floor, clear of walls and doorways, unless the object is meant to stand against one
    if (spec.wall) { let w = 0; for (const k of [[1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]]) if (W().hitsObstacle(x + k[0], y + k[1], 0.3)) w++; if (w < 1 || w > 2) return false; }
    return true;
  }
  F.reset = function (def) {
    const w = W();
    for (const f of F.list) if (f.o) { const i = w.obstacles.indexOf(f.o); if (i >= 0) w.obstacles.splice(i, 1); }
    F.list.length = 0; F.dark = 0; F.pressure = 0; F.hideT = 0; F.cards = 0; F.parachuteArmed = 0;
    if (!def || !def.fixtures) return;
    seed = (G().floorN || 1) * 7919 + 13;
    const cand = [];
    for (let y = 3; y < w.h - 3; y += 1) for (let x = 3; x < w.w - 3; x += 1) cand.push({ x: x + 0.5, y: y + 0.5 });
    for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = cand[i]; cand[i] = cand[j]; cand[j] = t; }
    const taken = [];
    for (const type of def.fixtures) {
      const spec = T[type]; if (!spec) continue;
      let at = null;
      for (const c of cand) { if (spotOk(c.x, c.y, spec, taken)) { at = c; break; } }
      if (!at) continue;
      taken.push(at);
      const f = { type, x: at.x, y: at.y, st: '', t: 0, cd: (type === 'invoice' || spec.slide) ? 4 + rnd() * 8 : 0, v: rnd() * 6, spec };
      init(f); F.list.push(f);
      if (spec.solid || spec.slide) {
        const o = { kind: 'fixture', x: f.x - spec.w / 2, y: f.y - spec.h / 2, w: spec.w, h: spec.h, z: 40, fixed: true, fix: f, draw: () => {} };
        f.o = o; w.obstacles.push(o);
      }
    }
  };
  function init(f) {
    const s = { invoice: 'idle', tube: 'idle', card: 'floor', safe: 'locked', shredder: 'idle', shelf: 'idle', shelf2: 'idle', gavel: 'ready', locker: 'locked', valve: 'low', fuse: 'closed', dump: 'closed', chute: 'intact', door: 'disg' }[f.type];
    f.st = s;
    if (f.spec.slide) { f.ax = f.x; f.ay = f.y; f.dir = 1; f.len = 3; f.pos = 0; f.shoved = false; }
  }
  const set = (f, s) => { f.st = s; f.t = 0; };

  // ── frame name ──
  F.frame = function (f) {
    const art = f.spec.art, nm = (NAME[f.type] || {})[f.st] || f.st;
    if (f.type === 'valve') return 'valve_' + (f.st === 'low' ? (F.pressure < 35 ? 'low' : F.pressure < 75 ? 'mid' : 'high') : nm);
    return art + '_' + nm;
  };

  // ── hooks used by loot.js ──
  const reach = (f, p, r) => {
    const s = f.spec, w = s.w || 0.4, h = s.h || 0.4, cx = DD.clamp(p.x, f.x - w / 2, f.x + w / 2), cy = DD.clamp(p.y, f.y - h / 2, f.y + h / 2);
    return Math.hypot(p.x - cx, p.y - cy) < r;
  };
  F.nearest = function (p) {
    let best = null, bd = 1e9;
    for (const f of F.list) {
      if (f.type === 'card' || f.type === 'shelf' || f.type === 'shelf2') continue;
      const s = f.spec, cx = DD.clamp(p.x, f.x - s.w / 2, f.x + s.w / 2), cy = DD.clamp(p.y, f.y - s.h / 2, f.y + s.h / 2), d = Math.hypot(p.x - cx, p.y - cy);
      if (d < 1.2 && d < bd && F.prompt(f)) { bd = d; best = f; }
    }
    return best ? { f: best, d: bd } : null;
  };
  F.prompt = function (f) {
    const p = P(), z = 70, base = { x: f.x, y: f.y, z, col: '#ffd35a' };
    const t = (text, col) => Object.assign({}, base, { text, col: col || base.col });
    switch (f.type) {
      case 'tube': if (f.st === 'idle') return t('[F] SEND A COIN $5' + (p.sev < 5 ? ' (too poor)' : ''), p.sev < 5 ? '#ff8a7a' : '#ffd35a'); if (f.st === 'delivered') return t('[F] COLLECT THE REFUND'); if (f.st === 'jammed') return t('[F] BANG ON THE TUBE'); return null;
      case 'safe': if (f.st === 'looted') return null; return F.cards >= 3 ? t('[F] CRACK THE SAFE') : t('SAFE: NEEDS 3 KEYCARDS (' + F.cards + '/3)', '#aab');
      case 'shredder': return f.st === 'idle' && f.cd <= 0 ? t('[F] SHRED YOUR TROUBLES') : null;
      case 'gavel': return f.st === 'ready' ? t('[F] BANG THE GAVEL: SILENCE IN COURT') : null;
      case 'locker': return f.st === 'locked' ? t('[F] OPEN EVIDENCE: 1 FREE RE-ROUTE') : null;
      case 'valve': return F.pressure > 5 ? t('[HOLD F] BLEED PRESSURE ' + Math.round(F.pressure) + '%', F.pressure > 70 ? '#ff8a7a' : '#7fe8ff') : null;
      case 'fuse': return f.st === 'closed' && f.cd <= 0 ? t('[F] PULL THE FUSES: LIGHTS OUT FOR ALL') : null;
      case 'dump': return f.st === 'closed' && f.cd <= 0 ? t('[F] HIDE IN THE DUMPSTER') : null;
      case 'chute': return t(F.parachuteArmed > 0 ? '[F] AGAIN: CASH OUT AND END THE RUN' : '[F] GOLDEN PARACHUTE: CASH OUT (+$150, RUN ENDS)', '#ffd35a');
      case 'door': return f.st === 'disg' || f.st === 'glow' ? t('[F] THE CORNER OFFICE DOOR') : null;
    }
    return null;
  };
  F.interact = function (f) {
    const p = P();
    switch (f.type) {
      case 'tube':
        if (f.st === 'idle' && p.sev >= 5) { p.sev -= 5; set(f, 'sending'); DD.audio.play('pick'); FLOAT(f.x, f.y, '-$5 coin sent'); }
        else if (f.st === 'delivered') { pay(12, f.x, f.y, 'REFUND'); set(f, 'idle'); }
        else if (f.st === 'jammed') { set(f, 'idle'); DD.fx.addShake(2); }
        return true;
      case 'safe':
        if (F.cards >= 3 && f.st !== 'looted') { set(f, 'opening'); }
        return true;
      case 'shredder':
        if (f.st === 'idle' && f.cd <= 0) { set(f, 'shred'); p.stickT = 0; p.rootT = 0; p.gagT = 0; for (const e of DD.enemies.list) { e.debt = 0; } FLOAT(f.x, f.y, 'RECEIPTS SHREDDED', '#7fe8ff'); f.cd = 25; }
        return true;
      case 'gavel':
        if (f.st === 'ready') { set(f, 'strike'); DD.fx.addShake(8); DD.fx.addHitstop(0.08); for (const e of DD.enemies.list) if (!e.dead) { e.slowT = 1.5; e.slowAmt = 0.95; } FLOAT(f.x, f.y, 'ORDER! ORDER!', '#ffd35a', 18); }
        return true;
      case 'locker':
        if (f.st === 'locked') { set(f, 'unlock'); G().freeRerolls = (G().freeRerolls || 0) + 1; FLOAT(f.x, f.y, 'FREE RE-ROUTE BANKED', '#9be08a'); }
        return true;
      case 'valve': return true; // held: handled in update
      case 'fuse':
        if (f.st === 'closed' && f.cd <= 0) { set(f, 'pulled'); F.dark = 10; F.darkSlow = true; FLOAT(f.x, f.y, 'LIGHTS OUT', '#7fe8ff', 18); DD.fx.addShake(4); }
        return true;
      case 'dump':
        if (f.st === 'closed' && f.cd <= 0) { set(f, 'occ'); F.hideT = 3; p.invuln = Math.max(p.invuln || 0, 3); p.rootT = Math.max(p.rootT || 0, 3); FLOAT(f.x, f.y, 'SHHH...', '#cfeaff'); }
        return true;
      case 'chute':
        if (F.parachuteArmed > 0) { set(f, 'open'); pay(150, f.x, f.y, 'GOLDEN PARACHUTE'); const g = G(); g.state = 'won'; g.runStats.won = true; g.runStats.cashed = true; DD.menus.onWin(); }
        else { F.parachuteArmed = 4; set(f, 'crack'); DD.ui.banner('GOLDEN PARACHUTE', 'Press F again to cash out. The run ends now: the boss is somebody else\'s problem.', 2400); }
        return true;
      case 'door':
        if (f.st === 'disg' || f.st === 'glow') { set(f, 'ajar'); pay(60, f.x, f.y, 'CORNER OFFICE'); heal(p.maxHp); FLOAT(f.x, f.y - 0.5, 'FULL HEAL', '#9be08a', 16); DD.audio.play('pick'); }
        return true;
    }
    return false;
  };

  // a player swing: invoice stacks can be slapped out of the printer while the fuse burns
  F.swingHit = function (p, a) {
    for (const f of F.list) {
      if (f.type !== 'invoice' || (f.st !== 'armed' && f.st !== 'hot' && f.st !== 'crit')) continue;
      const d = Math.hypot(f.x - p.x, f.y - p.y); if (d > a.range + 0.8) continue;
      if (d > 0.4 && Math.abs(DD.angleDiff(p.atkAng, Math.atan2(f.y - p.y, f.x - p.x))) > a.arc / 2 + 0.9) continue;
      set(f, 'paid'); f.cd = 14; pay(5, f.x, f.y, 'INVOICE PAID'); DD.fx.addHitstop(0.04); DD.fx.paper && DD.fx.paper(f.x, f.y, 6, 30);
    }
  };
  F.hiding = () => F.hideT > 0;

  // ── tick ──
  function fighting() { const s = DD.director && DD.director.state; return s === 'fight' || s === 'boss'; }
  function nearestValve() { const p = P(); let b = null, bd = 1e9; for (const v of F.list) if (v.type === 'valve' && v.st !== 'vent') { const d = Math.hypot(v.x - p.x, v.y - p.y); if (d < bd) { bd = d; b = v; } } return b; }
  F.update = function (dt) {
    const g = G(), p = P(); if (g.phase !== 'floor' || g.state !== 'run') return;
    if (F.dark > 0) { F.dark -= dt; if (F.darkSlow) for (const e of DD.enemies.list) if (!e.dead) { e.slowT = Math.max(e.slowT || 0, 0.2); e.slowAmt = Math.max(e.slowAmt || 0, 0.3); } if (F.dark <= 0) F.darkSlow = false; }
    if (F.parachuteArmed > 0) F.parachuteArmed -= dt;
    if (F.hideT > 0) { F.hideT -= dt; if (F.hideT <= 0) for (const f of F.list) if (f.type === 'dump' && f.st === 'occ') { set(f, 'pop'); f.cd = 20; for (const e of DD.enemies.list) if (!e.dead && Math.hypot(e.x - f.x, e.y - f.y) < 2.6) { e.slowT = 1; e.slowAmt = 0.8; } DD.fx.addShake(4); } }
    // pressure: rises while a fight is on; the valves share one gauge
    if (F.list.some((f) => f.type === 'valve')) {
      if (fighting()) F.pressure = Math.min(100, F.pressure + dt * 1.6);
      let bleeding = false;
      for (const f of F.list) if (f.type === 'valve' && keyF() && reach(f, p, 1.2)) bleeding = true;
      if (bleeding) F.pressure = Math.max(0, F.pressure - dt * 14);
      for (const f of F.list) if (f.type === 'valve') {
        f.t += dt;
        if (f.st === 'vent') { if ((f.hurt = (f.hurt || 0) - dt) <= 0) { f.hurt = 0.4; if (f.t > 0.8 && Math.hypot(p.x - f.x, p.y - f.y) < 1.8) DD.combat.hurtPlayer(1, f.x, f.y); } if (f.t > 3) { set(f, 'low'); } }
        else if (F.pressure >= 100 && f.st !== 'vent' && f === nearestValve()) { set(f, 'vent'); F.pressure = 45; DD.fx.addShake(5); FLOAT(f.x, f.y, 'PSSSHHH!', '#ff8a7a', 16); }
        else if (bleeding && reach(f, p, 1.2)) { if (f.st !== 'turn') set(f, 'turn'); }
        else if (f.st === 'turn') set(f, 'low');
      }
    }
    for (const f of F.list) {
      f.t += (f.type === 'valve' ? 0 : dt); if (f.cd > 0 && f.type !== 'invoice') f.cd -= dt;
      switch (f.type) {
        case 'invoice': {
          if (f.cd > 0) f.cd -= dt;
          if (f.st === 'idle' && f.cd <= 0 && fighting()) set(f, 'armed');
          else if (f.st === 'armed' && f.t > 0.8) set(f, 'hot');
          else if (f.st === 'hot' && f.t > 2.6) set(f, 'crit');
          else if (f.st === 'crit' && f.t > 2.6) { // the stack goes up: blast, paper, and the lights follow
            set(f, 'boom'); f.cd = 18; DD.fx.addShake(9); DD.fx.addHitstop(0.06); DD.fx.paper && DD.fx.paper(f.x, f.y, 14, 40);
            if (Math.hypot(p.x - f.x, p.y - f.y) < 2.4) DD.combat.hurtPlayer(1, f.x, f.y);
            for (const e of DD.enemies.list) if (!e.dead && Math.hypot(e.x - f.x, e.y - f.y) < 2.4) { e.slowT = 1; e.slowAmt = 0.6; }
            F.dark = Math.max(F.dark, 8); F.darkSlow = false; FLOAT(f.x, f.y, 'AUDIT BLACKOUT', '#ff8a7a', 18);
          } else if ((f.st === 'boom' || f.st === 'paid') && f.t > 2) set(f, 'idle');
          break;
        }
        case 'tube':
          if (f.st === 'sending' && f.t > 1.2) { if (DD.rand() < 0.2) set(f, 'jammed'); else set(f, 'waiting'); }
          else if (f.st === 'waiting' && f.t > 5) set(f, 'delivered');
          break;
        case 'card': if (f.st === 'floor' && Math.hypot(p.x - f.x, p.y - f.y) < 1.1) { set(f, 'gone'); F.cards++; FLOAT(f.x, f.y, 'KEYCARD ' + F.cards + '/3', '#7fe8ff'); DD.audio.play('pick'); } break;
        case 'safe':
          if (f.st === 'locked' || f.st === 'one' || f.st === 'ready') f.st = F.cards >= 3 ? 'ready' : F.cards >= 1 ? 'one' : 'locked';
          else if (f.st === 'opening' && f.t > 1.2) { set(f, 'open'); pay(40, f.x, f.y, 'THE SAFE'); heal(1); }
          else if (f.st === 'open' && f.t > 1.5) set(f, 'looted');
          break;
        case 'shredder': if (f.st === 'shred' && f.t > 1.4) { if (DD.rand() < 0.2) set(f, 'jammed'); else set(f, 'idle'); } else if (f.st === 'jammed' && f.t > 4) set(f, 'idle'); break;
        case 'gavel': if (f.st === 'strike' && f.t > 0.5) set(f, 'spent'); break;
        case 'locker': if (f.st === 'unlock' && f.t > 0.8) set(f, 'used'); break;
        case 'fuse': if (f.st === 'pulled' && f.t > 0.6) set(f, 'dark'); else if (f.st === 'dark' && F.dark <= 0) set(f, 'reset'); else if (f.st === 'reset' && f.t > 2) { set(f, 'closed'); f.cd = 30; } break;
        case 'dump': if (f.st === 'pop' && f.t > 1.5) set(f, 'closed'); break;
        case 'chute': if (f.st === 'crack' && f.t > 4) set(f, 'intact'); break;
        case 'door': if (f.st === 'disg' && Math.hypot(p.x - f.x, p.y - f.y) < 3.5) set(f, 'glow'); else if (f.st === 'glow' && Math.hypot(p.x - f.x, p.y - f.y) > 4.5) set(f, 'disg'); else if (f.st === 'ajar' && f.t > 0.8) set(f, 'open'); break;
        case 'shelf': case 'shelf2': slide(f, dt); break;
      }
    }
  };

  function slide(f, dt) {
    const sl = f.spec.slide, w = W(), p = P();
    if (f.st === 'idle') { f.ax = f.x; f.ay = f.y; if (fighting() && f.cd <= 0) { set(f, 'wa'); } return; }
    if (f.st === 'wa' || f.st === 'wb') { f.st = ((f.t * 6) | 0) % 2 ? 'wb' : 'wa'; if (f.t > 2.2) { set(f, 'slide'); f.shoved = false; DD.fx.addShake(3); } return; }
    if (f.st === 'slide') {
      const step = Math.min(dt, 0.05) * 7.5 * f.dir, o = f.o;
      const nx = f.x + (sl === 'x' ? step : 0), ny = f.y + (sl === 'y' ? step : 0), moved = (sl === 'x' ? nx - f.ax : ny - f.ay) * f.dir;
      if (moved > f.len) { set(f, 'stop'); f.dir = -f.dir; f.cd = 12 + rnd() * 8; DD.fx.addShake(4); return; }
      // shove whoever stands in the way along the track; once per slide they also get hurt
      const hw = f.spec.w / 2 + 0.35, hh = f.spec.h / 2 + 0.35;
      const hit = (q) => Math.abs(q.x - nx) < hw && Math.abs(q.y - ny) < hh;
      if (hit(p)) { if (sl === 'x') p.x += step; else p.y += step; w.resolve(p); if (!f.shoved) { f.shoved = true; DD.combat.hurtPlayer(1, f.x, f.y); } }
      for (const e of DD.enemies.list) if (!e.dead && hit(e)) { if (sl === 'x') e.x += step; else e.y += step; }
      f.x = nx; f.y = ny; if (o) { o.x = f.x - f.spec.w / 2; o.y = f.y - f.spec.h / 2; }
      return;
    }
    if (f.st === 'stop' && f.t > 0.6) set(f, 'spill');
    else if (f.st === 'spill' && f.t > 1.5) { set(f, 'idle'); }
  }

  // ── drawing (called from render.js with the world ctx) ──
  const imgs = {};
  function im(name) { let i = imgs[name]; if (i) return i.ok ? i.img : null; const a = DD.fixArt && DD.fixArt[name]; if (!a) return null; const img = new Image(); i = imgs[name] = { img, ok: false }; img.onload = () => { i.ok = true; }; img.src = a.src; return null; }
  F.draw = function (ctx, f) {
    const sx = DD.iso.sx, sy = DD.iso.sy, name = F.frame(f), a = DD.fixArt[name], img = im(name); if (!a) return;
    const x = sx(f.x, f.y), y = sy(f.x, f.y);
    if (f.spec.slide) { // brass track under the shelf
      const sl = f.spec.slide, k = f.len, a0 = sl === 'x' ? [f.ax - (f.dir < 0 ? k : 0), f.ay] : [f.ax, f.ay - (f.dir < 0 ? k : 0)], a1 = sl === 'x' ? [a0[0] + k, a0[1]] : [a0[0], a0[1] + k];
      const warn = f.st === 'wa' || f.st === 'wb';
      ctx.save(); ctx.strokeStyle = warn ? (f.st === 'wa' ? '#ffd35a' : '#ff8a4a') : 'rgba(160,130,60,0.55)'; ctx.lineWidth = warn ? 5 : 3; ctx.beginPath(); ctx.moveTo(sx(a0[0], a0[1]), sy(a0[0], a0[1])); ctx.lineTo(sx(a1[0], a1[1]), sy(a1[0], a1[1])); ctx.stroke(); ctx.restore();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(x, y + (f.spec.slide ? 20 : 0), Math.max(10, a.w * 0.38), 6, 0, 0, Math.PI * 2); ctx.fill();
    if (img) { if (f.spec.slide) { ctx.save(); ctx.translate(x, y + 20); if (f.type === 'shelf') ctx.scale(-1, 1); ctx.drawImage(img, -a.ax, -a.ay, a.w, a.h); ctx.restore(); } else ctx.drawImage(img, x - a.ax, y - a.ay, a.w, a.h); }
    if (f.type === 'card' && f.st === 'floor') { ctx.save(); ctx.globalAlpha = 0.5 + 0.3 * Math.sin(DD.game.time * 5); ctx.fillStyle = '#7fe8ff'; ctx.beginPath(); ctx.arc(x, y - 8, 11, 0, 6.3); ctx.fill(); ctx.restore(); }
  };
})();
