"use client";

import { useEffect } from "react";
import { isLocaleLoaded, loadLocaleDictionary } from "@/lib/translations";
import {
  normalizeSupportedLanguage,
  useSettingStore,
  type LanguageCode,
} from "@/store/useSettingStore";

interface LocaleSyncProps {
  locale: LanguageCode;
}

/**
 * Keeps `<html lang>` and the persisted language store aligned with
 * the visited localized landing page (/zh-tw, /ja, /ko, /en).
 */
export function LocaleSync({ locale }: LocaleSyncProps) {
  const setLanguage = useSettingStore((state) => state.setLanguage);

  useEffect(() => {
    const langParam = normalizeSupportedLanguage(new URLSearchParams(window.location.search).get("lang"));
    if (langParam && langParam !== locale) {
      return;
    }
    document.documentElement.lang = locale;
    setLanguage(locale);
    if (!isLocaleLoaded(locale)) {
      void loadLocaleDictionary(locale);
    }
  }, [locale, setLanguage]);

  return null;
}
