import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getServerTranslation } from "@/lib/translations-server";
import { getAllTemplates } from "@/lib/seal-templates";
import { FEATURED_TEMPLATE_CARDS } from "@/lib/featured-template-cards";
import { SEAL_EDITOR_PATHS } from "@/lib/locale-paths";
import type { LanguageCode } from "@/store/useSettingStore";
import type { SealTemplate } from "@/types";

export function FeaturedTemplates({ locale = "zh-CN" }: { locale?: LanguageCode }) {
  const language: LanguageCode = locale;
  const t = (key: string, fallback?: string) =>
    getServerTranslation(key, language, fallback);
  const pool = getAllTemplates(language);
  const localized = FEATURED_TEMPLATE_CARDS[language] ?? FEATURED_TEMPLATE_CARDS["zh-CN"];

  const featuredCards = localized.templates
    .map((item) => {
      const matched = pool.find((tpl) =>
        item.matchBy === "nameKey"
          ? tpl.nameKey === item.matchValue
          : tpl.name === item.matchValue,
      );
      return matched ? { ...item, template: matched } : null;
    })
    .filter(
      (entry): entry is (typeof localized.templates)[number] & { template: SealTemplate } =>
        Boolean(entry),
    );

  // Also append up to 6 seal-script / carved templates from the current language pool
  const featuredIds = new Set(featuredCards.map((c) => c.template.id));
  const extraCarved = pool
    .filter((tpl) => !featuredIds.has(tpl.id) && (tpl.config.distressed || tpl.config.carvingStyle === "yin"))
    .slice(0, 6);

  return (
    <div className="space-y-8">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {featuredCards.map(({ title, tag, desc, template }) => (
          <Link
            key={`${language}-${template.id}`}
            href={`${SEAL_EDITOR_PATHS[language]}?template=${template.id}`}
            rel="nofollow"
            prefetch={false}
            className="surface-interactive group flex flex-col justify-between p-5"
          >
            <div>
              <div className="mb-4 flex h-40 items-center justify-center rounded-[8px] bg-canvas p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/previews/${language}/${template.id}.png`}
                  alt={template.name}
                  width={120}
                  height={120}
                  loading="lazy"
                  decoding="async"
                  className="pointer-events-none select-none object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                  style={{ width: 120, height: 120 }}
                />
              </div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="eyebrow">{tag}</span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                  {localized.templateCardAction}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </div>
              <h3 className="text-base font-medium text-foreground">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {desc}
              </p>
            </div>
          </Link>
        ))}
      </div>

      {extraCarved.length > 0 && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {extraCarved.map((template) => {
            const label = template.nameKey ? t(`templates.${template.nameKey}`, template.name) : template.name;
            return (
              <Link
                key={`${language}-${template.id}`}
                href={`${SEAL_EDITOR_PATHS[language]}?template=${template.id}`}
                rel="nofollow"
                prefetch={false}
                className="surface-interactive group flex flex-col justify-between p-5"
              >
                <div>
                  <div className="mb-4 flex h-40 items-center justify-center rounded-[8px] bg-canvas p-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/previews/${language}/${template.id}.png`}
                      alt={template.name}
                      width={120}
                      height={120}
                      loading="lazy"
                      decoding="async"
                      className="pointer-events-none select-none object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                      style={{ width: 120, height: 120 }}
                    />
                  </div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="eyebrow">
                      {template.config.carvingStyle === "yin" ? t("editorExtra.carvingYin") : t("editorExtra.carvingYang")}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                      {localized.templateCardAction}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="text-base font-medium text-foreground">{label}</h3>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {template.config.width} × {template.config.height} px · {t("templatesPage.pixelsPng")}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
