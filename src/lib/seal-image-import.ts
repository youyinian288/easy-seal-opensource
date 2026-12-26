const MAX_IMAGE_EDGE = 2000;
const MAX_SEED_SCORE = 64;

let scratchCapacity = 0;
let scratchScores = new Uint8Array(0);
let scratchChroma = new Float32Array(0);
let scratchLuminance = new Float32Array(0);
let cacheCleanupTimer: ReturnType<typeof setTimeout> | null = null;
const CACHE_IDLE_RELEASE_MS = 30_000;

function getScratchBuffers(pixelCount: number) {
  if (pixelCount > scratchCapacity) {
    scratchCapacity = pixelCount;
    scratchScores = new Uint8Array(pixelCount);
    scratchChroma = new Float32Array(pixelCount);
    scratchLuminance = new Float32Array(pixelCount);
  }
  scheduleIdleCacheRelease();
  return {
    scores: scratchScores,
    chroma: scratchChroma,
    luminance: scratchLuminance,
  };
}

interface DecodedFileCache {
  file: File;
  source: CanvasImageSource;
  width: number;
  height: number;
  isBitmap: boolean;
  cached: boolean;
  activeUsers: number;
  evicted: boolean;
  closed: boolean;
}

let decodedFileCache: DecodedFileCache | null = null;
let decodeGeneration = 0;

function closeCachedSource(entry: DecodedFileCache | null) {
  if (!entry || entry.closed) return;
  if (entry.activeUsers > 0) {
    entry.evicted = true;
    return;
  }
  entry.closed = true;
  if (entry.isBitmap) {
    try {
      (entry.source as ImageBitmap).close();
    } catch {
      // Ignore already-closed ImageBitmap.
    }
  }
}

function evictDecodedFileCache() {
  const previous = decodedFileCache;
  decodedFileCache = null;
  if (previous) {
    previous.cached = false;
    previous.evicted = true;
    closeCachedSource(previous);
  }
}

export function releaseSealImageImportCache(): void {
  if (cacheCleanupTimer !== null) {
    clearTimeout(cacheCleanupTimer);
    cacheCleanupTimer = null;
  }
  decodeGeneration += 1;
  evictDecodedFileCache();
  scratchCapacity = 0;
  scratchScores = new Uint8Array(0);
  scratchChroma = new Float32Array(0);
  scratchLuminance = new Float32Array(0);
}

function scheduleIdleCacheRelease() {
  if (typeof setTimeout !== "function") return;
  if (cacheCleanupTimer !== null) {
    clearTimeout(cacheCleanupTimer);
  }
  cacheCleanupTimer = setTimeout(() => {
    releaseSealImageImportCache();
  }, CACHE_IDLE_RELEASE_MS);
}

