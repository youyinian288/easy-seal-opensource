import type { Metadata } from "next";
import type { LanguageCode } from "@/store/useSettingStore";
import {
  APP_ENTITY_ID,
  CREATOR_ENTITY_ID,
  createPageMetadata,
  SITE_URL,
  type FaqItem,
} from "@/lib/seo";
import { LOCALE_HOME_PATHS, PDF_TOOL_PATHS, SEAL_EDITOR_PATHS } from "@/lib/locale-paths";

export interface ToolStep {
  title: string;
  detail: string;
}

export interface SealEditorLandingContent {
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  ogLocale: string;
  homeLabel: string;
  breadcrumbLabel: string;
  appName: string;
  badge: string;
  h1: string;
  intro: string;
  templatesHeading: string;
  stepsHeading: string;
  steps: ToolStep[];
  faqsHeading: string;
  faqs: FaqItem[];
  nextHeading: string;
  templatesCta: string;
  guideCta: string;
  pdfCta: string;
  sealsCta: string;
  allGuidesCta: string;
  alternateLabel: string;
}

export interface PdfToolLandingContent {
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  ogLocale: string;
  homeLabel: string;
  breadcrumbLabel: string;
  appName: string;
  badge: string;
  h1: string;
  managerIntro: string;
  /** Label of the primary picker button (it opens the workspace after import). */
  primaryCta: string;
  /** One-line privacy reassurance next to the primary button. */
  primaryNote: string;
  stepsHeading: string;
  steps: ToolStep[];
  faqsHeading: string;
  faqs: FaqItem[];
  nextHeading: string;
  editorCta: string;
  guideCta: string;
  templatesCta: string;
  sealsCta: string;
  alternateLabel: string;
}

/**
 * hreflang cluster for a tool that exists in all five UI languages.
 *
 * Every page declares the full set (including itself) so the cluster is
 * symmetric. x-default points at English, matching the template-directory and
 * template-detail clusters.
 */
export function toolHreflangAlternates(
  paths: Record<LanguageCode, string>,
  defaultLocale: LanguageCode = "en",
): Record<string, string> {
  return {
    "zh-CN": `${SITE_URL}${paths["zh-CN"]}`,
    "zh-TW": `${SITE_URL}${paths["zh-TW"]}`,
    "zh-HK": `${SITE_URL}${paths["zh-TW"]}`,
    ja: `${SITE_URL}${paths.ja}`,
    ko: `${SITE_URL}${paths.ko}`,
    en: `${SITE_URL}${paths.en}`,
    de: `${SITE_URL}${paths.de}`,
    fr: `${SITE_URL}${paths.fr}`,
    "x-default": `${SITE_URL}${paths[defaultLocale]}`,
  };
}

export type ToolPageKind = "seal-editor" | "pdf";

export function createToolPageMetadata(
  kind: ToolPageKind,
  locale: LanguageCode,
): Metadata {
  if (kind === "seal-editor") {
    const content = SEAL_EDITOR_LANDING_CONTENT[locale];
    return createPageMetadata({
      title: content.seoTitle,
      description: content.seoDescription,
      path: SEAL_EDITOR_PATHS[locale],
      keywords: content.seoKeywords,
      locale: content.ogLocale,
      languages: toolHreflangAlternates(SEAL_EDITOR_PATHS),
    });
  }

  const content = PDF_TOOL_LANDING_CONTENT[locale];
  return createPageMetadata({
    title: content.seoTitle,
    description: content.seoDescription,
    path: PDF_TOOL_PATHS[locale],
    keywords: content.seoKeywords,
    locale: content.ogLocale,
    languages: toolHreflangAlternates(PDF_TOOL_PATHS),
  });
}

const offersCurrency = (locale: LanguageCode) =>
  locale === "ja"
    ? "JPY"
    : locale === "ko"
      ? "KRW"
      : locale === "de" || locale === "fr"
        ? "EUR"
        : locale === "en"
          ? "USD"
          : locale === "zh-TW"
            ? "TWD"
            : "CNY";

export function getSealEditorJsonLd(locale: LanguageCode) {
  const content = SEAL_EDITOR_LANDING_CONTENT[locale];
  const url = `${SITE_URL}${SEAL_EDITOR_PATHS[locale]}`;
  const homeUrl = `${SITE_URL}${LOCALE_HOME_PATHS[locale]}`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: content.homeLabel, item: homeUrl },
          { "@type": "ListItem", position: 2, name: content.breadcrumbLabel, item: url },
        ],
      },
      {
        "@type": "WebApplication",
        "@id": `${url}#app`,
        name: content.appName,
        url,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Any (Web Browser)",
        browserRequirements: "Requires HTML5 Canvas and IndexedDB",
        inLanguage: locale,
        isAccessibleForFree: true,
        isPartOf: { "@id": APP_ENTITY_ID },
        author: { "@id": CREATOR_ENTITY_ID },
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: offersCurrency(locale),
        },
        description: content.seoDescription,
        featureList: [
          ...content.steps.map((step) => step.title),
          ...(
            {
              "zh-CN": [
                "多页 PDF 骑缝章自动切分与右边缘对齐",
                "最多 200 份 PDF 批量盖章并打包 ZIP 本地下载（Web Pro 解锁）",
              ],
              "zh-TW": [
                "台灣大小章（5分/6分/8分/9分/1吋）、統一發票章、民國年日期章與香港 Company Chop / 簽名條形章 1:1 比例",
                "多頁 PDF 騎縫章自動切分、Vector-Safe 扁平化防刪，以及最多 200 份 PDF 批次蓋章打包 ZIP",
              ],
              ja: [
                "和暦（令和）自動日付・実寸mmサイズ・300/600dpi透過PNG＆クリップボードコピー",
                "無料3件・Web Pro最大200件のPDF一括押印（ZIP書き出し）・印影固定（フラット化）に対応",
              ],
              ko: [
                "여러 페이지 PDF 간인 자동 분할 및 우측 정렬",
                "최대 200개 PDF 일괄 날인 및 ZIP 내보내기(Web Pro 잠금 해제)",
              ],
              en: [
                "1:1 inch/mm physical stamp sizing & interactive AP/AEC table stamps",
                "Local batch stamping for up to 200 PDFs with ZIP export (with Web Pro)",
              ],
              de: [
                "Interaktive Kontierungsstempel (60×40 mm) & D-A-CH Firmenstempel im Maßstab 1:1",
                "Lokales Stapelstempeln bis zu 200 PDFs als ZIP (mit Web Pro)",
              ],
              fr: [
                "Cachet commercial 1:1 (SIRET, APE 2027, BCE 0/1) & tampons dateurs bicolores",
                "Tamponnage par lot jusqu'à 200 PDF en ZIP local (avec Web Pro)",
              ],
            } satisfies Record<LanguageCode, string[]>
          )[locale],
        ],
      },
      {
        "@type": "HowTo",
        "@id": `${url}#howto`,
        name: content.stepsHeading,
        description: content.intro,
        inLanguage: locale,
        step: content.steps.map((step, index) => ({
          "@type": "HowToStep",
          position: index + 1,
          name: step.title,
          text: step.detail,
          url,
        })),
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        inLanguage: locale,
        mainEntity: content.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  };
}

