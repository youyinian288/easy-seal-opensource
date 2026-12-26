"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/hooks/useI18n";
import { useSealStore } from "@/store/useSealStore";
import type { SealTemplate } from "@/types";
import { formatSealPhysicalDimensions, getTextLayers } from "@/lib/seal";
import type { SealTableRow, TextConfig } from "@/types/seal";
import {
  addDays,
  applySealDatePrefix,
  formatInputDateValue,
  formatSealDate,
  formatSerialCode,
  getReiwaYearLabel,
  getRocYear,
  incrementCodeString,
  parseSealDate,
  resolveSealDateLocale,
  type SealDateFormat,
} from "@/utils/date";
import {
  getFontOptionsForLanguage,
  getLoadedCustomFonts,
  loadLocalCustomFont,
} from "@/utils/fontUtils";
import { SealImagePicker, type SealImagePickerProps } from "./SealImagePicker";
import { useSettingStore, type LanguageCode } from "@/store/useSettingStore";

const GROUP_SUGGESTIONS_BY_LOCALE: Record<LanguageCode, readonly string[]> = {
  "zh-CN": ["审批", "财务", "法务", "质检", "公司印章", "物流"],
  "zh-TW": ["簽核", "財務", "法務", "品管", "公司章", "物流"],
  ja: ["承認・稟議", "経理・請求", "法務・契約", "品質管理", "社印・角印", "物流・受領"],
  ko: ["결재", "재무·회계", "법무·계약", "품질관리", "회사 직인", "물류"],
  en: ["AEC", "AP / Finance", "Legal", "QC / QA", "Company", "Logistics"],
  de: ["Freigabe", "Buchhaltung", "Recht", "QS / Prüfung", "Firma", "Logistik"],
  fr: ["Validation", "Comptabilité", "Juridique", "Qualité", "Entreprise", "Logistique"],
};

const GLOBAL_PHYSICAL_MM_PRESETS = [
  { mm: 42, label: "42mm", enLabel: '42mm / 1.65"' },
  { mm: 40, label: "40mm", enLabel: "40mm" },
  { mm: 38, label: "38mm", enLabel: '38mm / 1.5"' },
  { mm: 45, label: '45mm / 1.75"', enLabel: '45mm / 1.75"' },
  { mm: 51, label: "51mm", enLabel: '51mm / 2"' },
  { mm: 25, label: "25mm", enLabel: '25mm / 1"' },
  { mm: 21, label: "21mm", enLabel: "21mm" },
  { mm: 18, label: "18mm", enLabel: "18mm" },
  { mm: 10.5, label: "10.5mm", enLabel: "10.5mm" },
] as const;

const DACH_COMPANY_PRESETS: Record<"DE" | "AT" | "CH", string> = {
  DE: "Muster GmbH\nMusterstraße 12 · 10115 Berlin\nTel. 030 1234567 · info@muster-gmbh.de\nHRB 12345 B · Amtsgericht Charlottenburg\nUSt-IdNr. DE123456789",
  AT: "Beispiel GmbH\nKärntner Straße 10 · 1010 Wien\nTel. +43 1 1234567 · beispiel.at\nFN 123456a · HG Wien · UID ATU12345678",
  CH: "Helvetia Consulting AG\nBahnhofstrasse 42 · 8001 Zürich\nTel. +41 44 123 45 67 · helvetia.ch\nCHE-123.456.789 MWST",
};

const TW_HK_COMPANY_PRESETS: Record<"TW" | "HK", string> = {
  TW: "晨光科技股份有限公司\n統一編號：24581930\n台北市信義區松仁路100號8樓\nTEL：(02) 2345-6789",
  HK: "HARBOUR VIEW TRADING LIMITED\n海景貿易有限公司\nRoom 1802, 18/F, Central, Hong Kong\nBR No.: 65432108 · Tel: +852 2810 1234",
};

const TW_HK_PHYSICAL_MM_PRESETS = [
  { mm: 15, label: "15mm (5分小章)" },
  { mm: 18, label: "18mm (6分小章)" },
  { mm: 21, label: "21mm (香港小圓章)" },
  { mm: 24, label: "24mm (8分大章/香港圓章)" },
  { mm: 27, label: "27mm (9分大章)" },
  { mm: 30, label: "30mm (1吋大章)" },
  { mm: 40, label: "40mm (台灣發票章)" },
  { mm: 45, label: "45mm (香港橢圓章)" },
  { mm: 64, label: "64mm (香港條形簽名章)" },
] as const;

const AEC_STATUS_PILLS = ["APPROVED", "REVIEWED", "REJECTED", "REVISE & RESUBMIT"] as const;

const JP_PHYSICAL_MM_PRESETS = [
  { mm: 6, label: "6mm (訂正印)" },
  { mm: 10.5, label: "10.5mm (認印)" },
  { mm: 12, label: "12mm (認印)" },
  { mm: 15, label: "15mm (日付印)" },
  { mm: 18, label: "18mm (丸印)" },
  { mm: 21, label: "21mm (角印)" },
  { mm: 24, label: "24mm (大角印)" },
  { mm: 30, label: "30mm (データ印)" },
] as const;

const KO_PHYSICAL_MM_PRESETS = [
  { mm: 12, label: "12mm (결재인)" },
  { mm: 15, label: "15mm (성명인)" },
  { mm: 18, label: "18mm (법인인감)" },
  { mm: 21, label: "21mm (사각 직인)" },
  { mm: 24, label: "24mm (대형 직인)" },
  { mm: 40, label: "40mm (타원 부서인)" },
  { mm: 48, label: "48mm (업무 스탬프)" },
  { mm: 58, label: "58mm (사업자명판)" },
] as const;

const INK_COLOR_PRESETS = [
  { hex: "#cf3029", labelKey: "editorExtra.inkPresetVermilion", fallback: "Classic Vermilion" },
  { hex: "#bc392a", labelKey: "editorExtra.inkPresetDeepVermilion", fallback: "Deep Vermilion" },
  { hex: "#e53935", labelKey: "editorExtra.inkPresetShachihataRed", fallback: "Shachihata Red" },
  { hex: "#1f4e8c", labelKey: "editorExtra.inkPresetBusinessBlue", fallback: "Business Blue" },
  { hex: "#5b21b6", labelKey: "editorExtra.inkPresetBusinessPurple", fallback: "Business Purple" },
  { hex: "#242424", labelKey: "editorExtra.inkPresetSumiBlack", fallback: "Sumi Black" },
  { hex: "#1b7a43", labelKey: "editorExtra.inkPresetApprovalGreen", fallback: "Approval Green" },
] as const;

function getDateFormatsForLanguage(language: LanguageCode): Array<{ value: SealDateFormat; label: string }> {
  const now = new Date();
  const ry = getReiwaYearLabel(now) ?? "8";
  const rocY = getRocYear(now) ?? 115;
  const reiwaLabels: Record<LanguageCode, { short: string; rShort: string; zeroShort: string; full: string }> = {
    "zh-CN": { short: `和历 (令${ry}.M.D)`, rShort: `和历 (R${ry}.MM.DD)`, zeroShort: `和历 (0${ry}.MM.DD)`, full: `和历 (令和${ry}年M月D日)` },
    "zh-TW": { short: `和曆 (令${ry}.M.D)`, rShort: `和曆 (R${ry}.MM.DD)`, zeroShort: `和曆 (0${ry}.MM.DD)`, full: `和曆 (令和${ry}年M月D日)` },
    ja: { short: `令和 (令${ry}.M.D)`, rShort: `令和 (R${ry}.MM.DD)`, zeroShort: `令和 (0${ry}.MM.DD)`, full: `令和 (令和${ry}年M月D日)` },
    ko: { short: `레이와 ${ry}년 (令)`, rShort: `레이와 ${ry}년 (R)`, zeroShort: `레이와 ${ry}년 (0${ry})`, full: `레이와 ${ry}년 (전체)` },
    en: { short: `Reiwa ${ry} (Short)`, rShort: `Reiwa ${ry} (R${ry})`, zeroShort: `Reiwa ${ry} (0${ry})`, full: `Reiwa ${ry} (Full)` },
    de: { short: `Reiwa ${ry} (Kurz)`, rShort: `Reiwa ${ry} (R${ry})`, zeroShort: `Reiwa ${ry} (0${ry})`, full: `Reiwa ${ry} (Lang)` },
    fr: { short: `Reiwa ${ry} (Court)`, rShort: `Reiwa ${ry} (R${ry})`, zeroShort: `Reiwa ${ry} (0${ry})`, full: `Reiwa ${ry} (Complet)` },
  };
  const rocLabels: Record<LanguageCode, { dot: string; slash: string; full: string }> = {
    "zh-CN": { dot: `民国 (${rocY}.MM.DD)`, slash: `民国 (${rocY}/MM/DD)`, full: `民国 (民國${rocY}年M月D日)` },
    "zh-TW": { dot: `民國 (${rocY}.MM.DD)`, slash: `民國 (${rocY}/MM/DD)`, full: `民國全稱 (民國${rocY}年M月D日)` },
    ja: { dot: `民国 (${rocY}.MM.DD)`, slash: `民国 (${rocY}/MM/DD)`, full: `民国 (民國${rocY}年M月D日)` },
    ko: { dot: `민국 (${rocY}.MM.DD)`, slash: `민국 (${rocY}/MM/DD)`, full: `민국 (民國${rocY}년)` },
    en: { dot: `ROC (${rocY}.MM.DD)`, slash: `ROC (${rocY}/MM/DD)`, full: `ROC (民國${rocY}年)` },
    de: { dot: `ROC (${rocY}.MM.DD)`, slash: `ROC (${rocY}/MM/DD)`, full: `ROC (民國${rocY}年)` },
    fr: { dot: `ROC (${rocY}.MM.DD)`, slash: `ROC (${rocY}/MM/DD)`, full: `ROC (民國${rocY}年)` },
  };
  const rocOptions: Array<{ value: SealDateFormat; label: string }> = [
    { value: "ROC.M.D", label: rocLabels[language].dot },
    { value: "ROC_SLASH", label: rocLabels[language].slash },
    { value: "ROC_FULL", label: rocLabels[language].full },
  ];
  const base: Array<{ value: SealDateFormat; label: string }> = [
    { value: "YYYY.MM.DD", label: "YYYY.MM.DD" },
    { value: "YY.MM.DD", label: "'YY.MM.DD" },
    { value: "R.M.D", label: reiwaLabels[language].short },
    { value: "R8.M.D", label: reiwaLabels[language].rShort },
    { value: "08.M.D", label: reiwaLabels[language].zeroShort },
    { value: "WAREKI_FULL", label: reiwaLabels[language].full },
    { value: "YYYY-MM-DD", label: "YYYY-MM-DD" },
    { value: "DD.MM.YYYY", label: "DD.MM.YYYY" },
    { value: "DD/MM/YYYY", label: "DD/MM/YYYY" },
    { value: "MMM DD YYYY", label: "MMM DD YYYY" },
    { value: "DD MMM YYYY", label: "DD MMM YYYY" },
  ];
  return language === "zh-TW" ? [...rocOptions, ...base] : [...base, ...rocOptions];
}

interface SealControlsProps extends SealImagePickerProps {
  seal: SealTemplate;
}

async function downscaleUploadedImage(file: File, maxDim = 480): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve((e.target?.result as string) || "");
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.readAsDataURL(file);
  });
  if (!rawDataUrl || typeof document === "undefined") return rawDataUrl;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to decode image"));
      el.src = rawDataUrl;
    });
    const w = img.naturalWidth || maxDim;
    const h = img.naturalHeight || maxDim;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    if (scale === 1 && rawDataUrl.length < 300_000) {
      return rawDataUrl;
    }
    const outW = Math.max(1, Math.round(w * scale));
    const outH = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return rawDataUrl;
    ctx.drawImage(img, 0, 0, outW, outH);
    return canvas.toDataURL("image/png");
  } catch {
    return rawDataUrl;
  }
}

