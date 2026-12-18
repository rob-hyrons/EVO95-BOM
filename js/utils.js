(function (global) {
  "use strict";

  const Evo = (global.EvoBOM = global.EvoBOM || {});

  Evo.norm = function (s) {
    return String(s || "").trim().replace(/\s+/g, " ").toLowerCase();
  };

  Evo.num = function (v) {
    if (typeof v === "number" && !isNaN(v)) return v;
    const cleaned = String(v || "").replace(/[^0-9.-]/g, "");
    const n = parseFloat(cleaned);
    return isNaN(n) ? 0 : n;
  };

  Evo.fmtGBP = function (val, whole) {
    if (val === null || val === undefined || isNaN(val)) return "---";
    return "£" + (whole ? Math.round(val).toLocaleString("en-GB") : val.toFixed(2));
  };

  Evo.escapeHtml = function (s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  Evo.parseBool = function (v, def) {
    if (def === undefined) def = true;
    if (v === undefined || v === null || v === "") return def;
    if (typeof v === "boolean") return v;
    if (typeof v === "number") return v !== 0;
    const s = String(v).trim().toLowerCase();
    if (["false", "0", "no", "n", "disabled", "off"].includes(s)) return false;
    if (["true", "1", "yes", "y", "enabled", "on"].includes(s)) return true;
    return def;
  };

  Evo.downloadCSV = function (filename, rows) {
    const csv = rows.map(function (r) {
      return r.map(function (v) {
        const s = String(v ?? "");
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(",");
    }).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };
})(window);
