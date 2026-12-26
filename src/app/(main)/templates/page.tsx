import type { Metadata } from "next";
import {
  createPageMetadata,
  SITE_URL,
  templatesIndexHreflangAlternates,
} from "@/lib/seo";
import { TemplatesIndexClient } from "@/components/templates/TemplatesIndexClient";

export const metadata: Metadata = createPageMetadata({
  title: "免费电子印章模板库 - 公章/合同章/私章",
  description:
    "精选常用免费电子印章模板：圆形公司公章、合同专用章、带税号椭圆发票章、财务专用章、个人姓名方章、国风篆刻落款印与三角质检章，支持透明 PNG 导出与本地 PDF 盖章。",
  path: "/templates",
  languages: templatesIndexHreflangAlternates(),
});

export default function TemplatesIndexPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "首页", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "电子印章模板库", item: `${SITE_URL}/templates` },
        ],
      },
      {
        "@type": "CollectionPage",
        name: "电子印章模板库",
        url: `${SITE_URL}/templates`,
        description: "按行业与用途分类的免费电子印章在线制作模板，支持高清透明 PNG 导出与本地 PDF 盖章。",
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <TemplatesIndexClient />
    </>
  );
}
