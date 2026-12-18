#!/usr/bin/env node
/* v1.9.3 unit tests: Class_breakdown extended with partial current density and C1-C6 tables (static checks of app.js + version). */
var fs = require("fs");
var src = fs.readFileSync("./app.js", "utf8");
var fails = [], n = 0;
function ok(c, m) { n++; if (!c) fails.push(m); console.log((c ? "PASS " : "FAIL ") + m); }

ok(/APP_VERSION = "1\.9\.[0-9]+"/.test(fs.readFileSync("./version.js", "utf8")), "version 1.9.x");
ok(fs.readFileSync("./sw.js", "utf8").indexOf('"fecalc-" + self.APP_VERSION') > -1, "service worker cache name derives from APP_VERSION");

var ex = src.slice(src.indexOf("function classExtras("), src.indexOf("function addClassSheetPlain("));
ok(ex.length > 100, "classExtras present");
ok(ex.indexOf('put("I3", "j (mA cm^-2)")') > -1, "per-product j column header");
ok(ex.indexOf('"/100*" + J + ")"') > -1 && ex.indexOf('var J = sn + "$F$7";') > -1, "j_i = FE_i/100 x |j| with |j| from run-sheet F7");
ok(ex.indexOf('"SUMIF(" + rngC + ",A" + rr + "," + rngI + ")"') > -1, "class j = SUMIF over the Class column of per-product j");
ok(ex.indexOf('"SUMIFS(" + T[1] + "," + rngC + \',"\' + g[1] + \'",\' + rngCn + "," + n2 + ")"') > -1, "C1-C6 cells are SUMIFS by class and C number");
ok(ex.indexOf('"SUM(B" + rr + ":G" + rr + ")"') > -1, "row total = SUM of C1-C6");
ok(ex.indexOf('["hydrocarbon", "Hydrocarbons"], ["oxygenate", "Oxygenates"]') > -1, "two rows: Hydrocarbons, Oxygenates");
ok(ex.split("n2 <= 6").length === 2 && ex.indexOf("+r.cnum === n") > -1, "six columns C1-C6; cached sums keyed by C number");
ok(ex.indexOf("r.cnum != null && +r.cnum === n") > -1, "compounds without a C number are left out");
ok(src.indexOf("classExtras(cs, function (a1, v) {\n      if (v && typeof v === \"object\") { ws[a1]") > -1 && src.indexOf("classExtras(cs, function (a1, v)") > -1, "plain (SheetJS) and styled (ExcelJS) exports both add the tables");
ok(src.indexOf("var D = avgData(L.order, L.results);\n    var rows = [], byId = {};") > -1, "cached Class_breakdown gas FE uses the averaging window");
ok(/var jabs = avgData\(L\.order, L\.results\)/.test(src), "run-sheet F7 |j| uses the averaging window");
ok(src.indexOf("mean over injections with data") === -1 || src.indexOf('aoa.push(["Gas FE = mean over the averaged injections') > -1, "Class_breakdown note mentions the averaged injections");
ok(!/ste[v]e/i.test(src) , "no personal names in app.js");

if (fails.length) { console.log("test-v193: %d/%d passed; failures: %s", n - fails.length, n, fails.join("; ")); process.exit(1); }
console.log("test-v193: %d/%d passed", n, n);
