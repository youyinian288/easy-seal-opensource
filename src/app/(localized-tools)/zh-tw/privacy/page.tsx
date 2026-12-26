import type { Metadata } from "next";
import { LocalizedLegalPage } from "@/components/shared/LocalizedLegalPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "隱私權政策",
  description:
    "Easy Seal 隱私權政策：您的印章設定與 PDF 文件皆於瀏覽器本機 IndexedDB 處理，PDF 檔案絕不上傳任何伺服器；選用的 Web Pro 雲端同步僅跨瀏覽器同步印章庫。",
  path: "/zh-tw/privacy",
  locale: "zh_TW",
  keywords: [
    "Easy Seal 隱私權政策",
    "PDF 本機蓋章隱私安全",
    "不上傳 PDF 蓋章工具",
  ],
  languages: enJaLocalizedPageAlternates("/privacy", "/en/privacy", "/ja/privacy"),
});

export default function ZhTwPrivacyPage() {
  return <LocalizedLegalPage kind="privacy" locale="zh-TW" path="/zh-tw/privacy" />;
}
