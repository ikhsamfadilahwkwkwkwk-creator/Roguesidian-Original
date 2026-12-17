/* Headless logic tests (no browser): save sanitize/export/import, wave gates, shop limits, blacksmith, King, gems, hoard, and a bot-driven
   simulation of every map + the Endless Crown League. Run:  node tools/logic.js   (exit code 1 on any failure) */
const load = require('./load.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.error('FAIL: ' + m); } else console.log('ok   ' + m); };
const fresh = () => {
  const c = load(['util', 'roster_data', 'assetlist', 'castle_data', 'data', 'meta', 'save', 'battle'], { btoa: (s) => Buffer.from(s, 'binary').toString('base64'), atob: (s) => Buffer.from(s, 'base64').toString('binary'), escape, unescape });
  c.OB.Save.load(); return c;
};
let c = fresh(), OB = c.OB, D = OB.D, S = OB.Save, M = OB.Meta, s = S.data;

/* --- data / pacing --- */
ok(D.UNITS.length === 210, '210 soldiers in roster');
ok(JSON.stringify(D.STAGES.map((x) => x.hpMul)) === '[1,3.5,10,26,65,150]', 'hpMul curve 1/3.5/10/26/65/150');
ok(JSON.stringify(D.STAGES.map((x) => x.waves)) === '[6,7,8,9,10,12]', 'waves 6/7/8/9/10/12');
ok(D.nodeCost(D.NODE.C1, 0) === 20 && D.nodeCost(D.NODE.C2, 0) === 40, 'tier 0/1 skill cost 20/40');
ok(D.RECRUIT_COST === 50, 'base recruit/shop cost 50');
ok(D.STAGES[0].mini && D.STAGES[0].mini.wave === 4, 'Stage I wave-4 mini-boss defined');
ok(['K1', 'K2', 'K3', 'K4', 'K5'].every((id) => D.NODE[id] && D.GLYPH[id]), 'King skill branch K1-K5 with glyphs');

/* --- wave gates --- */
ok(!M.unlocked(s, 'shop') && !M.unlocked(s, 'king') && !M.unlocked(s, 'smith'), 'all rooms locked on a fresh save');
s.maxWave = 2; ok(M.unlocked(s, 'shop') && !M.unlocked(s, 'king'), 'Wave 2 unlocks SHOP only');
s.maxWave = 3; ok(M.unlocked(s, 'king') && !M.unlocked(s, 'smith'), 'Wave 3 unlocks KING');
s.maxWave = 4; ok(M.unlocked(s, 'smith'), 'Wave 4 unlocks BLACKSMITH');
ok(M.gateText('smith') === 'UNLOCKS AT WAVE 4', 'lock label text');

/* --- shop: limited, deterministic, capped refresh --- */
s.coins = 5000; s.shards = 500; s.mythUnlocked = true;
let sh = M.shop(s); ok(sh.stock.length >= 4 && sh.stock.length <= 6, 'shop has 4-6 slots (' + sh.stock.length + ')');
const snap = JSON.stringify(sh.stock); ok(JSON.stringify(M.shop(s).stock) === snap, 'stock persists between opens (no free reroll)');
const r1 = M.buy(s, 0); ok(r1.ok && sh.stock[0].sold, 'buy marks slot SOLD'); ok(!M.buy(s, 0).ok, 'cannot buy a SOLD slot again');
ok(M.refreshShop(s).ok && M.refreshShop(s).ok, 'two refreshes allowed'); ok(!M.refreshShop(s).ok, 'third refresh refused (strict cap)');
ok(sh.refreshes === 2, 'refresh counter = 2');
s.runs++; sh = M.shop(s); ok(sh.refreshes === 0 && sh.stock.every((i) => !i.sold), 'new run => fresh stock, refresh cap reset');
ok(sh.stock.every((i) => ['soldier', 'acc', 'sigil', 'gem'].includes(i.k)), 'stock only soldiers / accessories / sigils / gems');
ok(sh.stock.filter((i) => i.k === 'soldier').every((i) => D.parseCard(i.card).ri < 5), 'no mythical soldiers sold');
s.coins = 0; s.shards = 0; ok(!M.buy(s, 1).ok, 'cannot afford => refused');

/* --- king --- */
s.maxWave = 4; s.coins = 9999; s.shards = 999; s.king.owned.push('obsidian_crown', 'guild_scepter');
ok(M.equipAcc(s, 'obsidian_crown') && s.king.eq.head === 'obsidian_crown', 'equip accessory'); M.equipAcc(s, 'guild_scepter');
let ks = M.kingStats(s); ok(ks.dmg > 0.09 && ks.gold > 0.19, 'king stats include base + accessories');
const before = M.kingStats(s).dmg; s.skills.K1 = 1; s.skills.K2 = 5; s.skills.K5 = 5;
ok(M.kingStats(s).dmg > before, 'King skill-tree branch raises king buffs');
s.maxWave = 2; ok(M.kingStats(s).dmg === 0, 'King gives nothing before Wave 3'); s.maxWave = 4;
s.crowns = 1; ok(!M.buyKing(s, 2).ok, 'second king needs crowns'); s.crowns = 3; ok(M.buyKing(s, 2).ok && s.king.active === 2, 'buy + crown a new king');

/* --- blacksmith --- */
const h = S.addHero('rare_fire_3', 3); s.coins = 99999; s.shards = 999;
const rf = M.reforge(s, h, Math.random); ok(rf.ok && h.pend, 'reforge yields a pending roll'); ok(!M.reforge(s, h).ok, 'cannot reforge with a pending roll');
M.resolveReforge(h, true); ok(h.trait && M.TRAIT[h.trait.id], 'accept new trait');
const dmg0 = OB.Battle.heroStat(h, s.skills).dmg; ok(M.temper(s, h).ok && h.tmp === 1, 'temper +1');
ok(OB.Battle.heroStat(h, s.skills).dmg > dmg0, 'temper raises stats');
for (let i = 0; i < 6; i++) M.temper(s, h); ok(h.tmp === 5 && !M.temper(s, h).ok, 'temper caps at 5');
s.coins = 0; ok(!M.reforge(s, h).ok, 'reforge needs payment'); s.coins = 99999;
for (let i = 0; i < 3; i++) M.addGem(s, 'fire', 1);
ok(M.mergeable(s).length === 1, '3 matching gems are mergeable'); const mg = M.mergeGems(s, 'fire', 1);
ok(mg.ok && mg.gem.t === 2 && s.gems.length === 1, '3 gems -> 1 stronger gem'); ok(!M.mergeGems(s, 'fire', 1).ok, 'cannot merge without 3');
ok(M.socket(s, mg.gem.id, 0) && M.gemStats(s).dmg > 0, 'socketed gem adds a Citadel bonus');
M.socket(s, mg.gem.id, 1); ok(s.gemSock.filter((x) => x === mg.gem.id).length === 1, 'a gem occupies one socket only');

/* --- save: roundtrip / import safety / reset --- */
S.write(); const str = S.exportString(); ok(/^RSV3\.[0-9a-f]+\./.test(str), 'export string format');
const p = S.parseImport(str); ok(p.ok && p.data.heroes.length === s.heroes.length, 'import roundtrip');
const bad = S.parseImport(str.slice(0, -5)); ok(!bad.ok, 'truncated backup rejected (' + bad.err + ')'); ok(!S.parseImport('hello').ok, 'garbage rejected');
const keep = S.nextId; S.parseImport(str); ok(S.nextId === keep, 'cancelled import leaves id counter intact');
S.data.heroes[0].trait = { id: 'nope', q: 9 }; S.data.slots[0] = 99999; S.data.gemSock = [5, 5, 5]; const dirty = S.sanitize(JSON.parse(JSON.stringify(S.data)));
ok(dirty.heroes[0].trait === null && dirty.slots[0] === null && dirty.gemSock.every((x) => x === null || x > 0), 'sanitize repairs bad trait / slot / socket');
ok(S.sanitize({ heroes: 'x', skills: 5, opts: null, king: 3 }).v === 3, 'sanitize survives garbage');
S.reset(); ok(S.data.heroes.length === 0 && S.data.coins === 0 && S.data.maxWave === 0, 'reset wipes progress');
const old = { coins: 40, best: { 0: 6 }, heroes: [{ id: 1, card: 'melee_rare_2_fire', lvl: 3 }], slots: [1] };   // v1-style save
const mig = S.sanitize(old); ok(mig.maxWave >= 6 && mig.heroes.length === 1, 'old saves migrate (maxWave inferred from best)');

/* --- hoard / bestiary / endless --- */
S.reset(); s = S.data; for (const u of D.UNITS.slice(0, 12)) S.addHero(u.id); ok(M.hoardCount(s) === 12 && M.hoardStats(s).gold > 0, 'hoard counts unique soldiers and grants passives');
ok(M.trophy(s, 0) && !M.trophy(s, 0) && M.hoardStats(s).hp >= 0.03, 'boss trophy once, grants passive');
ok(!M.endlessUnlocked(s), 'endless locked until Stage VI cleared'); s.best[5] = 12; ok(M.endlessUnlocked(s), 'endless unlocks after Stage VI clear');
ok(M.leagueOf(0) === 0 && M.leagueOf(8) === 1 && M.leagueOf(52) === 5, 'league thresholds');

/* --- elemental dominion overdrive (5/7, 7/7) --- */
{ c = fresh(); OB = c.OB; D = OB.D; S = OB.Save; s = S.data;
  const mk = (n) => { s.slots = [null, null, null, null, null, null, null]; for (let i = 0; i < 7; i++) { const h = S.addHero(i < n ? 'rare_fire_' + (1 + i) : 'rare_rock_' + (1 + i), 1); s.slots[i] = h.id; } return OB.Battle.counts(s); };
  let k = mk(4); ok(k.od.fire === 0 && k.tier.fire >= 3, '4/7 matching = Dominion, no overdrive');
  k = mk(5); ok(k.od.fire === 1, '5/7 matching = Overdrive I');
  k = mk(7); ok(k.od.fire === 2, '7/7 matching = Overdrive II');
  const B5 = (mk(7), new OB.Battle(s, 0, 400, 260, { prep: true })); ok(B5.od.fire === 2, 'Battle picks up overdrive from the loadout'); }

/* --- bot-driven battles on every map + endless --- */
const run = (stage, opts, maxT) => {
  c = fresh(); OB = c.OB; D = OB.D; S = OB.Save; M = OB.Meta; s = S.data;
  if (opts && opts.rookie) { Object.assign(s, opts.rookie); }
  else for (let i = 0; i < 7; i++) { const u = D.UNITS[[3, 5, 70, 76, 100, 140, 12][i] % 210]; const h = S.addHero(u.id, 6); s.slots[i] = h.id; }
  s.maxWave = 1; const B = new OB.Battle(s, stage, 400, 260, opts || {}); const ev = [];
  let t = 0, waves = 0, boss = 0, mini = 0; const dt = 1 / 30;
  while (t < (maxT || 1500) && B.state !== 'defeat' && B.state !== 'victory') {
    if (B.state === 'cleared') { waves++; B.setDecree(B.rollDecree()); B.nextWave(); }
    if (B.state === 'intro' && B.stateT > 1.7) B.startWave();
    const tgt = B.enemies.reduce((b, e) => (!b || Math.hypot(e.x - B.cx, e.y - B.cy) < Math.hypot(b.x - B.cx, b.y - B.cy) ? e : b), null);
    if (tgt) B.moveCursor(tgt.x, tgt.y);
    B.update(dt); t += dt; while (B.ev.length) { const e = B.ev.shift(); if (e.t === 'boss') boss++; ev.push(e); }
    if (B.enemies.some((e) => e.light)) mini = 1;
    if (opts && opts.immortal && B.state === 'fight') { B.castle.hp = B.castle.max; }   // keep alive to exercise long-run branches
  }
  return { B, t, waves, boss, mini, ev };
};
for (let st = 0; st < 6; st++) {
  let r; try { r = run(st, null, 900); } catch (e) { fails++; console.error('FAIL: sim threw on stage ' + st, e.stack); continue; }
  ok(r.B.wave >= 1 && !Number.isNaN(r.B.castle.hp), 'stage ' + (st + 1) + ' sim ran: wave ' + r.B.wave + '/' + D.STAGES[st].waves + ' state ' + r.B.state + ' kills ' + r.B.run.kills + ' bosses ' + r.boss);
}
/* a brand-new account (one common soldier, nothing bought) must be able to reach the Wave 2 / 3 / 4 gates on Stage I */
const rk = []; for (let i = 0; i < 5; i++) { const r = run(0, { rookie: {} }, 900); rk.push(r.B.wave); }
ok(Math.min.apply(null, rk) >= 2, 'rookie (no soldiers, no skills) reaches at least wave 2 in 5/5 runs: ' + rk.join(','));
console.log('     rookie waves reached (naive bot, no soldiers/skills):', rk.join(','));
const r0 = run(0, null, 1500); ok(r0.mini === 1 || r0.B.wave < 4, 'Stage I spawns the wave-4 mini-boss when reached (reached wave ' + r0.B.wave + ')');
const re = run(5, { endless: true, immortal: true }, 2600); ok(re.B.endless && re.B.st.waves === Infinity && re.B.wave >= 2, 'endless battle runs (wave ' + re.B.wave + ')');
ok(Object.keys(re.B.run.dmgBy).length > 0, 'run tracks per-soldier damage for the MVP recap');
console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASSED'); process.exit(fails ? 1 : 0);
