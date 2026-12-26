"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SealImagePicker } from "@/components/seal-editor/SealImagePicker";
import {
  importSealImage,
  releaseSealImageImportCache,
  type ImportedSealImage,
  type SealExtractionOptions,
} from "@/lib/seal-image-import";
import { applyPngDpiToBlob, computePngExportDimensions } from "@/utils/png-dpi";
import { downloadBlob } from "@/utils/download";
import { SealLimitExceededError, useSealStore } from "@/store/useSealStore";
import { db } from "@/lib/db";
import { getTranslation, loadLocaleDictionary } from "@/lib/translations";
import {
  FREE_MAX_SAVED_SEALS,
  isSavedSealLimitReached,
} from "@/lib/pro-entitlements";
import { useAppNavigation } from "@/hooks/useAppNavigation";
import { stampRemoverPathForLocale } from "@/lib/locale-paths";
import type { LanguageCode } from "@/store/useSettingStore";

const COPY_BY_LOCALE = {
  en: {
    step1Title: "1. Upload or drop a photo of your physical stamp",
    step1Desc:
      "Supports red, blue, black, green, or auto-detected rubber stamp ink on white/cream paper. Runs 100% locally inside your browser — zero uploads.",
    processing: "Extracting stamp ink locally…",
    noInk:
      "No matching stamp ink detected. Try switching the ink color mode (Auto / Red / Blue / Black / Green) or increasing faint ink retention.",
    readError: "Could not read image file. Please try PNG, JPEG, or WebP.",
    step2Title: "2. Transparent PNG Preview (Anti-Aliased)",
    previewAlt: "Extracted transparent rubber stamp",
    previewEmpty: "Your transparent stamp preview will appear here",
    downloadBtn: "Download 300 DPI PNG",
    copyBtn: "Copy Transparent PNG",
    saveBtn: "Save to Seal Library & Stamp PDF Locally →",
    editInEditorBtn: "Save & Fine-tune in Stamp Editor →",
    savingBtn: "Saving…",
    downloadedToast: "Downloaded 300 DPI transparent PNG.",
    exportError: "Could not export 300 DPI PNG. Please try re-uploading the image.",
    copiedToast: "Copied transparent PNG to clipboard — paste directly into Word, Excel, or Preview.",
    copyUnsupported: "Clipboard image copy is not supported in this browser; please download PNG instead.",
    saveError: "Could not save stamp to your browser library. Please check available storage and try again.",
    defaultSealName: "Extracted Paper Stamp",
    defaultGroup: "Imported",
    sizeLabel: "Output physical size (mm)",
  },
  fr: {
    step1Title: "1. Importer ou déposer la photo de votre tampon papier",
    step1Desc:
      "Prend en charge l'encre rouge, bleue, noire, verte ou détectée automatiquement sur papier blanc ou crème. Traitement 100 % local dans le navigateur — aucun envoi serveur.",
    processing: "Extraction locale de l'encre du tampon…",
    noInk:
      "Aucune encre de tampon détectée. Essayez un autre mode de couleur (Auto / Rouge / Bleu / Noir / Vert) ou augmentez la conservation des traits fins.",
    readError: "Impossible de lire l'image. Utilisez un fichier PNG, JPEG ou WebP.",
    step2Title: "2. Aperçu PNG transparent (bords lissés)",
    previewAlt: "Tampon transparent extrait",
    previewEmpty: "L'aperçu de votre tampon transparent apparaîtra ici",
    downloadBtn: "Télécharger PNG 300 DPI",
    copyBtn: "Copier le PNG transparent",
    saveBtn: "Enregistrer dans Mes tampons & tamponner un PDF →",
    editInEditorBtn: "Enregistrer & retoucher dans l’éditeur →",
    savingBtn: "Enregistrement…",
    downloadedToast: "PNG transparent 300 DPI téléchargé.",
    exportError: "Impossible d'exporter le PNG 300 DPI. Veuillez réimporter l'image.",
    copiedToast: "PNG transparent copié dans le presse-papiers — collez-le dans Word, Excel ou Aperçu.",
    copyUnsupported: "La copie d'image dans le presse-papiers n'est pas prise en charge ; veuillez télécharger le PNG.",
    saveError: "Impossible d'enregistrer le tampon en local. Vérifiez l'espace de stockage du navigateur.",
    defaultSealName: "Tampon papier extrait",
    defaultGroup: "Importé",
    sizeLabel: "Taille de sortie (mm)",
  },
  de: {
    step1Title: "1. Foto oder Scan Ihres Papierstempels hochladen",
    step1Desc:
      "Unterstützt rote, blaue, schwarze, grüne oder automatisch erkannte Stempelfarbe auf weißem oder cremefarbenem Papier. 100 % lokal im Browser — ohne Server-Upload.",
    processing: "Stempelfarbe wird lokal freigestellt…",
    noInk:
      "Keine passende Stempelfarbe erkannt. Wechseln Sie den Farbmodus (Auto / Rot / Blau / Schwarz / Grün) oder erhöhen Sie die Erkennung feiner Linien.",
    readError: "Bilddatei konnte nicht gelesen werden. Bitte PNG, JPEG oder WebP verwenden.",
    step2Title: "2. Transparente PNG-Vorschau (kantengeglättet)",
    previewAlt: "Freigestellter transparenter Stempel",
    previewEmpty: "Ihre transparente Stempelvorschau erscheint hier",
    downloadBtn: "300-DPI-PNG laden",
    copyBtn: "Transparentes PNG kopieren",
    saveBtn: "In Meine Stempel speichern & PDF lokal stempeln →",
    editInEditorBtn: "Speichern & im Stempel-Editor bearbeiten →",
    savingBtn: "Speichern…",
    downloadedToast: "Transparentes 300-DPI-PNG heruntergeladen.",
    exportError: "300-DPI-PNG konnte nicht exportiert werden. Bitte laden Sie das Bild erneut hoch.",
    copiedToast: "Transparentes PNG in die Zwischenablage kopiert — direkt in Word, Excel oder Vorschau einfügen.",
    copyUnsupported: "Das Kopieren von Bildern wird in diesem Browser nicht unterstützt; bitte PNG herunterladen.",
    saveError: "Stempel konnte nicht lokal gespeichert werden. Bitte Browser-Speicherplatz prüfen.",
    defaultSealName: "Freigestellter Papierstempel",
    defaultGroup: "Importiert",
    sizeLabel: "Ausgabegröße (mm)",
  },
  ko: {
    step1Title: "1. 실물 도장 사진 또는 스캔 이미지 불러오기",
    step1Desc:
      "흰 종이나 미색 용지에 찍은 빨강·파랑·검정·초록 인주 도장을 자동 감지해 배경만 투명하게 지웁니다. 100% 브라우저 로컬 처리로 서버에 업로드되지 않습니다.",
    processing: "브라우저에서 도장 인영을 로컬 추출 중…",
    noInk:
      "도장 잉크를 감지하지 못했습니다. 잉크 색상 모드(자동/빨강/파랑/검정/초록)를 바꾸거나 흐린 인주 보존 강도를 높여 보세요.",
    readError: "이미지 파일을 읽을 수 없습니다. PNG, JPEG 또는 WebP 파일을 사용해 주세요.",
    step2Title: "2. 투명 배경 PNG 미리보기 (경계 안티앨리어싱)",
    previewAlt: "배경이 제거된 투명 전자도장",
    previewEmpty: "배경이 제거된 투명 도장 미리보기가 여기에 표시됩니다",
    downloadBtn: "300 DPI PNG 저장",
    copyBtn: "투명 PNG 복사",
    saveBtn: "내 도장에 저장 후 PDF 바로 날인 →",
    editInEditorBtn: "저장 후 도장 에디터에서 편집 →",
    savingBtn: "저장 중…",
    downloadedToast: "300 DPI 투명 PNG를 다운로드했습니다.",
    exportError: "300 DPI PNG를 내보낼 수 없습니다. 이미지를 다시 불러와 주세요.",
    copiedToast: "투명 PNG를 클립보드에 복사했습니다 — 한글(HWP)·Word·Excel에 바로 붙여넣기 하세요.",
    copyUnsupported: "현재 브라우저에서는 이미지 클립보드 복사를 지원하지 않습니다. PNG 저장을 이용해 주세요.",
    saveError: "로컬 도장 보관함에 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.",
    defaultSealName: "추출한 실물 도장",
    defaultGroup: "가져오기",
    sizeLabel: "출력 물리 크기 (mm)",
  },
  "zh-CN": {
    step1Title: "1. 上传或拖入纸质印章拍照 / 扫描件",
    step1Desc:
      "支持红、蓝、黑、绿及自动识别多色印泥，一键抠除白纸与米黄底色并保留自然边缘抗锯齿。100% 浏览器本地像素处理，图片绝不上传服务器。",
    processing: "正在本地提取印章印泥…",
    noInk:
      "未检测到匹配的印章印泥像素，请尝试切换印泥颜色模式（自动 / 红 / 蓝 / 黑 / 绿）或调高淡印保留灵敏度。",
    readError: "无法读取图片文件，请使用 PNG、JPEG 或 WebP 格式。",
    step2Title: "2. 透明背景 PNG 预览（抗锯齿去白边）",
    previewAlt: "已抠图的透明背景电子印章",
    previewEmpty: "提取后的透明印章预览将显示在这里",
    downloadBtn: "下载 300 DPI 透明 PNG",
    copyBtn: "复制透明 PNG",
    saveBtn: "保存到我的印章库并给 PDF 盖章 →",
    editInEditorBtn: "保存并在印章编辑器中继续编辑 →",
    savingBtn: "正在保存…",
    downloadedToast: "已下载 300 DPI 透明背景 PNG。",
    exportError: "无法导出 300 DPI PNG，请重新上传图片后重试。",
    copiedToast: "已复制透明 PNG 到剪贴板，可直接粘贴到 Word、Excel 或 WPS 文档。",
    copyUnsupported: "当前浏览器不支持复制图片到剪贴板，请直接点击下载 PNG。",
    saveError: "无法保存到浏览器本地印章库，请检查本地存储空间后重试。",
    defaultSealName: "拍照提取印章",
    defaultGroup: "拍照提取",
    sizeLabel: "输出物理尺寸 (mm)",
  },
  ja: {
    step1Title: "1. 実物ハンコ・印鑑の写真またはスキャン画像を読み込む",
    step1Desc:
      "白紙・クリーム紙に押した朱色・赤・青・黒・緑の印影を自動判定して背景透過します。100% ブラウザ内処理のためサーバー送信は一切ありません。",
    processing: "ブラウザ内で印影を透過抽出しています…",
    noInk:
      "印影のインクが検出されませんでした。インク色モード（自動 / 赤 / 青 / 黒 / 緑）を切り替えるか、薄い印影の保持感度を上げてください。",
    readError: "画像ファイルを読み込めませんでした。PNG・JPEG・WebP 形式をお試しください。",
    step2Title: "2. 背景透過 PNG プレビュー（白フチ低減・アンチエイリアス）",
    previewAlt: "背景透過された電子印鑑プレビュー",
    previewEmpty: "透過抽出された印影プレビューがここに表示されます",
    downloadBtn: "300 DPI 透過PNGを保存",
    copyBtn: "透過PNGをコピー",
    saveBtn: "印鑑ライブラリに保存してPDFへ押印 →",
    editInEditorBtn: "保存してエディターで微調整 →",
    savingBtn: "保存中…",
    downloadedToast: "300 DPI の透過PNGを保存しました。",
    exportError: "300 DPI PNG を書き出せませんでした。画像をもう一度読み込んでお試しください。",
    copiedToast: "透過PNGをクリップボードにコピーしました — Excel や Word にそのまま貼り付けられます。",
    copyUnsupported: "お使いのブラウザは画像のクリップボードコピーに未対応です。PNG保存をご利用ください。",
    saveError: "ブラウザの印鑑ライブラリへ保存できませんでした。空き容量をご確認のうえ再試行してください。",
    defaultSealName: "写真抽出ハンコ",
    defaultGroup: "写真抽出",
    sizeLabel: "出力実寸サイズ (mm)",
  },
} as const;

