import type { Metadata } from "next";
import { LocaleLoaderDe } from "@/components/shared/locale-loaders/LocaleLoaderDe";
import { SealEditorLanding } from "@/components/tool-pages/SealEditorLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("seal-editor", "de");

export default function DeSealEditorPage() {
  return (
    <>
      <LocaleLoaderDe />
      <SealEditorLanding locale="de" />
    </>
  );
}
