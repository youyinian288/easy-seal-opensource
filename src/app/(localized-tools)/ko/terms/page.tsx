import type { Metadata } from "next";
import { LocalizedLegalPage } from "@/components/shared/LocalizedLegalPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "이용약관",
  description:
    "Easy Seal 이용약관 및 정당한 사용 권한 안내: 본 도구는 디자인, 문서 양식 편집 및 적법한 권한이 있는 전자문서 날인 용도로만 사용해야 하며 타인·기관의 인장 위조를 엄격히 금지합니다.",
  path: "/ko/terms",
  locale: "ko_KR",
  keywords: [
    "Easy Seal 이용약관",
    "전자도장 사용 권한 안내",
    "전자직인 법적 유의사항",
  ],
  languages: enJaLocalizedPageAlternates("/terms", "/en/terms", "/ja/terms"),
});

export default function KoTermsPage() {
  return <LocalizedLegalPage kind="terms" locale="ko" path="/ko/terms" />;
}
