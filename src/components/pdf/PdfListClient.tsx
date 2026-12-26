"use client";

import { useI18n } from "@/hooks/useI18n";
import { useSettingStore, type LanguageCode } from "@/store/useSettingStore";
import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useShallow } from "zustand/react/shallow";
import { usePdfStore } from "@/store/usePdfStore";
import { formatFileSize } from "@/lib/pdf-storage";
import {
  clearActiveBatchJob,
  readInterruptedBatchJob,
  type InterruptedBatchJob,
} from "@/lib/batch-job-state";
import { reconcileBatesReservation } from "@/lib/bates-counter";
import { formatDateTime } from "@/utils/date";
import {
  Upload,
  FileText,
  Trash2,
  Edit3,
  AlertCircle,
  CheckCircle,
  X,
  Search,
  Filter,
  Grid3X3,
  List,
  Plus,
  Layers,
  Camera,
  ShieldCheck,
  WifiOff,
} from "lucide-react";

const BatchStampModal = dynamic(
  () => import("@/components/pdf/BatchStampModal").then((m) => m.BatchStampModal),
  { ssr: false },
);

const IMAGE_EXT_RE = /\.(jpe?g|png|webp)$/i;
const PDF_EXT_RE = /\.pdf$/i;
const MAX_PDF_BYTES = 50 * 1024 * 1024;

function isImageFile(file: File): boolean {
  return file.type.startsWith("image/") || IMAGE_EXT_RE.test(file.name);
}

function isPdfFile(file: File): boolean {
  return file.type === "application/pdf" || PDF_EXT_RE.test(file.name);
}

// 视图模式类型
type ViewMode = 'grid' | 'list';

// 排序选项类型
type SortOption = 'name' | 'date' | 'size';

interface PdfListClientProps {
  /** Localized, indexable page heading; defaults to the UI translation. */
  heading?: string;
  intro?: string;
  /** Primary picker label; importing opens the signing workspace. */
  primaryCta?: string;
  /** Short privacy note rendered next to the primary button. */
  primaryNote?: string;
  /** Fixed page locale so prefixed URLs render localized labels during SSG. */
  locale?: LanguageCode;
}

