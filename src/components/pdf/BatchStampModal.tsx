"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useShallow } from "zustand/react/shallow";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Lock,
  Plus,
  ShieldCheck,
  Table2,
  Trash2,
  Upload,
  WifiOff,
  X,
} from "lucide-react";
import { SealPreview } from "@/components/seal-preview/SealPreview";
import { useI18n } from "@/hooks/useI18n";
import { PDFDocument } from "pdf-lib";
import {
  BatchCancelledError,
  DEFAULT_BATCH_RENAME_PATTERNS,
  MAX_BATCH_FILES,
  advanceSealSerial,
  batchStampPdfsToZip,
  batchStampSinglePdfFromCsvToZip,
  formatBatchOutputFilename,
  getCsvRowField,
  parseCsvTable,
  resolveCsvDistOutputFilename,
  resolveSealForBatchItem,
  type BatchFailedFile,
  type BatchFileOverride,
  type BatchPageMode,
  type BatchPositionPreset,
} from "@/lib/batch-pdf";
import {
  reconcileBatesReservation,
  reserveBatesRange,
  type BatesReservation,
} from "@/lib/bates-counter";
import {
  clearActiveBatchJob,
  saveActiveBatchJob,
} from "@/lib/batch-job-state";
import { detectPdfDigitalSignatures } from "@/lib/pdf";
import { MM_TO_PT } from "@/lib/seal";
import { SEAL_EDITOR_PATHS } from "@/lib/locale-paths";
import { formatFileSize } from "@/lib/pdf-storage";
import { readCsvFileText } from "@/utils/csv";
import { formatAlphaSerial, formatSerialCode } from "@/utils/date";
import { downloadBlob } from "@/utils/download";
import {
  useSettingStore,
  type BatchWorkflowProfile,
  type LanguageCode,
} from "@/store/useSettingStore";
import { useSealStore } from "@/store/useSealStore";
import { FREE_BATCH_LIMIT, type ProGateReason } from "@/lib/pro-entitlements";
import type { BatesPosition } from "@/types";

const WARN_PDF_BYTES = 50 * 1024 * 1024;
const HARD_MAX_PDF_BYTES = 150 * 1024 * 1024;

const RENAME_PRESETS = [
  { labelKey: "batch.defaultRenamePattern", fallback: "stamped-{filename}", isDefault: true },
  { label: "{date}_{filename}", value: "{date}_{filename}" },
  { label: "{serial}_{filename}", value: "{serial}_{filename}" },
  { label: "{bates_start}-{bates_end}_{filename}", value: "{bates_start}-{bates_end}_{filename}" },
  { label: "{status}_{filename}_{date}", value: "{status}_{filename}_{date}" },
  { label: "{index}_{filename}", value: "{index}_{filename}" },
] as const;

const SAMPLE_CSV_BY_LOCALE: Record<LanguageCode, string> = {
  en: `recipient,department,status,copy_id\nAlice Chen,Legal Audit,CONFIDENTIAL,COPY-01\nBob Miller,Board Review,CONFIDENTIAL,COPY-02\nCarol Davis,Finance,CONFIDENTIAL,COPY-03`,
  "zh-CN": `recipient,department,status,copy_id\n张明（北京总部）,法务审计部,机密文件,COPY-01\n李华（上海分公司）,财务中心,内部传阅,COPY-02\n王芳（深圳研发）,行政管理部,审核通过,COPY-03`,
  "zh-TW": `recipient,department,status,copy_id\n陳明華（台北總部）,財務稽核部,機密文件,COPY-01\n林志豪（香港分公司）,法務合規部,核實正本,COPY-02\n黃嘉欣（新竹廠區）,行政管理部,內部傳閱,COPY-03`,
  ko: `recipient,department,status,copy_id\n김민수 (서울 본사),법무감사팀,대외비,COPY-01\n이서연 (경영지원),재무회계팀,검토완료,COPY-02\n박지훈 (영업본부),총무팀,사내배포,COPY-03`,
  ja: `recipient,department,status,copy_id\n佐藤健一（東京本社）,法務監査部,社外秘,COPY-01\n鈴木花子（大阪支社）,経理部,確認済,COPY-02\n高橋誠（営業本部）,総務部,回覧用,COPY-03`,
  de: `recipient,department,status,copy_id\nAnna Weber (Berlin),Rechtsabteilung,VERTRAULICH,COPY-01\nLukas Müller (München),Buchhaltung,GEPRÜFT,COPY-02\nSophie Klein (Zürich),Geschäftsleitung,INTERN,COPY-03`,
  fr: `recipient,department,status,copy_id\nCamille Laurent (Paris),Direction juridique,CONFIDENTIEL,COPY-01\nLucas Moreau (Lyon),Comptabilité,APPROUVÉ,COPY-02\nChloé Bernard (Bruxelles),Administration,DIFFUSION INTERNE,COPY-03`,
};

interface BatchQueueItem {
  id: string;
  file: File;
  override: BatchFileOverride;
}

function getTableLabelOverride(
  overrides: Record<string, string> | undefined,
  label: string,
): string | undefined {
  if (!overrides) return undefined;
  if (label in overrides) return overrides[label];
  const target = label.trim().toLowerCase();
  for (const [k, v] of Object.entries(overrides)) {
    if (k.trim().toLowerCase() === target) return v;
  }
  return undefined;
}

interface BatchStampModalProps {
  open: boolean;
  onClose: () => void;
  locale?: LanguageCode;
}

