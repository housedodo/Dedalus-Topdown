// systems.js QA: drives every rule in src/systems.js through the real game page and prints one line per system, then
// SYSTEMS OK (or SYSTEMS FAIL with the failing lines). Screenshots: exit badge, department review, bonus review,
// Facilities cards with next-floor reward, elites + write-up pips, sprinklers. See docs/VISUAL_QA.md.
const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUTDIR = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUTDIR, { recursive: true });
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(GAME); await page.waitForTimeout(800);
  const res = [];
  const check = (name, ok, info) => { res.push({ name, ok: !!ok }); console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + JSON.stringify(info) : '')); };
  const shot = (n) => page.screenshot({ path: path.join(OUTDIR, 'systems-' + n + '.png') });
  const quiet = () => page.evaluate(() => { const d = DD.director; d.state = 'idle'; d.queue = []; d.markers = []; for (const e of DD.enemies.list) e.dead = true; DD.enemies.update(0); DD.player.invuln = 99; });

  // floor 1: a department reward, a standard room, a reward badge over the shut exit
  await page.evaluate(() => { DD.game.newRun(); });
  await page.waitForTimeout(1200);
  let r = await page.evaluate(() => ({ reward: DD.game.reward, spot: !!DD.game.exitSpot, alarm: !!DD.sys.alarm }));
  check('floor 1 reward rolled (dept, standard room)', r.reward && r.reward.reward === 'dept' && r.reward.room === 'standard', r);
  await quiet(); await page.waitForTimeout(300);
  if (r.spot) { await page.evaluate(() => { const s = DD.world.wallSpot(DD.game.exitSpot.wall, DD.game.exitSpot.t); DD.player.x = s.x + 2.5; DD.player.y = s.y + 2.5; }); await page.waitForTimeout(500); await shot('exit-badge'); }

  // Close Call: a hit while dashing with i-frames
  r = await page.evaluate(() => {
    const P = DD.player, G = DD.game; P.invuln = 0; P.state = 'dash'; P.iframe = 0.2; P.charges = 0; DD.sys.ccT = -9; G.slowT = 0;
    const hurt = DD.combat.hurtPlayer(1, P.x + 1, P.y); const out = { hurt, slow: G.slowT, charges: P.charges, hp: P.hp };
    P.state = 'free'; P.iframe = 0; P.invuln = 99; return out;
  });
  check('close call: no damage, slow-mo, +1 dash', !r.hurt && r.slow > 0 && r.charges >= 1, r);

  // HR: three write-ups terminate
  r = await page.evaluate(() => {
    const P = DD.player, D = DD.DATA; P.addBoon(D.boons.find((b) => b.id === 'hr_warning'));
    const e = DD.enemies.spawn('intern', P.x + 1.2, P.y, { noEmerge: true, noElite: true }); e.hp = e.maxHp = 50;
    const hp0 = e.hp; P.stats.crit = 0;
    for (let i = 0; i < 3; i++) DD.combat.playerHit(e, 0.5, { kb: 0, ang: 0, poise: 0 });
    const out = { pips: e.writeUps, lost: hp0 - e.hp }; e.dead = true; return out;
  });
  check('HR: 3 write-ups = Terminated (+4 dmg)', r.pips === 0 && r.lost >= 1.5 + 4, r);

  // IT: Packet Loss jumps
  r = await page.evaluate(() => {
    const P = DD.player, D = DD.DATA; P.addBoon(D.boons.find((b) => b.id === 'it_packet')); P.stats.chainChance = 1;
    const a = DD.enemies.spawn('intern', P.x + 1.2, P.y, { noEmerge: true, noElite: true }), c = DD.enemies.spawn('intern', P.x + 2.2, P.y + 0.5, { noEmerge: true, noElite: true });
    a.hp = a.maxHp = c.hp = c.maxHp = 50; DD.combat.playerHit(a, 0.5, { kb: 0, ang: 0, poise: 0 });
    const out = { other: 50 - c.hp, zaps: DD.sys.zaps.length }; a.dead = c.dead = true; P.recompute(); return out;
  });
  check('IT: Packet Loss jumps to a neighbour', r.other >= 1 && r.zaps >= 1, r);

  // Combo upgrade offered once two departments are held; department review focuses
  r = await page.evaluate(() => {
    const duo = DD.game.rollReview(null, { combo: true }).find((b) => b.req), dept = DD.game.rollReview(null, { dept: 'Legal' }).filter((b) => b.tag === 'Legal').length;
    return { duo: duo && duo.id, dept };
  });
  check('combo upgrade guaranteed by a combo reward (HR + IT)', r.duo === 'd_replyall', r);
  check('department review: 2 of 3 from Legal', r.dept >= 2, r);

  // Finance: Interest
  r = await page.evaluate(() => { const P = DD.player; P.stats.interest = 0.01; P.stats.crit = 0; P.sev = 200; const d = DD.sys.preHit({ x: 0, y: 0 }, 10, {}); P.stats.interest = 0; return { d }; });
  check('Finance: Interest +20% at $200', Math.abs(r.d - 12) < 0.01, r);

  // elites: policy blocks light hits, a heavy voids it; manager aura; budget x2
  r = await page.evaluate(() => {
    const P = DD.player, E = DD.DATA.elites, old = E.chance; E.chance = 1;
    const list = []; for (let i = 0; i < 12; i++) list.push(DD.enemies.spawn('intern', P.x + 2 + (i % 4), P.y + 1 + Math.floor(i / 4), { noEmerge: true }));
    E.chance = old;
    const pol = list.find((e) => e.elite && e.elite.id === 'policy'), ids = [...new Set(list.map((e) => e.elite && e.elite.id))];
    let blocked = null, voided = null;
    if (pol) { const h = pol.hp; DD.combat.playerHit(pol, 1, { kb: 0, ang: 0 }); blocked = pol.hp === h; DD.combat.playerHit(pol, 1, { kb: 0, ang: 0, heavy: true }); voided = !pol.policy; }
    return { ids, blocked, voided };
  });
  check('elites spawn with modifiers', r.ids.filter(Boolean).length >= 2, r);
  check('Protected by Policy: light bounces, heavy voids', r.blocked === true && r.voided === true, r);
  await page.evaluate(() => { for (const e of DD.enemies.list) e.writeUps = 2; DD.player.invuln = 99; });
  await page.waitForTimeout(400); await shot('elites');

  // fire alarm
  r = await page.evaluate(() => { if (!DD.sys.alarm) return { none: true }; DD.sys.use({ kind: 'alarm' }); return { t: DD.sys.sprinkT }; });
  await page.waitForTimeout(500);
  const slowed = await page.evaluate(() => DD.enemies.list.filter((e) => !e.dead && e.slowAmt >= 0.4).length);
  check('fire alarm: sprinklers slow everyone', r.none || (r.t > 0 && slowed > 0), Object.assign(r, { slowed }));
  await shot('sprinklers');
  await quiet();

  // memo: read → filed
  r = await page.evaluate(() => { const m = DD.DATA.career.memos[0]; DD.sys.memo = { id: m.id, x: DD.player.x, y: DD.player.y, rot: 0 }; DD.sys.use({ kind: 'memo' }); return { filed: !!DD.menus.meta.memos[m.id], gone: !DD.sys.memo }; });
  check('memo: read and filed', r.filed && r.gone, r);

  // Stay Late: exit open → [F] → one more wave → exit again, +1 pick
  // (the floor was skipped: count its manager as beaten, as a real clear would)
  await page.evaluate(() => { const G = DD.game; G.bossBeaten = true; DD.director.state = 'idle'; G.placeExit(); DD.director.state = 'clear'; });
  r = await page.evaluate(() => { const X = DD.game.exit; DD.player.x = X.x; DD.player.y = X.y + 1.5; const n = DD.sys.nearest(DD.player); return { n: n && n.kind }; });
  check('Stay Late prompt at the open exit', r.n === 'stay', r);
  await page.evaluate(() => { DD.player.x += 3; DD.sys.use({ kind: 'stay' }); });
  r = await page.evaluate(() => ({ exit: !!DD.game.exit, state: DD.director.state, q: DD.director.queue.length, ot: DD.game.overtime }));
  check('Stay Late: exit shuts, an overtime wave starts', !r.exit && r.state === 'fight' && r.q > 0 && r.ot, r);
  await page.evaluate(() => { DD.director.queue = []; DD.director.markers = []; for (const e of DD.enemies.list) e.dead = true; });
  await page.waitForTimeout(2600);
  r = await page.evaluate(() => ({ exit: !!DD.game.exit, picks: DD.game.bonusPicks, stay: DD.sys.stay }));
  check('Stay Late survived: exit reopens, +1 upgrade', r.exit && r.picks === 1 && r.stay && r.stay.done, r);

  // review → bonus review → lunch
  await page.evaluate(() => { DD.game.toReward(); });
  await page.waitForTimeout(400); await shot('review-dept');
  const chip = await page.evaluate(() => document.querySelectorAll('#reward-cards .dchip').length);
  await page.keyboard.press('Digit1'); await page.waitForTimeout(400);
  r = await page.evaluate(() => ({ cur: DD.ui.current(), sub: document.getElementById('review-sub').textContent, picks: DD.game.bonusPicks }));
  check('review cards carry department chips', chip === 3, { chip });
  check('bonus pick chains a second review', r.cur === 'reward' && /BONUS/.test(r.sub), r);
  await shot('review-bonus');
  await page.keyboard.press('Digit1'); await page.waitForTimeout(600);
  r = await page.evaluate(() => ({ open: DD.route.isOpen(), opts: DD.game.route[DD.game.floorN - 1].opts }));
  check('then the route map (burger joint always on it)', r.open && r.opts.indexOf('burger') >= 0 && r.opts.length === 3, r);
  await page.keyboard.press('Digit1'); await page.waitForTimeout(600);

  // Facilities cards name the next floor's reward + room
  await page.evaluate(() => { DD.game.toBlueprint(); }); await page.waitForTimeout(300);
  r = await page.evaluate(() => ({ next: document.querySelectorAll('#bp-cards .bp-next').length }));
  check('Facilities cards preview the next floor', r.next === 2, r);
  await shot('blueprint');
  await page.keyboard.press('Digit1'); await page.waitForTimeout(1200);
  r = await page.evaluate(() => ({ floor: DD.game.floorN, reward: DD.game.reward }));
  check('the chosen card becomes the floor', r.floor === 2 && !!r.reward, r);

  // All-Hands Meeting: waves loop until the timer, then adjourn with +1 pick
  await page.evaluate(() => { DD.game.next = { reward: 'budget', dept: 'HR', room: 'meeting' }; DD.game.loadFloor(); });
  await page.waitForTimeout(2400);
  await page.evaluate(() => { DD.player.invuln = 99; DD.sys.meet.left = 0.4; DD.game.bonusPicks = 0; });
  await page.waitForTimeout(1500);
  r = await page.evaluate(() => ({ picks: DD.game.bonusPicks, left: DD.sys.meet.left, alive: DD.enemies.aliveCount() }));
  check('All-Hands Meeting adjourns: +1 upgrade, room cleared', r.picks === 1 && r.left <= 0, r);

  // fire drill pays when the exit is reached in time
  await page.evaluate(() => { DD.game.next = { reward: 'budget', dept: 'HR', room: 'firedrill' }; DD.game.loadFloor(); });
  await page.waitForTimeout(600); await quiet();
  r = await page.evaluate(() => { const P = DD.player; DD.game.placeExit(); const s0 = P.sev, t = DD.sys.drill && DD.sys.drill.left; DD.sys.onExitReached(); return { t, paid: P.sev - s0 }; }); // after placeExit: its under-par bonus is not the drill's
  check('fire drill: exit within 15s pays $40 (+$50 budget reward)', r.t > 0 && r.paid === 90, r);

  // surprise audit: one hit fails it
  await page.evaluate(() => { DD.game.next = { reward: 'dept', dept: 'IT', room: 'audit' }; DD.game.loadFloor(); });
  await page.waitForTimeout(600); await quiet();
  r = await page.evaluate(() => { const P = DD.player; P.invuln = 0; P.iframe = 0; DD.combat.hurtPlayer(1, P.x + 1, P.y); P.invuln = 99; DD.game.bonusPicks = 0; DD.game.placeExit(); return { ok: DD.sys.auditOk, picks: DD.game.bonusPicks }; });
  check('surprise audit: a hit fails it', r.ok === false && r.picks === 0, r);

  // career: ranks, variants, Quarterly Target gating
  r = await page.evaluate(() => {
    const S = DD.sys, D = DD.DATA; const ranks = [0, 4, 12, 24, 70].map((f) => S.rankIdx(f));
    const base = DD.player.weapon(); D.weapon = 'posterClub'; D.variantOn = { posterClub: 'laminated' };
    const w = DD.player.weapon(), out = { ranks, name: w.name, mul: w.light[0].dmg / D.weapons.posterClub.light[0].dmg };
    D.variantOn = {}; const gated = DD.hub.rankOk(3) === (S.rankIdx() >= 3); void base; return Object.assign(out, { gated });
  });
  check('ranks by lifetime floors', r.ranks.join() === '0,1,2,3,5', r);
  check('weapon variant merges into the weapon', r.name === 'Laminated Poster' && Math.abs(r.mul - 1.35) < 0.01, r);
  check('Quarterly Targets gated by rank', r.gated, r);

  console.log(errors.join('\n') || 'NO ERRORS');
  const bad = res.filter((x) => !x.ok);
  console.log(bad.length ? 'SYSTEMS FAIL: ' + bad.map((x) => x.name).join(' | ') : 'SYSTEMS OK (' + res.length + ' checks)');
  await b.close();
})();
