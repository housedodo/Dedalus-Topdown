const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUTDIR = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUTDIR, { recursive: true });
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME); await page.waitForTimeout(800);
  await page.evaluate(() => { // the first floor with a coffee machine: a procedural one, or a painted coffee maker on a set piece
    DD.game.newRun();
    for (let n = 1; n <= DD.DATA.floors.length; n++) { DD.game.floorN = n; DD.game.loadFloor(); if (DD.world.obstacles.some((o) => o.kind === 'coffee' || o.coffee)) break; }
  });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(async () => {
    const W = DD.world, P = DD.player; const d = DD.director; d.state = 'idle'; d.queue = []; d.markers = []; for (const e of DD.enemies.list) e.dead = true;
    const cof = W.obstacles.find((o) => o.kind === 'coffee' || o.coffee); if (!cof) return 'no coffee machine';
    const cx = cof.x + cof.w / 2, cy = cof.y + cof.h / 2, k = 'cooler_a', f = W.footprint(k, false);
    const c = { kind: 'sprite', spr: k, x: cx + 0.6, y: cy + 0.9, w: f.w, h: f.h, z: 40, brk: true, hp: 3, maxHp: 3, hitT: -9, zb: 0 };
    W.obstacles.push(c);
    P.x = cx + 0.6 + f.w / 2; P.y = cy + 0.9 + f.h + 0.35; P.hp = 2; const ch0 = cof.charges;
    const dc = Math.hypot(P.x - cx, P.y - cy), dk = Math.hypot(P.x - (c.x + f.w / 2), P.y - (c.y + f.h / 2));
    DD.input.at.f = DD.now();
    await new Promise((res) => setTimeout(res, 300));
    return { dCoffee: dc.toFixed(2), dCooler: dk.toFixed(2), drunk: !!c.drunk, coffeeUsed: ch0 - cof.charges, hp: P.hp };
  });
  console.log('one press:', JSON.stringify(r)); console.log(errors.join('\n') || 'NO ERRORS'); await b.close();
})();
