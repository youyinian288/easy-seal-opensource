import type { LanguageCode } from "@/store/useSettingStore";

/**
 * Small, client-safe path tables.
 *
 * Keep this module free of page copy: client components import it to build
 * language-aware links, and pulling the localized landing-page copy into the
 * editor or PDF bundle would be wasteful.
 */
export const LOCALE_HOME_PATHS: Record<LanguageCode, string> = {
  "zh-CN": "/",
  "zh-TW": "/zh-tw",
  ja: "/ja",
  ko: "/ko",
  en: "/en",
  de: "/de",
  fr: "/fr",
};

export const LOCALE_LABELS: Record<
  LanguageCode,
  { short: string; native: string }
> = {
  "zh-CN": { short: "简中", native: "简体中文" },
  "zh-TW": { short: "繁中", native: "繁體中文" },
  ja: { short: "日本語", native: "日本語" },
  ko: { short: "한국어", native: "한국어" },
  en: { short: "EN", native: "English" },
  de: { short: "DE", native: "Deutsch" },
  fr: { short: "FR", native: "Français" },
};

/**
 * Indexable tool landing pages. The simplified-Chinese pages keep their
 * original URLs; every other language gets a clean, language-prefixed URL so
 * the editor UI is no longer reachable only through `?lang=`.
 */
export const SEAL_EDITOR_PATHS: Record<LanguageCode, string> = {
  "zh-CN": "/seal-editor",
  "zh-TW": "/zh-tw/seal-editor",
  ja: "/ja/seal-editor",
  ko: "/ko/seal-editor",
  en: "/en/seal-editor",
  de: "/de/seal-editor",
  fr: "/fr/seal-editor",
};

export const PDF_TOOL_PATHS: Record<LanguageCode, string> = {
  "zh-CN": "/pdf",
  "zh-TW": "/zh-tw/pdf",
  ja: "/ja/pdf",
  ko: "/ko/pdf",
  en: "/en/pdf",
  de: "/de/pdf",
  fr: "/fr/pdf",
};

export const PDF_GUIDE_PATHS: Record<LanguageCode, string> = {
  "zh-CN": "/guides/pdf-stamp",
  "zh-TW": "/zh-tw/guides/pdf-stamp",
  ja: "/ja/guides/pdf-stamp",
  ko: "/ko/guides/pdf-stamp",
  en: "/en/guides/pdf-stamp",
  de: "/de/guides/pdf-stamp",
  fr: "/fr/guides/pdf-stamp",
};

export const BATCH_GUIDE_PATHS: Record<LanguageCode, string> = {
  "zh-CN": "/guides/batch-pdf-stamp",
  "zh-TW": "/zh-tw/guides/batch-pdf-stamp",
  en: "/en/guides/batch-pdf-stamp",
  ja: "/ja/guides/batch-pdf-stamp",
  ko: "/ko/guides/batch-pdf-stamp",
  de: "/de/guides/batch-pdf-stamp",
  fr: "/fr/guides/batch-pdf-stamp",
};

export const TEMPLATES_INDEX_PATHS: Record<LanguageCode, string> = {
  "zh-CN": "/templates",
  "zh-TW": "/zh-tw/templates",
  ja: "/ja/templates",
  ko: "/ko/templates",
  en: "/en/templates",
  de: "/de/templates",
  fr: "/fr/templates",
};

export const GUIDES_INDEX_PATHS: Record<LanguageCode, string> = {
  "zh-CN": "/guides",
  "zh-TW": "/zh-tw/guides",
  ja: "/ja/guides",
  ko: "/ko/guides",
  en: "/en/guides",
  de: "/de/guides",
  fr: "/fr/guides",
};

export const SHARED_CLIENT_ROUTES = new Set([
  "/seals",
  "/settings",
  "/about",
  "/feedback",
  "/privacy",
  "/terms",
  "/pdf-signer",
]);

