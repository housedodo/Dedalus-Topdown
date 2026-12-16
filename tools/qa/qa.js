// Visual QA captures: the four small rooms + collision/prompt overlay. Usage: node qa.js <tag>
const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUTDIR = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUTDIR, { recursive: true });
const { chromium } = require('playwright');
const OUT = OUTDIR;
require('fs').mkdirSync(OUT, { recursive: true });
const tag = process.argv[2] || 'shot';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME); await page.waitForTimeout(600);
  const rooms = { breakroom: () => { DD.game.newRun(); DD.breakroom.enter(); }, mailroom: () => DD.hub.enter(), supply: () => { DD.game.newRun(); DD.sideroom.enter('supply'); }, server: () => { DD.game.newRun(); DD.sideroom.enter('server'); } };
  for (const k of Object.keys(rooms)) {
    await page.evaluate((k) => ({ breakroom: () => { DD.game.newRun(); DD.breakroom.enter(); }, mailroom: () => DD.hub.enter(), supply: () => { DD.game.newRun(); DD.sideroom.enter('supply'); }, server: () => { DD.game.newRun(); DD.sideroom.enter('server'); } })[k](), k);
    await page.waitForTimeout(2900);
    await page.screenshot({ path: OUT + '/' + tag + '-' + k + '.png' });
    const info = await page.evaluate(() => { // collision audit: free walkable tiles, unreachable fixtures
      const W = DD.world, P = DD.player, uses = W.obstacles.filter((o) => o.use);
      const reach = uses.map((o) => { let ok = false; for (let a = 0; a < 64 && !ok; a++) { const t = a / 64 * 6.283, cx = o.x + o.w / 2 + Math.cos(t) * (o.w / 2 + 0.75), cy = o.y + o.h / 2 + Math.sin(t) * (o.h / 2 + 0.75); if (!W.hitsObstacle(cx, cy, P.r)) ok = true; } return o.use + ':' + (ok ? 'ok' : 'BLOCKED'); });
      let free = 0, tot = 0; for (let x = 1.25; x < W.w - 1; x += 0.5) for (let y = 1.25; y < W.h - 1; y += 0.5) { tot++; if (!W.hitsObstacle(x, y, P.r)) free++; }
      const ex = DD.game.exit; return { size: W.w + 'x' + W.h, walkable: Math.round(free / tot * 100) + '%', reach, exitClear: ex ? !W.hitsObstacle(ex.x, ex.y, 0.6) : null };
    });
    console.log(k, JSON.stringify(info));
    await page.evaluate(() => { DD.dev.hitboxes = true; }); await page.waitForTimeout(200);
    await page.screenshot({ path: OUT + '/' + tag + '-' + k + '-hit.png' });
    await page.evaluate(() => { DD.dev.hitboxes = false; });
  }
  console.log(errors.length ? errors.join('\n') : 'NO ERRORS');
  await browser.close();
})();
