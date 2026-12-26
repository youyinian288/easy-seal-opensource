import type { LanguageCode } from "@/store/useSettingStore";

export interface LocalizedTemplateCard {
  /** Match by `nameKey` (zh/en) or exact `name` (ja/ko) in `getAllTemplates(locale)` */
  matchBy: "nameKey" | "name";
  matchValue: string;
  title: string;
  shortTitle?: string;
  tag: string;
  desc: string;
}

export interface FeaturedTemplateLocaleGroup {
  templateCardAction: string;
  templates: LocalizedTemplateCard[];
}

export const FEATURED_TEMPLATE_CARDS: Record<LanguageCode, FeaturedTemplateLocaleGroup> = {
  "zh-CN": {
    templateCardAction: "使用模板",
    templates: [
      {
        matchBy: "nameKey",
        matchValue: "companyWithCode",
        title: "公司公章（带防伪编码）",
        shortTitle: "公司公章\n（防伪码）",
        tag: "圆形印章",
        desc: "标准圆形五角星布局，支持自定义企业名称、底部编码与边框粗细。",
      },
      {
        matchBy: "nameKey",
        matchValue: "contractWithCode",
        title: "合同专用章",
        tag: "商务签约",
        desc: "适用于电子合同预览与内部用印流程，支持透明 PNG 导出与 PDF 盖章。",
      },
      {
        matchBy: "nameKey",
        matchValue: "invoiceTaxId",
        title: "发票专用章（含税号）",
        tag: "椭圆印章",
        desc: "标准椭圆形排版，支持企业抬头、纳税人识别号与副文字精准微调。",
      },
      {
        matchBy: "nameKey",
        matchValue: "finance",
        title: "财务专用章",
        tag: "竖排方章",
        desc: "适用于财务单据、报销审批等场景，清晰竖排字体与高清矢量渲染。",
      },
      {
        matchBy: "nameKey",
        matchValue: "nameSquare",
        title: "个人姓名方章",
        tag: "个人私章",
        desc: "支持两字、三字、四字个人姓名印章，可自由切换配色与边框样式。",
      },
      {
        matchBy: "nameKey",
        matchValue: "qualified",
        title: "质检合格章 / 检验章",
        tag: "三角印章",
        desc: "支持正三角、倒三角、日期与检验员编号，满足仓储质检单据需求。",
      },
    ],
  },
  "zh-TW": {
    templateCardAction: "套用範本",
    templates: [
      {
        matchBy: "nameKey",
        matchValue: "twBigSeal24",
        title: "台灣公司大章（24 / 27 / 30 mm）",
        tag: "台灣公司大章",
        desc: "依台灣 8 分 / 9 分 / 1 吋實體比例打造，無五角星、支援繁體直排與篆體。",
      },
      {
        matchBy: "nameKey",
        matchValue: "twSmallSeal15",
        title: "負責人小章（15 / 18 mm）",
        shortTitle: "負責人小章\n(15 / 18\u00A0mm)",
        tag: "大小章配對",
        desc: "5 分與 6 分標準負責人私章，與公司大章 1:1 比例搭配蓋印。",
      },
      {
        matchBy: "nameKey",
        matchValue: "twInvoiceBlue",
        title: "台灣統一發票專用章（40×35 mm）",
        tag: "統編發票章",
        desc: "完整收錄營業人名稱、8 碼統一編號、地址與發票字樣，提供藍 / 紫 / 紅三色。",
      },
      {
        matchBy: "nameKey",
        matchValue: "hkSignBarBlue",
        title: "香港簽名條形章（64×24 mm）",
        tag: "香港條形章",
        desc: "內建 For and on behalf of 與 Authorized Signature(s) 及簽名橫線留白。",
      },
      {
        matchBy: "nameKey",
        matchValue: "hkRoundChopBlue",
        title: "香港小圓章 Company Chop（Ø 21 mm）",
        tag: "香港小圓章",
        desc: "標準雙外圈 + 內圈設計，支援英文弧形上環與繁體中文公司名稱。",
      },
      {
        matchBy: "nameKey",
        matchValue: "twRocDateStamp",
        title: "台灣民國年收件日期章（49×28 mm）",
        tag: "民國自動日期",
        desc: "支援民國 115 年自動更新與藍紅雙色印泥，適合收文、請款與內部審核用印。",
      },
    ],
  },
  ja: {
    templateCardAction: "この印鑑を編集",
    templates: [
      {
        matchBy: "name",
        matchValue: "佐藤",
        title: "認印（丸印・苗字）",
        tag: "定番認印",
        desc: "明朝体・篆書体の縦書き認印（10.5mm / 12mm対応）。苗字を書き換えるだけですぐに透過PNGを作成・コピーできます。",
      },
      {
        matchBy: "name",
        matchValue: "和暦日付印（令和）",
        title: "日付印（データ印・令和対応）",
        tag: "和暦・自動日付",
        desc: "部署名（2行対応）・令和/西暦の今日日付・氏名の3段構成。社内稟議書や検収書の電子回覧に最適です。",
      },
      {
        matchBy: "name",
        matchValue: "青葉株式会社之印",
        title: "会社角印（社印・21mm / 24mm）",
        tag: "角印",
        desc: "見積書・請求書・納品書に使える正方形の会社角印。長い社名の均等縦書きレイアウトやかすれ表現に対応。",
      },
      {
        matchBy: "name",
        matchValue: "承認済",
        title: "承認印・確認印スタンプ",
        tag: "確認・承認",
        desc: "「承認済」「確認」「済」などの丸印。社内稟議やチェック済み書類の確認・回覧マークに便利です。",
      },
      {
        matchBy: "name",
        matchValue: "在中印 · 請求書在中",
        title: "請求書在中・見積書在中",
        tag: "縦長スタンプ",
        desc: "請求書・見積書・納品書の種別をひと目で伝える定番の縦長スタンプ（青・朱色対応）。",
      },
      {
        matchBy: "name",
        matchValue: "社外秘",
        title: "社外秘・至急・原本スタンプ",
        tag: "ビジネススタンプ",
        desc: "「社外秘」「至急」「控」「再発行」などの四角枠スタンプを用途に合わせて自由に編集できます。",
      },
    ],
  },
  ko: {
    templateCardAction: "템플릿 편집",
    templates: [
      {
        matchBy: "name",
        matchValue: "회사 직인 (이중 원형)",
        title: "회사 직인 (이중 원형)",
        tag: "기업용",
        desc: "이중 원형 테두리와 대표이사 문구로 구성된 기업용 직인 스타일입니다.",
      },
      {
        matchBy: "name",
        matchValue: "사용인감",
        title: "사용인감 도장",
        tag: "계약·업무용",
        desc: "견적서, 계약서 시안 및 사내 문서 날인에 자주 쓰이는 원형 사용인감입니다.",
      },
      {
        matchBy: "name",
        matchValue: "성명인 · 정하늘",
        title: "타원형 성명인 (개인 도장)",
        shortTitle: "타원형 성명인\n(개인)",
        tag: "개인 막도장",
        desc: "명조체 세로 배치의 깔끔한 개인 도장. 이름만 바꾸면 즉시 투명 PNG로 저장됩니다.",
      },
      {
        matchBy: "name",
        matchValue: "결재인 · 이수진",
        title: "결재도장 (소형 원형인)",
        tag: "결재용",
        desc: "품의서와 지출결의서 결재란에 딱 맞는 심플한 소형 결재인입니다.",
      },
      {
        matchBy: "name",
        matchValue: "사업자명판",
        title: "사업자 명판 (고무인)",
        tag: "사각 명판",
        desc: "상호, 대표자명, 사업자등록번호를 한 번에 담는 사각 명판 템플릿입니다.",
      },
      {
        matchBy: "name",
        matchValue: "접수인",
        title: "접수인 · 발송인 날짜 스탬프",
        tag: "문서 스탬프",
        desc: "날짜와 문서번호를 함께 표시하는 사내 문서 접수·발송용 스탬프입니다.",
      },
    ],
  },
  en: {
    templateCardAction: "Customize",
    templates: [
      {
        matchBy: "nameKey",
        matchValue: "dynamicApproved",
        title: "Dynamic APPROVED Stamp (2\"×1\")",
        shortTitle: "APPROVED\n(2\"×1\")",
        tag: "Workflow · Date",
        desc: "Green 2\"×1\" approval stamp with live date, signer line, and 1:1 physical PDF sizing.",
      },
      {
        matchBy: "nameKey",
        matchValue: "aecReview",
        title: "AEC Drawing Review Stamp (3\"×2\")",
        shortTitle: "AEC Review\n(3\"×2\")",
        tag: "Architecture & Engineering",
        desc: "Interactive submittal review table with quick status pills, revision code, reviewer, and date.",
      },
      {
        matchBy: "nameKey",
        matchValue: "apInvoiceCoding",
        title: "AP Invoice Coding Stamp (2.5\"×1.5\")",
        shortTitle: "AP Invoice\n(2.5\"×1.5\")",
        tag: "Accounts Payable",
        desc: "Structured GL Code, Cost Center, PO #, Approved By, and Date Paid grid stamped locally.",
      },
      {
        matchBy: "nameKey",
        matchValue: "dynamicReceived",
        title: "RECEIVED Two-Tone Stamp (2\"×1\")",
        tag: "Blue / Red Date",
        desc: "Classic navy frame with red dynamic date band and department label for mailroom & finance.",
      },
      {
        matchBy: "nameKey",
        matchValue: "commonSealAu",
        title: "AU Common Seal / UK CRN Seal",
        tag: "Corporate Seal",
        desc: "1.65\" round corporate seal formatted with ACN (Australia) or CRN (UK) registration numbers.",
      },
      {
        matchBy: "nameKey",
        matchValue: "returnAddress",
        title: "Company Address Block (2.5\"×1\")",
        tag: "Multi-Line",
        desc: "Clean Trodat-proportioned multi-line company address stamp for forms, letters, and invoices.",
      },
    ],
  },
  de: {
    templateCardAction: "Vorlage anpassen",
    templates: [
      {
        matchBy: "nameKey",
        matchValue: "kontierungsstempel",
        title: "Kontierungsstempel PDF (60×40 mm)",
        shortTitle: "Kontierung\n(60×40\u00A0mm)",
        tag: "Buchhaltung · Interaktiv",
        desc: "Tabellenstempel für Konto, Gegenkonto, Kostenstelle, Betrag und Freigabe – 100 % lokal im Browser.",
      },
      {
        matchBy: "nameKey",
        matchValue: "eingangsstempel",
        title: "Eingangsstempel Blau/Rot (49×28 mm)",
        shortTitle: "Eingang\n(49×28\u00A0mm)",
        tag: "Trodat 5440 Stil",
        desc: "Zweifarbiger Post- und Rechnungseingangsstempel mit rotem Tagesdatum (TT.MM.JJJJ) im Maßstab 1:1.",
      },
      {
        matchBy: "nameKey",
        matchValue: "firmenstempelDe",
        title: "Firmenstempel Deutschland (58×22 mm)",
        shortTitle: "Firmenstempel\n(58×22\u00A0mm)",
        tag: "DE · HRB & USt-IdNr.",
        desc: "Mehrzeiliger Firmenstempel nach Trodat 4913 mit Anschrift, Handelsregister und USt-IdNr.",
      },
      {
        matchBy: "nameKey",
        matchValue: "firmenstempelAt",
        title: "Firmenstempel Österreich / Schweiz",
        tag: "AT (FN/UID) · CH (CHE)",
        desc: "Mit einem Klick zwischen Deutschland, Österreich (Firmenbuchnummer/UID) und Schweiz (CHE/MWST) wechseln.",
      },
      {
        matchBy: "nameKey",
        matchValue: "freigegeben",
        title: "FREIGEGEBEN / GEPRÜFT / GEBUCHT",
        tag: "Status-Set",
        desc: "Klare Prüf- und Zahlungsvermerke in Grün, Blau oder Rot inkl. optionalem Multiplizieren-Druckeffekt.",
      },
      {
        matchBy: "nameKey",
        matchValue: "praxisstempel",
        title: "Praxisstempel (58×22 mm)",
        tag: "Arztpraxis · Verwaltung",
        desc: "Mehrzeilige Vorlage für Praxisanschrift, Fachrichtung und BSNR/LANR auf regulären Praxisformularen.",
      },
    ],
  },
  fr: {
    templateCardAction: "Personnaliser",
    templates: [
      {
        matchBy: "nameKey",
        matchValue: "cachetSocieteFr",
        title: "Cachet Commercial France (58×22 mm)",
        shortTitle: "Société FR\n(58×22\u00A0mm)",
        tag: "Art. R123-237 · APE 2027",
        desc: "Mentions légales complètes (SAS/SARL, capital, SIRET, RCS, TVA, Code APE) au format Trodat 4913.",
      },
      {
        matchBy: "nameKey",
        matchValue: "tamponBonPourAccord",
        title: "BON POUR ACCORD · Devis (49×28 mm)",
        shortTitle: "Bon pour accord\n(49×28\u00A0mm)",
        tag: "Dateur bicolore",
        desc: "Tampon bicolore bleu/rouge avec date dynamique JJ/MM/AAAA et ligne signature pour devis PDF.",
      },
      {
        matchBy: "nameKey",
        matchValue: "tamponRecuLe",
        title: "Tampon Dateur REÇU LE (49×28 mm)",
        shortTitle: "REÇU LE\n(49×28\u00A0mm)",
        tag: "Courrier & Factures",
        desc: "Cadre bleu et date rouge du jour pour l'horodatage local des factures, bons de livraison et courriers.",
      },
      {
        matchBy: "nameKey",
        matchValue: "cachetBelgique",
        title: "Cachet Belgique BCE 1XXX / 0XXX",
        tag: "BE · Nouveau format BCE",
        desc: "Compatible avec les numéros d'entreprise belges commençant par 0 ou par 1 et la TVA BE0/BE1.",
      },
      {
        matchBy: "nameKey",
        matchValue: "tamponComptabilise",
        title: "Grille COMPTABILISÉ (60×40 mm)",
        tag: "Tableau interactif",
        desc: "Tampon tableau pour journal, compte, date, montant TTC et visa directement rempli dans le navigateur.",
      },
      {
        matchBy: "nameKey",
        matchValue: "cachetMicroEntrepreneur",
        title: "Micro-Entrepreneur & Asso Loi 1901",
        tag: "SIRET · RNA",
        desc: "Format compact 47×18 mm adapté aux auto-entrepreneurs et associations loi 1901 (numéro RNA).",
      },
    ],
  },
};
