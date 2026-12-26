import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/seo";
import { PDF_TOOL_PATHS } from "@/lib/locale-paths";
import {
  PDF_TOOL_LANDING_CONTENT,
  toolHreflangAlternates,
} from "@/lib/tool-pages";

const content = PDF_TOOL_LANDING_CONTENT["zh-CN"];

export const metadata: Metadata = createPageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: PDF_TOOL_PATHS["zh-CN"],
  keywords: content.seoKeywords,
  locale: content.ogLocale,
  languages: toolHreflangAlternates(PDF_TOOL_PATHS),
});

export default function PdfLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
