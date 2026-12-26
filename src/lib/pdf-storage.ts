import { db } from "./db";
import { PDFJS_WORKER_SRC } from "./pdfjs-config";
import { getTranslation } from "./translations";
import { useSettingStore } from "@/store/useSettingStore";
import type { PdfFileMeta, ThumbnailOptions, PdfOperationResult, PdfDocumentRecord } from "@/types/pdf";

function translateStorageError(key: string, fallback: string): string {
  const language = useSettingStore.getState().language;
  const translated = getTranslation(key, language, fallback);
  return translated === key ? fallback : translated;
}

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: string; inner?: { name?: string } };
  return (
    err.name === "QuotaExceededError" ||
    err.inner?.name === "QuotaExceededError"
  );
}

/**
 * 单次解析PDF以同时提取缩略图和页数，并在完成后释放PDF.js文档资源
 */
async function extractPdfThumbnailAndPageCount(
  file: Blob,
  options: ThumbnailOptions = {}
): Promise<{ thumbnail: string; pageCount: number }> {
  const { width = 200, height = 200, quality = 0.8 } = options;

  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer, isEvalSupported: false });
  try {
    const pdf = await loadingTask.promise;
    const pageCount = pdf.numPages;
    let thumbnail = '';
    try {
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 1 });
      const scale = Math.min(width / viewport.width, height / viewport.height);
      const scaledViewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) {
        throw new Error('无法创建Canvas上下文');
      }

      canvas.width = scaledViewport.width;
      canvas.height = scaledViewport.height;

      await page.render({
        canvasContext: context,
        viewport: scaledViewport,
      }).promise;

      thumbnail = canvas.toDataURL('image/jpeg', quality);
    } catch (renderError) {
      console.error('生成PDF缩略图失败:', renderError);
      thumbnail = createDefaultThumbnail(width, height);
    }

    return { thumbnail, pageCount };
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * 创建默认缩略图
 */
