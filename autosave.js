/* v1.9.0 auto-save (main FE calculator + stability page). On-device only.
   Once the current run has been saved as a history entry (or a saved entry was opened), the linked entry is overwritten
   every 60 s if the inputs changed since the last save. Opt-out is remembered per entry. Never creates entries. */
(function (root) {
  "use strict";
  var OPTKEY = "fecalc.autosave.off.v1"; /* { entryId: true } = opted out */
  function ls() { try { return root.localStorage; } catch (e) { return null; } }
  function readJSON(k, d) { var s = ls(); if (!s) return d; try { var v = JSON.parse(s.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function writeJSON(k, v) { var s = ls(); if (!s) return; try { s.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function isOff(id) { var o = readJSON(OPTKEY, {}); return !!(id && o[id]); }
  function setOff(id, off) { if (!id) return; var o = readJSON(OPTKEY, {}); if (off) o[id] = true; else delete o[id]; writeJSON(OPTKEY, o); }
  function hhmmSGT(d) {
    try { return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Singapore", hour: "2-digit", minute: "2-digit", hour12: false }).format(d); }
    catch (e) { var t = new Date(d.getTime() + 8 * 3600e3); return ("0" + t.getUTCHours()).slice(-2) + ":" + ("0" + t.getUTCMinutes()).slice(-2); }
  }

  /* opts: { linkKey, bar (element the controls are inserted after), getId(), setId(id),
             getState() -> object, put(id, state) -> Promise (overwrite that entry only; reject if it no longer exists),
             intervalMs } */
  function attach(opts) {
    var linkKey = opts.linkKey, interval = opts.intervalMs || 60000;
    var lastSig = null, lastSavedAt = null, busy = false, timer = null;
    var wrap = document.createElement("div");
    wrap.className = "as-bar";
    wrap.innerHTML = '<label class="as-toggle"><input type="checkbox" class="as-cb"><span>Auto-save every minute</span></label><span class="as-status" aria-live="polite"></span>';
    opts.bar.parentNode.insertBefore(wrap, opts.bar.nextSibling);
    var cb = wrap.querySelector(".as-cb"), status = wrap.querySelector(".as-status");

    function sig() { try { return JSON.stringify(opts.getState()); } catch (e) { return String(Math.random()); } }
    function linkedId() { var id = readJSON(linkKey, null); return typeof id === "string" && id ? id : null; }
    function render() {
      var id = linkedId();
      cb.disabled = !id;
      cb.checked = !!id && !isOff(id);
      wrap.classList.toggle("is-disabled", !id);
      var txt;
      if (!id) txt = "Save as a new entry to turn on auto-save";
      else if (isOff(id)) txt = "Auto-save off for this entry";
      else if (lastSavedAt) txt = "Auto-saved " + hhmmSGT(lastSavedAt) + " SGT";
      else txt = "Auto-save on";
      status.textContent = txt;
    }
    /* Link the current run to an entry (after manual save-as-new, update, or opening an entry). */
    function link(id, savedState) {
      if (!id) return unlink();
      writeJSON(linkKey, id);
      lastSig = savedState !== undefined ? JSON.stringify(savedState) : sig();
      lastSavedAt = null;
      render();
    }
    function unlink() { writeJSON(linkKey, null); lastSig = null; lastSavedAt = null; render(); }
    function active() { var id = linkedId(); return !!id && !isOff(id); }
    function tick(force) {
      if (busy || !active()) return Promise.resolve(false);
      var id = linkedId(), now = sig();
      if (lastSig === null) { lastSig = now; return Promise.resolve(false); }
      if (now === lastSig) return Promise.resolve(false);
      busy = true;
      var state = opts.getState();
      return Promise.resolve().then(function () { return opts.put(id, state); }).then(function () {
        busy = false; lastSig = JSON.stringify(state); lastSavedAt = new Date(); render(); return true;
      }, function () { busy = false; status.textContent = "Auto-save failed (entry not found?)"; return false; });
    }
    cb.addEventListener("change", function () {
      var id = linkedId(); if (!id) { render(); return; }
      setOff(id, !cb.checked); render();
      if (cb.checked) tick();
    });
    timer = setInterval(function () { tick(); }, interval);
    function onHide() { if (document.visibilityState === "hidden") tick(); }
    document.addEventListener("visibilitychange", onHide);
    root.addEventListener("pagehide", function () { tick(); });
    render();
    return { link: link, unlink: unlink, tick: tick, render: render, linkedId: linkedId, _timer: timer,
      markSaved: function () { lastSig = sig(); } };
  }
  root.FEAutosave = { attach: attach, isOff: isOff, setOff: setOff, hhmmSGT: hhmmSGT };
  if (typeof module !== "undefined" && module.exports) module.exports = root.FEAutosave;
})(typeof window !== "undefined" ? window : globalThis);
