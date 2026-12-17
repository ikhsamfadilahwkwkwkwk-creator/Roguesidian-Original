#!/usr/bin/env python3
"""End-to-end check in headless Chromium: python3 tools/verify.py  (needs: pip install playwright && playwright install chromium; or PLAYWRIGHT_BROWSERS_PATH)
Covers: boot, asset loading, edge-to-edge canvas, hub header placement, minimal combat HUD, pulled-back camera, locked bursts, 210-roster,
Mythical-menu reveal, Fate Roll, and a short combat on every one of the 6 maps."""
import asyncio, json, os, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); PORT = '8123'
srv = subprocess.Popen(['node', 'tools/serve.js'], cwd=ROOT, env=dict(os.environ, PORT=PORT), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.2); URL = f'http://localhost:{PORT}/roguesidian.html'; fails = []
def check(c, msg):
    print(('PASS ' if c else 'FAIL ') + msg)
    if not c: fails.append(msg)
SAVE = lambda stage: """localStorage.setItem('roguesidian.save.v1',JSON.stringify({v:2,coins:500,shards:50,crowns:0,heroes:[%s],slots:[1,2,3,4,5,6,7],skills:{A1:2,C1:3,D1:2},unlocked:6,stage:%d,best:{},runs:2,opts:{sound:false,touch:'offset'}}))""" % (','.join("{id:%d,card:'%s',lvl:3,lock:false,asc:0}" % (i + 1, c) for i, c in enumerate(['rare_fire_2', 'epic_light_4', 'uncommon_rock_5', 'rare_dark_1', 'common_tree_6', 'rare_light_7', 'epic_fire_3'])), stage)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 844, 'height': 390}, device_scale_factor=2)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.add_init_script("localStorage.clear()")
        await pg.goto(URL); await pg.wait_for_timeout(2300)
        d = json.loads(await pg.evaluate("JSON.stringify(OB.game.debug())"))
        check(d['mode'] == 'prep' and not d['failed'], 'boots to hub, no failed assets ' + str(d['failed']))
        check(await pg.title() == 'Roguesidian', 'title is Roguesidian')
        check(await pg.evaluate("OB.D.UNITS.length") == 210, '210-soldier roster')
        check(await pg.evaluate("OB.D.RARITIES.every(r=>OB.D.ELEMENTS.every(e=>OB.D.UNITS.filter(u=>u.rarity==r&&u.element==e).length==7))"), 'exactly 7 units per rarity x element')
        check(await pg.evaluate("document.querySelector('.bar1 #p-info')!==null"), 'stage header lives inside the top bar')
        r = await pg.evaluate("(()=>{const c=document.getElementById('game').getBoundingClientRect();return [c.left,c.top,c.width,c.height,innerWidth,innerHeight]})()")
        check(r[0] == 0 and r[1] == 0 and r[2] == r[4] and r[3] == r[5], 'canvas is edge-to-edge')
        check(await pg.evaluate("OB.Save.data.mythUnlocked===false && document.getElementById('btn-myth').hidden"), 'Mythical menu hidden at start')
        check(not await pg.evaluate("OB.D.skillStats({}).hasBurstCircle||OB.D.skillStats({}).hasBurstTower"), 'both bursts locked at start')
        check(await pg.evaluate("(()=>{const s=OB.D.skillStats({E5:1,A5:1});return s.hasBurstCircle&&s.hasBurstTower})()"), 'bursts unlock via two deep nodes')
        await pg.evaluate("OB.Save.addHero('mythical_tree_3'); OB.UI.refreshPrep(); OB.UI.openSlots()")
        check(await pg.evaluate("!document.getElementById('btn-myth').hidden"), 'Mythical menu appears the moment the first Mythical is obtained')
        for stage in range(6):
            pg2 = await ctx.new_page(); e2 = []
            pg2.on('pageerror', lambda e: e2.append(str(e)))
            await pg2.add_init_script(SAVE(stage)); await pg2.goto(URL); await pg2.wait_for_timeout(2200)
            await pg2.click('#btn-start'); await pg2.wait_for_timeout(1500)
            if stage == 0:
                vis = await pg2.evaluate("['#prep','#slots','#skills','#elrow','#by','.bar1','.actions'].map(s=>{const e=document.querySelector(s);return !e||e.hidden||e.offsetParent===null})")
                check(all(vis) and await pg2.evaluate("!document.getElementById('btn-pause').hidden"), 'combat HUD: hub UI hidden, only pause icon remains')
                s = await pg2.evaluate("[OB.Render.s, OB.Render.W, OB.Render.cw]")
                check(s[2] / s[0] >= 400 * 1.24, 'combat camera pulled back >=24%% (view %.0f vs 400 world px)' % (s[2] / s[0]))
            await pg2.mouse.move(420, 250); await pg2.mouse.down()
            for i in range(10): await pg2.wait_for_timeout(1000); await pg2.mouse.move(320 + i * 25, 210 + (i % 3) * 30)
            d = json.loads(await pg2.evaluate("JSON.stringify(OB.game.debug())"))
            check(not d['errors'] and not e2, f'map {stage + 1} ({d["state"]}, wave {d["wave"]}) ran without errors {d["errors"][:1]}')
            if stage == 0 and d['mode'] == 'fate':
                check(await pg2.evaluate("!document.getElementById('fate').hidden"), 'Fate Roll / Siege Decree shown after wave clear')
            await pg2.close()
        check(not errs, 'no console errors on the hub ' + str(errs[:2]))
        await b.close()
try: asyncio.run(main())
finally: srv.terminate()
print('\nALL OK' if not fails else '\nFAILED: ' + '; '.join(fails)); sys.exit(1 if fails else 0)
