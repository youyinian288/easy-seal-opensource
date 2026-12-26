import type { SealTemplate } from "@/types";

export interface SealPhysicalDimensionsMm {
  physicalWidthMm: number;
  physicalHeightMm: number;
}

const DYNAMIC_DATE_TOKEN_RE =
  /\{\s*(?:date(?:[+-]\d+)?|today|year|month|day|seq|filename|file|approver|department|dept|status|page|pages)\s*\}/i;

export function formatPhysicalDimensions(
  widthMm?: number,
  heightMm?: number,
  includeInches = false,
): string | null {
  if (!widthMm || !heightMm || widthMm <= 0 || heightMm <= 0) return null;
  const mmLabel = `${widthMm} × ${heightMm} mm`;
  if (!includeInches) return mmLabel;
  const wIn = (widthMm / 25.4).toFixed(1);
  const hIn = (heightMm / 25.4).toFixed(1);
  return `${wIn}" × ${hIn}" (${mmLabel})`;
}

/**
 * Single source of truth for resolving physical millimeter dimensions across
 * PNG, SVG, DXF, PDF, Worker API, and MCP outputs.
 */
export function resolveSealPhysicalMm(
  config: Pick<SealTemplate["config"], "width" | "height" | "physicalWidthMm" | "physicalHeightMm">,
  defaultWidthMm = 42,
): SealPhysicalDimensionsMm {
  const aspect =
    config.width > 0 && config.height > 0 ? config.height / config.width : 1;
  const rawW =
    config.physicalWidthMm !== undefined &&
    Number.isFinite(config.physicalWidthMm) &&
    config.physicalWidthMm > 0
      ? config.physicalWidthMm
      : undefined;
  const rawH =
    config.physicalHeightMm !== undefined &&
    Number.isFinite(config.physicalHeightMm) &&
    config.physicalHeightMm > 0
      ? config.physicalHeightMm
      : undefined;

  if (rawW && rawH) {
    return { physicalWidthMm: rawW, physicalHeightMm: rawH };
  }
  if (rawW && !rawH) {
    return {
      physicalWidthMm: rawW,
      physicalHeightMm: Number((rawW * aspect).toFixed(2)),
    };
  }
  if (!rawW && rawH) {
    return {
      physicalWidthMm: Number((rawH / aspect).toFixed(2)),
      physicalHeightMm: rawH,
    };
  }
  return {
    physicalWidthMm: defaultWidthMm,
    physicalHeightMm: Number((defaultWidthMm * aspect).toFixed(2)),
  };
}

/**
 * Formats a seal's physical dimensions when at least one explicit physical
 * millimeter axis is configured, deriving the missing axis from canvas aspect ratio.
 */
export function formatSealPhysicalDimensions(
  config: Pick<SealTemplate["config"], "width" | "height" | "physicalWidthMm" | "physicalHeightMm">,
  includeInches = false,
): string | null {
  const hasExplicit =
    (config.physicalWidthMm !== undefined &&
      Number.isFinite(config.physicalWidthMm) &&
      config.physicalWidthMm > 0) ||
    (config.physicalHeightMm !== undefined &&
      Number.isFinite(config.physicalHeightMm) &&
      config.physicalHeightMm > 0);
  if (!hasExplicit) return null;
  const resolved = resolveSealPhysicalMm(config);
  return formatPhysicalDimensions(
    resolved.physicalWidthMm,
    resolved.physicalHeightMm,
    includeInches,
  );
}

/**
 * Returns true when a seal contains date/variable placeholders or auto-date flags
 * that change output over time and must not be cached for 24 hours.
 */
export function sealUsesDynamicDateOrTokens(seal: SealTemplate): boolean {
  const { config } = seal;
  if (config.autoUpdateDateOnStamp === true || config.autoTodayDate === true) {
    return true;
  }
  if (config.dateBand && config.autoTodayDate !== false && config.dynamicDateFormat) {
    return true;
  }
  const fields: Array<string | undefined> = [
    config.mainText,
    config.subText,
    config.code,
    config.date,
    ...(config.tableRows?.flatMap((row) => [row.label, row.value]) ?? []),
  ];
  return fields.some((value) => typeof value === "string" && DYNAMIC_DATE_TOKEN_RE.test(value));
}
