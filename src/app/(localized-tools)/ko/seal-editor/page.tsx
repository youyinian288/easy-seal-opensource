import type { Metadata } from "next";
import { LocaleLoaderKo } from "@/components/shared/locale-loaders/LocaleLoaderKo";
import { SealEditorLanding } from "@/components/tool-pages/SealEditorLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("seal-editor", "ko");

export default function KoSealEditorPage() {
  return (
    <>
      <LocaleLoaderKo />
      <SealEditorLanding locale="ko" />
    </>
  );
}
