#!/usr/bin/env node
/* v1.8.0 unit tests: new online-GC products (hand-worked FE example), product classes, user compounds, ASF chain-growth alpha. */
var UC = require("./user-compounds.js");
var S = require("./stability/stability-core.js");
var fails = [], n = 0;
function ok(c, m) { n++; if (!c) fails.push(m); }
function near(a, b, eps) { return Math.abs(a - b) <= (eps || 1e-9); }
var F = 96485.33212;

/* 1. new products: n by Ne = 4C + H − 2O */
[["2MeC5H12", "2-Methylpentane", 38, 6], ["c3C6H12", "cis-3-Hexene", 36, 6], ["t3C6H12", "trans-3-Hexene", 36, 6]].forEach(function (p) {
  var d = S.PRESETS[p[0]];
  ok(d && d.name === p[1], p[0] + " present with full name");
  ok(d && d.n === p[2], p[0] + " n = " + p[2]);
  ok(UC.catalogClass(Object.assign({ id: p[0] }, d)) === "hydrocarbon", p[0] + " class hydrocarbon");
  ok(UC.carbonOf(d.formula) === p[3], p[0] + " C number " + p[3]);
  ok(S.PRESET_ORDER ? S.PRESET_ORDER.indexOf(p[0]) >= 0 : true, p[0] + " in order");
});

/* 2. hand-worked gas FE: flow 20 sccm (20e-6 m3/s) at 273.15 K, 101325 Pa; j = 100 mA/cm2, A = 1 cm2 -> |I| = 0.1 A.
   n_dot = P·V/(R·T) = 101325·20e-6/(8.314462618·273.15) = 8.922846...e-4 mol/s
   FE = n_e·F·(ppm·1e-6)·n_dot/|I|·100 */
var ndot = 101325 * 20e-6 / 60 / (8.314462618 * 273.15);
function feGas(ne, ppm) { return ne * F * ppm * 1e-6 * ndot / 0.1 * 100; }
[["2MeC5H12", 100, 38, 5.452615333284645], ["c3C6H12", 40, 36, 2.0662542315604973], ["t3C6H12", 60, 36, 3.099381347340745], ["H2", 5000, 2, 14.348987719170117]].forEach(function (x) {
  var v = feGas(x[2], x[1]);
  ok(S.PRESETS[x[0]].n === x[2], x[0] + " catalog n");
  ok(near(v, x[3], 1e-9), x[0] + " FE hand value " + v);
});
/* constants check against the stability core */
var c = S.cond(Object.assign(S.migrate(S.defaults()), { I_mA: "100", area: "1", flow: "20" }));
ok(near(c.ndot, ndot, 1e-12), "core molar flow " + c.ndot);
ok(near(S.F, F, 1e-9), "F");

/* 3. classes */
[["H2", "HER"], ["CO", "CO"], ["CH4", "hydrocarbon"], ["C6H14", "hydrocarbon"], ["t2C6H12", "hydrocarbon"], ["HCOO", "oxygenate"], ["EtOH", "oxygenate"], ["MeOH", "oxygenate"]].forEach(function (x) {
  ok(UC.catalogClass(Object.assign({ id: x[0] }, S.PRESETS[x[0]])) === x[1], x[0] + " -> " + x[1] + " (got " + UC.catalogClass(Object.assign({ id: x[0] }, S.PRESETS[x[0]])) + ")");
});
ok(UC.carbonOf("C6H14") === 6 && UC.carbonOf("CH4") === 1 && UC.carbonOf("H2") === 0 && UC.carbonOf("C2H5OH") === 2, "carbonOf");

