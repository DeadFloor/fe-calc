#!/usr/bin/env python3
"""v1.9.4 Playwright e2e: exported Excel labels have no stale version tags; Class_breakdown!A1 shows APP_VERSION.
Main calculator (styled and plain SheetJS export) and stability export. LibreOffice recalculation of the C1-C6 tables.
360x740 and 390x844, offline reload. Usage: python3 e2e-v194.py [base_url]"""
import asyncio, os, re, shutil, subprocess, sys
import openpyxl
from playwright.async_api import async_playwright
BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8851').rstrip('/')
OUT = '/workspace/fe-calc-v194/e2e'; os.makedirs(OUT, exist_ok=True)
results = []
def check(c, m):
    results.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m)
def close(a, b, tol=1e-6):
    try: return abs(float(a) - float(b)) < tol
    except Exception: return False
SET = """([sel, v]) => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent !== null) || document.querySelector(sel); if (!e) return false; e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); return true; }"""
STALE = re.compile(r'\(?\bv1\.[0-9]+(\.[0-9]+)?\b')

def scan(fn, ver, tag, main):
    wb = openpyxl.load_workbook(fn)
    bad = []
    for ws in wb.worksheets:
        for row in ws.iter_rows():
            for c in row:
                v = c.value
                if isinstance(v, str) and not v.startswith('=') and STALE.search(v):
                    if ws.title == 'Class_breakdown' and c.coordinate == 'A1' and v == 'FE by product class (v%s)' % ver: continue
                    bad.append('%s!%s=%r' % (ws.title, c.coordinate, v[:80]))
    check(not bad, tag + ': no stale version tags in exported cells %s' % bad[:5])
    if main:
        a1 = wb['Class_breakdown']['A1'].value
        check(a1 == 'FE by product class (v%s)' % ver, tag + ': Class_breakdown!A1 = %r (APP_VERSION %s)' % (a1, ver))
        labels = []
        run = wb['Run']
        for row in run.iter_rows():
            for c in row:
                if isinstance(c.value, str): labels.append(c.value)
        meta = [wb['Meta_notes'].cell(r, 1).value for r in range(1, wb['Meta_notes'].max_row + 1)]
        cb = [wb['Class_breakdown'].cell(r, 1).value for r in range(1, wb['Class_breakdown'].max_row + 1)]
        check('Potential sign' in labels and 'Averaging window' in labels and any(str(x or '').startswith('Additional products: ') for x in labels), tag + ': Run labels Potential sign / Averaging window / Additional products present without tags')
        check('minus_sign_all_potentials' in meta, tag + ': Meta_notes minus_sign_all_potentials present without tag')
        check('C1-C6 breakdown: hydrocarbons and oxygenates' in cb, tag + ': C1-C6 title present without tag')
    else:
        notes = []
        for ws in wb.worksheets:
            for row in ws.iter_rows():
                for c in row:
                    if isinstance(c.value, str) and c.value.startswith('User compound'): notes.append('%s!%s' % (ws.title, c.coordinate))
        print('   stability user-compound notes at', notes[:3])

def recalc_check(fn, tag):
    base = os.path.splitext(os.path.basename(fn))[0]
    st = os.path.join(OUT, base + '_stripped.xlsx'); rc = os.path.join(OUT, 'rc_' + base)
    openpyxl.load_workbook(fn).save(st)
    shutil.rmtree(rc, ignore_errors=True); os.makedirs(rc)
    subprocess.run(['soffice', '--headless', '--convert-to', 'xlsx', '--outdir', rc, st], capture_output=True, timeout=240)
    cf = openpyxl.load_workbook(st)['Class_breakdown']; cv = openpyxl.load_workbook(os.path.join(rc, base + '_stripped.xlsx'), data_only=True)['Class_breakdown']
    t0 = next(r for r in range(1, 250) if str(cf.cell(r, 1).value or '').startswith('C1-C6 breakdown'))
    hf = t0 + 2
    okf = all(str(cf.cell(r, c).value).startswith('=SUMIFS(') for r in (hf + 1, hf + 2) for c in range(2, 8))
    rows_ok = True
    for r in (hf + 1, hf + 2):
        vals = [cv.cell(r, c).value for c in range(2, 9)]
        if any(not isinstance(x, (int, float)) for x in vals) or not close(vals[6], sum(vals[:6])): rows_ok = False
    check(okf and rows_ok, tag + ': LibreOffice recalculation: C1-C6 FE formulas live and totals = sum of C1-C6 (rows %d-%d)' % (hf + 1, hf + 2))
    check(cv['A1'].value == cf['A1'].value, tag + ': title unchanged after recalculation (%r)' % cv['A1'].value)

