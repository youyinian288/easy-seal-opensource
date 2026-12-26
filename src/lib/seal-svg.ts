import type { SealTemplate } from "@/types";
import { resolveCanvasFontFamily } from "@/utils/fontUtils";
import { drawSeal } from "./seal";
import { resolveSealPhysicalMm } from "./seal-dimensions";

interface ContextState {
  transforms: string[];
  fillStyle: string;
  strokeStyle: string;
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  globalCompositeOperation: GlobalCompositeOperation;
}

interface ParsedFont {
  bold: boolean;
  size: number;
  family: string;
}

const SAFE_SVG_HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const SAFE_SVG_RGB_COLOR_RE =
  /^rgba?\(\s*(?:\d{1,3}%?\s*,\s*){2}\d{1,3}%?(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i;
const SAFE_SVG_NAMED_COLOR_RE = /^[a-zA-Z]{3,20}$/;

function sanitizeSvgColor(value: string | undefined | null, fallback = "#c52d2c"): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (
    SAFE_SVG_HEX_COLOR_RE.test(trimmed) ||
    SAFE_SVG_RGB_COLOR_RE.test(trimmed) ||
    SAFE_SVG_NAMED_COLOR_RE.test(trimmed)
  ) {
    return trimmed;
  }
  return fallback;
}

const SAFE_SVG_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/i;

function isSafeSvgDataUrl(value: unknown): value is string {
  return typeof value === "string" && SAFE_SVG_DATA_URL_RE.test(value.trim());
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 1000) / 1000;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

function parseFont(fontSpec: string): ParsedFont {
  const match = fontSpec.trim().match(/^((?:(?:bold|italic)\s+)*)(\d+(?:\.\d+)?)px\s+([\s\S]+)$/i);
  if (!match) {
    return { bold: /\bbold\b/i.test(fontSpec), size: 16, family: "sans-serif" };
  }
  return {
    bold: Boolean(match[1] && /bold/i.test(match[1])),
    size: Number(match[2]) || 16,
    family: match[3].trim(),
  };
}

function hashSvgContent(parts: string[]): string {
  let hash = 0x811c9dc5;
  for (const part of parts) {
    for (let i = 0; i < part.length; i++) {
      hash ^= part.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
  }
  return (hash >>> 0).toString(36);
}

function mapFontFamily(rawFamily: string): { cssFamily: string; usesSealScript: boolean } {
  return resolveCanvasFontFamily(rawFamily);
}

function estimateCharWidth(char: string, fontSize: number): number {
  const cp = char.codePointAt(0) ?? 0;
  if (cp === 0x20 || cp === 0x09) return fontSize * 0.35;
  if (cp >= 0x2e80) return fontSize * 1.0;
  if (cp >= 0x41 && cp <= 0x5a) return fontSize * 0.68;
  if ((cp >= 0x61 && cp <= 0x7a) || (cp >= 0x30 && cp <= 0x39)) return fontSize * 0.56;
  if (":.,;!|'`".includes(char)) return fontSize * 0.35;
  return fontSize * 0.55;
}

class SvgCanvasContext {
  private stack: ContextState[] = [];
  private state: ContextState = {
    transforms: [],
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    font: "16px sans-serif",
    textAlign: "start",
    textBaseline: "alphabetic",
    globalCompositeOperation: "source-over",
  };
  private pathOps: string[] = [];
  private layers: Array<{ items: string[]; cutouts: string[] }> = [{ items: [], cutouts: [] }];
  public usesSealScript = false;

  get fillStyle(): string {
    return this.state.fillStyle;
  }
  set fillStyle(value: string) {
    this.state.fillStyle = value;
  }

  get strokeStyle(): string {
    return this.state.strokeStyle;
  }
  set strokeStyle(value: string) {
    this.state.strokeStyle = value;
  }

  get lineWidth(): number {
    return this.state.lineWidth;
  }
  set lineWidth(value: number) {
    this.state.lineWidth = value;
  }

  get font(): string {
    return this.state.font;
  }
  set font(value: string) {
    this.state.font = value;
  }

  get textAlign(): CanvasTextAlign {
    return this.state.textAlign;
  }
  set textAlign(value: CanvasTextAlign) {
    this.state.textAlign = value;
  }

  get textBaseline(): CanvasTextBaseline {
    return this.state.textBaseline;
  }
  set textBaseline(value: CanvasTextBaseline) {
    this.state.textBaseline = value;
  }

  get globalCompositeOperation(): GlobalCompositeOperation {
    return this.state.globalCompositeOperation;
  }
  set globalCompositeOperation(value: GlobalCompositeOperation) {
    this.state.globalCompositeOperation = value;
  }

  save(): void {
    this.stack.push({
      ...this.state,
      transforms: [...this.state.transforms],
    });
  }

  restore(): void {
    const prev = this.stack.pop();
    if (prev) this.state = prev;
  }

  translate(x: number, y: number): void {
    if (x === 0 && y === 0) return;
    this.state.transforms.push(`translate(${fmt(x)},${fmt(y)})`);
  }

  rotate(angleRad: number): void {
    if (angleRad === 0) return;
    const deg = (angleRad * 180) / Math.PI;
    this.state.transforms.push(`rotate(${fmt(deg)})`);
  }

  scale(sx: number, sy: number): void {
    if (sx === 1 && sy === 1) return;
    this.state.transforms.push(`scale(${fmt(sx)},${fmt(sy)})`);
  }

  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    if (a === 1 && b === 0 && c === 0 && d === 1 && e === 0 && f === 0) {
      this.state.transforms = [];
      return;
    }
    this.state.transforms = [`matrix(${fmt(a)},${fmt(b)},${fmt(c)},${fmt(d)},${fmt(e)},${fmt(f)})`];
  }

  beginPath(): void {
    this.pathOps = [];
  }

  moveTo(x: number, y: number): void {
    this.pathOps.push(`M${fmt(x)} ${fmt(y)}`);
  }

  lineTo(x: number, y: number): void {
    this.pathOps.push(`L${fmt(x)} ${fmt(y)}`);
  }

  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void {
    this.pathOps.push(`Q${fmt(cpx)} ${fmt(cpy)} ${fmt(x)} ${fmt(y)}`);
  }

  bezierCurveTo(cp1x: number, cp1y: number, cp2x: number, cp2y: number, x: number, y: number): void {
    this.pathOps.push(`C${fmt(cp1x)} ${fmt(cp1y)} ${fmt(cp2x)} ${fmt(cp2y)} ${fmt(x)} ${fmt(y)}`);
  }

  clip(): void {
    // No-op in lightweight SVG path recorder
  }

  closePath(): void {
    this.pathOps.push("Z");
  }

  rect(x: number, y: number, w: number, h: number): void {
    this.pathOps.push(`M${fmt(x)} ${fmt(y)}h${fmt(w)}v${fmt(h)}h${fmt(-w)}Z`);
  }

  arc(cx: number, cy: number, r: number, startAngle: number, endAngle: number, ccw = false): void {
    this.ellipse(cx, cy, r, r, 0, startAngle, endAngle, ccw);
  }

  ellipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rotation: number,
    startAngle: number,
    endAngle: number,
    ccw = false,
  ): void {
    if (rx <= 0 || ry <= 0) return;
    const sweep = ccw ? startAngle - endAngle : endAngle - startAngle;
    const absSweep = Math.abs(sweep);
    const pointAt = (angle: number) => {
      const lx = rx * Math.cos(angle);
      const ly = ry * Math.sin(angle);
      if (rotation === 0) {
        return { x: cx + lx, y: cy + ly };
      }
      const cosR = Math.cos(rotation);
      const sinR = Math.sin(rotation);
      return {
        x: cx + lx * cosR - ly * sinR,
        y: cy + lx * sinR + ly * cosR,
      };
    };

    const rotDeg = (rotation * 180) / Math.PI;
    const sweepFlag = ccw ? 0 : 1;

    if (absSweep >= Math.PI * 2 - 1e-5) {
      const p0 = pointAt(startAngle);
      const pMid = pointAt(startAngle + Math.PI);
      this.pathOps.push(
        `M${fmt(p0.x)} ${fmt(p0.y)}A${fmt(rx)} ${fmt(ry)} ${fmt(rotDeg)} 0 ${sweepFlag} ${fmt(pMid.x)} ${fmt(pMid.y)}A${fmt(rx)} ${fmt(ry)} ${fmt(rotDeg)} 0 ${sweepFlag} ${fmt(p0.x)} ${fmt(p0.y)}Z`,
      );
      return;
    }

    const pStart = pointAt(startAngle);
    const pEnd = pointAt(endAngle);
    const largeArc = absSweep > Math.PI ? 1 : 0;
    const cmd = this.pathOps.length === 0 ? "M" : "L";
    this.pathOps.push(
      `${cmd}${fmt(pStart.x)} ${fmt(pStart.y)}A${fmt(rx)} ${fmt(ry)} ${fmt(rotDeg)} ${largeArc} ${sweepFlag} ${fmt(pEnd.x)} ${fmt(pEnd.y)}`,
    );
  }

  private transformAttr(): string {
    return this.state.transforms.length > 0
      ? ` transform="${this.state.transforms.join(" ")}"`
      : "";
  }

  private pushElement(el: string): void {
    let current = this.layers[this.layers.length - 1];
    if (this.state.globalCompositeOperation === "destination-out") {
      current.cutouts.push(el);
    } else {
      if (current.cutouts.length > 0) {
        current = { items: [], cutouts: [] };
        this.layers.push(current);
      }
      current.items.push(el);
    }
  }

  private effectiveColor(color: string): string {
    return this.state.globalCompositeOperation === "destination-out"
      ? "#000000"
      : sanitizeSvgColor(color);
  }

  stroke(): void {
    if (this.pathOps.length === 0) return;
    const d = this.pathOps.join("");
    const color = escapeXml(this.effectiveColor(this.state.strokeStyle));
    this.pushElement(
      `<path d="${d}" fill="none" stroke="${color}" stroke-width="${fmt(this.state.lineWidth)}"${this.transformAttr()}/>`,
    );
  }

  fill(fillRule?: "nonzero" | "evenodd"): void {
    if (this.pathOps.length === 0) return;
    const d = this.pathOps.join("");
    const color = escapeXml(this.effectiveColor(this.state.fillStyle));
    const ruleAttr = fillRule === "evenodd" ? ' fill-rule="evenodd"' : "";
    this.pushElement(`<path d="${d}" fill="${color}"${ruleAttr}${this.transformAttr()}/>`);
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const color = escapeXml(this.effectiveColor(this.state.fillStyle));
    this.pushElement(
      `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="${color}"${this.transformAttr()}/>`,
    );
  }

  strokeRect(x: number, y: number, w: number, h: number): void {
    const color = escapeXml(this.effectiveColor(this.state.strokeStyle));
    this.pushElement(
      `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="none" stroke="${color}" stroke-width="${fmt(this.state.lineWidth)}"${this.transformAttr()}/>`,
    );
  }

  measureText(text: string): { width: number } {
    const parsed = parseFont(this.state.font);
    let width = 0;
    for (const ch of text) {
      width += estimateCharWidth(ch, parsed.size);
    }
    if (parsed.bold) width *= 1.05;
    return { width };
  }

  fillText(text: string, x: number, y: number): void {
    if (!text) return;
    const parsed = parseFont(this.state.font);
    const { cssFamily, usesSealScript } = mapFontFamily(parsed.family);
    if (usesSealScript) this.usesSealScript = true;

    const color = escapeXml(this.effectiveColor(this.state.fillStyle));
    const anchor =
      this.state.textAlign === "center"
        ? "middle"
        : this.state.textAlign === "right" || this.state.textAlign === "end"
          ? "end"
          : "start";
    const baseline =
      this.state.textBaseline === "middle"
        ? "central"
        : this.state.textBaseline === "top" || this.state.textBaseline === "hanging"
          ? "hanging"
          : "alphabetic";
    const weightAttr = parsed.bold ? ' font-weight="700"' : "";

    this.pushElement(
      `<text x="${fmt(x)}" y="${fmt(y)}" fill="${color}" font-family="${escapeXml(cssFamily)}" font-size="${fmt(parsed.size)}"${weightAttr} text-anchor="${anchor}" dominant-baseline="${baseline}"${this.transformAttr()}>${escapeXml(text)}</text>`,
    );
  }

  strokeText(text: string, x: number, y: number): void {
    if (!text) return;
    const parsed = parseFont(this.state.font);
    const { cssFamily, usesSealScript } = mapFontFamily(parsed.family);
    if (usesSealScript) this.usesSealScript = true;

    const color = escapeXml(this.effectiveColor(this.state.strokeStyle));
    const anchor =
      this.state.textAlign === "center"
        ? "middle"
        : this.state.textAlign === "right" || this.state.textAlign === "end"
          ? "end"
          : "start";
    const baseline =
      this.state.textBaseline === "middle"
        ? "central"
        : this.state.textBaseline === "top" || this.state.textBaseline === "hanging"
          ? "hanging"
          : "alphabetic";
    const weightAttr = parsed.bold ? ' font-weight="700"' : "";

    this.pushElement(
      `<text x="${fmt(x)}" y="${fmt(y)}" fill="none" stroke="${color}" stroke-width="${fmt(Math.max(1, this.state.lineWidth))}" font-family="${escapeXml(cssFamily)}" font-size="${fmt(parsed.size)}"${weightAttr} text-anchor="${anchor}" dominant-baseline="${baseline}"${this.transformAttr()}>${escapeXml(text)}</text>`,
    );
  }

  drawImage(image: unknown, dx: number, dy: number, dWidth?: number, dHeight?: number): void {
    const src =
      image && typeof image === "object" && "src" in image
        ? (image as { src?: unknown }).src
        : undefined;
    if (!isSafeSvgDataUrl(src)) return;
    const w = typeof dWidth === "number" && Number.isFinite(dWidth) ? dWidth : 0;
    const h = typeof dHeight === "number" && Number.isFinite(dHeight) ? dHeight : 0;
    if (w <= 0 || h <= 0) return;
    this.pushElement(
      `<image href="${escapeXml(src.trim())}" x="${fmt(dx)}" y="${fmt(dy)}" width="${fmt(w)}" height="${fmt(h)}" preserveAspectRatio="xMidYMid meet"${this.transformAttr()}/>`,
    );
  }

  toSvg(
    width: number,
    height: number,
    label: string,
    options: {
      siteUrl?: string;
      physicalWidthMm?: number;
      physicalHeightMm?: number;
      mirror?: boolean;
    } = {},
  ): string {
    const { siteUrl, physicalWidthMm, physicalHeightMm, mirror } = options;
    const defs: string[] = [];
    if (this.usesSealScript && siteUrl) {
      const cleanSite = siteUrl.replace(/\/+$/, "");
      defs.push(`<style>@import url("${escapeXml(cleanSite)}/fonts/ebas/font.css");</style>`);
    }
    const bodyParts: string[] = [];
    this.layers.forEach((layer, idx) => {
      if (layer.items.length === 0) return;
      if (layer.cutouts.length > 0) {
        const suffix = idx === 0 ? "" : `-${idx}`;
        const maskId = `seal-yin-mask-${hashSvgContent([...layer.items, ...layer.cutouts])}${suffix}`;
        defs.push(
          `<mask id="${maskId}"><rect x="0" y="0" width="${fmt(width)}" height="${fmt(height)}" fill="#ffffff"/>${layer.cutouts.join("")}</mask>`,
        );
        bodyParts.push(`<g mask="url(#${maskId})">${layer.items.join("")}</g>`);
      } else {
        bodyParts.push(layer.items.join(""));
      }
    });
    const defsBlock = defs.length > 0 ? `<defs>${defs.join("")}</defs>` : "";
    let body = bodyParts.join("");
    if (mirror) {
      body = `<g transform="translate(${fmt(width)},0) scale(-1,1)">${body}</g>`;
    }

    const widthAttr =
      physicalWidthMm && physicalWidthMm > 0 ? `${fmt(physicalWidthMm)}mm` : fmt(width);
    const heightAttr =
      physicalHeightMm && physicalHeightMm > 0 ? `${fmt(physicalHeightMm)}mm` : fmt(height);
    const viewRatio = width > 0 && height > 0 ? width / height : 1;
    const physRatio =
      physicalWidthMm && physicalWidthMm > 0 && physicalHeightMm && physicalHeightMm > 0
        ? physicalWidthMm / physicalHeightMm
        : viewRatio;
    const preserveAspectAttr =
      Math.abs(viewRatio - physRatio) > 0.01 ? ' preserveAspectRatio="none"' : "";

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(width)} ${fmt(height)}" width="${widthAttr}" height="${heightAttr}"${preserveAspectAttr} role="img" aria-label="${escapeXml(label)}">${defsBlock}${body}</svg>`;
  }
}

