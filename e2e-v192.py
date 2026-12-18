#!/usr/bin/env python3
"""v1.9.2 Playwright e2e: Excel K5 "V RHE uncompensated" follows the averaging window (2-4 default, adjustable, ticks);
no personal names in served files; version 1.9.2. 360x740 and 390x844. Usage: python3 e2e-v192.py [base_url]"""
import asyncio, json, os, re, subprocess, sys, shutil, urllib.request
import openpyxl
from playwright.async_api import async_playwright
BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8851').rstrip('/')
OUT = '/workspace/fe-calc-v192/exports'; os.makedirs(OUT, exist_ok=True)
RC = OUT + '/rc192'
results = []
def check(c, m):
    results.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m)
def close(a, b, tol=1e-6):
    try: return abs(float(a) - float(b)) < tol
    except Exception: return False
SET = """([sel, v]) => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent !== null) || document.querySelector(sel); if (!e) return false; e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); return true; }"""
def E_RHE(E): return E + 0.197 + 0.0591 * 6.8

async def export(pg, name):
    async with pg.expect_download(timeout=30000) as d:
        await pg.evaluate("document.getElementById('gc-xlsx').click()")
    dl = await d.value; fn = f'{OUT}/{name}.xlsx'; await dl.save_as(fn); return fn

def recalc(fn):
    shutil.rmtree(RC, ignore_errors=True); os.makedirs(RC)
    subprocess.run(['soffice', '--headless', '--convert-to', 'xlsx', '--outdir', RC, fn], capture_output=True, timeout=240)
    return openpyxl.load_workbook(fn).worksheets[0], openpyxl.load_workbook(os.path.join(RC, os.path.basename(fn)), data_only=True).worksheets[0]

# CP, manual iR: E entered 1.80..1.86 with run-level minus -> E = -1.80,-1.82,-1.84,-1.86; uncompensated vs RHE = E + 0.197 + 0.0591*6.8
EU = [E_RHE(e) for e in (-1.80, -1.82, -1.84, -1.86)]

async def run(b, w, h):
    tag = '%dx%d' % (w, h)
    ctx = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    pg = await ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(BASE + '/', wait_until='networkidle')
    await pg.evaluate("localStorage.clear()"); await pg.reload(wait_until='networkidle')
    await pg.evaluate("() => { const e = document.querySelector('[data-v=\"expert\"]'); if (e) e.click(); }")
    check(await pg.evaluate("APP_VERSION") in ('1.9.2', '1.9.3', '1.9.4'), tag + ': version 1.9.2 or later 1.9.x')
    await pg.evaluate("document.querySelector('#gc-tech [data-v=\"CP\"]').click()")
    await pg.click('#gc-eneg')
    await pg.evaluate(SET, ['#gc-pH', '6.8'])
    for i, v in enumerate(['1.80', '1.82', '1.84', '1.86']):
        await pg.evaluate(f"document.querySelector('[data-inj-tab=\"{i}\"]').click()")
        await pg.evaluate(SET, [f'input[data-ik="{i}"][data-f="E"]', v])
        await pg.evaluate(SET, [f'input[data-ik="{i}"][data-pid="CO"]', '2000'])
    fn = await export(pg, 'k5_default_%d' % w)
    wf, wv = recalc(fn)
    exp = sum(EU[1:4]) / 3
    check(str(wf['K5'].value) == '=IFERROR(AVERAGEIFS(BQ11:BQ14,$AE$18:$AE$21,1),"")', tag + ': K5 formula %s' % wf['K5'].value)
    check(close(wv['K5'].value, exp), tag + ': K5 = mean of injections 2-4 = %s (expected %.5f; all-injection mean would be %.5f)' % (wv['K5'].value, exp, sum(EU) / 4))
    check(close(wv['O5'].value, exp), tag + ': O5 = K5 - M7 follows (%s)' % wv['O5'].value)
    check([wv['AE%d' % r].value for r in range(18, 22)] == [0, 1, 1, 1], tag + ': In average flags 0,1,1,1')
    # change window to 1-2
    await pg.evaluate(SET, ['#gc-avg-from', '1']); await pg.evaluate(SET, ['#gc-avg-to', '2']); await pg.wait_for_timeout(200)
    fn = await export(pg, 'k5_win12_%d' % w)
    wf, wv = recalc(fn)
    exp12 = sum(EU[0:2]) / 2
    check(close(wv['K5'].value, exp12), tag + ': window 1-2: K5 = %s (expected %.5f)' % (wv['K5'].value, exp12))
    # manual tick: window back to 2-4, untick injection #4 -> average of #2,#3
    await pg.evaluate(SET, ['#gc-avg-from', '2']); await pg.evaluate(SET, ['#gc-avg-to', '4']); await pg.wait_for_timeout(200)
    ticks = await pg.evaluate("() => [...document.querySelectorAll('[data-avg-tick]')].map(e => [e.getAttribute('data-avg-tick'), e.checked])")
    t4 = await pg.query_selector('[data-avg-tick="3"]')
    if t4: await t4.click(); await pg.wait_for_timeout(200)
    fn = await export(pg, 'k5_tick_%d' % w)
    wf, wv = recalc(fn)
    expT = sum(EU[1:3]) / 2
    check(t4 is not None and close(wv['K5'].value, expT), tag + ': untick #4: K5 = mean of #2,#3 = %s (expected %.5f) ticks=%s' % (wv['K5'].value, expT, ticks))
    check(await pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), tag + ': no horizontal scroll')
    check(not errs, tag + ': no console errors %s' % errs)
    await ctx.close()

def names():
    files = ['/', '/index.html', '/stability/', '/stability/index.html', '/app.js', '/script.js', '/history.js', '/README.md', '/DESIGN.md',
             '/manifest.webmanifest', '/stability/stability.js', '/stability/stability-core.js', '/esign.js', '/autosave.js', '/user-compounds.js', '/pwa.js', '/sw.js']
    bad = []
    for f in files:
        try: txt = urllib.request.urlopen(BASE + f + '?nc=1', timeout=30).read().decode('utf-8', 'ignore')
        except Exception as e: bad.append((f, 'fetch error %s' % e)); continue
        if re.search('ste' + 've', txt, re.I) or re.search(r'\bpan\b', txt, re.I): bad.append(f)
    check(not bad, 'no personal names in served files %s' % bad)
    t = urllib.request.urlopen(BASE + '/?nc=2').read().decode()
    m = re.search(r'<title>(.*?)</title>', t)
    check(m and m.group(1).strip() == 'eCO₂RR Faradaic Efficiency Calculator Suite', 'main title neutral: %s' % (m and m.group(1)))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for w, h in [(360, 740), (390, 844)]:
            await run(b, w, h)
        await b.close()
    names()
    print('e2e-v192: %d/%d checks passed' % (sum(results), len(results)))
    sys.exit(0 if all(results) else 1)
asyncio.run(main())
