(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const escapeHtml = Evo.escapeHtml;
  const fmtGBP = Evo.fmtGBP;

  const PRODUCTS = [
    { id: "evo75_22g", label: "Evo 75-22G" },
    { id: "evo75_20g", label: "Evo 75-20G" },
    { id: "evo95",     label: "Evo 95" }
  ];

  const MOTORS = [
    { id: "nrg",   label: "NRG" },
    { id: "somfy", label: "Somfy" }
  ];

  const state = {
    hiddenKeys: new Set(),
    compareMetric: "bom", // "bom" | "net" | "retail"
    finishOverride: "auto", // "auto" | "galv" | "plastisol"
    lastDims: null
  };

  function injectStyles() {
    if (document.getElementById("priceCompareStyles")) return;
    const style = document.createElement("style");
    style.id = "priceCompareStyles";
    style.textContent = `
      .pc-backdrop {
        position: fixed; inset: 0; background: rgba(15, 23, 42, 0.58);
        display: none; align-items: center; justify-content: center;
        z-index: 1200; padding: 18px;
      }
      .pc-backdrop.active { display: flex; }
      .pc-card {
        background: #ffffff; border-radius: 10px; width: 100%; max-width: 980px;
        max-height: 90vh; display: flex; flex-direction: column;
        box-shadow: 0 24px 48px rgba(15, 23, 42, 0.28); overflow: hidden;
        border: 1px solid #cbd5e1;
      }
      .pc-header {
        display: flex; align-items: center; justify-content: space-between;
        padding: 13px 18px; background: #0f172a; color: #f8fafc; gap: 12px;
      }
      .pc-header h3 { margin: 0; font-size: 15.5px; font-weight: 700; }
      .pc-header .pc-sub { font-size: 11.5px; color: #94a3b8; margin-top: 2px; }
      .pc-controls {
        display: flex; flex-wrap: wrap; align-items: center; gap: 12px;
        padding: 10px 18px; background: #f8fafc; border-bottom: 1px solid #e2e8f0;
        font-size: 12px;
      }
      .pc-controls label { font-weight: 600; color: #334155; }
      .pc-controls select {
        padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 5px;
        background: #ffffff; font-size: 12px;
      }
      .pc-body { padding: 14px 18px; overflow: auto; flex: 1; }
      .pc-table {
        width: 100%; border-collapse: collapse; font-size: 12.5px;
      }
      .pc-table th {
        background: #f1f5f9; color: #334155; font-weight: 700; text-align: left;
        padding: 8px 10px; border-bottom: 2px solid #cbd5e1; white-space: nowrap;
      }
      .pc-table th.num, .pc-table td.num { text-align: right; font-variant-numeric: tabular-nums; }
      .pc-table td {
        padding: 8px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: middle;
      }
      .pc-table tr:hover td { background: #f8fafc; }
      .pc-table tr.pc-best td { background: #f0fdf4; }
      .pc-table tr.pc-unavail td { color: #94a3b8; background: #fafafa; }
      .pc-cb-cell { width: 38px; text-align: center; }
      .pc-prod-pill {
        display: inline-block; padding: 2px 7px; border-radius: 4px;
        font-size: 11px; font-weight: 700; margin-right: 5px;
      }
      .pc-prod-evo75_22g { background: #dbeafe; color: #1e40af; }
      .pc-prod-evo75_20g { background: #ede9fe; color: #5b21b6; }
      .pc-prod-evo95     { background: #dcfce7; color: #166534; }
      .pc-motor-tag {
        display: inline-block; padding: 2px 6px; border-radius: 4px;
        font-size: 11px; font-weight: 600; background: #e2e8f0; color: #334155;
      }
      .pc-active-col { font-weight: 700; color: #0f172a; background: rgba(219, 234, 254, 0.28); }
      .pc-diff-badge {
        display: inline-block; padding: 2px 7px; border-radius: 999px;
        font-size: 11.5px; font-weight: 700; font-family: monospace;
      }
      .pc-diff-pos { background: #fef3c7; color: #92400e; }
      .pc-diff-base { background: #dcfce7; color: #166534; }
      .pc-vs-low { display: block; font-size: 10.5px; color: #64748b; margin-top: 2px; }
      .pc-hidden-bar {
        margin-top: 12px; padding: 9px 12px; background: #f8fafc;
        border: 1px dashed #cbd5e1; border-radius: 6px;
        display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
        font-size: 11.5px; color: #475569;
      }
      .pc-restore-chip {
        border: 1px solid #94a3b8; background: #ffffff; color: #0f172a;
        border-radius: 999px; padding: 3px 9px; font-size: 11px; font-weight: 600;
        cursor: pointer;
      }
      .pc-restore-chip:hover { background: #e2e8f0; }
      .pc-footer {
        display: flex; align-items: center; justify-content: space-between;
        padding: 11px 18px; background: #f8fafc; border-top: 1px solid #e2e8f0;
        gap: 10px;
      }
      .pc-footer-note { font-size: 11.5px; color: #64748b; }
      .pc-footer-btns { display: flex; gap: 8px; }
      @media print {
        .pc-backdrop { display: none !important; }
      }
    `;
    document.head.appendChild(style);
  }

  function ensureModalDom() {
    if (document.getElementById("priceCompareModal")) return;
    injectStyles();
    const div = document.createElement("div");
    div.id = "priceCompareModal";
    div.className = "pc-backdrop";
    div.setAttribute("role", "dialog");
    div.setAttribute("aria-modal", "true");
    div.innerHTML = `
      <div class="pc-card">
        <div class="pc-header">
          <div>
            <h3 id="pcModalTitle">Product &amp; Motor Price Comparison</h3>
            <div class="pc-sub" id="pcModalSubtitle"></div>
          </div>
          <button type="button" class="btn btn-dark" id="pcCloseBtn">&times; Close</button>
        </div>
        <div class="pc-controls">
          <div>
            <label for="pcMetricSelect">Compare &amp; Sort By:</label>
            <select id="pcMetricSelect">
              <option value="bom">BOM Cost</option>
              <option value="net">Net Cost (Margin)</option>
              <option value="retail">Retail Price (Cust. Disc)</option>
            </select>
          </div>
          <div>
            <label for="pcFinishSelect">Finish:</label>
            <select id="pcFinishSelect">
              <option value="auto">Match Toolbar</option>
              <option value="galv">GALV</option>
              <option value="plastisol">PLASTISOL</option>
            </select>
          </div>
          <span id="pcOptionsSummary" style="color:#475569;"></span>
        </div>
        <div class="pc-body" id="pcModalBody"></div>
        <div class="pc-footer">
          <span class="pc-footer-note">Untick any row to hide it from the comparison &amp; recalculate step increases.</span>
          <div class="pc-footer-btns">
            <button type="button" class="btn" id="pcShowAllBtn">Show All</button>
            <button type="button" class="btn btn-dark" id="pcPrintBtn">&#128424; Print Comparison</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(div);

    document.getElementById("pcCloseBtn").addEventListener("click", closeModal);
    div.addEventListener("click", e => {
      if (e.target.id === "priceCompareModal") closeModal();
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && div.classList.contains("active")) closeModal();
    });

    document.getElementById("pcMetricSelect").addEventListener("change", e => {
      state.compareMetric = e.target.value;
      renderComparison();
    });
    document.getElementById("pcFinishSelect").addEventListener("change", e => {
      state.finishOverride = e.target.value;
      renderComparison();
    });
    document.getElementById("pcShowAllBtn").addEventListener("click", () => {
      state.hiddenKeys.clear();
      renderComparison();
    });
    document.getElementById("pcPrintBtn").addEventListener("click", printComparison);

    const body = document.getElementById("pcModalBody");
    body.addEventListener("change", e => {
      const cb = e.target.closest("input.pc-row-cb");
      if (!cb) return;
      const key = cb.dataset.comboKey;
      if (cb.checked) state.hiddenKeys.delete(key);
      else state.hiddenKeys.add(key);
      renderComparison();
    });
    body.addEventListener("click", e => {
      const chip = e.target.closest("button.pc-restore-chip");
      if (!chip) return;
      state.hiddenKeys.delete(chip.dataset.comboKey);
      renderComparison();
    });
  }

  function closeModal() {
    const modal = document.getElementById("priceCompareModal");
    if (modal) modal.classList.remove("active");
  }

  function readToolbarOptions() {
    const isPlastisol = document.getElementById("finishPlastisol")?.checked;
    const powderChecked = !!document.getElementById("powderCoated")?.checked;
    const finish = state.finishOverride === "auto"
      ? (isPlastisol ? "plastisol" : "galv")
      : state.finishOverride;

    return {
      finish,
      powderCoated: !!(powderChecked && finish === "galv"),
      revealLeft: !!document.getElementById("revealLeft")?.checked,
      revealRight: !!document.getElementById("revealRight")?.checked,
      wirelessSafetyEdge: !!document.getElementById("wirelessSafetyEdge")?.checked,
      axleOnlyMode: document.getElementById("axleOnlyMode")?.value || "none",
      endplateMode: "auto",
      colorMode: "tier",
      includeWaste: true,
      roundPounds: false,
      marginPct: parseFloat(document.getElementById("marginPct")?.value) || 0,
      discountPct: parseFloat(document.getElementById("discountPct")?.value) || 0,
      mfgHourlyRate: (() => {
        const el = document.getElementById("mfgHourlyRate");
        return el ? (el.value === "" ? 0 : (parseFloat(el.value) || 0)) : 14;
      })()
    };
  }

  function resolveTargetDimensions() {
    const customToggle = document.getElementById("customSizeToggle");
    if (customToggle && customToggle.checked) {
      const cw = Math.round(parseFloat(document.getElementById("customW")?.value));
      const ch = Math.round(parseFloat(document.getElementById("customH")?.value));
      if (!isNaN(cw) && !isNaN(ch) && cw > 0 && ch > 0) {
        return { w: cw, h: ch, source: "Custom Size" };
      }
    }
    if (Evo.state.selectedCell && Evo.state.selectedCell.w && Evo.state.selectedCell.h) {
      return { w: Evo.state.selectedCell.w, h: Evo.state.selectedCell.h, source: "Selected Matrix Cell" };
    }
    return null;
  }

  function getMetricValue(res, metric) {
    if (metric === "net") return res.netCost;
    if (metric === "retail") return res.retailPrice;
    return res.bomCost;
  }

  function getMetricLabel(metric) {
    if (metric === "net") return "Net Cost";
    if (metric === "retail") return "Retail Price";
    return "BOM Cost";
  }

  function formatUnavailableReason(res) {
    if (!res) return "Unavailable";
    if (res.reason === "missing_chart") return `Missing ${res.finish.toUpperCase()} / ${res.motorType.toUpperCase()} chart`;
    if (res.reason === "missing_endplates") return "Missing End Plate Lookup";
    if (res.reason === "exceeds_endplate_height") return `Height out of EP range (${res.minClear}–${res.maxClear}mm)`;
    return `Out of chart capacity (${res.motorName || "---"})`;
  }

  function buildComparisonRows() {
    const dims = state.lastDims;
    const baseOpts = readToolbarOptions();
    const metric = state.compareMetric;

    const allCombos = [];
    for (const prod of PRODUCTS) {
      for (const mot of MOTORS) {
        const key = `${prod.id}|${mot.id}`;
        const opts = Object.assign({}, baseOpts, { product: prod.id, motorType: mot.id });
        const res = Evo.calculateBOM(dims.w, dims.h, opts);
        allCombos.push({
          key,
          productId: prod.id,
          productLabel: prod.label,
          motorId: mot.id,
          motorLabel: mot.label,
          res,
          metricVal: res.valid ? getMetricValue(res, metric) : Infinity
        });
      }
    }

    const validAll = allCombos.filter(c => c.res.valid).sort((a, b) => a.metricVal - b.metricVal);
    const invalidAll = allCombos.filter(c => !c.res.valid);

    const visibleValid = validAll.filter(c => !state.hiddenKeys.has(c.key));
    const hiddenValid = validAll.filter(c => state.hiddenKeys.has(c.key));

    const lowestVal = visibleValid.length ? visibleValid[0].metricVal : 0;
    visibleValid.forEach((item, idx) => {
      if (idx === 0) {
        item.stepDiffVal = 0;
        item.stepDiffPct = 0;
        item.vsLowestVal = 0;
        item.vsLowestPct = 0;
      } else {
        const prevVal = visibleValid[idx - 1].metricVal;
        item.stepDiffVal = item.metricVal - prevVal;
        item.stepDiffPct = prevVal > 0 ? ((item.metricVal - prevVal) / prevVal) * 100 : 0;
        item.vsLowestVal = item.metricVal - lowestVal;
        item.vsLowestPct = lowestVal > 0 ? ((item.metricVal - lowestVal) / lowestVal) * 100 : 0;
      }
    });

    return { dims, baseOpts, metric, visibleValid, hiddenValid, invalidAll };
  }

  function renderComparison() {
    const data = buildComparisonRows();
    const { dims, baseOpts, metric, visibleValid, hiddenValid, invalidAll } = data;
    const metricLabel = getMetricLabel(metric);

    document.getElementById("pcModalTitle").textContent =
      `Price Comparison — Clear Opening ${dims.w} × ${dims.h} mm (${dims.source})`;

    const flags = [
      baseOpts.finish.toUpperCase() + (baseOpts.powderCoated ? " (Powder Coated)" : ""),
      `Margin: ${baseOpts.marginPct}%`,
      `Disc: ${baseOpts.discountPct}%`
    ];
    if (baseOpts.revealLeft) flags.push("LH Reveal");
    if (baseOpts.revealRight) flags.push("RH Reveal");
    if (baseOpts.wirelessSafetyEdge) flags.push("WSE");
    if (baseOpts.axleOnlyMode !== "none") {
      flags.push((Evo.CONSTANTS.AXLE_MODE_LABELS && Evo.CONSTANTS.AXLE_MODE_LABELS[baseOpts.axleOnlyMode]) || baseOpts.axleOnlyMode);
    }

    document.getElementById("pcModalSubtitle").textContent = flags.join(" • ");
    document.getElementById("pcOptionsSummary").textContent =
      `Showing ${visibleValid.length} of ${visibleValid.length + hiddenValid.length} available options (ascending by ${metricLabel})`;

    const body = document.getElementById("pcModalBody");

    const rowsHtml = visibleValid.map((item, idx) => {
      const r = item.res;
      const isBest = idx === 0;
      const stepHtml = isBest
        ? `<span class="pc-diff-badge pc-diff-base">Lowest</span>`
        : `<span class="pc-diff-badge pc-diff-pos">+${fmtGBP(item.stepDiffVal, false)}</span>
           <span class="pc-vs-low">vs lowest: +${fmtGBP(item.vsLowestVal, false)}</span>`;
      const pctHtml = isBest
        ? `<span class="pc-diff-badge pc-diff-base">Base (0.0%)</span>`
        : `<span class="pc-diff-badge pc-diff-pos">+${item.stepDiffPct.toFixed(1)}%</span>
           <span class="pc-vs-low">vs lowest: +${item.vsLowestPct.toFixed(1)}%</span>`;

      return `
        <tr class="${isBest ? "pc-best" : ""}">
          <td class="pc-cb-cell">
            <input type="checkbox" class="pc-row-cb" data-combo-key="${escapeHtml(item.key)}" checked title="Untick to hide from comparison" />
          </td>
          <td>
            <span class="pc-prod-pill pc-prod-${escapeHtml(item.productId)}">${escapeHtml(item.productLabel)}</span>
            <span class="pc-motor-tag">${escapeHtml(item.motorLabel)}</span>
          </td>
          <td>
            <strong>${escapeHtml(r.motorName)}</strong>
            <div style="font-size:11px;color:#64748b;">
              ${r.endplateRes.size}mm EP &bull; ${r.slatQty} slats &bull; ${escapeHtml(r.sbName)}
            </div>
          </td>
          <td class="num ${metric === "bom" ? "pc-active-col" : ""}">${fmtGBP(r.bomCost, false)}</td>
          <td class="num ${metric === "net" ? "pc-active-col" : ""}">${fmtGBP(r.netCost, false)}</td>
          <td class="num ${metric === "retail" ? "pc-active-col" : ""}">${fmtGBP(r.retailPrice, false)}</td>
          <td class="num">${stepHtml}</td>
          <td class="num">${pctHtml}</td>
        </tr>
      `;
    }).join("");

    const unavailHtml = invalidAll.map(item => `
      <tr class="pc-unavail">
        <td class="pc-cb-cell">-</td>
        <td>
          <span class="pc-prod-pill pc-prod-${escapeHtml(item.productId)}">${escapeHtml(item.productLabel)}</span>
          <span class="pc-motor-tag">${escapeHtml(item.motorLabel)}</span>
        </td>
        <td colspan="6">${escapeHtml(formatUnavailableReason(item.res))}</td>
      </tr>
    `).join("");

    const hiddenHtml = hiddenValid.length
      ? `
        <div class="pc-hidden-bar">
          <strong>Hidden options (click to restore):</strong>
          ${hiddenValid.map(item => `
            <button type="button" class="pc-restore-chip" data-combo-key="${escapeHtml(item.key)}">
              + ${escapeHtml(item.productLabel)} (${escapeHtml(item.motorLabel)}) — ${fmtGBP(item.metricVal, false)}
            </button>
          `).join("")}
        </div>
      `
      : "";

    body.innerHTML = `
      <table class="pc-table">
        <thead>
          <tr>
            <th class="pc-cb-cell" title="Show/Hide option">&#10003;</th>
            <th>Product &amp; Motor</th>
            <th>Resolved Spec</th>
            <th class="num">BOM Cost</th>
            <th class="num">Net Cost</th>
            <th class="num">Retail Price</th>
            <th class="num">Increase (&pound;)</th>
            <th class="num">Increase (%)</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:18px;">All available combinations are hidden. Click <strong>Show All</strong> below to restore them.</td></tr>`}
          ${unavailHtml}
        </tbody>
      </table>
      ${hiddenHtml}
    `;
  }

  function printComparison() {
    const printSheet = document.getElementById("printSheet");
    if (!printSheet) {
      window.print();
      return;
    }

    const data = buildComparisonRows();
    const { dims, baseOpts, metric, visibleValid } = data;
    if (!visibleValid.length) {
      alert("Select at least one visible option before printing.");
      return;
    }

    const metricLabel = getMetricLabel(metric);
    const todayStr = new Date().toLocaleDateString("en-GB");
    const flags = [
      baseOpts.finish.toUpperCase() + (baseOpts.powderCoated ? " (Powder Coated)" : ""),
      `Margin: ${baseOpts.marginPct}%`,
      `Cust. Disc: ${baseOpts.discountPct}%`
    ];
    if (baseOpts.revealLeft) flags.push("LH Reveal");
    if (baseOpts.revealRight) flags.push("RH Reveal");
    if (baseOpts.wirelessSafetyEdge) flags.push("Wireless Safety Edge");
    if (baseOpts.axleOnlyMode !== "none") {
      flags.push((Evo.CONSTANTS.AXLE_MODE_LABELS && Evo.CONSTANTS.AXLE_MODE_LABELS[baseOpts.axleOnlyMode]) || baseOpts.axleOnlyMode);
    }

    const printRows = visibleValid.map((item, idx) => {
      const r = item.res;
      const stepMoney = idx === 0 ? "Lowest" : `+${fmtGBP(item.stepDiffVal, false)} (vs low: +${fmtGBP(item.vsLowestVal, false)})`;
      const stepPct = idx === 0 ? "Base (0.0%)" : `+${item.stepDiffPct.toFixed(1)}% (vs low: +${item.vsLowestPct.toFixed(1)}%)`;
      return `
        <tr>
          <td><strong>${escapeHtml(item.productLabel)}</strong> &mdash; ${escapeHtml(item.motorLabel)}</td>
          <td>${escapeHtml(r.motorName)} (${r.endplateRes.size}mm EP, ${r.slatQty} slats, ${escapeHtml(r.sbName)})</td>
          <td class="num">${fmtGBP(r.bomCost, false)}</td>
          <td class="num">${fmtGBP(r.netCost, false)}</td>
          <td class="num">${fmtGBP(r.retailPrice, false)}</td>
          <td class="num"><strong>${escapeHtml(stepMoney)}</strong></td>
          <td class="num"><strong>${escapeHtml(stepPct)}</strong></td>
        </tr>
      `;
    }).join("");

    printSheet.innerHTML = `
      <div class="print-header">
        <div>
          <h1>Securodoor Price Comparison — ${dims.w} &times; ${dims.h} mm</h1>
          <div class="print-sub">
            Sorted Ascending by <strong>${escapeHtml(metricLabel)}</strong> &bull; ${escapeHtml(flags.join(" • "))}
          </div>
        </div>
        <div class="print-meta-right">
          <div>Printed: ${escapeHtml(todayStr)}</div>
          <div>Source: ${escapeHtml(Evo.state.appData.sourceName || "")}</div>
        </div>
      </div>

      <div class="print-section-title">Product &amp; Motor Price Comparison (Ascending)</div>
      <table class="print-table">
        <thead>
          <tr>
            <th>Product &amp; Motor</th>
            <th>Specification</th>
            <th class="num">BOM Cost</th>
            <th class="num">Net Cost</th>
            <th class="num">Retail Price</th>
            <th class="num">Step Increase (&pound;)</th>
            <th class="num">Step Increase (%)</th>
          </tr>
        </thead>
        <tbody>
          ${printRows}
        </tbody>
      </table>
    `;

    const prevTitle = document.title;
    document.title = `Price-Comparison-${dims.w}x${dims.h}`;
    const cleanup = () => {
      document.title = prevTitle;
      printSheet.innerHTML = "";
    };
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
  }

  Evo.openPriceCompareModal = function () {
    if (!Evo.hasAnyChartData()) {
      alert("Please import your Excel workbook (.xlsx) first.");
      return;
    }
    const dims = resolveTargetDimensions();
    if (!dims) {
      alert("Please click a cell in the matrix or tick Custom Size and enter Width & Height first.");
      return;
    }

    ensureModalDom();
    state.lastDims = dims;

    // Default comparison metric to current toolbar Display view (BOM / Net / Retail)
    const activeView = Evo.state.activePriceView;
    if (activeView === "net" || activeView === "retail" || activeView === "bom") {
      state.compareMetric = activeView;
    } else {
      state.compareMetric = "bom";
    }
    document.getElementById("pcMetricSelect").value = state.compareMetric;
    document.getElementById("pcFinishSelect").value = state.finishOverride;

    renderComparison();
    document.getElementById("priceCompareModal").classList.add("active");
  };

  function bindTriggers() {
    const headerBtn = document.getElementById("comparePricesBtn");
    if (headerBtn) headerBtn.addEventListener("click", Evo.openPriceCompareModal);

    const drawerBtn = document.getElementById("drawerComparePricesBtn");
    if (drawerBtn) drawerBtn.addEventListener("click", Evo.openPriceCompareModal);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindTriggers);
  } else {
    bindTriggers();
  }
})(window);