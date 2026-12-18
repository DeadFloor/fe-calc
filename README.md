# eCO2RR Faradaic Efficiency Calculator Suite

Self-contained, **offline** single-page web app for electrochemical CO₂ reduction (eCO2RR) metrics.

**Absolute path:** `/workspace/fe-calculator-suite/`

| File | Role |
|------|------|
| `index.html` | App shell + four calculator sections |
| `design-tokens.css` | Avant Garde visual tokens + local IBM Plex `@font-face` |
| `fonts/` | IBM Plex Sans (variable) + IBM Plex Mono (offline TTFs) |
| `styles.css` | Component styles (consumes design tokens) |
| `app.js` | Live calculations, units, validation, tabs (also copied as `script.js`) |
| `README.md` | This document |
| `DESIGN.md` | Designer notes (token rationale, hooks) |

Open `index.html` in any modern browser. No build step, no CDN, no network required.

```bash
xdg-open /workspace/fe-calculator-suite/index.html
# or: python3 -m http.server -d /workspace/fe-calculator-suite 8080
```

---

## v1.8.0 — new C6 products, saved compounds, class breakdown, ASF α

- **New online-GC products** (main calculator and stability page): 2-Methylpentane (C6H14, n = 38), cis-3-Hexene (C6H12, n = 36), trans-3-Hexene (C6H12, n = 36), placed after trans-2-Hexene. Saved runs from earlier versions get them on load (nothing else changes).
- **Add compound**: save any number of compounds (name, n = positive integer, online GC gas or liquid, class, C number, optional formula). Stored in `localStorage` key `fecalc.userCompounds.v1`, shared by both pages; edit / delete (with confirmation). Deleted compounds stay as hidden records so saved runs still resolve name and n. The legacy **Custom** row still works and has class and C-number pickers.
- **FE by product class**: Hydrocarbons (CₓHᵧ), HER (H₂), Oxygenates (products containing O, formate included), CO, plus Total FE. Excel: sheet `Class_breakdown` with a visible Class and C-number column; class FE = `SUMIF` over the Class column.
- **Chain-growth probability α (Anderson–Schulz–Flory, carbon basis)**, separately for hydrocarbons and oxygenates. Products are grouped by carbon number (isomers summed): N_n = Σ FE_i/n_i; W_n = n·N_n / Σ k·N_k. Least-squares fit of ln(W_n/n) = n·ln α + ln((1−α)²/α) over carbon numbers with N_n > 0; α = exp(slope). Shows slope, intercept, R² and points; fewer than 2 carbon numbers → "Not enough carbon numbers (need ≥2)". A product without a C number (e.g. a Custom row left blank) is left out of the fit.
  - Main calculator: one fit per class (gas = mean FE over injections with data; liquids = Q-based FE).
  - Stability page: hydrocarbon α **per GC injection**; oxygenate α **once for the whole run** from the end liquid sample.
  - Excel: `ASF_hydrocarbons` and `ASF_oxygenates` sheets, live `SUMIFS` / `SLOPE` / `INTERCEPT` / `EXP` / `RSQ`; blank ln cells for N_n = 0 so the fit ignores them. Plot column A (n) vs column E (ln(W_n/n)).
- **Tests:** `node test-v180.js`; `python3 e2e-v180.py [base_url]` (360×740 and 390×844).

## v1.9.4 — Excel labels: version tags

- **Class_breakdown!A1** now shows the app version from version.js: "FE by product class (v1.9.4)". It was a fixed "(v1.8.0)", the version in which the sheet was introduced.
- **Stale feature version tags removed** from exported labels: Run BN9 "Potential sign", the Run "Averaging window" and "Additional products: …" titles, Meta_notes "minus_sign_all_potentials", the Class_breakdown "C1-C6 breakdown: …" title, and the stability Meta note "User compound: …". Cell positions and formulas are unchanged.
- **Fix:** the plain (SheetJS fallback) Excel export failed in v1.9.3 because the class sheet extras were passed an object without the class list; it now exports again. The earlier plain-export test did not actually disable ExcelJS (the page reload loaded it again); the test now disables it reliably.
- **Tests:** node test-v194.js; python3 e2e-v194.py [base_url] (360×740 and 390×844; styled, plain and stability exports; LibreOffice recalculation; offline reload).

