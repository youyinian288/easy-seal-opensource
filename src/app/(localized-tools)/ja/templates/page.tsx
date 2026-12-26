import type { Metadata } from "next";
import { LocalizedTemplatesIndex } from "@/components/templates/LocalizedTemplatesIndex";
import { LOCALIZED_HOME_CONTENT } from "@/lib/i18n-seo";
import { createPageMetadata, templatesIndexHreflangAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: LOCALIZED_HOME_CONTENT.ja.templatesHeading,
  description: LOCALIZED_HOME_CONTENT.ja.templatesSubheading,
  path: "/ja/templates",
  locale: "ja_JP",
  languages: templatesIndexHreflangAlternates(),
});

export default function JaTemplatesIndexPage() {
  return <LocalizedTemplatesIndex locale="ja" />;
}
