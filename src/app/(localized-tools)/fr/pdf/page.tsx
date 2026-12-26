import type { Metadata } from "next";
import { LocaleLoaderFr } from "@/components/shared/locale-loaders/LocaleLoaderFr";
import { PdfToolLanding } from "@/components/tool-pages/PdfToolLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("pdf", "fr");

export default function FrPdfToolPage() {
  return (
    <>
      <LocaleLoaderFr />
      <PdfToolLanding locale="fr" withChrome />
    </>
  );
}
