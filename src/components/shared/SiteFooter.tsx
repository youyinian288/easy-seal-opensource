"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Globe } from "lucide-react";
import { useChromeI18n } from "@/hooks/useChromeI18n";
import {
  aboutPathForLocale,
  aiPathForLocale,
  getRouteLocale,
  LOCALE_HOME_PATHS,
  LOCALE_LABELS,
  PDF_TOOL_PATHS,
  privacyPathForLocale,
  resolveLanguageTargetPath,
  SEAL_EDITOR_PATHS,
  sealsPathForLocale,
  settingsPathForLocale,
  STAMP_REMOVER_PATHS,
  TEMPLATES_INDEX_PATHS,
  termsPathForLocale,
} from "@/lib/locale-paths";
import { getIosAppStoreUrl } from "@/lib/promo";
import { GITHUB_REPO_URL } from "@/lib/seo";
import {
  SUPPORTED_LANGUAGES,
  useSettingStore,
  type LanguageCode,
} from "@/store/useSettingStore";
import { DonateLinks } from "@/components/shared/DonateLinks";

export function SiteFooter({ locale }: { locale?: LanguageCode }) {
  const pathname = usePathname();
  const router = useRouter();
  const routeLocale = getRouteLocale(pathname);
  const { language, t } = useChromeI18n(locale ?? routeLocale ?? undefined);
  const setLanguage = useSettingStore((state) => state.setLanguage);
  const operator = process.env.NEXT_PUBLIC_SITE_OPERATOR?.trim();
  const icp = process.env.NEXT_PUBLIC_SITE_ICP?.trim();
  const homeHref = LOCALE_HOME_PATHS[language] ?? "/";
  const templatesHref = TEMPLATES_INDEX_PATHS[language] ?? "/templates";

  return (
    <footer className="border-t border-border bg-background text-xs text-muted-foreground">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col gap-3 py-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-xl space-y-1.5">
            <p className="font-sans text-sm font-semibold tracking-tight text-foreground">
              Easy Seal
              <span className="ml-2 font-sans text-xs font-normal text-muted-foreground">
                {t("description")}
              </span>
            </p>
            <p className="leading-relaxed">{t("common.privacyNote")}</p>
            <p className="leading-relaxed">{t("common.complianceNote")}</p>
          </div>
          <nav
            aria-label={t("common.languageLabel")}
            className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 sm:justify-end"
          >
            <Globe
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
            />
            {SUPPORTED_LANGUAGES.map((code) => {
              const effectiveLocale = locale ?? routeLocale ?? undefined;
              const targetPath = resolveLanguageTargetPath(
                pathname,
                effectiveLocale,
                code,
              );
              const cleanCurrentPath = pathname
                ? pathname === "/"
                  ? "/"
                  : pathname.replace(/\/+$/, "")
                : "";
              const isQueryAwareEditor =
                cleanCurrentPath === "/pdf-signer" ||
                Object.values(SEAL_EDITOR_PATHS).includes(cleanCurrentPath);
              return (
                <Link
                  key={code}
                  href={targetPath ?? LOCALE_HOME_PATHS[code]}
                  hrefLang={code}
                  prefetch={false}
                  aria-current={code === language ? "true" : undefined}
                  onClick={(event) => {
                    setLanguage(code);
                    if (!targetPath) {
                      event.preventDefault();
                      return;
                    }
                    if (isQueryAwareEditor && typeof window !== "undefined" && window.location.search) {
                      event.preventDefault();
                      const nextWithSearch = resolveLanguageTargetPath(
                        pathname,
                        effectiveLocale,
                        code,
                        window.location.search,
                      );
                      if (nextWithSearch) router.push(nextWithSearch);
                    }
                  }}
                  className={`rounded-lg px-2.5 py-1 transition-colors ${
                    code === language
                      ? "bg-muted font-medium text-foreground"
                      : "hover:bg-muted/70 hover:text-foreground"
                  }`}
                >
                  {LOCALE_LABELS[code].native}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 border-t py-6">
          <nav
            aria-label={t("common.footerNavigation")}
            className="flex flex-wrap items-center gap-x-5 gap-y-2"
          >
            <Link
              href={homeHref}
              prefetch={false}
              className="text-foreground/85 underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("nav.home")}
            </Link>
            <Link
              href={SEAL_EDITOR_PATHS[language] ?? "/seal-editor"}
              prefetch={false}
              className="text-foreground/85 underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("sealEditor.title")}
            </Link>
            <Link
              href={templatesHref}
              prefetch={false}
              className="text-foreground/85 underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("nav.templates")}
            </Link>
            <Link
              href={sealsPathForLocale(language)}
              prefetch={false}
              className="text-foreground/85 underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("nav.seals")}
            </Link>
            <Link
              href={PDF_TOOL_PATHS[language] ?? "/pdf"}
              prefetch={false}
              className="text-foreground/85 underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("nav.pdfs")}
            </Link>
            <Link
              href={STAMP_REMOVER_PATHS[language] ?? "/stamp-background-remover"}
              prefetch={false}
              className="text-foreground/85 underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("nav.stampRemover")}
            </Link>
            <Link
              href={aboutPathForLocale(language)}
              prefetch={false}
              className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("nav.about")}
            </Link>
            <Link
              href={aiPathForLocale(language)}
              prefetch={false}
              className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("nav.ai")}
            </Link>
            <Link
              href={settingsPathForLocale(language)}
              rel="nofollow"
              prefetch={false}
              className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("nav.settings")}
            </Link>
            <Link
              href={privacyPathForLocale(language)}
              prefetch={false}
              className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("legal.privacyTitle")}
            </Link>
            <Link
              href={termsPathForLocale(language)}
              prefetch={false}
              className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("legal.termsTitle")}
            </Link>
          </nav>
        </div>

        <div className="flex flex-col gap-3 border-t py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span>© {operator || "Easy Seal"}</span>
            <span aria-hidden="true">·</span>
            <a
              href={getIosAppStoreUrl("web_footer")}
              target="_blank"
              rel="noopener"
              className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("promo.navAppLabel")}
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              GitHub
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={`${GITHUB_REPO_URL}/issues`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              {t("common.contact")}
            </a>
            {icp && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href="https://beian.miit.gov.cn/"
                  className="underline-offset-4 transition-colors hover:text-foreground hover:underline"
                >
                  {icp}
                </a>
              </>
            )}
          </div>
          <DonateLinks language={language} variant="footer" />
        </div>
      </div>
    </footer>
  );
}
