import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "PDF Stamping Workspace - Drag, Resize, Rotate & Export",
  description:
    "Open PDF documents locally in your browser, place custom digital stamps on any page, resize, rotate, apply cross-page seals, and export locally with zero uploads.",
  path: "/pdf-signer",
  // 该页依赖 ?id= 才能打开具体文档，裸 URL 只有加载占位，没有可索引的稳定内容。
  // 对外收录统一走 /pdf 与 /guides/pdf-stamp，工作台本身不进入 sitemap。
  noIndex: true,
});

export default function PdfSignerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
