/* render.js — everything that touches the canvas. Reads game state, never changes it.
 * Reskinning = edit palettes in data.js and the SHAPES table below (one function per enemy silhouette).
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const iso = DD.iso;
  const R = (DD.render = {});
  const TAU = Math.PI * 2;
  const sx = iso.sx, sy = iso.sy;
  const EX = 45.25; // world radius -> screen horizontal radius (sqrt(2) * 32)
  const OUT = '#0b0e11';

  let cv, ctx, dpr = 1, vw = 1, vh = 1, ground = null, vig = null;

  R.init = function (canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    R.resize();
    window.addEventListener('resize', R.resize);
  };
  R.resize = function () {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    vw = cv.clientWidth || window.innerWidth; vh = cv.clientHeight || window.innerHeight;
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    iso.vw = vw; iso.vh = vh;
    iso.zoom = DD.clamp(Math.min(vw / 1300, vh / 720), 0.55, 1.4);
    vig = null;
  };

  // ── helpers ──────────────────────────────────────────────────────────────
  function poly(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); }
  const P3 = (x, y, z) => [sx(x, y), sy(x, y) - (z || 0)];
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function groundCircle(g, x, y, r) { g.beginPath(); g.ellipse(sx(x, y), sy(x, y), r * EX, r * EX * 0.5, 0, 0, TAU); }
  function fdir(a) { const fx = Math.cos(a) - Math.sin(a), fy = (Math.cos(a) + Math.sin(a)) * 0.5, l = Math.hypot(fx, fy) || 1; return [fx / l, fy / l]; }
  function sector(x, y, ang, range, arc, a0, a1, inner) {
    const pts = [], n = 14;
    for (let i = 0; i <= n; i++) { const a = ang - arc / 2 + arc * (a0 + (a1 - a0) * (i / n)); pts.push(P3(x + Math.cos(a) * range, y + Math.sin(a) * range)); }
    for (let i = n; i >= 0; i--) { const a = ang - arc / 2 + arc * (a0 + (a1 - a0) * (i / n)); pts.push(P3(x + Math.cos(a) * inner, y + Math.sin(a) * inner)); }
    return pts;
  }
  function rectPts(x, y, ang, len, w) {
    const c = Math.cos(ang), s = Math.sin(ang), px = -s * w / 2, py = c * w / 2;
    return [P3(x + px, y + py), P3(x + px + c * len, y + py + s * len), P3(x - px + c * len, y - py + s * len), P3(x - px, y - py)];
  }

  // ── ground cache (floor, walls, rug) ─────────────────────────────────────
  R.buildGround = function () {
    const W = DD.world, pal = W.palette, w = W.w, h = W.h, WALLH = 74;
    const minX = -h * 32 - 6, maxX = w * 32 + 6, minY = -WALLH - 6, maxY = (w + h) * 16 + 26;
    const c = document.createElement('canvas');
    c.width = Math.ceil(maxX - minX); c.height = Math.ceil(maxY - minY);
    const g = c.getContext('2d');
    g.translate(-minX, -minY);
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
      g.fillStyle = (i + j) & 1 ? pal.floorA : pal.floorB;
      poly(g, [P3(i, j), P3(i + 1, j), P3(i + 1, j + 1), P3(i, j + 1)]); g.fill();
    }
    g.strokeStyle = pal.seam; g.lineWidth = 1;
    for (let i = 0; i <= w; i++) { g.beginPath(); g.moveTo(...P3(i, 0)); g.lineTo(...P3(i, h)); g.stroke(); }
    for (let j = 0; j <= h; j++) { g.beginPath(); g.moveTo(...P3(0, j)); g.lineTo(...P3(w, j)); g.stroke(); }
    // rug in the middle + guide line near the walls
    const rw = Math.min(10, w - 8), rh = Math.min(10, h - 8), rx = (w - rw) / 2, ry = (h - rh) / 2;
    g.globalAlpha = 0.55; g.fillStyle = pal.rug; poly(g, [P3(rx, ry), P3(rx + rw, ry), P3(rx + rw, ry + rh), P3(rx, ry + rh)]); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = pal.rugLine; g.globalAlpha = 0.5; g.lineWidth = 2;
    poly(g, [P3(rx, ry), P3(rx + rw, ry), P3(rx + rw, ry + rh), P3(rx, ry + rh)]); g.stroke();
    g.globalAlpha = 0.25; poly(g, [P3(0.7, 0.7), P3(w - 0.7, 0.7), P3(w - 0.7, h - 0.7), P3(0.7, h - 0.7)]); g.stroke(); g.globalAlpha = 1;
    // back walls (north-east edge y=0, north-west edge x=0) with windows
    g.fillStyle = pal.wall; poly(g, [P3(0, 0), P3(w, 0), P3(w, 0, WALLH), P3(0, 0, WALLH)]); g.fill();
    g.fillStyle = pal.wallB; poly(g, [P3(0, 0), P3(0, h), P3(0, h, WALLH), P3(0, 0, WALLH)]); g.fill();
    g.fillStyle = pal.window; g.globalAlpha = 0.5;
    for (let k = 1; k < w - 2; k += 4) poly(g, [P3(k, 0, 26), P3(k + 2.4, 0, 26), P3(k + 2.4, 0, 58), P3(k, 0, 58)]), g.fill();
    for (let k = 1; k < h - 2; k += 4) poly(g, [P3(0, k, 26), P3(0, k + 2.4, 26), P3(0, k + 2.4, 58), P3(0, k, 58)]), g.fill();
    g.globalAlpha = 1; g.strokeStyle = pal.rugLine; g.lineWidth = 2; g.globalAlpha = 0.6;
    g.beginPath(); g.moveTo(...P3(0, h, WALLH)); g.lineTo(...P3(0, 0, WALLH)); g.lineTo(...P3(w, 0, WALLH)); g.stroke(); g.globalAlpha = 1;
    // front lips (floor slab thickness)
    g.fillStyle = pal.lip;
    poly(g, [P3(w, 0), P3(w, h), P3(w, h, -16), P3(w, 0, -16)]); g.fill();
    poly(g, [P3(0, h), P3(w, h), P3(w, h, -16), P3(0, h, -16)]); g.fill();
    ground = { c, ox: minX, oy: minY };
  };

  // ── drawing blocks ────────────────────────────────────────────────────────
  function drawObstacle(o) {
    const pal = DD.world.palette, z = o.z, x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
    ctx.lineWidth = 2; ctx.strokeStyle = OUT; ctx.lineJoin = 'round';
    ctx.fillStyle = pal.obsA; poly(ctx, [P3(x1, y0, z), P3(x1, y1, z), P3(x1, y1, 0), P3(x1, y0, 0)]); ctx.fill(); ctx.stroke();
    ctx.fillStyle = pal.obsB; poly(ctx, [P3(x0, y1, z), P3(x1, y1, z), P3(x1, y1, 0), P3(x0, y1, 0)]); ctx.fill(); ctx.stroke();
    ctx.fillStyle = pal.obsTop; poly(ctx, [P3(x0, y0, z), P3(x1, y0, z), P3(x1, y1, z), P3(x0, y1, z)]); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = pal.trim; ctx.globalAlpha = 0.7; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(...P3(x0, y1, z * 0.28)); ctx.lineTo(...P3(x1, y1, z * 0.28)); ctx.lineTo(...P3(x1, y0, z * 0.28)); ctx.stroke(); ctx.globalAlpha = 1;
    if (o.kind === 'desk') { // monitor + paper stack
      const mx = o.x + o.w * 0.5, my = o.y + o.h * 0.5;
      ctx.fillStyle = '#10171c'; poly(ctx, [P3(mx - 0.3, my, z + 14), P3(mx + 0.3, my, z + 14), P3(mx + 0.3, my, z), P3(mx - 0.3, my, z)]); ctx.fill();
      ctx.fillStyle = '#7fd0ff'; ctx.globalAlpha = 0.6; poly(ctx, [P3(mx - 0.22, my + 0.02, z + 12), P3(mx + 0.22, my + 0.02, z + 12), P3(mx + 0.22, my + 0.02, z + 3), P3(mx - 0.22, my + 0.02, z + 3)]); ctx.fill(); ctx.globalAlpha = 1;
    }
  }

  function shadow(r, a) { ctx.fillStyle = 'rgba(0,0,0,' + (a || 0.38) + ')'; ctx.beginPath(); ctx.ellipse(0, 0, r * EX * 0.9, r * EX * 0.45, 0, 0, TAU); ctx.fill(); }

  // ── ENEMY SHAPES (screen-space, origin = feet) — the swap-out point for art ──
  const SH = (R.shapes = {});
  SH.intern = (g, e, H) => {
    const [fx, fy] = H.fd, bob = Math.sin(e.clock * 14) * 1.5, wob = e.state === 'windup' ? Math.sin(e.t * 50) * 2 : 0;
    g.lineWidth = 2; g.strokeStyle = OUT;
    g.fillStyle = H.c('#2a1c22'); g.fillRect(-7 + wob, -9, 5, 9 + bob * 0.4); g.fillRect(2 + wob, -9, 5, 9 - bob * 0.4);
    g.fillStyle = H.c(e.def.color); rr(g, -10 + fx * 2 + wob, -28 + bob * 0.4, 20, 22, 7); g.fill(); g.stroke();
    g.fillStyle = H.c('#f2e6c9'); g.beginPath(); g.moveTo(-3 + fx * 2 + wob, -27); g.lineTo(3 + fx * 2 + wob, -27); g.lineTo(0 + fx * 2 + wob, -17); g.closePath(); g.fill();
    g.fillStyle = H.c('#e7b9a0'); g.beginPath(); g.arc(fx * 3 + wob, -34 + bob * 0.5, 7.5, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = '#1a0f12'; g.fillRect(fx * 3 + wob - 5, -37 + bob * 0.5 + fy * 1.5, 10, 3); // angry brow band
    g.fillStyle = H.c('#fff'); g.fillRect(fx * 3 + wob - 3 + fx * 2, -35 + bob * 0.5 + fy * 1.5, 2, 2); g.fillRect(fx * 3 + wob + 1 + fx * 2, -35 + bob * 0.5 + fy * 1.5, 2, 2);
  };

  SH.harpy = (g, e, H) => {
    const [fx, fy] = H.fd, fl = Math.sin(e.clock * 16) * 11;
    g.translate(0, -34 + Math.sin(e.clock * 3) * 2);
    g.lineWidth = 2; g.strokeStyle = OUT; g.fillStyle = H.c(e.def.color);
    g.beginPath(); g.moveTo(-4, -4); g.lineTo(-30, -14 + fl); g.lineTo(-22, 2 + fl * 0.4); g.lineTo(-6, 9); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(4, -4); g.lineTo(30, -14 + fl); g.lineTo(22, 2 + fl * 0.4); g.lineTo(6, 9); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = H.c('#f4efe0'); g.beginPath(); g.moveTo(0, -15); g.lineTo(9, 0); g.lineTo(0, 14); g.lineTo(-9, 0); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = e.state === 'windup' ? '#ff4a3d' : '#7a1f2a'; g.beginPath(); g.arc(fx * 3, -3 + fy * 2, 3, 0, TAU); g.fill();
    g.fillStyle = H.c('#e5a823'); g.beginPath(); g.moveTo(fx * 6, -2 + fy * 3); g.lineTo(fx * 13, 0 + fy * 5); g.lineTo(fx * 6, 3 + fy * 3); g.closePath(); g.fill();
  };

  SH.talos = (g, e, H) => {
    const bob = Math.sin(e.clock * 4) * 1.2, up = e.tele ? (e.tele.t / e.tele.T) * 18 : 0, [fx] = H.fd;
    g.lineWidth = 3; g.strokeStyle = OUT;
    g.fillStyle = H.c('#6d4a1e'); g.fillRect(-17, -18, 12, 18); g.fillRect(5, -18, 12, 18); g.strokeRect(-17, -18, 12, 18); g.strokeRect(5, -18, 12, 18);
    g.fillStyle = H.c(e.def.color); rr(g, -24, -64 + bob, 48, 48, 6); g.fill(); g.stroke();
    g.fillStyle = H.c('#d9a24d'); g.fillRect(-14, -58 + bob, 28, 8); g.fillStyle = H.c('#8a5c22'); g.fillRect(-14, -44 + bob, 28, 3);
    g.fillStyle = H.c('#d9a24d'); g.beginPath(); g.arc(-27, -56 + bob - up * 0.5, 10, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.arc(27, -56 + bob - up * 0.5, 10, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = H.c('#8a5c22'); rr(g, -34, -50 + bob - up, 14, 28, 4); g.fill(); g.stroke(); rr(g, 20, -50 + bob - up, 14, 28, 4); g.fill(); g.stroke();
    g.fillStyle = H.c('#8a5c22'); rr(g, -9 + fx * 2, -80 + bob, 18, 18, 4); g.fill(); g.stroke();
    g.fillStyle = e.tele ? '#ff5a2a' : '#4ad8c8'; g.fillRect(-6 + fx * 2, -73 + bob, 12, 4);
  };

  SH.siren = (g, e, H) => {
    const [fx] = H.fd, pulse = 0.5 + 0.5 * Math.sin(e.clock * 5);
    g.lineWidth = 2; g.strokeStyle = OUT;
    g.fillStyle = H.c(e.def.color); g.beginPath(); g.moveTo(-6, -2); g.lineTo(6, -2); g.lineTo(9, -40); g.lineTo(-9, -40); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = H.c('#cdb8f2'); g.fillRect(-8, -40, 16, 4);
    g.fillStyle = H.c('#e9cdb5'); g.beginPath(); g.arc(fx * 1.5, -48, 7, 0, TAU); g.fill(); g.stroke();
    g.strokeStyle = '#e9e2d0'; g.lineWidth = 2; g.beginPath(); g.arc(fx * 1.5, -49, 9, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    g.beginPath(); g.moveTo(fx * 1.5 + 8, -49); g.lineTo(fx * 1.5 + 12 + fx * 3, -43); g.stroke();
    g.strokeStyle = OUT; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -57); g.lineTo(0, -70); g.stroke();
    g.fillStyle = e.state === 'cast' ? '#ffffff' : H.c('#c9a2ff'); g.globalAlpha = 0.6 + pulse * 0.4;
    g.beginPath(); g.arc(0, -72, 4 + pulse * 2, 0, TAU); g.fill(); g.globalAlpha = 1;
  };

  SH.vp = (g, e, H) => {
    const [fx] = H.fd, bob = Math.sin(e.clock * 5) * 1.5, charging = e.state === 'cwind' || e.state === 'charge';
    g.lineWidth = 3; g.strokeStyle = OUT;
    g.fillStyle = H.c('#1c1215'); g.fillRect(-16, -20, 12, 20); g.fillRect(4, -20, 12, 20);
    g.fillStyle = H.c('#2d1a20'); g.beginPath(); g.moveTo(-18, -22); g.lineTo(18, -22); g.lineTo(30, -74 + bob); g.lineTo(-30, -74 + bob); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = H.c('#f2e6c9'); g.beginPath(); g.moveTo(-6, -72 + bob); g.lineTo(6, -72 + bob); g.lineTo(0, -40); g.closePath(); g.fill();
    g.fillStyle = H.c('#c4364a'); g.beginPath(); g.moveTo(-3, -68 + bob); g.lineTo(3, -68 + bob); g.lineTo(5, -44); g.lineTo(0, -38); g.lineTo(-5, -44); g.closePath(); g.fill();
    g.fillStyle = H.c(e.enraged ? '#a23a28' : e.def.color); g.beginPath(); g.arc(fx * 4, -86 + bob, 15, 0, TAU); g.fill(); g.stroke();
    g.fillStyle = H.c('#e9e2d0');
    g.beginPath(); g.moveTo(fx * 4 - 11, -92 + bob); g.quadraticCurveTo(fx * 4 - 28, -96 + bob, fx * 4 - 24, -116 + bob); g.quadraticCurveTo(fx * 4 - 16, -102 + bob, fx * 4 - 6, -98 + bob); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(fx * 4 + 11, -92 + bob); g.quadraticCurveTo(fx * 4 + 28, -96 + bob, fx * 4 + 24, -116 + bob); g.quadraticCurveTo(fx * 4 + 16, -102 + bob, fx * 4 + 6, -98 + bob); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = charging || e.enraged ? '#ff4a3d' : '#ffd35a'; g.fillRect(fx * 4 - 8, -88 + bob, 5, 3); g.fillRect(fx * 4 + 3, -88 + bob, 5, 3);
    g.fillStyle = H.c('#3a2420'); g.fillRect(fx * 4 - 5, -78 + bob, 10, 5);
    if (e.state === 'stun') { g.fillStyle = '#ffd35a'; for (let i = 0; i < 3; i++) { const a = e.clock * 6 + i * 2.1; g.beginPath(); g.arc(Math.cos(a) * 18, -112 + Math.sin(a) * 5, 3, 0, TAU); g.fill(); } }
  };

  function drawEnemy(e) {
    const x = sx(e.x, e.y), y = sy(e.x, e.y);
    ctx.save(); ctx.translate(x, y);
    shadow(e.r, e.def.shape === 'harpy' ? 0.25 : 0.4);
    if (e.spawnT > 0) { const k = 1 - e.spawnT / 0.55; ctx.globalAlpha = k; ctx.translate(0, (1 - k) * 22); }
    const H = { fd: fdir(e.face), c: (col) => (e.flash > 0 ? '#ffffff' : col) };
    ctx.save(); SH[e.def.shape](ctx, e, H); ctx.restore();
    if (e.shield > 0) { ctx.strokeStyle = '#8fe8ff'; ctx.lineWidth = 3; ctx.globalAlpha = 0.6 + 0.3 * Math.sin(e.clock * 8); ctx.beginPath(); ctx.ellipse(0, -e.def.hgt * 0.5, e.r * 52 + 6, e.def.hgt * 0.62, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
    if (e.burnT > 0) { ctx.fillStyle = '#ff9a3d'; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.arc(Math.sin(e.clock * 20) * 4, -e.def.hgt * 0.5 - 4 - Math.abs(Math.sin(e.clock * 11)) * 6, 4, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    if (e.hp < e.maxHp && e.spawnT <= 0) {
      const bw = Math.max(26, e.r * 64), by = -e.def.hgt - 8;
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(-bw / 2 - 1, by - 1, bw + 2, 6);
      ctx.fillStyle = e.vuln ? '#ffd35a' : '#e0453a'; ctx.fillRect(-bw / 2, by, bw * DD.clamp(e.hp / e.maxHp, 0, 1), 4);
    }
    ctx.restore();
  }

  function drawPlayer() {
    const P = DD.player, G = DD.game;
    const x = sx(P.x, P.y), y = sy(P.x, P.y), fd = fdir(P.aim), [fx, fy] = fd;
    // dash afterimages
    for (const t of P.trail) {
      ctx.save(); ctx.translate(sx(t.x, t.y), sy(t.x, t.y)); ctx.globalAlpha = 0.45 * (1 - t.t / 0.22);
      ctx.fillStyle = '#ffd37a'; rr(ctx, -9, -30, 18, 26, 7); ctx.fill(); ctx.beginPath(); ctx.arc(0, -36, 7, 0, TAU); ctx.fill(); ctx.restore();
    }
    ctx.save(); ctx.translate(x, y);
    shadow(P.r * 1.2, 0.45);
    if (P.invuln > 0 && !P.dead && Math.floor(G.time * 24) % 2) ctx.globalAlpha = 0.4;
    const fl = P.flash > 0, c = (col) => (fl ? '#fff' : col);
    const walk = P.moving ? Math.sin(P.walkT * 2.4) : 0, dashing = P.state === 'dash', lean = dashing ? 6 : 0;
    ctx.lineWidth = 2; ctx.strokeStyle = OUT;
    if (dashing || P.charges < 0.99 && P.state === 'dash') { // wax wings
      ctx.fillStyle = '#ffd37a'; ctx.beginPath(); ctx.moveTo(-6, -24); ctx.lineTo(-30 - lean, -40); ctx.lineTo(-14, -14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, -24); ctx.lineTo(30 + lean, -40); ctx.lineTo(14, -14); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = c('#2a2f3a'); ctx.fillRect(-6, -10, 5, 10 + walk * 2); ctx.fillRect(1, -10, 5, 10 - walk * 2);
    ctx.fillStyle = c('#f2e6c9'); rr(ctx, -10 + fx * lean * 0.3, -32, 20, 25, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c('#e5a823'); ctx.beginPath(); ctx.moveTo(-2.5 + fx, -31); ctx.lineTo(2.5 + fx, -31); ctx.lineTo(1.5 + fx, -17); ctx.lineTo(-1.5 + fx, -17); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c('#e7c9a0'); ctx.beginPath(); ctx.arc(fx * 2.5, -39, 8, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = c('#2c1d12'); ctx.beginPath(); ctx.arc(fx * 2.5 - fx * 1.5, -42, 8, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    ctx.fillStyle = '#0b0e11'; ctx.fillRect(fx * 2.5 + fx * 3 - 1, -39 + fy * 1.5, 2, 3); ctx.fillRect(fx * 2.5 + fx * 3 - 5 * (fx >= 0 ? 1 : -1) - 1, -39 + fy * 1.5, 2, 3);
    // letter opener, pointing at the cursor
    let hx = fx * 10, hy = -22 + fy * 5, ext = 24, a0 = 0;
    if (P.state === 'attack' && P.atk) { const k = DD.clamp((P.t - P.atk.startup) / P.atk.active, 0, 1); ext = 24 + (P.t >= P.atk.startup ? 12 : 0); a0 = (k - 0.5) * 0.9; }
    const cs = Math.cos(a0), sn = Math.sin(a0), bx = (fx * cs - fy * sn) * ext, by = (fx * sn + fy * cs) * ext * 0.6;
    ctx.strokeStyle = OUT; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + bx, hy + by); ctx.stroke();
    ctx.strokeStyle = c('#e9eef2'); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + bx, hy + by); ctx.stroke();
    ctx.fillStyle = '#e5a823'; ctx.beginPath(); ctx.arc(hx, hy, 3, 0, TAU); ctx.fill();
    // charge ring
    if (P.state === 'charge') {
      const k = DD.clamp(P.chargeT / DD.DATA.player.charge.full, 0, 1);
      ctx.restore(); ctx.save(); ctx.translate(x, y);
      ctx.strokeStyle = k >= 1 ? '#ffffff' : '#ffd37a'; ctx.lineWidth = 3; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.ellipse(0, 0, (1.4 - k * 0.9 + 0.5) * EX, (1.4 - k * 0.9 + 0.5) * EX * 0.5, 0, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    // weapon swing arc (world space)
    const s = P.swing;
    if (s) {
      const k = DD.clamp(s.t / s.T, 0, 1), sweep = Math.min(1, s.t / (s.T * 0.45)), a = (1 - k) * (1 - k);
      const col = s.strike ? '255,211,122' : s.kind === 'heavy' ? '255,235,200' : '240,248,255';
      ctx.fillStyle = 'rgba(' + col + ',' + (a * 0.42).toFixed(3) + ')'; poly(ctx, sector(P.x, P.y, s.ang, s.range, s.arc, 0, sweep, 0.6)); ctx.fill();
      ctx.strokeStyle = 'rgba(' + col + ',' + (a * 0.95).toFixed(3) + ')'; ctx.lineWidth = 3;
      ctx.beginPath(); for (let i = 0; i <= 14; i++) { const an = s.ang - s.arc / 2 + s.arc * sweep * (i / 14); const p = P3(P.x + Math.cos(an) * s.range, P.y + Math.sin(an) * s.range); if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); } ctx.stroke();
    }
  }

  function drawProj(p) {
    const x = sx(p.x, p.y), y = sy(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x, y, 7, 3.5, 0, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(x, y - 18);
    if (p.friendly) {
      ctx.rotate(Math.atan2((p.vx + p.vy) * 16, (p.vx - p.vy) * 32));
      ctx.fillStyle = '#ffe9a8'; ctx.strokeStyle = OUT; ctx.lineWidth = 2; ctx.fillRect(-8, -2.5, 16, 5); ctx.strokeRect(-8, -2.5, 16, 5);
    } else {
      ctx.fillStyle = '#ff5a6e'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 0); ctx.lineTo(0, 8); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // ── ground decals: hazards, spawn markers, telegraphs ────────────────────
  function drawHazards() {
    const t = DD.game.time;
    for (const h of DD.hazards.list) {
      if (h.type === 'coffee') {
        ctx.fillStyle = 'rgba(70,40,24,0.85)'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
        ctx.fillStyle = 'rgba(140,90,52,0.55)'; groundCircle(ctx, h.x - 0.1, h.y - 0.1, h.r * 0.7); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 2; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke();
      } else if (h.type === 'alarm') {
        if (h.state === 'tele') {
          const k = DD.clamp(h.t / h.tele, 0, 1);
          ctx.fillStyle = 'rgba(255,74,61,0.12)'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
          ctx.fillStyle = 'rgba(255,74,61,' + (0.18 + 0.2 * Math.sin(t * 30)).toFixed(2) + ')'; groundCircle(ctx, h.x, h.y, h.r * k); ctx.fill();
          ctx.strokeStyle = 'rgba(255,90,70,0.8)'; ctx.lineWidth = 3; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255,120,40,' + (0.35 + 0.15 * Math.sin(t * 25)).toFixed(2) + ')'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
          ctx.fillStyle = 'rgba(255,220,120,0.5)'; groundCircle(ctx, h.x, h.y, h.r * 0.55); ctx.fill();
          ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 3; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke();
        }
      } else if (h.type === 'scald') {
        const fade = DD.clamp((h.life - h.t) / 0.6, 0, 1);
        ctx.fillStyle = 'rgba(255,110,40,' + (0.3 * fade + 0.08 * Math.sin(t * 12)).toFixed(2) + ')'; groundCircle(ctx, h.x, h.y, h.r); ctx.fill();
        ctx.strokeStyle = 'rgba(255,160,70,' + (0.8 * fade).toFixed(2) + ')'; ctx.lineWidth = 2; groundCircle(ctx, h.x, h.y, h.r); ctx.stroke();
      } else if (h.type === 'lane') {
        const W = DD.world, len = h.axis === 'x' ? W.w : W.h, hw = h.width / 2;
        const pts = h.axis === 'x' ? [P3(0, h.pos - hw), P3(len, h.pos - hw), P3(len, h.pos + hw), P3(0, h.pos + hw)] : [P3(h.pos - hw, 0), P3(h.pos + hw, 0), P3(h.pos + hw, len), P3(h.pos - hw, len)];
        ctx.fillStyle = h.state === 'tele' ? 'rgba(255,200,40,' + (0.1 + 0.12 * Math.sin(t * 28)).toFixed(2) + ')' : 'rgba(255,200,40,0.1)'; poly(ctx, pts); ctx.fill();
        ctx.strokeStyle = 'rgba(255,200,40,0.7)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); poly(ctx, pts); ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }

  function drawLaneBlades() {
    for (const h of DD.hazards.list) {
      if (h.type !== 'lane' || h.state !== 'sweep') continue;
      const hw = h.width / 2, bx = h.bx, z = 34;
      const cx = h.axis === 'x' ? bx : h.pos, cy = h.axis === 'x' ? h.pos : bx, a = h.axis === 'x' ? [0.9, hw] : [hw, 0.9];
      ctx.lineWidth = 2; ctx.strokeStyle = OUT;
      ctx.fillStyle = '#7d8790'; poly(ctx, [P3(cx + a[0], cy - a[1], z), P3(cx + a[0], cy + a[1], z), P3(cx + a[0], cy + a[1], 0), P3(cx + a[0], cy - a[1], 0)]); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#9aa5ae'; poly(ctx, [P3(cx - a[0], cy + a[1], z), P3(cx + a[0], cy + a[1], z), P3(cx + a[0], cy + a[1], 0), P3(cx - a[0], cy + a[1], 0)]); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd35a'; poly(ctx, [P3(cx - a[0], cy - a[1], z), P3(cx + a[0], cy - a[1], z), P3(cx + a[0], cy + a[1], z), P3(cx - a[0], cy + a[1], z)]); ctx.fill(); ctx.stroke();
    }
  }

  function drawMarkers() {
    for (const m of DD.director.markers) {
      const k = 1 - m.t / m.T;
      ctx.strokeStyle = 'rgba(255,90,70,' + (0.35 + 0.5 * k).toFixed(2) + ')'; ctx.lineWidth = 2;
      groundCircle(ctx, m.x, m.y, 0.9 * (1.2 - 0.3 * k)); ctx.stroke();
      ctx.fillStyle = 'rgba(255,90,70,' + (0.1 + 0.25 * k).toFixed(2) + ')'; groundCircle(ctx, m.x, m.y, 0.9 * k); ctx.fill();
    }
  }

  function drawTele(t) {
    const p = DD.clamp(t.t / t.T, 0, 1), col = t.soft ? '201,162,255' : '255,74,61';
    ctx.lineWidth = 2;
    if (t.kind === 'line') {
      ctx.fillStyle = 'rgba(' + col + ',0.13)'; poly(ctx, rectPts(t.x, t.y, t.ang, t.len, t.w)); ctx.fill();
      ctx.fillStyle = 'rgba(' + col + ',' + (0.25 + p * 0.3).toFixed(2) + ')'; poly(ctx, rectPts(t.x, t.y, t.ang, t.len * p, t.w)); ctx.fill();
      ctx.strokeStyle = 'rgba(' + col + ',0.75)'; poly(ctx, rectPts(t.x, t.y, t.ang, t.len, t.w)); ctx.stroke();
    } else if (t.kind === 'circle') {
      ctx.fillStyle = 'rgba(' + col + ',0.12)'; groundCircle(ctx, t.x, t.y, t.r); ctx.fill();
      ctx.fillStyle = 'rgba(' + col + ',' + (0.2 + p * 0.3).toFixed(2) + ')'; groundCircle(ctx, t.x, t.y, t.r * p); ctx.fill();
      ctx.strokeStyle = 'rgba(' + col + ',0.8)'; ctx.lineWidth = 3; groundCircle(ctx, t.x, t.y, t.r); ctx.stroke();
    } else if (t.kind === 'cone') {
      ctx.fillStyle = 'rgba(' + col + ',0.12)'; poly(ctx, sector(t.x, t.y, t.ang, t.range, t.arc, 0, 1, 0.3)); ctx.fill();
      ctx.fillStyle = 'rgba(' + col + ',' + (0.2 + p * 0.3).toFixed(2) + ')'; poly(ctx, sector(t.x, t.y, t.ang, t.range * p, t.arc, 0, 1, 0.3)); ctx.fill();
      ctx.strokeStyle = 'rgba(' + col + ',0.8)'; poly(ctx, sector(t.x, t.y, t.ang, t.range, t.arc, 0, 1, 0.3)); ctx.stroke();
    }
  }

  function drawTethers() {
    ctx.strokeStyle = 'rgba(201,162,255,0.8)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
    for (const e of DD.enemies.list) {
      if (e.dead || !e.tethers) continue;
      for (const t of e.tethers) { ctx.beginPath(); ctx.moveTo(sx(e.x, e.y), sy(e.x, e.y) - 50); ctx.lineTo(sx(t.x, t.y), sy(t.x, t.y) - 30); ctx.stroke(); }
    }
    ctx.setLineDash([]);
  }

  function drawFx() {
    const F = DD.fx;
    for (const r of F.rings) {
      const k = 1 - r.life / r.max, rad = r.r0 + (r.r1 - r.r0) * k;
      ctx.strokeStyle = r.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = r.width; groundCircle(ctx, r.x, r.y, rad); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const p of F.parts) {
      const k = p.life / p.max; ctx.globalAlpha = Math.min(1, k * 1.5); ctx.fillStyle = p.color;
      const x = sx(p.x, p.y), y = sy(p.x, p.y) - p.z;
      if (p.round) { ctx.beginPath(); ctx.arc(x, y, p.size * (1.4 - k * 0.6), 0, TAU); ctx.fill(); } else ctx.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawFloats() {
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    for (const f of DD.fx.floats) {
      const k = f.t / f.T, x = sx(f.x, f.y), y = sy(f.x, f.y) - f.z - 30;
      ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      ctx.font = '700 ' + f.size + 'px Oswald, "Arial Narrow", Impact, sans-serif';
      ctx.strokeStyle = OUT; ctx.lineWidth = 4; ctx.strokeText(f.text, x, y); ctx.fillStyle = f.color; ctx.fillText(f.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  function drawReticle() {
    const P = DD.player, m = P.mouseW;
    if (P.dead || DD.game.state !== 'run') return;
    ctx.strokeStyle = 'rgba(255,211,122,0.8)'; ctx.lineWidth = 2; groundCircle(ctx, m.x, m.y, 0.28); ctx.stroke();
    ctx.fillStyle = 'rgba(255,211,122,0.9)'; groundCircle(ctx, m.x, m.y, 0.07); ctx.fill();
  }

  function drawHitboxes() {
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#4fff7a'; groundCircle(ctx, DD.player.x, DD.player.y, DD.player.r); ctx.stroke();
    ctx.strokeStyle = '#ff4a3d'; for (const e of DD.enemies.list) { groundCircle(ctx, e.x, e.y, e.r); ctx.stroke(); }
    ctx.strokeStyle = '#ffd35a'; for (const p of DD.combat.projs) { groundCircle(ctx, p.x, p.y, p.r); ctx.stroke(); }
    ctx.strokeStyle = '#7fd0ff'; for (const o of DD.world.obstacles) { poly(ctx, [P3(o.x, o.y), P3(o.x + o.w, o.y), P3(o.x + o.w, o.y + o.h), P3(o.x, o.y + o.h)]); ctx.stroke(); }
  }

  // ── frame ────────────────────────────────────────────────────────────────
  R.draw = function () {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0a0d10'; ctx.fillRect(0, 0, vw, vh);
    if (!ground || !DD.world.palette) return;
    const W = DD.world, P = DD.player;
    ctx.save();
    ctx.translate(vw / 2, vh / 2); ctx.scale(iso.zoom, iso.zoom); ctx.translate(-iso.camSX, -iso.camSY);
    ctx.drawImage(ground.c, ground.ox, ground.oy);
    drawHazards(); drawMarkers();
    for (const e of DD.enemies.list) if (e.tele && !e.dead) drawTele(e.tele);
    drawReticle();

    const items = [];
    for (const o of W.obstacles) items.push({ d: o.x + o.w / 2 + o.y + o.h / 2, f: () => drawObstacle(o) });
    for (const e of DD.enemies.list) if (!e.dead) items.push({ d: e.x + e.y, f: () => drawEnemy(e) });
    for (const p of DD.combat.projs) items.push({ d: p.x + p.y, f: () => drawProj(p) });
    items.push({ d: P.x + P.y, f: drawPlayer });
    for (const h of DD.hazards.list) if (h.type === 'lane' && h.state === 'sweep') { items.push({ d: (h.axis === 'x' ? h.bx + h.pos : h.pos + h.bx), f: drawLaneBlades }); break; }
    items.sort((a, b) => a.d - b.d);
    for (const it of items) it.f();
    drawTethers(); drawFx(); drawFloats();
    if (DD.dev.hitboxes) drawHitboxes();
    ctx.restore();

    // screen-space overlays
    if (!vig) { vig = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.4, vw / 2, vh / 2, Math.max(vw, vh) * 0.75); vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.6)'); }
    ctx.fillStyle = vig; ctx.fillRect(0, 0, vw, vh);
    if (DD.fx.hurtFlash > 0) { ctx.fillStyle = 'rgba(255,40,30,' + (DD.fx.hurtFlash * 0.28).toFixed(3) + ')'; ctx.fillRect(0, 0, vw, vh); }
    if (!DD.dev.god && DD.game.state === 'run' && P.hp === 1) { ctx.fillStyle = 'rgba(255,40,30,' + (0.06 + 0.04 * Math.sin(DD.game.time * 6)).toFixed(3) + ')'; ctx.fillRect(0, 0, vw, vh); }
  };
})();
