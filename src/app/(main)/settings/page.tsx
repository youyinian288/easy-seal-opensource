"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { settingsPathForLocale } from "@/lib/locale-paths";
import {
  useSettingStore,
  type LanguageCode,
  type LocalFolderScope,
} from "@/store/useSettingStore";
import "@/components/shared/locale-loaders/LocaleLoaderZhCN";
import { useI18n } from "@/hooks/useI18n";
import { DonateLinks } from "@/components/shared/DonateLinks";
import { getIosAppStoreUrl } from "@/lib/promo";
import { db } from "@/lib/db";
import { resetEditorDraftCache } from "@/lib/editor-draft-cache";
import { dedupeSealName, parseSealsBackup, serializeSealsBackup } from "@/lib/seal-backup";
import { buildLocalArchiveZipBlob } from "@/lib/local-folder";
import { formatDateTime } from "@/utils/date";
import { downloadBlob } from "@/utils/download";
import { useSealStore } from "@/store/useSealStore";
import { usePdfStore } from "@/store/usePdfStore";
import { useLocalFolderStore } from "@/store/useLocalFolderStore";
import {
  Archive,
  CheckCircle2,
  Download,
  FolderOpen,
  FolderSync,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlink,
  Upload,
  Wifi,
  WifiOff,
} from "lucide-react";

const languageOptions: { value: LanguageCode; label: string }[] = [
  { value: "zh-CN", label: "简体中文" },
  { value: "zh-TW", label: "繁體中文" },
  { value: "ja", label: "日本語" },
  { value: "ko", label: "한국어" },
  { value: "en", label: "English" },
  { value: "de", label: "Deutsch" },
  { value: "fr", label: "Français" },
];