export const SealControls = memo(function SealControls({ seal, onImportImage, locale }: SealControlsProps) {
  const { t, language } = useI18n(locale);
  const [customFontVersion, setCustomFontVersion] = useState(0);
  const [customFontError, setCustomFontError] = useState<string | null>(null);
  const fontOptions = useMemo(() => {
    void customFontVersion;
    return [...getLoadedCustomFonts(), ...getFontOptionsForLanguage(language)];
  }, [language, customFontVersion]);
  const dateFormats = useMemo(() => getDateFormatsForLanguage(language), [language]);
  const updateSeal = useSealStore((state) => state.setCurrentSeal);
  const defaultApprover = useSettingStore((state) => state.defaultApprover);
  const setDefaultApprover = useSettingStore((state) => state.setDefaultApprover);
  const defaultDepartment = useSettingStore((state) => state.defaultDepartment);
  const setDefaultDepartment = useSettingStore((state) => state.setDefaultDepartment);

  const focusedFieldRef = useRef<string | null>(null);
  const prevSealIdRef = useRef(seal.id);
  const [physWidthDraft, setPhysWidthDraft] = useState<string>(
    seal.config.physicalWidthMm !== undefined ? String(seal.config.physicalWidthMm) : "",
  );
  const [physHeightDraft, setPhysHeightDraft] = useState<string>(
    seal.config.physicalHeightMm !== undefined ? String(seal.config.physicalHeightMm) : "",
  );
  const [dateOffsetDraft, setDateOffsetDraft] = useState<string>(
    String(seal.config.dateOffsetDays ?? 0),
  );
  const [serialNumberDraft, setSerialNumberDraft] = useState<string>(
    String(seal.config.serialNumber ?? 1),
  );
  const [radioOptionDrafts, setRadioOptionDrafts] = useState<Record<number, string>>({});
  const [leftLogoFileName, setLeftLogoFileName] = useState<string>("");
  const [customIconFileName, setCustomIconFileName] = useState<string>("");

  useEffect(() => {
    const sealChanged = prevSealIdRef.current !== seal.id;
    if (sealChanged) {
      prevSealIdRef.current = seal.id;
      focusedFieldRef.current = null;
      setLeftLogoFileName("");
      setCustomIconFileName("");
    }
    if (sealChanged || focusedFieldRef.current !== "physicalWidthMm") {
      setPhysWidthDraft(
        seal.config.physicalWidthMm !== undefined ? String(seal.config.physicalWidthMm) : "",
      );
    }
    if (sealChanged || focusedFieldRef.current !== "physicalHeightMm") {
      setPhysHeightDraft(
        seal.config.physicalHeightMm !== undefined ? String(seal.config.physicalHeightMm) : "",
      );
    }
    if (sealChanged || focusedFieldRef.current !== "dateOffsetDays") {
      setDateOffsetDraft(String(seal.config.dateOffsetDays ?? 0));
    }
    if (sealChanged || focusedFieldRef.current !== "serialNumber") {
      setSerialNumberDraft(String(seal.config.serialNumber ?? 1));
    }
    if (sealChanged) {
      setRadioOptionDrafts({});
    }
  }, [
    seal.id,
    seal.config.physicalWidthMm,
    seal.config.physicalHeightMm,
    seal.config.dateOffsetDays,
    seal.config.serialNumber,
  ]);

  useEffect(() => {
    setRadioOptionDrafts((prev) => {
      if (Object.keys(prev).length === 0) return prev;
      const next: Record<number, string> = {};
      if (focusedFieldRef.current?.startsWith("radioOptions:")) {
        const focusedIdx = Number(focusedFieldRef.current.slice("radioOptions:".length));
        if (
          focusedIdx in prev &&
          seal.config.tableRows &&
          focusedIdx < seal.config.tableRows.length
        ) {
          next[focusedIdx] = prev[focusedIdx];
        }
      }
      return next;
    });
  }, [seal.id, seal.config.tableRows]);

  const handleChange = useCallback(
    <K extends keyof SealTemplate["config"]>(
      key: K,
      value: SealTemplate["config"][K],
    ) => {
      updateSeal({
        ...seal,
        iosConfig: undefined,
        config: {
          ...seal.config,
          [key]: value,
        },
      });
    },
    [seal, updateSeal],
  );

  const curved = seal.type === "circle" || seal.type === "oval";
  const physicalLabel = formatSealPhysicalDimensions(seal.config, language === "en");
  const dateFormat: SealDateFormat =
    seal.config.dynamicDateFormat ??
    (language === "de" ? "DD.MM.YYYY" : language === "fr" ? "DD/MM/YYYY" : language === "en" ? "MMM DD YYYY" : "YYYY-MM-DD");
  const dateLocale = resolveSealDateLocale(seal.config, language);
  const parsedManualDate = parseSealDate(seal.config.date, dateFormat);
  const isAutoTodayEnabled = seal.config.autoTodayDate ?? Boolean(seal.config.dateBand);
  const formatTargetDate =
    !isAutoTodayEnabled && parsedManualDate
      ? parsedManualDate
      : addDays(new Date(), seal.config.dateOffsetDays ?? 0);
  const groupSuggestions = GROUP_SUGGESTIONS_BY_LOCALE[language] ?? GROUP_SUGGESTIONS_BY_LOCALE.en;
  const offsetBaseDate =
    !isAutoTodayEnabled && parsedManualDate
      ? addDays(parsedManualDate, -(seal.config.dateOffsetDays ?? 0))
      : new Date();
  const isDachCompany =
    seal.nameKey?.startsWith("firmenstempel") ||
    seal.config.regionVariant === "DE" ||
    seal.config.regionVariant === "AT" ||
    seal.config.regionVariant === "CH";
  const isBelgianCompany =
    seal.nameKey === "cachetBelgique" || seal.nameKey === "cachetBelgique0";
  const isTwHkRegion =
    language === "zh-TW" ||
    seal.config.regionVariant === "TW" ||
    seal.config.regionVariant === "HK";
  const isKoRegion =
    language === "ko" || seal.config.regionVariant === "KR";
  const isTwHkInfoStamp =
    seal.nameKey === "twCompanyInfo" ||
    seal.nameKey === "hkCompanyInfo" ||
    seal.nameKey === "hkAddressBrStamp" ||
    seal.nameKey === "twBankTransfer";
  const tableRows = seal.config.tableRows;
  const aecStatusRow = tableRows?.find((row) => /status|action/i.test(row.label));
  const hasAecStatusRow = Boolean(seal.nameKey === "aecReview" || aecStatusRow);
  const quickStatusOptions =
    aecStatusRow?.options && aecStatusRow.options.length > 0
      ? aecStatusRow.options
      : [...AEC_STATUS_PILLS];
  const updateTableRows = (nextRows: SealTableRow[]) => {
    handleChange("tableRows", nextRows);
  };
  const applyTodayDate = () => {
    const todayDate = new Date();
    const formatted = formatSealDate(dateFormat, todayDate, dateLocale);
    setDateOffsetDraft("0");
    if (tableRows && tableRows.length > 0) {
      const hasDateRow = tableRows.some((row) => /datum|date|日期/i.test(row.label));
      if (hasDateRow) {
        updateSeal({
          ...seal,
          iosConfig: undefined,
          config: {
            ...seal.config,
            dateOffsetDays: undefined,
            dateLocale,
            tableRows: tableRows.map((row) =>
              /datum|date|日期/i.test(row.label)
                ? { ...row, value: applySealDatePrefix(row.value, formatted, dateFormat) }
                : row,
            ),
          },
        });
        return;
      }
    }
    updateSeal({
      ...seal,
      iosConfig: undefined,
      config: {
        ...seal.config,
        date: applySealDatePrefix(seal.config.date, formatted, dateFormat),
        dateOffsetDays: undefined,
        dateLocale,
      },
    });
  };
  const range = (label: string, value: number, min: number, max: number, change: (value: number) => void) => (
    <label className="block min-w-0 text-xs text-muted-foreground">
      <span className="flex min-w-0 items-baseline justify-between gap-1.5">
        <span className="min-w-0 truncate">{label}</span>
        <output className="shrink-0 whitespace-nowrap font-mono">{value} px</output>
      </span>
      <input type="range" className="w-full min-w-0" min={min} max={max} value={value}
        onChange={event => change(Number(event.target.value))} />
    </label>
  );

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 text-sm">
      <div>
        <label htmlFor="seal-editor-name" className="eyebrow block">{t("sealEditor.name")}</label>
        <input
          id="seal-editor-name"
          className="field mt-1.5 w-full text-ellipsis px-3 py-2"
          value={seal.name}
          onChange={(event) =>
            updateSeal({ ...seal, name: event.target.value })
          }
        />
      </div>

      <div>
        <label htmlFor="seal-editor-group" className="eyebrow block">{t("editorExtra.groupTag", "Category / Group")}</label>
        <input
          id="seal-editor-group"
          className="field mt-1.5 w-full px-3 py-1.5 text-xs"
          placeholder={t("editorExtra.groupPlaceholder", "e.g. AEC, AP / Finance, Legal")}
          value={seal.group ?? ""}
          onChange={(event) =>
            updateSeal({ ...seal, group: event.target.value || undefined })
          }
        />
        <div className="mt-1.5 flex flex-wrap gap-1">
          {groupSuggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => updateSeal({ ...seal, group: seal.group === tag ? undefined : tag })}
              className={`rounded-[6px] border px-1.5 py-0.5 text-[10px] transition-colors ${
                seal.group === tag
                  ? "border-foreground bg-foreground text-background"
                  : "text-muted-foreground hover:bg-muted"
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="eyebrow block">{t("editorExtra.shape")}</label>
        <select
          className="field mt-1.5 w-full min-w-0 px-3 py-2"
          value={seal.type}
          onChange={(event) => {
            const type = event.target.value as SealTemplate["type"];
            const ratio = type === "oval" ? 5 / 3 : type === "rectangle" ? 2.5 : type === "triangle" ? 2 / Math.sqrt(3) : 1;
            const height = type === "imported" ? seal.config.height : Math.max(seal.config.borderWidth * 2 + 1, Math.round(seal.config.width / ratio));
            const nextPhysHeight =
              type !== "imported" && seal.config.physicalWidthMm && seal.config.physicalWidthMm > 0
                ? Number((seal.config.physicalWidthMm * (height / Math.max(1, seal.config.width))).toFixed(1))
                : seal.config.physicalHeightMm;
            updateSeal({
              ...seal,
              type,
              config: {
                ...seal.config,
                height,
                ...(nextPhysHeight !== undefined ? { physicalHeightMm: nextPhysHeight } : {}),
              },
            });
          }}
        >
          <option value="imported">{t("editorExtra.imported")}</option>
          <option value="circle">{t("editorExtra.circle")}</option>
          <option value="oval">{t("editorExtra.oval")}</option>
          <option value="square">{t("editorExtra.square")}</option>
          <option value="rectangle">{t("editorExtra.rectangle")}</option>
          <option value="triangle">{t("editorExtra.triangle")}</option>
        </select>
      </div>

      {seal.type === "imported" && (
        <SealImagePicker key={seal.id ?? "new"} onImportImage={onImportImage} locale={locale} />
      )}

      <div className="space-y-2 border-y py-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="eyebrow min-w-0 truncate">{t("editorExtra.physicalSize")}</span>
          {physicalLabel && (
            <span className="shrink-0 whitespace-nowrap font-mono text-[11px] font-medium text-foreground">{physicalLabel}</span>
          )}
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-2">
          <label className="min-w-0 space-y-1">
            <span className="text-[11px] text-muted-foreground">{t("sealEditor.size")} (mm)</span>
            <input
              type="number"
              min={5}
              max={200}
              step={0.5}
              placeholder="42"
              className="field w-full min-w-0 px-2.5 py-1 font-mono text-xs"
              value={physWidthDraft}
              onFocus={() => {
                focusedFieldRef.current = "physicalWidthMm";
              }}
              onChange={(event) => {
                const raw = event.target.value;
                setPhysWidthDraft(raw);
                const trimmed = raw.trim();
                if (!trimmed) {
                  updateSeal({
                    ...seal,
                    iosConfig: undefined,
                    config: { ...seal.config, physicalWidthMm: undefined, physicalHeightMm: undefined },
                  });
                  return;
                }
                const parsed = Number(trimmed);
                if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 200) {
                  const aspect = seal.config.width > 0 ? seal.config.height / seal.config.width : 1;
                  updateSeal({
                    ...seal,
                    iosConfig: undefined,
                    config: {
                      ...seal.config,
                      physicalWidthMm: parsed,
                      physicalHeightMm: Number((parsed * aspect).toFixed(1)),
                    },
                  });
                }
              }}
              onBlur={() => {
                focusedFieldRef.current = null;
                const trimmed = physWidthDraft.trim();
                if (!trimmed) {
                  setPhysWidthDraft("");
                  if (seal.config.physicalWidthMm !== undefined || seal.config.physicalHeightMm !== undefined) {
                    updateSeal({
                      ...seal,
                      iosConfig: undefined,
                      config: { ...seal.config, physicalWidthMm: undefined, physicalHeightMm: undefined },
                    });
                  }
                  return;
                }
                const parsed = Number(trimmed);
                if (!Number.isFinite(parsed) || parsed <= 0) {
                  setPhysWidthDraft(
                    seal.config.physicalWidthMm !== undefined ? String(seal.config.physicalWidthMm) : "",
                  );
                  return;
                }
                const clamped = Math.max(5, Math.min(200, parsed));
                const aspect = seal.config.width > 0 ? seal.config.height / seal.config.width : 1;
                setPhysWidthDraft(String(clamped));
                updateSeal({
                  ...seal,
                  iosConfig: undefined,
                  config: {
                    ...seal.config,
                    physicalWidthMm: clamped,
                    physicalHeightMm: Number((clamped * aspect).toFixed(1)),
                  },
                });
              }}
            />
          </label>
          <label className="min-w-0 space-y-1">
            <span className="text-[11px] text-muted-foreground">{t("sealEditor.height")} (mm)</span>
            <input
              type="number"
              min={5}
              max={200}
              step={0.5}
              placeholder="42"
              className="field w-full min-w-0 px-2.5 py-1 font-mono text-xs"
              value={physHeightDraft}
              onFocus={() => {
                focusedFieldRef.current = "physicalHeightMm";
              }}
              onChange={(event) => {
                const raw = event.target.value;
                setPhysHeightDraft(raw);
                const trimmed = raw.trim();
                if (!trimmed) {
                  handleChange("physicalHeightMm", undefined);
                  return;
                }
                const parsed = Number(trimmed);
                if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 200) {
                  handleChange("physicalHeightMm", parsed);
                }
              }}
              onBlur={() => {
                focusedFieldRef.current = null;
                const trimmed = physHeightDraft.trim();
                if (!trimmed) {
                  setPhysHeightDraft("");
                  handleChange("physicalHeightMm", undefined);
                  return;
                }
                const parsed = Number(trimmed);
                if (!Number.isFinite(parsed) || parsed <= 0) {
                  setPhysHeightDraft(
                    seal.config.physicalHeightMm !== undefined ? String(seal.config.physicalHeightMm) : "",
                  );
                  return;
                }
                const clamped = Math.max(5, Math.min(200, parsed));
                setPhysHeightDraft(String(clamped));
                handleChange("physicalHeightMm", clamped);
              }}
            />
          </label>
        </div>
        {language !== "ja" && seal.config.regionVariant !== "JP" && !isTwHkRegion && !isKoRegion && seal.type !== "imported" && (
          <div className="flex flex-wrap gap-1">
            {GLOBAL_PHYSICAL_MM_PRESETS.map((preset) => {
              const aspect = seal.config.width > 0 ? seal.config.height / seal.config.width : 1;
              const active = seal.config.physicalWidthMm === preset.mm;
              return (
                <button
                  key={preset.mm}
                  type="button"
                  onClick={() =>
                    updateSeal({
                      ...seal,
                      iosConfig: undefined,
                      config: {
                        ...seal.config,
                        physicalWidthMm: preset.mm,
                        physicalHeightMm: Number((preset.mm * aspect).toFixed(1)),
                      },
                    })
                  }
                  className={`rounded-[6px] border px-1 py-0.5 font-mono text-[10px] transition-colors ${
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "hover:border-border-strong hover:bg-muted"
                  }`}
                >
                  {language === "en" ? preset.enLabel : preset.label}
                </button>
              );
            })}
          </div>
        )}
        {Boolean(seal.config.physicalWidthMm) && (
          <label className="flex items-center gap-2 pt-0.5 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={seal.config.lockPhysicalSize ?? false}
              onChange={(event) => handleChange("lockPhysicalSize", event.target.checked)}
            />
            <span>{t("editorExtra.lockPhysicalSize", "Lock 1:1 physical size on PDF")}</span>
          </label>
        )}
      </div>

      {(language === "ja" || seal.config.regionVariant === "JP") && seal.type !== "imported" && (
        <div className="space-y-1.5">
          <span className="eyebrow block normal-case">{t("editorExtra.physicalPreset")}</span>
          <div className="flex flex-wrap gap-1.5">
            {JP_PHYSICAL_MM_PRESETS.map((preset) => {
              const aspect = seal.config.width > 0 ? seal.config.height / seal.config.width : 1;
              const active = seal.config.physicalWidthMm === preset.mm;
              return (
                <button
                  key={preset.mm}
                  type="button"
                  onClick={() =>
                    updateSeal({
                      ...seal,
                      iosConfig: undefined,
                      config: {
                        ...seal.config,
                        physicalWidthMm: preset.mm,
                        physicalHeightMm: Number((preset.mm * aspect).toFixed(1)),
                        regionVariant: "JP",
                      },
                    })
                  }
                  className={`rounded-[6px] border px-2 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "hover:border-border-strong hover:bg-muted"
                  }`}
                >
                  {language === "ja" ? preset.label : `${preset.mm}mm`}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isTwHkRegion && language !== "ja" && seal.config.regionVariant !== "JP" && seal.type !== "imported" && (
        <div className="space-y-1.5">
          <span className="eyebrow block normal-case">{t("editorExtra.physicalPreset")}</span>
          <div className="flex flex-wrap gap-1.5">
            {TW_HK_PHYSICAL_MM_PRESETS.map((preset) => {
              const aspect = seal.config.width > 0 ? seal.config.height / seal.config.width : 1;
              const active = seal.config.physicalWidthMm === preset.mm;
              return (
                <button
                  key={preset.mm}
                  type="button"
                  onClick={() =>
                    updateSeal({
                      ...seal,
                      iosConfig: undefined,
                      config: {
                        ...seal.config,
                        physicalWidthMm: preset.mm,
                        physicalHeightMm: Number((preset.mm * aspect).toFixed(1)),
                      },
                    })
                  }
                  className={`rounded-[6px] border px-2 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "hover:border-border-strong hover:bg-muted"
                  }`}
                >
                  {language === "zh-TW" ? preset.label : `${preset.mm}mm`}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isKoRegion && language !== "ja" && seal.config.regionVariant !== "JP" && !isTwHkRegion && seal.type !== "imported" && (
        <div className="space-y-1.5">
          <span className="eyebrow block normal-case">{t("editorExtra.physicalPreset")}</span>
          <div className="flex flex-wrap gap-1.5">
            {KO_PHYSICAL_MM_PRESETS.map((preset) => {
              const aspect = seal.config.width > 0 ? seal.config.height / seal.config.width : 1;
              const active = seal.config.physicalWidthMm === preset.mm;
              return (
                <button
                  key={preset.mm}
                  type="button"
                  onClick={() =>
                    updateSeal({
                      ...seal,
                      iosConfig: undefined,
                      config: {
                        ...seal.config,
                        physicalWidthMm: preset.mm,
                        physicalHeightMm: Number((preset.mm * aspect).toFixed(1)),
                        regionVariant: "KR",
                      },
                    })
                  }
                  className={`rounded-[6px] border px-2 py-1 text-[11px] font-medium transition-colors ${
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "hover:border-border-strong hover:bg-muted"
                  }`}
                >
                  {language === "ko" ? preset.label : `${preset.mm}mm`}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isTwHkInfoStamp && (
        <div className="space-y-1.5">
          <span className="eyebrow block">
            {t("editorExtra.twHkPreset")}
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(["TW", "HK"] as const).map((region) => (
              <button
                key={region}
                type="button"
                onClick={() =>
                  updateSeal({
                    ...seal,
                    config: {
                      ...seal.config,
                      regionVariant: region,
                      mainText: TW_HK_COMPANY_PRESETS[region],
                    },
                  })
                }
                className={`rounded-[6px] border px-2 py-1.5 text-xs font-medium transition-colors ${
                  seal.config.regionVariant === region
                    ? "border-foreground bg-foreground text-background"
                    : "hover:border-border-strong hover:bg-muted"
                }`}
              >
                {region === "TW"
                  ? t("editorExtra.presetTw", "Taiwan (Tax ID)")
                  : t("editorExtra.presetHk", "Hong Kong (BR)")}
              </button>
            ))}
          </div>
        </div>
      )}

      {isDachCompany && (
        <div className="space-y-1.5">
          <span className="eyebrow block">
            {t("editorExtra.dachPreset")}
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(["DE", "AT", "CH"] as const).map((country) => (
              <button
                key={country}
                type="button"
                onClick={() =>
                  updateSeal({
                    ...seal,
                    config: {
                      ...seal.config,
                      regionVariant: country,
                      mainText: DACH_COMPANY_PRESETS[country],
                    },
                  })
                }
                className={`rounded-[6px] border px-2 py-1.5 text-xs font-medium transition-colors ${
                  seal.config.regionVariant === country
                    ? "border-foreground bg-foreground text-background"
                    : "hover:border-border-strong hover:bg-muted"
                }`}
              >
                {country === "DE" ? "DE (HRB)" : country === "AT" ? "AT (FN)" : "CH (CHE)"}
              </button>
            ))}
          </div>
        </div>
      )}

      {isBelgianCompany && (
        <div className="space-y-1.5">
          <span className="eyebrow block">
            {t("editorExtra.bcePrefix")}
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() =>
                handleChange(
                  "mainText",
                  "EXEMPLE SRL\nAvenue Louise 54 · 1050 Bruxelles\nBCE 1001.234.567\nTVA BE1001.234.567\ncontact@exemple.be",
                )
              }
              className="rounded-[6px] border px-2 py-1.5 text-xs font-medium transition-colors hover:border-border-strong hover:bg-muted"
            >
              BCE 1XXX (2023+)
            </button>
            <button
              type="button"
              onClick={() =>
                handleChange(
                  "mainText",
                  "EXEMPLE SA\nRue Royale 12 · 1000 Bruxelles\nBCE 0899.123.456\nTVA BE0899.123.456\ncontact@exemple.be",
                )
              }
              className="rounded-[6px] border px-2 py-1.5 text-xs font-medium transition-colors hover:border-border-strong hover:bg-muted"
            >
              BCE 0XXX
            </button>
          </div>
        </div>
      )}

      <div className="grid min-w-0 grid-cols-2 gap-3 border-t pt-4">
        <label className="min-w-0 space-y-1.5">
          <span className="eyebrow block">{t("sealEditor.size")} (px)</span>
          <input
            type="number"
            min={Math.max(2, seal.config.borderWidth * 2 + 1)}
            max={2000}
            className="field w-full min-w-0 px-3 py-1.5 font-mono"
            value={seal.config.width}
            onChange={(event) => {
              const nextWidth = Math.max(
                seal.config.borderWidth * 2 + 1,
                Math.min(2000, Number.parseInt(event.target.value, 10) || seal.config.width),
              );
              const nextPhysHeight =
                seal.config.physicalWidthMm && seal.config.physicalWidthMm > 0
                  ? Number((seal.config.physicalWidthMm * (seal.config.height / Math.max(1, nextWidth))).toFixed(1))
                  : seal.config.physicalHeightMm;
              updateSeal({
                ...seal,
                iosConfig: undefined,
                config: {
                  ...seal.config,
                  width: nextWidth,
                  ...(nextPhysHeight !== undefined ? { physicalHeightMm: nextPhysHeight } : {}),
                },
              });
            }}
          />
        </label>
        <label className="min-w-0 space-y-1.5">
          <span className="eyebrow block">{t("sealEditor.height")} (px)</span>
          <input
            type="number"
            min={Math.max(2, seal.config.borderWidth * 2 + 1)}
            max={2000}
            className="field w-full min-w-0 px-3 py-1.5 font-mono"
            value={seal.config.height}
            onChange={(event) => {
              const nextHeight = Math.max(
                seal.config.borderWidth * 2 + 1,
                Math.min(2000, Number.parseInt(event.target.value, 10) || seal.config.height),
              );
              const nextPhysHeight =
                seal.config.physicalWidthMm && seal.config.physicalWidthMm > 0
                  ? Number((seal.config.physicalWidthMm * (nextHeight / Math.max(1, seal.config.width))).toFixed(1))
                  : seal.config.physicalHeightMm;
              updateSeal({
                ...seal,
                iosConfig: undefined,
                config: {
                  ...seal.config,
                  height: nextHeight,
                  ...(nextPhysHeight !== undefined ? { physicalHeightMm: nextPhysHeight } : {}),
                },
              });
            }}
          />
        </label>
      </div>

      {seal.type !== "imported" && <>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="eyebrow">{t("editorExtra.colorPresets")}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {INK_COLOR_PRESETS.map((swatch) => {
            const active = seal.config.color.toLowerCase() === swatch.hex.toLowerCase();
            const swatchLabel = t(swatch.labelKey, swatch.fallback);
            return (
              <button
                key={swatch.hex}
                type="button"
                title={swatchLabel}
                onClick={() =>
                  updateSeal({
                    ...seal,
                    iosConfig: undefined,
                    config: {
                      ...seal.config,
                      color: swatch.hex,
                      borderColor: swatch.hex,
                    },
                  })
                }
                className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-1 text-[11px] transition-colors ${
                  active
                    ? "border-foreground bg-muted font-medium text-foreground"
                    : "hover:bg-muted/60 text-muted-foreground"
                }`}
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                  style={{ backgroundColor: swatch.hex }}
                />
                <span>{swatchLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-2 items-end gap-3">
        <label className="flex min-w-0 flex-col justify-end space-y-1.5">
          <span className="eyebrow block">{t("sealEditor.borderColor")}</span>
          <input
            type="color"
            className="field h-9 w-full min-w-0 cursor-pointer p-0.5"
            value={seal.config.borderColor}
            onChange={(event) => handleChange("borderColor", event.target.value)}
          />
        </label>
        <label className="flex min-w-0 flex-col justify-end space-y-1.5">
          <span className="eyebrow block">{t("editorExtra.textColor")}</span>
          <input
            type="color"
            className="field h-9 w-full min-w-0 cursor-pointer p-0.5"
            value={seal.config.color}
            onChange={(event) => handleChange("color", event.target.value)}
          />
        </label>
      </div>

      <label className="block min-w-0 space-y-1">
        <span className="flex min-w-0 items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="eyebrow min-w-0 truncate">{t("sealEditor.borderWidth")}</span>
          <output className="shrink-0 font-mono">{seal.config.borderWidth}px</output>
        </span>
        <input
          type="range"
          min="1"
          max={Math.max(1, Math.min(50, Math.floor((Math.min(seal.config.width, seal.config.height) - 1) / 2)))}
          className="w-full min-w-0"
          value={seal.config.borderWidth}
          onChange={(event) =>
            handleChange("borderWidth", Number.parseInt(event.target.value, 10))
          }
        />
      </label>

      <div className="space-y-4 border-t pt-4">
        {getTextLayers(seal.config, curved)
          .filter(
            ({ key }) =>
              !(
                key === "code" &&
                seal.type === "rectangle" &&
                seal.config.carvingStyle !== "yin" &&
                Boolean(seal.config.tableRows?.length)
              ),
          )
          .map(({ key, content, style }) => {
          const configKey = `${key}Config` as const;
          const change = (patch: Partial<TextConfig>) => handleChange(configKey, { ...style, ...patch });
          const label = key === "date" ? t("editorExtra.date") + " / " + t("editorExtra.detail") : t(`sealEditor.${key}`);
          const isDateLayer = key === "date" && (Boolean(content) || Boolean(seal.config.dateBand));
          const isMultiline =
            content.includes("\n") ||
            (key === "mainText" && (Boolean(seal.config.dateBand) || seal.type === "rectangle"));
          return (
            <section key={key} className="min-w-0 space-y-2 border-b pb-4">
              <label className="block space-y-1.5">
                <span className="eyebrow block">{label}</span>
                {isMultiline ? (
                  <textarea
                    rows={Math.min(7, Math.max(2, content.split("\n").length))}
                    className="field w-full min-w-0 px-3 py-2 font-normal leading-snug"
                    value={content}
                    placeholder={key === "mainText" && seal.config.dateBand ? t("editorExtra.multilineHint") : undefined}
                    onChange={(event) => handleChange(key, event.target.value)}
                  />
                ) : (
                  <input
                    className="field w-full min-w-0 px-3 py-2 font-normal"
                    value={content}
                    onChange={(event) => {
                      if (key === "date") {
                        updateSeal({
                          ...seal,
                          iosConfig: undefined,
                          config: {
                            ...seal.config,
                            date: event.target.value,
                            autoTodayDate: false,
                            dateLocale,
                          },
                        });
                      } else {
                        handleChange(key, event.target.value);
                      }
                    }}
                  />
                )}
              </label>
              {isDateLayer && (
                <div className="space-y-2 pt-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={applyTodayDate}
                      className="rounded border px-2 py-1 font-medium hover:bg-muted"
                    >
                      {t("editorExtra.today")}
                    </button>
                    <input
                      type="date"
                      aria-label={t("editorExtra.pickDate")}
                      value={parsedManualDate ? formatInputDateValue(parsedManualDate) : ""}
                      className="min-w-0 max-w-full rounded border bg-background px-2 py-1 text-xs"
                      onChange={(event) => {
                        if (!event.target.value) return;
                        const [y, m, d] = event.target.value.split("-").map(Number);
                        if (!y || !m || !d) return;
                        const picked = new Date(y, m - 1, d);
                        updateSeal({
                          ...seal,
                          iosConfig: undefined,
                          config: {
                            ...seal.config,
                            date: applySealDatePrefix(
                              seal.config.date,
                              formatSealDate(dateFormat, picked, dateLocale),
                              dateFormat,
                            ),
                            autoTodayDate: false,
                            dateOffsetDays: undefined,
                            dateLocale,
                          },
                        });
                      }}
                    />
                    <select
                      aria-label={t("editorExtra.dateFormat")}
                      value={dateFormat}
                      onChange={(event) => {
                        const nextFmt = event.target.value as SealDateFormat;
                        const nextDateLocale =
                          (nextFmt === "MMM DD YYYY" || nextFmt === "DD MMM YYYY") &&
                          !seal.config.dateLocale &&
                          !seal.config.regionVariant
                            ? "en"
                            : dateLocale;
                        updateSeal({
                          ...seal,
                          iosConfig: undefined,
                          config: {
                            ...seal.config,
                            dynamicDateFormat: nextFmt,
                            dateLocale: nextDateLocale,
                            date: applySealDatePrefix(
                              seal.config.date,
                              formatSealDate(nextFmt, formatTargetDate, nextDateLocale),
                              dateFormat,
                            ),
                          },
                        });
                      }}
                      className="min-w-0 max-w-full rounded border px-2 py-1"
                    >
                      {dateFormats.map((fmt) => (
                        <option key={fmt.value} value={fmt.value}>
                          {fmt.label}
                        </option>
                      ))}
                    </select>
                    <label className="ml-auto inline-flex items-center gap-1.5">
                      <span className="text-muted-foreground">{t("editorExtra.dateColor")}</span>
                      <input
                        type="color"
                        className="h-6 w-8 rounded border p-0"
                        value={style.color ?? seal.config.color}
                        onChange={(event) => change({ color: event.target.value })}
                      />
                    </label>
                  </div>
                  {(isTwHkRegion ||
                    seal.config.dynamicDateFormat === "ROC.M.D" ||
                    seal.config.dynamicDateFormat === "ROC_SLASH" ||
                    seal.config.dynamicDateFormat === "ROC_FULL") && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {(
                        [
                          { fmt: "ROC_FULL", label: t("editorExtra.rocDateFull") },
                          { fmt: "ROC.M.D", label: t("editorExtra.rocDateDot") },
                          { fmt: "ROC_SLASH", label: t("editorExtra.rocDateSlash") },
                          { fmt: "DD/MM/YYYY", label: t("editorExtra.hkDate") },
                          { fmt: "YYYY.MM.DD", label: t("editorExtra.westernDate") },
                        ] as const
                      ).map((opt) => {
                        const liveSample = formatSealDate(opt.fmt, formatTargetDate, dateLocale);
                        const dynamicLabel = opt.label.includes("（")
                          ? opt.label.replace(/（[^）]*）/, `（${liveSample}）`)
                          : opt.label.includes("(")
                            ? opt.label.replace(/\([^)]*\)/, `(${liveSample})`)
                            : `${opt.label} (${liveSample})`;
                        return (
                          <button
                            key={opt.fmt}
                            type="button"
                            onClick={() =>
                              updateSeal({
                                ...seal,
                                iosConfig: undefined,
                                config: {
                                  ...seal.config,
                                  dynamicDateFormat: opt.fmt,
                                  dateLocale,
                                  date: applySealDatePrefix(
                                    seal.config.date,
                                    formatSealDate(opt.fmt, formatTargetDate, dateLocale),
                                    dateFormat,
                                  ),
                                },
                              })
                            }
                            className={`rounded-[6px] border px-2 py-0.5 font-medium transition-colors ${
                              seal.config.dynamicDateFormat === opt.fmt
                                ? "border-foreground bg-foreground text-background"
                                : "hover:border-border-strong hover:bg-muted"
                            }`}
                          >
                            {dynamicLabel}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {(language === "ja" ||
                    seal.config.dynamicDateFormat === "R.M.D" ||
                    seal.config.dynamicDateFormat === "R8.M.D" ||
                    seal.config.dynamicDateFormat === "08.M.D" ||
                    seal.config.dynamicDateFormat === "WAREKI_FULL" ||
                    (!isTwHkRegion &&
                      (seal.config.dynamicDateFormat === "YYYY.MM.DD" ||
                        seal.config.dynamicDateFormat === "YY.MM.DD" ||
                        (seal.type === "circle" && seal.config.dateBand)))) && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {(
                        [
                          { fmt: "YYYY.MM.DD", label: t("editorExtra.westernDate") },
                          { fmt: "YY.MM.DD", label: t("editorExtra.westernShort") },
                          { fmt: "R.M.D", label: t("editorExtra.warekiShort") },
                          { fmt: "R8.M.D", label: t("editorExtra.warekiRShort") },
                          { fmt: "08.M.D", label: t("editorExtra.warekiZeroShort") },
                          { fmt: "WAREKI_FULL", label: t("editorExtra.warekiFull") },
                        ] as const
                      ).map((opt) => {
                        const liveSample = formatSealDate(opt.fmt, formatTargetDate, dateLocale);
                        const dynamicLabel = opt.label.includes("（")
                          ? opt.label.replace(/（[^）]*）/, `（${liveSample}）`)
                          : opt.label.includes("(")
                            ? opt.label.replace(/\([^)]*\)/, `(${liveSample})`)
                            : `${opt.label} (${liveSample})`;
                        return (
                          <button
                            key={opt.fmt}
                            type="button"
                            onClick={() =>
                              updateSeal({
                                ...seal,
                                iosConfig: undefined,
                                config: {
                                  ...seal.config,
                                  dynamicDateFormat: opt.fmt,
                                  dateLocale,
                                  date: applySealDatePrefix(
                                    seal.config.date,
                                    formatSealDate(opt.fmt, formatTargetDate, dateLocale),
                                    dateFormat,
                                  ),
                                },
                              })
                            }
                            className={`rounded-[6px] border px-2 py-0.5 font-medium transition-colors ${
                              seal.config.dynamicDateFormat === opt.fmt
                                ? "border-foreground bg-foreground text-background"
                                : "hover:border-border-strong hover:bg-muted"
                            }`}
                          >
                            {dynamicLabel}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={seal.config.autoTodayDate ?? Boolean(seal.config.dateBand)}
                      onChange={(event) => handleChange("autoTodayDate", event.target.checked)}
                    />
                    <span>{t("editorExtra.autoTodayDate")}</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={seal.config.autoUpdateDateOnStamp ?? false}
                      onChange={(event) => handleChange("autoUpdateDateOnStamp", event.target.checked)}
                    />
                    <span>{t("editorExtra.autoUpdateDateOnStamp", "Always stamp with live date on PDF")}</span>
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-muted-foreground">{t("editorExtra.dateOffsetDays", "Date offset")}:</span>
                    {[0, 7, 14, 30].map((days) => {
                      const dayUnit = t("editorExtra.dayUnitShort", "d");
                      return (
                      <button
                        key={days}
                        type="button"
                        onClick={() => {
                          const shifted = addDays(offsetBaseDate, days);
                          updateSeal({
                            ...seal,
                            iosConfig: undefined,
                            config: {
                              ...seal.config,
                              dateOffsetDays: days || undefined,
                              dateLocale,
                              date: applySealDatePrefix(
                                seal.config.date,
                                formatSealDate(dateFormat, shifted, dateLocale),
                                dateFormat,
                              ),
                            },
                          });
                        }}
                        className={`rounded-[6px] border px-1.5 py-0.5 font-mono transition-colors ${
                          (seal.config.dateOffsetDays ?? 0) === days
                            ? "border-foreground bg-foreground text-background"
                            : "hover:border-border-strong hover:bg-muted"
                        }`}
                      >
                        {days === 0 ? `0${dayUnit}` : `+${days}${dayUnit}`}
                      </button>
                      );
                    })}
                    <input
                      type="number"
                      aria-label={t("editorExtra.dateOffsetDays", "Date offset")}
                      className="field w-14 px-1.5 py-0.5 font-mono text-[11px]"
                      value={dateOffsetDraft}
                      onFocus={() => {
                        focusedFieldRef.current = "dateOffsetDays";
                      }}
                      onChange={(event) => {
                        const raw = event.target.value;
                        setDateOffsetDraft(raw);
                        const trimmed = raw.trim();
                        if (!trimmed || trimmed === "-" || trimmed === "+") return;
                        if (/^[+-]?\d+$/.test(trimmed)) {
                          const days = Math.max(-3650, Math.min(3650, Number.parseInt(trimmed, 10)));
                          const shifted = addDays(offsetBaseDate, days);
                          updateSeal({
                            ...seal,
                            iosConfig: undefined,
                            config: {
                              ...seal.config,
                              dateOffsetDays: days || undefined,
                              dateLocale,
                              date: applySealDatePrefix(
                                seal.config.date,
                                formatSealDate(dateFormat, shifted, dateLocale),
                                dateFormat,
                              ),
                            },
                          });
                        }
                      }}
                      onBlur={() => {
                        focusedFieldRef.current = null;
                        const parsed = Number.parseInt(dateOffsetDraft.trim(), 10);
                        const days = Number.isFinite(parsed)
                          ? Math.max(-3650, Math.min(3650, parsed))
                          : 0;
                        setDateOffsetDraft(String(days));
                        const shifted = addDays(offsetBaseDate, days);
                        updateSeal({
                          ...seal,
                          iosConfig: undefined,
                          config: {
                            ...seal.config,
                            dateOffsetDays: days || undefined,
                            dateLocale,
                            date: applySealDatePrefix(
                              seal.config.date,
                              formatSealDate(dateFormat, shifted, dateLocale),
                              dateFormat,
                            ),
                          },
                        });
                      }}
                    />
                  </div>
                </div>
              )}
              {key === "code" && (
                <div className="space-y-2 pt-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextNum = (seal.config.serialNumber ?? 0) + 1;
                        const mode = seal.config.serialMode ?? "numeric";
                        const nextCode =
                          seal.config.serialPrefix !== undefined && (!content || mode === "alpha" || /^\D*\d+\D*$/.test(content))
                            ? formatSerialCode(seal.config.serialPrefix, nextNum, seal.config.serialDigits ?? 4, mode)
                            : incrementCodeString(
                                content || formatSerialCode(seal.config.serialPrefix ?? "NO. ", 0, seal.config.serialDigits ?? 4, mode),
                              );
                        updateSeal({
                          ...seal,
                          config: {
                            ...seal.config,
                            code: nextCode,
                            serialNumber: nextNum,
                          },
                        });
                      }}
                      className="rounded border px-2 py-1 font-medium hover:bg-muted"
                    >
                      {t("editorExtra.nextSerial")}
                    </button>
                    <label className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <input
                        type="checkbox"
                        checked={seal.config.autoIncrementSerial ?? false}
                        onChange={(event) => {
                          const enabled = event.target.checked;
                          const seedNum = seal.config.serialNumber ?? 1;
                          const mode = seal.config.serialMode ?? "numeric";
                          const seededCode =
                            content.trim() || !enabled
                              ? seal.config.code
                              : formatSerialCode(seal.config.serialPrefix ?? "NO. ", seedNum, seal.config.serialDigits ?? 4, mode);
                          updateSeal({
                            ...seal,
                            config: {
                              ...seal.config,
                              autoIncrementSerial: enabled,
                              serialNumber: seal.config.serialNumber ?? seedNum,
                              code: seededCode,
                            },
                          });
                        }}
                      />
                      <span>{t("editorExtra.autoIncrementSerial")}</span>
                    </label>
                  </div>
                  {(seal.config.autoIncrementSerial || seal.config.serialPrefix !== undefined) && (
                    <div className="grid min-w-0 grid-cols-2 gap-1.5 rounded border bg-muted/20 p-2">
                      <label className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">{t("editorExtra.serialMode", "Format")}</span>
                        <select
                          className="field w-full min-w-0 px-1.5 py-1 text-[11px]"
                          value={seal.config.serialMode ?? "numeric"}
                          onChange={(e) => {
                            const mode = e.target.value as "numeric" | "alpha";
                            const prefix = seal.config.serialPrefix ?? (mode === "alpha" ? "EXH-" : "NO. ");
                            const num = Math.max(1, seal.config.serialNumber ?? 1);
                            const digits = seal.config.serialDigits ?? 4;
                            updateSeal({
                              ...seal,
                              config: {
                                ...seal.config,
                                serialMode: mode,
                                serialPrefix: prefix,
                                serialNumber: num,
                                code: formatSerialCode(prefix, num, digits, mode),
                              },
                            });
                          }}
                        >
                          <option value="numeric">0001, 0002</option>
                          <option value="alpha">A, B, C...AA</option>
                        </select>
                      </label>
                      <label className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">{t("editorExtra.serialPrefix", "Prefix")}</span>
                        <input
                          className="field w-full min-w-0 px-1.5 py-1 font-mono text-[11px]"
                          value={seal.config.serialPrefix ?? "NO. "}
                          onChange={(e) => {
                            const prefix = e.target.value;
                            const num = seal.config.serialNumber ?? 1;
                            const digits = seal.config.serialDigits ?? 4;
                            const mode = seal.config.serialMode ?? "numeric";
                            updateSeal({
                              ...seal,
                              config: {
                                ...seal.config,
                                serialPrefix: prefix,
                                code: formatSerialCode(prefix, num, digits, mode),
                              },
                            });
                          }}
                        />
                      </label>
                      <label className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">{t("editorExtra.serialStart", "Start #")}</span>
                        <input
                          type="number"
                          min={seal.config.serialMode === "alpha" ? 1 : 0}
                          className="field w-full min-w-0 px-1.5 py-1 font-mono text-[11px]"
                          value={serialNumberDraft}
                          onFocus={() => {
                            focusedFieldRef.current = "serialNumber";
                          }}
                          onChange={(e) => {
                            const raw = e.target.value;
                            setSerialNumberDraft(raw);
                            const trimmed = raw.trim();
                            if (!trimmed) return;
                            const minVal = seal.config.serialMode === "alpha" ? 1 : 0;
                            const parsed = Number.parseInt(trimmed, 10);
                            if (!Number.isFinite(parsed) || parsed < minVal) return;
                            const prefix = seal.config.serialPrefix ?? "NO. ";
                            const digits = seal.config.serialDigits ?? 4;
                            const mode = seal.config.serialMode ?? "numeric";
                            updateSeal({
                              ...seal,
                              config: {
                                ...seal.config,
                                serialNumber: parsed,
                                code: formatSerialCode(prefix, parsed, digits, mode),
                              },
                            });
                          }}
                          onBlur={() => {
                            focusedFieldRef.current = null;
                            const minVal = seal.config.serialMode === "alpha" ? 1 : 0;
                            const parsed = Number.parseInt(serialNumberDraft.trim(), 10);
                            const num = Number.isFinite(parsed) ? Math.max(minVal, parsed) : minVal;
                            setSerialNumberDraft(String(num));
                            const prefix = seal.config.serialPrefix ?? "NO. ";
                            const digits = seal.config.serialDigits ?? 4;
                            const mode = seal.config.serialMode ?? "numeric";
                            updateSeal({
                              ...seal,
                              config: {
                                ...seal.config,
                                serialNumber: num,
                                code: formatSerialCode(prefix, num, digits, mode),
                              },
                            });
                          }}
                        />
                      </label>
                      <label className="min-w-0 space-y-0.5">
                        <span className="text-[10px] text-muted-foreground">{t("editorExtra.serialDigits", "Digits")}</span>
                        <input
                          type="number"
                          min={1}
                          max={10}
                          disabled={seal.config.serialMode === "alpha"}
                          className="field w-full min-w-0 px-1.5 py-1 font-mono text-[11px] disabled:opacity-40"
                          value={seal.config.serialDigits ?? 4}
                          onChange={(e) => {
                            const digits = Math.max(1, Math.min(10, Number.parseInt(e.target.value, 10) || 4));
                            const prefix = seal.config.serialPrefix ?? "NO. ";
                            const num = seal.config.serialNumber ?? 1;
                            const mode = seal.config.serialMode ?? "numeric";
                            updateSeal({
                              ...seal,
                              config: {
                                ...seal.config,
                                serialDigits: digits,
                                code: formatSerialCode(prefix, num, digits, mode),
                              },
                            });
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}
              {key === "mainText" && seal.type === "rectangle" && seal.config.carvingStyle !== "yin" && !tableRows?.length && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateSeal({
                        ...seal,
                        config: {
                          ...seal.config,
                          height: Math.max(seal.config.height, 340),
                          carvingStyle: "yang",
                          tableRows: [
                            { label: "STATUS", value: "[✓] APPROVED  [ ] REVISE" },
                            { label: "REVIEWED BY", value: defaultApprover || "{approver}" },
                            { label: "DATE", value: formatSealDate(dateFormat, new Date(), dateLocale) },
                          ],
                          dateLocale,
                          autoUpdateDateOnStamp: true,
                        },
                      })
                    }
                    className="rounded border px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
                  >
                    + {t("editorExtra.convertToTable", "Convert to dynamic approval table stamp")}
                  </button>
                </div>
              )}
              {key === "mainText" && seal.config.carvingStyle !== "yin" && tableRows && (
                <div className="min-w-0 space-y-2.5 rounded-md border bg-muted/20 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold">{t("editorExtra.tableFields")}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={applyTodayDate}
                        className="rounded border bg-background px-2 py-0.5 text-[11px] font-medium hover:bg-muted"
                      >
                        {t("editorExtra.today")}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateTableRows([...tableRows, { label: t("editorExtra.fieldLabel"), value: "" }])
                        }
                        className="rounded border bg-background px-2 py-0.5 text-[11px] font-medium hover:bg-muted"
                      >
                        {t("editorExtra.addRow")}
                      </button>
                    </div>
                  </div>
                  <div className="grid min-w-0 grid-cols-2 gap-1.5 text-[11px]">
                    <input
                      className="min-w-0 w-full rounded border bg-background px-2 py-1"
                      placeholder={t("editorExtra.defaultApprover", "Default approver")}
                      value={defaultApprover}
                      onChange={(e) => setDefaultApprover(e.target.value)}
                    />
                    <input
                      className="min-w-0 w-full rounded border bg-background px-2 py-1"
                      placeholder={t("editorExtra.defaultDepartment", "Default dept")}
                      value={defaultDepartment}
                      onChange={(e) => setDefaultDepartment(e.target.value)}
                    />
                  </div>
                  {hasAecStatusRow && (
                    <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1">
                      <span className="mr-1 text-[11px] text-muted-foreground">{t("editorExtra.quickStatus")}:</span>
                      {quickStatusOptions.map((status) => {
                        const isActiveStatus =
                          aecStatusRow?.value.trim().toLowerCase() === status.trim().toLowerCase();
                        return (
                          <button
                            key={status}
                            type="button"
                            aria-pressed={isActiveStatus}
                            onClick={() =>
                              updateTableRows(
                                tableRows.map((row) =>
                                  /status|action/i.test(row.label) ? { ...row, value: status } : row,
                                ),
                              )
                            }
                            className={`max-w-full break-words rounded-[6px] border px-1.5 py-0.5 text-left text-[10px] font-medium transition-colors ${
                              isActiveStatus
                                ? "border-foreground bg-foreground text-background"
                                : "bg-background hover:border-foreground hover:text-foreground"
                            }`}
                          >
                            {status}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="min-w-0 space-y-2">
                    {tableRows.map((row, idx) => {
                      const hasCheckbox = /\[[ ✓xX]?\]/.test(row.value);
                      const hasOptions = Array.isArray(row.options) && row.options.length > 0;
                      return (
                        <div key={idx} className="min-w-0 space-y-1.5 rounded border bg-background/60 p-1.5">
                          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_auto_auto] gap-1">
                            <input
                              className="min-w-0 w-full rounded border bg-background px-2 py-1 text-xs"
                              placeholder={t("editorExtra.fieldLabel")}
                              value={row.label}
                              onChange={(event) => {
                                const next = [...tableRows];
                                next[idx] = { ...row, label: event.target.value };
                                updateTableRows(next);
                              }}
                            />
                            <button
                              type="button"
                              title={t("editorExtra.toggleRadioGroup", "Toggle mutually exclusive radio options")}
                              onClick={() => {
                                const next = [...tableRows];
                                if (hasOptions) {
                                  const { options: _removed, ...rest } = row;
                                  void _removed;
                                  next[idx] = rest;
                                } else {
                                  const defaults = ["APPROVED", "APPROVED AS NOTED", "REVISE & RESUBMIT", "REJECTED"];
                                  next[idx] = {
                                    ...row,
                                    options: defaults,
                                    value: row.value.trim() || defaults[0],
                                  };
                                }
                                updateTableRows(next);
                              }}
                              className={`rounded-[6px] border px-1.5 py-1 text-[10px] font-medium transition-colors ${
                                hasOptions
                                  ? "border-foreground bg-foreground text-background"
                                  : "text-muted-foreground hover:border-foreground"
                              }`}
                            >
                              ◉
                            </button>
                            <button
                              type="button"
                              title={t("editorExtra.toggleCheckbox", "Toggle [✓] / [ ] checkbox")}
                              onClick={() => {
                                const next = [...tableRows];
                                let val = row.value;
                                if (val.includes("[✓]")) {
                                  val = val.replace("[✓]", "[ ]");
                                } else if (val.includes("[ ]")) {
                                  val = val.replace("[ ]", "[✓]");
                                } else {
                                  val = val ? `[✓] ${val}` : "[✓] ";
                                }
                                next[idx] = { ...row, value: val };
                                updateTableRows(next);
                              }}
                              className={`rounded-[6px] border px-1.5 py-1 font-mono text-[11px] transition-colors ${
                                hasCheckbox
                                  ? "border-foreground bg-muted text-foreground"
                                  : "text-muted-foreground hover:border-foreground"
                              }`}
                            >
                              {row.value.includes("[✓]") ? "☑" : "☐"}
                            </button>
                            {tableRows.length > 1 ? (
                              <button
                                type="button"
                                aria-label={t("common.delete")}
                                onClick={() => updateTableRows(tableRows.filter((_, i) => i !== idx))}
                                className="rounded-[6px] border px-2 py-1 text-xs text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
                              >
                                ×
                              </button>
                            ) : <span />}
                          </div>
                          <input
                            className="min-w-0 w-full rounded border bg-background px-2 py-1 text-xs"
                            placeholder={t("editorExtra.fieldValue")}
                            value={row.value}
                            onChange={(event) => {
                              const next = [...tableRows];
                              next[idx] = { ...row, value: event.target.value };
                              updateTableRows(next);
                            }}
                          />
                          {hasOptions && (
                            <div className="min-w-0 max-w-full space-y-1 pl-0.5">
                              <div className="flex min-w-0 max-w-full flex-wrap gap-1">
                                {row.options!.map((opt, oi) => {
                                  const selected = opt.trim().toLowerCase() === row.value.trim().toLowerCase();
                                  return (
                                    <button
                                      key={oi}
                                      type="button"
                                      onClick={() => {
                                        const next = [...tableRows];
                                        next[idx] = { ...row, value: opt };
                                        updateTableRows(next);
                                      }}
                                      className={`max-w-full break-words rounded-[6px] border px-1.5 py-0.5 text-left text-[10px] font-medium transition-colors ${
                                        selected
                                          ? "border-foreground bg-foreground text-background"
                                          : "bg-background text-muted-foreground hover:border-foreground hover:text-foreground"
                                      }`}
                                    >
                                      {selected ? "☑ " : "☐ "}{opt}
                                    </button>
                                  );
                                })}
                              </div>
                              <input
                                className="w-full min-w-0 rounded border bg-background px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                                placeholder={t("editorExtra.radioOptionsPlaceholder", "Option 1, Option 2, Option 3")}
                                value={radioOptionDrafts[idx] ?? row.options!.join(", ")}
                                onFocus={() => {
                                  focusedFieldRef.current = `radioOptions:${idx}`;
                                  setRadioOptionDrafts((prev) =>
                                    idx in prev ? prev : { ...prev, [idx]: row.options!.join(", ") },
                                  );
                                }}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  setRadioOptionDrafts((prev) => ({ ...prev, [idx]: raw }));
                                  const parsed = raw
                                    .split(",")
                                    .map((s) => s.trim())
                                    .filter(Boolean);
                                  if (parsed.length > 0) {
                                    const next = [...tableRows];
                                    next[idx] = { ...row, options: parsed };
                                    updateTableRows(next);
                                  }
                                }}
                                onBlur={() => {
                                  focusedFieldRef.current = null;
                                  const raw = radioOptionDrafts[idx] ?? row.options!.join(", ");
                                  const parsed = raw
                                    .split(",")
                                    .map((s) => s.trim())
                                    .filter(Boolean);
                                  const next = [...tableRows];
                                  next[idx] = {
                                    ...row,
                                    options: parsed.length > 0 ? parsed : [""],
                                  };
                                  updateTableRows(next);
                                  setRadioOptionDrafts((prev) => {
                                    if (!(idx in prev)) return prev;
                                    const copy = { ...prev };
                                    delete copy[idx];
                                    return copy;
                                  });
                                }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <div className="space-y-1 pt-1">
                    <label className="block text-[11px] font-medium text-muted-foreground">
                      {t("editorExtra.disclaimerLabel", "Contract / QC disclaimer footer (optional)")}
                    </label>
                    <textarea
                      rows={2}
                      className="field w-full min-w-0 bg-background px-2 py-1 text-[11px] leading-snug"
                      placeholder={t(
                        "editorExtra.disclaimerPlaceholder",
                        "e.g. Review is for general conformance with design intent only...",
                      )}
                      value={seal.config.disclaimerText ?? ""}
                      onChange={(e) =>
                        handleChange("disclaimerText", e.target.value.trim() ? e.target.value : undefined)
                      }
                    />
                  </div>
                  <p className="text-[10px] leading-relaxed text-muted-foreground">
                    {t("editorExtra.dynamicVarsHint", "Variables: {date}, {date+7}, {filename}, {approver}, {department}, {serial}")}
                  </p>
                </div>
              )}
              <details>
                <summary className="cursor-pointer text-xs text-muted-foreground">{t("editorExtra.layout")}</summary>
                <div className="mt-3 grid min-w-0 grid-cols-2 gap-3">
                  <label className="min-w-0 space-y-1 text-xs text-muted-foreground">{t("editorExtra.layout")}
                    <select className="field w-full min-w-0 max-w-full p-1.5 text-xs" value={style.layout}
                      onChange={event => change({ layout: event.target.value as TextConfig["layout"] })}>
                      {(curved ? ["line", "grid", "vertical", "column", "upperArc", "lowerArc"] : ["line", "grid", "vertical", "column"]).map(mode =>
                        <option key={mode} value={mode}>{t(`editorExtra.${mode}`)}</option>)}
                    </select>
                  </label>
                  <label className="min-w-0 space-y-1 text-xs text-muted-foreground">{t("sealEditor.font")}
                    <select className="field w-full min-w-0 max-w-full p-1.5 text-xs" value={style.fontFamily}
                      onChange={event => change({ fontFamily: event.target.value })}>
                      {fontOptions.map(font => <option key={font.value} value={font.value}>{font.label}</option>)}
                      {!fontOptions.some(font => font.value === style.fontFamily) && (
                        <option value={style.fontFamily}>{style.fontFamily}</option>
                      )}
                    </select>
                  </label>
                  <div className="col-span-2 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border px-2 py-1 text-foreground hover:bg-muted">
                      <span>{t("editorExtra.uploadLocalFont", "Load local .ttf/.otf font")}</span>
                      <input
                        type="file"
                        accept=".ttf,.otf,.woff,.woff2"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          event.target.value = "";
                          if (!file) return;
                          setCustomFontError(null);
                          void loadLocalCustomFont(file)
                            .then((loaded) => {
                              setCustomFontVersion((v) => v + 1);
                              const latest = useSealStore.getState().currentSeal;
                              if (!latest || latest.type === "imported") return;
                              const latestLayers = getTextLayers(
                                latest.config,
                                latest.type === "circle" || latest.type === "oval",
                              );
                              const latestLayer = latestLayers.find((layer) => layer.key === key);
                              const latestStyle = latest.config[configKey] ?? latestLayer?.style ?? style;
                              updateSeal({
                                ...latest,
                                iosConfig: undefined,
                                config: {
                                  ...latest.config,
                                  [configKey]: {
                                    ...latestStyle,
                                    fontFamily: loaded.value,
                                  },
                                },
                              });
                            })
                            .catch(() => {
                              setCustomFontError(t("editorExtra.localFontFailed", "Could not load font file"));
                            });
                        }}
                      />
                    </label>
                    {customFontError && <span className="text-vermilion-ink">{customFontError}</span>}
                  </div>
                  {range(t("sealEditor.fontSize"), style.fontSize, 8, 150, fontSize => change({ fontSize }))}
                  {range(t("sealEditor.textSpacing"), (style.wordSpacing ?? 0) + (style.layout.endsWith("Arc") ? style.spacing ?? 2 : 0), 0, 36, wordSpacing => change({ spacing: 0, wordSpacing }))}
                  {range(t("editorExtra.horizontal"), style.offsetX ?? 0, -seal.config.width / 2, seal.config.width / 2, offsetX => change({ offsetX }))}
                  {range(t("editorExtra.offset"), style.offsetY, -seal.config.height / 2, seal.config.height / 2, offsetY => change({ offsetY }))}
                  {((style.layout === "grid" || style.layout === "vertical") || (style.layout === "line" && content.includes("\n"))) && range(t("editorExtra.rowGap"), style.lineSpacing ?? 0, 0, 40, lineSpacing => change({ lineSpacing }))}
                  {style.layout.endsWith("Arc") && range(t("editorExtra.inset"), style.inset ?? 8, 0, 80, inset => change({ inset }))}
                </div>
              </details>
            </section>
          );
        })}
        {(seal.type === "circle" || seal.type === "oval") && seal.config.carvingStyle !== "yin" && (
          <div className="space-y-3">
            {!seal.config.dateBand && (seal.config.bannerStyle ?? "none") === "none" && (
              <div className="min-w-0 space-y-2 rounded-md border bg-muted/20 p-3">
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={seal.config.innerRingText !== undefined}
                    onChange={(e) => {
                      if (e.target.checked) {
                        updateSeal({
                          ...seal,
                          iosConfig: undefined,
                          config: {
                            ...seal.config,
                            innerRing: true,
                            innerRingRatio: seal.config.innerRingRatio ?? 0.67,
                            innerRingText:
                              seal.config.innerRingText ||
                              (language === "zh-TW" ? "超級酷炫科技有限公司" : "超级酷炫科技有限公司"),
                            innerRingTextConfig: seal.config.innerRingTextConfig ?? {
                              fontFamily: "SimSun",
                              fontSize: seal.type === "oval" ? 22 : 27,
                              layout: "upperArc",
                              offsetY: 0,
                              wordSpacing: 3,
                            },
                          },
                        });
                      } else {
                        updateSeal({
                          ...seal,
                          iosConfig: undefined,
                          config: {
                            ...seal.config,
                            innerRingText: undefined,
                          },
                        });
                      }
                    }}
                  />
                  <span>{t("editorExtra.bilingualRing")}</span>
                </label>
                {seal.config.innerRingText !== undefined && (() => {
                  const innerStyle: TextConfig = seal.config.innerRingTextConfig ?? {
                    fontFamily: "SimSun",
                    fontSize: seal.type === "oval" ? 22 : 27,
                    layout: "upperArc",
                    offsetY: 0,
                    wordSpacing: 3,
                  };
                  const updateInnerStyle = (patch: Partial<TextConfig>) =>
                    handleChange("innerRingTextConfig", { ...innerStyle, ...patch });
                  return (
                    <div className="space-y-2 pt-1">
                      <label className="block space-y-1">
                        <span className="eyebrow block">{t("editorExtra.innerRingText")}</span>
                        <input
                          className="field w-full min-w-0 bg-background px-2.5 py-1.5 text-sm"
                          value={seal.config.innerRingText}
                          onChange={(e) => handleChange("innerRingText", e.target.value)}
                        />
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const outerText = seal.config.mainText;
                            const outerFont = seal.config.mainTextConfig.fontFamily;
                            const innerText = seal.config.innerRingText ?? "";
                            const innerFont = innerStyle.fontFamily;
                            updateSeal({
                              ...seal,
                              iosConfig: undefined,
                              config: {
                                ...seal.config,
                                mainText: innerText,
                                mainTextConfig: { ...seal.config.mainTextConfig, fontFamily: innerFont },
                                innerRingText: outerText,
                                innerRingTextConfig: { ...innerStyle, fontFamily: outerFont },
                              },
                            });
                          }}
                          className="rounded-md border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-muted"
                        >
                          ⇅ {t("editorExtra.swapOuterInner")}
                        </button>
                      </div>
                      <label className="block min-w-0 text-xs text-muted-foreground">
                        <span className="flex min-w-0 justify-between gap-2">
                          <span className="min-w-0 truncate">{t("editorExtra.innerRingSize")}</span>
                          <output className="shrink-0 font-mono">
                            {Math.round((seal.config.innerRingRatio ?? 0.67) * 100)}%
                          </output>
                        </span>
                        <input
                          type="range"
                          className="w-full min-w-0"
                          min={48}
                          max={78}
                          step={1}
                          value={Math.round((seal.config.innerRingRatio ?? 0.67) * 100)}
                          onChange={(e) => handleChange("innerRingRatio", Number(e.target.value) / 100)}
                        />
                      </label>
                      <details>
                        <summary className="cursor-pointer text-xs text-muted-foreground">{t("editorExtra.layout")}</summary>
                        <div className="mt-2 grid min-w-0 grid-cols-2 gap-2.5">
                          <label className="col-span-2 min-w-0 space-y-1 text-xs text-muted-foreground">
                            {t("sealEditor.font")}
                            <select
                              className="field w-full min-w-0 max-w-full bg-background p-1.5 text-xs"
                              value={innerStyle.fontFamily}
                              onChange={(e) => updateInnerStyle({ fontFamily: e.target.value })}
                            >
                              {fontOptions.map((font) => (
                                <option key={font.value} value={font.value}>
                                  {font.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          {range(t("sealEditor.fontSize"), innerStyle.fontSize, 12, 60, (fontSize) => updateInnerStyle({ fontSize }))}
                          {range(t("sealEditor.textSpacing"), innerStyle.wordSpacing ?? 3, 0, 24, (wordSpacing) => updateInnerStyle({ wordSpacing }))}
                          {range(t("editorExtra.inset"), innerStyle.inset ?? 8, 0, 48, (inset) => updateInnerStyle({ inset }))}
                        </div>
                      </details>
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={seal.config.innerRing ?? false} onChange={e => handleChange("innerRing", e.target.checked)} />
                {t("editorExtra.innerRing")}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={seal.config.doubleOuterRing ?? false} onChange={e => handleChange("doubleOuterRing", e.target.checked)} />
                {t("editorExtra.doubleOuterRing")}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={seal.config.outlineText ?? false} onChange={e => handleChange("outlineText", e.target.checked)} />
                {t("editorExtra.outlineText")}
              </label>
            </div>

            {seal.type === "circle" && (
              <div className="space-y-2 text-xs">
                <span className="eyebrow block text-muted-foreground">{t("editorExtra.borderStyleLabel")}</span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { value: "solid", label: t("editorExtra.borderStyleSolid") },
                      { value: "scalloped", label: t("editorExtra.borderStyleScalloped") },
                      { value: "serratedBand", label: t("editorExtra.borderStyleSerratedBand") },
                      { value: "starRing", label: t("editorExtra.borderStyleStarRing") },
                      { value: "octagon", label: t("editorExtra.borderStyleOctagon") },
                      { value: "hexagon", label: t("editorExtra.borderStyleHexagon") },
                      { value: "diamond", label: t("editorExtra.borderStyleDiamond") },
                      { value: "shield", label: t("editorExtra.borderStyleShield") },
                      { value: "serrated", label: t("editorExtra.serratedOuterRing") },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        const defaultTeeth =
                          opt.value === "scalloped"
                            ? 24
                            : opt.value === "serratedBand"
                              ? 36
                              : opt.value === "starRing"
                                ? 18
                                : opt.value === "serrated"
                                  ? 72
                                  : undefined;
                        updateSeal({
                          ...seal,
                          iosConfig: undefined,
                          config: {
                            ...seal.config,
                            outerRingStyle: opt.value,
                            ...(defaultTeeth !== undefined ? { outerRingTeeth: defaultTeeth } : {}),
                          },
                        });
                      }}
                      className={`rounded-md border px-2.5 py-1 transition-colors ${
                        (seal.config.outerRingStyle ?? "solid") === opt.value
                          ? "border-primary bg-primary/10 font-medium text-primary"
                          : "border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {(seal.config.outerRingStyle === "scalloped" ||
                  seal.config.outerRingStyle === "serratedBand" ||
                  seal.config.outerRingStyle === "starRing") && (
                  <label className="block min-w-0 pt-1 text-xs text-muted-foreground">
                    <span className="flex min-w-0 justify-between gap-2">
                      <span className="min-w-0 truncate">{t("editorExtra.borderTeethCount")}</span>
                      <output className="shrink-0 font-mono">
                        {seal.config.outerRingTeeth ??
                          (seal.config.outerRingStyle === "serratedBand"
                            ? 36
                            : seal.config.outerRingStyle === "starRing"
                              ? 18
                              : 24)}
                      </output>
                    </span>
                    <input
                      type="range"
                      className="w-full min-w-0"
                      min={12}
                      max={seal.config.outerRingStyle === "starRing" ? 36 : 60}
                      step={2}
                      value={
                        seal.config.outerRingTeeth ??
                        (seal.config.outerRingStyle === "serratedBand"
                          ? 36
                          : seal.config.outerRingStyle === "starRing"
                            ? 18
                            : 24)
                      }
                      onChange={(e) => handleChange("outerRingTeeth", Number(e.target.value))}
                    />
                  </label>
                )}
              </div>
            )}

            {seal.type === "circle" && !seal.config.dateBand && (
              <div className="space-y-2 rounded-md border bg-muted/20 p-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-muted-foreground">{t("editorExtra.bannerStyleLabel")}:</span>
                  {(
                    [
                      { value: "none", label: t("editorExtra.bannerStyleNone") },
                      { value: "horizontal", label: t("editorExtra.bannerStyleHorizontal") },
                      { value: "tilted", label: t("editorExtra.bannerStyleTilted") },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.value}
                      type="button"
                      onClick={() => {
                        const nextBanner = mode.value;
                        updateSeal({
                          ...seal,
                          iosConfig: undefined,
                          config: {
                            ...seal.config,
                            bannerStyle: nextBanner,
                            bannerAngle:
                              nextBanner === "tilted"
                                ? (seal.config.bannerAngle && seal.config.bannerAngle !== 0 ? seal.config.bannerAngle : -14)
                                : 0,
                            subText:
                              nextBanner !== "none" && !seal.config.subText.trim()
                                ? (language === "zh-CN" || language === "zh-TW" ? "已审核" : "CERTIFIED")
                                : seal.config.subText,
                          },
                        });
                      }}
                      className={`rounded-md border px-2.5 py-1 transition-colors ${
                        (seal.config.bannerStyle ?? "none") === mode.value
                          ? "border-primary bg-primary/10 font-medium text-primary"
                          : "border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
                {(seal.config.bannerStyle ?? "none") !== "none" && (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(
                        [
                          { value: "doubleLine", label: t("editorExtra.bannerVariantDoubleLine") },
                          { value: "solidFill", label: t("editorExtra.bannerVariantSolidFill") },
                          { value: "borderless", label: t("editorExtra.bannerVariantBorderless") },
                        ] as const
                      ).map((v) => (
                        <button
                          key={v.value}
                          type="button"
                          onClick={() => handleChange("bannerVariant", v.value)}
                          className={`rounded-md border px-2 py-0.5 transition-colors ${
                            (seal.config.bannerVariant ?? "doubleLine") === v.value
                              ? "border-foreground bg-foreground text-background"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>
                    <label className="block min-w-0 text-muted-foreground">
                      <span className="flex min-w-0 items-center justify-between gap-2">
                        <span className="min-w-0 truncate">{t("editorExtra.bannerAngle")}</span>
                        <output className="shrink-0 font-mono">
                          {seal.config.bannerAngle ?? (seal.config.bannerStyle === "tilted" ? -14 : 0)}°
                        </output>
                      </span>
                      <input
                        type="range"
                        className="w-full min-w-0"
                        min={-35}
                        max={35}
                        step={1}
                        value={seal.config.bannerAngle ?? (seal.config.bannerStyle === "tilted" ? -14 : 0)}
                        onChange={(e) => {
                          const angle = Number(e.target.value);
                          updateSeal({
                            ...seal,
                            iosConfig: undefined,
                            config: {
                              ...seal.config,
                              bannerAngle: angle,
                              bannerStyle: angle === 0 ? "horizontal" : "tilted",
                            },
                          });
                        }}
                      />
                    </label>
                  </>
                )}
              </div>
            )}

            {seal.type === "circle" && (seal.config.bannerStyle ?? "none") === "none" && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="text-muted-foreground">{t("editorExtra.ringSeparators")}:</span>
                {(["none", "stars", "dots"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleChange("ringSeparators", mode)}
                    className={`rounded-md border px-2.5 py-1 transition-colors ${
                      (seal.config.ringSeparators ?? "none") === mode
                        ? "border-primary bg-primary/10 font-medium text-primary"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {mode === "none"
                      ? t("editorExtra.ringSeparatorsNone")
                      : mode === "stars"
                        ? t("editorExtra.ringSeparatorsStars")
                        : t("editorExtra.ringSeparatorsDots")}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {seal.type === "rectangle" && seal.config.carvingStyle !== "yin" && !seal.config.tableRows?.length && (
          <label className="flex gap-2">
            <input type="checkbox" checked={seal.config.signatureLine ?? false} onChange={e => handleChange("signatureLine", e.target.checked)} />
            {t("editorExtra.signatureLine")}
          </label>
        )}
        {seal.type === "rectangle" && seal.config.carvingStyle !== "yin" && !seal.config.tableRows?.length && (
          <div className="min-w-0 space-y-2 rounded-md border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{t("editorExtra.leftLogo")}</span>
              {seal.config.leftLogo && (
                <button
                  type="button"
                  onClick={() => {
                    setLeftLogoFileName("");
                    updateSeal({
                      ...seal,
                      iosConfig: undefined,
                      config: {
                        ...seal.config,
                        leftLogo: undefined,
                        mainTextConfig: {
                          ...seal.config.mainTextConfig,
                          align: seal.config.mainTextConfig.align === "left" ? "center" : seal.config.mainTextConfig.align,
                        },
                      },
                    });
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  {t("editorExtra.leftLogoRemove")}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 text-xs">
              <label className="btn-secondary shrink-0 px-2.5 py-1 text-[11px]">
                <span>{t("editorExtra.leftLogoUpload")}</span>
                <input
                  type="file"
                  accept="image/*"
                  aria-label={t("editorExtra.leftLogoUpload")}
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    setLeftLogoFileName(file.name);
                    void downscaleUploadedImage(file).then((result) => {
                      if (!result) return;
                      const latest = useSealStore.getState().currentSeal ?? seal;
                      updateSeal({
                        ...latest,
                        iosConfig: undefined,
                        config: {
                          ...latest.config,
                          leftLogo: result,
                          leftLogoWidthRatio: latest.config.leftLogoWidthRatio ?? 0.26,
                          mainTextConfig: {
                            ...latest.config.mainTextConfig,
                            align: "left",
                          },
                        },
                      });
                    });
                  }}
                />
              </label>
              <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                {leftLogoFileName ||
                  (seal.config.leftLogo
                    ? t("editorExtra.fileLoaded", "Image loaded")
                    : t("editorExtra.noFileSelected", "No file chosen"))}
              </span>
            </div>
            {seal.config.leftLogo && (
              <div className="space-y-2 pt-1 text-xs">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={seal.config.leftLogoTint ?? false}
                    onChange={(e) => handleChange("leftLogoTint", e.target.checked)}
                  />
                  <span>{t("editorExtra.leftLogoTint")}</span>
                </label>
                <label className="block min-w-0 text-muted-foreground">
                  <span className="flex min-w-0 justify-between gap-2">
                    <span className="min-w-0 truncate">{t("editorExtra.leftLogoWidth")}</span>
                    <output className="shrink-0">{Math.round((seal.config.leftLogoWidthRatio ?? 0.26) * 100)}%</output>
                  </span>
                  <input
                    type="range"
                    className="w-full min-w-0"
                    min={14}
                    max={42}
                    step={1}
                    value={Math.round((seal.config.leftLogoWidthRatio ?? 0.26) * 100)}
                    onChange={(e) => handleChange("leftLogoWidthRatio", Number(e.target.value) / 100)}
                  />
                </label>
              </div>
            )}
          </div>
        )}
        {(seal.type === "circle" || seal.type === "rectangle") && seal.config.dateBand && <label className="flex gap-2">
          <input type="checkbox" checked={seal.config.dividers ?? false} onChange={e => handleChange("dividers", e.target.checked)} />
          {t("editorExtra.dividers")}
        </label>}
        {seal.type === "triangle" && <><label className="flex gap-2">
          <input type="checkbox" checked={seal.config.inverted ?? false} onChange={e => handleChange("inverted", e.target.checked)} />
          {t("editorExtra.inverted")}
        </label><label className="flex gap-2"><input type="checkbox" checked={seal.config.dividers ?? false} onChange={e => handleChange("dividers", e.target.checked)} />{t("editorExtra.dividers")}</label></>}

        <div className="grid min-w-0 grid-cols-2 items-end gap-3 border-t pt-4">
          <label className="flex min-w-0 flex-col justify-end space-y-1.5">
            <span className="eyebrow block">{t("editorExtra.carvingStyle")}</span>
            <select
              className="field w-full min-w-0 max-w-full px-2.5 py-1.5 text-xs"
              value={
                seal.type === "rectangle" &&
                (Boolean(seal.config.tableRows?.length) || Boolean(seal.config.signatureLine))
                  ? "yang"
                  : (seal.config.carvingStyle ?? "yang")
              }
              onChange={(e) => handleChange("carvingStyle", e.target.value as "yang" | "yin")}
            >
              <option value="yang">{t("editorExtra.carvingYang")}</option>
              {!(
                seal.type === "rectangle" &&
                (Boolean(seal.config.tableRows?.length) || Boolean(seal.config.signatureLine))
              ) && <option value="yin">{t("editorExtra.carvingYin")}</option>}
            </select>
          </label>
          {(seal.type === "square" || seal.type === "rectangle" || seal.type === "circle" || seal.type === "oval") && (
            <label className="flex min-w-0 flex-col justify-end space-y-1.5">
              <span className="eyebrow block">{t("editorExtra.frameStyle")}</span>
              <select
                className="field w-full min-w-0 max-w-full px-2.5 py-1.5 text-xs"
                value={seal.config.frameStyle ?? "single"}
                onChange={(e) => handleChange("frameStyle", e.target.value as "single" | "outerBorder" | "grid")}
              >
                <option value="single">{t("editorExtra.frameSingle")}</option>
                {((seal.type === "square" || seal.type === "rectangle") || seal.config.carvingStyle === "yin") && (
                  <option value="outerBorder">{t("editorExtra.frameOuterBorder")}</option>
                )}
                {(seal.type === "square" || seal.type === "rectangle") && (
                  <option value="grid">{t("editorExtra.frameGrid")}</option>
                )}
              </select>
            </label>
          )}
        </div>
        {(seal.type === "square" || seal.type === "rectangle") &&
          !seal.config.tableRows?.length &&
          !seal.config.signatureLine && (
            <div className="grid min-w-0 grid-cols-2 items-center gap-3">
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={seal.config.organicFrame ?? false}
                  onChange={(e) => handleChange("organicFrame", e.target.checked)}
                />
                <span>{t("editorExtra.organicFrame")}</span>
              </label>
              <label className="flex min-w-0 flex-col justify-end space-y-1">
                <span className="eyebrow block">{t("editorExtra.artMotif")}</span>
                <select
                  className="field w-full min-w-0 max-w-full px-2.5 py-1.5 text-xs"
                  value={seal.config.artMotif ?? "none"}
                  onChange={(e) =>
                    handleChange("artMotif", e.target.value as "none" | "bamboo" | "plum" | "cloud" | "wave")
                  }
                >
                  <option value="none">{t("editorExtra.artMotifNone")}</option>
                  <option value="bamboo">{t("editorExtra.artMotifBamboo")}</option>
                  <option value="plum">{t("editorExtra.artMotifPlum")}</option>
                  <option value="cloud">{t("editorExtra.artMotifCloud")}</option>
                  <option value="wave">{t("editorExtra.artMotifWave")}</option>
                </select>
              </label>
            </div>
          )}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={seal.config.distressed ?? false}
                onChange={(e) => handleChange("distressed", e.target.checked)}
              />
              <span>{t("editorExtra.distressed")}</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={seal.config.inkBleed ?? false}
                onChange={(e) => handleChange("inkBleed", e.target.checked)}
              />
              <span>{t("editorExtra.inkBleed")}</span>
            </label>
          </div>
          {seal.config.distressed && (
            <div className="space-y-2 rounded-md border border-border/50 bg-muted/20 p-2.5">
              <label className="block min-w-0 text-xs text-muted-foreground">
                <span className="flex min-w-0 justify-between gap-2">
                  <span className="min-w-0 truncate">{t("editorExtra.distressedWear")}</span>
                  <output className="shrink-0 font-mono">{seal.config.distressedWear ?? seal.config.distressedIntensity ?? 60}%</output>
                </span>
                <input
                  type="range"
                  className="w-full min-w-0"
                  min={0}
                  max={100}
                  step={5}
                  value={seal.config.distressedWear ?? seal.config.distressedIntensity ?? 60}
                  onChange={(e) => handleChange("distressedWear", Number(e.target.value))}
                />
              </label>
              <label className="block min-w-0 text-xs text-muted-foreground">
                <span className="flex min-w-0 justify-between gap-2">
                  <span className="min-w-0 truncate">{t("editorExtra.distressedScratch")}</span>
                  <output className="shrink-0 font-mono">{seal.config.distressedScratch ?? 35}%</output>
                </span>
                <input
                  type="range"
                  className="w-full min-w-0"
                  min={0}
                  max={100}
                  step={5}
                  value={seal.config.distressedScratch ?? 35}
                  onChange={(e) => handleChange("distressedScratch", Number(e.target.value))}
                />
              </label>
              <label className="block min-w-0 text-xs text-muted-foreground">
                <span className="flex min-w-0 justify-between gap-2">
                  <span className="min-w-0 truncate">{t("editorExtra.distressedSmudge")}</span>
                  <output className="shrink-0 font-mono">{seal.config.distressedSmudge ?? 40}%</output>
                </span>
                <input
                  type="range"
                  className="w-full min-w-0"
                  min={0}
                  max={100}
                  step={5}
                  value={seal.config.distressedSmudge ?? 40}
                  onChange={(e) => handleChange("distressedSmudge", Number(e.target.value))}
                />
              </label>
            </div>
          )}
          <div className="space-y-2">
            <label className="block min-w-0 text-xs text-muted-foreground">
              <span className="flex min-w-0 items-center justify-between gap-2">
                <span className="min-w-0 truncate">{t("editorExtra.stampTilt")}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <output className="font-mono">{seal.config.tiltAngle ?? 0}°</output>
                  {(seal.config.tiltAngle ?? 0) !== 0 && (
                    <button
                      type="button"
                      onClick={() => handleChange("tiltAngle", 0)}
                      className="rounded border px-1.5 py-0.5 text-[10px] hover:bg-muted"
                    >
                      0°
                    </button>
                  )}
                </span>
              </span>
              <input
                type="range"
                className="w-full min-w-0"
                min={-15}
                max={15}
                step={1}
                value={seal.config.tiltAngle ?? 0}
                onChange={(e) => handleChange("tiltAngle", Number(e.target.value))}
              />
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { deg: -4, key: "editorExtra.stampTiltLeft", testId: "seal-tilt-left" },
                  { deg: 0, key: "editorExtra.stampTiltStraight", testId: "seal-tilt-straight" },
                  { deg: 4, key: "editorExtra.stampTiltRight", testId: "seal-tilt-right" },
                ] as const
              ).map(({ deg, key, testId }) => {
                const active = (seal.config.tiltAngle ?? 0) === deg;
                return (
                  <button
                    key={deg}
                    type="button"
                    data-testid={testId}
                    aria-pressed={active}
                    onClick={() => handleChange("tiltAngle", deg)}
                    className={`rounded border px-1.5 py-1 text-[11px] leading-tight transition-colors ${
                      active
                        ? "border-foreground bg-foreground text-background font-medium"
                        : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <span className="block truncate">{t(key)}</span>
                    <span className="block font-mono text-[10px] opacity-80">
                      {deg > 0 ? `+${deg}°` : `${deg}°`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        {!(seal.type === "rectangle" && seal.config.carvingStyle !== "yin" && (Boolean(seal.config.tableRows?.length) || Boolean(seal.config.signatureLine))) && (
        <>
        <div className="border-t pt-4">
          <label className="space-y-1.5">
            <span className="eyebrow block">{t("editorExtra.icon")}</span>
            <select
              className="field w-full min-w-0 px-3 py-2"
              value={seal.config.centerIcon}
              onChange={(event) =>
                handleChange("centerIcon", event.target.value as SealTemplate["config"]["centerIcon"])
              }
            >
              <option value="none">{t("editorExtra.none")}</option>
              <option value="star">{t("editorExtra.star")}</option>
              <option value="crown">{t("editorExtra.crown")}</option>
              <option value="shieldCheck">{t("editorExtra.iconShield")}</option>
              <option value="globe">{t("editorExtra.iconGlobe")}</option>
              <option value="gear">{t("editorExtra.iconGear")}</option>
              <option value="scale">{t("editorExtra.iconScale")}</option>
              <option value="custom">{t("editorExtra.custom")}</option>
            </select>
          </label>
          {seal.config.centerIcon === "custom" && (
            <div className="mt-2 space-y-2">
              <div className="flex items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 text-xs">
                <label className="btn-secondary shrink-0 px-2.5 py-1 text-[11px]">
                  <span>{t("editorExtra.chooseImage", "Choose Image")}</span>
                  <input
                    type="file"
                    accept="image/*"
                    aria-label={t("editorExtra.chooseImage", "Choose Image")}
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (!file) return;
                      setCustomIconFileName(file.name);
                      void downscaleUploadedImage(file).then((result) => {
                        if (!result) return;
                        const latest = useSealStore.getState().currentSeal ?? seal;
                        updateSeal({
                          ...latest,
                          iosConfig: undefined,
                          config: {
                            ...latest.config,
                            customIcon: result,
                            customIconTint: latest.config.customIconTint ?? true,
                          },
                        });
                      });
                    }}
                  />
                </label>
                <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
                  {customIconFileName ||
                    (seal.config.customIcon
                      ? t("editorExtra.fileLoaded", "Image loaded")
                      : t("editorExtra.noFileSelected", "No file chosen"))}
                </span>
              </div>
              {seal.config.customIcon && (
                <div className="space-y-2 text-xs text-muted-foreground">
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={seal.config.customIconTint ?? true}
                        onChange={(e) => handleChange("customIconTint", e.target.checked)}
                      />
                      <span>{t("editorExtra.leftLogoTint")}</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={seal.config.customIconCircularCrop ?? false}
                        onChange={(e) => handleChange("customIconCircularCrop", e.target.checked)}
                      />
                      <span>{t("editorExtra.circularCrop")}</span>
                    </label>
                  </div>
                  {(seal.config.customIconTint ?? true) && (
                    <label className="block min-w-0">
                      <span className="flex min-w-0 justify-between gap-2">
                        <span className="min-w-0 truncate">{t("editorExtra.logoThreshold")}</span>
                        <output className="shrink-0 font-mono">
                          {Math.round((seal.config.customIconThreshold ?? 0.85) * 100)}%
                        </output>
                      </span>
                      <input
                        type="range"
                        className="w-full min-w-0"
                        min={48}
                        max={96}
                        step={2}
                        value={Math.round((seal.config.customIconThreshold ?? 0.85) * 100)}
                        onChange={(e) => handleChange("customIconThreshold", Number(e.target.value) / 100)}
                      />
                    </label>
                  )}
                </div>
              )}
            </div>
          )}
        </div>


        {seal.config.centerIcon && seal.config.centerIcon !== "none" && <div className="grid min-w-0 grid-cols-1 gap-3">
          {range(t("editorExtra.iconSize"), seal.config.centerIconSize, 0, Math.min(seal.config.width, seal.config.height), size => handleChange("centerIconSize", size))}
          {range(t("editorExtra.horizontal"), seal.config.iconOffsetX ?? 0, -seal.config.width / 2, seal.config.width / 2, x => handleChange("iconOffsetX", x))}
          {range(t("editorExtra.offset"), seal.config.iconOffsetY ?? 0, -seal.config.height / 2, seal.config.height / 2, y => handleChange("iconOffsetY", y))}
        </div>}
        </>
        )}
      </div>
      </>}
    </div>
  );
});
