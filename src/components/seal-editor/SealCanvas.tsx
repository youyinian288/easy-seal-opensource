"use client";
import { forwardRef, memo, useEffect, useImperativeHandle, useRef } from "react";
import type { SealTemplate } from "@/types";
import { renderSealToCanvas, renderSealToCanvasWithSize } from "@/lib/seal";

export interface SealCanvasHandle {
  exportAsDataUrl: (scaleOverride?: number, sealOverride?: SealTemplate) => Promise<string | null> | string | null;
  exportAsBlob: (
    scaleOverride?: number,
    sealOverride?: SealTemplate,
    targetSize?: { width: number; height: number },
  ) => Promise<Blob | null>;
  exportThumbnailDataUrl: (maxDim?: number) => string | null;
}
export const SealCanvas = memo(forwardRef<SealCanvasHandle, { seal: SealTemplate; highResolution?: number }>(function SealCanvas({ seal, highResolution = 2 }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderedSeal = useRef<SealTemplate | null>(null);
  useImperativeHandle(ref, () => ({
    exportAsDataUrl: async (scaleOverride?: number, sealOverride?: SealTemplate) => {
      const targetSeal = sealOverride ?? seal;
      if (sealOverride || (scaleOverride && scaleOverride !== highResolution)) {
        const rendered = await renderSealToCanvas(targetSeal, scaleOverride ?? highResolution);
        return rendered.toDataURL("image/png");
      }
      if (renderedSeal.current === seal && canvasRef.current) {
        return canvasRef.current.toDataURL("image/png");
      }
      const rendered = await renderSealToCanvas(targetSeal, highResolution);
      return rendered.toDataURL("image/png");
    },
    exportAsBlob: async (
      scaleOverride?: number,
      sealOverride?: SealTemplate,
      targetSize?: { width: number; height: number },
    ) => {
      const targetSeal = sealOverride ?? seal;
      let targetCanvas: HTMLCanvasElement;
      if (targetSize) {
        targetCanvas = await renderSealToCanvasWithSize(targetSeal, targetSize.width, targetSize.height);
      } else if (scaleOverride !== undefined && scaleOverride < 1) {
        targetCanvas = await renderSealToCanvasWithSize(
          targetSeal,
          Math.max(16, Math.round(targetSeal.config.width * scaleOverride)),
          Math.max(16, Math.round(targetSeal.config.height * scaleOverride)),
        );
      } else if (sealOverride || (scaleOverride && scaleOverride !== highResolution)) {
        targetCanvas = await renderSealToCanvas(targetSeal, scaleOverride ?? highResolution);
      } else if (renderedSeal.current === seal && canvasRef.current) {
        targetCanvas = canvasRef.current;
      } else {
        targetCanvas = await renderSealToCanvas(targetSeal, highResolution);
      }
      return new Promise<Blob | null>((resolve) => {
        targetCanvas.toBlob((blob) => resolve(blob), "image/png");
      });
    },
    exportThumbnailDataUrl: (maxDim = 256) => {
      if (renderedSeal.current !== seal || !canvasRef.current) return null;
      const src = canvasRef.current;
      const w = src.width;
      const h = src.height;
      if (w <= 0 || h <= 0) return null;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      if (scale >= 1) return src.toDataURL("image/png");
      const thumb = document.createElement("canvas");
      thumb.width = Math.max(1, Math.round(w * scale));
      thumb.height = Math.max(1, Math.round(h * scale));
      const tctx = thumb.getContext("2d");
      if (!tctx) return src.toDataURL("image/png");
      tctx.drawImage(src, 0, 0, thumb.width, thumb.height);
      return thumb.toDataURL("image/png");
    },
  }), [seal, highResolution]);
  useEffect(() => {
    let cancelled = false;
    renderedSeal.current = null;
    if (canvasRef.current) {
      canvasRef.current.dataset.sealRendered = "pending";
    }
    const rafId = requestAnimationFrame(() => {
      renderSealToCanvas(seal, highResolution).then(rendered => {
        if (cancelled || !canvasRef.current) return;
        const canvas = canvasRef.current;
        if (canvas.width !== rendered.width) canvas.width = rendered.width;
        if (canvas.height !== rendered.height) canvas.height = rendered.height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(rendered, 0, 0);
        }
        canvas.dataset.sealRendered = "ready";
        renderedSeal.current = seal;
      }).catch(console.error);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [seal, highResolution]);
  const { width, height, physicalWidthMm: rawW, physicalHeightMm: rawH } = seal.config;
  const aspect = width > 0 ? height / width : 1;
  const printWidthMm = rawW && rawW > 0 ? rawW : rawH && rawH > 0 && aspect > 0 ? Number((rawH / aspect).toFixed(2)) : undefined;
  const printHeightMm = rawH && rawH > 0 ? rawH : rawW && rawW > 0 ? Number((rawW * aspect).toFixed(2)) : undefined;
  const printVars =
    printWidthMm && printHeightMm
      ? ({
          "--seal-print-w": `${printWidthMm}mm`,
          "--seal-print-h": `${printHeightMm}mm`,
        } as React.CSSProperties)
      : undefined;
  return <canvas
    ref={canvasRef}
    className="seal-preview-canvas mx-auto max-h-full max-w-full object-contain"
    style={{
      aspectRatio: `${width} / ${height}`,
      background: seal.type === "imported" && seal.config.importedImage
        ? "repeating-conic-gradient(#1d1d1f12 0% 25%, transparent 0% 50%) 0 0 / 16px 16px"
        : undefined,
      ...printVars,
    }}
  />;
}));
