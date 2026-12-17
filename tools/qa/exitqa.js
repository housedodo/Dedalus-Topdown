// exitqa.js — floor exit doors: planned on a back wall at load, shut until clear, reachable, not under side doors.
const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUTDIR = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUTDIR, { recursive: true });
const { chromium } = require('playwright');
const OUT = OUTDIR, FL = process.argv[2] || '3';
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME + '?f=' + FL); await page.waitForTimeout(800);
  await page.evaluate(() => { DD.game.newRun(); DD.dev.god = true; });
  const rows = [];
  for (let f = 1; f <= 4; f++) for (let k = 0; k < 6; k++) {
    const r = await page.evaluate((f) => {
      const G = DD.game, W = DD.world; G.floorN = f; G.loadFloor();
      const sp = G.exitSpot; if (!sp) return { f, spot: null };
      const s = W.wallSpot(sp.wall, sp.t), side = DD.sideroom.planned.map((d) => Math.hypot(d.x - s.x, d.y - s.y).toFixed(1));
      // a set piece walks from its spawn (the centre of a painted room can be a closed-off room)
      return { f, wall: sp.wall, t: +sp.t.toFixed(1), reach: W.def.set ? W.reachable(W.spawn.x, W.spawn.y, s.x, s.y, 0.4) : W.reachable(W.w / 2, W.h / 2 + 5, s.x, s.y, 0.4), mir: !!W.mirror, sideDist: side };
    }, f);
    rows.push(r);
  }
  console.log(rows.map((r) => JSON.stringify(r)).join('\n'));
  // shots: floor 2 shut, then opened, with the player at the door
  await page.evaluate(() => { const G = DD.game; G.floorN = +(new URLSearchParams(location.search).get('f') || 3); G.loadFloor(); const d = DD.director; d.state = 'idle'; d.queue = []; d.markers = []; for (const e of DD.enemies.list) e.dead = true; const s = DD.world.wallSpot(G.exitSpot.wall, G.exitSpot.t); DD.player.x = s.x + (G.exitSpot.wall === 'b' ? 1.5 : 0.8); DD.player.y = s.y + (G.exitSpot.wall === 'a' ? 1.5 : 0.8); DD.world.resolve(DD.player); if (DD.sideroom.planned.length) DD.sideroom.rollDoors(); });
  await page.waitForTimeout(700); await page.screenshot({ path: OUT + '/exit-shut-' + FL + '.png' });
  await page.evaluate(() => { DD.game.placeExit(); }); await page.waitForTimeout(600);
  await page.screenshot({ path: OUT + '/exit-open-' + FL + '.png' });
  // walk in: hold on the mat → Performance Review
  await page.evaluate(() => { const X = DD.game.exit; DD.director.state = 'clear'; DD.player.x = X.x; DD.player.y = X.y; });
  await page.waitForTimeout(1200);
  console.log('after walking in:', await page.evaluate(() => DD.game.state));
  console.log(errors.join('\n') || 'NO ERRORS'); await b.close();
})();
