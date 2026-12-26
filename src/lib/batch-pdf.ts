import { PDFDocument } from "pdf-lib";
import {
  applyBatesNumbersToDocument,
  createCrossPageSealPlacements,
  detectPdfDigitalSignaturesFromDoc,
  parsePageRangeExpression,
  stampPdfDocument,
} from "@/lib/pdf";
import { clampPlacementToPage, resolveCoordinatePresetPosition } from "@/lib/pdf-signer-helpers";
import { resolveSealForStamping, sealToDataUrl } from "@/lib/seal";
import { createZipBlob, dedupeEntryNames } from "@/lib/zip";
import { escapeCsvCell } from "@/utils/csv";
import { formatSerialCode, incrementCodeString } from "@/utils/date";
import type { CoordinateCorner } from "@/store/useSettingStore";
import type {
  BatchAuditRecord,
  BatesStampOptions,
  PdfStampPlacement,
  SealTemplate,
} from "@/types";

export const MAX_BATCH_FILES = 200;
const MAX_ZIP_OUTPUT_BYTES = 1024 * 1024 * 1024; // 1 GiB safe browser memory cap (well below 4 GiB ZIP32 limit)

class BatchFatalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BatchFatalError";
  }
}

export class BatchNoMatchingPagesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BatchNoMatchingPagesError";
  }
}

export class BatchCancelledError extends Error {
  readonly completedCount: number;
  readonly totalCount: number;

  constructor(message: string, completedCount = 0, totalCount = 0) {
    super(message);
    this.name = "AbortError";
    this.completedCount = completedCount;
    this.totalCount = totalCount;
  }
}

function createAbortError(completedCount = 0, totalCount = 0): BatchCancelledError {
  const message = translateBatchError("batch.cancelled", "Batch stamping cancelled");
  return new BatchCancelledError(message, completedCount, totalCount);
}

function throwIfAborted(signal?: AbortSignal, completedCount = 0, totalCount = 0) {
  if (signal?.aborted) {
    throw createAbortError(completedCount, totalCount);
  }
}

function isFatalBatchError(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (error instanceof BatchFatalError) return true;
  if (error instanceof Error && error.name === "AbortError") return true;
  return false;
}

function checkBatchSize(count: number) {
  if (count > MAX_BATCH_FILES) {
    throw new Error(translateBatchError("batch.limitExceeded", "Maximum 200 PDFs or CSV rows per batch"));
  }
}

export type BatchPageMode = "last" | "first" | "all" | "odd" | "even" | "range" | "crossPage";

export type BatchPositionPreset =
  | "bottomRight"
  | "bottomLeft"
  | "topRight"
  | "topLeft"
  | "center";

export interface BatchCoordinateOverride {
  corner: CoordinateCorner;
  offsetXMm: number;
  offsetYMm: number;
}

export interface BatchFileOverride {
  /** Override table row values by 0-based row index. */
  tableOverrides?: Record<number, string>;
  /** Override table row values by case-insensitive label (e.g. from CSV columns). */
  tableLabelOverrides?: Record<string, string>;
  /** Override serial/exhibit code for this specific file (e.g. "EXH-A", "INV-0042"). */
  serialLabel?: string;
  /** Optional status token exposed to `{status}` rename pattern and audit log. */
  status?: string;
  /** Optional custom output filename (without .pdf or with .pdf). */
  customFilename?: string;
  /** Extra variable substitutions (e.g. CSV columns `{recipient}`, `{company}`). */
  customVars?: Record<string, string>;
}

export interface BatchStampOptions {
  pageMode: BatchPageMode;
  pageRange?: string;
  positionPreset: BatchPositionPreset;
  coordinateOverride?: BatchCoordinateOverride;
  sizeMode?: "fixed" | "percentWidth";
  sealWidth: number;
  /** When sizeMode === "percentWidth", width as % of page visual width (5..60). */
  sealWidthPercent?: number;
  margin: number;
  rotation: number;
  opacity: number;
  flatten?: boolean;
  bates?: BatesStampOptions;
  renamePattern?: string;
  locale?: string;
  approver?: string;
  department?: string;
  forceDate?: Date;
  /** Per-file overrides aligned by index with `files[]`. */
  fileOverrides?: readonly (BatchFileOverride | undefined)[];
  /** Include UTF-8 BOM `audit-log.csv` with SHA-256 hashes inside the ZIP (default true). */
  includeAuditCsv?: boolean;
  /** Optional AbortSignal to cancel batch processing between items. */
  signal?: AbortSignal;
}

export interface ParsedCsvTable {
  headers: string[];
  rows: Record<string, string>[];
  exceededLimit: boolean;
}

/**
 * Case-insensitive field lookup across CSV row objects, honoring candidate key priority.
 */
export const DEFAULT_BATCH_RENAME_PATTERNS = new Set([
  "stamped-{filename}",
  "已盖章-{filename}",
  "已蓋章-{filename}",
  "押印済-{filename}",
  "날인완료-{filename}",
  "gestempelt-{filename}",
  "tamponne-{filename}",
]);

function isDefaultRenamePattern(pattern: string | undefined): boolean {
  if (!pattern) return true;
  return DEFAULT_BATCH_RENAME_PATTERNS.has(pattern.trim());
}

export function getCsvRowField(
  row: Record<string, string>,
  candidateKeys: readonly string[],
): string | undefined {
  const lowerMap = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    const trimmed = v.trim();
    if (!trimmed) continue;
    const lk = k.trim().toLowerCase();
    if (!lowerMap.has(lk)) lowerMap.set(lk, trimmed);
  }
  for (const target of candidateKeys) {
    const val = lowerMap.get(target.toLowerCase());
    if (val !== undefined) return val;
  }
  return undefined;
}

/**
 * Auto-detects CSV field delimiter (comma, semicolon, or tab) from the first logical line
 * outside double-quoted fields so French/German Excel semicolon CSVs parse cleanly.
 */
