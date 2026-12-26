"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  getRouteLocale,
  LOCALE_HOME_PATHS,
  LOCALE_LABELS,
  SEAL_EDITOR_PATHS,
  TEMPLATES_INDEX_PATHS,
} from "@/lib/locale-paths";
import { getChromeTranslation } from "@/lib/chrome-translations";
import {
  SUPPORTED_LANGUAGES,
  useSettingStore,
  type LanguageCode,
} from "@/store/useSettingStore";

export function NotFoundClient() {
  const [language, setLanguage] = useState<LanguageCode>("zh-CN");

  useEffect(() => {
    const pathname = window.location.pathname;
    const cleanPath = !pathname || pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
    const routeLocale = getRouteLocale(cleanPath);
    const hasPrefixedRoute = routeLocale !== null && routeLocale !== "zh-CN";
    const resolved: LanguageCode = hasPrefixedRoute
      ? routeLocale
      : useSettingStore.getState().language;

    setLanguage(resolved);
    document.documentElement.lang = resolved;
    document.title = `${getChromeTranslation("notFound.title", resolved)} | Easy Seal`;
  }, []);

  const t = (key: string) => getChromeTranslation(key, language);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-16 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-4 font-seal-heading text-3xl font-semibold tracking-tight sm:text-4xl">
        {t("notFound.title")}
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">
        {t("notFound.description")}
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
        <Link href={LOCALE_HOME_PATHS[language]} className="btn-primary">
          {t("notFound.backHome")}
        </Link>
        <Link href={TEMPLATES_INDEX_PATHS[language]} className="btn-secondary">
          {t("notFound.browseTemplates")}
        </Link>
        <Link
          href={`${SEAL_EDITOR_PATHS[language]}?id=new`}
          className="btn-secondary"
        >
          {t("notFound.startCreating")}
        </Link>
      </div>

      <nav
        aria-label={t("common.languageLabel")}
        className="mt-10 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground"
      >
        {SUPPORTED_LANGUAGES.map((code) => (
          <Link
            key={code}
            href={LOCALE_HOME_PATHS[code]}
            hrefLang={code}
            className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
          >
            {LOCALE_LABELS[code].native}
          </Link>
        ))}
      </nav>
    </main>
  );
}
