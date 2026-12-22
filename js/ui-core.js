(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const C = Evo.CONSTANTS;
  const norm = Evo.norm;
  const fmtGBP = Evo.fmtGBP;
  const escapeHtml = Evo.escapeHtml;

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
        Evo.openDrawer(updated);
      } else {
        document.getElementById("bomDrawer").classList.add("hidden");
        Evo.state.selectedCell = null;
      }
    }
  }

  // Expose shared helpers for ui-drawer.js and ui-pricing.js
  Evo.normalizeProductId = normalizeProductId;
  Evo.isEvo75Product = isEvo75Product;
  Evo.getProductLabel = getProductLabel;
  Evo.markPricesDirty = markPricesDirty;
  Evo.getOptions = getOptions;
  Evo.applyTableScale = applyTableScale;
  Evo.renderMatrix = renderMatrix;

  // =========================================================================
  // GRID CSV EXPORT, ZOOM / FIT CONTROLS & MATRIX INTERACTIONS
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
    Evo.openDrawer(res);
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
      Evo.renderInspectors();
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
              Evo.renderInspectors();
              renderMatrix();
              if (typeof Evo.renderPartImagesManager === "function") Evo.renderPartImagesManager();
            }
          } else {
            Evo.parseWorkbook(wb, file.name);
            markPricesDirty(true);
            document.getElementById("fileStatusBadge").classList.remove("missing");
            document.getElementById("fileStatusText").textContent = `Loaded: ${file.name}`;
            Evo.renderInspectors();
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
      Evo.renderInspectors();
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
          BOM: ${fmtGBP(res.bomCost, false)} &bull; Net: ${fmtGBP(res.netCost, false)} &bull; Retail: ${fmtGBP(res.retailPrice, false)}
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
    Evo.openDrawer(res);
  });

  Evo.refreshUiAfterImageChange = function () {
    Evo.renderInspectors();
    if (Evo.state.selectedCell && Evo.state.selectedCell.result) {
      Evo.openDrawer(Evo.state.selectedCell.result);
    }
  };

  // =========================================================================
  // STARTUP: AUTO-FETCH EXCEL, WAREHOUSE_STOCK, PART IMAGES & LOCAL OVERRIDES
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
    const hasLocal = Evo.applyBrowserSavedPricingIfAny();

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
    Evo.renderInspectors();
    renderMatrix();
    if (typeof Evo.renderPartImagesManager === "function") {
      Evo.renderPartImagesManager();
    }
  }

  initApp();
})(window);