function detectCsvDelimiter(text: string): "," | ";" | "\t" {
  let commas = 0;
  let semicolons = 0;
  let tabs = 0;
  let inQuotes = false;
  let started = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (!started && (ch === "\r" || ch === "\n")) continue;
    started = true;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') i += 1;
        else inQuotes = false;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === "\r" || ch === "\n") {
      break;
    } else if (ch === ",") {
      commas += 1;
    } else if (ch === ";") {
      semicolons += 1;
    } else if (ch === "\t") {
      tabs += 1;
    }
  }

  if (semicolons > 0 && semicolons > commas && semicolons >= tabs) return ";";
  if (tabs > 0 && tabs > commas && tabs > semicolons) return "\t";
  return ",";
}

/**
 * RFC-4180 compliant zero-dependency CSV parser (supports UTF-8 BOM, auto-detected `,` / `;` / `\t` delimiters, quoted fields/newlines, CRLF/LF).
 */
export function parseCsvTable(rawText: string, maxRows = Infinity): ParsedCsvTable {
  const cleaned = rawText.replace(/^\uFEFF/, "");
  const delimiter = detectCsvDelimiter(cleaned);
  const matrix: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let exceededLimit = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field.trim().length === 0) {
      inQuotes = true;
      field = "";
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && cleaned[i + 1] === "\n") i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        matrix.push(row);
        // Keep one excess row so callers/UI detect oversized inputs without parsing unbounded rows.
        if (matrix.length > maxRows + 1) {
          exceededLimit = true;
          row = [];
          field = "";
          break;
        }
      }
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (!exceededLimit) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) {
      matrix.push(row);
      if (matrix.length > maxRows + 1) {
        exceededLimit = true;
      }
    }
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [], exceededLimit: false };
  }
  const usedHeaders = new Set<string>();
  const headers = matrix[0].map((h, idx) => {
    const base = h.trim() || `col_${idx + 1}`;
    if (!usedHeaders.has(base)) {
      usedHeaders.add(base);
      return base;
    }
    let suffix = 2;
    let candidate = `${base}_${suffix}`;
    while (usedHeaders.has(candidate)) {
      suffix += 1;
      candidate = `${base}_${suffix}`;
    }
    usedHeaders.add(candidate);
    return candidate;
  });
  const rows = matrix.slice(1).map((cells) => {
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      obj[header] = cells[idx] ?? "";
    });
    return obj;
  });
  return { headers, rows, exceededLimit };
}

/**
 * Generates an Excel-friendly UTF-8 BOM CSV audit ledger for batch operations.
 */
export function buildBatchAuditCsv(records: readonly BatchAuditRecord[]): string {
  const header = [
    "Timestamp",
    "Original Filename",
    "Output Filename",
    "Pages",
    "Stamp",
    "Serial / Exhibit",
    "Bates Range",
    "Fields",
    "SHA-256",
    "Status",
    "Error",
  ];
  const lines = [
    header,
    ...records.map((r) => [
      r.timestamp,
      r.originalFilename,
      r.outputFilename,
      String(r.pageCount),
      r.sealName,
      r.serialLabel,
      r.batesRange,
      r.fieldsSummary,
      r.sha256,
      r.status,
      r.error ?? "",
    ]),
  ].map((cols) => cols.map(escapeCsvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return "";
    let digestInput: BufferSource;
    if (
      bytes.buffer instanceof ArrayBuffer &&
      bytes.byteOffset === 0 &&
      bytes.byteLength === bytes.buffer.byteLength
    ) {
      digestInput = bytes.buffer;
    } else {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      digestInput = copy.buffer;
    }
    const digest = await subtle.digest("SHA-256", digestInput);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return "";
  }
}

const UNSAFE_FILENAME_CHARS_RE = /[\u0000-\u001f\u007f\\/:*?"<>|]+/g;

function sanitizeFilenameStem(raw: string): string {
  return raw
    .replace(UNSAFE_FILENAME_CHARS_RE, "_")
    .replace(/^[-_\s]+|[-_\s]+$/g, "")
    .replace(/([-_\s])\1+/g, "$1")
    .replace(/^\.+|\.+$/g, "")
    .replace(/^[-_\s]+|[-_\s]+$/g, "");
}

function finalizePdfFilename(raw: string, fallbackBase: string): string {
  const withoutExt = raw.replace(/\.pdf$/i, "");
  let stem = sanitizeFilenameStem(withoutExt);
  if (!stem) {
    const safeFallback = sanitizeFilenameStem(fallbackBase);
    stem = safeFallback ? `stamped-${safeFallback}` : "stamped-document";
  }
  return `${stem}.pdf`;
}

export function formatBatchOutputFilename(
  pattern: string | undefined,
  vars: {
    filename: string;
    date: string;
    index: number;
    batesStart?: string;
    batesEnd?: string;
    serial?: string;
    status?: string;
    customVars?: Record<string, string>;
  },
): string {
  const baseName = sanitizeFilenameStem(vars.filename.replace(/\.pdf$/i, "")) || "document";
  const effectivePattern = pattern?.trim() || "stamped-{filename}";

  const tokenMap = new Map<string, string>();
  // Built-in defaults first so user CSV columns (e.g. a custom `date` column) take precedence.
  tokenMap.set("filename", baseName);
  tokenMap.set("date", vars.date);
  tokenMap.set("systemdate", vars.date);
  tokenMap.set("systemDate", vars.date);
  tokenMap.set("index", String(vars.index).padStart(3, "0"));
  tokenMap.set("bates_start", vars.batesStart ?? "");
  tokenMap.set("bates_end", vars.batesEnd ?? "");
  tokenMap.set("serial", vars.serial ?? "");
  tokenMap.set("status", vars.status ?? "");
  if (vars.customVars) {
    for (const [k, v] of Object.entries(vars.customVars)) {
      const cleanKey = k.trim();
      if (!cleanKey) continue;
      const val = v ?? "";
      const lowerKey = cleanKey.toLowerCase();
      // Preserve built-in fallback when a CSV cell is blank, otherwise let user CSV values win.
      if (val.trim() !== "" || !tokenMap.has(lowerKey)) {
        tokenMap.set(cleanKey, val);
        tokenMap.set(lowerKey, val);
      }
    }
  }

  // Single-pass token lookup so CSV values containing `{date}`/`{index}` are never double-interpolated.
  const substituted = effectivePattern.replace(/\{([^}]+)\}/g, (match, rawKey: string) => {
    const key = rawKey.trim();
    if (tokenMap.has(key)) return tokenMap.get(key)!;
    const lower = key.toLowerCase();
    if (tokenMap.has(lower)) return tokenMap.get(lower)!;
    return match;
  });

  return finalizePdfFilename(substituted, baseName);
}

/**
 * Shared CSV-distribution output filename resolver used by both live preview and actual ZIP export.
 */
export function resolveCsvDistOutputFilename(
  pattern: string | undefined,
  vars: {
    filename: string;
    date: string;
    index: number;
    rowData?: Record<string, string>;
    batesStart?: string;
    batesEnd?: string;
    serial?: string;
    status?: string;
  },
): string {
  const rowData = vars.rowData;
  const customRowFilename = rowData
    ? getCsvRowField(rowData, ["output_filename", "output"])
    : undefined;
  const trimmedPattern = pattern?.trim();
  const effectivePattern =
    customRowFilename ||
    (trimmedPattern && !isDefaultRenamePattern(trimmedPattern) ? trimmedPattern : undefined);

  if (effectivePattern) {
    return formatBatchOutputFilename(effectivePattern, {
      filename: vars.filename,
      date: vars.date,
      index: vars.index,
      batesStart: vars.batesStart,
      batesEnd: vars.batesEnd,
      serial: vars.serial,
      status: vars.status,
      customVars: rowData,
    });
  }

  const firstVal =
    (rowData ? Object.values(rowData).find((v) => v.trim())?.trim() : undefined) ??
    `copy-${vars.index}`;
  const baseName = sanitizeFilenameStem(vars.filename.replace(/\.pdf$/i, "")) || "document";
  const indexStr = String(vars.index).padStart(3, "0");
  // Concatenate directly without re-parsing firstVal as a template pattern.
  return finalizePdfFilename(`${baseName}_${indexStr}_${firstVal}`, baseName);
}

export function getVisualPageSizes(
  pdfDoc: PDFDocument,
): { width: number; height: number }[] {
  return pdfDoc.getPages().map((page) => {
    const crop = page.getCropBox();
    const rotation = ((page.getRotation().angle % 360) + 360) % 360;
    return rotation === 90 || rotation === 270
      ? { width: crop.height, height: crop.width }
      : { width: crop.width, height: crop.height };
  });
}

function clamp(val: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(val, min), max);
}

