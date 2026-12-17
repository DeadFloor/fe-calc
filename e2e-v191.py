#!/usr/bin/env python3
"""v1.9.1 Playwright e2e: minus-sign toggles for potentials on the main calculator and the stability page, 360x740 and 390x844.
Negative entries via toggles are checked against hand calculations, saved entries / reload, old saved runs, and the exported xlsx
(recalculated with LibreOffice). Usage: python3 e2e-v191.py [base_url]"""
import asyncio, json, os, subprocess, sys, shutil
import openpyxl
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8851'
OUT = '/workspace/fe-calc-v191/exports'; os.makedirs(OUT, exist_ok=True)
RC = OUT + '/rc191'
results = []
def check(c, m):
    results.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m)
def close(a, b, tol=1e-6):
    try: return abs(float(a) - float(b)) < tol
    except Exception: return False
SET = """([sel, v]) => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent !== null) || document.querySelector(sel); if (!e) return false; e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); return true; }"""
MAIN_RECS = """() => new Promise(res => { const q = indexedDB.open('fecalc-history'); q.onsuccess = () => { const db = q.result; try { const g = db.transaction('experiments').objectStore('experiments').getAll(); g.onsuccess = () => res(g.result); g.onerror = () => res([]); } catch (e) { res([]); } }; q.onerror = () => res([]); })"""
BTN = """(k) => { const b = [...document.querySelectorAll('[data-esign="' + k + '"]')].find(x => x.offsetParent !== null); if (!b) return null; const r = b.getBoundingClientRect(); return {t: b.textContent, p: b.getAttribute('aria-pressed'), w: r.width, h: r.height}; }"""
NOHSCROLL = "() => document.documentElement.scrollWidth <= window.innerWidth + 1"
# iR table rows: [t, E_app, |I|, Ru_unc, E_corr, E_RHE]
IRROWS = """() => [...document.querySelectorAll('#gc-ir-table tbody tr')].map(tr => [...tr.children].map(td => td.textContent.trim()))"""

async def setv(pg, sel, v):
    if not await pg.evaluate(SET, [sel, v]): print('missing', sel)

async def newmain(b, w, h):
    ctx = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    pg = await ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(BASE + '/', wait_until='networkidle')
    await pg.evaluate("() => { localStorage.clear(); indexedDB.deleteDatabase('fecalc-history'); }")
    await pg.reload(wait_until='networkidle')
    await pg.evaluate("() => { const e = document.querySelector('[data-v=\"expert\"]'); if (e) e.click(); }")
    await pg.wait_for_timeout(300)
    return ctx, pg, errs

async def tab(pg, i):
    await pg.evaluate(f"() => {{ const t = document.querySelector('[data-inj-tab=\"{i}\"]'); if (t) t.click(); }}")
    await pg.wait_for_timeout(80)

async def export_main(pg, name):
    async with pg.expect_download(timeout=30000) as d:
        await pg.evaluate("document.getElementById('gc-xlsx').click()")
    dl = await d.value
    fn = f'{OUT}/{name}.xlsx'; await dl.save_as(fn); return fn

def recalc(files):
    shutil.rmtree(RC, ignore_errors=True); os.makedirs(RC)
    subprocess.run(['soffice', '--headless', '--convert-to', 'xlsx', '--outdir', RC] + files, capture_output=True, timeout=240)

def E_RHE(E, E0=0.197, pH=6.8): return E + E0 + 0.0591 * pH