/* 4. user compound validation */
var v1 = UC.validate({ name: "2-Methylhexane", n: "44", phase: "gas", formula: "C7H16", cls: "hydrocarbon", cnum: "" }, []);
ok(v1.ok && v1.value.cnum === 7 && v1.value.n === 44, "valid user compound, C number from formula: " + JSON.stringify(v1));
ok(!UC.validate({ name: "Bad n", n: "2.5", phase: "gas", cls: "hydrocarbon" }, []).ok, "non-integer n rejected");
ok(!UC.validate({ name: "Bad n", n: "0", phase: "gas", cls: "hydrocarbon" }, []).ok, "zero n rejected");
ok(!UC.validate({ name: "", n: "2", phase: "gas", cls: "hydrocarbon" }, []).ok, "empty name rejected");
ok(!UC.validate({ name: "No class", n: "2", phase: "gas", formula: "C2H6", cls: "" }, []).ok, "missing class rejected");
ok(UC.neFromFormula("C7H16") === 44, "neFromFormula C7H16");

/* 5. ASF hand example.
   Hydrocarbons: n=1 N=2; n=2 N=1; n=3 N=0.5.  n·N = 2, 2, 1.5; Σ = 5.5.
   W = 0.363636..., 0.363636..., 0.272727...
   ln(W/n) = ln(0.363636..) = -1.011600912 ; ln(0.181818..) = -1.704748092 ; ln(0.090909..) = -2.397895272
   equally spaced x -> slope = (y3 − y1)/2 = −0.693147181 = −ln 2 ; intercept = mean(y) − slope·mean(x) = −0.318453731 ; alpha = 0.5 ; R² = 1 */
var h = UC.asfFit([{ cnum: 1, N: 2 }, { cnum: 2, N: 1 }, { cnum: 3, N: 0.5 }]);
ok(h.ok && h.points === 3, "ASF 3 points");
ok(near(h.table[0].W, 2 / 5.5, 1e-12) && near(h.table[2].W, 1.5 / 5.5, 1e-12), "W_n");
ok(near(h.slope, -Math.log(2), 1e-12), "slope −ln2, got " + h.slope);
ok(near(h.intercept, Math.log(1 / 5.5) + 2 * Math.log(2), 1e-12), "intercept, got " + h.intercept);
ok(near(h.alpha, 0.5, 1e-12), "alpha 0.5, got " + h.alpha);
ok(near(h.r2, 1, 1e-12), "R² 1");
/* isomers summed: n=6 from 2-methylpentane (N=0.3) + hexane (0.2) + cis/trans-3-hexene (0.1, 0.1) -> N_6 = 0.7 */
var iso = UC.asfFit([{ cnum: 1, N: 1 }, { cnum: 6, N: 0.3 }, { cnum: 6, N: 0.2 }, { cnum: 6, N: 0.1 }, { cnum: 6, N: 0.1 }]);
ok(iso.table.length === 2 && near(iso.table[1].N, 0.7, 1e-12), "isomers summed at n=6");
/* two points: slope = y2 − y1 */
var two = UC.asfFit([{ cnum: 1, N: 0.072364 }, { cnum: 2, N: 0.0289456 }]);
ok(near(two.slope, two.table[1].y - two.table[0].y, 1e-12) && two.points === 2 && near(two.r2, 1, 1e-12), "two-point slope");
/* fewer than 2 carbon numbers */
var one = UC.asfFit([{ cnum: 2, N: 1 }, { cnum: 2, N: 3 }]);
ok(!one.ok && one.reason === "Not enough carbon numbers (need ≥2)", "single carbon number -> message");
ok(!UC.asfFit([]).ok, "empty -> not ok");
/* zero / missing values ignored; gaps not fitted */
var gap = UC.asfFit([{ cnum: 1, N: 2 }, { cnum: 2, N: 0 }, { cnum: 3, N: 0.5 }, { cnum: null, N: 5 }]);
ok(gap.points === 2, "zeros and missing C numbers excluded, points " + gap.points);

if (fails.length) { console.log("FAIL " + fails.length + "/" + n); fails.forEach(function (f) { console.log(" - " + f); }); process.exit(1); }
console.log("test-v180: all " + n + " checks passed");
