// smoke.js — title → four floors with combat, rewards, breakroom and shop → floor 4's exit ends the shift (win screen). Prints NO ERRORS when clean.
const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUTDIR = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUTDIR, { recursive: true });
const { chromium } = require('playwright');
const SHOTS = OUTDIR;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message + '\n' + (e.stack || '')));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push('CONSOLE ' + m.text()); });
  await page.goto(GAME, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: SHOTS + '/01-title.png' });
  await page.evaluate(()=>DD.game.newRun());
  await page.waitForTimeout(2500);
  await page.mouse.move(900, 300);
  // exercise inputs
  await page.keyboard.down('KeyD'); await page.waitForTimeout(400); await page.keyboard.up('KeyD');
  for (let i = 0; i < 6; i++) { await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up(); await page.waitForTimeout(60); }
  await page.keyboard.press('Space'); await page.waitForTimeout(60);
  await page.mouse.down(); await page.waitForTimeout(30); await page.mouse.up();
  await page.keyboard.press('KeyQ'); await page.keyboard.press('KeyE');
  await page.mouse.down({ button: 'right' }); await page.waitForTimeout(500); await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(1200);
  // spawn one of each, god mode
  await page.evaluate(() => {
    DD.dev.god = true;
    const P = DD.player;
    for (const id of Object.keys(DD.DATA.enemies)) DD.enemies.spawn(id, P.x + (Math.random() * 8 - 4), P.y - 5 + Math.random() * 3, { noEmerge: true });
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: SHOTS + '/02-combat.png' });
  // bot-ish: wiggle for a few seconds, taking screenshots
  for (let i = 0; i < 10; i++) {
    const keys = [['KeyW'], ['KeyD'], ['KeyS'], ['KeyA']][i % 4];
    await page.keyboard.down(keys[0]);
    await page.mouse.move(400 + Math.random() * 500, 200 + Math.random() * 300);
    for (let j = 0; j < 5; j++) { await page.mouse.down(); await page.waitForTimeout(90); await page.mouse.up(); }
    await page.keyboard.press('Space');
    if (i % 3 === 0) await page.keyboard.press('KeyQ');
    if (i % 4 === 0) await page.keyboard.press('KeyE');
    await page.waitForTimeout(250);
    await page.keyboard.up(keys[0]);
    if (i === 4) await page.screenshot({ path: SHOTS + '/03-mid.png' });
  }
  // skip floors through the full flow
  for (let f = 0; f < 3; f++) {
    await page.evaluate(() => DD.game.skipFloor());
    await page.waitForFunction(() => DD.game.exit || (DD.bosses.alive() && DD.bosses.alive().spawnT <= 0), null, { timeout: 8000 });
    await page.evaluate(() => { const b = DD.bosses.alive(); if (b) DD.combat.damageEnemy(b, 999, {}); });
    await page.waitForFunction(() => DD.game.exit, null, { timeout: 8000 });
    if (f === 0) { await page.waitForTimeout(600); await page.screenshot({ path: SHOTS + '/03b-exit.png' }); }
    await page.evaluate(() => { const X = DD.game.exit; DD.player.x = X.x; DD.player.y = X.y; });
    await page.waitForSelector('#screen-reward.on', { timeout: 8000 });
    if (f === 0) await page.screenshot({ path: SHOTS + '/04-reward.png' });
    await page.keyboard.press('Digit1'); await page.waitForTimeout(300);
    for (let k = 0; k < 4 && await page.$('#screen-reward.on'); k++) { await page.keyboard.press('Digit1'); await page.waitForTimeout(300); } // chained bonus picks
    await page.waitForFunction(() => DD.route.isOpen(), null, { timeout: 4000 }); if (f === 0) await page.screenshot({ path: SHOTS + '/04b-route.png' });
    await page.keyboard.press('Digit' + (1 + await page.evaluate(() => DD.game.route[DD.game.floorN - 1].opts.indexOf('burger'))));
    await page.waitForFunction(() => DD.game.phase === 'breakroom' && DD.game.state === 'run', null, { timeout: 4000 });
    if (f === 1) { await page.evaluate(() => DD.breakroom.openCounter()); await page.waitForSelector('#screen-shop.on', { timeout: 3000 }); await page.screenshot({ path: SHOTS + '/05b-shop.png' }); await page.click('#btn-shop-leave'); }
    await page.evaluate(() => { const X = DD.game.exit; DD.player.x = X.x; DD.player.y = X.y; });
    await page.waitForSelector('#screen-blueprint.on', { timeout: 4000 });
    if (f === 0) await page.screenshot({ path: SHOTS + '/05-blueprint.png' });
    if (f === 1) await page.click('#btn-heat');
    await page.keyboard.press('Digit1');
    await page.waitForTimeout(3200);
    if (f === 1 || f === 2) { await page.screenshot({ path: SHOTS + '/06-floor' + (f + 2) + '.png' }); }
    await page.evaluate(() => { DD.dev.god = true; DD.player.hp = DD.player.maxHp; });
    await page.waitForTimeout(3500);
    await page.screenshot({ path: SHOTS + '/07-floor-' + f + '.png' });
  }
  const info = await page.evaluate(() => ({ floor: DD.game.floorN, state: DD.game.state, boons: DD.player.boons.map((b) => b.id), fps: DD.game.fps, ent: DD.enemies.list.length }));
  console.log(JSON.stringify(info));
  // floor 4: clear it, beat the manager, take the exit → Exit Interview, SHIFT COMPLETE
  await page.evaluate(() => DD.game.skipFloor());
  await page.waitForFunction(() => DD.game.exit || (DD.bosses.alive() && DD.bosses.alive().spawnT <= 0), null, { timeout: 8000 });
  await page.evaluate(() => { const b = DD.bosses.alive(); if (b) DD.combat.damageEnemy(b, 999, {}); });
  await page.waitForFunction(() => DD.game.exit, null, { timeout: 8000 });
  await page.evaluate(() => { const X = DD.game.exit; DD.player.x = X.x; DD.player.y = X.y; });
  await page.waitForSelector('#screen-dead.on', { timeout: 6000 }); await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS + '/08-shift-complete.png' });
  const won = await page.evaluate(() => ({ state: DD.game.state, title: document.getElementById('ei-title').textContent, banner: document.getElementById('ei-won').offsetHeight > 0, fired: document.getElementById('term-img').offsetHeight > 0 })); // what is on screen, not the attribute
  console.log('ending', JSON.stringify(won));
  if (won.state !== 'won' || !won.banner || won.fired) errors.push('ENDING wrong: ' + JSON.stringify(won));
  await page.click('#btn-retry');
  await page.waitForFunction(() => DD.game.phase === 'hub' && DD.game.state === 'run', null, { timeout: 4000 });
  console.log(errors.length ? errors.join('\n') : 'NO ERRORS');
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
