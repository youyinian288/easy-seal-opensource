"use client";

import dynamic from "next/dynamic";
import "@/components/shared/locale-loaders/LocaleLoaderZhCN";
import { useI18n } from "@/hooks/useI18n";
import { Suspense, useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useAppNavigation, type PendingNavigation } from "@/hooks/useAppNavigation";
import { UnsavedChangesDialog } from "@/components/shared/UnsavedChangesDialog";
import { usePdfStore } from "@/store/usePdfStore";
import { useSealStore } from "@/store/useSealStore";
import { isProPdfExportMode } from "@/lib/pro-entitlements";
import { db } from "@/lib/db";
import { SUPPORTED_LANGUAGES, useSettingStore, type LanguageCode } from "@/store/useSettingStore";
import { DraggableSeal } from "@/components/pdf-signer/DraggableSeal";
import type {
  BatesPosition,
  BatesStampOptions,
  PdfExportMode,
  PdfStampPlacement,
  SealTemplate,
} from "@/types";
import {
  MM_TO_PT,
  resolveSealForStamping,
  sealToDataUrl,
} from "@/lib/seal";
import { formatSealPhysicalDimensions } from "@/lib/seal-dimensions";
import {
  buildBalloonCharacteristicCsv,
  clampPlacementToPage,
  combineSignatureAndSeal,
  computeNearestCornerPreset,
  renderBalloonBadgeDataUrl,
  renumberBalloonPlacements,
  resolveCoordinatePresetPosition,
} from "@/lib/pdf-signer-helpers";
import {
  reconcileBatesReservation,
  reserveBatesRange,
  type BatesReservation,
} from "@/lib/bates-counter";
import { listPdfIds, updatePdfFile } from "@/lib/pdf-storage";
import { PDFJS_WORKER_SRC } from "@/lib/pdfjs-config";
import { downloadBlob } from "@/utils/download";
import { formatSerialCode, incrementCodeString } from "@/utils/date";
import {
  pdfPathForLocale,
  pdfSignerPathForLocale,
} from "@/lib/locale-paths";
import { buildEditorReturnUrl } from "@/lib/navigation";
import type { SignatureExportResult } from "@/components/pdf-signer/SignaturePadModal";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Hash,
  Lock,
  PenTool,
  Plus,
  Printer,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Unlock,
} from "lucide-react";

interface PersistedPdfSignerDraft {
  placements: PdfStampPlacement[];
  currentPage: number;
  scale: number;
  savedAt: number;
}

function pdfSignerDraftKey(pdfId: number): string {
  return `easy-seal:pdf-signer-draft:v1:${pdfId}`;
}

function removeLegacySessionPdfDraft(pdfId: number): void {
  try {
    if (typeof sessionStorage === "undefined" || !Number.isFinite(pdfId)) return;
    sessionStorage.removeItem(pdfSignerDraftKey(pdfId));
  } catch {
    // Ignore storage restrictions
  }
}

