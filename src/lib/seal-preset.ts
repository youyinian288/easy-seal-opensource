import type { LanguageCode } from "@/store/useSettingStore";
import type { SealShape, SealTemplate } from "@/types";
import type { SealConfig, TextConfig } from "@/types/seal";
import { SEAL_EDITOR_PATHS } from "./locale-paths";
import { getTemplateById } from "./seal-templates";
import {
  MAX_PRESET_LENGTH,
  decodeSealPreset,
  encodeSealPreset,
  isSupportedPresetLocale,
  sanitizePreset,
  type PresetSealShape,
  type SealPresetInput,
} from "./seal-preset-codec";

export {
  MAX_PRESET_LENGTH,
  decodeSealPreset,
  encodeSealPreset,
  type PresetSealShape,
  type SealPresetInput,
};

export const DEFAULT_SITE_URL = "https://seal.oncebench.com";

function cloneTextConfig(cfg?: TextConfig): TextConfig | undefined {
  return cfg ? { ...cfg } : undefined;
}

function cloneSealConfig(config: SealConfig): SealConfig {
  return {
    ...config,
    mainTextConfig: { ...config.mainTextConfig },
    innerRingTextConfig: cloneTextConfig(config.innerRingTextConfig),
    subTextConfig: { ...config.subTextConfig },
    codeConfig: cloneTextConfig(config.codeConfig),
    dateConfig: cloneTextConfig(config.dateConfig),
    tableRows: config.tableRows ? config.tableRows.map((row) => ({ ...row })) : undefined,
  };
}

