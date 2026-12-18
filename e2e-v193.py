#!/usr/bin/env python3
"""v1.9.3 Playwright e2e: Excel export Class_breakdown holds the four product classes (FE and partial j) and the
C1-C6 tables for hydrocarbons and oxygenates (FE and j), as live formulas that recalculate (LibreOffice, after the
cached results are dropped by an openpyxl round-trip). User compounds by C number; compounds without a C number left out.
Styled (ExcelJS) and plain (SheetJS fallback) exports. 360x740 and 390x844; offline reload. Usage: python3 e2e-v193.py [base_url]"""
import asyncio, os, re, subprocess, sys, shutil
import openpyxl
from playwright.async_api import async_playwright
BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8851').rstrip('/')
OUT = '/workspace/fe-calc-v193/e2e'; os.makedirs(OUT, exist_ok=True)
results = []
def check(c, m):
    results.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m)
def close(a, b, tol=1e-6):
    try: return abs(float(a) - float(b)) < tol
    except Exception: return False
def num(x):
    try: return float(x)
    except Exception: return 0.0
SET = """([sel, v]) => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent !== null) || document.querySelector(sel); if (!e) return false; e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); return true; }"""

def recalc(fn):
    """drop cached formula results (LibreOffice keeps them on plain conversion), then recalculate with LibreOffice"""
    base = os.path.splitext(os.path.basename(fn))[0]
    st = os.path.join(OUT, base + '_stripped.xlsx'); rc = os.path.join(OUT, 'rc_' + base)
    openpyxl.load_workbook(fn).save(st)
    shutil.rmtree(rc, ignore_errors=True); os.makedirs(rc)
    subprocess.run(['soffice', '--headless', '--convert-to', 'xlsx', '--outdir', rc, st], capture_output=True, timeout=240)
    return openpyxl.load_workbook(st), openpyxl.load_workbook(os.path.join(rc, base + '_stripped.xlsx'), data_only=True)

PPM = [["H2", 5000], ["CO", 2000], ["CH4", 300], ["C2H4", 800], ["C2H6", 100], ["C3H8", 50], ["C6H14", 40], ["2MeC5H12", 20], ["t3C6H12", 10]]
JS = [101, 100, 99, 98]

async def add_compound(pg, name, n, formula, liquid, cls, cnum=None):
    if not await pg.is_visible("#uc-panel"): await pg.click("#uc-toggle")
    await pg.fill("#uc-name", name); await pg.fill("#uc-n", n)
    if formula: await pg.fill("#uc-formula", formula)
    await pg.click('input[name=uc-phase][value="%s"]' % ('liquid' if liquid else 'gas'))
    await pg.click('input[name=uc-cls][value="%s"]' % cls)
    if cnum: await pg.fill("#uc-cnum", cnum)
    await pg.click("#uc-save"); await pg.wait_for_timeout(200)

async def fill(pg):
    await pg.evaluate(SET, ['#gc-pH', '6.8'])
    for i in range(4):
        await pg.evaluate("document.querySelector('[data-inj-tab=\"%d\"]') && document.querySelector('[data-inj-tab=\"%d\"]').click()" % (i, i))
        await pg.evaluate(SET, ['input[data-ik="%d"][data-f="j"]' % i, str(JS[i])])
        for pid, v in PPM:
            await pg.evaluate(SET, ['input[data-ik="%d"][data-pid="%s"]' % (i, pid), str(v + i * 10)])
        await pg.evaluate("""(i) => { const e = [...document.querySelectorAll('input[data-ik="' + i + '"][data-pid^="U"]')].find(x => (x.getAttribute('aria-label') || '').indexOf('2-Methylhexane') === 0); if (e) { e.value = String(15 + i * 5); e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); } }""", i)
    for pid, we in [("HCOO", "500"), ("EtOH", "200"), ("MeOH", "50"), ("1HexOH", "20")]:
        await pg.evaluate(SET, ['input[data-liq="%s"][data-side="we"]' % pid, we])
    await pg.evaluate("""() => { for (const e of document.querySelectorAll('input[data-liq^="U"][data-side="we"]')) { const l = e.getAttribute('aria-label') || ''; const v = l.indexOf('UserC4diol') === 0 ? '40' : (l.indexOf('UserNoC') === 0 ? '60' : null); if (v) { e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); } } }""")
    await pg.evaluate(SET, ['#gc-Q', '1000'])

async def export(pg, name):
    await pg.goto(BASE + '/#wiz=8', wait_until='networkidle'); await pg.reload(wait_until='networkidle')
    async with pg.expect_download(timeout=30000) as d:
        await pg.evaluate("document.getElementById('gc-xlsx').click()")
    dl = await d.value; fn = os.path.join(OUT, name + '.xlsx'); await dl.save_as(fn); return fn

