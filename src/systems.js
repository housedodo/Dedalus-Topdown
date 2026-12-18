/* systems.js — the run-shaping systems layered on top of combat (DD.sys). Data lives in data.js; this file is rules + a
 * little drawing (render.js calls S.drawGround / S.drawTop / S.drawEnemy).
 *
 *   Close Call          dash through a hit: slow-mo beat, +1 dash charge back (combat.hurtPlayer → S.closeCall)
 *   Department statuses (combat.playerHit → S.preHit / S.onHit, enemies splat → S.onSlam)
 *     HR  Written Up → 4 stacks = Terminated      IT  Packet Loss: hits jump to nearby enemies
 *     Facilities  Slam into furniture             Finance  Interest: Budget held → damage; crits / kills pay
 *     Legal  On Hold (stun), reflect, counters
 *   Combo upgrades (duos) for owning two departments; offered in Performance Reviews (S.rollReview)
 *   Floor reward + room type: rolled onto each Facilities card, shown over the exit door
 *     rooms: standard / All-Hands Meeting (outlast 40s) / Fire Drill (exit within 15s) / Surprise Audit (no damage)
 *   Stay Late: [F] at the open exit → one more wave, +1 upgrade +$40
 *   Fire alarm: [F] on a wall → sprinklers: everyone slowed, the carpet gets wet
 *   Elites: Middle Manager (aura), Protected by Policy (light hits bounce), Remote Worker (teleports)
 *   Memos: a sheet on the carpet, [F] to read, filed in Personnel Files
 *   Career: ranks from lifetime floors, weapon variants (P.weapon merges them), Quarterly Targets gating (hub.js)
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const S = (DD.sys = { zaps: [], drops: [], alarm: null, memo: null, ccT: -9, stay: null, meet: null, drill: null, auditOk: true, sprinkT: 0 });
  const D = () => DD.DATA, G = () => DD.game, P = () => DD.player, ST = () => DD.player.stats;
  const mods = () => G().mods || [];
  const meta = () => (DD.menus && DD.menus.meta) || { record: {} };
  const pay = (n, x, y, txt) => { if (!n) return; const Pl = P(); Pl.sev += n; G().runStats.sev += n; DD.fx.float(x, y - 0.4, '+$' + n + (txt ? ' ' + txt : ''), '#9be08a', 13); };
  const others = (e, r) => DD.enemies.list.filter((t) => t !== e && !t.dead && t.spawnT <= 0 && Math.hypot(t.x - e.x, t.y - e.y) < r).sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y));

  // ── career: ranks ────────────────────────────────────────────────────────
  S.rankIdx = function (floors) {
    const R = D().career.ranks, f = floors === undefined ? (meta().record.floors || 0) : floors; let i = 0;
    for (let k = 0; k < R.length; k++) if (f >= R[k].floors) i = k;
    return i;
  };
  S.rank = (floors) => D().career.ranks[S.rankIdx(floors)];
  S.rankLine = function () {
    const R = D().career.ranks, i = S.rankIdx(), f = meta().record.floors || 0, nx = R[i + 1];
    return R[i].name + (nx ? ' · ' + (nx.floors - f) + ' floor' + (nx.floors - f === 1 ? '' : 's') + ' to ' + nx.name : ' · top of the org chart');
  };

  // ── weapon variants (Commendation Board) ─────────────────────────────────
  const VC = {};
  S.variant = (weaponId) => { const on = D().variantOn || {}, id = on[weaponId]; return id ? D().career.variants.find((v) => v.id === id && v.weapon === weaponId) : null; };
  S.applyVariant = function (w, weaponId) {
    const v = S.variant(weaponId); if (!v) return w;
    const key = weaponId + ':' + v.id; if (VC[key] && VC[key].src === w) return VC[key].w;
    const frame = (f) => {
      const o = Object.assign({}, f);
      for (const k in v.mul || {}) if (typeof o[k] === 'number') o[k] *= v.mul[k];
      for (const k in v.add || {}) if (typeof o[k] === 'number' && (k !== 'ticks' || o[k] > 1)) o[k] += v.add[k];
      if (v.sweet && o.sweet) o.sweet = Object.assign({}, o.sweet, { mul: o.sweet.mul * (1 + v.sweet) });
      return o;
    };
    const out = Object.assign({}, w, { name: v.name, variant: v.id, light: w.light.map(frame), heavy: frame(w.heavy) });
    if (w.guard && v.guard) out.guard = Object.assign({}, w.guard, { perfect: w.guard.perfect * (v.guard.perfectMul || 1), counterMul: w.guard.counterMul + (v.guard.counterAdd || 0) });
    VC[key] = { src: w, w: out };
    return out;
  };

  // ── per-run / per-floor state ────────────────────────────────────────────
  S.newRun = function () { G().next = null; G().bonusPicks = 0; S.reset(); };
  S.reset = function () { S.zaps.length = 0; S.drops.length = 0; S.alarm = null; S.memo = null; S.stay = null; S.meet = null; S.drill = null; S.auditOk = true; S.sprinkT = 0; };

  // the reward + room type of a floor (Facilities cards preview them; the exit door shows the reward)
  const DEPTS = () => Object.keys(D().departments);
  S.duoReady = () => { const c = P().tagCounts || {}; return DEPTS().filter((d) => c[d] > 0).length >= 2 && S.duoPool().length > 0; };
  S.rollNext = function (floorN) {
    const R = D().floorRewards.filter((r) => !r.needDuo || S.duoReady());
    const reward = floorN <= 1 ? R.find((r) => r.id === 'dept') : DD.weighted(R.map((r) => [r, r.w]));
    const RT = D().roomTypes;
    let room = floorN <= 1 ? 'standard' : DD.weighted(Object.keys(RT).map((k) => [k, RT[k].w]));
    if (mods().indexOf('meetings') >= 0) room = 'meeting'; // Quarterly Target: Back-to-Back Meetings
    return { reward: reward.id, dept: DD.pick(DEPTS()), room };
  };
  S.rewardInfo = function (n) {
    const r = D().floorRewards.find((x) => x.id === n.reward) || D().floorRewards[0], dp = D().departments[n.dept];
    if (r.id === 'dept') return { icon: dp.icon, color: dp.color, name: dp.name + ' review', desc: r.desc.replace('{dept}', dp.name) };
    return { icon: r.icon, color: r.id === 'budget' ? '#9be08a' : r.id === 'health' ? '#ff8a7a' : '#ffe066', name: r.label, desc: r.desc };
  };
  S.roomInfo = (n) => D().roomTypes[n.room] || D().roomTypes.standard;

  S.onFloorLoad = function () {
    if (ST().floorCash > 0) pay(ST().floorCash, P().x, P().y, 'EXPENSE ACCOUNT'); // Expense Account // after planExit + side doors, before the ground is baked (reserves the alarm's wall spot)
    const Gm = G(), W = DD.world;
    S.reset();
    Gm.reward = Gm.next || S.rollNext(Gm.floorN); Gm.next = null;
    if (Gm.reward.room === 'meeting') S.meet = { left: D().roomTypes.meeting.time, on: false };
    if (mods().indexOf('beans') >= 0) for (const o of W.obstacles) if (o.kind === 'coffee' || o.coffee) o.charges = 0; // Coffee Shortage
    planAlarm(); planMemo();
    const rm = S.roomInfo(Gm.reward);
    if (Gm.reward.room !== 'standard') setTimeout(() => { if (Gm.state === 'run' && Gm.phase === 'floor') DD.ui.banner(rm.name.toUpperCase(), rm.desc, 2600, true); }, 2700);
  };
  function planAlarm() {
    const W = DD.world, cfg = D().fireAlarm, fix = W.def.spots && W.def.spots.alarm;
    if (fix) { S.alarm = { wall: fix.wall, t: fix.t, x: fix.wall === 'a' ? fix.t : 2.05, y: fix.wall === 'a' ? 2.05 : fix.t, used: false, cfg }; return; }
    if (W.def.spots) return;
    for (let i = 0; i < 60; i++) {
      const wall = DD.rand() < 0.5 ? 'a' : 'b', t = DD.rr(3, (wall === 'a' ? W.w : W.h) - 3);
      const x = wall === 'a' ? t : 2.05, y = wall === 'a' ? 2.05 : t, r = Object.assign({}, W.wallSpot(wall, t).rect, { side: true, alarm: true });
      r.x += r.w * 0.3; r.w *= 0.4; r.y += r.h * 0.3; r.h *= 0.4; // an alarm box is narrower than a door
      if (W.obstacles.some((o) => o.x < r.x + r.w && o.x + o.w > r.x && o.y < r.y + r.h && o.y + o.h > r.y)) continue;
      if (W.hitsObstacle(x, y, 0.5) || !W.wallLevel(wall, t)) continue;
      if (W.reserved.some((q) => q.x < r.x + r.w + 1 && q.x + q.w > r.x - 1 && q.y < r.y + r.h + 1 && q.y + q.h > r.y - 1)) continue; // clear of doors
      S.alarm = { wall, t, x, y, used: false, cfg }; W.reserved.push(r); return;
    }
  }
  function planMemo() {
    const C = D().career, W = DD.world, Pl = P();
    if (DD.rand() > C.memoChance) return;
    const read = meta().memos || {}, unread = C.memos.filter((m) => !read[m.id]), m = DD.pick(unread.length ? unread : C.memos);
    for (let i = 0; i < 60; i++) {
      const p = W.randomFreePoint(0, 2, null), d = Math.hypot(p.x - Pl.x, p.y - Pl.y);
      if (d < 4 || W.hitsObstacle(p.x, p.y, 0.6) || W.elevAt(p.x, p.y) > 0) continue;
      S.memo = { id: m.id, x: p.x, y: p.y, rot: DD.rr(-0.5, 0.5) }; return;
    }
  }

  // ── Director hooks (main.js) ─────────────────────────────────────────────
  S.holdWaves = () => !!(S.meet && S.meet.left > 0); // All-Hands Meeting: the last wave repeats until the meeting ends
  S.waveLabel = function () {
    if (S.meet && S.meet.on && S.meet.left > 0) return 'All-Hands Meeting: ' + Math.ceil(S.meet.left) + 's';
    if (S.stay && S.stay.on) return 'Staying late';
    if (S.drill && S.drill.left > 0) return 'Fire drill: reach the exit ' + Math.ceil(S.drill.left) + 's';
    return null;
  };
  S.onExitOpen = function () { // G.placeExit, combat floors only
    const Gm = G(), Pl = P(), room = Gm.reward && Gm.reward.room;
    if (S.stay && S.stay.on) { // stayed late and survived it
      S.stay.on = false; S.stay.done = true; Gm.overtime = false; Gm.bonusPicks = (Gm.bonusPicks || 0) + 1;
      pay(D().stayLate.cash, Pl.x, Pl.y, 'OVERTIME PAY'); DD.fx.float(Pl.x, Pl.y - 1, '+1 UPGRADE', '#ffe066', 18);
      return;
    }
    if (S.stay) return;
    if (room === 'audit') {
      if (S.auditOk) { Gm.bonusPicks = (Gm.bonusPicks || 0) + 1; DD.fx.float(Pl.x, Pl.y - 1, 'AUDIT PASSED: +1 UPGRADE', '#ffe066', 18); DD.audio.play('pick'); }
      else DD.fx.float(Pl.x, Pl.y - 1, 'AUDIT FAILED', '#ff8a7a', 16);
    }
    if (room === 'firedrill') { S.drill = { left: D().roomTypes.firedrill.time }; DD.audio.play('alarm'); }
  };
  S.onExitReached = function () { // G.toReward, before the review
    const Gm = G(), Pl = P(), RT = D().roomTypes, r = Gm.reward;
    if (S.drill && S.drill.left > 0 && Gm.phase === 'floor') { pay(RT.firedrill.cash, Pl.x, Pl.y, 'DRILL BONUS'); Pl.hp = Math.min(Pl.maxHp, Pl.hp + RT.firedrill.heal); S.drill.left = 0; }
    if (r && r.reward === 'budget') pay(D().floorRewards.find((x) => x.id === 'budget').cash, Pl.x, Pl.y, 'BUDGET BONUS');
    if (r && r.reward === 'health') { const h = D().floorRewards.find((x) => x.id === 'health'); Pl.bonusHp = (Pl.bonusHp || 0) + h.maxHp; Pl.recompute(); Pl.hp = Math.min(Pl.maxHp, Pl.hp + h.heal); }
  };
  S.onPlayerHurt = function () {
    const Gm = G();
    if (Gm.phase === 'floor' && Gm.reward && Gm.reward.room === 'audit' && S.auditOk && !Gm.clockOff) { S.auditOk = false; DD.ui.banner('AUDIT FAILED', 'You took damage. No bonus upgrade this floor.', 1600, true); }
  };
  S.stayOn = () => !!(S.stay && S.stay.on);

  // ── Performance Review: department focus + combo upgrades ────────────────
  S.duoPool = function () {
    const c = P().tagCounts || {}, own = new Set(P().boons.map((b) => b.id));
    return D().duos.filter((d) => c[d.req[0]] > 0 && c[d.req[1]] > 0 && !own.has(d.id));
  };
  S.duoCard = (d) => ({ id: d.id, name: d.name, icon: d.icon, desc: d.desc, mods: d.mods, tag: 'Combo', benefit: 'combo', rarity: 'combo', slot: 'Combo Upgrade', req: d.req });
  S.allDuoCards = () => D().duos.map(S.duoCard);
  // reshape the three line cards: a department review swaps two of them for that department, a duo may take the third
  S.shapeReview = function (out, opts) {
    opts = opts || {};
    const own = new Set(P().boons.map((b) => b.id)), used = new Set(out.map((b) => b.id)), dept = opts.dept;
    if (dept) {
      const pool = D().boons.filter((b) => b.tag === dept && !own.has(b.id) && !used.has(b.id));
      for (let i = 0; i < 2 && pool.length; i++) { const b = pool.splice(Math.floor(DD.rand() * pool.length), 1)[0]; const k = out.findIndex((c) => c.tag !== dept); if (k >= 0) { used.delete(out[k].id); out[k] = b; } else if (out.length < 3) out.push(b); used.add(b.id); }
    }
    const duos = S.duoPool(), ch = S.rankIdx() >= 2 ? 0.55 : 0.4;
    if (duos.length && (opts.combo || DD.rand() < ch)) { const d = S.duoCard(DD.pick(duos)), k = out.length >= 3 ? 2 : out.length; out[k] = d; }
    return out;
  };

  // ── Close Call ───────────────────────────────────────────────────────────
  S.closeCall = function (fx, fy) {
    const Gm = G(), Pl = P(), cc = D().closeCall;
    if (Gm.time - S.ccT < cc.cd) return;
    S.ccT = Gm.time; Gm.slowT = Math.max(Gm.slowT || 0, cc.slow);
    Pl.charges = Math.min(Pl.maxCharges(), Pl.charges + cc.refund);
    DD.fx.float(Pl.x, Pl.y - 0.6, 'CLOSE CALL', '#7fe8ff', 18); DD.fx.ring(Pl.x, Pl.y, 0.3, 1.6, '#7fe8ff', 0.3, 3); DD.audio.play('block');
    S.onDefend(fx, fy);
  };
  S.onDefend = function () { // Close Call or perfect guard: Legal pays out
    const Pl = P(), St = ST();
    if (St.reflect > 0) S.reflectNear(Pl.x, Pl.y, 3.5);
    if (St.closePay > 0) { pay(St.closePay, Pl.x, Pl.y, 'BILLABLE'); if (Pl.hp < Pl.maxHp) { Pl.hp = Math.min(Pl.maxHp, Pl.hp + 1); DD.fx.heal(Pl.x, Pl.y, false); } }
  };
  S.reflect = function (p) { p.friendly = true; p.vx = -p.vx * 1.2; p.vy = -p.vy * 1.2; p.ang = Math.atan2(p.vy, p.vx); p.t = 0; p.hit = []; p.color = '#c9a2ff'; DD.fx.spark(p.x, p.y, '#c9a2ff', 4, 3, 0.2); };
  S.reflectNear = function (x, y, r) { let n = 0; for (const p of DD.combat.projs) if (!p.friendly && Math.hypot(p.x - x, p.y - y) < r) { S.reflect(p); n++; } if (n) DD.fx.float(x, y - 0.9, 'OBJECTION!', '#c9a2ff', 16); };

  // ── department statuses ──────────────────────────────────────────────────
  S.preHit = function (e, dmg, o) { // before damage: Interest, crit multiplier, crit pay
    const St = ST(), Pl = P();
    if (St.interest > 0) dmg *= 1 + Math.min(0.4, St.interest * Math.floor(Math.max(0, Pl.sev) / 10));
    if (St.lowHpDmg > 0 && Pl.hp <= Pl.maxHp / 2) dmg *= 1 + St.lowHpDmg; // Crunch Time
    if (St.opener > 0 && !e.opened && !o.chain && !o.term && !o.explosion) { e.opened = true; dmg += St.opener; DD.fx.float(e.x, e.y - 0.6, 'ZERO-DAY', '#7fd0ff', 14); } // Zero-Day Exploit
    if (St.crit > 0 && !o.chain && !o.term && DD.rand() < St.crit) { dmg *= 2 + (St.critMul || 0); o.crit = true; if (St.critPay > 0) pay(St.critPay, e.x, e.y); }
    return dmg;
  };
  S.onHit = function (e, o) {
    const St = ST();
    if (o.chain || o.term) return;
    let n = St.writeUp > 0 ? 1 : 0; if (o.heavy && St.writeUpHeavy > 0) n = 2;
    if (n) S.writeUp(e, n, 0);
    if (St.holdChance > 0 && !e.dead && DD.rand() < St.holdChance) S.hold(e, 1);
    if (St.execute > 0 && !e.dead && e.def.role !== 'Boss' && e.hp <= e.maxHp * St.execute) { // Hostile Takeover
      DD.fx.float(e.x, e.y - 0.5, 'ACQUIRED', '#9be08a', 16); DD.combat.damageEnemy(e, e.hp + 1, { term: true, kb: 0.3, ang: 0, poise: 3 }); return;
    }
    if (St.chainChance > 0 && DD.rand() < St.chainChance) S.chain(e);
  };
  S.writeUp = function (e, n, depth) {
    const St = ST(), Pl = P(); if (e.dead || !n) return;
    e.writeUps = (e.writeUps || 0) + n; e.writeT = 6;
    if (St.writeSlow > 0) { e.slowT = Math.max(e.slowT, 2); e.slowAmt = Math.max(e.slowAmt, St.writeSlow); }
    if (e.writeUps < 4) return;
    e.writeUps = 0; // Terminated
    const x = e.x, y = e.y;
    DD.fx.sprite('stamp', x, y, 46, { life: 0.5, scale: 0.7, vz: 20, rot: -0.2 }); DD.fx.float(x, y - 0.5, 'TERMINATED', '#e8829e', 18); DD.audio.play('stamp');
    DD.combat.damageEnemy(e, Math.max(3, St.termDmg || 0), { term: true, kb: 0.6, ang: Math.atan2(y - Pl.y, x - Pl.x), poise: 3, stagger: 0.6, callout: 'thud' });
    if (St.termPay > 0) pay(St.termPay, x, y, 'SEVERANCE');
    if (St.termHeal > 0 && DD.rand() < St.termHeal && Pl.hp < Pl.maxHp) { Pl.hp = Math.min(Pl.maxHp, Pl.hp + 1); DD.fx.heal(Pl.x, Pl.y, false); }
    if (St.replyAll > 0 && depth < 2) for (const t of others(e, 5).slice(0, 2)) { S.zap(e, t, '#e8829e'); S.writeUp(t, 2, depth + 1); }
  };
  S.chain = function (e) {
    const St = ST(), n = Math.max(1, St.chainN || 1);
    for (const t of others(e, 3.6).slice(0, n)) {
      S.zap(e, t, '#7fd0ff');
      DD.combat.damageEnemy(t, St.chainDmg || 1, { chain: true, kb: St.chainSlam > 0 ? 1.6 : 0.25, ang: Math.atan2(t.y - e.y, t.x - e.x), poise: 1, hitstop: 0.02 });
      if (St.chainPay > 0) pay(St.chainPay, t.x, t.y);
    }
  };
  S.hold = function (e, t) { // On Hold: a stun. Managers barely notice.
    if (e.dead) return; const k = e.def.role === 'Boss' ? 0.3 : 1;
    DD.combat.stagger(e, t * k); e.holdT = Math.max(e.holdT || 0, t * k); DD.fx.float(e.x, e.y - 0.3, 'ON HOLD', '#c9a2ff', 14);
  };
  S.slamThreshold = () => (ST().slamAlways > 0 ? 0.5 : 1.4);
  S.slamDmg = () => 2 + (ST().slamDmg || 0);
  S.onSlam = function (e) { // enemies.js: knocked into furniture
    const St = ST();
    if (e.policy) voidPolicy(e);
    if (e.dead) return;
    if (St.slamWrite > 0) S.writeUp(e, St.slamWrite, 0);
    if (St.slamHold > 0) S.hold(e, St.slamHold);
    if (St.slamPay > 0) pay(St.slamPay, e.x, e.y, 'CLAIM');
  };
  S.onPropBreak = (x, y) => { const St = ST(); if (St.slamPay > 0) pay(St.slamPay, x, y, 'CLAIM'); };
  S.propMul = () => 1 + (ST().propDmg || 0);
  S.onKill = function (e) { // extra Budget from Finance + elites (combat.killEnemy)
    const St = ST(), Pl = P();
    if (St.killHaste > 0) Pl.hasteT = 2; // Fast Lane
    if (St.killHeal > 0) { Pl.killCount = (Pl.killCount || 0) + 1; if (Pl.killCount >= 20 && Pl.hp < Pl.maxHp) { Pl.killCount = 0; Pl.hp++; DD.fx.heal(Pl.x, Pl.y, false); DD.fx.float(Pl.x, Pl.y - 0.6, 'WELLNESS', '#e8829e', 14); } } // Wellness Program
    let add = ST().killPay || 0; if (e.elite) add += Math.round(e.def.sev * (D().elites.sevMul - 1));
    { const rt = G().reward && D().roomTypes[G().reward.room]; if (rt && rt.budget && G().phase === 'floor') add += Math.round(e.def.sev * (rt.budget - 1)); } // Night Shift pays more
    if (S.stayOn()) add += Math.round(e.def.sev * (D().stayLate.budget - 1));
    return add;
  };

  // ── elites ───────────────────────────────────────────────────────────────
  S.maybeElite = function (e, opts) {
    const Gm = G(), E = D().elites, role = e.def.role;
    if (role === 'Boss' || role === 'Elite' || (opts && opts.noElite) || Gm.phase !== 'floor') return;
    const ch = E.chance + E.perFloor * (Gm.floorN - 1) + (mods().indexOf('takeover') >= 0 ? D().career.it.find((m) => m.id === 'takeover').elite : 0);
    if (DD.rand() >= ch) return;
    const m = DD.pick(E.mods); e.elite = m; e.hp *= m.hp; e.maxHp *= m.hp; e.eliteCd = m.cd || 0;
    if (m.id === 'policy') e.policy = true;
  };
  function voidPolicy(e) { e.policy = false; DD.fx.float(e.x, e.y - 0.4, 'POLICY VOID', '#8fe8ff', 15); DD.fx.ring(e.x, e.y, 0.3, 1.4, '#8fe8ff', 0.3, 3); DD.audio.play('crit'); }
  // damage rules for elites: returns the damage to apply, or -1 when the hit is blocked
  S.eliteDamage = function (e, dmg, o) {
    if (o.dot) return e.auraT > 0 ? dmg * 0.75 : dmg;
    if (e.policy) {
      if (o.heavy || o.slam || o.esc || o.term) voidPolicy(e);
      else { e.flash = 0.08; DD.fx.float(e.x, e.y, 'PER POLICY', '#8fe8ff', 13); DD.audio.play('block'); DD.fx.addHitstop(0.03); return -1; }
    }
    return e.auraT > 0 ? dmg * 0.75 : dmg;
  };

  // ── [F] fixtures: fire alarm, memo, Stay Late ────────────────────────────
  S.nearest = function (Pl) {
    const Gm = G(); if (Gm.phase !== 'floor') return null;
    let best = null; const take = (k, x, y, r, z) => { const d = Math.hypot(Pl.x - x, Pl.y - y); if (d < r && (!best || d < best.d)) best = { kind: k, x, y, z, d }; };
    if (S.alarm && !S.alarm.used) take('alarm', S.alarm.x, S.alarm.y, 1.4, 66);
    if (S.memo) take('memo', S.memo.x, S.memo.y, 1.2, 30);
    const X = Gm.exit; if (X && !S.stay && Gm.floorN < D().floors.length) take('stay', X.x, X.y, 2.4, 108);
    return best;
  };
  S.prompt = function (n) {
    if (n.kind === 'alarm') return { x: n.x, y: n.y, z: n.z, text: '[F] PULL THE FIRE ALARM', col: '#ff8a7a' };
    if (n.kind === 'memo') return { x: n.x, y: n.y, z: n.z, text: '[F] READ MEMO', col: '#fffaf0' };
    return { x: n.x, y: n.y, z: n.z, text: '[F] STAY LATE: ONE MORE WAVE (+1 UPGRADE, +$' + D().stayLate.cash + ')', col: '#ff8a5a' };
  };
  S.use = function (n) {
    const Gm = G(), Pl = P();
    if (n.kind === 'memo') {
      const m = D().career.memos.find((x) => x.id === S.memo.id); S.memo = null;
      const M = meta(); M.memos = M.memos || {}; const fresh = !M.memos[m.id]; M.memos[m.id] = 1; if (DD.menus) DD.menus.saveMeta();
      DD.ui.banner('MEMO: ' + m.title.toUpperCase(), m.text, 5200); DD.audio.play('pick');
      DD.fx.float(Pl.x, Pl.y - 0.6, fresh ? 'MEMO FILED' : 'ALREADY ON FILE', '#fffaf0', 14);
      return;
    }
    if (n.kind === 'alarm') {
      const cfg = D().fireAlarm, W = DD.world; S.alarm.used = true; S.sprinkT = cfg.time;
      DD.audio.play('alarm'); DD.fx.addShake(4); DD.ui.banner('FIRE ALARM', 'Sprinklers on. Everybody slows down. The carpet is wet.', 2200, true);
      for (const h of DD.hazards.list) if (h.fx === 'fire') h.life = Math.min(h.life || 0, h.t + 0.1); // the sprinklers put fires out
      for (let i = 0; i < cfg.puddles; i++) { const p = W.randomFreePoint(0, 2.5, null); DD.hazards.add({ type: 'wet', x: p.x, y: p.y, r: DD.rr(0.9, 1.4), t: 0, life: 12, nocone: true, state: 'active' }); }
      return;
    }
    if (n.kind === 'stay') { // close the exit, one more wave in overtime
      const dir = DD.director, def = dir.def, last = def.waves[def.waves.length - 1];
      S.stay = { on: true }; Gm.exit = null; Gm.overtime = true; DD.sideroom.doors.length = 0;
      dir.queue = dir.buildWave(Object.assign({}, last, { budget: (last.budget || 4) * 1.25 })); dir.state = 'fight'; dir.idle = 0; dir.wave = def.waves.length - 1;
      Pl.shield = Pl.stats.waveShield;
      DD.audio.play('alarm'); DD.fx.addShake(5); DD.ui.banner('STAYING LATE', 'One more wave. Budget drops x' + D().stayLate.budget + '. Survive: +1 upgrade, +$' + D().stayLate.cash + '.', 2200, true);
    }
  };
  S.playerSlow = () => (S.sprinkT > 0 ? 1 - D().fireAlarm.playerSlow : 1);

  // ── per-step update ──────────────────────────────────────────────────────
  S.update = function (dt) {
    const Gm = G(), dir = DD.director, list = DD.enemies.list;
    for (let i = S.zaps.length - 1; i >= 0; i--) { S.zaps[i].t -= dt; if (S.zaps[i].t <= 0) S.zaps.splice(i, 1); }
    if (Gm.phase !== 'floor') return;
    // All-Hands Meeting
    if (S.meet && S.meet.left > 0 && (dir.state === 'fight' || dir.state === 'between')) {
      S.meet.on = true; S.meet.left -= dt;
      if (S.meet.left <= 0) {
        for (const e of list) if (!e.dead && e.def.role !== 'Boss') { e.dead = true; DD.fx.puff(e.x, e.y, '#cfd6dc', 6, 2, 0.5, 20); }
        dir.queue = []; dir.markers = []; dir.wave = dir.def.waves.length - 1; dir.state = 'between'; dir.t = 0.6;
        Gm.bonusPicks = (Gm.bonusPicks || 0) + 1; DD.audio.play('pick');
        DD.ui.banner('MEETING ADJOURNED', 'Everyone files out. +1 upgrade at the next review.', 2200, true);
      }
    }
    if (S.drill && S.drill.left > 0) { S.drill.left -= dt; if (S.drill.left <= 0) DD.fx.float(P().x, P().y - 0.8, 'DRILL FAILED', '#ff8a7a', 15); }
    // sprinklers
    if (S.sprinkT > 0) {
      S.sprinkT -= dt; const sl = D().fireAlarm.enemySlow;
      for (const e of list) if (!e.dead) { e.slowT = Math.max(e.slowT, 0.2); e.slowAmt = Math.max(e.slowAmt, sl); }
      if (DD.rand() < dt * 40) { const Pl = P(), x = Pl.x + DD.rr(-7, 7), y = Pl.y + DD.rr(-7, 7); S.drops.push({ x, y, z: 160, t: 0 }); }
    }
    for (let i = S.drops.length - 1; i >= 0; i--) { const d = S.drops[i]; d.t += dt; d.z -= dt * 420; if (d.z <= 0) { if (DD.rand() < 0.3) DD.fx.puff(d.x, d.y, '#9ad0e8', 2, 1, 0.25, 2); S.drops.splice(i, 1); } }
    // elites
    for (const e of list) {
      if (e.auraT > 0) e.auraT -= dt;
      if (e.holdT > 0) e.holdT -= dt;
      if (e.writeT > 0) { e.writeT -= dt; if (e.writeT <= 0) e.writeUps = 0; } // write-ups expire if you leave them alone
      if (!e.elite || e.dead || e.spawnT > 0) continue;
      const m = e.elite;
      if (m.id === 'manager') for (const t of list) if (t !== e && !t.dead && Math.hypot(t.x - e.x, t.y - e.y) < m.aura) { t.auraT = 0.25; t.hasteT = Math.max(t.hasteT, 0.25); t.hasteMul = Math.max(t.hasteMul || 1, 1.25); }
      if (m.id === 'remote') {
        e.eliteCd -= dt; const Pl = P();
        if (e.eliteCd <= 0 && e.stagger <= 0 && Math.hypot(Pl.x - e.x, Pl.y - e.y) < m.range) {
          const W = DD.world; let p = null;
          for (let k = 0; k < 20 && !p; k++) { const q = W.randomFreePoint(5, 2, Pl); if (!W.hitsObstacle(q.x, q.y, e.r) && Math.hypot(q.x - Pl.x, q.y - Pl.y) < 9) p = q; }
          if (p) { DD.fx.puff(e.x, e.y, '#c9a2ff', 10, 3, 0.5, 20); DD.fx.float(e.x, e.y - 0.4, 'BRB', '#c9a2ff', 13); e.x = p.x; e.y = p.y; e.kvx = e.kvy = 0; e.tele = null; DD.fx.puff(e.x, e.y, '#c9a2ff', 10, 3, 0.5, 20); e.eliteCd = m.cd; DD.audio.play('dash'); }
          else e.eliteCd = 1;
        }
      }
    }
  };

  S.zap = (a, b, col) => S.zaps.push({ x0: a.x, y0: a.y, x1: b.x, y1: b.y, t: 0.18, T: 0.18, col, seed: DD.rand() * 9 });

  // ── drawing (render.js) ──────────────────────────────────────────────────
  const sx = (x, y) => DD.iso.sx(x, y), sy = (x, y) => DD.iso.sy(x, y);
  S.drawGround = function (ctx) { // after the doors: the alarm box on its wall, the memo on the carpet
    const Gm = G(), R = DD.render, h = R.h; if (Gm.phase !== 'floor' || !h) return;
    const A = S.alarm;
    if (A) {
      const zb = DD.world.wallBase(A.wall), o = A.wall === 'a' ? h.P3(A.t, 0.02, zb) : h.P3(0.02, A.t, zb), T = Gm.time;
      ctx.save(); ctx.translate(o[0], o[1]); ctx.transform(1, A.wall === 'a' ? 0.5 : -0.5, 0, 1, 0, 0);
      const fr = (x, y, w, hh, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, hh); };
      fr(-9, -58, 18, 24, h.INK); fr(-8, -57, 16, 22, A.used ? '#8a2a24' : '#d0342a'); fr(-6, -55, 12, 6, '#fffaf0');
      fr(-3, A.used ? -44 : -48, 6, 9, A.used ? '#c8c0b0' : '#fffaf0'); // the pull handle (down once pulled)
      ctx.fillStyle = '#d0342a'; ctx.font = '11px "Jersey 10", Impact, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('FIRE', 0, -50);
      if (!A.used) { ctx.globalAlpha = 0.35 + 0.25 * Math.sin(T * 4); fr(-10, -59, 20, 26, '#ff8a7a'); ctx.globalAlpha = 1; }
      fr(-12, -70, 24, 8, h.INK); fr(-11, -69, 22, 6, S.sprinkT > 0 && Math.sin(T * 14) > 0 ? '#ff4a3a' : '#7a1f1f'); // the strobe above it
      ctx.restore();
    }
    const m = S.memo;
    if (m) {
      const x = sx(m.x, m.y), y = sy(m.x, m.y), p = 0.5 + 0.5 * Math.sin(Gm.time * 3);
      ctx.save(); ctx.globalAlpha = 0.25 + 0.2 * p; ctx.fillStyle = '#fffaf0'; h.groundCircle(ctx, m.x, m.y, 0.5); ctx.fill(); ctx.restore();
      ctx.save(); ctx.translate(x, y - 2); ctx.transform(1, 0.5, -1, 0.5, 0, 0); ctx.rotate(m.rot); // a sheet lying flat on the carpet
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-6, -8, 14, 18); ctx.fillStyle = '#fffaf0'; ctx.fillRect(-7, -9, 13, 17);
      ctx.fillStyle = '#9aa4b0'; for (let i = 0; i < 5; i++) ctx.fillRect(-5, -6 + i * 3, i === 0 ? 6 : 9, 1); ctx.fillStyle = '#d0342a'; ctx.fillRect(1, -7, 3, 2);
      ctx.restore();
    }
  };
  S.drawTop = function (ctx) { // over everything: packet-loss zaps, sprinkler drops, the reward badge over the exit door
    const Gm = G(), R = DD.render, h = R.h; if (!h) return;
    for (const z of S.zaps) {
      const k = z.t / z.T, a = [sx(z.x0, z.y0), sy(z.x0, z.y0) - 30], b = [sx(z.x1, z.y1), sy(z.x1, z.y1) - 30];
      ctx.save(); ctx.globalAlpha = k; ctx.strokeStyle = z.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a[0], a[1]);
      for (let i = 1; i < 5; i++) { const f = i / 5; ctx.lineTo(a[0] + (b[0] - a[0]) * f + Math.sin(z.seed + i * 7) * 8, a[1] + (b[1] - a[1]) * f + Math.cos(z.seed + i * 5) * 6); }
      ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
    }
    if (S.drops.length) { ctx.save(); ctx.strokeStyle = 'rgba(170,215,240,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath(); for (const d of S.drops) { const x = sx(d.x, d.y), y = sy(d.x, d.y) - d.z; ctx.moveTo(x, y); ctx.lineTo(x - 1, y + 7); } ctx.stroke(); ctx.restore(); }
    if (Gm.phase !== 'floor' || !Gm.reward || Gm.state !== 'run' || S.stayOn()) return;
    const X = Gm.exit && Gm.exit.wall ? { wall: Gm.exit.wall, t: Gm.exit.wt } : (Gm.exit && Gm.exit.abs ? Gm.exit : (!Gm.exit && Gm.exitSpot ? Gm.exitSpot : null)); if (!X) return;
    const info = S.rewardInfo(Gm.reward), zb = X.wall ? DD.world.wallBase(X.wall) : 0, o = X.wall ? (X.wall === 'a' ? h.P3(X.t, 0.02, zb) : h.P3(0.02, X.t, zb)) : h.P3(X.x, X.y, 0);
    const bx = o[0], by = o[1] - (Gm.exitSpot && Gm.exitSpot.plate ? 146 : 122) + Math.sin(Gm.time * 2.4) * 3, open = !!Gm.exit; // over a painted elevator's floor indicator
    ctx.save(); ctx.globalAlpha = open ? 1 : 0.85;
    ctx.fillStyle = h.INK; ctx.beginPath(); ctx.arc(bx, by, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = info.color; ctx.beginPath(); ctx.arc(bx, by, 15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.arc(bx, by, 12, 0, Math.PI * 2); ctx.fill();
    const im = R.uim(info.icon); if (im) { const s = 20 / Math.max(im.width, im.height); ctx.drawImage(im, Math.round(bx - im.width * s / 2), Math.round(by - im.height * s / 2), im.width * s, im.height * s); }
    const room = Gm.reward.room !== 'standard' ? S.roomInfo(Gm.reward).name.toUpperCase() : '';
    if (room) { ctx.font = '14px "Jersey 10", Impact, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = h.INK; ctx.strokeText(room, bx, by - 22); ctx.fillStyle = '#ffe9a0'; ctx.fillText(room, bx, by - 22); }
    ctx.restore();
  };
  S.drawEnemy = function (ctx, e) { // ctx is at the enemy's feet: elite ring + tag, write-up pips, On Hold padlock
    const T = G().time, EX = DD.render.h ? DD.render.h.EX : 45, top = -e.def.hgt - 18;
    if (e.elite) {
      const c = e.elite.color;
      ctx.save(); ctx.strokeStyle = c; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(T * 5); ctx.beginPath(); ctx.ellipse(0, 0, e.r * EX * 1.25, e.r * EX * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
      if (e.elite.id === 'manager') { ctx.globalAlpha = 0.12; ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, 0, e.elite.aura * EX, e.elite.aura * EX * 0.5, 0, 0, Math.PI * 2); ctx.fill(); }
      if (e.policy) { ctx.globalAlpha = 0.5; ctx.strokeStyle = '#8fe8ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -e.def.hgt * 0.5, e.r * 56 + 6, e.def.hgt * 0.6, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.font = '14px "Jersey 10", Impact, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#0b0e14';
      const name = e.elite.name.toUpperCase(); ctx.strokeText(name, 0, top - 6); ctx.fillStyle = c; ctx.fillText(name, 0, top - 6);
      ctx.restore();
    }
    if (e.writeUps > 0) { for (let i = 0; i < 3; i++) { ctx.fillStyle = '#0b0e14'; ctx.fillRect(-13 + i * 9, top + 2, 8, 8); ctx.fillStyle = i < e.writeUps ? '#e8829e' : '#3a2a30'; ctx.fillRect(-12 + i * 9, top + 3, 6, 6); } }
    if (e.holdT > 0) { const im = DD.render.uim('padlock'); if (im) ctx.drawImage(im, -8, top - 26, 16, 19); }
  };
})();
