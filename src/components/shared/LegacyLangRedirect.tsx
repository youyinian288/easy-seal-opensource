"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  normalizeSupportedLanguage,
  type LanguageCode,
} from "@/store/useSettingStore";
import { LOCALE_HOME_PATHS, PDF_TOOL_PATHS, SEAL_EDITOR_PATHS } from "@/lib/locale-paths";

interface LegacyLangRedirectProps {
  kind: "home" | "pdf" | "seal-editor";
}

const DEFAULT_LOCALE: LanguageCode = "zh-CN";

/**
 * Old entry URLs used `?lang=` to switch the tool UI while keeping the
 * simplified-Chinese URL. Now that every language has its own indexable page,
 * move those visitors to the matching page and keep the business parameters
 * (`id`, `template`, ...) intact.
 *
 * Runs after hydration so the static HTML stays untouched for crawlers; this
 * is a UX redirect, not a server rule.
 */
export function LegacyLangRedirect({ kind }: LegacyLangRedirectProps) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const lang = normalizeSupportedLanguage(params.get("lang"));

    if (!lang) return;

    const paths =
      kind === "home"
        ? LOCALE_HOME_PATHS
        : kind === "pdf"
          ? PDF_TOOL_PATHS
          : SEAL_EDITOR_PATHS;
    const target = paths[lang];

    if (lang === DEFAULT_LOCALE && pathname === target) return;
    if (!target || target === pathname) return;

    params.delete("lang");
    const query = params.toString();

    router.replace(query ? `${target}?${query}` : target);
  }, [kind, pathname, router]);

  return null;
}
