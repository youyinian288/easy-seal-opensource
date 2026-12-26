"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Globe, X } from "lucide-react";
import { LOCALE_HOME_PATHS } from "@/lib/locale-paths";
import type { LanguageCode } from "@/store/useSettingStore";

const DISMISS_KEY = "easy-seal:locale-banner-dismissed";

const SUGGESTION_COPY: Record<
  Exclude<LanguageCode, "zh-CN">,
  { message: string; cta: string; closeLabel: string }
> = {
  en: {
    message: "English version of Easy Seal is available.",
    cta: "Switch to English",
    closeLabel: "Dismiss",
  },
  ja: {
    message: "日本語版の Easy Seal をご利用いただけます。",
    cta: "日本語版へ移動",
    closeLabel: "閉じる",
  },
  "zh-TW": {
    message: "提供繁體中文版 Easy Seal（支援台灣大小章、統一發票章與香港公司印章）。",
    cta: "切換至繁體中文",
    closeLabel: "關閉",
  },
  ko: {
    message: "한국어 버전 Easy Seal을 사용할 수 있습니다.",
    cta: "한국어로 전환",
    closeLabel: "닫기",
  },
  de: {
    message: "Easy Seal ist auf Deutsch verfügbar.",
    cta: "Auf Deutsch wechseln",
    closeLabel: "Schließen",
  },
  fr: {
    message: "Easy Seal est disponible en français.",
    cta: "Passer en français",
    closeLabel: "Fermer",
  },
};

function detectSuggestedLocale(): Exclude<LanguageCode, "zh-CN"> | null {
  if (typeof navigator === "undefined") return null;
  const candidates = Array.isArray(navigator.languages) && navigator.languages.length > 0
    ? navigator.languages
    : [navigator.language];
  for (const raw of candidates) {
    const lc = (raw ?? "").toLowerCase();
    if (!lc) continue;
    if (lc === "zh-cn" || lc === "zh-sg" || lc.startsWith("zh-hans")) return null;
    if (lc.startsWith("zh-tw") || lc.startsWith("zh-hk") || lc.startsWith("zh-mo") || lc.startsWith("zh-hant")) {
      return "zh-TW";
    }
    if (lc.startsWith("ja")) return "ja";
    if (lc.startsWith("ko")) return "ko";
    if (lc.startsWith("de")) return "de";
    if (lc.startsWith("fr")) return "fr";
    if (lc.startsWith("en")) return "en";
  }
  return null;
}

export function LocaleSuggestionBanner() {
  const [suggested, setSuggested] = useState<Exclude<LanguageCode, "zh-CN"> | null>(null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === "1" || localStorage.getItem(DISMISS_KEY) === "1") {
        return;
      }
    } catch {
      // Ignore storage access restrictions
    }
    setSuggested(detectSuggestedLocale());
  }, []);

  if (!suggested) return null;
  const copy = SUGGESTION_COPY[suggested];
  const href = LOCALE_HOME_PATHS[suggested];

  return (
    <div
      role="region"
      aria-label={copy.cta}
      className="border-b bg-muted/60 text-xs text-foreground"
    >
      <div className="container mx-auto flex flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
        <div className="flex items-center gap-2">
          <Globe className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{copy.message}</span>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href={href}
            className="rounded-[6px] border border-[#191919] bg-[#191919] px-2.5 py-1 text-[11px] font-medium text-white transition-opacity hover:opacity-90"
          >
            {copy.cta}
          </Link>
          <button
            type="button"
            aria-label={copy.closeLabel}
            onClick={() => {
              setSuggested(null);
              try {
                localStorage.setItem(DISMISS_KEY, "1");
              } catch {
                // Ignore
              }
            }}
            className="rounded-[6px] p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
