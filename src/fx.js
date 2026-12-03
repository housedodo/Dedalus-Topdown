/* fx.js — game-feel layer: hitstop, screen shake, particles, impact flashes, rings, floating numbers, floor decals.
 * Nothing in here affects gameplay; it can be tuned or stripped without touching combat.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const F = (DD.fx = { hitstop: 0, shake: 0, parts: [], floats: [], rings: [], flashes: [], decals: [], hurtFlash: 0 });

  F.reset = () => { F.parts.length = 0; F.floats.length = 0; F.rings.length = 0; F.flashes.length = 0; F.decals.length = 0; F.hitstop = 0; F.shake = 0; F.hurtFlash = 0; };
  F.addHitstop = (t) => { t *= DD.dev.hitstopMul; if (t > F.hitstop) F.hitstop = t; };
  F.addShake = (a) => { if (a > F.shake) F.shake = Math.min(a, 16); };

  // z is screen-pixels above the ground; x/y are world tiles.
  F.spark = (x, y, color, n, spd, life, z) => { // stretched streaks
    for (let i = 0; i < n && F.parts.length < 600; i++) {
      const a = DD.rand() * DD.TAU, s = spd * DD.rr(0.4, 1.2);
      F.parts.push({ x, y, z: z === undefined ? 16 : z, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: DD.rr(20, 120), life: life * DD.rr(0.6, 1), max: life, color, size: DD.rr(1.6, 3), g: true, streak: true });
    }
  };
  F.puff = (x, y, color, n, spd, life, size) => {
    for (let i = 0; i < n && F.parts.length < 600; i++) {
      const a = DD.rand() * DD.TAU, s = spd * DD.rr(0.3, 1);
      F.parts.push({ x, y, z: 4, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: DD.rr(10, 40), life: life * DD.rr(0.7, 1), max: life, color, size: (size || 5) * DD.rr(0.7, 1.3), g: false, round: true });
    }
  };
  // Thrown droplets that land and stamp a decal on the floor.
  F.gore = (x, y, ang, n, color, big) => {
    for (let i = 0; i < n && F.parts.length < 600; i++) {
      const a = ang + DD.rr(-0.9, 0.9), s = DD.rr(2, 7);
      F.parts.push({ x, y, z: DD.rr(10, 26), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: DD.rr(40, 160), life: 1.2, max: 1.2, color, size: DD.rr(2, big ? 5 : 3.4), g: true, round: true, decal: color });
    }
  };
  F.decal = (kind, x, y, size, color) => { if (F.decals.length < 80) F.decals.push({ kind, x, y, size: size || 1, color }); };
  F.flash = (x, y, size, color, z) => { F.flashes.push({ x, y, z: z === undefined ? 20 : z, size, color: color || '#ffffff', life: 0.13, max: 0.13, rot: DD.rand() * 3 }); };
  F.ring = (x, y, r0, r1, color, life, width) => { F.rings.push({ x, y, r0, r1, color, life, max: life, width: width || 3 }); };
  F.float = (x, y, text, color, size) => { if (F.floats.length < 60) F.floats.push({ x, y, z: 30, text: String(text), color: color || '#fff', size: size || 16, t: 0, T: 0.8 }); };

  F.update = (dt) => {
    for (let i = F.parts.length - 1; i >= 0; i--) {
      const p = F.parts[i];
      p.life -= dt;
      if (p.life <= 0) { F.parts[i] = F.parts[F.parts.length - 1]; F.parts.pop(); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.g) {
        p.vz -= 520 * dt;
        if (p.z <= 0) {
          if (p.decal) { F.decal('drop', p.x, p.y, p.size / 3, p.decal); F.parts[i] = F.parts[F.parts.length - 1]; F.parts.pop(); continue; }
          p.z = 0; p.vz *= -0.3;
        }
      }
      const drag = 1 - Math.min(1, dt * 3); p.vx *= drag; p.vy *= drag;
    }
    for (let i = F.floats.length - 1; i >= 0; i--) { const f = F.floats[i]; f.t += dt; f.z += 38 * dt; if (f.t >= f.T) { F.floats[i] = F.floats[F.floats.length - 1]; F.floats.pop(); } }
    for (let i = F.rings.length - 1; i >= 0; i--) { const r = F.rings[i]; r.life -= dt; if (r.life <= 0) { F.rings[i] = F.rings[F.rings.length - 1]; F.rings.pop(); } }
    for (let i = F.flashes.length - 1; i >= 0; i--) { const f = F.flashes[i]; f.life -= dt; if (f.life <= 0) { F.flashes[i] = F.flashes[F.flashes.length - 1]; F.flashes.pop(); } }
  };

  // Called with real (unscaled) time so shake decays even during hitstop.
  F.updateReal = (dt) => {
    F.shake *= Math.exp(-dt * 10);
    if (F.shake < 0.05) F.shake = 0;
    F.hurtFlash = Math.max(0, F.hurtFlash - dt * 2.2);
  };
})();