const ROUTE_PREFIX_LOCALES: ReadonlyArray<readonly [string, LanguageCode]> = [
  ["/zh-tw", "zh-TW"],
  ["/ja", "ja"],
  ["/ko", "ko"],
  ["/en", "en"],
  ["/de", "de"],
  ["/fr", "fr"],
];

/**
 * Determine the canonical locale dictated by a route pathname.
 * Returns `null` for shared client-only routes whose UI follows the user's
 * persisted language preference.
 */
export function getRouteLocale(pathname: string | null | undefined): LanguageCode | null {
  const cleanPath = !pathname || pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  for (const [prefix, code] of ROUTE_PREFIX_LOCALES) {
    if (cleanPath === prefix || cleanPath.startsWith(`${prefix}/`)) {
      return code;
    }
  }
  if (SHARED_CLIENT_ROUTES.has(cleanPath)) {
    return null;
  }
  return "zh-CN";
}

export const SHARED_GUIDE_SLUGS = [
  "stamp-background-removal",
  "cross-page-seal",
  "electronic-seal-validity",
] as const;

export type SharedGuideSlug = (typeof SHARED_GUIDE_SLUGS)[number];

export function guideArticlePathForLocale(
  slug: SharedGuideSlug,
  locale: LanguageCode,
): string {
  if (locale === "zh-CN") return `/guides/${slug}`;
  if (locale === "zh-TW") return `/zh-tw/guides/${slug}`;
  if (locale === "ja") return `/ja/guides/${slug}`;
  if (locale === "ko") return `/ko/guides/${slug}`;
  if (locale === "en") return `/en/guides/${slug}`;
  if (locale === "de") return `/de/guides/${slug}`;
  if (locale === "fr") return `/fr/guides/${slug}`;
  return GUIDES_INDEX_PATHS[locale];
}

export interface FooterTemplateTopicLink {
  slug: string;
  name: string;
}

export const FOOTER_TEMPLATE_TOPICS: Record<
  LanguageCode,
  FooterTemplateTopicLink[]
