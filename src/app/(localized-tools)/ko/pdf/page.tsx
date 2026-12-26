import type { Metadata } from "next";
import { LocaleLoaderKo } from "@/components/shared/locale-loaders/LocaleLoaderKo";
import { PdfToolLanding } from "@/components/tool-pages/PdfToolLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("pdf", "ko");

export default function KoPdfToolPage() {
  return (
    <>
      <LocaleLoaderKo />
      <PdfToolLanding locale="ko" withChrome />
    </>
  );
}