def verify(fn, tag, styled):
    wf, wv = recalc(fn)
    check('Class_breakdown' in wf.sheetnames, tag + ': Class_breakdown sheet present (%s)' % wf.sheetnames)
    cf, cv = wf['Class_breakdown'], wv['Class_breakdown']
    run = [s for s in wv.sheetnames if s not in ('GC_FE', 'Meta_notes', 'Class_breakdown', 'ASF_hydrocarbons', 'ASF_oxygenates')][0]
    rv = wv[run]
    # locate blocks
    sh = next(r for r in range(1, 200) if cf.cell(r, 1).value == 'Class' and cf.cell(r, 2).value == 'FE (%)')
    labels = [cf.cell(sh + k, 1).value for k in range(1, 6)]
    check(labels == ['Hydrocarbons', 'HER (H₂)', 'Oxygenates', 'CO', 'Total FE'], tag + ': four main classes in the summary %s' % labels)
    check(cf.cell(sh, 3).value == 'j (mA cm^-2)' and cf['I3'].value == 'j (mA cm^-2)', tag + ': partial current density columns present')
    t0 = next(r for r in range(sh, 250) if str(cf.cell(r, 1).value or '').startswith('C1-C6 breakdown'))
    hf, hj = t0 + 2, t0 + 7
    check([cf.cell(hf, c).value for c in range(1, 9)] == ['Class'] + ['C%d FE (%%)' % n for n in range(1, 7)] + ['Total FE (%)'], tag + ': FE C1-C6 header row %d' % hf)
    check([cf.cell(hj, c).value for c in range(1, 9)] == ['Class'] + ['C%d j (mA cm^-2)' % n for n in range(1, 7)] + ['Total j (mA cm^-2)'], tag + ': j C1-C6 header row %d' % hj)
    check([cf.cell(hf + 1, 1).value, cf.cell(hf + 2, 1).value, cf.cell(hj + 1, 1).value, cf.cell(hj + 2, 1).value] == ['Hydrocarbons', 'Oxygenates'] * 2, tag + ': two rows Hydrocarbons / Oxygenates in both tables')
    check(not cf.merged_cells.ranges, tag + ': no merged cells on Class_breakdown')
    # formulas
    live = all(isinstance(cf.cell(r, c).value, str) and cf.cell(r, c).value.startswith('=SUMIFS($') for r in (hf + 1, hf + 2, hj + 1, hj + 2) for c in range(2, 8))
    check(live, tag + ': C1-C6 cells are live SUMIFS formulas, e.g. %s' % cf.cell(hf + 1, 2).value)
    check(all(str(cf.cell(r, 8).value).startswith('=SUM(B%d:G%d)' % (r, r)) for r in (hf + 1, hf + 2, hj + 1, hj + 2)), tag + ': totals are SUM of C1-C6')
    first, last = 4, sh - 2
    prods = []
    for r in range(first, last + 1):
        if cf.cell(r, 1).value: prods.append(dict(r=r, name=cf.cell(r, 1).value, cls=cf.cell(r, 2).value, cn=cf.cell(r, 3).value, fe=cv.cell(r, 6).value, j=cv.cell(r, 9).value, f=cf.cell(r, 6).value))
    orig = openpyxl.load_workbook(fn, data_only=True)['Class_breakdown']
    diffs = [(r, orig.cell(r, 6).value, cv.cell(r, 6).value) for r in range(first, last + 1) if (orig.cell(r, 6).value is None) != (cv.cell(r, 6).value is None) or (orig.cell(r, 6).value is not None and not close(orig.cell(r, 6).value, cv.cell(r, 6).value, 1e-9))]
    check(not diffs, tag + ': cached per-product FE equals the recalculated (windowed) FE %s' % diffs[:3])
    jabs = num(rv['F7'].value)
    check(close(jabs, sum(JS[1:4]) / 3), tag + ': F7 |j| = mean of injections 2-4 = %s' % jabs)
    gas_ok = all(("'" in str(p['f']) or 'Run' in str(p['f'])) for p in prods if p['fe'] is not None)
    check(gas_ok, tag + ': per-product FE cells reference the run sheet')
    check(all(close(p['j'], num(p['fe']) / 100 * jabs) for p in prods if p['j'] is not None), tag + ': per-product j = FE/100 x |j|')
    # class summary
    for k, lab in enumerate(labels[:4]):
        fe = sum(num(p['fe']) for p in prods if p['cls'] == lab); jj = sum(num(p['j']) for p in prods if p['cls'] == lab)
        check(close(cv.cell(sh + 1 + k, 2).value, fe) and close(cv.cell(sh + 1 + k, 3).value, jj), tag + ': %s FE %s / j %s match the product rows' % (lab, cv.cell(sh + 1 + k, 2).value, cv.cell(sh + 1 + k, 3).value))
    # C1-C6
    for (h, key, unit) in ((hf, 'fe', 'FE'), (hj, 'j', 'j')):
        for gi, lab in enumerate(['Hydrocarbons', 'Oxygenates']):
            r = h + 1 + gi
            exp = []
            for n in range(1, 7):
                exp.append(sum(num(p[key]) for p in prods if p['cls'] == lab and p['cn'] not in (None, '') and int(p['cn']) == n))
            got = [num(cv.cell(r, c).value) for c in range(2, 8)]
            check(all(close(a, b) for a, b in zip(got, exp)), tag + ': %s %s C1-C6 %s = expected %s' % (lab, unit, [round(x, 6) for x in got], [round(x, 6) for x in exp]))
            tot = num(cv.cell(r, 8).value)
            outside = sum(num(p[key]) for p in prods if p['cls'] == lab and (p['cn'] in (None, '') or not 1 <= int(p['cn']) <= 6))
            cls_tot = sum(num(p[key]) for p in prods if p['cls'] == lab)
            check(close(tot, sum(exp)) and close(tot + outside, cls_tot), tag + ': %s %s total %s + outside C1-C6/no C number %s = class total %s' % (lab, unit, tot, outside, cls_tot))
    names = {p['name']: p for p in prods}
    u7 = [p for p in prods if str(p['name']).startswith('2-Methylhexane')]
    u4 = [p for p in prods if str(p['name']).startswith('UserC4diol')]
    u0 = [p for p in prods if str(p['name']).startswith('UserNoC')]
    check(u7 and u7[0]['cn'] == 7 and num(u7[0]['fe']) > 0, tag + ': user C7 hydrocarbon listed with C number 7 %s' % ([(u7[0]['cn'], u7[0]['fe'])] if u7 else None))
    check(u4 and u4[0]['cn'] == 4 and num(u4[0]['fe']) > 0 and close(cv.cell(hf + 2, 5).value, num(u4[0]['fe'])), tag + ': user C4 oxygenate counted in Oxygenates C4 (%s)' % cv.cell(hf + 2, 5).value)
    check(u0 and u0[0]['cn'] in (None, '') and num(u0[0]['fe']) > 0, tag + ': user oxygenate without C number listed, C number blank (%s)' % (u0 and u0[0]['fe']))
    hc = [num(p['fe']) for p in prods if p['cls'] == 'Hydrocarbons' and p['cn'] == 6]
    check(len([x for x in hc if x > 0]) == 3 and close(cv.cell(hf + 1, 7).value, sum(hc)), tag + ': hydrocarbon C6 sums 3 isomers (hexane, 2-methylpentane, trans-3-hexene)')
    fm = [p for p in prods if str(p['name']).startswith('Formate')]
    check(fm and fm[0]['cls'] == 'Oxygenates', tag + ': formate is an oxygenate')
    return dict(sh=sh, hf=hf, hj=hj, cv=cv, prods=prods, jabs=jabs)

