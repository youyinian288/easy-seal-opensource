"use client";

import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  SealConflictError,
  SealLimitExceededError,
  subscribeSealCrossTabUpdates,
  useSealStore,
} from "@/store/useSealStore";
import {
  SealCanvas,
  type SealCanvasHandle,
} from "@/components/seal-editor/SealCanvas";
import { SealControls } from "@/components/seal-editor/SealControls";
import type { SealTemplate } from "@/types";
import { db } from "@/lib/db";
import {
  clearEditorDraft,
  EDITOR_DRAFT_STORAGE_KEY,
  flushPendingEditorDraft,
  readEditorDraft,
  resetEditorDraftCache,
  scheduleWriteEditorDraft,
} from "@/lib/editor-draft-cache";

export { EDITOR_DRAFT_STORAGE_KEY, resetEditorDraftCache };
import { formatSealPhysicalDimensions, resolveSealForStamping } from "@/lib/seal";
import { decodeSealPreset, encodeSealPreset } from "@/lib/seal-preset-codec";
import { getTranslation, loadLocaleDictionary } from "@/lib/translations";
import type { SealExtractionOptions } from "@/lib/seal-image-import";
import { addDays, formatSealDate, parseSealDate, resolveSealDateLocale } from "@/utils/date";
import { downloadBlob, sanitizeDownloadFilename } from "@/utils/download";
import { applyPngDpiToBlob, computePngExportDimensions } from "@/utils/png-dpi";
import { AlertTriangle, ArrowLeft, Check, Link2, Lock, Redo2, Undo2, X } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { useAppNavigation, type PendingNavigation } from "@/hooks/useAppNavigation";
import { UnsavedChangesDialog } from "@/components/shared/UnsavedChangesDialog";
import {
  EXPORT_DPI_OPTIONS,
  FREE_MAX_PNG_DPI,
  FREE_MAX_SAVED_SEALS,
  isProExportDpi,
  isSavedSealLimitReached,
  type ExportDpiOption,
} from "@/lib/pro-entitlements";
import {
  normalizeSupportedLanguage,
  useSettingStore,
  type LanguageCode,
} from "@/store/useSettingStore";
import {
  homePathForLocale,
  pdfPathForLocale,
  sealEditorPathForLocale,
  sealsPathForLocale,
} from "@/lib/locale-paths";
import {
  cleanPathname,
  localizeInternalUrl,
  markPendingReplaceNavigation,
  sanitizeReturnTo,
} from "@/lib/navigation";

const TemplateSelector = dynamic(
  () => import("@/components/seal-editor/TemplateSelector").then((m) => m.TemplateSelector),
  { ssr: false },
);

const ExportSuccessDialog = dynamic(
  () => import("@/components/shared/ExportSuccessDialog").then((m) => m.ExportSuccessDialog),
  { ssr: false },
);

interface SealEditorClientProps {
  /**
   * Set by the language-prefixed landing pages so the correct template pool is
   * used before the persisted language store updates.
   */
  locale?: LanguageCode;
}

function SealEditorSkeleton({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-canvas md:grid md:h-screen md:grid-cols-[minmax(0,1fr)_360px] md:grid-rows-[48px_minmax(0,1fr)]">
      <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between border-b border-border bg-card px-4 md:static md:col-span-2">
        <div className="h-4 w-36 animate-pulse rounded-[6px] bg-muted" />
        <div className="h-7 w-24 animate-pulse rounded-[6px] bg-muted" />
      </header>
      <section className="sticky top-12 z-10 flex h-[32dvh] min-h-[180px] min-w-0 items-center justify-center overflow-hidden border-b border-border bg-canvas p-3 md:static md:grid md:h-auto md:min-h-0 md:place-items-center md:border-b-0 md:p-12">
        <div className="surface-paper flex aspect-square h-full min-h-0 max-h-full max-w-full items-center justify-center rounded-[12px] p-4 sm:p-5 md:h-auto md:w-[min(100%,calc(100dvh-10rem),32rem)] md:p-10">
          <div className="h-3/4 w-3/4 animate-pulse rounded-full bg-muted" />
        </div>
      </section>
      <aside className="flex min-h-0 min-w-0 max-w-full flex-col overflow-x-clip bg-card md:border-l md:border-border">
        <div className="flex-1 space-y-4 p-5">
          <div className="grid grid-cols-2 gap-2">
            <div className="h-9 animate-pulse rounded-[8px] bg-muted" />
            <div className="h-9 animate-pulse rounded-[8px] bg-muted" />
          </div>
          <div className="h-10 animate-pulse rounded-[6px] bg-muted" />
          <div className="h-10 animate-pulse rounded-[6px] bg-muted" />
          <div className="h-24 animate-pulse rounded-[6px] bg-muted" />
          <p className="text-sm text-muted-foreground">{label}</p>
        </div>
      </aside>
    </div>
  );
}

export function SealEditorClient({ locale }: SealEditorClientProps) {
  const { t } = useI18n(locale);
  return (
    <Suspense fallback={<SealEditorSkeleton label={t("sealEditor.loading")} />}>
      <SealEditorContent locale={locale} />
    </Suspense>
  );
}

type PendingEditorAction =
  | { type: "navigate"; nav: PendingNavigation }
  | { type: "new-blank" }
  | { type: "apply-template"; template: SealTemplate };

