import type { LanguageCode } from "@/store/useSettingStore";
import type { SealTableRow } from "@/types/seal";

export const MAX_PRESET_LENGTH = 8192;

const SUPPORTED_LOCALES: readonly LanguageCode[] = [
  "zh-CN",
  "zh-TW",
  "ja",
  "ko",
  "en",
  "de",
  "fr",
];

const SUPPORTED_SHAPES = [
  "circle",
  "oval",
  "square",
  "rectangle",
  "triangle",
] as const;

export type PresetSealShape = (typeof SUPPORTED_SHAPES)[number];

export interface SealPresetInput {
  locale?: LanguageCode;
  templateId?: number;
  shape?: PresetSealShape;
  name?: string;
  mainText?: string;
  innerRingText?: string;
  subText?: string;
  code?: string;
  date?: string;
  color?: string;
  borderColor?: string;
  fontFamily?: string;
  centerIcon?: "star" | "none" | "crown" | "shieldCheck" | "globe" | "gear" | "scale";
  carvingStyle?: "yang" | "yin";
  frameStyle?: "single" | "outerBorder" | "grid";
  distressed?: boolean;
  outlineText?: boolean;
  width?: number;
  height?: number;
  borderWidth?: number;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
  lockPhysicalSize?: boolean;
  doubleOuterRing?: boolean;
  innerRing?: boolean;
  outerRingStyle?:
    | "solid"
    | "serrated"
    | "scalloped"
    | "serratedBand"
    | "starRing"
    | "octagon"
    | "hexagon"
    | "diamond"
    | "shield";
  bannerStyle?: "none" | "horizontal" | "tilted";
  bannerVariant?: "doubleLine" | "solidFill" | "borderless";
  bannerAngle?: number;
  outerRingTeeth?: number;
  innerRingRatio?: number;
  innerRingStyle?: "solid" | "double";
  ringSeparators?: "none" | "stars" | "dots";
  mainFontSize?: number;
  subFontSize?: number;
  codeFontSize?: number;
  dateFontSize?: number;
  mainInset?: number;
  codeInset?: number;
  tableRows?: SealTableRow[];
}

