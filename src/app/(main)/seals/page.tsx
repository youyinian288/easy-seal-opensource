"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useShallow } from "zustand/react/shallow";
import { SealLimitExceededError, useSealStore } from "@/store/useSealStore";
import { useSettingStore } from "@/store/useSettingStore";
import { formatDateTime } from "@/utils/date";
import { downloadBlob } from "@/utils/download";
import { db } from "@/lib/db";
import { dedupeSealName, parseSealsBackup } from "@/lib/seal-backup";
import { buildSealPack, parseSealPack, serializeSealPack } from "@/lib/seal-pack";
import "@/components/shared/locale-loaders/LocaleLoaderZhCN";
import { useI18n } from "@/hooks/useI18n";
import {
  Search,
  Filter,
  Grid3X3,
  List,
  Plus,
  Edit3,
  Trash2,
  Circle,
  RefreshCw,
  Copy,
  Crown,
  Download,
  Lock,
  Upload,
} from "lucide-react";
import { SealPreview } from "@/components/seal-preview/SealPreview";
import { SEAL_EDITOR_PATHS, TEMPLATES_INDEX_PATHS } from "@/lib/locale-paths";
import {
  FREE_MAX_SAVED_SEALS,
  isSavedSealLimitReached,
} from "@/lib/pro-entitlements";
import type { SealTemplate } from "@/types";

const QUICK_START_KEYS = [
  "companyWithCode",
  "contractWithCode",
  "invoiceTaxId",
  "nameSquare",
];

type ViewMode = "grid" | "list";
type SortOption = "name" | "date";

function sanitizeFilenamePart(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\x00-\x1f]+/g, "-")
    .trim()
    .replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}

