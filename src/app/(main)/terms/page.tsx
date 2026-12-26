import type { Metadata } from "next";
import { LocaleLoaderZhCN } from "@/components/shared/locale-loaders/LocaleLoaderZhCN";
import { LegalPage } from "@/components/shared/LegalPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "使用条款",
  description:
    "Easy Seal 使用条款与合规声明：仅限设计演示、内部排版及合法授权的电子用印场景，严禁伪造印章。",
  path: "/terms",
  languages: enJaLocalizedPageAlternates("/terms", "/en/terms", "/ja/terms"),
});

export default function TermsPage() {
  return (
    <>
      <LocaleLoaderZhCN />
      <LegalPage kind="terms" />
    </>
  );
}
