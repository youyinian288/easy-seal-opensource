import Link from "next/link";
import {
  ArrowRight,
  FileSignature,
} from "lucide-react";
import { PdfListClient } from "@/components/pdf/PdfListClient";
import { LegacyLangRedirect } from "@/components/shared/LegacyLangRedirect";
import { LocaleSync } from "@/components/shared/LocaleSync";
import { LocalizedPageShell } from "@/components/shared/LocalizedPageShell";
import {
  LOCALE_HOME_PATHS,
  LOCALE_LABELS,
  PDF_TOOL_PATHS,
  SEAL_EDITOR_PATHS,
  sealsPathForLocale,
  TEMPLATES_INDEX_PATHS,
} from "@/lib/locale-paths";
import {
  getPdfToolJsonLd,
  PDF_TOOL_LANDING_CONTENT,
} from "@/lib/tool-pages";
import { getServerTranslation } from "@/lib/translations-server";
import {
  SUPPORTED_LANGUAGES,
  type LanguageCode,
} from "@/store/useSettingStore";

interface PdfToolLandingProps {
  locale: LanguageCode;
  /** Localized pages bring their own header/footer; /pdf uses the (main) layout. */
  withChrome?: boolean;
}

function PdfToolBody({
  locale,
  syncLocale = true,
}: {
  locale: LanguageCode;
  syncLocale?: boolean;
}) {
  const content = PDF_TOOL_LANDING_CONTENT[locale];
  const jsonLd = getPdfToolJsonLd(locale);
  const homeHref = LOCALE_HOME_PATHS[locale];
  const editorHref = SEAL_EDITOR_PATHS[locale];
  const templatesHref = TEMPLATES_INDEX_PATHS[locale];
  const sealsHref = sealsPathForLocale(locale);
  const otherLocales = SUPPORTED_LANGUAGES.filter((code) => code !== locale);

  return (
    <>
      <LegacyLangRedirect kind="pdf" />
      {syncLocale ? <LocaleSync locale={locale} /> : null}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <PdfListClient
        heading={content.h1}
        intro={content.managerIntro}
        primaryCta={content.primaryCta}
        primaryNote={content.primaryNote}
        locale={locale}
      />

      <section className="border-t bg-background">
        <div className="container mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
          <nav
            aria-label={getServerTranslation("common.breadcrumb", locale)}
            className="mb-6 text-xs text-muted-foreground"
          >
            <ol className="flex flex-wrap items-center gap-2">
              <li>
                <Link href={homeHref} prefetch={false} className="hover:text-foreground">
                  {content.homeLabel}
                </Link>
              </li>
              <li>/</li>
              <li className="font-medium text-foreground">
                {content.breadcrumbLabel}
              </li>
            </ol>
          </nav>

          <p className="eyebrow">{content.badge}</p>

          <h2 className="font-seal-heading mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
            {content.stepsHeading}
          </h2>
          <ol className="mt-6 divide-y border-y">
            {content.steps.map((step, index) => (
              <li
                key={step.title}
                className="flex items-start gap-5 py-5"
              >
                <span aria-hidden="true" className="font-seal-heading shrink-0 text-xl font-normal text-muted-foreground">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-base font-medium text-foreground">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {step.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={editorHref} prefetch={false} className="btn-secondary px-5 py-2.5">
              <span>{content.editorCta}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href={templatesHref} prefetch={false} className="btn-secondary px-5 py-2.5">
              <FileSignature className="h-4 w-4" aria-hidden="true" />
              {content.templatesCta}
            </Link>
          </div>

          <nav
            aria-label={getServerTranslation("common.languageLabel", locale)}
            className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground"
          >
            {otherLocales.map((code) => (
              <Link
                key={code}
                href={PDF_TOOL_PATHS[code]}
                hrefLang={code}
                prefetch={false}
                className="link-ink font-medium"
              >
                {LOCALE_LABELS[code].native}
              </Link>
            ))}
          </nav>

          <section className="mt-12 border-t pt-10">
            <h2 className="font-seal-heading text-2xl font-semibold tracking-tight">
              {content.faqsHeading}
            </h2>
            <div className="mt-6 divide-y border-y">
              {content.faqs.map((faq, index) => (
                <details
                  key={faq.question}
                  open={index === 0}
                  className="group py-4"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium sm:text-base">
                    <span>{faq.question}</span>
                    <span className="mr-1.5 inline-flex h-5 w-5 shrink-0 items-center justify-center text-lg leading-none font-light text-muted-foreground transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </section>

          <section className="mt-12 border-t pt-10">
            <h2 className="font-seal-heading text-lg font-semibold">
              {content.nextHeading}
            </h2>
            <div className="mt-4 flex flex-wrap gap-2.5 text-sm">
              <Link href={templatesHref} prefetch={false} className="btn-secondary px-4 py-2 text-xs">
                {content.templatesCta}
              </Link>
              <Link href={sealsHref} prefetch={false} className="btn-secondary px-4 py-2 text-xs">
                {content.sealsCta}
              </Link>
              <Link href={editorHref} prefetch={false} className="btn-secondary px-4 py-2 text-xs">
                {content.editorCta}
              </Link>
            </div>
          </section>
        </div>
      </section>
    </>
  );
}

export function PdfToolLanding({
  locale,
  withChrome = false,
}: PdfToolLandingProps) {
  if (!withChrome) return <PdfToolBody locale={locale} syncLocale />;

  return (
    <LocalizedPageShell locale={locale}>
      <PdfToolBody locale={locale} syncLocale={false} />
    </LocalizedPageShell>
  );
}