## v1.9.3 — Excel export: class breakdown with partial current density and C1–C6 tables

- **Sheet `Class_breakdown` (main calculator export) extended, no new sheet.** Existing product rows (A–H) get column **I "j (mA cm^-2)"**: per-product partial current density `=IF(OR(F="",'Run'!$F$7=""),"",F/100*'Run'!$F$7)` (positive magnitude, existing convention).
- **Class summary** (four main classes: Hydrocarbons, HER (H₂), Oxygenates, CO, plus Total) gets column **C "j (mA cm^-2)"** = `SUMIF` of column I over the Class column. HER = H₂, CO = CO, formate counts as an oxygenate (existing class rules).
- **C1–C6 breakdown** below the summary, two tables with the same layout: header `Class | C1 … | C6 | Total` (units in the header), rows Hydrocarbons and Oxygenates. FE table cells `=SUMIFS(FE range, Class range, "Hydrocarbons"/"Oxygenates", C-number range, n)`; j table same with the j range. Total = `SUM` of C1–C6. Isomers are summed; user compounds are placed by their C number; compounds without a C number (and C numbers outside 1–6, e.g. C7) stay in the class total but not in the C1–C6 total, so a row total equals the class total only when every product of that class is C1–C6. Live formulas, no merged cells in the data blocks. Works in the styled (ExcelJS) and plain (SheetJS) exports.
- **Averaging window:** the cached per-product gas FE on `Class_breakdown` (shown until the file recalculates) now uses the averaging window (2–4 by default), matching the run-sheet average cells the formulas reference. Run-sheet **F7 "J (mA/cm2)"** is now the mean |j| over the averaged injections, so partial j values that use F7 follow the window.
- Stability export has its own `Class_breakdown` code and is unchanged.
- **Tests:** `node test-v193.js`; `python3 e2e-v193.py [base_url]` (360×740 and 390×844, styled and plain exports, LibreOffice recalculation, offline reload).

## v1.9.2 — K5 follows the averaging window; personal names removed

- **Excel K5 "V RHE uncompensated" (main calculator):** now averages only the injections in the averaging window (2–4 by default, adjustable, manual "In average" ticks respected), like the other averages. Live formula `=IFERROR(AVERAGEIFS(BQ11:BQ14,$AE$18:$AE$21,1),"")` (rows shift with more injections); blank if nothing is averaged. O5 (`=K5-M7`) follows. The on-screen iR table mean already used the window, so no on-screen change.
- **Personal names removed** from the page title, footer, README, code comments and tests; neutral wording only.
- **Tests:** `python3 e2e-v192.py [base_url]`; `e2e-v181.py` and `e2e-stability.py` version checks accept 1.9.x; `e2e-stability.py` accepts the suite root URL and opens `/stability/`.

## v1.9.1 — minus-sign option for potentials (both pages)

Phone numeric keypads (`inputmode="decimal"`, especially iOS) have no minus key, so every potential input now has a sign toggle.

