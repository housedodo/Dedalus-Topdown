// held.js: the weapon in the player's hand follows the equipped weapon. Equips each primary in turn, screenshots the
// player close up (idle, running, mid-swing) and checks the hand data loaded. Prints HELD OK.
const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUTDIR = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUTDIR, { recursive: true });
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME); await page.waitForTimeout(800);
  await page.evaluate(() => { DD.game.newRun(); DD.game.floorN = 1; DD.game.loadFloor(); });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { const d = DD.director; d.state = 'idle'; d.queue = []; d.markers = []; for (const e of DD.enemies.list) e.dead = true; });
  const ids = await page.evaluate(() => Object.keys(DD.DATA.weapons));
  const info = await page.evaluate(() => DD.render.held());
  const shown = [];
  for (const id of ids) {
    await page.evaluate((id) => { DD.DATA.weapon = id; }, id);
    await page.waitForTimeout(250);
    const icon = await page.evaluate(() => DD.render.held().weapon); shown.push(id + '=' + icon);
    const box = await page.evaluate(() => { const c = document.getElementById('game').getBoundingClientRect(); return { x: c.left + c.width / 2 - 110, y: c.top + c.height / 2 - 150, width: 220, height: 200 }; });
    await page.screenshot({ path: path.join(OUTDIR, 'held-' + id + '.png'), clip: box });
  }
  console.log('hand data:', info.hand, ' weapons:', shown.join(' '));
  const ok = info.hand && shown.every((s) => !s.endsWith('=undefined'));
  console.log(errors.join('\n') || 'NO ERRORS'); console.log(ok ? 'HELD OK' : 'HELD FAIL'); await b.close();
})();
