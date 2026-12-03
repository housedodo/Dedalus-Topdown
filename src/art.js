/* art.js — the "ink and cel" toolkit plus every character silhouette.
 * Look: thick ink outline, 3-tone cel shading (base / shade crescent / rim light), saturated accents on muted ground.
 * All characters are drawn facing RIGHT in local screen px (origin = feet); render.js mirrors them when needed.
 * To reskin a character, edit its function in SH. To add one, add a function and point a def's `shape:` at it.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const A = (DD.art = {});
  const TAU = Math.PI * 2, INK = '#0a0c10';
  A.INK = INK;

  // ── colour helpers (6-digit hex only) ────────────────────────────────────
  const memo = {};
  function rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  A.rgb = rgb;
  A.mix = (a, b, t) => {
    const k = a + b + t; if (memo[k]) return memo[k];
    const x = rgb(a), y = rgb(b), v = (i) => Math.round(x[i] + (y[i] - x[i]) * t);
    return (memo[k] = '#' + ((1 << 24) | (v(0) << 16) | (v(1) << 8) | v(2)).toString(16).slice(1));
  };
  A.dark = (c, t) => A.mix(c, '#0b0d1a', t);
  A.lite = (c, t) => A.mix(c, '#fff4dc', t);

  // ── glow sprites (drawn additively for light) ────────────────────────────
  const glowCache = {};
  A.glowSprite = function (col) {
    let s = glowCache[col]; if (s) return s;
    s = document.createElement('canvas'); s.width = s.height = 64;
    const g = s.getContext('2d'), c = rgb(col), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(' + c + ',1)'); r.addColorStop(0.3, 'rgba(' + c + ',0.5)'); r.addColorStop(1, 'rgba(' + c + ',0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return (glowCache[col] = s);
  };
  A.glow = function (g, x, y, rx, ry, col, a) { g.globalAlpha = a; g.drawImage(A.glowSprite(col), x - rx, y - ry, rx * 2, ry * 2); g.globalAlpha = 1; };

  // ── path builders: they only ADD subpaths; the drawing helpers call beginPath ──
  A.ell = (cx, cy, rx, ry, rot) => (g) => { rot = rot || 0; g.moveTo(cx + rx * Math.cos(rot), cy + rx * Math.sin(rot)); g.ellipse(cx, cy, rx, ry, rot, 0, TAU); };
  A.poly = (pts) => (g) => { g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };
  A.blob = (pts) => (g) => { // smooth closed shape using the points as control points
    const n = pts.length;
    g.moveTo((pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2);
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
    g.closePath();
  };
  A.seg = (x0, y0, r0, x1, y1, r1) => { // tapered limb
    const a = Math.atan2(y1 - y0, x1 - x0), q = Math.PI / 2, c = Math.cos, s = Math.sin;
    return (g) => {
      g.moveTo(x0 + c(a + q) * r0, y0 + s(a + q) * r0); g.lineTo(x1 + c(a + q) * r1, y1 + s(a + q) * r1);
      g.arc(x1, y1, r1, a + q, a - q, true); g.lineTo(x0 + c(a - q) * r0, y0 + s(a - q) * r0); g.arc(x0, y0, r0, a - q, a + q, true); g.closePath();
    };
  };
  A.ribbon = (ax, ay, tx, ty, w0, w1, phase, amp) => { // flowing cloth: tie, hair, scarf
    const dx = tx - ax, dy = ty - ay, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, off = Math.sin(phase) * amp;
    const cx = (ax + tx) / 2 + nx * off, cy = (ay + ty) / 2 + ny * off;
    return (g) => {
      g.moveTo(ax + nx * w0 / 2, ay + ny * w0 / 2); g.quadraticCurveTo(cx + nx * w0 * 0.45, cy + ny * w0 * 0.45, tx + nx * w1 / 2, ty + ny * w1 / 2);
      g.lineTo(tx - nx * w1 / 2, ty - ny * w1 / 2); g.quadraticCurveTo(cx - nx * w0 * 0.45, cy - ny * w0 * 0.45, ax - nx * w0 / 2, ay - ny * w0 / 2); g.closePath();
    };
  };

  // ── cel shading ──────────────────────────────────────────────────────────
  A.cel = function (g, path, base, o) {
    o = o || {};
    const sh = o.shade || A.dark(base, 0.45), li = o.light || A.lite(base, 0.5), lw = o.lw || 3;
    g.save(); g.beginPath(); path(g); g.clip();
    g.fillStyle = sh; g.fillRect(-700, -700, 1400, 1400);                                   // shade underlay
    g.save(); g.translate(-2.6, -3.4); g.beginPath(); path(g); g.fillStyle = base; g.fill(); g.restore(); // base shifted → shade crescent lower-right
    g.save(); g.translate(1.6, 2); g.beginPath(); path(g); g.lineWidth = 2.2; g.strokeStyle = li; g.stroke(); g.restore(); // rim light upper-left
    g.restore();
    g.beginPath(); path(g); g.lineJoin = 'round'; g.lineWidth = lw; g.strokeStyle = INK; g.stroke();
  };
  A.flat = function (g, path, col, lw) { g.beginPath(); path(g); g.fillStyle = col; g.fill(); g.lineWidth = lw || 2.5; g.lineJoin = 'round'; g.strokeStyle = INK; g.stroke(); };
  A.line = function (g, x0, y0, x1, y1, w, col) { g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  const inked = (g, x0, y0, x1, y1, w, col) => { A.line(g, x0, y0, x1, y1, w + 4, INK); A.line(g, x0, y0, x1, y1, w, col); };
  A.inked = inked;

  const SH = (A.shapes = {});
  const leg = (g, hx, hy, kx, ky, fx, fy, col, w, shoe) => {
    A.cel(g, A.seg(hx, hy, w, kx, ky, w * 0.85), col, { lw: 2.6 });
    A.cel(g, A.seg(kx, ky, w * 0.85, fx, fy, w * 0.7), col, { lw: 2.6 });
    A.cel(g, A.ell(fx + 2.5, fy, w * 1.1, w * 0.6), shoe, { lw: 2.4 });
  };
  const eye = (g, x, y, r, col, glow) => {
    g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, r * 1.2, r, 0, 0, TAU); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(x + r * 0.35, y, r * 0.6, 0, TAU); g.fill();
    if (glow) { g.save(); g.globalCompositeOperation = 'lighter'; A.glow(g, x, y, r * 4, r * 4, col, 0.7); g.restore(); }
  };

  // ───────────────────────── PLAYER: Employee #0 ─────────────────────────
  SH.player = (g, P, H) => {
    const c = H.c, t = H.t, ph = H.walk, mv = H.moving, dash = H.dash;
    const lean = dash ? 10 : (mv ? 3.5 : 0) - (H.charging ? 3 : 0);
    const bob = mv ? -Math.abs(Math.sin(ph)) * 2.5 : Math.sin(t * 2.4) * 0.8;
    const skin = c('#e8b896'), shirt = c('#efe8d6'), pants = c('#2d3242'), shoe = c('#15171e'), red = c('#d1342f');
    if (dash) { // wax wings
      for (let side = 0; side < 2; side++) for (let i = 0; i < 4; i++) {
        const a = Math.PI + 0.62 - i * 0.3 + side * 0.22, L = 20 + i * 5, ox = lean - 1, oy = -45 + bob + side * 3;
        A.cel(g, A.seg(ox, oy, 3.6, ox + Math.cos(a) * L, oy + Math.sin(a) * L, 1.4), c(side ? '#f6c85a' : '#c8942c'), { lw: 2.4 });
      }
    }
    const s = mv ? Math.sin(ph) * 8 : 0, l1 = mv ? Math.max(0, Math.cos(ph)) * 4 : 0, l2 = mv ? Math.max(0, -Math.cos(ph)) * 4 : 0, hip = -26 + bob, dl = dash ? 9 : 0;
    leg(g, -3, hip, -5 - s * 0.4 - dl * 0.4, -14, -8 - s - dl, -2 - l2, pants, 3.6, shoe);
    leg(g, 3, hip, 5 + s * 0.4, -14, 8 + s * 0.6, -2 - l1, pants, 3.8, shoe);
    // back arm
    const bax = lean - 7, bay = -44 + bob;
    A.cel(g, A.seg(bax, bay, 3.6, bax - 4 - s * 0.4, bay + 9, 3), shirt, { lw: 2.4 });
    A.cel(g, A.seg(bax - 4 - s * 0.4, bay + 9, 3, bax - 5 - s * 0.7, bay + 17, 2.6), skin, { lw: 2.2 });
    // torso
    A.cel(g, A.blob([[lean - 9, -45 + bob], [lean + 1, -50 + bob], [lean + 10, -45 + bob], [lean + 9, -34], [lean + 5, -24], [-5, -24], [lean - 10, -34]]), shirt);
    g.strokeStyle = red; g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(lean + 5, -47 + bob); g.lineTo(lean + 3, -26); g.moveTo(lean - 4, -47 + bob); g.lineTo(lean - 4, -26); g.stroke();
    A.line(g, -5, -25, lean + 6, -25, 3, '#3b2a1c'); A.flat(g, A.poly([[lean + 1, -27], [lean + 4, -27], [lean + 4, -23], [lean + 1, -23]]), '#e5a823', 1.6);
    // tie (physics ribbon)
    const ax = lean + 3.5, ay = -46 + bob;
    A.cel(g, A.ribbon(ax, ay, ax + H.tx, ay + H.ty, 5.5, 3, t * 9, 3), red, { lw: 2.4 });
    A.flat(g, A.ell(ax, ay + 1, 2.8, 2.4), red, 2);
    // head
    const hx = lean + 2.5, hy = -57 + bob;
    A.cel(g, A.ell(hx, hy, 8, 8.6), skin);
    A.flat(g, A.ell(hx - 1.5, hy + 1.5, 2.2, 3), skin, 1.8);
    A.cel(g, A.poly([[hx - 9, hy + 3], [hx - 11, hy - 4], [hx - 8, hy - 11], [hx - 2, hy - 15], [hx + 5, hy - 12], [hx + 10, hy - 7], [hx + 8, hy - 3], [hx + 3, hy - 6], [hx - 3, hy - 3], [hx - 6, hy + 3]]), c('#241a22'), { lw: 2.6 });
    A.cel(g, A.poly([[hx - 8, hy - 8], [hx - 14, hy - 12 + H.hy * 0.3], [hx - 9, hy - 3]]), c('#241a22'), { lw: 2.2 });
    g.strokeStyle = c('#d23a2c'); g.lineWidth = 2; g.beginPath(); g.moveTo(hx - 4, hy - 10); g.quadraticCurveTo(hx + 1, hy - 13, hx + 6, hy - 9); g.stroke();
    eye(g, hx + 4.6, hy - 0.5, 1.9, '#e0392b', true);
    A.line(g, hx + 2, hy - 3.8, hx + 7.4, hy - 2.4, 1.8, INK);
    A.line(g, hx + 4, hy + 4.2, hx + 7, hy + 3.4, 1.2, INK);
    // front arm + letter opener
    const sh0x = lean + 6, sh0y = -44 + bob, a = Math.atan2(H.ly, H.lx) + H.swing, ca = Math.cos(a), sa = Math.sin(a);
    const elx = sh0x + ca * 7, ely = sh0y + sa * 7 + 3, hdx = sh0x + ca * 13, hdy = sh0y + sa * 13 + 1;
    A.cel(g, A.seg(sh0x, sh0y, 3.8, elx, ely, 3.2), shirt, { lw: 2.4 });
    A.cel(g, A.seg(elx, ely, 3.2, hdx, hdy, 2.8), skin, { lw: 2.2 });
    const L = H.blade, tx = hdx + ca * L, ty = hdy + sa * L, px = -sa, py = ca;
    g.save(); g.globalCompositeOperation = 'lighter'; A.glow(g, (hdx + tx) / 2, (hdy + ty) / 2, 24 + (H.attacking ? 14 : 0), 24 + (H.attacking ? 14 : 0), H.attacking ? '#ffb23e' : '#ffd37a', H.attacking ? 0.7 : 0.35); g.restore();
    A.cel(g, A.poly([[hdx + px * 2.4, hdy + py * 2.4], [hdx + ca * L * 0.8 + px * 2.8, hdy + sa * L * 0.8 + py * 2.8], [tx, ty], [hdx + ca * L * 0.8 - px * 2.8, hdy + sa * L * 0.8 - py * 2.8], [hdx - px * 2.4, hdy - py * 2.4]]), c('#eef4f8'), { lw: 2.2, light: '#ffffff' });
    A.flat(g, A.poly([[hdx + ca * 1 + px * 5, hdy + sa * 1 + py * 5], [hdx + ca * 3 + px * 5, hdy + sa * 3 + py * 5], [hdx + ca * 3 - px * 5, hdy + sa * 3 - py * 5], [hdx + ca * 1 - px * 5, hdy + sa * 1 - py * 5]]), c('#e5a823'), 1.8);
  };

  // ───────────────────────── INTERN: Spartoi in a hoplite helmet ─────────────────────────
  SH.intern = (g, e, H) => {
    const c = H.c, t = H.t, st = e.state, run = st === 'chase' || st === 'lunge', ph = t * (run ? 14 : 3.5);
    const lean = st === 'lunge' ? 9 : st === 'windup' ? -6 : run ? 4 : 0, bob = run ? -Math.abs(Math.sin(ph)) * 2.2 : 0;
    const skin = c('#7db9aa'), shirt = c('#dcd8c8'), pants = c('#3a3646'), s = run ? Math.sin(ph) * 6 : 0;
    leg(g, -2, -17 + bob, -4 - s * 0.4, -9, -6 - s, -1, pants, 3.2, c('#1b1a22'));
    leg(g, 3, -17 + bob, 5 + s * 0.4, -9, 7 + s * 0.6, -1, pants, 3.4, c('#1b1a22'));
    A.cel(g, A.blob([[lean - 8, -33 + bob], [lean + 1, -37 + bob], [lean + 9, -33 + bob], [lean + 8, -22], [lean + 4, -15], [-4, -15], [lean - 9, -23]]), shirt);
    A.cel(g, A.ribbon(lean + 2, -34 + bob, lean + 2 - 2, -20 + bob, 4.4, 3, t * 7, 1.5), c('#c4364a'), { lw: 2 });
    const bx = lean - 5 + Math.sin(t * 6) * 1.5; A.line(g, lean - 1, -35 + bob, bx, -23 + bob, 1.4, '#e9e2d0'); A.flat(g, A.poly([[bx - 3, -24 + bob], [bx + 3, -24 + bob], [bx + 3, -17 + bob], [bx - 3, -17 + bob]]), '#f4f0e2', 1.6);
    // spear along the aim vector
    const dx = H.lx, dy = H.ly, pull = st === 'windup' ? -(H.prog * 9) : st === 'lunge' ? 6 : 0;
    const hdx = lean + 8 + dx * pull, hdy = -26 + bob + dy * pull, tx = hdx + dx * 30, ty = hdy + dy * 30, bx0 = hdx - dx * 14, by0 = hdy - dy * 14;
    A.cel(g, A.seg(lean - 3, -30 + bob, 3, hdx - dx * 2, hdy - dy * 2, 2.8), shirt, { lw: 2.2 });
    A.cel(g, A.seg(bx0, by0, 1.7, tx, ty, 1.7), c('#7a5632'), { lw: 2.2 });
    const px = -dy, py = dx, tipc = st === 'windup' ? '#ff9ad8' : '#ff4fb0';
    g.save(); g.globalCompositeOperation = 'lighter'; A.glow(g, tx + dx * 6, ty + dy * 6, 16 + H.prog * 14, 16 + H.prog * 14, '#ff4fb0', 0.45 + H.prog * 0.5); g.restore();
    A.cel(g, A.poly([[tx, ty], [tx + dx * 4 + px * 4, ty + dy * 4 + py * 4], [tx + dx * 13, ty + dy * 13], [tx + dx * 4 - px * 4, ty + dy * 4 - py * 4]]), c(tipc), { lw: 2, light: '#ffe4f4' });
    A.cel(g, A.seg(lean + 2, -29 + bob, 3.2, hdx + dx * 2, hdy + dy * 2 + 1, 2.8), skin, { lw: 2.2 });
    // head: bronze helmet with a red crest
    const hx = lean + 3, hy = -42 + bob;
    A.cel(g, A.ell(hx, hy, 8.2, 8.6), skin);
    A.cel(g, A.poly([[hx - 9, hy - 8], [hx - 7, hy - 20], [hx, hy - 24], [hx + 7, hy - 20], [hx + 10, hy - 11], [hx + 4, hy - 14], [hx - 3, hy - 15]]), c('#b3262e'), { lw: 2.4 });
    A.cel(g, A.blob([[hx - 9.5, hy + 2], [hx - 10, hy - 8], [hx - 4, hy - 13], [hx + 5, hy - 13], [hx + 10, hy - 7], [hx + 9.5, hy + 2], [hx + 7, hy - 2], [hx - 7, hy - 2]]), c('#c98f3e'), { lw: 2.6 });
    A.flat(g, A.poly([[hx + 5, hy - 5], [hx + 7, hy - 5], [hx + 7.4, hy + 4], [hx + 5, hy + 3]]), c('#a8742c'), 1.8);
    eye(g, hx + 3.2, hy, 1.7, st === 'windup' ? '#ff3b3b' : '#1a1a22', st === 'windup');
    A.line(g, hx + 1, hy - 2.4, hx + 6, hy - 1.6, 1.6, INK);
  };

  // ───────────────────────── HARPY: paper-winged printer pest ─────────────────────────
  function feather(g, x, y, a, len, wid, col) {
    A.cel(g, A.seg(x, y, wid, x + Math.cos(a) * len, y + Math.sin(a) * len, wid * 0.35), col, { lw: 2.2 });
    g.strokeStyle = 'rgba(40,40,60,0.35)'; g.lineWidth = 1;
    for (let k = 0.3; k < 0.8; k += 0.22) { g.beginPath(); g.moveTo(x + Math.cos(a) * len * k - Math.sin(a) * wid * 0.4, y + Math.sin(a) * len * k + Math.cos(a) * wid * 0.4); g.lineTo(x + Math.cos(a) * len * k + Math.sin(a) * wid * 0.4, y + Math.sin(a) * len * k - Math.cos(a) * wid * 0.4); g.stroke(); }
  }
  SH.harpy = (g, e, H) => {
    const c = H.c, t = H.t, wind = e.state === 'windup', flap = wind ? 0.7 : Math.sin(t * 14) * 0.55;
    g.translate(0, -40 + Math.sin(t * 3) * 2.5);
    const paper = c('#ece6d3');
    for (let i = 0; i < 4; i++) feather(g, -3, -6, Math.PI + 0.9 - i * 0.34 - flap * 0.5, 30 - i * 3.5, 5.5, c('#cfc8b3')); // far wing
    for (let i = 0; i < 4; i++) feather(g, 3, -6, -0.9 + i * 0.34 + flap * 0.5, 30 - i * 3.5, 5.5, paper);                 // near wing
    // legs / talons
    A.line(g, -3, 10, -5, 19, 2.4, INK); A.line(g, 3, 10, 5, 19, 2.4, INK);
    A.line(g, -3, 10, -5, 19, 1.2, '#e49b2a'); A.line(g, 3, 10, 5, 19, 1.2, '#e49b2a');
    A.cel(g, A.blob([[0, -17], [9, -9], [8, 6], [0, 13], [-8, 6], [-9, -9]]), paper);
    A.flat(g, A.ell(2, -3, 3.6, 3.6), c('#c4364a'), 1.8); // APPROVED stamp
    A.line(g, 0.4, -3, 3.6, -3, 1, '#f4efe0');
    const hx = H.lx * 1.5, hy = -24;
    A.cel(g, A.ell(hx, hy, 7.2, 7.2), c('#f4efe0'));
    A.cel(g, A.poly([[hx - 7, hy - 3], [hx - 9, hy - 11], [hx - 3, hy - 7], [hx - 1, hy - 13], [hx + 3, hy - 7], [hx + 8, hy - 9], [hx + 6, hy - 2]]), c('#1d1a24'), { lw: 2.2 });
    A.cel(g, A.poly([[hx + H.lx * 5 + 0, hy + H.ly * 3 - 3], [hx + H.lx * 14, hy + H.ly * 5 + 1], [hx + H.lx * 5, hy + H.ly * 3 + 3.5]]), c('#e49b2a'), { lw: 2 });
    eye(g, hx + 2.2, hy - 1, 1.8, wind ? '#ff3b3b' : '#7a1f2a', wind);
  };

  // ───────────────────────── TALOS: bronze facilities automaton ─────────────────────────
  SH.talos = (g, e, H) => {
    const c = H.c, t = H.t, wind = e.state === 'windup', rec = e.state === 'recover', up = wind ? H.prog : 0;
    const bob = Math.sin(t * 4) * 1.2, bronze = c('#b0762e'), dk = c('#6d4a1e'), gold = c('#d9a24d');
    const walkp = e.state === 'chase' ? Math.sin(t * 6) * 4 : 0;
    leg(g, -9, -24, -11, -12, -12 - walkp, -2, dk, 7, c('#4a3216'));
    leg(g, 9, -24, 11, -12, 12 + walkp, -2, dk, 7.4, c('#4a3216'));
    // back arm
    const ah = up * 34, fy = rec ? -14 : -30 - ah;
    A.cel(g, A.seg(-22, -62 + bob, 8, -29, -44 - ah * 0.6, 7), bronze, { lw: 3 });
    A.cel(g, A.ell(-31, fy + 2 + bob * 0.5, 11, 11), gold, { lw: 3 });
    // torso
    A.cel(g, A.blob([[-26, -60 + bob], [0, -68 + bob], [26, -60 + bob], [24, -36], [14, -22], [-14, -22], [-24, -36]]), bronze, { lw: 3.4 });
    A.cel(g, A.blob([[-14, -56 + bob], [14, -56 + bob], [12, -42], [-12, -42]]), gold, { lw: 2.6 });
    const core = wind ? '#ff7a3a' : '#58e6d0'; g.save(); g.globalCompositeOperation = 'lighter'; A.glow(g, 0, -48 + bob, 20, 20, core, 0.5 + 0.2 * Math.sin(t * 5)); g.restore();
    A.flat(g, A.ell(0, -48 + bob, 5, 5), core, 2);
    g.fillStyle = INK; for (const rx of [-18, -10, 10, 18]) { g.beginPath(); g.arc(rx, -58 + bob, 1.6, 0, TAU); g.fill(); }
    // head
    A.cel(g, A.blob([[-9, -68 + bob], [9, -68 + bob], [10, -82 + bob], [0, -86 + bob], [-10, -82 + bob]]), dk, { lw: 3 });
    g.fillStyle = wind ? '#ff5a2a' : '#4ad8c8'; g.fillRect(-7 + H.lx * 2, -78 + bob, 14, 3.4);
    g.save(); g.globalCompositeOperation = 'lighter'; A.glow(g, H.lx * 2, -76 + bob, 14, 8, wind ? '#ff5a2a' : '#4ad8c8', 0.55); g.restore();
    // pauldrons
    A.cel(g, A.ell(-27, -60 + bob, 10, 9), gold, { lw: 3 }); A.cel(g, A.ell(27, -60 + bob, 10, 9), gold, { lw: 3 });
    // front arm
    A.cel(g, A.seg(22, -62 + bob, 8, 30, -44 - ah * 0.6, 7), bronze, { lw: 3 });
    A.cel(g, A.ell(32, fy + 2 + bob * 0.5, 12, 12), gold, { lw: 3 });
    A.line(g, 28, fy + 2, 36, fy + 2, 1.6, INK); A.line(g, 28, fy + 6, 36, fy + 6, 1.6, INK);
    const sp = (t * 1.3) % 1; g.fillStyle = 'rgba(220,230,235,' + (0.5 - sp * 0.5).toFixed(2) + ')'; g.beginPath(); g.arc(-27, -72 - sp * 22, 3 + sp * 5, 0, TAU); g.fill();
  };

  // ───────────────────────── SIREN: HR compliance officer ─────────────────────────
  SH.siren = (g, e, H) => {
    const c = H.c, t = H.t, cast = e.state === 'cast', fl = -7 + Math.sin(t * 2.6) * 2.5, ar = cast ? H.prog : 0;
    const dress = c('#8a63c9'), skin = c('#e6c2b0');
    // hair streams back
    A.cel(g, A.ribbon(-2, -64 + fl, -2 + H.hx, -64 + fl + H.hy + 4, 9, 4, t * 4, 4), c('#2a1f45'), { lw: 2.4 });
    // dress (floating, scalloped hem)
    const hem = []; for (let i = 0; i <= 6; i++) hem.push([-16 + i * 5.33, -2 + fl + (i % 2 ? 4 : -1) + Math.sin(t * 3 + i) * 1.4]);
    A.cel(g, A.blob([[-8, -52 + fl], [8, -52 + fl], [6, -36 + fl], [10, -22 + fl]].concat(hem.slice().reverse(), [[-10, -22 + fl], [-6, -36 + fl]])), dress, { lw: 3 });
    A.cel(g, A.blob([[-7, -44 + fl], [7, -44 + fl], [6, -39 + fl], [-6, -39 + fl]]), c('#d9c6ff'), { lw: 2 });
    // arms raised when casting
    const ax = 13 + ar * 3, ay = -40 + fl - ar * 18;
    A.cel(g, A.seg(-6, -50 + fl, 3.2, -14 - ar * 3, -40 + fl - ar * 18, 2.6), skin, { lw: 2.2 });
    A.cel(g, A.seg(6, -50 + fl, 3.2, ax, ay, 2.6), skin, { lw: 2.2 });
    if (cast) { g.save(); g.globalCompositeOperation = 'lighter'; A.glow(g, ax, ay, 18, 18, '#c9a2ff', 0.9); A.glow(g, -14 - ar * 3, ay, 18, 18, '#c9a2ff', 0.9); g.restore(); }
    // head
    const hx = H.lx * 1.2, hy = -60 + fl;
    A.cel(g, A.ell(hx, hy, 7, 7.8), skin);
    A.cel(g, A.poly([[hx - 8, hy + 1], [hx - 9, hy - 7], [hx - 3, hy - 11], [hx + 5, hy - 10], [hx + 8, hy - 4], [hx + 3, hy - 5], [hx - 3, hy - 2]]), c('#2a1f45'), { lw: 2.4 });
    g.strokeStyle = '#e9e2d0'; g.lineWidth = 2.2; g.beginPath(); g.arc(hx - 0.5, hy - 1, 8.8, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
    A.line(g, hx + 7, hy - 1, hx + 11, hy + 4, 1.6, '#e9e2d0');
    eye(g, hx + 3, hy - 0.5, 1.7, '#c9a2ff', true);
    if (cast) { A.flat(g, A.ell(hx + 4.4, hy + 3.8, 1.4, 1.9), '#5a2a3a', 1.2); } else A.line(g, hx + 2.6, hy + 3.6, hx + 5.4, hy + 3.2, 1.2, INK);
  };

  // ───────────────────────── VP OF HUNTING: bull-headed executive ─────────────────────────
  SH.vp = (g, e, H) => {
    const c = H.c, t = H.t, st = e.state, charge = st === 'cwind' || st === 'charge', stun = st === 'stun', swing = st === 'swing';
    const lean = st === 'charge' ? 16 : st === 'cwind' ? -5 : 0, bob = Math.sin(t * 5) * 1.4, tilt = stun ? Math.sin(t * 8) * 4 : 0;
    const suit = c('#2c2a38'), suitL = c('#3d3a4e'), hide = c(e.enraged ? '#a05a46' : '#8a5a45');
    leg(g, -10, -30, -12, -15, -13, -2, suit, 8.5, c('#16141a'));
    leg(g, 10, -30, 12, -15, 14, -2, suit, 9, c('#16141a'));
    const up = swing ? Math.sin(Math.min(1, H.prog) * 1.6) * 26 : 0;
    A.cel(g, A.seg(-30 + lean * 0.4, -78 + bob, 9, -36 + lean * 0.3, -50, 8), suit, { lw: 3.4 });
    A.cel(g, A.ell(-37 + lean * 0.3, -44, 10.5, 10.5), hide, { lw: 3.2 });
    A.cel(g, A.blob([[-30 + lean, -80 + bob], [0 + lean, -88 + bob], [31 + lean, -80 + bob], [24, -38], [14, -26], [-14, -26], [-25, -38]]), suit, { lw: 3.6 });
    g.strokeStyle = 'rgba(180,180,210,0.22)'; g.lineWidth = 1.4; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 7 + lean * 0.8, -78 + bob); g.lineTo(i * 5, -32); g.stroke(); }
    A.cel(g, A.poly([[lean - 9, -86 + bob], [lean + 9, -86 + bob], [lean + 1, -52]]), c('#f2e6c9'), { lw: 2.4 });
    A.cel(g, A.poly([[lean - 4, -80 + bob], [lean + 4, -80 + bob], [lean + 6, -58], [lean, -46], [lean - 6, -58]]), c('#c4364a'), { lw: 2.4 }); // tie
    A.cel(g, A.poly([[lean - 28, -80 + bob], [lean - 9, -86 + bob], [lean - 2, -62], [lean - 16, -52]]), suitL, { lw: 2.4 });
    A.cel(g, A.poly([[lean + 28, -80 + bob], [lean + 9, -86 + bob], [lean + 2, -62], [lean + 16, -52]]), suitL, { lw: 2.4 });
    A.cel(g, A.seg(30 + lean * 0.4, -78 + bob, 9.5, 36 + lean * 0.3 + up * 0.3, -50 - up, 8.5), suit, { lw: 3.4 });
    A.cel(g, A.ell(38 + lean * 0.3 + up * 0.3, -44 - up, 11.5, 11.5), hide, { lw: 3.2 });
    // bull head
    const hx = lean + 4 + (charge ? 6 : 0) + tilt, hy = -98 + bob + (charge ? 8 : 0);
    A.cel(g, A.blob([[hx - 13, hy - 4], [hx - 8, hy - 14], [hx + 6, hy - 14], [hx + 14, hy - 4], [hx + 14, hy + 8], [hx + 6, hy + 14], [hx - 6, hy + 14], [hx - 13, hy + 8]]), hide, { lw: 3.2 });
    A.cel(g, A.ell(hx + 7, hy + 6, 8, 6), c('#b87d62'), { lw: 2.6 });
    A.flat(g, A.ell(hx + 12, hy + 8, 2.4, 3.4), '#e5a823', 1.6); // nose ring
    g.strokeStyle = '#e5a823'; g.lineWidth = 2; g.beginPath(); g.arc(hx + 13, hy + 11, 3, 0, Math.PI); g.stroke();
    for (const sd of [-1, 1]) { // horns
      const bx = hx + sd * 11, by = hy - 8;
      A.cel(g, (gg) => { gg.moveTo(bx - sd * 3, by + 3); gg.quadraticCurveTo(bx + sd * 22, by - 2, bx + sd * 20, by - 24); gg.quadraticCurveTo(bx + sd * 11, by - 8, bx + sd * 4, by - 8); gg.closePath(); }, c('#efe6cc'), { lw: 3 });
    }
    A.cel(g, A.poly([[hx - 14, hy - 2], [hx - 22, hy - 6], [hx - 15, hy + 3]]), hide, { lw: 2 });
    const eyec = charge || e.enraged ? '#ff4a3d' : '#ffd35a';
    eye(g, hx + 1, hy - 2, 2.2, eyec, true); eye(g, hx + 9, hy - 2, 2.2, eyec, true);
    A.line(g, hx - 2, hy - 6, hx + 4, hy - 4, 2, INK); A.line(g, hx + 6, hy - 4, hx + 12, hy - 6.5, 2, INK);
    if (e.enraged) { g.save(); g.globalCompositeOperation = 'lighter'; A.glow(g, 0, -60, 70, 70, '#ff3a2a', 0.22 + 0.08 * Math.sin(t * 8)); g.restore(); }
    if (stun) { g.fillStyle = '#ffd35a'; for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; g.beginPath(); g.arc(hx + Math.cos(a) * 20, hy - 24 + Math.sin(a) * 5, 3.2, 0, TAU); g.fill(); } }
  };
})();
