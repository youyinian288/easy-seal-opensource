import { LocaleLoaderZhCN } from "@/components/shared/locale-loaders/LocaleLoaderZhCN";
import { SealEditorLanding } from "@/components/tool-pages/SealEditorLanding";

export default function SealEditorPage() {
  return (
    <>
      <LocaleLoaderZhCN />
      <SealEditorLanding locale="zh-CN" />
    </>
  );
}
