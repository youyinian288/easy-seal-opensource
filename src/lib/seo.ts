import type { Metadata } from "next";
import { IOS_APP_STORE_URL } from "@/lib/promo";
import {
  GUIDES_INDEX_PATHS,
  PDF_GUIDE_PATHS,
  TEMPLATES_INDEX_PATHS,
  type SharedGuideSlug,
} from "@/lib/locale-paths";

export const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") ||
  "https://seal.oncebench.com";
export const SITE_NAME = "Easy Seal";
export const SITE_LAST_MODIFIED = "2026-12-18";
export const GITHUB_REPO_URL = "https://github.com/youyinian288/easy-seal-opensource";
export const APP_ENTITY_ID = `${SITE_URL}/#app`;
export const IOS_APP_ENTITY_ID = `${SITE_URL}/#ios-app`;
export const CREATOR_ENTITY_ID = `${SITE_URL}/#creator`;
export const ORGANIZATION_ENTITY_ID = `${SITE_URL}/#organization`;
export const SITE_TITLE =
  "Easy Seal - 免费在线电子印章制作与 PDF 本地盖章工具";
export const SITE_DESCRIPTION =
  "免费在线电子印章生成器与 PDF 签章工具。支持公司公章、合同专用章、财务章、发票章、个人私章制作，导出高清透明背景 PNG，并可直接拖拽到 PDF 文档盖章导出。100% 浏览器本地运行，文件不上传服务器，无需注册、无水印。";

export const SITE_KEYWORDS = [
  "电子印章制作",
  "在线印章生成器",
  "电子公章生成器",
  "免费电子印章",
  "透明背景印章",
  "PDF在线盖章",
  "PDF电子签章",
  "合同专用章制作",
  "财务专用章生成",
  "发票专用章制作",
  "个人私章生成器",
  "本地PDF盖章",
  "竣工图章",
  "图纸报审章",
  "报关专用章",
  "质检合格章",
  "藏书章",
  "骑缝章",
  "篆刻落款印",
  "Easy Seal",
];

export const BAIDU_SITE_VERIFICATION = "";

export const OG_IMAGE_URL = `${SITE_URL}/og-image.png`;

/**
 * Return the localized Open Graph banner URL for supported locales,
 * falling back to the default banner for Simplified Chinese.
 */
export function getOgImageUrl(locale?: string): string {
  if (locale === "ja" || locale === "ja_JP") {
    return `${SITE_URL}/og-image-ja.png`;
  }
  if (locale === "ko" || locale === "ko_KR") {
    return `${SITE_URL}/og-image-ko.png`;
  }
  if (locale === "en" || locale === "en_US") {
    return `${SITE_URL}/og-image-en.png`;
  }
  if (locale === "de" || locale === "de_DE") {
    return `${SITE_URL}/og-image-de.png`;
  }
  if (locale === "fr" || locale === "fr_FR") {
    return `${SITE_URL}/og-image-fr.png`;
  }
  if (locale === "zh-TW" || locale === "zh_TW") {
    return `${SITE_URL}/og-image-zh-tw.png`;
  }
  return OG_IMAGE_URL;
}

interface PageMetadataOptions {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
  noIndex?: boolean;
  /** hreflang map for pages that have translated equivalents. */
  languages?: Record<string, string>;
  /** Open Graph locale, defaults to zh_CN. */
  locale?: string;
  /** Open Graph object type, defaults to website. */
  openGraphType?: "website" | "article";
}

/**
 * Build an hreflang cluster for a Chinese/English page pair.
 * x-default points at the English page so non-Chinese visitors land on a
 * readable version; both language URLs are still declared explicitly.
 */
export function languageAlternates(
  zhPath: string,
  enPath: string,
): Record<string, string> {
  return {
    "zh-CN": `${SITE_URL}${zhPath}`,
    en: `${SITE_URL}${enPath}`,
    "x-default": `${SITE_URL}${enPath}`,
  };
}

