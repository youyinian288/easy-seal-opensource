import type { SealTemplate } from "@/types";
import { drawSeal } from "./seal";
import { resolveSealPhysicalMm } from "./seal-dimensions";

interface Mat2D {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

interface DxfState {
  mat: Mat2D;
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  lineWidth: number;
  globalCompositeOperation: GlobalCompositeOperation;
}

interface Pt {
  x: number;
  y: number;
}

function identityMat(): Mat2D {
  return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
}

function mulMat(m1: Mat2D, m2: Mat2D): Mat2D {
  return {
    a: m1.a * m2.a + m1.c * m2.b,
    b: m1.b * m2.a + m1.d * m2.b,
    c: m1.a * m2.c + m1.c * m2.d,
    d: m1.b * m2.c + m1.d * m2.d,
    e: m1.a * m2.e + m1.c * m2.f + m1.e,
    f: m1.b * m2.e + m1.d * m2.f + m1.f,
  };
}

function applyMat(m: Mat2D, x: number, y: number): Pt {
  return {
    x: m.a * x + m.c * y + m.e,
    y: m.b * x + m.d * y + m.f,
  };
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return "0.000";
  const rounded = Math.round(n * 1000) / 1000;
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(3);
}

function parseFontSize(fontSpec: string): number {
  const match = fontSpec.match(/(\d+(?:\.\d+)?)px/i);
  return match ? Number(match[1]) || 16 : 16;
}

function estimateCharWidth(char: string, fontSize: number): number {
  const cp = char.codePointAt(0) ?? 0;
  if (cp === 0x20 || cp === 0x09) return fontSize * 0.35;
  if (cp >= 0x2e80) return fontSize * 1.0;
  if (cp >= 0x41 && cp <= 0x5a) return fontSize * 0.68;
  if ((cp >= 0x61 && cp <= 0x7a) || (cp >= 0x30 && cp <= 0x39)) return fontSize * 0.56;
  return fontSize * 0.55;
}

function sanitizeDxfText(text: string): string {
  return text.replace(/[\r\n]+/g, " ").trim();
}

/**
 * Pure TypeScript AutoCAD R12 (AC1009) DXF recorder compatible with laser rubber-stamp
 * engravers (LightBurn, RDWorks, AutoCAD, CorelDRAW). Coordinates are emitted in exact
 * physical millimeters with Y pointing up (standard CAD coordinate system).
 */
class DxfCanvasContext {
  private stack: DxfState[] = [];
  private state: DxfState = {
    mat: identityMat(),
    font: "16px sans-serif",
    textAlign: "start",
    textBaseline: "alphabetic",
    lineWidth: 1,
    globalCompositeOperation: "source-over",
  };
  private subpaths: Array<{ pts: Pt[]; closed: boolean }> = [];
  private current: { pts: Pt[]; closed: boolean } | null = null;
  private entities: string[] = [];
  private readonly scaleX: number;
  private readonly scaleY: number;
  private readonly widthMm: number;
  private readonly heightMm: number;
  private readonly mirror: boolean;

  public fillStyle = "#000000";
  public strokeStyle = "#000000";

  constructor(widthPx: number, heightPx: number, widthMm: number, heightMm: number, mirror = false) {
    this.scaleX = widthPx > 0 ? widthMm / widthPx : 1;
    this.scaleY = heightPx > 0 ? heightMm / heightPx : 1;
    this.widthMm = widthMm;
    this.heightMm = heightMm;
    this.mirror = mirror;
  }

  get lineWidth(): number {
    return this.state.lineWidth;
  }
  set lineWidth(v: number) {
    this.state.lineWidth = v;
  }
  get font(): string {
    return this.state.font;
  }
  set font(v: string) {
    this.state.font = v;
  }
  get textAlign(): CanvasTextAlign {
    return this.state.textAlign;
  }
  set textAlign(v: CanvasTextAlign) {
    this.state.textAlign = v;
  }
  get textBaseline(): CanvasTextBaseline {
    return this.state.textBaseline;
  }
  set textBaseline(v: CanvasTextBaseline) {
    this.state.textBaseline = v;
  }
  get globalCompositeOperation(): GlobalCompositeOperation {
    return this.state.globalCompositeOperation;
  }
  set globalCompositeOperation(v: GlobalCompositeOperation) {
    this.state.globalCompositeOperation = v;
  }