async def run_main_ca(b, w, h):
    tag = '%dx%d main CA' % (w, h)
    ctx, pg, errs = await newmain(b, w, h)
    bset = await pg.evaluate(BTN, 'set')
    check(bset and bset['w'] >= 44 and bset['h'] >= 44, tag + ': E setpoint sign button >= 44 px %s' % bset)
    check(bset and bset['t'] == '−' and bset['p'] == 'true', tag + ': default E -1.0 shows negative state %s' % bset)
    hgt = await pg.evaluate("() => { const l = document.getElementById('gc-eneg').closest('label'); return Math.round(l.getBoundingClientRect().height); }")
    check(hgt >= 44, tag + ': run-level toggle row >= 44 px (%s)' % hgt)
    im = await pg.evaluate("() => document.getElementById('gc-Eset').getAttribute('inputmode')")
    check(im == 'decimal', tag + ': numeric keypad kept (inputmode=%s)' % im)
    # type magnitude, apply minus with the per-field button
    await setv(pg, '#gc-Eset', '1.05')
    bset = await pg.evaluate(BTN, 'set')
    check(bset['t'] == '+' and bset['p'] == 'false', tag + ': typing 1.05 shows positive state')
    await pg.click('[data-esign="set"]')
    bset = await pg.evaluate(BTN, 'set')
    check(bset['t'] == '−' and bset['p'] == 'true', tag + ': tapping − makes it negative %s' % bset)
    await setv(pg, '#gc-pH', '6.8')
    for i in range(4):
        await tab(pg, i)
        await setv(pg, f'input[data-ik="{i}"][data-f="j"]', '100')
        await setv(pg, f'input[data-ik="{i}"][data-pid="CO"]', '2000')
    rows = await pg.evaluate(IRROWS)
    data = [r for r in rows if len(r) >= 6 and r[1] not in ('', '—')]
    check(len(data) >= 3 and all(close(r[1], -1.05) for r in data[:3]), tag + ': iR table E_app = -1.05 %s' % [r[1] for r in data])
    check(len(data) >= 3 and all(close(r[5], E_RHE(-1.05), 1e-3) for r in data[:3]), tag + ': E_RHE = -1.05 + 0.197 + 0.0591*6.8 = %.5f %s' % (E_RHE(-1.05), [r[5] for r in data]))
    # typed minus stays consistent with the toggle
    await setv(pg, '#gc-Eset', '-0.9')
    bset = await pg.evaluate(BTN, 'set')
    rows = await pg.evaluate(IRROWS); data = [r for r in rows if len(r) >= 6 and r[1] not in ('', '—')]
    check(bset['t'] == '−' and close(data[0][1], -0.9), tag + ': typed "-0.9" -> button negative, E_app -0.9')
    # switching the field toggle off removes the typed minus -> positive
    await pg.click('[data-esign="set"]')
    st = await pg.evaluate("JSON.parse(localStorage.getItem('gcfe.v1'))")
    rows = await pg.evaluate(IRROWS); data = [r for r in rows if len(r) >= 6 and r[1] not in ('', '—')]
    check(st['Eset'] == '0.9' and close(data[0][1], 0.9), tag + ': switching off removes typed minus (Eset=%s, E_app=%s)' % (st['Eset'], data[0][1]))
    # run-level toggle
    await pg.click('#gc-eneg')
    rows = await pg.evaluate(IRROWS); data = [r for r in rows if len(r) >= 6 and r[1] not in ('', '—')]
    bset = await pg.evaluate(BTN, 'set')
    check(close(data[0][1], -0.9) and bset['t'] == '−', tag + ': run-level "all potentials negative" -> E_app -0.9')
    # save entry, reload
    await pg.evaluate("FEHistoryUI._save('Neg CA', 'new')"); await pg.wait_for_timeout(400)
    recs = await pg.evaluate(MAIN_RECS)
    check(len(recs) == 1 and recs[0]['state'].get('Eneg') is True and recs[0]['state'].get('Eset') == '0.9', tag + ': saved entry stores sign flags %s' % [(r['state'].get('Eset'), r['state'].get('Eneg')) for r in recs])
    await pg.reload(wait_until='networkidle'); await pg.wait_for_timeout(300)
    rows = await pg.evaluate(IRROWS); data = [r for r in rows if len(r) >= 6 and r[1] not in ('', '—')]
    check(data and close(data[0][1], -0.9) and await pg.evaluate("document.getElementById('gc-eneg').checked"), tag + ': reload keeps negative potential (autosave to localStorage)')
    check(await pg.evaluate(NOHSCROLL), tag + ': no horizontal scroll')
    fn = await export_main(pg, 'main_ca_%d' % w)
    check(not errs, tag + ': no console errors %s' % errs)
    await ctx.close()
    return fn

