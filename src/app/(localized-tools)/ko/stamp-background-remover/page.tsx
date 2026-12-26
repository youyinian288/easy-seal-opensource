import type { Metadata } from "next";
import Link from "next/link";
import { LocaleLoaderKo } from "@/components/shared/locale-loaders/LocaleLoaderKo";
import { LocalizedPageShell } from "@/components/shared/LocalizedPageShell";
import { StampBackgroundRemoverClient } from "@/components/tool-pages/StampBackgroundRemoverClient";
import {
  createPageMetadata,
  getCreatorEntity,
  getOrganizationEntity,
  getWebAppEntity,
  SITE_URL,
  stampBackgroundRemoverHreflangAlternates,
} from "@/lib/seo";

const PAGE_PATH = "/ko/stamp-background-remover";

export const metadata: Metadata = createPageMetadata({
  title: "실물 도장 사진 배경 제거 — 종이 도장을 300 DPI 투명 PNG로 변환",
  description:
    "흰 종이에 찍은 빨간색·파란색·검정색·초록색 실물 도장 사진에서 배경만 브라우저에서 바로 제거하세요. 서버 업로드 없음, 자연스러운 경계 안티앨리어싱, 300 DPI 투명 PNG 저장 및 PDF 바로 날인 지원.",
  path: PAGE_PATH,
  locale: "ko_KR",
  languages: stampBackgroundRemoverHreflangAlternates(),
  keywords: [
    "도장 배경 제거 무료",
    "도장 사진 누끼 투명 PNG",
    "인감 배경 투명화",
    "실물 도장 전자도장 변환",
    "서버 업로드 없는 도장 추출",
  ],
});

const FAQS = [
  {
    question: "빨간색 인주뿐만 아니라 파란색·검정색 업무 스탬프도 배경 제거가 되나요?",
    answer:
      "네. 자동, 빨강, 파랑, 검정, 초록 추출 모드를 선택해 흰 종이나 미색 용지에서 잉크 픽셀만 깔끔하게 분리할 수 있으며, 원하면 표준 주홍색·감청색·검정·초록으로 재채색할 수도 있습니다.",
  },
  {
    question: "촬영한 회사 직인이나 개인 도장 사진이 외부 서버로 업로드되나요?",
    answer:
      "아니요. 모든 색상·휘도 픽셀 분석은 사용자 브라우저의 HTML5 Canvas 안에서 100% 로컬로 처리됩니다. 개발자 도구(F12) 네트워크 탭에서 업로드가 전혀 없음을 직접 확인할 수 있습니다.",
  },
  {
    question: "내보낸 PNG 파일에 300 DPI 메타데이터가 왜 중요한가요?",
    answer:
      "Easy Seal은 표준 PNG pHYs 청크(300 DPI)를 함께 기록하므로 한글(HWP), Microsoft Word, Excel, PDF 문서에 붙여넣을 때 도장이 지나치게 커지지 않고 선명한 비율을 유지합니다.",
  },
];

export default function KoStampBackgroundRemoverPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      getCreatorEntity(),
      getOrganizationEntity(),
      getWebAppEntity({
        locale: "ko",
        url: `${SITE_URL}${PAGE_PATH}`,
        description:
          "빨강·파랑·검정·초록 실물 도장 사진의 흰 배경을 브라우저 내부에서 제거하고 300 DPI 투명 PNG 저장 및 PDF 로컬 날인을 지원하는 무료 도구.",
        featureList: [
          "다색 인주 자동 감지 및 추출 (자동·빨강·파랑·검정·초록)",
          "흰 테두리 없는 경계 안티앨리어싱 투명 처리",
          "추출 인영 색상 변경 옵션",
          "300 DPI pHYs PNG 메타데이터 자동 기록",
          "100% 브라우저 로컬 처리, 서버 업로드 없음",
        ],
      }),
      {
        "@type": "FAQPage",
        inLanguage: "ko",
        mainEntity: FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  };

  return (
    <LocalizedPageShell locale="ko">
      <LocaleLoaderKo />
      <div className="container mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <header className="mb-8 space-y-3">
          <span className="eyebrow block">100% 브라우저 로컬 · 다색 인주 지원 · 서버 업로드 없음</span>
          <h1 className="font-seal-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            실물 도장 사진 배경 제거 (무료 투명 PNG)
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            종이에 찍은 빨간색·파란색·검정색·초록색 도장을 휴대폰으로 촬영하거나 스캔해 올리면
            포토샵 없이 몇 초 만에 깨끗한 300 DPI 투명 PNG 전자도장으로 변환해 드립니다.
          </p>
        </header>

        <StampBackgroundRemoverClient locale="ko" />

        <section className="mt-14 border-t pt-10">
          <h2 className="font-seal-heading mb-6 text-2xl font-semibold tracking-tight">
            자주 묻는 질문
          </h2>
          <div className="divide-y border-y">
            {FAQS.map((faq, i) => (
              <details key={faq.question} open={i === 0} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium sm:text-base">
                  <span>{faq.question}</span>
                  <span className="mr-1.5 inline-flex h-5 w-5 shrink-0 items-center justify-center text-lg leading-none font-light text-muted-foreground transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-10 flex flex-wrap gap-2.5">
          <Link href="/ko/pdf" className="btn-primary px-4 py-2 text-xs">
            PDF 로컬 날인 시작
          </Link>
          <Link href="/ko/seal-editor?id=new" className="btn-secondary px-4 py-2 text-xs">
            전자도장 직접 디자인하기
          </Link>
        </section>
      </div>
    </LocalizedPageShell>
  );
}