/**
 * 纯坐标计算：按页面视觉尺寸与预设位置（或命名 mm 坐标预设 / 页宽比例缩放）生成印章放置列表（不包含骑缝章）。
 */
export function computeBatchPlacements(
  pageSizes: readonly { width: number; height: number }[],
  aspectRatio: number,
  options: BatchStampOptions,
  sealId: number,
): PdfStampPlacement[] {
  if (pageSizes.length === 0) return [];
  const safeRatio = aspectRatio > 0 && Number.isFinite(aspectRatio) ? aspectRatio : 1;

  let targetIndices: number[];
  switch (options.pageMode) {
    case "first":
      targetIndices = [0];
      break;
    case "all":
      targetIndices = pageSizes.map((_, idx) => idx);
      break;
    case "odd":
      targetIndices = pageSizes.map((_, idx) => idx).filter((idx) => idx % 2 === 0);
      break;
    case "even":
      targetIndices = pageSizes.map((_, idx) => idx).filter((idx) => idx % 2 === 1);
      break;
    case "range": {
      const parsed = parsePageRangeExpression(options.pageRange ?? "", pageSizes.length);
      targetIndices = parsed;
      break;
    }
    case "last":
    default:
      targetIndices = [pageSizes.length - 1];
      break;
  }

  return targetIndices.map((pageIndex) => {
    const page = pageSizes[pageIndex];
    const maxAllowedW = Math.max(12, page.width - 16);
    const maxAllowedH = Math.max(12, page.height - 16);
    const desiredWidth =
      options.sizeMode === "percentWidth"
        ? (page.width * clamp(options.sealWidthPercent ?? 20, 5, 65)) / 100
        : options.sealWidth;
    let width = Math.min(desiredWidth, maxAllowedW);
    let height = width / safeRatio;
    if (height > maxAllowedH) {
      height = maxAllowedH;
      width = height * safeRatio;
    }

    let x: number;
    let y: number;
    if (options.coordinateOverride) {
      const resolved = resolveCoordinatePresetPosition(
        options.coordinateOverride,
        page,
        { width, height },
        options.rotation,
      );
      x = resolved.x;
      y = resolved.y;
    } else {
      const margin = Math.max(0, options.margin);
      switch (options.positionPreset) {
        case "bottomLeft":
          x = margin;
          y = page.height - height - margin;
          break;
        case "topRight":
          x = page.width - width - margin;
          y = margin;
          break;
        case "topLeft":
          x = margin;
          y = margin;
          break;
        case "center":
          x = (page.width - width) / 2;
          y = (page.height - height) / 2;
          break;
        case "bottomRight":
        default:
          x = page.width - width - margin;
          y = page.height - height - margin;
          break;
      }
    }

    const clamped =
      options.rotation % 360 !== 0
        ? clampPlacementToPage({ x, y }, { width, height }, options.rotation, page)
        : {
            position: {
              x: clamp(x, 0, Math.max(0, page.width - width)),
              y: clamp(y, 0, Math.max(0, page.height - height)),
            },
            size: { width, height },
          };

    return {
      id: crypto.randomUUID(),
      sealId,
      pageIndex,
      position: clamped.position,
      size: clamped.size,
      rotation: options.rotation,
      opacity: clamp(options.opacity, 0.1, 1),
    };
  });
}

function translateBatchError(key: string, fallback: string): string {
  const fn = (
    globalThis as {
      __easySealTranslateError?: (k: string, f: string) => string;
    }
  ).__easySealTranslateError;
  return fn ? fn(key, fallback) : fallback;
}

