(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const norm = Evo.norm;
  const num = Evo.num;
  const parseBool = Evo.parseBool;

  function findSheetEntry(wb, candidates) {
    const names = wb.SheetNames || [];
    for (const cand of candidates) {
      const target = cand.trim().toLowerCase();
      const found = names.find(n => n.trim().toLowerCase() === target);
      if (found) return { name: found, sheet: wb.Sheets[found] };
    }
    return null;
  }

  function parseChartSheet(ws) {
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    let activeWidths = [];
    let activeColIndices = [];
    let lastSectionKey = null;
    const datasets = {
      nrgMotor:   { widths: [], heights: [], rows: [] },
      somfyMotor: { widths: [], heights: [], rows: [] },
      axle:       { widths: [], heights: [], rows: [] },
      sb:         { widths: [], heights: [], rows: [] },
      torque:     { widths: [], heights: [], rows: [] }
    };

    for (let i = 0; i < aoa.length; i++) {
      const r = aoa[i];
      if (!r || !r.length) {
        lastSectionKey = null;
        continue;
      }

      const colA = String(r[0] || "").trim();
      const colAL = colA.toLowerCase();
      const colBStr = String(r[1] || "").trim();
      const colBL = colBStr.toLowerCase();

      if (!colA && !colBStr) {
        lastSectionKey = null;
        continue;
      }

      const colBIsNum = !isNaN(parseInt(colBStr, 10)) && /^\d+$/.test(colBStr);
      const looksLikeHeightHeader = colBL.includes("height") ||
        (!colBIsNum && typeof r[2] === "number" && r[2] >= 500 && typeof r[3] === "number" && r[3] >= 500);

      if (looksLikeHeightHeader) {
        const wList = [];
        const cList = [];
        for (let c = 2; c < r.length; c++) {
          const wVal = parseInt(r[c], 10);
          if (!isNaN(wVal) && wVal >= 500 && wVal <= 15000) {
            wList.push(wVal);
            cList.push(c);
          }
        }
        if (wList.length >= 3) {
          activeWidths = wList;
          activeColIndices = cList;
          lastSectionKey = null;
          continue;
        }
      }

      const hVal = parseInt(colBStr, 10);
      if (!isNaN(hVal) && hVal >= 500 && hVal <= 15000 && activeColIndices.length > 0) {
        let key = null;
        if (colAL === "somfy motor" || colAL.includes("somfy")) {
          key = "somfyMotor";
        } else if (colAL === "nrg motor" || colAL === "motor" || (colAL.includes("nrg") && colAL.includes("motor"))) {
          key = "nrgMotor";
        } else if (colAL.includes("motor") && !colAL.includes("chart")) {
          key = "nrgMotor";
        } else if (colAL === "axle" || colAL.includes("axle")) {
          key = "axle";
        } else if (colAL === "sb" || colAL === "safety brake" || colAL.includes("safety")) {
          key = "sb";
        } else if (colAL === "torque" || colAL.includes("torque")) {
          key = "torque";
        } else if (!colA && lastSectionKey) {
          key = lastSectionKey;
        }

        if (key) {
          lastSectionKey = key;
          const ds = datasets[key];
          if (!ds.widths.length) ds.widths = activeWidths.slice();
          ds.heights.push(hVal);
          ds.rows.push(activeColIndices.map(c => {
            const v = r[c];
            return key === "torque" ? num(v) : String(v === undefined || v === null ? "" : v).trim();
          }));
        }
      }
    }

    // Fallback for legacy "MOTOR CHART: Ellard" format without Column A labels
    if (!datasets.nrgMotor.rows.length) {
      const extractLegacy = (titlePrefix) => {
        const titleIdx = aoa.findIndex(r => norm(r[1]).startsWith(norm(titlePrefix)));
        if (titleIdx < 0) return null;
        const headRow = aoa[titleIdx + 1];
        if (!headRow) return null;
        const widths = [];
        const colIndices = [];
        for (let c = 2; c < headRow.length; c++) {
          const wVal = parseInt(headRow[c], 10);
          if (!isNaN(wVal) && wVal >= 500) {
            widths.push(wVal);
            colIndices.push(c);
          }
        }
        const heights = [];
        const rows = [];
        for (let i = titleIdx + 2; i < aoa.length; i++) {
          const r = aoa[i];
          const hVal = parseInt(r[1], 10);
          if (isNaN(hVal) || hVal < 500) break;
          heights.push(hVal);
          rows.push(colIndices.map(c => String(r[c] || "").trim()));
        }
        return { widths, heights, rows };
      };

      const m = extractLegacy("MOTOR CHART: Ellard");
      const a = extractLegacy("REFERENCE: AXLE SELECTION");
      const s = extractLegacy("REFERENCE: RECOMMENDED SAFETY BRAKE");
      const t = extractLegacy("REFERENCE: REQUIRED TORQUE");
      if (m && m.rows.length) datasets.nrgMotor = m;
      if (a && a.rows.length) datasets.axle = a;
      if (s && s.rows.length) datasets.sb = s;
      if (t && t.rows.length) {
        datasets.torque = {
          widths: t.widths,
          heights: t.heights,
          rows: t.rows.map(r => r.map(v => num(v)))
        };
      }
    }

    return datasets;
  }

  function parseEndplateLookupSheet(ws, next, sheetName) {
    const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    const ranges95Map = {};
    const ranges75Map = {};
    const flat = {};
    const folded = {};
    const uChannel = {};

    const addRangeVal = (map, sz, clearH) => {
      if (!map[sz]) map[sz] = { size: sz, minClear: clearH, maxClear: clearH };
      map[sz].minClear = Math.min(map[sz].minClear, clearH);
      map[sz].maxClear = Math.max(map[sz].maxClear, clearH);
    };

    const isLegacy95Sheet = norm(sheetName || "").startsWith("95mm");

    for (const r of aoa) {
      if (!r || !r.length) continue;

      const raw0 = String(r[0] || "").trim();
      const isPureSize = typeof r[0] === "number" || /^\d{3,4}(\s*mm)?$/i.test(raw0);
      const n0 = isPureSize ? parseInt(raw0, 10) : NaN;
      const n1 = parseInt(r[1], 10);
      const n2 = parseInt(r[2], 10);

      if (!isNaN(n0) && n0 >= 200 && n0 <= 1200) {
        if (isLegacy95Sheet) {
          // Legacy "95mm Endplate lookup": Col C (or Col B fallback) = Evo 95 Clear Opening
          if (!isNaN(n2) && n2 >= 500) {
            addRangeVal(ranges95Map, n0, n2);
          } else if (!isNaN(n1) && n1 >= 500) {
            addRangeVal(ranges95Map, n0, n1);
          }
        } else {
          // "End Plate Lookup": Col A = Size, Col B = Evo 95 Clear Opening, Col C = Evo 75 Clear Opening
          if (!isNaN(n1) && n1 >= 500) {
            addRangeVal(ranges95Map, n0, n1);
          }
          if (!isNaN(n2) && n2 >= 500) {
            addRangeVal(ranges75Map, n0, n2);
          }
        }
      }

      // Optional price rows on the same sheet
      const desc = raw0;
      const code = String(r[1] || "").trim();
      const mSize = desc.match(/^(\d{3,4})mm\s+(flat|folded)\s+endplate/i);
      if (mSize && code && num(r[3]) > 0) {
        const sz = parseInt(mSize[1], 10);
        const kind = mSize[2].toLowerCase();
        const obj = { code, desc, thickness: num(r[2]) || (sz >= 400 ? 4 : 3), price: num(r[3]), enabled: true };
        if (kind === "flat") flat[sz] = obj;
        else folded[sz] = obj;
      }
      const uMatch = desc.match(/60mm\s*x\s*(\d{3,4})mm/i);
      if (uMatch && code) {
        const lenMm = parseInt(uMatch[1], 10);
        const epSize = lenMm + 10;
        const price = num(r[2]) || num(r[3]);
        if (price > 0) {
          uChannel[epSize] = { code, desc: `${desc} U-channel`, lenMm, price, enabled: true };
        }
      }
    }

    if (!next.endplateRangesByProduct) {
      next.endplateRangesByProduct = { evo95: [], evo75: [] };
    }

    const list95 = Object.values(ranges95Map).sort((a, b) => a.size - b.size);
    const list75 = Object.values(ranges75Map).sort((a, b) => a.size - b.size);
    if (list95.length) {
      next.endplateRangesByProduct.evo95 = list95;
      next.endplateRanges = list95;
    }
    if (list75.length) {
      next.endplateRangesByProduct.evo75 = list75;
    }
    if (Object.keys(flat).length) next.endplatePrices.flat = Object.assign(next.endplatePrices.flat || {}, flat);
    if (Object.keys(folded).length) next.endplatePrices.folded = Object.assign(next.endplatePrices.folded || {}, folded);
    if (Object.keys(uChannel).length) next.endplatePrices.uChannel = Object.assign(next.endplatePrices.uChannel || {}, uChannel);
  }

  Evo.parseWorkbook = function (wb, fileName) {
    const base = Evo.state.appData;
    const next = JSON.parse(JSON.stringify(base));
    next.sourceName = fileName;
    next.preservedSheets = [];

    // 1. Axles / Axle
    if (wb.Sheets["Axles"]) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets["Axles"], { header: 1, defval: "" });
      for (let i = 1; i < aoa.length; i++) {
        const r = aoa[i];
        if (!r || (!r[0] && !r[2])) continue;
        const lookupSz = String(r[0] || "").trim();
        const barLen = num(r[4]);
        let target = next.axles[i - 1];
        if (!target || (lookupSz && norm(target.lookupSize || target.size) !== norm(lookupSz))) {
          target = next.axles.find(a => norm(a.lookupSize || a.size) === norm(lookupSz) && Math.abs(a.barLenM - barLen) < 0.15) || target;
        }
        if (!target) continue;
        target.enabled = parseBool(r[1], true);
        if (r[2] !== undefined) target.code = String(r[2]).trim();
        if (r[3] !== undefined) target.desc = String(r[3]).trim();
        if (barLen > 0) target.barLenM = barLen;
        const barPrice = num(r[5]);
        target.barPrice = barPrice;
        target.pricePerM = target.barLenM > 0 ? barPrice / target.barLenM : num(r[6]);
      }
    } else if (wb.Sheets["Axle"]) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets["Axle"], { header: 1, defval: "" });
      const axles = [];
      for (const r of aoa) {
        const code = String(r[0] || "").trim();
        const size = String(r[1] || "").trim();
        const desc = String(r[2] || "").trim();
        const barPrice = num(r[5]);
        let pricePerM = num(r[6]);
        if (code && size && barPrice > 0) {
          const mMatch = desc.match(/\((\d+(?:\.\d+)?)\s*m\)/i);
          const barLenM = mMatch ? parseFloat(mMatch[1]) : (pricePerM > 0 ? barPrice / pricePerM : 6.0);
          if (!pricePerM && barLenM > 0) pricePerM = barPrice / barLenM;
          axles.push({ code, size, desc, barLenM, barPrice, pricePerM, enabled: true });
        }
      }
      if (axles.length) next.axles = axles;
    }

    // 2. Motors / Motor (adds new Somfy rows dynamically as well as updating NRG rows)
    const motorsSheetEntry = findSheetEntry(wb, ["motors"]);
    const motorLegacyEntry = findSheetEntry(wb, ["motor"]);
    if (motorsSheetEntry) {
      const aoa = XLSX.utils.sheet_to_json(motorsSheetEntry.sheet, { header: 1, defval: "" });
      for (let i = 1; i < aoa.length; i++) {
        const r = aoa[i];
        if (!r) continue;
        const lKey = String(r[0] || "").trim();
        const codeVal = String(r[2] || "").trim();
        const descName = String(r[3] || "").trim();
        if (!lKey && !codeVal && !descName) continue;

        const matchKey = lKey || descName || codeVal;
        let target = next.motors.find(m =>
          norm(m.lookupName || m.name) === norm(matchKey) ||
          (descName && norm(m.name) === norm(descName))
        );

        if (!target) {
          target = {
            lookupName: matchKey,
            code: codeVal || matchKey,
            name: descName || matchKey,
            manufacturer: String(r[4] || "").trim(),
            tMin: num(r[5]),
            tMax: num(r[6]),
            rpm: num(r[7]),
            headOffset: num(r[8]),
            override: "",
            weight: num(r[9]),
            wattage: num(r[10]),
            price: num(r[11]),
            enabled: parseBool(r[1], true)
          };
          next.motors.push(target);
        } else {
          target.enabled = parseBool(r[1], true);
          if (r[2] !== undefined && codeVal) target.code = codeVal;
          if (r[3] !== undefined && descName) target.name = descName;
          if (r[4] !== undefined && String(r[4]).trim()) target.manufacturer = String(r[4]).trim();
          if (r[5] !== undefined && r[5] !== "") target.tMin = num(r[5]);
          if (r[6] !== undefined && r[6] !== "") target.tMax = num(r[6]);
          if (r[7] !== undefined && r[7] !== "") target.rpm = num(r[7]);
          if (r[8] !== undefined && r[8] !== "") target.headOffset = num(r[8]);
          if (r[9] !== undefined && r[9] !== "") target.weight = num(r[9]);
          if (r[10] !== undefined && r[10] !== "") target.wattage = num(r[10]);
          if (r[11] !== undefined && r[11] !== "") target.price = num(r[11]);
        }
      }
    } else if (motorLegacyEntry) {
      const aoa = XLSX.utils.sheet_to_json(motorLegacyEntry.sheet, { header: 1, defval: "" });
      const hIdx = aoa.findIndex(r => norm(r[0]) === "name" && r.some(c => norm(c) === "price"));
      if (hIdx >= 0) {
        const motors = [];
        for (let i = hIdx + 1; i < aoa.length; i++) {
          const r = aoa[i];
          const name = String(r[0] || "").trim();
          if (!name) continue;
          motors.push({
            lookupName: name,
            code: name,
            name,
            manufacturer: String(r[1] || "").trim(),
            tMin: num(r[2]),
            tMax: num(r[3]),
            rpm: num(r[4]),
            headOffset: num(r[5]),
            override: String(r[6] || "").trim(),
            weight: num(r[8]),
            wattage: num(r[9]),
            price: num(r[12]),
            enabled: true
          });
        }
        if (motors.length) next.motors = motors;
      }
    }

    // 3. SafetyBrakes / SafetyB
    if (wb.Sheets["SafetyBrakes"]) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets["SafetyBrakes"], { header: 1, defval: "" });
      for (let i = 1; i < aoa.length; i++) {
        const r = aoa[i];
        if (!r || !r[0]) continue;
        const rType = norm(r[0]);
        const lKey = String(r[1] || "").trim();
        const en = parseBool(r[2], true);
        const code = String(r[3] || "").trim();
        const desc = String(r[4] || "").trim();
        const price = num(r[7]);

        if (rType === "brake") {
          const s = next.safetyBrakes.find(x => norm(x.lookupName || x.name) === norm(lKey));
          if (s) { s.enabled = en; s.code = code; s.desc = desc; s.price = price; }
        } else if (rType === "shaft") {
          const sh = next.sbShafts.find(x => norm(x.lookupKey || `${x.driveshaft}|${x.axleSize}`) === norm(lKey));
          if (sh) { sh.enabled = en; sh.code = code; sh.shaftToSuit = code; sh.desc = desc; sh.price = price; }
        } else if (rType === "baseshaft" && next.sbBaseShaft) {
          next.sbBaseShaft.enabled = en;
          next.sbBaseShaft.code = code;
          next.sbBaseShaft.desc = desc;
          next.sbBaseShaft.price = price;
        }
      }
    } else if (wb.Sheets["SafetyB"]) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets["SafetyB"], { header: 1, defval: "" });
      const sbs = [];
      const shafts = [];
      let baseShaft = null;
      for (let i = 1; i < aoa.length; i++) {
        const r = aoa[i];
        const colA = String(r[0] || "").trim();
        const colB = r[1];
        const colC = String(r[2] || "").trim();
        const colD = String(r[3] || "").trim();
        const colE = num(r[4]);
        const colF = String(r[5] || "").trim();
        const colH = String(r[7] || "").trim();
        const colI = num(r[8]);

        if (colA && typeof colB === "number" && colI > 0) {
          sbs.push({ name: colA, desc: `Safety Brake: ${colA} (${colF})`, torque: colB, driveshaft: colF, code: colH, price: colI, enabled: true });
        } else if (colC && colE > 0 && colF) {
          shafts.push({ code: colD || colA, axleSize: colC, shaftToSuit: colD || colA, desc: `SB Shaft (${colC} / ${colF})`, price: colE, driveshaft: colF, enabled: true });
        } else if (colA && norm(colB).includes("shaft") && num(r[3]) > 0) {
          baseShaft = { code: colA, desc: String(r[2] || colB), price: num(r[3]), enabled: true };
        }
      }
      if (sbs.length) next.safetyBrakes = sbs;
      if (shafts.length) next.sbShafts = shafts;
      if (baseShaft) next.sbBaseShaft = baseShaft;
    }

    // 4. BOM template sheet
    if (wb.Sheets["BOM"]) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets["BOM"], { header: 1, defval: "" });
      const headerIdx = aoa.findIndex(r => r.some(c => norm(c) === "stock code") && r.some(c => norm(c) === "description"));
      if (headerIdx >= 0) {
        const parsedBom = [];
        for (let i = headerIdx + 1; i < aoa.length; i++) {
          const r = aoa[i];
          if (r.some(c => norm(c) === "totals")) break;
          const codeStr = String(r[0] || "").trim();
          const descStr = String(r[1] || "").trim();
          if (!codeStr && !descStr) continue;
          if (codeStr.toUpperCase() === "WI258WS") continue;
          const whRaw = String(r[11] || "").trim().toUpperCase();
          parsedBom.push({
            row: i + 1,
            code: codeStr,
            desc: descStr,
            partType: String(r[2] || "").trim(),
            partGroup: String(r[3] || "").trim(),
            qty: num(r[4]) || (r[1] ? 0 : 1),
            lenMm: num(r[5]),
            weight: num(r[6]),
            cost: num(r[7]),
            waste: num(r[8]),
            totalQty: num(r[9]),
            totalCost: num(r[10]),
            wh: (whRaw === "W" || whRaw === "H") ? whRaw : "",
            pricePerM: num(r[12]),
            enabled: true
          });
        }
        if (parsedBom.length) next.bomRows = parsedBom;
      }
    }

    // 5. Endplate Height Lookup tab ("End Plate Lookup" or legacy "95mm Endplate lookup")
    const epLookupEntry = findSheetEntry(wb, ["end plate lookup", "endplate lookup", "95mm endplate lookup", "endplate"]);
    if (epLookupEntry) {
      parseEndplateLookupSheet(epLookupEntry.sheet, next, epLookupEntry.name);
      next.preservedSheets.push({
        name: epLookupEntry.name,
        aoa: XLSX.utils.sheet_to_json(epLookupEntry.sheet, { header: 1, defval: "" })
      });
    }

    // 6. Editable Endplates pricing sheet ("Endplates") - supports new sizes (e.g. 500mm)
    if (wb.Sheets["Endplates"]) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets["Endplates"], { header: 1, defval: "" });
      for (let i = 1; i < aoa.length; i++) {
        const r = aoa[i];
        if (!r || !r[0]) continue;
        const cat = norm(r[0]);
        const sz = parseInt(r[1], 10);
        const mapKey = cat === "folded" ? "folded" : (cat === "flat" ? "flat" : (cat.includes("u") ? "uChannel" : ""));
        if (!mapKey || isNaN(sz)) continue;
        if (!next.endplatePrices[mapKey]) next.endplatePrices[mapKey] = {};
        if (!next.endplatePrices[mapKey][sz]) {
          next.endplatePrices[mapKey][sz] = {
            code: "",
            desc: "",
            thickness: num(r[5]) || (sz >= 400 ? 4 : 3),
            lenMm: num(r[5]) || (sz - 10),
            price: 0,
            enabled: true
          };
        }
        const item = next.endplatePrices[mapKey][sz];
        item.enabled = parseBool(r[2], true);
        item.code = String(r[3] || "").trim();
        item.desc = String(r[4] || "").trim();
        item.price = num(r[6]);
      }
    }

    // 7. Product Chart Tabs:
    //    Evo 95:     "95-Galv" & "95-Plastasol" / "95-Plastisol" (plus legacy "glav"/"platisol"/"Charts")
    //    Evo 75-22G: "75-22G" (plus fallback "75-Galv")
    //    Evo 75-20G: "75-20G"
    const hasChartRows = ds => (ds.nrgMotor && ds.nrgMotor.rows.length) || (ds.somfyMotor && ds.somfyMotor.rows.length);

    const galv95Entry = findSheetEntry(wb, ["95-galv", "95-glav", "95 galv", "glav", "galv", "galvanised", "galvanized"]);
    const plas95Entry = findSheetEntry(wb, ["95-plastasol", "95-plastisol", "95-platisol", "95 plastasol", "95 plastisol", "platisol", "plastisol", "plastasol"]);
    const galv75_22Entry = findSheetEntry(wb, ["75-22g", "75 22g", "75-22g-galv", "75-galv", "75-glav", "75 galv"]);
    const galv75_20Entry = findSheetEntry(wb, ["75-20g", "75 20g", "75-20g-galv"]);
    const plas75_22Entry = findSheetEntry(wb, ["75-22g-plastasol", "75-22g-plastisol", "75-plastasol", "75-plastisol", "75-platisol"]);
    const plas75_20Entry = findSheetEntry(wb, ["75-20g-plastasol", "75-20g-plastisol"]);
    const legacyChartsEntry = (!galv95Entry && wb.Sheets["Charts"]) ? { name: "Charts", sheet: wb.Sheets["Charts"] } : null;

    if (galv95Entry || plas95Entry || galv75_22Entry || galv75_20Entry || plas75_22Entry || plas75_20Entry || legacyChartsEntry) {
      next.chartsByProduct = {
        evo95: { galv: null, plastisol: null },
        evo75_22g: { galv: null, plastisol: null },
        evo75_20g: { galv: null, plastisol: null }
      };
    } else if (!next.chartsByProduct) {
      next.chartsByProduct = {
        evo95: { galv: null, plastisol: null },
        evo75_22g: { galv: null, plastisol: null },
        evo75_20g: { galv: null, plastisol: null }
      };
    }

    const applyChartEntry = (entry, targetObj, finishKey) => {
      if (!entry) return;
      const ds = parseChartSheet(entry.sheet);
      if (hasChartRows(ds)) targetObj[finishKey] = ds;
      next.preservedSheets.push({
        name: entry.name,
        aoa: XLSX.utils.sheet_to_json(entry.sheet, { header: 1, defval: "" })
      });
    };

    applyChartEntry(galv95Entry || legacyChartsEntry, next.chartsByProduct.evo95, "galv");
    applyChartEntry(plas95Entry, next.chartsByProduct.evo95, "plastisol");
    applyChartEntry(galv75_22Entry, next.chartsByProduct.evo75_22g, "galv");
    applyChartEntry(plas75_22Entry, next.chartsByProduct.evo75_22g, "plastisol");
    applyChartEntry(galv75_20Entry, next.chartsByProduct.evo75_20g, "galv");
    applyChartEntry(plas75_20Entry, next.chartsByProduct.evo75_20g, "plastisol");

    next.chartsByFinish = next.chartsByProduct.evo95;

    // 8. Components sheet (apply after BOM parsing)
    if (wb.Sheets["Components"]) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets["Components"], { header: 1, defval: "" });
      Evo.normalizeAppData(next);
      const prevApp = Evo.state.appData;
      Evo.state.appData = next;
      const descs = Evo.getEditableComponentDescriptors();
      const byKey = {};
      descs.forEach(d => { byKey[d.key] = d; });
      for (let i = 1; i < aoa.length; i++) {
        const r = aoa[i];
        if (!r || !r[0]) continue;
        const key = String(r[0]).trim();
        const comp = byKey[key];
        if (!comp) continue;
        comp.setEnabled(parseBool(r[1], true));
        comp.setCode(String(r[2] || "").trim());
        comp.setDesc(String(r[3] || "").trim());
        comp.set(num(r[5]));
      }
      Evo.state.appData = prevApp;
    }

    Evo.state.appData = Evo.normalizeAppData(next);
  };

  Evo.parseExcelFile = function (file, onDone) {
    if (typeof XLSX === "undefined") {
      alert("SheetJS library failed to load (internet connection required for Excel parsing).");
      return;
    }
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: "array" });
        Evo.parseWorkbook(wb, file.name);
        if (onDone) onDone(file.name);
      } catch (err) {
        console.error(err);
        alert("Could not parse Excel workbook: " + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  Evo.tryAutoLoadExcel = async function () {
    if (typeof XLSX === "undefined") return false;
    for (const path of Evo.CONSTANTS.AUTO_EXCEL_PATHS) {
      try {
        const resp = await fetch(path, { cache: "no-store" });
        if (!resp.ok) continue;
        const buf = await resp.arrayBuffer();
        const wb = XLSX.read(new Uint8Array(buf), { type: "array" });
        Evo.parseWorkbook(wb, path);
        return path;
      } catch (e) {
        // Ignore fetch errors (e.g. file:// CORS or file not yet uploaded)
      }
    }
    return false;
  };

  Evo.exportPricesToXlsx = function () {
    if (typeof XLSX === "undefined") {
      alert("SheetJS library failed to load (internet connection required for Excel export).");
      return;
    }

    const appData = Evo.state.appData;
    const wb = XLSX.utils.book_new();

    const axleRows = [
      ["Lookup Size", "Enabled", "Stock Code", "Description", "Bar Len (m)", "Bar Price (£)", "Price/m (£)"],
      ...appData.axles.map(a => [
        a.lookupSize || a.size,
        a.enabled !== false,
        a.code,
        a.desc,
        a.barLenM,
        Number(a.barPrice.toFixed(4)),
        Number(a.pricePerM.toFixed(4))
      ])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(axleRows), "Axles");

    const motorRows = [
      ["Lookup Key", "Enabled", "Stock Code", "Description", "Manufacturer", "Torque Min", "Torque Max", "RPM", "Head Offset", "Weight (kg)", "Wattage (W)", "Price (£)"],
      ...appData.motors.map(m => [
        m.lookupName || m.name,
        m.enabled !== false,
        m.code || m.name,
        m.name,
        m.manufacturer,
        m.tMin,
        m.tMax,
        m.rpm,
        m.headOffset,
        m.weight,
        m.wattage,
        Number(m.price.toFixed(4))
      ])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(motorRows), "Motors");

    const sbRows = [
      ["Record Type", "Lookup Key", "Enabled", "Stock Code", "Description", "Axle / Max Torque", "Driveshaft", "Price (£)"],
      ...appData.safetyBrakes.map(s => [
        "Brake",
        s.lookupName || s.name,
        s.enabled !== false,
        s.code,
        s.desc || s.name,
        s.torque,
        s.driveshaft,
        Number(s.price.toFixed(4))
      ]),
      ...appData.sbShafts.map(sh => [
        "Shaft",
        sh.lookupKey || `${sh.driveshaft}|${sh.axleSize}`,
        sh.enabled !== false,
        sh.code || sh.shaftToSuit,
        sh.desc || sh.shaftToSuit,
        sh.axleSize,
        sh.driveshaft,
        Number(sh.price.toFixed(4))
      ])
    ];
    if (appData.sbBaseShaft) {
      sbRows.push([
        "BaseShaft",
        "SD141B0",
        appData.sbBaseShaft.enabled !== false,
        appData.sbBaseShaft.code,
        appData.sbBaseShaft.desc,
        "30c Base",
        "30c",
        Number(appData.sbBaseShaft.price.toFixed(4))
      ]);
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sbRows), "SafetyBrakes");

    const epRows = [
      ["Category", "Size (mm)", "Enabled", "Stock Code", "Description", "Thickness / Len (mm)", "Price (£)"]
    ];
    const sizeSet = new Set([
      ...Object.keys(appData.endplatePrices.folded || {}).map(Number),
      ...Object.keys(appData.endplatePrices.flat || {}).map(Number),
      ...Object.keys(appData.endplatePrices.uChannel || {}).map(Number)
    ]);
    const sizes = Array.from(sizeSet).filter(n => !isNaN(n)).sort((a, b) => a - b);
    sizes.forEach(sz => {
      const fo = appData.endplatePrices.folded && appData.endplatePrices.folded[sz];
      const fl = appData.endplatePrices.flat && appData.endplatePrices.flat[sz];
      const uc = appData.endplatePrices.uChannel && appData.endplatePrices.uChannel[sz];
      if (fo) epRows.push(["Folded", sz, fo.enabled !== false, fo.code, fo.desc, fo.thickness || (sz >= 400 ? 4 : 3), Number((fo.price || 0).toFixed(4))]);
      if (fl) epRows.push(["Flat", sz, fl.enabled !== false, fl.code, fl.desc, fl.thickness || (sz >= 400 ? 4 : 3), Number((fl.price || 0).toFixed(4))]);
      if (uc) epRows.push(["U-Channel", sz, uc.enabled !== false, uc.code, uc.desc, uc.lenMm || (sz - 10), Number((uc.price || 0).toFixed(4))]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(epRows), "Endplates");

    const comps = Evo.getEditableComponentDescriptors();
    const compRows = [
      ["Rule Key", "Enabled", "Stock Code", "Description", "Unit", "Unit Price (£)"],
      ...comps.map(c => [
        c.key,
        c.isEnabled(),
        c.code,
        c.desc,
        c.unit,
        Number(c.get().toFixed(4))
      ])
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(compRows), "Components");

    if (Array.isArray(appData.preservedSheets)) {
      appData.preservedSheets.forEach(ps => {
        if (!wb.Sheets[ps.name] && Array.isArray(ps.aoa)) {
          XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ps.aoa), ps.name);
        }
      });
    }

    XLSX.writeFile(wb, "Securodoor-Pricing-Lookup.xlsx");
  };
})(window);