export function isSupportedPresetLocale(value: unknown): value is LanguageCode {
  return typeof value === "string" && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

function isSupportedShape(value: unknown): value is PresetSealShape {
  return typeof value === "string" && (SUPPORTED_SHAPES as readonly string[]).includes(value);
}

function clampNumber(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return Math.min(max, Math.max(min, value));
}

function sanitizeColor(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function sanitizeTableRows(value: unknown): SealTableRow[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const rows: SealTableRow[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    if (typeof record.label === "string" && typeof record.value === "string") {
      rows.push({
        label: record.label.slice(0, 80),
        value: record.value.slice(0, 80),
      });
    }
    if (rows.length >= 12) break;
  }
  return rows.length > 0 ? rows : undefined;
}

export function sanitizePreset(raw: Record<string, unknown>): SealPresetInput {
  const clean: SealPresetInput = {};
  if (isSupportedPresetLocale(raw.locale)) clean.locale = raw.locale;
  if (typeof raw.templateId === "number" && Number.isInteger(raw.templateId) && raw.templateId >= 0) {
    clean.templateId = raw.templateId;
  }
  if (isSupportedShape(raw.shape)) clean.shape = raw.shape;
  if (typeof raw.name === "string" && raw.name.trim()) clean.name = raw.name.slice(0, 120);
  if (typeof raw.mainText === "string") clean.mainText = raw.mainText.slice(0, 300);
  if (typeof raw.innerRingText === "string") clean.innerRingText = raw.innerRingText.slice(0, 200);
  if (typeof raw.subText === "string") clean.subText = raw.subText.slice(0, 300);
  if (typeof raw.code === "string") clean.code = raw.code.slice(0, 80);
  if (typeof raw.date === "string") clean.date = raw.date.slice(0, 80);
  const color = sanitizeColor(raw.color);
  if (color) clean.color = color;
  const borderColor = sanitizeColor(raw.borderColor);
  if (borderColor) clean.borderColor = borderColor;
  if (typeof raw.fontFamily === "string" && raw.fontFamily.trim()) {
    clean.fontFamily = raw.fontFamily.trim().slice(0, 80);
  }
  if (
    raw.centerIcon === "star" ||
    raw.centerIcon === "none" ||
    raw.centerIcon === "crown" ||
    raw.centerIcon === "shieldCheck" ||
    raw.centerIcon === "globe" ||
    raw.centerIcon === "gear" ||
    raw.centerIcon === "scale"
  ) {
    clean.centerIcon = raw.centerIcon;
  }
  if (raw.carvingStyle === "yang" || raw.carvingStyle === "yin") {
    clean.carvingStyle = raw.carvingStyle;
  }
  if (raw.frameStyle === "single" || raw.frameStyle === "outerBorder" || raw.frameStyle === "grid") {
    clean.frameStyle = raw.frameStyle;
  }
  if (typeof raw.distressed === "boolean") clean.distressed = raw.distressed;
  if (typeof raw.outlineText === "boolean") clean.outlineText = raw.outlineText;
  const width = clampNumber(raw.width, 80, 1000);
  if (width !== undefined) clean.width = width;
  const height = clampNumber(raw.height, 80, 1000);
  if (height !== undefined) clean.height = height;
  const borderWidth = clampNumber(raw.borderWidth, 1, 40);
  if (borderWidth !== undefined) clean.borderWidth = borderWidth;
  const physicalWidthMm = clampNumber(raw.physicalWidthMm, 5, 200);
  if (physicalWidthMm !== undefined) clean.physicalWidthMm = physicalWidthMm;
  const physicalHeightMm = clampNumber(raw.physicalHeightMm, 5, 200);
  if (physicalHeightMm !== undefined) clean.physicalHeightMm = physicalHeightMm;
  if (typeof raw.lockPhysicalSize === "boolean") clean.lockPhysicalSize = raw.lockPhysicalSize;
  if (typeof raw.doubleOuterRing === "boolean") clean.doubleOuterRing = raw.doubleOuterRing;
  if (typeof raw.innerRing === "boolean") clean.innerRing = raw.innerRing;
  if (
    raw.outerRingStyle === "solid" ||
    raw.outerRingStyle === "serrated" ||
    raw.outerRingStyle === "scalloped" ||
    raw.outerRingStyle === "serratedBand" ||
    raw.outerRingStyle === "starRing" ||
    raw.outerRingStyle === "octagon" ||
    raw.outerRingStyle === "hexagon" ||
    raw.outerRingStyle === "diamond" ||
    raw.outerRingStyle === "shield"
  ) {
    clean.outerRingStyle = raw.outerRingStyle;
  }
  if (raw.bannerStyle === "none" || raw.bannerStyle === "horizontal" || raw.bannerStyle === "tilted") {
    clean.bannerStyle = raw.bannerStyle;
  }
  if (
    raw.bannerVariant === "doubleLine" ||
    raw.bannerVariant === "solidFill" ||
    raw.bannerVariant === "borderless"
  ) {
    clean.bannerVariant = raw.bannerVariant;
  }
  const bannerAngle = clampNumber(raw.bannerAngle, -35, 35);
  if (bannerAngle !== undefined) clean.bannerAngle = Math.round(bannerAngle);
  const outerRingTeeth = clampNumber(raw.outerRingTeeth, 12, 120);
  if (outerRingTeeth !== undefined) clean.outerRingTeeth = Math.round(outerRingTeeth);
  const innerRingRatio = clampNumber(raw.innerRingRatio, 0.35, 0.78);
  if (innerRingRatio !== undefined) clean.innerRingRatio = innerRingRatio;
  if (raw.innerRingStyle === "solid" || raw.innerRingStyle === "double") {
    clean.innerRingStyle = raw.innerRingStyle;
  }
  if (raw.ringSeparators === "none" || raw.ringSeparators === "stars" || raw.ringSeparators === "dots") {
    clean.ringSeparators = raw.ringSeparators;
  }
  const mainFontSize = clampNumber(raw.mainFontSize, 8, 120);
  if (mainFontSize !== undefined) clean.mainFontSize = mainFontSize;
  const subFontSize = clampNumber(raw.subFontSize, 8, 120);
  if (subFontSize !== undefined) clean.subFontSize = subFontSize;
  const codeFontSize = clampNumber(raw.codeFontSize, 8, 120);
  if (codeFontSize !== undefined) clean.codeFontSize = codeFontSize;
  const dateFontSize = clampNumber(raw.dateFontSize, 8, 120);
  if (dateFontSize !== undefined) clean.dateFontSize = dateFontSize;
  const mainInset = clampNumber(raw.mainInset, 0, 80);
  if (mainInset !== undefined) clean.mainInset = mainInset;
  const codeInset = clampNumber(raw.codeInset, 0, 80);
  if (codeInset !== undefined) clean.codeInset = codeInset;
  const tableRows = sanitizeTableRows(raw.tableRows);
  if (tableRows) clean.tableRows = tableRows;
  return clean;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(encoded: string): Uint8Array {
  const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const padding = (4 - (normalized.length % 4)) % 4;
  const binary = atob(normalized + "=".repeat(padding));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeSealPreset(input: SealPresetInput): string {
  const clean = sanitizePreset(input as Record<string, unknown>);
  const json = JSON.stringify(clean);
  const bytes = new TextEncoder().encode(json);
  const encoded = bytesToBase64Url(bytes);
  if (encoded.length > MAX_PRESET_LENGTH) {
    throw new RangeError(
      `Encoded seal preset exceeds maximum length (${encoded.length} > ${MAX_PRESET_LENGTH})`,
    );
  }
  return encoded;
}

export function decodeSealPreset(encoded: string): SealPresetInput | null {
  if (!encoded || encoded.length > MAX_PRESET_LENGTH) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
  try {
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return sanitizePreset(parsed as Record<string, unknown>);
  } catch {
    return null;
  }
}