async function decodeFileToImageSource(file: File): Promise<DecodedFileCache> {
  if (
    decodedFileCache &&
    decodedFileCache.file === file &&
    !decodedFileCache.evicted &&
    !decodedFileCache.closed
  ) {
    decodedFileCache.activeUsers += 1;
    scheduleIdleCacheRelease();
    return decodedFileCache;
  }
  const gen = ++decodeGeneration;
  evictDecodedFileCache();

  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      const cached = gen === decodeGeneration;
      const entry: DecodedFileCache = {
        file,
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        isBitmap: true,
        cached,
        activeUsers: 1,
        evicted: !cached,
        closed: false,
      };
      if (cached) {
        decodedFileCache = entry;
        scheduleIdleCacheRelease();
      }
      return entry;
    } catch {
      // Fall back to HTMLImageElement if createImageBitmap fails for this format.
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    await image.decode();
    const cached = gen === decodeGeneration;
    const entry: DecodedFileCache = {
      file,
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      isBitmap: false,
      cached,
      activeUsers: 1,
      evicted: !cached,
      closed: false,
    };
    if (cached) {
      decodedFileCache = entry;
      scheduleIdleCacheRelease();
    }
    return entry;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function unit(value: number) {
  return Math.min(1, Math.max(0, value));
}

function parseHexColor(hex?: string): [number, number, number] | null {
  if (!hex) return null;
  const clean = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export type StampInkMode = "red" | "blue" | "green" | "black" | "auto";

export interface SealImageRegion {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface SealExtractionOptions {
  region?: SealImageRegion;
  faintInk?: number;
  inkColor?: StampInkMode;
  recolorHex?: string;
  rotationDeg?: number;
}

export interface ImportedSealImage {
  importedImage: string;
  width: number;
  height: number;
}

function scorePixelForMode(
  r: number,
  g: number,
  b: number,
  mode: Exclude<StampInkMode, "auto">,
  paperLum: number,
): { score: number; chroma: number } {
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  switch (mode) {
    case "red": {
      // Discount orange/yellow so warm paper and skin do not count as red ink.
      const score = Math.max(0, r - Math.max(g, b) - 1.15 * Math.max(0, g - b));
      const chroma = r - (g + b) / 2 - 0.85 * Math.max(0, g - b);
      return { score, chroma };
    }
    case "blue": {
      const score = Math.max(0, b - Math.max(r, g) - 0.4 * Math.max(0, r - g));
      const chroma = b - (r + g) / 2;
      return { score, chroma };
    }
    case "green": {
      const score = Math.max(0, g - Math.max(r, b));
      const chroma = g - (r + b) / 2;
      return { score, chroma };
    }
    case "black": {
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const saturation = maxC - minC;
      const darkness = Math.max(0, paperLum - lum);
      // Favor dark, low-saturation ink relative to bright paper background.
      const score = Math.max(0, darkness - saturation * 0.25);
      const chroma = darkness;
      return { score, chroma };
    }
  }
}

function detectDominantInkMode(
  data: Uint8ClampedArray,
  pixelCount: number,
  paperLum: number,
): Exclude<StampInkMode, "auto"> {
  let redSum = 0;
  let blueSum = 0;
  let greenSum = 0;
  let darkSum = 0;
  const step = Math.max(1, Math.floor(pixelCount / 25000));
  for (let i = 0; i < pixelCount; i += step) {
    const o = i * 4;
    if (!data[o + 3]) continue;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const rs = Math.max(0, r - Math.max(g, b) - 1.15 * Math.max(0, g - b));
    const bs = Math.max(0, b - Math.max(r, g) - 0.4 * Math.max(0, r - g));
    const gs = Math.max(0, g - Math.max(r, b));
    if (rs > 22) redSum += rs;
    if (bs > 22) blueSum += bs;
    if (gs > 22) greenSum += gs;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (paperLum - lum > 45 && sat < 35) darkSum += paperLum - lum;
  }
  const chromaticMax = Math.max(redSum, blueSum, greenSum);
  if (chromaticMax > 400 && chromaticMax >= darkSum * 0.28) {
    if (redSum >= blueSum && redSum >= greenSum) return "red";
    if (blueSum >= greenSum) return "blue";
    return "green";
  }
  return darkSum > 400 ? "black" : "red";
}

function estimatePaperLuminance(data: Uint8ClampedArray, pixelCount: number): number {
  const hist = new Uint32Array(256);
  const step = Math.max(1, Math.floor(pixelCount / 20000));
  let total = 0;
  for (let i = 0; i < pixelCount; i += step) {
    const o = i * 4;
    if (!data[o + 3]) continue;
    const lum = Math.min(255, Math.max(0, Math.round(0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2])));
    hist[lum]++;
    total++;
  }
  if (total === 0) return 240;
  // 85th percentile luminance approximates the un-inked paper surface.
  const target = Math.floor(total * 0.85);
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= target) return Math.max(150, v);
  }
  return 240;
}

