import type { Metadata } from "next";
import { LocaleLoaderZhTW } from "@/components/shared/locale-loaders/LocaleLoaderZhTW";
import { PdfToolLanding } from "@/components/tool-pages/PdfToolLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("pdf", "zh-TW");

export default function ZhTwPdfToolPage() {
  return (
    <>
      <LocaleLoaderZhTW />
      <PdfToolLanding locale="zh-TW" withChrome />
    </>
  );
}
