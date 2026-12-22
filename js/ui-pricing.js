(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const norm = Evo.norm;
  const escapeHtml = Evo.escapeHtml;

  let editableComponents = [];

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
      table.innerHTML = `<tbody><tr><td style="color:var(--text-muted);padding:10px;">No <code>Warehouse_Stock.xlsx</code> loaded yet &mdash; click <strong>Import Stock (.xlsx)</strong> in the header or place <code>data/Warehouse_Stock.xlsx</code> in your repository.</td></tr></tbody>`;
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
          return `
            <tr>
              <td><code><strong>${escapeHtml(r.code)}</strong></code></td>
              <td>${escapeHtml(r.desc)}</td>
              <td>${escapeHtml(r.group || "-")}</td>
              <td><span class="pill ${pillClass}">${escapeHtml(r.status)}</span></td>
              <td class="num">${Number(r.oldCost || 0).toFixed(r.oldCost < 0.1 ? 4 : 2)}</td>
              <td class="num"><strong>${Number(r.newCost || 0).toFixed(r.newCost < 0.1 ? 4 : 2)}</strong></td>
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

  Evo.renderInspectors = renderInspectors;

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
    Evo.markPricesDirty(true);
    Evo.renderMatrix();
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
    Evo.markPricesDirty(true);
    Evo.renderMatrix();
  });

  // =========================================================================
  // LOCAL BROWSER SAVE / RESET / EXCEL BUTTONS
  // =========================================================================
  function savePricingToBrowser() {
    const C = Evo.CONSTANTS;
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
      Evo.markPricesDirty(false);
      alert("Pricing edits saved in this browser. To update GitHub for all users, click 'Export to XLSX' and commit the workbook to data/Securodoor-Pricing-Lookup.xlsx.");
    } catch (err) {
      alert("Could not save to localStorage: " + err.message);
    }
  }

  function applyBrowserSavedPricingIfAny() {
    const C = Evo.CONSTANTS;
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

  Evo.applyBrowserSavedPricingIfAny = applyBrowserSavedPricingIfAny;

  document.getElementById("saveBrowserBtn").addEventListener("click", savePricingToBrowser);
  document.getElementById("exportPricesXlsxBtn").addEventListener("click", Evo.exportPricesToXlsx);

  const pricesXlsxInput = document.getElementById("pricesXlsxInput");
  document.getElementById("importPricesXlsxBtn").addEventListener("click", () => pricesXlsxInput.click());
  pricesXlsxInput.addEventListener("change", e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    Evo.parseExcelFile(file, name => {
      Evo.markPricesDirty(true);
      document.getElementById("fileStatusBadge").classList.remove("missing");
      document.getElementById("fileStatusText").textContent = `Loaded: ${name}`;
      renderInspectors();
      Evo.renderMatrix();
    });
    e.target.value = "";
  });

  document.getElementById("resetPricesBtn").addEventListener("click", async () => {
    const C = Evo.CONSTANTS;
    if (!confirm("Reset all pricing edits and reload defaults from the Excel & Warehouse_Stock workbooks?")) return;
    localStorage.removeItem(C.STORAGE_KEY);
    Evo.state.appData = Evo.createDefaultPricingData();
    const autoPath = await Evo.tryAutoLoadExcel();
    const stockPath = typeof Evo.tryAutoLoadStockWorkbook === "function"
      ? await Evo.tryAutoLoadStockWorkbook()
      : null;
    Evo.markPricesDirty(false);
    document.getElementById("fileStatusBadge").classList.toggle("missing", !autoPath);
    document.getElementById("fileStatusText").textContent = autoPath
      ? `Loaded: ${autoPath}${stockPath ? " + Stock" : ""}`
      : "No Excel Workbook Loaded";
    renderInspectors();
    Evo.renderMatrix();
    if (typeof Evo.renderPartImagesManager === "function") Evo.renderPartImagesManager();
  });
})(window);