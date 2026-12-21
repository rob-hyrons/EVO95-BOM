(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const norm = Evo.norm;
  const num = Evo.num;

  const AUTO_STOCK_PATHS = [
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

  function extractPackCount(stockType) {
    const s = String(stockType || "");
    const m = s.match(/(\d[\d,]*)\s*per\s*pack/i);
    if (m) {
      const v = parseFloat(m[1].replace(/,/g, ""));
      if (v > 0) return v;
    }
    return 0;
  }

  function isPerMetreStockType(stockType) {
    return /per\s*(?:component\s*)?met(?:re|er)/i.test(String(stockType || ""));
  }

  function findStockSheet(wb) {
    const names = wb.SheetNames || [];
    const preferred = names.find(n => norm(n) === "warehouse_stock" || norm(n) === "warehouse stock");
    if (preferred) return wb.Sheets[preferred];

    for (const n of names) {
      const ws = wb.Sheets[n];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
      if (rows.length && rows[0].some(c => norm(c).includes("stock reference"))) {
        return ws;
      }
    }
    return null;
  }

  Evo.isWarehouseStockWorkbook = function (wb) {
    return !!findStockSheet(wb);
  };

  function convertStockRowCost(stockRow, targetUnit, fallbackLenM) {
    let convertedCost = stockRow.costEach;
    let convNote = `${stockRow.stockType || "EACH"} (£${stockRow.costEach.toFixed(2)})`;

    const packQty = extractPackCount(stockRow.stockType);
    if (packQty > 0) {
      convertedCost = stockRow.costEach / packQty;
      convNote = `£${stockRow.costEach.toFixed(2)} ÷ ${packQty}/pack`;
    } else if (targetUnit === "£ / m") {
      if (isPerMetreStockType(stockRow.stockType)) {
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

  Evo.parseStockWorkbook = function (wb, sourceName) {
    const ws = findStockSheet(wb);
    if (!ws) {
      alert("Could not find a Warehouse_Stock worksheet in this Excel file.");
      return false;
    }

    const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    if (rawRows.length < 2) {
      alert("The Warehouse_Stock sheet appears to be empty.");
      return false;
    }

    const hdr = rawRows[0].map(h => norm(h));
    const findCol = (needle, fallbackIdx) => {
      const idx = hdr.findIndex(h => h.includes(needle));
      return idx >= 0 ? idx : fallbackIdx;
    };

    const colRef = findCol("stock reference", 0);
    const colDesc = findCol("description", 1);
    const colInStock = findCol("in stock", 2);
    const colType = findCol("stock type", 3);
    const colCost = findCol("cost each", 4);
    const colAllowSales = findCol("allow sales", 7);

    const stockMap = new Map();
    const stockList = [];

    for (let r = 1; r < rawRows.length; r++) {
      const row = rawRows[r];
      const code = String(row[colRef] ?? "").trim();
      const desc = String(row[colDesc] ?? "").trim();
      if (!code && !desc) continue;

      const inStock = num(row[colInStock]);
      const stockType = String(row[colType] ?? "").trim();
      const costEach = num(row[colCost]);
      const allowSales = parseAllowSales(row[colAllowSales]);

      const entry = { code, desc, inStock, stockType, costEach, allowSales, rowNum: r + 1 };
      if (code) {
        stockMap.set(code.toUpperCase(), entry);
        stockList.push(entry);
      }
    }

    const appData = Evo.state.appData;
    const syncReport = [];

    const recordCheck = (code, desc, group, unit, oldCost, stockRow, applyFn, fallbackLenM) => {
      const key = String(code || "").trim().toUpperCase();
      if (!key) return;
      if (!stockRow) {
        syncReport.push({
          code, desc, group, status: "Not in Sheet",
          oldCost, newCost: oldCost, unit, note: "Kept current BOM cost"
        });
        return;
      }
      if (!stockRow.allowSales) {
        syncReport.push({
          code, desc, group, status: "Col H = FALSE",
          oldCost, newCost: oldCost, unit, note: "Skipped (Allow Sales = FALSE)"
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
        note: conv.note
      });
    };

    // 1. Axles
    (appData.axles || []).forEach(a => {
      const key = String(a.code || "").trim().toUpperCase();
      const row = stockMap.get(key);
      recordCheck(a.code, a.desc, "Axle", "£ / bar", a.barPrice, row, (newCost, sr) => {
        if (isPerMetreStockType(sr.stockType)) {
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

    // 5. All Editable Components (Evo 95, Evo 75 22G/20G, Powder Coating PC704C0-PC707C0, Somfy, Ellard, WSE, Fixings)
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
        alert("Failed to read Warehouse_Stock workbook: " + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  Evo.tryAutoLoadStockWorkbook = async function () {
    if (typeof XLSX === "undefined") return null;
    for (const path of AUTO_STOCK_PATHS) {
      try {
        const resp = await fetch(path, { cache: "no-store" });
        if (!resp.ok) continue;
        const buf = await resp.arrayBuffer();
        const wb = XLSX.read(new Uint8Array(buf), { type: "array" });
        if (Evo.parseStockWorkbook(wb, path)) {
          return path;
        }
      } catch (e) {
        // Ignore fetch errors (file not in repo yet)
      }
    }
    return null;
  };
})(window);