- **Sign rule (both pages):** negative = per-field toggle if set, else the run-level "all potentials negative" toggle, OR a minus typed in the field. E_used = −|E_entered| when negative, otherwise E_entered as typed. Switching a field toggle OFF also removes a typed minus, so the value becomes positive. Changing the run-level toggle clears per-field overrides.
- **Buttons:** 48×48 px, show **+** (positive) or **−** (negative, dark background), with `aria-pressed`.
- **Main calculator:** sign button beside the CA applied potential E, beside each CP injection E (injection card and step 6 rows), and beside the custom E°_ref. Run-level checkbox "Apply a minus sign to all potentials" in step 1 (CA and CP). The sign flows into E_applied, iR-corrected E_corr, E_RHE, the iR table (window 2–4), results, saved entries, auto-save and the history list. The custom E°_ref field was only shown in CA before; it is now shown in CP too.
- **Stability page:** existing per-injection and run-level toggles now show +/− and follow a typed minus; switching off removes a typed minus. New sign button beside the custom E°_ref.
- **Excel (main):** new block BN–BQ on the run sheet: Inj #, "E entered (V)", "Minus sign applied (1/0)", "E uncomp. vs RHE (V)". Column C (E) = `IF(BOn="","",IF(BPn=1,-ABS(BOn),BOn))`; E_RHE in column B of the FE table and K5 are now live formulas from C. Stability: custom E° has entered / sign rows in Meta_notes and a live IF; the "Minus sign applied" column also counts a typed minus.
- **Old runs:** no sign flags stored → treated as off; stored values are not rewritten, so typed negatives stay negative.
- **Tests:** `node test-v191.js`; `python3 e2e-v191.py [base_url]` (360×740 and 390×844, exports recalculated with LibreOffice).

## v1.9.0 — averaging window 2–4 (main calculator) and auto-save

- **Averaging window (main calculator only):** default average = injections 2–4. "Average injections from [2] to [4]" inputs above the results table, plus an "In average" tick per injection (default: only 2–4 ticked). The mean ± SD column, average chart, partial current densities, mean potential, class breakdown, ASF α, history snapshot and Excel averages use this window. With fewer injections, the window uses what is available from #2 onward and says so. Runs saved by earlier versions get the default 2–4 (they had no window or ticks).
- **Excel:** window bounds are visible cells BH3 (from) and BJ3 (to) on the run sheet; columns AC–AE of the FE table hold Inj #, manual include (1/0) and a live "In average" flag. Averages are `AVERAGEIFS(...; AE = 1)` wrapped in `IFERROR(..., "")`, so an empty average (e.g. no potentials) is blank instead of `#DIV/0!`.
- **Auto-save (both pages):** after the current run has been saved as a new entry (or a saved entry was opened), that entry is overwritten every 60 s if the inputs changed, and once more when the page is hidden. The "Auto-save every minute" toggle (default ON) sits under the save controls with a status such as "Auto-saved 14:05 SGT". Before the first save the toggle is disabled: "Save as a new entry to turn on auto-save". Opt-out is remembered per entry. Auto-save never creates entries and never writes to a different entry. The link to the entry survives a reload. Existing history records are not modified by the upgrade.
- **Tests:** `node test-v190.js`; `python3 e2e-v181.py [base_url]`; `python3 e2e-v190.py [base_url]`.

## Features

1. **Faradaic Efficiency (FE)**
   - Product as molar amount (nmol / µmol / mmol / mol) **or** ideal-gas volume (mL/L + T + P)
   - Charge Q in C, mC, mA·h, or A·h
   - n-electron presets: CO (2), HCOOH (2), CH₄ (8), C₂H₄ (12), EtOH (12), H₂ (2), or custom
   - Outputs: FE %, moles, theoretical charge Q_th, electrons from charge (Q/F)
   - Warns when FE > 100%; OK banner when within range
   - Live recalc on input

2. **Partial current density**
   - From FE% + total j, **or** FE% + total I + geometric area
   - j_i = (FE/100) · j_total (mA·cm⁻²)
   - Optional partial current I_i when area is known

3. **Production rate**
   - ṅ = (I · FE/100) / (n · F) in mol·s⁻¹
   - Also µmol·h⁻¹ and areal µmol·cm⁻²·h⁻¹ (if area given)
   - Optional mass rate if molar mass set
   - Same n presets as FE

4. **Charge / time / current converter**
   - Q = I · t; solve for Q, I, or t
   - Unit convert C ↔ mA·h ↔ A·h

**UX:** tabbed panels (desktop tabs + mobile select), formulas in footnotes, field validation, desktop-first / mobile-usable. CSS variables live in `design-tokens.css` so a designer can swap palette/typography without touching logic.

