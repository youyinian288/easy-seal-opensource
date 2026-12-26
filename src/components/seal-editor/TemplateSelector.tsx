"use client";

import { useMemo, useState } from "react";
import type { SealTemplate } from "@/types";
import { getAllTemplates, getTemplateDomain, SEAL_DOMAINS, type SealDomain } from "@/lib/seal-templates";
import { useI18n } from "@/hooks/useI18n";
import { SealPreview } from "@/components/seal-preview/SealPreview";
import type { LanguageCode } from "@/store/useSettingStore";

interface TemplateSelectorProps {
  onSelect: (template: SealTemplate | null) => void;
  locale?: LanguageCode;
}

const DOMAIN_LABEL_KEYS: Record<SealDomain, string> = {
  corporate: "editorExtra.domainCorporate",
  finance: "editorExtra.domainFinance",
  engineering: "editorExtra.domainEngineering",
  logistics: "editorExtra.domainLogistics",
  medical: "editorExtra.domainMedical",
  culture: "editorExtra.domainCulture",
};

export function TemplateSelector({ onSelect, locale }: TemplateSelectorProps) {
  const { t, language } = useI18n(locale);
  const sealTemplates = useMemo(() => getAllTemplates(language), [language]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selectedTemplate = sealTemplates.find(template => template.id === selectedId);
  const templateLabel = (template: SealTemplate) =>
    template.nameKey ? t(`templates.${template.nameKey}`, template.name) : template.name;

  const [domain, setDomain] = useState<"all" | SealDomain>("all");
  const [region, setRegion] = useState<"all" | "TW" | "HK" | "other">("all");
  const [category, setCategory] = useState("all");
  const hasTwHkRegions = useMemo(() => {
    const regions = new Set(sealTemplates.map((tpl) => tpl.config.regionVariant).filter(Boolean));
    return regions.has("TW") && regions.has("HK");
  }, [sealTemplates]);
  const regionCategories = useMemo(
    () => [
      { key: "all" as const, label: t("editorExtra.regionAll") },
      { key: "TW" as const, label: t("editorExtra.regionTW") },
      { key: "HK" as const, label: t("editorExtra.regionHK") },
      { key: "other" as const, label: t("editorExtra.regionGeneral") },
    ],
    [t],
  );
  const availableDomains = useMemo(() => {
    const present = new Set(sealTemplates.map(getTemplateDomain));
    return SEAL_DOMAINS.filter(d => present.has(d));
  }, [sealTemplates]);
  const domainCategories: Array<{ key: "all" | SealDomain; label: string }> = [
    { key: "all", label: t("editorExtra.domainAll") },
    ...availableDomains.map(d => ({ key: d, label: t(DOMAIN_LABEL_KEYS[d]) })),
  ];
  const categories = [
    { key: "all", label: t("editorExtra.all") },
    { key: "circle", label: t("editorExtra.circle") },
    { key: "oval", label: t("editorExtra.oval") },
    { key: "triangle", label: t("editorExtra.triangle") },
    { key: "square", label: t("editorExtra.square") },
    { key: "rectangle", label: t("editorExtra.rectangle") },
  ];
  const filteredTemplates = useMemo(
    () =>
      sealTemplates.filter(
        template =>
          (domain === "all" || getTemplateDomain(template) === domain) &&
          (!hasTwHkRegions ||
            region === "all" ||
            (region === "other"
              ? !template.config.regionVariant
              : template.config.regionVariant === region)) &&
          (category === "all" || template.type === category),
      ),
    [sealTemplates, domain, hasTwHkRegions, region, category],
  );
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      {/* 顶部标题栏 */}
      <div className="flex items-center justify-between border-b border-border bg-card px-5 py-3.5">
        <h2 className="font-sans text-base font-semibold tracking-tight text-foreground">
          {t("sealEditor.selectTemplate")}
        </h2>
        <button
          type="button"
          className="btn-ghost text-xs"
          onClick={() => onSelect(null)}
        >
          {t("common.back")}
        </button>
      </div>

      <div className="flex flex-col gap-2.5 border-b border-border bg-card px-4 py-3">
        {hasTwHkRegions && (
          <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label={t("editorExtra.regionAll")}>
            {regionCategories.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                aria-pressed={key === region}
                className="cursor-pointer rounded-[6px] border border-transparent px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:border-[#191919] aria-pressed:bg-[#191919] aria-pressed:text-white"
                onClick={() => {
                  setRegion(key);
                  setSelectedId(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-1.5">
          {domainCategories.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === domain}
              className="cursor-pointer rounded-[6px] border border-transparent px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:border-[#191919] aria-pressed:bg-[#191919] aria-pressed:text-white"
              onClick={() => {
                setDomain(key);
                setSelectedId(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-1.5">
          {categories.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === category}
              className="cursor-pointer rounded-[6px] border border-border px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground aria-pressed:border-foreground aria-pressed:bg-muted aria-pressed:font-medium aria-pressed:text-foreground"
              onClick={() => {
                setCategory(key);
                setSelectedId(null);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 模板网格 */}
      <div className="flex-1 overflow-auto p-4 sm:p-6">
        <div className="mx-auto grid max-w-5xl grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
          {filteredTemplates.map((template) => (
            <button
              type="button"
              aria-pressed={selectedTemplate?.id === template.id}
              key={template.id ?? template.name}
              className={`min-w-0 cursor-pointer rounded-[8px] border p-3 text-left transition-colors sm:p-4 ${
                selectedTemplate?.id === template.id
                  ? "border-foreground bg-muted"
                  : "border-border bg-card hover:border-border-strong/75"
              }`}
              onClick={() => setSelectedId(template.id ?? null)}
            >
              <div className="mb-3 flex aspect-square w-full items-center justify-center overflow-hidden rounded-[8px] bg-canvas">
                <div className="flex h-full w-full items-center justify-center p-2">
                  <SealPreview seal={template} size={112} locale={language} usePresetStaticPreview className="max-h-full max-w-full object-contain" />
                </div>
              </div>
              <h4 className="break-words text-center text-sm font-medium leading-tight text-foreground">
                {templateLabel(template)}
              </h4>
            </button>
          ))}
        </div>
      </div>

      {/* 底部操作栏 */}
      {selectedTemplate && (
        <div className="border-t bg-card px-5 py-3.5">
          <div className="mx-auto flex max-w-5xl gap-3">
            <button
              type="button"
              className="btn-primary min-w-0 flex-1 py-2.5"
              onClick={() => onSelect(selectedTemplate)}
            >
              {t("sealEditor.useTemplate")}
            </button>
            <button
              type="button"
              className="btn-secondary min-w-0 flex-1 py-2.5"
              onClick={() => setSelectedId(null)}
            >
              {t("common.cancel")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
