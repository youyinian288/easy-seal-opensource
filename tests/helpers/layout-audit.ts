import fs from "node:fs";
import path from "node:path";
import type { Page } from "playwright-core";

export type LayoutViolationKind =
  | "viewport-overflow"
  | "child-overflow-parent"
  | "unexpected-horizontal-scroll"
  | "control-text-overflow"
  | "seal-preview-overflow"
  | "seal-preview-clip";

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface LayoutViolation {
  id: string;
  kind: LayoutViolationKind;
  selector: string;
  tag: string;
  textSnippet: string;
  overflowPx: number;
  detail: string;
  rect: Box;
  containerRect?: Box;
  containerSelector?: string;
  hasNegativeMargin: boolean;
  isTransitioning: boolean;
  computedOverflowX?: string;
  computedWhiteSpace?: string;
}

export interface AuditPageOptions {
  tolerancePx?: number;
  checkSealPreview?: boolean;
  skipRootScrollCheck?: boolean;
}

export interface ViewportSpec {
  name: string;
  width: number;
  height: number;
}

export interface ScenarioAuditResult {
  scenarioId: string;
  label: string;
  locale: string;
  viewport: ViewportSpec;
  route: string;
  state: string;
  violations: LayoutViolation[];
  screenshotPath?: string;
  durationMs: number;
}

export interface LayoutAuditReportMeta {
  generatedAt: string;
  baseUrl: string;
  reportOnly: boolean;
  tolerancePx: number;
  totalScenarios: number;
  failedScenarios: number;
  totalViolations: number;
  realOverflowCount: number;
  candidateNoiseCount: number;
  durationMs: number;
}

const DEFAULT_TOLERANCE_PX = 2;

async function ensureBrowserHelpers(page: Page): Promise<void> {
  await page.evaluate("window.__name = window.__name || function(fn) { return fn; };");
}

export async function waitForLayoutStable(
  page: Page,
  options: { expectEditorCanvas?: boolean; timeoutMs?: number } = {},
): Promise<void> {
  await ensureBrowserHelpers(page);
  const timeoutMs = options.timeoutMs ?? 4000;
  const expectEditorCanvas = options.expectEditorCanvas ?? false;

  await page.evaluate(
    async ({ expectCanvas, maxWaitMs }) => {
      if (document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {
          // Ignore font load rejections
        }
      }

      const deadline = performance.now() + maxWaitMs;
      const nextFrame = () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve());
        });

      if (expectCanvas) {
        while (performance.now() < deadline) {
          const canvas = document.querySelector<HTMLCanvasElement>(
            "section .surface-paper canvas",
          );
          if (
            canvas &&
            canvas.dataset.sealRendered === "ready" &&
            canvas.width > 0 &&
            canvas.height > 0
          ) {
            const rect = canvas.getBoundingClientRect();
            if (rect.width > 10 && rect.height > 10) {
              break;
            }
          }
          await nextFrame();
        }
      }

      const snapshotKey = () => {
        const doc = document.documentElement;
        const aside = document.querySelector("aside");
        const canvas = document.querySelector("section .surface-paper canvas");
        const asideRect = aside?.getBoundingClientRect();
        const canvasRect = canvas?.getBoundingClientRect();
        return [
          doc.scrollWidth,
          doc.scrollHeight,
          asideRect ? `${Math.round(asideRect.width)}x${Math.round(asideRect.height)}` : "",
          canvasRect ? `${Math.round(canvasRect.width)}x${Math.round(canvasRect.height)}` : "",
        ].join("|");
      };

      let prev = snapshotKey();
      let stableFrames = 0;
      while (performance.now() < deadline && stableFrames < 2) {
        await nextFrame();
        const curr = snapshotKey();
        if (curr === prev) {
          stableFrames += 1;
        } else {
          stableFrames = 0;
          prev = curr;
        }
      }
    },
    { expectCanvas: expectEditorCanvas, maxWaitMs: timeoutMs },
  );
}

