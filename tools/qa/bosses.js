// bosses.js — floors 5-8 boss AI: every boss is spawned on its own floor, pushed through its phases while the player is invincible,
// and must show most of its states without errors, stay inside the world, and die cleanly.
//   node tools/qa/bosses.js     prints BOSSES OK when everything holds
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
  const WANT = { tally: 5, harlan: 5, ottis: 5, daedalus: 6 };
  const floorOf = { tally: 5, harlan: 6, ottis: 7, daedalus: 8 };
  for (const id of Object.keys(WANT)) {
    await page.evaluate(({ id, f }) => {
      DD.dev.god = true; DD.game.newRun(); DD.game.floorN = f; DD.game.loadFloor(); DD.game.phase = 'floor';
      const e = DD.bosses.spawn(id); e.hold = 0; window.__boss = e; window.__seen = {}; window.__rooted = 0; window.__gag = 0;
    }, { id, f: floorOf[id] });
    const steps = [[0, 1], [5000, 0.55], [10000, 0.3], [15000, 0.15]];
    let t = 0, last = 0;
    for (let i = 0; i < 100; i++) {
      await page.evaluate(({ i }) => {
        const e = window.__boss, P = DD.player; if (!e || e.dead) return;
        window.__seen[e.state] = (window.__seen[e.state] || 0) + 1; if (P.rootT > 0) window.__rooted++; if (P.gagT > 0) window.__gag++;
        if (e.state === 'move' || e.state === 'idle') e.cd = Math.min(e.cd, 0.1);
        P.hp = P.maxHp;
        if (i === 25) e.hp = Math.min(e.hp, e.maxHp * 0.55);
        if (i === 50) e.hp = Math.min(e.hp, e.maxHp * 0.3);
        if (i === 75) e.hp = Math.min(e.hp, e.maxHp * 0.15);
      }, { i });
      await page.waitForTimeout(150);
    }
    const r = await page.evaluate(() => { const e = window.__boss; const W = DD.world; return { seen: window.__seen, p2: !!e.p2, p3: !!e.p3, x: e.x, y: e.y, in: e.x > 0 && e.y > 0 && e.x < W.w && e.y < W.h && isFinite(e.x) && isFinite(e.y), hp: e.hp, dead: e.dead, rooted: window.__rooted, gag: window.__gag }; });
    const n = Object.keys(r.seen).length;
    check(id + ' shows its moves (' + n + ' states)', n >= WANT[id], JSON.stringify(r.seen));
    check(id + ' reaches its later phases', r.p2 && (id !== 'daedalus' || r.p3), 'p2=' + r.p2 + ' p3=' + r.p3);
    check(id + ' stays inside the world', r.in, r.x.toFixed(1) + ',' + r.y.toFixed(1));
    if (id === 'daedalus') check('daedalus uses the golden parachute', !!r.seen.chute);
    const die = await page.evaluate(() => { const e = window.__boss; if (e.shield > 100) { e.shield = 0; e.shieldSrc = null; } if (!e.dead) DD.combat.damageEnemy(e, 9999, { term: true }); return { dead: e.dead || e.hp <= 0, corpses: DD.bosses.corpses.length }; });
    check(id + ' dies cleanly', die.dead && die.corpses >= 1, JSON.stringify(die));
  }
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails.length ? 'BOSSES FAIL ' + fails.join(', ') : 'BOSSES OK'); process.exit(fails.length ? 1 : 0);
})();
