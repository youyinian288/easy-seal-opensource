"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, Trash2, X } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import type { LanguageCode } from "@/store/useSettingStore";

export interface SignatureExportResult {
  dataUrl: string;
  width: number;
  height: number;
}

interface SignaturePadModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (signature: SignatureExportResult) => void;
  locale?: LanguageCode;
}

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  points: Point[];
  color: string;
  width: number;
}

const LOGICAL_WIDTH = 600;
const LOGICAL_HEIGHT = 300;
const CANVAS_SCALE = 2;

const INK_COLORS = [
  { id: "black", value: "#141414" },
  { id: "blue", value: "#0D389E" },
  { id: "red", value: "#BD211C" },
] as const;

const STROKE_WIDTHS = [3, 5, 8] as const;

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  const { points, color, width } = stroke;
  if (points.length === 0) return;

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (points.length === 1) {
    ctx.beginPath();
    ctx.arc(points[0].x, points[0].y, width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

export function SignaturePadModal({
  open,
  onClose,
  onConfirm,
  locale,
}: SignaturePadModalProps) {
  const { t } = useI18n(locale);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const [strokeCount, setStrokeCount] = useState(0);
  const [selectedColor, setSelectedColor] = useState<string>(INK_COLORS[0].value);
  const [lineWidth, setLineWidth] = useState<number>(STROKE_WIDTHS[1]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(CANVAS_SCALE, CANVAS_SCALE);

    for (const stroke of strokesRef.current) {
      drawStroke(ctx, stroke);
    }
    if (activeStrokeRef.current) {
      drawStroke(ctx, activeStrokeRef.current);
    }
    ctx.restore();
  }, []);

  useEffect(() => {
    if (!open) return;
    strokesRef.current = [];
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setStrokeCount(0);
    redraw();
  }, [open, redraw]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const getLogicalPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * LOGICAL_WIDTH;
    const rawY = ((e.clientY - rect.top) / Math.max(1, rect.height)) * LOGICAL_HEIGHT;
    return {
      x: Math.min(LOGICAL_WIDTH, Math.max(0, rawX)),
      y: Math.min(LOGICAL_HEIGHT, Math.max(0, rawY)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || !e.isPrimary || activePointerIdRef.current !== null) return;
    e.preventDefault();
    activePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    const point = getLogicalPoint(e);
    activeStrokeRef.current = {
      points: [point],
      color: selectedColor,
      width: lineWidth,
    };
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current || activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    activeStrokeRef.current.points.push(getLogicalPoint(e));
    redraw();
  };

  const finishStroke = (e?: React.PointerEvent<HTMLCanvasElement>) => {
    if (e && activePointerIdRef.current !== null && e.pointerId !== activePointerIdRef.current) {
      return;
    }
    activePointerIdRef.current = null;
    if (!activeStrokeRef.current) return;
    strokesRef.current.push(activeStrokeRef.current);
    activeStrokeRef.current = null;
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const handleUndo = () => {
    if (strokesRef.current.length === 0) return;
    strokesRef.current.pop();
    setStrokeCount(strokesRef.current.length);
    redraw();
  };

  const handleClear = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setStrokeCount(0);
    redraw();
  };

  const handleDone = () => {
    const strokes = strokesRef.current;
    if (strokes.length === 0) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const stroke of strokes) {
      const pad = stroke.width / 2 + 8;
      for (const p of stroke.points) {
        if (p.x - pad < minX) minX = p.x - pad;
        if (p.y - pad < minY) minY = p.y - pad;
        if (p.x + pad > maxX) maxX = p.x + pad;
        if (p.y + pad > maxY) maxY = p.y + pad;
      }
    }

    minX = Math.max(0, Math.floor(minX));
    minY = Math.max(0, Math.floor(minY));
    maxX = Math.min(LOGICAL_WIDTH, Math.ceil(maxX));
    maxY = Math.min(LOGICAL_HEIGHT, Math.ceil(maxY));
    if (maxX <= minX || maxY <= minY) return;

    const cropWidth = maxX - minX;
    const cropHeight = maxY - minY;
    const exportScale = 2;

    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = cropWidth * exportScale;
    exportCanvas.height = cropHeight * exportScale;
    const ctx = exportCanvas.getContext("2d");
    if (!ctx) return;

    ctx.scale(exportScale, exportScale);
    ctx.translate(-minX, -minY);
    for (const stroke of strokes) {
      drawStroke(ctx, stroke);
    }

    onConfirm({
      dataUrl: exportCanvas.toDataURL("image/png"),
      width: cropWidth,
      height: cropHeight,
    });
  };

  if (!open) return null;

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signature-modal-title"
      onClick={onClose}
    >
      <div
        className="modal-panel max-h-[92vh] w-full max-w-xl overflow-y-auto p-4 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 id="signature-modal-title" className="font-seal-heading text-lg font-semibold text-foreground">
            {t("signature.title")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("common.cancel")}
            className="btn-ghost p-1.5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-3 text-xs text-muted-foreground">
          {t("signature.hint")}
        </p>

        {/* 固定白底画布，避免深色模式下墨水颜色看不清 */}
        <div className="relative aspect-[2/1] w-full overflow-hidden rounded-[8px] border border-border-strong bg-white">
          <canvas
            ref={canvasRef}
            width={LOGICAL_WIDTH * CANVAS_SCALE}
            height={LOGICAL_HEIGHT * CANVAS_SCALE}
            className="h-full w-full cursor-crosshair touch-none"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 bottom-10 h-px bg-neutral-300"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {INK_COLORS.map((ink) => (
              <button
                key={ink.id}
                type="button"
                aria-label={t(`signature.color_${ink.id}`)}
                onClick={() => setSelectedColor(ink.value)}
                className={`h-6 w-6 cursor-pointer rounded-full border transition-transform ${
                  selectedColor === ink.value
                    ? "scale-110 ring-2 ring-foreground ring-offset-2"
                    : "border-neutral-300"
                }`}
                style={{ backgroundColor: ink.value }}
              />
            ))}

            <div className="ml-2 flex items-center gap-1.5 border-l pl-3">
              {STROKE_WIDTHS.map((w) => (
                <button
                  key={w}
                  type="button"
                  aria-label={`${t("signature.strokeWidth")} ${w}`}
                  onClick={() => setLineWidth(w)}
                  className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-[4px] border transition-colors ${
                    lineWidth === w
                      ? "border-foreground bg-muted"
                      : "hover:bg-muted"
                  }`}
                >
                  <span
                    className="rounded-full bg-foreground"
                    style={{ width: w + 3, height: w + 3 }}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={strokeCount === 0}
              className="btn-secondary px-3 py-1.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
              {t("signature.undo")}
            </button>
            <button
              type="button"
              onClick={handleClear}
              disabled={strokeCount === 0}
              className="btn-secondary px-3 py-1.5 text-xs"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              {t("signature.clear")}
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2 border-t pt-4">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary py-2"
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            onClick={handleDone}
            disabled={strokeCount === 0}
            className="btn-primary py-2"
          >
            {t("signature.done")}
          </button>
        </div>
      </div>
    </div>
  );
}