export async function auditPageLayout(
  page: Page,
  options: AuditPageOptions = {},
): Promise<LayoutViolation[]> {
  await ensureBrowserHelpers(page);
  const tolerancePx = options.tolerancePx ?? DEFAULT_TOLERANCE_PX;
  const checkSealPreview = options.checkSealPreview ?? true;
  const skipRootScrollCheck = options.skipRootScrollCheck ?? false;

  const rawViolations = await page.evaluate(
    ({ tolerance, checkPreview, skipRootScroll }) => {
      interface RawBox {
        left: number;
        top: number;
        right: number;
        bottom: number;
        width: number;
        height: number;
      }

      interface RawViolation {
        kind:
          | "viewport-overflow"
          | "child-overflow-parent"
          | "unexpected-horizontal-scroll"
          | "control-text-overflow"
          | "seal-preview-overflow"
          | "seal-preview-clip";
        selector: string;
        tag: string;
        textSnippet: string;
        overflowPx: number;
        detail: string;
        rect: RawBox;
        containerRect?: RawBox;
        containerSelector?: string;
        hasNegativeMargin: boolean;
        isTransitioning: boolean;
        computedOverflowX?: string;
        computedWhiteSpace?: string;
      }

      const SKIP_TAGS = new Set([
        "script",
        "style",
        "link",
        "meta",
        "option",
        "optgroup",
        "head",
        "title",
        "noscript",
        "template",
      ]);

      const STRUCTURAL_CONTAINER_SELECTOR =
        'aside, section, main, header, footer, nav, form, fieldset, [role="dialog"], .surface, .surface-paper, .surface-interactive, .modal-panel';

      const toBox = (r: DOMRect): RawBox => ({
        left: Math.round(r.left * 10) / 10,
        top: Math.round(r.top * 10) / 10,
        right: Math.round(r.right * 10) / 10,
        bottom: Math.round(r.bottom * 10) / 10,
        width: Math.round(r.width * 10) / 10,
        height: Math.round(r.height * 10) / 10,
      });

      const getSelector = (el: Element): string => {
        if (el.id) return `#${el.id}`;
        const parts: string[] = [];
        let cur: Element | null = el;
        let depth = 0;
        while (cur && cur.nodeType === 1 && depth < 4) {
          const tag = cur.tagName.toLowerCase();
          if (tag === "html" || tag === "body") {
            parts.unshift(tag);
            break;
          }
          let part = tag;
          if (cur.id) {
            parts.unshift(`#${cur.id}`);
            break;
          }
          const cls =
            typeof cur.className === "string"
              ? cur.className
                  .trim()
                  .split(/\s+/)
                  .filter(
                    (c) =>
                      c &&
                      !c.includes(":") &&
                      !c.includes("[") &&
                      !c.includes("/") &&
                      c.length < 28,
                  )
                  .slice(0, 2)
              : [];
          if (cls.length > 0) {
            part += `.${cls.join(".")}`;
          }
          const parent: Element | null = cur.parentElement;
          if (parent) {
            const siblings = Array.from(parent.children).filter(
              (c) => c.tagName === cur!.tagName,
            );
            if (siblings.length > 1) {
              const idx = siblings.indexOf(cur) + 1;
              part += `:nth-of-type(${idx})`;
            }
          }
          parts.unshift(part);
          cur = parent;
          depth += 1;
        }
        return parts.join(" > ");
      };

      const getTextSnippet = (el: Element): string => {
        const raw =
          el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement
            ? el.value || el.placeholder || el.getAttribute("aria-label") || ""
            : el instanceof HTMLSelectElement
              ? el.options[el.selectedIndex]?.text || el.getAttribute("aria-label") || ""
              : el.textContent || el.getAttribute("aria-label") || el.getAttribute("title") || "";
        return raw.replace(/\s+/g, " ").trim().slice(0, 64);
      };

      const isScreenReaderOnly = (el: Element, style: CSSStyleDeclaration, rect: DOMRect): boolean => {
        if (el.classList.contains("sr-only")) return true;
        if (
          rect.width <= 1.5 &&
          rect.height <= 1.5 &&
          (style.overflow === "hidden" || style.overflowX === "hidden")
        ) {
          return true;
        }
        if (
          style.clip === "rect(0px, 0px, 0px, 0px)" ||
          style.clipPath.includes("inset(50%)")
        ) {
          return true;
        }
        return false;
      };

      const isInsideCollapsedDetails = (el: Element): boolean => {
        let cur: Element | null = el.parentElement;
        while (cur) {
          if (cur.tagName.toLowerCase() === "details" && !(cur as HTMLDetailsElement).open) {
            // Direct summary child of a closed details is visible
            let isDirectSummary = false;
            let p: Element | null = el;
            while (p && p !== cur) {
              if (p.tagName.toLowerCase() === "summary" && p.parentElement === cur) {
                isDirectSummary = true;
                break;
              }
              p = p.parentElement;
            }
            if (!isDirectSummary) return true;
          }
          cur = cur.parentElement;
        }
        return false;
      };

      const isAuditOverlay = (el: Element): boolean =>
        el.id === "__layout_audit_overlay__" || Boolean(el.closest("#__layout_audit_overlay__"));

      const isSealPreviewEl = (el: Element): boolean => {
        const tag = el.tagName.toLowerCase();
        return (tag === "canvas" || tag === "svg") && Boolean(el.closest(".surface-paper"));
      };

      const isVisibleElement = (el: Element): boolean => {
        const tag = el.tagName.toLowerCase();
        if (SKIP_TAGS.has(tag)) return false;
        if (isAuditOverlay(el)) return false;
        if (tag !== "svg" && el instanceof SVGElement) return false;
        if (isInsideCollapsedDetails(el)) return false;
        if (el.getAttribute("aria-hidden") === "true" && !isSealPreviewEl(el)) {
          return false;
        }

        const style = getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") return false;
        if (Number.parseFloat(style.opacity || "1") === 0) return false;

        const rect = el.getBoundingClientRect();
        if (rect.width < 0.5 || rect.height < 0.5) return false;
        if (isScreenReaderOnly(el, style, rect)) return false;

        // Check ancestors for display:none / visibility:hidden / opacity:0
        let anc: Element | null = el.parentElement;
        while (anc && anc !== document.documentElement) {
          const ancStyle = getComputedStyle(anc);
          if (
            ancStyle.display === "none" ||
            ancStyle.visibility === "hidden" ||
            Number.parseFloat(ancStyle.opacity || "1") === 0
          ) {
            return false;
          }
          anc = anc.parentElement;
        }

        return true;
      };

      const hasHorizontalScrollAncestor = (el: Element): boolean => {
        let cur: Element | null = el.parentElement;
        while (cur && cur !== document.documentElement) {
          const ox = getComputedStyle(cur).overflowX;
          if (ox === "auto" || ox === "scroll") return true;
          cur = cur.parentElement;
        }
        return false;
      };

      const isFloatingOverlay = (style: CSSStyleDeclaration): boolean =>
        style.position === "fixed" || style.position === "absolute";

      const isInsideFloatingOverlay = (el: Element): boolean => {
        let cur: Element | null = el;
        while (cur && cur !== document.body) {
          const pos = getComputedStyle(cur).position;
          if (pos === "fixed" || pos === "absolute") return true;
          cur = cur.parentElement;
        }
        return false;
      };

      const hasNegativeMargin = (style: CSSStyleDeclaration): boolean =>
        Number.parseFloat(style.marginLeft || "0") < -0.5 ||
        Number.parseFloat(style.marginRight || "0") < -0.5;

      const isElementTransitioning = (el: Element): boolean => {
        if (typeof el.getAnimations !== "function") return false;
        return el.getAnimations().some((anim) => anim.playState === "running");
      };

      const violations: RawViolation[] = [];
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;

      const allElements = Array.from(document.body.querySelectorAll("*"));
      const visibleElements = allElements.filter(isVisibleElement);

      // Track elements flagged for viewport/parent overflow to avoid redundant child spam
      const overflowFlaggedElements = new Set<Element>();

      const hasFlaggedAncestor = (el: Element): boolean => {
        let cur: Element | null = el.parentElement;
        while (cur) {
          if (overflowFlaggedElements.has(cur)) return true;
          cur = cur.parentElement;
        }
        return false;
      };

      // 1. Rule B: Unexpected Horizontal Scrollbar
      if (!skipRootScroll) {
        const docEl = document.documentElement;
        const rootOverflowPx = Math.round((docEl.scrollWidth - docEl.clientWidth) * 10) / 10;
        if (rootOverflowPx > tolerance) {
          violations.push({
            kind: "unexpected-horizontal-scroll",
            selector: "html",
            tag: "html",
            textSnippet: document.title.slice(0, 64),
            overflowPx: rootOverflowPx,
            detail: `documentElement.scrollWidth (${docEl.scrollWidth}) > clientWidth (${docEl.clientWidth}) by ${rootOverflowPx}px`,
            rect: toBox(docEl.getBoundingClientRect()),
            hasNegativeMargin: false,
            isTransitioning: false,
            computedOverflowX: getComputedStyle(docEl).overflowX,
          });
        }
      }

      for (const el of visibleElements) {
        const style = getComputedStyle(el);
        const tag = el.tagName.toLowerCase();
        const isScrollAuditTarget =
          tag === "aside" ||
          tag === "section" ||
          el.getAttribute("role") === "dialog" ||
          el.classList.contains("modal-panel") ||
          ((style.overflowY === "auto" || style.overflowY === "scroll") &&
            style.overflowX !== "auto" &&
            style.overflowX !== "scroll");

        if (isScrollAuditTarget && style.overflowX !== "auto" && style.overflowX !== "scroll") {
          const diff = Math.round((el.scrollWidth - el.clientWidth) * 10) / 10;
          if (diff > tolerance) {
            violations.push({
              kind: "unexpected-horizontal-scroll",
              selector: getSelector(el),
              tag,
              textSnippet: getTextSnippet(el),
              overflowPx: diff,
              detail: `scrollWidth (${el.scrollWidth}) > clientWidth (${el.clientWidth}) with overflow-x: ${style.overflowX}`,
              rect: toBox(el.getBoundingClientRect()),
              hasNegativeMargin: hasNegativeMargin(style),
              isTransitioning: isElementTransitioning(el),
              computedOverflowX: style.overflowX,
            });
          }
        }
      }

      // 2. Rule A: Viewport & Parent/Container Containment
      for (const el of visibleElements) {
        const tag = el.tagName.toLowerCase();
        if (tag === "html" || tag === "body") continue;
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();

        if (isSealPreviewEl(el)) continue; // Handled in Rule D

        const inHorizontalScroller = hasHorizontalScrollAncestor(el);
        const floating = isFloatingOverlay(style);

        // Check viewport boundaries
        if (!inHorizontalScroller && (!floating || el.getAttribute("role") === "dialog" || el.classList.contains("modal-panel"))) {
          const leftOverflow = -rect.left;
          const rightOverflow = rect.right - viewportW;
          const maxVpOverflow = Math.max(leftOverflow, rightOverflow);
          if (maxVpOverflow > tolerance && !hasFlaggedAncestor(el)) {
            const side = leftOverflow >= rightOverflow ? "left" : "right";
            const px = Math.round(maxVpOverflow * 10) / 10;
            overflowFlaggedElements.add(el);
            violations.push({
              kind: "viewport-overflow",
              selector: getSelector(el),
              tag,
              textSnippet: getTextSnippet(el),
              overflowPx: px,
              detail: `Element ${side} edge (${side === "left" ? Math.round(rect.left) : Math.round(rect.right)}px) exceeds viewport [0, ${viewportW}px] by ${px}px`,
              rect: toBox(rect),
              hasNegativeMargin: hasNegativeMargin(style),
              isTransitioning: isElementTransitioning(el),
              computedOverflowX: style.overflowX,
              computedWhiteSpace: style.whiteSpace,
            });
          }
        }

        // Check parent & nearest structural container
        if (!floating && !inHorizontalScroller) {
          const candidates: Element[] = [];
          if (el.parentElement && el.parentElement !== document.body && el.parentElement !== document.documentElement) {
            candidates.push(el.parentElement);
          }
          const structural = el.parentElement?.closest(STRUCTURAL_CONTAINER_SELECTOR) ?? null;
          if (
            structural &&
            structural !== el &&
            structural !== el.parentElement &&
            structural !== document.body &&
            structural !== document.documentElement
          ) {
            candidates.push(structural);
          }

          let worstOverflow = 0;
          let worstContainer: Element | null = null;
          let worstContainerRect: DOMRect | null = null;

          for (const container of candidates) {
            if (!isVisibleElement(container)) continue;
            // Don't compare outside floating container when child is inside a dialog/modal
            if (isInsideFloatingOverlay(el) && !isInsideFloatingOverlay(container)) continue;
            const cStyle = getComputedStyle(container);
            if (cStyle.overflowX === "auto" || cStyle.overflowX === "scroll") continue;
            const cRect = container.getBoundingClientRect();
            const leftOut = cRect.left - rect.left;
            const rightOut = rect.right - cRect.right;
            const outPx = Math.max(leftOut, rightOut);
            if (outPx > tolerance && outPx > worstOverflow) {
              worstOverflow = outPx;
              worstContainer = container;
              worstContainerRect = cRect;
            }
          }

          if (worstContainer && worstContainerRect && !hasFlaggedAncestor(el)) {
            const px = Math.round(worstOverflow * 10) / 10;
            overflowFlaggedElements.add(el);
            violations.push({
              kind: "child-overflow-parent",
              selector: getSelector(el),
              tag,
              textSnippet: getTextSnippet(el),
              overflowPx: px,
              detail: `Element [${Math.round(rect.left)}..${Math.round(rect.right)}] exceeds ${getSelector(worstContainer)} [${Math.round(worstContainerRect.left)}..${Math.round(worstContainerRect.right)}] by ${px}px`,
              rect: toBox(rect),
              containerRect: toBox(worstContainerRect),
              containerSelector: getSelector(worstContainer),
              hasNegativeMargin: hasNegativeMargin(style),
              isTransitioning: isElementTransitioning(el),
              computedOverflowX: style.overflowX,
              computedWhiteSpace: style.whiteSpace,
            });
          }
        }
      }

      // 3. Rule C: Control Text Overflow
      const CONTROL_SELECTOR = 'button, a, [role="tab"], select, summary';
      const controls = visibleElements.filter((el) => el.matches(CONTROL_SELECTOR));
      for (const el of controls) {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        const tag = el.tagName.toLowerCase();
        const ws = style.whiteSpace;
        const isNowrap = ws === "nowrap" || ws === "pre";
        const hasEllipsis = style.textOverflow === "ellipsis";

        if (tag === "select") {
          const swDiff = Math.round((el.scrollWidth - el.clientWidth) * 10) / 10;
          if (swDiff > tolerance) {
            violations.push({
              kind: "control-text-overflow",
              selector: getSelector(el),
              tag,
              textSnippet: getTextSnippet(el),
              overflowPx: swDiff,
              detail: `<select> scrollWidth (${el.scrollWidth}) > clientWidth (${el.clientWidth}) by ${swDiff}px`,
              rect: toBox(rect),
              hasNegativeMargin: hasNegativeMargin(style),
              isTransitioning: isElementTransitioning(el),
              computedOverflowX: style.overflowX,
              computedWhiteSpace: ws,
            });
          }
          continue;
        }

        if (isNowrap && !hasEllipsis) {
          const swDiff = Math.round((el.scrollWidth - el.clientWidth) * 10) / 10;
          if (swDiff > tolerance) {
            violations.push({
              kind: "control-text-overflow",
              selector: getSelector(el),
              tag,
              textSnippet: getTextSnippet(el),
              overflowPx: swDiff,
              detail: `whitespace-${ws} without ellipsis overflows clientWidth (${el.scrollWidth} > ${el.clientWidth}) by ${swDiff}px`,
              rect: toBox(rect),
              hasNegativeMargin: hasNegativeMargin(style),
              isTransitioning: isElementTransitioning(el),
              computedOverflowX: style.overflowX,
              computedWhiteSpace: ws,
            });
            continue;
          }

          // Check Range bounding box for unwrapped text overflow even when overflow is visible
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          let textNode = walker.nextNode();
          let maxTextOverflow = 0;
          const padLeft = Number.parseFloat(style.paddingLeft || "0") + Number.parseFloat(style.borderLeftWidth || "0");
          const padRight = Number.parseFloat(style.paddingRight || "0") + Number.parseFloat(style.borderRightWidth || "0");
          const innerLeft = rect.left + padLeft;
          const innerRight = rect.right - padRight;

          while (textNode) {
            if (textNode.textContent && textNode.textContent.trim().length > 0) {
              const range = document.createRange();
              range.selectNodeContents(textNode);
              const tRect = range.getBoundingClientRect();
              if (tRect.width > 0) {
                const leftEx = innerLeft - tRect.left;
                const rightEx = tRect.right - innerRight;
                maxTextOverflow = Math.max(maxTextOverflow, leftEx, rightEx);
              }
            }
            textNode = walker.nextNode();
          }

          if (maxTextOverflow > tolerance) {
            const px = Math.round(maxTextOverflow * 10) / 10;
            violations.push({
              kind: "control-text-overflow",
              selector: getSelector(el),
              tag,
              textSnippet: getTextSnippet(el),
              overflowPx: px,
              detail: `Text range exceeds control inner box by ${px}px (white-space: ${ws}, no ellipsis)`,
              rect: toBox(rect),
              hasNegativeMargin: hasNegativeMargin(style),
              isTransitioning: isElementTransitioning(el),
              computedOverflowX: style.overflowX,
              computedWhiteSpace: ws,
            });
          }
        } else if (!hasEllipsis && (style.overflowX === "hidden" || style.overflowX === "clip")) {
          const swDiff = Math.round((el.scrollWidth - el.clientWidth) * 10) / 10;
          if (swDiff > tolerance) {
            violations.push({
              kind: "control-text-overflow",
              selector: getSelector(el),
              tag,
              textSnippet: getTextSnippet(el),
              overflowPx: swDiff,
              detail: `Control with overflow-x: ${style.overflowX} clips content (${el.scrollWidth} > ${el.clientWidth}) by ${swDiff}px`,
              rect: toBox(rect),
              hasNegativeMargin: hasNegativeMargin(style),
              isTransitioning: isElementTransitioning(el),
              computedOverflowX: style.overflowX,
              computedWhiteSpace: ws,
            });
          }
        }

        if (!hasEllipsis && (style.overflowY === "hidden" || style.overflowY === "clip")) {
          const shDiff = Math.round((el.scrollHeight - el.clientHeight) * 10) / 10;
          if (shDiff > tolerance) {
            violations.push({
              kind: "control-text-overflow",
              selector: getSelector(el),
              tag,
              textSnippet: getTextSnippet(el),
              overflowPx: shDiff,
              detail: `Control with overflow-y: ${style.overflowY} clips vertical text (${el.scrollHeight} > ${el.clientHeight}) by ${shDiff}px`,
              rect: toBox(rect),
              hasNegativeMargin: hasNegativeMargin(style),
              isTransitioning: isElementTransitioning(el),
              computedOverflowX: style.overflowX,
              computedWhiteSpace: ws,
            });
          }
        }
      }

      // 4. Rule D: Seal Preview Dedicated Check
      if (checkPreview) {
        const previews = visibleElements.filter(isSealPreviewEl);
        for (const preview of previews) {
          const tag = preview.tagName.toLowerCase();
          const rect = preview.getBoundingClientRect();
          const style = getComputedStyle(preview);
          const paper = preview.closest(".surface-paper");
          if (!paper) continue;
          const paperRect = paper.getBoundingClientRect();
          const paperStyle = getComputedStyle(paper);

          if (tag === "canvas") {
            const canvas = preview as HTMLCanvasElement;
            if (canvas.width === 0 || canvas.height === 0) {
              violations.push({
                kind: "seal-preview-overflow",
                selector: getSelector(preview),
                tag,
                textSnippet: "SealCanvas (empty buffer)",
                overflowPx: 1,
                detail: `Canvas backing buffer is ${canvas.width}x${canvas.height}`,
                rect: toBox(rect),
                containerRect: toBox(paperRect),
                containerSelector: getSelector(paper),
                hasNegativeMargin: false,
                isTransitioning: isElementTransitioning(preview),
              });
              continue;
            }

            // Check aspect ratio preservation on the main editor canvas
            if (preview.closest("section")) {
              const bufRatio = canvas.width / canvas.height;
              const domRatio = rect.width / rect.height;
              const relDiff = Math.abs(bufRatio - domRatio) / Math.max(0.001, bufRatio);
              if (relDiff > 0.05) {
                const pxDiff = Math.round(Math.abs(rect.width - rect.height * bufRatio) * 10) / 10;
                violations.push({
                  kind: "seal-preview-overflow",
                  selector: getSelector(preview),
                  tag,
                  textSnippet: "SealCanvas aspect mismatch",
                  overflowPx: Math.max(1, pxDiff),
                  detail: `Rendered aspect ratio (${domRatio.toFixed(3)}) diverges from canvas buffer (${bufRatio.toFixed(3)})`,
                  rect: toBox(rect),
                  containerRect: toBox(paperRect),
                  containerSelector: getSelector(paper),
                  hasNegativeMargin: false,
                  isTransitioning: isElementTransitioning(preview),
                });
              }
            }
          }

          // Safe box inside .surface-paper (inside borders)
          const bTop = Number.parseFloat(paperStyle.borderTopWidth || "0");
          const bRight = Number.parseFloat(paperStyle.borderRightWidth || "0");
          const bBottom = Number.parseFloat(paperStyle.borderBottomWidth || "0");
          const bLeft = Number.parseFloat(paperStyle.borderLeftWidth || "0");
          const safeLeft = paperRect.left + bLeft;
          const safeRight = paperRect.right - bRight;
          const safeTop = paperRect.top + bTop;
          const safeBottom = paperRect.bottom - bBottom;

          const overflowSafe = Math.max(
            safeLeft - rect.left,
            rect.right - safeRight,
            safeTop - rect.top,
            rect.bottom - safeBottom,
          );
          if (overflowSafe > tolerance) {
            const px = Math.round(overflowSafe * 10) / 10;
            violations.push({
              kind: "seal-preview-overflow",
              selector: getSelector(preview),
              tag,
              textSnippet: "Seal preview exceeds paper safe frame",
              overflowPx: px,
              detail: `Preview [${Math.round(rect.left)},${Math.round(rect.top)}..${Math.round(rect.right)},${Math.round(rect.bottom)}] exceeds .surface-paper safe box by ${px}px`,
              rect: toBox(rect),
              containerRect: toBox(paperRect),
              containerSelector: getSelector(paper),
              hasNegativeMargin: hasNegativeMargin(style),
              isTransitioning: isElementTransitioning(preview),
            });
          }

          // Walk ancestors for overflow: hidden / clip clipping + viewport clipping
          const isFixedAncestor = (() => {
            let cur: Element | null = preview;
            while (cur && cur !== document.body) {
              if (getComputedStyle(cur).position === "fixed") return true;
              cur = cur.parentElement;
            }
            return false;
          })();
          const checkVerticalViewport = window.scrollY <= 1 || isFixedAncestor;

          let clipPx = Math.max(
            -rect.left,
            rect.right - viewportW,
            checkVerticalViewport ? -rect.top : 0,
            checkVerticalViewport ? rect.bottom - viewportH : 0,
          );
          let clipContainer: Element | null = null;
          let anc: Element | null = preview.parentElement;
          while (anc && anc !== document.body && anc !== document.documentElement) {
            const aStyle = getComputedStyle(anc);
            const clipX = aStyle.overflowX === "hidden" || aStyle.overflowX === "clip";
            const clipY = aStyle.overflowY === "hidden" || aStyle.overflowY === "clip";
            if (clipX || clipY) {
              const aRect = anc.getBoundingClientRect();
              const edgeClip = Math.max(
                clipX ? aRect.left - rect.left : 0,
                clipX ? rect.right - aRect.right : 0,
                clipY ? aRect.top - rect.top : 0,
                clipY ? rect.bottom - aRect.bottom : 0,
              );
              if (edgeClip > clipPx) {
                clipPx = edgeClip;
                clipContainer = anc;
              }
            }
            anc = anc.parentElement;
          }

          if (clipPx > tolerance) {
            const px = Math.round(clipPx * 10) / 10;
            violations.push({
              kind: "seal-preview-clip",
              selector: getSelector(preview),
              tag,
              textSnippet: "Seal preview edge clipped",
              overflowPx: px,
              detail: clipContainer
                ? `Preview clipped by ancestor ${getSelector(clipContainer)} (${px}px)`
                : `Preview clipped by viewport (${px}px)`,
              rect: toBox(rect),
              containerRect: clipContainer ? toBox(clipContainer.getBoundingClientRect()) : undefined,
              containerSelector: clipContainer ? getSelector(clipContainer) : "viewport",
              hasNegativeMargin: false,
              isTransitioning: isElementTransitioning(preview),
            });
          }
        }
      }

      return violations;
    },
    {
      tolerance: tolerancePx,
      checkPreview: checkSealPreview,
      skipRootScroll: skipRootScrollCheck,
    },
  );

  return rawViolations.map((v, index) => ({
    ...v,
    id: `V${index + 1}`,
  }));
}

