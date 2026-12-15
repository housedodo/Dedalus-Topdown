/* fx.js — game-feel layer: hitstop, screen shake, particles, impact flashes, rings, floating numbers, floor decals.
 * Nothing in here affects gameplay; it can be tuned or stripped without touching combat.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  const F = (DD.fx = { hitstop: 0, shake: 0, parts: [], floats: [], rings: [], flashes: [], decals: [], sprites: [], callouts: [], sheets: [], hurtFlash: 0, calloutT: 0 });

  F.reset = () => { F.sprites.length = 0; F.callouts.length = 0; F.sheets.length = 0; F.parts.length = 0; F.floats.length = 0; F.rings.length = 0; F.flashes.length = 0; F.decals.length = 0; F.hitstop = 0; F.shake = 0; F.hurtFlash = 0; };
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

  // ── sprite FX cut from the weapons / effects sheet (DD.uiArt keys) ──
  // one-shot sprite at a world point, z px above the floor (hit sparks, coffee splash, heal sparkles)
  F.sprite = (key, x, y, z, o) => { if (F.sprites.length < 60) F.sprites.push(Object.assign({ key, x, y, z: z || 20, life: 0.16, max: 0.16, scale: 1, rot: DD.rr(-0.4, 0.4), vz: 0 }, o, { max: (o && o.life) || 0.16 })); };
  // comic callout (WHACK! / THUD!): pops in big and settles; rate-limited so crowds don't turn into a comic page
  F.callout = (key, x, y, scale, text) => {
    if (F.calloutT > 0 && !text) return; F.calloutT = 0.22;
    if (F.callouts.length > 4) F.callouts.shift();
    F.callouts.push({ key, x: x + DD.rr(-0.3, 0.3), y: y + DD.rr(-0.3, 0.3), z: 70, t: 0, T: 0.55, scale: scale || 1, rot: DD.rr(-0.18, 0.18), text: text || null });
  };
  // paper flurry: loose sheets that burst up, flutter and settle (they then fade, the litter layer is separate)
  F.paper = (x, y, n, z) => {
    for (let i = 0; i < n && F.sheets.length < 90; i++) {
      const a = DD.rand() * DD.TAU, s = DD.rr(1.2, 4.2);
      F.sheets.push({ x, y, z: z || 24, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: DD.rr(60, 170), rot: DD.rr(0, 6.28), vr: DD.rr(-9, 9), life: DD.rr(1.2, 1.9), max: 1.9, k: 1 + Math.floor(DD.rand() * 3), ph: DD.rand() * 6 });
    }
  };
  // steam wafts: soft white puffs that rise and drift (hot drinks, heals, hot splashes)
  F.steam = (x, y, n, z) => {
    for (let i = 0; i < n && F.parts.length < 600; i++) F.parts.push({ x: x + DD.rr(-0.25, 0.25), y: y + DD.rr(-0.25, 0.25), z: (z || 30) + DD.rr(0, 10), vx: DD.rr(-0.3, 0.3), vy: DD.rr(-0.3, 0.3), vz: DD.rr(28, 46), life: DD.rr(0.7, 1.1), max: 1.1, color: '#f2f4f6', size: DD.rr(4, 7), g: false, round: true, steam: true });
  };
  // heal feedback: green sparkles sprite + steam when the heal came from a hot drink
  F.heal = (x, y, hot) => {
    F.sprite('fx_heal', x, y, 56, { life: 0.7, scale: 0.8, vz: 30, rot: 0 });
    F.ring(x, y, 0.2, 1.1, '#9be08a', 0.35, 3);
    if (hot) F.steam(x, y, 5, 50);
  };
  // coffee splash: the splash sprite, brown droplets that stain the carpet, steam
  F.splash = (x, y) => {
    F.sprite('fx_splash', x, y, 18, { life: 0.4, scale: 1.1, rot: 0 });
    F.gore(x, y, DD.rand() * 6.28, 10, '#5a3218', true); F.gore(x, y, DD.rand() * 6.28, 8, '#7a4a28', false);
    F.decal('drop', x, y, 1.4, '#5a3218');
  };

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
    for (let i = F.sprites.length - 1; i >= 0; i--) { const q = F.sprites[i]; q.life -= dt; q.z += q.vz * dt; if (q.life <= 0) F.sprites.splice(i, 1); }
    for (let i = F.callouts.length - 1; i >= 0; i--) { const c = F.callouts[i]; c.t += dt; c.z += 26 * dt; if (c.t >= c.T) F.callouts.splice(i, 1); }
    for (let i = F.sheets.length - 1; i >= 0; i--) {
      const p = F.sheets[i]; p.life -= dt; if (p.life <= 0) { F.sheets.splice(i, 1); continue; }
      p.ph += dt * 7; p.rot += p.vr * dt;
      if (p.z > 0) { p.vz -= 260 * dt; p.vz = Math.max(p.vz, -38); p.vx += Math.sin(p.ph) * dt * 4; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 1 - Math.min(1, dt * 1.6); p.vy *= 1 - Math.min(1, dt * 1.6); }
      if (p.z <= 0) { p.z = 0; p.vr *= 0.9; }
    }
  };

  // Called with real (unscaled) time so shake decays even during hitstop.
  F.updateReal = (dt) => {
    F.calloutT = Math.max(0, F.calloutT - dt);
    F.shake *= Math.exp(-dt * 10);
    if (F.shake < 0.05) F.shake = 0;
    F.hurtFlash = Math.max(0, F.hurtFlash - dt * 2.2);
  };
})();
