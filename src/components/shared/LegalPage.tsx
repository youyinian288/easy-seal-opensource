"use client";

import { useI18n } from "@/hooks/useI18n";
import { GITHUB_REPO_URL } from "@/lib/seo";

export function LegalPage({ kind }: { kind: "privacy" | "terms" }) {
  const { t } = useI18n();
  const operator = process.env.NEXT_PUBLIC_SITE_OPERATOR?.trim();

  return (
    <article className="mx-auto max-w-[68ch] space-y-5 px-4 py-12 text-[15px] leading-[1.8] text-muted-foreground sm:px-6">
      <header className="page-hero mb-6">
        <h1 className="font-seal-heading text-3xl font-semibold tracking-tight text-foreground">
          {t(`legal.${kind}Title`)}
        </h1>
      </header>
      {operator && <p className="text-foreground">{t("legal.operator")} {operator}</p>}
      <p>{t(`legal.${kind}1`)}</p>
      <p>{t(`legal.${kind}2`)}</p>
      <p>{t(`legal.${kind}3`)}</p>
      <p>{t(`legal.${kind}4`)}</p>
      <a
        href={`${GITHUB_REPO_URL}/issues`}
        target="_blank"
        rel="noopener noreferrer"
        className="link-ink inline-block pt-2 text-sm font-medium"
      >
        {t("common.contact")}
      </a>
    </article>
  );
}
