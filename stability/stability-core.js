/* Stability test core (v1.7.0: 24 h run, 1697 s injections, one end liquid sample, optional minus on E) — pure maths, schedule, Gamry .DTA parser and Origin-ready workbook builder.
   UMD: window.StabCore in the browser, module.exports in node (test-stability.js, make-sample-stability.js).
   Product catalog, F, R, reference electrodes and iR/RHE formulas are copied verbatim from app.js (GC online FE);
   test-stability.js checks that the copy still matches app.js. */
(function (root) {
  "use strict";
  var R = 8.314462618, F = 96485.33212;
  /* ---- copied from app.js (PRESETS, CUSTOM_HEX, PRESET_ORDER) ---- */
  var PRESETS = {
    /* name = chemical name (IUPAC/common); label = unicode formula for "Name (formula)" display */
    H2: { name: "Hydrogen", label: "H₂", formula: "H2", n: 2, phase: "gas", detector: "GC", hex: "#3b82c4" },
    CO: { name: "Carbon monoxide", label: "CO", formula: "CO", n: 2, phase: "gas", detector: "GC", hex: "#f28c28" },
    CH4: { name: "Methane", label: "CH₄", formula: "CH4", n: 8, phase: "gas", detector: "GC", hex: "#2f9e6e" },
    C2H4: { name: "Ethylene", label: "C₂H₄", formula: "C2H4", n: 12, phase: "gas", detector: "GC", hex: "#8b5cf6" },
    C2H6: { name: "Ethane", label: "C₂H₆", formula: "C2H6", n: 14, phase: "gas", detector: "GC", hex: "#0891b2" },
    C3H8: { name: "Propane", label: "C₃H₈", formula: "C3H8", n: 20, phase: "gas", detector: "GC", hex: "#a16207" },
    C3H6: { name: "Propylene", label: "C₃H₆", formula: "C3H6", n: 18, phase: "gas", detector: "GC", hex: "#16a34a" },
    iC4H10: { name: "Isobutane", label: "i-C₄H₁₀", formula: "C4H10", n: 26, phase: "gas", detector: "GC", hex: "#db2777" },
    nC4H10: { name: "n-Butane", label: "n-C₄H₁₀", formula: "C4H10", n: 26, phase: "gas", detector: "GC", hex: "#e11d48" },
    t2C4H8: { name: "trans-2-Butene", label: "t-2-C₄H₈", formula: "C4H8", n: 24, phase: "gas", detector: "GC", hex: "#2563eb" },
    "1C4H8": { name: "1-Butene", label: "1-C₄H₈", formula: "C4H8", n: 24, phase: "gas", detector: "GC", hex: "#9333ea" },
    iC4H8: { name: "Isobutene", label: "i-C₄H₈", formula: "C4H8", n: 24, phase: "gas", detector: "GC", hex: "#ea580c" },
    c2C4H8: { name: "cis-2-Butene", label: "c-2-C₄H₈", formula: "C4H8", n: 24, phase: "gas", detector: "GC", hex: "#0d9488" },
    iC5H12: { name: "Isopentane", label: "i-C₅H₁₂", formula: "C5H12", n: 32, phase: "gas", detector: "GC", hex: "#ca8a04" },
    nC5H12: { name: "n-Pentane", label: "n-C₅H₁₂", formula: "C5H12", n: 32, phase: "gas", detector: "GC", hex: "#475569" },
    C4H6: { name: "1,3-Butadiene", label: "1,3-C₄H₆", formula: "C4H6", n: 22, phase: "gas", detector: "GC", hex: "#be185d" },
    t2C5H10: { name: "trans-2-Pentene", label: "t-2-C₅H₁₀", formula: "C5H10", n: 30, phase: "gas", detector: "GC", hex: "#1d4ed8" },
    "2Me2C4": { name: "2-Methyl-2-butene", label: "2-Me-2-C₄", formula: "C5H10", n: 30, phase: "gas", detector: "GC", hex: "#15803d" },
    "1C5H10": { name: "1-Pentene", label: "1-C₅H₁₀", formula: "C5H10", n: 30, phase: "gas", detector: "GC", hex: "#7c3aed" },
    c2C5H10: { name: "cis-2-Pentene", label: "c-2-C₅H₁₀", formula: "C5H10", n: 30, phase: "gas", detector: "GC", hex: "#c2410c" },
    C6H14: { name: "Hexane", label: "C₆H₁₄", formula: "C6H14", n: 38, phase: "gas", detector: "GC", hex: "#0f766e" },
    "1C6H12": { name: "1-Hexene", label: "1-C₆H₁₂", formula: "C6H12", n: 36, phase: "gas", detector: "GC", hex: "#854d0e" },
    c2C6H12: { name: "cis-2-Hexene", label: "c-2-C₆H₁₂", formula: "C6H12", n: 36, phase: "gas", detector: "GC", hex: "#334155" },
    t2C6H12: { name: "trans-2-Hexene", label: "t-2-C₆H₁₂", formula: "C6H12", n: 36, phase: "gas", detector: "GC", hex: "#9f1239" },
    "2MeC5H12": { name: "2-Methylpentane", label: "2-Me-C₅H₁₂", formula: "C6H14", n: 38, phase: "gas", detector: "GC", hex: "#7e22ce" },
    c3C6H12: { name: "cis-3-Hexene", label: "c-3-C₆H₁₂", formula: "C6H12", n: 36, phase: "gas", detector: "GC", hex: "#0e7490" },
    t3C6H12: { name: "trans-3-Hexene", label: "t-3-C₆H₁₂", formula: "C6H12", n: 36, phase: "gas", detector: "GC", hex: "#4d7c0f" },
    HCOO: { name: "Formate", label: "HCOO⁻", formula: "CH2O2", n: 2, phase: "liquid", detector: "HPLC", hex: "#f59e0b" },
    AcO: { name: "Acetate", label: "CH₃COO⁻", formula: "C2H4O2", n: 8, phase: "liquid", detector: "HPLC", hex: "#14b8a6" },
    MeCHO: { name: "Acetaldehyde", label: "CH₃CHO", formula: "C2H4O", n: 10, phase: "liquid", detector: "HSGC", hex: "#f43f5e" },
    EtCHO: { name: "Propionaldehyde (propanal)", label: "C₃H₆O", formula: "C3H6O", n: 16, phase: "liquid", detector: "HSGC", hex: "#6366f1" },
    Me2CO: { name: "Acetone", label: "CH₃COCH₃", formula: "C3H6O", n: 16, phase: "liquid", detector: "HSGC", hex: "#84cc16" },
    BuCHO: { name: "Butyraldehyde (butanal)", label: "C₄H₈O", formula: "C4H8O", n: 22, phase: "liquid", detector: "HSGC", hex: "#06b6d4" },
    MeOH: { name: "Methanol", label: "CH₃OH", formula: "CH4O", n: 6, phase: "liquid", detector: "HSGC", hex: "#d946ef" },
    iPrOH: { name: "2-Propanol (isopropanol)", label: "C₃H₈O", formula: "C3H8O", n: 18, phase: "liquid", detector: "HSGC", hex: "#f97316" },
    EtOH: { name: "Ethanol", label: "C₂H₅OH", formula: "C2H6O", n: 12, phase: "liquid", detector: "HSGC", hex: "#64748b" },
    PeCHO: { name: "Pentanal (valeraldehyde)", label: "C₅H₁₀O", formula: "C5H10O", n: 28, phase: "liquid", detector: "HSGC", hex: "#1e40af" },
    nPrOH: { name: "1-Propanol", label: "C₃H₇OH", formula: "C3H8O", n: 18, phase: "liquid", detector: "HSGC", hex: "#166534" },
    AllylOH: { name: "Allyl alcohol", label: "C₃H₅OH", formula: "C3H6O", n: 16, phase: "liquid", detector: "HSGC", hex: "#6d28d9" },
    "1BuOH": { name: "1-Butanol", label: "C₄H₉OH", formula: "C4H10O", n: 24, phase: "liquid", detector: "HSGC", hex: "#9a3412" },
    "2Me1BuOH": { name: "2-Methyl-1-butanol", label: "C₅H₁₁OH", formula: "C5H12O", n: 30, phase: "liquid", detector: "HSGC", hex: "#115e59" },
    PeOH: { name: "1-Pentanol", label: "C₅H₁₁OH", formula: "C5H12O", n: 30, phase: "liquid", detector: "HSGC", hex: "#1e293b" },
    "1HexOH": { name: "1-Hexanol", label: "C₆H₁₃OH", formula: "C6H14O", n: 36, phase: "liquid", detector: "HSGC", hex: "#b45309" }
  };
  var CUSTOM_HEX = ["#64748b", "#db2777", "#0891b2", "#a16207", "#6366f1", "#14b8a6"];
  var PRESET_ORDER = ["H2","CO","CH4","C2H4","C2H6","C3H8","C3H6","iC4H10","nC4H10","t2C4H8","1C4H8","iC4H8","c2C4H8","iC5H12","nC5H12","C4H6","t2C5H10","2Me2C4","1C5H10","c2C5H10","C6H14","1C6H12","c2C6H12","t2C6H12","2MeC5H12","c3C6H12","t3C6H12","HCOO","AcO","MeCHO","EtCHO","Me2CO","BuCHO","MeOH","iPrOH","EtOH","PeCHO","nPrOH","AllylOH","1BuOH","2Me1BuOH","PeOH","1HexOH"];
  /* ---- copied from app.js (EREF) ---- */
  var EREF = {
    agcl_sat: { label: "Ag/AgCl sat. KCl", E0: 0.197 },
    agcl_3m: { label: "Ag/AgCl 3 M KCl", E0: 0.210 },
    agcl_35m: { label: "Ag/AgCl 3.5 M KCl", E0: 0.205 },
    hgoh: { label: "Hg/HgO 1 M KOH/NaOH", E0: 0.098 },
    rhe: { label: "vs RHE already", E0: 0, noPh: true },
    custom: { label: "Custom", E0: null }
  };

  /* ---- same formulas as app.js (GC online FE) ---- */
  function prodSym(p) { return (p && (p.label || p.formula || p.name)) || ""; }
  function prodFull(p) { return (p && (p.name || p.label)) || ""; }
  function prodDisplay(p) {
    if (!p) return "";
    var n = prodFull(p), s = prodSym(p);
    if (!n) return s;
    if (!s || s === n) return n;
    return n + " (" + s + ")";
  }
  function molarFlow(flow_mL_min, T, P) { return P * (flow_mL_min * 1e-6 / 60) / (R * T); }
  function fe(ppm, n, ndotGas, I_A) { return n * F * (ppm * 1e-6) * ndotGas / I_A * 100; }
  function feLiquid(c_we_uM, c_ce_uM, Vw_mL, Vc_mL, n, Q_C) {
    var qw = (c_we_uM / 1e6) * (Vw_mL / 1e3) * n * F;
    var qc = (c_ce_uM / 1e6) * (Vc_mL / 1e3) * n * F;
    return (qw + qc) / Q_C * 100;
  }
  function ruUnc(Ru_ohm, f_comp_pct) {
    var f = (f_comp_pct == null || f_comp_pct === "") ? 0 : Number(f_comp_pct);
    if (!isFinite(Ru_ohm) || Ru_ohm < 0) return NaN;
    if (!isFinite(f) || f < 0) f = 0;
    if (f >= 100) return 0;
    if (f > 95) f = 95;
    return Ru_ohm * (1 - f / 100);
  }
  function eCorr(E_applied, I_A_abs, Ru_ohm, f_comp_pct) {
    if (!isFinite(E_applied)) return NaN;
    var f = (f_comp_pct == null || f_comp_pct === "") ? 0 : Number(f_comp_pct);
    if (isFinite(f) && f >= 100) return E_applied;
    var ru = ruUnc(Ru_ohm, f_comp_pct);
    if (!isFinite(ru) || !isFinite(I_A_abs)) return NaN;
    return E_applied + Math.abs(I_A_abs) * ru;
  }
  function nernstSlope(mode, T_K) {
    if (mode === "nernst") { var T = isFinite(T_K) ? T_K : 298.15; return 2.303 * R * T / F; }
    return 0.0591;
  }
  function eRhe(E_corr, E0_ref, pH, slope, alreadyRhe) {
    if (!isFinite(E_corr)) return NaN;
    if (alreadyRhe) return E_corr;
    if (!isFinite(E0_ref)) return NaN;
    if (!isFinite(pH)) return NaN;
    return E_corr + E0_ref + slope * pH;
  }

  /* ---- helpers ---- */
  function pnum(v) { if (v === "" || v == null) return NaN; return parseFloat(String(v).replace(",", ".")); }
  /* v1.6.2: electron number computed from the molecular formula of the neutral product formed from CO2:
     Ne = 4·C + H − 2·O (H2 2, CO 2, HCOOH 2, CnH2n+2 6n+2, CnH2n 6n). test-stability.js checks every product against app.js. */
  function neFromFormula(f) {
    var cnt = { C: 0, H: 0, O: 0 }, re = /([A-Z][a-z]?)(\d*)/g, m;
    while ((m = re.exec(String(f || "")))) { if (!m[1]) break; if (cnt[m[1]] == null) return NaN; cnt[m[1]] += m[2] ? +m[2] : 1; }
    return 4 * cnt.C + cnt.H - 2 * cnt.O;
  }
  /* v1.8.0: user compounds (shared localStorage store, see user-compounds.js) are registered here by id.
     Their n is the value the user entered (not recomputed from the formula). */
  var USERP = {};
  function setUserProducts(map) { USERP = map || {}; }
  function userDef(id) { var u = USERP[id]; return u ? { id: id, name: u.name, label: u.label || "", formula: u.formula || "", n: +u.n, phase: u.phase === "liquid" ? "liquid" : "gas", detector: u.phase === "liquid" ? "liquid" : "GC", hex: u.hex || "#64748b", user: true } : null; }
  function nE(id) { var p = PRESETS[id]; if (p) return neFromFormula(p.formula); var u = userDef(id); return u ? u.n : NaN; }
  function P(id) { var p = PRESETS[id]; return p ? { id: id, name: p.name, label: p.label, formula: p.formula, n: neFromFormula(p.formula), phase: p.phase, detector: p.detector, hex: p.hex } : userDef(id); }
  function isCarbon(id) { var p = PRESETS[id]; if (p) return /C/.test(p.formula); var u = userDef(id); if (!u) return false; return u.formula ? /C/.test(u.formula) : !/^(hydrogen|h2|h₂)$/i.test(String(u.name).trim()); }
  function mstat(a) {
    a = a.filter(isFinite); var n = a.length, m = 0, s = 0;
    if (!n) return { n: 0, m: NaN, sd: NaN };
    a.forEach(function (v) { m += v; }); m /= n;
    if (n > 1) { a.forEach(function (v) { s += (v - m) * (v - m); }); s = Math.sqrt(s / (n - 1)); } else s = NaN;
    return { n: n, m: m, sd: s };
  }

  /* ---- time: all clock times are Singapore time (UTC+8, no DST), independent of the device zone ---- */
  var SGT = 8 * 3600e3, WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function parseSGT(s) {
    var m = String(s == null ? "" : s).trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);
    if (!m) return NaN;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)) - SGT;
  }
  function p2(n) { return (n < 10 ? "0" : "") + n; }
  function parts(ms) { var d = new Date(Math.round(ms / 1000) * 1000 + SGT); return { Y: d.getUTCFullYear(), M: d.getUTCMonth(), D: d.getUTCDate(), h: d.getUTCHours(), m: d.getUTCMinutes(), s: d.getUTCSeconds(), wd: d.getUTCDay() }; }
  function toInputSGT(ms) { if (!isFinite(ms)) return ""; var q = parts(ms); return q.Y + "-" + p2(q.M + 1) + "-" + p2(q.D) + "T" + p2(q.h) + ":" + p2(q.m) + ":" + p2(q.s); }
  function fmtISO(ms) { return isFinite(ms) ? toInputSGT(ms).replace("T", " ") : ""; }
  function fmtClock(ms, noDate) {
    if (!isFinite(ms)) return "—"; var q = parts(ms), t = p2(q.h) + ":" + p2(q.m) + ":" + p2(q.s);
    return noDate ? WD[q.wd] + " " + t : WD[q.wd] + " " + q.D + " " + MO[q.M] + " " + t;
  }
  function fmtDur(s) {
    if (!isFinite(s)) return "—"; var neg = s < 0; s = Math.round(Math.abs(s));
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
    return (neg ? "−" : "") + (h ? h + ":" + p2(m) : m) + ":" + p2(x);
  }

  /* ---- defaults ---- */
  /* v1.6.2: every gas and liquid CO2RR product up to C6 in the main calculator's list is tracked by default; blank stays blank */
  var DEFAULT_GAS = PRESET_ORDER.filter(function (id) { return PRESETS[id].phase === "gas"; });
  var DEFAULT_LIQ = PRESET_ORDER.filter(function (id) { return PRESETS[id].phase === "liquid"; });
  /* Schema 2 (v1.5.1): liquid sampling interval liqH (default 2 h) drives the default swaps; exFirst toggles the
     default exclusion of the first injection after each swap; swaps may carry pinned: true (planned time set by hand). */
  var OLD_DEFAULT_SWAPS = ["2026-11-26T16:08:55", "2026-11-26T21:52:07", "2026-11-27T03:56:46"];
  /* skip: true = this sample was not taken (v1.6.4): no withdrawal, not part of the mass balance */
  function blankSwap(planned) { return { planned: planned || "", actual: "", salt: false, note: "" }; }
  function defaults() {
    var d = {
      schema: 8, runName: "", notes: "",
      I_mA: "", area: "1", flow: "20", gasRef: "std", T: "298.15", P: "101325",
      pH: "", eref: "agcl_sat", E0: "0.197", slopeMode: "0591", irMode: "ci", Ru: "", fComp: "0",
      runStart: "2026-12-03T18:30:00", firstInj: "2026-12-03T18:45:00", interval: "1697", blockH: "4", runH: "24", liqH: "1", exFirst: false, exInj1: true, vMin: "5",
      liqMode: "sample", liqPlan: "end", sampCh: "both", V0w: "15", V0c: "15", vsW: "1", vsC: "1", sampRep: false, Eneg: false,
      swaps: [],
      final: { planned: "2026-12-04T18:30:00", actual: "", salt: false, note: "" },
      gasIds: DEFAULT_GAS.slice(), liqIds: DEFAULT_LIQ.slice(),
      inj: {}, liq: {}, h2Thresh: "5", guardS: "300"
    };
    return d;
  }
  /* Schema 3 (v1.6.0): liqMode "sample" (default) or "swap" (v1.5.x electrolyte swaps, kept for older records).
     Schema 7 (v1.7.0): liqPlan "end" (default; one liquid sample from both chambers at the run end, V = V0, N = c_end·V0)
     or "interval" (v1.6.x mid-run HSGC samples, kept for older records). Eneg: optional minus sign on injection potentials. */
  var SAMP_KEYS = ["sampCh", "V0w", "V0c", "vsW", "vsC", "sampRep"];
  function isSample(st) { return !!st && st.liqMode === "sample"; }
  function isEndSample(st) { return isSample(st) && st.liqPlan !== "interval"; }
  function hasLiqData(L) {
    if (!L) return false;
    if (["Vw", "Vc", "Qm", "Qcum"].some(function (k) { return L[k] != null && String(L[k]).trim() !== ""; })) return true;
    return Object.keys(L.c || {}).some(function (id) { var c = L.c[id] || {}; return [c.we, c.ce].some(function (v) { return v != null && String(v).trim() !== ""; }); });
  }
  function swapHasData(s) { return !!(s && (String(s.actual || "").trim() || s.pinned || s.salt || s.skip || String(s.note || "").trim())); }
  /* Fill fields missing from older records (schema 1, v1.5.0) without changing their swaps or data. */
  function migrate(st) {
    var d = defaults(), o = Object.assign({}, st);
    ["runName", "notes", "I_mA", "area", "flow", "gasRef", "T", "P", "pH", "eref", "E0", "slopeMode", "irMode", "Ru", "fComp", "runStart", "firstInj", "interval", "blockH", "runH", "h2Thresh", "guardS"].forEach(function (k) { if (o[k] == null) o[k] = d[k]; });
    if (o.liqH == null || o.liqH === "") o.liqH = (o.schema || 1) < 2 ? "6" : d.liqH; /* v1.5.0 records were planned on 6 h windows */
    if (o.liqMode !== "sample" && o.liqMode !== "swap") o.liqMode = (o.schema || 1) < 3 ? "swap" : d.liqMode; /* v1.5.x records were swap runs */
    SAMP_KEYS.forEach(function (k) { if (o[k] == null) o[k] = d[k]; });
    if (o.vMin == null || o.vMin === "") o.vMin = d.vMin;
    if (o.exFirst == null) o.exFirst = o.liqMode === "swap";
    if (o.exInj1 == null) o.exInj1 = (o.schema || 1) >= 4; /* v1.6.1: pre-1.6.1 records keep their block averages (toggle off) */
    if (o.Eneg == null) o.Eneg = false;
    if (o.liqPlan !== "end" && o.liqPlan !== "interval") o.liqPlan = (o.schema || 1) >= 7 ? "end" : "interval"; /* pre-1.7 sample runs keep mid-run mass balance */
    if (!Array.isArray(o.swaps)) o.swaps = d.swaps;
    o.swaps = o.swaps.map(function (x) { return Object.assign(blankSwap(), x || {}); });
    o.final = Object.assign({ planned: toInputSGT(parseSGT(o.runStart) + pnum(o.runH) * 3600e3), actual: "", salt: false, note: "" }, o.final || {});
    o.gasIds = Array.isArray(o.gasIds) ? o.gasIds : d.gasIds; o.liqIds = Array.isArray(o.liqIds) ? o.liqIds : d.liqIds;
    o.inj = o.inj || {}; o.liq = o.liq || {};
    if ((o.schema || 1) < 5) { /* v1.6.2: track every product (blank = not measured, so results are unchanged) */
      o.gasIds = DEFAULT_GAS.filter(function (id) { return true; }); o.liqIds = DEFAULT_LIQ.slice();
      if (o.irMode !== "manual" && o.irMode !== "none") o.irMode = "ci";
    }
    if ((o.schema || 1) < 8) { /* v1.8.0: track the new online-GC C6 products (blank = not measured, so results are unchanged) */
      ["2MeC5H12", "c3C6H12", "t3C6H12"].forEach(function (id) { if (o.gasIds.indexOf(id) < 0) o.gasIds.push(id); });
    }
    o.gasIds = o.gasIds.filter(function (id) { return !!P(id); }); o.liqIds = o.liqIds.filter(function (id) { return !!P(id); });
    o.schema = 8;
    return o;
  }
  /* The untouched v1.5.0 default plan (3 planned 6 h swaps, nothing logged, no liquid data). */
  function isOldDefaultPlan(st) {
    return !!st && (st.schema || 1) < 2 && Array.isArray(st.swaps) && st.swaps.length === 3 &&
      st.swaps.every(function (x, i) { return x && x.planned === OLD_DEFAULT_SWAPS[i] && !swapHasData(x); }) &&
      !Object.keys(st.liq || {}).some(function (k) { return hasLiqData(st.liq[k]); });
  }

  /* Previous default starts (nothing logged) are moved to the current default start; anything logged keeps its dates. */
  var PREV_DEFAULT_STARTS = [
    ["2026-11-26T10:00:00", "2026-11-26T10:15:00"],
    ["2026-11-23T10:00:00", "2026-11-23T10:15:00"]
  ];
  var OLD_DEFAULT_START = PREV_DEFAULT_STARTS[0][0], OLD_DEFAULT_FIRST = PREV_DEFAULT_STARTS[0][1];
  function isPrevDefaultStart(st) {
    return !!st && PREV_DEFAULT_STARTS.some(function (p) { return st.runStart === p[0] && st.firstInj === p[1]; });
  }
  function isOldStartUnlogged(st) {
    if (!isPrevDefaultStart(st)) return false;
    if ((st.swaps || []).some(function (x) { return x && String(x.actual || "").trim(); }) || (st.final && String(st.final.actual || "").trim())) return false;
    if (Object.keys(st.liq || {}).some(function (k) { return hasLiqData(st.liq[k]); })) return false;
    return !Object.keys(st.inj || {}).some(function (k) { var r = st.inj[k] || {}; return String(r.E || "").trim() || Object.keys(r.ppm || {}).some(function (id) { return String(r.ppm[id] || "").trim(); }); });
  }
  /* Move a run to a new start: first injection keeps its offset from t0, planned times regenerate, nothing hand-set is kept. */
  function shiftStart(st, newStart) {
    var o = Object.assign({}, st), d = parseSGT(newStart) - parseSGT(st.runStart);
    if (!isFinite(d)) return o;
    o.runStart = toInputSGT(parseSGT(st.runStart) + d); o.firstInj = toInputSGT(parseSGT(st.firstInj) + d);
    o.final = Object.assign({}, o.final || {}, { planned: toInputSGT(parseSGT(o.runStart) + pnum(o.runH) * 3600e3) }); delete o.final.pinned;
    o.swaps = autoSwaps(o).map(blankSwap);
    return o;
  }

  /* Nothing logged: no sample/swap annotations, no liquid concentrations or Q, no injection E or ppm. */
  function isUnlogged(st) {
    if (!st) return false;
    if ((st.swaps || []).some(function (x) { return swapHasData(x); })) return false;
    if (st.final && (String(st.final.actual || "").trim() || st.final.pinned || st.final.salt || String(st.final.note || "").trim())) return false;
    if (Object.keys(st.liq || {}).some(function (k) { return hasLiqData(st.liq[k]); })) return false;
    return !Object.keys(st.inj || {}).some(function (k) { var r = st.inj[k] || {}; return String(r.E || "").trim() || Object.keys(r.ppm || {}).some(function (id) { return String(r.ppm[id] || "").trim(); }); });
  }
  /* Unlogged sampling run still on a previous default start with an older 12 h / hourly or 24 h mid-run plan → 24 h, 1697 s, one end sample, V0 15 mL. */
  function needsEndSampleUpgrade(st) {
    if (!isSample(st) || !isUnlogged(st) || !isPrevDefaultStart(st)) return false;
    if (st.liqPlan === "end" && String(st.interval) === "1697" && String(st.runH) === "24") return false;
    return true;
  }
  function applyEndSampleDefaults(st) {
    var d = defaults(), o = Object.assign({}, st);
    o.runH = d.runH; o.interval = d.interval; o.liqPlan = "end"; o.exFirst = false; /* schema unchanged: keeps the v1.8.0 product migration state */
    if (o.V0w == null || o.V0w === "" || String(o.V0w) === "18") o.V0w = d.V0w;
    if (o.V0c == null || o.V0c === "" || String(o.V0c) === "18") o.V0c = d.V0c;
    o.swaps = []; o.liq = o.liq && o.liq[0] && !((st.swaps || []).length) ? { 0: o.liq[0] } : {};
    o.final = Object.assign({}, o.final || {});
    if (!o.final.pinned) o.final.planned = toInputSGT(parseSGT(o.runStart) + pnum(o.runH) * 3600e3);
    return o;
  }
  /* A pre-1.6 autosave with no swap annotations and no liquid data (only the plan, maybe GC data): safe to switch to sampling. */
  function isUntouchedSwapPlan(st) {
    if (!st || (st.schema || 1) >= 3 || !Array.isArray(st.swaps)) return false;
    if (st.swaps.some(swapHasData) || swapHasData(st.final)) return false;
    return !Object.keys(st.liq || {}).some(function (k) { return hasLiqData(st.liq[k]); });
  }

  /* ---- schedule ----
     t_k = t_first + (k − 1)·Δt_inj (k = 1…N, all t_k ≤ run end); elapsed el_k = t_k − t0;
     block b_k = floor(el_k / block length) (0-based; shown 1-based). */
  function buildSchedule(st) {
    var t0 = parseSGT(st.runStart), t1 = parseSGT(st.firstInj), iv = pnum(st.interval);
    var bl = pnum(st.blockH) * 3600, rl = pnum(st.runH) * 3600, guard = isFinite(pnum(st.guardS)) ? pnum(st.guardS) : 300;
    var out = { ok: false, errors: [], warnings: [], injections: [], events: [], windows: [], defaultEx: {}, t0: t0, tEnd: NaN, blockS: bl, runS: rl, interval: iv, nBlocks: 0, guard: guard };
    if (!isFinite(t0)) out.errors.push("Run start time is not a valid date/time.");
    if (!isFinite(t1)) out.errors.push("First injection time is not a valid date/time.");
    if (!(iv > 0)) out.errors.push("Injection interval must be > 0 s.");
    if (!(bl > 0)) out.errors.push("Gas block length must be > 0 h.");
    if (!(rl > 0)) out.errors.push("Run length must be > 0 h.");
    else if (rl < 3600 - 1e-6 || rl > 48 * 3600 + 1e-6) out.errors.push("Run length must be between 1 and 48 h.");
    if (out.errors.length) return out;
    var tEnd = t0 + rl * 1000; out.tEnd = tEnd;
    if (t1 < t0) out.errors.push("First injection is before the run start.");
    if (t1 > tEnd) out.errors.push("First injection is after the run end.");
    if (out.errors.length) return out;
    out.nBlocks = Math.max(1, Math.ceil(rl / bl - 1e-9));
    for (var k = 1; k < 5000; k++) {
      var ms = t1 + (k - 1) * iv * 1000; if (ms > tEnd + 1e-6) break;
      var el = (ms - t0) / 1000, b = Math.min(out.nBlocks - 1, Math.floor(el / bl + 1e-9));
      out.injections.push({ k: k, ms: ms, el: el, h: el / 3600, block: b });
    }
    var smp = isSample(st); out.mode = smp ? "sample" : "swap";
    /* internal type stays "swap" for the intermediate events in both modes (same placement/guard/exclusion logic) */
    var evs = (st.swaps || []).map(function (s, i) { return { type: "swap", idx: i, label: (smp ? "Sample " : "Swap ") + (i + 1), src: s }; });
    evs.push({ type: "final", idx: evs.length, label: smp ? (isEndSample(st) ? "End liquid sample" : "Sample " + (evs.length + 1) + " (final)") : "Final collection", src: st.final || { planned: toInputSGT(tEnd) } });
    var prev = t0;
    evs.forEach(function (e) {
      var pl = parseSGT(e.src.planned), ac = parseSGT(e.src.actual);
      e.planned = pl; e.actual = ac; e.logged = isFinite(ac); e.ms = isFinite(ac) ? ac : pl; e.el = (e.ms - t0) / 1000;
      e.salt = !!e.src.salt; e.note = e.src.note || ""; e.skip = smp && e.type === "swap" && !!e.src.skip;
      if (!isFinite(e.ms)) { out.errors.push(e.label + ": time is not valid."); return; }
      if (e.ms <= prev) out.errors.push(e.label + " (" + fmtClock(e.ms) + ") must be after the previous change.");
      if (e.ms > tEnd + 1e-6 && e.type === "swap") out.warnings.push(e.label + " is after the run end.");
      prev = e.ms;
      e.near = out.injections.filter(function (j) { return Math.abs(j.ms - e.ms) < guard * 1000; }).map(function (j) { return { k: j.k, dt: (e.ms - j.ms) / 1000 }; });
      if (e.near.length && e.type === "swap" && !e.skip) out.warnings.push(e.label + " at " + fmtClock(e.ms, true) + " is within " + Math.round(guard / 60) + " min of injection " + e.near.map(function (n) { return "#" + n.k; }).join(", ") + ".");
      e.firstAfter = null; e.before = null;
      for (var q = 0; q < out.injections.length; q++) { if (out.injections[q].ms <= e.ms) e.before = out.injections[q].k; else { if (e.type === "swap") e.firstAfter = out.injections[q].k; break; } }
      e.pinned = !!e.src.pinned;
      var lh = pnum(st.liqH); e.nominal = e.type === "swap" && lh > 0 ? t0 + (e.idx + 1) * lh * 3600e3 : (e.type === "final" ? tEnd : NaN);
      if (e.firstAfter && st.exFirst !== false && !e.skip) out.defaultEx[e.firstAfter] = e.label;
    });
    out.events = evs;
    /* v1.6.1: optional default exclusion of injection #1 (first GC injection of the run) */
    if (st.exInj1 !== false && out.injections.length && !out.defaultEx[1]) out.defaultEx[1] = "the run start";
    if (smp) {
      var cf = sampCfg(st), K = evs.filter(function (e) { return !e.skip; }).length, vmin = pnum(st.vMin); if (!isFinite(vmin)) vmin = 5;
      var endOnly = isEndSample(st);
      [["we", "catholyte (WE)", cf.V0w, cf.vsW], ["ce", "anolyte (CE)", cf.V0c, cf.vsC]].forEach(function (x) {
        if (!cf[x[0]]) return;
        if (!(x[2] > 0)) out.errors.push("Initial " + x[1] + " volume V0 must be > 0 mL.");
        else if (endOnly) { /* V stays at V0: no mid-run withdrawals, no v_s correction */ }
        else if (!(x[3] > 0)) out.errors.push("Sample volume v_s for the " + x[1] + " must be > 0 mL.");
        else if (!cf.rep && x[2] - (K - 1) * x[3] <= 0) out.errors.push("The " + x[1] + " runs dry: V0 " + x[2] + " mL − " + (K - 1) + " × " + x[3] + " mL ≤ 0 before the last sample (" + K + " samples). Use a longer sampling interval, a smaller v_s or a larger V0.");
        else if (!cf.rep && x[2] - (K - 1) * x[3] < vmin) out.warnings.push("The " + x[1] + " drops to " + +(x[2] - (K - 1) * x[3]).toFixed(3) + " mL before the last sample, below the " + vmin + " mL minimum. Fewer samples, a smaller v_s or a larger V0 needed.");
        else if (!cf.rep && x[2] - (K - 1) * x[3] < 0.5 * x[2]) out.warnings.push("The " + x[1] + " drops to " + +(x[2] - (K - 1) * x[3]).toFixed(3) + " mL before the last sample (" + Math.round((K - 1) * x[3] / x[2] * 100) + " % withdrawn). Check the electrolyte still covers the electrode/membrane.");
      });
    }
    if (out.errors.length) return out;
    var bounds = [t0].concat(evs.map(function (e) { return e.ms; }));
    out.exPerBlock = []; for (var b2 = 0; b2 < out.nBlocks; b2++) out.exPerBlock.push(0);
    out.injections.forEach(function (j) { if (out.defaultEx[j.k]) out.exPerBlock[j.block]++; });
    for (var w = 0; w < bounds.length - 1; w++) out.windows.push({ w: w, startMs: bounds[w], endMs: bounds[w + 1], dt: (bounds[w + 1] - bounds[w]) / 1000, endEvent: evs[w] });
    out.ok = true;
    return out;
  }
  /* Default swaps: for each nominal mark t0 + k·liqH (k = 1 … runH/liqH − 1) take the GC gap that contains the mark
     (the gap nearest to it) and place the swap at that gap's midpoint, floored to the second. Duplicates are dropped. */
  function autoSwapsDetail(st, liqH) {
    if (isEndSample(st)) return [];
    var s = buildSchedule(Object.assign({}, st, { swaps: [], final: { planned: st.final && st.final.planned || "" } }));
    if (!s.injections.length) return [];
    liqH = liqH || pnum(st.liqH) || 2; if (!(liqH > 0)) return [];
    var out = [], seen = {}, marks = Math.floor(s.runS / (liqH * 3600) - 1e-9);
    for (var m = 1; m <= marks; m++) {
      var mark = s.t0 + m * liqH * 3600e3, a = null, b = null;
      s.injections.forEach(function (j) { if (j.ms <= mark) a = j; else if (!b) b = j; });
      var t = Math.floor(((a && b) ? (a.ms + b.ms) / 2 : mark) / 1000) * 1000, iso = toInputSGT(t);
      if (seen[iso]) continue; seen[iso] = 1;
      out.push({ k: m, mark: mark, ms: t, planned: iso, before: a ? a.k : null, after: b ? b.k : null });
    }
    return out;
  }
  function autoSwaps(st, liqH) { return autoSwapsDetail(st, liqH).map(function (x) { return x.planned; }); }
  /* Regenerate the default swaps from liqH, keeping what was entered by hand. Every old swap that carries data
     (logged actual time, a hand-set planned time, droplet/salt tick, note, or liquid data in the window it closes) is moved to
     the nearest new slot (by its logged, else planned, time); a hand-set planned time stays pinned. With resetPinned the
     hand-set planned times are dropped (logged times are still kept). Returns { swaps, liq, lost } or null. */
  function regenSwaps(st, resetPinned) {
    if (isEndSample(st)) {
      var oldE = st.swaps || [], oldL = st.liq || {}, liqE = {};
      if (oldL[oldE.length]) liqE[0] = oldL[oldE.length];
      else if (!oldE.length && oldL[0]) liqE[0] = oldL[0];
      return { swaps: [], liq: liqE, lost: [] };
    }
    var auto = autoSwaps(st); if (!auto.length) return null;
    var old = st.swaps || [], oldLiq = st.liq || {}, slots = auto.map(blankSwap), liq = {}, used = {}, lost = [];
    var cand = old.map(function (x, i) {
      var pin = x.pinned && !resetPinned, t = parseSGT(x.actual); if (!isFinite(t)) t = parseSGT(x.planned);
      return { x: x, i: i, pin: pin, t: t, data: !!(String(x.actual || "").trim() || pin || x.salt || String(x.note || "").trim() || hasLiqData(oldLiq[i])) };
    }).filter(function (c) { return c.data && isFinite(c.t); }).sort(function (a, b) { return a.t - b.t; });
    cand.forEach(function (c) {
      var best = -1, bd = Infinity;
      slots.forEach(function (sl, j) { if (used[j]) return; var d = Math.abs(parseSGT(sl.planned) - c.t); if (d < bd) { bd = d; best = j; } });
      if (best < 0) { lost.push((isSample(st) ? "Sample " : "Swap ") + (c.i + 1)); return; }
      used[best] = 1; var sl = slots[best];
      sl.actual = c.x.actual || ""; sl.salt = !!c.x.salt; sl.note = c.x.note || ""; if (c.x.skip) sl.skip = true;
      if (c.pin) { sl.planned = c.x.planned; sl.pinned = true; }
      if (oldLiq[c.i]) liq[best] = oldLiq[c.i];
    });
    if (oldLiq[old.length]) liq[slots.length] = oldLiq[old.length]; /* window closed by the final collection */
    return { swaps: slots, liq: liq, lost: lost };
  }
  /* Re-anchor: injection #k actually happened at timeStr → new first-injection time. */
  function reanchor(k, timeStr, interval) {
    var t = parseSGT(timeStr), iv = pnum(interval); k = Math.max(1, Math.round(pnum(k) || 1));
    if (!isFinite(t) || !(iv > 0)) return "";
    return toInputSGT(t - (k - 1) * iv * 1000);
  }

  /* ---- run conditions ---- */
  function cond(st) {
    var I_mA = pnum(st.I_mA), A = pnum(st.area), flow = pnum(st.flow);
    var std = st.gasRef !== "custom", T = std ? 273.15 : pnum(st.T), Pa = std ? 101325 : pnum(st.P);
    var ref = EREF[st.eref] || EREF.agcl_sat, E0 = st.eref === "custom" ? ES.signed(st.E0, st.E0neg, false) : ref.E0;
    /* iR mode: "ci" current interrupt (potentiostat compensates, E_corr = E) | "none" no correction (E_corr = E, uncompensated)
       | "manual" post-correction E_corr = E + |I|·Ru_unc (cathodic, as app.js) */
    var ir = st.irMode === "manual" || st.irMode === "none" ? st.irMode : "ci", ci = ir !== "manual", Ru = pnum(st.Ru), fC = st.fComp;
    var c = { I_mA: I_mA, IA: I_mA / 1000, A: A, jtot: I_mA / A, flow: flow, T: T, P: Pa, ndot: molarFlow(flow, T, Pa),
      E0: E0, refLabel: ref.label, noPh: !!ref.noPh, pH: pnum(st.pH), slope: nernstSlope(st.slopeMode, std ? 298.15 : T),
      ci: ci, ir: ir, irLabel: ir === "manual" ? "Manual Ru (post-correction)" : ir === "none" ? "None (uncorrected)" : "Current interrupt (CI)", Ru: Ru, fComp: fC, RuUnc: ci ? 0 : ((pnum(fC) >= 100) ? 0 : ruUnc(Ru, fC)) };
    c.okGas = c.I_mA > 0 && c.ndot > 0 && isFinite(c.ndot);
    c.basis = (c.noPh || isFinite(c.pH)) && (c.noPh || isFinite(E0)) ? "RHE" : "ref";
    return c;
  }
  function eChain(E, c, I_A) {
    var IA = isFinite(I_A) ? Math.abs(I_A) : c.IA;
    var Ec = c.ci ? (isFinite(E) ? E : NaN) : eCorr(E, IA, c.Ru, c.fComp);
    return { E: E, Ec: Ec, Er: eRhe(Ec, c.E0, c.pH, c.slope, c.noPh) };
  }
  /* v1.7.0: optional minus on the potential at each injection. Type the magnitude; when the sign is on,
     E_used = −|E_entered| (already-negative entries stay negative). Per-injection rec.Eneg overrides the run-level st.Eneg. */
  /* v1.9.1: a typed minus also counts as "minus applied" (same rule as the main calculator, see esign.js). */
  var ES = (typeof root !== "undefined" && root.ESign) || (typeof require === "function" ? require("../esign.js") : null);
  function injEneg(rec, st) { var f = rec && rec.Eneg != null ? !!rec.Eneg : !!(st && st.Eneg); return f || ES.typedNeg(rec && rec.E); }
  function signedE(rec, st) {
    var E = pnum(rec && rec.E);
    if (!isFinite(E)) return NaN;
    return injEneg(rec, st) ? -Math.abs(E) : E;
  }

  /* ---- per-injection gas FE ----
     ṅ_gas = P·(flow·1e-6/60)/(R·T);  FE_i = n_i·F·ppm_i·1e-6·ṅ_gas/|I|·100;  j_i = FE_i/100·|I|/A.
     A blank ppm in an injection that has any ppm entered counts as 0 (not detected). */
  function hasPpm(rec, ids) { return !!rec && !!rec.ppm && ids.some(function (id) { return isFinite(pnum(rec.ppm[id])); }); }
  function computeInjections(st, sch, c) {
    c = c || cond(st);
    return sch.injections.map(function (j) {
      var rec = (st.inj || {})[j.k] || {}, has = hasPpm(rec, st.gasIds), dEx = sch.defaultEx[j.k];
      var ex = rec.ex == null ? !!dEx : !!rec.ex;
      var r = { k: j.k, ms: j.ms, el: j.el, h: j.h, block: j.block, has: has, ex: ex, exDefault: !!dEx,
        reason: ex ? (rec.ex === true && !dEx ? "excluded (manual)" : rec.ex == null ? (dEx === "the run start" ? "first injection of the run" : "first after " + dEx.toLowerCase()) : "excluded (manual)") : (has ? "" : "no GC data"),
        fe: {}, j: {}, ppm: {}, feTot: NaN, feC: NaN };
      var e = eChain(signedE(rec, st), c); r.Eent = pnum(rec.E); r.Eneg = injEneg(rec, st); r.E = e.E; r.Ec = e.Ec; r.Er = e.Er; r.Eb = c.basis === "RHE" ? e.Er : e.Ec;
      if (has && c.okGas) {
        var tot = 0, cs = 0;
        st.gasIds.forEach(function (id) {
          var ppm = pnum(rec.ppm[id]); /* v1.6.2: blank ppm = not measured → blank FE (was 0) */
          if (!isFinite(ppm)) { r.ppm[id] = NaN; r.fe[id] = NaN; r.j[id] = NaN; return; }
          var f = fe(ppm, nE(id), c.ndot, c.IA); r.ppm[id] = ppm; r.fe[id] = f; r.j[id] = f / 100 * c.jtot; tot += f; if (isCarbon(id)) cs += f;
        });
        r.feTot = tot; r.feC = cs;
      }
      r.included = has && !ex && c.okGas;
      return r;
    });
  }
  /* ---- block averages: mean ± sample SD (n − 1) over included injections ---- */
  function blockStats(st, sch, res) {
    var out = [];
    for (var b = 0; b < sch.nBlocks; b++) {
      var inc = res.filter(function (r) { return r.block === b && r.included; }), all = res.filter(function (r) { return r.block === b; });
      var s = { b: b, tStart: b * sch.blockS / 3600, tEnd: Math.min((b + 1) * sch.blockS, sch.runS) / 3600, ks: inc.map(function (r) { return r.k; }),
        kFirst: all.length ? all[0].k : null, kLast: all.length ? all[all.length - 1].k : null, nAll: all.length, n: inc.length, fe: {}, j: {},
        nEx: all.filter(function (r) { return r.ex; }).length, nExDefault: all.filter(function (r) { return r.exDefault; }).length };
      s.tMid = (s.tStart + s.tEnd) / 2;
      st.gasIds.forEach(function (id) { s.fe[id] = mstat(inc.map(function (r) { return r.fe[id]; })); s.j[id] = mstat(inc.map(function (r) { return r.j[id]; })); });
      s.tot = mstat(inc.map(function (r) { return r.feTot; })); s.carbon = mstat(inc.map(function (r) { return r.feC; }));
      s.Ec = mstat(inc.map(function (r) { return r.Ec; })); s.Er = mstat(inc.map(function (r) { return r.Er; })); s.Eb = mstat(inc.map(function (r) { return r.Eb; }));
      out.push(s);
    }
    return out;
  }
  /* ---- liquid FE per electrolyte window ----
     Q = |I|·Δt (CP; Δt from the actual swap-to-swap times) unless a measured Q is entered;
     FE_i = n_i·F·(c_WE·V_WE + c_CE·V_CE)/Q·100 with c in μM → mol L⁻¹ ×1e-6 and V in mL → L ×1e-3. */
  function liquidWindows(st, sch, c) {
    c = c || cond(st);
    return sch.windows.map(function (w) {
      var L = (st.liq || {})[w.w] || {}, Qc = c.IA * w.dt, Qm = pnum(L.Qm), Q = Qm > 0 ? Qm : Qc;
      var Vw = pnum(L.Vw), Vc = pnum(L.Vc), o = { w: w.w, startMs: w.startMs, endMs: w.endMs, dt: w.dt, tStart: (w.startMs - sch.t0) / 3600e3, tEnd: (w.endMs - sch.t0) / 3600e3,
        Qcalc: Qc, Qm: Qm, Q: Q, Qsrc: Qm > 0 ? "measured" : "|I|·Δt", Vw: Vw, Vc: Vc, c: {}, fe: {}, tot: NaN, any: false };
      o.tMid = (o.tStart + o.tEnd) / 2;
      var tot = 0, nOk = 0;
      st.liqIds.forEach(function (id) {
        var cc = (L.c || {})[id] || {}, cw = pnum(cc.we), ce = pnum(cc.ce);
        o.c[id] = { we: cw, ce: ce };
        if (!isFinite(cw) && !isFinite(ce)) return;
        o.any = true;
        var f = (isFinite(Vw) && isFinite(Vc) && Q > 0) ? feLiquid(isFinite(cw) ? cw : 0, isFinite(ce) ? ce : 0, Vw, Vc, nE(id), Q) : NaN;
        o.fe[id] = f; if (isFinite(f)) { tot += f; nOk++; }
      });
      o.tot = nOk ? tot : NaN;
      return o;
    });
  }
  /* ---- liquid FE from 1 mL samples (sampling mode) ----
     Electrolyte stays in the cell, so products accumulate. Per sampled chamber x (WE catholyte, CE anolyte),
     sample k = 1…K at t_k (sample K = final, at the run end), sample volume v_s,x, initial volume V0_x:
       V_x,k = V0_x − (k − 1)·v_s,x      (no replacement: volume just before sample k is drawn)
       V_x,k = V0_x                      (withdrawn volume replaced with fresh, product-free electrolyte)
       N_x,k = c_x,k·V_x,k + Σ_{j<k} c_x,j·v_s,x   (product in the cell now + product already removed in samples)
     v1.6.1: Q_k = |Q_cum,k| when a cumulative charge from t0 is entered (e.g. read in Gamry Echem Analyst up to the sample
     time), else Q_{k−1} + |I|·(t_k − t_{k−1}); interval charge = Q_k − Q_{k−1}.
     The removed term is the same with replacement: fresh electrolyte adds no product, it only dilutes, and the dilution
     is already in the measured c_x,k. N_k = Σ over sampled chambers N_x,k.
       Q_k = Σ_{j≤k} Q_int,j,  Q_int,j = |I|·(t_j − t_{j−1}) (t_0 = run start) unless a measured interval Q is entered
       FE_cum,k = n·F·N_k/Q_k·100;  FE_int,k = n·F·(N_k − N_{k−1})/(Q_k − Q_{k−1})·100 (N_0 = 0, Q_0 = 0);
       j_int,k = FE_int,k/100·|I|/A.
     Units: c in μM, V in mL → μmol = c·V·1e-3; mol = μmol·1e-6. A blank c in a sample with any c entered counts as 0
     (not detected) only in the other chamber of a product entered in one chamber; a product left blank in a sample is not
     measured, so its removed term is unknown and its later N_k stay blank (enter 0 for not detected). */
  function sampCfg(st) {
    var ch = st.sampCh === "we" || st.sampCh === "ce" ? st.sampCh : "both";
    return { ch: ch, we: ch !== "ce", ce: ch !== "we", V0w: pnum(st.V0w), V0c: pnum(st.V0c), vsW: pnum(st.vsW), vsC: pnum(st.vsC), rep: !!st.sampRep };
  }
  function sampHas(L, ids, cfg) {
    return ids.some(function (id) { var cc = ((L || {}).c || {})[id] || {}; return (cfg.we && isFinite(pnum(cc.we))) || (cfg.ce && isFinite(pnum(cc.ce))); });
  }
  function liquidSamples(st, sch, c) {
    c = c || cond(st);
    var cfg = sampCfg(st);
    if (isEndSample(st)) {
      /* One sample at the run end. No mid-run withdrawals: V = V0, N = Σ_chambers c_end·V0, FE = n·F·N/Q_total over the whole run.
         Q_total = |Q_cum| when entered (Gamry, sign ignored), else |I|·(t_end − t0). Interval liquid FE is not defined. */
      var outE = [], Qrun = 0, lastE = sch.t0;
      sch.events.forEach(function (e, i) {
        var L = (st.liq || {})[i] || {}, dt = (e.ms - lastE) / 1000; lastE = e.ms;
        var Qc = c.IA * dt, Qcm = Math.abs(pnum(L.Qcum)), hasQc = isFinite(Qcm) && Qcm > 0;
        Qrun = hasQc ? Qcm : Qrun + Qc;
        var o = { w: i, k: 1, label: e.label, logged: e.logged, ms: e.ms, startMs: sch.t0, endMs: e.ms, dt: (e.ms - sch.t0) / 1000,
          tStart: 0, tEnd: (e.ms - sch.t0) / 3600e3, tH: (e.ms - sch.t0) / 3600e3, elS: (e.ms - sch.t0) / 1000,
          elPlan: (e.planned - sch.t0) / 1000, elAct: e.logged ? (e.actual - sch.t0) / 1000 : NaN,
          Qcalc: Qc, Qm: NaN, Qcm: hasQc ? Qcm : NaN, QcmRaw: hasQc ? pnum(L.Qcum) : NaN, Q: Qrun, Qcum: Qrun,
          Qsrc: hasQc ? "measured cumulative Q" : "|I|·Δt",
          Vw: cfg.we ? cfg.V0w : cfg.V0w, Vc: cfg.ce ? cfg.V0c : cfg.V0c,
          has: sampHas(L, st.liqIds, cfg), c: {}, rem: {}, N: {}, feCum: {}, fe: {}, j: {}, tot: NaN, totCum: NaN, any: false, endOnly: true };
        o.tMid = (o.tStart + o.tEnd) / 2; o.any = o.has;
        var tc = 0, nOk = 0;
        st.liqIds.forEach(function (id) {
          var cc = (L.c || {})[id] || {}, cw = pnum(cc.we), ce = pnum(cc.ce), n = nE(id);
          o.c[id] = { we: cw, ce: ce }; o.hasP = o.hasP || {};
          var hp = (cfg.we && isFinite(cw)) || (cfg.ce && isFinite(ce));
          o.hasP[id] = hp;
          o.rem[id] = { we: 0, ce: 0 };
          var Nw = hp ? (isFinite(cw) ? cw : 0) * o.Vw * 1e-3 : NaN, Nc = hp ? (isFinite(ce) ? ce : 0) * o.Vc * 1e-3 : NaN;
          var Nt = hp ? (cfg.we ? Nw : 0) + (cfg.ce ? Nc : 0) : NaN;
          o.N[id] = { we: Nw, ce: Nc, tot: Nt };
          o.feCum[id] = isFinite(Nt) && o.Qcum > 0 ? n * F * Nt * 1e-6 / o.Qcum * 100 : NaN;
          o.fe[id] = NaN; /* interval liquid FE is not used when there is only the end sample */
          o.j[id] = isFinite(o.feCum[id]) ? o.feCum[id] / 100 * c.jtot : NaN;
          if (isFinite(o.feCum[id])) { nOk++; tc += o.feCum[id]; }
        });
        o.totCum = nOk ? tc : NaN; o.tot = NaN;
        outE.push(o);
      });
      return outE;
    }
    var out = [], prev = null, Qcum = 0, kk = 0, lastMs = sch.t0;
    sch.events.forEach(function (e, i) {
      /* v1.6.4: a sample marked "not taken" withdraws nothing and is left out of the mass balance (zero-width placeholder keeps indices) */
      if (e.skip) { out.push({ w: i, k: null, skip: true, label: e.label, logged: e.logged, ms: e.ms, startMs: e.ms, endMs: e.ms, dt: 0, tStart: (e.ms - sch.t0) / 3600e3, tEnd: (e.ms - sch.t0) / 3600e3, tMid: (e.ms - sch.t0) / 3600e3, tH: (e.ms - sch.t0) / 3600e3, elS: (e.ms - sch.t0) / 1000, elPlan: (e.planned - sch.t0) / 1000, elAct: NaN, has: false, hasP: {}, c: {}, rem: {}, N: {}, feCum: {}, fe: {}, j: {}, tot: NaN, totCum: NaN, Q: 0, Qcum: Qcum, any: false }); return; }
      kk++;
      var L = (st.liq || {})[i] || {}, startMs = lastMs, dt = (e.ms - startMs) / 1000, k = kk; lastMs = e.ms;
      /* v1.6.1: optional measured cumulative charge from t0 (Gamry Echem Analyst, sign ignored) overrides Q_{k−1} + |I|·Δt */
      var Qc = c.IA * dt, Qcm = Math.abs(pnum(L.Qcum)), Qprev = Qcum, hasQc = isFinite(Qcm) && Qcm > 0;
      Qcum = hasQc ? Qcm : Qprev + Qc; var Q = Qcum - Qprev, Qm = NaN;
      var o = { w: i, k: k, label: e.label, logged: e.logged, ms: e.ms, startMs: startMs, endMs: e.ms, dt: dt, tStart: (startMs - sch.t0) / 3600e3, tEnd: (e.ms - sch.t0) / 3600e3,
        tH: (e.ms - sch.t0) / 3600e3, elS: (e.ms - sch.t0) / 1000, elPlan: (e.planned - sch.t0) / 1000, elAct: e.logged ? (e.actual - sch.t0) / 1000 : NaN,
        Qcalc: Qc, Qm: Qm, Qcm: hasQc ? Qcm : NaN, QcmRaw: hasQc ? pnum(L.Qcum) : NaN, Q: Q, Qcum: Qcum, Qsrc: hasQc ? "measured cumulative Q" : "|I|·Δt",
        Vw: cfg.rep || !cfg.we ? cfg.V0w : cfg.V0w - (k - 1) * cfg.vsW, Vc: cfg.rep || !cfg.ce ? cfg.V0c : cfg.V0c - (k - 1) * cfg.vsC,
        has: sampHas(L, st.liqIds, cfg), c: {}, rem: {}, N: {}, feCum: {}, fe: {}, j: {}, tot: NaN, totCum: NaN, any: false };
      o.tMid = (o.tStart + o.tEnd) / 2; o.any = o.has;
      var tc = 0, ti = 0, nOk = 0;
      st.liqIds.forEach(function (id) {
        var cc = (L.c || {})[id] || {}, cw = pnum(cc.we), ce = pnum(cc.ce), n = nE(id);
        o.c[id] = { we: cw, ce: ce };
        var pr = prev ? prev.rem[id] : { we: 0, ce: 0 }, pc = prev ? prev.c[id] : null, hp = (cfg.we && isFinite(cw)) || (cfg.ce && isFinite(ce));
        o.hasP = o.hasP || {}; o.hasP[id] = hp;
        /* removed so far (μmol) = previous removed + c_{k−1}·v_s. v1.6.2: per product — if the product was entered in the previous
           sample (either sampled chamber; a blank other chamber counts 0) it is known, else unknown (blank = not measured). */
        var rem = !prev ? { we: 0, ce: 0 } : (prev.hasP[id] ? { we: pr.we + (cfg.we && isFinite(pc.we) ? pc.we : 0) * cfg.vsW * 1e-3, ce: pr.ce + (cfg.ce && isFinite(pc.ce) ? pc.ce : 0) * cfg.vsC * 1e-3 } : { we: NaN, ce: NaN });
        o.rem[id] = rem;
        var Nw = hp ? (isFinite(cw) ? cw : 0) * o.Vw * 1e-3 + rem.we : NaN, Nc = hp ? (isFinite(ce) ? ce : 0) * o.Vc * 1e-3 + rem.ce : NaN;
        var Nt = (cfg.we ? Nw : 0) + (cfg.ce ? Nc : 0);
        o.N[id] = { we: Nw, ce: Nc, tot: Nt };
        var Np = prev ? prev.N[id].tot : 0, Qp = prev ? prev.Qcum : 0;
        o.feCum[id] = isFinite(Nt) && o.Qcum > 0 ? n * F * Nt * 1e-6 / o.Qcum * 100 : NaN;
        o.fe[id] = isFinite(Nt) && isFinite(Np) && o.Qcum - Qp > 0 ? n * F * (Nt - Np) * 1e-6 / (o.Qcum - Qp) * 100 : NaN;
        o.j[id] = o.fe[id] / 100 * c.jtot;
        if (isFinite(o.fe[id]) || isFinite(o.feCum[id])) { nOk++; tc += isFinite(o.feCum[id]) ? o.feCum[id] : 0; ti += isFinite(o.fe[id]) ? o.fe[id] : 0; }
      });
      /* totals = sum over products with a value (blank products are not measured, not 0) */
      var anyC = st.liqIds.some(function (id) { return isFinite(o.feCum[id]); }), anyI = st.liqIds.some(function (id) { return isFinite(o.fe[id]); });
      if (nOk) { o.totCum = anyC ? tc : NaN; o.tot = anyI ? ti : NaN; }
      out.push(o); prev = o;
    });
    return out;
  }
  /* v1.6.4 re-plan of a sampling run in progress (e.g. 24 h / 2 h → 12 h / 1 h): logged sample times, notes, ticks,
     hand-set times, liquid data and every injection entry are kept (injections are indexed by k, t0/first/interval unchanged);
     only unlogged planned sample times are recomputed. New slots planned before skipBefore that the old plan did not have
     and that carry no data are marked "not taken" (skip). Returns null (nothing changed) if any annotated sample or liquid
     data would fall after the new run end or could not be placed. */
  function replan(st, runH, liqH, skipBefore) {
    var o = JSON.parse(JSON.stringify(st)), t0 = parseSGT(o.runStart), newEnd = t0 + pnum(runH) * 3600e3, nOld = (o.swaps || []).length;
    var late = (o.swaps || []).some(function (x, i) {
      var t = parseSGT(x.actual); if (!isFinite(t)) t = parseSGT(x.planned);
      return (swapHasData(x) || hasLiqData((o.liq || {})[i])) && !(t < newEnd);
    });
    if (late || swapHasData(o.final) && String(o.final.actual || "").trim() || hasLiqData((o.liq || {})[nOld])) return null;
    var oldPlanned = {}; (o.swaps || []).forEach(function (x) { oldPlanned[x.planned] = 1; });
    o.runH = String(runH); o.liqH = String(liqH);
    var r = regenSwaps(o); if (!r || r.lost.length) return null;
    o.swaps = r.swaps; o.liq = r.liq;
    if (!o.final.pinned) o.final.planned = toInputSGT(newEnd);
    var sk = parseSGT(skipBefore), skipped = [];
    if (isFinite(sk)) o.swaps.forEach(function (x, i) { if (!swapHasData(x) && !hasLiqData(o.liq[i]) && !oldPlanned[x.planned] && parseSGT(x.planned) < sk) { x.skip = true; skipped.push(i); } });
    return { st: o, skipped: skipped };
  }

  /* ---- stability check ----
     E drift = (mean E of last block with data − mean E of first block with data)·1000 mV (E_RHE if pH known, else E_corr vs ref);
     spread = (max − min) of included injection E ·1000 mV; ΔFE_H2,b = FE_H2,b − FE_H2,first (pp), flagged when > threshold;
     liquid FE on a block = Σ_w FE_liq,w · overlap(w,b)/block duration (constant |I| ⇒ charge ∝ time); blank if any overlapping window is missing. */
  /* Block edges for the liquid share: the midpoint (floored to the second) of the GC gap that contains each nominal
     block boundary t0 + b·block length — the same rule as the default swaps. The gas block then holds exactly the
     injections between its edges, and with 2 h default swaps each 4 h block takes two whole liquid windows. */
  function blockEdges(sch) {
    var e = [sch.t0];
    for (var b = 1; b < sch.nBlocks; b++) {
      var B = sch.t0 + b * sch.blockS * 1000, a = null, n = null;
      sch.injections.forEach(function (j) { if (j.ms <= B) a = j; else if (!n) n = j; });
      e.push(a && n ? Math.floor((a.ms + n.ms) / 2 / 1000) * 1000 : B);
    }
    e.push(sch.tEnd);
    return e;
  }
  function overlapW(sch, wins, b) {
    var E = blockEdges(sch), bs = E[b], be = E[b + 1], d = be - bs;
    return wins.map(function (w) { return { w: w.w, f: Math.max(0, Math.min(be, w.endMs) - Math.max(bs, w.startMs)) / d }; }).filter(function (x) { return x.f > 1e-12; });
  }
  function stabilityCheck(st, sch, res, blocks, wins) {
    var thr = pnum(st.h2Thresh); if (!isFinite(thr)) thr = 5;
    var withE = blocks.filter(function (b) { return isFinite(b.Eb.m); });
    var o = { thr: thr, basis: cond(st).basis, first: withE[0] || null, last: withE.length ? withE[withE.length - 1] : null };
    o.driftMV = withE.length >= 2 ? (o.last.Eb.m - o.first.Eb.m) * 1000 : NaN;
    var Es = res.filter(function (r) { return r.included && isFinite(r.Eb); }).map(function (r) { return r.Eb; });
    o.spreadMV = Es.length >= 2 ? (Math.max.apply(null, Es) - Math.min.apply(null, Es)) * 1000 : NaN;
    o.spreadKs = res.filter(function (r) { return r.included && isFinite(r.Eb); }).map(function (r) { return r.k; });
    var hasH2 = st.gasIds.indexOf("H2") > -1, h2b = blocks.filter(function (b) { return hasH2 && isFinite(b.fe.H2 && b.fe.H2.m); });
    var base = h2b.length ? h2b[0].fe.H2.m : NaN; o.h2Base = h2b.length ? h2b[0].b : null;
    o.blocks = blocks.map(function (b) {
      var h = hasH2 && b.fe.H2 ? b.fe.H2 : { m: NaN, sd: NaN, n: 0 }, d = h.m - base;
      var ov = overlapW(sch, wins, b.b), liq = 0, okL = ov.length > 0;
      ov.forEach(function (x) { var t = wins[x.w].tot; if (isFinite(t)) liq += t * x.f; else okL = false; });
      var lt = isEndSample(st) ? NaN : (okL ? liq : NaN); /* end-sample FE is over the whole run, not per block */
      return { b: b.b, tMid: b.tMid, n: b.n, nEx: b.nEx, E: b.Eb.m, dE: isFinite(b.Eb.m) && o.first ? (b.Eb.m - o.first.Eb.m) * 1000 : NaN,
        h2: h.m, h2sd: h.sd, dH2: d, flag: isFinite(d) && d > thr, gasC: b.carbon.m, liqTW: lt, ov: ov,
        carbonTot: isFinite(b.carbon.m) && isFinite(lt) ? b.carbon.m + lt : NaN, feTot: isFinite(b.tot.m) && isFinite(lt) ? b.tot.m + lt : NaN };
    });
    o.flagged = o.blocks.filter(function (b) { return b.flag; }).map(function (b) { return b.b; });
    var seq = o.blocks.filter(function (b) { return isFinite(b.h2); });
    o.h2Rising = seq.length >= 3 ? seq.every(function (b, i) { return i === 0 || b.h2 > seq[i - 1].h2; }) : null;
    o.salt = sch.events.filter(function (e) { return e.salt; }).map(function (e) { return e.label; });
    return o;
  }

  /* ---- Gamry .DTA (CP) parser: tab-separated table after a "CURVE…<TAB>TABLE" line,
     then a column-name row (Pt T Vf Im …) and a units row. Several CURVE tables are concatenated;
     if T restarts in a later table it is offset by the previous table's last T. ---- */
  function parseDTA(text) {
    var lines = String(text).split(/\r?\n/), out = { t: [], v: [], i: [], date: "", time: "", tables: 0, units: {} }, offset = 0;
    for (var x = 0; x < lines.length; x++) {
      var ln = lines[x], f0 = ln.split("\t");
      if (f0[0] === "DATE" && !out.date) out.date = (f0[2] || "").trim();
      if (f0[0] === "TIME" && !out.time) out.time = (f0[2] || "").trim();
      if (!/^CURVE\w*\tTABLE/i.test(ln)) continue;
      var hdr = (lines[x + 1] || "").split("\t").map(function (s) { return s.trim(); }), un = (lines[x + 2] || "").split("\t").map(function (s) { return s.trim(); });
      var iT = hdr.indexOf("T"), iV = hdr.indexOf("Vf"), iI = hdr.indexOf("Im");
      if (iT < 0 || iV < 0 || iI < 0) continue;
      out.units = { T: un[iT] || "s", Vf: un[iV] || "V vs. Ref.", Im: un[iI] || "A" };
      out.tables++;
      var first = true, last = out.t.length ? out.t[out.t.length - 1] : 0;
      for (var y = x + 3; y < lines.length; y++) {
        var row = lines[y]; if (!/^\s/.test(row) || !row.trim()) { if (row.trim()) break; else continue; }
        var c = row.split("\t"), t = pnum(c[iT]), v = pnum(c[iV]), i = pnum(c[iI]);
        if (!isFinite(t) || !isFinite(v) || !isFinite(i)) continue;
        if (first) { if (out.t.length && t < last) offset = last; first = false; }
        out.t.push(t + offset); out.v.push(v); out.i.push(i);
        x = y;
      }
    }
    out.n = out.t.length;
    if (!out.n) throw new Error("No CURVE table with T, Vf and Im columns found in this file.");
    return out;
  }
  /* min/max decimation for display (full data kept for export) */
  function downsample(t, y, maxPts) {
    var n = t.length; maxPts = maxPts || 1200;
    if (n <= maxPts) return t.map(function (v, k) { return [v, y[k]]; });
    var buckets = Math.floor(maxPts / 2), size = n / buckets, out = [];
    for (var b = 0; b < buckets; b++) {
      var s = Math.floor(b * size), e = Math.min(n, Math.floor((b + 1) * size)), lo = s, hi = s;
      for (var k = s; k < e; k++) { if (y[k] < y[lo]) lo = k; if (y[k] > y[hi]) hi = k; }
      if (lo < hi) { out.push([t[lo], y[lo]]); out.push([t[hi], y[hi]]); } else if (lo > hi) { out.push([t[hi], y[hi]]); out.push([t[lo], y[lo]]); } else out.push([t[lo], y[lo]]);
    }
    return out;
  }

  /* ---- everything at once ---- */
  function computeAll(st, dta) {
    var sch = buildSchedule(st), c = cond(st);
    if (!sch.ok) return { st: st, sch: sch, c: c, res: [], blocks: [], wins: [], chk: null, dta: dta || null };
    var res = computeInjections(st, sch, c), blocks = blockStats(st, sch, res), wins = isSample(st) ? liquidSamples(st, sch, c) : liquidWindows(st, sch, c);
    return { st: st, sch: sch, c: c, res: res, blocks: blocks, wins: wins, chk: stabilityCheck(st, sch, res, blocks, wins), dta: dta || null };
  }

  /* ---- backup format ---- */
  var BACKUP = "fecalc-stability-backup";
  function backupJSON(list, ver) { return JSON.stringify({ format: BACKUP, version: 1, exportedAt: new Date().toISOString(), appVersion: ver || "", runs: list }, null, 2); }
  function parseBackup(text) {
    var o = JSON.parse(text), arr = Array.isArray(o) ? o : o && (o.runs || o.experiments);
    if (!Array.isArray(arr)) throw new Error("Not a stability-test backup file.");
    return arr.filter(function (r) { return r && r.id && r.state && r.state.swaps; });
  }

  /* ===== Origin-ready workbook (ExcelJS) =====
     Flat sheets, one header row (name + units), no merged cells, header frozen; formulas carry cached results
     so Origin (which reads cached values) and Excel (recalculates on load) agree. Style follows app.js export. */
  var XS = { navy: "FF14213D", grey: "FFE9ECEF", yellow: "FFFFF6CC", orange: "FFFDE8D0", red: "FFFDE2E1", white: "FFFFFFFF", thin: { style: "thin", color: { argb: "FFB8BEC6" } } };
  function xfill(a) { return { type: "pattern", pattern: "solid", fgColor: { argb: a } }; }
  function xbox() { return { top: XS.thin, left: XS.thin, bottom: XS.thin, right: XS.thin }; }
  function colL(i) { var s = ""; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function fin(v) { return typeof v === "number" ? (isFinite(v) ? v : null) : v; }
  function Fm(f, v) { v = fin(v); return v == null || v === "" ? { formula: f } : { formula: f, result: v }; }
  function Sheet(wb, name) {
    var ws = wb.addWorksheet(name, { views: [{ state: "frozen", xSplit: 0, ySplit: 1 }] }), cols = [];
    return {
      ws: ws, cols: cols,
      col: function (h, fmt, w) { cols.push({ h: h, fmt: fmt || "General", w: w }); return colL(cols.length - 1); },
      gap: function () { cols.push({ h: null, gap: true, w: 3 }); return colL(cols.length - 1); },
      idx: function (h) { for (var i = 0; i < cols.length; i++) if (cols[i].h === h) return colL(i); return null; },
      set: function (a1, v) { var c = ws.getCell(a1); c.value = v == null ? null : (typeof v === "number" && !isFinite(v) ? null : v); return c; },
      finish: function (maxRowByCol) {
        cols.forEach(function (c, i) {
          var L = colL(i), hc = ws.getCell(L + "1"); ws.getColumn(i + 1).width = c.w || Math.min(26, Math.max(10, String(c.h || "").length * 0.6 + 3));
          if (c.gap) return;
          hc.value = c.h; hc.font = { name: "Calibri", size: 10, bold: true }; hc.fill = xfill(XS.grey); hc.border = xbox();
          hc.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
          var last = maxRowByCol && maxRowByCol[i] != null ? maxRowByCol[i] : ws.rowCount, big = last > 3000;
          for (var r = 2; r <= last; r++) {
            var x = ws.getCell(L + r); x.numFmt = c.fmt;
            if (!big) { x.font = { name: "Calibri", size: 10 }; x.border = xbox(); }
          }
        });
        ws.getRow(1).height = 45;
      }
    };
  }
  function buildWorkbook(EJ, M, opts) {
    opts = opts || {};
    var st = M.st, sch = M.sch, c = M.c, res = M.res, blocks = M.blocks, wins = M.wins, chk = M.chk, dta = M.dta;
    var gas = st.gasIds.map(P).filter(Boolean), liq = st.liqIds.map(P).filter(Boolean), ver = opts.version || "";
    var wb = new EJ.Workbook(); wb.creator = "FE Calculator " + ver + " — Stability test"; wb.calcProperties = { fullCalcOnLoad: true };
    var smp = isSample(st), cfg = sampCfg(st), evW = smp ? "liquid sample" : "swap", LSH = smp ? "Liquid_samples" : "Liquid_windows";
    var shE = Sheet(wb, "E_t"), shG = Sheet(wb, "GC_injections"), shB = Sheet(wb, "GC_block_avg"), shL = Sheet(wb, LSH),
      shS = Sheet(wb, "Stability_summary"), shC = Sheet(wb, "Schedule"), shM = Sheet(wb, "Meta_notes");
    var sampleTag = opts.sampleLabel || "";

    /* ---------- Meta_notes (built first: other sheets reference its cells) ---------- */
    shM.col("Parameter", "General", 34); shM.col("Value", "General", 30); shM.col("Unit", "General", 14); shM.col("Note", "General", 90);
    var mrow = {}, mr = 2;
    function meta(key, label, val, unit, note, fmt) {
      mrow[key] = mr;
      shM.set("A" + mr, label); var cell = shM.set("B" + mr, val); shM.set("C" + mr, unit || ""); shM.set("D" + mr, note || "");
      if (fmt) cell.numFmt = fmt;
      if (opts.inputKeys && opts.inputKeys.indexOf(key) > -1) cell.fill = xfill(XS.yellow);
      mr++;
    }
    function MR(key) { return "Meta_notes!$B$" + mrow[key]; }
    var num = function (v) { var x = pnum(v); return isFinite(x) ? x : null; };
    if (sampleTag) meta("sample", "DATA LABEL", sampleTag, "", "Every number in this workbook is illustrative example data, not a measurement.");
    meta("name", "Run name", st.runName || "", "", "");
    meta("F", "Faraday constant F", F, "C mol^-1", "Same constant as the FE calculator (app.js).", "0.00000");
    meta("R", "Gas constant R", R, "J mol^-1 K^-1", "", "0.000000000");
    meta("I", "CP current |I|", num(st.I_mA), "mA", "Constant applied current magnitude (chronopotentiometry).", "0.000");
    meta("A", "Geometric area", num(st.area), "cm^2", "Exposed geometric area (not ECSA).", "0.000");
    meta("j", "|j| total", Fm(MR("I") + "/" + MR("A"), c.jtot), "mA cm^-2", "= |I| / A", "0.000");
    meta("flow", "CO2 flow", num(st.flow), "sccm (mL min^-1)", "Outlet flow assumed ≈ inlet CO2 flow.", "0.00");
    meta("T", "Gas T for flow", c.T, "K", st.gasRef === "custom" ? "Custom T" : "Standard reference (273.15 K)", "0.00");
    meta("P", "Gas P for flow", c.P, "Pa", st.gasRef === "custom" ? "Custom P" : "Standard reference (101325 Pa)", "0");
    meta("ndot", "Molar gas flow ṅ_gas", Fm(MR("P") + "*(" + MR("flow") + "*1E-6/60)/(" + MR("R") + "*" + MR("T") + ")", c.ndot), "mol s^-1", "ṅ_gas = P·(flow·1e-6/60)/(R·T)", "0.000E+00");
    meta("eref", "Reference electrode", c.refLabel, "", "");
    if (st.eref === "custom") {
      /* v1.9.1: custom E° can carry a minus-sign toggle; E° used is a live formula on the entered value and the sign flag */
      var e0ent = pnum(st.E0), e0neg = ES.neg(st.E0, st.E0neg, false);
      meta("E0ent", "E°ref entered (custom, V vs SHE)", isFinite(e0ent) ? e0ent : null, "V", "", "0.000");
      meta("E0neg", "Minus sign on custom E°ref (1/0)", isFinite(e0ent) ? (e0neg ? 1 : 0) : 0, "", "", "0");
      meta("E0", "E°ref (vs SHE)", Fm('IF(' + MR("E0ent") + '="","",IF(' + MR("E0neg") + '=1,-ABS(' + MR("E0ent") + '),' + MR("E0ent") + '))', isFinite(c.E0) ? c.E0 : ""), "V", "Custom: = entered, or −|entered| if the minus sign is applied.", "0.000");
    } else meta("E0", "E°ref (vs SHE)", isFinite(c.E0) ? c.E0 : null, "V", "", "0.000");
    meta("rhe", "E already vs RHE (1 = yes)", c.noPh ? 1 : 0, "", "", "0");
    meta("pH", "Electrolyte pH", num(st.pH), "", "Blank → no RHE conversion.", "0.00");
    meta("slope", "Nernst slope", c.slope, "V per pH", st.slopeMode === "nernst" ? "2.303·R·T/F" : "0.0591 V (25 °C)", "0.00000");
    meta("ir", "iR mode", c.ir === "manual" ? "Manual" : c.ir === "none" ? "None" : "CI", "", c.ir === "none" ? "None: no iR correction, E_corr = E as measured (uncompensated; Ru_unc not applied)." : c.ci ? "Current interrupt: compensated in real time by the potentiostat, E_corr = E (Ru_unc = 0)." : "Manual: E_corr = E + |I|·Ru_unc (cathodic).");
    meta("Eneg", "Minus sign on injection potentials (default)", st.Eneg ? 1 : 0, "", "1 = E = −|E_entered| unless an injection overrides it. 0 = use E_entered as typed. A minus typed in the entry also counts. See GC_injections “Minus sign applied”.", "0");
    meta("Ru", "Ru", num(st.Ru), "Ω", "", "0.00");
    meta("f", "% compensated during run", num(st.fComp), "%", "Capped at 95 %; 100 → no correction.", "0");
    meta("Ruu", "Ru_unc", Fm('IF(OR(' + MR("ir") + '="CI",' + MR("ir") + '="None"),0,IF(N(' + MR("f") + ')>=100,0,IF(' + MR("Ru") + '="","",' + MR("Ru") + '*(1-MIN(N(' + MR("f") + '),95)/100))))', c.RuUnc), "Ω", "Ru_unc = Ru·(1 − min(f,95)/100)", "0.000");
    meta("t0", "Run start (SGT)", fmtISO(sch.t0), "UTC+8", "All clock times in this workbook are Singapore time.");
    meta("t1", "First injection (SGT)", fmtISO(parseSGT(st.firstInj)), "UTC+8", "");
    meta("iv", "Injection interval", num(st.interval), "s", "t_k = t_first + (k − 1)·interval", "0.###");
    meta("bl", "Gas block length", num(st.blockH), "h", "block = floor((t_k − t0)/block length)", "0.##");
    meta("rl", "Run duration", num(st.runH), "h", "Run end = t0 + duration (" + fmtISO(sch.tEnd) + " SGT); injections up to the run end only (" + sch.injections.length + ").", "0.##");
    meta("liqMode", "Liquid mode", smp ? (isEndSample(st) ? "End sample" : "Sampling") : "Swap", "", smp ? (isEndSample(st) ? "One liquid sample at the run end from each sampled chamber; V = V0, N = c_end·V0, FE = n·F·N/Q_total (see Liquid_samples)." : "Liquid samples (v_s per sampled chamber) withdrawn for headspace GC (HSGC); the electrolyte stays in the cell, so liquid products accumulate (see Liquid_samples).") : "Electrolyte swapped at each event; liquid FE per swap-to-swap window (see Liquid_windows).");
    meta("liqH", "Liquid sampling interval", num(st.liqH), "h", (smp ? "Default sample times" : "Default swaps") + ": for each nominal mark t0 + k·interval (k = 1 … run/interval − 1), the midpoint of the GC gap containing the mark; " + (smp ? "last sample" : "final collection") + " at the run end. " + (smp ? sch.events.length + " samples (" + (sch.events.length - 1) + " mid-run + final)." : sch.events.filter(function (e) { return e.type === "swap"; }).length + " swaps + final = " + sch.windows.length + " liquid windows."), "0.##");
    if (smp) {
      meta("sampW", "Catholyte (WE) sampled (1 = yes)", cfg.we ? 1 : 0, "", "Chambers sampled: " + (cfg.ch === "both" ? "both" : cfg.ch === "we" ? "catholyte (WE) only" : "anolyte (CE) only") + ". An unsampled chamber is not counted in N_k.", "0");
      meta("sampC", "Anolyte (CE) sampled (1 = yes)", cfg.ce ? 1 : 0, "", "", "0");
      meta("V0w", "Initial catholyte volume V0,WE", isFinite(cfg.V0w) ? cfg.V0w : null, "mL", "Volume at t0.", "0.00");
      meta("V0c", "Initial anolyte volume V0,CE", isFinite(cfg.V0c) ? cfg.V0c : null, "mL", "Volume at t0.", "0.00");
      if (!isEndSample(st)) {
        meta("vsW", "Sample volume v_s,WE", isFinite(cfg.vsW) ? cfg.vsW : null, "mL", "Withdrawn from the catholyte at each sample.", "0.000");
        meta("vsC", "Sample volume v_s,CE", isFinite(cfg.vsC) ? cfg.vsC : null, "mL", "Withdrawn from the anolyte at each sample.", "0.000");
      }
      meta("vMin", "Minimum chamber volume (warning)", num(st.vMin), "mL", "Warn when a chamber would drop below this before the last sample.", "0.0");
      if (!isEndSample(st)) {
        meta("skipN", "Samples marked not taken", sch.events.filter(function (e) { return e.skip; }).map(function (e) { return e.label; }).join(", ") || "none", "", "Not withdrawn; left out of Liquid_samples and of the mass balance (V_k counts only samples taken).");
        meta("rep", "Withdrawn volume replaced with fresh electrolyte (1 = yes)", cfg.rep ? 1 : 0, "", cfg.rep ? "V_k = V0 for every sample." : "No replacement: V_k = V0 − (k − 1)·v_s.", "0");
      }
    }
    meta("exFirst", "Exclude first injection after each " + evW, st.exFirst === false ? "No" : "Yes", "", "Default exclusions per gas block: " + (sch.exPerBlock || []).map(function (n, i) { return "B" + (i + 1) + " " + n; }).join(", ") + ". Manual per-injection overrides apply on top.");
    meta("guard", (smp ? "Sample" : "Swap") + "–injection guard", sch.guard, "s", (smp ? "Samples" : "Swaps") + " closer than this to an injection are flagged.", "0");
    meta("thr", "H2 FE warning threshold", num(st.h2Thresh), "percentage points", "Flag a block when FE_H2 exceeds the first block with data by more than this.", "0.0");
    gas.concat(liq).forEach(function (p) { meta("n_" + p.id, "n_e " + prodDisplay(p), p.n, "e^-", p.user ? "User compound (v1.8.0): n entered by the user" + (p.formula ? "; formula " + p.formula : "") + "; " + p.phase + " product" : "Ne = 4C + H − 2O of " + p.formula + " (neutral product from CO2), computed from the formula; " + p.phase + " product", "0"); });
    var notes = [
      ["Gas FE", "FE_i (%) = n_i·F·(ppm_i·1e-6)·ṅ_gas / |I| ·100. A blank ppm means not measured and stays blank (enter 0 for not detected); totals sum the entered products."],
      ["Partial j", "j_i (mA cm^-2) = FE_i/100 · |I|/A"],
      ["Potential", "E is the potential at the injection, after any minus-sign option (E = −|E_entered| when the sign is on, else E_entered as typed). E_corr = E (CI or none) or E + |I|·Ru_unc (manual);  E_RHE = E_corr + E°ref + slope·pH"],
      ["Blocks", "Block averages = arithmetic mean and sample SD (n − 1) over included injections. Included = has GC data and not excluded. " + (smp ? "Setting “Exclude first injection after each liquid sample” (default off in sampling mode: a syringe sample does not disturb the gas flow the way a swap does) is " + (st.exFirst === false ? "off" : "on") + "; see GC_block_avg “n excluded”." : "The first injection after each electrolyte swap is excluded by default (setting “Exclude first injection after each swap”; see GC_block_avg “n excluded”).") + " Block formulas reference the rows included at export; re-export from the app after changing exclusions."]
    ].concat(smp && isEndSample(st) ? [
      ["Liquid sampling", "One liquid sample is taken from each sampled chamber at the end of the run for headspace GC. No mid-run withdrawals."],
      ["Volume", "V = V0, the initial chamber volume. Nothing is removed during the run, so the volume at the end sample is V0. Evaporation and crossover of volume are not modelled."],
      ["Mass balance", "Moles of product at the end, per chamber: N_end = c_end·V0. Total N = N_WE + N_CE over the sampled chambers. In μmol: c (μM) × V (mL) × 1e-3. A blank c means not measured and stays blank (enter 0 for not detected); a blank c in the other chamber of a product entered in one chamber counts as 0. Totals sum the products with values. Product lost to the gas stream (volatile species stripped by the CO2 flow) is not counted."],
      ["Charge", "Q_total (charge from t0 to the end sample) = |Q_cum measured| when entered (e.g. read in Gamry Echem Analyst up to elapsed_s; sign ignored), else |I|·(t_end − t0) with t_0 = run start (logged end-sample time when logged, else planned). elapsed_s = seconds from t0."],
      ["Liquid FE", "FE (%) = n·F·N·1e-6/Q_total·100, over the whole run. There is no interval liquid FE (only one sample). Partial j (mA cm^-2) = FE/100·|I|/A."],
      ["Liquid FE on blocks", "Stability_summary does not assign the whole-run liquid FE to individual gas blocks (that would treat a run-average as a per-block value)."]
    ] : smp ? [
      ["Liquid sampling", "A liquid sample of v_s (mL) is withdrawn from each sampled chamber for headspace GC at every sample time; the rest of the electrolyte stays in the cell, so liquid products ACCUMULATE over the run. Sample k = 1…K (sample K = final, at the run end)."],
      ["Volume", "V_k = volume in the chamber just before sample k is drawn. No replacement: V_k = V0 − (k − 1)·v_s. Replacement with fresh electrolyte: V_k = V0. Evaporation and crossover of volume are not modelled."],
      ["Mass balance", "Moles of product made up to sample k, per chamber: N_k = c_k·V_k + Σ_{j<k} c_j·v_s  (what is in the chamber now + what earlier samples removed). In μmol: c (μM) × V (mL) × 1e-3. With replacement the removed term is identical: the fresh electrolyte brings no product, it only dilutes, and that dilution is already in the measured c_k (c_k·V0 is the amount left in the chamber). Total N_k = N_k,WE + N_k,CE over the sampled chambers. A blank c means not measured and stays blank (enter 0 for not detected); a blank c in the other chamber of a product entered in one chamber counts as 0. If a product was not measured in an earlier sample, its removed amount is unknown and its later N_k are left blank. Totals sum the products with values. Product lost to the gas stream (volatile species stripped by the CO2 flow) is not counted."],
      ["Charge", "Q_k (cumulative charge from t0 to sample k) = |Q_cum measured| when entered (e.g. read in Gamry Echem Analyst up to elapsed_s; sign ignored), else Q_{k−1} + |I|·(t_k − t_{k−1}) with t_0 = run start (logged sample times when logged, else planned). Interval charge = Q_k − Q_{k−1}. elapsed_s = seconds from t0."],
      ["Liquid FE", "Cumulative FE_k (%) = n·F·N_k·1e-6/Q_k·100 (average since t0). Interval FE_k (%) = n·F·(N_k − N_{k−1})·1e-6/(Q_k − Q_{k−1})·100 with N_0 = 0, Q_0 = 0 (FE during the interval ending at sample k). Interval partial j (mA cm^-2) = interval FE/100·|I|/A."],
      ["Liquid FE on blocks", "Stability_summary liquid FE per block = Σ_k interval FE_k × (overlap of interval k with the block)/(block duration). Block edges are the midpoints of the GC gaps containing the nominal block boundaries (same rule as the default sample times), so with 2 h sampling each 4 h block takes exactly two whole intervals. Valid because |I| is constant (charge ∝ time); blank if any overlapping interval has no liquid data."]
    ] : [
      ["Liquid FE", "FE_i (%) = n_i·F·(c_WE·1e-6·V_WE·1e-3 + c_CE·1e-6·V_CE·1e-3)/Q ·100; Q = |I|·Δt from the actual swap-to-swap times unless a measured Q is entered. c_WE = catholyte, c_CE = anolyte; volumes as measured at each swap."],
      ["Liquid FE on blocks", "Stability_summary liquid FE per block = Σ_w FE_liq,w × (overlap of window w with the block)/(block duration). Block edges for this share are the midpoints of the GC gaps containing the nominal block boundaries (same rule as the default swaps), so with 2 h default swaps each 4 h block takes exactly two whole windows. Valid because |I| is constant (charge ∝ time); blank if any overlapping window has no liquid data."]
    ]).concat([
      ["E drift", "E drift = mean E of the last block with data − mean E of the first block with data (mV). Spread = max − min of included injection E (mV). Uses E_RHE if pH is known, else E_corr vs reference."],
      ["Stability claim", "Under chronopotentiometry a flat E alone does not prove stability: the potentiostat holds the current, so a degrading cathode (flooding, salt precipitation, catalyst restructuring) can keep a near-constant E while selectivity shifts towards H2. The stability claim rests on the E drift together with the H2 FE trend and the carbon-product FE trend (gas + liquid) across blocks, plus the GDE-back observations at each " + evW + "."],
      ["E vs t", "E_t holds the potential at each injection (live during the run)" + (dta ? " and the full Gamry .DTA CP trace (" + dta.n + " points, values not formulas)." : "; no Gamry .DTA trace was loaded.")],
      ["Storage", "Generated offline in the FE calculator; data stays on the device."]
    ]);
    if (dta) notes.push(["DTA", "DTA T is taken as elapsed time from the run start (T = 0 at " + fmtISO(sch.t0) + " SGT). File DATE/TIME labels: " + (dta.date || "?") + " " + (dta.time || "?") + "."]);
    notes.forEach(function (n) { mrow["note_" + n[0]] = mr; shM.set("A" + mr, n[0]); shM.set("D" + mr, n[1]); mr++; });

    /* ---------- GC_injections ---------- */
    var G = {};
    G.k = shG.col("Injection #", "0", 11); G.b = shG.col("Block", "0", 8); G.clk = shG.col("Clock (SGT)", "@", 20); G.ts = shG.col("t (s)", "0", 10); G.th = shG.col("t (h)", "0.000", 9);
    G.inc = shG.col("Included (1/0)", "0", 10); G.st = shG.col("Status", "@", 20); G.has = shG.col("Has GC data (1/0)", "0", 10);
    G.Eent = shG.col("E entered (V)", "0.000", 11); G.Eneg = shG.col("Minus sign applied (1/0)", "0", 10); G.E = shG.col("E (V vs ref)", "0.000", 11); G.Ec = shG.col("E_corr (V vs ref)", "0.000", 12); G.Er = shG.col("E_RHE (V)", "0.000", 11);
    G.fe = {}; gas.forEach(function (p) { G.fe[p.id] = shG.col("FE " + prodDisplay(p) + " (%)", "0.00"); });
    G.tot = shG.col("FE total gas (%)", "0.00"); G.cb = shG.col("FE gas carbon products (%)", "0.00");
    G.j = {}; gas.forEach(function (p) { G.j[p.id] = shG.col("j " + prodDisplay(p) + " (mA cm^-2)", "0.000"); });
    G.ppm = {}; gas.forEach(function (p) { G.ppm[p.id] = shG.col("ppm " + prodDisplay(p) + " (ppm)", "0"); });
    var feCols = gas.map(function (p) { return G.fe[p.id]; }), rowOf = {};
    res.forEach(function (r, i) {
      var n = i + 2, rec = (st.inj || {})[r.k] || {}; rowOf[r.k] = n;
      shG.set(G.k + n, r.k); shG.set(G.b + n, r.block + 1); shG.set(G.clk + n, fmtISO(r.ms)); shG.set(G.ts + n, Math.round(r.el * 1000) / 1000);
      shG.set(G.th + n, Fm(G.ts + n + "/3600", r.el / 3600)); shG.set(G.inc + n, r.included ? 1 : 0); shG.set(G.st + n, r.reason || "included"); shG.set(G.has + n, r.has ? 1 : 0);
      shG.set(G.Eent + n, isFinite(r.Eent) ? r.Eent : null);
      shG.set(G.Eneg + n, isFinite(r.Eent) ? (r.Eneg ? 1 : 0) : null);
      shG.set(G.E + n, Fm('IF(' + G.Eent + n + '="","",IF(' + G.Eneg + n + "=1,-ABS(" + G.Eent + n + ")," + G.Eent + n + "))", isFinite(r.E) ? r.E : ""));
      shG.set(G.Ec + n, Fm('IF(OR(' + G.E + n + '="",' + MR("Ruu") + '=""),"",' + G.E + n + "+" + MR("I") + "/1000*" + MR("Ruu") + ")", r.Ec));
      shG.set(G.Er + n, Fm('IF(' + G.Ec + n + '="","",IF(' + MR("rhe") + "=1," + G.Ec + n + ',IF(' + MR("pH") + '="","",' + G.Ec + n + "+" + MR("E0") + "+" + MR("slope") + "*" + MR("pH") + ")))", r.Er));
      gas.forEach(function (p) {
        shG.set(G.fe[p.id] + n, Fm("IF(OR($" + G.has + n + '=0,' + G.ppm[p.id] + n + '=""),"",' + MR("n_" + p.id) + "*" + MR("F") + "*" + G.ppm[p.id] + n + "*1E-6*" + MR("ndot") + "/(" + MR("I") + "/1000)*100)", r.has && isFinite(r.fe[p.id]) ? r.fe[p.id] : ""));
        shG.set(G.j[p.id] + n, Fm("IF(OR($" + G.has + n + '=0,' + G.fe[p.id] + n + '=""),"",' + G.fe[p.id] + n + "/100*" + MR("j") + ")", r.has && isFinite(r.j[p.id]) ? r.j[p.id] : ""));
        var pv = pnum(rec.ppm && rec.ppm[p.id]); shG.set(G.ppm[p.id] + n, isFinite(pv) ? pv : null);
      });
      shG.set(G.tot + n, Fm("IF($" + G.has + n + '=0,"",SUM(' + feCols[0] + n + ":" + feCols[feCols.length - 1] + n + "))", r.has ? r.feTot : ""));
      var cParts = gas.filter(function (p) { return isCarbon(p.id); }).map(function (p) { return G.fe[p.id] + n; });
      shG.set(G.cb + n, Fm("IF($" + G.has + n + '=0,"",' + (cParts.length ? "SUM(" + cParts.join(",") + ")" : "0") + ")", r.has ? r.feC : ""));
      if (r.ex || !r.has) [G.st].forEach(function (L) { shG.ws.getCell(L + n).font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF9A3412" } }; });
    });
    shG.finish(); shG.ws.views = [{ state: "frozen", xSplit: 1, ySplit: 1 }];
    res.forEach(function (r, i) { if (r.ex) shG.ws.getCell(G.st + (i + 2)).font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF9A3412" } }; });

    /* ---------- GC_block_avg ---------- */
    function refs(col, ks) { return ks.map(function (k) { return "GC_injections!" + col + rowOf[k]; }).join(","); }
    function avg(col, ks, v) { return ks.length ? Fm("IFERROR(AVERAGE(" + refs(col, ks) + '),"")', v) : null; }
    function sd(col, ks, v) { return ks.length ? Fm("IFERROR(STDEV(" + refs(col, ks) + '),"")', ks.length > 1 ? v : "") : null; }
    var B = {};
    B.b = shB.col("Block", "0", 8); B.mid = shB.col("t_mid block (h)", "0.00", 10); B.s = shB.col("t_start (h)", "0.00", 9); B.e = shB.col("t_end (h)", "0.00", 9);
    B.kr = shB.col("Injections in block", "@", 12); B.n = shB.col("n included", "0", 9); B.nx = shB.col("n excluded", "0", 9);
    B.Ec = shB.col("E_corr mean (V vs ref)", "0.000"); B.Ecs = shB.col("E_corr SD (V)", "0.000"); B.Er = shB.col("E_RHE mean (V)", "0.000"); B.Ers = shB.col("E_RHE SD (V)", "0.000");
    B.fe = {}; B.fes = {}; gas.forEach(function (p) { B.fe[p.id] = shB.col("FE " + prodDisplay(p) + " mean (%)", "0.00"); B.fes[p.id] = shB.col("FE " + prodDisplay(p) + " SD (%)", "0.00"); });
    B.tot = shB.col("FE total gas mean (%)", "0.00"); B.tots = shB.col("FE total gas SD (%)", "0.00");
    B.cb = shB.col("FE gas carbon mean (%)", "0.00"); B.cbs = shB.col("FE gas carbon SD (%)", "0.00");
    B.j = {}; B.js = {}; gas.forEach(function (p) { B.j[p.id] = shB.col("j " + prodDisplay(p) + " mean (mA cm^-2)", "0.000"); B.js[p.id] = shB.col("j " + prodDisplay(p) + " SD (mA cm^-2)", "0.000"); });
    blocks.forEach(function (b, i) {
      var n = i + 2, ks = b.ks;
      shB.set(B.b + n, b.b + 1); shB.set(B.s + n, b.tStart); shB.set(B.e + n, b.tEnd); shB.set(B.mid + n, Fm("(" + B.s + n + "+" + B.e + n + ")/2", b.tMid));
      shB.set(B.nx + n, b.nEx); shB.set(B.kr + n, b.kFirst ? b.kFirst + "–" + b.kLast : ""); shB.set(B.n + n, ks.length ? Fm("COUNT(" + refs(G.tot, ks) + ")", ks.length) : 0);
      shB.set(B.Ec + n, avg(G.Ec, ks, b.Ec.m)); shB.set(B.Ecs + n, sd(G.Ec, ks, b.Ec.sd)); shB.set(B.Er + n, avg(G.Er, ks, b.Er.m)); shB.set(B.Ers + n, sd(G.Er, ks, b.Er.sd));
      gas.forEach(function (p) {
        shB.set(B.fe[p.id] + n, avg(G.fe[p.id], ks, b.fe[p.id].m)); shB.set(B.fes[p.id] + n, sd(G.fe[p.id], ks, b.fe[p.id].sd));
        shB.set(B.j[p.id] + n, avg(G.j[p.id], ks, b.j[p.id].m)); shB.set(B.js[p.id] + n, sd(G.j[p.id], ks, b.j[p.id].sd));
      });
      shB.set(B.tot + n, avg(G.tot, ks, b.tot.m)); shB.set(B.tots + n, sd(G.tot, ks, b.tot.sd)); shB.set(B.cb + n, avg(G.cb, ks, b.carbon.m)); shB.set(B.cbs + n, sd(G.cb, ks, b.carbon.sd));
    });
    shB.finish();

    /* ---------- Liquid_windows (swap mode) / Liquid_samples (sampling mode) ---------- */
    var L = {}, lRow = {};
    if (smp) buildSamplesSheet(); else {
    L.w = shL.col("Window", "0", 8); L.s = shL.col("Start (SGT)", "@", 20); L.e = shL.col("End (SGT)", "@", 20); L.ev = shL.col("Ends at", "@", 15);
    L.ts = shL.col("t_start (h)", "0.000", 9); L.te = shL.col("t_end (h)", "0.000", 9); L.tm = shL.col("t_mid (h)", "0.000", 9); L.dt = shL.col("Δt (s)", "0", 9);
    L.I = shL.col("|I| (mA)", "0.000", 9); L.Qc = shL.col("Q = |I|·Δt (C)", "0.00", 11); L.Qm = shL.col("Q measured (C)", "0.00", 11); L.Q = shL.col("Q used (C)", "0.00", 10);
    L.Vw = shL.col("V catholyte WE (mL)", "0.00", 11); L.Vc = shL.col("V anolyte CE (mL)", "0.00", 11);
    L.fe = {}; liq.forEach(function (p) { L.fe[p.id] = shL.col("FE " + prodDisplay(p) + " (%)", "0.00"); });
    L.tot = shL.col("FE total liquid (%)", "0.00");
    L.cw = {}; L.cc = {}; liq.forEach(function (p) { L.cw[p.id] = shL.col("c " + prodDisplay(p) + " catholyte WE (μM)", "0.0"); L.cc[p.id] = shL.col("c " + prodDisplay(p) + " anolyte CE (μM)", "0.0"); });
    wins.forEach(function (w, i) {
      var n = i + 2, ev = sch.events[i]; lRow[w.w] = n;
      shL.set(L.w + n, w.w + 1); shL.set(L.s + n, fmtISO(w.startMs)); shL.set(L.e + n, fmtISO(w.endMs)); shL.set(L.ev + n, ev ? ev.label + (ev.logged ? " (logged)" : " (planned)") : "");
      shL.set(L.ts + n, w.tStart); shL.set(L.te + n, w.tEnd); shL.set(L.tm + n, Fm("(" + L.ts + n + "+" + L.te + n + ")/2", w.tMid)); shL.set(L.dt + n, Math.round(w.dt * 1000) / 1000);
      shL.set(L.I + n, Fm(MR("I"), c.I_mA)); shL.set(L.Qc + n, Fm(L.I + n + "/1000*" + L.dt + n, w.Qcalc)); shL.set(L.Qm + n, w.Qm > 0 ? w.Qm : null);
      shL.set(L.Q + n, Fm("IF(N(" + L.Qm + n + ")>0," + L.Qm + n + "," + L.Qc + n + ")", w.Q));
      shL.set(L.Vw + n, isFinite(w.Vw) ? w.Vw : null); shL.set(L.Vc + n, isFinite(w.Vc) ? w.Vc : null);
      liq.forEach(function (p) {
        var cw = L.cw[p.id] + n, cc = L.cc[p.id] + n, cv = w.c[p.id] || {};
        shL.set(cw, isFinite(cv.we) ? cv.we : null); shL.set(cc, isFinite(cv.ce) ? cv.ce : null);
        shL.set(L.fe[p.id] + n, Fm('IF(AND(' + cw + '="",' + cc + '=""),"",IF(OR(' + L.Vw + n + '="",' + L.Vc + n + '=""),"",' + MR("n_" + p.id) + "*" + MR("F") + "*(N(" + cw + ")*1E-6*" + L.Vw + n + "*1E-3+N(" + cc + ")*1E-6*" + L.Vc + n + "*1E-3)/" + L.Q + n + "*100))", w.fe[p.id] != null ? w.fe[p.id] : ""));
      });
      var fl = liq.map(function (p) { return L.fe[p.id] + n; });
      shL.set(L.tot + n, fl.length ? Fm("IF(COUNT(" + fl.join(",") + ')=0,"",SUM(' + fl.join(",") + "))", w.tot) : null);
    });
    shL.finish(); shL.ws.views = [{ state: "frozen", xSplit: 1, ySplit: 1 }];
    }
    function buildEndSampleSheet() {
      /* one row: the end sample. V = V0, N = c·V0, FE = n·F·N/Q_total. No interval FE, no removed term. */
      L.k = shL.col("Sample #", "0", 9); L.ev = shL.col("Sample", "@", 22); L.clk = shL.col("Clock (SGT)", "@", 20);
      L.ep = shL.col("elapsed_s planned from t0 (s)", "0", 11); L.ea = shL.col("elapsed_s logged from t0 (s)", "0", 11); L.ts = shL.col("elapsed_s used (s)", "0", 11); L.th = shL.col("t (h)", "0.000", 9);
      L.I = shL.col("|I| (mA)", "0.000", 9); L.Qc = shL.col("Q = |I|·t (C)", "0.00", 11); L.Qm = shL.col("Q_cum measured from t0, |Q| (C)", "0.00", 12);
      L.Qk = shL.col("Q_total used (C)", "0.00", 11);
      L.Vw = shL.col("V catholyte WE V0 (mL)", "0.000", 12); L.Vc = shL.col("V anolyte CE V0 (mL)", "0.000", 12); L.has = shL.col("Has data (1/0)", "0", 9);
      L.fc = {}; liq.forEach(function (p) { L.fc[p.id] = shL.col("FE " + prodDisplay(p) + " (%)", "0.00"); }); L.tc = shL.col("FE total liquid (%)", "0.00");
      L.j = {}; liq.forEach(function (p) { L.j[p.id] = shL.col("j " + prodDisplay(p) + " (mA cm^-2)", "0.000"); });
      L.cw = {}; L.cc = {}; L.Nw = {}; L.Nc = {}; L.Nt = {};
      liq.forEach(function (p) { var d = prodDisplay(p);
        L.cw[p.id] = shL.col("c " + d + " catholyte WE (μM)", "0.0"); L.cc[p.id] = shL.col("c " + d + " anolyte CE (μM)", "0.0");
        L.Nw[p.id] = shL.col("N " + d + " WE (μmol)", "0.0000"); L.Nc[p.id] = shL.col("N " + d + " CE (μmol)", "0.0000"); L.Nt[p.id] = shL.col("N " + d + " total (μmol)", "0.0000"); });
      function v(x) { return isFinite(x) ? x : ""; }
      wins.filter(function (w) { return !w.skip; }).forEach(function (w, i) {
        var n = i + 2; lRow[w.w] = n;
        shL.set(L.k + n, w.k); shL.set(L.ev + n, w.label + (w.logged ? " (logged)" : " (planned)")); shL.set(L.clk + n, fmtISO(w.ms));
        shL.set(L.ep + n, isFinite(w.elPlan) ? Math.round(w.elPlan * 1000) / 1000 : null); shL.set(L.ea + n, isFinite(w.elAct) ? Math.round(w.elAct * 1000) / 1000 : null);
        shL.set(L.ts + n, Fm('IF(' + L.ea + n + '="",' + L.ep + n + "," + L.ea + n + ")", Math.round(w.elS * 1000) / 1000)); shL.set(L.th + n, Fm(L.ts + n + "/3600", w.tH));
        shL.set(L.I + n, Fm(MR("I"), c.I_mA));
        shL.set(L.Qc + n, Fm(L.I + n + "/1000*" + L.ts + n, isFinite(w.Qcalc) ? w.Qcalc : w.Qcum)); shL.set(L.Qm + n, isFinite(w.QcmRaw) ? w.QcmRaw : null);
        shL.set(L.Qk + n, Fm("IF(N(" + L.Qm + n + ")<>0,ABS(" + L.Qm + n + ")," + L.Qc + n + ")", w.Qcum));
        shL.set(L.Vw + n, Fm("IF(" + MR("sampW") + '=0,"",' + MR("V0w") + ")", w.Vw));
        shL.set(L.Vc + n, Fm("IF(" + MR("sampC") + '=0,"",' + MR("V0c") + ")", w.Vc));
        shL.set(L.has + n, w.has ? 1 : 0);
        liq.forEach(function (p) {
          var id = p.id, cv = w.c[id] || {}, cw = L.cw[id], cc = L.cc[id], Nw = L.Nw[id], Nc = L.Nc[id], Nt = L.Nt[id], nn = MR("n_" + id);
          function HP(r) { return "OR(AND(" + MR("sampW") + "=1," + cw + r + '<>""),AND(' + MR("sampC") + "=1," + cc + r + '<>""))'; }
          shL.set(cw + n, isFinite(cv.we) ? cv.we : null); shL.set(cc + n, isFinite(cv.ce) ? cv.ce : null);
          shL.set(Nw + n, Fm('IF(NOT(' + HP(n) + '),"",N(' + cw + n + ")*" + L.Vw + n + "*1E-3)", v(w.N[id].we)));
          shL.set(Nc + n, Fm('IF(NOT(' + HP(n) + '),"",N(' + cc + n + ")*" + L.Vc + n + "*1E-3)", v(w.N[id].ce)));
          shL.set(Nt + n, Fm('IF(OR(AND(' + MR("sampW") + '=1,' + Nw + n + '=""),AND(' + MR("sampC") + '=1,' + Nc + n + '=""),NOT(' + HP(n) + ')),"",IF(' + MR("sampW") + "=1," + Nw + n + ",0)+IF(" + MR("sampC") + "=1," + Nc + n + ",0))", v(w.N[id].tot)));
          shL.set(L.fc[id] + n, Fm('IF(OR(' + Nt + n + '="",N(' + L.Qk + n + ')<=0),"",' + nn + "*" + MR("F") + "*" + Nt + n + "*1E-6/" + L.Qk + n + "*100)", v(w.feCum[id])));
          shL.set(L.j[id] + n, Fm('IF(' + L.fc[id] + n + '="","",' + L.fc[id] + n + "/100*" + MR("j") + ")", v(w.j[id])));
        });
        var fc = liq.map(function (p) { return L.fc[p.id] + n; });
        shL.set(L.tc + n, fc.length ? Fm("IF(COUNT(" + fc.join(",") + ')=0,"",SUM(' + fc.join(",") + "))", v(w.totCum)) : null);
      });
      shL.finish(); shL.ws.views = [{ state: "frozen", xSplit: 2, ySplit: 1 }];
    }
    function buildSamplesSheet() {
      if (isEndSample(st)) { buildEndSampleSheet(); return; }
      /* one row per sample; every derived cell is a live formula on the inputs (t, Q measured, c) and Meta_notes */
      L.k = shL.col("Sample # k (taken)", "0", 9); L.ev = shL.col("Sample", "@", 16); L.clk = shL.col("Clock (SGT)", "@", 20);
      L.ep = shL.col("elapsed_s planned from t0 (s)", "0", 11); L.ea = shL.col("elapsed_s logged from t0 (s)", "0", 11); L.ts = shL.col("elapsed_s used (s)", "0", 11); L.th = shL.col("t (h)", "0.000", 9);
      L.dt = shL.col("Δt since previous sample (s)", "0", 11); L.I = shL.col("|I| (mA)", "0.000", 9); L.Qc = shL.col("Q interval = |I|·Δt (C)", "0.00", 11); L.Qm = shL.col("Q_cum measured from t0, |Q| (C)", "0.00", 12);
      L.Qk = shL.col("Q_cum used, Q_k (C)", "0.00", 11); L.Q = shL.col("Q interval = Q_k − Q_k−1 (C)", "0.00", 11);
      L.Vw = shL.col("V_k catholyte WE before sample (mL)", "0.000", 12); L.Vc = shL.col("V_k anolyte CE before sample (mL)", "0.000", 12); L.has = shL.col("Has data (1/0)", "0", 9);
      L.fc = {}; liq.forEach(function (p) { L.fc[p.id] = shL.col("FE cumulative " + prodDisplay(p) + " (%)", "0.00"); }); L.tc = shL.col("FE cumulative total liquid (%)", "0.00");
      L.fe = {}; liq.forEach(function (p) { L.fe[p.id] = shL.col("FE interval " + prodDisplay(p) + " (%)", "0.00"); }); L.tot = shL.col("FE interval total liquid (%)", "0.00");
      L.j = {}; liq.forEach(function (p) { L.j[p.id] = shL.col("j interval " + prodDisplay(p) + " (mA cm^-2)", "0.000"); });
      L.cw = {}; L.cc = {}; L.rw = {}; L.rc = {}; L.Nw = {}; L.Nc = {}; L.Nt = {};
      liq.forEach(function (p) { var d = prodDisplay(p);
        L.cw[p.id] = shL.col("c " + d + " catholyte WE (μM)", "0.0"); L.cc[p.id] = shL.col("c " + d + " anolyte CE (μM)", "0.0");
        L.rw[p.id] = shL.col("Removed so far " + d + " WE Σ c_j·v_s (μmol)", "0.0000"); L.rc[p.id] = shL.col("Removed so far " + d + " CE Σ c_j·v_s (μmol)", "0.0000");
        L.Nw[p.id] = shL.col("N_k " + d + " WE (μmol)", "0.0000"); L.Nc[p.id] = shL.col("N_k " + d + " CE (μmol)", "0.0000"); L.Nt[p.id] = shL.col("N_k " + d + " total (μmol)", "0.0000"); });
      function v(x) { return isFinite(x) ? x : ""; }
      wins.filter(function (w) { return !w.skip; }).forEach(function (w, i) {
        var n = i + 2, pv = n - 1; lRow[w.w] = n;
        shL.set(L.k + n, w.k); shL.set(L.ev + n, w.label + (w.logged ? " (logged)" : " (planned)")); shL.set(L.clk + n, fmtISO(w.ms));
        shL.set(L.ep + n, isFinite(w.elPlan) ? Math.round(w.elPlan * 1000) / 1000 : null); shL.set(L.ea + n, isFinite(w.elAct) ? Math.round(w.elAct * 1000) / 1000 : null);
        shL.set(L.ts + n, Fm('IF(' + L.ea + n + '="",' + L.ep + n + "," + L.ea + n + ")", Math.round(w.elS * 1000) / 1000)); shL.set(L.th + n, Fm(L.ts + n + "/3600", w.tH));
        shL.set(L.dt + n, Fm(i ? L.ts + n + "-" + L.ts + pv : L.ts + n, w.dt)); shL.set(L.I + n, Fm(MR("I"), c.I_mA));
        shL.set(L.Qc + n, Fm(L.I + n + "/1000*" + L.dt + n, w.Qcalc)); shL.set(L.Qm + n, isFinite(w.QcmRaw) ? w.QcmRaw : null);
        shL.set(L.Qk + n, Fm("IF(N(" + L.Qm + n + ")<>0,ABS(" + L.Qm + n + ")," + (i ? L.Qk + pv + "+" : "") + L.Qc + n + ")", w.Qcum));
        shL.set(L.Q + n, Fm(i ? L.Qk + n + "-" + L.Qk + pv : L.Qk + n, w.Q));
        shL.set(L.Vw + n, Fm("IF(OR(" + MR("rep") + "=1," + MR("sampW") + "=0)," + MR("V0w") + "," + MR("V0w") + "-(" + L.k + n + "-1)*" + MR("vsW") + ")", w.Vw));
        shL.set(L.Vc + n, Fm("IF(OR(" + MR("rep") + "=1," + MR("sampC") + "=0)," + MR("V0c") + "," + MR("V0c") + "-(" + L.k + n + "-1)*" + MR("vsC") + ")", w.Vc));
        shL.set(L.has + n, w.has ? 1 : 0);
        liq.forEach(function (p) {
          var id = p.id, cv = w.c[id] || {}, cw = L.cw[id], cc = L.cc[id], rw = L.rw[id], rc = L.rc[id], Nw = L.Nw[id], Nc = L.Nc[id], Nt = L.Nt[id], nn = MR("n_" + id);
          function HP(r) { return "OR(AND(" + MR("sampW") + "=1," + cw + r + '<>""),AND(' + MR("sampC") + "=1," + cc + r + '<>""))'; } /* product entered in a sampled chamber */
          shL.set(cw + n, isFinite(cv.we) ? cv.we : null); shL.set(cc + n, isFinite(cv.ce) ? cv.ce : null);
          /* removed so far: 0 at k = 1; else previous removed + c_{k−1}·v_s (μM·mL·1e-3 = μmol); blank if the previous sample has no data */
          shL.set(rw + n, i ? Fm('IF(OR(' + rw + pv + '="",NOT(' + HP(pv) + ')),"",' + rw + pv + "+IF(" + MR("sampW") + "=1,N(" + cw + pv + ")*" + MR("vsW") + "*1E-3,0))", v(w.rem[id].we)) : 0);
          shL.set(rc + n, i ? Fm('IF(OR(' + rc + pv + '="",NOT(' + HP(pv) + ')),"",' + rc + pv + "+IF(" + MR("sampC") + "=1,N(" + cc + pv + ")*" + MR("vsC") + "*1E-3,0))", v(w.rem[id].ce)) : 0);
          shL.set(Nw + n, Fm('IF(OR(NOT(' + HP(n) + '),' + rw + n + '=""),"",N(' + cw + n + ")*" + L.Vw + n + "*1E-3+" + rw + n + ")", v(w.N[id].we)));
          shL.set(Nc + n, Fm('IF(OR(NOT(' + HP(n) + '),' + rc + n + '=""),"",N(' + cc + n + ")*" + L.Vc + n + "*1E-3+" + rc + n + ")", v(w.N[id].ce)));
          shL.set(Nt + n, Fm('IF(OR(AND(' + MR("sampW") + '=1,' + Nw + n + '=""),AND(' + MR("sampC") + '=1,' + Nc + n + '=""),NOT(' + HP(n) + ')),"",IF(' + MR("sampW") + "=1," + Nw + n + ",0)+IF(" + MR("sampC") + "=1," + Nc + n + ",0))", v(w.N[id].tot)));
          shL.set(L.fc[id] + n, Fm('IF(OR(' + Nt + n + '="",N(' + L.Qk + n + ')<=0),"",' + nn + "*" + MR("F") + "*" + Nt + n + "*1E-6/" + L.Qk + n + "*100)", v(w.feCum[id])));
          shL.set(L.fe[id] + n, Fm(i ? 'IF(OR(' + Nt + n + '="",' + Nt + pv + '="",N(' + L.Qk + n + ")-N(" + L.Qk + pv + ')<=0),"",' + nn + "*" + MR("F") + "*(" + Nt + n + "-" + Nt + pv + ")*1E-6/(" + L.Qk + n + "-" + L.Qk + pv + ")*100)"
            : 'IF(OR(' + Nt + n + '="",N(' + L.Qk + n + ')<=0),"",' + nn + "*" + MR("F") + "*(" + Nt + n + "-0)*1E-6/(" + L.Qk + n + "-0)*100)", v(w.fe[id])));
          shL.set(L.j[id] + n, Fm('IF(' + L.fe[id] + n + '="","",' + L.fe[id] + n + "/100*" + MR("j") + ")", v(w.j[id])));
        });
        var fc = liq.map(function (p) { return L.fc[p.id] + n; }), fi = liq.map(function (p) { return L.fe[p.id] + n; });
        shL.set(L.tc + n, fc.length ? Fm("IF(COUNT(" + fc.join(",") + ')=0,"",SUM(' + fc.join(",") + "))", v(w.totCum)) : null);
        shL.set(L.tot + n, fi.length ? Fm("IF(COUNT(" + fi.join(",") + ')=0,"",SUM(' + fi.join(",") + "))", v(w.tot)) : null);
      });
      shL.finish(); shL.ws.views = [{ state: "frozen", xSplit: 2, ySplit: 1 }];
      wins.filter(function (w) { return !w.skip; }).forEach(function (w, i) { [L.tc, L.tot].forEach(function (Lc) { var x = shL.ws.getCell(Lc + (i + 2)); x.font = { name: "Calibri", size: 10, bold: true }; }); });
    }

    /* ---------- Stability_summary ---------- */
    var S = {};
    S.b = shS.col("Block", "0", 8); S.mid = shS.col("t_mid block (h)", "0.00", 10); S.n = shS.col("n included", "0", 9); S.nx = shS.col("n excluded", "0", 9);
    var eLab = chk && chk.basis === "RHE" ? "E_RHE" : "E_corr", eUnit = chk && chk.basis === "RHE" ? "V vs RHE" : "V vs ref", eBcol = chk && chk.basis === "RHE" ? B.Er : B.Ec, eGcol = chk && chk.basis === "RHE" ? G.Er : G.Ec;
    S.E = shS.col(eLab + " block mean (" + eUnit + ")", "0.000", 12); S.dE = shS.col("Δ" + eLab + " vs first block (mV)", "0.0", 12);
    var hasH2 = st.gasIds.indexOf("H2") > -1;
    S.h2 = shS.col("FE Hydrogen (H₂) mean (%)", "0.00", 12); S.h2s = shS.col("FE Hydrogen (H₂) SD (%)", "0.00", 11); S.dh = shS.col("ΔFE H₂ vs first block (pp)", "0.00", 12);
    S.fl = shS.col("H₂ flag", "@", 18); S.gc = shS.col("FE gas carbon mean (%)", "0.00", 12); S.lq = shS.col("FE liquid, time-weighted (%)", "0.00", 13);
    S.ct = shS.col("FE carbon products total (%)", "0.00", 13); S.ft = shS.col("FE total gas + liquid (%)", "0.00", 13);
    S.g1 = shS.gap(); S.mk = shS.col("Metric", "@", 34); S.mv = shS.col("Value", "0.0", 12); S.mu = shS.col("Unit", "@", 10); S.mn = shS.col("How it is calculated", "@", 48);
    S.g2 = shS.gap(); S.oe = shS.col("Event", "@", 16); S.oc = shS.col("Clock (SGT)", "@", 20); S.os = shS.col("Droplets or salt on GDE back", "@", 13); S.on = shS.col("Observation note", "@", 40);
    var firstRow = chk && chk.first ? chk.first.b + 2 : null, lastRow = chk && chk.last ? chk.last.b + 2 : null, h2BaseRow = chk && chk.h2Base != null ? chk.h2Base + 2 : null;
    (chk ? chk.blocks : []).forEach(function (x, i) {
      var n = i + 2;
      shS.set(S.b + n, x.b + 1); shS.set(S.mid + n, Fm("GC_block_avg!" + B.mid + n, x.tMid)); shS.set(S.n + n, Fm("GC_block_avg!" + B.n + n, x.n)); shS.set(S.nx + n, Fm("GC_block_avg!" + B.nx + n, x.nEx));
      shS.set(S.E + n, Fm('IF(GC_block_avg!' + eBcol + n + '="","",GC_block_avg!' + eBcol + n + ")", isFinite(x.E) ? x.E : ""));
      shS.set(S.dE + n, firstRow ? Fm('IF(OR(' + S.E + n + '="",' + S.E + firstRow + '=""),"",(' + S.E + n + "-" + S.E + firstRow + ")*1000)", isFinite(x.dE) ? x.dE : "") : null);
      if (hasH2) {
        shS.set(S.h2 + n, Fm('IF(GC_block_avg!' + B.fe.H2 + n + '="","",GC_block_avg!' + B.fe.H2 + n + ")", isFinite(x.h2) ? x.h2 : ""));
        shS.set(S.h2s + n, Fm('IF(GC_block_avg!' + B.fes.H2 + n + '="","",GC_block_avg!' + B.fes.H2 + n + ")", isFinite(x.h2sd) ? x.h2sd : ""));
        shS.set(S.dh + n, h2BaseRow ? Fm('IF(OR(' + S.h2 + n + '="",' + S.h2 + h2BaseRow + '=""),"",' + S.h2 + n + "-" + S.h2 + h2BaseRow + ")", isFinite(x.dH2) ? x.dH2 : "") : null);
        shS.set(S.fl + n, Fm('IF(' + S.dh + n + '="","",IF(' + S.dh + n + ">" + MR("thr") + ',"H2 above threshold",""))', x.flag ? "H2 above threshold" : ""));
      }
      shS.set(S.gc + n, Fm('IF(GC_block_avg!' + B.cb + n + '="","",GC_block_avg!' + B.cb + n + ")", isFinite(x.gasC) ? x.gasC : ""));
      var lt = x.ov.map(function (o) { return { ref: LSH + "!" + L.tot + lRow[o.w], f: o.f }; });
      shS.set(S.lq + n, lt.length ? Fm("IF(COUNT(" + lt.map(function (o) { return o.ref; }).join(",") + ")<" + lt.length + ',"",' + lt.map(function (o) { return o.ref + "*" + (+o.f.toPrecision(12)); }).join("+") + ")", isFinite(x.liqTW) ? x.liqTW : "") : null);
      shS.set(S.ct + n, Fm('IF(OR(' + S.gc + n + '="",' + S.lq + n + '=""),"",' + S.gc + n + "+" + S.lq + n + ")", isFinite(x.carbonTot) ? x.carbonTot : ""));
      shS.set(S.ft + n, Fm('IF(OR(GC_block_avg!' + B.tot + n + '="",' + S.lq + n + '=""),"",GC_block_avg!' + B.tot + n + "+" + S.lq + n + ")", isFinite(x.feTot) ? x.feTot : ""));
      if (x.flag) [S.dh, S.fl].forEach(function (Lc) { shS.ws.getCell(Lc + n).fill = xfill(XS.red); });
    });
    var nb = chk ? chk.blocks.length : 0, spreadRefs = chk ? refs(eGcol, chk.spreadKs) : "";
    var metrics = [
      ["Potential basis", eLab + " (" + eUnit + ")", "", chk && chk.basis === "RHE" ? "pH known: E_RHE used" : "pH not entered: E_corr vs reference used"],
      ["E drift (last − first block mean)", firstRow && lastRow && firstRow !== lastRow ? Fm("IFERROR((" + S.E + lastRow + "-" + S.E + firstRow + ')*1000,"")', chk.driftMV) : null, "mV", "Block " + (chk && chk.first ? chk.first.b + 1 : "?") + " → block " + (chk && chk.last ? chk.last.b + 1 : "?") + " mean E"],
      ["E spread (max − min, included injections)", chk && chk.spreadKs.length > 1 ? Fm("IFERROR((MAX(" + spreadRefs + ")-MIN(" + spreadRefs + '))*1000,"")', chk.spreadMV) : null, "mV", "Over all included injections"],
      ["H2 warning threshold", Fm(MR("thr"), chk ? chk.thr : null), "pp", "Editable in the app"],
      ["Blocks with H2 above threshold", hasH2 && nb ? Fm("COUNTIF(" + S.fl + "2:" + S.fl + (nb + 1) + ',"H2*")', chk.flagged.length) : null, "blocks", "ΔFE_H2 vs first block > threshold"],
      ["H2 FE rises every block", chk && chk.h2Rising != null ? (chk.h2Rising ? "Yes" : "No") : "n/a", "", "Needs ≥ 3 blocks with H2 data"],
      [(smp ? "Samples" : "Swaps") + " with droplets/salt on GDE back", chk ? chk.salt.length : null, "events", chk && chk.salt.length ? chk.salt.join(", ") : "none recorded"],
      ["Note", "", "", "A flat E alone does not prove stability under CP; read E drift together with the H2 and carbon FE trends."]
    ];
    metrics.forEach(function (m, i) { var n = i + 2; shS.set(S.mk + n, m[0]); shS.set(S.mv + n, m[1]); shS.set(S.mu + n, m[2]); shS.set(S.mn + n, m[3]); });
    sch.events.forEach(function (e, i) { var n = i + 2; shS.set(S.oe + n, e.label); shS.set(S.oc + n, fmtISO(e.ms)); shS.set(S.os + n, e.salt ? "Yes" : "No"); shS.set(S.on + n, e.note || ""); if (e.salt) shS.ws.getCell(S.os + n).fill = xfill(XS.red); });
    var iMk = shS.cols.map(function (q) { return q.h; }).indexOf("Metric"), iEv = shS.cols.map(function (q) { return q.h; }).indexOf("Event");
    var maxRows = shS.cols.map(function (cc, i) { return i >= iEv ? sch.events.length + 1 : i >= iMk ? metrics.length + 1 : nb + 1; });
    shS.finish(maxRows);

    /* ---------- Schedule ---------- */
    var C = {};
    C.ev = shC.col("Event", "@", 16); C.i = shC.col("#", "0", 6); C.clk = shC.col("Clock (SGT)", "@", 20); C.ts = shC.col("t (s)", "0", 10); C.th = shC.col("t (h)", "0.000", 9);
    C.b = shC.col("Block", "0", 7); C.dx = shC.col("Excluded by default (1/0)", "0", 11); C.pl = shC.col("Planned (SGT)", "@", 20); C.ac = shC.col("Logged actual (SGT)", "@", 20);
    C.nom = shC.col("Nominal mark (SGT)", "@", 20); C.ib = shC.col("Injection before #", "0", 10); C.ia = shC.col("Injection after #", "0", 10); C.ix = shC.col("Excluded injection #", "0", 10); C.pin = shC.col("Planned set by hand (1/0)", "0", 10);
    C.w = shC.col("Warning", "@", 34); C.salt = shC.col("Droplets or salt on GDE back", "@", 13); C.note = shC.col("Observation note", "@", 34);
    var rows = [{ ev: "Run start", ms: sch.t0 }];
    sch.injections.forEach(function (j) { rows.push({ ev: "Injection", i: j.k, ms: j.ms, b: j.block + 1, dx: sch.defaultEx[j.k] ? 1 : 0 }); });
    sch.events.forEach(function (e, i) { rows.push({ ev: e.label, i: e.type === "swap" ? i + 1 : null, ms: e.ms, pl: fmtISO(e.planned), ac: e.logged ? fmtISO(e.actual) : "", w: e.near && e.near.length && e.type === "swap" ? "within " + Math.round(sch.guard / 60) + " min of injection " + e.near.map(function (x) { return "#" + x.k; }).join(", ") : "", salt: e.salt ? "Yes" : "No", note: e.note, ev2: e, nom: isFinite(e.nominal) ? fmtISO(e.nominal) : "", ib: e.before, ia: e.type === "swap" ? e.firstAfter : null, ix: e.type === "swap" && sch.defaultEx[e.firstAfter] ? e.firstAfter : null, pin: e.type === "swap" ? (e.pinned ? 1 : 0) : null }); });
    if (!sch.events.some(function (e) { return e.type === "final" && Math.abs(e.ms - sch.tEnd) < 1; })) rows.push({ ev: "Run end", ms: sch.tEnd });
    rows.sort(function (a, b) { return a.ms - b.ms || (a.ev === "Injection" ? -1 : 1); });
    rows.forEach(function (x, i) {
      var n = i + 2, el = (x.ms - sch.t0) / 1000;
      shC.set(C.ev + n, x.ev); shC.set(C.i + n, x.i == null ? null : x.i); shC.set(C.clk + n, fmtISO(x.ms)); shC.set(C.ts + n, Math.round(el * 1000) / 1000); shC.set(C.th + n, Fm(C.ts + n + "/3600", el / 3600));
      shC.set(C.b + n, x.b || null); shC.set(C.dx + n, x.dx == null ? null : x.dx); shC.set(C.pl + n, x.pl || ""); shC.set(C.ac + n, x.ac || ""); shC.set(C.w + n, x.w || "");
      shC.set(C.salt + n, x.salt || ""); shC.set(C.note + n, x.note || "");
      if (x.ev2) { shC.set(C.nom + n, x.nom); shC.set(C.ib + n, x.ib); shC.set(C.ia + n, x.ia); shC.set(C.ix + n, x.ix); shC.set(C.pin + n, x.pin); }
      if (x.ev !== "Injection") shC.ws.getRow(n).eachCell({ includeEmpty: false }, function (cell) { cell.font = { name: "Calibri", size: 10, bold: true }; });
    });
    shC.finish();
    rows.forEach(function (x, i) { if (x.ev !== "Injection") for (var q = 0; q < shC.cols.length; q++) { var cell = shC.ws.getCell(colL(q) + (i + 2)); cell.fill = xfill(x.w ? XS.red : XS.orange); cell.font = { name: "Calibri", size: 10, bold: true }; } });

    /* ---------- E_t ---------- */
    var E = {};
    E.k = shE.col("Injection #", "0", 10); E.ts = shE.col("t (s)", "0", 10); E.th = shE.col("t (h)", "0.000", 9); E.E = shE.col("E (V vs ref)", "0.000", 11); E.Ec = shE.col("E_corr (V vs ref)", "0.000", 12);
    E.Er = shE.col("E_RHE (V)", "0.000", 11); E.inc = shE.col("Included (1/0)", "0", 10);
    shE.gap(); E.sw = shE.col(smp ? "Liquid sample event" : "Swap event", "@", 16); E.swt = shE.col(smp ? "Liquid sample t (h)" : "Swap t (h)", "0.000", 10);
    if (dta) { shE.gap(); E.dt = shE.col("DTA T (s)", "0.0", 10); E.dth = shE.col("DTA t (h)", "0.0000", 10); E.dv = shE.col("DTA Vf (V vs ref)", "0.0000", 12); E.di = shE.col("DTA Im (A)", "0.000E+00", 12); E.dec = shE.col("DTA E_corr (V vs ref)", "0.0000", 12); E.der = shE.col("DTA E_RHE (V)", "0.0000", 12); }
    res.forEach(function (r, i) {
      var n = i + 2, g = rowOf[r.k];
      shE.set(E.k + n, r.k); shE.set(E.ts + n, Fm("GC_injections!" + G.ts + g, Math.round(r.el * 1000) / 1000)); shE.set(E.th + n, Fm(E.ts + n + "/3600", r.el / 3600));
      [[E.E, G.E, r.E], [E.Ec, G.Ec, r.Ec], [E.Er, G.Er, r.Er]].forEach(function (z) { shE.set(z[0] + n, Fm('IF(GC_injections!' + z[1] + g + '="","",GC_injections!' + z[1] + g + ")", isFinite(z[2]) ? z[2] : "")); });
      shE.set(E.inc + n, Fm("GC_injections!" + G.inc + g, r.included ? 1 : 0));
    });
    sch.events.forEach(function (e, i) { shE.set(E.sw + (i + 2), e.label); shE.set(E.swt + (i + 2), e.el / 3600); });
    if (dta) {
      for (var q = 0; q < dta.n; q++) {
        var n = q + 2, ch = eChain(dta.v[q], c, dta.i[q]);
        shE.set(E.dt + n, dta.t[q]); shE.set(E.dth + n, dta.t[q] / 3600); shE.set(E.dv + n, dta.v[q]); shE.set(E.di + n, dta.i[q]);
        shE.set(E.dec + n, isFinite(ch.Ec) ? ch.Ec : null); shE.set(E.der + n, isFinite(ch.Er) ? ch.Er : null);
      }
    }
    var eMax = shE.cols.map(function (cc, i) { if (i < 7) return res.length + 1; if (i < 10) return sch.events.length + 1; return dta ? dta.n + 1 : 1; });
    shE.finish(eMax);

    shM.finish(); shM.ws.views = [{ state: "frozen", xSplit: 1, ySplit: 1 }];
    for (var r2 = 2; r2 < mr; r2++) { shM.ws.getCell("A" + r2).font = { name: "Calibri", size: 10, bold: true }; ["B", "D"].forEach(function (L2) { shM.ws.getCell(L2 + r2).alignment = { wrapText: true, vertical: "top" }; }); }
    if (mrow.sample) ["A", "B", "C", "D"].forEach(function (L2) { var x = shM.ws.getCell(L2 + mrow.sample); x.fill = xfill(XS.orange); x.font = { name: "Calibri", size: 11, bold: true }; });
    var stab = shM.ws.getCell("D" + mrow["note_Stability claim"]); stab.font = { name: "Calibri", size: 10, bold: true }; stab.fill = xfill(XS.yellow);

    /* ---------- v1.8.0 Class_breakdown ---------- */
    (function buildClassSheet() {
      var U = (typeof root !== "undefined" && root.FEUserCompounds) || (typeof require === "function" ? null : null);
      if (!U && typeof require === "function") { try { U = require("../user-compounds.js"); } catch (e) { U = null; } }
      var CLS = U ? U.CLASSES : [["hydrocarbon", "Hydrocarbons"], ["HER", "HER (H₂)"], ["oxygenate", "Oxygenates"], ["CO", "CO"]];
      function clsLabel(p) {
        var k = U ? U.classOf(p, (st.userDefs || {})[p.id]) : (p.id === "H2" ? "HER" : p.id === "CO" ? "CO" : /O/.test(p.formula || "") || p.phase === "liquid" ? "oxygenate" : "hydrocarbon");
        for (var i = 0; i < CLS.length; i++) if (CLS[i][0] === k) return CLS[i][1];
        return "";
      }
      function cnum(p) { var v = U ? U.cnumOf(p, (st.userDefs || {})[p.id]) : null; return v == null ? null : v; }
      var shK = Sheet(wb, "Class_breakdown"), QT = String.fromCharCode(34);
      var K = {};
      K.p = shK.col("Product", "@", 34); K.c = shK.col("Class", "@", 16); K.cn = shK.col("C number", "0", 9); K.n = shK.col("n (e^-)", "0", 8);
      K.m = shK.col("Measured by", "@", 18); K.fe = shK.col("FE (%)", "0.00", 10); K.b = shK.col("FE basis", "@", 40);
      var inc = res.filter(function (r) { return r.included; });
      var gLast = res.length + 1;
      var lw = (wins || []).filter(function (w) { return !w.skip; });
      var row = 2, sums = {};
      CLS.forEach(function (c) { sums[c[1]] = 0; });
      gas.forEach(function (p) {
        var vals = inc.map(function (r) { return r.fe[p.id]; }).filter(function (v) { return isFinite(v); });
        var v = vals.length ? vals.reduce(function (a, b) { return a + b; }, 0) / vals.length : NaN;
        var col = G.fe[p.id];
        shK.set(K.p + row, prodDisplay(p)); shK.set(K.c + row, clsLabel(p)); shK.set(K.cn + row, cnum(p)); shK.set(K.n + row, p.n);
        shK.set(K.m + row, "Online GC (gas)");
        var f = res.length ? 'IFERROR(AVERAGEIFS(GC_injections!' + col + "2:" + col + gLast + ",GC_injections!" + G.inc + "2:" + G.inc + gLast + ',1),"")' : '""';
        shK.set(K.fe + row, Fm(f, isFinite(v) ? v : ""));
        shK.set(K.b + row, "Mean FE over included injections");
        var lab = clsLabel(p); if (isFinite(v) && sums[lab] != null) sums[lab] += v;
        row++;
      });
      liq.forEach(function (p) {
        var v = NaN, f = '""', basis = "";
        if (!smp) {
          var tot = 0, acc = 0, ok = lw.length > 0, parts = [], dts = [];
          lw.forEach(function (w) { if (isFinite(w.fe[p.id]) && isFinite(w.dt)) { acc += w.fe[p.id] * w.dt; tot += w.dt; } else ok = false; });
          v = ok && tot > 0 ? acc / tot : NaN;
          lw.forEach(function (w) { var rr = lRow[w.w]; if (rr) { parts.push(LSH + "!" + L.fe[p.id] + rr + "*" + LSH + "!" + L.dt + rr); dts.push(LSH + "!" + L.dt + rr); } });
          if (parts.length) { var refsL = lw.map(function (w) { return LSH + "!" + L.fe[p.id] + lRow[w.w]; }).join(","); f = "IF(COUNT(" + refsL + ")<" + parts.length + "," + QT + QT + ",(" + parts.join("+") + ")/SUM(" + dts.join(",") + "))"; }
          basis = "Swap windows: time-weighted FE";
        } else {
          var pick = null;
          for (var i = lw.length - 1; i >= 0; i--) { var fc = lw[i].feCum ? lw[i].feCum[p.id] : NaN; if (isFinite(fc)) { v = fc; pick = lw[i]; break; } }
          if (pick && lRow[pick.w]) f = 'IF(' + LSH + "!" + L.fc[p.id] + lRow[pick.w] + '="","",' + LSH + "!" + L.fc[p.id] + lRow[pick.w] + ")";
          basis = isEndSample(st) ? "End sample: FE over the whole run" : "Cumulative FE at the last sample with data";
        }
        shK.set(K.p + row, prodDisplay(p)); shK.set(K.c + row, clsLabel(p)); shK.set(K.cn + row, cnum(p)); shK.set(K.n + row, p.n);
        shK.set(K.m + row, "Liquid (HSGC / HPLC)");
        shK.set(K.fe + row, Fm(f, isFinite(v) ? v : ""));
        shK.set(K.b + row, basis);
        var lab = clsLabel(p); if (isFinite(v) && sums[lab] != null) sums[lab] += v;
        row++;
      });
      shK.finish();
      var last = row - 1;
      var h = last + 2;
      shK.set("A" + h, "Class"); shK.set("B" + h, "FE (%)");
      ["A", "B"].forEach(function (cc) { var x = shK.ws.getCell(cc + h); x.font = { name: "Calibri", size: 10, bold: true }; x.fill = xfill(XS.grey); x.border = xbox(); });
      CLS.forEach(function (c, i) {
        var rr = h + 1 + i;
        shK.set("A" + rr, c[1]);
        shK.set("B" + rr, Fm(last >= 2 ? "SUMIF($B$2:$B$" + last + ",A" + rr + ",$F$2:$F$" + last + ")" : "0", sums[c[1]]));
      });
      var tr = h + 1 + CLS.length;
      shK.set("A" + tr, "Total FE");
      shK.set("B" + tr, Fm("SUM(B" + (h + 1) + ":B" + (tr - 1) + ")", CLS.reduce(function (a, c) { return a + sums[c[1]]; }, 0)));
      for (var q = h + 1; q <= tr; q++) ["A", "B"].forEach(function (cc) { var x = shK.ws.getCell(cc + q); x.border = xbox(); x.font = { name: "Calibri", size: 10, bold: q === tr || cc === "A" }; if (cc === "B") x.numFmt = "0.00"; });
      shK.set("D" + h, "Class FE = SUMIF over the Class column. Hydrocarbons = CxHy, HER = H2, oxygenates = products containing O (formate included), CO = CO.");
    })();


    /* ---------- v1.8.0 ASF sheets (carbon basis) ---------- */
    (function buildASFSheets() {
      var U = null;
      if (typeof root !== "undefined" && root.FEUserCompounds) U = root.FEUserCompounds;
      if (!U && typeof require === "function") { try { U = require("../user-compounds.js"); } catch (e) { U = null; } }
      function clsKey(p) { return U ? U.classOf(p, (st.userDefs || {})[p.id]) : ""; }
      function cnOf(p) { var v = U ? U.cnumOf(p, (st.userDefs || {})[p.id]) : null; return v == null ? null : +v; }
      var kLast = 1 + gas.length + liq.length; /* Class_breakdown product rows 2..kLast */
      /* N_rel column on Class_breakdown (whole-run FE / n_e) */
      var shK = { set: function (a1, v) { var c = wb.getWorksheet("Class_breakdown").getCell(a1); c.value = v; c.font = { name: "Calibri", size: 10 }; c.border = xbox(); return c; } };
      var hc = wb.getWorksheet("Class_breakdown").getCell("H1"); hc.value = "N_rel = FE/n_e"; hc.font = { name: "Calibri", size: 10, bold: true }; hc.fill = xfill(XS.grey); hc.border = xbox(); hc.alignment = { wrapText: true, horizontal: "center" };
      wb.getWorksheet("Class_breakdown").getColumn(8).width = 16;
      var cbRow = {}, rr = 2;
      gas.concat(liq).forEach(function (p) { cbRow[p.id] = rr; rr++; });
      gas.concat(liq).forEach(function (p) {
        var r = cbRow[p.id], c = shK.set("H" + r, Fm('IF(OR(F' + r + '="",D' + r + '="",D' + r + '=0),"",F' + r + "/D" + r + ")"));
        c.numFmt = "0.0000";
      });

      function fitParams(sh, p0, f0, f1, fit, label) {
        sh.set("A" + p0, "Fit parameters");
        var lines = [
          ["Class", label, null],
          ["Points (carbon numbers with N_n > 0)", Fm("COUNT(E" + f0 + ":E" + f1 + ")", fit.points), null],
          ["Slope", Fm('IF(B' + (p0 + 2) + '<2,"",SLOPE(E' + f0 + ":E" + f1 + ",A" + f0 + ":A" + f1 + "))", fit.ok ? fit.slope : ""), "ln α"],
          ["Intercept", Fm('IF(B' + (p0 + 2) + '<2,"",INTERCEPT(E' + f0 + ":E" + f1 + ",A" + f0 + ":A" + f1 + "))", fit.ok ? fit.intercept : ""), "ln((1−α)²/α)"],
          ["α (alpha)", Fm('IF(B' + (p0 + 2) + '<2,"Not enough carbon numbers (need ≥2)",EXP(B' + (p0 + 3) + "))", fit.ok ? fit.alpha : "Not enough carbon numbers (need ≥2)"), "α = exp(slope)"],
          ["R²", Fm('IF(B' + (p0 + 2) + '<2,"",RSQ(E' + f0 + ":E" + f1 + ",A" + f0 + ":A" + f1 + "))", fit.ok ? fit.r2 : ""), null]
        ];
        lines.forEach(function (L, i) { sh.set("A" + (p0 + 1 + i), L[0]); var c = sh.set("B" + (p0 + 1 + i), L[1]); if (typeof L[1] !== "string" && !(L[1] && typeof L[1].v === "string")) c.numFmt = "0.0000"; if (L[2]) sh.set("C" + (p0 + 1 + i), L[2]); });
        sh.set("A" + (p0 + 8), "Plot n (column A) vs ln(W_n/n) (column E).");
      }
      function asfTable(sh, top, maxN, nFormula, fit) {
        ["n (carbon number)", "N_n (rel. moles, Σ FE/n_e)", "n·N_n", "W_n", "ln(W_n/n)"].forEach(function (h, i) { sh.set(colL(i) + top, h); var c = sh.ws.getCell(colL(i) + top); c.font = { name: "Calibri", size: 10, bold: true }; c.fill = xfill(XS.grey); c.border = xbox(); c.alignment = { wrapText: true, horizontal: "center" }; });
        var f0 = top + 1, f1 = top + maxN, tab = {};
        fit.table.forEach(function (t) { tab[t.n] = t; });
        for (var n = 1; n <= maxN; n++) {
          var r = top + n, t = tab[n];
          sh.set("A" + r, n);
          sh.set("B" + r, Fm(nFormula(n, r), t ? t.N : 0));
          sh.set("C" + r, Fm("A" + r + "*B" + r, t ? t.nN : 0));
        }
        for (var n2 = 1; n2 <= maxN; n2++) {
          var r2 = top + n2, t2 = tab[n2];
          sh.set("D" + r2, Fm('IF(SUM($C$' + f0 + ":$C$" + f1 + ')=0,"",C' + r2 + "/SUM($C$" + f0 + ":$C$" + f1 + "))", t2 ? t2.W : ""));
          sh.set("E" + r2, Fm('IF(OR(B' + r2 + '="",B' + r2 + "<=0,D" + r2 + '=""),"",LN(D' + r2 + "/A" + r2 + "))", t2 ? t2.y : ""));
        }
        for (var q = f0; q <= f1; q++) for (var c = 0; c < 5; c++) { var x = sh.ws.getCell(colL(c) + q); x.border = xbox(); x.font = { name: "Calibri", size: 10 }; x.numFmt = c === 0 ? "0" : "0.0000"; }
        return { f0: f0, f1: f1 };
      }
      function maxCnum(list, floor) { var m = floor; list.forEach(function (p) { var c = cnOf(p); if (c != null) m = Math.max(m, c); }); return m; }

      /* --- Oxygenates: whole run (end sample) from Class_breakdown --- */
      var oxy = liq.concat(gas).filter(function (p) { return clsKey(p) === "oxygenate"; });
      var itemsO = [];
      (function () {
        var feById = {};
        /* same whole-run FE as Class_breakdown: recompute from rows via model */
        var winsL = (wins || []).filter(function (w) { return !w.skip; });
        liq.forEach(function (p) {
          var v = NaN;
          if (!smp) { var tot = 0, acc = 0, ok = winsL.length > 0; winsL.forEach(function (w) { if (isFinite(w.fe[p.id]) && isFinite(w.dt)) { acc += w.fe[p.id] * w.dt; tot += w.dt; } else ok = false; }); v = ok && tot > 0 ? acc / tot : NaN; }
          else { for (var i = winsL.length - 1; i >= 0; i--) { var f = winsL[i].feCum ? winsL[i].feCum[p.id] : NaN; if (isFinite(f)) { v = f; break; } } }
          feById[p.id] = v;
        });
        gas.forEach(function (p) { var inc = res.filter(function (r) { return r.included; }).map(function (r) { return r.fe[p.id]; }).filter(isFinite); feById[p.id] = inc.length ? inc.reduce(function (a, b) { return a + b; }, 0) / inc.length : NaN; });
        oxy.forEach(function (p) { var v = feById[p.id], c = cnOf(p); if (isFinite(v) && v > 0 && p.n > 0 && c != null) itemsO.push({ cnum: c, N: v / p.n }); });
      })();
      var fitO = U ? U.asfFit(itemsO) : { table: [], ok: false, points: 0 };
      var shO = Sheet(wb, "ASF_oxygenates");
      shO.col("", "@", 38); shO.col("", "0.0000", 22); shO.col("", "0.0000", 14); shO.col("", "0.0000", 10); shO.col("", "0.0000", 12);
      shO.set("A1", "ASF chain-growth probability, carbon basis: Oxygenates (whole run" + (isEndSample(st) ? ", end liquid sample" : "") + ")");
      shO.set("A2", "N_n = SUMIFS of N_rel (FE/n_e) on Class_breakdown for Class = Oxygenates and C number n. W_n = n·N_n / Σ k·N_k. ln(W_n/n) blank when N_n = 0. α = exp(slope).");
      var maxO = maxCnum(oxy, 6);
      var tO = asfTable(shO, 3, maxO, function (n, r) { return "SUMIFS(Class_breakdown!$H$2:$H$" + kLast + ",Class_breakdown!$B$2:$B$" + kLast + ",$B$" + (3 + maxO + 3) + ",Class_breakdown!$C$2:$C$" + kLast + ",A" + r + ")"; }, fitO);
      fitParams(shO, tO.f1 + 2, tO.f0, tO.f1, fitO, "Oxygenates");
      [38, 22, 14, 10, 12].forEach(function (w, i) { shO.ws.getColumn(i + 1).width = w; });

      /* --- Hydrocarbons: per GC injection --- */
      var hyd = gas.filter(function (p) { return clsKey(p) === "hydrocarbon"; });
      var hydLiq = liq.filter(function (p) { return clsKey(p) === "hydrocarbon"; });
      var maxH = maxCnum(hyd.concat(hydLiq), 6);
      var shH = Sheet(wb, "ASF_hydrocarbons");
      shH.col("", "@", 30); shH.col("", "@", 20); shH.col("", "0.0000", 12); shH.col("", "0.0000", 10); shH.col("", "0", 9); shH.col("", "@", 12);
      shH.set("A1", "ASF chain-growth probability, carbon basis: Hydrocarbons, per GC injection");
      shH.set("A2", "Hydrocarbon gases are measured at each injection; α is fitted per injection from that injection's FE (N_i = FE_i/n_i). Each injection has its own ASF table below (n vs ln(W_n/n) plottable)." + (hydLiq.length ? " Liquid hydrocarbons from the liquid sample are listed at the end." : ""));
      var withData = res.filter(function (r) { return r.has; });
      var blocksTop = 4 + withData.length + 2;
      /* compute block positions first */
      var blockH = maxH + 1 + 10; /* header + maxN rows + params (8) + gap */
      var pos = {};
      withData.forEach(function (r, i) { pos[r.k] = blocksTop + i * blockH; });
      ["Injection #", "Clock (SGT)", "α (alpha)", "R²", "Points", "In block average"].forEach(function (h, i) { var c = shH.ws.getCell(colL(i) + "3"); c.value = h; c.font = { name: "Calibri", size: 10, bold: true }; c.fill = xfill(XS.grey); c.border = xbox(); c.alignment = { wrapText: true, horizontal: "center" }; });
      withData.forEach(function (r, i) {
        var items = [];
        hyd.forEach(function (p) { var f = r.fe[p.id], c = cnOf(p); if (isFinite(f) && f > 0 && p.n > 0 && c != null) items.push({ cnum: c, N: f / p.n }); });
        var fit = U ? U.asfFit(items) : { ok: false, points: 0, table: [] };
        var top = pos[r.k], n = i + 4;
        var p0 = top + maxH + 2, ptsRow = p0 + 2, alphaRow = p0 + 5, r2Row = p0 + 6;
        shH.set("A" + n, Fm('"#"&' + "A" + top, "#" + r.k));
        shH.set("B" + n, fmtISO(r.ms));
        shH.set("C" + n, Fm("B" + alphaRow, fit.ok ? fit.alpha : "Not enough carbon numbers (need ≥2)"));
        shH.set("D" + n, Fm('IF(B' + r2Row + '="","",B' + r2Row + ")", fit.ok ? fit.r2 : ""));
        shH.set("E" + n, Fm("B" + ptsRow, fit.points));
        shH.set("F" + n, r.included ? "yes" : "no");
        for (var c = 0; c < 6; c++) { var x = shH.ws.getCell(colL(c) + n); x.border = xbox(); x.font = { name: "Calibri", size: 10 }; }
        shH.ws.getCell("C" + n).numFmt = "0.000"; shH.ws.getCell("D" + n).numFmt = "0.0000";
        /* block */
        shH.set("A" + top, "Injection #" + r.k + " · " + fmtISO(r.ms) + (r.included ? "" : " · excluded from block averages"));
        shH.ws.getCell("A" + top).font = { name: "Calibri", size: 11, bold: true };
        var gr = rowOf[r.k];
        var t = asfTable(shH, top + 1, maxH, function (cn) {
          var parts = hyd.filter(function (p) { return cnOf(p) === cn; }).map(function (p) { return "N(GC_injections!" + G.fe[p.id] + gr + ")/" + MR("n_" + p.id); });
          return parts.length ? parts.join("+") : "0";
        }, fit);
        fitParams(shH, t.f1 + 2, t.f0, t.f1, fit, "Hydrocarbons");
      });
      if (hydLiq.length) {
        var top2 = blocksTop + withData.length * blockH;
        shH.set("A" + top2, "Liquid hydrocarbons (whole run, from Class_breakdown)");
        var itemsL = [];
        hydLiq.forEach(function (p) { var r = cbRow[p.id]; });
        /* values: use Class_breakdown whole-run FE — recompute via liquid wins */
        var winsL2 = (wins || []).filter(function (w) { return !w.skip; });
        hydLiq.forEach(function (p) {
          var v = NaN;
          if (!smp) { var tot = 0, acc = 0, ok = winsL2.length > 0; winsL2.forEach(function (w) { if (isFinite(w.fe[p.id]) && isFinite(w.dt)) { acc += w.fe[p.id] * w.dt; tot += w.dt; } else ok = false; }); v = ok && tot > 0 ? acc / tot : NaN; }
          else { for (var i = winsL2.length - 1; i >= 0; i--) { var f = winsL2[i].feCum ? winsL2[i].feCum[p.id] : NaN; if (isFinite(f)) { v = f; break; } } }
          var c = cnOf(p); if (isFinite(v) && v > 0 && p.n > 0 && c != null) itemsL.push({ cnum: c, N: v / p.n });
        });
        var fitL = U ? U.asfFit(itemsL) : { ok: false, points: 0, table: [] };
        var tL = asfTable(shH, top2 + 1, maxH, function (n, r) { return "SUMIFS(Class_breakdown!$H$2:$H$" + kLast + ",Class_breakdown!$B$2:$B$" + kLast + ',"Hydrocarbons",Class_breakdown!$C$2:$C$' + kLast + ",A" + r + ",Class_breakdown!$E$2:$E$" + kLast + ',"Liquid (HSGC / HPLC)")'; }, fitL);
        fitParams(shH, tL.f1 + 2, tL.f0, tL.f1, fitL, "Hydrocarbons");
      }
      [30, 20, 14, 10, 12, 12].forEach(function (w, i) { shH.ws.getColumn(i + 1).width = w; });
    })();

    return wb;
  }

  var API = { R: R, F: F, PRESETS: PRESETS, PRESET_ORDER: PRESET_ORDER, setUserProducts: setUserProducts, EREF: EREF, CUSTOM_HEX: CUSTOM_HEX, prodDisplay: prodDisplay, prodSym: prodSym, P: P, isCarbon: isCarbon,
    molarFlow: molarFlow, fe: fe, neFromFormula: neFromFormula, nE: nE, liquidSamples: liquidSamples, sampCfg: sampCfg, isSample: isSample, isUntouchedSwapPlan: isUntouchedSwapPlan, replan: replan, isOldStartUnlogged: isOldStartUnlogged, shiftStart: shiftStart, feLiquid: feLiquid, ruUnc: ruUnc, eCorr: eCorr, nernstSlope: nernstSlope, eRhe: eRhe, pnum: pnum, mstat: mstat,
    parseSGT: parseSGT, toInputSGT: toInputSGT, fmtISO: fmtISO, fmtClock: fmtClock, fmtDur: fmtDur,
    defaults: defaults, migrate: migrate, isOldDefaultPlan: isOldDefaultPlan, regenSwaps: regenSwaps, autoSwapsDetail: autoSwapsDetail, hasLiqData: hasLiqData, OLD_DEFAULT_SWAPS: OLD_DEFAULT_SWAPS, buildSchedule: buildSchedule, autoSwaps: autoSwaps, reanchor: reanchor, cond: cond, eChain: eChain, isEndSample: isEndSample, injEneg: injEneg, signedE: signedE, isUnlogged: isUnlogged, needsEndSampleUpgrade: needsEndSampleUpgrade, applyEndSampleDefaults: applyEndSampleDefaults,
    computeInjections: computeInjections, blockStats: blockStats, liquidWindows: liquidWindows, stabilityCheck: stabilityCheck, overlapW: overlapW, blockEdges: blockEdges, computeAll: computeAll,
    parseDTA: parseDTA, downsample: downsample, backupJSON: backupJSON, parseBackup: parseBackup, buildWorkbook: buildWorkbook, BACKUP: BACKUP };
  if (typeof module !== "undefined" && module.exports) module.exports = API; else root.StabCore = API;
})(typeof window !== "undefined" ? window : this);