> = {
  "zh-CN": [
    { slug: "company-seal", name: "公司公章生成器" },
    { slug: "contract-seal", name: "合同专用章制作" },
    { slug: "invoice-seal", name: "发票专用章制作" },
    { slug: "finance-seal", name: "财务专用章生成" },
    { slug: "personal-seal", name: "个人姓名印章生成" },
    { slug: "inspection-seal", name: "质检合格章 / 作废章" },
  ],
  "zh-TW": [
    { slug: "taiwan-company-seal", name: "台灣公司大小章（8分/9分/1吋）" },
    { slug: "taiwan-invoice-seal", name: "台灣統一發票章 / 免用發票章" },
    { slug: "hong-kong-company-chop", name: "香港公司印章（小圓章 / 條形章）" },
    { slug: "tw-hk-office-stamps", name: "台港民國日期章 / 雙語狀態章" },
    { slug: "contract-seal", name: "合約專用章製作" },
    { slug: "personal-seal", name: "個人姓名私章 / 負責人小章" },
  ],
  ja: [
    { slug: "mitomein", name: "認印・丸印（名字ハンコ）" },
    { slug: "date-stamp", name: "日付印（データ印・令和対応）" },
    { slug: "kakuin", name: "会社角印・社印・社判" },
    { slug: "address-stamp", name: "横判・住所印（インボイス対応）" },
    { slug: "approval-circulation", name: "社内回覧枠・承認印・代理印" },
    { slug: "business-stamp", name: "請求書在中・社外秘スタンプ" },
    { slug: "rakkan-seal", name: "篆書印・落款印・蔵書印" },
    { slug: "teacher-hanamaru", name: "先生向けデジタルはなまる" },
    { slug: "katakana-hanko", name: "カタカナ・外国人向け認印" },
    { slug: "mac-hanko", name: "Mac対応 電子印鑑" },
    { slug: "excel-word-stamp", name: "Excel・Word用 透過PNG" },
  ],
  ko: [
    { slug: "corporate-seal", name: "법인인감 · 사용인감" },
    { slug: "name-seal", name: "성명인 · 개인 도장" },
    { slug: "approval-stamp", name: "결재인 · 업무 스탬프" },
    { slug: "business-plate", name: "사업자명판 · 접수인" },
    { slug: "calligraphy-seal", name: "전서체 · 낙관 인장" },
  ],
  en: [
    { slug: "dynamic-approval-stamp", name: "Dynamic Approval Stamps" },
    { slug: "aec-drawing-review-stamp", name: "AEC Drawing Review Stamp" },
    { slug: "invoice-coding-stamp", name: "AP Invoice Coding Stamp" },
    { slug: "received-date-stamp", name: "Received & Date Stamps" },
    { slug: "hong-kong-company-chop", name: "Hong Kong Company Chop" },
    { slug: "company-seal", name: "Company Seal Maker" },
  ],
  de: [
    { slug: "kontierungsstempel", name: "Kontierungsstempel PDF" },
    { slug: "firmenstempel", name: "Firmenstempel D-A-CH" },
    { slug: "eingangsstempel", name: "Eingangsstempel mit Datum" },
    { slug: "status-stempel", name: "Prüf- & Buchungsstempel" },
    { slug: "praxisstempel", name: "Praxisstempel & Arztstempel" },
  ],
  fr: [
    { slug: "cachet-entreprise", name: "Cachet commercial (France)" },
    { slug: "code-ape-naf-2027", name: "Code APE / NAF 2025–2027" },
    { slug: "cachet-belgique-quebec", name: "Belgique (BCE) & Québec" },
    { slug: "tampon-dateur", name: "Tampon dateur & Bon pour accord" },
    { slug: "micro-entrepreneur-association", name: "Micro-entrepreneur & Asso 1901" },
  ],
};

/** The seal library is not translated yet; keep the UI language via query. */
export function sealsPathForLocale(locale: LanguageCode): string {
  return locale === "zh-CN" ? "/seals" : `/seals?lang=${locale}`;
}

export function feedbackPathForLocale(locale: LanguageCode): string {
  return locale === "zh-CN" ? "/feedback" : `/feedback?lang=${locale}`;
}

export function settingsPathForLocale(locale: LanguageCode): string {
  return locale === "zh-CN" ? "/settings" : `/settings?lang=${locale}`;
}

export function aboutPathForLocale(locale: LanguageCode): string {
  if (locale === "zh-TW") return "/zh-tw/about";
  if (locale === "en" || locale === "de" || locale === "fr") return "/en/about";
  if (locale === "ja") return "/ja/about";
  if (locale === "ko") return "/ko/about";
  return "/about";
}

export function privacyPathForLocale(locale: LanguageCode): string {
  if (locale === "zh-TW") return "/zh-tw/privacy";
  if (locale === "en" || locale === "de" || locale === "fr") return "/en/privacy";
  if (locale === "ja") return "/ja/privacy";
  if (locale === "ko") return "/ko/privacy";
  return "/privacy";
}

export function termsPathForLocale(locale: LanguageCode): string {
  if (locale === "zh-TW") return "/zh-tw/terms";
  if (locale === "en" || locale === "de" || locale === "fr") return "/en/terms";
  if (locale === "ja") return "/ja/terms";
  if (locale === "ko") return "/ko/terms";
  return "/terms";
}

export function aiPathForLocale(locale: LanguageCode): string {
  return locale === "zh-CN" ? "/ai" : "/en/ai";
}

export const STAMP_REMOVER_PATHS: Record<LanguageCode, string> = {
  "zh-CN": "/stamp-background-remover",
  "zh-TW": "/zh-tw/seal-editor?mode=cutout",
  ja: "/ja/stamp-background-remover",
  ko: "/ko/stamp-background-remover",
  en: "/en/stamp-background-remover",
  de: "/de/stamp-background-remover",
  fr: "/fr/stamp-background-remover",
};

