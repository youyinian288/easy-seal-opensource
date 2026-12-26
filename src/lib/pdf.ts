import {
  BlendMode,
  PDFArray,
  PDFContentStream,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  StandardFonts,
  decodeFromBase64DataUri,
  degrees,
  drawImage,
  encodeToBase64,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFImage,
  type PDFObject,
  type PDFPage,
} from "pdf-lib";
import type { BatesStampOptions, ExportPdfOptions, PdfStampPlacement } from "@/types";
import { PDFJS_WORKER_SRC } from "@/lib/pdfjs-config";

const stampPlacementKey = PDFName.of("EasySealPlacementV1");
const stampImageKey = PDFName.of("EasySealPng");
const pngPrefix = "data:image/png;base64,";
const noRotation = degrees(0);
const scanPageWidth = 595;
const maxScanPixelSize = 2400;
const maxRasterDimension = 4096;
const maxRasterPixels = 16_000_000;

export interface RasterizePdfOptions {
  onProgress?: (page: number, total: number) => void;
  maxTotalBytes?: number;
}

export interface EncodedPdfImage {
  bytes: Uint8Array;
  format: "jpeg" | "png";
}

/**
 * 解析 1-based 页码区间字符串（如 "1-3, 5, 8-10"）为去重升序的 0-based 页面索引数组。
 */
export function parsePageRange(input: string, totalPages: number): number[] {
  if (totalPages <= 0) return [];
  const trimmed = input.trim().replace(/\s*[-–—]\s*/g, "-");
  if (!trimmed) return [];
  const indices = new Set<number>();
  for (const rawPart of trimmed.split(/[,;，；\s]+/)) {
    const part = rawPart.trim();
    if (!part) continue;
    const rangeMatch = part.match(/^(\d+)\s*[-–—]\s*(\d+)$/);
    if (rangeMatch) {
      let start = Number.parseInt(rangeMatch[1], 10);
      let end = Number.parseInt(rangeMatch[2], 10);
      if (start > end) [start, end] = [end, start];
      for (let p = Math.max(1, start); p <= Math.min(totalPages, end); p++) {
        indices.add(p - 1);
      }
      continue;
    }
    if (/^\d+$/.test(part)) {
      const p = Number.parseInt(part, 10);
      if (p >= 1 && p <= totalPages) indices.add(p - 1);
    } else {
      return [];
    }
  }
  return Array.from(indices).sort((a, b) => a - b);
}

function decodePdfText(obj: PDFObject | undefined): string | null {
  if (obj instanceof PDFString) return obj.decodeText();
  if (obj instanceof PDFHexString) return obj.decodeText();
  return null;
}

export function detectEmbeddedXmlAttachmentsFromDoc(doc: PDFDocument): string[] {
  const found = new Set<string>();
  const catalog = doc.catalog;
  if (!catalog) return [];
  const visitedNodes = new Set<PDFObject>();

  const inspectFileSpec = (specObj: PDFObject | undefined) => {
    const resolved = specObj instanceof PDFRef ? doc.context.lookup(specObj) : specObj;
    if (!(resolved instanceof PDFDict)) return;
    const name =
      decodePdfText(resolved.get(PDFName.of("UF"))) ??
      decodePdfText(resolved.get(PDFName.of("F")));
    if (name && /\.xml$/i.test(name.trim())) {
      found.add(name.trim());
    }
  };

  const af = doc.context.lookup(catalog.get(PDFName.of("AF")));
  if (af instanceof PDFArray) {
    for (const item of af.asArray()) inspectFileSpec(item);
  }

  const namesDict = doc.context.lookup(catalog.get(PDFName.of("Names")));
  if (namesDict instanceof PDFDict) {
    const embeddedFiles = doc.context.lookup(namesDict.get(PDFName.of("EmbeddedFiles")));
    const walkNameTree = (nodeObj: PDFObject | undefined) => {
      const node = nodeObj instanceof PDFRef ? doc.context.lookup(nodeObj) : nodeObj;
      if (!(node instanceof PDFDict) || visitedNodes.has(node)) return;
      visitedNodes.add(node);
      const namesArr = doc.context.lookup(node.get(PDFName.of("Names")));
      if (namesArr instanceof PDFArray) {
        const arr = namesArr.asArray();
        for (let i = 0; i < arr.length; i += 2) {
          const keyName = decodePdfText(doc.context.lookup(arr[i]));
          if (keyName && /\.xml$/i.test(keyName.trim())) {
            found.add(keyName.trim());
          }
          inspectFileSpec(arr[i + 1]);
        }
      }
      const kids = doc.context.lookup(node.get(PDFName.of("Kids")));
      if (kids instanceof PDFArray) {
        for (const kid of kids.asArray()) walkNameTree(kid);
      }
    };
    walkNameTree(embeddedFiles);
  }

  return Array.from(found);
}

