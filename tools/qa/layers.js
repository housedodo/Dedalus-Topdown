// layers.js — layer audit of the four painted floors, using the real sprite pixels (not just footprints).
//   node tools/qa/layers.js
// For every walkable half-tile cell it asks two questions, using the same depth key as render.js:
//   feet-on-art   a prop that is drawn BEHIND the player has opaque pixels where the player's feet are
//                 (the player seems to stand on painted furniture: a collision footprint smaller than the painting);
//   hidden        props drawn IN FRONT cover the player's body (more than 30% of the sprite box): the occluder fade
//                 has to carry the player here, so this is where the view stops being clear.
// Prints one line per room and writes overlays (red = >50% hidden, orange = >30%, yellow = >20%) to QA_OUT.
const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUT = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const LIMITS = { feetOnArt: 0.01, hidden: 0.40 }; // share of walkable cells; hidden is a ceiling to bring down, see docs/SET_PIECES.md
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1344, height: 756 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME); await page.waitForTimeout(1200);
  let bad = 0;
  for (const f of [1, 2, 3, 4]) {
    const r = await page.evaluate(async (f) => {
      const G = DD.game; G.newRun(); G.floorN = f; G.loadFloor(); const W = DD.world, S = DD.setArt[W.def.set], [ox, oy] = S.origin;
      const load = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src; });
      const alpha = {};
      for (const o of W.obstacles) {
        if (o.kind !== 'plate' || !o.id || o.glass || alpha[o.id] || !S.sprites[o.id]) continue;
        const a = S.sprites[o.id], im = await load(a.src), c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
        const g = c.getContext('2d'); g.drawImage(im, 0, 0); alpha[o.id] = { x: a.x, y: a.y, w: im.width, h: im.height, d: g.getImageData(0, 0, im.width, im.height).data };
      }
      const solid = W.obstacles.filter((o) => alpha[o.id]);
      const px = (A, X, Y) => { const i = Math.floor(X - A.x), j = Math.floor(Y - A.y); return i >= 0 && j >= 0 && i < A.w && j < A.h && A.d[(j * A.w + i) * 4 + 3] > 128; };
      let cells = 0, stand = 0, hidden = 0; const hid = [], feet = [], by = {};
      for (let y = 1; y < W.h - 1; y += 0.5) for (let x = 1; x < W.w - 1; x += 0.5) {
        if (W.hitsObstacle(x, y, 0.3)) continue; cells++;
        const fx = (x - y) * 32 + ox, fy = (x + y) * 16 + oy - (W.elevAt ? W.elevAt(x, y) : 0), pd = x + y;
        let st = 0, cv = 0, who = '', cw = '';
        for (const o of solid) {
          if (Math.abs(o.x + o.w / 2 - x) > o.w / 2 + 4 || Math.abs(o.y + o.h / 2 - y) > o.h / 2 + 4) continue;
          const A = alpha[o.id], behind = DD.render.obstacleKey(o, 0, 1, x, y) < pd; let hit = 0, tot = 0;
          if (behind) { for (let dx = -8; dx <= 8; dx += 2) for (let dy = -5; dy <= 3; dy += 2) { tot++; if (px(A, fx + dx, fy + dy)) hit++; } if (hit / tot > 0.25 && hit / tot > st) { st = hit / tot; who = o.id; } }
          else { for (let dx = -9; dx <= 9; dx += 3) for (let dy = -56; dy <= -6; dy += 5) { tot++; if (px(A, fx + dx, fy + dy)) hit++; } if (hit / tot > cv) { cv = hit / tot; cw = o.id; } }
        }
        if (st > 0) { stand++; feet.push([x, y, who]); }
        if (cv > 0.3) { hidden++; by[cw] = (by[cw] || 0) + 1; }
        if (cv > 0.2) hid.push([x, y, cv]);
      }
      return { set: W.def.set, cells, stand, hidden, hid, feet, org: S.origin, top: Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 4) };
    }, f);
    const fo = r.stand / r.cells, hd = r.hidden / r.cells;
    console.log((fo > LIMITS.feetOnArt ? 'WARN' : 'ok  '), 'floor', f, r.set.padEnd(10), 'walkable', r.cells, '| feet-on-art', (100 * fo).toFixed(1) + '%', '| hidden', (100 * hd).toFixed(1) + '%', 'mostly by', r.top.map((t) => t[0] + ':' + t[1]).join(' '));
    if (hd > LIMITS.hidden) bad++;
    fs.writeFileSync(path.join(OUT, 'layers-' + r.set + '.json'), JSON.stringify({ hid: r.hid, feet: r.feet, org: r.org }));
  }
  console.log(errors.length ? errors.join('\n') : 'NO ERRORS');
  console.log(bad ? bad + ' room(s) above the hidden ceiling' : 'LAYERS OK');
  await b.close();
})();
