import { MM_TO_PT } from "@/lib/seal";
import type { CoordinateCorner, CoordinatePreset } from "@/store/useSettingStore";
import type { PdfStampPlacement } from "@/types";
import { escapeCsvCell } from "@/utils/csv";

export function renderBalloonBadgeDataUrl(num: number, color = "#d9333f"): string {
  const size = 96;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const r = size / 2 - 6;
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
  ctx.stroke();

  const label = String(num);
  const fontSize = label.length >= 4 ? 26 : label.length === 3 ? 32 : 40;
  ctx.fillStyle = color;
  ctx.font = `700 ${fontSize}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, size / 2, size / 2 + 1);
  return canvas.toDataURL("image/png");
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image for composition"));
    img.src = src;
  });
}

/**
 * Composites a handwritten signature and a company/personal stamp into a single transparent PNG
 * (overlapping slightly like an authentic wet-ink sign + stamp sign-off).
 */
export async function combineSignatureAndSeal(
  sigDataUrl: string,
  sealDataUrl: string,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const [sigImg, sealImg] = await Promise.all([loadImg(sigDataUrl), loadImg(sealDataUrl)]);
  const targetSealH = 220;
  const sealScale = targetSealH / Math.max(1, sealImg.naturalHeight);
  const sealW = Math.round(sealImg.naturalWidth * sealScale);
  const sealH = targetSealH;

  const targetSigH = Math.round(sealH * 0.62);
  const sigScale = targetSigH / Math.max(1, sigImg.naturalHeight);
  const sigW = Math.round(sigImg.naturalWidth * sigScale);
  const sigH = targetSigH;

  const overlap = Math.round(Math.min(sealW, sigW) * 0.22);
  const pad = 12;
  const width = pad * 2 + sigW + sealW - overlap;
  const height = pad * 2 + Math.max(sealH, sigH);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Cannot create composite canvas");

  // Draw seal on the right, then signature slightly overlapping on the left-center
  ctx.drawImage(sealImg, pad + sigW - overlap, pad + (height - pad * 2 - sealH) / 2, sealW, sealH);
  ctx.drawImage(sigImg, pad, pad + (height - pad * 2 - sigH) / 2, sigW, sigH);

  return { dataUrl: canvas.toDataURL("image/png"), width, height };
}

function clamp(v: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(v, min), max);
}

/**
 * Computes the axis-aligned bounding box of a rectangle rotated by `rotationDeg` degrees.
 */
export function getRotatedBoundingBox(
  size: { width: number; height: number },
  rotationDeg = 0,
): { width: number; height: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  return {
    width: size.width * cos + size.height * sin,
    height: size.width * sin + size.height * cos,
  };
}

/**
 * Keeps a (possibly rotated) stamp's full rotated bounding box strictly inside the page bounds,
 * uniformly shrinking `size` only if the rotated box exceeds the page dimensions.
 */
export function clampPlacementToPage(
  position: { x: number; y: number },
  size: { width: number; height: number },
  rotationDeg: number,
  pageSize: { width: number; height: number },
): { position: { x: number; y: number }; size: { width: number; height: number } } {
  if (pageSize.width <= 0 || pageSize.height <= 0 || size.width <= 0 || size.height <= 0) {
    return { position, size };
  }
  let width = size.width;
  let height = size.height;
  let bbox = getRotatedBoundingBox({ width, height }, rotationDeg);
  if (bbox.width > pageSize.width || bbox.height > pageSize.height) {
    const fit = Math.min(pageSize.width / bbox.width, pageSize.height / bbox.height);
    width *= fit;
    height *= fit;
    bbox = getRotatedBoundingBox({ width, height }, rotationDeg);
  }
  const halfBboxW = bbox.width / 2;
  const halfBboxH = bbox.height / 2;
  const cx = clamp(position.x + size.width / 2, halfBboxW, Math.max(halfBboxW, pageSize.width - halfBboxW));
  const cy = clamp(position.y + size.height / 2, halfBboxH, Math.max(halfBboxH, pageSize.height - halfBboxH));
  return {
    size: { width, height },
    position: {
      x: cx - width / 2,
      y: cy - height / 2,
    },
  };
}

/**
 * Converts a relative-corner mm CoordinatePreset into exact PDF point coordinates
 * for any target page size (A4, Letter, 24×36 architectural sheet, etc.).
 */
export function resolveCoordinatePresetPosition(
  preset: Pick<CoordinatePreset, "corner" | "offsetXMm" | "offsetYMm">,
  pageSize: { width: number; height: number },
  sealSize: { width: number; height: number },
  rotationDeg = 0,
): { x: number; y: number } {
  const ox = Math.max(0, preset.offsetXMm) * MM_TO_PT;
  const oy = Math.max(0, preset.offsetYMm) * MM_TO_PT;
  let x: number;
  let y: number;
  switch (preset.corner) {
    case "topLeft":
      x = ox;
      y = oy;
      break;
    case "topRight":
      x = pageSize.width - sealSize.width - ox;
      y = oy;
      break;
    case "bottomLeft":
      x = ox;
      y = pageSize.height - sealSize.height - oy;
      break;
    case "center":
      x = (pageSize.width - sealSize.width) / 2 + ox;
      y = (pageSize.height - sealSize.height) / 2 + oy;
      break;
    case "bottomRight":
    default:
      x = pageSize.width - sealSize.width - ox;
      y = pageSize.height - sealSize.height - oy;
      break;
  }
  if (rotationDeg % 360 !== 0) {
    return clampPlacementToPage({ x, y }, sealSize, rotationDeg, pageSize).position;
  }
  return {
    x: clamp(x, 0, Math.max(0, pageSize.width - sealSize.width)),
    y: clamp(y, 0, Math.max(0, pageSize.height - sealSize.height)),
  };
}

/**
 * Computes the nearest corner and mm offsets for an existing placement on a page
 * so it can be saved as a responsive CoordinatePreset across different paper sizes.
 */
export function computeNearestCornerPreset(
  position: { x: number; y: number },
  sealSize: { width: number; height: number },
  pageSize: { width: number; height: number },
): { corner: CoordinateCorner; offsetXMm: number; offsetYMm: number } {
  const distLeft = Math.max(0, position.x);
  const distRight = Math.max(0, pageSize.width - (position.x + sealSize.width));
  const distTop = Math.max(0, position.y);
  const distBottom = Math.max(0, pageSize.height - (position.y + sealSize.height));

  const useRight = distRight < distLeft;
  const useBottom = distBottom < distTop;
  const corner: CoordinateCorner =
    useRight && useBottom
      ? "bottomRight"
      : !useRight && useBottom
        ? "bottomLeft"
        : useRight && !useBottom
          ? "topRight"
          : "topLeft";

  const offsetXMm = Number(((useRight ? distRight : distLeft) / MM_TO_PT).toFixed(1));
  const offsetYMm = Number(((useBottom ? distBottom : distTop) / MM_TO_PT).toFixed(1));
  return { corner, offsetXMm, offsetYMm };
}

/**
 * Auto-renumbers all AS9102 / QC balloon placements sequentially (1..N) in placement order,
 * regenerating their badge imageUrl so deletions or insertions leave zero numbering gaps.
 */
export function renumberBalloonPlacements(
  placements: readonly PdfStampPlacement[],
  renderBadge: (num: number, color: string) => string = renderBalloonBadgeDataUrl,
): { placements: PdfStampPlacement[]; nextNumber: number } {
  let seq = 1;
  const updated = placements.map((p) => {
    if (typeof p.balloonNumber !== "number") return p;
    const color = p.balloonColor ?? "#d9333f";
    const num = seq++;
    const nextUrl = renderBadge(num, color);
    return {
      ...p,
      balloonNumber: num,
      balloonColor: color,
      ...(nextUrl ? { imageUrl: nextUrl } : {}),
    };
  });
  return { placements: updated, nextNumber: seq };
}

/**
 * Exports AS9102 Form 3 / QC balloon characteristic list as UTF-8 BOM CSV.
 */
export function buildBalloonCharacteristicCsv(
  placements: readonly PdfStampPlacement[],
  documentName = "drawing.pdf",
): string {
  const balloons = placements
    .filter((p): p is PdfStampPlacement & { balloonNumber: number } => typeof p.balloonNumber === "number")
    .sort((a, b) => a.balloonNumber - b.balloonNumber);
  const header = ["Balloon #", "Document", "Page", "X (mm)", "Y (mm)", "Note / Requirement"];
  const rows = balloons.map((b) => [
    String(b.balloonNumber),
    documentName,
    String(b.pageIndex + 1),
    (b.position.x / MM_TO_PT).toFixed(1),
    (b.position.y / MM_TO_PT).toFixed(1),
    b.balloonNote ?? "",
  ]);
  const lines = [header, ...rows].map((row) => row.map(escapeCsvCell).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