async def run_main_cp(b, w, h):
    tag = '%dx%d main CP' % (w, h)
    ctx, pg, errs = await newmain(b, w, h)
    await pg.evaluate("document.querySelector('#gc-tech [data-v=\"CP\"]').click()")
    await pg.evaluate("document.querySelector('#gc-irmode [data-v=\"manual\"]').click()")
    await setv(pg, '#gc-Ru', '2'); await setv(pg, '#gc-fComp', '0'); await setv(pg, '#gc-pH', '6.8')
    await pg.click('#gc-eneg')
    Es = ['1.80', '1.82', '1.84', '1.86']
    for i in range(4):
        await tab(pg, i)
        await setv(pg, f'input[data-ik="{i}"][data-f="E"]', Es[i])
        await setv(pg, f'input[data-ik="{i}"][data-pid="CO"]', '2000')
    await tab(pg, 2)
    bb = await pg.evaluate(BTN, '2')
    check(bb and bb['w'] >= 44 and bb['h'] >= 44 and bb['t'] == '−', tag + ': per-injection sign button >= 44 px and negative %s' % bb)
    # injection #3 override to positive
    vis = await pg.evaluate("() => [...document.querySelectorAll('[data-esign=\"2\"]')].filter(x => x.offsetParent !== null).length")
    check(vis >= 1, tag + ': sign buttons rendered next to injection E (%d visible)' % vis)
    await pg.evaluate("() => [...document.querySelectorAll('[data-esign=\"2\"]')].find(x => x.offsetParent !== null).click()")
    await pg.wait_for_timeout(150)
    rows = await pg.evaluate(IRROWS); data = [r for r in rows if len(r) >= 6 and r[1] not in ('', '—')]
    Ev = [r[1] for r in data]
    # hand: E = -1.80,-1.82,(+)1.84,-1.86 ; I = 10 mA = 0.01 A, Ru_unc = 2 ohm -> E_corr = E + 0.02
    exp = [-1.82, 1.84, -1.86]  # iR table lists the averaging window, injections 2-4
    check(len(data) >= 3 and all(close(float(a), e) for a, e in zip(Ev[:4], exp)), tag + ': E_app %s (expected %s; #3 overridden positive)' % (Ev, exp))
    exc = [r[4] for r in data]; expc = [e + 0.01 * 2 for e in exp]
    check(len(data) >= 3 and all(close(float(a), e, 1e-4) for a, e in zip(exc[:4], expc)), tag + ': manual iR E_corr = E + |I|Ru = %s (expected %s)' % (exc, expc))
    exr = [r[5] for r in data]; expr = [E_RHE(e) for e in expc]
    check(len(data) >= 3 and all(close(float(a), e, 1e-3) for a, e in zip(exr[:4], expr)), tag + ': E_RHE %s (expected %s)' % (exr, ['%.4f' % e for e in expr]))
    # current-step rows (step 6) also carry the toggle
    n6 = await pg.evaluate("() => document.querySelectorAll('#gc-current-step [data-esign]').length")
    check(n6 == 4, tag + ': step 6 current rows have 4 sign buttons (%d)' % n6)
    check(await pg.evaluate(NOHSCROLL), tag + ': no horizontal scroll')
    st = await pg.evaluate("JSON.parse(localStorage.getItem('gcfe.v1'))")
    check(st.get('Eneg') is True and st['inj'][2].get('Eneg') is False, tag + ': state stores run flag and injection override')
    fn = await export_main(pg, 'main_cp_%d' % w)
    check(not errs, tag + ': no console errors %s' % errs)
    await ctx.close()
    return fn