export function BatchStampModal({ open, onClose, locale }: BatchStampModalProps) {
  const { t, language } = useI18n(locale);

  const { seals, loadSeals, updateSeal } = useSealStore(
    useShallow((s) => ({
      seals: s.seals,
      loadSeals: s.loadSeals,
      updateSeal: s.updateSeal,
    })),
  );
  const {
    defaultApprover,
    defaultDepartment,
    coordinatePresets,
    batesCounters,
    syncBatesCounters,
    batchWorkflows,
    addBatchWorkflow,
    removeBatchWorkflow,
  } = useSettingStore(
    useShallow((s) => ({
      defaultApprover: s.defaultApprover,
      defaultDepartment: s.defaultDepartment,
      coordinatePresets: s.coordinatePresets,
      batesCounters: s.batesCounters,
      syncBatesCounters: s.syncBatesCounters,
      batchWorkflows: s.batchWorkflows,
      addBatchWorkflow: s.addBatchWorkflow,
      removeBatchWorkflow: s.removeBatchWorkflow,
    })),
  );
  const openSyncModal = (_reason?: unknown) => {};
  const hasVerifiedVip = true;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const csvFileInputRef = useRef<HTMLInputElement>(null);
  const gridCsvInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const batesUserEditedRef = useRef(false);
  const knownStoredBatesRef = useRef<number | undefined>(undefined);
  const lastSizedSealIdRef = useRef<number | null>(null);
  const skipNextAutoSizeRef = useRef(false);

  // Batch mode: multi-file queue vs 1-PDF × CSV personalized distribution
  const [batchMode, setBatchMode] = useState<"multiPdf" | "csvDist">("multiPdf");
  const [queue, setQueue] = useState<BatchQueueItem[]>([]);
  const [previewRowIdx, setPreviewRowIdx] = useState<number>(0);
  const [csvText, setCsvText] = useState("");
  const [selectedSealId, setSelectedSealId] = useState<number | null>(null);
  const [pageMode, setPageMode] = useState<BatchPageMode>("last");
  const [pageRange, setPageRange] = useState("1-3");
  const [positionPreset, setPositionPreset] = useState<BatchPositionPreset>("bottomRight");
  const [selectedCoordPresetId, setSelectedCoordPresetId] = useState<string>("");
  const [sizeMode, setSizeMode] = useState<"fixed" | "percentWidth">("fixed");
  const [sealWidth, setSealWidth] = useState(120);
  const [sealWidthMmDraft, setSealWidthMmDraft] = useState(
    String(Number((120 / MM_TO_PT).toFixed(1))),
  );
  const sealWidthDraftFocusedRef = useRef(false);
  useEffect(() => {
    if (!sealWidthDraftFocusedRef.current) {
      setSealWidthMmDraft(String(Number((sealWidth / MM_TO_PT).toFixed(1))));
    }
  }, [sealWidth]);
  const [sealWidthPercent, setSealWidthPercent] = useState(22);
  const [margin, setMargin] = useState(40);
  const [opacity, setOpacity] = useState(1);
  const flattenUserToggledRef = useRef(false);
  const auditCsvUserToggledRef = useRef(false);
  const prevHasVerifiedVipRef = useRef(hasVerifiedVip);
  const [flatten, setFlatten] = useState(hasVerifiedVip);
  const [includeAuditCsv, setIncludeAuditCsv] = useState(hasVerifiedVip);
  useEffect(() => {
    const wasVip = prevHasVerifiedVipRef.current;
    prevHasVerifiedVipRef.current = hasVerifiedVip;
    if (hasVerifiedVip) {
      if (!flattenUserToggledRef.current) setFlatten(true);
      if (!auditCsvUserToggledRef.current) setIncludeAuditCsv(true);
    } else {
      if (wasVip) {
        flattenUserToggledRef.current = false;
        auditCsvUserToggledRef.current = false;
      }
      setFlatten(false);
      setIncludeAuditCsv(false);
      setBatesEnabled(false);
      setPageMode((prev) => (prev === "crossPage" ? "last" : prev));
      setBatchMode((prev) => (prev === "csvDist" ? "multiPdf" : prev));
    }
  }, [hasVerifiedVip]);
  const [customDateStr, setCustomDateStr] = useState("");
  const defaultRenamePattern = t("batch.defaultRenamePattern", "stamped-{filename}");
  const [renamePattern, setRenamePattern] = useState(defaultRenamePattern);
  const renamePatternEditedRef = useRef(false);
  useEffect(() => {
    if (!renamePatternEditedRef.current) {
      setRenamePattern(defaultRenamePattern);
    }
  }, [defaultRenamePattern]);
  const [workflowNameInput, setWorkflowNameInput] = useState("");
  const [isOffline, setIsOffline] = useState(false);

  // Bates 连续编号选项（跨会话记忆上次终止号）
  const [batesEnabled, setBatesEnabled] = useState(false);
  const [batesPrefix, setBatesPrefix] = useState("EXH-");
  const [batesStart, setBatesStart] = useState(1);
  const [batesDigits, setBatesDigits] = useState(4);
  const [batesPosition, setBatesPosition] = useState<BatesPosition>("bottomRight");
  const [batesResetPerFile, setBatesResetPerFile] = useState(false);

  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; name: string } | null>(
    null,
  );
  const [signedFileMap, setSignedFileMap] = useState<Record<string, boolean>>({});
  const [cancelledInfo, setCancelledInfo] = useState<{
    done: number;
    total: number;
    batesProtected: boolean;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gridImportWarning, setGridImportWarning] = useState<string | null>(null);
  const [resultInfo, setResultInfo] = useState<{
    processedCount: number;
    skippedCrossPage: string[];
    failedFiles: BatchFailedFile[];
    signedFiles?: string[];
    auditCsv: string;
    nextBatesNumber?: number;
  } | null>(null);

  // Abort any in-flight batch work if the modal unmounts
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  // Initialize modal state and reload seals when opened (isolated from session verification)
  useEffect(() => {
    if (!open) return;
    void loadSeals().catch(console.error);
    setErrorMsg(null);
    setGridImportWarning(null);
    setResultInfo(null);
  }, [open, loadSeals]);

  // Track browser online/offline transitions live while modal is open
  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const syncOnlineState = () => {
      setIsOffline(typeof navigator !== "undefined" ? !navigator.onLine : false);
    };
    syncOnlineState();
    window.addEventListener("online", syncOnlineState);
    window.addEventListener("offline", syncOnlineState);
    return () => {
      window.removeEventListener("online", syncOnlineState);
      window.removeEventListener("offline", syncOnlineState);
    };
  }, [open]);

  // Restore & live-sync saved Bates counter whenever prefix changes, another tab updates it, or modal opens (BUG-02)
  const savedNextBates = batesCounters[batesPrefix.trim() || "__default__"];
  useEffect(() => {
    if (!open) return;
    knownStoredBatesRef.current = savedNextBates;
    if (savedNextBates !== undefined && savedNextBates >= 0) {
      setBatesStart(savedNextBates);
      batesUserEditedRef.current = false;
    } else {
      setBatesStart(1);
      batesUserEditedRef.current = false;
    }
  }, [open, savedNextBates, batesPrefix]);

  // Warn before refreshing/closing browser mid-batch (BUG-19)
  useEffect(() => {
    if (!isProcessing) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [isProcessing]);

  useEffect(() => {
    if (seals.length > 0 && (selectedSealId === null || !seals.some((s) => s.id === selectedSealId))) {
      setSelectedSealId(seals[0].id ?? null);
    }
  }, [seals, selectedSealId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isProcessing) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isProcessing, onClose]);

  const parsedCsv = useMemo(() => parseCsvTable(csvText, MAX_BATCH_FILES), [csvText]);

  const appendFiles = useCallback(
    (fileList: FileList | null) => {
      if (isProcessing || !fileList || fileList.length === 0) return;
      setErrorMsg(null);
      setGridImportWarning(null);
      setResultInfo(null);
      let nextError: string | null = null;
      const next: File[] = [];
      for (const file of Array.from(fileList)) {
        if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
          nextError = t("pdfExtra.choosePdf");
          continue;
        }
        if (file.size > HARD_MAX_PDF_BYTES) {
          nextError = t("batch.fileTooLargeHard", "File exceeds 150 MB browser limit");
          continue;
        }
        next.push(file);
      }
      if (batchMode === "csvDist") {
        if (next[0]) {
          setQueue([{ id: crypto.randomUUID(), file: next[0], override: {} }]);
        }
      } else {
        const merged = [...queue];
        for (const f of next) {
          if (merged.length >= MAX_BATCH_FILES) {
            nextError = t("batch.tooManyFilesLimit", "Up to {max} PDFs per batch").replace(
              "{max}",
              String(MAX_BATCH_FILES),
            );
            break;
          }
          const dup = merged.some(
            (existing) => existing.file.name === f.name && existing.file.size === f.size,
          );
          if (!dup) {
            merged.push({ id: crypto.randomUUID(), file: f, override: {} });
          }
        }
        setQueue(merged);
      }
      if (nextError) {
        setErrorMsg(nextError);
      }
    },
    [batchMode, isProcessing, queue, t],
  );

  const removeFile = (index: number) => {
    if (isProcessing) return;
    const nextLength = Math.max(0, queue.length - 1);
    setQueue((prev) => prev.filter((_, i) => i !== index));
    setPreviewRowIdx((prevIdx) =>
      prevIdx >= nextLength ? Math.max(0, nextLength - 1) : prevIdx,
    );
  };

  const moveFile = (index: number, delta: -1 | 1) => {
    if (isProcessing) return;
    setQueue((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const updateRowOverride = (index: number, patch: Partial<BatchFileOverride>) => {
    if (isProcessing) return;
    setQueue((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, override: { ...item.override, ...patch } } : item,
      ),
    );
  };

  const updateRowTableCell = (fileIndex: number, rowIdx: number, value: string) => {
    if (isProcessing) return;
    const isStatusRow = /status|action/i.test(editableTableRows[rowIdx]?.label ?? "");
    setQueue((prev) =>
      prev.map((item, i) => {
        if (i !== fileIndex) return item;
        return {
          ...item,
          override: {
            ...item.override,
            ...(isStatusRow ? { status: value } : {}),
            tableOverrides: {
              ...(item.override.tableOverrides ?? {}),
              [rowIdx]: value,
            },
          },
        };
      }),
    );
  };

  const autoFillSerials = (mode: "alpha" | "numeric") => {
    if (isProcessing) return;
    const prefix = mode === "alpha" ? "EXH-" : "NO. ";
    setQueue((prev) =>
      prev.map((item, idx) => ({
        ...item,
        override: {
          ...item.override,
          serialLabel:
            mode === "alpha"
              ? `${prefix}${formatAlphaSerial(idx + 1)}`
              : formatSerialCode(prefix, idx + 1, 4, "numeric"),
        },
      })),
    );
  };

  // Scan queued PDFs asynchronously for existing cryptographic digital signatures (BUG-13)
  useEffect(() => {
    let cancelled = false;
    const unchecked = queue.filter((item) => !(item.id in signedFileMap));
    if (unchecked.length === 0) return;
    void Promise.all(
      unchecked.map(async (item) => {
        try {
          const buf = await item.file.arrayBuffer();
          const hasSig = await detectPdfDigitalSignatures(buf);
          return [item.id, hasSig] as const;
        } catch {
          return [item.id, false] as const;
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      setSignedFileMap((prev) => {
        const next = { ...prev };
        for (const [id, hasSig] of results) {
          next[id] = hasSig;
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [queue, signedFileMap]);

  const signedQueueFiles = useMemo(
    () => queue.filter((item) => signedFileMap[item.id]).map((item) => item.file.name),
    [queue, signedFileMap],
  );

  const selectedSeal = seals.find((s) => s.id === selectedSealId) ?? seals[0] ?? null;

  // Preserve the selected stamp's 1:1 physical width (e.g. 12mm JP Hanko -> 34.02pt) by default (BUG-07)
  useEffect(() => {
    const id = selectedSeal?.id ?? null;
    if (!selectedSeal || id === lastSizedSealIdRef.current) return;
    const prevId = lastSizedSealIdRef.current;
    lastSizedSealIdRef.current = id;
    if (prevId !== null) {
      setQueue((prev) =>
        prev.map((item) =>
          item.override.tableOverrides
            ? { ...item, override: { ...item.override, tableOverrides: undefined } }
            : item,
        ),
      );
    }
    const locked = Boolean(selectedSeal.config.lockPhysicalSize);
    if (skipNextAutoSizeRef.current && !locked) {
      skipNextAutoSizeRef.current = false;
      return;
    }
    skipNextAutoSizeRef.current = false;
    const physMm = selectedSeal.config.physicalWidthMm;
    if (physMm && physMm > 0) {
      const nativePt = Math.max(14, Math.min(284, Number((physMm * MM_TO_PT).toFixed(2))));
      setSealWidth(nativePt);
      if (locked) setSizeMode("fixed");
    } else {
      setSealWidth(120);
    }
  }, [selectedSeal]);

  const handleImportGridCsv = async (file: File) => {
    if (isProcessing) return;
    setGridImportWarning(null);
    setErrorMsg(null);
    try {
      const text = await readCsvFileText(file, language);
      const table = parseCsvTable(text, MAX_BATCH_FILES);
      if (table.rows.length === 0) return;

      const filenameHeader = table.headers.find((h) => {
        const lower = h.trim().toLowerCase();
        return lower === "filename" || lower === "file";
      });

      const rowByFilename = new Map<string, Record<string, string>>();
      if (filenameHeader) {
        for (const row of table.rows) {
          const key = (row[filenameHeader] ?? "").trim().toLowerCase();
          if (key && !rowByFilename.has(key)) {
            rowByFilename.set(key, row);
          }
        }
      }

      const sealTableRows = selectedSeal?.config.tableRows ?? [];
      let unmatchedCount = 0;

      const updatedQueue = queue.map((item, idx) => {
        const csvRow = filenameHeader
          ? rowByFilename.get(item.file.name.trim().toLowerCase())
          : table.rows[idx];
        if (!csvRow) {
          if (filenameHeader) unmatchedCount += 1;
          return item;
        }

        const csvKeysLower = new Set(
          Object.keys(csvRow).map((k) => k.trim().toLowerCase()),
        );
        const csvSerial = getCsvRowField(csvRow, ["serial", "exhibit"]);
        const csvStatus = getCsvRowField(csvRow, ["status"]);
        const csvOutputFilename = getCsvRowField(csvRow, ["output_filename", "output"]);

        // Clear any stale manual tableOverrides for rows covered by imported CSV columns
        let nextTableOverrides = item.override.tableOverrides
          ? { ...item.override.tableOverrides }
          : undefined;
        if (nextTableOverrides && sealTableRows.length > 0) {
          sealTableRows.forEach((rowDef, rIdx) => {
            const labelLower = rowDef.label.trim().toLowerCase();
            if (
              csvKeysLower.has(labelLower) ||
              (csvStatus !== undefined && /status|action/i.test(rowDef.label))
            ) {
              delete nextTableOverrides![rIdx];
            }
          });
          if (Object.keys(nextTableOverrides).length === 0) {
            nextTableOverrides = undefined;
          }
        }

        return {
          ...item,
          override: {
            ...item.override,
            tableOverrides: nextTableOverrides,
            tableLabelOverrides: { ...(item.override.tableLabelOverrides ?? {}), ...csvRow },
            customVars: { ...(item.override.customVars ?? {}), ...csvRow },
            serialLabel: csvSerial ?? item.override.serialLabel,
            status: csvStatus ?? item.override.status,
            customFilename: csvOutputFilename ?? item.override.customFilename,
          },
        };
      });

      setQueue(updatedQueue);

      const warnings: string[] = [];
      if (filenameHeader && unmatchedCount > 0) {
        warnings.push(
          t(
            "batch.csvGridUnmatched",
            "{unmatched} of {total} queued files did not match a filename in the CSV and were left unchanged.",
          )
            .replace("{unmatched}", String(unmatchedCount))
            .replace("{total}", String(queue.length)),
        );
      }
      if (table.exceededLimit) {
        warnings.push(
          t("batch.limitExceeded", "Maximum 200 PDFs or CSV rows per batch"),
        );
      }
      if (warnings.length > 0) {
        setGridImportWarning(warnings.join(" "));
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t("batch.csvImportFailed", "Failed to read CSV file"),
      );
    }
  };
  const activeCoordPreset = coordinatePresets.find((p) => p.id === selectedCoordPresetId);
  const editableTableRows = useMemo(
    () => (selectedSeal?.config.tableRows ?? []).slice(0, 4),
    [selectedSeal],
  );

  const effectiveForceDate = useMemo(() => {
    if (!customDateStr) return undefined;
    const [y, m, d] = customDateStr.split("-").map(Number);
    if (!y || !m || !d) return undefined;
    return new Date(y, m - 1, d);
  }, [customDateStr]);

  const effectiveItemCount = batchMode === "csvDist" ? parsedCsv.rows.length : queue.length;
  const requiresVipForBatch = !hasVerifiedVip && effectiveItemCount > FREE_BATCH_LIMIT;
  const requiresVipForCrossPage = !hasVerifiedVip && pageMode === "crossPage";
  const requiresVipForCsvBatch = !hasVerifiedVip && batchMode === "csvDist";
  const requiresVipForFlatten = !hasVerifiedVip && flatten;
  const requiresVipForAuditCsv = !hasVerifiedVip && includeAuditCsv;
  const requiresVipForBates = !hasVerifiedVip && batesEnabled;
  const batchVipReason: ProGateReason | null = requiresVipForCsvBatch
    ? "csvBatch"
    : requiresVipForCrossPage
      ? "crossPageSeal"
      : requiresVipForBates
        ? "bates"
        : requiresVipForFlatten
          ? "flatten"
          : requiresVipForAuditCsv
            ? "auditCsv"
            : requiresVipForBatch
              ? "batchLimit"
              : null;
  const requiresVip = batchVipReason !== null;
  const largeFileWarnings = useMemo(
    () => queue.filter((q) => q.file.size > WARN_PDF_BYTES).map((q) => q.file.name),
    [queue],
  );

  // Live stamp preview for currently inspected row
  const livePreview = useMemo(() => {
    if (!selectedSeal) return null;
    const now = effectiveForceDate ?? new Date();
    const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const safeIdx = Math.max(0, Math.min(previewRowIdx, Math.max(0, effectiveItemCount - 1)));
    let filename = t("batch.samplePdfName", "sample.pdf");
    let override: BatchFileOverride | undefined;
    let csvRowData: Record<string, string> | undefined;

    if (batchMode === "csvDist") {
      filename = queue[0]?.file.name ?? t("batch.confidentialPdfName", "confidential.pdf");
      csvRowData = parsedCsv.rows[safeIdx];
      if (csvRowData) {
        override = {
          tableLabelOverrides: csvRowData,
          customVars: csvRowData,
          serialLabel: getCsvRowField(csvRowData, ["serial", "exhibit"]),
          status: getCsvRowField(csvRowData, ["status"]),
          customFilename: getCsvRowField(csvRowData, ["output_filename", "output"]),
        };
      }
    } else {
      const item = queue[safeIdx];
      if (item) {
        filename = item.file.name;
        override = item.override;
      }
    }

    const resolved = resolveSealForBatchItem(
      selectedSeal,
      safeIdx,
      now,
      {
        locale: language,
        approver: defaultApprover,
        department: defaultDepartment,
        forceDate: effectiveForceDate,
      },
      filename,
      override,
    );
    const batesStartPreview = batesEnabled
      ? `${batesPrefix}${String(batesStart).padStart(batesDigits, "0")}`
      : undefined;
    const outName =
      batchMode === "csvDist"
        ? resolveCsvDistOutputFilename(renamePattern, {
            filename,
            date: dateStamp,
            index: safeIdx + 1,
            rowData: csvRowData,
            batesStart: batesStartPreview,
            batesEnd: batesStartPreview,
            serial: resolved.serialLabel,
            status: resolved.statusLabel,
          })
        : formatBatchOutputFilename(
            override?.customFilename?.trim() ||
              (override?.customVars
                ? getCsvRowField(override.customVars, ["output_filename", "output"])
                : undefined) ||
              renamePattern,
            {
              filename,
              date: dateStamp,
              index: safeIdx + 1,
              batesStart: batesStartPreview,
              batesEnd: batesStartPreview,
              serial: resolved.serialLabel,
              status: resolved.statusLabel,
              customVars: override?.customVars,
            },
          );
    return { seal: resolved.resolvedSeal, outName, rowIndex: safeIdx };
  }, [
    batesDigits,
    batesEnabled,
    batesPrefix,
    batesStart,
    batchMode,
    defaultApprover,
    defaultDepartment,
    effectiveForceDate,
    effectiveItemCount,
    language,
    parsedCsv.rows,
    previewRowIdx,
    queue,
    renamePattern,
    selectedSeal,
    t,
  ]);

  const applyWorkflowProfile = (wf: BatchWorkflowProfile) => {
    if (isProcessing) return;
    setPageMode(batchMode === "csvDist" && wf.pageMode === "crossPage" ? "all" : wf.pageMode);
    if (wf.pageRange) setPageRange(wf.pageRange);
    setPositionPreset(wf.positionPreset);
    const presetStillExists = Boolean(
      wf.coordinatePresetId && coordinatePresets.some((p) => p.id === wf.coordinatePresetId),
    );
    setSelectedCoordPresetId(presetStillExists ? wf.coordinatePresetId! : "");
    const locked = Boolean(selectedSeal?.config.lockPhysicalSize && selectedSeal.config.physicalWidthMm);
    if (locked) {
      setSizeMode("fixed");
      setSealWidth(
        Math.max(14, Math.min(284, Number((selectedSeal!.config.physicalWidthMm! * MM_TO_PT).toFixed(2)))),
      );
    } else {
      skipNextAutoSizeRef.current = true;
      setSizeMode(wf.sizeMode);
      setSealWidth(wf.sealWidth);
    }
    if (wf.sealWidthPercent) setSealWidthPercent(wf.sealWidthPercent);
    setMargin(wf.margin);
    setOpacity(wf.opacity);
    setFlatten(wf.flatten);
    renamePatternEditedRef.current = Boolean(
      wf.renamePattern && !DEFAULT_BATCH_RENAME_PATTERNS.has(wf.renamePattern.trim()),
    );
    setRenamePattern(wf.renamePattern);
    setBatesEnabled(wf.batesEnabled);
    setBatesPrefix(wf.batesPrefix);
    setBatesDigits(wf.batesDigits);
    setBatesPosition(wf.batesPosition);
    setBatesResetPerFile(Boolean(wf.batesResetPerFile));
    setIncludeAuditCsv(wf.includeAuditCsv !== false);
  };

  const handleSaveWorkflow = () => {
    if (isProcessing) return;
    const name = workflowNameInput.trim() || `${selectedSeal?.name ?? "Batch"} (${pageMode})`;
    addBatchWorkflow({
      name,
      pageMode,
      pageRange,
      positionPreset,
      coordinatePresetId: selectedCoordPresetId || undefined,
      sizeMode,
      sealWidth,
      sealWidthPercent,
      margin,
      opacity,
      flatten,
      renamePattern,
      batesEnabled,
      batesPrefix,
      batesDigits,
      batesPosition,
      batesResetPerFile,
      includeAuditCsv,
    });
    setWorkflowNameInput("");
  };

  const handleCancel = () => {
    if (isCancelling) return;
    setIsCancelling(true);
    abortRef.current?.abort();
  };

  const handleRun = async () => {
    if (
      (batchMode === "csvDist" && parsedCsv.exceededLimit) ||
      effectiveItemCount > MAX_BATCH_FILES
    ) {
      setErrorMsg(t("batch.limitExceeded", "Maximum 200 PDFs or CSV rows per batch"));
      return;
    }
    if (requiresVip && batchVipReason) {
      openSyncModal(batchVipReason);
      return;
    }
    if (!selectedSeal || queue.length === 0) return;
    if (batchMode === "csvDist" && parsedCsv.rows.length === 0) {
      setErrorMsg(t("batch.csvRequired", "Please enter or import at least one CSV row"));
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const totalTasks = batchMode === "csvDist" ? parsedCsv.rows.length : queue.length;

    setIsProcessing(true);
    setIsCancelling(false);
    setErrorMsg(null);
    setCancelledInfo(null);
    setResultInfo(null);
    setProgress({
      done: 0,
      total: totalTasks,
      name: queue[0]?.file.name ?? "",
    });

    let batesReservation: BatesReservation | null = null;
    try {
      // Reserve non-overlapping Bates range atomically across tabs BEFORE stamping begins (BUG-02).
      let effectiveBatesStart = Math.max(0, batesStart);
      if (batesEnabled && !batesResetPerFile) {
        let estimatedPages = 0;
        if (batchMode === "csvDist") {
          try {
            const doc = await PDFDocument.load(await queue[0].file.arrayBuffer(), {
              updateMetadata: false,
            });
            estimatedPages = doc.getPageCount() * parsedCsv.rows.length;
          } catch {
            estimatedPages = parsedCsv.rows.length;
          }
        } else {
          for (const item of queue) {
            try {
              const doc = await PDFDocument.load(await item.file.arrayBuffer(), {
                updateMetadata: false,
              });
              estimatedPages += doc.getPageCount();
            } catch {
              // Unreadable files won't consume Bates numbers; reconcile handles exact count.
            }
          }
        }
        batesReservation = await reserveBatesRange({
          prefix: batesPrefix,
          requestedStart: Math.max(0, batesStart),
          count: Math.max(1, estimatedPages),
          knownStoredNext: knownStoredBatesRef.current,
          explicitOverride: batesUserEditedRef.current,
        });
        effectiveBatesStart = batesReservation.startNumber;
      }

      const fileNamesSummary = queue.slice(0, 5).map((q) => q.file.name);
      saveActiveBatchJob({
        mode: batchMode,
        done: 0,
        total: totalTasks,
        fileNames: fileNamesSummary,
        batesEnabled: batesEnabled && !batesResetPerFile,
        batesReservation: batesReservation ?? undefined,
        startedAt: Date.now(),
      });

      // Priority: physical size lock > coordinate preset size > manual size > default size
      const isPhysicalLocked = Boolean(
        selectedSeal.config.lockPhysicalSize &&
        selectedSeal.config.physicalWidthMm &&
        selectedSeal.config.physicalWidthMm > 0,
      );
      const effectiveSizeMode = isPhysicalLocked ? "fixed" : sizeMode;
      const effectiveSealWidth = isPhysicalLocked
        ? Number((selectedSeal.config.physicalWidthMm! * MM_TO_PT).toFixed(2))
        : sizeMode === "fixed" && activeCoordPreset?.widthMm && activeCoordPreset.widthMm > 0
          ? Number((activeCoordPreset.widthMm * MM_TO_PT).toFixed(2))
          : sealWidth;

      const effectiveIncludeAuditCsv = hasVerifiedVip && includeAuditCsv;
      const batchOptions = {
        pageMode,
        pageRange: pageMode === "range" ? pageRange : undefined,
        positionPreset,
        coordinateOverride: activeCoordPreset
          ? {
              corner: activeCoordPreset.corner,
              offsetXMm: activeCoordPreset.offsetXMm,
              offsetYMm: activeCoordPreset.offsetYMm,
            }
          : undefined,
        sizeMode: effectiveSizeMode,
        sealWidth: effectiveSealWidth,
        sealWidthPercent,
        margin,
        rotation: 0,
        opacity,
        flatten,
        renamePattern,
        locale: language,
        approver: defaultApprover,
        department: defaultDepartment,
        forceDate: effectiveForceDate,
        includeAuditCsv: effectiveIncludeAuditCsv,
        fileOverrides: queue.map((q) => q.override),
        bates: batesEnabled
          ? {
              enabled: true,
              prefix: batesPrefix,
              startNumber: effectiveBatesStart,
              digits: Math.max(1, Math.min(10, batesDigits)),
              position: batesPosition,
              resetPerFile: batesResetPerFile,
            }
          : undefined,
      };

      const onStepProgress = (done: number, total: number, currentName: string) => {
        setProgress({ done, total, name: currentName });
        saveActiveBatchJob({
          mode: batchMode,
          done,
          total,
          fileNames: fileNamesSummary,
          batesEnabled: batesEnabled && !batesResetPerFile,
          batesReservation: batesReservation ?? undefined,
          startedAt: Date.now(),
        });
      };

      const result =
        batchMode === "csvDist"
          ? await batchStampSinglePdfFromCsvToZip(
              queue[0].file,
              parsedCsv.rows,
              selectedSeal,
              batchOptions,
              onStepProgress,
              controller.signal,
            )
          : await batchStampPdfsToZip(
              queue.map((q) => q.file),
              selectedSeal,
              batchOptions,
              onStepProgress,
              controller.signal,
            );

      // Reconcile reserved Bates range & persist cross-session counter (BUG-02)
      let finalNextBates = result.nextBatesNumber;
      if (batesReservation) {
        const usedPages =
          result.nextBatesNumber !== undefined
            ? Math.max(0, result.nextBatesNumber - batesReservation.startNumber)
            : 0;
        finalNextBates = await reconcileBatesReservation(batesReservation, usedPages);
        syncBatesCounters();
        knownStoredBatesRef.current = finalNextBates;
        batesUserEditedRef.current = false;
        setBatesStart(finalNextBates);
        batesReservation = null;
      } else if (result.nextBatesNumber !== undefined) {
        syncBatesCounters();
        setBatesStart(result.nextBatesNumber);
      }

      if (
        result.nextSerialNumber !== undefined &&
        result.processedCount > 0 &&
        selectedSeal.id !== undefined &&
        selectedSeal.config.autoIncrementSerial
      ) {
        const advanced = advanceSealSerial(selectedSeal, result.processedCount);
        void updateSeal(selectedSeal.id, {
          config: {
            ...selectedSeal.config,
            serialNumber: advanced.config.serialNumber,
            code: advanced.config.code,
          },
        }).catch(console.error);
      }

      clearActiveBatchJob();

      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`;
      const zipPrefixMap: Record<LanguageCode, string> = {
        "zh-CN": "批量盖章",
        "zh-TW": "批次蓋章",
        ja: "一括押印",
        ko: "일괄날인",
        de: "gestempelt",
        fr: "tamponnes",
        en: "stamped-pdfs",
      };
      const zipPrefix = zipPrefixMap[language] ?? "stamped-pdfs";
      downloadBlob(
        result.zipBlob,
        `${zipPrefix}-${stamp}.zip`,
      );

      setResultInfo({
        processedCount: result.processedCount,
        skippedCrossPage: result.skippedCrossPage,
        failedFiles: result.failedFiles,
        signedFiles: result.signedFiles,
        auditCsv: effectiveIncludeAuditCsv ? result.auditCsv : "",
        nextBatesNumber: finalNextBates,
      });
    } catch (err) {
      clearActiveBatchJob();
      if (batesReservation) {
        const restored = await reconcileBatesReservation(batesReservation, 0).catch(
          () => batesReservation!.startNumber,
        );
        knownStoredBatesRef.current = restored;
        setBatesStart(restored);
        batesReservation = null;
      }
      if (err instanceof Error && err.name === "AbortError") {
        const doneCount =
          err instanceof BatchCancelledError ? err.completedCount : (progress?.done ?? 0);
        const totalCount =
          err instanceof BatchCancelledError ? err.totalCount : totalTasks;
        setCancelledInfo({
          done: doneCount,
          total: totalCount,
          batesProtected: batesEnabled && !batesResetPerFile,
        });
      } else {
        setErrorMsg(err instanceof Error ? err.message : t("batch.failed"));
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsCancelling(false);
      setIsProcessing(false);
    }
  };

  if (!open) return null;

  const pageModes: { value: BatchPageMode; label: string }[] = [
    { value: "last", label: t("batch.modeLast") },
    { value: "first", label: t("batch.modeFirst") },
    { value: "all", label: t("batch.modeAll") },
    { value: "odd", label: t("batch.modeOdd", "Odd pages") },
    { value: "even", label: t("batch.modeEven", "Even pages") },
    { value: "range", label: t("batch.modeRange", "Custom range") },
    ...(batchMode === "multiPdf"
      ? [{ value: "crossPage" as const, label: t("batch.modeCrossPage") }]
      : []),
  ];

  const presets: { value: BatchPositionPreset; label: string }[] = [
    { value: "bottomRight", label: t("batch.posBottomRight") },
    { value: "bottomLeft", label: t("batch.posBottomLeft") },
    { value: "topRight", label: t("batch.posTopRight") },
    { value: "topLeft", label: t("batch.posTopLeft") },
    { value: "center", label: t("batch.posCenter") },
  ];

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={() => {
        if (!isProcessing) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="batch-stamp-title"
        className="modal-panel relative flex max-h-[92vh] w-full max-w-4xl flex-col text-foreground"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 头部 */}
        <div className="flex items-center justify-between gap-2 border-b px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border bg-muted text-foreground">
              <Table2 className="h-4 w-4" strokeWidth={1.6} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="batch-stamp-title" className="font-seal-heading text-lg font-semibold">
                  {t("batch.title")}
                </h2>
                <span className="rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  {hasVerifiedVip
                    ? t("batch.quotaBadgePro", "PRO · {max} PDFs").replace("{max}", String(MAX_BATCH_FILES))
                    : t("batch.quotaBadgeFree", "FREE ≤ {free} · PRO {max}")
                        .replace("{free}", String(FREE_BATCH_LIMIT))
                        .replace("{max}", String(MAX_BATCH_FILES))}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{t("batch.subtitle")}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            aria-label={t("common.close")}
            onClick={onClose}
            className="btn-ghost shrink-0 p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 主体内容 */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4 pb-8">
          {/* 工作流场景预设 + 模式切换 */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b pb-3.5">
            <div className="flex w-full flex-wrap rounded-[6px] border bg-muted/40 p-0.5 text-xs sm:inline-flex sm:w-auto">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => {
                  setBatchMode("multiPdf");
                  setGridImportWarning(null);
                }}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] px-3 py-1.5 font-medium transition-colors disabled:opacity-50 sm:flex-none ${
                  batchMode === "multiPdf"
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Table2 className="h-3.5 w-3.5 shrink-0" />
                {t("batch.modeMultiPdf", "Multi-PDF Queue & Grid")}
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => {
                  if (!hasVerifiedVip) {
                    openSyncModal("csvBatch");
                    return;
                  }
                  setBatchMode("csvDist");
                  setGridImportWarning(null);
                  if (pageMode === "crossPage") setPageMode("all");
                  if (queue.length > 1) setQueue((prev) => prev.slice(0, 1));
                }}
                className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] px-3 py-1.5 font-medium transition-colors disabled:opacity-50 sm:flex-none ${
                  batchMode === "csvDist"
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {!hasVerifiedVip ? (
                  <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />
                )}
                {t("batch.modeCsvDist", "1 PDF × CSV Distribution")}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <Bookmark className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <input
                type="text"
                disabled={isProcessing}
                value={workflowNameInput}
                onChange={(e) => setWorkflowNameInput(e.target.value)}
                placeholder={t("batch.workflowNamePlaceholder", "Save workflow profile...")}
                className="field min-w-0 flex-1 px-2 py-1 text-xs sm:w-52 sm:flex-none"
              />
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleSaveWorkflow}
                className="btn-secondary shrink-0 px-2.5 py-1 text-xs"
              >
                {t("sealEditor.save")}
              </button>
            </div>
          </div>

          {batchWorkflows.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="eyebrow mr-1 text-[10px]">
                {t("batch.savedWorkflows", "Workflows")}:
              </span>
              {batchWorkflows.map((wf) => (
                <span
                  key={wf.id}
                  className="inline-flex items-center gap-1 rounded-[4px] border bg-muted/40 px-2 py-0.5 text-[11px]"
                >
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => applyWorkflowProfile(wf)}
                    className="font-medium hover:underline disabled:opacity-50"
                  >
                    {wf.name}
                  </button>
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => removeBatchWorkflow(wf.id)}
                    aria-label={t("common.delete")}
                    className="text-muted-foreground hover:text-foreground disabled:opacity-50"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* 1. 选择 PDF + 差异化表格 / CSV 分布 */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="eyebrow">
                {batchMode === "csvDist"
                  ? t("batch.selectBasePdf", "1. Base Confidential PDF (1 file)")
                  : `${t("batch.selectFiles")} (${queue.length}/${MAX_BATCH_FILES})`}
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {batchMode === "multiPdf" && queue.length > 0 && (
                  <>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => autoFillSerials("alpha")}
                      className="rounded border px-2 py-0.5 font-mono text-[11px] hover:bg-muted"
                    >
                      EXH-A, B, C…
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => autoFillSerials("numeric")}
                      className="rounded border px-2 py-0.5 font-mono text-[11px] hover:bg-muted"
                    >
                      NO. 0001…
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => gridCsvInputRef.current?.click()}
                      className="rounded border px-2 py-0.5 text-[11px] hover:bg-muted"
                    >
                      {t("batch.importCsvToGrid", "Import CSV columns")}
                    </button>
                    <input
                      ref={gridCsvInputRef}
                      type="file"
                      disabled={isProcessing}
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) void handleImportGridCsv(f);
                      }}
                    />
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => {
                        setQueue([]);
                        setGridImportWarning(null);
                      }}
                      className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
                    >
                      {t("batch.clearFiles")}
                    </button>
                  </>
                )}
              </div>
            </div>

            <div
              aria-disabled={isProcessing}
              onDragEnter={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!isProcessing) setIsDragging(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!isProcessing) setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.stopPropagation();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(false);
                if (!isProcessing) appendFiles(e.dataTransfer.files);
              }}
              onClick={() => {
                if (!isProcessing) fileInputRef.current?.click();
              }}
              className={`rounded-[8px] border border-dashed px-4 py-3 text-center transition-colors ${
                isProcessing
                  ? "cursor-not-allowed border-border-strong opacity-60"
                  : isDragging
                    ? "cursor-pointer border-foreground bg-muted/60"
                    : "cursor-pointer border-border-strong hover:border-foreground hover:bg-muted/40"
              }`}
            >
              <Upload className="mx-auto h-5 w-5 text-foreground" strokeWidth={1.6} />
              <p className="mt-1.5 break-words [overflow-wrap:anywhere] text-sm font-medium">
                {batchMode === "csvDist" && queue[0]
                  ? `${queue[0].file.name} (${formatFileSize(queue[0].file.size, language)})`
                  : t("batch.dropHint")}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{t("batch.dropSubHint")}</p>
              <input
                ref={fileInputRef}
                type="file"
                disabled={isProcessing}
                multiple={batchMode === "multiPdf"}
                accept="application/pdf"
                className="hidden"
                onChange={(e) => {
                  appendFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            {gridImportWarning && (
              <div className="flex items-start gap-2 rounded-[6px] border border-border-strong bg-muted px-3 py-2 text-xs text-foreground">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{gridImportWarning}</span>
              </div>
            )}

            {signedQueueFiles.length > 0 && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[6px] border border-border-strong bg-muted px-3 py-2 text-xs text-foreground"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <div className="space-y-0.5">
                  <p className="font-medium">
                    {t(
                      "batch.digitalSigWarnTitle",
                      "Digitally signed PDF detected ({count})",
                    ).replace("{count}", String(signedQueueFiles.length))}
                    {": "}
                    {signedQueueFiles.slice(0, 3).join(", ")}
                    {signedQueueFiles.length > 3 ? ` (+${signedQueueFiles.length - 3})` : ""}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {t(
                      "signerExtra.digitalSigWarnDesc",
                      "This PDF contains a cryptographic digital signature. Adding visual stamps and saving will invalidate the original signature.",
                    )}
                  </p>
                </div>
              </div>
            )}

            {largeFileWarnings.length > 0 && (
              <div className="flex items-start gap-2 rounded-[6px] border border-border-strong bg-muted px-3 py-2 text-xs text-foreground">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {t(
                    "batch.largeFileWarn",
                    "Large PDF (>50 MB) detected ({files}). Browser memory may peak on giant CAD drawing sets; process in smaller chunks if needed.",
                  ).replace("{files}", largeFileWarnings.slice(0, 3).join(", "))}
                </span>
              </div>
            )}

            {/* Multi-PDF Spreadsheet Table */}
            {batchMode === "multiPdf" && queue.length > 0 && (
              <div className="max-h-56 overflow-auto rounded-[8px] border bg-background">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-10 border-b bg-muted/90 text-[10px] uppercase tracking-wider text-muted-foreground backdrop-blur">
                    <tr>
                      <th className="px-2 py-1.5">#</th>
                      <th className="px-2 py-1.5">{t("batch.colFile", "File")}</th>
                      <th className="px-2 py-1.5">{t("batch.colSerial", "Serial / Exhibit")}</th>
                      {editableTableRows.map((r, ri) => (
                        <th key={ri} className="px-2 py-1.5">
                          {r.label}
                        </th>
                      ))}
                      <th className="px-2 py-1.5 text-right">{t("batch.colActions", "Actions")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {queue.map((item, idx) => {
                      const isPreviewing = previewRowIdx === idx;
                      return (
                        <tr
                          key={item.id}
                          className={isPreviewing ? "bg-muted/50" : "hover:bg-muted/20"}
                        >
                          <td className="px-2 py-1.5 font-mono text-muted-foreground">
                            {idx + 1}
                          </td>
                          <td className="max-w-[160px] px-2 py-1.5">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />
                              <span className="min-w-0 truncate font-medium" title={item.file.name}>
                                {item.file.name}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono text-[10px] text-muted-foreground">
                                {formatFileSize(item.file.size, language)}
                              </span>
                              {signedFileMap[item.id] && (
                                <span
                                  title={t("signerExtra.digitalSigWarnDesc")}
                                  className="inline-flex items-center gap-0.5 rounded-[4px] border border-border-strong bg-muted px-1 py-0.25 text-[9px] font-medium text-foreground"
                                >
                                  <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                                  {t("signerExtra.digitalSigWarn", "Signed PDF")}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-1.5 py-1">
                            <input
                              type="text"
                              disabled={isProcessing}
                              value={item.override.serialLabel ?? ""}
                              placeholder={selectedSeal?.config.autoIncrementSerial ? t("batch.serialAuto", "Auto") : "EXH-A"}
                              onChange={(e) =>
                                updateRowOverride(idx, { serialLabel: e.target.value })
                              }
                              className="field w-24 px-1.5 py-0.5 font-mono text-[11px]"
                            />
                          </td>
                          {editableTableRows.map((rowDef, rIdx) => {
                            const cellVal =
                              item.override.tableOverrides?.[rIdx] ??
                              getTableLabelOverride(item.override.tableLabelOverrides, rowDef.label) ??
                              rowDef.value;
                            const hasOptions = Boolean(rowDef.options && rowDef.options.length > 0);
                            const needsFallbackOption =
                              hasOptions && !rowDef.options!.includes(cellVal);
                            return (
                              <td key={rIdx} className="px-1.5 py-1">
                                {hasOptions ? (
                                  <select
                                    disabled={isProcessing}
                                    value={cellVal}
                                    onChange={(e) => updateRowTableCell(idx, rIdx, e.target.value)}
                                    className="field w-32 px-1.5 py-0.5 text-[11px]"
                                  >
                                    {needsFallbackOption && (
                                      <option value={cellVal}>{cellVal || "—"}</option>
                                    )}
                                    {rowDef.options!.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    disabled={isProcessing}
                                    value={cellVal}
                                    onChange={(e) => updateRowTableCell(idx, rIdx, e.target.value)}
                                    className="field w-28 px-1.5 py-0.5 text-[11px]"
                                  />
                                )}
                              </td>
                            );
                          })}
                          <td className="whitespace-nowrap px-2 py-1 text-right">
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                disabled={isProcessing}
                                title={t("batch.previewRow", "Preview stamp for this row")}
                                aria-label={t("batch.previewRow", "Preview stamp for this row")}
                                onClick={() => setPreviewRowIdx(idx)}
                                className={`rounded p-1 disabled:opacity-30 ${
                                  isPreviewing
                                    ? "bg-foreground text-background"
                                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                }`}
                              >
                                <Eye className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={isProcessing || idx === 0}
                                title={t("batch.moveFileUp", "Move up")}
                                aria-label={t("batch.moveFileUp", "Move up")}
                                onClick={() => moveFile(idx, -1)}
                                className="rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-30"
                              >
                                <ArrowUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={isProcessing || idx === queue.length - 1}
                                title={t("batch.moveFileDown", "Move down")}
                                aria-label={t("batch.moveFileDown", "Move down")}
                                onClick={() => moveFile(idx, 1)}
                                className="rounded p-1 text-muted-foreground hover:bg-muted disabled:opacity-30"
                              >
                                <ArrowDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={isProcessing}
                                title={t("batch.removeFile", "Remove file")}
                                aria-label={t("batch.removeFile", "Remove file")}
                                onClick={() => removeFile(idx)}
                                className="rounded p-1 text-muted-foreground hover:text-vermilion-ink"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* 1 PDF × CSV Distribution Editor */}
            {batchMode === "csvDist" && (
              <div className="space-y-2 rounded-[8px] border bg-muted/20 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium">
                    {t("batch.csvDataLabel", "2. Recipient / Copy CSV List")} (
                    {parsedCsv.exceededLimit ? `>${MAX_BATCH_FILES}` : parsedCsv.rows.length}{" "}
                    {t("batch.rows", "rows")})
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => setCsvText(SAMPLE_CSV_BY_LOCALE[language] ?? SAMPLE_CSV_BY_LOCALE.en)}
                      className="rounded border bg-background px-2 py-0.5 text-[11px] hover:bg-muted disabled:opacity-50"
                    >
                      {t("batch.loadSampleCsv", "Load sample CSV")}
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => csvFileInputRef.current?.click()}
                      className="rounded border bg-background px-2 py-0.5 text-[11px] hover:bg-muted disabled:opacity-50"
                    >
                      {t("batch.uploadCsv", "Upload .csv")}
                    </button>
                    <input
                      ref={csvFileInputRef}
                      type="file"
                      disabled={isProcessing}
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) {
                          void readCsvFileText(f, language)
                            .then((txt) => setCsvText(txt))
                            .catch(() =>
                              setErrorMsg(t("batch.csvReadFailed", "Failed to read CSV file")),
                            );
                        }
                      }}
                    />
                  </div>
                </div>
                <textarea
                  rows={4}
                  disabled={isProcessing}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={SAMPLE_CSV_BY_LOCALE[language] ?? SAMPLE_CSV_BY_LOCALE.en}
                  className="field w-full bg-background px-2.5 py-2 font-mono text-xs"
                />
                {parsedCsv.exceededLimit && (
                  <div className="flex items-start gap-2 rounded-[6px] border border-border-strong bg-muted px-2.5 py-1.5 text-[11px] text-foreground">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      {t("batch.limitExceeded", "Maximum 200 PDFs or CSV rows per batch")}
                    </span>
                  </div>
                )}
                {parsedCsv.headers.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
                    <span>{t("batch.csvTokens", "Detected columns (click to add to filename):")}:</span>
                    {parsedCsv.headers.map((h) => (
                      <button
                        key={h}
                        type="button"
                        disabled={isProcessing}
                        onClick={() => {
                          renamePatternEditedRef.current = true;
                          setRenamePattern((p) => `${p}_{${h}}`);
                        }}
                        className="rounded border bg-background px-1.5 py-0.5 font-mono text-foreground hover:bg-muted disabled:opacity-50"
                      >
                        {`{${h}}`}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. 选择印章 + 实时行预览 */}
          <div className="grid gap-4 border-t pt-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="eyebrow">{t("batch.selectSeal")}</label>
                <Link
                  href={`${SEAL_EDITOR_PATHS[language]}?id=new`}
                  className="link-ink inline-flex items-center gap-1 text-xs font-medium"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {t("seals.createNew")}
                </Link>
              </div>

              {seals.length === 0 ? (
                <div className="surface p-4 text-center text-xs text-muted-foreground">
                  {t("batch.noSeals")}
                </div>
              ) : (
                <div className="grid max-h-44 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                  {seals.map((seal) => {
                    const active = seal.id === selectedSeal?.id;
                    return (
                      <button
                        key={seal.id ?? seal.name}
                        type="button"
                        title={seal.name}
                        disabled={isProcessing}
                        onClick={() => setSelectedSealId(seal.id ?? null)}
                        className={`flex min-w-0 cursor-pointer flex-col items-center rounded-[8px] border p-2 text-center transition-colors ${
                          active
                            ? "border-foreground bg-muted/70 text-foreground"
                            : "bg-background hover:border-border-strong"
                        }`}
                      >
                        <div className="surface-paper flex h-12 w-12 items-center justify-center rounded-[4px]">
                          {seal.previewUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={seal.previewUrl}
                              alt={seal.name}
                              className="h-10 w-10 object-contain"
                            />
                          ) : (
                            <SealPreview seal={seal} size={40} />
                          )}
                        </div>
                        <span className="mt-1 line-clamp-2 w-full text-[10px] leading-tight font-medium">
                          {seal.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live resolved preview */}
            <div className="flex min-w-0 flex-col justify-between rounded-[8px] border bg-muted/20 p-3">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="eyebrow">{t("batch.livePreview", "Live stamp preview")}</span>
                {effectiveItemCount > 0 && (
                  <div className="inline-flex items-center gap-1">
                    {effectiveItemCount > 1 && (
                      <button
                        type="button"
                        disabled={isProcessing || (livePreview ? livePreview.rowIndex <= 0 : true)}
                        aria-label={t("common.previous", "Previous")}
                        onClick={() =>
                          setPreviewRowIdx((idx) =>
                            Math.max(0, Math.min(idx, effectiveItemCount - 1) - 1),
                          )
                        }
                        className="rounded border bg-background p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ChevronLeft className="h-3 w-3" />
                      </button>
                    )}
                    <span className="font-mono text-muted-foreground">
                      #{livePreview ? livePreview.rowIndex + 1 : 1}/
                      {batchMode === "csvDist" && parsedCsv.exceededLimit
                        ? `>${MAX_BATCH_FILES}`
                        : effectiveItemCount}
                    </span>
                    {effectiveItemCount > 1 && (
                      <button
                        type="button"
                        disabled={
                          isProcessing ||
                          (livePreview
                            ? livePreview.rowIndex >= effectiveItemCount - 1
                            : true)
                        }
                        aria-label={t("common.next", "Next")}
                        onClick={() =>
                          setPreviewRowIdx((idx) =>
                            Math.min(effectiveItemCount - 1, Math.max(0, idx) + 1),
                          )
                        }
                        className="rounded border bg-background p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                      >
                        <ChevronRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="surface-paper my-2 flex h-32 items-center justify-center overflow-hidden rounded-[4px] p-3.5">
                {livePreview ? (
                  <SealPreview seal={livePreview.seal} size={96} />
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </div>
              {livePreview && (
                <p
                  className="min-w-0 truncate font-mono text-[10px] text-muted-foreground"
                  title={livePreview.outName}
                >
                  → {livePreview.outName}
                </p>
              )}
            </div>
          </div>

          {/* 3. 盖章规则与位置 */}
          <div className="grid gap-4 border-t pt-4 md:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <label className="eyebrow block">{t("batch.pageMode")}</label>
              <div className="grid grid-cols-2 gap-1.5">
                {pageModes.map((m, idx) => (
                  <button
                    key={m.value}
                    type="button"
                    disabled={isProcessing}
                    onClick={() => {
                      if (m.value === "crossPage" && !hasVerifiedVip) {
                        openSyncModal("crossPageSeal");
                        return;
                      }
                      setPageMode(m.value);
                    }}
                    className={`inline-flex min-w-0 cursor-pointer items-center justify-center gap-1 break-words rounded-[4px] border px-2 py-1.5 text-xs leading-tight transition-colors ${
                      idx === pageModes.length - 1 && pageModes.length % 2 === 1 ? "col-span-2" : ""
                    } ${
                      pageMode === m.value
                        ? "border-foreground bg-foreground font-medium text-background"
                        : "hover:border-border-strong hover:bg-muted"
                    }`}
                  >
                    {m.value === "crossPage" && !hasVerifiedVip && (
                      <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                    )}
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
              {pageMode === "range" && (
                <input
                  type="text"
                  disabled={isProcessing}
                  value={pageRange}
                  onChange={(e) => setPageRange(e.target.value)}
                  placeholder="1-3, 5, 8-10"
                  className="field w-full px-2.5 py-1.5 font-mono text-xs"
                />
              )}
            </div>

            {pageMode !== "crossPage" ? (
              <div className="min-w-0 space-y-2">
                <label className="eyebrow block">{t("batch.positionPreset")}</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {presets.map((p, idx) => (
                    <button
                      key={p.value}
                      type="button"
                      disabled={isProcessing}
                      onClick={() => {
                        setSelectedCoordPresetId("");
                        setPositionPreset(p.value);
                      }}
                      className={`min-w-0 cursor-pointer break-words rounded-[4px] border px-2.5 py-1.5 text-xs leading-tight transition-colors ${
                        idx === presets.length - 1 && presets.length % 2 === 1 ? "col-span-2" : ""
                      } ${
                        !selectedCoordPresetId && positionPreset === p.value
                          ? "border-foreground bg-foreground font-medium text-background"
                          : "hover:border-border-strong hover:bg-muted"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                {coordinatePresets.length > 0 && (
                  <label className="block space-y-1 pt-1 text-xs">
                    <span className="text-[11px] text-muted-foreground">
                      {t("signerExtra.coordPresets", "Saved position presets")}
                    </span>
                    <select
                      disabled={isProcessing}
                      className="field w-full px-2 py-1 text-xs"
                      value={selectedCoordPresetId}
                      onChange={(e) => setSelectedCoordPresetId(e.target.value)}
                    >
                      <option value="">— {t("batch.useCornerPreset", "Use corner preset above")} —</option>
                      {coordinatePresets.map((cp) => (
                        <option key={cp.id} value={cp.id}>
                          {cp.name} ({cp.offsetXMm}×{cp.offsetYMm}mm)
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            ) : (
              <div className="flex items-center text-xs leading-relaxed text-muted-foreground">
                {t("batch.crossPageNote")}
              </div>
            )}

            {pageMode !== "crossPage" && (() => {
              const sizeLocked = Boolean(selectedSeal?.config.lockPhysicalSize);
              return (
              <>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                    <span className="text-muted-foreground">
                      {t("batch.sealSize")}
                      {sizeLocked && (
                        <Lock className="ml-1 inline h-3 w-3 align-[-2px]" aria-label={t("editorExtra.lockPhysicalSize", "Physical size locked")} />
                      )}
                    </span>
                    <div className="inline-flex shrink-0 rounded border text-[10px]">
                      <button
                        type="button"
                        disabled={isProcessing || sizeLocked}
                        onClick={() => setSizeMode("fixed")}
                        className={`px-1.5 py-0.5 disabled:opacity-50 ${
                          sizeMode === "fixed" ? "bg-foreground text-background" : "text-muted-foreground"
                        }`}
                      >
                        1:1 mm/pt
                      </button>
                      <button
                        type="button"
                        disabled={isProcessing || sizeLocked}
                        onClick={() => setSizeMode("percentWidth")}
                        className={`px-1.5 py-0.5 disabled:opacity-50 ${
                          sizeMode === "percentWidth"
                            ? "bg-foreground text-background"
                            : "text-muted-foreground"
                        }`}
                      >
                        {t("batch.percentPage", "% Page")}
                      </button>
                    </div>
                  </div>
                  {sizeMode === "fixed" ? (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                        <div className="inline-flex items-center gap-1">
                          <input
                            type="number"
                            min={5}
                            max={100}
                            step={0.5}
                            disabled={isProcessing || sizeLocked}
                            aria-label={`${t("batch.sealSize")} (mm)`}
                            value={sealWidthMmDraft}
                            onFocus={() => {
                              sealWidthDraftFocusedRef.current = true;
                            }}
                            onChange={(e) => {
                              const raw = e.target.value;
                              setSealWidthMmDraft(raw);
                              const mm = Number.parseFloat(raw);
                              if (raw.trim() !== "" && Number.isFinite(mm) && mm >= 5 && mm <= 100) {
                                setSealWidth(Number((mm * MM_TO_PT).toFixed(2)));
                              }
                            }}
                            onBlur={(e) => {
                              sealWidthDraftFocusedRef.current = false;
                              const mm = Number.parseFloat(e.target.value);
                              const clampedMm =
                                e.target.value.trim() === "" || !Number.isFinite(mm)
                                  ? Number((sealWidth / MM_TO_PT).toFixed(1))
                                  : Math.max(5, Math.min(100, mm));
                              setSealWidth(Number((clampedMm * MM_TO_PT).toFixed(2)));
                              setSealWidthMmDraft(String(Number(clampedMm.toFixed(1))));
                            }}
                            className="field w-16 px-1.5 py-0.5 font-mono text-[11px] disabled:opacity-50"
                          />
                          <span className="font-mono text-muted-foreground">
                            mm ({Math.round(sealWidth * 10) / 10} pt)
                          </span>
                        </div>
                        {selectedSeal?.config.physicalWidthMm && (
                          <button
                            type="button"
                            disabled={isProcessing || sizeLocked}
                            onClick={() => {
                              const mm = selectedSeal.config.physicalWidthMm!;
                              setSealWidth(
                                Math.max(14, Math.min(284, Number((mm * MM_TO_PT).toFixed(2)))),
                              );
                            }}
                            className="rounded border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:border-foreground hover:text-foreground disabled:opacity-50"
                          >
                            1:1 ({selectedSeal.config.physicalWidthMm} mm)
                          </button>
                        )}
                      </div>
                      <input
                        type="range"
                        min={14}
                        max={284}
                        step={0.5}
                        value={sealWidth}
                        disabled={isProcessing || sizeLocked}
                        onChange={(e) => setSealWidth(Number(e.target.value))}
                        className="w-full"
                      />
                    </div>
                  ) : (
                    <>
                      <div className="text-right font-mono text-[11px] text-muted-foreground">
                        {sealWidthPercent}% {t("batch.ofPageWidth", "of page width")}
                      </div>
                      <input
                        type="range"
                        min={8}
                        max={55}
                        step={1}
                        value={sealWidthPercent}
                        disabled={isProcessing || sizeLocked}
                        onChange={(e) => setSealWidthPercent(Number(e.target.value))}
                        className="w-full"
                      />
                    </>
                  )}
                </div>

                {!selectedCoordPresetId && positionPreset !== "center" && (
                  <div className="min-w-0 space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">{t("batch.margin")}</span>
                      <span className="font-mono">{margin} pt</span>
                    </div>
                    <input
                      type="range"
                      min={12}
                      max={120}
                      step={4}
                      value={margin}
                      disabled={isProcessing}
                      onChange={(e) => setMargin(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                )}
              </>
              );
            })()}

            <div className="space-y-1 md:col-span-2">
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">{t("batch.opacity")}</span>
                <span className="font-mono">{Math.round(opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={1}
                step={0.05}
                value={opacity}
                disabled={isProcessing}
                onChange={(e) => setOpacity(Number(e.target.value))}
                className="w-full"
              />
            </div>
          </div>

          {/* 4. 扁平化防删、动态日期、审计 CSV 与 Bates 跨会话连续编号 */}
          <div className="space-y-3 border-t pt-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={flatten}
                    disabled={isProcessing}
                    onChange={(e) => {
                      if (e.target.checked && !hasVerifiedVip) {
                        openSyncModal("flatten");
                        return;
                      }
                      flattenUserToggledRef.current = true;
                      setFlatten(e.target.checked);
                    }}
                  />
                  <span className="inline-flex items-center gap-1">
                    {!hasVerifiedVip && <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />}
                    <span>{t("batch.flattenLabel", "Flatten stamps into PDF (anti-delete, keeps text sharp)")}</span>
                  </span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={includeAuditCsv}
                    disabled={isProcessing}
                    onChange={(e) => {
                      if (e.target.checked && !hasVerifiedVip) {
                        openSyncModal("auditCsv");
                        return;
                      }
                      auditCsvUserToggledRef.current = true;
                      setIncludeAuditCsv(e.target.checked);
                    }}
                  />
                  <span className="inline-flex items-center gap-1">
                    {!hasVerifiedVip && <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />}
                    <span>{t("batch.includeAuditCsv", "Include audit-log.csv (SHA-256)")}</span>
                  </span>
                </label>
              </div>

              <label className="flex max-w-full flex-wrap items-center gap-2">
                <span className="text-muted-foreground">{t("batch.stampDate", "Date")}:</span>
                <div className="relative min-w-0">
                  <input
                    type="date"
                    value={customDateStr}
                    disabled={isProcessing}
                    onChange={(e) => setCustomDateStr(e.target.value)}
                    className={`field min-w-0 max-w-full px-2 py-1 text-xs ${
                      !customDateStr
                        ? "text-transparent [&::-webkit-datetime-edit]:opacity-0"
                        : ""
                    }`}
                  />
                  {!customDateStr && (
                    <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-xs text-muted-foreground">
                      {language === "en"
                        ? "MM/DD/YYYY"
                        : language === "de"
                          ? "TT.MM.JJJJ"
                          : language === "fr"
                            ? "JJ/MM/AAAA"
                            : language === "ja"
                              ? "YYYY/MM/DD"
                              : "YYYY-MM-DD"}
                    </span>
                  )}
                </div>
              </label>
            </div>

            <div className="space-y-2 rounded-[6px] border bg-muted/20 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={batesEnabled}
                    disabled={isProcessing}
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
                    <span>{t("bates.enableBatch", "Add sequential Bates numbering across PDFs")}</span>
                  </span>
                </label>
                {batesEnabled && savedNextBates && savedNextBates >= 1 && (
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {t("bates.rememberedNext", "Resuming from #{num}").replace(
                      "{num}",
                      String(savedNextBates),
                    )}
                  </span>
                )}
              </div>

              {batesEnabled && (
                <div className="space-y-2 pt-1">
                  <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4">
                    <label className="min-w-0 space-y-0.5">
                      <span className="text-[10px] text-muted-foreground">{t("bates.prefix", "Prefix")}</span>
                      <input
                        disabled={isProcessing}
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
                        disabled={isProcessing}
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
                        disabled={isProcessing}
                        className="field w-full min-w-0 px-2 py-1 font-mono text-xs"
                        value={batesDigits}
                        onChange={(e) => setBatesDigits(Math.max(1, Math.min(10, Number.parseInt(e.target.value, 10) || 4)))}
                      />
                    </label>
                    <label className="min-w-0 space-y-0.5">
                      <span className="text-[10px] text-muted-foreground">{t("bates.position", "Position")}</span>
                      <select
                        disabled={isProcessing}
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
                  <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                    <input
                      type="checkbox"
                      disabled={isProcessing}
                      checked={batesResetPerFile}
                      onChange={(e) => setBatesResetPerFile(e.target.checked)}
                    />
                    <span>{t("bates.resetPerFile", "Restart numbering for each PDF (uncheck for continuous numbering across all PDFs)")}</span>
                  </label>
                </div>
              )}
            </div>

            {/* 5. 自动重命名规则 */}
            <div className="space-y-1.5">
              <label className="eyebrow block">
                {t("batch.renamePattern", "Output filename pattern (in ZIP)")}
              </label>
              <input
                type="text"
                value={renamePattern}
                disabled={isProcessing}
                onChange={(e) => {
                  renamePatternEditedRef.current = true;
                  setRenamePattern(e.target.value);
                }}
                className="field w-full px-2.5 py-1.5 font-mono text-xs"
              />
              <div className="flex flex-wrap gap-1">
                {RENAME_PRESETS.map((preset) => {
                  const presetVal = "isDefault" in preset ? defaultRenamePattern : preset.value;
                  const presetLabel = "isDefault" in preset ? defaultRenamePattern : preset.label;
                  return (
                    <button
                      key={presetLabel}
                      type="button"
                      disabled={isProcessing}
                      onClick={() => {
                        renamePatternEditedRef.current = !("isDefault" in preset);
                        setRenamePattern(presetVal);
                      }}
                      className={`rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                        renamePattern === presetVal
                          ? "border-foreground bg-foreground text-background"
                          : "text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {presetLabel}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 进度 / 提示 */}
          {requiresVip && batchVipReason && (
            <div className="flex items-start gap-2.5 border-l-2 border-border-strong pl-3.5 text-xs leading-relaxed text-muted-foreground">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
              <div className="space-y-0.5">
                <p className="font-medium text-foreground">
                  {batchVipReason === "batchLimit"
                    ? t("batch.vipGateTitle")
                    : batchVipReason === "crossPageSeal"
                      ? t("billing.crossPageGateTitle", "Cross-page seal requires Web Pro")
                      : t("billing.proFeatureGateTitle", "This pro workflow option requires Web Pro")}
                </p>
                <p>
                  {batchVipReason === "batchLimit"
                    ? t("batch.vipGateDesc")
                    : t(`billing.reasons.${batchVipReason}`, t("billing.crossPageGateDesc"))}
                </p>
              </div>
            </div>
          )}

          {isProcessing && progress && (
            <div className="surface space-y-2 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="shrink-0">
                  {t("batch.processing")} ({progress.done}/{progress.total})
                </span>
                <span className="min-w-0 max-w-[14rem] truncate text-muted-foreground">
                  {progress.name}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-foreground transition-all duration-200"
                  style={{
                    width: `${progress.total > 0 ? (progress.done / progress.total) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          )}

          {cancelledInfo && (
            <div
              role="status"
              className="space-y-1.5 rounded-[8px] border border-border-strong bg-muted px-3.5 py-2.5 text-xs text-foreground"
            >
              <p className="font-medium">
                {t("batch.cancelled", "Batch stamping cancelled")} ({cancelledInfo.done}/{cancelledInfo.total})
              </p>
              <p className="text-[11px] text-muted-foreground">
                {t(
                  "batch.cancelledDetail",
                  "No ZIP file was generated and Bates / serial counters were not advanced. You can adjust settings or run the batch again safely.",
                )}
              </p>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-[8px] border border-vermilion-300 px-3.5 py-2.5 text-xs text-vermilion-ink"
            >
              {errorMsg}
            </div>
          )}

          {resultInfo && (
            <div className="surface space-y-2 p-3.5 text-xs text-foreground">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {t("batch.done").replace("{count}", String(resultInfo.processedCount))}
                  </span>
                </div>
                {hasVerifiedVip && resultInfo.auditCsv && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(
                        new Blob([resultInfo.auditCsv], { type: "text/csv;charset=utf-8" }),
                        `easyseal-audit-${new Date().toISOString().slice(0, 10)}.csv`,
                      )
                    }
                    className="btn-secondary px-2.5 py-1 text-[11px]"
                  >
                    <Download className="h-3 w-3" />
                    {t("batch.downloadAuditCsv", "Download Audit CSV")}
                  </button>
                )}
              </div>
              {resultInfo.nextBatesNumber !== undefined && (
                <p className="font-mono text-[11px] text-muted-foreground">
                  {t("bates.savedNextHint", "Next Bates # saved for this prefix: {num}").replace(
                    "{num}",
                    `${batesPrefix}${String(resultInfo.nextBatesNumber).padStart(batesDigits, "0")}`,
                  )}
                </p>
              )}
              {resultInfo.skippedCrossPage.length > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  {t("batch.skippedSinglePage")}: {resultInfo.skippedCrossPage.join(", ")}
                </p>
              )}
              {(() => {
                const noMatchFiles = resultInfo.failedFiles.filter(
                  (f) => f.code === "no_matching_pages",
                );
                const unreadableFiles = resultInfo.failedFiles.filter(
                  (f) => f.code === "unreadable_or_encrypted" || !f.code,
                );
                const otherFailedFiles = resultInfo.failedFiles.filter(
                  (f) => f.code === "other",
                );
                return (
                  <>
                    {noMatchFiles.length > 0 && (
                      <p className="text-[11px] text-muted-foreground">
                        {t("batch.skippedNoMatchingPages", "Skipped files with no matching pages")}:{" "}
                        {noMatchFiles.map((f) => f.name).join(", ")}
                      </p>
                    )}
                    {unreadableFiles.length > 0 && (
                      <p className="text-[11px] text-vermilion-ink">
                        {t("batch.failedFiles", "Skipped unreadable files")}:{" "}
                        {unreadableFiles.map((f) => f.name).join(", ")}
                      </p>
                    )}
                    {otherFailedFiles.length > 0 && (
                      <p className="text-[11px] text-vermilion-ink">
                        {otherFailedFiles.map((f) => `${f.name} (${f.reason})`).join(", ")}
                      </p>
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </div>

        {/* 底部按钮 + 零上传离线验证徽章 */}
        <div className="flex flex-col gap-2.5 border-t border-border bg-card px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
            {isOffline ? (
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-foreground" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-foreground" />
            )}
            <span>{t("batch.privacyNote")}</span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {isProcessing && (
              <button
                type="button"
                disabled={isCancelling}
                onClick={handleCancel}
                className="btn-secondary max-w-full px-4 py-2.5 disabled:opacity-60 sm:shrink-0"
              >
                {isCancelling
                  ? t("batch.cancelling", "Cancelling...")
                  : t("common.cancel", "Cancel")}
              </button>
            )}
            <button
              type="button"
              disabled={
                isProcessing ||
                (!requiresVip &&
                  (queue.length === 0 ||
                    !selectedSeal ||
                    (batchMode === "csvDist" && parsedCsv.rows.length === 0)))
              }
              onClick={handleRun}
              className="btn-primary max-w-full px-5 py-2.5 sm:shrink-0"
            >
              {requiresVip ? <Crown className="h-4 w-4 shrink-0" /> : <Download className="h-4 w-4 shrink-0" />}
              {requiresVip
                ? t("batch.unlockAndStart")
                : isProcessing
                  ? t("batch.packaging")
                  : t("batch.startZip")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
