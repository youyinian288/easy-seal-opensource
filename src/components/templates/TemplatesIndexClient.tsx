import Link from "next/link";
import { FileSignature, Sparkles } from "lucide-react";
import { getServerTranslation } from "@/lib/translations-server";
import { FeaturedTemplates } from "@/components/home/FeaturedTemplates";
import {
  LOCALE_LABELS,
  PDF_TOOL_PATHS,
  SEAL_EDITOR_PATHS,
  TEMPLATES_INDEX_PATHS,
} from "@/lib/locale-paths";
import { SUPPORTED_LANGUAGES } from "@/store/useSettingStore";

export function TemplatesIndexClient() {
  const language = "zh-CN" as const;
  const t = (key: string, fallback?: string) =>
    getServerTranslation(key, language, fallback);
  const otherLocales = SUPPORTED_LANGUAGES.filter((code) => code !== "zh-CN");

  return (
    <div className="container mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
      <nav aria-label={t("common.breadcrumb")} className="mb-6 text-xs text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link href="/" prefetch={false} className="hover:text-foreground">
              {t("templatesPage.breadcrumbHome")}
            </Link>
          </li>
          <li>/</li>
          <li className="font-medium text-foreground">{t("templatesPage.breadcrumbTemplates")}</li>
        </ol>
      </nav>

      <header className="page-hero max-w-3xl">
        <h1 className="font-seal-heading text-3xl font-semibold tracking-tight sm:text-4xl">
          {t("templatesPage.title")}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          {t("templatesPage.subtitle")}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          {t("common.templateAuthorization")}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`${SEAL_EDITOR_PATHS[language]}?id=new`}
            prefetch={false}
            className="btn-primary px-5 py-2.5"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {t("templatesPage.blankCanvas")}
          </Link>
          <Link
            href={PDF_TOOL_PATHS[language]}
            prefetch={false}
            className="btn-secondary px-5 py-2.5"
          >
            <FileSignature className="h-4 w-4" aria-hidden="true" />
            {t("nav.pdfs")}
          </Link>
        </div>
        <p className="mt-5 flex flex-wrap gap-4 text-xs text-muted-foreground">
          {otherLocales.map((code) => (
            <Link
              key={code}
              href={TEMPLATES_INDEX_PATHS[code]}
              hrefLang={code}
              prefetch={false}
              className="link-ink font-medium"
            >
              {LOCALE_LABELS[code].native} →
            </Link>
          ))}
        </p>
      </header>

      <section className="border-t pt-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-seal-heading text-2xl font-semibold tracking-tight">
              {t("templatesPage.popularTemplates")}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("templatesPage.popularSubtitle")}
            </p>
          </div>
          <Link
            href="/seals"
            prefetch={false}
            className="link-ink shrink-0 text-sm font-medium"
          >
            {t("templatesPage.mySealsLink")}
          </Link>
        </div>
        <FeaturedTemplates locale="zh-CN" />
      </section>
    </div>
  );
}
