"use client";

import { useCallback, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  getRouteLocale,
  homePathForLocale,
  pdfPathForLocale,
  pdfSignerPathForLocale,
  sealEditorPathForLocale,
  sealsPathForLocale,
  settingsPathForLocale,
  stampRemoverPathForLocale,
  templatesPathForLocale,
} from "@/lib/locale-paths";
import {
  buildEditorReturnUrl,
  cleanPathname,
  markPendingBackNavigation,
  markPendingReplaceNavigation,
  normalizeInternalUrl,
  resolveSmartBackTarget,
  type SmartBackResolution,
} from "@/lib/navigation";
import { useSettingStore, type LanguageCode } from "@/store/useSettingStore";

export type NavigationActionKind = "push" | "replace" | "back";

export interface PendingNavigation {
  kind: NavigationActionKind;
  href: string;
  isBack?: boolean;
}

export interface NavigateOptions {
  replace?: boolean;
  bypassGuard?: boolean;
}

export interface UseAppNavigationOptions {
  locale?: LanguageCode;
  /**
   * Optional guard invoked before leaving the current page.
   * Return `false` to pause navigation (e.g. open an unsaved-changes modal)
   * and later resume via `executeNavigation(pending)`.
   */
  onBeforeNavigate?: (pending: PendingNavigation) => boolean;
}

