import type { BatesPosition, SealConfig, SealShape, SealTemplate, TextConfig } from "@/types";
import type { BatchPageMode } from "@/lib/batch-pdf";
import type { BatchWorkflowProfile, CoordinatePreset } from "@/store/useSettingStore";

export const EASYSEAL_PACK_FORMAT = "easy-seal-pack";
export const EASYSEAL_PACK_VERSION = 1;

const MIN_SEAL_DIMENSION = 16;
const MAX_SEAL_DIMENSION = 4096;
const MAX_IMAGE_DATA_URL_LENGTH = 10 * 1024 * 1024;
const SAFE_IMAGE_DATA_URL_PREFIX_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i;
const BASE64_BODY_RE = /^[A-Za-z0-9+/=\r\n\s]+$/;
const SAFE_HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const SAFE_RGB_COLOR_RE =
  /^rgba?\(\s*(?:\d{1,3}%?\s*,\s*){2}\d{1,3}%?(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i;

const DEFAULT_MAIN_TEXT_CONFIG: TextConfig = {
  fontFamily: "SimHei",
  fontSize: 32,
  offsetY: 0,
};

const DEFAULT_SUB_TEXT_CONFIG: TextConfig = {
  fontFamily: "SimHei",
  fontSize: 22,
  offsetY: 0,
};

const DEFAULT_AUX_TEXT_CONFIG: TextConfig = {
  fontFamily: "Arial",
  fontSize: 16,
  offsetY: 0,
};

const VALID_PAGE_MODES = new Set<BatchPageMode>([
  "last",
  "first",
  "all",
  "odd",
  "even",
  "range",
  "crossPage",
]);

const VALID_BATES_POSITIONS = new Set<BatesPosition>([
  "bottomRight",
  "bottomLeft",
  "topRight",
  "topLeft",
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function isSafeImageDataUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_IMAGE_DATA_URL_LENGTH) {
    return false;
  }
  const prefixMatch = SAFE_IMAGE_DATA_URL_PREFIX_RE.exec(trimmed);
  if (!prefixMatch) return false;
  const payload = trimmed.slice(prefixMatch[0].length).trim();
  if (payload.length === 0) return false;
  return BASE64_BODY_RE.test(payload);
}

export function sanitizeSealColor(value: unknown, fallback = "#d32f2f"): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (SAFE_HEX_COLOR_RE.test(trimmed) || SAFE_RGB_COLOR_RE.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function sanitizeTextConfig(raw: unknown, fallback: TextConfig): TextConfig {
  if (!isPlainObject(raw)) {
    return { ...fallback };
  }
  const sanitized: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    sanitized[key] = val;
  }
  if ("color" in sanitized) {
    const safeTextColor = sanitizeSealColor(raw.color, "");
    if (safeTextColor) {
      sanitized.color = safeTextColor;
    } else {
      delete sanitized.color;
    }
  }
  return {
    ...(sanitized as Partial<TextConfig>),
    fontFamily:
      typeof raw.fontFamily === "string" && raw.fontFamily.trim()
        ? raw.fontFamily
        : fallback.fontFamily,
    fontSize:
      typeof raw.fontSize === "number" && Number.isFinite(raw.fontSize) && raw.fontSize > 0
        ? Math.min(512, Math.max(4, raw.fontSize))
        : fallback.fontSize,
    offsetY:
      typeof raw.offsetY === "number" && Number.isFinite(raw.offsetY)
        ? raw.offsetY
        : fallback.offsetY,
  };
}

function sanitizeTableRows(raw: unknown): SealConfig["tableRows"] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows: NonNullable<SealConfig["tableRows"]> = [];
  for (const item of raw) {
    if (!isPlainObject(item)) continue;
    const label = typeof item.label === "string" ? item.label : "";
    const value = typeof item.value === "string" ? item.value : "";
    const row: NonNullable<SealConfig["tableRows"]>[number] = { label, value };
    if (Array.isArray(item.options)) {
      const options = item.options
        .filter((opt): opt is string => typeof opt === "string")
        .map((opt) => opt.trim())
        .filter(Boolean);
      if (options.length > 0) {
        row.options = options;
      }
    }
    rows.push(row);
  }
  return rows.length > 0 ? rows : undefined;
}

export function sanitizeSealConfig(raw: unknown): SealConfig | null {
  if (!isPlainObject(raw)) return null;
  if (
    typeof raw.width !== "number" ||
    !Number.isFinite(raw.width) ||
    raw.width <= 0 ||
    typeof raw.height !== "number" ||
    !Number.isFinite(raw.height) ||
    raw.height <= 0
  ) {
    return null;
  }

  const next: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    next[key] = val;
  }

  next.width = Math.min(MAX_SEAL_DIMENSION, Math.max(MIN_SEAL_DIMENSION, raw.width));
  next.height = Math.min(MAX_SEAL_DIMENSION, Math.max(MIN_SEAL_DIMENSION, raw.height));

  const color = sanitizeSealColor(raw.color, "#d32f2f");
  next.color = color;
  next.borderColor = sanitizeSealColor(raw.borderColor, color);
  next.borderWidth =
    typeof raw.borderWidth === "number" && Number.isFinite(raw.borderWidth) && raw.borderWidth >= 0
      ? Math.min(200, raw.borderWidth)
      : 8;
  next.centerIconSize =
    typeof raw.centerIconSize === "number" &&
    Number.isFinite(raw.centerIconSize) &&
    raw.centerIconSize >= 0
      ? Math.min(1024, raw.centerIconSize)
      : 60;

  next.mainText = typeof raw.mainText === "string" ? raw.mainText : "";
  next.subText = typeof raw.subText === "string" ? raw.subText : "";
  next.mainTextConfig = sanitizeTextConfig(raw.mainTextConfig, DEFAULT_MAIN_TEXT_CONFIG);
  next.subTextConfig = sanitizeTextConfig(raw.subTextConfig, DEFAULT_SUB_TEXT_CONFIG);

  if (raw.code !== undefined && typeof raw.code !== "string") {
    delete next.code;
  }
  if (raw.date !== undefined && typeof raw.date !== "string") {
    delete next.date;
  }
  if (raw.codeConfig !== undefined) {
    if (isPlainObject(raw.codeConfig)) {
      next.codeConfig = sanitizeTextConfig(raw.codeConfig, DEFAULT_AUX_TEXT_CONFIG);
    } else {
      delete next.codeConfig;
    }
  }
  if (raw.dateConfig !== undefined) {
    if (isPlainObject(raw.dateConfig)) {
      next.dateConfig = sanitizeTextConfig(raw.dateConfig, DEFAULT_AUX_TEXT_CONFIG);
    } else {
      delete next.dateConfig;
    }
  }

  if (raw.importedImage !== undefined) {
    if (isSafeImageDataUrl(raw.importedImage)) {
      next.importedImage = raw.importedImage.trim();
    } else {
      delete next.importedImage;
    }
  }

  if (raw.customIcon !== undefined) {
    if (isSafeImageDataUrl(raw.customIcon)) {
      next.customIcon = raw.customIcon.trim();
    } else {
      delete next.customIcon;
      if (next.centerIcon === "custom") {
        next.centerIcon = "none";
      }
    }
  }

  if (raw.leftLogo !== undefined) {
    if (isSafeImageDataUrl(raw.leftLogo)) {
      next.leftLogo = raw.leftLogo.trim();
    } else {
      delete next.leftLogo;
    }
  }

  if (raw.tableRows !== undefined) {
    const safeRows = sanitizeTableRows(raw.tableRows);
    if (safeRows) {
      next.tableRows = safeRows;
    } else {
      delete next.tableRows;
    }
  }

  return next as unknown as SealConfig;
}

