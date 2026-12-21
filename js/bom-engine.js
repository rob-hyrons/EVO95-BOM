(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const norm = Evo.norm;
  const C = Evo.CONSTANTS;

  function normMotor(s) {
    return norm(String(s || "").replace(/[®™Â]/g, "").replace(/\u00a0/g, " "));
  }

  function is4InchBarrel(axleSize) {
    const n = norm(axleSize);
    return /^102\b/.test(n) || n.includes('4"');
  }

  function mapAxleSizeToSB(axleSize) {
    const n = norm(axleSize);
    if (n.includes("102") && n.includes("1.5")) return '4" 16';
    if (n.includes("102") && n.includes("3"))   return '4" 10';
    if (n.includes("127"))                      return '5" 10';
    if (n.includes("139.7"))                    return '5.5" 6swg';
    return axleSize;
  }

  function normalizeProductId(p) {
    if (p === "evo75_20g") return "evo75_20g";
    if (p === "evo75_22g" || p === "evo75") return "evo75_22g";
    return "evo95";
  }

  function getProductId(opts) {
    return normalizeProductId(opts && opts.product);
  }

  function isEvo75Product(p) {
    return p === "evo75_22g" || p === "evo75_20g" || p === "evo75";
  }

  function getProductCharts(product, finish) {
    const appData = Evo.state.appData;
    const p = normalizeProductId(product);
    const byProd = appData.chartsByProduct && appData.chartsByProduct[p];
    if (byProd && byProd[finish]) return byProd[finish];
    if (p === "evo75_22g" && appData.chartsByProduct && appData.chartsByProduct.evo75 && appData.chartsByProduct.evo75[finish]) {
      return appData.chartsByProduct.evo75[finish];
    }
    if (p === "evo95" && appData.chartsByFinish && appData.chartsByFinish[finish]) {
      return appData.chartsByFinish[finish];
    }
    return null;
  }

  function getProductEndplateRanges(product) {
    const appData = Evo.state.appData;
    const p = normalizeProductId(product);
    const key = isEvo75Product(p) ? "evo75" : "evo95";
    const byProd = appData.endplateRangesByProduct && appData.endplateRangesByProduct[key];
    if (Array.isArray(byProd) && byProd.length) return byProd;
    if (key === "evo95" && Array.isArray(appData.endplateRanges) && appData.endplateRanges.length) {
      return appData.endplateRanges;
    }
    return [];
  }

  function getMotorDataset(charts, motorType) {
    if (!charts) return null;
    if (motorType === "somfy") {
      return (charts.somfyMotor && charts.somfyMotor.rows.length) ? charts.somfyMotor : null;
    }
    if (charts.nrgMotor && charts.nrgMotor.rows.length) return charts.nrgMotor;
    return (charts.motor && charts.motor.rows.length) ? charts.motor : null;
  }

  function isValidChartCell(val) {
    const s = norm(val);
    if (!s || s === "-" || s === "--" || s === "---" || s === "n/a" || s === "na" || s === "none" || s === "x") {
      return false;
    }
    if (/too heavy|exceed|unavailable|not available|over\s*weight|out of range|consult/i.test(s)) {
      return false;
    }
    return true;
  }

  function lookupChartValue(dataset, w, h) {
    if (!dataset || !dataset.widths || !dataset.widths.length || !dataset.heights || !dataset.heights.length || !dataset.rows.length) {
      return "";
    }
    const chartW = Math.ceil(w / 100) * 100;
    const chartH = Math.ceil(h / 100) * 100;
    const minW = dataset.widths[0];
    const maxW = dataset.widths[dataset.widths.length - 1];
    const minH = dataset.heights[0];
    const maxH = dataset.heights[dataset.heights.length - 1];

    if (chartW < minW || chartW > maxW || chartH < minH || chartH > maxH) return "";

    let wIdx = dataset.widths.indexOf(chartW);
    if (wIdx < 0) wIdx = dataset.widths.findIndex(x => x >= chartW);
    let hIdx = dataset.heights.indexOf(chartH);
    if (hIdx < 0) hIdx = dataset.heights.findIndex(x => x >= chartH);

    if (wIdx < 0 || hIdx < 0 || !dataset.rows[hIdx]) return "";
    return dataset.rows[hIdx][wIdx] ?? "";
  }

  function resolveAxle(axleSize, requiredLengthMm) {
    const appData = Evo.state.appData;
    if (!axleSize) return null;
    const matches = appData.axles.filter(
      a => a.enabled !== false && norm(a.lookupSize || a.size) === norm(axleSize)
    );
    if (!matches.length) return null;
    const reqM = requiredLengthMm / 1000;
    const fitting = matches.filter(a => a.barLenM >= reqM).sort((a, b) => a.barLenM - b.barLenM);
    if (fitting.length) return fitting[0];
    return matches.slice().sort((a, b) => b.barLenM - a.barLenM)[0];
  }

  function resolveMotor(motorName) {
    const appData = Evo.state.appData;
    if (!motorName || motorName === "---" || motorName === "-") return null;
    const target = normMotor(motorName);
    const exact = appData.motors.find(m =>
      normMotor(m.lookupName || "") === target ||
      normMotor(m.name || "") === target ||
      normMotor(m.code || "") === target
    );
    if (!exact) return null;
    if (exact.enabled !== false) return exact;
    const sameTier = appData.motors
      .filter(m => m.enabled !== false && norm(m.manufacturer) === norm(exact.manufacturer) && m.tMax === exact.tMax)
      .sort((a, b) => a.price - b.price);
    return sameTier.length ? sameTier[0] : null;
  }

  function resolveSafetyBrake(sbName, axleSize) {
    const appData = Evo.state.appData;
    if (!sbName || sbName === "-" || sbName === "---") return null;
    const target = norm(sbName).replace(/^ta\s+/, "");
    const sb = appData.safetyBrakes.find(s => norm(s.lookupName || s.name) === target || norm(s.name) === target) || null;
    if (!sb) return null;

    const sbAxleStr = mapAxleSizeToSB(axleSize);
    const shaft = appData.sbShafts.find(
      sh => norm(sh.driveshaft) === norm(sb.driveshaft) && norm(sh.axleSize) === norm(sbAxleStr)
    ) || null;

    const is30c = norm(sb.driveshaft) === "30c";
    const sbEnabled = sb.enabled !== false;
    const shaftEnabled = shaft ? shaft.enabled !== false : false;
    const baseObj = appData.sbBaseShaft || null;
    const baseEnabled = baseObj ? baseObj.enabled !== false : false;

    const rawCode = shaft ? String(shaft.code || shaft.shaftToSuit || "").trim() : "";
    const discCode = rawCode ? rawCode.split("+")[0].trim() : "";
    const discPrice = (shaft && shaftEnabled) ? shaft.price : 0;
    const basePrice = (is30c && baseObj && baseEnabled) ? baseObj.price : 0;
    const discQty = is30c ? 2 : 1;

    const shaftCode = is30c ? discCode : rawCode;
    const shaftDesc = shaft
      ? (is30c ? (shaft.desc || `SB Shaft (${sb.name} / ${axleSize})`).replace(/^SB Shaft/i, "SB Disc") : (shaft.desc || `SB Shaft (${sb.name} / ${axleSize})`))
      : `${is30c ? "SB Disc" : "SB Shaft"} (${sb.name} / ${axleSize})`;
    const shaftPrice = (discPrice * discQty) + basePrice;

    return { sb, sbEnabled, is30c, shaft, shaftEnabled, discCode, discPrice, discQty, baseObj, baseEnabled, shaftCode, shaftDesc, shaftPrice };
  }

  function calcHalfFullWaste(cutLenMm, stockLenM, pricePerM, includeWaste) {
    const cutM = cutLenMm / 1000;
    const halfM = stockLenM / 2;
    const barsHalfCount = Math.max(1, Math.ceil(cutM / halfM - 1e-9));
    const allocatedM = barsHalfCount * halfM;
    const wasteM = Math.max(0, allocatedM - cutM);
    const barLabel = barsHalfCount === 1
      ? `Half ${stockLenM.toFixed(1)}m`
      : (barsHalfCount === 2 ? `Full ${stockLenM.toFixed(1)}m` : `${(barsHalfCount / 2).toFixed(1)}×${stockLenM.toFixed(1)}m`);
    return {
      wasteM,
      wasteCost: includeWaste ? wasteM * pricePerM : 0,
      rule: includeWaste ? `${barLabel} (${wasteM.toFixed(2)}m)` : `Disabled (${barLabel})`
    };
  }

  function resolveEndplateSide(chosenSize, isRevealSide, motorIs230Plus, isHalfBrake, endplateMode) {
    const appData = Evo.state.appData;
    let style = "folded";
    let needsUChannel = false;

    if (isRevealSide) {
      style = "flat";
      needsUChannel = false;
    } else if (endplateMode === "flat") {
      style = "flat";
      needsUChannel = true;
    } else if (endplateMode === "folded") {
      style = "folded";
      needsUChannel = false;
    } else {
      if (isHalfBrake || motorIs230Plus) {
        style = "flat";
        needsUChannel = true;
      } else {
        style = "folded";
        needsUChannel = false;
      }
    }

    const flatItem = (appData.endplatePrices.flat || {})[chosenSize];
    const foldedItem = (appData.endplatePrices.folded || {})[chosenSize];

    if (!isRevealSide && endplateMode === "auto") {
      if (style === "folded" && foldedItem && foldedItem.enabled === false && flatItem && flatItem.enabled !== false) {
        style = "flat";
        needsUChannel = true;
      } else if (style === "flat" && flatItem && flatItem.enabled === false && foldedItem && foldedItem.enabled !== false && !isHalfBrake && !motorIs230Plus) {
        style = "folded";
        needsUChannel = false;
      }
    }

    const epTable = appData.endplatePrices[style] || appData.endplatePrices.flat;
    const epItem = epTable[chosenSize] || {
      code: "N/A",
      desc: `${chosenSize}mm ${style} endplate`,
      thickness: chosenSize >= 400 ? 4 : 3,
      price: 0,
      enabled: false
    };
    const epEnabled = epItem.enabled !== false;
    const thickness = epItem.thickness || (chosenSize >= 400 ? 4 : 3);
    const uChRaw = (needsUChannel && appData.endplatePrices.uChannel)
      ? (appData.endplatePrices.uChannel[chosenSize] || null)
      : null;

    let offsetMm = 40;
    if (isRevealSide) {
      offsetMm = 55;
    } else if (needsUChannel) {
      offsetMm = 60 + thickness;
    } else {
      offsetMm = 40;
    }

    const epPrice = epEnabled ? epItem.price : 0;
    const uChPrice = (uChRaw && uChRaw.enabled !== false) ? uChRaw.price : 0;

    return {
      size: chosenSize,
      style,
      thickness,
      offsetMm,
      isRevealSide,
      enabled: epEnabled,
      code: epItem.code,
      desc: epItem.desc,
      price: epPrice,
      rawPrice: epItem.price,
      uChannel: uChRaw ? Object.assign({}, uChRaw, { enabled: uChRaw.enabled !== false, activePrice: uChPrice }) : null
    };
  }

  function resolveEndplates(clearOpeningH, motorObj, motorNameRaw, sbNameRaw, opts, ranges) {
    if (!ranges || !ranges.length) return null;

    const sortedRanges = ranges.slice().sort((a, b) => a.maxClear - b.maxClear || a.size - b.size);
    const minClear = Math.min.apply(null, sortedRanges.map(r => r.minClear));
    const maxClear = Math.max.apply(null, sortedRanges.map(r => r.maxClear));

    if (clearOpeningH < minClear || clearOpeningH > maxClear) {
      return { outOfRange: true, minClear, maxClear };
    }

    let chosenSize = null;
    for (const r of sortedRanges) {
      if (clearOpeningH <= r.maxClear) {
        chosenSize = r.size;
        break;
      }
    }
    if (chosenSize === null) {
      return { outOfRange: true, minClear, maxClear };
    }

    const isHalfBrake = norm(sbNameRaw).includes("1/2 rd");
    const motorTorqueMax = motorObj ? motorObj.tMax : 0;
    const motorIs230Plus = motorTorqueMax >= 230 || norm(motorNameRaw).includes("230") || norm(motorNameRaw).includes("350");
    const plate60 = (motorIs230Plus || isHalfBrake);

    const left = resolveEndplateSide(chosenSize, opts.revealLeft, motorIs230Plus, isHalfBrake, opts.endplateMode);
    const right = resolveEndplateSide(chosenSize, opts.revealRight, motorIs230Plus, isHalfBrake, opts.endplateMode);

    const totalPrice = left.price + right.price
      + (left.uChannel ? left.uChannel.activePrice : 0)
      + (right.uChannel ? right.uChannel.activePrice : 0);

    return { size: chosenSize, plate60, isHalfBrake, left, right, totalPrice };
  }

  function calculateManufacturingTime(w, h, opts, slatQty, axleSizeRaw, axleObj, motorIs230Plus, hasSafetyBrake, isPowderCoatedCurtain, spec) {
    const wM = w / 1000;
    const hangDown = spec ? spec.hangDownMm : (C.HANG_DOWN_MM !== undefined ? C.HANG_DOWN_MM : 100);
    const guideHeightM = (h + hangDown) / 1000;
    const axleMode = opts.axleOnlyMode || "none";
    const isCurtainOnly = axleMode === "curtain_only";
    const isAxleOnly = axleMode === "full" || axleMode === "no_ep" || axleMode === "no_sb";
    const hourlyRate = Math.max(0, opts.mfgHourlyRate !== undefined ? (parseFloat(opts.mfgHourlyRate) || 0) : 14);

    // Curtain Assembly: Slats * 1.1875 + 42 (Galv / Plastisol) or Slats * 1.9375 + 42 (Powder Coated Curtain)
    const assemblyRate = isPowderCoatedCurtain ? 1.9375 : 1.1875;
    const assemblyLabel = isPowderCoatedCurtain ? "Curtain Assembly (Powder Coated)" : "Curtain Assembly";
    const assemblyFormula = `(${slatQty} * ${assemblyRate}) + 42`;
    const assemblyTotalTime = (slatQty * assemblyRate) + 42;

    // Axle Manufacturing: (Width_m * 4.75) + 40
    // + 5 min if 230 or 350 Nm motor
    // + 16 min if safety brake
    // + 21 min if 5.5" axle (139.7 mm)
    const axleDiaMm = parseFloat(axleSizeRaw) || 0;
    const is55Axle = axleDiaMm >= 139 || /139\.7|5\.5/.test(norm(axleSizeRaw)) || (axleObj && /5\.5/.test(axleObj.desc || ""));
    const motorSurcharge = motorIs230Plus ? 5 : 0;
    const sbSurcharge = hasSafetyBrake ? 16 : 0;
    const axleSizeSurcharge = is55Axle ? 21 : 0;
    const axleTime = (wM * 4.75) + 40 + motorSurcharge + sbSurcharge + axleSizeSurcharge;

    let axleFormula = `(${wM.toFixed(2)}m * 4.75) + 40`;
    if (motorSurcharge) axleFormula += " + 5 (230/350Nm)";
    if (sbSurcharge) axleFormula += " + 16 (SB)";
    if (axleSizeSurcharge) axleFormula += ' + 21 (5.5" Axle)';

    // Guide Manufacturing: (Guide_Height_m * 7) + 37 (Guide Height = Opening H + Hang Down)
    const guideTime = (guideHeightM * 7) + 37;
    const guideFormula = `(${guideHeightM.toFixed(2)}m * 7) + 37`;

    const allSteps = [
      { name: "Pre-picking",             formula: "18 min",                                   time: 18,                      include: true },
      { name: "Slat Cutting",            formula: `(${slatQty} * ${wM.toFixed(2)}m) * 0.224`, time: (slatQty * wM) * 0.224,  include: !isAxleOnly },
      { name: assemblyLabel,             formula: assemblyFormula,                            time: assemblyTotalTime,       include: !isAxleOnly },
      { name: "Bottom Slat Manufacture", formula: "15 min",                                   time: 15,                      include: !isAxleOnly },
      { name: "Axle Manufacturing",      formula: axleFormula,                                time: axleTime,                include: !isCurtainOnly },
      { name: "Packing Card",            formula: "10 min",                                   time: 10,                      include: true },
      { name: "Guide Manufacturing",     formula: guideFormula,                               time: guideTime,               include: !isAxleOnly && !isCurtainOnly },
      { name: "Packing Accessories",     formula: "38 min",                                   time: 38,                      include: !isAxleOnly && !isCurtainOnly },
      { name: "Dispatch & Load",         formula: "26 min",                                   time: 26,                      include: true }
    ];

    const breakdown = allSteps
      .filter(s => s.include)
      .map(s => ({
        name: s.name,
        formula: s.formula,
        time: s.time,
        cost: (s.time / 60) * hourlyRate
      }));

    const totalTimeMin = breakdown.reduce((sum, s) => sum + s.time, 0);
    const totalCost = (totalTimeMin / 60) * hourlyRate;

    return {
      totalTimeMin,
      totalHours: totalTimeMin / 60,
      totalCost,
      hourlyRate,
      breakdown
    };
  }

  Evo.getMainGridHeights = function (product) {
    const ranges = getProductEndplateRanges(product || "evo95");
    if (!ranges || !ranges.length) return [];
    const maxClear = Math.max.apply(null, ranges.map(r => r.maxClear));
    const maxOpeningH = maxClear;
    const heights = [];
    for (let h = 2000; h <= maxOpeningH; h += 100) {
      heights.push(h);
    }
    if (maxOpeningH >= 2000 && heights[heights.length - 1] !== maxOpeningH) {
      heights.push(maxOpeningH);
    }
    return heights;
  };

  Evo.getCustomBounds = function (finish, motorType, product) {
    const p = normalizeProductId(product);
    const charts = getProductCharts(p, finish);
    const motorDs = getMotorDataset(charts, motorType || "nrg");
    const axleDs = charts && charts.axle;
    const sbDs = charts && charts.sb;
    const ranges = getProductEndplateRanges(p);

    const maxAllowedW = C.MAX_WIDTH_MM || 7000;

    const epMinH = ranges.length
      ? Math.min.apply(null, ranges.map(r => r.minClear))
      : 1000;
    const epMaxH = ranges.length
      ? Math.max.apply(null, ranges.map(r => r.maxClear))
      : 5000;
    const epMaxOpeningH = Math.max(1000, epMaxH);

    if (!motorDs || !motorDs.widths.length || !motorDs.heights.length ||
        !axleDs || !axleDs.widths.length || !axleDs.heights.length ||
        !sbDs || !sbDs.widths.length || !sbDs.heights.length) {
      return { minW: 1000, maxW: maxAllowedW, minH: epMinH, maxH: epMaxOpeningH };
    }

    let minW = Infinity, maxW = -Infinity;
    let minH = Infinity, maxH = -Infinity;

    for (let hi = 0; hi < motorDs.heights.length; hi++) {
      const h = motorDs.heights[hi];
      if (h < axleDs.heights[0] || h > axleDs.heights[axleDs.heights.length - 1]) continue;
      if (h < sbDs.heights[0] || h > sbDs.heights[sbDs.heights.length - 1]) continue;

      for (let wi = 0; wi < motorDs.widths.length; wi++) {
        const w = motorDs.widths[wi];
        if (w > maxAllowedW) continue;
        if (w < axleDs.widths[0] || w > axleDs.widths[axleDs.widths.length - 1]) continue;
        if (w < sbDs.widths[0] || w > sbDs.widths[sbDs.widths.length - 1]) continue;

        const mVal = motorDs.rows[hi] && motorDs.rows[hi][wi];
        const aVal = lookupChartValue(axleDs, w, h);
        const sVal = lookupChartValue(sbDs, w, h);

        if (isValidChartCell(mVal) && isValidChartCell(aVal) && isValidChartCell(sVal)) {
          if (w < minW) minW = w;
          if (w > maxW) maxW = w;
          if (h < minH) minH = h;
          if (h > maxH) maxH = h;
        }
      }
    }

    if (!isFinite(minW)) {
      return { minW: 1000, maxW: maxAllowedW, minH: epMinH, maxH: epMaxOpeningH };
    }

    return {
      minW,
      maxW: Math.min(maxAllowedW, maxW),
      minH: Math.max(minH, epMinH),
      maxH: Math.min(maxH, epMaxOpeningH)
    };
  };

  Evo.computeFixedCost = function (r) {
    if (r.totalCost && r.totalCost > 0 && !(r.waste > 0)) return r.totalCost;
    if (r.lenMm > 0 && r.cost > 0) {
      const lenCost = (r.lenMm / 1000) * r.cost;
      if (r.totalCost && Math.abs(lenCost - r.totalCost) < 0.1) return lenCost;
    }
    if (r.totalCost && r.totalCost > 0) return Math.max(0, r.totalCost - (r.waste || 0));
    return (r.qty || 1) * (r.cost || 0);
  };

  Evo.hasChartDataForFinish = function (finish, motorType, product) {
    const p = normalizeProductId(product);
    const charts = getProductCharts(p, finish);
    const motorDs = getMotorDataset(charts, motorType || "nrg");
    const ranges = getProductEndplateRanges(p);
    return !!(motorDs && motorDs.rows.length && ranges && ranges.length);
  };

  Evo.hasAnyChartData = function () {
    const prods = ["evo95", "evo75_22g", "evo75_20g"];
    for (const p of prods) {
      if (Evo.hasChartDataForFinish("galv", "nrg", p) ||
          Evo.hasChartDataForFinish("galv", "somfy", p) ||
          Evo.hasChartDataForFinish("plastisol", "nrg", p) ||
          Evo.hasChartDataForFinish("plastisol", "somfy", p)) {
        return true;
      }
    }
    return false;
  };

  Evo.calculateBOM = function (w, h, opts) {
    const appData = Evo.state.appData;
    const product = getProductId(opts);
    const isEvo75 = isEvo75Product(product);
    const isEvo75_20G = product === "evo75_20g";
    const spec = Evo.getProductSpec(product);

    const finish = opts.finish === "plastisol" ? "plastisol" : "galv";
    const isPowderCoated = !!opts.powderCoated;
    const powderColour = opts.powderColour === "other" ? "other" : "base";
    const isPowderCoatedCurtain = isPowderCoated && finish !== "plastisol";
    const motorType = opts.motorType === "somfy" ? "somfy" : "nrg";
    const maxAllowedW = C.MAX_WIDTH_MM || 7000;
    const hangDown = spec.hangDownMm;
    const guideBelling = spec.guideBellingMm;
    const effectiveH = h + hangDown;

    const charts = getProductCharts(product, finish);
    const motorDs = getMotorDataset(charts, motorType);
    const epRanges = getProductEndplateRanges(product);

    if (!motorDs) {
      return { valid: false, reason: "missing_chart", product, finish, motorType, w, h, motorName: "---", sbName: "-", axleSize: "" };
    }
    if (!epRanges || !epRanges.length) {
      return { valid: false, reason: "missing_endplates", product, finish, motorType, w, h, motorName: "---", sbName: "-", axleSize: "" };
    }
    if (w > maxAllowedW) {
      return { valid: false, reason: "out_of_capacity", product, finish, motorType, w, h, motorName: "---", sbName: "-", axleSize: "---" };
    }

    const motorNameRaw = lookupChartValue(motorDs, w, h);
    const axleSizeRaw  = lookupChartValue(charts.axle, w, h);
    const sbNameRaw    = lookupChartValue(charts.sb, w, h);
    const torqueVal    = charts.torque && charts.torque.rows.length ? lookupChartValue(charts.torque, w, h) : null;

    if (!isValidChartCell(motorNameRaw) || !isValidChartCell(axleSizeRaw) || !isValidChartCell(sbNameRaw)) {
      return {
        valid: false,
        reason: "out_of_capacity",
        product, finish, motorType, w, h,
        motorName: motorNameRaw || "---",
        sbName: sbNameRaw || "-",
        axleSize: axleSizeRaw || "---"
      };
    }

    const motorObj = resolveMotor(motorNameRaw);
    const rawMotorObj = appData.motors.find(m =>
      normMotor(m.lookupName || "") === normMotor(motorNameRaw) ||
      normMotor(m.name || "") === normMotor(motorNameRaw) ||
      normMotor(m.code || "") === normMotor(motorNameRaw)
    ) || null;
    const headOffsetMm = motorObj ? motorObj.headOffset : (rawMotorObj ? rawMotorObj.headOffset : 0);

    const endplateRes = resolveEndplates(h, motorObj, motorNameRaw, sbNameRaw, opts, epRanges);
    if (!endplateRes) {
      return { valid: false, reason: "missing_endplates", product, finish, motorType, w, h, motorName: motorNameRaw, sbName: sbNameRaw, axleSize: axleSizeRaw };
    }
    if (endplateRes.outOfRange) {
      return {
        valid: false,
        reason: "exceeds_endplate_height",
        minClear: Math.max(1000, endplateRes.minClear),
        maxClear: endplateRes.maxClear,
        product, finish, motorType, w, h,
        motorName: motorNameRaw,
        sbName: sbNameRaw,
        axleSize: axleSizeRaw
      };
    }

    const axleMode = opts.axleOnlyMode || "none";
    const isCurtainOnly = axleMode === "curtain_only";
    const isAxleOnly = axleMode === "full" || axleMode === "no_ep" || axleMode === "no_sb";
    const isPartialBuild = axleMode !== "none";
    const includeEndplates = !isCurtainOnly && axleMode !== "no_ep";
    const includeSafetyBrake = !isCurtainOnly && axleMode !== "no_sb";

    const backOfGuidesMm = w + 2 * spec.guideWidthMm;
    const backOfAnglesMm = backOfGuidesMm + 2 * spec.angleThickMm;
    const sbRes = resolveSafetyBrake(sbNameRaw, axleSizeRaw);

    const has4InchBarrel = is4InchBarrel(axleSizeRaw);
    const plateSize = endplateRes.plate60 ? 60 : 40;

    const motorTorqueMax = motorObj ? motorObj.tMax : (rawMotorObj ? rawMotorObj.tMax : 0);
    const motorIs230Plus = motorTorqueMax >= 230 || norm(motorNameRaw).includes("230") || norm(motorNameRaw).includes("350");
    const sbIsHalfRd = endplateRes.isHalfBrake;

    const smallPlateSides = [];
    const largePlateSides = [];
    if (motorIs230Plus) largePlateSides.push("Motor");
    else smallPlateSides.push("Motor");
    if (sbIsHalfRd) largePlateSides.push("SB");
    else smallPlateSides.push("SB");

    const smallPlateQty = smallPlateSides.length;
    const largePlateQty = largePlateSides.length;

    const overallEndplatesMm = backOfAnglesMm + endplateRes.left.offsetMm + endplateRes.right.offsetMm;
    const insideEndplatesMm = overallEndplatesMm - endplateRes.left.thickness - endplateRes.right.thickness;

    const motorCutbackMm = headOffsetMm + 6;
    const sbEndplateSide = endplateRes.right;
    const sbCutbackMm = endplateRes.isHalfBrake
      ? 80
      : (sbEndplateSide.isRevealSide ? 60 : 48);
    const axleLenMm = Math.max(0, insideEndplatesMm - motorCutbackMm - sbCutbackMm);

    const axleObj = resolveAxle(axleSizeRaw, axleLenMm);
    const overallHeightMm = effectiveH + endplateRes.size;
    const curtainWidthMm = w + spec.curtainOverhangMm;
    const slatQty = Math.ceil((effectiveH + endplateRes.size) / spec.slatPitchMm);

    // Endlock & rivet quantities by product (Evo 75 > 4000mm width uses cast + wind endlocks)
    const isEvo75Wind = isEvo75 && w > 4000;
    const windEndlockPairs = isEvo75Wind
      ? (Math.ceil(Math.min(slatQty, 8) / 2) + Math.floor(Math.max(0, slatQty - 8) / 8))
      : 0;
    const windEndlockQty = windEndlockPairs * 2;
    const endlockQty = isEvo75
      ? (isEvo75Wind ? Math.max(0, Math.ceil(slatQty / 2) - windEndlockPairs) : Math.ceil(slatQty / 2))
      : slatQty;
    const spareEndlockQty = isEvo75 ? 0 : (Math.ceil(slatQty / 5) * 2);
    const rivetQty = isEvo75 ? ((endlockQty + windEndlockPairs) * 4) : (endlockQty * 2);
    const spareRivetQty = isEvo75 ? 20 : (spareEndlockQty * 2);

    const connectorQty = Math.max(3, Math.ceil(axleLenMm / 500));
    const axleAttachmentQty = Math.max(1, Math.ceil(axleLenMm / 500));

    const epExtra = appData.extraPrices;
    const lines = [];
    let materialTotal = 0;
    let wasteTotal = 0;

    for (const r of appData.bomRows) {
      const rk = r.ruleKey || Evo.assignRuleKey(r);
      let qty = r.qty;
      let lenMm = r.lenMm;
      let unitRate = r.cost;
      let matCost = 0;
      let waste = 0;
      let ruleTag = "Fixed";
      let ruleClass = "pill-f";
      let wasteRule = "No waste";
      let displayCode = r.code;
      let displayDesc = r.desc;
      let omitted = false;
      let rowTypeClass = "";

      const isAxleLookup = rk === "LOOKUP_AXLE";
      const isCollar = rk === "AX017E0";
      const isEndplateLookup = rk === "LOOKUP_ENDPLATE";
      const isPlate40 = rk === "CS575S1";
      const isPlate60 = rk === "CS575S0";
      const isSbLookup = rk === "LOOKUP_SB";
      const isSbShaftLookup = rk === "LOOKUP_SB_SHAFT";
      const isMotorLookup = rk === "LOOKUP_MOTOR";

      // CS000PK Steel Packaging is now computed at the end as a % of total material cost
      if (rk === "CS000PK") continue;
      if (rk === "WI258WS") continue;
      if (rk === "CS100RR" && (isEvo75 || (opts.wirelessSafetyEdge && !isAxleOnly))) continue;
      if (isEvo75 && (isCollar || rk === "CS955B0" || rk === "CS952S1_AXLE" || rk === "CS958E0_SPARE")) continue;
      if (!isEvo75 && rk === "CS952S1_ATT") continue;

      if (isCurtainOnly) {
        const allowedInCurtainOnly =
          rk === "CS100RR" ||
          rk === "CS950S1" ||
          rk === "CS953S0" ||
          rk === "CS958E0" ||
          rk === "CS958E0_SPARE" ||
          rk === "WI227WS" ||
          rk === "WI227WS_SPARE";

        if (!allowedInCurtainOnly) continue;
      } else if (isAxleOnly) {
        const allowedInAxleOnly =
          isAxleLookup ||
          isCollar ||
          rk === "CS952S1_AXLE" ||
          rk === "WI094WS" ||
          rk === "WI108WS" ||
          rk === "WI196WS" ||
          (isEndplateLookup && includeEndplates) ||
          isPlate40 ||
          isPlate60 ||
          (isSbLookup && includeSafetyBrake) ||
          (isSbShaftLookup && includeSafetyBrake) ||
          isMotorLookup;

        if (!allowedInAxleOnly) continue;
      }

      const skipGlobalDisabledCheck = isAxleLookup || isEndplateLookup || isSbLookup || isSbShaftLookup || isMotorLookup ||
        (rk === "CS950S1" && finish === "plastisol") || isEvo75;
      if (r.enabled === false && !skipGlobalDisabledCheck) {
        if (isAxleOnly && ((isPlate40 && smallPlateQty === 0) || (isPlate60 && largePlateQty === 0))) continue;
        lines.push({
          code: displayCode,
          desc: displayDesc,
          qty: 0,
          lenMm: 0,
          matCost: 0,
          waste: 0,
          lineTotal: 0,
          ruleTag: "Disabled (N/A)",
          ruleClass: "pill-na",
          wasteRule: "Disabled",
          omitted: true,
          rowTypeClass: ""
        });
        continue;
      }

      if (isAxleLookup) {
        rowTypeClass = "lookup-row";
        if (axleObj) {
          displayCode = axleObj.code;
          displayDesc = `Axle: ${axleObj.desc}`;
          unitRate = axleObj.pricePerM;
          lenMm = axleLenMm;
          matCost = unitRate * (axleLenMm / 1000);
          const wRes = calcHalfFullWaste(axleLenMm, axleObj.barLenM, unitRate, opts.includeWaste);
          waste = wRes.wasteCost;
          wasteRule = wRes.rule;
          const cutLabel = Number.isInteger(axleLenMm) ? axleLenMm : axleLenMm.toFixed(1);
          ruleTag = `Lookup (${cutLabel}mm)`;
          ruleClass = "pill-l";
        } else {
          displayCode = "---";
          displayDesc = `Axle: ${axleSizeRaw} (Disabled / N/A)`;
          qty = 0;
          lenMm = 0;
          matCost = 0;
          waste = 0;
          omitted = true;
          ruleTag = "Disabled (N/A)";
          ruleClass = "pill-na";
          wasteRule = "Disabled";
        }
      } else if (isCollar) {
        rowTypeClass = "wh-row";
        if (has4InchBarrel) {
          qty = connectorQty * 2;
          matCost = qty * r.cost;
          ruleTag = "102mm (2×Conn)";
          ruleClass = "pill-w";
        } else {
          if (isAxleOnly) continue;
          qty = 0;
          matCost = 0;
          omitted = true;
          ruleTag = "Not Req (>102mm)";
          ruleClass = "pill-na";
          wasteRule = "N/A";
        }
      } else if (rk === "CS952S1_AXLE") {
        rowTypeClass = "wh-row";
        qty = connectorQty;
        matCost = qty * r.cost;
        ruleTag = `Max(3,⌈Barrel/500⌉)=${connectorQty}`;
        ruleClass = "pill-w";
      } else if (isEndplateLookup) {
        const addEndplateSide = (sideName, epSide) => {
          const epTag = !epSide.enabled
            ? `${sideName} Disabled (N/A)`
            : (epSide.isRevealSide
              ? `${sideName} Reveal 55mm (${epSide.style})`
              : (epSide.uChannel
                  ? `${sideName} ${epSide.offsetMm}mm (60+${epSide.thickness}mm)`
                  : `${sideName} ${epSide.offsetMm}mm (${epSide.style})`));
          materialTotal += epSide.price;
          lines.push({
            code: epSide.code,
            desc: `End Plate — ${sideName} Hand (${epSide.desc})`,
            qty: epSide.enabled ? 1 : 0,
            lenMm: epSide.size,
            matCost: epSide.price,
            waste: 0,
            lineTotal: epSide.price,
            ruleTag: epTag,
            ruleClass: epSide.enabled ? "pill-l" : "pill-na",
            wasteRule: epSide.enabled ? "No waste" : "Disabled",
            omitted: !epSide.enabled,
            rowTypeClass: "lookup-row"
          });
          if (epSide.uChannel) {
            const u = epSide.uChannel;
            materialTotal += u.activePrice;
            lines.push({
              code: u.code,
              desc: `${u.desc} (${sideName} Hand Flat EP)`,
              qty: u.enabled ? 1 : 0,
              lenMm: u.lenMm,
              matCost: u.activePrice,
              waste: 0,
              lineTotal: u.activePrice,
              ruleTag: u.enabled ? `${sideName} U-Ch (${epSide.size}-10)` : `${sideName} U-Ch Disabled`,
              ruleClass: u.enabled ? "pill-l" : "pill-na",
              wasteRule: u.enabled ? "No waste" : "Disabled",
              omitted: !u.enabled,
              rowTypeClass: "lookup-row"
            });
          }
        };
        addEndplateSide("Left", endplateRes.left);
        addEndplateSide("Right", endplateRes.right);
        continue;
      } else if (isPlate40) {
        rowTypeClass = "lookup-row";
        qty = smallPlateQty;
        if (isAxleOnly && qty === 0) continue;
        omitted = qty === 0;
        matCost = qty * r.cost;
        ruleTag = smallPlateQty ? `${smallPlateSides.join("+")} (≤150Nm/RD)` : "Not Req (Large)";
        ruleClass = smallPlateQty ? "pill-l" : "pill-na";
      } else if (isPlate60) {
        rowTypeClass = "lookup-row";
        qty = largePlateQty;
        if (isAxleOnly && qty === 0) continue;
        omitted = qty === 0;
        matCost = qty * r.cost;
        ruleTag = largePlateQty ? `${largePlateSides.join("+")} (≥230Nm/½RD)` : "Not Req (Small)";
        ruleClass = largePlateQty ? "pill-l" : "pill-na";
      } else if (isSbLookup) {
        rowTypeClass = "lookup-row";
        if (sbRes && sbRes.sb && sbRes.sbEnabled) {
          displayCode = sbRes.sb.code;
          displayDesc = sbRes.sb.desc || `Safety Brake: ${sbRes.sb.name} (${sbRes.sb.driveshaft})`;
          matCost = sbRes.sb.price;
          ruleTag = "Lookup (SafetyB)";
          ruleClass = "pill-l";
        } else {
          displayCode = sbRes && sbRes.sb ? sbRes.sb.code : "---";
          displayDesc = `Safety Brake: ${sbNameRaw} (Disabled / N/A)`;
          qty = 0;
          matCost = 0;
          omitted = true;
          ruleTag = "Disabled (N/A)";
          ruleClass = "pill-na";
          wasteRule = "Disabled";
        }
      } else if (isSbShaftLookup) {
        if (sbRes && sbRes.sbEnabled && sbRes.is30c) {
          const hasDisc = !!(sbRes.shaft && sbRes.shaftEnabled);
          const dCode = sbRes.discCode || "DISC";
          const dQty = hasDisc ? 2 : 0;
          const dCost = hasDisc ? (dQty * sbRes.shaft.price) : 0;
          materialTotal += dCost;
          lines.push({
            code: dCode,
            desc: hasDisc ? sbRes.shaftDesc : `${sbRes.shaftDesc} (Disabled / N/A)`,
            qty: dQty,
            lenMm: 0,
            matCost: dCost,
            waste: 0,
            lineTotal: dCost,
            ruleTag: hasDisc ? "Lookup (SB Disc ×2)" : "Disabled (N/A)",
            ruleClass: hasDisc ? "pill-l" : "pill-na",
            wasteRule: hasDisc ? "No waste" : "Disabled",
            omitted: !hasDisc,
            rowTypeClass: "lookup-row"
          });

          const bObj = sbRes.baseObj;
          const hasBase = !!(bObj && sbRes.baseEnabled);
          const bCode = bObj ? (bObj.code || "SD141B0") : "SD141B0";
          const bDesc = bObj ? (bObj.desc || "Shaft for 1/2 RD") : "Shaft for 1/2 RD";
          const bQty = hasBase ? 1 : 0;
          const bCost = hasBase ? bObj.price : 0;
          materialTotal += bCost;
          lines.push({
            code: bCode,
            desc: hasBase ? bDesc : `${bDesc} (Disabled / N/A)`,
            qty: bQty,
            lenMm: 0,
            matCost: bCost,
            waste: 0,
            lineTotal: bCost,
            ruleTag: hasBase ? "Lookup (30c Shaft)" : "Disabled (N/A)",
            ruleClass: hasBase ? "pill-l" : "pill-na",
            wasteRule: hasBase ? "No waste" : "Disabled",
            omitted: !hasBase,
            rowTypeClass: "lookup-row"
          });
          continue;
        }

        rowTypeClass = "lookup-row";
        if (sbRes && sbRes.sbEnabled && sbRes.shaft && sbRes.shaftEnabled) {
          displayCode = sbRes.shaftCode || "SHAFT";
          displayDesc = sbRes.shaftDesc;
          matCost = sbRes.shaft.price;
          ruleTag = "Lookup (SB Shaft)";
          ruleClass = "pill-l";
        } else {
          displayCode = sbRes ? (sbRes.shaftCode || "SHAFT") : "SHAFT";
          displayDesc = sbRes ? `${sbRes.shaftDesc} (Disabled / N/A)` : "SB Shaft (Disabled / N/A)";
          qty = 0;
          matCost = 0;
          omitted = true;
          ruleTag = "Disabled (N/A)";
          ruleClass = "pill-na";
          wasteRule = "Disabled";
        }
      } else if (isMotorLookup) {
        rowTypeClass = "lookup-row";
        if (motorObj) {
          displayCode = motorObj.code || motorObj.name;
          displayDesc = `Motor: ${motorObj.manufacturer} ${motorObj.name} (${motorObj.wattage}W)`;
          matCost = motorObj.price;
          ruleTag = "Lookup (Motor)";
          ruleClass = "pill-l";
        } else {
          displayCode = "---";
          displayDesc = `Motor: ${motorNameRaw} (Disabled / N/A)`;
          qty = 0;
          matCost = 0;
          omitted = true;
          ruleTag = "Disabled (N/A)";
          ruleClass = "pill-na";
          wasteRule = "Disabled";
        }
      } else if (rk === "CS952S1_ATT") {
        rowTypeClass = "wh-row";
        if (isEvo75) {
          const stEn = epExtra.evo75AxleStripEnabled !== false;
          displayCode = epExtra.evo75AxleStripCode || "CS600A0";
          displayDesc = epExtra.evo75AxleStripDesc || "20swg axle attachment strips 400mm";
          qty = stEn ? connectorQty : 0;
          matCost = qty * (epExtra.evo75AxleStripPrice !== undefined ? epExtra.evo75AxleStripPrice : 0.37);
          omitted = !stEn;
          ruleTag = stEn ? `Max(3,⌈Barrel/500⌉)=${connectorQty}` : "Disabled (N/A)";
          ruleClass = stEn ? "pill-w" : "pill-na";
        } else {
          qty = connectorQty;
          const unitPerConn = r.qty ? r.cost / r.qty : r.cost;
          matCost = qty * unitPerConn;
          ruleTag = `Max(3,⌈Barrel/500⌉)=${connectorQty}`;
          ruleClass = "pill-w";
        }
      } else if (rk === "WI196WS") {
        rowTypeClass = "wh-row";
        if (isEvo75) {
          const bEn = epExtra.evo75AxleBoltEnabled !== false;
          displayCode = epExtra.evo75AxleBoltCode || "WI171WS";
          displayDesc = epExtra.evo75AxleBoltDesc || "M8 x 10 Skt Button Head Screws ZP";
          qty = bEn ? axleAttachmentQty : 0;
          matCost = qty * (epExtra.evo75AxleBoltPrice !== undefined ? epExtra.evo75AxleBoltPrice : 0.03);
          omitted = !bEn;
          ruleTag = bEn ? `⌈Barrel/500⌉=${axleAttachmentQty}` : "Disabled (N/A)";
          ruleClass = bEn ? "pill-w" : "pill-na";
        } else {
          qty = axleAttachmentQty;
          const unitHw = r.qty ? r.cost / r.qty : r.cost;
          matCost = qty * unitHw;
          ruleTag = `⌈Barrel/500⌉=${axleAttachmentQty}`;
          ruleClass = "pill-w";
        }
      } else if (rk === "WI094WS" || rk === "WI108WS") {
        rowTypeClass = "wh-row";
        qty = axleAttachmentQty;
        const unitHw = r.qty ? r.cost / r.qty : r.cost;
        matCost = qty * unitHw;
        ruleTag = `⌈Barrel/500⌉=${axleAttachmentQty}`;
        ruleClass = "pill-w";
      } else if (rk === "CS100RR") {
        rowTypeClass = "wh-row";
        lenMm = curtainWidthMm;
        matCost = (lenMm / 1000) * r.cost;
        ruleTag = "W+109 (Slat)";
        ruleClass = "pill-w";
      } else if (rk === "CS410S4") {
        rowTypeClass = "wh-row";
        const pg = norm(r.partGroup);
        const isRevealAngleSide = pg.includes("left")
          ? opts.revealLeft
          : (pg.includes("right") ? opts.revealRight : (opts.revealLeft || opts.revealRight));
        lenMm = isRevealAngleSide ? effectiveH : (effectiveH + endplateRes.size);
        if (isEvo75) {
          const angEn = epExtra.evo75AngleEnabled !== false;
          displayCode = epExtra.evo75AngleCode || "CS402S4";
          displayDesc = epExtra.evo75AngleDesc || "75x50x3 galvanised angle (5.1m)";
          const angRate = epExtra.evo75AnglePricePerM !== undefined ? epExtra.evo75AnglePricePerM : (6.91 / 2.35);
          if (angEn) {
            matCost = (lenMm / 1000) * angRate;
            ruleTag = isRevealAngleSide ? `H+50 Reveal (${effectiveH})` : `H+50+EP (${effectiveH}+${endplateRes.size})`;
            ruleClass = "pill-h";
            const wRes = calcHalfFullWaste(lenMm, C.GALV_ANGLE_STOCK_M, angRate, opts.includeWaste);
            waste = wRes.wasteCost;
            wasteRule = wRes.rule;
          } else {
            qty = 0; lenMm = 0; matCost = 0; omitted = true;
            ruleTag = "Disabled (N/A)"; ruleClass = "pill-na"; wasteRule = "Disabled";
          }
        } else {
          matCost = (lenMm / 1000) * r.cost;
          ruleTag = isRevealAngleSide ? `H+100 Reveal (${effectiveH})` : `H+100+EP (${effectiveH}+${endplateRes.size})`;
          ruleClass = "pill-h";
          const wRes = calcHalfFullWaste(lenMm, C.GALV_ANGLE_STOCK_M, r.cost, opts.includeWaste);
          waste = wRes.wasteCost;
          wasteRule = wRes.rule;
        }
      } else if (rk === "CS950S1") {
        rowTypeClass = "wh-row";
        if (isEvo75) {
          if (finish === "plastisol") {
            const plEn = epExtra.evo75PlastisolLathEnabled !== false;
            displayCode = epExtra.evo75PlastisolLathCode || "CS100P0";
            displayDesc = epExtra.evo75PlastisolLathDesc || "75mm Plastisol solid slat (m)";
            if (plEn) {
              const ratePerM = epExtra.evo75PlastisolLathPricePerM !== undefined ? epExtra.evo75PlastisolLathPricePerM : (51.25 / 66.56);
              qty = slatQty;
              lenMm = slatQty * curtainWidthMm;
              matCost = (lenMm / 1000) * ratePerM;
              ruleTag = `${slatQty}×(W+80) Plastisol`;
              ruleClass = "pill-w";
            } else {
              qty = 0; lenMm = 0; matCost = 0; omitted = true;
              ruleTag = "Disabled (N/A)"; ruleClass = "pill-na"; wasteRule = "Disabled";
            }
          } else if (isEvo75_20G) {
            const g20En = epExtra.evo75_20gLathEnabled !== false;
            displayCode = epExtra.evo75_20gLathCode || "CS190SO";
            displayDesc = epExtra.evo75_20gLathDesc || "75mm x 0.9mm (20g)";
            if (g20En) {
              const ratePerM = epExtra.evo75_20gLathPricePerM !== undefined ? epExtra.evo75_20gLathPricePerM : 0.97;
              qty = slatQty;
              lenMm = slatQty * curtainWidthMm;
              matCost = (lenMm / 1000) * ratePerM;
              ruleTag = `${slatQty}×(W+80) (20g)`;
              ruleClass = "pill-w";
            } else {
              qty = 0; lenMm = 0; matCost = 0; omitted = true;
              ruleTag = "Disabled (N/A)"; ruleClass = "pill-na"; wasteRule = "Disabled";
            }
          } else {
            const gEn = epExtra.evo75LathEnabled !== false;
            displayCode = epExtra.evo75LathCode || "CS100S0";
            displayDesc = epExtra.evo75LathDesc || "75mm 0.7mm (22g) galv solid slat (m)";
            if (gEn) {
              const ratePerM = epExtra.evo75LathPricePerM !== undefined ? epExtra.evo75LathPricePerM : (51.25 / 66.56);
              qty = slatQty;
              lenMm = slatQty * curtainWidthMm;
              matCost = (lenMm / 1000) * ratePerM;
              ruleTag = `${slatQty}×(W+80) (22g)`;
              ruleClass = "pill-w";
            } else {
              qty = 0; lenMm = 0; matCost = 0; omitted = true;
              ruleTag = "Disabled (N/A)"; ruleClass = "pill-na"; wasteRule = "Disabled";
            }
          }
        } else if (finish === "plastisol") {
          const plEnabled = epExtra.plastisolLathEnabled !== false;
          displayCode = epExtra.plastisolLathCode || "CS950P1";
          displayDesc = epExtra.plastisolLathDesc || "95mm WM Plastisol";
          if (plEnabled) {
            const ratePerM = epExtra.plastisolLathPricePerM !== undefined ? epExtra.plastisolLathPricePerM : 3.15;
            qty = slatQty;
            lenMm = slatQty * curtainWidthMm;
            matCost = (lenMm / 1000) * ratePerM;
            ruleTag = `${slatQty}×(W+109) Plastisol`;
            ruleClass = "pill-w";
          } else {
            qty = 0;
            lenMm = 0;
            matCost = 0;
            omitted = true;
            ruleTag = "Disabled (N/A)";
            ruleClass = "pill-na";
            wasteRule = "Disabled";
          }
        } else {
          const baseTotalMm = r.lenMm || 58884;
          const ratePerM = r.cost / (baseTotalMm / 1000);
          qty = slatQty;
          lenMm = slatQty * curtainWidthMm;
          matCost = (lenMm / 1000) * ratePerM;
          ruleTag = `${slatQty}×(W+109)`;
          ruleClass = "pill-w";
        }
      } else if (rk === "CS953S0") {
        rowTypeClass = "wh-row";
        if (isEvo75) {
          const brEn = epExtra.evo75BottomRailEnabled !== false;
          displayCode = epExtra.evo75BottomRailCode || "CS301S0";
          displayDesc = epExtra.evo75BottomRailDesc || "T-section bottom rail (1.6mm) 8m long";
          if (brEn) {
            const ratePerM = epExtra.evo75BottomRailPricePerM !== undefined ? epExtra.evo75BottomRailPricePerM : (5.80 / 2.08);
            lenMm = curtainWidthMm;
            matCost = (lenMm / 1000) * ratePerM;
            ruleTag = "W+80 (T-Rail)";
            ruleClass = "pill-w";
            const wRes = calcHalfFullWaste(lenMm, spec.bottomRailStockM, ratePerM, opts.includeWaste);
            waste = wRes.wasteCost;
            wasteRule = wRes.rule;
          } else {
            qty = 0; lenMm = 0; matCost = 0; omitted = true;
            ruleTag = "Disabled (N/A)"; ruleClass = "pill-na"; wasteRule = "Disabled";
          }
        } else {
          const baseLen = r.lenMm || 2103;
          const ratePerM = r.cost / (baseLen / 1000);
          lenMm = curtainWidthMm;
          matCost = (lenMm / 1000) * ratePerM;
          waste = opts.includeWaste ? (r.waste || 0) * (lenMm / baseLen) : 0;
          ruleTag = "W+109 (Slat)";
          ruleClass = "pill-w";
          wasteRule = opts.includeWaste ? "BOM prop." : "Disabled";
        }
      } else if (rk === "CS954S0") {
        rowTypeClass = "wh-row";
        if (isEvo75) {
          const gEn = isEvo75Wind
            ? (epExtra.evo75WindGuideEnabled !== false)
            : (epExtra.evo75GuideEnabled !== false);
          displayCode = isEvo75Wind
            ? (epExtra.evo75WindGuideCode || "CS6-0S0")
            : (epExtra.evo75GuideCode || "CS502S4");
          displayDesc = isEvo75Wind
            ? (epExtra.evo75WindGuideDesc || "65mm wind channel (8m)")
            : (epExtra.evo75GuideDesc || "65mm Standard Channel (5m)");
          if (gEn) {
            const ratePerM = isEvo75Wind
              ? (epExtra.evo75WindGuidePricePerM !== undefined ? epExtra.evo75WindGuidePricePerM : 4.10)
              : (epExtra.evo75GuidePricePerM !== undefined ? epExtra.evo75GuidePricePerM : (7.56 / 2.10));
            const stockM = isEvo75Wind ? (spec.windGuideStockM || 8.0) : spec.guideStockM;
            lenMm = effectiveH + guideBelling;
            matCost = (lenMm / 1000) * ratePerM;
            ruleTag = isEvo75Wind ? `H+50+${guideBelling} (Wind >4m)` : `H+50+${guideBelling}`;
            ruleClass = "pill-h";
            const wRes = calcHalfFullWaste(lenMm, stockM, ratePerM, opts.includeWaste);
            waste = wRes.wasteCost;
            wasteRule = wRes.rule;
          } else {
            qty = 0; lenMm = 0; matCost = 0; omitted = true;
            ruleTag = "Disabled (N/A)"; ruleClass = "pill-na"; wasteRule = "Disabled";
          }
        } else {
          const baseLen = r.lenMm || 2150;
          const ratePerM = r.cost / (baseLen / 1000);
          lenMm = effectiveH + guideBelling;
          matCost = (lenMm / 1000) * ratePerM;
          ruleTag = `H+100+${guideBelling}`;
          ruleClass = "pill-h";
          const wRes = calcHalfFullWaste(lenMm, C.CHANNEL_80_STOCK_M, ratePerM, opts.includeWaste);
          waste = wRes.wasteCost;
          wasteRule = wRes.rule;
        }
      } else if (rk === "CS955B0") {
        rowTypeClass = "wh-row";
        const baseLen = r.lenMm || 4200;
        const ratePerM = r.cost / (baseLen / 1000);
        lenMm = 2 * effectiveH;
        matCost = (lenMm / 1000) * ratePerM;
        waste = 0;
        ruleTag = "2×(H+100) (Brush)";
        ruleClass = "pill-h";
        wasteRule = "No waste";
      } else if (rk === "CS958E0_SPARE") {
        rowTypeClass = "wh-row";
        qty = spareEndlockQty;
        lenMm = 0;
        matCost = qty * r.cost;
        ruleTag = `2×⌈${slatQty}/5⌉ (${qty})`;
        ruleClass = "pill-h";
      } else if (rk === "CS958E0") {
        rowTypeClass = "wh-row";
        if (isEvo75) {
          if (isEvo75Wind) {
            const celEn = epExtra.evo75CastEndlockEnabled !== false;
            displayCode = epExtra.evo75CastEndlockCode || "CS21010";
            displayDesc = epExtra.evo75CastEndlockDesc || "75mm cast end lock (pair)";
            qty = celEn ? endlockQty : 0;
            lenMm = 0;
            matCost = qty * (epExtra.evo75CastEndlockPrice !== undefined ? epExtra.evo75CastEndlockPrice : 0.76);
            omitted = !celEn;
            ruleTag = celEn ? `Cast Endlocks (${qty} prs)` : "Disabled (N/A)";
            ruleClass = celEn ? "pill-h" : "pill-na";
          } else {
            const elEn = epExtra.evo75EndlockEnabled !== false;
            displayCode = epExtra.evo75EndlockCode || "CS200NM";
            displayDesc = epExtra.evo75EndlockDesc || "75mm Plastic Endlocks (Pair) - Non P/Coa";
            qty = elEn ? endlockQty : 0;
            lenMm = 0;
            matCost = qty * (epExtra.evo75EndlockPrice !== undefined ? epExtra.evo75EndlockPrice : 0.22);
            omitted = !elEn;
            ruleTag = elEn ? `⌈${slatQty}/2⌉ Pairs (${qty})` : "Disabled (N/A)";
            ruleClass = elEn ? "pill-h" : "pill-na";
          }
        } else {
          qty = endlockQty;
          lenMm = 0;
          matCost = qty * r.cost;
          ruleTag = `1×Slats (${slatQty} Slats)`;
          ruleClass = "pill-h";
        }
      } else if (rk === "WI227WS_SPARE") {
        rowTypeClass = "wh-row";
        if (isEvo75) {
          const rvEn = epExtra.evo75EndlockRivetEnabled !== false;
          displayCode = epExtra.evo75EndlockRivetCode || "WI148WS";
          displayDesc = `${epExtra.evo75EndlockRivetDesc || "4.8 x 16 x 16 Steel Rivets"} (Spare)`;
          qty = rvEn ? spareRivetQty : 0;
          matCost = qty * (epExtra.evo75EndlockRivetPrice !== undefined ? epExtra.evo75EndlockRivetPrice : 0.04);
          omitted = !rvEn;
          ruleTag = rvEn ? `Spare Endlock Rivets (${spareRivetQty})` : "Disabled (N/A)";
          ruleClass = rvEn ? "pill-f" : "pill-na";
        } else {
          const rivetUnit = r.qty ? r.cost / r.qty : 0.03;
          qty = spareRivetQty;
          matCost = qty * rivetUnit;
          ruleTag = `2×Spare Endlocks (${spareEndlockQty}×2)`;
          ruleClass = "pill-h";
        }
      } else if (rk === "WI227WS") {
        rowTypeClass = "wh-row";
        if (isEvo75) {
          const rvEn = epExtra.evo75EndlockRivetEnabled !== false;
          displayCode = epExtra.evo75EndlockRivetCode || "WI148WS";
          displayDesc = epExtra.evo75EndlockRivetDesc || "4.8 x 16 x 16 Steel Rivets";
          qty = rvEn ? rivetQty : 0;
          matCost = qty * (epExtra.evo75EndlockRivetPrice !== undefined ? epExtra.evo75EndlockRivetPrice : 0.04);
          omitted = !rvEn;
          ruleTag = rvEn
            ? (isEvo75Wind ? `4×Cast+Wind Prs (${endlockQty + windEndlockPairs}×4)` : `4×Endlock Pairs (${endlockQty}×4)`)
            : "Disabled (N/A)";
          ruleClass = rvEn ? "pill-h" : "pill-na";
        } else {
          const rivetUnit = r.qty ? r.cost / r.qty : 0.03;
          qty = rivetQty;
          matCost = qty * rivetUnit;
          ruleTag = `2×Endlocks (${endlockQty}×2)`;
          ruleClass = "pill-h";
        }
      } else if (rk === "MK241F0" && isEvo75) {
        const fitEn = epExtra.evo75FitFlyerEnabled !== false;
        displayCode = epExtra.evo75FitFlyerCode || "MK250F0";
        displayDesc = epExtra.evo75FitFlyerDesc || "SeceuroDoor EVO QR Flyer (Fitting)";
        qty = fitEn ? 1 : 0;
        matCost = fitEn ? (epExtra.evo75FitFlyerPrice !== undefined ? epExtra.evo75FitFlyerPrice : 0.08) : 0;
        omitted = !fitEn;
        ruleTag = fitEn ? "Fixed (Evo 75)" : "Disabled (N/A)";
        ruleClass = fitEn ? "pill-f" : "pill-na";
      } else if (r.wh === "W") {
        rowTypeClass = "wh-row";
        lenMm = w;
        matCost = r.cost * (w / 1000);
        waste = opts.includeWaste ? (r.waste || 0) * (w / 2000) : 0;
        ruleTag = "W (m)";
        ruleClass = "pill-w";
        wasteRule = waste > 0 ? "BOM prop." : "No waste";
      } else if (r.wh === "H") {
        rowTypeClass = "wh-row";
        lenMm = effectiveH;
        matCost = r.cost * (effectiveH / 1000);
        waste = opts.includeWaste ? (r.waste || 0) * (effectiveH / 2000) : 0;
        ruleTag = isEvo75 ? "H+50 (m)" : "H+100 (m)";
        ruleClass = "pill-h";
        wasteRule = waste > 0 ? "BOM prop." : "No waste";
      } else {
        matCost = Evo.computeFixedCost(r);
        waste = opts.includeWaste ? (r.waste || 0) : 0;
        wasteRule = waste > 0 ? "BOM fixed" : "No waste";
      }

      const lineTotal = matCost + waste;
      materialTotal += matCost;
      wasteTotal += waste;

      lines.push({
        code: displayCode,
        desc: displayDesc,
        qty,
        lenMm,
        matCost,
        waste,
        lineTotal,
        ruleTag,
        ruleClass,
        wasteRule,
        omitted,
        rowTypeClass
      });
    }

    const addFixedFixingLine = (enabled, code, desc, qtyVal, unitPrice, ruleTag, rowTypeClass) => {
      if (rowTypeClass === undefined) rowTypeClass = "lookup-row";
      const q = enabled ? qtyVal : 0;
      const c = q * (unitPrice || 0);
      materialTotal += c;
      lines.push({
        code,
        desc,
        qty: q,
        lenMm: 0,
        matCost: c,
        waste: 0,
        lineTotal: c,
        ruleTag: enabled ? ruleTag : "Disabled (N/A)",
        ruleClass: enabled ? "pill-l" : "pill-na",
        wasteRule: enabled ? "No waste" : "Disabled",
        omitted: !enabled,
        rowTypeClass
      });
    };

    if (isEvo75Wind && !isAxleOnly) {
      addFixedFixingLine(
        epExtra.evo75WindEndlockEnabled !== false,
        epExtra.evo75WindEndlockCode || "CS24010",
        epExtra.evo75WindEndlockDesc || "Cast wind end lock",
        windEndlockQty,
        epExtra.evo75WindEndlockPrice !== undefined ? epExtra.evo75WindEndlockPrice : 1.80,
        `${windEndlockPairs} prs (4 + ⌊(${slatQty}-8)/8⌋)`,
        "wh-row"
      );
    }

    if (isEvo75 && !isPartialBuild) {
      addFixedFixingLine(
        epExtra.evo75ChannelStopEnabled !== false,
        epExtra.evo75ChannelStopCode || "CS150S1",
        epExtra.evo75ChannelStopDesc || "110mm Stop for Commercial Guide (Welded)",
        4,
        epExtra.evo75ChannelStopPrice !== undefined ? epExtra.evo75ChannelStopPrice : 0.17,
        "2 per Guide (4)",
        "wh-row"
      );
    }

    if (isEvo75 && !isAxleOnly && !isCurtainOnly) {
      addFixedFixingLine(
        epExtra.evo75OmFlyerEnabled !== false,
        epExtra.evo75OmFlyerCode || "MK251F0",
        epExtra.evo75OmFlyerDesc || "EVO QR Flyer O&M Instructions",
        1,
        epExtra.evo75OmFlyerPrice !== undefined ? epExtra.evo75OmFlyerPrice : 0.08,
        "Fixed (Evo 75)",
        ""
      );
      addFixedFixingLine(
        epExtra.evo75GripBagEnabled !== false,
        epExtra.evo75GripBagCode || "PK022P0",
        epExtra.evo75GripBagDesc || 'Grip Seal Bags 6" x 9"',
        1,
        epExtra.evo75GripBagPrice !== undefined ? epExtra.evo75GripBagPrice : 0.01,
        "Fixed (Evo 75)",
        ""
      );
    }

    const rockerEnabled = epExtra.rockerSwitchEnabled !== false;
    const rockerQty = rockerEnabled ? 1 : 0;
    const rockerCost = rockerQty * (epExtra.rockerSwitchPrice || 0);
    materialTotal += rockerCost;
    lines.push({
      code: epExtra.rockerSwitchCode,
      desc: epExtra.rockerSwitchDesc,
      qty: rockerQty,
      lenMm: 0,
      matCost: rockerCost,
      waste: 0,
      lineTotal: rockerCost,
      ruleTag: rockerEnabled ? "1 per door (All)" : "Disabled (N/A)",
      ruleClass: rockerEnabled ? "pill-f" : "pill-na",
      wasteRule: rockerEnabled ? "No waste" : "Disabled",
      omitted: !rockerEnabled,
      rowTypeClass: ""
    });

    if (opts.wirelessSafetyEdge && !isAxleOnly) {
      const addWseFixed = (enFlag, code, desc, price, ruleTag) => {
        const q = enFlag ? 1 : 0;
        const c = q * (price || 0);
        materialTotal += c;
        lines.push({
          code,
          desc,
          qty: q,
          lenMm: 0,
          matCost: c,
          waste: 0,
          lineTotal: c,
          ruleTag: enFlag ? ruleTag : "Disabled (N/A)",
          ruleClass: enFlag ? "pill-f" : "pill-na",
          wasteRule: enFlag ? "No waste" : "Disabled",
          omitted: !enFlag,
          rowTypeClass: "wse-row"
        });
      };

      addWseFixed(epExtra.wseCellsEnabled !== false, epExtra.wseCellsCode, epExtra.wseCellsDesc, epExtra.wseCellsPrice, "Wireless Safety Edge");

      const wseRubEn = epExtra.wseRubberEnabled !== false;
      const wseRubLen = wseRubEn ? curtainWidthMm : 0;
      const wseRubCost = wseRubEn ? (curtainWidthMm / 1000) * (epExtra.wseRubberPricePerM || 0) : 0;
      materialTotal += wseRubCost;
      lines.push({
        code: epExtra.wseRubberCode,
        desc: epExtra.wseRubberDesc,
        qty: wseRubEn ? 1 : 0,
        lenMm: wseRubLen,
        matCost: wseRubCost,
        waste: 0,
        lineTotal: wseRubCost,
        ruleTag: wseRubEn ? (isEvo75 ? "W+80 (Bottom Rail)" : "W+109 (Bottom Slat)") : "Disabled (N/A)",
        ruleClass: wseRubEn ? "pill-w" : "pill-na",
        wasteRule: wseRubEn ? "No waste" : "Disabled",
        omitted: !wseRubEn,
        rowTypeClass: "wse-row"
      });

      addWseFixed(epExtra.wseReceiverEnabled !== false, epExtra.wseReceiverCode, epExtra.wseReceiverDesc, epExtra.wseReceiverPrice, "Wireless Safety Edge");
      addWseFixed(epExtra.wseTransmitterEnabled !== false, epExtra.wseTransmitterCode, epExtra.wseTransmitterDesc, epExtra.wseTransmitterPrice, "Wireless Safety Edge");
      addWseFixed(epExtra.wseBumpersEnabled !== false, epExtra.wseBumpersCode, epExtra.wseBumpersDesc, epExtra.wseBumpersPrice, "Wireless Safety Edge");
    }

    if (!isCurtainOnly) {
      const flatEpCount = includeEndplates
        ? ((endplateRes.left.style === "flat" ? 1 : 0) + (endplateRes.right.style === "flat" ? 1 : 0))
        : 0;
      const pressBoltEnabled = epExtra.pressBoltEnabled !== false;
      const pressBoltQty = pressBoltEnabled ? (4 + flatEpCount * 4) : 0;
      const pressBoltCost = pressBoltQty * (epExtra.pressBoltPrice || 0);
      materialTotal += pressBoltCost;
      lines.push({
        code: epExtra.pressBoltCode,
        desc: epExtra.pressBoltDesc,
        qty: pressBoltQty,
        lenMm: 0,
        matCost: pressBoltCost,
        waste: 0,
        lineTotal: pressBoltCost,
        ruleTag: !pressBoltEnabled
          ? "Disabled (N/A)"
          : (!includeEndplates
            ? "4 Axle (Excl. Flat EP)"
            : (flatEpCount > 0 ? `4 Axle + ${flatEpCount * 4} Flat EP` : "4 Axle (2/EP)")),
        ruleClass: pressBoltEnabled ? "pill-l" : "pill-na",
        wasteRule: pressBoltEnabled ? "No waste" : "Disabled",
        omitted: !pressBoltEnabled,
        rowTypeClass: "lookup-row"
      });

      if (motorIs230Plus) {
        addFixedFixingLine(epExtra.m10NylockNutEnabled !== false, epExtra.m10NylockNutCode, epExtra.m10NylockNutDesc, 4, epExtra.m10NylockNutPrice, "230+ Motor (4)");
        addFixedFixingLine(epExtra.m10CskScrewEnabled !== false, epExtra.m10CskScrewCode, epExtra.m10CskScrewDesc, 4, epExtra.m10CskScrewPrice, "230+ Motor (4)");
      } else {
        addFixedFixingLine(epExtra.m6NylockNutEnabled !== false, epExtra.m6NylockNutCode, epExtra.m6NylockNutDesc, 4, epExtra.m6NylockNutPrice, "≤150Nm Motor (4)");
        addFixedFixingLine(epExtra.m6CskScrewEnabled !== false, epExtra.m6CskScrewCode, epExtra.m6CskScrewDesc, 4, epExtra.m6CskScrewPrice, "≤150Nm Motor (4)");
      }

      const isSomfyMotor = motorType === "somfy" ||
        (motorObj && norm(motorObj.manufacturer).includes("somfy")) ||
        norm(motorNameRaw).includes("somfy");
      if (isSomfyMotor) {
        addFixedFixingLine(
          epExtra.somfyMotorPlateEnabled !== false,
          epExtra.somfyMotorPlateCode || "MT129M1",
          epExtra.somfyMotorPlateDesc || "CSI Somfy motor plate",
          1,
          epExtra.somfyMotorPlatePrice !== undefined ? epExtra.somfyMotorPlatePrice : 1.76,
          "Somfy Motor (1)"
        );
        addFixedFixingLine(
          epExtra.somfyCrownAdapterEnabled !== false,
          epExtra.somfyCrownAdapterCode || "MT102M1",
          epExtra.somfyCrownAdapterDesc || "crown wheel adapter LT60 to LT50",
          1,
          epExtra.somfyCrownAdapterPrice !== undefined ? epExtra.somfyCrownAdapterPrice : 0.15,
          "Somfy Motor (1)"
        );
        addFixedFixingLine(
          epExtra.somfyDriveWheelEnabled !== false,
          epExtra.somfyDriveWheelCode || "MT107M1",
          epExtra.somfyDriveWheelDesc || '4"16 gauge SWG drive wheel',
          1,
          epExtra.somfyDriveWheelPrice !== undefined ? epExtra.somfyDriveWheelPrice : 6.30,
          "Somfy Motor (1)"
        );
        addFixedFixingLine(
          epExtra.somfyCrownWheelEnabled !== false,
          epExtra.somfyCrownWheelCode || "MT111M1",
          epExtra.somfyCrownWheelDesc || '4" 16 SWG crown wheel',
          1,
          epExtra.somfyCrownWheelPrice !== undefined ? epExtra.somfyCrownWheelPrice : 0.86,
          "Somfy Motor (1)"
        );
        addFixedFixingLine(
          epExtra.somfyEndCapEnabled !== false,
          epExtra.somfyEndCapCode || "MT124M1",
          epExtra.somfyEndCapDesc || "end cap for motor LT50",
          1,
          epExtra.somfyEndCapPrice !== undefined ? epExtra.somfyEndCapPrice : 0.39,
          "Somfy Motor (1)"
        );
      }

      if (!isSomfyMotor && motorIs230Plus) {
        const is350Motor = motorTorqueMax >= 350 || norm(motorNameRaw).includes("350") || norm(motorNameRaw).includes("300");
        const tierPrefix = is350Motor ? "ellard350" : "ellard230";
        const tierLabel = is350Motor ? "350Nm" : "230Nm";
        const axN = norm(axleSizeRaw);

        let axleSuffix = null;
        if (axN.includes("102") && axN.includes("1.5")) axleSuffix = "Axle4_16";
        else if (axN.includes("102"))                    axleSuffix = "Axle4_10";
        else if (axN.includes("127"))                    axleSuffix = "Axle5_10";
        else if (axN.includes("139"))                    axleSuffix = "Axle55";
        else if (axN.includes("168"))                    axleSuffix = "Axle66";

        if (axleSuffix) {
          const pKey = `${tierPrefix}${axleSuffix}`;
          addFixedFixingLine(
            epExtra[`${pKey}Enabled`] !== false,
            epExtra[`${pKey}Code`],
            epExtra[`${pKey}Desc`],
            1,
            epExtra[`${pKey}Price`] || 0,
            `${tierLabel} + ${axleSizeRaw} (1)`
          );
        }
      }

      if (includeSafetyBrake && sbRes && sbRes.sb && sbRes.sbEnabled) {
        if (endplateRes.isHalfBrake) {
          addFixedFixingLine(epExtra.m12HexBoltEnabled !== false, epExtra.m12HexBoltCode, epExtra.m12HexBoltDesc, 2, epExtra.m12HexBoltPrice, "1/2 Brake (2)");
          addFixedFixingLine(epExtra.m12NylockNutEnabled !== false, epExtra.m12NylockNutCode, epExtra.m12NylockNutDesc, 2, epExtra.m12NylockNutPrice, "1/2 Brake (2)");
          addFixedFixingLine(epExtra.m12WasherEnabled !== false, epExtra.m12WasherCode, epExtra.m12WasherDesc, 2, epExtra.m12WasherPrice, "1/2 Brake (2)");
          addFixedFixingLine(epExtra.halfBrakeCableEnabled !== false, epExtra.halfBrakeCableCode, epExtra.halfBrakeCableDesc, 1, epExtra.halfBrakeCablePrice, "1/2 Brake (1)");
        } else {
          addFixedFixingLine(epExtra.m6NylockNutEnabled !== false, epExtra.m6NylockNutCode, epExtra.m6NylockNutDesc, 4, epExtra.m6NylockNutPrice, "RD Brake (4)");
          addFixedFixingLine(epExtra.m6WasherEnabled !== false, epExtra.m6WasherCode, epExtra.m6WasherDesc, 4, epExtra.m6WasherPrice, "RD Brake (4)");
          addFixedFixingLine(epExtra.m6CskScrewEnabled !== false, epExtra.m6CskScrewCode, epExtra.m6CskScrewDesc, 4, epExtra.m6CskScrewPrice, "RD Brake (4)");
          const sbNameN = norm(sbRes.sb.name);
          if (sbNameN.includes("rd80") || sbNameN.includes("rd150")) {
            addFixedFixingLine(
              epExtra.rdBrakeSwitchEnabled !== false,
              epExtra.rdBrakeSwitchCode || "SD150B2",
              epExtra.rdBrakeSwitchDesc || "Switch number 130 (8 metre cable)",
              1,
              epExtra.rdBrakeSwitchPrice !== undefined ? epExtra.rdBrakeSwitchPrice : 7.48,
              "RD80/RD150 (1)"
            );
          }
        }
      }
    }

    if (!isPartialBuild) {
      const guideSpanMm = Math.max(0, effectiveH - 500);
      const fixingsPerGuide = Math.max(2, Math.ceil(guideSpanMm / 500) + 1);
      const guideCentreMm = Math.round(guideSpanMm / Math.max(1, fixingsPerGuide - 1));
      const guideFixingEnabled = epExtra.guideFixingEnabled !== false;
      const guideFixingsQty = guideFixingEnabled ? (fixingsPerGuide * 2 + (isEvo75 ? 8 : 0)) : 0;
      const guideFixingCost = guideFixingsQty * (epExtra.guideFixingPrice || 0);
      materialTotal += guideFixingCost;
      lines.push({
        code: epExtra.guideFixingCode,
        desc: epExtra.guideFixingDesc,
        qty: guideFixingsQty,
        lenMm: 0,
        matCost: guideFixingCost,
        waste: 0,
        lineTotal: guideFixingCost,
        ruleTag: guideFixingEnabled
          ? (isEvo75 ? `${fixingsPerGuide}/guide @ ${guideCentreMm}mm + 8 EP` : `${fixingsPerGuide}/guide @ ${guideCentreMm}mm c/c`)
          : "Disabled (N/A)",
        ruleClass: guideFixingEnabled ? "pill-h" : "pill-na",
        wasteRule: guideFixingEnabled ? "No waste" : "Disabled",
        omitted: !guideFixingEnabled,
        rowTypeClass: "wh-row"
      });

      if (isEvo75) {
        addFixedFixingLine(
          epExtra.evo75ChannelNutEnabled !== false,
          epExtra.evo75ChannelNutCode || "WI092WS",
          epExtra.evo75ChannelNutDesc || "M8 nylock nut",
          fixingsPerGuide * 2,
          epExtra.evo75ChannelNutPrice !== undefined ? epExtra.evo75ChannelNutPrice : 0.01,
          `${fixingsPerGuide}/guide Channel Nuts`,
          "wh-row"
        );
        addFixedFixingLine(
          epExtra.evo75FlangeNutEnabled !== false,
          epExtra.evo75FlangeNutCode || "WI263WS",
          epExtra.evo75FlangeNutDesc || "M8 Serrated Flange Nut Grade 8.8 pitch",
          12,
          epExtra.evo75FlangeNutPrice !== undefined ? epExtra.evo75FlangeNutPrice : 0.02,
          "4 Bracket + 8 EP Nuts",
          "lookup-row"
        );
      }

      const revealCount = (opts.revealLeft ? 1 : 0) + (opts.revealRight ? 1 : 0);
      if (revealCount > 0) {
        const revealSidesLabel = opts.revealLeft && opts.revealRight ? "LH+RH" : (opts.revealLeft ? "LH" : "RH");
        const revealBoltQty = guideFixingEnabled ? fixingsPerGuide * revealCount : 0;
        const revealBoltCost = revealBoltQty * (epExtra.guideFixingPrice || 0);
        materialTotal += revealBoltCost;
        const revBoltDesc = epExtra.guideFixingDesc.includes("(Guide Fixings)")
          ? epExtra.guideFixingDesc.replace("(Guide Fixings)", "(Full Reveal)")
          : `${epExtra.guideFixingDesc} (Full Reveal)`;
        lines.push({
          code: epExtra.guideFixingCode,
          desc: revBoltDesc,
          qty: revealBoltQty,
          lenMm: 0,
          matCost: revealBoltCost,
          waste: 0,
          lineTotal: revealBoltCost,
          ruleTag: guideFixingEnabled ? `${revealSidesLabel}: ${fixingsPerGuide}/side @ ${guideCentreMm}mm c/c` : "Disabled (N/A)",
          ruleClass: guideFixingEnabled ? "pill-h" : "pill-na",
          wasteRule: guideFixingEnabled ? "No waste" : "Disabled",
          omitted: !guideFixingEnabled,
          rowTypeClass: "reveal-row"
        });

        const revealNutEnabled = epExtra.revealNutEnabled !== false;
        const revealNutQty = revealNutEnabled ? fixingsPerGuide * revealCount : 0;
        const revealNutCost = revealNutQty * (epExtra.revealNutPrice !== undefined ? epExtra.revealNutPrice : 0.01);
        materialTotal += revealNutCost;
        lines.push({
          code: epExtra.revealNutCode,
          desc: epExtra.revealNutDesc,
          qty: revealNutQty,
          lenMm: 0,
          matCost: revealNutCost,
          waste: 0,
          lineTotal: revealNutCost,
          ruleTag: revealNutEnabled ? `${revealSidesLabel} Reveal (1/bolt)` : "Disabled (N/A)",
          ruleClass: revealNutEnabled ? "pill-h" : "pill-na",
          wasteRule: revealNutEnabled ? "No waste" : "Disabled",
          omitted: !revealNutEnabled,
          rowTypeClass: "reveal-row"
        });
      }

      const revAngleEnabled = epExtra.revealAngleEnabled !== false;
      const revPricePerM = epExtra.revealAnglePricePerM || 0;
      const addRevealSide = (sideLabel) => {
        if (!revAngleEnabled) {
          lines.push({
            code: epExtra.revealAngleCode,
            desc: `${epExtra.revealAngleDesc} — ${sideLabel}`,
            qty: 0,
            lenMm: 0,
            matCost: 0,
            waste: 0,
            lineTotal: 0,
            ruleTag: "Disabled (N/A)",
            ruleClass: "pill-na",
            wasteRule: "Disabled",
            omitted: true,
            rowTypeClass: "reveal-row"
          });
          return;
        }
        const lenMm = effectiveH + endplateRes.size;
        const matCost = (lenMm / 1000) * revPricePerM;
        const wRes = calcHalfFullWaste(lenMm, C.REVEAL_ANGLE_STOCK_M, revPricePerM, opts.includeWaste);
        materialTotal += matCost;
        wasteTotal += wRes.wasteCost;
        lines.push({
          code: epExtra.revealAngleCode,
          desc: `${epExtra.revealAngleDesc} — ${sideLabel}`,
          qty: 1,
          lenMm,
          matCost,
          waste: wRes.wasteCost,
          lineTotal: matCost + wRes.wasteCost,
          ruleTag: `Reveal ${sideLabel} (H+${hangDown}+EP)`,
          ruleClass: "pill-h",
          wasteRule: wRes.rule,
          omitted: false,
          rowTypeClass: "reveal-row"
        });
      };
      if (opts.revealLeft) addRevealSide("Left");
      if (opts.revealRight) addRevealSide("Right");
    }

    // =========================================================================
    // POWDER COATING PRICING (Base Satin PC704C0/PC705C0 vs Other PC706C0/PC707C0)
    // Curtain (m², excl. Plastisol), Bottom Rail (m²), Endplates (m²),
    // Guides (linear m), Angles (linear m). (Hood & Fascia m² added in hood-engine.js)
    // =========================================================================
    const curtainAreaM2 = (slatQty * spec.slatPitchMm * curtainWidthMm) / 1e6;
    const bottomRailGirthM = spec.bottomRailGirthM || (isEvo75 ? 0.20 : 0.25);
    const bottomRailAreaM2 = (curtainWidthMm / 1000) * bottomRailGirthM;
    const singleGuideMm = effectiveH + guideBelling;
    const totalGuideMm = 2 * singleGuideMm;
    const leftAngleMm = opts.revealLeft ? effectiveH : (effectiveH + endplateRes.size);
    const rightAngleMm = opts.revealRight ? effectiveH : (effectiveH + endplateRes.size);
    const revealAngleCount = (opts.revealLeft ? 1 : 0) + (opts.revealRight ? 1 : 0);
    const revealAngleTotalMm = revealAngleCount * (effectiveH + endplateRes.size);
    const totalAngleMm = leftAngleMm + rightAngleMm + revealAngleTotalMm;

    if (isPowderCoated) {
      const useOtherCol = powderColour === "other";
      const pcM2Code = useOtherCol ? (epExtra.pcOtherM2Code || "PC706C0") : (epExtra.pcBaseM2Code || "PC704C0");
      const pcM2Rate = useOtherCol
        ? (epExtra.pcOtherM2Price !== undefined ? epExtra.pcOtherM2Price : 6.91)
        : (epExtra.pcBaseM2Price !== undefined ? epExtra.pcBaseM2Price : 3.77);
      const pcM2Enabled = useOtherCol ? (epExtra.pcOtherM2Enabled !== false) : (epExtra.pcBaseM2Enabled !== false);

      const pcLinCode = useOtherCol ? (epExtra.pcOtherLinearCode || "PC707C0") : (epExtra.pcBaseLinearCode || "PC705C0");
      const pcLinRate = useOtherCol
        ? (epExtra.pcOtherLinearPrice !== undefined ? epExtra.pcOtherLinearPrice : 1.73)
        : (epExtra.pcBaseLinearPrice !== undefined ? epExtra.pcBaseLinearPrice : 0.63);
      const pcLinEnabled = useOtherCol ? (epExtra.pcOtherLinearEnabled !== false) : (epExtra.pcBaseLinearEnabled !== false);
      const pcColLabel = useOtherCol ? "Other" : "9016/9005/7016";

      if (!isAxleOnly) {
        if (finish !== "plastisol") {
          const pcCurtainCost = pcM2Enabled ? (curtainAreaM2 * pcM2Rate) : 0;
          materialTotal += pcCurtainCost;
          lines.push({
            code: pcM2Code,
            desc: `Powder Coating — Curtain (${pcColLabel})`,
            qty: pcM2Enabled ? Number(curtainAreaM2.toFixed(2)) : 0,
            lenMm: 0,
            matCost: pcCurtainCost,
            waste: 0,
            lineTotal: pcCurtainCost,
            ruleTag: pcM2Enabled ? `${curtainAreaM2.toFixed(2)}m² × £${pcM2Rate.toFixed(2)}` : "Disabled (N/A)",
            ruleClass: pcM2Enabled ? "pill-pc" : "pill-na",
            wasteRule: pcM2Enabled ? "No waste" : "Disabled",
            omitted: !pcM2Enabled,
            rowTypeClass: "pc-row"
          });
        }

        const pcBotCost = pcM2Enabled ? (bottomRailAreaM2 * pcM2Rate) : 0;
        materialTotal += pcBotCost;
        lines.push({
          code: pcM2Code,
          desc: `Powder Coating — Bottom Rail (${pcColLabel})`,
          qty: pcM2Enabled ? Number(bottomRailAreaM2.toFixed(2)) : 0,
          lenMm: pcM2Enabled ? curtainWidthMm : 0,
          matCost: pcBotCost,
          waste: 0,
          lineTotal: pcBotCost,
          ruleTag: pcM2Enabled
            ? `${bottomRailAreaM2.toFixed(2)}m² (${(bottomRailGirthM * 1000).toFixed(0)}mm×${curtainWidthMm}) × £${pcM2Rate.toFixed(2)}`
            : "Disabled (N/A)",
          ruleClass: pcM2Enabled ? "pill-pc" : "pill-na",
          wasteRule: pcM2Enabled ? "No waste" : "Disabled",
          omitted: !pcM2Enabled,
          rowTypeClass: "pc-row"
        });
      }

      if (!isCurtainOnly && includeEndplates) {
        const epCount = (endplateRes.left.enabled ? 1 : 0) + (endplateRes.right.enabled ? 1 : 0);
        const epAreaM2 = epCount * (endplateRes.size / 1000) * (endplateRes.size / 1000);
        const pcEpCost = (pcM2Enabled && epCount > 0) ? (epAreaM2 * pcM2Rate) : 0;
        materialTotal += pcEpCost;
        lines.push({
          code: pcM2Code,
          desc: `Powder Coating — End Plates (${pcColLabel})`,
          qty: (pcM2Enabled && epCount > 0) ? Number(epAreaM2.toFixed(2)) : 0,
          lenMm: endplateRes.size,
          matCost: pcEpCost,
          waste: 0,
          lineTotal: pcEpCost,
          ruleTag: (pcM2Enabled && epCount > 0)
            ? `${epAreaM2.toFixed(2)}m² (${epCount}×${endplateRes.size}×${endplateRes.size}) × £${pcM2Rate.toFixed(2)}`
            : "Disabled (N/A)",
          ruleClass: (pcM2Enabled && epCount > 0) ? "pill-pc" : "pill-na",
          wasteRule: (pcM2Enabled && epCount > 0) ? "No waste" : "Disabled",
          omitted: !pcM2Enabled || epCount === 0,
          rowTypeClass: "pc-row"
        });
      }

      if (!isPartialBuild) {
        const pcGuideCost = pcLinEnabled ? ((totalGuideMm / 1000) * pcLinRate) : 0;
        materialTotal += pcGuideCost;
        lines.push({
          code: pcLinCode,
          desc: `Powder Coating — Guides (${pcColLabel})`,
          qty: pcLinEnabled ? 2 : 0,
          lenMm: pcLinEnabled ? totalGuideMm : 0,
          matCost: pcGuideCost,
          waste: 0,
          lineTotal: pcGuideCost,
          ruleTag: pcLinEnabled ? `2×(H+${hangDown + guideBelling}) @ £${pcLinRate.toFixed(2)}/m` : "Disabled (N/A)",
          ruleClass: pcLinEnabled ? "pill-pc" : "pill-na",
          wasteRule: pcLinEnabled ? "No waste" : "Disabled",
          omitted: !pcLinEnabled,
          rowTypeClass: "pc-row"
        });

        const angleCount = 2 + revealAngleCount;
        const pcAngleCost = pcLinEnabled ? ((totalAngleMm / 1000) * pcLinRate) : 0;
        materialTotal += pcAngleCost;
        lines.push({
          code: pcLinCode,
          desc: `Powder Coating — Angles (${pcColLabel})`,
          qty: pcLinEnabled ? angleCount : 0,
          lenMm: pcLinEnabled ? totalAngleMm : 0,
          matCost: pcAngleCost,
          waste: 0,
          lineTotal: pcAngleCost,
          ruleTag: pcLinEnabled ? `${(totalAngleMm / 1000).toFixed(2)}m (${angleCount} angles) @ £${pcLinRate.toFixed(2)}/m` : "Disabled (N/A)",
          ruleClass: pcLinEnabled ? "pill-pc" : "pill-na",
          wasteRule: pcLinEnabled ? "No waste" : "Disabled",
          omitted: !pcLinEnabled,
          rowTypeClass: "pc-row"
        });
      }
    }

    // =========================================================================
    // STEEL PACKAGING (CS000PK) — Percentage of Total Material Cost (All Builds)
    // =========================================================================
    const pkgRate = Evo.getPackagingRateForProduct(product);
    const pkgEnabled = pkgRate && pkgRate.enabled !== false;
    const pkgPct = pkgRate ? (Number(pkgRate.pct) || 0) : 18;
    const nonPkgMatTotal = materialTotal;
    const pkgCost = pkgEnabled ? (nonPkgMatTotal * (pkgPct / 100)) : 0;
    materialTotal += pkgCost;
    lines.push({
      code: (pkgRate && pkgRate.code) || "CS000PK",
      desc: `${(pkgRate && pkgRate.desc) || "Steel Packaging"} (${pkgPct}%)`,
      qty: pkgEnabled ? 1 : 0,
      lenMm: 0,
      matCost: pkgCost,
      waste: 0,
      lineTotal: pkgCost,
      ruleTag: pkgEnabled ? `${pkgPct}% of £${nonPkgMatTotal.toFixed(2)}` : "Disabled (N/A)",
      ruleClass: pkgEnabled ? "pill-f" : "pill-na",
      wasteRule: pkgEnabled ? "No waste" : "Disabled",
      omitted: !pkgEnabled,
      rowTypeClass: "",
      isPackagingLine: true,
      packagingPct: pkgPct
    });

    // =========================================================================
    // EXPERIMENTAL POWDER QUANTITY SURFACE AREA BREAKDOWN (Entire Door, Both Sides)
    // =========================================================================
    const guidePerimM = spec.guidePerimeterM || (isEvo75 ? 0.25 : 0.288);
    const anglePerimM = spec.anglePerimeterM || 0.25;
    const revealPerimM = C.REVEAL_ANGLE_PERIMETER_M || 0.20;

    const curtainBothSidesM2 = curtainAreaM2 * 2;
    const guidesBothSidesM2 = (totalGuideMm / 1000) * guidePerimM;
    const mainAnglesBothSidesM2 = ((leftAngleMm + rightAngleMm) / 1000) * anglePerimM;
    const revealAnglesBothSidesM2 = (revealAngleTotalMm / 1000) * revealPerimM;
    const endplatesBothSidesM2 = 2 * 2 * (endplateRes.size / 1000) * (endplateRes.size / 1000);

    const powderSurfaceItems = [
      {
        part: finish === "plastisol" ? "Curtain (Both Sides — Plastisol Excl. Note)" : "Curtain (Both Sides)",
        detail: `2 × ${slatQty} slats × ${spec.slatPitchMm}mm × ${curtainWidthMm}mm`,
        areaM2: curtainBothSidesM2
      },
      {
        part: "Bottom Rail (All Faces)",
        detail: `${(curtainWidthMm / 1000).toFixed(2)}m × ${(bottomRailGirthM * 1000).toFixed(0)}mm girth`,
        areaM2: bottomRailAreaM2
      },
      {
        part: "Guide Channels (Both Sides)",
        detail: `2 × ${(singleGuideMm / 1000).toFixed(2)}m × ${(guidePerimM * 1000).toFixed(0)}mm girth (in+out)`,
        areaM2: guidesBothSidesM2
      },
      {
        part: "Support Angles (Both Sides)",
        detail: `${((leftAngleMm + rightAngleMm) / 1000).toFixed(2)}m × ${(anglePerimM * 1000).toFixed(0)}mm girth (in+out)`,
        areaM2: mainAnglesBothSidesM2
      }
    ];
    if (revealAnglesBothSidesM2 > 0) {
      powderSurfaceItems.push({
        part: "Reveal Angles (Both Sides)",
        detail: `${(revealAngleTotalMm / 1000).toFixed(2)}m × ${(revealPerimM * 1000).toFixed(0)}mm girth (in+out)`,
        areaM2: revealAnglesBothSidesM2
      });
    }
    powderSurfaceItems.push({
      part: "End Plates (Both Sides)",
      detail: `2 plates × 2 sides × ${endplateRes.size}×${endplateRes.size}mm`,
      areaM2: endplatesBothSidesM2
    });

    const powderTotalAreaM2 = powderSurfaceItems.reduce((s, it) => s + it.areaM2, 0);

    const occCounts = {};
    lines.forEach(l => {
      const base = `${l.code}|${l.desc}`;
      occCounts[base] = (occCounts[base] || 0) + 1;
      l.lineKey = `${base}#${occCounts[base]}`;
    });

    const bomCost = materialTotal + wasteTotal;
    const mFrac = Math.min(0.95, Math.max(0, (opts.marginPct || 0) / 100));
    const dFrac = Math.min(0.95, Math.max(0, (opts.discountPct || 0) / 100));
    const netCost = bomCost / (1 - mFrac);
    const retailPrice = netCost / (1 - dFrac);

    const hasSafetyBrake = includeSafetyBrake && !!(sbRes && sbRes.sb && sbRes.sbEnabled);
    const mfg = calculateManufacturingTime(w, h, opts, slatQty, axleSizeRaw, axleObj, motorIs230Plus, hasSafetyBrake, isPowderCoatedCurtain, spec);

    const displayPrice = Evo.state.activePriceView === "net"
      ? netCost
      : (Evo.state.activePriceView === "retail"
          ? retailPrice
          : (Evo.state.activePriceView === "mfg" ? mfg.totalTimeMin : bomCost));

    return {
      valid: true,
      product,
      productLabel: spec.label,
      productSpec: spec,
      slatPitchMm: spec.slatPitchMm,
      hangDownMm: spec.hangDownMm,
      guideBellingMm: spec.guideBellingMm,
      guideWidthMm: spec.guideWidthMm,
      angleThickMm: spec.angleThickMm,
      finish,
      powderCoated: isPowderCoated,
      powderColour,
      isPowderCoatedCurtain,
      motorType,
      w, h,
      effectiveH,
      axleMode,
      isAxleOnly,
      isCurtainOnly,
      isPartialBuild,
      includeEndplates,
      includeSafetyBrake,
      backOfGuidesMm,
      backOfAnglesMm,
      overallEndplatesMm,
      insideEndplatesMm,
      overallHeightMm,
      curtainWidthMm,
      axleLenMm,
      motorCutbackMm,
      sbCutbackMm,
      areaM2: (w * h) / 1e6,
      motorName: motorObj ? motorObj.name : `${motorNameRaw} (Disabled)`,
      motorObj,
      axleSize: axleSizeRaw,
      axleObj,
      has4InchBarrel,
      connectorQty,
      sbName: hasSafetyBrake ? sbRes.sb.name : `${sbNameRaw} (Disabled)`,
      sbRes,
      endplateRes,
      plateSize,
      smallPlateQty,
      largePlateQty,
      torqueVal,
      slatQty,
      isEvo75Wind,
      windEndlockPairs,
      windEndlockQty,
      endlockQty,
      spareEndlockQty,
      rivetQty,
      spareRivetQty,
      materialTotal,
      wasteTotal,
      bomCost,
      netCost,
      retailPrice,
      displayPrice,
      mfgTimeMin: mfg.totalTimeMin,
      mfgHours: mfg.totalHours,
      mfgCost: mfg.totalCost,
      mfgRatePerHr: mfg.hourlyRate,
      mfgBreakdown: mfg.breakdown,
      powderSurfaceCalc: {
        items: powderSurfaceItems,
        totalAreaM2: powderTotalAreaM2
      },
      lines
    };
  };
})(window);