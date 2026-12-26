"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, RotateCcw } from "lucide-react";
import type { SealTemplate } from "@/types";
import type { LanguageCode } from "@/store/useSettingStore";
import { formatSealPhysicalDimensions, resolveSealPhysicalMm } from "@/lib/seal-dimensions";
import { encodeSealPreset, type PresetSealShape } from "@/lib/seal-preset-codec";

const SealCanvas = dynamic(
  () => import("@/components/seal-editor/SealCanvas").then((m) => m.SealCanvas),
  { ssr: false },
);

export interface HeroSpecimenItem {
  id: number;
  name: string;
  title: string;
  shortTitle?: string;
  tag: string;
  template: SealTemplate;
}

interface HeroSealStudioProps {
  locale: LanguageCode;
  editorPath: string;
  specimens: HeroSpecimenItem[];
  actionLabel: string;
}

interface StudioUiCopy {
  mainTextLabel: string;
  mainTextPlaceholder: string;
  subTextLabel: string;
  subTextPlaceholder: string;
  openInEditor: string;
  downloadPng: string;
  resetLabel: string;
  livePreviewLabel: string;
}

const STUDIO_COPY: Record<LanguageCode, StudioUiCopy> = {
  "zh-CN": {
    mainTextLabel: "印章文字",
    mainTextPlaceholder: "输入单位名称或印章文字",
    subTextLabel: "副文字 / 用途",
    subTextPlaceholder: "输入副文字",
    openInEditor: "在编辑器中精调",
    downloadPng: "导出 PNG",
    resetLabel: "重置",
    livePreviewLabel: "实时预览",
  },
  "zh-TW": {
    mainTextLabel: "印章文字",
    mainTextPlaceholder: "輸入公司名稱或印章文字",
    subTextLabel: "副文字 / 用途",
    subTextPlaceholder: "輸入副文字",
    openInEditor: "在編輯器中精調",
    downloadPng: "匯出 PNG",
    resetLabel: "重設",
    livePreviewLabel: "即時預覽",
  },
  en: {
    mainTextLabel: "Stamp text",
    mainTextPlaceholder: "Enter company or stamp text",
    subTextLabel: "Subtitle",
    subTextPlaceholder: "Enter subtitle",
    openInEditor: "Open in Editor",
    downloadPng: "Download PNG",
    resetLabel: "Reset",
    livePreviewLabel: "Live preview",
  },
  ja: {
    mainTextLabel: "印鑑の文字",
    mainTextPlaceholder: "社名や苗字を入力",
    subTextLabel: "副文・役職",
    subTextPlaceholder: "副文を入力",
    openInEditor: "エディタで詳細編集",
    downloadPng: "PNG 保存",
    resetLabel: "リセット",
    livePreviewLabel: "ライブプレビュー",
  },
  ko: {
    mainTextLabel: "도장 문구",
    mainTextPlaceholder: "회사명 또는 성명 입력",
    subTextLabel: "부제 / 용도",
    subTextPlaceholder: "부제 입력",
    openInEditor: "에디터에서 편집",
    downloadPng: "PNG 저장",
    resetLabel: "초기화",
    livePreviewLabel: "실시간 미리보기",
  },
  de: {
    mainTextLabel: "Stempeltext",
    mainTextPlaceholder: "Firmennamen oder Text eingeben",
    subTextLabel: "Zusatztext",
    subTextPlaceholder: "Zusatztext eingeben",
    openInEditor: "Im Editor anpassen",
    downloadPng: "PNG laden",
    resetLabel: "Zurücksetzen",
    livePreviewLabel: "Live-Vorschau",
  },
  fr: {
    mainTextLabel: "Texte du tampon",
    mainTextPlaceholder: "Saisir le texte du tampon",
    subTextLabel: "Sous-titre",
    subTextPlaceholder: "Saisir le sous-titre",
    openInEditor: "Ouvrir l’éditeur",
    downloadPng: "Télécharger PNG",
    resetLabel: "Réinitialiser",
    livePreviewLabel: "Aperçu en direct",
  },
};

