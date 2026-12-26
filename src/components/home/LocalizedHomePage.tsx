import Link from "next/link";
import {
  ArrowRight,
  Download,
  FileSignature,
  Lock,
  ShieldCheck,
  Stamp,
} from "lucide-react";
import { getServerTranslation } from "@/lib/translations-server";
import type { LanguageCode } from "@/store/useSettingStore";
import {
  getLocalizedHomeJsonLd,
  LOCALIZED_HOME_CONTENT,
} from "@/lib/i18n-seo";
import { getAllTemplates } from "@/lib/seal-templates";
import { SiteHeader } from "@/components/shared/SiteHeader";
import { SiteFooter } from "@/components/shared/SiteFooter";
import { LocaleSync } from "@/components/shared/LocaleSync";
import {
  HeroSealStudio,
  type HeroSpecimenItem,
} from "@/components/home/HeroSealStudio";
import { LocalizedTemplates } from "@/components/home/LocalizedTemplates";
import {
  aiPathForLocale,
  PDF_TOOL_PATHS,
  SEAL_EDITOR_PATHS,
  TEMPLATES_INDEX_PATHS,
} from "@/lib/locale-paths";

const FEATURE_ICONS = [Stamp, Download, FileSignature, Lock] as const;

interface LocalizedHomePageProps {
  locale: LanguageCode;
}

