import type { Metadata } from "next";
import { LocalizedLegalPage } from "@/components/shared/LocalizedLegalPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "Terms of Use",
  description:
    "Easy Seal Terms of Use and authorized-use policy: intended for internal workflows, design previews, and authorized electronic stamping—forging official or unauthorized seals is strictly prohibited.",
  path: "/en/terms",
  locale: "en_US",
  keywords: [
    "Easy Seal terms of use",
    "electronic stamp legal compliance",
    "authorized PDF stamping terms",
  ],
  languages: enJaLocalizedPageAlternates("/terms", "/en/terms", "/ja/terms"),
});

export default function EnTermsPage() {
  return <LocalizedLegalPage kind="terms" locale="en" path="/en/terms" />;
}
