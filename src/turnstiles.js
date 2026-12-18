/* turnstiles.js — security turnstile units drawn from sheet 10 (DD.gateArt, built by tools/build_gates.py).
 *
 * A set piece's gate with a 'unit' (assets/sets/NAME-props.json) is one lane between two cabinets:
 *   unit.o     lane centre (world tiles)          unit.flip  lanes run along y (the art is drawn mirrored)
 *   unit.near  the cabinet nearer the camera      unit.far   the one behind it   (both also in 'blocks': solid)
 * The lane itself is the gate obstacle: solid while the flaps are shut.
 *
 * Sensor, not a timer: anyone (the player, any non-boss enemy) within SENSE tiles of the lane centre opens it,
 *   closed → 02 unlock_ajar → 03 opening_mid → 04 fully_open → 05 open_hold (passable from 04)
 * and it holds while anyone is near. HOLD seconds after the last one leaves it closes,
 *   06 closing_start → 07 closing_mid → 08 shut_lock → 01 closed (solid again from 07)
 * and never on someone standing in the lane: anyone stepping in while it closes opens it again.
 * Frames 09-12 (single pedestals, lockdown, broken) are cut but not used yet.
 *
 * Drawing: each frame comes as two halves of the same size and anchor (near cabinet + its flap, far cabinet + its
 * flap), so an actor in the lane sorts between them. Halves are depth items keyed on their cabinet's footprint.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const T = (DD.turnstiles = {});
  const SENSE = 2.0, HOLD = 0.6;
  const OPEN = ['gate_unlock_ajar', 'gate_opening_mid', 'gate_fully_open'], OPEN_MS = 80;
  const CLOSE = ['gate_closing_start', 'gate_closing_mid', 'gate_shut_lock', 'gate_closed'], CLOSE_MS = 90;
  const IMG = {};
  const img = (name, half) => {
    const k = name + ':' + half; let i = IMG[k];
    if (!i) { const f = DD.gateArt && DD.gateArt.frames[name]; if (!f) return null; i = IMG[k] = new Image(); i.src = f[half]; }
    return i.complete && i.width ? i : null;
  };
  T.ready = () => !!(DD.gateArt && DD.gateArt.frames);

  // the gate obstacle for a set gate with a unit (world.js setObstacles), plus the two draw-only cabinet halves
  T.make = function (g, o) {
    o.ts = { state: 'closed', frame: 'gate_closed', t: 0, i: 0, clear: 0 };
    o.unit = g.unit; o.open = false; o.draw = () => {}; // the lane draws nothing itself: its halves do
    const half = (which) => {
      const [x0, y0, x1, y1] = g.unit[which];
      return { kind: 'gatehalf', set: o.set, id: o.id + ':' + which, x: x0, y: y0, w: x1 - x0, h: y1 - y0, z: 40, open: true, fixed: true, ghost: true,
        brk: false, hp: 0, maxHp: 0, hitT: -9, v: 0, zb: 0, lane: o, half: which, draw: (ctx) => T.drawHalf(ctx, o, which) };
    };
    return [half('far'), half('near')];
  };

  const inBox = (o, x, y, r) => x > o.x - r && x < o.x + o.w + r && y > o.y - r && y < o.y + o.h + r;
  function actors() {
    const out = [], P = DD.player;
    if (P && !P.dead) out.push(P);
    for (const e of (DD.enemies && DD.enemies.list) || []) if (!e.dead && !(e.def && e.def.role === 'Boss')) out.push(e);
    return out;
  }

  T.update = function (dt, obstacles) {
    let list = null;
    for (const o of obstacles) {
      if (!o.ts) continue;
      list = list || actors();
      const s = o.ts, [cx, cy] = o.unit.o;
      let near = false, inLane = false;
      for (const a of list) {
        if (Math.hypot(a.x - cx, a.y - cy) < SENSE) near = true;
        if (inBox(o, a.x, a.y, a.r || 0.4)) inLane = true;
      }
      s.t += dt;
      if (s.state === 'closed') {
        if (near) { s.state = 'opening'; s.i = 0; s.t = 0; s.frame = OPEN[0]; if (DD.audio) DD.audio.play('ui'); }
      } else if (s.state === 'opening') {
        while (s.t >= OPEN_MS / 1000 && s.state === 'opening') {
          s.t -= OPEN_MS / 1000; s.i++;
          if (s.i >= OPEN.length) { s.state = 'open'; s.frame = 'gate_open_hold'; s.clear = 0; }
          else s.frame = OPEN[s.i];
        }
        if (s.frame === 'gate_fully_open' || s.state === 'open') o.open = true;
      } else if (s.state === 'open') {
        s.clear = near || inLane ? 0 : s.clear + dt;
        if (s.clear > HOLD) { s.state = 'closing'; s.i = 0; s.t = 0; s.frame = CLOSE[0]; }
      } else if (s.state === 'closing') {
        if (near || inLane) { // someone came back: swing open again from the matching frame
          s.state = 'opening'; s.i = s.i >= 1 ? 1 : 2; s.t = 0; s.frame = OPEN[s.i]; o.open = s.i >= 2; continue;
        }
        while (s.t >= CLOSE_MS / 1000 && s.state === 'closing') {
          s.t -= CLOSE_MS / 1000; s.i++;
          if (s.i >= CLOSE.length) { s.state = 'closed'; s.frame = 'gate_closed'; }
          else s.frame = CLOSE[s.i];
        }
        if (s.i >= 1) o.open = false; // 07 closing_mid onwards: the flaps are across the lane
      }
    }
  };

  // one half of a unit: the frame's art about the lane centre, mirrored for lanes along y; whole pixels only
  T.drawHalf = function (ctx, o, which) {
    const A = DD.gateArt; if (!A) return;
    const f = A.frames[o.ts.frame], im = img(o.ts.frame, which); if (!f || !im) return;
    const [cx, cy] = o.unit.o, sx = Math.round((cx - cy) * 32), sy = Math.round((cx + cy) * 16);
    if (o.unit.flip) {
      ctx.save(); ctx.translate(sx, sy); ctx.scale(-1, 1); ctx.drawImage(im, -f.ax, -f.ay); ctx.restore();
    } else ctx.drawImage(im, sx - f.ax, sy - f.ay);
  };
})();
