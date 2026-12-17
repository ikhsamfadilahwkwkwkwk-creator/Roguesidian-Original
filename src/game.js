/* Bootstrap + main loop + screen flow (prep -> battle -> fate roll -> result). Full edge-to-edge canvas; HUD respects safe-area / cutout insets. */
window.OB = window.OB || {};
(function (OB) {
  const D = OB.D, U = OB.U, R = OB.Render, Save = OB.Save;
  const G = (OB.game = { mode: 'boot', battle: null, last: 0, zoom: null, errors: [] });
  const $ = (s) => document.querySelector(s);
  const TIPS = ['DRAG THE GOLDEN CIRCLE OVER FOES TO CRUSH THEM.', 'ELEMENT RESONANCE: 2 / 3 / 4 MATCHING SOLDIERS LIGHT THE BRAZIERS.', 'MELEE GUARDS THE WALLS. RANGED AND MAGES HOLD THE BATTLEMENTS.', 'EVERY MAP BENDS THE RULES IN THE ENEMY\'S FAVOUR.', 'THE FATE ROLL HURTS OR HELPS THE ENEMY: RISK PAYS BETTER.', 'LOCK FAVOURITE SOLDIERS SO SALVAGE CAN NEVER TOUCH THEM.', 'THE BURST ARCS ARE EARNED DEEP IN THE SKILL TREE.', 'MYTHICAL SOLDIERS BREAK THE RULES. FEED THEM SIGILS.'];
  let canvas, ctx, UIm;
  const UI = () => OB.UI;

  /* safe-area insets: CSS env() (browsers / iOS) merged with the insets the Android shell pushes in via __setInsets */
  G.readSafe = () => {
    const p = $('#safeprobe'), cs = p ? getComputedStyle(p) : null, f = (v) => parseFloat(v) || 0, n = OB.insets || { t: 0, r: 0, b: 0, l: 0 };
    R.safe = cs ? { t: Math.max(f(cs.paddingTop), n.t), r: Math.max(f(cs.paddingRight), n.r), b: Math.max(f(cs.paddingBottom), n.b), l: Math.max(f(cs.paddingLeft), n.l) } : n;
    const de = document.documentElement.style; de.setProperty('--sat', R.safe.t + 'px'); de.setProperty('--sar', R.safe.r + 'px'); de.setProperty('--sab', R.safe.b + 'px'); de.setProperty('--sal', R.safe.l + 'px');
  };
  window.__setInsets = (t, r, b, l) => { OB.insets = { t: +t || 0, r: +r || 0, b: +b || 0, l: +l || 0 }; G.readSafe(); };

  G.fit = () => {
    const w = window.innerWidth, h = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    G.readSafe(); R.resize(canvas, w, h, dpr); ctx = canvas.getContext('2d'); ctx.imageSmoothingEnabled = false;
    if (G.mode === 'prep' || G.mode === 'boot') { G.rebuildPrep(); }
    else if (G.battle) { R.setScale(G.zoom ? R.s : R.sBattle); }
    OB.Tree && OB.Tree.open && OB.Tree.layout();
  };
  G.rebuildPrep = () => {
    if (G.mode !== 'prep' && G.mode !== 'boot') return;
    R.setScale(R.sPrep); G.battle = new OB.Battle(Save.data, Save.data.endlessSel ? D.STAGES.length - 1 : Save.data.stage, R.W, R.H, { prep: true, endless: !!Save.data.endlessSel }); OB.Audio.setMap(Save.data.stage);
  };
  G.toPrep = () => {
    G.mode = 'prep'; G.zoom = null; UI().hideAll(); R.toasts.length = 0; G.rebuildPrep(); UI().refreshPrep(); UI().show('#prep'); OB.Audio.ui(); OB.Audio.setScene('hub'); OB.Audio.setIntensity(0);
  };
  G.startRun = () => {
    if (G.mode !== 'prep') return;
    OB.Audio.init(); UI().hideAll(); OB.Audio.setMap(Save.data.stage);
    if (OB.Rooms && OB.Rooms.cur) return;
    const endless = !!Save.data.endlessSel && OB.Meta.endlessUnlocked(Save.data);
    G.battle = new OB.Battle(Save.data, endless ? D.STAGES.length - 1 : Save.data.stage, R.W, R.H, { endless });
    G.mode = 'battle'; G.zoom = { t: 0, from: R.sPrep, to: R.sBattle };   // smooth pull-back to the wide combat camera
    R.setScale(R.sPrep); UI().show('#btn-pause'); OB.Audio.setScene('wave'); OB.Audio.setIntensity(0.1);
  };
  G.pause = () => { if (G.mode !== 'battle' || !G.battle) return; if (G.battle.state !== 'fight' && G.battle.state !== 'intro') return; G.mode = 'paused'; UI().showPause(); };
  G.resume = () => { if (G.mode !== 'paused') return; UI().hide('#pause'); G.mode = 'battle'; };
  G.decreeAccepted = (d) => { G.battle.setDecree(d); G.battle.nextWave(); G.mode = 'battle'; };

  G.finish = (kind) => {
    const B = G.battle, s = Save.data, st = B.st, M = OB.Meta; let crown = 0, unlock = 0, league = 0, lgCrowns = 0, newBest = false;
    const gearBefore = Object.keys(s.seen).length;
    s.runs++;
    if (B.endless) {
      const w = Math.max(0, B.wave - (kind === 'defeat' ? 1 : 0)), rw = M.endlessReward(s, w); newBest = rw.newBest; league = rw.league; lgCrowns = rw.crowns;
      s.endless.best = Math.max(s.endless.best, w); s.endless.league = Math.max(s.endless.league, league); s.endless.runs++; s.crowns += lgCrowns; s.shards += rw.shards; B.run.shards += rw.shards;
    } else {
      s.best[B.stage] = Math.max(s.best[B.stage] || 0, kind === 'victory' ? st.waves : Math.max(0, B.wave - 1));
      if (kind === 'victory') { crown = 1; s.crowns++; if (s.unlocked < D.STAGES.length && B.stage + 1 >= s.unlocked) { s.unlocked = B.stage + 2; unlock = B.stage + 2; } }
    }
    Save.save(true); OB.Audio.setScene('hub'); OB.Audio.setIntensity(0);
    G.mode = 'result'; UI().showResult({ kind, endless: B.endless, wave: B.endless ? Math.max(0, B.wave - (kind === 'defeat' ? 1 : 0)) : B.wave, max: st.waves, kills: B.run.kills, coins: B.run.coins, shards: B.run.shards, sigils: B.run.sigils, cards: B.run.cards, crown, unlock, league, lgCrowns, newBest, dmgBy: B.run.dmgBy, killsBy: B.run.killsBy, unlocked: B.run.unlocked, trophies: B.run.trophies, miniCrown: B.run.crownsWon, newGear: Object.keys(s.seen).length > gearBefore ? (Object.keys(s.seen).length - gearBefore) + ' HOARD ENTRIES' : '' });
  };

  G.drain = () => {
    const B = G.battle; if (!B) return;
    while (B.ev.length) {
      const e = B.ev.shift();
      if (e.t === 'card') { R.toast((e.name + ' LV' + e.lvl).toUpperCase() + (e.slot >= 0 ? ' >' + (e.slot + 1) : ''), D.RCOL[e.rarity], true); }
      else if (e.t === 'myth') { R.toast('MYTHICAL! ASCENSION MENU UNLOCKED', '#ff5a78', true); }
      else if (e.t === 'toast') R.toast(e.text, e.c);
      else if (e.t === 'boss') R.toast('BOSS: ' + e.name, '#e0c0ff', true);
      else if (e.t === 'clear') { if (G.battle.wave >= 1) OB.Audio.setIntensity(Math.min(1, (G.battle.wave + 1) / (G.battle.endless ? 25 : G.battle.st.waves))); G.mode = 'fate'; UI().showFate(e.wave, e.shards); }
      else if (e.t === 'end') { G.finish(e.kind); }
    }
  };

  G.frame = (now) => {
    requestAnimationFrame(G.frame);
    try {
      const dt = Math.min(0.05, (now - G.last) / 1000 || 0.016); G.last = now;
      if (G.mode === 'boot') return;
      const B = G.battle;
      if (G.mode === 'battle' && B) {
        if (G.zoom) { G.zoom.t += dt; const k = Math.min(1, G.zoom.t / 0.9), e = 1 - Math.pow(1 - k, 3); R.setScale(U.lerp(G.zoom.from, G.zoom.to, e)); if (k >= 1) { G.zoom = null; R.setScale(R.sBattle); } }
        B.update(dt); G.drain();
      } else if (B) { B.update(G.mode === 'paused' || G.mode === 'fate' ? 0 : dt * 0.6); }
      if (B) R.draw(ctx, B, {});
    } catch (err) { G.errors.push(String(err && err.stack || err)); if (G.errors.length < 4) console.error(err); }
  };

  G.boot = async () => {
    canvas = $('#game'); Save.load(); { const o = Save.data.opts; OB.Audio.on = o.sound; OB.Audio.musicOn = o.music; OB.Audio.sfxOn = o.sfx; }
    const tip = $('#boot-tip'); let ti = Math.floor(Math.random() * TIPS.length); if (tip) { tip.textContent = TIPS[ti]; G.tipT = setInterval(() => { ti = (ti + 1) % TIPS.length; tip.textContent = TIPS[ti]; }, 2200); }
    G.fit(); OB.UI.init(G); OB.Input.init(canvas, G);
    const t0 = performance.now();
    await OB.Assets.load((p) => { const i = $('#boot-bar i'); if (i) i.style.width = Math.round(p * 100) + '%'; });
    if (OB.Assets.failed.length) console.warn('assets failed', OB.Assets.failed);
    const wait = Math.max(0, 1500 - (performance.now() - t0)); await new Promise((r) => setTimeout(r, wait));   // let the torch-and-citadel loader breathe
    clearInterval(G.tipT); $('#boot').classList.add('out'); setTimeout(() => { $('#boot').hidden = true; }, 450);
    G.mode = 'prep'; G.toPrep();
    window.addEventListener('resize', () => { clearTimeout(G._rt); G._rt = setTimeout(G.fit, 120); });
    window.addEventListener('orientationchange', () => setTimeout(G.fit, 200));
    document.addEventListener('visibilitychange', () => { if (document.hidden) { Save.save(true); G.pause(); } });
    window.addEventListener('pagehide', () => Save.save(true));
    document.addEventListener('pointerdown', () => OB.Audio.init(), { once: false });
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
    requestAnimationFrame(G.frame);
  };
  /* test/debug helpers (used by tools/verify.py) */
  G.debug = () => ({ room: OB.Rooms && OB.Rooms.cur, maxWave: Save.data.maxWave, mode: G.mode, wave: G.battle && G.battle.wave, state: G.battle && G.battle.state, heroes: Save.data.heroes.length, slots: Save.data.slots.slice(), s: R.s, W: R.W, H: R.H, enemies: G.battle && G.battle.enemies.length, failed: OB.Assets.failed.slice(), errors: G.errors.slice(), coins: Save.data.coins, prepHidden: $('#prep').hidden, safe: R.safe });
  window.addEventListener('error', (e) => G.errors.push(String(e.message)));
  window.addEventListener('DOMContentLoaded', G.boot);
  void UIm;
})(window.OB);
