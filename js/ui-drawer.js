(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const C = Evo.CONSTANTS;
  const fmtGBP = Evo.fmtGBP;
  const escapeHtml = Evo.escapeHtml;

  // =========================================================================
  // BOM, MANUFACTURING TIME & EXPERIMENTAL POWDER QUANTITY DRAWER
  // =========================================================================
  function computeDrawerTotals() {
    const selectedCell = Evo.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) return null;
    const res = selectedCell.result;
    const opts = Evo.getOptions();
    const drawerState = Evo.state.drawerState;

    let otherMatTotal = 0;
    let wasteTotal = 0;
    let pkgLine = null;

    res.lines.forEach(l => {
      if (l.isPackagingLine) {
        pkgLine = l;
        return;
      }
      if (!l.omitted && !drawerState.deselectedKeys.has(l.lineKey)) {
        otherMatTotal += l.matCost;
        wasteTotal += l.waste;
      }
    });

    drawerState.customLines.forEach(cl => {
      if (cl.enabled) {
        otherMatTotal += (Number(cl.qty) || 0) * (Number(cl.cost) || 0);
      }
    });

    let pkgCost = 0;
    const pkgActive = pkgLine && !pkgLine.omitted && !drawerState.deselectedKeys.has(pkgLine.lineKey);
    if (pkgActive) {
      pkgCost = otherMatTotal * ((pkgLine.packagingPct || 0) / 100);
    }

    const matTotal = otherMatTotal + pkgCost;
    const bomCost = matTotal + wasteTotal;
    const mFrac = Math.min(0.95, Math.max(0, (opts.marginPct || 0) / 100));
    const dFrac = Math.min(0.95, Math.max(0, (opts.discountPct || 0) / 100));
    const netCost = bomCost / (1 - mFrac);
    const retailPrice = netCost / (1 - dFrac);

    return { otherMatTotal, pkgCost, pkgLine, matTotal, wasteTotal, bomCost, netCost, retailPrice, opts };
  }

  Evo.computeDrawerTotals = computeDrawerTotals;

  function refreshDrawerTotalsUI() {
    const t = computeDrawerTotals();
    if (!t) return;
    const res = Evo.state.selectedCell.result;

    if (t.pkgLine) {
      const pkgRow = document.querySelector("#bomLinesTbody tr[data-packaging-row='1']");
      if (pkgRow) {
        const matCell = pkgRow.querySelector(".pkg-mat-cell");
        const totCell = pkgRow.querySelector(".pkg-tot-cell");
        const rulePill = pkgRow.querySelector(".pkg-rule-pill");
        if (matCell) matCell.textContent = t.pkgCost.toFixed(2);
        if (totCell) totCell.textContent = t.pkgCost.toFixed(2);
        if (rulePill && !t.pkgLine.omitted) {
          rulePill.textContent = `${t.pkgLine.packagingPct}% of £${t.otherMatTotal.toFixed(2)}`;
        }
      }
    }

    const bomValEl = document.getElementById("sumBomVal");
    if (bomValEl) {
      bomValEl.textContent = fmtGBP(t.bomCost, false);
      document.getElementById("sumBomSub").textContent = `Mat: ${fmtGBP(t.matTotal, false)} • Waste: ${fmtGBP(t.wasteTotal, false)}`;
      document.getElementById("sumNetVal").textContent = fmtGBP(t.netCost, false);
      document.getElementById("sumNetSub").textContent = `Profit: ${fmtGBP(t.netCost - t.bomCost, false)}`;
      document.getElementById("sumRetVal").textContent = fmtGBP(t.retailPrice, false);
      document.getElementById("sumRetSub").textContent = `Less ${t.opts.discountPct}% = ${fmtGBP(t.netCost, false)}`;

      const matMfgEl = document.getElementById("sumMatPlusMfgVal");
      const matMfgSubEl = document.getElementById("sumMatPlusMfgSub");
      if (matMfgEl && res) {
        matMfgEl.textContent = fmtGBP(t.bomCost + res.mfgCost, false);
        matMfgSubEl.textContent = `BOM: ${fmtGBP(t.bomCost, false)} + Mfg: ${fmtGBP(res.mfgCost, false)}`;
      }

      document.getElementById("drawerFooterNote").textContent =
        `BOM: ${fmtGBP(t.bomCost, false)} | Net: ${fmtGBP(t.netCost, false)} | Mfg: ${res.mfgTimeMin.toFixed(1)}m (${fmtGBP(res.mfgCost, false)})`;
    }
  }

  function refreshPowderCalcUI() {
    const selectedCell = Evo.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) return;
    const calc = selectedCell.result.powderSurfaceCalc;
    if (!calc) return;

    const cfg = Evo.state.powderCalc || { microns: 100, specificGravity: 1.5, transferEffPct: 85 };
    const microns = Math.max(1, Number(cfg.microns) || 100);
    const sg = Math.max(0.1, Number(cfg.specificGravity) || 1.5);
    const effPct = Math.min(100, Math.max(1, Number(cfg.transferEffPct) || 85));

    // Theoretical kg = Area (m²) * (Microns / 1000) * SG (g/cm³)
    const kgPerM2Theo = (microns / 1000) * sg;
    const kgPerM2Applied = kgPerM2Theo / (effPct / 100);

    const totalArea = calc.totalAreaM2 || 0;
    const totalTheoKg = totalArea * kgPerM2Theo;
    const totalAppliedKg = totalArea * kgPerM2Applied;

    const areaEl = document.getElementById("pcTotalAreaVal");
    if (areaEl) areaEl.textContent = `${totalArea.toFixed(2)} m²`;

    const theoEl = document.getElementById("pcTheoKgVal");
    if (theoEl) theoEl.textContent = `${totalTheoKg.toFixed(2)} kg`;
    const theoSubEl = document.getElementById("pcTheoKgSub");
    if (theoSubEl) theoSubEl.textContent = `${(kgPerM2Theo * 1000).toFixed(0)} g/m² @ ${microns} µm (SG ${sg.toFixed(2)})`;

    const appEl = document.getElementById("pcAppliedKgVal");
    if (appEl) appEl.textContent = `${totalAppliedKg.toFixed(2)} kg`;
    const appSubEl = document.getElementById("pcAppliedKgSub");
    if (appSubEl) appSubEl.textContent = `At ${effPct}% transfer efficiency (${(kgPerM2Applied * 1000).toFixed(0)} g/m²)`;

    const tbody = document.getElementById("pcBreakdownTbody");
    if (tbody) {
      tbody.innerHTML = calc.items.map(it => {
        const pctShare = totalArea > 0 ? (it.areaM2 / totalArea) * 100 : 0;
        const itTheo = it.areaM2 * kgPerM2Theo;
        const itApp = it.areaM2 * kgPerM2Applied;
        return `
          <tr>
            <td><strong>${escapeHtml(it.part)}</strong></td>
            <td style="font-size:10.5px;color:var(--text-muted);">${escapeHtml(it.detail)}</td>
            <td class="num">${it.areaM2.toFixed(3)}</td>
            <td class="num">${pctShare.toFixed(1)}%</td>
            <td class="num">${itTheo.toFixed(3)}</td>
            <td class="num"><strong>${itApp.toFixed(3)}</strong></td>
          </tr>
        `;
      }).join("");
    }

    const tfoot = document.getElementById("pcBreakdownTfoot");
    if (tfoot) {
      tfoot.innerHTML = `
        <tr style="background:#f8fafc;font-weight:700;border-top:2px solid #94a3b8;">
          <td colspan="2">Total Coated Surface Area &amp; Powder Required</td>
          <td class="num">${totalArea.toFixed(3)} m²</td>
          <td class="num">100.0%</td>
          <td class="num">${totalTheoKg.toFixed(3)} kg</td>
          <td class="num">${totalAppliedKg.toFixed(3)} kg</td>
        </tr>
      `;
    }
  }

  function switchDrawerPane(paneId) {
    Evo.state.activeDrawerPane = paneId;
    const body = document.getElementById("drawerBody");
    if (!body) return;
    body.querySelectorAll(".drawer-tab-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.drawerPane === paneId);
    });
    body.querySelectorAll(".drawer-pane").forEach(p => {
      p.classList.toggle("active", p.id === paneId);
    });
  }

  function renderCustomBomRowHtml(cl) {
    const lineTotal = (Number(cl.qty) || 0) * (Number(cl.cost) || 0);
    return `
      <tr class="custom-bom-row ${cl.enabled ? "" : "deselected-row"}" data-custom-id="${cl.id}">
        <td class="cb-cell"><input type="checkbox" class="custom-line-cb" data-custom-id="${cl.id}" ${cl.enabled ? "checked" : ""} /></td>
        <td><input type="text" class="bom-edit-input bom-code-in" data-custom-id="${cl.id}" data-field="code" placeholder="Code" value="${escapeHtml(cl.code)}" /></td>
        <td><input type="text" class="bom-edit-input bom-desc-in" data-custom-id="${cl.id}" data-field="desc" placeholder="Description" value="${escapeHtml(cl.desc)}" /></td>
        <td class="num"><input type="number" class="bom-edit-input bom-num-in" data-custom-id="${cl.id}" data-field="qty" min="0" step="1" value="${cl.qty}" /></td>
        <td class="num">-</td>
        <td class="num"><input type="number" class="bom-edit-input bom-num-in" data-custom-id="${cl.id}" data-field="cost" min="0" step="0.01" title="Unit Cost (£)" value="${cl.cost}" /></td>
        <td class="num">-</td>
        <td class="num"><strong class="custom-line-total">${lineTotal.toFixed(2)}</strong></td>
        <td><span class="pill pill-l">Custom</span></td>
        <td class="action-cell"><button type="button" class="btn-icon-del" data-remove-custom="${cl.id}" title="Remove line">&times;</button></td>
      </tr>
    `;
  }

  function openDrawer(res) {
    const prodId = Evo.normalizeProductId(res.product);
    const cellKey = `${prodId}:${res.w}x${res.h}`;
    if (Evo.state.drawerState.cellKey !== cellKey) {
      Evo.state.drawerState = { cellKey, deselectedKeys: new Set(), customLines: [] };
    }

    Evo.state.selectedCell = { w: res.w, h: res.h, result: res };
    const opts = Evo.getOptions();
    const drawer = document.getElementById("bomDrawer");
    const wasHidden = drawer.classList.contains("hidden");
    drawer.classList.remove("hidden");
    if (wasHidden && Evo.state.fitPageActive) setTimeout(Evo.applyTableScale, 20);

    const isEvo75 = Evo.isEvo75Product(prodId);
    const productLabel = res.productLabel || Evo.getProductLabel(prodId);
    const hangDownMm = res.hangDownMm !== undefined ? res.hangDownMm : (isEvo75 ? 50 : 100);
    const guideBellingMm = res.guideBellingMm !== undefined ? res.guideBellingMm : (isEvo75 ? 50 : 30);
    const slatPitchMm = res.slatPitchMm || (isEvo75 ? 75 : 95);
    const overhangMm = res.productSpec ? res.productSpec.curtainOverhangMm : (isEvo75 ? 80 : 109);

    const ep = res.endplateRes;
    const epSummary = res.isCurtainOnly
      ? `Curtain Only (${res.slatQty} slats)`
      : (res.includeEndplates
        ? `L:${ep.left.offsetMm}mm(${ep.left.style}) / R:${ep.right.offsetMm}mm(${ep.right.style})`
        : "Endplates Excluded");

    const axleLenLabel = Number.isInteger(res.axleLenMm) ? res.axleLenMm : res.axleLenMm.toFixed(1);
    const motorLabel = res.motorType === "somfy" ? "Somfy" : "NRG";
    const pcColTxt = res.powderColour === "other" ? "Other Colours" : "9016/9005/7016";
    const finishLabel = res.finish.toUpperCase() + (res.powderCoated ? ` / PC (${pcColTxt})` : "");
    const guideLenMm = (res.effectiveH || (res.h + hangDownMm)) + guideBellingMm;

    document.getElementById("drawerTitle").textContent = `${productLabel} — C/O: ${res.w} × ${res.h} mm (${finishLabel} • ${motorLabel})`;
    document.getElementById("drawerSubtitle").textContent =
      `O/All EP: ${res.overallEndplatesMm} × ${res.overallHeightMm} mm (incl. ${hangDownMm}mm hang) • Guide: ${guideLenMm} mm • Lath: ${res.curtainWidthMm} mm • ${epSummary}` +
      (res.torqueVal ? ` • Torque: ${res.torqueVal} Nm` : "");

    const modeBanner = res.isPartialBuild
      ? `<div class="mode-banner"><span>Mode: ${C.AXLE_MODE_LABELS[res.axleMode]}</span><span>${res.isCurtainOnly ? "Showing curtain-only components" : "Showing axle-only components"}</span></div>`
      : "";

    const endlockSummaryText = isEvo75
      ? (res.isEvo75Wind ? `${res.endlockQty} Cast Prs + ${res.windEndlockQty} Wind` : `${res.endlockQty} Pairs`)
      : `${res.endlockQty} + ${res.spareEndlockQty} Spare`;
    const rivetSubText = isEvo75
      ? `Rivets: ${res.rivetQty} + ${res.spareRivetQty} spare (4.8×16×16)`
      : `Rivets: ${res.rivetQty + res.spareRivetQty} (4.8×10 Steel)`;

    let techCardsHtml = "";
    if (res.isCurtainOnly) {
      const bottomRailCode = isEvo75 ? "CS301S0" : "CS953S0";
      const bottomSealLabel = opts.wirelessSafetyEdge ? " + WSE" : (isEvo75 ? "" : " + CS100RR");
      techCardsHtml = `
        <div class="stat-card">
          <div class="k">Curtain Lath (${res.curtainWidthMm} mm)</div>
          <div class="v">${res.slatQty} Slats (${slatPitchMm}mm)</div>
          <div class="sub">Cut width: W + ${overhangMm} mm &bull; H+${hangDownMm}: ${res.effectiveH || (res.h + hangDownMm)} mm</div>
        </div>
        <div class="stat-card">
          <div class="k">Endlocks &amp; Rivets</div>
          <div class="v">${endlockSummaryText}</div>
          <div class="sub">${rivetSubText}</div>
        </div>
        <div class="stat-card">
          <div class="k">Bottom Bar &amp; Packaging</div>
          <div class="v">${bottomRailCode}${bottomSealLabel}</div>
          <div class="sub">Width: ${res.curtainWidthMm} mm &bull; Incl. Steel Packaging %</div>
        </div>
      `;
    } else {
      const epCardSub = res.includeEndplates
        ? `LH: ${ep.left.code}${ep.left.uChannel ? "+" + ep.left.uChannel.code : ""} | RH: ${ep.right.code}${ep.right.uChannel ? "+" + ep.right.uChannel.code : ""}`
        : "Endplates & flat EP fixings excluded";

      const plateSummary = `Plates: ${res.smallPlateQty}×Small, ${res.largePlateQty}×Large`;
      const sbCardTitle = res.isAxleOnly ? "Safety Brake &amp; Plates" : "Safety Brake &amp; Slats";
      const sbCardVal = res.includeSafetyBrake
        ? (res.isAxleOnly ? res.sbName : `${res.sbName} (${res.slatQty} slats)`)
        : "SB Excluded";
      const totalRivets = res.rivetQty + res.spareRivetQty;
      const sbCardSub = res.includeSafetyBrake
        ? `Shaft: ${res.sbRes ? res.sbRes.shaftCode : "-"}${res.isAxleOnly ? ` • ${plateSummary}` : ` • ${plateSummary} • Rivets: ${totalRivets}`}`
        : `Safety brake & shaft excluded • ${plateSummary}`;

      techCardsHtml = `
        <div class="stat-card">
          <div class="k">Motor &amp; Endplates (${ep.size}mm)</div>
          <div class="v">${escapeHtml(res.motorName)}</div>
          <div class="sub">${escapeHtml(epCardSub)}</div>
        </div>
        <div class="stat-card">
          <div class="k">Axle (${axleLenLabel}mm)</div>
          <div class="v">${escapeHtml(res.axleSize)} (${escapeHtml(res.axleObj ? res.axleObj.code : "-")})</div>
          <div class="sub">Conn: ${res.connectorQty} &bull; Collars: ${!isEvo75 && res.has4InchBarrel ? res.connectorQty * 2 : (isEvo75 ? "N/A (Evo 75)" : "0 (>102mm)")}</div>
        </div>
        <div class="stat-card">
          <div class="k">${sbCardTitle}</div>
          <div class="v">${escapeHtml(sbCardVal)}</div>
          <div class="sub">${escapeHtml(sbCardSub)}</div>
        </div>
      `;
    }

    let activePane = Evo.state.activeDrawerPane;
    if (!activePane) {
      activePane = Evo.state.activePriceView === "mfg" ? "drawerMfgPane" : "drawerBomPane";
    }

    const mfgRowsHtml = (res.mfgBreakdown || []).map(s => `
      <tr>
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td><span class="formula-box">${escapeHtml(s.formula)}</span></td>
        <td class="num">${s.time.toFixed(2)} min</td>
        <td class="num"><strong>${fmtGBP(s.cost, false)}</strong></td>
      </tr>
    `).join("");

    const pcCfg = Evo.state.powderCalc || { microns: 100, specificGravity: 1.5, transferEffPct: 85 };

    const body = document.getElementById("drawerBody");
    body.innerHTML = `
      ${modeBanner}
      <div class="drawer-tabs">
        <button type="button" class="drawer-tab-btn ${activePane === "drawerBomPane" ? "active" : ""}" data-drawer-pane="drawerBomPane">Materials BOM</button>
        <button type="button" class="drawer-tab-btn ${activePane === "drawerMfgPane" ? "active" : ""}" data-drawer-pane="drawerMfgPane">Mfg Time &amp; Cost</button>
        <button type="button" class="drawer-tab-btn exp-tab ${activePane === "drawerPowderPane" ? "active" : ""}" data-drawer-pane="drawerPowderPane">Powder Qty (kg) <span class="exp-badge">Exp</span></button>
      </div>

      <div id="drawerBomPane" class="drawer-pane ${activePane === "drawerBomPane" ? "active" : ""}">
        <div class="summary-grid">
          <div class="stat-card highlight">
            <div class="k">BOM Cost</div>
            <div class="v" id="sumBomVal">${fmtGBP(res.bomCost, false)}</div>
            <div class="sub" id="sumBomSub">Mat: ${fmtGBP(res.materialTotal, false)} &bull; Waste: ${fmtGBP(res.wasteTotal, false)}</div>
          </div>
          <div class="stat-card highlight-green">
            <div class="k">Net Cost (${opts.marginPct}% Margin)</div>
            <div class="v" id="sumNetVal">${fmtGBP(res.netCost, false)}</div>
            <div class="sub" id="sumNetSub">Profit: ${fmtGBP(res.netCost - res.bomCost, false)}</div>
          </div>
          <div class="stat-card highlight-amber">
            <div class="k">Retail Price (${opts.discountPct}% Disc.)</div>
            <div class="v" id="sumRetVal">${fmtGBP(res.retailPrice, false)}</div>
            <div class="sub" id="sumRetSub">Less ${opts.discountPct}% = ${fmtGBP(res.netCost, false)}</div>
          </div>
          ${techCardsHtml}
        </div>

        <table class="bom-table" id="bomLinesTable">
          <thead>
            <tr>
              <th class="cb-cell" title="Include/Exclude line from BOM total">&#10003;</th>
              <th>Code</th>
              <th>Description</th>
              <th class="num">Qty</th>
              <th class="num">Len</th>
              <th class="num">Mat (&pound;)</th>
              <th class="num">Waste (&pound;)</th>
              <th class="num">Total (&pound;)</th>
              <th>Rule</th>
              <th>Waste Rule</th>
            </tr>
          </thead>
          <tbody id="bomLinesTbody">
            ${res.lines.map(l => {
              const isDeselected = Evo.state.drawerState.deselectedKeys.has(l.lineKey);
              const cls = l.omitted
                ? "omitted-row"
                : ((isDeselected ? "deselected-row " : "") + (l.rowTypeClass || ""));
              const wPillClass = l.waste > 0 ? "pill-waste" : "pill-f";
              const checkedAttr = (!l.omitted && !isDeselected) ? "checked" : "";
              const disabledAttr = l.omitted ? "disabled" : "";
              const rawCode = String(l.code || "").trim();
              const hasCode = rawCode && rawCode !== "-" && rawCode !== "---";
              const lookupCode = rawCode.includes("+") ? rawCode.split("+")[0].trim() : rawCode;
              const hasImg = hasCode && Evo.hasPartImage && Evo.hasPartImage(lookupCode);
              const codeCellHtml = hasCode
                ? `<button type="button" class="stock-code-btn ${hasImg ? "has-img" : ""}" data-part-code="${escapeHtml(lookupCode)}" title="Click to view part image &amp; stock details">${hasImg ? '<span class="cam-ico">&#128247;</span>' : ""}${escapeHtml(rawCode)}</button>`
                : `<code>-</code>`;
              const pkgAttr = l.isPackagingLine ? 'data-packaging-row="1"' : "";
              const matCls = l.isPackagingLine ? "num pkg-mat-cell" : "num";
              const totCls = l.isPackagingLine ? "num pkg-tot-cell" : "num";
              const ruleCls = l.isPackagingLine ? `pill ${l.ruleClass} pkg-rule-pill` : `pill ${l.ruleClass}`;
              return `
                <tr class="${cls}" ${pkgAttr}>
                  <td class="cb-cell"><input type="checkbox" class="bom-line-cb" data-line-key="${escapeHtml(l.lineKey)}" ${checkedAttr} ${disabledAttr} /></td>
                  <td>${codeCellHtml}</td>
                  <td>${escapeHtml(l.desc)}</td>
                  <td class="num">${l.qty}</td>
                  <td class="num">${l.lenMm ? Math.round(l.lenMm) : "-"}</td>
                  <td class="${matCls}">${l.matCost.toFixed(2)}</td>
                  <td class="num">${l.waste ? l.waste.toFixed(2) : "-"}</td>
                  <td class="${totCls}"><strong>${l.lineTotal.toFixed(2)}</strong></td>
                  <td><span class="${ruleCls}">${escapeHtml(l.ruleTag)}</span></td>
                  <td><span class="pill ${wPillClass}">${escapeHtml(l.wasteRule)}</span></td>
                </tr>
              `;
            }).join("")}
            ${Evo.state.drawerState.customLines.map(cl => renderCustomBomRowHtml(cl)).join("")}
          </tbody>
        </table>

        <div class="bom-add-bar">
          <button type="button" class="btn btn-primary" id="addCustomBomLineBtn">
            <span style="font-size:15px;font-weight:700;line-height:1;">+</span> Add Custom Line
          </button>
          <span style="font-size:11px;color:var(--text-muted);">Untick any row to exclude from total, or click a Stock Code to view/assign its image.</span>
        </div>
      </div>

      <div id="drawerMfgPane" class="drawer-pane ${activePane === "drawerMfgPane" ? "active" : ""}">
        <div class="summary-grid">
          <div class="stat-card highlight-purple">
            <div class="k">Total Mfg Time</div>
            <div class="v">${res.mfgTimeMin.toFixed(2)} min</div>
            <div class="sub">${res.mfgHours.toFixed(2)} hours &bull; ${res.slatQty} slats (${res.isPowderCoatedCurtain ? "Powder Coated Curtain" : res.finish.toUpperCase()})</div>
          </div>
          <div class="stat-card highlight-amber">
            <div class="k">Manufacturing Cost</div>
            <div class="v">${fmtGBP(res.mfgCost, false)}</div>
            <div class="sub">Rate: ${fmtGBP(res.mfgRatePerHr, false)} / hr</div>
          </div>
          <div class="stat-card highlight-green">
            <div class="k">Materials + Mfg Cost</div>
            <div class="v" id="sumMatPlusMfgVal">${fmtGBP(res.bomCost + res.mfgCost, false)}</div>
            <div class="sub" id="sumMatPlusMfgSub">BOM: ${fmtGBP(res.bomCost, false)} + Mfg: ${fmtGBP(res.mfgCost, false)}</div>
          </div>
        </div>

        <table class="bom-table">
          <thead>
            <tr>
              <th>Process</th>
              <th>Formula (${slatPitchMm}mm Industrial)</th>
              <th class="num">Time (min)</th>
              <th class="num">Cost (&pound;)</th>
            </tr>
          </thead>
          <tbody>
            ${mfgRowsHtml}
          </tbody>
          <tfoot>
            <tr style="background:#f8fafc;font-weight:700;border-top:2px solid #94a3b8;">
              <td colspan="2">Total Manufacturing Time &amp; Cost</td>
              <td class="num">${res.mfgTimeMin.toFixed(2)} min</td>
              <td class="num">${fmtGBP(res.mfgCost, false)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div id="drawerPowderPane" class="drawer-pane ${activePane === "drawerPowderPane" ? "active" : ""}">
        <div class="powder-calc-controls">
          <div class="pc-ctrl">
            <label for="pcMicronsInput">Film Thickness (&mu;m):</label>
            <input type="number" id="pcMicronsInput" value="${pcCfg.microns}" min="10" max="500" step="5" />
          </div>
          <div class="pc-ctrl">
            <label for="pcSgInput">Specific Gravity (g/cm&sup3;):</label>
            <input type="number" id="pcSgInput" value="${pcCfg.specificGravity}" min="0.5" max="3.0" step="0.05" />
          </div>
          <div class="pc-ctrl">
            <label for="pcEffInput">Transfer Efficiency (%):</label>
            <input type="number" id="pcEffInput" value="${pcCfg.transferEffPct}" min="10" max="100" step="1" />
          </div>
        </div>

        <div class="powder-calc-note">
          <strong>Experimental Powder Quantity Calculator:</strong> Sums both-sides surface area of Curtain, Guide Channels, Support Angles, Bottom Rail, End Plates${res.hoodRes ? ", Hood &amp; Fascia" : ""}.
          <br><code>Theoretical kg = Area (m&sup2;) &times; (&mu;m / 1000) &times; SG</code> &bull; <code>Est. Required kg = Theoretical kg / (Efficiency % / 100)</code>
        </div>

        <div class="summary-grid">
          <div class="stat-card highlight-purple">
            <div class="k">Total Coated Area</div>
            <div class="v" id="pcTotalAreaVal">0.00 m&sup2;</div>
            <div class="sub">Both sides / all exposed faces</div>
          </div>
          <div class="stat-card highlight">
            <div class="k">Theoretical Powder (100%)</div>
            <div class="v" id="pcTheoKgVal">0.00 kg</div>
            <div class="sub" id="pcTheoKgSub"></div>
          </div>
          <div class="stat-card highlight-amber">
            <div class="k">Est. Powder Required</div>
            <div class="v" id="pcAppliedKgVal">0.00 kg</div>
            <div class="sub" id="pcAppliedKgSub"></div>
          </div>
        </div>

        <table class="bom-table">
          <thead>
            <tr>
              <th>Component</th>
              <th>Surface Geometry (Both Sides)</th>
              <th class="num">Area (m&sup2;)</th>
              <th class="num">Share</th>
              <th class="num">Theo (kg)</th>
              <th class="num">Est. (kg)</th>
            </tr>
          </thead>
          <tbody id="pcBreakdownTbody"></tbody>
          <tfoot id="pcBreakdownTfoot"></tfoot>
        </table>
      </div>
    `;

    refreshDrawerTotalsUI();
    refreshPowderCalcUI();
  }

  Evo.openDrawer = openDrawer;

  const drawerBodyEl = document.getElementById("drawerBody");

  drawerBodyEl.addEventListener("change", e => {
    const stdCb = e.target.closest("input.bom-line-cb");
    if (stdCb) {
      const key = stdCb.dataset.lineKey;
      const tr = stdCb.closest("tr");
      if (stdCb.checked) {
        Evo.state.drawerState.deselectedKeys.delete(key);
        if (tr) tr.classList.remove("deselected-row");
      } else {
        Evo.state.drawerState.deselectedKeys.add(key);
        if (tr) tr.classList.add("deselected-row");
      }
      refreshDrawerTotalsUI();
      return;
    }

    const custCb = e.target.closest("input.custom-line-cb");
    if (custCb) {
      const id = parseInt(custCb.dataset.customId, 10);
      const cl = Evo.state.drawerState.customLines.find(c => c.id === id);
      const tr = custCb.closest("tr");
      if (cl) {
        cl.enabled = custCb.checked;
        if (tr) tr.classList.toggle("deselected-row", !cl.enabled);
        refreshDrawerTotalsUI();
      }
    }
  });

  drawerBodyEl.addEventListener("input", e => {
    if (e.target.id === "pcMicronsInput" || e.target.id === "pcSgInput" || e.target.id === "pcEffInput") {
      const cfg = Evo.state.powderCalc || (Evo.state.powderCalc = { microns: 100, specificGravity: 1.5, transferEffPct: 85 });
      if (e.target.id === "pcMicronsInput") cfg.microns = Math.max(1, parseFloat(e.target.value) || 100);
      if (e.target.id === "pcSgInput") cfg.specificGravity = Math.max(0.1, parseFloat(e.target.value) || 1.5);
      if (e.target.id === "pcEffInput") cfg.transferEffPct = Math.min(100, Math.max(1, parseFloat(e.target.value) || 85));
      refreshPowderCalcUI();
      return;
    }

    const inp = e.target.closest("input.bom-edit-input");
    if (!inp) return;
    const id = parseInt(inp.dataset.customId, 10);
    const field = inp.dataset.field;
    const cl = Evo.state.drawerState.customLines.find(c => c.id === id);
    if (!cl) return;

    if (field === "code") cl.code = inp.value;
    else if (field === "desc") cl.desc = inp.value;
    else if (field === "qty") cl.qty = Math.max(0, parseFloat(inp.value) || 0);
    else if (field === "cost") cl.cost = Math.max(0, parseFloat(inp.value) || 0);

    const tr = inp.closest("tr");
    if (tr) {
      const totEl = tr.querySelector(".custom-line-total");
      if (totEl) totEl.textContent = ((Number(cl.qty) || 0) * (Number(cl.cost) || 0)).toFixed(2);
    }
    refreshDrawerTotalsUI();
  });

  drawerBodyEl.addEventListener("click", e => {
    const partBtn = e.target.closest("button[data-part-code]");
    if (partBtn && typeof Evo.openPartImageModal === "function") {
      Evo.openPartImageModal(partBtn.dataset.partCode);
      return;
    }

    const dTab = e.target.closest(".drawer-tab-btn");
    if (dTab) {
      switchDrawerPane(dTab.dataset.drawerPane);
      return;
    }

    if (e.target.closest("#addCustomBomLineBtn")) {
      const cl = { id: Evo.state.nextCustomId++, enabled: true, code: "", desc: "", qty: 1, cost: 0 };
      Evo.state.drawerState.customLines.push(cl);
      const tbody = document.getElementById("bomLinesTbody");
      if (tbody) {
        const pkgRow = tbody.querySelector("tr[data-packaging-row='1']");
        if (pkgRow) {
          pkgRow.insertAdjacentHTML("beforebegin", renderCustomBomRowHtml(cl));
        } else {
          tbody.insertAdjacentHTML("beforeend", renderCustomBomRowHtml(cl));
        }
        const newRow = tbody.querySelector(`tr[data-custom-id="${cl.id}"]`);
        if (newRow) {
          const firstIn = newRow.querySelector('input[data-field="code"]');
          if (firstIn) firstIn.focus();
        }
      }
      refreshDrawerTotalsUI();
      return;
    }

    const delBtn = e.target.closest("button[data-remove-custom]");
    if (delBtn) {
      const id = parseInt(delBtn.dataset.removeCustom, 10);
      Evo.state.drawerState.customLines = Evo.state.drawerState.customLines.filter(c => c.id !== id);
      const tr = delBtn.closest("tr");
      if (tr) tr.remove();
      refreshDrawerTotalsUI();
    }
  });

  const openPowderQtyBtn = document.getElementById("openPowderQtyBtn");
  if (openPowderQtyBtn) {
    openPowderQtyBtn.addEventListener("click", () => {
      if (!Evo.state.selectedCell || !Evo.state.selectedCell.result || !Evo.state.selectedCell.result.valid) {
        alert("Select a cell or calculate a custom size BOM first.");
        return;
      }
      switchDrawerPane("drawerPowderPane");
      if (drawerBodyEl) drawerBodyEl.scrollTop = 0;
    });
  }

  document.getElementById("closeDrawerBtn").addEventListener("click", () => {
    document.getElementById("bomDrawer").classList.add("hidden");
    Evo.state.selectedCell = null;
    Evo.state.drawerState = { cellKey: null, deselectedKeys: new Set(), customLines: [] };
    document.querySelectorAll("table.matrix td.selected").forEach(el => el.classList.remove("selected"));
    if (Evo.state.fitPageActive) setTimeout(Evo.applyTableScale, 20);
  });

  // =========================================================================
  // SINGLE BOM CSV EXPORT & PDF PRINT
  // =========================================================================
  document.getElementById("exportSingleBomBtn").addEventListener("click", () => {
    const selectedCell = Evo.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) return;
    const res = selectedCell.result;
    const t = computeDrawerTotals();
    const opts = t.opts;
    const drawerState = Evo.state.drawerState;
    const prodId = Evo.normalizeProductId(res.product);
    const isEvo75 = Evo.isEvo75Product(prodId);
    const productLabel = res.productLabel || Evo.getProductLabel(prodId);
    const motorLabel = res.motorType === "somfy" ? "Somfy" : "NRG";
    const pcColTxt = res.powderColour === "other" ? "Other Colours" : "9016/9005/7016 Satin";
    const finishLabel = res.finish.toUpperCase() + (res.powderCoated ? ` (Powder Coated - ${pcColTxt})` : "");

    const activeStdRows = res.lines
      .filter(l => !l.omitted && !drawerState.deselectedKeys.has(l.lineKey))
      .map(l => {
        const mc = l.isPackagingLine ? t.pkgCost : l.matCost;
        const lt = l.isPackagingLine ? t.pkgCost : l.lineTotal;
        const rt = l.isPackagingLine ? `${l.packagingPct}% of £${t.otherMatTotal.toFixed(2)}` : l.ruleTag;
        return [l.code, l.desc, l.qty, l.lenMm || "", mc.toFixed(2), l.waste.toFixed(2), lt.toFixed(2), rt, l.wasteRule];
      });

    const activeCustomRows = drawerState.customLines
      .filter(cl => cl.enabled)
      .map(cl => {
        const lineTot = (Number(cl.qty) || 0) * (Number(cl.cost) || 0);
        return [cl.code, cl.desc, cl.qty, "", lineTot.toFixed(2), "0.00", lineTot.toFixed(2), "Custom", "No waste"];
      });

    const mfgCsvRows = (res.mfgBreakdown || []).map(s => [
      s.name, s.formula, s.time.toFixed(2) + " min", s.cost.toFixed(2)
    ]);

    const axleLenLabel = Number.isInteger(res.axleLenMm) ? res.axleLenMm : res.axleLenMm.toFixed(1);
    const endlockSummaryCsv = isEvo75
      ? (res.isEvo75Wind ? `${res.endlockQty} cast pairs + ${res.windEndlockQty} wind` : `${res.endlockQty} pairs`)
      : `${res.endlockQty} + ${res.spareEndlockQty} spare`;
    const totalRivetsCsv = res.rivetQty + res.spareRivetQty;
    const metaRow = res.isCurtainOnly
      ? ["Product", productLabel, "Finish", finishLabel, "Motor Type", motorLabel, "Mode", C.AXLE_MODE_LABELS[res.axleMode], "Clear Opening", `${res.w}mm x ${res.h}mm`, "Curtain Width", `${res.curtainWidthMm}mm`, "Slats", res.slatQty, "Endlocks", endlockSummaryCsv, "Rivets", totalRivetsCsv]
      : ["Product", productLabel, "Finish", finishLabel, "Motor Type", motorLabel, "Mode", C.AXLE_MODE_LABELS[res.axleMode], "Clear Opening", `${res.w}mm x ${res.h}mm`, "O/All Endplates", `${res.overallEndplatesMm}mm x ${res.overallHeightMm}mm`, "Motor", res.motorName, "Axle", `${res.axleSize} (${axleLenLabel}mm)`, "Safety Brake", res.includeSafetyBrake ? res.sbName : "Excluded"];

    const rows = [
      metaRow,
      ["BOM Cost", t.bomCost.toFixed(2), `Net Cost (${opts.marginPct}% Margin)`, t.netCost.toFixed(2), `Retail Price (${opts.discountPct}% Disc)`, t.retailPrice.toFixed(2), "Mfg Time (min)", res.mfgTimeMin.toFixed(2), "Mfg Cost (£)", res.mfgCost.toFixed(2)],
      [],
      ["Stock Code", "Description", "Qty", "Length (mm)", "Material (£)", "Waste (£)", "Total (£)", "Rule", "Waste Rule"],
      ...activeStdRows,
      ...activeCustomRows,
      [],
      ["", "", "", "TOTALS", t.matTotal.toFixed(2), t.wasteTotal.toFixed(2), t.bomCost.toFixed(2), "", ""],
      [],
      ["MANUFACTURING TIME BREAKDOWN", `Rate: £${res.mfgRatePerHr.toFixed(2)}/hr`],
      ["Process", "Formula", "Time (min)", "Cost (£)"],
      ...mfgCsvRows,
      ["TOTAL MFG", "", res.mfgTimeMin.toFixed(2) + " min", res.mfgCost.toFixed(2)]
    ];
    Evo.downloadCSV(`BOM-${prodId}-${res.finish}-${res.motorType}-${res.w}x${res.h}${res.isPartialBuild ? "-" + res.axleMode : ""}.csv`, rows);
  });

  function printSelectedBomPdf() {
    const selectedCell = Evo.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) {
      alert("Select a cell or calculate a custom size BOM first.");
      return;
    }

    const res = selectedCell.result;
    const t = computeDrawerTotals();
    const opts = t.opts;
    const drawerState = Evo.state.drawerState;
    const printSheet = document.getElementById("printSheet");
    const planModalBody = document.getElementById("planModalBody");
    if (!printSheet) return;

    if (planModalBody) {
      document.getElementById("planModal").classList.remove("active");
      planModalBody.innerHTML = "";
    }

    const prodId = Evo.normalizeProductId(res.product);
    const isEvo75 = Evo.isEvo75Product(prodId);
    const productLabel = res.productLabel || Evo.getProductLabel(prodId);
    const hangDownMm = res.hangDownMm !== undefined ? res.hangDownMm : (isEvo75 ? 50 : 100);
    const guideBellingMm = res.guideBellingMm !== undefined ? res.guideBellingMm : (isEvo75 ? 50 : 30);
    const slatPitchMm = res.slatPitchMm || (isEvo75 ? 75 : 95);

    const motorLabel = res.motorType === "somfy" ? "Somfy" : "NRG";
    const pcColTxt = res.powderColour === "other" ? "Other Colours" : "9016/9005/7016";
    const finishLabel = res.finish.toUpperCase() + (res.powderCoated ? ` (Powder Coated — ${pcColTxt})` : "");
    const axleLenLabel = Number.isInteger(res.axleLenMm) ? res.axleLenMm : res.axleLenMm.toFixed(1);
    const guideCutMm = (res.effectiveH || (res.h + hangDownMm)) + guideBellingMm;
    const todayStr = new Date().toLocaleDateString("en-GB");

    const activeStdRows = res.lines
      .filter(l => !l.omitted && !drawerState.deselectedKeys.has(l.lineKey))
      .map(l => {
        const mc = l.isPackagingLine ? t.pkgCost : l.matCost;
        const lt = l.isPackagingLine ? t.pkgCost : l.lineTotal;
        const rt = l.isPackagingLine ? `${l.packagingPct}% of £${t.otherMatTotal.toFixed(2)}` : l.ruleTag;
        return `
        <tr>
          <td><code>${escapeHtml(l.code || "-")}</code></td>
          <td>${escapeHtml(l.desc)}</td>
          <td class="num">${l.qty}</td>
          <td class="num">${l.lenMm ? Math.round(l.lenMm) : "-"}</td>
          <td class="num">${mc.toFixed(2)}</td>
          <td class="num">${l.waste ? l.waste.toFixed(2) : "-"}</td>
          <td class="num"><strong>${lt.toFixed(2)}</strong></td>
          <td>${escapeHtml(rt)}</td>
        </tr>
      `;
      }).join("");

    const activeCustomRows = drawerState.customLines
      .filter(cl => cl.enabled)
      .map(cl => {
        const lineTot = (Number(cl.qty) || 0) * (Number(cl.cost) || 0);
        return `
          <tr>
            <td><code>${escapeHtml(cl.code || "-")}</code></td>
            <td>${escapeHtml(cl.desc || "Custom Item")}</td>
            <td class="num">${cl.qty}</td>
            <td class="num">-</td>
            <td class="num">${lineTot.toFixed(2)}</td>
            <td class="num">-</td>
            <td class="num"><strong>${lineTot.toFixed(2)}</strong></td>
            <td>Custom</td>
          </tr>
        `;
      }).join("");

    const mfgRows = (res.mfgBreakdown || []).map(s => `
      <tr>
        <td><strong>${escapeHtml(s.name)}</strong></td>
        <td><code>${escapeHtml(s.formula)}</code></td>
        <td class="num">${s.time.toFixed(2)} min</td>
        <td class="num">${fmtGBP(s.cost, false)}</td>
      </tr>
    `).join("");

    const ep = res.endplateRes;
    const epSpecText = res.includeEndplates
      ? `${ep.size}mm (L:${ep.left.offsetMm}/${ep.left.style}, R:${ep.right.offsetMm}/${ep.right.style})`
      : "Excluded";

    printSheet.innerHTML = `
      <div class="print-header">
        <div>
          <h1>Securodoor ${escapeHtml(productLabel)} — BOM &amp; Technical Drawings</h1>
          <div class="print-sub">
            Clear Opening: <strong>${res.w} &times; ${res.h} mm</strong> &bull;
            Finish: <strong>${escapeHtml(finishLabel)}</strong> &bull;
            Motor Type: <strong>${motorLabel}</strong> &bull;
            Mode: <strong>${escapeHtml(C.AXLE_MODE_LABELS[res.axleMode])}</strong>
          </div>
        </div>
        <div class="print-meta-right">
          <div>Printed: ${escapeHtml(todayStr)}</div>
          <div>Source: ${escapeHtml(Evo.state.appData.sourceName || "")}</div>
        </div>
      </div>

      <div class="print-spec-grid">
        <div class="print-spec-box"><div class="k">Overall Endplates</div><div class="v">${res.overallEndplatesMm} &times; ${res.overallHeightMm} mm</div></div>
        <div class="print-spec-box"><div class="k">Guide Cut (H+${hangDownMm}+${guideBellingMm})</div><div class="v">${guideCutMm} mm</div></div>
        <div class="print-spec-box"><div class="k">Curtain (${slatPitchMm}mm)</div><div class="v">${res.slatQty} slats @ ${res.curtainWidthMm} mm</div></div>
        <div class="print-spec-box"><div class="k">Endplate Setup</div><div class="v">${escapeHtml(epSpecText)}</div></div>
        <div class="print-spec-box"><div class="k">Motor</div><div class="v">${escapeHtml(res.motorName)}</div></div>
        <div class="print-spec-box"><div class="k">Axle Cut</div><div class="v">${escapeHtml(res.axleSize)} @ ${axleLenLabel} mm</div></div>
        <div class="print-spec-box"><div class="k">Safety Brake</div><div class="v">${escapeHtml(res.includeSafetyBrake ? res.sbName : "Excluded")}</div></div>
        <div class="print-spec-box"><div class="k">SB Shaft</div><div class="v">${escapeHtml(res.includeSafetyBrake && res.sbRes ? (res.sbRes.shaftCode || "-") : "-")}</div></div>
      </div>

      <div class="print-summary-grid">
        <div class="print-sum-card blue">
          <div class="k">BOM Cost</div>
          <div class="v">${fmtGBP(t.bomCost, false)}</div>
          <div class="sub">Mat: ${fmtGBP(t.matTotal, false)} &bull; Waste: ${fmtGBP(t.wasteTotal, false)}</div>
        </div>
        <div class="print-sum-card green">
          <div class="k">Net Cost (${opts.marginPct}% Margin)</div>
          <div class="v">${fmtGBP(t.netCost, false)}</div>
          <div class="sub">Profit: ${fmtGBP(t.netCost - t.bomCost, false)}</div>
        </div>
        <div class="print-sum-card amber">
          <div class="k">Retail Price (${opts.discountPct}% Disc.)</div>
          <div class="v">${fmtGBP(t.retailPrice, false)}</div>
          <div class="sub">Less ${opts.discountPct}% = ${fmtGBP(t.netCost, false)}</div>
        </div>
        <div class="print-sum-card purple">
          <div class="k">Mfg Time &amp; Cost</div>
          <div class="v">${res.mfgTimeMin.toFixed(1)} min / ${fmtGBP(res.mfgCost, false)}</div>
          <div class="sub">${res.mfgHours.toFixed(2)} hrs @ ${fmtGBP(res.mfgRatePerHr, false)}/hr</div>
        </div>
      </div>

      <div class="print-section-title">Bill of Materials</div>
      <table class="print-table">
        <thead>
          <tr>
            <th>Code</th>
            <th>Description</th>
            <th class="num">Qty</th>
            <th class="num">Len (mm)</th>
            <th class="num">Mat (&pound;)</th>
            <th class="num">Waste (&pound;)</th>
            <th class="num">Total (&pound;)</th>
            <th>Rule</th>
          </tr>
        </thead>
        <tbody>
          ${activeStdRows}
          ${activeCustomRows}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="4" class="num">TOTALS</td>
            <td class="num">${t.matTotal.toFixed(2)}</td>
            <td class="num">${t.wasteTotal.toFixed(2)}</td>
            <td class="num">${t.bomCost.toFixed(2)}</td>
            <td></td>
          </tr>
        </tfoot>
      </table>

      <div class="print-section-title">Manufacturing Time &amp; Cost Breakdown (${slatPitchMm}mm Industrial)</div>
      <table class="print-table">
        <thead>
          <tr>
            <th>Process</th>
            <th>Formula</th>
            <th class="num">Time (min)</th>
            <th class="num">Cost (&pound;)</th>
          </tr>
        </thead>
        <tbody>
          ${mfgRows}
        </tbody>
        <tfoot>
          <tr>
            <td colspan="2" class="num">TOTAL MANUFACTURING</td>
            <td class="num">${res.mfgTimeMin.toFixed(2)} min (${res.mfgHours.toFixed(2)} hrs)</td>
            <td class="num">${fmtGBP(res.mfgCost, false)}</td>
          </tr>
        </tfoot>
      </table>

      <div class="print-drawings-page">
        <div class="print-drawing-block">
          <h2>Plan View Drawing &mdash; Clear Opening ${res.w} &times; ${res.h} mm</h2>
          <div class="print-drawing-wrap plan">${Evo.buildPlanViewSVG(res)}</div>
        </div>
        <div class="print-drawing-block">
          <h2>Section View Drawing &mdash; Clear Opening ${res.h} mm + ${hangDownMm} mm Hang Down + ${ep.size} mm Endplate</h2>
          <div class="print-drawing-wrap section">${Evo.buildSectionViewSVG(res)}</div>
        </div>
      </div>
    `;

    const prevTitle = document.title;
    document.title = `BOM-${prodId}-${res.w}x${res.h}-${res.finish}-${res.motorType}`;
    const cleanup = () => {
      document.title = prevTitle;
      printSheet.innerHTML = "";
    };
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
  }

  const printBomPdfBtn = document.getElementById("printBomPdfBtn");
  if (printBomPdfBtn) {
    printBomPdfBtn.addEventListener("click", printSelectedBomPdf);
  }
})(window);