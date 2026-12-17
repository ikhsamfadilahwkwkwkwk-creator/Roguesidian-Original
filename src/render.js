/* Canvas renderer. The arena is drawn 1 sprite-pixel = 1 buffer pixel into an offscreen world buffer, then blitted with nearest-neighbour
   (quarter-step scale, zoomed OUT ~30% for combat). Dark low-contrast floor, warm courtyard lanterns, hard-outlined friendly soldiers, minimal HUD. */
window.OB = window.OB || {};
(function (OB) {
  const U = OB.U, D = OB.D, As = OB.Assets;
  const R = (OB.Render = { s: 3, sBattle: 3, sPrep: 5, cw: 0, ch: 0, W: 0, H: 0, dpr: 1, toasts: [], floors: {}, hudS: 2, wc: null, wx: null, safe: { t: 0, r: 0, b: 0, l: 0 }, banner: null });
  const PULL_BACK = 1.3;   // combat camera pulled back 30% (inspired by 20 Minutes Till Dawn)

  /* 3x5 pixel font */
  const F = { A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4], G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5], I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 2], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7], M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4], Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5], Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7],
    0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [6, 1, 2, 4, 7], 3: [6, 1, 2, 1, 6], 4: [5, 5, 7, 1, 1], 5: [7, 4, 6, 1, 6], 6: [3, 4, 7, 5, 7], 7: [7, 1, 2, 2, 2], 8: [7, 5, 7, 5, 7], 9: [7, 5, 7, 1, 6],
    '+': [0, 2, 7, 2, 0], '-': [0, 0, 7, 0, 0], '/': [1, 1, 2, 4, 4], '!': [2, 2, 2, 0, 2], '.': [0, 0, 0, 0, 2], ':': [0, 2, 0, 2, 0], ' ': [0, 0, 0, 0, 0], '%': [5, 1, 2, 4, 5], '>': [4, 2, 1, 2, 4], '<': [1, 2, 4, 2, 1], '?': [6, 1, 2, 0, 2] };
  R.textW = (s, k) => String(s).length * 4 * k - k;
  R.text = (ctx, str, x, y, k, col, align, shadow) => {
    str = String(str).toUpperCase(); const w = R.textW(str, k);
    let px = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x); y = Math.round(y);
    const draw = (ox, oy, c) => {
      ctx.fillStyle = c; let cx = px;
      for (const ch of str) { const g = F[ch] || F[' ']; for (let r = 0; r < 5; r++) for (let b = 0; b < 3; b++) if (g[r] & (4 >> b)) ctx.fillRect(cx + b * k + ox, y + r * k + oy, k, k); cx += 4 * k; }
    };
    if (shadow !== false) draw(k, k, '#000000'); draw(0, 0, col);
  };

  /* quarter-step scale: arena width in world px = 400 (land) / 250 (portrait) x 1.3 pull-back */
  R.resize = (canvas, cssW, cssH, dpr) => {
    dpr = dpr || 1; R.dpr = dpr;
    canvas.width = Math.max(1, Math.round(cssW * dpr)); canvas.height = Math.max(1, Math.round(cssH * dpr));
    R.cw = canvas.width; R.ch = canvas.height;
    const land = cssW >= cssH, base = land ? 400 : 250, q = (v) => Math.max(1, Math.round(v * 4) / 4);
    R.sBattle = q(R.cw / (base * PULL_BACK)); R.sPrep = q(R.sBattle * 1.55);
    R.hudS = Math.max(2, Math.round(dpr * 1.5));
    R.s = R.sBattle; R.W = Math.ceil(R.cw / R.sBattle) + 8; R.H = Math.ceil(R.ch / R.sBattle) + 8;
    R.W += R.W & 1; R.H += R.H & 1;
    R.floors = {};
  };
  R.arena = () => ({ W: R.W, H: R.H });
  R.setScale = (s) => { R.s = s; };

  /* ---------- baked floor: DARK + low contrast so projectiles / eyes / coins pop ---------- */
  R.bakeFloor = (B) => {
    const W = B.W, H = B.H, stage = B.stage, cx = B.cx, cy = B.cy, key = W + 'x' + H + 's' + stage;
    if (R.floors[key]) return R.floors[key];
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H), d = im.data, t = B.st.tint;
    const rad = Math.max(W, H) * 0.55;
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const tx = Math.floor(px / 16), ty = Math.floor(py / 16), lx = px % 16, ly = py % 16;
      const v = U.hash(tx, ty, stage + 3), n = U.hash(px, py, 9);
      let b = 13 + v * 3 + (n < 0.05 ? 2 : 0) - (n > 0.96 ? 2 : 0);
      if (lx === 0 || ly === 0) b -= 3; else if (lx === 1 || ly === 1) b += 1;
      const dd = Math.hypot((px - cx) / 1.35, (py - cy)) / rad, band = Math.max(0, Math.min(4, Math.floor((1 - dd) * 6)));
      let m = 0.5 + band * 0.1;
      const vg = Math.hypot((px - W / 2) / (W / 2), (py - H / 2) / (H / 2)); m *= 1 - Math.max(0, vg - 0.7) * 0.85;
      const i = (py * W + px) * 4;
      d[i] = Math.min(255, b * m * t[0] * 1.1); d[i + 1] = Math.min(255, b * m * t[1] * 0.95); d[i + 2] = Math.min(255, b * m * t[2] * 1.1); d[i + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    /* per-map hazard props + decor (kept off the castle ring and the screen corners) */
    let placed = 0; x.globalAlpha = 0.7;
    const dm = As.meta['pd' + stage], hm = As.meta['ph' + stage];
    for (let i = 0; i < 70 && placed < 16; i++) {
      const px = Math.floor(U.hash(i, 1, stage + 40) * (W - 24)), py = Math.floor(U.hash(i, 2, stage + 40) * (H - 24));
      if (Math.hypot((px + 8 - cx) / 1.5, py + 8 - cy) < 84 || px < 22 || px > W - 40 || py < 22 || py > H - 40) continue;
      if (B.pillars.some((p) => Math.hypot(p.x - px, p.y - py) < 28)) continue;
      const m = placed % 4 === 3 && stage !== 4 && stage !== 1 ? hm : dm; if (!m || !m.img) continue;
      x.drawImage(m.img, 0, 0, m.w, m.h, px, py, m.w, m.h); placed++;
    }
    x.globalAlpha = 1;
    R.floors = { [key]: c }; return c;
  };

  /* ---------- pixel primitives (world buffer, 1 world px = 1 px) ---------- */
  const rect = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  const disc = (ctx, cx, cy, r, c, a) => { ctx.globalAlpha = a; ctx.fillStyle = c; cx = Math.round(cx); cy = Math.round(cy); for (let y = -r; y <= r; y++) { const hw = Math.floor(Math.sqrt(r * r - y * y)); ctx.fillRect(cx - hw, cy + y, hw * 2 + 1, 1); } ctx.globalAlpha = 1; };
  const ell = (ctx, cx, cy, rx, ry, c, a) => { ctx.globalAlpha = a; ctx.fillStyle = c; cx = Math.round(cx); cy = Math.round(cy); for (let y = -ry; y <= ry; y++) { const hw = Math.floor(rx * Math.sqrt(1 - (y * y) / (ry * ry + 0.01))); ctx.fillRect(cx - hw, cy + y, hw * 2 + 1, 1); } ctx.globalAlpha = 1; };
  const arcPx = (ctx, cx, cy, r, a0, a1, c, thick) => {
    ctx.fillStyle = c; const n = Math.max(12, Math.ceil(Math.abs(a1 - a0) * r * 1.6)), seen = new Set();
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n), px = Math.round(cx + Math.cos(a) * r), py = Math.round(cy + Math.sin(a) * r), k = px * 10007 + py; if (seen.has(k)) continue; seen.add(k); ctx.fillRect(px, py, thick || 1, thick || 1); }
  };
  const line = (ctx, x1, y1, x2, y2, c) => { ctx.fillStyle = c; const n = Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))); for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; ctx.fillRect(Math.round(x1 + (x2 - x1) * t), Math.round(y1 + (y2 - y1) * t), 1, 1); } };
  R.rect = rect; R.disc = disc; R.arcPx = arcPx;
  const add = (ctx, fn) => { ctx.save(); ctx.globalCompositeOperation = 'lighter'; fn(); ctx.restore(); };
  /* lit disc built from 3 quantised bands (reads as pixel light, not a smooth gradient) */
  const lightPool = (ctx, x, y, r, col, a) => add(ctx, () => { disc(ctx, x, y, r, col, a * 0.5); disc(ctx, x, y, Math.round(r * 0.66), col, a * 0.7); disc(ctx, x, y, Math.round(r * 0.36), col, a); });

  const LANTERNS = [[-52, 6], [52, 6], [-30, 36], [30, 36]];
  const BRAZ = [[-60, -4], [-44, 30], [0, 44], [44, 30], [60, -4]];   // one brazier per element: lit by the element's resonance tier

  /* ---------- main draw ---------- */
  /* scratch overlay: tint the whole arena, carve holes with destination-out, then composite (never erases the floor) */
  R.overlay = (ctx, B, fn) => {
    if (!R.ov || R.ov.width !== B.W || R.ov.height !== B.H) { R.ov = document.createElement('canvas'); R.ov.width = B.W; R.ov.height = B.H; R.ovx = R.ov.getContext('2d'); R.ovx.imageSmoothingEnabled = false; }
    R.ovx.clearRect(0, 0, B.W, B.H); fn(R.ovx); ctx.drawImage(R.ov, 0, 0);
  };
  R.ensureWorld = (B) => {
    if (!R.wc || R.wc.width !== B.W || R.wc.height !== B.H) { R.wc = document.createElement('canvas'); R.wc.width = B.W; R.wc.height = B.H; R.wx = R.wc.getContext('2d'); R.wx.imageSmoothingEnabled = false; }
  };
  R.draw = (ctx, B, o) => {
    o = o || {}; ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#07040a'; ctx.fillRect(0, 0, R.cw, R.ch);
    if (!B) return;
    R.ensureWorld(B); const wx = R.wx; wx.imageSmoothingEnabled = false;
    R.drawWorld(wx, B);
    /* blit centred on the castle with the zoom scale; shake in world px */
    const s = R.s, vw = R.cw / s, vh = R.ch / s, shk = B.shake > 0.3 && OB.Save.data.opts.shake !== false ? Math.round(B.shake) : 0, sx = shk ? U.ri(-shk, shk) : 0, sy = shk ? U.ri(-shk, shk) : 0;
    const x0 = B.cx - vw / 2 + sx, y0 = B.cy - vh / 2 + sy;
    ctx.drawImage(R.wc, x0, y0, vw, vh, 0, 0, R.cw, R.ch);
    R.view = { x0, y0, s };
    if (!B.prep) R.drawScreenFx(ctx, B);
    if (!B.prep) R.drawFloats(ctx, B);
    if (!B.prep) drawHUD(ctx, B, o);
  };
  R.toScreen = (wxp, wyp) => ({ x: (wxp - R.view.x0) * R.s, y: (wyp - R.view.y0) * R.s });
  R.toWorld = (px, py, B) => { const s = R.s, vw = R.cw / s, vh = R.ch / s; return { x: px / s + B.cx - vw / 2, y: py / s + B.cy - vh / 2 }; };

  R.drawWorld = (ctx, B) => {
    ctx.clearRect(0, 0, B.W, B.H);
    ctx.drawImage(R.bakeFloor(B), 0, 0);
    const t = B.t, rule = B.st.rule, aura = B.aura ? D.EL[B.aura].c : '#e8b860';
    /* map rule ground layers */
    if (rule === 'water') {
      R.overlay(ctx, B, (o) => {
        o.globalAlpha = 0.26; o.fillStyle = '#14485a'; o.fillRect(0, 0, B.W, B.H); o.globalAlpha = 1; o.globalCompositeOperation = 'destination-out';
        ell(o, B.cx, B.cy, 88, 64, '#000', 1); B.islands.forEach((i) => disc(o, i.x, i.y, i.r, '#000', 1)); o.globalCompositeOperation = 'source-over';
        o.globalAlpha = 0.5; for (let i = 0; i < 34; i++) { const px = (U.hash(i, 1, 7) * B.W + Math.sin(t * 0.5 + i) * 6 + B.W) % B.W, py = U.hash(i, 2, 7) * B.H; if (!B.dry(px, py)) { o.fillStyle = '#7ac8d0'; o.fillRect(Math.round(px), Math.round(py), 3 + (i % 3), 1); } } o.globalAlpha = 1;
      });
      ell(ctx, B.cx, B.cy, 88, 64, '#4a4254', 0.32); B.islands.forEach((i) => disc(ctx, i.x, i.y, i.r, '#4a4254', 0.32));
      ctx.globalAlpha = 0.5; for (let a = 0; a < 6.283; a += 0.06) rect(ctx, B.cx + Math.cos(a) * 88, B.cy + Math.sin(a) * 64, 1, 1, '#a8dce0'); B.islands.forEach((i) => arcPx(ctx, i.x, i.y, i.r, 0, 6.283, '#a8dce0', 1)); ctx.globalAlpha = 1;
    }
    /* diegetic light: warm courtyard lanterns + resonance pool */
    LANTERNS.forEach((l, i) => { const f = 0.85 + 0.15 * Math.sin(t * 7 + i * 2); lightPool(ctx, B.cx + l[0], B.cy + l[1], 28, '#ffa850', 0.045 * f); });
    lightPool(ctx, B.cx, B.cy + 6, 62, aura, 0.03);
    /* objects (chests / shrines) */
    (B.objs || []).forEach((ob) => {
      const col = ob.kind === 'chest' ? '#ff3050' : '#ffd860';
      lightPool(ctx, ob.x, ob.y - 2, 14, col, 0.12 + 0.05 * Math.sin(t * 5));
      As.draw(ctx, ob.kind === 'chest' ? 'pd5' : 'pd0', 0, ob.x, ob.y + 8, { glow: 0.12 * (1 + Math.sin(t * 6)), glowColor: col });
      if (ob.prog > 0) arcPx(ctx, ob.x, ob.y - 2, 13, -Math.PI / 2, -Math.PI / 2 + (ob.prog / ob.need) * 6.283, col, 1);
    });
    /* iron pillars (map 5) / bell frames (map 2) */
    B.pillars.forEach((p) => { As.draw(ctx, 'pd4', 0, p.x, p.y + 10, p.cracked ? { alpha: 0.4 } : {}); if (!p.cracked && p.crack > 0) arcPx(ctx, p.x, p.y - 4, 13, -Math.PI / 2, -Math.PI / 2 + p.crack * 6.283, '#ffd860', 1); if (!p.cracked) { ctx.globalAlpha = 0.18; arcPx(ctx, p.x, p.y + 6, 28, 0, 6.283, '#8a90a8', 1); ctx.globalAlpha = 1; } });
    if (rule === 'bell') { [[-0.38, -0.22], [0.38, 0.2]].forEach((p, i) => As.draw(ctx, 'pd1', 0, B.cx + p[0] * B.W, B.cy + p[1] * B.H + 12, (B.fx.toll > 0 || (B.fx.bell > 0 && Math.floor(t * 4) % 2)) ? { glow: 0.45, glowColor: '#ffd860' } : {})); }
    if (rule === 'revive') B.corpses.forEach((k) => { const a = U.clamp(1 - k.cl * 0.7, 0.2, 1); As.draw(ctx, 'corpse' + B.stage, 0, k.x, k.y + 6, { alpha: a }); if (k.t > k.life - 1) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 24); rect(ctx, k.x - 2, k.y - 2, 1, 1, '#7dff7a'); rect(ctx, k.x + 1, k.y - 2, 1, 1, '#7dff7a'); ctx.globalAlpha = 1; } if (k.cl > 0) arcPx(ctx, k.x, k.y, 8, -Math.PI / 2, -Math.PI / 2 + k.cl * 6.283, '#ffb040', 1); });
    /* ground telegraphs: filled danger circles that tighten before the hit */
    (B.tele || []).forEach((k) => {
      const p = 1 - k.t / k.life, col = k.kind === 'silence' ? '#b07cff' : k.kind === 'meteor' ? '#ff7a3a' : '#ff3a50';
      ctx.globalAlpha = 0.1 + 0.16 * p + 0.06 * Math.sin(t * 20); disc(ctx, k.x, k.y, Math.round(k.r), col, ctx.globalAlpha); ctx.globalAlpha = 0.9; arcPx(ctx, k.x, k.y, Math.round(k.r), 0, 6.283, col, 1); arcPx(ctx, k.x, k.y, Math.max(2, Math.round(k.r * p)), 0, 6.283, '#fff', 1); ctx.globalAlpha = 1;
    });
    /* mythic zones */
    (B.zones || []).forEach((z) => {
      if (z.kind === 'stun') { const f = Math.floor(z.t * 6) % 2; ctx.globalAlpha = 0.16; disc(ctx, z.x, z.y, z.r, '#5ccf6a', 0.16); As.drawC(ctx, 'stun_zone', f, z.x, z.y, (z.r * 2) / 48, Math.min(1, (z.life - z.t) * 2)); }
      else if (z.kind === 'beam') { const a = Math.min(1, (z.life - z.t) * 3); ctx.globalAlpha = a; ctx.save(); ctx.strokeStyle = '#fff4c0'; ctx.lineWidth = z.w; ctx.beginPath(); ctx.moveTo(z.x, z.y); ctx.lineTo(z.x2, z.y2); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = z.w * 0.4; ctx.stroke(); ctx.restore(); ctx.globalAlpha = 1; }
    });
    /* rings (+ elemental AoE VFX sheets for mage blasts) */
    (B.rings || []).forEach((r) => {
      const a = Math.max(0, r.t / r.life); ctx.globalAlpha = Math.min(1, a * 1.4);
      if (r.vfx) { As.drawC(ctx, 'aoe_' + r.vfx, Math.min(4, Math.floor((1 - a) * 5)), r.x, r.y, (r.max * 2) / 38, 1); }
      else if (r.arc != null) arcPx(ctx, r.x, r.y, Math.max(2, r.r), r.arc - 1.1, r.arc + 1.1, r.c, 2); else arcPx(ctx, r.x, r.y, Math.max(2, r.r), 0, 6.283, r.c, r.big ? 2 : 1);
      ctx.globalAlpha = 1;
    });
    /* castle (with tier, 2-frame banner/torch flicker) */
    const ct = B.castle ? B.castle.tier : 1, cf = Math.floor(t * 3) % 2;
    As.draw(ctx, 'castle' + ct, cf, B.cx, B.oy() + OB.CASTLE.h, { glow: B.castle && B.castle.flash > 0 ? 0.4 : 0, glowColor: '#ff3a3a' });
    if (B.castle && B.castle.shield > 0) { ctx.globalAlpha = 0.5; arcPx(ctx, B.cx, B.cy + 2, 38, Math.PI * 0.12, Math.PI * 0.88, '#9fd8ff', 1); arcPx(ctx, B.cx, B.cy + 2, 38, Math.PI * 1.12, Math.PI * 1.88, '#9fd8ff', 1); ctx.globalAlpha = 1; }
    /* diegetic synergy: one resonance brazier per element, flame grows with the tier */
    D.ELEMENTS.forEach((el, i) => {
      const bx = B.cx + BRAZ[i][0], by = B.cy + BRAZ[i][1], tr = B.tier[el] || 0, col = D.EL[el].c;
      rect(ctx, bx - 2, by, 5, 2, '#3a2a30'); rect(ctx, bx - 1, by - 2, 3, 2, '#5a4a50'); rect(ctx, bx, by + 2, 1, 3, '#2a1a20');
      if (tr > 0) { const h = 2 + tr * 2 + (Math.floor(t * 9 + i) % 2); ctx.fillStyle = col; ctx.fillRect(bx - 1, by - 2 - h, 3, h); ctx.fillStyle = '#fff'; ctx.fillRect(bx, by - 2 - Math.max(1, h - 2), 1, Math.max(1, h - 2)); lightPool(ctx, bx, by - 4, 10 + tr * 3, col, 0.1 * tr); }
      else { ctx.globalAlpha = 0.5; rect(ctx, bx, by - 3, 1, 1, col); ctx.globalAlpha = 1; }
    });
    /* soldiers: friendly = bright warm outline + lantern-lit, sorted by depth */
    const us = (B.units || []).filter(Boolean).slice().sort((a, b) => a.y - b.y);
    us.forEach((u) => {
      const st = u.st, el = D.EL[st.el].c, tier = B.tier[st.el] || 0;
      ell(ctx, u.x, u.y, 5, 2, '#000', 0.4);
      ctx.globalAlpha = 0.12 + 0.06 * tier; ell(ctx, u.x, u.y, 6, 2, el, ctx.globalAlpha); ctx.globalAlpha = 1;
    });
    us.forEach((u) => {
      const st = u.st, el = D.EL[st.el].c;
      const fr = u.cast > 0 ? (u.cast > 0.12 && st.type !== 'melee' ? 3 : 2) : (u.walking ? Math.floor(t * 6 + u.i) % 2 : Math.floor(t * 2.2 + u.i) % 2 ? 1 : 0);
      const bob = u.kick > 0 ? -Math.round(u.kick * 1.5) : 0;
      if (st.myth) { ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 4 + u.i); lightPool(ctx, u.x, u.y - 8, 9, el, 0.18); ctx.globalAlpha = 1; }
      As.draw(ctx, 'soldiers', fr, u.x, u.y + bob, { row: st.c.row, flip: u.face < 0, glow: u.off > 0 ? 0 : u.glow * 0.7, glowColor: el, alpha: u.off > 0 ? 0.35 : 1, outline: u.off > 0 ? null : '#ffe2a0' });
      rect(ctx, u.x - 1, u.y + 1, 3, 1, el);
      if (u.off > 0) { ctx.globalAlpha = 0.8; rect(ctx, u.x - 1, u.y - 18, 3, 1, '#b07cff'); As.drawC(ctx, 'stun_stars', Math.floor(t * 8) % 4, u.x, u.y - 15, 1, 1); ctx.globalAlpha = 1; }
    });
    /* enemies */
    const en = (B.enemies || []).slice().sort((a, b) => a.y - b.y);
    en.forEach((e) => {
      if (e.x < -24 || e.x > B.W + 24 || e.y < -24 || e.y > B.H + 24) return;
      const m = As.meta[e.id]; if (!m || !m.img) return;
      const fr = e.boss ? (e.tele > 0 ? 2 : Math.floor(e.anim * 2.2) % 2) : Math.floor(e.anim * 4) % 2;
      const shroud = e.shroud ? 0.14 : 1;
      ell(ctx, e.x, e.y, Math.floor(m.w / 3), e.boss ? 4 : 2, '#000', 0.5);
      if (e.boss && e.enter > 0) { ctx.globalAlpha = 0.5; lightPool(ctx, e.x, e.y - m.h / 2, Math.round(m.w * 0.6), '#ff2850', 0.25); ctx.globalAlpha = 1; }
      As.draw(ctx, e.id, fr, e.x, e.y + 2, { flip: e.face < 0, flash: e.flash > 0, alpha: shroud, glow: e.burnT > 0 ? 0.25 : e.markT > 0 ? 0.2 : e.stunT > 0 ? 0.15 : 0, glowColor: e.burnT > 0 ? '#ff7a3a' : e.stunT > 0 ? '#ffffff' : '#b07cff' });
      /* glowing eyes: bright core + additive halo so foes read in the dark (also while ash-shrouded) */
      if (m.eye && e.flash <= 0) { const ex = e.x + (e.face < 0 ? -(m.eye.x - m.w / 2 + 1) : (m.eye.x - m.w / 2)), ey = e.y + 2 - m.h + m.eye.y + (e.boss ? 0 : Math.floor(e.anim * 4) % 2 ? -1 : 0); add(ctx, () => { disc(ctx, ex, ey, e.boss ? 5 : 3, m.eye.c, e.shroud ? 0.5 : 0.28); disc(ctx, ex, ey, 1, m.eye.c, 0.9); }); }
      if (e.stunT > 0) As.drawC(ctx, 'stun_stars', Math.floor(t * 8) % 4, e.x, e.y - m.h - 2, 1, 1);
      if (e.slowT > 0) rect(ctx, e.x - 2, e.y + 2, 4, 1, '#5ccf6a');
      if (e.armor && !e.boss) rect(ctx, e.x - 3, e.y + 3, 6, 1, '#9aa0b0');
      if ((e.type === 'brute' || e.boss || e.elite || e.armor) && e.hp < e.max && !e.shroud) { const w = Math.round(m.w * (e.boss ? 0.5 : 0.6)); rect(ctx, e.x - w / 2, e.y - m.h - 1, w, 1, '#200'); rect(ctx, e.x - w / 2, e.y - m.h - 1, Math.max(1, Math.round(w * e.hp / e.max)), 1, '#e04050'); }
    });
    /* ash drift (map 4): slow grey flakes + a heavy haze beyond the shroud radius */
    if (rule === 'ash') {
      R.overlay(ctx, B, (o) => {
        o.globalAlpha = 0.2; o.fillStyle = '#74625e'; o.fillRect(0, 0, B.W, B.H); o.globalAlpha = 1; o.globalCompositeOperation = 'destination-out';
        disc(o, B.cx, B.cy, 108, '#000', 0.85); disc(o, B.cursor.x, B.cursor.y, Math.round(B.radius()), '#000', 0.85); o.globalCompositeOperation = 'source-over';
      });
      ctx.globalAlpha = 0.55; for (let i = 0; i < 70; i++) { const px = (U.hash(i, 3, 8) * B.W + t * (8 + (i % 5) * 3)) % B.W, py = (U.hash(i, 4, 8) * B.H + t * (5 + (i % 3) * 2) + Math.sin(t + i) * 4 + B.H) % B.H; rect(ctx, px, py, 1, 1, i % 7 ? '#8a7a7a' : '#ff8040'); } ctx.globalAlpha = 1;
      ctx.globalAlpha = 0.25; arcPx(ctx, B.cx, B.cy, 108, 0, 6.283, '#a89088', 1); ctx.globalAlpha = 1;
    }
    /* beams (lightning) */
    (B.beams || []).forEach((b) => { ctx.globalAlpha = Math.min(1, b.life / b.max * 1.5); const mx = (b.x1 + b.x2) / 2 + U.rand(-3, 3), my = (b.y1 + b.y2) / 2 + U.rand(-3, 3); line(ctx, b.x1, b.y1, mx, my, b.c); line(ctx, mx, my, b.x2, b.y2, b.c); ctx.globalAlpha = 1; });
    /* projectiles: bright cores + additive glow, tails */
    (B.proj || []).forEach((p) => {
      const c = p.hostile ? '#ff4060' : D.EL[p.el].c;
      add(ctx, () => { disc(ctx, p.x, p.y, p.mage ? 5 : 4, c, 0.35); });
      rect(ctx, p.x - 2, p.y - 2, 4, 4, c); rect(ctx, p.x - 1, p.y - 1, 2, 2, '#ffffff');
      if (p.px != null) { ctx.globalAlpha = 0.5; rect(ctx, (p.x + p.px) / 2 - 1, (p.y + p.py) / 2 - 1, 2, 2, c); ctx.globalAlpha = 1; }
    });
    /* coins: bright, with a sparkle trail once magnetised */
    (B.coins || []).forEach((k) => {
      const y = k.y - k.z; if (k.mag) add(ctx, () => disc(ctx, k.x, y, 3, '#ffd860', 0.25));
      rect(ctx, k.x - 1, y - 1, 3, 3, '#7a5214'); rect(ctx, k.x - 1, y - 1, 2, 2, '#ffe070'); rect(ctx, k.x - 1, y - 1, 1, 1, '#ffffff');
      if (k.mag && Math.floor(t * 30 + k.x) % 3 === 0) rect(ctx, k.x + U.ri(-2, 2), y + U.ri(-2, 2), 1, 1, '#fff6c0');
    });
    (B.fly || []).forEach((s) => As.drawC(ctx, 'sigil', 0, s.x, s.y + Math.round(Math.sin(t * 7)), 1, 1));
    /* particles + death shatter */
    (B.parts || []).forEach((p) => { ctx.globalAlpha = Math.min(1, p.life / p.max * 1.6); rect(ctx, p.x, p.y, p.s, p.s, p.c); }); ctx.globalAlpha = 1;
    (B.debris || []).forEach((p) => { ctx.globalAlpha = Math.min(1, p.life / p.max * 1.8); rect(ctx, p.x, p.y, p.s, p.s, p.c); }); ctx.globalAlpha = 1;
    /* cursor + burst arcs (only the unlocked ones exist) */
    if (!B.prep && (B.state === 'fight' || B.state === 'intro')) drawCursor(ctx, B);
  };
  function drawCursor(ctx, B) {
    const c = B.cursor, r = Math.round(B.radius()), col = B.aura ? D.EL[B.aura].c : '#f2c14e', S = B.S;
    disc(ctx, c.x, c.y, r, col, 0.07); disc(ctx, c.x, c.y, Math.round(r * 0.6), col, 0.06);
    arcPx(ctx, c.x, c.y, r, 0, 6.283, col, 1);
    if (c.surge > 0) arcPx(ctx, c.x, c.y, r + 2, 0, 6.283, '#ffffff', 1);
    const pulse = (v) => v >= 1 ? 0.65 + 0.35 * Math.sin(B.t * 12) : 1;
    if (S.hasBurstCircle) { ctx.globalAlpha = 0.3; arcPx(ctx, c.x, c.y, r + 3, 0, 6.283, '#4a3a18', 1); ctx.globalAlpha = 1; if (c.burst > 0.01) { ctx.globalAlpha = pulse(c.burst); arcPx(ctx, c.x, c.y, r + 3, -Math.PI / 2, -Math.PI / 2 + c.burst * 6.283, c.burst >= 1 ? '#fff2a8' : '#f2c14e', c.burst >= 1 ? 2 : 1); ctx.globalAlpha = 1; } }
    if (S.hasBurstTower) { ctx.globalAlpha = 0.3; arcPx(ctx, c.x, c.y, r + 6, 0, 6.283, '#143a44', 1); ctx.globalAlpha = 1; if (c.circle > 0.01) { ctx.globalAlpha = pulse(c.circle); arcPx(ctx, c.x, c.y, r + 6, -Math.PI / 2, -Math.PI / 2 + c.circle * 6.283, c.circle >= 1 ? '#c8f4ff' : '#4fc3e8', c.circle >= 1 ? 2 : 1); ctx.globalAlpha = 1; } }
    rect(ctx, c.x, c.y, 1, 1, '#fff');
  }

  /* ---------- screen-space FX + floating numbers (drawn at screen resolution so they stay crisp) ---------- */
  R.drawScreenFx = (ctx, B) => {
    const cw = R.cw, ch = R.ch;
    const dark = 0.28; const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.38, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(2,0,6,' + dark + ')'); ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
    if (B.fx.hurt > 0.02) { ctx.fillStyle = 'rgba(180,10,30,' + (B.fx.hurt * 0.22) + ')'; ctx.fillRect(0, 0, cw, ch); }
    if (B.fx.boss > 0) { ctx.fillStyle = 'rgba(255,40,80,' + (Math.min(1, B.fx.boss) * 0.18 * (0.6 + 0.4 * Math.sin(B.t * 22))) + ')'; ctx.fillRect(0, 0, cw, ch); }
    if (B.fx.toll > 0) { ctx.fillStyle = 'rgba(255,210,100,' + (B.fx.toll * 0.2) + ')'; ctx.fillRect(0, 0, cw, ch); }
    if (B.fx.bell > 0 && B.st.rule === 'bell') { ctx.fillStyle = 'rgba(255,200,90,' + (0.05 + 0.05 * Math.sin(B.t * 10)) + ')'; ctx.fillRect(0, 0, cw, ch); }
  };
  R.drawFloats = (ctx, B) => {
    (B.floats || []).forEach((f) => {
      const a = Math.min(1, f.life / f.max * 2), p = R.toScreen(f.x, f.y), k = Math.max(2, Math.round(f.k * R.dpr * (f.crit ? 1.15 : 0.9)));
      ctx.globalAlpha = a; R.text(ctx, (f.crit ? '!' : '') + f.txt, p.x, p.y, k, f.c, 'center'); ctx.globalAlpha = 1;
    });
  };

  /* ---------- ultra-minimal combat HUD: thin Citadel HP bar, wave n/N, gold, (DOM pause icon) ---------- */
  function drawHUD(ctx, B, o) {
    const k = R.hudS, cw = R.cw, ch = R.ch, dpr = R.dpr, pad = Math.round(8 * dpr), sf = R.safe || {}, sT = (sf.t || 0) * dpr, sL = (sf.l || 0) * dpr, sR = (sf.r || 0) * dpr;
    const gx = pad + sL, gy = pad + sT;
    ctx.fillStyle = '#7a5214'; ctx.fillRect(gx, gy, 4 * k, 4 * k); ctx.fillStyle = '#ffd860'; ctx.fillRect(gx + k, gy + k, 2 * k, 2 * k);
    R.text(ctx, U.fmt(OB.Save.data.coins), gx + 6 * k, gy - Math.floor(k / 2), k, '#ffd860', 'left');
    R.text(ctx, B.endless ? 'WAVE ' + Math.max(1, B.wave) : Math.max(1, B.wave) + '/' + B.st.waves, cw - pad - sR - 36 * dpr, gy - Math.floor(k / 2), k, '#cdbfd6', 'right');
    const cs = B.castle, bw = Math.min(cw * 0.34, 150 * dpr), bx = (cw - bw) / 2, by = pad + sT + 1, hh = Math.max(2, Math.round(dpr * 2));
    ctx.fillStyle = '#000'; ctx.fillRect(bx - 1, by - 1, bw + 2, hh + 2); ctx.fillStyle = '#3a0c14'; ctx.fillRect(bx, by, bw, hh);
    ctx.fillStyle = cs.hp / cs.max > 0.35 ? '#d83a4a' : '#ff7a3a'; ctx.fillRect(bx, by, Math.round(bw * U.clamp(cs.hp / cs.max, 0, 1)), hh);
    if (cs.shield > 0 && cs.shieldMax > 0) { ctx.fillStyle = '#9fd8ff'; ctx.fillRect(bx, by + hh, Math.round(bw * U.clamp(cs.shield / cs.shieldMax, 0, 1)), Math.max(1, hh >> 1)); }
    const boss = B.enemies.find((e) => e.boss);
    /* elemental resonance pips, tucked to the right of the Citadel HP bar: filled = tier reached, ringed = Overdrive (5/7, 7/7) */
    { const ps = Math.max(2, Math.round(dpr * 2)), px0 = bx + bw + 5 * dpr; D.ELEMENTS.forEach((el, i) => { const tr = B.tier[el] || 0, od = B.od ? B.od[el] : 0, x = Math.round(px0 + i * (ps * 2 + 1)), y = Math.round(by + hh / 2 - ps / 2 - 1);
      ctx.fillStyle = '#000'; ctx.fillRect(x - 1, y - 1, ps + 2, ps + 2); ctx.fillStyle = '#2a2230'; ctx.fillRect(x, y, ps, ps);
      if (tr > 0) { ctx.fillStyle = D.EL[el].c; ctx.globalAlpha = 0.45 + 0.18 * tr; ctx.fillRect(x, y + Math.round(ps * (1 - Math.min(1, tr / 3))), ps, Math.max(1, Math.round(ps * Math.min(1, tr / 3)))); ctx.globalAlpha = 1; }
      if (od > 0) { ctx.strokeStyle = od === 2 ? '#fff' : '#ffe9a0'; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(B.t * 6 + i); ctx.lineWidth = 1; ctx.strokeRect(x - 1.5, y - 1.5, ps + 3, ps + 3); ctx.globalAlpha = 1; } }); }
    /* status strip under the gold counter: active Siege Decree + current Map Rule icons (tap either to peek) */
    R.hudHits = []; { const is = Math.max(1, Math.round(dpr)), sz = 16 * is, sy0 = gy + 7 * k, g = Math.round(3 * dpr), items = [
      { k: 'decree', icon: B.decree ? (B.decree.kind === 'buff' ? 'seal_dark_16' : 'seal_tree_16') : 'seal_light_16', dim: !B.decree },
      { k: 'rule', icon: 'pd' + B.stage, big: true }];
      items.forEach((it, i) => { const x = Math.round(gx + i * (sz + g + 2)), y = sy0, m = As.meta[it.icon]; if (!m || !m.img) return; const sc = it.big ? is * (16 / 24) : is;
        ctx.fillStyle = 'rgba(8,4,12,0.72)'; ctx.fillRect(x - 2, y - 2, sz + 4, sz + 4); ctx.strokeStyle = it.dim ? '#4a4256' : '#c8a040'; ctx.lineWidth = Math.max(1, Math.round(dpr * 0.6)); ctx.strokeRect(x - 1.5, y - 1.5, sz + 3, sz + 3);
        ctx.imageSmoothingEnabled = false; ctx.globalAlpha = it.dim ? 0.5 : 1; ctx.drawImage(m.img, 0, 0, m.w, m.h, x, y, Math.round(m.w * sc), Math.round(m.h * sc)); ctx.globalAlpha = 1;
        R.hudHits.push({ k: it.k, x: x - 4, y: y - 4, w: sz + 8, h: sz + 8 }); });
      if (B.peek && B.peek.t > 0) { const d = B.peek.k === 'decree' ? B.decree : null, title = B.peek.k === 'decree' ? (d ? 'SIEGE DECREE: ' + d.name : 'SIEGE DECREE') : 'MAP RULE: ' + B.st.ruleName, body = B.peek.k === 'decree' ? (d ? d.desc + '  REWARD x' + d.reward : 'NONE ACTIVE. A DECREE IS ROLLED AFTER EACH WAVE.') : B.st.ruleTip;
        const maxW = Math.min(cw * 0.6, 260 * dpr), kk = Math.max(2, k - 1), words = body.split(' '), lines = []; let cur = '';
        words.forEach((w) => { const tt = cur ? cur + ' ' + w : w; if (R.textW(tt, kk) > maxW - 8 * kk && cur) { lines.push(cur); cur = w; } else cur = tt; }); if (cur) lines.push(cur);
        const tw = Math.max(R.textW(title, k), ...lines.map((l) => R.textW(l, kk))) + 8 * kk, hy = 5 * k + 5 * kk, th = hy + lines.length * 7 * kk + 3 * kk, tx = gx, ty = sy0 + sz + 6 * dpr;
        ctx.globalAlpha = Math.min(1, B.peek.t * 3); ctx.fillStyle = 'rgba(10,6,14,0.94)'; ctx.fillRect(tx, ty, tw, th); ctx.strokeStyle = '#c8a040'; ctx.lineWidth = Math.max(1, Math.round(dpr)); ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, th - 1);
        R.text(ctx, title, tx + 4 * kk, ty + 3 * kk, k, B.peek.k === 'decree' && d ? (d.kind === 'buff' ? '#ff8a8a' : '#8aff9a') : '#ffe9a0', 'left'); lines.forEach((l, i) => R.text(ctx, l, tx + 4 * kk, ty + hy + i * 7 * kk, kk, '#cdbfd6', 'left')); ctx.globalAlpha = 1; } }
    /* ornate Boss HP frame (boss_bar_frame.png, integer-scaled) with a plaque nameplate; also used for the Stage I mini-boss */
    if (boss) { const fm = As.meta.boss_bar_frame, pm = As.meta.plaque_landmark, hs = OB.HP_SLOT.boss_bar_frame;
      if (fm && fm.img) { const sc = Math.max(1, Math.floor(Math.min(cw * 0.46, 320 * dpr) / fm.w)), fw = fm.w * sc, fh = fm.h * sc, fx = Math.round((cw - fw) / 2), fy = Math.round(by + hh * 2 + 4 * dpr), ratio = U.clamp(boss.hp / boss.max, 0, 1);
        ctx.imageSmoothingEnabled = false; ctx.drawImage(fm.img, fx, fy, fw, fh);
        const sx = fx + hs.x * sc, sy = fy + hs.y * sc, sw = hs.w * sc, sh = hs.h * sc; ctx.fillStyle = '#12060c'; ctx.fillRect(sx, sy, sw, sh);
        const gr = ctx.createLinearGradient(sx, 0, sx + sw, 0); gr.addColorStop(0, '#7a1230'); gr.addColorStop(1, '#c040e0'); ctx.fillStyle = gr; ctx.fillRect(sx, sy, Math.round(sw * ratio), sh);
        ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(sx, sy, Math.round(sw * ratio), Math.max(1, Math.round(sh * 0.22)));
        if (boss.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(sx, sy, Math.round(sw * ratio), sh); }
        if (pm && pm.img) { const pw = pm.w * sc, ph = pm.h * sc, ppx = Math.round((cw - pw) / 2), ppy = fy + fh - 5 * sc; ctx.drawImage(pm.img, ppx, ppy, pw, ph); R.text(ctx, boss.name || B.st.boss.name, cw / 2, ppy + Math.round((ph - 5 * k) / 2) + k, k, '#ffe9a0', 'center'); }
        else R.text(ctx, boss.name || '', cw / 2, fy + fh + 2 * k, k, '#ffe9a0', 'center'); } }
    /* wave / boss banners (transient) */
    if (B.state === 'intro' || (B.state === 'fight' && B.stateT < 1.6)) {
      const a = B.state === 'intro' ? 1 : U.clamp(1 - (B.stateT - 0.9) / 0.7, 0, 1); ctx.globalAlpha = a;
      R.text(ctx, 'WAVE ' + Math.max(1, B.wave || 1), cw / 2, ch * 0.2, k * 2, '#ffe9a0', 'center');
      if (B.decree && B.state === 'fight') R.text(ctx, (B.decree.kind === 'buff' ? 'ENEMY: ' : 'ENEMY: ') + B.decree.name, cw / 2, ch * 0.2 + 14 * k, k, B.decree.kind === 'buff' ? '#ff8a8a' : '#8aff9a', 'center');
      else if (B.save.heroes.length === 0 && B.save.runs < 1) { R.text(ctx, 'DRAG THE CIRCLE OVER FOES', cw / 2, ch * 0.2 + 14 * k, k, '#cdbfd6', 'center'); }
      ctx.globalAlpha = 1;
    }
    if (boss && boss.enter > 0) { const a = U.clamp(boss.enter / 2.4, 0, 1); ctx.globalAlpha = Math.min(1, a * 1.5); R.text(ctx, boss.name || B.st.boss.name, cw / 2, ch * 0.32, k * 3, '#ff5a78', 'center'); ctx.globalAlpha = 1; }
    const cxp = cw / 2, cyp = ch * 0.76;
    R.toasts = R.toasts.filter((t) => (t.t -= 1 / 60) > 0);
    R.toasts.forEach((t, i) => { const a = U.clamp(t.t / 0.6, 0, 1); ctx.globalAlpha = a; const y = cyp - (2.4 - t.t) * 6 * dpr - i * 9 * k; if (t.card) { const w = R.textW(t.text, k); ctx.fillStyle = '#0c0710'; ctx.fillRect(cxp - w / 2 - 3 * k, y - 2 * k, w + 6 * k, 9 * k); ctx.fillStyle = t.c; ctx.fillRect(cxp - w / 2 - 3 * k, y - 2 * k, w + 6 * k, k); } R.text(ctx, t.text, cxp, y, k, t.c, 'center'); }); ctx.globalAlpha = 1;
    void o;
  }
  /* hit-test for the HUD status strip (device px); returns 'decree' | 'rule' | null */
  R.hudHit = (px, py) => { const h = (R.hudHits || []).find((r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h); return h ? h.k : null; };
  R.toast = (text, c, card) => { R.toasts.push({ text, c: c || '#fff', t: 2.4, card: !!card }); if (R.toasts.length > 4) R.toasts.shift(); };
})(window.OB);
