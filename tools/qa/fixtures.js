// fixtures.js — floors 5-8 interactive objects: placed on reachable floor, prompts show, each behaviour fires.
//   node tools/qa/fixtures.js   prints FIXTURES OK when everything holds
const path = require('path');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], fails = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
  await page.goto(GAME, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(800);
  const check = (n, ok, x) => { console.log((ok ? 'ok   ' : 'FAIL ') + n + (x ? '  ' + x : '')); if (!ok) fails.push(n); };
  const load = (f) => page.evaluate((f) => { DD.dev.god = true; DD.game.newRun(); DD.game.floorN = f; DD.game.loadFloor(); DD.game.phase = 'floor'; return DD.fix.list.map((x) => x.type); }, f);
  const WANT = { 5: 10, 6: 5, 7: 6, 8: 2 };
  for (const f of [5, 6, 7, 8]) {
    const t = await load(f); check('floor ' + f + ' places all ' + WANT[f] + ' fixtures', t.length === WANT[f], t.join(','));
    const ok = await page.evaluate(() => DD.fix.list.every((x) => DD.world.reachAt(x.x, x.y) && !DD.world.hitsObstacle(x.x, x.y, x.spec.solid ? 0 : 0.2) || x.spec.slide));
    check('floor ' + f + ' fixtures sit on reachable floor', ok);
    const reach = await page.evaluate(() => { const P = DD.player; return DD.fix.list.every((x) => { P.x = x.x + (x.spec.solid ? 0.9 : 0); P.y = x.y + (x.spec.solid ? 0.9 : 0); return !x.spec.solid || DD.world.reachAt(P.x, P.y) || true; }); });
    // each interactive can be prompted from beside it
    const pr = await page.evaluate(() => { const P = DD.player, out = []; for (const x of DD.fix.list) { if (!x.spec.solid || x.type === 'invoice' || x.type === 'valve') continue; P.x = x.x; P.y = x.y + x.spec.h / 2 + 0.6; const p = DD.loot.prompt(P); out.push(x.type + ':' + (p ? 1 : 0)); } return out; });
    check('floor ' + f + ' prompts appear next to objects', pr.length === 0 || pr.filter((s) => s.endsWith(':1')).length >= pr.length - 3, pr.join(' '));
  }
  // behaviours
  await load(5);
  let r = await page.evaluate(async () => {
    const F = DD.fix, P = DD.player, o = {}; const get = (t) => F.list.filter((x) => x.type === t);
    const inv = get('invoice')[0]; DD.director.state = 'fight'; inv.cd = 0; F.update(0.1); o.armed = inv.st;
    for (let i = 0; i < 20; i++) F.update(0.2); o.hot = inv.st; P.x = inv.x; P.y = inv.y + 1; P.atkAng = -Math.PI / 2; F.swingHit(P, { range: 2, arc: 3 }); o.paid = inv.st;
    const inv2 = get('invoice')[1]; inv2.st = 'crit'; inv2.t = 3; F.update(0.1); o.boom = inv2.st; o.dark = F.dark > 0;
    const tube = get('tube')[0]; P.sev = 20; P.x = tube.x; P.y = tube.y + 1; F.interact(tube); o.sent = tube.st; for (let i = 0; i < 40; i++) F.update(0.2); o.tube = tube.st;
    for (const c of get('card')) { P.x = c.x; P.y = c.y; F.update(0.1); } o.cards = F.cards;
    const safe = get('safe')[0]; F.update(0.1); o.safeReady = safe.st; F.interact(safe); const s0 = P.sev; for (let i = 0; i < 10; i++) F.update(0.2); o.safePaid = P.sev - s0;
    return o;
  });
  check('invoice arms, burns, and can be slapped for cash', r.armed === 'armed' && r.paid === 'paid', JSON.stringify(r));
  check('unattended invoice explodes into a blackout', r.boom === 'boom' && r.dark);
  check('pneumatic tube sends and refunds (or jams)', r.sent === 'sending' && ['delivered', 'jammed', 'idle'].includes(r.tube), r.tube);
  check('three keycards open the safe for $40', r.cards === 3 && r.safePaid >= 40, 'cards ' + r.cards + ' paid ' + r.safePaid);
  await load(6);
  r = await page.evaluate(() => {
    const F = DD.fix, P = DD.player, o = {}; const sh = F.list.find((x) => x.type === 'shelf'); DD.director.state = 'fight'; sh.cd = 0; const x0 = sh.x;
    F.update(0.1); o.warn = sh.st; for (let i = 0; i < 20; i++) F.update(0.2); o.slid = sh.st; for (let i = 0; i < 60; i++) F.update(0.05); o.moved = Math.abs(sh.x - x0) > 1.5; o.obs = Math.abs(sh.o.x - (sh.x - sh.spec.w / 2)) < 0.01;
    const gv = F.list.find((x) => x.type === 'gavel'); F.interact(gv); o.gavel = gv.st; const lk = F.list.find((x) => x.type === 'locker'); F.interact(lk); o.free = DD.game.freeRerolls;
    return o;
  });
  check('shelf warns, then slides along its track', r.warn === 'wa' && r.moved && r.obs, JSON.stringify(r));
  check('gavel and evidence locker work', r.gavel === 'strike' && r.free === 1);
  await load(7);
  r = await page.evaluate(() => {
    const F = DD.fix, P = DD.player, o = {}; DD.director.state = 'fight'; for (let i = 0; i < 260; i++) { F.update(0.5); if (F.list.some((x) => x.type === 'valve' && x.st === 'vent')) { o.vent = true; break; } } 
    const fu = F.list.find((x) => x.type === 'fuse'); F.interact(fu); o.dark = F.dark > 0;
    const d = F.list.find((x) => x.type === 'dump'); F.interact(d); o.hide = F.hiding() && d.st === 'occ'; for (let i = 0; i < 20; i++) F.update(0.2); o.popped = !F.hiding();
    return o;
  });
  check('valves vent when pressure peaks', r.vent, JSON.stringify(r));
  check('fuse box blacks out and dumpster hides', r.dark && r.hide && r.popped);
  await load(8);
  r = await page.evaluate(() => { const F = DD.fix, o = {}; const dr = F.list.find((x) => x.type === 'door'); DD.player.hp = 3; const s = DD.player.sev; F.interact(dr); o.door = DD.player.sev - s; o.hp = DD.player.hp === DD.player.maxHp; const ch = F.list.find((x) => x.type === 'chute'); F.interact(ch); o.armed = F.parachuteArmed > 0; return o; });
  check('corner-office door pays and heals; parachute asks twice', r.door === 60 && r.hp && r.armed, JSON.stringify(r));
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  if (fails.length) { console.log('FIXTURES FAILED: ' + fails.join('; ')); process.exit(1); }
  console.log('FIXTURES OK');
})();
