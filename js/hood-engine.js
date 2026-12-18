(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const TAN_22_5 = Math.tan(Math.PI / 8);

  const HOOD_CONSTANTS = {
    evoFeature: 30,
    evoLip: 30,
    fasciaReturn: 30,
    kFactor: 0.45,
    thickness: 0.9,
    radius: 3.0,
    gap: 1.0,
    defaultMaxSheetWidth: 3000,
    overlap: 250,
    minFemaleWidth: 1000
  };

  const EVO_SETBACKS = {
    300: 100,
    350: 120,
    400: 135,
    450: 135
  };

  const SHEET_STOCK = [
    { code: "CS960S0", desc: "0.9mm Galvanised Steel Sheet 1.5m x 1m",   t: 0.9, len: 1500, wid: 1000, cost: 10.07 },
    { code: "CS961S0", desc: "0.9mm Galvanised Steel Sheet 2m x 1m",     t: 0.9, len: 2000, wid: 1000, cost: 13.42 },
    { code: "CS962S0", desc: "0.9mm Galvanised Steel Sheet 2m x 1.25m",  t: 0.9, len: 2000, wid: 1250, cost: 16.78 },
    { code: "CS963S0", desc: "0.9mm Galvanised Steel Sheet 3m x 1m",     t: 0.9, len: 3000, wid: 1000, cost: 20.14 },
    { code: "CS967S0", desc: "0.9mm Galvanised Steel Sheet 2.5m x 1.25", t: 0.9, len: 2500, wid: 1250, cost: 24.62 },
    { code: "CS905S0", desc: "0.9mm Galvanised Steel Sheet 3m x 1.5m",   t: 0.9, len: 3000, wid: 1500, cost: 29.37 },
    { code: "CS970S0", desc: "1.5mm Galvanised Steel Sheet 1.5m x 1m",   t: 1.5, len: 1500, wid: 1000, cost: 15.54 },
    { code: "CS971S0", desc: "1.5mm Galvanised Steel Sheet 2.25m x 1m",  t: 1.5, len: 2250, wid: 1000, cost: 23.31 },
    { code: "CS972S0", desc: "1.5mm Galv Steel Sheet 2.25m x 1.25m",     t: 1.5, len: 2250, wid: 1250, cost: 29.14 },
    { code: "CS973S0", desc: "1.5mm Galv Steel Sheet 3m x 1.5m",         t: 1.5, len: 3000, wid: 1500, cost: 46.63 }
  ];

  const HOOD_LABELS = {
    "2sided_evo": "2-Sided Evo",
    "3sided_evo": "3-Sided Evo",
    "2sided_evo_fascia": "2-Sided Evo + Fascia",
    "3sided_evo_fascia": "3-Sided Evo + Fascia"
  };

  const hoodCache = new Map();

  function getEvoSetback(size) {
    if (EVO_SETBACKS[size] !== undefined) return EVO_SETBACKS[size];
    if (size <= 325) return 100;
    if (size <= 375) return 120;
    return 135;
  }

  function calculateBendDeduction(t, r, angle) {
    const rad = (angle * Math.PI) / 180;
    const ba = rad * (r + (HOOD_CONSTANTS.kFactor * t));
    const osb = Math.tan(rad / 2) * (r + t);
    return (2 * osb) - ba;
  }

  function computeFlatLength(segments, bendAngles, t, r) {
    const segSum = segments.reduce((a, b) => a + b, 0);
    const totalBD = bendAngles.reduce((acc, ang) => acc + calculateBendDeduction(t, r, ang), 0);
    return segSum - totalBD;
  }

  function canPackPartsOnSheet(parts, sheet) {
    if (parts.length === 0) return true;
    if (parts.length === 1) {
      const p = parts[0];
      return (p.w <= sheet.len && p.h <= sheet.wid) || (p.h <= sheet.len && p.w <= sheet.wid);
    }

    const tryOrder = (ordered) => {
      const freeRects = [{ x: 0, y: 0, w: sheet.len, h: sheet.wid }];
      for (const p of ordered) {
        let bestIdx = -1;
        let bestOrient = null;
        let bestScore = Infinity;

        const orients = [{ pw: p.w, ph: p.h }, { pw: p.h, ph: p.w }];
        for (let i = 0; i < freeRects.length; i++) {
          const r = freeRects[i];
          for (const o of orients) {
            if (o.pw <= r.w + 1e-6 && o.ph <= r.h + 1e-6) {
              const leftoverArea = (r.w * r.h) - (o.pw * o.ph);
              if (leftoverArea < bestScore) {
                bestScore = leftoverArea;
                bestIdx = i;
                bestOrient = o;
              }
            }
          }
        }

        if (bestIdx === -1) return false;

        const r = freeRects.splice(bestIdx, 1)[0];
        const remRightW = r.w - bestOrient.pw;
        const remBotH = r.h - bestOrient.ph;

        if (remRightW * r.h >= remBotH * r.w) {
          if (remRightW > 0.1) freeRects.push({ x: r.x + bestOrient.pw, y: r.y, w: remRightW, h: r.h });
          if (remBotH > 0.1) freeRects.push({ x: r.x, y: r.y + bestOrient.ph, w: bestOrient.pw, h: remBotH });
        } else {
          if (remBotH > 0.1) freeRects.push({ x: r.x, y: r.y + bestOrient.ph, w: r.w, h: remBotH });
          if (remRightW > 0.1) freeRects.push({ x: r.x + bestOrient.pw, y: r.y, w: remRightW, h: bestOrient.ph });
        }
      }
      return true;
    };

    const byMaxSide = [...parts].sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h));
    const byArea = [...parts].sort((a, b) => (b.w * b.h) - (a.w * a.h));
    const byHeight = [...parts].sort((a, b) => b.h - a.h);
    return tryOrder(byMaxSide) || tryOrder(byArea) || tryOrder(byHeight);
  }

  function computeOptimalSheetNesting(partsList, t) {
    const N = partsList.length;
    if (N === 0) return { groups: [], totalCost: 0, totalSheets: 0, warnings: [] };

    const availableSheets = SHEET_STOCK
      .filter(s => Math.abs(s.t - t) < 0.05)
      .sort((a, b) => (a.cost - b.cost) || ((a.len * a.wid) - (b.len * b.wid)));

    const warnings = [];
    if (availableSheets.length === 0) {
      warnings.push(`No ${t} mm sheets available.`);
      return { groups: [], totalCost: 0, totalSheets: 0, warnings };
    }

    const totalMasks = 1 << N;
    const bestSingle = new Array(totalMasks).fill(null);

    for (let mask = 1; mask < totalMasks; mask++) {
      const subParts = [];
      for (let i = 0; i < N; i++) {
        if (mask & (1 << i)) subParts.push(partsList[i]);
      }
      const chosen = availableSheets.find(s => canPackPartsOnSheet(subParts, s));
      if (chosen) bestSingle[mask] = { sheet: chosen, parts: subParts };
    }

    const dpSheets = new Array(totalMasks).fill(Infinity);
    const dpCost = new Array(totalMasks).fill(Infinity);
    const dpChoice = new Array(totalMasks).fill(null);
    dpSheets[0] = 0;
    dpCost[0] = 0;

    for (let mask = 1; mask < totalMasks; mask++) {
      for (let sub = mask; sub > 0; sub = (sub - 1) & mask) {
        if (!bestSingle[sub]) continue;
        const rem = mask ^ sub;
        if (!isFinite(dpSheets[rem])) continue;

        const candSheets = dpSheets[rem] + 1;
        const candCost = dpCost[rem] + bestSingle[sub].sheet.cost;

        const fewerSheets = candSheets < dpSheets[mask];
        const sameSheetsCheaper = (candSheets === dpSheets[mask]) && (candCost < dpCost[mask] - 1e-6);

        if (fewerSheets || sameSheetsCheaper) {
          dpSheets[mask] = candSheets;
          dpCost[mask] = candCost;
          dpChoice[mask] = { sub, entry: bestSingle[sub] };
        }
      }
    }

    const fullMask = totalMasks - 1;
    if (!isFinite(dpCost[fullMask])) {
      const oversized = partsList.filter((p, idx) => !bestSingle[1 << idx]);
      oversized.forEach(p => {
        warnings.push(`${p.label} (${p.w.toFixed(0)} × ${p.h.toFixed(1)} mm) exceeds ${t} mm sheet dimensions.`);
      });
      return { groups: [], totalCost: 0, totalSheets: 0, warnings };
    }

    const sheetInstances = [];
    let cur = fullMask;
    while (cur > 0) {
      const c = dpChoice[cur];
      sheetInstances.push(c.entry);
      cur ^= c.sub;
    }

    const groupMap = new Map();
    sheetInstances.forEach(inst => {
      const code = inst.sheet.code;
      if (!groupMap.has(code)) {
        groupMap.set(code, { sheet: inst.sheet, qty: 0, partBundles: [] });
      }
      const g = groupMap.get(code);
      g.qty += 1;
      g.partBundles.push(inst.parts.map(p => `${p.label} (${p.w.toFixed(0)}×${p.h.toFixed(0)})`).join(" + "));
    });

    return {
      groups: Array.from(groupMap.values()),
      totalCost: dpCost[fullMask],
      totalSheets: sheetInstances.length,
      warnings
    };
  }

  function getMaxWidthForHeight(sheet, reqH) {
    return Math.max(reqH <= sheet.wid ? sheet.len : 0, reqH <= sheet.len ? sheet.wid : 0);
  }

  function buildAlternatingChain(totalW, k, totalFemW) {
    const OV = HOOD_CONSTANTS.overlap;
    const numFem = k - 1;
    let totalMaleW = totalW + 2 * numFem * OV - totalFemW;
    let femTotal = totalFemW;

    if (k === 2 && (totalMaleW % 2 !== 0) && femTotal + 1 <= numFem * 10000) {
      femTotal += 1;
      totalMaleW -= 1;
    }

    const maleWidths = [];
    let remM = totalMaleW;
    for (let i = 0; i < k; i++) {
      const w = (i === k - 1) ? remM : Math.floor(remM / (k - i));
      maleWidths.push(w);
      remM -= w;
    }

    const femWidths = [];
    let remF = femTotal;
    for (let i = 0; i < numFem; i++) {
      const w = (i === numFem - 1) ? remF : Math.floor(remF / (numFem - i));
      femWidths.push(w);
      remF -= w;
    }

    const pieces = [];
    let cursor = 0;
    for (let i = 0; i < k; i++) {
      const mw = maleWidths[i];
      pieces.push({ type: "male", width: mw, xStart: cursor, xEnd: cursor + mw, label: k > 1 ? `Male ${i + 1}` : "Male" });
      cursor += mw;
      if (i < numFem) {
        const fw = femWidths[i];
        const fStart = cursor - OV;
        pieces.push({ type: "female", width: fw, xStart: fStart, xEnd: fStart + fw, label: numFem > 1 ? `Female ${i + 1}` : "Female" });
        cursor = fStart + fw - OV;
      }
    }
    return pieces;
  }

  function optimizeWidthPlansForSection(totalWidth, t, maleHeights, femHeights, fasciaData) {
    const OV = HOOD_CONSTANTS.overlap;
    const MIN_F = HOOD_CONSTANTS.minFemaleWidth;
    const activeSheets = SHEET_STOCK.filter(s => Math.abs(s.t - t) < 0.05);

    const reqMaleH = Math.max(...maleHeights, fasciaData ? fasciaData.flatLen : 0);
    const reqFemH = Math.max(...femHeights, (fasciaData && fasciaData.female) ? fasciaData.female.flatLen : 0);

    const maleCapsSet = new Set();
    const femCapsSet = new Set();
    activeSheets.forEach(s => {
      const mc = getMaxWidthForHeight(s, reqMaleH);
      if (mc > 0) maleCapsSet.add(mc);
      const fc = getMaxWidthForHeight(s, reqFemH);
      if (fc > 0) femCapsSet.add(fc);
    });

    const maleCaps = Array.from(maleCapsSet).sort((a, b) => a - b);
    const femCaps = Array.from(femCapsSet).sort((a, b) => a - b);
    const maxMaleCap = maleCaps.length ? maleCaps[maleCaps.length - 1] : 0;
    const maxFemCap = femCaps.length ? femCaps[femCaps.length - 1] : 0;

    const candidatePlans = [];
    const seenKeys = new Set();
    const addPlan = (pieces) => {
      if (!pieces || pieces.length === 0) return;
      if (pieces.some(p => p.width < 1)) return;
      const key = pieces.map(p => `${p.type}:${p.width}`).join("|");
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      candidatePlans.push(pieces);
    };

    if (totalWidth <= maxMaleCap) {
      addPlan([{ type: "male", width: totalWidth, xStart: 0, xEnd: totalWidth, label: "Male" }]);
    }

    if (totalWidth >= 1750 && maxMaleCap > 0 && maxFemCap > 0) {
      maleCaps.forEach(mCap => {
        const maleW = Math.min(mCap, totalWidth - MIN_F + OV);
        const femW = totalWidth - maleW + OV;
        if (maleW >= 500 && maleW <= maxMaleCap && femW >= MIN_F && femW <= maxFemCap) {
          addPlan([
            { type: "male", width: maleW, xStart: 0, xEnd: maleW, label: "Male" },
            { type: "female", width: femW, xStart: maleW - OV, xEnd: totalWidth, label: "Female" }
          ]);
        }
      });
      femCaps.forEach(fCap => {
        if (fCap < MIN_F) return;
        const femW = Math.min(fCap, totalWidth - 500 + OV);
        const maleW = totalWidth - femW + OV;
        if (maleW >= 500 && maleW <= maxMaleCap && femW >= MIN_F && femW <= maxFemCap) {
          addPlan([
            { type: "male", width: maleW, xStart: 0, xEnd: maleW, label: "Male" },
            { type: "female", width: femW, xStart: maleW - OV, xEnd: totalWidth, label: "Female" }
          ]);
        }
      });
    }

    if (maxMaleCap > 0 && maxFemCap >= MIN_F) {
      const maxK = Math.min(6, Math.ceil(totalWidth / 1000) + 1);
      for (let k = 2; k <= maxK; k++) {
        const numFem = k - 1;
        const maxReach = k * maxMaleCap + numFem * maxFemCap - 2 * numFem * OV;
        const minReach = k * 500 + numFem * MIN_F - 2 * numFem * OV;
        if (totalWidth > maxReach || totalWidth < minReach) continue;

        const sumAll = totalWidth + 2 * numFem * OV;
        maleCaps.forEach(mCap => {
          const totalFemW = Math.max(numFem * MIN_F, sumAll - k * mCap);
          const pieces = buildAlternatingChain(totalWidth, k, totalFemW);
          const valid = pieces.every(p => p.type === "male"
            ? (p.width >= 500 && p.width <= maxMaleCap)
            : (p.width >= MIN_F && p.width <= maxFemCap));
          if (valid) addPlan(pieces);
        });
        femCaps.forEach(fCap => {
          if (fCap < MIN_F) return;
          const totalFemW = Math.min(numFem * fCap, sumAll - k * 500);
          if (totalFemW < numFem * MIN_F) return;
          const pieces = buildAlternatingChain(totalWidth, k, totalFemW);
          const valid = pieces.every(p => p.type === "male"
            ? (p.width >= 500 && p.width <= maxMaleCap)
            : (p.width >= MIN_F && p.width <= maxFemCap));
          if (valid) addPlan(pieces);
        });
      }
    }

    let bestResult = null;
    candidatePlans.forEach(pieces => {
      const parts = [];
      pieces.forEach(p => {
        const hList = p.type === "male" ? maleHeights : femHeights;
        hList.forEach(hVal => {
          parts.push({ label: `${p.label} Hood`, w: p.width, h: hVal });
        });
      });
      if (fasciaData) {
        pieces.forEach(p => {
          const h = (p.type === "female" && fasciaData.female) ? fasciaData.female.flatLen : fasciaData.flatLen;
          parts.push({ label: `${p.label} Fascia`, w: p.width, h });
        });
      }

      const nesting = computeOptimalSheetNesting(parts, t);
      if (nesting.groups.length === 0) return;

      const score = { numPieces: pieces.length, totalSheets: nesting.totalSheets, cost: nesting.totalCost };
      if (!bestResult) {
        bestResult = { pieces, nesting, score };
      } else {
        const fewerPieces = score.numPieces < bestResult.score.numPieces;
        const samePieces = score.numPieces === bestResult.score.numPieces;
        const fewerSheets = samePieces && score.totalSheets < bestResult.score.totalSheets;
        const sameSheetsBetterCost = samePieces && score.totalSheets === bestResult.score.totalSheets && (score.cost - bestResult.score.cost) < -0.005;
        if (fewerPieces || fewerSheets || sameSheetsBetterCost) {
          bestResult = { pieces, nesting, score };
        }
      }
    });

    return { bestResult, maxMaleCap, maxFemCap };
  }

  Evo.calculateHood = function (totalWidth, endplateSize, hoodOption) {
    if (!hoodOption || hoodOption === "none" || !HOOD_LABELS[hoodOption]) return null;

    const cacheKey = `${hoodOption}|${Math.round(totalWidth)}|${endplateSize}`;
    if (hoodCache.has(cacheKey)) return hoodCache.get(cacheKey);

    const isTwoSided = hoodOption.startsWith("2sided");
    const includeFascia = hoodOption.endsWith("_fascia");

    const t = HOOD_CONSTANTS.thickness;
    const r = HOOD_CONSTANTS.radius;
    const fOffset = HOOD_CONSTANTS.gap + t;
    const featVal = HOOD_CONSTANTS.evoFeature;
    const lipVal = HOOD_CONSTANTS.evoLip;
    const size = endplateSize;
    const setbackVal = getEvoSetback(size);

    const chamferLeg = 0.25 * size;
    const topInt = 0.75 * size;
    const chamferInt = chamferLeg * Math.SQRT2;
    const botInt = Math.max(5, topInt - setbackVal);

    let maleFlat, femaleFlat, epVert;
    if (isTwoSided) {
      const vertInt = 0.75 * size;
      epVert = vertInt + chamferLeg;
      const mVert = vertInt + t + (t * TAN_22_5);
      const mChamfer = chamferInt + (2 * t * TAN_22_5);
      const mBot = botInt + (t * TAN_22_5);
      const maleSegs = [featVal, mVert, mChamfer, mBot, lipVal];
      const angles = [90, 45, 45, 90];
      maleFlat = computeFlatLength(maleSegs, angles, t, r);

      const fVert = mVert - (fOffset * (1 - TAN_22_5));
      const fChamfer = mChamfer + (2 * fOffset * TAN_22_5);
      const fBot = mBot - (fOffset * (1 - TAN_22_5));
      const femSegs = [Math.max(10, featVal - fOffset), fVert, fChamfer, fBot, Math.max(10, lipVal - fOffset)];
      femaleFlat = computeFlatLength(femSegs, angles, t, r);
    } else {
      const vertInt = 0.50 * size;
      epVert = vertInt + (2 * chamferLeg);
      const mTop = topInt + (t * TAN_22_5);
      const mChamfer = chamferInt + (2 * t * TAN_22_5);
      const mVert = vertInt + (2 * t * TAN_22_5);
      const mBot = botInt + (t * TAN_22_5);
      const maleSegs = [featVal, mTop, mChamfer, mVert, mChamfer, mBot, lipVal];
      const angles = [90, 45, 45, 45, 45, 90];
      maleFlat = computeFlatLength(maleSegs, angles, t, r);

      const fTop = topInt + ((t + fOffset) * TAN_22_5) - fOffset;
      const fChamfer = mChamfer + (2 * fOffset * TAN_22_5);
      const fVert = mVert + (2 * fOffset * TAN_22_5);
      const fBot = mBot - (fOffset * (1 - TAN_22_5));
      const femSegs = [Math.max(10, featVal - fOffset), fTop, fChamfer, fVert, fChamfer, fBot, Math.max(10, lipVal - fOffset)];
      femaleFlat = computeFlatLength(femSegs, angles, t, r);
    }

    let fasciaData = null;
    if (includeFascia) {
      const fRet = HOOD_CONSTANTS.fasciaReturn;
      const fFlat = computeFlatLength([fRet + t, epVert + t], [90], t, r);
      const ffFlat = computeFlatLength([fRet + t + fOffset, epVert + t + fOffset], [90], t, r);
      fasciaData = { flatLen: fFlat, female: { flatLen: ffFlat } };
    }

    const opt = optimizeWidthPlansForSection(totalWidth, t, [maleFlat], [femaleFlat], fasciaData);
    let nesting;
    let pieces;
    if (opt.bestResult) {
      nesting = opt.bestResult.nesting;
      pieces = opt.bestResult.pieces;
    } else {
      const cap = opt.maxMaleCap > 0 ? opt.maxMaleCap : HOOD_CONSTANTS.defaultMaxSheetWidth;
      pieces = totalWidth <= cap
        ? [{ type: "male", width: totalWidth, label: "Male" }]
        : buildAlternatingChain(totalWidth, 2, Math.max(HOOD_CONSTANTS.minFemaleWidth, totalWidth + 2 * HOOD_CONSTANTS.overlap - 2 * cap));
      const parts = [];
      pieces.forEach(p => parts.push({ label: `${p.label} Hood`, w: p.width, h: p.type === "male" ? maleFlat : femaleFlat }));
      if (fasciaData) {
        pieces.forEach(p => parts.push({ label: `${p.label} Fascia`, w: p.width, h: p.type === "female" ? fasciaData.female.flatLen : fasciaData.flatLen }));
      }
      nesting = computeOptimalSheetNesting(parts, t);
    }

    const result = {
      hoodOption,
      label: HOOD_LABELS[hoodOption],
      totalWidth,
      endplateSize: size,
      thickness: t,
      maleFlat,
      femaleFlat,
      fasciaFlat: fasciaData ? fasciaData.flatLen : 0,
      pieces,
      nesting,
      totalCost: nesting.totalCost
    };

    hoodCache.set(cacheKey, result);
    return result;
  };

  // Hook into Evo.calculateBOM so existing files need minimal changes
  const baseCalculateBOM = Evo.calculateBOM;
  if (typeof baseCalculateBOM === "function") {
    Evo.calculateBOM = function (w, h, opts) {
      const res = baseCalculateBOM.call(Evo, w, h, opts);
      if (!res || !res.valid) return res;

      const hoodOption = (opts && opts.hoodOption !== undefined)
        ? opts.hoodOption
        : (document.getElementById("hoodOption")?.value || "none");
      const hoodOnly = (opts && opts.hoodOnly !== undefined)
        ? !!opts.hoodOnly
        : !!document.getElementById("hoodOnlyFilter")?.checked;

      if ((!hoodOption || hoodOption === "none") && !hoodOnly) {
        return res;
      }

      const hoodLines = [];
      let hoodCost = 0;
      let hoodRes = null;

      if (hoodOption && hoodOption !== "none") {
        hoodRes = Evo.calculateHood(res.overallEndplatesMm, res.endplateRes.size, hoodOption);
        if (hoodRes) {
          hoodCost = hoodRes.totalCost;
          if (hoodRes.nesting.groups.length) {
            hoodRes.nesting.groups.forEach(g => {
              const lineCost = g.sheet.cost * g.qty;
              hoodLines.push({
                code: g.sheet.code,
                desc: `Hood Sheet: ${g.sheet.desc}`,
                qty: g.qty,
                lenMm: 0,
                matCost: lineCost,
                waste: 0,
                lineTotal: lineCost,
                ruleTag: `${hoodRes.label} (${Math.round(res.overallEndplatesMm)}mm)`,
                ruleClass: "pill-w",
                wasteRule: g.partBundles.join(" | "),
                omitted: false,
                rowTypeClass: "lookup-row"
              });
            });
          } else {
            hoodLines.push({
              code: "HOOD",
              desc: `${hoodRes.label}: ${(hoodRes.nesting.warnings || []).join(" ") || "Sheet size exceeded"}`,
              qty: 0,
              lenMm: 0,
              matCost: 0,
              waste: 0,
              lineTotal: 0,
              ruleTag: "Out of Sheet Size",
              ruleClass: "pill-na",
              wasteRule: "N/A",
              omitted: true,
              rowTypeClass: ""
            });
          }
        }
      } else if (hoodOnly) {
        hoodLines.push({
          code: "HOOD",
          desc: "No Hood selected (choose a Hood option from toolbar)",
          qty: 0,
          lenMm: 0,
          matCost: 0,
          waste: 0,
          lineTotal: 0,
          ruleTag: "Hood Only Filter",
          ruleClass: "pill-na",
          wasteRule: "N/A",
          omitted: true,
          rowTypeClass: ""
        });
      }

      if (hoodOnly) {
        res.lines = hoodLines;
        res.materialTotal = hoodCost;
        res.wasteTotal = 0;
        res.bomCost = hoodCost;
      } else {
        res.lines = res.lines.concat(hoodLines);
        res.materialTotal += hoodCost;
        res.bomCost = res.materialTotal + res.wasteTotal;
      }

      const occCounts = {};
      res.lines.forEach(l => {
        const base = `${l.code}|${l.desc}`;
        occCounts[base] = (occCounts[base] || 0) + 1;
        l.lineKey = `${base}#${occCounts[base]}`;
      });

      const mFrac = Math.min(0.95, Math.max(0, (opts?.marginPct || 0) / 100));
      const dFrac = Math.min(0.95, Math.max(0, (opts?.discountPct || 0) / 100));
      res.netCost = res.bomCost / (1 - mFrac);
      res.retailPrice = res.netCost / (1 - dFrac);
      res.displayPrice = Evo.state.activePriceView === "net"
        ? res.netCost
        : (Evo.state.activePriceView === "retail"
            ? res.retailPrice
            : (Evo.state.activePriceView === "mfg" ? res.mfgTimeMin : res.bomCost));
      res.hoodRes = hoodRes;

      return res;
    };
  }
})(window);