export default function SettingsPage() {
  const { t, language } = useI18n();
  const [isOnline, setIsOnline] = useState(true);
  const [dataNotice, setDataNotice] = useState<string | null>(null);
  const [folderNotice, setFolderNotice] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [isRestoringFolder, setIsRestoringFolder] = useState(false);
  const backupInputRef = useRef<HTMLInputElement>(null);
  const seals = useSealStore((state) => state.seals);
  const loadSeals = useSealStore((state) => state.loadSeals);
  const addSealsBulk = useSealStore((state) => state.addSealsBulk);
  const pdfs = usePdfStore((state) => state.pdfs);
  const loadPdfs = usePdfStore((state) => state.loadPdfs);
  const localFolderScope = useSettingStore((state) => state.localFolderScope);
  const setLocalFolderScope = useSettingStore((state) => state.setLocalFolderScope);
  const folderSupported = useLocalFolderStore((state) => state.supported);
  const folderHydrated = useLocalFolderStore((state) => state.hydrated);
  const folderName = useLocalFolderStore((state) => state.folderName);
  const folderPermission = useLocalFolderStore((state) => state.permissionState);
  const folderStatus = useLocalFolderStore((state) => state.status);
  const folderLastSavedAt = useLocalFolderStore((state) => state.lastSavedAt);
  const folderError = useLocalFolderStore((state) => state.error);
  const hydrateLocalFolder = useLocalFolderStore((state) => state.hydrate);
  const chooseLocalFolder = useLocalFolderStore((state) => state.chooseFolder);
  const reauthorizeLocalFolder = useLocalFolderStore((state) => state.reauthorizeAndSync);
  const disconnectLocalFolder = useLocalFolderStore((state) => state.disconnectFolder);
  const syncLocalFolderNow = useLocalFolderStore((state) => state.syncAllNow);
  const restoreFromLocalFolder = useLocalFolderStore((state) => state.restoreFromFolder);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = `${t("settings.title")} | Easy Seal`;
  }, [language, t]);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    void loadSeals().catch(() => {});
    void loadPdfs().catch(() => {});
    void hydrateLocalFolder().catch(() => {});
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [hydrateLocalFolder, loadPdfs, loadSeals]);

  const handleExportBackup = async () => {
    const allSeals = await db.seals.toArray();
    if (allSeals.length === 0) {
      setDataNotice(t("backup.emptyLibrary", "No local seals to export"));
      return;
    }
    const json = serializeSealsBackup(allSeals);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(
      new Blob([json], { type: "application/json;charset=utf-8" }),
      `easy-seal-backup-${stamp}.json`,
    );
    setDataNotice(
      (allSeals.length === 1
        ? t("backup.exportedCountOne", "Exported {count} stamp to local JSON backup")
        : t("backup.exportedCount", "Exported {count} stamps to local JSON backup")
      ).replace("{count}", String(allSeals.length)),
    );
  };

  const handleImportBackup = async (file: File) => {
    try {
      const entries = parseSealsBackup(await file.text());
      const existing = await db.seals.toArray();
      const existingNames = new Set(existing.map((s) => s.name));
      const toInsert = entries.map((entry) => ({
        ...entry,
        name: dedupeSealName(entry.name, existingNames),
      }));
      await addSealsBulk(toInsert);
      setDataNotice(
        (entries.length === 1
          ? t("backup.importedCountOne", "Imported {count} stamp from backup")
          : t("backup.importedCount", "Imported {count} stamps from backup")
        ).replace("{count}", String(entries.length)),
      );
    } catch {
      setDataNotice(t("backup.importFailed", "Invalid JSON backup file"));
    }
  };

  const handleClearLocalData = async () => {
    if (
      !confirm(
        t(
          "backup.confirmWipeAll",
          "Clear all locally stored seals and PDFs in this browser? This cannot be undone.",
        ),
      )
    ) {
      return;
    }
    setIsClearing(true);
    try {
      await db.transaction("rw", db.seals, db.pdfs, db.localHandles, db.pdfDrafts, async () => {
        await db.seals.clear();
        await db.pdfs.clear();
        await db.localHandles.clear();
        await db.pdfDrafts.clear();
      });
      resetEditorDraftCache();
      if (typeof sessionStorage !== "undefined") {
        try {
          for (let i = sessionStorage.length - 1; i >= 0; i--) {
            const key = sessionStorage.key(i);
            if (key && key.startsWith("easy-seal")) {
              sessionStorage.removeItem(key);
            }
          }
        } catch {
          // ignore storage restrictions
        }
      }
      useLocalFolderStore.getState().resetState();
      usePdfStore.getState().clearActivePdf();
      useSealStore.getState().resetCurrentSeal();
      useSettingStore.getState().clearSensitiveSettings();
      if (typeof window !== "undefined") {
        try {
          const sessionKeys: string[] = [];
          for (let i = 0; i < window.sessionStorage.length; i++) {
            const k = window.sessionStorage.key(i);
            if (k && (k.startsWith("easy-seal:") || k.startsWith("easy-seal-"))) {
              sessionKeys.push(k);
            }
          }
          for (const k of sessionKeys) window.sessionStorage.removeItem(k);
        } catch {
          // ignore storage errors
        }
        try {
          window.localStorage.removeItem("easy-seal-seal-change-ping");
          window.localStorage.removeItem("easy-seal-app-promo-hidden");
        } catch {
          // ignore storage errors
        }
      }
      await Promise.all([loadSeals(), loadPdfs()]);
      setFolderNotice(null);
      setDataNotice(t("backup.wipedAll", "All local seals and PDFs have been cleared"));
    } finally {
      setIsClearing(false);
    }
  };

  const handleChooseLocalFolder = async () => {
    setFolderNotice(null);
    const ok = await chooseLocalFolder(localFolderScope);
    if (ok) {
      setFolderNotice(
        t(
          "localFolder.connectedNotice",
          "Connected local folder and synced existing items.",
        ),
      );
    }
  };

  const handleSyncLocalFolder = async () => {
    setFolderNotice(null);
    const ok =
      folderPermission === "granted"
        ? await syncLocalFolderNow()
        : await reauthorizeLocalFolder();
    if (ok) {
      const { lastSealsWritten, lastPdfsWritten } = useLocalFolderStore.getState();
      setFolderNotice(
        t(
          "localFolder.syncedSummary",
          "Saved {seals} stamps and {pdfs} PDFs to your local folder.",
        )
          .replace("{seals}", String(lastSealsWritten))
          .replace("{pdfs}", String(lastPdfsWritten)),
      );
    }
  };

  const handleRestoreFromFolder = async () => {
    setFolderNotice(null);
    setIsRestoringFolder(true);
    try {
      const { sealsImported, pdfsImported } = await restoreFromLocalFolder();
      if (sealsImported === 0 && pdfsImported === 0) {
        setFolderNotice(
          t(
            "localFolder.restoreNothingNew",
            "No new stamps or PDFs found to restore from that folder.",
          ),
        );
      } else {
        setFolderNotice(
          t(
            "localFolder.restoredSummary",
            "Restored {seals} stamps and {pdfs} PDFs from local folder.",
          )
            .replace("{seals}", String(sealsImported))
            .replace("{pdfs}", String(pdfsImported)),
        );
      }
    } catch {
      setFolderNotice(
        t("localFolder.restoreFailed", "Could not read backup files from the selected folder."),
      );
    } finally {
      setIsRestoringFolder(false);
    }
  };

  const handleDisconnectFolder = async () => {
    await disconnectLocalFolder();
    setFolderNotice(
      t(
        "localFolder.disconnectedNotice",
        "Disconnected local folder. Files already written to disk were kept.",
      ),
    );
  };

  const handleScopeChange = (nextScope: LocalFolderScope) => {
    setLocalFolderScope(nextScope);
    if (folderName && folderPermission === "granted") {
      void syncLocalFolderNow();
    }
  };

  const handleExportLocalZip = async () => {
    setFolderNotice(null);
    setIsExportingZip(true);
    try {
      const [allSeals, allPdfs] = await Promise.all([
        db.seals.toArray(),
        localFolderScope === "seals_and_pdfs" ? db.pdfs.toArray() : Promise.resolve([]),
      ]);
      if (allSeals.length === 0 && allPdfs.length === 0) {
        setFolderNotice(t("localFolder.nothingToExport", "No local stamps or PDFs to export yet."));
        return;
      }
      const { blob, sealCount, pdfCount } = await buildLocalArchiveZipBlob(
        allSeals,
        allPdfs,
        localFolderScope,
      );
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, `easy-seal-local-archive-${stamp}.zip`);
      setFolderNotice(
        t(
          "localFolder.zipExportedSummary",
          "Exported ZIP archive with {seals} stamps and {pdfs} PDFs.",
        )
          .replace("{seals}", String(sealCount))
          .replace("{pdfs}", String(pdfCount)),
      );
    } finally {
      setIsExportingZip(false);
    }
  };

  const router = useRouter();
  const setLanguage = useSettingStore((state) => state.setLanguage);

  const languageLabel = useMemo(
    () => languageOptions.find((item) => item.value === language)?.label ?? "",
    [language],
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-10 sm:px-6">
      <header className="page-hero mb-2">
        <h1 className="font-seal-heading text-3xl font-semibold tracking-tight">
          {t("settings.title")}
        </h1>
      </header>

      <section className="surface p-6">
        <header className="mb-4">
          <h2 className="font-seal-heading text-lg font-semibold">{t("settings.language")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("settings.languageDescription")} · {t("settings.instantEffect")}
          </p>
        </header>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {languageOptions.map((option) => {
            const isActive = option.value === language;
            return (
              <button
                key={option.value}
                aria-pressed={isActive}
                className={`cursor-pointer rounded-[8px] border px-4 py-3 text-left text-sm transition-colors ${
                  isActive
                    ? "border-foreground bg-muted/70 text-foreground"
                    : "hover:border-border-strong"
                }`}
                onClick={() => {
                  setLanguage(option.value);
                  router.replace(settingsPathForLocale(option.value));
                }}
              >
                <div className="font-medium">{option.label}</div>
              </button>
            );
          })}
        </div>

        <p className="mt-4 text-xs text-muted-foreground">
          {t("settings.currentLanguage")}
          {language === "fr" ? " : " : ": "}
          {languageLabel}
        </p>
      </section>

      <section className="surface p-6">
        <header className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-seal-heading text-lg font-semibold">
              {t("localFolder.sectionTitle", "Local Disk Folder Auto-Save")}
            </h2>
            {folderHydrated && (
              <span className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground">
                {folderSupported ? (
                  folderName ? (
                    folderPermission === "granted" ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-foreground" aria-hidden="true" />
                        <span className="truncate" title={folderName}>
                          {t("localFolder.statusConnected", "Connected: {folder}").replace(
                            "{folder}",
                            folderName,
                          )}
                        </span>
                      </>
                    ) : (
                      <>
                        <HardDrive className="h-3.5 w-3.5 shrink-0 text-vermilion-ink" aria-hidden="true" />
                        <span className="truncate" title={folderName}>
                          {t("localFolder.statusNeedsPermission", "Re-authorization needed: {folder}").replace(
                            "{folder}",
                            folderName,
                          )}
                        </span>
                      </>
                    )
                  ) : (
                    <>
                      <FolderOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t("localFolder.statusNotConfigured", "Not configured")}</span>
                    </>
                  )
                ) : (
                  <>
                    <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{t("localFolder.statusZipFallback", "ZIP Export Mode")}</span>
                  </>
                )}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {folderSupported || !folderHydrated
              ? t(
                  "localFolder.sectionDesc",
                  "Choose a folder on your computer to automatically mirror saved stamps (JSON + PNG) or stamps + PDFs to disk. Clearing browser cache will not delete files in that folder.",
                )
              : t(
                  "localFolder.unsupportedDesc",
                  "This browser does not support continuous local folder access (supported in desktop Chrome / Edge). You can export a full local ZIP archive containing stamps and optional PDFs instead.",
                )}
          </p>
        </header>

        <div className="mb-4">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            {t("localFolder.scopeLabel", "Save scope")}
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label={t("localFolder.scopeLabel", "Save scope")}>
            {(
              [
                {
                  value: "seals" as LocalFolderScope,
                  title: t("localFolder.scopeSealsOnly", "Stamps only"),
                  desc: t("localFolder.scopeSealsOnlyDesc", "Mirror seals/seals-backup.json and PNG stamp images"),
                },
                {
                  value: "seals_and_pdfs" as LocalFolderScope,
                  title: t("localFolder.scopeSealsAndPdfs", "Stamps + PDFs"),
                  desc: t(
                    "localFolder.scopeSealsAndPdfsDesc",
                    "Also mirror imported and signed PDF files to pdfs/",
                  ),
                },
              ]
            ).map((option) => {
              const active = localFolderScope === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleScopeChange(option.value)}
                  className={`flex cursor-pointer flex-col items-start justify-start rounded-[8px] border px-3.5 py-2.5 text-left transition-colors ${
                    active
                      ? "border-foreground bg-muted/70 text-foreground"
                      : "hover:border-border-strong"
                  }`}
                >
                  <div className="text-sm font-medium">{option.title}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{option.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {folderSupported || !folderHydrated ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {!folderName ? (
              <button
                type="button"
                disabled={folderStatus === "syncing"}
                onClick={() => void handleChooseLocalFolder()}
                className="btn-primary inline-flex items-center gap-1.5 py-2 text-xs"
              >
                <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t("localFolder.chooseFolder", "Choose Folder")}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={folderStatus === "syncing"}
                  onClick={() => void handleSyncLocalFolder()}
                  className={
                    folderPermission !== "granted"
                      ? "btn-primary inline-flex items-center gap-1.5 py-2 text-xs"
                      : "btn-secondary inline-flex items-center gap-1.5 py-2 text-xs"
                  }
                >
                  {folderPermission !== "granted" ? (
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${folderStatus === "syncing" ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                  ) : (
                    <FolderSync className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {folderStatus === "syncing"
                      ? t("localFolder.syncing", "Saving to folder...")
                      : folderPermission !== "granted"
                        ? t("localFolder.reauthorizeAndWrite", "Authorize & Save")
                        : t("localFolder.syncNow", "Sync to Folder Now")}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={folderStatus === "syncing"}
                  onClick={() => void handleChooseLocalFolder()}
                  className="btn-secondary inline-flex items-center gap-1.5 py-2 text-xs"
                >
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t("localFolder.changeFolder", "Change Folder")}</span>
                </button>
                <button
                  type="button"
                  disabled={folderStatus === "syncing"}
                  onClick={() => void handleDisconnectFolder()}
                  className="btn-secondary inline-flex items-center gap-1.5 py-2 text-xs text-vermilion-ink"
                >
                  <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t("localFolder.disconnect", "Disconnect")}</span>
                </button>
              </>
            )}

            <button
              type="button"
              disabled={isRestoringFolder || folderStatus === "syncing"}
              onClick={() => void handleRestoreFromFolder()}
              className="btn-secondary inline-flex items-center gap-1.5 py-2 text-xs"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isRestoringFolder
                  ? t("localFolder.restoring", "Restoring...")
                  : t("localFolder.restoreFromFolder", "Restore from Folder")}
              </span>
            </button>
            <button
              type="button"
              disabled={isExportingZip}
              onClick={() => void handleExportLocalZip()}
              className="btn-secondary inline-flex items-center gap-1.5 py-2 text-xs"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isExportingZip
                  ? t("localFolder.exportingZip", "Packaging ZIP...")
                  : t("localFolder.exportZip", "Export Local Archive (.zip)")}{" "}
                ({seals.length}
                {localFolderScope === "seals_and_pdfs" ? ` + ${pdfs.length} PDF` : ""})
              </span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isExportingZip}
              onClick={() => void handleExportLocalZip()}
              className="btn-primary inline-flex items-center gap-1.5 py-2 text-xs"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isExportingZip
                  ? t("localFolder.exportingZip", "Packaging ZIP...")
                  : t("localFolder.exportZip", "Export Local Archive (.zip)")}{" "}
                ({seals.length}
                {localFolderScope === "seals_and_pdfs" ? ` + ${pdfs.length} PDF` : ""})
              </span>
            </button>
          </div>
        )}

        <p className="mt-3 text-xs text-muted-foreground">
          {t(
            "localFolder.archiveSafetyNote",
            "Deleting items inside the browser will never delete files already saved in your local folder.",
          )}
          {folderLastSavedAt ? (
            <>
              {" "}
              ·{" "}
              {t("localFolder.lastSavedAt", "Last saved: {time}").replace(
                "{time}",
                formatDateTime(folderLastSavedAt, language),
              )}
            </>
          ) : null}
        </p>

        {(folderNotice || folderError) && (
          <p role="status" className="mt-3 rounded-[6px] border bg-muted/50 px-3 py-2 text-xs text-foreground">
            {folderNotice || folderError}
          </p>
        )}
      </section>

      <section className="surface p-6">
        <header className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-seal-heading text-lg font-semibold">
              {t("backup.sectionTitle", "Local Backup & Privacy Controls")}
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground">
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 text-foreground" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-vermilion-ink" aria-hidden="true" />
              )}
              <span>
                {isOnline
                  ? t("backup.localReady", "100% Local · Works Offline")
                  : t("backup.offlineActive", "Offline Mode Active · Zero Upload")}
              </span>
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(
              "backup.sectionDesc",
              "Export your local seal library as a portable JSON file before clearing browser data, or wipe all local seals and PDFs on shared computers.",
            )}
          </p>
        </header>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="btn-secondary py-2 text-xs"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("backup.exportJson", "Export JSON")} ({seals.length})</span>
          </button>
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="btn-secondary py-2 text-xs"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("backup.importJson", "Import JSON")}</span>
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void handleImportBackup(file);
            }}
          />
          <button
            type="button"
            disabled={isClearing}
            onClick={() => void handleClearLocalData()}
            className="btn-secondary py-2 text-xs text-vermilion-ink disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t("backup.wipeAll", "Clear Local Cache (Shared PC)")}</span>
          </button>
        </div>

        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{t("backup.verifyOfflineTip", "Tip: You can disconnect Wi-Fi or inspect DevTools Network tab to verify zero PDF uploads.")}</span>
        </p>

        {dataNotice && (
          <p role="status" className="mt-3 rounded-[6px] border bg-muted/50 px-3 py-2 text-xs text-foreground">
            {dataNotice}
          </p>
        )}
      </section>

      <section className="surface p-6">
        <header className="mb-4">
          <h2 className="font-seal-heading text-lg font-semibold">{t("promo.supportTitle")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("promo.supportDescription")}
          </p>
        </header>

        <DonateLinks language={language} variant="card" />

        <p className="mt-4 text-xs text-muted-foreground">
          {t("promo.appTitle")} ·{" "}
          <a
            href={getIosAppStoreUrl("web_settings")}
            target="_blank"
            rel="noopener"
            className="link-ink font-medium"
          >
            {t("promo.appOpenStore")}
          </a>
        </p>
      </section>
    </div>
  );
}
