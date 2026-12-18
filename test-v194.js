#!/usr/bin/env node
/* v1.9.4 unit tests: exported Excel labels carry no stale feature version tags; Class_breakdown title uses APP_VERSION. */
var fs = require("fs");
var app = fs.readFileSync("./app.js", "utf8"), st = fs.readFileSync("./stability/stability-core.js", "utf8");
var ver = (fs.readFileSync("./version.js", "utf8").match(/APP_VERSION = "([^"]+)"/) || [])[1];
var fails = [], n = 0;
function ok(c, m) { n++; if (!c) fails.push(m); console.log((c ? "PASS " : "FAIL ") + m); }
ok(ver === "1.9.4", "version 1.9.4 (got " + ver + ")");
ok(fs.readFileSync("./sw.js", "utf8").indexOf('"fecalc-" + self.APP_VERSION') > -1, "service worker cache name derives from APP_VERSION");
ok(app.indexOf('aoa.push(["FE by product class (v" + (root.APP_VERSION || "") + ")"])') > -1, "Class_breakdown!A1 title built from APP_VERSION");
ok(app.indexOf('["minus_sign_all_potentials",') > -1, "Meta_notes minus_sign_all_potentials label without version tag");
ok(app.indexOf('put("BN9", "Potential sign");') > -1, "Run BN9 label without version tag");
ok(app.indexOf('put("BF" + t, "Averaging window");') > -1, "Run averaging-window label without version tag");
ok(app.indexOf('put("A" + x0, "Additional products: ') > -1, "Run additional-products label without version tag");
ok(app.indexOf('put("A" + t0, "C1-C6 breakdown: hydrocarbons and oxygenates");') > -1, "C1-C6 title without version tag");
ok(st.indexOf('"User compound: n entered') > -1, "stability meta note without version tag");
/* every quoted string literal that is not a comment line: no "(v1.x.y)" tags except the dynamic APP_VERSION title */
function stale(src) {
  var bad = [];
  src.split("\n").forEach(function (line, i) {
    var t = line.trim(); if (/^(\/\*|\*|\/\/)/.test(t)) return;
    var code = line.replace(/\/\*.*?\*\//g, "");
    var lits = code.match(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g) || [];
    lits.forEach(function (l) { if (/\(v1\.[0-9]/.test(l)) bad.push((i + 1) + ": " + l); });
  });
  return bad;
}
var b1 = stale(app), b2 = stale(st);
ok(!b1.length, "app.js: no hardcoded (v1.x) tags in string literals " + JSON.stringify(b1));
ok(!b2.length, "stability-core.js: no hardcoded (v1.x) tags in string literals " + JSON.stringify(b2));
ok(!/ste[v]e/i.test(app + st), "no personal names");
if (fails.length) { console.log("test-v194: %d/%d passed; failures: %s", n - fails.length, n, fails.join("; ")); process.exit(1); }
console.log("test-v194: %d/%d passed", n, n);
