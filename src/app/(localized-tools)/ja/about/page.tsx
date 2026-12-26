import type { Metadata } from "next";
import { LocalizedAboutPage } from "@/components/shared/LocalizedAboutPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

const DESCRIPTION =
  "Easy Seal（電子印鑑作成・PDF押印ツール）のブラウザローカル処理アーキテクチャ、PDF非送信のプライバシー設計（印影は同期を有効にした場合のみ送信）、MITオープンソース、iOS連携・法的コンプライアンス方針をご紹介します。";

export const metadata: Metadata = createPageMetadata({
  title: "Easy Sealについて・ローカル処理とプライバシー設計",
  description: DESCRIPTION,
  path: "/ja/about",
  locale: "ja_JP",
  keywords: [
    "Easy Seal について",
    "電子印鑑 ローカル処理 プライバシー",
    "サーバー送信なし PDF 押印",
    "オープンソース 電子印鑑 ツール",
    "ブラウザ完結 電子印鑑",
  ],
  languages: enJaLocalizedPageAlternates("/about", "/en/about", "/ja/about"),
});

export default function JaAboutPage() {
  return (
    <LocalizedAboutPage
      locale="ja"
      path="/ja/about"
      description={DESCRIPTION}
      featureList={[
        "認印・日付印（データ印）・会社角印・社外秘スタンプ・篆書落款印をオンライン作成",
        "Word・Excelにそのまま貼れる高解像度の背景透過PNG出力",
        "ブラウザ内完結のPDFドラッグ押印・複数ページ契印・一括ZIP押印",
        "紙に押した実物印鑑写真の自動背景透過（白背景除去）",
        "IndexedDBとPWA対応によりオフライン環境でもローカル動作",
      ]}
    />
  );
}
