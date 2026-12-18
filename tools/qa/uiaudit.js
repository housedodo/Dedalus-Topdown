// uiaudit.js — typography + contrast audit. Every visible text element must use one of the two game fonts,
// be big enough to read and have a WCAG-ish contrast ratio against the surface it sits on.
//   node tools/qa/uiaudit.js            (prints the worst offenders; exits 1 when any text fails)
const path = require('path'), fs = require('fs'), os = require('os');
const GAME = 'file://' + path.resolve(__dirname, '../../index.html');
const OUT = process.env.QA_OUT || path.join(os.tmpdir(), 'dyscorp-qa'); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require('playwright');
const MIN_JERSEY = 16, MIN_PLEX = 12;           // px
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(GAME); await page.waitForTimeout(800);
  let bad = 0; const fams = new Set();
  const audit = (name) => page.evaluate((name) => {
    const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
    const lum = (c) => { const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
    const bgOf = (el) => { let c = { r: 0, g: 0, b: 0, a: 0 }; const stack = []; for (let e = el; e; e = e.parentElement) { const bg = parse(getComputedStyle(e).backgroundColor); if (bg && bg.a > 0) { stack.push(bg); if (bg.a >= .98) break; } }
      let out = { r: 14, g: 18, b: 22 }; for (let i = stack.length - 1; i >= 0; i--) { const s = stack[i]; out = { r: s.r * s.a + out.r * (1 - s.a), g: s.g * s.a + out.g * (1 - s.a), b: s.b * s.a + out.b * (1 - s.a) }; } return out; };
    const res = [], fams = {};
    for (const el of document.querySelectorAll('body *')) {
      const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim().length > 1); if (!own.length) continue;
      const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity < .1) continue;
      let vis = true; for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') { vis = false; break; } } if (!vis) continue;
      if (r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) continue;
      const fam = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(), size = parseFloat(cs.fontSize);
      fams[fam] = (fams[fam] || 0) + 1;
      const fg = parse(cs.color), bg = bgOf(el); if (!fg) continue;
      const fa = fg.a, f2 = { r: fg.r * fa + bg.r * (1 - fa), g: fg.g * fa + bg.g * (1 - fa), b: fg.b * fa + bg.b * (1 - fa) };
      const L1 = lum(f2), L2 = lum(bg), ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
      res.push({ txt: own[0].textContent.trim().slice(0, 28), fam, size, ratio: +ratio.toFixed(2), cls: (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.split(' ')[0] : '') || el.tagName });
    }
    return { res, fams };
  }, name);
  const run = async (name, fn) => {
    if (fn) { await page.evaluate(fn); await page.waitForTimeout(500); }
    await page.screenshot({ path: path.join(OUT, 'audit_' + name + '.png') });
    const { res, fams: f } = await audit(name);
    for (const k in f) fams.add(k);
    const fails = res.filter((r) => r.size < (r.fam === 'Jersey 10' ? MIN_JERSEY : MIN_PLEX) || r.ratio < 4.5 || (r.fam !== 'Jersey 10' && r.fam !== 'IBM Plex Mono'));
    bad += fails.length;
    console.log(name.padEnd(10), res.length + ' texts,', fails.length + ' fail');
    fails.slice(0, 12).forEach((r) => console.log('   ', JSON.stringify(r)));
  };
  await run('title');
  await run('handbook', () => DD.ui.show('handbook'));
  await run('files', () => DD.ui.show('files'));
  await run('hud', () => { DD.ui.hide(); DD.game.newRun(); DD.dev.god = true; });
  await page.waitForTimeout(1500);
  await run('hud2');
  await run('pause', () => DD.ui.show('pause'));
  await run('reward', () => { DD.ui.hide(); DD.game.state = 'play'; DD.rewards && DD.rewards.open ? DD.rewards.open() : DD.ui.show('reward'); });
  await run('shop', () => DD.ui.show('shop'));
  await run('dead', () => DD.ui.show('dead'));
  console.log('fonts in use:', [...fams].join(' | '));
  const fontsOk = [...fams].every((f) => f === 'Jersey 10' || f === 'IBM Plex Mono');
  console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'NO ERRORS');
  console.log(bad || !fontsOk ? 'UI AUDIT: ' + bad + ' failing texts' : 'UI AUDIT OK');
  await b.close(); process.exit(bad || !fontsOk ? 1 : 0);
})();
