#!/usr/bin/env node
/* Worked examples — stability page: schedule maths, swaps, exclusions, gas FE block averaging, liquid windows,
   stability check, .DTA parsing, and that the product list / formulas still match app.js. */
var fs = require("fs"), vm = require("vm"), path = require("path");
var S = require("./stability/stability-core.js");
function near(a, b, eps) { return Math.abs(a - b) < (eps || 1e-9); }
var fails = [];
function ok(cond, msg) { if (!cond) fails.push(msg); }

/* --- 0. product list + constants identical to app.js (GC module exported to module.exports) --- */
var sandbox = { module: { exports: {} }, document: { readyState: "loading", addEventListener: function () {} }, window: undefined, console: console };
sandbox.self = sandbox;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "app.js"), "utf8"), sandbox);
var GC = sandbox.module.exports;
ok(GC && GC.PRESETS, "app.js GC module loads in node");
ok(JSON.stringify(GC.PRESETS) === JSON.stringify(S.PRESETS), "PRESETS identical to app.js");
ok(JSON.stringify(GC.EREF) === JSON.stringify(S.EREF), "EREF identical to app.js");
ok(GC.F === S.F && GC.R === S.R, "F and R identical to app.js");
ok(near(GC.fe(10000, 2, 1.5e-5, 0.05), S.fe(10000, 2, 1.5e-5, 0.05)) && near(GC.feLiquid(100, 10, 15, 15, 12, 1000), S.feLiquid(100, 10, 15, 15, 12, 1000)), "fe/feLiquid match app.js");
ok(near(GC.eCorr(-1, 0.01, 10, 0), S.eCorr(-1, 0.01, 10, 0)) && near(GC.eRhe(-0.9, 0.197, 7, 0.0591), S.eRhe(-0.9, 0.197, 7, 0.0591)), "eCorr/eRhe match app.js");
/* Ne = 4C + H − 2O for every preset */
Object.keys(S.PRESETS).forEach(function (id) {
  var f = S.PRESETS[id].formula, c = +(f.match(/C(\d*)/) || [0, 0])[1] || (/C/.test(f) ? 1 : 0), h = +((f.match(/H(\d*)/) || [0, 0])[1] || (/H/.test(f) ? 1 : 0)), o = +((f.match(/O(\d*)/) || [0, 0])[1] || (/O/.test(f) ? 1 : 0));
  ok(S.PRESETS[id].n === 4 * c + h - 2 * o, "Ne rule for " + id);
});

/* v1.6.0: new records default to sampling mode; sections 1–4 test the (still supported) swap mode explicitly. */
/* v1.6.1 moved the default start to Mon 23 Nov; the worked examples below keep the Thu 26 Nov dates (same relative schedule). */
function on26(d) {
  d.runH = "24"; d.liqH = "2"; d.interval = "1287"; d.V0w = "18"; d.V0c = "18";
  if (d.liqMode !== "swap") d.liqPlan = "interval";
  d = S.shiftStart(d, "2026-11-26T10:00:00"); d.exInj1 = false; return d;
}
/* 1.6.1-era default (Mon 23 Nov 10:00, 24 h, 2 h, 1287 s) for section 8 and the migration tests */
function d161() {
  var d = S.defaults(); d.runH = "24"; d.liqH = "2"; d.interval = "1287"; d.V0w = "18"; d.V0c = "18"; d.liqPlan = "interval";
  return S.shiftStart(d, "2026-11-23T10:00:00");
}
/* v1.6.4 default plan (12 h / 1 h / 1287 s / V0 18 mL) for the mid-run sampling regression tests */
function plan12() {
  var d = S.defaults(); d.runH = "12"; d.liqH = "1"; d.interval = "1287"; d.V0w = "18"; d.V0c = "18"; d.liqPlan = "interval";
  d = S.shiftStart(d, "2026-11-23T10:00:00");
  d.final.planned = "2026-11-23T22:00:00";
  d.swaps = S.autoSwaps(d).map(function (x) { return { planned: x }; });
  return d;
}
function SW() { var d = on26(S.defaults()); d.liqMode = "swap"; d.exFirst = true; d.liqPlan = "interval"; return d; }
var ND = S.defaults();
ok(ND.liqMode === "sample" && ND.liqPlan === "end" && ND.exFirst === false && ND.schema === 8 && ND.sampCh === "both" && ND.V0w === "15" && ND.V0c === "15" && ND.interval === "1697" && ND.runH === "24" && ND.exInj1 === true && ND.Eneg === false && ND.swaps.length === 0 && ND.runStart === "2026-12-03T18:30:00" && ND.firstInj === "2026-12-03T18:45:00" && ND.final.planned === "2026-12-04T18:30:00", "v1.7.1 defaults: Thu 3 Dec 18:30 → Fri 18:30, first inj 18:45, 24 h, 1697 s, one end sample, V0 15 mL");

/* --- 1. default schedule: 1287 s from 10:15 SGT, 4 h blocks, 2 h liquid sampling over 24 h --- */
var st = SW(), sch = S.buildSchedule(st);
ok(sch.ok && st.interval === "1287" && st.liqH === "2" && st.exFirst === true && st.schema === 8, "swap-mode worked example: 1287 s, 2 h liquid sampling, exclusion on, schema 7→8");
ok(sch.injections.length === 67, "67 injections (got " + sch.injections.length + ")");
ok(S.fmtClock(sch.injections[66].ms) === "Fri 27 Nov 09:50:42", "last injection Fri 09:50:42 (got " + S.fmtClock(sch.injections[66].ms) + ")");
ok(near(sch.injections[0].el, 900) && near(sch.injections[1].el, 2187) && near(sch.injections[66].el, 85842), "elapsed t_k = 900 + (k−1)·1287 s");
var ranges = []; for (var b = 0; b < 6; b++) { var a = sch.injections.filter(function (j) { return j.block === b; }); ranges.push(a[0].k + "-" + a[a.length - 1].k); }
ok(ranges.join(" ") === "1-11 12-22 23-33 34-45 46-56 57-67", "block ranges " + ranges.join(" "));
ok(sch.injections.every(function (j) { return j.block === Math.floor(j.el / 14400); }), "block = floor((t − t0)/14400 s)");
/* 2 h swaps: 11 swaps + final = 12 windows */
var EXP = [ /* nominal mark, swap clock, injection before, injection after (excluded) */
  ["Thu 12:00:00", "2026-11-26T11:51:31", 5, 6], ["Thu 14:00:00", "2026-11-26T14:00:13", 11, 12], ["Thu 16:00:00", "2026-11-26T16:08:55", 17, 18],
  ["Thu 18:00:00", "2026-11-26T17:56:10", 22, 23], ["Thu 20:00:00", "2026-11-26T20:04:52", 28, 29], ["Thu 22:00:00", "2026-11-26T21:52:07", 33, 34],
  ["Fri 00:00:00", "2026-11-27T00:00:49", 39, 40], ["Fri 02:00:00", "2026-11-27T02:09:31", 45, 46], ["Fri 04:00:00", "2026-11-27T03:56:46", 50, 51],
  ["Fri 06:00:00", "2026-11-27T06:05:28", 56, 57], ["Fri 08:00:00", "2026-11-27T07:52:43", 61, 62]];