/**
 * 检测 PDF 中是否包含 ZUGFeRD / Factur-X / XRechnung 等 PDF/A-3 内嵌 XML 附件。
 * 用于提醒并核验 pdf-lib 写入印章后内嵌 XML 附件是否完整保留。
 */
export async function detectEmbeddedXmlAttachments(
  pdfBytes: ArrayBuffer | Uint8Array | PDFDocument,
): Promise<string[]> {
  try {
    const doc = pdfBytes instanceof PDFDocument
      ? pdfBytes
      : await PDFDocument.load(pdfBytes, { updateMetadata: false });
    return detectEmbeddedXmlAttachmentsFromDoc(doc);
  } catch {
    return [];
  }
}

/**
 * 浏览器端防篡改整页栅格化导出：将已扁平化盖章的 PDF 逐页渲染为高分辨率图像再重组为 PDF，
 * 将印章合并到页面图像中（注意：会失去可选文字及内嵌 XML）。
 */
export async function rasterizeStampedPdfBytes(
  stampedBytes: Uint8Array,
  renderScale = 2,
  password?: string,
  options?: RasterizePdfOptions,
): Promise<Uint8Array> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(stampedBytes),
    password,
    isEvalSupported: false,
  });
  try {
    const srcDoc = await loadingTask.promise;
    const outDoc = await PDFDocument.create();
    const totalPages = srcDoc.numPages;
    let totalJpegBytes = 0;

    for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
      const page = await srcDoc.getPage(pageIdx + 1);
      const canvas = document.createElement("canvas");
      let jpgBytes: Uint8Array;
      let baseWidth: number;
      let baseHeight: number;
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        baseWidth = baseViewport.width;
        baseHeight = baseViewport.height;
        const baseW = Math.max(1, baseWidth);
        const baseH = Math.max(1, baseHeight);
        const maxScaleByDim = Math.min(maxRasterDimension / baseW, maxRasterDimension / baseH);
        const maxScaleByPixels = Math.sqrt(maxRasterPixels / (baseW * baseH));
        const effectiveScale = Math.min(renderScale, maxScaleByDim, maxScaleByPixels);
        const hiViewport = page.getViewport({ scale: effectiveScale });

        canvas.width = Math.min(maxRasterDimension, Math.max(1, Math.floor(hiViewport.width)));
        canvas.height = Math.min(maxRasterDimension, Math.max(1, Math.floor(hiViewport.height)));
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Cannot create rasterize canvas");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: hiViewport }).promise;
        const blob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(
            (res) => (res ? resolve(res) : reject(new Error("Rasterize encode failed"))),
            "image/jpeg",
            0.9,
          );
        });
        jpgBytes = new Uint8Array(await blob.arrayBuffer());
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
      }

      totalJpegBytes += jpgBytes.byteLength;
      if (options?.maxTotalBytes !== undefined && totalJpegBytes > options.maxTotalBytes) {
        throw new Error("PDF_SIZE_LIMIT_EXCEEDED");
      }

      const embedded = await outDoc.embedJpg(jpgBytes);
      const outPage = outDoc.addPage([baseWidth, baseHeight]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseWidth,
        height: baseHeight,
      });
      options?.onProgress?.(pageIdx + 1, totalPages);
    }
    return await outDoc.save({ updateFieldAppearances: false });
  } finally {
    await loadingTask.destroy();
  }
}

function translatePdfError(
  key: string,
  fallback: string,
  params?: Record<string, string | number>,
): string {
  const fn = (
    globalThis as {
      __easySealTranslateError?: (
        k: string,
        f: string,
        p?: Record<string, string | number>,
      ) => string;
    }
  ).__easySealTranslateError;
  return fn ? fn(key, fallback, params) : fallback;
}

/**
 * 将一组编码后的图片按 A4 宽度（595pt）等比合成为 PDF 字节数组。
 */
