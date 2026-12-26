import type { Metadata } from "next";
import { LocaleLoaderEn } from "@/components/shared/locale-loaders/LocaleLoaderEn";
import { PdfToolLanding } from "@/components/tool-pages/PdfToolLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("pdf", "en");

export default function EnPdfToolPage() {
  return (
    <>
      <LocaleLoaderEn />
      <PdfToolLanding locale="en" withChrome />
    </>
  );
}
