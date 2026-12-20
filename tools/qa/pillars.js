// Five-pillar regression: hub → desks → floor (props, overtime) → boss → side rooms → breakroom → … → exit interview → hub
const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUTDIR = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUTDIR, { recursive: true });
const { chromium } = require('playwright');
const OUT = OUTDIR;
require('fs').mkdirSync(OUT, { recursive: true });
let dbg = null;
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message + '\n' + (e.stack || '').split('\n').slice(0, 4).join('\n')));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push('CONSOLE ' + m.text()); });
  await page.goto(GAME, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  dbg = async () => { try { return JSON.stringify(await page.evaluate(() => ({ f: DD.game.floorN, ph: DD.game.phase, gs: DD.game.state, d: DD.director.state, ex: !!DD.game.exit, on: [...document.querySelectorAll('.screen.on, [id^=screen-].on')].map((e) => e.id) }))) + ' ' + errors.join(' | '); } catch (e) { return ''; } };
  const shot = (n) => page.screenshot({ path: OUT + '/' + n + '.png' });
  const log = (...a) => console.log(...a);
  await page.evaluate(() => { const m = DD.menus.meta; m.severance = 600; m.commend = 20; DD.menus.saveMeta(); });
  // title → START SHIFT → slot 1 → SELECT EMPLOYEE (keep the first card) → Mailroom
  await page.click('[data-act="start"]'); await page.waitForSelector('#screen-slots.on');
  await page.click('#slot-cards .slot'); await page.waitForSelector('#screen-pick.on');
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const cf = await page.$('#screen-confirm.on'); if (cf) await page.click('#cf-yes');
  await page.waitForFunction(() => DD.game.phase === 'hub' && DD.game.state === 'run', null, { timeout: 4000 });
  await page.waitForTimeout(1500); await shot('01-mailroom');
  for (const use of ['severance', 'board', 'it', 'stevie']) {
    await page.evaluate((u) => { const o = DD.hub.npcs.find((n) => n.use === u) || DD.world.obstacles.find((n) => n.use === u); DD.hub.use(o); }, use);
    await page.waitForSelector('#screen-desk.on');
    await page.keyboard.press('Digit1'); await page.keyboard.press('Digit2');
    await page.waitForTimeout(250); await shot('02-desk-' + use);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  }
  log('ledger', JSON.stringify(await page.evaluate(() => { const m = DD.menus.meta; return { sev: m.severance, com: m.commend, upg: m.upg, st: m.starter, stv: m.stevie, it: m.itOn }; })));
  // NPC prompt
  await page.evaluate(() => { const o = DD.hub.npcs[0]; DD.player.x = o.x + o.w / 2; DD.player.y = o.y + o.h + 0.6; });
  await page.waitForTimeout(500); await shot('03-npc-prompt');
  // freight elevator → floor 1
  await page.evaluate(() => { const X = DD.game.exit; DD.player.x = X.x; DD.player.y = X.y; });
  await page.waitForFunction(() => DD.game.phase === 'floor' && DD.game.floorN === 1, null, { timeout: 4000 });
  log('floor1', JSON.stringify(await page.evaluate(() => ({ par: DD.game.par, weapon: DD.DATA.weapon, hp: DD.player.maxHp, mods: DD.game.mods, chairs: DD.world.obstacles.filter((o) => o.chair).length, coolers: DD.world.obstacles.filter((o) => o.cooler).length, cabs: DD.world.obstacles.filter((o) => o.cabinet).length }))));
  await page.evaluate(() => { DD.dev.god = true; });
  await page.waitForTimeout(2500); await shot('04-floor1');
  // props: kick a chair into enemies, smash a cooler and a cabinet
  await page.evaluate(() => {
    const P = DD.player, W = DD.world, ch = W.obstacles.find((o) => o.chair);
    if (ch) { P.x = ch.x + ch.w / 2 - 1.0; P.y = ch.y + ch.h / 2; W.resolve(P); DD.props.kick(ch, 0, 'heavy'); }
    const co = W.obstacles.find((o) => o.cooler); if (co) { W.hurtObstacle(co, 1); W.hurtObstacle(co, 9); }
    const cb = W.obstacles.find((o) => o.cabinet); if (cb) { W.hurtObstacle(cb, 4); W.hurtObstacle(cb, 9); }
  });
  await page.waitForTimeout(250); await shot('05-props');
  log('props', JSON.stringify(await page.evaluate(() => ({ wrecks: DD.props.wrecks.length, wet: DD.hazards.list.filter((h) => h.type === 'wet').length, moving: DD.world.obstacles.filter((o) => o.chair && (Math.abs(o.vx || 0) + Math.abs(o.vy || 0)) > 0.1).length }))));
  // overtime
  await page.evaluate(() => { DD.game.floorStart = DD.game.time - DD.game.par - 1; });
  log('ot?', JSON.stringify(await page.evaluate(() => ({ ph: DD.game.phase, co: DD.game.clockOff, par: DD.game.par, st: DD.game.state, t: DD.game.time - DD.game.floorStart, ot: DD.game.overtime, hs: DD.fx.hitstop }))));
  await page.waitForFunction(() => DD.game.overtime, null, { timeout: 3000 }); await page.waitForTimeout(1200); await shot('06-overtime');
  // four floors: skip waves → boss → kill → exit (+ side room on floors 1 and 2)
  for (let f = 0; f < 3; f++) { // floors 1-3; the player is fired on floor 4 (floor 4's exit ends the shift, see smoke.js)
    await page.evaluate(() => DD.game.skipFloor());
    try { await page.waitForFunction(() => DD.director.state === 'boss' && DD.bosses.alive(), null, { timeout: 8000 }); } catch (e) { log('NO BOSS', JSON.stringify(await page.evaluate(() => ({ f: DD.game.floorN, ph: DD.game.phase, gs: DD.game.state, d: DD.director.state, b: DD.bosses.alive() && { hp: DD.bosses.alive().hp, sp: DD.bosses.alive().spawnT, id: DD.bosses.alive().type }, ex: !!DD.game.exit, bb: DD.game.bossBeaten })))); throw e; }
    await page.waitForTimeout(700); await shot('07-boss-intro-' + (f + 1));
    await page.evaluate(() => { const b = DD.bosses.alive(); DD.player.x = b.x + 3.5; DD.player.y = b.y + 2; DD.world.resolve(DD.player); });
    await page.waitForTimeout(4500); await shot('08-boss-fight-' + (f + 1));
    await page.evaluate(() => { const b = DD.bosses.alive(); b.hp = b.maxHp * 0.45; DD.combat.damageEnemy(b, 1, { kb: 0 }); });
    await page.waitForTimeout(3500); await shot('09-boss-p2-' + (f + 1));
    await page.evaluate(() => { const b = DD.bosses.alive(); if (b) { b.shield = 0; DD.combat.damageEnemy(b, 999, { kb: 0.5, ang: 0 }); } });
    await page.waitForTimeout(900); await shot('10-boss-down-' + (f + 1));
    try { await page.waitForFunction(() => DD.game.exit && DD.director.state === 'clear', null, { timeout: 8000 }); } catch (e) { log('NO EXIT', JSON.stringify(await page.evaluate(() => ({ f: DD.game.floorN, ph: DD.game.phase, gs: DD.game.state, d: DD.director.state, b: DD.bosses.alive() && { hp: DD.bosses.alive().hp, sp: DD.bosses.alive().spawnT, id: DD.bosses.alive().type }, ex: !!DD.game.exit, bb: DD.game.bossBeaten })))); throw e; }
    await page.waitForTimeout(400);
    await page.evaluate(() => { const X = DD.game.exit; DD.player.x = X.x; DD.player.y = X.y; });
    await page.waitForSelector('#screen-reward.on', { timeout: 8000 });
    await page.keyboard.press('Digit1'); await page.waitForTimeout(300);
    for (let k = 0; k < 4 && await page.$('#screen-reward.on'); k++) { await page.keyboard.press('Digit1'); await page.waitForTimeout(300); } // chained bonus picks
    await page.waitForFunction(() => DD.route.isOpen(), null, { timeout: 4000 }); await shot('10-route-map');
    log('floor', f + 1, 'route', JSON.stringify(await page.evaluate(() => DD.game.route[DD.game.floorN - 1].opts)), 'underPar', await page.evaluate(() => DD.game.runStats.underPar), 'bosses', await page.evaluate(() => DD.game.runStats.bosses));
    const want = f === 0 ? 'supply' : 'server';
    const slot = (k) => page.evaluate((k) => DD.game.route[DD.game.floorN - 1].opts.indexOf(k), k);
    let kind = await page.evaluate((w) => { const o = DD.game.route[DD.game.floorN - 1].opts; return f_pick(o, w); function f_pick(o, w) { return o.indexOf(w) >= 0 ? w : (o.find((x) => x === 'supply' || x === 'server') || null); } }, want);
    if (f < 2 && kind) {
      await page.keyboard.press('Digit' + ((await slot(kind)) + 1));
      await page.waitForFunction(() => DD.game.phase === 'side', null, { timeout: 3000 }); await page.waitForTimeout(1200); await shot('12-side-' + kind);
      await page.evaluate((k) => { const o = DD.world.obstacles.find((x) => x.use === (k === 'supply' ? 'chest' : 'terminal')); DD.player.x = o.x + o.w / 2; DD.player.y = o.y + o.h + 0.5; DD.world.resolve(DD.player); }, kind);
      await page.waitForTimeout(400); await shot('13-side-prompt-' + kind);
      await page.evaluate((k) => { DD.player.sev += 50; const o = DD.world.obstacles.find((x) => x.use === (k === 'supply' ? 'chest' : 'terminal')); if (k === 'supply') DD.sideroom.useChest(o); else DD.sideroom.useTerminal(o); }, kind);
      await page.waitForTimeout(500);
      if (await page.evaluate(() => DD.sideroom.ambush)) { log('ambush!'); await page.waitForTimeout(1500); await shot('14-ambush'); await page.evaluate(() => DD.game.skipFloor()); }
      await page.waitForSelector('#screen-reward.on', { timeout: 8000 }); await shot('14-side-pick-' + kind);
      await page.keyboard.press('Digit1'); await page.waitForTimeout(300);
      for (let k = 0; k < 4 && await page.$('#screen-reward.on'); k++) { await page.keyboard.press('Digit1'); await page.waitForTimeout(300); }
      if (await page.evaluate(() => DD.sideroom.ambush && !DD.game.exit)) { log('audit!'); await page.waitForTimeout(800); await page.evaluate(() => DD.game.skipFloor()); }
      log('after side', JSON.stringify(await page.evaluate(() => ({ boons: DD.player.boons.map((b) => b.id), red: DD.player.redTape, hp: DD.player.maxHp }))));
      await page.waitForFunction(() => DD.game.exit && DD.game.state === 'run', null, { timeout: 4000 });
      await page.evaluate(() => { const X = DD.game.exit; DD.player.x = X.x; DD.player.y = X.y; }); // the side room's exit → the Facilities desk
    } else {
      await page.keyboard.press('Digit' + ((await slot('burger')) + 1));
      await page.waitForFunction(() => DD.game.phase === 'breakroom' && DD.game.state === 'run', null, { timeout: 4000 });
      if (f === 0) { await page.evaluate(() => DD.breakroom.openCounter()); await page.waitForSelector('#screen-shop.on'); await shot('15-lunch-perks'); await page.click('#btn-shop-leave'); }
      await page.evaluate(() => { const X = DD.game.exit; DD.player.x = X.x; DD.player.y = X.y; });
    }
    await page.waitForSelector('#screen-blueprint.on', { timeout: 4000 });
    await page.keyboard.press('Digit1');
    await page.waitForFunction(() => DD.game.phase === 'floor' && DD.game.state === 'run', null, { timeout: 4000 });
    await page.evaluate(() => { DD.dev.god = true; DD.player.hp = DD.player.maxHp; });
    await page.waitForTimeout(1500);
  }
  // fired → exit interview → mailroom
  await page.evaluate(() => { DD.dev.god = false; DD.player.hp = 1; DD.player.invuln = 0; DD.player.iframe = 0; DD.combat.hurtPlayer(1, 0, 0); });
  await page.waitForSelector('#screen-dead.on', { timeout: 6000 }); await page.waitForTimeout(400); await shot('16-exit-interview');
  log('payout', await page.evaluate(() => document.getElementById('ei-sev').textContent + ' ' + document.getElementById('ei-com').textContent + ' | ' + document.getElementById('ei-bank').textContent));
  await page.click('#btn-retry');
  await page.waitForFunction(() => DD.game.phase === 'hub' && DD.game.state === 'run', null, { timeout: 4000 }); log('back in the mailroom');
  console.log(errors.length ? errors.join('\n') : 'NO ERRORS');
  await browser.close();
})().catch(async (e) => { console.error('FAIL', e.message, dbg ? await dbg() : ''); process.exit(1); });
