import type { Metadata } from "next";
import { LocalizedTemplatesIndex } from "@/components/templates/LocalizedTemplatesIndex";
import { LOCALIZED_HOME_CONTENT } from "@/lib/i18n-seo";
import { createPageMetadata, templatesIndexHreflangAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: LOCALIZED_HOME_CONTENT.ko.templatesHeading,
  description: LOCALIZED_HOME_CONTENT.ko.templatesSubheading,
  path: "/ko/templates",
  locale: "ko_KR",
  languages: templatesIndexHreflangAlternates(),
});

export default function KoTemplatesIndexPage() {
  return <LocalizedTemplatesIndex locale="ko" />;
}