  private toCad(p: Pt): Pt {
    const world = applyMat(this.state.mat, p.x, p.y);
    const xMm = world.x * this.scaleX;
    return {
      x: this.mirror ? this.widthMm - xMm : xMm,
      y: this.heightMm - world.y * this.scaleY,
    };
  }

  save(): void {
    this.stack.push({
      ...this.state,
      mat: { ...this.state.mat },
    });
  }

  restore(): void {
    const prev = this.stack.pop();
    if (prev) this.state = prev;
  }

  translate(x: number, y: number): void {
    this.state.mat = mulMat(this.state.mat, { a: 1, b: 0, c: 0, d: 1, e: x, f: y });
  }

  rotate(angleRad: number): void {
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    this.state.mat = mulMat(this.state.mat, { a: cos, b: sin, c: -sin, d: cos, e: 0, f: 0 });
  }

  scale(sx: number, sy: number): void {
    this.state.mat = mulMat(this.state.mat, { a: sx, b: 0, c: 0, d: sy, e: 0, f: 0 });
  }

  setTransform(a: number, b: number, c: number, d: number, e: number, f: number): void {
    this.state.mat = { a, b, c, d, e, f };
  }

  beginPath(): void {
    this.subpaths = [];
    this.current = null;
  }

  moveTo(x: number, y: number): void {
    this.current = { pts: [this.toCad({ x, y })], closed: false };
    this.subpaths.push(this.current);
  }

  lineTo(x: number, y: number): void {
    const p = this.toCad({ x, y });
    if (!this.current) {
      this.current = { pts: [p], closed: false };
      this.subpaths.push(this.current);
    } else {
      this.current.pts.push(p);
    }
  }

  closePath(): void {
    if (this.current) this.current.closed = true;
  }

  rect(x: number, y: number, w: number, h: number): void {
    this.moveTo(x, y);
    this.lineTo(x + w, y);
    this.lineTo(x + w, y + h);
    this.lineTo(x, y + h);
    this.closePath();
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
    let sweep = endAngle - startAngle;
    if (ccw && sweep > 0) sweep -= Math.PI * 2;
    if (!ccw && sweep < 0) sweep += Math.PI * 2;
    const isFull = Math.abs(sweep) >= Math.PI * 2 - 1e-4;
    const steps = Math.max(24, Math.min(128, Math.ceil((Math.abs(sweep) / (Math.PI * 2)) * 96)));
    const cosR = Math.cos(rotation);
    const sinR = Math.sin(rotation);
    const pts: Pt[] = [];
    const count = isFull ? steps : steps + 1;
    for (let i = 0; i < count; i++) {
      const t = startAngle + (sweep * i) / steps;
      const lx = rx * Math.cos(t);
      const ly = ry * Math.sin(t);
      const x = cx + lx * cosR - ly * sinR;
      const y = cy + lx * sinR + ly * cosR;
      pts.push(this.toCad({ x, y }));
    }
    this.current = { pts, closed: isFull };
    this.subpaths.push(this.current);
  }

  private emitPolyline(pts: Pt[], closed: boolean, layer: string): void {
    if (pts.length < 2) return;
    const lines = [
      "0", "POLYLINE",
      "8", layer,
      "66", "1",
      "70", closed ? "1" : "0",
    ];
    for (const p of pts) {
      lines.push(
        "0", "VERTEX",
        "8", layer,
        "10", fmt(p.x),
        "20", fmt(p.y),
        "30", "0.000",
      );
    }
    lines.push("0", "SEQEND", "8", layer);
    this.entities.push(lines.join("\n"));
  }

  private emitCurrentSubpaths(layer: string): void {
    for (const sp of this.subpaths) {
      this.emitPolyline(sp.pts, sp.closed, layer);
    }
  }

  stroke(): void {
    this.emitCurrentSubpaths(
      this.state.globalCompositeOperation === "destination-out" ? "CUTOUT" : "STROKE",
    );
  }

  fill(): void {
    this.emitCurrentSubpaths(
      this.state.globalCompositeOperation === "destination-out" ? "CUTOUT" : "FILL",
    );
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    this.beginPath();
    this.rect(x, y, w, h);
    this.fill();
  }

  strokeRect(x: number, y: number, w: number, h: number): void {
    this.beginPath();
    this.rect(x, y, w, h);
    this.stroke();
  }

