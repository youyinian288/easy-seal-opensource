"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { getRouteLocale } from "@/lib/locale-paths";
import { getChromeTranslation } from "@/lib/chrome-translations";
import { recordNavigationEntry } from "@/lib/navigation";
import { isLocaleLoaded, loadLocaleDictionary } from "@/lib/translations";
import {
  normalizeSupportedLanguage,
  useSettingStore,
} from "@/store/useSettingStore";

const SHARED_ROUTE_TITLE_KEYS: Record<string, string> = {
  "/seals": "seals.title",
  "/settings": "settings.title",
  "/about": "about.title",
  "/feedback": "feedback.title",
  "/privacy": "legal.privacyTitle",
  "/terms": "legal.termsTitle",
  "/pdf-signer": "pdfSigner.title",
};

function NavigationTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchString = searchParams.toString();
  const popstateRef = useRef(false);

  useEffect(() => {
    const onPopstate = () => {
      popstateRef.current = true;
    };
    window.addEventListener("popstate", onPopstate);
    return () => window.removeEventListener("popstate", onPopstate);
  }, []);

  useEffect(() => {
    const cleanPath = !pathname || pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
    const fullUrl = searchString ? `${cleanPath}?${searchString}` : cleanPath;
    const isPopstate = popstateRef.current;
    popstateRef.current = false;
    recordNavigationEntry(fullUrl, { isPopstate });
  }, [pathname, searchString]);

  return null;
}

interface ThemeProviderProps {
  children: React.ReactNode;
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const pathname = usePathname();
  const language = useSettingStore((state) => state.language);
  const setLanguage = useSettingStore((state) => state.setLanguage);

  // Apply `?lang=...` query param on initial load and SPA navigation.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const langParam = normalizeSupportedLanguage(params.get("lang"));
    if (langParam) {
      setLanguage(langParam);
    }
  }, [pathname, setLanguage]);

  // Keep <html lang> aligned with the route's canonical locale (respecting an
  // explicit `?lang=` query param on shared client routes before falling back to
  // the persisted UI language), preload the active locale dictionary to prevent
  // flash on SPA navigation, and update shared titles.
  useEffect(() => {
    const cleanPath = !pathname || pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
    const routeLocale = getRouteLocale(cleanPath);
    const params = new URLSearchParams(window.location.search);
    const langParam = normalizeSupportedLanguage(params.get("lang"));
    const activeLocale = routeLocale ?? langParam ?? language;
    document.documentElement.lang = activeLocale;
    if (!isLocaleLoaded(activeLocale)) {
      void loadLocaleDictionary(activeLocale);
    }
    const titleKey = SHARED_ROUTE_TITLE_KEYS[cleanPath];
    if (titleKey) {
      document.title = `${getChromeTranslation(titleKey, activeLocale)} | Easy Seal`;
    }
  }, [pathname, language]);

  return (
    <>
      <Suspense fallback={null}>
        <NavigationTracker />
      </Suspense>
      {children}
    </>
  );
}