function createDefaultThumbnail(width: number, height: number): string {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return '';
  }
  
  canvas.width = width;
  canvas.height = height;
  
  // 绘制背景
  ctx.fillStyle = '#fff9f0';
  ctx.fillRect(0, 0, width, height);
  
  // 绘制边框
  ctx.strokeStyle = '#e2d3c2';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);
  
  // 绘制PDF图标
  ctx.fillStyle = '#685952';
  ctx.font = `${Math.min(width, height) * 0.2}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PDF', width / 2, height / 2);
  
  return canvas.toDataURL('image/png');
}

/**
 * 处理文件名冲突
 */
export function resolveFileNameConflict(fileName: string, existingNames: string[]): string {
  if (!existingNames.includes(fileName)) {
    return fileName;
  }
  
  const nameWithoutExt = fileName.replace(/\.pdf$/i, '');
  let counter = 1;
  let newName = `${nameWithoutExt} (${counter}).pdf`;
  
  while (existingNames.includes(newName)) {
    counter++;
    newName = `${nameWithoutExt} (${counter}).pdf`;
  }
  
  return newName;
}

/**
 * 保存PDF文件
 */
export async function savePdfFile(record: PdfDocumentRecord): Promise<number> {
  const id = await db.pdfs.put(record);
  return id;
}

/**
 * 获取PDF文件
 */
export async function getPdfFile(id: number): Promise<PdfDocumentRecord | undefined> {
  return db.pdfs.get(id);
}

/**
 * 更新PDF文件
 */
export async function updatePdfFile(id: number, file: File): Promise<void> {
  const existingRecord = await db.pdfs.get(id);
  if (!existingRecord) {
    throw new Error(translateStorageError("errors.pdfNotFound", "PDF file not found"));
  }

  // 单次解析生成新的缩略图和页数
  const { thumbnail, pageCount } = await extractPdfThumbnailAndPageCount(file);

  // 更新记录（直接保存File/Blob引用，避免再次调用file.arrayBuffer()复制整个文件内存）
  const updatedRecord: PdfDocumentRecord = {
    ...existingRecord,
    file,
    thumbnail,
    pageCount,
    size: file.size,
    updatedAt: new Date().toISOString(),
  };

  await db.pdfs.put(updatedRecord);
}

/**
 * 删除PDF文件
 */
export async function deletePdfFile(id: number): Promise<void> {
  await db.transaction("rw", db.pdfs, db.pdfDrafts, async () => {
    await db.pdfs.delete(id);
    await db.pdfDrafts.delete(id);
  });
}

/**
 * 列出所有PDF文件ID（仅读取 createdAt 索引主键，不加载任何 Blob）
 */
export async function listPdfIds(): Promise<number[]> {
  const keys = await db.pdfs.orderBy("createdAt").reverse().primaryKeys();
  return keys.filter((k): k is number => typeof k === "number");
}

/**
 * 列出所有PDF文件
 */
export async function listPdfFiles(): Promise<PdfFileMeta[]> {
  const records = await db.pdfs.orderBy("createdAt").reverse().toArray();
  return records.map(({ file, ...meta }) => {
    void file;
    return meta;
  });
}

/**
 * 保存PDF文件并生成缩略图
 */
export async function savePdfWithThumbnail(
  file: File,
  existingNames: string[] = []
): Promise<PdfOperationResult> {
  try {
    // 检查文件类型（兼容部分浏览器/系统拖拽 PDF 时 file.type 为空或 octet-stream）
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
      return {
        success: false,
        error: translateStorageError("errors.invalidPdfFile", "Only PDF files are supported"),
      };
    }

    if (file.size === 0) {
      return {
        success: false,
        error: translateStorageError(
          "errors.emptyPdfFile",
          "This PDF file is empty (0 bytes). Please choose a valid PDF.",
        ),
      };
    }
    
    // 检查文件大小（50MB限制）
    const maxSize = 50 * 1024 * 1024; // 50MB
    if (file.size > maxSize) {
      return {
        success: false,
        error: translateStorageError("pdfExtra.sizeLimit", "File must be 50 MB or smaller"),
      };
    }
    
    // 处理文件名冲突
    const resolvedName = resolveFileNameConflict(file.name, existingNames);

    // 单次解析同时提取缩略图和页面数量
    let thumbnail: string;
    let pageCount: number;
    try {
      const extracted = await extractPdfThumbnailAndPageCount(file);
      thumbnail = extracted.thumbnail;
      pageCount = extracted.pageCount;
    } catch (error) {
      if (error instanceof Error && error.name === "PasswordException") throw error;
      console.error('获取PDF页面数量失败:', error);
      throw new Error(
        translateStorageError(
          "errors.corruptedPdfFile",
          "Unable to read this PDF. The file may be corrupted or unsupported.",
        ),
      );
    }

    // 创建记录（File本身即Blob子类，直接存储可避免将最大50MB的ArrayBuffer再次读入内存）
    const now = new Date().toISOString();
    const record: PdfDocumentRecord = {
      name: resolvedName,
      size: file.size,
      file,
      thumbnail,
      pageCount,
      createdAt: now,
      updatedAt: now,
    };
    
    const id = await savePdfFile(record);
    
    return {
      success: true,
      id,
      data: {
        id,
        name: record.name,
        size: record.size,
        thumbnail: record.thumbnail,
        pageCount: record.pageCount,
        createdAt: record.createdAt,
        updatedAt: record.updatedAt
      }
    };
  } catch (error) {
    if (error instanceof Error && error.name === "PasswordException") throw error;
    console.error('保存PDF文件失败:', error);
    if (isQuotaError(error)) {
      return {
        success: false,
        error: translateStorageError(
          "errors.storageQuotaExceeded",
          "Browser storage is full. Delete older documents and try again.",
        ),
      };
    }
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : translateStorageError("errors.savePdfFailed", "Failed to save PDF file"),
    };
  }
}

let sizeCache: { locale: string; integer: Intl.NumberFormat; decimal: Intl.NumberFormat } | undefined;

export function formatFileSize(bytes: number, locale = "zh-CN"): string {
  if (sizeCache?.locale !== locale) {
    sizeCache = {
      locale,
      integer: new Intl.NumberFormat(locale),
      decimal: new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    };
  }
  if (bytes < 1024) return `${sizeCache.integer.format(bytes)} B`;
  const formatter = sizeCache.decimal;
  if (bytes < 1024 * 1024) return `${formatter.format(bytes / 1024)} KB`;
  return `${formatter.format(bytes / (1024 * 1024))} MB`;
}
