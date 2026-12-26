import type { Metadata } from "next";
import Link from "next/link";
import { LocaleLoaderZhCN } from "@/components/shared/locale-loaders/LocaleLoaderZhCN";
import { StampBackgroundRemoverClient } from "@/components/tool-pages/StampBackgroundRemoverClient";
import {
  createPageMetadata,
  getCreatorEntity,
  getOrganizationEntity,
  getWebAppEntity,
  SITE_URL,
  stampBackgroundRemoverHreflangAlternates,
} from "@/lib/seo";

const PAGE_PATH = "/stamp-background-remover";

export const metadata: Metadata = createPageMetadata({
  title: "纸质印章拍照抠图去底色 — 一键提取 300 DPI 透明背景 PNG",
  description:
    "手机拍照或扫描的红色、蓝色、黑色、绿色纸质实体印章，在浏览器本地一键抠除白纸底色，生成边缘平滑抗锯齿的 300 DPI 透明 PNG 并直接给 PDF 盖章。零服务器上传、免注册、无水印。",
  path: PAGE_PATH,
  locale: "zh_CN",
  languages: stampBackgroundRemoverHreflangAlternates(),
  keywords: [
    "印章抠图透明背景",
    "纸质印章去白底",
    "公章拍照提取透明PNG",
    "电子印章去背景免费",
    "蓝色印章抠图不上传",
  ],
});

const FAQS = [
  {
    question: "除了红色公章，蓝色发票章和黑色业务章也能去背景吗？",
    answer:
      "可以。支持自动、红、蓝、黑、绿五种印泥提取模式，可精准分离白纸或米黄底色与印泥像素，并支持一键重染为标准朱红、海蓝、墨黑或审批绿。",
  },
  {
    question: "上传的实体公章拍照会发到服务器吗？",
    answer:
      "绝不会。所有像素色度与亮度提取算法 100% 在您的浏览器 HTML5 Canvas 中离线运行，您可以在浏览器开发者工具（F12）网络面板中验证全程零上传。",
  },
  {
    question: "导出的 PNG 写入 300 DPI 元数据有什么作用？",
    answer:
      "Easy Seal 会自动注入标准 PNG pHYs（300 DPI）物理分辨率信息，粘贴到 Microsoft Word、Excel、WPS 或 PDF 工具时尺寸比例更精准，不会无故放大占满整页。",
  },
];

export default function ZhCnStampBackgroundRemoverPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      getCreatorEntity(),
      getOrganizationEntity(),
      getWebAppEntity({
        locale: "zh-CN",
        url: `${SITE_URL}${PAGE_PATH}`,
        description:
          "100% 浏览器本地运行的纸质实体印章多色抠图去背景工具，导出 300 DPI 透明 PNG 并支持直接给 PDF 盖章。",
        featureList: [
          "多色印泥精准提取（自动 / 红 / 蓝 / 黑 / 绿）",
          "边缘抗锯齿半透明融合，告别锯齿白边",
          "支持输出印泥重染",
          "300 DPI pHYs PNG 物理分辨率元数据",
          "100% 浏览器本地运行，零服务器上传",
        ],
      }),
      {
        "@type": "FAQPage",
        inLanguage: "zh-CN",
        mainEntity: FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className="mb-8 space-y-3">
        <span className="eyebrow block">100% 浏览器本地 · 多色印泥抠图 · 零服务器上传</span>
        <h1 className="font-seal-heading text-3xl font-semibold tracking-tight sm:text-4xl">
          纸质印章拍照抠图去底色（免费透明 PNG）
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          将手机拍摄或扫描的红、蓝、黑、绿实体印章照片拖入下方，几秒内即可抠除白纸背景，
          得到边缘自然抗锯齿的 300 DPI 透明背景 PNG，可直接贴入 Word / Excel 或本地给 PDF 盖章。
        </p>
      </header>

      <LocaleLoaderZhCN />
      <StampBackgroundRemoverClient locale="zh-CN" />

      <section className="mt-14 border-t pt-10">
        <h2 className="font-seal-heading mb-6 text-2xl font-semibold tracking-tight">
          常见问题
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
        <Link href="/pdf" className="btn-primary px-4 py-2 text-xs">
          打开本地 PDF 盖章工具
        </Link>
        <Link href="/seal-editor?id=new" className="btn-secondary px-4 py-2 text-xs">
          从空白画布制作电子印章
        </Link>
      </section>
    </div>
  );
}
