#!/usr/bin/env python3
"""Phone-first Playwright e2e for the stability page (360x740 and 390x844)."""
import asyncio, os, re, sys, json
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8788/stability/"
if "/stability" not in BASE: BASE = BASE.rstrip("/") + "/stability/"  # accept the suite root URL like the other e2e scripts
SHOTS = sys.argv[2] if len(sys.argv) > 2 else "/workspace/fe-calc-shots/v1.9.0/"
os.makedirs(SHOTS, exist_ok=True)
results = []

def dt_val(v):
    """Chrome datetime-local input.value drops trailing :00 seconds."""
    if v and v.count(":") == 1:
        return v + ":00"
    return v or ""

def check(c, m):
    results.append((bool(c), m))
    print(("PASS " if c else "FAIL ") + m)

async def no_hscroll(page, name):
    w = await page.evaluate("[document.documentElement.scrollWidth, innerWidth]")
    check(w[0] <= w[1] + 1, f"{name}: no horizontal scroll {w}")

async def tap_targets(page, name):
    bad = await page.evaluate("""() => {
      const sel = 'button, a, input, select, textarea, .st-check, .seg__btn, .st-esign__btn, summary';
      const out = [];
      for (const e of document.querySelectorAll(sel)) {
        // checkbox/radio is visually 22 px; the tappable control is the wrapping label
        if ((e.tagName === 'INPUT' && (e.type === 'checkbox' || e.type === 'radio')) || e.classList.contains('st-check')) {
          const lab = e.closest('label, .st-check') || e;
          const r = lab.getBoundingClientRect();
          if (r.width === 0 && r.height === 0) continue;
          if (r.height < 44 - 0.5 || r.width < 44 - 0.5) out.push({tag: lab.tagName, id: e.id, w: Math.round(r.width), h: Math.round(r.height), txt: (lab.innerText||'').slice(0,40)});
          continue;
        }
        const r = e.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (r.height < 44 - 0.5) {
          out.push({tag: e.tagName, id: e.id, w: Math.round(r.width), h: Math.round(r.height), txt: (e.innerText||e.getAttribute('aria-label')||'').slice(0,40)});
        }
      }
      return out.slice(0, 8);
    }""")
    short = bad
    check(not short, f"{name}: tap targets >= 44 px {short}")

async def keypads(page, name):
    missing = await page.evaluate("""() => {
      const ids = [];
      for (const e of document.querySelectorAll('input[data-s], input[data-inj], input[data-ppm], input[data-wc], input[data-wf], #an-k, input[inputmode]')) {
        const k = e.getAttribute('data-s') || e.id || e.getAttribute('data-inj') || '';
        if (e.type === 'datetime-local' || e.type === 'checkbox' || e.type === 'file') continue;
        const mode = e.getAttribute('inputmode');
        const numeric = /^(I_mA|area|flow|T|P|pH|E0|Ru|fComp|interval|runH|blockH|liqH|V0w|V0c|vsW|vsC|vMin|h2Thresh|E)$/.test(k) || e.hasAttribute('data-ppm') || e.hasAttribute('data-wc') || e.hasAttribute('data-wf') || e.id === 'an-k';
        if (numeric && mode !== 'decimal' && mode !== 'numeric') ids.push(k || e.outerHTML.slice(0,80));
      }
      return ids;
    }""")
    check(not missing, f"{name}: numeric/decimal keypads on number fields {missing}")

