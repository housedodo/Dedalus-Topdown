// run.js — the repeatable visual / integration QA pass. Runs every check in this folder and prints PASS / FAIL.
//   node tools/qa/run.js            (all checks)
//   node tools/qa/run.js ysort hud  (only the named checks)
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium). Screenshots go to
// $QA_OUT (default: <tmp>/dyscorp-qa). See docs/VISUAL_QA.md for what each check covers.
const { spawnSync } = require('child_process');
const path = require('path');

const CHECKS = [
  // name        script         args   pass when the output contains      and never contains
  ['rooms',     'qa.js',       ['shot'], /NO ERRORS/,                       /BLOCKED|"exitClear":false/],
  ['ysort',     'ysort.js',    [],     /Y-SORT OK/,                         /WRONG ORDER/],
  ['hud',       'hudfit.js',   [],     /HUD OK/,                            /CLIPPED/],
  ['floors',    'floorqa.js',  [],     /NO ERRORS/,                         /"drunk":true,"coffeeUsed":1/],
  ['exits',     'exitqa.js',   ['3'],  /after walking in: reward[\s\S]*NO ERRORS/, /"reach":false/],
  ['onepress',  'onepress.js', [],     /"coffeeUsed":0[\s\S]*NO ERRORS/,    /"coffeeUsed":[1-9]/],
  ['smoke',     'smoke.js',    [],     /NO ERRORS/,                         /FAIL/],
  ['layout',    'layout.js',   [],     /LAYOUT OK[\s\S]*|NO ERRORS[\s\S]*LAYOUT OK/, /LAYOUT ISSUES|ERRORS /],
  ['held',      'held.js',     [],     /HELD OK[\s\S]*|NO ERRORS[\s\S]*HELD OK/, /HELD FAIL/],
  ['systems',   'systems.js',  [],     /NO ERRORS[\s\S]*SYSTEMS OK/,      /SYSTEMS FAIL/],
  ['career',    'pillars.js',  [],     /back in the mailroom[\s\S]*NO ERRORS/, /FAIL|NO BOSS|NO EXIT/],
  ['fixes',     'fixes.js',    [],     /FIXES OK/,                          /FIXES FAIL|FAIL /],
  ['bosses',    'bosses.js',   [],     /BOSSES OK/,                         /BOSSES FAIL|FAIL /],
  ['enemykit',  'enemykit.js', [],     /ENEMYKIT OK/,                       /ENEMYKIT FAIL|FAIL /],
  ['fixtures',  'fixtures.js', [],     /FIXTURES OK/,                       /FIXTURES FAIL|FAIL /],
  ['bossart',   'bossart.js',  [],     /BOSSART OK/,                        /BOSSART FAIL|FAIL /],
  ['ui',        'uiaudit.js',  [],     /UI AUDIT OK/,                       /UI AUDIT: /],
];

const only = process.argv.slice(2);
let failed = 0;
for (const [name, file, args, pass, never] of CHECKS) {
  if (only.length && !only.includes(name)) continue;
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [path.join(__dirname, file), ...args], { encoding: 'utf8', timeout: 9 * 60 * 1000, env: process.env });
  const out = (r.stdout || '') + (r.stderr || '');
  const ok = r.status === 0 && pass.test(out) && !never.test(out);
  if (!ok) failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name.padEnd(9) + ((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's');
  if (!ok) console.log(out.split('\n').slice(-12).map((l) => '     | ' + l).join('\n'));
}
console.log(failed ? failed + ' check(s) failed' : 'ALL CHECKS PASSED');
process.exit(failed ? 1 : 0);
