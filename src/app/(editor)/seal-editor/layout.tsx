import type { Metadata } from "next";
import { createPageMetadata } from "@/lib/seo";
import { SEAL_EDITOR_PATHS } from "@/lib/locale-paths";
import {
  SEAL_EDITOR_LANDING_CONTENT,
  toolHreflangAlternates,
} from "@/lib/tool-pages";

const content = SEAL_EDITOR_LANDING_CONTENT["zh-CN"];

export const metadata: Metadata = createPageMetadata({
  title: content.seoTitle,
  description: content.seoDescription,
  path: SEAL_EDITOR_PATHS["zh-CN"],
  keywords: content.seoKeywords,
  locale: content.ogLocale,
  languages: toolHreflangAlternates(SEAL_EDITOR_PATHS),
});

export default function SealEditorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