function buildDefaultSeal(shape: PresetSealShape): SealTemplate {
  const now = new Date().toISOString();
  const baseColor = "#cf3029";
  const curved = shape === "circle" || shape === "oval";

  const dimensions: Record<PresetSealShape, { width: number; height: number; borderWidth: number }> = {
    circle: { width: 400, height: 400, borderWidth: 10 },
    oval: { width: 500, height: 300, borderWidth: 10 },
    square: { width: 320, height: 320, borderWidth: 6 },
    rectangle: { width: 400, height: 160, borderWidth: 6 },
    triangle: { width: 400, height: 346, borderWidth: 6 },
  };
  const dim = dimensions[shape];
  const mainTextConfig: TextConfig =
    shape === "square"
      ? { fontFamily: "SimSun", fontSize: 76, layout: "vertical", offsetY: 0, wordSpacing: 0 }
      : curved
        ? { fontFamily: "SimSun", fontSize: 36, layout: "upperArc", offsetY: 0, wordSpacing: 5 }
        : { fontFamily: "SimSun", fontSize: 52, layout: "line", offsetY: 0, wordSpacing: 2 };

  return {
    name: "电子印章",
    type: shape,
    config: {
      width: dim.width,
      height: dim.height,
      borderWidth: dim.borderWidth,
      color: baseColor,
      borderColor: baseColor,
      mainText: shape === "square" ? "某某某印" : "示例科技有限公司",
      subText: "",
      mainTextConfig,
      subTextConfig: {
        fontFamily: "SimSun",
        fontSize: curved ? 30 : 32,
        layout: "line",
        offsetY: 0,
        wordSpacing: 0,
      },
      codeConfig: {
        fontFamily: "Arial",
        fontSize: 20,
        layout: curved ? "lowerArc" : "line",
        offsetY: 0,
        wordSpacing: 0,
      },
      dateConfig: {
        fontFamily: "Arial",
        fontSize: 18,
        layout: "line",
        offsetY: 0,
        wordSpacing: 0,
      },
      centerIcon: shape === "circle" ? "star" : "none",
      centerIconSize: 52,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function buildSealFromPreset(rawInput: SealPresetInput): SealTemplate {
  const input = sanitizePreset(rawInput as Record<string, unknown>);
  const locale: LanguageCode = input.locale ?? "zh-CN";
  const now = new Date().toISOString();

  let base: SealTemplate | null = null;
  if (input.templateId !== undefined) {
    const matched = getTemplateById(input.templateId, locale);
    if (matched) {
      base = {
        ...matched,
        id: undefined,
        config: cloneSealConfig(matched.config),
        createdAt: now,
        updatedAt: now,
      };
    }
  }

  const seal: SealTemplate = base ?? buildDefaultSeal(input.shape ?? "circle");
  if (input.shape && !base) {
    seal.type = input.shape;
  } else if (input.shape && base && base.type !== input.shape) {
    seal.type = input.shape as SealShape;
  }

  const cfg = seal.config;
  const curved = seal.type === "circle" || seal.type === "oval";

  if (input.mainText !== undefined) cfg.mainText = input.mainText;
  if (input.innerRingText !== undefined) {
    cfg.innerRingText = input.innerRingText || undefined;
    if (cfg.innerRingText && !cfg.innerRingTextConfig) {
      cfg.innerRingTextConfig = {
        fontFamily: "SimSun",
        fontSize: 27,
        layout: "upperArc",
        offsetY: 0,
        wordSpacing: 3,
      };
    }
  }
  if (input.subText !== undefined) cfg.subText = input.subText;
  if (input.code !== undefined) cfg.code = input.code || undefined;
  if (input.date !== undefined) cfg.date = input.date || undefined;

  if (input.color !== undefined) {
    cfg.color = input.color;
    if (input.borderColor === undefined) {
      cfg.borderColor = input.color;
    }
  }
  if (input.borderColor !== undefined) {
    cfg.borderColor = input.borderColor;
  }

  if (input.fontFamily !== undefined) {
    cfg.mainTextConfig = { ...cfg.mainTextConfig, fontFamily: input.fontFamily };
    cfg.subTextConfig = { ...cfg.subTextConfig, fontFamily: input.fontFamily };
    if (cfg.codeConfig) {
      cfg.codeConfig = { ...cfg.codeConfig, fontFamily: input.fontFamily };
    }
    if (cfg.dateConfig) {
      cfg.dateConfig = { ...cfg.dateConfig, fontFamily: input.fontFamily };
    }
  }

  if (input.centerIcon !== undefined) {
    cfg.centerIcon = input.centerIcon;
  }
  if (input.carvingStyle !== undefined) {
    cfg.carvingStyle = input.carvingStyle;
  }
  if (input.frameStyle !== undefined) {
    cfg.frameStyle = input.frameStyle;
  }
  if (input.distressed !== undefined) {
    cfg.distressed = input.distressed;
  }
  if (input.outlineText !== undefined) {
    cfg.outlineText = input.outlineText;
  }
  if (input.width !== undefined) {
    cfg.width = input.width;
  }
  if (input.height !== undefined) {
    cfg.height = input.height;
  }
  if (input.borderWidth !== undefined) {
    cfg.borderWidth = input.borderWidth;
  }
  cfg.borderWidth = Math.max(
    1,
    Math.min(cfg.borderWidth, Math.floor((Math.min(cfg.width, cfg.height) - 4) / 2)),
  );
  if (input.physicalWidthMm !== undefined) {
    cfg.physicalWidthMm = input.physicalWidthMm;
  }
  if (input.physicalHeightMm !== undefined) {
    cfg.physicalHeightMm = input.physicalHeightMm;
  }
  if (input.lockPhysicalSize !== undefined) {
    cfg.lockPhysicalSize = input.lockPhysicalSize;
  }
  if (input.doubleOuterRing !== undefined) {
    cfg.doubleOuterRing = input.doubleOuterRing;
  }
  if (input.innerRing !== undefined) {
    cfg.innerRing = input.innerRing;
  }
  if (input.outerRingStyle !== undefined) {
    cfg.outerRingStyle = input.outerRingStyle;
  }
  if (input.bannerStyle !== undefined) {
    cfg.bannerStyle = input.bannerStyle;
  }
  if (input.bannerVariant !== undefined) {
    cfg.bannerVariant = input.bannerVariant;
  }
  if (input.bannerAngle !== undefined) {
    cfg.bannerAngle = input.bannerAngle;
  }
  if (input.outerRingTeeth !== undefined) {
    cfg.outerRingTeeth = input.outerRingTeeth;
  }
  if (input.innerRingRatio !== undefined) {
    cfg.innerRingRatio = input.innerRingRatio;
  }
  if (input.innerRingStyle !== undefined) {
    cfg.innerRingStyle = input.innerRingStyle;
  }
  if (input.ringSeparators !== undefined) {
    cfg.ringSeparators = input.ringSeparators;
  }
  if (input.mainFontSize !== undefined) {
    cfg.mainTextConfig = { ...cfg.mainTextConfig, fontSize: input.mainFontSize, bold: true };
  }
  if (input.subFontSize !== undefined) {
    cfg.subTextConfig = { ...cfg.subTextConfig, fontSize: input.subFontSize, bold: true };
  }
  if (input.mainInset !== undefined) {
    cfg.mainTextConfig = { ...cfg.mainTextConfig, inset: input.mainInset };
  }
  if (input.tableRows !== undefined) {
    cfg.tableRows = input.tableRows.map((r) => ({ ...r }));
  }

  if (cfg.code && !cfg.codeConfig) {
    cfg.codeConfig = {
      fontFamily: input.fontFamily ?? "Arial",
      fontSize: input.codeFontSize ?? 20,
      layout: curved ? "lowerArc" : "line",
      offsetY: 0,
      wordSpacing: 0,
      ...(input.codeInset !== undefined ? { inset: input.codeInset } : {}),
    };
  } else if (cfg.codeConfig) {
    if (input.codeFontSize !== undefined) {
      cfg.codeConfig = { ...cfg.codeConfig, fontSize: input.codeFontSize, bold: true };
    }
    if (input.codeInset !== undefined) {
      cfg.codeConfig = { ...cfg.codeConfig, inset: input.codeInset };
    }
  }
  if (cfg.date && !cfg.dateConfig) {
    cfg.dateConfig = {
      fontFamily: input.fontFamily ?? "Arial",
      fontSize: input.dateFontSize ?? 18,
      layout: "line",
      offsetY: 0,
      wordSpacing: 0,
    };
  } else if (cfg.dateConfig && input.dateFontSize !== undefined) {
    cfg.dateConfig = { ...cfg.dateConfig, fontSize: input.dateFontSize, bold: true };
  }

  if (input.name) {
    seal.name = input.name;
    seal.nameKey = undefined;
  } else if (input.mainText) {
    seal.name = input.subText ? `${input.mainText} - ${input.subText}` : input.mainText;
    seal.nameKey = undefined;
  }

  return seal;
}

export function normalizeSiteUrl(siteUrl = DEFAULT_SITE_URL): string {
  return siteUrl.replace(/\/+$/, "") || DEFAULT_SITE_URL;
}

export function buildEditorUrl(input: SealPresetInput, siteUrl = DEFAULT_SITE_URL): string {
  const base = normalizeSiteUrl(siteUrl);
  const locale: LanguageCode = input.locale && isSupportedPresetLocale(input.locale) ? input.locale : "zh-CN";
  const path = SEAL_EDITOR_PATHS[locale] ?? "/seal-editor";
  const preset = encodeSealPreset(input);
  return `${base}${path}?preset=${preset}`;
}

export function buildSvgRenderUrl(
  input: SealPresetInput,
  siteUrl = DEFAULT_SITE_URL,
  options?: { mirror?: boolean },
): string {
  const base = normalizeSiteUrl(siteUrl);
  const preset = encodeSealPreset(input);
  const mirrorSuffix = options?.mirror ? "&mirror=1" : "";
  return `${base}/api/mcp/render.svg?preset=${preset}${mirrorSuffix}`;
}

export function buildDxfRenderUrl(input: SealPresetInput, siteUrl = DEFAULT_SITE_URL): string {
  const base = normalizeSiteUrl(siteUrl);
  const preset = encodeSealPreset(input);
  return `${base}/api/mcp/render.dxf?preset=${preset}`;
}
