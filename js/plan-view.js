(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const escapeHtml = Evo.escapeHtml;

  Evo.buildPlanViewSVG = function (res) {
    const appData = Evo.state.appData;
    const isEvo75 = res.product === "evo75";
    const slatPitchMm = res.slatPitchMm || (isEvo75 ? 75 : 95);
    const guideWidthMm = res.guideWidthMm || (isEvo75 ? 65 : 83);
    const angleThickMm = res.angleThickMm || (isEvo75 ? 3 : 5);
    const overhangSideMm = isEvo75 ? 40 : 54.5;
    const guideCode = isEvo75
      ? (res.isEvo75Wind
          ? ((appData.extraPrices && appData.extraPrices.evo75WindGuideCode) || "CS6-0S0")
          : ((appData.extraPrices && appData.extraPrices.evo75GuideCode) || "CS502S4"))
      : "CS954S0";
    const angleCode = isEvo75 ? ((appData.extraPrices && appData.extraPrices.evo75AngleCode) || "CS402S4") : "CS410S4";

    const epSize = res.endplateRes.size;
    const offL = res.endplateRes.left.offsetMm;
    const offR = res.endplateRes.right.offsetMm;

    const cx = 520;
    const coHalf = 195;
    const guideW = isEvo75 ? 46 : 58;
    const angThick = isEvo75 ? 4.5 : 6;
    const wallFaceY = 98;
    const guideTopY = 102;
    const guideBotY = 158;
    const lathMidY = 130;
    const lathHalfH = 5.5;
    const lathPen = isEvo75 ? 32 : 44;
    const epBotY = 250;

    const offVisL = Math.round(offL * 0.95);
    const offVisR = Math.round(offR * 0.95);

    const coL = cx - coHalf;
    const coR = cx + coHalf;
    const lathL = coL - lathPen;
    const lathR = coR + lathPen;
    const guideBackL = coL - guideW;
    const guideBackR = coR + guideW;
    const angBackL = guideBackL - angThick;
    const angBackR = guideBackR + angThick;
    const epOuterL = angBackL - offVisL;
    const epOuterR = angBackR + offVisR;

    const epThickVisL = res.endplateRes.left.thickness >= 4 ? 5.5 : 4.2;
    const epThickVisR = res.endplateRes.right.thickness >= 4 ? 5.5 : 4.2;
    const epInnerL = epOuterL + epThickVisL;
    const epInnerR = epOuterR - epThickVisR;

    const motorCutVis = Math.round((res.motorCutbackMm || 0) * 0.95);
    const sbCutVis = Math.round((res.sbCutbackMm || 0) * 0.95);
    const barrelL = epInnerL + motorCutVis;
    const barrelR = epInnerR - sbCutVis;
    const barrelTopY = 192;
    const barrelBotY = 222;
    const axleLenStr = Number.isInteger(res.axleLenMm) ? res.axleLenMm : res.axleLenMm.toFixed(1);

    const rectAttr = (x1, x2, y1, y2) => {
      const x = Math.min(x1, x2);
      const y = Math.min(y1, y2);
      const w = Math.abs(x2 - x1);
      const h = Math.abs(y2 - y1);
      return `x="${x}" y="${y}" width="${w}" height="${h}"`;
    };

    const drawVertBolt = (bx, yTop, yBot) => `
      <g class="bolt-v">
        <line x1="${bx}" y1="${yTop - 7}" x2="${bx}" y2="${yBot + 9}" stroke="#64748b" stroke-width="0.9" stroke-dasharray="3 2" />
        <rect x="${bx - 4.5}" y="${yTop - 4}" width="9" height="4" rx="0.8" fill="#334155" stroke="#0f172a" stroke-width="0.7" />
        <rect x="${bx - 1.8}" y="${yTop}" width="3.6" height="${yBot - yTop + 5}" fill="#475569" stroke="#0f172a" stroke-width="0.6" />
        <rect x="${bx - 5}" y="${yBot}" width="10" height="1.8" fill="#64748b" />
        <rect x="${bx - 4}" y="${yBot + 1.8}" width="8" height="3.8" rx="0.6" fill="#334155" stroke="#0f172a" stroke-width="0.7" />
      </g>
    `;

    const drawHorizBolt = (xA, xB, by, headLeft) => {
      const minX = Math.min(xA, xB);
      const maxX = Math.max(xA, xB);
      const headX = headLeft ? minX - 4 : maxX;
      const nutX = headLeft ? maxX : minX - 3.8;
      const washX = headLeft ? maxX - 1.5 : minX - 1.5;
      return `
        <g class="bolt-h">
          <line x1="${minX - 8}" y1="${by}" x2="${maxX + 8}" y2="${by}" stroke="#64748b" stroke-width="0.9" stroke-dasharray="3 2" />
          <rect x="${headX}" y="${by - 4}" width="4" height="8" rx="0.7" fill="#334155" stroke="#0f172a" stroke-width="0.7" />
          <rect x="${minX}" y="${by - 1.6}" width="${maxX - minX}" height="3.2" fill="#475569" stroke="#0f172a" stroke-width="0.6" />
          <rect x="${washX}" y="${by - 4.5}" width="1.8" height="9" fill="#64748b" />
          <rect x="${nutX}" y="${by - 3.8}" width="3.8" height="7.6" rx="0.5" fill="#334155" stroke="#0f172a" stroke-width="0.7" />
        </g>
      `;
    };

    const drawSide = (isLeft) => {
      const epSide = isLeft ? res.endplateRes.left : res.endplateRes.right;
      const dir = isLeft ? -1 : 1;
      const sideTag = isLeft ? "LH" : "RH";
      const align = isLeft ? "end" : "start";
      const epThickVis = epSide.thickness >= 4 ? 5.5 : 4.2;

      const co = isLeft ? coL : coR;
      const gBack = isLeft ? guideBackL : guideBackR;
      const angBack = isLeft ? angBackL : angBackR;
      const offVis = isLeft ? offVisL : offVisR;
      const epOuter = angBack + dir * offVis;
      const epInner = epOuter - dir * epThickVis;

      const isFolded = epSide.style === "folded";
      const isRev = epSide.isRevealSide;
      const hasU = !!epSide.uChannel;

      const wallOuterX = epOuter + dir * 32;
      const wallMidX = (co + wallOuterX) / 2;

      const wallSvg = isRev
        ? `
          <rect ${rectAttr(epOuter + dir * 5, epOuter + dir * 58, 42, 224)} fill="url(#wallHatch)" stroke="#64748b" stroke-width="1.2" />
          <text x="${epOuter + dir * 31}" y="60" text-anchor="middle" font-size="9.5" font-weight="700" fill="#475569">REVEAL</text>
          <text x="${epOuter + dir * 31}" y="72" text-anchor="middle" font-size="9" font-weight="600" fill="#64748b">WALL</text>
        `
        : `
          <rect ${rectAttr(co, wallOuterX, 42, wallFaceY)} fill="url(#wallHatch)" stroke="#64748b" stroke-width="1.2" />
          <text x="${wallMidX}" y="65" text-anchor="middle" font-size="9.5" font-weight="700" fill="#475569">STRUCTURAL WALL</text>
          <text x="${wallMidX}" y="78" text-anchor="middle" font-size="9" font-weight="600" fill="#475569">(FACE FIX)</text>
          <line x1="${co - dir * 6}" y1="${wallFaceY}" x2="${co - dir * 20}" y2="${wallFaceY}" stroke="#64748b" stroke-width="0.9" />
          <line x1="${co - dir * 6}" y1="${lathMidY}" x2="${co - dir * 20}" y2="${lathMidY}" stroke="#64748b" stroke-width="0.9" />
          <line x1="${co - dir * 14}" y1="${wallFaceY}" x2="${co - dir * 14}" y2="${lathMidY}" stroke="#0f172a" stroke-width="1" marker-start="url(#arrowU)" marker-end="url(#arrowD)" />
          <text x="${co - dir * 22}" y="${(wallFaceY + lathMidY) / 2 + 3.5}" text-anchor="${isLeft ? "start" : "end"}" font-size="9.5" font-weight="700" fill="#334155">38</text>
        `;

      const gWall = 2.8;
      const gNibIn = co + dir * 15;
      const gMouthTop = lathMidY - 12;
      const gMouthBot = lathMidY + 12;
      const brushSvg = isEvo75
        ? ""
        : `
          <rect ${rectAttr(gNibIn - dir * 4, gNibIn - dir * 22, guideTopY + 3, guideTopY + 11)} fill="#e2e8f0" stroke="#475569" stroke-width="0.9" />
          <rect ${rectAttr(gNibIn - dir * 6, gNibIn - dir * 20, guideTopY + 11, lathMidY - lathHalfH)} fill="#94a3b8" opacity="0.55" />
          <circle cx="${gNibIn - dir * 13}" cy="${guideTopY + 7}" r="1.8" fill="#334155" />

          <rect ${rectAttr(gNibIn - dir * 4, gNibIn - dir * 22, guideBotY - 11, guideBotY - 3)} fill="#e2e8f0" stroke="#475569" stroke-width="0.9" />
          <rect ${rectAttr(gNibIn - dir * 6, gNibIn - dir * 20, lathMidY + lathHalfH, guideBotY - 11)} fill="#94a3b8" opacity="0.55" />
          <circle cx="${gNibIn - dir * 13}" cy="${guideBotY - 7}" r="1.8" fill="#334155" />
        `;

      const guideSvg = `
        <path d="M ${co} ${gMouthTop}
                 L ${gNibIn} ${gMouthTop}
                 L ${gNibIn} ${guideTopY + gWall}
                 L ${gBack - dir * gWall} ${guideTopY + gWall}
                 L ${gBack - dir * gWall} ${guideBotY - gWall}
                 L ${gNibIn} ${guideBotY - gWall}
                 L ${gNibIn} ${gMouthBot}
                 L ${co} ${gMouthBot}
                 L ${co} ${gMouthBot + gWall}
                 L ${gNibIn - dir * gWall} ${gMouthBot + gWall}
                 L ${gNibIn - dir * gWall} ${guideBotY}
                 L ${gBack} ${guideBotY}
                 L ${gBack} ${guideTopY}
                 L ${gNibIn - dir * gWall} ${guideTopY}
                 L ${gNibIn - dir * gWall} ${gMouthTop - gWall}
                 L ${co} ${gMouthTop - gWall} Z"
              fill="#cbd5e1" stroke="#0f172a" stroke-width="1.2" />
        ${brushSvg}
        <text x="${(co + gBack) / 2}" y="${guideBotY + 14}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#334155">${guideWidthMm}mm ${res.isEvo75Wind ? "Wind Guide" : "Guide"} (${escapeHtml(guideCode)})</text>
      `;

      const leg50Vis = isFolded && !isRev ? Math.min(34, offVis - epThickVis - 3) : 34;
      const angle1Path = `
        M ${gBack} ${wallFaceY}
        L ${gBack} ${guideBotY}
        L ${angBack} ${guideBotY}
        L ${angBack} ${wallFaceY + angThick}
        L ${angBack + dir * leg50Vis} ${wallFaceY + angThick}
        L ${angBack + dir * leg50Vis} ${wallFaceY}
        Z
      `;
      const angle1Svg = `
        <path d="${angle1Path}" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.25" />
        ${drawHorizBolt(gBack - dir * 2.5, angBack, guideTopY + 11, isLeft)}
        ${drawHorizBolt(gBack - dir * 2.5, angBack, guideBotY - 11, isLeft)}
      `;

      let bracketSvg = "";
      let configTitle = "";
      let calloutLines = [];

      if (isRev) {
        const revLegH = 34;
        const revAnglePath = `
          M ${epInner} ${wallFaceY - 6}
          L ${epInner} ${wallFaceY + 42}
          L ${epInner - dir * 5} ${wallFaceY + 42}
          L ${epInner - dir * 5} ${wallFaceY}
          L ${epInner - dir * revLegH} ${wallFaceY}
          L ${epInner - dir * revLegH} ${wallFaceY - 6}
          Z
        `;
        const boltX = (angBack + dir * leg50Vis + epInner - dir * revLegH) / 2;
        configTitle = `${sideTag}: Reveal — ${epSide.offsetMm}mm (Flat EP + 2 Angles)`;
        calloutLines = [
          { y: 175, label: `Flat Endplate ${epSide.thickness}mm (${epSide.code})`, color: "#0f172a", targetX: epOuter },
          { y: 194, label: `50×50×5 Reveal Angle (${(appData.extraPrices && appData.extraPrices.revealAngleCode) || "CS604S1"})`, color: "#1d4ed8", targetX: epInner - dir * 5 },
          { y: 213, label: "2 Angles bolted = U-Channel", color: "#1d4ed8", targetX: boltX }
        ];
        bracketSvg = `
          <path d="${revAnglePath}" fill="#dbeafe" stroke="#1d4ed8" stroke-width="1.3" />
          <rect ${rectAttr(epOuter, epInner, wallFaceY - 6, epBotY)} fill="#e2e8f0" stroke="#0f172a" stroke-width="1.35" />
          ${drawVertBolt(boltX, wallFaceY - 6, wallFaceY + 6)}
          ${drawHorizBolt(epOuter, epInner - dir * 5, wallFaceY + 24, isLeft)}
        `;
      } else if (isFolded) {
        const foldFlangeLen = Math.min(30, offVis - 4);
        const foldedPath = `
          M ${epOuter} ${wallFaceY + angThick}
          L ${epOuter} ${epBotY}
          L ${epInner} ${epBotY}
          L ${epInner} ${wallFaceY + angThick + 5}
          L ${epInner - dir * foldFlangeLen} ${wallFaceY + angThick + 5}
          L ${epInner - dir * foldFlangeLen} ${wallFaceY + angThick}
          Z
        `;
        const boltX = epInner - dir * Math.round(foldFlangeLen * 0.55);
        configTitle = `${sideTag}: Face Fix — ${epSide.offsetMm}mm (Folded EP)`;
        calloutLines = [
          { y: 180, label: `Folded Endplate (${epSide.code})`, color: "#0f172a", targetX: epOuter },
          { y: 199, label: `90° Fold bolted to 75×50×${angleThickMm} Angle`, color: "#0369a1", targetX: boltX }
        ];
        bracketSvg = `
          <path d="${foldedPath}" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.35" />
          ${drawVertBolt(boltX, wallFaceY, wallFaceY + angThick + 5)}
          <line x1="${epOuter + dir * 6}" y1="${wallFaceY + 40}" x2="${epInner - dir * 6}" y2="${wallFaceY + 40}" stroke="#64748b" stroke-width="0.9" stroke-dasharray="3 2" />
          <line x1="${epOuter + dir * 6}" y1="${epBotY - 36}" x2="${epInner - dir * 6}" y2="${epBotY - 36}" stroke="#64748b" stroke-width="0.9" stroke-dasharray="3 2" />
        `;
      } else {
        const uThick = 4;
        const uLegDepth = 40;
        const uPath = `
          M ${epInner} ${wallFaceY + angThick}
          L ${angBack} ${wallFaceY + angThick}
          L ${angBack} ${wallFaceY + angThick + uLegDepth}
          L ${angBack + dir * uThick} ${wallFaceY + angThick + uLegDepth}
          L ${angBack + dir * uThick} ${wallFaceY + angThick + uThick}
          L ${epInner - dir * uThick} ${wallFaceY + angThick + uThick}
          L ${epInner - dir * uThick} ${wallFaceY + angThick + uLegDepth}
          L ${epInner} ${wallFaceY + angThick + uLegDepth}
          Z
        `;
        const boltX = (epInner + angBack) / 2;
        const uCode = epSide.uChannel ? epSide.uChannel.code : "U-Ch";
        configTitle = `${sideTag}: Face Fix — ${epSide.offsetMm}mm (60 + ${epSide.thickness}mm Flat EP)`;
        calloutLines = [
          { y: 175, label: `Flat Endplate ${epSide.thickness}mm (${epSide.code})`, color: "#0f172a", targetX: epOuter },
          { y: 194, label: `60×${epSize - 10}×48 U-Channel (${uCode})`, color: "#b45309", targetX: epInner - dir * uThick },
          { y: 213, label: `75×50×${angleThickMm} Angle (${angleCode})`, color: "#334155", targetX: angBack }
        ];
        bracketSvg = `
          ${hasU ? `<path d="${uPath}" fill="#fef3c7" stroke="#b45309" stroke-width="1.3" />` : ""}
          <rect ${rectAttr(epOuter, epInner, wallFaceY, epBotY)} fill="#e2e8f0" stroke="#0f172a" stroke-width="1.35" />
          ${drawVertBolt(boltX, wallFaceY, wallFaceY + angThick + uThick)}
          ${drawHorizBolt(epOuter, epInner - dir * uThick, wallFaceY + 28, isLeft)}
        `;
      }

      const badgeX = isLeft ? epOuter + 10 : epOuter - 10;
      const calloutTextX = epOuter + dir * 18;
      const calloutsSvg = calloutLines.map(c => `
        <line x1="${calloutTextX - dir * 4}" y1="${c.y - 3}" x2="${c.targetX}" y2="${c.y - 3}" stroke="${c.color}" stroke-width="0.75" stroke-dasharray="2 2" opacity="0.7" />
        <text x="${calloutTextX}" y="${c.y}" text-anchor="${align}" font-size="10" font-weight="600" fill="${c.color}">${escapeHtml(c.label)}</text>
      `).join("");

      return `
        <g>
          <text x="${badgeX}" y="24" text-anchor="${isLeft ? "start" : "end"}" font-size="11.5" font-weight="700" fill="#0f172a">${escapeHtml(configTitle)}</text>
          ${wallSvg}
          ${guideSvg}
          ${angle1Svg}
          ${bracketSvg}
          ${calloutsSvg}
        </g>
      `;
    };

    const dimLine = (x1, x2, y, label, sub, strokeCol = "#0f172a", labelCol = "#1d4ed8", mL = "arrowL", mR = "arrowR") => `
      <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${strokeCol}" stroke-width="1.25" marker-start="url(#${mL})" marker-end="url(#${mR})" />
      <rect x="${(x1 + x2) / 2 - 125}" y="${y - 16}" width="250" height="15" fill="#ffffff" />
      <text x="${(x1 + x2) / 2}" y="${y - 4}" text-anchor="middle" font-family="sans-serif" font-size="12.5" font-weight="700" fill="${strokeCol}">
        ${label}: <tspan fill="${labelCol}">${sub}</tspan>
      </text>
    `;

    return `
      <svg id="planViewSvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1040 545" width="100%" style="max-width:1040px;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;">
        <defs>
          <pattern id="wallHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="#e2e8f0" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="#cbd5e1" stroke-width="2" />
          </pattern>
          <marker id="arrowR" markerWidth="9" markerHeight="6.5" refX="8.5" refY="3.25" orient="auto">
            <polygon points="0 0, 9 3.25, 0 6.5" fill="#0f172a" />
          </marker>
          <marker id="arrowL" markerWidth="9" markerHeight="6.5" refX="0.5" refY="3.25" orient="auto">
            <polygon points="9 0, 0 3.25, 9 6.5" fill="#0f172a" />
          </marker>
          <marker id="arrowRRed" markerWidth="9" markerHeight="6.5" refX="8.5" refY="3.25" orient="auto">
            <polygon points="0 0, 9 3.25, 0 6.5" fill="#dc2626" />
          </marker>
          <marker id="arrowLRed" markerWidth="9" markerHeight="6.5" refX="0.5" refY="3.25" orient="auto">
            <polygon points="9 0, 0 3.25, 9 6.5" fill="#dc2626" />
          </marker>
          <marker id="arrowU" markerWidth="6.5" markerHeight="9" refX="3.25" refY="0.5" orient="auto">
            <polygon points="0 9, 3.25 0, 6.5 9" fill="#0f172a" />
          </marker>
          <marker id="arrowD" markerWidth="6.5" markerHeight="9" refX="3.25" refY="8.5" orient="auto">
            <polygon points="0 0, 6.5 0, 3.25 9" fill="#0f172a" />
          </marker>
        </defs>

        <line x1="20" y1="${wallFaceY}" x2="${epOuterL - 6}" y2="${wallFaceY}" stroke="#64748b" stroke-width="0.9" stroke-dasharray="3 2" />
        <line x1="20" y1="${epBotY}" x2="${epOuterL - 4}" y2="${epBotY}" stroke="#64748b" stroke-width="0.9" stroke-dasharray="3 2" />
        <line x1="34" y1="${wallFaceY}" x2="34" y2="${epBotY}" stroke="#0f172a" stroke-width="1.25" marker-start="url(#arrowU)" marker-end="url(#arrowD)" />
        <text x="23" y="${(wallFaceY + epBotY) / 2}" text-anchor="middle" transform="rotate(-90 23 ${(wallFaceY + epBotY) / 2})" font-family="sans-serif" font-size="12.5" font-weight="700" fill="#0f172a">
          End plate: <tspan fill="#1d4ed8">${epSize} mm</tspan>
        </text>

        <rect x="${lathL}" y="${lathMidY - lathHalfH}" width="${lathR - lathL}" height="${lathHalfH * 2}" fill="#f1f5f9" stroke="#0f172a" stroke-width="1.35" />
        <line x1="${lathL}" y1="${lathMidY}" x2="${lathR}" y2="${lathMidY}" stroke="#94a3b8" stroke-width="0.8" stroke-dasharray="6 3" />
        <text x="${cx}" y="82" text-anchor="middle" font-size="10" font-weight="600" fill="#475569">${slatPitchMm}mm ${isEvo75 ? "Galv Solid" : "Insulated"} Curtain Lath (${res.slatQty} slats)</text>
        <text x="${cx}" y="94" text-anchor="middle" font-size="9.5" fill="#64748b">${overhangSideMm}mm guide penetration each side</text>
        <line x1="${cx}" y1="98" x2="${cx}" y2="${lathMidY - lathHalfH}" stroke="#94a3b8" stroke-width="0.8" stroke-dasharray="2 2" />

        ${drawSide(true)}
        ${drawSide(false)}

        <rect x="${barrelL}" y="${barrelTopY}" width="${barrelR - barrelL}" height="${barrelBotY - barrelTopY}" fill="rgba(254, 226, 226, 0.25)" stroke="#dc2626" stroke-width="1.8" />
        <line x1="${barrelL}" y1="207" x2="${barrelR}" y2="207" stroke="#dc2626" stroke-width="0.8" stroke-dasharray="6 3" opacity="0.6" />
        <text x="${cx}" y="204" text-anchor="middle" font-size="10.5" font-weight="700" fill="#b91c1c">
          Axle Barrel: ${escapeHtml(res.axleSize)} (${escapeHtml(res.axleObj ? res.axleObj.code : "-")})
        </text>
        <text x="${cx}" y="217" text-anchor="middle" font-size="9.5" font-weight="600" fill="#dc2626">
          Cut Length: ${axleLenStr} mm
        </text>
        <text x="${barrelL + 4}" y="187" text-anchor="start" font-size="9" font-weight="600" fill="#b91c1c">Motor (-${res.motorCutbackMm}mm from inside EP)</text>
        <text x="${barrelR - 4}" y="187" text-anchor="end" font-size="9" font-weight="600" fill="#b91c1c">Safety Brake (-${res.sbCutbackMm}mm from inside EP)</text>

        <line x1="${coL}" y1="${guideBotY + 18}" x2="${coL}" y2="286" stroke="#64748b" stroke-width="0.9" />
        <line x1="${coR}" y1="${guideBotY + 18}" x2="${coR}" y2="286" stroke="#64748b" stroke-width="0.9" />

        <line x1="${lathL}" y1="${lathMidY + lathHalfH + 4}" x2="${lathL}" y2="328" stroke="#64748b" stroke-width="0.9" />
        <line x1="${lathR}" y1="${lathMidY + lathHalfH + 4}" x2="${lathR}" y2="328" stroke="#64748b" stroke-width="0.9" />

        <line x1="${guideBackL}" y1="${guideBotY + 18}" x2="${guideBackL}" y2="370" stroke="#64748b" stroke-width="0.9" />
        <line x1="${guideBackR}" y1="${guideBotY + 18}" x2="${guideBackR}" y2="370" stroke="#64748b" stroke-width="0.9" />

        <line x1="${angBackL}" y1="${guideBotY + 18}" x2="${angBackL}" y2="412" stroke="#64748b" stroke-width="0.9" />
        <line x1="${angBackR}" y1="${guideBotY + 18}" x2="${angBackR}" y2="412" stroke="#64748b" stroke-width="0.9" />

        <line x1="${barrelL}" y1="${barrelBotY}" x2="${barrelL}" y2="454" stroke="#ef4444" stroke-width="0.9" stroke-dasharray="4 2" />
        <line x1="${barrelR}" y1="${barrelBotY}" x2="${barrelR}" y2="454" stroke="#ef4444" stroke-width="0.9" stroke-dasharray="4 2" />

        <line x1="${epOuterL}" y1="${epBotY + 5}" x2="${epOuterL}" y2="496" stroke="#64748b" stroke-width="0.9" />
        <line x1="${epOuterR}" y1="${epBotY + 5}" x2="${epOuterR}" y2="496" stroke="#64748b" stroke-width="0.9" />

        ${dimLine(coL, coR, 278, "C/O width", `${res.w} mm`)}
        ${dimLine(lathL, lathR, 320, "Cut lath length", `${res.curtainWidthMm} mm`)}
        ${dimLine(guideBackL, guideBackR, 362, "Back of guides", `${res.backOfGuidesMm} mm`)}
        ${dimLine(angBackL, angBackR, 404, "Back of angles", `${res.backOfAnglesMm} mm`)}
        ${dimLine(barrelL, barrelR, 446, "Axle barrel cut length", `${axleLenStr} mm`, "#dc2626", "#b91c1c", "arrowLRed", "arrowRRed")}
        ${dimLine(epOuterL, epOuterR, 488, "o/all endplates", `${res.overallEndplatesMm} mm`)}

        <g transform="translate(45, 518)" font-size="10" fill="#334155">
          <rect x="0" y="0" width="12" height="10" fill="url(#wallHatch)" stroke="#64748b" stroke-width="1" />
          <text x="17" y="9">Structural Wall</text>

          <rect x="110" y="0" width="12" height="10" fill="#cbd5e1" stroke="#0f172a" stroke-width="1" />
          <text x="127" y="9">Guide &amp; 75×50×${angleThickMm} Angle</text>

          <rect x="260" y="0" width="12" height="10" fill="#e2e8f0" stroke="#0f172a" stroke-width="1" />
          <text x="277" y="9">Endplate (Folded / Flat)</text>

          <rect x="415" y="0" width="12" height="10" fill="#fef3c7" stroke="#b45309" stroke-width="1" />
          <text x="432" y="9">60mm U-Channel (60mm + Plate)</text>

          <rect x="615" y="0" width="12" height="10" fill="#dbeafe" stroke="#1d4ed8" stroke-width="1" />
          <text x="632" y="9">50×50×5 Reveal Angle (CS604S1)</text>

          <rect x="820" y="0" width="12" height="10" fill="rgba(254, 226, 226, 0.4)" stroke="#dc2626" stroke-width="1.5" />
          <text x="837" y="9">Axle Barrel Cut</text>
        </g>
      </svg>
    `;
  };

  Evo.openPlanViewModal = function () {
    const selectedCell = Evo.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) return;
    const res = selectedCell.result;
    const isEvo75 = res.product === "evo75";
    const productLabel = res.productLabel || (isEvo75 ? "Evo 75" : "Evo 95");
    const axleLenLabel = Number.isInteger(res.axleLenMm) ? res.axleLenMm : res.axleLenMm.toFixed(1);
    const motorLabel = res.motorType === "somfy" ? "Somfy" : "NRG";
    Evo.state.activeModalType = "plan";

    document.getElementById("planModalTitle").textContent =
      `Plan View — ${productLabel} • Clear Opening ${res.w} mm × ${res.h} mm (${res.finish.toUpperCase()} • ${motorLabel})`;
    const noteEl = document.getElementById("planModalFooterNote");
    if (noteEl) {
      noteEl.innerHTML = `Plan view (looking down) &bull; ${escapeHtml(productLabel)} Guide, Angle, Endplate, Barrel Cut &amp; Reveal Fixing Assembly &bull; All dimensions in mm`;
    }
    document.getElementById("planModalBody").innerHTML = `
      <div class="plan-dims-strip">
        <div class="plan-dim-badge">C/O Width: <strong>${res.w} mm</strong></div>
        <div class="plan-dim-badge">Cut Lath Width: <strong>${res.curtainWidthMm} mm</strong></div>
        <div class="plan-dim-badge">Back of Guides: <strong>${res.backOfGuidesMm} mm</strong></div>
        <div class="plan-dim-badge">Back of Angles: <strong>${res.backOfAnglesMm} mm</strong></div>
        <div class="plan-dim-badge">Axle Barrel Cut: <strong style="color:#dc2626">${axleLenLabel} mm</strong></div>
        <div class="plan-dim-badge">O/All Endplates: <strong>${res.overallEndplatesMm} mm</strong></div>
        <div class="plan-dim-badge">End Plate: <strong>${res.endplateRes.size} mm</strong></div>
      </div>
      ${Evo.buildPlanViewSVG(res)}
    `;
    document.getElementById("planModal").classList.add("active");
  };

  Evo.buildSectionViewSVG = function (res) {
    const isEvo75 = res.product === "evo75";
    const productLabel = res.productLabel || (isEvo75 ? "Evo 75" : "Evo 95");
    const hangDownMm = res.hangDownMm !== undefined ? res.hangDownMm : (isEvo75 ? 50 : 100);
    const guideBellingMm = res.guideBellingMm !== undefined ? res.guideBellingMm : (isEvo75 ? 50 : 30);
    const slatPitchMm = res.slatPitchMm || (isEvo75 ? 75 : 95);

    const epSize = res.endplateRes.size;
    const epVis = Math.round(epSize * 0.36);
    const hangVis = Math.max(18, Math.round(hangDownMm * 0.36)); // 36px for 100mm, 18px for 50mm
    const openVis = 340;

    const yFloor = 580;
    const yOpenTop = yFloor - openVis;
    const yEpBot = yOpenTop - hangVis;
    const yEpTop = yEpBot - epVis;

    const xGuideL = 275;
    const guideVisW = isEvo75 ? 27 : 34; // 65mm vs 83mm guide
    const xGuideR = xGuideL + guideVisW;
    const guideMidX = Math.round((xGuideL + xGuideR) / 2);
    const xEpR = xGuideL + epVis;
    const cham = Math.round(epVis * 0.22);

    const coilCx = xGuideL + Math.round(epVis * 0.56);
    const coilCy = yEpTop + Math.round(epVis * 0.48);
    const axleR = Math.max(12, Math.round(epVis * 0.14));
    const coilR = Math.round(epVis * 0.34);

    const guideCutMm = (res.effectiveH || (res.h + hangDownMm)) + guideBellingMm;
    const finishLabel = res.finish.toUpperCase() + (res.powderCoated ? " / Powder Coated" : "");

    const vDim = (x, y1, y2, label) => {
      const mid = (y1 + y2) / 2;
      return `
        <line x1="${x}" y1="${y1}" x2="${x}" y2="${y2}" stroke="#0f172a" stroke-width="1.25" marker-start="url(#secArrowU)" marker-end="url(#secArrowD)" />
        <text x="${x - 8}" y="${mid}" text-anchor="middle" transform="rotate(-90 ${x - 8} ${mid})" font-family="sans-serif" font-size="13" font-weight="700" fill="#0f172a">${escapeHtml(label)}</text>
      `;
    };

    const bottomSectionSvg = isEvo75
      ? `
        <!-- Evo 75 T-Section Bottom Rail (CS301S0) -->
        <path d="M ${coilCx - coilR + 2} ${coilCy + 2} Q ${guideMidX} ${yEpBot - 14} ${guideMidX} ${yEpBot}"
              fill="none" stroke="#0f172a" stroke-width="3.2" />
        <rect x="${guideMidX - 3}" y="${yEpBot}" width="6" height="${Math.max(6, hangVis - 4)}" fill="#cbd5e1" stroke="#0f172a" stroke-width="1" />
        <rect x="${guideMidX - 7}" y="${yOpenTop - 4}" width="14" height="4" fill="#64748b" stroke="#0f172a" stroke-width="0.9" />
      `
      : `
        <!-- Evo 95 Curtain + Bottom Bar & Weather Seal -->
        <path d="M ${coilCx - coilR + 2} ${coilCy + 2} Q ${guideMidX} ${yEpBot - 14} ${guideMidX} ${yEpBot}"
              fill="none" stroke="#0f172a" stroke-width="3.5" />
        <rect x="${guideMidX - 4}" y="${yEpBot}" width="8" height="${hangVis - 6}" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.1" />
        <circle cx="${guideMidX}" cy="${yOpenTop - 3}" r="3.2" fill="#334155" stroke="#0f172a" stroke-width="0.9" />
      `;

    return `
      <svg id="sectionViewSvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 740 620" width="100%" style="max-width:740px;background:#ffffff;border:1px solid #e2e8f0;border-radius:6px;">
        <defs>
          <marker id="secArrowU" markerWidth="6.5" markerHeight="9" refX="3.25" refY="0.5" orient="auto">
            <polygon points="0 9, 3.25 0, 6.5 9" fill="#0f172a" />
          </marker>
          <marker id="secArrowD" markerWidth="6.5" markerHeight="9" refX="3.25" refY="8.5" orient="auto">
            <polygon points="0 0, 6.5 0, 3.25 9" fill="#0f172a" />
          </marker>
        </defs>

        <!-- Floor Line -->
        <line x1="170" y1="${yFloor}" x2="420" y2="${yFloor}" stroke="#0f172a" stroke-width="1.4" />

        <!-- Dimension Witness Lines (Left) -->
        <line x1="88" y1="${yEpTop}" x2="${xGuideL - 4}" y2="${yEpTop}" stroke="#64748b" stroke-width="0.9" />
        <line x1="88" y1="${yEpBot}" x2="${xGuideL - 4}" y2="${yEpBot}" stroke="#64748b" stroke-width="0.9" />
        <line x1="88" y1="${yOpenTop}" x2="${xGuideL - 4}" y2="${yOpenTop}" stroke="#64748b" stroke-width="0.9" />
        <line x1="88" y1="${yFloor}" x2="170" y2="${yFloor}" stroke="#64748b" stroke-width="0.9" />

        <!-- Vertical Dimension Chain (Endplate / Hang-Down / Clear Opening) -->
        ${vDim(106, yEpTop, yEpBot, `${epSize}`)}
        ${vDim(106, yEpBot, yOpenTop, `${hangDownMm}`)}
        ${vDim(106, yOpenTop, yFloor, `${res.h}`)}

        <!-- Vertical Guide Channel -->
        <rect x="${xGuideL}" y="${yEpBot}" width="${guideVisW}" height="${yFloor - yEpBot}" fill="#f8fafc" stroke="#0f172a" stroke-width="1.2" />
        <line x1="${xGuideL + 8}" y1="${yEpBot}" x2="${xGuideL + 8}" y2="${yFloor}" stroke="#475569" stroke-width="1" />
        <line x1="${xGuideR - 8}" y1="${yEpBot}" x2="${xGuideR - 8}" y2="${yFloor}" stroke="#475569" stroke-width="1" />
        <!-- Guide Belling Flare -->
        <path d="M ${xGuideL + 4} ${yEpBot} Q ${xGuideL - 3} ${yEpBot + 10} ${xGuideL} ${yEpBot + 18}" fill="none" stroke="#1d4ed8" stroke-width="1.4" />

        <!-- Dynamic Chamfered Endplate -->
        <polygon points="${xGuideL},${yEpTop} ${xEpR - cham},${yEpTop} ${xEpR},${yEpTop + cham} ${xEpR},${yEpBot - cham} ${xEpR - cham},${yEpBot} ${xGuideL},${yEpBot}"
                 fill="#f8fafc" stroke="#0f172a" stroke-width="1.35" />
        <line x1="${xGuideR}" y1="${yEpBot}" x2="${xEpR - cham}" y2="${yEpBot}" stroke="#ea580c" stroke-width="2.2" />
        <line x1="${xEpR - cham}" y1="${yEpBot}" x2="${xEpR}" y2="${yEpBot - cham}" stroke="#ea580c" stroke-width="2.2" />

        <!-- Axle Barrel & Coiled Curtain -->
        <circle cx="${coilCx}" cy="${coilCy}" r="${coilR}" fill="none" stroke="#334155" stroke-width="4" stroke-dasharray="12 4" />
        <circle cx="${coilCx}" cy="${coilCy}" r="${Math.max(axleR + 4, coilR - 8)}" fill="none" stroke="#475569" stroke-width="2.5" stroke-dasharray="9 3" />
        <circle cx="${coilCx}" cy="${coilCy}" r="${axleR}" fill="#e2e8f0" stroke="#0f172a" stroke-width="1.5" />
        <circle cx="${coilCx}" cy="${coilCy}" r="${Math.max(8, axleR - 4)}" fill="#ffffff" stroke="#64748b" stroke-width="1" />

        <!-- Curtain Dropping Into Hang-Down Zone + Bottom Bar / T-Section -->
        ${bottomSectionSvg}

        <!-- Right-hand Callout Annotations -->
        <g font-family="sans-serif" font-size="11.5" fill="#0f172a">
          <rect x="465" y="70" width="250" height="228" rx="8" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1" />
          <text x="482" y="96" font-size="13" font-weight="700" fill="#1d4ed8">${escapeHtml(productLabel)} Section Spec</text>
          <line x1="482" y1="104" x2="698" y2="104" stroke="#e2e8f0" stroke-width="1" />

          <text x="482" y="126" fill="#475569">Clear Opening (H):</text>
          <text x="698" y="126" text-anchor="end" font-family="monospace" font-weight="700">${res.h} mm</text>

          <text x="482" y="150" fill="#475569">Static Hang Down:</text>
          <text x="698" y="150" text-anchor="end" font-family="monospace" font-weight="700">${hangDownMm} mm</text>

          <text x="482" y="174" fill="#475569">Dynamic Endplate:</text>
          <text x="698" y="174" text-anchor="end" font-family="monospace" font-weight="700">${epSize} &times; ${epSize} mm</text>

          <text x="482" y="198" fill="#475569">Overall Height:</text>
          <text x="698" y="198" text-anchor="end" font-family="monospace" font-weight="700" fill="#065f46">${res.overallHeightMm} mm</text>

          <text x="482" y="222" fill="#475569">Guide Channel (+${guideBellingMm}mm):</text>
          <text x="698" y="222" text-anchor="end" font-family="monospace" font-weight="700" fill="#1d4ed8">${guideCutMm} mm</text>

          <text x="482" y="246" fill="#475569">Curtain (${slatPitchMm}mm Slats):</text>
          <text x="698" y="246" text-anchor="end" font-family="monospace" font-weight="700">${res.slatQty} slats</text>

          <text x="482" y="270" fill="#475569">Finish:</text>
          <text x="698" y="270" text-anchor="end" font-weight="600">${escapeHtml(finishLabel)}</text>
        </g>
      </svg>
    `;
  };

  Evo.openSectionViewModal = function () {
    const selectedCell = Evo.state.selectedCell;
    if (!selectedCell || !selectedCell.result || !selectedCell.result.valid) return;
    const res = selectedCell.result;
    const isEvo75 = res.product === "evo75";
    const productLabel = res.productLabel || (isEvo75 ? "Evo 75" : "Evo 95");
    const hangDownMm = res.hangDownMm !== undefined ? res.hangDownMm : (isEvo75 ? 50 : 100);
    const guideBellingMm = res.guideBellingMm !== undefined ? res.guideBellingMm : (isEvo75 ? 50 : 30);
    const motorLabel = res.motorType === "somfy" ? "Somfy" : "NRG";
    const guideCutMm = (res.effectiveH || (res.h + hangDownMm)) + guideBellingMm;
    Evo.state.activeModalType = "section";

    document.getElementById("planModalTitle").textContent =
      `Section View — ${productLabel} • Clear Opening ${res.w} mm × ${res.h} mm (${res.finish.toUpperCase()} • ${motorLabel})`;
    const noteEl = document.getElementById("planModalFooterNote");
    if (noteEl) {
      noteEl.innerHTML = `Section view (side profile) &bull; Clear Opening + ${hangDownMm}mm Static Hang Down + Dynamic Endplate &bull; All dimensions in mm`;
    }
    document.getElementById("planModalBody").innerHTML = `
      <div class="plan-dims-strip">
        <div class="plan-dim-badge">Clear Opening: <strong>${res.h} mm</strong></div>
        <div class="plan-dim-badge">Hang Down: <strong>${hangDownMm} mm</strong></div>
        <div class="plan-dim-badge">End Plate: <strong>${res.endplateRes.size} mm</strong></div>
        <div class="plan-dim-badge">Guide Cut (H+${hangDownMm}+${guideBellingMm}): <strong>${guideCutMm} mm</strong></div>
        <div class="plan-dim-badge">Overall Height: <strong>${res.overallHeightMm} mm</strong></div>
      </div>
      ${Evo.buildSectionViewSVG(res)}
    `;
    document.getElementById("planModal").classList.add("active");
  };
})(window);
