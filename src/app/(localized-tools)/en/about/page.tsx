import type { Metadata } from "next";
import { LocalizedAboutPage } from "@/components/shared/LocalizedAboutPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

const DESCRIPTION =
  "Learn how Easy Seal runs locally in your browser via HTML5 Canvas, pdf-lib, and IndexedDB—PDFs stay on your device, stamps are uploaded only when you enable sync, with offline PWA support and MIT open-source code.";

export const metadata: Metadata = createPageMetadata({
  title: "About & Local Privacy Architecture",
  description: DESCRIPTION,
  path: "/en/about",
  locale: "en_US",
  keywords: [
    "Easy Seal about",
    "local PDF stamper privacy",
    "browser-only stamp maker",
    "zero upload PDF stamping architecture",
    "open source PDF stamp tool",
  ],
  languages: enJaLocalizedPageAlternates("/about", "/en/about", "/ja/about"),
});

export default function EnAboutPage() {
  return (
    <LocalizedAboutPage
      locale="en"
      path="/en/about"
      description={DESCRIPTION}
      featureList={[
        "Create dynamic APPROVED, PAID, RECEIVED, AEC drawing review & AP invoice coding stamps at 1:1 physical scale",
        "Export 2x high-resolution transparent PNG stamps for Word, Docs, and Excel",
        "Stamp multi-page PDFs locally with Multiply ink blend, cross-page seals & batch ZIP export",
        "Extract transparent stamps from photos of physical rubber stamps in-browser",
        "100% client-side computation with IndexedDB storage and offline PWA support",
      ]}
    />
  );
}
