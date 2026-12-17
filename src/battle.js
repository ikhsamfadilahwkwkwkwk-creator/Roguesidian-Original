/* Battle simulation (DOM-free so it can be balance-tested in Node). World units = sprite pixels.
   Roguesidian rules: patrolling soldiers, 6 map rules, Siege Decrees, locked bursts, level-scaled drops, mythic skills. */
window.OB = window.OB || {};
(function (OB) {
  const U = OB.U, D = OB.D;
  const sfx = (n, a, b, c) => { const A = OB.Audio; if (A && A[n]) A[n](a, b, c); };
  const CAST_A = 32, CAST_B = 22, TAU = Math.PI * 2;
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const SOCK_ORDER = [2, 3, 0, 1, 4, 5, 6];
  const BODY_COL = [['#e8e0c8', '#8a8470'], ['#d0a040', '#6a4a2a'], ['#7ab0aa', '#35605c'], ['#6a5a5a', '#ff8040'], ['#9a9ea8', '#e8c860'], ['#e8c060', '#a87820']];

  class Battle {
    static heroStat(h, skills, g) {
      const c = h && D.parseCard(h.card); if (!c) return null;
      const M = OB.Meta, T = D.TYPE[c.type], S = D.skillStats(skills || {}), asc = h.asc || 0, lvl = h.lvl || 1, tmp = h.tmp | 0;
      g = g || (M && OB.Save.data ? M.globals(OB.Save.data) : { dmg: 0 });
      const tr = h.trait && M && M.TRAIT[h.trait.id], tv = tr ? M.traitVal(h.trait) : 0, tb = (st) => (tr && tr.stat === st ? tv : 0);
      /* anti-runaway: level / rarity / ascension multiply, but every additive damage source (skills + King + gems + hoard + trait) shares ONE soft-capped pool */
      const rm = D.RMULT[c.ri], lm = 1 + D.LVL_STEP * (lvl - 1) + 0.06 * tmp, am = 1 + 0.2 * asc, pool = 1 + D.softCap(S.heroDmg + (g.dmg || 0) + tb('dmg'));
      return { h, c, type: c.type, el: c.element, ri: c.ri, rarity: c.rarity, lvl, asc, tmp, trait: h.trait || null, name: c.name,
        dmg: T.dmg * rm * lm * am * pool * (c.type === 'mage' ? 1 + S.arcane : 1), rate: T.rate * (1 + 0.02 * (lvl - 1)) * (1 + S.heroRate) * (1 + 0.03 * tmp) * (1 + tb('rate')),
        range: Math.round(T.range * (1 + tb('range'))), heal: (T.heal || 0) * rm * lm * am * (1 + S.arcane) * (1 + tb('heal')), aoe: T.aoe ? Math.round(T.aoe * (1 + S.arcane)) : 0, myth: c.ri === D.MYTHIC };
    }
    static counts(save) {
      const cnt = { light: 0, fire: 0, dark: 0, tree: 0, rock: 0 };
      (save.slots || []).forEach((id) => { const h = id != null && OB.Save.hero(id); const c = h && D.parseCard(h.card); if (c) cnt[c.element]++; });
      const S = D.skillStats(save.skills);
      let dom = null, best = 0;
      D.ELEMENTS.forEach((e) => { if (cnt[e] > best) { best = cnt[e]; dom = e; } });
      if (dom && S.prismCount > 0) cnt[dom] += S.prismCount;
      const tier = {}; D.ELEMENTS.forEach((e) => { tier[e] = cnt[e] >= 4 ? 3 : cnt[e] >= 3 ? 2 : cnt[e] >= 2 ? 1 : 0; });
      let aura = null, bt = 0, bc = 0;
      D.ELEMENTS.forEach((e) => { if (tier[e] > 0 && (tier[e] > bt || (tier[e] === bt && cnt[e] > bc))) { aura = e; bt = tier[e]; bc = cnt[e]; } });
      const od = {}; D.ELEMENTS.forEach((e) => { od[e] = cnt[e] >= 7 ? 2 : cnt[e] >= 5 ? 1 : 0; });   // Elemental Dominions: 5/7 = Overdrive I, 7/7 = Overdrive II
      return { cnt, tier, aura, od };
    }
    static castleTier(skills) { const s = Object.keys(skills || {}).reduce((a, k) => a + (skills[k] || 0), 0); return 1 + (s >= 14) + (s >= 36); }

    constructor(save, stage, W, H, o) {
      o = o || {};
      this.save = save; this.stage = U.clamp(stage | 0, 0, D.STAGES.length - 1); this.st = D.STAGES[this.stage];
      this.endless = !!o.endless; if (this.endless) { this.stage = D.STAGES.length - 1; this.st = Object.assign({}, D.STAGES[this.stage], { waves: Infinity }); }
      this.prep = !!o.prep; this.W = W; this.H = H; this.cx = Math.round(W / 2); this.cy = Math.round(H / 2);
      this.S = D.skillStats(save.skills); this.g = OB.Meta.globals(save);
      this.boon = { cursorDmg: 0, radius: 0, tick: 0, crit: 0, coin: 0, heroDmg: 0, burstCharge: 0, knock: 0, magnet: 0, ember: 0, shield: 0 };
      this.dec = Battle.noDecree(); this.decree = null;
      this.t = 0; this.wave = 0; this.state = this.prep ? 'prep' : 'intro'; this.stateT = 0;
      this.enemies = []; this.proj = []; this.coins = []; this.parts = []; this.floats = []; this.objs = []; this.rings = []; this.beams = []; this.ev = [];
      this.tele = []; this.zones = []; this.corpses = []; this.fly = []; this.debris = [];
      this.shake = 0; this.combo = 0; this.comboT = 0; this.goldenT = 0; this.hitStop = 0; this.fx = { boss: 0, hurt: 0, bell: 0, toll: 0 };
      this.run = { coins: 0, shards: 0, sigils: 0, cards: [], kills: 0, wave: 0, boss: false, dmgBy: {}, killsBy: {}, bosses: [], unlocked: [], trophies: [], crownsWon: 0, mini: false };
      this.cursor = { x: this.cx, y: this.cy + 62, tx: this.cx, ty: this.cy + 62, tickT: 0, burst: 0, circle: 0, surge: 0, pulse: 0, hits: 0 };
      this.queue = []; this.spawnT = 0; this.waveSpawning = false; this.guaranteed = false; this.domT = {}; this.enrage = 0; this.bellT = 9; this.stoneT = 0; this.lastStealToast = 0;
      this.pillars = []; this.islands = [];
      if (this.st.rule === 'pillar') this.pillars = [[-0.27, -0.3], [0.27, -0.3], [-0.31, 0.3], [0.31, 0.3]].map((p) => ({ x: Math.round(this.cx + p[0] * W), y: Math.round(this.cy + p[1] * H), crack: 0, cracked: false }));
      if (this.st.rule === 'water') this.islands = [[-0.3, -0.2, 20], [0.32, 0.12, 18], [-0.12, 0.34, 17], [0.14, -0.36, 16]].map((p) => ({ x: Math.round(this.cx + p[0] * W), y: Math.round(this.cy + p[1] * H), r: p[2] }));
      const mx = Math.round(120 * (1 + this.S.hp + this.g.hp));
      this.castle = { hp: mx, max: mx, shield: 0, shieldMax: 0, flash: 0, hitT: 99, tier: Battle.castleTier(save.skills), hurtSfx: 0 };
      this.sockets = OB.CASTLE.sockets[this.castle.tier];
      this.refreshLoadout();
    }
    static noDecree() { return { hp: 1, spd: 1, dmg: 1, count: 1, regen: 0, armor: 0, ring: false, elite: 1, vuln: 0, reward: 1 }; }
    ox() { return this.cx - OB.CASTLE.w / 2; }
    oy() { return this.cy - OB.CASTLE.h / 2 - 4; }
    sock(i) { const s = (this.sockets || OB.CASTLE.sockets[1])[i]; return { x: this.ox() + s[0], y: this.oy() + s[1] }; }
    pw() { return 1 + this.S.resonance; }
    cursorBase() { return 6 * (1 + this.S.cursorDmg + this.boon.cursorDmg) * (this.cursor.surge > 0 ? 1.8 : 1); }
    radius() { return 26 * (1 + this.S.radius + this.boon.radius + this.g.radius) * (this.cursor.surge > 0 ? 1.45 : 1); }
    emit(t, o) { this.ev.push(Object.assign({ t }, o || {})); }
    rewardMul() { return this.dec.reward; }

    /* ---------- loadout + courtyard layout (role-based stations) ---------- */
    refreshLoadout() {
      const save = this.save, c = Battle.counts(save);
      this.cnt = c.cnt; this.tier = c.tier; this.aura = c.aura; this.od = c.od; this.g = OB.Meta.globals(save);
      const old = this.units || [];
      this.units = (save.slots || []).map((id, i) => {
        const h = id != null ? OB.Save.hero(id) : null; const st = h ? Battle.heroStat(h, save.skills, this.g) : null;
        if (!st) return null;
        const prev = old.find((u) => u && u.st.h.id === h.id);
        return { i, st, cd: Math.random() * 0.5, kick: 0, glow: 0, off: 0, face: 1, healCd: 0, x: prev ? prev.x : 0, y: prev ? prev.y : 0, hx: 0, hy: 0, ang: 0, hang: 0, leash: 8, cast: 0, myth: Math.random() * 3, role: st.type, aim: 0, ph: Math.random() * 6.28, moved: !!prev };
      });
      this.heroCount = this.units.filter(Boolean).length;
      this.knockMul = 1 + 0.35 * this.tier.rock + 0.15 * this.od.rock;
      const cs = this.castle; if (cs) { const nm = Math.round(120 * (1 + this.S.hp + this.g.hp)); if (nm !== cs.max) { cs.hp = Math.round(cs.hp * nm / cs.max); cs.max = nm; } }
      this.layout();
    }
    ringPt(a) { return { x: this.cx + Math.cos(a) * 47, y: this.cy + 7 + Math.sin(a) * 35 }; }
    layout() {
      const us = this.units.filter(Boolean), mel = us.filter((u) => u.role === 'melee'), hea = us.filter((u) => u.role === 'healer'), rng = us.filter((u) => u.role === 'ranged' || u.role === 'mage');
      mel.forEach((u, k) => { u.hang = mel.length === 1 ? Math.PI / 2 : Math.PI * (0.08 + 0.84 * (k / (mel.length - 1))); const p = this.ringPt(u.hang); u.hx = p.x; u.hy = p.y; u.leash = 20; u.ang = u.hang; });
      hea.forEach((u, k) => { u.hx = this.ox() + OB.CASTLE.gate[0] + (k - (hea.length - 1) / 2) * 11; u.hy = this.oy() + OB.CASTLE.gate[1] + 6; u.leash = 7; });
      rng.forEach((u, k) => { const s = this.sock(SOCK_ORDER[k % 7]); u.hx = s.x; u.hy = s.y; u.leash = 7; });
      us.forEach((u) => { if (!u.moved) { u.x = u.hx; u.y = u.hy; } });
    }
    sync() { this.refreshLoadout(); }

    /* ---------- control ---------- */
    moveCursor(x, y) { this.cursor.tx = U.clamp(x, 4, this.W - 4); this.cursor.ty = U.clamp(y, 4, this.H - 4); }
    burst() {
      const c = this.cursor, S = this.S;
      if (this.state !== 'fight' && this.state !== 'intro') return false;
      if (S.hasBurstCircle && c.burst >= 1) {   // BURST CIRCLE: golden arc, detonates at the cursor
        c.burst = 0; c.pulse = 0.4; const R = 74 * (1 + S.eclipse), base = this.cursorBase() * 7 * (1 + S.eclipse);
        this.rings.push({ x: c.x, y: c.y, r: 4, max: R, life: 0.45, t: 0.45, c: '#ffe9a0' });
        this.enemies.slice().forEach((e) => { if (U.d2(e.x, e.y, c.x, c.y) < (R + e.r) * (R + e.r)) { this.damage(e, base, { src: 'burst', kb: 260, ox: c.x, oy: c.y }); this.applyAll(e); } });
        this.shake = Math.max(this.shake, 7); this.hitStop = 0.05; sfx('burst'); this.burstParts(c.x, c.y, '#ffe9a0', 26);
        return true;
      }
      if (S.hasBurstTower && c.circle >= 1) {   // BURST TOWER: cyan arc, shockwave from the citadel
        c.circle = 0; const R = 125, base = this.cursorBase() * 3 * (1 + S.eclipse);
        this.rings.push({ x: this.cx, y: this.cy, r: 8, max: R, life: 0.55, t: 0.55, c: '#8fe6ff', big: true });
        this.enemies.slice().forEach((e) => { if (U.d2(e.x, e.y, this.cx, this.cy) < (R + e.r) * (R + e.r)) { this.damage(e, base, { src: 'burst', kb: 200, ox: this.cx, oy: this.cy }); this.applyAll(e); } });
        this.heal(this.castle.max * 0.06); this.shake = Math.max(this.shake, 5); sfx('circle');
        return true;
      }
      return false;
    }
    heal(a) { const c = this.castle; c.hp = Math.min(c.max, c.hp + a); }
    nextWave() { if (this.state === 'cleared') this.startWave(); }
    retreat() { if (this.state === 'fight' || this.state === 'intro' || this.state === 'cleared') { this.state = 'retreat'; this.emit('end', { kind: 'retreat' }); } }

    /* ---------- Siege Decree / Fate Roll ---------- */
    rollDecree() { const buff = Math.random() < 0.5; const pool = D.DECREES.filter((d) => (d.kind === 'buff') === buff); return U.pick(pool); }
    setDecree(d) {
      this.decree = d || null; const x = Battle.noDecree();
      if (d) { x.hp = d.hp || 1; x.spd = d.spd || 1; x.dmg = d.dmg || 1; x.count = d.count || 1; x.regen = d.regen || 0; x.armor = d.armor || 0; x.ring = !!d.ring; x.elite = d.elite || 1; x.vuln = d.vuln || 0; x.reward = d.reward || 1; }
      this.dec = x;
    }

    /* ---------- waves ---------- */
    buildQueue(w) {
      const st = this.stage, n = Math.min(220, Math.round((18 + 8 * w + this.st.cnt + w * w * 0.45) * this.dec.count)), q = [];
      for (let i = 0; i < n; i++) {
        const r = Math.random(); let t = 'swarm';
        if (w >= 3 && r < 0.24) t = 'brute';
        else if (w >= 4 - Math.min(2, st >> 1) && r < 0.32) t = 'blade';
        else if (w >= 5 && r < 0.38) t = 'caster';
        else if (w >= 2 && r < 0.44) t = st === 5 && Math.random() < 0.55 ? 'mimic' : 'carrier';
        q.push(t);
      }
      for (let k = 1; k < this.dec.elite; k++) { q.push('blade'); q.push('caster'); }
      if (w >= 3 && !q.includes('carrier')) q.push('carrier');
      if (st === 5 && w >= 2 && !q.includes('mimic')) q.push('mimic');
      if (!this.endless && this.st.mini && w === this.st.mini.wave) q.push('mini');   // Stage I wave-4 mini-boss: early Crowns + momentum
      if (this.endless ? w % 10 === 0 : w === this.st.waves) q.push('boss');
      return q;
    }
    startWave() {
      this.wave++; this.run.wave = this.wave; this.state = 'fight'; this.stateT = 0; sfx('setScene', 'wave'); sfx('setIntensity', this.endless ? Math.min(1, 0.4 + this.wave * 0.02) : this.wave / this.st.waves);
      const sv = this.save, before = sv.maxWave | 0;
      if (this.wave > before) { sv.maxWave = this.wave; OB.Meta.newGates(before, this.wave).forEach((k) => { this.run.unlocked.push(k); this.emit('toast', { text: OB.Meta.ROOMS[k].name + ' UNLOCKED!', c: '#ffe9a0' }); }); OB.Save.save(); }
      if (this.wave === 1) D.ELEMENTS.forEach((e) => { if (this.od[e] > 0) this.emit('toast', { text: D.EL[e].name + ' DOMINION OVERDRIVE ' + (this.od[e] === 2 ? 'II (7/7)' : 'I (5/7)'), c: D.EL[e].c }); });
      this.queue = this.buildQueue(this.wave); this.spawnT = 0; this.waveSpawning = true; this.waveKills = 0;
      const ms = this.S.shield + 18 * this.tier.rock * this.pw();
      this.castle.shieldMax = ms; this.castle.shield = Math.max(this.castle.shield, ms);
      this.pillars.forEach((p) => { p.crack = 0; p.cracked = false; });
      this.corpses.length = 0; this.bellT = 9;
      if (this.wave >= 2 && !this.objs.length && Math.random() < 0.7) this.spawnObj();
      this.emit('wave', { wave: this.wave });
    }
    spawnObj() {
      const kind = Math.random() < 0.55 ? 'chest' : 'shrine', a = U.rand(0, TAU);
      this.objs.push({ kind, x: Math.round(this.cx + Math.cos(a) * this.W * 0.34), y: Math.round(this.cy + Math.sin(a) * this.H * 0.32), prog: 0, life: 18, need: 2.2, v: U.ri(0, 2) });
    }
    edgePos(a, jit) {
      const rx = this.W / 2 + 8 + (jit || 0), ry = this.H / 2 + 8 + (jit || 0);
      return { x: this.cx + Math.cos(a) * rx, y: this.cy + Math.sin(a) * ry };
    }
    mkEnemy(type, x, y) {
      const def = D.ENEMY[type] || D.ENEMY.swarm, dc = this.dec;
      const hp = def.hp * this.st.hpMul * D.growth(this.wave) * dc.hp;
      const e = { type, def, x, y, vx: 0, vy: 0, hp, max: hp, spd: def.spd * U.rand(0.78, 1.28) * dc.spd, dmg: def.dmg * (1 + this.stage * 0.7) * dc.dmg, r: def.r, coin: def.coin, id: D.enemySprite(type, this.stage),
        anim: Math.random() * 3, flash: 0, burnT: 0, burnDps: 0, burnAcc: 0, slowT: 0, slowF: 0, rootT: 0, stunT: 0, mark: 0, markT: 0, cd: U.rand(1, 3), biteCd: 0.4, stop: def.stop || 0, dead: false, boss: false, elite: !!def.elite,
        armor: dc.armor > 0 && type !== 'carrier' && Math.random() < dc.armor, face: 1, wv: U.rand(0, TAU), amp: type === 'swarm' ? 9 : type === 'blade' ? 14 : 4, stolen: 0, revived: false, shroud: false, flashT: 0 };
      return e;
    }
    spawnGroup() {
      const n = Math.min(this.queue.length, this.wave === 1 ? 9 : 10 + Math.floor(this.wave / 1.5));
      const forms = this.wave === 1 ? ['arc'] : ['arc', 'pincer', 'tri', 'ring', 'pincer', 'tri'];
      const form = this.dec.ring ? 'ring' : U.pick(forms), a0 = U.rand(0, TAU);
      const angs = form === 'arc' ? [a0] : form === 'pincer' ? [a0, a0 + Math.PI] : form === 'tri' ? [a0, a0 + TAU / 3, a0 + 2 * TAU / 3] : null;
      for (let i = 0; i < n; i++) {
        const type = this.queue.shift(); if (!type) break;
        const a = form === 'ring' ? a0 + (i / n) * TAU + U.rand(-0.06, 0.06) : angs[i % angs.length] + U.rand(-0.2, 0.2);
        const p = this.edgePos(a, U.rand(0, 20));
        if (type === 'boss') this.spawnBoss(p); else if (type === 'mini') this.spawnBoss(p, this.st.mini);
        else this.enemies.push(this.mkEnemy(type, p.x, p.y));
      }
    }
    bossDef() {   // endless: a boss every 10th wave, cycling through the six map bosses with HP that follows the endless curve
      if (!this.endless) return this.st.boss;
      const k = (Math.floor(this.wave / 10) - 1) % D.STAGES.length, b = D.STAGES[k].boss, base = D.STAGES[5].boss.hp;
      return { id: b.id, name: b.name, hp: Math.round(base * D.growth(this.wave) / D.growth(12)), idx: k };
    }
    spawnBoss(p, def) {
      const light = !!def, b = this.mkEnemy('brute', p.x, p.y), bs = def || this.bossDef(), m = OB.Assets && OB.Assets.meta[bs.id], sz = m ? m.w : 48;
      Object.assign(b, { boss: true, light, name: bs.name, bidx: bs.idx != null ? bs.idx : this.stage, id: bs.id, hp: bs.hp * this.dec.hp, max: bs.hp * this.dec.hp, r: Math.round(sz * (light ? 0.24 : 0.3)), spd: (light ? 17 : 13) * this.dec.spd, dmg: (light ? 8 : 14) * (1 + this.stage * 0.7) * this.dec.dmg, coin: light ? 24 : 60, armor: false, tele: 0, kSlam: light ? 11 : 6, kSil: 10, kSum: light ? 6 : 8, kNova: 13, size: sz, enter: light ? 1.6 : 2.4 });
      this.enemies.push(b); this.shake = light ? 8 : 14; this.fx.boss = light ? 0.9 : 1.6; this.emit('boss', { name: bs.name }); sfx('boom'); sfx('bossIntro');
    }

    /* ---------- damage ---------- */
    pillarGuard(e) { for (const p of this.pillars) if (!p.cracked && U.d2(e.x, e.y, p.x, p.y) < 28 * 28) return true; return false; }
    damage(e, amt, o) {
      if (e.dead) return 0; o = o || {};
      let crit = false;
      if (!o.noCrit) {
        const cc = 0.05 + this.S.crit + this.boon.crit + this.g.crit + (this.tier.dark >= 2 ? 0.04 * this.tier.dark : 0);
        if (Math.random() < cc) { crit = true; amt *= 2 + this.S.critDmg; }
      }
      if (e.markT > 0) amt *= 1 + e.mark;
      if (this.dec.vuln) amt *= 1 + this.dec.vuln;
      if (e.armor && o.src === 'cursor') amt *= 0.4;
      if (o.ranged && this.pillars.length && this.pillarGuard(e)) amt *= 0.3;
      if (o.hid != null) { const dealt = Math.min(amt, Math.max(0, e.hp)); this.run.dmgBy[o.hid] = (this.run.dmgBy[o.hid] || 0) + dealt; }
      e.hp -= amt; e.flash = 0.034;   // two 60fps frames of pure white
      if (!o.quiet) this.floatDmg(e, amt, crit, o.el);
      if (o.kb && !e.boss) {
        const dx = e.x - o.ox, dy = e.y - o.oy, d = Math.hypot(dx, dy) || 1, f = o.kb * (this.knockMul + this.boon.knock) / Math.max(1, e.r / 5);
        e.vx += (dx / d) * f; e.vy += (dy / d) * f;
      }
      if (o.src !== 'burn') { this.combo++; this.comboT = 1.3; this.cursor.hits++; sfx('hit', this.combo, crit, U.clamp((e.x - this.cx) / (this.W / 2), -1, 1)); }
      if (crit) { this.shake = Math.max(this.shake, 1.6); this.hitStop = Math.max(this.hitStop, 0.025); } else if (amt > e.max * 0.3) this.shake = Math.max(this.shake, 0.7);
      if (!e.boss && this.S.execute > 0 && e.hp > 0 && e.hp <= this.S.execute * e.max) e.hp = 0;
      if (e.hp <= 0) this.kill(e, o);
      return amt;
    }
    floatDmg(e, amt, crit, el) {
      if (this.floats.length > 60) return;
      const rel = U.clamp(amt / Math.max(1, e.max), 0, 1);
      if (!crit && rel < 0.06 && this.floats.length > 12 && Math.random() < 0.65) return;   // keep big hits readable in crowds
      const k = crit ? 3 : rel > 0.25 ? 2.5 : rel > 0.08 ? 2 : 1.5;
      this.floats.push({ x: e.x + U.rand(-5, 5), y: e.y - e.r - 4, txt: U.fmt(amt), crit, k, c: crit ? '#ffe45a' : el ? D.EL[el].c : '#ffffff', life: crit ? 0.9 : 0.6, max: crit ? 0.9 : 0.6 });
    }
    applyAll(e) { D.ELEMENTS.forEach((el) => { if (this.tier[el] > 0) this.applyEl(e, el, this.tier[el], null); }); if (this.boon.ember) this.applyEl(e, 'fire', 1, null, true); }
    applyEl(e, el, tier, o, weak) {
      if (e.dead || tier <= 0) return; const p = this.pw();
      if (el === 'fire') { e.burnT = 2.6; e.burnDps = Math.max(e.burnDps, (weak ? 1.6 : (2 + 2.2 * tier)) * p * (1 + 0.4 * this.od.fire) * this.cursorBase() / 3); }
      else if (el === 'tree') { e.slowT = 1.3; e.slowF = U.clamp((0.18 + 0.12 * tier) * p, 0, 0.75); if (tier >= 2 && Math.random() < 0.12 * tier && !e.boss) e.rootT = 0.9; }
      else if (el === 'dark') { e.mark = (0.1 * tier + 0.08 * this.od.dark) * p; e.markT = 3; }
      else if (el === 'light' && !(o && o.noChain)) this.chain(e, (tier === 1 ? 1 : tier === 2 ? 2 : 3) + this.od.light, this.cursorBase() * 0.9 * p);
    }
    chain(from, n, dmg) {
      let cur = from; const hit = new Set([from]);
      for (let k = 0; k < n; k++) {
        let best = null, bd = 52 * 52;
        for (const o of this.enemies) { if (o.dead || hit.has(o)) continue; const d = U.d2(cur.x, cur.y, o.x, o.y); if (d < bd) { bd = d; best = o; } }
        if (!best) break; hit.add(best);
        this.beams.push({ x1: cur.x, y1: cur.y, x2: best.x, y2: best.y, life: 0.14, max: 0.14, c: '#fff4c0' });
        this.damage(best, dmg, { src: 'chain', noChain: true }); cur = best;
      }
    }
    burstParts(x, y, c, n) { for (let i = 0; i < n; i++) { const a = U.rand(0, 6.28), s = U.rand(30, 120); this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: U.rand(0.3, 0.7), max: 0.7, c, s: 1 + (i % 3 === 0), g: 0 }); } }
    shatter(e) {
      const cols = BODY_COL[this.stage] || BODY_COL[0], n = e.boss ? 60 : e.elite ? 18 : 12, sz = e.boss ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const a = U.rand(0, TAU), s = U.rand(30, e.boss ? 150 : 100);
        this.debris.push({ x: e.x + U.rand(-e.r, e.r), y: e.y - U.rand(0, e.r * 1.6), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7 - 50, g: 260, life: U.rand(0.5, 1.0), max: 1, c: i % 4 === 0 ? '#ffffff' : cols[i % 2], s: i % 3 === 0 ? sz : 1 + (sz > 2 ? 1 : 0) });
      }
    }
    kill(e, o) {
      if (e.dead) return; e.dead = true; this.run.kills++; this.save.kills = (this.save.kills || 0) + 1; this.waveKills++;
      const cur = this.cursor, S = this.S;
      if (o && o.hid != null) this.run.killsBy[o.hid] = (this.run.killsBy[o.hid] || 0) + 1;
      { const bid = e.light ? 'mini0' : e.id; if (OB.Meta.recordKill(this.save, bid, this.wave)) { const be = OB.Meta.BEST.find((x) => x.id === bid); if (be) this.emit('toast', { text: 'BESTIARY: ' + be.name, c: '#c8b0ff' }); } }
      if (S.hasBurstCircle) cur.burst = Math.min(1, cur.burst + 0.008 * (1 + S.burstCharge + this.boon.burstCharge));
      if (S.hasBurstTower) cur.circle = Math.min(1, cur.circle + 0.006 * (1 + S.circleCharge));
      this.shatter(e); this.shake = Math.max(this.shake, e.boss ? 12 : 0.5);
      const rule = this.st.rule;
      if (rule === 'revive' && !e.boss && !e.revived && e.burnT <= 0 && !(o && (o.src === 'burn' || o.src === 'myth'))) this.corpses.push({ x: e.x, y: e.y, t: 0, life: 3.4, cl: 0, type: e.type, def: e.def, max: e.max });
      let v = e.coin * (1 + this.stage * 1.6) * (1 + S.coin + this.boon.coin + this.g.gold) * (this.goldenT > 0 ? 2 : 1) * (e.type === 'carrier' ? 1 + S.goldDrop : 1) * this.rewardMul();
      if (Math.random() < S.midas) v *= 2;
      if (e.stolen > 0) v += e.stolen * 1.5;
      this.spawnCoins(e.x, e.y, v);
      if (e.type === 'brute' && Math.random() < 0.1 || e.type === 'carrier' && Math.random() < 0.25 || e.boss) { const s = Math.max(1, Math.round((e.boss ? (e.light ? 4 : 8) * (this.stage + 1) : 1 + this.stage) * this.rewardMul())); this.run.shards += s; this.save.shards += s; this.emit('toast', { text: '+' + s + ' SHARD', c: '#6ab0ff' }); }
      if (e.boss && !e.light && Math.random() < 0.55) this.giveSigil(e.x, e.y); else if (e.elite && Math.random() < 0.01) this.giveSigil(e.x, e.y);
      this.dropCard(e);
      if (this.tier.fire >= 3 && o && o.src !== 'burn' && Math.random() < 0.25) { this.rings.push({ x: e.x, y: e.y, r: 2, max: 22, life: 0.25, t: 0.25, c: '#ff7a3a' }); this.enemies.forEach((q) => { if (!q.dead && U.d2(q.x, q.y, e.x, e.y) < 22 * 22) this.damage(q, this.cursorBase() * 2, { src: 'burn', quiet: true, noCrit: true }); }); }
      if (this.tier.tree >= 3 && Math.random() < 0.08) this.heal(this.castle.max * 0.01);
      sfx('kill', e.boss || e.elite);
      if (e.boss) {
        this.run.boss = true; this.hitStop = 0.12; this.run.bosses.push(e.name || ''); sfx('setScene', 'wave');
        if (e.light) { this.run.mini = true; if ((this.save.miniCrowns | 0) < 3) { this.save.miniCrowns = (this.save.miniCrowns | 0) + 1; this.save.crowns++; this.run.crownsWon++; this.emit('toast', { text: '+1 CROWN: ' + e.name, c: '#ffe9a0' }); } }
        else if (OB.Meta.trophy(this.save, e.bidx)) { this.run.trophies.push(OB.Meta.TROPHY[e.bidx].name); this.emit('toast', { text: 'HOARD TROPHY: ' + OB.Meta.TROPHY[e.bidx].name, c: '#ffd860' }); }
        OB.Save.save();
      }
    }
    giveSigil(x, y) { this.save.sigils = (this.save.sigils || 0) + 1; this.run.sigils++; this.fly.push({ id: 'sigil', x, y, t: 0 }); this.emit('toast', { text: '+1 MYTHIC SIGIL', c: '#d890ff' }); sfx('levelup'); OB.Save.save(); }
    spawnCoins(x, y, val) {
      let whole = Math.floor(val); if (Math.random() < val - whole) whole++; if (whole <= 0) return;
      const n = Math.min(whole, whole > 40 ? 10 : 5), per = whole / n;
      for (let i = 0; i < n; i++) { const a = U.rand(0, 6.28), s = U.rand(20, 70); this.coins.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, z: 0, vz: U.rand(70, 120), v: per, age: 0, sp: 0 }); }
    }
    dropCard(e) {
      const luck = 1 + this.S.luck + this.g.luck;
      let p = (0.0024 + (e.type === 'carrier' ? 0.03 : 0) + (e.type === 'brute' ? 0.005 : 0) + (e.elite ? 0.008 : 0)) * luck;
      if (e.boss) p = e.light ? 0.6 : 1;
      let forced = false;
      if (!this.guaranteed && this.save.heroes.length === 0 && this.run.kills >= 30) { forced = true; p = 1; }
      if (Math.random() >= p) return;
      this.guaranteed = this.guaranteed || forced;
      this.giveCard(D.randomCard(D.rarityOdds(this.stage)), e.x, e.y, forced ? 1 : D.dropLevel(this.save, this.stage));
    }
    giveCard(card, x, y, lvl) {
      const h = OB.Save.addHero(card, lvl || 1), c = D.parseCard(card), slot = OB.Save.firstEmptySlot();
      this.run.cards.push(card);
      if (slot >= 0) { this.save.slots[slot] = h.id; this.refreshLoadout(); }
      this.emit('card', { card, rarity: c.rarity, ri: c.ri, element: c.element, type: c.type, slot, lvl: h.lvl, name: c.name });
      if (OB.Save.justUnlockedMyth) { OB.Save.justUnlockedMyth = false; this.emit('myth', {}); }
      sfx('drop', c.ri); OB.Save.save();
    }

    /* ---------- greed objects ---------- */
    openObj(o) {
      o.done = true; const m = (1 + this.S.goldDrop) * this.rewardMul();
      if (o.kind === 'chest') {
        this.spawnCoins(o.x, o.y, Math.round((22 + 14 * this.wave) * (1 + this.stage * 2.4) * m * (1 + this.S.coin + this.g.gold)));
        const sh = Math.max(1, Math.round((2 + this.stage * 2) * this.rewardMul())); this.run.shards += sh; this.save.shards += sh;
        if (Math.random() < 0.3 * (1 + this.S.luck + this.g.luck)) this.giveCard(D.randomCard(D.rarityOdds(this.stage)), o.x, o.y, D.dropLevel(this.save, this.stage));
        if (Math.random() < 0.15) this.giveSigil(o.x, o.y);
        this.emit('toast', { text: 'CURSED CHEST! +' + sh + ' SHARD', c: '#ff7a8a' });
        for (let i = 0; i < 8; i++) { const p = this.edgePos(U.rand(0, 6.28), 0), e = this.mkEnemy('blade', p.x, p.y); e.hp *= 1.5; e.max = e.hp; e.coin = 2; this.enemies.push(e); }
        this.shake = 5; sfx('boom');
      } else {
        this.goldenT = 12; this.spawnCoins(o.x, o.y, Math.round(14 * this.wave * (1 + this.stage * 2.4) * m));
        this.emit('toast', { text: 'GOLDEN SHRINE: COINS x2', c: '#ffd860' }); sfx('levelup');
      }
      this.rings.push({ x: o.x, y: o.y, r: 3, max: 30, life: 0.4, t: 0.4, c: o.kind === 'chest' ? '#ff5a78' : '#ffd860' });
    }

    /* ---------- castle ---------- */
    hurtCastle(a) {
      const c = this.castle; c.hitT = 0;
      if (c.shield > 0) { const s = Math.min(c.shield, a); c.shield -= s; a -= s; }
      if (a > 0) { c.hp -= a; c.flash = 0.1; this.fx.hurt = Math.min(1, this.fx.hurt + 0.15); this.shake = Math.max(this.shake, 0.8); if (c.hurtSfx <= 0) { sfx('hurt'); c.hurtSfx = 0.35; } }
    }
    dominion(el) {
      const od = this.od[el] || 0, R = 150 + 20 * od, base = this.cursorBase() * 7 * this.pw() * (od === 2 ? 2.2 : od === 1 ? 1.5 : 1);
      this.rings.push({ x: this.cx, y: this.cy, r: 10, max: R, life: 0.7, t: 0.7, c: D.EL[el].c, big: true }); this.shake = Math.max(this.shake, 5); sfx('boom');
      const list = this.enemies.filter((e) => !e.dead && U.d2(e.x, e.y, this.cx, this.cy) < (R + e.r) * (R + e.r));
      if (el === 'light') { list.sort(() => Math.random() - 0.5).slice(0, 8).forEach((e) => { this.beams.push({ x1: e.x, y1: e.y - 90, x2: e.x, y2: e.y, life: 0.25, max: 0.25, c: '#fff4c0' }); this.damage(e, base * 1.6, { src: 'dominion', noChain: true }); }); }
      else list.forEach((e) => {
        this.damage(e, base, { src: 'dominion', kb: el === 'rock' ? 240 : 0, ox: this.cx, oy: this.cy });
        if (el === 'fire') { e.burnT = 3; e.burnDps = base * 0.2; } else if (el === 'dark') { e.mark = 0.3; e.markT = 5; } else if (el === 'tree') e.rootT = 1.6; else if (el === 'rock') e.rootT = 0.8;
      });
      if (el === 'tree') this.heal(this.castle.max * 0.12);
    }

    /* ---------- main update ---------- */
    update(dt) {
      dt = Math.min(dt, 0.05);
      if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.15; }
      this.t += dt; this.stateT += dt; if (this.peek) this.peek.t -= dt;
      if (this.prep) { this.idleUnits(dt); this.updateFx(dt); return; }
      const st = this.state;
      if (st === 'intro' && this.stateT > (this.save.heroes.length === 0 && this.save.runs < 1 ? 3.2 : 1.6)) this.startWave();
      if (st === 'fight' || st === 'intro') this.updateFight(dt);
      this.updateFx(dt);
    }
    idleUnits(dt) { this.moveUnits(dt, false); const c = this.cursor; c.x += (c.tx - c.x) * Math.min(1, dt * 20); c.y += (c.ty - c.y) * Math.min(1, dt * 20); }
    updateFx(dt) {
      const f = (a, fn) => { for (let i = a.length - 1; i >= 0; i--) { if (fn(a[i], dt) === false) a.splice(i, 1); } };
      f(this.parts, (p) => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 0.98; return p.life > 0; });
      f(this.debris, (p) => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 0.985; if (p.y > this.H + 30) return false; return p.life > 0; });
      f(this.floats, (p) => { p.life -= dt; p.y -= (p.crit ? 24 : 16) * dt; return p.life > 0; });
      f(this.rings, (r) => { r.t -= dt; r.r = r.max * (1 - Math.pow(r.t / r.life, 2)); return r.t > 0; });
      f(this.beams, (b) => { b.life -= dt; return b.life > 0; });
      f(this.fly, (s) => { s.t += dt; const d = Math.hypot(this.cx - s.x, this.cy - s.y) || 1; s.x += (this.cx - s.x) / d * 170 * dt * Math.min(1, s.t * 2); s.y += (this.cy - s.y) / d * 170 * dt * Math.min(1, s.t * 2); return d > 8; });
      this.shake = Math.max(0, this.shake - dt * 14);
      this.fx.boss = Math.max(0, this.fx.boss - dt); this.fx.hurt = Math.max(0, this.fx.hurt - dt * 1.5); this.fx.toll = Math.max(0, this.fx.toll - dt);
      this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
      this.castle.flash = Math.max(0, this.castle.flash - dt); this.castle.hurtSfx -= dt;
      this.cursor.pulse = Math.max(0, this.cursor.pulse - dt);
    }
    dry(x, y) {
      const dx = (x - this.cx) / 88, dy = (y - this.cy) / 64; if (dx * dx + dy * dy < 1) return true;
      return this.islands.some((i) => U.d2(x, y, i.x, i.y) < i.r * i.r);
    }
    updateFight(dt) {
      const c = this.cursor, cs = this.castle, S = this.S;
      let k = 1 - Math.exp(-dt * 28);
      if (this.st.rule === 'water' && !this.dry(c.tx, c.ty)) k *= 0.3;   // wading through shallow water drags the circle
      c.x += (c.tx - c.x) * k; c.y += (c.ty - c.y) * k;
      if (c.surge > 0) c.surge -= dt;
      this.goldenT = Math.max(0, this.goldenT - dt);
      if (this.state === 'fight' && this.queue.length) { this.spawnT -= dt; if (this.spawnT <= 0) { this.spawnGroup(); this.spawnT = this.wave === 1 ? 2.2 : 1.5; } }
      if (S.hasBurstCircle) c.burst = Math.min(1, c.burst + dt * 0.02 * (1 + S.burstCharge + this.boon.burstCharge));
      if (S.hasBurstTower) c.circle = Math.min(1, c.circle + dt * 0.022 * (1 + S.circleCharge));
      const healers = this.units.filter((u) => u && u.role === 'healer' && u.off <= 0).reduce((a, u) => a + Math.pow(D.RMULT[u.st.ri], 0.5), 0);
      if (cs.hp > 0) this.heal(dt * (S.regen + this.g.regen + healers * cs.max * 0.003 + cs.max * 0.004 * this.od.tree));
      cs.hitT += dt; if (cs.hitT > 5 && cs.shield < cs.shieldMax) cs.shield = Math.min(cs.shieldMax, cs.shield + dt * (6 + 4 * this.od.rock));
      if (cs.hp <= 0) { this.lose(); return; }
      c.tickT -= dt;
      if (c.tickT <= 0) {
        c.tickT = 0.32 / (1 + this.boon.tick); const R = this.radius(), base = this.cursorBase(); let n = 0;
        for (const e of this.enemies.slice()) {
          if (e.dead) continue; const rr = R + e.r * 0.5;
          if (U.d2(e.x, e.y, c.x, c.y) < rr * rr) { n++; this.damage(e, base, { src: 'cursor', kb: 85, ox: c.x, oy: c.y }); if (!e.dead) this.applyAll(e); }
        }
        if (S.hasBurstCircle) c.burst = Math.min(1, c.burst + n * 0.0012 * (1 + S.burstCharge + this.boon.burstCharge));
        if (S.hasBurstTower) c.circle = Math.min(1, c.circle + n * 0.0012 * (1 + S.circleCharge));
      }
      D.ELEMENTS.forEach((el) => { if (this.tier[el] >= 3) { this.domT[el] = (this.domT[el] || 0) + dt; if (this.domT[el] > Math.max(3, 11 * (1 - Math.min(0.6, S.dominion)) * (this.od[el] === 2 ? 0.5 : this.od[el] === 1 ? 0.75 : 1))) { this.domT[el] = 0; this.dominion(el); } } });
      this.updateRules(dt); this.updateUnits(dt); this.updateEnemies(dt); this.updateProj(dt); this.updateZones(dt); this.updateCoins(dt); this.updateObjs(dt);
      this.enemies = this.enemies.filter((e) => !e.dead);
      if (cs.hp <= 0) { this.lose(); return; }
      if (this.state === 'fight' && !this.queue.length && !this.enemies.length && !this.corpses.length) this.waveClear();
    }
    lose() { this.castle.hp = 0; if (this.state === 'defeat') return; this.state = 'defeat'; this.emit('end', { kind: 'defeat' }); sfx('lose'); }
    waveClear() {
      sfx('setScene', 'wave');
      if (this.state !== 'fight') return;
      const last = !this.endless && this.wave >= this.st.waves, sh = Math.max(1, Math.round((1 + Math.floor(this.wave / 3)) * this.rewardMul()));
      this.run.shards += sh; this.save.shards += sh;
      this.objs = []; this.tele.length = 0; this.zones.length = 0; OB.Save.save();
      if (last) { this.state = 'victory'; this.emit('end', { kind: 'victory' }); sfx('levelup'); }
      else { this.state = 'cleared'; this.emit('clear', { wave: this.wave, shards: sh }); }
    }

    /* ---------- the six enemy-advantage map rules ---------- */
    updateRules(dt) {
      const rule = this.st.rule, c = this.cursor, R = this.radius();
      if (rule === 'revive') {
        for (let i = this.corpses.length - 1; i >= 0; i--) {
          const k = this.corpses[i]; k.t += dt;
          const near = U.d2(k.x, k.y, c.x, c.y) < (R + 4) * (R + 4), fire = (this.tier.fire > 0 || this.boon.ember) && near;
          if (near) k.cl += dt * (fire ? 3 : 1) / 1.0; else k.cl = Math.max(0, k.cl - dt * 0.5);
          if (k.cl >= 1) { this.burstParts(k.x, k.y - 4, '#ff9a40', 10); this.corpses.splice(i, 1); continue; }   // burned / consecrated: stays dead
          if (k.t >= k.life) {
            const e = this.mkEnemy(k.type, k.x, k.y); e.hp = e.max * 0.5; e.revived = true; this.enemies.push(e); this.corpses.splice(i, 1);
            this.rings.push({ x: k.x, y: k.y, r: 2, max: 14, life: 0.3, t: 0.3, c: '#7dff7a' });
          }
        }
      } else if (rule === 'bell') {
        this.bellT -= dt;
        if (this.bellT <= 3 && !this.bellWarn) { this.bellWarn = true; this.fx.bell = 3; }
        if (this.bellT <= 0) { this.bellT = 14; this.bellWarn = false; this.enrage = 3; this.fx.toll = 0.8; this.shake = Math.max(this.shake, 4); sfx('bell'); this.rings.push({ x: this.cx, y: this.cy, r: 4, max: 170, life: 0.9, t: 0.9, c: '#ffd860', big: true }); }
        this.enrage = Math.max(0, this.enrage - dt); this.fx.bell = Math.max(0, this.fx.bell - dt);
      } else if (rule === 'pillar') {
        this.pillars.forEach((p) => {
          if (p.cracked) return;
          if (U.d2(p.x, p.y, c.x, c.y) < (R + 8) * (R + 8)) { p.crack += dt / 2.6; if (p.crack >= 1) { p.cracked = true; this.shake = Math.max(this.shake, 4); this.burstParts(p.x, p.y - 8, '#e8c860', 18); sfx('boom'); } } else p.crack = Math.max(0, p.crack - dt * 0.25);
        });
      } else if (rule === 'ash') {
        const R2 = R;
        this.enemies.forEach((e) => { e.shroud = !e.boss && U.d2(e.x, e.y, this.cx, this.cy) > 108 * 108 && U.d2(e.x, e.y, c.x, c.y) > (R2 + e.r) * (R2 + e.r) && e.flash <= 0; });
      }
    }

    /* ---------- soldiers: role-based patrol, attacks, mythic skills ---------- */
    moveUnits(dt, fighting) {
      const t = this.t;
      this.units.forEach((u) => {
        if (!u) return; let tx = u.hx, ty = u.hy, near = null, bd = 1e9;
        if (fighting) for (const e of this.enemies) { if (e.dead) continue; const d = U.d2(e.x, e.y, u.hx, u.hy); if (d < bd && d < 130 * 130) { bd = d; near = e; } }
        if (u.role === 'melee') {
          let a = u.hang + Math.sin(t * 0.7 + u.ph) * 0.12;
          if (near) { const ea = Math.atan2((near.y - (this.cy + 7)) / 35, (near.x - this.cx) / 47); a = u.hang + U.clamp(angDiff(ea, u.hang), -0.85, 0.85); }
          const p = this.ringPt(a); tx = p.x; ty = p.y;
        } else if (u.role === 'healer') { tx = u.hx + Math.sin(t * 0.9 + u.ph) * 4; ty = u.hy + Math.sin(t * 1.7 + u.ph) * 0.8; }
        else { tx = u.hx + Math.sin(t * 0.8 + u.ph) * 2.4 + (near ? U.clamp((near.x - u.hx) * 0.06, -5, 5) : 0); ty = u.hy + Math.sin(t * 1.3 + u.ph) * 0.7; }
        const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy), sp = (u.role === 'melee' ? 60 : 24) * dt;
        if (d > 0.05) { const m = Math.min(d, Math.max(sp, d * Math.min(1, dt * 5))); u.x += (dx / d) * m; u.y += (dy / d) * m; }
        u.walking = d > 0.8; u.moved = true;
      });
    }
    updateUnits(dt) {
      const c = this.cursor, R = this.radius(); this.moveUnits(dt, true);
      const inCircle = this.enemies.filter((e) => !e.dead && U.d2(e.x, e.y, c.x, c.y) < (R + e.r) * (R + e.r));
      this.units.forEach((u) => {
        if (!u) return; const st = u.st;
        u.cd -= dt; u.kick = Math.max(0, u.kick - dt * 6); u.glow = Math.max(0, u.glow - dt * 3.5); u.off = Math.max(0, u.off - dt); u.healCd -= dt; u.cast = Math.max(0, u.cast - dt);
        if (u.off > 0) return;
        const mulD = (1 + this.boon.heroDmg + Math.min(0.6, this.S.hymn * this.heroCount)) * (1 + 0.15 * (this.od[st.el] || 0)), rate = st.rate, tier = this.tier[st.el] || 0;
        const ux = u.x, uy = u.y - 6;
        if (st.myth) { u.myth -= dt; if (u.myth <= 0 && this.enemies.length) { u.myth = D.MYTH[st.el].cd * U.rand(0.9, 1.1); this.castMythic(u); } }
        if (st.type === 'ranged' || st.type === 'mage') {
          if (u.cd > 0) return;
          let tgt = null, bd = 1e9; const vis = (e) => !e.shroud;
          const pool = inCircle.length ? inCircle : this.enemies.filter(vis);
          if (st.type === 'mage') {   // prefer the densest pack
            let bs = -1; for (const e of pool) { if (e.dead) continue; const d = U.d2(e.x, e.y, ux, uy); if (!inCircle.length && d > st.range * st.range) continue; let s = 0; for (const o of pool) if (U.d2(o.x, o.y, e.x, e.y) < 26 * 26) s++; if (s > bs) { bs = s; tgt = e; } }
          } else for (const e of pool) { if (e.dead) continue; const d = U.d2(e.x, e.y, ux, uy); if ((inCircle.length || d < st.range * st.range) && d < bd) { bd = d; tgt = e; } }
          if (tgt) {
            const focus = inCircle.length > 0;
            this.proj.push({ hid: st.h.id, x: ux, y: uy, tg: tgt, dmg: st.dmg * mulD * (focus ? 1.5 : 1), el: st.el, tier, sp: st.type === 'mage' ? 150 : 230, life: 3, ri: st.ri, aoe: st.aoe, mage: st.type === 'mage' });
            u.cd = 1 / rate; u.kick = 1; u.glow = 0.5; u.cast = 0.28; u.face = tgt.x < u.x ? -1 : 1; u.aim = tgt.x - u.x;
          }
        } else if (st.type === 'melee') {
          if (u.cd > 0) return;
          let tg = null, bd = 1e9; for (const e of this.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - ux, e.y - u.y); if (d < st.range + e.r && d < bd) { bd = d; tg = e; } }
          if (tg) {
            const fa = Math.atan2(tg.y - u.y, tg.x - ux); let hits = 0;
            this.enemies.slice().forEach((e) => {
              if (e.dead) return; const d = Math.hypot(e.x - ux, e.y - u.y); if (d > st.range + e.r + 4) return;
              if (Math.abs(angDiff(Math.atan2(e.y - u.y, e.x - ux), fa)) < 1.15) { hits++; this.damage(e, st.dmg * mulD, { src: 'hero', hid: st.h.id, kb: 130, ox: ux, oy: u.y, el: st.el }); if (!e.dead && tier > 0) this.applyEl(e, st.el, tier, null); }
            });
            if (hits) { this.rings.push({ x: ux + Math.cos(fa) * 8, y: u.y - 6 + Math.sin(fa) * 8, r: 3, max: st.range, life: 0.22, t: 0.22, c: D.EL[st.el].c, arc: fa }); u.cd = 1 / rate; u.kick = 1; u.glow = 0.8; u.cast = 0.22; u.face = Math.cos(fa) < 0 ? -1 : 1; }
            else u.cd = 0.15;
          }
        } else if (st.type === 'healer') {
          const dc = Math.hypot(c.x - this.cx, c.y - this.cy);
          if (u.healCd <= 0 && this.castle.hp < this.castle.max) {
            this.heal(this.castle.max * 0.012 * Math.pow(D.RMULT[st.ri], 0.7) * (1 + st.asc * 0.2) * (1 + this.S.arcane) * (dc < 40 ? 1.8 : 1) * (1 + (st.lvl - 1) * 0.08)); u.healCd = 2.4 / rate; u.kick = 1; u.glow = 1; u.cast = 0.4;
            this.rings.push({ x: u.x, y: u.y - 6, r: 4, max: 30, life: 0.4, t: 0.4, c: '#7dff9a' }); sfx('pick');
          }
        }
      });
    }
    castMythic(u) {
      const st = u.st, el = st.el, power = (1 + 0.2 * st.asc) * (1 + 0.08 * (D.UNIT[st.h.card].n - 1)), base = (this.cursorBase() * 5 + st.dmg * 4) * power, c = this.cursor;
      u.cast = 0.8; u.glow = 1.2; this.shake = Math.max(this.shake, 3); sfx('boom');
      const alive = this.enemies.filter((e) => !e.dead);
      if (el === 'tree') {
        let best = alive[0], bs = -1; alive.forEach((e) => { let s = 0; alive.forEach((o) => { if (U.d2(o.x, o.y, e.x, e.y) < 44 * 44) s++; }); if (s > bs) { bs = s; best = e; } });
        if (best) this.zones.push({ hid: st.h.id, kind: 'stun', x: best.x, y: best.y, r: 46, life: 2.6, t: 0, tick: 0, stun: 2.5, dmg: base * 0.25, el });
      } else if (el === 'fire') {
        for (let i = 0; i < 6; i++) { const a = U.rand(0, TAU), d = U.rand(0, this.radius() + 24); this.tele.push({ hid: st.h.id, kind: 'meteor', x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, r: 24, t: 0.5 + i * 0.12, life: 0.5 + i * 0.12, dmg: base * 0.8, el, src: 'myth' }); }
      } else if (el === 'light') {
        const tgt = alive.slice().sort((a, b) => U.d2(a.x, a.y, c.x, c.y) - U.d2(b.x, b.y, c.x, c.y))[0] || { x: c.x, y: c.y };
        const a = Math.atan2(tgt.y - this.cy, tgt.x - this.cx), L = Math.max(this.W, this.H);
        this.zones.push({ hid: st.h.id, kind: 'beam', x: this.cx, y: this.cy, x2: this.cx + Math.cos(a) * L, y2: this.cy + Math.sin(a) * L, w: 16, life: 0.45, t: 0, dmg: base * 1.3, el, done: false });
      } else if (el === 'dark') {
        let n = 0; alive.forEach((e) => { if (e.boss) { this.damage(e, e.max * 0.05, { src: 'myth', hid: st.h.id, noCrit: true, el }); } else if (e.hp <= e.max * 0.25) { e.hp = 0; n++; this.kill(e, { src: 'myth', hid: st.h.id }); } });
        this.heal(this.castle.max * (0.03 + 0.01 * Math.min(8, n))); this.rings.push({ x: this.cx, y: this.cy, r: 4, max: 160, life: 0.6, t: 0.6, c: D.EL.dark.c, big: true });
      } else if (el === 'rock') {
        this.rings.push({ x: this.cx, y: this.cy, r: 4, max: 74, life: 0.55, t: 0.55, c: D.EL.rock.c, big: true });
        alive.forEach((e) => { if (U.d2(e.x, e.y, this.cx, this.cy) < (74 + e.r) * (74 + e.r)) { this.damage(e, base * 0.7, { src: 'myth', hid: st.h.id, kb: 160, ox: this.cx, oy: this.cy, el }); e.stunT = Math.max(e.stunT, e.boss ? 0.8 : 1.5); } });
        this.pillars.forEach((p) => { p.cracked = true; }); this.castle.shield = Math.min(this.castle.shieldMax || this.castle.max * 0.2, this.castle.shield + this.castle.max * 0.2); this.castle.shieldMax = Math.max(this.castle.shieldMax, this.castle.shield);
      }
    }
    updateZones(dt) {
      for (let i = this.zones.length - 1; i >= 0; i--) {
        const z = this.zones[i]; z.t += dt;
        if (z.kind === 'stun') {
          z.tick -= dt;
          if (z.tick <= 0) { z.tick = 0.35; this.enemies.forEach((e) => { if (!e.dead && U.d2(e.x, e.y, z.x, z.y) < (z.r + e.r) * (z.r + e.r)) { e.stunT = Math.max(e.stunT, e.boss ? 1 : z.stun); this.damage(e, z.dmg, { src: 'myth', hid: z.hid, noCrit: true, quiet: true, el: z.el }); } }); }
        } else if (z.kind === 'beam' && !z.done && z.t > 0.12) {
          z.done = true; const dx = z.x2 - z.x, dy = z.y2 - z.y, L2 = dx * dx + dy * dy;
          this.enemies.slice().forEach((e) => { if (e.dead) return; const t = U.clamp(((e.x - z.x) * dx + (e.y - z.y) * dy) / L2, 0, 1), px = z.x + dx * t, py = z.y + dy * t; if (U.d2(e.x, e.y, px, py) < (z.w + e.r) * (z.w + e.r)) this.damage(e, z.dmg, { src: 'myth', hid: z.hid, el: z.el, kb: 60, ox: z.x, oy: z.y }); });
        }
        if (z.t >= z.life) this.zones.splice(i, 1);
      }
      for (let i = this.tele.length - 1; i >= 0; i--) {
        const k = this.tele[i]; k.t -= dt; if (k.t > 0) continue; this.tele.splice(i, 1);
        if (k.kind === 'meteor') { this.rings.push({ x: k.x, y: k.y, r: 2, max: k.r, life: 0.3, t: 0.3, c: '#ff7a3a' }); this.burstParts(k.x, k.y, '#ffb040', 8); this.enemies.slice().forEach((e) => { if (!e.dead && U.d2(e.x, e.y, k.x, k.y) < (k.r + e.r) * (k.r + e.r)) { this.damage(e, k.dmg, { src: 'myth', hid: k.hid, el: 'fire' }); e.burnT = 3; e.burnDps = Math.max(e.burnDps, k.dmg * 0.1); } }); this.shake = Math.max(this.shake, 2); }
        else if (k.kind === 'slam') { this.hurtCastle(this.castle.max * k.dmg); this.rings.push({ x: k.x, y: k.y, r: 4, max: k.r, life: 0.4, t: 0.4, c: '#ff5a78' }); this.shake = 9; sfx('boom'); }
        else if (k.kind === 'silence') { this.units.forEach((u) => { if (u && U.d2(u.x, u.y, k.x, k.y) < k.r * k.r) u.off = 5; }); this.rings.push({ x: k.x, y: k.y, r: 2, max: k.r, life: 0.35, t: 0.35, c: '#b07cff' }); this.shake = Math.max(this.shake, 4); sfx('boom'); }
        else if (k.kind === 'nova') { this.rings.push({ x: k.x, y: k.y, r: 4, max: 120, life: 0.5, t: 0.5, c: '#ff5a78', big: true }); if (U.d2(k.x, k.y, this.cx, this.cy) < 130 * 130) this.hurtCastle(this.castle.max * k.dmg); this.shake = 8; sfx('boom'); }
      }
    }
    updateProj(dt) {
      for (let i = this.proj.length - 1; i >= 0; i--) {
        const p = this.proj[i]; p.life -= dt;
        if (p.hostile) { p.x += (p.tx - p.x) * Math.min(1, dt * 5); p.y += (p.ty - p.y) * Math.min(1, dt * 5); if (Math.hypot(p.tx - p.x, p.ty - p.y) < 4 || p.life <= 0) { this.hurtCastle(p.dmg); this.proj.splice(i, 1); } continue; }
        if (!p.tg || p.tg.dead) { let b = null, bd = 1e9; for (const e of this.enemies) { if (e.dead) continue; const d = U.d2(e.x, e.y, p.x, p.y); if (d < bd) { bd = d; b = e; } } p.tg = b; }
        if (!p.tg || p.life <= 0) { this.proj.splice(i, 1); continue; }
        const dx = p.tg.x - p.x, dy = p.tg.y - p.y, d = Math.hypot(dx, dy) || 1, st = p.sp * dt;
        p.px = p.x; p.py = p.y;
        if (d <= st + p.tg.r) {
          if (p.mage) {
            const R = p.aoe, x = p.tg.x, y = p.tg.y;
            this.rings.push({ x, y, r: 2, max: R, life: 0.32, t: 0.32, c: D.EL[p.el].c, vfx: p.el }); this.burstParts(x, y, D.EL[p.el].c, 7);
            this.enemies.slice().forEach((e) => { if (!e.dead && U.d2(e.x, e.y, x, y) < (R + e.r) * (R + e.r)) { this.damage(e, p.dmg, { src: 'hero', hid: p.hid, ranged: true, kb: 70, ox: x, oy: y, el: p.el }); if (!e.dead && p.tier > 0) this.applyEl(e, p.el, p.tier, null); } });
          } else { this.damage(p.tg, p.dmg, { src: 'hero', hid: p.hid, ranged: true, kb: 40, ox: p.x, oy: p.y, el: p.el }); if (!p.tg.dead && p.tier > 0) this.applyEl(p.tg, p.el, p.tier, null); }
          this.proj.splice(i, 1);
        } else { p.x += (dx / d) * st; p.y += (dy / d) * st; }
      }
    }

    /* ---------- enemies ---------- */
    updateEnemies(dt) {
      const list = this.enemies, cs = this.castle, dc = this.dec, rule = this.st.rule;
      for (const e of list) {
        if (e.dead) continue;
        e.anim += dt; e.flash = Math.max(0, e.flash - dt); e.markT -= dt; e.slowT -= dt; e.rootT -= dt; e.stunT -= dt;
        if (dc.regen && e.hp < e.max) e.hp = Math.min(e.max, e.hp + e.max * dc.regen * dt);
        if (e.burnT > 0) { e.burnT -= dt; e.burnAcc += dt; if (e.burnAcc >= 0.5) { e.burnAcc -= 0.5; this.damage(e, e.burnDps * 0.5, { src: 'burn', noCrit: true, quiet: true }); if (e.dead) continue; if (this.tier.fire >= 2 && Math.random() < 0.3) { const q = list.find((o) => o !== e && !o.dead && o.burnT <= 0 && U.d2(o.x, o.y, e.x, e.y) < 18 * 18); if (q) { q.burnT = 2; q.burnDps = e.burnDps * 0.7; } } } }
        e.x += e.vx * dt; e.y += e.vy * dt; const damp = Math.exp(-dt * 7); e.vx *= damp; e.vy *= damp;
        const dx = this.cx - e.x, dy = this.cy - e.y, d = Math.hypot(dx, dy) || 1;
        const q = (dx * dx) / ((CAST_A + e.r * 0.4) * (CAST_A + e.r * 0.4)) + (dy * dy) / ((CAST_B + e.r * 0.4) * (CAST_B + e.r * 0.4));
        e.face = dx >= 0 ? 1 : -1;
        if (e.boss && e.enter > 0) e.enter -= dt;
        if (e.stunT > 0) { if (e.boss) this.bossAI(e, dt); continue; }
        const sf = (e.rootT > 0 ? 0 : 1) * (e.slowT > 0 ? 1 - e.slowF : 1) * (this.enrage > 0 && !e.boss ? 1.8 : 1) * (e.boss && e.enter > 0 ? 0.4 : 1);
        if (e.stop && d < e.stop) {
          e.cd -= dt; if (e.cd <= 0) { e.cd = 1.8; this.proj.push({ hostile: true, x: e.x, y: e.y, tx: this.cx, ty: this.cy, dmg: e.dmg * 1.2, life: 1.2 }); }
        } else if (q < 1) {
          if (e.def.steals) {
            e.biteCd -= dt;
            if (e.biteCd <= 0) { e.biteCd = 0.7; this.hurtCastle(e.dmg * 0.7); const steal = Math.min(this.save.coins, Math.max(2, Math.round(this.save.coins * 0.006 + 2 * this.wave))); if (steal > 0) { this.save.coins -= steal; e.stolen += steal; this.rings.push({ x: e.x, y: e.y - 6, r: 2, max: 10, life: 0.25, t: 0.25, c: '#ffd860' }); if (this.t - this.lastStealToast > 0.8) { this.lastStealToast = this.t; this.emit('toast', { text: 'MIMIC STOLE ' + steal + ' GOLD', c: '#ffd860' }); } } }
          } else { cs.hitT = 0; this.hurtCastle(e.dmg * dt); }
          if (this.S.thorns > 0) this.damage(e, this.S.thorns * dt * (1 + this.stage * 2), { src: 'burn', noCrit: true, quiet: true });
        } else if (sf > 0) {
          const nx = dx / d, ny = dy / d, lat = Math.cos(e.anim * 1.8 + e.wv) * e.amp * Math.min(1, d / 90);   // weaving approach: no more neat single-file lines
          e.x += (nx * e.spd * sf - ny * lat * 0.35) * dt; e.y += (ny * e.spd * sf + nx * lat * 0.35) * dt;
        }
        if (e.boss) this.bossAI(e, dt);
      }
      const n = list.length;
      for (let i = 0; i < n; i++) { const a = list[i]; if (a.dead) continue; for (let j = i + 1; j < n; j++) { const b = list[j]; if (b.dead) continue; const dx = b.x - a.x, dy = b.y - a.y, md = (a.r + b.r) * 0.7; if (Math.abs(dx) > md || Math.abs(dy) > md) continue; const d2 = dx * dx + dy * dy; if (d2 < md * md && d2 > 0.01) { const d = Math.sqrt(d2), p = (md - d) * 0.25; a.x -= (dx / d) * p; a.y -= (dy / d) * p; b.x += (dx / d) * p; b.y += (dy / d) * p; } } }
    }
    bossAI(e, dt) {
      if (e.enter > 0) return;
      e.kSlam -= dt; e.kSil -= dt; e.kSum -= dt; e.kNova -= dt;
      if (e.light) {   // mini-boss: a lighter slam and a few summons, no silence / nova
        if (e.kSlam <= 0) { e.kSlam = 12; e.tele = 1.3; this.tele.push({ kind: 'slam', x: this.cx, y: this.cy, r: 60, t: 1.5, life: 1.5, dmg: 0.06 }); }
        if (e.kSum <= 0) { e.kSum = 9; e.tele = 0.8; for (let i = 0; i < 3; i++) this.enemies.push(this.mkEnemy('swarm', e.x + U.rand(-14, 14), e.y + U.rand(-8, 8))); }
        if (e.tele > 0) e.tele -= dt; return;
      }
      if (e.kSlam <= 0) { e.kSlam = 8; e.tele = 1.3; this.tele.push({ kind: 'slam', x: this.cx, y: this.cy, r: 74, t: 1.3, life: 1.3, dmg: 0.12 + 0.015 * this.stage }); }
      if (e.kSil <= 0) { e.kSil = 11; const us = this.units.filter((u) => u && u.off <= 0), u = U.pick(us); if (u) this.tele.push({ kind: 'silence', x: u.x, y: u.y - 6, r: 24, t: 1.1, life: 1.1 }); }
      if (e.kSum <= 0) { e.kSum = 9; e.tele = 0.8; for (let i = 0; i < 6 + this.stage; i++) { const m = this.mkEnemy(i % 3 === 0 ? 'blade' : 'swarm', e.x + U.rand(-16, 16), e.y + U.rand(-10, 10)); this.enemies.push(m); } }
      if (this.stage >= 3 && e.kNova <= 0) { e.kNova = 13; this.tele.push({ kind: 'nova', x: e.x, y: e.y, r: 120, t: 1.4, life: 1.4, dmg: 0.1 }); }
      if (e.tele > 0) e.tele -= dt;
    }

    /* ---------- coins & objs ---------- */
    updateCoins(dt) {
      const c = this.cursor, mag = this.S.magnet + this.boon.magnet;
      for (let i = this.coins.length - 1; i >= 0; i--) {
        const k = this.coins[i]; k.age += dt;
        const dc = Math.hypot(k.x - this.cx, k.y - this.cy), dm = Math.hypot(k.x - c.x, k.y - c.y);
        const pull = k.age > 0.45 && (dc < 74 + mag || dm < 30 + mag || k.age > 1.8);
        if (!pull) { k.x += k.vx * dt; k.y += k.vy * dt; k.vx *= 0.96; k.vy *= 0.96; k.vz -= 380 * dt; k.z += k.vz * dt; if (k.z < 0) { k.z = 0; k.vz = Math.abs(k.vz) * 0.45; } }
        else { k.mag = true; k.sp = Math.min(k.sp + (620 + mag * 4) * dt, 340); k.z = Math.max(0, k.z - 80 * dt); const dx = this.cx - k.x, dy = this.cy - 4 - k.y, d = Math.hypot(dx, dy) || 1; k.x += (dx / d) * k.sp * dt; k.y += (dy / d) * k.sp * dt; }
        if (Math.hypot(k.x - this.cx, k.y - (this.cy - 4)) < 12 && k.age > 0.4) {
          const v = Math.max(1, Math.round(k.v)); this.save.coins += v; this.run.coins += v; sfx('coin'); this.coins.splice(i, 1); OB.Save.save();
        }
      }
    }
    updateObjs(dt) {
      const c = this.cursor, R = this.radius() * 0.7 + 6;
      for (let i = this.objs.length - 1; i >= 0; i--) {
        const o = this.objs[i]; o.life -= dt;
        if (Math.hypot(o.x - c.x, o.y - c.y) < R) o.prog += dt; else o.prog = Math.max(0, o.prog - dt * 0.4);
        if (o.prog >= o.need && !o.done) { this.openObj(o); this.objs.splice(i, 1); } else if (o.life <= 0) this.objs.splice(i, 1);
      }
    }
  }
  OB.Battle = Battle;
})(window.OB);
