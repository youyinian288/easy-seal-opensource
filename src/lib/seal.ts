import type { SealTemplate } from "@/types";
import type { SealConfig, TextConfig } from "@/types/seal";
import { addDays, applySealDatePrefix, formatSealDate, formatSerialCode, parseSealDate, resolveSealDateLocale, type SealDateFormat } from "@/utils/date";
import { resolveCanvasFontFamily } from "@/utils/fontUtils";
import { isSealScriptFont, resolveSealScriptText } from "@/utils/sealScript";

const RTL_TEXT_RE = /[\u0590-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function isRtlText(text: string): boolean {
  return RTL_TEXT_RE.test(text);
}

export interface ResolveSealStampOptions {
  filename?: string;
  approver?: string;
  department?: string;
  status?: string;
  page?: number;
  totalPages?: number;
  forceDate?: Date;
  /** When true (e.g. live editor preview), empty optional built-in tokens stay visible instead of clearing. */
  keepEmptyPlaceholders?: boolean;
  tableValueOverrides?: Record<number, string>;
  /** Case-insensitive label-to-value overrides (used for CSV / per-file batch mapping). */
  tableLabelOverrides?: Record<string, string>;
  /** Arbitrary custom variables (e.g. CSV columns `{recipient}`, `{company}`, `{serial}`). */
  customVars?: Record<string, string>;
}

const BUILTIN_CLEAR_IF_EMPTY = new Set(["{approver}", "{department}", "{filename}", "{status}"]);

function replaceStampVariables(
  text: string | undefined,
  vars: Record<string, string>,
  baseDate: Date,
  dateFormat: SealDateFormat,
  locale: string,
  keepEmptyPlaceholders = false,
): string | undefined {
  if (!text || !text.includes("{")) return text;
  return text.replace(/\{[^{}]+\}/g, (match) => {
    const offsetMatch = match.match(/^\{date([+-]\d+)\}$/i);
    if (offsetMatch) {
      const offset = Number.parseInt(offsetMatch[1], 10);
      if (!Number.isFinite(offset)) return match;
      return formatSealDate(dateFormat, addDays(baseDate, offset), locale);
    }
    const lower = match.toLowerCase();
    const val = Object.prototype.hasOwnProperty.call(vars, match)
      ? vars[match]
      : Object.prototype.hasOwnProperty.call(vars, lower)
        ? vars[lower]
        : undefined;
    if (val !== undefined && val !== "") {
      return val;
    }
    if (!keepEmptyPlaceholders && BUILTIN_CLEAR_IF_EMPTY.has(lower)) {
      return "";
    }
    return match;
  });
}

/**
 * 盖章前动态解析印章中的当日/指定日期（含 +N 天偏移）与动态变量（零 PDF JS，永远兼容所有阅读器与打印驱动）。
 */
export function resolveSealForStamping(
  seal: SealTemplate,
  now = new Date(),
  locale = "en",
  extra: ResolveSealStampOptions = {},
): SealTemplate {
  if (seal.type === "imported") {
    return seal;
  }
  const effectiveLocale = resolveSealDateLocale(seal.config, locale);
  const baseDate = extra.forceDate ?? now;
  const shouldAutoUpdate =
    Boolean(extra.forceDate) ||
    seal.config.autoUpdateDateOnStamp === true ||
    seal.config.autoTodayDate === true ||
    (Boolean(seal.config.dateBand) && seal.config.autoTodayDate !== false && Boolean(seal.config.dynamicDateFormat));
  const effectiveDate = shouldAutoUpdate
    ? addDays(baseDate, seal.config.dateOffsetDays ?? 0)
    : baseDate;

  const fmt: SealDateFormat =
    seal.config.dynamicDateFormat ??
    (effectiveLocale === "de"
      ? "DD.MM.YYYY"
      : effectiveLocale === "fr"
        ? "DD/MM/YYYY"
        : effectiveLocale === "ja"
          ? "R.M.D"
          : effectiveLocale === "en"
            ? "MMM DD YYYY"
            : "YYYY-MM-DD");
  const dateText = formatSealDate(fmt, effectiveDate, effectiveLocale);
  const cleanFilename = extra.filename ? extra.filename.replace(/\.pdf$/i, "") : "";

  const labelOverridesNormalized = new Map<string, string>();
  if (extra.tableLabelOverrides) {
    for (const [k, v] of Object.entries(extra.tableLabelOverrides)) {
      labelOverridesNormalized.set(k.trim().toLowerCase(), v);
    }
  }

  // Derive `{status}` from explicit option, customVars, or the stamp's STATUS / ACTION table row.
  let derivedStatus = extra.status?.trim() ?? "";
  if (!derivedStatus && extra.customVars) {
    for (const [k, v] of Object.entries(extra.customVars)) {
      const cleanK = k.trim().replace(/^\{|\}$/g, "").toLowerCase();
      if ((cleanK === "status" || cleanK === "action") && v?.trim()) {
        derivedStatus = v.trim();
        break;
      }
    }
  }
  if (!derivedStatus && seal.config.tableRows && seal.config.tableRows.length > 0) {
    for (let idx = 0; idx < seal.config.tableRows.length; idx++) {
      const row = seal.config.tableRows[idx];
      if (!/status|action/i.test(row.label)) continue;
      const labelKey = row.label.trim().toLowerCase();
      const rawVal =
        extra.tableValueOverrides && idx in extra.tableValueOverrides
          ? extra.tableValueOverrides[idx]
          : labelOverridesNormalized.has(labelKey)
            ? labelOverridesNormalized.get(labelKey)!
            : row.value;
      if (rawVal && rawVal.trim() && !/\{status\}/i.test(rawVal)) {
        derivedStatus = rawVal.trim();
        break;
      }
    }
  }

  const initialSerialCode =
    !seal.config.code && seal.config.autoIncrementSerial && seal.config.serialPrefix !== undefined
      ? formatSerialCode(
          seal.config.serialPrefix,
          seal.config.serialNumber ?? 1,
          seal.config.serialDigits ?? 4,
          seal.config.serialMode ?? "numeric",
        )
      : undefined;

  const vars: Record<string, string> = {
    "{date}": dateText,
    "{filename}": cleanFilename,
    "{approver}": extra.approver?.trim() ?? "",
    "{department}": extra.department?.trim() ?? "",
    "{status}": derivedStatus,
    "{page}": extra.page ? String(extra.page) : "",
    "{total}": extra.totalPages ? String(extra.totalPages) : "",
    ...(seal.config.code || initialSerialCode
      ? { "{serial}": seal.config.code || initialSerialCode! }
      : {}),
  };
  if (extra.customVars) {
    for (const [key, val] of Object.entries(extra.customVars)) {
      const normalizedKey = key.trim();
      if (!normalizedKey) continue;
      const wrapped =
        normalizedKey.startsWith("{") && normalizedKey.endsWith("}")
          ? normalizedKey
          : `{${normalizedKey}}`;
      vars[wrapped] = val;
      vars[wrapped.toLowerCase()] = val;
    }
  }

  const keepEmpty = extra.keepEmptyPlaceholders === true;
  const nextConfig: SealConfig = { ...seal.config };
  let changed = false;

  if (initialSerialCode) {
    nextConfig.code = initialSerialCode;
    changed = true;
  }

  const nextMain = replaceStampVariables(nextConfig.mainText, vars, baseDate, fmt, effectiveLocale, keepEmpty);
  if (nextMain !== undefined && nextMain !== nextConfig.mainText) {
    nextConfig.mainText = nextMain;
    changed = true;
  }
  const nextSub = replaceStampVariables(nextConfig.subText, vars, baseDate, fmt, effectiveLocale, keepEmpty);
  if (nextSub !== undefined && nextSub !== nextConfig.subText) {
    nextConfig.subText = nextSub;
    changed = true;
  }
  const nextInnerRing = replaceStampVariables(nextConfig.innerRingText, vars, baseDate, fmt, effectiveLocale, keepEmpty);
  if (nextInnerRing !== undefined && nextInnerRing !== nextConfig.innerRingText) {
    nextConfig.innerRingText = nextInnerRing;
    changed = true;
  }
  const nextCode = replaceStampVariables(nextConfig.code, vars, baseDate, fmt, effectiveLocale, keepEmpty);
  if (nextCode !== undefined && nextCode !== nextConfig.code) {
    nextConfig.code = nextCode;
    changed = true;
  }
  const nextDisclaimer = replaceStampVariables(nextConfig.disclaimerText, vars, baseDate, fmt, effectiveLocale, keepEmpty);
  if (nextDisclaimer !== undefined && nextDisclaimer !== nextConfig.disclaimerText) {
    nextConfig.disclaimerText = nextDisclaimer;
    changed = true;
  }

  if (nextConfig.tableRows && nextConfig.tableRows.length > 0) {
    let rowsChanged = false;
    const nextRows = nextConfig.tableRows.map((row, idx) => {
      let nextVal = row.value;
      const labelKey = row.label.trim().toLowerCase();
      if (extra.tableValueOverrides && idx in extra.tableValueOverrides) {
        nextVal = extra.tableValueOverrides[idx];
      } else if (labelOverridesNormalized.has(labelKey)) {
        nextVal = labelOverridesNormalized.get(labelKey)!;
      } else if (shouldAutoUpdate && /datum|date|日付|日期|obsolete|expir/i.test(row.label) && !/\{date/i.test(row.value)) {
        nextVal = dateText;
      }
      const replaced = replaceStampVariables(nextVal, vars, baseDate, fmt, effectiveLocale, keepEmpty) ?? nextVal;
      if (replaced !== row.value) {
        rowsChanged = true;
        return { ...row, value: replaced };
      }
      return row;
    });
    if (rowsChanged) {
      nextConfig.tableRows = nextRows;
      changed = true;
    }
  }
  const hasDatePlaceholder = Boolean(nextConfig.date && /\{[^{}]+\}/.test(nextConfig.date));
  if (hasDatePlaceholder) {
    const resolvedDate = replaceStampVariables(nextConfig.date, vars, baseDate, fmt, effectiveLocale, keepEmpty);
    if (resolvedDate !== undefined && nextConfig.date !== resolvedDate) {
      nextConfig.date = resolvedDate;
      changed = true;
    }
  } else if (
    shouldAutoUpdate &&
    (Boolean(nextConfig.dateBand) ||
      (Boolean(nextConfig.date?.trim()) &&
        parseSealDate(nextConfig.date, fmt) !== null))
  ) {
    const resolvedDate = applySealDatePrefix(nextConfig.date, dateText, fmt);
    if (nextConfig.date !== resolvedDate) {
      nextConfig.date = resolvedDate;
      changed = true;
    }
  }
  if (!changed) return seal;
  return { ...seal, config: nextConfig };
}

const graphemeSegmenter =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function splitGraphemes(text: string): string[] {
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

export const MM_TO_PT = 72 / 25.4;

export { formatPhysicalDimensions, formatSealPhysicalDimensions } from "@/lib/seal-dimensions";

export function drawSeal(
  ctx: CanvasRenderingContext2D,
  seal: SealTemplate,
  icon?: HTMLImageElement,
  leftLogoImg?: HTMLImageElement,
) {
  const { config } = seal;
  if (seal.type === "imported") {
    if (icon) ctx.drawImage(icon, 0, 0, config.width, config.height);
    return;
  }
  const center = {
    x: config.width / 2,
    y: config.height / 2,
  };
  const isYin = config.carvingStyle === "yin";
  const frameStyle = config.frameStyle ?? "single";
  const minSide = Math.min(config.width, config.height);
  const tiltAngle = config.tiltAngle ?? 0;
  const hasTilt = Number.isFinite(tiltAngle) && tiltAngle !== 0;

  if (hasTilt) {
    const rad = (tiltAngle * Math.PI) / 180;
    const cosA = Math.abs(Math.cos(rad));
    const sinA = Math.abs(Math.sin(rad));
    const rotatedW = config.width * cosA + config.height * sinA;
    const rotatedH = config.width * sinA + config.height * cosA;
    const shrink = Math.min(
      config.width / Math.max(1, rotatedW),
      config.height / Math.max(1, rotatedH),
    );
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(rad);
    ctx.scale(shrink, shrink);
    ctx.translate(-center.x, -center.y);
  }

  try {
  const minRadius = Math.min(center.x, center.y);
  const outerRingStyle = seal.type === "circle" ? (config.outerRingStyle ?? "solid") : "solid";
  const isSpecialBorder =
    seal.type === "circle" &&
    (outerRingStyle === "scalloped" ||
      outerRingStyle === "serratedBand" ||
      outerRingStyle === "starRing" ||
      outerRingStyle === "octagon" ||
      outerRingStyle === "hexagon" ||
      outerRingStyle === "diamond" ||
      outerRingStyle === "shield");
  const hasBanner =
    seal.type === "circle" &&
    !isYin &&
    (config.bannerStyle === "horizontal" || config.bannerStyle === "tilted");
  const isBilingualCircle =
    seal.type === "circle" && !isYin && !hasBanner && Boolean(config.innerRingText?.trim());
  const isBilingualOval =
    seal.type === "oval" && !isYin && Boolean(config.innerRingText?.trim());

  // 根据形状绘制边框或阴刻实心底
  ctx.save();
  ctx.strokeStyle = config.borderColor;
  ctx.fillStyle = config.borderColor;
  ctx.lineWidth = config.borderWidth;

  if (isYin) {
    drawYinBase(ctx, seal.type, center, config, frameStyle, minSide);
  } else if (config.borderWidth > 0) {
    if (isSpecialBorder) {
      drawSpecialCircleBorder(ctx, center, config, outerRingStyle);
    } else {
      ctx.beginPath();
      switch (seal.type) {
        case "circle":
          drawCircleBorder(ctx, center, config);
          break;
        case "oval":
          drawOvalBorder(ctx, center, config);
          break;
        case "square":
          drawSquareBorder(ctx, center, config);
          break;
        case "rectangle":
          drawRectangleBorder(ctx, center, config);
          break;
        case "triangle":
          drawTriangleBorder(ctx, center, config);
          break;
        case "custom":
          drawCustomBorder(ctx, center, config);
          break;
        default:
          drawCircleBorder(ctx, center, config);
      }
      ctx.stroke();
    }

    if (
      (seal.type === "square" || seal.type === "rectangle") &&
      !config.organicFrame &&
      (frameStyle === "outerBorder" || frameStyle === "grid")
    ) {
      const innerStroke = Math.max(1.5, config.borderWidth * 0.42);
      const inset = config.borderWidth + Math.max(6, config.borderWidth * 1.1);
      const w = (seal.type === "square" ? minSide : config.width) - inset * 2;
      const h = (seal.type === "square" ? minSide : config.height) - inset * 2;
      if (w > 4 && h > 4) {
        ctx.beginPath();
        ctx.lineWidth = innerStroke;
        ctx.rect(center.x - w / 2, center.y - h / 2, w, h);
        ctx.stroke();
      }
    }
  }

  const isSerratedCircle =
    seal.type === "circle" && outerRingStyle === "serrated" && config.borderWidth > 0;
  const isYinFoilSerrated = isYin && isSerratedCircle;
  const serratedToothDepth = isSerratedCircle ? Math.max(6, Math.min(14, minRadius * 0.048)) : 0;
  const outerBandInnerRadius = isSerratedCircle
    ? Math.max(4, minRadius - config.borderWidth * 0.65 - serratedToothDepth - 3)
    : outerRingStyle === "scalloped" || outerRingStyle === "serratedBand" || outerRingStyle === "starRing"
      ? Math.max(4, minRadius * 0.77)
      : outerRingStyle === "octagon" || outerRingStyle === "hexagon" || outerRingStyle === "shield"
        ? Math.max(4, minRadius * 0.85)
        : outerRingStyle === "diamond"
          ? Math.max(4, minRadius * 0.74)
          : config.doubleOuterRing
            ? Math.max(4, minRadius - config.borderWidth - Math.max(5, config.borderWidth * 0.9))
            : Math.max(4, minRadius - config.borderWidth);

  if (isYinFoilSerrated) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.strokeStyle = "#000000";
    ctx.fillStyle = "#000000";
  }

  if ((!isYin || isYinFoilSerrated) && !isSpecialBorder && (seal.type === "circle" || seal.type === "oval") && config.doubleOuterRing) {
    const outerGap = Math.max(5, config.borderWidth * 0.9);
    ctx.beginPath();
    ctx.lineWidth = Math.max(1.2, config.borderWidth * 0.45);
    if (seal.type === "oval") {
      const rx2 = Math.max(4, center.x - config.borderWidth - outerGap);
      const ry2 = Math.max(4, center.y - config.borderWidth - outerGap);
      ctx.ellipse(center.x, center.y, rx2, ry2, 0, 0, Math.PI * 2);
    } else {
      const secondRadius = isSerratedCircle
        ? outerBandInnerRadius
        : Math.max(4, minRadius - config.borderWidth - outerGap);
      ctx.arc(center.x, center.y, secondRadius, 0, Math.PI * 2);
    }
    ctx.stroke();
  }

  const innerRingRatio =
    typeof config.innerRingRatio === "number" && Number.isFinite(config.innerRingRatio)
      ? Math.min(0.78, Math.max(0.46, config.innerRingRatio))
      : isBilingualCircle || isBilingualOval
        ? 0.67
        : 0.56;
  const innerRingRadius = minRadius * innerRingRatio;

  if (hasBanner) {
    ctx.restore();
    drawBannerCircleContent(ctx, center, minRadius, outerRingStyle, config, icon);
    return;
  }

  if (isBilingualCircle) {
    ctx.beginPath();
    ctx.lineWidth = Math.max(1.8, config.borderWidth * 0.55);
    ctx.arc(center.x, center.y, innerRingRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    drawBilingualCircleContent(ctx, center, minRadius, outerBandInnerRadius, innerRingRadius, config, icon);
    return;
  }

  if (isBilingualOval) {
    const rxIn = Math.max(8, center.x * innerRingRatio);
    const ryIn = Math.max(8, center.y * innerRingRatio);
    ctx.beginPath();
    ctx.lineWidth = Math.max(1.8, config.borderWidth * 0.55);
    ctx.ellipse(center.x, center.y, rxIn, ryIn, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    drawBilingualOvalContent(ctx, center, rxIn, ryIn, config, icon);
    return;
  }

  if ((!isYin || isYinFoilSerrated) && (seal.type === "circle" || seal.type === "oval") && config.innerRing) {
    ctx.beginPath();
    ctx.lineWidth = Math.max(1, config.borderWidth * 0.65);
    if (seal.type === "oval") {
      const rxIn = Math.max(4, center.x * innerRingRatio);
      const ryIn = Math.max(4, center.y * innerRingRatio);
      ctx.ellipse(center.x, center.y, rxIn, ryIn, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(center.x, center.y, innerRingRadius, 0, Math.PI * 2);
    }
    ctx.stroke();

    if (seal.type === "circle" && config.innerRingStyle === "double") {
      const innerSecondR = Math.max(4, innerRingRadius - Math.max(4.5, config.borderWidth * 0.95));
      ctx.beginPath();
      ctx.lineWidth = Math.max(1, config.borderWidth * 0.35);
      ctx.arc(center.x, center.y, innerSecondR, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (
    (!isYin || isYinFoilSerrated) &&
    seal.type === "circle" &&
    config.ringSeparators &&
    config.ringSeparators !== "none"
  ) {
    const bandInnerR = config.innerRing ? innerRingRadius : minRadius * 0.62;
    const sepOrbitR = (outerBandInnerRadius + bandInnerR) / 2;
    const bandThickness = Math.max(10, outerBandInnerRadius - bandInnerR);
    const sepSize = Math.max(4.5, Math.min(11, bandThickness * 0.16));
    const sepColor = isYinFoilSerrated ? "#000000" : config.borderColor || config.color;
    for (const side of [-1, 1] as const) {
      const sepCenter = { x: center.x + side * sepOrbitR, y: center.y };
      if (config.ringSeparators === "stars") {
        drawStar(ctx, sepCenter, sepSize, sepColor);
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.fillStyle = sepColor;
        ctx.arc(sepCenter.x, sepCenter.y, sepSize * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
  ctx.restore();

  const curved = seal.type === "circle" || seal.type === "oval";
  if (seal.type === "rectangle" && !isYin && config.tableRows && config.tableRows.length > 0) {
    drawTableStamp(ctx, config);
    return;
  }

  let rectTextCenterXOffset = 0;
  let rectTextMaxWidth: number | null = null;
  if (!isYin && seal.type === "rectangle" && config.leftLogo) {
    const padX = config.borderWidth + 10;
    const padY = config.borderWidth + 10;
    const innerW = Math.max(20, config.width - padX * 2);
    const innerH = Math.max(20, config.height - padY * 2);
    const ratio = Math.min(0.42, Math.max(0.14, config.leftLogoWidthRatio ?? 0.26));
    const logoW = Math.round(innerW * ratio);
    const logoGap = 12;
    if (leftLogoImg) {
      drawLeftLogo(ctx, leftLogoImg, { x: padX, y: padY, width: logoW, height: innerH }, config.color, Boolean(config.leftLogoTint));
    }
    const textAreaW = Math.max(20, innerW - logoW - logoGap);
    const textCenterX = padX + logoW + logoGap + textAreaW / 2;
    rectTextCenterXOffset = textCenterX - center.x;
    rectTextMaxWidth = textAreaW;
  }

  const iconVisible = isCenterIconVisible(config, icon);
  const iconCenter = { x: center.x + (config.iconOffsetX ?? 0), y: center.y + (config.iconOffsetY ?? 0) };
  const layers = getTextLayers(config, curved).filter(layer => layer.content);
  const rows = layers.filter(layer => layer.style.layout === "line" || layer.style.layout === "grid" || layer.style.layout === "vertical" || layer.style.layout === "column");
  const gapRatio = seal.type === "triangle" ? 0.048 : (seal.type === "circle" || seal.type === "rectangle") && config.dateBand ? 0.12 : 0.02;
  const gap = Math.max(seal.type === "triangle" ? 10 : 4, Math.min(config.width, config.height) * gapRatio);
  const rowHeight = (layer: typeof layers[number]) => {
    if (layer.style.layout === "line" && layer.content.includes("\n")) {
      const lines = layer.content.split("\n");
      const lineGap = layer.style.lineSpacing ?? Math.round(layer.style.fontSize * 0.25);
      return lines.length * layer.style.fontSize + Math.max(0, lines.length - 1) * lineGap;
    }
    const length = splitGraphemes(layer.content).length;
    const columns = Math.ceil(Math.sqrt(length));
    const vertical = layer.style.layout === "vertical" || layer.style.layout === "column";
    if (layer.style.layout === "column") return length * layer.style.fontSize + (length - 1) * (layer.style.wordSpacing ?? 0);
    const lines = vertical ? columns : layer.style.layout === "grid" ? Math.ceil(length / columns) : 1;
    return lines * layer.style.fontSize + (lines - 1) * ((vertical ? layer.style.wordSpacing : layer.style.lineSpacing) ?? 0);
  };

  if (!isYin && seal.type === "rectangle" && config.signatureLine) {
    drawSignatureBarStamp(ctx, config, layers, rowHeight, center.x + rectTextCenterXOffset, rectTextMaxWidth);
    return;
  }

  const blockHeight = rows.reduce((sum, row) => sum + rowHeight(row) + gap, -gap);
  let cursor = iconVisible ? iconCenter.y + config.centerIconSize / 2 + gap : center.y - blockHeight / 2;
  if (seal.type === "triangle") cursor += config.height * (config.inverted ? -1 : 1) / 6;

  const textColor = isYin ? "#000000" : config.color;
  if (isYin) {
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
    ctx.globalCompositeOperation = "destination-out";
  }

  // 古印界格线
  if (frameStyle === "grid" && (seal.type === "square" || seal.type === "rectangle") && layers.length > 0) {
    drawClassicalGrid(ctx, seal.type, center, config, layers[0], isYin ? "#000000" : config.borderColor, minSide);
  }

  const isRectDateBand = !isYin && seal.type === "rectangle" && Boolean(config.dateBand) && Boolean(config.dividers) && rows.length >= 2 && !iconVisible;
  let rectBandEdges: number[] | null = null;
  if (isRectDateBand) {
    const innerTop = config.borderWidth;
    const innerH = Math.max(20, config.height - config.borderWidth * 2);
    const weights = rows.map(r => Math.max(18, rowHeight(r) + 18));
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    rectBandEdges = [innerTop];
    let acc = innerTop;
    for (let i = 0; i < weights.length; i++) {
      acc += (innerH * weights[i]) / totalWeight;
      rectBandEdges.push(acc);
    }
  }

  let rowIdx = 0;
  for (const layer of layers) {
    const rawContent = layer.content;
    const style = layer.style;
    const content = isSealScriptFont(style.fontFamily) ? resolveSealScriptText(rawContent) : rawContent;
    const layerColor = isYin ? "#000000" : (style.color ?? textColor);
    const position = { x: center.x + rectTextCenterXOffset + (style.offsetX ?? 0), y: center.y };
    if (style.layout === "upperArc" || style.layout === "lowerArc") {
      const arcPaddingRad =
        seal.type === "circle" && config.ringSeparators && config.ringSeparators !== "none"
          ? 0.17
          : 0;
      drawTextOnArc(
        ctx,
        content,
        position,
        getTextRadii(seal.type, config, style),
        style,
        style.layout === "upperArc",
        layerColor,
        arcPaddingRad,
        Math.PI,
        config.outlineText === true,
      );
      continue;
    }
    const height = rowHeight(layer);
    const y = rectBandEdges
      ? (rectBandEdges[rowIdx] + rectBandEdges[rowIdx + 1]) / 2 + style.offsetY
      : cursor + height / 2 + style.offsetY;
    const rectPadX = seal.type === "rectangle" && style.layout === "line" && !config.dateBand
      ? Math.max(config.borderWidth * 2 + 16, config.width * 0.055)
      : config.organicFrame
        ? Math.max(config.borderWidth * 2 + 14, minSide * 0.14)
        : config.borderWidth * 1.5 + 6;
    let width = rectTextMaxWidth ?? ((seal.type === "square" ? Math.min(config.width, config.height) : config.width) - rectPadX * 2);
    const boxHeight = (seal.type === "square" ? minSide : config.height) - (
      config.organicFrame
        ? Math.max(24, minSide * 0.24)
        : isYin
          ? Math.max(16, minSide * 0.14)
          : config.borderWidth * 3 + 16
    );
    const maxRowHeight = rectBandEdges
      ? Math.max(12, rectBandEdges[rowIdx + 1] - rectBandEdges[rowIdx] - 12)
      : Math.max(12, boxHeight);
    const triInnerHeight = Math.max(1, config.height - 2 * config.borderWidth);
    if (seal.type === "triangle") {
      const narrowEdge = config.inverted ? config.height - y - height / 2 : y - height / 2;
      width *= Math.max(0.05, (narrowEdge - config.borderWidth) / triInnerHeight);
    }
    if (
      seal.type === "circle" &&
      config.innerRing &&
      !config.dateBand &&
      style.layout === "line"
    ) {
      const innerClearR = Math.max(
        16,
        innerRingRadius - (config.innerRingStyle === "double" ? 13 : 9),
      );
      const dy = Math.min(innerClearR * 0.85, Math.abs(y - center.y) + height * 0.22);
      const chordW = 2 * Math.sqrt(Math.max(0, innerClearR * innerClearR - dy * dy));
      if (chordW > 20) {
        width = Math.min(width, chordW);
      }
    }
    const circleInscribedRadius =
      seal.type === "circle" &&
      !config.dateBand &&
      (style.layout === "column" || style.layout === "vertical")
        ? Math.max(12, minSide / 2 - (isYin ? Math.max(8, minSide * 0.06) : config.borderWidth * 1.5 + 8))
        : undefined;
    drawRows(ctx, content, position.x, y, style, layerColor, Math.max(1, width), maxRowHeight, circleInscribedRadius, seal.type === "rectangle" && rectTextMaxWidth === null);
    cursor += height + gap;
    if ((seal.type === "triangle" || ((seal.type === "circle" || seal.type === "rectangle") && config.dateBand)) && config.dividers && layer !== rows[rows.length - 1]) {
      const divY = rectBandEdges ? rectBandEdges[rowIdx + 1] : cursor - gap / 2;
      const fraction = (divY - config.borderWidth) / triInnerHeight;
      const radius = Math.min(center.x, center.y) - config.borderWidth;
      const halfWidth = seal.type === "circle"
        ? Math.sqrt(Math.max(0, radius ** 2 - (divY - center.y) ** 2))
        : seal.type === "rectangle"
          ? Math.max(1, center.x - config.borderWidth)
          : (center.x - config.borderWidth) * (config.inverted ? 1 - fraction : fraction);
      ctx.save();
      ctx.beginPath();
      ctx.strokeStyle = isYin ? "#000000" : config.borderColor;
      ctx.lineWidth = Math.max(1, config.borderWidth / 2);
      ctx.moveTo(center.x - halfWidth, divY);
      ctx.lineTo(center.x + halfWidth, divY);
      ctx.stroke();
      ctx.restore();
    }
    rowIdx++;
  }

  // 中心图案
  drawCenterEmblem(ctx, config, iconCenter, config.centerIconSize, textColor, icon);

  // 国风纹饰（竹叶 / 梅花 / 祥云 / 海浪）
  if (
    (seal.type === "square" || seal.type === "rectangle") &&
    config.artMotif &&
    config.artMotif !== "none"
  ) {
    drawArtMotif(
      ctx,
      seal.type,
      center,
      config,
      config.artMotif,
      isYin ? "#000000" : config.borderColor,
      minSide,
    );
  }

  if (isYin) {
    ctx.restore();
  }
  } finally {
    if (hasTilt) {
      ctx.restore();
    }
  }
}

function drawYinBase(
  ctx: CanvasRenderingContext2D,
  shape: string,
  center: { x: number; y: number },
  config: SealConfig,
  frameStyle: "single" | "outerBorder" | "grid",
  minSide: number,
) {
  const hasOuter = frameStyle === "outerBorder" || frameStyle === "grid";
  const thinOuter = Math.max(2, Math.min(config.borderWidth * 0.62, minSide * 0.026));
  const gap = Math.max(2.4, thinOuter * 1.05);

  if (shape === "circle" || shape === "custom") {
    if (shape === "circle" && config.outerRingStyle === "serrated") {
      ctx.beginPath();
      drawCircleBorder(ctx, center, config);
      ctx.fill();
      return;
    }
    const outerRadius = minSide / 2 - 2;
    if (hasOuter) {
      ctx.beginPath();
      ctx.lineWidth = thinOuter;
      ctx.arc(center.x, center.y, outerRadius - thinOuter / 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(center.x, center.y, Math.max(1, outerRadius - thinOuter - gap), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(center.x, center.y, outerRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (shape === "oval") {
    const rx = config.width / 2 - 2;
    const ry = config.height / 2 - 2;
    if (hasOuter) {
      ctx.beginPath();
      ctx.lineWidth = thinOuter;
      ctx.ellipse(center.x, center.y, rx - thinOuter / 2, ry - thinOuter / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, Math.max(1, rx - thinOuter - gap), Math.max(1, ry - thinOuter - gap), 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }

  if (shape === "triangle") {
    ctx.beginPath();
    drawTriangleBorder(ctx, center, config);
    ctx.fill();
    return;
  }

  // square or rectangle
  const edgePad = config.inkBleed
    ? Math.max(2, Math.ceil(Math.max(1.2, minSide * 0.008) * 2) + 2)
    : 2;
  const boxW = (shape === "square" ? minSide : config.width) - edgePad * 2;
  const boxH = (shape === "square" ? minSide : config.height) - edgePad * 2;
  if (config.organicFrame) {
    ctx.beginPath();
    traceOrganicStonePath(ctx, center.x, center.y, boxW, boxH, shape === "square");
    ctx.fill();
    return;
  }
  if (hasOuter) {
    ctx.lineWidth = thinOuter;
    ctx.strokeRect(
      center.x - boxW / 2 + thinOuter / 2,
      center.y - boxH / 2 + thinOuter / 2,
      boxW - thinOuter,
      boxH - thinOuter,
    );
    const innerInset = thinOuter + gap;
    ctx.fillRect(
      center.x - boxW / 2 + innerInset,
      center.y - boxH / 2 + innerInset,
      Math.max(1, boxW - innerInset * 2),
      Math.max(1, boxH - innerInset * 2),
    );
  } else {
    ctx.fillRect(center.x - boxW / 2, center.y - boxH / 2, boxW, boxH);
  }
}

function drawClassicalGrid(
  ctx: CanvasRenderingContext2D,
  shape: string,
  center: { x: number; y: number },
  config: SealConfig,
  layer: { content: string; style: TextConfig },
  strokeColor: string,
  minSide: number,
) {
  const len = splitGraphemes(layer.content).length;
  if (len <= 1) return;
  const layout = layer.style.layout ?? "line";
  const rows = layout === "column" ? len : layout === "vertical" ? Math.ceil(Math.sqrt(len)) : layout === "grid" ? Math.ceil(len / Math.ceil(Math.sqrt(len))) : 1;
  const cols = layout === "column" ? 1 : layout === "vertical" ? Math.ceil(len / rows) : layout === "grid" ? Math.ceil(Math.sqrt(len)) : len;
  if (cols <= 1 && rows <= 1) return;

  let inset: number;
  if (config.carvingStyle === "yin") {
    const edgePad = config.inkBleed
      ? Math.max(2, Math.ceil(Math.max(1.2, minSide * 0.008) * 2) + 2)
      : 2;
    const hasOuter = config.frameStyle === "outerBorder" || config.frameStyle === "grid";
    const thinOuter = Math.max(1.5, config.borderWidth * 0.62);
    const gap = Math.max(2, config.borderWidth * 0.65);
    inset = hasOuter ? edgePad + thinOuter + gap : edgePad;
  } else {
    inset = config.borderWidth + Math.max(3, config.borderWidth * 0.6);
  }
  const w = (shape === "square" ? minSide : config.width) - inset * 2;
  const h = (shape === "square" ? minSide : config.height) - inset * 2;
  const left = center.x - w / 2;
  const top = center.y - h / 2;

  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(1.5, minSide * 0.012);
  for (let c = 1; c < cols; c++) {
    const x = left + (w * c) / cols;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, top + h);
    ctx.stroke();
  }
  if (rows === 2 && cols === 2) {
    const y = top + h / 2;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left + w, y);
    ctx.stroke();
  }
  ctx.restore();
}

// 绘制特殊异形外框（波浪花边 / 锯齿徽章 / 星环花边 / 八角 / 六角 / 菱形 / 盾牌）
function drawSpecialCircleBorder(
  ctx: CanvasRenderingContext2D,
  center: { x: number; y: number },
  config: SealConfig,
  style: "scalloped" | "serratedBand" | "starRing" | "octagon" | "hexagon" | "diamond" | "shield",
) {
  const minR = Math.min(config.width, config.height) / 2;
  const side = minR * 2;
  const bw = config.borderWidth;

  if (style === "scalloped") {
    const lobes = Math.max(12, Math.min(48, Math.round(config.outerRingTeeth ?? 24)));
    const outerR = minR - 1;
    const amp = minR * 0.045;
    const baseR = outerR - amp;
    const bandW = Math.max(minR * 0.14, Math.min(minR * 0.21, bw * 1.9 + minR * 0.08));
    const innerR = Math.max(8, outerR - bandW);
    const steps = lobes * 12;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const r = baseR + amp * Math.cos(lobes * angle);
      const x = center.x + r * Math.cos(angle);
      const y = center.y + r * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.moveTo(center.x + innerR, center.y);
    ctx.arc(center.x, center.y, innerR, 0, Math.PI * 2, true);
    ctx.fill("evenodd");

    // Thin inner accent ring
    const thinR = Math.max(8, innerR - Math.max(5, side * 0.018));
    ctx.beginPath();
    ctx.lineWidth = Math.max(2, bw * 0.35);
    ctx.arc(center.x, center.y, thinR, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  if (style === "serratedBand") {
    const teeth = Math.max(18, Math.min(72, Math.round(config.outerRingTeeth ?? 36)));
    const outerR = minR - 1;
    const valleyR = outerR * (1 - 0.048);
    const bandW = Math.max(minR * 0.15, Math.min(minR * 0.22, bw * 1.9 + minR * 0.09));
    const innerR = Math.max(8, outerR - bandW);
    const totalPts = teeth * 2;
    ctx.beginPath();
    for (let i = 0; i < totalPts; i++) {
      const angle = (i / totalPts) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : valleyR;
      const x = center.x + r * Math.cos(angle);
      const y = center.y + r * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.moveTo(center.x + innerR, center.y);
    ctx.arc(center.x, center.y, innerR, 0, Math.PI * 2, true);
    ctx.fill("evenodd");

    const thinR = Math.max(8, innerR - Math.max(5, side * 0.018));
    ctx.beginPath();
    ctx.lineWidth = Math.max(2, bw * 0.35);
    ctx.arc(center.x, center.y, thinR, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  if (style === "starRing") {
    const outerW = Math.max(3, bw * 0.72);
    const outerR = minR - outerW / 2 - 1;
    ctx.beginPath();
    ctx.lineWidth = outerW;
    ctx.arc(center.x, center.y, outerR, 0, Math.PI * 2);
    ctx.stroke();

    const secondR = Math.max(8, outerR - outerW - 3);
    ctx.beginPath();
    ctx.lineWidth = Math.max(1.5, outerW * 0.35);
    ctx.arc(center.x, center.y, secondR, 0, Math.PI * 2);
    ctx.stroke();

    const starCount = Math.max(10, Math.min(36, Math.round(config.outerRingTeeth ?? 18)));
    const starOrbitR = minR * 0.85;
    const starR = Math.max(4, Math.min(minR * 0.052, (Math.PI * starOrbitR) / starCount * 0.56));
    for (let i = 0; i < starCount; i++) {
      const angle = (i / starCount) * Math.PI * 2 - Math.PI / 2;
      const sx = center.x + starOrbitR * Math.cos(angle);
      const sy = center.y + starOrbitR * Math.sin(angle);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(angle + Math.PI / 2);
      drawStar(ctx, { x: 0, y: 0 }, starR, config.borderColor || config.color);
      ctx.restore();
    }

    const innerR = minR * 0.75;
    ctx.beginPath();
    ctx.lineWidth = Math.max(2.2, outerW * 0.45);
    ctx.arc(center.x, center.y, innerR, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }

  if (style === "diamond") {
    const drawDiamond = (r: number, lineWidth: number) => {
      ctx.beginPath();
      ctx.lineWidth = lineWidth;
      ctx.moveTo(center.x, center.y - r);
      ctx.lineTo(center.x + r, center.y);
      ctx.lineTo(center.x, center.y + r);
      ctx.lineTo(center.x - r, center.y);
      ctx.closePath();
      ctx.stroke();
    };
    const outerR = Math.max(10, minR - bw / 2 - 2);
    drawDiamond(outerR, bw);
    drawDiamond(Math.max(8, outerR - bw - Math.max(6, bw * 0.65)), Math.max(1.8, bw * 0.4));
    return;
  }

  if (style === "shield") {
    const sampleQuad = (
      x0: number, y0: number, cpx: number, cpy: number, x1: number, y1: number, steps = 12,
    ) => {
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        ctx.lineTo(mt * mt * x0 + 2 * mt * t * cpx + t * t * x1, mt * mt * y0 + 2 * mt * t * cpy + t * t * y1);
      }
    };
    const sampleCubic = (
      x0: number, y0: number, cp1x: number, cp1y: number, cp2x: number, cp2y: number, x1: number, y1: number, steps = 16,
    ) => {
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        ctx.lineTo(
          mt * mt * mt * x0 + 3 * mt * mt * t * cp1x + 3 * mt * t * t * cp2x + t * t * t * x1,
          mt * mt * mt * y0 + 3 * mt * mt * t * cp1y + 3 * mt * t * t * cp2y + t * t * t * y1,
        );
      }
    };
    const drawShield = (pad: number, lineWidth: number) => {
      const left = center.x - minR + pad;
      const top = center.y - minR + pad;
      const w = Math.max(20, (minR - pad) * 2);
      const h = w;
      const midX = left + w / 2;
      ctx.beginPath();
      ctx.lineWidth = lineWidth;
      ctx.moveTo(midX, top);
      sampleQuad(midX, top, midX + w * 0.28, top + h * 0.02, left + w * 0.94, top + h * 0.14);
      ctx.lineTo(left + w * 0.94, top + h * 0.48);
      sampleCubic(
        left + w * 0.94, top + h * 0.48,
        left + w * 0.94, top + h * 0.78,
        midX + w * 0.22, top + h * 0.92,
        midX, top + h,
      );
      sampleCubic(
        midX, top + h,
        midX - w * 0.22, top + h * 0.92,
        left + w * 0.06, top + h * 0.78,
        left + w * 0.06, top + h * 0.48,
      );
      ctx.lineTo(left + w * 0.06, top + h * 0.14);
      sampleQuad(left + w * 0.06, top + h * 0.14, midX - w * 0.28, top + h * 0.02, midX, top);
      ctx.closePath();
      ctx.stroke();
    };
    drawShield(bw / 2 + 2, bw);
    drawShield(bw + Math.max(7, bw * 0.65), Math.max(1.8, bw * 0.4));
    return;
  }

  // octagon or hexagon
  const sides = style === "hexagon" ? 6 : 8;
  const startOffset = style === "hexagon" ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / sides;
  const drawPolygon = (radius: number, lineWidth: number) => {
    ctx.beginPath();
    ctx.lineWidth = lineWidth;
    for (let i = 0; i < sides; i++) {
      const a = startOffset + (i / sides) * Math.PI * 2;
      const x = center.x + radius * Math.cos(a);
      const y = center.y + radius * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  };
  const outerR = Math.max(10, minR - bw / 2 - 1);
  drawPolygon(outerR, bw);
  const innerR = Math.max(8, outerR - bw - Math.max(4, bw * 0.45));
  drawPolygon(innerR, Math.max(1.8, bw * 0.4));
}

// 绘制中英文双环印章（外圈英文 + 内环分隔线 + 内圈中文 + 中心图案 + 副标题/编号）
function drawBilingualCircleContent(
  ctx: CanvasRenderingContext2D,
  center: { x: number; y: number },
  minRadius: number,
  outerBandInnerRadius: number,
  innerRingRadius: number,
  config: SealConfig,
  icon?: HTMLImageElement,
) {
  const color = config.color;
  const hasCode = Boolean(config.code?.trim());
  const hasSub = Boolean(config.subText?.trim());
  const outline = config.outlineText === true;

  // 1. Outer ring: English company name (mainText)
  if (config.mainText?.trim()) {
    const mainStyle = config.mainTextConfig;
    const midBandR = (outerBandInnerRadius + innerRingRadius) / 2;
    const rOuter = Math.max(
      innerRingRadius + 8,
      Math.min(outerBandInnerRadius - 6, midBandR - ((mainStyle.inset ?? 8) - 8) * 0.5),
    );
    const content = isSealScriptFont(mainStyle.fontFamily)
      ? resolveSealScriptText(config.mainText)
      : config.mainText;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (mainStyle.offsetX ?? 0), y: center.y },
      { x: rOuter, y: rOuter },
      mainStyle,
      true,
      mainStyle.color ?? color,
      0,
      hasCode ? Math.PI * 1.32 : Math.PI * 1.66,
      outline,
    );
  }

  // 2. Inner ring: Chinese company name (innerRingText)
  if (config.innerRingText?.trim()) {
    const innerStyle: TextConfig = config.innerRingTextConfig ?? {
      fontFamily: "SimSun",
      fontSize: 28,
      layout: "upperArc",
      offsetY: 0,
      wordSpacing: 3,
    };
    const rInner = Math.max(
      minRadius * 0.24,
      innerRingRadius - Math.max(18, innerStyle.fontSize * 0.8) - ((innerStyle.inset ?? 8) - 8) * 0.5,
    );
    const content = isSealScriptFont(innerStyle.fontFamily)
      ? resolveSealScriptText(config.innerRingText)
      : config.innerRingText;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (innerStyle.offsetX ?? 0), y: center.y },
      { x: rInner, y: rInner },
      innerStyle,
      true,
      innerStyle.color ?? color,
      0,
      hasSub ? Math.PI * 1.18 : Math.PI * 1.42,
      outline,
    );
  }

  // 3. Center icon (Star / Crown / Shield / Globe / Gear / Scale / Custom Logo)
  const iconCenter = {
    x: center.x + (config.iconOffsetX ?? 0),
    y: center.y + (hasSub ? -minRadius * 0.04 : 0) + (config.iconOffsetY ?? 0),
  };
  drawCenterEmblem(ctx, config, iconCenter, config.centerIconSize, color, icon);

  // 4. Optional lower inner subtitle (e.g. 合同专用章)
  if (hasSub) {
    const subStyle = config.subTextConfig;
    const subY = center.y + innerRingRadius * 0.48 + (subStyle.offsetY ?? 0);
    const maxW = innerRingRadius * 1.38;
    const content = isSealScriptFont(subStyle.fontFamily)
      ? resolveSealScriptText(config.subText)
      : config.subText;
    drawRows(
      ctx,
      content,
      center.x + (subStyle.offsetX ?? 0),
      subY,
      { ...subStyle, layout: "line" },
      subStyle.color ?? color,
      maxW,
      innerRingRadius * 0.42,
    );
  }

  // 5. Optional bottom outer serial code
  if (hasCode) {
    const codeStyle: TextConfig = config.codeConfig ?? {
      fontFamily: "Arial",
      fontSize: 18,
      layout: "lowerArc",
      offsetY: 0,
    };
    const rCode = (outerBandInnerRadius + innerRingRadius) / 2;
    drawTextOnArc(
      ctx,
      config.code!,
      { x: center.x + (codeStyle.offsetX ?? 0), y: center.y },
      { x: rCode, y: rCode },
      codeStyle,
      false,
      codeStyle.color ?? color,
      0,
      Math.PI * 0.65,
      outline,
    );
  }
}

// 绘制中英文椭圆双环印章（外椭圆英文 + 内椭圆分隔环 + 内椭圆中文 + 中心图标/Logo + 副标题）
function drawBilingualOvalContent(
  ctx: CanvasRenderingContext2D,
  center: { x: number; y: number },
  rxIn: number,
  ryIn: number,
  config: SealConfig,
  icon?: HTMLImageElement,
) {
  const color = config.color;
  const hasCode = Boolean(config.code?.trim());
  const hasSub = Boolean(config.subText?.trim());
  const outline = config.outlineText === true;
  const rxOuter = (center.x - config.borderWidth + rxIn) / 2;
  const ryOuter = (center.y - config.borderWidth + ryIn) / 2;

  if (config.mainText?.trim()) {
    const mainStyle = config.mainTextConfig;
    const content = isSealScriptFont(mainStyle.fontFamily)
      ? resolveSealScriptText(config.mainText)
      : config.mainText;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (mainStyle.offsetX ?? 0), y: center.y },
      { x: rxOuter, y: ryOuter },
      mainStyle,
      true,
      mainStyle.color ?? color,
      0,
      hasCode ? Math.PI * 1.15 : Math.PI * 1.38,
      outline,
    );
  }

  if (config.innerRingText?.trim()) {
    const innerStyle: TextConfig = config.innerRingTextConfig ?? {
      fontFamily: "SimSun",
      fontSize: 22,
      layout: "upperArc",
      offsetY: 0,
      wordSpacing: 2,
    };
    const rxi = Math.max(16, rxIn - Math.max(14, innerStyle.fontSize * 0.72));
    const ryi = Math.max(16, ryIn - Math.max(14, innerStyle.fontSize * 0.72));
    const content = isSealScriptFont(innerStyle.fontFamily)
      ? resolveSealScriptText(config.innerRingText)
      : config.innerRingText;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (innerStyle.offsetX ?? 0), y: center.y },
      { x: rxi, y: ryi },
      innerStyle,
      true,
      innerStyle.color ?? color,
      0,
      Math.PI * 1.1,
      outline,
    );
  }

  const iconCenter = {
    x: center.x + (config.iconOffsetX ?? 0),
    y: center.y + (hasSub ? -ryIn * 0.08 : 0) + (config.iconOffsetY ?? 0),
  };
  drawCenterEmblem(ctx, config, iconCenter, config.centerIconSize, color, icon);

  if (hasSub) {
    const subStyle = config.subTextConfig;
    const subY = center.y + ryIn * 0.48 + (subStyle.offsetY ?? 0);
    const content = isSealScriptFont(subStyle.fontFamily)
      ? resolveSealScriptText(config.subText)
      : config.subText;
    drawRows(
      ctx,
      content,
      center.x + (subStyle.offsetX ?? 0),
      subY,
      { ...subStyle, layout: "line" },
      subStyle.color ?? color,
      rxIn * 1.4,
      ryIn * 0.44,
    );
  }

  if (hasCode) {
    const codeStyle: TextConfig = config.codeConfig ?? {
      fontFamily: "Arial",
      fontSize: 16,
      layout: "lowerArc",
      offsetY: 0,
    };
    drawTextOnArc(
      ctx,
      config.code!,
      { x: center.x + (codeStyle.offsetX ?? 0), y: center.y },
      { x: rxOuter, y: ryOuter },
      codeStyle,
      false,
      codeStyle.color ?? color,
      0,
      Math.PI * 0.72,
      outline,
    );
  }
}

// 绘制跨中横幅异形章（支持双线空心 / 实心反白 / 无框纯字 + 自由倾角 + 上下装饰）
function drawBannerCircleContent(
  ctx: CanvasRenderingContext2D,
  center: { x: number; y: number },
  minRadius: number,
  outerRingStyle: string,
  config: SealConfig,
  icon?: HTMLImageElement,
) {
  const side = minRadius * 2;
  const color = config.color;
  const borderColor = config.borderColor || color;
  const outline = config.outlineText === true;
  const isWideDecorative =
    outerRingStyle === "scalloped" ||
    outerRingStyle === "serratedBand" ||
    outerRingStyle === "starRing";
  const isPolygonFrame = outerRingStyle === "diamond" || outerRingStyle === "shield";
  const innerCircleR = isWideDecorative ? minRadius * 0.50 : minRadius * 0.72;
  const arcR = isWideDecorative
    ? minRadius * 0.63
    : outerRingStyle === "shield"
      ? minRadius * 0.67
      : isPolygonFrame
        ? minRadius * 0.56
        : minRadius * 0.83;
  const angleDeg =
    typeof config.bannerAngle === "number" && Number.isFinite(config.bannerAngle)
      ? Math.max(-35, Math.min(35, config.bannerAngle))
      : config.bannerStyle === "tilted"
        ? -14
        : 0;
  const tiltRad = (angleDeg * Math.PI) / 180;
  const bannerVariant = config.bannerVariant ?? "doubleLine";
  const bannerH = side * 0.23;
  const bannerW = side * 0.95;
  const bannerLineW = Math.max(3, Math.min(6, config.borderWidth * 0.55));

  // Inner circle (omitted for diamond/shield to keep shape clean)
  if (!isPolygonFrame) {
    ctx.save();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = Math.max(2, config.borderWidth * 0.42);
    ctx.beginPath();
    ctx.arc(center.x, center.y, innerCircleR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Top & bottom arcs + decorative emblem rotate with the banner tilt so arc ends never clip
  ctx.save();
  if (tiltRad !== 0) {
    ctx.translate(center.x, center.y);
    ctx.rotate(tiltRad);
    ctx.translate(-center.x, -center.y);
  }

  // Top curved arc (.mainText)
  if (config.mainText?.trim()) {
    const mainStyle = config.mainTextConfig;
    const content = isSealScriptFont(mainStyle.fontFamily)
      ? resolveSealScriptText(config.mainText)
      : config.mainText;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (mainStyle.offsetX ?? 0), y: center.y },
      { x: arcR, y: arcR },
      mainStyle,
      true,
      mainStyle.color ?? color,
      0,
      isPolygonFrame ? Math.PI * 0.52 : Math.PI * 0.72,
      outline,
    );
  }

  // Bottom curved arc (.code)
  if (config.code?.trim()) {
    const codeStyle: TextConfig = config.codeConfig ?? {
      fontFamily: "Arial",
      fontSize: 22,
      layout: "lowerArc",
      offsetY: 0,
    };
    const content = isSealScriptFont(codeStyle.fontFamily)
      ? resolveSealScriptText(config.code)
      : config.code;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (codeStyle.offsetX ?? 0), y: center.y },
      { x: arcR, y: arcR },
      codeStyle,
      false,
      codeStyle.color ?? color,
      0,
      isPolygonFrame ? Math.PI * 0.52 : Math.PI * 0.72,
      outline,
    );
  }

  // Optional decorative top emblem + 3 small stars below banner
  if (isCenterIconVisible(config, icon)) {
    const emblemSize = Math.min(config.centerIconSize || 42, side * 0.13);
    const topPos = { x: center.x, y: center.y - bannerH * 0.78 };
    drawCenterEmblem(ctx, config, topPos, emblemSize, color, icon);
    const starR = Math.max(5, side * 0.024);
    const starY = center.y + bannerH * 0.78;
    const starStep = starR * 2.7;
    for (const dx of [-starStep, 0, starStep]) {
      drawStar(ctx, { x: center.x + dx, y: starY }, starR, color);
    }
  }
  ctx.restore();

  // Punch a clean transparent cutout across the full width behind the banner
  ctx.save();
  ctx.translate(center.x, center.y);
  if (tiltRad !== 0) ctx.rotate(tiltRad);
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000000";
  ctx.fillRect(-side * 0.56, -bannerH / 2, side * 1.12, bannerH);
  ctx.restore();

  // Layer 2: Render banner bar according to bannerVariant
  ctx.save();
  ctx.translate(center.x, center.y);
  if (tiltRad !== 0) ctx.rotate(tiltRad);

  if (bannerVariant === "solidFill") {
    const ruleW = Math.max(2.2, bannerLineW * 0.58);
    const stripGap = Math.max(3, ruleW * 1.25);
    const stripH = Math.max(18, bannerH - (ruleW + stripGap) * 2);
    ctx.fillStyle = borderColor;
    ctx.fillRect(-bannerW / 2, -bannerH / 2, bannerW, ruleW);
    ctx.fillRect(-bannerW / 2, bannerH / 2 - ruleW, bannerW, ruleW);
    ctx.fillRect(-bannerW / 2, -stripH / 2, bannerW, stripH);

    if (config.subText?.trim()) {
      const subStyle = config.subTextConfig;
      const content = isSealScriptFont(subStyle.fontFamily)
        ? resolveSealScriptText(config.subText)
        : config.subText;
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      drawRows(
        ctx,
        content,
        subStyle.offsetX ?? 0,
        subStyle.offsetY ?? 0,
        { ...subStyle, layout: "line", bold: subStyle.bold ?? true },
        "#000000",
        bannerW * 0.88,
        stripH * 0.78,
      );
      ctx.restore();
    }
  } else {
    if (bannerVariant === "doubleLine") {
      ctx.fillStyle = borderColor;
      ctx.fillRect(-bannerW / 2, -bannerH / 2, bannerW, bannerLineW);
      ctx.fillRect(-bannerW / 2, bannerH / 2 - bannerLineW, bannerW, bannerLineW);
    }

    if (config.subText?.trim()) {
      const subStyle = config.subTextConfig;
      const content = isSealScriptFont(subStyle.fontFamily)
        ? resolveSealScriptText(config.subText)
        : config.subText;
      drawRows(
        ctx,
        content,
        subStyle.offsetX ?? 0,
        subStyle.offsetY ?? 0,
        { ...subStyle, layout: "line", bold: subStyle.bold ?? true },
        subStyle.color ?? color,
        bannerW * 0.88,
        bannerH * 0.72,
      );
    }
  }
  ctx.restore();
}

// 绘制圆形边框（支持实线或锯齿/滚花外圈）
function drawCircleBorder(ctx: CanvasRenderingContext2D, center: { x: number; y: number }, config: SealConfig) {
  const minR = Math.min(config.width, config.height) / 2;
  if (config.outerRingStyle === "serrated") {
    const teeth = Math.max(36, Math.min(120, Math.round(config.outerRingTeeth ?? 72)));
    const outerR = Math.max(8, minR - config.borderWidth * 0.65);
    const toothDepth = Math.max(6, Math.min(14, minR * 0.048));
    const valleyR = Math.max(4, outerR - toothDepth);
    const totalPoints = teeth * 2;
    for (let i = 0; i < totalPoints; i++) {
      const angle = (i * Math.PI * 2) / totalPoints - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : valleyR;
      const x = center.x + Math.cos(angle) * r;
      const y = center.y + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    return;
  }
  const radius = minR - config.borderWidth;
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
}

// 绘制椭圆形边框
function drawOvalBorder(ctx: CanvasRenderingContext2D, center: { x: number; y: number }, config: SealConfig) {
  const radiusX = (config.width / 2) - config.borderWidth;
  const radiusY = (config.height / 2) - config.borderWidth;

  ctx.ellipse(center.x, center.y, radiusX, radiusY, 0, 0, Math.PI * 2);
}

// 绘制正方形边框
function drawSquareBorder(ctx: CanvasRenderingContext2D, center: { x: number; y: number }, config: SealConfig) {
  const size = Math.min(config.width, config.height) - config.borderWidth * 2;
  if (config.organicFrame) {
    traceOrganicStonePath(ctx, center.x, center.y, size, size, true);
    return;
  }
  const x = center.x - size / 2;
  const y = center.y - size / 2;

  ctx.rect(x, y, size, size);
}

// 绘制矩形边框
function drawRectangleBorder(ctx: CanvasRenderingContext2D, center: { x: number; y: number }, config: SealConfig) {
  const width = config.width - config.borderWidth * 2;
  const height = config.height - config.borderWidth * 2;
  if (config.organicFrame) {
    traceOrganicStonePath(ctx, center.x, center.y, width, height, false);
    return;
  }
  const x = center.x - width / 2;
  const y = center.y - height / 2;

  ctx.rect(x, y, width, height);
}

function traceOrganicStonePath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  isSquare: boolean,
) {
  const rx = w / 2;
  const ry = h / 2;
  const steps = 96;
  const p = isSquare ? 4.2 : 3.4;
  for (let i = 0; i < steps; i++) {
    const theta = (i / steps) * Math.PI * 2;
    const ct = Math.cos(theta);
    const st = Math.sin(theta);
    const base = Math.pow(Math.pow(Math.abs(ct), p) + Math.pow(Math.abs(st), p), -1 / p);
    const wobble =
      1.0 +
      0.022 * Math.sin(theta * 3 + 0.5) +
      0.016 * Math.cos(theta * 5 - 0.8) +
      0.011 * Math.sin(theta * 9 + 1.4) +
      0.007 * Math.cos(theta * 13);
    const x = cx + rx * base * ct * wobble * 0.96;
    const y = cy + ry * base * st * wobble * 0.96;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function traceQuadCurvePolyline(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  segments = 14,
  moveFirst = true,
) {
  if (moveFirst) ctx.moveTo(x0, y0);
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const mt = 1 - t;
    const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
    const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
    ctx.lineTo(px, py);
  }
}

function traceCubicCurvePolyline(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  c1x: number,
  c1y: number,
  c2x: number,
  c2y: number,
  x1: number,
  y1: number,
  segments = 16,
  moveFirst = true,
) {
  if (moveFirst) ctx.moveTo(x0, y0);
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const mt = 1 - t;
    const px = mt * mt * mt * x0 + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x1;
    const py = mt * mt * mt * y0 + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y1;
    ctx.lineTo(px, py);
  }
}

function drawArtMotif(
  ctx: CanvasRenderingContext2D,
  shape: string,
  center: { x: number; y: number },
  config: SealConfig,
  motif: "bamboo" | "plum" | "cloud" | "wave",
  color: string,
  minSide: number,
) {
  const pad = config.carvingStyle === "yin" ? 4 : Math.max(4, config.borderWidth);
  const w = (shape === "square" ? minSide : config.width) - pad * 2;
  const h = (shape === "square" ? minSide : config.height) - pad * 2;
  const left = center.x - w / 2;
  const top = center.y - h / 2;
  const right = left + w;
  const bottom = top + h;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (motif === "bamboo") {
    const ox = left + w * 0.15;
    const oy = top + h * 0.17;
    ctx.lineWidth = Math.max(2.0, minSide * 0.016);
    ctx.beginPath();
    traceQuadCurvePolyline(ctx, ox, oy + h * 0.19, ox + w * 0.09, oy + h * 0.06, ox + w * 0.28, oy - h * 0.01);
    ctx.stroke();

    // Classic Chinese ink-painting bamboo leaf cluster (介字叶)
    const leaves: Array<[number, number, number, number]> = [
      [0.24, 0.14, -0.58, 0.17],
      [0.26, 0.14, 0.06, 0.19],
      [0.24, 0.16, 0.68, 0.16],
      [0.16, 0.25, -0.85, 0.14],
      [0.17, 0.26, 0.95, 0.13],
    ];
    for (const [rx, ry, ang, lenRatio] of leaves) {
      const lx = left + w * rx;
      const ly = top + h * ry;
      const len = minSide * lenRatio;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.beginPath();
      traceQuadCurvePolyline(ctx, 0, 0, len * 0.42, -len * 0.22, len, 0, 10, true);
      traceQuadCurvePolyline(ctx, len, 0, len * 0.42, len * 0.16, 0, 0, 10, false);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (motif === "plum") {
    const bx = right - w * 0.18;
    const by = bottom - h * 0.16;
    ctx.lineWidth = Math.max(1.8, minSide * 0.014);
    ctx.beginPath();
    traceQuadCurvePolyline(ctx, bx + w * 0.04, by + h * 0.05, bx - w * 0.04, by - h * 0.04, bx - w * 0.17, by - h * 0.18);
    ctx.stroke();
    // Delicate side twig
    ctx.beginPath();
    traceQuadCurvePolyline(ctx, bx - w * 0.04, by - h * 0.04, bx - w * 0.12, by - h * 0.03, bx - w * 0.19, by - h * 0.06);
    ctx.stroke();

    const blossoms: Array<[number, number, number]> = [
      [0, -h * 0.01, minSide * 0.052],
      [-w * 0.12, -h * 0.13, minSide * 0.04],
      [-w * 0.18, -h * 0.06, minSide * 0.028],
    ];
    for (const [dx, dy, r] of blossoms) {
      const fx = bx + dx;
      const fy = by + dy;
      for (let p = 0; p < 5; p++) {
        const a = (p * Math.PI * 2) / 5 - Math.PI / 2;
        const px = fx + Math.cos(a) * r * 0.72;
        const py = fy + Math.sin(a) * r * 0.72;
        ctx.beginPath();
        ctx.arc(px, py, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (motif === "cloud") {
    // Traditional Ruyi auspicious cloud scroll (如意祥云纹)
    const y = bottom - h * 0.105;
    const cw = Math.min(w * 0.62, minSide * 0.68);
    const ch = Math.max(10, minSide * 0.055);
    ctx.lineWidth = Math.max(2.2, minSide * 0.018);
    ctx.beginPath();
    // Main undulating cloud ribbon
    traceCubicCurvePolyline(
      ctx,
      center.x - cw * 0.5,
      y,
      center.x - cw * 0.36,
      y - ch * 1.15,
      center.x - cw * 0.18,
      y + ch * 0.45,
      center.x,
      y - ch * 0.55,
      14,
      true,
    );
    traceCubicCurvePolyline(
      ctx,
      center.x,
      y - ch * 0.55,
      center.x + cw * 0.18,
      y - ch * 1.3,
      center.x + cw * 0.36,
      y + ch * 0.5,
      center.x + cw * 0.5,
      y - ch * 0.08,
      14,
      false,
    );
    ctx.stroke();
    // Left & right curled cloud spirals
    const curlR = Math.max(4, ch * 0.46);
    ctx.beginPath();
    ctx.arc(center.x - cw * 0.42, y - curlR * 0.35, curlR, Math.PI * 0.35, Math.PI * 1.85, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(center.x + cw * 0.42, y - curlR * 0.45, curlR, -Math.PI * 0.85, Math.PI * 0.65, false);
    ctx.stroke();
    // Center crown lobe
    ctx.beginPath();
    ctx.arc(center.x, y - ch * 0.72, curlR * 1.05, Math.PI * 1.08, Math.PI * 1.92, false);
    ctx.stroke();
  } else if (motif === "wave") {
    // Two-tier traditional Chinese water waves (海水纹)
    const y = bottom - h * 0.105;
    const count = 4;
    const step = (w * 0.68) / count;
    const startX = center.x - (step * count) / 2;
    ctx.lineWidth = Math.max(2.2, minSide * 0.018);
    // Back tier (3 crests, slightly higher)
    for (let i = 0; i < count - 1; i++) {
      const cx = startX + (i + 1) * step;
      ctx.beginPath();
      ctx.arc(cx, y - step * 0.08, step * 0.44, Math.PI * 1.12, Math.PI * 1.88, false);
      ctx.stroke();
    }
    // Front tier (4 crests)
    for (let i = 0; i < count; i++) {
      const cx = startX + (i + 0.5) * step;
      ctx.beginPath();
      ctx.arc(cx, y + step * 0.22, step * 0.48, Math.PI * 1.05, Math.PI * 1.95, false);
      ctx.stroke();
    }
  }

  ctx.restore();
}

// 绘制三角形边框
function drawTriangleBorder(ctx: CanvasRenderingContext2D, center: { x: number; y: number }, config: SealConfig) {
  const top = config.borderWidth;
  const bottom = config.height - top;
  const base = config.inverted ? top : bottom;
  ctx.moveTo(center.x, config.inverted ? bottom : top);
  ctx.lineTo(config.width - top, base);
  ctx.lineTo(top, base);
  ctx.closePath();
}

// 绘制自定义边框（默认圆形）
function drawCustomBorder(ctx: CanvasRenderingContext2D, center: { x: number; y: number }, config: SealConfig) {
  drawCircleBorder(ctx, center, config);
}

// 文字中心线向边框内缩半个字号，避免被画布边缘裁切。
function getTextRadii(shape: string, config: SealConfig, text: TextConfig) {
  const inset = config.borderWidth * 1.5 + text.fontSize / 2 + (text.inset ?? 8);
  const minRadius = Math.min(config.width, config.height) / 2;
  return {
    x: Math.max(1, (shape === "oval" ? config.width / 2 : minRadius) - inset),
    y: Math.max(1, (shape === "oval" ? config.height / 2 : minRadius) - inset),
  };
}

export function getTextLayers(config: SealConfig, curved: boolean) {
  const small: TextConfig = { fontFamily: "Arial", fontSize: 16, offsetY: 0 };
  const fields = [
    { key: "mainText", content: config.mainText, style: config.mainTextConfig, layout: curved ? "upperArc" : "line" },
    { key: "subText", content: config.subText, style: config.subTextConfig, layout: curved && !config.code ? "lowerArc" : "line" },
    { key: "code", content: config.code ?? "", style: config.codeConfig ?? small, layout: curved ? "lowerArc" : "line" },
    { key: "date", content: config.date ?? "", style: config.dateConfig ?? small, layout: "line" },
  ] as const;
  const ordered = config.dateBand ? [fields[0], fields[3], fields[1], fields[2]] : fields;
  return ordered.map(field => ({
    ...field,
    style: { ...field.style,
      offsetY: !field.style.layout && field.key === "date" && field.style.offsetY === 30 ? 0 :
        !field.style.layout && field.key === "code" && curved ? 0 : field.style.offsetY,
      layout: (curved || field.style.layout === "grid" || field.style.layout === "vertical" || field.style.layout === "column" ? field.style.layout : undefined) ?? field.layout },
  }));
}

function isCenterIconVisible(config: SealConfig, icon?: HTMLImageElement): boolean {
  const kind = config.centerIcon;
  if (!kind || kind === "none") return false;
  if (kind === "custom") return Boolean(config.customIcon && icon);
  return true;
}

function drawCenterEmblem(
  ctx: CanvasRenderingContext2D,
  config: SealConfig,
  center: { x: number; y: number },
  size: number,
  color: string,
  icon?: HTMLImageElement,
) {
  const kind = config.centerIcon;
  if (!kind || kind === "none" || size <= 0) return;
  const r = size / 2;
  switch (kind) {
    case "star":
      drawStar(ctx, center, r, color);
      break;
    case "crown":
      drawCrown(ctx, center, r, color);
      break;
    case "shieldCheck":
      drawShieldCheckIcon(ctx, center, r, color);
      break;
    case "globe":
      drawGlobeIcon(ctx, center, r, color);
      break;
    case "gear":
      drawGearIcon(ctx, center, r, color);
      break;
    case "scale":
      drawScaleIcon(ctx, center, r, color);
      break;
    case "custom":
      if (config.customIcon && icon) {
        drawCenterLogo(
          ctx,
          icon,
          center,
          size,
          color,
          config.customIconTint === true,
          config.customIconThreshold ?? 0.85,
          config.customIconCircularCrop === true,
        );
      }
      break;
  }
}

function drawCenterLogo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  center: { x: number; y: number },
  size: number,
  tintColor: string,
  tint: boolean,
  whiteThreshold = 0.85,
  circularCrop = false,
) {
  if (size <= 0) return;
  const imgW = img.naturalWidth || img.width || size;
  const imgH = img.naturalHeight || img.height || size;
  const scale = Math.min(size / Math.max(1, imgW), size / Math.max(1, imgH));
  const drawW = Math.max(1, imgW * scale);
  const drawH = Math.max(1, imgH * scale);
  const dx = center.x - drawW / 2;
  const dy = center.y - drawH / 2;
  const threshold = Math.max(0.45, Math.min(0.96, whiteThreshold));
  const softLow = Math.max(0.25, threshold - 0.22);
  const softSpan = Math.max(0.05, threshold - softLow);

  const drawWithClip = (source: CanvasImageSource) => {
    if (circularCrop && typeof ctx.clip === "function") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(center.x, center.y, Math.min(drawW, drawH) / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(source, dx, dy, drawW, drawH);
      ctx.restore();
    } else {
      ctx.drawImage(source, dx, dy, drawW, drawH);
    }
  };

  if (
    tint &&
    typeof document !== "undefined" &&
    !(img as unknown as { __svgVirtual?: boolean }).__svgVirtual
  ) {
    const offscreen = document.createElement("canvas");
    offscreen.width = Math.max(1, Math.round(drawW * 2));
    offscreen.height = Math.max(1, Math.round(drawH * 2));
    try {
      const octx = offscreen.getContext("2d");
      if (octx) {
        octx.drawImage(img, 0, 0, offscreen.width, offscreen.height);
        const imageData = octx.getImageData(0, 0, offscreen.width, offscreen.height);
        const data = imageData.data;
        let transparentCount = 0;
        const total = offscreen.width * offscreen.height;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] < 235) transparentCount++;
        }
        const hasAlpha = transparentCount / Math.max(1, total) > 0.05;
        const rgb = parseHexRgb(tintColor);
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a === 0) continue;
          const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
          let outAlpha = a / 255;
          if (!hasAlpha) {
            if (lum >= threshold) outAlpha = 0;
            else if (lum > softLow) outAlpha *= (threshold - lum) / softSpan;
          }
          data[i] = rgb.r;
          data[i + 1] = rgb.g;
          data[i + 2] = rgb.b;
          data[i + 3] = Math.max(0, Math.min(255, Math.round(outAlpha * 255)));
        }
        octx.putImageData(imageData, 0, 0);
        drawWithClip(offscreen);
        return;
      }
    } catch {
      // Fallback to raw image draw if getImageData is unavailable
    } finally {
      offscreen.width = 0;
      offscreen.height = 0;
    }
  }
  drawWithClip(img);
}

function drawShieldCheckIcon(
  ctx: CanvasRenderingContext2D,
  center: { x: number; y: number },
  radius: number,
  color: string,
) {
  const w = radius * 1.7;
  const h = radius * 2.0;
  const left = center.x - w / 2;
  const top = center.y - h / 2;
  const sampleQuad = (
    x0: number, y0: number, cpx: number, cpy: number, x1: number, y1: number, steps = 8,
  ) => {
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const mt = 1 - t;
      ctx.lineTo(mt * mt * x0 + 2 * mt * t * cpx + t * t * x1, mt * mt * y0 + 2 * mt * t * cpy + t * t * y1);
    }
  };
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.2, radius * 0.14);
  ctx.beginPath();
  ctx.moveTo(center.x, top);
  ctx.lineTo(left + w, top + h * 0.2);
  ctx.lineTo(left + w * 0.9, top + h * 0.62);
  sampleQuad(left + w * 0.9, top + h * 0.62, left + w * 0.78, top + h * 0.88, center.x, top + h);
  sampleQuad(center.x, top + h, left + w * 0.22, top + h * 0.88, left + w * 0.1, top + h * 0.62);
  ctx.lineTo(left, top + h * 0.2);
  ctx.closePath();
  ctx.stroke();

  // Checkmark inside shield
  ctx.beginPath();
  ctx.lineWidth = Math.max(2.4, radius * 0.16);
  ctx.moveTo(center.x - w * 0.24, center.y + h * 0.02);
  ctx.lineTo(center.x - w * 0.05, center.y + h * 0.20);
  ctx.lineTo(center.x + w * 0.28, center.y - h * 0.16);
  ctx.stroke();
  ctx.restore();
}

function drawGlobeIcon(
  ctx: CanvasRenderingContext2D,
  center: { x: number; y: number },
  radius: number,
  color: string,
) {
  const r = radius * 0.92;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, radius * 0.12);
  ctx.beginPath();
  ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(center.x, center.y, r * 0.48, r, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Equator + latitude arcs
  ctx.beginPath();
  ctx.moveTo(center.x - r, center.y);
  ctx.lineTo(center.x + r, center.y);
  ctx.moveTo(center.x - r * 0.84, center.y - r * 0.46);
  ctx.lineTo(center.x + r * 0.84, center.y - r * 0.46);
  ctx.moveTo(center.x - r * 0.84, center.y + r * 0.46);
  ctx.lineTo(center.x + r * 0.84, center.y + r * 0.46);
  ctx.stroke();
  ctx.restore();
}

function drawGearIcon(
  ctx: CanvasRenderingContext2D,
  center: { x: number; y: number },
  radius: number,
  color: string,
) {
  const teeth = 8;
  const outerR = radius * 0.96;
  const innerR = radius * 0.72;
  const holeR = radius * 0.34;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    const pts = [
      [innerR, a0],
      [outerR, a0 + step * 0.18],
      [outerR, a0 + step * 0.50],
      [innerR, a0 + step * 0.68],
    ];
    pts.forEach(([r, a], idx) => {
      const x = center.x + r * Math.cos(a);
      const y = center.y + r * Math.sin(a);
      if (i === 0 && idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
  }
  ctx.closePath();
  ctx.moveTo(center.x + holeR, center.y);
  ctx.arc(center.x, center.y, holeR, 0, Math.PI * 2, true);
  ctx.fill("evenodd");
  ctx.restore();
}

function drawScaleIcon(
  ctx: CanvasRenderingContext2D,
  center: { x: number; y: number },
  radius: number,
  color: string,
) {
  const r = radius * 0.92;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, radius * 0.13);
  // Central pillar & base
  ctx.beginPath();
  ctx.moveTo(center.x, center.y - r * 0.85);
  ctx.lineTo(center.x, center.y + r * 0.82);
  ctx.moveTo(center.x - r * 0.55, center.y + r * 0.82);
  ctx.lineTo(center.x + r * 0.55, center.y + r * 0.82);
  // Cross beam
  ctx.moveTo(center.x - r * 0.82, center.y - r * 0.52);
  ctx.lineTo(center.x + r * 0.82, center.y - r * 0.52);
  ctx.stroke();

  // Left & right pans
  for (const side of [-1, 1]) {
    const px = center.x + side * r * 0.72;
    const py = center.y + r * 0.15;
    ctx.beginPath();
    ctx.moveTo(px, center.y - r * 0.52);
    ctx.lineTo(px - r * 0.28, py);
    ctx.moveTo(px, center.y - r * 0.52);
    ctx.lineTo(px + r * 0.28, py);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, r * 0.28, 0, Math.PI, false);
    ctx.fill();
  }
  ctx.restore();
}

function parseHexRgb(color: string): { r: number; g: number; b: number } {
  const hex = color.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16),
    };
  }
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    return {
      r: Number.parseInt(hex[0] + hex[0], 16),
      g: Number.parseInt(hex[1] + hex[1], 16),
      b: Number.parseInt(hex[2] + hex[2], 16),
    };
  }
  return { r: 207, g: 48, b: 41 };
}

function drawCrown(
  ctx: CanvasRenderingContext2D,
  center: { x: number; y: number },
  radius: number,
  color: string,
) {
  const w = radius * 2.1;
  const h = radius * 1.45;
  const left = center.x - w / 2;
  const right = center.x + w / 2;
  const top = center.y - h / 2;
  const bottom = center.y + h / 2;
  const baseTop = bottom - h * 0.22;

  ctx.save();
  ctx.fillStyle = color;
  // Crown body (3 main peaks)
  ctx.beginPath();
  ctx.moveTo(left + w * 0.1, baseTop - h * 0.06);
  ctx.lineTo(left, top + h * 0.25);
  ctx.lineTo(left + w * 0.3, top + h * 0.56);
  ctx.lineTo(center.x, top + h * 0.08);
  ctx.lineTo(right - w * 0.3, top + h * 0.56);
  ctx.lineTo(right, top + h * 0.25);
  ctx.lineTo(right - w * 0.1, baseTop - h * 0.06);
  ctx.closePath();
  ctx.fill();

  // Base band
  ctx.fillRect(left + w * 0.09, baseTop, w * 0.82, h * 0.22);

  // Small round finials on peaks
  const dotR = Math.max(1.8, radius * 0.14);
  for (const pt of [
    { x: left, y: top + h * 0.22 },
    { x: center.x, y: top + h * 0.05 },
    { x: right, y: top + h * 0.22 },
  ]) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, dotR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLeftLogo(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  box: { x: number; y: number; width: number; height: number },
  tintColor: string,
  tint: boolean,
) {
  const imgW = img.naturalWidth || img.width || box.width;
  const imgH = img.naturalHeight || img.height || box.height;
  const scale = Math.min(box.width / Math.max(1, imgW), box.height / Math.max(1, imgH));
  const drawW = Math.max(1, imgW * scale);
  const drawH = Math.max(1, imgH * scale);
  const dx = box.x + (box.width - drawW) / 2;
  const dy = box.y + (box.height - drawH) / 2;

  if (
    tint &&
    typeof document !== "undefined" &&
    !(img as unknown as { __svgVirtual?: boolean }).__svgVirtual
  ) {
    const offscreen = document.createElement("canvas");
    offscreen.width = Math.max(1, Math.round(drawW));
    offscreen.height = Math.max(1, Math.round(drawH));
    try {
      const octx = offscreen.getContext("2d");
      if (octx) {
        octx.drawImage(img, 0, 0, offscreen.width, offscreen.height);
        octx.globalCompositeOperation = "source-in";
        octx.fillStyle = tintColor;
        octx.fillRect(0, 0, offscreen.width, offscreen.height);
        ctx.drawImage(offscreen, dx, dy, drawW, drawH);
        return;
      }
    } finally {
      offscreen.width = 0;
      offscreen.height = 0;
    }
  }
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function drawSignatureBarStamp<T extends { key: string; content: string; style: TextConfig }>(
  ctx: CanvasRenderingContext2D,
  config: SealConfig,
  layers: T[],
  rowHeight: (layer: T) => number,
  baseCenterX: number,
  maxWidthOverride: number | null,
) {
  const availW = Math.max(20, maxWidthOverride ?? (config.width - config.borderWidth * 2 - 28));
  const mainLayer = layers.find(l => l.key === "mainText");
  const subLayer = layers.find(l => l.key === "subText") ?? layers.find(l => l.key === "code");

  if (mainLayer) {
    const mainContent = isSealScriptFont(mainLayer.style.fontFamily)
      ? resolveSealScriptText(mainLayer.content)
      : mainLayer.content;
    const mainH = rowHeight(mainLayer);
    const mainY = config.borderWidth + 14 + mainH / 2 + (mainLayer.style.offsetY ?? 0);
    drawRows(
      ctx,
      mainContent,
      baseCenterX + (mainLayer.style.offsetX ?? 0),
      mainY,
      mainLayer.style,
      mainLayer.style.color ?? config.color,
      availW,
    );
  }

  const subH = subLayer ? rowHeight(subLayer) : 20;
  const lineY = config.height - config.borderWidth - Math.max(40, subH + 20);
  ctx.save();
  ctx.strokeStyle = config.borderColor;
  ctx.lineWidth = Math.max(1.5, config.borderWidth * 0.42);
  ctx.beginPath();
  ctx.moveTo(baseCenterX - availW / 2, lineY);
  ctx.lineTo(baseCenterX + availW / 2, lineY);
  ctx.stroke();
  ctx.restore();

  if (subLayer) {
    const subContent = isSealScriptFont(subLayer.style.fontFamily)
      ? resolveSealScriptText(subLayer.content)
      : subLayer.content;
    const subY = lineY + subH / 2 + 10 + (subLayer.style.offsetY ?? 0);
    drawRows(
      ctx,
      subContent,
      baseCenterX + (subLayer.style.offsetX ?? 0),
      subY,
      subLayer.style,
      subLayer.style.color ?? config.color,
      availW,
    );
  }
}

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 4,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";

  const pushWrappedToken = (token: string) => {
    const chars = splitGraphemes(token);
    let chunk = "";
    for (let c = 0; c < chars.length; c++) {
      const ch = chars[c];
      const next = chunk + ch;
      if (chunk && ctx.measureText(next).width > maxWidth) {
        if (lines.length >= maxLines - 1) {
          chunk += chars.slice(c).join("");
          break;
        }
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk = next;
      }
    }
    current = chunk;
  };

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (!current) {
      if (ctx.measureText(word).width <= maxWidth || lines.length >= maxLines - 1) {
        current = word;
      } else {
        pushWrappedToken(word);
      }
      continue;
    }

    const candidate = `${current} ${word}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (lines.length >= maxLines - 1) {
      current = [current, ...words.slice(i)].join(" ");
      break;
    } else {
      lines.push(current);
      if (ctx.measureText(word).width <= maxWidth || lines.length >= maxLines - 1) {
        current = word;
      } else {
        pushWrappedToken(word);
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawTableStamp(ctx: CanvasRenderingContext2D, config: SealConfig) {
  const bw = config.borderWidth;
  const innerLeft = bw;
  const innerTop = bw;
  const innerWidth = Math.max(20, config.width - bw * 2);
  const innerHeight = Math.max(20, config.height - bw * 2);
  const fontFamily = config.mainTextConfig?.fontFamily || "Arial, sans-serif";
  const headerColor = config.mainTextConfig?.color ?? config.color;
  const bodyColor = config.color;
  const rows = [...(config.tableRows ?? [])];
  const rawCode = config.code?.trim() ?? "";
  const codeShownInRows = Boolean(
    rawCode && rows.some((r) => r.value.includes(rawCode)),
  );
  const effectiveSubText = [config.subText?.trim(), !codeShownInRows ? rawCode : ""]
    .filter(Boolean)
    .join(" · ");
  const hasSub = Boolean(effectiveSubText);
  const disclaimer = config.disclaimerText?.trim() ?? "";

  if (config.date?.trim() && !rows.some((r) => /datum|date|日付|日期/i.test(r.label))) {
    const isGerman =
      config.dateLocale === "de" ||
      config.regionVariant === "DE" ||
      config.regionVariant === "AT" ||
      config.regionVariant === "CH";
    rows.push({ label: isGerman ? "Datum" : "Date", value: config.date.trim() });
  }
  const rowCount = Math.max(1, rows.length);
  const headerHeight = Math.max(36, Math.min(innerHeight * (hasSub ? 0.24 : 0.2), hasSub ? 90 : 70));
  const footerHeight = disclaimer ? Math.max(36, Math.min(innerHeight * 0.22, 84)) : 0;
  const gridTop = innerTop + headerHeight;
  const gridBottom = innerTop + innerHeight - footerHeight;
  const gridHeight = Math.max(20, gridBottom - gridTop);
  const rowWeights = rows.map((r) => (r.options && r.options.length > 2 ? 1.55 : 1));
  const totalWeight = rowWeights.reduce((a, b) => a + b, 0);
  const cellPad = Math.max(10, Math.round(innerWidth * 0.024));
  const avgRowHeight = gridHeight / Math.max(1, rowCount);
  const baseCellFontSize = Math.max(11, Math.min(21, Math.round(avgRowHeight * 0.44)));
  const resolvedFontFamily = resolveCanvasFontFamily(fontFamily).cssFamily;
  let labelWidth = Math.round(innerWidth * 0.38);
  if (rows.length > 0) {
    ctx.save();
    ctx.font = `bold ${baseCellFontSize}px ${resolvedFontFamily}`;
    const maxLabelW = Math.max(0, ...rows.map((r) => ctx.measureText(r.label).width));
    ctx.restore();
    const minNeededLabelW = Math.ceil(maxLabelW + cellPad * 2.4);
    if (minNeededLabelW > labelWidth) {
      labelWidth = Math.min(Math.round(innerWidth * 0.44), minNeededLabelW);
    }
  }
  const valueWidth = innerWidth - labelWidth;
  const splitX = innerLeft + labelWidth;

  ctx.save();
  // Header text
  const headerFontSize = Math.min(config.mainTextConfig?.fontSize || 28, Math.round(headerHeight * (hasSub ? 0.44 : 0.56)));
  ctx.fillStyle = headerColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${headerFontSize}px ${resolvedFontFamily}`;
  const titleW = ctx.measureText(config.mainText).width;
  const titleScale = Math.min(1, (innerWidth - 24) / Math.max(1, titleW));
  ctx.save();
  ctx.translate(innerLeft + innerWidth / 2, innerTop + headerHeight * (hasSub ? 0.38 : 0.5));
  if (titleScale < 1) ctx.scale(titleScale, titleScale);
  ctx.fillText(config.mainText, 0, 0);
  ctx.restore();

  if (hasSub) {
    const subStyle = config.subTextConfig;
    const subSize = Math.min(subStyle?.fontSize || 16, Math.round(headerHeight * 0.28));
    ctx.fillStyle = subStyle?.color ?? bodyColor;
    ctx.font = `${subSize}px ${resolveCanvasFontFamily(subStyle?.fontFamily || fontFamily).cssFamily}`;
    const subW = ctx.measureText(effectiveSubText).width;
    const subScale = Math.min(1, (innerWidth - 24) / Math.max(1, subW));
    ctx.save();
    ctx.translate(innerLeft + innerWidth / 2, innerTop + headerHeight * 0.76);
    if (subScale < 1) ctx.scale(subScale, subScale);
    ctx.fillText(effectiveSubText, 0, 0);
    ctx.restore();
  }

  // Header divider & vertical split line
  ctx.strokeStyle = config.borderColor;
  ctx.lineWidth = Math.max(2, bw * 0.6);
  ctx.beginPath();
  ctx.moveTo(innerLeft, gridTop);
  ctx.lineTo(innerLeft + innerWidth, gridTop);
  ctx.stroke();

  ctx.lineWidth = Math.max(1.2, bw * 0.35);
  ctx.beginPath();
  ctx.moveTo(splitX, gridTop);
  ctx.lineTo(splitX, gridBottom);
  ctx.stroke();

  let cursorY = gridTop;
  rows.forEach((row, index) => {
    const thisRowHeight = (gridHeight * rowWeights[index]) / totalWeight;
    const rowTop = cursorY;
    const rowMidY = rowTop + thisRowHeight / 2;
    cursorY += thisRowHeight;
    const cellFontSize = Math.max(11, Math.min(baseCellFontSize, Math.round(thisRowHeight * 0.42)));

    if (index > 0) {
      ctx.strokeStyle = config.borderColor;
      ctx.lineWidth = Math.max(1.2, bw * 0.35);
      ctx.beginPath();
      ctx.moveTo(innerLeft, rowTop);
      ctx.lineTo(innerLeft + innerWidth, rowTop);
      ctx.stroke();
    }

    // Label cell
    ctx.fillStyle = bodyColor;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${cellFontSize}px ${resolvedFontFamily}`;
    const lw = ctx.measureText(row.label).width;
    const lScale = Math.min(1, (labelWidth - cellPad * 2) / Math.max(1, lw));
    ctx.save();
    ctx.translate(innerLeft + cellPad, rowMidY);
    if (lScale < 1) ctx.scale(lScale, lScale);
    ctx.fillText(row.label, 0, 0);
    ctx.restore();

    // Value cell: supports zero-code exclusive radio groups (row.options) OR inline [ ] / [✓] / [x] tokens
    const isDateRow = /datum|date|日付|日期|obsolete|expir/i.test(row.label);
    const valColor = isDateRow ? (config.dateConfig?.color ?? bodyColor) : bodyColor;
    ctx.fillStyle = valColor;
    ctx.strokeStyle = valColor;
    ctx.font = `${isDateRow && config.dateConfig?.bold ? "bold " : ""}${cellFontSize}px ${resolvedFontFamily}`;

    const hasRadioOptions = Array.isArray(row.options) && row.options.length > 0 && !/\[(?:\s|✓|x|X)?\]/.test(row.value);
    if (hasRadioOptions) {
      const opts = row.options!.filter((o) => o.trim());
      const cols = opts.length > 2 ? 2 : opts.length;
      const gridRows = Math.ceil(opts.length / Math.max(1, cols));
      const subRowH = thisRowHeight / Math.max(1, gridRows);
      const colW = (valueWidth - cellPad * 2) / Math.max(1, cols);
      const baseOptFontSize = Math.max(10, Math.min(cellFontSize, Math.round(subRowH * 0.56)));
      const baseBoxSize = Math.max(9, Math.round(baseOptFontSize * 0.78));
      const baseBoxGap = Math.round(baseOptFontSize * 0.32);
      const colGutter = cols > 1 ? 14 : 6;
      const activeNorm = row.value.trim().toLowerCase();

      ctx.font = `bold ${baseOptFontSize}px ${resolvedFontFamily}`;
      const minGroupScale = opts.reduce((minS, opt) => {
        const textMaxW = Math.max(16, colW - baseBoxSize - baseBoxGap - colGutter);
        const tw = ctx.measureText(opt).width;
        return Math.min(minS, textMaxW / Math.max(1, tw));
      }, 1);
      const optFontSize = Math.max(8, Number((baseOptFontSize * minGroupScale).toFixed(2)));
      const boxSize = Math.max(8, Math.round(optFontSize * 0.78));
      const boxGap = Math.max(3, Math.round(optFontSize * 0.32));

      ctx.font = `bold ${optFontSize}px ${resolvedFontFamily}`;
      opts.forEach((opt, oi) => {
        const c = oi % cols;
        const r = Math.floor(oi / cols);
        const cx = splitX + cellPad + c * colW;
        const cy = rowTop + (r + 0.5) * subRowH;
        const checked = opt.trim().toLowerCase() === activeNorm;
        const textMaxW = Math.max(16, colW - boxSize - boxGap - colGutter);
        const tw = ctx.measureText(opt).width;
        const tScale = Math.min(1, textMaxW / Math.max(1, tw));

        ctx.save();
        ctx.translate(cx, cy);
        ctx.lineWidth = Math.max(1.2, boxSize * 0.13);
        ctx.strokeRect(0, -boxSize / 2, boxSize, boxSize);
        if (checked) {
          ctx.beginPath();
          ctx.moveTo(boxSize * 0.18, 0);
          ctx.lineTo(boxSize * 0.42, boxSize * 0.28);
          ctx.lineTo(boxSize * 0.84, -boxSize * 0.28);
          ctx.stroke();
        }
        ctx.translate(boxSize + boxGap, 0);
        if (tScale < 1) ctx.scale(tScale, tScale);
        ctx.fillText(opt, 0, 0);
        ctx.restore();
      });
    } else if (/\[(?:\s|✓|x|X)?\]/.test(row.value)) {
      const tokens = row.value.split(/(\[(?:\s|✓|x|X)?\])/g).filter(Boolean);
      const boxSize = Math.max(10, Math.round(cellFontSize * 0.72));
      const boxGap = Math.round(cellFontSize * 0.25);
      const totalW = tokens.reduce((sum, tok) => {
        if (/^\[(?:\s|✓|x|X)?\]$/.test(tok)) return sum + boxSize + boxGap;
        return sum + ctx.measureText(tok).width;
      }, 0);
      const vScale = Math.min(1, (valueWidth - cellPad * 2) / Math.max(1, totalW));
      ctx.save();
      ctx.translate(splitX + cellPad, rowMidY);
      if (vScale < 1) ctx.scale(vScale, vScale);
      let cursorX = 0;
      for (const tok of tokens) {
        if (/^\[(?:\s|✓|x|X)?\]$/.test(tok)) {
          const checked = /[✓xX]/.test(tok);
          ctx.lineWidth = Math.max(1.2, boxSize * 0.12);
          ctx.strokeRect(cursorX, -boxSize / 2, boxSize, boxSize);
          if (checked) {
            ctx.beginPath();
            ctx.moveTo(cursorX + boxSize * 0.2, 0);
            ctx.lineTo(cursorX + boxSize * 0.42, boxSize * 0.26);
            ctx.lineTo(cursorX + boxSize * 0.82, -boxSize * 0.28);
            ctx.stroke();
          }
          cursorX += boxSize + boxGap;
        } else {
          ctx.fillText(tok, cursorX, 0);
          cursorX += ctx.measureText(tok).width;
        }
      }
      ctx.restore();
    } else {
      const availValW = Math.max(16, valueWidth - cellPad * 2);
      const rawText = row.value;
      const vw = ctx.measureText(rawText).width;
      const explicitLines = rawText.includes("\n") ? rawText.split(/\r?\n/).filter((l) => l.length > 0) : null;
      const shouldWrap = Boolean(explicitLines && explicitLines.length > 1) || vw > availValW * 1.18;
      if (shouldWrap && thisRowHeight >= 26) {
        const wrapFontSize = Math.max(9, Math.min(cellFontSize - 2, Math.floor(thisRowHeight * 0.36)));
        ctx.font = `${isDateRow && config.dateConfig?.bold ? "bold " : ""}${wrapFontSize}px ${resolvedFontFamily}`;
        const lines = explicitLines
          ? explicitLines.slice(0, 2)
          : wrapCanvasLines(ctx, rawText, availValW, 2);
        const lineGap = Math.max(2, Math.round(wrapFontSize * 0.22));
        const stepY = wrapFontSize + lineGap;
        lines.forEach((line, li) => {
          const ly = rowMidY + (li - (lines.length - 1) / 2) * stepY;
          const lwLine = ctx.measureText(line).width;
          const lScale = Math.min(1, availValW / Math.max(1, lwLine));
          ctx.save();
          ctx.translate(splitX + cellPad, ly);
          if (lScale < 1) ctx.scale(lScale, lScale);
          ctx.fillText(line, 0, 0);
          ctx.restore();
        });
      } else {
        const vScale = Math.min(1, availValW / Math.max(1, vw));
        ctx.save();
        ctx.translate(splitX + cellPad, rowMidY);
        if (vScale < 1) ctx.scale(vScale, vScale);
        ctx.fillText(rawText, 0, 0);
        ctx.restore();
      }
    }
  });

  if (disclaimer && footerHeight > 0) {
    ctx.strokeStyle = config.borderColor;
    ctx.lineWidth = Math.max(1.4, bw * 0.45);
    ctx.beginPath();
    ctx.moveTo(innerLeft, gridBottom);
    ctx.lineTo(innerLeft + innerWidth, gridBottom);
    ctx.stroke();

    const discFontSize = Math.max(9, Math.min(12, Math.round(footerHeight * 0.21)));
    ctx.fillStyle = bodyColor;
    ctx.font = `${discFontSize}px ${resolvedFontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const maxW = Math.max(40, innerWidth - cellPad * 2);
    const lines = wrapCanvasLines(ctx, disclaimer, maxW, 3);
    const lineH = discFontSize * 1.32;
    const totalTextH = lines.length * lineH;
    const startY = gridBottom + (footerHeight - totalTextH) / 2 + lineH / 2;
    lines.forEach((line, idx) => {
      const lw = ctx.measureText(line).width;
      const scale = Math.min(1, maxW / Math.max(1, lw));
      ctx.save();
      ctx.translate(innerLeft + cellPad, startY + idx * lineH);
      if (scale < 1) ctx.scale(scale, scale);
      ctx.fillText(line, 0, 0);
      ctx.restore();
    });
  }

  ctx.restore();
}

const VERTICAL_ROTATE_CHARS = new Set([
  "ー", "ｰ", "—", "―", "–", "‐", "-", "−", "〜", "～", "…", "‥", "=", "＝",
  "(", ")", "（", "）", "[", "]", "［", "］", "{", "}", "｛", "｝",
  "「", "」", "『", "』", "【", "】", "〔", "〕", "〈", "〉", "《", "》",
  "«", "»", "<", ">",
]);

/**
 * Returns true when a character (such as Japanese katakana prolonged sound mark `ー`
 * or parentheses/brackets/dashes) must be rotated 90° clockwise in vertical writing.
 */
export function shouldRotateInVerticalLayout(char: string): boolean {
  return VERTICAL_ROTATE_CHARS.has(char);
}

function getOpticalVerticalOffset(
  ctx: CanvasRenderingContext2D,
  sampleText: string,
  fontSize: number,
): number {
  const glyphs = splitGraphemes(sampleText).filter((g) => !/\s/.test(g));
  if (glyphs.length === 0) return 0;
  let sumDy = 0;
  let count = 0;
  for (const g of glyphs) {
    const m = ctx.measureText(g);
    if (
      typeof m.actualBoundingBoxAscent === "number" &&
      Number.isFinite(m.actualBoundingBoxAscent) &&
      typeof m.actualBoundingBoxDescent === "number" &&
      Number.isFinite(m.actualBoundingBoxDescent)
    ) {
      sumDy += (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      count++;
    }
  }
  if (count === 0) return 0;
  const avg = sumDy / count;
  const maxClamp = fontSize * 0.18;
  return Math.max(-maxClamp, Math.min(maxClamp, avg));
}

function drawRows(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, style: TextConfig, color: string, maxWidth: number, maxHeight = Infinity, circleInscribedRadius?: number, centerLeftBlock = false) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const resolvedStyleFont = resolveCanvasFontFamily(style.fontFamily).cssFamily;
  if (style.layout === "line" && text.includes("\n")) {
    const lines = text.split("\n");
    const lineGap = style.lineSpacing ?? Math.round(style.fontSize * 0.25);
    const stepY = style.fontSize + lineGap;
    const isLeft = style.align === "left";
    const rtl = isRtlText(text);
    const wordSpacing = !rtl ? Math.max(0, style.wordSpacing ?? 0) : 0;
    if (rtl && "direction" in ctx) {
      ctx.direction = "rtl";
    }
    const lineWidths = lines.map((line, idx) => {
      const weight = style.bold && idx === 0 ? "bold " : "";
      ctx.font = `${weight}${style.fontSize}px ${resolvedStyleFont}`;
      if (wordSpacing > 0) {
        const segs = splitGraphemes(line);
        const charW = segs.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0);
        return charW + Math.max(0, segs.length - 1) * wordSpacing;
      }
      return ctx.measureText(line).width;
    });
    const maxLineW = Math.max(1, ...lineWidths);
    const totalH = lines.length * style.fontSize + Math.max(0, lines.length - 1) * lineGap;
    const scale = Math.min(1, maxWidth / maxLineW, maxHeight / Math.max(1, totalH));
    lines.forEach((line, idx) => {
      const weight = style.bold && idx === 0 ? "bold " : "";
      ctx.font = `${weight}${style.fontSize}px ${resolvedStyleFont}`;
      const baseline = y + (idx - (lines.length - 1) / 2) * stepY * scale;
      ctx.save();
      if (isLeft) {
        ctx.textAlign = rtl ? "right" : "left";
        const spanW = centerLeftBlock ? Math.min(maxWidth, maxLineW * scale) : maxWidth;
        ctx.translate(rtl ? x + spanW / 2 : x - spanW / 2, baseline);
      } else {
        ctx.translate(x, baseline);
      }
      if (scale < 1) ctx.scale(scale, scale);
      if (wordSpacing > 0) {
        const segs = splitGraphemes(line);
        const lineW = lineWidths[idx];
        let cursor = isLeft ? 0 : -lineW / 2;
        ctx.textAlign = "left";
        for (const ch of segs) {
          ctx.fillText(ch, cursor, 0);
          cursor += ctx.measureText(ch).width + wordSpacing;
        }
      } else {
        ctx.fillText(line, 0, 0);
      }
      ctx.restore();
    });
    ctx.restore();
    return;
  }
  ctx.font = `${style.bold ? "bold " : ""}${style.fontSize}px ${resolvedStyleFont}`;
  // Render RTL single-line text natively without splitting characters so Arabic ligatures stay connected.
  if (style.layout === "line" && isRtlText(text)) {
    if ("direction" in ctx) {
      ctx.direction = "rtl";
    }
    const measured = Math.max(1, ctx.measureText(text).width);
    const scale = Math.min(1, maxWidth / measured);
    ctx.translate(x, y);
    if (scale < 1) ctx.scale(scale, scale);
    ctx.fillText(text, 0, 0);
    ctx.restore();
    return;
  }
  const chars = splitGraphemes(text);
  if (style.layout === "vertical" || style.layout === "column") {
    const rows = style.layout === "column" ? chars.length : Math.ceil(Math.sqrt(chars.length));
    const columns = Math.ceil(chars.length / rows);
    const effectiveWordSpacing =
      style.layout === "column" && circleInscribedRadius && chars.length === 2 && (style.wordSpacing ?? 0) === 0
        ? Math.round(style.fontSize * 0.06)
        : (style.wordSpacing ?? 0);
    const stepX = style.fontSize + (style.lineSpacing ?? 0);
    const stepY = style.fontSize + effectiveWordSpacing;
    const totalW = (columns - 1) * stepX + style.fontSize;
    const totalH = (rows - 1) * stepY + style.fontSize;
    let scale = Math.min(1, maxWidth / Math.max(1, totalW), maxHeight / Math.max(1, totalH));
    if (circleInscribedRadius && circleInscribedRadius > 0) {
      const halfDiag = Math.hypot(totalW / 2, totalH / 2);
      if (halfDiag > circleInscribedRadius) {
        scale = Math.min(scale, circleInscribedRadius / halfDiag);
      }
    }
    const opticalDy = getOpticalVerticalOffset(ctx, text, style.fontSize);
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const fullColSpan = (rows - 1) * stepY;

    // Distribute 10-char (or similar sparse-tail) 3+ column vertical seals more evenly (e.g. 4-3-3 instead of 4-4-2).
    let colCounts: number[] | null = null;
    if (style.layout === "vertical" && columns >= 3) {
      const rem = chars.length % rows;
      if (rem > 0 && rem <= Math.floor(rows / 2)) {
        const base = Math.floor(chars.length / columns);
        const extraCols = chars.length % columns;
        colCounts = Array.from({ length: columns }, (_, c) => (c < extraCols ? base + 1 : base));
      }
    }

    let cursorIdx = 0;
    for (let column = 0; column < columns; column++) {
      const charsInCol = colCounts
        ? colCounts[column]
        : column === columns - 1
          ? chars.length - column * rows
          : rows;
      const cx = ((columns - 1) / 2 - column) * stepX;
      const partialSpan =
        charsInCol === 2 && rows >= 4
          ? fullColSpan * 0.56
          : charsInCol < rows
            ? fullColSpan * 0.74
            : fullColSpan;
      for (let rowInCol = 0; rowInCol < charsInCol && cursorIdx < chars.length; rowInCol++) {
        const char = chars[cursorIdx++];
        let cy: number;
        if (style.layout === "vertical" && charsInCol < rows && columns > 1) {
          cy = charsInCol === 1
            ? 0
            : -partialSpan / 2 + (rowInCol / (charsInCol - 1)) * partialSpan;
        } else {
          cy = (rowInCol - (rows - 1) / 2) * stepY;
        }
        if (shouldRotateInVerticalLayout(char)) {
          ctx.save();
          ctx.translate(cx, cy + opticalDy);
          ctx.rotate(Math.PI / 2);
          ctx.fillText(char, 0, 0);
          ctx.restore();
        } else {
          ctx.fillText(char, cx, cy + opticalDy);
        }
      }
    }
    ctx.restore();
    return;
  }
  const columns = style.layout === "grid" ? Math.ceil(Math.sqrt(chars.length)) : chars.length;
  const count = Math.ceil(chars.length / columns);
  const applyOptical =
    style.layout === "grid" || /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(text);
  const opticalDy = applyOptical ? getOpticalVerticalOffset(ctx, text, style.fontSize) : 0;
  for (let row = 0; row < count; row++) {
    const line = chars.slice(row * columns, (row + 1) * columns);
    const spacing = style.wordSpacing ?? 0;
    const widths = line.map(char => ctx.measureText(char).width);
    const width = widths.reduce((sum, w) => sum + w, 0) + (line.length - 1) * spacing;
    const scale = Math.min(1, maxWidth / Math.max(1, width));
    const baseline = y + (row - (count - 1) / 2) * (style.fontSize + (style.lineSpacing ?? 0));
    ctx.save();
    ctx.translate(x, baseline);
    ctx.scale(scale, scale);
    let cursor = -width / 2;
    line.forEach((char, index) => {
      ctx.fillText(char, cursor + widths[index] / 2, opticalDy);
      cursor += widths[index] + spacing;
    });
    ctx.restore();
  }
  ctx.restore();
}

function drawTextOnArc(
  ctx: CanvasRenderingContext2D,
  text: string,
  center: { x: number; y: number },
  radii: { x: number; y: number },
  config: {
    fontFamily: string;
    fontSize: number;
    bold?: boolean;
    spacing?: number;
    wordSpacing?: number;
    offsetY: number;
  },
  isUpperArc: boolean,
  color: string,
  arcPaddingRad = 0,
  maxSpanRad = Math.PI,
  outline = false,
) {
  const rtl = isRtlText(text);
  // For RTL scripts (Arabic/Hebrew), keep words intact so cursive ligatures stay joined,
  // and reverse token order along the left-to-right arc path so it reads right-to-left.
  const chars = rtl
    ? text.trim().split(/(\s+)/).filter((part) => part.length > 0).reverse()
    : splitGraphemes(text);
  const spacing = (config.spacing ?? 2) + (config.wordSpacing ?? 0);

  ctx.save();
  const fontFamily = resolveCanvasFontFamily(config.fontFamily).cssFamily;
  ctx.font = `${config.bold ? "bold " : ""}${config.fontSize}px ${fontFamily}`;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, config.fontSize * 0.055);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (rtl && "direction" in ctx) {
    ctx.direction = "rtl";
  }

  // Use the actual glyph widths: CJK characters are often much wider than
  // Latin characters, so a fixed 0.6em estimate makes adjacent glyphs overlap.
  // Collapse double wordSpacing around whitespace so Korean/multi-word arcs stay balanced.
  const widths = chars.map((char) => {
    const raw = ctx.measureText(char).width;
    if (/^\s+$/.test(char)) {
      return Math.max(config.fontSize * 0.25, Math.min(raw, config.fontSize * 0.38));
    }
    return raw;
  });
  const gaps = chars.slice(0, -1).map((char, i) =>
    /^\s+$/.test(char) || /^\s+$/.test(chars[i + 1]) ? spacing * 0.45 : spacing,
  );
  const padRad = Math.max(0, Math.min(0.45, arcPaddingRad));
  const clampedMaxSpan = Math.max(0.4, Math.min(Math.PI * 1.85, maxSpanRad));
  const spanRad = Math.max(0.2, clampedMaxSpan - padRad * 2);
  const startOffset = (Math.PI - spanRad) / 2;
  // Sample the arc by arc length so wide ovals & wide circular arcs keep even glyph spacing.
  const steps = 120;
  const distances = [0];
  for (let i = 1; i <= steps; i++) {
    const mid = startOffset + (i - 0.5) * spanRad / steps;
    distances.push(distances[i - 1] + Math.hypot(radii.x * Math.sin(mid), radii.y * Math.cos(mid)) * spanRad / steps);
  }
  const length = distances[steps];
  const run = widths.reduce((sum, width) => sum + width, 0) + gaps.reduce((sum, g) => sum + g, 0);
  const scale = Math.min(1, length / Math.max(1, run));
  let cursor = (length - run * scale) / 2;
  let indexOnPath = 1;
  chars.forEach((char, index) => {
    const distance = cursor + widths[index] * scale / 2;
    while (indexOnPath < steps && distances[indexOnPath] < distance) indexOnPath++;
    const fraction = (distance - distances[indexOnPath - 1]) / (distances[indexOnPath] - distances[indexOnPath - 1]);
    const phase = startOffset + (indexOnPath - 1 + fraction) * spanRad / steps;
    const angle = isUpperArc ? Math.PI + phase : Math.PI - phase;
    cursor += (widths[index] + (gaps[index] ?? 0)) * scale;
    const x = center.x + radii.x * Math.cos(angle);
    const y = center.y + radii.y * Math.sin(angle) + config.offsetY;

    ctx.save();
    ctx.translate(x, y);
    const tangent = Math.atan2(radii.y * Math.cos(angle), -radii.x * Math.sin(angle));
    ctx.rotate(tangent + (isUpperArc ? 0 : Math.PI));
    if (scale < 1) ctx.scale(scale, scale);
    if (outline && typeof ctx.strokeText === "function") {
      ctx.strokeText(char, 0, 0);
    } else {
      ctx.fillText(char, 0, 0);
    }
    ctx.restore();
  });

  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  center: { x: number; y: number },
  radius: number,
  color: string,
) {
  const spikes = 5;
  const step = Math.PI / spikes;
  let rotation = -Math.PI / 2;

  ctx.save();
  ctx.beginPath();
  ctx.translate(center.x, center.y);
  ctx.moveTo(0, 0 - radius);

  for (let i = 0; i < spikes; i++) {
    const x = Math.cos(rotation) * radius;
    const y = Math.sin(rotation) * radius;
    ctx.lineTo(x, y);
    rotation += step;

    const innerX = Math.cos(rotation) * (radius / 2);
    const innerY = Math.sin(rotation) * (radius / 2);
    ctx.lineTo(innerX, innerY);
    rotation += step;
  }

  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function createPrng(seedText: string) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = (h >>> 0) || 0x5ea1cafe;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DISTRESSED_MASK_CACHE_MAX = 32;
const distressedMaskCache = new Map<string, HTMLCanvasElement>();

function getOrCreateDistressedMask(
  width: number,
  height: number,
  seedText: string,
  wear = 60,
  scratch = 35,
  smudge = 40,
): HTMLCanvasElement | null {
  const cw = Math.max(0, Math.min(100, Math.round(wear)));
  const cs = Math.max(0, Math.min(100, Math.round(scratch)));
  const cm = Math.max(0, Math.min(100, Math.round(smudge)));
  if (cw === 0 && cs === 0 && cm === 0) return null;
  const cacheKey = `${width}x${height}:${cw}:${cs}:${cm}:${seedText}`;
  const cached = distressedMaskCache.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    distressedMaskCache.delete(cacheKey);
    distressedMaskCache.set(cacheKey, cached);
    return cached;
  }

  const mask = document.createElement("canvas");
  mask.width = width;
  mask.height = height;
  const mctx = mask.getContext("2d");
  if (!mctx) return null;

  mctx.fillStyle = "#ffffff";
  mctx.fillRect(0, 0, width, height);
  mctx.globalCompositeOperation = "destination-out";

  const rand = createPrng(seedText);
  const area = width * height;
  const minSide = Math.min(width, height);

  // 1. Smudge / Ink-pad blotches (污渍: soft clouds & mottled fading)
  if (cm > 0) {
    const smudgeFactor = cm / 60;
    const clouds = Math.min(18, Math.max(3, Math.round(8 * smudgeFactor)));
    for (let i = 0; i < clouds; i++) {
      const cx = (0.08 + rand() * 0.84) * width;
      const cy = (0.08 + rand() * 0.84) * height;
      const rx = (0.06 + rand() * 0.14) * minSide;
      const ry = rx * (0.55 + rand() * 0.85);
      const alpha = Math.min(0.68, (0.12 + rand() * 0.24) * smudgeFactor);
      mctx.fillStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
      mctx.beginPath();
      mctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      mctx.fill();
    }

    const mottleAlphas = [0.08, 0.12, 0.16, 0.19].map((a) => Math.min(0.45, Number((a * smudgeFactor).toFixed(3))));
    const mottleBuckets: Array<Array<[number, number, number, number]>> = mottleAlphas.map(() => []);
    const mottles = Math.min(240, Math.max(30, Math.floor((area / 1500) * smudgeFactor)));
    for (let i = 0; i < mottles; i++) {
      const cx = rand() * width;
      const cy = rand() * height;
      const rx = (0.008 + rand() * 0.022) * minSide;
      const ry = rx * (0.55 + rand() * 0.9);
      const bucketIdx = Math.min(mottleAlphas.length - 1, Math.floor(rand() * mottleAlphas.length));
      mottleBuckets[bucketIdx].push([cx, cy, rx, ry]);
    }
    for (let b = 0; b < mottleAlphas.length; b++) {
      const list = mottleBuckets[b];
      if (list.length === 0) continue;
      mctx.fillStyle = `rgba(0,0,0,${mottleAlphas[b]})`;
      mctx.beginPath();
      for (let i = 0; i < list.length; i++) {
        const [cx, cy, rx, ry] = list[i];
        mctx.moveTo(cx + rx, cy);
        mctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      }
      mctx.fill();
    }
  }

  // 2. Wear / Dry-ink paper fiber pinholes + perimeter wear chips (磨损)
  if (cw > 0) {
    const wearFactor = cw / 60;
    const speckAlphas = [0.52, 0.68, 0.84, 0.96].map((a) =>
      Math.min(0.98, Number((a * Math.min(1.25, 0.65 + 0.35 * wearFactor)).toFixed(3))),
    );
    const speckBuckets: Array<Array<[number, number, number, number]>> = speckAlphas.map(() => []);
    const specks = Math.min(1100, Math.max(80, Math.floor((area / 320) * wearFactor)));
    for (let i = 0; i < specks; i++) {
      const cx = rand() * width;
      const cy = rand() * height;
      const r = (0.002 + rand() * 0.0048) * minSide;
      const bucketIdx = Math.min(speckAlphas.length - 1, Math.floor(rand() * speckAlphas.length));
      const ry = r * (0.6 + rand() * 0.9);
      speckBuckets[bucketIdx].push([cx, cy, r, ry]);
    }
    for (let b = 0; b < speckAlphas.length; b++) {
      const list = speckBuckets[b];
      if (list.length === 0) continue;
      mctx.fillStyle = `rgba(0,0,0,${speckAlphas[b]})`;
      mctx.beginPath();
      for (let i = 0; i < list.length; i++) {
        const [cx, cy, rx, ry] = list[i];
        mctx.moveTo(cx + rx, cy);
        mctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      }
      mctx.fill();
    }

    mctx.fillStyle = "rgba(0,0,0,0.85)";
    mctx.beginPath();
    const chips = Math.max(8, Math.round(24 * wearFactor));
    for (let i = 0; i < chips; i++) {
      const side = i % 4;
      const t = 0.06 + rand() * 0.88;
      const px = side === 0 || side === 1 ? t * width : side === 2 ? rand() * minSide * 0.02 : width - rand() * minSide * 0.02;
      const py = side === 2 || side === 3 ? t * height : side === 0 ? rand() * minSide * 0.02 : height - rand() * minSide * 0.02;
      const cwPx = (0.008 + rand() * 0.016) * minSide;
      const chPx = (0.006 + rand() * 0.012) * minSide;
      const rx = cwPx / 2;
      const ry = chPx / 2;
      mctx.moveTo(px + rx, py);
      mctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    }
    mctx.fill();
  }

  // 3. Scratch / Crisp linear & diagonal surface scratches (划痕)
  if (cs > 0) {
    const scratchFactor = cs / 60;
    const scratches = Math.min(36, Math.max(4, Math.round(14 * scratchFactor)));
    mctx.lineCap = "round";
    for (let i = 0; i < scratches; i++) {
      const x1 = rand() * width;
      const y1 = rand() * height;
      const angle = (rand() - 0.5) * Math.PI * 0.72 + (i % 3 === 0 ? Math.PI * 0.35 : -Math.PI * 0.2);
      const len = (0.14 + rand() * 0.42) * minSide;
      const x2 = x1 + Math.cos(angle) * len;
      const y2 = y1 + Math.sin(angle) * len;
      const lw = Math.max(1.0, (0.0028 + rand() * 0.0065) * minSide);
      const alpha = Math.min(0.95, 0.55 + rand() * 0.4);
      mctx.strokeStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
      mctx.lineWidth = lw;
      mctx.beginPath();
      mctx.moveTo(x1, y1);
      mctx.lineTo(x2, y2);
      mctx.stroke();
    }
  }

  if (distressedMaskCache.size >= DISTRESSED_MASK_CACHE_MAX) {
    const oldestKey = distressedMaskCache.keys().next().value;
    if (oldestKey !== undefined) distressedMaskCache.delete(oldestKey);
  }
  distressedMaskCache.set(cacheKey, mask);
  return mask;
}

function applyDistressedMask(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  seedText: string,
  wear = 60,
  scratch = 35,
  smudge = 40,
) {
  const mask = getOrCreateDistressedMask(width, height, seedText, wear, scratch, smudge);
  if (!mask) return;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask, 0, 0);
  ctx.restore();
}

const loadedSealScriptGlyphs = new Set<string>();
const pendingSealScriptLoads = new Map<string, Promise<boolean>>();
let ebasStylesheetPromise: Promise<void> | null = null;

function ensureEbasStylesheetLoaded(): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  if (ebasStylesheetPromise) return ebasStylesheetPromise;
  const existing = document.querySelector<HTMLLinkElement>('link[data-ebas-font="true"]');
  if (existing && existing.sheet) {
    ebasStylesheetPromise = Promise.resolve();
    return ebasStylesheetPromise;
  }
  ebasStylesheetPromise = new Promise<void>((resolve) => {
    let settled = false;
    const finish = (failed = false) => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      if (failed) {
        ebasStylesheetPromise = null;
        link.remove();
      }
      resolve();
    };
    const link = existing ?? document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/fonts/ebas/font.css";
    link.dataset.ebasFont = "true";
    const timer = typeof window !== "undefined" ? window.setTimeout(() => finish(true), 4000) : undefined;
    link.onload = () => finish(false);
    link.onerror = () => finish(true);
    if (!existing) {
      document.head.appendChild(link);
    }
  });
  return ebasStylesheetPromise;
}

function ensureSealScriptFontLoaded(sampleText: string): Promise<boolean> {
  if (typeof document === "undefined" || !document.fonts?.load) {
    return Promise.resolve(true);
  }
  const missingChars = Array.from(
    new Set(
      Array.from(sampleText).filter(
        (ch) => ch.trim().length > 0 && !loadedSealScriptGlyphs.has(ch),
      ),
    ),
  )
    .sort()
    .join("");
  if (!missingChars) {
    return Promise.resolve(true);
  }
  const existing = pendingSealScriptLoads.get(missingChars);
  if (existing) return existing;

  const promise = ensureEbasStylesheetLoaded()
    .then(() =>
      Promise.race([
        document.fonts.load('36px "EBAS"', missingChars),
        new Promise<FontFace[]>((resolve) => setTimeout(() => resolve([]), 4000)),
      ]),
    )
    .then((faces) => {
      const loaded = Array.isArray(faces) && faces.some((face) => face.status === "loaded");
      if (loaded) {
        for (const ch of missingChars) loadedSealScriptGlyphs.add(ch);
      }
      return loaded;
    })
    .catch(() => false)
    .finally(() => {
      pendingSealScriptLoads.delete(missingChars);
    });
  pendingSealScriptLoads.set(missingChars, promise);
  return promise;
}

function translateSealError(key: string, fallback: string): string {
  const fn = (
    globalThis as {
      __easySealTranslateError?: (k: string, f: string) => string;
    }
  ).__easySealTranslateError;
  return fn ? fn(key, fallback) : fallback;
}

const IMAGE_CACHE_MAX = 24;
const imageElementCache = new Map<string, Promise<HTMLImageElement>>();

function loadCachedImage(src: string): Promise<HTMLImageElement> {
  const existing = imageElementCache.get(src);
  if (existing) {
    imageElementCache.delete(src);
    imageElementCache.set(src, existing);
    return existing;
  }

  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      imageElementCache.delete(src);
      reject(
        new Error(
          translateSealError(
            "errors.sealImageLoadFailed",
            "Failed to load seal image",
          ),
        ),
      );
    };
    img.src = src;
  });

  if (imageElementCache.size >= IMAGE_CACHE_MAX) {
    const oldestKey = imageElementCache.keys().next().value;
    if (oldestKey !== undefined) imageElementCache.delete(oldestKey);
  }
  imageElementCache.set(src, promise);
  return promise;
}

function collectSealScriptSampleText(seal: SealTemplate): string {
  const sealScriptPairs: Array<[string | undefined, string | undefined]> = [
    [seal.config.mainTextConfig?.fontFamily, seal.config.mainText],
    [seal.config.subTextConfig?.fontFamily, seal.config.subText],
    [seal.config.codeConfig?.fontFamily, seal.config.code],
    [seal.config.dateConfig?.fontFamily, seal.config.date],
  ];
  return sealScriptPairs
    .filter(([font, text]) => Boolean(font && text && isSealScriptFont(font)))
    .map(([, text]) => resolveSealScriptText(text!))
    .join("");
}

export async function renderSealToCanvas(seal: SealTemplate, scale = 2): Promise<HTMLCanvasElement> {
  const sampleText = collectSealScriptSampleText(seal);

  if (sampleText) {
    await ensureSealScriptFontLoaded(sampleText);
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(seal.config.width * scale));
  canvas.height = Math.max(1, Math.round(seal.config.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error(
      translateSealError(
        "errors.sealCanvasCreateFailed",
        "Failed to create seal canvas",
      ),
    );
  }
  let icon: HTMLImageElement | undefined;
  const imageSource = seal.type === "imported" ? seal.config.importedImage :
    seal.config.centerIcon === "custom" ? seal.config.customIcon : undefined;
  if (imageSource) {
    icon = await loadCachedImage(imageSource);
  }
  let leftLogoImg: HTMLImageElement | undefined;
  if (seal.type === "rectangle" && seal.config.leftLogo) {
    leftLogoImg = await loadCachedImage(seal.config.leftLogo);
  }
  ctx.scale(scale, scale);
  if (seal.config.inkBleed && seal.type !== "imported") {
    ctx.shadowColor = seal.config.color;
    ctx.shadowBlur = Math.max(1.2, Math.min(seal.config.width, seal.config.height) * 0.008) * scale;
  }
  drawSeal(ctx, seal, icon, leftLogoImg);
  if (seal.config.inkBleed) {
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
  }
  if (seal.config.distressed && seal.type !== "imported") {
    const legacy = seal.config.distressedIntensity ?? 60;
    applyDistressedMask(
      ctx,
      canvas.width,
      canvas.height,
      `${seal.config.mainText}${seal.config.code ?? ""}`,
      seal.config.distressedWear ?? legacy,
      seal.config.distressedScratch ?? Math.round(legacy * 0.58),
      seal.config.distressedSmudge ?? Math.round(legacy * 0.67),
    );
  }
  return canvas;
}

/**
 * Renders a seal to exact target pixel dimensions. Uses supersampled rendering
 * + high-quality downscaling when shrinking below base canvas size or when
 * physical width/height aspect ratio differs from the base canvas.
 */
export async function renderSealToCanvasWithSize(
  seal: SealTemplate,
  targetWidth: number,
  targetHeight: number,
): Promise<HTMLCanvasElement> {
  const outW = Math.max(1, Math.round(targetWidth));
  const outH = Math.max(1, Math.round(targetHeight));
  const baseW = Math.max(1, seal.config.width);
  const baseH = Math.max(1, seal.config.height);
  const scaleX = outW / baseW;
  const scaleY = outH / baseH;
  const isDownscale = outW < baseW || outH < baseH;
  const isNonUniform = Math.abs(scaleX - scaleY) > 0.01;

  if (!isDownscale && !isNonUniform) {
    const rendered = await renderSealToCanvas(seal, scaleX);
    if (rendered.width === outW && rendered.height === outH) {
      return rendered;
    }
    const exact = document.createElement("canvas");
    exact.width = outW;
    exact.height = outH;
    const ectx = exact.getContext("2d");
    if (ectx) {
      ectx.imageSmoothingEnabled = true;
      ectx.imageSmoothingQuality = "high";
      ectx.drawImage(rendered, 0, 0, outW, outH);
      return exact;
    }
    return rendered;
  }

  const supersampleScale = Math.max(2, Math.ceil(Math.max(scaleX, scaleY)));
  const hiRes = await renderSealToCanvas(seal, supersampleScale);
  const outCanvas = document.createElement("canvas");
  outCanvas.width = outW;
  outCanvas.height = outH;
  const ctx = outCanvas.getContext("2d");
  if (!ctx) return hiRes;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(hiRes, 0, 0, outW, outH);
  return outCanvas;
}

const DATA_URL_CACHE_MAX = 48;
const sealDataUrlCache = new Map<string, Promise<string>>();

function fingerprintMediaUrl(value?: string): string | undefined {
  if (!value) return value;
  if (value.length <= 96) return value;
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${value.length}:${(hash >>> 0).toString(16)}`;
}

function getSealRenderCacheKey(seal: SealTemplate, scale: number): string {
  const compactConfig =
    seal.config.importedImage || seal.config.customIcon || seal.config.leftLogo
      ? {
          ...seal.config,
          importedImage: fingerprintMediaUrl(seal.config.importedImage),
          customIcon: fingerprintMediaUrl(seal.config.customIcon),
          leftLogo: fingerprintMediaUrl(seal.config.leftLogo),
        }
      : seal.config;
  return `${scale}:${seal.type}:${JSON.stringify(compactConfig)}`;
}

export async function sealToDataUrl(seal: SealTemplate, options: { scale?: number } = {}) {
  const scale = options.scale ?? 1;
  const cacheKey = getSealRenderCacheKey(seal, scale);
  const cached = sealDataUrlCache.get(cacheKey);
  if (cached) {
    sealDataUrlCache.delete(cacheKey);
    sealDataUrlCache.set(cacheKey, cached);
    return cached;
  }

  const promise = renderSealToCanvas(seal, scale)
    .then((canvas) => {
      const sampleText = collectSealScriptSampleText(seal);
      if (sampleText) {
        const allGlyphsLoaded = Array.from(sampleText).every(
          (ch) => ch.trim().length === 0 || loadedSealScriptGlyphs.has(ch),
        );
        if (!allGlyphsLoaded) {
          sealDataUrlCache.delete(cacheKey);
        }
      }
      return canvas.toDataURL("image/png");
    })
    .catch((err) => {
      sealDataUrlCache.delete(cacheKey);
      throw err;
    });

  if (sealDataUrlCache.size >= DATA_URL_CACHE_MAX) {
    const oldestKey = sealDataUrlCache.keys().next().value;
    if (oldestKey !== undefined) sealDataUrlCache.delete(oldestKey);
  }
  sealDataUrlCache.set(cacheKey, promise);
  return promise;
}
