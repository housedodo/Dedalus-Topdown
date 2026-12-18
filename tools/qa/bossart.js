// bossart.js — the painted boss sheets (src/bossart2.js): every frame named in def.boss.pmap exists, nothing is drawn missing,
// and (with --shots DIR) a screenshot of each boss mid-fight is written for a look.
//   node tools/qa/bossart.js [--shots DIR]     prints BOSSART OK
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require('playwright');
const si = process.argv.indexOf('--shots'), SH = si > 0 ? process.argv[si + 1] : null;
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [], fails = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(800);
  const miss = await page.evaluate(() => {
    const out = [];
    for (const id of ['tally', 'harlan', 'ottis', 'daedalus']) {
      const b = DD.DATA.enemies[id].boss, A = DD.bossArt[id]; if (!A) { out.push(id + ': no art'); continue; }
      if (!A.portrait) out.push(id + ': no portrait'); if (!A.frames.defeat) out.push(id + ': no defeat');
      const walk = (v) => Array.isArray(v) ? v.forEach(walk) : (v && typeof v === 'object') ? Object.values(v).forEach(walk) : (!A.frames[v] && out.push(id + ': ' + v));
      walk(b.pmap);
    }
    return out;
  });
  if (miss.length) { fails.push('frames'); console.log('FAIL missing', miss.join(', ')); } else console.log('ok   every pmap frame exists');
  if (SH) {
    fs.mkdirSync(SH, { recursive: true });
    const floorOf = { tally: 5, harlan: 6, ottis: 7, daedalus: 8 };
    for (const id of Object.keys(floorOf)) {
      await page.evaluate(({ id, f }) => { DD.dev.god = true; DD.game.newRun(); DD.game.floorN = f; DD.game.loadFloor(); DD.game.phase = 'floor'; const e = DD.bosses.spawn(id); e.hold = 0; window.__boss = e; }, { id, f: floorOf[id] });
      for (let i = 0; i < 14; i++) {
        await page.evaluate((i) => { const e = window.__boss, P = DD.player; P.hp = P.maxHp; if (e.state === 'move' || e.state === 'idle') e.cd = Math.min(e.cd, 0.1); if (Math.hypot(P.x - e.x, P.y - e.y) > 6) { P.x = e.x - 4; P.y = e.y + 3; } if (i === 7) e.hp = e.maxHp * (e.def.boss.phase3 ? 0.5 : 0.4); if (i === 11 && e.def.boss.phase3) e.hp = e.maxHp * 0.25; }, i);
        await page.waitForTimeout(700);
        if (i % 2 === 1) await page.screenshot({ path: path.join(SH, id + '_' + String(i).padStart(2, '0') + '.png') });
      }
    }
  }
  if (errors.length) { fails.push('errors'); console.log('FAIL page errors', errors.slice(0, 3).join(' | ')); }
  await browser.close(); console.log(fails.length ? 'BOSSART FAIL' : 'BOSSART OK'); process.exit(fails.length ? 1 : 0);
})();