---

## Formulas

### Constants

| Symbol | Value | Notes |
|--------|-------|--------|
| F | **96485 C·mol⁻¹** | Faraday constant used throughout |
| R | 8.314462618 J·mol⁻¹·K⁻¹ | Ideal gas (Pa·m³·mol⁻¹·K⁻¹) |

### Faradaic efficiency

```
FE (%) = (n · F · n_product / Q) · 100
```

- Theoretical charge: `Q_th = n · F · n_product`
- Ideal-gas moles: `n_product = P V / (R T)` (P in Pa, V in m³, T in K)

### Partial current density

```
j_i = j_total · (FE_i / 100)
```

If total current I and geometric area A are given: `j_total = I / A`.

### Production rate

```
ṅ = (I · FE / 100) / (n · F)     [mol·s⁻¹]
```

- µmol·h⁻¹ = ṅ × 10⁶ × 3600  
- µmol·cm⁻²·h⁻¹ = (µmol·h⁻¹) / A(cm²)

### Charge / time / current

```
Q = I · t
```

Conversions: `1 A·h = 3600 C`, `1 mA·h = 3.6 C`.

---

## Assumptions

- **F = 96485 C/mol** (common electrochemistry rounding).
- **Ideal gas** for volume → moles; no compressibility or humidity corrections.
- **Geometric area** for areal rates / j (not ECSA).
- **n presets** are stoichiometric e⁻ per product for common eCO2RR / HER pathways; use **Custom** when stoichiometry differs.
- FE > 100% is flagged (quantification, charge integration, crossover, or wrong n), not blocked.
- Offline-only; all logic is client-side in `app.js`.

---

## FE sanity check (defaults → ~100%)

FE panel defaults:

| Input | Value |
|-------|--------|
| Product | **50 µmol** (= 5×10⁻⁵ mol) |
| n | **2** (CO) |
| Q | **9.6485 C** |

Check:

```
Q_th = 2 × 96485 × 5×10⁻⁵ = 9.6485 C
FE   = (9.6485 / 9.6485) × 100 = 100%
```

**Gas-volume equivalent** at 25 °C, 1 atm: V ≈ **1.223 mL** for 50 µmol (gas-mode default) with the same Q and n also yields ≈100%.

---

## Design tokens

Edit `design-tokens.css` to rebrand (palette, type, spacing, radii, shadows, fonts). Component rules in `styles.css` use those variables. See `DESIGN.md` for the full token inventory and UI hooks.

Visual system by Avant Garde; calculation logic in `app.js`.

## GC online FE (default tab)
Inputs: |j| (mA cm⁻²) × geometric area (cm²) → I, or total I directly; CO₂ flow (sccm = mL min⁻¹, default 20);
flow reference standard (273.15 K, 101325 Pa) or custom gas T/P (default 298.15 K, 101325 Pa); injection time (min);
products with ppm and n (presets H₂ 2, CO 2, CH₄ 8, C₂H₄ 12; custom allowed).

    t_k = t_1 + (k − 1)·(t_analysis + t_post-run),  k = 1…N (N = 1–6, default 4; per-row manual override)
    I_k = |j_k| · A   (per-injection j_k from the CA/CP trace; blank → global j). Total-I mode: I_k entered, j_k = I_k / A
    ṅ_gas (mol/s) = P · (Q_mL/min · 1e-6 / 60) / (R · T),  R = 8.314462618 J mol⁻¹ K⁻¹
    ṅ_i = (ppm_i · 1e-6) · ṅ_gas
    FE_i,k (%) = n_i · F · ṅ_i,k / I_k · 100,  F = 96485.33212 C mol⁻¹
    j_i,k = FE_i,k/100 · |j_k|
    mean ± SD: arithmetic mean and sample SD (n − 1) over the injections with data