export function pdfGuideHreflangAlternates(): Record<string, string> {
  return {
    "zh-CN": `${SITE_URL}${PDF_GUIDE_PATHS["zh-CN"]}`,
    "zh-TW": `${SITE_URL}${PDF_GUIDE_PATHS["zh-TW"]}`,
    "zh-HK": `${SITE_URL}${PDF_GUIDE_PATHS["zh-TW"]}`,
    ja: `${SITE_URL}${PDF_GUIDE_PATHS.ja}`,
    ko: `${SITE_URL}${PDF_GUIDE_PATHS.ko}`,
    en: `${SITE_URL}${PDF_GUIDE_PATHS.en}`,
    de: `${SITE_URL}${PDF_GUIDE_PATHS.de}`,
    fr: `${SITE_URL}${PDF_GUIDE_PATHS.fr}`,
    "x-default": `${SITE_URL}${PDF_GUIDE_PATHS.en}`,
  };
}

export function templatesIndexHreflangAlternates(): Record<string, string> {
  return {
    "zh-CN": `${SITE_URL}${TEMPLATES_INDEX_PATHS["zh-CN"]}`,
    "zh-TW": `${SITE_URL}${TEMPLATES_INDEX_PATHS["zh-TW"]}`,
    "zh-HK": `${SITE_URL}${TEMPLATES_INDEX_PATHS["zh-TW"]}`,
    ja: `${SITE_URL}${TEMPLATES_INDEX_PATHS.ja}`,
    ko: `${SITE_URL}${TEMPLATES_INDEX_PATHS.ko}`,
    en: `${SITE_URL}${TEMPLATES_INDEX_PATHS.en}`,
    de: `${SITE_URL}${TEMPLATES_INDEX_PATHS.de}`,
    fr: `${SITE_URL}${TEMPLATES_INDEX_PATHS.fr}`,
    "x-default": `${SITE_URL}${TEMPLATES_INDEX_PATHS.en}`,
  };
}

const EN_TEMPLATE_TOPIC_SLUGS = new Set([
  "company-seal",
  "personal-seal",
  "hong-kong-company-chop",
]);

const ZH_TW_ONLY_TEMPLATE_SLUGS = new Set([
  "taiwan-company-seal",
  "taiwan-invoice-seal",
  "tw-hk-office-stamps",
]);

export function templateTopicHreflangAlternates(
  slug: string,
): Record<string, string> {
  if (slug === "hong-kong-company-chop") {
    return {
      "zh-TW": `${SITE_URL}/zh-tw/templates/${slug}`,
      "zh-HK": `${SITE_URL}/zh-tw/templates/${slug}`,
      en: `${SITE_URL}/en/templates/${slug}`,
      "x-default": `${SITE_URL}/en/templates/${slug}`,
    };
  }
  if (ZH_TW_ONLY_TEMPLATE_SLUGS.has(slug)) {
    return {
      "zh-TW": `${SITE_URL}/zh-tw/templates/${slug}`,
      "zh-HK": `${SITE_URL}/zh-tw/templates/${slug}`,
      "x-default": `${SITE_URL}/zh-tw/templates/${slug}`,
    };
  }
  const hasEnglish = EN_TEMPLATE_TOPIC_SLUGS.has(slug);
  return {
    "zh-CN": `${SITE_URL}/templates/${slug}`,
    "zh-TW": `${SITE_URL}/zh-tw/templates/${slug}`,
    "zh-HK": `${SITE_URL}/zh-tw/templates/${slug}`,
    ...(hasEnglish ? { en: `${SITE_URL}/en/templates/${slug}` } : {}),
    "x-default": hasEnglish
      ? `${SITE_URL}/en/templates/${slug}`
      : `${SITE_URL}/templates/${slug}`,
  };
}

export function guidesIndexHreflangAlternates(): Record<string, string> {
  return {
    "zh-CN": `${SITE_URL}${GUIDES_INDEX_PATHS["zh-CN"]}`,
    "zh-TW": `${SITE_URL}${GUIDES_INDEX_PATHS["zh-TW"]}`,
    "zh-HK": `${SITE_URL}${GUIDES_INDEX_PATHS["zh-TW"]}`,
    ja: `${SITE_URL}${GUIDES_INDEX_PATHS.ja}`,
    ko: `${SITE_URL}${GUIDES_INDEX_PATHS.ko}`,
    en: `${SITE_URL}${GUIDES_INDEX_PATHS.en}`,
    de: `${SITE_URL}${GUIDES_INDEX_PATHS.de}`,
    fr: `${SITE_URL}${GUIDES_INDEX_PATHS.fr}`,
    "x-default": `${SITE_URL}${GUIDES_INDEX_PATHS.en}`,
  };
}

