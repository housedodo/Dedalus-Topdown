/* menus.js — the front end: title screen + main menu, save slots (time cards), Employee Handbook (options),
 * Personnel Files (meta progression + collection), Clock Out, pause folder, Terminated notice.
 *
 * Game-state machine (main.js owns the in-run part):
 *   title ─START SHIFT─▶ slots ─pick─▶ run ⇄ paused ─resign─▶ title
 *     │                                 run ─exit─▶ reward(Performance Review) ─▶ [shop] ─▶ blueprint ─▶ run
 *     ├─RESUME WORK─▶ slots ─pick─▶ run (restored at the start of the saved floor)
 *     ├─HANDBOOK / PERSONNEL FILES─▶ back to title
 *     └─CLOCK OUT─▶ clockout ─CLOCK BACK IN─▶ title
 *   START SHIFT / CLOCK BACK IN ─▶ Sub-Basement Mailroom (hub.js, G.phase 'hub') ─freight elevator─▶ floor 1
 *   run ─death─▶ dead (EXIT INTERVIEW: severance + commendations banked) ─▶ Mailroom (same slot) | Personnel File | title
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
    // a corrupt or wrong-shaped record falls back to the default instead of bricking boot
    get(k, def) {
      try {
        const v = JSON.parse(localStorage.getItem(k));
        if (v == null || typeof v !== typeof def || Array.isArray(v) !== Array.isArray(def)) return def;
        return v;
      } catch (e) { return def; }
    },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: session-only */ } },
  };
  const pad = (n, w) => String(Math.max(0, Math.floor(n))).padStart(w, '0');
  const mmss = (t) => pad(t / 60, 2) + ':' + pad(t % 60, 2);

  // ── Settings (Employee Handbook) ─────────────────────────────────────────
  const DEFAULTS = { master: 0.8, music: 0.55, sfx: 1, ui: 0.8, scale: 'auto', crt: true, keys: null };
  const S = (DD.settings = Object.assign({}, DEFAULTS, store.get('dyscorp.settings', {})));
  for (const k of ['master', 'music', 'sfx', 'ui']) if (typeof S[k] !== 'number' || !isFinite(S[k])) S[k] = DEFAULTS[k];
  S.scale = S.scale === 'auto' || typeof S.scale === 'number' ? S.scale : 'auto';
  S.keys = Object.assign({}, DD.input.defaultKeys, S.keys && typeof S.keys === 'object' ? S.keys : {});
  function saveSettings() { store.set('dyscorp.settings', S); applySettings(); }
  function applySettings() { $('stage').classList.toggle('crt', !!S.crt); if (DD.render.resize) DD.render.resize(); }

  // ── Meta progression (Personnel Files) ───────────────────────────────────
  // career ledger: severance + commendations are the persistent currencies (hub.js spends them)
  const meta = Object.assign({ bank: 0, perks: {}, seen: {}, picked: {}, severance: 0, commend: 0, upg: {}, starters: {}, starter: 'posterClub', stevie: {}, itOwned: {}, itOn: {}, record: { shifts: 0, best: 0, tickets: 0, budget: 0, vp: 0, bosses: 0 } }, store.get('dyscorp.meta', {}));
  if (!meta.migrated) { // old ticket bank → severance, old perks → the matching Severance Desk upgrades
    meta.severance += meta.bank * 2; meta.bank = 0;
    const map = { chair: 'dental', sneakers: 'shoes', expense: 'expense', card: 'cards' };
    for (const k in meta.perks) if (map[k]) meta.upg[map[k]] = Math.max(meta.upg[map[k]] || 0, meta.perks[k]);
    meta.perks = {}; meta.migrated = 1;
  }
  for (const k of ['perks', 'seen', 'picked', 'upg', 'starters', 'stevie', 'itOwned', 'itOn', 'record']) if (!meta[k] || typeof meta[k] !== 'object') meta[k] = k === 'record' ? { shifts: 0, best: 0, tickets: 0, budget: 0, vp: 0, bosses: 0 } : {};
  for (const k of ['bank', 'severance', 'commend']) if (typeof meta[k] !== 'number' || !isFinite(meta[k])) meta[k] = 0;
  meta.record.bosses = meta.record.bosses || 0; meta.record.floors = meta.record.floors || 0; // lifetime floors cleared → job title
  meta.memos = meta.memos || {}; meta.variants = meta.variants || {}; meta.variantOn = meta.variantOn || {};
  const saveMeta = () => store.set('dyscorp.meta', meta);
  saveMeta();
  M.meta = meta; M.saveMeta = saveMeta;
  M.noteSeen = (id) => { if (!meta.seen[id]) { meta.seen[id] = 1; saveMeta(); } };
  M.notePicked = (id) => { meta.picked[id] = (meta.picked[id] || 0) + 1; saveMeta(); };

  // ── Save slots (punch-card time cards) ───────────────────────────────────
  const slots = store.get('dyscorp.slots', [null, null, null]).slice(0, 3).map((x) => (x && x.run && typeof x.run === 'object' && Array.isArray(x.run.boons) ? x : null));
  while (slots.length < 3) slots.push(null);
  let curSlot = 0;
  const saveSlots = () => store.set('dyscorp.slots', slots);
  M.autosave = function () { // called at the start of every floor
    const g = G(), p = P(); if (g.state === 'title' || p.dead) return;
    slots[curSlot] = { run: { floorN: g.floorN, heat: g.heat, bp: g.bp.id, boons: p.boons.map((b) => b.id), hp: p.hp, bonusHp: p.bonusHp || 0, donuts: p.donuts || 0, lunches: p.lunches || 0, phase: g.phase === 'breakroom' ? 'breakroom' : 'floor', sev: p.sev, weapon: D().weapon, utility: D().utility, kills: g.runStats.kills, sevTotal: g.runStats.sev, bosses: g.runStats.bosses || 0, underPar: g.runStats.underPar || 0, time: g.time,
      redTape: (p.redTape || []).map((r) => ({ id: r.id, left: r.left })), mods: g.mods || [], reward: g.reward || null, look: DD.render.look }, stamp: Date.now() };
    saveSlots();
  };
  function slotLabel(i) {
    const s = slots[i];
    if (!s || !s.run) return { name: 'SHIFT ' + (i + 1), sub: 'NEW WORKER', empty: true };
    const fl = D().floors[(s.run.floorN - 1) % D().floors.length];
    return { name: 'SHIFT ' + (i + 1), sub: (s.run.phase === 'breakroom' ? 'LUNCH · ' : '') + 'FLOOR ' + s.run.floorN + ' · ' + fl.name.toUpperCase() + ' · $' + s.run.sev + ' · ' + mmss(s.run.time) };
  }
  // the ID-card photo follows the employee: generated from their sheet (src/players.js), the painted one otherwise
  const faceOf = (look) => { const a = DD.render.lookArt(look || 'male'); return (a && a.face) || art('portrait'); };
  function showFace() { $('hud-portrait').src = faceOf(DD.render.look); }
  function slotHtml(i, big) {
    const L = slotLabel(i);
    return '<button class="slot" data-slot="' + i + '"><span class="face">' + (L.empty ? '' : '<img src="' + faceOf(slots[i].run.look) + '" alt="">') + '</span>' +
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
      if (mode === 'resume' && !has) { stampAt(el, () => openPick(i)); return; }
      if (mode === 'start' && has) { confirm('OVERWRITE TIME CARD', 'Shift ' + (i + 1) + ' has a run in progress. Punch a new card over it?', () => openPick(i)); return; }
      stampAt(el, () => (has && mode === 'resume' ? resume(i) : openPick(i)));
    }));
  }
  // a new shift starts in the Mailroom; the freight elevator there calls hub.leave → newRun → applyCareer → onShiftStart
  function startNew(i, look) {
    curSlot = i; stack.length = 0; slots[i] = null; saveSlots();
    if (look) DD.render.setLook(look); // a restart after a defeat keeps whoever was working
    showFace();
    DD.input.reset(); DD.hub.enter(); DD.audio.unlock(); DD.audio.play('ui');
  }
  // ── SELECT EMPLOYEE: picked for every new shift; the painted backdrop is the mockup with its cards emptied ──
  let pickSlot = 0, pickSel = 'male', pickRaf = 0;
  const pickLooks = () => Array.prototype.map.call(document.querySelectorAll('#screen-pick .pick-card'), (b) => b.dataset.look).filter((k) => DD.render.lookArt(k));
  const pickImgs = {};
  function pickLayout() {
    const geo = DD.uiArt.select_geo, pc = (v, of) => (100 * v / of) + '%';
    $('pick-bg').src = art('select_bg'); $('pick-hand').src = art('select_hand');
    document.querySelectorAll('#screen-pick .pick-card').forEach((b) => {
      const g = geo.cards[b.dataset.look]; if (!g) { b.style.display = 'none'; return; }
      const [x0, y0, x1, y1] = g.card, [sx0, sy0, sx1, sy1] = g.screen, cv = b.querySelector('canvas');
      Object.assign(b.style, { left: pc(x0, geo.w), top: pc(y0, geo.h), width: pc(x1 - x0, geo.w), height: pc(y1 - y0, geo.h) });
      Object.assign(cv.style, { left: pc(sx0 - x0, x1 - x0), top: pc(sy0 - y0, y1 - y0), width: pc(sx1 - sx0, x1 - x0), height: pc(sy1 - sy0, y1 - y0) });
      cv.width = sx1 - sx0; cv.height = sy1 - sy0;
      const a = DD.render.lookArt(b.dataset.look);
      if (a && a.portrait && !pickImgs[b.dataset.look]) { const im = new Image(); im.src = a.portrait.src; pickImgs[b.dataset.look] = im; }
    });
  }
  function pickSelect(k) {
    if (!DD.render.lookArt(k)) return; pickSel = k;
    const geo = DD.uiArt.select_geo, h = geo.hand, g = geo.cards[k], dx = g.card[0] - geo.cards.male.card[0];
    document.querySelectorAll('#screen-pick .pick-card').forEach((b) => b.classList.toggle('sel', b.dataset.look === k));
    Object.assign($('pick-hand').style, { left: (100 * (h.x + dx) / geo.w) + '%', top: (100 * h.y / geo.h) + '%', width: (100 * h.w / geo.w) + '%' });
  }
  function pickDraw(T) { // idle portraits: feet where the mockup stood them, a soft floor shadow, 8 fps breathing
    document.querySelectorAll('#screen-pick .pick-card').forEach((b) => {
      const k = b.dataset.look, a = DD.render.lookArt(k), im = pickImgs[k], cv = b.querySelector('canvas'), c = cv.getContext('2d');
      c.clearRect(0, 0, cv.width, cv.height); if (!a || !a.portrait || !im || !im.complete) return;
      const p = a.portrait, s = (cv.height * 0.83) / p.h, f = Math.floor(T / 125) % p.n, w = p.w * s, h = p.h * s, fx = cv.width / 2, fy = cv.height * 0.92;
      c.imageSmoothingEnabled = false;
      c.fillStyle = 'rgba(10, 16, 26, .35)'; c.beginPath(); c.ellipse(fx, fy - 2, w * 0.42, h * 0.035, 0, 0, Math.PI * 2); c.fill();
      c.drawImage(im, f * p.w, 0, p.w, p.h, Math.round(fx - w / 2), Math.round(fy - h), Math.round(w), Math.round(h));
    });
    if (DD.ui.current() === 'pick') pickRaf = requestAnimationFrame(pickDraw);
  }
  function openPick(i) {
    pickSlot = i; const L = pickLooks();
    if (L.length < 2) { startNew(i, L[0]); return; }
    stack.length = 0; pickLayout(); pickSelect(L.indexOf(meta.look) >= 0 ? meta.look : L[0]);
    push('pick'); cancelAnimationFrame(pickRaf); pickRaf = requestAnimationFrame(pickDraw);
  }
  function pickConfirm() {
    meta.look = pickSel; saveMeta(); DD.audio.play('stamp');
    startNew(pickSlot, pickSel);
  }
  function pickKeys(e) {
    const L = pickLooks(), i = L.indexOf(pickSel);
    if (/^(ArrowLeft|KeyA|ArrowRight|KeyD|Tab)$/.test(e.code)) { pickSelect(L[(i + (/Left|KeyA/.test(e.code) ? L.length - 1 : 1)) % L.length]); DD.audio.play('ui'); return true; }
    if (e.code === 'Enter' || e.code === 'Space') { pickConfirm(); return true; }
    if (e.code === 'Escape') { back(); return true; }
    return false;
  }
  document.querySelectorAll('#screen-pick .pick-card').forEach((b) => {
    b.addEventListener('mouseenter', () => { if (pickSel !== b.dataset.look) { pickSelect(b.dataset.look); DD.audio.play('ui'); } });
    b.addEventListener('click', () => { pickSelect(b.dataset.look); pickConfirm(); });
  });
  M.openPick = openPick;

  M.onShiftStart = function () { meta.record.shifts++; saveMeta(); M.autosave(); };
  function resume(i) {
    const r = slots[i] && slots[i].run; if (!r) return; curSlot = i; stack.length = 0;
    DD.render.setLook(r.look || 'male'); showFace();
    const g = G(), p = P(), Dd = D();
    p.bonusHp = r.bonusHp; p.donuts = r.donuts || 0; p.lunches = r.lunches || 0; p.reset(); DD.fx.reset(); DD.input.reset();
    p.perkMods = DD.hub.careerMods().mods;
    const extra = DD.sideroom.allPerks().concat(DD.sys.allDuoCards()); // closet perks, exploits, combo upgrades
    DD.sys.newRun(); g.next = r.phase === 'breakroom' ? null : r.reward || null; // the floor resumes with the reward it was rolled with
    const vo = {}; for (const w in meta.variantOn) if (meta.variantOn[w] && meta.variants[meta.variantOn[w]] && DD.hub.rankOk(1)) vo[w] = meta.variantOn[w]; Dd.variantOn = vo;
    for (const id of r.boons) { const b = Dd.boons.find((x) => x.id === id) || extra.find((x) => x.id === id); if (b) p.boons.push(b); }
    const rts = Dd.sideRooms.server.redTape; p.redTape = (r.redTape || []).map((x) => { const t = rts.find((y) => y.id === x.id); return t && Object.assign({}, t, { left: x.left }); }).filter(Boolean);
    const its = Dd.career.it.filter((x) => (r.mods || []).indexOf(x.id) >= 0);
    g.modThreat = its.reduce((a, x) => a + (x.threat || 0), 0); g.parMul = its.reduce((a, x) => a * (x.par || 1), 1);
    g.bossHpMul = its.reduce((a, x) => a + (x.bossHp || 0), 0); g.modSev = its.reduce((a, x) => a + (x.sev || 0), 0); g.mods = its.map((x) => x.id);
    p.recompute(); p.hp = Math.min(p.maxHp, r.hp); p.sev = r.sev;
    Dd.weapon = Dd.weaponAlias[r.weapon] || (Dd.weapons[r.weapon] ? r.weapon : 'posterClub'); Dd.utility = Dd.utilities[r.utility] ? r.utility : 'stapler'; g.floorN = r.floorN; g.heat = r.heat; g.bp = Dd.blueprints.find((b) => b.id === r.bp) || Dd.blueprints[0];
    g.time = r.time; g.timeScale = 1; g.runStats = { kills: r.kills, sev: r.sevTotal, bosses: r.bosses || 0, underPar: r.underPar || 0 };
    if (r.phase === 'breakroom' && DD.breakroom) DD.breakroom.enter(); else g.loadFloor(true);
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
    files: () => openFiles('career'),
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
    it_help: 'IT Help Desk. Headset on, coffee in hand. Whips a tangle of patch cables at anyone who files a ticket in person.',
    it_clerk: 'Server Closet Clerk. Throws retired CRT monitors from range. Keep moving sideways.',
    it_admin: 'Sysadmin. Slow, sturdy, ends arguments with a keyboard slam that leaves keys everywhere.',
    it_audit: 'IT Compliance. Scans you from across the room, then stamps an ACCESS DENIED zone that slows you down. Step out early.',
    it_cio: 'CIO Sterling. Laptop by day, briefcase full of hardware by night. Charges, swings wide, and shrugs off light hits.',
    vp: 'Executive floor. Charges through desks, swings wide, and radios Security when it goes badly.',
    linda: 'Floor 1 manager. Head of Reception. Fights from behind her desk: alarm bell for interns, file volleys, ducks for cover. At half health she vaults the counter: megaphone blasts, paper cyclone, briefcase charge.',
    gary: 'Floor 2 manager. Regional Facilities. Rides a floor buffer that leaves wet floor behind, swings a pipe wrench, throws caution signs.',
    kane: 'Floor 3 manager. Director of HR. Megaphone shoves, points the HR staff at you, drops binders that ripple outward.',
    sterling: 'Floor 4 manager. VP of Hunting. Shoulder-charges into walls, ground-slams, spins. Calls Security when it turns against him.',
  };
  let filesTab = 'career';
  function openFiles(tab) { filesTab = tab; renderFiles(); push('files'); }
  function renderFiles() {
    $('files-tabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.tab === filesTab));
    $('files-bank').textContent = 'SEVERANCE: $' + meta.severance + ' · COMMENDATIONS: ' + meta.commend + ' ★ · Spend them at the desks in the Sub-Basement Mailroom.';
    const Dd = D(); let h = '';
    if (filesTab === 'career') { // read-only: the Mailroom desks are where it is spent
      const C = Dd.career, row = (icon, name, desc, tag, on) => '<div class="fcard' + (on ? '' : ' locked') + '">' + (icon ? '<img src="' + art(icon) + '" alt="">' : '') + '<h5>' + esc(name) + ' <span class="tag-lvl">' + tag + '</span></h5>' + esc(desc) + '</div>';
      h = '<div class="filegrid">' + C.upgrades.map((u) => row(u.icon, u.name, u.desc, (meta.upg[u.id] || 0) + '/' + u.max, meta.upg[u.id])).join('') +
        C.starters.map((s) => { const w = Dd.weapons[s.id]; return w ? row(w.icon, w.name, 'Starting primary (Commendation Board).', meta.starter === s.id ? 'EQUIPPED' : s.cost === 0 || meta.starters[s.id] ? 'OWNED' : s.cost + ' ★', s.cost === 0 || meta.starters[s.id]) : ''; }).join('') +
        C.stevie.map((s) => row(s.icon, s.name, s.desc, meta.stevie[s.id] ? 'ON MENU' : '$' + s.cost, meta.stevie[s.id])).join('') +
        C.it.map((x) => row('keycard', x.name, x.desc, meta.itOwned[x.id] ? (meta.itOn[x.id] ? 'ACTIVE' : 'OFF') : x.cost + ' ★', meta.itOwned[x.id])).join('') + '</div>';
    } else if (filesTab === 'staff') {
      h = '<div class="filegrid">' + Object.keys(DOSSIER).map((id) => {
        const e = Dd.enemies[id], seen = meta.seen[id];
        return '<div class="fcard' + (seen ? '' : ' locked') + '"><h5>' + (seen ? esc(e.name) : 'CLASSIFIED') + '</h5>' +
          (seen ? '<span class="lk">' + esc(e.role).toUpperCase() + ' · ' + e.hp + ' HP · $' + e.sev + '</span>' + esc(DOSSIER[id]) : '<span class="lk">Meet this employee on shift to open the file.</span>') + '</div>';
      }).join('') + '</div>';
    } else if (filesTab === 'benefits') {
      h = '<div class="filegrid">' + Dd.boons.concat(DD.sys.allDuoCards()).map((b) => {
        const n = meta.picked[b.id] || 0, line = Dd.benefits[b.benefit];
        return '<div class="fcard' + (n ? '' : ' locked') + '"><img src="' + art(b.icon) + '" alt=""><h5>' + (n ? esc(b.name) : '???') + '</h5><span class="lk" style="color:' + line.trim + '">' + line.label.toUpperCase() + ' · ' + b.rarity.toUpperCase() + '</span>' + (n ? esc(b.desc) + '<span class="lk">Signed ' + n + 'x</span>' : 'Not yet offered at a review.') + '</div>';
      }).join('') + '</div>';
    } else {
      const r = meta.record;
      const C = Dd.career, read = C.memos.filter((m) => meta.memos[m.id]);
      h = '<div class="ledger">' + [['Job title', DD.sys.rankLine()], ['Floors cleared (all time)', r.floors || 0], ['Memos on file', read.length + ' / ' + C.memos.length], ['Shifts worked', r.shifts], ['Highest floor reached', r.best], ['Tickets solved (all time)', r.tickets], ['Budget earned (all time)', '$' + r.budget], ['Managers let go', r.bosses], ['Severance on file', '$' + meta.severance], ['Commendations', meta.commend + ' ★']].map((x) => '<div><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>').join('') + '</div>' +
        '<div class="filegrid">' + C.ranks.map((k, i) => '<div class="fcard' + (DD.sys.rankIdx() >= i ? '' : ' locked') + '"><h5>' + esc(k.name) + ' <span class="tag-lvl">' + k.floors + ' floors</span></h5>' + esc(k.unlock || 'A nicer nameplate.') + '</div>').join('') +
        C.memos.map((m) => '<div class="fcard' + (meta.memos[m.id] ? '' : ' locked') + '"><h5>' + (meta.memos[m.id] ? 'MEMO: ' + esc(m.title) : 'MEMO: ???') + '</h5>' + (meta.memos[m.id] ? esc(m.text) : 'Not found yet. Memos turn up on the carpet.') + '</div>').join('') + '</div>';
    }
    $('files-body').innerHTML = h;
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
    resign: () => confirm('RESIGN', 'Resign and return to the main menu? The shift ends and its severance is banked.', () => { endShift(false); M.showTitle(); }),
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
    const g = G(), p = P();
    const rows = [['Floor', g.floorN + ' · ' + D().floors[(g.floorN - 1) % D().floors.length].name], ['Time worked', mmss(g.time)], ['Health', Math.ceil(p.hp) + ' / ' + p.maxHp], ['Budget', '$' + p.sev], ['Tickets this floor', (g.floorKills || 0) + ' / ' + (g.ticketGoal || 0)], ['Tickets this shift', g.runStats.kills], ['Overtime clause', 'Heat ' + g.heat], ['Benefits signed', p.boons.length]];
    $('ledger').innerHTML = rows.map((x) => '<div><span>' + esc(x[0]) + '</span><b>' + esc(x[1]) + '</b></div>').join('');
  }

  // ── Shift end: Terminated / resign ───────────────────────────────────────
  function endShift() { // pays the Exit Interview into the ledger; returns the payout
    const g = G(), r = meta.record;
    if (g.phase === 'hub') return { severance: 0, commend: 0, floors: 0, bosses: 0 }; // quitting from the mailroom pays nothing
    const pay = DD.hub.payout(); DD.hub.bank(pay);
    const before = DD.sys.rankIdx(); r.floors = (r.floors || 0) + pay.floors; const after = DD.sys.rankIdx();
    pay.promoted = after > before ? D().career.ranks[after] : null;
    r.tickets += g.runStats.kills; r.budget += g.runStats.sev; r.best = Math.max(r.best, g.floorN); r.bosses += g.runStats.bosses || 0; saveMeta();
    slots[curSlot] = null; saveSlots();
    return pay;
  }
  M.onVpDown = () => { meta.record.vp++; saveMeta(); };
  M.onWin = function () { // floor 4's exit: the shift is over and you still work here
    M.onDeath(true);
  };
  M.onDeath = function (won) {
    const g = G(), pay = endShift();
    $('ei-title').textContent = won ? (g.runStats.cashed ? 'EXIT INTERVIEW — CASHED OUT' : 'EXIT INTERVIEW — SHIFT COMPLETE') : 'EXIT INTERVIEW — TERMINATED!';
    $('ei-won').firstElementChild.nextElementSibling.textContent = g.runStats.cashed ? 'Golden parachute deployed. The suite is somebody else\'s problem now. See you never.' : 'Eight floors, eight managers, one shift. Nobody noticed. See you tomorrow at nine.'; $('term-img').hidden = !!won; $('ei-won').hidden = !won; // no FIRED stamp on a win
    $('term-img').src = art('fired'); $('ei-face').src = won ? $('hud-portrait').src : art('severed'); // a win keeps the plain ID photo $('ei-cash').src = art('cash'); $('ei-medal').src = art('medal');
    const fl = D().floors[(g.floorN - 1) % D().floors.length];
    $('dead-stats').innerHTML = [[won ? 'FLOORS CLEARED' : 'FLOOR REACHED', String(won && g.runStats.cashed ? g.floorN - 1 : g.floorN)], ['LAST FLOOR', fl.name.toUpperCase()], ['TICKETS SOLVED', g.runStats.kills], ['MANAGERS LET GO', g.runStats.bosses || 0], ['FLOORS UNDER PAR', g.runStats.underPar || 0], ['BUDGET EARNED', '$' + g.runStats.sev], ['TIME WORKED', mmss(g.time)], ['JOB TITLE', pay.promoted ? 'PROMOTED: ' + pay.promoted.name.toUpperCase() : DD.sys.rank().name.toUpperCase()]].concat(pay.promoted && pay.promoted.unlock ? [['UNLOCKED', pay.promoted.unlock.toUpperCase()]] : []).map((x) => '<div><span>' + x[0] + '</span><b>' + esc(x[1]) + '</b></div>').join('');
    $('ei-sev').textContent = '+$' + pay.severance; $('ei-com').textContent = '+' + pay.commend + ' ★';
    $('ei-bank').textContent = 'ON FILE: $' + meta.severance + ' SEVERANCE · ' + meta.commend + ' ★ COMMENDATIONS';
    stack.length = 0; DD.ui.show('dead'); DD.audio.play('stamp'); focusFirst('dead');
  };
  $('btn-retry').addEventListener('click', () => startNew(curSlot));
  $('btn-files').addEventListener('click', () => openFiles('career'));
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
    if (cur === 'pick' && pickKeys(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (cur === 'title' && menuKeys(e, 'title', $('menu-list'), (a) => ACT[a]())) { e.preventDefault(); return; }
    if (cur === 'pause' && e.code !== 'Escape' && e.code !== 'KeyP' && menuKeys(e, 'pause', $('pause-list'), (a) => PACT[a]())) { e.preventDefault(); return; }
    if (cur === 'slots' && /^Digit[1-3]$/.test(e.code)) { const el = $('slot-cards').querySelectorAll('.slot')[+e.code.slice(5) - 1]; if (el) el.click(); return; }
    if (cur === 'dead' && e.code === 'Enter') { e.preventDefault(); startNew(curSlot); return; }
    if (cur === 'clockout' && e.code === 'Enter') { e.preventDefault(); M.showTitle(); return; }
    if (e.code === 'Escape' && cur && ['slots', 'handbook', 'files', 'inventory', 'runreview', 'confirm'].indexOf(cur) >= 0) { e.stopImmediatePropagation(); back(); }
  }, true);

  M.boot = function () {
    $('stamp-img').src = art('stamp'); $('ic-dice').src = art('dice');
    showFace(); $('ic-q').src = art('stapler'); $('ic-e').src = art('postertube');
    applySettings(); M.showTitle();
  };
  M.hideStamp = hideStamp;
})();
