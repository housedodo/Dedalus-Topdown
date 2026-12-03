/* iso.js — projection + camera state.
 * The SIMULATION is flat 2D (world units = tiles). Isometric is purely a render projection, so swapping to
 * straight top-down later means changing only these two functions + render.js.
 */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});

  DD.iso = {
    // projection: 2:1 dimetric. One tile = 64px wide, 32px tall on screen.
    sx: (wx, wy) => (wx - wy) * 32,
    sy: (wx, wy) => (wx + wy) * 16,
    camSX: 0, camSY: 0, // camera center, in iso-screen space
    zoom: 1, vw: 1, vh: 1,

    // Screen pixel (CSS px) -> ground-plane world position.
    fromScreen(px, py) {
      const sx = (px - this.vw / 2) / this.zoom + this.camSX;
      const sy = (py - this.vh / 2) / this.zoom + this.camSY;
      return { x: (sx / 32 + sy / 16) / 2, y: (sy / 16 - sx / 32) / 2 };
    },
  };
})();
