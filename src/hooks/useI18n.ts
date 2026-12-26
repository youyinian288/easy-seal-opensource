"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useSettingStore, type LanguageCode } from "@/store/useSettingStore";
import {
  getLocaleRegistryVersion,
  getTranslation,
  isLocaleLoaded,
  loadLocaleDictionary,
  subscribeLocaleRegistry,
  type TranslationKey,
} from "@/lib/translations";

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function useI18n(forcedLocale?: LanguageCode) {
  const storeLanguage = useSettingStore((state) => state.language);
  const isClient = useIsClient();
  const localeVersion = useSyncExternalStore(
    subscribeLocaleRegistry,
    getLocaleRegistryVersion,
    getLocaleRegistryVersion,
  );

  const language: LanguageCode =
    forcedLocale ?? (isClient ? storeLanguage : "zh-CN");

  useEffect(() => {
    if (!isLocaleLoaded(language)) {
      void loadLocaleDictionary(language);
    }
  }, [language]);

  const t = useMemo(() => {
    void localeVersion;
    return (key: TranslationKey, fallback?: string): string =>
      getTranslation(key, language, fallback);
  }, [language, localeVersion]);

  return { t, language };
}
