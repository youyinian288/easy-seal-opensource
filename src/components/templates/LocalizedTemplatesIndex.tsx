import Link from "next/link";
import { ArrowRight, FileSignature, Sparkles } from "lucide-react";
import { LocalizedPageShell } from "@/components/shared/LocalizedPageShell";
import { FeaturedTemplates } from "@/components/home/FeaturedTemplates";
import { LOCALIZED_HOME_CONTENT } from "@/lib/i18n-seo";
import {
  LOCALE_HOME_PATHS,
  LOCALE_LABELS,
  PDF_TOOL_PATHS,
  SEAL_EDITOR_PATHS,
  TEMPLATES_INDEX_PATHS,
} from "@/lib/locale-paths";
import { SITE_URL } from "@/lib/seo";
import { getServerTranslation } from "@/lib/translations-server";
import { SUPPORTED_LANGUAGES, type LanguageCode } from "@/store/useSettingStore";

interface LocalizedTemplatesIndexProps {
  locale: LanguageCode;
}

export function LocalizedTemplatesIndex({ locale }: LocalizedTemplatesIndexProps) {
  const t = (key: string, fallback?: string) =>
    getServerTranslation(key, locale, fallback);
  const content = LOCALIZED_HOME_CONTENT[locale];
  const homePath = LOCALE_HOME_PATHS[locale];
  const indexPath = TEMPLATES_INDEX_PATHS[locale];
  const editorHref = `${SEAL_EDITOR_PATHS[locale]}?id=new`;
  const pdfHref = PDF_TOOL_PATHS[locale];
  const otherLocales = SUPPORTED_LANGUAGES.filter((code) => code !== locale);

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: t("templatesPage.breadcrumbHome", "Home"),
            item: homePath === "/" ? SITE_URL : `${SITE_URL}${homePath}`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: t("templatesPage.breadcrumbTemplates", "Templates"),
            item: `${SITE_URL}${indexPath}`,
          },
        ],
      },
      {
        "@type": "CollectionPage",
        name: content.templatesHeading,
        url: `${SITE_URL}${indexPath}`,
        description: content.templatesSubheading,
      },
    ],
  };

  return (
    <LocalizedPageShell locale={locale}>
      <div className="container mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />

        <nav
          aria-label={t("common.breadcrumb", "Breadcrumb")}
          className="mb-6 text-xs text-muted-foreground"
        >
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link href={homePath} prefetch={false} className="hover:text-foreground">
                {t("templatesPage.breadcrumbHome", "Home")}
              </Link>
            </li>
            <li>/</li>
            <li className="font-medium text-foreground">
              {t("templatesPage.breadcrumbTemplates", "Templates")}
            </li>
          </ol>
        </nav>

        <header className="page-hero max-w-3xl">
          <p className="eyebrow">{content.badge}</p>
          <h1 className="font-seal-heading mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            {content.templatesHeading}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            {content.templatesSubheading}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            {t("common.templateAuthorization")}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={editorHref} prefetch={false} className="btn-primary px-6 py-2.5">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{content.primaryCta}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href={pdfHref} prefetch={false} className="btn-secondary px-5 py-2.5">
              <FileSignature className="h-4 w-4" aria-hidden="true" />
              <span>{content.secondaryCta}</span>
            </Link>
          </div>
          <div className="mt-5 flex flex-wrap gap-4 text-xs text-muted-foreground">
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
          </div>
        </header>

        <section className="mt-8 border-t pt-10">
          <FeaturedTemplates locale={locale} />
        </section>
      </div>
    </LocalizedPageShell>
  );
}
