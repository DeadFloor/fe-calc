
#!/usr/bin/env python3
"""v1.9.0 Playwright e2e: averaging window (1.8.1) + auto-save with a fake clock, main calculator and stability page, 360x740 and 390x844.
Usage: python3 e2e-v190.py [base_url]"""
import asyncio, json, sys
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8851'
results = []
def check(c, m):
    results.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m)
SET = """([sel, v]) => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent !== null) || document.querySelector(sel); if (!e) return false; e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); return true; }"""
MAIN_RECS = """() => new Promise(res => { const q = indexedDB.open('fecalc-history'); q.onsuccess = () => { const db = q.result; try { const g = db.transaction('experiments').objectStore('experiments').getAll(); g.onsuccess = () => res(g.result.map(r => ({id: r.id, name: r.name, updatedAt: r.updatedAt, notes: r.state && r.state.notes, Eset: r.state && r.state.Eset}))); } catch (e) { res([]); } }; q.onerror = () => res([]); })"""
STAB_RECS = """() => new Promise(res => { const q = indexedDB.open('fecalc-stability'); q.onsuccess = () => { const db = q.result; try { const g = db.transaction('runs').objectStore('runs').getAll(); g.onsuccess = () => res(g.result.map(r => ({id: r.id, name: r.name, updatedAt: r.updatedAt, notes: r.state && r.state.notes, I: r.state && r.state.I_mA}))); } catch (e) { res(Object.values(JSON.parse(localStorage.getItem('fecalc.stability.runs.v1') || '{}'))); } }; q.onerror = () => res([]); })"""

async def status(pg):
    return await pg.evaluate("() => { const b = document.querySelector('.as-bar'); return b ? {txt: b.querySelector('.as-status').textContent, dis: b.querySelector('input').disabled, on: b.querySelector('input').checked} : null; }")

async def ff(pg, ms=61000):
    await pg.clock.fast_forward(ms)
    await pg.wait_for_timeout(400)

async def save_main(pg, name):
    await pg.evaluate("FEHistoryUI._save(%s, 'new')" % json.dumps(name))
    await pg.wait_for_timeout(400)