async function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          translateBatchError("errors.sealImageLoadFailed", "Failed to load seal image"),
        ),
      );
    img.src = dataUrl;
  });
}

function sealUsesPerFileDynamicContent(
  seal: SealTemplate,
  fileOverrides?: readonly (BatchFileOverride | undefined)[],
): boolean {
  if (seal.config.autoIncrementSerial) return true;
  if (fileOverrides?.some((o) => Boolean(o && (o.serialLabel || o.status || o.tableOverrides || o.tableLabelOverrides || o.customVars)))) {
    return true;
  }
  const fields = [
    seal.config.mainText,
    seal.config.subText,
    seal.config.code,
    seal.config.date,
    seal.config.disclaimerText,
    ...(seal.config.tableRows?.map((r) => r.value) ?? []),
  ];
  return fields.some((f) => {
    if (!f) return false;
    const lower = f.toLowerCase();
    return lower.includes("{filename}") || lower.includes("{serial}");
  });
}

function getSealPlacementAspectRatio(
  seal: SealTemplate,
  renderedWidth: number,
  renderedHeight: number,
): number {
  const physW = seal.config.physicalWidthMm;
  const physH = seal.config.physicalHeightMm;
  if (physW && physW > 0 && physH && physH > 0) {
    return physW / physH;
  }
  return renderedHeight > 0 ? renderedWidth / renderedHeight : 1;
}

function sealUsesPerPageDynamicContent(seal: SealTemplate): boolean {
  if (seal.type === "imported") return false;
  const fields = [
    seal.config.mainText,
    seal.config.subText,
    seal.config.code,
    seal.config.date,
    seal.config.disclaimerText,
    ...(seal.config.tableRows?.map((r) => r.value) ?? []),
  ];
  return fields.some((f) => Boolean(f && /\{(?:page|total)\}/i.test(f)));
}

export function advanceSealSerial(seal: SealTemplate, stepIndex: number): SealTemplate {
  if (!seal.config.autoIncrementSerial) return seal;
  const baseNum = seal.config.serialNumber ?? 1;
  const targetNum = baseNum + stepIndex;
  const mode = seal.config.serialMode ?? "numeric";
  const currentCode = seal.config.code ?? "";
  let nextCode: string;
  if (
    seal.config.serialPrefix !== undefined &&
    (!currentCode || mode === "alpha" || /^\D*\d+\D*$/.test(currentCode))
  ) {
    nextCode = formatSerialCode(
      seal.config.serialPrefix,
      targetNum,
      seal.config.serialDigits ?? 4,
      mode,
    );
  } else if (stepIndex === 0) {
    nextCode = currentCode || formatSerialCode(seal.config.serialPrefix ?? "NO. ", baseNum, seal.config.serialDigits ?? 4, mode);
  } else {
    let running =
      currentCode ||
      formatSerialCode(seal.config.serialPrefix ?? "NO. ", baseNum, seal.config.serialDigits ?? 4, mode);
    for (let k = 0; k < stepIndex; k++) {
      running = incrementCodeString(running);
    }
    nextCode = running;
  }
  return {
    ...seal,
    config: {
      ...seal.config,
      code: nextCode,
      serialNumber: targetNum,
    },
  };
}

export function resolveSealForBatchItem(
  seal: SealTemplate,
  stepIndex: number,
  now: Date,
  options: Pick<BatchStampOptions, "locale" | "approver" | "department" | "forceDate">,
  filename: string,
  override?: BatchFileOverride,
): { resolvedSeal: SealTemplate; serialLabel: string; statusLabel: string; fieldsSummary: string } {
  const stepped = advanceSealSerial(seal, stepIndex);
  const withSerialOverride: SealTemplate = override?.serialLabel?.trim()
    ? {
        ...stepped,
        config: {
          ...stepped.config,
          code: override.serialLabel.trim(),
        },
      }
    : stepped;

  const mergedLabelOverrides: Record<string, string> = {
    ...(override?.tableLabelOverrides ?? {}),
  };
  if (override?.status?.trim() && seal.config.tableRows) {
    const statusRow = seal.config.tableRows.find((r) => /status|action/i.test(r.label));
    const hasStatusOverride =
      statusRow &&
      Object.keys(mergedLabelOverrides).some(
        (k) => k.trim().toLowerCase() === statusRow.label.trim().toLowerCase(),
      );
    if (statusRow && !hasStatusOverride) {
      mergedLabelOverrides[statusRow.label] = override.status.trim();
    }
  }

  const resolvedSeal = resolveSealForStamping(withSerialOverride, now, options.locale ?? "en", {
    filename,
    approver: options.approver,
    department: options.department,
    status: override?.status,
    forceDate: options.forceDate,
    tableValueOverrides: override?.tableOverrides,
    tableLabelOverrides: Object.keys(mergedLabelOverrides).length > 0 ? mergedLabelOverrides : undefined,
    customVars: {
      ...(override?.customVars ?? {}),
      ...(override?.serialLabel?.trim() ? { serial: override.serialLabel.trim() } : {}),
      ...(override?.status?.trim() ? { status: override.status.trim() } : {}),
    },
  });

  const serialLabel = override?.serialLabel?.trim() || resolvedSeal.config.code || "";
  const statusRowVal =
    override?.status?.trim() ||
    resolvedSeal.config.tableRows?.find((r) => /status|action/i.test(r.label))?.value ||
    "";
  const fieldsSummary = (resolvedSeal.config.tableRows ?? [])
    .map((r) => `${r.label}=${r.value}`)
    .join("; ");

  return {
    resolvedSeal,
    serialLabel,
    statusLabel: statusRowVal,
    fieldsSummary,
  };
}

export type BatchFailureCode = "no_matching_pages" | "unreadable_or_encrypted" | "other";

export interface BatchFailedFile {
  name: string;
  reason: string;
  code?: BatchFailureCode;
}

