(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const escapeHtml = Evo.escapeHtml;
  const fmtGBP = Evo.fmtGBP;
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

  Evo.getHoodSheetStock = function () { return SHEET_STOCK; };
  Evo.clearHoodCache = function () { hoodCache.clear(); };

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

  function packPartsOnSheet(parts, sheet) {
    if (parts.length === 0) return [];
    if (parts.length === 1) {
      const p = parts[0];
      if (p.w <= sheet.len && p.h <= sheet.wid) {
        return [{ label: p.label, origW: p.w, origH: p.h, x: 0, y: 0, w: p.w, h: p.h, rotated: false }];
      }
      if (p.h <= sheet.len && p.w <= sheet.wid) {
        return [{ label: p.label, origW: p.w, origH: p.h, x: 0, y: 0, w: p.h, h: p.w, rotated: true }];
      }
      return null;
    }

    const sheetArea = sheet.len * sheet.wid;
    let totalArea = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!((p.w <= sheet.len && p.h <= sheet.wid) || (p.h <= sheet.len && p.w <= sheet.wid))) {
        return null;
      }
      totalArea += p.w * p.h;
    }
    if (totalArea > sheetArea + 1e-6) return null;

    const tryOrder = (ordered) => {
      const freeRects = [{ x: 0, y: 0, w: sheet.len, h: sheet.wid }];
      const placements = [];
      for (const p of ordered) {
        let bestIdx = -1;
        let bestOrient = null;
        let bestScore = Infinity;

        const orients = [
          { pw: p.w, ph: p.h, rotated: false },
          { pw: p.h, ph: p.w, rotated: true }
        ];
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

        if (bestIdx === -1) return null;

        const r = freeRects.splice(bestIdx, 1)[0];
        placements.push({
          label: p.label,
          origW: p.w,
          origH: p.h,
          x: r.x,
          y: r.y,
          w: bestOrient.pw,
          h: bestOrient.ph,
          rotated: bestOrient.rotated
        });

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
      return placements;
    };

    const byMaxSide = [...parts].sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h));
    let res = tryOrder(byMaxSide);
    if (res) return res;
    const byArea = [...parts].sort((a, b) => (b.w * b.h) - (a.w * a.h));
    res = tryOrder(byArea);
    if (res) return res;
    const byHeight = [...parts].sort((a, b) => b.h - a.h);
    return tryOrder(byHeight);
  }

  function canPackPartsOnSheet(parts, sheet) {
    return packPartsOnSheet(parts, sheet) !== null;
  }

  function greedyPackSheets(partsList, availableSheets) {
    const remaining = [...partsList].sort((a, b) => (b.w * b.h) - (a.w * a.h));
    const sheetInstances = [];
    let totalCost = 0;

    while (remaining.length > 0) {
      let bestBatch = null;
      for (const s of availableSheets) {
        if (!canPackPartsOnSheet([remaining[0]], s)) continue;
        const batch = [remaining[0]];
        for (let i = 1; i < remaining.length; i++) {
          batch.push(remaining[i]);
          if (!canPackPartsOnSheet(batch, s)) batch.pop();
        }
        if (!bestBatch ||
            batch.length > bestBatch.parts.length ||
            (batch.length === bestBatch.parts.length && s.cost < bestBatch.sheet.cost)) {
          bestBatch = { sheet: s, parts: batch };
        }
      }
      if (!bestBatch) {
        return {
          groups: [],
          instances: [],
          totalCost: 0,
          totalSheets: 0,
          warnings: [`${remaining[0].label} (${remaining[0].w.toFixed(0)} × ${remaining[0].h.toFixed(1)} mm) exceeds sheet dimensions.`]
        };
      }
      bestBatch.placements = packPartsOnSheet(bestBatch.parts, bestBatch.sheet) || [];
      sheetInstances.push(bestBatch);
      totalCost += bestBatch.sheet.cost;
      bestBatch.parts.forEach(p => {
        const idx = remaining.indexOf(p);
        if (idx >= 0) remaining.splice(idx, 1);
      });
    }

    const groupMap = new Map();
    sheetInstances.forEach(inst => {
      const code = inst.sheet.code;
      if (!groupMap.has(code)) groupMap.set(code, { sheet: inst.sheet, qty: 0, partBundles: [] });
      const g = groupMap.get(code);
      g.qty += 1;
      g.partBundles.push(inst.parts.map(p => `${p.label} (${p.w.toFixed(0)}×${p.h.toFixed(0)})`).join(" + "));
    });
    return {
      groups: Array.from(groupMap.values()),
      instances: sheetInstances,
      totalCost,
      totalSheets: sheetInstances.length,
      warnings: []
    };
  }

  function computeOptimalSheetNesting(partsList, t) {
    const N = partsList.length;
    if (N === 0) return { groups: [], instances: [], totalCost: 0, totalSheets: 0, warnings: [] };

    const availableSheets = SHEET_STOCK
      .filter(s => Math.abs(s.t - t) < 0.05)
      .sort((a, b) => (a.cost - b.cost) || ((a.len * a.wid) - (b.len * b.wid)));

    const warnings = [];
    if (availableSheets.length === 0) {
      warnings.push(`No ${t} mm sheets available.`);
      return { groups: [], instances: [], totalCost: 0, totalSheets: 0, warnings };
    }

    if (N > 10) {
      return greedyPackSheets(partsList, availableSheets);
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
      if (bestSingle[mask]) {
        dpSheets[mask] = 1;
        dpCost[mask] = bestSingle[mask].sheet.cost;
        dpChoice[mask] = { sub: mask, entry: bestSingle[mask] };
        continue;
      }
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
      return { groups: [], instances: [], totalCost: 0, totalSheets: 0, warnings };
    }

    const sheetInstances = [];
    let cur = fullMask;
    while (cur > 0) {
      const c = dpChoice[cur];
      const placements = packPartsOnSheet(c.entry.parts, c.entry.sheet) || [];
      sheetInstances.push({
        sheet: c.entry.sheet,
        parts: c.entry.parts,
        placements
      });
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
      instances: sheetInstances,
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

    const evaluatePlans = (plans) => {
      let bestResult = null;
      for (const pieces of plans) {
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
        if (nesting.groups.length === 0) continue;

        const score = { numPieces: pieces.length, totalSheets: nesting.totalSheets, cost: nesting.totalCost };
        if (!bestResult ||
            score.totalSheets < bestResult.score.totalSheets ||
            (score.totalSheets === bestResult.score.totalSheets && (score.cost - bestResult.score.cost) < -0.005)) {
          bestResult = { pieces, nesting, score };
        }
      }
      return bestResult;
    };

    if (totalWidth <= maxMaleCap) {
      const res1 = evaluatePlans([[{ type: "male", width: totalWidth, xStart: 0, xEnd: totalWidth, label: "Male" }]]);
      if (res1) return { bestResult: res1, maxMaleCap, maxFemCap };
    }

    if (totalWidth >= 1750 && maxMaleCap > 0 && maxFemCap > 0) {
      const seen2 = new Set();
      const plans2 = [];
      const addPlan2 = (pieces) => {
        if (pieces.some(p => p.width < 1)) return;
        const key = pieces.map(p => `${p.type}:${p.width}`).join("|");
        if (!seen2.has(key)) { seen2.add(key); plans2.push(pieces); }
      };
      maleCaps.forEach(mCap => {
        const maleW = Math.min(mCap, totalWidth - MIN_F + OV);
        const femW = totalWidth - maleW + OV;
        if (maleW >= 500 && maleW <= maxMaleCap && femW >= MIN_F && femW <= maxFemCap) {
          addPlan2([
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
          addPlan2([
            { type: "male", width: maleW, xStart: 0, xEnd: maleW, label: "Male" },
            { type: "female", width: femW, xStart: maleW - OV, xEnd: totalWidth, label: "Female" }
          ]);
        }
      });
      const res2 = evaluatePlans(plans2);
      if (res2) return { bestResult: res2, maxMaleCap, maxFemCap };
    }

    if (maxMaleCap > 0 && maxFemCap >= MIN_F) {
      const maxK = Math.min(6, Math.ceil(totalWidth / 1000) + 1);
      for (let k = 2; k <= maxK; k++) {
        const numFem = k - 1;
        const maxReach = k * maxMaleCap + numFem * maxFemCap - 2 * numFem * OV;
        const minReach = k * 500 + numFem * MIN_F - 2 * numFem * OV;
        if (totalWidth > maxReach || totalWidth < minReach) continue;

        const seenK = new Set();
        const plansK = [];
        const addPlanK = (pieces) => {
          if (pieces.some(p => p.width < 1)) return;
          const key = pieces.map(p => `${p.type}:${p.width}`).join("|");
          if (!seenK.has(key)) { seenK.add(key); plansK.push(pieces); }
        };

        const sumAll = totalWidth + 2 * numFem * OV;
        maleCaps.forEach(mCap => {
          const totalFemW = Math.max(numFem * MIN_F, sumAll - k * mCap);
          const pieces = buildAlternatingChain(totalWidth, k, totalFemW);
          const valid = pieces.every(p => p.type === "male"
            ? (p.width >= 500 && p.width <= maxMaleCap)
            : (p.width >= MIN_F && p.width <= maxFemCap));
          if (valid) addPlanK(pieces);
        });
        femCaps.forEach(fCap => {
          if (fCap < MIN_F) return;
          const totalFemW = Math.min(numFem * fCap, sumAll - k * 500);
          if (totalFemW < numFem * MIN_F) return;
          const pieces = buildAlternatingChain(totalWidth, k, totalFemW);
          const valid = pieces.every(p => p.type === "male"
            ? (p.width >= 500 && p.width <= maxMaleCap)
            : (p.width >= MIN_F && p.width <= maxFemCap));
          if (valid) addPlanK(pieces);
        });

        const resK = evaluatePlans(plansK);
        if (resK) return { bestResult: resK, maxMaleCap, maxFemCap };
      }
    }

    return { bestResult: null, maxMaleCap, maxFemCap };
  }

  Evo.calculateHood = function (totalWidth, endplateSize, hoodOption) {
    if (!hoodOption || hoodOption === "none" || !HOOD_LABELS[hoodOption]) return null;

    const cacheKey = `${hoodOption}|${Math.round(totalWidth)}|${endplateSize}`;
    if (hoodCache.has(cacheKey)) return hoodCache.get(cacheKey);

    const isTwoSided = hoodOption.startsWith("2sided");
    const includeFascia = hoodOption.endsWith("_fascia");

    const t = HOOD_CONSTANTS.thickness;
    const r = HOOD_CONSTANTS.radius;
    const gap = HOOD_CONSTANTS.gap;
    const fOffset = gap + t;
    const featVal = HOOD_CONSTANTS.evoFeature;
    const lipVal = HOOD_CONSTANTS.evoLip;
    const size = endplateSize;
    const setbackVal = getEvoSetback(size);

    const chamferLeg = 0.25 * size;
    const topInt = 0.75 * size;
    const chamferInt = chamferLeg * Math.SQRT2;
    const botInt = Math.max(5, topInt - setbackVal);

    let maleFlat, femaleFlat, epVert, maleInt, maleExt, femExt;
    if (isTwoSided) {
      const vertInt = 0.75 * size;
      epVert = vertInt + chamferLeg;
      maleInt = { top: topInt, chamfer: chamferInt, vert: vertInt, bot: botInt, chamferLeg };
      const mVert = vertInt + t + (t * TAN_22_5);
      const mChamfer = chamferInt + (2 * t * TAN_22_5);
      const mBot = botInt + (t * TAN_22_5);
      maleExt = { feature: featVal, vert: mVert, chamfer: mChamfer, bot: mBot, lip: lipVal };
      const maleSegs = [featVal, mVert, mChamfer, mBot, lipVal];
      const angles = [90, 45, 45, 90];
      maleFlat = computeFlatLength(maleSegs, angles, t, r);

      const fVert = mVert - (fOffset * (1 - TAN_22_5));
      const fChamfer = mChamfer + (2 * fOffset * TAN_22_5);
      const fBot = mBot - (fOffset * (1 - TAN_22_5));
      femExt = {
        feature: Math.max(10, featVal - fOffset),
        vert: fVert,
        chamfer: fChamfer,
        bot: fBot,
        lip: Math.max(10, lipVal - fOffset)
      };
      const femSegs = [femExt.feature, fVert, fChamfer, fBot, femExt.lip];
      femaleFlat = computeFlatLength(femSegs, angles, t, r);
    } else {
      const vertInt = 0.50 * size;
      epVert = vertInt + (2 * chamferLeg);
      maleInt = { top: topInt, chamfer: chamferInt, vert: vertInt, bot: botInt, chamferLeg };
      const mTop = topInt + (t * TAN_22_5);
      const mChamfer = chamferInt + (2 * t * TAN_22_5);
      const mVert = vertInt + (2 * t * TAN_22_5);
      const mBot = botInt + (t * TAN_22_5);
      maleExt = { feature: featVal, top: mTop, chamfer: mChamfer, vert: mVert, bot: mBot, lip: lipVal };
      const maleSegs = [featVal, mTop, mChamfer, mVert, mChamfer, mBot, lipVal];
      const angles = [90, 45, 45, 45, 45, 90];
      maleFlat = computeFlatLength(maleSegs, angles, t, r);

      const fTop = topInt + ((t + fOffset) * TAN_22_5) - fOffset;
      const fChamfer = mChamfer + (2 * fOffset * TAN_22_5);
      const fVert = mVert + (2 * fOffset * TAN_22_5);
      const fBot = mBot - (fOffset * (1 - TAN_22_5));
      femExt = {
        feature: Math.max(10, featVal - fOffset),
        top: fTop,
        chamfer: fChamfer,
        vert: fVert,
        bot: fBot,
        lip: Math.max(10, lipVal - fOffset)
      };
      const femSegs = [femExt.feature, fTop, fChamfer, fVert, fChamfer, fBot, femExt.lip];
      femaleFlat = computeFlatLength(femSegs, angles, t, r);
    }

    let fasciaData = null;
    if (includeFascia) {
      const fRet = HOOD_CONSTANTS.fasciaReturn;
      const fFlat = computeFlatLength([fRet + t, epVert + t], [90], t, r);
      const ffFlat = computeFlatLength([fRet + t + fOffset, epVert + t + fOffset], [90], t, r);
      fasciaData = { height: epVert, returnLen: fRet, flatLen: fFlat, female: { flatLen: ffFlat } };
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
        ? [{ type: "male", width: totalWidth, xStart: 0, xEnd: totalWidth, label: "Male" }]
        : buildAlternatingChain(totalWidth, 2, Math.max(HOOD_CONSTANTS.minFemaleWidth, totalWidth + 2 * HOOD_CONSTANTS.overlap - 2 * cap));
      const parts = [];
      pieces.forEach(p => parts.push({ label: `${p.label} Hood`, w: p.width, h: p.type === "male" ? maleFlat : femaleFlat }));
      if (fasciaData) {
        pieces.forEach(p => parts.push({ label: `${p.label} Fascia`, w: p.width, h: p.type === "female" ? fasciaData.female.flatLen : fasciaData.flatLen }));
      }
      nesting = computeOptimalSheetNesting(parts, t);
    }

    const hasFemale = pieces.some(p => p.type === "female");
    if (fasciaData && !hasFemale) fasciaData.female = null;

    let hoodAreaM2 = 0;
    let fasciaAreaM2 = 0;
    pieces.forEach(p => {
      const hHood = p.type === "male" ? maleFlat : femaleFlat;
      hoodAreaM2 += (p.width * hHood) / 1e6;
      if (fasciaData) {
        const hFascia = (p.type === "female" && fasciaData.female) ? fasciaData.female.flatLen : fasciaData.flatLen;
        fasciaAreaM2 += (p.width * hFascia) / 1e6;
      }
    });

    const result = {
      hoodOption,
      label: HOOD_LABELS[hoodOption],
      isTwoSided,
      includeFascia,
      hasFemale,
      totalWidth,
      endplateSize: size,
      epTop: size,
      epVert,
      setback: setbackVal,
      thickness: t,
      radius: r,
      gap,
      fOffset,
      maleInt,
      maleExt,
      femExt,
      maleFlat,
      femaleFlat: hasFemale ? femaleFlat : 0,
      fasciaData,
      fasciaFlat: fasciaData ? fasciaData.flatLen : 0,
      fasciaFemaleFlat: (fasciaData && fasciaData.female) ? fasciaData.female.flatLen : 0,
      hoodAreaM2,
      fasciaAreaM2,
      pieces,
      nesting,
      totalCost: nesting.totalCost
    };

    hoodCache.set(cacheKey, result);
    return result;
  };

  // =========================================================================
  // HOOD SECTION VIEW, PLAN VIEW & CUTTING PATTERN SVG GENERATORS
  // =========================================================================
  function buildRoundedSvgPath(pts, radii, toScreen) {
    if (!pts || pts.length < 2) return "";
    const sPts = pts.map(p => toScreen(p.x, p.y));
    let d = `M ${sPts[0].x.toFixed(2)} ${sPts[0].y.toFixed(2)}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const vInX = pts[i].x - pts[i - 1].x;
      const vInY = pts[i].y - pts[i - 1].y;
      const vOutX = pts[i + 1].x - pts[i].x;
      const vOutY = pts[i + 1].y - pts[i].y;
      const lenIn = Math.hypot(vInX, vInY) || 1;
      const lenOut = Math.hypot(vOutX, vOutY) || 1;
      const rSafe = Math.min(radii[i - 1] || 0, lenIn * 0.45, lenOut * 0.45);
      const pA = toScreen(pts[i].x - (vInX / lenIn) * rSafe, pts[i].y - (vInY / lenIn) * rSafe);
      const pB = toScreen(pts[i].x + (vOutX / lenOut) * rSafe, pts[i].y + (vOutY / lenOut) * rSafe);
      d += ` L ${pA.x.toFixed(2)} ${pA.y.toFixed(2)} Q ${sPts[i].x.toFixed(2)} ${sPts[i].y.toFixed(2)} ${pB.x.toFixed(2)} ${pB.y.toFixed(2)}`;
    }
    const last = sPts[sPts.length - 1];
    d += ` L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`;
    return d;
  }

  Evo.buildHoodSectionSVG = function (hoodRes) {
    const h = hoodRes;
    const t = h.thickness;
    const r = h.radius;
    const fOffset = h.fOffset;
    const bendR = r + t;
    const isTwoSided = h.isTwoSided;
    const showFemale = h.hasFemale;
    const fasciaData = h.fasciaData;
    const epTop = h.epTop;
    const epVert = h.epVert;
    const setback = h.setback;
    const mInt = h.maleInt;
    const mExt = h.maleExt;
    const fExt = h.femExt;

    const svgW = 860;
    const svgH = 430;
    const hoodRightX = epTop + t + (showFemale ? fOffset : 0) + (isTwoSided ? mExt.feature : 0);
    const gapToFascia = 115;
    const fasciaX = hoodRightX + gapToFascia;

    const minX = -92;
    const maxX = fasciaData ? (fasciaX + fasciaData.returnLen + t + 55) : (hoodRightX + 68);
    const minY = isTwoSided ? -42 : (-mExt.feature - 36);
    const maxY = epVert + 84;

    const pad = 24;
    const scale = Math.min((svgW - pad * 2) / (maxX - minX), (svgH - pad * 2) / (maxY - minY));
    const panX = pad + ((svgW - pad * 2) - (maxX - minX) * scale) / 2 - minX * scale;
    const panY = pad + ((svgH - pad * 2) - (maxY - minY) * scale) / 2 - minY * scale;

    const toS = (wx, wy) => ({ x: wx * scale + panX, y: wy * scale + panY });
    const strokeW = Math.max(2.0, t * scale * 1.4);

    const cLeg = mInt.chamferLeg;
    const epPts = isTwoSided
      ? [
          { x: 0, y: t }, { x: epTop, y: t },
          { x: epTop, y: t + epVert - cLeg }, { x: epTop - cLeg, y: t + epVert },
          { x: setback, y: t + epVert }, { x: setback, y: t }
        ]
      : [
          { x: 0, y: t }, { x: epTop - cLeg, y: t },
          { x: epTop, y: t + cLeg }, { x: epTop, y: t + epVert - cLeg },
          { x: epTop - cLeg, y: t + epVert }, { x: setback, y: t + epVert }, { x: setback, y: t }
        ];
    const epSvgPts = epPts.map(p => toS(p.x, p.y));
    const epPathD = epSvgPts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");

    const wallT = toS(0, minY + 14);
    const wallB = toS(0, epVert + 70);
    let ceilSvg = "";
    if (isTwoSided) {
      const cL = toS(-35, 0);
      const cR = toS(epTop + 70, 0);
      ceilSvg = `<line x1="${cL.x.toFixed(1)}" y1="${cL.y.toFixed(1)}" x2="${cR.x.toFixed(1)}" y2="${cR.y.toFixed(1)}" stroke="#334155" stroke-width="0.9" />
                 <text x="${(cL.x + 8).toFixed(1)}" y="${(cL.y - 6).toFixed(1)}" font-size="10.5" fill="#475569" font-family="sans-serif">Ceiling</text>`;
    }

    const traceHood = (dims, isFem) => {
      const pts = [];
      const radii = [];
      if (isTwoSided) {
        const topY = isFem ? (t + fOffset) : t;
        const frontX = isFem ? (epTop + t + fOffset) : (epTop + t);
        pts.push({ x: frontX + dims.feature, y: topY });
        pts.push({ x: frontX, y: topY }); radii.push(bendR);
        pts.push({ x: frontX, y: topY + dims.vert }); radii.push(bendR);
        const cDx = dims.chamfer / Math.SQRT2;
        pts.push({ x: frontX - cDx, y: topY + dims.vert + cDx }); radii.push(bendR);
        pts.push({ x: frontX - cDx - dims.bot, y: topY + dims.vert + cDx }); radii.push(bendR);
        pts.push({ x: frontX - cDx - dims.bot, y: topY + dims.vert + cDx + dims.lip });
      } else {
        const cy = isFem ? -fOffset : 0;
        const cx = isFem ? fOffset : 0;
        pts.push({ x: cx, y: cy - dims.feature });
        pts.push({ x: cx, y: cy }); radii.push(bendR);
        const cDx = dims.chamfer / Math.SQRT2;
        const p1 = { x: cx + dims.top, y: cy };
        const p2 = { x: p1.x + cDx, y: p1.y + cDx };
        const p3 = { x: p2.x, y: p2.y + dims.vert };
        const p4 = { x: p3.x - cDx, y: p3.y + cDx };
        const p5 = { x: p4.x - dims.bot, y: p4.y };
        pts.push(p1, p2, p3, p4, p5, { x: p5.x, y: p5.y + dims.lip });
        radii.push(bendR, bendR, bendR, bendR, bendR);
      }
      return buildRoundedSvgPath(pts, radii, toS);
    };

    const malePathD = traceHood(mExt, false);
    const femPathD = showFemale ? traceHood(fExt, true) : "";

    let fasciaSvg = "";
    if (fasciaData) {
      const fH = fasciaData.height;
      const fR = fasciaData.returnLen;
      const fyTop = t;
      const fPts = [{ x: fasciaX + fR + t, y: fyTop }, { x: fasciaX, y: fyTop }, { x: fasciaX, y: fyTop + fH + t }];
      const fD = buildRoundedSvgPath(fPts, [bendR], toS);
      fasciaSvg += `<path d="${fD}" fill="none" stroke="#ea580c" stroke-width="${strokeW.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />`;

      if (fasciaData.female) {
        const ffX = fasciaX - fOffset;
        const ffTopY = fyTop - fOffset;
        const ffPts = [{ x: fasciaX + fR + t, y: ffTopY }, { x: ffX, y: ffTopY }, { x: ffX, y: fyTop + fH + t }];
        const ffD = buildRoundedSvgPath(ffPts, [bendR], toS);
        fasciaSvg += `<path d="${ffD}" fill="none" stroke="#9333ea" stroke-width="${strokeW.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />`;
      }

      const fLblPt = toS(fasciaX, fyTop - (fasciaData.female ? fOffset : 0) - 16);
      const fHMid = toS(fasciaX + 18, fyTop + fH / 2);
      const fRetPt = toS(fasciaX + fR / 2, fyTop - (fasciaData.female ? fOffset : 0) + 14);
      fasciaSvg += `
        <text x="${fLblPt.x.toFixed(1)}" y="${fLblPt.y.toFixed(1)}" font-size="11.5" font-weight="700" fill="#ea580c">${fasciaData.female ? "Fascia (M + F)" : "Fascia (Male)"}</text>
        <text x="${fHMid.x.toFixed(1)}" y="${fHMid.y.toFixed(1)}" font-size="10.5" font-weight="700" fill="#c2410c">H: ${fH.toFixed(0)} mm</text>
        <text x="${fRetPt.x.toFixed(1)}" y="${fRetPt.y.toFixed(1)}" font-size="10" font-weight="700" fill="#c2410c">Ret: ${fR} mm</text>
      `;
    }

    const dimText = (wx, wy, txt, color, anchor = "middle") => {
      const p = toS(wx, wy);
      return `<text x="${p.x.toFixed(1)}" y="${p.y.toFixed(1)}" text-anchor="${anchor}" font-size="10.5" font-weight="700" fill="${color}" font-family="sans-serif">${escapeHtml(txt)}</text>`;
    };

    const sbL = toS(0, epVert + 52);
    const sbR = toS(setback, epVert + 52);
    const epLbl = toS(10, t + 18);

    const dimsSvg = isTwoSided
      ? `
        ${dimText(epTop + 14, t + mInt.vert / 2, `Face: ${mInt.vert.toFixed(1)}`, "#1e3a8a", "start")}
        ${dimText(epTop - cLeg / 2 + 12, t + epVert - cLeg / 2 + 14, `Chamfer: ${mInt.chamfer.toFixed(1)}`, "#1e3a8a", "start")}
        ${dimText((setback + mInt.top) / 2, t + epVert - 10, `Bot: ${mInt.bot.toFixed(1)}`, "#1e3a8a", "middle")}
        ${dimText(epTop + t + mExt.feature / 2, t - 12, `Flange: ${mExt.feature}`, "#1e3a8a", "middle")}
        ${dimText(setback - 8, t + epVert + mExt.lip / 2 + 4, `Lip: ${mExt.lip}`, "#1e3a8a", "end")}
      `
      : `
        ${dimText(mInt.top / 2, t + 16, `Top: ${mInt.top.toFixed(1)}`, "#1e3a8a", "middle")}
        ${dimText(epTop + 12, t + cLeg + mInt.vert / 2, `Face: ${mInt.vert.toFixed(1)}`, "#1e3a8a", "start")}
        ${dimText(epTop - cLeg / 2 + 12, t + cLeg / 2 - 4, `Chamfer: ${mInt.chamfer.toFixed(1)}`, "#1e3a8a", "start")}
        ${dimText((setback + mInt.top) / 2, t + epVert - 10, `Bot: ${mInt.bot.toFixed(1)}`, "#1e3a8a", "middle")}
        ${dimText(-8, -mExt.feature / 2, `Upstand: ${mExt.feature}`, "#1e3a8a", "end")}
        ${dimText(setback - 8, t + epVert + mExt.lip / 2 + 4, `Lip: ${mExt.lip}`, "#1e3a8a", "end")}
      `;

    return `
      <svg id="hoodSectionSvg" class="hd-clickable-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="100%" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;cursor:pointer;" title="Click to toggle Sheet Cutting Pattern">
        <defs>
          <marker id="hdArrL" markerWidth="7" markerHeight="5" refX="0.5" refY="2.5" orient="auto"><polygon points="7 0, 0 2.5, 7 5" fill="#0f766e" /></marker>
          <marker id="hdArrR" markerWidth="7" markerHeight="5" refX="6.5" refY="2.5" orient="auto"><polygon points="0 0, 7 2.5, 0 5" fill="#0f766e" /></marker>
        </defs>
        ${ceilSvg}
        <line x1="${wallT.x.toFixed(1)}" y1="${wallT.y.toFixed(1)}" x2="${wallB.x.toFixed(1)}" y2="${wallB.y.toFixed(1)}" stroke="#334155" stroke-width="0.9" />
        <text x="${(wallB.x - 8).toFixed(1)}" y="${(wallB.y - 4).toFixed(1)}" font-size="10.5" fill="#475569" transform="rotate(-90 ${(wallB.x - 8).toFixed(1)} ${(wallB.y - 4).toFixed(1)})">Wall</text>

        <path d="${epPathD}" fill="none" stroke="#94a3b8" stroke-width="1.2" stroke-dasharray="5 4" />
        <text x="${epLbl.x.toFixed(1)}" y="${(epLbl.y + 12).toFixed(1)}" font-size="10.5" fill="#64748b">End Plate (${epTop}mm)</text>

        <path d="${malePathD}" fill="none" stroke="#2563eb" stroke-width="${strokeW.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />
        ${showFemale ? `<path d="${femPathD}" fill="none" stroke="#dc2626" stroke-width="${strokeW.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />` : ""}
        ${fasciaSvg}
        ${dimsSvg}

        <line x1="${sbL.x.toFixed(1)}" y1="${sbL.y.toFixed(1)}" x2="${sbR.x.toFixed(1)}" y2="${sbR.y.toFixed(1)}" stroke="#0f766e" stroke-width="1.2" marker-start="url(#hdArrL)" marker-end="url(#hdArrR)" />
        <text x="${((sbL.x + sbR.x) / 2).toFixed(1)}" y="${(sbL.y - 6).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f766e">Setback: ${setback} mm</text>

        <g transform="translate(16, ${svgH - 22})" font-size="10.5" font-family="sans-serif" fill="#334155">
          <line x1="0" y1="5" x2="20" y2="5" stroke="#2563eb" stroke-width="3" />
          <text x="25" y="9">Male Hood (${h.maleFlat.toFixed(1)}mm flat)</text>
          ${showFemale ? `<line x1="195" y1="5" x2="215" y2="5" stroke="#dc2626" stroke-width="3" /><text x="220" y="9">Female Hood (${h.femaleFlat.toFixed(1)}mm flat)</text>` : ""}
          ${fasciaData ? `<line x1="${showFemale ? 405 : 195}" y1="5" x2="${showFemale ? 425 : 215}" y2="5" stroke="#ea580c" stroke-width="3" /><text x="${showFemale ? 430 : 220}" y="9">Male Fascia (${h.fasciaFlat.toFixed(1)}mm)</text>` : ""}
          ${(fasciaData && fasciaData.female) ? `<line x1="590" y1="5" x2="610" y2="5" stroke="#9333ea" stroke-width="3" /><text x="615" y="9">Female Fascia (${h.fasciaFemaleFlat.toFixed(1)}mm)</text>` : ""}
        </g>
      </svg>
    `;
  };

  Evo.buildHoodPlanSVG = function (hoodRes) {
    const svgW = 860;
    const svgH = 215;
    const padL = 65;
    const padR = 65;
    const totalW = hoodRes.totalWidth;
    const scaleX = (svgW - padL - padR) / Math.max(100, totalW);
    const boxH = Math.max(52, Math.min(76, hoodRes.endplateSize * 0.2));
    const boxTopY = 58;
    const boxBotY = boxTopY + boxH;
    const pieces = hoodRes.pieces || [];

    const maleSvg = pieces.filter(p => p.type === "male").map(p => {
      const x1 = padL + p.xStart * scaleX;
      const pw = p.width * scaleX;
      return `
        <rect x="${x1.toFixed(1)}" y="${boxTopY}" width="${pw.toFixed(1)}" height="${boxH}" fill="rgba(37, 99, 235, 0.12)" stroke="#2563eb" stroke-width="2" />
        <text x="${(x1 + pw / 2).toFixed(1)}" y="${(boxTopY + boxH / 2 + 4).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#1d4ed8">${escapeHtml(p.label)}: ${p.width.toFixed(0)} mm</text>
      `;
    }).join("");

    const femSvg = pieces.filter(p => p.type === "female").map(p => {
      const x1 = padL + p.xStart * scaleX;
      const pw = p.width * scaleX;
      const femPadY = 6;
      return `
        <rect x="${x1.toFixed(1)}" y="${boxTopY - femPadY}" width="${pw.toFixed(1)}" height="${boxH + 2 * femPadY}" fill="rgba(220, 38, 38, 0.12)" stroke="#dc2626" stroke-width="2" />
        <text x="${(x1 + pw / 2).toFixed(1)}" y="${(boxTopY + boxH / 2 + 4).toFixed(1)}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#b91c1c">${escapeHtml(p.label)}: ${p.width.toFixed(0)} mm</text>
      `;
    }).join("");

    let overlapsSvg = "";
    for (let i = 0; i < pieces.length - 1; i++) {
      const pA = pieces[i];
      const pB = pieces[i + 1];
      const ovStart = Math.max(pA.xStart, pB.xStart);
      const ovEnd = Math.min(pA.xEnd, pB.xEnd);
      if (ovEnd > ovStart + 1) {
        const ox1 = padL + ovStart * scaleX;
        const ox2 = padL + ovEnd * scaleX;
        const mx = (ox1 + ox2) / 2;
        overlapsSvg += `
          <line x1="${ox1.toFixed(1)}" y1="${boxTopY - 22}" x2="${ox1.toFixed(1)}" y2="${boxBotY + 22}" stroke="#0f766e" stroke-width="1.4" stroke-dasharray="4 3" />
          <line x1="${ox2.toFixed(1)}" y1="${boxTopY - 22}" x2="${ox2.toFixed(1)}" y2="${boxBotY + 22}" stroke="#0f766e" stroke-width="1.4" stroke-dasharray="4 3" />
          <line x1="${ox1.toFixed(1)}" y1="${boxTopY - 24}" x2="${ox2.toFixed(1)}" y2="${boxTopY - 24}" stroke="#0f766e" stroke-width="1.2" />
          <rect x="${(mx - 36).toFixed(1)}" y="${boxTopY - 32}" width="72" height="14" fill="#ffffff" />
          <text x="${mx.toFixed(1)}" y="${boxTopY - 21}" text-anchor="middle" font-size="10" font-weight="700" fill="#0f766e" font-family="monospace">${(ovEnd - ovStart).toFixed(0)} overlap</text>
        `;
      }
    }

    const xLeft = padL;
    const xRight = padL + totalW * scaleX;
    const totalY = boxBotY + 34;

    return `
      <svg id="hoodPlanSvg" class="hd-clickable-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="100%" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;cursor:pointer;" title="Click to toggle Sheet Cutting Pattern">
        <line x1="${padL - 20}" y1="${boxTopY - 6}" x2="${(xRight + 20).toFixed(1)}" y2="${boxTopY - 6}" stroke="#94a3b8" stroke-width="1" />
        <text x="${padL - 18}" y="${boxTopY - 12}" font-size="10" fill="#64748b">Wall Face (Top-Down Hood Plan)</text>
        ${maleSvg}
        ${femSvg}
        ${overlapsSvg}
        <line x1="${xLeft}" y1="${totalY}" x2="${xRight.toFixed(1)}" y2="${totalY}" stroke="#1e293b" stroke-width="1.3" />
        <line x1="${xLeft}" y1="${totalY - 5}" x2="${xLeft}" y2="${totalY + 5}" stroke="#1e293b" stroke-width="1.3" />
        <line x1="${xRight.toFixed(1)}" y1="${totalY - 5}" x2="${xRight.toFixed(1)}" y2="${totalY + 5}" stroke="#1e293b" stroke-width="1.3" />
        <rect x="${((xLeft + xRight) / 2 - 115).toFixed(1)}" y="${totalY - 9}" width="230" height="16" fill="#ffffff" />
        <text x="${((xLeft + xRight) / 2).toFixed(1)}" y="${totalY + 3}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a" font-family="monospace">Overall Hood Width: ${totalW.toFixed(0)} mm</text>
      </svg>
    `;
  };

  function getPieceColors(label) {
    const l = String(label || "").toLowerCase();
    if (l.includes("female") && l.includes("fascia")) {
      return { fill: "rgba(147, 51, 234, 0.16)", stroke: "#9333ea", text: "#6b21a8" };
    }
    if (l.includes("fascia")) {
      return { fill: "rgba(234, 88, 12, 0.16)", stroke: "#ea580c", text: "#9a3412" };
    }
    if (l.includes("female")) {
      return { fill: "rgba(220, 38, 38, 0.16)", stroke: "#dc2626", text: "#991b1b" };
    }
    return { fill: "rgba(37, 99, 235, 0.16)", stroke: "#2563eb", text: "#1e40af" };
  }

  Evo.buildHoodCuttingPatternSVG = function (hoodRes) {
    const instances = (hoodRes && hoodRes.nesting && hoodRes.nesting.instances) || [];
    if (!instances.length) {
      return `<div style="padding:12px;color:#b91c1c;font-size:12px;">No cutting pattern available (sheet size exceeded).</div>`;
    }

    const svgW = 860;
    const padL = 56;
    const padR = 24;
    const sheetGapY = 58;
    const headerH = 38;
    const footerPad = 24;

    const blocks = [];
    let curY = 12;

    instances.forEach((inst, idx) => {
      const s = inst.sheet;
      const placements = inst.placements && inst.placements.length
        ? inst.placements
        : (packPartsOnSheet(inst.parts, s) || []);
      const scale = Math.min((svgW - padL - padR) / s.len, 270 / s.wid);
      const drawW = s.len * scale;
      const drawH = s.wid * scale;
      const sheetX = padL + ((svgW - padL - padR) - drawW) / 2;
      const sheetY = curY + headerH;

      const sheetArea = s.len * s.wid;
      const usedArea = placements.reduce((sum, p) => sum + (p.w * p.h), 0);
      const utilPct = sheetArea > 0 ? ((usedArea / sheetArea) * 100).toFixed(1) : "0.0";

      const partsSvg = placements.map(p => {
        const px = sheetX + p.x * scale;
        const py = sheetY + p.y * scale;
        const pw = p.w * scale;
        const ph = p.h * scale;
        const col = getPieceColors(p.label);
        const dimStr = `${p.origW.toFixed(0)} × ${p.origH.toFixed(1)} mm${p.rotated ? " ↻90°" : ""}`;
        const cx = px + pw / 2;
        const cy = py + ph / 2;
        const fSz = Math.min(11.5, Math.max(8, Math.min(ph * 0.34, pw * 0.085)));

        const textSvg = ph >= 36
          ? `<text x="${cx.toFixed(1)}" y="${(cy - 5).toFixed(1)}" text-anchor="middle" font-size="${fSz.toFixed(1)}" font-weight="700" fill="${col.text}">${escapeHtml(p.label)}</text>
             <text x="${cx.toFixed(1)}" y="${(cy + fSz + 1).toFixed(1)}" text-anchor="middle" font-size="${Math.max(8, fSz - 1).toFixed(1)}" font-weight="600" fill="${col.text}" font-family="monospace">${escapeHtml(dimStr)}</text>`
          : `<text x="${cx.toFixed(1)}" y="${(cy + 3).toFixed(1)}" text-anchor="middle" font-size="${fSz.toFixed(1)}" font-weight="700" fill="${col.text}">${escapeHtml(p.label)} (${escapeHtml(dimStr)})</text>`;

        return `
          <rect x="${px.toFixed(1)}" y="${py.toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" fill="${col.fill}" stroke="${col.stroke}" stroke-width="1.8" />
          ${textSvg}
        `;
      }).join("");

      blocks.push(`
        <g>
          <text x="${sheetX.toFixed(1)}" y="${(curY + 14).toFixed(1)}" font-size="12" font-weight="700" fill="#0f172a">
            Sheet ${idx + 1} of ${instances.length}: ${escapeHtml(s.code)} — ${escapeHtml(s.desc)} (£${s.cost.toFixed(2)} • ${utilPct}% used)
          </text>
          <text x="${(sheetX + drawW / 2).toFixed(1)}" y="${(sheetY - 7).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#475569" font-family="monospace">
            ${s.len} mm
          </text>
          <text x="${(sheetX - 10).toFixed(1)}" y="${(sheetY + drawH / 2).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#475569" font-family="monospace" transform="rotate(-90 ${(sheetX - 10).toFixed(1)} ${(sheetY + drawH / 2).toFixed(1)})">
            ${s.wid} mm
          </text>
          <rect x="${sheetX.toFixed(1)}" y="${sheetY.toFixed(1)}" width="${drawW.toFixed(1)}" height="${drawH.toFixed(1)}" fill="url(#offcutHatch)" stroke="#334155" stroke-width="2" />
          ${partsSvg}
        </g>
      `);

      curY = sheetY + drawH + sheetGapY;
    });

    const totalH = Math.max(180, curY - sheetGapY + footerPad);

    return `
      <svg id="hoodCuttingPatternSvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${totalH.toFixed(0)}" width="100%" style="background:#ffffff;border:1px solid #cbd5e1;border-radius:6px;">
        <defs>
          <pattern id="offcutHatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="10" height="10" fill="#f8fafc" />
            <line x1="0" y1="0" x2="0" y2="10" stroke="#e2e8f0" stroke-width="2" />
          </pattern>
        </defs>
        ${blocks.join("")}
      </svg>
    `;
  };

  function ensureHoodModalDom() {
    if (document.getElementById("hoodDrawingModal")) return;
    if (!document.getElementById("hoodModalStyles")) {
      const st = document.createElement("style");
      st.id = "hoodModalStyles";
      st.textContent = `
        .hd-backdrop {
          position: fixed; inset: 0; background: rgba(15, 23, 42, 0.58);
          display: none; align-items: center; justify-content: center;
          z-index: 1210; padding: 18px;
        }
        .hd-backdrop.active { display: flex; }
        .hd-card {
          background: #ffffff; border-radius: 10px; width: 100%; max-width: 960px;
          max-height: 92vh; display: flex; flex-direction: column;
          box-shadow: 0 24px 48px rgba(15, 23, 42, 0.28); overflow: hidden;
          border: 1px solid #cbd5e1;
        }
        .hd-header {
          display: flex; align-items: center; justify-content: space-between;
          padding: 12px 18px; background: #0f172a; color: #f8fafc; gap: 12px;
        }
        .hd-header h3 { margin: 0; font-size: 15.5px; font-weight: 700; }
        .hd-body { padding: 14px 18px; overflow: auto; flex: 1; display: flex; flex-direction: column; gap: 12px; }
        .hd-section-row {
          display: flex; align-items: center; justify-content: space-between; gap: 8px;
          margin: 2px 0 4px;
        }
        .hd-section-label { font-size: 11.5px; font-weight: 700; text-transform: uppercase; color: #475569; margin: 2px 0 4px; }
        .hd-click-hint {
          font-size: 11px; font-weight: 600; color: #0f766e; background: #f0fdfa;
          border: 1px solid #99f6e4; padding: 2px 8px; border-radius: 999px;
        }
        .hd-clickable-svg:hover { border-color: #0d9488 !important; box-shadow: 0 0 0 2px rgba(13, 148, 136, 0.18); }
        .hd-cutting-wrap.hidden { display: none; }
        .hd-bom-table { width: 100%; border-collapse: collapse; font-size: 12px; }
        .hd-bom-table th { background: #f1f5f9; color: #334155; text-align: left; padding: 6px 8px; border-bottom: 2px solid #cbd5e1; }
        .hd-bom-table td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; }
        .hd-bom-table th.num, .hd-bom-table td.num { text-align: right; font-variant-numeric: tabular-nums; }
        .hd-footer {
          display: flex; align-items: center; justify-content: space-between;
          padding: 11px 18px; background: #f8fafc; border-top: 1px solid #e2e8f0; gap: 10px;
        }
        @media print { .hd-backdrop { display: none !important; } }
      `;
      document.head.appendChild(st);
    }

    const div = document.createElement("div");
    div.id = "hoodDrawingModal";
    div.className = "hd-backdrop";
    div.setAttribute("role", "dialog");
    div.setAttribute("aria-modal", "true");
    div.innerHTML = `
      <div class="hd-card">
        <div class="hd-header">
          <h3 id="hdModalTitle">Hood &amp; Fascia Drawing</h3>
          <button type="button" class="btn btn-dark" id="hdCloseBtn">&times; Close</button>
        </div>
        <div class="hd-body" id="hdModalBody"></div>
        <div class="hd-footer">
          <span id="hdFooterNote" style="font-size:11.5px;color:#64748b;"></span>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-teal" id="hdToggleCutBtn">&#9986; Cutting Pattern</button>
            <button type="button" class="btn btn-primary" id="hdDownloadSvgBtn">&#8681; Download SVG</button>
            <button type="button" class="btn btn-dark" id="hdPrintBtn">&#128424; Print Hood Drawing</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(div);

    const close = () => div.classList.remove("active");
    document.getElementById("hdCloseBtn").addEventListener("click", close);
    div.addEventListener("click", e => { if (e.target.id === "hoodDrawingModal") close(); });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && div.classList.contains("active")) close();
    });

    const toggleCuttingPattern = (forceShow) => {
      const wrap = document.getElementById("hdCuttingWrap");
      const btn = document.getElementById("hdToggleCutBtn");
      if (!wrap) return;
      const shouldShow = (forceShow !== undefined) ? forceShow : wrap.classList.contains("hidden");
      wrap.classList.toggle("hidden", !shouldShow);
      if (btn) {
        btn.innerHTML = shouldShow ? "&#9986; Hide Cutting Pattern" : "&#9986; Cutting Pattern";
      }
      if (shouldShow) {
        wrap.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    };

    document.getElementById("hdToggleCutBtn").addEventListener("click", () => toggleCuttingPattern());

    document.getElementById("hdModalBody").addEventListener("click", e => {
      if (e.target.closest(".hd-clickable-svg")) {
        toggleCuttingPattern();
      }
    });

    document.getElementById("hdDownloadSvgBtn").addEventListener("click", () => {
      const sel = Evo.state.selectedCell;
      const res = sel && sel.result;
      const h = res && res.hoodRes;
      if (!h) return;
      const secSvg = document.getElementById("hoodSectionSvg");
      const planSvg = document.getElementById("hoodPlanSvg");
      const cutWrap = document.getElementById("hdCuttingWrap");
      const cutSvg = (cutWrap && !cutWrap.classList.contains("hidden")) ? document.getElementById("hoodCuttingPatternSvg") : null;
      if (!secSvg || !planSvg) return;

      let totalH = 660;
      let extraBlock = "";
      if (cutSvg) {
        const vb = (cutSvg.getAttribute("viewBox") || "0 0 860 360").split(/\s+/);
        const cutH = parseFloat(vb[3]) || 360;
        extraBlock = `<g transform="translate(0,665)">${cutSvg.innerHTML}</g>`;
        totalH += cutH + 15;
      }

      const combined = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 860 ${totalH}" width="860" height="${totalH}" style="background:#ffffff">
        <g transform="translate(0,0)">${secSvg.innerHTML}</g>
        <g transform="translate(0,440)">${planSvg.innerHTML}</g>
        ${extraBlock}
      </svg>`;
      const blob = new Blob([combined], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `HoodDrawing-${h.hoodOption}-${res.w}x${res.h}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById("hdPrintBtn").addEventListener("click", () => {
      const sel = Evo.state.selectedCell;
      const res = sel && sel.result;
      const h = res && res.hoodRes;
      const printSheet = document.getElementById("printSheet");
      if (!h || !printSheet) return;
      const bodyHtml = document.getElementById("hdModalBody").innerHTML;
      printSheet.innerHTML = `
        <div class="print-header">
          <div>
            <h1>Securodoor ${escapeHtml(h.label)} — Hood &amp; Fascia Drawing</h1>
            <div class="print-sub">Clear Opening: <strong>${res.w} &times; ${res.h} mm</strong> &bull; Overall Hood Width: <strong>${h.totalWidth} mm</strong> &bull; Endplate: <strong>${h.endplateSize} mm</strong> &bull; Cost: <strong>${fmtGBP(h.totalCost, false)}</strong></div>
          </div>
          <div class="print-meta-right"><div>Printed: ${escapeHtml(new Date().toLocaleDateString("en-GB"))}</div></div>
        </div>
        ${bodyHtml}
      `;
      const prevTitle = document.title;
      document.title = `Hood-${h.hoodOption}-${res.w}x${res.h}`;
      window.addEventListener("afterprint", () => {
        document.title = prevTitle;
        printSheet.innerHTML = "";
      }, { once: true });
      window.print();
    });
  }

  Evo.openHoodDrawingModal = function () {
    const sel = Evo.state.selectedCell;
    if (!sel || !sel.result || !sel.result.valid) {
      alert("Select a cell or calculate a custom size BOM first.");
      return;
    }
    const res = sel.result;
    const hoodOption = res.hoodRes ? res.hoodRes.hoodOption : (document.getElementById("hoodOption")?.value || "none");
    if (!hoodOption || hoodOption === "none") {
      alert("No hood is selected. Choose a Hood option (2-Sided Evo or 3-Sided Evo) in the toolbar first.");
      return;
    }

    const h = res.hoodRes || Evo.calculateHood(res.overallEndplatesMm, res.endplateRes.size, hoodOption);
    if (!h) return;

    ensureHoodModalDom();
    const pieceCount = h.pieces.length;
    const maleCnt = h.pieces.filter(p => p.type === "male").length;
    const femCnt = h.pieces.filter(p => p.type === "female").length;
    const pieceSummary = `${pieceCount} Piece${pieceCount > 1 ? "s" : ""} (${maleCnt}M${femCnt ? " + " + femCnt + "F" : ""})`;

    document.getElementById("hdModalTitle").textContent =
      `Hood Drawing — ${h.label} (${res.w} × ${res.h} mm C/O • ${h.totalWidth} mm O/All Width)`;
    document.getElementById("hdFooterNote").textContent =
      `0.9mm Galv (r=3.0mm, k=0.45) • ${pieceSummary} • Nested Material Cost: ${fmtGBP(h.totalCost, false)}`;
    const toggleBtn = document.getElementById("hdToggleCutBtn");
    if (toggleBtn) toggleBtn.innerHTML = "&#9986; Cutting Pattern";

    const nestRows = h.nesting.groups.map(g => `
      <tr>
        <td><code>${escapeHtml(g.sheet.code)}</code></td>
        <td>${escapeHtml(g.sheet.desc)}</td>
        <td class="num">${g.qty}</td>
        <td>${escapeHtml(g.partBundles.join(" | "))}</td>
        <td class="num">${fmtGBP(g.sheet.cost, false)}</td>
        <td class="num"><strong>${fmtGBP(g.sheet.cost * g.qty, false)}</strong></td>
      </tr>
    `).join("");

    document.getElementById("hdModalBody").innerHTML = `
      <div class="plan-dims-strip">
        <div class="plan-dim-badge">Hood Style: <strong>${escapeHtml(h.label)}</strong></div>
        <div class="plan-dim-badge">End Plate: <strong>${h.endplateSize} mm</strong></div>
        <div class="plan-dim-badge">Overall Width: <strong>${h.totalWidth} mm</strong></div>
        <div class="plan-dim-badge">Makeup: <strong>${escapeHtml(pieceSummary)}</strong></div>
        <div class="plan-dim-badge">Male Flat: <strong>${h.maleFlat.toFixed(1)} mm</strong> (Hood ${h.hoodAreaM2.toFixed(2)} m²)</div>
        ${h.hasFemale ? `<div class="plan-dim-badge">Female Flat: <strong>${h.femaleFlat.toFixed(1)} mm</strong></div>` : ""}
        ${h.includeFascia ? `<div class="plan-dim-badge">Fascia Flat: <strong>${h.fasciaFlat.toFixed(1)} mm${h.hasFemale ? ` / F: ${h.fasciaFemaleFlat.toFixed(1)} mm` : ""}</strong> (${h.fasciaAreaM2.toFixed(2)} m²)</div>` : ""}
        <div class="plan-dim-badge">Hood BOM Cost: <strong style="color:#065f46">${fmtGBP(h.totalCost, false)}</strong></div>
      </div>

      <div>
        <div class="hd-section-row">
          <div class="hd-section-label">Section Profile (${escapeHtml(h.label)}${h.hasFemale ? " — Male & Female" : " — Single Piece"})</div>
          <span class="hd-click-hint">Click drawing to view Sheet Cutting Pattern</span>
        </div>
        ${Evo.buildHoodSectionSVG(h)}
      </div>

      <div>
        <div class="hd-section-label">Plan View (Top-Down Width &amp; ${h.hasFemale ? "250mm Overlaps" : "Single Sheet"})</div>
        ${Evo.buildHoodPlanSVG(h)}
      </div>

      <div id="hdCuttingWrap" class="hd-cutting-wrap hidden">
        <div class="hd-section-label">Sheet Cutting Pattern (${h.nesting.totalSheets || 0} Sheet${h.nesting.totalSheets === 1 ? "" : "s"} &bull; Hatched = Offcut)</div>
        ${Evo.buildHoodCuttingPatternSVG(h)}
      </div>

      <div>
        <div class="hd-section-label">BOM Sheet Nesting Confirmation</div>
        <table class="hd-bom-table">
          <thead>
            <tr>
              <th>Stock Code</th>
              <th>Sheet Description</th>
              <th class="num">Qty</th>
              <th>Nested Parts on Sheet</th>
              <th class="num">Unit (&pound;)</th>
              <th class="num">Total (&pound;)</th>
            </tr>
          </thead>
          <tbody>
            ${nestRows || `<tr><td colspan="6" style="color:#b91c1c;">${escapeHtml((h.nesting.warnings || []).join(" ") || "Sheet size exceeded")}</td></tr>`}
          </tbody>
          <tfoot>
            <tr style="background:#f8fafc;font-weight:700;">
              <td colspan="5" class="num">Hood &amp; Fascia Material Total</td>
              <td class="num">${fmtGBP(h.totalCost, false)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;

    document.getElementById("hoodDrawingModal").classList.add("active");
  };

  function bindHoodButton() {
    const btn = document.getElementById("openHoodViewBtn");
    if (btn) btn.addEventListener("click", Evo.openHoodDrawingModal);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindHoodButton);
  } else {
    bindHoodButton();
  }

  // Hook into Evo.calculateBOM to append Hood & Fascia sheets, their Powder Coating (m²),
  // their surface area to the Powder Qty calculator, recalculate CS000PK packaging %, and apply weights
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

      const isPowderCoated = (opts && opts.powderCoated !== undefined)
        ? !!opts.powderCoated
        : !!res.powderCoated;
      const powderColour = (opts && opts.powderColour !== undefined)
        ? opts.powderColour
        : (res.powderColour || document.getElementById("powderColour")?.value || "base");

      const epExtra = Evo.state.appData.extraPrices || {};
      const useOtherCol = powderColour === "other";
      const pcM2Code = useOtherCol ? (epExtra.pcOtherM2Code || "PC706C0") : (epExtra.pcBaseM2Code || "PC704C0");
      const pcM2Rate = useOtherCol
        ? (epExtra.pcOtherM2Price !== undefined ? epExtra.pcOtherM2Price : 6.91)
        : (epExtra.pcBaseM2Price !== undefined ? epExtra.pcBaseM2Price : 3.77);
      const pcM2Enabled = useOtherCol
        ? (epExtra.pcOtherM2Enabled !== false)
        : (epExtra.pcBaseM2Enabled !== false);
      const pcColLabel = useOtherCol ? "Other" : "9016/9005/7016";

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

          // Powder Coating for Hood (m²) and Fascia (m²)
          if (isPowderCoated && hoodRes.hoodAreaM2 > 0) {
            const pcHoodCost = pcM2Enabled ? (hoodRes.hoodAreaM2 * pcM2Rate) : 0;
            hoodCost += pcHoodCost;
            hoodLines.push({
              code: pcM2Code,
              desc: `Powder Coating — Hood (${pcColLabel})`,
              qty: pcM2Enabled ? Number(hoodRes.hoodAreaM2.toFixed(2)) : 0,
              lenMm: 0,
              matCost: pcHoodCost,
              waste: 0,
              lineTotal: pcHoodCost,
              ruleTag: pcM2Enabled ? `${hoodRes.hoodAreaM2.toFixed(2)}m² × £${pcM2Rate.toFixed(2)}` : "Disabled (N/A)",
              ruleClass: pcM2Enabled ? "pill-pc" : "pill-na",
              wasteRule: pcM2Enabled ? "No waste" : "Disabled",
              omitted: !pcM2Enabled,
              rowTypeClass: "pc-row"
            });

            if (hoodRes.includeFascia && hoodRes.fasciaAreaM2 > 0) {
              const pcFasciaCost = pcM2Enabled ? (hoodRes.fasciaAreaM2 * pcM2Rate) : 0;
              hoodCost += pcFasciaCost;
              hoodLines.push({
                code: pcM2Code,
                desc: `Powder Coating — Fascia (${pcColLabel})`,
                qty: pcM2Enabled ? Number(hoodRes.fasciaAreaM2.toFixed(2)) : 0,
                lenMm: 0,
                matCost: pcFasciaCost,
                waste: 0,
                lineTotal: pcFasciaCost,
                ruleTag: pcM2Enabled ? `${hoodRes.fasciaAreaM2.toFixed(2)}m² × £${pcM2Rate.toFixed(2)}` : "Disabled (N/A)",
                ruleClass: pcM2Enabled ? "pill-pc" : "pill-na",
                wasteRule: pcM2Enabled ? "No waste" : "Disabled",
                omitted: !pcM2Enabled,
                rowTypeClass: "pc-row"
              });
            }
          }

          // Update experimental powder quantity surface area breakdown
          if (res.powderSurfaceCalc && hoodRes.hoodAreaM2 > 0) {
            const hoodBothSides = hoodRes.hoodAreaM2 * 2;
            res.powderSurfaceCalc.items.push({
              part: `Hood (${hoodRes.label})`,
              detail: `${hoodRes.hoodAreaM2.toFixed(3)} m² × 2 (both sides)`,
              areaM2: hoodBothSides
            });
            res.powderSurfaceCalc.totalAreaM2 += hoodBothSides;

            if (hoodRes.includeFascia && hoodRes.fasciaAreaM2 > 0) {
              const fasciaBothSides = hoodRes.fasciaAreaM2 * 2;
              res.powderSurfaceCalc.items.push({
                part: "Fascia",
                detail: `${hoodRes.fasciaAreaM2.toFixed(3)} m² × 2 (both sides)`,
                areaM2: fasciaBothSides
              });
              res.powderSurfaceCalc.totalAreaM2 += fasciaBothSides;
            }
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
        const nonPkgLines = [];
        let pkgLine = null;
        res.lines.forEach(l => {
          if (l.isPackagingLine) pkgLine = l;
          else nonPkgLines.push(l);
        });

        const combinedLines = nonPkgLines.concat(hoodLines);
        const nonPkgMatTotal = combinedLines.reduce((sum, l) => sum + (l.omitted ? 0 : (l.matCost || 0)), 0);

        if (pkgLine) {
          if (!pkgLine.omitted && pkgLine.packagingPct > 0) {
            const newPkgCost = nonPkgMatTotal * (pkgLine.packagingPct / 100);
            pkgLine.matCost = newPkgCost;
            pkgLine.lineTotal = newPkgCost;
            pkgLine.ruleTag = `${pkgLine.packagingPct}% of £${nonPkgMatTotal.toFixed(2)}`;
          }
          combinedLines.push(pkgLine);
          res.materialTotal = nonPkgMatTotal + (pkgLine.omitted ? 0 : pkgLine.matCost);
        } else {
          res.materialTotal = nonPkgMatTotal;
        }

        res.lines = combinedLines;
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

      if (typeof Evo.applyBomWeights === "function") {
        Evo.applyBomWeights(res);
      }

      return res;
    };
  }
})(window);