async def run_main(b, w, h):
    tag = '%dx%d main' % (w, h)
    ctx = await b.new_context(viewport={'width': w, 'height': h})
    pg = await ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.clock.install()
    await pg.goto(BASE + '/', wait_until='networkidle')
    await pg.evaluate("() => { localStorage.clear(); indexedDB.deleteDatabase('fecalc-history'); }")
    await pg.reload(wait_until='networkidle')
    await pg.wait_for_timeout(500)
    s = await status(pg)
    check(s and s['dis'] and 'Save as a new entry to turn on auto-save' in s['txt'], tag + ': before first save toggle disabled with hint %s' % s)
    hgt = await pg.evaluate("Math.round(document.querySelector('.as-toggle').getBoundingClientRect().height)")
    check(hgt >= 44, tag + ': toggle >= 44 px (%s)' % hgt)
    await pg.evaluate(SET, ['#gc-notes', 'draft before save'])
    await ff(pg, 125000)
    recs = await pg.evaluate(MAIN_RECS)
    check(len(recs) == 0, tag + ': no save before first manual save (%d entries)' % len(recs))
    await save_main(pg, 'Run A')
    recs = await pg.evaluate(MAIN_RECS)
    s = await status(pg)
    check(len(recs) == 1 and s and not s['dis'] and s['on'], tag + ': after save-as-new toggle enabled and ON %s' % s)
    await pg.evaluate(SET, ['#gc-notes', 'edit 1'])
    await ff(pg)
    recs = await pg.evaluate(MAIN_RECS)
    s = await status(pg)
    check(len(recs) == 1 and recs[0]['notes'] == 'edit 1', tag + ': auto-saved after 60 s with changes %s' % [(r['name'], r['notes']) for r in recs])
    check(s and s['txt'].startswith('Auto-saved ') and s['txt'].endswith(' SGT'), tag + ': status shows auto-save time %s' % (s and s['txt']))
    u1 = recs[0]['updatedAt'] if recs else None
    await ff(pg, 125000)
    recs = await pg.evaluate(MAIN_RECS)
    check(recs and recs[0]['updatedAt'] == u1, tag + ': no save when unchanged')
    # opt-out
    await pg.evaluate("document.querySelector('.as-cb').click()")
    s = await status(pg)
    check(s and not s['on'] and 'off' in s['txt'], tag + ': opt-out %s' % s)
    await pg.evaluate(SET, ['#gc-notes', 'edit 2'])
    await ff(pg, 125000)
    recs = await pg.evaluate(MAIN_RECS)
    check(recs[0]['notes'] == 'edit 1', tag + ': opt-out stops auto-save (%s)' % recs[0]['notes'])
    await pg.reload(wait_until='networkidle'); await pg.wait_for_timeout(500)
    s = await status(pg)
    check(s and not s['dis'] and not s['on'], tag + ': link + opt-out remembered after reload %s' % s)
    await pg.evaluate("document.querySelector('.as-cb').click()")
    await ff(pg)
    recs = await pg.evaluate(MAIN_RECS)
    check(recs[0]['notes'] == 'edit 2' and len(recs) == 1, tag + ': re-enabled auto-save writes pending change to same entry (%s)' % recs[0]['notes'])
    # second entry, then load first
    await pg.evaluate("FEHistoryUI._new()")
    await pg.wait_for_timeout(300)
    s = await status(pg)
    check(s and s['dis'], tag + ': New experiment unlinks (toggle disabled)')
    await pg.evaluate(SET, ['#gc-notes', 'run B'])
    await save_main(pg, 'Run B')
    recs = await pg.evaluate(MAIN_RECS)
    check(len(recs) == 2, tag + ': two entries saved (%d)' % len(recs))
    idA = [r['id'] for r in recs if r['name'] == 'Run A'][0]
    await pg.evaluate("id => FEHistoryUI._act(id, 'open')", idA)
    await pg.wait_for_timeout(400)
    await pg.evaluate(SET, ['#gc-notes', 'edit A again'])
    await ff(pg)
    recs = await pg.evaluate(MAIN_RECS)
    a = [r for r in recs if r['name'] == 'Run A'][0]; bb = [r for r in recs if r['name'] == 'Run B'][0]
    check(len(recs) == 2 and a['notes'] == 'edit A again' and bb['notes'] == 'run B', tag + ': loaded entry is the auto-save target; other entry untouched %s' % [(r['name'], r['notes']) for r in recs])
    # hide
    await pg.evaluate(SET, ['#gc-notes', 'edit before hide'])
    await pg.evaluate("() => { Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'}); document.dispatchEvent(new Event('visibilitychange')); }")
    await pg.wait_for_timeout(500)
    recs = await pg.evaluate(MAIN_RECS)
    a = [r for r in recs if r['name'] == 'Run A'][0]
    check(a['notes'] == 'edit before hide' and len(recs) == 2, tag + ': saves on visibilitychange hidden (%s)' % a['notes'])
    wd = await pg.evaluate('[document.documentElement.scrollWidth, innerWidth]')
    check(wd[0] <= wd[1] + 1, tag + ': no horizontal scroll %s' % wd)
    check(not errs, tag + ': no console errors %s' % errs[:3])
    await ctx.close()

