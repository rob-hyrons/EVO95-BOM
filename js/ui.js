(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const C = Evo.CONSTANTS;
  const norm = Evo.norm;
  const fmtGBP = Evo.fmtGBP;
  const escapeHtml = Evo.escapeHtml;

  let editableComponents = [];

  function normalizeProductId(p) {
    if (p === "evo75_20g") return "evo75_20g";
    if (p === "evo75_22g" || p === "evo75") return "evo75_22g";
    return "evo95";
  }

  function isEvo75Product(p) {
    return p === "evo75_22g" || p === "evo75_20g" || p === "evo75";
  }

  function getProductLabel(p) {
    if (p === "evo75_20g") return "Evo 75-20G";
    if (p === "evo75_22g" || p === "evo75") return "Evo 75-22G";
    return "Evo 95";
  }

  function markPricesDirty(dirty) {
    if (dirty === undefined) dirty = true;
    Evo.state.hasUnsavedPrices = dirty;
    document.getElementById("unsavedPill").classList.toggle("visible", dirty);
    document.getElementById("fileStatusBadge").classList.toggle("dirty", dirty);
    const st = document.getElementById("fileStatusText");
    if (dirty && !st.textContent.includes("(Modified)")) {
      st.textContent += " (Modified)";
    }
  }

  function syncPowderCoatedAvailability() {
    const powderEl = document.getElementById("powderCoated");
    const colourEl = document.getElementById("powderColour");
    if (!powderEl) return;
    powderEl.disabled = false;
    if (powderEl.parentElement) {
      powderEl.parentElement.style.opacity = "";
      powderEl.parentElement.style.cursor = "";
    }
    if (colourEl) {
      colourEl.disabled = false;
      colourEl.classList.toggle("pc-active", powderEl.checked);
    }
  }

  function getOptions() {
    const productEl = document.getElementById("productType");
    const motorEl = document.getElementById("motorType");
    const mfgRateEl = document.getElementById("mfgHourlyRate");
    const powderEl = document.getElementById("powderCoated");
    const colourEl = document.getElementById("powderColour");
    const isPlastisol = document.getElementById("finishPlastisol").checked;
    return {
      product: normalizeProductId(productEl ? productEl.value : "evo95"),
      finish: isPlastisol ? "plastisol" : "galv",
      powderCoated: !!(powderEl && powderEl.checked),
      powderColour: colourEl ? colourEl.value : "base",
      motorType: motorEl ? motorEl.value : "nrg",
      revealLeft: document.getElementById("revealLeft").checked,
      revealRight: document.getElementById("revealRight").checked,
      wirelessSafetyEdge: document.getElementById("wirelessSafetyEdge").checked,
      axleOnlyMode: document.getElementById("axleOnlyMode").value,
      endplateMode: "auto",
      colorMode: "tier",
      includeWaste: true,
      roundPounds: false,
      marginPct: parseFloat(document.getElementById("marginPct").value) || 0,
      discountPct: parseFloat(document.getElementById("discountPct").value) || 0,
      mfgHourlyRate: mfgRateEl ? (mfgRateEl.value === "" ? 0 : (parseFloat(mfgRateEl.value) || 0)) : 14,
      hoodOption: document.getElementById("hoodOption")?.value || "none",
      hoodOnly: !!document.getElementById("hoodOnlyFilter")?.checked
    };
  }

  function updateCustomInputBounds(finish, motorType, product) {
    const b = Evo.getCustomBounds(finish, motorType, product);
    const cwEl = document.getElementById("customW");
    const chEl = document.getElementById("customH");
    if (cwEl) {
      cwEl.min = b.minW;
      cwEl.max = b.maxW;
    }
    if (chEl) {
      chEl.min = b.minH;
      chEl.max = b.maxH;
    }
  }

  function motorTierClass(motorName, motorObj) {
    const n = norm(motorName);
    if (n.includes("50") && !n.includes("150") && !n.includes("350")) return "tier-NRG50";
    if (n.includes("100")) return "tier-NRG100";
    if (n.includes("150")) return "tier-NRG150";
    if (n.includes("230")) return "tier-NRG230";
    if (n.includes("350")) return "tier-NRG350";
    if (motorObj && motorObj.tMax > 0) {
      if (motorObj.tMax <= 60) return "tier-NRG50";
      if (motorObj.tMax <= 110) return "tier-NRG100";
      if (motorObj.tMax <= 170) return "tier-NRG150";
      if (motorObj.tMax <= 250) return "tier-NRG230";
      return "tier-NRG350";
    }
    return "";
  }

  function applyTableScale() {
    const wrapper = document.getElementById("matrixWrapper");
    const table = document.getElementById("matrixTable");
    const zoomResetBtn = document.getElementById("zoomResetBtn");
    const fitPageBtn = document.getElementById("fitPageBtn");
    if (!wrapper || !table) return;

    const supportsZoom = "zoom" in document.documentElement.style;
    table.style.zoom = "";
    table.style.transform = "";
    table.style.transformOrigin = "";

    let scale = Evo.state.tableZoom || 1;

    if (Evo.state.fitPageActive) {
      wrapper.classList.add("fit-mode");
      const availW = wrapper.clientWidth - 6;
      const availH = wrapper.clientHeight - 6;
      const naturalW = table.scrollWidth;
      const naturalH = table.scrollHeight;
      if (naturalW > 0 && naturalH > 0 && availW > 0 && availH > 0) {
        scale = Math.max(0.2, Math.min(availW / naturalW, availH / naturalH, 1));
      } else {
        scale = 1;
      }
      Evo.state.tableZoom = scale;
    } else {
      wrapper.classList.remove("fit-mode");
    }

    if (Math.abs(scale - 1) > 0.001) {
      if (supportsZoom) {
        table.style.zoom = scale.toFixed(4);
      } else {
        table.style.transformOrigin = "top left";
        table.style.transform = `scale(${scale.toFixed(4)})`;
      }
    }

    if (zoomResetBtn) {
      zoomResetBtn.textContent = `${Math.round(scale * 100)}%`;
    }
    if (fitPageBtn) {
      fitPageBtn.classList.toggle("btn-active", Evo.state.fitPageActive);
      fitPageBtn.innerHTML = Evo.state.fitPageActive ? "&#10530; Fit: On" : "&#9974; Fit to Page";
    }
  }

  function renderMatrix() {
    syncPowderCoatedAvailability();
    const opts = getOptions();
    const axleSelect = document.getElementById("axleOnlyMode");
    axleSelect.classList.toggle("axle-active", opts.axleOnlyMode !== "none");
    updateCustomInputBounds(opts.finish, opts.motorType, opts.product);

    const wrapper = document.getElementById("matrixWrapper");
    const table = document.getElementById("matrixTable");
    const existingEmpty = wrapper.querySelector(".empty-workbook-box");
    if (existingEmpty) existingEmpty.remove();

    const matrixTabBtn = document.querySelector('.tab-btn[data-tab="matrixPanel"]');

    if (!Evo.hasChartDataForFinish(opts.finish, opts.motorType, opts.product)) {
      table.innerHTML = "";
      Evo.state.currentGrid = [];
      Evo.state.currentGridHeights = [];
      if (matrixTabBtn) matrixTabBtn.innerHTML = "Matrix";

      const tabLabel = opts.product === "evo75_20g"
        ? (opts.finish === "plastisol" ? "PLASTISOL (75-20G-Plastisol tab)" : "GALV (75-20G tab)")
        : (opts.product === "evo75_22g"
            ? (opts.finish === "plastisol" ? "PLASTISOL (75-22G-Plastisol tab)" : "GALV (75-22G tab)")
            : (opts.finish === "plastisol" ? "PLASTISOL (95-Plastasol / 95-Plastisol tab)" : "GALV (95-Galv tab)"));
      const finishLabel = `${getProductLabel(opts.product)} • ${tabLabel} — ${opts.motorType === "somfy" ? "Somfy motor" : "NRG motor"}`;
      const box = document.createElement("div");
      box.className = "empty-workbook-box";
      box.innerHTML = `
        <h2>Excel Workbook Required for ${escapeHtml(finishLabel)}</h2>
        <p>
          Chart matrices (<code>NRG motor</code> / <code>Somfy motor</code>, <code>Axle</code>, <code>SB</code>) and endplate height ranges
          (<code>End Plate Lookup</code> — Col B: Evo 95, Col C: Evo 75) are loaded dynamically from your Excel workbook.<br><br>
          Click <strong>Import Excel (.xlsx)</strong> above, drag &amp; drop your <code>.xlsx</code> file anywhere on this window,
          or place it in your repository at <code>data/Securodoor-Pricing-Lookup.xlsx</code>.
        </p>
        <button type="button" class="btn btn-primary" id="emptyImportBtn">&#128194; Import Excel (.xlsx)</button>
      `;
      wrapper.appendChild(box);
      const emptyBtn = document.getElementById("emptyImportBtn");
      if (emptyBtn) emptyBtn.addEventListener("click", () => document.getElementById("excelInput").click());
      return;
    }

    const gridHeights = Evo.getMainGridHeights(opts.product);
    Evo.state.currentGridHeights = gridHeights;
    if (matrixTabBtn) {
      matrixTabBtn.innerHTML = `Matrix (${C.GRID_WIDTHS.length}&times;${gridHeights.length})`;
    }

    const currentGrid = [];
    for (let hi = 0; hi < gridHeights.length; hi++) {
      const h = gridHeights[hi];
      const row = [];
      for (let wi = 0; wi < C.GRID_WIDTHS.length; wi++) {
        row.push(Evo.calculateBOM(C.GRID_WIDTHS[wi], h, opts));
      }
      currentGrid.push(row);
    }
    Evo.state.currentGrid = currentGrid;

    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    const corner = document.createElement("th");
    corner.className = "corner";
    corner.textContent = "H \\ W (mm)";
    headRow.appendChild(corner);

    C.GRID_WIDTHS.forEach((w, wi) => {
      const th = document.createElement("th");
      th.textContent = w;
      th.dataset.col = wi;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);

    const tbody = document.createElement("tbody");
    currentGrid.forEach((row, hi) => {
      const h = gridHeights[hi];
      const tr = document.createElement("tr");
      tr.dataset.row = hi;

      const rHead = document.createElement("th");
      rHead.className = "row-head";
      rHead.textContent = h;
      tr.appendChild(rHead);

      row.forEach((res, wi) => {
        const td = document.createElement("td");
        td.dataset.row = hi;
        td.dataset.col = wi;

        if (!res.valid) {
          td.className = "na";
          td.textContent = "---";
        } else {
          if (Evo.state.activePriceView === "mfg") {
            td.textContent = `${Math.round(res.mfgTimeMin)}m / ${fmtGBP(res.mfgCost, false)}`;
          } else {
            td.textContent = fmtGBP(res.displayPrice, opts.roundPounds);
          }
          td.className = motorTierClass(res.motorName, res.motorObj);
          if (Evo.state.selectedCell && Evo.state.selectedCell.w === res.w && Evo.state.selectedCell.h === res.h) {
            td.classList.add("selected");
          }
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });

    table.innerHTML = "";
    table.classList.toggle("mfg-mode", Evo.state.activePriceView === "mfg");
    table.appendChild(thead);
    table.appendChild(tbody);
    applyTableScale();

    if (Evo.state.selectedCell) {
      const updated = Evo.calculateBOM(Evo.state.selectedCell.w, Evo.state.selectedCell.h, opts);
      if (updated.valid) {
        openDrawer(updated);
      } else {
        document.getElementById("bomDrawer").classList.add("hidden");
        Evo.state.selectedCell = null;
      }
    }
  }

  // =========================================================================
  // BOM, MANUFACTURING TIME & EXPERIMENTAL POWDER QUANTITY DRAWER
  // =========================================================================
  function computeDrawerTotals() {
    const selectedCell = Evo.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) return null;
    const res = selectedCell.result;
    const opts = getOptions();
    const drawerState = Evo.state.drawerState;

    let otherMatTotal = 0;
    let wasteTotal = 0;
    let totalWeightKg = 0;
    let pkgLine = null;

    res.lines.forEach(l => {
      if (l.isPackagingLine) {
        pkgLine = l;
        return;
      }
      if (!l.omitted && !drawerState.deselectedKeys.has(l.lineKey)) {
        otherMatTotal += l.matCost;
        wasteTotal += l.waste;
        totalWeightKg += (Number(l.weightKg) || 0);
      }
    });

    drawerState.customLines.forEach(cl => {
      if (cl.enabled) {
        otherMatTotal += (Number(cl.qty) || 0) * (Number(cl.cost) || 0);
        totalWeightKg += (Number(cl.weightKg) || 0);
      }
    });

    let pkgCost = 0;
    const pkgActive = pkgLine && !pkgLine.omitted && !drawerState.deselectedKeys.has(pkgLine.lineKey);
    if (pkgActive) {
      pkgCost = otherMatTotal * ((pkgLine.packagingPct || 0) / 100);
      totalWeightKg += (Number(pkgLine.weightKg) || 0);
    }

    const matTotal = otherMatTotal + pkgCost;
    const bomCost = matTotal + wasteTotal;
    const mFrac = Math.min(0.95, Math.max(0, (opts.marginPct || 0) / 100));
    const dFrac = Math.min(0.95, Math.max(0, (opts.discountPct || 0) / 100));
    const netCost = bomCost / (1 - mFrac);
    const retailPrice = netCost / (1 - dFrac);

    return { otherMatTotal, pkgCost, pkgLine, matTotal, wasteTotal, totalWeightKg, bomCost, netCost, retailPrice, opts };
  }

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

    const bomWtEl = document.getElementById("bomTotalWtCell");
    if (bomWtEl) bomWtEl.textContent = `${t.totalWeightKg.toFixed(2)} kg`;
    const bomMatEl = document.getElementById("bomTotalMatCell");
    if (bomMatEl) bomMatEl.textContent = t.matTotal.toFixed(2);
    const bomWstEl = document.getElementById("bomTotalWasteCell");
    if (bomWstEl) bomWstEl.textContent = t.wasteTotal.toFixed(2);
    const bomTotEl = document.getElementById("bomTotalCostCell");
    if (bomTotEl) bomTotEl.textContent = t.bomCost.toFixed(2);

    const bomValEl = document.getElementById("sumBomVal");
    if (bomValEl) {
      bomValEl.textContent = fmtGBP(t.bomCost, false);
      document.getElementById("sumBomSub").textContent = `Mat: ${fmtGBP(t.matTotal, false)} • Waste: ${fmtGBP(t.wasteTotal, false)} • Wt: ${t.totalWeightKg.toFixed(2)} kg`;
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
        `BOM: ${fmtGBP(t.bomCost, false)} | Net: ${fmtGBP(t.netCost, false)} | Wt: ${t.totalWeightKg.toFixed(2)} kg | Mfg: ${res.mfgTimeMin.toFixed(1)}m (${fmtGBP(res.mfgCost, false)})`;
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
    const prodId = normalizeProductId(res.product);
    const cellKey = `${prodId}:${res.w}x${res.h}`;
    if (Evo.state.drawerState.cellKey !== cellKey) {
      Evo.state.drawerState = { cellKey, deselectedKeys: new Set(), customLines: [] };
    }

    Evo.state.selectedCell = { w: res.w, h: res.h, result: res };
    const opts = getOptions();
    const drawer = document.getElementById("bomDrawer");
    const wasHidden = drawer.classList.contains("hidden");
    drawer.classList.remove("hidden");
    if (wasHidden && Evo.state.fitPageActive) setTimeout(applyTableScale, 20);

    const isEvo75 = isEvo75Product(prodId);
    const productLabel = res.productLabel || getProductLabel(prodId);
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
            <div class="sub" id="sumBomSub">Mat: ${fmtGBP(res.materialTotal, false)} &bull; Waste: ${fmtGBP(res.wasteTotal, false)} &bull; Wt: ${(res.totalWeightKg || 0).toFixed(2)} kg</div>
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
              <th class="num">Wt (kg)</th>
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
              const wtVal = Number(l.weightKg) || 0;
              return `
                <tr class="${cls}" ${pkgAttr}>
                  <td class="cb-cell"><input type="checkbox" class="bom-line-cb" data-line-key="${escapeHtml(l.lineKey)}" ${checkedAttr} ${disabledAttr} /></td>
                  <td>${codeCellHtml}</td>
                  <td>${escapeHtml(l.desc)}</td>
                  <td class="num">${l.qty}</td>
                  <td class="num">${l.lenMm ? Math.round(l.lenMm) : "-"}</td>
                  <td class="num">${wtVal > 0 ? wtVal.toFixed(2) : "-"}</td>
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
          <tfoot>
            <tr style="background:#f8fafc;font-weight:700;border-top:2px solid #94a3b8;">
              <td colspan="5" class="num">TOTALS</td>
              <td class="num" id="bomTotalWtCell">${(res.totalWeightKg || 0).toFixed(2)} kg</td>
              <td class="num" id="bomTotalMatCell">${res.materialTotal.toFixed(2)}</td>
              <td class="num" id="bomTotalWasteCell">${res.wasteTotal.toFixed(2)}</td>
              <td class="num" id="bomTotalCostCell">${res.bomCost.toFixed(2)}</td>
              <td colspan="2"></td>
            </tr>
          </tfoot>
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

  // =========================================================================
  // EDITABLE LOOKUP TABLES & PRICING INSPECTORS
  // =========================================================================
  Evo.getEditableComponentDescriptors = function () {
    const appData = Evo.state.appData;
    const items = [];
    const findRowsByKey = (keys) => {
      const set = new Set(Array.isArray(keys) ? keys : [keys]);
      return appData.bomRows.filter(r => set.has(r.ruleKey || Evo.assignRuleKey(r)));
    };

    function unitRateFromRow(r, defaultBaseMm) {
      const bm = r.lenMm || defaultBaseMm;
      return r.cost / (bm / 1000);
    }

    const addLinearByLen = (key, defaultBaseMm, unitLabel) => {
      const rows = findRowsByKey(key);
      if (!rows.length) return;
      items.push({
        key,
        get code() { return rows[0].code; },
        get desc() { return rows[0].desc; },
        unit: unitLabel,
        isEnabled: () => rows[0].enabled !== false,
        setEnabled: (b) => { rows.forEach(r => r.enabled = b); },
        setCode: (v) => { rows.forEach(r => r.code = v); },
        setDesc: (v) => { rows.forEach(r => r.desc = v); },
        get: () => unitRateFromRow(rows[0], defaultBaseMm),
        set: (val) => {
          rows.forEach(r => {
            const bm = r.lenMm || defaultBaseMm;
            r.cost = val * (bm / 1000);
          });
        }
      });
    };

    const addDirectPerM = (key) => {
      const rows = findRowsByKey(key);
      if (!rows.length) return;
      items.push({
        key,
        get code() { return rows[0].code; },
        get desc() { return rows[0].desc; },
        unit: "£ / m",
        isEnabled: () => rows[0].enabled !== false,
        setEnabled: (b) => { rows.forEach(r => r.enabled = b); },
        setCode: (v) => { rows.forEach(r => r.code = v); },
        setDesc: (v) => { rows.forEach(r => r.desc = v); },
        get: () => rows[0].cost,
        set: (val) => { rows.forEach(r => { r.cost = val; }); }
      });
    };

    const addPerEach = (key, keysList, divideByQty, unitLabel) => {
      if (unitLabel === undefined) unitLabel = "£ each";
      const rows = findRowsByKey(keysList || key);
      if (!rows.length) return;
      items.push({
        key,
        get code() { return rows[0].code; },
        get desc() { return rows[0].desc; },
        unit: unitLabel,
        isEnabled: () => rows[0].enabled !== false,
        setEnabled: (b) => { rows.forEach(r => r.enabled = b); },
        setCode: (v) => { rows.forEach(r => r.code = v); },
        setDesc: (v) => { rows.forEach(r => r.desc = v); },
        get: () => divideByQty ? (rows[0].qty ? rows[0].cost / rows[0].qty : rows[0].cost) : rows[0].cost,
        set: (val) => {
          rows.forEach(r => {
            r.cost = divideByQty ? val * (r.qty || 1) : val;
            if (!r.waste && r.totalCost !== undefined && !divideByQty) {
              r.totalCost = val * (r.qty || 1);
            }
          });
        }
      });
    };

    const addExtraFixed = (key, propPrefix, unitLabel) => {
      if (unitLabel === undefined) unitLabel = "£ each";
      items.push({
        key,
        get code() { return appData.extraPrices[`${propPrefix}Code`]; },
        get desc() { return appData.extraPrices[`${propPrefix}Desc`]; },
        unit: unitLabel,
        isEnabled: () => appData.extraPrices[`${propPrefix}Enabled`] !== false,
        setEnabled: (b) => { appData.extraPrices[`${propPrefix}Enabled`] = b; },
        setCode: (v) => { appData.extraPrices[`${propPrefix}Code`] = v; },
        setDesc: (v) => { appData.extraPrices[`${propPrefix}Desc`] = v; },
        get: () => appData.extraPrices[`${propPrefix}Price`] || 0,
        set: (val) => { appData.extraPrices[`${propPrefix}Price`] = val; }
      });
    };

    const addExtraLinear = (key, propPrefix, unitLabel, priceProp) => {
      if (unitLabel === undefined) unitLabel = "£ / m";
      const propName = priceProp || `${propPrefix}PricePerM`;
      items.push({
        key,
        get code() { return appData.extraPrices[`${propPrefix}Code`]; },
        get desc() { return appData.extraPrices[`${propPrefix}Desc`]; },
        unit: unitLabel,
        isEnabled: () => appData.extraPrices[`${propPrefix}Enabled`] !== false,
        setEnabled: (b) => { appData.extraPrices[`${propPrefix}Enabled`] = b; },
        setCode: (v) => { appData.extraPrices[`${propPrefix}Code`] = v; },
        setDesc: (v) => { appData.extraPrices[`${propPrefix}Desc`] = v; },
        get: () => appData.extraPrices[propName] || 0,
        set: (val) => { appData.extraPrices[propName] = val; }
      });
    };

    addLinearByLen("CS950S1", 58884, "£ / m");
    items.push({
      key: "CS950P1",
      get code() { return appData.extraPrices.plastisolLathCode; },
      get desc() { return appData.extraPrices.plastisolLathDesc; },
      unit: "£ / m",
      isEnabled: () => appData.extraPrices.plastisolLathEnabled !== false,
      setEnabled: (b) => { appData.extraPrices.plastisolLathEnabled = b; },
      setCode: (v) => { appData.extraPrices.plastisolLathCode = v; },
      setDesc: (v) => { appData.extraPrices.plastisolLathDesc = v; },
      get: () => appData.extraPrices.plastisolLathPricePerM !== undefined ? appData.extraPrices.plastisolLathPricePerM : 3.15,
      set: (val) => { appData.extraPrices.plastisolLathPricePerM = val; }
    });

    // Evo 75 Linear & Curtain/Guide/Angle/Rail Components (22G & 20G)
    addExtraLinear("CS100S0", "evo75Lath", "£ / m");
    addExtraLinear("CS190SO", "evo75_20gLath", "£ / m");
    addExtraLinear("CS100P0", "evo75PlastisolLath", "£ / m");
    addExtraLinear("CS301S0", "evo75BottomRail", "£ / m");
    addExtraLinear("CS502S4", "evo75Guide", "£ / m");
    addExtraLinear("CS6-0S0", "evo75WindGuide", "£ / m");
    addExtraLinear("CS402S4", "evo75Angle", "£ / m");

    // Powder Coating Rates (9016/9005/7016 Satin vs All Other Colours)
    addExtraFixed("PC704C0", "pcBaseM2", "£ / m²");
    addExtraFixed("PC705C0", "pcBaseLinear", "£ / m");
    addExtraFixed("PC706C0", "pcOtherM2", "£ / m²");
    addExtraFixed("PC707C0", "pcOtherLinear", "£ / m");

    addLinearByLen("CS953S0", 2103, "£ / m");
    addDirectPerM("CS100RR");
    addLinearByLen("CS954S0", 2150, "£ / m");
    addLinearByLen("CS955B0", 4200, "£ / m");
    addDirectPerM("CS410S4");

    addExtraLinear("CS604S1", "revealAngle", "£ / m");

    addExtraFixed("SG124P1", "pressBolt", "£ each");
    addExtraFixed("WI053WS", "guideFixing", "£ each");

    items.push({
      key: "REVEAL_NUT",
      get code() { return appData.extraPrices.revealNutCode; },
      get desc() { return appData.extraPrices.revealNutDesc; },
      unit: "£ each",
      isEnabled: () => appData.extraPrices.revealNutEnabled !== false,
      setEnabled: (b) => { appData.extraPrices.revealNutEnabled = b; },
      setCode: (v) => { appData.extraPrices.revealNutCode = v; },
      setDesc: (v) => { appData.extraPrices.revealNutDesc = v; },
      get: () => appData.extraPrices.revealNutPrice !== undefined ? appData.extraPrices.revealNutPrice : 0.01,
      set: (val) => { appData.extraPrices.revealNutPrice = val; }
    });

    addExtraFixed("WI090WS", "m10NylockNut", "£ each");
    addExtraFixed("WI065WS", "m10CskScrew", "£ each");
    addExtraFixed("WI054WS", "m12HexBolt", "£ each");
    addExtraFixed("WI057WS", "m12NylockNut", "£ each");
    addExtraFixed("WI056WS", "m12Washer", "£ each");
    addExtraFixed("SD140B1", "halfBrakeCable", "£ each");
    addExtraFixed("SD150B2", "rdBrakeSwitch", "£ each");
    addExtraFixed("WI091WS", "m6NylockNut", "£ each");
    addExtraFixed("WI121WS", "m6Washer", "£ each");
    addExtraFixed("WI166WS", "m6CskScrew", "£ each");

    // Somfy Motor Extra Components
    addExtraFixed("MT129M1", "somfyMotorPlate", "£ each");
    addExtraFixed("MT102M1", "somfyCrownAdapter", "£ each");
    addExtraFixed("MT107M1", "somfyDriveWheel", "£ each");
    addExtraFixed("MT111M1", "somfyCrownWheel", "£ each");
    addExtraFixed("MT124M1", "somfyEndCap", "£ each");

    // Ellard 230Nm / 350Nm Motor Adaptor Sets & 158mm Wheels
    addExtraFixed("MT925M3", "ellard230Axle4_16", "£ each");
    addExtraFixed("MT928M2", "ellard230Axle4_10", "£ each");
    addExtraFixed("MT926M3", "ellard230Axle5_10", "£ each");
    addExtraFixed("MT928M1", "ellard230Axle55", "£ each");
    addExtraFixed("MT158D1", "ellard230Axle66", "£ each");
    addExtraFixed("MT927M5", "ellard350Axle4_16", "£ each");
    addExtraFixed("MT928M3", "ellard350Axle4_10", "£ each");
    addExtraFixed("MT927M3", "ellard350Axle5_10", "£ each");
    addExtraFixed("MT927M4", "ellard350Axle55", "£ each");
    addExtraFixed("MT158C1", "ellard350Axle66", "£ each");

    // Evo 75 Fixed / Per-Each Components
    addExtraFixed("CS150S1", "evo75ChannelStop", "£ each");
    addExtraFixed("CS200NM", "evo75Endlock", "£ pair");
    addExtraFixed("CS21010", "evo75CastEndlock", "£ pair");
    addExtraFixed("CS24010", "evo75WindEndlock", "£ each");
    addExtraFixed("WI148WS", "evo75EndlockRivet", "£ each");
    addExtraFixed("CS600A0", "evo75AxleStrip", "£ each");
    addExtraFixed("WI171WS", "evo75AxleBolt", "£ each");
    addExtraFixed("WI092WS", "evo75ChannelNut", "£ each");
    addExtraFixed("WI263WS", "evo75FlangeNut", "£ each");
    addExtraFixed("MK250F0", "evo75FitFlyer", "£ each");
    addExtraFixed("MK251F0", "evo75OmFlyer", "£ each");
    addExtraFixed("PK022P0", "evo75GripBag", "£ each");

    addPerEach("CS958E0", ["CS958E0", "CS958E0_SPARE"], false);
    addPerEach("WI227WS", ["WI227WS", "WI227WS_SPARE"], true);
    addPerEach("AX017E0", ["AX017E0"], false);
    addPerEach("CS952S1_AXLE", ["CS952S1_AXLE"], false);
    addPerEach("CS952S1_ATT", ["CS952S1_ATT"], true);
    addPerEach("CS575S1", ["CS575S1"], false);
    addPerEach("CS575S0", ["CS575S0"], false);

    addExtraFixed("EC100S0", "rockerSwitch", "£ each");

    [
      { key: "BS760B0", unit: "£ each", p: "wseCells" },
      { key: "CS917S1", unit: "£ / m",  p: "wseRubber", isPerM: true },
      { key: "EC460I0", unit: "£ each", p: "wseReceiver" },
      { key: "EC751O0", unit: "£ each", p: "wseTransmitter" },
      { key: "MT162M1", unit: "£ each", p: "wseBumpers" }
    ].forEach(w => {
      const priceProp = w.isPerM ? `${w.p}PricePerM` : `${w.p}Price`;
      addExtraLinear(w.key, w.p, w.unit, priceProp);
    });

    addPerEach("WI094WS", ["WI094WS"], true);
    addPerEach("WI108WS", ["WI108WS"], true);
    addPerEach("WI196WS", ["WI196WS"], true);

    ["HARIBO BAG", "MK141B4", "MK241F0"].forEach(rk => {
      const rows = findRowsByKey(rk);
      if (rows.length) {
        const r = rows[0];
        items.push({
          key: rk,
          get code() { return r.code; },
          get desc() { return r.desc; },
          unit: "£ fixed",
          isEnabled: () => r.enabled !== false,
          setEnabled: (b) => { r.enabled = b; },
          setCode: (v) => { r.code = v; },
          setDesc: (v) => { r.desc = v; },
          get: () => Evo.computeFixedCost(r),
          set: (val) => { r.cost = val; r.totalCost = val; }
        });
      }
    });

    return items;
  };

  function renderStockSyncTable() {
    const table = document.getElementById("stockSyncTable");
    if (!table) return;
    const report = Evo.state.stockSyncReport || [];
    if (!report.length) {
      table.innerHTML = `<tbody><tr><td style="color:var(--text-muted);padding:10px;">No <code>Components with costs and Weights.xlsx</code> / <code>Warehouse_Stock.xlsx</code> loaded yet &mdash; click <strong>Import Stock (.xlsx)</strong> in the header or place <code>Components with costs and Weights.xlsx</code> in your repository root.</td></tr></tbody>`;
      return;
    }

    table.innerHTML = `
      <thead>
        <tr>
          <th>Stock Code</th>
          <th>Description</th>
          <th>Category</th>
          <th>Status</th>
          <th class="num">Prev Cost (&pound;)</th>
          <th class="num">Stock Cost (&pound;)</th>
          <th class="num">Unit Wt (kg)</th>
          <th>Unit &amp; Conversion</th>
        </tr>
      </thead>
      <tbody>
        ${report.map(r => {
          let pillClass = "pill-f";
          if (r.status === "Matched") pillClass = "pill-h";
          else if (r.status === "Price Up") pillClass = "pill-up";
          else if (r.status === "Price Down") pillClass = "pill-down";
          else if (r.status === "Col H = FALSE") pillClass = "pill-na";
          const wtTxt = r.unitWeight > 0 ? `${Number(r.unitWeight).toFixed(3)} ${escapeHtml(r.weightUnit || "")}` : "-";
          return `
            <tr>
              <td><code><strong>${escapeHtml(r.code)}</strong></code></td>
              <td>${escapeHtml(r.desc)}</td>
              <td>${escapeHtml(r.group || "-")}</td>
              <td><span class="pill ${pillClass}">${escapeHtml(r.status)}</span></td>
              <td class="num">${Number(r.oldCost || 0).toFixed(r.oldCost < 0.1 ? 4 : 2)}</td>
              <td class="num"><strong>${Number(r.newCost || 0).toFixed(r.newCost < 0.1 ? 4 : 2)}</strong></td>
              <td class="num">${wtTxt}</td>
              <td style="font-size:11px;color:var(--text-muted);">${escapeHtml(r.unit)} &bull; ${escapeHtml(r.note)}</td>
            </tr>
          `;
        }).join("")}
      </tbody>
    `;
  }

  function renderInspectors() {
    const appData = Evo.state.appData;

    renderStockSyncTable();

    // 0. Endplate Height Lookup
    const rangeTable = document.getElementById("endplateRangeInspectTable");
    const ranges95 = (appData.endplateRangesByProduct && appData.endplateRangesByProduct.evo95) || appData.endplateRanges || [];
    const ranges75 = (appData.endplateRangesByProduct && appData.endplateRangesByProduct.evo75) || [];
    const allEpSizes = Array.from(new Set([
      ...ranges95.map(r => r.size),
      ...ranges75.map(r => r.size)
    ])).sort((a, b) => a - b);

    if (allEpSizes.length) {
      rangeTable.innerHTML = `
        <thead>
          <tr>
            <th>Endplate Size (mm)</th>
            <th class="num">Evo 95 Min Clear (mm)</th>
            <th class="num">Evo 95 Max Clear (mm)</th>
            <th class="num">Evo 75 Min Clear (mm)</th>
            <th class="num">Evo 75 Max Clear (mm)</th>
          </tr>
        </thead>
        <tbody>${allEpSizes.map(sz => {
          const r95 = ranges95.find(r => r.size === sz);
          const r75 = ranges75.find(r => r.size === sz);
          return `
          <tr>
            <td><strong>${sz} mm</strong></td>
            <td class="num">${r95 ? r95.minClear : "-"}</td>
            <td class="num">${r95 ? r95.maxClear : "-"}</td>
            <td class="num">${r75 ? r75.minClear : "-"}</td>
            <td class="num">${r75 ? r75.maxClear : "-"}</td>
          </tr>`;
        }).join("")}</tbody>
      `;
    } else {
      rangeTable.innerHTML = `
        <tbody><tr><td style="color:#991b1b;font-weight:600;">Not loaded yet &mdash; import your Excel workbook containing the <code>End Plate Lookup</code> tab.</td></tr></tbody>
      `;
    }

    // 0b. Steel Packaging Percentage Lookup (CS000PK)
    const pkgTable = document.getElementById("packagingInspectTable");
    if (pkgTable) {
      const pkgRates = appData.packagingRates || [];
      pkgTable.innerHTML = `
        <thead>
          <tr>
            <th class="cb-col">Avail</th>
            <th>Product / Slat</th>
            <th>Stock Code</th>
            <th>Description</th>
            <th class="num">% of Material Cost</th>
          </tr>
        </thead>
        <tbody>${pkgRates.map((p, idx) => {
          const en = p.enabled !== false;
          return `
          <tr class="${en ? "" : "disabled-row"}">
            <td class="cb-col"><input type="checkbox" class="enable-cb" data-edit-group="pkg" data-idx="${idx}" ${en ? "checked" : ""} /></td>
            <td><strong>${escapeHtml(p.label)}</strong></td>
            <td><input type="text" class="text-input code-in" data-edit-group="pkg" data-field="code" data-idx="${idx}" value="${escapeHtml(p.code)}" /></td>
            <td><input type="text" class="text-input desc-in" data-edit-group="pkg" data-field="desc" data-idx="${idx}" value="${escapeHtml(p.desc)}" /></td>
            <td class="num"><input type="number" class="price-input" step="0.1" min="0" max="100" data-edit-group="pkg" data-field="pct" data-idx="${idx}" value="${Number(p.pct || 0).toFixed(1)}" /> %</td>
          </tr>`;
        }).join("")}</tbody>
      `;
    }

    // 1. Axle Lookup Table
    document.getElementById("axleInspectTable").innerHTML = `
      <thead><tr><th class="cb-col">Avail</th><th>Stock Code</th><th>Size</th><th>Description</th><th class="num">Bar Len (m)</th><th class="num">Bar Price (&pound;)</th><th class="num">Price/m (&pound;)</th></tr></thead>
      <tbody>${appData.axles.map((a, idx) => {
        const en = a.enabled !== false;
        return `
        <tr class="${en ? "" : "disabled-row"}">
          <td class="cb-col"><input type="checkbox" class="enable-cb" data-edit-group="axle" data-idx="${idx}" ${en ? "checked" : ""} /></td>
          <td><input type="text" class="text-input code-in" data-edit-group="axle" data-field="code" data-idx="${idx}" value="${escapeHtml(a.code)}" /></td>
          <td>${escapeHtml(a.lookupSize || a.size)}</td>
          <td><input type="text" class="text-input desc-in" data-edit-group="axle" data-field="desc" data-idx="${idx}" value="${escapeHtml(a.desc)}" /></td>
          <td class="num">${a.barLenM.toFixed(1)}</td>
          <td class="num"><input type="number" class="price-input" step="0.01" min="0" data-edit-group="axle" data-field="price" data-idx="${idx}" value="${a.barPrice.toFixed(2)}" /></td>
          <td class="num" id="axle-ppm-${idx}">${a.pricePerM.toFixed(2)}</td>
        </tr>`;
      }).join("")}</tbody>
    `;

    // 2. Motor Lookup Table
    document.getElementById("motorInspectTable").innerHTML = `
      <thead><tr><th class="cb-col">Avail</th><th>Stock Code</th><th>Description / Name</th><th>Maker</th><th class="num">Torque (Nm)</th><th class="num">RPM</th><th class="num">Head Offset</th><th class="num">Weight</th><th class="num">Price (&pound;)</th></tr></thead>
      <tbody>${appData.motors.map((m, idx) => {
        const en = m.enabled !== false;
        return `
        <tr class="${en ? "" : "disabled-row"}">
          <td class="cb-col"><input type="checkbox" class="enable-cb" data-edit-group="motor" data-idx="${idx}" ${en ? "checked" : ""} /></td>
          <td><input type="text" class="text-input code-in" data-edit-group="motor" data-field="code" data-idx="${idx}" value="${escapeHtml(m.code || m.name)}" /></td>
          <td><input type="text" class="text-input desc-in" data-edit-group="motor" data-field="desc" data-idx="${idx}" value="${escapeHtml(m.name)}" /></td>
          <td>${escapeHtml(m.manufacturer)}</td>
          <td class="num">${m.tMin}&ndash;${m.tMax}</td>
          <td class="num">${m.rpm}</td>
          <td class="num">${m.headOffset}</td>
          <td class="num">${m.weight} kg</td>
          <td class="num"><input type="number" class="price-input" step="0.01" min="0" data-edit-group="motor" data-field="price" data-idx="${idx}" value="${m.price.toFixed(2)}" /></td>
        </tr>`;
      }).join("")}</tbody>
    `;

    // 3. Safety Brake & Shaft Lookup
    document.getElementById("sbInspectTable").innerHTML = `
      <thead><tr><th class="cb-col">Avail</th><th>Type</th><th>Stock Code</th><th>Description</th><th>Axle / Torque</th><th>Driveshaft</th><th class="num">Price (&pound;)</th></tr></thead>
      <tbody>
        ${appData.safetyBrakes.map((s, idx) => {
          const en = s.enabled !== false;
          return `
          <tr class="${en ? "" : "disabled-row"}">
            <td class="cb-col"><input type="checkbox" class="enable-cb" data-edit-group="sb" data-idx="${idx}" ${en ? "checked" : ""} /></td>
            <td>Safety Brake</td>
            <td><input type="text" class="text-input code-in" data-edit-group="sb" data-field="code" data-idx="${idx}" value="${escapeHtml(s.code)}" /></td>
            <td><input type="text" class="text-input desc-in" data-edit-group="sb" data-field="desc" data-idx="${idx}" value="${escapeHtml(s.desc || s.name)}" /></td>
            <td>Max ${s.torque} Nm</td>
            <td>${escapeHtml(s.driveshaft)}</td>
            <td class="num"><input type="number" class="price-input" step="0.01" min="0" data-edit-group="sb" data-field="price" data-idx="${idx}" value="${s.price.toFixed(2)}" /></td>
          </tr>`;
        }).join("")}
        ${appData.sbShafts.map((sh, idx) => {
          const en = sh.enabled !== false;
          const is30c = norm(sh.driveshaft) === "30c";
          const displayCode = String(sh.code || sh.shaftToSuit || "").split("+")[0].trim();
          const typeLabel = is30c ? "SB Disc (×2/shaft)" : "SB Shaft";
          const descVal = is30c ? (sh.desc || "").replace(/^SB Shaft/i, "SB Disc") : (sh.desc || sh.shaftToSuit);
          return `
          <tr class="${en ? "" : "disabled-row"}">
            <td class="cb-col"><input type="checkbox" class="enable-cb" data-edit-group="sbShaft" data-idx="${idx}" ${en ? "checked" : ""} /></td>
            <td>${typeLabel}</td>
            <td><input type="text" class="text-input code-in" data-edit-group="sbShaft" data-field="code" data-idx="${idx}" value="${escapeHtml(displayCode)}" /></td>
            <td><input type="text" class="text-input desc-in" data-edit-group="sbShaft" data-field="desc" data-idx="${idx}" value="${escapeHtml(descVal)}" /></td>
            <td>${escapeHtml(sh.axleSize)}</td>
            <td>${escapeHtml(sh.driveshaft)}</td>
            <td class="num"><input type="number" class="price-input" step="0.01" min="0" data-edit-group="sbShaft" data-field="price" data-idx="${idx}" value="${sh.price.toFixed(2)}" /></td>
          </tr>`;
        }).join("")}
        ${appData.sbBaseShaft ? (() => {
          const en = appData.sbBaseShaft.enabled !== false;
          return `
          <tr class="${en ? "" : "disabled-row"}">
            <td class="cb-col"><input type="checkbox" class="enable-cb" data-edit-group="sbBase" data-idx="0" ${en ? "checked" : ""} /></td>
            <td>30c Base Shaft</td>
            <td><input type="text" class="text-input code-in" data-edit-group="sbBase" data-field="code" data-idx="0" value="${escapeHtml(appData.sbBaseShaft.code)}" /></td>
            <td><input type="text" class="text-input desc-in" data-edit-group="sbBase" data-field="desc" data-idx="0" value="${escapeHtml(appData.sbBaseShaft.desc)}" /></td>
            <td>Added to 30c shafts</td>
            <td>30c</td>
            <td class="num"><input type="number" class="price-input" step="0.01" min="0" data-edit-group="sbBase" data-field="price" data-idx="0" value="${appData.sbBaseShaft.price.toFixed(2)}" /></td>
          </tr>`;
        })() : ""}
      </tbody>
    `;

    // 4. Endplate & U-Channel Pricing
    const epSizeSet = new Set([
      ...Object.keys(appData.endplatePrices.folded || {}).map(Number),
      ...Object.keys(appData.endplatePrices.flat || {}).map(Number),
      ...Object.keys(appData.endplatePrices.uChannel || {}).map(Number),
      ...ranges95.map(r => r.size),
      ...ranges75.map(r => r.size)
    ]);
    const epSizes = Array.from(epSizeSet).filter(n => !isNaN(n)).sort((a, b) => a - b);
    const epRowsHtml = [];
    epSizes.forEach(sz => {
      const r95 = ranges95.find(r => r.size === sz);
      const r75 = ranges75.find(r => r.size === sz);
      const clearParts = [];
      if (r95) clearParts.push(`95: ${r95.minClear}&ndash;${r95.maxClear}`);
      if (r75) clearParts.push(`75: ${r75.minClear}&ndash;${r75.maxClear}`);
      const clearTxt = clearParts.length ? clearParts.join(" | ") + " mm" : "From Excel lookup";
      const addEpRow = (catLabel, groupKey, item, dimTxt) => {
        if (!item) return;
        const en = item.enabled !== false;
        epRowsHtml.push(`
          <tr class="${en ? "" : "disabled-row"}">
            <td class="cb-col"><input type="checkbox" class="enable-cb" data-edit-group="${groupKey}" data-idx="${sz}" ${en ? "checked" : ""} /></td>
            <td><strong>${sz} mm</strong> ${catLabel}</td>
            <td>${clearTxt}</td>
            <td>${dimTxt}</td>
            <td><input type="text" class="text-input code-in" data-edit-group="${groupKey}" data-field="code" data-idx="${sz}" value="${escapeHtml(item.code || "")}" /></td>
            <td><input type="text" class="text-input desc-in" data-edit-group="${groupKey}" data-field="desc" data-idx="${sz}" value="${escapeHtml(item.desc || "")}" /></td>
            <td class="num"><input type="number" class="price-input" step="0.01" min="0" data-edit-group="${groupKey}" data-field="price" data-idx="${sz}" value="${(item.price || 0).toFixed(2)}" /></td>
          </tr>
        `);
      };
      const fo = appData.endplatePrices.folded && appData.endplatePrices.folded[sz];
      const fl = appData.endplatePrices.flat && appData.endplatePrices.flat[sz];
      const uc = appData.endplatePrices.uChannel && appData.endplatePrices.uChannel[sz];
      addEpRow("Folded EP (40mm)", "epFolded", fo, `${(fo && fo.thickness) || (sz >= 400 ? 4 : 3)} mm`);
      addEpRow("Flat EP (Reveal / 60mm+T)", "epFlat", fl, `${(fl && fl.thickness) || (sz >= 400 ? 4 : 3)} mm`);
      addEpRow("U-Channel (60mm)", "epU", uc, `${(uc && uc.lenMm) || (sz - 10)} mm`);
    });

    document.getElementById("endplateInspectTable").innerHTML = `
      <thead>
        <tr>
          <th class="cb-col">Avail</th>
          <th>Size &amp; Type</th>
          <th>Clear Opening Height</th>
          <th>Thick / Len</th>
          <th>Stock Code</th>
          <th>Description</th>
          <th class="num">Price (&pound;)</th>
        </tr>
      </thead>
      <tbody>${epRowsHtml.join("")}</tbody>
    `;

    // 5. Component, Curtain, Guide, Powder Coating & Fixing Prices
    editableComponents = Evo.getEditableComponentDescriptors();
    document.getElementById("componentInspectTable").innerHTML = `
      <thead><tr><th class="cb-col">Avail</th><th>Stock Code</th><th>Description</th><th>Unit</th><th class="num">Unit Price (&pound;)</th></tr></thead>
      <tbody>${editableComponents.map((c, idx) => {
        const en = c.isEnabled();
        const priceVal = c.get();
        return `
        <tr class="${en ? "" : "disabled-row"}">
          <td class="cb-col"><input type="checkbox" class="enable-cb" data-edit-group="comp" data-idx="${idx}" ${en ? "checked" : ""} /></td>
          <td><input type="text" class="text-input code-in" data-edit-group="comp" data-field="code" data-idx="${idx}" value="${escapeHtml(c.code)}" /></td>
          <td><input type="text" class="text-input desc-in" data-edit-group="comp" data-field="desc" data-idx="${idx}" value="${escapeHtml(c.desc)}" /></td>
          <td>${escapeHtml(c.unit)}</td>
          <td class="num"><input type="number" class="price-input" step="0.01" min="0" data-edit-group="comp" data-field="price" data-idx="${idx}" value="${priceVal.toFixed(priceVal < 0.1 ? 3 : 2)}" /></td>
        </tr>`;
      }).join("")}</tbody>
    `;
  }

  const lookupPanel = document.getElementById("lookupPanel");

  lookupPanel.addEventListener("change", e => {
    const cb = e.target.closest("input.enable-cb");
    if (!cb) return;
    const appData = Evo.state.appData;
    const grp = cb.dataset.editGroup;
    const idx = cb.dataset.idx;
    const en = cb.checked;

    if (grp === "pkg") {
      const p = appData.packagingRates && appData.packagingRates[parseInt(idx, 10)];
      if (p) p.enabled = en;
    } else if (grp === "axle") {
      const a = appData.axles[parseInt(idx, 10)];
      if (a) a.enabled = en;
    } else if (grp === "motor") {
      const m = appData.motors[parseInt(idx, 10)];
      if (m) m.enabled = en;
    } else if (grp === "sb") {
      const s = appData.safetyBrakes[parseInt(idx, 10)];
      if (s) s.enabled = en;
    } else if (grp === "sbShaft") {
      const sh = appData.sbShafts[parseInt(idx, 10)];
      if (sh) sh.enabled = en;
    } else if (grp === "sbBase") {
      if (appData.sbBaseShaft) appData.sbBaseShaft.enabled = en;
    } else if (grp === "epFolded") {
      const sz = parseInt(idx, 10);
      if (appData.endplatePrices.folded[sz]) appData.endplatePrices.folded[sz].enabled = en;
    } else if (grp === "epFlat") {
      const sz = parseInt(idx, 10);
      if (appData.endplatePrices.flat[sz]) appData.endplatePrices.flat[sz].enabled = en;
    } else if (grp === "epU") {
      const sz = parseInt(idx, 10);
      if (appData.endplatePrices.uChannel[sz]) appData.endplatePrices.uChannel[sz].enabled = en;
    } else if (grp === "comp") {
      const comp = editableComponents[parseInt(idx, 10)];
      if (comp) comp.setEnabled(en);
    }

    const tr = cb.closest("tr");
    if (tr) tr.classList.toggle("disabled-row", !en);
    markPricesDirty(true);
    renderMatrix();
  });

  lookupPanel.addEventListener("input", e => {
    const inp = e.target.closest("input.price-input, input.text-input");
    if (!inp) return;
    const appData = Evo.state.appData;
    const grp = inp.dataset.editGroup;
    const field = inp.dataset.field;
    const idx = inp.dataset.idx;
    const strVal = inp.value;
    const numVal = Math.max(0, parseFloat(strVal) || 0);

    if (grp === "pkg") {
      const p = appData.packagingRates && appData.packagingRates[parseInt(idx, 10)];
      if (p) {
        if (field === "code") p.code = strVal;
        else if (field === "desc") p.desc = strVal;
        else if (field === "pct") p.pct = Math.min(100, numVal);
      }
    } else if (grp === "axle") {
      const a = appData.axles[parseInt(idx, 10)];
      if (a) {
        if (field === "code") a.code = strVal;
        else if (field === "desc") a.desc = strVal;
        else if (field === "price") {
          a.barPrice = numVal;
          a.pricePerM = a.barLenM > 0 ? numVal / a.barLenM : numVal;
          const ppmEl = document.getElementById(`axle-ppm-${idx}`);
          if (ppmEl) ppmEl.textContent = a.pricePerM.toFixed(2);
        }
      }
    } else if (grp === "motor") {
      const m = appData.motors[parseInt(idx, 10)];
      if (m) {
        if (field === "code") m.code = strVal;
        else if (field === "desc") m.name = strVal;
        else if (field === "price") m.price = numVal;
      }
    } else if (grp === "sb") {
      const s = appData.safetyBrakes[parseInt(idx, 10)];
      if (s) {
        if (field === "code") s.code = strVal;
        else if (field === "desc") s.desc = strVal;
        else if (field === "price") s.price = numVal;
      }
    } else if (grp === "sbShaft") {
      const sh = appData.sbShafts[parseInt(idx, 10)];
      if (sh) {
        if (field === "code") { sh.code = strVal; sh.shaftToSuit = strVal; }
        else if (field === "desc") sh.desc = strVal;
        else if (field === "price") sh.price = numVal;
      }
    } else if (grp === "sbBase") {
      if (appData.sbBaseShaft) {
        if (field === "code") appData.sbBaseShaft.code = strVal;
        else if (field === "desc") appData.sbBaseShaft.desc = strVal;
        else if (field === "price") appData.sbBaseShaft.price = numVal;
      }
    } else if (grp === "epFolded" || grp === "epFlat" || grp === "epU") {
      const sz = parseInt(idx, 10);
      const mapKey = grp === "epFolded" ? "folded" : (grp === "epFlat" ? "flat" : "uChannel");
      const item = appData.endplatePrices[mapKey] && appData.endplatePrices[mapKey][sz];
      if (item) {
        if (field === "code") item.code = strVal;
        else if (field === "desc") item.desc = strVal;
        else if (field === "price") item.price = numVal;
      }
    } else if (grp === "comp") {
      const comp = editableComponents[parseInt(idx, 10)];
      if (comp) {
        if (field === "code") comp.setCode(strVal);
        else if (field === "desc") comp.setDesc(strVal);
        else if (field === "price") comp.set(numVal);
      }
    }

    inp.classList.add("edited");
    markPricesDirty(true);
    renderMatrix();
  });

  // =========================================================================
  // LOCAL BROWSER SAVE / RESET / EXCEL BUTTONS
  // =========================================================================
  function savePricingToBrowser() {
    try {
      const appData = Evo.state.appData;
      const payload = {
        extraPrices: appData.extraPrices,
        packagingRates: appData.packagingRates,
        axles: appData.axles,
        motors: appData.motors,
        safetyBrakes: appData.safetyBrakes,
        sbShafts: appData.sbShafts,
        sbBaseShaft: appData.sbBaseShaft,
        endplatePrices: appData.endplatePrices,
        bomRows: appData.bomRows
      };
      localStorage.setItem(C.STORAGE_KEY, JSON.stringify(payload));
      markPricesDirty(false);
      alert("Pricing edits saved in this browser. To update GitHub for all users, click 'Export to XLSX' and commit the workbook to data/Securodoor-Pricing-Lookup.xlsx.");
    } catch (err) {
      alert("Could not save to localStorage: " + err.message);
    }
  }

  function applyBrowserSavedPricingIfAny() {
    try {
      const raw = localStorage.getItem(C.STORAGE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object") return false;
      const appData = Evo.state.appData;
      if (saved.extraPrices) appData.extraPrices = Object.assign(Evo.defaultExtraPrices(), saved.extraPrices);
      if (Array.isArray(saved.packagingRates)) appData.packagingRates = saved.packagingRates;
      if (Array.isArray(saved.axles)) appData.axles = saved.axles;
      if (Array.isArray(saved.motors)) appData.motors = saved.motors;
      if (Array.isArray(saved.safetyBrakes)) appData.safetyBrakes = saved.safetyBrakes;
      if (Array.isArray(saved.sbShafts)) appData.sbShafts = saved.sbShafts;
      if (saved.sbBaseShaft) appData.sbBaseShaft = saved.sbBaseShaft;
      if (saved.endplatePrices) appData.endplatePrices = saved.endplatePrices;
      if (Array.isArray(saved.bomRows)) appData.bomRows = saved.bomRows;
      Evo.normalizeAppData(appData);
      return true;
    } catch (e) {
      return false;
    }
  }

  document.getElementById("saveBrowserBtn").addEventListener("click", savePricingToBrowser);
  document.getElementById("exportPricesXlsxBtn").addEventListener("click", Evo.exportPricesToXlsx);

  const pricesXlsxInput = document.getElementById("pricesXlsxInput");
  document.getElementById("importPricesXlsxBtn").addEventListener("click", () => pricesXlsxInput.click());
  pricesXlsxInput.addEventListener("change", e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    Evo.parseExcelFile(file, name => {
      markPricesDirty(true);
      document.getElementById("fileStatusBadge").classList.remove("missing");
      document.getElementById("fileStatusText").textContent = `Loaded: ${name}`;
      renderInspectors();
      renderMatrix();
    });
    e.target.value = "";
  });

  document.getElementById("resetPricesBtn").addEventListener("click", async () => {
    if (!confirm("Reset all pricing edits and reload defaults from the Excel & Components/Stock workbooks?")) return;
    localStorage.removeItem(C.STORAGE_KEY);
    Evo.state.appData = Evo.createDefaultPricingData();
    const autoPath = await Evo.tryAutoLoadExcel();
    const stockPath = typeof Evo.tryAutoLoadStockWorkbook === "function"
      ? await Evo.tryAutoLoadStockWorkbook()
      : null;
    markPricesDirty(false);
    document.getElementById("fileStatusBadge").classList.toggle("missing", !autoPath);
    document.getElementById("fileStatusText").textContent = autoPath
      ? `Loaded: ${autoPath}${stockPath ? " + Stock" : ""}`
      : "No Excel Workbook Loaded";
    renderInspectors();
    renderMatrix();
    if (typeof Evo.renderPartImagesManager === "function") Evo.renderPartImagesManager();
  });

  // =========================================================================
  // CSV EXPORTS, ZOOM / FIT CONTROLS & MATRIX INTERACTIONS
  // =========================================================================
  document.getElementById("exportGridBtn").addEventListener("click", () => {
    const opts = getOptions();
    const gridHeights = Evo.state.currentGridHeights || [];
    if (!Evo.state.currentGrid.length || !gridHeights.length) {
      alert("Load an Excel workbook before exporting the grid.");
      return;
    }
    const viewLabel = Evo.state.activePriceView === "net"
      ? "net-cost"
      : (Evo.state.activePriceView === "retail"
          ? "retail-price"
          : (Evo.state.activePriceView === "mfg" ? "mfg-time-cost" : "bom-cost"));
    const modeSuffix = opts.axleOnlyMode !== "none" ? `-${opts.axleOnlyMode}` : "";
    const header = ["Height \\ Width (mm)", ...C.GRID_WIDTHS];
    const rows = [header];
    Evo.state.currentGrid.forEach((row, hi) => {
      rows.push([
        gridHeights[hi],
        ...row.map(res => {
          if (!res.valid) return "---";
          if (Evo.state.activePriceView === "mfg") {
            return `${res.mfgTimeMin.toFixed(2)} min / £${res.mfgCost.toFixed(2)}`;
          }
          return res.displayPrice.toFixed(2);
        })
      ]);
    });
    Evo.downloadCSV(`roller-shutter-${opts.product}-${opts.finish}-${opts.motorType}-${viewLabel}${modeSuffix}.csv`, rows);
  });

  document.getElementById("exportSingleBomBtn").addEventListener("click", () => {
    const selectedCell = Evo.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) return;
    const res = selectedCell.result;
    const t = computeDrawerTotals();
    const opts = t.opts;
    const drawerState = Evo.state.drawerState;
    const prodId = normalizeProductId(res.product);
    const isEvo75 = isEvo75Product(prodId);
    const productLabel = res.productLabel || getProductLabel(prodId);
    const motorLabel = res.motorType === "somfy" ? "Somfy" : "NRG";
    const pcColTxt = res.powderColour === "other" ? "Other Colours" : "9016/9005/7016 Satin";
    const finishLabel = res.finish.toUpperCase() + (res.powderCoated ? ` (Powder Coated - ${pcColTxt})` : "");

    const activeStdRows = res.lines
      .filter(l => !l.omitted && !drawerState.deselectedKeys.has(l.lineKey))
      .map(l => {
        const mc = l.isPackagingLine ? t.pkgCost : l.matCost;
        const lt = l.isPackagingLine ? t.pkgCost : l.lineTotal;
        const wt = Number(l.weightKg) || 0;
        const cleanDesc = String(l.desc || "").replace(/\u2014/g, "-");
        return [l.code, cleanDesc, l.qty, l.lenMm || "", wt > 0 ? wt.toFixed(2) : "", mc.toFixed(2), l.waste.toFixed(2), lt.toFixed(2), l.wasteRule];
      });

    const activeCustomRows = drawerState.customLines
      .filter(cl => cl.enabled)
      .map(cl => {
        const lineTot = (Number(cl.qty) || 0) * (Number(cl.cost) || 0);
        const cleanDesc = String(cl.desc || "").replace(/\u2014/g, "-");
        return [cl.code, cleanDesc, cl.qty, "", "", lineTot.toFixed(2), "0.00", lineTot.toFixed(2), "No waste"];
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
      ["BOM Cost", t.bomCost.toFixed(2), `Net Cost (${opts.marginPct}% Margin)`, t.netCost.toFixed(2), `Retail Price (${opts.discountPct}% Disc)`, t.retailPrice.toFixed(2), "Total Weight (kg)", t.totalWeightKg.toFixed(2), "Mfg Time (min)", res.mfgTimeMin.toFixed(2), "Mfg Cost (£)", res.mfgCost.toFixed(2)],
      [],
      ["Stock Code", "Description", "Qty", "Length (mm)", "Weight (kg)", "Material (£)", "Waste (£)", "Total (£)", "Waste Rule"],
      ...activeStdRows,
      ...activeCustomRows,
      [],
      ["", "", "", "TOTALS", t.totalWeightKg.toFixed(2), t.matTotal.toFixed(2), t.wasteTotal.toFixed(2), t.bomCost.toFixed(2), ""],
      [],
      ["MANUFACTURING TIME BREAKDOWN", `Rate: £${res.mfgRatePerHr.toFixed(2)}/hr`],
      ["Process", "Formula", "Time (min)", "Cost (£)"],
      ...mfgCsvRows,
      ["TOTAL MFG", "", res.mfgTimeMin.toFixed(2) + " min", res.mfgCost.toFixed(2)]
    ];
    Evo.downloadCSV(`BOM-${prodId}-${res.finish}-${res.motorType}-${res.w}x${res.h}${res.isPartialBuild ? "-" + res.axleMode : ""}.csv`, rows);
  });

  const fitPageBtn = document.getElementById("fitPageBtn");
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const zoomInBtn = document.getElementById("zoomInBtn");
  const zoomResetBtn = document.getElementById("zoomResetBtn");

  if (fitPageBtn) {
    fitPageBtn.addEventListener("click", () => {
      Evo.state.fitPageActive = !Evo.state.fitPageActive;
      if (!Evo.state.fitPageActive) {
        Evo.state.tableZoom = 1;
      }
      applyTableScale();
    });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener("click", () => {
      const cur = Evo.state.tableZoom || 1;
      Evo.state.fitPageActive = false;
      Evo.state.tableZoom = Math.max(0.2, Number((cur - 0.1).toFixed(2)));
      applyTableScale();
    });
  }
  if (zoomInBtn) {
    zoomInBtn.addEventListener("click", () => {
      const cur = Evo.state.tableZoom || 1;
      Evo.state.fitPageActive = false;
      Evo.state.tableZoom = Math.min(2.0, Number((cur + 0.1).toFixed(2)));
      applyTableScale();
    });
  }
  if (zoomResetBtn) {
    zoomResetBtn.addEventListener("click", () => {
      Evo.state.fitPageActive = false;
      Evo.state.tableZoom = 1;
      applyTableScale();
    });
  }
  window.addEventListener("resize", () => { if (Evo.state.fitPageActive) applyTableScale(); });

  const customToggle = document.getElementById("customSizeToggle");
  const customBox = document.getElementById("customSizeBox");
  const runCustomBOM = () => {
    const opts = getOptions();
    if (!Evo.hasChartDataForFinish(opts.finish, opts.motorType, opts.product)) {
      alert("Please import your Excel workbook (.xlsx) with the chart and endplate lookup tabs first.");
      return;
    }

    const bounds = Evo.getCustomBounds(opts.finish, opts.motorType, opts.product);
    const rawW = parseFloat(document.getElementById("customW").value);
    const rawH = parseFloat(document.getElementById("customH").value);

    if (isNaN(rawW) || isNaN(rawH)) {
      alert("Please enter valid numeric Width and Height values in mm.");
      return;
    }

    const cw = Math.round(rawW);
    const ch = Math.round(rawH);

    if (cw < bounds.minW || cw > bounds.maxW) {
      alert(`Custom width ${cw} mm is outside the available chart range (${bounds.minW} mm – ${bounds.maxW} mm).`);
      return;
    }
    if (ch < bounds.minH || ch > bounds.maxH) {
      alert(`Custom height ${ch} mm is outside the available Endplate / Chart range (${bounds.minH} mm – ${bounds.maxH} mm).`);
      return;
    }

    document.getElementById("customW").value = cw;
    document.getElementById("customH").value = ch;
    const res = Evo.calculateBOM(cw, ch, opts);
    if (!res.valid) {
      if (res.reason === "missing_chart" || res.reason === "missing_endplates") {
        alert("Please import your Excel workbook (.xlsx) with the chart and endplate lookup tabs first.");
      } else if (res.reason === "exceeds_endplate_height") {
        alert(`Custom height ${ch} mm is outside the Endplate lookup range (${res.minClear} mm – ${res.maxClear} mm).`);
      } else {
        alert(
          `Custom size ${cw} mm × ${ch} mm is unavailable (exceeds Motor / Axle / Safety Brake chart capacity or weight limit).\n` +
          `Motor: ${res.motorName} | Axle: ${res.axleSize} | Safety Brake: ${res.sbName}`
        );
      }
      return;
    }
    document.querySelectorAll("table.matrix td.selected").forEach(el => el.classList.remove("selected"));
    openDrawer(res);
  };
  customToggle.addEventListener("change", () => {
    customBox.classList.toggle("hidden", !customToggle.checked);
    if (customToggle.checked) runCustomBOM();
  });
  document.getElementById("calcCustomBtn").addEventListener("click", runCustomBOM);
  ["customW", "customH"].forEach(id => {
    document.getElementById(id).addEventListener("keydown", e => {
      if (e.key === "Enter") runCustomBOM();
    });
  });

  document.getElementById("openPlanViewBtn").addEventListener("click", Evo.openPlanViewModal);
  const openSectionBtn = document.getElementById("openSectionViewBtn");
  if (openSectionBtn) openSectionBtn.addEventListener("click", Evo.openSectionViewModal);

  const openBomLayoutBtn = document.getElementById("openBomImageLayoutBtn");
  if (openBomLayoutBtn) {
    openBomLayoutBtn.addEventListener("click", () => {
      if (typeof Evo.openBomImageLayoutModal === "function") Evo.openBomImageLayoutModal();
    });
  }

  const closePlanModal = () => {
    document.getElementById("planModal").classList.remove("active");
    document.getElementById("planModalBody").innerHTML = "";
  };
  document.getElementById("closePlanModalBtn").addEventListener("click", closePlanModal);
  document.getElementById("planModal").addEventListener("click", e => {
    if (e.target.id === "planModal") closePlanModal();
  });
  document.getElementById("downloadSvgBtn").addEventListener("click", () => {
    const isSec = Evo.state.activeModalType === "section";
    const svg = document.getElementById(isSec ? "sectionViewSvg" : "planViewSvg");
    const selectedCell = Evo.state.selectedCell;
    if (!svg || !selectedCell) return;
    const prod = normalizeProductId(selectedCell.result && selectedCell.result.product);
    const xml = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${isSec ? "SectionView" : "PlanView"}-${prod}-${selectedCell.w}x${selectedCell.h}.svg`;
    a.click();
    URL.revokeObjectURL(url);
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

    const prodId = normalizeProductId(res.product);
    const isEvo75 = isEvo75Product(prodId);
    const productLabel = res.productLabel || getProductLabel(prodId);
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
        const wt = Number(l.weightKg) || 0;
        const rt = l.isPackagingLine ? `${l.packagingPct}% of £${t.otherMatTotal.toFixed(2)}` : l.ruleTag;
        return `
        <tr>
          <td><code>${escapeHtml(l.code || "-")}</code></td>
          <td>${escapeHtml(l.desc)}</td>
          <td class="num">${l.qty}</td>
          <td class="num">${l.lenMm ? Math.round(l.lenMm) : "-"}</td>
          <td class="num">${wt > 0 ? wt.toFixed(2) : "-"}</td>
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
        <div class="print-spec-box"><div class="k">Total Weight</div><div class="v">${t.totalWeightKg.toFixed(2)} kg</div></div>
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
            <th class="num">Wt (kg)</th>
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
            <td class="num">${t.totalWeightKg.toFixed(2)} kg</td>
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

  function handleImportedStockFile(file) {
    if (typeof Evo.parseStockFile !== "function") return;
    Evo.parseStockFile(file, name => {
      markPricesDirty(true);
      document.getElementById("fileStatusBadge").classList.remove("missing");
      const srcName = Evo.state.appData.sourceName && Evo.state.appData.sourceName !== "No Excel Workbook Loaded"
        ? Evo.state.appData.sourceName
        : "";
      document.getElementById("fileStatusText").textContent = srcName
        ? `Loaded: ${srcName} + Stock (${name})`
        : `Loaded Stock: ${name}`;
      renderInspectors();
      renderMatrix();
      if (typeof Evo.renderPartImagesManager === "function") Evo.renderPartImagesManager();
    });
  }

  function handleImportedFile(file) {
    if (typeof XLSX !== "undefined" && typeof Evo.isWarehouseStockWorkbook === "function") {
      const reader = new FileReader();
      reader.onload = function (e) {
        try {
          const wb = XLSX.read(new Uint8Array(e.target.result), { type: "array" });
          if (Evo.isWarehouseStockWorkbook(wb)) {
            if (Evo.parseStockWorkbook(wb, file.name)) {
              markPricesDirty(true);
              document.getElementById("fileStatusBadge").classList.remove("missing");
              document.getElementById("fileStatusText").textContent = `Loaded Stock: ${file.name}`;
              renderInspectors();
              renderMatrix();
              if (typeof Evo.renderPartImagesManager === "function") Evo.renderPartImagesManager();
            }
          } else {
            Evo.parseWorkbook(wb, file.name);
            markPricesDirty(true);
            document.getElementById("fileStatusBadge").classList.remove("missing");
            document.getElementById("fileStatusText").textContent = `Loaded: ${file.name}`;
            renderInspectors();
            renderMatrix();
            if (typeof Evo.renderPartImagesManager === "function") Evo.renderPartImagesManager();
          }
        } catch (err) {
          console.error(err);
          alert("Could not parse Excel workbook: " + err.message);
        }
      };
      reader.readAsArrayBuffer(file);
      return;
    }

    Evo.parseExcelFile(file, name => {
      markPricesDirty(true);
      document.getElementById("fileStatusBadge").classList.remove("missing");
      document.getElementById("fileStatusText").textContent = `Loaded: ${name}`;
      renderInspectors();
      renderMatrix();
      if (typeof Evo.renderPartImagesManager === "function") Evo.renderPartImagesManager();
    });
  }

  const excelInput = document.getElementById("excelInput");
  document.getElementById("importBtn").addEventListener("click", () => excelInput.click());
  excelInput.addEventListener("change", e => {
    if (e.target.files && e.target.files[0]) handleImportedFile(e.target.files[0]);
    e.target.value = "";
  });

  const stockExcelInput = document.getElementById("stockExcelInput");
  const importStockBtn = document.getElementById("importStockBtn");
  if (importStockBtn && stockExcelInput) {
    importStockBtn.addEventListener("click", () => stockExcelInput.click());
    stockExcelInput.addEventListener("change", e => {
      if (e.target.files && e.target.files[0]) handleImportedStockFile(e.target.files[0]);
      e.target.value = "";
    });
  }

  const dropOverlay = document.getElementById("dropOverlay");
  window.addEventListener("dragover", e => {
    e.preventDefault();
    dropOverlay.classList.add("active");
  });
  window.addEventListener("dragleave", e => { if (e.target === dropOverlay) dropOverlay.classList.remove("active"); });
  window.addEventListener("drop", e => {
    e.preventDefault();
    dropOverlay.classList.remove("active");
    if (e.dataTransfer.files && e.dataTransfer.files[0]) handleImportedFile(e.dataTransfer.files[0]);
  });

  document.querySelectorAll("#priceViewToggle .seg-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#priceViewToggle .seg-btn").forEach(b => b.classList.remove("active"));
      btn.classList.add("active");
      Evo.state.activePriceView = btn.dataset.view;
      Evo.state.activeDrawerPane = btn.dataset.view === "mfg" ? "drawerMfgPane" : "drawerBomPane";
      renderMatrix();
    });
  });

  // Mutually exclusive GALV / PLASTISOL tick boxes (Powder Coating allowed on both)
  const finishGalvEl = document.getElementById("finishGalv");
  const finishPlastisolEl = document.getElementById("finishPlastisol");
  finishGalvEl.addEventListener("change", () => {
    if (finishGalvEl.checked) {
      finishPlastisolEl.checked = false;
    } else if (!finishPlastisolEl.checked) {
      finishGalvEl.checked = true;
    }
    syncPowderCoatedAvailability();
    renderMatrix();
  });
  finishPlastisolEl.addEventListener("change", () => {
    if (finishPlastisolEl.checked) {
      finishGalvEl.checked = false;
    } else if (!finishGalvEl.checked) {
      finishGalvEl.checked = true;
    }
    syncPowderCoatedAvailability();
    renderMatrix();
  });

  const powderCoatedEl = document.getElementById("powderCoated");
  if (powderCoatedEl) {
    powderCoatedEl.addEventListener("change", () => {
      syncPowderCoatedAvailability();
      renderMatrix();
    });
  }

  ["productType", "motorType", "powderColour", "revealLeft", "revealRight", "wirelessSafetyEdge", "axleOnlyMode", "hoodOption", "hoodOnlyFilter", "marginPct", "discountPct", "mfgHourlyRate"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("change", renderMatrix);
    el.addEventListener("input", e => {
      if (e.target.type === "number") renderMatrix();
    });
  });

  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".view-panel").forEach(p => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.add("active");
      if (btn.dataset.tab === "imagesPanel" && typeof Evo.renderPartImagesManager === "function") {
        Evo.renderPartImagesManager();
      }
    });
  });

  document.getElementById("closeDrawerBtn").addEventListener("click", () => {
    document.getElementById("bomDrawer").classList.add("hidden");
    Evo.state.selectedCell = null;
    Evo.state.drawerState = { cellKey: null, deselectedKeys: new Set(), customLines: [] };
    document.querySelectorAll("table.matrix td.selected").forEach(el => el.classList.remove("selected"));
    if (Evo.state.fitPageActive) setTimeout(applyTableScale, 20);
  });

  const matrixTable = document.getElementById("matrixTable");
  const tooltip = document.getElementById("tooltip");
  let lastHoverCol = null;
  let lastHoverRow = null;

  matrixTable.addEventListener("mousemove", e => {
    const td = e.target.closest("td");
    if (!td) { tooltip.style.display = "none"; return; }
    const rIdx = parseInt(td.dataset.row, 10);
    const cIdx = parseInt(td.dataset.col, 10);
    if (isNaN(rIdx) || isNaN(cIdx)) return;

    if (lastHoverRow && lastHoverRow !== td.parentElement) lastHoverRow.classList.remove("row-hover");
    td.parentElement.classList.add("row-hover");
    lastHoverRow = td.parentElement;

    const th = matrixTable.querySelector(`thead th[data-col="${cIdx}"]`);
    if (lastHoverCol && lastHoverCol !== th) lastHoverCol.classList.remove("col-hover");
    if (th) { th.classList.add("col-hover"); lastHoverCol = th; }

    const res = Evo.state.currentGrid[rIdx][cIdx];
    if (!res.valid) {
      tooltip.innerHTML = `<div class="tt-title">${res.w} mm &times; ${res.h} mm</div>Out of Motor / Safety Brake Chart Capacity`;
    } else {
      const ep = res.endplateRes;
      const opts = getOptions();
      const prodId = normalizeProductId(res.product);
      const isEvo75 = isEvo75Product(prodId);
      const productLabel = res.productLabel || getProductLabel(prodId);
      const motorLabel = res.motorType === "somfy" ? "Somfy" : "NRG";
      const pcColTxt = res.powderColour === "other" ? "Other" : "9016/9005/7016";
      const finishLabel = res.finish.toUpperCase() + (res.powderCoated ? ` / PC (${pcColTxt})` : "");
      const modeLine = res.isPartialBuild ? `<div>Mode: <strong>${C.AXLE_MODE_LABELS[res.axleMode]}</strong></div>` : "";
      const axleLenLabel = Number.isInteger(res.axleLenMm) ? res.axleLenMm : res.axleLenMm.toFixed(1);
      const endlockTip = isEvo75
        ? (res.isEvo75Wind ? `${res.endlockQty} cast prs + ${res.windEndlockQty} wind` : `${res.endlockQty} pairs`)
        : `${res.endlockQty}+${res.spareEndlockQty}`;
      const wtTip = res.totalWeightKg > 0 ? ` &bull; Wt: ${res.totalWeightKg.toFixed(1)} kg` : "";
      const detailLines = res.isCurtainOnly
        ? `<div>Lath: <strong>${res.slatQty} slats</strong> @ ${res.curtainWidthMm} mm &bull; Endlocks: <strong>${endlockTip}</strong></div>
           <div>Incl. Bottom Rail, ${opts.wirelessSafetyEdge ? "Wireless Safety Edge" : (isEvo75 ? "No Rubber" : "Weather Seal")}, Rivets, Rocker Switch &amp; Steel Packaging %</div>`
        : `<div>Motor (${motorLabel}): <strong>${escapeHtml(res.motorName)}</strong> &bull; SB: <strong>${escapeHtml(res.includeSafetyBrake ? res.sbName : "Excluded")}</strong></div>
           <div>Axle: <strong>${escapeHtml(res.axleSize)}</strong> @ ${axleLenLabel} mm ${!isEvo75 && res.has4InchBarrel ? "(4\" collars)" : "(no collars)"}</div>
           <div>${res.includeEndplates ? `EP: <strong>${ep.size}mm</strong> (L:${ep.left.offsetMm}/${ep.left.style}, R:${ep.right.offsetMm}/${ep.right.style})` : "Endplates: <strong>Excluded</strong>"}${!res.isAxleOnly ? ` &bull; Lath: <strong>${res.slatQty} slats</strong> @ ${res.curtainWidthMm} mm` : ""}</div>`;
      tooltip.innerHTML = `
        <div class="tt-title">${escapeHtml(productLabel)} • C/O: ${res.w} &times; ${res.h} mm (${finishLabel} &bull; O/All EP: ${res.overallEndplatesMm} &times; ${res.overallHeightMm})</div>
        ${modeLine}
        <div class="tt-price">
          BOM: ${fmtGBP(res.bomCost, false)} &bull; Net: ${fmtGBP(res.netCost, false)} &bull; Retail: ${fmtGBP(res.retailPrice, false)}${wtTip}
        </div>
        <div style="color:#c4b5fd;font-family:var(--mono);font-size:11.5px;margin-bottom:4px;">
          Mfg: ${res.mfgTimeMin.toFixed(1)} min (${res.mfgHours.toFixed(2)}h) &bull; ${fmtGBP(res.mfgCost, false)}
        </div>
        ${detailLines}
      `;
    }
    tooltip.style.display = "block";
    tooltip.style.left = Math.min(window.innerWidth - 350, e.clientX + 14) + "px";
    tooltip.style.top = Math.min(window.innerHeight - 190, e.clientY + 14) + "px";
  });

  matrixTable.addEventListener("mouseleave", () => {
    tooltip.style.display = "none";
    if (lastHoverRow) lastHoverRow.classList.remove("row-hover");
    if (lastHoverCol) lastHoverCol.classList.remove("col-hover");
  });

  matrixTable.addEventListener("click", e => {
    const td = e.target.closest("td");
    if (!td) return;
    const rIdx = parseInt(td.dataset.row, 10);
    const cIdx = parseInt(td.dataset.col, 10);
    const res = Evo.state.currentGrid[rIdx]?.[cIdx];
    if (!res || !res.valid) return;

    document.querySelectorAll("table.matrix td.selected").forEach(el => el.classList.remove("selected"));
    td.classList.add("selected");
    openDrawer(res);
  });

  Evo.refreshUiAfterImageChange = function () {
    renderInspectors();
    if (Evo.state.selectedCell && Evo.state.selectedCell.result) {
      openDrawer(Evo.state.selectedCell.result);
    }
  };

  // =========================================================================
  // STARTUP: AUTO-FETCH EXCEL, COMPONENTS/STOCK, PART IMAGES & LOCAL OVERRIDES
  // =========================================================================
  async function initApp() {
    const badge = document.getElementById("fileStatusBadge");
    const statusText = document.getElementById("fileStatusText");

    const loadedPath = await Evo.tryAutoLoadExcel();
    const stockPath = typeof Evo.tryAutoLoadStockWorkbook === "function"
      ? await Evo.tryAutoLoadStockWorkbook()
      : null;
    if (typeof Evo.loadPartImagesMap === "function") {
      await Evo.loadPartImagesMap();
    }
    const hasLocal = applyBrowserSavedPricingIfAny();

    if (loadedPath) {
      badge.classList.remove("missing");
      statusText.textContent = `Loaded: ${loadedPath}` +
        (stockPath ? ` + Stock` : "") +
        (hasLocal ? ` (+ Browser Edits)` : "");
    } else {
      badge.classList.add("missing");
      statusText.textContent = stockPath
        ? `Stock: ${stockPath} (Import Charts .xlsx)`
        : "No Excel Workbook Loaded (Import .xlsx)";
    }

    syncPowderCoatedAvailability();
    renderInspectors();
    renderMatrix();
    if (typeof Evo.renderPartImagesManager === "function") {
      Evo.renderPartImagesManager();
    }
  }

  initApp();
})(window);