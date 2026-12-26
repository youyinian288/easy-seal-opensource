import type { Metadata } from "next";
import { LocalizedLegalPage } from "@/components/shared/LocalizedLegalPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "プライバシーポリシー",
  description:
    "Easy Seal プライバシーポリシー：電子印鑑とPDFは初期設定でブラウザ内（IndexedDB）のみで処理され、PDFがサーバーへ送信されることはありません。Web Proクラウド同期時も印鑑データのみ同期されます。",
  path: "/ja/privacy",
  locale: "ja_JP",
  keywords: [
    "Easy Seal プライバシーポリシー",
    "電子印鑑 個人情報保護",
    "PDF押印 ローカル処理 安全性",
  ],
  languages: enJaLocalizedPageAlternates("/privacy", "/en/privacy", "/ja/privacy"),
});

export default function JaPrivacyPage() {
  return <LocalizedLegalPage kind="privacy" locale="ja" path="/ja/privacy" />;
}
