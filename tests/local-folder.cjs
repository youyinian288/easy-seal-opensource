/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");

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

const {
  LOCAL_FOLDER_BACKUP_FILENAME,
  buildLocalArchiveZipBlob,
  buildPdfMirrorFilename,
  buildSealMirrorFilename,
  parseDataUrlToBytes,
  readFromDirectory,
  sanitizeLocalFilename,
  writeAllToDirectory,
} = require("../src/lib/local-folder.ts");

function createMockDirectory(name) {
  const dirs = new Map();
  const files = new Map();

  return {
    kind: "directory",
    name,
    _dirs: dirs,
    _files: files,
    async getDirectoryHandle(subName, opts = {}) {
      if (dirs.has(subName)) return dirs.get(subName);
      if (opts.create) {
        const sub = createMockDirectory(subName);
        dirs.set(subName, sub);
        return sub;
      }
      throw new Error(`Directory not found: ${subName}`);
    },
    async getFileHandle(fileName, opts = {}) {
      if (!files.has(fileName)) {
        if (!opts.create) throw new Error(`File not found: ${fileName}`);
        files.set(fileName, { data: new Uint8Array(0) });
      }
      return {
        kind: "file",
        name: fileName,
        async createWritable() {
          let buf = new Uint8Array(0);
          return {
            async write(chunk) {
              if (typeof chunk === "string") {
                buf = new TextEncoder().encode(chunk);
              } else if (chunk instanceof Uint8Array) {
                buf = new Uint8Array(chunk);
              } else if (chunk && typeof chunk.arrayBuffer === "function") {
                buf = new Uint8Array(await chunk.arrayBuffer());
              }
            },
            async close() {
              files.set(fileName, { data: buf });
            },
            async abort() {},
          };
        },
        async getFile() {
          const entry = files.get(fileName);
          const bytes = entry ? entry.data : new Uint8Array(0);
          return new File([bytes], fileName, {
            type: fileName.endsWith(".pdf") ? "application/pdf" : "application/json",
            lastModified: Date.now(),
          });
        },
      };
    },
    async *values() {
      for (const [fileName] of files.entries()) {
        yield await this.getFileHandle(fileName);
      }
      for (const sub of dirs.values()) {
        yield sub;
      }
    },
  };
}

// Minimal valid 1x1 PNG data URL
const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRX0AAAAASUVORK5CYII=";

async function main() {
  // 1. Filename sanitization
  assert.equal(sanitizeLocalFilename("合同/专用:章*?"), "合同-专用-章");
  assert.equal(sanitizeLocalFilename("CON", "fallback"), "CON-file");
  assert.equal(sanitizeLocalFilename("...", "fallback"), "fallback");
  assert.ok(sanitizeLocalFilename("a".repeat(200)).length <= 100);

  // 2. Deterministic naming
  const sealA = {
    id: 7,
    syncId: "12345678-abcd-ef00-1111-222233334444",
    name: "测试/公章",
    type: "circle",
    config: {
      width: 400,
      height: 400,
      color: "#d32f2f",
      borderColor: "#b71c1c",
      borderWidth: 10,
      mainText: "测试有限公司",
      mainTextConfig: { fontFamily: "SimHei", fontSize: 48, offsetY: 0 },
      subText: "合同章",
      subTextConfig: { fontFamily: "SimHei", fontSize: 32, offsetY: 0 },
      centerIcon: "star",
      centerIconSize: 60,
    },
    previewUrl: TINY_PNG_DATA_URL,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  assert.equal(buildSealMirrorFilename(sealA), "测试-公章-12345678.png");
  assert.equal(buildPdfMirrorFilename({ id: 3, name: "合同:A.pdf" }), "合同-A-3.pdf");

  // 3. Base64 data URL decoding
  const pngBytes = parseDataUrlToBytes(TINY_PNG_DATA_URL);
  assert.ok(pngBytes instanceof Uint8Array && pngBytes.length > 20);
  assert.equal(pngBytes[0], 0x89);
  assert.equal(pngBytes[1], 0x50);
  assert.equal(parseDataUrlToBytes("not-a-data-url"), null);

  // 4. Write seals only -> no pdfs directory created
  const fakePdfBytes = new TextEncoder().encode("%PDF-1.4\n%fake\n");
  const pdfRecord = {
    id: 11,
    name: "合作协议.pdf",
    size: fakePdfBytes.length,
    file: new Blob([fakePdfBytes], { type: "application/pdf" }),
    thumbnail: "",
    pageCount: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };

  const dirSealsOnly = createMockDirectory("SealsOnlyRoot");
  const resSealsOnly = await writeAllToDirectory(dirSealsOnly, [sealA], [pdfRecord], "seals");
  assert.equal(resSealsOnly.sealsWritten, 1);
  assert.equal(resSealsOnly.pdfsWritten, 0);
  assert.ok(dirSealsOnly._dirs.has("seals"));
  assert.ok(!dirSealsOnly._dirs.has("pdfs"));
  assert.ok(dirSealsOnly._dirs.get("seals")._files.has(LOCAL_FOLDER_BACKUP_FILENAME));
  assert.ok(dirSealsOnly._dirs.get("seals")._files.has(buildSealMirrorFilename(sealA)));

  // 5. Write seals + PDFs -> roundtrip restore
  const dirFull = createMockDirectory("FullBackupRoot");
  const resFull = await writeAllToDirectory(dirFull, [sealA], [pdfRecord], "seals_and_pdfs");
  assert.equal(resFull.sealsWritten, 1);
  assert.equal(resFull.pdfsWritten, 1);
  assert.ok(dirFull._dirs.has("pdfs"));
  assert.ok(dirFull._dirs.get("pdfs")._files.has("合作协议-11.pdf"));

  const restored = await readFromDirectory(dirFull, { includePdfs: true });
  assert.equal(restored.seals.length, 1);
  assert.equal(restored.seals[0].name, "测试/公章");
  assert.equal(restored.pdfFiles.length, 1);
  assert.equal(restored.pdfFiles[0].name, "合作协议.pdf");
  const restoredPdfText = await restored.pdfFiles[0].text();
  assert.equal(restoredPdfText, "%PDF-1.4\n%fake\n");

  // 6. ZIP archive fallback builder
  const zipFull = await buildLocalArchiveZipBlob([sealA], [pdfRecord], "seals_and_pdfs");
  assert.equal(zipFull.sealCount, 1);
  assert.equal(zipFull.pdfCount, 1);
  const zipBytes = new Uint8Array(await zipFull.blob.arrayBuffer());
  assert.equal(zipBytes[0], 0x50); // 'P'
  assert.equal(zipBytes[1], 0x4b); // 'K'
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);

  const zipSeals = await buildLocalArchiveZipBlob([sealA], [pdfRecord], "seals");
  assert.equal(zipSeals.sealCount, 1);
  assert.equal(zipSeals.pdfCount, 0);

  console.log("PASS: local-folder tests");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