const ZH_CN_TEMPLATE_SLUGS = new Set([
  "company-seal",
  "contract-seal",
  "invoice-seal",
  "finance-seal",
  "personal-seal",
  "inspection-seal",
]);

export const TEMPLATE_SLUGS_BY_LOCALE: Record<LanguageCode, ReadonlySet<string>> = {
  "zh-CN": ZH_CN_TEMPLATE_SLUGS,
  "zh-TW": new Set([
    ...ZH_CN_TEMPLATE_SLUGS,
    "taiwan-company-seal",
    "taiwan-invoice-seal",
    "hong-kong-company-chop",
    "tw-hk-office-stamps",
  ]),
  en: new Set([
    "dynamic-approval-stamp",
    "aec-drawing-review-stamp",
    "invoice-coding-stamp",
    "received-date-stamp",
    "company-seal",
    "personal-seal",
    "hong-kong-company-chop",
  ]),
  ja: new Set([
    "mitomein",
    "date-stamp",
    "kakuin",
    "business-stamp",
    "rakkan-seal",
    "address-stamp",
    "approval-circulation",
    "teacher-hanamaru",
    "katakana-hanko",
    "mac-hanko",
    "excel-word-stamp",
  ]),
  ko: new Set([
    "corporate-seal",
    "name-seal",
    "approval-stamp",
    "business-plate",
    "calligraphy-seal",
  ]),
  de: new Set([
    "kontierungsstempel",
    "firmenstempel",
    "eingangsstempel",
    "status-stempel",
    "praxisstempel",
  ]),
  fr: new Set([
    "cachet-entreprise",
    "code-ape-naf-2027",
    "cachet-belgique-quebec",
    "tampon-dateur",
    "micro-entrepreneur-association",
  ]),
};

const COMMON_GUIDE_SLUGS = [
  "pdf-stamp",
  "batch-pdf-stamp",
  "stamp-background-removal",
  "cross-page-seal",
  "electronic-seal-validity",
] as const;

export const GUIDE_SLUGS_BY_LOCALE: Record<LanguageCode, ReadonlySet<string>> = {
  "zh-CN": new Set(COMMON_GUIDE_SLUGS),
  "zh-TW": new Set([...COMMON_GUIDE_SLUGS, "tw-hk-seal-size-guide"]),
  en: new Set([
    ...COMMON_GUIDE_SLUGS,
    "adobe-acrobat-stamp-alternative",
    "bates-stamp-pdf",
    "bluebeam-stamp-alternative",
    "flatten-pdf-stamp",
    "pdf-stamp-mac",
    "svg-dxf-stamp-maker",
    "verify-zero-upload-devtools",
    "acrobat-dynamic-stamp-not-working",
    "acrobat-custom-stamps-missing",
  ]),
  ja: new Set(COMMON_GUIDE_SLUGS),
  ko: new Set(COMMON_GUIDE_SLUGS),
  de: new Set([...COMMON_GUIDE_SLUGS, "zugferd-kontierungsstempel"]),
  fr: new Set(COMMON_GUIDE_SLUGS),
};

