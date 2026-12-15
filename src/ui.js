/* ui.js — DOM overlays: HUD, banners, and the between-floor screens (Update pick, Facilities desk, death, pause). */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const UI = (DD.ui = {});
  const $ = (id) => document.getElementById(id);
  // HUD icons cut from the level-builder sheet (tiles.js)
  for (const k in (DD.iconData || {})) document.documentElement.style.setProperty('--ic-' + k, 'url(' + DD.iconData[k] + ')');
  const SCREENS = ['title', 'reward', 'shop', 'blueprint', 'dead', 'pause'];
  let rewardPick = null, cache = {}, bannerTimer = 0;

  UI.show = (id) => { for (const s of SCREENS) $('screen-' + s).classList.toggle('on', s === id); };
  UI.hide = () => UI.show(null);
  UI.current = () => SCREENS.find((s) => $('screen-' + s).classList.contains('on'));

  UI.banner = (title, sub, ms) => {
    $('banner-title').textContent = title; $('banner-sub').textContent = sub || '';
    $('banner').classList.add('on'); clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => $('banner').classList.remove('on'), ms || 2200);
  };

  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function tagChip(tag) { return '<span class="chip" style="--c:' + DD.DATA.tagColors[tag] + '">' + esc(tag) + '</span>'; }

  // ── Update reward ────────────────────────────────────────────────────────
  UI.showReward = function (choices, onPick) {
    rewardPick = (i) => { if (choices[i]) { DD.audio.play('pick'); UI.hide(); onPick(choices[i]); } };
    const owned = DD.player.tagCounts;
    $('reward-cards').innerHTML = choices.map((b, i) => {
      const have = owned[b.tag] || 0, bt = DD.DATA.tagBonuses[b.tag], next = bt && bt[have + 1];
      return '<button class="card ' + b.rarity + '" data-i="' + i + '">' +
        '<div class="card-top">' + tagChip(b.tag) + '<span class="slot">' + esc(b.slot) + '</span><span class="key">' + (i + 1) + '</span></div>' +
        '<h3>' + esc(b.name) + '</h3><p>' + esc(b.desc) + '</p>' +
        '<div class="card-foot"><span class="rar">' + b.rarity + '</span>' + (next ? '<span class="syn">' + esc(b.tag) + ' ' + (have + 1) + ': ' + esc(next.desc) + '</span>' : '') + '</div></button>';
    }).join('');
    $('reward-cards').querySelectorAll('.card').forEach((el) => el.addEventListener('click', () => rewardPick(+el.dataset.i)));
    UI.show('reward'); DD.audio.play('ui');
  };

  // ── Stevie's Burger Joint ───────────────────────────────────────────────
  const STEVE = ['Lunch break is 30 minutes. Order fast.', 'Extra pickles are free. Everything else is not.', 'Welcome to Stevie\'s! Want fries with that?', 'Eat up. Afternoon stand-up starts at one.', 'Cash only. Budget counts as cash.'];
  UI.showShop = function (ctx) {
    const P = DD.player, sold = new Set();
    const render = () => {
      $('shop-sev').textContent = P.sev; $('shop-hp').textContent = P.hp + ' / ' + P.maxHp;
      $('shop-cards').innerHTML = ctx.stock.map((it, i) => {
        const done = sold.has(it.id) && !it.repeat, poor = P.sev < it.cost;
        return '<button class="card ' + (it.rarity || '') + (done ? ' sold' : '') + '" data-i="' + i + '"' + (done || poor ? ' disabled' : '') + '>' +
          '<div class="card-top">' + (it.tag ? tagChip(it.tag) : '') + '<span class="slot">' + esc(it.slot) + '</span><span class="key">' + (i + 1) + '</span></div>' +
          '<h3>' + esc(it.name) + '</h3><p>' + esc(it.desc) + '</p><div class="card-foot"><span class="rar">' + (done ? 'Sold' : it.cost + ' Budget') + '</span></div></button>';
      }).join('');
      $('shop-cards').querySelectorAll('.card').forEach((el) => el.addEventListener('click', () => buy(+el.dataset.i)));
    };
    const buy = (i) => { const it = ctx.stock[i]; if (!it || P.sev < it.cost || (sold.has(it.id) && !it.repeat)) return; P.sev -= it.cost; sold.add(it.id); it.buy(); DD.audio.play('pick'); render(); };
    $('shop-line').textContent = '“' + DD.pick(STEVE) + '”';
    $('btn-shop-leave').onclick = () => { DD.audio.play('ui'); UI.hide(); shopBuy = null; ctx.onLeave(); };
    shopBuy = buy; render(); UI.show('shop'); DD.audio.play('ui');
  };
  let shopBuy = null;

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
      healBtn.textContent = 'Facilities repair: +1 HP (' + D.run.healCost + ')';
      healBtn.disabled = DD.player.sev < D.run.healCost || DD.player.hp >= DD.player.maxHp;
      $('bp-heat').textContent = G.heat ? 'Heat ' + G.heat + ': +' + Math.round(G.heat * D.run.heatThreat * 100) + '% enemies, +' + G.heat * 25 + '% Budget, rarer updates.' : 'No Overtime Clause signed.';
    };
    $('bp-cards').innerHTML = ctx.options.map((b, i) =>
      '<button class="card bp" data-i="' + i + '"><div class="card-top"><span class="slot">Blueprint</span><span class="key">' + (i + 1) + '</span></div><h3>' + esc(b.name) + '</h3><p>' + esc(b.desc) + '</p><div class="card-foot"><span class="rar">Descend →</span></div></button>').join('');
    $('bp-cards').querySelectorAll('.card').forEach((el) => el.addEventListener('click', () => { DD.audio.play('ui'); UI.hide(); ctx.onChoose(ctx.options[+el.dataset.i]); }));
    $('btn-heat').onclick = () => { G.heat = Math.min(D.run.maxHeat, G.heat + 1); DD.audio.play('alarm'); render(); };
    $('btn-heal').onclick = () => { if (DD.player.sev >= D.run.healCost && DD.player.hp < DD.player.maxHp) { DD.player.sev -= D.run.healCost; DD.player.hp++; DD.audio.play('pick'); render(); } };
    rewardPick = (i) => { if (ctx.options[i]) { UI.hide(); ctx.onChoose(ctx.options[i]); } };
    render(); UI.show('blueprint');
  };

  UI.showDead = function (s) {
    $('dead-stats').innerHTML = '<div><b>' + s.floor + '</b><span>Floor reached</span></div><div><b>' + s.kills + '</b><span>Tickets solved</span></div><div><b>' + s.sev + '</b><span>Budget earned</span></div><div><b>' + s.patents + '</b><span>Updates installed</span></div>';
    UI.show('dead');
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
      for (let i = 0; i < P.maxHp; i++) h += '<i class="' + (i < Math.ceil(P.hp) ? (low ? 'on low' : 'on') : 'punched') + '"></i>';
      hp.querySelector('.slots').innerHTML = h; hp.querySelector('.num').textContent = Math.max(0, Math.ceil(P.hp)) + '/' + P.maxHp;
    }
    { const t = Math.max(0, G.time - (G.floorStart || 0)), par = 120, ot = t > par, sh = ot ? t - par : t, mm = Math.floor(sh / 60), ss = Math.floor(sh % 60);
      setIfChanged('clk', $('clock').querySelector('b'), (ot ? '+' : '') + String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0'));
      if (cache.ot2 !== ot) { cache.ot2 = ot; $('clock').classList.toggle('ot', ot); $('clock').querySelector('small').textContent = ot ? 'OVERTIME' : 'TIME WORKED'; } }
    // boss bar: shown while an Elite is alive
    let boss = null; for (const e of DD.enemies.list) if (!e.dead && e.def.role === 'Elite' && e.spawnT <= 0) { boss = e; break; }
    const bk = boss ? Math.round(boss.hp / boss.maxHp * 100) : -1;
    if (cache.boss !== bk) {
      cache.boss = bk; $('bossbar').classList.toggle('on', !!boss);
      if (boss) { $('bossname').innerHTML = esc(boss.def.title || boss.def.name); $('bossfill').style.width = bk + '%'; $('bossghost').style.width = bk + '%'; }
    }
    const maxCh = P.maxCharges();
    if (cache.mc !== maxCh) { cache.mc = maxCh; let h = ''; for (let i = 0; i < maxCh; i++) h += '<i class="dpip"><b></b></i>'; $('dash').innerHTML = h; cache.dp = null; }
    const fills = []; for (let i = 0; i < maxCh; i++) fills.push(Math.round(DD.clamp(P.charges - i, 0, 1) * 100));
    const fk = fills.join(',');
    if (cache.dp !== fk) { cache.dp = fk; const bs = $('dash').querySelectorAll('b'); fills.forEach((f, i) => { bs[i].style.height = (100 - f) + '%'; bs[i].parentNode.classList.toggle('ready', f >= 100); }); }
    const qf = Math.round((1 - P.qcd / D.player.stapler.cd) * 100), ef = Math.round((1 - P.ecd / (D.player.escalate.cd * Math.max(0.2, 1 + P.stats.escCd))) * 100);
    if (cache.q !== qf) { cache.q = qf; $('sk-q').style.setProperty('--p', qf + '%'); $('sk-q').classList.toggle('ready', qf >= 100); }
    if (cache.e !== ef) { cache.e = ef; $('sk-e').style.setProperty('--p', ef + '%'); $('sk-e').classList.toggle('ready', ef >= 100); }
    setIfChanged('sev', $('sev'), P.sev); setIfChanged('tix', $('tix'), G.runStats ? G.runStats.kills : 0);
    { const ot = P.overtime > 0 ? Math.ceil(P.overtime * 2) / 2 : 0; setIfChanged('ot', $('status'), ot ? '<span class="chip">Overtime ' + ot.toFixed(1) + 's<small>swings −20% · dashes slower</small></span>' : '', true); }
    setIfChanged('heat', $('heat'), G.heat ? 'HEAT ' + G.heat : '');
    setIfChanged('floor', $('floorName'), G.floorLabel || '');
    setIfChanged('wave', $('waveInfo'), G.waveLabel || '');
    const pk = P.boons.map((b) => b.id).join(',');
    if (cache.boons !== pk) {
      cache.boons = pk;
      $('patents').innerHTML = P.boons.map((b) => '<span class="pchip" style="--c:' + D.tagColors[b.tag] + '" title="' + esc(b.name + ': ' + b.desc) + '">' + esc(b.name) + '</span>').join('');
    }
    const syn = Object.keys(P.tagCounts).filter((t) => P.tagCounts[t] >= 2).map((t) => t + ' ' + P.tagCounts[t]).join(' · ');
    setIfChanged('syn', $('synergy'), syn ? 'Synergy: ' + syn : '');
    $('hint').classList.toggle('on', G.floorN === 1 && G.state === 'run' && G.time < 14);
  };

  window.addEventListener('keydown', (e) => {
    const cur = UI.current();
    if (cur === 'shop' && shopBuy && /^Digit[1-6]$/.test(e.code)) shopBuy(+e.code.slice(5) - 1);
    if ((cur === 'reward' || cur === 'blueprint') && rewardPick && /^Digit[1-3]$/.test(e.code)) rewardPick(+e.code.slice(5) - 1);
    if (e.code === 'Enter' && (cur === 'title' || cur === 'dead')) DD.game.newRun();
  });
})();