export async function createPdfFromImages(
  images: readonly EncodedPdfImage[],
): Promise<Uint8Array> {
  if (images.length === 0) {
    throw new Error(
      translatePdfError(
        "errors.pdfCreateRequiresImage",
        "At least one image is required to create a PDF",
      ),
    );
  }
  const pdfDoc = await PDFDocument.create();
  for (const item of images) {
    const embedded =
      item.format === "png"
        ? await pdfDoc.embedPng(item.bytes)
        : await pdfDoc.embedJpg(item.bytes);
    if (embedded.width <= 0 || embedded.height <= 0) continue;
    const height = scanPageWidth * embedded.height / embedded.width;
    const page = pdfDoc.addPage([scanPageWidth, height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: scanPageWidth,
      height,
    });
  }
  if (pdfDoc.getPageCount() === 0) {
    throw new Error(
      translatePdfError(
        "errors.pdfCreateNoValidImages",
        "No valid images to embed in PDF",
      ),
    );
  }
  return pdfDoc.save({ updateFieldAppearances: false });
}

async function normalizeImageFileToJpeg(file: File): Promise<EncodedPdfImage> {
  let source: CanvasImageSource;
  let srcWidth: number;
  let srcHeight: number;
  let closeBitmap: (() => void) | undefined;

  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    source = bitmap;
    srcWidth = bitmap.width;
    srcHeight = bitmap.height;
    closeBitmap = () => bitmap.close();
  } else {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      source = img;
      srcWidth = img.naturalWidth;
      srcHeight = img.naturalHeight;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  try {
    if (srcWidth <= 0 || srcHeight <= 0) {
      throw new Error(`Invalid image dimensions for ${file.name}`);
    }
    const longest = Math.max(srcWidth, srcHeight);
    const scale = longest > maxScanPixelSize ? maxScanPixelSize / longest : 1;
    const width = Math.max(1, Math.round(srcWidth * scale));
    const height = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Cannot create canvas context");
    // 填充白底，防止透明 PNG 转 JPEG 时背景变黑
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("Failed to encode image"))),
        "image/jpeg",
        0.82,
      );
    });
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      format: "jpeg",
    };
  } finally {
    closeBitmap?.();
  }
}

/**
 * 将浏览器选中的多张图片（JPG/PNG/WebP/HEIC 等）合成为单个 PDF File。
 */
