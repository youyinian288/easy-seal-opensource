"use client";

import { Upload } from "lucide-react";
import { useEffect, useId, useRef, useState, type PointerEvent } from "react";
import { useI18n } from "@/hooks/useI18n";
import type { SealExtractionOptions, SealImageRegion, StampInkMode } from "@/lib/seal-image-import";
import type { LanguageCode } from "@/store/useSettingStore";

export interface SealImagePickerProps {
  onImportImage: (file: File, extraction: SealExtractionOptions | false) => void;
  locale?: LanguageCode;
}

const INK_MODES: Array<{ value: StampInkMode; fallback: string; dot: string }> = [
  { value: "auto", fallback: "Auto", dot: "linear-gradient(135deg,#d9333f 0%,#173d8f 50%,#242424 100%)" },
  { value: "red", fallback: "Red", dot: "#d9333f" },
  { value: "blue", fallback: "Blue", dot: "#173d8f" },
  { value: "black", fallback: "Black", dot: "#242424" },
  { value: "green", fallback: "Green", dot: "#1b7a43" },
];

const RECOLOR_SWATCHES: Array<{ hex: string | undefined; labelKey: string; fallback: string; swatch: string }> = [
  { hex: undefined, labelKey: "editorExtra.inkOriginal", fallback: "Original", swatch: "repeating-conic-gradient(#ccc 0% 25%,#fff 0% 50%) 0 0/8px 8px" },
  { hex: "#d9333f", labelKey: "editorExtra.inkRed", fallback: "Red", swatch: "#d9333f" },
  { hex: "#173d8f", labelKey: "editorExtra.inkBlue", fallback: "Blue", swatch: "#173d8f" },
  { hex: "#242424", labelKey: "editorExtra.inkBlack", fallback: "Black", swatch: "#242424" },
  { hex: "#1b7a43", labelKey: "editorExtra.inkGreen", fallback: "Green", swatch: "#1b7a43" },
];

function selectionPoint(event: PointerEvent<HTMLDivElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
  };
}

