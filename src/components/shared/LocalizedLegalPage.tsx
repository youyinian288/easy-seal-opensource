import Link from "next/link";
import { LocalizedPageShell } from "@/components/shared/LocalizedPageShell";
import { feedbackPathForLocale, LOCALE_HOME_PATHS } from "@/lib/locale-paths";
import { SITE_URL } from "@/lib/seo";
import { getServerTranslation } from "@/lib/translations-server";
import type { LanguageCode } from "@/store/useSettingStore";

interface LocalizedLegalPageProps {
  kind: "privacy" | "terms";
  locale: LanguageCode;
  path: string;
}

export function LocalizedLegalPage({
  kind,
  locale,
  path,
}: LocalizedLegalPageProps) {
  const t = (key: string) => getServerTranslation(key, locale);
  const operator = process.env.NEXT_PUBLIC_SITE_OPERATOR?.trim();
  const title = t(`legal.${kind}Title`);
  const homePath = LOCALE_HOME_PATHS[locale];

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Easy Seal",
        item: `${SITE_URL}${homePath}`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: title,
        item: `${SITE_URL}${path}`,
      },
    ],
  };

  return (
    <LocalizedPageShell locale={locale}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <article className="mx-auto max-w-[68ch] space-y-5 px-4 py-12 text-[15px] leading-[1.8] text-muted-foreground sm:px-6">
        <header className="page-hero mb-6">
          <h1 className="font-seal-heading text-3xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
        </header>
        {operator && (
          <p className="text-foreground">
            {t("legal.operator")} {operator}
          </p>
        )}
        <p>{t(`legal.${kind}1`)}</p>
        <p>{t(`legal.${kind}2`)}</p>
        <p>{t(`legal.${kind}3`)}</p>
        <p>{t(`legal.${kind}4`)}</p>
        <Link
          href={feedbackPathForLocale(locale)}
          prefetch={false}
          className="link-ink inline-block pt-2 text-sm font-medium"
        >
          {t("common.contact")}
        </Link>
      </article>
    </LocalizedPageShell>
  );
}
