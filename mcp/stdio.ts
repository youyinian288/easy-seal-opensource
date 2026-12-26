import "./register-paths";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createCanvas, registerFont } from "canvas";
import { PDFDocument, degrees } from "pdf-lib";
import { MM_TO_PT, drawSeal } from "../src/lib/seal";
import { buildSealFromPreset } from "../src/lib/seal-preset";
import {
  createEasySealMcpServer,
  type LocalStampPdfInput,
  type LocalStampPdfResult,
} from "../src/mcp/server";
import type { SealTemplate } from "../src/types";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, "..");
const EBAS_TTF = path.join(PROJECT_ROOT, "assets", "fonts", "ebas927.ttf");

if (fsSync.existsSync(EBAS_TTF)) {
  registerFont(EBAS_TTF, { family: "EBAS" });
}

async function renderPng(seal: SealTemplate, scale = 2): Promise<Uint8Array> {
  const w = Math.max(1, Math.round(seal.config.width * scale));
  const h = Math.max(1, Math.round(seal.config.height * scale));
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  drawSeal(ctx as unknown as CanvasRenderingContext2D, seal);
  return new Uint8Array(canvas.toBuffer("image/png"));
}

const ALLOWED_BASE_DIR = path.resolve(
  process.env.EASY_SEAL_MCP_WORKDIR?.trim() || process.cwd(),
);
const ALLOW_ANY_PATH = process.env.EASY_SEAL_MCP_ALLOW_ANY_PATH === "1";

function resolveSafePath(targetPath: string): string {
  const resolved = path.resolve(ALLOWED_BASE_DIR, targetPath);
  if (ALLOW_ANY_PATH) return resolved;
  const rel = path.relative(ALLOWED_BASE_DIR, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(
      `Path escapes allowed working directory (${ALLOWED_BASE_DIR}): ${targetPath}`,
    );
  }
  return resolved;
}

function isPngBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

function isJpegBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

async function writeOutputFile(
  outputPath: string,
  data: Uint8Array | string,
): Promise<string> {
  const resolved = resolveSafePath(outputPath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(resolved, data);
  return resolved;
}

function resolvePageIndices(
  pageCount: number,
  pages: LocalStampPdfInput["pages"] = "last",
): number[] {
  if (pageCount <= 0) return [];
  if (Array.isArray(pages)) {
    const valid = pages
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= pageCount)
      .map((n) => n - 1);
    return Array.from(new Set(valid)).sort((a, b) => a - b);
  }
  if (pages === "first") return [0];
  if (pages === "all") return Array.from({ length: pageCount }, (_, i) => i);
  return [pageCount - 1];
}

async function stampLocalPdf(input: LocalStampPdfInput): Promise<LocalStampPdfResult> {
  const srcPdfPath = resolveSafePath(input.pdfPath);
  const dstPdfPath = resolveSafePath(input.outputPath);
  const pdfBytes = await fs.readFile(srcPdfPath);
  const pdfDoc = await PDFDocument.load(pdfBytes);

  let imgBytes: Uint8Array;
  if (input.sealImagePath) {
    const srcImgPath = resolveSafePath(input.sealImagePath);
    imgBytes = new Uint8Array(await fs.readFile(srcImgPath));
  } else {
    const seal = input.seal ?? buildSealFromPreset({});
    imgBytes = await renderPng(seal, 3);
  }

  const embedded = isPngBytes(imgBytes)
    ? await pdfDoc.embedPng(imgBytes)
    : isJpegBytes(imgBytes)
      ? await pdfDoc.embedJpg(imgBytes)
      : await pdfDoc.embedPng(imgBytes);
  const pageCount = pdfDoc.getPageCount();
  const targetIndices = resolvePageIndices(pageCount, input.pages);
  if (targetIndices.length === 0) {
    throw new Error(`No valid pages selected (PDF has ${pageCount} pages)`);
  }

  const xRatio = Math.min(1, Math.max(0, input.xRatio ?? 0.78));
  const yRatio = Math.min(1, Math.max(0, input.yRatio ?? 0.78));
  const widthMm = Math.min(120, Math.max(10, input.sealWidthMm ?? 42));
  const targetW = widthMm * MM_TO_PT;
  const targetH = targetW * (embedded.height / Math.max(1, embedded.width));

  const stampedPages: number[] = [];
  for (const idx of targetIndices) {
    const page = pdfDoc.getPage(idx);
    const crop = page.getCropBox();
    const pageRotation = ((page.getRotation().angle % 360) + 360) % 360;
    const swapped = pageRotation === 90 || pageRotation === 270;
    const visualPageW = swapped ? crop.height : crop.width;
    const visualPageH = swapped ? crop.width : crop.height;

    const visualCenterX = visualPageW * xRatio;
    const visualCenterY = visualPageH * yRatio;
    const clampedLeft = Math.min(
      Math.max(0, visualCenterX - targetW / 2),
      Math.max(0, visualPageW - targetW),
    );
    const clampedTop = Math.min(
      Math.max(0, visualCenterY - targetH / 2),
      Math.max(0, visualPageH - targetH),
    );
    const visualX = clampedLeft + targetW / 2;
    const visualY = clampedTop + targetH / 2;

    let centerX: number;
    let centerY: number;
    switch (pageRotation) {
      case 90:
        centerX = crop.x + visualY;
        centerY = crop.y + visualX;
        break;
      case 180:
        centerX = crop.x + crop.width - visualX;
        centerY = crop.y + visualY;
        break;
      case 270:
        centerX = crop.x + crop.width - visualY;
        centerY = crop.y + crop.height - visualX;
        break;
      default:
        centerX = crop.x + visualX;
        centerY = crop.y + crop.height - visualY;
    }

    const angle = (pageRotation * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const drawX = centerX - (cos * targetW - sin * targetH) / 2;
    const drawY = centerY - (sin * targetW + cos * targetH) / 2;

    page.drawImage(embedded, {
      x: drawX,
      y: drawY,
      width: targetW,
      height: targetH,
      rotate: degrees(pageRotation),
    });
    stampedPages.push(idx + 1);
  }

  const outBytes = await pdfDoc.save();
  await fs.mkdir(path.dirname(dstPdfPath), { recursive: true });
  await fs.writeFile(dstPdfPath, outBytes);

  return {
    outputPath: dstPdfPath,
    pageCount,
    stampedPages,
  };
}

async function main() {
  const server = createEasySealMcpServer({
    hasProAccess: true,
    renderPng,
    writeOutputFile,
    stampLocalPdf,
  });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("[easy-seal-mcp] fatal error:", error);
  process.exit(1);
});