export function SealImagePicker({ onImportImage, locale }: SealImagePickerProps) {
  const { t } = useI18n(locale);
  const [removeBackground, setRemoveBackground] = useState(true);
  const [inkColor, setInkColor] = useState<StampInkMode>("auto");
  const [recolorHex, setRecolorHex] = useState<string | undefined>(undefined);
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [faintInk, setFaintInk] = useState(40);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [region, setRegion] = useState<SealImageRegion>();
  const [dragRegion, setDragRegion] = useState<SealImageRegion>();
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageFormatsId = useId();
  const start = useRef<ReturnType<typeof selectionPoint> | null>(null);
  const lastSliderKeyRef = useRef<string | null>(null);
  const selection = dragRegion ?? region;

  const acceptImageFile = (next: File | undefined) => {
    if (!next) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(next.type) && !/\.(png|jpe?g|webp)$/i.test(next.name)) {
      return;
    }
    setFile(next);
    setRegion(undefined);
    setRotationDeg(0);
    lastSliderKeyRef.current = `${faintInk}:0`;
    onImportImage(
      next,
      removeBackground ? { faintInk, inkColor, recolorHex, rotationDeg: 0 } : false,
    );
  };

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSourceUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const triggerExtraction = (
    targetFile: File,
    opts?: Partial<SealExtractionOptions>,
  ) => {
    if (!removeBackground) {
      onImportImage(targetFile, false);
      return;
    }
    onImportImage(targetFile, {
      region,
      faintInk,
      inkColor,
      recolorHex,
      rotationDeg,
      ...opts,
    });
  };

  useEffect(() => {
    if (!file || !removeBackground) return;
    const key = `${faintInk}:${rotationDeg}`;
    if (lastSliderKeyRef.current === key) return;
    const timer = window.setTimeout(() => {
      lastSliderKeyRef.current = key;
      onImportImage(file, {
        region,
        faintInk,
        inkColor,
        recolorHex,
        rotationDeg,
      });
    }, 150);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, removeBackground, faintInk, rotationDeg]);

  const moveSelection = (event: PointerEvent<HTMLDivElement>) => {
    if (!start.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const point = selectionPoint(event);
    const next = {
      left: Math.min(start.current.x, point.x),
      top: Math.min(start.current.y, point.y),
      right: Math.max(start.current.x, point.x),
      bottom: Math.max(start.current.y, point.y),
    };
    if (event.type === "pointermove") {
      setDragRegion(next);
    } else {
      start.current = null;
      setDragRegion(undefined);
      if (next.right - next.left >= 0.005 && next.bottom - next.top >= 0.005) {
        setRegion(next);
        if (file && removeBackground) {
          triggerExtraction(file, { region: next });
        }
      }
    }
  };

  return (
    <div
      className={`grid min-w-0 grid-cols-1 gap-3 rounded-[8px] transition-colors ${
        isDragOver ? "ring-2 ring-foreground/40 bg-muted/40" : ""
      }`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsDragOver(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragOver(false);
        const dropped = event.dataTransfer.files?.[0];
        acceptImageFile(dropped);
      }}
    >
      <label className="flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={removeBackground}
          onChange={(event) => {
            const checked = event.target.checked;
            setRemoveBackground(checked);
            if (file) {
              if (!checked) {
                onImportImage(file, false);
              } else {
                lastSliderKeyRef.current = `${faintInk}:${rotationDeg}`;
                onImportImage(file, {
                  region,
                  faintInk,
                  inkColor,
                  recolorHex,
                  rotationDeg,
                });
              }
            }
          }}
        />
        <span>{t("editorExtra.removeImageBackground")}</span>
      </label>

      {removeBackground && (
        <div className="space-y-1.5">
          <span className="eyebrow block text-[10px]">
            {t("editorExtra.extractInkColor", "Stamp ink color to extract")}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {INK_MODES.map((mode) => (
              <button
                key={mode.value}
                type="button"
                onClick={() => {
                  setInkColor(mode.value);
                  if (file) triggerExtraction(file, { inkColor: mode.value });
                }}
                className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-1 text-[11px] transition-colors ${
                  inkColor === mode.value
                    ? "border-foreground bg-foreground text-background font-medium"
                    : "hover:bg-muted text-muted-foreground"
                }`}
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                  style={{ background: mode.dot }}
                />
                <span>{t(`editorExtra.inkMode_${mode.value}`, mode.fallback)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="button"
          aria-describedby={imageFormatsId}
          className="btn-secondary min-h-10 px-4 py-2 text-sm"
          onClick={() => fileInput.current?.click()}
        >
          <Upload aria-hidden="true" className="size-4" />
          {t("editorExtra.chooseImage")}
        </button>
        <span id={imageFormatsId} className="text-xs text-muted-foreground">PNG / JPEG / WebP</span>
        <input
          ref={fileInput}
          type="file"
          hidden
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const next = event.target.files?.[0];
            event.target.value = "";
            acceptImageFile(next);
          }}
        />
      </div>

      {removeBackground && file && sourceUrl && (
        <div className="surface grid min-w-0 grid-cols-1 gap-3 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium">{t("editorExtra.cropSealImage")}</span>
            {region && (
              <button
                type="button"
                className="link-ink text-xs"
                onClick={() => {
                  setRegion(undefined);
                  triggerExtraction(file, { region: undefined });
                }}
              >
                {t("editorExtra.resetSealCrop")}
              </button>
            )}
          </div>
          <div
            className="relative mx-auto w-fit min-w-0 max-w-full touch-none select-none overflow-hidden rounded bg-muted cursor-crosshair"
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              start.current = selectionPoint(event);
            }}
            onPointerMove={moveSelection}
            onPointerUp={moveSelection}
            onLostPointerCapture={() => {
              start.current = null;
              setDragRegion(undefined);
            }}
          >
            {/* The photo is a local blob and keeps its natural aspect ratio for pointer coordinates. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sourceUrl} alt={t("editorExtra.cropSealImage")} draggable={false} className="block max-h-64 max-w-full" />
            {selection && (
              <div
                className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_1000px_#0007]"
                style={{
                  left: `${selection.left * 100}%`,
                  top: `${selection.top * 100}%`,
                  width: `${(selection.right - selection.left) * 100}%`,
                  height: `${(selection.bottom - selection.top) * 100}%`,
                }}
              />
            )}
          </div>
          <label className="grid min-w-0 grid-cols-1 gap-1 text-xs">
            <span className="flex justify-between gap-2">
              {t("editorExtra.keepFaintInk")}
              <output className="font-mono">{faintInk}%</output>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={faintInk}
              className="w-full min-w-0"
              onChange={(event) => setFaintInk(Number(event.target.value))}
            />
          </label>
          <label className="grid min-w-0 grid-cols-1 gap-1 text-xs">
            <span className="flex items-center justify-between gap-2">
              <span>{t("editorExtra.stampTilt")}</span>
              <span className="flex items-center gap-2">
                <output className="font-mono">{rotationDeg}°</output>
                {rotationDeg !== 0 && (
                  <button
                    type="button"
                    className="link-ink text-[11px]"
                    onClick={() => {
                      setRotationDeg(0);
                      lastSliderKeyRef.current = `${faintInk}:0`;
                      triggerExtraction(file, { rotationDeg: 0 });
                    }}
                  >
                    0°
                  </button>
                )}
              </span>
            </span>
            <input
              type="range"
              min={-45}
              max={45}
              step={0.5}
              value={rotationDeg}
              className="w-full min-w-0"
              onChange={(event) => setRotationDeg(Number(event.target.value))}
            />
          </label>
          <div className="space-y-1.5">
            <span className="text-[11px] text-muted-foreground">
              {t("editorExtra.recolorOutput", "Output ink color")}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {RECOLOR_SWATCHES.map((item) => {
                const active = recolorHex === item.hex;
                return (
                  <button
                    key={item.labelKey}
                    type="button"
                    onClick={() => {
                      setRecolorHex(item.hex);
                      triggerExtraction(file, { recolorHex: item.hex });
                    }}
                    className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 text-[11px] transition-colors ${
                      active
                        ? "border-foreground bg-muted font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted/60"
                    }`}
                  >
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                      style={{ background: item.swatch }}
                    />
                    <span>{t(item.labelKey, item.fallback)}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            className="btn-secondary py-2 text-xs"
            onClick={() => triggerExtraction(file)}
          >
            {t("editorExtra.applySealExtraction")}
          </button>
        </div>
      )}
    </div>
  );
}
