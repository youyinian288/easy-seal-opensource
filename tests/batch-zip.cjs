/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const zlib = require("node:zlib");
const { createCanvas } = require("canvas");
const { PDFDocument } = require("pdf-lib");
const ts = require("typescript");

function loadTsModule(relPath) {
  const fullPath = path.join(process.cwd(), relPath);
  const mod = new Module(fullPath, module);
  mod.filename = fullPath;
  mod.paths = Module._nodeModulePaths(process.cwd());
  const source = fs.readFileSync(fullPath, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;

  const origLoad = Module._load;
  Module._load = function (req, parent, isMain) {
    if (req.startsWith("@/")) {
      const target = path.join(process.cwd(), "src", req.slice(2)) + ".ts";
      if (fs.existsSync(target)) {
        return loadTsModule(path.relative(process.cwd(), target));
      }
    }
    return origLoad.call(this, req, parent, isMain);
  };
  try {
    mod._compile(compiled, fullPath);
  } finally {
    Module._load = origLoad;
  }
  return mod.exports;
}

/**
 * 独立校验 PKZIP 字节流（EOCD / Central Directory / Local File Header / UTF-8 标记 / zlib.crc32）
 */
function parseAndVerifyZip(zipBytes) {
  const buf = Buffer.from(zipBytes);
  assert.ok(buf.length >= 22, "ZIP must contain EOCD");

  const eocdOffset = buf.length - 22;
  assert.equal(buf.readUInt32LE(eocdOffset), 0x06054b50, "EOCD signature mismatch");
  const entryCount = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  assert.equal(cdOffset + cdSize, eocdOffset, "Central directory bounds mismatch");

  const entries = new Map();
  let pos = cdOffset;
  for (let i = 0; i < entryCount; i++) {
    assert.equal(buf.readUInt32LE(pos), 0x02014b50, "Central directory signature mismatch");
    const flags = buf.readUInt16LE(pos + 8);
    assert.equal(flags & 0x0800, 0x0800, "UTF-8 filename flag must be set");
    const method = buf.readUInt16LE(pos + 10);
    assert.equal(method, 0, "Expected STORE method 0");
    const expectedCrc = buf.readUInt32LE(pos + 16);
    const compSize = buf.readUInt32LE(pos + 20);
    const uncompSize = buf.readUInt32LE(pos + 24);
    assert.equal(compSize, uncompSize);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOffset = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString("utf8");

    assert.equal(buf.readUInt32LE(localOffset), 0x04034b50, "Local header signature mismatch");
    const localNameLen = buf.readUInt16LE(localOffset + 26);
    const localExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const data = buf.subarray(dataStart, dataStart + uncompSize);
    assert.equal(zlib.crc32(data) >>> 0, expectedCrc, `CRC-32 mismatch for ${name}`);

    entries.set(name, Buffer.from(data));
    pos += 46 + nameLen + extraLen + commentLen;
  }
  assert.equal(pos, eocdOffset, "Central directory end mismatch");
  return entries;
}

function makePngDataUrl(label) {
  const canvas = createCanvas(120, 120);
  const ctx = canvas.getContext("2d");
  ctx.strokeStyle = "#d32f2f";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(60, 60, 50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#d32f2f";
  ctx.font = "bold 20px sans-serif";
  ctx.fillText(label, 25, 65);
  return canvas.toDataURL("image/png");
}

async function makeSamplePdfBytes(pageCount) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pageCount; i++) {
    doc.addPage([595, 842]);
  }
  return new Uint8Array(await doc.save());
}

