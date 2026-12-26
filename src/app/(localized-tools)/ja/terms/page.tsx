import type { Metadata } from "next";
import { LocalizedLegalPage } from "@/components/shared/LocalizedLegalPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "利用規約",
  description:
    "Easy Seal 利用規約およびコンプライアンス方針：社内確認・デザイン検証・正当な権限に基づく電子押印用途に限りご利用いただけます。他者の印鑑や公印の偽造は厳禁です。",
  path: "/ja/terms",
  locale: "ja_JP",
  keywords: [
    "Easy Seal 利用規約",
    "電子印鑑 コンプライアンス",
    "電子印鑑 利用条件",
  ],
  languages: enJaLocalizedPageAlternates("/terms", "/en/terms", "/ja/terms"),
});

export default function JaTermsPage() {
  return <LocalizedLegalPage kind="terms" locale="ja" path="/ja/terms" />;
}
