import type { Metadata } from "next";
import { LocalizedTemplatesIndex } from "@/components/templates/LocalizedTemplatesIndex";
import { LOCALIZED_HOME_CONTENT } from "@/lib/i18n-seo";
import { createPageMetadata, templatesIndexHreflangAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: LOCALIZED_HOME_CONTENT.fr.templatesHeading,
  description: LOCALIZED_HOME_CONTENT.fr.templatesSubheading,
  path: "/fr/templates",
  locale: "fr_FR",
  languages: templatesIndexHreflangAlternates(),
});

export default function FrTemplatesIndexPage() {
  return <LocalizedTemplatesIndex locale="fr" />;
}
