#!/usr/bin/env node
/* v1.9.0 unit tests: auto-save helpers (per-entry opt-out, SGT time) and version. */
var store = {};
global.localStorage = { getItem: function (k) { return k in store ? store[k] : null; }, setItem: function (k, v) { store[k] = String(v); } };
var A = require("./autosave.js");
var fails = [], n = 0;
function ok(c, m) { n++; if (!c) fails.push(m); }
ok(A.isOff("a") === false, "default: not opted out");
A.setOff("a", true);
ok(A.isOff("a") === true && A.isOff("b") === false, "opt-out remembered per entry");
A.setOff("a", false);
ok(A.isOff("a") === false, "opt-in again");
ok(A.hhmmSGT(new Date("2026-12-17T00:29:00Z")) === "08:29", "SGT time 08:29, got " + A.hhmmSGT(new Date("2026-12-17T00:29:00Z")));
ok(A.hhmmSGT(new Date("2026-12-17T16:05:00Z")) === "00:05", "SGT midnight, got " + A.hhmmSGT(new Date("2026-12-17T16:05:00Z")));
var v = require("fs").readFileSync("./version.js", "utf8");
ok(/APP_VERSION = "1\.9\.[0-9]+"/.test(v), "version 1.9.x");
ok(require("fs").readFileSync("./sw.js", "utf8").indexOf("./autosave.js") > -1, "autosave.js cached by service worker");
if (fails.length) { console.log("FAIL " + fails.length + "/" + n); fails.forEach(function (f) { console.log(" - " + f); }); process.exit(1); }
console.log("test-v190: all " + n + " checks passed");
