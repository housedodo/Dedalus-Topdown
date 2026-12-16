/* dev.js — playtest / tuning panel. Toggle with the ` (backquote) key. Everything here pokes the same public
 * objects the game uses, so it doubles as a map of the hooks you can build editors on later.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const dev = DD.dev;
  let panel, fpsEl, countEl;

  function row(label, input) { const r = document.createElement('label'); r.className = 'dev-row'; r.append(label, input); return r; }
  function check(label, key) { const i = document.createElement('input'); i.type = 'checkbox'; i.checked = dev[key]; i.addEventListener('change', () => { dev[key] = i.checked; }); return row(label, i); }
  function slider(label, key, min, max, step) {
    const wrap = document.createElement('span'), i = document.createElement('input'), v = document.createElement('em');
    i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = dev[key]; v.textContent = dev[key];
    i.addEventListener('input', () => { dev[key] = +i.value; v.textContent = i.value; });
    wrap.append(i, v); return row(label, wrap);
  }
  function btn(label, fn) { const b = document.createElement('button'); b.textContent = label; b.addEventListener('click', fn); return b; }

  function build() {
    panel = document.createElement('div'); panel.id = 'dev';
    const h = document.createElement('h4'); h.textContent = 'Dev panel  ( ` to hide )'; panel.append(h);
    panel.append(check('God mode', 'god'), check('Show hitboxes', 'hitboxes'), slider('Time scale', 'timeScale', 0.1, 2, 0.05), slider('Hitstop ×', 'hitstopMul', 0, 2, 0.1), slider('Threat ×', 'threatMul', 0.25, 3, 0.05));
    const spawn = document.createElement('div'); spawn.className = 'dev-btns';
    spawn.append(Object.assign(document.createElement('span'), { textContent: 'Spawn at cursor:' }));
    for (const id in DD.DATA.enemies) spawn.append(btn(DD.DATA.enemies[id].name, () => { const m = DD.player.mouseW; DD.enemies.spawn(id, DD.clamp(m.x, 1, DD.world.w - 1), DD.clamp(m.y, 1, DD.world.h - 1)); }));
    panel.append(spawn);
    const acts = document.createElement('div'); acts.className = 'dev-btns';
    acts.append(
      btn('Skip floor', () => DD.game.skipFloor()),
      btn('Kill all', () => { for (const e of DD.enemies.list) DD.combat.damageEnemy(e, 9999, {}); }),
      btn('Heal', () => { DD.player.hp = DD.player.maxHp; }),
      btn('+50 Sev', () => { DD.player.sev += 50; }),
      btn('Random Patent', () => { const owned = new Set(DD.player.boons.map((b) => b.id)), pool = DD.DATA.boons.filter((b) => !owned.has(b.id)); if (pool.length) DD.player.addBoon(DD.pick(pool)); }),
      btn('Heat +1', () => { DD.game.heat = Math.min(DD.DATA.run.maxHeat, DD.game.heat + 1); }),
      btn('Heat −1', () => { DD.game.heat = Math.max(0, DD.game.heat - 1); })
    );
    panel.append(acts);
    const stat = document.createElement('div'); stat.className = 'dev-stat'; fpsEl = document.createElement('span'); countEl = document.createElement('span'); stat.append(fpsEl, countEl); panel.append(stat);
    document.getElementById('stage').append(panel);
  }

  dev.update = function (fps) {
    if (!panel) return;
    panel.classList.toggle('on', dev.visible);
    if (dev.visible) fpsEl.textContent = fps + ' fps  ', countEl.textContent = DD.enemies.list.length + ' enemies · ' + DD.combat.projs.length + ' proj · ' + DD.fx.parts.length + ' particles';
  };

  window.addEventListener('keydown', (e) => { if (e.code === 'Backquote') dev.visible = !dev.visible; });
  // Read-only snapshot for browser playtests (web-game-playtest's expectState): milestones, never mutated by the test.
  window.render_game_to_text = () => {
    const G = DD.game || {}, P = DD.player || {}, E = (DD.enemies && DD.enemies.list) || [];
    return JSON.stringify({ state: G.state || null, phase: G.phase || null, floor: G.floorN || 0, director: (DD.director && DD.director.state) || null,
      hp: P.hp != null ? P.hp : null, dead: !!P.dead, enemies: E.filter((e) => !e.dead).length, kills: (G.runStats && G.runStats.kills) || 0,
      exitOpen: !!G.exit, budget: P.sev != null ? P.sev : null });
  };
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', build); else build();
})();
