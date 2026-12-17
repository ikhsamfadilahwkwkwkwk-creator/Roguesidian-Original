/* Illustrated hub rooms. Clicking SHOP / SMITH / KING slides the whole hub (courtyard canvas + HUD) away and the illustrated 400x225 backdrop in
   (shop slides in from the right, forge from the left, throne room from above); BACK slides it home. All rules live in meta.js; this file is view + input only. */
window.OB = window.OB || {};
(function (OB) {
  const D = OB.D, U = OB.U, Save = OB.Save, M = OB.Meta;
  const $ = (s) => document.querySelector(s);
  const Rm = (OB.Rooms = { cur: null, busy: false, tab: 'reforge', sel: null, gemSel: null, shopMsg: '', anim: 0 });
  const UIx = () => OB.UI;
  const COIN = '<img src="assets/ui/currency/coin_3x.png" alt="">', SHARD = '<img src="assets/ui/currency/shard_3x.png" alt="">', CROWN = '<img src="assets/ui/currency/crown_3x.png" alt="">';
  const uimg = (card) => { const c = D.parseCard(card); return '<i class="uimg" style="background-position:0 ' + (c.row / 209 * 100) + '%"></i>'; };
  const accImg = (id) => 'assets/rs/ui/kings/acc_' + id + '.png';
  const GEMFX = ['', 'none', 'drop-shadow(0 0 2px #EC)', 'drop-shadow(0 0 4px #EC) brightness(1.2)', 'drop-shadow(0 0 6px #fff) brightness(1.4)'];
  const gemIc = (el, t, full) => '<i class="ic" style="' + (full ? 'width:100%;height:100%;' : '') + 'background-image:url(assets/rs/ui/icons/seal_' + el + '_24.png);filter:' + GEMFX[t].replace(/#EC/g, D.EL[el].c) + '"></i>';
  const price = (p) => '<span class="pr">' + (p.coins ? COIN + p.coins : '') + (p.shards ? SHARD + p.shards : '') + '</span>';
  const can = (p) => Save.data.coins >= (p.coins || 0) && Save.data.shards >= (p.shards || 0);
  const SLOT_NAME = { head: 'HEAD', hand: 'HAND', trinket: 'TRINKET' };

  /* ---------- open / close with the slide transition ---------- */
  Rm.open = (key) => {
    const s = Save.data, room = M.ROOMS[key]; if (!room || Rm.busy || Rm.cur) return;
    if (!M.unlocked(s, key)) { OB.Audio.deny(); UIx().flashHub(M.gateText(key) + ' - REACH IT IN A RUN'); return; }
    Rm.busy = true; Rm.cur = key; Rm.sel = null; Rm.gemSel = null; Rm.shopMsg = '';
    const el = $('#room'); el.hidden = false; el.className = 'from-' + room.dir;
    $('#room .rbg').style.backgroundImage = 'url(assets/rs/ui/rooms/' + room.bg + '.png)';
    $('#rm-title b').textContent = room.name === 'BLACKSMITH' ? 'BLACKSMITH' : room.name === 'KING' ? 'THRONE ROOM' : 'MERCHANT';
    $('#rm-panel').className = 'rpanel frame ' + (key === 'king' ? 'L' : 'R');
    Rm.build(); Rm.layout(); void el.offsetWidth;
    OB.Audio.swoosh(room.dir); OB.Audio.setScene(key === 'smith' ? 'forge' : key);
    document.body.classList.add('rm-' + room.dir); el.classList.add('in');
    setTimeout(() => { Rm.busy = false; if (key === 'king') OB.Audio.horn(); }, 720);
  };
  Rm.close = () => {
    if (!Rm.cur || Rm.busy) return; Rm.busy = true; const room = M.ROOMS[Rm.cur], el = $('#room');
    OB.Audio.swoosh(room.dir); OB.Audio.ui(); OB.Audio.setScene('hub');
    document.body.classList.remove('rm-l', 'rm-r', 'rm-u'); el.classList.remove('in');
    setTimeout(() => { el.hidden = true; Rm.cur = null; Rm.busy = false; clearTimeout(Rm.fxT); UIx().refreshPrep(); OB.game.rebuildPrep(); }, 720);
  };
  Rm.hdr = () => { const s = Save.data; $('#rm-coins').textContent = U.fmt(s.coins); $('#rm-shards').textContent = U.fmt(s.shards); $('#rm-crowns').textContent = U.fmt(s.crowns); };

  /* cover-fit the 400x225 art: place animated torches / glows / the King at art coordinates */
  Rm.layout = () => {
    if (!Rm.cur) return;
    const w = window.innerWidth, h = window.innerHeight, k = Math.max(w / 400, h / 225), ox = (w - 400 * k) / 2, oy = (h - 225 * k) / 2, P = (x, y) => ({ x: ox + x * k, y: oy + y * k });
    const fx = $('#rm-fx'); let html = '';
    const glow = (x, y, sc) => { const p = P(x, y); return '<i class="glowp" style="left:' + p.x + 'px;top:' + p.y + 'px;transform:scale(' + (sc * k / 2.2) + ')"></i>'; };
    const torch = (x, y, side) => { const p = P(x, y); return '<i class="torch ' + side + ' fx" style="left:' + (p.x - 16) + 'px;top:' + (p.y - 32) + 'px;transform:scale(' + Math.max(1, k / 2) + ');transform-origin:50% 100%"></i>'; };
    if (Rm.cur === 'shop') html = glow(58, 52, 1.1) + glow(196, 50, 1.4) + glow(324, 52, 1.1) + glow(125, 150, 0.8) + torch(6, 190, 'l') + torch(394, 190, 'r');
    else if (Rm.cur === 'smith') html = glow(108, 130, 2.6) + glow(330, 140, 1.2) + torch(8, 175, 'l') + torch(392, 175, 'r');
    else html = glow(113, 108, 1.3) + glow(288, 108, 1.3) + torch(20, 150, 'l') + torch(380, 150, 'r');
    fx.innerHTML = html; fx.className = 'fx'; fx.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    const kg = $('#rm-king'); kg.hidden = Rm.cur !== 'king';
    if (Rm.cur === 'king') { const p = P(200, 134), sc = k * 1.25; kg.style.cssText = 'left:' + (p.x - 16 * sc) + 'px;top:' + (p.y - 32 * sc) + 'px;width:32px;height:32px;transform:scale(' + sc + ');background-image:url(assets/rs/ui/kings/' + M.king(Save.data).sprite + '.png)'; }
  };
  window.addEventListener('resize', () => { if (Rm.cur) Rm.layout(); });
  Rm.pulse = (x, y) => { const f = $('#rm-fx'), d = document.createElement('i'); d.className = 'glowp'; d.style.cssText = 'left:' + x + 'px;top:' + y + 'px;background:radial-gradient(circle,rgba(255,240,180,.95),rgba(255,140,40,.5) 40%,transparent 70%);animation:pulse .45s ease-out forwards'; f.appendChild(d); setTimeout(() => d.remove(), 500); };

  /* ---------- builders ---------- */
  Rm.build = () => {
    const key = Rm.cur, p = $('#rm-panel'); if (!key) return; Rm.hdr();
    if (key === 'shop') p.innerHTML = Rm.shopHTML(); else if (key === 'smith') p.innerHTML = Rm.smithHTML(); else p.innerHTML = Rm.kingHTML();
  };

  /* ===== SHOP: 4-6 fixed stock slots per run, SOLD wax stamps, strict refresh cap ===== */
  Rm.itemView = (it) => {
    if (it.k === 'soldier') { const c = D.parseCard(it.card), st = OB.Battle.heroStat({ card: it.card, lvl: it.lvl, asc: 0, tmp: 0 }, Save.data.skills);
      return { pic: '<div class="pic r' + c.ri + '">' + uimg(it.card) + '</div>', name: '<span style="color:' + D.RCOL[c.rarity] + '">' + c.name + '</span>', desc: UIx().crest(c.type, 16) + ' ' + D.TYPE[c.type].name + ' &middot; ' + D.EL[c.element].name + '<br>LV ' + it.lvl + ' &middot; ' + (c.type === 'healer' ? 'HEAL ' + st.heal.toFixed(1) : 'DMG ' + st.dmg.toFixed(1)) }; }
    if (it.k === 'acc') { const a = M.ACCI[it.id]; return { pic: '<div class="pic" style="background-image:url(' + accImg(it.id) + ')"></div>', name: a.name, desc: SLOT_NAME[a.slot] + ' &middot; KING<br>' + M.fmtStats(a.stats) }; }
    if (it.k === 'sigil') return { pic: '<div class="pic" style="background-image:url(assets/rs/props/sigil.png)"></div>', name: 'MYTHIC SIGIL x' + it.n, desc: 'ASCEND YOUR<br>MYTHICAL SOLDIERS' };
    const g = { el: it.el, t: it.t }; return { pic: '<div class="pic gem">' + gemIc(it.el, it.t, true) + '</div>', name: M.gemName(g), desc: 'CITADEL GEM &middot; ' + M.fmtStats(M.GEM[it.el].fx(it.t)) };
  };
  Rm.shopHTML = () => {
    const s = Save.data, sh = M.shop(s), left = M.SHOP_REFRESH_CAP - sh.refreshes, rc = M.refreshCost(sh.refreshes);
    const items = sh.stock.map((it, i) => { const v = Rm.itemView(it); return '<button class="slotit plate' + (it.sold ? ' sold' : can(it.price) ? ' afford' : '') + '" data-buy="' + i + '" style="font:inherit;color:inherit">' + v.pic + '<b>' + v.name + '</b><span class="d">' + v.desc + '</span>' + (it.sold ? '<span class="sold-stamp">SOLD</span>' : price(it.price)) + '</button>'; }).join('');
    return '<div class="rbody"><div class="shopgrid">' + items + '</div></div><div class="rfoot"><span class="msg' + (Rm.shopMsg ? ' bad' : '') + '" style="flex:1;margin:0">' + (Rm.shopMsg || 'STOCK IS LIMITED. IT RESTOCKS AFTER EVERY RUN.') + '</span><button class="btn sm" data-refresh="1"' + (left <= 0 || s.shards < rc ? ' disabled' : '') + '>' + (left > 0 ? 'REFRESH ' + SHARD + rc : 'NO REFRESH') + ' (' + left + ' LEFT)</button></div>';
  };
  Rm.buy = (i) => {
    const s = Save.data, sh = M.shop(s), before = s.maxWave;
    if (sh.stock[i] && sh.stock[i].sold) { OB.Audio.deny(); return; }
    const r = M.buy(s, i); void before;
    if (!r.ok) { OB.Audio.deny(); Rm.shopMsg = r.msg; Rm.build(); return; }
    Rm.shopMsg = ''; OB.Audio.buy(); Save.save(true); Rm.build(); setTimeout(() => OB.Audio.stamp(), 120);
    const it = r.item;
    if (it.k === 'soldier') UIx().showCard(it.card, r.slot >= 0 ? 'DEPLOYED TO SLOT ' + (r.slot + 1) : 'ADDED TO COLLECTION');
    else if (it.k === 'acc') { const a = M.ACCI[it.id]; UIx().reveal('<div class="ic s48" style="background-image:url(' + accImg(it.id) + ');width:64px;height:64px;margin:4px auto"></div>', '<b style="color:#ffe9b0">' + a.name + '</b><br>' + SLOT_NAME[a.slot] + ' &middot; ' + M.fmtStats(a.stats) + '<br><span style="color:#9a8aa0">EQUIP IT IN THE THRONE ROOM</span>'); }
    else if (it.k === 'sigil') OB.Render.toast('+' + it.n + ' SIGILS', '#d890ff');
    else if (it.k === 'gem') OB.Render.toast('GEM ADDED: ' + M.gemName(r.gem), D.EL[it.el].c);
    Rm.hdr(); UIx().refreshPrep();
  };
  Rm.refresh = () => { const r = M.refreshShop(Save.data); if (!r.ok) { OB.Audio.deny(); Rm.shopMsg = r.msg; } else { OB.Audio.swoosh('r'); OB.Audio.coin(); Rm.shopMsg = ''; Save.save(true); } Rm.hdr(); Rm.build(); };

  /* ===== BLACKSMITH: REFORGE trait / TEMPER stats / MERGE + socket GEMS ===== */
  Rm.heroSort = () => { const s = Save.data; return s.heroes.slice().sort((a, b) => (s.slots.includes(b.id) ? 1 : 0) - (s.slots.includes(a.id) ? 1 : 0) || D.parseCard(b.card).ri - D.parseCard(a.card).ri || b.lvl - a.lvl); };
  Rm.smithHTML = () => {
    const tabs = ['reforge', 'temper', 'gems'], names = { reforge: 'REFORGE', temper: 'TEMPER', gems: 'GEMS' };
    let h = '<div class="tabsr">' + tabs.map((t) => '<button data-tab="' + t + '" class="' + (Rm.tab === t ? 'on' : '') + '">' + names[t] + '</button>').join('') + '</div><div class="rbody">';
    if (Rm.tab === 'gems') h += Rm.gemsHTML(); else h += Rm.soldierForge();
    return h + '</div><div class="rfoot"><span class="msg' + (Rm.msgBad ? ' bad' : '') + '" style="margin:0">' + (Rm.msg || (Rm.tab === 'reforge' ? 'REROLL A SOLDIER\'S SECONDARY TRAIT. KEEP THE NEW ROLL OR THE OLD.' : Rm.tab === 'temper' ? 'TEMPER: +6% POWER, +3% SPEED PER LEVEL (MAX 5).' : '3 MATCHING GEMS MERGE INTO 1 STRONGER GEM. SOCKET THEM IN THE CITADEL.')) + '</span></div>';
  };
  Rm.soldierForge = () => {
    const s = Save.data, list = Rm.heroSort();
    if (!list.length) return '<div class="lockedrm">YOU HAVE NO SOLDIERS YET.<br>FIND THEM IN RUNS OR BUY ONE IN THE SHOP.</div>';
    if (Rm.sel == null || !Save.hero(Rm.sel)) Rm.sel = list[0].id;
    const sel = '<div class="smithsel">' + list.map((hh) => { const c = D.parseCard(hh.card), eq = s.slots.indexOf(hh.id); return '<div class="card r' + c.ri + (Rm.sel === hh.id ? ' sel' : '') + (eq >= 0 ? ' eqd' : '') + '" data-sel="' + hh.id + '">' + uimg(hh.card) + (eq >= 0 ? '<span class="bd">' + (eq + 1) + '</span>' : '') + (hh.trait || hh.tmp ? '<span class="tr">' + (hh.trait ? '&#10022;' : '') + (hh.tmp ? 'T' + hh.tmp : '') + '</span>' : '') + '</div>'; }).join('') + '</div>';
    const hh = Save.hero(Rm.sel), c = D.parseCard(hh.card), st = OB.Battle.heroStat(hh, s.skills), T = D.TYPE[c.type];
    let box = '<div class="forgebox plate"><div style="display:flex;gap:6px;align-items:center"><div class="pic r' + c.ri + '" style="width:44px;flex:none;border:2px solid ' + D.RCOL[c.rarity] + ';background:#0e0812">' + uimg(hh.card) + '</div><div><b style="color:' + D.RCOL[c.rarity] + '">' + c.name + '</b><br>' + UIx().crest(c.type, 16) + ' ' + T.name + ' LV ' + hh.lvl + ' &middot; ' + (c.type === 'healer' ? 'HEAL ' + st.heal.toFixed(1) : 'DMG ' + st.dmg.toFixed(1)) + ' &middot; SPD ' + st.rate.toFixed(2) + '</div></div>';
    if (Rm.tab === 'reforge') {
      box += '<div>TRAIT: <span class="tr">' + (hh.trait ? M.traitText(hh.trait) + ' (' + M.traitTier(hh.trait) + ')' : 'NONE') + '</span></div>';
      if (hh.pend) box += '<div>NEW ROLL: <span class="tr pend">' + M.traitText(hh.pend) + ' (' + M.traitTier(hh.pend) + ')</span></div><div class="mrow"><button class="btn sm go" data-forge="keepnew">KEEP NEW</button><button class="btn sm" data-forge="keepold">KEEP OLD</button></div>';
      else { const cost = M.reforgeCost(hh); box += '<div class="costline">' + COIN + '<span class="' + (s.coins < cost.coins ? 'no' : '') + '">' + cost.coins + '</span>' + SHARD + '<span class="' + (s.shards < cost.shards ? 'no' : '') + '">' + cost.shards + '</span></div><div class="mrow"><button class="btn go" data-forge="reforge"' + (M.canPay(s, cost) ? '' : ' disabled') + '>REFORGE TRAIT</button></div>'; }
    } else {
      const t = hh.tmp | 0, cost = M.temperCost(hh);
      box += '<div>TEMPER: ' + [0, 1, 2, 3, 4].map((i) => '<span style="color:' + (i < t ? '#ffd860' : '#4a3e52') + '">&#9670;</span>').join('') + ' ' + t + '/' + M.TEMPER_MAX + ' &middot; +' + 6 * t + '% POWER +' + 3 * t + '% SPEED</div>';
      if (t >= M.TEMPER_MAX) box += '<div class="mrow"><button class="btn sm" disabled>FULLY TEMPERED</button></div>';
      else box += '<div class="costline">' + COIN + '<span class="' + (s.coins < cost.coins ? 'no' : '') + '">' + cost.coins + '</span>' + SHARD + '<span class="' + (s.shards < cost.shards ? 'no' : '') + '">' + cost.shards + '</span></div><div class="mrow"><button class="btn go" data-forge="temper"' + (M.canPay(s, cost) ? '' : ' disabled') + '>TEMPER TO ' + (t + 1) + '</button></div>';
    }
    return sel + box + '</div>';
  };
  Rm.gemsHTML = () => {
    const s = Save.data, loose = s.gems.filter((g) => !s.gemSock.includes(g.id)).sort((a, b) => b.t - a.t || a.el.localeCompare(b.el));
    const socks = '<div class="gemrow">' + s.gemSock.map((id, i) => { const g = s.gems.find((x) => x.id === id); return '<div class="gemsock plate' + (g ? '' : ' empty') + '" data-sock="' + i + '">' + (g ? gemIc(g.el, g.t) + '<br>' + M.gemName(g) + '<br><span style="color:#9aff9a">' + M.fmtStats(M.GEM[g.el].fx(g.t)) + '</span>' : 'EMPTY<br>SOCKET ' + (i + 1)) + '</div>'; }).join('') + '</div>';
    const gs = M.gemStats(s), sum = '<div class="forgebox plate">CITADEL GEM BONUS: <span class="tr pend">' + (M.fmtStats(gs) || 'NONE SOCKETED') + '</span></div>';
    const ml = '<div class="gemrow">' + (loose.length ? loose.map((g) => '<div class="gem plate' + (Rm.gemSel === g.id ? ' sel' : '') + '" data-gem="' + g.id + '">' + gemIc(g.el, g.t) + '<br>' + M.GEM[g.el].name.split(' ')[0] + ' ' + ['', 'I', 'II', 'III', 'IV'][g.t] + '</div>').join('') : '<span style="color:#9a8aa0;font-size:9px">NO LOOSE GEMS. BUY GEMS IN THE SHOP.</span>') + '</div>';
    const mg = M.mergeable(s), merges = mg.length ? mg.map((g) => { const c = M.mergeCost(g.t), ok = s.coins >= c.coins && s.shards >= c.shards; return '<div class="costline plate" style="padding:3px;justify-content:space-between"><span>3x ' + gemIc(g.el, g.t) + ' ' + M.GEM[g.el].name + ' ' + ['', 'I', 'II', 'III', 'IV'][g.t] + ' &gt; ' + ['', 'I', 'II', 'III', 'IV'][g.t + 1] + '</span><span>' + COIN + c.coins + ' ' + SHARD + c.shards + '</span><button class="btn sm go" data-merge="' + g.el + ':' + g.t + '"' + (ok ? '' : ' disabled') + '>MERGE</button></div>'; }).join('') : '<div style="color:#9a8aa0;font-size:9px;padding:2px">NO MERGES YET: YOU NEED 3 LOOSE GEMS OF THE SAME KIND AND TIER.</div>';
    return '<div class="setsec">CITADEL SOCKETS</div>' + socks + sum + '<div class="setsec">LOOSE GEMS' + (Rm.gemSel ? ' - TAP A SOCKET TO PLACE' : ' - TAP ONE, THEN A SOCKET') + '</div>' + ml + '<div class="setsec">MERGE</div>' + merges;
  };
  Rm.smithAct = (a) => {
    const s = Save.data, h = Save.hero(Rm.sel); let r = null; Rm.msg = ''; Rm.msgBad = false;
    const px = window.innerWidth * 0.3, py = window.innerHeight * 0.62;
    if (a === 'reforge') { r = M.reforge(s, h); if (r.ok) { OB.Audio.hammer(); OB.Audio.shimmer(); Rm.pulse(px, py); Rm.msg = 'THE METAL SHIFTS... A NEW ROLL!'; } }
    else if (a === 'temper') { r = M.temper(s, h); if (r.ok) { OB.Audio.hammer(); OB.Audio.sizzle(); Rm.pulse(px, py); Rm.msg = 'TEMPERED TO ' + h.tmp + '/' + M.TEMPER_MAX + '!'; } }
    else if (a === 'keepnew' || a === 'keepold') { M.resolveReforge(h, a === 'keepnew'); OB.Audio.clang(); Rm.msg = a === 'keepnew' ? 'NEW TRAIT KEPT.' : 'OLD TRAIT KEPT.'; r = { ok: true }; }
    if (r && !r.ok) { OB.Audio.deny(); Rm.msg = r.msg; Rm.msgBad = true; }
    Save.save(true); Rm.hdr(); UIx().refreshPrep(); Rm.build();
  };
  Rm.merge = (key) => {
    const [el, t] = key.split(':'), r = M.mergeGems(Save.data, el, +t); Rm.msg = ''; Rm.msgBad = false;
    if (r.ok) { OB.Audio.gem(); OB.Audio.hammer(); Rm.msg = 'FORGED ' + M.gemName(r.gem) + '!'; Rm.gemSel = r.gem.id; Rm.pulse(window.innerWidth * 0.3, window.innerHeight * 0.55); Save.save(true); } else { OB.Audio.deny(); Rm.msg = r.msg; Rm.msgBad = true; }
    Rm.hdr(); Rm.build();
  };

  /* ===== KING: global buffs only; the King never appears on the battlefield ===== */
  Rm.kingHTML = () => {
    const s = Save.data, k = s.king, ks = M.kingStats(s), act = M.king(s);
    const kings = '<div class="kingrow">' + M.KINGS.map((kk) => { const own = k.kings.includes(kk.id); return '<div class="kingcard plate' + (k.active === kk.id ? ' on' : '') + (own ? '' : ' locked') + '" data-king="' + kk.id + '"><div class="kp" style="background-image:url(assets/rs/ui/kings/' + kk.sprite + '.png)"></div><b style="font-size:7px">' + kk.name + '</b><br><span style="color:#9aff9a">' + M.fmtStats(kk.base) + '</span>' + (own ? '' : '<br>' + CROWN + kk.cost) + '</div>'; }).join('') + '</div>';
    const slots = '<div class="accslots">' + M.SLOTS.map((sl) => { const id = k.eq[sl], a = id && M.ACCI[id]; return '<div class="accslot plate" data-unslot="' + sl + '">' + (a ? '<i class="ic" style="background-image:url(' + accImg(id) + ')"></i><b>' + a.name + '</b>' : '<i class="ic" style="opacity:.25;background-image:url(assets/rs/ui/icons/icon_king_24.png)"></i>') + '<small>' + SLOT_NAME[sl] + (a ? '' : ' - EMPTY') + '</small></div>'; }).join('') + '</div>';
    const own = M.ACC.map((a) => { const have = k.owned.includes(a.id); return '<div class="accit plate' + (have ? ' have' : '') + (k.eq[a.slot] === a.id ? ' eq' : '') + '" ' + (have ? 'data-acc="' + a.id + '"' : '') + '><i class="ic s32" style="background-image:url(' + accImg(a.id) + ')"></i><b style="color:#ffe9b0">' + a.name + '</b><span>' + SLOT_NAME[a.slot] + '</span><span style="color:#9aff9a">' + M.fmtStats(a.stats) + '</span>' + (have ? '' : '<span style="color:#ffcf7a">SHOP</span>') + '</div>'; }).join('');
    const row = (n, v) => '<span>' + n + '<b>' + M.pct(v) + '</b></span>';
    const buffs = '<div class="buffs plate">' + row('GOLD', ks.gold) + row('SOLDIER DMG', ks.dmg) + row('CIRCLE SIZE', ks.radius) + row('CRIT', ks.crit) + row('CITADEL HP', ks.hp) + row('DROP LUCK', ks.luck) + '</div>';
    return '<div class="rbody"><div class="setsec">' + act.name + ' <span style="color:#9a8aa0;letter-spacing:0">- ' + act.lore + '</span></div>' + kings + '<div class="setsec">ROYAL BUFFS (APPLY TO EVERYTHING)</div>' + buffs + '<div class="setsec">ACCESSORIES</div>' + slots + '<div class="acclist">' + own + '</div></div><div class="rfoot"><span style="flex:1;color:#9a8aa0">THE KING WATCHES FROM HIS THRONE. ACCESSORIES COME FROM THE SHOP.</span><button class="btn sm" data-kskills="1">KING SKILLS</button></div>';
  };
  Rm.kingAct = (b) => {
    const s = Save.data;
    if (b.dataset.king) { const id = +b.dataset.king; if (s.king.kings.includes(id)) { M.setKing(s, id); OB.Audio.fanfare(); } else { const r = M.buyKing(s, id); if (r.ok) { OB.Audio.fanfare(); OB.Audio.drop(5); OB.Render.toast('A NEW KING IS CROWNED', '#ffe9a0'); } else { OB.Audio.deny(); OB.Render.toast(r.msg, '#ff9aa8'); } } }
    else if (b.dataset.acc) { M.equipAcc(s, b.dataset.acc); OB.Audio.pick(); }
    else if (b.dataset.unslot) { s.king.eq[b.dataset.unslot] = null; OB.Audio.ui(); }
    else if (b.dataset.kskills) { OB.Tree.sel = 'K1'; UIx().openSkills(); return; }
    Save.save(true); Rm.hdr(); Rm.layout(); Rm.build(); UIx().refreshPrep();
  };

  /* ---------- delegated input ---------- */
  document.addEventListener('click', (e) => {
    const p = e.target.closest('#rm-panel'); if (!p || !Rm.cur) return;
    const b = e.target.closest('[data-buy],[data-refresh],[data-tab],[data-sel],[data-forge],[data-gem],[data-sock],[data-merge],[data-king],[data-acc],[data-unslot],[data-kskills]'); if (!b) return;
    OB.Audio.init();
    if (Rm.cur === 'shop') { if (b.dataset.buy != null) Rm.buy(+b.dataset.buy); else if (b.dataset.refresh) Rm.refresh(); }
    else if (Rm.cur === 'smith') {
      if (b.dataset.tab) { Rm.tab = b.dataset.tab; Rm.msg = ''; OB.Audio.ui(); Rm.build(); }
      else if (b.dataset.sel) { Rm.sel = +b.dataset.sel; Rm.msg = ''; OB.Audio.ui(); Rm.build(); }
      else if (b.dataset.forge) Rm.smithAct(b.dataset.forge);
      else if (b.dataset.merge) Rm.merge(b.dataset.merge);
      else if (b.dataset.gem) { Rm.gemSel = Rm.gemSel === +b.dataset.gem ? null : +b.dataset.gem; OB.Audio.ui(); Rm.build(); }
      else if (b.dataset.sock != null) { const i = +b.dataset.sock, s = Save.data; if (Rm.gemSel != null) { M.socket(s, Rm.gemSel, i); Rm.gemSel = null; OB.Audio.gem(); } else if (s.gemSock[i] != null) { M.unsocket(s, i); OB.Audio.ui(); } Save.save(true); Rm.build(); UIx().refreshPrep(); }
    } else if (Rm.cur === 'king') Rm.kingAct(b);
  });
})(window.OB);