export interface EasySealPackSeal {
  name: string;
  nameKey?: string;
  group?: string;
  type: SealShape;
  config: SealTemplate["config"];
}

export interface EasySealPackV1 {
  format: typeof EASYSEAL_PACK_FORMAT;
  version: typeof EASYSEAL_PACK_VERSION;
  exportedAt: string;
  packName?: string;
  seals: EasySealPackSeal[];
  coordinatePresets?: CoordinatePreset[];
  batchWorkflows?: BatchWorkflowProfile[];
}

const VALID_SHAPES = new Set<SealShape>([
  "imported",
  "circle",
  "oval",
  "square",
  "rectangle",
  "triangle",
  "custom",
]);

const VALID_CORNERS = new Set<CoordinatePreset["corner"]>([
  "bottomRight",
  "bottomLeft",
  "topRight",
  "topLeft",
  "center",
]);

export function buildSealPack(
  seals: readonly SealTemplate[],
  options: {
    packName?: string;
    coordinatePresets?: readonly CoordinatePreset[];
    batchWorkflows?: readonly BatchWorkflowProfile[];
  } = {},
): EasySealPackV1 {
  return {
    format: EASYSEAL_PACK_FORMAT,
    version: EASYSEAL_PACK_VERSION,
    exportedAt: new Date().toISOString(),
    ...(options.packName?.trim() ? { packName: options.packName.trim() } : {}),
    seals: seals.map((seal) => ({
      name: seal.name,
      ...(seal.nameKey ? { nameKey: seal.nameKey } : {}),
      ...(seal.group?.trim() ? { group: seal.group.trim() } : {}),
      type: seal.type,
      config: seal.config,
    })),
    ...(options.coordinatePresets && options.coordinatePresets.length > 0
      ? { coordinatePresets: [...options.coordinatePresets] }
      : {}),
    ...(options.batchWorkflows && options.batchWorkflows.length > 0
      ? { batchWorkflows: [...options.batchWorkflows] }
      : {}),
  };
}

