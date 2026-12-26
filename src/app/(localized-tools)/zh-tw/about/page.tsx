import type { Metadata } from "next";
import { LocalizedAboutPage } from "@/components/shared/LocalizedAboutPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

const DESCRIPTION =
  "了解 Easy Seal 如何透過 HTML5 Canvas、pdf.js、pdf-lib 與 IndexedDB 在瀏覽器本機運行：專為台灣大小章、統一發票章與香港公司印章打造的零上傳工具，PDF 檔案永不離開本機，支援離線 PWA 與 MIT 開源碼。";

export const metadata: Metadata = createPageMetadata({
  title: "關於 Easy Seal 與本機隱私架構",
  description: DESCRIPTION,
  path: "/zh-tw/about",
  locale: "zh_TW",
  keywords: [
    "Easy Seal 關於",
    "本機 PDF 蓋章隱私",
    "台灣公司大小章工具",
    "香港公司印章本機處理",
    "不上傳伺服器 PDF 簽章",
    "開源電子印章產生器",
  ],
  languages: enJaLocalizedPageAlternates("/about", "/en/about", "/ja/about"),
});

export default function ZhTwAboutPage() {
  return (
    <LocalizedAboutPage
      locale="zh-TW"
      path="/zh-tw/about"
      description={DESCRIPTION}
      featureList={[
        "支援台灣公司大小章（8分/9分/1吋、5分/6分小章）、統一發票／免用發票章與民國年自動日期章 1:1 製作",
        "支援香港 Ø 21mm 小圓章 Company Chop、64×24mm 條形簽名章、橢圓公司章與核實正本雙語印章",
        "一鍵複製 300/600 DPI 透明 PNG 貼入 Word／Excel，並支援實章拍照多色自動去背",
        "瀏覽器本機 PDF 蓋章（Multiply 疊印、向量無損扁平化防刪、多頁騎縫章與最多 200 份批次打包 ZIP）",
        "100% 用戶端本機運算、IndexedDB 儲存與離線 PWA 支援，PDF 檔案絕不上傳伺服器",
      ]}
    />
  );
}
