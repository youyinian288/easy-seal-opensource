import type { LanguageCode } from "@/store/useSettingStore";

// All 7 locale dictionaries are split into separate on-demand chunks
// (`locale-dict-<locale>`) and pre-registered synchronously on localized
// tool routes via `LocaleLoader*` to avoid hydration mismatches while keeping
// non-matching locales out of initial page bundles.
import type zhCN from "@/locales/zh-CN/common.json";

type LocaleDictionary = Record<string, unknown>;

const localeDictionaries: Partial<Record<LanguageCode, LocaleDictionary>> = {};

const pendingLoads = new Map<LanguageCode, Promise<void>>();
const listeners = new Set<() => void>();
let registryVersion = 0;

function notifyListeners() {
  registryVersion += 1;
  for (const listener of listeners) {
    listener();
  }
}

export function registerLocaleDictionary(
  locale: LanguageCode,
  dictionary: LocaleDictionary,
): void {
  if (localeDictionaries[locale] === dictionary) return;
  localeDictionaries[locale] = dictionary;
  notifyListeners();
}

export function isLocaleLoaded(locale: LanguageCode): boolean {
  return Boolean(localeDictionaries[locale]);
}

export function subscribeLocaleRegistry(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLocaleRegistryVersion(): number {
  return registryVersion;
}

async function importLocaleModule(
  locale: LanguageCode,
): Promise<{ default: LocaleDictionary }> {
  switch (locale) {
    case "zh-TW":
      return import("@/locales/zh-TW/common.json");
    case "ja":
      return import("@/locales/ja/common.json");
    case "ko":
      return import("@/locales/ko/common.json");
    case "en":
      return import("@/locales/en/common.json");
    case "de":
      return import("@/locales/de/common.json");
    case "fr":
      return import("@/locales/fr/common.json");
    case "zh-CN":
    default:
      return import("@/locales/zh-CN/common.json");
  }
}

export function loadLocaleDictionary(locale: LanguageCode): Promise<void> {
  if (localeDictionaries[locale]) {
    return Promise.resolve();
  }
  const existing = pendingLoads.get(locale);
  if (existing) return existing;

  const task = importLocaleModule(locale)
    .then((mod) => {
      registerLocaleDictionary(locale, mod.default);
    })
    .catch((err) => {
      console.error(`[i18n] Failed to load locale "${locale}":`, err);
    })
    .finally(() => {
      pendingLoads.delete(locale);
    });
  pendingLoads.set(locale, task);
  return task;
}

type NestedKeyOf<T> = T extends object
  ? {
      [K in keyof T & string]: T[K] extends object
        ? `${K}.${NestedKeyOf<T[K]>}`
        : K;
    }[keyof T & string]
  : never;

export type TranslationKey = NestedKeyOf<typeof zhCN> | (string & {});

function lookupTranslation(obj: unknown, keys: string[]): string | undefined {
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

// 工具函数：获取翻译文本
export function getTranslation(
  key: TranslationKey,
  language: LanguageCode = "zh-CN",
  fallback?: string,
): string {
  const keys = key.split(".");
  return (
    lookupTranslation(localeDictionaries[language], keys) ??
    (language !== "en" ? lookupTranslation(localeDictionaries.en, keys) : undefined) ??
    lookupTranslation(localeDictionaries["zh-CN"], keys) ??
    fallback ??
    key
  );
}

/**
 * Safely resolve the persisted UI language in both browser and Node/SSR
 * contexts without importing Zustand store modules into pure render utilities.
 */
export function getStoredUiLanguage(): LanguageCode {
  if (typeof window === "undefined") return "zh-CN";
  try {
    const raw = window.localStorage.getItem("easy-seal-settings");
    if (!raw) return "zh-CN";
    const lang = (JSON.parse(raw) as { state?: { language?: unknown } })?.state?.language;
    if (
      lang === "zh-CN" ||
      lang === "zh-TW" ||
      lang === "ja" ||
      lang === "ko" ||
      lang === "en" ||
      lang === "de" ||
      lang === "fr"
    ) {
      return lang;
    }
  } catch {
    // Ignore storage parse/access errors and fall back to default.
  }
  return "zh-CN";
}

export type LibErrorTranslator = (
  key: string,
  fallback: string,
  params?: Record<string, string | number>,
) => string;

if (typeof globalThis !== "undefined") {
  (globalThis as { __easySealTranslateError?: LibErrorTranslator }).__easySealTranslateError = (
    key,
    fallback,
    params,
  ) => {
    let text = getTranslation(key, getStoredUiLanguage(), fallback);
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        text = text.replace(`{${k}}`, String(v));
      }
    }
    return text;
  };
}