export function serializeSealPack(pack: EasySealPackV1): string {
  return JSON.stringify(pack, null, 2);
}

export function parseSealPack(raw: string): {
  seals: EasySealPackSeal[];
  coordinatePresets: CoordinatePreset[];
  batchWorkflows: BatchWorkflowProfile[];
  packName?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Invalid .easyseal JSON file");
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid .easyseal file structure");
  }

  const record = parsed as Record<string, unknown>;
  if (record.format !== EASYSEAL_PACK_FORMAT || record.version !== EASYSEAL_PACK_VERSION) {
    throw new Error("Unsupported .easyseal pack format or version");
  }
  if (!Array.isArray(record.seals)) {
    throw new Error("Invalid .easyseal pack: missing seals array");
  }

  const seals: EasySealPackSeal[] = [];
  for (const item of record.seals) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    const type = s.type as SealShape;
    if (!VALID_SHAPES.has(type)) continue;
    if (typeof s.name !== "string" || !s.name.trim()) continue;
    const sanitizedConfig = sanitizeSealConfig(s.config);
    if (!sanitizedConfig) continue;
    seals.push({
      name: s.name.trim(),
      ...(typeof s.nameKey === "string" && s.nameKey ? { nameKey: s.nameKey } : {}),
      ...(typeof s.group === "string" && s.group.trim() ? { group: s.group.trim() } : {}),
      type,
      config: sanitizedConfig,
    });
  }

  const coordinatePresets: CoordinatePreset[] = [];
  if (Array.isArray(record.coordinatePresets)) {
    for (const item of record.coordinatePresets) {
      if (!item || typeof item !== "object") continue;
      const p = item as Record<string, unknown>;
      const corner = p.corner as CoordinatePreset["corner"];
      if (
        typeof p.name === "string" &&
        p.name.trim() &&
        VALID_CORNERS.has(corner) &&
        typeof p.offsetXMm === "number" &&
        Number.isFinite(p.offsetXMm) &&
        typeof p.offsetYMm === "number" &&
        Number.isFinite(p.offsetYMm)
      ) {
        coordinatePresets.push({
          id: typeof p.id === "string" && p.id ? p.id : crypto.randomUUID(),
          name: p.name.trim(),
          corner,
          offsetXMm: Math.max(0, p.offsetXMm),
          offsetYMm: Math.max(0, p.offsetYMm),
          ...(typeof p.widthMm === "number" && Number.isFinite(p.widthMm) && p.widthMm > 0
            ? { widthMm: p.widthMm }
            : {}),
        });
      }
    }
  }

  const batchWorkflows: BatchWorkflowProfile[] = [];
  if (Array.isArray(record.batchWorkflows)) {
    for (const item of record.batchWorkflows) {
      if (!item || typeof item !== "object") continue;
      const w = item as Record<string, unknown>;
      if (typeof w.name === "string" && w.name.trim()) {
        const rawPageMode = w.pageMode as BatchPageMode;
        const pageMode: BatchPageMode = VALID_PAGE_MODES.has(rawPageMode) ? rawPageMode : "last";
        const rawBatesPos = w.batesPosition as BatesPosition;
        const batesPosition: BatesPosition = VALID_BATES_POSITIONS.has(rawBatesPos)
          ? rawBatesPos
          : "bottomRight";
        batchWorkflows.push({
          id: typeof w.id === "string" && w.id ? w.id : crypto.randomUUID(),
          name: w.name.trim(),
          pageMode,
          ...(typeof w.pageRange === "string" ? { pageRange: w.pageRange } : {}),
          positionPreset: VALID_CORNERS.has(w.positionPreset as CoordinatePreset["corner"])
            ? (w.positionPreset as CoordinatePreset["corner"])
            : "bottomRight",
          ...(typeof w.coordinatePresetId === "string" ? { coordinatePresetId: w.coordinatePresetId } : {}),
          sizeMode: w.sizeMode === "percentWidth" ? "percentWidth" : "fixed",
          sealWidth:
            typeof w.sealWidth === "number" && Number.isFinite(w.sealWidth) && w.sealWidth > 0
              ? w.sealWidth
              : 120,
          ...(typeof w.sealWidthPercent === "number" &&
          Number.isFinite(w.sealWidthPercent) &&
          w.sealWidthPercent > 0
            ? { sealWidthPercent: w.sealWidthPercent }
            : {}),
          margin:
            typeof w.margin === "number" && Number.isFinite(w.margin) ? Math.max(0, w.margin) : 40,
          opacity:
            typeof w.opacity === "number" && Number.isFinite(w.opacity)
              ? Math.min(1, Math.max(0.1, w.opacity))
              : 1,
          flatten: w.flatten !== false,
          renamePattern: typeof w.renamePattern === "string" && w.renamePattern ? w.renamePattern : "stamped-{filename}",
          batesEnabled: Boolean(w.batesEnabled),
          batesPrefix: typeof w.batesPrefix === "string" ? w.batesPrefix : "EXH-",
          batesDigits:
            typeof w.batesDigits === "number" && Number.isFinite(w.batesDigits)
              ? Math.max(1, Math.min(10, Math.floor(w.batesDigits)))
              : 4,
          batesPosition,
          batesResetPerFile: Boolean(w.batesResetPerFile),
          includeAuditCsv: w.includeAuditCsv !== false,
        });
      }
    }
  }

  if (seals.length === 0 && coordinatePresets.length === 0 && batchWorkflows.length === 0) {
    throw new Error("No valid seals or coordinate presets found in pack");
  }

  return {
    seals,
    coordinatePresets,
    batchWorkflows,
    ...(typeof record.packName === "string" && record.packName.trim()
      ? { packName: record.packName.trim() }
      : {}),
  };
}
