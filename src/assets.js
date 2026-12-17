/* Asset loader + sprite drawing. The world is drawn 1 sprite-pixel = 1 canvas pixel into a world buffer, then scaled with nearest-neighbour. */
window.OB = window.OB || {};
(function (OB) {
  const As = (OB.Assets = { meta: {}, failed: [], sil: {} });
  As.load = (onProgress) => new Promise((resolve) => {
    const list = OB.ASSET_LIST || []; let done = 0;
    const fin = () => { done++; if (onProgress) onProgress(done / Math.max(1, list.length)); if (done >= list.length) resolve(); };
    if (!list.length) resolve();
    list.forEach((a) => {
      const m = (As.meta[a[0]] = { id: a[0], path: a[1], w: a[2], h: a[3], frames: a[4], eye: a.length > 6 ? { x: a[5], y: a[6], c: a[7] } : null, img: null });
      const im = new Image();
      im.onload = () => { m.img = im; fin(); };
      im.onerror = () => { As.failed.push(a[1]); fin(); };
      im.src = 'assets/' + a[1];
    });
  });
  As.has = (id) => !!(As.meta[id] && As.meta[id].img);
  const sil = (m, row, color) => {
    const key = m.id + '|' + row + '|' + color; let c = As.sil[key]; if (c) return c;
    c = document.createElement('canvas'); c.width = m.w * m.frames; c.height = m.h; const x = c.getContext('2d');
    x.drawImage(m.img, 0, row * m.h, c.width, m.h, 0, 0, c.width, m.h); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    return (As.sil[key] = c);
  };
  /* bottom-centre anchor (wx, wy). o: flip, row (sheet row), alpha, flash (pure white), glow+glowColor (additive tint), outline (colour: crisp 1px rim, used on friendly soldiers) */
  As.draw = (ctx, id, f, wx, wy, o) => {
    const m = As.meta[id]; if (!m || !m.img) return; o = o || {};
    const fr = Math.min(f | 0, m.frames - 1), w = m.w, h = m.h, row = o.row || 0, sx = fr * w, sy = row * h;
    const dx = Math.round(wx - w / 2), dy = Math.round(wy - h);
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.flip) { ctx.translate(dx * 2 + w, 0); ctx.scale(-1, 1); }
    if (o.outline) { const s = sil(m, row, o.outline); [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach((d) => ctx.drawImage(s, sx, 0, w, h, dx + d[0], dy + d[1], w, h)); }
    ctx.drawImage(m.img, sx, sy, w, h, dx, dy, w, h);
    if (o.flash) { ctx.globalAlpha = 1; ctx.drawImage(sil(m, row, '#ffffff'), sx, 0, w, h, dx, dy, w, h); }
    else if (o.glow) { ctx.globalAlpha = o.glow; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(sil(m, row, o.glowColor || '#ffffff'), sx, 0, w, h, dx, dy, w, h); }
    ctx.restore();
  };
  /* scaled sprite centred on (cx, cy): VFX / props */
  As.drawC = (ctx, id, f, cx, cy, scale, alpha) => {
    const m = As.meta[id]; if (!m || !m.img) return; const fr = Math.min(f | 0, m.frames - 1), s = scale || 1;
    ctx.save(); ctx.globalAlpha = alpha == null ? 1 : alpha; ctx.drawImage(m.img, fr * m.w, 0, m.w, m.h, Math.round(cx - m.w * s / 2), Math.round(cy - m.h * s / 2), Math.round(m.w * s), Math.round(m.h * s)); ctx.restore();
  };
})(window.OB);
