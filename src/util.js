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

  // Dev/tuning switches (the dev panel edits these live).
  DD.dev = { god: false, hitboxes: false, hitstopMul: 1, threatMul: 1, timeScale: 1, visible: false };
})();
