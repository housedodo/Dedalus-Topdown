/* player.js — the player: state machine (free / attack / charge / dash), stats from Patents, skills.
 * States:  free → attack → free      (light chain, cancellable by dash at ANY time)
 *          free → charge → attack    (hold RMB, release = heavy)
 *          any  → dash → free        (i-frames; opens the Dash Strike window)
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const P = (DD.player = {});
  const AIM_OFF = 16; // px: aim at chest height, not at the feet

  function blankStats() {
    return { lightDmg: 0, heavyDmg: 0, dashStrike: 0, dashCharges: 0, dashRecharge: 0, dashDamage: 0, burnDps: 0, burnTime: 0, slowOnHit: 0, crit: 0, maxHp: 0, healOnClear: 0, sev: 0, escCd: 0, escRadius: 0, staples: 0, pierce: 0, killExplode: 0, moveSpeed: 0, attackSpeed: 0, kb: 0, resist: 0, waveShield: 0, coffeeBonus: 0, maxHpPct: 0,
      // departments (systems.js)
      writeUp: 0, writeUpHeavy: 0, termDmg: 0, termHeal: 0, termPay: 0, replyAll: 0, writeSlow: 0, chainChance: 0, chainN: 0, chainDmg: 0, chainSlam: 0, chainPay: 0,
      slamAlways: 0, slamDmg: 0, slamWrite: 0, slamPay: 0, slamHold: 0, propDmg: 0, interest: 0, killPay: 0, critPay: 0, critMul: 0,
      reflect: 0, dashReflect: 0, closePay: 0, holdOnEsc: 0, holdChance: 0 };
  }
  P.blankStats = blankStats;
  const addMods = (S, mods) => { for (const k in mods) S[k] = (S[k] || 0) + mods[k]; };

  P.reset = function () {
    const D = DD.DATA.player;
    Object.assign(P, {
      x: 0, y: 0, r: D.radius, hp: D.hp, maxHp: D.hp, aim: 0, state: 'free', t: 0, combo: 0, atk: null, atkAng: 0, hitSet: null,
      charges: D.dash.charges, dashDir: 0, iframe: 0, invuln: 0, flash: 0, qcd: 0, ecd: 0, chargeT: 0, strikeUntil: -1, lastEnd: -9,
      boons: [], stats: blankStats(), sev: 0, trail: [], trailT: 0, swing: null, dead: false, mouseW: { x: 0, y: 0 }, moving: false, walkT: 0,
      overtime: 0, tagCounts: {}, shield: 0, hurtT: 0, guardT: 0, counterUntil: 0, mdir: { x: 0, y: 0 }, strikeAtk: false,
    });
    P.recompute();
  };

  P.recompute = function () {
    const S = blankStats(), counts = {};
    if (P.perkMods) addMods(S, P.perkMods); // permanent Corporate Perks (Personnel Files)
    if (P.donuts) S.moveSpeed += P.donuts * DD.DATA.lunch.donut.speed; // breakroom donuts
    for (const b of P.boons) { addMods(S, b.mods); counts[b.tag] = (counts[b.tag] || 0) + 1; }
    for (const r of P.redTape || []) addMods(S, r.mods); // Server Room red tape (temporary)
    for (const tag in counts) {
      const tb = DD.DATA.tagBonuses[tag];
      if (tb) for (const n in tb) if (counts[tag] >= +n) addMods(S, tb[n].mods);
    }
    // hard caps so department sets and rare boons cannot stack past the design (see docs/SYSTEMS.md, balance caps)
    S.crit = Math.min(S.crit, 0.4); S.resist = Math.min(S.resist, 0.25); S.waveShield = Math.min(S.waveShield, 2);
    P.stats = S; P.tagCounts = counts;
    const old = P.maxHp;
    P.maxHp = Math.max(1, Math.round((DD.DATA.player.hp + S.maxHp + (P.bonusHp || 0)) * (1 + S.maxHpPct)));
    if (P.maxHp > old) P.hp += P.maxHp - old;
    P.hp = Math.min(P.hp, P.maxHp);
  };

  P.addBoon = function (b) { P.boons.push(b); P.recompute(); };
  P.maxCharges = () => Math.min(DD.DATA.player.dash.maxCharges || 99, DD.DATA.player.dash.charges + P.stats.dashCharges); // hard cap: dashes are invincible, 4+ trivialises bosses

  // the equipped primary / utility (weapons.js schema in data.js); old save ids map through weaponAlias
  // a Commendation Board variant (career.variants) is merged in by systems.js and cached
  const weapon = () => { const D = DD.DATA, id = D.weapons[D.weapon] ? D.weapon : D.weapons[D.weaponAlias[D.weapon]] ? D.weaponAlias[D.weapon] : 'posterClub'; return DD.sys ? DD.sys.applyVariant(D.weapons[id], id) : D.weapons[id]; };
  const utility = () => { const D = DD.DATA; return D.utilities[D.utility] || D.utilities.stapler; };
  P.weapon = weapon; P.utility = utility;
  const buf = () => DD.DATA.player.buffer;

  // ── Starting actions ─────────────────────────────────────────────────────
  // aim assist for precision: if an enemy sits within ~20° of the cursor direction and in reach, the swing leans onto it (never more than 20°)
  function assist(ang, range) {
    let best = null, bd = 0.36;
    for (const e of DD.enemies.list) {
      if (e.dead || e.spawnT > 0) continue;
      const dx = e.x - P.x, dy = e.y - P.y, d = Math.hypot(dx, dy);
      if (d > range + e.r + 0.6) continue;
      const da = Math.abs(DD.angleDiff(ang, Math.atan2(dy, dx)));
      if (da < bd) { bd = da; best = Math.atan2(dy, dx); }
    }
    return best === null ? ang : best;
  }

  function startAttack(kind, idx) {
    const w = weapon(), S = P.stats, G = DD.game, spd = (1 + S.attackSpeed) * (P.overtime > 0 ? 0.8 : 1);
    let a, dmg, strike = false;
    if (kind === 'heavy') {
      const base = w.heavy, full = w.style === 'guard' || P.chargeT >= DD.DATA.player.charge.full;
      dmg = base.dmg * (1 + S.heavyDmg) * (full ? base.fullMul : 1);
      a = Object.assign({}, base, { range: base.range + (full ? base.fullRange : 0), full });
      if (base.stamina) { // heavy moves spend coffee cups; short of a full cup they still come out, winded
        if (P.charges >= base.stamina) P.charges -= base.stamina;
        else { dmg *= 0.6; a.ticks = Math.min(a.ticks || 1, 1); DD.fx.float(P.x, P.y - 0.4, 'WINDED', '#c9ccd2', 14); }
      }
    } else {
      const base = w.light[idx];
      dmg = base.dmg * (1 + S.lightDmg);
      a = Object.assign({}, base);
      if (idx === w.light.length - 1 && w.light.length > 1) { a.finisher = true; a.hitstop += 0.03; a.shake = (a.shake || 2) + 2; a.kb *= 1.25; dmg *= 1.1; } // chain finisher: the last swing lands harder
      if (G.time < P.strikeUntil) { // Dash Strike: the first swing out of a dash hits harder and wider
        const ds = w.dashStrike;
        strike = true; dmg *= ds.dmgMul * (1 + S.dashStrike);
        a.range += ds.rangeAdd; a.arc += ds.arcAdd; a.lunge = ds.lunge; a.poise += ds.poiseAdd; a.hitstop += 0.02;
        P.strikeUntil = -1;
      }
    }
    if (G.time < (P.counterUntil || 0)) { dmg *= (w.guard ? w.guard.counterMul : 2); a.counter = true; a.callout = 'whack'; a.hitstop += 0.04; P.counterUntil = 0; } // clipboard counter window
    a.kind = kind; a.dmg = dmg; a.strike = strike; a.style = w.style; a.tickN = 0;
    a.startup /= spd; a.active /= spd; a.recover /= spd;
    P.atk = a; P.state = 'attack'; P.t = 0; P.hitSet = new Set(); P.atkAng = assist(P.aim, a.range); P.swingStarted = false;
    if (kind === 'light') P.combo = (idx + 1) % w.light.length;
    DD.input.consume(kind === 'heavy' ? 'heavy' : 'light');
  }

  function startDash(mx, my) {
    const D = DD.DATA.player.dash;
    P.charges -= 1;
    P.dashDir = mx || my ? Math.atan2(my, mx) : P.aim;
    P.state = 'dash'; P.t = 0; P.iframe = D.iframes; P.trail.length = 0; P.trailT = 0; P.hitSet = new Set(); P.atk = null; P.chargeT = 0;
    DD.input.consume('dash');
    DD.audio.play('dash');
    DD.fx.puff(P.x, P.y, '#ffd37a', 6, 3, 0.35, 6);
  }

  // Q slot: the equipped utility. 'volley' = the stapler fan, 'lob' = the coffee thermos throw.
  function useUtility() {
    const u = utility();
    if (u.kind !== 'lob') return useStapler();
    P.qcd = u.cd; DD.input.consume('q');
    const m = P.mouseW, d = Math.min(u.range, Math.hypot(m.x - P.x, m.y - P.y)), a = P.aim;
    DD.combat.lob({ x0: P.x, y0: P.y, x1: P.x + Math.cos(a) * d, y1: P.y + Math.sin(a) * d, T: u.flight, u });
    DD.audio.play('swing'); DD.fx.addShake(1);
  }

  function useStapler() {
    const D = DD.DATA.player.stapler, S = P.stats;
    P.qcd = D.cd; DD.input.consume('q');
    const n = D.count + S.staples;
    for (let i = 0; i < n; i++) {
      const a = P.aim + (i - (n - 1) / 2) * D.spread;
      DD.combat.fireProj({ x: P.x + Math.cos(a) * 0.5, y: P.y + Math.sin(a) * 0.5, ang: a, speed: D.speed, dmg: D.dmg, friendly: true, r: 0.2, life: D.life, pierce: S.pierce, color: '#ffd37a' });
    }
    DD.audio.play('staple'); DD.fx.addShake(1.5);
  }

  function useEscalate() {
    const D = DD.DATA.player.escalate, S = P.stats;
    P.ecd = D.cd * Math.max(0.2, 1 + S.escCd); DD.input.consume('e');
    const R = D.radius * (1 + S.escRadius);
    P.iframe = Math.max(P.iframe, D.iframe);
    DD.fx.ring(P.x, P.y, 0.4, R, '#ffd37a', 0.35, 5); DD.fx.puff(P.x, P.y, '#ffd37a', 12, 6, 0.4, 7);
    DD.world.smashNear(P.x, P.y, R, 4);
    DD.fx.addShake(7); DD.fx.addHitstop(0.07); DD.audio.play('escalate');
    for (const e of DD.enemies.list) {
      if (e.dead || e.spawnT > 0) continue;
      const d = Math.hypot(e.x - P.x, e.y - P.y);
      if (d < R + e.r) {
        const ang = Math.atan2(e.y - P.y, e.x - P.x);
        DD.combat.playerHit(e, D.dmg, { kb: D.kb, ang, poise: 5, stagger: D.stagger, hitstop: 0, shake: 0, esc: true });
        if (!e.dead && e.def.poise === 0) DD.combat.stagger(e, D.stagger);
        if (!e.dead && S.holdOnEsc > 0) DD.sys.hold(e, S.holdOnEsc); // Cease and Desist
      }
    }
    const ps = DD.combat.projs; // Escalate also deletes enemy bullets: it is the panic button
    for (let i = ps.length - 1; i >= 0; i--) if (!ps[i].friendly && Math.hypot(ps[i].x - P.x, ps[i].y - P.y) < R) { DD.fx.spark(ps[i].x, ps[i].y, '#ffd37a', 3, 3, 0.2); ps.splice(i, 1); }
  }

  function meleeHit(a) {
    const W_ = DD.world;
    if (a.ticks > 1) { const n = Math.floor((P.t - a.startup) / (a.active / a.ticks)); if (n > a.tickN) { a.tickN = n; P.hitSet = new Set(); } } // flail spin: re-hit every tick
    for (const e of DD.enemies.list) {
      if (e.dead || e.spawnT > 0 || P.hitSet.has(e)) continue;
      const dx = e.x - P.x, dy = e.y - P.y, d = Math.hypot(dx, dy);
      if (d > a.range + e.r) continue;
      if (d > e.r + 0.45 && Math.abs(DD.angleDiff(P.atkAng, Math.atan2(dy, dx))) > a.arc / 2) continue;
      P.hitSet.add(e);
      let dmg = a.dmg, o = { kb: a.kb * (a.kb > 0 ? 1 + P.stats.kb : 1), ang: P.atkAng, poise: a.poise, hitstop: a.hitstop, shake: a.shake, stagger: a.hitstun, callout: a.callout || (a.finisher ? 'whack' : undefined), paper: a.paper, heavy: a.kind === 'heavy', finisher: a.finisher };
      if (a.ticks > 1) o.ang = Math.atan2(dy, dx); // spins knock outward
      if (a.sweet && d >= a.range * a.sweet.from) { dmg *= a.sweet.mul; o.callout = 'whack'; o.sweet = a.sweet.text; } // whip tip
      if (DD.combat.playerHit(e, dmg, o) && a.recoil) W_.move(P, -Math.cos(P.atkAng) * a.recoil, -Math.sin(P.atkAng) * a.recoil); // stapler kick-back
    }
    DD.props.swingHits(P, a, P.hitSet); // swivel chairs: a swing kicks them rolling
    for (const o of DD.world.obstacles.slice()) { // glass pods and desks can be smashed
      if (!o.brk || P.hitSet.has(o)) continue;
      const px = DD.clamp(P.x, o.x, o.x + o.w), py = DD.clamp(P.y, o.y, o.y + o.h), dx = px - P.x, dy = py - P.y, d = Math.hypot(dx, dy);
      if (d > a.range + 0.3) continue;
      if (d > 0.3 && Math.abs(DD.angleDiff(P.atkAng, Math.atan2(dy, dx))) > a.arc / 2 + 0.9) continue; // generous: aim is offset to chest height
      P.hitSet.add(o); DD.world.hurtObstacle(o, a.kind === 'heavy' ? 3 : 1.5); DD.fx.addHitstop(0.03);
      if (/desk|cabinet|copier|printer|fax|paper|binder|box/.test(o.spr || o.kind || '')) DD.fx.paper(o.x + o.w / 2, o.y + o.h / 2, a.kind === 'heavy' ? 7 : 4, 30); // paper flurry off desks and files
    }
  }

  // ── Per-step update ──────────────────────────────────────────────────────
  P.update = function (dt) {
    if (P.dead) return;
    const D = DD.DATA.player, S = P.stats, I = DD.input, G = DD.game, W = DD.world;
    P.hurtT = Math.max(0, (P.hurtT || 0) - dt); P.invuln = Math.max(0, P.invuln - dt); P.iframe = Math.max(0, P.iframe - dt); P.flash = Math.max(0, P.flash - dt);
    P.qcd = Math.max(0, P.qcd - dt); P.ecd = Math.max(0, P.ecd - dt);
    const maxCh = P.maxCharges();
    if (P.charges < maxCh) P.charges = Math.min(maxCh, P.charges + dt * (P.overtime > 0 ? 0.55 : 1) / (D.dash.recharge * Math.max(0.25, 1 + S.dashRecharge)));

    // aim (ground point under the cursor, at chest height)
    // Overtime: wading through the flooded zone clocks you in. Slower swings, slower dashes, heavier feet, for a few seconds after you climb out.
    if (DD.hazards.styxAt(P.x, P.y)) {
      if (P.overtime <= 0) { DD.fx.float(P.x, P.y - 0.4, 'SOAKED', '#7fe0d0', 17); DD.fx.ring(P.x, P.y, 0.3, 1.4, '#7fe0d0', 0.4, 3); }
      P.overtime = 5;
    } else P.overtime = Math.max(0, P.overtime - dt);

    const m = DD.iso.fromScreen(I.mx, I.my + AIM_OFF * DD.iso.zoom);
    P.mouseW = m; P.aim = Math.atan2(m.y - P.y, m.x - P.x);

    // movement input: screen WASD -> world direction
    // QA (playtest): world-uniform speed moved ~270 px/s across the screen but only ~150 px/s up it (the 2:1 iso squash),
    // and W+D went off at 26°. Steer in screen space instead: a unit screen direction, vertical at 0.7 of horizontal, mapped
    // back to the world. Horizontal speed is unchanged; up/down is ~1.4x faster in world units than before.
    const ax = I.axis(), SV = 0.7;
    let ssx = ax.x, ssy = ax.y; const sl = Math.hypot(ssx, ssy); if (sl > 0) { ssx /= sl; ssy /= sl; }
    let mx = (ssx + ssy * 2 * SV) / Math.SQRT2, my = (ssy * 2 * SV - ssx) / Math.SQRT2; // screen px -> world (sx=(x-y)*32, sy=(x+y)*16)
    const ml = Math.hypot(mx, my), smul = ml; // world speed factor: 1 for left/right, 1.4 for straight up/down
    if (ml > 0) { mx /= ml; my /= ml; }
    P.moving = ml > 0; P.mdir.x = mx; P.mdir.y = my;
    const speed = (P.moving ? smul : 1) * D.speed * (1 + S.moveSpeed) * DD.hazards.slowAt(P.x, P.y) * (P.overtime > 0 ? 0.88 : 1) * DD.sys.playerSlow();
    const wet = DD.hazards.at('wet', P.x, P.y); // wet floor: momentum carries, stopping and turning slide
    const walk = (mul) => {
      const tx = P.moving ? mx * speed * mul : 0, ty = P.moving ? my * speed * mul : 0, k = wet ? Math.min(1, dt * 2.4) : 1;
      P.vx = (P.vx || 0) + (tx - (P.vx || 0)) * k; P.vy = (P.vy || 0) + (ty - (P.vy || 0)) * k;
      if (Math.abs(P.vx) + Math.abs(P.vy) > 0.01) { W.move(P, P.vx * dt, P.vy * dt); P.walkT += dt * Math.hypot(P.vx, P.vy); }
    };

    if (I.buffered('f', 0.25) && !P.dead && DD.loot && DD.loot.interact(P)) I.consume('f'); // pickups, vending machine, counter
    if (I.buffered('f', 0.25) && !P.dead) {
      for (const o of W.obstacles) { // water coolers: one cup each, +1 HP
        if (!(o.drink || (o.kind === 'sprite' && /cooler/.test(o.spr))) || o.drunk || Math.hypot(P.x - (o.x + o.w / 2), P.y - (o.y + o.h / 2)) > 1.5) continue;
        I.consume('f');
        if (P.hp < P.maxHp) { o.drunk = true; const h = Math.min(1 + P.stats.coffeeBonus, P.maxHp - P.hp); P.hp += h; DD.fx.float(P.x, P.y - 0.4, '+' + h + ' HP', '#9be08a', 20); DD.fx.float(o.x + o.w / 2, o.y + o.h / 2, 'Glug glug', '#8fc4d8', 14); DD.fx.heal(P.x, P.y, false); DD.audio.play('ui'); }
        else DD.fx.float(o.x + o.w / 2, o.y + o.h / 2, 'Not thirsty', '#aab', 14);
        break;
      }
      for (const o of W.obstacles) {
        if (!I.buffered('f', 0.25)) break; // one press, one fixture: a cooler above already took it
        if (o.kind !== 'coffee' && !o.coffee) continue; // the procedural machine, or a painted one on a set piece
        if (Math.hypot(P.x - (o.x + o.w / 2), P.y - (o.y + o.h / 2)) > 2.1) continue;
        I.consume('f');
        if (o.charges > 0 && P.hp < P.maxHp) {
          o.charges--; const h = Math.min(3 + P.stats.coffeeBonus, P.maxHp - P.hp); P.hp += h; o.brewT = G.time;
          DD.fx.float(P.x, P.y - 0.4, '+' + h + ' HP', '#9be08a', 20); DD.fx.float(o.x + o.w / 2, o.y + o.h / 2, 'Fresh coffee', '#e8c48a', 14); DD.fx.heal(P.x, P.y, true);
          if (DD.audio.play) DD.audio.play('ui');
        } else DD.fx.float(o.x + o.w / 2, o.y + o.h / 2, o.charges > 0 ? 'Already caffeinated' : 'Out of beans', '#aab', 14);
        break;
      }
    }
    if (G.time - P.lastEnd > D.comboReset && P.state === 'free') P.combo = 0;
    const canSkill = P.state === 'free' || P.state === 'charge' || (P.state === 'attack' && P.t >= P.atk.startup + P.atk.active);
    if (canSkill) {
      if (I.buffered('e', buf()) && P.ecd <= 0) useEscalate();
      else if (I.buffered('q', buf()) && P.qcd <= 0) useUtility();
    }

    switch (P.state) {
      case 'free': {
        walk(1);
        if (I.buffered('dash', buf()) && P.charges >= 1) { startDash(mx, my); break; }
        const wantLight = I.buffered('light', buf()); // every swing needs its own click: holding LMB does not auto-chain
        const wantHeavy = I.r || I.buffered('heavy', buf());
        if (wantLight && wantHeavy) { if (I.at.heavy > I.at.light) { P.state = weapon().style === 'guard' ? 'guard' : 'charge'; P.guardT = 0; } else startAttack('light', P.combo); }
        else if (wantLight) startAttack('light', P.combo);
        else if (wantHeavy) { P.state = weapon().style === 'guard' ? 'guard' : 'charge'; P.chargeT = 0; P.guardT = 0; I.consume('heavy'); }
        if (P.state === 'charge') P.chargeT = 0;
        break;
      }
      case 'charge': {
        P.chargeT += dt;
        walk(D.charge.moveMul);
        if (P.chargeT >= D.charge.full && P.chargeT - dt < D.charge.full) { DD.fx.ring(P.x, P.y, 1.4, 0.2, '#ffd37a', 0.25, 3); DD.audio.play('block'); }
        if (I.buffered('dash', buf()) && P.charges >= 1) { startDash(mx, my); break; }
        if (!I.r) startAttack('heavy');
        break;
      }
      case 'guard': { // Clipboard Shield: hold to block the front, release to bash
        P.guardT += dt; P.atkAng = P.aim;
        walk(weapon().guard.moveMul);
        if (I.buffered('dash', buf()) && P.charges >= 1) { startDash(mx, my); break; }
        if (!I.r) startAttack('heavy');
        break;
      }
      case 'attack': {
        const a = P.atk; P.t += dt;
        const aEnd = a.startup + a.active;
        if (P.t < a.startup) { P.atkAng = P.aim; walk(0.5); }
        else if (P.t < aEnd) {
          if (!P.swingStarted) {
            P.swingStarted = true; DD.enemies.noise(P.x, P.y, DD.DATA.ai.busy.noise); // busy staff hear the swing
            P.swing = { ang: P.atkAng, range: a.range, arc: a.arc, t: 0, T: a.active + 0.14, kind: a.kind, strike: a.strike, w: weapon(), spin: a.ticks > 1, counter: a.counter, finisher: a.finisher };
            if (a.finisher) DD.fx.ring(P.x, P.y, 0.4, a.range * 0.8, '#ffe9a0', 0.18, 2);
            DD.audio.play(a.kind === 'heavy' ? 'heavy' : 'swing');
          }
          let lsp = a.lunge * 0.6 / a.active; // precise: short lunge, and it stops when something is already in reach
          for (const e of DD.enemies.list) {
            if (e.dead || e.spawnT > 0) continue;
            const dx = e.x - P.x, dy = e.y - P.y;
            if (Math.hypot(dx, dy) < e.r + P.r + 0.35 && Math.abs(DD.angleDiff(P.atkAng, Math.atan2(dy, dx))) < 1.1) { lsp = 0; break; }
          }
          if (lsp > 0) W.move(P, Math.cos(P.atkAng) * lsp * dt, Math.sin(P.atkAng) * lsp * dt);
          meleeHit(a);
        } else walk(0.6);
        if (I.buffered('dash', buf()) && P.charges >= 1) { startDash(mx, my); break; } // dash-cancel: any time
        if (P.t >= aEnd + a.recover * 0.55 && a.kind === 'light' && !a.finisher && I.buffered('light', buf())) { startAttack('light', P.combo); break; } // commitment: the swing finishes before the next one starts
        if (P.t >= aEnd + a.recover * 0.7 && (a.kind === 'heavy' || a.finisher) && I.buffered('light', buf())) { startAttack('light', 0); break; }
        if (P.t >= aEnd + a.recover) { P.state = 'free'; P.lastEnd = G.time; P.atk = null; }
        break;
      }
      case 'dash': {
        const Dd = D.dash; P.t += dt;
        const sp = Dd.dist / Dd.time * (DD.hazards.at('cord', P.x, P.y) ? 0.5 : 1); // cord tangles halve dash distance
        P.vx = 0; P.vy = 0;
        W.move(P, Math.cos(P.dashDir) * sp * dt, Math.sin(P.dashDir) * sp * dt);
        P.trailT -= dt;
        if (P.trailT <= 0) { P.trailT = 0.025; P.trail.push({ x: P.x, y: P.y, t: 0 }); }
        DD.props.dashHits(P, P.hitSet); // dashing into a swivel chair sends it rolling
        if (S.dashDamage > 0) {
          for (const e of DD.enemies.list) {
            if (e.dead || e.spawnT > 0 || P.hitSet.has(e)) continue;
            if (Math.hypot(e.x - P.x, e.y - P.y) < e.r + P.r + 0.35) {
              P.hitSet.add(e);
              DD.combat.playerHit(e, S.dashDamage, { kb: 0.6, ang: P.dashDir, poise: 1, hitstop: 0.03, shake: 1 });
            }
          }
        }
        if (P.t >= Dd.time) { P.state = 'free'; P.strikeUntil = G.time + Dd.strikeWindow; P.combo = 0; P.lastEnd = G.time; }
        break;
      }
    }
    W.settle(P); // never left inside a wall or outside the room
    // age visuals
    for (let i = P.trail.length - 1; i >= 0; i--) { P.trail[i].t += dt; if (P.trail[i].t > 0.22) P.trail.splice(i, 1); }
    if (P.swing) { P.swing.t += dt; if (P.swing.t >= P.swing.T) P.swing = null; }
  };
})();
