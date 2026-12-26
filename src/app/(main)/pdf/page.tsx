import { LocaleLoaderZhCN } from "@/components/shared/locale-loaders/LocaleLoaderZhCN";
import { PdfToolLanding } from "@/components/tool-pages/PdfToolLanding";

export default function PdfListPage() {
  return (
    <>
      <LocaleLoaderZhCN />
      <PdfToolLanding locale="zh-CN" />
    </>
  );
}
