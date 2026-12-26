import type { Metadata } from "next";
import { LocalizedTemplatesIndex } from "@/components/templates/LocalizedTemplatesIndex";
import { LOCALIZED_HOME_CONTENT } from "@/lib/i18n-seo";
import { createPageMetadata, templatesIndexHreflangAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: LOCALIZED_HOME_CONTENT.de.templatesHeading,
  description: LOCALIZED_HOME_CONTENT.de.templatesSubheading,
  path: "/de/templates",
  locale: "de_DE",
  languages: templatesIndexHreflangAlternates(),
});

export default function DeTemplatesIndexPage() {
  return <LocalizedTemplatesIndex locale="de" />;
}
