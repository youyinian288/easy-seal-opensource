import type { Metadata } from "next";
import { LocaleLoaderFr } from "@/components/shared/locale-loaders/LocaleLoaderFr";
import { SealEditorLanding } from "@/components/tool-pages/SealEditorLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("seal-editor", "fr");

export default function FrSealEditorPage() {
  return (
    <>
      <LocaleLoaderFr />
      <SealEditorLanding locale="fr" />
    </>
  );
}