export function sharedGuideHreflangAlternates(
  slug: SharedGuideSlug,
): Record<string, string> {
  return {
    "zh-CN": `${SITE_URL}/guides/${slug}`,
    "zh-TW": `${SITE_URL}/zh-tw/guides/${slug}`,
    "zh-HK": `${SITE_URL}/zh-tw/guides/${slug}`,
    ja: `${SITE_URL}/ja/guides/${slug}`,
    ko: `${SITE_URL}/ko/guides/${slug}`,
    en: `${SITE_URL}/en/guides/${slug}`,
    de: `${SITE_URL}/de/guides/${slug}`,
    fr: `${SITE_URL}/fr/guides/${slug}`,
    "x-default": `${SITE_URL}/en/guides/${slug}`,
  };
}

export function batchPdfStampHreflangAlternates(): Record<string, string> {
  return {
    "zh-CN": `${SITE_URL}/guides/batch-pdf-stamp`,
    "zh-TW": `${SITE_URL}/zh-tw/guides/batch-pdf-stamp`,
    "zh-HK": `${SITE_URL}/zh-tw/guides/batch-pdf-stamp`,
    ja: `${SITE_URL}/ja/guides/batch-pdf-stamp`,
    ko: `${SITE_URL}/ko/guides/batch-pdf-stamp`,
    en: `${SITE_URL}/en/guides/batch-pdf-stamp`,
    de: `${SITE_URL}/de/guides/batch-pdf-stamp`,
    fr: `${SITE_URL}/fr/guides/batch-pdf-stamp`,
    "x-default": `${SITE_URL}/en/guides/batch-pdf-stamp`,
  };
}

export function stampBackgroundRemoverHreflangAlternates(): Record<
  string,
  string
> {
  return {
    "zh-CN": `${SITE_URL}/stamp-background-remover`,
    ja: `${SITE_URL}/ja/stamp-background-remover`,
    en: `${SITE_URL}/en/stamp-background-remover`,
    ko: `${SITE_URL}/ko/stamp-background-remover`,
    de: `${SITE_URL}/de/stamp-background-remover`,
    fr: `${SITE_URL}/fr/stamp-background-remover`,
    "x-default": `${SITE_URL}/en/stamp-background-remover`,
  };
}

export function enJaLocalizedPageAlternates(
  zhPath: string,
  enPath: string,
  jaPath: string,
  zhTwPath: string = `/zh-tw${zhPath}`,
  koPath: string = `/ko${zhPath}`,
): Record<string, string> {
  return {
    "zh-CN": `${SITE_URL}${zhPath}`,
    "zh-TW": `${SITE_URL}${zhTwPath}`,
    "zh-HK": `${SITE_URL}${zhTwPath}`,
    en: `${SITE_URL}${enPath}`,
    ja: `${SITE_URL}${jaPath}`,
    ko: `${SITE_URL}${koPath}`,
    "x-default": `${SITE_URL}${enPath}`,
  };
}

export function createPageMetadata({
  title,
  description,
  path,
  keywords,
  noIndex = false,
  languages,
  locale = "zh_CN",
  openGraphType = "website",
}: PageMetadataOptions): Metadata {
  const normalizedPath = path === "/" ? "/" : path.replace(/\/+$/, "");
  const url = normalizedPath === "/" ? SITE_URL : `${SITE_URL}${normalizedPath}`;
  const ogImageUrl = getOgImageUrl(locale);
  const fullTitle = `${title} | ${SITE_NAME}`;
  const effectiveNoIndex = noIndex;
  const filteredLanguages = effectiveNoIndex ? undefined : languages;

  return {
    title,
    description,
    keywords: keywords ?? SITE_KEYWORDS,
    alternates: {
      canonical: url,
      ...(filteredLanguages ? { languages: filteredLanguages } : {}),
    },
    openGraph: {
      type: openGraphType,
      locale,
      ...(locale === "zh_TW" ? { alternateLocale: ["zh_HK"] } : {}),
      url,
      siteName: SITE_NAME,
      title: fullTitle,
      description,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: fullTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [ogImageUrl],
    },
    robots: effectiveNoIndex
      ? { index: false, follow: true }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
          },
        },
  };
}

