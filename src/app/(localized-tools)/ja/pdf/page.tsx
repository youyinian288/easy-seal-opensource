import type { Metadata } from "next";
import { LocaleLoaderJa } from "@/components/shared/locale-loaders/LocaleLoaderJa";
import { PdfToolLanding } from "@/components/tool-pages/PdfToolLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("pdf", "ja");

export default function JaPdfToolPage() {
  return (
    <>
      <LocaleLoaderJa />
      <PdfToolLanding locale="ja" withChrome />
    </>
  );
}
