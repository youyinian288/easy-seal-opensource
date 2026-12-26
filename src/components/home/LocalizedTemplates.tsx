import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getAllTemplates } from "@/lib/seal-templates";
import type { LanguageCode } from "@/store/useSettingStore";
import type { LocalizedTemplateCard } from "@/lib/i18n-seo";
import { SEAL_EDITOR_PATHS } from "@/lib/locale-paths";
import type { SealTemplate } from "@/types";

interface LocalizedTemplatesProps {
  locale: LanguageCode;
  items: LocalizedTemplateCard[];
  actionLabel: string;
}

export function LocalizedTemplates({
  locale,
  items,
  actionLabel,
}: LocalizedTemplatesProps) {
  const pool = getAllTemplates(locale);

  const cards = items
    .map((item) => {
      const matched = pool.find((tpl) =>
        item.matchBy === "nameKey"
          ? tpl.nameKey === item.matchValue
          : tpl.name === item.matchValue,
      );
      return matched ? { ...item, template: matched } : null;
    })
    .filter(
      (
        entry,
      ): entry is LocalizedTemplateCard & {
        template: SealTemplate;
      } => Boolean(entry),
    );

  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map(({ title, tag, desc, template }) => (
        <Link
          key={`${locale}-${template.id}`}
          href={`${SEAL_EDITOR_PATHS[locale]}?template=${template.id}`}
          rel="nofollow"
          prefetch={false}
          className="cal-card group flex flex-col justify-between p-2 pb-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-card-hover)]"
        >
          <div>
            <div className="surface-paper relative flex h-44 items-center justify-center rounded-[18px] p-4">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 left-2.5 h-2.5 w-2.5 border-t border-l border-[#CFC7BA]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 right-2.5 h-2.5 w-2.5 border-t border-r border-[#CFC7BA]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2.5 left-2.5 h-2.5 w-2.5 border-b border-l border-[#CFC7BA]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 bottom-2.5 h-2.5 w-2.5 border-r border-b border-[#CFC7BA]"
              />
              {/* Pre-rendered 2x static template preview; keeps template catalog & canvas engine out of homepage client JS. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/previews/${locale}/${template.id}.png`}
                alt={template.name}
                width={120}
                height={120}
                loading="lazy"
                decoding="async"
                className="pointer-events-none select-none object-contain transition-transform duration-200 group-hover:scale-[1.05]"
                style={{ width: 120, height: 120 }}
              />
            </div>
            <div className="px-3 pt-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium tracking-wide text-muted-foreground">
                  {tag}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
                  {actionLabel}
                  <ArrowRight
                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </div>
              <h3 className="text-base font-medium text-foreground">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {desc}
              </p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
