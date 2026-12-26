import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getServerTranslation } from "@/lib/translations-server";
import { getAllTemplates, sealTemplates } from "@/lib/seal-templates";
import { SEAL_EDITOR_PATHS } from "@/lib/locale-paths";
import type { LanguageCode } from "@/store/useSettingStore";
import type { SealTemplate } from "@/types";

interface TemplatePreviewGridProps {
  templateKeys: string[];
  /** Force a locale so a static page renders localized labels during SSG. */
  locale?: LanguageCode;
}

export function TemplatePreviewGrid({
  templateKeys,
  locale = "zh-CN",
}: TemplatePreviewGridProps) {
  const language: LanguageCode = locale;
  const t = (key: string, fallback?: string) =>
    getServerTranslation(key, language, fallback);
  const pool = getAllTemplates(language);

  const templates = templateKeys
    .map((key) => {
      const localMatch = pool.find((item) => item.nameKey === key || item.name === key);
      if (localMatch) return { template: localMatch, previewLocale: language };
      const fallbackMatch = sealTemplates.find((item) => item.nameKey === key);
      return fallbackMatch
        ? { template: fallbackMatch, previewLocale: "zh-CN" as LanguageCode }
        : null;
    })
    .filter(
      (entry): entry is { template: SealTemplate; previewLocale: LanguageCode } =>
        Boolean(entry),
    );

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {templates.map(({ template, previewLocale }) => {
        const label = template.nameKey
          ? t(`templates.${template.nameKey}`, template.name)
          : template.name;
        return (
          <Link
            key={`${language}-${template.id}`}
            href={`${SEAL_EDITOR_PATHS[language]}?template=${template.id}`}
            rel="nofollow"
            prefetch={false}
            className="surface-interactive group flex flex-col justify-between p-4"
          >
            <div>
              <div className="mb-4 flex h-36 items-center justify-center rounded-[8px] bg-canvas p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/previews/${previewLocale}/${template.id}.png`}
                  alt={template.name}
                  width={112}
                  height={112}
                  loading="lazy"
                  decoding="async"
                  className="pointer-events-none select-none object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                  style={{ width: 112, height: 112 }}
                />
              </div>
              <h3 className="text-sm font-medium text-foreground">
                {label}
              </h3>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                {template.config.width} × {template.config.height} px · {t("templatesPage.pixelsPng")}
              </p>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
              {t("templatesPage.useTemplate")}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </Link>
        );
      })}
    </div>
  );
}
