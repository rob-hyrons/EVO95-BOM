(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const norm = Evo.norm;

  const GRID_WIDTHS = [];
  for (let w = 1900; w <= 7000; w += 100) GRID_WIDTHS.push(w);
  const GRID_HEIGHTS = [];
  for (let h = 2000; h <= 7000; h += 100) GRID_HEIGHTS.push(h);

  const EVO75_BASE_SPEC = {
    hangDownMm: 50,
    guideBellingMm: 50,
    guideWidthMm: 65,
    angleThickMm: 3,
    curtainOverhangMm: 80, // 40mm each side
    slatPitchMm: 75,
    guideStockM: 5.0,
    windGuideStockM: 8.0,
    bottomRailStockM: 8.0,
    bottomRailGirthM: 0.20, // 75mm T-section developed surface girth (m)
    guidePerimeterM: 0.25,  // 65mm channel both sides: 2*(65+30+30) = 250mm
    anglePerimeterM: 0.25   // 75x50 angle both sides: 2*(75+50) = 250mm
  };

  Evo.PRODUCT_SPECS = {
    evo95: {
      id: "evo95",
      label: "Evo 95",
      hangDownMm: 100,
      guideBellingMm: 30,
      guideWidthMm: 83,
      angleThickMm: 5,
      curtainOverhangMm: 109, // 54.5mm each side
      slatPitchMm: 95,
      guideStockM: 8.0,
      bottomRailStockM: 8.0,
      bottomRailGirthM: 0.25, // 95mm bottom bar developed surface girth (m)
      guidePerimeterM: 0.288, // 80mm channel both sides: 2*(80+32+32) = 288mm
      anglePerimeterM: 0.25   // 75x50 angle both sides: 2*(75+50) = 250mm
    },
    evo75_22g: Object.assign({
      id: "evo75_22g",
      label: "Evo 75-22G"
    }, EVO75_BASE_SPEC),
    evo75_20g: Object.assign({
      id: "evo75_20g",
      label: "Evo 75-20G"
    }, EVO75_BASE_SPEC)
  };

  Evo.getProductSpec = function (productId) {
    if (productId === "evo75_20g") return Evo.PRODUCT_SPECS.evo75_20g;
    if (productId === "evo75_22g" || productId === "evo75") return Evo.PRODUCT_SPECS.evo75_22g;
    return Evo.PRODUCT_SPECS.evo95;
  };

  Evo.CONSTANTS = {
    MAX_WIDTH_MM: 7000,
    HANG_DOWN_MM: 100,
    GUIDE_BELLING_MM: 30,
    GUIDE_WIDTH_MM: 83,
    ANGLE_THICK_MM: 5,
    CURTAIN_OVERHANG_MM: 109, // 54.5mm each side
    GALV_ANGLE_STOCK_M: 5.1,
    CHANNEL_80_STOCK_M: 8.0,
    CHANNEL_65_STOCK_M: 5.0,
    REVEAL_ANGLE_STOCK_M: 8.0,
    REVEAL_ANGLE_PERIMETER_M: 0.20, // 50x50x5 angle both sides: 2*(50+50) = 200mm
    GRID_WIDTHS: GRID_WIDTHS,
    GRID_HEIGHTS: GRID_HEIGHTS,
    AXLE_MODE_LABELS: {
      none: "Full Shutter",
      full: "Full Axle Only",
      no_ep: "Axle Excl. End Plates",
      no_sb: "Axle Excl. Safety Brake",
      curtain_only: "Curtain Only"
    },
    STORAGE_KEY: "evo95_bom_saved_pricing_v2",
    AUTO_EXCEL_PATHS: [
      "data/Securodoor-Pricing-Lookup.xlsx",
      "Securodoor-Pricing-Lookup.xlsx",
      "data/BOM.xlsx"
    ]
  };

  Evo.defaultPackagingRates = function () {
    return [
      { id: "evo75",  slatProfile: "75",  label: "Evo 75 (75mm Slat — 22G & 20G)", code: "CS000PK", desc: "Steel Packaging — Evo 75",            pct: 1.1, enabled: true },
      { id: "evo95",  slatProfile: "95",  label: "Evo 95 (95mm Slat)",             code: "CS000PK", desc: "Steel Packaging — Evo 95",            pct: 1.8, enabled: true },
      { id: "evo77",  slatProfile: "77",  label: "Evo 77 (77mm Slat — Future)",    code: "CS000PK", desc: "Steel Packaging — Evo 77 (Future)",   pct: 2.0, enabled: true },
      { id: "evo100", slatProfile: "100", label: "Evo 100 (100mm Slat — Future)",  code: "CS000PK", desc: "Steel Packaging — Evo 100 (Future)",  pct: 1.8, enabled: true }
    ];
  };

  Evo.getPackagingRateForProduct = function (productId) {
    const appData = Evo.state && Evo.state.appData;
    const rates = (appData && Array.isArray(appData.packagingRates)) ? appData.packagingRates : Evo.defaultPackagingRates();
    let targetId = "evo95";
    if (productId === "evo75_22g" || productId === "evo75_20g" || productId === "evo75") targetId = "evo75";
    else if (productId === "evo77") targetId = "evo77";
    else if (productId === "evo100") targetId = "evo100";
    return rates.find(r => r.id === targetId) || rates.find(r => r.id === "evo95") || {
      id: targetId, slatProfile: "95", label: "Evo 95", code: "CS000PK", desc: "Steel Packaging", pct: 1.8, enabled: true
    };
  };

  Evo.defaultExtraPrices = function () {
    return {
      revealAngleCode: "CS604S1",
      revealAngleDesc: "50x50x5mm Galvanised Reveal Angle (8m)",
      revealAnglePricePerM: 3.45,
      revealAngleEnabled: true,

      pressBoltCode: "SG124P1",
      pressBoltDesc: "Press bolt M8x18 flat head 8.8",
      pressBoltPrice: 0.02,
      pressBoltEnabled: true,

      guideFixingCode: "WI053WS",
      guideFixingDesc: "M8 x 20 skt button bzp (Guide Fixings)",
      guideFixingPrice: 0.02,
      guideFixingEnabled: true,

      revealNutCode: "",
      revealNutDesc: "M8 nut",
      revealNutPrice: 0.01,
      revealNutEnabled: true,

      rockerSwitchCode: "EC100S0",
      rockerSwitchDesc: "LT internal rocker switch",
      rockerSwitchPrice: 3.06,
      rockerSwitchEnabled: true,

      wseCellsCode: "BS760B0",
      wseCellsDesc: "S/Sense Optical Safety Edge Cells 6.5m",
      wseCellsPrice: 12.00,
      wseCellsEnabled: true,

      wseRubberCode: "CS917S1",
      wseRubberDesc: "Rubber Safety edge for GFA Controls (m)",
      wseRubberPricePerM: 18.68 / 2.98,
      wseRubberEnabled: true,

      wseReceiverCode: "EC460I0",
      wseReceiverDesc: "Rollixo Receiver IO",
      wseReceiverPrice: 73.75,
      wseReceiverEnabled: true,

      wseTransmitterCode: "EC751O0",
      wseTransmitterDesc: "NRG SecuroSense BST 1.5v",
      wseTransmitterPrice: 23.94,
      wseTransmitterEnabled: true,

      wseBumpersCode: "MT162M1",
      wseBumpersDesc: "GFA Safety edge bumpers (Pair)",
      wseBumpersPrice: 3.96,
      wseBumpersEnabled: true,

      m10NylockNutCode: "WI090WS",
      m10NylockNutDesc: "M10 nylock nut type 'T'",
      m10NylockNutPrice: 0.03,
      m10NylockNutEnabled: true,

      m10CskScrewCode: "WI065WS",
      m10CskScrewDesc: "M10 x 30 Socket Countersunk Screws BZP",
      m10CskScrewPrice: 0.11,
      m10CskScrewEnabled: true,

      m12HexBoltCode: "WI054WS",
      m12HexBoltDesc: "M12 x 35 HEX Head Bolt (Full Thread)",
      m12HexBoltPrice: 0.11,
      m12HexBoltEnabled: true,

      m12NylockNutCode: "WI057WS",
      m12NylockNutDesc: "M12 Nylock Nut",
      m12NylockNutPrice: 0.05,
      m12NylockNutEnabled: true,

      m12WasherCode: "WI056WS",
      m12WasherDesc: "M12 Full Washer BZP",
      m12WasherPrice: 0.01,
      m12WasherEnabled: true,

      halfBrakeCableCode: "SD140B1",
      halfBrakeCableDesc: "7m Cable for 1/2 Brake",
      halfBrakeCablePrice: 7.76,
      halfBrakeCableEnabled: true,

      rdBrakeSwitchCode: "SD150B2",
      rdBrakeSwitchDesc: "Switch number 130 (8 metre cable)",
      rdBrakeSwitchPrice: 7.48,
      rdBrakeSwitchEnabled: true,

      // Somfy Motor Extra Components
      somfyMotorPlateCode: "MT129M1",
      somfyMotorPlateDesc: "CSI Somfy motor plate",
      somfyMotorPlatePrice: 1.76,
      somfyMotorPlateEnabled: true,

      somfyCrownAdapterCode: "MT102M1",
      somfyCrownAdapterDesc: "crown wheel adapter LT60 to LT50",
      somfyCrownAdapterPrice: 0.15,
      somfyCrownAdapterEnabled: true,

      somfyDriveWheelCode: "MT107M1",
      somfyDriveWheelDesc: '4"16 gauge SWG drive wheel',
      somfyDriveWheelPrice: 6.30,
      somfyDriveWheelEnabled: true,

      somfyCrownWheelCode: "MT111M1",
      somfyCrownWheelDesc: '4" 16 SWG crown wheel',
      somfyCrownWheelPrice: 0.86,
      somfyCrownWheelEnabled: true,

      somfyEndCapCode: "MT124M1",
      somfyEndCapDesc: "end cap for motor LT50",
      somfyEndCapPrice: 0.39,
      somfyEndCapEnabled: true,

      // Ellard 230Nm / 350Nm Motor Adaptor Sets & 158mm Wheels (by Axle)
      ellard230Axle4_16Code: "MT925M3",
      ellard230Axle4_16Desc: 'Ellard Adaptor Set for 4" 16swg 230Nm',
      ellard230Axle4_16Price: 7.89,
      ellard230Axle4_16Enabled: true,

      ellard230Axle4_10Code: "MT928M2",
      ellard230Axle4_10Desc: 'Ellard Adaptor Set for 4" 10 swg 230Nm',
      ellard230Axle4_10Price: 18.41,
      ellard230Axle4_10Enabled: true,

      ellard230Axle5_10Code: "MT926M3",
      ellard230Axle5_10Desc: 'Ellard Adaptor Set for 5" 10swg 230Nm',
      ellard230Axle5_10Price: 9.19,
      ellard230Axle5_10Enabled: true,

      ellard230Axle55Code: "MT928M1",
      ellard230Axle55Desc: 'Ellard Adaptor Set 5.5" 6swg 230Nm',
      ellard230Axle55Price: 10.68,
      ellard230Axle55Enabled: true,

      ellard230Axle66Code: "MT158D1",
      ellard230Axle66Desc: '158mm Drive wheel (6 & 5/8" 6swg)',
      ellard230Axle66Price: 130.00,
      ellard230Axle66Enabled: true,

      ellard350Axle4_16Code: "MT927M5",
      ellard350Axle4_16Desc: 'Ellard Adaptor Set for 4" 16swg 350Nm',
      ellard350Axle4_16Price: 17.87,
      ellard350Axle4_16Enabled: true,

      ellard350Axle4_10Code: "MT928M3",
      ellard350Axle4_10Desc: 'Ell Adaptor Set for 4" 10 swg 300/350nM',
      ellard350Axle4_10Price: 9.32,
      ellard350Axle4_10Enabled: true,

      ellard350Axle5_10Code: "MT927M3",
      ellard350Axle5_10Desc: 'Ellard Adaptor Set for 5" 10swg 350Nm',
      ellard350Axle5_10Price: 9.76,
      ellard350Axle5_10Enabled: true,

      ellard350Axle55Code: "MT927M4",
      ellard350Axle55Desc: 'Ellard Adaptor Set for 5.5" 6swg 350Nm',
      ellard350Axle55Price: 18.96,
      ellard350Axle55Enabled: true,

      ellard350Axle66Code: "MT158C1",
      ellard350Axle66Desc: '158mm Crown wheel (6 & 5/8" 6swg)',
      ellard350Axle66Price: 209.94,
      ellard350Axle66Enabled: true,

      m6NylockNutCode: "WI091WS",
      m6NylockNutDesc: "M6 nylock nut",
      m6NylockNutPrice: 0.01,
      m6NylockNutEnabled: true,

      m6WasherCode: "WI121WS",
      m6WasherDesc: "M6 form A washer bzp",
      m6WasherPrice: 0.01,
      m6WasherEnabled: true,

      m6CskScrewCode: "WI166WS",
      m6CskScrewDesc: "M6 X 20 CSK Sckt head screws BZP",
      m6CskScrewPrice: 0.03,
      m6CskScrewEnabled: true,

      plastisolLathCode: "CS950P1",
      plastisolLathDesc: "95mm WM Plastisol",
      plastisolLathPricePerM: 3.15,
      plastisolLathEnabled: true,

      // Evo 75 Specific Components (22G & 20G)
      evo75LathCode: "CS100S0",
      evo75LathDesc: "75mm 0.7mm (22g) galv solid slat (m)",
      evo75LathPricePerM: 51.25 / 66.56,
      evo75LathEnabled: true,

      evo75_20gLathCode: "CS190SO",
      evo75_20gLathDesc: "75mm x 0.9mm (20g)",
      evo75_20gLathPricePerM: 0.97,
      evo75_20gLathEnabled: true,

      evo75PlastisolLathCode: "CS100P0",
      evo75PlastisolLathDesc: "75mm Plastisol solid slat (m)",
      evo75PlastisolLathPricePerM: 51.25 / 66.56,
      evo75PlastisolLathEnabled: true,

      evo75BottomRailCode: "CS301S0",
      evo75BottomRailDesc: "T-section bottom rail (1.6mm) 8m long",
      evo75BottomRailPricePerM: 5.80 / 2.08,
      evo75BottomRailEnabled: true,

      evo75GuideCode: "CS502S4",
      evo75GuideDesc: "65mm Standard Channel (5m)",
      evo75GuidePricePerM: 7.56 / 2.10,
      evo75GuideEnabled: true,

      evo75WindGuideCode: "CS6-0S0",
      evo75WindGuideDesc: "65mm wind channel (8m)",
      evo75WindGuidePricePerM: 4.10,
      evo75WindGuideEnabled: true,

      evo75AngleCode: "CS402S4",
      evo75AngleDesc: "75x50x3 galvanised angle (5.1m)",
      evo75AnglePricePerM: 6.91 / 2.35,
      evo75AngleEnabled: true,

      evo75ChannelStopCode: "CS150S1",
      evo75ChannelStopDesc: "110mm Stop for Commercial Guide (Welded)",
      evo75ChannelStopPrice: 0.17,
      evo75ChannelStopEnabled: true,

      evo75EndlockCode: "CS200NM",
      evo75EndlockDesc: "75mm Plastic Endlocks (Pair) - Non P/Coa",
      evo75EndlockPrice: 0.22,
      evo75EndlockEnabled: true,

      evo75CastEndlockCode: "CS21010",
      evo75CastEndlockDesc: "75mm cast end lock (pair)",
      evo75CastEndlockPrice: 0.76,
      evo75CastEndlockEnabled: true,

      evo75WindEndlockCode: "CS24010",
      evo75WindEndlockDesc: "Cast wind end lock",
      evo75WindEndlockPrice: 1.80,
      evo75WindEndlockEnabled: true,

      evo75EndlockRivetCode: "WI148WS",
      evo75EndlockRivetDesc: "4.8 x 16 x 16 Steel Rivets",
      evo75EndlockRivetPrice: 0.04,
      evo75EndlockRivetEnabled: true,

      evo75AxleStripCode: "CS600A0",
      evo75AxleStripDesc: "20swg axle attachment strips 400mm",
      evo75AxleStripPrice: 0.37,
      evo75AxleStripEnabled: true,

      evo75AxleBoltCode: "WI171WS",
      evo75AxleBoltDesc: "M8 x 10 Skt Button Head Screws ZP",
      evo75AxleBoltPrice: 0.03,
      evo75AxleBoltEnabled: true,

      evo75PackagingCode: "CS000PK",
      evo75PackagingDesc: "Steel Packaging (Evo 75)",
      evo75PackagingPrice: 7.93,
      evo75PackagingEnabled: true,

      evo75ChannelNutCode: "WI092WS",
      evo75ChannelNutDesc: "M8 nylock nut",
      evo75ChannelNutPrice: 0.01,
      evo75ChannelNutEnabled: true,

      evo75FlangeNutCode: "WI263WS",
      evo75FlangeNutDesc: "M8 Serrated Flange Nut Grade 8.8 pitch",
      evo75FlangeNutPrice: 0.02,
      evo75FlangeNutEnabled: true,

      evo75FitFlyerCode: "MK250F0",
      evo75FitFlyerDesc: "SeceuroDoor EVO QR Flyer (Fitting)",
      evo75FitFlyerPrice: 0.08,
      evo75FitFlyerEnabled: true,

      evo75OmFlyerCode: "MK251F0",
      evo75OmFlyerDesc: "EVO QR Flyer O&M Instructions",
      evo75OmFlyerPrice: 0.08,
      evo75OmFlyerEnabled: true,

      evo75GripBagCode: "PK022P0",
      evo75GripBagDesc: 'Grip Seal Bags 6" x 9"',
      evo75GripBagPrice: 0.01,
      evo75GripBagEnabled: true,

      // Powder Coating Rates (Base Satin vs All Other Colours)
      pcBaseM2Code: "PC704C0",
      pcBaseM2Desc: "9016/9005/7016 Satin m2 cost",
      pcBaseM2Price: 3.77,
      pcBaseM2Enabled: true,

      pcBaseLinearCode: "PC705C0",
      pcBaseLinearDesc: "9016/9005/7016 Satin Linear mtr cost",
      pcBaseLinearPrice: 0.63,
      pcBaseLinearEnabled: true,

      pcOtherM2Code: "PC706C0",
      pcOtherM2Desc: "All other colours / finishes m2 cost",
      pcOtherM2Price: 6.91,
      pcOtherM2Enabled: true,

      pcOtherLinearCode: "PC707C0",
      pcOtherLinearDesc: "All other colours / finishes Linear mtr",
      pcOtherLinearPrice: 1.73,
      pcOtherLinearEnabled: true
    };
  };

  Evo.assignRuleKey = function (r) {
    if (r.ruleKey) return r.ruleKey;
    const descL = norm(r.desc);
    const codeU = String(r.code || "").toUpperCase();
    if (descL.includes("axle lookup")) return "LOOKUP_AXLE";
    if (descL.includes("endplat") && descL.includes("lookup")) return "LOOKUP_ENDPLATE";
    if (descL === "sb lookup" || (descL.includes("sb") && descL.includes("lookup") && !descL.includes("shaft"))) return "LOOKUP_SB";
    if (descL.includes("sb shaft lookup")) return "LOOKUP_SB_SHAFT";
    if (descL.includes("motor lookup")) return "LOOKUP_MOTOR";
    if (codeU === "CS952S1" && r.wh !== "W") return "CS952S1_AXLE";
    if (codeU === "CS952S1" && r.wh === "W") return "CS952S1_ATT";
    if (codeU === "CS958E0" && norm(r.partType).includes("spare")) return "CS958E0_SPARE";
    if (codeU === "WI227WS" && norm(r.partType).includes("spare")) return "WI227WS_SPARE";
    return codeU || ("ROW_" + r.row);
  };

  Evo.normalizeAppData = function (data) {
    data.extraPrices = Object.assign(Evo.defaultExtraPrices(), data.extraPrices || {});

    const defPkg = Evo.defaultPackagingRates();
    if (!Array.isArray(data.packagingRates) || !data.packagingRates.length) {
      data.packagingRates = defPkg;
    } else {
      const existingById = new Map(data.packagingRates.map(p => [p.id, p]));
      data.packagingRates = defPkg.map(d => {
        const cur = existingById.get(d.id);
        return cur ? Object.assign({}, d, cur) : d;
      });
    }

    if (Array.isArray(data.axles)) {
      data.axles.forEach(a => {
        if (a.enabled === undefined) a.enabled = true;
        if (!a.lookupSize) a.lookupSize = a.size;
      });
    }
    if (Array.isArray(data.motors)) {
      data.motors.forEach(m => {
        if (m.enabled === undefined) m.enabled = true;
        if (!m.lookupName) m.lookupName = m.name;
        if (m.code === undefined) m.code = m.name;
      });
    }
    if (Array.isArray(data.safetyBrakes)) {
      data.safetyBrakes.forEach(s => {
        if (s.enabled === undefined) s.enabled = true;
        if (!s.lookupName) s.lookupName = s.name;
        if (s.desc === undefined) s.desc = `Safety Brake: ${s.name} (${s.driveshaft})`;
      });
    }
    if (Array.isArray(data.sbShafts)) {
      data.sbShafts.forEach(sh => {
        if (sh.enabled === undefined) sh.enabled = true;
        if (!sh.lookupKey) sh.lookupKey = `${sh.driveshaft}|${sh.axleSize}`;
        if (sh.desc === undefined) sh.desc = `SB Shaft (${sh.axleSize} / ${sh.driveshaft})`;
      });
    }
    if (data.sbBaseShaft && data.sbBaseShaft.enabled === undefined) {
      data.sbBaseShaft.enabled = true;
    }
    if (data.endplatePrices) {
      ["flat", "folded", "uChannel"].forEach(cat => {
        const group = data.endplatePrices[cat] || {};
        Object.keys(group).forEach(sz => {
          if (group[sz].enabled === undefined) group[sz].enabled = true;
        });
      });
    }
    if (Array.isArray(data.bomRows)) {
      data.bomRows.forEach(r => {
        if (r.enabled === undefined) r.enabled = true;
        r.ruleKey = Evo.assignRuleKey(r);
      });
    }

    if (!data.chartsByProduct) {
      data.chartsByProduct = {
        evo95: { galv: null, plastisol: null },
        evo75_22g: { galv: null, plastisol: null },
        evo75_20g: { galv: null, plastisol: null }
      };
    }
    if (!data.chartsByProduct.evo95) data.chartsByProduct.evo95 = { galv: null, plastisol: null };
    if (!data.chartsByProduct.evo75_22g) {
      data.chartsByProduct.evo75_22g = data.chartsByProduct.evo75 || { galv: null, plastisol: null };
    }
    if (!data.chartsByProduct.evo75_20g) data.chartsByProduct.evo75_20g = { galv: null, plastisol: null };

    if (data.chartsByFinish) {
      if (data.chartsByFinish.galv && !data.chartsByProduct.evo95.galv) {
        data.chartsByProduct.evo95.galv = data.chartsByFinish.galv;
      }
      if (data.chartsByFinish.plastisol && !data.chartsByProduct.evo95.plastisol) {
        data.chartsByProduct.evo95.plastisol = data.chartsByFinish.plastisol;
      }
    }
    data.chartsByFinish = data.chartsByProduct.evo95;

    if (!data.endplateRangesByProduct) {
      data.endplateRangesByProduct = {
        evo95: Array.isArray(data.endplateRanges) ? data.endplateRanges : [],
        evo75: []
      };
    }
    if (!Array.isArray(data.endplateRangesByProduct.evo95)) {
      data.endplateRangesByProduct.evo95 = [];
    }
    if (!Array.isArray(data.endplateRangesByProduct.evo75)) {
      data.endplateRangesByProduct.evo75 = [];
    }
    if (Array.isArray(data.endplateRanges) && data.endplateRanges.length && !data.endplateRangesByProduct.evo95.length) {
      data.endplateRangesByProduct.evo95 = data.endplateRanges;
    }
    data.endplateRanges = data.endplateRangesByProduct.evo95;

    if (!Array.isArray(data.preservedSheets)) {
      data.preservedSheets = [];
    }
    return data;
  };

  Evo.createDefaultPricingData = function () {
    const data = {
      sourceName: "No Excel Workbook Loaded",
      extraPrices: Evo.defaultExtraPrices(),
      packagingRates: Evo.defaultPackagingRates(),
      axles: [
        { code: "AX130R0", size: "102 x 1.5", desc: '4" Barrel 16swg Self Colour (6.0m)', barLenM: 6.0, barPrice: 29.70, pricePerM: 4.95, enabled: true },
        { code: "AX130R1", size: "102 x 3", desc: '4" Barrel 10swg Self Colour (6.1m)', barLenM: 6.1, barPrice: 42.60, pricePerM: 42.60 / 6.1, enabled: true },
        { code: "AX131R0", size: "127 x 3.25", desc: '5" Barrel 10swg Self Colour (6.1m)', barLenM: 6.1, barPrice: 52.80, pricePerM: 52.80 / 6.1, enabled: true },
        { code: "AX131R9", size: "127 x 3.25", desc: '5" Barrel 10swg Self Colour (8m)', barLenM: 8.0, barPrice: 70.40, pricePerM: 8.80, enabled: true },
        { code: "AX132R2", size: "139.7 x 5", desc: '5.5" Barrel 6swg Self-Colour (7.5m)', barLenM: 7.5, barPrice: 135.66, pricePerM: 135.66 / 7.5, enabled: true },
        { code: "AX132R4", size: "139.7 x 5", desc: '5.5" Barrel 6swg self-colour (6m)', barLenM: 6.0, barPrice: 108.89, pricePerM: 108.89 / 6.0, enabled: true }
      ],
      motors: [
        { code: "NRG 50", name: "NRG 50", manufacturer: "Ellard", tMin: 0, tMax: 50, rpm: 12, headOffset: 26, override: "No", weight: 3, wattage: 310, price: 20.00, enabled: true },
        { code: "NRG 50 with override", name: "NRG 50 with override", manufacturer: "Ellard", tMin: 0, tMax: 50, rpm: 12, headOffset: 23, override: "Yes", weight: 3.3, wattage: 310, price: 20.70, enabled: true },
        { code: "NRG 100", name: "NRG 100", manufacturer: "Ellard", tMin: 50.01, tMax: 100, rpm: 12, headOffset: 32, override: "No", weight: 5, wattage: 345, price: 32.87, enabled: true },
        { code: "NRG 100 with override", name: "NRG 100 with override", manufacturer: "Ellard", tMin: 50.01, tMax: 100, rpm: 12, headOffset: 41.5, override: "Yes", weight: 5.2, wattage: 345, price: 29.50, enabled: true },
        { code: "NRG 150 with override", name: "NRG 150 with override", manufacturer: "Ellard", tMin: 100.01, tMax: 150, rpm: 10, headOffset: 30, override: "Yes", weight: 8.3, wattage: 390, price: 50.78, enabled: true },
        { code: "NRG 230 with override", name: "NRG 230 with override", manufacturer: "Ellard", tMin: 150.01, tMax: 230, rpm: 6, headOffset: 48.5, override: "Yes", weight: 12, wattage: 570, price: 102.59, enabled: true },
        { code: "NRG 350 with override", name: "NRG 350 with override", manufacturer: "Ellard", tMin: 230.01, tMax: 350, rpm: 7, headOffset: 48.5, override: "Yes", weight: 14, wattage: 670, price: 109.55, enabled: true }
      ],
      safetyBrakes: [
        { name: "RD80", desc: "Safety Brake: RD80 (18s)", torque: 95, driveshaft: "18s", code: "SD150B0", price: 34.65, enabled: true },
        { name: "RD150", desc: "Safety Brake: RD150 (18s)", torque: 147, driveshaft: "18s", code: "SD160B0", price: 46.61, enabled: true },
        { name: "1/2 RD", desc: "Safety Brake: 1/2 RD (30c)", torque: 332, driveshaft: "30c", code: "SD140B0", price: 32.83, enabled: true }
      ],
      sbShafts: [
        { code: "SD210B1", axleSize: '4" 16', shaftToSuit: "SD210B1", desc: 'SB Shaft (4" 16 / 18s)', price: 10.19, driveshaft: "18s", enabled: true },
        { code: "SD200B0", axleSize: '4" 10', shaftToSuit: "SD200B0", desc: 'SB Shaft (4" 10 / 18s)', price: 13.00, driveshaft: "18s", enabled: true },
        { code: "SD220B0", axleSize: '5" 10', shaftToSuit: "SD220B0", desc: 'SB Shaft (5" 10 / 18s)', price: 13.00, driveshaft: "18s", enabled: true },
        { code: "SD141B1", axleSize: '4" 16', shaftToSuit: "SD141B1", desc: 'SB Disc (4" 16 / 30c)', price: 0.85, driveshaft: "30c", enabled: true },
        { code: "SD141B2", axleSize: '4" 10', shaftToSuit: "SD141B2", desc: 'SB Disc (4" 10 / 30c)', price: 1.99, driveshaft: "30c", enabled: true },
        { code: "SD141B3", axleSize: '5" 10', shaftToSuit: "SD141B3", desc: 'SB Disc (5" 10 / 30c)', price: 1.92, driveshaft: "30c", enabled: true },
        { code: "SD141B4", axleSize: '5.5" 6swg', shaftToSuit: "SD141B4", desc: 'SB Disc (5.5" 6swg / 30c)', price: 2.84, driveshaft: "30c", enabled: true }
      ],
      sbBaseShaft: { code: "SD141B0", desc: "Shaft for 1/2 RD", price: 9.82, enabled: true },
      endplateRanges: [],
      endplateRangesByProduct: {
        evo95: [],
        evo75: []
      },
      endplatePrices: {
        flat: {
          300: { code: "BX930S0", desc: "300mm flat endplate", thickness: 3, price: 9.45, enabled: true },
          350: { code: "BX935S0", desc: "350mm flat endplate", thickness: 3, price: 9.99, enabled: true },
          400: { code: "BX940S0", desc: "400mm flat endplate", thickness: 4, price: 14.47, enabled: true },
          450: { code: "BX945S0", desc: "450mm flat endplate", thickness: 4, price: 21.03, enabled: true }
        },
        folded: {
          300: { code: "BX930S1", desc: "300mm folded endplate", thickness: 3, price: 13.42, enabled: true },
          350: { code: "BX935S1", desc: "350mm folded endplate", thickness: 3, price: 14.60, enabled: true },
          400: { code: "BX940S1", desc: "400mm folded endplate", thickness: 4, price: 16.48, enabled: true },
          450: { code: "BX945S1", desc: "450mm folded endplate", thickness: 4, price: 14.93, enabled: true }
        },
        uChannel: {
          300: { code: "CS570S0", desc: "60mm x 290mm x 48mm U-channel", lenMm: 290, price: 5.62, enabled: true },
          350: { code: "CS571S0", desc: "60mm x 340mm x 48mm U-channel", lenMm: 340, price: 4.93, enabled: true },
          400: { code: "CS572S0", desc: "60mm x 390mm x 48mm U-channel", lenMm: 390, price: 9.12, enabled: true },
          450: { code: "CS573S0", desc: "60mm x 440mm x 48mm U-channel", lenMm: 440, price: 16.07, enabled: true }
        }
      },
      chartsByProduct: {
        evo95: { galv: null, plastisol: null },
        evo75_22g: { galv: null, plastisol: null },
        evo75_20g: { galv: null, plastisol: null }
      },
      chartsByFinish: {
        galv: null,
        plastisol: null
      },
      preservedSheets: [],
      bomRows: [
        { row: 2,  code: "",           desc: "Axle lookup",                          partType: "Axle",                        partGroup: "Axle",            qty: 1,  lenMm: 2222,  weight: 21.86, cost: 19.55,            waste: 11.74, totalQty: 1,  totalCost: 31.29,            wh: "W", pricePerM: 8.7983798379838, enabled: true },
        { row: 3,  code: "AX017E0",    desc: '4 to 5" collars',                      partType: "Axle",                        partGroup: "Axle",            qty: 6,  lenMm: 0,     weight: 0,     cost: 0.57,             waste: 0,     totalQty: 6,  totalCost: 3.42,             wh: "",  pricePerM: 0, enabled: true },
        { row: 4,  code: "CS952S1",    desc: "95mm Top Rail Connector 300mm",        partType: "Axle",                        partGroup: "Axle",            qty: 3,  lenMm: 0,     weight: 0,     cost: 1.88,             waste: 0,     totalQty: 3,  totalCost: 5.64,             wh: "",  pricePerM: 0, enabled: true },
        { row: 5,  code: "",           desc: "Endplat lookup",                       partType: "Endplate",                    partGroup: "Head Assembly",   qty: 1,  lenMm: 0,     weight: 25.46, cost: 10.24,            waste: 0,     totalQty: 1,  totalCost: 10.24,            wh: "",  pricePerM: 0, enabled: true },
        { row: 6,  code: "CS575S1",    desc: "EVO Small mounting adaptor plate",     partType: "",                            partGroup: "",                qty: 2,  lenMm: 0,     weight: 0,     cost: 2.8,              waste: 0,     totalQty: 2,  totalCost: 5.6,              wh: "",  pricePerM: 0, enabled: true },
        { row: 7,  code: "CS575S0",    desc: "Large mounting plate",                 partType: "",                            partGroup: "",                qty: 0,  lenMm: 0,     weight: 0,     cost: 9.77,             waste: 0,     totalQty: 0,  totalCost: 0,                wh: "",  pricePerM: 0, enabled: true },
        { row: 8,  code: "CS000PK",    desc: "Steel Packaging",                      partType: "Nominal Value For Packaging", partGroup: "Packaging",       qty: 1,  lenMm: 0,     weight: 0,     cost: 14.47,            waste: 0,     totalQty: 1,  totalCost: 14.47,            wh: "",  pricePerM: 0, enabled: true },
        { row: 9,  code: "CS100RR",    desc: "Rubber Weather Seal",                  partType: "Bottom Rubber",               partGroup: "Bottom Lath",     qty: 1,  lenMm: 2103,  weight: 0,     cost: 3.33,             waste: 0,     totalQty: 1,  totalCost: 7.00299,          wh: "",  pricePerM: 0, enabled: true },
        { row: 10, code: "CS410S4",    desc: "75x50x5mm Galvanised Angle 5.1m",      partType: "75x50x5",                     partGroup: "Uprights Left",   qty: 1,  lenMm: 2500,  weight: 0,     cost: 4.92941176470588, waste: 0,     totalQty: 1,  totalCost: 12.3235294117647, wh: "H", pricePerM: 0, enabled: true },
        { row: 11, code: "CS410S4",    desc: "75x50x5mm Galvanised Angle 5.1m",      partType: "75x50x5",                     partGroup: "Uprights Right",  qty: 1,  lenMm: 2500,  weight: 0,     cost: 4.92941176470588, waste: 0,     totalQty: 1,  totalCost: 12.3235294117647, wh: "H", pricePerM: 0, enabled: true },
        { row: 12, code: "CS950S1",    desc: "95mm WM Galv insulated slat (per m)",  partType: "Lath Solid",                  partGroup: "Curtain",         qty: 26, lenMm: 58884, weight: 77.14, cost: 107.17,           waste: 0,     totalQty: 28, totalCost: 107.17,           wh: "W", pricePerM: 0, enabled: true },
        { row: 13, code: "CS952S1",    desc: "95mm Top Rail Connector 300mm",        partType: "Attachment Pieces",           partGroup: "Axle",            qty: 3,  lenMm: 0,     weight: 0.99,  cost: 6.39,             waste: 0,     totalQty: 3,  totalCost: 6.39,             wh: "W", pricePerM: 0, enabled: true },
        { row: 14, code: "CS953S0",    desc: "95mm WM Bottom Bar 8500mm",            partType: "Bottom Lath",                 partGroup: "Bottom Lath",     qty: 1,  lenMm: 2103,  weight: 1.83,  cost: 13.92,            waste: 0.58,  totalQty: 1,  totalCost: 14.5,             wh: "W", pricePerM: 0, enabled: true },
        { row: 15, code: "CS954S0",    desc: "80mm WM95 Standard Channel (8m)",      partType: "Channel For 95mm Insulated",  partGroup: "Uprights Left",   qty: 1,  lenMm: 2150,  weight: 8,     cost: 9.03,             waste: 6.51,  totalQty: 1,  totalCost: 15.54,            wh: "H", pricePerM: 0, enabled: true },
        { row: 16, code: "CS954S0",    desc: "80mm WM95 Standard Channel (8m)",      partType: "Channel For 95mm Insulated",  partGroup: "Uprights Right",  qty: 1,  lenMm: 2150,  weight: 8,     cost: 9.03,             waste: 6.51,  totalQty: 1,  totalCost: 15.54,            wh: "H", pricePerM: 0, enabled: true },
        { row: 17, code: "CS955B0",    desc: "95mm WM Twinpile Guide brush 8m",      partType: "Clip On Guide Seal",          partGroup: "Uprights Left",   qty: 2,  lenMm: 4200,  weight: 1.18,  cost: 8.32,             waste: 3.37,  totalQty: 2,  totalCost: 11.69,            wh: "H", pricePerM: 0, enabled: true },
        { row: 18, code: "CS955B0",    desc: "95mm WM Twinpile Guide brush 8m",      partType: "Clip On Guide Seal",          partGroup: "Uprights Right",  qty: 2,  lenMm: 4200,  weight: 1.18,  cost: 8.32,             waste: 3.37,  totalQty: 2,  totalCost: 11.69,            wh: "H", pricePerM: 0, enabled: true },
        { row: 19, code: "CS958E0",    desc: "95mm WM Universal Endlock",            partType: "Endlocks (Default)",          partGroup: "Curtain",         qty: 28, lenMm: 0,     weight: 0.28,  cost: 0.34,             waste: 0,     totalQty: 28, totalCost: 9.52,             wh: "H", pricePerM: 0, enabled: true },
        { row: 20, code: "CS958E0",    desc: "95mm WM Universal Endlock",            partType: "Spare Endlocks",              partGroup: "Fittings",        qty: 2,  lenMm: 0,     weight: 0.08,  cost: 0.34,             waste: 0,     totalQty: 2,  totalCost: 0.68,             wh: "H", pricePerM: 0, enabled: true },
        { row: 21, code: "HARIBO BAG", desc: "Haribo for Accs Bag",                  partType: "Misc | Gift",                 partGroup: "Fittings Kit",    qty: 1,  lenMm: 0,     weight: 0,     cost: 0.09,             waste: 0,     totalQty: 1,  totalCost: 0.09,             wh: "",  pricePerM: 0, enabled: true },
        { row: 22, code: "MK141B4",    desc: "UKCA Label - Industrial doors",        partType: "Misc | Literature",           partGroup: "Fittings Kit",    qty: 1,  lenMm: 0,     weight: 0,     cost: 0.21,             waste: 0,     totalQty: 1,  totalCost: 0.21,             wh: "",  pricePerM: 0, enabled: true },
        { row: 23, code: "MK241F0",    desc: "SeceuroDoor O&M & Installation Flyer", partType: "Misc | Literature",           partGroup: "Fittings Kit",    qty: 1,  lenMm: 0,     weight: 0,     cost: 0.14,             waste: 0,     totalQty: 1,  totalCost: 0.14,             wh: "",  pricePerM: 0, enabled: true },
        { row: 24, code: "",           desc: "SB lookup",                            partType: "",                            partGroup: "",                qty: 1,  lenMm: 0,     weight: 0,     cost: 44.99,            waste: 0,     totalQty: 1,  totalCost: 44.99,            wh: "",  pricePerM: 0, enabled: true },
        { row: 25, code: "",           desc: "SB shaft lookup",                      partType: "",                            partGroup: "",                qty: 1,  lenMm: 0,     weight: 2.3,   cost: 16.61,            waste: 0,     totalQty: 1,  totalCost: 16.61,            wh: "",  pricePerM: 0, enabled: true },
        { row: 26, code: "",           desc: "Motor lookup",                         partType: "",                            partGroup: "",                qty: 1,  lenMm: 0,     weight: 0,     cost: 0,                waste: 0,     totalQty: 1,  totalCost: 0,                wh: "",  pricePerM: 0, enabled: true },
        { row: 27, code: "WI094WS",    desc: "M8 full nut bzp",                      partType: "Curtain/Axle Nut To Weld",    partGroup: "Axle",            qty: 3,  lenMm: 0,     weight: 0,     cost: 0.03,             waste: 0,     totalQty: 3,  totalCost: 0.03,             wh: "",  pricePerM: 0, enabled: true },
        { row: 28, code: "WI108WS",    desc: "M8 form C washer bzp",                 partType: "Curtain/Axle Washer",         partGroup: "Axle",            qty: 3,  lenMm: 0,     weight: 0.03,  cost: 0.03,             waste: 0,     totalQty: 3,  totalCost: 0.03,             wh: "",  pricePerM: 0, enabled: true },
        { row: 29, code: "WI196WS",    desc: "M8 x 25 8.8 Hex Flange Zinc",          partType: "Curtain/Axle Bolt",           partGroup: "Axle",            qty: 3,  lenMm: 0,     weight: 0.03,  cost: 0.3,              waste: 0,     totalQty: 3,  totalCost: 0.3,              wh: "",  pricePerM: 0, enabled: true },
        { row: 30, code: "WI227WS",    desc: "4.8 x 10 Steel Rivets (500)",          partType: "Endlock Rivets",              partGroup: "Curtain",         qty: 56, lenMm: 0,     weight: 0,     cost: 1.68,             waste: 0,     totalQty: 56, totalCost: 1.68,             wh: "",  pricePerM: 0, enabled: true },
        { row: 31, code: "WI227WS",    desc: "4.8 x 10 Steel Rivets (500)",          partType: "Spare Endlock Rivets",        partGroup: "Fittings",        qty: 4,  lenMm: 0,     weight: 0,     cost: 0.12,             waste: 0,     totalQty: 4,  totalCost: 0.12,             wh: "",  pricePerM: 0, enabled: true }
      ]
    };
    return Evo.normalizeAppData(data);
  };

  Evo.state = {
    appData: Evo.createDefaultPricingData(),
    currentGrid: [],
    currentGridHeights: [],
    selectedCell: null,
    activePriceView: "bom",
    activeModalType: "plan",
    fitPageActive: false,
    tableZoom: 1,
    hasUnsavedPrices: false,
    nextCustomId: 1,
    powderCalc: {
      microns: 100,
      specificGravity: 1.5,
      transferEffPct: 85
    },
    drawerState: {
      cellKey: null,
      deselectedKeys: new Set(),
      customLines: []
    }
  };
})(window);