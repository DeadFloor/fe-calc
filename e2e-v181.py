#!/usr/bin/env python3
"""v1.8.1 averaging window (main calculator), 360x740 and 390x844. Usage: python3 e2e-v181.py [base_url]"""
import asyncio, json, sys
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8851'
results = []
def check(c, m):
    results.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m)
SET = """([sel, v]) => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent !== null) || document.querySelector(sel); if (!e) return false; e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); return true; }"""
FAC = [1.0, 0.8, 1.0, 1.2]
async def fill(pg):
    await pg.goto(BASE + '/#wiz=7', wait_until='networkidle')
    await pg.reload(wait_until='networkidle')
    st = await pg.evaluate("JSON.parse(localStorage.getItem('gcfe.v1'))")
    base = {'H2': 5000, 'CO': 2000, 'CH4': 300, 'C2H4': 800, 'C6H14': 50, '2MeC5H12': 100}
    for i in range(len(st['inj'])):
        await pg.evaluate("k => { const t = document.querySelector('[data-inj-tab=\"' + k + '\"]'); if (t) t.click(); }", i)
        await pg.evaluate(SET, ['input[data-ik="%d"][data-f="j"]' % i, '100'])
        for pid, v in base.items():
            await pg.evaluate(SET, ['input[data-ik="%d"][data-pid="%s"]' % (i, pid), str(round(v * FAC[i]))])
    await pg.goto(BASE + '/#wiz=8', wait_until='networkidle'); await pg.reload(wait_until='networkidle')
async def h2mean(pg):
    rows = await pg.evaluate("() => [...document.querySelectorAll('#gc-table tbody tr')].map(r => [r.querySelector('th').innerText.trim(), r.cells[r.cells.length-1].innerText.trim()])")
    for n, v in rows:
        if n.startswith('Hydrogen'): return v
    return None
async def run(b, w, h):
    tag = '%dx%d' % (w, h)
    ctx = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    pg = await ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    # migration from a 1.8.0 saved run (schema 6)
    await pg.goto(BASE + '/', wait_until='networkidle')
    await pg.evaluate('localStorage.clear()')
    old = json.loads(open('/workspace/fe-calc-v180/main_state.json').read()); old['schema'] = 6
    for k in ('avgFrom', 'avgTo', 'avgTicks'): old.pop(k, None)
    await pg.evaluate("o => localStorage.setItem('gcfe.v1', JSON.stringify(o))", old)
    await pg.reload(wait_until='networkidle')
    st = await pg.evaluate("JSON.parse(localStorage.getItem('gcfe.v1'))")
    check(st.get('schema') == 7 and st.get('avgFrom') == '2' and st.get('avgTo') == '4', tag + ' migration: 1.8.0 run gets default window 2-4 (schema %s)' % st.get('schema'))
    # fresh run
    await pg.evaluate('localStorage.clear()')
    await fill(pg)
    check(await pg.input_value('#gc-avg-from') == '2' and await pg.input_value('#gc-avg-to') == '4', tag + ' default inputs 2 and 4')
    modes = await pg.evaluate("[document.getElementById('gc-avg-from').inputMode, document.getElementById('gc-avg-to').inputMode]")
    check(modes == ['numeric', 'numeric'], tag + ' numeric keypad %s' % modes)
    sizes = await pg.evaluate("() => ['#gc-avg-from','#gc-avg-to','#gc-avg-reset'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().height)).concat([...document.querySelectorAll('.gc-avg-tick')].map(e => Math.round(e.getBoundingClientRect().height)))")
    check(all(x >= 44 for x in sizes), tag + ' tap targets >= 44 px %s' % sizes)
    ticks = await pg.evaluate("() => [...document.querySelectorAll('[data-avg-tick]')].map(e => e.checked)")
    check(ticks == [False, True, True, True], tag + ' default ticks only 2-4 %s' % ticks)
    m = await h2mean(pg)
    check(m and m.startswith('14.3'), tag + ' H2 mean over 2-4 = 14.3 (got %s)' % m)
    note = await pg.inner_text('#gc-avg-note')
    check('#2, #3, #4' in note, tag + ' note lists averaged injections')
    cls = await pg.inner_text('#gc-class')
    check('#2' in cls and '14.3' in cls, tag + ' class breakdown uses window')
    # change window to 1-4
    await pg.fill('#gc-avg-from', '1')
    ticks = await pg.evaluate("() => [...document.querySelectorAll('[data-avg-tick]')].map(e => e.checked)")
    m = await h2mean(pg)
    check(ticks == [True]*4 and m.startswith('14.3'), tag + ' window 1-4 includes all %s %s' % (ticks, m))
    # manual tick: exclude #4
    await pg.evaluate("() => { const c = document.querySelectorAll('[data-avg-tick]')[3]; c.click(); }")
    st = await pg.evaluate("JSON.parse(localStorage.getItem('gcfe.v1'))")
    note = await pg.inner_text('#gc-avg-note')
    check(len(st.get('avgTicks', {})) == 1 and 'manual' in note, tag + ' manual exclude stored %s' % st.get('avgTicks'))
    m = await h2mean(pg)
    check(m.startswith('13.4'), tag + ' mean of #1-#3 = 13.4 (got %s)' % m)
    await pg.reload(wait_until='networkidle')
    st = await pg.evaluate("JSON.parse(localStorage.getItem('gcfe.v1'))")
    check(st.get('avgFrom') == '1' and len(st.get('avgTicks', {})) == 1, tag + ' window and ticks persist after reload')
    # customised run kept on reload (migration does not override)
    check(await pg.input_value('#gc-avg-from') == '1', tag + ' customised window kept')
    # validation
    await pg.fill('#gc-avg-to', '9')
    note = await pg.inner_text('#gc-avg-note')
    check('between 1 and 4' in note, tag + ' out-of-range To flagged: %s' % note[:120])
    await pg.fill('#gc-avg-from', '3'); await pg.fill('#gc-avg-to', '2')
    note = await pg.inner_text('#gc-avg-note')
    check('before' in note, tag + ' To before From flagged')
    await pg.click('#gc-avg-reset')
    ticks = await pg.evaluate("() => [...document.querySelectorAll('[data-avg-tick]')].map(e => e.checked)")
    check(ticks == [False, True, True, True] and await pg.input_value('#gc-avg-to') == '4', tag + ' reset restores default 2-4 and clears manual ticks')
    wd = await pg.evaluate('[document.documentElement.scrollWidth, innerWidth]')
    check(wd[0] <= wd[1] + 1, tag + ' no horizontal scroll %s' % wd)
    # excel
    async with pg.expect_download(timeout=30000) as d:
        await pg.evaluate("document.getElementById('gc-xlsx').click()")
    dl = await d.value
    await dl.save_as('/workspace/fe-calc-v180/exports/e2e181_%d.xlsx' % w)
    check(True, tag + ' xlsx exported')
    # offline
    await pg.evaluate('navigator.serviceWorker.ready'); await pg.reload(wait_until='networkidle')
    await ctx.set_offline(True)
    await pg.reload(wait_until='load')
    check(await pg.evaluate("typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''") and __import__('re').match(r'^1\.9\.\d+$', await pg.evaluate("typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''")), tag + ' offline reload shows 1.9.x')
    await ctx.set_offline(False)
    check(not errs, tag + ' no console errors %s' % errs[:3])
    await ctx.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for w, h in [(360, 740), (390, 844)]:
            await run(b, w, h)
        await b.close()
    print('%d/%d passed' % (sum(results), len(results)))
    sys.exit(0 if all(results) else 1)
asyncio.run(main())
