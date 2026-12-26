import type { Metadata } from "next";
import type { LanguageCode } from "@/store/useSettingStore";
import {
  getCreatorEntity,
  getIosAppEntity,
  getOgImageUrl,
  getOrganizationEntity,
  getWebAppEntity,
  SITE_NAME,
  SITE_URL,
  type FaqItem,
} from "@/lib/seo";

import {
  FEATURED_TEMPLATE_CARDS,
  type LocalizedTemplateCard,
} from "@/lib/featured-template-cards";

export { LOCALE_HOME_PATHS, LOCALE_LABELS } from "@/lib/locale-paths";
export type { LocalizedTemplateCard };

export const HOME_HREFLANG_ALTERNATES: Record<string, string> = {
  "zh-CN": SITE_URL,
  "zh-TW": `${SITE_URL}/zh-tw`,
  "zh-HK": `${SITE_URL}/zh-tw`,
  ja: `${SITE_URL}/ja`,
  ko: `${SITE_URL}/ko`,
  en: `${SITE_URL}/en`,
  de: `${SITE_URL}/de`,
  fr: `${SITE_URL}/fr`,
  "x-default": `${SITE_URL}/en`,
};

export interface LocalizedHomeContent {
  locale: LanguageCode;
  path: string;
  ogLocale: string;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string[];
  badge: string;
  h1Line1: string;
  h1Line2: string;
  heroDescription: string;
  primaryCta: string;
  secondaryCta: string;
  trustPoints: [string, string, string, string];
  templatesHeading: string;
  templatesSubheading: string;
  templatesCtaLabel: string;
  pdfGuideLabel: string;
  templateCardAction: string;
  templates: LocalizedTemplateCard[];
  featuresHeading: string;
  featuresSubheading: string;
  features: { title: string; description: string }[];
  stepsHeading: string;
  stepsSubheading: string;
  steps: {
    step: string;
    title: string;
    description: string;
    href: string;
    cta: string;
  }[];
  comparisonHeading: string;
  comparisonSubheading: string;
  comparisonColumns: [string, string, string];
  comparisonRows: { dimension: string; easySeal: string; cloud: string }[];
  faqHeading: string;
  faqSubheading: string;
  faqs: FaqItem[];
  bottomTitle: string;
  bottomDescription: string;
  bottomPrimaryCta: string;
  bottomSecondaryCta: string;
}

