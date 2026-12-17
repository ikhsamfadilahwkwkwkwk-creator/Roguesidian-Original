/* Static game data: elements, rarities, classes, 210-unit roster, 6 maps, enemies, skill tree, siege decrees. */
window.OB = window.OB || {};
(function (OB) {
  const D = (OB.D = {});

  D.ELEMENTS = ['light', 'fire', 'dark', 'tree', 'rock'];
  D.EL = {
    light: { c: '#f8e4a8', name: 'LIGHT', fx: 'CHAIN', tip: ['2: lightning chains to 1 more foe', '3: chains to 2 foes', '4: DOMINION - judgement bolts rain down'] },
    fire: { c: '#ff7a3a', name: 'FIRE', fx: 'BURN', tip: ['2: hits ignite foes', '3: stronger burn that spreads', '4: DOMINION - firestorm blast'] },
    dark: { c: '#b07cff', name: 'DARK', fx: 'CURSE', tip: ['2: cursed foes take +10% dmg', '3: +20% dmg and crit chance', '4: DOMINION - curse nova'] },
    tree: { c: '#5ccf6a', name: 'TREE', fx: 'ROOT', tip: ['2: hits slow foes', '3: bigger slow, roots foes', '4: DOMINION - thorn bloom heals'] },
    rock: { c: '#c9b89a', name: 'ROCK', fx: 'AEGIS', tip: ['2: stone shield + knockback', '3: bigger shield, harder knock', '4: DOMINION - quake stomp'] }
  };
  D.RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical'];
  D.RMULT = [1, 1.45, 2.1, 3.0, 4.4, 6.5];   // compressed from 1..9 so rarity no longer multiplies runaway with level/forge/skills
  D.RSALV = [1, 2, 5, 12, 30, 80];
  D.RCOL = { common: '#b8b0a8', uncommon: '#6fd06a', rare: '#7ab8ff', epic: '#b07cff', legendary: '#ffb040', mythical: '#ff5a78' };
  D.MYTHIC = 5;
  D.TYPES = ['melee', 'ranged', 'healer', 'mage'];
  D.TYPE = {
    melee: { name: 'MELEE', dmg: 15, rate: 1.0, range: 50, skill: 'Steps out along the outer walls to intercept foes and cleaves an arc in front.' },
    ranged: { name: 'RANGED', dmg: 9, rate: 1.5, range: 140, skill: 'Shifts along the battlements and fires bolts (+50% dmg on foes inside the circle).' },
    healer: { name: 'HEALER', dmg: 0, rate: 0.7, range: 0, heal: 7, skill: 'Pulses by the gatehouse, mending the citadel while the circle guards it.' },
    mage: { name: 'MAGE', dmg: 12, rate: 0.55, range: 125, aoe: 21, skill: 'Casts arcane orbs that burst in an AoE. The rarest class.' }
  };
  D.MYTH = {
    tree: { name: 'GROVE LOCK', desc: 'Every 9s a thorn zone erupts under the thickest pack: AoE STUN 2.5s (bosses 1s).', cd: 9 },
    fire: { name: 'METEOR RAIN', desc: 'Every 8s meteors crash around the circle: burning AoE that ignores armor.', cd: 8 },
    light: { name: 'SUNBREAK BEAM', desc: 'Every 7s a piercing beam cuts the arena, hitting every foe in its line, shields or not.', cd: 7 },
    dark: { name: 'SOUL HARVEST', desc: 'Every 10s foes under 25% HP are reaped (bosses 5% max HP) and the citadel heals.', cd: 10 },
    rock: { name: 'FAULT QUAKE', desc: 'Every 9s the ground splits: AoE STUN 1.5s, cracks pillars and refills the stone shield.', cd: 9 }
  };
  D.ASC_MAX = 5;
  D.ASC_COST = [1, 2, 3, 5, 8];
  D.RECRUIT_COST = 50;
  D.FORGE_MAX = 10;
  D.forgeCost = (lvl) => Math.round(4 * Math.pow(1.55, lvl - 1));
  /* anti-runaway: additive damage pools (skills + king + hymn + traits + temper) are summed first, then soft-capped so stacking sources never multiply into a wall */
  D.softCap = (x) => (x <= 1.5 ? x : 1.5 + (x - 1.5) * 0.5);
  D.LVL_STEP = 0.12;   // per soldier level (was 0.20)
  D.MERGE_COST = [4, 10, 24, 60];   // common..epic -> next rarity (legendary is the merge cap; mythicals only drop)

  /* ---- roster: 210 units from the generated table. id = <rarity>_<element>_<1..7> ---- */
  D.UNIT = {}; D.UNITS = [];
  (OB.ROSTER || []).forEach((r) => { const u = { id: r[0], ri: r[1], rarity: D.RARITIES[r[1]], element: r[2], n: r[3], type: r[4], name: r[5], row: r[6], weapon: r[7] || '' }; D.UNIT[u.id] = u; D.UNITS.push(u); });
  /* normalise old ids ("melee_rare_2_fire") from a v1 save to the new roster */
  D.canon = (id) => {
    id = String(id || ''); if (D.UNIT[id]) return id;
    const p = id.split('_');
    if (p.length === 4 && D.RARITIES.indexOf(p[1]) >= 0) { const k = p[1] + '_' + p[3] + '_' + Math.max(1, Math.min(7, +p[2] || 1)); if (D.UNIT[k]) return k; }
    return null;
  };
  D.parseCard = (id) => { const c = D.canon(id); return c ? D.UNIT[c] : null; };
  D.rarityOdds = (stage) => {
    const s = stage | 0, my = 0.004 + 0.0016 * s, lg = 0.02 + 0.006 * s, ep = 0.055 + 0.008 * s, ra = 0.12 + 0.01 * s, un = 0.28;
    return [1 - my - lg - ep - ra - un, un, ra, ep, lg, my];   // rarity is decoupled from account power on purpose
  };
  D.randomCard = (odds) => {
    const o = odds || D.rarityOdds(0); let r = Math.random(), ri = 0;
    for (let i = 0; i < o.length; i++) { if (r < o[i]) { ri = i; break; } r -= o[i]; ri = i; }
    return D.RARITIES[ri] + '_' + OB.U.pick(D.ELEMENTS) + '_' + OB.U.ri(1, 7);
  };
  /* dropped soldier starting level scales with player strength (stage, upgrades, crowns) */
  D.power = (save, stage) => { const sk = Object.keys(save.skills || {}).reduce((a, k) => a + (save.skills[k] || 0), 0); return sk * 0.1 + (stage | 0) * 1.1 + Math.min(3, (save.crowns || 0) * 0.35); };
  D.dropLevel = (save, stage) => OB.U.clamp(1 + Math.round(D.power(save, stage) * OB.U.rand(0.45, 1.05)), 1, D.FORGE_MAX);

  /* ---- six maps, each with an enemy-advantage rule ---- */
  /* hpMul curve 1 / 3.5 / 10 / 26 / 65 / 150 (was 1 / 5 / 18 / 60 / 200 / 700); waves 6 > 7 > 8 > 9 > 10 > 12. Boss HP = 800 x hpMul. */
  D.STAGES = [
    { name: 'CHAPEL CRYPT', roman: 'I', waves: 6, hpMul: 1, cnt: 0, rule: 'revive', ruleName: 'RESTLESS DEAD', ruleTip: 'Unburned corpses rise once. Burn them or stand the circle on them.', boss: { id: 'boss0', name: 'ASHEN DEACON', hp: 800 }, mini: { wave: 4, id: 'boss0', name: 'ASHEN HERALD', hp: 240 }, tint: [1, 0.9, 1.05] },
    { name: 'BELL BELFRY', roman: 'II', waves: 7, hpMul: 3.5, cnt: 5, rule: 'bell', ruleName: 'TOLLING BELLS', ruleTip: 'Bells toll every 14s: foes surge with a speed burst.', boss: { id: 'boss1', name: 'BELL KEEPER', hp: 2800 }, tint: [1.1, 0.95, 0.8] },
    { name: 'SUNKEN OSSUARY', roman: 'III', waves: 8, hpMul: 10, cnt: 10, rule: 'water', ruleName: 'SHALLOW WATER', ruleTip: 'Water slows the circle outside the dry stone around the citadel.', boss: { id: 'boss2', name: 'DROWNED ABBOT', hp: 8000 }, tint: [0.8, 0.95, 1.15] },
    { name: 'ASHEN NAVE', roman: 'IV', waves: 9, hpMul: 26, cnt: 15, rule: 'ash', ruleName: 'DRIFTING ASH', ruleTip: 'Ash shrouds distant foes. Ranged units cannot see them until the circle or the walls reveal them.', boss: { id: 'boss3', name: 'CINDER SERAPH', hp: 20800 }, tint: [1.12, 0.85, 0.85] },
    { name: 'IRON RELIQUARY', roman: 'V', waves: 10, hpMul: 65, cnt: 20, rule: 'pillar', ruleName: 'ARMORED PILLARS', ruleTip: 'Foes near iron pillars take 70% less ranged damage. Hold the circle on a pillar to crack it.', boss: { id: 'boss4', name: 'IRON COLOSSUS', hp: 52000 }, tint: [0.92, 0.95, 1.08] },
    { name: 'GILDED THRONE VAULT', roman: 'VI', waves: 12, hpMul: 150, cnt: 25, rule: 'mimic', ruleName: 'GREEDY MIMICS', ruleTip: 'Mimics siphon gold with every hit on the citadel. Kill them to win it back.', boss: { id: 'boss5', name: 'GILDED KING', hp: 120000 }, tint: [1.15, 1.0, 0.7] }
  ];
  /* hub-room unlocks: highest wave ever reached in any run (Save.maxWave) */
  D.GATES = { shop: 2, king: 3, smith: 4 };
  D.LEAGUES = [{ name: 'UNRANKED', wave: 0 }, { name: 'BRONZE', wave: 8 }, { name: 'SILVER', wave: 16 }, { name: 'GOLD', wave: 26 }, { name: 'OBSIDIAN', wave: 38 }, { name: 'CROWN', wave: 52 }];
  /* enemy archetypes (hp is multiplied by map hpMul and wave growth). a/b = the two unique archetypes of each map. */
  D.ENEMY = {
    swarm: { hp: 11, spd: 27, dmg: 3, r: 5, coin: 0.6, w: 16 },
    brute: { hp: 52, spd: 14, dmg: 9, r: 8, coin: 2.2, w: 24 },
    blade: { hp: 32, spd: 46, dmg: 6, r: 6, coin: 2, w: 20, elite: true },
    caster: { hp: 28, spd: 20, dmg: 6, r: 6, coin: 2.4, w: 20, stop: 78, elite: true },
    carrier: { hp: 30, spd: 17, dmg: 2, r: 7, coin: 8, w: 20 },
    mimic: { hp: 44, spd: 22, dmg: 5, r: 7, coin: 3, w: 20, steals: true }
  };
  D.enemySprite = (type, stage) => type === 'swarm' ? 'e' + stage + 'a' : type === 'brute' ? 'e' + stage + 'b' : type === 'blade' ? 'e' + stage + '_blade' : type === 'caster' ? 'e' + stage + '_caster' : type;
  D.waveGrowth = 1.36;
  /* per-wave HP growth: steady up to wave 12, then a gentler tail so the endless Crown League stays a ladder rather than a cliff */
  D.growth = (w) => (w <= 12 ? Math.pow(D.waveGrowth, w - 1) : Math.pow(D.waveGrowth, 11) * Math.pow(1.13, w - 12));

  /* ---- Siege Decrees: the Fate Roll between waves. Every roll hurts or helps the ENEMY; reward mult follows the risk ---- */
  D.DECREES = [
    { id: 'hide', kind: 'buff', name: 'IRON HIDE', desc: 'Enemy HP +35%', reward: 1.4, hp: 1.35 },
    { id: 'rage', kind: 'buff', name: 'BLOODLUST', desc: 'Enemy speed +30%', reward: 1.3, spd: 1.3 },
    { id: 'edge', kind: 'buff', name: 'SHARPENED BLADES', desc: 'Enemy damage +50%', reward: 1.3, dmg: 1.5 },
    { id: 'horde', kind: 'buff', name: 'ENDLESS HORDE', desc: '+40% enemies', reward: 1.5, count: 1.4 },
    { id: 'regen', kind: 'buff', name: 'GRAVE MEND', desc: 'Enemies regenerate 2.5%/s', reward: 1.35, regen: 0.025 },
    { id: 'phalanx', kind: 'buff', name: 'PHALANX', desc: '30% of foes are armored (-60% circle dmg)', reward: 1.5, armor: 0.3 },
    { id: 'flank', kind: 'buff', name: 'ENCIRCLEMENT', desc: 'Foes come from every side', reward: 1.25, ring: true },
    { id: 'elite', kind: 'buff', name: 'WARBAND', desc: 'Twice the elites', reward: 1.6, elite: 2 },
    { id: 'frail', kind: 'nerf', name: 'FRAIL FLESH', desc: 'Enemy HP -25%', reward: 0.8, hp: 0.75 },
    { id: 'slug', kind: 'nerf', name: 'LEADEN LIMBS', desc: 'Enemy speed -25%', reward: 0.85, spd: 0.75 },
    { id: 'cowed', kind: 'nerf', name: 'COWED', desc: 'Enemy damage -40%', reward: 0.8, dmg: 0.6 },
    { id: 'thin', kind: 'nerf', name: 'THIN RANKS', desc: '-30% enemies', reward: 0.7, count: 0.7 },
    { id: 'brittle', kind: 'nerf', name: 'BRITTLE BONES', desc: 'Enemies take +25% damage', reward: 0.75, vuln: 0.25 }
  ];

  /* ---- Skill tree: grid positions are orthogonal; each node max 5 levels (unlock nodes: 1). ---- */
  D.BRANCH = {
    A: { name: 'CITADEL', c: '#6ab0ff' }, B: { name: 'COINS', c: '#f0c858' }, C: { name: 'DAMAGE', c: '#ff5a5a' },
    D: { name: 'SOLDIERS', c: '#b8a8c8' }, E: { name: 'CURSOR', c: '#c58aff' }, F: { name: 'SYNERGY', c: '#4fe0c0' }, K: { name: 'KING', c: '#ff7ad0' }
  };
  const N = (id, br, name, stat, per, unit, desc, gx, gy, parent, tier, key, max) => ({ id, br, name, stat, per, unit, desc, gx, gy, parent, tier, key: !!key, max: max || 5, unlock: max === 1 });
  D.NODES = [
    N('A1', 'A', 'REINFORCED WALLS', 'hp', 0.2, '%', 'Citadel max HP', 0, -1, null, 0),
    N('A2', 'A', 'MASON REPAIR', 'regen', 0.6, 'hp/s', 'Citadel regeneration', 0, -2, 'A1', 1),
    N('A3', 'A', 'STONE AEGIS', 'shield', 12, '', 'Shield absorbed each wave', 0, -3, 'A2', 2),
    N('A4', 'A', 'BASTION SPIKES', 'thorns', 3, 'dps', 'Foes touching the walls take dmg', 1, -3, 'A3', 3, true),
    N('A5', 'A', 'BURST TOWER', 'burstTower', 1, '', 'UNLOCKS the tower shockwave arc (double-tap)', 2, -3, 'A4', 4, true, 1),
    N('B1', 'B', 'GREEDY HANDS', 'coin', 0.15, '%', 'Coins from every kill', 1, 0, null, 0),
    N('B2', 'B', 'LOADSTONE', 'magnet', 14, 'px', 'Coin magnet radius', 2, 0, 'B1', 1),
    N('B3', 'B', 'TITHE COLLECTOR', 'goldDrop', 0.2, '%', 'Gold carrier loot, chest rewards', 3, 0, 'B2', 2),
    N('B4', 'B', 'MIDAS TOUCH', 'midas', 0.06, '%', 'Chance to double any coin drop', 3, -1, 'B3', 3, true),
    N('C1', 'C', 'SHARP CIRCLE', 'cursorDmg', 0.25, '%', 'Circle damage', 0, 1, null, 0),
    N('C2', 'C', 'KEEN EDGE', 'crit', 0.04, '%', 'Critical hit chance', 0, 2, 'C1', 1),
    N('C3', 'C', 'CRUEL EDGE', 'critDmg', 0.25, '%', 'Critical hit damage', 0, 3, 'C2', 2),
    N('C4', 'C', 'EXECUTIONER', 'execute', 0.04, '%', 'Execute foes below this HP', -1, 3, 'C3', 3, true),
    N('D1', 'D', 'BARRACKS', 'heroDmg', 0.15, '%', 'Soldier damage', -1, 0, null, 0),
    N('D2', 'D', 'DRILL SERGEANT', 'heroRate', 0.08, '%', 'Soldier attack speed', -2, 0, 'D1', 1),
    N('D3', 'D', 'RECRUITER LUCK', 'luck', 0.25, '%', 'Card drops, cheaper recruits', -3, 0, 'D2', 2),
    N('D4', 'D', 'BATTLE HYMN', 'hymn', 0.04, '%', 'Soldier dmg per equipped soldier', -3, 1, 'D3', 3, true),
    N('E1', 'E', 'WIDE CIRCLE', 'radius', 0.1, '%', 'Circle radius', 2, 1, 'B2', 1),
    N('E2', 'E', 'QUICK CHARGE', 'burstCharge', 0.2, '%', 'BURST CIRCLE charge speed', 2, 2, 'E1', 2),
    N('E3', 'E', 'SWIFT TAP', 'circleCharge', 0.2, '%', 'BURST TOWER charge speed', 2, 3, 'E2', 2),
    N('E4', 'E', 'ECLIPSE RING', 'eclipse', 0.2, '%', 'Both burst powers', 3, 3, 'E3', 3, true),
    N('E5', 'E', 'BURST CIRCLE', 'burstCircle', 1, '', 'UNLOCKS the golden burst arc (double-tap)', 4, 3, 'E4', 4, true, 1),
    N('F1', 'F', 'RESONANCE', 'resonance', 0.15, '%', 'Element effect power', -2, -1, 'D2', 1),
    N('F2', 'F', 'ARCANE FOCUS', 'arcane', 0.12, '%', 'Mage AoE power, healer power', -2, -2, 'F1', 2),
    N('F3', 'F', 'ELEMENT PRISM', 'prism', 0.4, '', 'Bonus element count at Lv3 / Lv5', -2, -3, 'F2', 2),
    N('F4', 'F', 'DOMINION RITE', 'dominion', 0.15, '%', 'Faster Dominion pulses', -3, -3, 'F3', 3, true),
    /* KING branch: buffs the King in the Throne Room (global, never on the battlefield). Locked until the King unlocks at Wave 3. */
    N('K1', 'K', 'ROYAL TITHE', 'kGold', 0.06, '%', 'King: gold gain', 1, 1, null, 0),
    N('K2', 'K', 'WAR DECREE', 'kDmg', 0.05, '%', 'King: soldier damage', 1, 2, 'K1', 1),
    N('K3', 'K', 'CROWN OF REACH', 'kRadius', 0.04, '%', 'King: circle radius + 1% crit per level', 1, 3, 'K2', 2),
    N('K4', 'K', 'ROYAL GUARD', 'kHp', 0.08, '%', 'King: Citadel HP and drop luck', 1, 4, 'K3', 3, true),
    N('K5', 'K', 'DIVINE RIGHT', 'kMult', 0.1, '%', 'ALL King buffs amplified', 2, 4, 'K4', 4, true)
  ];
  D.NODE = {};
  D.NODES.forEach((n) => (D.NODE[n.id] = n));
  D.nodeCost = (n, lvl) => Math.round([20, 40, 110, 200, 900][n.tier] * Math.pow(1.8, lvl));   // tiers 0/1 eased from 34/62 for a faster first hour
  D.nodeCrown = (n, lvl) => (n.tier === 4 && lvl === 0 ? 2 : n.key && lvl === 0 ? 1 : 0);
  /* 8x8 glyphs, '#'=light '+'=mid. Each node has its own icon; rendered doubled into a 16x16 pixel icon. */
  D.GLYPH = {
    A5: ['#..##..#', '#.####.#', '.######.', '..#++#..', '.#+##+#.', '#++##++#', '#.#..#.#', '########'],
    E5: ['..####..', '.#....#.', '#..##..#', '#.#++#.#', '#.#++#.#', '#..##..#', '.#....#.', '..####..'],
    A1: ['#.#.#.#.', '########', '#++##++#', '#++##++#', '########', '#++##++#', '#++##++#', '########'],
    A2: ['..####..', '.######.', '.##++##.', '...++...', '...++...', '...++...', '...++...', '...##...'],
    A3: ['########', '#++++++#', '#++##++#', '#+####+#', '.#+##+#.', '.##++##.', '..####..', '...##...'],
    A4: ['#.#..#.#', '########', '.#++++#.', '.#+##+#.', '.#++++#.', '##+##+##', '#.####.#', '#......#'],
    B1: ['..####..', '.#++++#.', '#++##++#', '#+#++#+#', '#+#++#+#', '#++##++#', '.#++++#.', '..####..'],
    B2: ['##....##', '#+....+#', '#+....+#', '#+....+#', '##.##.##', '.#+##+#.', '.#+##+#.', '..####..'],
    B3: ['..#..#..', '...##...', '..####..', '.#++++#.', '#++##++#', '#++##++#', '#++++++#', '.######.'],
    B4: ['#..#..#.', '##.##.##', '########', '#++##++#', '########', '#++++++#', '########', '........'],
    C1: ['...##...', '..#++#..', '.#+..+#.', '##+..+##', '##+..+##', '.#+..+#.', '..#++#..', '...##...'],
    C2: ['...##...', '...##...', '.######.', '########', '.######.', '..####..', '.##..##.', '##....##'],
    C3: ['#......#', '##....##', '.##..##.', '..####..', '..####..', '.##..##.', '##.++.##', '#..++..#'],
    C4: ['.######.', '########', '#++##++#', '#++##++#', '########', '.#.##.#.', '.######.', '..#..#..'],
    D1: ['......##', '.....###', '....###.', '#..###..', '##.##...', '.###....', '.###....', '#..#....'],
    D2: ['..####..', '.######.', '########', '#++++++#', '#+#++#+#', '#++++++#', '##....##', '##....##'],
    D3: ['.######.', '.#++++#.', '.#+##+#.', '.#++++#.', '.#+##+#.', '.#++++#.', '.#++++#.', '.######.'],
    D4: ['...####.', '...#..#.', '...#..#.', '...#.##.', '.###.##.', '####..#.', '####....', '.##.....'],
    E1: ['#..##..#', '.#....#.', '........', '#..++..#', '#..++..#', '........', '.#....#.', '#..##..#'],
    E2: ['....###.', '...###..', '..###...', '.######.', '...###..', '..##....', '.##.....', '##......'],
    E3: ['...##...', '...##...', '...##...', '.######.', '########', '########', '.######.', '..####..'],
    E4: ['..####..', '.##++##.', '##+..###', '#++...##', '#++...##', '##+..###', '.##++##.', '..####..'],
    F1: ['........', '##....##', '#+#..#+#', '#++##++#', '.#++++#.', '..####..', '........', '........'],
    F2: ['.###....', '#...#...', '#.#.#...', '#.#.####', '..#.#..#', '..#.#.##', '...###..', '........'],
    F3: ['...##...', '..####..', '.##++##.', '##++++##', '.##++##.', '..####..', '...##...', '........'],
    K1: ['.#.##.#.', '.######.', '#++##++#', '#+#++#+#', '#++##++#', '.######.', '..####..', '...##...'],
    K2: ['#..##..#', '#.####.#', '########', '#++##++#', '.#+##+#.', '..#++#..', '...##...', '...##...'],
    K3: ['#.#.#.#.', '########', '########', '#++++++#', '#+#++#+#', '#++++++#', '.######.', '..#..#..'],
    K4: ['.######.', '#++##++#', '#+####+#', '#++##++#', '.#+##+#.', '..#++#..', '..####..', '...##...'],
    K5: ['#.#..#.#', '########', '.#+##+#.', '#++##++#', '#++##++#', '.#+##+#.', '.######.', '########'],
    F4: ['..#..#..', '.##.##..', '.######.', '########', '#++++++#', '#+#++#+#', '#++++++#', '.######.']
  };

  D.skillStats = (skills) => {
    const S = {};
    D.NODES.forEach((n) => { S[n.stat] = (skills && skills[n.id] ? skills[n.id] : 0) * n.per; });
    S.prismCount = Math.floor((S.prism || 0) + 0.001);
    S.hasBurstTower = (S.burstTower || 0) > 0; S.hasBurstCircle = (S.burstCircle || 0) > 0;
    return S;
  };
  D.lvl = (skills, id) => (skills && skills[id]) || 0;
})(window.OB);
