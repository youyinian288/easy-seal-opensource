import type { Metadata } from "next";
import { LocaleLoaderDe } from "@/components/shared/locale-loaders/LocaleLoaderDe";
import { PdfToolLanding } from "@/components/tool-pages/PdfToolLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("pdf", "de");

export default function DePdfToolPage() {
  return (
    <>
      <LocaleLoaderDe />
      <PdfToolLanding locale="de" withChrome />
    </>
  );
}