export interface BatchStampZipResult {
  zipBlob: Blob;
  processedCount: number;
  skippedCrossPage: string[];
  failedFiles: BatchFailedFile[];
  /** Filenames that contained existing digital signatures (invalidated when rewritten). */
  signedFiles?: string[];
  nextBatesNumber?: number;
  nextSerialNumber?: number;
  auditRecords: BatchAuditRecord[];
  auditCsv: string;
}

function requirePlacements(placements: PdfStampPlacement[]) {
  if (!placements.length) {
    throw new BatchNoMatchingPagesError(
      translateBatchError("batch.noPages", "No matching pages. Check the page range."),
    );
  }
}

export function finalizeBatchAudit(entries: { name: string }[], records: BatchAuditRecord[]) {
  const names = dedupeEntryNames(entries.map(entry => entry.name));
  let index = 0;
  for (const record of records) {
    if (record.status === "failed") continue;
    entries[index].name = record.outputFilename = names[index];
    index++;
  }
  return buildBatchAuditCsv(records);
}

export async function batchStampPdfsToZip(
  files: File[],
  seal: SealTemplate,
  options: BatchStampOptions,
  onProgress?: (done: number, total: number, currentName: string) => void,
  signal?: AbortSignal,
): Promise<BatchStampZipResult> {
  const effectiveSignal = signal ?? options.signal;
  checkBatchSize(files.length);
  if (files.length === 0) {
    throw new Error(
      translateBatchError(
        "errors.selectAtLeastOnePdf",
        "Please select at least one PDF file",
      ),
    );
  }
  throwIfAborted(effectiveSignal, 0, files.length);

  const now = options.forceDate ?? new Date();
  const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const perFileDynamic = sealUsesPerFileDynamicContent(seal, options.fileOverrides);
  const sealId = seal.id ?? 1;

  let sharedSealDataUrl: string | null = null;
  let sharedSealImage: HTMLImageElement | null = null;
  let sharedAspectRatio = 1;
  let sharedMeta = { serialLabel: seal.config.code ?? "", statusLabel: "", fieldsSummary: "" };
  if (!perFileDynamic) {
    const resolved = resolveSealForBatchItem(seal, 0, now, options, "");
    sharedMeta = {
      serialLabel: resolved.serialLabel,
      statusLabel: resolved.statusLabel,
      fieldsSummary: resolved.fieldsSummary,
    };
    sharedSealDataUrl = await sealToDataUrl(resolved.resolvedSeal, { scale: 2 });
    sharedSealImage = await loadImageFromDataUrl(sharedSealDataUrl);
    sharedAspectRatio = getSealPlacementAspectRatio(
      seal,
      sharedSealImage.naturalWidth,
      sharedSealImage.naturalHeight,
    );
  }

  const entries: { name: string; data: Uint8Array }[] = [];
  const skippedCrossPage: string[] = [];
  const failedFiles: BatchFailedFile[] = [];
  const signedFiles: string[] = [];
  const auditRecords: BatchAuditRecord[] = [];
  let stampedCount = 0;
  let totalEntryBytes = 0;
  let nextBatesNumber = options.bates?.enabled ? options.bates.startNumber : 1;

  for (let i = 0; i < files.length; i++) {
    throwIfAborted(effectiveSignal, i, files.length);
    const file = files[i];
    const rawOverride = options.fileOverrides?.[i];
    const override: BatchFileOverride | undefined = rawOverride
      ? {
          ...rawOverride,
          serialLabel:
            rawOverride.serialLabel !== undefined
              ? rawOverride.serialLabel.trim()
              : (rawOverride.customVars
                  ? getCsvRowField(rawOverride.customVars, ["serial", "exhibit"])
                  : undefined),
          status:
            rawOverride.status?.trim() ||
            (rawOverride.customVars ? getCsvRowField(rawOverride.customVars, ["status"]) : undefined),
          customFilename:
            rawOverride.customFilename?.trim() ||
            (rawOverride.customVars
              ? getCsvRowField(rawOverride.customVars, ["output_filename", "output"])
              : undefined),
        }
      : undefined;
    onProgress?.(i, files.length, file.name);
    if (i > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      throwIfAborted(effectiveSignal, i, files.length);
    }

    let loadedPdf = false;
    try {
      let bytes: ArrayBuffer | null = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(bytes, { updateMetadata: false });
      if (!pdfDoc.catalog || pdfDoc.getPageCount() === 0) {
        throw new Error("Invalid PDF structure: missing catalog or pages");
      }
      loadedPdf = true;
      const hasDigitalSignature = detectPdfDigitalSignaturesFromDoc(pdfDoc);
      if (hasDigitalSignature) {
        signedFiles.push(file.name);
      }
      if (options.pageMode !== "crossPage") {
        // Release source ArrayBuffer immediately so 100+ file batches keep peak heap low.
        bytes = null;
      }
      const pageSizes = getVisualPageSizes(pdfDoc);

      const batesStartForDoc = options.bates?.enabled
        ? options.bates.resetPerFile
          ? options.bates.startNumber
          : nextBatesNumber
        : undefined;
      const batesPrefix = options.bates?.prefix ?? "";
      const batesDigits = Math.max(1, Math.min(12, Math.floor(options.bates?.digits || 4)));
      const batesStartLabel =
        batesStartForDoc !== undefined
          ? `${batesPrefix}${String(batesStartForDoc).padStart(batesDigits, "0")}`
          : undefined;
      const batesEndLabel =
        batesStartForDoc !== undefined && pageSizes.length > 0
          ? `${batesPrefix}${String(batesStartForDoc + pageSizes.length - 1).padStart(batesDigits, "0")}`
          : undefined;
      const batesRange =
        batesStartLabel && batesEndLabel
          ? batesStartLabel === batesEndLabel
            ? batesStartLabel
            : `${batesStartLabel} - ${batesEndLabel}`
          : "";

      // Validate crossPage single-page skip and target placements BEFORE rendering per-file dynamic seal PNG.
      if (options.pageMode === "crossPage" && pageSizes.length < 2) {
        skippedCrossPage.push(file.name);
        let outBytes: Uint8Array;
        if (options.bates?.enabled && batesStartForDoc !== undefined) {
          bytes = null;
          const after = await applyBatesNumbersToDocument(pdfDoc, {
            ...options.bates,
            startNumber: batesStartForDoc,
          });
          if (!options.bates.resetPerFile) nextBatesNumber = after;
          outBytes = await pdfDoc.save({ updateFieldAppearances: false });
        } else {
          outBytes = new Uint8Array(bytes!);
          bytes = null;
        }
        totalEntryBytes += outBytes.byteLength;
        if (totalEntryBytes > MAX_ZIP_OUTPUT_BYTES) {
          throw new BatchFatalError(
            translateBatchError(
              "batch.outputTooLarge",
              "Estimated ZIP output exceeds the 1 GB browser memory limit. Reduce the number of files/rows or PDF size.",
            ),
          );
        }
        const meta = perFileDynamic
          ? resolveSealForBatchItem(seal, stampedCount, now, options, file.name, override)
          : sharedMeta;
        const safeOriginalStem =
          sanitizeFilenameStem(file.name.replace(/\.pdf$/i, "")) || "document";
        const outName = `original-${safeOriginalStem}.pdf`;
        entries.push({ name: outName, data: outBytes });
        auditRecords.push({
          timestamp: new Date().toISOString(),
          originalFilename: file.name,
          outputFilename: outName,
          pageCount: pageSizes.length,
          sealName: seal.name,
          serialLabel: meta.serialLabel,
          batesRange,
          fieldsSummary: meta.fieldsSummary,
          sha256: await computeSha256Hex(outBytes),
          status: "skipped",
        });
        continue;
      }

      // Release remaining source buffer for crossPage multi-page PDFs before rendering/stamping.
      bytes = null;

      if (options.pageMode !== "crossPage") {
        requirePlacements(computeBatchPlacements(pageSizes, 1, options, sealId));
      }

      let fileSealDataUrl = sharedSealDataUrl;
      let fileSealImage = sharedSealImage;
      let fileAspectRatio = sharedAspectRatio;
      let serialLabel = sharedMeta.serialLabel;
      let statusLabel = sharedMeta.statusLabel;
      let fieldsSummary = sharedMeta.fieldsSummary;

      if (perFileDynamic) {
        const itemResolved = resolveSealForBatchItem(
          seal,
          stampedCount,
          now,
          options,
          file.name,
          override,
        );
        serialLabel = itemResolved.serialLabel;
        statusLabel = itemResolved.statusLabel;
        fieldsSummary = itemResolved.fieldsSummary;
        fileSealDataUrl = await sealToDataUrl(itemResolved.resolvedSeal, { scale: 2 });
        fileSealImage = await loadImageFromDataUrl(fileSealDataUrl);
        fileAspectRatio = getSealPlacementAspectRatio(
          seal,
          fileSealImage.naturalWidth,
          fileSealImage.naturalHeight,
        );
      }
      const sealDataMap = new Map<number, string>([[sealId, fileSealDataUrl!]]);

      let placements: PdfStampPlacement[];
      if (options.pageMode === "crossPage") {
        const crossTargetWidthPt =
          options.sizeMode === "fixed" && options.sealWidth > 0
            ? options.sealWidth
            : seal.config.physicalWidthMm && seal.config.physicalWidthMm > 0
              ? seal.config.physicalWidthMm * (72 / 25.4)
              : undefined;
        const crossTargetHeightPt =
          options.sizeMode === "fixed" && options.sealWidth > 0
            ? fileAspectRatio > 0
              ? options.sealWidth / fileAspectRatio
              : undefined
            : seal.config.physicalHeightMm && seal.config.physicalHeightMm > 0
              ? seal.config.physicalHeightMm * (72 / 25.4)
              : undefined;
        placements = createCrossPageSealPlacements(
          fileSealImage!,
          { width: fileSealImage!.naturalWidth, height: fileSealImage!.naturalHeight },
          pageSizes,
          sealId,
          options.opacity,
          crossTargetWidthPt,
          crossTargetHeightPt,
        );
      } else {
        placements = computeBatchPlacements(pageSizes, fileAspectRatio, options, sealId);
        if (sealUsesPerPageDynamicContent(seal)) {
          const baseItem = perFileDynamic
            ? resolveSealForBatchItem(seal, stampedCount, now, options, file.name, override).resolvedSeal
            : seal;
          const totalDocPages = pageSizes.length;
          const perPageRendered: PdfStampPlacement[] = [];
          for (const pl of placements) {
            const pageResolved = resolveSealForStamping(
              baseItem,
              now,
              options.locale ?? "en",
              {
                filename: file.name,
                approver: options.approver,
                department: options.department,
                status: override?.status,
                forceDate: options.forceDate,
                page: pl.pageIndex + 1,
                totalPages: totalDocPages,
                tableValueOverrides: override?.tableOverrides,
                tableLabelOverrides: override?.tableLabelOverrides,
                customVars: override?.customVars,
              },
            );
            const pageImg = await sealToDataUrl(pageResolved, { scale: 2 });
            perPageRendered.push({ ...pl, imageUrl: pageImg });
          }
          placements = perPageRendered;
        }
      }

      requirePlacements(placements);
      const batesForDoc =
        options.bates?.enabled && batesStartForDoc !== undefined
          ? { ...options.bates, startNumber: batesStartForDoc }
          : undefined;
      const stampedBytes = await stampPdfDocument(pdfDoc, placements, sealDataMap, {
        flatten: options.flatten ?? true,
        bates: batesForDoc,
      });

      totalEntryBytes += stampedBytes.byteLength;
      if (totalEntryBytes > MAX_ZIP_OUTPUT_BYTES) {
        throw new BatchFatalError(
          translateBatchError(
            "batch.outputTooLarge",
            "Estimated ZIP output exceeds the 1 GB browser memory limit. Reduce the number of files/rows or PDF size.",
          ),
        );
      }

      if (batesForDoc && !options.bates?.resetPerFile) {
        nextBatesNumber = batesStartForDoc! + pageSizes.length;
      }

      const outName = override?.customFilename?.trim()
        ? formatBatchOutputFilename(override.customFilename.trim(), {
            filename: file.name,
            date: dateStamp,
            index: stampedCount + 1,
            batesStart: batesStartLabel,
            batesEnd: batesEndLabel,
            serial: serialLabel,
            status: statusLabel,
            customVars: override.customVars,
          })
        : formatBatchOutputFilename(options.renamePattern, {
            filename: file.name,
            date: dateStamp,
            index: stampedCount + 1,
            batesStart: batesStartLabel,
            batesEnd: batesEndLabel,
            serial: serialLabel,
            status: statusLabel,
            customVars: override?.customVars,
          });
      entries.push({ name: outName, data: stampedBytes });
      if (options.includeAuditCsv !== false) {
        auditRecords.push({
          timestamp: new Date().toISOString(),
          originalFilename: file.name,
          outputFilename: outName,
          pageCount: pageSizes.length,
          sealName: seal.name,
          serialLabel,
          batesRange,
          fieldsSummary,
          sha256: await computeSha256Hex(stampedBytes),
          status: "stamped",
        });
      }
      stampedCount += 1;
    } catch (error) {
      if (isFatalBatchError(error, effectiveSignal)) {
        throw error;
      }
      const reason = error instanceof Error ? error.message : String(error);
      const code: BatchFailureCode =
        error instanceof BatchNoMatchingPagesError
          ? "no_matching_pages"
          : !loadedPdf
            ? "unreadable_or_encrypted"
            : "other";
      failedFiles.push({ name: file.name, reason, code });
      if (options.includeAuditCsv !== false) {
        auditRecords.push({
          timestamp: new Date().toISOString(),
          originalFilename: file.name,
          outputFilename: "",
          pageCount: 0,
          sealName: seal.name,
          serialLabel: override?.serialLabel ?? "",
          batesRange: "",
          fieldsSummary: "",
          sha256: "",
          status: "failed",
          error: reason,
        });
      }
    }
  }

  throwIfAborted(effectiveSignal, files.length, files.length);

  if (entries.length === 0) {
    const firstReason = failedFiles[0]?.reason;
    throw new Error(
      firstReason || translateBatchError("batch.failed", "Batch stamping failed"),
    );
  }

  const includeAuditCsv = options.includeAuditCsv !== false;
  const auditCsv = includeAuditCsv ? finalizeBatchAudit(entries, auditRecords) : "";
  if (includeAuditCsv) {
    entries.push({
      name: "audit-log.csv",
      data: new TextEncoder().encode(auditCsv),
    });
  }

  onProgress?.(files.length, files.length, "");
  return {
    zipBlob: createZipBlob(entries),
    processedCount: stampedCount,
    skippedCrossPage,
    failedFiles,
    signedFiles,
    nextBatesNumber: options.bates?.enabled && !options.bates.resetPerFile ? nextBatesNumber : undefined,
    nextSerialNumber: seal.config.autoIncrementSerial
      ? (seal.config.serialNumber ?? 1) + stampedCount
      : undefined,
    auditRecords: includeAuditCsv ? auditRecords : [],
    auditCsv,
  };
}