const SAMPLE_VARS_BY_LOCALE: Record<LanguageCode, { approver: string; department: string }> = {
  "zh-CN": { approver: "张伟", department: "综合部" },
  "zh-TW": { approver: "陳明華", department: "管理部" },
  ja: { approver: "佐藤", department: "総務部" },
  ko: { approver: "김민수", department: "총무팀" },
  en: { approver: "A. Chen", department: "QA" },
  de: { approver: "A. Weber", department: "Einkauf" },
  fr: { approver: "C. Martin", department: "Compta" },
};

export function HeroSealStudio({
  locale,
  editorPath,
  specimens,
  actionLabel,
}: HeroSealStudioProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [editsById, setEditsById] = useState<
    Record<number, { mainText?: string; subText?: string }>
  >({});
  const [liveActivated, setLiveActivated] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [sealModule, setSealModule] = useState<typeof import("@/lib/seal") | null>(null);

  const copy = STUDIO_COPY[locale] ?? STUDIO_COPY.en;
  const safeIndex = activeIndex < specimens.length ? activeIndex : 0;
  const active = specimens[safeIndex];

  const activeDraft = active ? editsById[active.id] : undefined;
  const currentMainText = active
    ? (activeDraft?.mainText ?? active.template.config.mainText)
    : "";
  const currentSubText = active
    ? (activeDraft?.subText ?? active.template.config.subText)
    : "";

  const isEdited = Boolean(
    active &&
      ((activeDraft?.mainText !== undefined &&
        activeDraft.mainText !== active.template.config.mainText) ||
        (activeDraft?.subText !== undefined &&
          activeDraft.subText !== active.template.config.subText)),
  );

  const needsLive = liveActivated || isEdited;

  useEffect(() => {
    if (!needsLive || sealModule) return;
    let cancelled = false;
    void import("@/lib/seal")
      .then((mod) => {
        if (!cancelled) setSealModule(mod);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [needsLive, sealModule]);

  const liveSeal = useMemo<SealTemplate | null>(() => {
    if (!active) return null;
    const base = active.template;
    const updated: SealTemplate = {
      ...base,
      config: {
        ...base.config,
        mainText: currentMainText,
        subText: currentSubText,
      },
    };
    if (!sealModule) return updated;
    const sample = SAMPLE_VARS_BY_LOCALE[locale] ?? SAMPLE_VARS_BY_LOCALE.en;
    return sealModule.resolveSealForStamping(updated, new Date(), locale, {
      approver: sample.approver,
      department: sample.department,
      filename: "Document.pdf",
      page: 1,
      totalPages: 4,
      keepEmptyPlaceholders: false,
    });
  }, [active, currentMainText, currentSubText, locale, sealModule]);

  const editorHref = useMemo(() => {
    if (!active) return editorPath;
    if (!isEdited) {
      return `${editorPath}?template=${active.id}`;
    }
    const preset = encodeSealPreset({
      locale,
      templateId: active.id,
      shape: active.template.type as PresetSealShape,
      mainText: currentMainText,
      ...(active.template.config.subText || currentSubText
        ? { subText: currentSubText }
        : {}),
    });
    return `${editorPath}?preset=${preset}`;
  }, [active, currentMainText, currentSubText, editorPath, isEdited, locale]);

  const handleDownloadPng = useCallback(async () => {
    if (!active || exporting) return;
    setExporting(true);
    try {
      const [sealLib, { applyPngDpiToBlob, computePngExportDimensions }, { downloadBlob, sanitizeDownloadFilename }] =
        await Promise.all([
          sealModule ? Promise.resolve(sealModule) : import("@/lib/seal"),
          import("@/utils/png-dpi"),
          import("@/utils/download"),
        ]);
      const exportSource: SealTemplate = {
        ...active.template,
        config: {
          ...active.template.config,
          mainText: currentMainText,
          subText: currentSubText,
        },
      };
      const exportSeal = sealLib.resolveSealForStamping(exportSource, new Date(), locale);
      const dims = computePngExportDimensions({
        width: exportSeal.config.width,
        height: exportSeal.config.height,
        physicalWidthMm: exportSeal.config.physicalWidthMm,
        physicalHeightMm: exportSeal.config.physicalHeightMm,
        exportDpi: 300,
      });
      const rendered = await sealLib.renderSealToCanvasWithSize(
        exportSeal,
        dims.pixelWidth,
        dims.pixelHeight,
      );
      const rawBlob = await new Promise<Blob | null>((resolve) =>
        rendered.toBlob((b) => resolve(b), "image/png"),
      );
      if (!rawBlob) return;
      const dpiBlob = await applyPngDpiToBlob(rawBlob, dims.effectiveDpi);
      const safeName = sanitizeDownloadFilename(
        currentMainText.replace(/\s+/g, " ").trim() || active?.name || "seal",
        "seal",
      );
      const hasExplicitExportPhysical =
        (exportSeal.config.physicalWidthMm !== undefined && exportSeal.config.physicalWidthMm > 0) ||
        (exportSeal.config.physicalHeightMm !== undefined && exportSeal.config.physicalHeightMm > 0);
      const widthMm = hasExplicitExportPhysical
        ? resolveSealPhysicalMm(exportSeal.config).physicalWidthMm
        : undefined;
      const sizeTag = widthMm && widthMm > 0 ? `-${widthMm}mm` : "";
      downloadBlob(dpiBlob, `${safeName}${sizeTag}-${dims.effectiveDpi}dpi.png`);
    } finally {
      setExporting(false);
    }
  }, [active, currentMainText, currentSubText, exporting, locale, sealModule]);

  if (specimens.length === 0 || !active || !liveSeal) return null;

  const hasSubText = Boolean(active.template.config.subText);
  const isMultiline = active.template.config.mainText.includes("\n");
  const physicalDim = formatSealPhysicalDimensions(
    active.template.config,
    locale === "en",
  );
  const dimLabel =
    physicalDim ?? `${active.template.config.width}×${active.template.config.height} px`;

  return (
    <div className="cal-plate p-2.5 sm:p-4">
      <div className="cal-window overflow-hidden">
        {/* Top Frosted Window Bar: dots + specimen switcher + dimension badge */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-[#F9FAFB]/95 px-4 py-2.5 sm:px-5">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <span className="hidden shrink-0 items-center gap-1.5 sm:flex" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-[#E5E7EB]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#D1D5DB]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#E5E7EB]" />
            </span>
            {specimens.length > 1 ? (
              <div
                role="tablist"
                aria-label={copy.livePreviewLabel}
                className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-muted p-1"
              >
                {specimens.map((item, idx) => {
                  const isActive = idx === safeIndex;
                  const label = (item.shortTitle ?? item.title).replace(/\n/g, " ");
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveIndex(idx)}
                      className={`max-w-[11.5rem] cursor-pointer truncate rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors ${
                        isActive
                          ? "bg-white text-foreground shadow-[inset_0_0_0_1px_var(--hp-hairline)]"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                      title={item.title}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {active.tag}
              </span>
            )}
          </div>
          <span className="shrink-0 rounded-md bg-muted/90 px-2.5 py-1 font-mono text-[11px] tabular-nums text-muted-foreground">
            {dimLabel}
          </span>
        </div>

        {/* Full-Width 12-Column Live Studio Workspace */}
        <div className="grid md:grid-cols-12">
          {/* Left Controls Column */}
          <div className="flex min-w-0 flex-col justify-between gap-4 border-b border-border bg-[#F9FAFB] p-4 sm:p-6 md:col-span-5 md:border-r md:border-b-0">
            <div className="space-y-4">
              <div className="min-w-0 space-y-1.5">
                <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {active.tag}
                </span>
                <h2 className="text-base font-semibold tracking-tight text-foreground break-words">
                  {active.title}
                </h2>
              </div>

              <div className="space-y-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`hero-seal-main-${locale}`}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {copy.mainTextLabel}
                    </label>
                    {isEdited && !hasSubText && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditsById((prev) => {
                            const next = { ...prev };
                            delete next[active.id];
                            return next;
                          });
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>{copy.resetLabel}</span>
                      </button>
                    )}
                  </div>
                  {isMultiline ? (
                    <textarea
                      id={`hero-seal-main-${locale}`}
                      rows={2}
                      value={currentMainText}
                      placeholder={copy.mainTextPlaceholder}
                      onFocus={() => setLiveActivated(true)}
                      onChange={(e) => {
                        setLiveActivated(true);
                        const val = e.target.value;
                        setEditsById((prev) => ({
                          ...prev,
                          [active.id]: { ...prev[active.id], mainText: val },
                        }));
                      }}
                      className="field w-full resize-none rounded-lg bg-white px-3 py-2 text-sm leading-snug"
                    />
                  ) : (
                    <input
                      id={`hero-seal-main-${locale}`}
                      type="text"
                      value={currentMainText}
                      placeholder={copy.mainTextPlaceholder}
                      onFocus={() => setLiveActivated(true)}
                      onChange={(e) => {
                        setLiveActivated(true);
                        const val = e.target.value;
                        setEditsById((prev) => ({
                          ...prev,
                          [active.id]: { ...prev[active.id], mainText: val },
                        }));
                      }}
                      className="field w-full rounded-lg bg-white px-3 py-2 text-sm"
                    />
                  )}
                </div>

                {hasSubText && (
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={`hero-seal-sub-${locale}`}
                        className="text-xs font-medium text-muted-foreground"
                      >
                        {copy.subTextLabel}
                      </label>
                      {isEdited && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditsById((prev) => {
                              const next = { ...prev };
                              delete next[active.id];
                              return next;
                            });
                          }}
                          className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          <span>{copy.resetLabel}</span>
                        </button>
                      )}
                    </div>
                    <input
                      id={`hero-seal-sub-${locale}`}
                      type="text"
                      value={currentSubText}
                      placeholder={copy.subTextPlaceholder}
                      onFocus={() => setLiveActivated(true)}
                      onChange={(e) => {
                        setLiveActivated(true);
                        const val = e.target.value;
                        setEditsById((prev) => ({
                          ...prev,
                          [active.id]: { ...prev[active.id], subText: val },
                        }));
                      }}
                      className="field w-full rounded-lg bg-white px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <Link
                href={editorHref}
                prefetch={false}
                className="btn-primary min-w-0 flex-1 rounded-xl px-4 py-2.5 text-xs sm:text-sm"
              >
                <span className="truncate">{isEdited ? copy.openInEditor : actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </Link>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleDownloadPng()}
                className="btn-secondary shrink-0 rounded-xl px-4 py-2.5 text-xs sm:text-sm"
              >
                <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{copy.downloadPng}</span>
              </button>
            </div>
          </div>

          {/* Right Warm-Paper Proof Canvas (#FBFAF7) */}
          <div className="paper-texture relative flex min-w-0 flex-col justify-between bg-[#FBFAF7] p-5 sm:p-8 md:col-span-7">
            {/* Subtle formal contract/document wireframe lines */}
            <div aria-hidden="true" className="pointer-events-none space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <div className="h-2.5 w-32 rounded-full bg-[#EAE6DE]" />
                <div className="h-2 w-16 rounded-full bg-[#EAE6DE]/80" />
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="h-1.5 w-full rounded-full bg-[#EAE6DE]/75" />
                <div className="h-1.5 w-5/6 rounded-full bg-[#EAE6DE]/70" />
                <div className="h-1.5 w-2/3 rounded-full bg-[#EAE6DE]/60" />
              </div>
            </div>

            {/* Centered Focal Live Seal Area */}
            <div className="relative my-4 flex h-52 items-center justify-center sm:h-60">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 h-3 w-3 border-t border-l border-[#C8BFB1]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-0 h-3 w-3 border-t border-r border-[#C8BFB1]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-0 h-3 w-3 border-b border-l border-[#C8BFB1]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-0 bottom-0 h-3 w-3 border-r border-b border-[#C8BFB1]"
              />

              {needsLive && sealModule ? (
                <div className="flex h-44 w-44 items-center justify-center sm:h-48 sm:w-48">
                  <SealCanvas seal={liveSeal} highResolution={3} />
                </div>
              ) : (
                <Link
                  key={active.id}
                  href={editorHref}
                  prefetch={false}
                  aria-label={active.title}
                  className="seal-stamp-in flex items-center justify-center p-2 transition-transform duration-150 hover:scale-[1.03]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/previews/${locale}/${active.id}.png`}
                    alt={active.name}
                    width={192}
                    height={192}
                    fetchPriority="high"
                    decoding="async"
                    className="h-40 w-40 object-contain sm:h-48 sm:w-48"
                  />
                </Link>
              )}
            </div>

            {/* Bottom signature hairline */}
            <div
              aria-hidden="true"
              className="pointer-events-none flex items-center justify-between gap-4 border-t border-[#E5E2DC] pt-3"
            >
              <div className="h-px w-28 bg-[#D8D2C8]" />
              <div className="h-1.5 w-20 rounded-full bg-[#EAE6DE]/80" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