export function getPdfToolJsonLd(locale: LanguageCode) {
  const content = PDF_TOOL_LANDING_CONTENT[locale];
  const url = `${SITE_URL}${PDF_TOOL_PATHS[locale]}`;
  const homeUrl = `${SITE_URL}${LOCALE_HOME_PATHS[locale]}`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: content.homeLabel, item: homeUrl },
          { "@type": "ListItem", position: 2, name: content.breadcrumbLabel, item: url },
        ],
      },
      {
        "@type": "WebApplication",
        "@id": `${url}#app`,
        name: content.appName,
        url,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Any (Web Browser)",
        browserRequirements: "Requires HTML5 Canvas, pdf.js and IndexedDB",
        inLanguage: locale,
        isAccessibleForFree: true,
        isPartOf: { "@id": APP_ENTITY_ID },
        author: { "@id": CREATOR_ENTITY_ID },
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: offersCurrency(locale),
        },
        description: content.seoDescription,
        featureList: [
          ...content.steps.map((step) => step.title),
          ...(
            {
              "zh-CN": [
                "多页 PDF 骑缝章自动切分与右边缘对齐",
                "最多 200 份 PDF 批量盖章并打包 ZIP 本地下载（Web Pro 解锁）",
              ],
              "zh-TW": [
                "台灣大小章（5分/6分/8分/9分/1吋）、統一發票章、民國年日期章與香港 Company Chop / 簽名條形章 1:1 比例",
                "多頁 PDF 騎縫章自動切分、Vector-Safe 扁平化防刪，以及最多 200 份 PDF 批次蓋章打包 ZIP",
              ],
              ja: [
                "和暦（令和）自動日付・実寸mmサイズ・300/600dpi透過PNG＆クリップボードコピー",
                "無料3件・Web Pro最大200件のPDF一括押印（ZIP書き出し）・印影固定（フラット化）に対応",
              ],
              ko: [
                "여러 페이지 PDF 간인 자동 분할 및 우측 정렬",
                "최대 200개 PDF 일괄 날인 및 ZIP 내보내기(Web Pro 잠금 해제)",
              ],
              en: [
                "1:1 inch/mm physical scale PDF placement with Multiply ink blending",
                "Local batch stamping for up to 200 PDFs with ZIP export (with Web Pro)",
              ],
              de: [
                "1:1 Millimeter-Platzierung auf PDF mit Multiplizieren-Mischmodus (DSGVO-konform)",
                "Lokales Stapelstempeln bis zu 200 PDFs als ZIP (mit Web Pro)",
              ],
              fr: [
                "Placement 1:1 en mm sur PDF avec fusion Produit (Multiply) sans upload",
                "Tamponnage par lot jusqu'à 200 PDF en ZIP local (avec Web Pro)",
              ],
            } satisfies Record<LanguageCode, string[]>
          )[locale],
        ],
      },
      {
        "@type": "HowTo",
        "@id": `${url}#howto`,
        name: content.stepsHeading,
        description: content.managerIntro,
        inLanguage: locale,
        step: content.steps.map((step, index) => ({
          "@type": "HowToStep",
          position: index + 1,
          name: step.title,
          text: step.detail,
          url,
        })),
      },
      {
        "@type": "FAQPage",
        "@id": `${url}#faq`,
        inLanguage: locale,
        mainEntity: content.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: { "@type": "Answer", text: faq.answer },
        })),
      },
    ],
  };
}

export const SEAL_EDITOR_LANDING_CONTENT: Record<
  LanguageCode,
  SealEditorLandingContent
