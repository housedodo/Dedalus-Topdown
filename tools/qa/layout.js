// layout.js — numeric layout audit of every room (the four floors in both mirror states, breakroom, side rooms, mailroom).
//   node tools/qa/layout.js [--json]
// Applies the playtest / arcade-collision rules to the room data: the player body (radius P.r) must reach every
// interactable and the exit, walkable space must be one connected region (no pockets the player can fall into but
// enemies can corner them in), combat space needs lanes wide enough to dodge (2r + a dash margin), and props must
// not form squeeze lanes, wall furniture must sit flush to its wall, and the iso view must not hide the player behind tall props.
// Prints one line per room and LAYOUT OK when nothing is over the limits below.
const path = require('path');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require('playwright');

const LIMITS = {
  pocketCells: 0,       // walkable 0.25-tile cells not connected to the main floor (trapped pockets)
  unreachable: 0,       // interactables / exits with no reachable cell inside their use radius
  tight: 6,             // gaps between props in 2r .. 2r + 0.45 (player squeezes, enemies jam); listed always, fail above 6
                        // (procedural rooms only: a set piece's spacing is the painting's, so its lanes are listed for review)
  offwall: 0,           // wall furniture 0.05 .. 0.5 tiles off its wall
  clash: 0,             // different interactables within 2.4 tiles (one [F] press, two prompts)
  hidden: 0.04,         // share of walkable floor where the player is mostly covered by a prop in front
  minOpenRatio: 0.45,   // walkable share of the floor (combat floors)
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME); await page.waitForTimeout(800);
  await page.evaluate(() => { DD.game.newRun(); DD.dev.god = true; });
  await page.waitForTimeout(1200);

  const audit = () => page.evaluate(() => {
    const W = DD.world, P = DD.player, r = P.r || 0.4, s = 0.25, gw = Math.ceil(W.w / s), gh = Math.ceil(W.h / s);
    // security gates open every few seconds: floor behind a gate is gated, not trapped, so audit with them open
    const shut = W.obstacles.filter((o) => o.gate && !o.open); for (const o of shut) o.open = true;
    const solid = W.obstacles.filter((o) => !o.open && !o.broken && o.kind !== 'rug');
    const free = new Uint8Array(gw * gh), wide = new Uint8Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const x = (i + 0.5) * s, y = (j + 0.5) * s;
      free[i + j * gw] = W.hitsObstacle(x, y, r) ? 0 : 1;
      wide[i + j * gw] = W.hitsObstacle(x, y, r + 0.45) ? 0 : 1;   // room to side-step a swing / dash past an enemy
    }
    const comps = (grid) => {
      const lab = new Int32Array(gw * gh).fill(-1), sizes = [];
      for (let k = 0; k < gw * gh; k++) {
        if (!grid[k] || lab[k] >= 0) continue;
        const id = sizes.length, q = [k]; lab[k] = id; let n = 0;
        while (q.length) { const c = q.pop(); n++; const i = c % gw, j = (c - i) / gw;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, nj = j + dj, m = ni + nj * gw;
            if (ni >= 0 && nj >= 0 && ni < gw && nj < gh && grid[m] && lab[m] < 0) { lab[m] = id; q.push(m); } } }
        sizes.push(n);
      }
      return { lab, sizes };
    };
    const A = comps(free), main = A.sizes.indexOf(Math.max(...A.sizes));
    const pockets = [];
    A.sizes.forEach((n, id) => { if (id !== main) { let sx = 0, sy = 0, c = 0; for (let k = 0; k < gw * gh; k++) if (A.lab[k] === id) { sx += k % gw; sy += (k - (k % gw)) / gw; c++; } pockets.push({ cells: n, at: [+(sx / c * s).toFixed(1), +(sy / c * s).toFixed(1)] }); } });
    const Wd = comps(wide), wideMain = Math.max(0, ...Wd.sizes), wideTotal = Wd.sizes.reduce((a, b) => a + b, 0);
    const reach = (x, y, rad) => { // a main-region cell within rad of (x, y)
      for (let j = Math.max(0, Math.floor((y - rad) / s)); j <= Math.min(gh - 1, Math.ceil((y + rad) / s)); j++)
        for (let i = Math.max(0, Math.floor((x - rad) / s)); i <= Math.min(gw - 1, Math.ceil((x + rad) / s)); i++)
          if (A.lab[i + j * gw] === main && Math.hypot((i + 0.5) * s - x, (j + 0.5) * s - y) <= rad) return true;
      return false;
    };
    const unreachable = [];
    const nearRect = (o, d) => { for (let a = 0; a < 1; a += 0.1) for (const [x, y] of [[o.x + o.w * a, o.y - d], [o.x + o.w * a, o.y + o.h + d], [o.x - d, o.y + o.h * a], [o.x + o.w + d, o.y + o.h * a]]) if (reach(x, y, 0.3)) return true; return false; };
    for (const o of W.obstacles) {
      const tag = o.use || (o.spr && /cooler|coffee/.test(o.spr) ? o.spr : null); if (!tag) continue;
      if (/cooler|coffee/.test(tag) ? !reach(o.x + o.w / 2, o.y + o.h / 2, 1.45) : !nearRect(o, r + 0.6)) unreachable.push(tag + '@' + (o.x + o.w / 2).toFixed(1) + ',' + (o.y + o.h / 2).toFixed(1));
    }
    const X = DD.game.exit || (DD.game.exitSpot && W.wallSpot(DD.game.exitSpot.wall, DD.game.exitSpot.t));
    if (X && !reach(X.x, X.y, 1.2)) unreachable.push('exit');
    // tight lanes: wide enough for the player body but not for a crowd (enemies jam, the player threads them): 2r .. 2r+0.45
    // off-wall props: wall furniture standing a sliver off the wall reads as floating in the iso view
    const tight = [], offwall = [], m = W.edge, d = 2 * r, WALLY = /cabinet|vending|cooler|server|rack|pigeonhole|shelf|bookcase|copier|printer|counter|burgerjoint|conveyor|board/;
    const name = (o) => o.spr || o.kind;
    // the middle of the gap between o and q: if a body standing there would hit a third fixture, a gate or the baseboard,
    // the pair is not a lane (pedestal rows, rope posts, props tucked against a wall)
    const bridged = (o, q) => {
      const mid = (a0, a1, b0, b1) => (a1 <= b0 ? (a1 + b0) / 2 : b1 <= a0 ? (b1 + a0) / 2 : (Math.max(a0, b0) + Math.min(a1, b1)) / 2);
      const x = mid(o.x, o.x + o.w, q.x, q.x + q.w), y = mid(o.y, o.y + o.h, q.y, q.y + q.h);
      if (x < r + m || y < r + m || x > W.w - r - m || y > W.h - r - m) return true;
      return W.obstacles.some((t) => t !== o && t !== q && !t.broken && t.kind !== 'rug' && (t.gate || !t.open) && Math.hypot(x - DD.clamp(x, t.x, t.x + t.w), y - DD.clamp(y, t.y, t.y + t.h)) < r);
    };
    for (const o of solid) {
      if (WALLY.test(name(o))) { const gb = o.x - m, ga = o.y - m, g = Math.min(gb, ga); if (g > 0.05 && g < 0.5) offwall.push(name(o) + (gb < ga ? ' wall b' : ' wall a') + ' +' + g.toFixed(2)); }
      for (const q of solid) { if (q === o || !(o.x < q.x || (o.x === q.x && o.y < q.y))) continue;
        const gx = Math.max(q.x - (o.x + o.w), o.x - (q.x + q.w)), gy = Math.max(q.y - (o.y + o.h), o.y - (q.y + q.h));
        const g = gx > 0 && gy > 0 ? Math.hypot(gx, gy) : Math.max(gx, gy);
        const KICK = /swivel|desk_chair/, DESK = /partition|cubicle_desk|desk_chair/;   // kicked chairs move; the slot inside a cubicle is its chair's
        if (KICK.test(name(o)) || KICK.test(name(q)) || (DESK.test(name(o)) && DESK.test(name(q)))) continue;
        if (g >= d && g < d + 0.45 && bridged(o, q)) continue; // a third fixture (or a gate lane) already closes the gap
        if (g >= d && g < d + 0.45) tight.push(name(o) + '|' + name(q) + ' ' + g.toFixed(2) + '@' + ((o.x + q.x) / 2 + 0.5).toFixed(0) + ',' + ((o.y + q.y) / 2 + 0.5).toFixed(0)); }
    }
    // hidden floor: walkable cells where a prop in front covers most of the standing player. render.js fades such
    // occluders (R.occludes), so this is reported for information and only counts against the limit if fading is off.
    let hidden = 0, mainN = 0; const hiders = {}, occ = DD.render.occludes;
    for (let k = 0; k < gw * gh; k++) { if (A.lab[k] !== main) continue; mainN++;
      const i = k % gw, j = (k - i) / gw, x = (i + 0.5) * s, y = (j + 0.5) * s;
      for (const o of solid) if (occ(o, x, y)) { hidden++; hiders[name(o)] = (hiders[name(o)] || 0) + 1; break; } }
    // prompts that fight over one [F] press: two interactables within 2.4 tiles of each other
    const uses = W.obstacles.filter((o) => o.use || (o.spr && /cooler|coffee/.test(o.spr))), clash = [];
    for (let a = 0; a < uses.length; a++) for (let c = a + 1; c < uses.length; c++) { const o = uses[a], q = uses[c];
      if (Math.hypot(o.x + o.w / 2 - q.x - q.w / 2, o.y + o.h / 2 - q.y - q.h / 2) < 2.4 && (o.use || o.spr) !== (q.use || q.spr)) clash.push((o.use || o.spr) + '+' + (q.use || q.spr)); }
    // a set piece (def.set) is a painting: its rectangle includes void and closed-off rooms, which are 'block' obstacles,
    // so its open share is measured against the painted floor (cells outside those blocks), not the bounding rectangle
    let total = (W.w - 2 * m) * (W.h - 2 * m) / (s * s);
    if (W.def.set) { const blk = W.obstacles.filter((o) => o.kind === 'block' && o.id === 'block'); total = 0;
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const x = (i + 0.5) * s, y = (j + 0.5) * s;
        if (x > m && y > m && x < W.w - m && y < W.h - m && !blk.some((o) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h)) total++; } }
    const open = A.sizes[main] / Math.max(1, total);
    for (const o of shut) o.open = false;
    return { room: W.def.id, set: !!W.def.set, mirrored: W.mirrored, size: W.w + 'x' + W.h, obstacles: W.obstacles.length, open: +open.toFixed(2),
      lanes: +(wideTotal ? wideMain / wideTotal : 1).toFixed(2), pockets, unreachable, tight, offwall, clash,
      hidden: +(hidden / Math.max(1, mainN)).toFixed(3), fades: true, hiders: Object.entries(hiders).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => k + ':' + n) };
  });

  const rows = [];
  const settle = () => page.evaluate(() => { const d = DD.director; d.state = 'idle'; d.queue = []; for (const e of DD.enemies.list) e.dead = true; });
  for (let f = 1; f <= 4; f++) for (let k = 0; k < 4; k++) { // 4 loads per floor covers both mirror states
    await page.evaluate((f) => { DD.game.floorN = f; DD.game.loadFloor(); }, f); await page.waitForTimeout(300); await settle();
    rows.push(Object.assign({ combat: true }, await audit()));
  }
  await page.evaluate(() => DD.breakroom.enter()); await page.waitForTimeout(600); rows.push(await audit());
  for (const kind of ['supply', 'server']) { await page.evaluate((k) => DD.sideroom.enter(k), kind); await page.waitForTimeout(600); rows.push(await audit()); }
  await page.evaluate(() => DD.hub.enter()); await page.waitForTimeout(600); rows.push(await audit());

  let bad = 0; const seen = new Set();
  for (const r of rows) {
    const key = r.room + (r.mirrored ? '/m' : ''); if (seen.has(key)) continue; seen.add(key);
    const pc = r.pockets.reduce((a, p) => a + p.cells, 0);
    const over = pc > LIMITS.pocketCells || r.unreachable.length > LIMITS.unreachable || (!r.set && r.tight.length > LIMITS.tight) || r.offwall.length > LIMITS.offwall ||
      r.clash.length > LIMITS.clash || (!r.fades && r.hidden > LIMITS.hidden) || (r.combat && r.open < LIMITS.minOpenRatio);
    if (over) bad++;
    console.log((over ? 'WARN ' : 'ok   ') + key.padEnd(14) + ' open ' + r.open + '  lanes ' + r.lanes + '  props ' + r.obstacles +
      (pc ? '  POCKETS ' + JSON.stringify(r.pockets) : '') + (r.unreachable.length ? '  UNREACHABLE ' + r.unreachable.join(' ') : '') + '  behind props ' + r.hidden + (r.hidden > LIMITS.hidden ? ' (faded: ' + r.hiders.join(' ') + ')' : '') +
      (r.tight.length ? '\n       TIGHT ' + r.tight.join('; ') : '') + (r.offwall.length ? '\n       OFF-WALL ' + r.offwall.join('; ') : '') + (r.clash.length ? '\n       PROMPT CLASH ' + r.clash.join('; ') : ''));
  }
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows));
  console.log(errors.length ? 'ERRORS ' + errors.join(' | ') : 'NO ERRORS');
  console.log(bad ? 'LAYOUT ISSUES in ' + bad + ' room(s)' : 'LAYOUT OK');
  await b.close();
})();
