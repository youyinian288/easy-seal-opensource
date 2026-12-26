"use client";

import { useEffect, useState } from "react";
import { FolderOpen, RefreshCw, X } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { useLocalFolderStore } from "@/store/useLocalFolderStore";
import { useSettingStore, type LocalFolderScope } from "@/store/useSettingStore";

export function LocalFolderPromptCard() {
  const { t } = useI18n();
  const promptMode = useLocalFolderStore((s) => s.promptMode);
  const folderName = useLocalFolderStore((s) => s.folderName);
  const status = useLocalFolderStore((s) => s.status);
  const chooseFolder = useLocalFolderStore((s) => s.chooseFolder);
  const reauthorizeAndSync = useLocalFolderStore((s) => s.reauthorizeAndSync);
  const dismissPrompt = useLocalFolderStore((s) => s.dismissPrompt);

  const localFolderScope = useSettingStore((s) => s.localFolderScope);
  const setLocalFolderScope = useSettingStore((s) => s.setLocalFolderScope);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!promptMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissPrompt();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [promptMode, dismissPrompt]);

  if (!promptMode) return null;

  const handleChoose = async () => {
    setBusy(true);
    try {
      await chooseFolder(localFolderScope);
    } finally {
      setBusy(false);
    }
  };

  const handleReauth = async () => {
    setBusy(true);
    try {
      await reauthorizeAndSync();
    } finally {
      setBusy(false);
    }
  };

  const isReauth = promptMode === "reauthorize";
  const scopeOptions: { value: LocalFolderScope; label: string }[] = [
    { value: "seals", label: t("localFolder.scopeSealsOnly", "Stamps only") },
    { value: "seals_and_pdfs", label: t("localFolder.scopeSealsAndPdfs", "Stamps + PDFs") },
  ];

  return (
    <aside
      role="dialog"
      aria-label={
        isReauth
          ? t("localFolder.reauthTitle", "Re-authorize local folder")
          : t("localFolder.promptTitle", "Save to a local folder")
      }
      className="surface fixed left-4 bottom-4 z-50 w-[min(370px,calc(100vw-2rem))] border-border-strong p-4 shadow-xl"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <FolderOpen className="h-4 w-4 shrink-0 text-vermilion-ink" aria-hidden="true" />
          <h3 className="font-seal-heading text-sm font-semibold text-foreground">
            {isReauth
              ? t("localFolder.reauthTitle", "Re-authorize local folder")
              : t("localFolder.promptTitle", "Save to a local folder")}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => dismissPrompt(false)}
          aria-label={t("common.close", "Close")}
          className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <p className="mt-1.5 break-words text-xs leading-relaxed text-muted-foreground">
        {isReauth
          ? t(
              "localFolder.reauthDesc",
              "Browser restart requires one click to resume auto-saving to “{folder}”.",
            ).replace("{folder}", folderName || "Local Folder")
          : t(
              "localFolder.promptDesc",
              "Pick a folder on your computer to automatically mirror saved files on disk so clearing browser cache won't lose them.",
            )}
      </p>

      {!isReauth && (
        <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("localFolder.scopeLabel", "Save scope")}>
          {scopeOptions.map((opt) => {
            const active = localFolderScope === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setLocalFolderScope(opt.value)}
                className={`cursor-pointer rounded-[6px] border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-foreground bg-muted/70 text-foreground"
                    : "border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => dismissPrompt(!isReauth)}
          className="btn-secondary px-3 py-1.5 text-xs"
        >
          {isReauth
            ? t("localFolder.later", "Later")
            : t("localFolder.notNow", "Not now")}
        </button>
        <button
          type="button"
          disabled={busy || status === "syncing"}
          onClick={() => void (isReauth ? handleReauth() : handleChoose())}
          className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          {isReauth ? (
            <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
          ) : (
            <FolderOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>
            {isReauth
              ? t("localFolder.reauthorizeAndWrite", "Authorize & Save")
              : t("localFolder.chooseFolder", "Choose Folder")}
          </span>
        </button>
      </div>
    </aside>
  );
}
