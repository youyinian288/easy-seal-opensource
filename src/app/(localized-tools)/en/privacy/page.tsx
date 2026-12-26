import type { Metadata } from "next";
import { LocalizedLegalPage } from "@/components/shared/LocalizedLegalPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "Privacy Policy",
  description:
    "Easy Seal Privacy Policy: stamps and PDFs are processed locally in your browser's IndexedDB with zero PDF uploads; optional Web Pro cloud sync syncs only your stamp library.",
  path: "/en/privacy",
  locale: "en_US",
  keywords: [
    "Easy Seal privacy policy",
    "local PDF stamper privacy",
    "no upload PDF tool privacy",
  ],
  languages: enJaLocalizedPageAlternates("/privacy", "/en/privacy", "/ja/privacy"),
});

export default function EnPrivacyPage() {
  return <LocalizedLegalPage kind="privacy" locale="en" path="/en/privacy" />;
}
