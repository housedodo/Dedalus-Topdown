/* util.js — tiny shared helpers. No game logic lives here. */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const TAU = Math.PI * 2;
  DD.TAU = TAU;

  DD.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  DD.lerp = (a, b, t) => a + (b - a) * t;

  // Smallest signed difference between two angles (radians).
  DD.angleDiff = (a, b) => {
    let d = (b - a) % TAU;
    if (d > Math.PI) d -= TAU;
    else if (d < -Math.PI) d += TAU;
    return d;
  };

  // --- RNG: every gameplay roll goes through DD.rand so runs can be seeded later (daily runs, replays).
  let rng = Math.random;
  DD.seed = (s) => {
    let a = s >>> 0;
    rng = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  DD.unseed = () => { rng = Math.random; };
  DD.rand = () => rng();
  DD.rr = (a, b) => a + (b - a) * rng(); // random in range
  DD.pick = (arr) => arr[Math.floor(rng() * arr.length)];
  DD.weighted = (entries) => {
    // entries: [[item, weight], ...]
    let total = 0;
    for (const e of entries) total += e[1];
    let r = rng() * total;
    for (const e of entries) { r -= e[1]; if (r <= 0) return e[0]; }
    return entries[entries.length - 1][0];
  };

  // Distance from point p to segment a-b.
  DD.segDist = (px, py, ax, ay, bx, by) => {
    const abx = bx - ax, aby = by - ay;
    const l2 = abx * abx + aby * aby;
    let t = l2 > 0 ? ((px - ax) * abx + (py - ay) * aby) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - (ax + abx * t), py - (ay + aby * t));
  };

  DD.now = () => performance.now() / 1000; // real time (input buffering)

  // Art cohesion pass, run once when a world sprite loads (characters, props, NPCs). Returns a canvas.
  //  hard:    soft alpha edges become hard (alpha >= 110 kept opaque), so every sprite has the same crisp edge
  //  outline: completes the 1 px ink outline (#111b24) around the OUTER silhouette where the art has gaps in it
  //           (old keying left only scattered dots on some props). Holes enclosed by the sprite (a cart's mesh,
  //           a chair back) stay open, and edges that are already ink are not doubled.
  //  cw/ch:   cell size for atlases, so the outline never bleeds into the neighbouring frame.
  DD.crisp = function (img, o) {
    o = o || {};
    const W = img.width, H = img.height, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0); if (!W || !H) return c;
    const id = g.getImageData(0, 0, W, H), d = id.data, cw = o.cw || W, ch = o.ch || H;
    if (o.hard) for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 110 ? 255 : 0;
    if (o.outline !== false) {
      const op = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) op[i] = d[i * 4 + 3] > 0 ? 1 : 0;
      const out = new Uint8Array(W * H), q = new Int32Array(W * H); let qh = 0, qt = 0;     // exterior: flood from cell borders
      const cell = (x, y) => ((y / ch) | 0) * 4096 + ((x / cw) | 0);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (op[i]) continue;
        if (x % cw === 0 || y % ch === 0 || x % cw === cw - 1 || y % ch === ch - 1 || x === W - 1 || y === H - 1) { out[i] = 1; q[qt++] = i; }
      }
      while (qh < qt) {
        const i = q[qh++], x = i % W, y = (i / W) | 0, k = cell(x, y);
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx;
          if (out[j] || op[j] || cell(nx, ny) !== k) continue; out[j] = 1; q[qt++] = j;
        }
      }
      const ink = (j) => { const p = j * 4; return Math.max(d[p], d[p + 1], d[p + 2]) < 78; };
      const add = [];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (!out[i]) continue; const k = cell(x, y); let need = false, any = false;
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx;
          if (!op[j] || cell(nx, ny) !== k) continue; any = true; if (!ink(j)) need = true;
        }
        if (any && need) add.push(i);
      }
      for (const i of add) { const p = i * 4; d[p] = 17; d[p + 1] = 27; d[p + 2] = 36; d[p + 3] = 255; }
    }
    g.putImageData(id, 0, 0);
    return c;
  };

  // Dev/tuning switches (the dev panel edits these live).
  DD.dev = { god: false, hitboxes: false, hitstopMul: 1, threatMul: 1, timeScale: 1, visible: false };
})();