const REMOVER_MM_PRESETS = [42, 38, 21, 18, 10.5] as const;

export function StampBackgroundRemoverClient({ locale = "en" }: { locale?: LanguageCode }) {
  const copy =
    locale === "fr"
      ? COPY_BY_LOCALE.fr
      : locale === "de"
        ? COPY_BY_LOCALE.de
        : locale === "ko"
          ? COPY_BY_LOCALE.ko
          : locale === "ja"
            ? COPY_BY_LOCALE.ja
            : locale === "zh-CN"
              ? COPY_BY_LOCALE["zh-CN"]
              : COPY_BY_LOCALE.en;
  const nav = useAppNavigation({ locale });
  const addSeal = useSealStore((s) => s.addSeal);
  const openSyncModal = (_reason?: unknown) => {};
  const hasVerifiedVip = true;
  const [result, setResult] = useState<ImportedSealImage | null>(null);
  const defaultWidthMm = locale === "ja" ? 21 : 42;
  const [physicalWidthMm, setPhysicalWidthMm] = useState<number>(defaultWidthMm);
  const [physicalWidthDraft, setPhysicalWidthDraft] = useState<string>(String(defaultWidthMm));
  const [status, setStatus] = useState<"idle" | "processing" | "noInk" | "error">("idle");
  const [toast, setToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    return () => {
      releaseSealImageImportCache();
    };
  }, []);

  const handleImportImage = useCallback(async (file: File, extraction: SealExtractionOptions | false) => {
    const requestId = ++requestIdRef.current;
    setStatus("processing");
    setToast(null);
    setActionError(null);
    try {
      const extracted = await importSealImage(file, extraction);
      if (requestId !== requestIdRef.current) return;
      if (!extracted) {
        setResult(null);
        setStatus("noInk");
        return;
      }
      setResult(extracted);
      setStatus("idle");
    } catch {
      if (requestId !== requestIdRef.current) return;
      setResult(null);
      setStatus("error");
    }
  }, []);

  const outputDims = result
    ? computePngExportDimensions({
        width: result.width,
        height: result.height,
        physicalWidthMm,
        exportDpi: 300,
      })
    : null;

  const toDpiBlob = async (dataUrl: string, srcWidth: number, srcHeight: number): Promise<{ blob: Blob; effectiveDpi: number }> => {
    const dims = computePngExportDimensions({
      width: srcWidth,
      height: srcHeight,
      physicalWidthMm,
      exportDpi: 300,
    });
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to decode image"));
      el.src = dataUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = dims.pixelWidth;
    canvas.height = dims.pixelHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Failed to create canvas context");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode PNG"));
      }, "image/png");
    });
    const dpiBlob = await applyPngDpiToBlob(pngBlob, dims.effectiveDpi);
    return { blob: dpiBlob, effectiveDpi: dims.effectiveDpi };
  };

  const handleDownload = async () => {
    if (!result) return;
    setActionError(null);
    try {
      const { blob, effectiveDpi } = await toDpiBlob(result.importedImage, result.width, result.height);
      downloadBlob(blob, `transparent-stamp-${physicalWidthMm}mm-${effectiveDpi}dpi.png`);
      setToast(copy.downloadedToast);
    } catch {
      setActionError(copy.exportError);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    setActionError(null);
    try {
      const { blob } = await toDpiBlob(result.importedImage, result.width, result.height);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setToast(copy.copiedToast);
    } catch {
      setToast(copy.copyUnsupported);
    }
  };

  const persistExtractedSeal = async (): Promise<number | null> => {
    if (!result || isSaving) return null;
    setIsSaving(true);
    setActionError(null);
    let navigated = false;
    try {
      const existingCount = await db.seals.count();
      if (isSavedSealLimitReached(existingCount, hasVerifiedVip, 1)) {
        await loadLocaleDictionary(locale);
        setActionError(
          getTranslation("billing.sealLimitError", locale).replace(
            "{limit}",
            String(FREE_MAX_SAVED_SEALS),
          ),
        );
        openSyncModal("sealLimit");
        return null;
      }
      const id = await addSeal({
        name: copy.defaultSealName,
        group: copy.defaultGroup,
        type: "imported",
        config: {
          width: result.width,
          height: result.height,
          color: "#cf3029",
          borderColor: "#cf3029",
          borderWidth: 0,
          mainText: "",
          mainTextConfig: { fontFamily: "Arial", fontSize: 24, offsetY: 0 },
          subText: "",
          subTextConfig: { fontFamily: "Arial", fontSize: 20, offsetY: 0 },
          centerIcon: "none",
          centerIconSize: 0,
          importedImage: result.importedImage,
          physicalWidthMm,
          physicalHeightMm: Number((physicalWidthMm * (result.height / Math.max(1, result.width))).toFixed(1)),
        },
        previewUrl: result.importedImage,
      });
      navigated = true;
      return id;
    } catch (err) {
      if (err instanceof SealLimitExceededError) {
        await loadLocaleDictionary(locale);
        setActionError(
          getTranslation("billing.sealLimitError", locale).replace(
            "{limit}",
            String(FREE_MAX_SAVED_SEALS),
          ),
        );
        openSyncModal("sealLimit");
        return null;
      }
      setActionError(copy.saveError);
      return null;
    } finally {
      if (!navigated) setIsSaving(false);
    }
  };

  const handleSaveAndStampPdf = async () => {
    const id = await persistExtractedSeal();
    if (id !== null) {
      nav.goToPdf();
    }
  };

  const handleSaveAndEditInEditor = async () => {
    const id = await persistExtractedSeal();
    if (id !== null) {
      nav.goToEditor({
        id,
        returnTo: stampRemoverPathForLocale(locale),
      });
    }
  };

  return (
    <div className="surface grid gap-6 p-6 md:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <h2 className="font-seal-heading text-lg font-semibold">
          {copy.step1Title}
        </h2>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {copy.step1Desc}
        </p>
        <SealImagePicker onImportImage={handleImportImage} locale={locale} />
        {status === "processing" && (
          <p role="status" className="text-xs text-muted-foreground">{copy.processing}</p>
        )}
        {status === "noInk" && (
          <p role="alert" className="text-xs text-vermilion-ink">
            {copy.noInk}
          </p>
        )}
        {status === "error" && (
          <p role="alert" className="text-xs text-vermilion-ink">
            {copy.readError}
          </p>
        )}
      </div>

      <div className="flex min-w-0 flex-col justify-between space-y-4">
        <div className="space-y-2">
          <h2 className="font-seal-heading text-lg font-semibold">
            {copy.step2Title}
          </h2>
          <div
            className="flex min-h-[240px] items-center justify-center rounded-[8px] border p-4"
            style={{
              background:
                "repeating-conic-gradient(#2c242117 0% 25%, transparent 0% 50%) 0 0 / 16px 16px",
            }}
          >
            {result ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={result.importedImage}
                alt={copy.previewAlt}
                className="max-h-60 max-w-full object-contain"
              />
            ) : (
              <span className="text-xs text-muted-foreground">
                {copy.previewEmpty}
              </span>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label htmlFor={`remover-mm-${locale}`} className="font-medium text-muted-foreground">
                {copy.sizeLabel}
              </label>
              {outputDims && (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  {outputDims.pixelWidth} × {outputDims.pixelHeight} px · {physicalWidthMm}mm · {outputDims.effectiveDpi} DPI
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                id={`remover-mm-${locale}`}
                type="number"
                min={5}
                max={200}
                step={0.5}
                value={physicalWidthDraft}
                onChange={(e) => {
                  const raw = e.target.value;
                  setPhysicalWidthDraft(raw);
                  const val = Number(raw);
                  if (raw.trim() !== "" && Number.isFinite(val) && val >= 5 && val <= 200) {
                    setPhysicalWidthMm(val);
                  }
                }}
                onBlur={(e) => {
                  const val = Number(e.target.value);
                  const clamped =
                    e.target.value.trim() === "" || !Number.isFinite(val)
                      ? physicalWidthMm
                      : Math.max(5, Math.min(200, val));
                  setPhysicalWidthMm(clamped);
                  setPhysicalWidthDraft(String(clamped));
                }}
                className="field w-20 px-2.5 py-1 font-mono text-xs"
              />
              {REMOVER_MM_PRESETS.map((mm) => (
                <button
                  key={mm}
                  type="button"
                  onClick={() => {
                    setPhysicalWidthMm(mm);
                    setPhysicalWidthDraft(String(mm));
                  }}
                  className={`rounded-[6px] border px-2 py-1 font-mono text-[11px] transition-colors ${
                    physicalWidthMm === mm
                      ? "border-[#191919] bg-[#191919] text-white"
                      : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground"
                  }`}
                >
                  {mm}mm
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={!result || status === "processing"}
              onClick={() => void handleDownload()}
              className="btn-primary min-w-0 px-3 py-2 text-xs disabled:opacity-40"
            >
              {copy.downloadBtn}
            </button>
            <button
              type="button"
              disabled={!result || status === "processing"}
              onClick={() => void handleCopy()}
              className="btn-secondary min-w-0 px-3 py-2 text-xs disabled:opacity-40"
            >
              {copy.copyBtn}
            </button>
          </div>
          <button
            type="button"
            disabled={!result || status === "processing" || isSaving}
            onClick={() => void handleSaveAndEditInEditor()}
            data-testid="remover-edit-in-editor-btn"
            className="btn-secondary w-full py-2 text-xs disabled:opacity-40"
          >
            {isSaving ? copy.savingBtn : copy.editInEditorBtn}
          </button>
          <button
            type="button"
            disabled={!result || status === "processing" || isSaving}
            onClick={() => void handleSaveAndStampPdf()}
            data-testid="remover-save-pdf-btn"
            className="btn-secondary w-full py-2 text-xs disabled:opacity-40"
          >
            {isSaving ? copy.savingBtn : copy.saveBtn}
          </button>
          {actionError && (
            <p role="alert" className="rounded border border-vermilion-ink/30 bg-vermilion-ink/5 px-3 py-1.5 text-xs text-vermilion-ink">
              {actionError}
            </p>
          )}
          {toast && (
            <p role="status" className="rounded border bg-muted/60 px-3 py-1.5 text-xs text-foreground">
              {toast}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
