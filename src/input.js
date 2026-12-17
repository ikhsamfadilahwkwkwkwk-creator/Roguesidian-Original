/* Pointer / keyboard input. Touch supports a vertical offset (finger below the circle) or direct touch; double-tap (<=320ms) / right-click / Space = BURST (only once unlocked in the skill tree). */
window.OB = window.OB || {};
(function (OB) {
  const I = (OB.Input = { lastTap: 0, lastX: 0, lastY: 0, offsetCss: 46 });
  I.init = (canvas, game) => {
    const R = OB.Render;
    const toWorld = (ev) => {
      const B = game.battle; if (!B) return null;
      const rect = canvas.getBoundingClientRect(), d = R.dpr, px = (ev.clientX - rect.left) * d; let py = (ev.clientY - rect.top) * d;
      if (ev.pointerType === 'touch' && OB.Save.data.opts.touch === 'offset') py -= I.offsetCss * d;
      return R.toWorld(px, py, B);
    };
    const live = () => game.mode === 'battle' && game.battle && (game.battle.state === 'fight' || game.battle.state === 'intro');
    canvas.addEventListener('pointerdown', (ev) => {
      OB.Audio.init(); if (!live()) return;
      { const rc = canvas.getBoundingClientRect(), hk = R.hudHit((ev.clientX - rc.left) * R.dpr, (ev.clientY - rc.top) * R.dpr);   // tap-to-peek: status strip never moves the circle
        if (hk) { const B = game.battle; B.peek = B.peek && B.peek.k === hk && B.peek.t > 0 ? null : { k: hk, t: 5 }; OB.Audio.ui(); return; } }
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      if (ev.button === 2) { game.battle.burst(); return; }
      const now = performance.now();
      if (now - I.lastTap <= 320 && Math.hypot(ev.clientX - I.lastX, ev.clientY - I.lastY) < 60) { game.battle.burst(); I.lastTap = 0; }
      else I.lastTap = now;
      I.lastX = ev.clientX; I.lastY = ev.clientY;
      const w = toWorld(ev); if (w) game.battle.moveCursor(w.x, w.y);
    });
    canvas.addEventListener('pointermove', (ev) => { if (!live()) return; if (ev.pointerType === 'mouse' || ev.buttons) { const w = toWorld(ev); if (w) game.battle.moveCursor(w.x, w.y); } });
    canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
    window.addEventListener('keydown', (ev) => {
      if (ev.code === 'Space') { ev.preventDefault(); if (live()) game.battle.burst(); }
      if (ev.code === 'Escape' || ev.code === 'KeyP') { if (game.mode === 'battle') game.pause(); else if (game.mode === 'paused') game.resume(); }
    });
  };
})(window.OB);
