/* v1.9.1 — minus-sign helpers for potential inputs, shared by the main calculator and the stability page.
   Phone numeric keypads (inputmode="decimal", iOS in particular) have no minus key, so each potential field
   gets a "−" toggle and each run gets an "all potentials negative" toggle.
   Sign semantics (same as the stability page since v1.7.0, extended so a typed minus counts too):
     flag on  = per-field override if set, else the run-level toggle
     negative = flag on OR the entered value is negative (a typed "-" is kept as typed)
     E_used   = negative ? −|E_entered| : E_entered
   Turning a toggle OFF clears a typed minus in that field, so the potential really becomes positive. */
(function (root) {
  "use strict";
  var MINUS = /^\s*[-\u2212\u2013\u2014]/;
  function pnum(v) { if (v == null || v === "") return NaN; var n = parseFloat(String(v).replace(",", ".").replace(MINUS, "-")); return isFinite(n) ? n : NaN; }
  function typedNeg(v) { return MINUS.test(String(v == null ? "" : v)) || pnum(v) < 0; }
  function flag(ov, run) { return ov != null ? !!ov : !!run; }
  function neg(entered, ov, run) { return flag(ov, run) || typedNeg(entered); }
  function signed(entered, ov, run) { var E = pnum(entered); if (!isFinite(E)) return NaN; return neg(entered, ov, run) ? -Math.abs(E) : E; }
  /* Remove a typed minus (ASCII -, U+2212, en/em dash) from the start of the text; leaves the rest as typed. */
  function strip(v) { var s = String(v == null ? "" : v); return MINUS.test(s) ? s.replace(MINUS, "") : s; }
  /* Button HTML. key: data-esign value identifying the field ("set", "e0", or an injection index). */
  function btn(on, key, label) {
    return '<button type="button" class="esign__btn' + (on ? " is-on" : "") + '" data-esign="' + key + '" aria-pressed="' + (on ? "true" : "false") +
      '" aria-label="' + label + ': ' + (on ? "negative (−), tap to make positive" : "positive (+), tap to make negative") + '" title="Minus sign">' + (on ? "−" : "+") + "</button>";
  }
  function paint(b, on, label) {
    if (!b) return;
    b.classList.toggle("is-on", !!on); b.setAttribute("aria-pressed", on ? "true" : "false"); b.textContent = on ? "−" : "+";
    b.setAttribute("aria-label", label + ": " + (on ? "negative (−), tap to make positive" : "positive (+), tap to make negative"));
  }
  var api = { pnum: pnum, typedNeg: typedNeg, flag: flag, neg: neg, signed: signed, strip: strip, btn: btn, paint: paint };
  root.ESign = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof self !== "undefined" ? self : this);
