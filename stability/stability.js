/* Stability test UI (v1.7.1: default start Thu 3 Dec 2026 18:30 SGT). Vanilla JS, offline. State autosaves to localStorage; "Save run" adds a new record
   to IndexedDB (localStorage fallback); the loaded .DTA trace is kept in IndexedDB only (too large for every record). */
(function (root) {
  "use strict";
  var ES = root.ESign;
  var C = root.StabCore, CUR = "fecalc.stability.current.v1", DB = "fecalc-stability", LSRUNS = "fecalc.stability.runs.v1";
  var upgraded = false, openSw = {}, S, M, DTA = null, DTAds = null, sel = 1, dirty = false, store = null, blobs = null;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function sig(x, s) { if (x == null || !isFinite(x)) return "—"; if (x === 0) return "0"; var a = Math.abs(x), d = Math.max(0, (s || 3) - 1 - Math.floor(Math.log10(a))); return x.toFixed(Math.min(d, 4)); }
  function f2(x, d) { return x == null || !isFinite(x) ? "—" : x.toFixed(d == null ? 2 : d); }
  function pm(st, d) { return isFinite(st.m) ? f2(st.m, d) + (isFinite(st.sd) ? " ± " + f2(st.sd, d) : "") : "—"; }
  function pn(p) { return C.prodDisplay(p); }
  function toast(m) { var t = $("st-toast"); t.textContent = m; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(function () { t.hidden = true; }, 2600); }
  function nowMs() { return root.__stabNow ? root.__stabNow() : Date.now(); }

  /* ---------- storage ---------- */
  function lsRuns() {
    function rd() { try { return JSON.parse(localStorage.getItem(LSRUNS)) || {}; } catch (e) { return {}; } }
    return { kind: "localStorage", all: function () { var o = rd(); return Promise.resolve(Object.keys(o).map(function (k) { return o[k]; })); },
      put: function (r) { var o = rd(); o[r.id] = r; localStorage.setItem(LSRUNS, JSON.stringify(o)); return Promise.resolve(r); },
      del: function (id) { var o = rd(); delete o[id]; localStorage.setItem(LSRUNS, JSON.stringify(o)); return Promise.resolve(); } };
  }
  function idb() {
    var dbp = new Promise(function (res, rej) {
      var q = indexedDB.open(DB, 1);
      q.onupgradeneeded = function () { var d = q.result; if (!d.objectStoreNames.contains("runs")) d.createObjectStore("runs", { keyPath: "id" }); if (!d.objectStoreNames.contains("blobs")) d.createObjectStore("blobs"); };
      q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); };
    });
    function tx(name, mode, fn) { return dbp.then(function (db) { return new Promise(function (res, rej) { var t = db.transaction(name, mode), s = t.objectStore(name), out = fn(s); t.oncomplete = function () { res(out && out.result !== undefined ? out.result : undefined); }; t.onerror = function () { rej(t.error); }; }); }); }
    return {
      runs: { kind: "IndexedDB", all: function () { return tx("runs", "readonly", function (s) { return s.getAll(); }); }, put: function (r) { return tx("runs", "readwrite", function (s) { s.put(r); }).then(function () { return r; }); }, del: function (id) { return tx("runs", "readwrite", function (s) { s.delete(id); }); } },
      blobs: { get: function (k) { return tx("blobs", "readonly", function (s) { return s.get(k); }); }, put: function (k, v) { return tx("blobs", "readwrite", function (s) { s.put(v, k); }); }, del: function (k) { return tx("blobs", "readwrite", function (s) { s.delete(k); }); } }
    };
  }
  function openStores() {
    try { if (root.indexedDB) { var d = idb(); return d.runs.all().then(function () { store = d.runs; blobs = d.blobs; }, function () { store = lsRuns(); }); } } catch (e) {}
    store = lsRuns(); return Promise.resolve();
  }
  function uid() { try { if (crypto.randomUUID) return "stab-" + crypto.randomUUID(); } catch (e) {} return "stab-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }

  /* ---------- state ---------- */
  function load() {
    var d = C.defaults();
    try {
      var s = JSON.parse(localStorage.getItem(CUR));
      ucRegister(s); /* v1.8.0: register saved user compounds before migrate drops unknown ids */
      if (s && (s.swaps || s.schema || s.runStart)) {
        if (C.isUntouchedSwapPlan(s)) { /* pre-1.6 autosave with only the plan (no swap annotations, no liquid data) → sampling; then v1.7 end-sample if still unlogged */
          var m = C.migrate(s); if (C.isOldDefaultPlan(s)) m.liqH = d.liqH; m.liqMode = "sample"; m.exFirst = false;
          var r = C.regenSwaps(m); if (r) { m.swaps = r.swaps; m.liq = r.liq; } upgraded = true; return moveStart(upgrade170(m, s), s);
        }
        return moveStart(upgrade170(C.migrate(s), s), s);
      }
    } catch (e) {}
    return d;
  }
  /* Unlogged autosave still on a previous default start (Thu 26 Nov 10:00 or Mon 23 Nov 10:00) → current default (Thu 3 Dec 18:30 SGT). Logged data keeps its dates. */
  function moveStart(m, raw) {
    if (!C.isOldStartUnlogged(raw)) return m;
    var d = C.defaults(), o = C.shiftStart(m, d.runStart); if ((raw.schema || 1) < 4) o.exInj1 = true;
    upgraded = upgraded === "v170" ? "v170start" : "start";
    return o;
  }
  /* v1.7.0: an unlogged sampling plan still on a previous default start with a mid-run or 12 h plan becomes 24 h / 1697 s / one end sample / V0 15 mL.
     Logged injections, E, ppm, sample times, concentrations and Q keep their existing plan (including mid-run mass balance). */
  var replanMsg = "";
  function upgrade170(m, raw) {
    var src = raw || m;
    if (!C.needsEndSampleUpgrade(src) && !C.needsEndSampleUpgrade(m)) return m;
    if (!C.needsEndSampleUpgrade(src) && C.needsEndSampleUpgrade(m) === false) return m;
    /* prefer the raw record so a just-migrated object with schema 7 is still upgraded from its previous plan */
    var use = C.needsEndSampleUpgrade(src) ? src : m;
    var o = C.applyEndSampleDefaults(C.migrate(use));
    /* keep cell/potential/product fields already copied by migrate + assign */
    ["I_mA", "area", "flow", "gasRef", "T", "P", "pH", "eref", "E0", "slopeMode", "irMode", "Ru", "fComp", "runName", "notes", "gasIds", "liqIds", "exInj1", "sampCh"].forEach(function (k) { if (m[k] != null) o[k] = m[k]; });
    upgraded = "v170";
    replanMsg = "Plan updated to a 24 h run with 1697 s GC injections and one liquid sample at the end. Initial volume 15 mL per chamber. Nothing had been logged.";
    return o;
  }
  var lastStart = null;
  function persist() { try { localStorage.setItem(CUR, JSON.stringify(S)); } catch (e) {} }
  function setDirty(v) { dirty = v; $("st-dirty").hidden = !v; }
  function changed() { persist(); setDirty(true); compute(); }

  /* ---------- compute + render outputs ---------- */
  function compute() {
    M = C.computeAll(S, DTA);
    renderMsgs(); renderCond(); renderBlocksTable(); renderScheduleList(); renderSwapInfo(); renderInjList(); renderInjOut();
    renderBlockCards(); renderWindowsOut(); renderCheck(); renderCharts(); renderClassSummary(); renderASF(); tick();
  }
  function renderMsgs() {
    var h = "";
    M.sch.errors.forEach(function (e) { h += '<p class="st-msg st-msg--err">' + esc(e) + "</p>"; });
    M.sch.warnings.forEach(function (e) { h += '<p class="st-msg st-msg--warn">' + esc(e) + "</p>"; });
    $("st-msgs").innerHTML = h;
  }
  function renderCond() {
    var c = M.c;
    document.querySelectorAll(".st-gas-custom").forEach(function (e) { e.hidden = S.gasRef !== "custom"; });
    document.querySelectorAll(".st-ir-manual").forEach(function (e) { e.hidden = S.irMode !== "manual"; });
    var irn = { ci: "CI: the potentiostat compensates iR in real time, so no further correction: E<sub>corr</sub> = E.", none: "None: no iR correction; E<sub>corr</sub> = E as measured (uncompensated).", manual: "Post-correction: E<sub>corr</sub> = E + |I|·R<sub>u,unc</sub>, R<sub>u,unc</sub> = Ru·(1 − f), cathodic sign as in the FE calculator." };
    $("st-ir-note").innerHTML = irn[M.c.ir] || irn.ci;
    document.querySelector(".st-e0").hidden = S.eref !== "custom";
    document.querySelectorAll("[data-seg]").forEach(function (g) { var k = g.getAttribute("data-seg"); g.querySelectorAll(".seg__btn").forEach(function (b) { b.classList.toggle("is-active", b.dataset.v === S[k]); b.setAttribute("aria-checked", b.dataset.v === S[k]); }); });
    $("st-exfirst").checked = S.exFirst !== false; $("st-exinj1").checked = S.exInj1 !== false;
    $("st-start-at").textContent = M.sch.ok ? "Ends " + C.fmtClock(M.sch.tEnd) + " · first injection " + C.fmtClock(M.sch.injections[0].ms, true) + " · " + M.sch.injections.length + " injections" : "";
    var smp = S.liqMode === "sample", cf = C.sampCfg(S);
    var endS = C.isEndSample(S);
    document.body.classList.toggle("st-mode-sample", smp); document.body.classList.toggle("st-mode-swap", !smp);
    document.body.classList.toggle("st-mode-endsample", endS);
    document.querySelectorAll(".st-liqh-lab").forEach(function (e) { e.textContent = S.liqH || "—"; });
    document.querySelectorAll(".st-ch-we").forEach(function (e) { e.hidden = !cf.we; }); document.querySelectorAll(".st-ch-ce").forEach(function (e) { e.hidden = !cf.ce; });
    if ($("st-samprep")) $("st-samprep").checked = !!S.sampRep;
    if ($("st-eneg")) $("st-eneg").checked = !!S.Eneg;
    if (smp && $("st-samp-hint")) {
      var parts = [];
      if (endS) {
        if (cf.we) parts.push("catholyte (WE) " + cf.V0w + " mL");
        if (cf.ce) parts.push("anolyte (CE) " + cf.V0c + " mL");
        $("st-samp-hint").textContent = "One liquid sample at the run end from each sampled chamber. Volume stays at V₀: " + parts.join("; ") + ". N = c_end × V₀ (no mid-run withdrawals).";
      } else {
        var K = M.sch.events.length, Kt = M.sch.events.filter(function (e) { return !e.skip; }).length;
        if (cf.we) parts.push("catholyte (WE) " + (cf.rep ? cf.V0w + " mL throughout" : cf.V0w + " → " + +(cf.V0w - (Kt - 1) * cf.vsW).toFixed(3) + " mL before the last sample"));
        if (cf.ce) parts.push("anolyte (CE) " + (cf.rep ? cf.V0c + " mL throughout" : cf.V0c + " → " + +(cf.V0c - (Kt - 1) * cf.vsC).toFixed(3) + " mL before the last sample"));
        $("st-samp-hint").textContent = K ? (Kt < K ? K + " sample times (" + (K - 1) + " mid-run + final at the run end), " + (K - Kt) + " marked not taken → " + Kt + " samples per chamber" : K + " samples per chamber (" + (K - 1) + " mid-run + final at the run end)") + ". Volume: " + parts.join("; ") + " (minimum " + (S.vMin || 5) + " mL)." : "";
      }
    }
    $("st-final-at").textContent = M.sch.events.length ? C.fmtClock(M.sch.events[M.sch.events.length - 1].ms) : "—";
    $("st-cond").innerHTML = "|j| = " + sig(c.jtot, 4) + " mA cm⁻² · ṅ<sub>gas</sub> = " + (isFinite(c.ndot) ? c.ndot.toExponential(4) : "—") + " mol s⁻¹ · iR: " + c.irLabel + " · E basis: " + (c.basis === "RHE" ? "E<sub>RHE</sub>" : "E<sub>corr</sub> vs ref (enter pH for RHE)") + (c.okGas ? "" : ' · <b class="st-warn-t">enter |I| and flow to compute FE</b>');
  }
  function renderBlocksTable() {
    if (!M.sch.ok) { $("st-blocks").innerHTML = ""; return; }
    var rows = M.blocks.map(function (b) {
      var a = M.sch.injections.filter(function (j) { return j.block === b.b; });
      return "<tr><td>" + (b.b + 1) + "</td><td>" + (a.length ? a[0].k + "–" + a[a.length - 1].k : "—") + "</td><td>" + (a.length ? C.fmtClock(a[0].ms, true) : "—") + "</td><td>" + (a.length ? C.fmtClock(a[a.length - 1].ms, true) : "—") + "</td><td>" + b.nEx + "</td></tr>";
    }).join("");
    var last = M.sch.injections[M.sch.injections.length - 1];
    $("st-blocks").innerHTML = '<table class="st-table"><thead><tr><th>Block</th><th>Inj.</th><th>First</th><th>Last</th><th>Excl.</th></tr></thead><tbody>' + rows + "</tbody></table>" +
      '<p class="gc-hint">' + M.sch.injections.length + " injections · " + M.blocks.reduce(function (a, b) { return a + b.nEx; }, 0) + " excluded (" + (S.exFirst === false ? "first-after-" + (S.liqMode === "sample" ? "sample" : "swap") + " exclusion off" : "first after each " + (S.liqMode === "sample" ? "liquid sample" : "swap")) + ", plus any manual) · " + (S.liqMode === "sample" ? (C.isEndSample(S) ? "1 liquid sample at the run end" : M.sch.events.length + " liquid samples") : M.sch.windows.length + " liquid windows") + " · last #" + (last ? last.k + " at " + C.fmtClock(last.ms) : "—") + " · run ends " + C.fmtClock(M.sch.tEnd) + "</p>";
  }
  function renderScheduleList() {
    if (!M.sch.ok) { $("st-schedule").innerHTML = ""; return; }
    var ev = M.sch.events.map(function (e) { return { ms: e.ms, ev: e }; }), inj = M.sch.injections.map(function (j) { return { ms: j.ms, j: j }; });
    var all = inj.concat(ev).sort(function (a, b) { return a.ms - b.ms; });
    $("st-schedule").innerHTML = '<table class="st-table st-table--sched"><thead><tr><th>#</th><th>Clock (SGT)</th><th>t (s)</th><th>Blk</th></tr></thead><tbody>' + all.map(function (x) {
      if (x.ev) return '<tr class="st-ev"><td colspan="4">' + esc(x.ev.label) + " · " + C.fmtClock(x.ms, true) + (x.ev.logged ? " (logged)" : "") + "</td></tr>";
      var j = x.j, ex = M.sch.defaultEx[j.k];
      return "<tr" + (ex ? ' class="st-ex"' : "") + "><td>" + j.k + "</td><td>" + C.fmtClock(j.ms, true) + "</td><td>" + Math.round(j.el) + "</td><td>" + (j.block + 1) + "</td></tr>";
    }).join("") + "</tbody></table>";
  }

  /* ---------- swaps ---------- */
  function swapSrc(i) { return i < S.swaps.length ? S.swaps[i] : S.final; }
  function nextPendingSwap() { var t = nowMs(), k = -1; if (M && M.sch.ok) M.sch.events.some(function (e, i) { if (!e.logged && !e.skip && e.ms > t - 1800e3) { k = i; return true; } return false; }); return k; } /* unlogged swap due within the last 30 min, else the next one */
  function renderSwaps() {
    var n = S.swaps.length + 1, h = "", nxt = nextPendingSwap();
    for (var i = 0; i < n; i++) {
      var smp = S.liqMode === "sample", s = swapSrc(i), fin = i === S.swaps.length, lab = smp ? (C.isEndSample(S) ? "End liquid sample" : "Sample " + (i + 1) + (fin ? " (final)" : "")) : fin ? "Final collection" : "Swap " + (i + 1), open = openSw[i] != null ? openSw[i] : i === nxt;
      h += '<details class="st-swap" data-sw="' + i + '"' + (open ? " open" : "") + '><summary class="st-win__sum"><span class="st-swap__h">' + lab + '</span> <span class="st-fe-out" id="sw-sum-' + i + '"></span><span class="st-swap__st" id="sw-st-' + i + '"></span></summary>' +
        '<div class="st-grid2"><label class="field"><span class="field__label">Planned (SGT)</span><input class="input" type="datetime-local" step="1" data-swf="planned" value="' + esc(s.planned) + '"></label>' +
        '<label class="field"><span class="field__label">Logged actual (SGT)</span><input class="input" type="datetime-local" step="1" data-swf="actual" value="' + esc(s.actual) + '"></label></div>' +
        '<div class="st-row"><button type="button" class="btn btn--cta st-grow" data-swact="now">Log ' + (smp ? "sample" : fin ? "collection" : "swap") + ' now</button><button type="button" class="btn btn--ghost" data-swact="clear">Clear</button></div>' +
        '<p class="gc-hint" id="sw-info-' + i + '"></p>' +
        (smp && !fin ? '<label class="st-check"><input type="checkbox" data-swf="skip"' + (s.skip ? " checked" : "") + '><span>Not taken (no liquid withdrawn; left out of the mass balance)</span></label>' : "") +
        '<label class="st-check"><input type="checkbox" data-swf="salt"' + (s.salt ? " checked" : "") + '><span>Droplets or salt seen on the back of the GDE' + (smp ? " (optional observation)" : "") + '</span></label>' +
        '<label class="field"><span class="field__label">Observation note</span><input class="input" data-swf="note" autocomplete="off" value="' + esc(s.note) + '" placeholder="' + (smp ? "e.g. vial ID; back of GDE dry" : "e.g. back dry; electrolyte level") + '"></label></details>';
    }
    $("st-swaps").innerHTML = h;
  }
  function renderSwapInfo() {
    M.sch.events.forEach(function (e, i) {
      var info = $("sw-info-" + i), stt = $("sw-st-" + i); if (!info) return;
      var w = M.sch.windows[i], t = [];
      t.push("Using " + (e.logged ? "logged" : "planned") + " time " + C.fmtClock(e.ms));
      t.push("elapsed from t₀: planned " + Math.round((e.planned - M.sch.t0) / 1000) + " s" + (e.logged ? ", logged " + Math.round((e.actual - M.sch.t0) / 1000) + " s" : ""));
      if (w) t.push((S.liqMode === "sample" ? "interval " : "window ") + (i + 1) + ": " + (w.dt / 3600).toFixed(2) + " h");
      if (e.type === "swap" && isFinite(e.nominal)) t.push("nominal " + C.fmtClock(e.nominal, true) + (e.pinned ? " (planned time set by hand)" : ""));
      if (e.before && e.type === "swap") t.push("between injections #" + e.before + " and #" + (e.firstAfter || "—"));
      if (e.firstAfter) t.push(M.sch.defaultEx[e.firstAfter] ? "injection #" + e.firstAfter + " excluded by default" : "first injection after: #" + e.firstAfter + " (not excluded)");
      if (e.near && e.near.length && e.type === "swap") t.push("⚠ within " + Math.round(M.sch.guard / 60) + " min of injection " + e.near.map(function (n) { return "#" + n.k + " (" + Math.round(Math.abs(n.dt)) + " s)"; }).join(", "));
      info.textContent = t.join(" · ");
      info.classList.toggle("st-warn-t", !!(e.near && e.near.length && e.type === "swap"));
      var warnNear = !!(e.near && e.near.length && e.type === "swap");
      stt.textContent = (e.skip ? "not taken" : e.logged ? "logged" : "planned") + (warnNear ? " · ⚠ < 5 min" : "") + (e.salt ? " · droplets/salt" : ""); stt.className = "st-swap__st" + (e.logged ? " is-logged" : "") + (warnNear || e.salt ? " is-warn" : "");
      var sm = $("sw-sum-" + i); if (sm) sm.textContent = C.fmtClock(e.ms, true) + " · " + Math.round(e.el) + " s";
    });
  }


  /* ---------- v1.8.0 user compounds (shared store with the main calculator) ---------- */
  var UC = root.FEUserCompounds || null, ucEditId = null;
  function ucRegister(st) {
    var map = {};
    Object.keys((st && st.userDefs) || {}).forEach(function (id) { map[id] = st.userDefs[id]; });
    if (UC) UC.all().forEach(function (c) { map[c.id] = UC.toProduct(c); map[c.id].deleted = !!c.deleted; });
    C.setUserProducts(map);
    return map;
  }
  /* Live (not deleted) compounds appear in the tracked lists unless unticked in this run (S.userOff). */
  function ucSync(st) {
    if (!UC) return;
    var map = ucRegister(st);
    if (!Array.isArray(st.userOff)) st.userOff = [];
    st.userDefs = st.userDefs || {};
    UC.list().forEach(function (c) {
      st.userDefs[c.id] = UC.toProduct(c);
      if (st.userOff.indexOf(c.id) > -1) return;
      var key = c.phase === "liquid" ? "liqIds" : "gasIds", other = key === "gasIds" ? "liqIds" : "gasIds";
      st[other] = st[other].filter(function (id) { return id !== c.id; }); /* phase edited */
      if (st[key].indexOf(c.id) < 0) st[key].push(c.id);
    });
    UC.all().forEach(function (c) {
      if (!c.deleted) return;
      st.gasIds = st.gasIds.filter(function (id) { return id !== c.id; });
      st.liqIds = st.liqIds.filter(function (id) { return id !== c.id; });
    });
    Object.keys(map).forEach(function (id) { if (!st.userDefs[id]) st.userDefs[id] = map[id]; });
  }
  function ucPhaseLabel(ph) { return ph === "liquid" ? "Liquid (HPLC / HSGC)" : "Online GC (gas)"; }
  function renderUserCompounds() {
    var box = $("uc-list"); if (!box || !UC) return;
    var defs = UC.list();
    box.innerHTML = defs.length ? '<p class="uc-list__h">Saved compounds (' + defs.length + ")</p>" + defs.map(function (c) {
      var np = UC.toProduct(c);
      return '<div class="uc-item"><span class="uc-item__name">' + esc(pn(np)) + '<small>n = ' + c.n + " · " + ucPhaseLabel(c.phase) + "</small></span>" +
        '<button type="button" class="btn btn--ghost uc-btn" data-uc-edit="' + esc(c.id) + '" aria-label="Edit ' + esc(c.name) + '">Edit</button>' +
        '<button type="button" class="btn btn--ghost uc-btn uc-btn--del" data-uc-del="' + esc(c.id) + '" aria-label="Delete ' + esc(c.name) + '">Delete</button></div>';
    }).join("") : '<p class="gc-hint">No saved compounds yet.</p>';
  }
  function ucShowErrors(errs) {
    ["name", "n", "formula", "cls", "cnum"].forEach(function (f) {
      var e = $("uc-err-" + f); if (e) { e.textContent = errs && errs[f] ? errs[f] : ""; e.hidden = !(errs && errs[f]); }
    });
  }
  function ucFill(c) {
    ucEditId = c ? c.id : null;
    $("uc-name").value = c ? c.name : ""; $("uc-n").value = c ? String(c.n) : ""; $("uc-formula").value = c ? (c.formula || "") : "";
    var ph = c && c.phase === "liquid" ? "liquid" : "gas";
    document.querySelectorAll('input[name="uc-phase"]').forEach(function (x) { x.checked = x.value === ph; });
    var cl = c && UC.validClass(c.cls) ? c.cls : (ph === "liquid" ? "oxygenate" : "hydrocarbon");
    document.querySelectorAll('input[name="uc-cls"]').forEach(function (x) { x.checked = x.value === cl; });
    $("uc-cnum").value = c && c.cnum != null ? String(c.cnum) : "";
    $("uc-form-title").textContent = c ? "Edit compound" : "Add compound";
    $("uc-save").textContent = c ? "Save changes" : "Save compound";
    $("uc-cancel").hidden = !c;
    ucShowErrors(null);
  }
  function ucOpen(editId) {
    var pnl = $("uc-panel"); if (!pnl) return;
    pnl.hidden = false; $("uc-toggle").setAttribute("aria-expanded", "true");
    var c = editId && UC.get(editId);
    ucFill(c && !c.deleted ? c : null);
    renderUserCompounds();
    try { pnl.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {}
    if (editId) $("uc-name").focus();
  }
  function ucAfterChange() {
    ucSync(S); persist(); M = C.computeAll(S, DTA);
    renderProdPick(); renderInjEditor(); renderWindows(); compute(); renderUserCompounds();
  }
  function ucDelete(id) {
    var c = UC.get(id); if (!c) return;
    if (!confirm("Delete \u201c" + c.name + "\u201d from your saved compounds? It will also disappear from the FE calculator. Saved runs keep their own copy.")) return;
    UC.remove(id);
    S.userOff = (S.userOff || []).filter(function (x) { return x !== id; });
    if (ucEditId === id) ucFill(null);
    ucAfterChange(); setDirty(true);
  }
  function bindUserCompounds() {
    if (!UC || !$("uc-panel")) return;
    $("uc-toggle").addEventListener("click", function () {
      var pnl = $("uc-panel");
      if (pnl.hidden) ucOpen(); else { pnl.hidden = true; $("uc-toggle").setAttribute("aria-expanded", "false"); }
    });
    $("uc-cancel").addEventListener("click", function () { ucFill(null); });
    document.querySelectorAll('input[name="uc-phase"]').forEach(function (r) {
      r.addEventListener("change", function () {
        var d = r.value === "liquid" ? "oxygenate" : "hydrocarbon";
        document.querySelectorAll('input[name="uc-cls"]').forEach(function (x) { x.checked = x.value === d; });
      });
    });
    $("uc-save").addEventListener("click", function () {
      var ph = document.querySelector('input[name="uc-phase"]:checked');
      var cat = C.PRESET_ORDER.map(function (id) { return C.PRESETS[id].name; });
      var v = UC.validate({ id: ucEditId, name: $("uc-name").value, n: $("uc-n").value, formula: $("uc-formula").value, phase: ph ? ph.value : "gas",
        cls: (document.querySelector('input[name="uc-cls"]:checked') || {}).value, cnum: $("uc-cnum").value }, cat);
      if (!v.ok) { ucShowErrors(v.errors); return; }
      if (ucEditId) UC.update(ucEditId, v.value);
      else { var c = UC.add(v.value); S.userOff = (S.userOff || []).filter(function (x) { return x !== c.id; }); }
      ucFill(null); ucAfterChange(); setDirty(true);
    });
    $("uc-panel").addEventListener("click", function (e) {
      var b = e.target.closest("[data-uc-edit],[data-uc-del]"); if (!b) return;
      if (b.hasAttribute("data-uc-edit")) ucOpen(b.getAttribute("data-uc-edit")); else ucDelete(b.getAttribute("data-uc-del"));
    });
    root.addEventListener("storage", function (e) { if (e.key === UC.KEY) ucAfterChange(); });
    renderUserCompounds();
  }


  /* ---------- v1.8.0 FE by product class ---------- */
  /* Returns [{ id, p, fe, src }] for gas (mean over included injections) and liquids (whole-run FE). */
  function classRows() {
    var rows = [], inc = M.res.filter(function (r) { return r.included; });
    S.gasIds.forEach(function (id) {
      var p = C.P(id); if (!p) return;
      var vals = inc.map(function (r) { return r.fe[id]; }).filter(function (v) { return isFinite(v); });
      rows.push({ id: id, p: p, fe: vals.length ? vals.reduce(function (a, b) { return a + b; }, 0) / vals.length : NaN, src: "gas" });
    });
    var wins = (M.wins || []).filter(function (w) { return !w.skip; });
    S.liqIds.forEach(function (id) {
      var p = C.P(id); if (!p) return;
      var v = NaN;
      if (S.liqMode !== "sample") {
        var tot = 0, acc = 0, ok = wins.length > 0;
        wins.forEach(function (w) { var dt = w.dt; if (isFinite(w.fe[id]) && isFinite(dt)) { acc += w.fe[id] * dt; tot += dt; } else ok = false; });
        v = ok && tot > 0 ? acc / tot : NaN;
      } else {
        for (var i = wins.length - 1; i >= 0; i--) { var f = wins[i].feCum ? wins[i].feCum[id] : NaN; if (isFinite(f)) { v = f; break; } }
      }
      rows.push({ id: id, p: p, fe: v, src: "liquid" });
    });
    return rows;
  }
  function classOfRow(row) { return UC ? UC.classOf(row.p, (S.userDefs || {})[row.id]) : ""; }
  function renderClassSummary() {
    var el = $("st-class"); if (!el) return;
    var rows = classRows(), cls = UC ? UC.CLASSES : [];
    var any = rows.some(function (r) { return isFinite(r.fe); });
    if (!any) { el.innerHTML = '<p class="gc-hint">No FE data yet.</p>'; return; }
    var tot = 0, body = cls.map(function (c) {
      var items = rows.filter(function (r) { return classOfRow(r) === c[0] && isFinite(r.fe); });
      var sum = items.reduce(function (a, r) { return a + r.fe; }, 0); tot += sum;
      return "<tr><th>" + c[1] + "</th><td>" + (items.length ? f2(sum) : "—") + "</td><td>" + items.length + "</td></tr>";
    }).join("");
    el.innerHTML = '<table><thead><tr><th>Class</th><th>FE (%)</th><th>Products</th></tr></thead><tbody>' + body +
      '</tbody><tfoot><tr class="tot"><th>Total FE</th><td>' + f2(tot) + '</td><td></td></tr></tfoot></table>' +
      '<p class="gc-hint">Hydrocarbons = CₓHᵧ (methane to C6), HER = H₂, oxygenates = products containing O (formate included), CO = CO. Saved compounds use the class chosen in “Add compound”.</p>';
  }


  /* ---------- v1.8.0 ASF alpha (carbon basis) ---------- */
  function asfCnum(id, p) { return UC ? UC.cnumOf(p, (S.userDefs || {})[id]) : null; }
  /* Hydrocarbons at one injection: relative moles N_i = FE_i / n_i */
  function asfHydAtInj(r) {
    var items = [];
    S.gasIds.forEach(function (id) {
      var p = C.P(id); if (!p || classOfRow({ id: id, p: p }) !== "hydrocarbon") return;
      var f = r.fe[id]; if (!isFinite(f) || f <= 0 || !(p.n > 0)) return;
      var cn = asfCnum(id, p); if (cn == null) return;
      items.push({ cnum: cn, N: f / p.n });
    });
    return UC.asfFit(items);
  }
  function asfOxyWholeRun() {
    var items = [];
    classRows().forEach(function (row) {
      if (classOfRow(row) !== "oxygenate" || !isFinite(row.fe) || row.fe <= 0 || !(row.p.n > 0)) return;
      var cn = asfCnum(row.id, row.p); if (cn == null) return;
      items.push({ cnum: cn, N: row.fe / row.p.n });
    });
    return UC.asfFit(items);
  }
  function asfPlotSVG(fit, title) {
    if (!fit.ok) return "";
    var W = 340, H = 210, L = 52, Rm = 10, T = 22, B = 38, pw = W - L - Rm, ph = H - T - B;
    var pts = fit.table.filter(function (r) { return isFinite(r.y); });
    var xs = pts.map(function (r) { return r.n; }), ys = pts.map(function (r) { return r.y; });
    var x0 = Math.max(0, Math.min.apply(null, xs) - 0.5), x1 = Math.max.apply(null, xs) + 0.5;
    var line = function (x) { return fit.intercept + fit.slope * x; };
    var yA = ys.concat([line(x0), line(x1)]);
    var y0 = Math.min.apply(null, yA), y1 = Math.max.apply(null, yA); if (y1 - y0 < 1e-9) { y0 -= 1; y1 += 1; }
    var pad = (y1 - y0) * 0.1; y0 -= pad; y1 += pad;
    var X = function (x) { return L + (x - x0) / (x1 - x0) * pw; }, Y = function (y) { return T + (y1 - y) / (y1 - y0) * ph; };
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" class="asf-svg" role="img" aria-label="' + esc(title) + ' ASF plot">';
    s += '<text x="' + (L + pw / 2) + '" y="14" text-anchor="middle" font-size="11" font-weight="600">' + esc(title) + "</text>";
    for (var q = 0; q <= 4; q++) {
      var yv = y0 + (y1 - y0) * q / 4, yy = Y(yv);
      s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '" stroke="#e3e8ee"/>' +
        '<text x="' + (L - 4) + '" y="' + (yy + 3).toFixed(1) + '" text-anchor="end" font-size="9">' + yv.toFixed(1) + "</text>";
    }
    xs.forEach(function (x) { s += '<text x="' + X(x).toFixed(1) + '" y="' + (T + ph + 13) + '" text-anchor="middle" font-size="9">' + x + "</text>"; });
    s += '<line x1="' + X(x0).toFixed(1) + '" y1="' + Y(line(x0)).toFixed(1) + '" x2="' + X(x1).toFixed(1) + '" y2="' + Y(line(x1)).toFixed(1) + '" stroke="#c2410c" stroke-width="1.5" stroke-dasharray="4 3"/>';
    pts.forEach(function (r) { s += '<circle cx="' + X(r.n).toFixed(1) + '" cy="' + Y(r.y).toFixed(1) + '" r="4" fill="#1f3a68"><title>n = ' + r.n + ", ln(W_n/n) = " + r.y.toFixed(3) + "</title></circle>"; });
    s += '<text x="' + (L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="10">Carbon number n</text>' +
      '<text x="12" y="' + (T + ph / 2) + '" text-anchor="middle" font-size="10" transform="rotate(-90 12 ' + (T + ph / 2) + ')">ln(W_n / n)</text></svg>';
    return s;
  }
  function asfSummaryHTML(fit) {
    if (!fit.ok) return '<span class="st-muted">' + esc(fit.reason) + "</span>";
    return "α <b>" + fit.alpha.toFixed(3) + "</b> · R² <b>" + fit.r2.toFixed(4) + "</b> · points <b>" + fit.points + "</b> · slope " + fit.slope.toFixed(4) + " · intercept " + fit.intercept.toFixed(4);
  }
  function asfTableHTML(fit) {
    if (!fit.table.length) return "";
    return '<div class="asf-tablewrap"><table><thead><tr><th>n</th><th>N_n (rel.)</th><th>n·N_n</th><th>W_n</th><th>ln(W_n/n)</th></tr></thead><tbody>' +
      fit.table.map(function (r) { return "<tr><td>" + r.n + "</td><td>" + sig(r.N, 4) + "</td><td>" + sig(r.nN, 4) + "</td><td>" + r.W.toFixed(4) + "</td><td>" + r.y.toFixed(4) + "</td></tr>"; }).join("") +
      "</tbody></table></div>";
  }
  var asfSel = null;
  function renderASF() {
    var el = $("st-asf"); if (!el || !UC) return;
    var withData = M.res.filter(function (r) { return r.has; });
    if (!withData.length) { el.innerHTML = '<p class="gc-hint">No GC data yet.</p>' + oxyHTML(); return; }
    if (asfSel == null || !withData.some(function (r) { return r.k === asfSel; })) asfSel = withData[withData.length - 1].k;
    var rows = withData.map(function (r) {
      var f = asfHydAtInj(r);
      return "<tr" + (r.k === asfSel ? ' class="asf-sel"' : "") + '><td><button type="button" class="asf-pick" data-asf-k="' + r.k + '">#' + r.k + "</button></td><td>" + C.fmtClock(r.ms, true) + "</td><td>" +
        (f.ok ? f.alpha.toFixed(3) : "—") + "</td><td>" + (f.ok ? f.r2.toFixed(3) : "—") + "</td><td>" + f.points + "</td><td>" + (r.included ? "" : "excl.") + "</td></tr>";
    }).join("");
    var selR = withData.filter(function (r) { return r.k === asfSel; })[0], fit = asfHydAtInj(selR);
    el.innerHTML = '<h3>Hydrocarbons — α at each GC injection</h3>' +
      '<p class="gc-hint">Hydrocarbon gases are measured at every injection, so α is fitted per injection from that injection\'s FE (relative moles N_i = FE_i / n_i). Tap an injection number to see its ASF plot and table. "excl." = injection excluded from block averages (still shown here).</p>' +
      '<div class="asf-tablewrap"><table><thead><tr><th>Inj.</th><th>Clock (SGT)</th><th>α</th><th>R²</th><th>Points</th><th></th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<div class="asf-block"><h4>Injection #' + selR.k + " · " + C.fmtClock(selR.ms, true) + "</h4><p class=\"asf-kv\">" + asfSummaryHTML(fit) + "</p>" +
      asfPlotSVG(fit, "Hydrocarbons, injection #" + selR.k) + asfTableHTML(fit) + "</div>" + oxyHTML();
  }
  function oxyHTML() {
    var fo = asfOxyWholeRun();
    var basis = C.isEndSample(S) ? "Oxygenates are measured once, in the end liquid sample, so oxygenate α is fitted once for the whole run from the end-sample FE." :
      S.liqMode === "sample" ? "Older mid-run sampling run: oxygenate α uses the cumulative liquid FE at the last sample with data." : "Swap run: oxygenate α uses the time-weighted liquid FE over swap windows.";
    return '<div class="asf-block"><h3>Oxygenates — α over the whole run</h3><p class="gc-hint">' + basis + '</p><p class="asf-kv">' + asfSummaryHTML(fo) + "</p>" +
      asfPlotSVG(fo, "Oxygenates, whole run") + asfTableHTML(fo) + "</div>";
  }

  /* ---------- products ---------- */
  /* v1.6.2: all products are tracked; on screen the common ones plus any with a value are shown, the rest fold away */
  var MAIN_GAS = ["H2", "CO", "CH4", "C2H4", "C2H6"], MAIN_LIQ = ["HCOO", "MeOH", "AcO", "MeCHO", "EtOH", "nPrOH"];
  function split(ids, main, hasVal) { var a = [], b = []; ids.forEach(function (id) { (main.indexOf(id) > -1 || hasVal(id) ? a : b).push(id); }); return [a, b]; }
  function fold(html, n, what) { return n ? '<details class="st-fold st-more"><summary>Show all ' + what + " (" + n + " more)</summary>" + html + "</details>" : ""; }
  function renderProdPick() {
    function list(ids, phase) {
      var order = C.PRESET_ORDER.concat(UC ? UC.list().map(function (c) { return c.id; }) : []);
      return order.filter(function (id) { var p = C.P(id); return p && p.phase === phase; }).map(function (id) {
        var u = UC && UC.isUserId(id);
        return '<label class="st-check st-check--sm"><input type="checkbox" data-prod="' + phase + '" value="' + id + '"' + (ids.indexOf(id) > -1 ? " checked" : "") + '><span>' + esc(pn(C.P(id))) + " · n = " + C.nE(id) + (u ? " · your compound" : "") + "</span></label>" +
          (u ? '<div class="uc-inline"><button type="button" class="btn btn--ghost uc-btn" data-uc-edit="' + esc(id) + '">Edit ' + esc(C.P(id).name) + '</button></div>' : "");
      }).join("");
    }
    $("st-prodpick").innerHTML = '<p class="st-sub">Gas (GC ppm)</p><div class="st-prodgrid">' + list(S.gasIds, "gas") + '</div><p class="st-sub">Liquid (HSGC / HPLC μM)</p><div class="st-prodgrid">' + list(S.liqIds, "liquid") + "</div>";
  }

  /* ---------- injections ---------- */
  function currentInj() { if (!M.sch.ok) return 1; var t = nowMs(), k = 1; M.sch.injections.forEach(function (j) { if (j.ms <= t + 60e3) k = j.k; }); return k; }
  function renderInjSelect() {
    if (!M.sch.ok) { $("ij-sel").innerHTML = ""; return; }
    if (sel > M.sch.injections.length) sel = M.sch.injections.length || 1;
    $("ij-sel").innerHTML = M.sch.injections.map(function (j) { return '<option value="' + j.k + '"' + (j.k === sel ? " selected" : "") + ">#" + j.k + " · " + C.fmtClock(j.ms, true) + " · block " + (j.block + 1) + "</option>"; }).join("");
  }
  function renderInjEditor() {
    var box = $("st-inj-editor"); if (!M.sch.ok || !M.sch.injections.length) { box.innerHTML = ""; return; }
    var j = M.sch.injections[sel - 1], rec = S.inj[sel] || {}, dEx = M.sch.defaultEx[sel];
    var ex = rec.ex == null ? !!dEx : !!rec.ex;
    var neg = C.injEneg(rec, S);
    box.innerHTML = '<div class="st-injhead"><b>Injection #' + sel + "</b> · " + C.fmtClock(j.ms) + " · t = " + Math.round(j.el) + " s · block " + (j.block + 1) + "</div>" +
      '<label class="field"><span class="field__label">E at this injection (V vs ' + esc(M.c.refLabel) + ')</span>' +
      '<div class="st-esign"><button type="button" class="st-esign__btn esign__btn' + (neg ? " is-on" : "") + '" id="ij-eneg" aria-pressed="' + (neg ? "true" : "false") + '" aria-label="Sign of E at this injection: ' + (neg ? "negative (−), tap to make positive" : "positive (+), tap to make negative") + '" title="Minus sign">' + (neg ? "−" : "+") + '</button>' +
      '<input class="input" inputmode="decimal" data-inj="E" value="' + esc(rec.E || "") + '" placeholder="' + (neg ? "e.g. 1.85" : "e.g. −1.85") + '"></div></label>' +
      '<p class="gc-hint" id="ij-e-out"></p>' +
      (function () {
        function f(id) { var p = C.P(id); return '<label class="field st-ppm"><span class="field__label"><i class="st-sw" style="background:' + p.hex + '"></i>' + esc(pn(p)) + ' · ppm</span><input class="input" inputmode="decimal" data-ppm="' + id + '" value="' + esc(rec.ppm && rec.ppm[id] || "") + '"><span class="field__help st-fe-out" id="ij-fe-' + id + '"></span></label>'; }
        var sp = split(S.gasIds, MAIN_GAS, function (id) { return rec.ppm && String(rec.ppm[id] || "").trim() !== ""; });
        return sp[0].map(f).join("") + fold(sp[1].map(f).join(""), sp[1].length, "gas products");
      })() +
      '<label class="st-check"><input type="checkbox" id="ij-ex"' + (ex ? " checked" : "") + '><span>Exclude from block average' + (dEx ? " (default: first injection after " + esc(dEx.toLowerCase()) + ")" : "") + "</span></label>" +
      (rec.ex != null ? '<button type="button" class="btn btn--ghost st-full" id="ij-ex-reset">Reset exclusion to default</button>' : "") +
      '<p class="st-injtot" id="ij-tot"></p>';
  }
  function renderInjOut() {
    if (!M.res.length) return;
    var r = M.res[sel - 1]; if (!r) return;
    var eo = $("ij-e-out"); if (eo) eo.innerHTML = (isFinite(r.Eent) ? "Used as <b>" + sig(r.E, 4) + " V</b>" + (r.Eneg ? " (−|entered|)" : "") + " · " : "") + "E<sub>corr</sub> = " + sig(r.Ec, 4) + " V vs ref · E<sub>RHE</sub> = " + sig(r.Er, 4) + " V";
    S.gasIds.forEach(function (id) { var e = $("ij-fe-" + id); if (e) e.textContent = r.has && isFinite(r.fe[id]) ? "FE " + f2(r.fe[id]) + " % · j " + sig(r.j[id], 3) + " mA cm⁻² · n = " + C.nE(id) : "n = " + C.nE(id); });
    var t = $("ij-tot"); if (t) t.innerHTML = r.has ? "Σ gas FE <b>" + f2(r.feTot) + " %</b> · carbon " + f2(r.feC) + " % · " + (r.included ? "included" : '<span class="st-warn-t">' + esc(r.reason) + "</span>") : '<span class="st-muted">No ppm entered yet.</span>';
  }
  function renderInjList() {
    if (!M.res.length) { $("st-inj-list").innerHTML = ""; return; }
    $("st-inj-list").innerHTML = '<table class="st-table st-table--inj"><thead><tr><th>#</th><th>Clock</th><th>Blk</th><th>E</th><th>Σ FE</th><th>Use</th></tr></thead><tbody>' + M.res.map(function (r) {
      return '<tr data-goto="' + r.k + '" class="' + (r.ex ? "st-ex" : "") + (r.k === sel ? " is-sel" : "") + '"><td>' + r.k + "</td><td>" + C.fmtClock(r.ms, true).slice(4, 9) + "</td><td>" + (r.block + 1) + "</td><td>" + (isFinite(r.E) ? r.E.toFixed(3) : "—") + "</td><td>" + (r.has ? f2(r.feTot, 1) : "—") + "</td><td>" + (r.included ? "✓" : r.ex ? "ex" : "") + "</td></tr>";
    }).join("") + "</tbody></table><p class=\"gc-hint\">Tap a row to edit it.</p>";
  }

  /* ---------- blocks ---------- */
  function renderBlockCards() {
    $("st-blockcards").innerHTML = M.blocks.map(function (b) {
      return '<section class="st-bcard"><h3>Block ' + (b.b + 1) + ' <span>' + b.tStart.toFixed(0) + "–" + b.tEnd.toFixed(0) + " h · n = " + b.n + " · " + b.nEx + " excluded</span></h3>" +
        (function () { var withD = S.gasIds.filter(function (id) { return b.fe[id] && b.fe[id].n > 0; });
          return withD.length ? withD.map(function (id) { var p = C.P(id); return '<p class="st-kv"><span><i class="st-sw" style="background:' + p.hex + '"></i>' + esc(pn(p)) + "</span><b>" + pm(b.fe[id]) + " %<small> · j " + pm(b.j[id], 3) + "</small></b></p>"; }).join("") : '<p class="st-muted">No gas data yet.</p>'; })() +
        '<p class="st-kv st-kv--tot"><span>Σ gas FE</span><b>' + pm(b.tot) + ' %</b></p><p class="st-kv"><span>Gas carbon products</span><b>' + pm(b.carbon) + ' %</b></p>' +
        (function () { var k = M.chk && M.chk.blocks[b.b]; return '<p class="st-kv"><span>Σ liquid FE (time-weighted)</span><b>' + f2(k ? k.liqTW : NaN) + ' %</b></p><p class="st-kv st-kv--tot"><span>Total FE (gas + liquid)</span><b>' + f2(k ? k.feTot : NaN) + " %</b></p>"; })() +
        '<p class="st-kv"><span>E (' + (M.c.basis === "RHE" ? "V vs RHE" : "V vs ref") + ")</span><b>" + pm(b.Eb, 3) + "</b></p></section>";
    }).join("");
  }

  /* ---------- liquid windows ---------- */
  var openWins = {};
  function curWin() { if (!M.sch.ok) return 0; var t = nowMs(), k = 0; M.sch.windows.forEach(function (w) { if (w.startMs <= t) k = w.w; }); return k; }
  function renderSamples() {
    var cf = C.sampCfg(S);
    $("st-windows").innerHTML = M.sch.events.map(function (e, i) {
      var L = S.liq[i] || {}, open = openWins[i] != null ? openWins[i] : (i === curWin());
      if (e.skip) return '<div class="st-win st-win--skip"><span class="st-swap__h">' + esc(e.label) + '</span> <span class="st-muted">not taken · ' + C.fmtClock(e.ms, true) + " (untick “Not taken” in section 3 if it was)</span></div>";
      return '<details class="st-win" data-win="' + i + '"' + (open ? " open" : "") + '><summary class="st-win__sum"><span class="st-swap__h">' + esc(e.label) + '</span> <span class="st-fe-out" id="wn-sum-' + i + '"></span><span class="st-muted st-win__h" id="wn-h-' + i + '"></span></summary>' +
        '<p class="st-elapsed" id="wn-el-' + i + '"></p>' +
        '<label class="field"><span class="field__label">Cumulative charge from start, Q (C)</span><input class="input" inputmode="decimal" data-wf="Qcum" value="' + esc(L.Qcum || "") + '" id="wn-q-' + i + '" placeholder="blank → |I|·t"><span class="field__help">From Gamry Echem Analyst, t₀ up to the elapsed seconds above. Sign ignored. Overrides |I|·Δt.</span></label>' +
        (function () {
          function f(id) { var p = C.P(id), cc = (L.c || {})[id] || {};
            return '<div class="st-liqp"><p class="st-liqp__n"><i class="st-sw" style="background:' + p.hex + '"></i>' + esc(pn(p)) + ' <span class="st-fe-out" id="wn-fe-' + i + "-" + id + '"></span></p><div class="st-grid2">' +
              (cf.we ? '<label class="field"><span class="field__label">Catholyte WE (μM)</span><input class="input" inputmode="decimal" data-wc="' + id + '" data-side="we" value="' + esc(cc.we || "") + '"></label>' : "") +
              (cf.ce ? '<label class="field"><span class="field__label">Anolyte CE (μM)</span><input class="input" inputmode="decimal" data-wc="' + id + '" data-side="ce" value="' + esc(cc.ce || "") + '"></label>' : "") + '</div></div>'; }
          var sp = split(S.liqIds, MAIN_LIQ, function (id) { var cc = (L.c || {})[id] || {}; return String(cc.we || "").trim() !== "" || String(cc.ce || "").trim() !== ""; });
          return '<p class="gc-hint">Blank = not measured (stays blank); enter 0 if not detected.</p>' + sp[0].map(f).join("") + fold(sp[1].map(f).join(""), sp[1].length, "liquid products");
        })() +
        '<p class="st-injtot" id="wn-tot-' + i + '"></p></details>';
    }).join("");
  }
  function renderSamplesOut() {
    var cf = C.sampCfg(S), endS = C.isEndSample(S);
    M.wins.forEach(function (w) {
      var h = $("wn-h-" + w.w); if (!h || w.skip) return;
      var el = $("wn-el-" + w.w); if (el) el.innerHTML = "Elapsed from t₀: <b>" + Math.round(w.elS) + " s</b> (" + w.tH.toFixed(3) + " h, " + (w.logged ? "logged" : "planned") + ")" + (w.logged ? " · planned " + Math.round(w.elPlan) + " s" : "");
      var qi = $("wn-q-" + w.w); if (qi) qi.placeholder = "blank → " + (isFinite(w.Qcum) && !isFinite(w.Qcm) ? sig(w.Qcum, 5) + " C from |I|·t" : "|I|·t");
      h.textContent = C.fmtClock(w.ms, true) + " · " + Math.round(w.elS) + " s · V = " + (cf.we ? "WE " + sig(w.Vw, 4) + " mL" : "") + (cf.we && cf.ce ? ", " : "") + (cf.ce ? "CE " + sig(w.Vc, 4) + " mL" : "") + " · Q " + sig(w.Qcum, 4) + " C (" + w.Qsrc + ")";
      S.liqIds.forEach(function (id) {
        var e = $("wn-fe-" + w.w + "-" + id); if (!e) return;
        if (endS) e.textContent = isFinite(w.feCum[id]) ? "FE " + f2(w.feCum[id]) + " % · j " + sig(w.j[id], 3) + " mA cm⁻² · N " + sig(w.N[id].tot, 4) + " μmol" : "n = " + C.nE(id);
        else e.textContent = isFinite(w.feCum[id]) ? "cum. " + f2(w.feCum[id]) + " % · int. " + f2(w.fe[id]) + " % · j " + sig(w.j[id], 3) + " mA cm⁻² · N " + sig(w.N[id].tot, 4) + " μmol" : "n = " + C.nE(id);
      });
      $("wn-sum-" + w.w).textContent = isFinite(w.totCum) ? (endS ? "Σ " + f2(w.totCum) + " %" : "Σ cum. " + f2(w.totCum) + " %") : "";
      var prevMissing = !endS && w.w > 0 && M.wins[w.w - 1] && !M.wins[w.w - 1].has;
      $("wn-tot-" + w.w).innerHTML = isFinite(w.totCum) ? (endS ? "Σ liquid FE <b>" + f2(w.totCum) + " %</b> (whole run)" : "Σ liquid FE: cumulative <b>" + f2(w.totCum) + " %</b> · interval <b>" + f2(w.tot) + " %</b>") : (w.has && prevMissing ? '<span class="st-warn-t">An earlier sample has no data, so the amount it removed is unknown.</span>' : '<span class="st-muted">No concentrations yet.</span>');
    });
    var rows = M.wins.map(function (w) {
      if (w.skip) return '<tr class="st-ex"><td>—</td><td>' + C.fmtClock(w.ms, true).slice(4, 9) + '<span class="st-samp-sub">not taken</span></td><td colspan="3">' + esc(w.label) + " skipped</td></tr>";
      return "<tr><td>" + (endS ? "end" : w.k) + '</td><td>' + C.fmtClock(w.ms, true).slice(4, 9) + '<span class="st-samp-sub">' + Math.round(w.elS) + " s</span></td><td>" + (cf.we ? sig(w.Vw, 3) : "—") + " / " + (cf.ce ? sig(w.Vc, 3) : "—") + "</td><td>" + f2(w.totCum, 1) + "</td>" + (endS ? "" : "<td>" + f2(w.tot, 1) + "</td>") + "</tr>";
    }).join("");
    $("st-samp-table").innerHTML = endS
      ? '<table class="st-table st-table--samp"><thead><tr><th></th><th>Clock</th><th>V WE / CE (mL)</th><th>Σ FE %</th></tr></thead><tbody>' + rows + "</tbody></table>" +
        '<p class="gc-hint">V = initial volume V₀ (no mid-run withdrawals). FE = n·F·N/Q<sub>total</sub> over the whole run. Enter concentrations below.</p>'
      : '<table class="st-table st-table--samp"><thead><tr><th>#</th><th>Clock</th><th>V WE / CE (mL)</th><th>Σ cum. FE %</th><th>Σ int. FE %</th></tr></thead><tbody>' + rows + "</tbody></table>" +
        '<p class="gc-hint">V = volume just before the sample is drawn. Cumulative = average since the run start; interval = since the previous sample. Tap a sample below to enter concentrations.</p>';
  }
  function renderWindows() {
    if (!M.sch.ok) { $("st-windows").innerHTML = ""; return; }
    if (S.liqMode === "sample") { renderSamples(); return; }
    $("st-samp-table").innerHTML = "";
    $("st-windows").innerHTML = M.sch.windows.map(function (w) {
      var L = S.liq[w.w] || {};
      var open = openWins[w.w] != null ? openWins[w.w] : (w.w === curWin());
      return '<details class="st-win" data-win="' + w.w + '"' + (open ? " open" : "") + '><summary class="st-win__sum"><span class="st-swap__h">Window ' + (w.w + 1) + '</span> <span class="st-fe-out" id="wn-sum-' + w.w + '"></span><span class="st-muted st-win__h" id="wn-h-' + w.w + '"></span></summary>' +
        '<div class="st-grid2"><label class="field"><span class="field__label">V catholyte, WE (mL)</span><input class="input" inputmode="decimal" data-wf="Vw" value="' + esc(L.Vw || "") + '"></label>' +
        '<label class="field"><span class="field__label">V anolyte, CE (mL)</span><input class="input" inputmode="decimal" data-wf="Vc" value="' + esc(L.Vc || "") + '"></label></div>' +
        '<label class="field"><span class="field__label">Measured Q (C), optional</span><input class="input" inputmode="decimal" data-wf="Qm" value="' + esc(L.Qm || "") + '" placeholder="blank → |I|·Δt"></label>' +
        S.liqIds.map(function (id) { var p = C.P(id), cc = (L.c || {})[id] || {};
          return '<div class="st-liqp"><p class="st-liqp__n"><i class="st-sw" style="background:' + p.hex + '"></i>' + esc(pn(p)) + ' <span class="st-fe-out" id="wn-fe-' + w.w + "-" + id + '"></span></p><div class="st-grid2">' +
            '<label class="field"><span class="field__label">Catholyte WE (μM)</span><input class="input" inputmode="decimal" data-wc="' + id + '" data-side="we" value="' + esc(cc.we || "") + '"></label>' +
            '<label class="field"><span class="field__label">Anolyte CE (μM)</span><input class="input" inputmode="decimal" data-wc="' + id + '" data-side="ce" value="' + esc(cc.ce || "") + '"></label></div></div>'; }).join("") +
        '<p class="st-injtot" id="wn-tot-' + w.w + '"></p></details>';
    }).join("");
  }
  function renderWindowsOut() {
    if (S.liqMode === "sample") { if (M.sch.ok) renderSamplesOut(); else $("st-samp-table").innerHTML = ""; return; }
    M.wins.forEach(function (w) {
      var h = $("wn-h-" + w.w); if (!h) return;
      h.textContent = C.fmtClock(w.startMs, true) + " → " + C.fmtClock(w.endMs, true) + " · " + (w.dt / 3600).toFixed(2) + " h · Q " + sig(w.Q, 4) + " C (" + w.Qsrc + ")";
      S.liqIds.forEach(function (id) { var e = $("wn-fe-" + w.w + "-" + id); if (e) e.textContent = w.fe[id] != null && isFinite(w.fe[id]) ? "FE " + f2(w.fe[id]) + " %" : ""; });
      $("wn-sum-" + w.w).textContent = isFinite(w.tot) ? "Σ " + f2(w.tot) + " %" : "";
      $("wn-tot-" + w.w).innerHTML = isFinite(w.tot) ? "Σ liquid FE <b>" + f2(w.tot) + " %</b>" : (w.any ? '<span class="st-warn-t">Enter both volumes.</span>' : '<span class="st-muted">No concentrations yet.</span>');
    });
  }

  /* ---------- stability check ---------- */
  function renderCheck() {
    var k = M.chk; if (!k) { $("st-check").innerHTML = ""; return; }
    var eU = k.basis === "RHE" ? "E<sub>RHE</sub>" : "E<sub>corr</sub> vs ref", warn = "";
    if (k.flagged.length) warn += '<div class="st-alert" role="alert"><b>H₂ FE rising.</b> Block ' + k.flagged.map(function (b) { return b + 1; }).join(", ") + " exceed" + (k.flagged.length === 1 ? "s" : "") + " block " + (k.h2Base + 1) + " by more than " + k.thr + " percentage points. Check the GDE for flooding or salt before claiming stability.</div>";
    else if (k.h2Rising) warn += '<div class="st-alert st-alert--soft" role="status"><b>H₂ FE rises in every block</b> (still within ' + k.thr + " pp of block " + (k.h2Base + 1) + ").</div>";
    if (k.salt.length) warn += '<div class="st-alert st-alert--soft" role="status"><b>Droplets or salt</b> seen on the GDE back at: ' + esc(k.salt.join(", ")) + ".</div>";
    var rows = k.blocks.map(function (b) {
      return "<tr" + (b.flag ? ' class="st-flag"' : "") + "><td>" + (b.b + 1) + "</td><td>" + f2(b.h2, 1) + "</td><td>" + (isFinite(b.dH2) ? (b.dH2 >= 0 ? "+" : "") + b.dH2.toFixed(1) : "—") + (b.flag ? " ⚠" : "") + "</td><td>" + f2(b.gasC, 1) + "</td><td>" + f2(b.liqTW, 1) + "</td><td><b>" + f2(b.carbonTot, 1) + "</b></td></tr>";
    }).join("");
    $("st-check").innerHTML = warn +
      '<div class="st-metrics"><div class="st-metric"><span>E drift (last − first block)</span><b>' + (isFinite(k.driftMV) ? (k.driftMV >= 0 ? "+" : "") + k.driftMV.toFixed(1) + " mV" : "—") + "</b><small>" + eU + (k.first && k.last ? " · block " + (k.first.b + 1) + " → " + (k.last.b + 1) : "") + "</small></div>" +
      '<div class="st-metric"><span>E spread (max − min)</span><b>' + (isFinite(k.spreadMV) ? k.spreadMV.toFixed(1) + " mV" : "—") + "</b><small>included injections</small></div></div>" +
      '<table class="st-table st-table--chk"><thead><tr><th>Blk</th><th>H₂ FE %</th><th>Δ pp</th><th>Gas C %</th><th>Liq. %</th><th>C total %</th></tr></thead><tbody>' + rows + "</tbody></table>" +
      '<p class="gc-hint">Hydrogen (H₂) FE per block vs the first block with data. Gas C = gas carbon products (all tracked gases except H₂). Liq. = ' + (C.isEndSample(S) ? "not assigned to blocks (the liquid FE is over the whole run; see section 6)" : (S.liqMode === "sample" ? "interval liquid FE of the overlapping sample intervals" : "liquid FE of the overlapping electrolyte windows") + ", time-weighted (|I| constant, so charge ∝ time); blank until those windows have data") + ". C total = gas C + Liq.</p>";
  }

  /* ---------- charts (SVG) ---------- */
  function nice(m) { var p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
  function stacked(el, groups, prods, xlab, title) {
    var W = 360, H = 230, L = 40, Rm = 8, T = 22, B = 40, pw = W - L - Rm, ph = H - T - B;
    var tops = groups.map(function (g) { var s = 0; prods.forEach(function (p) { var v = g.v[p.id]; if (isFinite(v) && v > 0) s += v; }); return s + (isFinite(g.sd) ? g.sd : 0); });
    var ymax = nice(Math.max(10, Math.max.apply(null, tops.concat([0])) * 1.08)), y = function (v) { return T + ph - v / ymax * ph; };
    var bw = pw / Math.max(1, groups.length), s = '<svg viewBox="0 0 ' + W + " " + H + '" class="st-svg" role="img" aria-label="' + esc(title) + '"><text x="' + L + '" y="14" class="st-svg__t">' + esc(title) + "</text>";
    for (var q = 0; q <= 4; q++) { var v = ymax * q / 4, yy = y(v); s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + yy + '" y2="' + yy + '" class="st-grid"/><text x="' + (L - 4) + '" y="' + (yy + 3) + '" class="st-ax" text-anchor="end">' + +v.toFixed(1) + "</text>"; }
    groups.forEach(function (g, i) {
      var x = L + i * bw + bw * 0.18, w = bw * 0.64, acc = 0;
      prods.forEach(function (p) { var v = g.v[p.id]; if (!(isFinite(v) && v > 0)) return; s += '<rect x="' + x.toFixed(1) + '" y="' + y(acc + v).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (y(acc) - y(acc + v)).toFixed(1) + '" fill="' + p.hex + '"><title>' + esc(pn(p)) + ": " + v.toFixed(2) + " %</title></rect>"; acc += v; });
      if (isFinite(g.sd) && acc > 0) { var cx = x + w / 2; s += '<line x1="' + cx + '" x2="' + cx + '" y1="' + y(acc + g.sd) + '" y2="' + y(Math.max(0, acc - g.sd)) + '" class="st-whisk"/><line x1="' + (cx - 4) + '" x2="' + (cx + 4) + '" y1="' + y(acc + g.sd) + '" y2="' + y(acc + g.sd) + '" class="st-whisk"/>'; }
      s += '<text x="' + (x + w / 2) + '" y="' + (T + ph + 13) + '" class="st-ax" text-anchor="middle">' + esc(g.label) + "</text>";
    });
    s += '<text x="' + (L + pw / 2) + '" y="' + (H - 6) + '" class="st-ax" text-anchor="middle">' + esc(xlab) + '</text><text x="10" y="' + (T + ph / 2) + '" class="st-ax" transform="rotate(-90 10 ' + (T + ph / 2) + ')" text-anchor="middle">FE (%)</text></svg>';
    var leg = '<div class="st-legend">' + prods.map(function (p) { return '<span><i class="st-sw" style="background:' + p.hex + '"></i>' + esc(pn(p)) + "</span>"; }).join("") + "</div>";
    el.innerHTML = s + leg;
  }
  function renderCharts() {
    var endS = C.isEndSample(S);
    var gp = S.gasIds.filter(function (id) { return M.blocks.some(function (b) { return b.fe[id] && b.fe[id].n > 0; }); }).map(C.P),
      lp = S.liqIds.filter(function (id) { return M.wins.some(function (w) { return isFinite(endS ? w.feCum[id] : w.fe[id]); }); }).map(C.P);
    stacked($("ch-gas"), M.blocks.map(function (b) { var v = {}; S.gasIds.forEach(function (id) { v[id] = b.fe[id].m; }); return { label: "B" + (b.b + 1), v: v, sd: b.tot.sd }; }), gp, "Gas block (whisker = SD of Σ FE)", "Stacked gas FE by block");
    var sm = S.liqMode === "sample";
    stacked($("ch-liq"), M.wins.map(function (w) { var v = {}; S.liqIds.forEach(function (id) { v[id] = endS ? w.feCum[id] : w.fe[id]; }); return { label: endS ? "End" : (sm ? "S" : "W") + (w.w + 1), v: v }; }), lp, endS ? "End of run" : (sm ? "Interval ending at sample k" : "Electrolyte window"), endS ? "Liquid FE at the end of the run" : (sm ? "Interval liquid FE by sample" : "Liquid FE by window"));
    renderET();
  }
  function renderET() {
    var el = $("ch-et"); if (!M.sch.ok) { el.innerHTML = ""; return; }
    var c = M.c, rhe = c.basis === "RHE", pts = M.res.filter(function (r) { return isFinite(rhe ? r.Er : r.Ec); }).map(function (r) { return { x: r.h, y: rhe ? r.Er : r.Ec, ex: !r.included }; });
    var tr = [];
    if (DTAds) tr = DTAds.map(function (p) { var e = C.eChain(p[1], c, p[2]); return { x: p[0] / 3600, y: rhe ? e.Er : e.Ec }; }).filter(function (p) { return isFinite(p.y); });
    var ys = pts.map(function (p) { return p.y; }).concat(tr.map(function (p) { return p.y; }));
    var W = 360, H = 230, L = 50, Rm = 8, T = 22, B = 40, pw = W - L - Rm, ph = H - T - B, xmax = M.sch.runS / 3600;
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" class="st-svg" role="img" aria-label="E vs t"><text x="' + L + '" y="14" class="st-svg__t">E vs t' + (DTAds ? " (DTA trace + injections)" : " (at each injection)") + "</text>";
    var lo = ys.length ? Math.min.apply(null, ys) : -1, hi = ys.length ? Math.max.apply(null, ys) : 0; if (hi - lo < 0.02) { var mid = (hi + lo) / 2; lo = mid - 0.01; hi = mid + 0.01; } var pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    var X = function (v) { return L + v / xmax * pw; }, Y = function (v) { return T + ph - (v - lo) / (hi - lo) * ph; };
    for (var q = 0; q <= 4; q++) { var v = lo + (hi - lo) * q / 4; s += '<line x1="' + L + '" x2="' + (W - Rm) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="st-grid"/><text x="' + (L - 4) + '" y="' + (Y(v) + 3) + '" class="st-ax" text-anchor="end">' + v.toFixed(3) + "</text>"; }
    var step = xmax > 12 ? 4 : xmax > 4 ? 2 : 1;
    for (var t = 0; t <= xmax + 1e-9; t += step) s += '<text x="' + X(t) + '" y="' + (T + ph + 13) + '" class="st-ax" text-anchor="middle">' + t + "</text>";
    M.sch.events.forEach(function (e) { var x = X(e.el / 3600); if (e.type === "swap") s += '<line x1="' + x + '" x2="' + x + '" y1="' + T + '" y2="' + (T + ph) + '" class="st-swapline"><title>' + esc(e.label) + " " + C.fmtClock(e.ms, true) + "</title></line>"; });
    if (tr.length) s += '<path d="' + tr.map(function (p, i) { return (i ? "L" : "M") + X(p.x).toFixed(1) + " " + Y(p.y).toFixed(1); }).join("") + '" class="st-trace"/>';
    pts.forEach(function (p) { s += '<circle cx="' + X(p.x).toFixed(1) + '" cy="' + Y(p.y).toFixed(1) + '" r="2.6" class="' + (p.ex ? "st-pt st-pt--ex" : "st-pt") + '"/>'; });
    if (!ys.length) s += '<text x="' + (L + pw / 2) + '" y="' + (T + ph / 2) + '" class="st-ax" text-anchor="middle">Enter E at each injection</text>';
    s += '<text x="' + (L + pw / 2) + '" y="' + (H - 6) + '" class="st-ax" text-anchor="middle">t (h) · dashed = ' + (S.liqMode === "sample" ? "liquid sample" : "electrolyte swap") + '</text><text x="10" y="' + (T + ph / 2) + '" class="st-ax" transform="rotate(-90 10 ' + (T + ph / 2) + ')" text-anchor="middle">' + (rhe ? "E (V vs RHE)" : "E_corr (V vs ref)") + "</text></svg>";
    el.innerHTML = s;
  }

  /* ---------- live countdowns ---------- */
  function tick() {
    if (!M || !M.sch.ok) { ["lv-inj", "lv-swap", "lv-run"].forEach(function (i) { $(i).textContent = "—"; }); return; }
    var t = nowMs(), nx = null; M.sch.injections.some(function (j) { if (j.ms > t) { nx = j; return true; } return false; });
    $("lv-inj").textContent = nx ? "#" + nx.k + " · " + C.fmtClock(nx.ms, true) : "none left";
    $("lv-inj-s").textContent = nx ? "in " + C.fmtDur((nx.ms - t) / 1000) + " · block " + (nx.block + 1) : "";
    var ns = null; M.sch.events.some(function (e) { if (!e.logged && !e.skip && e.ms > t) { ns = e; return true; } return false; });
    $("lv-swap").textContent = ns ? ns.label + " · " + C.fmtClock(ns.ms, true) : "none pending";
    $("lv-swap-s").textContent = ns ? "in " + C.fmtDur((ns.ms - t) / 1000) : "";
    var el = (t - M.sch.t0) / 1000;
    $("lv-run").textContent = el < 0 ? "starts " + C.fmtClock(M.sch.t0, true) : el > M.sch.runS ? "finished" : C.fmtDur(el) + " elapsed";
    $("lv-run-s").textContent = el < 0 ? "in " + C.fmtDur(-el) : el > M.sch.runS ? "" : "block " + (Math.min(M.sch.nBlocks - 1, Math.floor(el / M.sch.blockS)) + 1) + " of " + M.sch.nBlocks;
  }

  /* ---------- full render (inputs) ---------- */
  function syncInputs() {
    document.querySelectorAll("[data-s]").forEach(function (e) { var k = e.getAttribute("data-s"); if (document.activeElement !== e) e.value = S[k] == null ? "" : S[k]; });
    refreshE0Sign();
  }
  /* v1.9.1: custom E° sign toggle state */
  function refreshE0Sign() {
    var on = ES.neg(S.E0, S.E0neg, false), b = $("st-e0neg"); if (!b) return;
    b.classList.toggle("is-on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); b.textContent = on ? "−" : "+";
    b.setAttribute("aria-label", "Custom E° sign: " + (on ? "negative (−), tap to make positive" : "positive (+), tap to make negative"));
  }
  function renderAll() {
    M = C.computeAll(S, DTA); syncInputs(); renderSwaps(); renderProdPick(); renderInjSelect(); renderInjEditor(); renderWindows(); compute();
  }

  /* ---------- DTA ---------- */
  function setDTA(d, quiet) {
    DTA = d; DTAds = null;
    if (d) { var ds = C.downsample(d.t, d.v, 1200), idx = {}; d.t.forEach(function (t, k) { idx[t] = k; }); DTAds = ds.map(function (p) { return [p[0], p[1], d.i[idx[p[0]]]]; }); }
    $("dta-info").textContent = d ? "Loaded " + (d.name || "trace") + ": " + d.n + " points over " + (d.t[d.n - 1] / 3600).toFixed(2) + " h (" + d.tables + " table" + (d.tables > 1 ? "s" : "") + "), file DATE/TIME " + (d.date || "?") + " " + (d.time || "?") + ". Shown downsampled; exported in full. T taken as seconds from the run start." : "No .DTA loaded. T in the file is taken as seconds from the run start.";
    if (!quiet) compute();
  }

  /* ---------- export ---------- */
  function dl(blob, name) {
    var touch = matchMedia("(pointer: coarse)").matches || matchMedia("(display-mode: standalone)").matches;
    try { var file = new File([blob], name, { type: blob.type }); if (touch && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file], title: name }).catch(function () {}); return; } } catch (e) {}
    var a = document.createElement("a"), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  function stamp() { return C.toInputSGT(Date.now()).replace(/[:T]/g, "-").slice(0, 16); }
  function exportXlsx() {
    if (!M.sch.ok) { toast("Fix the schedule errors first."); return Promise.resolve(); }
    if (!root.ExcelJS) { toast("Excel library not loaded."); return Promise.resolve(); }
    var wb = C.buildWorkbook(root.ExcelJS, C.computeAll(S, DTA), { version: root.APP_VERSION || "" });
    return wb.xlsx.writeBuffer().then(function (buf) {
      root.__lastXlsx = buf;
      if (root.__noDownload) return;
      dl(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "Stability_" + (S.runName ? S.runName.replace(/[^\w.-]+/g, "_").slice(0, 40) + "_" : "") + stamp() + ".xlsx");
    });
  }

  /* ---------- saved runs ---------- */
  /* ---------- v1.9.0 auto-save ---------- */
  var AS = null, ASLINK = "fecalc.autosave.stab.link.v1";
  function asLinked() { try { return JSON.parse(localStorage.getItem(ASLINK)); } catch (e) { return null; } }
  function asPutExisting(id, state) {
    return store.all().then(function (list) {
      var cur = list.filter(function (x) { return x.id === id; })[0];
      if (!cur) return Promise.reject(new Error("entry missing"));
      var k = M.chk;
      cur.state = JSON.parse(JSON.stringify(state));
      cur.summary = { driftMV: k ? k.driftMV : null, nInj: M.res.filter(function (r) { return r.has; }).length, flagged: k ? k.flagged.length : 0 };
      cur.updatedAt = new Date().toISOString(); cur.appVersion = root.APP_VERSION || "";
      return store.put(cur);
    }).then(function () { setDirty(false); });
  }
  function initAutosave() {
    if (!root.FEAutosave || AS) return Promise.resolve();
    AS = root.FEAutosave.attach({ linkKey: ASLINK, bar: document.querySelector(".st-bar"),
      getState: function () { return S; }, put: asPutExisting });
    var id = asLinked();
    if (!id) return Promise.resolve();
    return store.all().then(function (list) {
      var r = list.filter(function (x) { return x.id === id; })[0];
      if (!r) { AS.unlink(); return; }
      AS.link(id, C.migrate(JSON.parse(JSON.stringify(r.state))));
    });
  }

  function saveRun() {
    var now = new Date().toISOString(), k = M.chk;
    var rec = { id: uid(), name: (S.runName || "").trim() || "Stability run " + C.fmtISO(Date.now()).slice(0, 16), createdAt: now, appVersion: root.APP_VERSION || "",
      state: JSON.parse(JSON.stringify(S)), summary: { driftMV: k ? k.driftMV : null, nInj: M.res.filter(function (r) { return r.has; }).length, flagged: k ? k.flagged.length : 0 } };
    return store.put(rec).then(function () { if (AS) AS.link(rec.id, rec.state); setDirty(false); toast("Saved as a new record: " + rec.name); });
  }
  function renderRuns() {
    return store.all().then(function (list) {
      list.sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); });
      $("st-backend").textContent = store.kind;
      $("st-runs").innerHTML = list.length ? list.map(function (r) {
        var s = r.summary || {};
        return '<article class="hx-card" data-id="' + esc(r.id) + '"><div class="hx-card__head"><h3 class="hx-card__name">' + esc(r.name) + '</h3><span class="hx-card__fe">' + (s.nInj || 0) + ' inj.</span></div>' +
          '<p class="hx-card__meta">' + esc(C.fmtISO(Date.parse(r.createdAt))) + " SGT · drift " + (isFinite(s.driftMV) && s.driftMV != null ? s.driftMV.toFixed(1) + " mV" : "—") + (s.flagged ? " · H₂ flag" : "") + "</p>" +
          '<div class="hx-card__actions"><button type="button" class="btn btn--secondary" data-act="open">Open</button><button type="button" class="btn btn--ghost" data-act="json">.json</button><button type="button" class="btn btn--ghost" data-act="del">Delete</button></div></article>';
      }).join("") : '<p class="hx-empty">No saved runs yet. “Save run” stores a new record each time.</p>';
      return list;
    });
  }
  function runAct(id, a) {
    store.all().then(function (list) {
      var r = list.filter(function (x) { return x.id === id; })[0]; if (!r) return;
      if (a === "open") { if (dirty && !confirm("Replace the current unsaved inputs with “" + r.name + "”?")) return; ucRegister(r.state); S = C.migrate(JSON.parse(JSON.stringify(r.state))); ucSync(S); openSw = {}; openWins = {}; persist(); setDirty(false); renderAll(); if (AS) AS.link(r.id, S); closeDlg(); toast("Opened " + r.name); }
      else if (a === "json") dl(new Blob([C.backupJSON([r], root.APP_VERSION)], { type: "application/json" }), "stability-run_" + r.id.slice(-8) + ".json");
      else if (a === "del" && confirm("Delete “" + r.name + "” from this device? This cannot be undone.")) store.del(id).then(function () { if (AS && asLinked() === id) AS.unlink(); }).then(renderRuns).then(function () { toast("Deleted"); });
    });
  }
  function closeDlg() { var d = $("st-runs-dlg"); if (d.close) d.close(); else d.removeAttribute("open"); }

  /* ---------- default swaps from the liquid sampling interval ---------- */
  function regen(resetPinned, why) {
    var r = C.regenSwaps(S, resetPinned);
    if (!r) { toast("Fix the schedule first (swaps not regenerated)."); return false; }
    var ev = S.liqMode === "sample" ? "samples" : "swaps";
    if (r.lost.length && !confirm("The new interval has fewer " + ev + " than the ones you annotated. " + r.lost.join(", ") + " would lose their logged time/notes. Continue?")) { toast(ev.charAt(0).toUpperCase() + ev.slice(1) + " kept as they were."); return false; }
    S.swaps = r.swaps; S.liq = r.liq;
    if (!S.final.pinned) S.final.planned = C.toInputSGT(C.parseSGT(S.runStart) + C.pnum(S.runH) * 3600e3);
    openSw = {}; persist(); setDirty(true); renderAll();
    if (why) toast(why + ": " + (S.liqMode === "sample" ? (C.isEndSample(S) ? "one liquid sample at the run end." : (S.swaps.length + 1) + " liquid samples (last at the run end).") : S.swaps.length + " swaps + final collection (" + (S.swaps.length + 1) + " liquid windows)."));
    return true;
  }

  /* ---------- events ---------- */
  function bind() {
    document.addEventListener("input", function (e) {
      var t = e.target, k;
      if ((k = t.getAttribute("data-s"))) {
        if (k === "runStart") { var o0 = C.parseSGT(S.runStart), n0 = C.parseSGT(t.value), f0 = C.parseSGT(S.firstInj); if (isFinite(o0) && isFinite(n0) && isFinite(f0)) S.firstInj = C.toInputSGT(f0 + (n0 - o0)); }
        S[k] = t.value; if (k === "E0") refreshE0Sign(); if (k === "eref") { var r = C.EREF[t.value]; if (r && r.E0 != null) S.E0 = String(r.E0); } var structural = /^(runStart|firstInj|interval|blockH|runH)$/.test(k); persist(); setDirty(true); if (structural) { M = C.computeAll(S, DTA); if (k === "runStart") syncInputs(); renderInjSelect(); renderInjEditor(); renderWindows(); } compute(); return; }
      var sw = t.closest("[data-sw]");
      if (sw && t.getAttribute("data-swf")) { var src = swapSrc(+sw.getAttribute("data-sw")), f = t.getAttribute("data-swf"); src[f] = t.type === "checkbox" ? t.checked : t.value; if (f === "planned") src.pinned = true; if (f === "skip" && !t.checked) delete src.skip; persist(); setDirty(true); if (f === "planned" || f === "actual" || f === "skip") { M = C.computeAll(S, DTA); renderWindows(); renderInjEditor(); } compute(); return; }
      if (t.getAttribute("data-inj") === "E") { var recE = S.inj[sel] = S.inj[sel] || { ppm: {} }; recE.E = t.value; changed();
        var bE = $("ij-eneg"), negE = C.injEneg(recE, S);
        if (bE) { bE.classList.toggle("is-on", negE); bE.setAttribute("aria-pressed", negE ? "true" : "false"); bE.textContent = negE ? "−" : "+";
          bE.setAttribute("aria-label", "Sign of E at this injection: " + (negE ? "negative (−), tap to make positive" : "positive (+), tap to make negative")); }
        return; }
      if ((k = t.getAttribute("data-ppm"))) { var rec = S.inj[sel] = S.inj[sel] || { ppm: {} }; rec.ppm = rec.ppm || {}; rec.ppm[k] = t.value; changed(); return; }
      if (t.id === "ij-ex") { var r2 = S.inj[sel] = S.inj[sel] || { ppm: {} }; r2.ex = t.checked; changed(); renderInjEditor(); renderInjOut(); return; }
      var win = t.closest("[data-win]");
      if (win) { var w = +win.getAttribute("data-win"), L = S.liq[w] = S.liq[w] || { c: {} }; L.c = L.c || {};
        if (t.getAttribute("data-wf")) L[t.getAttribute("data-wf")] = t.value;
        else if ((k = t.getAttribute("data-wc"))) { (L.c[k] = L.c[k] || {})[t.getAttribute("data-side")] = t.value; }
        changed(); return; }
      if ((k = t.getAttribute("data-prod"))) { var key = k === "gas" ? "gasIds" : "liqIds", ids = []; document.querySelectorAll('[data-prod="' + k + '"]:checked').forEach(function (c) { ids.push(c.value); });
        var order = C.PRESET_ORDER.concat(UC ? UC.list().map(function (c) { return c.id; }) : []);
        S[key] = order.filter(function (id) { return ids.indexOf(id) > -1; });
        if (UC) { S.userOff = S.userOff || []; UC.list().forEach(function (c) {
          if ((c.phase === "liquid" ? "liquid" : "gas") !== k) return;
          var on = ids.indexOf(c.id) > -1, off = S.userOff.indexOf(c.id) > -1;
          if (on && off) S.userOff = S.userOff.filter(function (x) { return x !== c.id; });
          if (!on && !off) S.userOff.push(c.id);
        }); }
        persist(); setDirty(true); M = C.computeAll(S, DTA); renderInjEditor(); renderWindows(); compute(); }
    });
    document.addEventListener("change", function (e) {
      var k0 = e.target.getAttribute && e.target.getAttribute("data-s");
      if (k0 && /^(liqH|runStart|firstInj|interval|runH)$/.test(k0)) regen(false, k0 === "liqH" ? "Liquid sampling every " + S.liqH + " h" : "Schedule changed");
      if (e.target.id === "st-samprep") { S.sampRep = e.target.checked; changed(); }
      if (e.target.id === "st-exinj1") { S.exInj1 = e.target.checked; changed(); renderInjEditor(); renderInjOut(); }
      if (e.target.id === "st-exfirst") { S.exFirst = e.target.checked; changed(); renderInjEditor(); renderInjOut(); }
      if (e.target.id === "st-eneg") { S.Eneg = e.target.checked; Object.keys(S.inj || {}).forEach(function (k) { if (S.inj[k]) delete S.inj[k].Eneg; }); changed(); renderInjEditor(); renderInjOut(); }
      if (e.target.type === "checkbox" && e.target.closest("[data-sw]")) e.target.dispatchEvent(new Event("input", { bubbles: true })); });
    document.addEventListener("click", function (e) {
      var b = e.target.closest("button, tr[data-goto]"); if (!b) return;
      if (b.hasAttribute("data-asf-k")) { asfSel = +b.getAttribute("data-asf-k"); renderASF(); return; }
      var seg = b.closest("[data-seg]");
      if (seg && b.classList.contains("seg__btn")) { var sk = seg.getAttribute("data-seg"), was = S[sk]; S[sk] = b.dataset.v;
        if (sk === "liqMode" && was !== b.dataset.v) {
          S.exFirst = b.dataset.v === "swap"; openSw = {}; openWins = {};
          if (b.dataset.v === "sample") {
            S.liqPlan = "end";
            var keepEnd = (S.liq || {})[(S.swaps || []).length];
            if (!Object.keys(S.liq || {}).some(function (k) { return C.hasLiqData(S.liq[k]); })) { S.swaps = []; S.liq = keepEnd ? { 0: keepEnd } : {}; }
            else { /* logged mid-run liquid data: keep interval mass balance */ S.liqPlan = "interval"; }
          }
          persist(); setDirty(true); renderAll();
          toast(b.dataset.v === "sample" ? (C.isEndSample(S) ? "Sampling mode: one liquid sample at the run end. V = V₀, FE over the whole run." : "Sampling mode: electrolyte stays, products accumulate. First-injection exclusion off.") : "Swap mode: liquid FE per swap-to-swap window. First injection after each swap excluded.");
          return;
        }
        if (sk === "sampCh") { persist(); setDirty(true); M = C.computeAll(S, DTA); renderWindows(); compute(); return; }
        changed(); return; }
      var sw = b.closest("[data-sw]");
      if (sw && b.getAttribute("data-swact")) { var i = +sw.getAttribute("data-sw"), src = swapSrc(i);
        if (b.getAttribute("data-swact") === "now") { src.actual = C.toInputSGT(Math.floor(nowMs() / 1000) * 1000); toast((M.sch.events[i] ? M.sch.events[i].label : "Event") + " logged at " + C.fmtClock(nowMs(), true)); }
        else src.actual = "";
        sw.querySelector('[data-swf="actual"]').value = src.actual; persist(); setDirty(true); M = C.computeAll(S, DTA); renderWindows(); renderInjEditor(); compute(); return; }
      if (b.hasAttribute("data-goto")) { sel = +b.getAttribute("data-goto"); renderInjSelect(); renderInjEditor(); compute(); $("st-inj-editor").scrollIntoView({ block: "start", behavior: "smooth" }); return; }
      var hc = b.closest(".hx-card"); if (hc && b.getAttribute("data-act")) { runAct(hc.getAttribute("data-id"), b.getAttribute("data-act")); return; }
      if (b.hasAttribute("data-close")) { closeDlg(); return; }
      switch (b.id) {
        case "ij-prev": if (sel > 1) { sel--; renderInjSelect(); renderInjEditor(); compute(); } break;
        case "ij-next": if (sel < M.sch.injections.length) { sel++; renderInjSelect(); renderInjEditor(); compute(); } break;
        case "ij-now": sel = currentInj(); renderInjSelect(); renderInjEditor(); compute(); break;
        case "ij-eneg": var recN = S.inj[sel] = S.inj[sel] || { ppm: {} };
          /* v1.9.1: turning OFF also removes a typed minus, so the potential really becomes positive */
          if (C.injEneg(recN, S)) { recN.Eneg = false; recN.E = ES.strip(recN.E); } else recN.Eneg = true;
          changed(); renderInjEditor(); renderInjOut(); break;
        case "st-e0neg": if (ES.neg(S.E0, S.E0neg, false)) { S.E0neg = false; S.E0 = ES.strip(S.E0); } else S.E0neg = true;
          syncInputs(); changed(); break;
        case "ij-ex-reset": if (S.inj[sel]) delete S.inj[sel].ex; changed(); renderInjEditor(); renderInjOut(); break;
        case "st-start-now": var nw = C.toInputSGT(Math.floor(nowMs() / 1000) * 1000), o1 = C.parseSGT(S.runStart), f1 = C.parseSGT(S.firstInj);
          if (!confirm("Set the run start (t₀) to now, " + C.fmtClock(C.parseSGT(nw)) + " SGT? The first injection keeps its offset and planned sample times are regenerated.")) break;
          if (isFinite(o1) && isFinite(f1)) S.firstInj = C.toInputSGT(f1 + (C.parseSGT(nw) - o1)); S.runStart = nw; persist(); setDirty(true); syncInputs(); regen(false, "Run start set to now"); break;
        case "an-now": $("an-t").value = C.toInputSGT(Math.floor(nowMs() / 1000) * 1000); break;
        case "an-apply": var v = C.reanchor($("an-k").value, $("an-t").value, S.interval); if (!v) { toast("Enter an injection number and a valid time."); break; } S.firstInj = v; persist(); setDirty(true); syncInputs(); regen(false); toast("First injection re-anchored to " + C.fmtClock(C.parseSGT(v)) + "; planned " + (S.liqMode === "sample" ? "samples" : "swaps") + " moved mid-gap (logged kept)."); break;
        case "sw-auto": if (!confirm("Reset all planned " + (S.liqMode === "sample" ? "sample" : "swap") + " times to the defaults for " + S.liqH + " h sampling? Logged times, ticks and notes are kept.")) break; regen(true, S.liqMode === "sample" ? "Planned sample times reset" : "Planned swaps reset"); break;
        case "dta-clear": setDTA(null); if (blobs) blobs.del("dta").catch(function () {}); break;
        case "st-export": exportXlsx(); break;
        case "st-save": saveRun(); break;
        case "st-open": renderRuns().then(function () { var d = $("st-runs-dlg"); if (d.showModal) d.showModal(); else d.setAttribute("open", ""); }); break;
        case "st-backup": store.all().then(function (l) { dl(new Blob([C.backupJSON(l, root.APP_VERSION)], { type: "application/json" }), "stability-backup_" + stamp() + ".json"); }); break;
        case "st-new": if (!confirm("Clear all inputs and start a new run? Save first if you want to keep this one.")) break; S = C.defaults(); sel = 1; openSw = {}; openWins = {}; persist(); setDirty(false); if (AS) AS.unlink(); setDTA(null, true); if (blobs) blobs.del("dta").catch(function () {}); renderAll(); break;
      }
    });
    document.addEventListener("toggle", function (e) { var d = e.target; if (d.matches && d.matches("details[data-win]")) openWins[+d.getAttribute("data-win")] = d.open; if (d.matches && d.matches("details[data-sw]")) openSw[+d.getAttribute("data-sw")] = d.open; }, true);
    $("ij-sel").addEventListener("change", function (e) { sel = +e.target.value; renderInjEditor(); compute(); });
    $("dta-file").addEventListener("change", function (e) {
      var f = e.target.files[0]; if (!f) return; var rd = new FileReader();
      rd.onload = function () { try { var d = C.parseDTA(rd.result); d.name = f.name; setDTA(d); if (blobs) blobs.put("dta", d).catch(function () {}); toast("Loaded " + d.n + " points"); } catch (err) { toast(err.message); } };
      rd.readAsText(f); e.target.value = "";
    });
    $("st-restore").addEventListener("change", function (e) {
      var f = e.target.files[0]; if (!f) return; var rd = new FileReader();
      rd.onload = function () { try { var inc = C.parseBackup(rd.result); store.all().then(function (have) { var ids = {}; have.forEach(function (r) { ids[r.id] = 1; }); var add = inc.filter(function (r) { return !ids[r.id]; }); return Promise.all(add.map(function (r) { return store.put(r); })).then(function () { toast("Restored " + add.length + " · skipped " + (inc.length - add.length) + " duplicate(s)"); return renderRuns(); }); }); } catch (err) { toast(err.message); } };
      rd.readAsText(f); e.target.value = "";
    });
  }

  function init() {
    S = load();
    ucSync(S);
    $("st-eref").innerHTML = Object.keys(C.EREF).map(function (k) { return '<option value="' + k + '">' + esc(C.EREF[k].label) + "</option>"; }).join("");
    bind(); bindUserCompounds(); M = C.computeAll(S, DTA); sel = currentInj(); renderAll();
    setInterval(tick, 1000);
    if (replanMsg) { var mb = document.createElement("div"); mb.className = "st-alert st-alert--soft st-replan"; mb.setAttribute("role", "status"); mb.textContent = replanMsg; $("st-msgs").parentNode.insertBefore(mb, $("st-msgs")); }
    if (upgraded) { persist(); setTimeout(function () {
      var startMsg = "Run moved to the new default start " + C.fmtClock(C.parseSGT(S.runStart)) + " SGT (nothing was logged).";
      toast(upgraded === "v170start" ? (replanMsg ? replanMsg + " " + startMsg : startMsg) : upgraded === "v170" ? (replanMsg || "Plan updated to 24 h, 1697 s injections and one end liquid sample.") : upgraded === "start" ? startMsg : "Updated to 1 mL HSGC sampling every " + S.liqH + " h: " + (S.swaps.length + 1) + " samples, no electrolyte swaps.");
    }, 300); }
    openStores().then(function () { if (blobs) return blobs.get("dta").then(function (d) { if (d && d.n) setDTA(d); }); }).catch(function () {}).then(function () { return initAutosave(); });
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
    root.StabUI = { state: function () { return S; }, model: function () { return M; }, exportXlsx: exportXlsx, setDTA: setDTA, saveRun: saveRun, runs: function () { return store.all(); }, select: function (k) { sel = k; renderInjSelect(); renderInjEditor(); compute(); }, renderAll: renderAll, load: function (st) { S = st; persist(); renderAll(); } };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})(window);
