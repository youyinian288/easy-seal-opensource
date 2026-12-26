"use client";

import { memo, useEffect, useState, useRef, useCallback } from "react";
import type { PdfStampPlacement, SealTemplate } from "@/types";
import { clampPlacementToPage } from "@/lib/pdf-signer-helpers";
import { sealToDataUrl } from "@/lib/seal";
import { useI18n } from "@/hooks/useI18n";

interface DraggableSealProps {
  seal?: SealTemplate;
  placement: PdfStampPlacement;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onPositionChange: (id: string, position: { x: number; y: number }) => void;
  scale?: number;
  containerWidth?: number;
  containerHeight?: number;
}

function buildSealTransform(x: number, y: number, rotation: number, dragging: boolean): string {
  return `translate3d(${x}px, ${y}px, 0) rotate(${rotation}deg)${dragging ? " scale(1.05)" : ""}`;
}

export const DraggableSeal = memo(function DraggableSeal({
  seal,
  placement,
  isSelected,
  onSelect,
  onPositionChange,
  scale = 1.0,
}: DraggableSealProps) {
  const { t } = useI18n();
  const [renderedSeal, setRenderedSeal] = useState<string | null>(null);
  const sealImage = placement.imageUrl ?? renderedSeal;
  const [isDragging, setIsDragging] = useState(false);
  const elementRef = useRef<HTMLElement | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const dragStart = useRef<{
    x: number;
    y: number;
    originalX: number;
    originalY: number;
    pageWidth: number;
    pageHeight: number;
    pointerId: number;
  } | null>(null);
  const latestPositionRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (placement.imageUrl || !seal) return;
    let cancelled = false;
    sealToDataUrl(seal, { scale: 2 })
      .then((url) => {
        if (!cancelled) setRenderedSeal(url);
      })
      .catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [placement.imageUrl, seal]);

  // 计算实际显示尺寸与位置（考虑缩放）
  const displayWidth = placement.size.width * scale;
  const displayHeight = placement.size.height * scale;
  const displayX = placement.position.x * scale;
  const displayY = placement.position.y * scale;

  // 处理鼠标按下事件
  const handleMouseDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (e.button !== 0 || !e.isPrimary) return; // 只处理主指针左键
    try {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without active capture
    }

    // 在按下时测量一次容器尺寸，避免在 pointermove 中高频触发 getBoundingClientRect 导致同步回流
    const container = document.getElementById("pdf-drop-zone");
    const containerRect = container?.getBoundingClientRect();
    const pageWidth = containerRect ? containerRect.width / scale : Infinity;
    const pageHeight = containerRect ? containerRect.height / scale : Infinity;

    setIsDragging(true);
    latestPositionRef.current = placement.position;
    onSelect(placement.id);

    dragStart.current = {
      x: e.clientX,
      y: e.clientY,
      originalX: placement.position.x,
      originalY: placement.position.y,
      pageWidth,
      pageHeight,
      pointerId: e.pointerId,
    };
  }, [onSelect, placement.id, placement.position, scale]);

  // 处理鼠标移动事件：直接通过 rAF 更新 GPU 合成层 transform，拖拽期间零 React 重渲染与零布局回流
  const handleMouseMove = useCallback((e: PointerEvent) => {
    if (!isDragging || !dragStart.current || e.pointerId !== dragStart.current.pointerId) return;

    e.preventDefault();

    const newX = dragStart.current.originalX + (e.clientX - dragStart.current.x) / scale;
    const newY = dragStart.current.originalY + (e.clientY - dragStart.current.y) / scale;
    const clampedPos =
      Number.isFinite(dragStart.current.pageWidth) && Number.isFinite(dragStart.current.pageHeight)
        ? clampPlacementToPage(
            { x: newX, y: newY },
            placement.size,
            placement.rotation,
            { width: dragStart.current.pageWidth, height: dragStart.current.pageHeight },
          ).position
        : { x: Math.max(0, newX), y: Math.max(0, newY) };

    latestPositionRef.current = clampedPos;

    if (rafIdRef.current === null) {
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        const pos = latestPositionRef.current;
        const el = elementRef.current;
        if (pos && el) {
          el.style.transform = buildSealTransform(
            pos.x * scale,
            pos.y * scale,
            placement.rotation,
            true,
          );
        }
      });
    }
  }, [isDragging, placement.rotation, placement.size, scale]);

  // 处理鼠标松开事件
  const handleMouseUp = useCallback((e: PointerEvent) => {
    if (dragStart.current && e.pointerId !== dragStart.current.pointerId) return;
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (latestPositionRef.current && dragStart.current) {
      const dx = Math.abs(latestPositionRef.current.x - dragStart.current.originalX);
      const dy = Math.abs(latestPositionRef.current.y - dragStart.current.originalY);
      if (dx > 0.5 || dy > 0.5) {
        onPositionChange(placement.id, latestPositionRef.current);
      }
    }
    setIsDragging(false);
    latestPositionRef.current = null;
    dragStart.current = null;
  }, [onPositionChange, placement.id]);

  // 添加全局鼠标事件监听
  useEffect(() => {
    if (isDragging) {
      document.addEventListener("pointermove", handleMouseMove);
      document.addEventListener("pointerup", handleMouseUp);
      document.addEventListener("pointercancel", handleMouseUp);

      return () => {
        if (rafIdRef.current !== null) {
          window.cancelAnimationFrame(rafIdRef.current);
          rafIdRef.current = null;
        }
        document.removeEventListener("pointermove", handleMouseMove);
        document.removeEventListener("pointerup", handleMouseUp);
        document.removeEventListener("pointercancel", handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  const setRef = useCallback((node: HTMLElement | null) => {
    elementRef.current = node;
  }, []);

  const style = {
    left: 0,
    top: 0,
    width: displayWidth,
    height: displayHeight,
    transform: buildSealTransform(displayX, displayY, placement.rotation, isDragging),
    willChange: isDragging ? ("transform" as const) : undefined,
    opacity: isDragging ? placement.opacity * 0.8 : placement.opacity,
    pointerEvents: "auto" as const,
    touchAction: "none",
  };

  const isCrossPageSeal = Boolean(placement.crossPageSealId);
  const className = `absolute select-none ${isCrossPageSeal ? "cursor-pointer" : "cursor-move"} ${
    isSelected ? "z-10 ring-2 ring-vermilion ring-offset-2 ring-offset-white shadow-lg" : "z-0"
  } ${
    isDragging
      ? "shadow-2xl transition-none"
      : "transition-shadow duration-200"
  }`;

  const content = sealImage ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={sealImage}
      alt={seal?.name ?? t("pdfSigner.sealPalette")}
      className={`h-full w-full object-fill pointer-events-none ${
        typeof placement.balloonNumber === "number" ? "" : "mix-blend-multiply"
      }`}
      draggable={false}
    />
  ) : (
    <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-[4px] border border-dashed border-border-strong bg-muted/60 px-1 text-[10px] text-muted-foreground">
      <span className="truncate">{t("common.loading")}</span>
    </div>
  );

  if (isCrossPageSeal) {
    return (
      <button
        ref={setRef}
        type="button"
        aria-label={t("crossPageSeal.label")}
        aria-pressed={isSelected}
        style={style}
        className={className}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(placement.id);
        }}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      ref={setRef}
      style={style}
      className={className}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(placement.id);
      }}
      onPointerDown={handleMouseDown}
    >
      {content}
    </div>
  );
});