export async function scrollViolationIntoView(
  page: Page,
  violation: LayoutViolation,
): Promise<void> {
  await page.evaluate((selector) => {
    if (selector === "html" || selector === "body") return;
    const el = document.querySelector(selector);
    if (el instanceof HTMLElement || el instanceof SVGElement) {
      el.scrollIntoView({ block: "center", inline: "nearest" });
    }
  }, violation.selector);
  await page.waitForTimeout(60);
}

export async function annotateViolations(
  page: Page,
  violations: LayoutViolation[],
): Promise<void> {
  if (violations.length === 0) return;
  await ensureBrowserHelpers(page);

  // Scroll first violation into view if it lives inside a scrollable sidebar/container
  await scrollViolationIntoView(page, violations[0]);

  await page.evaluate((items) => {
    const existing = document.getElementById("__layout_audit_overlay__");
    if (existing) existing.remove();

    const overlay = document.createElement("div");
    overlay.id = "__layout_audit_overlay__";
    overlay.style.position = "absolute";
    overlay.style.top = "0";
    overlay.style.left = "0";
    overlay.style.width = "0";
    overlay.style.height = "0";
    overlay.style.pointerEvents = "none";
    overlay.style.zIndex = "2147483647";

    const docW = Math.max(document.documentElement.clientWidth, window.innerWidth);
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;

    items.forEach((v) => {
      // Re-query current rect in case scrolling shifted viewport coordinates
      let box = v.rect;
      if (v.selector !== "html" && v.selector !== "body") {
        const el = document.querySelector(v.selector);
        if (el) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) {
            box = {
              left: r.left,
              top: r.top,
              right: r.right,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
            };
          }
        }
      }

      const frame = document.createElement("div");
      frame.style.position = "absolute";
      frame.style.left = `${box.left + scrollX}px`;
      frame.style.top = `${box.top + scrollY}px`;
      frame.style.width = `${Math.max(4, box.width)}px`;
      frame.style.height = `${Math.max(4, box.height)}px`;
      frame.style.outline = "2px solid #dc2626";
      frame.style.outlineOffset = "-1px";
      frame.style.background = "rgba(220, 38, 38, 0.08)";
      frame.style.boxSizing = "border-box";
      overlay.appendChild(frame);

      const badge = document.createElement("div");
      badge.textContent = `${v.id} +${Math.round(v.overflowPx)}px`;
      badge.style.position = "absolute";
      const badgeTop = Math.max(2, box.top + scrollY - 18);
      const badgeLeft = Math.min(
        Math.max(2, box.left + scrollX),
        Math.max(2, docW + scrollX - 88),
      );
      badge.style.left = `${badgeLeft}px`;
      badge.style.top = `${badgeTop}px`;
      badge.style.background = "#dc2626";
      badge.style.color = "#ffffff";
      badge.style.fontFamily = "ui-monospace, SFMono-Regular, Menlo, monospace";
      badge.style.fontSize = "11px";
      badge.style.fontWeight = "700";
      badge.style.lineHeight = "1";
      badge.style.padding = "3px 5px";
      badge.style.borderRadius = "3px";
      badge.style.whiteSpace = "nowrap";
      badge.style.boxShadow = "0 1px 3px rgba(0,0,0,0.35)";
      overlay.appendChild(badge);
    });

    document.body.appendChild(overlay);
  }, violations);
}

