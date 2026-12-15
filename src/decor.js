/* decor.js — environment art, baked once per floor into a cached canvas.
 * Bland corporate surfaces (greige carpet, laminate, fluorescent light) but drawn with the same ink outlines as the characters.
 * Layers: outer rooms (faded) → arena carpet + Greek-key rug → lip → back walls with ceiling → wall-side props.
 * Dynamic obstacles (pillars, desks, partitions) are drawn per frame via D.drawObstacle so they can depth-sort with actors.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const A = DD.art, D = (DD.decor = {});
  const INK = A.INK, TAU = Math.PI * 2;
  const M = 6, WALLH = 88, CEIL = 46, LIP = 16;
  let ZB = 0; // current base elevation in px (negative = lower than the arena floor)
  let SHAFTS = []; // window light shafts collected while walls are drawn

  const sx = (x, y) => (x - y) * 32, sy = (x, y) => (x + y) * 16;
  const P = (x, y, z) => [sx(x, y), sy(x, y) - (z || 0) - ZB];
  const quadX = (x, y0, y1, z0, z1) => [P(x, y0, z1), P(x, y1, z1), P(x, y1, z0), P(x, y0, z0)]; // plane x=const
  const quadY = (y, x0, x1, z0, z1) => [P(x0, y, z1), P(x1, y, z1), P(x1, y, z0), P(x0, y, z0)]; // plane y=const
  function poly(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); }
  function fillPoly(g, pts, col, lw) { poly(g, pts); g.fillStyle = col; g.fill(); if (lw) { g.lineWidth = lw; g.strokeStyle = INK; g.lineJoin = 'round'; g.stroke(); } }
  function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ── boxes ────────────────────────────────────────────────────────────────
  function box(g, x, y, w, h, z, col, o) {
    o = o || {};
    const z0 = o.z0 || 0, lw = o.lw === undefined ? 2 : o.lw, x1 = x + w, y1 = y + h;
    fillPoly(g, quadX(x1, y, y1, z0, z), o.left || col, lw);
    fillPoly(g, quadY(y1, x, x1, z0, z), o.right || A.dark(col, 0.32), lw);
    fillPoly(g, [P(x, y, z), P(x1, y, z), P(x1, y1, z), P(x, y1, z)], o.top || A.lite(col, 0.28), lw);
  }
  // quad on the visible front face of a footprint. front 'y' = plane y+h (faces +y), 'x' = plane x+w (faces +x)
  function fq(front, x, y, w, h, u0, u1, z0, z1) { return front === 'y' ? quadY(y + h, x + u0 * w, x + u1 * w, z0, z1) : quadX(x + w, y + u0 * h, y + u1 * h, z0, z1); }

  // ── props. along/depth in tiles, z in px ─────────────────────────────────
  const PROPS = {
    cabinet: { along: 0.95, depth: 0.62, draw(g, x, y, w, h, f, r) { box(g, x, y, w, h, 38, '#8b939c'); for (let i = 0; i < 3; i++) { fillPoly(g, fq(f, x, y, w, h, 0.1, 0.9, 4 + i * 11, 13 + i * 11), A.dark('#8b939c', 0.12), 1.4); fillPoly(g, fq(f, x, y, w, h, 0.4, 0.6, 8 + i * 11, 10 + i * 11), '#cfd5da', 1); } } },
    plant: { along: 0.7, depth: 0.7, draw(g, x, y, w, h) {
      box(g, x + 0.12, y + 0.12, w - 0.24, h - 0.24, 14, '#7a6a5c');
      const c = P(x + w / 2, y + h / 2, 14); g.save(); g.translate(c[0], c[1]);
      const leaves = [[-1.2, 30], [-0.6, 38], [0, 42], [0.6, 36], [1.2, 28], [-0.9, 22], [0.9, 24]];
      for (const [a, L] of leaves) A.cel(g, A.seg(0, 0, 3.2, Math.sin(a) * L * 0.8, -Math.cos(a) * L, 0.8), A.mix('#4f7a62', '#79a47a', (a + 1.2) / 2.4), { lw: 2 });
      g.restore(); } },
    copier: { along: 1.25, depth: 0.8, draw(g, x, y, w, h, f) { box(g, x, y, w, h, 30, '#c4c8cb'); box(g, x + 0.05, y + 0.05, w - 0.1, h - 0.1, 36, '#9aa1a8', { z0: 30, lw: 1.6 }); fillPoly(g, fq(f, x, y, w, h, 0.1, 0.42, 14, 24), '#7fc4d8', 1.4); fillPoly(g, fq(f, x, y, w, h, 0.55, 0.9, 6, 14), '#6c747b', 1.2); } },
    cooler: { along: 0.55, depth: 0.55, draw(g, x, y, w, h, f) { box(g, x, y, w, h, 24, '#cfd4d8'); const c = P(x + w / 2, y + h / 2, 24); g.save(); g.translate(c[0], c[1]); A.flat(g, (gg) => { gg.moveTo(-9, 0); gg.lineTo(-9, -20); gg.ellipse(0, -20, 9, 4.5, 0, Math.PI, 0); gg.lineTo(9, 0); gg.ellipse(0, 0, 9, 4.5, 0, 0, Math.PI); gg.closePath(); }, 'rgba(150,205,232,0.85)', 2); g.restore(); fillPoly(g, fq(f, x, y, w, h, 0.3, 0.7, 10, 16), '#3a8fb5', 1.2); } },
    vending: { along: 0.95, depth: 0.8, draw(g, x, y, w, h, f, r) { box(g, x, y, w, h, 64, '#4c5762'); fillPoly(g, fq(f, x, y, w, h, 0.08, 0.68, 12, 58), '#a7dcea', 1.6); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const u = 0.12 + j * 0.18; fillPoly(g, fq(f, x, y, w, h, u, u + 0.1, 16 + i * 10, 22 + i * 10), ['#d9534f', '#e5a823', '#6fae5c', '#4a8fd0'][(i + j) % 4], 1); } fillPoly(g, fq(f, x, y, w, h, 0.74, 0.92, 38, 50), '#232a30', 1.4); fillPoly(g, fq(f, x, y, w, h, 0.76, 0.9, 8, 14), '#101418', 1.4); }, glow: ['#a7dcea', 40] },
    boxes: { along: 0.95, depth: 0.8, draw(g, x, y, w, h, f, r) { box(g, x, y, w, h, 18, '#b59a72'); fillPoly(g, fq(f, x, y, w, h, 0.45, 0.55, 0, 18), '#d8c9a8', 0); box(g, x + 0.12, y + 0.1, w * 0.7, h * 0.7, 36, '#c4a97c', { z0: 18 }); } },
    bin: { along: 0.5, depth: 0.5, draw(g, x, y, w, h) { const c = P(x + w / 2, y + h / 2, 0); g.save(); g.translate(c[0], c[1]); A.flat(g, (gg) => { gg.moveTo(-8, -18); gg.lineTo(-7, 0); gg.ellipse(0, 0, 7, 3.5, 0, Math.PI, 0, true); gg.lineTo(8, -18); gg.ellipse(0, -18, 8, 4, 0, 0, TAU); }, '#3b444c', 2); A.flat(g, A.ell(0, -18, 7, 3.2), '#171c20', 1.4); g.restore(); } },
    bust: { along: 0.75, depth: 0.75, draw(g, x, y, w, h) {
      box(g, x, y, w, h, 34, '#c9c5b6');
      const c = P(x + w / 2, y + h / 2, 34); g.save(); g.translate(c[0], c[1]);
      A.cel(g, A.blob([[-11, 0], [-9, -12], [0, -15], [9, -12], [11, 0]]), '#d8d4c4', { lw: 2.2 });
      A.cel(g, A.ell(0, -24, 7, 8.4), '#e0dccd', { lw: 2.2 });
      A.cel(g, A.poly([[-7, -22], [0, -12], [7, -22], [5, -9], [0, -7], [-5, -9]]), '#cfcab8', { lw: 1.8 });
      g.strokeStyle = '#6f8f55'; g.lineWidth = 2; g.beginPath(); g.arc(0, -27, 7.6, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      g.restore(); } },
    rack: { along: 0.8, depth: 0.75, draw(g, x, y, w, h, f, r) { box(g, x, y, w, h, 66, '#2b3138'); for (let i = 0; i < 9; i++) { fillPoly(g, fq(f, x, y, w, h, 0.08, 0.92, 6 + i * 6.4, 10 + i * 6.4), '#1a1f24', 1); const on = r() > 0.3; fillPoly(g, fq(f, x, y, w, h, 0.12, 0.2, 7.4 + i * 6.4, 9 + i * 6.4), on ? '#4ad68a' : '#e5a823', 0); } } },
    extinguisher: { along: 0.4, depth: 0.4, draw(g, x, y, w, h) { const c = P(x + w / 2, y + h / 2, 0); g.save(); g.translate(c[0], c[1]); A.flat(g, (gg) => { gg.moveTo(-5, -20); gg.lineTo(-5, 0); gg.ellipse(0, 0, 5, 2.6, 0, Math.PI, 0, true); gg.lineTo(5, -20); gg.ellipse(0, -20, 5, 2.6, 0, 0, TAU); }, '#c8342f', 2); A.flat(g, A.ell(0, -24, 3, 3), '#222', 1.6); g.restore(); } },
    // low props (front edge, never occlude actors)
    lowbox: { along: 0.8, depth: 0.7, low: true, draw(g, x, y, w, h) { box(g, x, y, w, h, 12, '#b59a72'); } },
    mat: { along: 1.2, depth: 0.8, low: true, draw(g, x, y, w, h) { fillPoly(g, [P(x, y, 1), P(x + w, y, 1), P(x + w, y + h, 1), P(x, y + h, 1)], '#3a434b', 1.6); } },
    cone: { along: 0.4, depth: 0.4, low: true, draw(g, x, y, w, h) { const c = P(x + w / 2, y + h / 2, 0); g.save(); g.translate(c[0], c[1]); A.flat(g, A.poly([[-6, 0], [6, 0], [2, -16], [-2, -16]]), '#e0762c', 2); A.line(g, -4, -7, 4, -7, 2.4, '#f2eadb'); g.restore(); } },
    wetsign: { along: 0.5, depth: 0.4, low: true, draw(g, x, y, w, h) { const c = P(x + w / 2, y + h / 2, 0); g.save(); g.translate(c[0], c[1]); A.flat(g, A.poly([[-7, 0], [7, 0], [4, -20], [-4, -20]]), '#e5c23a', 2); A.flat(g, A.ell(0, -12, 2, 2), '#222', 1); g.restore(); } },

    // ── themed props (Styx lobby, call centre, Tartarus) ──
    kiosk: { along: 0.75, depth: 0.6, draw(g, x, y, w, h, f) { box(g, x, y, w, h, 56, '#3c4650'); box(g, x + 0.06, y + 0.06, w - 0.12, h - 0.12, 62, '#2c343c', { z0: 52, lw: 1.6 }); fillPoly(g, fq(f, x, y, w, h, 0.14, 0.86, 28, 48), '#5fd6ea', 1.6); fillPoly(g, fq(f, x, y, w, h, 0.22, 0.6, 36, 41), 'rgba(255,255,255,0.55)', 0); fillPoly(g, fq(f, x, y, w, h, 0.3, 0.7, 10, 16), '#1b2228', 1.2); }, glow: ['#5fd6ea', 46] },
    bench: { along: 1.4, depth: 0.6, draw(g, x, y, w, h, f) { box(g, x, y, w, h, 14, '#5b2f33'); box(g, x, y, w, h * 0.3, 34, '#6c3a3e', { z0: 14, lw: 1.8 }); } },
    stanchion: { along: 0.5, depth: 0.5, low: true, draw(g, x, y, w, h) { const c = P(x + w / 2, y + h / 2, 0); g.save(); g.translate(c[0], c[1]); A.line(g, 0, 0, 0, -24, 3.4, INK); A.line(g, 0, 0, 0, -23, 1.8, '#d6b45a'); A.flat(g, A.ell(0, -25, 3.6, 2), '#e6c870', 1.4); g.strokeStyle = INK; g.lineWidth = 4.4; g.beginPath(); g.moveTo(0, -19); g.quadraticCurveTo(14, -8, 28, -17); g.stroke(); g.strokeStyle = '#a3232b'; g.lineWidth = 2.4; g.stroke(); g.restore(); } },
    brazier: { along: 0.8, depth: 0.8, draw(g, x, y, w, h) { box(g, x + 0.1, y + 0.1, w - 0.2, h - 0.2, 24, '#6a5230'); const c = P(x + w / 2, y + h / 2, 24); g.save(); g.translate(c[0], c[1]); A.cel(g, (gg) => { gg.moveTo(-13, -4); gg.lineTo(-9, 9); gg.lineTo(9, 9); gg.lineTo(13, -4); gg.ellipse(0, -4, 13, 5, 0, 0, Math.PI, true); }, '#a8793a', { lw: 2.2 }); A.flat(g, A.poly([[-7, -6], [-3, -22], [0, -14], [3, -26], [8, -6]]), '#ff8a2a', 1.6); A.flat(g, A.poly([[-3, -6], [0, -16], [4, -6]]), '#ffd878', 0); g.restore(); }, glow: ['#ff8a3d', 70] },
    trophy: { along: 0.95, depth: 0.5, draw(g, x, y, w, h, f) { box(g, x, y, w, h, 60, '#4a3a24'); fillPoly(g, fq(f, x, y, w, h, 0.1, 0.9, 12, 54), 'rgba(168,216,232,0.55)', 1.6); for (let i = 0; i < 3; i++) { const u = 0.18 + i * 0.26; fillPoly(g, fq(f, x, y, w, h, u, u + 0.1, 16, 34), '#e0b24a', 1.2); fillPoly(g, fq(f, x, y, w, h, u - 0.04, u + 0.14, 34, 38), '#e0b24a', 1.2); } } },
    server: { along: 0.8, depth: 0.7, draw(g, x, y, w, h, f, r) { box(g, x, y, w, h, 70, '#242a31'); for (let i = 0; i < 8; i++) { fillPoly(g, fq(f, x, y, w, h, 0.08, 0.92, 6 + i * 7.6, 11 + i * 7.6), '#161b20', 1); fillPoly(g, fq(f, x, y, w, h, 0.12, 0.2, 7.5 + i * 7.6, 9.5 + i * 7.6), r() > 0.4 ? '#ff5a3a' : '#ffb347', 0); } }, glow: ['#ff6a3a', 44] },
    sofa: { along: 1.3, depth: 0.7, draw(g, x, y, w, h) { box(g, x, y, w, h, 16, '#4a3a63'); box(g, x, y, w, h * 0.3, 34, '#5a4876', { z0: 16, lw: 1.8 }); } },
    shreds: { along: 0.9, depth: 0.7, low: true, draw(g, x, y, w, h, f, r) { const c = P(x + w / 2, y + h / 2, 0); g.save(); g.translate(c[0], c[1]); for (let i = 0; i < 14; i++) { g.fillStyle = r() > 0.4 ? '#e8e4d6' : '#cfcab8'; g.fillRect((r() - 0.5) * 36, -r() * 10 + 2, 5 + r() * 5, 1.6); } g.restore(); } },
    // outer-room props
    barrel: { along: 0.7, depth: 0.7, draw(g, x, y, w, h) { const c = P(x + w / 2, y + h / 2, 0); g.save(); g.translate(c[0], c[1]); A.cel(g, (gg) => { gg.moveTo(-12, -26); gg.lineTo(-13, 0); gg.ellipse(0, 0, 13, 6, 0, Math.PI, 0, true); gg.lineTo(12, -26); gg.ellipse(0, -26, 12, 6, 0, 0, TAU); }, '#5a6a68', { lw: 2.4 }); A.flat(g, A.ell(0, -26, 10.5, 4.8), '#3c4846', 1.6); A.line(g, -12.5, -8, 12.5, -8, 2, '#3a4442'); A.line(g, -12, -18, 12, -18, 2, '#3a4442'); g.restore(); } },
    pallet: { along: 1.2, depth: 1.0, draw(g, x, y, w, h) { box(g, x, y, w, h, 7, '#8a7658'); box(g, x + 0.1, y + 0.1, w * 0.8, h * 0.8, 28, '#c9c4b4', { z0: 7 }); } },
    chairs: { along: 0.8, depth: 0.8, draw(g, x, y, w, h) { box(g, x + 0.1, y + 0.1, w - 0.2, h - 0.2, 14, '#3f4852'); box(g, x + 0.12, y + 0.12, w - 0.24, h - 0.24, 26, '#4a5560', { z0: 14 }); box(g, x + 0.1, y + 0.1, w - 0.2, 0.12, 52, '#3f4852', { z0: 26 }); } },
    pipe: { along: 1.6, depth: 0.45, draw(g, x, y, w, h) { box(g, x, y, w, h, 20, '#6b7480'); box(g, x + 0.1, y, 0.2, h, 26, '#4c5560', { z0: 20 }); } },
  };

  // ── wall features ────────────────────────────────────────────────────────
  function planeText(g, wall, tLeft, z, fn) { // draw in a flat 64px-per-tile space lying on the wall
    const o = wall === 'a' ? P(tLeft, 0, z) : P(0, tLeft, z);
    g.save(); g.translate(o[0], o[1]); g.transform(0.5, wall === 'a' ? 0.25 : -0.25, 0, 1, 0, 0); fn(g); g.restore();
  }
  const FEATURE = {
    window(g, wall, ta, tb, Q, W2, r) {
      fillPoly(g, Q(ta, tb, 32, 78), '#1b2228', 2.4);
      fillPoly(g, Q(ta + 0.12, tb - 0.12, 36, 74), '#87a0ac', 0);
      fillPoly(g, [W2(ta + 0.2, 36), W2(ta + 0.7, 36), W2(ta + 1.1, 74), W2(ta + 0.6, 74)], 'rgba(255,255,255,0.18)', 0);
      g.strokeStyle = 'rgba(24,32,38,0.5)'; g.lineWidth = 1.6; for (let z = 50; z < 74; z += 4.2) { g.beginPath(); g.moveTo(...W2(ta + 0.12, z)); g.lineTo(...W2(tb - 0.12, z)); g.stroke(); }
      fillPoly(g, Q(ta - 0.06, tb + 0.06, 30, 34), '#c9ccc4', 1.8);
    },
    door(g, wall, ta, tb, Q, W2) {
      fillPoly(g, Q(ta + 0.1, tb - 0.1, 5, 72), '#38424a', 2.4);
      fillPoly(g, Q(ta + 0.3, tb - 0.3, 24, 64), '#9eb4bd', 1.6);
      fillPoly(g, Q(ta + 0.38, ta + 0.5, 22, 48), '#c9ccc4', 1);
      fillPoly(g, Q(ta + 0.45, tb - 0.45, 74, 86), '#1d6e45', 2);
      planeText(g, wall, wall === 'a' ? ta + 0.45 : tb - 0.45, 80, (gg) => { gg.fillStyle = '#d8fbe5'; gg.font = '700 13px sans-serif'; gg.fillText('EXIT', 12, 0); });
    },
    board(g, wall, ta, tb, Q, W2, r) {
      fillPoly(g, Q(ta + 0.2, tb - 0.2, 34, 68), '#6a5a48', 2.2);
      fillPoly(g, Q(ta + 0.3, tb - 0.3, 38, 64), '#a38a63', 0);
      for (let i = 0; i < 6; i++) { const t0 = ta + 0.4 + r() * (tb - ta - 1.1), z0 = 40 + r() * 18; fillPoly(g, Q(t0, t0 + 0.4, z0, z0 + 8), r() > 0.3 ? '#f2eee2' : '#e8d9a0', 1); }
    },
    poster(g, wall, ta, tb, Q, W2, r) {
      fillPoly(g, Q(ta + 0.35, tb - 0.35, 32, 76), '#1c2328', 2.2);
      fillPoly(g, Q(ta + 0.45, tb - 0.45, 38, 70), '#3a5a69', 0);
      fillPoly(g, Q(ta + 0.45, tb - 0.45, 38, 52), '#c9bd96', 0);
      const word = ['SOAR.', 'SYNERGY', 'FLY SAFE', 'WAX ON', 'GO HIGHER', 'Q3 GOALS'][Math.floor(r() * 6)];
      planeText(g, wall, wall === 'a' ? ta + 0.5 : tb - 0.5, 62, (gg) => { gg.fillStyle = '#f2eee2'; gg.font = '700 11px sans-serif'; gg.fillText(word, 5, 0); });
      const c = W2((ta + tb) / 2 + 0.05, 58); g.fillStyle = '#e5c23a'; g.beginPath(); g.ellipse(c[0], c[1], 4, 2.6, 0, 0, TAU); g.fill();
    },
    vent(g, wall, ta, tb, Q, W2) { fillPoly(g, Q(ta + 0.5, tb - 0.5, 48, 72), '#6f7a82', 2); g.strokeStyle = '#2a3238'; g.lineWidth = 1.6; for (let z = 52; z < 72; z += 4.2) { g.beginPath(); g.moveTo(...W2(ta + 0.58, z)); g.lineTo(...W2(tb - 0.58, z)); g.stroke(); } },
    clock(g, wall, ta, tb, Q, W2) { const m = (ta + tb) / 2; planeText(g, wall, wall === 'a' ? m - 0.3 : m + 0.3, 62, (gg) => { gg.beginPath(); gg.arc(19, 0, 11, 0, TAU); gg.fillStyle = '#e9e5d6'; gg.fill(); gg.lineWidth = 2.4; gg.strokeStyle = INK; gg.stroke(); gg.beginPath(); gg.moveTo(19, 0); gg.lineTo(19, -7); gg.moveTo(19, 0); gg.lineTo(25, 2); gg.lineWidth = 1.8; gg.stroke(); }); },

    screen(g, wall, ta, tb, Q, W2, r) { fillPoly(g, Q(ta + 0.15, tb - 0.15, 36, 76), '#0e1318', 2.4); const rows = 5; for (let i = 0; i < rows; i++) { const len = 0.5 + r() * (tb - ta - 1.4); fillPoly(g, Q(ta + 0.3, ta + 0.3 + len, 40 + i * 6.4, 43.6 + i * 6.4), i === 0 ? '#e7e0c8' : (r() > 0.3 ? '#f0b24a' : '#6fd1a0'), 0); } },
    foam(g, wall, ta, tb, Q, W2, r) { fillPoly(g, Q(ta - 0.1, tb + 0.1, 32, 84), '#3d2f55', 2); const n = Math.round((tb - ta) * 2.4); for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const t0 = ta - 0.05 + i * ((tb - ta + 0.1) / n), t1 = t0 + (tb - ta + 0.1) / n, z0 = 36 + j * 12, c = (i + j) & 1 ? '#5a4482' : '#47376a'; fillPoly(g, [W2((t0 + t1) / 2, z0), W2(t1, z0 + 6), W2((t0 + t1) / 2, z0 + 12), W2(t0, z0 + 6)], c, 1.2); } },
    wave(g, wall, ta, tb, Q, W2, r) { fillPoly(g, Q(ta + 0.15, tb - 0.15, 38, 74), '#150f22', 2.4); g.strokeStyle = '#c79bff'; g.lineWidth = 2.2; g.beginPath(); const N = 26; for (let k = 0; k <= N; k++) { const t = ta + 0.35 + (k / N) * (tb - ta - 0.7), amp = Math.sin(k * 0.9) * Math.sin(k * 0.23) * 12; const p = W2(t, 56 + amp); if (k) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.stroke(); },
    city(g, wall, ta, tb, Q, W2, r) { fillPoly(g, Q(ta - 0.2, tb + 0.2, 24, 82), '#1b1216', 2.6); fillPoly(g, Q(ta - 0.1, tb + 0.1, 28, 80), '#8a3440', 0); fillPoly(g, Q(ta - 0.1, tb + 0.1, 28, 52), '#5a2432', 0); let t = ta - 0.1; while (t < tb + 0.05) { const bw = 0.3 + r() * 0.35, bh = 34 + r() * 26; fillPoly(g, Q(t, Math.min(tb + 0.1, t + bw), 28, bh), '#1f1119', 0); if (r() > 0.4) fillPoly(g, Q(t + 0.08, t + 0.14, bh - 8, bh - 5), '#ffcf7a', 0); t += bw + 0.04; } g.strokeStyle = '#2a1c22'; g.lineWidth = 2.6; for (const u of [0.33, 0.66]) { const tt = ta - 0.1 + u * (tb - ta + 0.2); g.beginPath(); g.moveTo(...W2(tt, 26)); g.lineTo(...W2(tt, 82)); g.stroke(); } },
    redscreen(g, wall, ta, tb, Q, W2, r) { fillPoly(g, Q(ta + 0.1, tb - 0.1, 34, 78), '#1a0d10', 2.4); fillPoly(g, Q(ta + 0.2, tb - 0.2, 38, 74), '#b8382c', 0); for (let i = 0; i < 4; i++) { const t0 = ta + 0.35 + i * 0.5; fillPoly(g, Q(t0, t0 + 0.28, 42, 46 + r() * 16), '#ffb99a', 0); } planeText(g, wall, wall === 'a' ? ta + 0.3 : tb - 0.3, 70, (gg) => { gg.fillStyle = '#ffe3d2'; gg.font = '700 8px sans-serif'; gg.fillText('TARTARUS', 6, 0); }); },
    bull(g, wall, ta, tb, Q, W2) { fillPoly(g, Q(ta + 0.6, tb - 0.6, 34, 76), '#2b2318', 2.2); const m = W2((ta + tb) / 2, 56); g.save(); g.translate(m[0], m[1]); A.cel(g, A.ell(0, 2, 9, 11), '#a67c3a', { lw: 2 }); A.cel(g, A.poly([[-9, -4], [-20, -12], [-16, -3]]), '#d8c08a', { lw: 1.8 }); A.cel(g, A.poly([[9, -4], [20, -12], [16, -3]]), '#d8c08a', { lw: 1.8 }); A.flat(g, A.ell(-3.5, 0, 1.6, 1.6), '#150f0a', 1); A.flat(g, A.ell(3.5, 0, 1.6, 1.6), '#150f0a', 1); g.restore(); },
    plain() {},
  };

  function drawWall(g, wall, t0, t1, pal, dc, seed, glows) {
    const Q = wall === 'a' ? (ta, tb, z0, z1) => quadY(0, ta, tb, z0, z1) : (ta, tb, z0, z1) => quadX(0, ta, tb, z0, z1);
    const W2 = wall === 'a' ? (t, z) => P(t, 0, z) : (t, z) => P(0, t, z);
    const up = wall === 'a' ? pal.wall : pal.wallB, low = wall === 'a' ? pal.wallLow : A.dark(pal.wallLow, 0.18);
    fillPoly(g, Q(t0, t1, WALLH, WALLH + CEIL), '#0c1014', 0);
    fillPoly(g, Q(t0, t1, WALLH + 8, WALLH + 26), '#1d262d', 2); // duct run
    fillPoly(g, Q(t0, t1, 0, 30), low, 0); fillPoly(g, Q(t0, t1, 30, WALLH), up, 0);
    fillPoly(g, Q(t0, t1, 27, 31), pal.trim, 0); fillPoly(g, Q(t0, t1, 0, 5), A.dark(low, 0.35), 0); fillPoly(g, Q(t0, t1, WALLH - 4, WALLH), A.dark(up, 0.3), 0);
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 1; for (let t = Math.ceil(t0); t < t1; t += 1) { g.beginPath(); g.moveTo(...W2(t, 0)); g.lineTo(...W2(t, WALLH)); g.stroke(); } // panel seams
    // wainscot panels: raised, with lit top edge and shaded bottom edge
    for (let t = Math.ceil(t0 - 0.01); t + 1 <= t1 + 0.01; t++) {
      fillPoly(g, Q(t + 0.08, t + 0.92, 6, 25), A.lite(low, 0.05), 1.2);
      g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1; g.beginPath(); g.moveTo(...W2(t + 0.1, 24.5)); g.lineTo(...W2(t + 0.9, 24.5)); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.moveTo(...W2(t + 0.1, 6.5)); g.lineTo(...W2(t + 0.9, 6.5)); g.stroke();
    }
    // conduit run with junction boxes
    g.lineCap = 'round'; g.strokeStyle = '#0d1114'; g.lineWidth = 5; g.beginPath(); g.moveTo(...W2(t0, WALLH - 12)); g.lineTo(...W2(t1, WALLH - 12)); g.stroke();
    g.strokeStyle = '#3c454d'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(...W2(t0, WALLH - 11)); g.lineTo(...W2(t1, WALLH - 11)); g.stroke();
    for (let t = Math.ceil(t0 / 4) * 4 + 1; t < t1 - 0.3; t += 4) fillPoly(g, Q(t - 0.12, t + 0.12, WALLH - 18, WALLH - 6), '#2c343b', 1.4);
    // depth shading: contact darkness at the floor, falloff under the ceiling, darker inner corner
    for (let k = 0; k < 12; k++) {
      const z0 = k * WALLH / 12, z1 = z0 + WALLH / 12 + 0.6, a = k < 5 ? 0.34 * Math.pow(1 - k / 5, 2) : k > 6 ? 0.3 * Math.pow((k - 6) / 5, 2) : 0;
      if (a > 0.005) fillPoly(g, Q(t0, t1, z0, z1), 'rgba(2,4,8,' + a.toFixed(3) + ')', 0);
    }
    if (t0 <= 0.01) for (let s2 = 0; s2 < 6; s2++) fillPoly(g, Q(s2 * 0.3, s2 * 0.3 + 0.3, 0, WALLH), 'rgba(0,0,0,' + (0.24 * (1 - s2 / 6)).toFixed(3) + ')', 0);
    const names = dc.wall || ['window', 'plain', 'board', 'poster'], rw = rng32(seed ^ (wall === 'a' ? 0x9e37 : 0x7f4a) ^ 0x51ed);
    // features: irregular widths and gaps, never on a grid
    for (let t = t0 <= 0.01 ? 0.25 + rw() * 0.4 : Math.ceil(t0) + rw() * 0.6, first = true; t < t1 - 1.3;) {
      const ta = t, tb = Math.min(t1 - 0.05, t + 1.5 + rw() * 2.5);
      if (tb - ta < 1.3) break;
      const name = first && wall === 'a' && t0 <= 0.01 ? 'door' : rw() < 0.3 ? 'plain' : names[Math.floor(rw() * names.length)], rf = rng32((rw() * 1e9) | 0);
      first = false;
      if (ta >= t0 - 0.01 && tb <= t1 + 0.01) {
        FEATURE[name](g, wall, ta, tb, Q, W2, rf);
        if (name === 'window' || name === 'city' || name === 'redscreen' || name === 'screen') SHAFTS.push([wall, ta, tb, name]);
        if (name === 'screen' || name === 'redscreen' || name === 'wave') { const c = W2((ta + tb) / 2, 58); glows.push([c[0], c[1], 70, 42, name === 'redscreen' ? '#ff5a3a' : name === 'wave' ? '#c79bff' : '#7fe0f0', 0.22, 'lamp', name === 'redscreen' ? 'redscreen' : 'screen']); }
      }
      t = tb + 0.2 + rw() * 1.5;
    }
    // ceiling fixtures: random spacing; some dead, some flickering
    for (let t = t0 + 0.8 + rw() * 2.2; t < t1 - 0.8; t += 3.2 + rw() * 4.6) {
      const dead = rw() < 0.16, bad = !dead && rw() < 0.35, ln = 0.7 + rw() * 0.3;
      fillPoly(g, Q(t - ln, t + ln, WALLH + 30, WALLH + 35), dead ? '#343a3c' : '#eaf5ee', 1.6);
      if (dead) continue;
      const c = W2(t, WALLH + 32); glows.push([c[0], c[1], 90, 60, pal.light, 0.4, 'lamp', bad ? 'bad' : 'tube']);
      g.save(); g.globalCompositeOperation = 'lighter'; // wall-washer cone
      for (let b = 0; b < 8; b++) { const za = WALLH - 2 - b * (WALLH / 8), zb = za - WALLH / 8, hw = (z) => 0.35 + (1 - z / WALLH) * 1.1; fillPoly(g, [W2(t - hw(za), za), W2(t + hw(za), za), W2(t + hw(zb), zb), W2(t - hw(zb), zb)], 'rgba(255,244,214,' + (0.01 + 0.04 * (1 - b / 8)).toFixed(3) + ')', 0); }
      g.restore();
    }
    // grime: drip streaks, stains, cracks, torn patches, holes
    const span = t1 - t0;
    g.save();
    for (let n = 0, N = Math.round(span * 0.9); n < N; n++) { const t = t0 + rw() * span, z = WALLH - rw() * 14, ln = 14 + rw() * 60; fillPoly(g, [W2(t - 0.03, z), W2(t + 0.03 + rw() * 0.05, z), W2(t + 0.02, z - ln), W2(t - 0.02, z - ln)], 'rgba(0,0,0,' + (0.07 + rw() * 0.16).toFixed(2) + ')', 0); }
    for (let n = 0, N = Math.round(span * 0.5); n < N; n++) { const t = t0 + rw() * span, z = 8 + rw() * 60, wd = 0.2 + rw() * 0.7, hh = 6 + rw() * 22; fillPoly(g, Q(t, t + wd, z, z + hh), rw() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(60,40,20,0.1)', 0); }
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let n = 0, N = Math.round(span * 0.35); n < N; n++) {
      let t = t0 + rw() * span, z = 10 + rw() * 70; g.beginPath(); g.moveTo(...W2(t, z)); const L = 3 + Math.floor(rw() * 6);
      for (let k = 0; k < L; k++) { t = DD.clamp(t + (rw() - 0.5) * 0.35, t0, t1); z = DD.clamp(z + (rw() - 0.6) * 22, 2, WALLH - 2); g.lineTo(...W2(t, z)); }
      g.strokeStyle = 'rgba(8,8,10,0.7)'; g.lineWidth = 1.5; g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1; g.translate(1, 0); g.stroke(); g.translate(-1, 0);
    }
    for (let n = 0, N = Math.round(span * 0.25); n < N; n++) { const t = t0 + rw() * span, z = 6 + rw() * 22, wd = 0.25 + rw() * 0.5; fillPoly(g, Q(t, t + wd, z, z + 5 + rw() * 10), '#15171a', 1.2); } // missing wainscot
    for (let n = 0, N = Math.round(span * 0.3); n < N; n++) { const c = W2(t0 + rw() * span, 14 + rw() * 60); g.fillStyle = '#0a0b0d'; g.beginPath(); g.ellipse(c[0], c[1], 1.8, 1.2, 0, 0, TAU); g.fill(); }
    g.restore();
    g.lineWidth = 3; g.strokeStyle = INK; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(...W2(t0, 0)); g.lineTo(...W2(t0, WALLH + CEIL)); g.moveTo(...W2(t1, 0)); g.lineTo(...W2(t1, WALLH + CEIL)); g.moveTo(...W2(t0, WALLH)); g.lineTo(...W2(t1, WALLH)); g.stroke();
    g.strokeStyle = pal.trim; g.lineWidth = 2; g.globalAlpha = 0.7; g.beginPath(); g.moveTo(...W2(t0, WALLH - 1)); g.lineTo(...W2(t1, WALLH - 1)); g.stroke(); g.globalAlpha = 1;
  }

  // ── props placement ──────────────────────────────────────────────────────
  function pickWeighted(r, table) { let tot = 0; for (const k in table) tot += table[k]; let v = r() * tot; for (const k in table) { v -= table[k]; if (v <= 0) return k; } return Object.keys(table)[0]; }
  function drawProp(g, name, x, y, front, r, glows) {
    const p = PROPS[name], w = front === 'x' ? p.depth : p.along, h = front === 'x' ? p.along : p.depth;
    if (!p.low || name === 'stanchion') { const cc = P(x + w / 2, y + h / 2, 0); A.glow(g, cc[0] + 4, cc[1] + 3, (w + h) * 30 + 10, (w + h) * 15 + 5, '#000000', p.low ? 0.3 : 0.6); }
    p.draw(g, x, y, w, h, front, r);
    if (p.glow) { const c = fq(front, x, y, w, h, 0.4, 0.4, 30, 30)[0]; glows.push([c[0], c[1] + 6, 54, 50, p.glow[0], 0.28]); }
    return [w, h];
  }

  // ── bake ─────────────────────────────────────────────────────────────────
  D.bake = function (W, def, floorN) {
    const w = W.w, h = W.h, pal = W.palette, dc = def.decor || {}, seed = hash(def.id) + floorN * 7919 + ((Math.random() * 1e9) | 0), r = rng32(seed);
    const minX = -(h + M) * 32 - 10, maxX = (w + M) * 32 + 10, minY = -(WALLH + CEIL) - 12, maxY = (w + h + 2 * M) * 16 + LIP + 44;
    const cw = Math.ceil(maxX - minX), ch = Math.ceil(maxY - minY), glows = []; SHAFTS = [];
    const c = mk(cw, ch), g = c.getContext('2d'); g.translate(-minX, -minY);

    // 1) outer rooms: darker floor, extended walls, clutter — then faded with an elliptical mask
    const oc = mk(cw, ch), og = oc.getContext('2d'); og.translate(-minX, -minY);
    ZB = -LIP;
    for (let i = 0; i < w + M; i++) for (let j = 0; j < h + M; j++) {
      if (i < w && j < h) continue;
      const k = (i + j) & 1, jit = (r() - 0.5) * 0.08;
      fillPoly(og, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], A.dark(k ? pal.floorA : pal.floorB, 0.38 + jit), 0);
      og.strokeStyle = 'rgba(0,0,0,0.35)'; og.lineWidth = 1; poly(og, [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]); og.stroke();
    }
    drawWall(og, 'a', w - 0.01, w + M, pal, dc, seed, glows); drawWall(og, 'b', h - 0.01, h + M, pal, dc, seed, glows);
    const items = [], used = new Set();
    for (let i = 0; i < w + M - 1; i++) for (let j = 0; j < h + M - 1; j++) {
      if (i < w + 0.5 && j < h + 0.5) continue; if (i < 1 || j < 1) continue;
      const d = Math.max(i - w + 1, j - h + 1, 0); if (d > 5 || r() > 0.2) continue;
      const key = (i >> 1) + ',' + (j >> 1); if (used.has(key)) continue; used.add(key);
      const name = pickWeighted(r, dc.outer || { boxes: 3, barrel: 2, pallet: 1, cabinet: 1, chairs: 1, plant: 1, rack: 1, pipe: 1 });
      items.push({ d: i + j, name, x: i + 0.1, y: j + 0.1, seedv: (r() * 1e9) | 0 });
    }
    items.sort((a, b) => a.d - b.d);
    for (const it of items) drawProp(og, it.name === 'boxes' || PROPS[it.name] ? it.name : 'boxes', it.x, it.y, 'y', rng32(it.seedv), glows);
    ZB = 0;
    og.globalCompositeOperation = 'destination-in'; og.save();
    og.translate(sx(w / 2, h / 2), sy(w / 2, h / 2)); og.scale(1, 0.5);
    const mg = og.createRadialGradient(0, 0, 880, 0, 0, 880 + M * 46); mg.addColorStop(0, 'rgba(0,0,0,1)'); mg.addColorStop(0.5, 'rgba(0,0,0,0.7)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
    og.fillStyle = mg; og.fillRect(-4000, -4000, 8000, 8000); og.restore();
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(oc, 0, 0); g.restore();

    for (let q = 0; q < glows.length;) if (glows[q][6] === 'lamp') glows.splice(q, 1); else q++; // outer-room fixtures stay dark
    // 2) arena carpet: tone drifts with smooth noise, so no two neighbourhoods look alike
    const gs = 3, gw = Math.ceil(w / gs) + 2, gh = Math.ceil(h / gs) + 2, GN = []; for (let q = 0; q < gw * gh; q++) GN.push(r());
    const tn = (i, j) => { const u = i / gs, v = j / gs, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv; return (GN[iv * gw + iu] * (1 - fu) + GN[iv * gw + iu + 1] * fu) * (1 - fv) + (GN[(iv + 1) * gw + iu] * (1 - fu) + GN[(iv + 1) * gw + iu + 1] * fu) * fv; };
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
      const border = i < 1 || j < 1 || i >= w - 1 || j >= h - 1, nv = DD.clamp(tn(i, j) * 0.7 + r() * 0.3, 0, 1), jit = (r() - 0.5) * 0.06;
      const col = border ? pal.border : A.mix(A.mix(pal.floorA, pal.floorB, nv), nv > 0.5 ? '#ffffff' : '#000000', Math.abs(nv - 0.5) * 0.34 + (jit > 0 ? jit : 0));
      const tile = [P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)];
      fillPoly(g, jit < 0 && !border ? tile : tile, jit < 0 && !border ? A.dark(col, -jit) : col, 0);
      for (let s = 0; s < 7; s++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.09)'; const p = P(i + r(), j + r()); g.fillRect(p[0], p[1], 2, 1); }
      if (!border) { // light from the upper corner: bevelled tiles read as separate slabs
        const a0 = P(i, j), a1 = P(i + 1, j + 1), marble = dc.floor === 'marble', gr = g.createLinearGradient(a0[0], a0[1], a1[0], a1[1]);
        gr.addColorStop(0, 'rgba(255,255,255,' + (marble ? 0.085 : 0.04) + ')'); gr.addColorStop(0.55, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,' + (marble ? 0.22 : 0.13) + ')');
        poly(g, tile); g.fillStyle = gr; g.fill();
        if (dc.floor === 'carpet') for (let s = 0; s < 34; s++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.16)'; const p = P(i + r(), j + r()); g.fillRect(p[0], p[1], 1, 1); }
        if (marble && r() < 0.5) { g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1; g.beginPath(); const u = r(), v = r(); g.moveTo(...P(i + u, j + v)); g.lineTo(...P(i + DD.clamp(u + (r() - 0.5) * 0.9, 0, 1), j + DD.clamp(v + (r() - 0.5) * 0.9, 0, 1))); g.stroke(); }
      }
      g.strokeStyle = pal.seam; g.lineWidth = 1; poly(g, tile); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.05)'; g.beginPath(); g.moveTo(...P(i, j + 1)); g.lineTo(...P(i, j)); g.lineTo(...P(i + 1, j)); g.stroke();
      if (!border && r() < 0.1) { g.strokeStyle = 'rgba(8,10,12,0.55)'; g.lineWidth = 1.4; g.beginPath(); let u = r(), v = r(); g.moveTo(...P(i + u, j + v)); for (let s = 0; s < 4; s++) { u = DD.clamp(u + (r() - 0.5) * 0.5, 0, 1); v = DD.clamp(v + (r() - 0.5) * 0.5, 0, 1); g.lineTo(...P(i + u, j + v)); } g.stroke(); }
      if (!border && r() < 0.08) { const p = P(i + 0.5, j + 0.5); g.fillStyle = 'rgba(40,30,20,0.13)'; g.beginPath(); g.ellipse(p[0], p[1], 10 + r() * 14, 5 + r() * 7, 0, 0, TAU); g.fill(); }
    }
    // rug, Greek-key border and the labyrinth seal
    if (!dc.noRug) {
    const rw = Math.min(11, w - 8), rh = Math.min(11, h - 8), rx = (w - rw) / 2, ry = (h - rh) / 2;
    g.globalAlpha = 0.6; fillPoly(g, [P(rx, ry), P(rx + rw, ry), P(rx + rw, ry + rh), P(rx, ry + rh)], pal.rug, 0); g.globalAlpha = 1;
    g.strokeStyle = pal.rugLine; g.globalAlpha = 0.45; g.lineWidth = 2; poly(g, [P(rx, ry), P(rx + rw, ry), P(rx + rw, ry + rh), P(rx, ry + rh)]); g.stroke();
    poly(g, [P(rx + 0.55, ry + 0.55), P(rx + rw - 0.55, ry + 0.55), P(rx + rw - 0.55, ry + rh - 0.55), P(rx + 0.55, ry + rh - 0.55)]); g.stroke();
    g.lineWidth = 1.5; g.globalAlpha = 0.34;
    const key = [[0, 0], [0, 0.26], [0.34, 0.26], [0.34, 0.07], [0.14, 0.07], [0.14, 0.17]];
    const edges = [[rx + 0.12, ry + 0.12, 1, 0, 0, 1, rw - 0.24], [rx + rw - 0.12, ry + 0.12, 0, 1, -1, 0, rh - 0.24], [rx + rw - 0.12, ry + rh - 0.12, -1, 0, 0, -1, rw - 0.24], [rx + 0.12, ry + rh - 0.12, 0, -1, 1, 0, rh - 0.24]];
    for (const [ox, oy, ux, uy, nx, ny, len] of edges) for (let s = 0; s < len - 0.4; s += 0.5) { g.beginPath(); key.forEach(([a, b], idx) => { const p = P(ox + ux * (s + a) + nx * b, oy + uy * (s + a) + ny * b); if (idx) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); }
    const cp = P(w / 2, h / 2); g.save(); g.translate(cp[0], cp[1]); g.scale(1, 0.5); g.globalAlpha = 0.4; g.strokeStyle = pal.rugLine;
    [[1.0, 0.2, 6.0], [1.7, 0.2, 2.4], [2.4, 0.2, 5.4], [3.1, 0.2, 3.0]].forEach(([rr, a0, a1], idx) => { g.lineWidth = 2.4; g.beginPath(); g.arc(0, 0, rr * 45.25, a0 + idx * 1.3, a1 + idx * 1.3); g.stroke(); });
    g.lineWidth = 1.4; for (let a = 0; a < TAU; a += TAU / 24) { g.beginPath(); g.moveTo(Math.cos(a) * 3.5 * 45.25, Math.sin(a) * 3.5 * 45.25); g.lineTo(Math.cos(a) * 3.8 * 45.25, Math.sin(a) * 3.8 * 45.25); g.stroke(); }
    g.beginPath(); g.arc(0, 0, 0.35 * 45.25, 0, TAU); g.fillStyle = pal.rugLine; g.globalAlpha = 0.3; g.fill(); g.restore(); g.globalAlpha = 1;
    }

    // themed floor detail: cable troughs (bullpen), gold labyrinth inlay + lava cracks (Tartarus)
    if (dc.cables) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (let n = 0; n < 7; n++) {
        let u = r() * w, v = r() * h, a = r() * TAU; const pts = [[u, v]];
        for (let k = 0; k < 9; k++) { a += (r() - 0.5) * 0.9; u = DD.clamp(u + Math.cos(a) * 1.4, 1.3, w - 1.3); v = DD.clamp(v + Math.sin(a) * 1.4, 1.3, h - 1.3); pts.push([u, v]); }
        for (const [lw, col] of [[7, '#0d0e10'], [4.4, '#1d1f23'], [1.4, '#3b3e44']]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); pts.forEach(([a1, b1], i) => { const p = P(a1, b1); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); }
      }
    }
    if (dc.inlay) { // gold labyrinth inlaid in the marble
      const n = Math.max(6, Math.min(10, Math.floor(Math.min(w, h) - 8))), ox = Math.floor((w - n) / 2), oy = Math.floor((h - n) / 2), mr = rng32(seed ^ 0xabc);
      const seen = new Uint8Array(n * n), passR = new Uint8Array(n * n), passD = new Uint8Array(n * n), st = [[0, 0]]; seen[0] = 1;
      while (st.length) {
        const [i, j] = st[st.length - 1], nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a1, b1]) => i + a1 >= 0 && j + b1 >= 0 && i + a1 < n && j + b1 < n && !seen[(j + b1) * n + i + a1]);
        if (!nb.length) { st.pop(); continue; }
        const [a1, b1] = nb[Math.floor(mr() * nb.length)]; seen[(j + b1) * n + i + a1] = 1;
        if (a1 === 1) passR[j * n + i] = 1; else if (a1 === -1) passR[j * n + i - 1] = 1; else if (b1 === 1) passD[j * n + i] = 1; else passD[(j - 1) * n + i] = 1;
        st.push([i + a1, j + b1]);
      }
      g.lineCap = 'round';
      const seg = (x0, y0, x1, y1) => { const a1 = P(ox + x0, oy + y0), b1 = P(ox + x1, oy + y1); g.beginPath(); g.moveTo(a1[0], a1[1]); g.lineTo(b1[0], b1[1]); g.stroke(); };
      for (const [col, lw, al] of [['#0b0b0e', 5, 0.55], ['#d6b45a', 2.2, 0.6]]) {
        g.strokeStyle = col; g.lineWidth = lw; g.globalAlpha = al;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          if (!passR[j * n + i] && i < n - 1) seg(i + 1, j, i + 1, j + 1);
          if (!passD[j * n + i] && j < n - 1) seg(i, j + 1, i + 1, j + 1);
        }
        seg(0, 0, n, 0); seg(0, n, n, n); seg(0, 1, 0, n); seg(n, 0, n, n - 1);
      }
      g.globalAlpha = 1;
    }
    if (dc.lava) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (let n = 0; n < dc.lava; n++) {
        const edge = r(); let u = edge < 0.5 ? 2 + r() * (w - 4) : (r() < 0.5 ? 1.6 : w - 1.6), v = edge < 0.5 ? (r() < 0.5 ? 1.6 : h - 1.6) : 2 + r() * (h - 4), a = Math.atan2(h / 2 - v, w / 2 - u) + (r() - 0.5);
        const pts = [[u, v]]; for (let k = 0; k < 6; k++) { a += (r() - 0.5) * 1.1; u = DD.clamp(u + Math.cos(a) * 0.9, 1.2, w - 1.2); v = DD.clamp(v + Math.sin(a) * 0.9, 1.2, h - 1.2); pts.push([u, v]); }
        for (const [lw, col, al] of [[9, '#07070a', 0.8], [5, '#d8431a', 0.95], [2.2, '#ffd27a', 0.95]]) { g.strokeStyle = col; g.globalAlpha = al; g.lineWidth = lw; g.beginPath(); pts.forEach(([a1, b1], i) => { const p = P(a1, b1); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke(); }
        g.globalAlpha = 1; for (let k = 1; k < pts.length; k += 2) { const p = P(pts[k][0], pts[k][1]); glows.push([p[0], p[1], 56, 28, '#ff6a2a', 0.3]); }
      }
    }
    // floor character: veining + glossy window reflections (marble), foot-traffic wear + markings (carpet), AO along walls
    {
      const arena = [P(0, 0), P(w, 0), P(w, h), P(0, h)], cc = P(w / 2, h / 2);
      const ground = (x0, y0, fn) => { const o = P(x0, y0); g.save(); g.translate(o[0], o[1]); g.transform(0.5, 0.25, -0.5, 0.25, 0, 0); fn(g); g.restore(); }; // 64 units per tile
      if (dc.floor === 'marble') {
        g.save(); poly(g, arena); g.clip(); g.lineCap = 'round'; g.lineJoin = 'round';
        const vein = A.mix(pal.trim, '#ffffff', 0.55);
        for (let n = 0; n < 16; n++) {
          let u = r() * w, v = r() * h, a = r() * TAU; const pts = [[u, v]];
          for (let k = 0; k < 10; k++) { a += (r() - 0.5) * 0.7; u += Math.cos(a) * 1.3; v += Math.sin(a) * 1.3; pts.push([u, v]); }
          for (const [lw, col, al] of [[3.2, '#000000', 0.16], [1.1, vein, 0.1]]) { g.strokeStyle = col; g.globalAlpha = al; g.lineWidth = lw; g.beginPath(); pts.forEach(([a1, b1], i2) => { const q = P(a1, b1); if (i2) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.stroke(); }
        }
        g.globalAlpha = 1; g.globalCompositeOperation = 'lighter'; // sheen: two soft bands where the windows throw light across the polished stone
        for (const [off, wd, al] of [[-120, 38, 0.06], [140, 70, 0.045]]) { g.save(); g.translate(cc[0] + off, cc[1] + off * 0.5); g.rotate(0.4636); const gr = g.createLinearGradient(0, -wd, 0, wd); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,' + al + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-900, -wd, 1800, wd * 2); g.restore(); }
        g.restore();
      } else if (dc.floor === 'carpet') {
        g.save(); poly(g, arena); g.clip(); g.lineCap = 'round';
        for (const [a1, b1, a2, b2] of [[2, h / 2, w - 2, h / 2], [w / 2, 2, w / 2, h - 2]]) { // worn walkways
          for (const [lw, col] of [[46, 'rgba(0,0,0,0.12)'], [22, 'rgba(0,0,0,0.1)'], [8, 'rgba(255,255,255,0.025)']]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(...P(a1, b1)); g.lineTo(...P(a2, b2)); g.stroke(); }
        }
        g.restore();
      }
      if (dc.lanes) { // painted safety lanes: worn, broken, never straight
        g.save(); poly(g, arena); g.clip();
        for (const off of [-5.2, 5.2]) for (const horiz of [true, false]) {
          const wob = off + (r() - 0.5) * 1.4, len = horiz ? w : h;
          for (let t = 1.2; t < len - 1.2;) {
            const dl = 0.25 + r() * 0.55, gp = 0.12 + r() * 0.8, lat = (r() - 0.5) * 0.1;
            if (r() > 0.18) { const a1 = horiz ? [t, h / 2 + wob + lat] : [w / 2 + wob + lat, t], b1 = horiz ? [t + dl, h / 2 + wob + lat] : [w / 2 + wob + lat, t + dl]; g.lineCap = 'butt'; g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 5; g.beginPath(); g.moveTo(...P(...a1)); g.lineTo(...P(...b1)); g.stroke(); g.strokeStyle = 'rgba(232,190,64,' + (0.3 + r() * 0.4).toFixed(2) + ')'; g.lineWidth = 2.4; g.stroke(); }
            t += dl + gp;
          }
        }
        g.restore();
      }
      if (dc.waves) { // acoustic ripple + glowing floor strips
        g.save(); poly(g, arena); g.clip(); g.translate(cc[0], cc[1]); g.scale(1, 0.5); g.globalCompositeOperation = 'lighter';
        for (let k = 1; k <= 6; k++) { g.strokeStyle = 'rgba(169,139,224,' + (0.1 - k * 0.011).toFixed(3) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, k * 82, 0, TAU); g.stroke(); }
        g.restore(); g.save(); poly(g, arena); g.clip(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
        for (const yy of [3.2, h - 3.2]) { for (const [lw, al] of [[9, 0.07], [2.4, 0.5]]) { g.strokeStyle = 'rgba(190,150,255,' + al + ')'; g.lineWidth = lw; g.beginPath(); g.moveTo(...P(2, yy)); g.lineTo(...P(w - 2, yy)); g.stroke(); } }
        g.restore();
      }
      if (dc.stencil) { // stencilled floor text, lying flat in the iso plane
        g.globalAlpha = 0.3; g.fillStyle = dc.lanes ? '#e8be40' : '#d8d2c0'; g.font = '700 26px sans-serif'; g.textAlign = 'left';
        ground(2.4, h - 2.2, (gg) => gg.fillText(dc.stencil, 0, 0)); ground(w - 2.6 - dc.stencil.length * 0.42, 2.9, (gg) => gg.fillText(dc.stencil, 0, 0));
        g.globalAlpha = 1;
      }
      // ── chaos layer: grime, stains, cracks and litter, placed with no regard for the tile grid ──
      g.save(); poly(g, arena); g.clip();
      for (let n = 0; n < 80; n++) { const q = P(r() * w, r() * h); A.glow(g, q[0], q[1], 30 + r() * 140, 15 + r() * 70, '#000000', 0.05 + r() * 0.17); }
      const stain = { styx: '#1f6a72', bullpen: '#08080a', callcenter: '#5a3a8a', tartarus: '#0a0606' }[def.id] || '#000000';
      for (let n = 0; n < 16; n++) { const q = P(r() * w, r() * h); A.glow(g, q[0], q[1], 20 + r() * 70, 10 + r() * 35, stain, 0.1 + r() * 0.18); }
      g.globalCompositeOperation = 'lighter'; for (let n = 0; n < 40; n++) { const q = P(r() * w, r() * h); g.save(); g.translate(q[0], q[1]); g.rotate(0.46 + (r() - 0.5) * 0.3); g.fillStyle = 'rgba(255,255,255,' + (0.015 + r() * 0.03).toFixed(3) + ')'; g.fillRect(-10 - r() * 40, -1, 20 + r() * 80, 2 + r() * 3); g.restore(); } g.globalCompositeOperation = 'source-over';
      g.lineCap = 'round'; g.lineJoin = 'round';
      const crack = (u, v, a, L, depth) => {
        const pts = [[u, v]]; for (let k = 0; k < L; k++) { a += (r() - 0.5) * 1.1; u += Math.cos(a) * (0.35 + r() * 0.8); v += Math.sin(a) * (0.35 + r() * 0.8); pts.push([u, v]); if (depth < 2 && r() < 0.16) crack(u, v, a + (r() < 0.5 ? 1 : -1) * (0.6 + r()), 2 + Math.floor(r() * 4), depth + 1); }
        for (const [lw, col, dx] of [[1.8, 'rgba(4,4,6,0.7)', 0], [1, 'rgba(255,255,255,0.07)', 1.3]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); pts.forEach(([a1, b1], i2) => { const q = P(a1, b1); if (i2) g.lineTo(q[0] + dx, q[1]); else g.moveTo(q[0] + dx, q[1]); }); g.stroke(); }
      };
      for (let n = 0; n < 10; n++) crack(r() * w, r() * h, r() * TAU, 5 + Math.floor(r() * 9), 0);
      const centers = []; for (let n = 0; n < 10; n++) centers.push([1.5 + r() * (w - 3), 1.5 + r() * (h - 3), 0.8 + r() * 1.8]);
      const gz = () => (r() + r() + r() - 1.5) / 1.5, TONE = ['#ebe7d8', '#d9d3bd', '#f4f0e4', '#c9d6dc', '#e8d36a', '#e9c9c0', '#bfc7b0'];
      for (let n = 0; n < 300; n++) {
        let x, y; if (r() < 0.78) { const c = centers[Math.floor(r() * centers.length)]; x = c[0] + gz() * c[2]; y = c[1] + gz() * c[2]; } else { x = r() * w; y = r() * h; }
        x = DD.clamp(x, 0.7, w - 0.7); y = DD.clamp(y, 0.7, h - 0.7); const kind = r();
        ground(x, y, (gg) => {
          gg.rotate(r() * TAU);
          if (kind < 0.62) { const pw = 5 + r() * 5, ph = 4 + r() * 4; gg.fillStyle = TONE[Math.floor(r() * TONE.length)]; gg.strokeStyle = 'rgba(8,8,10,0.65)'; gg.lineWidth = 1.2; gg.fillRect(-pw, -ph, pw * 2, ph * 2); gg.strokeRect(-pw, -ph, pw * 2, ph * 2); gg.fillStyle = 'rgba(20,20,30,0.28)'; for (let l = 0; l < 3; l++) gg.fillRect(-pw + 1.5, -ph + 1.5 + l * (ph * 0.6), pw * (0.8 + r() * 1.0), 1); }
          else if (kind < 0.74) { gg.fillStyle = '#cfcab8'; gg.strokeStyle = 'rgba(8,8,10,0.7)'; gg.lineWidth = 1.2; gg.beginPath(); gg.arc(0, 0, 2.6 + r() * 2, 0, TAU); gg.fill(); gg.stroke(); }
          else if (kind < 0.86) { for (let l = 0; l < 6; l++) { gg.fillStyle = r() < 0.5 ? '#e8e4d6' : '#c9c4b0'; gg.fillRect((r() - 0.5) * 16, (r() - 0.5) * 12, 1.4, 7 + r() * 6); } }
          else if (kind < 0.94) { gg.fillStyle = r() < 0.5 ? 'rgba(190,225,245,0.75)' : 'rgba(150,150,160,0.8)'; gg.beginPath(); gg.moveTo(0, -3); gg.lineTo(4, 2); gg.lineTo(-3, 3); gg.closePath(); gg.fill(); }
          else { gg.fillStyle = '#e9e5d6'; gg.strokeStyle = 'rgba(8,8,10,0.75)'; gg.lineWidth = 1.3; gg.beginPath(); gg.ellipse(0, 0, 4, 3.2, 0, 0, TAU); gg.fill(); gg.stroke(); gg.fillStyle = '#4a2f1c'; gg.beginPath(); gg.ellipse(0, -0.5, 2.6, 2, 0, 0, TAU); gg.fill(); }
        });
      }
      g.restore();
      // ambient occlusion where the floor meets the back walls
      for (let k = 0; k < 9; k++) { const a = (0.34 * Math.pow(1 - k / 9, 2)).toFixed(3), d0 = k * 0.28, d1 = d0 + 0.3; g.fillStyle = 'rgba(0,0,0,' + a + ')'; poly(g, [P(0, d0), P(w, d0), P(w, d1), P(0, d1)]); g.fill(); poly(g, [P(d0, 0), P(d1, 0), P(d1, h), P(d0, h)]); g.fill(); }
    }
    // pooled fluorescent light on the carpet
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let px = 3; px < w; px += 7) for (let py = 3; py < h; py += 7) { const p = P(px, py); A.glow(g, p[0], p[1], 4.3 * 45, 4.3 * 22.6, pal.light, 0.1); A.glow(g, p[0], p[1], 2 * 45, 2 * 22.6, pal.light, 0.06); }
    g.restore();

    // 3) lip (arena sits on a raised slab) and hazard-tape edging
    fillPoly(g, quadX(w, 0, h, -LIP, 0), pal.lip, 2.6); fillPoly(g, quadY(h, 0, w, -LIP, 0), A.dark(pal.lip, 0.2), 2.6);
    g.strokeStyle = pal.trim; g.globalAlpha = 0.6; g.lineWidth = 2; g.beginPath(); g.moveTo(...P(w, 0)); g.lineTo(...P(w, h)); g.lineTo(...P(0, h)); g.stroke(); g.globalAlpha = 1;

    // 4) back walls + ceiling
    SHAFTS = []; drawWall(g, 'a', 0, w, pal, dc, seed, glows); drawWall(g, 'b', 0, h, pal, dc, seed, glows);
    g.save(); g.globalCompositeOperation = 'lighter'; // light spilling from windows and screens onto the floor
    for (const [wall, ta, tb, name] of SHAFTS) {
      const col = name === 'city' ? '255,120,70' : name === 'redscreen' ? '255,80,60' : name === 'screen' ? '120,220,235' : '196,226,255', k = name === 'window' ? 0.1 : name === 'city' ? 0.12 : 0.07, L = name === 'screen' ? 3.2 : 5, sk = 1.6;
      for (let b = 0; b < 8; b++) {
        const d0 = b * L / 8, d1 = (b + 1) * L / 8, al = (k * Math.pow(1 - b / 8, 1.6)).toFixed(3);
        const pts = wall === 'a' ? [P(ta + d0 * sk / L, d0), P(tb + d0 * sk / L, d0), P(tb + d1 * sk / L, d1), P(ta + d1 * sk / L, d1)] : [P(d0, ta + d0 * sk / L), P(d0, tb + d0 * sk / L), P(d1, tb + d1 * sk / L), P(d1, ta + d1 * sk / L)];
        fillPoly(g, pts, 'rgba(' + col + ',' + al + ')', 0);
      }
    }
    g.restore();

    // 5) wall-side props (tall) and low edge clutter at the front
    const list = [], stripT = dc.strip || { cabinet: 3, plant: 2, copier: 1, cooler: 1, boxes: 2, bin: 1, vending: 1 };
    for (const wall of ['a', 'b']) {
      const len = wall === 'a' ? w : h;
      for (let t = 1.7; t < len - 1.2;) {
        if (r() < 0.22) { t += 1.2; continue; }
        const name = pickWeighted(r, stripT), p = PROPS[name], front = wall === 'a' ? 'y' : 'x';
        const x = wall === 'a' ? t : 0.12, y = wall === 'a' ? 0.12 : t;
        list.push({ d: x + y, name, x, y, front, seedv: (r() * 1e9) | 0 });
        t += p.along + 0.5 + r() * 1.6;
      }
    }
    const lowT = dc.low || { lowbox: 2, mat: 1, cone: 1, wetsign: 1 };
    for (const side of ['x', 'y']) for (let t = 2; t < (side === 'x' ? h : w) - 2; t += 3 + r() * 5) {
      const name = pickWeighted(r, lowT), p = PROPS[name];
      const x = side === 'x' ? w - 0.85 : t, y = side === 'x' ? t : h - 0.85;
      list.push({ d: x + y, name, x, y, front: 'y', seedv: (r() * 1e9) | 0 });
    }
    list.sort((a, b) => a.d - b.d);
    for (const it of list) drawProp(g, it.name, it.x, it.y, it.front, rng32(it.seedv), glows);

    // 6) baked light glows (ceiling tubes, vending machines)
    const lamps = []; g.save(); g.globalCompositeOperation = 'lighter';
    for (const gl of glows) { if (gl[6] === 'lamp') lamps.push({ x: gl[0], y: gl[1], rx: gl[2], ry: gl[3], col: gl[4], a: gl[5], kind: gl[7], ph: r() * 100 }); else A.glow(g, gl[0], gl[1], gl[2], gl[3], gl[4], gl[5]); }
    g.restore();
    return { c, ox: minX, oy: minY, lamps };
  };

  // ── dynamic obstacles (depth-sorted with actors) ─────────────────────────
  D.drawObstacle = function (g, o, pal) {
    ZB = 0;
    const stone = pal.obsA, x = o.x, y = o.y, w = o.w, h = o.h, z = o.z;
    const tNow = (DD.game && DD.game.time) || 0, hitK = o.brk ? Math.max(0, 1 - (tNow - o.hitT) / 0.14) : 0;
    if (hitK > 0) { g.save(); g.translate((Math.random() - 0.5) * 5 * hitK, (Math.random() - 0.5) * 3 * hitK); } // impact shudder
    if (o.kind === 'pillar') {
      box(g, x - 0.1, y - 0.1, w + 0.2, h + 0.2, 10, A.lite(stone, 0.18), { lw: 2.4 });
      box(g, x + 0.14, y + 0.14, w - 0.28, h - 0.28, z - 10, stone, { z0: 10, lw: 2.4 });
      g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1.6; // fluting
      for (let i = 1; i < 4; i++) { const u = i / 4; g.beginPath(); g.moveTo(...P(x + w - 0.14, y + 0.14 + u * (h - 0.28), z - 10)); g.lineTo(...P(x + w - 0.14, y + 0.14 + u * (h - 0.28), 12)); g.stroke(); g.beginPath(); g.moveTo(...P(x + 0.14 + u * (w - 0.28), y + h - 0.14, z - 10)); g.lineTo(...P(x + 0.14 + u * (w - 0.28), y + h - 0.14, 12)); g.stroke(); }
      box(g, x - 0.06, y - 0.06, w + 0.12, h + 0.12, z, A.lite(stone, 0.18), { z0: z - 9, lw: 2.4 });
      g.strokeStyle = pal.trim; g.globalAlpha = 0.6; g.lineWidth = 2; g.beginPath(); g.moveTo(...P(x + w - 0.14, y + h - 0.14, z - 12)); g.lineTo(...P(x + w - 0.14, y + 0.14, z - 12)); g.moveTo(...P(x + w - 0.14, y + h - 0.14, z - 12)); g.lineTo(...P(x + 0.14, y + h - 0.14, z - 12)); g.stroke(); g.globalAlpha = 1;
    } else if (o.kind === 'desk') {
      const col = A.lite(pal.obsB, 0.12);
      box(g, x, y, w, h, 26, col, { lw: 2.4 });
      for (let i = 0; i < Math.max(2, Math.round(w / 1.2)); i++) { const u0 = 0.06 + i * (0.88 / Math.max(2, Math.round(w / 1.2))), u1 = u0 + 0.8 / Math.max(2, Math.round(w / 1.2)); fillPoly(g, quadY(y + h, x + u0 * w, x + u1 * w, 4, 20), A.dark(col, 0.2), 1.4); fillPoly(g, quadY(y + h, x + (u0 + u1) / 2 * w - 0.06, x + (u0 + u1) / 2 * w + 0.06, 11, 13), '#cfd5da', 1); }
      const mx = x + w * 0.5, my = y + h * 0.35;
      box(g, mx - 0.34, my - 0.05, 0.68, 0.1, 44, '#1a2026', { z0: 26, lw: 1.8 });
      fillPoly(g, quadY(my + 0.05, mx - 0.28, mx + 0.28, 30, 41), '#6fb4cc', 0);
      box(g, mx - 0.12, my - 0.04, 0.24, 0.1, 30, '#1a2026', { z0: 26, lw: 1.4 });
      box(g, mx - 0.4, y + h * 0.65, 0.8, 0.22, 28, '#d7dbde', { z0: 26, lw: 1.4 });
      fillPoly(g, [P(x + w * 0.12, y + h * 0.55, 27), P(x + w * 0.12 + 0.45, y + h * 0.5, 27), P(x + w * 0.12 + 0.5, y + h * 0.5 + 0.35, 27), P(x + w * 0.12 + 0.05, y + h * 0.55 + 0.35, 27)], '#f2eee2', 1.2);

    } else if (o.kind === 'turnstile') {
      box(g, x, y, w, h, 30, '#59636b', { lw: 2.2 }); const front = w > h ? 'y' : 'x';
      fillPoly(g, fq(front, x, y, w, h, 0.2, 0.8, 8, 22), '#2b333a', 1.4);
      const lc = ((DD.game && DD.game.time) || 0) % 2 < 1 ? '#4ad68a' : '#ff4a3d'; fillPoly(g, fq(front, x, y, w, h, 0.4, 0.6, 24, 29), lc, 1.2);
      box(g, x + w * 0.1, y + h * 0.1, w * 0.8, h * 0.8, 38, '#7c8790', { z0: 30, lw: 1.8 });
    } else if (o.kind === 'kiosk') {
      box(g, x, y, w, h, 12, '#313a42', { lw: 2.2 }); box(g, x + 0.12, y + 0.12, w - 0.24, h - 0.24, o.z, '#3c4650', { z0: 12, lw: 2.2 });
      const front = w > h ? 'y' : 'x'; fillPoly(g, fq(front, x + 0.12, y + 0.12, w - 0.24, h - 0.24, 0.14, 0.86, o.z - 40, o.z - 10), '#5fd6ea', 1.6); fillPoly(g, fq(front, x + 0.12, y + 0.12, w - 0.24, h - 0.24, 0.22, 0.62, o.z - 24, o.z - 20), 'rgba(255,255,255,0.55)', 0);
    } else if (o.kind === 'bullpillar') {
      box(g, x - 0.1, y - 0.1, w + 0.2, h + 0.2, 10, A.lite(stone, 0.18), { lw: 2.4 }); box(g, x + 0.14, y + 0.14, w - 0.28, h - 0.28, z, stone, { z0: 10, lw: 2.4 });
      box(g, x - 0.06, y - 0.06, w + 0.12, h + 0.12, z, '#2a2118', { z0: z - 9, lw: 2.4 });
      const hc = P(x + w - 0.05, y + h - 0.05, z - 36); g.save(); g.translate(hc[0], hc[1]);
      A.cel(g, A.poly([[-15, -8], [-30, -22], [-22, -4]]), '#e0cf9f', { lw: 2 }); A.cel(g, A.poly([[15, -8], [30, -22], [22, -4]]), '#e0cf9f', { lw: 2 }); A.cel(g, A.ell(0, 0, 16, 19), '#b7873c', { lw: 2.4 }); A.cel(g, A.ell(0, 10, 9, 7), '#8f6a30', { lw: 1.8 });
      A.flat(g, A.ell(-6, -4, 2.2, 2.2), '#33c8b0', 1); A.flat(g, A.ell(6, -4, 2.2, 2.2), '#33c8b0', 1); g.restore();
    } else if (o.kind === 'glasspod') {
      const gl = 'rgba(150,205,232,0.26)', t = ((DD.game && DD.game.time) || 0);
      box(g, x, y, w, h, 8, '#3d4650', { lw: 2.2 });
      box(g, x + w * 0.22, y + h * 0.3, w * 0.56, h * 0.4, 26, '#6a5a86', { z0: 8, lw: 1.8 });
      fillPoly(g, quadY(y + h * 0.32, x + w * 0.3, x + w * 0.7, 26, 40), '#c79bff', 1.2); fillPoly(g, quadY(y + h * 0.32, x + w * 0.34, x + w * 0.66, 30, 36), 'rgba(255,255,255,' + (0.4 + 0.3 * Math.sin(t * 5)).toFixed(2) + ')', 0);
      fillPoly(g, quadX(x + w, y, y + h, 8, z), gl, 1.8); fillPoly(g, quadY(y + h, x, x + w, 8, z), gl, 1.8);
      fillPoly(g, [P(x, y, z), P(x + w, y, z), P(x + w, y + h, z), P(x, y + h, z)], 'rgba(170,215,238,0.22)', 2.2);
      g.strokeStyle = '#a98be0'; g.lineWidth = 2; g.beginPath(); g.moveTo(...P(x + w, y + h, 8)); g.lineTo(...P(x + w, y + h, z)); g.stroke();
      // glass sheen + edge highlights so it reads as a pane, not a box
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(220,240,255,0.55)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(...P(x + w, y + h * 0.1, z - 4)); g.lineTo(...P(x + w, y + h * 0.1, 14)); g.moveTo(...P(x + w * 0.1, y + h, z - 4)); g.lineTo(...P(x + w * 0.1, y + h, 14)); g.stroke();
      fillPoly(g, [P(x + w, y + h * 0.25, z - 8), P(x + w, y + h * 0.42, z - 8), P(x + w, y + h * 0.18, 20), P(x + w, y + h * 0.04, 20)], 'rgba(255,255,255,0.12)', 0);
      fillPoly(g, [P(x + w * 0.25, y + h, z - 8), P(x + w * 0.42, y + h, z - 8), P(x + w * 0.18, y + h, 20), P(x + w * 0.04, y + h, 20)], 'rgba(255,255,255,0.1)', 0);
      g.restore();
      const dmgK = 1 - o.hp / o.maxHp;
      if (dmgK > 0) { // spider-web cracks grow with damage
        const rc = rng32(Math.floor(x * 97 + y * 31)); g.strokeStyle = 'rgba(235,248,255,0.85)'; g.lineWidth = 1.3;
        const nC = Math.ceil(dmgK * 6);
        for (const face of [0, 1]) for (let c = 0; c < nC; c++) {
          let u = 0.3 + rc() * 0.4, zz = 24 + rc() * 22; g.beginPath(); const pt = (uu, z2) => face ? P(x + w, y + uu * h, z2) : P(x + uu * w, y + h, z2);
          g.moveTo(...pt(u, zz));
          for (let k = 0; k < 4; k++) { u = DD.clamp(u + (rc() - 0.5) * 0.28, 0.02, 0.98); zz = DD.clamp(zz + (rc() - 0.5) * 30, 10, z - 6); g.lineTo(...pt(u, zz)); }
          g.stroke();
        }
      }
    } else if (o.kind === 'lyre') {
      const t = ((DD.game && DD.game.time) || 0);
      box(g, x - 0.1, y - 0.1, w + 0.2, h + 0.2, 12, '#5a4a6e', { lw: 2.4 }); box(g, x + 0.2, y + 0.2, w - 0.4, h - 0.4, z - 24, '#7a5c36', { z0: 12, lw: 2.4 });
      const c = P(x + w / 2, y + h / 2, z - 24); g.save(); g.translate(c[0], c[1]);
      A.cel(g, A.seg(-11, 0, 3, -11, -26, 3), '#d6b45a', { lw: 2 }); A.cel(g, A.seg(11, 0, 3, 11, -26, 3), '#d6b45a', { lw: 2 }); A.cel(g, A.seg(-11, -26, 3, 11, -26, 3), '#d6b45a', { lw: 2 });
      g.strokeStyle = '#e8d9ff'; g.lineWidth = 1.4; for (const dx of [-5, 0, 5]) { g.beginPath(); g.moveTo(dx, -4); g.lineTo(dx, -24); g.stroke(); }
      g.strokeStyle = 'rgba(199,155,255,' + (0.8 - ((t * 1.2) % 1) * 0.8).toFixed(2) + ')'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, -14, 14 + ((t * 1.2) % 1) * 20, 6 + ((t * 1.2) % 1) * 9, 0, 0, TAU); g.stroke(); g.restore();
    } else if (o.kind === 'table') {
      const t = ((DD.game && DD.game.time) || 0), wood = '#6b4330';
      for (let i = 0; i < Math.floor(w / 1.1); i++) for (const side of [0, 1]) { const cx = x + 0.55 + i * 1.1 - 0.3, cy = side ? y + h + 0.05 : y - 0.55; box(g, cx, cy, 0.6, 0.5, 20, '#5a2f26', { lw: 1.6 }); box(g, cx, side ? cy + 0.38 : cy, 0.6, 0.12, 42, '#6c382d', { z0: 20, lw: 1.6 }); }
      box(g, x, y, w, h, 28, wood, { lw: 2.6, top: '#7d5238' });
      g.strokeStyle = '#d6b45a'; g.globalAlpha = 0.8; g.lineWidth = 2; g.beginPath(); g.moveTo(...P(x + 0.25, y + h / 2, 28)); g.lineTo(...P(x + w - 0.25, y + h / 2, 28)); g.stroke(); g.globalAlpha = 1;
      for (let i = 0; i < 6; i++) { const px = x + 0.5 + i * (w - 1.1) / 5; fillPoly(g, [P(px, y + 0.35, 28.5), P(px + 0.35, y + 0.3, 28.5), P(px + 0.4, y + 0.65, 28.5), P(px + 0.05, y + 0.7, 28.5)], '#f2eee2', 1); }
    } else if (o.kind === 'brazier') {
      const t = ((DD.game && DD.game.time) || 0);
      box(g, x, y, w, h, 24, '#6a5230', { lw: 2.2 }); const c = P(x + w / 2, y + h / 2, 24); g.save(); g.translate(c[0], c[1]);
      A.cel(g, (gg) => { gg.moveTo(-15, -4); gg.lineTo(-10, 11); gg.lineTo(10, 11); gg.lineTo(15, -4); gg.ellipse(0, -4, 15, 6, 0, 0, Math.PI, true); }, '#a8793a', { lw: 2.4 });
      const f = 1 + 0.12 * Math.sin(t * 13), f2 = 1 + 0.18 * Math.sin(t * 9 + 1); A.flat(g, A.poly([[-9, -6], [-4, -26 * f], [0, -14], [4, -32 * f2], [10, -6]]), '#ff7a22', 1.8); A.flat(g, A.poly([[-4, -6], [0, -20 * f2], [5, -6]]), '#ffd878', 0); g.restore();
    } else if (o.kind === 'coffee') {
      const t = ((DD.game && DD.game.time) || 0), brew = Math.max(0, 1 - (t - (o.brewT || -9)) / 1.4), front = 'y';
      box(g, x, y, w, h, z, '#8d98a3', { lw: 2.4 });
      fillPoly(g, quadY(y + h, x + w * 0.1, x + w * 0.9, z - 18, z - 4), '#252c33', 1.4);            // top panel
      fillPoly(g, quadY(y + h, x + w * 0.2, x + w * 0.8, 14, z - 22), '#1b2127', 1.4);               // brew bay
      fillPoly(g, quadY(y + h, x + w * 0.42, x + w * 0.58, 14, 26), '#f2eee2', 1.2);                 // cup
      const on = o.charges > 0; fillPoly(g, quadY(y + h, x + w * 0.14, x + w * 0.26, z - 14, z - 8), on ? '#4ad68a' : '#ff4a3d', 0.8);
      fillPoly(g, quadY(y + h, x + w * 0.3, x + w * 0.4, z - 14, z - 8), '#e8c48a', 0.8);
      if (brew > 0) { fillPoly(g, quadY(y + h, x + w * 0.48, x + w * 0.52, 26, z - 22), 'rgba(110,70,30,' + brew.toFixed(2) + ')', 0); }
      const c = P(x + w / 2, y + h / 2, z + 6); g.save(); g.translate(c[0], c[1]); g.globalAlpha = 0.55;
      for (let i = 0; i < 3; i++) { const ph = (t * 0.8 + i / 3) % 1; g.fillStyle = '#e8ecf0'; g.beginPath(); g.arc(Math.sin(t * 2 + i * 2) * 4, -ph * 26, 3 + ph * 4, 0, 6.3); g.fill(); }
      g.globalAlpha = 1;
      for (let i = 0; i < 2; i++) { g.fillStyle = i < o.charges ? '#ffd35a' : '#3a3f46'; g.fillRect(-9 + i * 10, 8, 7, 4); }
      const pl = DD.player; if (pl && Math.hypot(pl.x - (x + w / 2), pl.y - (y + h / 2)) < 2.1 && !pl.dead) {
        g.font = '700 14px Oswald, "Arial Narrow", Impact, sans-serif'; g.textAlign = 'center'; g.strokeStyle = '#0b0e14'; g.lineWidth = 4;
        const msg = o.charges <= 0 ? 'Out of beans' : pl.hp >= pl.maxHp ? 'Fully caffeinated' : '[F] Brew  +3 HP'; g.strokeText(msg, 0, -52); g.fillStyle = '#ffe9b0'; g.fillText(msg, 0, -52);
      }
      g.restore();
    } else if (o.kind === 'toner' || o.kind === 'server' || o.kind === 'cooler' || o.kind === 'barrel' || o.kind === 'crate') {
      const rc = rng32(Math.floor(x * 131 + y * 71));
      if (o.kind === 'crate') {
        const tone = ['#b59a72', '#a58a64', '#c4a97c', '#8f7b5a'][Math.floor((o.v || 0) * 4) % 4];
        box(g, x, y, w, h, z, tone, { lw: 2.2 }); fillPoly(g, quadY(y + h, x + w * 0.42, x + w * 0.58, 0, z), '#d8c9a8', 0);
        box(g, x + w * 0.12, y + h * 0.1, w * 0.5, h * 0.6, z + 14, A.lite(tone, 0.08), { z0: z, lw: 1.8 });
        fillPoly(g, quadY(y + h, x + w * 0.1, x + w * 0.4, z * 0.3, z * 0.3 + 10), '#f2eee2', 1);
      } else { const nm = { toner: 'copier', server: 'server', cooler: 'cooler', barrel: 'barrel' }[o.kind]; PROPS[nm].draw(g, x, y, w, h, 'y', rc); }
      if (o.fx) { // readable "this is volatile" beacon floating above the prop
        const col = { toner: '#c9ccd2', shock: '#7fe8ff', puddle: '#8fc4d8', fire: '#ff8a3d' }[o.fx], c = P(x + w / 2, y + h / 2, z + 16 + Math.sin(tNow * 3 + x) * 2.5);
        g.save(); g.translate(c[0], c[1]); g.fillStyle = INK; g.beginPath(); g.moveTo(0, -8); g.lineTo(7, 0); g.lineTo(0, 8); g.lineTo(-7, 0); g.closePath(); g.fill();
        g.fillStyle = col; g.beginPath(); g.moveTo(0, -5.5); g.lineTo(4.5, 0); g.lineTo(0, 5.5); g.lineTo(-4.5, 0); g.closePath(); g.fill();
        g.globalCompositeOperation = 'lighter'; A.glow(g, 0, 0, 16, 16, col, 0.35); g.restore();
      }
      if (o.hp < o.maxHp && o.kind === 'crate') { g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(...P(x + w * 0.2, y + h, z - 4)); g.lineTo(...P(x + w * 0.45, y + h, z * 0.45)); g.lineTo(...P(x + w * 0.35, y + h, 6)); g.stroke(); }
    } else { // partition
      const col = pal.obsB;
      box(g, x, y, w, h, z, col, { lw: 2.4 });
      box(g, x - 0.04, y - 0.04, w + 0.08, h + 0.08, z, pal.trim, { z0: z - 4, lw: 2 });
      const front = w > h ? 'y' : 'x';
      for (let i = 0; i < 3; i++) { const u = 0.15 + i * 0.28; fillPoly(g, fq(front, x, y, w, h, u, u + 0.1, 24 + (i % 2) * 8, 34 + (i % 2) * 8), i % 2 ? '#e8d9a0' : '#f2eee2', 1); }
    }
    if (o.brk && o.kind === 'desk' && o.hp < o.maxHp) { // scorch/dent marks on battered desks
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1.6; const k = 1 - o.hp / o.maxHp, rc = rng32(Math.floor(x * 53 + y * 17));
      for (let i = 0; i < 1 + Math.ceil(k * 4); i++) { const u = rc(), v = rc(), a = rc() * TAU; g.beginPath(); g.moveTo(...P(x + u * w, y + v * h, 26)); g.lineTo(...P(x + u * w + Math.cos(a) * 0.5, y + v * h + Math.sin(a) * 0.4, 26)); g.stroke(); }
    }
    if (hitK > 0) g.restore();
  };
})();
