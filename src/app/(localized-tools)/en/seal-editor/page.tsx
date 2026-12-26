import type { Metadata } from "next";
import { LocaleLoaderEn } from "@/components/shared/locale-loaders/LocaleLoaderEn";
import { SealEditorLanding } from "@/components/tool-pages/SealEditorLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("seal-editor", "en");

export default function EnSealEditorPage() {
  return (
    <>
      <LocaleLoaderEn />
      <SealEditorLanding locale="en" />
    </>
  );
}
