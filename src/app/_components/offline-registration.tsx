"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import {
  attemptAutoReloadForStaleAsset,
  isStaleAssetError,
  isStaticAssetLoadTarget,
} from "@/lib/client-recovery";
import { useSettingStore } from "@/store/useSettingStore";

const AUTOMATED_UA_RE =
  /HeadlessChrome|PhantomJS|Playwright|Puppeteer|Selenium|Lighthouse|PTST|Googlebot|Bingbot|Baiduspider|YandexBot|DuckDuckBot|Applebot|AhrefsBot|SemrushBot|Bytespider|GPTBot|ClaudeBot|CCBot/i;

const APP_ROUTE_RE =
  /^(?:\/(?:zh-tw|ja|ko|en|de|fr))?\/(?:seals|seal-editor|pdf|pdf-signer|settings|stamp-background-remover)(?:\/|$)/i;

const PDF_ROUTE_RE =
  /^(?:\/(?:zh-tw|ja|ko|en|de|fr))?\/(?:pdf|pdf-signer)(?:\/|$)/i;

function isAppRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return APP_ROUTE_RE.test(pathname);
}

function isPdfRoute(pathname: string | null): boolean {
  if (!pathname) return false;
  return PDF_ROUTE_RE.test(pathname);
}

function shouldSkipServiceWorker(): boolean {
  if (typeof navigator === "undefined") return true;
  if (navigator.webdriver) return true;
  if (AUTOMATED_UA_RE.test(navigator.userAgent)) return true;
  const conn = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  if (conn?.saveData) return true;
  return false;
}

export function OfflineRegistration() {
  const language = useSettingStore((state) => state.language);
  const pathname = usePathname();
  const shouldRegister = isAppRoute(pathname);
  const shouldWarmPdf = isPdfRoute(pathname);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      return;
    }

    const onError = (event: Event) => {
      const errEvent = event as ErrorEvent;
      if (
        isStaticAssetLoadTarget(event.target) ||
        isStaleAssetError(errEvent.error ?? errEvent.message)
      ) {
        void attemptAutoReloadForStaleAsset();
      }
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      if (isStaleAssetError(event.reason)) {
        void attemptAutoReloadForStaleAsset();
      }
    };

    window.addEventListener("error", onError, true);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError, true);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !shouldRegister ||
      !("serviceWorker" in navigator) ||
      shouldSkipServiceWorker()
    ) {
      return;
    }

    const register = () => {
      void navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((registration) => {
          void registration.update().catch(() => {});
        })
        .catch((error: unknown) =>
          console.warn("Easy Seal offline setup failed.", error),
        );
    };

    const win = window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout: number },
      ) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    let idleId: number | undefined;
    let timerId: number | undefined;

    const schedule = () => {
      if (typeof win.requestIdleCallback === "function") {
        idleId = win.requestIdleCallback(register, { timeout: 3000 });
      } else {
        timerId = window.setTimeout(register, 1500);
      }
    };

    if (document.readyState === "complete") {
      schedule();
    } else {
      window.addEventListener("load", schedule, { once: true });
    }

    return () => {
      window.removeEventListener("load", schedule);
      if (idleId !== undefined && typeof win.cancelIdleCallback === "function") {
        win.cancelIdleCallback(idleId);
      }
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, [shouldRegister]);

  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !shouldRegister ||
      !("serviceWorker" in navigator) ||
      shouldSkipServiceWorker()
    ) {
      return;
    }
    void navigator.serviceWorker.ready
      .then((registration) => {
        registration.active?.postMessage({
          type: "WARM_LOCALE",
          locale: language,
        });
      })
      .catch(() => {});
  }, [language, shouldRegister]);

  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !shouldWarmPdf ||
      !("serviceWorker" in navigator) ||
      shouldSkipServiceWorker()
    ) {
      return;
    }
    void navigator.serviceWorker.ready
      .then((registration) => {
        registration.active?.postMessage({ type: "WARM_PDF" });
      })
      .catch(() => {});
  }, [shouldWarmPdf]);

  return null;
}