  measureText(text: string): { width: number } {
    const size = parseFontSize(this.state.font);
    let width = 0;
    for (const ch of text) {
      width += estimateCharWidth(ch, size);
    }
    return { width };
  }

  fillText(text: string, x: number, y: number): void {
    const clean = sanitizeDxfText(text);
    if (!clean) return;
    const p = this.toCad({ x, y });
    const sizePx = parseFontSize(this.state.font);
    const scaleYMag = Math.hypot(this.state.mat.c, this.state.mat.d) || 1;
    const textHeightMm = Math.max(0.5, sizePx * scaleYMag * this.scaleY * 0.72);
    // Compute rotation angle in CAD coordinates (Y flipped; X mirrored via DXF group code 71 = 2)
    const rotRad = this.mirror
      ? Math.atan2(this.state.mat.b, this.state.mat.a)
      : Math.atan2(-this.state.mat.b, this.state.mat.a);
    const rotDeg = ((rotRad * 180) / Math.PI + 360) % 360;
    const rawHAlign =
      this.state.textAlign === "center"
        ? 1
        : this.state.textAlign === "right" || this.state.textAlign === "end"
          ? 2
          : 0;
    const hAlign = this.mirror ? (rawHAlign === 0 ? 2 : rawHAlign === 2 ? 0 : 1) : rawHAlign;
    const vAlign =
      this.state.textBaseline === "middle"
        ? 2
        : this.state.textBaseline === "top" || this.state.textBaseline === "hanging"
          ? 3
          : 0;
    const layer =
      this.state.globalCompositeOperation === "destination-out" ? "CUTOUT_TEXT" : "TEXT";

    const lines = [
      "0", "TEXT",
      "8", layer,
      "10", fmt(p.x),
      "20", fmt(p.y),
      "30", "0.000",
      "40", fmt(textHeightMm),
      "1", clean,
      "50", fmt(rotDeg),
      ...(this.mirror ? ["71", "2"] : []),
      "72", String(hAlign),
      "73", String(vAlign),
      "11", fmt(p.x),
      "21", fmt(p.y),
      "31", "0.000",
    ];
    this.entities.push(lines.join("\n"));
  }

  drawImage(): void {
    // Raster images are omitted in pure vector CAD DXF output.
  }

  toDxf(widthMm: number, heightMm: number): string {
    const header = [
      "0", "SECTION",
      "2", "HEADER",
      "9", "$ACADVER",
      "1", "AC1009",
      "9", "$INSUNITS",
      "70", "4", // 4 = Millimeters
      "9", "$EXTMIN",
      "10", "0.000",
      "20", "0.000",
      "30", "0.000",
      "9", "$EXTMAX",
      "10", fmt(widthMm),
      "20", fmt(heightMm),
      "30", "0.000",
      "0", "ENDSEC",
    ];

    const tables = [
      "0", "SECTION",
      "2", "TABLES",
      "0", "TABLE",
      "2", "LAYER",
      "70", "5",
      ...["STROKE", "FILL", "TEXT", "CUTOUT", "CUTOUT_TEXT"].flatMap((name, i) => [
        "0", "LAYER",
        "2", name,
        "70", "0",
        "62", String(i + 1),
        "6", "CONTINUOUS",
      ]),
      "0", "ENDTAB",
      "0", "ENDSEC",
    ];

    const body = [
      "0", "SECTION",
      "2", "ENTITIES",
      ...this.entities,
      "0", "ENDSEC",
      "0", "EOF",
    ];

    return [...header, ...tables, ...body].join("\n") + "\n";
  }
}

export interface SealDxfOptions {
  /** Horizontally mirror output for physical rubber stamp laser engraving. */
  mirror?: boolean;
}

/**
 * Renders a SealTemplate into an AutoCAD R12 DXF file scaled 1:1 in millimeters.
 */
export function renderSealToDxf(seal: SealTemplate, options: SealDxfOptions = {}): string {
  const { width, height } = seal.config;
  const { physicalWidthMm: widthMm, physicalHeightMm: heightMm } = resolveSealPhysicalMm(seal.config);
  const ctx = new DxfCanvasContext(width, height, widthMm, heightMm, Boolean(options.mirror));
  drawSeal(ctx as unknown as CanvasRenderingContext2D, seal);
  return ctx.toDxf(widthMm, heightMm);
}
