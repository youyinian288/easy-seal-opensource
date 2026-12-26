/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const { PDFDocument, degrees } = require("pdf-lib");
const { createCanvas } = require("canvas");
const pdfjs = require("pdfjs-dist/legacy/build/pdf.js");

require("tsx/cjs");

const ROOT = process.cwd();
const origResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) {
    const base = path.join(ROOT, "src", request.slice(2));
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }
  return origResolveFilename.call(this, request, parent, isMain, options);
};

const { exportPdfWithSeals, openPdfForEditing } = require("../src/lib/pdf.ts");
const { drawSeal, isRtlText, resolveSealForStamping } = require("../src/lib/seal.ts");
const { renderSealToSvg, sealToSvg } = require("../src/lib/seal-svg.ts");
const { computePngExportDimensions, injectPngDpi, readPngDpi } = require("../src/utils/png-dpi.ts");
const {
  dedupeSealName,
  parseSealsBackup,
  serializeSealsBackup,
} = require("../src/lib/seal-backup.ts");
const {
  addDays,
  formatAlphaSerial,
  formatSerialCode,
  incrementCodeString,
} = require("../src/utils/date.ts");
const {
  renumberBalloonPlacements,
  buildBalloonCharacteristicCsv,
} = require("../src/lib/pdf-signer-helpers.ts");
const {
  buildSealPack,
  parseSealPack,
  serializeSealPack,
} = require("../src/lib/seal-pack.ts");

async function renderPdfPage(bytes, pageNumber = 1, intent = "display") {
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(bytes) });
  try {
    const doc = await loadingTask.promise;
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const canvas = createCanvas(viewport.width, viewport.height);
    const ctx = canvas.getContext("2d");
    await page.render({ canvasContext: ctx, viewport, intent }).promise;
    return ctx;
  } finally {
    await loadingTask.destroy();
  }
}

async function extractPageText(bytes, pageNumber = 1) {
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(bytes) });
  try {
    const doc = await loadingTask.promise;
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    return content.items.map((item) => item.str).join("");
  } finally {
    await loadingTask.destroy();
  }
}

function pixel(ctx, x, y) {
  return Array.from(ctx.getImageData(x, y, 1, 1).data);
}

