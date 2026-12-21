(function (global) {
  "use strict";

  const Evo = global.EvoBOM;
  const norm = Evo.norm;
  const fmtGBP = Evo.fmtGBP;
  const escapeHtml = Evo.escapeHtml;

  const GH_SETTINGS_KEY = "evo_bom_gh_push_v1";

  const imgState = {
    imageMap: {},          // { "CS950S1": "images/parts/cs950s1.webp" }
    pendingBlobs: {},      // { "images/parts/cs950s1.webp": { blob, dataUrl, uint8, filename, sizeBytes } }
    selectedCode: "",      // Strictly ONE stock code selected at a time
    searchText: "",
    filterMode: "bom",     // "bom" | "all" | "missing" | "linked"
    staged: null,          // { blob, dataUrl, uint8, filename, width, height, sizeBytes }
    mapDirty: false,
    modalCode: ""
  };

  Evo.partImagesState = imgState;

  // =========================================================================
  // LOOKUP HELPERS
  // =========================================================================
  Evo.hasPartImage = function (code) {
    const key = String(code || "").trim().toUpperCase();
    return !!(key && imgState.imageMap[key]);
  };

  Evo.getPartImageSrc = function (code) {
    const key = String(code || "").trim().toUpperCase();
    if (!key) return "";
    const path = imgState.imageMap[key];
    if (!path) return "";
    if (imgState.pendingBlobs[path] && imgState.pendingBlobs[path].dataUrl) {
      return imgState.pendingBlobs[path].dataUrl;
    }
    return path;
  };

  Evo.loadPartImagesMap = async function () {
    try {
      const resp = await fetch("data/part-images.json", { cache: "no-store" });
      if (!resp.ok) return false;
      const json = await resp.json();
      if (json && typeof json === "object" && !Array.isArray(json)) {
        const cleaned = {};
        Object.keys(json).forEach(k => {
          const code = String(k || "").trim().toUpperCase();
          const path = String(json[k] || "").trim();
          if (code && path) cleaned[code] = path;
        });
        imgState.imageMap = cleaned;
        return true;
      }
    } catch (e) {
      // data/part-images.json not yet created in repo
    }
    return false;
  };

  function getAllSelectableParts() {
    const byCode = new Map();
    const appData = Evo.state.appData;

    const addBomPart = (codeRaw, desc, group, cost, unit) => {
      const code = String(codeRaw || "").trim().toUpperCase();
      if (!code || code === "-" || code === "---" || code === "N/A") return;
      if (!byCode.has(code)) {
        byCode.set(code, {
          code,
          desc: desc || "",
          group: group || "BOM",
          bomCost: cost,
          bomUnit: unit || "",
          isBom: true,
          inStock: null,
          stockType: "",
          costEach: null
        });
      }
    };

    // 1. Editable Components (Evo 95, Evo 75 22G/20G, Somfy, Ellard, WSE, Fixings)
    if (typeof Evo.getEditableComponentDescriptors === "function") {
      Evo.getEditableComponentDescriptors().forEach(c => {
        addBomPart(c.code, c.desc, "Component", c.get(), c.unit);
      });
    }

    // 2. Axles, Motors, Safety Brakes & Shafts, Endplates & U-Channels
    (appData.axles || []).forEach(a => addBomPart(a.code, a.desc, "Axle", a.barPrice, "£ / bar"));
    (appData.motors || []).forEach(m => addBomPart(m.code || m.name, m.name, "Motor", m.price, "£ each"));
    (appData.safetyBrakes || []).forEach(s => addBomPart(s.code, s.desc || s.name, "Safety Brake", s.price, "£ each"));
    if (appData.sbBaseShaft) {
      addBomPart(appData.sbBaseShaft.code, appData.sbBaseShaft.desc, "SB Shaft", appData.sbBaseShaft.price, "£ each");
    }
    (appData.sbShafts || []).forEach(sh => {
      const c = String(sh.code || sh.shaftToSuit || "").split("+")[0].trim();
      addBomPart(c, sh.desc, "SB Shaft", sh.price, "£ each");
    });

    ["folded", "flat", "uChannel"].forEach(cat => {
      const grp = (appData.endplatePrices && appData.endplatePrices[cat]) || {};
      Object.keys(grp).forEach(sz => {
        const ep = grp[sz];
        if (ep) addBomPart(ep.code, ep.desc, "Endplate / U-Ch", ep.price, "£ each");
      });
    });

    // 3. Hood Sheet Stock (if hood-engine.js exposes it)
    if (typeof Evo.getHoodSheetStock === "function") {
      Evo.getHoodSheetStock().forEach(s => addBomPart(s.code, s.desc, "Hood Sheet", s.cost, "£ / sheet"));
    }

    // 4. Full Warehouse Stock list
    (Evo.state.warehouseStockList || []).forEach(w => {
      const code = String(w.code || "").trim().toUpperCase();
      if (!code) return;
      const existing = byCode.get(code);
      if (existing) {
        existing.inStock = w.inStock;
        existing.stockType = w.stockType;
        existing.costEach = w.costEach;
        if (!existing.desc) existing.desc = w.desc;
      } else {
        byCode.set(code, {
          code,
          desc: w.desc || "",
          group: "Warehouse",
          isBom: false,
          inStock: w.inStock,
          stockType: w.stockType || "",
          costEach: w.costEach
        });
      }
    });

    const list = Array.from(byCode.values());
    list.sort((a, b) => {
      if (a.isBom !== b.isBom) return a.isBom ? -1 : 1;
      return a.code.localeCompare(b.code);
    });
    return list;
  }

  // =========================================================================
  // CLIENT-SIDE WEBP RESIZE / COMPRESSION
  // =========================================================================
  function sanitizeFilenameBase(name) {
    return String(name || "part")
      .toLowerCase()
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "part";
  }

  function filenameForCode(code) {
    return code ? `${sanitizeFilenameBase(code)}.webp` : "part-image.webp";
  }

  function compressImageToWebP(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.onload = ev => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid image file."));
        img.onload = () => {
          const maxDim = 1000;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            const scale = Math.min(maxDim / w, maxDim / h);
            w = Math.max(1, Math.round(w * scale));
            h = Math.max(1, Math.round(h * scale));
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, w, h);

          canvas.toBlob(async blob => {
            if (!blob) {
              reject(new Error("Failed to encode WebP image."));
              return;
            }
            const buf = await blob.arrayBuffer();
            const uint8 = new Uint8Array(buf);
            const dataUrl = canvas.toDataURL("image/webp", 0.85);

            resolve({
              blob,
              uint8,
              dataUrl,
              filename: filenameForCode(imgState.selectedCode),
              width: w,
              height: h,
              sizeBytes: uint8.length
            });
          }, "image/webp", 0.85);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // =========================================================================
  // PURE-JS UNCOMPRESSED ZIP BUILDER (ZERO DEPENDENCIES)
  // =========================================================================
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function buildZipBlob(files) {
    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    files.forEach(f => {
      const nameBytes = enc.encode(f.path);
      const dataBytes = f.bytes;
      const crc = crc32(dataBytes);

      const lh = new ArrayBuffer(30);
      const lv = new DataView(lh);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, dataBytes.length, true);
      lv.setUint32(22, dataBytes.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);

      localParts.push(new Uint8Array(lh), nameBytes, dataBytes);

      const ch = new ArrayBuffer(46);
      const cv = new DataView(ch);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, dataBytes.length, true);
      cv.setUint32(24, dataBytes.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);

      centralParts.push(new Uint8Array(ch), nameBytes);
      offset += 30 + nameBytes.length + dataBytes.length;
    });

    const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], { type: "application/zip" });
  }

  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function getSortedImageMapJson() {
    const sorted = {};
    Object.keys(imgState.imageMap).sort().forEach(k => {
      sorted[k] = imgState.imageMap[k];
    });
    return JSON.stringify(sorted, null, 2) + "\n";
  }

  // =========================================================================
  // OPTIONAL DIRECT GITHUB API PUSH
  // =========================================================================
  function loadGhSettings() {
    try {
      const raw = localStorage.getItem(GH_SETTINGS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return { owner: "rob-hyrons", repo: "EVO95-BOM", branch: "main", token: "" };
  }

  function saveGhSettings(cfg) {
    try {
      localStorage.setItem(GH_SETTINGS_KEY, JSON.stringify(cfg));
    } catch (e) {}
  }

  function uint8ToBase64(bytes) {
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  async function pushFileToGithub(cfg, repoPath, base64Content, commitMsg) {
    const apiBase = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${repoPath}`;
    const headers = {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json"
    };

    let sha = undefined;
    const getResp = await fetch(`${apiBase}?ref=${encodeURIComponent(cfg.branch)}`, { headers });
    if (getResp.ok) {
      const existing = await getResp.json();
      sha = existing.sha;
    }

    const body = {
      message: commitMsg,
      content: base64Content,
      branch: cfg.branch
    };
    if (sha) body.sha = sha;

    const putResp = await fetch(apiBase, {
      method: "PUT",
      headers,
      body: JSON.stringify(body)
    });
    if (!putResp.ok) {
      const errTxt = await putResp.text();
      throw new Error(`GitHub push failed for ${repoPath} (${putResp.status}): ${errTxt}`);
    }
  }

  // =========================================================================
  // PART IMAGE PREVIEW MODAL (CLICKING ANY STOCK CODE IN BOM OR LAYOUT)
  // =========================================================================
  Evo.openPartImageModal = function (rawCode) {
    const rawStr = String(rawCode || "").trim().toUpperCase();
    const code = rawStr.includes("+") ? rawStr.split("+")[0].trim() : rawStr;
    if (!code) return;
    imgState.modalCode = code;

    const allParts = getAllSelectableParts();
    const part = allParts.find(p => p.code === code) || { code, desc: "Part", group: "-" };
    const stockEntry = Evo.state.warehouseStockMap ? Evo.state.warehouseStockMap.get(code) : null;
    const imgSrc = Evo.getPartImageSrc(code);
    const repoPath = imgState.imageMap[code] || "";

    document.getElementById("partImageModalTitle").textContent = `Part Details — ${code}`;
    document.getElementById("partImageModalFooterNote").textContent = repoPath
      ? `Image file: ${repoPath}`
      : "No image assigned to this stock code yet";

    const previewHtml = imgSrc
      ? `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(code)}" class="part-preview-img" />`
      : `<div class="part-preview-empty">
           <div style="font-size:28px;margin-bottom:6px;">&#128247;</div>
           <strong>No image assigned to <code>${escapeHtml(code)}</code> yet.</strong>
           <div style="margin-top:4px;font-size:11.5px;">Click <em>Link / Change Image in Part Images</em> below to upload one.</div>
         </div>`;

    const bomCostText = part.bomCost !== undefined && part.bomCost !== null
      ? `${fmtGBP(part.bomCost, false)} (${part.bomUnit || ""})`
      : "-";

    const stockQtyText = stockEntry
      ? `${stockEntry.inStock} (${stockEntry.stockType || "EACH"} • Cost Each: ${fmtGBP(stockEntry.costEach, false)})`
      : "Import Warehouse_Stock.xlsx to see stock qty";

    document.getElementById("partImageModalBody").innerHTML = `
      <div class="part-preview-wrap">${previewHtml}</div>
      <div class="part-meta-grid">
        <div class="part-meta-box"><div class="k">Stock Code</div><div class="v"><code>${escapeHtml(code)}</code></div></div>
        <div class="part-meta-box"><div class="k">Category</div><div class="v">${escapeHtml(part.group || "-")}</div></div>
        <div class="part-meta-box" style="grid-column:1 / -1;"><div class="k">Description</div><div class="v">${escapeHtml((stockEntry && stockEntry.desc) || part.desc || "-")}</div></div>
        <div class="part-meta-box"><div class="k">BOM Unit Cost</div><div class="v">${escapeHtml(bomCostText)}</div></div>
        <div class="part-meta-box"><div class="k">Warehouse Stock</div><div class="v">${escapeHtml(stockQtyText)}</div></div>
      </div>
    `;

    document.getElementById("partImageModal").classList.add("active");
  };

  // =========================================================================
  // RENDER PART IMAGES MANAGER TAB (STRICT 1-TO-1 STOCK CODE -> IMAGE)
  // =========================================================================
  Evo.renderPartImagesManager = function () {
    const host = document.getElementById("imagesInspector");
    if (!host) return;

    const allParts = getAllSelectableParts();
    const q = norm(imgState.searchText);

    const filtered = allParts.filter(p => {
      if (imgState.filterMode === "bom" && !p.isBom) return false;
      if (imgState.filterMode === "missing" && imgState.imageMap[p.code]) return false;
      if (imgState.filterMode === "linked" && !imgState.imageMap[p.code]) return false;
      if (q) {
        return norm(p.code).includes(q) || norm(p.desc).includes(q);
      }
      return true;
    });

    const MAX_RENDER = 250;
    const shown = filtered.slice(0, MAX_RENDER);
    const linkedCount = Object.keys(imgState.imageMap).length;
    const pendingEntries = Object.entries(imgState.pendingBlobs);
    const selCode = imgState.selectedCode || "";
    const selPart = selCode ? allParts.find(p => p.code === selCode) : null;
    const selCurrentSrc = selCode ? Evo.getPartImageSrc(selCode) : "";
    const ghCfg = loadGhSettings();

    const filterBtn = (mode, label) =>
      `<button type="button" class="btn ${imgState.filterMode === mode ? "btn-active" : ""}" data-img-filter="${mode}">${label}</button>`;

    const listRowsHtml = shown.length
      ? shown.map(p => {
          const isSelected = selCode === p.code;
          const thumbSrc = Evo.getPartImageSrc(p.code);
          const thumbHtml = thumbSrc
            ? `<img src="${escapeHtml(thumbSrc)}" alt="" class="img-thumb-sm" />`
            : `<div class="img-thumb-placeholder">—</div>`;
          const metaPill = imgState.imageMap[p.code]
            ? `<span class="pill pill-w" title="${escapeHtml(imgState.imageMap[p.code])}">Has Image</span>`
            : `<span class="pill pill-f">${escapeHtml(p.group)}</span>`;
          return `
            <label class="img-stock-row ${isSelected ? "is-selected" : ""}">
              <input type="radio" name="partImgSel" class="img-code-radio" data-code="${escapeHtml(p.code)}" ${isSelected ? "checked" : ""} />
              ${thumbHtml}
              <code><strong>${escapeHtml(p.code)}</strong></code>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escapeHtml(p.desc)}">${escapeHtml(p.desc)}</span>
              ${metaPill}
            </label>
          `;
        }).join("")
      : `<div style="padding:18px;text-align:center;color:var(--text-muted);">No matching stock codes found.</div>`;

    const truncNote = filtered.length > MAX_RENDER
      ? `<div style="padding:6px 10px;background:#fffbeb;color:#92400e;font-size:11px;border-top:1px solid var(--border-light);">Showing first ${MAX_RENDER} of ${filtered.length} matching codes — type in the search box to narrow results.</div>`
      : "";

    const selectedSummaryHtml = selCode
      ? `<div style="margin-bottom:10px;padding:8px 10px;border-radius:6px;background:#eff6ff;border:1px solid #bfdbfe;display:flex;align-items:center;justify-content:space-between;gap:8px;">
           <div style="font-size:12px;">
             Selected: <code><strong>${escapeHtml(selCode)}</strong></code>
             ${selPart ? `<span style="color:var(--text-muted);"> &mdash; ${escapeHtml(selPart.desc)}</span>` : ""}
           </div>
           ${imgState.imageMap[selCode]
             ? `<button type="button" class="btn btn-danger" id="unlinkSelectedBtn" style="padding:3px 8px;">Remove Image</button>`
             : ""}
         </div>`
      : `<div style="margin-bottom:10px;padding:8px 10px;border-radius:6px;background:#fffbeb;border:1px solid #fde68a;font-size:11.5px;color:#92400e;">
           Click any stock code on the left first to assign its individual image.
         </div>`;

    const currentImgPreviewHtml = (!imgState.staged && selCurrentSrc)
      ? `<div class="img-staged-box">
           <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">Current Image for ${escapeHtml(selCode)}</div>
           <img src="${escapeHtml(selCurrentSrc)}" alt="${escapeHtml(selCode)}" class="img-staged-preview" />
           <div style="font-size:11px;color:var(--text-muted);">File: <code>${escapeHtml(imgState.imageMap[selCode])}</code></div>
         </div>`
      : "";

    const stagedHtml = imgState.staged
      ? `<div class="img-staged-box">
           <img src="${escapeHtml(imgState.staged.dataUrl)}" alt="Staged Preview" class="img-staged-preview" />
           <div style="font-size:11.5px;color:var(--text-muted);">
             Auto-compressed to WebP: <strong>${imgState.staged.width}&times;${imgState.staged.height} px</strong> &bull;
             <strong>${(imgState.staged.sizeBytes / 1024).toFixed(1)} KB</strong>
           </div>
           <div class="control-group">
             <label for="imgFilenameInput">Save as:</label>
             <input type="text" id="imgFilenameInput" value="${escapeHtml(filenameForCode(selCode))}" style="flex:1;font-family:var(--mono);" readonly />
           </div>
           <div style="display:flex;gap:8px;flex-wrap:wrap;">
             <button type="button" class="btn btn-primary" id="linkImageBtn" ${selCode ? "" : "disabled"}>
               &#128190; Save Image for ${escapeHtml(selCode || "...")}
             </button>
             <button type="button" class="btn" id="clearStagedBtn">Cancel</button>
           </div>
         </div>`
      : "";

    const pendingListHtml = pendingEntries.length
      ? pendingEntries.map(([path, info]) => `
          <div class="img-pending-item">
            <div>
              <code><strong>${escapeHtml(path)}</strong></code>
              <span style="color:var(--text-muted);font-size:11px;"> (${(info.sizeBytes / 1024).toFixed(1)} KB)</span>
            </div>
            <button type="button" class="btn" data-dl-single="${escapeHtml(path)}">&#8681; Download</button>
          </div>
        `).join("")
      : `<div style="font-size:11.5px;color:var(--text-muted);">No new image files staged yet.</div>`;

    host.innerHTML = `
      <div class="lookup-topbar">
        <div class="info">
          <strong>Individual Part Image Manager (1-to-1 per Stock Code)</strong>
          Click a single stock code on the left, drop its photo on the right, and click <strong>Save Image</strong>. Each stock code saves to its own <code>images/parts/&lt;code&gt;.webp</code> file with no cross-linking.
        </div>
        <div class="actions">
          <span class="pill pill-w" style="font-size:11.5px;padding:4px 9px;">${linkedCount} Stock Codes with Images</span>
          ${linkedCount ? `<button type="button" class="btn btn-danger" id="clearAllLinksBtn" title="Clear all current image links so you can start fresh">Clear All Links</button>` : ""}
          ${imgState.mapDirty ? `<span class="unsaved-pill visible">Pending export / push</span>` : ""}
        </div>
      </div>

      <div class="img-manager-grid">
        <div class="card">
          <h3>1. Select a Stock Code <span class="sub">${selCode ? `Selected: ${escapeHtml(selCode)}` : "None selected"} &bull; ${filtered.length} shown</span></h3>
          <div class="img-toolbar-row">
            <input type="text" id="imgSearchInput" class="img-search-in" placeholder="Search code or description (e.g. CS950S1, CS100S0, BX930S1)..." value="${escapeHtml(imgState.searchText)}" />
            ${selCode ? `<button type="button" class="btn" id="imgClearSelBtn">Deselect</button>` : ""}
          </div>
          <div class="img-filter-pills">
            ${filterBtn("bom", "BOM Parts")}
            ${filterBtn("all", `All Warehouse Stock (${(Evo.state.warehouseStockList || []).length})`)}
            ${filterBtn("missing", "Missing Image")}
            ${filterBtn("linked", "Has Image")}
          </div>
          <div class="img-stock-list" id="imgStockList">
            ${listRowsHtml}
            ${truncNote}
          </div>
        </div>

        <div class="card">
          <h3>2. Upload Photo for Selected Code <span class="sub">Auto-resized to WebP (&le;1000px)</span></h3>
          ${selectedSummaryHtml}
          <input type="file" id="partImgFileInput" accept="image/*" style="display:none" />
          <div class="img-dropzone" id="partImgDropzone">
            <div style="font-size:24px;margin-bottom:4px;">&#128247;</div>
            <strong>${selCode ? `Drop photo for ${escapeHtml(selCode)} here (or click to browse)` : "Select a stock code on the left, then drop photo here"}</strong>
            <div style="font-size:11px;color:var(--text-muted);margin-top:3px;">PNG, JPG, WebP supported &bull; Each code gets its own individual image</div>
          </div>

          ${stagedHtml}
          ${currentImgPreviewHtml}

          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-light);">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <strong>3. Export Files for GitHub / Cloudflare</strong>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-green" id="downloadImagePackZipBtn">&#8681; Download Image Pack (.zip)</button>
                <button type="button" class="btn" id="downloadPartJsonBtn">&#8681; part-images.json</button>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${pendingListHtml}
            </div>
          </div>

          <details class="gh-push-box">
            <summary>Optional: Push Directly to GitHub (Skip Manual Upload)</summary>
            <div style="font-size:11px;color:var(--text-muted);margin-top:5px;">
              Uses a GitHub Fine-Grained Personal Access Token (<code>Contents: Read &amp; Write</code>) saved only in your browser.
            </div>
            <div class="gh-grid">
              <div><label for="ghOwner">GitHub Owner</label><input type="text" id="ghOwner" value="${escapeHtml(ghCfg.owner)}" /></div>
              <div><label for="ghRepo">Repository</label><input type="text" id="ghRepo" value="${escapeHtml(ghCfg.repo)}" /></div>
              <div><label for="ghBranch">Branch</label><input type="text" id="ghBranch" value="${escapeHtml(ghCfg.branch)}" /></div>
              <div><label for="ghToken">Personal Access Token</label><input type="password" id="ghToken" value="${escapeHtml(ghCfg.token)}" placeholder="github_pat_..." /></div>
            </div>
            <div style="margin-top:9px;display:flex;align-items:center;gap:8px;">
              <button type="button" class="btn btn-primary" id="pushGithubBtn">&#9729; Commit &amp; Push to GitHub</button>
              <span id="ghPushStatus" style="font-size:11px;color:var(--text-muted);"></span>
            </div>
          </details>
        </div>
      </div>
    `;

    wirePartImagesEvents();
  };

  function refreshAllViewsAfterImageChange() {
    Evo.renderPartImagesManager();
    if (typeof Evo.refreshUiAfterImageChange === "function") {
      Evo.refreshUiAfterImageChange();
    }
  }

  function wirePartImagesEvents() {
    const host = document.getElementById("imagesInspector");
    if (!host) return;

    const searchIn = document.getElementById("imgSearchInput");
    if (searchIn) {
      searchIn.addEventListener("input", e => {
        const pos = e.target.selectionStart;
        imgState.searchText = e.target.value;
        Evo.renderPartImagesManager();
        const nextIn = document.getElementById("imgSearchInput");
        if (nextIn) {
          nextIn.focus();
          nextIn.setSelectionRange(pos, pos);
        }
      });
    }

    host.querySelectorAll("button[data-img-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        imgState.filterMode = btn.dataset.imgFilter;
        Evo.renderPartImagesManager();
      });
    });

    host.querySelectorAll("input.img-code-radio").forEach(radio => {
      radio.addEventListener("change", () => {
        imgState.selectedCode = radio.dataset.code;
        if (imgState.staged) {
          imgState.staged.filename = filenameForCode(imgState.selectedCode);
        }
        Evo.renderPartImagesManager();
      });
    });

    const clearSelBtn = document.getElementById("imgClearSelBtn");
    if (clearSelBtn) {
      clearSelBtn.addEventListener("click", () => {
        imgState.selectedCode = "";
        Evo.renderPartImagesManager();
      });
    }

    const unlinkBtn = document.getElementById("unlinkSelectedBtn");
    if (unlinkBtn) {
      unlinkBtn.addEventListener("click", () => {
        if (!imgState.selectedCode) return;
        const oldPath = imgState.imageMap[imgState.selectedCode];
        delete imgState.imageMap[imgState.selectedCode];
        if (oldPath && !Object.values(imgState.imageMap).includes(oldPath)) {
          delete imgState.pendingBlobs[oldPath];
        }
        imgState.mapDirty = true;
        refreshAllViewsAfterImageChange();
      });
    }

    const clearAllBtn = document.getElementById("clearAllLinksBtn");
    if (clearAllBtn) {
      clearAllBtn.addEventListener("click", () => {
        if (!confirm("Remove all image links in this session so you can assign fresh individual images?")) return;
        imgState.imageMap = {};
        imgState.pendingBlobs = {};
        imgState.staged = null;
        imgState.mapDirty = true;
        refreshAllViewsAfterImageChange();
      });
    }

    const fileInput = document.getElementById("partImgFileInput");
    const dropzone = document.getElementById("partImgDropzone");

    const handlePickedImage = async file => {
      if (!imgState.selectedCode) {
        alert("Please select a stock code on the left first.");
        return;
      }
      if (!file || !file.type.startsWith("image/")) {
        alert("Please drop or select a valid image file (PNG, JPG, WebP).");
        return;
      }
      try {
        imgState.staged = await compressImageToWebP(file);
        Evo.renderPartImagesManager();
      } catch (err) {
        alert(err.message);
      }
    };

    if (dropzone && fileInput) {
      dropzone.addEventListener("click", () => {
        if (!imgState.selectedCode) {
          alert("Please select a stock code on the left first.");
          return;
        }
        fileInput.click();
      });
      fileInput.addEventListener("change", e => {
        if (e.target.files && e.target.files[0]) handlePickedImage(e.target.files[0]);
        e.target.value = "";
      });
      dropzone.addEventListener("dragover", e => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.add("drag-over");
      });
      dropzone.addEventListener("dragleave", e => {
        e.stopPropagation();
        dropzone.classList.remove("drag-over");
      });
      dropzone.addEventListener("drop", e => {
        e.preventDefault();
        e.stopPropagation();
        dropzone.classList.remove("drag-over");
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          handlePickedImage(e.dataTransfer.files[0]);
        }
      });
    }

    const linkBtn = document.getElementById("linkImageBtn");
    if (linkBtn && imgState.staged) {
      linkBtn.addEventListener("click", () => {
        const code = imgState.selectedCode;
        if (!code) {
          alert("Select a stock code on the left first.");
          return;
        }
        const safeName = filenameForCode(code);
        const repoPath = `images/parts/${safeName}`;

        imgState.pendingBlobs[repoPath] = {
          blob: imgState.staged.blob,
          uint8: imgState.staged.uint8,
          dataUrl: imgState.staged.dataUrl,
          filename: safeName,
          sizeBytes: imgState.staged.sizeBytes
        };

        imgState.imageMap[code] = repoPath;
        imgState.mapDirty = true;
        imgState.staged = null;
        refreshAllViewsAfterImageChange();
      });
    }

    const clearStagedBtn = document.getElementById("clearStagedBtn");
    if (clearStagedBtn) {
      clearStagedBtn.addEventListener("click", () => {
        imgState.staged = null;
        Evo.renderPartImagesManager();
      });
    }

    const dlZipBtn = document.getElementById("downloadImagePackZipBtn");
    if (dlZipBtn) {
      dlZipBtn.addEventListener("click", () => {
        const enc = new TextEncoder();
        const files = [
          { path: "data/part-images.json", bytes: enc.encode(getSortedImageMapJson()) }
        ];
        Object.entries(imgState.pendingBlobs).forEach(([path, info]) => {
          files.push({ path, bytes: info.uint8 });
        });
        const zipBlob = buildZipBlob(files);
        downloadBlob("evo-part-images-pack.zip", zipBlob);
      });
    }

    const dlJsonBtn = document.getElementById("downloadPartJsonBtn");
    if (dlJsonBtn) {
      dlJsonBtn.addEventListener("click", () => {
        downloadBlob("part-images.json", new Blob([getSortedImageMapJson()], { type: "application/json" }));
      });
    }

    host.querySelectorAll("button[data-dl-single]").forEach(btn => {
      btn.addEventListener("click", () => {
        const p = btn.dataset.dlSingle;
        const info = imgState.pendingBlobs[p];
        if (info) downloadBlob(info.filename, info.blob);
      });
    });

    const pushBtn = document.getElementById("pushGithubBtn");
    if (pushBtn) {
      pushBtn.addEventListener("click", async () => {
        const cfg = {
          owner: document.getElementById("ghOwner").value.trim(),
          repo: document.getElementById("ghRepo").value.trim(),
          branch: document.getElementById("ghBranch").value.trim() || "main",
          token: document.getElementById("ghToken").value.trim()
        };
        if (!cfg.owner || !cfg.repo || !cfg.token) {
          alert("Please enter GitHub Owner, Repository, and a Personal Access Token.");
          return;
        }
        saveGhSettings(cfg);
        const statusEl = document.getElementById("ghPushStatus");
        pushBtn.disabled = true;

        try {
          const pending = Object.entries(imgState.pendingBlobs);
          for (let i = 0; i < pending.length; i++) {
            const [repoPath, info] = pending[i];
            if (statusEl) statusEl.textContent = `Uploading ${repoPath} (${i + 1}/${pending.length})...`;
            await pushFileToGithub(cfg, repoPath, uint8ToBase64(info.uint8), `Add part image ${info.filename}`);
          }
          if (statusEl) statusEl.textContent = "Updating data/part-images.json...";
          const jsonBytes = new TextEncoder().encode(getSortedImageMapJson());
          await pushFileToGithub(cfg, "data/part-images.json", uint8ToBase64(jsonBytes), "Update part-images.json");

          imgState.pendingBlobs = {};
          imgState.mapDirty = false;
          if (statusEl) statusEl.textContent = "Pushed! GitHub Pages will redeploy shortly.";
          Evo.renderPartImagesManager();
        } catch (err) {
          if (statusEl) statusEl.textContent = "Error: " + err.message;
          alert(err.message);
        } finally {
          pushBtn.disabled = false;
        }
      });
    }
  }

  // Wire up Part Image Preview Modal controls
  const partModal = document.getElementById("partImageModal");
  const closePartModal = () => {
    if (partModal) partModal.classList.remove("active");
    const body = document.getElementById("partImageModalBody");
    if (body) body.innerHTML = "";
  };
  const closePartBtn = document.getElementById("closePartImageModalBtn");
  if (closePartBtn) closePartBtn.addEventListener("click", closePartModal);
  if (partModal) {
    partModal.addEventListener("click", e => {
      if (e.target.id === "partImageModal") closePartModal();
    });
  }

  const assignBtn = document.getElementById("assignPartImageFromModalBtn");
  if (assignBtn) {
    assignBtn.addEventListener("click", () => {
      const code = imgState.modalCode;
      closePartModal();
      imgState.selectedCode = code || "";
      imgState.filterMode = "all";
      imgState.searchText = code || "";
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".view-panel").forEach(p => p.classList.remove("active"));
      const imgTabBtn = document.querySelector('.tab-btn[data-tab="imagesPanel"]');
      const imgPanel = document.getElementById("imagesPanel");
      if (imgTabBtn) imgTabBtn.classList.add("active");
      if (imgPanel) imgPanel.classList.add("active");
      Evo.renderPartImagesManager();
    });
  }
})(window);