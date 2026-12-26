#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * 构建期将所有内置模板预渲染为高质量透明 PNG 静态缩略图。
 * 输出目录：public/previews/{locale}/{id}.png
 * 运行方式：node scripts/generate-template-previews.cjs
 */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const Module = require("module");
const ts = require("typescript");
const { createCanvas, registerFont } = require("canvas");

const ROOT = path.join(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public", "previews");

// 注册篆书字体母包供 node-canvas 离线渲染
const EBAS_TTF = path.join(ROOT, "assets", "fonts", "ebas927.ttf");
if (fs.existsSync(EBAS_TTF)) {
  registerFont(EBAS_TTF, { family: "EBAS" });
}

function resolveTs(targetPath) {
  if (fs.existsSync(targetPath)) return targetPath;
  if (fs.existsSync(targetPath + ".ts")) return targetPath + ".ts";
  if (fs.existsSync(targetPath + ".tsx")) return targetPath + ".tsx";
  if (fs.existsSync(path.join(targetPath, "index.ts"))) return path.join(targetPath, "index.ts");
  return null;
}

// 拦截 Module._load 支持 TS 和 @/ 别名以及相对路径补全 .ts
const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  let target = null;
  if (request.startsWith("@/")) {
    target = resolveTs(path.join(ROOT, "src", request.slice(2)));
  } else if (request.startsWith("./") || request.startsWith("../")) {
    const fromDir = parent ? path.dirname(parent.filename) : ROOT;
    target = resolveTs(path.resolve(fromDir, request));
  }

  if (target && (target.endsWith(".ts") || target.endsWith(".tsx"))) {
    const mod = new Module(target, parent);
    mod.filename = target;
    mod.paths = Module._nodeModulePaths(path.dirname(target));
    const content = fs.readFileSync(target, "utf8");
    const transpiled = ts.transpileModule(content, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    mod._compile(transpiled, target);
    return mod.exports;
  }

  return origLoad.call(this, request, parent, isMain);
};

const { drawSeal, resolveSealForStamping } = require("../src/lib/seal.ts");
const { getAllTemplates } = require("../src/lib/seal-templates.ts");

const LOCALES = ["zh-CN", "zh-TW", "ja", "ko", "en", "de", "fr"];
const TARGET_SIZE = 384; // 2x Retina-sharp preview for 192px hero and 120px cards
const PREVIEW_SAMPLE_VARS = {
  approver: "A. Chen",
  department: "QA",
  filename: "Document.pdf",
  page: 1,
  totalPages: 4,
};

function hasDynamicPlaceholders(template) {
  const cfg = template && template.config;
  if (!cfg) return false;
  const fields = [cfg.mainText, cfg.subText, cfg.code, cfg.date, cfg.disclaimerText];
  if (fields.some((val) => typeof val === "string" && val.includes("{"))) {
    return true;
  }
  if (
    Array.isArray(cfg.tableRows) &&
    cfg.tableRows.some((row) => typeof row.value === "string" && row.value.includes("{"))
  ) {
    return true;
  }
  return false;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function pngCrc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(pngCrc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

/**
 * 将 RGBA 像素数据编码为 8-bit 调色板 PNG (Color Type 3, PLTE + tRNS)。
 * 单色印章通常 <=256 种 RGBA 值，可实现完全无损且体积减少 60%~70%；
 * 多色或做旧纹理印章超过 256 色时，按 5-bit 桶加权平均量化为 256 色。
 */
function encodeIndexedPng(width, height, rgba) {
  const counts = new Map();
  for (let i = 0; i < rgba.length; i += 4) {
    let r = rgba[i];
    let g = rgba[i + 1];
    let b = rgba[i + 2];
    const a = rgba[i + 3];
    if (a === 0) {
      r = 0;
      g = 0;
      b = 0;
    }
    const key = ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  let paletteEntries;
  if (counts.size <= 256) {
    paletteEntries = [...counts.keys()].map((k) => [
      (k >>> 24) & 255,
      (k >>> 16) & 255,
      (k >>> 8) & 255,
      k & 255,
    ]);
  } else {
    // 始终保留完全透明色 [0, 0, 0, 0]，其余按 5-bit 桶加权平均取频次最高的前 255 桶
    const buckets = new Map();
    let hasTransparent = false;
    for (const [k, cnt] of counts.entries()) {
      const r = (k >>> 24) & 255;
      const g = (k >>> 16) & 255;
      const b = (k >>> 8) & 255;
      const a = k & 255;
      if (a === 0) {
        hasTransparent = true;
        continue;
      }
      const bk = ((r >> 3) << 15) | ((g >> 3) << 10) | ((b >> 3) << 5) | (a >> 3);
      let bucket = buckets.get(bk);
      if (!bucket) {
        bucket = { rSum: 0, gSum: 0, bSum: 0, aSum: 0, count: 0 };
        buckets.set(bk, bucket);
      }
      bucket.rSum += r * cnt;
      bucket.gSum += g * cnt;
      bucket.bSum += b * cnt;
      bucket.aSum += a * cnt;
      bucket.count += cnt;
    }
    const maxColors = hasTransparent ? 255 : 256;
    const topBuckets = [...buckets.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, maxColors);
    paletteEntries = topBuckets.map((bk) => [
      Math.round(bk.rSum / bk.count),
      Math.round(bk.gSum / bk.count),
      Math.round(bk.bSum / bk.count),
      Math.round(bk.aSum / bk.count),
    ]);
    if (hasTransparent) {
      paletteEntries.push([0, 0, 0, 0]);
    }
  }

  // 按 alpha 升序排列，便于裁剪尾部全不透明项的 tRNS 并提升 DEFLATE 压缩率
  paletteEntries.sort(
    (a, b) => a[3] - b[3] || a[0] - b[0] || a[1] - b[1] || a[2] - b[2],
  );

  const exactMap = new Map();
  for (let i = 0; i < paletteEntries.length; i++) {
    const [r, g, b, a] = paletteEntries[i];
    exactMap.set(((r << 24) | (g << 16) | (b << 8) | a) >>> 0, i);
  }

  const nearestCache = new Map();
  const indices = Buffer.alloc(width * height);
  for (let i = 0; i < rgba.length; i += 4) {
    let r = rgba[i];
    let g = rgba[i + 1];
    let b = rgba[i + 2];
    const a = rgba[i + 3];
    if (a === 0) {
      r = 0;
      g = 0;
      b = 0;
    }
    const key = ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
    let idx = exactMap.get(key);
    if (idx === undefined) {
      idx = nearestCache.get(key);
      if (idx === undefined) {
        let best = 0;
        let bestDist = Infinity;
        for (let j = 0; j < paletteEntries.length; j++) {
          const p = paletteEntries[j];
          const dr = r - p[0];
          const dg = g - p[1];
          const db = b - p[2];
          const da = a - p[3];
          const dist = dr * dr + dg * dg + db * db + da * da * 2;
          if (dist < bestDist) {
            bestDist = dist;
            best = j;
          }
        }
        idx = best;
        nearestCache.set(key, idx);
      }
    }
    indices[i >> 2] = idx;
  }

  let trnsLen = paletteEntries.length;
  while (trnsLen > 0 && paletteEntries[trnsLen - 1][3] === 255) {
    trnsLen--;
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 3; // indexed color

  const plte = Buffer.alloc(paletteEntries.length * 3);
  for (let i = 0; i < paletteEntries.length; i++) {
    plte[i * 3] = paletteEntries[i][0];
    plte[i * 3 + 1] = paletteEntries[i][1];
    plte[i * 3 + 2] = paletteEntries[i][2];
  }

  const chunks = [
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("PLTE", plte),
  ];
  if (trnsLen > 0) {
    const trns = Buffer.alloc(trnsLen);
    for (let i = 0; i < trnsLen; i++) {
      trns[i] = paletteEntries[i][3];
    }
    chunks.push(pngChunk("tRNS", trns));
  }

  const raw = Buffer.alloc(height * (width + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width + 1)] = 0;
    indices.copy(raw, y * (width + 1) + 1, y * width, (y + 1) * width);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  chunks.push(pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(chunks);
}

async function main() {
  let count = 0;
  const previewDate = new Date();
  for (const locale of LOCALES) {
    const localeDir = path.join(OUT_DIR, locale);
    fs.mkdirSync(localeDir, { recursive: true });
    const templates = getAllTemplates(locale);

    for (const template of templates) {
      if (template.id === undefined) continue;
      const renderTemplate = hasDynamicPlaceholders(template)
        ? resolveSealForStamping(template, previewDate, locale, PREVIEW_SAMPLE_VARS)
        : template;
      const { width, height } = renderTemplate.config;
      const scale = Math.min(TARGET_SIZE / width, TARGET_SIZE / height);
      const renderW = Math.max(1, Math.round(width * scale));
      const renderH = Math.max(1, Math.round(height * scale));

      const canvas = createCanvas(TARGET_SIZE, TARGET_SIZE);
      const ctx = canvas.getContext("2d");
      ctx.antialias = "gray";
      ctx.quality = "best";
      ctx.patternQuality = "best";
      ctx.imageSmoothingEnabled = true;

      // 缩放并居中绘制
      ctx.save();
      const offsetX = (TARGET_SIZE - renderW) / 2;
      const offsetY = (TARGET_SIZE - renderH) / 2;
      ctx.translate(offsetX, offsetY);
      ctx.scale(scale, scale);
      drawSeal(ctx, renderTemplate);
      ctx.restore();

      const outPath = path.join(localeDir, `${template.id}.png`);
      const imageData = ctx.getImageData(0, 0, TARGET_SIZE, TARGET_SIZE);
      const indexedBuffer = encodeIndexedPng(TARGET_SIZE, TARGET_SIZE, imageData.data);
      const fallbackBuffer = canvas.toBuffer("image/png", { compressionLevel: 9 });
      const buffer =
        indexedBuffer.length < fallbackBuffer.length ? indexedBuffer : fallbackBuffer;
      fs.writeFileSync(outPath, buffer);
      count++;
    }
  }

  console.log(`[generate-template-previews] 成功预渲染 ${count} 个印章模板静态图至 public/previews/`);
}

main().catch((err) => {
  console.error("生成印章模板静态预览失败:", err);
  process.exit(1);
});
