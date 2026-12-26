import type { Metadata } from "next";
import {
  APP_ENTITY_ID,
  createPageMetadata,
  enJaLocalizedPageAlternates,
  getCreatorEntity,
  getIosAppEntity,
  getWebAppEntity,
  SITE_URL,
} from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "关于与隐私原理",
  description:
    "Easy Seal 纯浏览器本地电子印章制作与 PDF 盖章工具介绍、隐私原理、iOS 端、合规声明与 MIT 开源地址。",
  path: "/about",
  languages: enJaLocalizedPageAlternates("/about", "/en/about", "/ja/about"),
});

const aboutJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "AboutPage",
      "@id": `${SITE_URL}/about#page`,
      url: `${SITE_URL}/about`,
      name: "About Easy Seal",
      mainEntity: {
        "@id": APP_ENTITY_ID,
      },
    },
    getCreatorEntity(),
    getWebAppEntity({
      locale: "zh-CN",
      url: SITE_URL,
      description:
        "Easy Seal 纯浏览器本地电子印章制作与 PDF 盖章工具，支持透明 PNG 导出、骑缝章、图片红章抠图与离线 PWA 使用。",
      featureList: [
        "在线制作圆形公章、合同章、发票章、财务章、私章与篆书印章",
        "导出高分辨率透明背景 PNG 电子印章",
        "浏览器本地 PDF 预览、拖拽盖章与多页骑缝章",
        "图片红章导入本地自动抠图去底色",
        "纯客户端本地计算，支持 PWA 离线使用",
      ],
    }),
    getIosAppEntity(),
  ],
};

export default function AboutLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(aboutJsonLd) }}
      />
      {children}
    </>
  );
}
