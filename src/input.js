/* input.js — keyboard + mouse, with timestamped presses so the player can buffer actions. */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});

  const I = (DD.input = {
    keys: {}, mx: 0, my: 0, l: false, r: false,
    at: { light: -9, heavy: -9, dash: -9, q: -9, e: -9, f: -9 },
    onPause: null,
  });

  I.defaultKeys = { dash: 'Space', q: 'KeyQ', e: 'KeyE', f: 'KeyF' };
  I.buffered = (name, win) => DD.now() - I.at[name] <= win;
  I.consume = (name) => { I.at[name] = -9; };
  // room changes and pauses drop buffered actions and mouse buttons, but keys still physically held stay held (keyup
  // clears them); wiping them froze a player who kept walking through a pause or a lift. Losing focus clears everything.
  I.reset = () => { I.l = false; I.r = false; for (const k in I.at) I.at[k] = -9; };
  I.releaseAll = () => { I.keys = {}; I.reset(); };

  // Screen-space WASD -> world-space direction (W = up on screen).
  I.axis = () => {
    const k = I.keys;
    return { x: (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), y: (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0) };
  };

  const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab']);

  window.addEventListener('keydown', (e) => {
    if (BLOCK.has(e.code)) e.preventDefault();
    I.keys[e.code] = true;
    if (e.repeat) return; // auto-repeat keeps a held key held, but never re-fires an action
    const K = (DD.settings && DD.settings.keys) || I.defaultKeys; // rebindable in the Employee Handbook
    if (e.code === K.dash) I.at.dash = DD.now();
    else if (e.code === K.q) I.at.q = DD.now();
    else if (e.code === K.e) I.at.e = DD.now();
    else if (e.code === K.f) I.at.f = DD.now();
    if (DD.audio) DD.audio.unlock();
  });
  window.addEventListener('keyup', (e) => { I.keys[e.code] = false; });
  window.addEventListener('blur', () => I.releaseAll());

  window.addEventListener('mousemove', (e) => { I.mx = e.clientX; I.my = e.clientY; I.mouseIn = true; });
  document.addEventListener('mouseleave', () => { I.mouseIn = false; }); // QA: no stray reticle parked at the window corner
  window.addEventListener('contextmenu', (e) => { if (e.target && e.target.id === 'game') e.preventDefault(); });
  window.addEventListener('mousedown', (e) => {
    I.mx = e.clientX; I.my = e.clientY;
    if (!e.target || e.target.id !== 'game') return;
    if (DD.audio) DD.audio.unlock();
    if (e.button === 0) { I.l = true; I.at.light = DD.now(); }
    else if (e.button === 2) { I.r = true; I.at.heavy = DD.now(); }
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) I.l = false;
    else if (e.button === 2) I.r = false;
  });
})();
