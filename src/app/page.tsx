import type { Metadata } from "next";
import { Suspense } from "react";
import { createLocalizedHomeMetadata } from "@/lib/i18n-seo";
import { LocalizedHomePage } from "@/components/home/LocalizedHomePage";
import { LegacyLangRedirect } from "@/components/shared/LegacyLangRedirect";
import { LocaleSuggestionBanner } from "@/components/shared/LocaleSuggestionBanner";

export const metadata: Metadata = createLocalizedHomeMetadata("zh-CN");

export default function HomePage() {
  return (
    <>
      <Suspense fallback={null}>
        <LegacyLangRedirect kind="home" />
      </Suspense>
      <LocaleSuggestionBanner />
      <LocalizedHomePage locale="zh-CN" />
    </>
  );
}
