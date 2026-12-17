"""Browser smoke test + screenshots (needs `pip install playwright` + chromium). Usage: python3 tools/verify_ui.py [outdir]
Serves the repo, loads the game at a phone-landscape viewport, fails on console errors / missing assets, and walks every screen."""
import sys, os, threading, http.server, socketserver, json, functools
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/shots'; os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), Q); port = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
errs = []; fails = 0
def check(c, m):
    global fails
    print(('ok   ' if c else 'FAIL ') + m); fails += 0 if c else 1
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 800, 'height': 360}, device_scale_factor=2, has_touch=False); pg = ctx.new_page()
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append('PAGEERR ' + str(e)))
    pg.goto('http://127.0.0.1:%d/roguesidian.html' % port); pg.wait_for_function("OB.game && OB.game.debug().mode==='prep'", timeout=20000); pg.wait_for_timeout(600)
    d = pg.evaluate('OB.game.debug()'); check(not d['failed'], 'no failed assets ' + str(d['failed'][:3])); check(not d['errors'], 'no runtime errors ' + str(d['errors'][:2]))
    snap = lambda n: pg.screenshot(path=os.path.join(OUT, n + '.png'))
    snap('01_hub_fresh')
    locked = pg.evaluate("['shop','smith','king'].map(k=>document.querySelector('#btn-'+k).classList.contains('locked')+':'+document.querySelector('#btn-'+k).textContent.trim())")
    print('     gates:', locked); check(all(x.startswith('true') for x in locked) and 'WAVE 2' in locked[0] and 'WAVE 4' in locked[1] and 'WAVE 3' in locked[2], 'fresh save: all three rooms locked with correct WAVE X text')
    check(pg.evaluate("!document.querySelector('#btn-rst')"), 'RST button removed from the hub'); check(pg.evaluate("!!document.querySelector('#btn-settings')"), 'settings gear present')
    pg.click('#btn-shop'); pg.wait_for_timeout(300); check(pg.evaluate("OB.Rooms.cur===null && document.querySelector('#room').hidden"), 'locked SHOP does not open')
    # progress the save: reach wave 4, give resources + soldiers
    pg.evaluate("""(()=>{const s=OB.Save.data;s.maxWave=4;s.coins=2500;s.shards=300;s.crowns=9;s.runs=1;s.mythUnlocked=true;s.sigils=6;
      ['common_fire_1','rare_light_3','epic_dark_5','legendary_tree_2','uncommon_rock_4','rare_fire_6','mythical_light_1'].forEach((c,i)=>{const h=OB.Save.addHero(c,3+i);s.slots[i]=h.id;});
      OB.Meta.addGem(s,'fire',1);OB.Meta.addGem(s,'fire',1);OB.Meta.addGem(s,'fire',1);OB.Meta.addGem(s,'dark',2);s.king.owned.push('obsidian_crown','guild_scepter','war_mantle');s.king.eq.head='obsidian_crown';
      OB.UI.refreshPrep();OB.game.rebuildPrep();})()""")
    pg.wait_for_timeout(500); snap('02_hub_unlocked')
    for k, nm in (('shop', '03_room_shop'), ('smith', '04_room_forge'), ('king', '05_room_throne')):
        pg.click('#btn-' + k); pg.wait_for_timeout(1100); snap(nm)
        check(pg.evaluate("OB.Rooms.cur==='%s' && document.querySelector('#room').classList.contains('in')" % k), k + ' room slid in')
        if k == 'shop':
            n = pg.evaluate("document.querySelectorAll('.slotit').length"); check(4 <= n <= 6, 'shop shows %d slots' % n)
            pg.click('.slotit:not(.sold)'); pg.wait_for_timeout(500); snap('03b_shop_bought'); pg.click('#recruit [data-act=close]') if pg.evaluate("!document.querySelector('#recruit').hidden") else None
            check(pg.evaluate("!!document.querySelector('.sold-stamp')"), 'SOLD wax stamp rendered')
        if k == 'smith':
            pg.click('[data-tab=temper]'); pg.click('[data-forge=temper]'); pg.wait_for_timeout(300); check(pg.evaluate("OB.Save.data.heroes.some(h=>h.tmp>=1)"), 'temper applied'); pg.click('[data-tab=reforge]'); pg.click('[data-forge=reforge]'); pg.wait_for_timeout(300); snap('04b_forge_reforge'); check(pg.evaluate("OB.Save.data.heroes.some(h=>h.pend)"), 'reforge produced a pending roll'); pg.click('[data-forge=keepnew]')
            pg.click('[data-tab=gems]'); pg.wait_for_timeout(250); snap('04c_forge_gems'); pg.click('[data-merge]'); pg.wait_for_timeout(250); check(pg.evaluate("OB.Save.data.gems.some(g=>g.el==='fire'&&g.t===2)"), 'gem merge produced a tier-2 gem')
        if k == 'king':
            pg.click('[data-kskills]'); pg.wait_for_timeout(700); snap('05b_king_skills'); pg.click('#skills [data-act=close]'); pg.wait_for_timeout(200)
        pg.click('[data-act=roomclose]'); pg.wait_for_timeout(1100); check(pg.evaluate("OB.Rooms.cur===null && document.querySelector('#room').hidden"), k + ' room closed back to the courtyard')
    for sel, nm in (('#btn-slots', '06_slots'), ('#btn-skills', '07_skills'), ('#btn-hoard', '08_hoard'), ('#btn-bestiary', '09_bestiary'), ('#btn-settings', '10_settings')):
        pg.click(sel); pg.wait_for_timeout(600); snap(nm)
        if sel == '#btn-settings':
            pg.click('[data-act=sv-export]'); pg.wait_for_timeout(100); code = pg.evaluate("document.querySelector('#set-save').value"); check(code.startswith('RSV3.'), 'export code produced')
            check(pg.evaluate("document.querySelector('#rst-type').disabled"), 'typed reset disabled until RESET typed'); pg.fill('#rst-in', 'reset'); check(pg.evaluate("!document.querySelector('#rst-type').disabled"), 'typing RESET enables reset')
            pg.fill('#rst-in', 'nope'); check(pg.evaluate("document.querySelector('#rst-type').disabled"), 'wrong word keeps reset disabled')
            # hold < 3s must NOT reset
            box = pg.locator('#rst-hold').bounding_box(); pg.mouse.move(box['x'] + 10, box['y'] + 10); pg.mouse.down(); pg.wait_for_timeout(1200); pg.mouse.up(); check(pg.evaluate("OB.Save.data.heroes.length>0"), 'short hold does not reset')
            pg.click('[data-set=music]'); check(pg.evaluate("OB.Save.data.opts.music===false"), 'music toggle'); pg.click('[data-set=touch]'); check(pg.evaluate("OB.Save.data.opts.touch==='direct'"), 'touch aiming toggle')
            snap('10b_settings_used')
        pg.click('%s [data-act=close]' % ('#' + nm.split('_', 1)[1] if False else {'06_slots': '#slots', '07_skills': '#skills', '08_hoard': '#hoard', '09_bestiary': '#bestiary', '10_settings': '#settings'}[nm]))
        pg.wait_for_timeout(200)
    # combat
    pg.click('#btn-start'); pg.wait_for_timeout(2600); pg.evaluate("OB.game.battle.startWave && OB.game.battle.state==='intro' && OB.game.battle.startWave()"); pg.wait_for_timeout(3500); snap('11_combat')
    pg.evaluate("(()=>{const B=OB.game.battle;B.decree=B.rollDecree();B.setDecree(B.decree);B.peek={k:'decree',t:6};})()"); pg.wait_for_timeout(300); snap('12_combat_peek_decree')
    pg.evaluate("(()=>{const B=OB.game.battle;B.spawnBoss({x:B.cx,y:B.cy-90});B.enemies.forEach(e=>{if(e.boss){e.enter=0;e.hp=e.max*0.62;}});B.peek={k:'rule',t:6};})()"); pg.wait_for_timeout(500); snap('13_combat_boss')
    pg.evaluate("OB.game.battle.castle.hp=0"); pg.wait_for_timeout(2500); snap('14_result'); check(pg.evaluate("!document.querySelector('#result').hidden"), 'result recap shown after defeat')
    # Endless Crown League: unlocked only after Stage VI is cleared
    pg.click('[data-act=menu]'); pg.wait_for_timeout(600); check(pg.evaluate("!document.querySelector('[data-s=e]')"), 'endless tab hidden before Stage VI is cleared')
    pg.evaluate("OB.Save.data.best[5]=12;OB.Save.data.unlocked=6;OB.UI.refreshPrep()"); pg.wait_for_timeout(200); check(pg.evaluate("!!document.querySelector('[data-s=e]')"), 'endless tab appears after Stage VI clear')
    pg.click('[data-s=e]'); pg.wait_for_timeout(300); snap('15_hub_endless'); pg.click('#btn-start'); pg.wait_for_timeout(2500); check(pg.evaluate("OB.game.battle.endless===true && OB.game.battle.st.waves===Infinity"), 'endless run started'); snap('16_endless_combat')
    d = pg.evaluate('OB.game.debug()'); check(not d['errors'], 'no runtime errors after full walk ' + str(d['errors'][:2]))
    b.close()
check(not errs, 'no console errors: ' + str(errs[:3]))
print('\nFAILED %d' % fails if fails else '\nALL PASSED'); srv.shutdown(); sys.exit(1 if fails else 0)
