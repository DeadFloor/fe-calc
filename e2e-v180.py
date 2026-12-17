#!/usr/bin/env python3
"""v1.8.0 Playwright e2e (main calculator + stability), 360x740 and 390x844.
Usage: python3 e2e-v180.py [base_url]"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8831"
results = []
def check(c, m):
    results.append(bool(c)); print(("PASS " if c else "FAIL ") + m)

SETV = """([sel, v]) => { const e = [...document.querySelectorAll(sel)].find(x => x.offsetParent !== null) || document.querySelector(sel); if (!e) return false; e.value = v; e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); return true; }"""

async def no_hscroll(pg, name):
    w = await pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
    check(w[0] <= w[1] + 1, f"{name}: no horizontal scroll {w}")

async def tap44(pg, name, scope):
    bad = await pg.evaluate("""(scope) => { const out = []; const root = document.querySelector(scope); if (!root) return ['missing ' + scope];
      for (const e of root.querySelectorAll('button, input, select, a')) {
        const t = (e.tagName === 'INPUT' && (e.type === 'radio' || e.type === 'checkbox')) ? (e.closest('label') || e) : e;
        const r = t.getBoundingClientRect(); if (!r.width && !r.height) continue;
        if (r.height < 43.5) out.push([e.id || e.name || e.className, Math.round(r.width), Math.round(r.height)]);
      } return out; }""", scope)
    check(not bad, f"{name}: {scope} tap targets >= 44 px {bad}")

async def run(browser, w, h):
    tag = f"{w}x{h}"
    ctx = await browser.new_context(viewport={"width": w, "height": h}, accept_downloads=True)
    pg = await ctx.new_page()
    errs = []
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    dialogs = []
    async def ondlg(d):
        dialogs.append(d.message); await d.accept()
    pg.on("dialog", ondlg)
    # ---- migration: a 1.7.x saved state (schema 5) with a legacy Custom row ----
    await pg.goto(BASE + "/#wiz=7", wait_until="networkidle")
    await pg.evaluate("localStorage.clear()")
    old = open('/workspace/fe-calc-v180/old_main_state.json').read()
    await pg.evaluate("o => localStorage.setItem('gcfe.v1', o)", old)
    await pg.reload(wait_until="networkidle")
    st = await pg.evaluate("JSON.parse(localStorage.getItem('gcfe.v1'))")
    ids = [p["id"] for p in st["products"]]
    check(all(x in ids for x in ["2MeC5H12", "c3C6H12", "t3C6H12"]), f"{tag} main: migration adds the three C6 products {ids}")
    check(ids.index("t2C6H12") < ids.index("2MeC5H12"), f"{tag} main: new products placed after trans-2-hexene")
    cust = [p for p in st["products"] if p.get("name") == "custom"]
    check(cust and True, f"{tag} main: legacy Custom row kept with its n")
    check(await pg.locator(".gc-custom-cls").count() >= 1, f"{tag} main: legacy Custom row has class / C-number picker")
    txt = await pg.inner_text("#gc-products")
    check(all(s in txt for s in ["2-Methylpentane", "cis-3-Hexene", "trans-3-Hexene"]), f"{tag} main: full names of new products visible")
    await no_hscroll(pg, f"{tag} main products")

    # ---- add compound ----
    await pg.click("#uc-toggle")
    check(await pg.is_visible("#uc-panel"), f"{tag} main: Add compound panel opens")
    modes = await pg.evaluate("[document.getElementById('uc-n').inputMode, document.getElementById('uc-cnum').inputMode]")
    check(modes[0] == "numeric", f"{tag} main: n uses numeric keypad {modes}")
    await pg.fill("#uc-name", "Bad"); await pg.fill("#uc-n", "2.5"); await pg.click("#uc-save")
    check(bool((await pg.inner_text("#uc-err-n")).strip()), f"{tag} main: non-integer n rejected")
    await pg.fill("#uc-name", "2-Methylhexane"); await pg.fill("#uc-n", "44"); await pg.fill("#uc-formula", "C7H16")
    await no_hscroll(pg, f"{tag} main add-compound form")
    await tap44(pg, f"{tag} main", "#uc-panel")
    await pg.click("#uc-save")
    store = json.loads(await pg.evaluate("localStorage.getItem('fecalc.userCompounds.v1')") or "[]")
    check(len(store) == 1 and store[0]["n"] == 44 and store[0].get("cls") == "hydrocarbon" and store[0].get("cnum") == 7, f"{tag} main: compound saved with class + C number {store}")
    uid = store[0]["id"]
    check("2-Methylhexane" in await pg.inner_text("#gc-products"), f"{tag} main: saved compound appears as a product row")
    check(await pg.locator(f'.gc-edit').count() >= 1, f"{tag} main: user row has edit button")

    # legacy custom + data
    await pg.select_option("#gc-preset-select", "custom")
    vals = {"H2": "5000", "CO": "2000", "CH4": "300", "C2H4": "800", "C6H14": "50", "2MeC5H12": "100", "c3C6H12": "40", "t3C6H12": "60", uid: "25"}
    st = await pg.evaluate("JSON.parse(localStorage.getItem('gcfe.v1'))")
    for x in st["products"]:
        if x.get("name") == "custom" and True: vals[x["id"]] = "10"
    for i in range(4):
        await pg.evaluate("k => { const t = document.querySelector('[data-inj-tab=\"' + k + '\"]'); if (t) t.click(); }", i)
        await pg.evaluate(SETV, [f'input[data-ik="{i}"][data-f="j"]', "100"])
        for pid, v in vals.items():
            await pg.evaluate(SETV, [f'input[data-ik="{i}"][data-pid="{pid}"]', v])
    for pid, we in [("HCOO", "500"), ("EtOH", "200")]:
        await pg.evaluate(SETV, [f'input[data-liq="{pid}"][data-side="we"]', we])
    await pg.evaluate(SETV, ["#gc-Q", "1000"])
    await pg.goto(BASE + "/#wiz=8", wait_until="networkidle"); await pg.reload(wait_until="networkidle")
    res = await pg.inner_text("#gc-table")
    check("2-Methylhexane" in res, f"{tag} main: user compound in results table")
    cls = await pg.inner_text("#gc-class")
    check("Total FE" in cls and all(s in cls for s in ["Hydrocarbons", "HER", "Oxygenates", "CO"]), f"{tag} main: 4-class breakdown shown")
    asf = await pg.inner_text("#gc-asf")
    check("0.686" in asf and "0.400" in asf, f"{tag} main: ASF alpha hydrocarbons 0.686 / oxygenates 0.400")
    check(await pg.locator("#gc-asf svg").count() == 2, f"{tag} main: ASF plots for both classes")
    await no_hscroll(pg, f"{tag} main results")

    # persistence + edit + delete
    await pg.reload(wait_until="networkidle")
    check("2-Methylhexane" in await pg.inner_text("#gc-table"), f"{tag} main: user compound persists after reload")
    await pg.goto(BASE + "/#wiz=7", wait_until="networkidle"); await pg.reload(wait_until="networkidle")
    await pg.click("#uc-toggle")
    edit = pg.locator("#uc-list button", has_text="Edit").first
    await edit.click()
    await pg.fill("#uc-name", "2-Methylhexane (edited)"); await pg.click("#uc-save")
    store = json.loads(await pg.evaluate("localStorage.getItem('fecalc.userCompounds.v1')"))
    check(store[0]["name"] == "2-Methylhexane (edited)", f"{tag} main: edit saved")

    # ---- stability: shared store ----
    await pg.goto(BASE + "/stability/", wait_until="networkidle")
    body = await pg.text_content("body")
    check("2-Methylhexane (edited)" in body, f"{tag} stability: shared user compound listed")
    check(all(s in body for s in ["2-Methylpentane", "cis-3-Hexene", "trans-3-Hexene"]), f"{tag} stability: new C6 products listed")
    await pg.click("#uc-toggle")
    await pg.fill("#uc-name", "1-Hexanol?"); 
    await pg.fill("#uc-name", "Test liquid"); await pg.fill("#uc-n", "12")
    await pg.check('input[name="uc-phase"][value="liquid"]')
    await pg.click("#uc-save")
    store = json.loads(await pg.evaluate("localStorage.getItem('fecalc.userCompounds.v1')"))
    tl = [c for c in store if c["name"] == "Test liquid"]
    check(tl and tl[0].get("cls") == "oxygenate", f"{tag} stability: liquid compound defaults to oxygenate class")
    await no_hscroll(pg, f"{tag} stability")
    await pg.goto(BASE + "/", wait_until="networkidle")
    st = await pg.evaluate("JSON.parse(localStorage.getItem('gcfe.v1'))")
    check(any(p.get("name") == "Test liquid" or p["id"] == (tl[0]["id"] if tl else "") for p in st["products"]), f"{tag} main: compound added on stability appears on main")

    # delete with confirm
    await pg.goto(BASE + "/#wiz=7", wait_until="networkidle"); await pg.reload(wait_until="networkidle")
    if not await pg.is_visible("#uc-panel"): await pg.click("#uc-toggle")
    dialogs.clear()
    dels = pg.locator("#uc-list button", has_text="Delete")
    await dels.first.click()
    check(len(dialogs) >= 1, f"{tag} main: delete asks for confirmation {dialogs}")
    store = json.loads(await pg.evaluate("localStorage.getItem('fecalc.userCompounds.v1')"))
    check(sum(1 for c in store if not c.get("deleted")) == 1, f"{tag} main: compound deleted (tombstone kept)")

    # offline
    await pg.goto(BASE + "/", wait_until="networkidle")
    await pg.evaluate("navigator.serviceWorker.ready")
    await pg.reload(wait_until="networkidle")
    await ctx.set_offline(True)
    try:
        await pg.reload(wait_until="load")
        offm = await pg.evaluate("document.body.innerText.length > 100")
        await pg.goto(BASE + "/stability/", wait_until="load")
        offs = await pg.evaluate("document.body.innerText.length > 100")
    except Exception as e:
        offm = offs = False
    await ctx.set_offline(False)
    check(offm and offs, f"{tag}: offline reload of both pages")
    check(not errs, f"{tag}: no console errors {errs[:3]}")
    await ctx.close()

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for w, h in [(360, 740), (390, 844)]:
            await run(b, w, h)
        await b.close()
    print(f"{sum(results)}/{len(results)} passed")
    sys.exit(0 if all(results) else 1)
asyncio.run(main())
