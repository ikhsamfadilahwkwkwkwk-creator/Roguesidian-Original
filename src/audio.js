/* Procedural Web Audio, no audio files. Six looping dark-fantasy chiptune/ambient scenes (hub, wave, boss, shop, forge, king) with a
   layered wave track that gets denser as the run intensifies, plus combo-pitched hit SFX, stereo stingers and room SFX.
   Master / Music / SFX are three independent gains (Settings). */
window.OB = window.OB || {};
(function (OB) {
  const A = (OB.Audio = { ctx: null, on: true, musicOn: true, sfxOn: true, master: null, mus: null, sfxg: null, delay: null, playing: false, step: 0, next: 0, timer: 0, lastHit: 0, coinN: 0, coinT: 0, map: 0, intense: 0, scene: 'hub', bar: 0 });
  const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const ROOTS = [38, 41, 36, 34, 40, 43];                 // per-map key centre (D, F, C, Bb, E, G)
  const PROG = [[0, 0, -4, -2], [0, -2, -4, -5]];         // i - VI - III - VII style crypt loops (semitones from root)
  const MIN = [0, 2, 3, 5, 7, 8, 10], PENT = [0, 3, 5, 7, 10], PHRY = [0, 1, 3, 5, 7, 8, 10], DOR = [0, 2, 3, 5, 7, 9, 10];
  const MASTER = 0.8, MUS = 0.2, SFX = 0.6;
  A.init = () => {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try {
      A.ctx = new AC();
      A.master = A.ctx.createGain(); A.master.gain.value = A.on ? MASTER : 0; A.master.connect(A.ctx.destination);
      A.mus = A.ctx.createGain(); A.mus.gain.value = A.musicOn ? MUS : 0; A.mus.connect(A.master);
      A.sfxg = A.ctx.createGain(); A.sfxg.gain.value = A.sfxOn ? SFX : 0; A.sfxg.connect(A.master);
      A.delay = A.ctx.createDelay(1); A.delay.delayTime.value = 0.375; const fb = A.ctx.createGain(); fb.gain.value = 0.38; const lp = A.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 1800; A.delay.connect(lp); lp.connect(fb); fb.connect(A.delay); lp.connect(A.mus);
      if (A.ctx.state === 'suspended') A.ctx.resume();
      A.startMusic();
    } catch (e) { A.ctx = null; }
  };
  const ramp = (g, v) => { if (g && A.ctx) g.gain.setTargetAtTime(v, A.ctx.currentTime, 0.05); };
  A.setOn = (v) => { A.on = !!v; ramp(A.master, A.on ? MASTER : 0); };
  A.setMusic = (v) => { A.musicOn = !!v; ramp(A.mus, A.musicOn ? MUS : 0); };
  A.setSfx = (v) => { A.sfxOn = !!v; ramp(A.sfxg, A.sfxOn ? SFX : 0); };
  A.applyOpts = (o) => { A.setOn(o.sound); A.setMusic(o.music !== false); A.setSfx(o.sfx !== false); };
  A.setMap = (m) => { A.map = m | 0; };
  A.setIntensity = (v) => { A.intense = Math.max(0, Math.min(1, v || 0)); };
  A.setScene = (name) => { if (!SCENES[name] || A.scene === name) return; A.scene = name; A.step = 0; if (A.ctx) A.next = Math.max(A.next, A.ctx.currentTime + 0.05); };
  const pan = (p) => { if (A.ctx.createStereoPanner) { const s = A.ctx.createStereoPanner(); s.pan.value = Math.max(-1, Math.min(1, p || 0)); s.connect(A.sfxg); return s; } return A.sfxg; };
  const ok = () => A.ctx && A.on && A.sfxOn;
  const tone = (dest, type, f, t0, dur, vol, f2, atk) => {
    const o = A.ctx.createOscillator(), g = A.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + (atk || 0.008)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.02);
  };
  const noise = (dest, t0, dur, vol, hp, lpf) => {
    const n = Math.floor(A.ctx.sampleRate * dur), b = A.ctx.createBuffer(1, n, A.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = A.ctx.createBufferSource(), g = A.ctx.createGain(), f = A.ctx.createBiquadFilter();
    f.type = lpf ? 'lowpass' : 'highpass'; f.frequency.value = lpf || hp || 800; g.gain.value = vol; s.buffer = b; s.connect(f); f.connect(g); g.connect(dest); s.start(t0);
  };
  /* music building blocks (all routed through the music bus; `echo` also feeds the dark delay) */
  const echo = (vol) => { const g = A.ctx.createGain(); g.gain.value = vol; g.connect(A.mus); g.connect(A.delay); return g; };
  const chord = (notes, t, dur, vol, type, f) => { const lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = f || 900; lp.connect(A.mus); notes.forEach((n, i) => { tone(lp, type || 'sawtooth', NOTE(n) * (1 + (i % 2 ? 0.004 : -0.004)), t, dur, vol, null, dur * 0.35); }); };
  const kick = (t, v) => { tone(A.mus, 'sine', 120, t, 0.22, v || 0.3, 40); noise(A.mus, t, 0.03, 0.05, null, 900); };
  const snare = (t, v) => { noise(A.mus, t, 0.14, v || 0.09, 1800); tone(A.mus, 'triangle', 190, t, 0.09, 0.07, 120); };
  const hat = (t, v) => noise(A.mus, t, 0.025, v || 0.035, 7000);
  const pluck = (n, t, dur, vol, type) => tone(echo(0.5), type || 'triangle', NOTE(n), t, dur || 0.5, vol || 0.09, null, 0.01);
  const mbell = (n, t, vol) => { const g = echo(0.7); [1, 2.76, 5.4].forEach((m, i) => tone(g, 'sine', NOTE(n) * m, t, 1.4 / (i + 1), (vol || 0.07) / (i + 1))); };

  /* each scene: step length (s), bars per loop, and a function called once per 16th/8th step */
  const SCENES = {
    hub: { dt: 0.32, fn: (s, st, bar, t, root) => {   // slow ambient: breathing pad, sparse bell melody, distant heartbeat
      const c = [0, -4, -2, -5][bar & 3];
      if (st === 0) { chord([root + 12 + c, root + 15 + c, root + 19 + c], t, 2.9, 0.045, 'triangle', 700); tone(A.mus, 'sine', NOTE(root + c - 12), t, 2.8, 0.18, null, 0.3); }
      if (st === 0 && bar % 2 === 0) { tone(A.mus, 'sine', 62, t, 0.3, 0.2, 44); tone(A.mus, 'sine', 62, t + 0.4, 0.3, 0.14, 44); }
      if ([0, 3, 5].includes(st) && (bar * 3 + st) % 4 !== 1) mbell(root + 36 + c + PENT[(bar * 2 + st) % 5], t, 0.05);
      if (st === 4 && bar % 4 === 3) noise(A.mus, t, 1.2, 0.02, 1800);
    } },
    wave: { dt: 0.18, fn: (s, st, bar, t, root) => {   // the run track: bass + arp always, pad/lead/snare/double-kick layer in with A.intense
      const r = root + PROG[(bar >> 2) & 1][bar & 3], I = A.intense, pa = A.ctx.createStereoPanner ? A.ctx.createStereoPanner() : null; if (pa) { pa.pan.value = Math.sin(s * 0.9) * 0.55; pa.connect(A.mus); }
      if (st === 0) { tone(A.mus, 'sawtooth', NOTE(r + 12), t, 3.2, 0.05, null, 0.4); tone(A.mus, 'triangle', NOTE(r), t, 3.2, 0.2, null, 0.1); }
      if (st === 0 && I > 0.25 && bar % 2 === 0) chord([r + 24, r + 27, r + 31], t, 5.6, 0.03, 'sawtooth', 1100);
      if (st % 4 === 0 || st === 10) tone(A.mus, 'square', NOTE(r), t, 0.17, 0.11 + (st === 0 ? 0.04 : 0), NOTE(r) * 0.97);
      if (st % 2 === 0 && (bar % 4 !== 3 || st < 8)) tone(pa || A.mus, 'square', NOTE(r + 24 + MIN[[0, 2, 4, 2, 5, 4, 2, 1][(st / 2 + bar) % 8]]), t, 0.12, 0.04);
      if ((st === 0 || st === 6 || st === 11) && bar % 2 === 1) tone(echo(0.55), 'triangle', NOTE(r + 36 + MIN[(bar * 3 + st) % 7]), t, 0.9, 0.09, null, 0.03);
      if (I > 0.5 && (st === 2 || st === 5 || st === 13)) tone(echo(0.4), 'square', NOTE(r + 48 + PENT[(bar + st) % 5]), t, 0.2, 0.045);   // lead
      if (st % 2 === 1) hat(t, 0.035 + (st % 4 === 3 ? 0.02 : 0));
      if (st === 0 || st === 8) { tone(A.mus, 'sine', 90, t, 0.3, 0.28, 38); noise(A.mus, t, 0.12, 0.05, null, 900); }
      if (I > 0.35 && (st === 4 || st === 12)) snare(t, 0.07 + 0.04 * I);
      if (I > 0.7 && (st === 6 || st === 14)) kick(t, 0.2);
    } },
    boss: { dt: 0.135, fn: (s, st, bar, t, root) => {   // double-time phrygian war march: driving bass, tritone stabs, choir pad, tom fills
      const r = root - 2 + [0, 0, 1, 0][bar & 3], pa = A.ctx.createStereoPanner ? A.ctx.createStereoPanner() : null; if (pa) { pa.pan.value = Math.sin(s * 1.3) * 0.5; pa.connect(A.mus); }
      if (st % 2 === 0) tone(A.mus, 'sawtooth', NOTE(r - 12 + (st % 8 === 6 ? 1 : 0)), t, 0.13, 0.12, NOTE(r - 12) * 0.98);
      if ([0, 4, 8, 10, 12].includes(st)) kick(t, 0.32); if (st === 4 || st === 12) snare(t, 0.13);
      if (st % 2 === 1) hat(t, 0.04);
      if (st === 0 && bar % 2 === 0) { chord([r + 12, r + 19, r + 24], t, 3.6, 0.05, 'sawtooth', 1300); chord([r + 13, r + 18, r + 25], t + 0.02, 3.4, 0.025, 'square', 900); }
      if (st === 6 || st === 14) { tone(A.mus, 'sawtooth', NOTE(r + 24), t, 0.2, 0.09, NOTE(r + 18)); tone(A.mus, 'sawtooth', NOTE(r + 30), t, 0.2, 0.06, NOTE(r + 24)); }
      if (st % 4 === 2) tone(pa || A.mus, 'square', NOTE(r + 36 + PHRY[[0, 1, 4, 3, 2, 1, 5, 4][(st / 4 + bar * 2) % 8 | 0]]), t, 0.1, 0.04);
      if (bar % 4 === 3 && st >= 12) { tone(A.mus, 'sine', 100 - (st - 12) * 8, t, 0.18, 0.3, 50); }   // tom fill into the next phrase
      if (st === 0) tone(echo(0.6), 'triangle', NOTE(r + 36 + PHRY[bar % 7]), t, 1.2, 0.07, null, 0.02);
    } },
    shop: { dt: 0.24, fn: (s, st, bar, t, root) => {   // music-box waltz with a warm dorian pad: the merchant's alcove
      const r = root + 12 + [0, 5, 3, 7][bar & 3];
      if (st === 0) { chord([r, r + 3, r + 7], t, 2.6, 0.04, 'triangle', 800); tone(A.mus, 'triangle', NOTE(r - 12), t, 0.4, 0.14); }
      if (st === 6) tone(A.mus, 'triangle', NOTE(r - 5), t, 0.3, 0.1);
      if (st % 2 === 0) pluck(r + 12 + DOR[[0, 2, 4, 2, 1, 3, 5, 4][(st / 2 + bar) % 8]], t, 0.5, 0.075);
      if (st === 3 || st === 9) noise(A.mus, t, 0.03, 0.02, 6000);   // a distant coin tick
    } },
    forge: { dt: 0.2, fn: (s, st, bar, t, root) => {   // low furnace drone, bellows swell and a hammered anvil rhythm
      const r = root - 2;
      if (st === 0) { tone(A.mus, 'sawtooth', NOTE(r - 12), t, 3.2, 0.09, null, 0.5); tone(A.mus, 'sawtooth', NOTE(r - 12) * 1.01, t, 3.2, 0.06, null, 0.5); }
      if (st === 0 && bar % 2 === 0) noise(A.mus, t, 1.6, 0.04, null, 600);
      if ([0, 4, 8, 11].includes(st)) { A.clangAt(t, 0.2 + (st === 0 ? 0.06 : 0), 520 + (st % 3) * 40, true); }
      if (st % 4 === 2) tone(A.mus, 'square', NOTE(r + 12 + MIN[[0, 2, 4, 1][(bar + st / 4 | 0) % 4]]), t, 0.18, 0.05);
      if (st === 6 || st === 14) tone(A.mus, 'sine', 70, t, 0.25, 0.24, 40);
    } },
    king: { dt: 0.4, fn: (s, st, bar, t, root) => {   // stately organ + timpani + a slow horn line
      const r = root + 12 + [0, -2, -4, -5][bar & 3];
      if (st === 0) { chord([r, r + 7, r + 12, r + 15], t, 3.0, 0.05, 'sawtooth', 650); chord([r - 12, r - 5], t, 3.0, 0.06, 'square', 400); }
      if (st === 0 || st === 4) { tone(A.mus, 'sine', 70, t, 0.5, 0.3, 36); noise(A.mus, t, 0.1, 0.04, null, 500); }
      if (st === 2 || st === 5) tone(echo(0.5), 'sawtooth', NOTE(r + 12 + PHRY[(bar * 2 + st) % 7]), t, 0.9, 0.05, null, 0.1);
      if (st === 6) mbell(r + 24, t, 0.04);
    } }
  };
  A.startMusic = () => {
    if (A.playing || !A.ctx) return;
    A.playing = true; A.next = A.ctx.currentTime + 0.15; A.step = 0;
    const sched = () => {
      if (!A.ctx) return;
      while (A.next < A.ctx.currentTime + 0.5) {
        const sc = SCENES[A.scene] || SCENES.hub, st = A.step % 16, bar = Math.floor(A.step / 16) % 8, steps = A.scene === 'hub' || A.scene === 'king' ? 8 : A.scene === 'shop' ? 12 : 16;
        const s = A.step, k = s % steps, b = Math.floor(s / steps) % 8;
        try { sc.fn(s, A.scene === 'wave' || A.scene === 'boss' || A.scene === 'forge' ? st : k, A.scene === 'wave' || A.scene === 'boss' || A.scene === 'forge' ? bar : b, A.next, ROOTS[A.map % 6]); } catch (e) { /* never let a bad note stop the loop */ }
        A.next += sc.dt; A.step++;
      }
    };
    A.timer = setInterval(sched, 110); sched();
  };

  /* ---------- SFX ---------- */
  A.hit = (combo, crit, p) => {
    if (!ok()) return; const t = A.ctx.currentTime; if (t - A.lastHit < 0.03) return; A.lastHit = t;
    const c = Math.min(combo || 0, 63), deg = PENT[c % 5], oct = Math.min(3, Math.floor(c / 5));
    const f = NOTE(52 + deg + oct * 12 + (crit ? 12 : 0)) * (1 + (Math.random() - 0.5) * 0.01), d = pan(p);
    tone(d, crit ? 'sawtooth' : 'square', f, t, crit ? 0.14 : 0.08, crit ? 0.2 : 0.11, f * 0.6);
    noise(d, t, 0.035, crit ? 0.1 : 0.05, 2400); if (crit) tone(d, 'sine', f * 2, t, 0.2, 0.08);
  };
  A.coin = () => {
    if (!ok()) return; const t = A.ctx.currentTime;
    if (t - A.coinT > 0.45) A.coinN = 0; A.coinT = t; A.coinN = Math.min(A.coinN + 1, 20);
    const n = A.coinN, f = NOTE(76 + [0, 2, 4, 7, 9][n % 5] + 12 * Math.floor(n / 5) * 0.5 + Math.floor(n / 5) * 6), d = pan((Math.random() - 0.5) * 0.5);
    tone(d, 'triangle', f, t, 0.13, 0.1); tone(d, 'sine', f * 2.01, t + 0.025, 0.22, 0.06);
  };
  A.burst = () => {
    if (!ok()) return; const t = A.ctx.currentTime;
    tone(pan(-0.8), 'sawtooth', 120, t, 0.35, 0.2, 700); tone(pan(0.8), 'sawtooth', 123, t, 0.35, 0.2, 710);
    tone(pan(-0.5), 'square', NOTE(55), t + 0.3, 0.5, 0.2, NOTE(31)); tone(pan(0.5), 'square', NOTE(62), t + 0.3, 0.5, 0.16, NOTE(38));
    noise(pan(-0.6), t + 0.3, 0.45, 0.16, null, 2400); noise(pan(0.6), t + 0.31, 0.45, 0.16, null, 1800); tone(pan(0), 'sine', 140, t + 0.3, 0.5, 0.35, 28);
  };
  A.circle = () => { if (!ok()) return; const t = A.ctx.currentTime; tone(pan(-0.6), 'triangle', 200, t, 0.5, 0.2, 900); tone(pan(0.6), 'triangle', 205, t, 0.5, 0.2, 920); noise(A.sfxg, t + 0.1, 0.35, 0.1, 1400); tone(pan(0), 'sine', 110, t + 0.35, 0.4, 0.3, 40); };
  A.levelup = () => { if (!ok()) return; const t = A.ctx.currentTime; [0, 4, 7, 12, 16].forEach((n, i) => tone(pan(i % 2 ? 0.5 : -0.5), 'square', NOTE(72 + n), t + i * 0.07, 0.22, 0.13)); };
  A.pick = () => { if (!ok()) return; const t = A.ctx.currentTime; tone(pan(0), 'triangle', NOTE(76), t, 0.12, 0.16); tone(pan(0), 'triangle', NOTE(83), t + 0.07, 0.2, 0.16); };
  A.drop = (r) => { if (!ok()) return; const t = A.ctx.currentTime; const n = [0, 4, 7, 11, 14, 19, 24].slice(0, 2 + (r || 0) + (r >= 5 ? 1 : 0)); n.forEach((x, i) => { tone(pan(0.45 * (i % 2 ? 1 : -1)), 'square', NOTE(76 + x), t + i * 0.085, 0.3, 0.12); tone(pan(0), 'sine', NOTE(64 + x), t + i * 0.085, 0.4, 0.1); }); if (r >= 5) { noise(pan(0), t, 0.6, 0.12, 5000); tone(pan(0), 'sine', 70, t, 0.8, 0.35, 30); } };
  A.hurt = () => { if (!ok()) return; const t = A.ctx.currentTime; tone(pan(0), 'sawtooth', 190, t, 0.16, 0.16, 70); noise(A.sfxg, t, 0.1, 0.1, null, 1200); };
  A.ui = () => { if (!ok()) return; const t = A.ctx.currentTime; tone(pan(0), 'square', 620, t, 0.045, 0.07, 760); };
  A.kill = (big) => { if (!ok()) return; const t = A.ctx.currentTime; noise(pan((Math.random() - 0.5)), t, big ? 0.3 : 0.06, big ? 0.2 : 0.07, big ? null : 3500, big ? 1400 : 0); };
  A.boom = () => { if (!ok()) return; const t = A.ctx.currentTime; noise(A.sfxg, t, 0.6, 0.28, null, 1100); tone(pan(0), 'sine', 150, t, 0.55, 0.32, 32); tone(pan(-0.4), 'sawtooth', 90, t, 0.4, 0.12, 36); tone(pan(0.4), 'sawtooth', 94, t, 0.4, 0.12, 38); };
  A.bell = () => { if (!ok()) return; const t = A.ctx.currentTime; [1, 2.76, 5.4].forEach((m, i) => tone(pan(0), 'sine', 196 * m, t, 1.6 / (i + 1), 0.2 / (i + 1))); };
  A.lose = () => { if (!ok()) return; const t = A.ctx.currentTime; [0, -3, -7, -12].forEach((n, i) => tone(pan(0), 'sawtooth', NOTE(60 + n), t + i * 0.2, 0.5, 0.14)); };
  A.fate = (k) => { if (!ok()) return; const t = A.ctx.currentTime; for (let i = 0; i < 6; i++) tone(pan((i % 2) - 0.5), 'square', NOTE(60 + i * 2), t + i * 0.06, 0.08, 0.08); tone(pan(0), k === 'buff' ? 'sawtooth' : 'triangle', NOTE(k === 'buff' ? 43 : 67), t + 0.4, 0.5, 0.2, k === 'buff' ? NOTE(36) : NOTE(79)); };
  /* boss stinger: a dread horn blast, then the boss track takes over */
  A.bossIntro = () => { A.setScene('boss'); if (!ok()) return; const t = A.ctx.currentTime; tone(pan(-0.3), 'sawtooth', NOTE(31), t, 1.4, 0.26, NOTE(29), 0.25); tone(pan(0.3), 'sawtooth', NOTE(37), t, 1.4, 0.2, NOTE(34), 0.25); noise(A.sfxg, t, 1.0, 0.12, null, 700); };
  /* room / shop / forge / king SFX */
  A.swoosh = (dir) => { if (!ok()) return; const t = A.ctx.currentTime, d = pan(dir === 'l' ? -0.5 : dir === 'r' ? 0.5 : 0), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain(); f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(2600, t + 0.4); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    const n = Math.floor(A.ctx.sampleRate * 0.55), b = A.ctx.createBuffer(1, n, A.ctx.sampleRate), data = b.getChannelData(0); for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1; const s = A.ctx.createBufferSource(); s.buffer = b; s.connect(f); f.connect(g); g.connect(d); s.start(t); tone(d, 'sine', 90, t, 0.45, 0.2, 55); };
  A.buy = () => { if (!ok()) return; const t = A.ctx.currentTime; tone(pan(0.3), 'triangle', NOTE(88), t, 0.12, 0.14); tone(pan(0.3), 'sine', NOTE(100), t, 0.3, 0.07); [0, 1, 2, 3, 4].forEach((i) => tone(pan((i % 2) - 0.5), 'triangle', NOTE(79 + [0, 4, 7, 4, 9][i]), t + 0.08 + i * 0.045, 0.14, 0.09)); noise(A.sfxg, t + 0.05, 0.05, 0.05, 5000); };
  A.stamp = () => { if (!ok()) return; const t = A.ctx.currentTime; tone(pan(0), 'sine', 130, t, 0.2, 0.4, 46); noise(A.sfxg, t, 0.07, 0.18, null, 1400); tone(pan(0), 'triangle', 330, t + 0.02, 0.1, 0.1, 200); };
  A.deny = () => { if (!ok()) return; const t = A.ctx.currentTime; tone(pan(0), 'square', 150, t, 0.12, 0.12, 110); tone(pan(0), 'square', 120, t + 0.1, 0.16, 0.12, 80); };
  A.clangAt = (t, vol, base, music) => { const dest = music ? A.mus : pan((Math.random() - 0.5) * 0.3); vol = vol || 0.2; [1, 2.76, 5.4, 8.9].forEach((m, i) => tone(dest, 'sine', (base || 560) * m, t, 0.9 / (i + 1), vol / (i + 1.3))); noise(dest, t, 0.05, vol * 0.5, 3000); };
  A.clang = () => { if (!ok()) return; A.clangAt(A.ctx.currentTime, 0.26, 480 + Math.random() * 120); };
  A.hammer = () => { if (!ok()) return; const t = A.ctx.currentTime; A.clangAt(t, 0.3, 430 + Math.random() * 80); tone(pan(0), 'sine', 110, t, 0.14, 0.34, 50); for (let i = 0; i < 5; i++) tone(pan((Math.random() - 0.5)), 'square', 2400 + Math.random() * 2400, t + 0.02 + i * 0.025, 0.03, 0.04); };
  A.sizzle = () => { if (!ok()) return; const t = A.ctx.currentTime; noise(A.sfxg, t, 0.7, 0.1, 4200); tone(pan(0), 'sine', 300, t, 0.5, 0.06, 90); };
  A.shimmer = () => { if (!ok()) return; const t = A.ctx.currentTime; for (let i = 0; i < 8; i++) tone(pan((i % 2) - 0.5), 'sine', NOTE(84 + PENT[i % 5] + 12 * (i > 4 ? 1 : 0)), t + i * 0.055, 0.35, 0.07); };
  A.gem = () => { if (!ok()) return; const t = A.ctx.currentTime; [0, 4, 7, 12, 16, 19].forEach((n, i) => { tone(pan((i % 2) - 0.5), 'triangle', NOTE(79 + n), t + i * 0.06, 0.45, 0.1); tone(pan(0), 'sine', NOTE(91 + n), t + i * 0.06, 0.6, 0.04); }); };
  A.fanfare = () => { if (!ok()) return; const t = A.ctx.currentTime, lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.connect(A.sfxg); [[0, 0], [7, 0.12], [12, 0.24], [16, 0.24], [19, 0.24]].forEach((x) => tone(lp, 'sawtooth', NOTE(58 + x[0]), t + x[1], x[1] ? 0.7 : 0.14, 0.12, null, 0.02)); tone(pan(0), 'sine', 65, t, 0.5, 0.3, 40); };
  A.horn = () => { if (!ok()) return; const t = A.ctx.currentTime, lp = A.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.connect(A.sfxg); tone(lp, 'sawtooth', NOTE(40), t, 1.1, 0.2, NOTE(41), 0.2); tone(lp, 'sawtooth', NOTE(47), t + 0.05, 1.0, 0.14, null, 0.2); };
})(window.OB);
