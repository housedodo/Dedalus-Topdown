// set_shot.js — capture a set-piece room in the game, for checking it against its mockup (docs/SET_PIECES.md, step 9).
//
//   node tools/set_shot.js OUTDIR TAG hub|lunch|N [x,y] [--game path/to/index.html]
//
// N is the floor number (1 = atrium); hub is the Mailroom; lunch is the breakroom between floors. Writes:
//   OUTDIR/TAG_hud.png    the game as played (HUD, player at spawn or x,y; enemies cleared, god mode)
//   OUTDIR/TAG_clean.png  the canvas only, camera pinned to the plate centre at zoom 1, no player, NPCs, loot or FX:
//                         pixel-aligned with the mockup (the viewport is resized to the plate, e.g. 1344x675 for
//                         the breakroom), so tools/set_compare.py can score it
// Prints NO ERRORS, or the page errors it saw. --game points at another build (an old checkout, for a baseline); a
// floor that is not a set piece gets only the _hud shot.
const path = require('path'); const { chromium } = require('playwright');
const args = process.argv.slice(2); const gi = args.indexOf('--game');
const GAME = 'file://' + path.resolve(gi >= 0 ? args.splice(gi, 2)[1] : path.join(__dirname, '..', 'index.html'));
const [out, tag, which, at] = args;
if (!out || !tag || !which) { console.log('usage: node tools/set_shot.js OUTDIR TAG hub|lunch|N [x,y] [--game index.html]'); process.exit(1); }
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1344, height: 756 }, deviceScaleFactor: 1 });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto(GAME); await p.waitForTimeout(900);
  if (which === 'hub') { await p.evaluate(() => { DD.hub.enter(); }); await p.waitForTimeout(1500); }
  else if (which === 'lunch') { await p.evaluate(() => { DD.game.newRun(); DD.dev.god = true; }); await p.waitForTimeout(1200); await p.evaluate(() => { DD.breakroom.enter(); DD.ui.hide(); }); await p.waitForTimeout(1500); }
  else {
    await p.evaluate(() => { DD.game.newRun(); DD.dev.god = true; }); await p.waitForTimeout(1200);
    await p.evaluate((n) => { DD.game.floorN = n; DD.game.loadFloor(); DD.dev.god = true; }, +which); await p.waitForTimeout(2800);
  }
  const clear = () => p.evaluate(() => { const d = DD.director; if (DD.game.phase === 'floor') { d.state = 'idle'; d.queue = []; d.markers = []; } for (const e of DD.enemies.list) e.dead = true; DD.enemies.list.length = 0; });
  await clear(); await p.waitForTimeout(400); await clear();
  await p.evaluate((at) => { const W = DD.world, P = DD.player, s = at ? { x: +at.split(',')[0], y: +at.split(',')[1] } : W.spawn; P.x = s.x; P.y = s.y; W.resolve(P); }, at || '');
  await p.waitForTimeout(3200); await clear(); await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(out, tag + '_hud.png') });
  const isSet = await p.evaluate(() => !!(DD.world.def && DD.world.def.set && DD.setArt && DD.setArt[DD.world.def.set]));
  if (isSet) {
    await p.evaluate(() => {
      const G = DD.game, W = DD.world, P = DD.player, iso = DD.iso, A = DD.setArt[W.def.set];
      G.state = 'paused'; DD.loot.list.length = 0; DD.hazards.list.length = 0; W.staticHazards = []; if (DD.fx.reset) DD.fx.reset();
      P.x = -50; P.y = -50; if (DD.hub) for (const o of DD.hub.npcs) o.hide = true;
      W.obstacles = W.obstacles.filter((o) => o.kind !== 'npc');
      const cam = { x: iso.sx(0, 0) + (A.w / 2 - A.origin[0]), y: iso.sy(0, 0) + (A.h / 2 - A.origin[1]) + (A.h % 2) * 0.5 }; // an odd plate height centres on a half pixel: the renderer rounds both halves up
      const draw = DD.render.draw; DD.render.draw = function () { iso.camSX = cam.x; iso.camSY = cam.y; iso.zoom = 1; return draw.apply(this, arguments); };
    });
    await p.evaluate(() => { for (const e of document.querySelectorAll('body *')) e.style.visibility = 'hidden'; document.getElementById('game').style.visibility = 'visible'; });
    const size = await p.evaluate(() => { const A = DD.setArt[DD.world.def.set]; return { width: A.w, height: A.h }; });
    if (size.width !== 1344 || size.height !== 756) { await p.setViewportSize(size); await p.waitForTimeout(400); }
    await p.waitForTimeout(500);
    await p.locator('#game').screenshot({ path: path.join(out, tag + '_clean.png') });
  }
  console.log(errs.join('\n') || 'NO ERRORS'); await b.close();
})();
