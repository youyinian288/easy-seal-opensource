"use client";

import { useEffect, useMemo, useState } from "react";
import { useSettingStore, type LanguageCode } from "@/store/useSettingStore";
import { getChromeTranslation } from "@/lib/chrome-translations";

export function useChromeI18n(forcedLocale?: LanguageCode) {
  const storeLanguage = useSettingStore((state) => state.language);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  const language: LanguageCode =
    forcedLocale ?? (hydrated ? storeLanguage : "zh-CN");

  const t = useMemo(
    () => (key: string, fallback?: string): string =>
      getChromeTranslation(key, language, fallback),
    [language],
  );

  return { t, language };
}