export function useAppNavigation(options?: UseAppNavigationOptions) {
  const router = useRouter();
  const pathname = usePathname();
  const storeLanguage = useSettingStore((state) => state.language);
  const routeLocale = getRouteLocale(pathname);
  const locale: LanguageCode = options?.locale ?? routeLocale ?? storeLanguage;

  const onBeforeNavigateRef = useRef(options?.onBeforeNavigate);
  onBeforeNavigateRef.current = options?.onBeforeNavigate;

  const lockRef = useRef(false);
  const lockTimerRef = useRef<number | null>(null);

  useEffect(() => {
    lockRef.current = false;
    if (lockTimerRef.current !== null) {
      window.clearTimeout(lockTimerRef.current);
      lockTimerRef.current = null;
    }
  }, [pathname]);

  useEffect(() => {
    return () => {
      if (lockTimerRef.current !== null) {
        window.clearTimeout(lockTimerRef.current);
        lockTimerRef.current = null;
      }
    };
  }, []);

  const acquireNavigationLock = useCallback(() => {
    if (lockRef.current) return false;
    lockRef.current = true;
    if (typeof window !== "undefined") {
      if (lockTimerRef.current !== null) {
        window.clearTimeout(lockTimerRef.current);
      }
      lockTimerRef.current = window.setTimeout(() => {
        lockRef.current = false;
        lockTimerRef.current = null;
      }, 450);
    }
    return true;
  }, []);

  const executeNavigation = useCallback(
    (pending: PendingNavigation) => {
      const currentSearch =
        typeof window !== "undefined" ? window.location.search : "";
      const currentUrl = normalizeInternalUrl(
        `${cleanPathname(pathname)}${currentSearch}`,
      );
      if (
        pending.kind !== "back" &&
        normalizeInternalUrl(pending.href) === currentUrl
      ) {
        return;
      }
      if (!acquireNavigationLock()) return;

      if (pending.isBack || pending.kind === "back") {
        markPendingBackNavigation();
      }
      if (pending.kind === "back") {
        router.back();
        return;
      }
      if (pending.kind === "replace") {
        markPendingReplaceNavigation();
        router.replace(pending.href);
        return;
      }
      router.push(pending.href);
    },
    [acquireNavigationLock, pathname, router],
  );

  const dispatchNavigation = useCallback(
    (pending: PendingNavigation, navOptions?: { bypassGuard?: boolean }) => {
      if (!navOptions?.bypassGuard && onBeforeNavigateRef.current) {
        const allow = onBeforeNavigateRef.current(pending);
        if (!allow) return;
      }
      executeNavigation(pending);
    },
    [executeNavigation],
  );

  const navigateWithGuard = useCallback(
    (
      target: string | PendingNavigation,
      navOptions?: NavigateOptions,
    ) => {
      const pending: PendingNavigation =
        typeof target === "string"
          ? { kind: navOptions?.replace ? "replace" : "push", href: target }
          : target;
      dispatchNavigation(pending, navOptions);
    },
    [dispatchNavigation],
  );

  const getBackTarget = useCallback(
    (overrideFallback?: string): SmartBackResolution => {
      const search = typeof window !== "undefined" ? window.location.search : "";
      const currentPath = cleanPathname(pathname);
      const currentUrl = `${currentPath}${search}`;
      const params = new URLSearchParams(search);
      return resolveSmartBackTarget({
        currentUrl,
        currentPathname: currentPath,
        returnToParam: params.get("returnTo"),
        locale,
        fallbackPath: overrideFallback,
      });
    },
    [locale, pathname],
  );

  const goHome = useCallback(
    (navOptions?: NavigateOptions) => {
      dispatchNavigation(
        { kind: navOptions?.replace ? "replace" : "push", href: homePathForLocale(locale) },
        navOptions,
      );
    },
    [dispatchNavigation, locale],
  );

  const goBack = useCallback(
    (backOptions?: { fallback?: string; bypassGuard?: boolean }) => {
      const resolution = getBackTarget(backOptions?.fallback);
      const pending: PendingNavigation = resolution.canUseNativeBack
        ? { kind: "back", href: resolution.target, isBack: true }
        : { kind: "replace", href: resolution.target, isBack: true };
      dispatchNavigation(pending, backOptions);
    },
    [dispatchNavigation, getBackTarget],
  );

  const goToSeals = useCallback(
    (navOptions?: NavigateOptions) => {
      dispatchNavigation(
        { kind: navOptions?.replace ? "replace" : "push", href: sealsPathForLocale(locale) },
        navOptions,
      );
    },
    [dispatchNavigation, locale],
  );

  const goToEditor = useCallback(
    (
      params?: {
        id?: number | "new";
        template?: number | string;
        preset?: string;
        mode?: string;
        returnTo?: string | null;
      },
      navOptions?: NavigateOptions,
    ) => {
      const search = typeof window !== "undefined" ? window.location.search : "";
      const resolvedReturnTo =
        params && "returnTo" in params
          ? params.returnTo
          : buildEditorReturnUrl(pathname, search);
      const href = sealEditorPathForLocale(locale, {
        ...params,
        returnTo: resolvedReturnTo,
      });
      dispatchNavigation(
        { kind: navOptions?.replace ? "replace" : "push", href },
        navOptions,
      );
    },
    [dispatchNavigation, locale, pathname],
  );

  const goToTemplates = useCallback(
    (slug?: string, navOptions?: NavigateOptions) => {
      dispatchNavigation(
        {
          kind: navOptions?.replace ? "replace" : "push",
          href: templatesPathForLocale(locale, slug),
        },
        navOptions,
      );
    },
    [dispatchNavigation, locale],
  );

  const goToPdf = useCallback(
    (navOptions?: NavigateOptions) => {
      dispatchNavigation(
        { kind: navOptions?.replace ? "replace" : "push", href: pdfPathForLocale(locale) },
        navOptions,
      );
    },
    [dispatchNavigation, locale],
  );

  const goToPdfSigner = useCallback(
    (
      id: number | string,
      params?: { returnTo?: string | null },
      navOptions?: NavigateOptions,
    ) => {
      const search = typeof window !== "undefined" ? window.location.search : "";
      const resolvedReturnTo =
        params && "returnTo" in params
          ? params.returnTo
          : buildEditorReturnUrl(pathname, search);
      const href = pdfSignerPathForLocale(locale, {
        id,
        returnTo: resolvedReturnTo,
      });
      dispatchNavigation(
        { kind: navOptions?.replace ? "replace" : "push", href },
        navOptions,
      );
    },
    [dispatchNavigation, locale, pathname],
  );

  const goToSettings = useCallback(
    (navOptions?: NavigateOptions) => {
      dispatchNavigation(
        { kind: navOptions?.replace ? "replace" : "push", href: settingsPathForLocale(locale) },
        navOptions,
      );
    },
    [dispatchNavigation, locale],
  );

  const goToStampRemover = useCallback(
    (navOptions?: NavigateOptions) => {
      dispatchNavigation(
        {
          kind: navOptions?.replace ? "replace" : "push",
          href: stampRemoverPathForLocale(locale),
        },
        navOptions,
      );
    },
    [dispatchNavigation, locale],
  );

  return {
    locale,
    homeHref: homePathForLocale(locale),
    getBackTarget,
    executeNavigation,
    navigateWithGuard,
    goHome,
    goBack,
    goToSeals,
    goToEditor,
    goToTemplates,
    goToPdf,
    goToPdfSigner,
    goToSettings,
    goToStampRemover,
  };
}