/**
 * 1 PDF × N CSV rows personalized distribution mode:
 * Generates N individualized stamped copies of a single confidential PDF (one per CSV row),
 * mapping CSV columns into stamp `{column}` tokens and matching table rows, plus `audit-log.csv`.
 */
export async function batchStampSinglePdfFromCsvToZip(
  sourceFile: File,
  csvRows: readonly Record<string, string>[],
  seal: SealTemplate,
  options: BatchStampOptions,
  onProgress?: (done: number, total: number, currentName: string) => void,
  signal?: AbortSignal,
): Promise<BatchStampZipResult> {
  const effectiveSignal = signal ?? options.signal;
  checkBatchSize(csvRows.length);
  if (csvRows.length === 0) {
    throw new Error(translateBatchError("batch.csvEmpty", "CSV contains no data rows"));
  }
  if (options.pageMode === "crossPage") {
    throw new Error(
      translateBatchError(
        "batch.crossPageNotSupportedCsv",
        "Cross-page stamp mode is not supported in CSV distribution mode",
      ),
    );
  }
  throwIfAborted(effectiveSignal, 0, csvRows.length);

  const sourceBytes = new Uint8Array(await sourceFile.arrayBuffer());
  if (sourceBytes.byteLength * csvRows.length > MAX_ZIP_OUTPUT_BYTES) {
    throw new BatchFatalError(
      translateBatchError(
        "batch.outputTooLarge",
        "Estimated ZIP output exceeds the 1 GB browser memory limit. Reduce the number of files/rows or PDF size.",
      ),
    );
  }

  const now = options.forceDate ?? new Date();
  const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const sealId = seal.id ?? 1;

  // Validate PDF and target page placements ONCE before looping so broken PDFs or empty page ranges fail immediately.
  const probeDoc = await PDFDocument.load(sourceBytes, { updateMetadata: false });
  const sourceHasDigitalSignature = detectPdfDigitalSignaturesFromDoc(probeDoc);
  const sourcePageSizes = getVisualPageSizes(probeDoc);
  requirePlacements(computeBatchPlacements(sourcePageSizes, 1, options, sealId));

  const entries: { name: string; data: Uint8Array }[] = [];
  const failedFiles: BatchFailedFile[] = [];
  const signedFiles = sourceHasDigitalSignature ? [sourceFile.name] : [];
  const auditRecords: BatchAuditRecord[] = [];
  let stampedCount = 0;
  let totalEntryBytes = 0;
  let nextBatesNumber = options.bates?.enabled ? options.bates.startNumber : 1;

  for (let i = 0; i < csvRows.length; i++) {
    throwIfAborted(effectiveSignal, i, csvRows.length);
    const rowData = csvRows[i];
    const firstVal = Object.values(rowData).find((v) => v.trim())?.trim() ?? `copy-${i + 1}`;
    onProgress?.(i, csvRows.length, firstVal);
    if (i > 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      throwIfAborted(effectiveSignal, i, csvRows.length);
    }

    try {
      const pdfDoc = await PDFDocument.load(sourceBytes, { updateMetadata: false });
      const pageSizes = getVisualPageSizes(pdfDoc);

      const override: BatchFileOverride = {
        tableLabelOverrides: rowData,
        customVars: rowData,
        serialLabel: getCsvRowField(rowData, ["serial", "exhibit"]),
        status: getCsvRowField(rowData, ["status"]),
        customFilename: getCsvRowField(rowData, ["output_filename", "output"]),
      };
      const itemResolved = resolveSealForBatchItem(
        seal,
        stampedCount,
        now,
        options,
        sourceFile.name,
        override,
      );
      const sealDataUrl = await sealToDataUrl(itemResolved.resolvedSeal, { scale: 2 });
      const sealImage = await loadImageFromDataUrl(sealDataUrl);
      const aspectRatio = getSealPlacementAspectRatio(
        seal,
        sealImage.naturalWidth,
        sealImage.naturalHeight,
      );
      const sealDataMap = new Map<number, string>([[sealId, sealDataUrl]]);

      const batesStartForDoc = options.bates?.enabled
        ? options.bates.resetPerFile
          ? options.bates.startNumber
          : nextBatesNumber
        : undefined;
      const batesPrefix = options.bates?.prefix ?? "";
      const batesDigits = Math.max(1, Math.min(12, Math.floor(options.bates?.digits || 4)));
      const batesStartLabel =
        batesStartForDoc !== undefined
          ? `${batesPrefix}${String(batesStartForDoc).padStart(batesDigits, "0")}`
          : undefined;
      const batesEndLabel =
        batesStartForDoc !== undefined && pageSizes.length > 0
          ? `${batesPrefix}${String(batesStartForDoc + pageSizes.length - 1).padStart(batesDigits, "0")}`
          : undefined;
      const batesRange =
        batesStartLabel && batesEndLabel
          ? batesStartLabel === batesEndLabel
            ? batesStartLabel
            : `${batesStartLabel} - ${batesEndLabel}`
          : "";

      const placements = computeBatchPlacements(pageSizes, aspectRatio, options, sealId);
      requirePlacements(placements);
      const batesForDoc =
        options.bates?.enabled && batesStartForDoc !== undefined
          ? { ...options.bates, startNumber: batesStartForDoc }
          : undefined;
      const stampedBytes = await stampPdfDocument(pdfDoc, placements, sealDataMap, {
        flatten: options.flatten ?? true,
        bates: batesForDoc,
      });

      totalEntryBytes += stampedBytes.byteLength;
      if (totalEntryBytes > MAX_ZIP_OUTPUT_BYTES) {
        throw new BatchFatalError(
          translateBatchError(
            "batch.outputTooLarge",
            "Estimated ZIP output exceeds the 1 GB browser memory limit. Reduce the number of files/rows or PDF size.",
          ),
        );
      }

      if (batesForDoc && !options.bates?.resetPerFile) {
        nextBatesNumber = batesStartForDoc! + pageSizes.length;
      }

      const outName = resolveCsvDistOutputFilename(options.renamePattern, {
        filename: sourceFile.name,
        date: dateStamp,
        index: stampedCount + 1,
        rowData,
        batesStart: batesStartLabel,
        batesEnd: batesEndLabel,
        serial: itemResolved.serialLabel,
        status: itemResolved.statusLabel,
      });

      entries.push({ name: outName, data: stampedBytes });
      if (options.includeAuditCsv !== false) {
        auditRecords.push({
          timestamp: new Date().toISOString(),
          originalFilename: sourceFile.name,
          outputFilename: outName,
          pageCount: pageSizes.length,
          sealName: seal.name,
          serialLabel: itemResolved.serialLabel || firstVal,
          batesRange,
          fieldsSummary:
            itemResolved.fieldsSummary ||
            Object.entries(rowData)
              .map(([k, v]) => `${k}=${v}`)
              .join("; "),
          sha256: await computeSha256Hex(stampedBytes),
          status: "stamped",
        });
      }
      stampedCount += 1;
    } catch (error) {
      if (isFatalBatchError(error, effectiveSignal)) {
        throw error;
      }
      const reason = error instanceof Error ? error.message : String(error);
      const code: BatchFailureCode =
        error instanceof BatchNoMatchingPagesError ? "no_matching_pages" : "other";
      failedFiles.push({ name: firstVal, reason, code });
      if (options.includeAuditCsv !== false) {
        auditRecords.push({
          timestamp: new Date().toISOString(),
          originalFilename: sourceFile.name,
          outputFilename: "",
          pageCount: 0,
          sealName: seal.name,
          serialLabel: firstVal,
          batesRange: "",
          fieldsSummary: "",
          sha256: "",
          status: "failed",
          error: reason,
        });
      }
    }
  }

  throwIfAborted(effectiveSignal, csvRows.length, csvRows.length);

  if (entries.length === 0) {
    throw new Error(
      failedFiles[0]?.reason ||
        translateBatchError("batch.csvFailed", "CSV distribution stamping failed"),
    );
  }

  const includeAuditCsv = options.includeAuditCsv !== false;
  const auditCsv = includeAuditCsv ? finalizeBatchAudit(entries, auditRecords) : "";
  if (includeAuditCsv) {
    entries.push({
      name: "audit-log.csv",
      data: new TextEncoder().encode(auditCsv),
    });
  }

  onProgress?.(csvRows.length, csvRows.length, "");
  return {
    zipBlob: createZipBlob(entries),
    processedCount: stampedCount,
    skippedCrossPage: [],
    failedFiles,
    signedFiles,
    nextBatesNumber: options.bates?.enabled && !options.bates.resetPerFile ? nextBatesNumber : undefined,
    nextSerialNumber: seal.config.autoIncrementSerial
      ? (seal.config.serialNumber ?? 1) + stampedCount
      : undefined,
    auditRecords: includeAuditCsv ? auditRecords : [],
    auditCsv,
  };
}