async function readPdfDraft(pdfId: number): Promise<PersistedPdfSignerDraft | null> {
  if (!Number.isFinite(pdfId)) return null;
  try {
    const record = await db.pdfDrafts.get(pdfId);
    if (record && Array.isArray(record.placements)) {
      return {
        placements: record.placements,
        currentPage: typeof record.currentPage === "number" ? record.currentPage : 1,
        scale: typeof record.scale === "number" ? record.scale : 1,
        savedAt: typeof record.savedAt === "number" ? record.savedAt : Date.now(),
      };
    }
  } catch (err) {
    console.warn("Failed to read PDF draft from IndexedDB:", err);
  }
  try {
    if (typeof sessionStorage === "undefined") return null;
    const raw = sessionStorage.getItem(pdfSignerDraftKey(pdfId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedPdfSignerDraft>;
    if (!parsed || !Array.isArray(parsed.placements)) return null;
    return {
      placements: parsed.placements,
      currentPage: typeof parsed.currentPage === "number" ? parsed.currentPage : 1,
      scale: typeof parsed.scale === "number" ? parsed.scale : 1,
      savedAt: typeof parsed.savedAt === "number" ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

async function writePdfDraft(pdfId: number, draft: PersistedPdfSignerDraft): Promise<boolean> {
  if (!Number.isFinite(pdfId)) return false;
  try {
    await db.pdfDrafts.put({
      pdfId,
      placements: draft.placements,
      currentPage: draft.currentPage,
      scale: draft.scale,
      savedAt: draft.savedAt,
    });
    removeLegacySessionPdfDraft(pdfId);
    return true;
  } catch (err) {
    console.error("Failed to save PDF draft to IndexedDB:", err);
    return false;
  }
}

async function clearPdfDraft(pdfId: number): Promise<void> {
  if (!Number.isFinite(pdfId)) return;
  try {
    await db.pdfDrafts.delete(pdfId);
  } catch (err) {
    console.warn("Failed to clear PDF draft from IndexedDB:", err);
  }
  removeLegacySessionPdfDraft(pdfId);
}

function getDatePlaceholderForLocale(locale: LanguageCode): string {
  switch (locale) {
    case "en":
      return "MM/DD/YYYY";
    case "de":
      return "TT.MM.JJJJ";
    case "fr":
      return "JJ/MM/AAAA";
    case "ja":
      return "YYYY/MM/DD";
    default:
      return "YYYY-MM-DD";
  }
}

function computeFitScale(containerWidth: number, docPageWidth: number): number {
  const avail = containerWidth - 24;
  if (avail > 140 && docPageWidth > avail) {
    return Math.max(0.35, Math.min(1.0, Number((avail / docPageWidth).toFixed(2))));
  }
  return 1.0;
}

const ExportSuccessDialog = dynamic(
  () => import("@/components/shared/ExportSuccessDialog").then((m) => m.ExportSuccessDialog),
  { ssr: false },
);

const SignaturePadModal = dynamic(
  () => import("@/components/pdf-signer/SignaturePadModal").then((m) => m.SignaturePadModal),
  { ssr: false },
);

const PT_PER_INCH = 72;

export default function PdfSignerPage() {
  const { t } = useI18n();
  return (
    <Suspense fallback={<div className="p-6">{t("signerExtra.loadingPdf")}</div>}>
      <PdfSignerContent />
    </Suspense>
  );
}

function PdfSignerContent() {
  const searchParams = useSearchParams();
  const idParam = searchParams.get("id");
  const langParam = searchParams.get("lang");
  const forcedLocale =
    langParam && (SUPPORTED_LANGUAGES as readonly string[]).includes(langParam)
      ? (langParam as LanguageCode)
      : undefined;

  useEffect(() => {
    if (forcedLocale && useSettingStore.getState().language !== forcedLocale) {
      useSettingStore.getState().setLanguage(forcedLocale);
    }
  }, [forcedLocale]);

  return <PdfSignerEditor key={idParam} idParam={idParam} forcedLocale={forcedLocale} />;
}

function PdfSignerEditor({
  idParam,
  forcedLocale,
}: {
  idParam: string | null;
  forcedLocale?: LanguageCode;
}) {
  const { t, language } = useI18n(forcedLocale);
  const pdfId = idParam ? Number(idParam) : NaN;
  const useInches = language === "en";

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `${t("pdfSigner.title")} | Easy Seal`;
  }, [language, t]);

  // PDF状态
  const [pdfIds, setPdfIds] = useState<number[]>([]);
  const activePdf = usePdfStore((state) => state.activePdf?.id === pdfId ? state.activePdf : null);
  const setActivePdfById = usePdfStore((state) => state.setActivePdfById);
  const clearActivePdf = usePdfStore((state) => state.clearActivePdf);

  // 印章状态
  const seals = useSealStore((state) => state.seals);
  const loadSeals = useSealStore((state) => state.loadSeals);
  const updateSeal = useSealStore((state) => state.updateSeal);

  // 全局审批人、坐标预设、跨会话 Bates 记忆与上次落章位置记忆
  const defaultApprover = useSettingStore((state) => state.defaultApprover);
  const setDefaultApprover = useSettingStore((state) => state.setDefaultApprover);
  const defaultDepartment = useSettingStore((state) => state.defaultDepartment);
  const coordinatePresets = useSettingStore((state) => state.coordinatePresets);
  const addCoordinatePreset = useSettingStore((state) => state.addCoordinatePreset);
  const removeCoordinatePreset = useSettingStore((state) => state.removeCoordinatePreset);
  const batesCounters = useSettingStore((state) => state.batesCounters);
  const syncBatesCounters = useSettingStore((state) => state.syncBatesCounters);
  const rememberLastPosition = useSettingStore((state) => state.rememberLastPosition);
  const setRememberLastPosition = useSettingStore((state) => state.setRememberLastPosition);
  const lastStampAnchors = useSettingStore((state) => state.lastStampAnchors);
  const setLastStampAnchor = useSettingStore((state) => state.setLastStampAnchor);

  // 页面状态
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [placements, setPlacementsState] = useState<PdfStampPlacement[]>([]);
  const [placementsRevision, setPlacementsRevision] = useState(0);
  const [savedRevision, setSavedRevision] = useState(0);
  const placementsRevisionRef = useRef(0);
  placementsRevisionRef.current = placementsRevision;
  const setPlacements = useCallback(
    (updater: PdfStampPlacement[] | ((prev: PdfStampPlacement[]) => PdfStampPlacement[])) => {
      setPlacementsState(updater);
      setPlacementsRevision((rev) => rev + 1);
    },
    [],
  );
  const [approverDraft, setApproverDraft] = useState(defaultApprover);
  const approverDraftRef = useRef(defaultApprover);
  const approverTimerRef = useRef<number | null>(null);
  useEffect(() => {
    approverDraftRef.current = defaultApprover;
    setApproverDraft(defaultApprover);
  }, [defaultApprover]);
  const handleApproverChange = useCallback(
    (value: string) => {
      approverDraftRef.current = value;
      setApproverDraft(value);
      if (approverTimerRef.current !== null) {
        window.clearTimeout(approverTimerRef.current);
      }
      approverTimerRef.current = window.setTimeout(() => {
        approverTimerRef.current = null;
        setDefaultApprover(value);
      }, 250);
    },
    [setDefaultApprover],
  );
  const flushApproverDraft = useCallback(() => {
    if (approverTimerRef.current !== null) {
      window.clearTimeout(approverTimerRef.current);
      approverTimerRef.current = null;
      setDefaultApprover(approverDraftRef.current);
    }
  }, [setDefaultApprover]);
  const [selectedPlacement, setSelectedPlacement] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [scale, setScale] = useState(1.0);
  const [pageSize, setPageSize] = useState({ width: 800, height: 1000 });
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(true);
  const hasAutoFittedRef = useRef(false);
  const userZoomedRef = useRef(false);
  useEffect(() => {
    hasAutoFittedRef.current = false;
    userZoomedRef.current = false;
  }, [pdfId]);

  // PDF相关状态
  const [baseFile, setBaseFile] = useState<Blob | null>(null);
  const [hasSavedStamps, setHasSavedStamps] = useState(false);
  const [pdfDoc, setPdfDoc] = useState<import("pdfjs-dist").PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [embeddedXmlFiles, setEmbeddedXmlFiles] = useState<string[]>([]);
  const [hasDigitalSignature, setHasDigitalSignature] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [signatureModalOpen, setSignatureModalOpen] = useState(false);
  const [recentSignatures, setRecentSignatures] = useState<
    Array<SignatureExportResult & { id: string }>
  >([]);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const closeSuccessDialog = useCallback(() => setSuccessMessage(null), []);
  const [isAddingCrossPageSeal, setIsAddingCrossPageSeal] = useState(false);
  const [crossPageSealError, setCrossPageSealError] = useState(false);
  const openSyncModal = useCallback((_reason?: unknown) => {}, []);
  const hasVerifiedVip = true;

  // 盖章前动态微调（回填历史日期 + 表格行快速覆盖）
  const [customStampDateStr, setCustomStampDateStr] = useState<string>("");
  const [quickEditSealId, setQuickEditSealId] = useState<number | null>(null);
  const [quickTableOverrides, setQuickTableOverrides] = useState<Record<number, Record<number, string>>>({});

  // 气泡编号（Ballooning）连续点击模式
  const [balloonMode, setBalloonMode] = useState(false);
  const [balloonNextNum, setBalloonNextNum] = useState(1);
  const [balloonColor, setBalloonColor] = useState("#cf3029");

  // 导出选项：扁平化/防篡改模式 + Bates 连续编号
  const [showExportOptions, setShowExportOptions] = useState(false);
  const exportModeUserSelectedRef = useRef(false);
  const prevHasVerifiedVipRef = useRef(hasVerifiedVip);
  const [exportMode, setExportMode] = useState<PdfExportMode>(
    hasVerifiedVip ? "flatten" : "editable",
  );
  const [batesEnabled, setBatesEnabled] = useState(false);
  useEffect(() => {
    const wasVip = prevHasVerifiedVipRef.current;
    prevHasVerifiedVipRef.current = hasVerifiedVip;
    if (hasVerifiedVip) {
      if (!exportModeUserSelectedRef.current) {
        setExportMode("flatten");
      }
    } else {
      if (wasVip) {
        exportModeUserSelectedRef.current = false;
      }
      if (isProPdfExportMode(exportMode)) {
        setExportMode("editable");
      }
      if (batesEnabled) {
        setBatesEnabled(false);
      }
      if (balloonMode) {
        setBalloonMode(false);
      }
    }
  }, [hasVerifiedVip, exportMode, batesEnabled, balloonMode]);
  const [batesPrefix, setBatesPrefix] = useState("EXH-");
  const [batesStart, setBatesStart] = useState(1);
  const [batesDigits, setBatesDigits] = useState(4);
  const [batesPosition, setBatesPosition] = useState<BatesPosition>("bottomRight");

  // 右侧面板：多页应用区间 & 保存坐标预设名
  const [multiPageRange, setMultiPageRange] = useState("");
  const [isApplyingPages, setIsApplyingPages] = useState(false);
  const [applyPagesNotice, setApplyPagesNotice] = useState<string | null>(null);
  const [newPresetName, setNewPresetName] = useState("");
  const [coordXDraft, setCoordXDraft] = useState<string | null>(null);
  const [coordYDraft, setCoordYDraft] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const activePdfDocRef = useRef<import("pdfjs-dist").PDFDocumentProxy | null>(null);
  const renderTaskRef = useRef<import("pdfjs-dist").RenderTask | null>(null);
  const renderInFlightRef = useRef<Promise<void>>(Promise.resolve());
  const stampingSerialRef = useRef(false);
  const applyingPagesRef = useRef(false);
  const applyPagesNoticeTimerRef = useRef<number | null>(null);
  const printCleanupRef = useRef<(() => void) | null>(null);
  const draftReadyPdfIdRef = useRef<number | null>(null);
  const draftWriteTimerRef = useRef<number | null>(null);
  const hasUnsavedRef = useRef(false);
  const [pendingNav, setPendingNav] = useState<PendingNavigation | null>(null);
  const [unsavedError, setUnsavedError] = useState<string | null>(null);
  const batesUserEditedRef = useRef(false);
  const knownStoredBatesRef = useRef<number | undefined>(undefined);

  const onBeforeNavigate = useCallback((pending: PendingNavigation) => {
    if (!hasUnsavedRef.current) return true;
    setPendingNav(pending);
    setUnsavedError(null);
    return false;
  }, []);

  const nav = useAppNavigation({
    locale: language,
    onBeforeNavigate,
  });

  useEffect(() => {
    return () => {
      printCleanupRef.current?.();
      printCleanupRef.current = null;
      if (applyPagesNoticeTimerRef.current !== null) {
        window.clearTimeout(applyPagesNoticeTimerRef.current);
        applyPagesNoticeTimerRef.current = null;
      }
      if (approverTimerRef.current !== null) {
        window.clearTimeout(approverTimerRef.current);
        approverTimerRef.current = null;
        useSettingStore.getState().setDefaultApprover(approverDraftRef.current);
      }
      if (draftWriteTimerRef.current !== null) {
        window.clearTimeout(draftWriteTimerRef.current);
        draftWriteTimerRef.current = null;
      }
    };
  }, []);

  const showApplyPagesNotice = useCallback((message: string) => {
    setApplyPagesNotice(message);
    if (applyPagesNoticeTimerRef.current !== null) {
      window.clearTimeout(applyPagesNoticeTimerRef.current);
    }
    applyPagesNoticeTimerRef.current = window.setTimeout(() => {
      setApplyPagesNotice(null);
      applyPagesNoticeTimerRef.current = null;
    }, 3000);
  }, []);

  // 初始化页面（仅加载轻量 PDF ID 列表用于连续审单队列切换，避免读取所有 Blob）
  useEffect(() => {
    let active = true;
    const initializePage = async () => {
      try {
        setIsLoading(true);
        setError(null);

        if (!Number.isFinite(pdfId)) {
          return;
        }

        const [, , ids] = await Promise.all([setActivePdfById(pdfId), loadSeals(), listPdfIds()]);
        if (active) {
          setPdfIds(ids);
        }
      } catch (err) {
        console.error("页面初始化失败:", err);
        setError(err instanceof Error ? err.message : "signerExtra.loadFailed");
      } finally {
        setIsLoading(false);
      }
    };

    initializePage();

    return () => {
      active = false;
      clearActivePdf();
    };
  }, [pdfId, setActivePdfById, clearActivePdf, loadSeals]);

  // 连续审单队列上下份 PDF
  const pdfQueueNav = useMemo(() => {
    if (pdfIds.length <= 1 || !Number.isFinite(pdfId)) return null;
    const idx = pdfIds.indexOf(pdfId);
    if (idx === -1) return null;
    return {
      index: idx,
      total: pdfIds.length,
      prevId: idx > 0 ? pdfIds[idx - 1] : undefined,
      nextId: idx < pdfIds.length - 1 ? pdfIds[idx + 1] : undefined,
    };
  }, [pdfIds, pdfId]);

  // 加载新文档时释放旧文档，并行启动 PDF.js 渲染与可编辑批注解析（仅在剥离了已有印章时替换文档）
  const sourceFile = activePdf?.file;
  useEffect(() => {
    if (!sourceFile) return;
    let cancelled = false;
    let initialLoadingTask: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
    let swappedLoadingTask: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;
    const loadPdfDocument = async () => {
      try {
        const [pdfjs, { openPdfForEditing }, bytes] = await Promise.all([
          import("pdfjs-dist"),
          import("@/lib/pdf"),
          sourceFile.arrayBuffer(),
        ]);
        if (cancelled) return;

        pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;
        const initialTask = pdfjs.getDocument({
          data: bytes.slice(0),
          isEvalSupported: false,
        });
        initialLoadingTask = initialTask;

        const editablePromise = openPdfForEditing(sourceFile, bytes);
        const draftPromise = Number.isFinite(pdfId) ? readPdfDraft(pdfId) : Promise.resolve(null);

        // Paint page 1 ASAP without waiting for pdf-lib parsing.
        const initialDoc = await initialTask.promise;
        if (cancelled) return;
        activePdfDocRef.current = initialDoc;
        setPdfDoc(initialDoc);
        setTotalPages(initialDoc.numPages);

        const [editable, persistedDraft] = await Promise.all([editablePromise, draftPromise]);
        if (cancelled) return;

        setEmbeddedXmlFiles(editable.embeddedXmlFiles);
        setHasDigitalSignature(editable.hasDigitalSignature);

        let effectiveNumPages = initialDoc.numPages;
        if (editable.data !== bytes) {
          const swappedTask = pdfjs.getDocument({
            data: editable.data,
            isEvalSupported: false,
          });
          swappedLoadingTask = swappedTask;
          const swappedDoc = await swappedTask.promise;
          if (cancelled) {
            return;
          }
          activePdfDocRef.current = swappedDoc;
          setPdfDoc(swappedDoc);
          setTotalPages(swappedDoc.numPages);
          effectiveNumPages = swappedDoc.numPages;
          initialLoadingTask = undefined;
          const previousRenderTask = renderTaskRef.current;
          if (previousRenderTask) {
            previousRenderTask.cancel();
          }
          void renderInFlightRef.current
            .catch(() => {})
            .finally(() => {
              void initialTask.destroy();
            });
        }

        setBaseFile(editable.baseFile);
        setHasSavedStamps(editable.placements.length > 0);

        const effectivePlacements = persistedDraft ? persistedDraft.placements : editable.placements;
        setPlacementsState(effectivePlacements);
        if (persistedDraft) {
          setSavedRevision(0);
          setPlacementsRevision(1);
          const clampedPage = Math.max(1, Math.min(effectiveNumPages, Math.round(persistedDraft.currentPage || 1)));
          setCurrentPage(clampedPage);
          if (Number.isFinite(persistedDraft.scale) && persistedDraft.scale >= 0.35 && persistedDraft.scale <= 3.0) {
            hasAutoFittedRef.current = true;
            userZoomedRef.current = true;
            setScale(persistedDraft.scale);
          }
        } else {
          setSavedRevision(0);
          setPlacementsRevision(0);
        }
        draftReadyPdfIdRef.current = Number.isFinite(pdfId) ? pdfId : null;

        const maxBalloonNum = effectivePlacements.reduce(
          (max, p) => (typeof p.balloonNumber === "number" && p.balloonNumber > max ? p.balloonNumber : max),
          0,
        );
        setBalloonNextNum(maxBalloonNum + 1);
      } catch (err) {
        if (!cancelled) {
          console.error("PDF文档加载失败:", err);
          setError("signerExtra.loadFailed");
        }
      }
    };
    void loadPdfDocument();
    return () => {
      cancelled = true;
      activePdfDocRef.current = null;
      const activeRender = renderTaskRef.current;
      if (activeRender) {
        activeRender.cancel();
      }
      const tasksToDestroy = [initialLoadingTask, swappedLoadingTask].filter(Boolean);
      if (tasksToDestroy.length > 0) {
        void renderInFlightRef.current
          .catch(() => {})
          .finally(() => {
            for (const loadingTask of tasksToDestroy) {
              void loadingTask?.destroy();
            }
          });
      }
    };
  }, [sourceFile, pdfId]);

  // 翻页或缩放时取消上一次渲染，避免多个任务同时写入同一画布。
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;
    let cancelled = false;
    let task: import("pdfjs-dist").RenderTask | undefined;
    let page: import("pdfjs-dist").PDFPageProxy | undefined;
    const renderPage = async () => {
      try {
        const previous = renderTaskRef.current;
        if (previous) {
          previous.cancel();
          await previous.promise.catch(() => {});
        }
        if (cancelled || activePdfDocRef.current !== pdfDoc || !canvasRef.current) return;
        setError((prev) => (prev === "signerExtra.renderFailed" ? null : prev));
        page = await pdfDoc.getPage(currentPage);
        if (cancelled || activePdfDocRef.current !== pdfDoc || !canvasRef.current) return;
        const canvas = canvasRef.current;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("signerExtra.renderFailed");
        const viewport = page.getViewport({ scale });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const original = page.getViewport({ scale: 1 });
        setPageSize((p) =>
          p.width === original.width && p.height === original.height
            ? p
            : { width: original.width, height: original.height },
        );
        if (!hasAutoFittedRef.current && containerRef.current) {
          hasAutoFittedRef.current = true;
          const fitScale = computeFitScale(containerRef.current.clientWidth, original.width);
          if (fitScale < 1.0 && Math.abs(fitScale - scale) > 0.03) {
            setScale(fitScale);
          }
        }
        task = page.render({ canvasContext: context, viewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err) {
        const isCancelledOrSuperseded =
          cancelled ||
          activePdfDocRef.current !== pdfDoc ||
          (err instanceof Error &&
            (err.name === "RenderingCancelledException" ||
              /transport destroyed|worker was destroyed/i.test(err.message)));
        if (!isCancelledOrSuperseded) {
          console.error("页面渲染失败:", err);
          setError("signerExtra.renderFailed");
        }
      } finally {
        if (renderTaskRef.current === task) renderTaskRef.current = null;
        page?.cleanup();
      }
    };
    const renderPromise = renderPage();
    renderInFlightRef.current = renderPromise;
    return () => { cancelled = true; task?.cancel(); };
  }, [pdfDoc, currentPage, scale, isLoading]);

  // Keep mobile / narrow containers auto-fitted on viewport resize unless user manually zoomed.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined" || isLoading) return;
    const syncFit = () => {
      if (userZoomedRef.current || !containerRef.current || pageSize.width <= 0) return;
      const targetScale = computeFitScale(containerRef.current.clientWidth, pageSize.width);
      setScale((prev) => (Math.abs(targetScale - prev) > 0.03 ? targetScale : prev));
    };
    syncFit();
    const ro = new ResizeObserver(syncFit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [pageSize.width, isLoading]);

  // 印章操作（旋转、缩放、拖拽时均保持旋转后的包围盒不超出页面边界，防止导出裁切）
  const handleRotate = useCallback((id: string, deg: number) => {
    setPlacements(prev =>
      prev.map(p => {
        if (p.id !== id) return p;
        const nextRotation = (p.rotation + deg) % 360;
        const clamped = clampPlacementToPage(p.position, p.size, nextRotation, pageSize);
        return {
          ...p,
          rotation: nextRotation,
          position: clamped.position,
          size: clamped.size,
        };
      })
    );
  }, [pageSize]);

  const handleSetRotation = useCallback((id: string, deg: number) => {
    setPlacements(prev =>
      prev.map(p => {
        if (p.id !== id) return p;
        const clamped = clampPlacementToPage(p.position, p.size, deg, pageSize);
        return {
          ...p,
          rotation: deg,
          position: clamped.position,
          size: clamped.size,
        };
      })
    );
  }, [pageSize, setPlacements]);

  const handleScale = useCallback((id: string, factor: number) => {
    setPlacements(prev => prev.map(p => {
      if (p.id !== id || p.sizeLocked) return p;
      const minFactor = Math.min(1, 20 / Math.min(p.size.width, p.size.height));
      const maxFactor = Math.min(pageSize.width / p.size.width, pageSize.height / p.size.height);
      const applied = Math.min(maxFactor, Math.max(minFactor, factor));
      const width = p.size.width * applied;
      const height = p.size.height * applied;
      const clamped = clampPlacementToPage(p.position, { width, height }, p.rotation, pageSize);
      return {
        ...p,
        size: clamped.size,
        position: clamped.position,
      };
    }));
  }, [pageSize]);

  const handleToggleSizeLock = useCallback((id: string) => {
    setPlacements(prev =>
      prev.map(p => (p.id === id ? { ...p, sizeLocked: !p.sizeLocked } : p))
    );
  }, []);

  const handleDelete = useCallback((id: string) => {
    const target = placements.find(p => p.id === id);
    const groupId = target?.crossPageSealId;
    const remaining = placements.filter(p => p.id !== id && (!groupId || p.crossPageSealId !== groupId));
    if (typeof target?.balloonNumber === "number") {
      const { placements: renumbered, nextNumber } = renumberBalloonPlacements(remaining);
      setPlacements(renumbered);
      setBalloonNextNum(nextNumber);
    } else {
      setPlacements(remaining);
    }
    setSelectedPlacement(null);
  }, [placements]);

  const handleRenumberBalloons = useCallback(() => {
    const { placements: renumbered, nextNumber } = renumberBalloonPlacements(placements);
    setPlacements(renumbered);
    setBalloonNextNum(nextNumber);
  }, [placements]);

  const handleExportBalloonsCsv = useCallback(() => {
    if (!hasVerifiedVip) {
      openSyncModal("balloon");
      return;
    }
    const csv = buildBalloonCharacteristicCsv(placements, activePdf?.name || "drawing.pdf");
    const stem = (activePdf?.name || "drawing").replace(/\.pdf$/i, "");
    downloadBlob(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
      `${stem}-balloons-AS9102.csv`,
    );
  }, [activePdf?.name, hasVerifiedVip, openSyncModal, placements]);

  // 处理印章位置更新（并记忆该印章最近落章相对锚点）
  const handlePositionChange = useCallback((id: string, position: { x: number; y: number }) => {
    const target = placements.find(p => p.id === id);
    if (!target) return;
    const clamped = clampPlacementToPage(position, target.size, target.rotation, pageSize).position;
    setPlacements(prev =>
      prev.map(p => (p.id === id ? { ...p, position: clamped } : p))
    );
    if (rememberLastPosition && target.sealId > 0 && !target.crossPageSealId) {
      const anchor = computeNearestCornerPreset(clamped, target.size, pageSize);
      setLastStampAnchor(String(target.sealId), anchor);
    }
  }, [pageSize, placements, rememberLastPosition, setLastStampAnchor]);

  // 计算盖章时生效的日期（今日或用户选择的回填历史日期）
  const parsedStampDate = useMemo(() => {
    if (!customStampDateStr) return undefined;
    const [y, m, d] = customStampDateStr.split("-").map(Number);
    if (!y || !m || !d) return undefined;
    return new Date(y, m - 1, d);
  }, [customStampDateStr]);

  // 点击添加印章（支持动态日期/历史回填、变量替换、1:1 尺寸锁定、自动流水号）
  const handleSealClick = useCallback(async (seal: SealTemplate) => {
    if (!baseFile) return;
    if (seal.config.autoIncrementSerial && stampingSerialRef.current) return;
    if (seal.config.autoIncrementSerial) {
      stampingSerialRef.current = true;
    }
    try {
      const overrides = seal.id !== undefined ? quickTableOverrides[seal.id] : undefined;
      const resolvedSeal = resolveSealForStamping(seal, new Date(), language, {
        filename: activePdf?.name,
        approver: approverDraft,
        department: defaultDepartment,
        page: currentPage,
        totalPages,
        forceDate: parsedStampDate,
        tableValueOverrides: overrides,
      });

      const hasPhysW = Boolean(resolvedSeal.config.physicalWidthMm && resolvedSeal.config.physicalWidthMm > 0);
      const hasPhysH = Boolean(resolvedSeal.config.physicalHeightMm && resolvedSeal.config.physicalHeightMm > 0);
      const ratio =
        hasPhysW && hasPhysH
          ? resolvedSeal.config.physicalHeightMm! / resolvedSeal.config.physicalWidthMm!
          : resolvedSeal.config.height / Math.max(1, resolvedSeal.config.width);
      const targetWidth = hasPhysW ? resolvedSeal.config.physicalWidthMm! * MM_TO_PT : 120;
      const maxW = hasPhysW ? pageSize.width * 0.9 : pageSize.width;
      const maxH = hasPhysW ? pageSize.height * 0.9 : pageSize.height;
      const width = Math.min(targetWidth, maxW, maxH / ratio);
      const height = width * ratio;

      let imageUrl: string | undefined;
      let snapshotOk = true;
      const needsSnapshot = Boolean(
        seal.config.autoIncrementSerial || resolvedSeal !== seal,
      );
      if (needsSnapshot) {
        try {
          imageUrl = await sealToDataUrl(resolvedSeal, { scale: 2 });
        } catch (err) {
          snapshotOk = false;
          console.error(err);
        }
      }

      const rememberedAnchor =
        rememberLastPosition
          ? (lastStampAnchors[String(seal.id)] ?? lastStampAnchors.__last__)
          : undefined;
      const initialPos = rememberedAnchor
        ? resolveCoordinatePresetPosition(rememberedAnchor, pageSize, { width, height })
        : {
            x: Math.max(0, (pageSize.width - width) / 2),
            y: Math.max(0, (pageSize.height - height) / 2),
          };

      const newPlacement: PdfStampPlacement = {
        id: crypto.randomUUID(),
        sealId: seal.id!,
        pageIndex: currentPage - 1,
        position: initialPos,
        size: { width, height },
        rotation: 0,
        opacity: 1,
        ...(seal.config.lockPhysicalSize ? { sizeLocked: true } : {}),
        ...(imageUrl ? { imageUrl } : {}),
      };

      setPlacements(prev => [...prev, newPlacement]);
      setSelectedPlacement(newPlacement.id);

      if (seal.config.autoIncrementSerial && snapshotOk && seal.id !== undefined) {
        const nextNum = (seal.config.serialNumber ?? 1) + 1;
        const mode = seal.config.serialMode ?? "numeric";
        const currentCode = seal.config.code ?? "";
        const nextCode =
          seal.config.serialPrefix !== undefined && (!currentCode || mode === "alpha" || /^\D*\d+\D*$/.test(currentCode))
            ? formatSerialCode(seal.config.serialPrefix, nextNum, seal.config.serialDigits ?? 4, mode)
            : incrementCodeString(currentCode || formatSerialCode(seal.config.serialPrefix ?? "NO. ", 1, seal.config.serialDigits ?? 4, mode));
        await updateSeal(seal.id, {
          config: {
            ...seal.config,
            code: nextCode,
            serialNumber: nextNum,
          },
        });
      }
    } finally {
      stampingSerialRef.current = false;
    }
  }, [
    activePdf?.name,
    approverDraft,
    baseFile,
    currentPage,
    defaultDepartment,
    language,
    lastStampAnchors,
    pageSize,
    parsedStampDate,
    quickTableOverrides,
    rememberLastPosition,
    totalPages,
    updateSeal,
  ]);

  // 签名 + 印章一键组合落款
  const handleCombineSignAndSeal = useCallback(async (seal: SealTemplate) => {
    const latestSig = recentSignatures[0];
    if (!baseFile || !latestSig) return;
    try {
      const resolvedSeal = resolveSealForStamping(seal, new Date(), language, {
        filename: activePdf?.name,
        approver: approverDraft,
        department: defaultDepartment,
        page: currentPage,
        totalPages,
        forceDate: parsedStampDate,
      });
      const sealDataUrl = await sealToDataUrl(resolvedSeal, { scale: 2 });
      const combo = await combineSignatureAndSeal(latestSig.dataUrl, sealDataUrl);
      const ratio = combo.height / combo.width;
      const width = Math.min(200, pageSize.width * 0.45, (pageSize.height * 0.45) / ratio);
      const height = width * ratio;
      const newPlacement: PdfStampPlacement = {
        id: crypto.randomUUID(),
        sealId: 0,
        pageIndex: currentPage - 1,
        position: {
          x: Math.max(0, (pageSize.width - width) / 2),
          y: Math.max(0, (pageSize.height - height) / 2),
        },
        size: { width, height },
        rotation: 0,
        opacity: 1,
        imageUrl: combo.dataUrl,
      };
      setPlacements(prev => [...prev, newPlacement]);
      setSelectedPlacement(newPlacement.id);
    } catch (err) {
      console.error(err);
    }
  }, [
    activePdf?.name,
    approverDraft,
    baseFile,
    currentPage,
    defaultDepartment,
    language,
    pageSize,
    parsedStampDate,
    recentSignatures,
    totalPages,
  ]);

  // 气泡编号连续点击（QA/QC Ballooning）
  const handleDropZoneClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!balloonMode || !baseFile) return;
    if (!hasVerifiedVip) {
      setBalloonMode(false);
      openSyncModal("balloon");
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = (e.clientX - rect.left) / scale;
    const clickY = (e.clientY - rect.top) / scale;
    const badgeSize = 24;
    const dataUrl = renderBalloonBadgeDataUrl(balloonNextNum, balloonColor);
    if (!dataUrl) return;
    const placement: PdfStampPlacement = {
      id: crypto.randomUUID(),
      sealId: 0,
      pageIndex: currentPage - 1,
      position: {
        x: Math.max(0, Math.min(clickX - badgeSize / 2, pageSize.width - badgeSize)),
        y: Math.max(0, Math.min(clickY - badgeSize / 2, pageSize.height - badgeSize)),
      },
      size: { width: badgeSize, height: badgeSize },
      rotation: 0,
      opacity: 1,
      imageUrl: dataUrl,
      balloonNumber: balloonNextNum,
      balloonColor,
      balloonNote: "",
    };
    setPlacements(prev => [...prev, placement]);
    setSelectedPlacement(placement.id);
    setBalloonNextNum(n => n + 1);
  }, [balloonColor, balloonMode, balloonNextNum, baseFile, currentPage, hasVerifiedVip, openSyncModal, pageSize, scale]);

  // 单文件多页克隆应用选中印章（全页 / 奇偶页 / 自定义区间）
  const handleApplyPlacementToPages = useCallback(async (mode: "all" | "odd" | "even" | "range") => {
    if (applyingPagesRef.current) return;
    const src = placements.find((p) => p.id === selectedPlacement);
    if (!src || src.crossPageSealId || typeof src.balloonNumber === "number" || totalPages <= 1) return;
    applyingPagesRef.current = true;
    setIsApplyingPages(true);
    setApplyPagesNotice(null);
    try {
      let targetPages: number[] = [];
      if (mode === "all") {
        targetPages = Array.from({ length: totalPages }, (_, i) => i);
      } else if (mode === "odd") {
        targetPages = Array.from({ length: totalPages }, (_, i) => i).filter((i) => i % 2 === 0);
      } else if (mode === "even") {
        targetPages = Array.from({ length: totalPages }, (_, i) => i).filter((i) => i % 2 === 1);
      } else {
        const { parsePageRangeExpression } = await import("@/lib/pdf");
        targetPages = parsePageRangeExpression(multiPageRange, totalPages);
      }
      if (!pdfDoc || !targetPages.length) {
        alert(t("batch.noPages", "No matching pages. Check the page range."));
        return;
      }
      const otherPages = targetPages.filter((pageIndex) => pageIndex !== src.pageIndex);
      if (otherPages.length === 0) {
        showApplyPagesNotice(t("signerExtra.noOtherTargetPages", "No other target pages to copy to."));
        return;
      }
      const source = (await pdfDoc.getPage(src.pageIndex + 1)).getViewport({ scale: 1 });
      const anchor = computeNearestCornerPreset(src.position, src.size, source);
      const clones: PdfStampPlacement[] = [];
      for (const pageIndex of otherPages) {
        const page = (await pdfDoc.getPage(pageIndex + 1)).getViewport({ scale: 1 });
        if (src.size.width > page.width || src.size.height > page.height) {
          alert(t("batch.tooSmall", "A target page is too small. No stamps were copied."));
          return;
        }
        const targetPos =
          page.width === source.width && page.height === source.height
            ? { ...src.position }
            : resolveCoordinatePresetPosition(anchor, page, src.size, src.rotation);
        const clampedClone = clampPlacementToPage(targetPos, src.size, src.rotation, page);
        clones.push({
          ...src,
          id: crypto.randomUUID(),
          pageIndex,
          position: clampedClone.position,
          size: clampedClone.size,
        });
      }
      if (clones.length) setPlacements(prev => [...prev, ...clones]);
    } catch {
      alert(t("signerExtra.loadFailed"));
    } finally {
      applyingPagesRef.current = false;
      setIsApplyingPages(false);
    }
  }, [multiPageRange, pdfDoc, placements, selectedPlacement, showApplyPagesNotice, t, totalPages]);

  const handleAddSignature = useCallback((sig: SignatureExportResult, remember = true) => {
    if (!baseFile) return;
    const ratio = sig.height / sig.width;
    const width = Math.min(160, pageSize.width * 0.4, (pageSize.height * 0.4) / ratio);
    const height = width * ratio;
    const newPlacement: PdfStampPlacement = {
      id: crypto.randomUUID(),
      sealId: 0,
      pageIndex: currentPage - 1,
      position: {
        x: Math.max(0, (pageSize.width - width) / 2),
        y: Math.max(0, (pageSize.height - height) / 2),
      },
      size: { width, height },
      rotation: 0,
      opacity: 1,
      imageUrl: sig.dataUrl,
    };

    setPlacements(prev => [...prev, newPlacement]);
    setSelectedPlacement(newPlacement.id);
    setSignatureModalOpen(false);
    if (remember) {
      setRecentSignatures(prev => [
        { id: crypto.randomUUID(), ...sig },
        ...prev.slice(0, 4),
      ]);
    }
  }, [baseFile, currentPage, pageSize]);

  const handleCrossPageSeal = async (seal: SealTemplate) => {
    if (!baseFile || !pdfDoc || pdfDoc.numPages < 2 || seal.id === undefined || isAddingCrossPageSeal) return;
    if (!hasVerifiedVip) {
      openSyncModal("crossPageSeal");
      return;
    }
    setIsAddingCrossPageSeal(true);
    setCrossPageSealError(false);
    try {
      const resolvedSeal = resolveSealForStamping(seal, new Date(), language, {
        filename: activePdf?.name,
        approver: approverDraft,
        department: defaultDepartment,
        forceDate: parsedStampDate,
      });
      const image = new Image();
      image.src = await sealToDataUrl(resolvedSeal, { scale: 2 });
      await image.decode();
      const pages = [];
      for (let number = 1; number <= pdfDoc.numPages; number++) {
        const page = await pdfDoc.getPage(number);
        const { width, height } = page.getViewport({ scale: 1 });
        pages.push({ width, height });
      }
      const { createCrossPageSealPlacements } = await import("@/lib/pdf");
      const targetWidthPt =
        resolvedSeal.config.physicalWidthMm && resolvedSeal.config.physicalWidthMm > 0
          ? resolvedSeal.config.physicalWidthMm * MM_TO_PT
          : undefined;
      const targetHeightPt =
        resolvedSeal.config.physicalHeightMm && resolvedSeal.config.physicalHeightMm > 0
          ? resolvedSeal.config.physicalHeightMm * MM_TO_PT
          : undefined;
      const group = createCrossPageSealPlacements(
        image,
        { width: image.naturalWidth, height: image.naturalHeight },
        pages,
        seal.id,
        1,
        targetWidthPt,
        targetHeightPt,
      );
      setPlacements(prev => [...prev, ...group]);
      setCurrentPage(1);
      setSelectedPlacement(group[0].id);
    } catch (error) {
      console.error(error);
      setCrossPageSealError(true);
    } finally {
      setIsAddingCrossPageSeal(false);
    }
  };

  const batesOptions: BatesStampOptions | undefined = useMemo(() => {
    if (!batesEnabled) return undefined;
    return {
      enabled: true,
      prefix: batesPrefix,
      startNumber: Math.max(0, batesStart),
      digits: Math.max(1, Math.min(10, batesDigits)),
      position: batesPosition,
    };
  }, [batesDigits, batesEnabled, batesPosition, batesPrefix, batesStart]);

  const buildSealedPdfBytes = useCallback(async (
    modeOverride?: PdfExportMode,
    draft = false,
    batesOverride?: BatesStampOptions,
  ) => {
    if (!baseFile) throw new Error(t("signerExtra.noPdfSave"));
    const effectiveMode = modeOverride ?? exportMode;
    const sealDataMap = new Map<number, string>();
    for (const placement of placements) {
      if (placement.imageUrl || sealDataMap.has(placement.sealId)) continue;
      const seal = seals.find((s) => s.id === placement.sealId);
      if (seal) {
        const resolved = resolveSealForStamping(seal, new Date(), language, {
          filename: activePdf?.name,
          approver: approverDraft,
          department: defaultDepartment,
          forceDate: parsedStampDate,
        });
        sealDataMap.set(placement.sealId, await sealToDataUrl(resolved, { scale: 2 }));
      }
    }
    const { exportPdfWithSeals, rasterizeStampedPdfBytes } = await import("@/lib/pdf");
    const bytes = await exportPdfWithSeals(baseFile, placements, sealDataMap, {
      flatten: effectiveMode === "flatten" || effectiveMode === "rasterize",
      bates: draft ? undefined : (batesOverride ?? batesOptions),
    });
    if (effectiveMode === "rasterize") {
      return await rasterizeStampedPdfBytes(bytes, 2);
    }
    return bytes;
  }, [activePdf?.name, approverDraft, baseFile, batesOptions, defaultDepartment, exportMode, language, parsedStampDate, placements, seals, t]);

  const hasUnsavedChanges = baseFile !== null && placementsRevision !== savedRevision;
  hasUnsavedRef.current = hasUnsavedChanges;

  const pendingDraftSnapshotRef = useRef<{
    pdfId: number;
    placements: PdfStampPlacement[];
    currentPage: number;
    scale: number;
  } | null>(null);

  useEffect(() => {
    if (!baseFile || !Number.isFinite(pdfId) || draftReadyPdfIdRef.current !== pdfId) return;
    if (draftWriteTimerRef.current !== null) {
      window.clearTimeout(draftWriteTimerRef.current);
      draftWriteTimerRef.current = null;
    }
    if (hasUnsavedChanges) {
      pendingDraftSnapshotRef.current = {
        pdfId,
        placements,
        currentPage,
        scale,
      };
      const flushDraft = () => {
        if (draftWriteTimerRef.current !== null) {
          window.clearTimeout(draftWriteTimerRef.current);
          draftWriteTimerRef.current = null;
        }
        const snap = pendingDraftSnapshotRef.current;
        if (!snap) return;
        pendingDraftSnapshotRef.current = null;
        void writePdfDraft(snap.pdfId, {
          placements: snap.placements,
          currentPage: snap.currentPage,
          scale: snap.scale,
          savedAt: Date.now(),
        });
      };
      draftWriteTimerRef.current = window.setTimeout(flushDraft, 500);
      window.addEventListener("pagehide", flushDraft);
      return () => {
        window.removeEventListener("pagehide", flushDraft);
        if (draftWriteTimerRef.current !== null) {
          window.clearTimeout(draftWriteTimerRef.current);
          draftWriteTimerRef.current = null;
        }
      };
    } else {
      pendingDraftSnapshotRef.current = null;
      void clearPdfDraft(pdfId);
    }
  }, [baseFile, currentPage, hasUnsavedChanges, pdfId, placements, scale]);

  useEffect(() => {
    return () => {
      const snap = pendingDraftSnapshotRef.current;
      if (snap) {
        pendingDraftSnapshotRef.current = null;
        void writePdfDraft(snap.pdfId, {
          placements: snap.placements,
          currentPage: snap.currentPage,
          scale: snap.scale,
          savedAt: Date.now(),
        });
      }
    };
  }, []);

  // Warn before page refresh/close when unsaved PDF edits exist (BUG-15).
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const navigateWithGuard = useCallback(
    (href: string, options?: { replace?: boolean }) => {
      nav.navigateWithGuard(href, options);
    },
    [nav],
  );

  const handleCreateNewSealFromPdf = useCallback(async () => {
    if (baseFile && Number.isFinite(pdfId) && hasUnsavedChanges) {
      if (draftWriteTimerRef.current !== null) {
        window.clearTimeout(draftWriteTimerRef.current);
        draftWriteTimerRef.current = null;
      }
      const savedDraft = await writePdfDraft(pdfId, {
        placements,
        currentPage,
        scale,
        savedAt: Date.now(),
      });
      if (!savedDraft) {
        alert(t("signerExtra.saveFailed"));
        return;
      }
      if (draftWriteTimerRef.current !== null) {
        window.clearTimeout(draftWriteTimerRef.current);
        draftWriteTimerRef.current = null;
      }
      pendingDraftSnapshotRef.current = null;
    }
    const currentSearch = typeof window !== "undefined" ? window.location.search : "";
    const returnTo =
      buildEditorReturnUrl("/pdf-signer", currentSearch) ??
      (Number.isFinite(pdfId) ? pdfSignerPathForLocale(language, { id: pdfId }) : null);
    nav.goToEditor({ id: "new", returnTo }, { bypassGuard: true });
  }, [baseFile, currentPage, hasUnsavedChanges, language, nav, pdfId, placements, scale, t]);

  const canSaveDraft = baseFile !== null && (placements.length > 0 || hasSavedStamps);
  const canWritePdf = canSaveDraft || (baseFile !== null && batesEnabled);

  const downloadPdfBytes = (pdfBytes: Uint8Array, filename: string) => {
    downloadBlob(new Blob([pdfBytes as BlobPart], { type: "application/pdf" }), filename);
  };

  // 保存PDF到本地列表（保留可编辑批注以便再次打开微调）
  const handleSavePdf = useCallback(async (options?: { skipDownload?: boolean }): Promise<boolean> => {
    if (!activePdf?.file) {
      alert(t("signerExtra.noPdfSave"));
      return false;
    }

    flushApproverDraft();
    const savingRevision = placementsRevisionRef.current;
    const savingHadStamps = placements.length > 0;
    setIsSaving(true);
    try {
      const pdfBytes = await buildSealedPdfBytes("editable", true);
      const baseName = (activePdf.name || activePdf.file.name || "document").replace(/\.pdf$/i, "");
      const fileName = `${baseName}.pdf`;
      const newFile = new File([pdfBytes as BlobPart], fileName, { type: "application/pdf" });

      await updatePdfFile(pdfId, newFile);
      setSavedRevision(savingRevision);
      if (placementsRevisionRef.current === savingRevision) {
        if (draftWriteTimerRef.current !== null) {
          window.clearTimeout(draftWriteTimerRef.current);
          draftWriteTimerRef.current = null;
        }
        hasUnsavedRef.current = false;
        pendingDraftSnapshotRef.current = null;
        if (Number.isFinite(pdfId)) {
          await clearPdfDraft(pdfId);
        }
      }
      setHasSavedStamps(savingHadStamps);
      if (!options?.skipDownload) {
        downloadPdfBytes(pdfBytes, `saved-${fileName}`);
        setSuccessMessage(t("signerExtra.saved"));
      }
      void import("@/store/useLocalFolderStore")
        .then(({ useLocalFolderStore }) => {
          const folderStore = useLocalFolderStore.getState();
          void folderStore.mirrorPdfById(pdfId);
          void folderStore.maybePromptAfterSave("pdf");
        })
        .catch(() => {});
      return true;
    } catch (error) {
      console.error("保存PDF失败:", error);
      if (!options?.skipDownload) {
        alert(t("signerExtra.saveFailed"));
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [activePdf, buildSealedPdfBytes, flushApproverDraft, pdfId, placements, t]);

  const handleUnsavedSaveAndLeave = useCallback(async () => {
    if (!pendingNav || isSaving) return;
    setUnsavedError(null);
    const saved = await handleSavePdf({ skipDownload: true });
    if (!saved) {
      setUnsavedError(t("signerExtra.saveFailed"));
      return;
    }
    hasUnsavedRef.current = false;
    const target = pendingNav;
    setPendingNav(null);
    window.setTimeout(() => {
      nav.executeNavigation(target);
    }, 0);
  }, [handleSavePdf, isSaving, nav, pendingNav, t]);

  const handleUnsavedDiscard = useCallback(async () => {
    if (!pendingNav || isSaving) return;
    if (draftWriteTimerRef.current !== null) {
      window.clearTimeout(draftWriteTimerRef.current);
      draftWriteTimerRef.current = null;
    }
    pendingDraftSnapshotRef.current = null;
    hasUnsavedRef.current = false;
    if (Number.isFinite(pdfId)) {
      await clearPdfDraft(pdfId);
    }
    const target = pendingNav;
    setPendingNav(null);
    setUnsavedError(null);
    nav.executeNavigation(target);
  }, [isSaving, nav, pdfId, pendingNav]);

  // 跨会话/跨标签页自动恢复并实时同步该前缀上次用完的 Bates 终止号 (BUG-02)
  const savedBatesNext = batesCounters[batesPrefix.trim() || "__default__"];
  useEffect(() => {
    knownStoredBatesRef.current = savedBatesNext;
    if (savedBatesNext !== undefined && savedBatesNext >= 0) {
      setBatesStart(savedBatesNext);
      batesUserEditedRef.current = false;
    } else {
      setBatesStart(1);
      batesUserEditedRef.current = false;
    }
  }, [batesPrefix, savedBatesNext]);

  // 导出PDF（遵循当前所选扁平化/防篡改/Bates 选项，并在跨标签页原子预留 Bates 号段）
  const handleExportPdf = useCallback(async () => {
    if (!activePdf || !canWritePdf) {
      alert(t("signerExtra.noExport"));
      return;
    }
    if (!hasVerifiedVip && isProPdfExportMode(exportMode)) {
      openSyncModal("flatten");
      return;
    }
    if (!hasVerifiedVip && batesEnabled) {
      openSyncModal("bates");
      return;
    }

    flushApproverDraft();
    setIsExporting(true);
    let reservation: BatesReservation | null = null;
    try {
      let effectiveBates = batesOptions;
      if (batesEnabled && totalPages > 0) {
        reservation = await reserveBatesRange({
          prefix: batesPrefix,
          requestedStart: Math.max(0, batesStart),
          count: totalPages,
          knownStoredNext: knownStoredBatesRef.current,
          explicitOverride: batesUserEditedRef.current,
        });
        effectiveBates = {
          enabled: true,
          prefix: batesPrefix,
          startNumber: reservation.startNumber,
          digits: Math.max(1, Math.min(10, batesDigits)),
          position: batesPosition,
        };
      }
      const pdfBytes = await buildSealedPdfBytes(undefined, false, effectiveBates);
      if (reservation) {
        const nextNum = await reconcileBatesReservation(reservation, totalPages);
        syncBatesCounters();
        knownStoredBatesRef.current = nextNum;
        batesUserEditedRef.current = false;
        setBatesStart(nextNum);
        reservation = null;
      }
      downloadPdfBytes(
        pdfBytes,
        `stamped-${(activePdf.name || "document").replace(/\.pdf$/i, "")}.pdf`
      );
      setSuccessMessage(t("signerExtra.exportSuccess"));
    } catch (error) {
      if (reservation) {
        await reconcileBatesReservation(reservation, 0).catch(() => {});
      }
      console.error("PDF导出失败:", error);
      alert(t("signerExtra.exportFailed"));
    } finally {
      setIsExporting(false);
    }
  }, [activePdf, batesDigits, batesEnabled, batesOptions, batesPosition, batesPrefix, batesStart, buildSealedPdfBytes, canWritePdf, exportMode, flushApproverDraft, hasVerifiedVip, openSyncModal, syncBatesCounters, t, totalPages]);

  // 键盘快捷键：1-9 快速落章、方向键微调、R 旋转、Delete 删除、Cmd/Ctrl+S 保存
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        signatureModalOpen ||
        successMessage !== null ||
        isSaving ||
        isExporting ||
        isPrinting ||
        isAddingCrossPageSeal
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (canSaveDraft && !isSaving) {
          void handleSavePdf();
        }
        return;
      }
      if (isEditing || event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key >= "1" && event.key <= "9") {
        const idx = Number.parseInt(event.key, 10) - 1;
        const targetSeal = seals[idx];
        if (targetSeal && baseFile && !isAddingCrossPageSeal) {
          event.preventDefault();
          void handleSealClick(targetSeal);
        }
        return;
      }

      if (!selectedPlacement) return;
      const current = placements.find((p) => p.id === selectedPlacement);
      if (!current) return;

      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        handleDelete(current.id);
        return;
      }
      if (current.crossPageSealId) return;

      const step = event.shiftKey ? 10 : 2;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        handlePositionChange(current.id, { x: current.position.x - step, y: current.position.y });
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handlePositionChange(current.id, { x: current.position.x + step, y: current.position.y });
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        handlePositionChange(current.id, { x: current.position.x, y: current.position.y - step });
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        handlePositionChange(current.id, { x: current.position.x, y: current.position.y + step });
      } else if (event.key.toLowerCase() === "r") {
        event.preventDefault();
        handleRotate(current.id, event.shiftKey ? -15 : 15);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    baseFile,
    canSaveDraft,
    handleDelete,
    handlePositionChange,
    handleRotate,
    handleSavePdf,
    handleSealClick,
    isAddingCrossPageSeal,
    isExporting,
    isPrinting,
    isSaving,
    placements,
    seals,
    selectedPlacement,
    signatureModalOpen,
    successMessage,
  ]);

  // 打印PDF
  const handlePrintPdf = useCallback(async () => {
    if (!baseFile) return;

    printCleanupRef.current?.();
    setIsPrinting(true);
    try {
      const pdfBytes = await buildSealedPdfBytes("flatten");
      const blob = new Blob([pdfBytes as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);

      const iframe = document.createElement("iframe");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.src = url;

      let cleaned = false;
      let postPrintTimer: number | undefined;
      const removeIframeOnly = () => {
        iframe.remove();
      };
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        window.clearTimeout(fallbackTimer);
        if (postPrintTimer !== undefined) window.clearTimeout(postPrintTimer);
        iframe.remove();
        URL.revokeObjectURL(url);
        if (printCleanupRef.current === cleanup) {
          printCleanupRef.current = null;
        }
      };

      const fallbackTimer = window.setTimeout(cleanup, 120_000);
      printCleanupRef.current = cleanup;

      iframe.onerror = cleanup;
      iframe.onload = () => {
        setTimeout(() => {
          try {
            const win = iframe.contentWindow;
            if (!win) throw new Error("No iframe window");
            win.addEventListener("afterprint", cleanup, { once: true });
            win.focus();
            win.print();
            postPrintTimer = window.setTimeout(cleanup, 60_000);
          } catch {
            removeIframeOnly();
            const opened = window.open(url, "_blank");
            if (!opened) {
              cleanup();
              alert(t("signerExtra.printFailed"));
            }
          }
        }, 150);
      };

      document.body.appendChild(iframe);
    } catch (error) {
      console.error("打印PDF失败:", error);
      alert(t("signerExtra.printFailed"));
    } finally {
      setIsPrinting(false);
    }
  }, [baseFile, buildSealedPdfBytes, t]);

  const handlePreviousPage = () => {
    setSelectedPlacement(null);
    if (currentPage > 1) setCurrentPage(currentPage - 1);
  };

  const handleNextPage = () => {
    setSelectedPlacement(null);
    if (currentPage < totalPages) setCurrentPage(currentPage + 1);
  };

  const handleZoomIn = () => {
    userZoomedRef.current = true;
    setScale(prev => Math.min(prev * 1.2, 3.0));
  };
  const handleZoomOut = () => {
    userZoomedRef.current = true;
    setScale(prev => Math.max(prev / 1.2, 0.35));
  };
  const handleResetZoom = () => {
    userZoomedRef.current = false;
    const fitScale = containerRef.current
      ? computeFitScale(containerRef.current.clientWidth, pageSize.width)
      : 1.0;
    setScale(fitScale);
  };

  const sealsById = useMemo(() => {
    const map = new Map<number, SealTemplate>();
    for (const seal of seals) {
      if (seal.id !== undefined) map.set(seal.id, seal);
    }
    return map;
  }, [seals]);

  const resolvedPreviewSealsById = useMemo(() => {
    const map = new Map<number, SealTemplate>();
    const now = new Date();
    for (const seal of seals) {
      if (seal.id !== undefined) {
        map.set(
          seal.id,
          resolveSealForStamping(seal, now, language, {
            filename: activePdf?.name,
            approver: defaultApprover,
            department: defaultDepartment,
            forceDate: parsedStampDate,
          }),
        );
      }
    }
    return map;
  }, [activePdf?.name, defaultApprover, defaultDepartment, language, parsedStampDate, seals]);

  const currentPagePlacements = useMemo(
    () => placements.filter(p => p.pageIndex === currentPage - 1),
    [placements, currentPage],
  );
  const balloonCount = useMemo(
    () => placements.reduce((count, p) => count + Number(typeof p.balloonNumber === "number"), 0),
    [placements],
  );
  const selectedObj = useMemo(
    () => selectedPlacement == null ? undefined : placements.find(p => p.id === selectedPlacement),
    [placements, selectedPlacement],
  );

  if (isLoading) {
    return <div className="p-6">{t("signerExtra.loadingPdf")}</div>;
  }

  if (!activePdf) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div data-testid="pdf-signer-not-found" className="surface w-full max-w-md space-y-5 p-6 text-center">
          <p className="eyebrow">PDF</p>
          <h2 className="font-seal-heading text-2xl font-semibold">{t("signerExtra.notFound")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("signerExtra.notFoundId")} (ID: {idParam ?? "-"})
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              data-testid="pdf-error-back-btn"
              onClick={() => nav.goToPdf({ bypassGuard: true })}
              className="btn-primary px-4 py-2 text-xs"
            >
              {t("signerExtra.backList")}
            </button>
            <button
              type="button"
              data-testid="pdf-error-home-btn"
              onClick={() => nav.goHome({ bypassGuard: true })}
              className="btn-secondary px-4 py-2 text-xs"
            >
              {t("sealEditor.backHome", t("nav.home"))}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div data-testid="pdf-signer-error" className="surface w-full max-w-md space-y-5 p-6 text-center">
          <p className="eyebrow">PDF</p>
          <h2 className="font-seal-heading text-2xl font-semibold">{t("signerExtra.loadFailed")}</h2>
          <p className="text-sm text-muted-foreground">{t(error, error)}</p>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              data-testid="pdf-error-back-btn"
              onClick={() => nav.goToPdf({ bypassGuard: true })}
              className="btn-primary px-4 py-2 text-xs"
            >
              {t("signerExtra.backList")}
            </button>
            <button
              type="button"
              data-testid="pdf-error-home-btn"
              onClick={() => nav.goHome({ bypassGuard: true })}
              className="btn-secondary px-4 py-2 text-xs"
            >
              {t("sealEditor.backHome", t("nav.home"))}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const selectedCrossPageSeal = selectedObj?.crossPageSealId;
  const selectedSealObj = selectedObj ? sealsById.get(selectedObj.sealId) : undefined;
  const unitPerPt = useInches ? PT_PER_INCH : MM_TO_PT;
  const unitLabel = useInches ? "in" : "mm";

  return (
    <>
      <div
        className="flex min-h-screen flex-col bg-background lg:h-screen lg:flex-row lg:overflow-hidden"
        inert={isSaving || isExporting || isPrinting}
      >
        {/* 左侧印章库 + 快速日期/气泡工具 */}
        <aside className={`flex w-full shrink-0 flex-col border-b bg-card lg:max-h-none lg:w-76 lg:border-r lg:border-b-0 ${mobilePaletteOpen ? "max-h-[48vh]" : ""}`}>
          <div className="flex min-w-0 items-center justify-between gap-2 border-b px-3 py-2.5 lg:px-4 lg:py-3">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                data-testid="pdf-signer-back-btn"
                onClick={() => nav.goBack({ fallback: pdfPathForLocale(language) })}
                className="btn-ghost h-8 shrink-0 whitespace-nowrap px-1.5 text-xs"
              >
                <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t("common.back")}</span>
              </button>
              <button
                type="button"
                data-testid="pdf-signer-home-btn"
                aria-label={t("nav.home")}
                title={t("nav.home")}
                onClick={() => nav.goHome()}
                className="btn-ghost h-8 w-8 shrink-0 p-0"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo-56.c1df9863.webp"
                  srcSet="/logo-56.c1df9863.webp 1x, /logo-112.0cbcae1d.webp 2x"
                  alt=""
                  width={18}
                  height={18}
                  decoding="async"
                  className="h-[18px] w-[18px] rounded-[4px]"
                />
              </button>
              <span className="h-4 w-px shrink-0 bg-border" aria-hidden="true" />
              <h2 className="font-seal-heading min-w-0 truncate text-sm font-semibold tracking-tight lg:text-base">
                {t("pdfSigner.sealPalette")}
              </h2>
            </div>
            <button
              type="button"
              aria-expanded={mobilePaletteOpen}
              aria-label={t("pdfSigner.sealPalette")}
              onClick={() => setMobilePaletteOpen((v) => !v)}
              className="btn-ghost shrink-0 px-1.5 py-1 text-xs lg:hidden"
            >
              {mobilePaletteOpen ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className={`${mobilePaletteOpen ? "block" : "hidden lg:block"} flex-1 overflow-y-auto p-3 lg:p-4`}>
            {/* 盖章前动态日期回填 & 默认审批人 */}
            <div className="mb-2.5 space-y-1.5 border-b pb-2.5 lg:mb-4 lg:space-y-2 lg:pb-4">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <span className="eyebrow text-[10px]">
                  {t("signerExtra.quickStampDate", "Stamp date & approver")}
                </span>
                {customStampDateStr && (
                  <button
                    type="button"
                    onClick={() => setCustomStampDateStr("")}
                    className="shrink-0 text-[11px] text-muted-foreground hover:text-foreground"
                  >
                    {t("editorExtra.today")}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <div className="relative min-w-0 flex-1">
                  <input
                    type="date"
                    aria-label={t("editorExtra.pickDate")}
                    value={customStampDateStr}
                    onChange={(e) => setCustomStampDateStr(e.target.value)}
                    className={`field w-full px-2 py-1 text-xs ${
                      !customStampDateStr
                        ? "text-transparent [&::-webkit-datetime-edit]:opacity-0"
                        : ""
                    }`}
                  />
                  {!customStampDateStr && (
                    <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-xs text-muted-foreground">
                      {getDatePlaceholderForLocale(language)}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const y = new Date();
                    y.setDate(y.getDate() - 1);
                    setCustomStampDateStr(
                      `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`,
                    );
                  }}
                  className="shrink-0 rounded border px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {t("signerExtra.yesterday", "Yesterday")}
                </button>
              </div>
              <input
                type="text"
                value={approverDraft}
                onChange={(e) => handleApproverChange(e.target.value)}
                onBlur={flushApproverDraft}
                placeholder={t("editorExtra.defaultApprover", "Default approver")}
                className="field w-full px-2 py-1 text-xs"
              />
              <label className="flex items-center gap-2 pt-0.5 text-[11px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={rememberLastPosition}
                  onChange={(e) => setRememberLastPosition(e.target.checked)}
                />
                <span>{t("signerExtra.rememberLastPos", "Remember last stamp position")}</span>
              </label>
            </div>

            {/* 手写签名 + 气泡连续编号工具 */}
            <div className="mb-2.5 space-y-2 border-b pb-2.5 lg:mb-4 lg:pb-4">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={!baseFile || isAddingCrossPageSeal}
                  onClick={() => setSignatureModalOpen(true)}
                  className="btn-secondary min-w-0 flex-auto px-2.5 py-2 text-xs leading-tight"
                >
                  <PenTool className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t("signature.addButton")}</span>
                </button>
                <button
                  type="button"
                  disabled={!baseFile}
                  onClick={() => {
                    if (!hasVerifiedVip) {
                      openSyncModal("balloon");
                      return;
                    }
                    setBalloonMode(v => !v);
                  }}
                  title={
                    !hasVerifiedVip
                      ? t("billing.balloonProTip", "AS9102 inspection ballooning & CSV export require Web Pro")
                      : undefined
                  }
                  className={`inline-flex min-w-0 flex-auto items-center justify-center gap-1.5 rounded-[6px] border px-2.5 py-2 text-xs font-medium leading-tight transition-colors ${
                    balloonMode
                      ? "border-foreground bg-foreground text-background"
                      : "btn-secondary"
                  }`}
                >
                  {!hasVerifiedVip ? (
                    <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                  ) : (
                    <Hash className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{t("signerExtra.balloonMode", "Balloon #")}</span>
                </button>
              </div>

              {(balloonMode || balloonCount > 0) && (
                <div className="surface space-y-2 p-2.5 text-xs">
                  {balloonMode && (
                    <>
                      <p className="text-[11px] text-muted-foreground">
                        {t("signerExtra.balloonHint", "Click anywhere on the PDF page to drop auto-incrementing numbered bubbles.")}
                      </p>
                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1.5">
                          <span className="text-[11px] text-muted-foreground">#</span>
                          <input
                            type="number"
                            min={1}
                            value={balloonNextNum}
                            onChange={(e) => setBalloonNextNum(Math.max(1, Number.parseInt(e.target.value, 10) || 1))}
                            className="field w-16 px-1.5 py-0.5 font-mono text-xs"
                          />
                        </label>
                        <input
                          type="color"
                          aria-label={t("editorExtra.textColor")}
                          value={balloonColor}
                          onChange={(e) => setBalloonColor(e.target.value)}
                          className="h-6 w-8 rounded border p-0"
                        />
                      </div>
                    </>
                  )}
                  {balloonCount > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={handleRenumberBalloons}
                        className="inline-flex items-center gap-1 rounded border bg-background px-2 py-1 text-[11px] hover:bg-muted"
                      >
                        <RefreshCw className="h-3 w-3" />
                        {t("signerExtra.renumberBalloons", "Renumber 1..N")} ({balloonCount})
                      </button>
                      <button
                        type="button"
                        onClick={handleExportBalloonsCsv}
                        className="inline-flex items-center gap-1 rounded border bg-background px-2 py-1 text-[11px] hover:bg-muted"
                      >
                        {!hasVerifiedVip ? (
                          <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                        {t("signerExtra.exportBalloonsCsv", "AS9102 CSV")}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {recentSignatures.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  <div className="eyebrow text-[10px]">{t("signature.recent")}</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {recentSignatures.map((sig) => (
                      <button
                        key={sig.id}
                        type="button"
                        disabled={!baseFile}
                        onClick={() => handleAddSignature(sig, false)}
                        title={t("signerExtra.addPage")}
                        className="surface-paper flex h-12 items-center justify-center rounded-[6px] p-1 transition-colors hover:border-border-strong"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={sig.dataUrl}
                          alt={t("signature.title")}
                          className="max-h-full max-w-full object-contain"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 本地印章库列表 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="eyebrow text-[10px]">{t("pdfSigner.sealPalette")}</span>
                <button
                  type="button"
                  data-testid="pdf-signer-new-seal-btn"
                  onClick={handleCreateNewSealFromPdf}
                  className="btn-secondary h-7 shrink-0 gap-1 px-2 py-1 text-[11px]"
                >
                  <Plus className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{t("pdfSigner.newSeal", "New Stamp")}</span>
                </button>
              </div>
              {seals.map((seal, sealIdx) => {
                const physicalLabel = formatSealPhysicalDimensions(seal.config, language === "en");
                const hasTable = Boolean(seal.config.tableRows && seal.config.tableRows.length > 0);
                const isQuickEditing = quickEditSealId === seal.id;
                return (
                  <div
                    key={seal.id}
                    id={`seal-${seal.id}`}
                    className="surface-interactive space-y-2 p-3"
                  >
                    <div className="flex min-w-0 items-start justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground">
                        {sealIdx < 9 && (
                          <kbd
                            title={t("signerExtra.shortcutKeyHint", "Press key to stamp")}
                            className="inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded border bg-muted px-1 font-mono text-[10px] text-muted-foreground"
                          >
                            {sealIdx + 1}
                          </kbd>
                        )}
                        <span className="min-w-0 break-words">{seal.name}</span>
                      </div>
                      {seal.group && (
                        <span className="max-w-[45%] shrink-0 truncate rounded-[3px] border px-1.5 py-0.5 text-[10px] text-muted-foreground" title={seal.group}>
                          {seal.group}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="font-mono">{seal.config.width} × {seal.config.height}</span>
                      {physicalLabel && (
                        <span className="inline-flex items-center gap-1 rounded-[6px] bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                          {seal.config.lockPhysicalSize && <Lock className="h-2.5 w-2.5" aria-hidden="true" />}
                          1:1 · {physicalLabel}
                        </span>
                      )}
                    </div>

                    {/* 表格印章盖章前即填微调（支持单选按钮组一键切换） */}
                    {hasTable && isQuickEditing && seal.id !== undefined && (
                      <div className="space-y-1.5 rounded border bg-muted/30 p-2">
                        {seal.config.tableRows!.map((row, idx) => {
                          const val = quickTableOverrides[seal.id!]?.[idx] ?? row.value;
                          return (
                            <div key={idx} className="space-y-1 text-[11px]">
                              <span className="block text-muted-foreground">{row.label}</span>
                              {row.options && row.options.length > 0 ? (
                                <div className="flex flex-wrap gap-1">
                                  {row.options.map((opt) => {
                                    const active = opt.trim().toLowerCase() === val.trim().toLowerCase();
                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() =>
                                          setQuickTableOverrides((prev) => ({
                                            ...prev,
                                            [seal.id!]: {
                                              ...(prev[seal.id!] ?? {}),
                                              [idx]: opt,
                                            },
                                          }))
                                        }
                                        className={`rounded-[3px] border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                                          active
                                            ? "border-foreground bg-foreground text-background"
                                            : "bg-background text-muted-foreground hover:border-foreground hover:text-foreground"
                                        }`}
                                      >
                                        {active ? "☑ " : "☐ "}{opt}
                                      </button>
                                    );
                                  })}
                                </div>
                              ) : (
                                <input
                                  className="field w-full bg-background px-2 py-1 text-xs"
                                  value={val}
                                  onChange={(e) => {
                                    const nextVal = e.target.value;
                                    setQuickTableOverrides((prev) => ({
                                      ...prev,
                                      [seal.id!]: {
                                        ...(prev[seal.id!] ?? {}),
                                        [idx]: nextVal,
                                      },
                                    }));
                                  }}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-x-3 gap-y-1.5 pt-0.5">
                      <button
                        type="button"
                        className="link-ink text-xs font-medium disabled:opacity-45"
                        disabled={!baseFile || isAddingCrossPageSeal}
                        onClick={() => handleSealClick(seal)}
                      >
                        {t("signerExtra.addPage")}
                      </button>
                      {hasTable && seal.id !== undefined && (
                        <button
                          type="button"
                          className="text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => setQuickEditSealId(isQuickEditing ? null : seal.id!)}
                        >
                          {isQuickEditing
                            ? t("common.close")
                            : t("signerExtra.quickFill", "Quick fill")}
                        </button>
                      )}
                      {recentSignatures.length > 0 && (
                        <button
                          type="button"
                          className="text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => void handleCombineSignAndSeal(seal)}
                        >
                          {t("signerExtra.comboSignSeal", "+ Sign & Seal")}
                        </button>
                      )}
                      {totalPages > 1 && (
                        <button
                          type="button"
                          className="link-ink inline-flex items-center gap-1 text-xs font-medium disabled:opacity-45"
                          disabled={isAddingCrossPageSeal}
                          onClick={() => void handleCrossPageSeal(seal)}
                          title={
                            !hasVerifiedVip
                              ? t("billing.crossPageProTip", "Cross-page seal requires Web Pro")
                              : undefined
                          }
                        >
                          {!hasVerifiedVip && <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />}
                          {t("crossPageSeal.add")}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              {isAddingCrossPageSeal && <p role="status" className="text-xs text-muted-foreground">{t("crossPageSeal.processing")}</p>}
              {crossPageSealError && <p role="alert" className="text-xs text-vermilion-ink">{t("crossPageSeal.failed")}</p>}

              {seals.length === 0 && (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  <p>{t("seals.noSeals")}</p>
                  <button
                    type="button"
                    onClick={handleCreateNewSealFromPdf}
                    className="link-ink mt-2 text-xs font-medium"
                  >
                    {t("signerExtra.create")}
                  </button>
                </div>
              )}
            </div>
          </div>
          <div className="hidden border-t px-4 py-2 text-[10px] text-muted-foreground lg:block">
            {t("signerExtra.shortcutsFooter", "Shortcuts: 1–9 stamp · Arrows nudge · R rotate · Del remove")}
          </div>
        </aside>

        {/* 中间PDF预览区域 */}
        <main className="flex min-h-[55vh] min-w-0 flex-1 flex-col overflow-hidden lg:min-h-0">
          {/* 单行扁平工具栏 */}
          <div className="relative flex flex-wrap items-center justify-between gap-2 border-b bg-card px-3 py-2 sm:px-4 sm:py-2.5">
            <div className="flex min-w-[180px] flex-1 flex-nowrap items-center gap-2 overflow-hidden">
              <div className="min-w-0 flex-1 truncate text-sm font-medium text-foreground sm:max-w-[340px]" title={activePdf.name}>
                {activePdf.name}
              </div>
              {/* 连续审单队列切换 */}
              {pdfQueueNav && (
                <div className="flex shrink-0 items-center gap-1 rounded border bg-muted/40 px-1 py-0.5 text-[11px]">
                  <button
                    type="button"
                    disabled={!pdfQueueNav.prevId}
                    onClick={() => pdfQueueNav.prevId && navigateWithGuard(pdfSignerPathForLocale(language, { id: pdfQueueNav.prevId, forceLangParam: true }), { replace: true })}
                    aria-label={t("signerExtra.prevDoc", "Previous PDF")}
                    className="rounded p-0.5 hover:bg-muted disabled:opacity-30"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="font-mono text-muted-foreground">
                    {pdfQueueNav.index + 1}/{pdfQueueNav.total}
                  </span>
                  <button
                    type="button"
                    disabled={!pdfQueueNav.nextId}
                    onClick={() => pdfQueueNav.nextId && navigateWithGuard(pdfSignerPathForLocale(language, { id: pdfQueueNav.nextId, forceLangParam: true }), { replace: true })}
                    aria-label={t("signerExtra.nextDoc", "Next PDF")}
                    className="rounded p-0.5 hover:bg-muted disabled:opacity-30"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              {/* 已有加密数字签名提醒 */}
              {hasDigitalSignature && (
                <span
                  title={t(
                    "signerExtra.digitalSigWarnDesc",
                    "This PDF contains a cryptographic digital signature. Adding visual stamps and saving will invalidate the original signature.",
                  )}
                  className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-border-strong bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground"
                >
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {t("signerExtra.digitalSigWarn", "Signed PDF")}
                </span>
              )}
              {/* ZUGFeRD / Factur-X PDF/A-3 XML 保护提示 */}
              {embeddedXmlFiles.length > 0 && (
                <span
                  title={embeddedXmlFiles.join(", ")}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-[6px] border px-1.5 py-0.5 text-[10px] font-medium ${
                    exportMode === "rasterize"
                      ? "border-vermilion-300 text-vermilion-ink"
                      : "border-border bg-muted text-foreground"
                  }`}
                >
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  {exportMode === "rasterize"
                    ? t("signerExtra.zugferdRasterWarn", "Rasterize drops XML")
                    : `ZUGFeRD XML ✓`}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* 页面导航 */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={handlePreviousPage}
                  disabled={currentPage <= 1}
                  aria-label={t("pdfSigner.previousPage")}
                  title={t("pdfSigner.previousPage")}
                  className="btn-secondary px-2 py-1 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden xl:inline">{t("pdfSigner.previousPage")}</span>
                </button>
                <span className="min-w-[46px] text-center font-mono text-xs text-muted-foreground">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={handleNextPage}
                  disabled={currentPage >= totalPages}
                  aria-label={t("pdfSigner.nextPage")}
                  title={t("pdfSigner.nextPage")}
                  className="btn-secondary px-2 py-1 text-xs"
                >
                  <span className="hidden xl:inline">{t("pdfSigner.nextPage")}</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>

              {/* 缩放控制 */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  aria-label={t("pdfSigner.zoomOut")}
                  className="btn-ghost h-7 w-7 p-0 font-mono text-sm"
                >
                  −
                </button>
                <span className="min-w-[44px] text-center font-mono text-xs text-muted-foreground">
                  {Math.round(scale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  aria-label={t("pdfSigner.zoomIn")}
                  className="btn-ghost h-7 w-7 p-0 font-mono text-sm"
                >
                  +
                </button>
                <button type="button" onClick={handleResetZoom} className="btn-ghost h-7 px-1.5 text-xs">
                  {t("signerExtra.reset")}
                </button>
              </div>

              {/* 导出设置（扁平化防删 / Bates 编号） + 操作按钮 */}
              <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowExportOptions(v => !v)}
                  className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-1 text-[11px] transition-colors sm:px-2.5 sm:py-1.5 sm:text-xs ${
                    showExportOptions || batesEnabled || (hasVerifiedVip ? exportMode !== "flatten" : exportMode !== "editable")
                      ? "border-foreground bg-muted font-medium text-foreground"
                      : "btn-secondary"
                  }`}
                >
                  <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {exportMode === "flatten"
                      ? t("signerExtra.modeFlattenShort", "Flatten")
                      : exportMode === "rasterize"
                        ? t("signerExtra.modeRasterShort", "Lock Img")
                        : t("signerExtra.modeEditableShort", "Editable")}
                    {batesEnabled ? " + Bates" : ""}
                  </span>
                </button>
                <button
                  onClick={handlePrintPdf}
                  disabled={isSaving || isExporting || isPrinting || isAddingCrossPageSeal || !baseFile}
                  className="btn-secondary px-2 py-1 text-[11px] sm:px-2.5 sm:py-1.5 sm:text-xs"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isPrinting ? t("signerExtra.printing") : t("signerExtra.print")}</span>
                </button>
                <button
                  onClick={() => void handleSavePdf()}
                  disabled={isSaving || isExporting || isPrinting || isAddingCrossPageSeal || !canSaveDraft}
                  title={t("signerExtra.savePdfTip", "Save draft (no Bates)")}
                  className="btn-secondary px-2 py-1 text-[11px] sm:px-2.5 sm:py-1.5 sm:text-xs"
                >
                  {isSaving ? t("signerExtra.saving") : t("signerExtra.savePdf")}
                </button>
                <button
                  onClick={handleExportPdf}
                  disabled={isSaving || isExporting || isPrinting || isAddingCrossPageSeal || !canWritePdf}
                  className="btn-primary px-2.5 py-1 text-[11px] sm:px-3.5 sm:py-1.5 sm:text-xs"
                >
                  {isExporting ? t("signerExtra.exporting") : t("pdfSigner.exportPdf")}
                </button>
              </div>
            </div>

            {/* 导出选项弹出面板 */}
            {showExportOptions && (
              <div className="surface absolute top-full right-2 z-30 mt-2 max-h-[calc(100vh-10rem)] w-[min(20rem,calc(100%-1rem))] space-y-3.5 overflow-y-auto p-4 shadow-xl sm:right-4 sm:w-[min(20rem,calc(100%-2rem))]">
                <div className="flex items-center justify-between border-b pb-2">
                  <span className="eyebrow">{t("signerExtra.exportSettings", "Export & Security")}</span>
                  <button
                    type="button"
                    onClick={() => setShowExportOptions(false)}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    {t("common.close")}
                  </button>
                </div>

                {/* 导出模式三选一 */}
                <div className="space-y-1.5 text-xs">
                  <span className="font-medium text-foreground">
                    {t("signerExtra.exportModeLabel", "Stamp lock mode")}
                  </span>
                  {(
                    [
                      {
                        value: "flatten" as const,
                        title: t("signerExtra.modeFlatten", "Vector-Safe Flatten (Recommended)"),
                        desc: t("signerExtra.modeFlattenDesc", "Burns stamps into PDF content stream (anti-delete) while keeping text sharp & searchable."),
                      },
                      {
                        value: "editable" as const,
                        title: t("signerExtra.modeEditable", "Editable Stamp Annotations"),
                        desc: t("signerExtra.modeEditableDesc", "Allows moving or removing stamps later when reopened in Easy Seal."),
                      },
                      {
                        value: "rasterize" as const,
                        title: t("signerExtra.modeRasterize", "Rasterized PDF"),
                        desc: t("signerExtra.modeRasterizeDesc", "Renders pages as images. The PDF can still be modified."),
                      },
                    ]
                  ).map((opt) => {
                    const locked = !hasVerifiedVip && isProPdfExportMode(opt.value);
                    return (
                      <label
                        key={opt.value}
                        className={`block cursor-pointer rounded border p-2 transition-colors ${
                          exportMode === opt.value
                            ? "border-foreground bg-muted/60"
                            : "hover:bg-muted/30"
                        }`}
                      >
                        <div className="flex items-center gap-2 font-medium">
                          <input
                            type="radio"
                            name="pdf-export-mode"
                            checked={exportMode === opt.value}
                            onChange={() => {
                              if (locked) {
                                openSyncModal("flatten");
                                return;
                              }
                              exportModeUserSelectedRef.current = true;
                              setExportMode(opt.value);
                            }}
                          />
                          <span className="inline-flex items-center gap-1">
                            {locked && <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />}
                            <span>{opt.title}</span>
                          </span>
                        </div>
                        <p className="mt-0.5 pl-5 text-[11px] text-muted-foreground">{opt.desc}</p>
                      </label>
                    );
                  })}
                </div>

                {/* 单文件 Bates 编号配置 */}
                <div className="space-y-2 border-t pt-3 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={batesEnabled}
                      onChange={(e) => {
                        if (e.target.checked && !hasVerifiedVip) {
                          openSyncModal("bates");
                          return;
                        }
                        setBatesEnabled(e.target.checked);
                      }}
                    />
                    <span className="inline-flex items-center gap-1">
                      {!hasVerifiedVip && <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />}
                      <span>{t("bates.enable", "Add Bates numbering to every page")}</span>
                    </span>
                  </label>
                  {batesEnabled && (
                    <div className="grid min-w-0 grid-cols-2 gap-2 pt-1">
                      <label className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">{t("bates.prefix", "Prefix")}</span>
                        <input
                          className="field w-full min-w-0 px-2 py-1 font-mono text-xs"
                          value={batesPrefix}
                          onChange={(e) => setBatesPrefix(e.target.value)}
                          placeholder="EXH-"
                        />
                      </label>
                      <label className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">{t("bates.startNumber", "Start #")}</span>
                        <input
                          type="number"
                          min={0}
                          className="field w-full min-w-0 px-2 py-1 font-mono text-xs"
                          value={batesStart}
                          onChange={(e) => {
                            batesUserEditedRef.current = true;
                            setBatesStart(Math.max(0, Number.parseInt(e.target.value, 10) || 0));
                          }}
                        />
                      </label>
                      <label className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">{t("bates.digits", "Digits")}</span>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          className="field w-full min-w-0 px-2 py-1 font-mono text-xs"
                          value={batesDigits}
                          onChange={(e) => setBatesDigits(Math.max(1, Math.min(10, Number.parseInt(e.target.value, 10) || 4)))}
                        />
                      </label>
                      <label className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">{t("bates.position", "Position")}</span>
                        <select
                          className="field w-full min-w-0 px-1.5 py-1 text-xs"
                          value={batesPosition}
                          onChange={(e) => setBatesPosition(e.target.value as BatesPosition)}
                        >
                          <option value="bottomRight">{t("batch.posBottomRight")}</option>
                          <option value="bottomLeft">{t("batch.posBottomLeft")}</option>
                          <option value="topRight">{t("batch.posTopRight")}</option>
                          <option value="topLeft">{t("batch.posTopLeft")}</option>
                        </select>
                      </label>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* PDF画布区域 */}
          <div
            ref={containerRef}
            className="relative flex-1 overflow-auto bg-canvas p-3 sm:p-6"
          >
            <div className="flex min-w-full w-fit justify-center">
              <div className="relative border border-border bg-white">
                <canvas
                  ref={canvasRef}
                  className="block"
                />

                {/* 印章放置层 */}
                <div
                  id="pdf-drop-zone"
                  onClick={handleDropZoneClick}
                  className={`absolute inset-0 ${balloonMode ? "cursor-crosshair" : ""}`}
                >
                  {currentPagePlacements.map((placement) => {
                    const seal = placement.imageUrl
                      ? sealsById.get(placement.sealId)
                      : (resolvedPreviewSealsById.get(placement.sealId) ?? sealsById.get(placement.sealId));
                    if (!placement.imageUrl && !seal) return null;

                    return (
                      <DraggableSeal
                        key={placement.id}
                        seal={seal}
                        placement={placement}
                        isSelected={selectedPlacement === placement.id}
                        onSelect={setSelectedPlacement}
                        onPositionChange={handlePositionChange}
                        scale={scale}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </main>

        {/* 右侧控制面板 */}
        {selectedObj && (
          <aside className="max-h-[40vh] w-full shrink-0 overflow-y-auto border-t bg-card p-4 lg:max-h-none lg:w-64 lg:border-t-0 lg:border-l">
            <h3 className="eyebrow mb-4 border-b pb-2.5">{t("signerExtra.controls")}</h3>

            <div className="space-y-4">
              {(() => {
                const phys = selectedSealObj
                  ? formatSealPhysicalDimensions(selectedSealObj.config, language === "en")
                  : null;
                return phys ? (
                  <div className="flex items-center justify-between border-b pb-2.5 text-xs text-muted-foreground">
                    <span>1:1</span>
                    <span className="font-mono font-medium text-foreground">{phys}</span>
                  </div>
                ) : null;
              })()}

              {selectedCrossPageSeal ? (
                <p className="text-xs leading-relaxed text-muted-foreground">{t("crossPageSeal.description")}</p>
              ) : (
                <>
                  {/* AS9102 气泡编号特性备注 */}
                  {typeof selectedObj.balloonNumber === "number" && (
                    <div className="space-y-1.5 border-b pb-3">
                      <span className="eyebrow block">
                        {t("signerExtra.balloonCharNote", "Balloon #{num} Note").replace(
                          "{num}",
                          String(selectedObj.balloonNumber),
                        )}
                      </span>
                      <input
                        type="text"
                        value={selectedObj.balloonNote ?? ""}
                        placeholder={t("signerExtra.balloonNotePlaceholder", "e.g. Ø12.50 ±0.05 mm")}
                        onChange={(e) => {
                          const nextNote = e.target.value;
                          setPlacements((prev) =>
                            prev.map((p) =>
                              p.id === selectedObj.id ? { ...p, balloonNote: nextNote } : p,
                            ),
                          );
                        }}
                        className="field w-full px-2 py-1 text-xs"
                      />
                    </div>
                  )}

                  {/* 旋转 */}
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <label className="eyebrow block">{t("signerExtra.rotate")}</label>
                      <output className="font-mono text-[11px] text-muted-foreground">
                        {selectedObj.rotation}°
                      </output>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleRotate(selectedObj.id, -15)}
                        className="btn-secondary px-2 py-1.5 text-xs"
                      >
                        ↶ -15°
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRotate(selectedObj.id, 15)}
                        className="btn-secondary px-2 py-1.5 text-xs"
                      >
                        ↷ +15°
                      </button>
                    </div>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { deg: -4, key: "editorExtra.stampTiltLeft", testId: "pdf-signer-tilt-left" },
                          { deg: 0, key: "editorExtra.stampTiltStraight", testId: "pdf-signer-tilt-straight" },
                          { deg: 4, key: "editorExtra.stampTiltRight", testId: "pdf-signer-tilt-right" },
                        ] as const
                      ).map(({ deg, key, testId }) => {
                        const active = selectedObj.rotation === deg;
                        return (
                          <button
                            key={deg}
                            type="button"
                            data-testid={testId}
                            aria-pressed={active}
                            onClick={() => handleSetRotation(selectedObj.id, deg)}
                            className={`rounded border px-1.5 py-1 text-[11px] leading-tight transition-colors ${
                              active
                                ? "border-foreground bg-foreground text-background font-medium"
                                : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                            }`}
                          >
                            <span className="block truncate">{t(key)}</span>
                            <span className="block font-mono text-[10px] opacity-80">
                              {deg > 0 ? `+${deg}°` : `${deg}°`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 缩放 + 1:1 尺寸锁定 */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <label className="eyebrow">{t("signerExtra.scale")}</label>
                      <button
                        type="button"
                        onClick={() => handleToggleSizeLock(selectedObj.id)}
                        className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] transition-colors ${
                          selectedObj.sizeLocked
                            ? "border-foreground bg-foreground text-background"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {selectedObj.sizeLocked ? (
                          <><Lock className="h-2.5 w-2.5" /> {t("signerExtra.sizeLocked", "Locked")}</>
                        ) : (
                          <><Unlock className="h-2.5 w-2.5" /> {t("signerExtra.lockSize", "Lock 1:1")}</>
                        )}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        disabled={selectedObj.sizeLocked}
                        onClick={() => handleScale(selectedObj.id, 0.9)}
                        className="btn-secondary px-2 py-1.5 text-xs disabled:opacity-40"
                      >
                        {t("pdfSigner.zoomOut")}
                      </button>
                      <button
                        disabled={selectedObj.sizeLocked}
                        onClick={() => handleScale(selectedObj.id, 1.1)}
                        className="btn-secondary px-2 py-1.5 text-xs disabled:opacity-40"
                      >
                        {t("pdfSigner.zoomIn")}
                      </button>
                    </div>
                  </div>

                  {/* 精确 X/Y 物理坐标输入 */}
                  <div className="space-y-1.5 border-t pt-3">
                    <span className="eyebrow block">
                      {t("signerExtra.exactCoords", "Position")} ({unitLabel})
                    </span>
                    <div className="grid min-w-0 grid-cols-2 gap-2 text-xs">
                      <label className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">X ({unitLabel})</span>
                        <input
                          type="number"
                          step={useInches ? 0.1 : 1}
                          className="field w-full min-w-0 px-2 py-1 font-mono text-xs"
                          value={
                            coordXDraft ??
                            String(Number((selectedObj.position.x / unitPerPt).toFixed(useInches ? 2 : 1)))
                          }
                          onFocus={(e) => setCoordXDraft(e.target.value)}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setCoordXDraft(raw);
                            if (raw.trim() === "") return;
                            const val = Number(raw);
                            if (Number.isFinite(val)) {
                              handlePositionChange(selectedObj.id, {
                                x: val * unitPerPt,
                                y: selectedObj.position.y,
                              });
                            }
                          }}
                          onBlur={() => {
                            const raw = coordXDraft;
                            setCoordXDraft(null);
                            if (raw !== null && raw.trim() !== "") {
                              const val = Number(raw);
                              if (Number.isFinite(val)) {
                                handlePositionChange(selectedObj.id, {
                                  x: val * unitPerPt,
                                  y: selectedObj.position.y,
                                });
                              }
                            }
                          }}
                        />
                      </label>
                      <label className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">Y ({unitLabel})</span>
                        <input
                          type="number"
                          step={useInches ? 0.1 : 1}
                          className="field w-full min-w-0 px-2 py-1 font-mono text-xs"
                          value={
                            coordYDraft ??
                            String(Number((selectedObj.position.y / unitPerPt).toFixed(useInches ? 2 : 1)))
                          }
                          onFocus={(e) => setCoordYDraft(e.target.value)}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setCoordYDraft(raw);
                            if (raw.trim() === "") return;
                            const val = Number(raw);
                            if (Number.isFinite(val)) {
                              handlePositionChange(selectedObj.id, {
                                x: selectedObj.position.x,
                                y: val * unitPerPt,
                              });
                            }
                          }}
                          onBlur={() => {
                            const raw = coordYDraft;
                            setCoordYDraft(null);
                            if (raw !== null && raw.trim() !== "") {
                              const val = Number(raw);
                              if (Number.isFinite(val)) {
                                handlePositionChange(selectedObj.id, {
                                  x: selectedObj.position.x,
                                  y: val * unitPerPt,
                                });
                              }
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* 保存/应用固定坐标预设 */}
                  <div className="space-y-2 border-t pt-3">
                    <span className="eyebrow block">
                      {t("signerExtra.coordPresets", "Position presets")}
                    </span>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newPresetName}
                        onChange={(e) => setNewPresetName(e.target.value)}
                        placeholder={t("signerExtra.presetNamePlaceholder", "e.g. Titleblock BR")}
                        className="field min-w-0 flex-1 px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const computed = computeNearestCornerPreset(
                            selectedObj.position,
                            selectedObj.size,
                            pageSize,
                          );
                          const name =
                            newPresetName.trim() ||
                            `${computed.corner} (${computed.offsetXMm}×${computed.offsetYMm}mm)`;
                          addCoordinatePreset({
                            name,
                            ...computed,
                            widthMm: Number((selectedObj.size.width / MM_TO_PT).toFixed(1)),
                          });
                          setNewPresetName("");
                        }}
                        className="btn-secondary shrink-0 px-2 py-1 text-xs"
                      >
                        {t("sealEditor.save")}
                      </button>
                    </div>
                    {coordinatePresets.length > 0 && (
                      <div className="space-y-1">
                        {coordinatePresets.map((preset) => (
                          <div key={preset.id} className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                let nextSize = selectedObj.size;
                                if (
                                  !selectedObj.sizeLocked &&
                                  preset.widthMm &&
                                  preset.widthMm > 0 &&
                                  selectedObj.size.width > 0
                                ) {
                                  const ratio = selectedObj.size.height / selectedObj.size.width;
                                  const targetW = Math.min(pageSize.width * 0.9, Math.max(20, preset.widthMm * MM_TO_PT));
                                  const targetH = Math.min(pageSize.height * 0.9, targetW * ratio);
                                  nextSize = { width: targetH / ratio, height: targetH };
                                }
                                const pos = resolveCoordinatePresetPosition(
                                  preset,
                                  pageSize,
                                  nextSize,
                                );
                                const clamped = clampPlacementToPage(
                                  pos,
                                  nextSize,
                                  selectedObj.rotation,
                                  pageSize,
                                );
                                setPlacements((prev) =>
                                  prev.map((p) =>
                                    p.id === selectedObj.id
                                      ? { ...p, size: clamped.size, position: clamped.position }
                                      : p,
                                  ),
                                );
                                if (rememberLastPosition && selectedObj.sealId > 0 && !selectedObj.crossPageSealId) {
                                  setLastStampAnchor(
                                    String(selectedObj.sealId),
                                    computeNearestCornerPreset(clamped.position, clamped.size, pageSize),
                                  );
                                }
                              }}
                              className="min-w-0 flex-1 truncate rounded border px-2 py-1 text-left text-[11px] hover:bg-muted"
                              title={`${preset.corner}: ${preset.offsetXMm}mm, ${preset.offsetYMm}mm`}
                            >
                              {preset.name}
                            </button>
                            <button
                              type="button"
                              onClick={() => removeCoordinatePreset(preset.id)}
                              aria-label={t("common.delete")}
                              className="shrink-0 rounded border px-1.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 单文件一键应用到多页 */}
                  {totalPages > 1 && typeof selectedObj.balloonNumber !== "number" && (
                    <div className="space-y-2 border-t pt-3">
                      <span className="eyebrow flex items-center gap-1">
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        {t("signerExtra.applyToPages", "Apply to pages")}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={isApplyingPages}
                          onClick={() => void handleApplyPlacementToPages("all")}
                          className="btn-secondary min-w-0 flex-auto px-2 py-1 text-[11px] leading-tight disabled:opacity-40"
                        >
                          {t("batch.modeAll")}
                        </button>
                        <button
                          type="button"
                          disabled={isApplyingPages}
                          onClick={() => void handleApplyPlacementToPages("odd")}
                          className="btn-secondary min-w-0 flex-auto px-2 py-1 text-[11px] leading-tight disabled:opacity-40"
                        >
                          {t("batch.modeOdd", "Odd")}
                        </button>
                        <button
                          type="button"
                          disabled={isApplyingPages}
                          onClick={() => void handleApplyPlacementToPages("even")}
                          className="btn-secondary min-w-0 flex-auto px-2 py-1 text-[11px] leading-tight disabled:opacity-40"
                        >
                          {t("batch.modeEven", "Even")}
                        </button>
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={multiPageRange}
                          onChange={(e) => setMultiPageRange(e.target.value)}
                          placeholder="1-3, 5"
                          className="field min-w-0 flex-1 px-2 py-1 font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={isApplyingPages || !multiPageRange.trim()}
                          onClick={() => void handleApplyPlacementToPages("range")}
                          className="btn-secondary shrink-0 px-2 py-1 text-[11px] disabled:opacity-40"
                        >
                          {t("signerExtra.applyRange", "Apply")}
                        </button>
                      </div>
                      {applyPagesNotice && (
                        <p role="status" className="text-[11px] text-muted-foreground">
                          {applyPagesNotice}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}

              <div className="border-t pt-4">
                <button
                  onClick={() => handleDelete(selectedObj.id)}
                  className="btn-secondary w-full py-2 text-xs text-vermilion-ink"
                >
                  {t(selectedCrossPageSeal ? "crossPageSeal.remove" : "signerExtra.remove")}
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
      {successMessage !== null && (
        <ExportSuccessDialog
          open
          message={successMessage}
          onClose={closeSuccessDialog}
          locale={language}
        />
      )}
      {signatureModalOpen && (
        <SignaturePadModal
          open
          onClose={() => setSignatureModalOpen(false)}
          onConfirm={(sig) => handleAddSignature(sig, true)}
          locale={language}
        />
      )}
      <UnsavedChangesDialog
        open={pendingNav !== null}
        description={t(
          "unsaved.descriptionPdf",
          "You have unsaved stamp edits on this PDF. Save before leaving?",
        )}
        saving={isSaving}
        errorMessage={unsavedError}
        locale={language}
        onSaveAndLeave={handleUnsavedSaveAndLeave}
        onDiscardAndLeave={handleUnsavedDiscard}
        onCancel={() => {
          if (isSaving) return;
          setPendingNav(null);
          setUnsavedError(null);
        }}
      />
    </>
  );
}
