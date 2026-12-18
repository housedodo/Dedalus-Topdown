// probe.js FLOOR x0,y0,x1,y1 — list obstacles overlapping a world rect, on a loaded floor
const { chromium } = require('playwright'); const path = require('path');
const [floor, box] = process.argv.slice(2); const [x0, y0, x1, y1] = box.split(',').map(Number);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1344, height: 756 } });
  await p.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await p.waitForTimeout(800);
  await p.evaluate(() => { DD.game.newRun(); DD.dev.god = true; }); await p.waitForTimeout(900);
  await p.evaluate((n) => { DD.game.floorN = n; DD.game.loadFloor(); }, +floor); await p.waitForTimeout(2000);
  const r = await p.evaluate(([x0, y0, x1, y1]) => DD.world.obstacles.filter((o) => o.x < x1 && o.x + o.w > x0 && o.y < y1 && o.y + o.h > y0).map((o) => (o.id || o.kind) + ' [' + o.x.toFixed(2) + ',' + o.y.toFixed(2) + ',' + (o.x + o.w).toFixed(2) + ',' + (o.y + o.h).toFixed(2) + ']'), [x0, y0, x1, y1]);
  console.log(r.join('\n')); await b.close();
})();
