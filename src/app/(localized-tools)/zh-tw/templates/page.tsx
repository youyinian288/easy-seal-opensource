import type { Metadata } from "next";
import { LocalizedTemplatesIndex } from "@/components/templates/LocalizedTemplatesIndex";
import { LOCALIZED_HOME_CONTENT } from "@/lib/i18n-seo";
import { createPageMetadata, templatesIndexHreflangAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: LOCALIZED_HOME_CONTENT["zh-TW"].templatesHeading,
  description: LOCALIZED_HOME_CONTENT["zh-TW"].templatesSubheading,
  path: "/zh-tw/templates",
  locale: "zh_TW",
  languages: templatesIndexHreflangAlternates(),
});

export default function ZhTwTemplatesIndexPage() {
  return <LocalizedTemplatesIndex locale="zh-TW" />;
}