/**
 * Extracts a physical rubber stamp (red, blue, green, black, or auto-detected)
 * from a photo or scan directly in the browser, removing the paper background
 * with smooth anti-aliased alpha coverage.
 */
export function extractStampFromImage(
  image: CanvasImageSource,
  width: number,
  height: number,
  options: SealExtractionOptions = {},
): ImportedSealImage | null {
  const { region, faintInk = 40, inkColor = "red", recolorHex, rotationDeg = 0 } = options;
  const sourceLeft = region ? Math.floor(region.left * width) : 0;
  const sourceTop = region ? Math.floor(region.top * height) : 0;
  const sourceWidth = region ? Math.ceil(region.right * width) - sourceLeft : width;
  const sourceHeight = region ? Math.ceil(region.bottom * height) - sourceTop : height;
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(sourceWidth, sourceHeight));
  const minInkScore = Math.max(2, Math.round(14 - faintInk * 0.15));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Cannot create an image canvas");
  const { width: imageWidth, height: imageHeight } = canvas;
  context.drawImage(image, sourceLeft, sourceTop, sourceWidth, sourceHeight, 0, 0, imageWidth, imageHeight);

  const { data } = context.getImageData(0, 0, imageWidth, imageHeight);
  const pixelCount = imageWidth * imageHeight;
  const paperLum = estimatePaperLuminance(data, pixelCount);
  const resolvedMode: Exclude<StampInkMode, "auto"> =
    inkColor === "auto" ? detectDominantInkMode(data, pixelCount, paperLum) : inkColor;

  const { scores, chroma, luminance } = getScratchBuffers(pixelCount);
  let peak = 0;

  for (let pixel = 0; pixel < pixelCount; pixel++) {
    const offset = pixel * 4;
    if (!data[offset + 3]) {
      scores[pixel] = 0;
      chroma[pixel] = 0;
      luminance[pixel] = 0;
      continue;
    }
    const r = data[offset];
    const g = data[offset + 1];
    const b = data[offset + 2];
    const res = scorePixelForMode(r, g, b, resolvedMode, paperLum);
    const clampedScore = Math.min(255, Math.max(0, Math.round(res.score)));
    scores[pixel] = clampedScore;
    chroma[pixel] = res.chroma;
    luminance[pixel] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (clampedScore > peak) peak = clampedScore;
  }

  const effectiveMinScore = resolvedMode === "black" ? Math.max(24, minInkScore * 2.2) : minInkScore;
  if (peak <= effectiveMinScore) return null;

  let left = 0;
  let top = 0;
  let right = imageWidth - 1;
  let bottom = imageHeight - 1;
  if (!region) {
    const seedCap = resolvedMode === "black" ? 110 : MAX_SEED_SCORE;
    const seedScore = Math.min(seedCap, Math.max(effectiveMinScore + 1, Math.floor(peak * 0.7)));
    left = imageWidth;
    top = imageHeight;
    right = -1;
    bottom = -1;
    for (let y = 0; y < imageHeight; y++) {
      for (let x = 0; x < imageWidth; x++) {
        if (scores[y * imageWidth + x] < seedScore) continue;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x);
        bottom = Math.max(bottom, y);
      }
    }
    if (right < left || bottom < top) return null;
    const padding = Math.max(4, Math.round(Math.max(right - left, bottom - top) * 0.06));
    left = Math.max(0, left - padding);
    top = Math.max(0, top - padding);
    right = Math.min(imageWidth - 1, right + padding);
    bottom = Math.min(imageHeight - 1, bottom + padding);
  }

  canvas.width = right - left + 1;
  canvas.height = bottom - top + 1;
  const cropped = context.createImageData(canvas.width, canvas.height);
  const pigmentCutoff = Math.max(effectiveMinScore + 1, peak * 0.7);
  const radius = 5;
  const chromaFloor = resolvedMode === "black"
    ? Math.max(12, 34 - faintInk * 0.22)
    : Math.max(4, 9 - faintInk * 0.05);
  const contrastRange = 53 - faintInk * 0.15;
  const chromaRange = resolvedMode === "black" ? 45 - faintInk * 0.2 : 14 - faintInk * 0.06;

  const customRgb = parseHexColor(recolorHex);
  let inkRed = 0;
  let inkGreen = 0;
  let inkBlue = 0;
  if (customRgb) {
    [inkRed, inkGreen, inkBlue] = customRgb;
  } else {
    let inkCount = 0;
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const pixel = y * imageWidth + x;
        if (scores[pixel] < pigmentCutoff) continue;
        const offset = pixel * 4;
        inkRed += data[offset];
        inkGreen += data[offset + 1];
        inkBlue += data[offset + 2];
        inkCount++;
      }
    }
    if (inkCount > 0) {
      inkRed /= inkCount;
      inkGreen /= inkCount;
      inkBlue /= inkCount;
    } else if (resolvedMode === "blue") {
      inkRed = 23; inkGreen = 61; inkBlue = 143;
    } else if (resolvedMode === "green") {
      inkRed = 27; inkGreen = 122; inkBlue = 67;
    } else if (resolvedMode === "black") {
      inkRed = 30; inkGreen = 30; inkBlue = 30;
    } else {
      inkRed = 205; inkGreen = 38; inkBlue = 38;
    }
  }

  let writtenPixels = 0;
  for (let y = top; y <= bottom; y++) {
    const row = y * imageWidth;
    const nearbyRows = [
      Math.max(0, y - radius) * imageWidth,
      row,
      Math.min(imageHeight - 1, y + radius) * imageWidth,
    ];
    for (let x = left; x <= right; x++) {
      const pixel = row + x;
      const source = pixel * 4;
      if (!data[source + 3] || chroma[pixel] <= chromaFloor) continue;
      const before = Math.max(0, x - radius);
      const after = Math.min(imageWidth - 1, x + radius);
      let localLight = luminance[pixel];
      let localChroma = 0;
      for (const nearby of nearbyRows) {
        localLight = Math.max(
          localLight,
          luminance[nearby + before],
          luminance[nearby + x],
          luminance[nearby + after],
        );
        localChroma += chroma[nearby + before] + chroma[nearby + x] + chroma[nearby + after];
      }

      let opacity: number;
      if (resolvedMode === "black") {
        const localContrast = localLight - luminance[pixel];
        const contrast = unit((localContrast - Math.max(8, 22 - faintInk * 0.14)) / Math.max(18, contrastRange));
        const denseInk = unit((scores[pixel] - Math.max(24, 55 - faintInk * 0.3)) / Math.max(25, peak * 0.55));
        opacity = Math.max(contrast, denseInk);
      } else {
        const excessChroma = chroma[pixel] - Math.min(5, Math.max(0, localChroma / 18));
        const contrast = unit((localLight - luminance[pixel] - 3) / contrastRange);
        const detail = contrast * unit((excessChroma - chromaFloor) / chromaRange);
        const globalDarkness = Math.max(0, paperLum - luminance[pixel]);
        const denseInk =
          chroma[pixel] > chromaFloor + 1.5
            ? Math.max(0.65 * unit((scores[pixel] - 20) / 39), unit((scores[pixel] - 35) / 60))
            : 0;
        const solidFill =
          scores[pixel] > effectiveMinScore + 4 &&
          chroma[pixel] > chromaFloor * 1.4 &&
          globalDarkness > 8
            ? 0.85 * unit((chroma[pixel] - chromaFloor * 1.4) / 14) * unit((globalDarkness - 6) / 18)
            : 0;
        opacity = Math.max(detail, denseInk, solidFill);
      }
      if (opacity <= 0) continue;

      const target = ((y - top) * canvas.width + x - left) * 4;
      cropped.data[target] = inkRed;
      cropped.data[target + 1] = inkGreen;
      cropped.data[target + 2] = inkBlue;
      const outAlpha = data[source + 3] * opacity;
      cropped.data[target + 3] = outAlpha;
      if (outAlpha > 0) writtenPixels++;
    }
  }
  if (writtenPixels === 0) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }
  context.putImageData(cropped, 0, 0);
  const trimTransparentMargins = (srcCanvas: HTMLCanvasElement): ImportedSealImage => {
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const sctx = srcCanvas.getContext("2d", { willReadFrequently: true });
    if (!sctx) return { importedImage: srcCanvas.toDataURL("image/png"), width: sw, height: sh };
    const sData = sctx.getImageData(0, 0, sw, sh).data;
    let tLeft = sw;
    let tTop = sh;
    let tRight = -1;
    let tBottom = -1;
    for (let ry = 0; ry < sh; ry++) {
      for (let rx = 0; rx < sw; rx++) {
        if (sData[(ry * sw + rx) * 4 + 3] > 8) {
          if (rx < tLeft) tLeft = rx;
          if (rx > tRight) tRight = rx;
          if (ry < tTop) tTop = ry;
          if (ry > tBottom) tBottom = ry;
        }
      }
    }
    if (tRight >= tLeft && tBottom >= tTop) {
      const pad = 2;
      const cl = Math.max(0, tLeft - pad);
      const ct = Math.max(0, tTop - pad);
      const cw = Math.min(sw - cl, tRight - tLeft + 1 + pad * 2);
      const ch = Math.min(sh - ct, tBottom - tTop + 1 + pad * 2);
      if (cl > 0 || ct > 0 || cw < sw || ch < sh) {
        const trimCanvas = document.createElement("canvas");
        trimCanvas.width = cw;
        trimCanvas.height = ch;
        const tctx = trimCanvas.getContext("2d");
        if (tctx) {
          tctx.drawImage(srcCanvas, cl, ct, cw, ch, 0, 0, cw, ch);
          return { importedImage: trimCanvas.toDataURL("image/png"), width: cw, height: ch };
        }
      }
    }
    return { importedImage: srcCanvas.toDataURL("image/png"), width: sw, height: sh };
  };
  if (Number.isFinite(rotationDeg) && Math.abs(rotationDeg) >= 0.1) {
    const rad = (rotationDeg * Math.PI) / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const rotW = Math.max(1, Math.ceil(canvas.width * cos + canvas.height * sin));
    const rotH = Math.max(1, Math.ceil(canvas.width * sin + canvas.height * cos));
    const rotCanvas = document.createElement("canvas");
    rotCanvas.width = rotW;
    rotCanvas.height = rotH;
    const rctx = rotCanvas.getContext("2d", { willReadFrequently: true });
    if (rctx) {
      rctx.translate(rotW / 2, rotH / 2);
      rctx.rotate(rad);
      rctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
      return trimTransparentMargins(rotCanvas);
    }
  }
  if (region) {
    return trimTransparentMargins(canvas);
  }
  return { importedImage: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
}

/**
 * Backward-compatible helper for red-ink stamp extraction.
 */
export function extractRedSeal(
  image: CanvasImageSource,
  width: number,
  height: number,
  options: SealExtractionOptions = {},
): ImportedSealImage | null {
  return extractStampFromImage(image, width, height, { inkColor: "red", ...options });
}

export async function importSealImage(
  file: File,
  extraction: SealExtractionOptions | false,
): Promise<ImportedSealImage | null> {
  const decoded = await decodeFileToImageSource(file);
  try {
    if (extraction) {
      return extractStampFromImage(decoded.source, decoded.width, decoded.height, extraction);
    }

    const importedImage = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    return { importedImage, width: decoded.width, height: decoded.height };
  } finally {
    decoded.activeUsers = Math.max(0, decoded.activeUsers - 1);
    if ((!decoded.cached || decoded.evicted) && decoded.activeUsers === 0) {
      closeCachedSource(decoded);
    }
  }
}
