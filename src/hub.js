/* hub.js — the Sub-Basement Mailroom (meta-progression hub) and the career ledger.
 *
 *   title ─START SHIFT─▶ slot ─▶ MAILROOM (G.phase 'hub') ─freight elevator─▶ floor 1 … ─death─▶ EXIT INTERVIEW
 *                                   ▲                                                              │
 *                                   └──────────────[ RETURN TO SUB-BASEMENT MAILROOM ]─────────────┘
 *
 * Mailroom NPCs ([F] opens their desk window, UI.showDesk):
 *   Severance Desk (clerk)   SEVERANCE_PAY → permanent stat upgrades          (career.upgrades)
 *   Commendation Board       COMMENDATIONS → starting primary for next shift   (career.starters)
 *   Stevie (day off)         SEVERANCE_PAY → permanent lunch-break buffs       (career.stevie)
 *   IT Guy                   COMMENDATIONS → unlock, then toggle run modifiers (career.it)
 * The ledger itself is DD.menus.meta (localStorage 'dyscorp.meta'): severance, commend, upg{}, starters{}, starter,
 * stevie{}, itOwned{}, itOn{}. Everything a shift starts with is applied in H.applyCareer().
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const H = (DD.hub = { npcs: [] });
  const D = () => DD.DATA, C = () => D().career;
  const M = () => DD.menus.meta, save = () => DD.menus.saveMeta();

  // ── ledger helpers ───────────────────────────────────────────────────────
  H.rank = (id) => (M().upg[id] || 0);
  H.upgCost = (u) => u.base * (H.rank(u.id) + 1);
  H.has = (group, id) => !!(M()[group] && M()[group][id]);
  H.rankOk = (need) => !need || DD.sys.rankIdx() >= need; // Quarterly Targets need Supervisor, variants need Associate
  H.activeMods = () => C().it.filter((m) => M().itOn[m.id] && M().itOwned[m.id] && H.rankOk(m.rank));

  // stats / start values a new shift gets from the career
  H.careerMods = function () {
    const m = {}; let start = 0; const add = (mods, n) => { for (const k in mods || {}) m[k] = (m[k] || 0) + mods[k] * n; };
    for (const u of C().upgrades) { const n = H.rank(u.id); if (!n) continue; add(u.mods, n); start += (u.start || 0) * n; }
    if (H.has('stevie', 'bagged')) add({ maxHp: 1 }, 1);
    for (const it of H.activeMods()) add(it.mods, 1);
    return { mods: m, start };
  };
  H.applyCareer = function () { // called by menus.startNew after G.newRun
    const G = DD.game, P = DD.player, cm = H.careerMods(), mods = H.activeMods();
    P.perkMods = cm.mods; P.recompute(); P.hp = P.maxHp; P.sev += cm.start;
    G.modThreat = mods.reduce((s, x) => s + (x.threat || 0), 0);
    G.parMul = mods.reduce((s, x) => s * (x.par || 1), 1);
    G.bossHpMul = mods.reduce((s, x) => s + (x.bossHp || 0), 0);
    G.modSev = mods.reduce((s, x) => s + (x.sev || 0), 0);
    G.mods = mods.map((x) => x.id);
    const vo = {}, mv = M().variantOn || {}; // Commendation Board variants: one per weapon, owned + rank allows it
    if (H.rankOk(1)) for (const w in mv) if (mv[w] && M().variants && M().variants[mv[w]]) vo[w] = mv[w];
    D().variantOn = vo;
    const st = M().starter; D().weapon = st && D().weapons[st] && (st === 'posterClub' || H.has('starters', st)) ? st : 'posterClub';
    if (mods.some((x) => x.startBoon)) { const b = DD.pick(D().boons); P.addBoon(b); }
  };

  // what a finished shift pays out (Exit Interview)
  H.payout = function () {
    const G = DD.game, rs = G.runStats, po = C().payout, cm = C().commend, floors = Math.max(0, G.floorN - (rs.won && !rs.cashed ? 0 : 1)), bosses = rs.bosses || 0;
    const base = floors * po.perFloor + rs.kills * po.perKill + Math.round(rs.sev * po.budgetPct) + bosses * po.perBoss;
    return { floors, bosses, severance: Math.round(base * (1 + (G.modSev || 0))), commend: floors * cm.perFloor + bosses * cm.perBoss + (rs.underPar || 0) * cm.underPar };
  };
  H.bank = function (p) { const m = M(); m.severance += p.severance; m.commend += p.commend; save(); };

  // ── the room ─────────────────────────────────────────────────────────────
  H.enter = function () {
    const G = DD.game, W = DD.world, P = DD.player, dir = DD.director, def = D().mailroom;
    G.phase = 'hub'; G.state = 'run'; G.exit = null; G.floorKills = 0; G.ticketGoal = 0; G.clockOff = true; G.overtime = false;
    G.floorN = 1; G.bp = D().blueprints[0];
    W.load(def, 1, G.bp);
    H.npcs = def.npcs.map((n) => {
      const cx = def.set ? n.x : W.w / 2 + n.cx, cy = def.set ? n.y : W.h / 2 + n.cy; // a set piece places them in absolute tiles
      const o = { kind: 'npc', npc: n, x: cx - n.w / 2, y: cy - n.h / 2, w: n.w, h: n.h, z: 60, brk: false, hp: 0, maxHp: 0, hitT: -9, zb: 0, use: n.use, frame: 0, ft: DD.rr(2, 4), line: '', lineT: 0 };
      o.draw = drawNpc; W.obstacles.push(o); return o;
    });
    DD.enemies.clear(); DD.combat.clear(); DD.hazards.reset(); DD.fx.reset(); DD.input.reset(); DD.loot.reset(); DD.props.reset(); DD.bosses.reset(); DD.sideroom.reset();
    G.timeScale = 1; G.slowT = 0; G.deadT = 0; G.mods = []; // a death leaves 0.3x slow motion and the old run's state behind
    P.bonusHp = 0; P.donuts = 0; P.lunches = 0; P.redTape = []; P.reset();
    P.dead = false; P.x = def.spawn ? W.spawn.x : W.w / 2; P.y = def.spawn ? W.spawn.y : W.h / 2 + 3.4; P.state = 'free'; P.t = 0; P.atk = null; P.swing = null; P.trail.length = 0; P.invuln = 0.5; P.iframe = 0; P.vx = P.vy = 0;
    W.resolve(P); DD.render.buildGround(); DD.live.reset(W);
    dir.state = 'clear'; dir.def = def; dir.queue = []; dir.markers = []; dir.wave = -1;
    G.exit = W.exitFrom(def.elevator, 'FREIGHT ELEVATOR', 'freight'); G.exit.setDoor = def.elevator.art || null;
    G.floorLabel = 'Sub-Basement • Mailroom'; G.waveLabel = 'Elevator up when ready';
    DD.ui.hide(); DD.ui.banner('SUB-BASEMENT MAILROOM', 'Job title: ' + DD.sys.rankLine() + '. Elevator up when ready.', 2600);
  };
  H.leave = function () { // freight elevator: start the shift with whatever the career gives
    const G = DD.game; G.exit = null;
    G.newRun(); H.applyCareer(); if (DD.menus) DD.menus.onShiftStart();
  };
  H.update = function (dt) {
    if (DD.game.phase !== 'hub') return;
    const P = DD.player;
    for (const o of H.npcs) {
      o.ft -= dt; o.lineT = Math.max(0, o.lineT - dt);
      if (o.ft <= 0) { o.ft = DD.rr(2.5, 5); o.frame = (o.frame + 1) % o.npc.art.length; }
      const near = Math.hypot(P.x - (o.x + o.w / 2), P.y - (o.y + o.h / 2)) < 2.6;
      if (near && !o.greeted) { o.greeted = true; H.say(o); }
      if (!near && o.lineT <= 0) o.greeted = false;
    }
  };
  H.say = function (o, text) { const L = C().lines; o.line = text || DD.pick(L[o.npc.id] || L.clerk); o.lineT = 3.4; return o.line; };

  // ── [F] prompts ──────────────────────────────────────────────────────────
  const NAMES = { severance: 'SEVERANCE DESK', it: 'IT SUPPORT', stevie: 'TALK TO STEVIE', board: 'COMMENDATION BOARD' };
  H.prompt = (o) => ({ text: '[F] ' + NAMES[o.use], col: '#ffd35a', below: true });
  H.use = function (o) {
    if (o.npc) H.say(o);
    DD.audio.play('ui'); DD.game.state = 'shop'; DD.input.reset();
    openDesk(o.use, o);
  };

  // ── desk windows ─────────────────────────────────────────────────────────
  function openDesk(use, o) {
    const m = M(), W = D().weapons, L = C().lines;
    const ctx = { use, title: '', face: '', line: o && o.line ? o.line : '', note: '', cards: [], onLeave: () => { DD.game.state = 'run'; DD.input.reset(); } };
    const refresh = () => { build(); DD.ui.showDesk(ctx); };
    const card = (c) => ctx.cards.push(c);
    function build() {
      ctx.cards = []; ctx.cur = { severance: m.severance, commend: m.commend };
      if (use === 'severance') {
        ctx.title = 'SEVERANCE DESK — PERMANENT UPGRADES'; ctx.face = 'clerk_stamp'; ctx.note = 'Paid in SEVERANCE. Every shift you start gets these.';
        for (const u of C().upgrades) {
          const n = H.rank(u.id), maxed = n >= u.max, cost = H.upgCost(u);
          card({ icon: u.icon, name: u.name, desc: u.desc, tag: 'RANK ' + n + ' / ' + u.max, price: maxed ? 'VESTED' : '$' + cost, poor: !maxed && m.severance < cost, sold: maxed,
            act: () => { if (maxed) return 'Fully vested.'; if (m.severance < cost) return 'Insufficient severance.'; m.severance -= cost; m.upg[u.id] = n + 1; save(); return 'Filed: ' + u.name + ' rank ' + (n + 1) + '.'; } });
        }
      } else if (use === 'board') {
        ctx.title = 'COMMENDATION BOARD — STARTING PRIMARY'; ctx.face = 'medal'; ctx.note = 'Paid in COMMENDATIONS. Pick what you carry out of the elevator.';
        for (const s of C().starters) {
          const w = W[s.id]; if (!w) continue; const own = s.cost === 0 || H.has('starters', s.id), on = (m.starter || 'posterClub') === s.id;
          card({ icon: w.icon, name: w.name, desc: w.desc || '', tag: on ? 'EQUIPPED' : own ? 'UNLOCKED' : 'LOCKED', price: on ? '✓' : own ? 'EQUIP' : s.cost + ' ★', poor: !own && m.commend < s.cost, sold: on,
            act: () => { if (!own) { if (m.commend < s.cost) return 'Not enough commendations.'; m.commend -= s.cost; m.starters[s.id] = 1; } m.starter = s.id; save(); return w.name + ' requisitioned for your next shift.'; } });
        }
        // weapon variants: from the rank of Associate. One variant per weapon is switched on at a time.
        const okRank = H.rankOk(1), rk = C().ranks[1].name; m.variants = m.variants || {}; m.variantOn = m.variantOn || {};
        for (const v of C().variants) {
          const w = W[v.weapon]; if (!w) continue; const own = !!m.variants[v.id], on = own && m.variantOn[v.weapon] === v.id;
          card({ icon: w.icon, name: v.name, desc: v.desc + ' (Variant of the ' + w.name + '.)', tag: !okRank ? 'NEEDS ' + rk.toUpperCase() : on ? 'VARIANT ON' : own ? 'VARIANT OFF' : 'VARIANT', price: !okRank ? '—' : own ? (on ? 'SWITCH OFF' : 'SWITCH ON') : v.cost + ' ★', poor: okRank && !own && m.commend < v.cost, on,
            act: () => {
              if (!okRank) return 'Variants open up at the rank of ' + rk + '.';
              if (!own) { if (m.commend < v.cost) return 'Not enough commendations.'; m.commend -= v.cost; m.variants[v.id] = 1; m.variantOn[v.weapon] = v.id; save(); return v.name + ' issued. It replaces the ' + w.name + ' whenever you carry one.'; }
              m.variantOn[v.weapon] = on ? null : v.id; save(); return v.name + (on ? ' switched off.' : ' switched on.');
            } });
        }
      } else if (use === 'stevie') {
        ctx.title = 'STEVIE — DAY OFF'; ctx.face = 'stv_shrug_big'; ctx.note = 'Paid in SEVERANCE. Permanent perks at every lunch break.';
        for (const s of C().stevie) {
          const own = H.has('stevie', s.id);
          card({ icon: s.icon, name: s.name, desc: s.desc, tag: own ? 'ON THE MENU' : 'PERMANENT', price: own ? '✓' : '$' + s.cost, poor: !own && m.severance < s.cost, sold: own,
            act: () => { if (own) return 'Already on the menu.'; if (m.severance < s.cost) return 'Bring more severance, chief.'; m.severance -= s.cost; m.stevie[s.id] = 1; save(); return 'Stevie writes "' + s.name + '" on a napkin and pins it up.'; } });
        }
      } else if (use === 'it') {
        ctx.title = 'IT SUPPORT — RUN MODIFIERS + QUARTERLY TARGETS'; ctx.face = 'it_cross'; ctx.note = 'Unlock with COMMENDATIONS, toggle before a shift. Active modifiers raise severance. Quarterly Targets need the rank of ' + C().ranks[3].name + '.';
        for (const it of C().it) {
          const own = H.has('itOwned', it.id), on = own && H.has('itOn', it.id), okR = H.rankOk(it.rank), rk = it.rank ? C().ranks[it.rank].name : '';
          if (!okR) { card({ icon: 'stopwatch', name: it.name, desc: it.desc + ' (Quarterly Target.)', tag: 'NEEDS ' + rk.toUpperCase(), price: '—', poor: false, act: () => 'Quarterly Targets are for ' + rk + 's and up. Clear more floors.' }); continue; }
          card({ icon: it.rank ? 'stopwatch' : 'keycard', name: it.name, desc: it.desc + (it.sev ? ' Severance +' + Math.round(it.sev * 100) + '%.' : ''), tag: (it.rank ? 'TARGET · ' : '') + (on ? 'ACTIVE' : own ? 'OFF' : 'LOCKED'), price: own ? (on ? 'DISABLE' : 'ENABLE') : it.cost + ' ★', poor: !own && m.commend < it.cost, on,
            act: () => { if (!own) { if (m.commend < it.cost) return 'Need more commendations.'; m.commend -= it.cost; m.itOwned[it.id] = 1; m.itOn[it.id] = 1; save(); return it.name + ' installed. Do not tell Compliance.'; } m.itOn[it.id] = on ? 0 : 1; save(); return it.name + (on ? ' disabled.' : ' enabled.'); } });
        }
      }
      void L;
    }
    ctx.buy = (i) => { const c = ctx.cards[i]; if (!c) return; const msg = c.act(); DD.audio.play(c.poor ? 'block' : 'stamp'); build(); ctx.msg = msg; DD.ui.showDesk(ctx); };
    refresh();
  }

  // ── drawing (render.js calls o.draw) ─────────────────────────────────────
  function drawNpc(g, o) {
    const im = DD.render.uimc(o.npc.art[o.frame]) || DD.render.uimc(o.npc.art[0]); if (!im) return;
    const iso = DD.iso, cx = o.x + o.w / 2, cy = o.y + o.h / 2, x = iso.sx(cx, cy), y = iso.sy(o.x + o.w, o.y + o.h);
    g.save(); g.globalAlpha = 0.3; g.fillStyle = '#000'; g.beginPath(); g.ellipse(x, y - 4, im.width * 0.42, 7, 0, 0, Math.PI * 2); g.fill(); g.restore();
    g.drawImage(im, Math.round(x - im.width / 2), Math.round(y - im.height + 2));
    o.head = [x, y - im.height];
  }
})();
