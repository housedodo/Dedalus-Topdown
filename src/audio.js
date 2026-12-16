/* audio.js — synthesized sfx + a small 16-bit style music engine (no asset files).
 * Music states (main.js picks one per frame through A.music(state, duck)):
 *   muzak    — elevator bossa: Rhodes-ish triangle chords, round sine bass, brushed noise. Mailroom, breakroom, cleared floors.
 *   combat   — synth-bass ostinato (filtered saw), kick / snare / hats, square arpeggio. Waves on a floor.
 *   boss     — faster, phrygian riff, double kick, lead arpeggio. While a floor manager is on the floor.
 *   overtime — combat riff a semitone up and faster, with the emergency two-tone on top. MANDATORY OVERTIME.
 * Each track has its own gain node; switching crossfades over ~1.2 s. Steps are 16ths scheduled ~0.15 s ahead.
 */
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
  // ── music ────────────────────────────────────────────────────────────────
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  let bus = null; const live = {}; let want = null;
  function voice(dest, m, t, dur, type, vol, cut) { // one note with a short attack, optional lowpass sweep
    const o = ac.createOscillator(), g = ac.createGain(); let head = o;
    o.type = type; o.frequency.setValueAtTime(mtof(m), t);
    if (cut) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(cut, t); f.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.18), t + dur); o.connect(f); head = f; }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0003, t + dur);
    head.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.03);
  }
  let noiseBuf = null;
  function hit(dest, t, dur, vol, f, type) { // drums: noise through a filter
    if (!noiseBuf) { const n = ac.sampleRate; noiseBuf = ac.createBuffer(1, n, n); const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; fl.type = type || 'highpass'; fl.frequency.value = f;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0003, t + dur);
    s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function kick(dest, t, vol) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0003, t + 0.2); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.22); }

  const BASS = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1], OCT = [0, 0, 12, 0, 0, 12, 0, 0, 0, 0, 12, 0, 0, 7, 0, 12];
  function riff(d, i, t, sp, roots, o) { // shared synth-bass + drums for combat / boss / overtime
    const s = i % 16, r = roots[Math.floor(i / 16) % roots.length];
    if (BASS[s]) voice(d, r + OCT[s], t, sp * 1.6, 'sawtooth', 0.11, o.cut);
    if (o.kicks.indexOf(s) >= 0) kick(d, t, 0.32);
    if (s === 4 || s === 12) hit(d, t, 0.14, 0.16, 1800, 'bandpass');
    if (s % 2 === 1) hit(d, t, 0.03, 0.05, 7000);
    if (o.arp && Math.floor(i / 16) % 2 === 1) { const ch = [0, 3, 7, 12, 15, 12, 7, 3]; voice(d, r + 24 + ch[s % 8], t, sp * 0.9, 'square', 0.028); }
  }
  const TRACKS = {
    muzak: { bpm: 88, gain: 0.8, step(d, i, t, sp) {
      const bar = Math.floor(i / 16) % 4, s = i % 16, ch = [[62, 66, 69, 73], [59, 62, 66, 69], [64, 67, 71, 74], [57, 61, 64, 67]][bar];
      if (s === 0 || s === 6 || s === 10) for (const m of ch) voice(d, m, t, sp * (s === 0 ? 5 : 3), 'triangle', 0.022);
      if (s === 0 || s === 8 || s === 11) voice(d, ch[0] - 24 + (s === 8 ? 7 : 0), t, sp * 3, 'sine', 0.12);
      const mel = [74, 0, 0, 76, 0, 78, 0, 0, 81, 0, 78, 0, 76, 0, 0, 0, 73, 0, 0, 74, 0, 76, 0, 0, 78, 0, 0, 0, 74, 0, 0, 0];
      const n = mel[(i % 32)]; if (n && bar % 2 === 0) voice(d, n - 12 + (bar === 2 ? 2 : 0), t, sp * 2.4, 'sine', 0.035);
      if (s % 4 === 2) hit(d, t, 0.05, 0.025, 5000);
    } },
    combat: { bpm: 132, gain: 1, step(d, i, t, sp) { riff(d, i, t, sp, [40, 36, 38, 35], { cut: 1400, kicks: [0, 4, 8, 12], arp: true }); } },
    boss: { bpm: 144, gain: 1, step(d, i, t, sp) {
      riff(d, i, t, sp, [40, 41, 40, 43], { cut: 2000, kicks: [0, 3, 6, 8, 11, 14], arp: false });
      const s = i % 16, lead = [76, 0, 77, 76, 0, 74, 0, 72, 71, 0, 72, 0, 74, 0, 77, 0];
      if (lead[s] && Math.floor(i / 32) % 2 === 1) voice(d, lead[s], t, sp * 1.4, 'square', 0.03);
    } },
    overtime: { bpm: 150, gain: 1, step(d, i, t, sp) {
      riff(d, i, t, sp, [41, 37, 39, 36], { cut: 1800, kicks: [0, 4, 8, 10, 12], arp: true });
      if (i % 8 === 0) voice(d, (i % 16 === 0) ? 81 : 76, t, sp * 3.2, 'square', 0.022); // emergency two-tone
    } },
  };
  function musicTick(state, duck) {
    if (!ac) return;
    if (!bus) { bus = ac.createGain(); bus.connect(master); }
    const S = DD.settings || { master: 1, music: 0.5 }, vol = A.muted ? 0 : S.master * (S.music == null ? 0.5 : S.music) * 0.55 * (duck ? 0.35 : 1);
    bus.gain.setTargetAtTime(vol, ac.currentTime, 0.08);
    const now = ac.currentTime;
    if (state !== want) {
      want = state;
      for (const k in live) live[k].g.gain.setTargetAtTime(0.0001, now, 0.35); // fade the rest
      if (state && TRACKS[state]) {
        let L = live[state];
        if (!L) { const g = ac.createGain(); g.gain.value = 0.0001; g.connect(bus); L = live[state] = { g, i: 0, next: now + 0.05 }; }
        L.g.gain.setTargetAtTime(TRACKS[state].gain, now, 0.3); L.fade = 0;
      }
    }
    for (const k in live) {
      const L = live[k], T = TRACKS[k], sp = 60 / T.bpm / 4;
      if (k !== want) { L.fade = (L.fade || 0) + 1; if (L.fade > 150) { L.g.disconnect(); delete live[k]; continue; } } // ~2.5 s after fade-out
      if (L.next < now - 0.3) L.next = now + 0.02; // tab was hidden: don't burst-schedule
      while (L.next < now + 0.15) { T.step(L.g, L.i, L.next, sp); L.i++; L.next += sp; }
    }
  }

  const A = (DD.audio = { muted: false, unlock, cur: 1, music: musicTick, play(n) {
    const f = SFX[n]; if (!f || !ac) return;
    const S = DD.settings || { master: 1, sfx: 1, ui: 1 };
    A.cur = S.master * (UI_SFX.has(n) ? S.ui : S.sfx); if (A.cur <= 0.001) return;
    f();
  } });
})();
