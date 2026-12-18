// fixes.js — regression checks for the playtest fix pass (boss spawn, hub reset, lunch cap, reachable spawns, bounds, nav, stall breaker).
//   node tools/qa/fixes.js      prints FIXES OK when everything holds
const path = require('path');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], fails = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push('CONSOLE ' + m.text()); });
  await page.goto(GAME, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(800);
  const check = (name, ok, extra) => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!ok) fails.push(name); };

  // 1. reachable spawns + boss spot on every floor
  for (const f of [1, 2, 3, 4]) {
    const r = await page.evaluate((f) => {
      DD.dev.god = true; DD.game.newRun(); DD.game.floorN = f; DD.game.loadFloor(); const W = DD.world; let bad = 0, n = 300;
      for (let i = 0; i < n; i++) { const p = W.randomFreePoint(6, 2, DD.player); if (!W.reachAt(p.x, p.y) || W.hitsObstacle(p.x, p.y, 0.5)) bad++; }
      const b = W.def.bossAt, boss = b ? { free: !W.hitsObstacle(b.x, b.y, 0.95), reach: W.reachAt(b.x, b.y) } : null;
      let cells = 0, reach = 0; if (W.walk) for (let i = 0; i < W.walk.cells.length; i++) { cells += W.walk.cells[i]; reach += W.reach ? W.reach[i] : 0; }
      return { bad, boss, cells, reach };
    }, f);
    check('floor ' + f + ' spawn points are reachable and free', r.bad === 0, JSON.stringify(r));
    if (r.boss && f > 1) check('floor ' + f + ' boss spot clear for a 0.95 body', r.boss.free && r.boss.reach);
  }
  // 2. hub after death
  const hub = await page.evaluate(() => { DD.game.newRun(); DD.player.hp = 0; DD.game.onPlayerDeath(); DD.hub.enter(); const P = DD.player; return { ts: DD.game.timeScale, hp: P.hp, max: P.maxHp, boons: P.boons.length, dead: P.dead }; });
  check('hub after death: normal speed, full HP, no old boons', hub.ts === 1 && hub.hp === hub.max && hub.boons === 0 && !hub.dead, JSON.stringify(hub));
  // 3. lunch cap
  const lunch = await page.evaluate(() => {
    DD.game.newRun(); DD.breakroom.enter(); const P = DD.player; P.sev = 5000; const out = []; let max0 = P.maxHp;
    for (let i = 0; i < 8; i++) { const it = DD.breakroom.menuBoard().find((x) => x.id === 'lunch'); const r = DD.breakroom.purchase(it); out.push([it.cost, r.ok]); }
    return { out, gain: P.maxHp - max0 };
  });
  check('lunch combo capped at 4 with rising price', lunch.gain === 4 && lunch.out.filter((o) => o[1]).length === 4 && lunch.out[1][0] > lunch.out[0][0], JSON.stringify(lunch));
  // 4. bounds clamp
  const clamp = await page.evaluate(() => { DD.game.newRun(); DD.game.floorN = 3; DD.game.loadFloor(); const e = DD.enemies.spawn('intern', 10, 10, { noEmerge: true }); e.x = 15; e.y = 40; DD.enemies.update(0.016); for (let i = 0; i < 60; i++) DD.enemies.update(0.016); return { y: e.y, h: DD.world.h, free: !DD.world.hitsObstacle(e.x, e.y, 0.3) }; });
  check('enemy outside the map is pulled back in', clamp.y <= clamp.h && clamp.free, JSON.stringify(clamp));
  // 5. chaser navigation: intern behind the Floor 1 reception desk reaches a player south of it
  const nav = await page.evaluate(async () => {
    DD.game.newRun(); DD.game.floorN = 1; DD.game.loadFloor(); DD.dev.god = true; DD.dev.timeScale = 6; const P = DD.player, W = DD.world;
    const d = DD.director; d.state = 'idle'; d.queue = []; d.markers = []; for (const e of DD.enemies.list) e.dead = true; DD.enemies.update(0);
    P.x = 9; P.y = 10.5; W.resolve(P); const e = DD.enemies.spawn('intern', 8.2, 3.2, { noEmerge: true, noElite: true }); e.busy = null; e.state = 'chase'; e.spawnT = 0;
    const t0 = DD.game.time; let hit = null;
    await new Promise((res) => { const iv = setInterval(() => { P.hp = 999; if (Math.hypot(e.x - P.x, e.y - P.y) < 1.8 || DD.game.time - t0 > 30) { hit = DD.game.time - t0; clearInterval(iv); res(); } }, 50); });
    return { t: hit, d: Math.hypot(e.x - P.x, e.y - P.y) };
  });
  check('intern behind the reception desk reaches the player in under 15 s', nav.t < 15 && nav.d < 2.2, JSON.stringify(nav));
  // 6. stall breaker for the last wave
  const stall = await page.evaluate(() => {
    DD.game.newRun(); DD.game.loadFloor(); const d = DD.director; d.wave = d.def.waves.length - 1; d.state = 'fight'; d.queue = []; d.markers = []; for (const e of DD.enemies.list) e.dead = true;
    const e = DD.enemies.spawn('intern', 2, 2, { noEmerge: true, noElite: true }); const before = { x: e.x, y: e.y }; DD.enemies.rescue(); return { moved: Math.hypot(e.x - before.x, e.y - before.y) > 0.5, free: !DD.world.hitsObstacle(e.x, e.y, 0.4) };
  });
  check('rescue relocates a straggler to free ground', stall.moved && stall.free, JSON.stringify(stall));

  // 7. balance pass
  const bal = await page.evaluate(() => {
    const D = DD.DATA; DD.game.newRun(); DD.game.floorN = 4; DD.game.loadFloor(); DD.sideroom.plan(4);
    const doors4 = DD.sideroom.planned.length; DD.game.floorN = 1; DD.game.loadFloor(); const P = DD.player;
    P.perkMods = { moveSpeed: 2 }; P.recompute();
    return { doors4, hr: D.boons.find((b) => b.id === 'hr_warning').mods, healAmt: D.run.healAmt, linda: D.enemies.linda.hp, starters: D.career.starters.length };
  });
  check('last floor rolls no side doors; hr_warning 4 for 3; boss hp up; more starters', bal.doors4 === 0 && bal.hr.termDmg === 3 && bal.linda === 80 && bal.starters >= 6, JSON.stringify(bal));

  // 5. v2 perks: every new effect fires
  const pk = await page.evaluate(() => {
    const D = DD.DATA, P = DD.player, C = DD.combat, out = {};
    const fresh = () => { DD.dev.god = false; DD.game.newRun(); DD.game.floorN = 1; DD.game.loadFloor(); P.stats.crit = 0; };
    const give = (id) => P.addBoon(D.boons.find((b) => b.id === id));
    const mk = (hp) => { const e = DD.enemies.spawn('intern', P.x + 1.5, P.y, { noEmerge: true, noElite: true }); e.hp = e.maxHp = hp; return e; };
    // kill haste
    fresh(); give('fast_lane'); let e = mk(1); C.playerHit(e, 5, { kb: 0, ang: 0, poise: 0 }); out.haste = P.hasteT;
    // dash distance + iframes
    fresh(); give('last_mile'); give('ghost_proto'); out.dashDist = P.stats.dashDist; out.dashIf = P.stats.dashIframes;
    // opener: first hit +3, second not
    fresh(); give('it_zeroday'); e = mk(50); C.playerHit(e, 1, { kb: 0, ang: 0, poise: 0 }); const a = 50 - e.hp; C.playerHit(e, 1, { kb: 0, ang: 0, poise: 0 }); out.opener = [a, 50 - e.hp - a];
    // crunch time: only at half HP
    fresh(); give('fa_crunch'); e = mk(50); P.hp = P.maxHp; C.playerHit(e, 1, { kb: 0, ang: 0, poise: 0 }); const full = 50 - e.hp; e.hp = 50; P.hp = 3; C.playerHit(e, 1, { kb: 0, ang: 0, poise: 0 }); out.crunch = [full, 50 - e.hp];
    // execute
    fresh(); give('fi_takeover'); e = mk(10); e.hp = 2.4; C.playerHit(e, 0.5, { kb: 0, ang: 0, poise: 0 }); out.exec = e.dead;
    // wellness: 20 kills heal 1
    fresh(); give('hr_wellness'); P.hp = P.maxHp - 2; const h0 = P.hp; for (let i = 0; i < 20; i++) { const k = mk(1); C.playerHit(k, 5, { kb: 0, ang: 0, poise: 0 }); } out.wellness = P.hp - h0;
    // NDA: longer invulnerability after a hit
    fresh(); give('le_nda'); P.invuln = 0; C.hurtPlayer(1, P.x + 1, P.y); out.nda = P.invuln;
    // tier-4 bonus + executive review
    fresh(); for (const id of ['hr_warning', 'hr_trail', 'hr_exit', 'hr_flex']) give(id); out.t4 = P.stats.termHeal;
    const rr = []; for (let i = 0; i < 20; i++) { const c = DD.game.rollReview(null, { rare: true }); rr.push(c.filter((b) => b.rarity === 'common').length); } out.rareCommons = Math.max.apply(null, rr);
    return out;
  });
  check('Fast Lane: a kill gives haste', pk.haste > 1.5, JSON.stringify(pk.haste));
  check('Last Mile + Ghost Protocol stats', pk.dashDist === 0.25 && pk.dashIf === 0.12);
  check('Zero-Day: first hit +3, second normal', pk.opener[0] >= 4 && pk.opener[1] <= 1.6, JSON.stringify(pk.opener));
  check('Crunch Time only at half HP', pk.crunch[1] > pk.crunch[0] * 1.2, JSON.stringify(pk.crunch));
  check('Hostile Takeover executes weak staff', pk.exec === true);
  check('Wellness Program heals 1 per 20 kills', pk.wellness === 1, String(pk.wellness));
  check('NDA lengthens invulnerability', pk.nda >= 1.7, String(pk.nda));
  check('4 HR updates unlock the tier-4 set bonus', pk.t4 >= 0.2 + 0.3 - 0.01, String(pk.t4));
  check('Executive review offers no commons when rares exist', pk.rareCommons <= 1, String(pk.rareCommons));

  console.log(errors.length ? errors.join('\n') : 'NO ERRORS');
  await browser.close();
  console.log(fails.length ? 'FIXES FAIL: ' + fails.join(', ') : 'FIXES OK'); process.exit(fails.length || errors.length ? 1 : 0);
})();
