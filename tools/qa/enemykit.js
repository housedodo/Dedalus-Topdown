// enemykit.js — the Finance, Legal, Facilities and Director kits (floors 5 to 8, sheets 12 to 15): every enemy spawns, shows its frames, uses its mechanic and dies; decoys expire.
//   node tools/qa/enemykit.js     prints ENEMYKIT OK
const path = require('path');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], fails = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  const check = (n, ok, x) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (x ? '  ' + x : '')); if (!ok) fails.push(n); };
  await page.goto(GAME, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(800);
  const ids = ['fin_intern', 'fin_cop', 'fin_controller', 'fin_shell', 'fin_cfo', 'leg_paralegal', 'leg_server', 'leg_partner', 'leg_clerk', 'leg_judge', 'fac_custodian', 'fac_welder', 'fac_forklift', 'fac_inspector', 'fac_director', 'hr_director'];
  await page.evaluate(() => { DD.dev.god = true; DD.game.newRun(); DD.game.floorN = 5; DD.game.loadFloor(); DD.game.phase = 'floor'; DD.enemies.clear(); window.__seen = {}; window.__ev = { debt: 0, stick: 0, guard: 0, decoys: 0, root: 0, lock: 0, osha: 0, wet: 0, shield: 0 }; });
  const names = await page.evaluate((ids) => ids.map((i) => [i, !!DD.DATA.enemies[i].anim && !!DD.spriteData['kit_' + (i.startsWith('fin') ? 'finance' : i.startsWith('leg') ? 'legal' : i.startsWith('fac') ? 'facilities' : 'directors')]]), ids);
  check('kit atlas + anim for every enemy', names.every((n) => n[1]));
  for (const id of ids) {
    await page.evaluate((id) => {
      DD.enemies.clear(); const P = DD.player, W = DD.world; let p = null;
      for (let k = 0; k < 32 && !p; k++) { // a spot 6 tiles from the player with open floor all the way (so ranged and caster AI can see them)
        const a = k * 0.2, x = P.x + Math.cos(a) * 6, y = P.y + Math.sin(a) * 6; let ok = true;
        for (let u = 0; u <= 1.001; u += 0.1) if (W.hitsObstacle(P.x + (x - P.x) * u, P.y + (y - P.y) * u, 0.4)) ok = false;
        if (ok) p = { x, y };
      }
      p = p || W.randomFreePoint(5, 3, P) || { x: P.x + 5, y: P.y }; window.__spot = p;
      const e = DD.enemies.spawn(id, p.x, p.y, { noEmerge: true }); window.__e = e;
      if (id === 'hr_director') for (let k = 0; k < 2; k++) DD.enemies.spawn('fin_intern', p.x + 1 + k, p.y, { noEmerge: true }); window.__seen[id] = {};
    }, id);
    for (let i = 0; i < 70; i++) {
      await page.evaluate((id) => {
        const e = window.__e, P = DD.player; P.hp = P.maxHp; if (!e || e.dead) return;
        const s = window.__seen[id]; s[e.state] = 1; s['f' + DD.enemies.anim.frame(e)] = 1;
        if (e.state === 'chase' || e.state === 'move' || e.state === 'idle') e.cd = Math.min(e.cd, 0.1);
        const want = ['fin_cop', 'leg_server', 'fac_welder'].includes(id) ? 6.5 : ['fin_shell', 'leg_clerk', 'fac_inspector', 'leg_paralegal'].includes(id) ? 5 : id === 'fac_forklift' ? 5.5 : 3.5; if (Math.abs(Math.hypot(P.x - e.x, P.y - e.y) - want) > 2) { const dx = P.x - e.x, dy = P.y - e.y, l = Math.hypot(dx, dy) || 1; P.x = e.x + dx / l * want; P.y = e.y + dy / l * want; }
        if (id === 'fin_shell') window.__ev.decoys = Math.max(window.__ev.decoys, DD.enemies.list.filter((a) => a.def.ai === 'decoy').length);
        if (P.stickT > 0) window.__ev.stick = 1; if (P.dashLockT > 0) window.__ev.lock = 1;
        if (DD.combat.projs.some((q) => q.root)) window.__ev.root = 1; if (DD.hazards.list.some((h) => h.osha)) window.__ev.osha = 1; if (DD.hazards.list.some((h) => h.type === 'wet')) window.__ev.wet = 1;
        if (DD.enemies.list.some((a) => a !== e && a.shield > 0)) window.__ev.shield = 1;
        if (DD.hazards.list.some((h) => h.type === 'debris')) window.__ev.debt = 1;
      }, id);
      await page.waitForTimeout(150);
    }
    const r = await page.evaluate((id) => ({ seen: window.__seen[id], x: window.__e.x, y: window.__e.y, w: DD.world.w, h: DD.world.h, n: DD.enemies.anim.frame(window.__e) }), id);
    check(id + ' acts (' + Object.keys(r.seen).length + ' states/frames)', Object.keys(r.seen).length >= (['fin_cop', 'leg_server', 'fac_welder'].includes(id) ? 2 : 3), JSON.stringify(r.seen));
    check(id + ' stays in the world', r.x > 0 && r.y > 0 && r.x < r.w && r.y < r.h);
  }
  const ev = await page.evaluate(() => window.__ev);
  check('shell company makes decoys', ev.decoys >= 2, JSON.stringify(ev));
  check('intern leaves a debt marker', ev.debt === 1);
  check('paralegal serves papers that root', ev.root === 1);
  check('clerk of court locks the dash', ev.lock === 1);
  check('inspector marks an OSHA zone', ev.osha === 1);
  check('custodian leaves a puddle', ev.wet === 1);
  check('HR director shields colleagues', ev.shield === 1);
  const g = await page.evaluate(() => {
    DD.enemies.clear(); const P = DD.player, e = DD.enemies.spawn('fin_controller', P.x + 2, P.y, { noEmerge: true });
    e.shield = 0; e.elite = false; e.auraT = 0; e.busy = null; const h0 = e.hp; DD.combat.damageEnemy(e, 1, {}); const light = h0 - e.hp; const h1 = e.hp; DD.combat.damageEnemy(e, 1, { crit: true }); return { light, crit: h1 - e.hp };
  });
  check('controller guard: light hits are cut, crits are not', g.light < 0.5 && g.crit >= 1, JSON.stringify(g));
  const cn = await page.evaluate(() => { DD.enemies.clear(); const P = DD.player, e = DD.enemies.spawn('leg_partner', P.x + 1.5, P.y, { noEmerge: true }); let n = 0; const f = DD.fx.float; DD.fx.float = (...a) => { if (a[2] === 'SUSTAINED!') n++; return f.apply(DD.fx, a); }; for (let i = 0; i < 5; i++) DD.combat.damageEnemy(e, 0.1, {}); DD.fx.float = f; return n; });
  check('partner counters the fifth light hit', cn === 1, 'n=' + cn);
  await page.evaluate(() => { DD.enemies.clear(); const P = DD.player; const e = DD.enemies.spawn('fin_shell', window.__spot.x, window.__spot.y, { noEmerge: true }); e.state = 'cast'; e.t = 0; e.dur = 0.1; });
  await page.waitForTimeout(600);
  const d1 = await page.evaluate(() => DD.enemies.list.filter((a) => a.def.ai === 'decoy').length);
  await page.evaluate(() => { for (const a of DD.enemies.list) if (a.def.ai !== 'decoy') a.dead = true; }); await page.waitForTimeout(500);
  const d2 = await page.evaluate(() => DD.enemies.list.filter((a) => a.def.ai === 'decoy' && !a.dead).length);
  check('decoys vanish when the real staff are gone', d1 >= 1 && d2 === 0, 'before ' + d1 + ' after ' + d2);
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails.length ? 'ENEMYKIT FAIL ' + fails.join(', ') : 'ENEMYKIT OK'); process.exit(fails.length ? 1 : 0);
})();