Assumes outlet flow ≈ inlet CO₂ flow. Total FE > 100% → warning; < 90% → note (liquid products unaccounted).
Inputs persist in localStorage (`gcfe.v1`). CSV export: one header row with units (`t_inj (min)`, `j (mA cm^-2)`, `I (mA)`, `ppm_CO (ppm)`, `FE_CO (%)`, `j_CO (mA cm^-2)`, `FE_total (%)`), followed by `mean (n=N)` and `SD (n=N)` rows.
Open `index.html#demo` to load sample data.

### Export (CSV + XLSX)
Both exports use one column template: `EXPORT_TEMPLATE` in `app.js` (= `script.js`), section "EXPORT TEMPLATE".
Edit `columns` (header with `{p}` placeholder for per-product columns, `field`), `summaryRows`, `sheetName`, `fileStem`, `sigFigs` to remap.
XLSX is written offline with a bundled SheetJS Community Edition 0.20.3 (`vendor/xlsx.full.min.js`, Apache-2.0, `vendor/xlsx-LICENSE`).

## Installable app (PWA)
Files: `manifest.webmanifest`, `sw.js`, `pwa.js`, `version.js`, `icons/`.
- **Versioning:** bump `self.APP_VERSION` in `version.js` on every release (single source). The SW cache is `fecalc-<APP_VERSION>`;
  old `fecalc-*` caches are deleted on activate. The footer shows the version.
- **Updates:** `index.html` is network-first; other assets are cache-first (precached on install with `cache: "reload"`).
  The SW is registered with `updateViaCache: "none"` and re-checked whenever the app returns to the foreground. A new version
  waits, the page shows "Update available — tap to reload", and tapping activates it and reloads.
- **New files:** add any new static file to `ASSETS` in `sw.js`.
- **Hosting:** needs HTTPS (or `localhost`); serve the folder as static files from any HTTPS host. No server code is needed.
- **Downloads:** on touch devices or in the installed app, exports use the Web Share API with files (Save to Files / Drive / email);
  otherwise a normal download is used.

## Stability test page (v1.7.1) — `stability/`
Phone-first page for a chronopotentiometry (CP) stability run: `stability/index.html` (+ `stability.css`, `stability.js`,
`stability-core.js`). Linked from the main footer. Reuses `design-tokens.css`, `styles.css`, `version.js`, `pwa.js`
(now accepts `data-sw` / `data-scope` on its script tag) and `vendor/exceljs.min.js`. All clock times are Singapore time (UTC+8).

- **v1.7.1 (default plan):** 24 h CP, Thu 3 Dec 2026 18:30 → Fri 4 Dec 18:30 SGT, first injection 18:45, injection interval 1697 s
  → 51 injections, last Fri 18:19:10; 4 h blocks 1–8, 9–17, 18–25, 26–34, 35–42, 43–51. Injection #1 is excluded by default.
  An unlogged autosave still on a previous default start (Mon 23 Nov 10:00 or Thu 26 Nov 10:00) is moved to Thu 3 Dec 18:30;
  logged injections and liquid data keep their dates.
  One liquid sample at the run end from both chambers (anolyte and catholyte). Initial volume V0 default 15 mL; no mid-run
  withdrawals, so V = V0 and N = Σ c_end·V0. Liquid FE = n·F·N/Q_total over the whole run (Q_total = |I|·(t_end − t0) unless a
  measured cumulative Q is entered). Interval liquid FE is not used. Optional minus sign on the potential at each injection
  (type the magnitude; E = −|E_entered| when the sign is on, per-injection override; signed E feeds E_corr, E_RHE and the Excel
  export as live formulas). Logged mid-run sample data keeps the v1.6 mass balance (schema 7, liqPlan "interval").
