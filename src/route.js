/* ROUTE MAP (DD.route) — the Slay-the-Spire-style choice between floors.
 * The tower is a fixed spine (F1 → F4); every gap between two floors offers three rooms to stop in: the Burger Joint (always)
 * plus two of Casino / Server Room / Supply Closet. You see the whole map, the rooms you skipped, and the one you pick.
 * Picking enters that room; leaving it goes on to the Facilities desk (floor-plan choice) and the next floor.
 * G.route = [{ opts:[kind,kind,kind], pick:kind|null }] — one entry per gap, rolled in G.newRun, saved with the run. */
(function () {
  'use strict';
  const R = (DD.route = {});
  const G = () => DD.game, D = () => DD.DATA, art = (k) => (DD.uiArt && DD.uiArt[k]) || '';
  const KINDS = {
    burger: { name: 'BURGER JOINT', icon: 'i_burger', risk: 'SAFE', col: '#ffb84a', blurb: 'Heal, order lunch, Stevie\'s shop, upgrades.' },
    casino: { name: 'CASINO', icon: 'cas_chips_gold', risk: 'RISKY', col: '#ff6a5a', blurb: 'Slots and blackjack. Win big, lose big. The Pit Boss watches heat.' },
    server: { name: 'SERVER ROOM', icon: 'keycard', risk: 'COSTLY', col: '#7fd0ff', blurb: 'A powerful exploit, paid for with Red Tape. IT may storm in.' },
    supply: { name: 'SUPPLY CLOSET', icon: 'door_supply', risk: 'GAMBLE', col: '#9be07a', blurb: 'Pay a little, take a perk or cash. A janitor may ambush.' },
  };
  R.KINDS = KINDS;

  R.roll = function () { // the whole run's map, once per run
    const n = Math.max(0, D().floors.length - 1), out = [];
    for (let g = 0; g < n; g++) {
      const pool = ['casino', 'server', 'supply'];
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(DD.rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      const opts = ['burger'].concat(pool.slice(0, 2)); // burger first, then shuffled into a random slot
      const k = Math.floor(DD.rand() * 3); opts.splice(0, 1); opts.splice(k, 0, 'burger');
      out.push({ opts, pick: null });
    }
    return out;
  };

  let root = null, cur = null, open = false;
  const CSS = '#routemap{position:fixed;inset:0;z-index:55;display:none;align-items:center;justify-content:center;background:rgba(8,10,16,.92);font-family:var(--pix,"Press Start 2P",monospace);color:#e8efe9;image-rendering:pixelated}' +
    '#routemap.on{display:flex}#routemap .rm{position:relative;width:1000px;height:560px;transform-origin:center}' +
    '#routemap h2{position:absolute;left:0;right:0;top:0;margin:0;text-align:center;font-size:16px;letter-spacing:2px;color:#ffd35a}' +
    '#routemap .sub{position:absolute;left:0;right:0;top:30px;text-align:center;font-size:8px;color:#9fb0bd}' +
    '#routemap svg{position:absolute;inset:0;width:1000px;height:560px}' +
    '#routemap .fl{position:absolute;width:74px;height:74px;margin:-37px 0 0 -37px;border:4px solid #4a6278;background:#1c2630;border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:14px;color:#cfe0ee}' +
    '#routemap .fl small{font-size:6px;color:#8fa2b2;margin-top:5px;max-width:68px;text-align:center}' +
    '#routemap .fl.done{border-color:#52e866;color:#52e866}#routemap .fl.now{border-color:#ffd35a;color:#ffd35a;box-shadow:0 0 18px #ffd35a88}' +
    '#routemap .nd{position:absolute;width:76px;height:76px;margin:-38px 0 0 -38px;border:4px solid var(--c);background:#111a22;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;opacity:.4}' +
    '#routemap .nd img{width:44px;height:44px;object-fit:contain}#routemap .nd i{position:absolute;bottom:-18px;font-style:normal;font-size:6px;color:var(--c);white-space:nowrap}' +
    '#routemap .nd.live{opacity:1;box-shadow:0 0 14px var(--c)}#routemap .nd.live:hover{transform:scale(1.14);background:#1d2b38}' +
    '#routemap .nd.took{opacity:1;background:var(--c)}#routemap .nd.took img{filter:brightness(.4)}' +
    '#routemap .nd b{position:absolute;top:-8px;left:-8px;width:20px;height:20px;border-radius:50%;background:#ffd35a;color:#111;font-size:9px;line-height:20px;text-align:center}' +
    '#routemap .tip{position:absolute;left:150px;right:150px;bottom:0;height:62px;background:#0e1418;border:3px solid #46586a;border-radius:6px;padding:9px 12px;font-size:8px;line-height:1.7;color:#cfe0ee}' +
    '#routemap .tip em{font-style:normal}';
  function fit() { const s = root && root.firstElementChild; if (s) s.style.transform = 'scale(' + Math.min(innerWidth / 1020, innerHeight / 580, 1.6) + ')'; }
  function ensure() {
    if (root) return;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'routemap'; document.body.appendChild(root);
    addEventListener('keydown', (e) => {
      if (!open) return;
      if (/^Digit[1-3]$/.test(e.code)) { e.preventDefault(); e.stopPropagation(); choose(+e.code.slice(5) - 1); }
    }, true);
    addEventListener('resize', fit);
  }
  function pos(floorN, slot) { // x of a floor hub / gap node, y of a gap node
    const nF = D().floors.length, step = 900 / (nF - 1);
    return { fx: 50 + (floorN - 1) * step, gx: 50 + (floorN - 0.5) * step, gy: [150, 290, 430][slot], hy: 290 };
  }
  function choose(i) {
    const g = G(), gap = g.route[g.floorN - 1]; if (!gap || !open) return;
    const kind = gap.opts[i]; if (!kind) return;
    gap.pick = kind; open = false; root.classList.remove('on'); DD.audio.play('ui'); DD.input.reset();
    g.viaMap = true; g.state = 'run';
    if (kind === 'burger') DD.breakroom.enter(); else DD.sideroom.enter(kind);
  }
  function render() {
    const g = G(), nF = D().floors.length, here = g.floorN, svg = [], html = [];
    for (let f = 1; f <= nF; f++) {
      const p = pos(f, 0), fl = D().floors[f - 1];
      html.push('<div class="fl ' + (f < here ? 'done' : f === here ? 'now' : '') + '" style="left:' + p.fx + 'px;top:' + p.hy + 'px">F' + f + '<small>' + (fl.name || '').toUpperCase() + '</small></div>');
      if (f < nF) {
        const gap = g.route[f - 1];
        gap.opts.forEach((k, s) => {
          const q = pos(f, s), K = KINDS[k], a = pos(f + 1, 0), taken = gap.pick === k, live = f === here;
          const on = taken || (live && !gap.pick) || (f > here);
          svg.push('<path d="M' + (q.fx + 38) + ',' + q.hy + ' C' + (q.fx + 100) + ',' + q.hy + ' ' + (q.gx - 100) + ',' + q.gy + ' ' + q.gx + ',' + q.gy + ' S' + (a.fx - 100) + ',' + a.hy + ' ' + (a.fx - 38) + ',' + a.hy + '" fill="none" stroke="' + (taken ? '#ffd35a' : '#3a4a5a') + '" stroke-width="' + (taken ? 5 : 3) + '" stroke-dasharray="' + (taken ? '0' : '6 6') + '" opacity="' + (on ? 1 : .35) + '"/>');
          html.push('<div class="nd ' + (taken ? 'took' : live && !gap.pick ? 'live' : '') + '" data-i="' + s + '" data-f="' + f + '" style="--c:' + K.col + ';left:' + q.gx + 'px;top:' + q.gy + 'px"><img src="' + art(K.icon) + '" alt="">' + (live && !gap.pick ? '<b>' + (s + 1) + '</b>' : '') + '<i>' + K.name + '</i></div>');
        });
      }
    }
    root.innerHTML = '<div class="rm"><svg>' + svg.join('') + '</svg><h2>CHOOSE YOUR ROUTE</h2><div class="sub">FLOOR ' + here + ' CLEARED · PICK WHERE TO STOP BEFORE FLOOR ' + (here + 1) + ' · [1] [2] [3] OR CLICK</div>' + html.join('') + '<div class="tip" id="rm-tip">Hover a room. Every stop is optional loot with a price; the Burger Joint is always safe.</div></div>';
    fit();
    root.querySelectorAll('.nd.live').forEach((el) => {
      const gap = g.route[here - 1];
      el.onclick = () => choose(+el.dataset.i);
      el.onmouseenter = () => { const K = KINDS[gap.opts[+el.dataset.i]]; root.querySelector('#rm-tip').innerHTML = '<em style="color:' + K.col + '">' + K.name + ' · ' + K.risk + '</em><br>' + K.blurb; };
    });
  }
  R.open = function () {
    ensure(); const g = G();
    if (!g.route || !g.route[g.floorN - 1]) { DD.breakroom.enter(); return; } // no map (old save / odd state): the classic lunch break
    g.route[g.floorN - 1].pick = null; g.state = 'reward'; g.viaMap = false; DD.input.reset();
    DD.ui.hide(); open = true; root.classList.add('on'); render();
  };
  R.isOpen = () => open;
})();
