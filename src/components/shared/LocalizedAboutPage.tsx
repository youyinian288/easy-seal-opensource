import Link from "next/link";
import {
  ArrowRight,
  Cpu,
  FileSignature,
  Github,
  Globe,
  Lock,
  Scale,
  WifiOff,
} from "lucide-react";
import { LocalizedPageShell } from "@/components/shared/LocalizedPageShell";
import {
  LOCALE_HOME_PATHS,
  PDF_TOOL_PATHS,
  SEAL_EDITOR_PATHS,
} from "@/lib/locale-paths";
import {
  APP_ENTITY_ID,
  getCreatorEntity,
  getIosAppEntity,
  getWebAppEntity,
  GITHUB_REPO_URL,
  SITE_URL,
} from "@/lib/seo";
import { getServerTranslation } from "@/lib/translations-server";
import type { LanguageCode } from "@/store/useSettingStore";

const ARCHITECTURE_ITEMS = [
  { key: "canvas", icon: Cpu },
  { key: "pdf", icon: FileSignature },
  { key: "storage", icon: Lock },
  { key: "offline", icon: WifiOff },
] as const;

interface LocalizedAboutPageProps {
  locale: LanguageCode;
  path: string;
  description: string;
  featureList: string[];
}

export function LocalizedAboutPage({
  locale,
  path,
  description,
  featureList,
}: LocalizedAboutPageProps) {
  const t = (key: string) => getServerTranslation(key, locale);
  const homePath = LOCALE_HOME_PATHS[locale];
  const homeUrl = homePath === "/" ? SITE_URL : `${SITE_URL}${homePath}`;
  const title = t("about.title");

  const aboutJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "AboutPage",
        "@id": `${SITE_URL}${path}#page`,
        url: `${SITE_URL}${path}`,
        name: title,
        inLanguage: locale,
        mainEntity: {
          "@id": APP_ENTITY_ID,
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Easy Seal",
            item: homeUrl,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: title,
            item: `${SITE_URL}${path}`,
          },
        ],
      },
      getCreatorEntity(),
      getWebAppEntity({
        locale,
        url: homeUrl,
        description,
        featureList,
      }),
      getIosAppEntity(),
    ],
  };

  return (
    <LocalizedPageShell locale={locale}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutJsonLd) }}
      />
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-4 py-12 sm:px-6">
        <section className="page-hero mb-0 space-y-4">
          <div className="eyebrow flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{t("about.badges.local")}</span>
            <span aria-hidden="true">·</span>
            <span>{t("about.badges.free")}</span>
            <span aria-hidden="true">·</span>
            <span>{t("about.badges.openSource")}</span>
          </div>

          <h1 className="font-seal-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {title}
          </h1>
          <p className="max-w-[68ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
            {t("about.subtitle")}
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={`${SEAL_EDITOR_PATHS[locale]}?id=new`}
              prefetch={false}
              className="btn-primary px-5 py-2.5"
            >
              <span>{t("about.backHomeCta")}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href={PDF_TOOL_PATHS[locale]}
              prefetch={false}
              className="btn-secondary px-5 py-2.5"
            >
              <FileSignature className="h-4 w-4" aria-hidden="true" />
              {t("about.stampPdfCta")}
            </Link>
          </div>
        </section>

        <section className="space-y-5">
          <h2 className="font-seal-heading text-2xl font-semibold tracking-tight text-foreground">
            {t("about.howItWorksTitle")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {ARCHITECTURE_ITEMS.map(({ key, icon: Icon }) => (
              <div key={key} className="surface p-5">
                <Icon className="mb-3 h-4 w-4 text-foreground" strokeWidth={1.6} aria-hidden="true" />
                <h3 className="text-base font-medium text-foreground">
                  {t(`about.howItWorksItems.${key}.title`)}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {t(`about.howItWorksItems.${key}.description`)}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-l-2 border-border-strong pl-5">
          <div className="flex items-start gap-3">
            <Scale className="mt-0.5 h-4 w-4 shrink-0 text-foreground" strokeWidth={1.6} aria-hidden="true" />
            <div className="space-y-1.5">
              <h2 className="font-seal-heading text-lg font-semibold text-foreground">
                {t("about.complianceTitle")}
              </h2>
              <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
                {t("about.complianceBody")}
              </p>
            </div>
          </div>
        </section>

        <section className="surface p-6">
          <h2 className="font-seal-heading text-lg font-semibold text-foreground">
            {t("about.openSourceTitle")}
          </h2>
          <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
            {t("about.openSourceBody")}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <a
              href={GITHUB_REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary px-4 py-2 text-xs"
            >
              <Github className="h-3.5 w-3.5" aria-hidden="true" />
              {t("about.githubCta")}
            </a>
            <a
              href={homeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary px-4 py-2 text-xs"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              {t("about.demoCta")}
            </a>
            <a
              href={`${GITHUB_REPO_URL}/issues`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary px-4 py-2 text-xs"
            >
              <Github className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t("about.contactLabel")}</span>
            </a>
          </div>
        </section>
      </div>
    </LocalizedPageShell>
  );
}