- **v1.7.0:** the same 24 h / 1697 s / one end sample / V0 15 mL plan, dated Mon 23 Nov 10:00 → Tue 24 Nov 10:00 SGT, first injection 10:15, last Tue 09:49:10.
- **Schedule:** t_k = t_first + (k − 1)·interval (default 1697 s, editable; re-anchor to the actual time of injection #k);
  block = floor((t_k − t0)/block length). The 1287 s / 24 h worked example (t0 Thu 26 Nov 2026 10:00, first injection 10:15,
  4 h blocks) still has 67 injections, blocks 1–11, 12–22, 23–33, 34–45, 46–56, 57–67, last Fri 09:50:42.
- **v1.6.4 (12 h run, kept for older records):** "Run duration (h)" editable, 1–48 h, default 12 h: Mon 23 Nov 10:00 → 22:00 SGT, first injection 10:15,
  1287 s → 33 injections (computed), last Mon 21:41:24; 4 h blocks 1–11, 12–22, 23–33. HSGC sampling every 1 h (default):
  11 mid-gap samples 11:08:37, 11:51:31, 12:55:52, 14:00:13, 15:04:34, 16:08:55, 16:51:49, 17:56:10, 19:00:31, 20:04:52, 21:09:13 +
  final 22:00 = 12 samples, 1 mL from each chamber, 18 → 7 mL before the final. Volume check per chamber: error if V ≤ 0
  ("runs dry"), warning below the editable "Minimum chamber volume" (default 5 mL), else warning above 50 % withdrawn.
  Per-sample "Not taken" flag: the sample withdraws nothing and is left out of the mass balance and the Liquid_samples sheet
  (the next taken sample spans the whole interval). Re-plan on load: a sampling-mode autosave with t0 Mon 23 Nov 10:00 and
  24 h / 2 h becomes 12 h / 1 h via `replan()`; every injection entry, logged sample time, note, concentration and Q is kept
  (logged samples keep their actual times and move to the identical 1 h slot); new slots before 12:54 (plan change) without data
  are marked not taken; refused (kept as is, with a notice) if any data would fall after the new end. Meta_notes lists run
  duration, sampling interval, minimum volume and samples not taken. Older notes below describe the 24 h layout.
- **v1.6.1/1.6.2:** default run Mon 23 Nov 2026 10:00 → Tue 24 Nov 10:00 SGT (same relative schedule; an unlogged autosave on the old
  Thu 26 Nov default moves automatically); "Run start t₀" card at the top (picker + "Set run start to now"; the first injection keeps its
  offset). "Exclude first GC injection of the run (#1)" (default on; pre-1.6.1 records off). Per sample: elapsed seconds from t₀
  (planned and logged) and "Cumulative charge from start, Q (C)" (|Q|, overrides |I|·Δt; interval = Q_k − Q_k−1); export columns
  elapsed_s planned/logged/used and Q_cum measured/used. iR mode None / Post-correct (Ru) / Current interrupt (CI). All 24 gas and
  16 liquid products of the main calculator (up to C6) tracked; Ne computed from the formula (4C + H − 2O); blank = not measured
  (stays blank, totals sum entered products); phone view folds the uncommon ones under "Show all … products".
- **Liquid mode (v1.6.0, mid-run sampling kept for older records):** "Sample (electrolyte stays)" or "Swap electrolyte" (v1.5.x behaviour; older
  records keep it). Sampling: a liquid sample (default 1 mL, per chamber) for headspace GC at each sample time; chambers sampled
  both (default) / catholyte (WE) only / anolyte (CE) only, each with its own V0 (default 18 mL) and v_s; optional "withdrawn volume
  replaced with fresh electrolyte". Per chamber V_k = V0 − (k − 1)·v_s (or V0 if replaced); N_k = c_k·V_k + Σ_{j<k} c_j·v_s (same
  removed term with replacement: fresh electrolyte only dilutes, already in c_k); N_k summed over sampled chambers;
  Q_k = Σ |I|·Δt (or measured interval Q); cumulative FE = n·F·N_k/Q_k·100, interval FE = n·F·(N_k − N_{k−1})/(Q_k − Q_{k−1})·100,
  interval partial j = FE_int/100·|I|/A. 12 samples on the defaults (same 11 mid-gap times as below + final at Fri 10:00);
  each chamber drops 18 → 7 mL before sample 12 (warning shown). "Exclude first injection after each liquid sample" defaults off.
  Export sheet `Liquid_samples` (one row per sample, live formulas) replaces `Liquid_windows` in sampling mode. An untouched
  v1.5.x autosave (no swap annotations, no liquid data) switches to sampling on load with a toast.
