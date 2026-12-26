/**
 * Pure TypeScript PNG `pHYs` chunk injector so exported PNG seals carry exact
 * physical DPI metadata (300 / 600 / 1200 DPI) for Word, WPS, Photoshop, and print drivers.
 */

const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

let crcTable: Uint32Array | null = null;

function getCrcTable(): Uint32Array {
  if (crcTable) return crcTable;
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  crcTable = table;
  return table;
}

function crc32(bytes: Uint8Array): number {
  const table = getCrcTable();
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = table[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildPhysChunk(dpi: number): Uint8Array {
  const ppm = Math.max(1, Math.round(dpi / 0.0254));
  const chunk = new Uint8Array(4 + 4 + 9 + 4);
  const view = new DataView(chunk.buffer);
  // Length = 9
  view.setUint32(0, 9, false);
  // Type = "pHYs"
  chunk[4] = 0x70;
  chunk[5] = 0x48;
  chunk[6] = 0x59;
  chunk[7] = 0x73;
  // Pixels per unit X & Y, unit = 1 (meter)
  view.setUint32(8, ppm, false);
  view.setUint32(12, ppm, false);
  chunk[16] = 1;
  // CRC over type + data
  const crc = crc32(chunk.subarray(4, 17));
  view.setUint32(17, crc, false);
  return chunk;
}

function hasPngSignature(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false;
  for (let i = 0; i < 8; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

/**
 * Inserts or replaces the `pHYs` chunk right after `IHDR` with the requested DPI.
 */
export function injectPngDpi(pngBytes: Uint8Array, dpi: number): Uint8Array {
  if (!hasPngSignature(pngBytes) || !Number.isFinite(dpi) || dpi <= 0) {
    return pngBytes;
  }

  const physChunk = buildPhysChunk(dpi);
  const chunks: Uint8Array[] = [pngBytes.subarray(0, 8)];
  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);

  let offset = 8;
  let inserted = false;
  while (offset + 12 <= pngBytes.length) {
    const length = view.getUint32(offset, false);
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > pngBytes.length) {
      return pngBytes;
    }
    const type =
      String.fromCharCode(
        pngBytes[offset + 4],
        pngBytes[offset + 5],
        pngBytes[offset + 6],
        pngBytes[offset + 7],
      );

    if (type === "pHYs") {
      // Skip existing pHYs chunk; we will emit the updated one right after IHDR.
      offset = chunkEnd;
      continue;
    }

    chunks.push(pngBytes.subarray(offset, chunkEnd));
    if (type === "IHDR" && !inserted) {
      chunks.push(physChunk);
      inserted = true;
    }
    offset = chunkEnd;
  }

  if (!inserted) return pngBytes;

  const totalLength = chunks.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(totalLength);
  let cursor = 0;
  for (const part of chunks) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}

/**
 * Reads DPI from a PNG's `pHYs` chunk (returns null if missing or not meter-based).
 */
export function readPngDpi(pngBytes: Uint8Array): number | null {
  if (!hasPngSignature(pngBytes)) return null;
  const view = new DataView(pngBytes.buffer, pngBytes.byteOffset, pngBytes.byteLength);
  let offset = 8;
  while (offset + 12 <= pngBytes.length) {
    const length = view.getUint32(offset, false);
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > pngBytes.length) return null;
    const type =
      String.fromCharCode(
        pngBytes[offset + 4],
        pngBytes[offset + 5],
        pngBytes[offset + 6],
        pngBytes[offset + 7],
      );
    if (type === "pHYs" && length === 9) {
      const ppmX = view.getUint32(offset + 8, false);
      const unit = pngBytes[offset + 16];
      if (unit === 1 && ppmX > 0) {
        return Math.round(ppmX * 0.0254);
      }
      return null;
    }
    offset = chunkEnd;
  }
  return null;
}

/**
 * Converts a PNG Blob into a new PNG Blob carrying the exact `pHYs` DPI metadata.
 */
export async function applyPngDpiToBlob(blob: Blob, dpi: number): Promise<Blob> {
  const input = new Uint8Array(await blob.arrayBuffer());
  const output = injectPngDpi(input, dpi);
  return new Blob([output as BlobPart], { type: "image/png" });
}

export interface PngExportDimensions {
  pixelWidth: number;
  pixelHeight: number;
  effectiveDpi: number;
}

/**
 * Computes exact exported PNG pixel dimensions and matching `pHYs` DPI from
 * physical dimensions (mm) and target DPI, downscaling smaller stamps cleanly
 * without clamping scale >= 1 and capping huge exports proportionally.
 */
export function computePngExportDimensions(options: {
  width: number;
  height: number;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
  exportDpi: number;
  maxDimensionPx?: number;
}): PngExportDimensions {
  const {
    width,
    height,
    physicalWidthMm,
    physicalHeightMm,
    exportDpi,
    maxDimensionPx = 3600,
  } = options;

  const hasPhysicalWidth =
    physicalWidthMm !== undefined && Number.isFinite(physicalWidthMm) && physicalWidthMm > 0;
  const hasPhysicalHeight =
    physicalHeightMm !== undefined && Number.isFinite(physicalHeightMm) && physicalHeightMm > 0;

  if ((hasPhysicalWidth || hasPhysicalHeight) && width > 0 && height > 0) {
    const resolvedWidthMm = hasPhysicalWidth
      ? physicalWidthMm!
      : physicalHeightMm! * (width / height);
    const resolvedHeightMm = hasPhysicalHeight
      ? physicalHeightMm!
      : physicalWidthMm! * (height / width);
    const rawW = (resolvedWidthMm / 25.4) * exportDpi;
    const rawH = (resolvedHeightMm / 25.4) * exportDpi;
    const maxRaw = Math.max(rawW, rawH);
    const capRatio = maxRaw > maxDimensionPx ? maxDimensionPx / maxRaw : 1;
    const pixelWidth = Math.max(16, Math.round(rawW * capRatio));
    const pixelHeight = Math.max(16, Math.round(rawH * capRatio));
    const effectiveDpi =
      capRatio < 1
        ? Math.max(1, Math.round(pixelWidth / (resolvedWidthMm / 25.4)))
        : exportDpi;
    return { pixelWidth, pixelHeight, effectiveDpi };
  }

  const baseScale =
    exportDpi === 150 ? 1 : exportDpi === 600 ? 4 : exportDpi === 1200 ? 8 : 2;
  return {
    pixelWidth: Math.max(1, Math.round(width * baseScale)),
    pixelHeight: Math.max(1, Math.round(height * baseScale)),
    effectiveDpi: exportDpi,
  };
}
