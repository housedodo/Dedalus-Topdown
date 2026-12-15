/* audio.js — tiny synthesized sfx so the demo has feedback without any asset files. Swap for real samples later. */
(function () {
  'use strict';
  const DD = (window.DD = window.DD || {});
  let ac = null, master = null;

  function unlock() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain();
        master.gain.value = 0.3;
        master.connect(ac.destination);
      } catch (e) { ac = null; }
    }
    if (ac && ac.state === 'suspended') ac.resume();
  }

  function tone(f0, f1, dur, type, vol) {
    if (!ac || A.muted) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(Math.max(0.0005, vol * A.cur), t); g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, f0, f1) {
    if (!ac || A.muted) return;
    const t = ac.currentTime, n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(Math.max(0.0005, vol * A.cur), t); g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }

  const SFX = {
    swing: () => noise(0.09, 0.35, 2400, 900),
    heavy: () => noise(0.18, 0.5, 1400, 300),
    hit: () => { tone(220, 60, 0.1, 'square', 0.28); noise(0.06, 0.3, 3000, 1200); },
    crit: () => { tone(520, 160, 0.14, 'sawtooth', 0.3); noise(0.08, 0.35, 4000, 1500); },
    block: () => tone(900, 700, 0.07, 'triangle', 0.25),
    dash: () => noise(0.16, 0.4, 700, 3000),
    hurt: () => { tone(160, 50, 0.3, 'sawtooth', 0.45); noise(0.2, 0.3, 600, 150); },
    kill: () => { tone(300, 90, 0.2, 'square', 0.25); },
    shoot: () => tone(700, 350, 0.1, 'square', 0.14),
    staple: () => tone(1100, 600, 0.06, 'square', 0.14),
    slam: () => { tone(90, 35, 0.4, 'sawtooth', 0.55); noise(0.3, 0.4, 500, 80); },
    escalate: () => { tone(400, 120, 0.35, 'sawtooth', 0.35); noise(0.3, 0.4, 2000, 300); },
    ui: () => tone(600, 800, 0.06, 'triangle', 0.18),
    pick: () => { tone(500, 700, 0.1, 'triangle', 0.25); setTimeout(() => tone(750, 1000, 0.12, 'triangle', 0.25), 70); },
    alarm: () => tone(880, 880, 0.12, 'square', 0.12),
    spawn: () => tone(120, 260, 0.2, 'triangle', 0.15),
    charge: () => tone(300, 1200, 0.5, 'sawtooth', 0.2),
  };

  // channels (Employee Handbook): master x (interface | effects)
  const UI_SFX = new Set(['ui', 'pick', 'stamp']);
  SFX.stamp = () => { tone(140, 60, 0.12, 'square', 0.35); noise(0.08, 0.4, 900, 200); };
  const A = (DD.audio = { muted: false, unlock, cur: 1, play(n) {
    const f = SFX[n]; if (!f || !ac) return;
    const S = DD.settings || { master: 1, sfx: 1, ui: 1 };
    A.cur = S.master * (UI_SFX.has(n) ? S.ui : S.sfx); if (A.cur <= 0.001) return;
    f();
  } });
})();
