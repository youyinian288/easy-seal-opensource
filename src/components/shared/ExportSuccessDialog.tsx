"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Share2, Smartphone, X } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import type { LanguageCode } from "@/store/useSettingStore";
import { SITE_URL } from "@/lib/seo";
import {
  APP_PROMO_HIDDEN_KEY,
  getIosAppStoreUrl,
  detectClientPlatform,
  type ClientPlatform,
} from "@/lib/promo";

interface ExportSuccessDialogProps {
  open: boolean;
  message: string;
  detail?: string;
  onClose: () => void;
  locale?: LanguageCode;
}

export function ExportSuccessDialog({ open, message, detail, onClose, locale }: ExportSuccessDialogProps) {
  const { t, language } = useI18n(locale);
  const activeLocale = locale ?? language;
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [platform, setPlatform] = useState<ClientPlatform>("desktop");
  const [appPromoHidden, setAppPromoHidden] = useState(true);

  useEffect(() => {
    if (!open) return;
    setPlatform(detectClientPlatform());
    try {
      setAppPromoHidden(localStorage.getItem(APP_PROMO_HIDDEN_KEY) === "1");
    } catch {
      setAppPromoHidden(false);
    }
    closeButtonRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const showAppPromo = platform === "ios" && !appPromoHidden;

  const hideAppPromoForever = () => {
    try {
      localStorage.setItem(APP_PROMO_HIDDEN_KEY, "1");
    } catch {
      // Ignore storage errors in private browsing
    }
    setAppPromoHidden(true);
  };

  const shareConfig =
    activeLocale === "ja"
      ? {
          prompt: "便利だったら同僚や友人にもシェア",
          lineLabel: "LINE で送る",
          xLabel: "X でシェア",
          url: `${SITE_URL}/ja`,
          text: "サーバー送信ゼロ・無料で透過PNGの電子印鑑作成＆PDF押印ができる「Easy Seal」が便利でした",
        }
      : activeLocale === "zh-TW"
        ? {
            prompt: "覺得好用？一鍵分享給同事或朋友",
            lineLabel: "LINE 分享",
            xLabel: "分享到 X",
            url: `${SITE_URL}/zh-tw`,
            text: "免費免登入、檔案不上傳的台灣大小章與 PDF 本機蓋章工具 Easy Seal",
          }
        : null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-success-title"
        className="modal-panel relative w-full max-w-sm p-6 text-foreground"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-label={t("promo.close")}
          className="btn-ghost absolute top-3 right-3 p-1.5"
          onClick={onClose}
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center text-center">
          <CheckCircle2 className="h-9 w-9 text-foreground" strokeWidth={1.5} aria-hidden="true" />
          <h2 id="export-success-title" className="font-seal-heading mt-3 text-lg font-semibold">
            {message}
          </h2>
          {detail && (
            <p className="mt-1.5 max-w-full break-all font-mono text-xs text-muted-foreground">
              {detail}
            </p>
          )}
        </div>

        {showAppPromo && (
          <div className="surface mt-5 p-4 text-left">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Smartphone className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              {t("promo.appTitle")}
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {t("promo.appDescription")}
            </p>

            <a
              href={getIosAppStoreUrl("web_export_btn")}
              target="_blank"
              rel="noopener"
              className="btn-primary mt-3 w-full py-2"
            >
              {t("promo.appDownload")}
            </a>

            <button
              type="button"
              className="mt-3 text-[11px] text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              onClick={hideAppPromoForever}
            >
              {t("promo.appDontShow")}
            </button>
          </div>
        )}

        {shareConfig && (
          <div className="mt-4 flex flex-col items-center gap-2 border-t border-border/60 pt-3.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Share2 className="h-3 w-3" aria-hidden="true" />
              {shareConfig.prompt}
            </span>
            <div className="flex w-full gap-2">
              <a
                href={`https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(shareConfig.url)}&text=${encodeURIComponent(shareConfig.text)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                {shareConfig.lineLabel}
              </a>
              <a
                href={`https://x.com/intent/tweet?url=${encodeURIComponent(shareConfig.url)}&text=${encodeURIComponent(shareConfig.text)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                {shareConfig.xLabel}
              </a>
            </div>
          </div>
        )}

        <button
          ref={closeButtonRef}
          type="button"
          className="btn-secondary mt-4 w-full py-2"
          onClick={onClose}
        >
          {t("promo.ok")}
        </button>
      </div>
    </div>
  );
}
