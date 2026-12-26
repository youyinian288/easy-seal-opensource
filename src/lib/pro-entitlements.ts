import type { PdfExportMode } from "@/types";

// Open-source edition: all export resolutions, PDF modes, and local libraries are unlocked.
export const FREE_MAX_SAVED_SEALS = Number.MAX_SAFE_INTEGER;
export const FREE_BATCH_LIMIT = Number.MAX_SAFE_INTEGER;
export const FREE_MAX_PNG_DPI = 1200;

export const EXPORT_DPI_OPTIONS = [150, 300, 600, 1200] as const;
export type ExportDpiOption = (typeof EXPORT_DPI_OPTIONS)[number];

export type ProGateReason =
  | "vectorExport"
  | "highDpi"
  | "crossPageSeal"
  | "sealLimit"
  | "batchLimit"
  | "cloudSync"
  | "bates"
  | "balloon"
  | "flatten"
  | "auditCsv"
  | "csvBatch";

export function normalizeProGateReason(_reason: unknown): ProGateReason | null {
  return null;
}

export function isProExportDpi(_dpi: number): boolean {
  return false;
}

export function isProPdfExportMode(_mode: PdfExportMode): boolean {
  return false;
}

export function isSavedSealLimitReached(
  _existingCount: number,
  _hasPro: boolean,
  _addingCount = 1,
): boolean {
  return false;
}

export function hasVerifiedProSession(
  _session?: unknown,
  _sessionVerified?: boolean,
): boolean {
  return true;
}
