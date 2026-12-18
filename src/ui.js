/* ui.js — DOM overlays: HUD, banners, and the between-floor screens (Update pick, Facilities desk, death, pause). */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const UI = (DD.ui = {});
  const $ = (id) => document.getElementById(id);
  // HUD icons cut from the level-builder sheet (tiles.js)
  for (const k in (DD.iconData || {})) document.documentElement.style.setProperty('--ic-' + k, 'url(' + DD.iconData[k] + ')');
  const SCREENS = ['title', 'slots', 'handbook', 'files', 'clockout', 'reward', 'shop', 'blueprint', 'dead', 'pause', 'inventory', 'runreview', 'confirm', 'desk', 'pick'];
  let rewardPick = null, cache = {}, bannerTimer = 0;

  UI.show = (id) => { for (const s of SCREENS) $('screen-' + s).classList.toggle('on', s === id); if (id !== 'title' && id !== 'pause' && DD.menus) DD.menus.hideStamp(); };
  UI.hide = () => UI.show(null);
  UI.current = () => SCREENS.find((s) => $('screen-' + s).classList.contains('on'));

  UI.banner = (title, sub, ms, mini) => { // mini: a mid-fight notice, small and high so it never sits on the player or prompts
    $('banner-title').textContent = title; $('banner-sub').textContent = sub || '';
    $('banner').classList.toggle('mini', !!mini); $('banner').classList.add('on'); clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => $('banner').classList.remove('on'), ms || 2200);
  };

  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  // department chip on a review card: the department, its status, and how many you already hold (→ set bonus at 2 / 3)
  function deptChip(b) {
    const D = DD.DATA, P = DD.player;
    if (b.req) return '<div class="dchip" style="--c:' + D.tagColors.Combo + '">COMBO · ' + b.req.map((t) => '<b style="color:' + D.tagColors[t] + '">' + esc(D.departments[t].name) + '</b>').join(' + ') + '</div>';
    const d = D.departments[b.tag]; if (!d) return '';
    const n = (P.tagCounts[b.tag] || 0) + 1, tb = D.tagBonuses[b.tag] && D.tagBonuses[b.tag][n];
    return '<div class="dchip" style="--c:' + d.color + '"><b>' + esc(d.name.toUpperCase()) + '</b> · ' + esc(d.status) + (tb ? '<br><small>' + n + ' owned: ' + esc(tb.desc) + '</small>' : '') + '</div>';
  }
  function tagChip(tag) { return '<span class="chip" style="--c:' + DD.DATA.tagColors[tag] + '">' + esc(tag) + '</span>'; }

  // ── Performance Review (service elevator, after every floor) ─────────────
  // Three benefits packages, one per line: mobility (crimson), offense (amber), defense (teal). Re-route rerolls for $25.
  UI.showReview = function (ctx) {
    const D = DD.DATA, P = DD.player, G = DD.game, art = (k) => (DD.uiArt && DD.uiArt[k]) || '';
    let choices = ctx.choices;
    const render = () => {
      const dpt = ctx.dept && D.departments[ctx.dept];
      $('review-sub').textContent = ctx.sub || ('SERVICE ELEVATOR · FLOOR ' + ctx.from + ' → ' + (ctx.from + 1) + (dpt ? ' · ' + dpt.name.toUpperCase() + ' REVIEW' : '') + ' · SIGN ONE PACKAGE (1 / 2 / 3)');
      $('btn-reroll').style.display = ctx.noReroll ? 'none' : '';
      $('rv-sev').textContent = '$' + P.sev; $('rv-tix').textContent = (G.floorKills || 0) + '/' + (G.ticketGoal || 0);
      $('btn-reroll').disabled = P.sev < D.rerollCost;
      $('btn-reroll').lastChild.textContent = '[ RE-ROUTE REVIEW ] (Cost: $' + D.rerollCost + ')';
      $('reward-cards').innerHTML = choices.map((b, i) => {
        const L = D.benefits[b.benefit] || D.benefits.offense, emb = { mug: 'mug', tube: 'tube', badge: 'badge' }[L.emblem];
        const stat = b.desc.split('. ')[0].replace(/\.$/, ''), flav = b.desc.slice(stat.length).replace(/^\.\s*/, '') || 'Approved by Facilities.';
        return '<button class="bcard" data-i="' + i + '" style="--trim:' + L.trim + ';--face:' + L.face + ';--ink:' + L.ink + '">' +
          '<img class="emb" src="' + art(emb) + '" alt=""><span class="rar">' + b.rarity + '</span>' +
          '<h3>' + esc(b.name) + '</h3><div class="sub">(' + esc((b.sub || b.slot || b.tag)) + ')</div>' + deptChip(b) +
          (b.rt ? '<div class="flav" style="color:#a02828">RED TAPE: ' + esc(b.rt.name) + ' — ' + esc(b.rt.desc) + '</div>' : '') +
          '<div class="stat">' + esc(stat) + '</div><div class="flav">' + esc(flav) + '</div>' +
          '<div class="ben">BENEFIT: ' + L.label.toUpperCase() + '</div><span class="sbtn">[ SELECT BENEFIT ]</span></button>';
      }).join('');
      $('reward-cards').querySelectorAll('.bcard').forEach((el) => {
        el.addEventListener('click', () => rewardPick(+el.dataset.i));
        el.addEventListener('mouseenter', () => { $('reward-cards').querySelectorAll('.sel').forEach((x) => x.classList.remove('sel')); el.classList.add('sel'); });
      });
    };
    rewardPick = (i) => { if (choices[i]) { DD.audio.play('stamp'); UI.hide(); rewardPick = null; ctx.onPick(choices[i]); } };
    $('btn-reroll').onclick = () => { if (!ctx.reroll) return; const n = ctx.reroll(choices); if (n && n.length) { choices = n; DD.audio.play('pick'); render(); } };
    render(); UI.show('reward'); DD.audio.play('ui');
  };

  // ── Stevie's Burger Joint: the lunch counter menu (breakroom.js owns the rules) ──
  // Stevie in front of his kitchen with the speech bubble over it, the menu board (coffee / lunch / donut) as white cards,
  // then the daily specials and the supplies "behind the counter" as rows with a gold price tag. Unaffordable items stay
  // clickable so they can say no: the card shakes, the line under the list goes red and Stevie quips. Keys 1-7 still buy.
  UI.showLunch = function (ctx) {
    const P = DD.player, art = (k) => (DD.uiArt && DD.uiArt[k]) || '';
    const items = ctx.menu.concat(ctx.stock);
    let face = 0;
    const setCook = (key, ms) => { $('shop-cook').src = art(key); clearTimeout(face); if (ms) face = setTimeout(() => { $('shop-cook').src = art('cook_big'); }, ms); };
    const say = (t) => { if (t) $('shop-line').textContent = t; };
    const tag = (it) => (it.group === 'special' ? (it.rarity && it.rarity !== 'common' ? it.rarity : '') : it.kind === 'weapon' ? 'primary' : 'utility (Q)');
    const card = (it, i) => '<button class="lbtn' + (P.sev < it.cost ? ' poor' : '') + '" data-i="' + i + '"><img src="' + art(it.icon) + '" alt=""><span class="lb-name">[ ' + esc(it.label) + ' ]</span><span class="lb-sub">$' + it.cost + ' (' + esc(it.sub) + ')</span><kbd>' + (i + 1) + '</kbd></button>';
    const row = (it, i) => '<button class="lrow ' + (it.rarity || '') + (it.sold ? ' sold' : '') + (P.sev < it.cost ? ' poor' : '') + '" data-i="' + i + '"' + (it.sold ? ' disabled' : '') +
      ' title="' + esc(it.group === 'special' ? 'Daily special · ' + it.rarity : 'Behind the counter: replaces your ' + (it.kind === 'weapon' ? 'primary' : 'utility')) + '"><img src="' + art(it.icon) + '" alt=""><span><b>' + esc(it.name) + (tag(it) ? '<small>' + esc(tag(it).toUpperCase()) + '</small>' : '') + '</b><em>' + esc(it.desc) + '</em></span><i>' + (it.sold ? 'SOLD' : '$' + it.cost) + '</i><kbd>' + (i + 1) + '</kbd></button>';
    const render = () => {
      $('shop-sev').textContent = '$' + P.sev; $('shop-hp').textContent = Math.ceil(P.hp) + ' / ' + P.maxHp; $('shop-spd').textContent = '+' + Math.round(P.stats.moveSpeed * 100) + '%';
      $('shop-main').innerHTML = ctx.menu.map(card).join('');
      $('shop-cards').innerHTML = ctx.stock.map((it, k) => row(it, ctx.menu.length + k)).join('');
      document.querySelectorAll('#screen-shop [data-i]').forEach((el) => el.addEventListener('click', () => buy(+el.dataset.i, el)));
    };
    const buy = (i, el) => {
      const it = items[i]; if (!it || it.sold) return;
      el = el || document.querySelector('#screen-shop [data-i="' + i + '"]');
      const r = ctx.purchase(it), d = $('shop-delta');
      if (!r.ok) {
        d.className = 'lunch-delta bad'; d.textContent = r.msg; say(r.line); setCook('cook_idle', 1400); DD.audio.play('block');
        if (el) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
        return;
      }
      if (!it.repeat) it.sold = true;
      d.className = 'lunch-delta good'; d.textContent = it.name.toUpperCase() + ':  ' + (r.msg || 'done'); say(r.line);
      setCook('cook_serve', 0); face = setTimeout(() => setCook('cook_thumb', 1200), 600);
      render();
    };
    $('shop-kitchen').style.backgroundImage = art('lunch_kitchen') ? 'url("' + art('lunch_kitchen') + '")' : '';
    say(ctx.line); setCook('cook_big', 0);
    $('shop-delta').className = 'lunch-delta'; $('shop-delta').textContent = 'Pick something. Prices include tax. The tax is also a price.';
    const leave = () => { DD.audio.play('ui'); clearTimeout(face); UI.hide(); shopBuy = null; ctx.onLeave(); };
    $('btn-shop-leave').onclick = leave; $('btn-shop-x').onclick = leave;
    shopBuy = (i) => buy(i); shopLeave = leave; render(); UI.show('shop'); DD.audio.play('ui');
  };
  let shopBuy = null, shopLeave = null;

  // ── Mailroom desk windows (hub.js builds ctx: title, face, line, note, cards[], buy(i), msg, cur, onLeave) ──
  let deskCtx = null;
  UI.showDesk = function (ctx) {
    const art = (k) => (DD.uiArt && DD.uiArt[k]) || '';
    deskCtx = ctx;
    $('desk-title').textContent = ctx.title; $('desk-face').src = art(ctx.face); $('desk-line').textContent = ctx.line || '';
    $('desk-note').textContent = ctx.note || ''; $('desk-sev').textContent = '$' + ctx.cur.severance; $('desk-com').textContent = ctx.cur.commend + ' ★';
    $('desk-msg').textContent = ctx.msg || ''; $('desk-msg').className = 'lunch-delta' + (ctx.msg ? ' good' : '');
    $('desk-cards').innerHTML = ctx.cards.map((c, i) => '<button class="lrow' + (c.sold ? ' sold' : '') + (c.on ? ' on' : '') + (c.poor ? ' poor' : '') + '" data-i="' + i + '"><img src="' + art(c.icon) + '" alt=""><span><b>' + esc(c.name) + '</b><small>' + esc(c.tag || '') + '</small><em>' + esc(c.desc) + '</em></span><i>' + esc(c.price) + '</i><kbd>' + (i + 1) + '</kbd></button>').join('');
    $('desk-cards').querySelectorAll('[data-i]').forEach((el) => el.addEventListener('click', () => { const c = ctx.cards[+el.dataset.i]; if (c && c.poor) { el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); } ctx.buy(+el.dataset.i); }));
    if (UI.current() !== 'desk') { UI.show('desk'); DD.audio.play('ui'); }
  };
  function deskLeave() { if (!deskCtx) return; const c = deskCtx; deskCtx = null; DD.audio.play('ui'); UI.hide(); c.onLeave(); }
  $('btn-desk-leave').onclick = deskLeave; $('btn-desk-x').onclick = deskLeave;

  // ── Boss intro card + MANDATORY OVERTIME alert ───────────────────────────
  let introT = 0;
  UI.bossIntro = function (def, floorN) {
    const art = (k) => (DD.uiArt && DD.uiArt[k]) || '', b = def.boss || {};
    const A0 = b.art && DD.bossArt && DD.bossArt[b.art]; $('bi-face').src = (A0 && A0.portrait && b.pmap && A0.portrait) || art(b.face); $('bi-floor').textContent = 'FLOOR ' + floorN + ' · PERFORMANCE REVIEW';
    $('bi-name').textContent = def.name; $('bi-title').textContent = def.title || ''; $('bi-line').textContent = b.line || '';
    $('banner').classList.remove('on'); clearTimeout(bannerTimer); // the card replaces any banner
    $('bossintro').classList.remove('rage'); $('bossintro').classList.add('on'); clearTimeout(introT); introT = setTimeout(() => $('bossintro').classList.remove('on', 'rage'), 2600);
  };
  // phase-2 callout: the same card, with the sheet's rage portrait (frame 16) when the boss has one
  UI.bossRage = function (def, floorN) {
    const b = def.boss || {}, A = b.art && DD.bossArt && DD.bossArt[b.art];
    $('bi-face').src = (A && A.portrait) || (DD.uiArt && DD.uiArt[b.face]) || '';
    $('bi-floor').textContent = 'FLOOR ' + floorN + ' · ' + (b.p2 || 'PHASE 2');
    $('bi-name').textContent = def.name; $('bi-title').textContent = b.p2sub || ''; $('bi-line').textContent = b.p2line || '';
    $('banner').classList.remove('on'); clearTimeout(bannerTimer);
    $('bossintro').classList.add('on', 'rage'); clearTimeout(introT); introT = setTimeout(() => $('bossintro').classList.remove('on', 'rage'), 2600);
  };
  UI.overtimeAlert = function (on) { if (cache.ota !== on) { cache.ota = on; $('ot-beacon').src = (DD.uiArt && DD.uiArt.beacon) || ''; $('otalert').classList.toggle('on', !!on); } };

  // ── Facilities desk ──────────────────────────────────────────────────────
  UI.showBlueprint = function (ctx) {
    const D = DD.DATA, G = DD.game;
    const render = () => {
      $('bp-line').textContent = '“' + ctx.line + '”';
      $('bp-sev').textContent = DD.player.sev;
      $('bp-hp').textContent = DD.player.hp + ' / ' + DD.player.maxHp;
      const heatBtn = $('btn-heat'), healBtn = $('btn-heal');
      heatBtn.textContent = G.heat >= D.run.maxHeat ? 'Overtime Clause (max Heat)' : 'Sign Overtime Clause: Heat ' + G.heat + ' → ' + (G.heat + 1);
      heatBtn.disabled = G.heat >= D.run.maxHeat;
      healBtn.textContent = 'Facilities repair: +' + D.run.healAmt + ' HP ($' + D.run.healCost + ')';
      healBtn.disabled = DD.player.sev < D.run.healCost || DD.player.hp >= DD.player.maxHp;
      $('bp-heat').textContent = G.heat ? 'Heat ' + G.heat + ': +' + Math.round(G.heat * D.run.heatThreat * 100) + '% enemies, +' + G.heat * 25 + '% Budget, better updates.' : 'No Overtime Clause signed.';
    };
    const art = (k) => (DD.uiArt && DD.uiArt[k]) || '';
    $('bp-cards').innerHTML = ctx.options.map((b, i) => {
      const n = b.next, ri = n && DD.sys.rewardInfo(n), rm = n && DD.sys.roomInfo(n);
      const nx = n ? '<div class="bp-next"><div class="bp-rw" style="--c:' + ri.color + '"><img src="' + art(ri.icon) + '" alt=""><span><b>EXIT PAYS: ' + esc(ri.name.toUpperCase()) + '</b><small>' + esc(ri.desc) + '</small></span></div>' +
        (n.room !== 'standard' ? '<div class="bp-rm"><b>' + esc(rm.name.toUpperCase()) + '</b><small>' + esc(rm.desc) + '</small></div>' : '') + '</div>' : '';
      return '<button class="card bp" data-i="' + i + '"><div class="card-top"><span class="slot">Blueprint</span><span class="key">' + (i + 1) + '</span></div><h3>' + esc(b.name) + '</h3><p>' + esc(b.desc) + '</p>' + nx + '<div class="card-foot"><span class="rar">Descend →</span></div></button>';
    }).join('');
    $('bp-cards').querySelectorAll('.card').forEach((el) => el.addEventListener('click', () => { DD.audio.play('ui'); UI.hide(); ctx.onChoose(ctx.options[+el.dataset.i]); }));
    $('btn-heat').onclick = () => { G.heat = Math.min(D.run.maxHeat, G.heat + 1); DD.audio.play('alarm'); render(); };
    $('btn-heal').onclick = () => { if (DD.player.sev >= D.run.healCost && DD.player.hp < DD.player.maxHp) { DD.player.sev -= D.run.healCost; DD.player.hp = Math.min(DD.player.maxHp, DD.player.hp + D.run.healAmt); DD.audio.play('pick'); render(); } };
    rewardPick = (i) => { if (ctx.options[i]) { UI.hide(); ctx.onChoose(ctx.options[i]); } };
    render(); UI.show('blueprint');
  };

  // ── HUD (updated every frame, DOM touched only on change) ────────────────
  function setIfChanged(key, el, val, html) { if (cache[key] !== val) { cache[key] = val; if (html) el.innerHTML = val; else el.textContent = val; } }
  UI.update = function () {
    const P = DD.player, G = DD.game, D = DD.DATA;
    const hudOn = G.state !== 'title';
    $('hud').classList.toggle('on', hudOn);
    if (!hudOn) return;
    const hpKey = P.hp + '/' + P.maxHp;
    if (cache.hp !== hpKey) { // punch card: one slot per HP, lost HP are punched out
      cache.hp = hpKey; const hp = $('hp'), low = P.hp / P.maxHp <= 0.34; let h = '';
      for (let i = 0; i < P.maxHp; i++) { const f = i / Math.max(1, P.maxHp - 1); h += '<i style="--segc:' + (f < 0.45 ? '#38a850' : f < 0.75 ? '#8cc040' : '#e0c030') + '" class="' + (i < Math.ceil(P.hp) ? (low ? 'on low' : 'on') : 'punched') + '"></i>'; }
      hp.querySelector('.slots').innerHTML = h; hp.querySelector('.num').textContent = Math.max(0, Math.ceil(P.hp)) + '/' + P.maxHp;
    }
    { // shift clock: counts down to the floor's par, then counts overtime up. Frozen while the exit is open / off the clock.
      const par = G.par || 0, t = G.clockOff ? (G.clockAt || 0) : Math.max(0, G.time - (G.floorStart || 0)), ot = !!G.overtime, mode = G.clockOff && G.phase !== 'floor' ? 'off' : !par ? 'up' : ot ? 'ot' : 'par';
      const sh = mode === 'par' ? Math.max(0, par - t) : mode === 'ot' ? t - par : t, mm = Math.floor(sh / 60), ss = Math.floor(sh % 60);
      setIfChanged('clk', $('clock').querySelector('b'), mode === 'off' ? '--:--' : (mode === 'ot' ? '+' : '') + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0'));
      const lbl = mode === 'off' ? 'OFF THE CLOCK' : mode === 'ot' ? 'MANDATORY OVERTIME' : mode === 'par' ? (G.clockOff ? 'UNDER PAR' : 'PAR TIME') : 'TIME WORKED';
      if (cache.ot2 !== lbl) { cache.ot2 = lbl; $('clock').classList.toggle('ot', mode === 'ot'); $('clock').classList.toggle('par', mode === 'par'); $('clock').querySelector('small').textContent = lbl; }
      UI.overtimeAlert(mode === 'ot' && G.phase === 'floor' && G.state === 'run' && !G.clockOff); }
    // boss bar: floor bosses first, then any Elite
    let boss = null; for (const e of DD.enemies.list) if (!e.dead && e.def.role === 'Boss' && e.spawnT <= 0) { boss = e; break; }
    if (!boss) for (const e of DD.enemies.list) if (!e.dead && e.def.role === 'Elite' && e.spawnT <= 0) { boss = e; break; }
    const bk = boss ? Math.round(boss.hp / boss.maxHp * 100) : -1;
    if (cache.boss !== bk) {
      cache.boss = bk; $('bossbar').classList.toggle('on', !!boss);
      if (boss) { $('bossname').innerHTML = '<span>' + esc((boss.def.title || boss.def.name).replace(' — ', ' - ').toUpperCase()) + '</span>'; $('bossfill').style.width = bk + '%'; $('bossghost').style.width = bk + '%'; }
    }
    const maxCh = P.maxCharges();
    if (cache.mc !== maxCh) { cache.mc = maxCh; let h = ''; for (let i = 0; i < maxCh; i++) h += '<i class="dpip"><b></b></i>'; $('dash').innerHTML = h; cache.dp = null; }
    const fills = []; for (let i = 0; i < maxCh; i++) fills.push(Math.round(DD.clamp(P.charges - i, 0, 1) * 100));
    const fk = fills.join(',');
    if (cache.dp !== fk) { cache.dp = fk; const bs = $('dash').querySelectorAll('b'); fills.forEach((f, i) => { bs[i].style.height = (100 - f) + '%'; bs[i].parentNode.classList.toggle('ready', f >= 100); }); }
    const U = P.utility(), Wp = P.weapon(), ua = DD.uiArt || {};
    if (cache.uic !== U.icon) { cache.uic = U.icon; if (ua[U.icon]) $('ic-q').src = ua[U.icon]; $('sk-q').title = U.name; }
    if (cache.wic !== Wp.icon) { cache.wic = Wp.icon; if (ua[Wp.icon]) $('ic-w').src = ua[Wp.icon]; $('sk-w').title = Wp.name; }
    const qf = Math.round((1 - P.qcd / (U.cd || D.player.stapler.cd)) * 100), ef = Math.round((1 - P.ecd / (D.player.escalate.cd * Math.max(0.2, 1 + P.stats.escCd))) * 100);
    if (cache.q !== qf) { cache.q = qf; $('sk-q').style.setProperty('--p', qf + '%'); $('sk-q').classList.toggle('ready', qf >= 100); }
    if (cache.e !== ef) { cache.e = ef; $('sk-e').style.setProperty('--p', ef + '%'); $('sk-e').classList.toggle('ready', ef >= 100); }
    setIfChanged('sev', $('sev'), '$' + String(Math.max(0, P.sev)).padStart(3, '0'));
    setIfChanged('tix', $('tix'), String(Math.min(G.floorKills || 0, G.ticketGoal || 99)).padStart(2, '0') + '/' + String(G.ticketGoal || 0).padStart(2, '0'));
    { const box = $('tix').parentNode, show = G.phase === 'floor' && !!G.ticketGoal; if (box.hidden === show) box.hidden = !show; } // no ticket counter in rooms without tickets
    { const dr = DD.director, n = dr.def ? dr.def.waves.length : 1, w = dr.state === 'clear' ? 100 : Math.round(Math.max(0, dr.wave) / n * 100 + (dr.state === 'fight' && dr.plan && dr.plan[dr.wave] ? (1 - (dr.queue.length + DD.enemies.aliveCount()) / Math.max(1, dr.plan[dr.wave].length)) * 100 / n : 0));
      if (cache.wf !== w) { cache.wf = w; $('wavefill').style.width = DD.clamp(w, 0, 100) + '%'; } }
    { const ot = P.overtime > 0 ? Math.ceil(P.overtime * 2) / 2 : 0;
      const chips = (ot ? '<span class="chip">Soaked ' + ot.toFixed(1) + 's<small>swings −20% · dashes slower</small></span>' : '') +
        (P.redTape || []).map((r) => '<span class="chip" style="--c:#a02828">Red tape: ' + esc(r.name) + '<small>' + esc(r.desc) + ' · ' + r.left + ' floor' + (r.left > 1 ? 's' : '') + '</small></span>').join('');
      setIfChanged('ot', $('status'), chips, true); }
    setIfChanged('heat', $('heat'), G.heat ? 'HEAT ' + G.heat : '');
    setIfChanged('floor', $('floorName'), G.floorLabel || '');
    setIfChanged('wave', $('waveInfo'), ((DD.sys && DD.sys.waveLabel()) || G.waveLabel || 'STAND BY').toUpperCase());
    const pk = P.boons.map((b) => b.id).join(',');
    if (cache.boons !== pk) {
      cache.boons = pk;
      $('patents').innerHTML = P.boons.map((b) => '<span class="pchip" style="--c:' + D.tagColors[b.tag] + '" title="' + esc(b.name + ': ' + b.desc) + '">' + esc(b.name) + '</span>').join('');
    }
    // departments held (set bonus at 2 and 3, marked ★)
    const syn = Object.keys(P.tagCounts).filter((t) => D.departments[t]).sort((a, b) => P.tagCounts[b] - P.tagCounts[a]).map((t) => '<b style="color:' + D.tagColors[t] + '">' + t + ' ' + P.tagCounts[t] + (P.tagCounts[t] >= 2 ? '★' : '') + '</b>').join(' · ');
    setIfChanged('syn', $('synergy'), syn ? 'Departments: ' + syn : '', true);
    $('hint').classList.toggle('on', G.floorN === 1 && G.state === 'run' && G.time < 14);
  };

  window.addEventListener('keydown', (e) => {
    const cur = UI.current();
    if (cur === 'shop' && shopBuy && /^Digit[1-9]$/.test(e.code)) shopBuy(+e.code.slice(5) - 1);
    if (cur === 'desk' && deskCtx && /^Digit[1-9]$/.test(e.code)) deskCtx.buy(+e.code.slice(5) - 1);
    if (cur === 'desk' && (e.code === 'Escape' || e.code === 'KeyF')) { e.stopImmediatePropagation(); deskLeave(); }
    if (cur === 'shop' && shopLeave && (e.code === 'Escape' || e.code === 'KeyF')) { e.stopImmediatePropagation(); shopLeave(); } // handled here: Esc must not fall through to the pause toggle
    if ((cur === 'reward' || cur === 'blueprint') && rewardPick && /^Digit[1-3]$/.test(e.code)) rewardPick(+e.code.slice(5) - 1);
  });
})();