async function main() {
  // 1. Vector-Safe Flatten across all 4 rotations + CropBox + print intent
  const stampCanvas = createCanvas(16, 16);
  const sctx = stampCanvas.getContext("2d");
  sctx.fillStyle = "red";
  sctx.fillRect(0, 0, 16, 16);
  const stampUrl = stampCanvas.toDataURL("image/png");
  const placement = {
    id: "flat-1",
    sealId: 1,
    pageIndex: 0,
    position: { x: 40, y: 50 },
    size: { width: 60, height: 40 },
    rotation: 0,
    opacity: 1,
  };

  for (const rotation of [0, 90, 180, 270]) {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.setCropBox(20, 30, 320, 220);
    page.setRotation(degrees(rotation));
    const source = new Blob([await doc.save()]);

    const editable = await exportPdfWithSeals(source, [placement], new Map([[1, stampUrl]]), {
      flatten: false,
    });
    const flattened = await exportPdfWithSeals(source, [placement], new Map([[1, stampUrl]]), {
      flatten: true,
    });

    assert.deepEqual(pixel(await renderPdfPage(flattened, 1, "display"), 70, 70), [255, 0, 0, 255], `flatten display rot ${rotation}`);
    assert.deepEqual(pixel(await renderPdfPage(flattened, 1, "print"), 70, 70), [255, 0, 0, 255], `flatten print rot ${rotation}`);

    const loadedFlat = await PDFDocument.load(flattened);
    assert.equal(loadedFlat.getPage(0).node.Annots()?.size() ?? 0, 0, `flatten has no annotations rot ${rotation}`);
    assert.deepEqual((await openPdfForEditing(new Blob([flattened]))).placements, [], "flattened stamp cannot be extracted as editable");
    assert.ok(flattened.byteLength < editable.byteLength, "flattened PDF avoids raw PNG duplicate metadata");
  }
  console.log("Flattened PDF export (0/90/180/270 + print + zero annotations) passed");

  // 2. Bates sequential numbering
  const batesDoc = await PDFDocument.create();
  batesDoc.addPage([400, 500]);
  batesDoc.addPage([400, 500]);
  const batesOut = await exportPdfWithSeals(
    new Blob([await batesDoc.save()]),
    [],
    new Map(),
    {
      flatten: true,
      bates: {
        enabled: true,
        prefix: "EXH-",
        startNumber: 7,
        digits: 4,
        position: "bottomRight",
      },
    },
  );
  assert.ok((await extractPageText(batesOut, 1)).includes("EXH-0007"), "page 1 has EXH-0007");
  assert.ok((await extractPageText(batesOut, 2)).includes("EXH-0008"), "page 2 has EXH-0008");
  const prevDocument = globalThis.document;
  let prefixed;
  try {
    globalThis.document = { createElement: () => createCanvas(1, 1) };
    prefixed = await exportPdfWithSeals(new Blob([await batesDoc.save()]), [], new Map(), {
      bates: { enabled: true, prefix: "合同-", startNumber: 0, digits: 4 },
    });
  } finally {
    globalThis.document = prevDocument;
  }
  assert.ok((await extractPageText(prefixed, 1)).includes("0000"));
  assert.ok((await extractPageText(prefixed, 2)).includes("0001"));
  const numbered = await PDFDocument.load(prefixed);
  assert.ok(numbered.getPage(0).node.Resources().lookup(require("pdf-lib").PDFName.of("XObject")).keys().length > 0);
  console.log("Bates sequential numbering passed");

  // 3. PNG pHYs DPI metadata injection
  const rawPng = new Uint8Array(stampCanvas.toBuffer("image/png"));
  const png300 = injectPngDpi(rawPng, 300);
  assert.equal(readPngDpi(png300), 300);
  const png600 = injectPngDpi(png300, 600);
  assert.equal(readPngDpi(png600), 600);
  const png1200 = injectPngDpi(png600, 1200);
  assert.equal(readPngDpi(png1200), 1200);
  assert.deepEqual(
    computePngExportDimensions({ width: 400, height: 400, physicalWidthMm: 42, physicalHeightMm: 42, exportDpi: 300 }),
    { pixelWidth: 496, pixelHeight: 496, effectiveDpi: 300 },
  );
  assert.deepEqual(
    computePngExportDimensions({ width: 400, height: 400, physicalWidthMm: 10.5, physicalHeightMm: 10.5, exportDpi: 300 }),
    { pixelWidth: 124, pixelHeight: 124, effectiveDpi: 300 },
  );
  assert.deepEqual(
    computePngExportDimensions({ width: 400, height: 400, physicalWidthMm: 10.5, physicalHeightMm: 10.5, exportDpi: 600 }),
    { pixelWidth: 248, pixelHeight: 248, effectiveDpi: 600 },
  );
  assert.deepEqual(
    computePngExportDimensions({ width: 400, height: 200, physicalWidthMm: 40, physicalHeightMm: 20, exportDpi: 300 }),
    { pixelWidth: 472, pixelHeight: 236, effectiveDpi: 300 },
  );
  const capped = computePngExportDimensions({ width: 400, height: 400, physicalWidthMm: 200, physicalHeightMm: 200, exportDpi: 1200 });
  assert.equal(capped.pixelWidth, 3600);
  assert.equal(capped.pixelHeight, 3600);
  assert.equal(capped.effectiveDpi, 457);
  console.log("PNG pHYs DPI metadata (300/600/1200) & physical mm export sizing passed");

  // 4. SVG physical mm dimensions + mirror engraving mode
  const sampleSeal = {
    id: 1,
    name: "Test Seal",
    type: "circle",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    config: {
      width: 300,
      height: 300,
      physicalWidthMm: 42,
      physicalHeightMm: 42,
      color: "#d9333f",
      borderColor: "#d9333f",
      borderWidth: 8,
      mainText: "测试印章",
      mainTextConfig: { fontFamily: "SimSun", fontSize: 28, offsetY: 0 },
      subText: "",
      subTextConfig: { fontFamily: "SimSun", fontSize: 20, offsetY: 0 },
      centerIcon: "star",
      centerIconSize: 60,
    },
  };
  assert.equal(sealToSvg, renderSealToSvg);
  const svgNormal = renderSealToSvg(sampleSeal);
  assert.ok(svgNormal.includes('width="42mm" height="42mm"'), "SVG emits 1:1 physical mm");
  const svgMirror = renderSealToSvg(sampleSeal, { mirror: true });
  assert.ok(svgMirror.includes('transform="translate(300,0) scale(-1,1)"'), "SVG mirror flip applied");
  console.log("SVG 1:1 physical mm & mirror engraving passed");

  // 5. Dynamic date resolution at stamp time (Reiwa + Western)
  const dateSeal = {
    ...sampleSeal,
    config: {
      ...sampleSeal.config,
      dateBand: true,
      autoTodayDate: true,
      dynamicDateFormat: "WAREKI_FULL",
      date: "令和1年5月1日",
    },
  };
  const resolvedJa = resolveSealForStamping(dateSeal, new Date(2026, 11, 14), "ja");
  assert.equal(resolvedJa.config.date, "令和8年12月14日");
  console.log("Dynamic stamp-time Reiwa date resolution passed");

  // 6. JSON backup serialize / parse / dedupe
  const backupJson = serializeSealsBackup([sampleSeal]);
  const parsed = parseSealsBackup(backupJson);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, "Test Seal");
  const existing = new Set(["Test Seal"]);
  assert.equal(dedupeSealName("Test Seal", existing), "Test Seal (2)");
  assert.equal(dedupeSealName("Test Seal", existing), "Test Seal (3)");
  assert.throws(() => parseSealsBackup("not-json"));
  console.log("JSON seal backup/restore & dedupe passed");

  // 7. RTL Arabic line & arc rendering
  assert.equal(isRtlText("شركة النور"), true);
  assert.equal(isRtlText("ACME CORP"), false);
  const drawn = [];
  const rtlCtx = {
    save() {}, restore() {}, beginPath() {}, arc() {}, stroke() {}, rotate() {},
    scale() {}, translate() {}, measureText(t) { return { width: t.length * 10 }; },
    fillText(t) { drawn.push(t); },
    direction: "ltr",
  };
  drawSeal(rtlCtx, {
    ...sampleSeal,
    config: {
      ...sampleSeal.config,
      centerIcon: "none",
      mainText: "شركة النور",
      mainTextConfig: { fontFamily: "Arial", fontSize: 24, layout: "upperArc", offsetY: 0 },
      subText: "معتمد",
      subTextConfig: { fontFamily: "Arial", fontSize: 20, layout: "line", offsetY: 0 },
    },
  });
  assert.ok(drawn.includes("معتمد"), "RTL line stays intact without char splitting");
  assert.ok(drawn.indexOf("النور") < drawn.indexOf("شركة"), "RTL arc words placed right-to-left intact");
  console.log("RTL Arabic line & arc rendering passed");

  // 8. Date +N days offset, {date+7} token, alpha serials & table radio/disclaimer rendering
  assert.equal(formatAlphaSerial(1), "A");
  assert.equal(formatAlphaSerial(26), "Z");
  assert.equal(formatAlphaSerial(27), "AA");
  assert.equal(formatSerialCode("EXH-", 28, 1, "alpha"), "EXH-AB");
  assert.equal(incrementCodeString("EXH-Z"), "EXH-AA");
  assert.equal(addDays(new Date(2026, 11, 14), 7).getDate(), 21);

  const qcSeal = {
    ...sampleSeal,
    type: "rectangle",
    config: {
      ...sampleSeal.config,
      width: 600,
      height: 360,
      dynamicDateFormat: "YYYY-MM-DD",
      autoUpdateDateOnStamp: true,
      tableRows: [
        { label: "STATUS", value: "UNCONTROLLED", options: ["CONTROLLED", "UNCONTROLLED", "OBSOLETE"] },
        { label: "OBSOLETE AFTER", value: "{date+7}" },
      ],
      disclaimerText: "Verify latest revision before production.",
    },
  };
  const resolvedQc = resolveSealForStamping(qcSeal, new Date(2026, 11, 14), "en", {
    tableLabelOverrides: { status: "CONTROLLED" },
  });
  assert.equal(resolvedQc.config.tableRows[0].value, "CONTROLLED");
  assert.equal(resolvedQc.config.tableRows[1].value, "2026-12-21");

  const tableCanvas = createCanvas(600, 360);
  const tctx = tableCanvas.getContext("2d");
  drawSeal(tctx, resolvedQc);
  console.log("Date +N offset, alpha serials, radio table & disclaimer rendering passed");

  // 9. AS9102 balloon auto-renumbering & CSV export
  const balloons = [
    { id: "b1", sealId: 0, pageIndex: 0, position: { x: 28.35, y: 56.7 }, size: { width: 24, height: 24 }, rotation: 0, opacity: 1, balloonNumber: 1, balloonColor: "#d9333f", balloonNote: "OD 12.5 +/- 0.05" },
    { id: "b3", sealId: 0, pageIndex: 1, position: { x: 85.04, y: 113.39 }, size: { width: 24, height: 24 }, rotation: 0, opacity: 1, balloonNumber: 3, balloonColor: "#d9333f", balloonNote: "Ra 1.6" },
  ];
  const { placements: renumbered, nextNumber } = renumberBalloonPlacements(balloons, (n) => `data:image/png;base64,b${n}`);
  assert.equal(nextNumber, 3);
  assert.equal(renumbered[0].balloonNumber, 1);
  assert.equal(renumbered[1].balloonNumber, 2);
  assert.equal(renumbered[1].imageUrl, "data:image/png;base64,b2");
  const balloonCsv = buildBalloonCharacteristicCsv(renumbered, "part-A.pdf");
  assert.ok(balloonCsv.includes("Balloon #,Document,Page,X (mm),Y (mm),Note / Requirement"));
  assert.ok(balloonCsv.includes("2,part-A.pdf,2,30.0,40.0,Ra 1.6"));
  console.log("AS9102 balloon renumbering & CSV export passed");

  // 10. Team .easyseal pack round-trip with batchWorkflows
  const pack = buildSealPack([sampleSeal], {
    packName: "AEC Team",
    batchWorkflows: [
      {
        id: "wf-1",
        name: "Submittals",
        pageMode: "first",
        positionPreset: "bottomRight",
        sizeMode: "percentWidth",
        sealWidth: 120,
        sealWidthPercent: 22,
        margin: 36,
        opacity: 1,
        flatten: true,
        renamePattern: "{status}_{filename}",
        batesEnabled: true,
        batesPrefix: "SUB-",
        batesDigits: 4,
        batesPosition: "bottomRight",
        includeAuditCsv: true,
      },
    ],
  });
  const parsedPack = parseSealPack(serializeSealPack(pack));
  assert.equal(parsedPack.seals.length, 1);
  assert.equal(parsedPack.batchWorkflows.length, 1);
  assert.equal(parsedPack.batchWorkflows[0].name, "Submittals");
  assert.equal(parsedPack.batchWorkflows[0].sizeMode, "percentWidth");
  console.log("Team pack round-trip with batchWorkflows passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