async def run(b, w, h):
    tag = '%dx%d' % (w, h)
    ctx = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    pg = await ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(BASE + '/#wiz=7', wait_until='networkidle')
    await pg.evaluate("() => { localStorage.clear(); localStorage.removeItem('fecalc.userCompounds.v1'); }"); await pg.reload(wait_until='networkidle')
    check(await pg.evaluate("APP_VERSION") in ('1.9.3', '1.9.4'), tag + ': version 1.9.3 or later')
    await add_compound(pg, "2-Methylhexane", "44", "C7H16", False, "hydrocarbon")
    await add_compound(pg, "UserC4diol", "10", "", True, "oxygenate", "4")
    await add_compound(pg, "UserNoC", "6", "", True, "oxygenate")
    await fill(pg)
    fn = await export(pg, 'styled_%d' % w)
    info = verify(fn, tag + ' styled', True)
    check(await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), tag + ': no horizontal scroll')
    # plain SheetJS fallback: ExcelJS unavailable
    ctx2 = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    pg2 = await ctx2.new_page()
    pg2.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg2.goto(BASE + '/#wiz=7', wait_until='networkidle')
    await pg2.evaluate("() => { localStorage.clear(); localStorage.removeItem('fecalc.userCompounds.v1'); }"); await pg2.reload(wait_until='networkidle')
    await add_compound(pg2, "2-Methylhexane", "44", "C7H16", False, "hydrocarbon")
    await add_compound(pg2, "UserC4diol", "10", "", True, "oxygenate", "4")
    await add_compound(pg2, "UserNoC", "6", "", True, "oxygenate")
    await fill(pg2)
    await ctx2.add_init_script("Object.defineProperty(window, 'ExcelJS', { get: function () { return undefined; }, set: function () {}, configurable: true });")  # plain SheetJS export even when the service worker serves ExcelJS
    fn2 = await export(pg2, 'plain_%d' % w)
    verify(fn2, tag + ' plain', False)
    await ctx2.close()
    # offline
    await pg.evaluate('navigator.serviceWorker.ready'); await pg.reload(wait_until='networkidle')
    await ctx.set_offline(True)
    await pg.reload(wait_until='load')
    v = await pg.evaluate("typeof APP_VERSION !== 'undefined' ? APP_VERSION : ''")
    check(v in ('1.9.3', '1.9.4'), tag + ' offline reload shows %s' % v)
    await ctx.set_offline(False)
    check(not errs, tag + ': no console errors %s' % errs[:3])
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for w, h in [(360, 740), (390, 844)]:
            await run(b, w, h)
        await b.close()
    print('e2e-v193: %d/%d checks passed' % (sum(results), len(results)))
    sys.exit(0 if all(results) else 1)
asyncio.run(main())