export const LOCALIZED_HOME_CONTENT: Record<LanguageCode, LocalizedHomeContent> = {
  "zh-CN": {
    locale: "zh-CN",
    path: "/",
    ogLocale: "zh_CN",
    seoTitle: "Easy Seal - 免费在线电子印章制作与 PDF 本地盖章工具",
    seoDescription:
      "Easy Seal 免费在线电子印章制作与 PDF 本地盖章工具。支持公司公章、合同专用章、财务章、带税号发票章、质检合格章、个人私章与多页骑缝章制作，一键导出 300 DPI 高清透明背景 PNG 并直接为 PDF 盖章，100% 浏览器本地处理，文件不上传服务器、免注册、无水印。",
    seoKeywords: [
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
      "Easy Seal",
    ],
    badge: "纯浏览器本地运行 · 文件不上传服务器 · 免费无水印",
    h1Line1: "免费在线电子印章制作",
    h1Line2: "与 PDF 本地盖章工具",
    heroDescription:
      "轻松生成高清透明背景的公司公章、合同专用章、财务章、发票章与个人私章，并可直接在浏览器内拖拽到 PDF 合同任意页面完成盖章与导出，全程本地计算保护文档隐私。",
    primaryCta: "立即免费制作印章",
    secondaryCta: "上传 PDF 在线盖章",
    trustPoints: [
      "透明背景 PNG 导出",
      "免注册免登录",
      "离线本地处理不泄密",
      "支持多页 PDF 精准盖章",
    ],
    templatesHeading: "常用电子印章模板，一键在线编辑",
    templatesSubheading:
      "涵盖企业公章、合同专用章、椭圆发票章、财务专用章、质检章与个人姓名私章，点击即可替换文字并导出透明底 PNG。",
    templatesCtaLabel: "浏览全部印章模板专题",
    pdfGuideLabel: "PDF 盖章教程",
    ...FEATURED_TEMPLATE_CARDS["zh-CN"],
    featuresHeading: "为什么选择 Easy Seal？",
    featuresSubheading:
      "把专业排版能力与本地隐私安全结合到一个轻量网页工具里，打开即用。",
    features: [
      {
        title: "精细电子印章制作",
        description:
          "支持圆形、椭圆、方形、长方形与三角形印章，实时调节弧形文字、字体字号、五角星图案、防伪编码与边框宽度。",
      },
      {
        title: "高清透明背景 PNG",
        description:
          "内置 2 倍及以上高分辨率 Canvas 渲染，一键导出透明底无水印 PNG，直接插入 Word、WPS、Excel 或设计稿。",
      },
      {
        title: "浏览器本地 PDF 盖章",
        description:
          "直接打开多页 PDF 合同或表单，自由拖拽电子印章到任意页面，支持缩放、旋转与精准坐标导出，完整保留原文档清晰度。",
      },
      {
        title: "零上传隐私安全架构",
        description:
          "所有渲染、编辑与存储均在您的设备本地完成（IndexedDB + pdf-lib），敏感合同与印章数据绝不经过第三方服务器。",
      },
    ],
    stepsHeading: "3 步完成电子印章制作与 PDF 盖章",
    stepsSubheading:
      "无需安装 PS 或桌面客户端，全流程在浏览器里不到 1 分钟即可搞定。",
    steps: [
      {
        step: "01",
        title: "选模板或自由定制印章",
        description:
          "从公司公章、合同专用章、发票章、财务章、私章等内置模板起步，按需修改文字、颜色、尺寸与编码。",
        href: "/seal-editor?id=new",
        cta: "打开印章编辑器",
      },
      {
        step: "02",
        title: "本地保存或导出透明 PNG",
        description:
          "一键保存到浏览器本地印章库方便反复复用，或直接下载高清透明背景 PNG 图片用于各类办公软件。",
        href: "/seals",
        cta: "管理我的印章",
      },
      {
        step: "03",
        title: "导入 PDF 拖拽盖章并导出",
        description:
          "选择本地 PDF 文档，将印章拖至指定位置并调整大小与角度，几秒内即可生成并下载盖章后的新 PDF。",
        href: "/pdf",
        cta: "前往 PDF 盖章",
      },
    ],
    comparisonHeading: "纯本地处理 vs 传统云端盖章网站",
    comparisonSubheading:
      "合同、报价单和内部公文都包含敏感信息，选择不上传服务器的本地工具更安心。",
    comparisonColumns: ["对比项", "Easy Seal（纯本地运行）", "传统在线云端工具"],
    comparisonRows: [
      {
        dimension: "文件隐私安全",
        easySeal: "100% 浏览器本地处理，文件不上传任何服务器",
        cloud: "需将合同 PDF 上传至第三方云端服务器处理",
      },
      {
        dimension: "费用与水印",
        easySeal: "完全免费、无需登录注册、导出无水印",
        cloud: "常见次数限制、强制登录或付费去水印",
      },
      {
        dimension: "印章 + PDF 一体化",
        easySeal: "制作透明电子印章 + PDF 拖拽盖章一站完成",
        cloud: "通常需在多个工具间来回导出再上传",
      },
      {
        dimension: "网络依赖",
        easySeal: "页面加载后断网也能本地编辑与导出",
        cloud: "强依赖上传下载带宽，大文件耗时久",
      },
    ],
    faqHeading: "常见问题解答（FAQ）",
    faqSubheading: "关于电子印章制作、透明背景导出与本地 PDF 盖章的高频疑问",
    faqs: [
      {
        question: "Easy Seal 制作电子印章和给 PDF 盖章是免费的吗？会有水印吗？",
        answer:
          "完全免费，无需注册或登录，导出的高清透明背景 PNG 印章和盖章后的 PDF 文档均不添加任何水印。",
      },
      {
        question: "上传 PDF 合同盖章会泄露文件隐私吗？",
        answer:
          "不会。Easy Seal 100% 在您的浏览器本地运行（基于 Canvas、pdf.js、pdf-lib 与 IndexedDB），所有印章配置和 PDF 文件均不会上传至任何服务器，甚至在断网环境下也能正常处理。",
      },
      {
        question: "支持哪些常见的电子印章样式？",
        answer:
          "内置圆形公司公章、合同专用章、椭圆形发票专用章、长方形财务专用章、三角形质检合格章与作废章、方形个人姓名私章以及日韩印鉴样式，并支持自定义文字、字体、颜色、边框、五角星和防伪编号。",
      },
      {
        question: "导出的电子印章图片是透明背景吗？可以用于 Word 或 WPS 吗？",
        answer:
          "是的，印章编辑器默认导出高分辨率透明背景 PNG 图片，可以直接插入 Word、WPS、Excel、PPT 或用于本工具的 PDF 在线盖章功能。",
      },
      {
        question: "如何在浏览器里直接给 PDF 文档添加电子印章？",
        answer:
          "先在印章编辑器中创建并保存印章，再进入 PDF 管理页面选择本地 PDF 文件并点击“签名”，将印章拖拽到目标页面任意位置，自由调整大小、旋转角度与透明度后即可一键导出盖章后的新 PDF。",
      },
      {
        question: "关闭浏览器后，我创建的印章和 PDF 会丢失吗？",
        answer:
          "您的印章模板和导入的 PDF 默认保存在当前浏览器的本地 IndexedDB 中，正常刷新或重启浏览器不会丢失。如需跨浏览器同步印章库，可通过右上角或设置中开通 Web Pro 并使用激活码开启云同步（云端仅同步印章配置，PDF 文件始终仅留在本机）；重要印章也建议随时导出 PNG 备份。",
      },
    ],
    bottomTitle: "立即开始制作您的专属电子印章",
    bottomDescription:
      "无需注册、永久免费、无水印导出，所有数据仅保存在您的本地浏览器中。",
    bottomPrimaryCta: "免费制作电子印章",
    bottomSecondaryCta: "打开 PDF 盖章工具",
  },

  "zh-TW": {
    locale: "zh-TW",
    path: "/zh-tw",
    ogLocale: "zh_TW",
    seoTitle: "台灣公司大小章 & 香港公司印章產生器 - 免費 PDF 本機蓋章",
    seoDescription:
      "免費線上製作台灣公司大小章（8分/9分/1吋、5分/6分小章）、統一發票章、民國年日期章，以及香港小圓章 Company Chop 與簽名條形章。一鍵複製透明 PNG、1:1 本機 PDF 蓋章與騎縫章，免註冊、無浮水印、不上傳。",
    seoKeywords: [
      "台灣公司大小章產生器",
      "公司大小章線上製作",
      "統一發票專用章產生器",
      "免用統一發票專用章",
      "民國年日期章製作",
      "香港公司印章製作",
      "香港小圓章 Company Chop",
      "香港簽名條形章製作",
      "原子印線上製作",
      "透明背景印章 PNG",
      "PDF 線上蓋章不上傳",
      "PDF 騎縫章免費",
      "Easy Seal",
    ],
    badge: "100% 瀏覽器本機運算 · 檔案不上傳伺服器 · 1:1 實體尺寸 · 免費無浮水印",
    h1Line1: "台灣大小章 & 香港公司印章產生器",
    h1Line2: "1:1 透明 PNG 與 PDF 本機蓋章",
    heroDescription:
      "內建台灣 8 分／9 分／1 吋公司大章、5 分／6 分負責人小章、統一發票／免用發票章、民國年自動日期章，以及香港 Ø 21 mm 雙外圈 Company Chop、64×24 mm 條形簽名章與核實正本印章。一鍵複製貼上 Word／Excel，或直接在瀏覽器本機為報價單與合約 PDF 蓋章、加騎縫章，全程不上傳伺服器。",
    primaryCta: "立即免費製作印章",
    secondaryCta: "匯入 PDF 本機蓋章",
    trustPoints: [
      "台灣大小章 / 香港原子印 1:1 比例",
      "一鍵複製透明 PNG 貼入 Word / Excel",
      "PDF 全程本機處理不上傳、可離線",
      "支援騎縫章、扁平化防刪與批次 ZIP",
    ],
    templatesHeading: "台灣與香港商務常用電子印章範本",
    templatesSubheading:
      "涵蓋台灣公司大小章、統一發票章、免用發票章、民國年收件日期章、香港簽名條形章、小圓章、橢圓章與核實正本印章，點擊即可修改文字、統編或 BR 號碼並匯出透明 PNG。",
    templatesCtaLabel: "瀏覽台港全系列印章專題",
    pdfGuideLabel: "PDF 蓋章教學",
    ...FEATURED_TEMPLATE_CARDS["zh-TW"],
    featuresHeading: "專為台灣與香港商務用印打造",
    featuresSubheading:
      "精準對齊台港實體印章規範與零上傳隱私架構，開啟網頁即可立即製作與本機蓋章。",
    features: [
      {
        title: "台灣大小章・發票章・民國年日期",
        description:
          "完整支援 5 分／6 分小章、8 分／9 分／1 吋大章（標楷體／篆體無五星）、40×35 mm 統一發票／免用發票章，以及自動更新的民國年（115.12.16／民國115年）收發審核章。",
      },
      {
        title: "香港小圓章・條形簽名章・原子印",
        description:
          "內建藍／紫色 Ø 21–24 mm 雙外圈 Company Chop、64×24 mm For and on behalf of 簽名條形章、45×30 mm 橢圓公司章與 DD/MM/YYYY 中英雙語收訖／核實正本印章。",
      },
      {
        title: "300/600 DPI 透明 PNG 與一鍵複製",
        description:
          "高解析度 Canvas 即時繪製，點擊「複製 PNG」即可直接按 Ctrl+V／⌘+V 貼入 Word、Excel 或 Google Docs；亦支援實章拍照多色去背與 1:1 刻章級 SVG／DXF 匯出。",
      },
      {
        title: "零上傳本機 PDF 蓋章與扁平化防刪",
        description:
          "在瀏覽器本機（pdf.js + pdf-lib + IndexedDB）以 1:1 毫米尺寸與 Multiply 疊印為報價單、合約 PDF 蓋章或加騎縫章，支援向量無損扁平化防刪與最多 200 份批次打包 ZIP。",
      },
    ],
    stepsHeading: "3 步驟完成台港電子印章製作與 PDF 蓋章",
    stepsSubheading: "無需安裝 Photoshop 或桌面軟體，免登入 1 分鐘內於瀏覽器搞定。",
    steps: [
      {
        step: "01",
        title: "套用台灣或香港 1:1 範本",
        description:
          "挑選台灣大小章、統一發票章、民國日期章，或香港小圓章、簽名條形章，修改公司抬頭、統編／BR 號碼、字型與印泥色彩。",
        href: "/zh-tw/seal-editor?id=new",
        cta: "開啟印章編輯器",
      },
      {
        step: "02",
        title: "一鍵複製 PNG 或存入本機印章庫",
        description:
          "點擊「複製 PNG」直接貼上 Word／Excel，或儲存至瀏覽器本機印章庫方便日後反覆蓋印，亦支援實體紅藍章拍照自動去背。",
        href: "/seals?lang=zh-TW",
        cta: "管理我的印章",
      },
      {
        step: "03",
        title: "匯入 PDF 1:1 蓋章、騎縫章並匯出",
        description:
          "選取本機 PDF 報價單、請款單或合約，拖曳印章並可同時疊加手寫簽名或加蓋騎縫章，開啟扁平化防刪後無浮水印下載。",
        href: "/zh-tw/pdf",
        cta: "前往 PDF 蓋章",
      },
    ],
    comparisonHeading: "純本機處理 vs 傳統雲端蓋章網站",
    comparisonSubheading:
      "報價單、請款單、商業合約與統編資料皆屬機密，選擇檔案完全不離開電腦的本機工具更安心。",
    comparisonColumns: ["比較項目", "Easy Seal（純本機運行）", "傳統線上雲端工具"],
    comparisonRows: [
      {
        dimension: "檔案隱私安全",
        easySeal: "100% 瀏覽器本機運算，PDF 絕不上傳任何伺服器（斷網可驗證）",
        cloud: "需將 PDF 合約與公司印章上傳至第三方伺服器處理",
      },
      {
        dimension: "台港規格與民國年",
        easySeal: "內建台灣大小章（分／吋）、統編發票章、民國日期、香港原子印 1:1 比例",
        cloud: "多為通用或簡體圓章，常誤帶五角星且缺乏台港實寸規範",
      },
      {
        dimension: "費用與浮水印",
        easySeal: "完全免費、免註冊登入、匯出無浮水印與次數限制",
        cloud: "常有每日次數上限、強制註冊或付費去浮水印",
      },
      {
        dimension: "PDF 專業能力",
        easySeal: "Multiply 疊印、騎縫章、向量無損扁平化防刪、批次蓋章 ZIP",
        cloud: "易壓縮模糊原文字或留下白底方框",
      },
    ],
    faqHeading: "台灣與香港用戶常見問題（FAQ）",
    faqSubheading: "關於台灣大小章尺寸、香港 Company Chop、透明去背與本機 PDF 蓋章的常見疑問",
    faqs: [
      {
        question: "台灣公司大小章常見尺寸（5分/6分/8分/9分/1吋）這裡都有 1:1 比例嗎？",
        answer:
          "有。編輯器內建台灣公司大章 8 分（24×24 mm）、9 分（27×27 mm）、1 吋（30×30 mm）以及負責人小章 5 分（15×15 mm）、6 分圓章（18×18 mm），皆為正統無五角星排版並鎖定 1:1 實體毫米比例，蓋到 PDF 報價單上不會忽大忽小。",
      },
      {
        question: "香港公司的條形簽名章和小圓章（Company Chop）可以直接疊加手寫簽名嗎？",
        answer:
          "可以。香港 64×24 mm 條形簽名章已預留 For and on behalf of 與 Authorized Signature(s) 中間的簽名橫線與留白，進入 PDF 蓋章工作台後可直接搭配內建手寫簽名板疊簽，並支援經典海藍與商務紫印泥。",
      },
      {
        question: "將報價單或合約 PDF 匯入蓋章會上傳到雲端伺服器嗎？",
        answer:
          "完全不會。所有 PDF 渲染（pdf.js）與印章寫入（pdf-lib）皆在您的瀏覽器本機記憶體執行，檔案絕不會離開您的電腦，頁面載入後甚至可關閉 Wi-Fi 離線操作。",
      },
      {
        question: "匯出的透明印章可以用在 Word、Excel 或 Google Docs 嗎？",
        answer:
          "可以。編輯器支援一鍵「複製 PNG」直接 Ctrl+V／⌘+V 貼上，或匯出 300/600 DPI 透明去背 PNG；於 Word 設為「浮於文字上方」即可自然疊印在簽章欄上。",
      },
      {
        question: "生成的電子印章等同台灣《電子簽章法》或香港《電子交易條例》的法定數位簽章嗎？",
        answer:
          "不等同。視覺電子印章屬於本機排版與日常商務用印輔助工具，不具備 CA 數位憑證與不可否認性，適用於報價單、請款單、內部簽核與設計打樣；重大對外合約或契據（Deed）請依台灣《電子簽章法》或香港《公司條例》／《電子交易條例》使用合規憑證簽署。",
      },
    ],
    bottomTitle: "立即免費製作台灣大小章與香港公司印章",
    bottomDescription:
      "免註冊、免費無浮水印，1:1 實體比例透明 PNG 與本機 PDF 蓋章全程不離本機。",
    bottomPrimaryCta: "免費製作電子印章",
    bottomSecondaryCta: "開啟 PDF 蓋章工具",
  },

  ja: {
    locale: "ja",
    path: "/ja",
    ogLocale: "ja_JP",
    seoTitle: "Easy Seal｜無料の電子印鑑・ハンコ作成＆PDF押印（登録不要・商用可）",
    seoDescription:
      "認印・日付印（令和・西暦対応）・会社角印・住所印のハンコを背景透過PNGで無料作成。登録不要・透かしなし・商用利用OK。実物印鑑の写真透過や、請求書・契約書PDFを開いたままその場で作成＆サーバー非送信で安全押印・契印・一括ZIP処理までブラウザ完結。",
    seoKeywords: [
      "電子印鑑 作成 無料",
      "ハンコ 作成 無料 透過",
      "PDF ハンコ 押す 無料",
      "PDFに電子印鑑を押す",
      "電子印鑑 商用利用 無料",
      "電子印鑑 透過 PNG",
      "日付印 作成 無料",
      "データ印 令和 作成",
      "認印 作成 オンライン",
      "角印 作成 無料",
      "PDF 押印 無料 登録不要",
      "PDF 一括押印 無料",
      "印鑑 背景透過 無料",
      "インボイス 請求書 押印",
      "Easy Seal",
    ],
    badge: "PDF端末内処理 · 登録不要・無料・商用利用OK・透かしなし",
    h1Line1: "無料の電子印鑑・ハンコ作成ツール",
    h1Line2: "登録不要・ブラウザ完結でPDFに直接押印",
    heroDescription:
      "認印・日付印（令和/西暦自動対応）・会社角印・横判を背景透過PNGで即座に作成し、実物ハンコの写真透過にも対応。請求書・見積書・社内稟議書PDFを開いたままその場で電子印鑑を作って押印でき、登録不要・透かしなし・商用利用OK、サーバー送信ゼロで安全に完結します。",
    primaryCta: "無料で電子印鑑を作成",
    secondaryCta: "PDFに電子印鑑を押す",
    trustPoints: [
      "無料・登録不要・透かしなし・商用利用OK",
      "300dpi相当の背景透過PNG・ワンクリックコピー",
      "PDFサーバー非送信・オフライン動作OK",
      "複数PDF一括押印・契印・印影固定（フラット化）対応",
    ],
    templatesHeading: "日本のビジネスで定番の電子印鑑テンプレート",
    templatesSubheading:
      "認印・日付印（令和対応）・会社角印・承認印・在中印・横判住所印・社内回覧枠まで収録。クリックするだけで文字や日付を編集し、Excelへの貼り付けやPDF押印に使えます。",
    templatesCtaLabel: "印鑑テンプレート一覧",
    pdfGuideLabel: "PDF押印ガイド",
    ...FEATURED_TEMPLATE_CARDS.ja,
    featuresHeading: "Easy Seal が選ばれる理由",
    featuresSubheading:
      "社外秘の見積書・請求書・社内稟議書でも安心して使える、PDF非送信のブラウザ完結設計。",
    features: [
      {
        title: "日本式ビジネス印鑑に完全対応",
        description:
          "認印・日付印（令和/西暦自動更新）・会社角印・横判住所印・回覧枠・承認印まで豊富に搭載。実寸mmサイズやかすれ表現も自在に調整できます。",
      },
      {
        title: "印刷してもくっきり高画質・ワンクリックコピー",
        description:
          "印刷してもにじまない高解像度（300dpi/600dpi相当）の透過PNGで出力。クリップボードへ直接コピーしてExcel・Wordへそのまま貼り付けられます。",
      },
      {
        title: "PDF押印・文字入力・一括処理まで1画面",
        description:
          "ブラウザ上でPDFを開き、1:1実寸・乗算合成で自然に押印。テキスト・手書きサイン追加、印影固定（フラット化）、複数PDF一括ZIP出力にも対応します。",
      },
      {
        title: "PDFは端末内で処理、印影は同期ON時のみ送信",
        description:
          "PDFは端末内で処理されます。印影は同期を有効にした場合のみサーバーに送信されます。読み込み後はWi-Fiを切ったオフライン環境でもそのまま動作します。",
      },
    ],
    stepsHeading: "3ステップで電子印鑑作成からPDF押印まで完了",
    stepsSubheading: "ソフトのインストールもアカウント登録も不要。MacでもWindowsでも1分で完了します。",
    steps: [
      {
        step: "01",
        title: "テンプレートから印鑑をカスタマイズ",
        description:
          "認印・日付印（令和対応）・会社角印・横判などを選び、氏名・会社名・実寸サイズ・色・かすれ具合を調整します。",
        href: "/ja/seal-editor?id=new",
        cta: "印鑑エディターを開く",
      },
      {
        step: "02",
        title: "ワンクリックコピーまたは透過PNG保存",
        description:
          "Excel・Wordへそのまま貼れるクリップボードコピーや透過PNG保存に対応。ブラウザ内に保存して再利用も可能です。",
        href: "/seals?lang=ja",
        cta: "印鑑ライブラリを見る",
      },
      {
        step: "03",
        title: "PDFを読み込み押印して安全に書き出し",
        description:
          "手元のPDFを開いてドラッグ配置。印影固定（フラット化）や一括押印（ZIP）で、元の文字品質を保ったまま書き出せます。",
        href: "/ja/pdf",
        cta: "PDFに押印する",
      },
    ],
    comparisonHeading: "完全ローカル処理 vs 従来のクラウド電子印鑑サイト",
    comparisonSubheading:
      "請求書や稟議書には取引先情報や金額が含まれます。外部サーバーへアップロードしない仕組みなら情報漏洩リスクを最小化できます。",
    comparisonColumns: ["比較項目", "Easy Seal（完全ローカル）", "一般的なクラウドツール"],
    comparisonRows: [
      {
        dimension: "セキュリティ・機密性",
        easySeal: "PDFは100%端末内で処理。印影は同期を有効にした場合のみサーバーに送信されます（断網検証可）",
        cloud: "PDFファイルを外部サーバーへアップロードが必要",
      },
      {
        dimension: "料金・透かし・登録",
        easySeal: "印鑑作成・単体PDF押印は完全無料・登録不要・透かしなし（PDF一括押印は無料3件／Web Pro最大200件・各150MB）",
        cloud: "回数制限・会員登録必須・月額サブスク誘導が多い",
      },
      {
        dimension: "印鑑作成＋PDF押印",
        easySeal: "透過PNGコピー・実物印影の透過抽出・PDF押印・一括ZIPまで完結",
        cloud: "別々のサービスを行き来する手間がかかる",
      },
      {
        dimension: "Mac対応・オフライン動作",
        easySeal: "Windows・Mac・iPhone対応。読み込み後はオフラインでも動作",
        cloud: "Windows専用ソフトや常時通信前提が多い",
      },
    ],
    faqHeading: "よくある質問（FAQ）",
    faqSubheading: "電子印鑑の透過PNG作成、PDF押印、法的効力に関する疑問にお答えします",
    faqs: [
      {
        question: "本当に無料で透かし（ウォーターマーク）も入りませんか？",
        answer:
          "はい。Web版の印鑑作成、透過PNGコピー／書き出し、単体PDF押印は登録不要・無料・透かしなしでご利用いただけます。複数PDFの一括押印（ZIP）は無料3件まで、Web Pro（買い切り版）で最大200件（各150MB）まで対応しています。",
      },
      {
        question: "社外秘の請求書や社内稟議書PDFを読み込んでも安全ですか？",
        answer:
          "はい。PDFの表示・押印・一括ZIP書き出しはすべてお使いのブラウザ内部でのみ処理され、外部サーバーへ送信・保存されることは一切ありません。ページ読み込み後にWi-Fiをオフにした状態でも動作をご確認いただけます。",
      },
      {
        question: "作成した電子印鑑は法的効力のある「電子署名」になりますか？",
        answer:
          "いいえ。本ツールで作成・押印する印影は画像データであり、電子署名法に基づく「電子署名」やタイムスタンプではありません。請求書・見積書・社内回覧など商慣行上の用途にご利用いただき、法的証拠力が必要な重要契約には電子契約サービスをご併用ください。",
      },
      {
        question: "作成した電子印鑑は Excel や Word、Mac でも使えますか？",
        answer:
          "使えます。ソフトのインストール不要でWindows・Mac両対応です。エディターの「画像をコピー」を押せば、背景透過PNGのままExcelやWordへ Ctrl+V（Macは ⌘+V）で直接貼り付けられます。",
      },
      {
        question: "日付印（データ印）は和暦（令和）や自動更新に対応していますか？",
        answer:
          "はい。西暦（2026.12.14 / '26.12.14）と和暦（R8.12.14 / 令8.12.14 / 令和8年12月14日）をワンクリックで切り替えられ、カレンダーでの日付指定や上段の2行部署名入力にも対応しています。",
      },
    ],
    bottomTitle: "今すぐ無料で電子印鑑を作成しましょう",
    bottomDescription:
      "登録不要・サーバー送信ゼロ。認印・日付印（令和対応）・会社角印の作成からPDF押印・一括処理までブラウザだけで完結します。",
    bottomPrimaryCta: "電子印鑑を作成する",
    bottomSecondaryCta: "PDFに押印する",
  },

  ko: {
    locale: "ko",
    path: "/ko",
    ogLocale: "ko_KR",
    seoTitle: "EasySeal - 무료 전자도장 만들기 & PDF 날인",
    seoDescription:
      "회원가입 없이 무료로 회사 직인·업무용 도장·성명인을 투명 PNG로 만들고 브라우저에서 바로 PDF 날인·간인하세요. 서버 업로드 없음, 워터마크 없음.",
    seoKeywords: [
      "전자도장 만들기 무료",
      "투명 도장 만들기",
      "회사 직인 전자도장",
      "PDF 도장 넣기 무료",
      "온라인 도장 생성기",
      "결재 도장 만들기",
      "사업자 명판 만들기",
      "무료 전자도장",
      "EasySeal",
    ],
    badge: "100% 브라우저 로컬 처리 · 서버 업로드 없음 · 무료 & 워터마크 없음",
    h1Line1: "무료 온라인 전자도장 만들기",
    h1Line2: "로컬 PDF 도장 넣기 도구",
    heroDescription:
      "회사 직인, 업무용 도장, 성명인, 결재 도장, 사업자 명판까지 투명 배경 고해상도 PNG로 바로 제작하고, 계약서·견적서 PDF를 서버에 올리지 않고 브라우저에서 안전하게 날인·저장하세요.",
    primaryCta: "무료로 전자도장 만들기",
    secondaryCta: "PDF에 도장 넣기",
    trustPoints: [
      "투명 배경 PNG 고해상도 저장",
      "회원가입·로그인 불필요",
      "계약서 PDF 서버 전송 없음",
      "여러 페이지 PDF 자유 날인",
    ],
    templatesHeading: "한국 업무 환경에 맞춘 전자도장 템플릿",
    templatesSubheading:
      "회사 직인, 업무용 도장, 성명인, 결재 도장, 사업자 명판, 접수인을 기본 제공합니다. 클릭 한 번으로 문구를 수정하고 투명 PNG 저장 및 PDF 날인을 바로 시작하세요.",
    templatesCtaLabel: "도장 템플릿 둘러보기",
    pdfGuideLabel: "PDF 날인 가이드",
    ...FEATURED_TEMPLATE_CARDS.ko,
    featuresHeading: "왜 EasySeal을 선택할까요?",
    featuresSubheading:
      "보안이 중요한 계약서와 회사 문서도 안심하고 처리할 수 있는 로컬 전용 웹 도구입니다.",
    features: [
      {
        title: "한국식 실무 도장 템플릿 지원",
        description:
          "회사 직인, 업무용 도장, 개인 성명인, 결재 도장, 사업자 명판, 접수/결재 스탬프까지 자유롭게 글꼴·색상·테두리를 커스터마이징할 수 있습니다.",
      },
      {
        title: "선명한 투명 배경 PNG 다운로드",
        description:
          "2배 고해상도 캔버스로 렌더링되어 배경이 투명한 PNG로 저장됩니다. 한글(HWP), 워드, 엑셀 문서에 깔끔하게 겹쳐 넣으세요.",
      },
      {
        title: "브라우저에서 바로 PDF 도장 넣기",
        description:
          "PDF 문서를 열고 만든 도장을 원하는 위치로 드래그하세요. 크기 조절과 회전이 자유롭고 원본 텍스트 선명도가 그대로 유지됩니다.",
      },
      {
        title: "서버 업로드 제로(0) 보안 구조",
        description:
          "모든 도장 생성과 PDF 편집이 사용자 브라우저(IndexedDB + pdf-lib) 내부에서만 실행되어 기밀 문서가 외부 서버로 전송되지 않습니다.",
      },
    ],
    stepsHeading: "3단계로 전자도장 제작부터 PDF 날인까지 완료",
    stepsSubheading: "프로그램 설치나 로그인 없이 1분 안에 끝납니다.",
    steps: [
      {
        step: "01",
        title: "템플릿 선택 후 문구 수정",
        description:
          "회사 직인, 성명인, 결재 도장, 사업자 명판 중 원하는 양식을 고르고 이름·상호·색상을 수정하세요.",
        href: "/ko/seal-editor?id=new",
        cta: "도장 편집기 열기",
      },
      {
        step: "02",
        title: "로컬 저장 또는 투명 PNG 다운로드",
        description:
          "워드·엑셀·한글용 투명 PNG를 내려받거나 브라우저 도장 보관함에 저장해 필요할 때마다 꺼내 쓰세요.",
        href: "/seals?lang=ko",
        cta: "내 도장 관리",
      },
      {
        step: "03",
        title: "PDF 불러오기 및 드래그 날인",
        description:
          "PDF 파일을 불러와 원하는 페이지에 도장을 배치하고 크기·각도를 맞춘 뒤 워터마크 없이 저장하세요.",
        href: "/ko/pdf",
        cta: "PDF 날인 시작",
      },
    ],
    comparisonHeading: "로컬 처리 vs 일반 클라우드 도장 사이트",
    comparisonSubheading:
      "계약서와 사업자 정보는 민감한 자산입니다. 서버에 파일을 올리지 않는 방식이 가장 안전합니다.",
    comparisonColumns: ["비교 항목", "Easy Seal (100% 로컬)", "일반 클라우드 사이트"],
    comparisonRows: [
      {
        dimension: "문서 보안",
        easySeal: "브라우저 내 로컬 처리, 외부 서버 전송 없음",
        cloud: "PDF와 도장 파일을 외부 서버로 업로드해야 함",
      },
      {
        dimension: "비용 및 워터마크",
        easySeal: "완전 무료, 로그인 불필요, 워터마크 없음",
        cloud: "횟수 제한, 회원가입 요구 또는 유료 워터마크 제거",
      },
      {
        dimension: "도장 제작 + PDF 날인",
        easySeal: "전자도장 제작과 PDF 날인을 한 곳에서 원스톱 처리",
        cloud: "도장 제작 사이트와 PDF 편집 사이트를 따로 사용",
      },
      {
        dimension: "오프라인 사용",
        easySeal: "페이지 로드 후 오프라인에서도 편집·내보내기 가능",
        cloud: "대용량 PDF 업로드·다운로드 시 네트워크 의존",
      },
    ],
    faqHeading: "자주 묻는 질문 (FAQ)",
    faqSubheading: "무료 전자도장 만들기와 PDF 도장 넣기에 대한 궁금증을 정리했습니다",
    faqs: [
      {
        question: "전자도장 제작과 PDF 날인이 정말 무료인가요?",
        answer:
          "네, 완전 무료이며 회원가입이나 로그인 없이 사용할 수 있습니다. 저장되는 투명 PNG와 PDF 모두 워터마크가 붙지 않습니다.",
      },
      {
        question: "계약서 PDF를 불러오면 서버에 저장되나요?",
        answer:
          "아니요. 모든 PDF와 도장 데이터는 사용자의 브라우저 내부(메모리 및 IndexedDB)에만 머무르며 어떠한 외부 서버로도 전송되지 않습니다.",
      },
      {
        question: "만든 투명 도장을 한글(HWP), 엑셀, 워드에 넣을 수 있나요?",
        answer:
          "가능합니다. 투명 배경 PNG 파일로 다운로드되므로 한글, 엑셀, 워드 문서에 그림으로 삽입한 뒤 '글 앞으로' 배치하면 자연스럽게 찍힙니다.",
      },
      {
        question: "한 PDF 문서의 여러 페이지에 도장을 찍을 수 있나요?",
        answer:
          "네, PDF 날인 화면에서 페이지를 이동하며 각 페이지에 하나 이상의 도장을 자유롭게 배치하고 회전·크기 조절 후 한 번에 내보낼 수 있습니다.",
      },
    ],
    bottomTitle: "지금 바로 무료로 나만의 전자도장을 만들어 보세요",
    bottomDescription:
      "회원가입 없음, 워터마크 없음, 서버 업로드 없음. 모든 작업이 브라우저에서 안전하게 완료됩니다.",
    bottomPrimaryCta: "전자도장 만들기",
    bottomSecondaryCta: "PDF 도장 넣기",
  },

  en: {
    locale: "en",
    path: "/en",
    ogLocale: "en_US",
    seoTitle: "EasySeal - Dynamic PDF Stamp Maker & Local PDF Stamper",
    seoDescription:
      "Create dynamic APPROVED, PAID, RECEIVED, AEC drawing review (3\"×2\") & AP invoice coding PDF stamps at 1:1 scale locally. Zero uploads, free, no watermark.",
    seoKeywords: [
      "add dynamic stamp to PDF online",
      "custom PDF approval stamp online",
      "AEC drawing review stamp PDF tool",
      "AP invoice coding stamp PDF",
      "paid received date stamp PDF",
      "transparent png stamp maker",
      "stamp PDF offline browser no upload",
      "corporate seal PNG generator",
      "EasySeal",
    ],
    badge: "100% Local PDF Processing · No PDF Uploads · 1:1 Inch/mm Scale · No Watermark",
    h1Line1: "Dynamic PDF Stamp Maker",
    h1Line2: "& 1:1 Local PDF Stamper",
    heroDescription:
      "Build interactive 2\"×1\" approval & two-tone RECEIVED date stamps, 3\"×2\" AEC drawing review tables, AP invoice coding grids, and corporate seals—then stamp multi-page PDFs locally at true physical scale with Multiply ink blending and zero cloud uploads.",
    primaryCta: "Create Dynamic Stamp",
    secondaryCta: "Stamp a PDF Locally",
    trustPoints: [
      "1:1 Inch & mm Physical Scale",
      "Interactive Table & Date Stamps",
      "Works Offline, PDFs Stay Local",
      "No $239+/yr Subscription",
    ],
    templatesHeading: "Dynamic Workflow, AEC Review & Corporate Templates",
    templatesSubheading:
      "Click any Trodat-proportioned preset to customize status pills, GL coding rows, live US/UK/AU dates, or corporate seal numbers and stamp directly onto PDFs.",
    templatesCtaLabel: "Browse Template Hub",
    pdfGuideLabel: "PDF Stamping Guide",
    ...FEATURED_TEMPLATE_CARDS.en,
    featuresHeading: "Why Teams Switch to EasySeal",
    featuresSubheading:
      "Designed as a fast, zero-upload browser alternative to expensive $239–$440/yr PDF suites and single-use watermarked stamp generators.",
    features: [
      {
        title: "Interactive AP & AEC Table Stamps",
        description:
          "Fill GL codes, cost centers, PO numbers, AEC submittal statuses (APPROVED, REVIEWED, REJECTED), and live dates right in the browser.",
      },
      {
        title: "True 1:1 Inch & mm Physical Scale",
        description:
          "2\"×1\", 2.5\"×1.5\", and 3\"×2\" templates automatically map at 72 pt/in onto PDF sheets, plus 2x transparent PNG export for Word or Docs.",
      },
      {
        title: "Multiply Ink Blend & Sharp Vector PDFs",
        description:
          "PDF stamps embed with Multiply blend mode so table lines remain visible without black boxes or rasterizing underlying CAD/contract text.",
      },
      {
        title: "Local-First Privacy Architecture",
        description:
          "All rendering and PDF editing run locally via HTML5 Canvas, pdf.js, pdf-lib, and IndexedDB. PDFs stay on your device. Stamps are uploaded only when you enable sync.",
      },
    ],
    stepsHeading: "Stamp Any PDF in 3 Simple Steps",
    stepsSubheading:
      "No desktop install, no cloud upload, and no subscription required.",
    steps: [
      {
        step: "01",
        title: "Pick a Dynamic or Table Preset",
        description:
          "Start from APPROVED/RECEIVED date stamps, AEC Drawing Review (3\"×2\"), AP Invoice Coding, or AU/UK corporate seals and click 'Today' to refresh the date.",
        href: "/en/seal-editor?id=new",
        cta: "Open Stamp Editor",
      },
      {
        step: "02",
        title: "Save Locally or Export PNG",
        description:
          "Keep reusable stamps in your local browser library or export a crisp 2x transparent PNG immediately.",
        href: "/seals?lang=en",
        cta: "Open My Stamps",
      },
      {
        step: "03",
        title: "Stamp PDFs at 1:1 Scale",
        description:
          "Open a local PDF, click to place your stamp at true inch/mm dimensions, add a handwritten signature if needed, and export cleanly.",
        href: "/en/pdf",
        cta: "Open PDF Stamper",
      },
    ],
    comparisonHeading: "EasySeal vs. Heavy Suites & Pay-Per-PNG Sites",
    comparisonSubheading:
      "Keep confidential invoices, HR forms, and CAD drawings off third-party servers without paying $239–$440/year.",
    comparisonColumns: ["Comparison", "EasySeal (100% Local)", "Cloud & Desktop Suites"],
    comparisonRows: [
      {
        dimension: "Document Privacy",
        easySeal: "Processed 100% in your browser; files never leave your device",
        cloud: "Cloud tools upload sensitive PDFs to remote servers",
      },
      {
        dimension: "Pricing & Edits",
        easySeal: "Free, no sign-up, zero watermarks, unlimited re-edits",
        cloud: "$2.50–$5.50 per PNG edit or $239–$440/yr desktop subscriptions",
      },
      {
        dimension: "Dynamic Tables & 1:1 Scale",
        easySeal: "Interactive GL/AEC tables, live dates & 72 pt/in PDF mapping",
        cloud: "Most web stamp makers only export static PNGs",
      },
      {
        dimension: "Offline & Ink Blending",
        easySeal: "PWA offline support + PDF Multiply blend keeps lines sharp",
        cloud: "Requires internet upload or complex Acrobat setup",
      },
    ],
    faqHeading: "Frequently Asked Questions",
    faqSubheading:
      "Everything you need to know about dynamic workflow stamps, 1:1 sizing, and zero-upload PDF stamping",
    faqs: [
      {
        question: "Is EasySeal really free with no watermarks?",
        answer:
          "Yes. You can create unlimited dynamic, table, and corporate stamps, download 2x transparent PNGs, and stamp single PDFs completely free without watermarks or registration.",
      },
      {
        question: "Are my invoices, drawings, or contracts uploaded to a server?",
        answer:
          "Never. EasySeal runs 100% client-side inside your browser using Canvas, pdf.js, pdf-lib, and IndexedDB. Your files never leave your computer.",
      },
      {
        question: "Can I use EasySeal instead of US Notary Public or PE digital seals?",
        answer:
          "No. EasySeal strictly prohibits government, court, and US Notary Public stamps, and visual stamps do not replace cryptographic PE seals required by state engineering boards. Use it for internal approvals, AP coding, and submittal review workflows.",
      },
      {
        question: "Does EasySeal support German, French, Japanese, and Korean stamps?",
        answer:
          "Yes! Switch the language selector in the top bar to Deutsch, Français, 日本語, or 한국어 for dedicated local templates such as Kontierungsstempel, Cachet Commercial, Hanko, and Dojang.",
      },
    ],
    bottomTitle: "Create Your Dynamic PDF Stamp in Seconds",
    bottomDescription:
      "Free, private, 1:1 physical scale, and 100% local in your browser.",
    bottomPrimaryCta: "Create Stamp Now",
    bottomSecondaryCta: "Stamp a PDF",
  },

  de: {
    locale: "de",
    path: "/de",
    ogLocale: "de_DE",
    seoTitle: "EasySeal - Digitaler Stempel & PDF lokal stempeln (DSGVO-freundlich)",
    seoDescription:
      "Kontierungsstempel (60×40 mm), Eingangsstempel mit Datum & D-A-CH Firmenstempel kostenlos erstellen und 100 % lokal auf PDFs stempeln – ohne Upload.",
    seoKeywords: [
      "Digitaler Stempel erstellen kostenlos",
      "PDF Stempel erstellen online",
      "Firmenstempel PNG transparent",
      "Kontierungsstempel PDF digital",
      "Eingangsstempel PDF kostenlos",
      "Stempel in PDF einfügen ohne Upload",
      "Dynamischer Stempel PDF Datum",
      "EasySeal",
    ],
    badge: "100 % lokal im Browser · Kein Server-Upload · DSGVO-freundlich · Maßstab 1:1",
    h1Line1: "Digitaler Stempel-Generator",
    h1Line2: "& PDF lokal stempeln ohne Upload",
    heroDescription:
      "Erstellen Sie interaktive Kontierungsstempel (60×40 mm), zweifarbige Eingangsstempel mit Tagesdatum (TT.MM.JJJJ) und Firmenstempel für Deutschland, Österreich & die Schweiz – und stempeln Sie PDF-Rechnungen im exakten 1:1-Maßstab lokal im Browser.",
    primaryCta: "Stempel kostenlos erstellen",
    secondaryCta: "PDF lokal stempeln",
    trustPoints: [
      "Kein Server-Upload (DSGVO)",
      "1:1 Trodat-Millimetermaß",
      "Interaktiver Kontierungsstempel",
      "Multiplizieren-Mischmodus (kein Kasten)",
    ],
    templatesHeading: "D-A-CH-Vorlagen im exakten 1:1-Format",
    templatesSubheading:
      "Sofort startklar für Buchhaltung, Posteingang und KMU-Alltag in Deutschland, Österreich und der Schweiz.",
    templatesCtaLabel: "Alle deutschen Vorlagen",
    pdfGuideLabel: "PDF-Stempel-Anleitung",
    ...FEATURED_TEMPLATE_CARDS.de,
    featuresHeading: "Warum KMU und Buchhaltungen EasySeal nutzen",
    featuresSubheading:
      "Entwickelt für maximale Datensparsamkeit nach DSGVO ohne teure Desktop-Lizenzen oder kostenpflichtige Einzeldownloads.",
    features: [
      {
        title: "Interaktiver Kontierungsstempel",
        description:
          "Konto, Gegenkonto, Kostenstelle, Betrag und Freigabe direkt im Browser ausfüllen (60×40 mm & 74×48 mm) – ideal für PDF- & ZUGFeRD-Belege.",
      },
      {
        title: "Exakter 1:1-Maßstab (Trodat / Colop)",
        description:
          "Jeder Stempel wird mit 1 mm ≈ 2,83465 pt exakt maßstabsgetreu auf A4-PDFs platziert – plus 2x transparentes PNG.",
      },
      {
        title: "Multiplizieren-Mischmodus im PDF",
        description:
          "Stempel werden im Multiplizieren-Mischmodus eingebettet: Rechnungslinien und Text bleiben sichtbar, ganz ohne schwarze Acrobat-Rahmen.",
      },
      {
        title: "100 % lokal – kein Upload",
        description:
          "Canvas, pdf.js, pdf-lib und IndexedDB laufen ausschließlich auf Ihrem Gerät. Keine Rechnung verlässt Ihren Rechner.",
      },
    ],
    stepsHeading: "In 3 Schritten 100 % lokal stempeln",
    stepsSubheading:
      "Ohne Installation, ohne Account und ohne Datei-Upload auf fremde Server.",
    steps: [
      {
        step: "01",
        title: "Vorlage wählen & Felder ausfüllen",
        description:
          "Kontierungsstempel, zweifarbiges Eingangsdatum oder D-A-CH-Firmenstempel (DE/AT/CH) auswählen und mit einem Klick auf „Heute“ datieren.",
        href: "/de/seal-editor?id=new",
        cta: "Stempel-Editor öffnen",
      },
      {
        step: "02",
        title: "Lokal speichern oder PNG exportieren",
        description:
          "In Ihrer lokalen Browser-Bibliothek sichern oder sofort als transparentes 2x-PNG herunterladen.",
        href: "/seals?lang=de",
        cta: "Meine Stempel öffnen",
      },
      {
        step: "03",
        title: "PDF öffnen & im 1:1-Maßstab stempeln",
        description:
          "Lokale PDF-Rechnung oder Angebot öffnen, Stempel per Klick exakt platzieren und ohne Wasserzeichen exportieren.",
        href: "/de/pdf",
        cta: "Zur PDF-Verwaltung",
      },
    ],
    comparisonHeading: "Easy Seal (Lokal) vs. Cloud-PDF-Tools & Einzelkauf-Seiten",
    comparisonSubheading:
      "Schützen Sie sensible Lieferantenrechnungen und sparen Sie sich Abos oder 59 € für einzelne Acrobat-Stempel.",
    comparisonColumns: ["Kriterium", "Easy Seal (100 % lokal)", "Cloud-Tools & Einzelkauf"],
    comparisonRows: [
      {
        dimension: "DSGVO & Datenschutz",
        easySeal: "100 % im Browser – kein Upload auf externe Server",
        cloud: "Oft Cloud-Upload der gesamten PDF-Rechnung nötig",
      },
      {
        dimension: "Kosten & Korrekturen",
        easySeal: "Kostenlos, ohne Wasserzeichen, jederzeit frei änderbar",
        cloud: "19–59 € pro dynamischem PDF-Stempel oder teure Abos",
      },
      {
        dimension: "Buchhaltungs-Tabellen",
        easySeal: "Interaktive Kontierungsstempel & D-A-CH-Felder integriert",
        cloud: "Meist nur einfache Textzeilen ohne Kontierungsraster",
      },
      {
        dimension: "1:1 Maßstab & Offline",
        easySeal: "Millimetergenaue Platzierung & offline als PWA nutzbar",
        cloud: "Abhängig von Upload-Geschwindigkeit und Internet",
      },
    ],
    faqHeading: "Häufige Fragen (FAQ)",
    faqSubheading: "Datenschutz, rechtliche Grenzen nach eIDAS/StGB und technische Umsetzung",
    faqs: [
      {
        question: "Werden meine PDF-Rechnungen wirklich nicht hochgeladen?",
        answer:
          "Ja. Nach dem Laden der Seite arbeitet Easy Seal vollständig lokal im Speicher Ihres Browsers (pdf.js, pdf-lib, IndexedDB) – zu 100 % ohne Server-Upload.",
      },
      {
        question: "Ersetzt der Stempel eine qualifizierte elektronische Signatur (eIDAS / ZertES)?",
        answer:
          "Nein. Easy Seal erzeugt visuelle Bildstempel für Kontierung, Eingangspost und interne Prüfvermerke. Amtliche Dienstsiegel, Wappen und Notarsiegel sind ausgeschlossen.",
      },
      {
        question: "Unterstützt das Tool Österreich (FN/UID) und die Schweiz (CHE/MWST)?",
        answer:
          "Ja. Bei Firmenstempel-Vorlagen können Sie im Editor mit einem Klick zwischen Deutschland, Österreich und der Schweiz umschalten.",
      },
    ],
    bottomTitle: "Jetzt kostenlos & 100 % lokal stempeln",
    bottomDescription:
      "Ohne Registrierung, ohne Wasserzeichen und ohne Server-Upload.",
    bottomPrimaryCta: "Stempel erstellen",
    bottomSecondaryCta: "PDF lokal stempeln",
  },

  fr: {
    locale: "fr",
    path: "/fr",
    ogLocale: "fr_FR",
    seoTitle: "Easy Seal - Tampon entreprise & Tamponner PDF sans upload",
    seoDescription:
      "Créez un cachet commercial (SIRET, RCS, Code APE 2027, Belgique BCE) ou tampon dateur REÇU LE et tamponnez vos PDF localement sans upload ni filigrane.",
    seoKeywords: [
      "tampon numérique PDF gratuit",
      "créer tampon entreprise PNG transparent",
      "générateur tampon entreprise en ligne",
      "apposer tampon sur PDF gratuitement",
      "tampon dateur PDF en ligne",
      "cachet commercial PNG gratuit",
      "tampon payé comptabilisé PDF",
      "Easy Seal",
    ],
    badge: "100 % local dans le navigateur · Zéro envoi serveur · Respectueux du RGPD",
    h1Line1: "Générateur de tampon entreprise",
    h1Line2: "& tampon PDF local sans envoi serveur",
    heroDescription:
      "Créez un cachet commercial (France SIRET/RCS/Code APE 2027, Belgique BCE 0/1, Québec), un tampon dateur bicolore (REÇU LE, BON POUR ACCORD) ou une grille COMPTABILISÉ — et apposez-les sur vos PDF au format réel 1:1 sans quitter votre navigateur.",
    primaryCta: "Créer un tampon gratuit",
    secondaryCta: "Tamponner un PDF",
    trustPoints: [
      "Zéro envoi serveur (RGPD)",
      "Format réel Trodat 1:1",
      "Compatible APE/NAF 2027 & BCE",
      "PNG transparent sans filigrane",
    ],
    templatesHeading: "Modèles prêts pour la France, la Belgique & le Québec",
    templatesSubheading:
      "Mentions légales multi-lignes, tampons dateurs bicolores JJ/MM/AAAA et grilles comptables modifiables en un clic.",
    templatesCtaLabel: "Voir tous les modèles FR",
    pdfGuideLabel: "Guide tampon PDF",
    ...FEATURED_TEMPLATE_CARDS.fr,
    featuresHeading: "Pourquoi choisir Easy Seal ?",
    featuresSubheading:
      "Pensé pour les TPE/PME, micro-entrepreneurs et services comptables soucieux de la confidentialité RGPD.",
    features: [
      {
        title: "Mentions légales & Code APE 2027",
        description:
          "Modèles pré-configurés avec capital, SIRET, RCS, TVA, Code APE (NAF 2025/2027), mais aussi Belgique BCE 1XXX/0XXX et Québec Inc./Ltée.",
      },
      {
        title: "Tampon dateur bicolore & Grille comptable",
        description:
          "Date du jour en rouge dans un cadre bleu (REÇU LE, BON POUR ACCORD) et tableau COMPTABILISÉ éditable directement dans le navigateur.",
      },
      {
        title: "Échelle réelle 1:1 & fusion Produit",
        description:
          "Vos cachets 58×22 mm ou 49×28 mm s'intègrent au millimètre près dans le PDF avec fusion Produit (Multiply) sans masquer les traits.",
      },
      {
        title: "100 % local : aucun fichier envoyé",
        description:
          "Devis, factures et contrats restent dans votre navigateur (Canvas, pdf.js, pdf-lib et IndexedDB). Zéro fuite de données.",
      },
    ],
    stepsHeading: "Tamponnez un PDF en 3 étapes",
    stepsSubheading:
      "Sans inscription, sans filigrane et sans téléverser vos documents.",
    steps: [
      {
        step: "01",
        title: "Choisir et personnaliser un modèle",
        description:
          "Sélectionnez votre modèle (France, Belgique BCE, Québec, dateur ou tableau comptable) et ajustez vos mentions ou la date du jour.",
        href: "/fr/seal-editor?id=new",
        cta: "Ouvrir l'éditeur",
      },
      {
        step: "02",
        title: "Enregistrer ou exporter en PNG",
        description:
          "Conservez le cachet localement dans votre navigateur ou téléchargez un PNG transparent haute définition.",
        href: "/seals?lang=fr",
        cta: "Mes tampons",
      },
      {
        step: "03",
        title: "Apposer sur le PDF localement",
        description:
          "Ouvrez votre devis ou document PDF, cliquez pour placer le cachet à l'échelle 1:1 et exportez sans filigrane.",
        href: "/fr/pdf",
        cta: "Ouvrir l'outil PDF",
      },
    ],
    comparisonHeading: "Easy Seal (Local) vs Outils PDF Cloud & Générateurs payants",
    comparisonSubheading:
      "Protégez vos devis et contrats confidentiels tout en évitant les frais à chaque modification de SIRET ou de code APE.",
    comparisonColumns: ["Critère", "Easy Seal (100 % local)", "Outils Cloud / Payants"],
    comparisonRows: [
      {
        dimension: "Confidentialité RGPD",
        easySeal: "100 % local dans le navigateur, zéro upload",
        cloud: "Envoi des PDF sur des serveurs distants",
      },
      {
        dimension: "Tarif & modifications",
        easySeal: "Gratuit, sans compte, sans filigrane, rééditable",
        cloud: "2,50 à 5,50 € par téléchargement ou abonnement annuel",
      },
      {
        dimension: "Modèles locaux (FR / BE / QC)",
        easySeal: "SIRET, RCS, Code APE 2027, BCE 0/1 & tableaux inclus",
        cloud: "Modèles génériques sans mentions légales locales",
      },
      {
        dimension: "Échelle 1:1 & hors ligne",
        easySeal: "Dimensions réelles Trodat en mm & mode hors ligne PWA",
        cloud: "Dépend du réseau et sans échelle millimétrique",
      },
    ],
    faqHeading: "Questions fréquentes (FAQ)",
    faqSubheading: "Confidentialité RGPD, valeur juridique et mise à jour Code APE 2027",
    faqs: [
      {
        question: "Un cachet numérique PNG remplace-t-il une signature électronique eIDAS ?",
        answer:
          "Non. Un tampon graphique a un usage visuel et indicatif ; il ne remplace pas une signature manuscrite ni un cachet électronique qualifié eIDAS. Tout sceau d'État, public ou notarial est proscrit.",
      },
      {
        question: "Mes PDF de devis ou contrats sont-ils envoyés sur vos serveurs ?",
        answer:
          "Jamais. Le rendu des tampons et la modification du PDF s'exécutent intégralement dans votre navigateur.",
      },
      {
        question: "Le modèle belge gère-t-il les nouveaux numéros BCE commençant par 1 ?",
        answer:
          "Oui, l'éditeur propose un sélecteur rapide compatible avec les préfixes BCE 1XXX (depuis 2023) et BCE 0XXX.",
      },
    ],
    bottomTitle: "Créez votre cachet d'entreprise gratuitement",
    bottomDescription:
      "Sans inscription, sans filigrane et 100 % local dans votre navigateur.",
    bottomPrimaryCta: "Créer un tampon",
    bottomSecondaryCta: "Tamponner un PDF",
  },
};

