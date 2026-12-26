import type { Metadata } from "next";
import { LocalizedTemplatesIndex } from "@/components/templates/LocalizedTemplatesIndex";
import { LOCALIZED_HOME_CONTENT } from "@/lib/i18n-seo";
import { createPageMetadata, templatesIndexHreflangAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: LOCALIZED_HOME_CONTENT.en.templatesHeading,
  description: LOCALIZED_HOME_CONTENT.en.templatesSubheading,
  path: "/en/templates",
  locale: "en_US",
  languages: templatesIndexHreflangAlternates(),
});

export default function EnTemplatesIndexPage() {
  return <LocalizedTemplatesIndex locale="en" />;
}