function SealEditorContent({ locale }: SealEditorClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { language, t } = useI18n(locale);
  const setLanguage = useSettingStore((state) => state.setLanguage);
  const defaultApprover = useSettingStore((state) => state.defaultApprover);
  const defaultDepartment = useSettingStore((state) => state.defaultDepartment);
  const searchParams = useSearchParams();
  const idParam = searchParams.get("id") ?? "new";
  const templateParam = searchParams.get("template");
  const presetParam = searchParams.get("preset");
  const modeParam = searchParams.get("mode");
  const langParam = searchParams.get("lang");
  const routeLang: LanguageCode | undefined =
    normalizeSupportedLanguage(langParam) ?? locale;
  const effectiveLang: LanguageCode = routeLang ?? language;
  const editorPath = pathname || "/seal-editor";
  const contextKey = `${idParam}|${templateParam ?? ""}|${presetParam ?? ""}|${modeParam ?? ""}`;
  const [isPending, startTransition] = useTransition();
  const seal = useSealStore((state) => state.currentSeal);
  const storeSealsCount = useSealStore((state) => state.seals.length);
  const setCurrentSealById = useSealStore((state) => state.setCurrentSealById);
  const setCurrentSeal = useSealStore((state) => state.setCurrentSeal);
  const addSeal = useSealStore((state) => state.addSeal);
  const updateSeal = useSealStore((state) => state.updateSeal);
  const openSyncModal = (_reason?: unknown) => {};
  const hasVerifiedVip = true;
  const [savedSealCount, setSavedSealCount] = useState(0);
  useEffect(() => {
    let active = true;
    void db.seals
      .count()
      .then((count) => {
        if (active) setSavedSealCount(count);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [storeSealsCount, seal?.id]);
  const canvasRef = useRef<SealCanvasHandle | null>(null);
  const justSavedIdRef = useRef<string | null>(null);
  const loadedUpdatedAtRef = useRef<string | undefined>(undefined);
  const loadedContextKeyRef = useRef<string | null>(null);
  const isDirtyRef = useRef(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingEditorAction | null>(null);
  const [unsavedDialogError, setUnsavedDialogError] = useState<string | null>(null);
  const [restoredDraftNotice, setRestoredDraftNotice] = useState(false);
  const [saveNotice, setSaveNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const saveNoticeTimerRef = useRef<number | null>(null);
  const effectiveLangRef = useRef<LanguageCode>(effectiveLang);
  effectiveLangRef.current = effectiveLang;
  const [loadStatus, setLoadStatus] = useState<"loading" | "ready" | "error">("loading");
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [conflictState, setConflictState] = useState<
    { type: "modified"; latestSeal: SealTemplate } | { type: "deleted" } | null
  >(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [exportSuccessOpen, setExportSuccessOpen] = useState(false);
  const closeExportSuccess = useCallback(() => setExportSuccessOpen(false), []);
  const [exportDpi, setExportDpi] = useState<ExportDpiOption>(300);
  useEffect(() => {
    if (!hasVerifiedVip && isProExportDpi(exportDpi)) {
      setExportDpi(FREE_MAX_PNG_DPI);
    }
  }, [hasVerifiedVip, exportDpi]);
  const [mirrorSvg, setMirrorSvg] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const [imageImportStatus, setImageImportStatus] = useState<"idle" | "processing" | "noInk" | "error">("idle");
  const undoStackRef = useRef<SealTemplate[]>([]);
  const redoStackRef = useRef<SealTemplate[]>([]);
  const lastTrackedSealRef = useRef<SealTemplate | null>(null);
  const skipHistoryRef = useRef(false);
  const importSeqRef = useRef(0);
  const usedImageImportRef = useRef(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const markDirty = useCallback((dirty: boolean) => {
    isDirtyRef.current = dirty;
    setHasUnsavedChanges(dirty);
  }, []);

  const showSaveNotice = useCallback((tone: "success" | "error", text: string) => {
    setSaveNotice({ tone, text });
    if (saveNoticeTimerRef.current !== null) {
      window.clearTimeout(saveNoticeTimerRef.current);
    }
    saveNoticeTimerRef.current = window.setTimeout(() => {
      setSaveNotice(null);
      saveNoticeTimerRef.current = null;
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (saveNoticeTimerRef.current !== null) {
        window.clearTimeout(saveNoticeTimerRef.current);
        saveNoticeTimerRef.current = null;
      }
    };
  }, []);

  const onBeforeNavigate = useCallback((pending: PendingNavigation) => {
    if (!isDirtyRef.current) return true;
    setPendingAction({ type: "navigate", nav: pending });
    setUnsavedDialogError(null);
    return false;
  }, []);

  const nav = useAppNavigation({
    locale: effectiveLang,
    onBeforeNavigate,
  });

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const syncHistoryState = useCallback(() => {
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(redoStackRef.current.length > 0);
  }, []);

  const resetHistory = useCallback((initialSeal: SealTemplate | null) => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    lastTrackedSealRef.current = initialSeal;
    skipHistoryRef.current = false;
    setCanUndo(false);
    setCanRedo(false);
  }, []);

  // Track edits for Ctrl+Z / Cmd+Z undo & redo and persist unsaved draft across language switches.
  useEffect(() => {
    if (!seal || loadStatus !== "ready") return;
    if (skipHistoryRef.current) {
      skipHistoryRef.current = false;
      lastTrackedSealRef.current = seal;
      return;
    }
    const prev = lastTrackedSealRef.current;
    if (prev && prev !== seal) {
      undoStackRef.current = [...undoStackRef.current.slice(-39), prev];
      redoStackRef.current = [];
      markDirty(true);
      scheduleWriteEditorDraft({
        contextKey,
        seal,
        loadedUpdatedAt: loadedUpdatedAtRef.current,
        savedAt: Date.now(),
      });
      syncHistoryState();
    }
    lastTrackedSealRef.current = seal;
  }, [seal, loadStatus, contextKey, markDirty, syncHistoryState]);

  useEffect(() => {
    window.addEventListener("pagehide", flushPendingEditorDraft);
    return () => {
      window.removeEventListener("pagehide", flushPendingEditorDraft);
      flushPendingEditorDraft();
      if (usedImageImportRef.current) {
        void import("@/lib/seal-image-import")
          .then(({ releaseSealImageImportCache }) => releaseSealImageImportCache())
          .catch(() => {});
      }
    };
  }, []);

  const handleUndo = useCallback(() => {
    if (!seal) return;
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    redoStackRef.current.push(seal);
    skipHistoryRef.current = true;
    setCurrentSeal(prev);
    syncHistoryState();
  }, [seal, setCurrentSeal, syncHistoryState]);

  const handleRedo = useCallback(() => {
    if (!seal) return;
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current.push(seal);
    skipHistoryRef.current = true;
    setCurrentSeal(next);
    syncHistoryState();
  }, [seal, setCurrentSeal, syncHistoryState]);

  useEffect(() => {
    if (routeLang && routeLang !== language) {
      setLanguage(routeLang);
    }
  }, [routeLang, language, setLanguage]);

  // Detect cross-tab edits/deletions for the currently opened saved seal (BUG-05).
  useEffect(() => {
    const activeId = seal?.id;
    if (activeId === undefined) return;
    return subscribeSealCrossTabUpdates((event) => {
      if (event.id !== activeId) return;
      if (event.type === "deleted") {
        setConflictState({ type: "deleted" });
        return;
      }
      if (event.updatedAt && event.updatedAt !== loadedUpdatedAtRef.current) {
        void db.seals.get(activeId).then((latest) => {
          if (latest && latest.updatedAt !== loadedUpdatedAtRef.current) {
            setConflictState({ type: "modified", latestSeal: latest });
          }
        });
      }
    });
  }, [seal?.id]);

  useEffect(() => {
    if (justSavedIdRef.current && idParam === justSavedIdRef.current && !templateParam && !presetParam) {
      justSavedIdRef.current = null;
      loadedContextKeyRef.current = contextKey;
      setLoadStatus("ready");
      return;
    }

    // Switching website language while editing must not wipe in-memory edits (BUG-06).
    if (loadedContextKeyRef.current === contextKey && isDirtyRef.current && useSealStore.getState().currentSeal) {
      setLoadStatus("ready");
      return;
    }

    let cancelled = false;
    setLoadStatus("loading");
    setConflictState(null);
    const targetLang = routeLang ?? effectiveLangRef.current;

    // Restore an unsaved draft from sessionStorage when navigating across locale routes or refreshing (BUG-06).
    const pendingDraft = readEditorDraft(contextKey);
    if (pendingDraft) {
      loadedContextKeyRef.current = contextKey;
      loadedUpdatedAtRef.current = pendingDraft.loadedUpdatedAt;
      markDirty(true);
      setRestoredDraftNotice(true);
      setCurrentSeal(pendingDraft.seal);
      resetHistory(pendingDraft.seal);
      setLoadStatus("ready");
      return;
    }
    setRestoredDraftNotice(false);

    startTransition(() => {
      if (presetParam !== null && presetParam !== "") {
        const decoded = decodeSealPreset(presetParam);
        if (decoded) {
          void import("@/lib/seal-preset").then(({ buildSealFromPreset }) => {
            if (cancelled) return;
            const built = buildSealFromPreset({
              ...decoded,
              locale: decoded.locale ?? targetLang,
            });
            const builtSeal: SealTemplate = { ...built, id: undefined };
            loadedContextKeyRef.current = contextKey;
            loadedUpdatedAtRef.current = undefined;
            markDirty(false);
            setCurrentSeal(builtSeal);
            resetHistory(builtSeal);
            setLoadStatus("ready");
          });
          return;
        }
      }

      if (templateParam !== null && templateParam !== "") {
        const templateId = Number(templateParam);
        if (Number.isFinite(templateId)) {
          void Promise.all([
            import("@/lib/seal-templates"),
            loadLocaleDictionary(targetLang),
          ]).then(([{ getTemplateById }]) => {
            if (cancelled) return;
            const preset = getTemplateById(templateId, targetLang);
            if (!preset) {
              void setCurrentSealById("new", targetLang).then(() => {
                if (cancelled) return;
                const loaded = useSealStore.getState().currentSeal;
                loadedContextKeyRef.current = contextKey;
                loadedUpdatedAtRef.current = loaded?.updatedAt;
                markDirty(false);
                resetHistory(loaded);
                setLoadStatus("ready");
              });
              return;
            }
            const templateName = preset.nameKey
              ? getTranslation(`templates.${preset.nameKey}`, targetLang, preset.name)
              : preset.name;
            const copySuffix = getTranslation("sealEditor.copySuffix", targetLang);
            const templateSeal: SealTemplate = {
              ...preset,
              id: undefined,
              name: `${templateName} - ${copySuffix}`,
            };
            loadedContextKeyRef.current = contextKey;
            loadedUpdatedAtRef.current = undefined;
            markDirty(false);
            setCurrentSeal(templateSeal);
            resetHistory(templateSeal);
            setLoadStatus("ready");
          });
          return;
        }
      }

      const parsedSealId = idParam === "new" ? "new" : Number(idParam);
      if (parsedSealId !== "new" && (!Number.isInteger(parsedSealId) || parsedSealId <= 0)) {
        loadedContextKeyRef.current = contextKey;
        loadedUpdatedAtRef.current = undefined;
        markDirty(false);
        resetHistory(null);
        setLoadStatus("error");
        return;
      }

      setCurrentSealById(parsedSealId, targetLang)
        .then(() => {
          if (cancelled) return;
          let loaded = useSealStore.getState().currentSeal;
          if (loaded && modeParam === "cutout" && loaded.type !== "imported") {
            loaded = { ...loaded, type: "imported" };
            setCurrentSeal(loaded);
          } else if (loaded?.config.dateBand && (loaded.config.autoTodayDate ?? true) && loaded.config.dynamicDateFormat) {
            const stampDateLocale = resolveSealDateLocale(loaded.config, targetLang);
            const targetDate = addDays(new Date(), loaded.config.dateOffsetDays ?? 0);
            const todayText = formatSealDate(loaded.config.dynamicDateFormat, targetDate, stampDateLocale);
            if (loaded.config.date !== todayText) {
              loaded = {
                ...loaded,
                config: { ...loaded.config, date: todayText, dateLocale: stampDateLocale },
              };
              setCurrentSeal(loaded);
            }
          }
          loadedContextKeyRef.current = contextKey;
          loadedUpdatedAtRef.current = loaded?.id !== undefined ? loaded.updatedAt : undefined;
          markDirty(false);
          resetHistory(loaded ?? null);
          setLoadStatus(loaded ? "ready" : "error");
        })
        .catch(() => { if (!cancelled) setLoadStatus("error"); });
    });
    return () => {
      cancelled = true;
      importSeqRef.current += 1;
    };
  }, [idParam, templateParam, presetParam, modeParam, contextKey, routeLang, markDirty, setCurrentSeal, setCurrentSealById, resetHistory]);

  const handleImportImage = useCallback(async (file: File, extraction: SealExtractionOptions | false) => {
    const seq = ++importSeqRef.current;
    usedImageImportRef.current = true;
    setImageImportStatus("processing");
    try {
      const { importSealImage } = await import("@/lib/seal-image-import");
      const image = await importSealImage(file, extraction);
      if (seq !== importSeqRef.current) return;
      const latestSeal = useSealStore.getState().currentSeal;
      if (!latestSeal || latestSeal.type !== "imported") {
        setImageImportStatus("idle");
        return;
      }
      if (!image) {
        setImageImportStatus("noInk");
        return;
      }
      const nextWidthMm =
        latestSeal.config.physicalWidthMm && latestSeal.config.physicalWidthMm > 0
          ? latestSeal.config.physicalWidthMm
          : 42;
      const nextHeightMm = Number(
        (nextWidthMm * (image.height / Math.max(1, image.width))).toFixed(1),
      );
      setCurrentSeal({
        ...latestSeal,
        config: {
          ...latestSeal.config,
          ...image,
          physicalWidthMm: nextWidthMm,
          physicalHeightMm: nextHeightMm,
        },
      });
      setImageImportStatus("idle");
    } catch {
      if (seq !== importSeqRef.current) return;
      setImageImportStatus("error");
    }
  }, [setCurrentSeal]);

  // Keyboard shortcuts: Cmd/Ctrl+Z (Undo), Cmd/Ctrl+Shift+Z / Ctrl+Y (Redo).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const target = event.target as HTMLElement | null;
      const inTextField =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;
      const key = event.key.toLowerCase();
      if (!inTextField && key === "z") {
        event.preventDefault();
        if (event.shiftKey) handleRedo();
        else handleUndo();
      } else if (!inTextField && key === "y") {
        event.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleUndo, handleRedo]);

  const resolveSealForEditorOutput = useCallback(
    (source: SealTemplate, forExport: boolean): SealTemplate => {
      if (source.type === "imported") return source;
      const dateLocale = resolveSealDateLocale(source.config, effectiveLang);
      const isAutoToday =
        (source.config.autoTodayDate ?? Boolean(source.config.dateBand)) ||
        source.config.autoUpdateDateOnStamp === true;
      const manualDate =
        !isAutoToday && source.config.date
          ? parseSealDate(source.config.date, source.config.dynamicDateFormat)
          : null;
      const offsetDays = source.config.dateOffsetDays ?? 0;
      const resolvedBaseDate =
        !isAutoToday && manualDate && offsetDays !== 0
          ? addDays(manualDate, -offsetDays)
          : (manualDate ?? new Date());
      const sampleApprover =
        !forExport && !defaultApprover.trim()
          ? effectiveLang === "de"
            ? "A. Weber"
            : effectiveLang === "fr"
              ? "C. Martin"
              : effectiveLang === "ja"
                ? "佐藤"
                : effectiveLang === "ko"
                  ? "김민수"
                  : effectiveLang === "zh-CN"
                    ? "张伟"
                    : effectiveLang === "zh-TW"
                      ? "陳明華"
                      : "J. SMITH"
          : defaultApprover;
      return resolveSealForStamping(source, resolvedBaseDate, dateLocale, {
        ...(manualDate ? { forceDate: resolvedBaseDate } : {}),
        approver: sampleApprover,
        department: defaultDepartment,
        keepEmptyPlaceholders: !forExport,
      });
    },
    [defaultApprover, defaultDepartment, effectiveLang],
  );

  const previewSeal = useMemo(
    () => (seal ? resolveSealForEditorOutput(seal, false) : null),
    [seal, resolveSealForEditorOutput],
  );

  if (loadStatus === "loading") return <SealEditorSkeleton label={t("sealEditor.loading")} />;
  if (loadStatus === "error" || !seal) {
    const backTarget = nav.getBackTarget(sealsPathForLocale(effectiveLang));
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div
          data-testid="seal-editor-error"
          className="surface w-full max-w-md space-y-5 p-6 text-center"
        >
          <p className="eyebrow">Easy Seal</p>
          <div className="space-y-2">
            <h1 className="font-seal-heading text-xl font-semibold text-foreground">
              {t("sealEditor.loadError")}
            </h1>
            <p className="text-xs text-muted-foreground">
              ID: {idParam}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {backTarget.source !== "fallback" && (
              <button
                type="button"
                data-testid="error-back-btn"
                className="btn-primary px-4 py-2 text-xs"
                onClick={() => nav.goBack({ bypassGuard: true })}
              >
                {t("common.back")}
              </button>
            )}
            <button
              type="button"
              data-testid="error-seals-btn"
              className={backTarget.source === "fallback" ? "btn-primary px-4 py-2 text-xs" : "btn-secondary px-4 py-2 text-xs"}
              onClick={() => nav.goToSeals({ bypassGuard: true })}
            >
              {t("sealEditor.backToList")}
            </button>
            <button
              type="button"
              data-testid="error-new-btn"
              className="btn-secondary px-4 py-2 text-xs"
              onClick={() => nav.goToEditor({ id: "new", returnTo: null }, { bypassGuard: true })}
            >
              {t("sealEditor.createNew", "New Stamp")}
            </button>
            <button
              type="button"
              data-testid="error-home-btn"
              className="btn-ghost px-4 py-2 text-xs"
              onClick={() => nav.goHome({ bypassGuard: true })}
            >
              {t("sealEditor.backHome", t("nav.home"))}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const importingImage = imageImportStatus === "processing";
  const missingImage = seal.type === "imported" && !seal.config.importedImage;
  const canSave = !isPending && !saving && !importingImage && !missingImage;

  const preservedReturnTo = sanitizeReturnTo(searchParams.get("returnTo"), {
    currentPathname: editorPath,
    disallowSameWorkspace: true,
  });

  const getSaveValidationError = (): string | null => {
    if (isPending) {
      return t("sealEditor.saveFailed");
    }
    if (importingImage) {
      return t("sealEditor.importingWait", "Image is still processing. Please wait and try again.");
    }
    if (missingImage) {
      return t("sealEditor.imageRequired", "Please import a stamp image before saving.");
    }
    if (!seal.name.trim()) {
      return t("sealEditor.nameRequired", "Please enter a stamp name");
    }
    return null;
  };

  class SealValidationError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "SealValidationError";
    }
  }

  class SealLimitError extends Error {
    constructor(message: string) {
      super(message);
      this.name = "SealLimitError";
    }
  }

  const sealLimitReachedForNew =
    !seal.id && isSavedSealLimitReached(savedSealCount, hasVerifiedVip, 1);

  const formatSealLimitMessage = () =>
    t(
      "billing.sealLimitError",
      "Free plan allows up to {limit} saved stamps. Upgrade to Web Pro for unlimited stamps.",
    ).replace("{limit}", String(FREE_MAX_SAVED_SEALS));

  const saveCurrentSeal = async (options?: {
    force?: boolean;
    saveAsCopy?: boolean;
    skipUrlReplace?: boolean;
  }): Promise<number | undefined> => {
    const validationError = getSaveValidationError();
    if (validationError) {
      throw new SealValidationError(validationError);
    }
    const trimmedName = seal.name.trim();
    const previewUrl = canvasRef.current?.exportThumbnailDataUrl(256)
      ?? (seal.type === "imported" ? seal.config.importedImage : undefined);
    const payload = { ...seal, name: trimmedName, iosConfig: undefined, previewUrl };
    if (seal.id && !options?.saveAsCopy) {
      const updated = await updateSeal(seal.id, payload, {
        expectedUpdatedAt: loadedUpdatedAtRef.current,
        force: options?.force,
      });
      if (seal.name !== trimmedName) {
        skipHistoryRef.current = true;
        setCurrentSeal({ ...seal, name: trimmedName, updatedAt: updated.updatedAt });
      }
      loadedUpdatedAtRef.current = updated.updatedAt;
      markDirty(false);
      clearEditorDraft(contextKey);
      setRestoredDraftNotice(false);
      setConflictState(null);
      return seal.id;
    }
    const existingCount = await db.seals.count();
    setSavedSealCount(existingCount);
    if (isSavedSealLimitReached(existingCount, hasVerifiedVip, 1)) {
      throw new SealLimitError(formatSealLimitMessage());
    }
    const copyName = options?.saveAsCopy
      ? `${trimmedName} - ${t("sealEditor.copySuffix")}`
      : trimmedName;
    const id = await addSeal({
      name: copyName,
      ...(seal.nameKey ? { nameKey: seal.nameKey } : {}),
      ...(seal.group?.trim() ? { group: seal.group.trim() } : {}),
      type: seal.type,
      config: seal.config,
      previewUrl,
    });
    const saved = await db.seals.get(id);
    skipHistoryRef.current = true;
    const nextSeal = saved ?? { ...payload, id, name: copyName };
    setCurrentSeal(nextSeal);
    loadedUpdatedAtRef.current = nextSeal.updatedAt;
    markDirty(false);
    clearEditorDraft(contextKey);
    setRestoredDraftNotice(false);
    setConflictState(null);
    if (!options?.skipUrlReplace) {
      justSavedIdRef.current = String(id);
      markPendingReplaceNavigation();
      router.replace(
        sealEditorPathForLocale(effectiveLang, {
          id,
          returnTo: preservedReturnTo,
        }),
      );
    }
    return id;
  };

  const handleSave = async (options?: { force?: boolean; saveAsCopy?: boolean }) => {
    if (isPending || saving) return;
    const validationError = getSaveValidationError();
    if (validationError) {
      showSaveNotice("error", validationError);
      return;
    }
    setSaving(true);
    try {
      await saveCurrentSeal(options);
      showSaveNotice("success", t("sealEditor.saved"));
      void import("@/store/useLocalFolderStore")
        .then(({ useLocalFolderStore }) =>
          useLocalFolderStore.getState().maybePromptAfterSave("seal"),
        )
        .catch(() => {});
    } catch (error) {
      if (error instanceof SealValidationError) {
        showSaveNotice("error", error.message);
        return;
      }
      if (error instanceof SealLimitError || error instanceof SealLimitExceededError) {
        showSaveNotice("error", formatSealLimitMessage());
        openSyncModal("sealLimit");
        return;
      }
      if (error instanceof SealConflictError) {
        setConflictState({ type: "modified", latestSeal: error.latestSeal });
        return;
      }
      if (
        seal.id !== undefined &&
        error instanceof Error &&
        error.message === t("errors.sealNotFound")
      ) {
        setConflictState({ type: "deleted" });
        return;
      }
      console.error(error);
      showSaveNotice("error", t("sealEditor.saveFailed"));
    } finally { setSaving(false); }
  };

  const handleReloadLatestSeal = () => {
    if (conflictState?.type !== "modified") return;
    const latest = conflictState.latestSeal;
    skipHistoryRef.current = true;
    setCurrentSeal(latest);
    loadedUpdatedAtRef.current = latest.updatedAt;
    markDirty(false);
    clearEditorDraft(contextKey);
    setRestoredDraftNotice(false);
    resetHistory(latest);
    setConflictState(null);
  };

  const handleSaveAndSignPdf = async () => {
    if (isPending || saving) return;
    const validationError = getSaveValidationError();
    if (validationError) {
      showSaveNotice("error", validationError);
      return;
    }
    setSaving(true);
    try {
      await saveCurrentSeal({ skipUrlReplace: true });
      const backResolution = nav.getBackTarget();
      const targetPathname = cleanPathname(
        new URL(backResolution.target, "https://easyseal.local").pathname,
      );
      if (targetPathname === "/pdf-signer") {
        nav.navigateWithGuard(localizeInternalUrl(backResolution.target, effectiveLang), {
          bypassGuard: true,
          replace: true,
        });
      } else {
        nav.navigateWithGuard(pdfPathForLocale(effectiveLang), { bypassGuard: true });
      }
    } catch (error) {
      if (error instanceof SealValidationError) {
        showSaveNotice("error", error.message);
        return;
      }
      if (error instanceof SealLimitError || error instanceof SealLimitExceededError) {
        showSaveNotice("error", formatSealLimitMessage());
        openSyncModal("sealLimit");
        return;
      }
      if (error instanceof SealConflictError) {
        setConflictState({ type: "modified", latestSeal: error.latestSeal });
        return;
      }
      console.error(error);
      showSaveNotice("error", t("sealEditor.saveFailed"));
    } finally { setSaving(false); }
  };

  const widthMm = seal.config.physicalWidthMm;
  const exportDims = computePngExportDimensions({
    width: seal.config.width,
    height: seal.config.height,
    physicalWidthMm: seal.config.physicalWidthMm,
    physicalHeightMm: seal.config.physicalHeightMm,
    exportDpi,
  });
  const exportScale =
    seal.config.width > 0 ? exportDims.pixelWidth / seal.config.width : 1;
  const exportSealBlob = (exportSeal: SealTemplate) =>
    canvasRef.current?.exportAsBlob(exportScale, exportSeal, {
      width: exportDims.pixelWidth,
      height: exportDims.pixelHeight,
    });

  const handleExport = async () => {
    if (exporting) return;
    if (!hasVerifiedVip && isProExportDpi(exportDpi)) {
      openSyncModal("highDpi");
      return;
    }
    setExporting(true);
    try {
      const exportSeal = resolveSealForEditorOutput(seal, true);
      const rawBlob = await exportSealBlob(exportSeal);
      if (!rawBlob) { alert(t("sealEditor.rendering")); return; }
      const dpiBlob = await applyPngDpiToBlob(rawBlob, exportDims.effectiveDpi);
      const safeName = sanitizeDownloadFilename(seal.name, "seal");
      const sizeTag = widthMm && widthMm > 0 ? `-${widthMm}mm` : "";
      downloadBlob(dpiBlob, `${safeName}${sizeTag}-${exportDims.effectiveDpi}dpi.png`);
      setExportSuccessOpen(true);
    } finally {
      setExporting(false);
    }
  };

  const handleCopyPng = async () => {
    if (!hasVerifiedVip && isProExportDpi(exportDpi)) {
      openSyncModal("highDpi");
      return;
    }
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        setCopyToast(t("sealEditor.copyPngUnsupported"));
        return;
      }
      const exportSeal = resolveSealForEditorOutput(seal, true);
      const rawBlob = await exportSealBlob(exportSeal);
      if (!rawBlob) {
        alert(t("sealEditor.rendering"));
        return;
      }
      const blob = await applyPngDpiToBlob(rawBlob, exportDims.effectiveDpi);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setCopyToast(t("sealEditor.copiedPng"));
      window.setTimeout(() => {
        setCopyToast((prev) => (prev === t("sealEditor.copiedPng") ? null : prev));
      }, 4000);
    } catch {
      setCopyToast(t("sealEditor.copyPngUnsupported"));
    }
  };

  const handleExportSvg = async () => {
    if (seal.type === "imported") return;
    if (!hasVerifiedVip) {
      openSyncModal("vectorExport");
      return;
    }
    const { renderSealToSvg } = await import("@/lib/seal-svg");
    const exportSeal = resolveSealForEditorOutput(seal, true);
    const svg = renderSealToSvg(exportSeal, {
      mirror: mirrorSvg,
      usePhysicalMm: true,
      siteUrl: typeof window !== "undefined" ? window.location.origin : undefined,
    });
    const safeName = sanitizeDownloadFilename(seal.name, "seal");
    downloadBlob(
      new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
      `${safeName}${mirrorSvg ? "-mirror" : ""}.svg`,
    );
  };

  const handleCopyShareLink = async () => {
    if (seal.type === "imported") return;
    const cfg = seal.config;
    const shape =
      seal.type === "oval"
        ? "oval"
        : seal.type === "square"
          ? "square"
          : seal.type === "rectangle"
            ? "rectangle"
            : seal.type === "triangle"
              ? "triangle"
              : "circle";
    const origin = (
      typeof window !== "undefined" ? window.location.origin : "https://seal.oncebench.com"
    ).replace(/\/+$/, "");
    const presetToken = encodeSealPreset({
      locale: effectiveLang,
      shape,
      name: seal.name,
      mainText: cfg.mainText,
      innerRingText: cfg.innerRingText,
      subText: cfg.subText,
      code: cfg.code,
      date: cfg.date,
      color: cfg.color,
      borderColor: cfg.borderColor,
      fontFamily: cfg.mainTextConfig?.fontFamily,
      centerIcon:
        cfg.centerIcon === "star" ||
        cfg.centerIcon === "crown" ||
        cfg.centerIcon === "shieldCheck" ||
        cfg.centerIcon === "globe" ||
        cfg.centerIcon === "gear" ||
        cfg.centerIcon === "scale"
          ? cfg.centerIcon
          : "none",
      carvingStyle: cfg.carvingStyle,
      frameStyle: cfg.frameStyle,
      distressed: cfg.distressed,
      outlineText: cfg.outlineText,
      width: cfg.width,
      height: cfg.height,
      borderWidth: cfg.borderWidth,
      physicalWidthMm: cfg.physicalWidthMm,
      physicalHeightMm: cfg.physicalHeightMm,
      lockPhysicalSize: cfg.lockPhysicalSize,
      doubleOuterRing: cfg.doubleOuterRing,
      innerRing: cfg.innerRing,
      outerRingStyle: cfg.outerRingStyle,
      bannerStyle: cfg.bannerStyle,
      bannerVariant: cfg.bannerVariant,
      bannerAngle: cfg.bannerAngle,
      outerRingTeeth: cfg.outerRingTeeth,
      innerRingRatio: cfg.innerRingRatio,
      innerRingStyle: cfg.innerRingStyle,
      ringSeparators: cfg.ringSeparators,
      mainFontSize: cfg.mainTextConfig?.fontSize,
      subFontSize: cfg.subTextConfig?.fontSize,
      codeFontSize: cfg.codeConfig?.fontSize,
      dateFontSize: cfg.dateConfig?.fontSize,
      mainInset: cfg.mainTextConfig?.inset,
      codeInset: cfg.codeConfig?.inset,
      tableRows: cfg.tableRows,
    });
    const shareUrl = `${origin}${sealEditorPathForLocale(effectiveLang)}?preset=${presetToken}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      window.prompt(t("sealEditor.shareLinkPrompt", "Copy shareable preset link:"), shareUrl);
    }
  };

  const handleExportDxf = async () => {
    if (seal.type === "imported") return;
    if (!hasVerifiedVip) {
      openSyncModal("vectorExport");
      return;
    }
    const { renderSealToDxf } = await import("@/lib/seal-dxf");
    const exportSeal = resolveSealForEditorOutput(seal, true);
    const dxf = renderSealToDxf(exportSeal, { mirror: mirrorSvg });
    const safeName = sanitizeDownloadFilename(seal.name, "seal");
    downloadBlob(
      new Blob([dxf], { type: "application/dxf;charset=utf-8" }),
      `${safeName}${mirrorSvg ? "-mirror" : ""}.dxf`,
    );
  };

  const applyNewBlank = () => {
    importSeqRef.current += 1;
    setImageImportStatus("idle");
    loadedUpdatedAtRef.current = undefined;
    markDirty(false);
    clearEditorDraft(contextKey);
    setRestoredDraftNotice(false);
    setConflictState(null);
    void setCurrentSealById("new", effectiveLang).then(() => {
      resetHistory(useSealStore.getState().currentSeal);
    });
  };

  const applyTemplateSeal = (template: SealTemplate) => {
    const templateName = template.nameKey
      ? t(`templates.${template.nameKey}`, template.name)
      : template.name;
    loadedUpdatedAtRef.current = undefined;
    markDirty(false);
    clearEditorDraft(contextKey);
    setRestoredDraftNotice(false);
    setConflictState(null);
    const nextSeal: SealTemplate = {
      ...template,
      id: undefined,
      name: `${templateName} - ${t("sealEditor.copySuffix")}`,
    };
    setCurrentSeal(nextSeal);
    resetHistory(nextSeal);
  };

  const handleNewBlankClick = () => {
    if (isDirtyRef.current) {
      setPendingAction({ type: "new-blank" });
      setUnsavedDialogError(null);
      return;
    }
    applyNewBlank();
  };

  const handleTemplateSelect = (template: SealTemplate | null) => {
    setShowTemplates(false);
    if (!template) return;
    if (isDirtyRef.current) {
      setPendingAction({ type: "apply-template", template });
      setUnsavedDialogError(null);
      return;
    }
    applyTemplateSeal(template);
  };

  const executePendingAction = (action: PendingEditorAction) => {
    if (action.type === "navigate") {
      nav.executeNavigation(action.nav);
    } else if (action.type === "new-blank") {
      applyNewBlank();
    } else if (action.type === "apply-template") {
      applyTemplateSeal(action.template);
    }
  };

  const handleUnsavedSaveAndLeave = async () => {
    if (!pendingAction || isPending || saving) return;
    const validationError = getSaveValidationError();
    if (validationError) {
      setUnsavedDialogError(validationError);
      return;
    }
    setSaving(true);
    setUnsavedDialogError(null);
    try {
      await saveCurrentSeal({ skipUrlReplace: true });
      const next = pendingAction;
      setPendingAction(null);
      executePendingAction(next);
    } catch (error) {
      if (error instanceof SealValidationError) {
        setUnsavedDialogError(error.message);
        return;
      }
      if (error instanceof SealLimitError) {
        setPendingAction(null);
        setUnsavedDialogError(null);
        showSaveNotice("error", error.message);
        openSyncModal("sealLimit");
        return;
      }
      if (error instanceof SealConflictError) {
        setConflictState({ type: "modified", latestSeal: error.latestSeal });
        setUnsavedDialogError(t("sealEditor.conflictTitle", "This seal was modified in another tab"));
        return;
      }
      if (
        seal.id !== undefined &&
        error instanceof Error &&
        error.message === t("errors.sealNotFound")
      ) {
        setConflictState({ type: "deleted" });
        setUnsavedDialogError(t("sealEditor.conflictDeletedTitle", "This seal was deleted in another tab"));
        return;
      }
      console.error(error);
      setUnsavedDialogError(t("sealEditor.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const handleUnsavedDiscard = () => {
    if (!pendingAction || saving) return;
    const next = pendingAction;
    clearEditorDraft(contextKey);
    markDirty(false);
    setRestoredDraftNotice(false);
    setPendingAction(null);
    setUnsavedDialogError(null);
    executePendingAction(next);
  };

  const toolbarPhysicalDim = formatSealPhysicalDimensions(
    seal.config,
    effectiveLang === "en",
  );

  return (
    <div className="flex min-h-screen w-full max-w-full flex-col overflow-x-clip bg-canvas md:grid md:h-screen md:grid-cols-[minmax(0,1fr)_360px] md:grid-rows-[48px_minmax(0,1fr)]">
      {/* macOS Native Unified Top Toolbar */}
      <header className="sticky top-0 z-20 flex h-12 min-w-0 max-w-full shrink-0 items-center justify-between gap-1.5 overflow-hidden border-b border-border bg-card px-2.5 sm:gap-2 sm:px-4 md:static md:col-span-2 print:hidden">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
          <button
            className="btn-ghost h-8 shrink-0 whitespace-nowrap px-1.5 text-xs sm:px-2"
            type="button"
            data-testid="editor-back-btn"
            onClick={() => nav.goBack({ fallback: homePathForLocale(effectiveLang) })}
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t("common.back")}</span>
          </button>
          <button
            type="button"
            data-testid="editor-home-btn"
            aria-label={t("nav.home")}
            title={t("nav.home")}
            onClick={() => nav.goHome()}
            className="btn-ghost h-8 shrink-0 gap-1.5 whitespace-nowrap px-1.5 text-xs font-semibold tracking-tight text-foreground sm:px-2"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-56.c1df9863.webp"
              srcSet="/logo-56.c1df9863.webp 1x, /logo-112.0cbcae1d.webp 2x"
              alt=""
              width={20}
              height={20}
              decoding="async"
              className="h-5 w-5 shrink-0 rounded-[4px]"
            />
            <span className="hidden lg:inline">Easy Seal</span>
          </button>
          <span className="h-4 w-px shrink-0 bg-border" aria-hidden="true" />
          <h1 className="min-w-0 flex-1 truncate text-xs font-medium tracking-tight text-foreground sm:text-sm">
            {seal.name.trim() || t("sealEditor.title")}
          </h1>
          {hasUnsavedChanges && (
            <span
              data-testid="editor-dirty-indicator"
              title={t("unsaved.title", "Unsaved changes")}
              aria-label={t("unsaved.title", "Unsaved changes")}
              className="h-2 w-2 shrink-0 rounded-full bg-vermilion-ink"
            />
          )}
        </div>

        <div className="hidden items-center gap-3 md:flex">
          <div className="inline-flex items-center rounded-[6px] border border-border bg-card p-0.5">
            <button
              type="button"
              className="btn-ghost h-7 w-7 p-0 disabled:opacity-35"
              onClick={handleUndo}
              disabled={!canUndo}
              title={`${t("signature.undo")} (Ctrl+Z)`}
              aria-label={t("signature.undo")}
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn-ghost h-7 w-7 p-0 disabled:opacity-35"
              onClick={handleRedo}
              disabled={!canRedo}
              title={`${t("editorExtra.redo", "Redo")} (Ctrl+Shift+Z)`}
              aria-label={t("editorExtra.redo", "Redo")}
            >
              <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            {seal.config.width}×{seal.config.height} px
            {toolbarPhysicalDim ? ` · ${toolbarPhysicalDim}` : ""}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          <div className="flex items-center gap-0.5 md:hidden">
            <button
              type="button"
              className="btn-ghost h-7 w-7 p-0 disabled:opacity-35"
              onClick={handleUndo}
              disabled={!canUndo}
              title={`${t("signature.undo")} (Ctrl+Z)`}
              aria-label={t("signature.undo")}
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="btn-ghost h-7 w-7 p-0 disabled:opacity-35"
              onClick={handleRedo}
              disabled={!canRedo}
              title={`${t("editorExtra.redo", "Redo")} (Ctrl+Shift+Z)`}
              aria-label={t("editorExtra.redo", "Redo")}
            >
              <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            className="btn-secondary hidden h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-[6px] px-3 text-xs sm:inline-flex"
            onClick={() => void handleSave()}
            disabled={!canSave}
            title={sealLimitReachedForNew ? formatSealLimitMessage() : undefined}
          >
            {sealLimitReachedForNew && <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />}
            {saving ? t("sealEditor.saving") : t("sealEditor.save")}
          </button>
          <button
            type="button"
            className="btn-primary h-8 shrink-0 whitespace-nowrap rounded-[6px] px-2.5 text-xs sm:px-3"
            onClick={() => void handleExport()}
            disabled={importingImage || missingImage}
          >
            {t("sealEditor.exportPng")}
          </button>
        </div>
      </header>

      {/* Silver-Gray #F5F5F7 Canvas Stage */}
      <section
        data-seal-editor-print-stage
        className="sticky top-12 z-10 relative flex h-[32dvh] min-h-[180px] min-w-0 items-center justify-center overflow-hidden border-b border-border bg-canvas p-3 md:relative md:top-auto md:grid md:h-auto md:min-h-0 md:place-items-center md:border-b-0 md:p-12"
      >
        <div
          data-seal-editor-print-card
          className="surface-paper relative flex aspect-square h-full min-h-0 max-h-full max-w-full items-center justify-center overflow-hidden rounded-[12px] p-4 sm:p-5 md:h-auto md:w-[min(100%,calc(100dvh-10rem),32rem)] md:p-10"
        >
          <SealCanvas ref={canvasRef} seal={previewSeal ?? seal} />
        </div>
        <div
          data-testid="editor-output-dims-badge"
          className="pointer-events-none absolute bottom-2.5 right-3 hidden rounded-[6px] border border-border bg-card/90 px-2 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground backdrop-blur-sm md:inline-flex print:hidden"
        >
          {exportDims.pixelWidth}×{exportDims.pixelHeight} px · {exportDims.effectiveDpi} DPI
          {toolbarPhysicalDim ? ` · ${toolbarPhysicalDim}` : ""}
        </div>
      </section>

      {/* Right macOS Inspector Sidebar */}
      <aside className="flex min-h-0 min-w-0 max-w-full flex-col overflow-x-clip bg-card md:border-l md:border-border print:hidden">
        <div className="min-w-0 flex-1 overflow-y-auto overflow-x-hidden p-4 pb-6 sm:p-5 sm:pb-6">
          <div className="min-w-0 space-y-5">
            {restoredDraftNotice && (
              <div
                role="status"
                data-testid="editor-draft-restored"
                className="flex items-center justify-between gap-2 rounded-[8px] border border-border bg-muted px-3 py-2 text-xs text-foreground"
              >
                <span className="min-w-0">{t("unsaved.draftRestored", "Restored unsaved draft")}</span>
                <button
                  type="button"
                  aria-label={t("common.close")}
                  onClick={() => setRestoredDraftNotice(false)}
                  className="btn-ghost h-6 w-6 shrink-0 p-0"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
            {saveNotice && (
              <div
                role={saveNotice.tone === "error" ? "alert" : "status"}
                data-testid="editor-save-toast"
                className={`rounded-[8px] border px-3 py-2 text-xs ${
                  saveNotice.tone === "error"
                    ? "border-vermilion-300 bg-vermilion-ink/5 text-vermilion-ink"
                    : "border-border bg-muted text-foreground"
                }`}
              >
                {saveNotice.text}
              </div>
            )}
            {conflictState && (
              <div
                role="alert"
                className="space-y-2 rounded-[8px] border border-border-strong bg-muted p-3 text-xs text-foreground"
              >
                <div className="flex items-start gap-2 font-medium">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-vermilion-ink" />
                  <span>
                    {conflictState.type === "deleted"
                      ? t("sealEditor.conflictDeletedTitle", "This seal was deleted in another tab")
                      : t("sealEditor.conflictTitle", "This seal was modified in another tab")}
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  {conflictState.type === "deleted"
                    ? t(
                        "sealEditor.conflictDeletedDesc",
                        "Save your current design as a new seal copy so you do not lose your edits.",
                      )
                    : t(
                        "sealEditor.conflictDesc",
                        "Reload the latest saved version, save your edits as a new copy, or overwrite anyway.",
                      )}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {conflictState.type === "modified" && (
                    <button
                      type="button"
                      onClick={handleReloadLatestSeal}
                      className="rounded-[6px] border border-border bg-card px-2 py-1 text-[11px] font-medium hover:bg-canvas"
                    >
                      {t("sealEditor.conflictReload", "Reload latest")}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleSave({ saveAsCopy: true })}
                    disabled={!canSave}
                    className="rounded-[6px] border border-border bg-card px-2 py-1 text-[11px] font-medium hover:bg-canvas"
                  >
                    {t("sealEditor.conflictSaveCopy", "Save as copy")}
                  </button>
                  {conflictState.type === "modified" && (
                    <button
                      type="button"
                      onClick={() => void handleSave({ force: true })}
                      disabled={!canSave}
                      className="rounded-[6px] border border-vermilion-300 bg-card px-2 py-1 text-[11px] font-medium text-vermilion-ink hover:bg-canvas"
                    >
                      {t("sealEditor.conflictOverwrite", "Overwrite anyway")}
                    </button>
                  )}
                </div>
              </div>
            )}
            {showTemplates ? (
              <TemplateSelector onSelect={handleTemplateSelect} locale={effectiveLang} />
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    className="btn-secondary min-w-0 px-3 py-2 text-xs"
                    onClick={() => setShowTemplates(true)}
                    disabled={importingImage || saving}
                  >
                    {t("sealEditor.selectTemplate")}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary min-w-0 px-3 py-2 text-xs"
                    onClick={handleNewBlankClick}
                    disabled={importingImage || saving}
                  >
                    {t("sealEditor.newBlank")}
                  </button>
                </div>
                <fieldset disabled={importingImage || saving} className="min-w-0 border-t border-border pt-4">
                  <SealControls seal={seal} onImportImage={handleImportImage} locale={effectiveLang} />
                </fieldset>
                {seal.type === "imported" && imageImportStatus !== "idle" && (
                  <p role="status" className="text-xs text-muted-foreground">
                    {imageImportStatus === "processing" && t("editorExtra.processingImage")}
                    {imageImportStatus === "noInk" && t("editorExtra.noRedInk")}
                    {imageImportStatus === "error" && t("editorExtra.imageImportFailed")}
                  </p>
                )}
                {effectiveLang === "ja" && (
                  <p className="border-t border-border pt-3 text-[10px] leading-relaxed text-muted-foreground">
                    {t("common.complianceNote")}
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {!showTemplates && (
          <div className="space-y-2 border-t border-border bg-card px-4 py-3.5 sm:px-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">{t("sealEditor.exportDpi")}</span>
              <div className="flex items-center gap-1">
                {EXPORT_DPI_OPTIONS.map((dpi) => {
                  const locked = !hasVerifiedVip && isProExportDpi(dpi);
                  return (
                    <button
                      key={dpi}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          openSyncModal("highDpi");
                          return;
                        }
                        setExportDpi(dpi);
                      }}
                      title={
                        locked
                          ? t("billing.highDpiProTip", "600 / 1200 DPI print-grade export requires Web Pro")
                          : undefined
                      }
                      className={`inline-flex items-center gap-0.5 rounded-[6px] border px-1.5 py-0.5 font-mono text-[11px] transition-colors ${
                        exportDpi === dpi
                          ? "border-[#191919] bg-[#191919] text-white"
                          : "text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      {dpi}
                      {locked && <Lock className="h-2.5 w-2.5 shrink-0 opacity-75" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-muted-foreground">
              <span>{exportDims.pixelWidth} × {exportDims.pixelHeight} px</span>
              <span>
                {toolbarPhysicalDim ? `${toolbarPhysicalDim} · ` : ""}
                {exportDims.effectiveDpi} DPI
              </span>
            </div>
            {seal.type !== "imported" && (
              <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={mirrorSvg}
                  onChange={(e) => setMirrorSvg(e.target.checked)}
                />
                <span>{t("sealEditor.mirrorSvg", "Mirror SVG (for physical stamp engraving)")}</span>
              </label>
            )}
            <button
              type="button"
              className="btn-primary w-full py-2 text-xs font-medium"
              onClick={() => void handleCopyPng()}
              disabled={importingImage || missingImage}
            >
              {t("sealEditor.copyPng")}
            </button>
            {copyToast && (
              <p role="status" className="rounded-[6px] border bg-muted px-2.5 py-1.5 text-[11px] leading-relaxed text-foreground">
                {copyToast}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-secondary inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap px-2.5 py-2 text-xs"
                onClick={() => void handleSave()}
                disabled={!canSave}
                title={sealLimitReachedForNew ? formatSealLimitMessage() : undefined}
              >
                {sealLimitReachedForNew && <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />}
                {saving ? t("sealEditor.saving") : t("sealEditor.save")}
              </button>
              <button
                type="button"
                className="btn-secondary min-w-0 flex-1 whitespace-nowrap px-2.5 py-2 text-xs"
                onClick={() => void handleExport()}
                disabled={importingImage || missingImage}
              >
                {t("sealEditor.exportPng")}
              </button>
              {seal.type !== "imported" && (
                <>
                  <button
                    type="button"
                    className="btn-secondary inline-flex shrink-0 items-center gap-1 px-2.5 py-2 text-xs"
                    onClick={handleExportSvg}
                    disabled={importingImage}
                    title={
                      !hasVerifiedVip
                        ? t("billing.vectorProTip", "SVG / DXF vector export requires Web Pro")
                        : seal.config.distressed
                          ? t(
                              "sealEditor.svgDistressedHint",
                              "Vector SVG omits distressed ink texture; use PNG to preserve distressed effect.",
                            )
                          : undefined
                    }
                  >
                    {!hasVerifiedVip && <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />}
                    SVG
                  </button>
                  <button
                    type="button"
                    className="btn-secondary inline-flex shrink-0 items-center gap-1 px-2.5 py-2 text-xs"
                    onClick={handleExportDxf}
                    disabled={importingImage}
                    title={
                      !hasVerifiedVip
                        ? t("billing.vectorProTip", "SVG / DXF vector export requires Web Pro")
                        : t("sealEditor.exportDxfTip", "Export AutoCAD R12 DXF (1:1 mm) for laser engraving")
                    }
                  >
                    {!hasVerifiedVip && <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />}
                    DXF
                  </button>
                </>
              )}
            </div>
            {seal.type !== "imported" && seal.config.distressed && (
              <p className="text-[10px] leading-relaxed text-muted-foreground">
                {t(
                  "sealEditor.svgDistressedHint",
                  "Vector SVG omits distressed ink texture; use PNG to preserve distressed effect.",
                )}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                className="btn-secondary inline-flex min-w-0 flex-1 items-center justify-center gap-1 py-2 text-xs"
                onClick={handleSaveAndSignPdf}
                disabled={!canSave}
                title={sealLimitReachedForNew ? formatSealLimitMessage() : undefined}
              >
                {sealLimitReachedForNew && <Lock className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />}
                {t("sealEditor.saveAndSignPdf")}
              </button>
              {seal.type !== "imported" && (
                <button
                  type="button"
                  className="btn-secondary inline-flex shrink-0 items-center gap-1 px-2.5 py-2 text-xs"
                  onClick={() => void handleCopyShareLink()}
                  title={t("sealEditor.sharePresetLink", "Copy shareable preset link")}
                  aria-label={t("sealEditor.sharePresetLink", "Copy shareable preset link")}
                >
                  {shareCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>{t("sealEditor.shareLinkCopied", "Copied")}</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" />
                      <span>{t("sealEditor.shareLink", "Share")}</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </aside>
      {exportSuccessOpen && (
        <ExportSuccessDialog
          open
          message={t("promo.pngExported")}
          onClose={closeExportSuccess}
          locale={language}
        />
      )}
      <UnsavedChangesDialog
        open={pendingAction !== null}
        description={t(
          "unsaved.descriptionSeal",
          "You have unsaved edits to this stamp. Save before leaving?",
        )}
        saving={saving}
        errorMessage={unsavedDialogError}
        locale={effectiveLang}
        onSaveAndLeave={handleUnsavedSaveAndLeave}
        onDiscardAndLeave={handleUnsavedDiscard}
        onCancel={() => {
          if (saving) return;
          setPendingAction(null);
          setUnsavedDialogError(null);
        }}
      />
    </div>
  );
}
