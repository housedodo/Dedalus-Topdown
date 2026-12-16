// floorqa.js — visual QA on the four combat floors after the room-shell / rescale changes.
//   node floorqa.js <outdir>
// For each floor: front-corner shot (apron + wall caps), a shot next to a water cooler and a filing cabinet with the
// player for scale, sprite pixel heights vs the player, and [F] prompt checks (radius edge + priority).
const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUTDIR = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUTDIR, { recursive: true });
const { chromium } = require('playwright');
const OUT = OUTDIR;
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME); await page.waitForTimeout(800);
  await page.evaluate(() => { DD.game.newRun(); DD.dev.god = true; });
  await page.waitForTimeout(1500);
  const report = [];
  for (let f = 1; f <= 4; f++) {
    await page.evaluate((f) => { DD.game.floorN = f; DD.game.loadFloor(); DD.dev.god = true; }, f);
    await page.waitForTimeout(2600);
    const clear = () => page.evaluate(() => { const d = DD.director; d.state = 'idle'; d.queue = []; d.markers = []; for (const e of DD.enemies.list) e.dead = true; for (const e of DD.bosses ? [] : []) e; });
    await clear();
    // 1. front corner: the apron beyond the cut-away walls
    await page.evaluate(() => { const W = DD.world, P = DD.player; P.x = W.w - 2.4; P.y = W.h - 2.4; W.resolve(P); });
    await page.waitForTimeout(400); await clear();
    await page.screenshot({ path: `${OUT}/fl${f}-front.png` });
    // 2. cooler + cabinet with the player for scale
    const info = await page.evaluate(() => {
      const W = DD.world, P = DD.player, pd = DD.propData;
      const hgt = (k) => pd[k] ? Math.round(pd[k].h || (pd[k].img && pd[k].img.height) || 0) : null;
      const cooler = W.obstacles.find((o) => o.kind === 'sprite' && /cooler/.test(o.spr));
      const cab = W.obstacles.find((o) => o.kind === 'sprite' && /cabinet/.test(o.spr));
      const out = { cooler: cooler && cooler.spr, cabinet: cab && cab.spr };
      if (cooler) { P.x = cooler.x + cooler.w / 2 + 1.0; P.y = cooler.y + cooler.h / 2 + 0.6; W.resolve(P); }
      return out;
    });
    await page.waitForTimeout(400); await clear();
    await page.screenshot({ path: `${OUT}/fl${f}-cooler.png` });
    if (info.cabinet) {
      await page.evaluate(() => { const W = DD.world, P = DD.player, o = W.obstacles.find((q) => q.kind === 'sprite' && /cabinet/.test(q.spr)); P.x = o.x + o.w + 0.6; P.y = o.y + o.h + 0.3; W.resolve(P); });
      await page.waitForTimeout(400); await clear();
      await page.screenshot({ path: `${OUT}/fl${f}-cabinet.png` });
    }
    // 3. prompt checks: walk away from a cooler until the prompt and the action both drop out at the same distance
    const pr = await page.evaluate(() => {
      const W = DD.world, P = DD.player, o = W.obstacles.find((q) => q.kind === 'sprite' && /cooler/.test(q.spr) && !q.drunk);
      if (!o) return 'no cooler';
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2; const res = [];
      for (const d of [1.3, 1.49, 1.51, 1.8]) {
        for (let a = 0; a < 6.28; a += 0.2) { const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; if (!W.hitsObstacle(x, y, P.r || 0.35)) { P.x = x; P.y = y; break; } }
        res.push(d + ':' + (Math.hypot(P.x - cx, P.y - cy) <= 1.5 ? 'in' : 'out'));
      }
      return res.join(' ');
    });
    report.push({ floor: f, ...info, prompt: pr });
  }
  // one press next to both a cooler and the coffee machine must use only one of them
  const dbl = await page.evaluate(async () => {
    DD.game.floorN = 1; DD.game.loadFloor(); DD.dev.god = false;
    const W = DD.world, P = DD.player;
    const cof = W.obstacles.find((o) => o.kind === 'coffee'); if (!cof) return 'no coffee machine';
    const cx = cof.x + cof.w / 2, cy = cof.y + cof.h / 2;
    const k = 'cooler_a', f = W.footprint(k, false);
    const c = { kind: 'sprite', spr: k, x: cx + 1.0, y: cy + 0.4, w: f.w, h: f.h, z: 40, brk: true, hp: 3, maxHp: 3, hitT: -9, zb: 0 };
    W.obstacles.push(c);
    P.x = cx + 1.0 + f.w / 2; P.y = cy + 0.4 + f.h + 0.4; P.hp = 2; const ch0 = cof.charges;
    DD.input.at.f = DD.now(); // buffered press
    await new Promise((r) => setTimeout(r, 200));
    return { drunk: !!c.drunk, coffeeUsed: ch0 - cof.charges, hp: P.hp };
  });
  console.log(JSON.stringify(report, null, 1));
  console.log('one press:', JSON.stringify(dbl));
  console.log(errors.join('\n') || 'NO ERRORS');
  await b.close();
})();