export function PdfListClient({
  heading,
  intro,
  primaryCta,
  primaryNote,
  locale,
}: PdfListClientProps = {}) {
  const { t, language } = useI18n(locale);
  useEffect(() => {
    if (locale && useSettingStore.getState().language !== locale) {
      useSettingStore.getState().setLanguage(locale);
    }
  }, [locale]);
  const pageRules = useMemo(() => new Intl.PluralRules(language), [language]);
  const formatPageCount = useCallback(
    (count: number) => {
      const rule = pageRules.select(count);
      return `${count} ${rule === "one" ? t("pdfs.page") : t("pdfs.pages")}`;
    },
    [pageRules, t],
  );
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortBy, setSortBy] = useState<SortOption>('date');
  const [showUploadArea, setShowUploadArea] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [isConvertingImages, setIsConvertingImages] = useState(false);
  const [showInitialSpinner, setShowInitialSpinner] = useState(false);
  const [failedThumbIds, setFailedThumbIds] = useState<Set<number>>(() => new Set());
  const [isOffline, setIsOffline] = useState(false);
  const [interruptedBatch, setInterruptedBatch] = useState<InterruptedBatchJob | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const signerHref = useCallback(
    (id: number) => `/pdf-signer?id=${id}&lang=${encodeURIComponent(language)}`,
    [language],
  );

  useEffect(() => {
    const job = readInterruptedBatchJob();
    if (job) {
      setInterruptedBatch(job);
      if (job.batesReservation) {
        void reconcileBatesReservation(job.batesReservation, 0).catch(() => {});
      }
      clearActiveBatchJob();
    }
  }, []);

  useEffect(() => {
    setIsOffline(!navigator.onLine);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // 从store获取状态和方法
  const {
    pdfs,
    isLoading,
    error,
    uploadProgress,
    loadPdfs,
    addPdf,
    deletePdf,
    clearError,
    removeUploadProgress,
  } = usePdfStore(
    useShallow((s) => ({
      pdfs: s.pdfs,
      isLoading: s.isLoading,
      error: s.error,
      uploadProgress: s.uploadProgress,
      loadPdfs: s.loadPdfs,
      addPdf: s.addPdf,
      deletePdf: s.deletePdf,
      clearError: s.clearError,
      removeUploadProgress: s.removeUploadProgress,
    })),
  );

  // 加载PDF列表（仅在本地读取较慢时显示加载态，避免首屏空状态→转圈→空状态导致 CLS）
  useEffect(() => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) setShowInitialSpinner(true);
    }, 250);
    loadPdfs()
      .catch(console.error)
      .finally(() => {
        settled = true;
        window.clearTimeout(timer);
        setShowInitialSpinner(false);
      });
    return () => {
      settled = true;
      window.clearTimeout(timer);
    };
  }, [loadPdfs]);

  // 处理文件选择（支持 PDF 以及多张图片转 PDF）
  const [lockedFile, setLockedFile] = useState<{ name: string; retry: boolean } | null>(null);
  const [unlockProgress, setUnlockProgress] = useState<{ name: string; page: number; total: number } | null>(null);
  const passwordDialog = useRef<HTMLDialogElement>(null);
  const passwordReply = useRef<((value: string | null) => void) | null>(null);
  const unlockingFileRef = useRef(false);
  useEffect(() => {
    const dialog = passwordDialog.current;
    if (!dialog) return;
    if (lockedFile) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [lockedFile]);
  useEffect(() => () => passwordReply.current?.(null), []);

  const importProtectedCopy = useCallback(async (file: File) => {
    if (unlockingFileRef.current || passwordReply.current !== null || passwordDialog.current?.open) {
      return null;
    }
    unlockingFileRef.current = true;
    try {
      const { rasterizeStampedPdfBytes } = await import("@/lib/pdf");
      const data = new Uint8Array(await file.arrayBuffer());
      let retry = false;
      while (true) {
        const password = await new Promise<string | null>(resolve => {
          passwordReply.current = resolve;
          setLockedFile({ name: file.name, retry });
        });
        passwordReply.current = null;
        setLockedFile(null);
        if (!password) return null;
        try {
          setUnlockProgress({ name: file.name, page: 0, total: 0 });
          const bytes = await rasterizeStampedPdfBytes(data, 2, password, {
            maxTotalBytes: MAX_PDF_BYTES,
            onProgress: (page, total) => {
              setUnlockProgress({ name: file.name, page, total });
            },
          });
          setUnlockProgress(null);
          const copy = new File([bytes as BlobPart], "unlocked-" + file.name, { type: "application/pdf" });
          if (copy.size > MAX_PDF_BYTES) {
            alert(t("pdfExtra.sizeLimit"));
            return null;
          }
          return await addPdf(copy);
        } catch (error) {
          setUnlockProgress(null);
          if (error instanceof Error && error.message === "PDF_SIZE_LIMIT_EXCEEDED") {
            alert(t("pdfExtra.sizeLimit"));
            return null;
          }
          if (!(error instanceof Error) || error.name !== "PasswordException") {
            alert(t("signerExtra.loadFailed"));
            return null;
          }
          retry = true;
        }
      }
    } finally {
      unlockingFileRef.current = false;
      passwordReply.current = null;
      setLockedFile(null);
      setUnlockProgress(null);
    }
  }, [addPdf, t]);

  const handleFileSelect = useCallback(async (
    files: FileList | null,
    enterWorkspace = false,
  ) => {
    if (!files || files.length === 0) return;

    setUploadError(null);
    clearError();

    const fileList = Array.from(files);
    const pdfFiles = fileList.filter(isPdfFile);
    const imageFiles = fileList.filter((f) => !isPdfFile(f) && isImageFile(f));

    if (pdfFiles.length === 0 && imageFiles.length === 0) {
      const msg = t("pdfExtra.choosePdfOrImage");
      setUploadError(msg);
      return;
    }

    let firstAddedId: number | null = null;

    try {
      for (const file of pdfFiles) {
        if (file.size === 0) {
          setUploadError(
            t("errors.emptyPdfFile", "This PDF file is empty (0 bytes). Please choose a valid PDF."),
          );
          continue;
        }
        if (file.size > MAX_PDF_BYTES) {
          setUploadError(t("pdfExtra.sizeLimit"));
          continue;
        }
        const id = await addPdf(file).catch(error => {
          if (error instanceof Error && error.name === "PasswordException") return importProtectedCopy(file);
          throw error;
        });
        if (firstAddedId === null) firstAddedId = id;
      }

      if (imageFiles.length > 0) {
        setIsConvertingImages(true);
        try {
          const { convertImageFilesToPdf } = await import("@/lib/pdf");
          const convertedPdf = await convertImageFilesToPdf(imageFiles);
          if (convertedPdf.size > MAX_PDF_BYTES) {
            setUploadError(t("pdfExtra.sizeLimit"));
          } else {
            const id = await addPdf(convertedPdf);
            if (firstAddedId === null) firstAddedId = id;
          }
        } catch (imgErr) {
          console.error("图片转 PDF 失败:", imgErr);
          setUploadError(t("pdfExtra.imageConvertFailed"));
        } finally {
          setIsConvertingImages(false);
        }
      }

      setShowUploadArea(false);

      // 主按钮的路径：选好文件就直接进入盖章工作台。
      if (enterWorkspace && firstAddedId !== null) {
        router.push(signerHref(firstAddedId));
      }
    } catch (error) {
      console.error("上传 PDF 失败:", error);
      setUploadError(
        error instanceof Error && error.message
          ? error.message
          : t("errors.corruptedPdfFile", "Unable to read this PDF. The file may be corrupted or unsupported."),
      );
    }

    // 清空文件输入
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    if (cameraInputRef.current) {
      cameraInputRef.current.value = "";
    }
  }, [addPdf, clearError, importProtectedCopy, router, signerHref, t]);

  // 处理拖拽上传
  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (batchModalOpen) return;
    e.preventDefault();
    e.stopPropagation();
  }, [batchModalOpen]);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    if (batchModalOpen) return;
    e.preventDefault();
    e.stopPropagation();
    setShowUploadArea(true);
  }, [batchModalOpen]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (batchModalOpen) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setShowUploadArea(false);
    }
  }, [batchModalOpen]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    if (batchModalOpen) return;
    e.preventDefault();
    e.stopPropagation();
    setShowUploadArea(false);

    const files = e.dataTransfer.files;
    handleFileSelect(files);
  }, [batchModalOpen, handleFileSelect]);

  // 处理删除
  const handleDelete = useCallback(async (id: number, name: string) => {
    if (confirm(`${t("pdfExtra.deleteConfirm")} ${name}`)) {
      try {
        await deletePdf(id);
      } catch (error) {
        console.error("删除失败:", error);
      }
    }
  }, [deletePdf, t]);

  // 处理签名（悬停预取 + 稳定跳转）
  const handlePrefetchSignPage = useCallback((id?: number) => {
    if (!id) return;
    try {
      router.prefetch(signerHref(id));
    } catch {}
  }, [router, signerHref]);

  // 过滤和排序PDF列表
  const filteredAndSortedPdfs = useMemo(() => {
    const query = searchTerm.toLowerCase();
    const filtered = query ? pdfs.filter(pdf => pdf.name.toLowerCase().includes(query)) : pdfs.slice();

    // 排序
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name);
        case 'size':
          return b.size - a.size;
        case 'date':
        default:
          return b.createdAt.localeCompare(a.createdAt);
      }
    });

    return filtered;
  }, [pdfs, searchTerm, sortBy]);

  return (
    <div
      className="min-h-screen bg-background"
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* 拖拽上传覆盖层 */}
      {showUploadArea && !batchModalOpen && (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="modal-panel border-dashed p-10 text-center">
            <Upload className="mx-auto mb-4 h-12 w-12 text-foreground" strokeWidth={1.5} />
            <h3 className="font-seal-heading mb-2 text-xl font-semibold">{t("pdfExtra.drop")}</h3>
            <p className="text-sm text-muted-foreground">{t("pdfExtra.release")}</p>
          </div>
        </div>
      )}

      <div className="container mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {/* 页面头部 */}
        <div className="page-hero">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-xl">
              <h1 className="font-seal-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {heading ?? t("pdfs.title")}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground sm:text-base">
                {intro ?? t("pdfExtra.listDescription")}
              </p>
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-[6px] border bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">
                {isOffline ? (
                  <WifiOff className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
                )}
                <span>
                  {isOffline
                    ? t("backup.offlineActive", "Offline Mode Active · Zero Upload")
                    : t("backup.localReady", "100% Local · Works Offline (Test in Airplane Mode)")}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-end gap-2.5">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBatchModalOpen(true)}
                  className="btn-secondary px-3.5 py-2 text-xs"
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t("batch.entryButton")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={isConvertingImages}
                  className="btn-secondary px-3.5 py-2 text-xs"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isConvertingImages ? t("pdfExtra.convertingImages") : t("pdfs.scanPhoto")}</span>
                </button>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isConvertingImages}
                  className="btn-primary px-5 py-2.5"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {primaryCta ?? t("pdfs.uploadPdf")}
                </button>
              </div>
              {primaryNote ? (
                <p className="max-w-[16rem] text-right text-xs text-muted-foreground">
                  {primaryNote}
                </p>
              ) : null}
              <a
                href="/examples/stamped-pdf.pdf"
                className="link-ink inline-flex items-center gap-2 text-xs font-medium"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/examples/stamped-pdf-thumb.png"
                  alt=""
                  width={48}
                  height={31}
                  loading="lazy"
                  decoding="async"
                  className="h-auto w-12 rounded-[3px] border"
                />
                {t("crossPageSeal.sample")}
              </a>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp"
              multiple
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files, true)}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => handleFileSelect(e.target.files, true)}
            />
          </div>
        </div>

        {interruptedBatch && (
          <div
            role="status"
            className="mb-6 flex flex-col gap-2 rounded-[8px] border border-border-strong bg-muted px-4 py-3 text-xs text-foreground sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="space-y-0.5">
              <p className="font-medium">
                {t("batch.interruptedTitle", "Previous batch stamping task was interrupted")} (
                {interruptedBatch.done}/{interruptedBatch.total})
              </p>
              <p className="text-[11px] text-muted-foreground">
                {t(
                  "batch.interruptedDesc",
                  "The page was refreshed before completion. No ZIP was downloaded and Bates / serial counters were preserved. Reopen Batch Stamp and re-select your PDF files to run again.",
                )}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setInterruptedBatch(null);
                  setBatchModalOpen(true);
                }}
                className="rounded-[6px] border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-canvas"
              >
                {t("batch.reopenAction", "Reopen Batch Stamp")}
              </button>
              <button
                type="button"
                aria-label={t("common.close")}
                onClick={() => setInterruptedBatch(null)}
                className="rounded-[6px] p-1 hover:bg-background"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* 搜索和筛选栏 */}
        <div className="surface mb-8 flex flex-col items-stretch justify-between gap-3 p-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="text"
                placeholder={t("pdfs.searchPlaceholder")}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="field w-full py-1.5 pr-3 pl-9"
              />
            </div>

            <div className="flex min-w-0 items-center gap-2">
              <Filter className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="field min-w-0 max-w-full px-3 py-1.5"
              >
                <option value="date">{t("pdfs.sortByDate")}</option>
                <option value="name">{t("pdfs.sortByName")}</option>
                <option value="size">{t("pdfs.sortBySize")}</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label={t("pdfs.gridView")}
              aria-pressed={viewMode === 'grid'}
              className={`rounded-[4px] p-2 transition-colors ${
                viewMode === 'grid'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <Grid3X3 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label={t("pdfs.listView")}
              aria-pressed={viewMode === 'list'}
              className={`rounded-[4px] p-2 transition-colors ${
                viewMode === 'list'
                  ? 'bg-foreground text-background'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 错误提示 */}
        {(uploadError || error) && (
          <div
            role="alert"
            className="surface mb-6 flex items-center gap-3 border-vermilion-300 p-4 text-sm text-vermilion-ink"
          >
            <AlertCircle className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 break-words">{uploadError || error}</span>
            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                clearError();
              }}
              aria-label={t("common.close")}
              className="btn-ghost p-1"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* 解密栅格化进度 */}
        {unlockProgress && (
          <div role="status" className="surface mb-6 p-4">
            <div className="mb-2 flex items-center justify-between gap-3 text-sm">
              <div className="flex min-w-0 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-foreground" aria-hidden="true" />
                <span className="truncate font-medium text-foreground">{unlockProgress.name}</span>
              </div>
              <span className="shrink-0 font-mono text-xs text-muted-foreground">
                {unlockProgress.total > 0
                  ? `${t("pdfExtra.processing")} ${unlockProgress.page} / ${unlockProgress.total}`
                  : t("pdfExtra.processing")}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted">
              <div
                className="h-1.5 rounded-full bg-foreground transition-all duration-200"
                style={{
                  width: `${
                    unlockProgress.total > 0
                      ? Math.min(100, Math.round((unlockProgress.page / unlockProgress.total) * 100))
                      : 10
                  }%`,
                }}
              />
            </div>
          </div>
        )}

        {/* 上传进度 */}
        {uploadProgress.length > 0 && (
          <div className="mb-6 space-y-2.5">
            {uploadProgress.map((progress) => (
              <div key={`${progress.file.name}-${progress.file.lastModified}-${progress.file.size}`} className="surface p-4">
                <div className="mb-2.5 flex items-center gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-foreground" aria-hidden="true" />
                    <span className="truncate text-sm font-medium text-foreground" title={progress.file.name}>
                      {progress.file.name}
                    </span>
                    {progress.status === 'completed' && (
                      <CheckCircle className="h-4 w-4 shrink-0 text-foreground" aria-hidden="true" />
                    )}
                    {progress.status === 'error' && (
                      <AlertCircle className="h-4 w-4 shrink-0 text-vermilion-ink" aria-hidden="true" />
                    )}
                  </div>
                  {(progress.status === 'completed' || progress.status === 'error') && (
                    <button
                      type="button"
                      onClick={() => removeUploadProgress(progress.file)}
                      aria-label={t("common.close")}
                      className="btn-ghost p-1"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="h-1.5 flex-1 rounded-full bg-muted">
                    <div
                      className="h-1.5 rounded-full bg-foreground transition-all duration-300"
                      style={{ width: `${progress.progress}%` }}
                    />
                  </div>
                  <span className="min-w-fit text-xs text-muted-foreground">
                    {progress.status === 'uploading' && t("pdfExtra.uploading")}
                    {progress.status === 'processing' && t("pdfExtra.processing")}
                    {progress.status === 'completed' && t("pdfExtra.done")}
                    {progress.status === 'error' && t("pdfExtra.failed")}
                  </span>
                </div>

                {progress.error && (
                  <p className="mt-2 text-xs text-vermilion-ink">{progress.error}</p>
                )}
              </div>
            ))}
          </div>
        )}

        {/* PDF 列表 */}
        {isLoading && showInitialSpinner && pdfs.length === 0 ? (
          <div className="flex items-center justify-center py-20">
            <div className="flex items-center gap-3 text-muted-foreground">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted border-t-foreground" />
              <span className="text-sm">{t("common.loading")}</span>
            </div>
          </div>
        ) : filteredAndSortedPdfs.length > 0 ? (
          <div className={
            viewMode === 'grid'
              ? "grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
              : "divide-y border-y"
          }>
            {filteredAndSortedPdfs.map((pdf) => (
              <div
                key={pdf.id}
                className={
                  viewMode === 'grid'
                    ? "surface-interactive group min-w-0 p-4"
                    : "flex flex-wrap items-center gap-3 py-4 sm:flex-nowrap sm:gap-5"
                }
              >
                {viewMode === 'grid' ? (
                  <div className="flex h-full flex-col">
                    <div className="surface-paper mb-4 flex aspect-[3/4] items-center justify-center overflow-hidden rounded-[4px] [content-visibility:auto]">
                      {pdf.thumbnail && (pdf.id === undefined || !failedThumbIds.has(pdf.id)) ? (
                        <img
                          src={pdf.thumbnail}
                          alt={pdf.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full pointer-events-none select-none object-contain"
                          onError={() => {
                            if (pdf.id !== undefined) {
                              setFailedThumbIds((prev) => new Set(prev).add(pdf.id!));
                            }
                          }}
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center text-[#69635B]">
                          <FileText className="mb-2 h-10 w-10" strokeWidth={1.4} />
                          <span className="font-mono text-xs">PDF</span>
                        </div>
                      )}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <h3 className="mb-1.5 line-clamp-2 break-words text-sm font-medium text-foreground" title={pdf.name}>
                        {pdf.name}
                      </h3>

                      <div className="mb-4 space-y-0.5 text-xs text-muted-foreground">
                        <div className="flex items-center justify-between">
                          <span className="font-mono">{formatFileSize(pdf.size, language)}</span>
                          <span>{formatPageCount(pdf.pageCount)}</span>
                        </div>
                        <div>{formatDateTime(pdf.createdAt, language)}</div>
                      </div>

                      <div className="mt-auto flex gap-2">
                        <Link
                          href={pdf.id ? signerHref(pdf.id) : "/pdf-signer"}
                          onMouseEnter={() => handlePrefetchSignPage(pdf.id)}
                          className="btn-secondary flex-1 py-1.5 text-xs"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          {t("pdfs.sign")}
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDelete(pdf.id!, pdf.name)}
                          aria-label={t("common.delete")}
                          className="btn-ghost px-2.5 py-1.5"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="surface-paper flex h-20 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-[4px]">
                      {pdf.thumbnail && (pdf.id === undefined || !failedThumbIds.has(pdf.id)) ? (
                        <img
                          src={pdf.thumbnail}
                          alt={pdf.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full pointer-events-none select-none object-contain"
                          onError={() => {
                            if (pdf.id !== undefined) {
                              setFailedThumbIds((prev) => new Set(prev).add(pdf.id!));
                            }
                          }}
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center text-[#69635B]">
                          <FileText className="mb-1 h-5 w-5" strokeWidth={1.4} />
                          <span className="font-mono text-[10px]">PDF</span>
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="mb-1 truncate text-sm font-medium text-foreground" title={pdf.name}>
                        {pdf.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span className="font-mono">{formatFileSize(pdf.size, language)}</span>
                        <span>·</span>
                        <span>{formatPageCount(pdf.pageCount)}</span>
                        <span>·</span>
                        <span>{formatDateTime(pdf.createdAt, language)}</span>
                      </div>
                    </div>

                    <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:flex-shrink-0">
                      <Link
                        href={pdf.id ? signerHref(pdf.id) : "/pdf-signer"}
                        onMouseEnter={() => handlePrefetchSignPage(pdf.id)}
                        className="btn-secondary px-3.5 py-1.5 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("pdfs.sign")}
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDelete(pdf.id!, pdf.name)}
                        aria-label={t("common.delete")}
                        className="btn-ghost p-2"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="py-16 text-center">
            <div className="mx-auto max-w-md">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border bg-card">
                <FileText className="h-7 w-7 text-muted-foreground" strokeWidth={1.5} />
              </div>
              <h3 className="font-seal-heading mb-2 text-xl font-semibold text-foreground">
                {searchTerm ? t("pdfExtra.noMatch") : t("pdfs.noPdfs")}
              </h3>
              <p className="mb-6 text-sm text-muted-foreground">
                {searchTerm
                  ? t("pdfExtra.changeSearch")
                  : t("pdfs.noPdfsDescription")
                }
              </p>
              {!searchTerm && (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-primary px-6 py-2.5"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t("pdfExtra.firstUpload")}
                </button>
              )}
            </div>
          </div>
        )}

        {/* 使用提示 */}
        <div className="mt-14 border-t pt-8">
          <h3 className="eyebrow mb-4">
            {t("pdfExtra.help")}
          </h3>
          <div className="grid gap-4 text-sm text-muted-foreground md:grid-cols-2">
            <div className="space-y-2">
              <p>· {t("pdfExtra.dropTip")}</p>
              <p>· {t("pdfExtra.localTip")}</p>
            </div>
            <div className="space-y-2">
              <p>· {t("pdfExtra.limitTip")}</p>
              <p>· {t("pdfExtra.clearTip")}</p>
            </div>
          </div>
        </div>
      </div>
      <dialog ref={passwordDialog} onCancel={() => passwordReply.current?.(null)}
        aria-labelledby="locked-pdf-title" className="m-auto w-full max-w-md rounded-xl bg-background p-6 text-foreground backdrop:bg-black/40">
        {lockedFile && (
          <form className="space-y-4" onSubmit={event => {
            event.preventDefault();
            passwordReply.current?.(String(new FormData(event.currentTarget).get("password")));
          }}>
            <h2 id="locked-pdf-title" className="font-semibold">
              {t("signerExtra.passwordRequiredTitle", "Password-protected PDF")}
            </h2>
            <p className="break-all text-sm">{lockedFile.name}</p>
            <p className="text-sm">{t("signerExtra.copyWarning", "Save an unencrypted image copy in this browser. Text search, forms, attachments and digital signatures will be lost.")}</p>
            {lockedFile.retry && <p role="alert">{t("signerExtra.passwordWrong", "Incorrect password")}</p>}
            <input name="password" type="password" required autoComplete="off"
              aria-label={t("signerExtra.passwordPlaceholder", "PDF password")}
              placeholder={t("signerExtra.passwordPlaceholder", "PDF password")}
              className="w-full rounded border bg-background p-2" />
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => passwordReply.current?.(null)}>{t("common.cancel", "Cancel")}</button>
              <button type="submit" className="btn-primary">{t("signerExtra.unlockPdf", "Open copy")}</button>
            </div>
          </form>
        )}
      </dialog>
      {batchModalOpen && (
        <BatchStampModal
          open={batchModalOpen}
          onClose={() => setBatchModalOpen(false)}
          locale={locale}
        />
      )}
    </div>
  );
}
