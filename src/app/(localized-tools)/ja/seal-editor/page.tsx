import type { Metadata } from "next";
import { LocaleLoaderJa } from "@/components/shared/locale-loaders/LocaleLoaderJa";
import { SealEditorLanding } from "@/components/tool-pages/SealEditorLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("seal-editor", "ja");

export default function JaSealEditorPage() {
  return (
    <>
      <LocaleLoaderJa />
      <SealEditorLanding locale="ja" />
    </>
  );
}
