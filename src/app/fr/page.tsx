import type { Metadata } from "next";
import { createLocalizedHomeMetadata } from "@/lib/i18n-seo";
import { LocalizedHomePage } from "@/components/home/LocalizedHomePage";

export const metadata: Metadata = createLocalizedHomeMetadata("fr");

export default function FrenchHomePage() {
  return <LocalizedHomePage locale="fr" />;
}
