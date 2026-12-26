import type { Metadata } from "next";
import Link from "next/link";
import { LocaleLoaderDe } from "@/components/shared/locale-loaders/LocaleLoaderDe";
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

const PAGE_PATH = "/de/stamp-background-remover";

export const metadata: Metadata = createPageMetadata({
  title: "Stempel freistellen — Papierstempel in transparentes 300-DPI-PNG umwandeln",
  description:
    "Weißen Papierhintergrund aus Fotos oder Scans roter, blauer, schwarzer oder grüner Firmenstempel lokal im Browser entfernen. DSGVO-freundlich ohne Server-Upload, 300-DPI-PNG und direktes PDF-Stempeln.",
  path: PAGE_PATH,
  locale: "de_DE",
  languages: stampBackgroundRemoverHreflangAlternates(),
  keywords: [
    "stempel freistellen kostenlos",
    "firmenstempel hintergrund entfernen",
    "papierstempel digitalisieren transparent png",
    "stempel einscannen ohne upload",
  ],
});

const FAQS = [
  {
    question: "Funktioniert das Freistellen auch bei blauen und schwarzen Firmenstempeln?",
    answer:
      "Ja. Wählen Sie Auto, Rot, Blau, Schwarz oder Grün, um die Stempelfarbe sauber von weißem oder cremefarbenem Papier zu trennen — optional inklusive Umfärbung in Marineblau, Stempelrot, Schwarz oder Grün.",
  },
  {
    question: "Werden meine gescannten Firmenstempel an einen Server hochgeladen?",
    answer:
      "Nein. Die Farb- und Helligkeitsfreistellung läuft zu 100 % lokal im HTML5-Canvas Ihres Browsers — DSGVO-konform und auch offline nutzbar.",
  },
  {
    question: "Warum enthält das exportierte PNG 300-DPI-Metadaten?",
    answer:
      "Easy Seal bettet einen standardkonformen PNG-pHYs-Block (300 DPI) ein, damit der freigestellte Stempel beim Einfügen in Word, Excel oder PDF-Programme maßstabsgetreu bleibt.",
  },
];

export default function DeStampBackgroundRemoverPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      getCreatorEntity(),
      getOrganizationEntity(),
      getWebAppEntity({
        locale: "de",
        url: `${SITE_URL}${PAGE_PATH}`,
        description:
          "Browser-lokales Tool zum Freistellen von Papierstempeln (Rot, Blau, Schwarz, Grün) als transparentes 300-DPI-PNG und zum lokalen PDF-Stempeln.",
        featureList: [
          "Mehrfarbige Stempelfarben-Erkennung (Auto, Rot, Blau, Schwarz, Grün)",
          "Kantengeglättete Alpha-Transparenz ohne weißen Rand",
          "Optionale Umfärbung der Stempelfarbe",
          "300-DPI-PNG-Metadaten (pHYs)",
          "100 % lokale Verarbeitung im Browser ohne Server-Upload",
        ],
      }),
      {
        "@type": "FAQPage",
        inLanguage: "de",
        mainEntity: FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  };

  return (
    <LocalizedPageShell locale="de">
      <LocaleLoaderDe />
      <div className="container mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <header className="mb-8 space-y-3">
          <span className="eyebrow block">100 % Lokal · Mehrfarbige Stempelfarbe · Ohne Upload</span>
          <h1 className="font-seal-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Papierstempel freistellen (Kostenloses transparentes PNG)
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Verwandeln Sie ein Handyfoto oder einen Scan Ihres roten, blauen, schwarzen oder grünen
            Firmenstempels in Sekunden in ein sauberes, transparentes 300-DPI-PNG — komplett lokal
            im Browser ohne Cloud-Upload.
          </p>
        </header>

        <StampBackgroundRemoverClient locale="de" />

        <section className="mt-14 border-t pt-10">
          <h2 className="font-seal-heading mb-6 text-2xl font-semibold tracking-tight">
            Häufige Fragen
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
          <Link href="/de/pdf" className="btn-primary px-4 py-2 text-xs">
            PDF lokal stempeln
          </Link>
          <Link href="/de/seal-editor?id=new" className="btn-secondary px-4 py-2 text-xs">
            Digitalen Firmenstempel erstellen
          </Link>
        </section>
      </div>
    </LocalizedPageShell>
  );
}
