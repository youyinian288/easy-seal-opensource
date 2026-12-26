"use client";

import { useEffect, useRef } from "react";
import { AlertTriangle, X } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import type { LanguageCode } from "@/store/useSettingStore";

interface UnsavedChangesDialogProps {
  open: boolean;
  title?: string;
  description: string;
  saving?: boolean;
  errorMessage?: string | null;
  locale?: LanguageCode;
  onSaveAndLeave: () => void | Promise<void>;
  onDiscardAndLeave: () => void;
  onCancel: () => void;
}

export function UnsavedChangesDialog({
  open,
  title,
  description,
  saving = false,
  errorMessage,
  locale,
  onSaveAndLeave,
  onDiscardAndLeave,
  onCancel,
}: UnsavedChangesDialogProps) {
  const { t } = useI18n(locale);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, saving, onCancel]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center p-4"
      onClick={() => {
        if (!saving) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="unsaved-changes-title"
        data-testid="unsaved-changes-dialog"
        className="modal-panel relative w-full max-w-md p-6 text-foreground"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          disabled={saving}
          aria-label={t("common.close")}
          onClick={onCancel}
          className="btn-ghost absolute top-3 right-3 p-1.5 disabled:opacity-40"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex items-start gap-3 pr-6">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-muted">
            <AlertTriangle className="h-4 w-4 text-vermilion-ink" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <h2
              id="unsaved-changes-title"
              className="font-seal-heading text-base font-semibold text-foreground"
            >
              {title ?? t("unsaved.title", "Unsaved changes")}
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>
        </div>

        {errorMessage && (
          <p
            role="alert"
            data-testid="unsaved-error-alert"
            className="mt-4 rounded-[6px] border border-vermilion-300 bg-vermilion-ink/5 px-3 py-2 text-xs text-vermilion-ink"
          >
            {errorMessage}
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <button
            ref={cancelBtnRef}
            type="button"
            disabled={saving}
            data-testid="unsaved-cancel-btn"
            onClick={onCancel}
            className="btn-ghost px-3.5 py-2 text-xs disabled:opacity-40"
          >
            {t("unsaved.cancel", "Keep editing")}
          </button>
          <button
            type="button"
            disabled={saving}
            data-testid="unsaved-discard-btn"
            onClick={onDiscardAndLeave}
            className="btn-secondary px-3.5 py-2 text-xs text-vermilion-ink disabled:opacity-40"
          >
            {t("unsaved.discardAndLeave", "Discard changes")}
          </button>
          <button
            type="button"
            disabled={saving}
            data-testid="unsaved-save-btn"
            onClick={() => void onSaveAndLeave()}
            className="btn-primary px-4 py-2 text-xs disabled:opacity-40"
          >
            {saving
              ? t("unsaved.saving", "Saving...")
              : t("unsaved.saveAndLeave", "Save & leave")}
          </button>
        </div>
      </div>
    </div>
  );
}
