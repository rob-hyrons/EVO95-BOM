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

    const sbEnabled = sb.enabled !== false;
    const shaftEnabled = shaft ? shaft.enabled !== false : false;
    const baseEnabled = appData.sbBaseShaft ? appData.sbBaseShaft.enabled !== false : false;

    let shaftPrice = (shaft && shaftEnabled) ? shaft.price : 0;
    const shaftCode = shaft ? (shaft.code || shaft.shaftToSuit) : "";
    const shaftDesc = shaft ? (shaft.desc || `SB Shaft (${sb.name} / ${axleSize})`) : `SB Shaft (${sb.name} / ${axleSize})`;
    if (norm(sb.driveshaft) === "30c" && appData.sbBaseShaft && baseEnabled) {
      shaftPrice += appData.sbBaseShaft.price;
    }
    return { sb, sbEnabled, shaft, shaftEnabled, shaftCode, shaftDesc, shaftPrice };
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

  function resolveEndplates(clearOpeningH, motorObj, motorNameRaw, sbNameRaw, opts) {
    const ranges = Evo.state.appData.endplateRanges;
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

  function calculateManufacturingTime(w, h, opts, slatQty, axleSizeRaw, axleObj, motorIs230Plus, hasSafetyBrake, isPowderCoated) {
    const wM = w / 1000;
    const hangDown = C.HANG_DOWN_MM !== undefined ? C.HANG_DOWN_MM : 100;
    const guideHeightM = (h + hangDown) / 1000;
    const axleMode = opts.axleOnlyMode || "none";
    const isCurtainOnly = axleMode === "curtain_only";
    const isAxleOnly = axleMode === "full" || axleMode === "no_ep" || axleMode === "no_sb";
    const hourlyRate = Math.max(0, opts.mfgHourlyRate !== undefined ? (parseFloat(opts.mfgHourlyRate) || 0) : 14);

    // Curtain Assembly: Slats * 1.1875 + 42 (Galv / Plastisol) or Slats * 1.9375 + 42 (Powder Coated)
    const assemblyRate = isPowderCoated ? 1.9375 : 1.1875;
    const assemblyLabel = isPowderCoated ? "Curtain Assembly (Powder Coated)" : "Curtain Assembly";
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

    // Guide Manufacturing: (Guide_Height_m * 7) + 37 (Guide Height = Opening H + 100mm)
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

  Evo.getMainGridHeights = function () {
    const ranges = Evo.state.appData.endplateRanges;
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

  Evo.getCustomBounds = function (finish, motorType) {
    const appData = Evo.state.appData;
    const charts = appData.chartsByFinish && appData.chartsByFinish[finish];
    const motorDs = getMotorDataset(charts, motorType || "nrg");
    const axleDs = charts && charts.axle;
    const sbDs = charts && charts.sb;
    const ranges = appData.endplateRanges || [];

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

  Evo.hasChartDataForFinish = function (finish, motorType) {
    const appData = Evo.state.appData;
    const charts = appData.chartsByFinish && appData.chartsByFinish[finish];
    const motorDs = getMotorDataset(charts, motorType || "nrg");
    return !!(motorDs && motorDs.rows.length && appData.endplateRanges && appData.endplateRanges.length);
  };

  Evo.hasAnyChartData = function () {
    return Evo.hasChartDataForFinish("galv", "nrg")
      || Evo.hasChartDataForFinish("galv", "somfy")
      || Evo.hasChartDataForFinish("plastisol", "nrg")
      || Evo.hasChartDataForFinish("plastisol", "somfy");
  };

  Evo.calculateBOM = function (w, h, opts) {
    const appData = Evo.state.appData;
    const finish = opts.finish === "plastisol" ? "plastisol" : "galv";
    const isPowderCoated = !!(opts.powderCoated && finish === "galv");
    const motorType = opts.motorType === "somfy" ? "somfy" : "nrg";
    const maxAllowedW = C.MAX_WIDTH_MM || 7000;
    const hangDown = C.HANG_DOWN_MM !== undefined ? C.HANG_DOWN_MM : 100;
    const guideBelling = C.GUIDE_BELLING_MM !== undefined ? C.GUIDE_BELLING_MM : 30;
    const effectiveH = h + hangDown;

    const charts = appData.chartsByFinish ? appData.chartsByFinish[finish] : null;
    const motorDs = getMotorDataset(charts, motorType);

    if (!motorDs) {
      return { valid: false, reason: "missing_chart", finish, motorType, w, h, motorName: "---", sbName: "-", axleSize: "" };
    }
    if (!appData.endplateRanges || !appData.endplateRanges.length) {
      return { valid: false, reason: "missing_endplates", finish, motorType, w, h, motorName: "---", sbName: "-", axleSize: "" };
    }
    if (w > maxAllowedW) {
      return { valid: false, reason: "out_of_capacity", finish, motorType, w, h, motorName: "---", sbName: "-", axleSize: "---" };
    }

    const motorNameRaw = lookupChartValue(motorDs, w, h);
    const axleSizeRaw  = lookupChartValue(charts.axle, w, h);
    const sbNameRaw    = lookupChartValue(charts.sb, w, h);
    const torqueVal    = charts.torque && charts.torque.rows.length ? lookupChartValue(charts.torque, w, h) : null;

    if (!isValidChartCell(motorNameRaw) || !isValidChartCell(axleSizeRaw) || !isValidChartCell(sbNameRaw)) {
      return {
        valid: false,
        reason: "out_of_capacity",
        finish, motorType, w, h,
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

    const endplateRes = resolveEndplates(h, motorObj, motorNameRaw, sbNameRaw, opts);
    if (!endplateRes) {
      return { valid: false, reason: "missing_endplates", finish, motorType, w, h, motorName: motorNameRaw, sbName: sbNameRaw, axleSize: axleSizeRaw };
    }
    if (endplateRes.outOfRange) {
      return {
        valid: false,
        reason: "exceeds_endplate_height",
        minClear: Math.max(1000, endplateRes.minClear),
        maxClear: endplateRes.maxClear,
        finish, motorType, w, h,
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

    const backOfGuidesMm = w + 2 * C.GUIDE_WIDTH_MM;
    const backOfAnglesMm = backOfGuidesMm + 2 * C.ANGLE_THICK_MM;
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
    const curtainWidthMm = w + C.CURTAIN_OVERHANG_MM;
    const slatQty = Math.ceil((effectiveH + endplateRes.size) / 95);
    const endlockQty = slatQty ;
    const spareEndlockQty = Math.ceil(slatQty / 5) * 2;
    const connectorQty = Math.max(3, Math.ceil(axleLenMm / 500));
    const axleAttachmentQty = Math.max(1, Math.ceil(axleLenMm / 500));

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

      if (rk === "WI258WS") continue;
      if (rk === "CS100RR" && opts.wirelessSafetyEdge && !isAxleOnly) continue;

      if (isCurtainOnly) {
        const allowedInCurtainOnly =
          rk === "CS000PK" ||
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

      if (r.enabled === false && !isAxleLookup && !isEndplateLookup && !isSbLookup && !isSbShaftLookup && !isMotorLookup && !(rk === "CS950S1" && finish === "plastisol")) {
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
        rowTypeClass = "lookup-row";
        if (sbRes && sbRes.sbEnabled && sbRes.shaftPrice > 0) {
          displayCode = sbRes.shaftCode || "SHAFT";
          displayDesc = sbRes.shaftDesc;
          matCost = sbRes.shaftPrice;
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
        qty = connectorQty;
        const unitPerConn = r.qty ? r.cost / r.qty : r.cost;
        matCost = qty * unitPerConn;
        ruleTag = `Max(3,⌈Barrel/500⌉)=${connectorQty}`;
        ruleClass = "pill-w";
      } else if (rk === "WI094WS" || rk === "WI108WS" || rk === "WI196WS") {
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
        ruleTag = "W+127 (Slat)";
        ruleClass = "pill-w";
      } else if (rk === "CS410S4") {
        rowTypeClass = "wh-row";
        const pg = norm(r.partGroup);
        const isRevealAngleSide = pg.includes("left")
          ? opts.revealLeft
          : (pg.includes("right") ? opts.revealRight : (opts.revealLeft || opts.revealRight));
        lenMm = isRevealAngleSide ? effectiveH : (effectiveH + endplateRes.size);
        matCost = (lenMm / 1000) * r.cost;
        ruleTag = isRevealAngleSide ? `H+100 Reveal (${effectiveH})` : `H+100+EP (${effectiveH}+${endplateRes.size})`;
        ruleClass = "pill-h";
        const wRes = calcHalfFullWaste(lenMm, C.GALV_ANGLE_STOCK_M, r.cost, opts.includeWaste);
        waste = wRes.wasteCost;
        wasteRule = wRes.rule;
      } else if (rk === "CS950S1") {
        rowTypeClass = "wh-row";
        if (finish === "plastisol") {
          const epExtra = appData.extraPrices;
          const plEnabled = epExtra.plastisolLathEnabled !== false;
          displayCode = epExtra.plastisolLathCode || "CS950P1";
          displayDesc = epExtra.plastisolLathDesc || "95mm WM Plastisol";
          if (plEnabled) {
            const ratePerM = epExtra.plastisolLathPricePerM !== undefined ? epExtra.plastisolLathPricePerM : 3.15;
            qty = slatQty;
            lenMm = slatQty * curtainWidthMm;
            matCost = (lenMm / 1000) * ratePerM;
            ruleTag = `${slatQty}×(W+127) Plastisol`;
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
          ruleTag = `${slatQty}×(W+127)`;
          ruleClass = "pill-w";
        }
      } else if (rk === "CS953S0") {
        rowTypeClass = "wh-row";
        const baseLen = r.lenMm || 2103;
        const ratePerM = r.cost / (baseLen / 1000);
        lenMm = curtainWidthMm;
        matCost = (lenMm / 1000) * ratePerM;
        waste = opts.includeWaste ? (r.waste || 0) * (lenMm / baseLen) : 0;
        ruleTag = "W+127 (Slat)";
        ruleClass = "pill-w";
        wasteRule = opts.includeWaste ? "BOM prop." : "Disabled";
      } else if (rk === "CS954S0") {
        rowTypeClass = "wh-row";
        const baseLen = r.lenMm || 2150;
        const ratePerM = r.cost / (baseLen / 1000);
        lenMm = effectiveH + guideBelling;
        matCost = (lenMm / 1000) * ratePerM;
        ruleTag = `H+100+${guideBelling}`;
        ruleClass = "pill-h";
        const wRes = calcHalfFullWaste(lenMm, C.CHANNEL_80_STOCK_M, ratePerM, opts.includeWaste);
        waste = wRes.wasteCost;
        wasteRule = wRes.rule;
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
        qty = endlockQty;
        lenMm = 0;
        matCost = qty * r.cost;
        ruleTag = `2×Slats (${slatQty} Slats)`;
        ruleClass = "pill-h";
      } else if (rk === "WI227WS_SPARE") {
        const rivetUnit = r.qty ? r.cost / r.qty : 0.03;
        rowTypeClass = "wh-row";
        qty = spareEndlockQty * 2;
        matCost = qty * rivetUnit;
        ruleTag = `2×Spare Endlocks (${spareEndlockQty}×2)`;
        ruleClass = "pill-h";
      } else if (rk === "WI227WS") {
        const rivetUnit = r.qty ? r.cost / r.qty : 0.03;
        rowTypeClass = "wh-row";
        qty = endlockQty * 2;
        matCost = qty * rivetUnit;
        ruleTag = `2×Endlocks (${endlockQty}×2)`;
        ruleClass = "pill-h";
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
        ruleTag = "H+100 (m)";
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

    const epExtra = appData.extraPrices;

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
        ruleTag: wseRubEn ? "W+127 (Bottom Slat)" : "Disabled (N/A)",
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
        }
      }
    }

    if (!isPartialBuild) {
      const guideSpanMm = Math.max(0, effectiveH - 500);
      const fixingsPerGuide = Math.max(2, Math.ceil(guideSpanMm / 500) + 1);
      const guideCentreMm = Math.round(guideSpanMm / Math.max(1, fixingsPerGuide - 1));
      const guideFixingEnabled = epExtra.guideFixingEnabled !== false;
      const guideFixingsQty = guideFixingEnabled ? fixingsPerGuide * 2 : 0;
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
        ruleTag: guideFixingEnabled ? `${fixingsPerGuide}/guide @ ${guideCentreMm}mm c/c` : "Disabled (N/A)",
        ruleClass: guideFixingEnabled ? "pill-h" : "pill-na",
        wasteRule: guideFixingEnabled ? "No waste" : "Disabled",
        omitted: !guideFixingEnabled,
        rowTypeClass: "wh-row"
      });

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
          ruleTag: `Reveal ${sideLabel} (H+100+EP)`,
          ruleClass: "pill-h",
          wasteRule: wRes.rule,
          omitted: false,
          rowTypeClass: "reveal-row"
        });
      };
      if (opts.revealLeft) addRevealSide("Left");
      if (opts.revealRight) addRevealSide("Right");
    }

    // Powder Coating Costs (Galv only)
    if (isPowderCoated) {
      if (!isAxleOnly) {
        const pcCurtainEn = epExtra.pcCurtainEnabled !== false;
        const curtainAreaM2 = (slatQty * 95 * curtainWidthMm) / 1e6;
        const pcCurtainRate = epExtra.pcCurtainPricePerM2 !== undefined ? epExtra.pcCurtainPricePerM2 : 6.92;
        const pcCurtainCost = pcCurtainEn ? (curtainAreaM2 * pcCurtainRate) : 0;
        materialTotal += pcCurtainCost;
        lines.push({
          code: epExtra.pcCurtainCode || "PC-CURTAIN",
          desc: epExtra.pcCurtainDesc || "Powder Coating — Curtain (per m²)",
          qty: pcCurtainEn ? Number(curtainAreaM2.toFixed(2)) : 0,
          lenMm: 0,
          matCost: pcCurtainCost,
          waste: 0,
          lineTotal: pcCurtainCost,
          ruleTag: pcCurtainEn ? `${curtainAreaM2.toFixed(2)}m² × £${pcCurtainRate.toFixed(2)}` : "Disabled (N/A)",
          ruleClass: pcCurtainEn ? "pill-w" : "pill-na",
          wasteRule: pcCurtainEn ? "No waste" : "Disabled",
          omitted: !pcCurtainEn,
          rowTypeClass: "reveal-row"
        });

        const pcBotEn = epExtra.pcBottomLathEnabled !== false;
        const pcBotRate = epExtra.pcBottomLathPricePerM !== undefined ? epExtra.pcBottomLathPricePerM : 1.73;
        const pcBotCost = pcBotEn ? ((curtainWidthMm / 1000) * pcBotRate) : 0;
        materialTotal += pcBotCost;
        lines.push({
          code: epExtra.pcBottomLathCode || "PC-BOTTOM",
          desc: epExtra.pcBottomLathDesc || "Powder Coating — Bottom Lath (per m)",
          qty: pcBotEn ? 1 : 0,
          lenMm: pcBotEn ? curtainWidthMm : 0,
          matCost: pcBotCost,
          waste: 0,
          lineTotal: pcBotCost,
          ruleTag: pcBotEn ? `W+127 @ £${pcBotRate.toFixed(2)}/m` : "Disabled (N/A)",
          ruleClass: pcBotEn ? "pill-w" : "pill-na",
          wasteRule: pcBotEn ? "No waste" : "Disabled",
          omitted: !pcBotEn,
          rowTypeClass: "reveal-row"
        });
      }

      if (!isPartialBuild) {
        const pcGuideEn = epExtra.pcGuidesEnabled !== false;
        const singleGuideMm = effectiveH + guideBelling;
        const totalGuideMm = 2 * singleGuideMm;
        const pcGuideRate = epExtra.pcGuidesPricePerM !== undefined ? epExtra.pcGuidesPricePerM : 1.73;
        const pcGuideCost = pcGuideEn ? ((totalGuideMm / 1000) * pcGuideRate) : 0;
        materialTotal += pcGuideCost;
        lines.push({
          code: epExtra.pcGuidesCode || "PC-GUIDES",
          desc: epExtra.pcGuidesDesc || "Powder Coating — Guides (per m)",
          qty: pcGuideEn ? 2 : 0,
          lenMm: pcGuideEn ? totalGuideMm : 0,
          matCost: pcGuideCost,
          waste: 0,
          lineTotal: pcGuideCost,
          ruleTag: pcGuideEn ? `2×(H+130) @ £${pcGuideRate.toFixed(2)}/m` : "Disabled (N/A)",
          ruleClass: pcGuideEn ? "pill-h" : "pill-na",
          wasteRule: pcGuideEn ? "No waste" : "Disabled",
          omitted: !pcGuideEn,
          rowTypeClass: "reveal-row"
        });
      }
    }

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
    const mfg = calculateManufacturingTime(w, h, opts, slatQty, axleSizeRaw, axleObj, motorIs230Plus, hasSafetyBrake, isPowderCoated);

    const displayPrice = Evo.state.activePriceView === "net"
      ? netCost
      : (Evo.state.activePriceView === "retail"
          ? retailPrice
          : (Evo.state.activePriceView === "mfg" ? mfg.totalTimeMin : bomCost));

    return {
      valid: true,
      finish,
      powderCoated: isPowderCoated,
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
      lines
    };
  };
})(window);