export async function convertImageFilesToPdf(
  files: readonly File[],
  fileName?: string,
): Promise<File> {
  const encoded: EncodedPdfImage[] = [];
  for (const file of files) {
    encoded.push(await normalizeImageFileToJpeg(file));
  }
  const pdfBytes = await createPdfFromImages(encoded);

  let resolvedName = fileName?.trim();
  if (!resolvedName) {
    if (files.length === 1) {
      const base = files[0].name.replace(/\.[^.]+$/, "").trim();
      resolvedName = `${base || "Scan"}.pdf`;
    } else {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}.${pad(now.getMinutes())}`;
      resolvedName = `Scan ${stamp}.pdf`;
    }
  } else if (!resolvedName.toLowerCase().endsWith(".pdf")) {
    resolvedName = `${resolvedName}.pdf`;
  }

  return new File([new Uint8Array(pdfBytes)], resolvedName, { type: "application/pdf" });
}

function readStampPlacement(metadata: PDFHexString): PdfStampPlacement | undefined {
  try {
    const placement: PdfStampPlacement = JSON.parse(metadata.decodeText());
    if (
      typeof placement.id === "string" && placement.id.length > 0 &&
      Number.isSafeInteger(placement.sealId) &&
      Number.isFinite(placement.position.x) && Number.isFinite(placement.position.y) &&
      Number.isFinite(placement.size.width) && placement.size.width > 0 &&
      Number.isFinite(placement.size.height) && placement.size.height > 0 &&
      Number.isFinite(placement.rotation) &&
      Number.isFinite(placement.opacity) && placement.opacity >= 0 && placement.opacity <= 1
    ) {
      const { id, sealId, position: { x, y }, size: { width, height }, rotation, opacity } = placement;
      const hasValidBalloonNumber =
        typeof placement.balloonNumber === "number" &&
        Number.isSafeInteger(placement.balloonNumber) &&
        placement.balloonNumber > 0;
      return {
        id, sealId, pageIndex: 0, position: { x, y }, size: { width, height }, rotation, opacity,
        ...(placement.sizeLocked === true ? { sizeLocked: true } : {}),
        ...(typeof placement.crossPageSealId === "string" && placement.crossPageSealId
          ? { crossPageSealId: placement.crossPageSealId }
          : {}),
        ...(hasValidBalloonNumber ? { balloonNumber: placement.balloonNumber } : {}),
        ...(typeof placement.balloonColor === "string" && placement.balloonColor.length > 0
          ? { balloonColor: placement.balloonColor }
          : {}),
        ...(typeof placement.balloonNote === "string"
          ? { balloonNote: placement.balloonNote }
          : {}),
      };
    }
  } catch {
    // Leave annotations with unreadable metadata in the PDF.
  }
}

export function createCrossPageSealPlacements(
  image: CanvasImageSource,
  source: { width: number; height: number },
  pages: readonly { width: number; height: number }[],
  sealId: number,
  opacity = 1,
  targetWidthPt?: number,
  targetHeightPt?: number,
): PdfStampPlacement[] {
  if (pages.length < 2) throw new Error("A cross-page seal requires at least two pages");

  const groupId = crypto.randomUUID();
  const strips = pages.map((page, index) => {
    const start = index * source.width / pages.length;
    const end = (index + 1) * source.width / pages.length;
    const x = source.width >= pages.length ? Math.floor(start) : start;
    const width = (source.width >= pages.length ? Math.floor(end) : end) - x;
    return { page, x, width };
  });
  // Use the same physical scale and vertical offset even on mixed-size pages.
  const pageHeight = pages.reduce((height, page) => Math.min(height, page.height), Infinity);
  const hasWidth = targetWidthPt !== undefined && Number.isFinite(targetWidthPt) && targetWidthPt > 0;
  const hasHeight = targetHeightPt !== undefined && Number.isFinite(targetHeightPt) && targetHeightPt > 0;
  const sourceAspect = source.width > 0 && source.height > 0 ? source.height / source.width : 1;
  const desiredWidthPt = hasWidth
    ? targetWidthPt
    : hasHeight && sourceAspect > 0
      ? targetHeightPt / sourceAspect
      : 120;
  const desiredHeightPt = hasHeight
    ? targetHeightPt
    : desiredWidthPt * sourceAspect;
  const fitFactor = strips.reduce(
    (factor, { page, width }) => {
      const stripWidthPt = (width / source.width) * desiredWidthPt;
      return stripWidthPt > 0 ? Math.min(factor, page.width / stripWidthPt) : factor;
    },
    Math.min(1, pageHeight / desiredHeightPt),
  );
  const totalWidthPt = desiredWidthPt * fitFactor;
  const height = desiredHeightPt * fitFactor;
  const y = (pageHeight - height) / 2;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Cannot create a cross-page seal canvas");

  return strips.map(({ page, x, width }, pageIndex) => {
    canvas.width = Math.ceil(width);
    canvas.height = source.height;
    context.drawImage(image, x, 0, width, source.height, 0, 0, canvas.width, canvas.height);
    const displayWidth = (width / source.width) * totalWidthPt;
    return {
      id: crypto.randomUUID(),
      crossPageSealId: groupId,
      sealId,
      pageIndex,
      position: { x: page.width - displayWidth, y },
      size: { width: displayWidth, height },
      rotation: 0,
      opacity: Math.min(1, Math.max(0.1, Number.isFinite(opacity) ? opacity : 1)),
      imageUrl: canvas.toDataURL("image/png"),
    };
  });
}

// Collect indirect objects used by an annotation or by the rest of the PDF.
function collectReferences(doc: PDFDocument, roots: (PDFObject | undefined)[]): Set<PDFRef> {
  const refs = new Set<PDFRef>();
  const pending = [...roots];
  while (pending.length) {
    const object = pending.pop();
    if (object instanceof PDFRef) {
      if (refs.has(object)) continue;
      refs.add(object);
      pending.push(doc.context.lookup(object));
    } else if (object instanceof PDFDict) {
      for (const [, value] of object.entries()) pending.push(value);
    } else if (object instanceof PDFArray) {
      for (const value of object.asArray()) pending.push(value);
    } else if (object instanceof PDFStream) {
      pending.push(object.dict);
    }
  }
  return refs;
}

export async function openPdfForEditing(file: Blob, preloadedData?: ArrayBuffer) {
  const data = preloadedData ?? (await file.arrayBuffer());
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(data, { updateMetadata: false });
    if (!doc.catalog || doc.getPageCount() === 0) {
      throw new Error("Invalid PDF structure: missing catalog or pages");
    }
  } catch {
    // PDF.js may still preview the file. Keep the encrypted signature fallback.
    return {
      baseFile: file,
      data,
      placements: [] as PdfStampPlacement[],
      embeddedXmlFiles: [] as string[],
      hasDigitalSignature: await detectPdfDigitalSignatures(data),
    };
  }

  // Inspect the single parsed PDFDocument once before extracting stamps.
  const embeddedXmlFiles = detectEmbeddedXmlAttachmentsFromDoc(doc);
  const hasDigitalSignature = detectPdfDigitalSignaturesFromDoc(doc);
  const editable = await extractEditableStamps(doc, file, data);
  return { ...editable, embeddedXmlFiles, hasDigitalSignature };
}

async function extractEditableStamps(doc: PDFDocument, file: Blob, data: ArrayBuffer) {
  const placements: PdfStampPlacement[] = [];
  const removed: PDFRef[] = [];
  const imageCache = new Map<PDFRawStream, string>();
  const ids = new Set<string>();
  doc.getPages().forEach((page, pageIndex) => {
    const annotations = doc.context.lookup(page.node.get(PDFName.Annots));
    if (!(annotations instanceof PDFArray)) return;

    // Iterate over a snapshot so removing annotations preserves document order.
    annotations.asArray().forEach((ref) => {
      if (!(ref instanceof PDFRef)) return;
      const annotation = doc.context.lookup(ref);
      if (!(annotation instanceof PDFDict) || annotation.get(PDFName.of("Subtype")) !== PDFName.of("Stamp")) return;

      const metadata = annotation.get(stampPlacementKey);
      const image = doc.context.lookup(annotation.get(stampImageKey));
      if (!(metadata instanceof PDFHexString) || !(image instanceof PDFRawStream)) return;
      const placement = readStampPlacement(metadata);
      if (!placement) return;

      let imageUrl = imageCache.get(image);
      if (!imageUrl) {
        const bytes = image.getContents();
        if (bytes.length < 8 || ![137, 80, 78, 71, 13, 10, 26, 10].every((byte, index) => bytes[index] === byte)) return;
        imageUrl = pngPrefix + encodeToBase64(bytes);
        imageCache.set(image, imageUrl);
      }
      if (ids.has(placement.id)) placement.id = crypto.randomUUID();
      ids.add(placement.id);
      placements.push({ ...placement, pageIndex, imageUrl });
      const index = annotations.indexOf(ref);
      if (index !== undefined) annotations.remove(index);
      removed.push(ref);
    });
  });

  if (!removed.length) return { baseFile: file, placements, data };

  // Remove detached appearances and PNGs so repeated editing does not inflate the file.
  const retained = collectReferences(doc, Object.values(doc.context.trailerInfo));
  for (const ref of collectReferences(doc, removed)) {
    if (!retained.has(ref)) doc.context.delete(ref);
  }

  const bytes = await doc.save({ updateFieldAppearances: false });
  return { baseFile: new Blob([bytes as BlobPart], { type: "application/pdf" }), placements, data: bytes };
}

function mapVisualPointToPdf(
  crop: { x: number; y: number; width: number; height: number },
  pageRotation: number,
  visualX: number,
  visualY: number,
): { x: number; y: number } {
  switch (pageRotation) {
    case 90:
      return { x: crop.x + visualY, y: crop.y + visualX };
    case 180:
      return { x: crop.x + crop.width - visualX, y: crop.y + visualY };
    case 270:
      return { x: crop.x + crop.width - visualY, y: crop.y + crop.height - visualX };
    default:
      return { x: crop.x + visualX, y: crop.y + crop.height - visualY };
  }
}

function ensurePageContentWrapped(
  pdfDoc: PDFDocument,
  page: PDFPage,
  wrappedPages: WeakSet<PDFPage>,
): void {
  if (wrappedPages.has(page)) return;
  const { context } = pdfDoc;
  const startStream = context.register(
    PDFContentStream.of(context.obj({}), [pushGraphicsState()]),
  );
  const endStream = context.register(
    PDFContentStream.of(context.obj({}), [popGraphicsState()]),
  );
  page.node.wrapContentStreams(startStream, endStream);
  wrappedPages.add(page);
}

/**
 * 在 PDF 所有页面上直接写入矢量 Bates 连续编号，返回下一个可用序号。
 */
export async function applyBatesNumbersToDocument(
  pdfDoc: PDFDocument,
  bates: BatesStampOptions,
  wrappedPages = new WeakSet<PDFPage>(),
): Promise<number> {
  if (!bates.enabled) return bates.startNumber;
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSize = Math.max(6, Math.min(32, bates.fontSize ?? 10));
  const margin = Math.max(8, Math.min(120, bates.margin ?? 24));
  const digits = Math.max(1, Math.min(12, Math.floor(bates.digits || 4)));
  const prefix = bates.prefix ?? "";
  // Helvetica cannot encode CJK. Render only the prefix once and keep numbers searchable.
  const supported = new Set(font.getCharacterSet());
  let prefixImage: PDFImage | undefined;
  let prefixWidth = 0;
  if (Array.from(prefix).some(ch => !supported.has(ch.codePointAt(0)!))) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Cannot render Bates prefix");
    const scale = 4;
    const cssFont = String(fontSize * scale) + "px sans-serif";
    ctx.font = cssFont;
    canvas.width = Math.ceil(ctx.measureText(prefix).width) + 4;
    canvas.height = Math.ceil(fontSize * scale * 1.5);
    ctx.font = cssFont;
    ctx.fillStyle = "#262626";
    ctx.fillText(prefix, 2, fontSize * scale);
    prefixWidth = canvas.width / scale;
    prefixImage = await pdfDoc.embedPng(canvas.toDataURL("image/png"));
  }
  let current = Math.max(0, Math.floor(bates.startNumber ?? 1));

  for (const page of pdfDoc.getPages()) {
    ensurePageContentWrapped(pdfDoc, page, wrappedPages);
    const crop = page.getCropBox();
    const pageRotation = ((page.getRotation().angle % 360) + 360) % 360;
    const visualWidth = pageRotation === 90 || pageRotation === 270 ? crop.height : crop.width;
    const visualHeight = pageRotation === 90 || pageRotation === 270 ? crop.width : crop.height;

    const label = (prefixImage ? "" : prefix) + String(current).padStart(digits, "0");
    const textWidth = prefixWidth + font.widthOfTextAtSize(label, fontSize);
    const textHeight = font.heightAtSize(fontSize);

    let visualX: number;
    let visualY: number;
    switch (bates.position) {
      case "topLeft":
        visualX = margin;
        visualY = margin + textHeight;
        break;
      case "topRight":
        visualX = Math.max(margin, visualWidth - margin - textWidth);
        visualY = margin + textHeight;
        break;
      case "bottomLeft":
        visualX = margin;
        visualY = Math.max(margin + textHeight, visualHeight - margin);
        break;
      case "bottomRight":
      default:
        visualX = Math.max(margin, visualWidth - margin - textWidth);
        visualY = Math.max(margin + textHeight, visualHeight - margin);
        break;
    }

    if (prefixImage) {
      page.drawImage(prefixImage, {
        ...mapVisualPointToPdf(crop, pageRotation, visualX, visualY + fontSize / 2),
        width: prefixWidth,
        height: fontSize * 1.5,
        rotate: degrees(pageRotation),
      });
    }
    const { x, y } = mapVisualPointToPdf(crop, pageRotation, visualX + prefixWidth, visualY);
    page.drawText(label, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0.15, 0.15, 0.15),
      rotate: degrees(pageRotation),
    });
    current += 1;
  }

  return current;
}

/**
 * 在已加载的 PDFDocument 上写入印章（可编辑批注或 Vector-Safe 扁平化固化）并保存为字节流。
 */
export async function stampPdfDocument(
  pdfDoc: PDFDocument,
  placements: PdfStampPlacement[],
  sealDataMap: Map<number, string>,
  options: ExportPdfOptions = {},
): Promise<Uint8Array> {
  const flatten = Boolean(options.flatten);
  const pages = pdfDoc.getPages();
  const { context } = pdfDoc;
  const images = new Map<string, { image: PDFImage; pngRef?: PDFRef }>();
  const wrappedPages = new WeakSet<PDFPage>();

  for (const { imageUrl, ...placement } of placements) {
    const page = pages[placement.pageIndex];
    if (!page) {
      throw new Error(
        translatePdfError(
          "errors.sealPageNotFound",
          "Target PDF page does not exist",
        ),
      );
    }

    const sealDataUrl = imageUrl ?? sealDataMap.get(placement.sealId);
    if (!sealDataUrl) {
      throw new Error(
        translatePdfError(
          "errors.sealNotFoundForPlacement",
          `Seal ${placement.sealId} not found`,
          { id: placement.sealId },
        ),
      );
    }

    let embedded = images.get(sealDataUrl);
    if (!embedded) {
      const bytes = decodeFromBase64DataUri(sealDataUrl);
      embedded = {
        image: await pdfDoc.embedPng(bytes),
        ...(flatten ? {} : { pngRef: context.register(context.stream(bytes)) }),
      };
      images.set(sealDataUrl, embedded);
    }

    const crop = page.getCropBox();
    const pageRotation = ((page.getRotation().angle % 360) + 360) % 360;
    let width = placement.size.width;
    let height = placement.size.height;
    const rotation = pageRotation - placement.rotation;
    const angle = rotation * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    let halfWidth = (Math.abs(cos) * width + Math.abs(sin) * height) / 2;
    let halfHeight = (Math.abs(sin) * width + Math.abs(cos) * height) / 2;

    const visualX = placement.position.x + width / 2;
    const visualY = placement.position.y + height / 2;
    let { x: centerX, y: centerY } = mapVisualPointToPdf(crop, pageRotation, visualX, visualY);

    // Ensure rotated/enlarged stamps placed near page edges are never clipped by the page CropBox.
    if (!placement.crossPageSealId && crop.width > 0 && crop.height > 0) {
      const fullW = 2 * halfWidth;
      const fullH = 2 * halfHeight;
      if (fullW > crop.width || fullH > crop.height) {
        const fit = Math.min(crop.width / Math.max(1e-6, fullW), crop.height / Math.max(1e-6, fullH));
        width *= fit;
        height *= fit;
        halfWidth *= fit;
        halfHeight *= fit;
      }
      const minCenterX = crop.x + halfWidth;
      const maxCenterX = Math.max(minCenterX, crop.x + crop.width - halfWidth);
      const minCenterY = crop.y + halfHeight;
      const maxCenterY = Math.max(minCenterY, crop.y + crop.height - halfHeight);
      centerX = Math.min(Math.max(centerX, minCenterX), maxCenterX);
      centerY = Math.min(Math.max(centerY, minCenterY), maxCenterY);
    }

    const isBalloon = typeof placement.balloonNumber === "number";

    if (flatten) {
      // Vector-Safe Flatten: burn the stamp directly into the page content stream
      // using Multiply blend mode (or Normal for opaque QC balloons) while keeping original document text searchable.
      ensurePageContentWrapped(pdfDoc, page, wrappedPages);
      page.drawImage(embedded.image, {
        x: centerX - (cos * width - sin * height) / 2,
        y: centerY - (sin * width + cos * height) / 2,
        width,
        height,
        rotate: degrees(rotation),
        opacity: placement.opacity,
        blendMode: isBalloon ? BlendMode.Normal : BlendMode.Multiply,
      });
      continue;
    }

    const appearance = context.formXObject(drawImage("Seal", {
      x: halfWidth - (cos * width - sin * height) / 2,
      y: halfHeight - (sin * width + cos * height) / 2,
      width,
      height,
      rotate: degrees(rotation),
      xSkew: noRotation,
      ySkew: noRotation,
      graphicsState: "SealOpacity",
    }), {
      BBox: [0, 0, 2 * halfWidth, 2 * halfHeight],
      Resources: {
        XObject: { Seal: embedded.image.ref },
        ExtGState: {
          SealOpacity: {
            Type: "ExtGState",
            ca: placement.opacity,
            ...(isBalloon ? {} : { BM: PDFName.of("Multiply") }),
          },
        },
      },
    });

    const annotation = context.obj({
      Type: "Annot",
      Subtype: "Stamp",
      F: 4, // Print the stamp along with the page.
      Rect: [centerX - halfWidth, centerY - halfHeight, centerX + halfWidth, centerY + halfHeight],
      AP: { N: context.register(appearance) },
      [stampPlacementKey.decodeText()]: PDFHexString.fromText(JSON.stringify(placement)),
      [stampImageKey.decodeText()]: embedded.pngRef!,
    });
    const annotations = page.node.Annots() ?? context.obj([]);
    annotations.push(context.register(annotation));
    page.node.set(PDFName.Annots, annotations);
  }

  if (options.bates?.enabled) {
    await applyBatesNumbersToDocument(pdfDoc, options.bates, wrappedPages);
  }

  return await pdfDoc.save({ updateFieldAppearances: false });
}

/**
 * 导出带有印章（及可选扁平化/Bates 编号）的 PDF。
 */
export async function exportPdfWithSeals(
  pdfFile: Blob,
  placements: PdfStampPlacement[],
  sealDataMap: Map<number, string>,
  options: ExportPdfOptions = {},
): Promise<Uint8Array> {
  try {
    const arrayBuffer = await pdfFile.arrayBuffer();
    if (placements.length === 0 && !options.bates?.enabled) {
      return new Uint8Array(arrayBuffer);
    }

    const pdfDoc = await PDFDocument.load(arrayBuffer, { updateMetadata: false });
    return await stampPdfDocument(pdfDoc, placements, sealDataMap, options);
  } catch (error) {
    console.error("PDF导出失败:", error);
    throw new Error(
      translatePdfError("errors.pdfExportFailed", "Failed to export PDF"),
    );
  }
}

function scanBytesForDigitalSignature(bytes: Uint8Array): boolean {
  const decoder = new TextDecoder("latin1");
  const chunkSize = 256 * 1024;
  const overlap = 128;
  let hasByteRange = false;
  let hasSigSubFilter = false;

  for (let offset = 0; offset < bytes.length; offset += chunkSize - overlap) {
    const end = Math.min(bytes.length, offset + chunkSize);
    const chunk = decoder.decode(bytes.subarray(offset, end));
    if (/\/Type\s*\/Sig\b/.test(chunk)) {
      return true;
    }
    if (!hasByteRange && /\/ByteRange\s*\[/.test(chunk)) {
      hasByteRange = true;
    }
    if (
      !hasSigSubFilter &&
      /\/SubFilter\s*\/(?:adbe\.pkcs7|ETSI\.CAdES|ETSI\.RFC3161)/.test(chunk)
    ) {
      hasSigSubFilter = true;
    }
    if (hasByteRange && hasSigSubFilter) {
      return true;
    }
    if (end >= bytes.length) break;
  }
  return false;
}

export function detectPdfDigitalSignaturesFromDoc(doc: PDFDocument): boolean {
  if (!doc.catalog) return false;
  const ftKey = PDFName.of("FT");
  const sigName = PDFName.of("Sig");
  const vKey = PDFName.of("V");
  const kidsKey = PDFName.of("Kids");
  const parentKey = PDFName.of("Parent");
  const visited = new Set<PDFObject>();

  const inspectField = (obj: PDFObject | undefined, inheritedFt?: PDFObject): boolean => {
    const resolved = obj instanceof PDFRef ? doc.context.lookup(obj) : obj;
    if (!(resolved instanceof PDFDict) || visited.has(resolved)) return false;
    visited.add(resolved);

    const effectiveFt = resolved.get(ftKey) ?? inheritedFt;
    if (effectiveFt === sigName && resolved.has(vKey)) {
      const value = doc.context.lookup(resolved.get(vKey));
      if (value instanceof PDFDict) {
        return true;
      }
    }

    const kids = doc.context.lookup(resolved.get(kidsKey));
    if (kids instanceof PDFArray) {
      for (const kid of kids.asArray()) {
        if (inspectField(kid, effectiveFt)) return true;
      }
    }

    if (resolved.has(parentKey)) {
      if (inspectField(resolved.get(parentKey))) return true;
    }

    return false;
  };

  const acroForm = doc.catalog.lookupMaybe(PDFName.of("AcroForm"), PDFDict);
  if (acroForm) {
    const fields = acroForm.lookupMaybe(PDFName.of("Fields"), PDFArray);
    if (fields) {
      for (const ref of fields.asArray()) {
        if (inspectField(ref)) return true;
      }
    }
  }

  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    if (!annots) continue;
    for (const ref of annots.asArray()) {
      if (inspectField(ref)) return true;
    }
  }

  const perms = doc.catalog.lookupMaybe(PDFName.of("Perms"), PDFDict);
  if (perms) {
    for (const key of [PDFName.of("DocMDP"), PDFName.of("UR3"), PDFName.of("UR")]) {
      if (perms.lookupMaybe(key, PDFDict)) return true;
    }
  }

  return false;
}

/**
 * Detect whether a PDF already contains an existing digital signature (/Sig /ByteRange).
 * Runs purely in memory so users can be warned before adding visual stamps.
 */
export async function detectPdfDigitalSignatures(
  source: ArrayBuffer | Uint8Array | Blob,
  parsedDoc?: PDFDocument,
): Promise<boolean> {
  if (parsedDoc) {
    return detectPdfDigitalSignaturesFromDoc(parsedDoc);
  }

  const bytes =
    source instanceof Uint8Array
      ? source
      : source instanceof Blob
        ? new Uint8Array(await source.arrayBuffer())
        : new Uint8Array(source);

  try {
    const doc = await PDFDocument.load(bytes, {
      updateMetadata: false,
      ignoreEncryption: true,
    });
    if (detectPdfDigitalSignaturesFromDoc(doc)) {
      return true;
    }
    if (!doc.isEncrypted) {
      return false;
    }
  } catch {
    // Unparseable or strongly encrypted PDFs fall back to chunked byte scan below.
  }

  try {
    return scanBytesForDigitalSignature(bytes);
  } catch {
    return false;
  }
}

/**
 * Parse a human page range expression like "1,3-5,8" into sorted 0-based page indices.
 */
export function parsePageRangeExpression(expr: string, totalPages: number): number[] {
  return parsePageRange(expr.replace(/[~〜]/g, "-").replace(/、/g, ","), totalPages);
}
