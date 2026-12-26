import type { LanguageCode } from "@/store/useSettingStore";
import zhCN from "@/locales/zh-CN/common.json";
import zhTW from "@/locales/zh-TW/common.json";
import ja from "@/locales/ja/common.json";
import ko from "@/locales/ko/common.json";
import en from "@/locales/en/common.json";
import de from "@/locales/de/common.json";
import fr from "@/locales/fr/common.json";

const serverTranslations: Record<LanguageCode, Record<string, unknown>> = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  ja,
  ko,
  en,
  de,
  fr,
};

function lookup(obj: unknown, keys: string[]): string | undefined {
  let current: unknown = obj;
  for (const k of keys) {
    if (current && typeof current === "object" && k in current) {
      current = (current as Record<string, unknown>)[k];
    } else {
      return undefined;
    }
  }
  return typeof current === "string" ? current : undefined;
}

/**
 * Synchronous server-only translation lookup used by Server Components during
 * static generation. Importing this file only from Server Components keeps all
 * 7 locale JSON files (~177 KB) out of client JavaScript bundles.
 */
export function getServerTranslation(
  key: string,
  language: LanguageCode = "zh-CN",
  fallback?: string,
): string {
  const keys = key.split(".");
  return (
    lookup(serverTranslations[language], keys) ??
    (language !== "en" ? lookup(serverTranslations.en, keys) : undefined) ??
    lookup(serverTranslations["zh-CN"], keys) ??
    fallback ??
    key
  );
}