> = {
  "zh-CN": {
    seoTitle: "在线电子印章生成器 - 公章/合同章/私章免费制作",
    seoDescription:
      "免费在线电子印章编辑器，实时预览并自定义圆形公司公章、合同专用章、带税号椭圆发票章、财务专用章、质检合格章与个人姓名方章，支持调节字体、字距、1:1 实体毫米尺寸与印泥质感，免登录无水印导出 300 DPI 高清透明背景 PNG 或直接本地给 PDF 盖章。",
    seoKeywords: [
      "在线电子印章生成器",
      "电子公章制作",
      "透明背景印章生成",
      "合同专用章生成器",
      "发票专用章制作",
      "个人姓名方章",
    ],
    ogLocale: "zh_CN",
    homeLabel: "首页",
    breadcrumbLabel: "在线电子印章生成器",
    appName: "Easy Seal 在线电子印章生成器",
    badge: "浏览器本地运行 · 文件不上传服务器 · 免费无水印",
    h1: "在线电子印章生成器",
    intro:
      "免费制作公司公章、合同专用章、财务章、发票章、个人姓名章与质检章。支持自定义文字、字体、编码、五角星、边框宽度与印泥颜色，导出高清透明背景 PNG，或保存后直接给 PDF 文档本地盖章。所有数据只保存在当前浏览器。",
    templatesHeading: "可以制作哪些电子印章",
    stepsHeading: "3 步完成一枚电子印章",
    steps: [
      {
        title: "选择模板或新建空白印章",
        detail:
          "从公司公章、合同专用章、发票章、财务章、个人姓名章或质检章模板开始，也可以新建空白画布，自定义形状、文字与边框。",
      },
      {
        title: "调整文字、编码与排版",
        detail:
          "修改印章名称、副文字、底部编号、字体、字号、字距、颜色和五角星，实时预览弧形或竖排效果。",
      },
      {
        title: "保存印章或导出透明 PNG",
        detail:
          "保存到本地印章库后可反复使用；也可以直接导出 2x 透明背景 PNG，或保存后进入 PDF 工作台完成本地盖章。",
      },
    ],
    faqsHeading: "常见问题",
    faqs: [
      {
        question: "在线制作电子印章需要注册或付费吗？",
        answer:
          "不需要。Easy Seal 免注册、免登录、完全免费，导出的透明背景 PNG 和盖章后的 PDF 都不带水印，也没有每日导出次数限制。",
      },
      {
        question: "印章编辑器和 PDF 文件会上传到服务器吗？",
        answer:
          "不会。印章绘制使用浏览器 Canvas，PDF 预览与写入使用 pdf.js 和 pdf-lib，印章与文档都保存在当前浏览器的 IndexedDB 中，文件不会离开本机。",
      },
      {
        question: "导出的印章是透明背景吗？分辨率够用吗？",
        answer:
          "默认按 2 倍分辨率导出透明背景 PNG，可直接插入 Word、WPS、Excel、PPT，或用于本工具的 PDF 本地盖章。需要更高分辨率时可在导出前调整画布尺寸。",
      },
      {
        question: "关闭浏览器后，制作到一半的印章会丢失吗？",
        answer:
          "点击「保存」后，印章会写入当前浏览器的本地印章库，刷新或重启浏览器不会丢失。默认不跨设备自动同步，如需多浏览器共用印章，可开通 Web Pro 开启印章库云同步（PDF 文件始终仅在本地处理），也可随时导出 PNG 备份。",
      },
    ],
    nextHeading: "制作完成后可以做什么",
    templatesCta: "浏览印章模板",
    guideCta: "查看 PDF 盖章教程",
    pdfCta: "给 PDF 本地盖章",
    sealsCta: "打开我的印章库",
    allGuidesCta: "全部教程",
    alternateLabel: "English version →",
  },

  "zh-TW": {
    seoTitle: "台灣大小章・發票章・香港原子印產生器（1:1 透明 PNG）",
    seoDescription:
      "免費線上電子印章編輯器：支援台灣 8分/9分/1吋公司大章、5分/6分負責人小章、統一發票／免用發票章、民國年日期章，以及香港小圓章 Company Chop 與簽名條形章，一鍵複製透明 PNG 貼入 Word／Excel。",
    seoKeywords: [
      "線上電子印章產生器",
      "台灣公司大小章製作",
      "統一發票專用章產生器",
      "免用統一發票專用章",
      "民國年日期章產生器",
      "香港公司印章製作",
      "香港簽名條形章 Company Chop",
      "透明背景印章 PNG",
    ],
    ogLocale: "zh_TW",
    homeLabel: "首頁",
    breadcrumbLabel: "台港電子印章產生器",
    appName: "Easy Seal 台港線上電子印章產生器",
    badge: "瀏覽器本機執行 · 1:1 實體毫米尺寸 · 檔案不上傳 · 免費無浮水印",
    h1: "免費線上電子印章產生器（台灣大小章・香港公司章）",
    intro:
      "免費製作台灣公司大小章（8分 24mm / 9分 27mm / 1吋 30mm 大章與 5分 / 6分負責人小章）、40×35 mm 統一發票／免用發票章、民國年收發審核日期章，以及香港 Ø 21 mm 雙外圈 Company Chop、64×24 mm 條形簽名章、橢圓章與核實正本章。支援一鍵複製透明 PNG 貼入 Word／Excel、實體印章拍照去背，所有資料僅保留於本機瀏覽器。",
    templatesHeading: "內建台灣與香港常用電子印章範本",
    stepsHeading: "3 步驟製作 1:1 台港電子印章",
    steps: [
      {
        title: "挑選台灣或香港實寸範本（或匯入實體章照片去背）",
        detail:
          "可依地區篩選「台灣常用」或「香港常用」範本，如公司大小章、統一發票章、民國日期章、香港小圓章與條形簽名章，亦可直接匯入紙本印章照片自動去背。",
      },
      {
        title: "自訂文字、統編／BR 號碼、民國或港式日期與印色",
        detail:
          "切換標楷體／篆體（朱文或白文）、設定 1:1 實體毫米尺寸（5分／8分／21mm／64mm）、調整商務藍／商務紫／朱紅印泥與簽名橫線。",
      },
      {
        title: "一鍵複製 PNG 貼上 Word／Excel 或進入 PDF 蓋章",
        detail:
          "支援 300/600 DPI 透明背景 PNG 匯出、一鍵複製到剪貼簿、1:1 刻章級 SVG／DXF 匯出，或儲存至本機印章庫直接為 PDF 報價單與合約蓋章。",
      },
    ],
    faqsHeading: "常見問題",
    faqs: [
      {
        question: "線上製作台灣大小章或香港公司章需要註冊或付費嗎？",
        answer:
          "不需要。Easy Seal 基礎功能免註冊、免登入且永久免費，匯出的 150/300 DPI 透明背景 PNG 與單份標準蓋章 PDF 都不帶浮水印，並可免費儲存最多 3 個印章；向量 SVG、雷射雕刻 DXF、600/1200 DPI 超清 PNG、騎縫章、PDF 扁平化防竄改與批次進階功能可透過 Web Pro 一次買斷解鎖。",
      },
      {
        question: "支援台灣民國年（如 115.12.16）與香港 DD/MM/YYYY 自動日期嗎？",
        answer:
          "支援。編輯器內建民國全稱（民國115年12月16日）、民國簡寫（115.12.16／115/12/16）、香港常用 DD/MM/YYYY 與西曆格式，並可開啟「蓋印至 PDF 時自動更新為當日日期」。",
      },
      {
        question: "印章編輯器與公司資料會上傳到伺服器嗎？",
        answer:
          "不會。印章繪製使用瀏覽器 Canvas，印章與 PDF 文件皆儲存在目前瀏覽器的 IndexedDB 中，檔案絕不離開本機。",
      },
      {
        question: "匯出的透明印章如何貼進 Word、Excel 或 Google Docs？",
        answer:
          "直接點擊編輯器的「複製 PNG」按鈕，再到 Word／Excel 按 Ctrl+V（Mac 按 ⌘+V）即可貼上無白底透明印章，將圖片文繞圖改為「浮於文字上方」即可自然疊印。",
      },
    ],
    nextHeading: "製作完成後可以做什麼",
    templatesCta: "瀏覽台港印章範本",
    guideCta: "查看 PDF 蓋章教學",
    pdfCta: "為 PDF 本機蓋章",
    sealsCta: "開啟我的印章庫",
    allGuidesCta: "全部教學",
    alternateLabel: "简体中文版 →",
  },

  ja: {
    seoTitle: "無料の電子印鑑・ハンコ作成ツール（透過PNG・商用可・登録不要）",
    seoDescription:
      "認印・日付印（令和対応）・会社角印・横判住所印・落款印の電子印鑑・ハンコをブラウザ上で無料作成。書体・実寸mm・かすれ・傾き（お辞儀印）を自在に調整でき、登録不要・透かしなし・商用利用OKで透過PNGコピーや請求書PDFへの直接押印まで完全ローカル完結。",
    seoKeywords: [
      "電子印鑑 作成 無料",
      "ハンコ 作成 無料 透過",
      "電子印鑑 透過 PNG",
      "電子印鑑 商用利用 無料",
      "会社角印 作成 無料",
      "日付印 令和 作成",
      "認印 作成 無料",
      "お辞儀印 電子印鑑",
      "PDF 押印 無料",
    ],
    ogLocale: "ja_JP",
    homeLabel: "ホーム",
    breadcrumbLabel: "印鑑エディター",
    appName: "Easy Seal 電子印鑑・ハンコ作成ツール",
    badge: "完全ローカル処理 · サーバー送信ゼロ · 無料・登録不要・商用利用OK・透かしなし",
    h1: "無料の電子印鑑・ハンコ作成ツール（透過PNG・商用可）",
    intro:
      "認印・日付印（データ印・令和対応）・会社角印・横判（インボイス登録番号対応）・承認印・落款印をブラウザ上で無料作成。書体・実寸サイズ（mm）・朱色・かすれ・傾き（まっすぐ／左傾き・お辞儀／右傾き）を自由に調整し、登録不要・透かしなし・商用利用OKでExcel・Wordへのワンクリックコピーや高解像度透過PNG・PDF直接押印まで完結します。",
    templatesHeading: "作成できる電子印鑑",
    stepsHeading: "3ステップで電子印鑑を作成",
    steps: [
      {
        title: "テンプレート選択または実物ハンコの透過取り込み",
        detail:
          "認印、日付印（令和対応）、会社角印、横判住所印、承認印などのテンプレートを選ぶか、紙に押した実物印鑑の写真を自動で背景透過して取り込めます。",
      },
      {
        title: "氏名・会社名・実寸サイズ・かすれを調整",
        detail:
          "氏名・部署名（2行対応）・会社名・日付形式・書体・実寸mm・文字間隔・かすれ具合を編集し、外周文字（円弧配置）や縦書きの均等割り付けをリアルタイムで確認します。",
      },
      {
        title: "ワンクリックコピー・透過PNG保存・PDF押印へ",
        detail:
          "「画像をコピー」でExcel・Wordへ直接貼り付けるか、300/600dpi相当の透過PNG・SVGで書き出せます。保存すればそのままPDF押印ワークスペースで使えます。",
      },
    ],
    faqsHeading: "よくある質問",
    faqs: [
      {
        question: "印鑑の作成や書き出しに会員登録・料金は必要ですか？",
        answer:
          "いいえ。Easy Seal のWeb版は登録不要・無料・透かしなしで、透過PNGの書き出し・コピーやPDF押印を回数制限なくご利用いただけます（Web Pro による一括押印拡張・クラウド同期のみ任意オプションです）。",
      },
      {
        question: "作成した印鑑やPDFはサーバーに送信されますか？",
        answer:
          "いいえ。すべての描画・透過処理・PDF押印はお使いのブラウザ内だけで完結し、外部サーバーへ送信されません。ページ読み込み後にWi-Fiを切ったオフライン環境でも動作を確認できます。",
      },
      {
        question: "作成した印影は法的効力のある「電子署名」になりますか？",
        answer:
          "いいえ。作成・押印する印影は画像データであり、電子署名法に基づく「電子署名」ではありません。請求書・見積書・社内回覧などにご利用いただき、重要契約には電子契約サービスをご併用ください。無断で他社・他人の印影を作成する行為は刑法により禁じられています。",
      },
      {
        question: "ブラウザを閉じると作成した印鑑は消えますか？",
        answer:
          "「保存」をクリックするとブラウザ内のローカル印鑑ライブラリに保存され、再読み込み後も残ります。Web Pro（買い切り版）を有効化すれば印鑑データのみを複数ブラウザ間でクラウド同期できます（PDF本体は同期されず常に端末内に留まります）。",
      },
    ],
    nextHeading: "作成後にできること",
    templatesCta: "印鑑テンプレートを見る",
    guideCta: "PDF押印ガイドを見る",
    pdfCta: "PDFに押印する",
    sealsCta: "印鑑ライブラリを開く",
    allGuidesCta: "すべてのガイド",
    alternateLabel: "English version →",
  },

  ko: {
    seoTitle: "무료 전자도장 만들기 (회사 직인·개인도장)",
    seoDescription:
      "회사 직인·업무용 도장·성명인·전서 도장을 브라우저에서 무료 제작하세요. 투명 배경 PNG 저장과 PDF 날인을 서버 업로드 없이 지원합니다.",
    seoKeywords: [
      "전자도장 만들기 무료",
      "투명 도장 만들기",
      "회사 직인 전자도장",
      "업무용 도장 만들기",
      "PDF 도장 넣기",
      "온라인 도장 생성기",
    ],
    ogLocale: "ko_KR",
    homeLabel: "홈",
    breadcrumbLabel: "전자도장 편집기",
    appName: "EasySeal 전자도장 만들기",
    badge: "100% 브라우저 로컬 처리 · 서버 업로드 없음 · 무료 & 워터마크 없음",
    h1: "무료 온라인 전자도장 만들기",
    intro:
      "회사 직인, 업무용 도장, 개인 성명인, 결재 도장, 사업자 명판, 접수인을 브라우저에서 바로 제작하세요. 문구, 글꼴, 등록번호, 테두리 두께, 인주색을 자유롭게 조정하고 고해상도 투명 PNG로 저장하거나 PDF에 로컬 날인할 수 있습니다. 모든 데이터는 현재 브라우저에만 보관됩니다.",
    templatesHeading: "만들 수 있는 전자도장",
    stepsHeading: "3단계로 전자도장 완성",
    steps: [
      {
        title: "템플릿 선택 또는 빈 캔버스 시작",
        detail:
          "회사 직인, 업무용 도장, 개인 성명인, 결재 도장, 사업자 명판, 접수인 템플릿에서 시작하거나 빈 캔버스에 도형·문구·테두리를 직접 설정하세요.",
      },
      {
        title: "문구·번호·레이아웃 조정",
        detail:
          "도장 이름, 보조 문구, 등록번호, 글꼴, 크기, 자간, 색상을 수정하고 곡선·세로 배치를 실시간으로 확인하세요.",
      },
      {
        title: "도장 저장 또는 투명 PNG 내보내기",
        detail:
          "로컬 도장 보관함에 저장해 재사용하거나 2배 해상도 투명 PNG로 바로 내려받으세요. 저장 후 PDF 작업공간에서 날인할 수도 있습니다.",
      },
    ],
    faqsHeading: "자주 묻는 질문",
    faqs: [
      {
        question: "전자도장 제작에 회원가입이나 결제가 필요한가요?",
        answer:
          "아니요. Easy Seal은 무료이며 회원가입이 필요 없고, 내보낸 투명 PNG와 날인된 PDF에 워터마크가 붙지 않습니다. 일일 내보내기 제한도 없습니다.",
      },
      {
        question: "도장이나 PDF가 서버로 전송되나요?",
        answer:
          "아니요. 도장은 브라우저 Canvas API로 그리고, PDF 미리보기와 저장은 pdf.js와 pdf-lib로 처리합니다. 데이터는 기기의 IndexedDB에만 보관되며 외부로 전송되지 않습니다.",
      },
      {
        question: "내보낸 도장은 투명 배경인가요? 해상도는 충분한가요?",
        answer:
          "기본값은 2배 해상도 투명 PNG입니다. Word, Google 문서, Excel, PowerPoint에 넣거나 PDF 날인에 사용할 수 있습니다. 더 높은 해상도가 필요하면 내보내기 전에 캔버스 크기를 조정하세요.",
      },
      {
        question: "브라우저를 닫으면 작성 중인 도장이 사라지나요?",
        answer:
          "‘저장’을 누르면 브라우저의 로컬 도장 보관함에 저장되어 새로고침이나 재시작 후에도 유지됩니다. 기본값은 기기 간 자동 동기화가 아니며, Web Pro를 활성화하면 도장 보관함만 여러 브라우저 간에 클라우드로 동기화할 수 있습니다(PDF 파일은 항상 로컬에서만 처리). 중요한 도장은 PNG로도 백업해 두세요.",
      },
    ],
    nextHeading: "도장 제작 후 할 수 있는 일",
    templatesCta: "도장 템플릿 둘러보기",
    guideCta: "PDF 날인 가이드 보기",
    pdfCta: "PDF에 로컬 날인",
    sealsCta: "내 도장 보관함 열기",
    allGuidesCta: "전체 가이드",
    alternateLabel: "English version →",
  },

  en: {
    seoTitle: "Free Dynamic PDF Stamp Maker (1:1 Scale & PNG)",
    seoDescription:
      "Design dynamic 2\"×1\" approval stamps, 3\"×2\" AEC drawing review tables, AP coding grids & corporate seals locally. Zero uploads, 2x PNG & 1:1 PDF scale.",
    seoKeywords: [
      "custom PDF approval stamp online",
      "AEC drawing review stamp PDF tool",
      "AP invoice coding stamp PDF",
      "paid received date stamp PDF",
      "free transparent PNG stamp maker",
      "corporate seal PNG generator",
    ],
    ogLocale: "en_US",
    homeLabel: "Home",
    breadcrumbLabel: "Stamp Editor",
    appName: "Easy Seal Dynamic Stamp Maker",
    badge: "100% browser-local · 1:1 inch/mm scale · free, no watermark",
    h1: "Free Dynamic PDF Stamp Maker",
    intro:
      "Design interactive 2\"×1\" APPROVED/RECEIVED date stamps, 3\"×2\" AEC drawing review tables (a lightweight alternative to Bluebeam or Acrobat Pro), 2.5\"×1.5\" AP invoice coding grids, and AU/UK corporate seals. Export 2x transparent PNGs or place directly onto PDFs at 1:1 physical scale.",
    templatesHeading: "Workflow & corporate templates included",
    stepsHeading: "Create a stamp in 3 steps",
    steps: [
      {
        title: "Choose a workflow, table, or seal preset",
        detail:
          "Start from APPROVED/RECEIVED date stamps, AEC Drawing Review (3\"×2\"), AP Invoice Coding, or AU/UK corporate seals—or customize any dimension.",
      },
      {
        title: "Edit live dates, table rows, and ink color",
        detail:
          "Click 'Today' for US/UK/AU dates, toggle quick AEC status pills, edit GL rows, or customize two-tone navy and red ink.",
      },
      {
        title: "Save locally or export 2x PNG / 1:1 PDF",
        detail:
          "Keep reusable stamps in your local browser library, download a 2x transparent PNG, or open the PDF workspace for 1:1 Multiply-blended stamping.",
      },
    ],
    faqsHeading: "Frequently asked questions",
    faqs: [
      {
        question: "Do I need an account or subscription to edit or re-download stamps?",
        answer:
          "No. Unlike $2.50–$5.50 pay-per-PNG sites or $239–$440/yr PDF suites, Easy Seal is free to edit, save, and export unlimited times with zero watermarks.",
      },
      {
        question: "Are my stamps, invoices, or CAD drawings uploaded to a server?",
        answer:
          "No. All Canvas rendering and PDF stamping run inside your browser using pdf.js, pdf-lib, and IndexedDB.",
      },
      {
        question: "Does Easy Seal include US Notary Public or PE engineering seals?",
        answer:
          "No. US Federal/government seals and state-regulated Notary Public stamps are strictly excluded, and visual stamps do not replace cryptographic PE digital seals.",
      },
      {
        question: "Will I lose an unfinished stamp if I close the browser?",
        answer:
          "Click Save to store the stamp in your browser's local library; it persists across refreshes and restarts.",
      },
    ],
    nextHeading: "What you can do next",
    templatesCta: "Browse stamp templates",
    guideCta: "Read the PDF stamping guide",
    pdfCta: "Stamp a PDF at 1:1 scale",
    sealsCta: "Open my stamps",
    allGuidesCta: "All guides",
    alternateLabel: "Deutsch / Français →",
  },

  de: {
    seoTitle: "Digitaler Stempel-Editor (Kontierung & Firma 1:1)",
    seoDescription:
      "Kontierungsstempel (60×40 mm), zweifarbige Eingangsstempel & D-A-CH Firmenstempel (DE/AT/CH) kostenlos im Browser gestalten – 100 % lokal ohne Upload.",
    seoKeywords: [
      "Digitaler Stempel erstellen kostenlos",
      "Kontierungsstempel PDF digital",
      "Firmenstempel PNG transparent",
      "Eingangsstempel PDF kostenlos",
      "PDF Stempel erstellen online",
    ],
    ogLocale: "de_DE",
    homeLabel: "Startseite",
    breadcrumbLabel: "Stempel-Editor",
    appName: "EasySeal Stempel-Editor",
    badge: "100 % lokal im Browser · Kein Server-Upload · DSGVO-freundlich",
    h1: "Digitaler Stempel-Editor (D-A-CH · 1:1)",
    intro:
      "Gestalten Sie interaktive Kontierungsstempel (60×40 mm / 74×48 mm), zweifarbige Eingangsstempel (49×28 mm) mit Tagesdatum sowie Firmenstempel für Deutschland, Österreich und die Schweiz. Exportieren Sie 2x transparente PNGs oder stempeln Sie PDFs im exakten Maßstab 1:1 lokal.",
    templatesHeading: "Enthaltene D-A-CH-Vorlagen",
    stepsHeading: "In 3 Schritten zum digitalen Stempel",
    steps: [
      {
        title: "Vorlage für Buchhaltung, Eingang oder Firma wählen",
        detail:
          "Starten Sie mit Kontierungsstempel, Eingangsstempel Blau/Rot, D-A-CH-Firmenstempel oder Statusvermerk.",
      },
      {
        title: "Tabellenfelder, Datum & Länderschema anpassen",
        detail:
          "Füllen Sie Konto/Kostenstelle aus, wechseln Sie zwischen DE (HRB), AT (FN) und CH (CHE) oder setzen Sie mit „Heute“ das Datum TT.MM.JJJJ.",
      },
      {
        title: "Lokal speichern, PNG exportieren oder PDF stempeln",
        detail:
          "Speichern Sie den Stempel in der Browser-Bibliothek, laden Sie ein transparentes PNG herunter oder stempeln Sie direkt in lokale PDFs.",
      },
    ],
    faqsHeading: "Häufige Fragen",
    faqs: [
      {
        question: "Werden meine Firmendaten oder Rechnungen hochgeladen?",
        answer:
          "Nein. Alle Berechnungen laufen lokal in Ihrem Browser (Canvas & IndexedDB) – zu 100 % lokal ohne Server-Upload.",
      },
      {
        question: "Sind Notar- oder Behördensiegel verfügbar?",
        answer:
          "Nein. Amtliche Dienstsiegel, Bundesadler, Landeswappen und Notarsiegel sind aus rechtlichen Gründen (StGB §§ 136, 274, SiegelG) vollständig ausgeschlossen.",
      },
    ],
    nextHeading: "Nächste Schritte",
    templatesCta: "D-A-CH-Vorlagen ansehen",
    guideCta: "PDF-Stempel-Anleitung",
    pdfCta: "PDF lokal stempeln",
    sealsCta: "Meine Stempel öffnen",
    allGuidesCta: "Alle Ratgeber",
    alternateLabel: "English version →",
  },

  fr: {
    seoTitle: "Éditeur de tampon entreprise (SIRET, APE 2027, PNG)",
    seoDescription:
      "Créez un cachet commercial France (58×22 mm), Belgique BCE (0/1), Québec, tampon dateur REÇU LE / BON POUR ACCORD ou grille COMPTABILISÉ 100 % localement.",
    seoKeywords: [
      "créer tampon entreprise PNG transparent",
      "générateur tampon entreprise en ligne",
      "tampon numérique PDF gratuit",
      "tampon dateur PDF en ligne",
      "cachet commercial PNG gratuit",
    ],
    ogLocale: "fr_FR",
    homeLabel: "Accueil",
    breadcrumbLabel: "Éditeur de tampon",
    appName: "Easy Seal Éditeur de tampon",
    badge: "100 % local dans le navigateur · Zéro upload · Conforme RGPD",
    h1: "Éditeur de tampon numérique (FR / BE / QC)",
    intro:
      "Créez un cachet commercial multi-lignes (SIRET, RCS, TVA, Code APE 2027), un cachet Belgique BCE 0/1 ou Québec, un tampon dateur bicolore (REÇU LE, BON POUR ACCORD) ou une grille COMPTABILISÉ. Export PNG transparent 2x ou apposition directe sur vos PDF au format 1:1.",
    templatesHeading: "Modèles inclus",
    stepsHeading: "Créer votre tampon en 3 étapes",
    steps: [
      {
        title: "Choisir un modèle France, Belgique, Québec ou dateur",
        detail:
          "Partez d'un format Trodat standard (58×22 mm, 60×33 mm, 49×28 mm ou 60×40 mm).",
      },
      {
        title: "Modifier mentions légales, tableau ou date",
        detail:
          "Personnalisez votre SIRET/APE, basculez le préfixe BCE belge (1XXX/0XXX) ou insérez la date JJ/MM/AAAA en un clic.",
      },
      {
        title: "Enregistrer localement ou exporter en PNG / PDF",
        detail:
          "Sauvegardez dans votre navigateur, téléchargez le PNG transparent sans filigrane ou tamponnez directement votre PDF.",
      },
    ],
    faqsHeading: "Questions fréquentes",
    faqs: [
      {
        question: "Est-ce gratuit et sans filigrane ?",
        answer:
          "Oui, sans compte et sans filigrane. Vous pouvez modifier et réexporter vos tampons à tout moment.",
      },
      {
        question: "Puis-je créer un tampon officiel d'État ou de notaire ?",
        answer:
          "Non. Tout sceau d'État, d'autorité publique ou de notaire est strictement exclu (Code pénal art. 444-1, 444-3).",
      },
    ],
    nextHeading: "Étapes suivantes",
    templatesCta: "Parcourir les modèles",
    guideCta: "Lire le guide PDF",
    pdfCta: "Tamponner un PDF",
    sealsCta: "Ouvrir Mes tampons",
    allGuidesCta: "Tous les guides",
    alternateLabel: "English version →",
  },
};