- **Liquid sampling interval (v1.5.1):** "Liquid sampling interval (h)" (default 2 h, next to the gas block length). Default swaps: for each
  nominal mark t0 + k·interval (k = 1 … run/interval − 1) the swap goes at the midpoint of the GC gap nearest the mark; the final
  collection stays at the run end (Fri 10:00). Defaults give 11 swaps + final = 12 liquid windows: Thu 11:51:31, 14:00:13, 16:08:55,
  17:56:10, 20:04:52, 21:52:07, Fri 00:00:49, 02:09:31, 03:56:46, 06:05:28, 07:52:43 (each 643 s from the nearest injection).
  Changing the interval, run start, first injection, injection interval or run length regenerates the planned swaps; logged times,
  hand-set planned times, GDE checks/notes and liquid entries are carried to the nearest new slot (you are asked before anything
  would be dropped). "Reset planned swaps to defaults" also clears hand-set planned times. Each swap has planned/logged times,
  "Log swap now", a ≥ 5 min injection guard (warning) and a "droplets or salt on the back of the GDE" checkbox + note.
- **Exclusions:** "Exclude first injection after each swap" (default on) excludes injections 6, 12, 18, 23, 29, 34, 40, 46, 51, 57, 62
  from the block averages; per block 1, 2, 2, 2, 2, 2 (shown in the block table, `GC_block_avg` and `Stability_summary`).
  Per-injection toggles override it.
- **Liquid on blocks:** for the time-weighted liquid share, block edges are the midpoints of the GC gaps containing the nominal
  block boundaries (same rule as the swaps), so with default 2 h swaps each 4 h block takes exactly two whole windows.
- **Old records:** v1.5.0 records (schema 1, 6 h swaps) load unchanged with liquid interval 6 h; an untouched v1.5.0 default plan
  (no logged swaps or liquid data) is upgraded to the 2 h plan with a toast.
- **Maths:** gas FE, partial j, iR (CI/manual) and E_RHE as in the GC tab; block mean ± sample SD over included injections;
  liquid FE per window = n·F·(c_WE·V_WE + c_CE·V_CE)/Q with Q = |I|·Δt (actual swap times) or a measured Q.
- **Stability check:** E drift (last − first block mean, mV), E spread (max − min), H₂ FE per block vs block 1 with an editable
  warning threshold (default 5 pp), gas-carbon + time-weighted liquid FE per block, GDE-back observations.
- **Gamry .DTA:** parses the `CURVE…<TAB>TABLE` table (T, Vf, Im); shown downsampled, exported in full; T = seconds from t0.
- **Storage:** current inputs autosave to localStorage; "Save run" adds a new record to IndexedDB (`fecalc-stability`, localStorage fallback);
  the .DTA trace is kept in IndexedDB only; backup/restore as .json.
- **Export:** sheets `E_t`, `GC_injections`, `GC_block_avg`, `Liquid_windows` (one row per window), `Stability_summary`, `Schedule` (injections, swaps with nominal mark, injections either side and excluded injection), `Meta_notes`;
  flat, one header row with units, no merges, header frozen, live formulas with cached results.
- **Tests:** `node test-stability.js` (incl. v1.7.1 default start + v1.7.0 24 h / 1697 s / end-sample mass balance, minus-sign on E, workbook formulas, migration of logged mid-run data, plus the v1.6 mid-run sampling regressions, volume limits, 1–48 h bounds, re-plan, hand example, replacement, dilution); `node make-sample-stability.js` writes `sample-stability-export.xlsx` (labelled example data).
