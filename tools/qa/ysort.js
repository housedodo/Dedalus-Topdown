// ysort.js — draw-order audit. For every fixture in every room, stand the player against each side (both ends and the
// middle) and check the depth keys render.js would sort by: north/west of a fixture → drawn behind it, south/east →
// drawn in front. Also saves crops of a few hand-picked cases for a visual look.
//   node tools/qa/ysort.js
const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUTDIR = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUTDIR, { recursive: true });
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME); await page.waitForTimeout(500);
  const rooms = ['breakroom', 'mailroom', 'supply', 'server', 'f1', 'f2', 'f3', 'f4'];
  let bad = 0, checks = 0;
  for (const room of rooms) {
    const r = await page.evaluate((room) => {
      const G = DD.game;
      if (room === 'breakroom') { G.newRun(); DD.breakroom.enter(); } else if (room === 'mailroom') DD.hub.enter();
      else if (room[0] === 'f') { G.newRun(); G.floorN = +room[1]; G.loadFloor(); } else { G.newRun(); DD.sideroom.enter(room); }
      const W = DD.world, P = DD.player, pr = P.r || 0.35, out = [];
      // slices exactly as render.js splits them; the key itself comes from DD.render.obstacleKey
      const keys = (o) => { const n = o.draw ? 1 : DD.decor.segments(o), ks = []; for (let i = 0; i < n; i++) ks.push({ a: i / n, b: (i + 1) / n }); return ks; };
      let checks = 0;
      for (const o of W.obstacles) {
        if (o.w < 0.3 && o.h < 0.3) continue;
        const ks = keys(o), along = o.w >= o.h, g = pr + 0.05;
        const spots = [];
        for (const u of [0.12, 0.5, 0.88]) {
          spots.push({ side: 'north', x: o.x + o.w * u, y: o.y - g, behind: true });
          spots.push({ side: 'south', x: o.x + o.w * u, y: o.y + o.h + g, behind: false });
          spots.push({ side: 'west', x: o.x - g, y: o.y + o.h * u, behind: true });
          spots.push({ side: 'east', x: o.x + o.w + g, y: o.y + o.h * u, behind: false });
        }
        for (const s of spots) {
          if (W.hitsObstacle(s.x, s.y, pr * 0.9)) continue; // the player can't stand there
          const t = along ? (s.x - o.x) / o.w : (s.y - o.y) / o.h, len = along ? o.w : o.h;
          for (const k of ks) { // every slice the player sprite can overlap on screen (within 1.2 tiles along the fixture)
            if ((k.a - t) * len > 1.2 || (t - k.b) * len > 1.2) continue;
            const kd = DD.render.obstacleKey(o, k.a, k.b, s.x, s.y), pd = s.x + s.y, drawnBehind = pd < kd; checks++;
            if (drawnBehind !== s.behind) out.push((o.spr || o.kind || o.use) + ' ' + s.side + ' slice ' + k.a.toFixed(2) + ' @' + s.x.toFixed(1) + ',' + s.y.toFixed(1) + ' player ' + pd.toFixed(2) + ' vs ' + kd.toFixed(2));
          }
        }
      }
      return { checks, bad: out };
    }, room);
    checks += r.checks; bad += r.bad.length;
    console.log(room.padEnd(9), r.checks + ' placements', r.bad.length ? r.bad.length + ' WRONG ORDER' : 'ok');
    for (const l of r.bad.slice(0, 8)) console.log('   ', l);
  }
  console.log(checks + ' placements,', bad ? bad + ' Y-SORT DEFECTS' : 'Y-SORT OK');
  console.log(errors.join('\n') || 'NO ERRORS');
  await b.close();
})();
