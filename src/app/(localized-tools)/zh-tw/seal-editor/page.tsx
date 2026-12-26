import type { Metadata } from "next";
import { LocaleLoaderZhTW } from "@/components/shared/locale-loaders/LocaleLoaderZhTW";
import { SealEditorLanding } from "@/components/tool-pages/SealEditorLanding";
import { createToolPageMetadata } from "@/lib/tool-pages";

export const metadata: Metadata = createToolPageMetadata("seal-editor", "zh-TW");

export default function ZhTwSealEditorPage() {
  return (
    <>
      <LocaleLoaderZhTW />
      <SealEditorLanding locale="zh-TW" />
    </>
  );
}