const LOCALIZED_HOME_SET = new Set(Object.values(LOCALE_HOME_PATHS));
const SEAL_EDITOR_SET = new Set(Object.values(SEAL_EDITOR_PATHS));
const PDF_TOOL_SET = new Set(Object.values(PDF_TOOL_PATHS));
const PDF_GUIDE_SET = new Set(Object.values(PDF_GUIDE_PATHS));
const TEMPLATES_INDEX_SET = new Set(Object.values(TEMPLATES_INDEX_PATHS));
const GUIDES_INDEX_SET = new Set(Object.values(GUIDES_INDEX_PATHS));
const SHARED_GUIDE_SET = new Set<string>(SHARED_GUIDE_SLUGS);
const ABOUT_PATHS = new Set(["/about", "/zh-tw/about", "/en/about", "/ja/about", "/ko/about"]);
const AI_PATHS = new Set(["/ai", "/en/ai"]);
const PRIVACY_PATHS = new Set(["/privacy", "/zh-tw/privacy", "/en/privacy", "/ja/privacy", "/ko/privacy"]);
const TERMS_PATHS = new Set(["/terms", "/zh-tw/terms", "/en/terms", "/ja/terms", "/ko/terms"]);
const JA_SPECIAL_PATHS = new Set(["/ja/security", "/ja/tokushoho"]);
const STAMP_REMOVER_SET = new Set([
  "/stamp-background-remover",
  "/en/stamp-background-remover",
  "/ja/stamp-background-remover",
  "/de/stamp-background-remover",
  "/fr/stamp-background-remover",
  "/ko/stamp-background-remover",
]);

export type WorkspaceFamily = "seal-editor" | "pdf-signer";

export function homePathForLocale(locale: LanguageCode): string {
  return LOCALE_HOME_PATHS[locale] ?? "/";
}

export function pdfPathForLocale(locale: LanguageCode): string {
  return PDF_TOOL_PATHS[locale] ?? "/pdf";
}

export function templatesPathForLocale(locale: LanguageCode, slug?: string): string {
  const index = TEMPLATES_INDEX_PATHS[locale] ?? "/templates";
  if (slug && TEMPLATE_SLUGS_BY_LOCALE[locale]?.has(slug)) {
    return `${index}/${slug}`;
  }
  return index;
}

export function guidesPathForLocale(
  locale: LanguageCode,
  slug?: SharedGuideSlug | "pdf-stamp" | "batch-pdf-stamp",
): string {
  if (!slug) return GUIDES_INDEX_PATHS[locale] ?? "/guides";
  if (slug === "pdf-stamp") return PDF_GUIDE_PATHS[locale] ?? "/guides/pdf-stamp";
  if (slug === "batch-pdf-stamp") return BATCH_GUIDE_PATHS[locale] ?? "/guides/batch-pdf-stamp";
  return guideArticlePathForLocale(slug, locale);
}

export function stampRemoverPathForLocale(locale: LanguageCode): string {
  return STAMP_REMOVER_PATHS[locale] ?? "/stamp-background-remover";
}

