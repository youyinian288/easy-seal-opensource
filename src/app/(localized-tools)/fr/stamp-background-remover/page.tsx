import type { Metadata } from "next";
import Link from "next/link";
import { LocaleLoaderFr } from "@/components/shared/locale-loaders/LocaleLoaderFr";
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

const PAGE_PATH = "/fr/stamp-background-remover";

export const metadata: Metadata = createPageMetadata({
  title: "Supprimer le fond d'un tampon papier — PNG transparent 300 DPI",
  description:
    "Supprimez le fond blanc d'une photo ou d'un scan de tampon encreur rouge, bleu, noir ou vert directement dans votre navigateur. Aucun envoi serveur, PNG transparent 300 DPI et tamponnage PDF local.",
  path: PAGE_PATH,
  locale: "fr_FR",
  languages: stampBackgroundRemoverHreflangAlternates(),
  keywords: [
    "supprimer fond blanc tampon papier",
    "tampon entreprise png transparent",
    "détourer cachet entreprise gratuit",
    "convertir tampon physique en tampon numérique",
  ],
});

const FAQS = [
  {
    question: "L'outil fonctionne-t-il pour les tampons bleus et noirs, et pas uniquement rouges ?",
    answer:
      "Oui. Choisissez le mode Auto, Rouge, Bleu, Noir ou Vert pour séparer proprement l'encre du papier blanc ou crème — avec option de recoloration en bleu marine, rouge vermillon, noir ou vert.",
  },
  {
    question: "Mes photos de cachet d'entreprise sont-elles envoyées sur un serveur ?",
    answer:
      "Jamais. L'extraction chrominance/luminance s'exécute à 100 % dans le Canvas HTML5 de votre navigateur, y compris hors ligne.",
  },
  {
    question: "Pourquoi le PNG exporté contient-il des métadonnées 300 DPI ?",
    answer:
      "Easy Seal injecte un bloc PNG pHYs (300 DPI) afin que le collage dans Word, Excel, LibreOffice ou Aperçu conserve une échelle nette et proportionnée.",
  },
];

export default function FrStampBackgroundRemoverPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      getCreatorEntity(),
      getOrganizationEntity(),
      getWebAppEntity({
        locale: "fr",
        url: `${SITE_URL}${PAGE_PATH}`,
        description:
          "Outil local de suppression de fond de tampon papier (rouge, bleu, noir, vert) avec export PNG transparent 300 DPI et tamponnage PDF sans upload.",
        featureList: [
          "Extraction d'encre multicolore (Auto, Rouge, Bleu, Noir, Vert)",
          "Transparence alpha lissée sans halo blanc",
          "Recoloration facultative de l'encre",
          "Métadonnées PNG 300 DPI (pHYs)",
          "Traitement 100 % local dans le navigateur sans envoi serveur",
        ],
      }),
      {
        "@type": "FAQPage",
        inLanguage: "fr",
        mainEntity: FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  };

  return (
    <LocalizedPageShell locale="fr">
      <LocaleLoaderFr />
      <div className="container mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <header className="mb-8 space-y-3">
          <span className="eyebrow block">100 % Local · Encre multicolore · Sans upload</span>
          <h1 className="font-seal-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Supprimer le fond d&apos;un tampon papier (PNG transparent gratuit)
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Transformez la photo ou le scan de votre tampon d&apos;entreprise rouge, bleu, noir ou
            vert en PNG transparent 300 DPI aux contours lissés en quelques secondes — sans envoyer
            votre cachet sur un serveur distant.
          </p>
        </header>

        <StampBackgroundRemoverClient locale="fr" />

        <section className="mt-14 border-t pt-10">
          <h2 className="font-seal-heading mb-6 text-2xl font-semibold tracking-tight">
            Questions fréquentes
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
          <Link href="/fr/pdf" className="btn-primary px-4 py-2 text-xs">
            Tamponner un PDF en local
          </Link>
          <Link href="/fr/seal-editor?id=new" className="btn-secondary px-4 py-2 text-xs">
            Créer un tampon numérique sur mesure
          </Link>
        </section>
      </div>
    </LocalizedPageShell>
  );
}
