/* Meta progression (DOM-free, unit-testable): wave-gated rooms, the King + accessories, the limited Shop, the Blacksmith (reforge / temper / gem merge),
   Citadel gems, The Hoard, the Bestiary, the Endless Crown League. All state lives in Save.data; nothing here touches the DOM. */
window.OB = window.OB || {};
(function (OB) {
  const D = OB.D, U = OB.U;
  const M = (OB.Meta = {});
  const ZERO = () => ({ gold: 0, dmg: 0, radius: 0, crit: 0, hp: 0, luck: 0, regen: 0 });
  const addTo = (a, b, k) => { Object.keys(b || {}).forEach((s) => { a[s] = (a[s] || 0) + b[s] * (k == null ? 1 : k); }); return a; };
  const STAT_NAME = { gold: 'GOLD', dmg: 'SOLDIER DMG', radius: 'CIRCLE SIZE', crit: 'CRIT', hp: 'CITADEL HP', luck: 'DROP LUCK', regen: 'REGEN', rate: 'ATK SPEED', range: 'RANGE', heal: 'HEALING' };
  M.statName = (k) => STAT_NAME[k] || k.toUpperCase();
  M.pct = (v) => '+' + (Math.round(v * 1000) / 10) + '%';
  M.fmtStats = (st) => Object.keys(st).filter((k) => st[k]).map((k) => M.pct(st[k]) + ' ' + M.statName(k)).join(', ');

  /* ---------- wave-gated rooms ---------- */
  M.ROOMS = {
    shop: { name: 'SHOP', icon: 'icon_shop', bg: 'room_shop', dir: 'r' },
    smith: { name: 'BLACKSMITH', icon: 'icon_blacksmith', bg: 'room_forge', dir: 'l' },
    king: { name: 'KING', icon: 'icon_king', bg: 'room_throne', dir: 'u' }
  };
  M.unlocked = (save, key) => (save.maxWave | 0) >= (D.GATES[key] || 0);
  M.gateText = (key) => 'UNLOCKS AT WAVE ' + D.GATES[key];
  /* newly crossed gates between two maxWave values (for the "unlocked!" toast) */
  M.newGates = (before, after) => Object.keys(D.GATES).filter((k) => before < D.GATES[k] && after >= D.GATES[k]);

  /* ---------- the King (lives in the Throne Room only; global buffs, never on the battlefield) ---------- */
  M.KINGS = [
    { id: 1, sprite: 'king_1_obsidian_monarch', name: 'OBSIDIAN MONARCH', cost: 0, base: { gold: 0.05 }, lore: 'The first crown. He counts coins in his sleep.' },
    { id: 2, sprite: 'king_2_pale_regent', name: 'PALE REGENT', cost: 2, base: { dmg: 0.06 }, lore: 'A cold hand on every soldier\'s blade.' },
    { id: 3, sprite: 'king_3_iron_tyrant', name: 'IRON TYRANT', cost: 4, base: { hp: 0.12 }, lore: 'Walls obey him. So do the men behind them.' },
    { id: 4, sprite: 'king_4_gilded_lich', name: 'GILDED LICH', cost: 7, base: { luck: 0.12, crit: 0.02 }, lore: 'Fortune is only death, well rehearsed.' }
  ];
  M.KING = {}; M.KINGS.forEach((k) => (M.KING[k.id] = k));
  M.SLOTS = ['head', 'hand', 'trinket'];
  M.ACC = [
    { id: 'obsidian_crown', slot: 'head', name: 'OBSIDIAN CROWN', stats: { dmg: 0.1, hp: 0.05 }, coins: 140, shards: 0 },
    { id: 'bone_orb', slot: 'head', name: 'BONE ORB', stats: { radius: 0.08, luck: 0.05 }, coins: 110, shards: 0 },
    { id: 'blood_signet', slot: 'hand', name: 'BLOOD SIGNET', stats: { crit: 0.04, dmg: 0.04 }, coins: 110, shards: 0 },
    { id: 'guild_scepter', slot: 'hand', name: 'GUILD SCEPTER', stats: { gold: 0.15 }, coins: 120, shards: 0 },
    { id: 'gilded_gauntlet', slot: 'hand', name: 'GILDED GAUNTLET', stats: { dmg: 0.12 }, coins: 170, shards: 4 },
    { id: 'war_mantle', slot: 'trinket', name: 'WAR MANTLE', stats: { hp: 0.15 }, coins: 100, shards: 0 },
    { id: 'chalice_greed', slot: 'trinket', name: 'CHALICE OF GREED', stats: { gold: 0.12, luck: 0.08 }, coins: 130, shards: 2 },
    { id: 'executioner_seal', slot: 'trinket', name: 'EXECUTIONER SEAL', stats: { crit: 0.05, dmg: 0.05 }, coins: 160, shards: 6 },
    { id: 'siege_medal', slot: 'trinket', name: 'SIEGE MEDAL', stats: { radius: 0.05, hp: 0.08 }, coins: 120, shards: 0 },
    { id: 'hoard_key', slot: 'trinket', name: 'HOARD KEY', stats: { luck: 0.15 }, coins: 150, shards: 3 }
  ];
  M.ACCI = {}; M.ACC.forEach((a) => (M.ACCI[a.id] = a));
  M.king = (save) => M.KING[save.king && save.king.active] || M.KINGS[0];
  M.kingStats = (save) => {
    const z = ZERO(); if (!M.unlocked(save, 'king')) return z;
    const S = D.skillStats(save.skills), k = M.king(save);
    addTo(z, k.base);
    M.SLOTS.forEach((sl) => { const a = M.ACCI[save.king.eq[sl]]; if (a && save.king.owned.includes(a.id)) addTo(z, a.stats); });
    z.gold += S.kGold; z.dmg += S.kDmg; z.radius += S.kRadius; z.crit += S.kRadius * 0.25; z.hp += S.kHp; z.luck += S.kHp * 0.5;
    const m = 1 + S.kMult; Object.keys(z).forEach((s) => { z[s] *= m; });
    return z;
  };
  M.buyKing = (save, id) => {
    const k = M.KING[id]; if (!k) return { ok: false, msg: 'UNKNOWN KING' };
    if (save.king.kings.includes(id)) return { ok: false, msg: 'ALREADY CROWNED' };
    if (save.crowns < k.cost) return { ok: false, msg: 'NEED ' + k.cost + ' CROWNS' };
    save.crowns -= k.cost; save.king.kings.push(id); save.king.active = id; return { ok: true };
  };
  M.setKing = (save, id) => { if (!save.king.kings.includes(id)) return false; save.king.active = id; return true; };
  M.equipAcc = (save, id) => {   // toggles: equipping into an occupied slot swaps, equipping the worn item removes it
    const a = M.ACCI[id]; if (!a || !save.king.owned.includes(id)) return false;
    save.king.eq[a.slot] = save.king.eq[a.slot] === id ? null : id; return true;
  };

  /* ---------- Citadel gems: 3 matching gems -> 1 stronger gem (Blacksmith), socketed into the Citadel ---------- */
  M.GEM_MAX = 4; M.GEM_SOCKETS = 3;
  M.GEM_T = [0, 1, 2.2, 4, 6.5];
  M.GEM = {
    light: { name: 'SUNSTONE', fx: (t) => ({ crit: 0.015 * M.GEM_T[t] }) },
    fire: { name: 'EMBERHEART', fx: (t) => ({ dmg: 0.035 * M.GEM_T[t] }) },
    dark: { name: 'VOID PEARL', fx: (t) => ({ gold: 0.04 * M.GEM_T[t] }) },
    tree: { name: 'ROOTSTONE', fx: (t) => ({ hp: 0.05 * M.GEM_T[t] }) },
    rock: { name: 'GEODE', fx: (t) => ({ radius: 0.02 * M.GEM_T[t], hp: 0.02 * M.GEM_T[t] }) }
  };
  M.gemName = (g) => M.GEM[g.el].name + ' ' + ['', 'I', 'II', 'III', 'IV'][g.t];
  M.gemStats = (save) => { const z = ZERO(); save.gemSock.forEach((id) => { const g = save.gems.find((x) => x.id === id); if (g) addTo(z, M.GEM[g.el].fx(g.t)); }); return z; };
  M.addGem = (save, el, t) => { const g = { id: save.gemSeq++, el, t: U.clamp(t | 0 || 1, 1, M.GEM_MAX) }; save.gems.push(g); return g; };
  M.mergeCost = (t) => ({ coins: [0, 60, 180, 520][t] || 0, shards: [0, 6, 18, 50][t] || 0 });
  /* groups of unsocketed gems by element+tier that can merge */
  M.mergeable = (save) => {
    const free = save.gems.filter((g) => !save.gemSock.includes(g.id)), by = {};
    free.forEach((g) => { const k = g.el + g.t; (by[k] = by[k] || []).push(g); });
    return Object.keys(by).filter((k) => by[k].length >= 3 && by[k][0].t < M.GEM_MAX).map((k) => ({ el: by[k][0].el, t: by[k][0].t, n: by[k].length, ids: by[k].slice(0, 3).map((g) => g.id) }));
  };
  M.mergeGems = (save, el, t) => {
    const grp = M.mergeable(save).find((g) => g.el === el && g.t === t); if (!grp) return { ok: false, msg: 'NEED 3 LOOSE ' + M.GEM[el].name + ' OF TIER ' + t };
    const c = M.mergeCost(t); if (save.coins < c.coins || save.shards < c.shards) return { ok: false, msg: 'NEED ' + c.coins + ' GOLD + ' + c.shards + ' SHARDS' };
    save.coins -= c.coins; save.shards -= c.shards; save.gems = save.gems.filter((g) => !grp.ids.includes(g.id));
    return { ok: true, gem: M.addGem(save, el, t + 1) };
  };
  M.socket = (save, gid, slot) => {
    const g = save.gems.find((x) => x.id === gid); if (!g || slot < 0 || slot >= M.GEM_SOCKETS) return false;
    const was = save.gemSock.indexOf(gid); if (was >= 0) save.gemSock[was] = null;
    save.gemSock[slot] = gid; return true;
  };
  M.unsocket = (save, slot) => { save.gemSock[slot] = null; };

  /* ---------- soldier traits (reforge) + temper ---------- */
  M.TRAITS = [
    { id: 'brutal', name: 'BRUTAL', stat: 'dmg', lo: 0.06, hi: 0.22 }, { id: 'swift', name: 'SWIFT', stat: 'rate', lo: 0.05, hi: 0.2 },
    { id: 'keen', name: 'KEEN', stat: 'crit', lo: 0.02, hi: 0.08 }, { id: 'far', name: 'FAR-SIGHTED', stat: 'range', lo: 0.06, hi: 0.2, types: ['ranged', 'mage'] },
    { id: 'greedy', name: 'GREEDY', stat: 'gold', lo: 0.03, hi: 0.1 }, { id: 'lucky', name: 'LUCKY', stat: 'luck', lo: 0.04, hi: 0.12 },
    { id: 'warded', name: 'WARDED', stat: 'hp', lo: 0.02, hi: 0.06 }, { id: 'mending', name: 'MENDING', stat: 'heal', lo: 0.1, hi: 0.3, types: ['healer'] }
  ];
  M.TRAIT = {}; M.TRAITS.forEach((t) => (M.TRAIT[t.id] = t));
  M.TEMPER_MAX = 5;
  M.rollTrait = (type, rnd) => {
    rnd = rnd || Math.random; const pool = M.TRAITS.filter((t) => !t.types || t.types.includes(type)), t = pool[Math.floor(rnd() * pool.length)], q = Math.pow(rnd(), 0.85);
    return { id: t.id, q: Math.round(q * 1000) / 1000 };
  };
  M.traitVal = (tr) => { const t = tr && M.TRAIT[tr.id]; return t ? t.lo + (t.hi - t.lo) * U.clamp(tr.q, 0, 1) : 0; };
  M.traitTier = (tr) => (tr.q < 0.34 ? 'MINOR' : tr.q < 0.67 ? 'FINE' : 'PERFECT');
  M.traitText = (tr) => { const t = tr && M.TRAIT[tr.id]; return t ? t.name + ' ' + M.pct(M.traitVal(tr)) + ' ' + M.statName(t.stat) : 'NONE'; };
  M.reforgeCost = (h) => { const ri = D.parseCard(h.card).ri, rr = h.rr | 0; return { coins: Math.round(60 * (1 + ri) * (1 + 0.3 * rr)), shards: 2 + ri + Math.min(6, rr) }; };
  M.temperCost = (h) => { const ri = D.parseCard(h.card).ri, t = h.tmp | 0; return { coins: Math.round(70 * (1 + ri * 0.6) * Math.pow(1.7, t)), shards: 3 + 2 * t }; };
  const pay = (save, c) => { if (save.coins < c.coins || save.shards < c.shards) return false; save.coins -= c.coins; save.shards -= c.shards; return true; };
  M.canPay = (save, c) => save.coins >= c.coins && save.shards >= c.shards;
  M.reforge = (save, h, rnd) => {
    if (!h) return { ok: false, msg: 'PICK A SOLDIER' }; if (h.pend) return { ok: false, msg: 'KEEP OR DISCARD THE PENDING ROLL' };
    const c = M.reforgeCost(h); if (!pay(save, c)) return { ok: false, msg: 'NEED ' + c.coins + ' GOLD + ' + c.shards + ' SHARDS' };
    h.rr = (h.rr | 0) + 1; h.pend = M.rollTrait(D.parseCard(h.card).type, rnd); return { ok: true };
  };
  M.resolveReforge = (h, keepNew) => { if (!h || !h.pend) return; if (keepNew) h.trait = h.pend; h.pend = null; };
  M.temper = (save, h) => {
    if (!h) return { ok: false, msg: 'PICK A SOLDIER' }; if ((h.tmp | 0) >= M.TEMPER_MAX) return { ok: false, msg: 'FULLY TEMPERED' };
    const c = M.temperCost(h); if (!pay(save, c)) return { ok: false, msg: 'NEED ' + c.coins + ' GOLD + ' + c.shards + ' SHARDS' };
    h.tmp = (h.tmp | 0) + 1; return { ok: true };
  };
  /* trait bonuses that act globally (crit/gold/luck/hp) summed across the equipped soldiers */
  M.traitTotals = (save) => {
    const z = ZERO();
    (save.slots || []).forEach((id) => { const h = id != null && OB.Save.hero(id); const t = h && h.trait && M.TRAIT[h.trait.id]; if (t && ['crit', 'gold', 'luck', 'hp'].includes(t.stat)) z[t.stat] += M.traitVal(h.trait); });
    return z;
  };

  /* ---------- The Hoard: collection pedestals + boss trophies grant small permanent passives ---------- */
  M.TROPHY = [
    { name: 'DEACON\'S CENSER', stats: { hp: 0.03 } }, { name: 'KEEPER\'S CLAPPER', stats: { gold: 0.02 } }, { name: 'ABBOT\'S ANCHOR', stats: { dmg: 0.02 } },
    { name: 'SERAPH\'S CINDER', stats: { radius: 0.02 } }, { name: 'COLOSSUS CORE', stats: { luck: 0.03 } }, { name: 'KING\'S SIGNET', stats: { crit: 0.02, dmg: 0.02 } }
  ];
  M.seen = (save, card) => { if (card && !save.seen[card]) { save.seen[card] = 1; return true; } return false; };
  M.hoardCount = (save) => Object.keys(save.seen).length;
  M.hoardStats = (save) => {
    const z = ZERO(), n = M.hoardCount(save), steps = Math.floor(n / 6);
    z.gold += 0.004 * steps; z.dmg += 0.003 * steps;
    M.TROPHY.forEach((t, i) => { if (save.trophies[i]) addTo(z, t.stats); });
    return z;
  };
  M.trophy = (save, bossIdx) => { if (bossIdx < 0 || bossIdx >= M.TROPHY.length || save.trophies[bossIdx]) return false; save.trophies[bossIdx] = 1; return true; };

  /* ---------- global aggregate used by Battle ---------- */
  M.globals = (save) => { const z = ZERO(); [M.kingStats(save), M.gemStats(save), M.hoardStats(save), M.traitTotals(save)].forEach((s) => addTo(z, s)); return z; };

  /* ---------- Bestiary ---------- */
  const SW = ['GRAVE SHAMBLER', 'BELL RINGER', 'DROWNED THRALL', 'ASH WRAITH', 'IRON ACOLYTE', 'GILDED HUSK'], BR = ['CRYPT BRUTE', 'BELFRY OGRE', 'BLOATED DROWNED', 'CINDER BRUTE', 'RELIC GOLEM', 'VAULT BRUTE'];
  const PRE = ['CRYPT', 'BELFRY', 'OSSUARY', 'NAVE', 'RELIQUARY', 'VAULT'];
  M.BEST = [];
  D.STAGES.forEach((st, i) => {
    M.BEST.push({ id: 'e' + i + 'a', name: SW[i], map: i, lore: 'Swarms in packs. Weak alone, deadly in a crowd.', type: 'swarm' });
    M.BEST.push({ id: 'e' + i + 'b', name: BR[i], map: i, lore: 'Slow, heavy and hungry for the walls.', type: 'brute' });
    M.BEST.push({ id: 'e' + i + '_blade', name: PRE[i] + ' BLADE', map: i, lore: 'Fast elite. Slips through the circle.', type: 'blade' });
    M.BEST.push({ id: 'e' + i + '_caster', name: PRE[i] + ' CASTER', map: i, lore: 'Elite. Halts at range and hurls bolts at the citadel.', type: 'caster' });
    M.BEST.push({ id: 'boss' + i, name: st.boss.name, map: i, lore: 'Wave ' + st.waves + ' boss. Slams, silences soldiers and summons.', type: 'boss' });
  });
  M.BEST.push({ id: 'mini0', name: D.STAGES[0].mini.name, map: 0, lore: 'The Crypt\'s herald. Wave 4. Carries the first Crown.', type: 'boss', sprite: 'boss0' });
  M.BEST.push({ id: 'carrier', name: 'GOLD CARRIER', map: -1, lore: 'Lugs a sack of loot. Kill it before it escapes your reach.', type: 'carrier' });
  M.BEST.push({ id: 'mimic', name: 'GREEDY MIMIC', map: 5, lore: 'Gnaws the citadel and siphons your gold.', type: 'mimic' });
  M.recordKill = (save, id, wave) => { const b = (save.bestiary[id] = save.bestiary[id] || { k: 0, w: wave | 0 }); b.k++; return b.k === 1; };
  M.seenEnemy = (save, id) => !!save.bestiary[id];

  /* ---------- Endless Crown League (opens after Stage VI is cleared) ---------- */
  M.endlessUnlocked = (save) => (save.best[5] | 0) >= D.STAGES[5].waves;
  M.leagueOf = (wave) => { let r = 0; D.LEAGUES.forEach((l, i) => { if (wave >= l.wave) r = i; }); return r; };
  M.endlessReward = (save, wave) => {
    const lg = M.leagueOf(wave), prev = save.endless.league | 0, crowns = Math.max(0, lg - prev), shards = Math.round(wave * 2.5);
    return { league: lg, crowns, shards, newBest: wave > (save.endless.best | 0) };
  };

  /* ---------- the limited Shop: 4-6 fixed slots per run, a strict refresh cap, SOLD wax stamps ---------- */
  M.SHOP_REFRESH_CAP = 2;
  M.refreshCost = (n) => [8, 22][n] || 999;
  M.shopSlots = (save) => (save.unlocked >= 5 ? 6 : save.unlocked >= 3 ? 5 : 4);
  const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const SOLDIER_COIN = [50, 90, 190, 400, 900];
  M.soldierPrice = (ri, lvl) => Math.round(SOLDIER_COIN[ri] * (1 + 0.15 * (lvl - 1)));
  M.gemPrice = (el) => ({ coins: 0, shards: 12 });
  M.sigilPrice = (n) => ({ coins: 0, shards: 14 * n });
  M.genStock = (save, refreshIdx) => {
    const r = rng((save.runs | 0) * 7919 + refreshIdx * 104729 + (save.shopSalt | 0)), n = M.shopSlots(save), items = [], used = new Set();
    const pickEl = () => D.ELEMENTS[Math.floor(r() * 5)];
    const soldier = (minRi, maxRi) => {
      for (let tries = 0; tries < 20; tries++) {
        const odds = D.rarityOdds(save.stage).slice(0, 5); let x = r() * odds.reduce((a, b) => a + b, 0), ri = 0;
        for (let i = 0; i < odds.length; i++) { if (x < odds[i]) { ri = i; break; } x -= odds[i]; ri = i; }
        ri = U.clamp(ri, minRi, maxRi); const card = D.RARITIES[ri] + '_' + pickEl() + '_' + (1 + Math.floor(r() * 7));
        if (used.has(card)) continue; used.add(card); const lvl = U.clamp(1 + Math.round(D.power(save, save.stage) * 0.5), 1, 6);
        return { k: 'soldier', card, lvl, price: { coins: M.soldierPrice(ri, lvl), shards: 0 }, sold: false };
      }
      return null;
    };
    const accPool = M.ACC.filter((a) => !save.king.owned.includes(a.id));
    const acc = () => { if (!accPool.length) return null; const a = accPool.splice(Math.floor(r() * accPool.length), 1)[0]; return { k: 'acc', id: a.id, price: { coins: a.coins, shards: a.shards }, sold: false }; };
    const gem = () => { const el = pickEl(); return { k: 'gem', el, t: 1, price: M.gemPrice(el), sold: false }; };
    const sigil = () => { const q = 1 + Math.floor(r() * 2); return { k: 'sigil', n: q, price: M.sigilPrice(q), sold: false }; };
    const plan = [() => soldier(0, 1), () => soldier(1, 3), () => acc() || gem(), () => (save.mythUnlocked ? sigil() : gem()), () => gem(), () => soldier(2, 4)];
    for (let i = 0; i < n; i++) { const it = plan[i](); if (it) items.push(it); else items.push(gem()); }
    return items;
  };
  M.shop = (save) => {
    if (!save.shop || save.shop.stamp !== (save.runs | 0)) save.shop = { stamp: save.runs | 0, refreshes: 0, stock: M.genStock(save, 0) };
    return save.shop;
  };
  M.refreshShop = (save) => {
    const sh = M.shop(save); if (sh.refreshes >= M.SHOP_REFRESH_CAP) return { ok: false, msg: 'NO REFRESHES LEFT THIS RUN' };
    const c = M.refreshCost(sh.refreshes); if (save.shards < c) return { ok: false, msg: 'NEED ' + c + ' SHARDS' };
    save.shards -= c; sh.refreshes++; sh.stock = M.genStock(save, sh.refreshes); return { ok: true };
  };
  M.buy = (save, idx) => {
    const sh = M.shop(save), it = sh.stock[idx]; if (!it) return { ok: false, msg: 'EMPTY SLOT' }; if (it.sold) return { ok: false, msg: 'SOLD OUT' };
    if (!M.canPay(save, it.price)) return { ok: false, msg: 'NEED ' + (it.price.coins ? it.price.coins + ' GOLD' : '') + (it.price.coins && it.price.shards ? ' + ' : '') + (it.price.shards ? it.price.shards + ' SHARDS' : '') };
    let res = { ok: true, item: it };
    if (it.k === 'soldier') { const h = OB.Save.addHero(it.card, it.lvl), slot = OB.Save.firstEmptySlot(); if (slot >= 0) save.slots[slot] = h.id; res.hero = h; res.slot = slot; }
    else if (it.k === 'acc') { if (save.king.owned.includes(it.id)) return { ok: false, msg: 'ALREADY OWNED' }; save.king.owned.push(it.id); const a = M.ACCI[it.id]; if (!save.king.eq[a.slot]) save.king.eq[a.slot] = it.id; }
    else if (it.k === 'sigil') save.sigils += it.n;
    else if (it.k === 'gem') res.gem = M.addGem(save, it.el, it.t);
    save.coins -= it.price.coins; save.shards -= it.price.shards; it.sold = true; return res;
  };
})(window.OB);
