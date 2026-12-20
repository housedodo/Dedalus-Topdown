/* casino.js — the Casino side room (door unlocked from floor 2, see sideroom.js). Budget is the stake.
 *
 *   [F] a slot machine ─▶ OVERTIME SLOTS      [F] the blackjack table ─▶ BLACKJACK
 *
 * Three risks keep it honest (numbers in DATA.sideRooms.casino):
 *   HOUSE EDGE  slots return ~93% (3-reel, pairs on the first two reels pay too), blackjack pays 6:5 and has no splits.
 *   PIT BOSS    every dollar you win raises HEAT, losses cool it a little. At 100 the room's Security storms in: a wave of
 *               staff you must clear (HP is the price) before the exit door works again. Heat then drops to `reset`, not zero.
 *   THE LOAN    when you are down to nothing you may borrow `loan.amount`. The door collects `loan.owe` on the way out; whatever
 *               you cannot pay becomes Garnished Wages (red tape: less Budget from tickets for two floors).
 * Prizes: a 777 on the slots or a 3-hand blackjack streak pays a VIP Update (pick one of two rare or epic System Updates).
 *
 * The UI is a DOM overlay (one root, rebuilt on every change, buttons by data-act) drawn in the room's look. While it is open
 * G.state is 'reward' so the floor is frozen, exactly like a Performance Review. Chips ARE Budget (P.sev): no separate purse.
 * Pixel art comes from DD.uiArt cas_* (cards, symbols, lever, chips, coin bursts; sheets cut by hand, see docs/SYSTEMS.md).
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const C = (DD.casino = { mode: null, heat: 0, debt: 0, loans: 0, net: 0, streak: 0, ambush: false, busy: false, paused: false, msg: '', msgCol: '' });
  const CFG = () => DD.DATA.sideRooms.casino, P = () => DD.player, G = () => DD.game;
  const art = (k) => (DD.uiArt && DD.uiArt[k]) || '';
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const money = (n) => '$' + Math.round(n);
  let root = null, bj = null, shoe = [], slot = { bet: 10, reels: [0, 1, 2], win: 0, lever: 0, spinning: false }, bjBet = 10, timers = [];
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };

  // ── session ──────────────────────────────────────────────────────────────
  C.enter = function () {
    C.heat = 0; C.debt = 0; C.loans = 0; C.net = 0; C.streak = 0; C.ambush = false; C.busy = false; C.paused = false; C.mode = null; bj = null;
    slot = { bet: CFG().slotBets[1], reels: [0, 1, 2], win: 0, lever: 0, spinning: false }; bjBet = 10;
    ensureDom(); root.style.display = 'none'; clearTimers();
    C.say(DD.pick(CFG().lines.open));
  };
  function clearTimers() { timers.forEach(clearTimeout); timers.length = 0; }
  C.say = function (t, col) { C.msg = t; C.msgCol = col || ''; };
  C.prompt = function (o) {
    const busy = DD.sideroom.ambush || DD.director.state !== 'clear';
    return { x: o.x + o.w / 2, y: o.y + o.h / 2, z: o.use === 'slots' ? 110 : 80, text: busy ? 'SECURITY IS ON THE FLOOR' : o.use === 'slots' ? '[F] PLAY OVERTIME SLOTS' : '[F] SIT AT THE BLACKJACK TABLE', col: busy ? '#ff8a7a' : '#ffd35a' };
  };
  C.use = function (o, type) {
    if (DD.sideroom.ambush || DD.director.state !== 'clear') { DD.fx.float(P().x, P().y - 0.5, 'Security is on the floor', '#ff8a7a', 14); return; }
    DD.audio.play('pick'); open(type === 'slots' ? 'slots' : 'blackjack');
  };
  // leaving by the door: the house collects any loan; what you cannot pay becomes red tape
  C.settle = function () {
    const p = P(), c = CFG(); if (C.debt <= 0) return;
    const pay = Math.min(p.sev, C.debt), short = C.debt - pay; p.sev -= pay;
    DD.fx.float(p.x, p.y - 0.5, 'THE HOUSE COLLECTS ' + money(pay), '#ff8a7a', 16);
    if (short > 0) {
      const g = c.garnish; p.redTape = (p.redTape || []).concat([{ id: g.id, name: g.name, desc: g.desc, mods: g.mods, left: g.floors }]); p.recompute();
      DD.ui.banner('GARNISHED WAGES', 'You were ' + money(short) + ' short. ' + g.desc + ' Lasts ' + g.floors + ' floors.', 2600);
    }
    C.debt = 0;
  };
  // Security has finished with the room
  C.afterAmbush = function () {
    const S = DD.sideroom; S.ambush = false; C.ambush = false; C.heat = CFG().heat.reset;
    DD.game.waveLabel = 'Try your luck'; DD.ui.banner('ALL CLEAR', 'The Pit Boss is watching, but the tables are open.', 1800);
  };
  function startAmbush() {
    if (C.paused || C.busy) { later(startAmbush, 600); return; } // a VIP prize is on screen: Security can wait for it
    const g = G(), S = DD.sideroom, h = CFG().heat; close(); C.ambush = true; S.ambush = true; g.exit = null;
    DD.fx.addShake(8); DD.audio.play('alarm'); DD.ui.banner('SECURITY!', DD.pick(CFG().lines.heat) + ' Clear the floor.', 2000);
    const th = 1 + DD.DATA.run.threatPerDepth * (g.floorN - 1);
    DD.director.start({ waves: [{ budget: h.ambushBudget * th, pool: { intern: 3, harpy: 1, talos: 1 } }] });
    g.waveLabel = 'Security!';
  }

  // ── heat, loans, prizes ──────────────────────────────────────────────────
  function afterRound(profit, extra) {
    const h = CFG().heat; C.net += profit;
    if (profit > 0) C.heat += profit * h.perProfit; else if (profit < 0) C.heat += profit * h.coolPerLoss;
    C.heat = DD.clamp(C.heat + (extra || 0), 0, 100);
    if (profit > 0) C.say(DD.pick(CFG().lines.win), '#ffd35a'); else if (profit < 0) C.say(DD.pick(CFG().lines.lose), '#9fb2c4');
    render();
    if (C.heat >= 100 && !C.ambush) later(startAmbush, 1500);
  }
  function borrow() {
    const l = CFG().loan, p = P(); if (p.sev >= CFG().min || C.loans >= l.max) return;
    p.sev += l.amount; C.debt += l.owe; C.loans++; DD.audio.play('hurt'); C.say('Borrowed ' + money(l.amount) + '. You owe ' + money(C.debt) + ' at the door.', '#ff8a7a'); render();
  }
  C.afterRound = afterRound; // exposed for dev tools and tests
  function pick2(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(DD.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, 2); }
  function vip(label) { // a VIP Update: one of two rare or epic System Updates
    const p = P(), owned = new Set(p.boons.map((b) => b.id)), pool = DD.DATA.boons.filter((b) => (b.rarity === 'rare' || b.rarity === 'epic') && !owned.has(b.id));
    if (!pool.length) { p.sev += 100; DD.fx.float(p.x, p.y - 0.5, '+$100 VIP BONUS', '#ffd35a', 18); return; }
    C.paused = true; root.style.display = 'none';
    DD.ui.showReview({ choices: pick2(pool), from: G().floorN, sub: 'CASINO · ' + label + ' · VIP PRIZE: CHOOSE ONE (1 / 2)', noReroll: true, onPick: (b) => {
      p.addBoon(b); DD.fx.heal(p.x, p.y, false); DD.fx.float(p.x, p.y - 0.5, b.name.toUpperCase(), '#ffd35a', 16);
      G().state = 'reward'; DD.input.reset(); C.paused = false; root.style.display = 'flex'; render();
    } });
  }

  C.vip = vip;
  // ── slots ────────────────────────────────────────────────────────────────
  const syms = () => CFG().slots.symbols;
  function rollSym() { const s = syms(), tot = s.reduce((n, x) => n + x.w, 0); let r = DD.rand() * tot; for (let i = 0; i < s.length; i++) { r -= s[i].w; if (r < 0) return i; } return s.length - 1; }
  function spin() {
    const p = P(); if (C.busy || C.paused) return;
    if (p.sev < slot.bet) { C.say('Not enough chips for that bet.', '#ff8a7a'); DD.audio.play('block'); render(); return; }
    p.sev -= slot.bet; C.busy = true; slot.spinning = true; slot.win = 0; slot.lever = 1;
    const out = [rollSym(), rollSym(), rollSym()]; slot.stop = [false, false, false]; C.say('Spinning...'); DD.audio.play('ui'); render();
    later(() => { slot.lever = 2; render(); }, 120); later(() => { slot.lever = 3; render(); }, 240); later(() => { slot.lever = 0; render(); }, 420);
    out.forEach((sym, i) => later(() => { slot.reels[i] = sym; slot.stop[i] = true; DD.audio.play('block'); render(); }, 700 + i * 380));
    later(() => resolveSlots(out), 700 + 3 * 380 + 120);
    const tick = () => { if (!slot.spinning) return; slot.blur = (slot.blur || 0) + 1; render(); later(tick, 90); }; later(tick, 90);
  }
  function resolveSlots(r) {
    const s = syms(), a = s[r[0]], b = s[r[1]], c = s[r[2]]; let pay = 0, label = '', jack = false;
    if (r[0] === r[1] && r[1] === r[2]) { pay = a.trip * slot.bet; label = 'THREE ' + a.name.toUpperCase() + 'S'; jack = !!a.jackpot; }
    else if (r[0] === r[1]) { pay = a.pair * slot.bet; label = 'PAIR OF ' + a.name.toUpperCase() + 'S'; }
    P().sev += pay; slot.spinning = false; slot.win = pay; C.busy = jack; // a jackpot holds the machine until the prize is chosen
    if (pay > 0) { DD.audio.play(jack ? 'crit' : 'pick'); C.say((pay > slot.bet ? 'WIN ' + money(pay) : 'PUSH') + ' · ' + label, '#ffd35a'); if (pay > slot.bet) DD.fx.float(P().x, P().y - 0.6, '+' + money(pay - slot.bet), '#ffd35a', 18); }
    afterRound(pay - slot.bet, jack ? CFG().heat.jackpot : 0);
    if (jack) later(() => { C.busy = false; vip('JACKPOT'); }, 900);
  }

  // ── blackjack ────────────────────────────────────────────────────────────
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUITS = ['S', 'H', 'D', 'C'], GLYPH = { S: '\u2660', H: '\u2665', D: '\u2666', C: '\u2663' };
  function reshuffle() {
    shoe = []; for (let d = 0; d < CFG().shoeDecks; d++) for (const s of SUITS) for (const r of RANKS) shoe.push({ r, s });
    for (let i = shoe.length - 1; i > 0; i--) { const j = Math.floor(DD.rand() * (i + 1)); [shoe[i], shoe[j]] = [shoe[j], shoe[i]]; }
  }
  function draw() { if (shoe.length < 52) reshuffle(); return shoe.pop(); }
  function val(h) { let t = 0, aces = 0; for (const c of h) { if (c.r === 'A') { aces++; t += 11; } else t += 'JQK'.includes(c.r) || c.r === '10' ? 10 : +c.r; } while (t > 21 && aces) { t -= 10; aces--; } return t; }
  const isBJ = (h) => h.length === 2 && val(h) === 21;
  function deal() {
    const p = P(), c = CFG(); if (C.busy || C.paused) return;
    if (bjBet < c.min) { C.say('Place a bet first: minimum ' + money(c.min) + '.', '#ff8a7a'); render(); return; }
    if (p.sev < bjBet) { C.say('Not enough chips for that bet.', '#ff8a7a'); DD.audio.play('block'); render(); return; }
    p.sev -= bjBet; if (!shoe.length) reshuffle();
    bj = { phase: 'play', bet: bjBet, player: [draw(), draw()], dealer: [draw(), draw()], hole: true, fresh: 0, doubled: false };
    DD.audio.play('ui'); C.say('Your move.');
    if (isBJ(bj.player) || isBJ(bj.dealer)) { later(() => finish(), 500); C.busy = true; } render();
  }
  function hit() { if (!bj || bj.phase !== 'play' || C.busy) return; bj.player.push(draw()); DD.audio.play('ui'); const v = val(bj.player); if (v >= 21) { C.busy = true; render(); later(() => (v > 21 ? finish() : dealerTurn()), 500); } else render(); }
  function stand() { if (!bj || bj.phase !== 'play' || C.busy) return; C.busy = true; dealerTurn(); }
  function double() {
    if (!bj || bj.phase !== 'play' || C.busy || bj.player.length !== 2) return;
    if (P().sev < bj.bet) { C.say('Not enough chips to double.', '#ff8a7a'); DD.audio.play('block'); render(); return; }
    P().sev -= bj.bet; bj.bet *= 2; bj.doubled = true; bj.player.push(draw()); C.busy = true; render();
    later(() => (val(bj.player) > 21 ? finish() : dealerTurn()), 500);
  }
  function dealerTurn() { bj.hole = false; render(); const step = () => { if (val(bj.dealer) < 17) { bj.dealer.push(draw()); DD.audio.play('ui'); render(); later(step, 600); } else later(finish, 500); }; later(step, 600); }
  function finish() {
    const c = CFG(), p = P(), pv = val(bj.player), dv = val(bj.dealer); bj.hole = false; bj.phase = 'done'; C.busy = false;
    let pay = 0, res = '', txt = '';
    if (isBJ(bj.player) && !isBJ(bj.dealer)) { pay = bj.bet + Math.round(bj.bet * c.bjPays); res = 'win'; txt = 'BLACKJACK · pays 6:5'; }
    else if (isBJ(bj.dealer) && !isBJ(bj.player)) { res = 'lose'; txt = 'Dealer blackjack.'; }
    else if (pv > 21) { res = 'lose'; txt = 'Bust.'; }
    else if (dv > 21) { pay = bj.bet * 2; res = 'win'; txt = 'Dealer busts.'; }
    else if (pv > dv) { pay = bj.bet * 2; res = 'win'; txt = pv + ' beats ' + dv + '.'; }
    else if (pv === dv) { pay = bj.bet; res = 'push'; txt = 'Push.'; }
    else { res = 'lose'; txt = 'Dealer has ' + dv + '.'; }
    p.sev += pay; bj.res = res; bj.pay = pay;
    if (res === 'win') { C.streak++; DD.audio.play('pick'); DD.fx.float(p.x, p.y - 0.6, '+' + money(pay - bj.bet), '#ffd35a', 18); } else if (res === 'lose') C.streak = 0;
    const prize = C.streak >= c.streak; C.busy = prize; // the table waits for the VIP prize
    afterRound(pay - bj.bet, 0); C.say(txt + (res === 'win' ? ' +' + money(pay - bj.bet) : res === 'lose' ? ' -' + money(bj.bet) : ''), res === 'win' ? '#ffd35a' : res === 'lose' ? '#9fb2c4' : '#cfd6dc');
    render();
    if (prize) { C.streak = 0; later(() => { C.busy = false; vip('HOT STREAK'); }, 900); }
  }

  // ── DOM ──────────────────────────────────────────────────────────────────
  function ensureDom() {
    if (root) return;
    const st = document.createElement('style');
    st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'casino'; root.style.display = 'none'; document.body.appendChild(root);
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) act(b.dataset.act, b.dataset.v); });
    window.addEventListener('keydown', onKey, true); window.addEventListener('resize', fit);
  }
  function fit() { const s = root && root.firstElementChild; if (!s) return; const k = Math.min(window.innerWidth / 980, window.innerHeight / 600, 1.6); s.style.transform = 'scale(' + k + ')'; }
  function open(mode) {
    ensureDom(); C.mode = mode; G().state = 'reward'; DD.input.reset(); if (mode === 'blackjack' && !shoe.length) reshuffle();
    root.style.display = 'flex'; render();
  }
  function close() { if (!root || !C.mode) return; C.mode = null; root.style.display = 'none'; clearTimers(); slot.spinning = false; C.busy = false; if (G().state === 'reward') G().state = 'run'; DD.input.reset(); }
  function act(a, v) {
    DD.audio.unlock && DD.audio.unlock();
    if (a === 'exit') { if (C.busy || (bj && bj.phase === 'play')) { C.say('Finish the hand first.', '#ff8a7a'); render(); return; } close(); return; }
    if (a === 'loan') return borrow();
    if (C.mode === 'slots') {
      if (a === 'spin') spin();
      else if (a === 'bet' && !C.busy) { const b = CFG().slotBets; slot.bet = b[(b.indexOf(slot.bet) + 1) % b.length]; DD.audio.play('ui'); render(); }
      else if (a === 'max' && !C.busy) { const b = CFG().slotBets.filter((x) => x <= Math.max(P().sev, CFG().slotBets[0])); slot.bet = b[b.length - 1]; DD.audio.play('ui'); render(); }
    } else if (C.mode === 'blackjack') {
      if (a === 'chip' && (!bj || bj.phase !== 'play') && !C.busy) { bjBet = Math.min(CFG().max, (bj && bj.phase === 'done' ? 0 : bjBet) + +v); if (bj && bj.phase === 'done') bj = null; DD.audio.play('ui'); render(); }
      else if (a === 'clear' && (!bj || bj.phase !== 'play') && !C.busy) { bjBet = 0; bj = null; render(); }
      else if (a === 'deal') { if (bj && bj.phase === 'done') bj = null; deal(); }
      else if (a === 'hit') hit(); else if (a === 'stand') stand(); else if (a === 'double') double();
    }
  }
  function onKey(e) {
    if (!C.mode || C.paused) return;
    e.stopImmediatePropagation(); if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    const k = e.code, play = bj && bj.phase === 'play';
    if (k === 'Escape' || k === 'KeyE') return act('exit');
    if (C.mode === 'slots') { if (k === 'Space' || k === 'Enter') act('spin'); else if (k === 'KeyB' || k === 'ArrowUp') act('bet'); else if (k === 'KeyM') act('max'); }
    else if (C.mode === 'blackjack') {
      if (k === 'KeyH') act('hit'); else if (k === 'KeyS') act('stand'); else if (k === 'KeyD') act('double');
      else if (k === 'Space' || k === 'Enter') act('deal'); else if (k === 'KeyC') act('clear');
      else if (/^Digit[1-4]$/.test(k) && !play) act('chip', CFG().chips[+k.slice(5) - 1]);
    }
    if (k === 'KeyL') act('loan');
  }
  const heatBar = () => '<div class="cas-heat" title="Win big and Security comes for you"><span>PIT BOSS ATTENTION</span><div><i style="width:' + Math.round(C.heat) + '%" class="' + (C.heat >= 70 ? 'hot' : '') + '"></i></div></div>' +
    (C.debt > 0 ? '<div class="cas-debt">OWES THE HOUSE ' + money(C.debt) + '</div>' : '');
  const loanBtn = () => (P().sev < CFG().min && C.loans < CFG().loan.max && !C.busy ? '<button class="cas-loan" data-act="loan">[L] BORROW ' + money(CFG().loan.amount) + ' · OWE ' + money(CFG().loan.owe) + '</button>' : '');
  function cardHtml(c, k, fresh) {
    const red = c.s === 'H' || c.s === 'D', g = GLYPH[c.s], face = 'JQK'.includes(c.r);
    let body;
    if (face) body = '<div class="portrait" style="background-image:url(' + art('cas_' + c.r + (c.r === 'K' ? 'spade' : c.r === 'Q' ? 'heart' : 'club')) + ')"></div>';
    else if (c.r === 'A') body = '<b class="cs-big">' + g + '</b>';
    else body = PIPS[c.r].map((p) => '<b class="pip" style="left:' + p[0] + '%;top:' + p[1] + '%' + (p[1] > 50 ? ';transform:translate(-50%,-50%) rotate(180deg)' : '') + '">' + g + '</b>').join('');
    return '<div class="cs-card' + (red ? ' red' : '') + (fresh ? ' deal' : '') + '" style="animation-delay:' + (k * 90) + 'ms"><u class="ci tl">' + c.r + '<br>' + g + '</u>' + body + '<u class="ci br">' + c.r + '<br>' + g + '</u></div>';
  }
  const PIPS = { 2: [[50, 24], [50, 76]], 3: [[50, 22], [50, 50], [50, 78]], 4: [[32, 24], [68, 24], [32, 76], [68, 76]], 5: [[32, 24], [68, 24], [50, 50], [32, 76], [68, 76]], 6: [[32, 24], [68, 24], [32, 50], [68, 50], [32, 76], [68, 76]],
    7: [[32, 24], [68, 24], [50, 37], [32, 50], [68, 50], [32, 76], [68, 76]], 8: [[32, 24], [68, 24], [50, 37], [32, 50], [68, 50], [50, 63], [32, 76], [68, 76]],
    9: [[32, 22], [68, 22], [32, 41], [68, 41], [50, 50], [32, 59], [68, 59], [32, 78], [68, 78]], 10: [[32, 20], [68, 20], [50, 31], [32, 40], [68, 40], [32, 60], [68, 60], [50, 69], [32, 80], [68, 80]] };
  const backHtml = (k) => '<div class="cs-card back deal" style="animation-delay:' + (k * 90) + 'ms"><img src="' + art('cas_back0') + '" alt=""></div>';
  const chipDef = { 5: ['#e8b030', '#7a5410'], 10: ['#8fb2c8', '#2a4a60'], 25: ['#4aa05e', '#1a4a2a'], 100: ['#3a3e48', '#0c0e14'] };

  function render() {
    if (!root || !C.mode) return; root.dataset.mode = C.mode;
    const p = P(), c = CFG(), msg = '<div class="cas-msg" style="color:' + (C.msgCol || '#e8efe9') + '">' + esc(C.msg) + '</div>';
    let h;
    if (C.mode === 'slots') {
      const s = syms(), reel = (i) => { const spinning = slot.spinning && !(slot.stop && slot.stop[i]); return '<div class="reel' + (spinning ? ' spin' : '') + '">' + (spinning ? '<img src="' + art('cas_blur' + (((slot.blur || 0) + i) % 3)) + '" alt="">' : '<img class="land" src="' + art(s[slot.reels[i]].icon) + '" alt="">') + '</div>'; };
      const pt = s.slice().reverse().map((x) => '<li><img src="' + art(x.icon) + '" alt=""><img src="' + art(x.icon) + '" alt=""><img src="' + art(x.icon) + '" alt=""><b>' + x.trip + 'x</b></li>').join('');
      h = '<div class="stage slots"><div class="marquee"><span class="g">OVERTIME</span> <span class="a">SLOTS</span></div>' +
        '<div class="strip"><span>CREDITS: <b>' + money(p.sev) + '</b></span><span>BET: <b>' + money(slot.bet) + '</b></span></div>' +
        '<div class="reels">' + reel(0) + reel(1) + reel(2) + '</div>' +
        '<div class="paytable"><h4>PAYTABLE</h4><ul>' + pt + '</ul><p>First two reels match:<br>' + s.map((x) => x.name.slice(0, 3).toUpperCase() + ' ' + x.pair + 'x').join(' · ') + '</p></div>' +
        '<img class="lever" src="' + art('cas_lever' + slot.lever) + '" alt="">' +
        (slot.win > slot.bet ? '<img class="burst" src="' + art('cas_coin' + (slot.win >= slot.bet * 12 ? 1 : 0)) + '" alt="">' : '') +
        msg + '<div class="btns"><button class="spin" data-act="spin"' + (C.busy ? ' disabled' : '') + '>SPIN</button><button data-act="bet"' + (C.busy ? ' disabled' : '') + '>BET</button><button class="max" data-act="max"' + (C.busy ? ' disabled' : '') + '>MAX</button><button class="exit" data-act="exit">EXIT</button></div>' +
        '<div class="foot">WIN: <b>' + money(slot.win) + '</b> · BET: <b>' + money(slot.bet) + '</b> · SESSION: <b class="' + (C.net < 0 ? 'neg' : '') + '">' + (C.net >= 0 ? '+' : '-') + money(Math.abs(C.net)) + '</b></div>' + heatBar() + loanBtn() +
        '<div class="cs-keys">SPACE spin · B bet · M max · E leave</div></div>';
    } else {
      const play = bj && bj.phase === 'play', prevD = bj ? bj.shownD || 0 : 0, prevP = bj ? bj.shownP || 0 : 0;
      const dh = bj ? bj.dealer.map((x, i) => (i === 1 && bj.hole ? backHtml(i) : cardHtml(x, i, i >= prevD))).join('') : '', ph = bj ? bj.player.map((x, i) => cardHtml(x, i, i >= prevP)).join('') : '';
      if (bj) { bj.shownD = bj.dealer.length; bj.shownP = bj.player.length; }
      const dv = bj ? (bj.hole ? val([bj.dealer[0]]) : val(bj.dealer)) : '', pv = bj ? val(bj.player) : '';
      h = '<div class="stage bj"><div class="ttl">BLACKJACK</div><div class="cs-lbl d">DEALER' + (bj ? ' · ' + dv : '') + '</div><div class="row dealer">' + dh + '</div><div class="cs-lbl p">PLAYER' + (bj ? ' · ' + pv : '') + '</div><div class="row player">' + ph + '</div>' +
        '<div class="rack"><img src="' + art('cas_chips_gold') + '" alt=""><img src="' + art('cas_chips_navy') + '" alt=""><img src="' + art('cas_chips_red') + '" alt=""></div>' +
        '<div class="info"><div>BET: <b>' + money(bj && bj.phase !== 'done' ? bj.bet : bjBet) + '</b></div><div>CHIPS: <b>' + money(p.sev) + '</b></div><div>STREAK: <b>' + '\u2605'.repeat(C.streak) + '\u2606'.repeat(Math.max(0, c.streak - C.streak)) + '</b></div></div>' + msg +
        '<div class="chips">' + c.chips.map((v, i) => '<button class="cs-chip" style="--c:' + chipDef[v][0] + ';--d:' + chipDef[v][1] + '" data-act="chip" data-v="' + v + '"' + (play || C.busy ? ' disabled' : '') + '><i>' + v + '</i><small>' + (i + 1) + '</small></button>').join('') + '<button class="cs-clear" data-act="clear"' + (play || C.busy ? ' disabled' : '') + '>CLEAR</button></div>' +
        '<div class="btns"><button data-act="hit"' + (play && !C.busy ? '' : ' disabled') + '>HIT</button><button data-act="stand"' + (play && !C.busy ? '' : ' disabled') + '>STAND</button><button data-act="double"' + (play && !C.busy && bj.player.length === 2 ? '' : ' disabled') + '>DOUBLE</button>' +
        '<button class="spin" data-act="deal"' + (play || C.busy ? ' disabled' : '') + '>' + (bj && bj.phase === 'done' ? 'AGAIN' : 'DEAL') + '</button><button class="exit" data-act="exit">LEAVE</button></div>' + heatBar() + loanBtn() +
        '<div class="cs-keys">1-4 chips · SPACE deal · H hit · S stand · D double · E leave</div></div>';
    }
    root.innerHTML = h; fit();
  }

  const CSS = `
#casino{position:fixed;inset:0;z-index:60;display:none;align-items:center;justify-content:center;background:rgba(6,8,14,.86);font-family:var(--pix,'Press Start 2P',monospace);image-rendering:pixelated}
#casino *{box-sizing:border-box}#casino img{image-rendering:pixelated}
#casino .stage{position:relative;width:960px;height:560px;border:6px solid #1c2630;border-radius:14px;box-shadow:0 0 0 3px #4a6278,0 20px 60px #000;color:#e8efe9;transform-origin:center}
#casino .stage.slots{background:linear-gradient(#3c4c5e,#2a3644 40%,#222c38)}
#casino .stage.bj{background:radial-gradient(ellipse at 50% 40%,#3a7a52,#235a3a 70%,#173f29);border-color:#2a4a52}
#casino .marquee{position:absolute;left:150px;right:150px;top:14px;height:58px;background:#0e1418;border:3px solid #46586a;border-radius:6px;text-align:center;line-height:52px;font-size:28px;letter-spacing:.1em;text-shadow:0 0 10px currentColor}
#casino .marquee .g{color:#52e866}#casino .marquee .a{color:#ffb82e}
#casino .strip{position:absolute;left:260px;right:260px;top:84px;height:30px;background:#0e1418;border-radius:4px;display:flex;justify-content:space-around;align-items:center;font-size:11px;color:#9fb2c4}#casino .strip b{color:#52e866}
#casino .reels{position:absolute;left:230px;top:124px;width:500px;height:240px;display:flex;gap:16px;padding:14px;background:#1c2630;border-radius:10px;border:3px solid #0e1418}
#casino .reel{flex:1;background:linear-gradient(#cfc6ac,#efe4c9 30%,#efe4c9 70%,#cfc6ac);border:4px solid #0e1418;border-radius:10px;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative}
#casino .reel img{height:110px;max-width:90%;object-fit:contain}#casino .reel.spin img{height:190px;animation:shake .08s infinite}#casino .reel .land{animation:land .25s ease-out}
#casino .paytable{position:absolute;left:16px;top:130px;width:190px;background:#e8e0c8;color:#1c2630;border:3px solid #0e1418;border-radius:6px;padding:8px;font-size:7px;line-height:1.5}
#casino .paytable h4{margin:0 0 6px;text-align:center;font-size:10px}#casino .paytable ul{list-style:none;margin:0;padding:0}#casino .paytable li{display:flex;align-items:center;gap:1px;margin-bottom:3px}#casino .paytable li img{height:20px}#casino .paytable li b{margin-left:auto;font-size:9px}#casino .paytable p{margin:6px 0 0;font-size:6px;color:#4a5a6a}
#casino .lever{position:absolute;right:50px;top:150px;height:130px}
#casino .burst{position:absolute;left:310px;top:60px;width:340px;pointer-events:none;animation:pop .9s ease-out forwards}
#casino .cas-msg{position:absolute;left:0;right:0;font-size:11px;text-align:center;text-shadow:0 2px 0 #000;min-height:14px}
#casino .slots .cas-msg{top:380px}#casino .bj .cas-msg{top:356px}
#casino .btns{position:absolute;left:0;right:0;display:flex;justify-content:center;gap:16px}
#casino .slots .btns{top:408px}#casino .bj .btns{bottom:44px}
#casino button{font-family:inherit;font-size:13px;padding:14px 22px;border:3px solid #0e1418;border-radius:8px;background:linear-gradient(#f2ead3,#cfc6ac);color:#1c2630;cursor:pointer;box-shadow:0 4px 0 #0e1418}
#casino button:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #0e1418}#casino button:disabled{opacity:.4;cursor:default}
#casino button.spin{background:linear-gradient(#5cd472,#2e9a46);color:#06280f}#casino button.max{background:linear-gradient(#e85a5a,#a02828);color:#fff}#casino button.exit{background:linear-gradient(#4a5058,#2a2e36);color:#cfd6dc}
#casino .foot{position:absolute;left:0;right:0;bottom:28px;text-align:center;font-size:10px;color:#9fb2c4}#casino .foot b{color:#ffd35a}#casino .foot b.neg{color:#ff8a7a}
#casino .cs-keys{position:absolute;left:0;right:0;bottom:4px;text-align:center;font-size:7px;color:#6a7e90}
#casino .cas-heat{position:absolute;right:12px;top:10px;width:138px;font-size:7px;color:#ff9aa8}#casino .cas-heat div{height:12px;margin-top:4px;background:#0e1418;border:2px solid #0e1418;border-radius:3px}#casino .cas-heat i{display:block;height:100%;background:#d8a030;transition:width .3s}#casino .cas-heat i.hot{background:#e8403a;animation:blink .5s infinite}
#casino .cas-debt{position:absolute;right:12px;top:50px;width:138px;font-size:7px;color:#ff8a7a;text-align:right}
#casino .cas-loan{position:absolute;left:14px;top:12px;font-size:7px;padding:8px 10px;background:linear-gradient(#e8b030,#a8741a)}
#casino .ttl{position:absolute;left:50%;top:-6px;transform:translateX(-50%);background:#46606a;border:4px solid #1c2630;border-radius:6px;padding:10px 34px;font-size:20px;color:#0e1418;letter-spacing:.1em}
#casino .cs-lbl{position:absolute;left:50%;transform:translateX(-50%);background:#14243a;border:2px solid #1c2630;border-radius:5px;padding:5px 14px;font-size:10px}
#casino .cs-lbl.d{top:60px}#casino .cs-lbl.p{top:208px}
#casino .row{position:absolute;left:0;right:0;display:flex;justify-content:center;gap:10px}#casino .row.dealer{top:92px}#casino .row.player{top:240px}
#casino .cs-card{position:relative;width:78px;height:108px;background:#f7f4ea;border:2px solid #14243a;border-radius:6px;color:#16213a;box-shadow:0 3px 0 rgba(0,0,0,.35);animation-fill-mode:backwards}
#casino .cs-card.red{color:#b3262d}#casino .cs-card.deal{animation:deal .35s ease-out}
#casino .cs-card .ci{position:absolute;font-size:11px;line-height:1.05;text-decoration:none;text-align:center}#casino .cs-card .tl{left:5px;top:5px}#casino .cs-card .br{right:5px;bottom:5px;transform:rotate(180deg)}
#casino .cs-card .pip{position:absolute;transform:translate(-50%,-50%);font-size:15px;font-weight:400}#casino .cs-card .cs-big{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:44px}
#casino .cs-card .portrait{position:absolute;left:21px;top:16px;width:36px;height:76px;background-size:auto 108px;background-position:-24px -16px;background-repeat:no-repeat;image-rendering:pixelated}
#casino .cs-card.back{background:none;border:0;box-shadow:none}#casino .cs-card.back img{width:78px;height:108px}
#casino .rack{position:absolute;left:22px;top:92px;display:flex;flex-direction:column;gap:2px}#casino .rack img{height:46px}
#casino .info{position:absolute;right:16px;top:60px;width:230px;background:#e8e0c8;color:#1c2630;border:3px solid #0e1418;border-radius:8px;padding:8px 12px;font-size:10px;line-height:2}#casino .info b{float:right}
#casino .chips{position:absolute;left:0;right:0;bottom:108px;display:flex;justify-content:center;gap:18px;align-items:center}
#casino button.cs-chip{width:62px;height:62px;padding:0;border-radius:50%;border:4px dashed var(--d);background:radial-gradient(circle,var(--c) 55%,var(--d) 56% 62%,var(--c) 63%);box-shadow:0 4px 0 #0e1418;position:relative;color:#fff;text-shadow:0 2px 0 #000}
#casino button.cs-chip i{font-style:normal;font-size:12px}#casino button.cs-chip small{position:absolute;right:-4px;top:-8px;font-size:7px;color:#cfd6dc}
#casino button.cs-clear{font-size:9px;padding:10px 12px}
@keyframes deal{from{transform:translateY(-40px) rotate(-8deg);opacity:0}to{transform:none;opacity:1}}
@keyframes shake{50%{transform:translateY(5px)}}@keyframes land{from{transform:translateY(-30px)}to{transform:none}}
@keyframes pop{from{transform:scale(.5);opacity:1}70%{opacity:1}to{transform:scale(1.2);opacity:0}}@keyframes blink{50%{opacity:.5}}
`;
})();
