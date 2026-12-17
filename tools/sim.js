/* Headless balance simulator: node tools/sim.js [runs] [stage]. A "human-ish" bot chases dense enemy clusters at finger speed.
   FRESH=1 starts from an empty save; LEVEL=n gives n skill levels per node + a mixed 7-soldier squad. */
global.window = global; global.localStorage = { _: {}, getItem(k) { return this._[k] || null; }, setItem(k, v) { this._[k] = v; }, removeItem(k) { delete this._[k]; } };
['util', 'roster_data', 'assetlist', 'data', 'castle_data', 'meta', 'save', 'battle'].forEach((f) => require('../src/' + f + '.js'));
const OB = global.OB, runs = +process.argv[2] || 1, stage = +process.argv[3] || 0, LEVEL = +process.env.LEVEL || 0;
function setup() {
  OB.Save.reset(); const s = OB.Save.data; s.unlocked = 6;
  if (LEVEL) { OB.D.NODES.forEach((n) => { s.skills[n.id] = Math.min(n.max, LEVEL); }); const pool = OB.D.UNITS.filter((u) => u.ri === Math.min(5, 1 + (stage >> 1))); for (let i = 0; i < 7; i++) { const u = pool[(i * 11 + stage * 3) % pool.length], h = OB.Save.addHero(u.id, Math.min(10, 2 + LEVEL)); s.slots[i] = h.id; } }
  return s;
}
function run() {
  const save = setup(), b = new OB.Battle(save, stage, 540, 250);
  let t = 0, bx = b.cx, by = b.cy + 40;
  while (t < 900 && !['victory', 'defeat'].includes(b.state)) {
    if (b.state === 'cleared') { b.setDecree(b.rollDecree()); b.nextWave(); }
    let best = null, bs = -1;
    for (const e of b.enemies) { let s = 0; for (const o of b.enemies) if ((o.x - e.x) ** 2 + (o.y - e.y) ** 2 < 900) s++; if (s > bs) { bs = s; best = e; } }
    const tx = best ? best.x : b.cx, ty = best ? best.y : b.cy + 30, sp = 150 * 0.05;
    const dx = tx - bx, dy = ty - by, d = Math.hypot(dx, dy) || 1; bx += (dx / d) * Math.min(d, sp); by += (dy / d) * Math.min(d, sp);
    b.moveCursor(bx, by); if (b.cursor.burst >= 1 && b.enemies.length > 12) b.burst();
    b.update(0.05); t += 0.05; b.ev.length = 0;
  }
  return { state: b.state, wave: b.wave, kills: b.run.kills, coins: b.run.coins, t: Math.round(t), hp: Math.round(b.castle.hp), cards: b.run.cards.length };
}
for (let i = 0; i < runs; i++) console.log(JSON.stringify(run()));