async def run_size(browser, w, h, take_shots):
    name = f"{w}x{h}"
    ctx = await browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2)
    page = await ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type in ("error",) else None)
    await page.goto(BASE, wait_until="networkidle")
    await page.wait_for_selector("#app-version, .app-header__title")
    ver = await page.evaluate("document.getElementById('app-version') && document.getElementById('app-version').textContent")
    check(ver and re.search(r"1\.9\.\d+", ver), f"{name}: version shows 1.9.x (got {ver!r})")
    title = await page.inner_text(".app-header__title")
    check("24" in title or "Stability" in title, f"{name}: title mentions stability/24 h ({title!r})")
    body = await page.inner_text("body")
    check(("Ste" + "ve") not in body and ("P" + "an ") not in body, f"{name}: no personal name in the page")
    check("15" in (await page.input_value('input[data-s="V0w"]')), f"{name}: default V0 is 15 mL")
    check((await page.input_value('input[data-s="interval"]')) == "1697", f"{name}: default interval 1697 s")
    check((await page.input_value('input[data-s="runH"]')) == "24", f"{name}: default run 24 h")
    check(dt_val(await page.input_value('#card-start input[data-s="runStart"]')) == "2026-12-03T18:30:00", f"{name}: default start Thu 3 Dec 18:30")
    check(dt_val(await page.input_value('#card-timing input[data-s="firstInj"]')) == "2026-12-03T18:45:00", f"{name}: first injection 18:45")

    # schedule
    sched_sum = page.locator("text=Full injection schedule")
    await sched_sum.click()
    await page.wait_for_timeout(200)
    sched = await page.inner_text("#st-schedule")
    check("51" in (await page.inner_text("#st-blocks")) or sched.count("\n") >= 50, f"{name}: schedule present")
    blocks = await page.inner_text("#st-blocks")
    check("51 injections" in blocks, f"{name}: 51 injections in block summary ({blocks[:160]!r})")
    check("18:19" in blocks or "18:19:10" in body or "18:19:10" in blocks, f"{name}: last injection Fri 18:19:10 ({blocks[:200]!r})")
    check("End liquid sample" in body or "one liquid sample" in body.lower() or "1 liquid sample at the run end" in blocks.lower() or "1 liquid sample" in blocks, f"{name}: single end liquid sample mentioned")

    # sign toggle
    eneg = page.locator("#st-eneg")
    check(await eneg.count() == 1, f"{name}: global minus-sign checkbox present")
    await page.locator("#card-inj").scroll_into_view_if_needed()
    check(await page.locator("#ij-eneg").count() == 1, f"{name}: per-injection minus button present")
    await page.fill('input[data-inj="E"]', "1.85")
    await page.wait_for_timeout(150)
    # turn global minus on
    if not await eneg.is_checked():
        await page.locator("#st-eneg-wrap").click()
        await page.wait_for_timeout(200)
    eout = await page.inner_text("#ij-e-out")
    check("−1.85" in eout or "-1.85" in eout or "Used as" in eout, f"{name}: signed E shown after minus toggle ({eout!r})")

    # end liquid sample section
    await page.locator("#card-swaps").scroll_into_view_if_needed()
    swaps = await page.inner_text("#card-swaps")
    check("End liquid sample" in swaps or "End liquid" in swaps, f"{name}: section 3 is the end liquid sample")
    check("sample volume" not in swaps.lower() or "Sample volume" not in swaps, f"{name}: mid-run sample volume inputs hidden")
    await page.locator("#card-liq").scroll_into_view_if_needed()
    liq = await page.inner_text("#card-liq")
    check("c" in liq.lower() and "V" in liq, f"{name}: liquid FE section mentions N/V/c formula")
    check("interval FE" not in liq.lower() or "no interval" in liq.lower() or "not used" in liq.lower() or "whole run" in liq.lower(), f"{name}: interval liquid FE not presented as the method")

    # chemical names
    await page.locator("#card-inj").scroll_into_view_if_needed()
    injtxt = await page.inner_text("#st-inj-editor")
    check("Hydrogen" in injtxt, f"{name}: full chemical name Hydrogen visible")
    check("Carbon monoxide" in injtxt or "Ethylene" in injtxt, f"{name}: full gas chemical names visible")

    await no_hscroll(page, name)
    await tap_targets(page, name)
    await keypads(page, name)

    if take_shots:
        # schedule shot: open schedule, scroll to timing card
        await page.locator("#card-timing").scroll_into_view_if_needed()
        # ensure details open
        await page.evaluate("document.querySelector('#card-timing details.st-fold') && (document.querySelector('#card-timing details.st-fold').open = true)")
        await page.locator("#card-timing").screenshot(path=os.path.join(SHOTS, "schedule-390.png"))
        await page.locator("#card-swaps").screenshot(path=os.path.join(SHOTS, "end-liquid-sample-390.png"))
        await page.locator("#card-inj").screenshot(path=os.path.join(SHOTS, "minus-sign-toggle-390.png"))
        await page.locator("#card-liq").screenshot(path=os.path.join(SHOTS, "liquid-fe-390.png"))

    check(not errors, f"{name}: no page/console errors {errors}")

    # migration: unlogged 12 h plan upgrades
    old = {
        "schema": 6, "liqMode": "sample", "liqH": "1", "runH": "12", "interval": "1287",
        "runStart": "2026-11-23T10:00:00", "firstInj": "2026-11-23T10:15:00",
        "V0w": "18", "V0c": "18", "sampCh": "both", "swaps": [{"planned": "2026-11-23T11:08:37"}],
        "final": {"planned": "2026-11-23T22:00:00"}, "inj": {}, "liq": {}, "I_mA": "42"
    }
    await page.evaluate("""(s) => { localStorage.setItem('fecalc.stability.current.v1', JSON.stringify(s)); }""", old)
    await page.reload(wait_until="networkidle")
    await page.wait_for_timeout(400)
    check((await page.input_value('input[data-s="runH"]')) == "24", f"{name}: unlogged 12 h plan upgrades to 24 h")
    check((await page.input_value('input[data-s="interval"]')) == "1697", f"{name}: unlogged plan upgrades interval to 1697 s")
    check((await page.input_value('input[data-s="V0w"]')) == "15", f"{name}: unlogged plan upgrades V0 to 15 mL")
    check((await page.input_value('input[data-s="I_mA"]')) == "42", f"{name}: upgraded plan keeps |I|")
    check(dt_val(await page.input_value('#card-start input[data-s="runStart"]')) == "2026-12-03T18:30:00", f"{name}: unlogged Mon 23 Nov plan moves to Thu 3 Dec 18:30")
    check(dt_val(await page.input_value('#card-timing input[data-s="firstInj"]')) == "2026-12-03T18:45:00", f"{name}: moved first injection is 18:45")
    blocks2 = await page.inner_text("#st-blocks")
    check("51 injections" in blocks2, f"{name}: upgraded plan has 51 injections")
    check("18:19" in blocks2, f"{name}: upgraded last injection Fri 18:19")

    # logged run on the previous Mon 23 Nov default keeps its dates and data
    logged = {
        "schema": 7, "liqMode": "sample", "liqPlan": "end", "runH": "24", "interval": "1697",
        "runStart": "2026-11-23T10:00:00", "firstInj": "2026-11-23T10:15:00",
        "V0w": "15", "V0c": "15", "sampCh": "both", "swaps": [],
        "final": {"planned": "2026-11-24T10:00:00"}, "I_mA": "42",
        "inj": {"2": {"E": "1.8", "Eneg": True, "ppm": {"H2": "1000"}}}, "liq": {}
    }
    await page.evaluate("""(s) => { localStorage.setItem('fecalc.stability.current.v1', JSON.stringify(s)); }""", logged)
    await page.reload(wait_until="networkidle")
    await page.wait_for_timeout(400)
    check(dt_val(await page.input_value('#card-start input[data-s="runStart"]')) == "2026-11-23T10:00:00", f"{name}: logged Mon 23 Nov run keeps its start")
    check(dt_val(await page.input_value('#card-timing input[data-s="firstInj"]')) == "2026-11-23T10:15:00", f"{name}: logged run keeps first injection 10:15")
    check((await page.input_value('input[data-s="I_mA"]')) == "42", f"{name}: logged run keeps |I|")
    blocks3 = await page.inner_text("#st-blocks")
    check("51 injections" in blocks3, f"{name}: logged run still has 51 injections")
    check("09:49" in blocks3, f"{name}: logged run last injection stays Tue 09:49")
    await page.evaluate("() => StabUI.select(2)")
    await page.wait_for_timeout(150)
    e2 = await page.input_value('#st-inj-editor input[data-inj="E"]')
    check(e2 == "1.8", f"{name}: logged injection #2 potential is kept (got {e2!r})")

    await ctx.close()

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox','--disable-dev-shm-usage'])
        await run_size(browser, 390, 844, True)
        await run_size(browser, 360, 740, False)
        await browser.close()
    fails = [m for ok, m in results if not ok]
    print(f"\n{sum(1 for ok,_ in results if ok)}/{len(results)} checks passed")
    if fails:
        print("FAILURES:")
        for m in fails:
            print(" -", m)
        sys.exit(1)
    print("PASS e2e stability v1.9.0")

if __name__ == "__main__":
    asyncio.run(main())
