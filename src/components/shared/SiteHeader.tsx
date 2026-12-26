"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Github, Smartphone } from "lucide-react";
import { useChromeI18n } from "@/hooks/useChromeI18n";
import { getIosAppStoreUrl } from "@/lib/promo";
import { GITHUB_REPO_URL } from "@/lib/seo";
import type { LanguageCode } from "@/store/useSettingStore";
import {
  getRouteLocale,
  LOCALE_HOME_PATHS,
  PDF_TOOL_PATHS,
  sealsPathForLocale,
  settingsPathForLocale,
  TEMPLATES_INDEX_PATHS,
} from "@/lib/locale-paths";

export function SiteHeader({
  locale,
  showGitHub = true,
}: {
  locale?: LanguageCode;
  showGitHub?: boolean;
}) {
  const pathname = usePathname();
  const routeLocale = getRouteLocale(pathname);
  const { language, t } = useChromeI18n(locale ?? routeLocale ?? undefined);

  const homeHref = LOCALE_HOME_PATHS[language] ?? "/";
  const cleanCurrentPath = !pathname || pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  const templatesNavHref = TEMPLATES_INDEX_PATHS[language] ?? "/templates";
  const sealsNavHref = sealsPathForLocale(language);
  const pdfNavHref = PDF_TOOL_PATHS[language] ?? "/pdf";
  const settingsNavHref = settingsPathForLocale(language);

  const isNavActive = (target: string) => {
    const cleanTarget = target === "/" ? "/" : target.replace(/\/+$/, "");
    if (cleanTarget === "/") return cleanCurrentPath === "/";
    return (
      cleanCurrentPath === cleanTarget ||
      cleanCurrentPath.startsWith(`${cleanTarget}/`)
    );
  };

  const navLinkClass = (target: string) =>
    `rounded-lg px-2.5 py-1.5 transition-colors ${
      isNavActive(target)
        ? "bg-card font-medium text-foreground shadow-[inset_0_0_0_1px_var(--hp-hairline)]"
        : "text-muted-foreground hover:bg-card/70 hover:text-foreground"
    }`;

  return (
    <header className="pointer-events-none sticky top-0 z-30 px-3 pt-2.5 pb-1 sm:px-6 sm:pt-3">
      <div className="pointer-events-auto mx-auto flex min-h-14 w-full max-w-6xl flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 rounded-2xl bg-[#F4F4F4]/80 px-3.5 py-2 shadow-[var(--shadow-glass)] backdrop-blur-md sm:flex-nowrap sm:px-5">
        <div className="order-1 flex shrink-0 items-center gap-2">
          <Link
            href={homeHref}
            prefetch={false}
            className="flex shrink-0 items-center gap-2.5 font-sans text-base font-semibold tracking-tight text-foreground transition-opacity hover:opacity-80"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-56.c1df9863.webp"
              srcSet="/logo-56.c1df9863.webp 1x, /logo-112.0cbcae1d.webp 2x"
              alt=""
              width={24}
              height={24}
              decoding="async"
              className="shrink-0 rounded-[6px]"
            />
            <span>Easy Seal</span>
          </Link>
        </div>

        <nav
          aria-label={t("common.mainNavigation")}
          className="order-3 flex w-full flex-wrap items-center gap-x-1 gap-y-1 text-xs sm:order-2 sm:ml-auto sm:w-auto sm:text-sm md:gap-1.5"
        >
          <Link
            className={navLinkClass(templatesNavHref)}
            href={templatesNavHref}
            aria-current={isNavActive(templatesNavHref) ? "page" : undefined}
            prefetch={false}
          >
            {t("nav.templates")}
          </Link>
          <Link
            className={navLinkClass("/seals")}
            href={sealsNavHref}
            aria-current={isNavActive("/seals") ? "page" : undefined}
            prefetch={false}
          >
            {t("nav.seals")}
          </Link>
          <Link
            className={navLinkClass(pdfNavHref)}
            href={pdfNavHref}
            aria-current={isNavActive(pdfNavHref) ? "page" : undefined}
            prefetch={false}
          >
            {t("nav.pdfs")}
          </Link>
          <Link
            className={navLinkClass("/settings")}
            href={settingsNavHref}
            aria-current={isNavActive("/settings") ? "page" : undefined}
            prefetch={false}
          >
            {t("nav.settings")}
          </Link>
        </nav>

        <div className="order-2 ml-auto flex shrink-0 items-center gap-1 sm:order-3 sm:ml-2 lg:border-l lg:border-border/80 lg:pl-2.5">
          <a
            href={getIosAppStoreUrl("web_header")}
            target="_blank"
            rel="noopener"
            aria-label={t("promo.navAppLabel")}
            title={t("promo.appDownload")}
            className="btn-ghost h-8 min-w-8 px-2 text-xs"
          >
            <Smartphone aria-hidden="true" className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("promo.navAppLabel")}</span>
          </a>

          {showGitHub && (
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub"
              title="GitHub"
              className="btn-ghost h-8 min-w-8 px-2 text-xs"
            >
              <Github aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">GitHub</span>
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
