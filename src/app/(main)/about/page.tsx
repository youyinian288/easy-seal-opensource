"use client";

import Link from "next/link";
import {
  ArrowRight,
  Cpu,
  FileSignature,
  Github,
  Globe,
  Lock,
  Scale,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from "lucide-react";
import "@/components/shared/locale-loaders/LocaleLoaderZhCN";
import { useI18n } from "@/hooks/useI18n";
import { PDF_TOOL_PATHS, SEAL_EDITOR_PATHS } from "@/lib/locale-paths";
import { GITHUB_REPO_URL, SITE_URL } from "@/lib/seo";

const ARCHITECTURE_ITEMS = [
  { key: "canvas", icon: Cpu },
  { key: "pdf", icon: FileSignature },
  { key: "storage", icon: Lock },
  { key: "offline", icon: WifiOff },
] as const;

export default function AboutPage() {
  const { t, language } = useI18n();

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-12 sm:px-6">
      {/* Header & trust pills */}
      <section className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <span className="eyebrow inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" />
            {t("about.badges.local")}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium text-foreground">
            {t("about.badges.free")}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-xs font-medium text-foreground">
            <Github className="h-3.5 w-3.5" />
            {t("about.badges.openSource")}
          </span>
        </div>

        <h1 className="font-seal-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          {t("about.title")}
        </h1>
        <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
          {t("about.subtitle")}
        </p>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href={`${SEAL_EDITOR_PATHS[language]}?id=new`}
            className="btn-primary px-5 py-2.5"
          >
            <Sparkles className="h-4 w-4" />
            {t("about.backHomeCta")}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href={PDF_TOOL_PATHS[language]}
            className="btn-secondary px-5 py-2.5"
          >
            <FileSignature className="h-4 w-4 text-foreground" />
            {t("about.stampPdfCta")}
          </Link>
        </div>
      </section>

      {/* Local privacy & offline architecture */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">
          {t("about.howItWorksTitle")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {ARCHITECTURE_ITEMS.map(({ key, icon: Icon }) => (
            <div
              key={key}
              className="surface p-5"
            >
              <div className="mb-3 inline-flex h-8 w-8 items-center justify-center rounded-[4px] border bg-muted text-foreground">
                <Icon className="h-4 w-4" />
              </div>
              <h3 className="text-base font-semibold text-foreground">
                {t(`about.howItWorksItems.${key}.title`)}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {t(`about.howItWorksItems.${key}.description`)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Compliance & authorized use */}
      <section className="border-l-2 border-border-strong pl-5">
        <div className="flex items-start gap-3">
          <Scale className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-foreground">
              {t("about.complianceTitle")}
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t("about.complianceBody")}
            </p>
          </div>
        </div>
      </section>

      {/* Open source & contact */}
      <section className="surface p-6">
        <h2 className="text-lg font-semibold text-foreground">
          {t("about.openSourceTitle")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t("about.openSourceBody")}
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Github className="h-4 w-4" />
            {t("about.githubCta")}
          </a>
          <a
            href={SITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Globe className="h-4 w-4" />
            {t("about.demoCta")}
          </a>
          <a
            href={`${GITHUB_REPO_URL}/issues`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Github className="h-4 w-4" />
            <span>{t("about.contactLabel")}</span>
          </a>
        </div>
      </section>
    </div>
  );
}
