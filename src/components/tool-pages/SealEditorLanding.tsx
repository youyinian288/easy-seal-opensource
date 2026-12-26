import Link from "next/link";
import {
  ArrowRight,
  FileSignature,
} from "lucide-react";
import { LocaleSync } from "@/components/shared/LocaleSync";
import { LegacyLangRedirect } from "@/components/shared/LegacyLangRedirect";
import { SealEditorClient } from "@/components/seal-editor/SealEditorClient";
import { LOCALIZED_HOME_CONTENT } from "@/lib/i18n-seo";
import {
  LOCALE_HOME_PATHS,
  PDF_TOOL_PATHS,
  SEAL_EDITOR_PATHS,
  sealsPathForLocale,
  TEMPLATES_INDEX_PATHS,
} from "@/lib/locale-paths";
import { EditorLocaleLinks } from "@/components/shared/EditorLocaleLinks";
import { getAllTemplates } from "@/lib/seal-templates";
import { getServerTranslation } from "@/lib/translations-server";
import {
  getSealEditorJsonLd,
  SEAL_EDITOR_LANDING_CONTENT,
} from "@/lib/tool-pages";
import {
  SUPPORTED_LANGUAGES,
  type LanguageCode,
} from "@/store/useSettingStore";

interface SealEditorLandingProps {
  locale: LanguageCode;
}

interface TemplateCard {
  title: string;
  tag: string;
  desc: string;
  href: string;
}

function getTemplateCards(locale: LanguageCode): TemplateCard[] {
  const editorPath = SEAL_EDITOR_PATHS[locale];
  const pool = getAllTemplates(locale);
  const cards: TemplateCard[] = [];

  for (const item of LOCALIZED_HOME_CONTENT[locale].templates) {
    const template = pool.find((candidate) =>
      item.matchBy === "nameKey"
        ? candidate.nameKey === item.matchValue
        : candidate.name === item.matchValue,
    );
    if (template) {
      cards.push({
        title: item.title,
        tag: item.tag,
        desc: item.desc,
        href: `${editorPath}?template=${template.id}`,
      });
    }
  }

  return cards;
}

/**
 * Shared, server-rendered landing-page body for the five language versions of
 * the seal editor. The interactive editor is the same client component on
 * every URL; only the copy, internal links and JSON-LD change.
 */
export function SealEditorLanding({ locale }: SealEditorLandingProps) {
  const content = SEAL_EDITOR_LANDING_CONTENT[locale];
  const jsonLd = getSealEditorJsonLd(locale);
  const homeHref = LOCALE_HOME_PATHS[locale];
  const pdfHref = PDF_TOOL_PATHS[locale];
  const sealsHref = sealsPathForLocale(locale);
  const templatesHref = TEMPLATES_INDEX_PATHS[locale];
  const templateCards = getTemplateCards(locale);
  const otherLocales = SUPPORTED_LANGUAGES.filter((code) => code !== locale);

  return (
    <>
      <LegacyLangRedirect kind="seal-editor" />
      <LocaleSync locale={locale} />
      <SealEditorClient locale={locale} />

      <section className="border-t bg-background">
        <div className="container mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
          />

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

          <h1 className="font-seal-heading mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            {content.h1}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            {content.intro}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={templatesHref} prefetch={false} className="btn-secondary px-5 py-2.5">
              <span>{content.templatesCta}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href={pdfHref} prefetch={false} className="btn-secondary px-5 py-2.5">
              <FileSignature className="h-4 w-4" aria-hidden="true" />
              {content.pdfCta}
            </Link>
          </div>

          <EditorLocaleLinks
            otherLocales={otherLocales}
            ariaLabel={getServerTranslation("common.languageLabel", locale)}
          />

          <section className="mt-12 border-t pt-10">
            <h2 className="font-seal-heading text-2xl font-semibold tracking-tight">
              {content.templatesHeading}
            </h2>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {templateCards.map((card) => (
                <Link
                  key={card.href}
                  href={card.href}
                  rel="nofollow"
                  prefetch={false}
                  className="surface-interactive flex flex-col justify-between p-4 text-sm"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-foreground">{card.title}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {card.desc}
                    </p>
                  </div>
                  <span className="eyebrow mt-3 text-[11px]">
                    {card.tag}
                  </span>
                </Link>
              ))}
            </div>
          </section>

          <section className="mt-12 border-t pt-10">
            <h2 className="font-seal-heading text-2xl font-semibold tracking-tight">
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
          </section>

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
              <Link href={pdfHref} prefetch={false} className="btn-secondary px-4 py-2 text-xs">
                {content.pdfCta}
              </Link>
              <Link href={sealsHref} prefetch={false} className="btn-secondary px-4 py-2 text-xs">
                {content.sealsCta}
              </Link>
              <Link href={templatesHref} prefetch={false} className="btn-secondary px-4 py-2 text-xs">
                {content.templatesCta}
              </Link>
            </div>
          </section>
        </div>
      </section>
    </>
  );
}