async def run_custom_e0(b, w, h):
    tag = '%dx%d main custom E0' % (w, h)
    ctx, pg, errs = await newmain(b, w, h)
    await pg.select_option('#gc-eref', 'custom')
    await setv(pg, '#gc-E0', '0.1')
    bb = await pg.evaluate(BTN, 'e0')
    check(bb and bb['w'] >= 44 and bb['h'] >= 44 and bb['t'] == '+', tag + ': custom E0 sign button >= 44 px %s' % bb)
    await pg.click('[data-esign="e0"]')
    await setv(pg, '#gc-pH', '6.8')
    for i in range(4):
        await tab(pg, i)
        await setv(pg, f'input[data-ik="{i}"][data-f="j"]', '100')
        await setv(pg, f'input[data-ik="{i}"][data-pid="CO"]', '2000')
    rows = await pg.evaluate(IRROWS); data = [r for r in rows if len(r) >= 6 and r[1] not in ('', '—')]
    exp = E_RHE(-1.0, -0.1)
    check(data and close(float(data[0][5]), exp, 1e-3), tag + ': E_RHE with E0 = -0.1: %s (expected %.4f)' % (data[0][5] if data else None, exp))
    check(await pg.evaluate(NOHSCROLL), tag + ': no horizontal scroll')
    # CP: custom E° field (previously only shown in CA) is visible with its sign button
    await pg.evaluate("document.querySelector('#gc-tech [data-v=\"CP\"]').click()")
    await pg.select_option('#gc-eref-cp', 'custom')
    bb = await pg.evaluate(BTN, 'e0')
    check(bb and bb['w'] >= 44 and await pg.evaluate("() => document.getElementById('gc-E0').offsetParent !== null"), tag + ': CP custom E° input visible with sign button %s' % bb)
    await ctx.close()

async def run_old(b, w, h):
    tag = '%dx%d old runs' % (w, h)
    ctx, pg, errs = await newmain(b, w, h)
    old = json.load(open('/workspace/fe-calc-v180/old_main_state.json'))
    await pg.evaluate("s => localStorage.setItem('gcfe.v1', JSON.stringify(s))", old)
    await pg.reload(wait_until='networkidle'); await pg.wait_for_timeout(300)
    st = await pg.evaluate("JSON.parse(localStorage.getItem('gcfe.v1'))")
    rows = await pg.evaluate(IRROWS); data = [r for r in rows if len(r) >= 6 and r[1] not in ('', '—')]
    check(st.get('Eset') == old.get('Eset') and not st.get('Eneg') and (not data or close(float(data[0][1]), float(old['Eset']))), tag + ': old main run (schema %s, Eset %s) loads unchanged, E_app %s' % (old.get('schema'), old.get('Eset'), data[0][1] if data else 'n/a'))
    # old stability run with positive magnitudes and run toggle on (v1.7 style)
    olds = json.load(open('/workspace/fe-calc-v180/stab_state.json')); olds['Eneg'] = True
    await pg.goto(BASE + '/stability/', wait_until='networkidle')
    await pg.evaluate("s => localStorage.setItem('fecalc.stability.current.v1', JSON.stringify(s))", olds)
    await pg.reload(wait_until='networkidle'); await pg.wait_for_timeout(500)
    out = await pg.inner_text('#ij-e-out')
    check('-1.85' in out, tag + ': old stability run with Eneg on still uses -1.85 (%s)' % out.strip()[:60])
    check(not errs, tag + ': no console errors %s' % errs)
    await ctx.close()