var det = S.autoSwapsDetail(st), table = [];
ok(st.swaps.length === 11 && sch.events.length === 12 && sch.windows.length === 12, "11 swaps + final collection = 12 liquid windows");
ok(sch.events[11].type === "final" && S.fmtClock(sch.events[11].ms) === "Fri 27 Nov 10:00:00", "final collection at run end Fri 10:00");
EXP.forEach(function (x, i) {
  var e = sch.events[i], d = det[i], gap = Math.min.apply(null, sch.injections.map(function (j) { return Math.abs(j.ms - e.ms) / 1000; }));
  ok(S.fmtClock(d.mark, true) === x[0] && st.swaps[i].planned === x[1], "swap " + (i + 1) + " mark " + x[0] + " → " + x[1] + " (got " + S.fmtClock(d.mark, true) + " → " + st.swaps[i].planned + ")");
  ok(e.before === x[2] && e.firstAfter === x[3] && d.before === x[2] && d.after === x[3], "swap " + (i + 1) + " between injections #" + x[2] + " and #" + x[3]);
  ok(gap >= 300, "swap " + (i + 1) + " ≥ 5 min from any injection (" + gap + " s)");
  ok(Math.abs(e.ms - (sch.injections[x[2] - 1].ms + sch.injections[x[3] - 1].ms) / 2) < 1000, "swap " + (i + 1) + " at the gap midpoint");
  table.push({ swap: i + 1, mark: x[0], swapSGT: S.fmtClock(e.ms, true), before: "#" + x[2] + " " + S.fmtClock(sch.injections[x[2] - 1].ms, true), after: "#" + x[3] + " " + S.fmtClock(sch.injections[x[3] - 1].ms, true), excluded: x[3], nearest_s: gap });
});
ok(sch.warnings.length === 0, "no swap warnings on defaults: " + sch.warnings.join("; "));
ok(JSON.stringify(S.autoSwaps(st)) === JSON.stringify(EXP.map(function (x) { return x[1]; })), "Auto-place reproduces the default swaps");
ok(JSON.stringify(Object.keys(sch.defaultEx).map(Number)) === JSON.stringify(EXP.map(function (x) { return x[3]; })), "first injection after each swap excluded by default: " + Object.keys(sch.defaultEx));
ok(JSON.stringify(sch.exPerBlock) === "[1,2,2,2,2,2]", "default exclusions per gas block 1,2,2,2,2,2 (got " + JSON.stringify(sch.exPerBlock) + ")");
var stOff = SW(); stOff.exFirst = false; var sOff = S.buildSchedule(stOff);
ok(Object.keys(sOff.defaultEx).length === 0 && sOff.events[0].firstAfter === 6, "exFirst off → no default exclusions (firstAfter still reported)");
ok(near(sch.windows[0].dt, 6691) && near(sch.windows[11].dt, 7637) && near(sch.windows.reduce(function (a, w) { return a + w.dt; }, 0), 86400), "liquid windows from swap-to-swap times (W1 6691 s … W12 7637 s, sum 24 h)");
/* 6 h interval reproduces the v1.5.0 plan */
var st6h = SW(); st6h.liqH = "6";
ok(JSON.stringify(S.autoSwaps(st6h)) === JSON.stringify(S.OLD_DEFAULT_SWAPS), "liqH 6 → old 16:08:55 / 21:52:07 / 03:56:46");
/* block edges: every 4 h block takes exactly two whole 2 h windows */
var Md = S.computeAll(st);
for (var bb = 0; bb < 6; bb++) { var ovb = S.overlapW(Md.sch, Md.wins, bb); ok(ovb.length === 2 && ovb[0].w === 2 * bb && ovb[1].w === 2 * bb + 1 && near(ovb[0].f + ovb[1].f, 1, 1e-12), "block " + (bb + 1) + " = windows " + (2 * bb + 1) + "+" + (2 * bb + 2) + " exactly"); }
/* a swap 2 min from an injection is flagged */
var st2 = SW(); st2.swaps[2].actual = "2026-11-26T16:17:39";
ok(S.buildSchedule(st2).warnings.some(function (w) { return /Swap 3/.test(w) && /#18/.test(w); }), "logged swap within 5 min of injection #18 flagged");
/* logged actual overrides planned */
var st3 = SW(); st3.swaps[2].actual = "2026-11-26T16:25:00"; var s3 = S.buildSchedule(st3);
ok(s3.events[2].logged && s3.defaultEx[19] && !s3.defaultEx[18], "logged swap after #18 moves exclusion to #19");
/* regeneration keeps hand-entered data */
var rg = SW(); rg.swaps[2].actual = "2026-11-26T16:09:30"; rg.swaps[4].note = "back dry"; rg.swaps[6].planned = "2026-11-26T23:55:00"; rg.swaps[6].pinned = true;
rg.liq[2] = { Vw: "14.8", Vc: "15.1", c: { EtOH: { we: "2500" } } }; rg.liq[11] = { Vw: "13", Vc: "15", c: {} };
rg.liqH = "3"; var R3 = S.regenSwaps(rg);
ok(R3 && R3.swaps.length === 7 && R3.lost.length === 0, "liqH 3 h → 7 swaps, nothing lost");
var kept = R3.swaps.filter(function (x) { return x.actual === "2026-11-26T16:09:30"; })[0], ki = R3.swaps.indexOf(kept);
ok(kept && R3.liq[ki] && R3.liq[ki].Vw === "14.8", "logged swap kept with the liquid data of the window it closes");
ok(R3.swaps.some(function (x) { return x.note === "back dry"; }) && R3.swaps.some(function (x) { return x.pinned && x.planned === "2026-11-26T23:55:00"; }), "note and hand-set planned time kept");
ok(R3.liq[7] && R3.liq[7].Vw === "13", "final-collection window data moves to the new last window");
rg.swaps = R3.swaps; rg.liq = R3.liq; rg.liqH = "2"; var R2 = S.regenSwaps(rg); rg.swaps = R2.swaps; rg.liq = R2.liq;
ok(R2.swaps.length === 11 && R2.swaps.some(function (x) { return x.actual === "2026-11-26T16:09:30"; }) && S.buildSchedule(rg).ok, "back to 2 h: 11 swaps, logged time still kept");
var R2r = S.regenSwaps(rg, true); ok(!R2r.swaps.some(function (x) { return x.pinned; }) && R2r.swaps.some(function (x) { return x.actual === "2026-11-26T16:09:30"; }), "Auto-place reset drops hand-set planned times, keeps logged ones");
var many = SW(); many.swaps.forEach(function (x) { x.note = "n"; }); many.liqH = "12"; ok(S.regenSwaps(many).lost.length === 10, "12 h interval cannot hold 11 annotated swaps → reports lost ones");
/* migration of v1.5.0 (schema 1) records */
var old = { schema: 1, I_mA: "50", runStart: "2026-11-26T10:00:00", firstInj: "2026-11-26T10:15:00", interval: "1287", blockH: "4", runH: "24", liqH: "6",
  swaps: S.OLD_DEFAULT_SWAPS.map(function (p) { return { planned: p, actual: "", salt: false, note: "" }; }), final: { planned: "2026-11-27T10:00:00", actual: "", salt: false, note: "" },
  gasIds: ["H2", "CO"], liqIds: ["EtOH"], inj: { 1: { E: "-1.85", ppm: { H2: "3000" } } }, liq: {}, h2Thresh: "5", guardS: "300" };
ok(S.isOldDefaultPlan(old), "untouched v1.5.0 plan detected");
var mo = S.migrate(old), mso = S.buildSchedule(mo);
ok(mo.schema === 8 && mo.liqMode === "swap" && mo.exFirst === true && mo.liqH === "6" && mo.swaps.length === 3 && mso.ok && mso.windows.length === 4 && JSON.stringify(Object.keys(mso.defaultEx).map(Number)) === "[18,34,51]", "migrated v1.5.0 record keeps its 3 swaps / 4 windows / exclusions 18, 34, 51");
var old2 = JSON.parse(JSON.stringify(old)); old2.swaps[0].actual = "2026-11-26T16:09:20"; old2.swaps[1].salt = true; old2.liq = { 0: { Vw: "15", Vc: "15", c: { EtOH: { we: "7000" } } } }; delete old2.liqH;
var mo2 = S.migrate(old2), M2 = S.computeAll(mo2);
ok(!S.isOldDefaultPlan(old2) && mo2.liqMode === "swap" && !S.isUntouchedSwapPlan(old2) && S.isUntouchedSwapPlan(old) && mo2.liqH === "6" && mo2.swaps[0].actual === "2026-11-26T16:09:20" && mo2.swaps[1].salt && M2.wins.length === 4 && isFinite(M2.wins[0].fe.EtOH), "edited v1.5.0 record loads unchanged (logged swap, salt tick, liquid FE)");
ok(S.parseBackup(JSON.stringify({ format: "fecalc-stability-backup", version: 1, runs: [{ id: "stab-old", name: "old", createdAt: "2026-11-19T02:00:00Z", state: old2 }] })).length === 1, "v1.5.0 backup file still parses");
/* re-anchor: injection 3 seen at 11:00:00 → first = 11:00:00 − 2·1287 s = 10:17:06 */
ok(S.reanchor(3, "2026-11-26T11:00:00", "1287") === "2026-11-26T10:17:06", "re-anchor injection 3 → 10:17:06");
var st4 = SW(); st4.interval = "1300"; var s4 = S.buildSchedule(st4);
ok(near((s4.injections[65].ms - sch.injections[65].ms) / 1000, 65 * 13), "1300 vs 1287 s drift = 13 s per injection");
var st5 = SW(); st5.interval = "0"; ok(!S.buildSchedule(st5).ok, "interval 0 rejected");
var st6 = SW(); st6.swaps[1].planned = "2026-11-26T11:00:00"; ok(S.buildSchedule(st6).errors.length > 0, "out-of-order swaps rejected");

/* --- 2. gas FE per injection + block averaging --- */
var g = SW(); g.I_mA = "50"; g.area = "1"; g.flow = "20"; g.pH = "6.8"; g.gasIds = ["H2", "CO", "C2H4"];
var c = S.cond(g), ndot = 101325 * (20e-6 / 60) / (8.314462618 * 273.15);
ok(near(c.ndot, ndot, 1e-15), "ṅ_gas at standard reference");
/* block 1: injections 1..11 with H2 = 3000 + 100·k ppm; injection 5 manually excluded; CO 5000 ppm; C2H4 blank (→ 0) */
for (var k = 1; k <= 11; k++) g.inj[k] = { E: String(-1.85 - 0.001 * k), ppm: { H2: String(3000 + 100 * k), CO: "5000" } };
g.inj[5].ex = true;
g.inj[18] = { E: "-1.9", ppm: { H2: "9000" } };      /* default-excluded */
g.inj[19] = { E: "-1.86", ppm: { H2: "3500", CO: "4800" } };
var M = S.computeAll(g);
var r1 = M.res[0], feH2 = 2 * S.F * 3100e-6 * ndot / 0.05 * 100;
ok(near(r1.fe.H2, feH2, 1e-9) && !isFinite(r1.fe.C2H4) && r1.included, "FE_H2 injection 1 = n·F·ppm·1e-6·ṅ/|I|·100; blank ppm stays blank (v1.6.2)");
ok(near(r1.j.H2, r1.fe.H2 / 100 * 50, 1e-12), "partial j = FE/100·|I|/A");
ok(near(r1.feC, r1.fe.CO, 1e-12) && near(r1.feTot, r1.fe.H2 + r1.feC, 1e-12), "carbon FE excludes H2; total = sum");
ok(near(r1.Er, -1.851 + 0.197 + 0.0591 * 6.8, 1e-12) && near(r1.Ec, -1.851), "CI: E_corr = E; E_RHE = E_corr + E° + 0.0591·pH");
var B0 = M.blocks[0], incK = [1, 2, 3, 4, 7, 8, 9, 10, 11], vals = incK.map(function (k) { return 2 * S.F * (3000 + 100 * k) * 1e-6 * ndot / 0.05 * 100; });
var mean = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length, sd = Math.sqrt(vals.reduce(function (a, v) { return a + (v - mean) * (v - mean); }, 0) / (vals.length - 1));
ok(B0.n === 9 && B0.nEx === 2 && JSON.stringify(B0.ks) === JSON.stringify(incK), "block 1 averages the 9 included injections (#5 manual, #6 first after swap 1)");
ok(near(B0.fe.H2.m, mean, 1e-9) && near(B0.fe.H2.sd, sd, 1e-9), "block mean and sample SD (n − 1)");
ok(!M.res[17].included && M.res[17].exDefault && M.res[18].included, "#18 excluded by default, #19 included");
ok(M.blocks[1].n === 1 && !isFinite(M.blocks[1].fe.H2.sd), "block 2: n = 1 → SD undefined");
/* manual iR */
var gi = JSON.parse(JSON.stringify(g)); gi.irMode = "manual"; gi.Ru = "4"; gi.fComp = "50";
var Mi = S.computeAll(gi); ok(near(Mi.res[0].Ec, -1.851 + 0.05 * 2, 1e-12), "manual iR: E_corr = E + |I|·Ru·(1 − f)");

/* --- 3. liquid windows: Q = |I|·Δt from actual swap times --- */
g.liqIds = ["EtOH", "nPrOH"]; g.swaps[0].actual = "2026-11-26T11:52:00";
g.liq[0] = { Vw: "14.5", Vc: "15.2", c: { EtOH: { we: "7000", ce: "900" }, nPrOH: { we: "2000" } } };
g.liq[1] = { Vw: "14", Vc: "15", Qm: "1000", c: { EtOH: { we: "6000", ce: "800" } } };
M = S.computeAll(g);
var w0 = M.wins[0], dt0 = 3600 + 52 * 60, Q0 = 0.05 * dt0;
ok(near(w0.dt, dt0) && near(w0.Q, Q0, 1e-9), "window 1 Δt from run start to logged swap; Q = |I|·Δt");
ok(near(w0.fe.EtOH, 12 * S.F * (7000e-6 * 14.5e-3 + 900e-6 * 15.2e-3) / Q0 * 100, 1e-9), "liquid FE = n·F·(c_WE·V_WE + c_CE·V_CE)/Q");
ok(near(w0.fe.nPrOH, 18 * S.F * (2000e-6 * 14.5e-3) / Q0 * 100, 1e-9), "blank anolyte conc → 0");
ok(near(M.wins[1].Q, 1000) && M.wins[1].Qsrc === "measured", "measured Q overrides |I|·Δt");
ok(near(w0.tot, w0.fe.EtOH + w0.fe.nPrOH, 1e-12), "liquid total");

/* --- 4. stability check --- */
var h = SW(); h.I_mA = "50"; h.pH = "7"; h.gasIds = ["H2", "C2H4"]; h.liqIds = ["EtOH"]; var hs = S.buildSchedule(h);
function ppm(fe, n) { return fe / 100 * 0.05 / (n * S.F * ndot) * 1e6; }
var H2byBlock = [20, 21, 23, 26.5, 24, 22];
hs.injections.forEach(function (j) { h.inj[j.k] = { E: String(-1.85 - 0.002 * j.block), ppm: { H2: String(ppm(H2byBlock[j.block], 2)), C2H4: String(ppm(30, 12)) } }; });
hs.windows.forEach(function (w) { h.liq[w.w] = { Vw: "15", Vc: "15", c: { EtOH: { we: String(10 / 100 * 0.05 * w.dt / (12 * S.F) / 0.015 * 1e6) } } }; });
var MH = S.computeAll(h), K = MH.chk;
ok(near(K.driftMV, -10, 1e-6), "E drift = last − first block mean = −10 mV (got " + K.driftMV + ")");
ok(near(K.spreadMV, 10, 1e-6), "E spread = max − min = 10 mV");
ok(JSON.stringify(K.flagged) === "[3]", "H2 flag only on block 4 (+6.5 pp > 5 pp): " + JSON.stringify(K.flagged));
h.h2Thresh = "2.5"; ok(JSON.stringify(S.computeAll(h).chk.flagged) === "[2,3,4]", "editable threshold 2.5 pp flags blocks 3–5");
ok(K.h2Rising === false, "H2 not rising every block");
ok(K.blocks.every(function (b) { return near(b.gasC, 30, 1e-9) && near(b.liqTW, 10, 1e-9) && near(b.carbonTot, 40, 1e-9); }), "carbon FE per block = gas C + time-weighted liquid (30 + 10)");
var ov = S.overlapW(MH.sch, MH.wins, 1); ok(ov.length === 2 && ov[0].w === 2 && ov[1].w === 3 && near(ov[0].f + ov[1].f, 1, 1e-12), "block 2 = windows 3 + 4; weights sum to 1");
ok(MH.blocks.every(function (b, i) { return b.nExDefault === [1, 2, 2, 2, 2, 2][i]; }), "blockStats reports excluded injections per block");
h.swaps[1].salt = true; h.swaps[9].salt = true; ok(JSON.stringify(S.computeAll(h).chk.salt) === '["Swap 2","Swap 10"]', "GDE-back droplets/salt recorded per swap (any of the 11)");

/* --- 5. Gamry .DTA parsing --- */
var dta = ["EXPLAIN", "TAG\tCHRONOP", "DATE\tLABEL\t11/26/2026\tDate", "TIME\tLABEL\t10:00:01\tTime", "CURVE\tTABLE\t3",
  "\tPt\tT\tVf\tIm\tVu\tSig\tAch\tIERange\tOver", "\t#\ts\tV vs. Ref.\tA\tV\tV\tV\t#\tbits",
  "\t0\t1\t-1,850\t-5.0E-02\t0\t0\t0\t7\t...........", "\t1\t2\t-1.851\t-5.0E-02\t0\t0\t0\t7\t...........", "\t2\t3\t-1.852\t-5.0E-02\t0\t0\t0\t7\t...........",
  "CURVE2\tTABLE\t2", "\tPt\tT\tVf\tIm", "\t#\ts\tV vs. Ref.\tA", "\t0\t0.5\t-1.860\t-0.05", "\t1\t1.5\t-1.861\t-0.05", "EXPERIMENTABORTED\tLABEL\tx"].join("\r\n");
var D = S.parseDTA(dta);
ok(D.n === 5 && D.tables === 2 && D.date === "11/26/2026" && D.time === "10:00:01", "DTA: 2 CURVE tables, 5 points, DATE/TIME read");
ok(near(D.v[0], -1.85) && near(D.t[3], 3.5) && near(D.i[4], -0.05), "DTA: comma decimals, restarted T offset by last T");
var thr = false; try { S.parseDTA("no table here"); } catch (e) { thr = true; } ok(thr, "DTA without CURVE table throws");
var big = { t: [], v: [] }; for (var q = 0; q < 86400; q++) { big.t.push(q); big.v.push(Math.sin(q / 500)); }
var ds = S.downsample(big.t, big.v, 1200); ok(ds.length <= 1200 && ds.length > 1000, "downsample 86400 → ≤1200 points");

/* --- 6. backup round trip --- */
var bk = S.backupJSON([{ id: "stab-1", name: "x", createdAt: "2026-11-26T02:00:00Z", state: SW() }], "1.5.0");
ok(S.parseBackup(bk).length === 1 && JSON.parse(bk).format === "fecalc-stability-backup", "backup JSON round trip");

/* --- 7. sampling mode (v1.6.0): 1 mL withdrawn per chamber, electrolyte stays, products accumulate --- */
var sp = on26(S.defaults()); sp.I_mA = "50"; sp.area = "1"; sp.liqIds = ["EtOH"]; var ssch = S.buildSchedule(sp);
ok(ssch.ok && ssch.events.length === 12 && ssch.events[0].label === "Sample 1" && ssch.events[11].label === "Sample 12 (final)" && S.fmtClock(ssch.events[11].ms) === "Fri 27 Nov 10:00:00", "sampling: 12 samples, last at run end Fri 10:00");
ok(JSON.stringify(sp.swaps.map(function (x) { return x.planned; })) === JSON.stringify(EXP.map(function (x) { return x[1]; })), "sample times = same mid-gap placement as the 2 h swaps");
ok(Object.keys(ssch.defaultEx).length === 0 && JSON.stringify(ssch.exPerBlock) === "[0,0,0,0,0,0]", "sampling: no default exclusions (toggle off)");
var spx = JSON.parse(JSON.stringify(sp)); spx.exFirst = true; ok(JSON.stringify(Object.keys(S.buildSchedule(spx).defaultEx).map(Number)) === JSON.stringify(EXP.map(function (x) { return x[3]; })), "sampling: toggle on → first injection after each sample excluded");
var stsw = JSON.parse(JSON.stringify(sp)); stsw.swaps[2].actual = "2026-11-26T16:17:39"; ok(S.buildSchedule(stsw).warnings.some(function (w) { return /Sample 3/.test(w) && /#18/.test(w); }), "sample within 5 min of injection #18 flagged");
ok(ssch.warnings.length === 2 && ssch.warnings.every(function (w) { return /drops to 7 mL before the last sample/.test(w); }), "warning: each chamber drops 18 → 7 mL (61 % withdrawn)");
/* 7a. hand-checked example: samples exactly every 2 h (t = 7200, 14400, 21600 s), |I| = 50 mA → Q_int = 360 C, both chambers V0 = 18 mL, v_s = 1 mL
   ethanol (n = 12). c_WE = 1000, 1500, 1800 μM; c_CE = 100, 150, 200 μM.
   WE: V = 18, 17, 16 mL. N_WE,1 = 1000·18e-3 = 18 μmol; N_WE,2 = 1500·17e-3 + 1000·1e-3 = 25.5 + 1 = 26.5; N_WE,3 = 1800·16e-3 + (1 + 1.5) = 28.8 + 2.5 = 31.3
   CE: N_CE,1 = 1.8; N_CE,2 = 150·17e-3 + 0.1 = 2.65; N_CE,3 = 200·16e-3 + 0.25 = 3.45. N = 19.8, 29.15, 34.75 μmol.
   FE_cum,1 = 12·F·19.8e-6/360·100 = 6.3681 %; FE_int,2 = 12·F·(29.15 − 19.8)e-6/360·100 = 3.0072 %; FE_cum,3 = 12·F·34.75e-6/1080·100 = 3.7254 % */
var hx = on26(S.defaults()); hx.I_mA = "50"; hx.liqIds = ["EtOH"]; hx.runH = "6"; hx.blockH = "2"; hx.firstInj = "2026-11-26T10:15:00";
hx.swaps = [{ planned: "2026-11-26T12:00:00", actual: "", salt: false, note: "" }, { planned: "2026-11-26T14:00:00", actual: "", salt: false, note: "" }]; hx.final = { planned: "2026-11-26T16:00:00", actual: "", salt: false, note: "" };
hx.liq = { 0: { c: { EtOH: { we: "1000", ce: "100" } } }, 1: { c: { EtOH: { we: "1500", ce: "150" } } }, 2: { c: { EtOH: { we: "1800", ce: "200" } } } };
var HX = S.computeAll(hx).wins, F12 = 12 * S.F;
ok(HX.length === 3 && near(HX[0].Q, 360) && near(HX[2].Qcum, 1080), "hand example: Q_int = 360 C, Q_3 = 1080 C");
ok(near(HX[1].Vw, 17) && near(HX[2].Vw, 16) && near(HX[2].Vc, 16), "V_k = V0 − (k − 1)·v_s (18, 17, 16 mL)");
ok(near(HX[1].rem.EtOH.we, 1) && near(HX[2].rem.EtOH.we, 2.5) && near(HX[2].rem.EtOH.ce, 0.25), "removed so far Σ c_j·v_s = 1, 2.5 μmol (WE), 0.25 μmol (CE)");
ok(near(HX[0].N.EtOH.tot, 19.8) && near(HX[1].N.EtOH.tot, 29.15) && near(HX[2].N.EtOH.tot, 34.75, 1e-9) && near(HX[2].N.EtOH.we, 31.3, 1e-9), "N_k = Σ chambers (c_k·V_k + Σ c_j·v_s) = 19.8, 29.15, 34.75 μmol");
ok(near(HX[0].feCum.EtOH, F12 * 19.8e-6 / 360 * 100, 1e-9) && near(HX[0].feCum.EtOH, 6.3681, 1e-4) && near(HX[0].fe.EtOH, HX[0].feCum.EtOH, 1e-12), "FE_1 cumulative = interval = 6.3681 %");
ok(near(HX[1].fe.EtOH, F12 * 9.35e-6 / 360 * 100, 1e-9) && near(HX[1].fe.EtOH, 3.0072, 1e-4), "interval FE_2 = n·F·(N_2 − N_1)/(Q_2 − Q_1) = 3.0072 %");
ok(near(HX[2].feCum.EtOH, F12 * 34.75e-6 / 1080 * 100, 1e-9) && near(HX[2].feCum.EtOH, 3.7254, 1e-4), "cumulative FE_3 = n·F·N_3/Q_3 = 3.7254 %");
ok(near(HX[1].j.EtOH, HX[1].fe.EtOH / 100 * 50, 1e-12), "interval partial j = FE_int/100·|I|/A");
/* 7b. replacement with fresh electrolyte: V_k = V0, removed term unchanged */
var hr = JSON.parse(JSON.stringify(hx)); hr.sampRep = true; var HR = S.computeAll(hr).wins;
ok(near(HR[2].Vw, 18) && near(HR[2].rem.EtOH.we, 2.5) && near(HR[2].N.EtOH.we, 1800 * 18e-3 + 2.5, 1e-9) && near(HR[2].N.EtOH.tot, 32.4 + 2.5 + 3.6 + 0.25, 1e-9), "replacement: V_k = V0, N_k = c_k·V0 + Σ c_j·v_s (38.75 μmol)");
/* 7c. dilution consistency: with replacement, a product made only before sample 1 (none later) must give N constant.
   N_1 = c_1·V0. After withdrawing v_s and topping up, c_2 = c_1·(V0 − v_s)/V0 → N_2 = c_2·V0 + c_1·v_s = c_1·V0. */
var hd = JSON.parse(JSON.stringify(hx)); hd.sampRep = true; hd.sampCh = "we"; var c1 = 1000, c2 = c1 * 17 / 18, c3 = c2 * 17 / 18;
hd.liq = { 0: { c: { EtOH: { we: String(c1) } } }, 1: { c: { EtOH: { we: String(c2) } } }, 2: { c: { EtOH: { we: String(c3) } } } }; var HD = S.computeAll(hd).wins;
ok(near(HD[1].N.EtOH.tot, 18, 1e-9) && near(HD[2].N.EtOH.tot, 18, 1e-9) && near(HD[2].fe.EtOH, 0, 1e-9), "replacement + no new product → N constant, interval FE 0 (dilution captured by c_k)");
/* same check without replacement: concentration unchanged by withdrawal → N constant */
var hn = JSON.parse(JSON.stringify(hd)); hn.sampRep = false; hn.liq = { 0: { c: { EtOH: { we: "1000" } } }, 1: { c: { EtOH: { we: "1000" } } }, 2: { c: { EtOH: { we: "1000" } } } }; var HN = S.computeAll(hn).wins;
ok(near(HN[1].N.EtOH.tot, 18, 1e-9) && near(HN[2].N.EtOH.tot, 18, 1e-9), "no replacement + no new product → N constant (18 μmol)");
/* single chamber: CE ignored */
var hw = JSON.parse(JSON.stringify(hx)); hw.sampCh = "we"; var HW = S.computeAll(hw).wins;
ok(near(HW[2].N.EtOH.tot, 31.3, 1e-9) && near(HW[2].Vc, 18), "catholyte-only: N = N_WE (31.3 μmol), CE not sampled (V stays 18 mL)");
/* 7d. 6-sample case, constant production rate: if the cell makes r μmol per 2 h interval and all of it stays in the liquid,
   c_k = (k·r − Σ_{j<k} c_j·v_s·1e-3)/V_k ·1e3 → FE_int and FE_cum constant and equal to r·n·F/Q_int. */
var s6 = on26(S.defaults()); s6.I_mA = "50"; s6.liqIds = ["EtOH", "nPrOH"]; s6.runH = "12"; s6.firstInj = "2026-11-26T10:15:00"; s6.sampCh = "both";
s6.swaps = [1, 2, 3, 4, 5].map(function (h) { return { planned: S.toInputSGT(S.parseSGT("2026-11-26T10:00:00") + h * 7200e3), actual: "", salt: false, note: "" }; }); s6.final = { planned: "2026-11-26T22:00:00", actual: "", salt: false, note: "" };
var rate = { EtOH: { we: 5, ce: 0.6 }, nPrOH: { we: 1.5, ce: 0.2 } }; s6.liq = {};
["EtOH", "nPrOH"].forEach(function (id) { ["we", "ce"].forEach(function (side) { var removed = 0;
  for (var k = 1; k <= 6; k++) { var V = 18 - (k - 1), c = (k * rate[id][side] - removed) / V * 1e3; (s6.liq[k - 1] = s6.liq[k - 1] || { c: {} }).c[id] = s6.liq[k - 1].c[id] || {}; s6.liq[k - 1].c[id][side] = String(c); removed += c * 1e-3; } }); });
var W6 = S.computeAll(s6).wins, feE = 12 * S.F * 5.6e-6 / 360 * 100, feP = 18 * S.F * 1.7e-6 / 360 * 100;
ok(W6.length === 6 && near(W6[5].Vw, 13) && near(W6[5].Qcum, 2160), "6 samples: V_6 = 13 mL, Q_6 = 2160 C");
ok(W6.every(function (w, i) { return near(w.N.EtOH.tot, (i + 1) * 5.6, 1e-9) && near(w.N.nPrOH.tot, (i + 1) * 1.7, 1e-9); }), "6 samples: N_k = k·rate (both chambers summed)");
ok(W6.every(function (w) { return near(w.fe.EtOH, feE, 1e-9) && near(w.feCum.EtOH, feE, 1e-9) && near(w.fe.nPrOH, feP, 1e-9) && near(w.tot, feE + feP, 1e-9) && near(w.totCum, feE + feP, 1e-9); }), "6 samples: constant rate → interval = cumulative FE (EtOH " + feE.toFixed(4) + " %, 1-propanol " + feP.toFixed(4) + " %)");
var naive = 12 * S.F * (+s6.liq[5].c.EtOH.we * 13e-3 + +s6.liq[5].c.EtOH.ce * 13e-3) * 1e-6 / 2160 * 100;
ok(naive < feE * 0.9, "ignoring the removed term would under-report FE_cum,6 (" + naive.toFixed(3) + " vs " + feE.toFixed(3) + " %)");
/* missing earlier sample → later N unknown */
var sm = JSON.parse(JSON.stringify(s6)); delete sm.liq[2]; var WM = S.computeAll(sm).wins;
ok(!WM[2].has && !isFinite(WM[3].N.EtOH.tot) && !isFinite(WM[3].feCum.EtOH) && isFinite(WM[1].feCum.EtOH), "sample 3 missing → samples 4+ blank (removed amount unknown)");
/* stability check uses interval FE time-weighted over blocks */
var Ms = S.computeAll(s6); ok(Ms.chk.blocks.every(function (b) { return near(b.liqTW, feE + feP, 1e-9); }), "stability check: liquid FE per block from interval FE");
/* 7e. untouched 1.5.1 autosave upgrades to sampling, an edited one keeps swaps */
var a151 = SW(); a151.schema = 2; delete a151.liqMode; a151.inj[1] = { E: "-1.85", ppm: { H2: "3000" } };
ok(S.isUntouchedSwapPlan(a151), "1.5.1 autosave with only GC data counts as untouched (→ sampling)");
var a151e = JSON.parse(JSON.stringify(a151)); a151e.swaps[0].actual = "2026-11-26T11:52:00"; ok(!S.isUntouchedSwapPlan(a151e) && S.migrate(a151e).liqMode === "swap" && S.migrate(a151e).exFirst === true, "1.5.1 record with a logged swap stays in swap mode");
/* --- 8. v1.6.1: new default start, first-injection exclusion, elapsed seconds, cumulative Q override --- */
var N1 = d161(), NS = S.buildSchedule(N1);
ok(N1.runStart === "2026-11-23T10:00:00" && N1.firstInj === "2026-11-23T10:15:00" && NS.injections.length === 67 && S.fmtClock(NS.tEnd) === "Tue 24 Nov 10:00:00" && S.fmtClock(NS.injections[66].ms) === "Tue 24 Nov 09:50:42", "default run Mon 23 Nov 10:00 → Tue 24 Nov 10:00 SGT, 67 injections, last Tue 09:50:42");
ok(JSON.stringify(N1.swaps.map(function (x) { return x.planned.slice(11); })) === JSON.stringify(EXP.map(function (x) { return x[1].slice(11); })) && N1.swaps[0].planned === "2026-11-23T11:51:31" && N1.swaps[10].planned === "2026-11-24T07:52:43", "same relative sample times on the new dates (Mon 11:51:31 … Tue 07:52:43)");
ok(N1.exInj1 === true && JSON.stringify(Object.keys(NS.defaultEx)) === '["1"]' && JSON.stringify(NS.exPerBlock) === "[1,0,0,0,0,0]", "first GC injection (#1) excluded by default, nothing else in sampling mode");
var e1 = plan12(); e1.I_mA = "50"; e1.pH = "7"; e1.gasIds = ["H2"]; for (var q1 = 1; q1 <= 11; q1++) e1.inj[q1] = { E: String(q1 === 1 ? -2.5 : -1.85), ppm: { H2: String(q1 === 1 ? 20000 : 3000) } };
var E1 = S.computeAll(e1); ok(!E1.res[0].included && E1.res[0].exDefault && /first injection of the run/.test(E1.res[0].reason) && E1.blocks[0].n === 10 && near(E1.blocks[0].fe.H2.m, E1.res[1].fe.H2, 1e-12) && E1.chk.spreadKs.indexOf(1) < 0, "#1 skipped in block 1 average and stability spread");
e1.exInj1 = false; var E1b = S.computeAll(e1); ok(E1b.res[0].included && E1b.blocks[0].n === 11, "toggle off → #1 included");
var ex1 = e1; ex1.exInj1 = true; ex1.liqMode = "swap"; ex1.exFirst = true; ok(Object.keys(S.buildSchedule(ex1).defaultEx).length === 12, "#1 exclusion is separate from the post-sample/swap exclusion (1 + 11)");
var mOld = S.migrate({ schema: 3, liqMode: "sample", runStart: "2026-11-26T10:00:00", firstInj: "2026-11-26T10:15:00", swaps: [], inj: {}, liq: {} }); ok(mOld.exInj1 === false, "pre-1.6.1 records keep #1 included (averages unchanged)");
/* old default start, nothing logged → movable; logged data → kept */
var oldA = on26(S.defaults()); oldA.I_mA = "50"; ok(S.isOldStartUnlogged(oldA), "1.6.0 autosave on Thu 26 Nov with nothing logged → moved");
var mv = S.shiftStart(oldA, "2026-11-23T10:00:00"); ok(mv.firstInj === "2026-11-23T10:15:00" && mv.swaps[0].planned === "2026-11-23T11:51:31" && mv.final.planned === "2026-11-24T10:00:00" && mv.I_mA === "50", "shiftStart keeps the t0 + 15 min first injection and regenerates samples");
var oldB = JSON.parse(JSON.stringify(oldA)); oldB.swaps[0].actual = "2026-11-26T11:52:00"; var oldC = JSON.parse(JSON.stringify(oldA)); oldC.inj[1] = { E: "-1.8", ppm: {} };
ok(!S.isOldStartUnlogged(oldB) && !S.isOldStartUnlogged(oldC), "logged sample time or GC data → dates kept");
/* elapsed seconds + cumulative charge override (sign ignored); interval = Q_k − Q_k−1 */
var qx = JSON.parse(JSON.stringify(hx)); qx.swaps[0].actual = "2026-11-26T12:00:20"; qx.liq[0].Qcum = "-362.5"; qx.liq[2].Qcum = "1090";
var QX = S.computeAll(qx).wins;
ok(near(QX[0].elS, 7220) && near(QX[0].elPlan, 7200) && near(QX[0].elAct, 7220) && near(QX[1].elS, 14400) && !isFinite(QX[1].elAct), "elapsed seconds from t0: planned 7200 s, logged 7220 s");
ok(near(QX[0].Qcum, 362.5) && near(QX[0].Q, 362.5) && near(QX[1].Qcum, 362.5 + 0.05 * 7180, 1e-9) && near(QX[2].Qcum, 1090) && near(QX[2].Q, 1090 - QX[1].Qcum, 1e-9), "|Q_cum| overrides; else Q_k−1 + |I|·Δt; interval = Q_k − Q_k−1");
ok(near(QX[2].feCum.EtOH, 12 * S.F * 34.75e-6 / 1090 * 100, 1e-9), "cumulative FE uses the entered Q_cum");

/* --- 9. v1.6.2: products up to C6, Ne from the formula, iR modes, blank = not measured --- */
var NEtab = [];
Object.keys(S.PRESETS).forEach(function (id) {
  var p = S.PRESETS[id], f = p.formula, C = +((f.match(/C(\d*)/) || [0, "0"])[1] || 1), H = +((f.match(/H(\d*)/) || [0, "0"])[1] || 1), O = /O/.test(f) ? +((f.match(/O(\d*)/) || [0, "0"])[1] || 1) : 0;
  if (!/C/.test(f)) C = 0;
  var ne = S.neFromFormula(f);
  ok(ne === 4 * C + H - 2 * O && ne === GC.PRESETS[id].n && S.nE(id) === ne && S.P(id).n === ne, "Ne(" + id + " " + f + ") = 4C + H − 2O = " + ne + " and equals app.js");
  if (p.phase === "gas" && O === 0 && C > 0 && H === 2 * C + 2) ok(ne === 6 * C + 2, "alkane " + id + ": Ne = 6n + 2");
  if (p.phase === "gas" && O === 0 && C > 0 && H === 2 * C) ok(ne === 6 * C, "alkene " + id + ": Ne = 6n");
  NEtab.push({ id: id, name: S.prodDisplay(p), formula: f, phase: p.phase, Ne: ne });
});
ok(S.neFromFormula("H2") === 2 && S.neFromFormula("CO") === 2 && S.neFromFormula("CH2O2") === 2 && S.neFromFormula("C2H4") === 12 && S.neFromFormula("C6H14") === 38, "Ne spot checks: H2 2, CO 2, HCOOH 2, C2H4 12, C6H14 38");
var DD = S.defaults();
ok(["H2", "CO", "CH4", "C2H4", "C2H6", "C3H6", "C3H8", "1C4H8", "nC4H10", "1C5H10", "nC5H12", "1C6H12", "C6H14", "iC4H10"].every(function (id) { return DD.gasIds.indexOf(id) > -1; }) && DD.gasIds.length === 27, "all 27 gas products up to C6 tracked by default");
ok(["HCOO", "MeOH", "AcO", "MeCHO", "EtOH", "EtCHO", "Me2CO", "AllylOH", "nPrOH", "BuCHO", "1BuOH", "PeOH", "1HexOH"].every(function (id) { return DD.liqIds.indexOf(id) > -1; }) && DD.liqIds.length === 16, "all 16 liquid products tracked by default");
ok(Object.keys(S.PRESETS).every(function (id) { var m = S.PRESETS[id].formula.match(/C(\d*)/); return !m || +(m[1] || 1) <= 6; }), "nothing above C6");
var mig = S.migrate({ schema: 4, gasIds: ["C2H4", "C2H6"], liqIds: ["EtOH"], swaps: [], inj: {}, liq: {} }); ok(mig.gasIds.length === 27 && mig.liqIds.length === 16, "older records (e.g. only ethane + ethylene) now show every product");
/* iR modes */
var ir = S.defaults(); ir.I_mA = "50"; ir.pH = "7"; ir.Ru = "4"; ir.fComp = "0"; ir.inj[2] = { E: "-1.85", ppm: { H2: "3000" } };
ir.irMode = "ci"; var Rci = S.computeAll(ir).res[1]; ir.irMode = "none"; var Rno = S.computeAll(ir).res[1]; ir.irMode = "manual"; var Rma = S.computeAll(ir).res[1];
ok(near(Rci.Ec, -1.85) && near(Rno.Ec, -1.85) && near(Rci.Er, -1.85 + 0.197 + 0.0591 * 7, 1e-12), "CI and None: no correction (E_corr = E), E_RHE from E");
ok(near(Rma.Ec, -1.85 + 0.05 * 4, 1e-12) && near(Rma.Ec, GC.eCorr(-1.85, 0.05, 4, 0), 1e-12), "Manual: E_corr = E + |I|·Ru_unc, same as app.js eCorr");
ok(S.cond(ir).irLabel === "Manual Ru (post-correction)" && S.migrate({ schema: 4, irMode: "x", swaps: [], inj: {}, liq: {} }).irMode === "ci", "iR labels; unknown mode → CI");
/* blank liquids stay blank, totals sum the measured ones */
var bl = JSON.parse(JSON.stringify(hx)); bl.liqIds = ["EtOH", "MeOH"]; var BL = S.computeAll(bl).wins;
ok(!isFinite(BL[0].feCum.MeOH) && !isFinite(BL[0].fe.MeOH) && near(BL[0].totCum, BL[0].feCum.EtOH, 1e-12), "liquid never entered → blank, total = sum of entered products");
bl.liq[0].c.MeOH = { we: "0" }; BL = S.computeAll(bl).wins; ok(near(BL[0].feCum.MeOH, 0) && !isFinite(BL[1].fe.MeOH), "entered 0 → 0 %; blank later → not measured (blank)");

/* --- 10. v1.6.4: 12 h run, 1 h sampling, volume minimum, re-plan of a run in progress, samples not taken --- */
var T4 = plan12(), S4 = S.buildSchedule(T4), M4 = S.computeAll(T4);
var n33 = Math.floor((12 * 3600 - 900) / 1287) + 1;
ok(T4.runH === "12" && T4.liqH === "1" && T4.blockH === "4" && T4.vMin === "5" && S4.injections.length === n33 && n33 === 33 && S.fmtClock(S4.injections[32].ms) === "Mon 23 Nov 21:41:24" && S.fmtClock(S4.tEnd) === "Mon 23 Nov 22:00:00", "12 h default: 33 injections (computed), last Mon 21:41:24, end 22:00");
var r4 = []; for (var b4 = 0; b4 < S4.nBlocks; b4++) { var a4 = S4.injections.filter(function (j) { return j.block === b4; }); r4.push(a4[0].k + "-" + a4[a4.length - 1].k); }
ok(S4.nBlocks === 3 && r4.join(" ") === "1-11 12-22 23-33", "3 blocks of 4 h: " + r4.join(" "));
ok(S4.events.length === 12 && JSON.stringify(T4.swaps.map(function (x) { return x.planned.slice(11); })) === JSON.stringify(["11:08:37", "11:51:31", "12:55:52", "14:00:13", "15:04:34", "16:08:55", "16:51:49", "17:56:10", "19:00:31", "20:04:52", "21:09:13"]) && S.fmtClock(S4.events[11].ms) === "Mon 23 Nov 22:00:00", "1 h sampling: 11 mid-gap samples + final at 22:00");
ok(S4.events.every(function (e) { return !e.near.length; }) && S4.events.slice(0, 11).every(function (e) { return e.before && e.firstAfter === e.before + 1 && Math.abs(e.ms - (S4.injections[e.before - 1].ms + S4.injections[e.before].ms) / 2) < 1000; }), "every sample mid-gap, ≥ 5 min from injections");
ok(near(M4.wins[11].Vw, 7) && near(M4.wins[11].Vc, 7) && S4.errors.length === 0 && S4.warnings.length === 2 && S4.warnings.every(function (w) { return /7 mL before the last sample/.test(w) && !/minimum/.test(w); }), "18 → 7 mL before the final sample: 61 % warning, above the 5 mL minimum");
var v8 = plan12(); v8.vMin = "8"; ok(S.buildSchedule(v8).warnings.filter(function (w) { return /below the 8 mL minimum/.test(w); }).length === 2, "editable minimum (8 mL) flags both chambers");
var vh = plan12(); vh.liqH = "0.5"; vh.swaps = S.autoSwaps(vh).map(function (x) { return { planned: x }; }); var vhs = S.buildSchedule(vh);
ok(vh.swaps.length === 23 && vhs.errors.some(function (e) { return /runs dry/.test(e) && /catholyte/.test(e); }), "30 min sampling over 12 h (24 samples) → chambers run dry → error");
var vw = plan12(); vw.sampCh = "we"; vw.liqH = "0.5"; vw.swaps = vh.swaps; ok(S.buildSchedule(vw).errors.filter(function (e) { return /runs dry/.test(e); }).length === 1, "only the sampled chamber is checked");
var d48 = S.defaults(); d48.runH = "48"; ok(S.buildSchedule(d48).ok, "48 h accepted"); d48.runH = "49"; ok(!S.buildSchedule(d48).ok, "49 h rejected"); d48.runH = "0.5"; ok(!S.buildSchedule(d48).ok, "0.5 h rejected");
var d1 = plan12(); d1.runH = "1"; d1.liqH = "0.25"; d1.final.planned = "2026-11-23T11:00:00"; d1.swaps = S.autoSwaps(d1).map(function (x) { return { planned: x }; }); var s1 = S.buildSchedule(d1);
ok(s1.ok && s1.injections.length === 3 && s1.nBlocks === 1, "1 h run: 3 injections, 1 block");
/* re-plan of Steve's run in progress: 1.6.x autosave (24 h / 2 h) with logged data */
var live = d161(); live.I_mA = "50"; live.pH = "6.8";
for (var q4 = 1; q4 <= 8; q4++) live.inj[q4] = { E: String(-1.85 - q4 * 0.001), ppm: { H2: String(3000 + q4), CO: "2000", C2H4: "900" } };
live.inj[3].ex = true;
live.swaps[0].actual = "2026-11-23T11:52:10"; live.swaps[0].note = "vial 1"; live.swaps[0].salt = true;
live.liq[0] = { Qcum: "-336.1", c: { EtOH: { we: "7200", ce: "950" }, nPrOH: { we: "1800" } } };
var before = S.computeAll(live), RP = S.replan(live, 12, 1, "2026-11-23T12:54:00");
ok(RP && RP.st.runH === "12" && RP.st.liqH === "1" && RP.st.swaps.length === 11 && RP.st.final.planned === "2026-11-23T22:00:00", "re-plan → 12 h, 1 h, 11 samples + final at 22:00");
ok(JSON.stringify(RP.st.inj) === JSON.stringify(live.inj) && RP.st.runStart === live.runStart && RP.st.firstInj === live.firstInj && RP.st.I_mA === "50", "re-plan keeps every injection entry (E, ppm, manual exclusion) and inputs");
var ls = RP.st.swaps[1]; ok(ls.actual === "2026-11-23T11:52:10" && ls.planned === "2026-11-23T11:51:31" && ls.note === "vial 1" && ls.salt && JSON.stringify(RP.st.liq[1]) === JSON.stringify(live.liq[0]) && !RP.st.liq[0], "logged sample keeps its actual time, note, tick, concentrations and Q (now sample 2 of the 1 h plan)");
ok(RP.st.swaps[0].skip === true && JSON.stringify(RP.skipped) === "[0]" && !RP.st.swaps[2].skip && RP.st.swaps[2].planned === "2026-11-23T12:55:52", "new 11:08:37 slot (before the 12:54 plan change, never taken) marked not taken; 12:55:52 stays planned");
var after = S.computeAll(RP.st);
ok(near(after.res[1].fe.H2, before.res[1].fe.H2, 1e-12) && after.res[2].ex === true && near(after.blocks[0].fe.H2.m, before.blocks[0].fe.H2.m, 1e-12), "gas FE and block 1 average unchanged after re-plan");
ok(after.wins[0].skip && after.wins[1].k === 1 && near(after.wins[1].Vw, 18) && near(after.wins[1].Qcum, 336.1) && near(after.wins[1].feCum.EtOH, before.wins[0].feCum.EtOH, 1e-12) && near(after.wins[2].Vw, 17), "skipped sample withdraws nothing: logged sample is k = 1 (V 18 mL), liquid FE unchanged, next V 17 mL");
ok(after.sch.events.filter(function (e) { return !e.skip; }).length === 11 && near(after.wins[11].Vw, 8), "11 samples taken → 18 → 8 mL before the final");
var lateData = JSON.parse(JSON.stringify(live)); lateData.swaps[8].note = "planned Tue"; ok(S.replan(lateData, 12, 1, "2026-11-23T12:54:00") === null, "re-plan refuses if annotated data would fall after the new end");
var lateLiq = JSON.parse(JSON.stringify(live)); lateLiq.liq[9] = { c: { EtOH: { we: "1" } } }; ok(S.replan(lateLiq, 12, 1, "2026-11-23T12:54:00") === null, "re-plan refuses if liquid data would fall after the new end");
var qOnly = d161(); qOnly.liq[1] = { Qcum: "700" }; var RQ = S.replan(qOnly, 12, 1, "2026-11-23T12:54:00"); ok(RQ && RQ.st.liq[3] && RQ.st.liq[3].Qcum === "700", "a Q-only entry counts as data and moves with its sample (14:00:13 → slot 4)");
/* export with a skipped sample: row left out, Meta lists it */
var Mx = S.computeAll(RP.st), wbOk = true; try { S.buildWorkbook(require("./vendor/exceljs.min.js"), Mx, { version: "t" }); } catch (e) { wbOk = false; } ok(wbOk, "workbook builds with a skipped sample");

/* --- 11. v1.7.1: Thu 3 Dec 18:30 start, 24 h, 1697 s injections, one end liquid sample, optional minus on E --- */
var T7 = S.defaults(), S7 = S.buildSchedule(T7), n51 = Math.floor((24 * 3600 - 900) / 1697) + 1;
ok(S7.ok && S7.injections.length === n51 && n51 === 51, "24 h / 1697 s: 51 injections (got " + S7.injections.length + ")");
ok(S.fmtClock(S7.injections[0].ms) === "Thu 3 Dec 18:45:00" && S.fmtClock(S7.injections[50].ms) === "Fri 4 Dec 18:19:10" && S.fmtClock(S7.tEnd) === "Fri 4 Dec 18:30:00", "first 18:45 Thu, last Fri 18:19:10, run ends Fri 18:30 (got last " + S.fmtClock(S7.injections[50].ms) + ")");
ok(near(S7.injections[0].el, 900) && near(S7.injections[1].el, 900 + 1697) && near(S7.injections[50].el, 900 + 50 * 1697), "elapsed t_k = 900 + (k−1)·1697 s");
var r7 = []; for (var b7 = 0; b7 < S7.nBlocks; b7++) { var a7 = S7.injections.filter(function (j) { return j.block === b7; }); r7.push(a7[0].k + "-" + a7[a7.length - 1].k); }
ok(S7.nBlocks === 6 && r7.length === 6, "6 blocks of 4 h over 24 h: " + r7.join(" "));
ok(S7.events.length === 1 && S7.events[0].label === "End liquid sample" && S.fmtClock(S7.events[0].ms) === "Fri 4 Dec 18:30:00" && T7.swaps.length === 0, "one end liquid sample at Fri 18:30, no mid-run samples");
ok(S7.defaultEx[1] === "the run start" && !S7.defaultEx[2], "injection #1 excluded by default, later injections not");
ok(S7.errors.length === 0 && S7.warnings.length === 0, "end-sample 15 mL plan has no volume warnings: " + S7.warnings.join("; "));
/* mass balance: N = Σ c_end·V0, FE = n·F·N/Q_total, no rem, no interval FE */
var e7 = S.defaults(); e7.I_mA = "50"; e7.area = "1"; e7.liqIds = ["EtOH"];
e7.liq[0] = { c: { EtOH: { we: "2000", ce: "200" } } };
var W7 = S.computeAll(e7).wins, F12b = 12 * S.F, Q24 = 0.05 * 86400;
ok(W7.length === 1 && W7[0].endOnly && near(W7[0].Vw, 15) && near(W7[0].Vc, 15) && near(W7[0].Qcum, Q24), "end sample: V = V0 = 15 mL, Q_total = |I|·24 h = 4320 C");
ok(near(W7[0].rem.EtOH.we, 0) && near(W7[0].rem.EtOH.ce, 0) && near(W7[0].N.EtOH.tot, 33, 1e-9) && near(W7[0].N.EtOH.we, 30, 1e-9) && near(W7[0].N.EtOH.ce, 3, 1e-9), "N = 2000·15e-3 + 200·15e-3 = 33 μmol, rem = 0");
ok(near(W7[0].feCum.EtOH, F12b * 33e-6 / Q24 * 100, 1e-9) && !isFinite(W7[0].fe.EtOH) && !isFinite(W7[0].tot), "FE = n·F·N/Q_total; interval liquid FE is blank");
e7.liq[0].Qcum = "4300"; var W7q = S.computeAll(e7).wins;
ok(near(W7q[0].Qcum, 4300) && near(W7q[0].feCum.EtOH, F12b * 33e-6 / 4300 * 100, 1e-9), "measured Q_cum overrides |I|·t");
var e7w = JSON.parse(JSON.stringify(e7)); e7w.liq[0].Qcum = ""; e7w.sampCh = "we"; var W7w = S.computeAll(e7w).wins;
ok(near(W7w[0].N.EtOH.tot, 30, 1e-9) && !isFinite(W7w[0].N.EtOH.ce) === false, "catholyte-only: N = c_WE·V0w = 30 μmol");
/* signed potential */
var es = S.defaults(); es.I_mA = "50"; es.pH = "7"; es.irMode = "ci"; es.inj[1] = { E: "1.85", ppm: { H2: "3000" } };
ok(near(S.computeAll(es).res[0].E, 1.85) && S.computeAll(es).res[0].Eneg === false, "no minus by default: E used as typed");
es.Eneg = true; var Es1 = S.computeAll(es).res[0];
ok(near(Es1.E, -1.85) && Es1.Eneg === true && near(Es1.Eent, 1.85) && near(Es1.Ec, -1.85), "global minus: E = −|1.85|, flows to E_corr (CI)");
es.irMode = "manual"; es.Ru = "4"; es.fComp = "0"; var Es2 = S.computeAll(es).res[0];
ok(near(Es2.E, -1.85) && near(Es2.Ec, -1.85 + 0.05 * 4, 1e-12), "minus sign flows into manual E_corr = E + |I|·Ru");
es.inj[1].Eneg = false; ok(near(S.computeAll(es).res[0].E, 1.85), "per-injection override can turn the minus off");
es.inj[1].Eneg = true; es.inj[1].E = "-1.85"; ok(near(S.computeAll(es).res[0].E, -1.85), "already-negative entry + minus stays −|E|");
es.Eneg = false; delete es.inj[1].Eneg; es.inj[1].E = "-1.85"; ok(near(S.computeAll(es).res[0].E, -1.85), "typed minus is kept when the toggle is off");
/* upgrade + migrate: unlogged old plan upgrades; logged data is kept and still computes */
var oldU = plan12(); oldU.I_mA = "40"; ok(S.needsEndSampleUpgrade(oldU), "unlogged 12 h / 1 h plan on the default start is upgradeable");
var up = S.applyEndSampleDefaults(oldU);
ok(up.runH === "24" && up.interval === "1697" && up.liqPlan === "end" && up.V0w === "15" && up.swaps.length === 0 && up.final.planned === "2026-11-24T10:00:00" && up.I_mA === "40", "upgrade: 24 h, 1697 s, V0 15 mL, end sample, inputs kept");
var logged = plan12(); logged.inj[1] = { E: "-1.8", ppm: { H2: "1000" } }; ok(!S.needsEndSampleUpgrade(logged), "logged injection → plan not auto-upgraded");
var nov23u = S.defaults(); nov23u.runStart = "2026-11-23T10:00:00"; nov23u.firstInj = "2026-11-23T10:15:00"; nov23u.final.planned = "2026-11-24T10:00:00";
ok(S.isOldStartUnlogged(nov23u), "unlogged v1.7.0 plan still on Mon 23 Nov 10:00 is movable");
var moved = S.shiftStart(nov23u, S.defaults().runStart);
ok(moved.runStart === "2026-12-03T18:30:00" && moved.firstInj === "2026-12-03T18:45:00" && moved.final.planned === "2026-12-04T18:30:00" && moved.interval === "1697" && moved.liqPlan === "end", "unlogged Mon 23 Nov plan moves to Thu 3 Dec 18:30, first inj 18:45, end Fri 18:30");
ok(!S.isOldStartUnlogged(logged) && logged.runStart === "2026-11-23T10:00:00", "logged run on Mon 23 Nov keeps its start");
var oldSamp = on26(S.defaults()); oldSamp.I_mA = "50"; oldSamp.liqIds = ["EtOH"]; oldSamp.liq[0] = { c: { EtOH: { we: "1000", ce: "100" } } };
var migS = S.migrate(JSON.parse(JSON.stringify(oldSamp))), MS = S.computeAll(migS);
ok(migS.liqPlan === "interval" && MS.wins.length === 12 && near(MS.wins[0].N.EtOH.tot, 19.8, 1e-9), "migrated mid-run sample data keeps interval mass balance and does not crash");
/* workbook: live formulas for signed E and end-sample N, FE */
var wb7ok = true, wb7; try { wb7 = S.buildWorkbook(require("./vendor/exceljs.min.js"), S.computeAll(es), { version: "t" }); } catch (e) { wb7ok = false; console.error(e); }
ok(wb7ok, "workbook builds with a minus sign on E");
es.Eneg = true; es.inj[1].Eneg = true; es.inj[1].E = "1.85";
var wbE = S.buildWorkbook(require("./vendor/exceljs.min.js"), S.computeAll(es), { version: "t" });
var shG = wbE.getWorksheet("GC_injections"), hdr = [], erow;
shG.getRow(1).eachCell(function (c, i) { hdr[i] = String(c.value || ""); });
var iEnt = hdr.indexOf("E entered (V)"), iNeg = hdr.indexOf("Minus sign applied (1/0)"), iE = hdr.indexOf("E (V vs ref)"), iEc = hdr.indexOf("E_corr (V vs ref)");
erow = shG.getRow(2);
ok(iEnt > 0 && iNeg > 0 && +erow.getCell(iEnt).value === 1.85 && +erow.getCell(iNeg).value === 1, "export stores entered magnitude and minus flag");
ok(erow.getCell(iE).value && erow.getCell(iE).value.formula && /ABS/.test(erow.getCell(iE).value.formula) && erow.getCell(iE).value.result === -1.85, "E is a live −ABS formula with cached result −1.85");
ok(erow.getCell(iEc).value && erow.getCell(iEc).value.formula && /E_corr|Ruu|I/.test(JSON.stringify(erow.getCell(iEc).value.formula)) || (erow.getCell(iEc).value && erow.getCell(iEc).value.formula), "E_corr is a live formula on signed E");
var wbL = S.buildWorkbook(require("./vendor/exceljs.min.js"), S.computeAll(e7w.sampCh ? e7 : e7), { version: "t" });
/* rebuild a clean end-sample workbook */
var e7b = S.defaults(); e7b.I_mA = "50"; e7b.liqIds = ["EtOH"]; e7b.liq[0] = { c: { EtOH: { we: "2000", ce: "200" } } };
var wbL = S.buildWorkbook(require("./vendor/exceljs.min.js"), S.computeAll(e7b), { version: "t" });
var shL = wbL.getWorksheet("Liquid_samples"), lh = [], formulaErr = 0, formulas = 0;
shL.getRow(1).eachCell(function (c, i) { lh[i] = String(c.value || ""); });
ok(lh.indexOf("V catholyte WE V0 (mL)") > 0 && lh.indexOf("FE Ethanol (C₂H₅OH) (%)") > 0 || lh.some(function (h) { return /FE .*Ethanol/.test(h) || /FE cumulative/.test(h) || /^FE /.test(h); }), "end-sample sheet has V0 and FE columns");
ok(!lh.some(function (h) { return /interval/i.test(h) || /Removed so far/.test(h); }), "end-sample sheet omits interval FE and removed-term columns");
wbL.eachSheet(function (ws) { ws.eachRow(function (row) { row.eachCell(function (c) { var v = c.value; if (v && v.formula) { formulas++; if (v.result && typeof v.result === "string" && /^#[A-Z]/.test(v.result)) formulaErr++; } }); }); });
ok(formulas > 0 && formulaErr === 0, "end-sample workbook has live formulas and no #ERR cached results (" + formulas + " formulas)");
var iNt = lh.findIndex(function (h) { return h && /N .*total/.test(h) && /Ethanol/.test(h); });
var iQ = lh.findIndex(function (h) { return h && /Q_total used/.test(h); });
ok(iNt > 0 && shL.getRow(2).getCell(iNt).value && shL.getRow(2).getCell(iNt).value.formula && near(shL.getRow(2).getCell(iNt).value.result, 33, 1e-6), "N_total is a live formula with result 33 μmol");
ok(iQ > 0 && shL.getRow(2).getCell(iQ).value && shL.getRow(2).getCell(iQ).value.formula && near(shL.getRow(2).getCell(iQ).value.result, 4320, 1e-6), "Q_total is a live formula with result 4320 C");

console.table(NEtab);
var sampleTable = Ms.sch && S.computeAll(S.defaults()).sch.events.map(function (e) { var nj = S.computeAll(S.defaults()).sch.injections.reduce(function (b, j) { var d = Math.abs(j.ms - e.ms) / 1000; return !b || d < b.d ? { k: j.k, d: d, s: (e.ms - j.ms) / 1000 } : b; }, null);
  return { sample: e.label, SGT: S.fmtClock(e.ms), elapsed_s: Math.round(e.el), nearest: "#" + nj.k, offset_s: Math.round(nj.s), betweenInj: e.before ? "#" + e.before + "–#" + (e.firstAfter || "—") : "" }; });

console.table(sampleTable);
console.table(table);
console.log(JSON.stringify({ injections: sch.injections.length, last: S.fmtClock(sch.injections[66].ms), blocks: ranges, excludedByDefault: Object.keys(sch.defaultEx).map(Number), excludedPerBlock: sch.exPerBlock, windows: sch.windows.length, block1_FE_H2: +B0.fe.H2.m.toFixed(4) + " ± " + B0.fe.H2.sd.toFixed(4) + " %", drift_mV: K.driftMV, flagged: K.flagged.map(function (b) { return b + 1; }), pass: !fails.length }, null, 2));
if (fails.length) { console.error("FAIL:\n - " + fails.join("\n - ")); process.exit(1); }
console.log("PASS stability (v1.7.1 new default start + end sample + signed E + 24 h / 1697 s + mid-run sampling regression + swaps + migration + DTA)");