export async function clearAnnotations(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.getElementById("__layout_audit_overlay__")?.remove();
  });
}

export function isCandidateNoise(v: LayoutViolation): boolean {
  return v.isTransitioning || v.hasNegativeMargin;
}

export function writeAuditReports(
  outputDir: string,
  results: ScenarioAuditResult[],
  meta: LayoutAuditReportMeta,
): { jsonPath: string; mdPath: string } {
  fs.mkdirSync(outputDir, { recursive: true });
  const jsonPath = path.join(outputDir, "report.json");
  const mdPath = path.join(outputDir, "report.md");

  const payload = {
    meta,
    results,
  };
  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2), "utf8");

  const byRule = new Map<LayoutViolationKind, number>();
  const byLocale = new Map<string, number>();
  const byViewport = new Map<string, number>();

  const realItems: Array<{ scenario: ScenarioAuditResult; violation: LayoutViolation }> = [];
  const noiseItems: Array<{ scenario: ScenarioAuditResult; violation: LayoutViolation }> = [];

  for (const res of results) {
    for (const v of res.violations) {
      byRule.set(v.kind, (byRule.get(v.kind) ?? 0) + 1);
      byLocale.set(res.locale, (byLocale.get(res.locale) ?? 0) + 1);
      byViewport.set(res.viewport.name, (byViewport.get(res.viewport.name) ?? 0) + 1);
      if (isCandidateNoise(v)) {
        noiseItems.push({ scenario: res, violation: v });
      } else {
        realItems.push({ scenario: res, violation: v });
      }
    }
  }

  const lines: string[] = [];
  lines.push("# Playwright UI Layout Audit Report");
  lines.push("");
  lines.push(`- Generated: \`${meta.generatedAt}\``);
  lines.push(`- Base URL: \`${meta.baseUrl}\``);
  lines.push(`- Mode: \`${meta.reportOnly ? "REPORT_ONLY" : "STRICT"}\``);
  lines.push(`- Subpixel Tolerance: \`${meta.tolerancePx}px\``);
  lines.push(`- Duration: \`${(meta.durationMs / 1000).toFixed(1)}s\``);
  lines.push("");
  lines.push("## Summary");
  lines.push("");
  lines.push("| Metric | Count |");
  lines.push("| --- | ---: |");
  lines.push(`| Total Scenarios | ${meta.totalScenarios} |`);
  lines.push(`| Passed Scenarios | ${meta.totalScenarios - meta.failedScenarios} |`);
  lines.push(`| Failed Scenarios | ${meta.failedScenarios} |`);
  lines.push(`| Total Violations | ${meta.totalViolations} |`);
  lines.push(`| Real Layout Overflows | ${realItems.length} |`);
  lines.push(`| Animation / Negative-Margin Candidates | ${noiseItems.length} |`);
  lines.push("");

  if (byRule.size > 0) {
    lines.push("### Breakdown by Rule");
    lines.push("");
    lines.push("| Rule | Violations |");
    lines.push("| --- | ---: |");
    for (const [rule, count] of byRule.entries()) {
      lines.push(`| \`${rule}\` | ${count} |`);
    }
    lines.push("");
  }

  if (byLocale.size > 0) {
    lines.push("### Breakdown by Locale");
    lines.push("");
    lines.push("| Locale | Violations |");
    lines.push("| --- | ---: |");
    for (const [loc, count] of byLocale.entries()) {
      lines.push(`| \`${loc}\` | ${count} |`);
    }
    lines.push("");
  }

  if (byViewport.size > 0) {
    lines.push("### Breakdown by Viewport");
    lines.push("");
    lines.push("| Viewport | Violations |");
    lines.push("| --- | ---: |");
    for (const [vp, count] of byViewport.entries()) {
      lines.push(`| \`${vp}\` | ${count} |`);
    }
    lines.push("");
  }

  lines.push("## Classification: Real Layout Overflows");
  lines.push("");
  if (realItems.length === 0) {
    lines.push("None detected.");
  } else {
    lines.push("| Scenario | Locale | Viewport | Rule | ID | Overflow | Selector | Text | Detail |");
    lines.push("| --- | --- | --- | --- | --- | ---: | --- | --- | --- |");
    for (const { scenario, violation } of realItems) {
      const safeText = violation.textSnippet.replace(/\|/g, "\\|");
      const safeDetail = violation.detail.replace(/\|/g, "\\|");
      lines.push(
        `| ${scenario.scenarioId} | ${scenario.locale} | ${scenario.viewport.name} | \`${violation.kind}\` | ${violation.id} | +${violation.overflowPx}px | \`${violation.selector}\` | ${safeText} | ${safeDetail} |`,
      );
    }
  }
  lines.push("");

  lines.push("## Classification: Animation Unstable / Negative-Margin Candidates");
  lines.push("");
  if (noiseItems.length === 0) {
    lines.push("None detected.");
  } else {
    lines.push("| Scenario | Locale | Viewport | Rule | Flags | Overflow | Selector | Detail |");
    lines.push("| --- | --- | --- | --- | --- | ---: | --- | --- |");
    for (const { scenario, violation } of noiseItems) {
      const flags = [
        violation.isTransitioning ? "transitioning" : "",
        violation.hasNegativeMargin ? "negative-margin" : "",
      ]
        .filter(Boolean)
        .join(", ");
      const safeDetail = violation.detail.replace(/\|/g, "\\|");
      lines.push(
        `| ${scenario.scenarioId} | ${scenario.locale} | ${scenario.viewport.name} | \`${violation.kind}\` | ${flags} | +${violation.overflowPx}px | \`${violation.selector}\` | ${safeDetail} |`,
      );
    }
  }
  lines.push("");

  const failedScenarios = results.filter((r) => r.violations.length > 0);
  if (failedScenarios.length > 0) {
    lines.push("## Scenario Details & Screenshots");
    lines.push("");
    for (const scenario of failedScenarios) {
      lines.push(`### ${scenario.scenarioId} (${scenario.locale} · ${scenario.viewport.name})`);
      lines.push("");
      lines.push(`- Route: \`${scenario.route}\``);
      lines.push(`- State: ${scenario.state}`);
      if (scenario.screenshotPath) {
        const rel = path.relative(outputDir, scenario.screenshotPath);
        lines.push(`- Screenshot: [${rel}](${rel})`);
      }
      lines.push("");
      for (const v of scenario.violations) {
        lines.push(
          `- **${v.id}** \`${v.kind}\` (+${v.overflowPx}px) \`${v.selector}\` — ${v.detail}${v.textSnippet ? ` (text: "${v.textSnippet}")` : ""}`,
        );
      }
      lines.push("");
    }
  }

  fs.writeFileSync(mdPath, lines.join("\n"), "utf8");
  return { jsonPath, mdPath };
}