async def run_stab(b, w, h):
    tag = '%dx%d stability' % (w, h)
    ctx = await b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    pg = await ctx.new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.goto(BASE + '/stability/', wait_until='networkidle')
    await pg.evaluate("() => { localStorage.clear(); indexedDB.deleteDatabase('fecalc-stability'); }")
    st = json.load(open('/workspace/fe-calc-v180/stab_state.json'))
    for k in st['inj']: st['inj'][k]['E'] = '1.85'
    st['Eneg'] = False
    await pg.evaluate("s => localStorage.setItem('fecalc.stability.current.v1', JSON.stringify(s))", st)
    await pg.reload(wait_until='networkidle'); await pg.wait_for_timeout(500)
    bb = await pg.evaluate("() => { const b = document.getElementById('ij-eneg'); const r = b.getBoundingClientRect(); return {t: b.textContent, p: b.getAttribute('aria-pressed'), w: r.width, h: r.height}; }")
    check(bb['w'] >= 44 and bb['h'] >= 44 and bb['t'] == '+', tag + ': injection sign button >= 44 px, shows + when positive %s' % bb)
    # typed minus updates the button (gap fixed)
    await setv(pg, 'input[data-inj="E"]', '-1.85')
    bb = await pg.evaluate("() => { const b = document.getElementById('ij-eneg'); return {t: b.textContent, p: b.getAttribute('aria-pressed')}; }")
    out = await pg.inner_text('#ij-e-out')
    check(bb['t'] == '−' and bb['p'] == 'true' and '-1.85' in out, tag + ': typed "-1.85" -> button shows negative, used %s' % out.strip()[:40])
    # toggle off removes typed minus
    await pg.click('#ij-eneg')
    v = await pg.evaluate("() => document.querySelector('input[data-inj=\"E\"]').value")
    out = await pg.inner_text('#ij-e-out')
    check(v == '1.85' and '1.85' in out and '-1.85' not in out, tag + ': switching off removes typed minus (E=%s)' % v)
    # per-injection toggle on
    await pg.click('#ij-eneg')
    out = await pg.inner_text('#ij-e-out')
    check('-1.85' in out, tag + ': per-injection toggle -> used -1.85')
    # custom E0 sign
    await pg.select_option('#st-eref', 'custom')
    await setv(pg, 'input[data-s="E0"]', '0.1')
    bb = await pg.evaluate("() => { const b = document.getElementById('st-e0neg'); const r = b.getBoundingClientRect(); return {t: b.textContent, w: r.width, h: r.height, vis: b.offsetParent !== null}; }")
    check(bb['vis'] and bb['w'] >= 44 and bb['h'] >= 44, tag + ': custom E0 sign button visible and >= 44 px %s' % bb)
    out0 = await pg.inner_text('#ij-e-out')
    await pg.click('#st-e0neg')
    out1 = await pg.inner_text('#ij-e-out')
    # E_RHE shifts by -0.2 when E0 goes from +0.1 to -0.1
    def rhe(s):
        import re
        m = re.search(r'E\s*RHE\s*=\s*(-?[\d.]+)', s.replace('RHE', 'RHE'))
        return float(m.group(1)) if m else None
    r0, r1 = rhe(out0), rhe(out1)
    check(r0 is not None and r1 is not None and close(r1 - r0, -0.2, 1e-3), tag + ': custom E0 -0.1 lowers E_RHE by 0.2 (%.4f -> %.4f)' % (r0 or 0, r1 or 0))
    check(await pg.evaluate(NOHSCROLL), tag + ': no horizontal scroll')
    async with pg.expect_download(timeout=60000) as d:
        await pg.evaluate("document.getElementById('st-export').click()")
    dl = await d.value
    fn = f'{OUT}/stab_{w}.xlsx'; await dl.save_as(fn)
    check(not errs, tag + ': no console errors %s' % errs)
    await ctx.close()
    return fn

