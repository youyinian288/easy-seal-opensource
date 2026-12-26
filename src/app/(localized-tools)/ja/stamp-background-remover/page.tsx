import type { Metadata } from "next";
import Link from "next/link";
import { LocaleLoaderJa } from "@/components/shared/locale-loaders/LocaleLoaderJa";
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

const PAGE_PATH = "/ja/stamp-background-remover";

export const metadata: Metadata = createPageMetadata({
  title: "実物ハンコ・印鑑の背景透過ツール — 写真を300 DPI透過PNGに変換（無料・商用可）",
  description:
    "白い紙に押した実物の会社角印・認印・日付印（朱色・赤・青・黒・緑）の写真やスキャン画像から白背景をブラウザ内だけで自動透過。サーバー送信ゼロ・登録不要・透かしなし・商用利用OKで300 DPI透過PNG出力やPDF直接押印まで完結。",
  path: PAGE_PATH,
  locale: "ja_JP",
  languages: stampBackgroundRemoverHreflangAlternates(),
  keywords: [
    "印鑑 背景透過 無料",
    "ハンコ 写真 透過 ブラウザ",
    "実物 印鑑 電子印鑑 変換",
    "会社角印 背景 透明化",
    "印影 透過 PNG 無料 商用可",
    "印鑑 透過 サーバー送信なし",
  ],
});

const FAQS = [
  {
    question: "朱色の角印や認印だけでなく、青色・黒色のビジネススタンプも背景透過できますか？",
    answer:
      "はい。自動・赤（朱色）・青・黒・緑の5種類のインク抽出モードに対応しており、白紙やクリーム色の紙から印影ピクセルだけを滑らかなアンチエイリアス付きで切り抜けます。抽出後に朱色・藍色・黒などへ再着色することも可能です。",
  },
  {
    question: "会社の角印や代表者印の写真を読み込んでも、外部サーバーへ送信されませんか？",
    answer:
      "一切送信されません。すべての色度・輝度抽出処理はお使いのブラウザのHTML5 Canvas内で100%ローカル完結します。Wi-Fiをオフにした状態や開発者ツール（F12）のネットワークタブでも非送信を確認できます。",
  },
  {
    question: "作成した透過PNGは商用利用できますか？透かしや会員登録は不要ですか？",
    answer:
      "はい。登録不要・完全無料・透かしなしで商用利用（請求書・見積書・社内稟議書など）にご利用いただけます。300 DPIのpHYs解像度情報を埋め込んで出力するため、Excel・Wordへ貼り付けても実寸に近いバランスで表示されます。",
  },
];

export default function JaStampBackgroundRemoverPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      getCreatorEntity(),
      getOrganizationEntity(),
      getWebAppEntity({
        locale: "ja",
        url: `${SITE_URL}${PAGE_PATH}`,
        description:
          "紙に押した実物印鑑・ハンコ（朱・赤・青・黒・緑）の写真から白背景をブラウザ内だけで自動透過し、300 DPI透過PNG出力とPDF直接押印ができる無料・商用可ツール。",
        featureList: [
          "多色インク自動抽出（自動・赤/朱・青・黒・緑）",
          "白フチを抑えたアンチエイリアス半透明処理",
          "抽出後の印影カラー再着色オプション",
          "300 DPI pHYs PNG解像度メタデータ自動埋め込み",
          "100%ブラウザローカル処理・サーバー送信ゼロ・商用利用OK",
        ],
      }),
      {
        "@type": "FAQPage",
        inLanguage: "ja",
        mainEntity: FAQS.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  };

  return (
    <LocalizedPageShell locale="ja">
      <LocaleLoaderJa />
      <div className="container mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <header className="mb-8 space-y-3">
          <span className="eyebrow block">
            100% ブラウザ完結 · サーバー送信ゼロ · 無料・登録不要・商用利用OK
          </span>
          <h1 className="font-seal-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            実物ハンコ・印鑑の背景透過ツール（無料・透過PNG）
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            白い紙に押した実物の会社角印・認印・ゴム印をスマホ撮影またはスキャンして読み込むだけで、
            白背景を数秒で透明化。サーバーへ画像を送信せず、300 DPIの綺麗な透過PNGとしてExcel・Wordへ貼り付けたり、
            そのままPDFへ直接押印できます。
          </p>
        </header>

        <StampBackgroundRemoverClient locale="ja" />

        <section className="mt-14 border-t pt-10">
          <h2 className="font-seal-heading mb-6 text-2xl font-semibold tracking-tight">
            よくある質問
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
          <Link href="/ja/pdf" className="btn-primary px-4 py-2 text-xs">
            そのままPDFに電子印鑑を押す
          </Link>
          <Link href="/ja/seal-editor?id=new" className="btn-secondary px-4 py-2 text-xs">
            認印・角印・令和日付印をゼロから作成
          </Link>
        </section>
      </div>
    </LocalizedPageShell>
  );
}