async def export(pg, btn, name):
    async with pg.expect_download(timeout=30000) as d:
        await pg.evaluate("document.getElementById('%s').click()" % btn)
    dl = await d.value; fn = os.path.join(OUT, name + '.xlsx'); await dl.save_as(fn); return fn

async def run(b, w, h):
    tag = '%dx%d' % (w, h)
    ctx = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    pg = await ctx.new_page(); errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(BASE + '/#wiz=7', wait_until='networkidle')
    await pg.evaluate("() => { localStorage.clear(); localStorage.removeItem('fecalc.userCompounds.v1'); }"); await pg.reload(wait_until='networkidle')
    ver = await pg.evaluate("APP_VERSION")
    check(ver == '1.9.4', tag + ': version 1.9.4 (got %s)' % ver)
    await pg.evaluate(SET, ['#gc-pH', '6.8'])
    for i in range(4):
        await pg.evaluate("document.querySelector('[data-inj-tab=\"%d\"]') && document.querySelector('[data-inj-tab=\"%d\"]').click()" % (i, i))
        await pg.evaluate(SET, ['input[data-ik="%d"][data-f="j"]' % i, str(101 - i)])
        for pid, v in [("H2", 5000), ("CO", 2000), ("CH4", 300), ("C2H4", 800), ("C2H6", 100), ("C6H14", 40), ("2MeC5H12", 20)]:
            await pg.evaluate(SET, ['input[data-ik="%d"][data-pid="%s"]' % (i, pid), str(v + i * 10)])
    for pid, we in [("HCOO", "500"), ("EtOH", "200")]:
        await pg.evaluate(SET, ['input[data-liq="%s"][data-side="we"]' % pid, we])
    await pg.evaluate(SET, ['#gc-Q', '1000'])
    await pg.goto(BASE + '/#wiz=8', wait_until='networkidle'); await pg.reload(wait_until='networkidle')
    fn = await export(pg, 'gc-xlsx', 'main_styled_%d' % w)
    scan(fn, ver, tag + ' main styled', True); recalc_check(fn, tag + ' main styled')
    await ctx.add_init_script("Object.defineProperty(window, 'ExcelJS', { get: function () { return undefined; }, set: function () {}, configurable: true });")  # plain SheetJS export even when the service worker serves ExcelJS
    await pg.goto(BASE + '/#wiz=8', wait_until='networkidle'); await pg.reload(wait_until='networkidle')
    check(await pg.evaluate("typeof ExcelJS === 'undefined'"), tag + ': plain export: ExcelJS not loaded')
    fn2 = await export(pg, 'gc-xlsx', 'main_plain_%d' % w)
    check(openpyxl.load_workbook(fn2)['Class_breakdown'].freeze_panes is None, tag + ': plain export is the SheetJS workbook (no frozen panes)')
    scan(fn2, ver, tag + ' main plain', True); recalc_check(fn2, tag + ' main plain')
    check(await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), tag + ': main no horizontal scroll')
    # stability export
    ctxs = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    pgs = await ctxs.new_page()
    pgs.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pgs.goto(BASE + '/stability/', wait_until='networkidle')
    try:
        fs = await export(pgs, 'st-export', 'stability_%d' % w)
        scan(fs, ver, tag + ' stability', False)
    except Exception as e:
        check(False, tag + ': stability export failed %s' % e)
    check(await pgs.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), tag + ': stability no horizontal scroll')
    await ctxs.close()
    # offline
    await pg.goto(BASE + '/', wait_until='networkidle')
    await pg.evaluate('navigator.serviceWorker.ready'); await pg.reload(wait_until='networkidle')
    await ctx.set_offline(True); await pg.reload(wait_until='load')
    v = await pg.evaluate("typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''")
    check(v == '1.9.4', tag + ': offline reload shows %s' % v)
    await ctx.set_offline(False)
    check(not errs, tag + ': no console errors %s' % errs[:3])
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for w, h in [(360, 740), (390, 844)]:
            await run(b, w, h)
        await b.close()
    print('e2e-v194: %d/%d checks passed' % (sum(results), len(results)))
    sys.exit(0 if all(results) else 1)
asyncio.run(main())