def check_main_xlsx(fn, tag, cp):
    recalc([fn])
    base = os.path.basename(fn)
    wf = openpyxl.load_workbook(fn).worksheets[0]; wv = openpyxl.load_workbook(os.path.join(RC, base), data_only=True).worksheets[0]
    rows = list(range(11, 15))
    for i, r in enumerate(rows):
        f = str(wf['C%d' % r].value)
        check(f.startswith('=IF(BO%d=""' % r) and ('BP%d=1' % r) in f, tag + ': C%d is live IF on sign cell BP%d (%s)' % (r, r, f))
    if cp:
        expE = [-1.80, -1.82, 1.84, -1.86]
        signs = [1, 1, 0, 1]
    else:
        expE = [-0.9] * 4; signs = [1] * 4
    gotE = [wv['C%d' % r].value for r in rows]
    check(all(close(a, e) for a, e in zip(gotE, expE)), tag + ': recalculated E used %s (expected %s)' % (gotE, expE))
    gotS = [wv['BP%d' % r].value for r in rows]
    check(gotS == signs, tag + ': sign flags BP %s (expected %s)' % (gotS, signs))
    fb = str(wf['B18'].value)
    check(fb.startswith('=IF(C11=""'), tag + ': E_RHE B18 live from C11 (%s)' % fb)
    if cp:
        check('-D11*$K$6' in fb, tag + ': manual iR term in E_RHE formula')
        expR = [E_RHE(e + 0.02) for e in expE]
    else:
        expR = [E_RHE(e) for e in expE]
    gotR = [wv['B%d' % (18 + i)].value for i in range(4)]
    check(all(close(a, e, 1e-6) for a, e in zip(gotR, expR)), tag + ': recalculated E_RHE %s (expected %s)' % (gotR, ['%.5f' % e for e in expR]))
    avg = wv['B22'].value
    expA = sum(expR[1:4]) / 3
    check(close(avg, expA, 1e-6), tag + ': average E_RHE over injections 2-4 = %s (expected %.5f)' % (avg, expA))
    check(str(wf['K5'].value).startswith('=IFERROR(AVERAGEIFS(BQ'), tag + ': K5 live AVERAGEIFS on the window flags (%s)' % wf['K5'].value)
    if cp:
        expK = sum(e + 0.197 + 0.0591 * 6.8 for e in expE[1:4]) / 3  # v1.9.2: K5 follows the 2-4 window
    else:
        expK = E_RHE(-0.9)
    check(close(wv['K5'].value, expK, 1e-6), tag + ': K5 = %s (expected %.5f)' % (wv['K5'].value, expK))

def check_stab_xlsx(fn, tag):
    recalc([fn])
    base = os.path.basename(fn)
    wf = openpyxl.load_workbook(fn); wv = openpyxl.load_workbook(os.path.join(RC, base), data_only=True)
    m = wf['Meta_notes']; mv = wv['Meta_notes']
    labels = {m['A%d' % r].value: r for r in range(1, m.max_row + 1)}
    r0 = labels.get('E°ref entered (custom, V vs SHE)')
    check(r0 is not None, tag + ': Meta has custom E° entered / sign rows')
    if r0:
        e0row = labels.get('E°ref (vs SHE)')
        f = str(m['B%d' % e0row].value)
        check(f.startswith('=IF(') and close(mv['B%d' % e0row].value, -0.1), tag + ': custom E° used live formula %s -> %s' % (f, mv['B%d' % e0row].value))
    g = wv['GC_injections']; gf = wf['GC_injections']
    hdr = {g.cell(1, c).value: c for c in range(1, g.max_column + 1)}
    ce = hdr.get('E (V vs ref)'); cn = hdr.get('Minus sign applied (1/0)')
    check(str(gf.cell(2, ce).value).startswith('=IF('), tag + ': GC_injections E is live IF (%s)' % gf.cell(2, ce).value)
    neg = [k for k in range(2, g.max_row + 1) if g.cell(k, cn).value == 1]
    check(len(neg) == 1 and close(g.cell(neg[0], ce).value, -1.85), tag + ": exactly one injection negative via its toggle: rows %s" % neg)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        files = []
        for w, h in [(360, 740), (390, 844)]:
            files.append((await run_main_ca(b, w, h), 'main CA %d' % w, False))
            files.append((await run_main_cp(b, w, h), 'main CP %d' % w, True))
            await run_custom_e0(b, w, h)
            files.append((await run_stab(b, w, h), 'stability %d' % w, None))
            await run_old(b, w, h)
        await b.close()
    for fn, tag, cp in files:
        if cp is None: check_stab_xlsx(fn, tag + ' xlsx')
        else: check_main_xlsx(fn, tag + ' xlsx', cp)
    print('e2e-v191: %d/%d checks passed' % (sum(results), len(results)))
    sys.exit(0 if all(results) else 1)
asyncio.run(main())