export interface SealSvgOptions {
  siteUrl?: string;
  /** Emit physical `mm` width/height attributes when seal defines physicalWidthMm/HeightMm. */
  usePhysicalMm?: boolean;
  /** Horizontally mirror output for physical rubber stamp laser engraving. */
  mirror?: boolean;
}

export function renderSealToSvg(seal: SealTemplate, options: SealSvgOptions = {}): string {
  const ctx = new SvgCanvasContext();
  const iconSource =
    seal.type === "imported"
      ? seal.config.importedImage
      : seal.config.centerIcon === "custom"
        ? seal.config.customIcon
        : undefined;
  const iconArg = isSafeSvgDataUrl(iconSource)
    ? ({ __svgVirtual: true, src: iconSource.trim(), width: seal.config.width, height: seal.config.height } as unknown as HTMLImageElement)
    : undefined;
  const leftLogoArg =
    seal.type === "rectangle" && isSafeSvgDataUrl(seal.config.leftLogo)
      ? ({ __svgVirtual: true, src: seal.config.leftLogo.trim(), width: seal.config.width, height: seal.config.height } as unknown as HTMLImageElement)
      : undefined;
  drawSeal(ctx as unknown as CanvasRenderingContext2D, seal, iconArg, leftLogoArg);
  const useMm = options.usePhysicalMm !== false;
  const { width, height } = seal.config;
  const resolvedMm = useMm ? resolveSealPhysicalMm(seal.config) : undefined;
  return ctx.toSvg(
    width,
    height,
    seal.name || seal.config.mainText || "Easy Seal",
    {
      siteUrl: options.siteUrl,
      physicalWidthMm: resolvedMm?.physicalWidthMm,
      physicalHeightMm: resolvedMm?.physicalHeightMm,
      mirror: options.mirror,
    },
  );
}

/** Alias exported for client editor convenience. */
export const sealToSvg = renderSealToSvg;