export function createLocalizedHomeMetadata(locale: LanguageCode): Metadata {
  const content = LOCALIZED_HOME_CONTENT[locale];
  const canonicalUrl =
    content.path === "/" ? SITE_URL : `${SITE_URL}${content.path}`;
  const ogImageUrl = getOgImageUrl(locale);

  return {
    title: {
      absolute: content.seoTitle,
    },
    description: content.seoDescription,
    keywords: content.seoKeywords,
    alternates: {
      canonical: canonicalUrl,
      languages: HOME_HREFLANG_ALTERNATES,
    },
    openGraph: {
      type: "website",
      locale: content.ogLocale,
      alternateLocale: [
        ...(locale === "zh-TW" ? ["zh_HK"] : []),
        ...Object.values(LOCALIZED_HOME_CONTENT)
          .filter((item) => item.locale !== locale)
          .map((item) => item.ogLocale),
      ],
      url: canonicalUrl,
      siteName: SITE_NAME,
      title: content.seoTitle,
      description: content.seoDescription,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: content.seoTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: content.seoTitle,
      description: content.seoDescription,
      images: [ogImageUrl],
    },
    robots: {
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

export function getLocalizedHomeJsonLd(locale: LanguageCode) {
  const content = LOCALIZED_HOME_CONTENT[locale];
  const pageUrl = content.path === "/" ? SITE_URL : `${SITE_URL}${content.path}`;
  const ogImageUrl = getOgImageUrl(locale);
  const extraFeaturesByLocale: Record<LanguageCode, string[]> = {
    "zh-CN": [
      "多页 PDF 骑缝章自动切分与右边缘对齐",
      "图片红章导入自动抠图去底色生成透明印章",
      "内置篆书字体与朱文/白文印章，支持 PWA 离线使用",
      "支持最多 200 份 PDF 本地批量盖章打包 ZIP，以及可选 Web Pro 跨浏览器印章库云同步",
    ],
    "zh-TW": [
      "多頁 PDF 騎縫章自動切分與右邊緣對齊",
      "圖片紅章匯入自動去背產生透明印章",
      "內建篆書字體與朱文/白文印章，支援 PWA 離線使用",
      "支援最多 200 份 PDF 本機批次蓋章打包 ZIP，以及可選 Web Pro 跨瀏覽器印章庫雲端同步",
    ],
    ja: [
      "複数ページPDFの契印自動分割・右端配置",
      "印影画像の赤色抽出・背景透過取り込み",
      "篆書体（朱文・白文）およびPWAオフライン動作に対応",
      "無料3件・Web Pro最大200件のPDF一括押印・ZIP書き出し、Web Proによるブラウザ間印鑑ライブラリ同期に対応",
    ],
    ko: [
      "여러 페이지 PDF 간인 자동 분할 및 우측 가장자리 정렬",
      "도장 이미지 자동 배경 제거(투명 PNG 추출)",
      "전서체(주문·백문) 및 PWA 오프라인 동작 지원",
      "최대 200개 PDF 일괄 날인 ZIP 내보내기 및 선택형 Web Pro 도장함 클라우드 동기화 지원",
    ],
    en: [
      "1:1 physical inch/mm PDF scale and Multiply ink blending",
      "Interactive AP Invoice Coding & AEC Drawing Review table stamps",
      "Dynamic US/UK/AU date stamps and offline PWA support",
      "Local batch PDF stamping (up to 200 PDFs to ZIP) and optional Web Pro cloud seal library sync",
    ],
    de: [
      "1:1 Millimetermaßstab (Trodat/Colop) & Multiplizieren-Mischmodus im PDF",
      "Interaktive Kontierungsstempel (60×40 mm / 74×48 mm) & zweifarbige Eingangsstempel",
      "D-A-CH Firmenstempel-Vorlagen (DE HRB, AT FN, CH CHE) ohne Upload (DSGVO)",
      "Lokales Stapelstempeln (bis zu 200 PDFs als ZIP) & optionale Web-Pro-Cloud-Synchronisierung",
    ],
    fr: [
      "Format réel 1:1 en mm (Trodat) & fusion Produit (Multiply) dans les PDF",
      "Cachet commercial France (SIRET, RCS, TVA, APE 2027), Belgique BCE 0/1 & Québec",
      "Tampons dateurs bicolores (REÇU LE, BON POUR ACCORD) & grille COMPTABILISÉ",
      "Tamponnage par lot local (jusqu'à 200 PDF en ZIP) & synchronisation cloud Web Pro optionnelle",
    ],
  };

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: SITE_NAME,
        description: content.seoDescription,
        inLanguage: locale,
      },
      getCreatorEntity(),
      getOrganizationEntity(),
      getWebAppEntity({
        locale,
        url: pageUrl,
        description: content.seoDescription,
        featureList: [
          ...content.features.map((f) => f.title),
          ...extraFeaturesByLocale[locale],
        ],
        screenshot: ogImageUrl,
      }),
      getIosAppEntity(),
      {
        "@type": "HowTo",
        "@id": `${pageUrl}#howto`,
        name: content.stepsHeading,
        description: content.stepsSubheading,
        inLanguage: locale,
        step: content.steps.map((step, index) => ({
          "@type": "HowToStep",
          position: index + 1,
          name: step.title,
          text: step.description,
          url: `${SITE_URL}${step.href}`,
        })),
      },
      {
        "@type": "FAQPage",
        "@id": `${pageUrl}#faq`,
        inLanguage: locale,
        mainEntity: content.faqs.map((faq) => ({
          "@type": "Question",
          name: faq.question,
          acceptedAnswer: {
            "@type": "Answer",
            text: faq.answer,
          },
        })),
      },
    ],
  };
}
