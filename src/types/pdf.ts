/**
 * PDF文件元数据接口
 */
export interface PdfFileMeta {
  id?: number;
  name: string;
  size: number;
  thumbnail: string;
  pageCount: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * PDF文档记录接口（包含文件数据）
 */
export interface PdfDocumentRecord extends PdfFileMeta {
  file: Blob;
}

/**
 * PDF上传进度接口
 */
export interface PdfUploadProgress {
  file: File;
  progress: number;
  status: 'uploading' | 'processing' | 'completed' | 'error';
  error?: string;
}

/**
 * PDF缩略图生成选项
 */
export interface ThumbnailOptions {
  width?: number;
  height?: number;
  quality?: number;
}

/**
 * PDF文件操作结果
 */
export interface PdfOperationResult {
  success: boolean;
  id?: number;
  error?: string;
  data?: PdfFileMeta;
}

/**
 * PDF印章放置位置
 */
export interface PdfStampPlacement {
  id: string;
  sealId: number;
  pageIndex: number;
  position: { x: number; y: number };
  size: { width: number; height: number };
  rotation: number;
  opacity: number;
  sizeLocked?: boolean;
  imageUrl?: string;
  crossPageSealId?: string;
  /** AS9102 / QC inspection balloon metadata for auto-renumbering & CSV export. */
  balloonNumber?: number;
  balloonColor?: string;
  balloonNote?: string;
}

export interface BatchAuditRecord {
  timestamp: string;
  originalFilename: string;
  outputFilename: string;
  pageCount: number;
  sealName: string;
  serialLabel: string;
  batesRange: string;
  fieldsSummary: string;
  sha256: string;
  status: "stamped" | "skipped" | "failed";
  error?: string;
}

export type BatesPosition = "bottomRight" | "bottomLeft" | "topRight" | "topLeft";

export interface BatesStampOptions {
  enabled: boolean;
  prefix: string;
  startNumber: number;
  digits: number;
  position: BatesPosition;
  fontSize?: number;
  margin?: number;
  /** Batch mode only: restart numbering at startNumber for each PDF instead of continuing across files. */
  resetPerFile?: boolean;
}

export type PdfExportMode = "editable" | "flatten" | "rasterize";

export interface ExportPdfOptions {
  /**
   * When true, burns stamps directly into the page content stream (Multiply blend mode,
   * original text stays crisp & searchable) with zero editable annotations or raw PNG copies.
   */
  flatten?: boolean;
  bates?: BatesStampOptions;
}