export const PDF_TOOL_LANDING_CONTENT: Record<
  LanguageCode,
  PdfToolLandingContent
> = {
  "zh-CN": {
    seoTitle: "PDF 在线盖章与骑缝章工具 - 免费本地处理",
    seoDescription:
      "免费本地 PDF 盖章与文档管理工具。在浏览器中直接导入 PDF 合同或表单并加盖电子印章，文件不上传服务器，零隐私泄露风险、导出无水印。支持多页 PDF 合同骑缝章，以及最多 200 份 PDF 本地批量盖章并打包 ZIP 下载。",
    seoKeywords: [
      "PDF骑缝章",
      "PDF批量盖章",
      "多个PDF一键盖章",
      "PDF批量盖章打包ZIP",
      "PDF在线盖章",
      "PDF免费盖章",
      "PDF添加电子印章",
      "合同PDF盖章",
      "本地PDF签章",
      "Easy Seal",
    ],
    ogLocale: "zh_CN",
    homeLabel: "首页",
    breadcrumbLabel: "PDF 本地盖章工具",
    appName: "Easy Seal PDF 本地盖章工具",
    badge: "浏览器本地处理 · 文件不上传 · 免费无水印",
    h1: "PDF 本地盖章、骑缝章与批量盖章",
    managerIntro:
      "导入本地 PDF 合同、发票或表单，把印章拖到任意页面，调整大小、旋转与透明度后导出新 PDF。文件只在当前浏览器中处理，不会上传服务器。支持多页 PDF 合同骑缝章，以及一次选择最多 200 份 PDF 批量盖章并打包 ZIP 下载。",
    primaryCta: "选择 PDF 文件",
    primaryNote: "本地处理 · 文件不上传服务器",
    stepsHeading: "3 步完成 PDF 本地盖章",
    steps: [
      {
        title: "制作或选择一枚印章",
        detail:
          "在印章编辑器中创建公司公章、合同专用章、个人私章等，并保存到当前浏览器的本地印章库。",
      },
      {
        title: "导入本地 PDF 文件",
        detail:
          "选择不超过 50MB 的 PDF 文件，文件保存在浏览器 IndexedDB 中，不会上传到任何服务器。",
      },
      {
        title: "拖拽定位并导出新 PDF",
        detail:
          "把印章拖到目标页面，调整大小、旋转角度与透明度，然后导出保留原文字清晰度的新 PDF。",
      },
    ],
    faqsHeading: "PDF 盖章常见问题",
    faqs: [
      {
        question: "怎么给多页 PDF 加盖骑缝章？",
        answer:
          "导入至少两页的 PDF，在印章库选一枚印章并点击「加盖骑缝章」。工具会把一枚印章按页序分割并贴齐各页右边缘。逐页预览后即可导出。",
      },
      {
        question: "在 Easy Seal 给 PDF 盖章会上传文件吗？",
        answer:
          "不会。PDF 由 pdf.js 在浏览器内渲染，印章通过 pdf-lib 写入，文件与印章配置都保存在当前浏览器，不会离开本机。",
      },
      {
        question: "盖章后原 PDF 的文字会变模糊吗？",
        answer:
          "不会。印章以高清透明 PNG 嵌入原页面坐标，不会把整页栅格化，原文档文字仍可搜索、复制与缩放。",
      },
      {
        question: "可以给多页合同的不同页面分别盖章吗？",
        answer:
          "可以。在 PDF 签章工作台切换页面，即可在任意页面添加一枚或多枚印章，每枚印章的位置、大小与角度独立保存。",
      },
      {
        question: "支持多大的 PDF？手机上能用吗？",
        answer:
          "单个本地 PDF 最大 50MB，没有页数限制。手机浏览器可以查看和制作印章，但精细拖拽与旋转建议使用电脑端 Chrome、Edge、Safari 或 Firefox。",
      },
      {
        question: "如何一次给多份 PDF 合同批量盖章并打包下载？",
        answer:
          "点击页面中的「批量盖章」，一次可导入最多 200 份本地 PDF（单份最大 150MB），选择印章与盖章页码（仅尾页、仅首页、每一页或骑缝章）以及 5 种方位预设、宽度、边距和透明度，全程在浏览器本地处理并打包 ZIP 下载，文件永不上传。每批 3 份以内免费，开通 Web 永久 Pro 即可解锁最高 200 份批量盖章；单份 PDF 盖章与骑缝章继续保持完全免费。",
      },
    ],
    nextHeading: "继续完成盖章",
    editorCta: "先制作一枚印章",
    guideCta: "查看 PDF 盖章教程",
    templatesCta: "浏览印章模板",
    sealsCta: "打开我的印章库",
    alternateLabel: "English version →",
  },

  "zh-TW": {
    seoTitle: "PDF 線上蓋章、騎縫章與批次蓋章工具 - 免費本機處理",
    seoDescription:
      "免費本機 PDF 蓋章工具：在瀏覽器直接為報價單、請款單與合約 PDF 加蓋台灣公司大小章、香港條形簽名章與手寫簽名，支援 1:1 實體尺寸、Multiply 疊印、向量無損扁平化防刪、騎縫章與最多 200 份批次打包 ZIP，檔案絕不上傳。",
    seoKeywords: [
      "PDF 線上蓋章免費",
      "PDF 報價單蓋章",
      "PDF 公司大小章蓋章",
      "PDF 騎縫章免費",
      "PDF 批次蓋章",
      "PDF 批次蓋章打包 ZIP",
      "PDF 蓋章不上傳",
      "PDF 印章扁平化防刪",
      "香港合約 PDF 蓋章簽名",
      "Easy Seal",
    ],
    ogLocale: "zh_TW",
    homeLabel: "首頁",
    breadcrumbLabel: "PDF 本機蓋章工具",
    appName: "Easy Seal PDF 本機蓋章工具",
    badge: "瀏覽器本機處理 · 檔案絕不上傳 · 1:1 實體比例 · 免費無浮水印",
    h1: "PDF 本機蓋章、騎縫章與批次蓋章工具",
    managerIntro:
      "直接於瀏覽器匯入本機 PDF 報價單、請款單或合約，以 1:1 毫米尺寸與 Multiply 疊印方式加蓋台灣大小章、香港條形簽名章與手寫簽名。支援多頁騎縫章、向量無損扁平化防刪，以及最多 200 份 PDF 批次蓋章打包 ZIP，檔案全程不離本機。",
    primaryCta: "選擇本機 PDF 檔案",
    primaryNote: "檔案僅在瀏覽器本機處理 · 免上傳雲端",
    stepsHeading: "3 步驟完成 PDF 本機蓋章",
    steps: [
      {
        title: "準備台灣大小章、香港原子印或拍照去背實章",
        detail:
          "於印章編輯器製作公司大小章、統一發票章、香港條形簽名章，或將實體印章拍照自動去背後存入本機印章庫。",
      },
      {
        title: "本機匯入 PDF 文件（最高 50MB，不上傳）",
        detail:
          "選取或拖放本機報價單、合約或請款單 PDF，檔案僅留存於瀏覽器 IndexedDB，不經過任何遠端伺服器。",
      },
      {
        title: "1:1 拖曳蓋章、疊加簽名或加騎縫章並匯出",
        detail:
          "自由定位、調整微傾角度與透明度，開啟向量無損扁平化防刪後一鍵匯出原文清晰可搜尋的新 PDF。",
      },
    ],
    faqsHeading: "PDF 蓋章常見問題",
    faqs: [
      {
        question: "如何在同一份報價單 PDF 同時蓋台灣公司大章與負責人小章？",
        answer:
          "先將 8 分／9 分大章與 5 分／6 分負責人小章分別存入本機印章庫，進入 PDF 蓋章工作台後依序點擊加入並鎖定 1:1 實體尺寸，兩顆印章便會依真實毫米比例整齊並排。",
      },
      {
        question: "如何在香港條形簽名章的橫線上加上手寫簽名？",
        answer:
          "在 PDF 工作台放置香港 64×24 mm 簽名條形章後，點擊「新增手寫簽名」於白框手寫並疊放到簽名橫線上方，或使用「簽名＋合章」一次完成落款。",
      },
      {
        question: "如何在多頁 PDF 合約加蓋騎縫章？",
        answer:
          "匯入至少 2 頁的 PDF，於左側印章庫選擇印章並點選「加蓋騎縫章」，系統會自動依總頁數切分切片並對齊各頁右邊緣，上下拖曳任一頁即可全頁同步對齊。",
      },
      {
        question: "蓋章後會讓原 PDF 模糊，或讓收件人把印章拖走刪除嗎？",
        answer:
          "不會。預設採向量無損扁平化寫入，既能將印章固化至頁面內容流防止收件人輕易選取移動，又能保留原始向量文字清晰可搜尋，且採 Multiply 疊印不遮擋表格線條。",
      },
      {
        question: "可以一次幫多份 PDF 報價單或合約批次蓋章嗎？",
        answer:
          "可以。點擊「批次蓋章」可在本機一次匯入多份 PDF（免費 3 份，解鎖 Web Pro 最高 200 份，單檔上限 150MB），支援末頁／首頁／全頁／奇偶頁／自訂頁碼／騎縫章與自動重新命名打包 ZIP。",
      },
    ],
    nextHeading: "繼續完成蓋章",
    editorCta: "先製作台港電子印章",
    guideCta: "查看 PDF 蓋章教學",
    templatesCta: "瀏覽台港印章範本",
    sealsCta: "開啟我的印章庫",
    alternateLabel: "简体中文版 →",
  },

  ja: {
    seoTitle: "PDFに電子印鑑・ハンコを無料で押す（サーバー送信なし・登録不要・商用可）",
    seoDescription:
      "請求書・見積書・社内稟議書などのPDFを外部サーバーへ送信せず、ブラウザ内だけで安全に電子印鑑・ハンコを押印。PDFを開いたままその場で認印・角印・日付印を作成して押せ、登録不要・透かしなし・商用利用OK。印影固定（フラット化）・契印・一括ZIP書き出しまで対応。",
    seoKeywords: [
      "PDFに電子印鑑を押す",
      "PDF ハンコ 押す 無料",
      "PDF 電子印鑑 無料 ブラウザ",
      "PDF 押印 無料 登録不要",
      "PDF 押印 サーバー送信なし",
      "PDF 押印 透かしなし 商用可",
      "PDF 一括押印 無料",
      "PDF スタンプ 押印 固定",
      "請求書 PDF 押印 無料",
    ],
    ogLocale: "ja_JP",
    homeLabel: "ホーム",
    breadcrumbLabel: "PDFに押印",
    appName: "Easy Seal PDF電子印鑑・ハンコ押印ツール",
    badge: "完全ローカル処理 · サーバー送信ゼロ · 無料・登録不要・商用利用OK・透かしなし",
    h1: "PDFに電子印鑑・ハンコを無料で押す（ローカル処理）",
    managerIntro:
      "手元の請求書・見積書・社内稟議書・契約書PDFを外部サーバーへ一切アップロードせず、ブラウザ内だけで安全に電子印鑑・ハンコを押印できます。PDFを開いたまま、その場で認印・会社角印・令和日付印を作ってすぐ配置でき、登録不要・透かしなし・商用利用OK。傾き微調整（お辞儀印）・印影固定（フラット化）・契印・複数PDF一括ZIP出力にも対応しています。",
    primaryCta: "PDFファイルを選択",
    primaryNote: "端末内のみで処理 · サーバー送信ゼロ · 商用利用OK・透かしなし",
    stepsHeading: "3ステップでPDFに安全に押印",
    steps: [
      {
        title: "電子印鑑を作成または選択",
        detail:
          "印鑑エディターで認印・日付印（令和対応）・会社角印を作成するか、実物ハンコの写真を自動透過してライブラリに保存します。",
      },
      {
        title: "手元のPDFを開く（サーバー送信なし）",
        detail:
          "50MB以下のPDFを選択またはドラッグ＆ドロップします。ファイルはお使いの端末内のみに保持され、外部サーバーへは一切送信されません。",
      },
      {
        title: "配置・印影固定して書き出し（一括ZIP対応）",
        detail:
          "ドラッグや矢印キーで位置を微調整し、文字や手書きサインも同画面で追加。印影を固定（フラット化）して受け手が動かせないPDFとして書き出せます。",
      },
    ],
    faqsHeading: "PDF押印のよくある質問",
    faqs: [
      {
        question: "PDFを押印すると外部サーバーへ送信されますか？",
        answer:
          "いいえ。PDFの表示・押印・フラット化・一括ZIP書き出しはすべてブラウザ内部で実行され、外部サーバーへ一切送信されません。Wi-Fiをオフにした状態でも動作を確認できます。",
      },
      {
        question: "押印したスタンプを相手が動かせないように固定（フラット化）できますか？",
        answer:
          "はい。書き出し時に「印影を固定（編集不可・フラット化）」をオンにすると、注釈ではなくページ本体へ焼き込んで出力するため、受け手がAdobe Reader等で印影を移動・削除できなくなります。",
      },
      {
        question: "複数の請求書PDFにまとめて一括押印してZIPで保存できますか？",
        answer:
          "はい。「一括押印」から無料3件・Web Pro最大200件のPDF（各150MBまで）を選び、対象ページ（最終ページ・先頭ページ・全ページ・指定ページ）と配置位置・サイズ・透明度を指定して一括ZIP書き出しできます。",
      },
      {
        question: "すでに電子署名が入っているPDFに押印しても大丈夫ですか？",
        answer:
          "電子署名が付与されたPDFへ新しく画像押印をして保存すると、元の電子署名が無効になる場合があります。本ツールでは電子署名付きPDFを検知すると自動で警告を表示します。",
      },
      {
        question: "押印すると元のPDF文字がぼやけたり、スキャン回転ページで印鑑が逆さまになりませんか？",
        answer:
          "いいえ。ページ全体を画像化せず透過印影を乗算合成で重ねるため文字は鮮明なまま維持され、90°/180°/270°回転スキャンページでも向きを自動補正して正しく押印されます。",
      },
      {
        question: "法的効力のある「電子署名」として使えますか？",
        answer:
          "いいえ。本ツールの押印は画像埋め込みであり、電子署名法に基づく電子署名ではありません。請求書・見積書・社内回覧などにご利用いただき、重要契約には電子契約サービスをご併用ください。",
      },
    ],
    nextHeading: "続けて利用する",
    editorCta: "先に印鑑を作成",
    guideCta: "PDF押印ガイドを見る",
    templatesCta: "印鑑テンプレートを見る",
    sealsCta: "印鑑ライブラリを開く",
    alternateLabel: "English version →",
  },

  ko: {
    seoTitle: "무료 PDF 도장 넣기 & 간인 (로컬 처리)",
    seoDescription:
      "PDF 계약서와 견적서를 브라우저에서 열어 투명 PNG 전자도장을 드래그로 날인·간인하세요. 최대 200개 PDF 일괄 날인 및 ZIP 다운로드까지 서버 전송 없이 처리합니다.",
    seoKeywords: [
      "PDF 간인",
      "PDF 일괄 날인",
      "여러 PDF 한번에 도장 찍기",
      "PDF 일괄 간인",
      "PDF 도장 넣기 무료",
      "PDF 전자도장",
      "PDF 서명 넣기",
      "계약서 도장",
      "PDF 날인 프로그램",
    ],
    ogLocale: "ko_KR",
    homeLabel: "홈",
    breadcrumbLabel: "PDF 로컬 날인 도구",
    appName: "Easy Seal PDF 로컬 날인 도구",
    badge: "브라우저 로컬 처리 · 서버 업로드 없음 · 무료 & 워터마크 없음",
    h1: "PDF 로컬 날인·간인·일괄 날인 도구",
    managerIntro:
      "로컬 PDF 계약서·견적서·서식을 불러와 저장한 전자도장을 원하는 페이지로 드래그하세요. 크기·회전·투명도를 조정한 뒤 원본 텍스트 품질을 유지한 새 PDF로 저장할 수 있습니다. 파일은 서버로 전송되지 않습니다. 여러 페이지 간인 및 최대 200개 PDF 일괄 날인(ZIP 내보내기)도 지원합니다.",
    primaryCta: "PDF 파일 선택",
    primaryNote: "브라우저에서만 처리 · 서버 업로드 없음",
    stepsHeading: "3단계로 PDF에 도장 찍기",
    steps: [
      {
        title: "전자도장 만들기 또는 선택",
        detail:
          "전자도장 편집기에서 회사 직인·업무용 도장·개인 성명인 등을 만들고 브라우저의 로컬 도장 보관함에 저장하세요.",
      },
      {
        title: "로컬 PDF 불러오기",
        detail:
          "50MB 이하의 PDF를 선택하세요. 파일은 브라우저 IndexedDB에 저장되며 외부 서버로 전송되지 않습니다.",
      },
      {
        title: "드래그로 배치하고 내보내기",
        detail:
          "도장을 대상 페이지로 끌어다 놓고 크기·각도·투명도를 조정한 뒤 원본 텍스트가 선명한 새 PDF로 내보내세요.",
      },
    ],
    faqsHeading: "PDF 날인 자주 묻는 질문",
    faqs: [
      {
        question: "여러 페이지의 PDF에 간인을 하려면 어떻게 하나요?",
        answer:
          "두 페이지 이상의 PDF를 불러오고 도장 목록에서 ‘간인 추가’를 누릅니다. 도장 하나가 페이지 순서대로 나뉘어 각 페이지 오른쪽 가장자리에 배치됩니다. 미리 확인한 뒤 PDF를 내보낼 수 있습니다.",
      },
      {
        question: "PDF에 도장을 찍으면 서버로 전송되나요?",
        answer:
          "아니요. PDF는 pdf.js로 브라우저에서 렌더링하고 도장은 pdf-lib로 기록합니다. 파일과 도장 설정은 기기의 브라우저에만 보관됩니다.",
      },
      {
        question: "도장을 찍으면 원본 PDF 텍스트가 흐려지나요?",
        answer:
          "아니요. 도장은 고해상도 투명 PNG로 정확한 좌표에 삽입되며 페이지 전체를 이미지로 변환하지 않습니다. 원본 텍스트는 검색·복사·확대가 가능합니다.",
      },
      {
        question: "여러 페이지 계약서에 각각 다른 도장을 찍을 수 있나요?",
        answer:
          "네. 날인 작업공간에서 페이지를 전환하며 원하는 페이지에 하나 이상의 도장을 배치할 수 있습니다. 위치·크기·회전은 도장마다 따로 저장됩니다.",
      },
      {
        question: "PDF 용량 제한과 모바일 지원은 어떻게 되나요?",
        answer:
          "파일 한 개당 최대 50MB이며 페이지 수 제한은 없습니다. 모바일 브라우저에서도 열람과 도장 제작이 가능하지만 정밀한 드래그와 회전은 PC의 Chrome, Edge, Safari, Firefox가 더 편리합니다.",
      },
      {
        question: "여러 개의 PDF 파일에 한 번에 일괄 날인하고 ZIP으로 받을 수 있나요?",
        answer:
          "네. ‘일괄 날인’에서 최대 200개의 로컬 PDF(각 150MB 이하)를 선택하고 도장, 적용 페이지(마지막/첫/전체 페이지 또는 간인), 5가지 위치 프리셋, 너비·여백·투명도를 설정해 브라우저에서 바로 ZIP으로 내려받을 수 있으며 파일은 업로드되지 않습니다. 무료로 한 번에 3건까지 이용할 수 있으며 Web Pro 평생 라이선스로 최대 200건까지 잠금 해제됩니다. 단일 PDF 날인과 간인은 계속 무료입니다.",
      },
    ],
    nextHeading: "날인 마무리하기",
    editorCta: "먼저 전자도장 만들기",
    guideCta: "PDF 날인 가이드 보기",
    templatesCta: "도장 템플릿 둘러보기",
    sealsCta: "내 도장 보관함 열기",
    alternateLabel: "English version →",
  },

  en: {
    seoTitle: "Free Local PDF Stamper (1:1 Scale, No Upload)",
    seoDescription:
      "Stamp PDFs locally at 1:1 inch/mm scale with dynamic approval stamps, AEC review tables, AP coding grids & Multiply ink blend. Zero uploads, no watermark.",
    seoKeywords: [
      "stamp PDF offline browser no upload",
      "add dynamic stamp to PDF online",
      "AEC drawing review stamp PDF tool",
      "AP invoice coding stamp PDF",
      "lightweight Bluebeam alternative",
      "batch stamp pdf offline",
      "free pdf stamper",
      "pdf stamp no upload",
    ],
    ogLocale: "en_US",
    homeLabel: "Home",
    breadcrumbLabel: "PDF Stamper",
    appName: "EasySeal Local PDF Stamper",
    badge: "Runs in your browser · 1:1 inch/mm scale · zero uploads · no watermark",
    h1: "Local PDF Stamper at 1:1 Scale (Zero Uploads)",
    managerIntro:
      "Open a local PDF invoice, submittal drawing, or contract, place dynamic 2\"×1\" approval stamps or 3\"×2\" AEC review tables at exact 1:1 physical scale with Multiply ink blending, or batch stamp up to 200 PDFs into a ZIP—without paying $239–$440/yr or uploading files.",
    primaryCta: "Choose a PDF file",
    primaryNote: "Processed in your browser · nothing is uploaded",
    stepsHeading: "Stamp a PDF locally in 3 steps",
    steps: [
      {
        title: "Create or customize a dynamic stamp",
        detail:
          "Start from APPROVED/RECEIVED date stamps, AEC Drawing Review (3\"×2\"), AP Invoice Coding, or corporate seals, and save to your local library.",
      },
      {
        title: "Import a local PDF",
        detail:
          "Choose a PDF up to 50 MB from your device. It stays in your browser's IndexedDB and is never uploaded to a server.",
      },
      {
        title: "Place at 1:1 scale and export with Multiply blend",
        detail:
          "Click to drop the stamp at exact inch/mm scale, rotate or resize if needed, and export a sharp vector PDF without watermarks.",
      },
    ],
    faqsHeading: "PDF stamping questions",
    faqs: [
      {
        question: "How is EasySeal different from Adobe Acrobat Pro or Bluebeam Revu?",
        answer:
          "EasySeal requires no desktop install and no $239–$440/yr subscription for quick dynamic stamping, AP coding, and AEC submittal review markups—and unlike cloud PDF tools, your files never leave your browser.",
      },
      {
        question: "Are PDFs uploaded when I stamp them?",
        answer:
          "No. PDFs are rendered with pdf.js and written with pdf-lib inside your browser. Files and stamps stay on your device.",
      },
      {
        question: "Does stamping hide underlying table lines or reduce text quality?",
        answer:
          "No. Stamps embed with PDF Multiply blend mode at exact coordinates so underlying grid lines remain visible and original text stays sharp and searchable.",
      },
      {
        question: "Can I batch stamp multiple PDFs and download them as a ZIP?",
        answer:
          "Yes. Batch Stamp processes up to 200 local PDFs (up to 150 MB each) into a ZIP archive in your browser with Web Pro, while single-file stamping remains 100% free.",
      },
    ],
    nextHeading: "Finish your document",
    editorCta: "Create a dynamic stamp",
    guideCta: "Read the PDF stamping guide",
    templatesCta: "Browse stamp templates",
    sealsCta: "Open my stamps",
    alternateLabel: "Deutsch / Français →",
  },

  de: {
    seoTitle: "PDF lokal stempeln ohne Upload (DSGVO & 1:1)",
    seoDescription:
      "PDF-Rechnungen, Angebote und Verträge lokal im Browser stempeln – mit 1:1 Kontierungsstempel, Eingangsdatum & Stapelstempeln als ZIP ohne Server-Upload.",
    seoKeywords: [
      "Stempel in PDF einfügen ohne Upload",
      "PDF stempeln DSGVO konform",
      "Kontierungsstempel PDF digital",
      "Eingangsstempel PDF kostenlos",
      "PDF Stapelstempeln ZIP",
    ],
    ogLocale: "de_DE",
    homeLabel: "Startseite",
    breadcrumbLabel: "PDF lokal stempeln",
    appName: "EasySeal PDF lokal stempeln",
    badge: "100 % im Browser · DSGVO-freundlich · Maßstab 1:1 · ohne Wasserzeichen",
    h1: "PDF lokal stempeln, prüfen & im Stapel (ZIP)",
    managerIntro:
      "Öffnen Sie lokale PDF-Rechnungen, Angebote oder ZUGFeRD-Sichtteile direkt im Browser. Platzieren Sie Kontierungs-, Eingangs- oder Firmenstempel im exakten 1:1-Millimetermaß mit Multiplizieren-Mischmodus – ganz ohne Server-Upload.",
    primaryCta: "PDF-Datei auswählen",
    primaryNote: "100 % lokal im Browser · kein Upload",
    stepsHeading: "In 3 Schritten PDF lokal stempeln",
    steps: [
      {
        title: "Stempel erstellen oder Vorlage wählen",
        detail:
          "Gestalten Sie Kontierungsstempel (60×40 mm), Eingangsstempel Blau/Rot oder D-A-CH-Firmenstempel und speichern Sie lokal.",
      },
      {
        title: "PDF-Datei lokal öffnen (bis 50 MB)",
        detail:
          "Die Datei bleibt ausschließlich in Ihrer Browser-IndexedDB und wird an keinen Server übertragen.",
      },
      {
        title: "Im 1:1-Maßstab stempeln & exportieren",
        detail:
          "Stempel platzieren, bei Bedarf drehen und mit Multiplizieren-Mischmodus ohne Wasserzeichen exportieren.",
      },
    ],
    faqsHeading: "Häufige Fragen zum PDF-Stempeln",
    faqs: [
      {
        question: "Werden meine Rechnungen wirklich nicht auf einen Server hochgeladen?",
        answer:
          "Nein. Rendering (pdf.js) und Export (pdf-lib) laufen komplett im Speicher Ihres Browsers – ideal für DSGVO-Anforderungen.",
      },
      {
        question: "Werden Linien der PDF-Rechnung vom Stempel überdeckt?",
        answer:
          "Nein. Dank PDF-Multiplizieren-Mischmodus (Multiply) bleiben Tabellenlinien und schwarzer Text unter dem Stempel klar erkennbar.",
      },
      {
        question: "Kann ich mehrere PDFs gleichzeitig stempeln?",
        answer:
          "Ja, im Stapel-Modus lassen sich bis zu 3 PDFs kostenlos und bis zu 200 lokale PDFs mit Web Pro lokal als ZIP exportieren (Einzel-PDFs sind dauerhaft kostenlos).",
      },
    ],
    nextHeading: "Dokument abschließen",
    editorCta: "Zuerst Stempel erstellen",
    guideCta: "PDF-Stempel-Anleitung",
    templatesCta: "D-A-CH-Vorlagen ansehen",
    sealsCta: "Meine Stempel öffnen",
    alternateLabel: "English version →",
  },

  fr: {
    seoTitle: "Tamponner un PDF gratuitement en local (Format 1:1)",
    seoDescription:
      "Apposez un cachet commercial, tampon dateur REÇU LE / BON POUR ACCORD ou grille COMPTABILISÉ sur vos PDF localement sans téléversement ni filigrane.",
    seoKeywords: [
      "apposer tampon sur PDF gratuitement",
      "tampon numérique PDF gratuit",
      "tampon dateur PDF en ligne",
      "tamponner PDF sans upload RGPD",
      "tamponner plusieurs PDF ZIP",
    ],
    ogLocale: "fr_FR",
    homeLabel: "Accueil",
    breadcrumbLabel: "Tamponner un PDF",
    appName: "Easy Seal Outil PDF local",
    badge: "100 % navigateur · Zéro envoi serveur · Échelle 1:1 · Sans filigrane",
    h1: "Tamponner un PDF localement (1:1 & lot ZIP)",
    managerIntro:
      "Ouvrez vos devis, bons de livraison ou factures PDF directement dans votre navigateur, placez votre cachet au millimètre près avec fusion Produit (Multiply) et exportez sans filigrane — aucune donnée n'est envoyée sur serveur.",
    primaryCta: "Choisir un fichier PDF",
    primaryNote: "Traitement 100 % local · Conforme RGPD",
    stepsHeading: "Tamponner un PDF en 3 étapes",
    steps: [
      {
        title: "Créer ou choisir un tampon",
        detail:
          "Préparez un cachet commercial (France/Belgique/Québec), tampon dateur ou grille comptable dans l'éditeur.",
      },
      {
        title: "Ouvrir le PDF depuis votre appareil",
        detail:
          "Jusqu'à 50 Mo, stocké uniquement dans l'IndexedDB de votre navigateur.",
      },
      {
        title: "Placer à l'échelle 1:1 et exporter",
        detail:
          "Positionnez le cachet, ajustez l'angle si besoin et exportez un PDF net sans filigrane.",
      },
    ],
    faqsHeading: "Questions fréquentes",
    faqs: [
      {
        question: "Mes PDF confidentiels sont-ils envoyés vers un serveur ?",
        answer:
          "Jamais. L'affichage (pdf.js) et l'incrustation (pdf-lib) s'exécutent intégralement dans votre navigateur.",
      },
      {
        question: "Puis-je tamponner plusieurs PDF d'un coup ?",
        answer:
          "Oui, le traitement par lot traite jusqu'à 200 PDF localement vers une archive ZIP (déblocable avec Web Pro ; le tamponnage unitaire reste 100 % gratuit).",
      },
    ],
    nextHeading: "Finaliser votre document",
    editorCta: "Créer un tampon d'abord",
    guideCta: "Lire le guide PDF",
    templatesCta: "Parcourir les modèles",
    sealsCta: "Ouvrir Mes tampons",
    alternateLabel: "English version →",
  },
};
