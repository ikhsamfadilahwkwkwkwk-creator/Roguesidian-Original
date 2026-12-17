/* localStorage persistence (roguesidian.save.v1 key kept so existing players keep progress; payload is schema v3).
   Fresh save = 0 heroes, 7 empty slots, nothing unlocked. Export / import = a checksummed Base64 backup string. */
window.OB = window.OB || {};
(function (OB) {
  const KEY = 'roguesidian.save.v1', OLD = 'obsidian.save.v1', TAG = 'RSV3';
  const S = (OB.Save = { data: null, nextId: 1 });
  const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
  S.defaults = () => ({
    v: 3, coins: 0, shards: 0, crowns: 0, sigils: 0, mythUnlocked: false,
    heroes: [], slots: [null, null, null, null, null, null, null],
    skills: {}, unlocked: 1, stage: 0, best: {}, runs: 0, kills: 0, maxWave: 0,
    king: { active: 1, kings: [1], owned: [], eq: { head: null, hand: null, trinket: null } },
    gems: [], gemSeq: 1, gemSock: [null, null, null],
    shop: null, shopSalt: Math.floor(Math.random() * 1e9),
    seen: {}, trophies: {}, bestiary: {}, endless: { best: 0, league: 0, runs: 0 }, endlessSel: false, miniCrowns: 0,
    opts: { sound: true, music: true, sfx: true, touch: 'offset', shake: true }, seenTip: false
  });
  S.sanitize = (d) => {
    const def = S.defaults(), raw = isObj(d) ? d : {};
    const o = Object.assign(def, raw);
    o.v = 3;
    o.opts = Object.assign(S.defaults().opts, isObj(raw.opts) ? raw.opts : {});
    o.opts.sound = !!o.opts.sound; o.opts.music = o.opts.music !== false; o.opts.sfx = o.opts.sfx !== false; o.opts.shake = o.opts.shake !== false; o.opts.touch = o.opts.touch === 'direct' ? 'direct' : 'offset';
    ['coins', 'shards', 'crowns', 'sigils', 'unlocked', 'stage', 'runs', 'kills', 'maxWave', 'miniCrowns', 'shopSalt'].forEach((k) => { o[k] = Math.max(0, Number.isFinite(+o[k]) ? Math.floor(+o[k]) : 0); });
    o.unlocked = OB.U.clamp(o.unlocked || 1, 1, OB.D.STAGES.length);
    o.stage = OB.U.clamp(o.stage || 0, 0, o.unlocked - 1);
    if (!isObj(o.best)) o.best = {};
    /* heroes: keep valid cards; forge/temper/trait fields validated so a hand-edited import can't crash the sim */
    o.heroes = (Array.isArray(o.heroes) ? o.heroes : []).map((h) => { if (!isObj(h)) return null; const c = OB.D.canon(h.card); return c ? Object.assign(h, { card: c }) : null; }).filter(Boolean);
    o.heroes.forEach((h) => {
      h.lvl = OB.U.clamp(h.lvl | 0 || 1, 1, OB.D.FORGE_MAX); h.lock = !!h.lock; h.asc = OB.U.clamp(h.asc | 0, 0, OB.D.ASC_MAX);
      h.tmp = OB.U.clamp(h.tmp | 0, 0, 5); h.rr = Math.max(0, h.rr | 0);
      const okTr = (t) => isObj(t) && OB.Meta && OB.Meta.TRAIT[t.id] && Number.isFinite(+t.q);
      h.trait = okTr(h.trait) ? { id: h.trait.id, q: OB.U.clamp(+h.trait.q, 0, 1) } : null;
      h.pend = okTr(h.pend) ? { id: h.pend.id, q: OB.U.clamp(+h.pend.q, 0, 1) } : null;
    });
    const ids = new Set(o.heroes.map((h) => h.id));
    if (!Array.isArray(o.slots)) o.slots = [];
    o.slots = Array.from({ length: 7 }, (_, i) => (ids.has(o.slots[i]) ? o.slots[i] : null));
    o.slots = o.slots.map((id, i) => (id != null && o.slots.indexOf(id) !== i ? null : id));   // one soldier, one slot
    if (!isObj(o.skills)) o.skills = {};
    Object.keys(o.skills).forEach((k) => { if (!OB.D.NODE[k]) delete o.skills[k]; else o.skills[k] = OB.U.clamp(o.skills[k] | 0, 0, OB.D.NODE[k].max); });
    if (o.heroes.some((h) => OB.D.parseCard(h.card).ri === OB.D.MYTHIC)) o.mythUnlocked = true;
    S.nextId = o.heroes.reduce((m, h) => Math.max(m, h.id || 0), 0) + 1;
    /* king */
    const K = isObj(raw.king) ? raw.king : {}, KM = OB.Meta;
    o.king = { active: 1, kings: [1], owned: [], eq: { head: null, hand: null, trinket: null } };
    o.king.kings = Array.from(new Set([1].concat(Array.isArray(K.kings) ? K.kings : []))).filter((id) => KM && KM.KING[id]);
    o.king.active = o.king.kings.includes(K.active) ? K.active : 1;
    o.king.owned = Array.from(new Set(Array.isArray(K.owned) ? K.owned : [])).filter((id) => KM && KM.ACCI[id]);
    ['head', 'hand', 'trinket'].forEach((sl) => { const id = isObj(K.eq) ? K.eq[sl] : null; o.king.eq[sl] = id && o.king.owned.includes(id) && KM.ACCI[id].slot === sl ? id : null; });
    /* gems */
    o.gems = (Array.isArray(o.gems) ? o.gems : []).filter((g) => isObj(g) && OB.D.ELEMENTS.includes(g.el)).map((g) => ({ id: g.id | 0, el: g.el, t: OB.U.clamp(g.t | 0 || 1, 1, 4) }));
    const gids = new Set(); o.gems = o.gems.filter((g) => g.id > 0 && !gids.has(g.id) && gids.add(g.id));
    o.gemSeq = Math.max(o.gems.reduce((m, g) => Math.max(m, g.id), 0) + 1, o.gemSeq | 0, 1);
    let gs = Array.from({ length: 3 }, (_, i) => (Array.isArray(raw.gemSock) && gids.has(raw.gemSock[i]) ? raw.gemSock[i] : null));
    o.gemSock = gs.map((id, i) => (id != null && gs.indexOf(id) !== i ? null : id));   // a gem can sit in only one socket
    /* shop snapshot (rebuilt on demand if malformed) */
    const sh = o.shop; o.shop = isObj(sh) && Array.isArray(sh.stock) && sh.stock.every((it) => isObj(it) && isObj(it.price) && typeof it.k === 'string') ? { stamp: sh.stamp | 0, refreshes: OB.U.clamp(sh.refreshes | 0, 0, 9), stock: sh.stock.slice(0, 6) } : null;
    /* collection / bestiary / endless */
    o.seen = {}; if (isObj(raw.seen)) Object.keys(raw.seen).forEach((k) => { const c = OB.D.canon(k); if (c) o.seen[c] = 1; });
    o.heroes.forEach((h) => { o.seen[h.card] = 1; });
    o.trophies = {}; if (isObj(raw.trophies)) Object.keys(raw.trophies).forEach((k) => { if (+k >= 0 && +k < 6 && raw.trophies[k]) o.trophies[+k] = 1; });
    o.bestiary = {}; if (isObj(raw.bestiary)) Object.keys(raw.bestiary).forEach((k) => { const b = raw.bestiary[k]; if (isObj(b)) o.bestiary[k] = { k: Math.max(0, b.k | 0), w: Math.max(0, b.w | 0) }; });
    const E = isObj(raw.endless) ? raw.endless : {};
    o.endless = { best: Math.max(0, E.best | 0), league: OB.U.clamp(E.league | 0, 0, OB.D.LEAGUES.length - 1), runs: Math.max(0, E.runs | 0) };
    o.endlessSel = !!o.endlessSel && (o.best[5] | 0) >= OB.D.STAGES[5].waves;
    /* migrate: older saves had no maxWave; infer it from their best-wave records so they keep access to what they had earned */
    o.maxWave = Math.max(o.maxWave, Object.keys(o.best).reduce((m, k) => Math.max(m, o.best[k] | 0), 0));
    return o;
  };
  S.load = () => {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY)); if (!raw) { raw = JSON.parse(localStorage.getItem(OLD)); if (raw) raw.skills = Object.assign({}, raw.skills); } } catch (e) { raw = null; }
    S.data = S.sanitize(raw);
    return S.data;
  };
  let timer = 0;
  S.write = () => { try { localStorage.setItem(KEY, JSON.stringify(S.data)); } catch (e) { /* storage unavailable */ } };
  S.save = (now) => {
    if (now) { clearTimeout(timer); S.write(); return; }
    clearTimeout(timer); timer = setTimeout(S.write, 400);
  };
  S.reset = () => { clearTimeout(timer); try { localStorage.removeItem(KEY); localStorage.removeItem(OLD); } catch (e) {} S.data = S.sanitize(null); S.write(); };
  /* returns the new hero; the first MYTHICAL ever obtained flips mythUnlocked right here (menu appears that second) */
  S.addHero = (card, lvl) => {
    const h = { id: S.nextId++, card: OB.D.canon(card), lvl: OB.U.clamp(lvl | 0 || 1, 1, OB.D.FORGE_MAX), lock: false, asc: 0, tmp: 0, rr: 0, trait: null, pend: null };
    S.data.heroes.push(h); S.data.seen[h.card] = 1;
    if (OB.D.parseCard(h.card).ri === OB.D.MYTHIC && !S.data.mythUnlocked) { S.data.mythUnlocked = true; S.justUnlockedMyth = true; }
    return h;
  };
  S.hero = (id) => S.data.heroes.find((h) => h.id === id) || null;
  S.firstEmptySlot = () => S.data.slots.findIndex((s) => s == null);

  /* ---------- backup string:  RSV3.<crc32 hex>.<base64(JSON)> ---------- */
  const crc = (str) => { let c, h = 0xffffffff; for (let i = 0; i < str.length; i++) { c = (h ^ str.charCodeAt(i)) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; h = (h >>> 8) ^ c; } return ((h ^ 0xffffffff) >>> 0).toString(16); };
  const b64 = (s) => btoa(unescape(encodeURIComponent(s))), unb64 = (s) => decodeURIComponent(escape(atob(s)));
  S.exportString = () => { const b = b64(JSON.stringify({ game: 'roguesidian', t: Date.now(), data: S.data })); return TAG + '.' + crc(b) + '.' + b; };
  /* validate WITHOUT touching the live save; returns {ok, data|err, summary} so the UI can ask for confirmation before replacing */
  S.parseImport = (text) => {
    try {
      const t = String(text || '').replace(/\s+/g, ''), p = t.split('.');
      if (p.length !== 3 || p[0] !== TAG) return { ok: false, err: 'NOT A ROGUESIDIAN BACKUP' };
      if (crc(p[2]) !== p[1]) return { ok: false, err: 'BACKUP IS DAMAGED OR INCOMPLETE' };
      const j = JSON.parse(unb64(p[2])); if (!j || j.game !== 'roguesidian' || !isObj(j.data)) return { ok: false, err: 'BACKUP HAS NO SAVE DATA' };
      const keepId = S.nextId, d = S.sanitize(j.data); S.nextId = keepId;   // sanitize() recomputes nextId: a cancelled import must not disturb the live counter
      return { ok: true, data: d, summary: d.heroes.length + ' SOLDIERS, ' + d.crowns + ' CROWNS, BEST WAVE ' + d.maxWave };
    } catch (e) { return { ok: false, err: 'COULD NOT READ BACKUP' }; }
  };
  S.applyImport = (parsed) => { if (!parsed || !parsed.ok) return false; S.data = parsed.data; S.nextId = S.data.heroes.reduce((m, h) => Math.max(m, h.id || 0), 0) + 1; S.write(); return true; };
})(window.OB);