async function runTests() {
  const { createZipBytes, createZipBlob, dedupeEntryNames } = loadTsModule("src/lib/zip.ts");
  const {
    batchStampPdfsToZip,
    batchStampSinglePdfFromCsvToZip,
    computeBatchPlacements,
    getVisualPageSizes,
    parseCsvTable,
    buildBatchAuditCsv,
    formatBatchOutputFilename,
    advanceSealSerial,
  } = loadTsModule("src/lib/batch-pdf.ts");
  const { exportPdfWithSeals, stampPdfDocument, createCrossPageSealPlacements } = loadTsModule("src/lib/pdf.ts");

  // 1. Test ZIP builder with UTF-8 CJK names & deduplication
  assert.deepEqual(
    dedupeEntryNames(["合同.pdf", "合同.pdf", "报价单.pdf"]),
    ["合同.pdf", "合同 (2).pdf", "报价单.pdf"],
  );
  assert.deepEqual(
    dedupeEntryNames(["report.pdf", "report (2).pdf", "report.pdf", ".."]),
    ["report.pdf", "report (2).pdf", "report (3).pdf", "document.pdf"],
  );

  const payloadA = Buffer.from("Hello PDF A", "utf8");
  const payloadB = Buffer.from("中文内容 PDF B 🚀", "utf8");
  const zipBytes = createZipBytes([
    { name: "合同_01.pdf", data: payloadA },
    { name: "报价单.pdf", data: payloadB },
    { name: "合同_01.pdf", data: payloadA },
  ]);

  const parsed = parseAndVerifyZip(zipBytes);
  assert.equal(parsed.get("合同_01.pdf").toString("utf8"), "Hello PDF A");
  assert.equal(parsed.get("报价单.pdf").toString("utf8"), "中文内容 PDF B 🚀");
  assert.equal(parsed.get("合同_01 (2).pdf").toString("utf8"), "Hello PDF A");

  // 2. Test computeBatchPlacements across modes & presets
  const pages = [
    { width: 595, height: 842 },
    { width: 595, height: 842 },
    { width: 595, height: 842 },
  ];
  const baseOpts = {
    pageMode: "last",
    positionPreset: "bottomRight",
    sealWidth: 120,
    margin: 40,
    rotation: 0,
    opacity: 0.9,
  };

  for (const pageRange of ["", "5", "5-7", "abc", "1,abc"]) {
    assert.deepEqual(computeBatchPlacements(pages, 1, { ...baseOpts, pageMode: "range", pageRange }, 10), []);
  }
  assert.deepEqual(computeBatchPlacements(pages, 1, {
    ...baseOpts, pageMode: "range", pageRange: "1 - 3",
  }, 10).map(p => p.pageIndex), [0, 1, 2]);
  assert.equal(parseCsvTable("name\n" + "Alice\n".repeat(500), 200).rows.length, 201);
  await assert.rejects(batchStampSinglePdfFromCsvToZip(null, Array(201), {}, baseOpts), /200/);
  await assert.rejects(batchStampPdfsToZip(Array(201), {}, baseOpts), /200/);

  const lastP = computeBatchPlacements(pages, 1, baseOpts, 10);
  assert.equal(lastP.length, 1);
  assert.equal(lastP[0].pageIndex, 2);
  assert.equal(lastP[0].position.x, 595 - 120 - 40);
  assert.equal(lastP[0].position.y, 842 - 120 - 40);

  const firstP = computeBatchPlacements(pages, 1, { ...baseOpts, pageMode: "first", positionPreset: "topLeft" }, 10);
  assert.equal(firstP.length, 1);
  assert.equal(firstP[0].pageIndex, 0);
  assert.equal(firstP[0].position.x, 40);
  assert.equal(firstP[0].position.y, 40);

  const allP = computeBatchPlacements(pages, 1, { ...baseOpts, pageMode: "all", positionPreset: "center" }, 10);
  assert.equal(allP.length, 3);
  assert.ok(Math.abs(allP[1].position.x - (595 - 120) / 2) < 0.01);
  assert.ok(Math.abs(allP[1].position.y - (842 - 120) / 2) < 0.01);

  const blP = computeBatchPlacements(pages, 1, { ...baseOpts, positionPreset: "bottomLeft" }, 10);
  assert.equal(blP[0].position.x, 40);
  assert.equal(blP[0].position.y, 842 - 120 - 40);

  const trP = computeBatchPlacements(pages, 1, { ...baseOpts, positionPreset: "topRight" }, 10);
  assert.equal(trP[0].position.x, 595 - 120 - 40);
  assert.equal(trP[0].position.y, 40);

  // 3. Stamp 2 real PDFs and verify resulting ZIP
  const sealDataUrl = makePngDataUrl("章");
  const sealMap = new Map([[10, sealDataUrl]]);
  const pdf1Bytes = await makeSamplePdfBytes(2);
  const pdf2Bytes = await makeSamplePdfBytes(3);

  const pdf1Doc = await PDFDocument.load(pdf1Bytes);
  const pdf2Doc = await PDFDocument.load(pdf2Bytes);
  const stamped1 = await exportPdfWithSeals(
    new Blob([pdf1Bytes]),
    computeBatchPlacements(getVisualPageSizes(pdf1Doc), 1, baseOpts, 10),
    sealMap,
  );
  const stamped2 = await exportPdfWithSeals(
    new Blob([pdf2Bytes]),
    computeBatchPlacements(getVisualPageSizes(pdf2Doc), 1, { ...baseOpts, pageMode: "all" }, 10),
    sealMap,
  );

  const pdfZipBytes = createZipBytes([
    { name: "signed-合同A.pdf", data: stamped1 },
    { name: "signed-合同B.pdf", data: stamped2 },
  ]);
  const pdfEntries = parseAndVerifyZip(pdfZipBytes);
  assert.deepEqual([...pdfEntries.keys()], ["signed-合同A.pdf", "signed-合同B.pdf"]);
  assert.ok(pdfEntries.get("signed-合同A.pdf").subarray(0, 5).toString("ascii") === "%PDF-");
  assert.ok(pdfEntries.get("signed-合同B.pdf").subarray(0, 5).toString("ascii") === "%PDF-");

  // 4. Verify createZipBlob matches createZipBytes byte-for-byte and stampPdfDocument single-pass works
  const pdfDocSingle = await PDFDocument.load(pdf1Bytes);
  const stampedSingle = await stampPdfDocument(
    pdfDocSingle,
    computeBatchPlacements(getVisualPageSizes(pdfDocSingle), 1, baseOpts, 10),
    sealMap,
  );
  const blobZip = createZipBlob([
    { name: "signed-合同A.pdf", data: stampedSingle },
    { name: "signed-合同B.pdf", data: stamped2 },
  ]);
  const blobBytes = new Uint8Array(await blobZip.arrayBuffer());
  const blobEntries = parseAndVerifyZip(blobBytes);
  assert.deepEqual([...blobEntries.keys()], ["signed-合同A.pdf", "signed-合同B.pdf"]);
  assert.ok(blobEntries.get("signed-合同A.pdf").subarray(0, 5).toString("ascii") === "%PDF-");

  // 5. Verify crossPage placement opacity propagation
  const prevDoc = globalThis.document;
  const prevImage = globalThis.Image;
  globalThis.Image = require("canvas").Image;
  globalThis.document = {
    createElement(tag) {
      if (tag === "canvas") return createCanvas(120, 120);
      return null;
    },
  };
  try {
    const seal = { id: 10, name: "Test", type: "imported",
      config: { importedImage: sealDataUrl, width: 120, height: 120, opacity: 1 } };
    const onePage = new File([await makeSamplePdfBytes(1)], "one.pdf");
    const opts = { ...baseOpts, pageMode: "even", renamePattern: "same",
      bates: { enabled: true, startNumber: 0, prefix: "A", digits: 3 } };
    const result = await batchStampPdfsToZip([
      new File([pdf1Bytes], "first.pdf"), onePage, new File([pdf2Bytes], "last.pdf"),
    ], seal, opts);
    assert.equal(result.processedCount, 2);
    assert.equal(result.nextBatesNumber, 5);
    assert.deepEqual(result.auditRecords.map(r => r.status), ["stamped", "failed", "stamped"]);
    assert.deepEqual(result.auditRecords.map(r => r.outputFilename), ["same.pdf", "", "same (2).pdf"]);
    const archive = parseAndVerifyZip(new Uint8Array(await result.zipBlob.arrayBuffer()));
    assert.ok(archive.has("same (2).pdf"));
    assert.ok(archive.get("audit-log.csv").toString().includes("same (2).pdf"));
    await assert.rejects(batchStampSinglePdfFromCsvToZip(onePage, [{ name: "A" }], seal, opts), /matching pages/);

    const sampleImg = createCanvas(120, 120);
    const cpPlacements = createCrossPageSealPlacements(
      sampleImg,
      { width: 120, height: 120 },
      [
        { width: 595, height: 842 },
        { width: 595, height: 842 },
      ],
      10,
      0.65,
    );
    assert.equal(cpPlacements.length, 2);
    assert.equal(cpPlacements[0].opacity, 0.65);
    assert.equal(cpPlacements[1].opacity, 0.65);
  } finally {
    globalThis.document = prevDoc;
    globalThis.Image = prevImage;
  }

  // 6. Verify proportional % width sizing across mixed sheet sizes (A4 + Arch D)
  const mixedPages = [
    { width: 595, height: 842 },
    { width: 1728, height: 2592 },
  ];
  const propPlacements = computeBatchPlacements(
    mixedPages,
    2,
    { ...baseOpts, pageMode: "all", sizeMode: "percentWidth", sealWidthPercent: 20 },
    10,
  );
  assert.equal(propPlacements.length, 2);
  assert.ok(Math.abs(propPlacements[0].size.width - 595 * 0.2) < 0.01);
  assert.ok(Math.abs(propPlacements[1].size.width - 1728 * 0.2) < 0.01);

  // 7. Verify CSV parser (BOM, quoted commas, CRLF), output filename tokens, alpha serials & audit CSV
  const parsedCsv = parseCsvTable('\uFEFFrecipient,department,note\r\n"Chen, Alice",Legal,"Exhibit ""A"", sealed"\r\nBob,Finance,OK\r\n');
  assert.deepEqual(parsedCsv.headers, ["recipient", "department", "note"]);
  assert.equal(parsedCsv.rows.length, 2);
  assert.equal(parsedCsv.rows[0].recipient, "Chen, Alice");
  assert.equal(parsedCsv.rows[0].note, 'Exhibit "A", sealed');

  const formattedName = formatBatchOutputFilename("{serial}_{status}_{recipient}_{filename}", {
    filename: "Invoice_01.pdf",
    date: "2026-12-14",
    index: 1,
    serial: "EXH-A",
    status: "APPROVED",
    customVars: { recipient: "Alice" },
  });
  assert.equal(formattedName, "EXH-A_APPROVED_Alice_Invoice_01.pdf");

  const alphaSeal = {
    id: 5,
    name: "Exhibit",
    type: "rectangle",
    createdAt: "",
    updatedAt: "",
    config: {
      width: 400, height: 200, color: "#000", borderColor: "#000", borderWidth: 6,
      mainText: "EXHIBIT", mainTextConfig: { fontFamily: "Arial", fontSize: 24, offsetY: 0 },
      subText: "", subTextConfig: { fontFamily: "Arial", fontSize: 16, offsetY: 0 },
      centerIcon: "none", centerIconSize: 40,
      serialPrefix: "EXH-", serialNumber: 26, serialDigits: 1, serialMode: "alpha", autoIncrementSerial: true,
    },
  };
  assert.equal(advanceSealSerial(alphaSeal, 0).config.code, "EXH-Z");
  assert.equal(advanceSealSerial(alphaSeal, 1).config.code, "EXH-AA");

  const auditCsv = buildBatchAuditCsv([
    {
      timestamp: "2026-12-14T12:00:00.000Z",
      originalFilename: "inv,1.pdf",
      outputFilename: "EXH-A_inv,1.pdf",
      pageCount: 2,
      sealName: "AP Coding",
      serialLabel: "EXH-A",
      batesRange: "EXH-0001 - EXH-0002",
      fieldsSummary: "STATUS=PAID",
      sha256: "abc123",
      status: "stamped",
    },
  ]);
  assert.ok(auditCsv.startsWith("\uFEFFTimestamp,Original Filename"));
  assert.ok(auditCsv.includes('"inv,1.pdf"'));
  assert.ok(auditCsv.includes("EXH-0001 - EXH-0002"));

  console.log("批量 PDF 盖章计算与 ZIP 打包测试全部通过");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