export function sealEditorPathForLocale(
  locale: LanguageCode,
  options?: {
    id?: number | "new";
    template?: number | string;
    preset?: string;
    mode?: string;
    returnTo?: string | null;
  },
): string {
  const base = SEAL_EDITOR_PATHS[locale] ?? "/seal-editor";
  if (!options) return base;
  const params = new URLSearchParams();
  if (options.id !== undefined) params.set("id", String(options.id));
  if (options.template !== undefined && options.template !== "") {
    params.set("template", String(options.template));
  }
  if (options.preset) params.set("preset", options.preset);
  if (options.mode) params.set("mode", options.mode);
  if (options.returnTo) params.set("returnTo", options.returnTo);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function pdfSignerPathForLocale(
  locale: LanguageCode,
  options?: {
    id?: number | string;
    returnTo?: string | null;
    forceLangParam?: boolean;
  },
): string {
  const params = new URLSearchParams();
  if (options?.id !== undefined && options.id !== "") {
    params.set("id", String(options.id));
  }
  if (locale !== "zh-CN" || options?.forceLangParam) {
    params.set("lang", locale);
  }
  if (options?.returnTo) {
    params.set("returnTo", options.returnTo);
  }
  const qs = params.toString();
  return qs ? `/pdf-signer?${qs}` : "/pdf-signer";
}

export function getWorkspaceFamily(pathname: string | null | undefined): WorkspaceFamily | null {
  if (!pathname) return null;
  const cleanPath = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  if (SEAL_EDITOR_SET.has(cleanPath)) return "seal-editor";
  if (cleanPath === "/pdf-signer") return "pdf-signer";
  return null;
}

export function isKnownAppPathname(pathname: string | null | undefined): boolean {
  if (!pathname || !pathname.startsWith("/")) return false;
  const cleanPath = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
  if (
    LOCALIZED_HOME_SET.has(cleanPath) ||
    SEAL_EDITOR_SET.has(cleanPath) ||
    PDF_TOOL_SET.has(cleanPath) ||
    PDF_GUIDE_SET.has(cleanPath) ||
    TEMPLATES_INDEX_SET.has(cleanPath) ||
    GUIDES_INDEX_SET.has(cleanPath) ||
    SHARED_CLIENT_ROUTES.has(cleanPath) ||
    ABOUT_PATHS.has(cleanPath) ||
    AI_PATHS.has(cleanPath) ||
    PRIVACY_PATHS.has(cleanPath) ||
    TERMS_PATHS.has(cleanPath) ||
    JA_SPECIAL_PATHS.has(cleanPath) ||
    STAMP_REMOVER_SET.has(cleanPath)
  ) {
    return true;
  }

  const tplMatch = /^\/(?:(en|zh-tw|ja|ko|de|fr)\/)?templates\/([^/]+)$/.exec(cleanPath);
  if (tplMatch) {
    const prefix = tplMatch[1];
    const slug = tplMatch[2];
    const loc = prefix ? getRouteLocale(`/${prefix}`) : "zh-CN";
    return Boolean(loc && TEMPLATE_SLUGS_BY_LOCALE[loc]?.has(slug));
  }

  const guideMatch = /^\/(?:(en|zh-tw|ja|ko|de|fr)\/)?guides\/([^/]+)$/.exec(cleanPath);
  if (guideMatch) {
    const prefix = guideMatch[1];
    const slug = guideMatch[2];
    const loc = prefix ? getRouteLocale(`/${prefix}`) : "zh-CN";
    return Boolean(loc && GUIDE_SLUGS_BY_LOCALE[loc]?.has(slug));
  }

  return false;
}

function localizeNestedReturnTo(rawReturnTo: string, nextLang: LanguageCode): string | null {
  if (!rawReturnTo.startsWith("/") || rawReturnTo.startsWith("//")) return null;
  try {
    const parsed = new URL(rawReturnTo, "https://easyseal.local");
    if (parsed.origin !== "https://easyseal.local") return null;
    const cleanReturnPath = parsed.pathname === "/" ? "/" : parsed.pathname.replace(/\/+$/, "");
    if (!isKnownAppPathname(cleanReturnPath)) return null;
    const returnLocale = getRouteLocale(cleanReturnPath) ?? undefined;
    const mapped = resolveLanguageTargetPath(
      cleanReturnPath,
      returnLocale,
      nextLang,
      parsed.search,
    );
    if (mapped) return mapped;
    return parsed.search ? `${cleanReturnPath}${parsed.search}` : cleanReturnPath;
  } catch {
    return null;
  }
}

export function resolveLanguageTargetPath(
  pathname: string | null | undefined,
  locale: LanguageCode | undefined,
  nextLang: LanguageCode,
  currentSearch?: string,
): string | null {
  if (!pathname) {
    return locale ? LOCALE_HOME_PATHS[nextLang] : null;
  }
  const cleanPath = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");

  if (cleanPath === "/seals") {
    return sealsPathForLocale(nextLang);
  }
  if (cleanPath === "/settings") {
    return settingsPathForLocale(nextLang);
  }
  if (cleanPath === "/feedback") {
    return feedbackPathForLocale(nextLang);
  }
  if (cleanPath === "/pdf-signer") {
    const params = new URLSearchParams(currentSearch ?? "");
    const rawReturnTo = params.get("returnTo");
    if (rawReturnTo) {
      const localizedReturnTo = localizeNestedReturnTo(rawReturnTo, nextLang);
      if (localizedReturnTo) params.set("returnTo", localizedReturnTo);
      else params.delete("returnTo");
    }
    if (nextLang === "zh-CN") params.delete("lang");
    else params.set("lang", nextLang);
    const qs = params.toString();
    return qs ? `/pdf-signer?${qs}` : "/pdf-signer";
  }

  if (SEAL_EDITOR_SET.has(cleanPath)) {
    const base = SEAL_EDITOR_PATHS[nextLang];
    if (currentSearch) {
      const params = new URLSearchParams(currentSearch);
      params.delete("lang");
      const rawReturnTo = params.get("returnTo");
      if (rawReturnTo) {
        const localizedReturnTo = localizeNestedReturnTo(rawReturnTo, nextLang);
        if (localizedReturnTo) params.set("returnTo", localizedReturnTo);
        else params.delete("returnTo");
      }
      const qs = params.toString();
      return qs ? `${base}?${qs}` : base;
    }
    return base;
  }
  if (PDF_TOOL_SET.has(cleanPath)) {
    return PDF_TOOL_PATHS[nextLang];
  }
  if (STAMP_REMOVER_SET.has(cleanPath)) {
    return STAMP_REMOVER_PATHS[nextLang];
  }
  if (PDF_GUIDE_SET.has(cleanPath)) {
    return PDF_GUIDE_PATHS[nextLang];
  }
  if (GUIDES_INDEX_SET.has(cleanPath)) {
    return GUIDES_INDEX_PATHS[nextLang];
  }
  const guideMatch = /^\/(?:(?:en|zh-tw|ja|ko|de|fr)\/)?guides\/([^/]+)$/.exec(
    cleanPath,
  );
  if (guideMatch) {
    const slug = guideMatch[1];
    if (SHARED_GUIDE_SET.has(slug)) {
      return guideArticlePathForLocale(
        slug as SharedGuideSlug,
        nextLang,
      );
    }
    if (slug === "batch-pdf-stamp") {
      return BATCH_GUIDE_PATHS[nextLang] ?? GUIDES_INDEX_PATHS[nextLang];
    }
    if (GUIDE_SLUGS_BY_LOCALE[nextLang]?.has(slug)) {
      const prefix = nextLang === "zh-CN" ? "" : LOCALE_HOME_PATHS[nextLang];
      return `${prefix}/guides/${slug}`;
    }
    return GUIDES_INDEX_PATHS[nextLang];
  }
  if (TEMPLATES_INDEX_SET.has(cleanPath)) {
    return TEMPLATES_INDEX_PATHS[nextLang];
  }
  const tplMatch = /^\/(?:(?:en|zh-tw|ja|ko|de|fr)\/)?templates\/([^/]+)$/.exec(
    cleanPath,
  );
  if (tplMatch) {
    const slug = tplMatch[1];
    return templatesPathForLocale(nextLang, slug);
  }
  if (ABOUT_PATHS.has(cleanPath)) {
    const target = aboutPathForLocale(nextLang);
    return target === cleanPath ? null : target;
  }
  if (AI_PATHS.has(cleanPath)) {
    const target = aiPathForLocale(nextLang);
    return target === cleanPath ? null : target;
  }
  if (PRIVACY_PATHS.has(cleanPath)) {
    const target = privacyPathForLocale(nextLang);
    return target === cleanPath ? null : target;
  }
  if (TERMS_PATHS.has(cleanPath)) {
    const target = termsPathForLocale(nextLang);
    return target === cleanPath ? null : target;
  }
  if (JA_SPECIAL_PATHS.has(cleanPath)) {
    return nextLang === "ja" ? cleanPath : LOCALE_HOME_PATHS[nextLang];
  }
  if (locale || LOCALIZED_HOME_SET.has(cleanPath)) {
    return LOCALE_HOME_PATHS[nextLang];
  }
  return null;
}
