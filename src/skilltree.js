/* Skill tree: pannable orthogonal tree on a canvas, unique 16x16 pixel icon per node, cost beside each node, detail panel pinned below the canvas. */
window.OB = window.OB || {};
(function (OB) {
  const D = OB.D, U = OB.U, R = OB.Render;
  const T = (OB.Tree = { sel: null, px: 0, py: 0, ready: false, frames: {}, icons: {}, SP: 58, NS: 48 });
  const FR = { A: 'A_tower', B: 'B_coins', C: 'C_damage', D: 'D_soldiers', E: 'E_cursor', F: 'F_synergy', K: 'B_coins' };   // KING branch borrows the gold frame
  const shade = (hex, k) => { const c = U.hex2rgb(hex).map((v) => Math.max(0, Math.min(255, Math.round(v * k)))); return 'rgb(' + c.join(',') + ')'; };
  /* 16x16 icon: 8x8 glyph doubled, '#'=light '+'=mid */
  T.icon = (id) => {
    if (T.icons[id]) return T.icons[id];
    const n = D.NODE[id], gl = D.GLYPH[id], c = document.createElement('canvas'); c.width = 16; c.height = 16; const x = c.getContext('2d'), col = D.BRANCH[n.br].c;
    gl.forEach((row, y) => [...row].forEach((ch, xx) => { if (ch === '.') return; x.fillStyle = ch === '#' ? shade(col, 1.25) : shade(col, 0.7); x.fillRect(xx * 2, y * 2, 2, 2); }));
    T.icons[id] = c; return c;
  };
  T.load = () => {
    Object.keys(FR).forEach((b) => ['square', 'diamond'].forEach((s) => { const im = new Image(); im.src = 'assets/skill_tree/nodes/' + s + '_' + FR[b] + '.png'; T.frames[s + b] = im; }));
    T.ready = true;
  };
  T.init = (canvas, detail, onChange) => {
    T.cv = canvas; T.ctx = canvas.getContext('2d'); T.detail = detail; T.onChange = onChange; T.load();
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, px: T.px, py: T.py, moved: false }; try { canvas.setPointerCapture(e.pointerId); } catch (er) {} });
    canvas.addEventListener('pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 6) drag.moved = true; if (drag.moved) { T.px = drag.px + dx; T.py = drag.py + dy; T.clampPan(); T.draw(); } });
    canvas.addEventListener('pointerup', (e) => {
      if (drag && !drag.moved) { const r = canvas.getBoundingClientRect(), hit = T.hit(e.clientX - r.left, e.clientY - r.top); if (hit) { T.sel = hit.id; OB.Audio.ui(); T.renderDetail(); T.draw(); } }
      drag = null;
    });
    window.addEventListener('resize', () => { if (T.open) T.layout(); });
    T.detail.addEventListener('click', (e) => { if (e.target.closest('[data-act="upgrade"]')) T.buy(); });
  };
  T.pos = (n) => ({ x: T.w / 2 + T.px + n.gx * T.SP, y: T.h / 2 + T.py + n.gy * T.SP });
  T.clampPan = () => { const ex = 4 * T.SP + 40, ey = 4 * T.SP + 40; T.px = U.clamp(T.px, -ex + T.w * 0.3 - 0, ex - T.w * 0.3 + 0); T.py = U.clamp(T.py, -ey + T.h * 0.3, ey - T.h * 0.3); };
  T.hit = (x, y) => D.NODES.find((n) => { const p = T.pos(n); return Math.abs(x - p.x) < T.NS / 2 + 4 && Math.abs(y - p.y) < T.NS / 2 + 4; });
  T.layout = () => {
    const c = T.cv, r = c.getBoundingClientRect(), d = window.devicePixelRatio || 1; T.dpr = d; T.w = r.width; T.h = r.height;
    c.width = Math.max(1, Math.round(r.width * d)); c.height = Math.max(1, Math.round(r.height * d)); T.draw();
  };
  T.show = () => { T.open = true; if (!T.sel) T.sel = 'C1'; T.px = 0; T.py = 0; requestAnimationFrame(() => { T.layout(); T.renderDetail(); }); };
  T.center = () => { T.px = 0; T.py = 0; T.draw(); };
  T.lvl = (id) => D.lvl(OB.Save.data.skills, id);
  /* the KING branch stays sealed until the King unlocks at Wave 3 (a locked padlock node, same as any unreachable node) */
  T.kingLocked = (n) => n.br === 'K' && !OB.Meta.unlocked(OB.Save.data, 'king');
  T.unlocked = (n) => !T.kingLocked(n) && (!n.parent || T.lvl(n.parent) >= 1);
  T.fmt = (n, lv) => { const v = n.per * lv; const s = n.unit === '%' ? Math.round(v * 100) + '%' : n.unit === 'hp/s' ? v.toFixed(1) + '/s' : n.unit === 'dps' ? v.toFixed(0) + '/s' : n.id === 'F3' ? '+' + Math.floor(v + 0.001) : n.unit === 'px' ? Math.round(v) + 'px' : Math.round(v); return '+' + String(s).replace('+', ''); };
  T.draw = () => {
    if (!T.ctx || !T.w) return; const x = T.ctx, d = T.dpr || 1, sv = OB.Save.data;
    x.setTransform(d, 0, 0, d, 0, 0); x.imageSmoothingEnabled = false; x.fillStyle = '#0b060d'; x.fillRect(0, 0, T.w, T.h);
    /* subtle grid */
    x.fillStyle = '#150c15'; for (let gx = Math.round((T.px % 29) - 29); gx < T.w; gx += 29) for (let gy = Math.round((T.py % 29) - 29); gy < T.h; gy += 29) x.fillRect(gx, gy, 2, 2);
    const root = { x: T.w / 2 + T.px, y: T.h / 2 + T.py };
    /* orthogonal 90-degree connectors */
    const edge = (a, b, on) => { x.fillStyle = on ? '#f2c14e' : '#3a2a3a'; const x1 = Math.round(a.x), y1 = Math.round(a.y), x2 = Math.round(b.x), y2 = Math.round(b.y), t = on ? 3 : 2; x.fillRect(Math.min(x1, x2) - 1, y1 - 1, Math.abs(x2 - x1) + t, t); x.fillRect(x2 - 1, Math.min(y1, y2) - 1, t, Math.abs(y2 - y1) + t); };
    D.NODES.forEach((n) => { const p = T.pos(n), par = n.parent ? T.pos(D.NODE[n.parent]) : root; edge(par, p, T.lvl(n.id) > 0); });
    /* root core */
    x.fillStyle = '#000'; x.fillRect(root.x - 11, root.y - 11, 22, 22); x.fillStyle = '#f2c14e'; x.fillRect(root.x - 9, root.y - 9, 18, 18); x.fillStyle = '#2a1608'; x.fillRect(root.x - 6, root.y - 6, 12, 12); x.fillStyle = '#f2c14e'; x.fillRect(root.x - 2, root.y - 2, 4, 4);
    D.NODES.forEach((n) => {
      const p = T.pos(n), lv = T.lvl(n.id), ok = T.unlocked(n), ns = T.NS, fx = Math.round(p.x - ns / 2), fy = Math.round(p.y - ns / 2);
      if (fx > T.w || fx + ns < 0 || fy > T.h || fy + ns < 0) return;
      const fr = T.frames[(n.key ? 'diamond' : 'square') + n.br];
      x.globalAlpha = ok ? 1 : 0.4;
      x.fillStyle = '#120a12'; x.fillRect(fx + 2, fy + 2, ns - 4, ns - 4);
      if (fr && fr.complete) x.drawImage(fr, fx, fy, ns, ns);
      const ic = T.icon(n.id), sc = n.key ? 1.5 : 2, isz = Math.round(16 * sc); x.drawImage(ic, Math.round(p.x - isz / 2), Math.round(p.y - isz / 2 - 3), isz, isz);
      if (T.sel === n.id) { x.strokeStyle = '#fff'; x.lineWidth = 2; x.strokeRect(fx - 2, fy - 2, ns + 4, ns + 4); }
      /* 5-pip tier bar inside the frame (never collides with connectors) */
      for (let i = 0; i < 5; i++) { x.fillStyle = i < lv ? '#ffe9a0' : '#3a2a3a'; x.fillRect(Math.round(p.x - 14 + i * 6), Math.round(p.y + ns / 2 - 9), 4, 3); }
      x.globalAlpha = 1;
      if (n.unlock && lv === 0 && ok) { x.fillStyle = 'rgba(8,4,12,0.55)'; x.fillRect(fx + 2, fy + 2, ns - 4, ns - 4); x.fillStyle = '#c8b070'; x.fillRect(Math.round(p.x - 5), Math.round(p.y - 2), 10, 8); x.fillStyle = '#2a1a10'; x.fillRect(Math.round(p.x - 1), Math.round(p.y + 1), 2, 3); x.fillStyle = '#c8b070'; x.fillRect(Math.round(p.x - 3), Math.round(p.y - 7), 2, 6); x.fillRect(Math.round(p.x + 1), Math.round(p.y - 7), 2, 6); x.fillRect(Math.round(p.x - 3), Math.round(p.y - 8), 6, 2); }
      if (!ok) { x.fillStyle = '#9a8aa0'; x.fillRect(Math.round(p.x - 3), Math.round(p.y - 3), 6, 5); x.fillRect(Math.round(p.x - 2), Math.round(p.y - 6), 2, 3); x.fillRect(Math.round(p.x + 1), Math.round(p.y - 6), 1, 3); }
      /* cost beside the node on a side without a connector */
      if (lv < n.max && ok) {
        const u = { r: 0, l: 0, t: 0, b: 0 }, mk = (dx, dy) => { if (dx > 0) u.r = 1; if (dx < 0) u.l = 1; if (dy > 0) u.b = 1; if (dy < 0) u.t = 1; };
        const par = n.parent ? D.NODE[n.parent] : { gx: 0, gy: 0 }; mk(par.gx - n.gx, par.gy - n.gy);
        D.NODES.forEach((c) => { if (c.parent === n.id) mk(c.gx - n.gx, c.gy - n.gy); });
        const cost = D.nodeCost(n, lv), can = sv.coins >= cost, txt = U.fmt(cost), tw = R.textW(txt, 2), col = can ? '#ffd860' : '#b0707a';
        let lx, ly;
        if (!u.r) { lx = p.x + ns / 2 + 5; ly = p.y - 5; } else if (!u.l) { lx = p.x - ns / 2 - 5 - tw - 8; ly = p.y - 5; } else { lx = p.x - (tw + 8) / 2; ly = p.y - ns / 2 - 12; }
        x.fillStyle = '#7a5214'; x.fillRect(Math.round(lx), Math.round(ly), 5, 5); x.fillStyle = '#ffd860'; x.fillRect(Math.round(lx) + 1, Math.round(ly) + 1, 3, 3);
        R.text(x, txt, Math.round(lx) + 8, Math.round(ly), 2, col, 'left');
      } else if (lv >= n.max) R.text(x, n.unlock ? 'OPEN' : 'MAX', Math.round(p.x), Math.round(p.y + ns / 2 + 3), 2, '#ffe9a0', 'center');
    });
  };
  T.renderDetail = () => {
    const n = D.NODE[T.sel || 'C1'], lv = T.lvl(n.id), ok = T.unlocked(n), sv = OB.Save.data, cost = D.nodeCost(n, lv), crown = D.nodeCrown(n, lv);
    const now = lv ? T.fmt(n, lv) : '+0', nxt = lv < n.max ? T.fmt(n, lv + 1) : 'MAX';
    const canBuy = ok && lv < n.max && sv.coins >= cost && sv.crowns >= crown;
    T.detail.innerHTML = '<div class="tx"><b>' + n.name + ' LV ' + lv + '/' + n.max + '</b><br><span>' + n.desc + ': ' + now + ' &gt; ' + nxt + (ok ? '' : T.kingLocked(n) ? ' (' + OB.Meta.gateText('king') + ')' : ' (LOCKED: UPGRADE ' + D.NODE[n.parent].name + ')') + (n.unlock && !lv ? ' (NOT ACTIVE UNTIL BOUGHT)' : '') + '</span></div>' +
      '<button class="btn' + (canBuy ? '' : '') + '" data-act="upgrade"' + (canBuy ? '' : ' disabled') + '>' + (lv >= n.max ? (n.unlock ? 'UNLOCKED' : 'MAXED') : 'UPGRADE ' + cost + (crown ? ' + ' + crown + 'C' : '')) + '</button>';
  };
  T.buy = () => {
    const n = D.NODE[T.sel]; if (!n) return; const sv = OB.Save.data, lv = T.lvl(n.id), cost = D.nodeCost(n, lv), crown = D.nodeCrown(n, lv);
    if (lv >= n.max || !T.unlocked(n) || sv.coins < cost || sv.crowns < crown) return;
    sv.coins -= cost; sv.crowns -= crown; sv.skills[n.id] = lv + 1; OB.Save.save(true); OB.Audio.levelup(); T.renderDetail(); T.draw(); if (T.onChange) T.onChange();
  };
})(window.OB);
