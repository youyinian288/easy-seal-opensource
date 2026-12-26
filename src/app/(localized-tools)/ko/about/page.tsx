import type { Metadata } from "next";
import { LocalizedAboutPage } from "@/components/shared/LocalizedAboutPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

const DESCRIPTION =
  "Easy Seal이 HTML5 Canvas, pdf.js, pdf-lib 및 IndexedDB를 사용해 브라우저 내부에서만 동작하는 원리를 확인하세요. 회사 직인·법인인감·성명인 제작과 PDF 로컬 날인을 서버 업로드 없이 무료로 제공합니다.";

export const metadata: Metadata = createPageMetadata({
  title: "Easy Seal 소개 및 로컬 개인정보 보호 원리",
  description: DESCRIPTION,
  path: "/ko/about",
  locale: "ko_KR",
  keywords: [
    "Easy Seal 소개",
    "로컬 PDF 날인 보안",
    "서버 업로드 없는 전자도장",
    "한국어 전자도장 생성기",
    "오픈소스 전자도장 도구",
  ],
  languages: enJaLocalizedPageAlternates("/about", "/en/about", "/ja/about"),
});

export default function KoAboutPage() {
  return (
    <LocalizedAboutPage
      locale="ko"
      path="/ko/about"
      description={DESCRIPTION}
      featureList={[
        "한국 실무 규격에 맞춘 12mm 결재인, 15mm 성명인, 18mm 법인인감·사용인감, 21mm 사각 직인, 58×33mm 사업자명판 1:1 제작",
        "한글(HWP)·Word·Excel용 300/600 DPI 투명 PNG 즉시 복사 및 실물 도장 사진 다색 자동 배경 제거",
        "브라우저 로컬 PDF 날인 (Multiply 겹침 인영, Vector-Safe 평탄화 삭제 방지, 다중 페이지 간인 및 최대 200건 일괄 ZIP)",
        "100% 브라우저 로컬 연산, IndexedDB 저장, 로컬 폴더 자동 백업 및 오프라인 PWA 지원 — PDF 파일 외부 전송 없음",
      ]}
    />
  );
}
