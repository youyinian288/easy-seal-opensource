import type { Metadata } from "next";
import { LocalizedLegalPage } from "@/components/shared/LocalizedLegalPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "개인정보 처리방침",
  description:
    "Easy Seal 개인정보 처리방침: 도장 설정과 PDF 문서는 사용자 브라우저 내부(IndexedDB)에서만 처리되며 PDF 파일은 외부 서버로 전송되지 않습니다.",
  path: "/ko/privacy",
  locale: "ko_KR",
  keywords: [
    "Easy Seal 개인정보 처리방침",
    "PDF 로컬 날인 개인정보 보호",
    "서버 업로드 없는 전자도장 보안",
  ],
  languages: enJaLocalizedPageAlternates("/privacy", "/en/privacy", "/ja/privacy"),
});

export default function KoPrivacyPage() {
  return <LocalizedLegalPage kind="privacy" locale="ko" path="/ko/privacy" />;
}
