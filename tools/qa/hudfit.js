// hudfit.js — every HUD text slot must fit: no clipped labels, no overlap with the clock.
//   node hudfit.js            (1280x720 and 1024x576)
const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUTDIR = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUTDIR, { recursive: true });
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [vw, vh] of [[1280, 720], [1024, 576]]) {
    const page = await b.newPage({ viewport: { width: vw, height: vh } });
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(GAME); await page.waitForTimeout(600);
    await page.evaluate(() => { DD.game.newRun(); DD.dev.god = true; }); await page.waitForTimeout(1200);
    const res = await page.evaluate(async () => {
      const G = DD.game, D = DD.DATA, out = [];
      const labels = ['Floor clear — reach the exit', 'Elevator up when ready', 'Elevator when ready', 'Exit when ready', 'Ambush!', 'Wave 4 / 4', 'STAND BY'];
      for (const f of D.floors) { labels.push('Review: ' + f.name); }
      const objs = ['Clock past turnstile checkpoints 3/3', 'Clear jammed Xerox stations 3/3', 'Deactivate broadcasting arrays 3/3', 'Defeat the VP of Hunting'];
      for (const o of objs) labels.push('Objective: ' + o);
      const wait = () => new Promise((r) => setTimeout(r, 120));
      const fits = (id) => { const e = document.getElementById(id); return e ? { ok: e.scrollWidth <= e.clientWidth + 1, sw: e.scrollWidth, cw: e.clientWidth, r: e.getBoundingClientRect() } : null; };
      const clock = document.getElementById('clock'), cr = clock && clock.getBoundingClientRect();
      for (const L of labels) {
        G.waveLabel = L; await wait();
        const w = fits('waveInfo'), bx = document.querySelector('.wavebox'), box = bx.getBoundingClientRect(), cs = getComputedStyle(bx), inner = bx.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); w.ok = w.ok && w.sw <= inner + 1; w.cw = Math.round(inner);
        out.push({ slot: 'wave', text: L, ok: w.ok && (!cr || box.right < cr.left - 8), sw: w.sw, cw: w.cw, right: Math.round(box.right), clockLeft: cr && Math.round(cr.left) });
      }
      for (const id of ['floorName', 'objective', 'clockLabel', 'clockTime']) { const f = fits(id); if (f) out.push({ slot: id, text: document.getElementById(id).textContent, ok: f.ok, sw: f.sw, cw: f.cw }); }
      return out;
    });
    for (const r of res) if (!r.ok) { bad++; console.log(vw + 'x' + vh, 'CLIPPED', JSON.stringify(r)); }
    console.log(vw + 'x' + vh, res.length, 'slots checked', errors.length ? errors.join(' | ') : '');
    await page.close();
  }
  console.log(bad ? bad + ' HUD DEFECTS' : 'HUD OK');
  await b.close();
})();
