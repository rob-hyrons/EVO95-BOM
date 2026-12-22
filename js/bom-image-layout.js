(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const escapeHtml = Evo.escapeHtml;

  function buildElevationLayoutSvg(res) {
    const isEvo75 = res.product === "evo75_22g" || res.product === "evo75_20g" || res.product === "evo75";
    const productLabel = res.productLabel || (isEvo75 ? "Evo 75" : "Evo 95");
    const epSize = res.endplateRes ? res.endplateRes.size : 300;
    const hasHood = !!res.hoodRes;

    const boxY = 14;
    const boxH = 84;
    const doorX = 20;
    const doorW = 248;
    const guideW = isEvo75 ? 20 : 24;
    const guideTopY = boxY + boxH; // 98
    const guideH = 288;
    const bottomY = guideTopY + guideH; // 386
    const curtainX = doorX + guideW;
    const curtainW = doorW - guideW * 2;
    const bottomBarH = isEvo75 ? 9 : 11;
    const slatsAreaH = guideH - bottomBarH - 2;

    const numSlats = isEvo75 ? 17 : 13;
    const slatStep = slatsAreaH / numSlats;
    let slatsHtml = "";
    for (let i = 0; i < numSlats; i++) {
      const sy = guideTopY + i * slatStep;
      slatsHtml += `<rect x="${curtainX}" y="${sy.toFixed(1)}" width="${curtainW}" height="${slatStep.toFixed(1)}" fill="#84888e" stroke="#27272a" stroke-width="0.9"/>`;
    }

    const headFill = hasHood ? "#fef08a" : "#fef9c3";
    const headDash = hasHood ? "" : 'stroke-dasharray="4,3"';

    const revealLeftSvg = res.endplateRes && res.endplateRes.left && res.endplateRes.left.isRevealSide
      ? `<rect x="${doorX - 5}" y="${boxY}" width="5" height="${boxH + guideH}" fill="#dbeafe" stroke="#1d4ed8" stroke-width="0.9"/>`
      : "";
    const revealRightSvg = res.endplateRes && res.endplateRes.right && res.endplateRes.right.isRevealSide
      ? `<rect x="${doorX + doorW}" y="${boxY}" width="5" height="${boxH + guideH}" fill="#dbeafe" stroke="#1d4ed8" stroke-width="0.9"/>`
      : "";

    const stopsSvg = isEvo75
      ? `<rect x="${doorX + 2}" y="${guideTopY + 4}" width="${guideW - 4}" height="8" fill="#64748b" stroke="#0f172a" stroke-width="0.7"/>
         <rect x="${doorX + doorW - guideW + 2}" y="${guideTopY + 4}" width="${guideW - 4}" height="8" fill="#64748b" stroke="#0f172a" stroke-width="0.7"/>`
      : "";

    const hangMm = res.hangDownMm !== undefined ? res.hangDownMm : (isEvo75 ? 50 : 100);
    const bellMm = res.guideBellingMm !== undefined ? res.guideBellingMm : (isEvo75 ? 50 : 30);
    const guideCutMm = (res.effectiveH || (res.h + hangMm)) + bellMm;

    return `
      <svg viewBox="0 0 315 415" width="100%" style="max-width:315px;height:auto;font-family:Inter,Arial,sans-serif;" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="calloutYellow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill="#ca8a04"/>
          </marker>
          <marker id="calloutGrey" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill="#475569"/>
          </marker>
          <marker id="calloutBlue" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 9 5 L 0 9 z" fill="#0284c7"/>
          </marker>
        </defs>

        ${revealLeftSvg}
        ${revealRightSvg}

        <!-- TOP: Axle, Motor, Safety Brake & Optional Hood -->
        <rect x="${doorX}" y="${boxY}" width="${doorW}" height="${boxH}" fill="${headFill}" stroke="#334155" stroke-width="1" ${headDash}/>
        <rect x="${doorX}" y="${boxY}" width="6" height="${boxH}" fill="#e2e8f0" stroke="#334155" stroke-width="0.9"/>
        <rect x="${doorX + doorW - 6}" y="${boxY}" width="6" height="${boxH}" fill="#e2e8f0" stroke="#334155" stroke-width="0.9"/>
        <!-- Mounting Plates -->
        <rect x="${doorX + 6}" y="${boxY + 21}" width="6" height="40" fill="#cbd5e1" stroke="#334155" stroke-width="0.9"/>
        <rect x="${doorX + doorW - 12}" y="${boxY + 21}" width="6" height="40" fill="#cbd5e1" stroke="#334155" stroke-width="0.9"/>
        <!-- Horizontal Axle, Left Motor & Right Safety Brake -->
        <rect x="${doorX + 12}" y="${boxY + 29}" width="${doorW - 24}" height="24" fill="#f8fafc" stroke="#334155" stroke-width="1.1"/>
        <rect x="${doorX + 12}" y="${boxY + 31}" width="96" height="20" fill="#cbd5e1" stroke="#334155" stroke-width="1" stroke-dasharray="3,2"/>
        <rect x="${doorX + doorW - 34}" y="${boxY + 27}" width="22" height="28" fill="#fde047" stroke="#854d0e" stroke-width="1"/>

        <!-- MIDDLE: Slatted Curtain & Bottom Rail -->
        ${slatsHtml}
        <rect x="${curtainX + 1}" y="${bottomY - bottomBarH}" width="${curtainW - 2}" height="${bottomBarH}" fill="#09090b"/>

        <!-- LEFT & RIGHT: Guides, Angles, Endplates & Channel Stops -->
        <rect x="${doorX}" y="${guideTopY}" width="${guideW}" height="${guideH}" fill="#e0f2fe" stroke="#334155" stroke-width="1"/>
        <rect x="${doorX + doorW - guideW}" y="${guideTopY}" width="${guideW}" height="${guideH}" fill="#e0f2fe" stroke="#334155" stroke-width="1"/>
        <line x1="${doorX + 6}" y1="${guideTopY}" x2="${doorX + 6}" y2="${bottomY}" stroke="#0284c7" stroke-width="0.9" stroke-dasharray="4,3"/>
        <line x1="${doorX + doorW - 6}" y1="${guideTopY}" x2="${doorX + doorW - 6}" y2="${bottomY}" stroke="#0284c7" stroke-width="0.9" stroke-dasharray="4,3"/>
        ${stopsSvg}

        <!-- CALLOUT 1: Yellow (Axle, Motor & Hood) -->
        <circle cx="${doorX + doorW - 20}" cy="${boxY + 41}" r="4.5" fill="#eab308" stroke="#ffffff" stroke-width="1.5"/>
        <line x1="${doorX + doorW - 16}" y1="${boxY + 41}" x2="306" y2="${boxY + 41}" stroke="#ca8a04" stroke-width="2" marker-end="url(#calloutYellow)"/>

        <!-- CALLOUT 2: Grey (Curtain, Bottom Rail & Endlocks) -->
        <circle cx="${curtainX + curtainW - 35}" cy="${guideTopY + 125}" r="4.5" fill="#475569" stroke="#ffffff" stroke-width="1.5"/>
        <line x1="${curtainX + curtainW - 31}" y1="${guideTopY + 125}" x2="306" y2="${guideTopY + 125}" stroke="#475569" stroke-width="2" marker-end="url(#calloutGrey)"/>

        <!-- CALLOUT 3: Blue (Guides, Angles, Endplates & Channel Stops) -->
        <circle cx="${doorX + doorW - 9}" cy="${guideTopY + 235}" r="4.5" fill="#0284c7" stroke="#ffffff" stroke-width="1.5"/>
        <line x1="${doorX + doorW - 5}" y1="${guideTopY + 235}" x2="306" y2="${guideTopY + 235}" stroke="#0284c7" stroke-width="2" marker-end="url(#calloutBlue)"/>

        <!-- Diagram Caption -->
        <text x="${doorX + doorW / 2}" y="405" text-anchor="middle" font-size="10" font-weight="600" fill="#475569">
          ${escapeHtml(productLabel)}: ${res.w} &times; ${res.h} mm C/O &bull; EP: ${epSize} mm &bull; Guide: ${guideCutMm} mm
        </text>
      </svg>
    `;
  }

  function classifyBomItems(res) {
    const drawerState = Evo.state.drawerState;
    const zones = {
      axle: [],
      curtain: [],
      guide: [],
      accessories: []
    };

    const epCount = (res.includeEndplates !== false && res.endplateRes)
      ? (((res.endplateRes.left && res.endplateRes.left.enabled) ? 1 : 0) +
         ((res.endplateRes.right && res.endplateRes.right.enabled) ? 1 : 0))
      : 0;

    (res.lines || []).forEach(l => {
      if (l.omitted || drawerState.deselectedKeys.has(l.lineKey)) return;

      const rawCode = String(l.code || "").trim().toUpperCase();
      const codeU = rawCode.includes("+") ? rawCode.split("+")[0].trim() : rawCode;
      const descL = String(l.desc || "").toLowerCase();

      // Split WI263WS (M8 Serrated Flange Nut): 4 per endplate -> guide zone; remainder -> axle zone
      if (codeU === "WI263WS") {
        const totalQty = Number(l.qty) || 0;
        const totalWt = Number(l.weightKg) || 0;
        const epNutQty = Math.min(totalQty, epCount * 4);
        const axleNutQty = Math.max(0, totalQty - epNutQty);
        if (epNutQty > 0) {
          zones.guide.push(Object.assign({}, l, {
            qty: epNutQty,
            weightKg: totalQty > 0 ? totalWt * (epNutQty / totalQty) : 0,
            desc: `${l.desc} (End Plate Fixings)`
          }));
        }
        if (axleNutQty > 0) {
          zones.axle.push(Object.assign({}, l, {
            qty: axleNutQty,
            weightKg: totalQty > 0 ? totalWt * (axleNutQty / totalQty) : 0,
            desc: `${l.desc} (Mounting Plate Fixings)`
          }));
        }
        return;
      }

      const isPowderLine = descL.startsWith("powder coating");
      const isGuideSidePc = isPowderLine && (descL.includes("guide") || descL.includes("angle") || descL.includes("end plate"));
      const isCurtainSidePc = isPowderLine && (descL.includes("curtain") || descL.includes("bottom"));
      const isAxleSidePc = isPowderLine && (descL.includes("hood") || descL.includes("fascia"));

      // Guides, Angles, Endplates & Channel Stops zone
      if (
        codeU === "SG124P1" ||
        codeU.startsWith("BX") ||
        descL.startsWith("end plate") ||
        /^CS57[0-4]/.test(codeU) ||
        descL.includes("u-channel") ||
        codeU === "CS954S0" || codeU === "CS502S4" || codeU === "CS6-0S0" ||
        codeU === "CS955B0" ||
        codeU === "CS410S4" || codeU === "CS402S4" || codeU === "CS604S1" ||
        codeU === "CS150S1" ||
        codeU === "PC-GUIDES" ||
        isGuideSidePc
      ) {
        zones.guide.push(l);
      } else if (
        // Axle, Motor & Hood zone (incl. Small/Large Mounting Plates & their fixings)
        codeU.startsWith("AX") ||
        codeU.startsWith("SD") ||
        (codeU.startsWith("MT") && codeU !== "MT162M1") ||
        codeU === "CS575S1" || codeU === "CS575S0" ||
        codeU === "CS952S1" ||
        codeU === "CS600A0" ||
        /^CS96\d|^CS97\d|^CS905/.test(codeU) ||
        codeU === "WI054WS" || codeU === "WI057WS" || codeU === "WI056WS" ||
        codeU === "WI065WS" || codeU === "WI090WS" ||
        codeU === "WI166WS" ||
        descL.startsWith("axle:") ||
        descL.startsWith("motor:") ||
        descL.startsWith("safety brake:") ||
        descL.startsWith("sb shaft") ||
        descL.startsWith("sb disc") ||
        descL.startsWith("hood sheet:") ||
        isAxleSidePc
      ) {
        zones.axle.push(l);
      } else if (
        // Curtain, Bottom Rail & Endlocks zone
        codeU === "CS950S1" || codeU === "CS950P1" ||
        codeU === "CS100S0" || codeU === "CS190SO" || codeU === "CS100P0" ||
        codeU === "CS953S0" || codeU === "CS301S0" ||
        codeU === "CS100RR" || codeU === "BS760B0" || codeU === "CS917S1" || codeU === "MT162M1" ||
        codeU === "CS958E0" || codeU === "CS200NM" || codeU === "CS21010" || codeU === "CS24010" ||
        codeU === "WI227WS" || codeU === "WI148WS" ||
        codeU === "PC-CURTAIN" || codeU === "PC-BOTTOM" ||
        isCurtainSidePc
      ) {
        zones.curtain.push(l);
      } else {
        zones.accessories.push(l);
      }
    });

    (drawerState.customLines || []).forEach(cl => {
      if (!cl.enabled) return;
      zones.accessories.push({
        code: cl.code || "CUSTOM",
        desc: cl.desc || "Custom Item",
        qty: cl.qty,
        lenMm: 0,
        weightKg: 0
      });
    });

    return zones;
  }

  function renderZoneCardHtml(title, cssClass, items, imagesOnly) {
    const filtered = imagesOnly
      ? items.filter(it => {
          const c = String(it.code || "").split("+")[0].trim();
          return Evo.hasPartImage && Evo.hasPartImage(c);
        })
      : items;

    const zoneWeightKg = filtered.reduce((sum, it) => sum + (Number(it.weightKg) || 0), 0);
    const weightBadge = zoneWeightKg > 0 ? `${zoneWeightKg.toFixed(2)} kg &bull; ` : "";

    const tilesHtml = filtered.length
      ? filtered.map(it => {
          const rawCode = String(it.code || "").trim();
          const lookupCode = rawCode.includes("+") ? rawCode.split("+")[0].trim() : rawCode;
          const imgSrc = Evo.getPartImageSrc ? Evo.getPartImageSrc(lookupCode) : "";
          const lenText = it.lenMm ? ` • ${Math.round(it.lenMm)}mm` : "";
          const wtVal = Number(it.weightKg) || 0;
          const wtText = wtVal > 0 ? ` • ${wtVal.toFixed(2)}kg` : "";
          const mediaHtml = imgSrc
            ? `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(lookupCode)}" />`
            : `<span class="zone-part-noimg">No Image</span>`;

          return `
            <button type="button" class="zone-part-tile" data-part-code="${escapeHtml(lookupCode)}" title="${escapeHtml(rawCode)} — ${escapeHtml(it.desc)}">
              <div class="zone-part-img-box">${mediaHtml}</div>
              <div class="zone-part-code">${escapeHtml(rawCode || "-")}</div>
              <div class="zone-part-meta">Qty ${it.qty}${lenText}${wtText}<br>${escapeHtml(it.desc)}</div>
            </button>
          `;
        }).join("")
      : `<div style="padding:12px;font-size:11.5px;color:var(--text-muted);">${imagesOnly ? "No items with uploaded images in this section yet." : "No active items in this section."}</div>`;

    return `
      <div class="zone-card ${cssClass}">
        <div class="zone-card-head">
          <span>${escapeHtml(title)}</span>
          <span style="font-size:11px;font-family:var(--mono);">${weightBadge}${filtered.length} item${filtered.length === 1 ? "" : "s"}</span>
        </div>
        <div class="zone-items-grid">
          ${tilesHtml}
        </div>
      </div>
    `;
  }

  function buildBomLayoutContentHtml(res, imagesOnly) {
    const zones = classifyBomItems(res);
    return `
      <div class="bom-layout-wrap">
        <div class="bom-layout-top">
          <div class="bom-layout-diagram-col">
            ${buildElevationLayoutSvg(res)}
          </div>
          <div class="bom-layout-zones-col">
            ${renderZoneCardHtml("Axle, Motor & Hood", "zone-axle", zones.axle, imagesOnly)}
            ${renderZoneCardHtml("Curtain, Bottom Rail & Endlocks", "zone-curtain", zones.curtain, imagesOnly)}
            ${renderZoneCardHtml("Guides, Angles, Endplates & Channel Stops", "zone-guide", zones.guide, imagesOnly)}
          </div>
        </div>
        ${renderZoneCardHtml("Accessories & Fixings", "zone-accessories", zones.accessories, imagesOnly)}
      </div>
    `;
  }

  function renderBomImageLayoutBody() {
    const selectedCell = Evo.state.selectedCell;
    if (!selectedCell || !selectedCell.result) return;
    const res = selectedCell.result;
    const imagesOnlyEl = document.getElementById("bomLayoutImagesOnlyToggle");
    const imagesOnly = !!(imagesOnlyEl && imagesOnlyEl.checked);
    const productLabel = res.productLabel || "Evo 95";
    const totalWt = Number(res.totalWeightKg) || 0;
    const wtTxt = totalWt > 0 ? ` • Total Weight: ${totalWt.toFixed(2)} kg` : "";

    document.getElementById("bomLayoutModalTitle").textContent =
      `${productLabel} — BOM Image Layout (C/O: ${res.w} × ${res.h} mm • O/All EP: ${res.overallEndplatesMm} × ${res.overallHeightMm} mm${wtTxt})`;
    document.getElementById("bomLayoutModalBody").innerHTML = buildBomLayoutContentHtml(res, imagesOnly);
  }

  Evo.openBomImageLayoutModal = function () {
    const selectedCell = Evo.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) {
      alert("Select a cell or calculate a custom size BOM first.");
      return;
    }
    renderBomImageLayoutBody();
    document.getElementById("bomLayoutModal").classList.add("active");
  };

  // Wire up modal controls
  const layoutModal = document.getElementById("bomLayoutModal");
  const closeLayoutModal = () => {
    if (layoutModal) layoutModal.classList.remove("active");
    const body = document.getElementById("bomLayoutModalBody");
    if (body) body.innerHTML = "";
  };

  const closeBtn = document.getElementById("closeBomLayoutModalBtn");
  if (closeBtn) closeBtn.addEventListener("click", closeLayoutModal);

  if (layoutModal) {
    layoutModal.addEventListener("click", e => {
      if (e.target.id === "bomLayoutModal") closeLayoutModal();
    });
    layoutModal.addEventListener("click", e => {
      const tile = e.target.closest("button[data-part-code]");
      if (tile && typeof Evo.openPartImageModal === "function") {
        Evo.openPartImageModal(tile.dataset.partCode);
      }
    });
  }

  const imagesOnlyToggle = document.getElementById("bomLayoutImagesOnlyToggle");
  if (imagesOnlyToggle) {
    imagesOnlyToggle.addEventListener("change", renderBomImageLayoutBody);
  }

  const printLayoutBtn = document.getElementById("printBomLayoutBtn");
  if (printLayoutBtn) {
    printLayoutBtn.addEventListener("click", () => {
      const selectedCell = Evo.state.selectedCell;
      if (!selectedCell || !selectedCell.result) return;
      const res = selectedCell.result;
      const imagesOnly = !!(imagesOnlyToggle && imagesOnlyToggle.checked);
      const printSheet = document.getElementById("printSheet");
      if (!printSheet) return;
      const productLabel = res.productLabel || "Evo 95";
      const totalWt = Number(res.totalWeightKg) || 0;
      const wtSub = totalWt > 0 ? ` &bull; Total Weight: <strong>${totalWt.toFixed(2)} kg</strong>` : "";

      closeLayoutModal();

      printSheet.innerHTML = `
        <div class="print-header">
          <div>
            <h1>Securodoor ${escapeHtml(productLabel)} — BOM Visual Image Layout</h1>
            <div class="print-sub">
              Clear Opening: <strong>${res.w} &times; ${res.h} mm</strong> &bull;
              Overall EP: <strong>${res.overallEndplatesMm} &times; ${res.overallHeightMm} mm</strong> &bull;
              Finish: <strong>${escapeHtml(res.finish.toUpperCase())}</strong> &bull;
              Motor: <strong>${escapeHtml(res.motorName)}</strong>${wtSub}
            </div>
          </div>
          <div class="print-meta-right">
            <div>Printed: ${escapeHtml(new Date().toLocaleDateString("en-GB"))}</div>
          </div>
        </div>
        ${buildBomLayoutContentHtml(res, imagesOnly)}
      `;

      const prevTitle = document.title;
      document.title = `BOM-Image-Layout-${res.product || "evo95"}-${res.w}x${res.h}`;
      window.addEventListener("afterprint", () => {
        document.title = prevTitle;
        printSheet.innerHTML = "";
      }, { once: true });
      window.print();
    });
  }
})(window);