export function LocalizedHomePage({ locale }: LocalizedHomePageProps) {
  const content = LOCALIZED_HOME_CONTENT[locale];
  const jsonLd = getLocalizedHomeJsonLd(locale);
  const editorHref = `${SEAL_EDITOR_PATHS[locale]}?id=new`;
  const pdfHref = PDF_TOOL_PATHS[locale];
  const templatesHref = TEMPLATES_INDEX_PATHS[locale];

  const pool = getAllTemplates(locale);
  const heroSpecimens: HeroSpecimenItem[] = content.templates
    .slice(0, 3)
    .flatMap((item): HeroSpecimenItem[] => {
      const matched = pool.find((tpl) =>
        item.matchBy === "nameKey"
          ? tpl.nameKey === item.matchValue
          : tpl.name === item.matchValue,
      );
      if (!matched || typeof matched.id !== "number") return [];
      return [
        {
          id: matched.id,
          name: matched.name,
          title: item.title,
          shortTitle: item.shortTitle,
          tag: item.tag,
          template: { ...matched },
        },
      ];
    });

  return (
    <div className="min-h-screen flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <LocaleSync locale={locale} />
      <SiteHeader locale={locale} />

      <main className="flex-1">
        {/* Hero: Centered Cal.com architecture on crisp #FFFFFF canvas */}
        <section className="bg-background pt-10 pb-8 text-center sm:pt-14 sm:pb-10 lg:pt-20 lg:pb-12">
          <div className="container mx-auto max-w-5xl px-4 sm:px-6">
            <p className="cal-badge mx-auto max-w-full">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-vermilion"
              />
              <span className="min-w-0 break-words">{content.badge}</span>
            </p>

            <h1 className="mx-auto mt-6 max-w-4xl font-sans text-[2.2rem] leading-[1.12] font-semibold tracking-[-0.03em] text-balance text-foreground sm:text-5xl sm:leading-[1.08] lg:text-[3.5rem] lg:leading-[1.06]">
              {content.h1Line1}
              <span className="mt-1 block">{content.h1Line2}</span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg lg:text-[1.125rem]">
              {content.heroDescription}
            </p>

            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href={editorHref}
                prefetch={false}
                className="btn-primary min-h-[50px] w-full rounded-xl px-7 py-3 text-[0.9375rem] sm:w-auto"
              >
                <span>{content.primaryCta}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href={pdfHref}
                prefetch={false}
                className="btn-secondary min-h-[50px] w-full rounded-xl px-7 py-3 text-[0.9375rem] sm:w-auto"
              >
                <FileSignature className="h-4 w-4" aria-hidden="true" />
                <span>{content.secondaryCta}</span>
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
              <a
                href="/examples/stamped-pdf.pdf"
                className="link-ink font-medium"
              >
                {getServerTranslation("common.pdfSample", locale)}
              </a>
              {content.trustPoints.map((point) => (
                <span key={point} className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="h-1 w-1 shrink-0 rounded-full bg-border-strong"
                  />
                  <span>{point}</span>
                </span>
              ))}
              <Link
                href={aiPathForLocale(locale)}
                prefetch={false}
                className="rounded-md border border-border bg-muted/60 px-2.5 py-0.5 font-mono text-[11px] text-foreground transition-colors hover:bg-muted"
              >
                {getServerTranslation("nav.ai", locale)} · MCP / skill.md
              </Link>
            </div>

            <p className="mx-auto mt-5 max-w-3xl text-xs leading-relaxed text-muted-foreground">
              {getServerTranslation("common.complianceNote", locale)}
            </p>
          </div>
        </section>

        {/* Full-Width Live Studio Showcase */}
        {heroSpecimens.length > 0 && (
          <section className="pt-2 pb-16 sm:pb-24">
            <div className="container mx-auto max-w-6xl px-4 sm:px-6">
              <HeroSealStudio
                locale={locale}
                editorPath={SEAL_EDITOR_PATHS[locale]}
                specimens={heroSpecimens}
                actionLabel={content.templateCardAction}
              />
            </div>
          </section>
        )}

        {/* Featured Templates */}
        <section className="section-hairline">
          <div className="container mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-10 flex flex-col justify-between gap-4 sm:mb-12 sm:flex-row sm:items-end">
              <div className="max-w-2xl">
                <h2 className="font-sans text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">
                  {content.templatesHeading}
                </h2>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {content.templatesSubheading}
                </p>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {getServerTranslation("common.templateAuthorization", locale)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-5 text-sm">
                <Link
                  href={templatesHref}
                  prefetch={false}
                  className="link-ink inline-flex items-center gap-1 font-medium"
                >
                  {content.templatesCtaLabel}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href={pdfHref}
                  prefetch={false}
                  className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
                >
                  {content.secondaryCta}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            <LocalizedTemplates
              locale={locale}
              items={content.templates}
              actionLabel={content.templateCardAction}
            />
          </div>
        </section>

        {/* Features: Cal.com 3-Column Asymmetric Bento Grid */}
        <section className="section-hairline">
          <div className="container mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-12 max-w-2xl">
              <h2 className="font-sans text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">
                {content.featuresHeading}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {content.featuresSubheading}
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {content.features.map((feature, index) => {
                const Icon = FEATURE_ICONS[index] ?? Stamp;
                const colClass =
                  index === 0 || index === 3 ? "md:col-span-2" : "md:col-span-1";

                return (
                  <article
                    key={feature.title}
                    className={`${colClass} cal-card flex min-w-0 flex-col justify-between p-2 pb-6`}
                  >
                    <div className="min-w-0">
                      <div
                        aria-hidden="true"
                        className="cal-plate-well flex h-36 items-center justify-center overflow-hidden p-4 sm:h-40"
                      >
                        {index === 0 && (
                          <div className="flex flex-wrap items-center justify-center gap-4 rounded-2xl bg-card px-5 py-3.5 shadow-[var(--shadow-card)]">
                            <div className="flex items-center gap-3">
                              <svg
                                viewBox="0 0 28 28"
                                className="h-7 w-7 text-vermilion"
                                fill="none"
                              >
                                <circle
                                  cx="14"
                                  cy="14"
                                  r="11"
                                  stroke="currentColor"
                                  strokeWidth="1.6"
                                />
                                <circle
                                  cx="14"
                                  cy="14"
                                  r="7.5"
                                  stroke="currentColor"
                                  strokeWidth="0.9"
                                  strokeDasharray="2 2"
                                />
                              </svg>
                              <svg
                                viewBox="0 0 34 24"
                                className="h-6 w-8 text-foreground/80"
                                fill="none"
                              >
                                <ellipse
                                  cx="17"
                                  cy="12"
                                  rx="14"
                                  ry="9"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                />
                              </svg>
                              <svg
                                viewBox="0 0 24 24"
                                className="h-6 w-6 text-foreground/80"
                                fill="none"
                              >
                                <rect
                                  x="3"
                                  y="3"
                                  width="18"
                                  height="18"
                                  rx="2"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                />
                              </svg>
                              <svg
                                viewBox="0 0 32 22"
                                className="h-6 w-8 text-foreground/80"
                                fill="none"
                              >
                                <rect
                                  x="2"
                                  y="3"
                                  width="28"
                                  height="16"
                                  rx="2"
                                  stroke="currentColor"
                                  strokeWidth="1.5"
                                />
                                <line
                                  x1="2"
                                  y1="11"
                                  x2="30"
                                  y2="11"
                                  stroke="currentColor"
                                  strokeWidth="1"
                                />
                              </svg>
                            </div>
                            <div className="flex items-center gap-2.5 border-l border-border pl-3.5">
                              <div className="relative h-1.5 w-16 rounded-full bg-muted">
                                <span className="absolute top-1/2 left-3/5 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-card bg-foreground shadow-2xs" />
                              </div>
                              <div className="relative h-1.5 w-12 rounded-full bg-muted">
                                <span className="absolute top-1/2 left-1/3 h-3 w-3 -translate-y-1/2 rounded-full border-2 border-card bg-vermilion shadow-2xs" />
                              </div>
                            </div>
                          </div>
                        )}

                        {index === 1 && (
                          <div className="flex flex-col items-center justify-center gap-3">
                            <div className="checkerboard-subtle flex h-14 w-20 items-center justify-center rounded-xl border border-border bg-card shadow-2xs">
                              <svg
                                viewBox="0 0 24 24"
                                className="h-8 w-8 text-vermilion"
                                fill="none"
                              >
                                <circle
                                  cx="12"
                                  cy="12"
                                  r="9"
                                  stroke="currentColor"
                                  strokeWidth="1.8"
                                />
                                <polygon
                                  points="12,7 13.3,10.8 17.2,10.8 14,13.1 15.2,16.9 12,14.6 8.8,16.9 10,13.1 6.8,10.8 10.7,10.8"
                                  fill="currentColor"
                                />
                              </svg>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-1.5 font-mono text-[11px] font-medium text-foreground">
                              <span className="rounded-md bg-card px-2 py-0.5 shadow-[var(--shadow-card)]">
                                PNG 2×
                              </span>
                              <span className="rounded-md bg-card px-2 py-0.5 shadow-[var(--shadow-card)]">
                                SVG
                              </span>
                              <span className="rounded-md bg-card px-2 py-0.5 shadow-[var(--shadow-card)]">
                                DXF
                              </span>
                            </div>
                          </div>
                        )}

                        {index === 2 && (
                          <div className="flex items-center justify-center gap-3">
                            <div className="relative h-20 w-16 rounded-lg bg-card p-2 shadow-[var(--shadow-card)]">
                              <div className="space-y-1.5">
                                <div className="h-1.5 w-8 rounded-full bg-muted" />
                                <div className="h-1 w-full rounded-full bg-muted" />
                                <div className="h-1 w-4/5 rounded-full bg-muted" />
                                <div className="h-1 w-2/3 rounded-full bg-muted" />
                              </div>
                              <span className="absolute right-1.5 bottom-1.5 h-5 w-5 rounded-full border-[1.5px] border-vermilion bg-vermilion/10" />
                            </div>
                            <div className="relative h-20 w-16 rounded-lg bg-card p-2 shadow-[var(--shadow-card)]">
                              <div className="space-y-1.5">
                                <div className="h-1.5 w-9 rounded-full bg-muted" />
                                <div className="h-1 w-full rounded-full bg-muted" />
                                <div className="h-1 w-3/4 rounded-full bg-muted" />
                                <div className="h-1 w-3/5 rounded-full bg-muted" />
                              </div>
                              <span className="absolute right-1.5 bottom-1.5 h-5 w-5 rounded-full border-[1.5px] border-vermilion bg-vermilion/10" />
                            </div>
                            <span className="rounded-md bg-card px-2.5 py-1 font-mono text-[11px] font-medium text-muted-foreground shadow-[var(--shadow-card)]">
                              PDF
                            </span>
                          </div>
                        )}

                        {index === 3 && (
                          <div className="flex flex-wrap items-center justify-center gap-2.5 rounded-2xl bg-card px-5 py-3.5 font-mono text-xs font-medium text-foreground shadow-[var(--shadow-card)]">
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-3 py-1.5">
                              <ShieldCheck className="h-3.5 w-3.5 text-vermilion" />
                              <span>IndexedDB</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-3 py-1.5">
                              <FileSignature className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>pdf-lib</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-3 py-1.5">
                              <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                              <span>0 KB</span>
                            </span>
                          </div>
                        )}

                        {index > 3 && (
                          <Icon
                            className="h-10 w-10 text-foreground/75"
                            strokeWidth={1.5}
                          />
                        )}
                      </div>

                      <div className="min-w-0 px-4 pt-5">
                        <div className="mb-2 flex min-w-0 items-start gap-2">
                          <Icon
                            className="mt-0.5 h-4 w-4 shrink-0 text-foreground"
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                          <h3 className="min-w-0 break-words text-base font-semibold tracking-tight text-foreground sm:text-lg">
                            {feature.title}
                          </h3>
                        </div>
                        <p className="text-sm leading-relaxed text-muted-foreground">
                          {feature.description}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3 Steps HowTo */}
        <section className="section-hairline">
          <div className="container mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mb-12 max-w-2xl">
              <h2 className="font-sans text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">
                {content.stepsHeading}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {content.stepsSubheading}
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-3">
              {content.steps.map((item) => (
                <div
                  key={item.step}
                  className="cal-card flex flex-col justify-between p-6 sm:p-7"
                >
                  <div>
                    <span
                      aria-hidden="true"
                      className="inline-flex h-8 items-center justify-center rounded-lg bg-muted px-2.5 font-mono text-xs font-semibold tabular-nums text-foreground"
                    >
                      {item.step}
                    </span>
                    <h3 className="mt-4 text-base font-semibold tracking-tight text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                  <div className="mt-6 border-t border-border pt-4">
                    <Link
                      href={item.href}
                      prefetch={false}
                      className="link-ink inline-flex w-fit items-center gap-1 text-sm font-medium"
                    >
                      {item.cta}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Privacy Comparison */}
        <section className="section-hairline">
          <div className="container mx-auto max-w-5xl px-4 sm:px-6">
            <div className="mb-10 max-w-2xl">
              <h2 className="font-sans text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">
                {content.comparisonHeading}
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
                {content.comparisonSubheading}
              </p>
            </div>

            <div className="cal-plate p-2 sm:p-3">
              <div className="overflow-hidden rounded-[20px] bg-card shadow-[var(--shadow-card)]">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="border-b border-border text-xs tracking-wider text-muted-foreground uppercase">
                      <tr>
                        <th className="py-4 pr-6 pl-6 font-medium">
                          {content.comparisonColumns[0]}
                        </th>
                        <th className="bg-[#F9FAFB] px-6 py-4 font-semibold text-foreground">
                          {content.comparisonColumns[1]}
                        </th>
                        <th className="py-4 pr-6 pl-6 font-medium">
                          {content.comparisonColumns[2]}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {content.comparisonRows.map((row) => (
                        <tr key={row.dimension}>
                          <td className="py-4 pr-6 pl-6 font-medium text-foreground">
                            {row.dimension}
                          </td>
                          <td className="bg-[#F9FAFB] px-6 py-4 font-medium text-foreground">
                            {row.easySeal}
                          </td>
                          <td className="py-4 pr-6 pl-6 text-muted-foreground">
                            {row.cloud}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ: Cal.com Sticky-Left 2-Column Layout */}
        <section className="section-hairline">
          <div className="container mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-14">
              <div className="lg:sticky lg:top-24 lg:self-start">
                <h2 className="font-sans text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">
                  {content.faqHeading}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {content.faqSubheading}
                </p>
              </div>

              <div className="min-w-0 space-y-3">
                {content.faqs.map((faq, index) => (
                  <details
                    key={faq.question}
                    open={index === 0}
                    className="cal-card group rounded-[20px] px-5 py-4 sm:px-6 sm:py-5"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-medium text-foreground">
                      <span>{faq.question}</span>
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-[#F9FAFB] text-base leading-none font-light text-muted-foreground">
                        <span className="inline-flex h-4 w-4 items-center justify-center transition-transform duration-200 group-open:rotate-45">
                          +
                        </span>
                      </span>
                    </summary>
                    <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                      {faq.answer}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Bottom CTA: Cal.com plate framing warm #FBFAF7 paper sheet */}
        <section className="section-hairline">
          <div className="container mx-auto max-w-5xl px-4 sm:px-6">
            <div className="cal-plate p-2.5 sm:p-4">
              <div className="paper-texture relative overflow-hidden rounded-[20px] border border-[#E5E2DC] bg-[#FBFAF7] px-6 py-12 text-center shadow-[inset_0_1px_0_rgb(255_255_255/0.8)] sm:px-12 sm:py-16">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-4 left-4 h-3 w-3 border-t border-l border-[#CFC7BA]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-4 right-4 h-3 w-3 border-t border-r border-[#CFC7BA]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-4 left-4 h-3 w-3 border-b border-l border-[#CFC7BA]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-4 bottom-4 h-3 w-3 border-r border-b border-[#CFC7BA]"
                />

                <h2 className="font-sans text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">
                  {content.bottomTitle}
                </h2>
                <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                  {content.bottomDescription}
                </p>
                <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                  <Link
                    href={editorHref}
                    prefetch={false}
                    className="btn-primary min-h-[50px] w-full rounded-xl px-7 py-3 text-[0.9375rem] sm:w-auto"
                  >
                    <span>{content.bottomPrimaryCta}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <Link
                    href={pdfHref}
                    prefetch={false}
                    className="btn-secondary min-h-[50px] w-full rounded-xl px-7 py-3 text-[0.9375rem] sm:w-auto"
                  >
                    {content.bottomSecondaryCta}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter locale={locale} />
    </div>
  );
}
