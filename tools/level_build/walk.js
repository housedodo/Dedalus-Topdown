// walk.js FLOOR OUT.json [r] — dump the game's real collision for a floor: for every 0.5-tile cell, can a body of radius r stand there
// (W.hitsObstacle) and is it reachable from the spawn (flood fill, 4-neighbour). Also reports the exit, boss spot and key points.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const [floor, out, rr] = process.argv.slice(2); const r = +(rr || 0.3);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1344, height: 756 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await p.waitForTimeout(900);
  await p.evaluate(() => { DD.game.newRun(); DD.dev.god = true; }); await p.waitForTimeout(1000);
  await p.evaluate((n) => { DD.game.floorN = n; DD.game.loadFloor(); }, +floor); await p.waitForTimeout(2500);
  const res = await p.evaluate((r) => {
    const W = DD.world, s = 0.5, gw = Math.ceil(W.w / s), gh = Math.ceil(W.h / s), free = new Uint8Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) free[i + j * gw] = !W.hitsObstacle((i + 0.5) * s, (j + 0.5) * s, r) ? 1 : 0;
    const reach = new Uint8Array(gw * gh), sp = W.spawn; const q = [[Math.floor(sp.x / s), Math.floor(sp.y / s)]];
    if (!free[q[0][0] + q[0][1] * gw]) return { err: 'spawn blocked', spawn: sp };
    reach[q[0][0] + q[0][1] * gw] = 1;
    while (q.length) { const [i, j] = q.pop(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= gw || y >= gh) continue; const k = x + y * gw; if (free[k] && !reach[k]) { reach[k] = 1; q.push([x, y]); } } }
    const G = DD.game, d = W.def, at = (pt) => pt ? { x: pt.x, y: pt.y, free: !W.hitsObstacle(pt.x, pt.y, 0.45), reach: !!reach[Math.floor(pt.x / s) + Math.floor(pt.y / s) * gw] } : null;
    let boss3 = null; if (d.bossAt) { boss3 = true; for (let dx = -1; dx <= 1; dx += 0.5) for (let dy = -1; dy <= 1; dy += 0.5) if (W.hitsObstacle(d.bossAt.x + dx, d.bossAt.y + dy, 0.3)) boss3 = false; }
    return { gw, gh, s, free: Array.from(free).join(''), reach: Array.from(reach).join(''), spawn: at(sp), boss: at(d.bossAt), boss3, exit: G.exitSpot ? at(G.exitSpot.x !== undefined ? G.exitSpot : W.wallSpot(G.exitSpot.wall, G.exitSpot.t)) : null,
      cache: at(d.cache), freeCells: Array.from(free).reduce((a, v) => a + v, 0), reachCells: Array.from(reach).reduce((a, v) => a + v, 0), w: W.w, h: W.h, obstacles: W.obstacles.length };
  }, r);
  fs.writeFileSync(out, JSON.stringify(res)); console.log(JSON.stringify(Object.assign({}, res, { free: undefined, reach: undefined })), errs.join('\n') || 'NO ERRORS'); await b.close();
})();