export default function SealListPage() {
  const router = useRouter();
  const { t, language } = useI18n();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedGroup, setSelectedGroup] = useState<string>("__all__");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [sortBy, setSortBy] = useState<SortOption>("date");
  const [showInitialSpinner, setShowInitialSpinner] = useState(false);
  const [packStatus, setPackStatus] = useState<string | null>(null);
  const packInputRef = useRef<HTMLInputElement>(null);

  const {
    seals,
    isLoading,
    error,
    clearError,
    loadSeals,
    addSeal,
    addSealsBulk,
    deleteSeal,
  } = useSealStore(
    useShallow((s) => ({
      seals: s.seals,
      isLoading: s.isLoading,
      error: s.error,
      clearError: s.clearError,
      loadSeals: s.loadSeals,
      addSeal: s.addSeal,
      addSealsBulk: s.addSealsBulk,
      deleteSeal: s.deleteSeal,
    })),
  );
  const coordinatePresets = useSettingStore((state) => state.coordinatePresets);
  const mergeCoordinatePresets = useSettingStore((state) => state.mergeCoordinatePresets);

  const openSyncModal = useCallback((_reason?: unknown) => {}, []);
  const hasVerifiedVip = true;
  const [quickStartTemplates, setQuickStartTemplates] = useState<SealTemplate[]>([]);

  useEffect(() => {
    if (isLoading || seals.length > 0) return;
    let cancelled = false;
    void import("@/lib/seal-templates").then(({ getAllTemplates, sealTemplates }) => {
      if (cancelled) return;
      const items =
        language === "zh-TW" ||
        language === "ja" ||
        language === "ko" ||
        language === "en" ||
        language === "de" ||
        language === "fr"
          ? getAllTemplates(language).slice(0, 4)
          : QUICK_START_KEYS.map((key) =>
              sealTemplates.find((item) => item.nameKey === key),
            ).filter((item): item is SealTemplate => Boolean(item));
      setQuickStartTemplates(items);
    });
    return () => {
      cancelled = true;
    };
  }, [isLoading, seals.length, language]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `${t("seals.title")} | Easy Seal`;
  }, [language, t]);
  useEffect(() => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) setShowInitialSpinner(true);
    }, 250);
    loadSeals()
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
  }, [loadSeals]);

  const handleDelete = useCallback(async (id: number, name: string) => {
    if (confirm(`${t("seals.confirmDelete")} "${name}"`)) {
      try {
        await deleteSeal(id);
      } catch (error) {
        console.error("删除失败:", error);
      }
    }
  }, [deleteSeal, t]);

  const handleDuplicate = useCallback(async (seal: SealTemplate) => {
    try {
      const existingCount = await db.seals.count();
      if (isSavedSealLimitReached(existingCount, hasVerifiedVip, 1)) {
        setPackStatus(
          t(
            "billing.sealLimitError",
            "Free plan allows up to {limit} saved stamps. Upgrade to Web Pro for unlimited stamps.",
          ).replace("{limit}", String(FREE_MAX_SAVED_SEALS)),
        );
        openSyncModal("sealLimit");
        return;
      }
      const copySuffix = t("sealEditor.copySuffix");
      await addSeal({
        name: `${seal.name} - ${copySuffix}`,
        ...(seal.group ? { group: seal.group } : {}),
        type: seal.type,
        config: JSON.parse(JSON.stringify(seal.config)),
        previewUrl: seal.previewUrl,
      });
    } catch (err) {
      if (err instanceof SealLimitExceededError) {
        setPackStatus(
          t(
            "billing.sealLimitError",
            "Free plan allows up to {limit} saved stamps. Upgrade to Web Pro for unlimited stamps.",
          ).replace("{limit}", String(FREE_MAX_SAVED_SEALS)),
        );
        openSyncModal("sealLimit");
        return;
      }
      console.error("复制印章失败:", err);
    }
  }, [addSeal, hasVerifiedVip, openSyncModal, t]);

  const handleExportPack = useCallback(
    (targetSeals: SealTemplate[], filename: string, includePresets: boolean) => {
      if (targetSeals.length === 0) return;
      const pack = buildSealPack(targetSeals, {
        packName: filename.replace(/\.easyseal(\.json)?$/i, ""),
        coordinatePresets: includePresets ? coordinatePresets : undefined,
        batchWorkflows: includePresets
          ? useSettingStore.getState().batchWorkflows
          : undefined,
      });
      downloadBlob(
        new Blob([serializeSealPack(pack)], { type: "application/json;charset=utf-8" }),
        filename,
      );
      setPackStatus(
        (targetSeals.length === 1
          ? t("seals.packExportedOne", "Exported {count} stamp to .easyseal pack")
          : t("seals.packExported", "Exported {count} stamps to .easyseal pack")
        ).replace("{count}", String(targetSeals.length)),
      );
    },
    [coordinatePresets, t],
  );

  const handleImportPack = useCallback(async (file: File) => {
    try {
      const text = await file.text();
      let parsed: ReturnType<typeof parseSealPack> | null = null;
      try {
        parsed = parseSealPack(text);
      } catch (packErr) {
        // Fallback: also accept standard JSON backups exported from /settings or raw seal arrays.
        try {
          const backupEntries = parseSealsBackup(text);
          if (backupEntries.length > 0) {
            const existing = await db.seals.toArray();
            if (isSavedSealLimitReached(existing.length, hasVerifiedVip, backupEntries.length)) {
              setPackStatus(
                t(
                  "billing.sealLimitError",
                  "Free plan allows up to {limit} saved stamps. Upgrade to Web Pro for unlimited stamps.",
                ).replace("{limit}", String(FREE_MAX_SAVED_SEALS)),
              );
              openSyncModal("sealLimit");
              return;
            }
            const existingNames = new Set(existing.map((s) => s.name));
            const toInsert = backupEntries.map((item) => ({
              name: dedupeSealName(item.name, existingNames),
              ...(item.nameKey ? { nameKey: item.nameKey } : {}),
              ...(item.group ? { group: item.group } : {}),
              type: item.type,
              config: item.config,
              ...(item.previewUrl ? { previewUrl: item.previewUrl } : {}),
            }));
            await addSealsBulk(toInsert);
            setPackStatus(
              (backupEntries.length === 1
                ? t("backup.importedCountOne", "Imported {count} stamp from backup")
                : t("backup.importedCount", "Imported {count} stamps from backup")
              ).replace("{count}", String(backupEntries.length)),
            );
            return;
          }
        } catch (backupErr) {
          if (backupErr instanceof SealLimitExceededError) {
            throw backupErr;
          }
          // Re-throw the original .easyseal parse error below
        }
        throw packErr;
      }
      if (parsed.seals.length > 0) {
        const existing = await db.seals.toArray();
        if (isSavedSealLimitReached(existing.length, hasVerifiedVip, parsed.seals.length)) {
          setPackStatus(
            t(
              "billing.sealLimitError",
              "Free plan allows up to {limit} saved stamps. Upgrade to Web Pro for unlimited stamps.",
            ).replace("{limit}", String(FREE_MAX_SAVED_SEALS)),
          );
          openSyncModal("sealLimit");
          return;
        }
        const existingNames = new Set(existing.map((s) => s.name));
        const toInsert = parsed.seals.map((item) => ({
          name: dedupeSealName(item.name, existingNames),
          ...(item.nameKey ? { nameKey: item.nameKey } : {}),
          ...(item.group ? { group: item.group } : {}),
          type: item.type,
          config: item.config,
        }));
        await addSealsBulk(toInsert);
      }
      if (parsed.coordinatePresets.length > 0) {
        mergeCoordinatePresets(parsed.coordinatePresets);
      }
      if (parsed.batchWorkflows.length > 0) {
        useSettingStore.getState().mergeBatchWorkflows(parsed.batchWorkflows);
      }
      if (
        parsed.seals.length === 0 &&
        parsed.coordinatePresets.length + parsed.batchWorkflows.length > 0
      ) {
        setPackStatus(
          t(
            "seals.packImportedPresetsOnly",
            "Imported {presets} coordinate preset(s) and {workflows} workflow(s) from team pack",
          )
            .replace("{presets}", String(parsed.coordinatePresets.length))
            .replace("{workflows}", String(parsed.batchWorkflows.length)),
        );
      } else {
        setPackStatus(
          t("seals.packImported", "Stamps imported from team pack: {count}").replace(
            "{count}",
            String(parsed.seals.length),
          ),
        );
      }
    } catch (err) {
      if (err instanceof SealLimitExceededError) {
        setPackStatus(
          t(
            "billing.sealLimitError",
            "Free plan allows up to {limit} saved stamps. Upgrade to Web Pro for unlimited stamps.",
          ).replace("{limit}", String(FREE_MAX_SAVED_SEALS)),
        );
        openSyncModal("sealLimit");
        return;
      }
      const msg = err instanceof Error ? err.message : "";
      const isPackFormatError =
        msg.includes("Unsupported .easyseal") ||
        msg.includes("Invalid .easyseal");
      setPackStatus(
        isPackFormatError
          ? t("seals.packImportFailed", "Failed to import .easyseal file")
          : msg || t("seals.packImportFailed", "Failed to import .easyseal file"),
      );
    }
  }, [addSealsBulk, hasVerifiedVip, mergeCoordinatePresets, openSyncModal, t]);

  const handlePrefetchEditPage = useCallback((id?: number) => {
    if (!id) return;
    try {
      router.prefetch(`${SEAL_EDITOR_PATHS[language]}?id=${id}`);
    } catch {}
  }, [language, router]);

  const availableGroups = useMemo(() => {
    const groups = new Set<string>();
    for (const s of seals) {
      if (s.group?.trim()) groups.add(s.group.trim());
    }
    return Array.from(groups).sort((a, b) => a.localeCompare(b));
  }, [seals]);

  const activeGroup =
    selectedGroup === "__all__" || availableGroups.includes(selectedGroup)
      ? selectedGroup
      : "__all__";

  const filteredAndSortedSeals = useMemo(() => {
    const filtered = seals.filter((seal) => {
      const matchesSearch =
        seal.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (seal.group?.toLowerCase().includes(searchTerm.toLowerCase()) ?? false);
      const matchesGroup =
        activeGroup === "__all__" || (seal.group?.trim() ?? "") === activeGroup;
      return matchesSearch && matchesGroup;
    });

    filtered.sort((a, b) => {
      switch (sortBy) {
        case "name":
          return a.name.localeCompare(b.name);
        case "date":
        default:
          return b.updatedAt.localeCompare(a.updatedAt);
      }
    });

    return filtered;
  }, [seals, searchTerm, activeGroup, sortBy]);

  const hasFilter = activeGroup !== "__all__" || searchTerm.trim().length > 0;
  const exportTarget = hasFilter ? filteredAndSortedSeals : seals;

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {/* 页面头部 */}
        <div className="page-hero">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-seal-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                  {t("seals.title")}
                </h1>
                {!hasVerifiedVip ? (
                  <button
                    type="button"
                    onClick={() => openSyncModal("sealLimit")}
                    className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                      seals.length >= FREE_MAX_SAVED_SEALS
                        ? "border-vermilion/40 bg-vermilion-wash text-vermilion-ink hover:bg-vermilion-wash/80"
                        : "border-border bg-muted/60 text-muted-foreground hover:text-foreground"
                    }`}
                    title={t(
                      "billing.sealLimitError",
                      "Free plan allows up to {limit} saved stamps. Upgrade to Web Pro for unlimited stamps.",
                    ).replace("{limit}", String(FREE_MAX_SAVED_SEALS))}
                  >
                    {seals.length >= FREE_MAX_SAVED_SEALS && (
                      <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {t("seals.quotaBadgeFree", "FREE {count}/{limit}")
                        .replace("{count}", String(seals.length))
                        .replace("{limit}", String(FREE_MAX_SAVED_SEALS))}
                    </span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-[4px] border border-vermilion/30 bg-vermilion-wash px-2 py-0.5 font-mono text-[11px] text-vermilion-ink">
                    <Crown className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{t("seals.quotaBadgePro", "PRO · Unlimited")}</span>
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm text-muted-foreground sm:text-base">
                {t("seals.description")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => packInputRef.current?.click()}
                className="btn-secondary px-3.5 py-2.5 text-xs"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                {t("seals.importPack", "Import .easyseal")}
              </button>
              <input
                ref={packInputRef}
                type="file"
                accept=".easyseal,.json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void handleImportPack(file);
                }}
              />
              {seals.length > 0 && (
                <button
                  type="button"
                  disabled={exportTarget.length === 0}
                  onClick={() => {
                    const suffix =
                      activeGroup !== "__all__"
                        ? sanitizeFilenamePart(activeGroup, "group")
                        : searchTerm.trim()
                          ? "filtered"
                          : "library";
                    handleExportPack(
                      exportTarget,
                      `easyseal-${suffix}.easyseal.json`,
                      !hasFilter,
                    );
                  }}
                  className="btn-secondary px-3.5 py-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("seals.exportPack", "Export Team Pack")}
                </button>
              )}
              <Link
                href={`${SEAL_EDITOR_PATHS[language]}?id=new`}
                className="btn-primary px-5 py-2.5"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t("seals.createNew")}
              </Link>
            </div>
          </div>
        </div>

        {/* 搜索和筛选栏 */}
        <div className="surface mb-4 flex flex-col items-stretch justify-between gap-3 p-3 md:flex-row md:items-center">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="text"
                placeholder={t("seals.searchPlaceholder")}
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
                <option value="date">{t("seals.sortByDate")}</option>
                <option value="name">{t("seals.sortByName")}</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              aria-pressed={viewMode === "grid"}
              aria-label={t("seals.gridView")}
              title={t("seals.gridView")}
              className={`rounded-[6px] p-2 transition-colors ${
                viewMode === "grid"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <Grid3X3 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              aria-pressed={viewMode === "list"}
              aria-label={t("seals.listView")}
              title={t("seals.listView")}
              className={`rounded-[6px] p-2 transition-colors ${
                viewMode === "list"
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 分组标签筛选栏 */}
        {availableGroups.length > 0 && (
          <div className="mb-6 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedGroup("__all__")}
              className={`rounded-[6px] border px-2.5 py-1 text-xs transition-colors ${
                activeGroup === "__all__"
                  ? "border-foreground bg-foreground text-background font-medium"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              {t("seals.allGroups", "All")} ({seals.length})
            </button>
            {availableGroups.map((group) => (
              <button
                key={group}
                type="button"
                onClick={() => setSelectedGroup(group)}
                className={`rounded-[6px] border px-2.5 py-1 text-xs transition-colors ${
                  activeGroup === group
                    ? "border-foreground bg-foreground text-background font-medium"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                {group}
              </button>
            ))}
          </div>
        )}

        {packStatus && (
          <div role="status" className="surface mb-6 flex items-center justify-between gap-3 p-3.5 text-xs text-foreground">
            <span className="min-w-0 break-words">{packStatus}</span>
            <button type="button" className="link-ink shrink-0" onClick={() => setPackStatus(null)}>
              {t("common.close")}
            </button>
          </div>
        )}
        {error && <div role="alert" className="surface mb-6 border-vermilion-300 p-4 text-sm text-vermilion-ink">{error}<button className="link-ink ml-4" onClick={clearError}>{t("common.close")}</button></div>}

        {/* 印章列表 */}
        {isLoading && showInitialSpinner && seals.length === 0 ? (
          <div className="flex items-center justify-center py-20">
            <div className="flex items-center gap-3 text-muted-foreground">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted border-t-foreground" />
              <span className="text-sm">{t("seals.loading")}</span>
            </div>
          </div>
        ) : filteredAndSortedSeals.length > 0 ? (
          <div className={
            viewMode === "grid"
              ? "grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
              : "divide-y border-y"
          }>
            {filteredAndSortedSeals.map((seal) => (
              <div
                key={seal.id}
                className={
                  viewMode === "grid"
                    ? "surface-interactive group min-w-0 p-4"
                    : "flex flex-wrap items-center gap-3 py-4 sm:flex-nowrap sm:gap-5"
                }
              >
                {viewMode === "grid" ? (
                  <div className="flex h-full flex-col">
                    <div className="surface-paper mb-4 flex aspect-square items-center justify-center overflow-hidden rounded-[4px] p-3 [content-visibility:auto]">
                      {seal.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={seal.previewUrl}
                          alt={seal.name}
                          width={140}
                          height={140}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full max-h-[140px] max-w-[85%] pointer-events-none select-none object-contain"
                        />
                      ) : (
                        <SealPreview seal={seal} size={140} />
                      )}
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="mb-1.5 flex items-start justify-between gap-2">
                        <h3 className="min-w-0 line-clamp-2 break-words text-sm font-medium text-foreground" title={seal.name}>
                          {seal.name}
                        </h3>
                        {seal.group && (
                          <span className="max-w-[50%] shrink-0 truncate rounded-[3px] border px-1.5 py-0.5 text-[10px] text-muted-foreground" title={seal.group}>
                            {seal.group}
                          </span>
                        )}
                      </div>

                      <div className="mb-4 space-y-0.5 text-xs text-muted-foreground">
                        <div className="flex items-center justify-between">
                          <span>{t(`editorExtra.${seal.type}`, seal.type)}</span>
                          <span className="font-mono">{seal.config.width}×{seal.config.height}</span>
                        </div>
                        <div>{formatDateTime(seal.updatedAt, language)}</div>
                      </div>

                      <div className="mt-auto flex flex-wrap gap-1.5">
                        <Link
                          href={`${SEAL_EDITOR_PATHS[language]}?id=${seal.id}`}
                          onMouseEnter={() => handlePrefetchEditPage(seal.id)}
                          className="btn-secondary min-w-0 flex-1 px-2.5 py-1.5 text-xs"
                        >
                          <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {t("seals.edit")}
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleDuplicate(seal)}
                          aria-label={t("seals.duplicate", "Duplicate")}
                          title={t("seals.duplicate", "Duplicate")}
                          className="btn-ghost px-2 py-1.5"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleExportPack(
                              [seal],
                              `${sanitizeFilenamePart(seal.name, "seal")}.easyseal.json`,
                              false,
                            )
                          }
                          aria-label={t("seals.shareTemplate", "Export .easyseal")}
                          title={t("seals.shareTemplate", "Export .easyseal")}
                          className="btn-ghost px-2 py-1.5"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(seal.id!, seal.name)}
                          aria-label={t("common.delete")}
                          className="btn-ghost px-2 py-1.5"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="surface-paper flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-[4px]">
                      {seal.previewUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={seal.previewUrl}
                          alt={seal.name}
                          width={56}
                          height={56}
                          loading="lazy"
                          decoding="async"
                          className="h-14 w-14 pointer-events-none select-none object-contain"
                        />
                      ) : (
                        <SealPreview seal={seal} size={56} />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex items-center gap-2">
                        <h3 className="truncate text-sm font-medium text-foreground" title={seal.name}>
                          {seal.name}
                        </h3>
                        {seal.group && (
                          <span className="max-w-[8rem] shrink-0 truncate rounded-[3px] border px-1.5 py-0.5 text-[10px] text-muted-foreground" title={seal.group}>
                            {seal.group}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                        <span>{t(`editorExtra.${seal.type}`, seal.type)}</span>
                        <span>·</span>
                        <span className="font-mono">{seal.config.width}×{seal.config.height}</span>
                        <span>·</span>
                        <span>{formatDateTime(seal.updatedAt, language)}</span>
                      </div>
                    </div>

                    <div className="flex w-full flex-wrap items-center justify-end gap-1.5 sm:w-auto sm:flex-shrink-0">
                      <Link
                        href={`${SEAL_EDITOR_PATHS[language]}?id=${seal.id}`}
                        onMouseEnter={() => handlePrefetchEditPage(seal.id)}
                        className="btn-secondary px-3 py-1.5 text-xs"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("seals.edit")}
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleDuplicate(seal)}
                        aria-label={t("seals.duplicate", "Duplicate")}
                        title={t("seals.duplicate", "Duplicate")}
                        className="btn-ghost p-2"
                      >
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleExportPack(
                            [seal],
                            `${sanitizeFilenamePart(seal.name, "seal")}.easyseal.json`,
                            false,
                          )
                        }
                        aria-label={t("seals.shareTemplate", "Export .easyseal")}
                        title={t("seals.shareTemplate", "Export .easyseal")}
                        className="btn-ghost p-2"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(seal.id!, seal.name)}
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
            <div className="mx-auto max-w-3xl">
              <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full border bg-card">
                <Circle className="h-7 w-7 text-muted-foreground" strokeWidth={1.5} />
              </div>
              <h3 className="font-seal-heading mb-2 text-xl font-semibold text-foreground">
                {searchTerm || activeGroup !== "__all__" ? t("seals.noMatch") : t("seals.noSeals")}
              </h3>
              <p className="mb-6 text-sm text-muted-foreground">
                {searchTerm || activeGroup !== "__all__"
                  ? t("seals.noMatchDescription")
                  : t("seals.noSealsDescription")
                }
              </p>
              {!searchTerm && activeGroup === "__all__" && (
                <div className="space-y-10">
                  <Link
                    href={`${SEAL_EDITOR_PATHS[language]}?id=new`}
                    className="btn-primary px-6 py-2.5"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    {t("seals.createFirstSeal")}
                  </Link>

                  <div className="mx-auto max-w-3xl border-t pt-6 text-left">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="eyebrow">
                        {t("seals.quickStartTitle")}
                      </span>
                      <Link
                        href={TEMPLATES_INDEX_PATHS[language] ?? "/templates"}
                        className="link-ink font-medium"
                      >
                        {t("seals.viewAllTemplates")}
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {quickStartTemplates.map((tpl) => {
                        const label = tpl.nameKey
                          ? t(`templates.${tpl.nameKey}`, tpl.name)
                          : tpl.name;
                        return (
                          <Link
                            key={tpl.id}
                            href={`${SEAL_EDITOR_PATHS[language]}?template=${tpl.id}`}
                            className="surface-interactive flex flex-col items-center p-3 text-center"
                          >
                            <div className="mb-2 flex h-20 w-20 items-center justify-center rounded-[8px] bg-canvas p-1">
                              <SealPreview seal={tpl} size={68} locale={language} usePresetStaticPreview />
                            </div>
                            <span className="text-xs font-medium text-foreground">
                              {label}
                            </span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 使用提示 */}
        <div className="mt-14 border-t pt-8">
          <h3 className="eyebrow mb-4">
            {t("seals.tipsTitle")}
          </h3>
          <div className="grid gap-4 text-sm text-muted-foreground md:grid-cols-2">
            <div className="space-y-2">
              <p>· {t("seals.tip1")}</p>
              <p>· {t("seals.tip2")}</p>
            </div>
            <div className="space-y-2">
              <p>· {t("seals.tip3")}</p>
              <p>· {t("seals.tip4")}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