export interface FaqItem {
  question: string;
  answer: string;
}

export function getCreatorEntity() {
  const operator = process.env.NEXT_PUBLIC_SITE_OPERATOR?.trim() || "Easy Seal";
  return {
    "@type": "Person",
    "@id": CREATOR_ENTITY_ID,
    name: operator,
    url: GITHUB_REPO_URL,
    sameAs: [GITHUB_REPO_URL, IOS_APP_STORE_URL],
  };
}

export function getOrganizationEntity() {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ENTITY_ID,
    name: SITE_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/icon-512.png`,
    sameAs: [GITHUB_REPO_URL, IOS_APP_STORE_URL],
    founder: { "@id": CREATOR_ENTITY_ID },
    knowsAbout: [
      "Taiwan Company Big and Small Seals (公司大小章)",
      "Taiwan Uniform Invoice & Tax-Exempt Stamps (統一發票專用章)",
      "ROC Calendar Date Stamps (民國年日期章)",
      "Hong Kong Company Chop & Authorized Signature Stamps",
      "Dynamic PDF Approval Stamps",
      "AEC Construction Submittal Review Stamps",
      "AP Invoice Coding Stamps",
      "Bates Numbering and Legal Exhibit Stamps",
      "Client-Side Zero-Upload PDF Processing",
      "Vector-Safe PDF Stamp Flattening",
      "Kontierungsstempel and ZUGFeRD PDF/A-3 Invoices",
      "Transparent PNG Rubber Stamp Generation",
      "AutoCAD R12 DXF Laser Engraving Export",
      "Model Context Protocol (MCP) Electronic Seal Server",
      "Agent Skills (SKILL.md) Integration",
    ],
  };
}

export function getWebAppEntity(options: {
  locale: string;
  url: string;
  description: string;
  featureList: string[];
  screenshot?: string;
}) {
  const priceCurrency =
    options.locale === "ja"
      ? "JPY"
      : options.locale === "ko"
        ? "KRW"
        : options.locale === "de" || options.locale === "fr"
          ? "EUR"
          : options.locale === "en"
            ? "USD"
            : options.locale === "zh-TW"
              ? "TWD"
              : "CNY";

  return {
    "@type": ["WebApplication", "SoftwareApplication"],
    "@id": APP_ENTITY_ID,
    name: SITE_NAME,
    alternateName: ["EasySeal", "电子公章大师", "はんこ作成"],
    url: options.url,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any (Web Browser / Offline PWA)",
    browserRequirements: "Requires HTML5 Canvas and IndexedDB",
    inLanguage: ["zh-CN", "zh-TW", "ja", "ko", "en", "de", "fr"],
    isAccessibleForFree: true,
    license: "https://opensource.org/licenses/MIT",
    codeRepository: GITHUB_REPO_URL,
    sameAs: [GITHUB_REPO_URL, IOS_APP_STORE_URL],
    author: { "@id": CREATOR_ENTITY_ID },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency,
    },
    description: options.description,
    featureList: options.featureList,
    ...(options.screenshot ? { screenshot: options.screenshot } : {}),
  };
}

export function getIosAppEntity() {
  return {
    "@type": "MobileApplication",
    "@id": IOS_APP_ENTITY_ID,
    name: "电子公章大师 (EasySeal)",
    alternateName: [
      "EasySeal",
      "Seal Maker",
      "印章製作",
      "電子印鑑作成",
      "전자도장 만들기",
      "EasySeal: Stempel, PDF & Scan",
      "EasySeal : Tampon & PDF Scan",
    ],
    operatingSystem: "iOS",
    applicationCategory: "BusinessApplication",
    url: IOS_APP_STORE_URL,
    downloadUrl: IOS_APP_STORE_URL,
    installUrl: IOS_APP_STORE_URL,
    sameAs: IOS_APP_STORE_URL,
    author: { "@id": CREATOR_ENTITY_ID },
  };
}
