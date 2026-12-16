/* v1.8.0 user compounds — shared by the main FE calculator and the stability page.
   Saved in localStorage (same origin → shared by both pages). Definitions only; measured data stay in each page's state.
   Deleted compounds are kept as tombstones (deleted: true) so saved runs / history that reference them still resolve name and n. */
(function (root) {
  "use strict";
  var KEY = "fecalc.userCompounds.v1";
  var HEX = ["#64748b", "#db2777", "#0891b2", "#a16207", "#6366f1", "#14b8a6"];
  var SUB = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉" };
  function ls() { try { return root.localStorage; } catch (e) { return null; } }
  function readAll() {
    var s = ls(); if (!s) return [];
    try { var a = JSON.parse(s.getItem(KEY)); return Array.isArray(a) ? a.filter(function (c) { return c && c.id; }) : []; } catch (e) { return []; }
  }
  function writeAll(a) { var s = ls(); if (!s) return false; try { s.setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } }
  /* ---- v1.8.0 product classes and carbon number (shared by both pages) ---- */
  var CLASSES = [["hydrocarbon", "Hydrocarbons"], ["HER", "HER (H₂)"], ["oxygenate", "Oxygenates"], ["CO", "CO"]];
  function classLabel(k) { for (var i = 0; i < CLASSES.length; i++) if (CLASSES[i][0] === k) return CLASSES[i][1]; return ""; }
  function validClass(k) { return k === "hydrocarbon" || k === "oxygenate" || k === "CO" || k === "HER"; }
  /* C atoms in a formula (C, C2, ...); 0 for H2; NaN if unparsable/empty */
  function carbonOf(f) {
    f = String(f || "").trim(); if (!f) return NaN;
    var re = /([A-Z][a-z]?)(\d*)/g, m, c = 0, any = false;
    while ((m = re.exec(f))) { if (!m[1]) break; any = true; if (m[1] === "C") c += m[2] ? +m[2] : 1; }
    return any ? c : NaN;
  }
  /* Catalog rule: H2 → HER, CO → CO, any O in the formula → oxygenate, otherwise hydrocarbon (CxHy). */
  function catalogClass(p) {
    if (!p) return "";
    if (p.id === "H2") return "HER";
    if (p.id === "CO") return "CO";
    if (p.formula) return /O/.test(p.formula) ? "oxygenate" : "hydrocarbon";
    return p.phase === "liquid" ? "oxygenate" : "hydrocarbon";
  }
  /* Class of any product row: explicit choice (user compound / legacy Custom) wins, else catalog rule.
     defs: optional map id → stored user definition (for stability ids). */
  function classOf(p, def) {
    if (!p) return "";
    if (validClass(p.cls)) return p.cls;
    if (def && validClass(def.cls)) return def.cls;
    if (p.user || (def && def.user)) return (p.phase || (def && def.phase)) === "liquid" ? "oxygenate" : "hydrocarbon";
    return catalogClass(p);
  }
  function cnumOf(p, def) {
    if (p && p.cnum != null && p.cnum !== "" && isFinite(+p.cnum)) return +p.cnum;
    if (def && def.cnum != null && def.cnum !== "" && isFinite(+def.cnum)) return +def.cnum;
    var c = carbonOf(p && p.formula || def && def.formula);
    return isFinite(c) ? c : null;
  }

  /* ---- v1.8.0 Anderson–Schulz–Flory chain-growth probability, carbon basis ----
     items: [{ cnum, N }] relative or absolute moles per product (only ratios matter).
     Group by carbon number n (isomers summed) → N_n; W_n = n·N_n / Σ k·N_k;
     OLS of y = ln(W_n/n) on x = n over n with N_n > 0. alpha = exp(slope). */
  function asfFit(items) {
    var byN = {};
    (items || []).forEach(function (it) {
      var n = it.cnum == null || it.cnum === "" ? NaN : +it.cnum, N = +it.N;
      if (!isFinite(n) || n < 1 || !isFinite(N) || N <= 0) return;
      byN[n] = (byN[n] || 0) + N;
    });
    var ns = Object.keys(byN).map(Number).sort(function (a, b) { return a - b; });
    var tot = ns.reduce(function (a, n) { return a + n * byN[n]; }, 0);
    var table = ns.map(function (n) {
      var Nn = byN[n], nN = n * Nn, W = tot > 0 ? nN / tot : NaN;
      return { n: n, N: Nn, nN: nN, W: W, y: W > 0 ? Math.log(W / n) : NaN };
    });
    var pts = table.filter(function (r) { return isFinite(r.y); });
    var out = { table: table, points: pts.length, ok: false, alpha: NaN, slope: NaN, intercept: NaN, r2: NaN, reason: "" };
    if (pts.length < 2) { out.reason = "Not enough carbon numbers (need ≥2)"; return out; }
    var m = pts.length, sx = 0, sy = 0;
    pts.forEach(function (r) { sx += r.n; sy += r.y; });
    var mx = sx / m, my = sy / m, sxx = 0, sxy = 0, syy = 0;
    pts.forEach(function (r) { sxx += (r.n - mx) * (r.n - mx); sxy += (r.n - mx) * (r.y - my); syy += (r.y - my) * (r.y - my); });
    if (!(sxx > 0)) { out.reason = "Not enough carbon numbers (need ≥2)"; return out; }
    out.slope = sxy / sxx; out.intercept = my - out.slope * mx;
    out.r2 = syy > 0 ? (sxy * sxy) / (sxx * syy) : 1;
    out.alpha = Math.exp(out.slope); out.ok = true;
    return out;
  }
  function list() { return readAll().filter(function (c) { return !c.deleted; }); }
  function all() { return readAll(); }
  function get(id) { var a = readAll(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function isUserId(id) { return /^U[0-9a-z]+$/.test(String(id || "")); }
  function subscript(f) { return String(f || "").replace(/\d/g, function (d) { return SUB[d]; }); }
  /* Ne = 4C + H − 2O for a neutral product from CO2 (same rule as the catalog); NaN if the formula has other elements */
  function neFromFormula(f) {
    f = String(f || "").trim(); if (!f) return NaN;
    var cnt = { C: 0, H: 0, O: 0 }, re = /([A-Z][a-z]?)(\d*)/g, m, any = false;
    while ((m = re.exec(f))) { if (!m[1]) break; if (cnt[m[1]] == null) return NaN; cnt[m[1]] += m[2] ? +m[2] : 1; any = true; }
    return any ? 4 * cnt.C + cnt.H - 2 * cnt.O : NaN;
  }
  /* Validate form input. Returns { ok, errors: {field: msg}, value } */
  function validate(inp, catalogNames) {
    var errors = {}, name = String(inp.name || "").trim().replace(/\s+/g, " ");
    var nRaw = String(inp.n == null ? "" : inp.n).trim(), formula = String(inp.formula || "").trim();
    var phase = inp.phase === "liquid" ? "liquid" : "gas";
    if (!name) errors.name = "Enter the compound name.";
    else if (name.length > 60) errors.name = "Use at most 60 characters.";
    else {
      var dup = list().some(function (c) { return c.id !== inp.id && c.name.toLowerCase() === name.toLowerCase(); });
      var cat = (catalogNames || []).some(function (x) { return String(x).toLowerCase() === name.toLowerCase(); });
      if (dup) errors.name = "A saved compound already has this name.";
      else if (cat) errors.name = "This name is already in the product catalog.";
    }
    if (!/^\d+$/.test(nRaw) || !(parseInt(nRaw, 10) >= 1)) errors.n = "Enter n as a whole number of electrons, 1 or more.";
    if (formula && !/^[A-Za-z0-9]/i.test(formula)) errors.formula = "Start the formula with a letter or digit, e.g. C6H12.";
    var cls = inp.cls;
    if (!validClass(cls)) errors.cls = "Choose a product class.";
    var cRaw = String(inp.cnum == null ? "" : inp.cnum).trim(), cnum = null;
    if (cRaw !== "") {
      if (!/^\d+$/.test(cRaw)) errors.cnum = "Enter the carbon number as a whole number, 0 or more."; else cnum = parseInt(cRaw, 10);
    } else {
      var cd = carbonOf(formula);
      if (isFinite(cd)) cnum = cd; /* derived from the formula when left blank */
    }
    return { ok: !Object.keys(errors).length, errors: errors, value: { name: name, n: parseInt(nRaw, 10), phase: phase, formula: formula, cls: cls, cnum: cnum } };
  }
  function add(v) {
    var a = readAll();
    var c = { id: "U" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), name: v.name, n: v.n, phase: v.phase, formula: v.formula || "", cls: validClass(v.cls) ? v.cls : (v.phase === "liquid" ? "oxygenate" : "hydrocarbon"), cnum: v.cnum == null ? null : v.cnum, hex: HEX[a.length % HEX.length], created: Date.now() };
    a.push(c); writeAll(a); return c;
  }
  function update(id, v) {
    var a = readAll(), hit = null;
    a.forEach(function (c) { if (c.id === id) { c.name = v.name; c.n = v.n; c.phase = v.phase; c.formula = v.formula || ""; if (validClass(v.cls)) c.cls = v.cls; if (v.cnum !== undefined) c.cnum = v.cnum; c.updated = Date.now(); hit = c; } });
    writeAll(a); return hit;
  }
  function setN(id, n) { var a = readAll(), hit = false; a.forEach(function (c) { if (c.id === id && !c.deleted) { c.n = n; hit = true; } }); if (hit) writeAll(a); return hit; }
  function remove(id) { var a = readAll(); a.forEach(function (c) { if (c.id === id) { c.deleted = true; c.deletedAt = Date.now(); } }); writeAll(a); }
  /* Product object in the main calculator's S.products shape */
  function toProduct(c) {
    return { id: c.id, name: c.name, label: c.formula ? subscript(c.formula) : "", formula: c.formula || "", n: c.n, phase: c.phase === "liquid" ? "liquid" : "gas",
      detector: c.phase === "liquid" ? "liquid" : "GC", hex: c.hex || HEX[0], user: true,
      cls: validClass(c.cls) ? c.cls : (c.phase === "liquid" ? "oxygenate" : "hydrocarbon"), cnum: c.cnum == null ? (isFinite(carbonOf(c.formula)) ? carbonOf(c.formula) : null) : c.cnum };
  }
  root.FEUserCompounds = { KEY: KEY, list: list, all: all, get: get, isUserId: isUserId, validate: validate, add: add, update: update, setN: setN, remove: remove, toProduct: toProduct, neFromFormula: neFromFormula, subscript: subscript,
    CLASSES: CLASSES, classLabel: classLabel, validClass: validClass, carbonOf: carbonOf, catalogClass: catalogClass, classOf: classOf, cnumOf: cnumOf, asfFit: asfFit };
  if (typeof module !== "undefined" && module.exports) module.exports = root.FEUserCompounds;
})(typeof window !== "undefined" ? window : globalThis);
