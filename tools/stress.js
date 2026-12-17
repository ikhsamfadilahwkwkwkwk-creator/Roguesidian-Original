/* Exercises rare code paths headlessly: every map rule, bosses (all kits), mythic skills for all 5 elements, chest/shrine, Dominion, decrees, burst unlocks. */
global.window = global; global.localStorage = { _: {}, getItem(k) { return this._[k] || null; }, setItem(k, v) { this._[k] = v; }, removeItem(k) { delete this._[k]; } };
['util', 'roster_data', 'assetlist', 'data', 'castle_data', 'meta', 'save', 'battle'].forEach((f) => require('../src/' + f + '.js'));
const OB = global.OB; let fails = 0, runs = 0;
for (const el of OB.D.ELEMENTS) for (let stage = 0; stage < OB.D.STAGES.length; stage++) {
  OB.Save.reset(); const s = OB.Save.data; s.skills = {}; OB.D.NODES.forEach((n) => (s.skills[n.id] = n.max)); s.unlocked = 6;
  const mk = (cls, e) => OB.D.UNITS.find((u) => u.ri === 5 && u.element === e && u.type === cls) || OB.D.UNITS.find((u) => u.ri === 5 && u.element === e);
  ['melee', 'ranged', 'healer', 'mage', 'ranged', 'melee', 'mage'].forEach((c, i) => { const u = mk(c, i < 4 ? el : 'fire'); const h = OB.Save.addHero(u.id, 10); h.asc = 5; s.slots[i] = h.id; });
  const b = new OB.Battle(s, stage, 540, 250); let t = 0, ang = 0;
  try {
    while (t < 700 && !['victory', 'defeat'].includes(b.state)) {
      if (b.state === 'cleared') { b.setDecree(OB.D.DECREES[runs++ % OB.D.DECREES.length]); b.nextWave(); }
      ang += 0.05; const o = b.objs[0]; b.moveCursor(o ? o.x : b.cx + Math.cos(ang) * 90, o ? o.y : b.cy + Math.sin(ang) * 60);
      if (b.cursor.burst >= 1 || b.cursor.circle >= 1) b.burst();
      b.update(0.05); t += 0.05; b.ev.length = 0;
      if (b.units.some((u) => u && (!isFinite(u.x) || !isFinite(u.y)))) throw new Error('NaN unit position');
    }
  } catch (e) { fails++; console.log('EXCEPTION', el, stage, e.stack.split('\n').slice(0, 3).join(' | ')); continue; }
  console.log(el, 'map', stage + 1, b.state, 'wave', b.wave, 'kills', b.run.kills);
}
// Roster + save invariants
const D = OB.D; if (D.UNITS.length !== 210) { fails++; console.log('roster != 210'); }
D.RARITIES.forEach((r) => D.ELEMENTS.forEach((e) => { if (D.UNITS.filter((u) => u.rarity === r && u.element === e).length !== 7) { fails++; console.log('bad 7-rule', r, e); } }));
OB.Save.reset(); OB.Save.addHero('rare_fire_1'); if (OB.Save.data.mythUnlocked) { fails++; console.log('myth unlocked too early'); }
OB.Save.addHero('mythical_tree_1'); if (!OB.Save.data.mythUnlocked) { fails++; console.log('myth not unlocked on first mythical'); }
console.log(fails ? 'FAILED ' + fails : 'ALL OK');
process.exit(fails ? 1 : 0);
