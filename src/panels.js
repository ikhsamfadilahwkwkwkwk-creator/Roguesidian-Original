/* The Hoard (210 soldier pedestals + boss trophies), the Bestiary, and Settings (audio / aiming / shake / save backup / protected reset). */
window.OB = window.OB || {};
(function (OB) {
  const D = OB.D, U = OB.U, Save = OB.Save, M = OB.Meta;
  const $ = (s) => document.querySelector(s);
  const P = (OB.Panels = { rarity: 'all' });
  const UIx = () => OB.UI;

  /* ---------- THE HOARD ---------- */
  P.openHoard = () => { UIx().show('#hoard'); P.renderHoard(); OB.Audio.ui(); };
  P.renderHoard = () => {
    const s = Save.data, n = M.hoardCount(s), hs = M.hoardStats(s), tc = Object.keys(s.trophies).length;
    $('#hd-top').innerHTML = '<span><b style="color:#ffe9a0">' + n + '/' + D.UNITS.length + '</b> SOLDIERS COLLECTED</span><span><b style="color:#ffe9a0">' + tc + '/' + M.TROPHY.length + '</b> BOSS TROPHIES</span><span style="color:#9aff9a">PERMANENT: ' + (M.fmtStats(hs) || 'NONE YET') + '</span><span style="color:#9a8aa0">EVERY 6 SOLDIERS: +0.4% GOLD, +0.3% DMG</span>';
    $('#hd-trophies').innerHTML = M.TROPHY.map((t, i) => { const have = !!s.trophies[i], st = D.STAGES[i];
      return '<div class="trophy plate' + (have ? ' have' : '') + '"><div class="tb" style="background-image:url(assets/rs/bosses/' + ['crypt', 'belfry', 'ossuary', 'nave', 'reliquary', 'vault'][i] + '.png);background-size:300% 100%;background-position:0 0"></div><div><b style="color:#ffe9b0">' + (have ? t.name : '???') + '</b><br>' + (have ? '<span style="color:#9aff9a">' + M.fmtStats(t.stats) + '</span>' : 'DEFEAT ' + st.boss.name) + '</div></div>'; }).join('');
    const fr = ['all'].concat(D.RARITIES);
    $('#hd-filters').innerHTML = fr.map((r) => '<button class="btn sm' + (P.rarity === r ? ' on' : '') + '" data-hf="' + r + '" style="' + (r !== 'all' ? 'color:' + D.RCOL[r] : '') + '">' + r.toUpperCase().slice(0, 6) + '</button>').join('');
    const list = D.UNITS.filter((u) => P.rarity === 'all' || u.rarity === P.rarity);
    $('#hd-grid').innerHTML = list.map((u) => { const have = !!s.seen[u.id]; return '<div class="ped' + (have ? ' have r' + u.ri : '') + '" data-pid="' + u.id + '"><i class="uimg" style="background-position:0 ' + (u.row / 209 * 100) + '%"></i><span class="n">' + (u.row + 1) + '</span></div>'; }).join('');
  };
  document.addEventListener('click', (e) => {
    const f = e.target.closest('[data-hf]'); if (f) { P.rarity = f.dataset.hf; OB.Audio.ui(); P.renderHoard(); return; }
    const p = e.target.closest('.ped'); if (p && !$('#hoard').hidden) { const u = D.UNIT[p.dataset.pid], have = !!Save.data.seen[u.id]; OB.Audio.ui(); $('#hd-top').insertAdjacentHTML('afterbegin', ''); OB.Render.toast(have ? u.name + ' - ' + D.TYPE[u.type].name + ' ' + D.EL[u.element].name : '??? ' + u.rarity.toUpperCase() + ' ' + D.EL[u.element].name + ' ' + D.TYPE[u.type].name, have ? D.RCOL[u.rarity] : '#9a8aa0', true); }
  });

  /* ---------- BESTIARY ---------- */
  P.openBestiary = () => { UIx().show('#bestiary'); P.renderBest(); OB.Audio.ui(); };
  P.renderBest = () => {
    const s = Save.data, seen = M.BEST.filter((b) => M.seenEnemy(s, b.id)).length, skulls = Object.keys(s.bestiary).reduce((a, k) => a + s.bestiary[k].k, 0);
    $('#bs-top').innerHTML = '<span><b style="color:#ffe9a0">' + seen + '/' + M.BEST.length + '</b> DISCOVERED</span><span><b style="color:#ffe9a0">' + U.fmt(skulls) + '</b> SKULLS TAKEN</span><span style="color:#9a8aa0">KILL A FOE TO RECORD IT</span>';
    $('#bs-grid').innerHTML = M.BEST.map((b) => {
      const sp = b.sprite || b.id, m = OB.Assets.meta[sp], rec = s.bestiary[b.id], has = !!rec;
      const hp = b.type === 'boss' ? (b.id === 'mini0' ? D.STAGES[0].mini.hp : D.STAGES[b.map].boss.hp) : (D.ENEMY && D.ENEMY[b.type] ? Math.round(D.ENEMY[b.type].hp * D.STAGES[Math.max(0, b.map)].hpMul) : 0);
      return '<div class="be plate' + (b.type === 'boss' ? ' boss' : '') + (has ? ' seen' : '') + '"><div class="es" style="background-image:url(assets/' + (m ? m.path : '') + ')"></div><div><b>' + (has ? b.name : '???') + '</b><br><small>' + (b.map >= 0 ? 'MAP ' + D.STAGES[b.map].roman : 'ANY MAP') + (has ? ' &middot; ' + rec.k + ' SKULLS' : '') + '</small><br>' + (has ? '<span style="color:#cdbfd6">' + b.lore + '</span>' + (hp ? '<br><small>BASE HP ' + U.fmt(hp) + '</small>' : '') : '<small>NOT YET SLAIN</small>') + '</div></div>'; }).join('');
  };

  /* ---------- SETTINGS ---------- */
  const lab = (v, a, b) => (v ? a : b);
  P.refreshSettings = () => {
    const o = Save.data.opts;
    $('#st-snd').textContent = lab(o.sound, 'ON', 'OFF'); $('#st-mus').textContent = lab(o.music, 'ON', 'OFF'); $('#st-sfx').textContent = lab(o.sfx, 'ON', 'OFF');
    $('#st-touch').textContent = o.touch === 'offset' ? 'OFFSET' : 'DIRECT'; $('#st-shk').textContent = lab(o.shake, 'ON', 'OFF');
    ['st-snd', 'st-mus', 'st-sfx', 'st-shk'].forEach((id) => $('#' + id).classList.toggle('on', $('#' + id).textContent === 'ON'));
    /* save-destroying actions only exist at the hub: never mid-run */
    const run = OB.game.mode === 'paused'; ['sv-import', 'rst-hold', 'rst-type', 'rst-in'].forEach(() => 0);
    $('#rst-in').disabled = run; $('#rst-hold').disabled = run; document.querySelector('[data-act="sv-import"]').disabled = run;
    $('#rst-msg').textContent = run ? 'IMPORT AND RESET ARE ONLY AVAILABLE FROM THE HUB.' : ''; $('#rst-msg').className = 'msg';
    $('#rst-type').disabled = run || $('#rst-in').value.trim().toUpperCase() !== 'RESET';
  };
  P.openSettings = () => { $('#set-msg').textContent = ''; $('#rst-in').value = ''; P.refreshSettings(); UIx().show('#settings'); OB.Audio.ui(); };
  P.settingsClosed = () => { P.abortHold(); Save.save(true); };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-set]'); if (!b || $('#settings').hidden) return;
    const o = Save.data.opts, k = b.dataset.set;
    if (k === 'touch') o.touch = o.touch === 'offset' ? 'direct' : 'offset'; else o[k] = !o[k];
    OB.Audio.applyOpts(o); Save.save(true); P.refreshSettings(); OB.Audio.ui();
  });
  $('#rst-in').addEventListener('input', () => { const v = $('#rst-in'); v.value = v.value.toUpperCase(); $('#rst-type').disabled = OB.game.mode === 'paused' || v.value.trim() !== 'RESET'; });

  const msg = (t, cls) => { const m = $('#set-msg'); m.textContent = t; m.className = 'msg ' + (cls || ''); };
  const backupPrev = () => { try { localStorage.setItem('roguesidian.save.prev', JSON.stringify(Save.data)); } catch (e) { /* ignore */ } };
  P.act = (a) => {
    const ta = $('#set-save');
    if (a === 'sv-export') { ta.value = Save.exportString(); ta.focus(); ta.select(); msg('BACKUP CODE READY (' + ta.value.length + ' CHARACTERS). COPY IT AND KEEP IT SAFE.', 'good'); OB.Audio.pick(); }
    else if (a === 'sv-copy') {
      if (!ta.value) ta.value = Save.exportString();
      const done = () => { msg('COPIED TO THE CLIPBOARD.', 'good'); OB.Audio.pick(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, () => { ta.select(); try { document.execCommand('copy'); done(); } catch (er) { msg('PRESS AND HOLD THE TEXT TO COPY IT.', 'bad'); } });
      else { ta.select(); try { document.execCommand('copy'); done(); } catch (er) { msg('PRESS AND HOLD THE TEXT TO COPY IT.', 'bad'); } }
    } else if (a === 'sv-paste') {
      if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then((t) => { ta.value = t; msg('PASTED. TAP IMPORT.', 'good'); }, () => msg('PASTE BLOCKED: PRESS AND HOLD IN THE BOX INSTEAD.', 'bad'));
      else msg('PRESS AND HOLD IN THE BOX TO PASTE.', 'bad');
    } else if (a === 'sv-import') {
      const r = Save.parseImport(ta.value); if (!r.ok) { msg(r.err + '.', 'bad'); OB.Audio.deny(); return; }
      UIx().confirm('IMPORT THIS SAVE?', 'BACKUP CONTAINS:<br><b style="color:#ffe9a0">' + r.summary + '</b><br><br>THIS <b style="color:#ff9aa8">REPLACES</b> YOUR CURRENT PROGRESS.<br><span style="color:#9a8aa0">(YOUR CURRENT SAVE IS KEPT ONCE AS AN EMERGENCY COPY.)</span>', () => {
        backupPrev(); Save.applyImport(r); OB.Audio.applyOpts(Save.data.opts); P.refreshSettings(); OB.game.rebuildPrep(); UIx().refreshPrep(); msg('SAVE IMPORTED: ' + r.summary + '.', 'good'); OB.Audio.levelup(); });
    } else if (a === 'rst-type') { if ($('#rst-in').value.trim().toUpperCase() === 'RESET') P.doReset(); }
  };
  P.doReset = () => {
    backupPrev(); Save.reset(); OB.Audio.applyOpts(Save.data.opts); $('#rst-in').value = ''; $('#set-save').value = '';
    UIx().hide('#settings'); OB.game.toPrep(); OB.Render.toast('SAVE RESET', '#ff9aa8'); OB.Audio.lose();
  };

  /* hold-to-reset: 3 seconds of continuous press; any release / leave / scroll cancels */
  const hold = { t0: 0, raf: 0, on: false };
  P.abortHold = () => { hold.on = false; cancelAnimationFrame(hold.raf); const f = $('#rst-hold .fill'); if (f) f.style.width = '0'; const b = $('#rst-hold'); if (b) b.querySelector('span').textContent = 'HOLD 3s'; };
  const hb = $('#rst-hold');
  hb.addEventListener('pointerdown', (e) => {
    if (hb.disabled) return; e.preventDefault(); try { hb.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    hold.on = true; hold.t0 = performance.now();
    const step = () => { if (!hold.on) return; const k = Math.min(1, (performance.now() - hold.t0) / 3000); hb.querySelector('.fill').style.width = (k * 100) + '%'; hb.querySelector('span').textContent = k < 1 ? 'HOLD ' + Math.ceil(3 - k * 3) + 's' : 'RESETTING'; if (k >= 1) { P.abortHold(); P.doReset(); } else hold.raf = requestAnimationFrame(step); };
    step();
  });
  ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach((ev) => hb.addEventListener(ev, () => { if (hold.on) P.abortHold(); }));
  hb.addEventListener('contextmenu', (e) => e.preventDefault());
})(window.OB);
