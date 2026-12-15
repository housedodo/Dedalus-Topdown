/* menus.js — the front end: title screen + main menu, save slots (time cards), Employee Handbook (options),
 * Personnel Files (meta progression + collection), Clock Out, pause folder, Terminated notice.
 *
 * Game-state machine (main.js owns the in-run part):
 *   title ─START SHIFT─▶ slots ─pick─▶ run ⇄ paused ─resign─▶ title
 *     │                                 run ─exit─▶ reward(Performance Review) ─▶ [shop] ─▶ blueprint ─▶ run
 *     ├─RESUME WORK─▶ slots ─pick─▶ run (restored at the start of the saved floor)
 *     ├─HANDBOOK / PERSONNEL FILES─▶ back to title
 *     └─CLOCK OUT─▶ clockout ─CLOCK BACK IN─▶ title
 *   run ─death─▶ dead(TERMINATED) ─▶ run (same slot) | title
 * Everything persistent lives in localStorage (guarded: private windows just lose it).
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const M = (DD.menus = {});
  const $ = (id) => document.getElementById(id);
  const G = () => DD.game, P = () => DD.player, D = () => DD.DATA;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const art = (k) => (DD.uiArt && DD.uiArt[k]) || '';
  const store = {
    get(k, def) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? def : v; } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: session-only */ } },
  };
  const pad = (n, w) => String(Math.max(0, Math.floor(n))).padStart(w, '0');
  const mmss = (t) => pad(t / 60, 2) + ':' + pad(t % 60, 2);

  // ── Settings (Employee Handbook) ─────────────────────────────────────────
  const DEFAULTS = { master: 0.8, sfx: 1, ui: 0.8, scale: 'auto', crt: true, keys: null };
  const S = (DD.settings = Object.assign({}, DEFAULTS, store.get('dyscorp.settings', {})));
  S.keys = Object.assign({}, DD.input.defaultKeys, S.keys || {});
  function saveSettings() { store.set('dyscorp.settings', S); applySettings(); }
  function applySettings() { $('stage').classList.toggle('crt', !!S.crt); if (DD.render.resize) DD.render.resize(); }

  // ── Meta progression (Personnel Files) ───────────────────────────────────
  const PERKS = [
    { id: 'chair', name: 'Ergonomic Chair', desc: '+1 max HP on every shift.', cost: 20, max: 3, mods: { maxHp: 1 } },
    { id: 'card', name: 'Coffee Club Card', desc: 'Coffee machines and coolers heal +1 more.', cost: 15, max: 2, mods: { coffeeBonus: 1 } },
    { id: 'sneakers', name: 'Casual Friday Sneakers', desc: '+6% move speed.', cost: 20, max: 2, mods: { moveSpeed: 0.06 } },
    { id: 'expense', name: 'Expense Account', desc: 'Start each shift with $30 budget.', cost: 25, max: 2, start: 30 },
  ];
  const meta = Object.assign({ bank: 0, perks: {}, seen: {}, picked: {}, record: { shifts: 0, best: 0, tickets: 0, budget: 0, vp: 0 } }, store.get('dyscorp.meta', {}));
  const saveMeta = () => store.set('dyscorp.meta', meta);
  M.meta = meta;
  M.noteSeen = (id) => { if (!meta.seen[id]) { meta.seen[id] = 1; saveMeta(); } };
  M.notePicked = (id) => { meta.picked[id] = (meta.picked[id] || 0) + 1; saveMeta(); };
  function perkMods() {
    const m = {}; let start = 0;
    for (const p of PERKS) { const n = meta.perks[p.id] || 0; if (!n) continue; for (const k in p.mods || {}) m[k] = (m[k] || 0) + p.mods[k] * n; start += (p.start || 0) * n; }
    return { mods: m, start };
  }

  // ── Save slots (punch-card time cards) ───────────────────────────────────
  const slots = store.get('dyscorp.slots', [null, null, null]).slice(0, 3);
  while (slots.length < 3) slots.push(null);
  let curSlot = 0;
  const saveSlots = () => store.set('dyscorp.slots', slots);
  M.autosave = function () { // called at the start of every floor
    const g = G(), p = P(); if (g.state === 'title' || p.dead) return;
    slots[curSlot] = { run: { floorN: g.floorN, heat: g.heat, bp: g.bp.id, boons: p.boons.map((b) => b.id), hp: p.hp, bonusHp: p.bonusHp || 0, donuts: p.donuts || 0, phase: g.phase || 'floor', sev: p.sev, weapon: D().weapon, utility: D().utility, kills: g.runStats.kills, sevTotal: g.runStats.sev, time: g.time }, stamp: Date.now() };
    saveSlots();
  };
  function slotLabel(i) {
    const s = slots[i];
    if (!s || !s.run) return { name: 'SHIFT ' + (i + 1), sub: 'NEW WORKER', empty: true };
    const fl = D().floors[(s.run.floorN - 1) % D().floors.length];
    return { name: 'SHIFT ' + (i + 1), sub: 'FLOOR ' + s.run.floorN + ' · ' + fl.name.toUpperCase() + ' · $' + s.run.sev + ' · ' + mmss(s.run.time) };
  }
  function slotHtml(i, big) {
    const L = slotLabel(i);
    return '<button class="slot" data-slot="' + i + '"><span class="face">' + (L.empty ? '' : '<img src="' + art('portrait') + '" alt="">') + '</span>' +
      '<span>' + L.name + '<small>' + esc(L.sub) + '</small></span>' + (big && !L.empty ? '<span class="del" data-del="' + i + '">SHRED</span>' : '') + '</button>';
  }
  function renderTitleSlots() { $('title-slots').innerHTML = [0, 1, 2].map((i) => slotHtml(i)).join(''); bindSlotClicks($('title-slots'), 'resume'); }
  let slotMode = 'start';
  function openSlots(mode) {
    slotMode = mode;
    $('slots-title').textContent = mode === 'start' ? 'START SHIFT — SELECT TIME CARD' : 'RESUME WORK — SELECT TIME CARD';
    $('slots-note').textContent = mode === 'start' ? 'Pick a card to punch in. A card with a shift in progress will be overwritten.' : 'Shifts resume at the start of the floor they were saved on.';
    $('slot-cards').innerHTML = [0, 1, 2].map((i) => slotHtml(i, true)).join('');
    bindSlotClicks($('slot-cards'), mode);
    push('slots');
  }
  function bindSlotClicks(root, mode) {
    root.querySelectorAll('[data-del]').forEach((el) => el.addEventListener('click', (ev) => {
      ev.stopPropagation(); const i = +el.dataset.del;
      confirm('SHRED TIME CARD', 'Shred Shift ' + (i + 1) + '? The run in progress is lost.', () => { slots[i] = null; saveSlots(); renderTitleSlots(); back(); openSlots(slotMode); });
    }));
    root.querySelectorAll('.slot').forEach((el) => el.addEventListener('click', () => {
      const i = +el.dataset.slot, has = slots[i] && slots[i].run;
      if (mode === 'resume' && !has) { stampAt(el, () => startNew(i)); return; }
      if (mode === 'start' && has) { confirm('OVERWRITE TIME CARD', 'Shift ' + (i + 1) + ' has a run in progress. Punch a new card over it?', () => startNew(i)); return; }
      stampAt(el, () => (has && mode === 'resume' ? resume(i) : startNew(i)));
    }));
  }
  function applyPerks() { const pm = perkMods(); P().perkMods = pm.mods; P().recompute(); P().hp = P().maxHp; return pm; }
  function startNew(i) {
    curSlot = i; stack.length = 0;
    G().newRun(); const pm = applyPerks(); P().sev += pm.start;
    meta.record.shifts++; saveMeta(); M.autosave();
  }
  function resume(i) {
    const r = slots[i].run; curSlot = i; stack.length = 0;
    const g = G(), p = P(), Dd = D();
    p.bonusHp = r.bonusHp; p.donuts = r.donuts || 0; p.reset(); DD.fx.reset(); DD.input.reset();
    p.perkMods = perkMods().mods;
    for (const id of r.boons) { const b = Dd.boons.find((x) => x.id === id); if (b) p.boons.push(b); }
    p.recompute(); p.hp = Math.min(p.maxHp, r.hp); p.sev = r.sev;
    Dd.weapon = Dd.weaponAlias[r.weapon] || (Dd.weapons[r.weapon] ? r.weapon : 'posterClub'); Dd.utility = Dd.utilities[r.utility] ? r.utility : 'stapler'; g.floorN = r.floorN; g.heat = r.heat; g.bp = Dd.blueprints.find((b) => b.id === r.bp) || Dd.blueprints[0];
    g.time = r.time; g.timeScale = 1; g.runStats = { kills: r.kills, sev: r.sevTotal };
    if (r.phase === 'breakroom' && DD.breakroom) DD.breakroom.enter(); else g.loadFloor();
    DD.audio.unlock(); DD.audio.play('ui');
  }

  // ── Screen stack (data-back buttons pop it) ──────────────────────────────
  const stack = [];
  function push(id) { const cur = DD.ui.current(); if (cur && cur !== id) stack.push(cur); DD.ui.show(id); DD.audio.play('ui'); focusFirst(id); }
  function back() {
    const prev = stack.pop() || (G().state === 'paused' ? 'pause' : 'title');
    DD.ui.show(prev); DD.audio.play('ui');
    if (prev === 'title') renderTitleSlots();
    focusFirst(prev);
  }
  M.back = back;
  function focusFirst(id) { const s = $('screen-' + id); const b = s && s.querySelector('.mi:not(:disabled), .slot, .bcard, .pbtn'); if (b) { setSel(s, b); } }
  function confirm(title, text, yes) {
    $('cf-title').textContent = title; $('cf-text').textContent = text;
    $('cf-yes').onclick = () => { stack.pop(); yes(); };
    push('confirm');
  }

  // ── Menu selection + the APPROVED stamp cursor ───────────────────────────
  function setSel(screen, el) {
    screen.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel'));
    if (!el) return; el.classList.add('sel');
    if (screen.id === 'screen-title' || screen.id === 'screen-pause') parkStamp(el);
  }
  function parkStamp(el) {
    const fx = $('stamp-fx'), st = $('stage').getBoundingClientRect(), r = el.getBoundingClientRect();
    fx.style.left = (r.right - st.left - 50) + 'px'; fx.style.top = (r.top - st.top + r.height / 2 - 34) + 'px';
    if (!fx.classList.contains('thump')) fx.className = 'idle';
  }
  function stampAt(el, then) { // thump, ink splatter, then act (~280 ms)
    const fx = $('stamp-fx'), st = $('stage').getBoundingClientRect(), r = el.getBoundingClientRect();
    fx.style.left = (r.right - st.left - 50) + 'px'; fx.style.top = (r.top - st.top + r.height / 2 - 34) + 'px';
    fx.className = ''; void fx.offsetWidth; fx.className = 'thump'; DD.audio.unlock(); DD.audio.play('stamp');
    for (let i = 0; i < 9; i++) {
      const d = document.createElement('i'); d.className = 'inkdot';
      d.style.left = (r.right - st.left - 28) + 'px'; d.style.top = (r.top - st.top + r.height / 2 + 6) + 'px';
      d.style.setProperty('--dx', Math.round((Math.random() - 0.5) * 60) + 'px'); d.style.setProperty('--dy', Math.round(Math.random() * 26 - 6) + 'px');
      $('stage').appendChild(d); setTimeout(() => d.remove(), 450);
    }
    setTimeout(() => { fx.className = ''; then(); }, 280);
  }
  function hideStamp() { $('stamp-fx').className = ''; }

  // ── Title menu ───────────────────────────────────────────────────────────
  const anyRun = () => slots.some((s) => s && s.run);
  const ACT = {
    start: () => openSlots('start'),
    resume: () => openSlots('resume'),
    handbook: () => openHandbook(),
    files: () => openFiles('perks'),
    clockout: () => clockOut(),
  };
  M.showTitle = function () {
    const g = G(); if (g.state !== 'title' && g.toTitle) g.toTitle(); g.state = 'title'; stack.length = 0;
    $('logo-img').src = art('logo');
    $('menu-list').querySelector('[data-act="resume"]').disabled = !anyRun();
    renderTitleSlots(); DD.ui.show('title');
    requestAnimationFrame(() => focusFirst('title'));
  };
  function menuKeys(e, screenId, listEl, run) {
    const items = [...listEl.querySelectorAll('.mi:not(:disabled)')]; if (!items.length) return false;
    const scr = $('screen-' + screenId); let i = items.indexOf(listEl.querySelector('.sel'));
    if (e.code === 'ArrowDown' || e.code === 'KeyS') { setSel(scr, items[(i + 1) % items.length]); DD.audio.play('ui'); return true; }
    if (e.code === 'ArrowUp' || e.code === 'KeyW') { setSel(scr, items[(i - 1 + items.length) % items.length]); DD.audio.play('ui'); return true; }
    if (e.code === 'Enter' || e.code === 'Space') { const el = items[Math.max(0, i)]; stampAt(el, () => run(el.dataset.act)); return true; }
    return false;
  }

  // ── Employee Handbook ────────────────────────────────────────────────────
  const BIND_NAMES = { dash: 'DASH', q: 'STAPLER (Q)', e: 'ESCALATE (E)', f: 'COFFEE / WATER' };
  let rebinding = null;
  function openHandbook() { renderHandbook(); push('handbook'); }
  M.openHandbook = openHandbook;
  function keyName(c) { return c.replace(/^Key/, '').replace(/^Digit/, '').replace('Space', 'SPACE').replace('Shift', 'SHIFT ').toUpperCase(); }
  function renderHandbook() {
    document.querySelectorAll('#screen-handbook input[type=range]').forEach((r) => { r.value = Math.round(S[r.dataset.set] * 100); r.nextElementSibling.textContent = r.value; });
    document.querySelector('#screen-handbook input[data-set=crt]').checked = !!S.crt;
    $('binds').innerHTML = Object.keys(BIND_NAMES).map((k) => '<div>' + BIND_NAMES[k] + '<button class="pbtn' + (rebinding === k ? ' wait' : '') + '" data-bind="' + k + '">' + (rebinding === k ? 'PRESS A KEY' : keyName(S.keys[k])) + '</button></div>').join('') +
      '<div>MOVE<span class="micro" style="margin:0">W A S D</span></div><div>ATTACK<span class="micro" style="margin:0">MOUSE L / R</span></div>';
    $('binds').querySelectorAll('[data-bind]').forEach((b) => b.addEventListener('click', () => { rebinding = b.dataset.bind; renderHandbook(); }));
    const scales = ['auto', 1, 1.25, 1.5, 2];
    $('scale-seg').innerHTML = scales.map((v) => '<button class="pbtn' + (String(S.scale) === String(v) ? ' on' : '') + '" data-scale="' + v + '">' + (v === 'auto' ? 'AUTO' : v + 'x') + '</button>').join('');
    $('scale-seg').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { S.scale = b.dataset.scale === 'auto' ? 'auto' : +b.dataset.scale; saveSettings(); renderHandbook(); DD.audio.play('ui'); }));
  }
  document.querySelectorAll('#screen-handbook input[type=range]').forEach((r) => r.addEventListener('input', () => { S[r.dataset.set] = r.value / 100; r.nextElementSibling.textContent = r.value; saveSettings(); }));
  document.querySelectorAll('#screen-handbook input[type=range]').forEach((r) => r.addEventListener('change', () => DD.audio.play(r.dataset.set === 'sfx' ? 'hit' : 'ui')));
  document.querySelector('#screen-handbook input[data-set=crt]').addEventListener('change', (e) => { S.crt = e.target.checked; saveSettings(); });
  $('hb-reset').addEventListener('click', () => { Object.assign(S, DEFAULTS, { keys: Object.assign({}, DD.input.defaultKeys) }); saveSettings(); renderHandbook(); DD.audio.play('pick'); });

  // ── Personnel Files ──────────────────────────────────────────────────────
  const DOSSIER = {
    intern: 'Unpaid. Unafraid. Lunges at anyone holding a badge. Folds after two hits.',
    harpy: 'Kevin wears the checked shirt every day. Throws staplers in pairs from across the room.',
    talos: 'Building security. Slow, heavy, plants a stomp that scalds the carpet. Ignores most shoves.',
    siren: 'HR. Keeps her distance and buffs colleagues with shields and haste. Take her out first.',
    vp: 'Executive floor. Charges through desks, swings wide, and radios Security when it goes badly.',
  };
  let filesTab = 'perks';
  function openFiles(tab) { filesTab = tab; renderFiles(); push('files'); }
  function renderFiles() {
    $('files-tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === filesTab));
    $('files-bank').textContent = 'TICKET BANK: ' + meta.bank + ' · Every ticket solved on a shift is banked when the shift ends.';
    const Dd = D(); let h = '';
    if (filesTab === 'perks') {
      h = '<div class="filegrid">' + PERKS.map((p) => {
        const n = meta.perks[p.id] || 0, maxed = n >= p.max, cost = p.cost * (n + 1);
        return '<div class="fcard"><h5>' + esc(p.name) + ' <span class="tag-lvl">' + n + '/' + p.max + '</span></h5>' + esc(p.desc) +
          '<button class="pbtn" data-perk="' + p.id + '"' + (maxed || meta.bank < cost ? ' disabled' : '') + '>' + (maxed ? 'FULLY VESTED' : 'REQUISITION · ' + cost + ' TIX') + '</button></div>';
      }).join('') + '</div>';
    } else if (filesTab === 'staff') {
      h = '<div class="filegrid">' + Object.keys(DOSSIER).map((id) => {
        const e = Dd.enemies[id], seen = meta.seen[id];
        return '<div class="fcard' + (seen ? '' : ' locked') + '"><h5>' + (seen ? esc(e.name) : 'CLASSIFIED') + '</h5>' +
          (seen ? '<span class="lk">' + esc(e.role).toUpperCase() + ' · ' + e.hp + ' HP · $' + e.sev + '</span>' + esc(DOSSIER[id]) : '<span class="lk">Meet this employee on shift to open the file.</span>') + '</div>';
      }).join('') + '</div>';
    } else if (filesTab === 'benefits') {
      h = '<div class="filegrid">' + Dd.boons.map((b) => {
        const n = meta.picked[b.id] || 0, line = Dd.benefits[b.benefit];
        return '<div class="fcard' + (n ? '' : ' locked') + '"><img src="' + art(b.icon) + '" alt=""><h5>' + (n ? esc(b.name) : '???') + '</h5><span class="lk" style="color:' + line.trim + '">' + line.label.toUpperCase() + ' · ' + b.rarity.toUpperCase() + '</span>' + (n ? esc(b.desc) + '<span class="lk">Signed ' + n + 'x</span>' : 'Not yet offered at a review.') + '</div>';
      }).join('') + '</div>';
    } else {
      const r = meta.record;
      h = '<div class="ledger">' + [['Shifts worked', r.shifts], ['Highest floor reached', r.best], ['Tickets solved (all time)', r.tickets], ['Budget earned (all time)', '$' + r.budget], ['VPs reviewed', r.vp], ['Ticket bank', meta.bank]].map((x) => '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>').join('') + '</div>';
    }
    $('files-body').innerHTML = h;
    $('files-body').querySelectorAll('[data-perk]').forEach((b) => b.addEventListener('click', () => {
      const p = PERKS.find((x) => x.id === b.dataset.perk), n = meta.perks[p.id] || 0, cost = p.cost * (n + 1);
      if (n >= p.max || meta.bank < cost) return;
      meta.bank -= cost; meta.perks[p.id] = n + 1; saveMeta(); DD.audio.play('stamp'); renderFiles();
    }));
  }
  $('files-tabs').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { filesTab = b.dataset.tab; DD.audio.play('ui'); renderFiles(); }));

  // ── Clock out ────────────────────────────────────────────────────────────
  function clockOut() {
    const r = meta.record, now = new Date();
    $('tc-rows').innerHTML = [['DATE', now.toLocaleDateString()], ['OUT', now.toLocaleTimeString().slice(0, 5)], ['SHIFTS', r.shifts], ['BEST FLOOR', r.best], ['TICKETS', r.tickets]].map((x) => '<div><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>').join('');
    const tc = $('timecard'); tc.classList.remove('punched'); push('clockout'); void tc.offsetWidth; tc.classList.add('punched');
    setTimeout(() => DD.audio.play('stamp'), 330);
    setTimeout(() => { try { window.close(); } catch (e) { /* tabs a script did not open stay open */ } }, 1400);
  }
  $('btn-clockin').addEventListener('click', () => M.showTitle());

  // ── Pause folder ─────────────────────────────────────────────────────────
  const PACT = {
    resume: () => G().pause(false),
    inventory: () => { renderSupplies(); push('inventory'); },
    review: () => { renderLedger(); push('runreview'); },
    settings: () => openHandbook(),
    resign: () => confirm('RESIGN', 'Resign and return to the main menu? This shift ends and its tickets are banked.', () => { endShift(false); M.showTitle(); }),
  };
  M.showPause = function () { stack.length = 0; DD.ui.show('pause'); focusFirst('pause'); };
  function renderSupplies() {
    const p = P(), Dd = D();
    const fixed = [
      { icon: DD.player.weapon().icon || 'postertube', name: DD.player.weapon().name, sub: 'Primary (LMB / RMB)' },
      { icon: DD.player.utility().icon || 'stapler', name: DD.player.utility().name, sub: 'Utility (Q)' },
      { icon: 'thermos', name: 'Dash', sub: p.maxCharges() + ' charge' + (p.maxCharges() > 1 ? 's' : '') },
    ];
    $('supplies').innerHTML = fixed.concat(p.boons.map((b) => ({ icon: b.icon, name: b.name, sub: b.desc }))).map((x) => '<div class="supply"><img src="' + art(x.icon) + '" alt=""><b>' + esc(x.name) + '</b><small>' + esc(x.sub) + '</small></div>').join('');
  }
  function renderLedger() {
    const g = G(), p = P(), ob = g.objective;
    const rows = [['Floor', g.floorN + ' · ' + D().floors[(g.floorN - 1) % D().floors.length].name], ['Time worked', mmss(g.time)], ['Health', Math.ceil(p.hp) + ' / ' + p.maxHp], ['Budget', '$' + p.sev], ['Tickets this floor', (g.floorKills || 0) + ' / ' + (g.ticketGoal || 0)], ['Tickets this shift', g.runStats.kills], ['Objective', ob ? ob.label + ' ' + Math.min(ob.have, ob.need) + '/' + ob.need : 'Clear the waves'], ['Overtime clause', 'Heat ' + g.heat], ['Benefits signed', p.boons.length]];
    $('ledger').innerHTML = rows.map((x) => '<div><span>' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b></div>').join('');
  }

  // ── Shift end: Terminated / resign ───────────────────────────────────────
  function endShift(died) {
    const g = G(), r = meta.record;
    meta.bank += g.runStats.kills; r.tickets += g.runStats.kills; r.budget += g.runStats.sev; r.best = Math.max(r.best, g.floorN); saveMeta();
    slots[curSlot] = null; saveSlots();
    return died;
  }
  M.onVpDown = () => { meta.record.vp++; saveMeta(); };
  M.onDeath = function () {
    const g = G(); endShift(true);
    $('term-img').src = art('terminated');
    $('dead-stats').innerHTML = [['FLOORS CLEARED', g.floorN - 1], ['REACHED', 'FLOOR ' + g.floorN], ['BUDGET', '$' + g.runStats.sev], ['TICKETS', g.runStats.kills], ['TIME WORKED', mmss(g.time)], ['BANKED', '+' + g.runStats.kills + ' TIX']].map((x) => '<div><span>' + x[0] + '</span><b>' + x[1] + '</b></div>').join('');
    stack.length = 0; DD.ui.show('dead'); DD.audio.play('stamp'); focusFirst('dead');
  };
  $('btn-retry').addEventListener('click', () => startNew(curSlot));
  $('btn-dead-menu').addEventListener('click', () => M.showTitle());

  // ── Wiring ───────────────────────────────────────────────────────────────
  function bindList(list, screenId, acts) {
    list.querySelectorAll('.mi').forEach((el) => {
      el.addEventListener('mouseenter', () => { if (!el.disabled) setSel($('screen-' + screenId), el); });
      el.addEventListener('click', () => { if (!el.disabled) stampAt(el, () => acts[el.dataset.act]()); });
    });
  }
  bindList($('menu-list'), 'title', ACT);
  bindList($('pause-list'), 'pause', PACT);
  document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', back));

  window.addEventListener('keydown', (e) => {
    if (rebinding) { // Employee Handbook: next key becomes the binding (Esc cancels)
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code !== 'Escape') { for (const k in S.keys) if (S.keys[k] === e.code) S.keys[k] = S.keys[rebinding]; S.keys[rebinding] = e.code; saveSettings(); DD.audio.play('stamp'); }
      rebinding = null; renderHandbook(); return;
    }
    const cur = DD.ui.current();
    if (cur === 'title' && menuKeys(e, 'title', $('menu-list'), (a) => ACT[a]())) { e.preventDefault(); return; }
    if (cur === 'pause' && e.code !== 'Escape' && e.code !== 'KeyP' && menuKeys(e, 'pause', $('pause-list'), (a) => PACT[a]())) { e.preventDefault(); return; }
    if (cur === 'slots' && /^Digit[1-3]$/.test(e.code)) { const el = $('slot-cards').querySelectorAll('.slot')[+e.code.slice(5) - 1]; if (el) el.click(); return; }
    if (cur === 'dead' && e.code === 'Enter') { e.preventDefault(); startNew(curSlot); return; }
    if (cur === 'clockout' && e.code === 'Enter') { e.preventDefault(); M.showTitle(); return; }
    if (e.code === 'Escape' && cur && ['slots', 'handbook', 'files', 'inventory', 'runreview', 'confirm'].indexOf(cur) >= 0) { e.stopImmediatePropagation(); back(); }
  }, true);

  M.boot = function () {
    $('stamp-img').src = art('stamp'); $('ic-dice').src = art('dice');
    $('hud-portrait').src = art('portrait'); $('ic-q').src = art('stapler'); $('ic-e').src = art('postertube');
    applySettings(); M.showTitle();
  };
  M.hideStamp = hideStamp;
})();
