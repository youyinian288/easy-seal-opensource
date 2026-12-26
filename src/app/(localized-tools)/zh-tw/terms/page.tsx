import type { Metadata } from "next";
import { LocalizedLegalPage } from "@/components/shared/LocalizedLegalPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "使用條款",
  description:
    "Easy Seal 使用條款與合法授權聲明：本工具僅供設計排版、個人落款與經授權的日常電子文件用印，嚴禁偽造政府機關、企業或他人印章。",
  path: "/zh-tw/terms",
  locale: "zh_TW",
  keywords: [
    "Easy Seal 使用條款",
    "台灣電子印章合規",
    "香港公司印章合規聲明",
  ],
  languages: enJaLocalizedPageAlternates("/terms", "/en/terms", "/ja/terms"),
});

export default function ZhTwTermsPage() {
  return <LocalizedLegalPage kind="terms" locale="zh-TW" path="/zh-tw/terms" />;
}
