import type { Metadata } from "next";
import Link from "next/link";
import { LocaleLoaderEn } from "@/components/shared/locale-loaders/LocaleLoaderEn";
import { LocalizedPageShell } from "@/components/shared/LocalizedPageShell";
import { StampBackgroundRemoverClient } from "@/components/tool-pages/StampBackgroundRemoverClient";
import {
  createPageMetadata,
  getCreatorEntity,
  getOrganizationEntity,
  getWebAppEntity,
  SITE_URL,
  stampBackgroundRemoverHreflangAlternates,
} from "@/lib/seo";

const PAGE_PATH = "/en/stamp-background-remover";

export const metadata: Metadata = createPageMetadata({
  title: "Paper Stamp Background Remover — Turn Stamp Photo into Transparent PNG",
  description:
    "Remove white paper backgrounds from red, blue, black, or green physical rubber stamp photos directly in your browser. Zero server uploads, smooth anti-aliased edges, 300 DPI PNG & direct PDF stamping.",
  path: PAGE_PATH,
  locale: "en_US",
  languages: stampBackgroundRemoverHreflangAlternates(),
  keywords: [
    "remove white background from stamp",
    "paper stamp to transparent png",
    "extract rubber stamp from photo free",
    "blue stamp background remover no upload",
    "turn physical stamp into digital stamp",
  ],
});

const FAQS = [
  {
    question: "Does this stamp background remover work for blue and black ink stamps, not just red?",
    answer:
      "Yes. Choose Auto, Red, Blue, Black, or Green extraction mode to cleanly separate physical rubber stamp ink from white or cream paper—and optionally recolor the extracted stamp to standard vermilion, navy, black, or green.",
  },
  {
    question: "Are my scanned company stamp photos uploaded to a server?",
    answer:
      "Never. Pixel chroma and luminance extraction runs 100% inside your browser's HTML5 Canvas. You can verify zero network uploads in DevTools (F12) or run it offline.",
  },
  {
    question: "Why does the exported PNG carry 300 DPI metadata?",
    answer:
      "Easy Seal injects a standard PNG pHYs chunk (300 DPI) so pasting the extracted stamp into Microsoft Word, Excel, Adobe Acrobat, or Mac Preview preserves crisp scale instead of blowing up across the page.",
  },
];

export default function EnStampBackgroundRemoverPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      getCreatorEntity(),
      getOrganizationEntity(),
      getWebAppEntity({
        locale: "en",
        url: `${SITE_URL}${PAGE_PATH}`,
        description:
          "Browser-local physical rubber stamp background remover for red, blue, black, and green ink with 300 DPI transparent PNG export and direct PDF stamping.",
        featureList: [
          "Multi-color ink extraction (Auto, Red, Blue, Black, Green)",
          "Anti-aliased alpha transparency without jagged white edges",
          "Optional output ink recoloring",
          "300 DPI pHYs PNG metadata injection",
          "100% browser-local processing with zero server uploads",
        ],
      }),
      {
        "@type": "FAQPage",
        inLanguage: "en",
        mainEntity: FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  };

  return (
    <LocalizedPageShell locale="en">
      <LocaleLoaderEn />
      <div className="container mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <header className="mb-8 space-y-3">
          <span className="eyebrow block">100% Browser Local · Multi-Color Ink · Zero Uploads</span>
          <h1 className="font-seal-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Paper Stamp Background Remover (Free Transparent PNG)
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Turn a phone photo or scan of any physical red, blue, black, or green rubber stamp into
            a clean, anti-aliased 300 DPI transparent PNG in seconds—without uploading your company
            seal to a cloud server or paying for Photoshop or Canva Pro.
          </p>
        </header>

        <StampBackgroundRemoverClient locale="en" />

        <section className="mt-14 border-t pt-10">
          <h2 className="font-seal-heading mb-6 text-2xl font-semibold tracking-tight">
            Frequently Asked Questions
          </h2>
          <div className="divide-y border-y">
            {FAQS.map((faq, i) => (
              <details key={faq.question} open={i === 0} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium sm:text-base">
                  <span>{faq.question}</span>
                  <span className="mr-1.5 inline-flex h-5 w-5 shrink-0 items-center justify-center text-lg leading-none font-light text-muted-foreground transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </section>

        <section className="mt-10 flex flex-wrap gap-2.5">
          <Link href="/en/pdf" className="btn-primary px-4 py-2 text-xs">
            Stamp a PDF Locally
          </Link>
          <Link href="/en/seal-editor?id=new" className="btn-secondary px-4 py-2 text-xs">
            Design a Dynamic Stamp From Scratch
          </Link>
        </section>
      </div>
    </LocalizedPageShell>
  );
}
