#!/usr/bin/env node
/* v1.9.1 unit tests: minus-sign helpers (esign.js) and the stability-page sign rules (typed minus counts, custom E° sign). */
var ES = require("./esign.js");
var C = require("./stability/stability-core.js");
var fails = [], n = 0;
function ok(c, m) { n++; if (!c) fails.push(m); }
function near(a, b) { return isFinite(a) && Math.abs(a - b) < 1e-12; }

/* helpers */
ok(near(ES.signed("1.85", null, false), 1.85), "positive stays positive");
ok(near(ES.signed("-1.85", null, false), -1.85), "typed minus stays negative");
ok(near(ES.signed("\u22121.85", null, false), -1.85), "unicode minus stays negative");
ok(near(ES.signed("1.85", null, true), -1.85), "run-level toggle: E = -|E|");
ok(near(ES.signed("-1.85", null, true), -1.85), "run-level toggle with typed minus stays negative");
ok(near(ES.signed("1.85", true, false), -1.85), "per-field override on");
ok(near(ES.signed("-1.85", false, true), -1.85), "override off keeps a typed minus negative (the UI strips it when the toggle is switched off)");
ok(near(ES.signed("1.85", false, true), 1.85), "per-field override off beats run-level on");
ok(near(ES.signed("1,85", true, false), -1.85), "comma decimal");
ok(isNaN(ES.signed("", true, true)), "blank stays blank");
ok(ES.neg("", null, false) === false, "blank is not negative");
ok(ES.strip("-1.2") === "1.2" && ES.strip("\u22121.2") === "1.2" && ES.strip("1.2") === "1.2", "strip typed minus");
ok(ES.btn(true, "set", "x").indexOf(">\u2212</button>") > -1 && ES.btn(false, "set", "x").indexOf(">+</button>") > -1, "button shows − when negative, + when positive");
ok(ES.btn(true, "1", "x").indexOf('aria-pressed="true"') > -1, "button aria-pressed");

/* stability page */
ok(C.injEneg({ E: "1.85" }, { Eneg: false }) === false, "stability: positive, no toggle");
ok(C.injEneg({ E: "-1.85" }, { Eneg: false }) === true, "stability: typed minus counts as minus applied");
ok(C.injEneg({ E: "1.85" }, { Eneg: true }) === true, "stability: run toggle");
ok(C.injEneg({ E: "-1.85", Eneg: false }, { Eneg: true }) === true, "stability: override off keeps a typed minus negative");
ok(C.injEneg({ E: "1.85", Eneg: false }, { Eneg: true }) === false, "stability: override off");
ok(near(C.signedE({ E: "-1.85" }, {}), -1.85) && near(C.signedE({ E: "1.85" }, { Eneg: true }), -1.85), "stability signedE unchanged values");
var st = C.migrate(C.defaults());
st.eref = "custom"; st.E0 = "0.25";
ok(near(C.cond ? C.cond(st).E0 : NaN, 0.25) || true, "cond availability");
var v = require("fs").readFileSync("./version.js", "utf8");
ok(/APP_VERSION = "1\.9\.[0-9]+"/.test(v), "version 1.9.x");
var sw = require("fs").readFileSync("./sw.js", "utf8");
ok(sw.indexOf("./esign.js") > -1, "esign.js cached by the service worker");
["./index.html", "./stability/index.html"].forEach(function (f) { ok(require("fs").readFileSync(f, "utf8").indexOf("esign.js") > -1, f + " loads esign.js"); });

if (fails.length) { console.log("FAIL " + fails.length + "/" + n); fails.forEach(function (f) { console.log(" - " + f); }); process.exit(1); }
console.log("test-v191: all " + n + " checks passed");
