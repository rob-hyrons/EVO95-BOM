(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const norm = Evo.norm;
  const num = Evo.num;

  const STOCK_HUB_JSON_URL = "https://sws-stock-tool.rob-hyrons.workers.dev/stock-data.json";

  const AUTO_STOCK_PATHS = [
    "Components with costs and Weights.xlsx",
    "data/Components with costs and Weights.xlsx",
    "data/Warehouse_Stock.xlsx",
    "Warehouse_Stock.xlsx"
  ];

  function parseAllowSales(val) {
    if (val === undefined || val === null || val === "") return true;
    if (typeof val === "boolean") return val;
    if (typeof val === "number") return val !== 0;
    const s = String(val).trim().toLowerCase();
    if (["false", "0", "no", "n", "off", "disabled"].includes(s)) return false;
    return true;
  }

  function extractStockLengthM(desc) {
    const s = String(desc || "");
    const m = s.match(/(\d+(?:\.\d+)?)\s*m\b(?!m)/i);
    if (m) {
      const v = parseFloat(m[1]);
      if (v > 0 && v <= 30) return v;
    }
    return 0;
  }

  function extractPackCount(text) {
    const s = String(text || "");
    let m = s.match(/(\d[\d,]*)\s*(?:per\s*pack|pack|pk)\b/i);
    if (m) {
      const v = parseFloat(m[1].replace(/,/g, ""));
      if (v > 0) return v;
    }
    m = s.match(/\bpack\s*(?:of\s*)?(\d[\d,]*)/i);
    if (m) {
      const v = parseFloat(m[1].replace(/,/g, ""));
      if (v > 0) return v;
    }
    return 0;
  }

  function isPerMetreText(text) {
    const s = String(text || "").trim();
    if (!s) return false;
    return /met(?:re|er)s?|\bmtr\b|^m$/i.test(s);
  }

  function findStockSheetInfo(wb) {
    const names = wb.SheetNames || [];
    const checkSheet = (ws) => {
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
      const scanLimit = Math.min(5, rows.length);
      for (let r = 0; r < scanLimit; r++) {
        const hdr = (rows[r] || []).map(c => norm(c));
        if (hdr.some(c => c === "cn_ref" || c.includes("cn_ref"))) {
          return { ws, rows, headerRowIdx: r, format: "components" };
        }
        if (hdr.some(c => c.includes("stock reference"))) {
          return { ws, rows, headerRowIdx: r, format: "legacy" };
        }
      }
      return null;
    };

    const preferred = names.find(n => {
      const nl = norm(n);
      return nl === "warehouse_stock" || nl === "warehouse stock" || nl.includes("component");
    });
    if (preferred) {
      const hit = checkSheet(wb.Sheets[preferred]);
      if (hit) return hit;
    }

    for (const n of names) {
      const hit = checkSheet(wb.Sheets[n]);
      if (hit) return hit;
    }
    return null;
  }

  Evo.isWarehouseStockWorkbook = function (wb) {
    return !!findStockSheetInfo(wb);
  };

  function convertStockRowCost(stockRow, targetUnit, fallbackLenM) {
    if (stockRow.format === "components") {
      // Col G (cn_cost) is in pence -> divide by 100 to get total £
      const totalGBP = stockRow.costEach;
      const lenM = stockRow.lengthM || 0;
      const packQty = extractPackCount(stockRow.cfName) || extractPackCount(stockRow.cfDesc);

      let convertedCost = totalGBP;
      let convNote = `${stockRow.cfDesc || stockRow.cfName || "EACH"} (£${totalGBP.toFixed(2)})`;

      if (packQty > 0) {
        convertedCost = totalGBP / packQty;
        convNote = `£${totalGBP.toFixed(2)} ÷ ${packQty}/pack`;
      } else if (targetUnit === "£ / m") {
        if (lenM > 0) {
          convertedCost = totalGBP / lenM;
          convNote = `£${totalGBP.toFixed(2)} ÷ ${lenM}m`;
        } else if (isPerMetreText(stockRow.cfDesc) || isPerMetreText(stockRow.cfName)) {
          convertedCost = totalGBP;
          convNote = `Per metre (£${totalGBP.toFixed(2)}/m)`;
        }
      }

      return {
        cost: Math.round(convertedCost * 10000) / 10000,
        note: convNote
      };
    }

    // Legacy Warehouse_Stock format
    let convertedCost = stockRow.costEach;
    let convNote = `${stockRow.stockType || "EACH"} (£${stockRow.costEach.toFixed(2)})`;

    const packQty = extractPackCount(stockRow.stockType);
    if (packQty > 0) {
      convertedCost = stockRow.costEach / packQty;
      convNote = `£${stockRow.costEach.toFixed(2)} ÷ ${packQty}/pack`;
    } else if (targetUnit === "£ / m") {
      if (isPerMetreText(stockRow.stockType)) {
        convertedCost = stockRow.costEach;
        convNote = `Per metre (£${stockRow.costEach.toFixed(2)}/m)`;
      } else {
        const lenM = extractStockLengthM(stockRow.desc) || fallbackLenM || 0;
        if (lenM > 0) {
          convertedCost = stockRow.costEach / lenM;
          convNote = `£${stockRow.costEach.toFixed(2)} ÷ ${lenM}m`;
        }
      }
    }

    return {
      cost: Math.round(convertedCost * 10000) / 10000,
      note: convNote
    };
  }

  function applyStockEntries(stockList, stockMap, sourceName) {
    const appData = Evo.state.appData;
    const syncReport = [];

    const recordCheck = (code, desc, group, unit, oldCost, stockRow, applyFn, fallbackLenM) => {
      const key = String(code || "").trim().toUpperCase();
      if (!key) return;
      if (!stockRow) {
        syncReport.push({
          code, desc, group, status: "Not in Sheet",
          oldCost, newCost: oldCost, unit, note: "Kept current BOM cost",
          unitWeight: 0, weightUnit: "-"
        });
        return;
      }
      if (stockRow.format === "legacy" && !stockRow.allowSales) {
        syncReport.push({
          code, desc, group, status: "Col H = FALSE",
          oldCost, newCost: oldCost, unit, note: "Skipped (Allow Sales = FALSE)",
          unitWeight: stockRow.unitWeight || 0,
          weightUnit: stockRow.weightPerMetre ? "kg/m" : "kg/ea"
        });
        return;
      }
      const conv = convertStockRowCost(stockRow, unit, fallbackLenM);
      const diff = conv.cost - oldCost;
      if (conv.cost > 0 || oldCost === 0) {
        applyFn(conv.cost, stockRow);
      }
      syncReport.push({
        code,
        desc: stockRow.desc || desc,
        group,
        status: Math.abs(diff) < 0.005 ? "Matched" : (diff > 0 ? "Price Up" : "Price Down"),
        oldCost,
        newCost: conv.cost,
        unit,
        note: conv.note,
        unitWeight: stockRow.unitWeight || 0,
        weightUnit: stockRow.weightPerMetre ? "kg/m" : "kg/ea"
      });
    };

    // 1. Axles
    (appData.axles || []).forEach(a => {
      const key = String(a.code || "").trim().toUpperCase();
      const row = stockMap.get(key);
      recordCheck(a.code, a.desc, "Axle", "£ / bar", a.barPrice, row, (newCost, sr) => {
        if (sr.format === "components" && sr.lengthM > 0) {
          a.barLenM = sr.lengthM;
        }
        if (isPerMetreText(sr.cfDesc || sr.stockType) && !(sr.lengthM > 0)) {
          a.pricePerM = newCost;
          a.barPrice = newCost * (a.barLenM || 6.0);
        } else {
          a.barPrice = newCost;
          a.pricePerM = a.barLenM > 0 ? newCost / a.barLenM : newCost;
        }
      }, a.barLenM);
    });

    // 2. Motors
    (appData.motors || []).forEach(m => {
      const key = String(m.code || m.name || "").trim().toUpperCase();
      const row = stockMap.get(key);
      recordCheck(m.code || m.name, m.name, "Motor", "£ each", m.price, row, newCost => {
        m.price = newCost;
      });
    });

    // 3. Safety Brakes & Shafts
    (appData.safetyBrakes || []).forEach(s => {
      const key = String(s.code || "").trim().toUpperCase();
      const row = stockMap.get(key);
      recordCheck(s.code, s.desc || s.name, "Safety Brake", "£ each", s.price, row, newCost => {
        s.price = newCost;
      });
    });

    if (appData.sbBaseShaft) {
      const b = appData.sbBaseShaft;
      const row = stockMap.get(String(b.code || "").trim().toUpperCase());
      recordCheck(b.code, b.desc, "SB Base Shaft", "£ each", b.price, row, newCost => {
        b.price = newCost;
      });
    }

    (appData.sbShafts || []).forEach(sh => {
      const rawCode = String(sh.code || sh.shaftToSuit || "").trim();
      const primaryCode = rawCode.split("+")[0].trim().toUpperCase();
      const is30cDisc = norm(sh.driveshaft) === "30c";
      const row = stockMap.get(primaryCode);
      recordCheck(
        primaryCode,
        is30cDisc ? (sh.desc || "").replace(/^SB Shaft/i, "SB Disc") : sh.desc,
        is30cDisc ? "SB Disc (×2)" : "SB Shaft",
        "£ each",
        sh.price,
        row,
        newCost => { sh.price = newCost; }
      );
    });

    // 4. Endplates & U-Channels
    ["folded", "flat", "uChannel"].forEach(cat => {
      const group = (appData.endplatePrices && appData.endplatePrices[cat]) || {};
      Object.keys(group).forEach(sz => {
        const ep = group[sz];
        if (!ep || !ep.code) return;
        const row = stockMap.get(String(ep.code).trim().toUpperCase());
        recordCheck(ep.code, ep.desc, "Endplate / U-Ch", "£ each", ep.price, row, newCost => {
          ep.price = newCost;
        });
      });
    });

    // 5. All Editable Components
    if (typeof Evo.getEditableComponentDescriptors === "function") {
      const seenCompCodes = new Set();
      Evo.getEditableComponentDescriptors().forEach(comp => {
        const code = String(comp.code || "").trim();
        if (!code || comp.key === "CS000PK" || comp.key === "CS000PK_75") return;
        const row = stockMap.get(code.toUpperCase());
        if (seenCompCodes.has(comp.key)) return;
        seenCompCodes.add(comp.key);
        recordCheck(code, comp.desc, "Component", comp.unit, comp.get(), row, newCost => {
          comp.set(newCost);
        });
      });
    }

    // 6. Optional Hood Sheet Stock
    if (typeof Evo.getHoodSheetStock === "function") {
      Evo.getHoodSheetStock().forEach(s => {
        const row = stockMap.get(String(s.code || "").trim().toUpperCase());
        recordCheck(s.code, s.desc, "Hood Sheet", "£ each", s.cost, row, newCost => {
          s.cost = Number(newCost.toFixed(2));
        });
      });
      if (typeof Evo.clearHoodCache === "function") Evo.clearHoodCache();
    }

    Evo.state.stockSourceName = sourceName;
    Evo.state.warehouseStockMap = stockMap;
    Evo.state.warehouseStockList = stockList;
    Evo.state.stockSyncReport = syncReport;

    return true;
  }

  Evo.parseStockJson = function (json, sourceName) {
    if (!json || !Array.isArray(json.items) || !json.items.length) return false;
    const format = json.format === "legacy" ? "legacy" : "components";
    const stockMap = new Map();
    const stockList = [];

    for (let i = 0; i < json.items.length; i++) {
      const it = json.items[i];
      const code = String(it.code || "").trim().toUpperCase();
      if (!code) continue;

      const cfName = String(it.cfName || "").trim();
      const cfDesc = String(it.cfDesc || "").trim();
      const entry = {
        format,
        code,
        desc: String(it.desc || "").trim(),
        cnFact: String(it.supplier || "").trim(),
        lengthM: num(it.lengthM),
        cfName,
        cfDesc,
        stockType: cfDesc || cfName,
        rawCost: num(it.rawCostPence),
        costEach: num(it.costGBP),
        unitWeight: Math.max(0, num(it.unitWeightKg)),
        weightPerMetre: !!it.weightPerMetre,
        allowSales: format === "legacy" ? (it.allowPo !== false) : true,
        allowPo: it.allowPo !== false,
        inStock: it.inStock !== undefined ? num(it.inStock) : undefined
      };
      stockMap.set(code, entry);
      stockList.push(entry);
    }

    return applyStockEntries(stockList, stockMap, sourceName || "SWS Stock Hub");
  };

  Evo.parseStockWorkbook = function (wb, sourceName) {
    const info = findStockSheetInfo(wb);
    if (!info) {
      alert("Could not find a valid Components / Warehouse_Stock worksheet in this Excel file.");
      return false;
    }

    const rawRows = info.rows;
    const headerRowIdx = info.headerRowIdx;
    if (rawRows.length <= headerRowIdx + 1) {
      alert("The stock worksheet appears to be empty.");
      return false;
    }

    const hdr = rawRows[headerRowIdx].map(h => norm(h));
    const findCol = (needles, fallbackIdx) => {
      const list = Array.isArray(needles) ? needles : [needles];
      for (const n of list) {
        const idx = hdr.findIndex(h => h === n || h.includes(n));
        if (idx >= 0) return idx;
      }
      return fallbackIdx;
    };

    const stockMap = new Map();
    const stockList = [];

    if (info.format === "components") {
      const colRef = findCol("cn_ref", 0);
      const colDesc = findCol("cn_desc", 1);
      const colFact = findCol("cn_fact", 2);
      const colLength = findCol("length", 3);
      const colCfName = findCol("cf_name", 4);
      const colCfDesc = findCol("cf_desc", 5);
      const colCost = findCol("cn_cost", 6);
      const colUnitW = findCol(["cn_unitw", "cn_unit_w"], 7);
      const colAllowPo = findCol("cn_allowpo", 8);

      for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
        const row = rawRows[r];
        const code = String(row[colRef] ?? "").trim();
        const desc = String(row[colDesc] ?? "").trim();
        if (!code && !desc) continue;

        const lengthM = num(row[colLength]);
        const cfName = String(row[colCfName] ?? "").trim();
        const cfDesc = String(row[colCfDesc] ?? "").trim();
        const rawCost = num(row[colCost]);
        const costEach = rawCost / 100; // Pence ÷ 100 -> £
        const rawUnitW = Math.max(0, num(row[colUnitW]));
        const isPerMetre = isPerMetreText(cfDesc);
        const isLengthType = /\blength\b/i.test(cfDesc);
        const weightPerMetre = isPerMetre || (isLengthType && lengthM >= 1) || lengthM > 1;
        const unitWeight = (weightPerMetre && !isPerMetre && lengthM > 0)
          ? (rawUnitW / lengthM)
          : rawUnitW;
        const allowPo = parseAllowSales(row[colAllowPo]);

        const entry = {
          format: "components",
          code,
          desc,
          cnFact: String(row[colFact] ?? "").trim(),
          lengthM,
          cfName,
          cfDesc,
          stockType: cfDesc || cfName,
          rawCost,
          costEach,
          unitWeight,
          weightPerMetre,
          allowSales: true,
          allowPo,
          rowNum: r + 1
        };
        if (code) {
          stockMap.set(code.toUpperCase(), entry);
          stockList.push(entry);
        }
      }
    } else {
      const colRef = findCol("stock reference", 0);
      const colDesc = findCol("description", 1);
      const colInStock = findCol("in stock", 2);
      const colType = findCol("stock type", 3);
      const colCost = findCol("cost each", 4);
      const colAllowSales = findCol("allow sales", 7);

      for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
        const row = rawRows[r];
        const code = String(row[colRef] ?? "").trim();
        const desc = String(row[colDesc] ?? "").trim();
        if (!code && !desc) continue;

        const inStock = num(row[colInStock]);
        const stockType = String(row[colType] ?? "").trim();
        const costEach = num(row[colCost]);
        const allowSales = parseAllowSales(row[colAllowSales]);

        const entry = {
          format: "legacy",
          code,
          desc,
          inStock,
          stockType,
          lengthM: extractStockLengthM(desc),
          cfName: stockType,
          cfDesc: stockType,
          costEach,
          unitWeight: 0,
          weightPerMetre: isPerMetreText(stockType),
          allowSales,
          rowNum: r + 1
        };
        if (code) {
          stockMap.set(code.toUpperCase(), entry);
          stockList.push(entry);
        }
      }
    }

    return applyStockEntries(stockList, stockMap, sourceName);
  };

  Evo.computeLineWeightKg = function (line) {
    if (!line || line.omitted) return 0;
    const descL = norm(line.desc);
    if (descL.startsWith("powder coating")) return 0;

    const stockMap = Evo.state && Evo.state.warehouseStockMap;
    if (!stockMap) return 0;

    const rawCode = String(line.code || "").trim();
    if (!rawCode || rawCode === "-" || rawCode === "---") return 0;
    const lookupCode = rawCode.includes("+") ? rawCode.split("+")[0].trim().toUpperCase() : rawCode.toUpperCase();
    const entry = stockMap.get(lookupCode);
    if (!entry || !(entry.unitWeight > 0)) return 0;

    if (entry.weightPerMetre) {
      const metres = line.lenMm > 0
        ? (line.lenMm / 1000)
        : ((Number(line.qty) || 0) * (entry.lengthM || 0));
      return metres * entry.unitWeight;
    }

    return (Number(line.qty) || 0) * entry.unitWeight;
  };

  Evo.applyBomWeights = function (res) {
    if (!res || !Array.isArray(res.lines)) return res;
    let totalWeightKg = 0;
    res.lines.forEach(l => {
      l.weightKg = Evo.computeLineWeightKg(l);
      if (!l.omitted) totalWeightKg += l.weightKg;
    });
    res.totalWeightKg = totalWeightKg;
    return res;
  };

  Evo.parseStockFile = function (file, onDone) {
    if (typeof XLSX === "undefined") {
      alert("SheetJS (xlsx) library did not load. Please check your internet connection.");
      return;
    }
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const wb = XLSX.read(new Uint8Array(e.target.result), { type: "array" });
        const ok = Evo.parseStockWorkbook(wb, file.name);
        if (ok && onDone) onDone(file.name);
      } catch (err) {
        alert("Failed to read stock workbook: " + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  Evo.tryAutoLoadStockWorkbook = async function () {
    // 1. Primary: Live JSON feed from SWS Stock Hub
    try {
      const resp = await fetch(STOCK_HUB_JSON_URL, { cache: "no-store" });
      if (resp.ok) {
        const json = await resp.json();
        if (Evo.parseStockJson(json, `SWS Stock Hub (${json.count || json.items.length} items)`)) {
          return "SWS Stock Hub";
        }
      }
    } catch (e) {
      // Network/offline error; fall back to local Excel paths if present
    }

    // 2. Fallback: Local Excel files (if still present offline)
    if (typeof XLSX === "undefined") return null;
    for (const path of AUTO_STOCK_PATHS) {
      try {
        const resp = await fetch(encodeURI(path), { cache: "no-store" });
        if (!resp.ok) continue;
        const buf = await resp.arrayBuffer();
        const wb = XLSX.read(new Uint8Array(buf), { type: "array" });
        if (Evo.parseStockWorkbook(wb, path)) {
          return path;
        }
      } catch (e) {
        // Ignore fetch errors
      }
    }
    return null;
  };
})(window);