async def run_stab(b, w, h):
    tag = '%dx%d stability' % (w, h)
    ctx = await b.new_context(viewport={'width': w, 'height': h})
    pg = await ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.clock.install()
    await pg.goto(BASE + '/stability/', wait_until='networkidle')
    await pg.evaluate("() => { localStorage.clear(); indexedDB.deleteDatabase('fecalc-stability'); }")
    await pg.reload(wait_until='networkidle')
    await pg.wait_for_timeout(600)
    s = await status(pg)
    check(s and s['dis'] and 'Save as a new entry to turn on auto-save' in s['txt'], tag + ': before first save toggle disabled with hint %s' % s)
    await pg.evaluate(SET, ['[data-s="notes"], #st-notes', 'draft'])
    await ff(pg, 125000)
    recs = await pg.evaluate(STAB_RECS)
    check(len(recs) == 0, tag + ': no save before first manual save (%d)' % len(recs))
    async def save_named(name):
        await pg.evaluate(SET, ['[data-s="runName"]', name])
        await pg.evaluate("document.getElementById('st-save').click()")
        await pg.wait_for_timeout(500)
    await save_named('Stab A')
    recs = await pg.evaluate(STAB_RECS)
    s = await status(pg)
    check(len(recs) == 1 and s and not s['dis'] and s['on'], tag + ': after Save run toggle enabled and ON (%d entries) %s' % (len(recs), s))
    await pg.evaluate(SET, ['[data-s="I_mA"]', '55'])
    await ff(pg)
    recs = await pg.evaluate(STAB_RECS)
    s = await status(pg)
    check(len(recs) == 1 and str(recs[0].get('I')) == '55', tag + ': auto-saved after 60 s with changes %s' % [(r['name'], r.get('I')) for r in recs])
    check(s and s['txt'].startswith('Auto-saved '), tag + ': status %s' % (s and s['txt']))
    u1 = recs[0].get('updatedAt')
    await ff(pg, 125000)
    recs = await pg.evaluate(STAB_RECS)
    check(recs[0].get('updatedAt') == u1, tag + ': no save when unchanged')
    await pg.evaluate("document.querySelector('.as-cb').click()")
    await pg.evaluate(SET, ['[data-s="I_mA"]', '60'])
    await ff(pg, 125000)
    recs = await pg.evaluate(STAB_RECS)
    check(str(recs[0].get('I')) == '55', tag + ': opt-out stops auto-save (%s)' % recs[0].get('I'))
    await pg.evaluate("document.querySelector('.as-cb').click()")
    await ff(pg)
    recs = await pg.evaluate(STAB_RECS)
    check(str(recs[0].get('I')) == '60', tag + ': re-enable saves pending change')
    await save_named('Stab B')
    recs = await pg.evaluate(STAB_RECS)
    check(len(recs) == 2, tag + ': Save run creates a second record (%d)' % len(recs))
    idA = [r['id'] for r in recs if r['name'] == 'Stab A'][0]
    await pg.evaluate("document.getElementById('st-open').click()")
    await pg.wait_for_timeout(400)
    await pg.evaluate("id => document.querySelector('.hx-card[data-id=\"' + id + '\"] [data-act=\"open\"]').click()", idA)
    await pg.wait_for_timeout(500)
    await pg.evaluate(SET, ['[data-s="I_mA"]', '77'])
    await ff(pg)
    recs = await pg.evaluate(STAB_RECS)
    a = [r for r in recs if r['name'] == 'Stab A'][0]; bb = [r for r in recs if r['name'] == 'Stab B'][0]
    check(len(recs) == 2 and str(a.get('I')) == '77' and str(bb.get('I')) == '60', tag + ': loaded entry is the target; other untouched %s' % [(r['name'], r.get('I')) for r in recs])
    await pg.evaluate(SET, ['[data-s="I_mA"]', '78'])
    await pg.evaluate("() => { Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'}); document.dispatchEvent(new Event('visibilitychange')); }")
    await pg.wait_for_timeout(500)
    recs = await pg.evaluate(STAB_RECS)
    a = [r for r in recs if r['name'] == 'Stab A'][0]
    check(str(a.get('I')) == '78' and len(recs) == 2, tag + ': saves on visibilitychange hidden (%s)' % a.get('I'))
    wd = await pg.evaluate('[document.documentElement.scrollWidth, innerWidth]')
    check(wd[0] <= wd[1] + 1, tag + ': no horizontal scroll %s' % wd)
    check(not errs, tag + ': no console errors %s' % errs[:3])
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for w, h in [(360, 740), (390, 844)]:
            await run_main(b, w, h)
            await run_stab(b, w, h)
        await b.close()
    print('%d/%d passed' % (sum(results), len(results)))
    sys.exit(0 if all(results) else 1)
asyncio.run(main())
