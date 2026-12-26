import { englishTemplates, frenchTemplates, germanTemplates, officeTemplates } from "./office-seal-templates";
import type { LanguageCode } from "@/store/useSettingStore";
import type { SealTemplate } from "@/types";
import type { SealShape, TextConfig } from "@/types/seal";
import { formatSealDate } from "@/utils/date";
import { sealFonts } from "@/utils/fontUtils";

const company = "超级酷炫科技有限公司";
const companyTC = "超級酷炫科技有限公司";
const number = "1234567890102";
const taxId = "9142XXXXXXXXXX88";

interface Preset {
  name: string;
  nameKey?: string;
  main?: string;
  sub?: string;
  code?: string;
  detail?: string;
  star?: boolean;
  inverted?: boolean;
  vertical?: boolean;
  portrait?: boolean;
  column?: boolean;
  fontFamily?: string;
  fontSize?: number;
  width?: number;
  height?: number;
  borderWidth?: number;
  color?: string;
  carvingStyle?: "yang" | "yin";
  frameStyle?: "single" | "outerBorder" | "grid";
  distressed?: boolean;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
}

function defaultChinesePhysicalMm(
  type: SealShape,
  width: number,
  height: number,
  preset: Preset,
): { physicalWidthMm: number; physicalHeightMm: number } {
  if (preset.physicalWidthMm && preset.physicalHeightMm) {
    return {
      physicalWidthMm: preset.physicalWidthMm,
      physicalHeightMm: preset.physicalHeightMm,
    };
  }
  let wMm: number;
  if (type === "circle") {
    wMm = preset.fontFamily === "EBAS" ? 24 : 42;
  } else if (type === "oval") {
    if (preset.nameKey?.startsWith("invoice")) {
      return { physicalWidthMm: 40, physicalHeightMm: 30 };
    }
    wMm = 45;
  } else if (type === "triangle") {
    wMm = 35;
  } else if (type === "square") {
    wMm = preset.fontFamily === "EBAS" ? 24 : 20;
  } else {
    // rectangle
    wMm = preset.portrait ? (preset.fontFamily === "EBAS" ? 12 : 22) : 40;
  }
  const aspect = width > 0 ? height / width : 1;
  return {
    physicalWidthMm: wMm,
    physicalHeightMm: Number((wMm * aspect).toFixed(1)),
  };
}

function templates(type: SealShape, presets: Preset[]): SealTemplate[] {
  return presets.map(p => {
    const curved = type === "circle" || type === "oval";
    const width = p.width ?? (type === "oval" ? 500 : p.portrait ? (p.fontFamily === "EBAS" ? 154 : 240) : p.fontFamily === "EBAS" ? 320 : 400);
    const height = p.height ?? (type === "oval" ? 300 : type === "rectangle" ? (p.portrait ? (p.fontFamily === "EBAS" ? 320 : 360) : 160) : type === "triangle" ? 346 : p.fontFamily === "EBAS" ? 320 : 400);
    const defaultFont = p.fontFamily ?? "SimSun";
    const text = (fontSize: number, layout: TextConfig["layout"], fontFamily = defaultFont): TextConfig =>
      ({ fontSize, fontFamily, layout, offsetY: 0, wordSpacing: 0 });
    const mainLayout = p.column ? "column" : p.vertical ? "vertical" : curved ? "upperArc" : "line";
    const mainFontSize = p.fontSize ?? (curved ? 36 : p.vertical ? (p.portrait ? 42 : 86) : 52);
    const color = p.color ?? "#cf3029";
    const { physicalWidthMm, physicalHeightMm } = defaultChinesePhysicalMm(type, width, height, p);
    return {
      name: p.name, nameKey: p.nameKey, type,
      config: {
        width, height, borderWidth: p.borderWidth ?? (curved ? 10 : 6), color, borderColor: color,
        mainText: p.main ?? company, subText: p.sub ?? "", code: p.code, date: p.detail,
        mainTextConfig: { ...text(mainFontSize, mainLayout), wordSpacing: p.fontFamily === "EBAS" ? 0 : curved ? 5 : 2 },
        subTextConfig: text(curved ? 30 : 32, "line"),
        codeConfig: text(20, curved ? "lowerArc" : "line", "Arial"),
        dateConfig: text(18, "line", "Arial"),
        centerIcon: p.star ? "star" : "none", centerIconSize: 52, inverted: p.inverted,
        dividers: type === "triangle" && Boolean(p.sub),
        carvingStyle: p.carvingStyle,
        frameStyle: p.frameStyle,
        distressed: p.distressed,
        physicalWidthMm,
        physicalHeightMm,
      },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
  });
}

function buildChineseTemplates(traditional: boolean): SealTemplate[] {
  const t = <T extends string>(sc: T, tc: T): T => (traditional ? tc : sc);
  const comp = traditional ? companyTC : company;
  const vermilion = "#cf3029";
  const todayDot = formatSealDate("YYYY.MM.DD", new Date());
  return [
    ...templates("circle", [
      { nameKey: "contractWithCode", name: t("合同章 · 带编号", "合約章 · 帶編號"), main: comp, sub: t("合同专用章", "合約專用章"), code: number, star: true },
      { nameKey: "contract", name: t("合同专用章", "合約專用章"), main: comp, sub: t("合同专用章", "合約專用章"), star: true },
      { nameKey: "companyWithCode", name: t("公司章 · 带编号", "公司章 · 帶編號"), main: comp, code: number, star: true },
      { nameKey: "company", name: "公司公章", main: comp, star: true },
      { nameKey: "roundLeisureYang", name: t("圆形闲章", "圓形閒章"), main: t("清风", "清風"), vertical: true, fontFamily: "EBAS", fontSize: 84, width: 240, height: 240, borderWidth: 8, color: vermilion, carvingStyle: "yang", distressed: true },
      { nameKey: "roundLeisureYin", name: t("白文圆章", "白文圓章"), main: "吉祥", vertical: true, fontFamily: "EBAS", fontSize: 84, width: 240, height: 240, borderWidth: 8, color: vermilion, carvingStyle: "yin", distressed: true },
    ]),
    ...templates("oval", [
      { nameKey: "invoiceTaxId", name: t("发票章 · 税号", "發票章 · 稅號"), main: comp, sub: t("发票专用章", "發票專用章"), detail: taxId, height: 375 },
      { nameKey: "invoiceTaxIdCode", name: t("发票章 · 税号与编号", "發票章 · 稅號與編號"), main: comp, sub: t("发票专用章", "發票專用章"), detail: taxId, code: number, height: 375 },
      { nameKey: "ovalContractWithCode", name: t("椭圆合同章 · 带编号", "橢圓合同章 · 帶編號"), main: comp, sub: t("合同专用章", "合同專用章"), code: number, star: true },
      { nameKey: "ovalContract", name: t("椭圆合同章", "橢圓合同章"), main: comp, sub: t("合同专用章", "合同專用章"), star: true },
      { nameKey: "ovalCompanyWithCode", name: t("椭圆公司章 · 带编号", "橢圓公司章 · 帶編號"), main: comp, code: number, star: true },
      { nameKey: "ovalCompany", name: t("椭圆公司章", "橢圓公司章"), main: comp, star: true },
    ]),
    ...templates("triangle", [
      { nameKey: "inspection", name: t("检验章", "檢驗章"), main: t("检", "檢") },
      { nameKey: "void", name: t("作废章", "作廢章"), main: t("作废", "作廢"), inverted: true },
      { nameKey: "qualified", name: "合格章", main: "合格", sub: t("质检员", "質檢員") },
      { nameKey: "invertedQualified", name: "倒三角合格章", main: "合格", sub: t("质检员", "質檢員"), inverted: true },
      { nameKey: "qcDate", name: t("质检日期章", "質檢日期章"), main: "QC", sub: "不合格", detail: todayDot },
      { nameKey: "qcInspectorCode", name: t("质检员编号章", "質檢員編號章"), main: "合格", sub: t("质检员", "質檢員"), code: "01", inverted: true },
    ]),
    ...templates("square", [
      { nameKey: "nameSquare", name: "姓名方章", main: "某某某印", vertical: true },
      { nameKey: "nameSquareWithCode", name: t("姓名方章 · 带编号", "姓名方章 · 帶編號"), main: "某某某印", vertical: true, code: number },
      { nameKey: "sealScriptYang", name: t("篆体朱文", "篆體朱文"), main: t("陈明之印", "陳明之印"), vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "single", distressed: true },
      { nameKey: "sealScriptYin", name: t("篆体白文", "篆體白文"), main: t("林清风印", "林清風印"), vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true },
      { nameKey: "sealScriptThreeChar", name: "三字名章", main: t("沈文渊", "沈文淵"), vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "single", distressed: true },
      { nameKey: "sealScriptFirm", name: "商行方章", main: t("明远商行之印", "明遠商行之印"), vertical: true, fontFamily: "EBAS", fontSize: 68, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true },
      { nameKey: "sealScriptGrid", name: t("古印界格", "古印界格"), main: t("书画珍赏印", "書畫珍賞印"), vertical: true, fontFamily: "EBAS", fontSize: 72, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "grid", distressed: true },
      { nameKey: "sealScriptAuspicious", name: t("吉语白文", "吉語白文"), main: "吉祥如意", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "grid", distressed: true },
      { nameKey: "sealScriptSignature", name: t("书画落款", "書畫落款"), main: t("静观自得", "靜觀自得"), vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true },
    ]),
    ...templates("rectangle", [
      { nameKey: "nameStrip", name: t("姓名条章", "姓名條章"), main: "某某某" },
      { nameKey: "phoneStrip", name: t("电话条章", "電話條章"), main: "某某某", code: t("电话:1234567890102", "電話:1234567890102") },
      { nameKey: "finance", name: t("财务专用章", "財務專用章"), main: comp + t("财务专用章", "財務專用章"), vertical: true, portrait: true },
      { nameKey: "financeWithCode", name: t("财务章 · 带编号", "財務章 · 帶編號"), main: comp + t("财务专用章", "財務專用章"), vertical: true, portrait: true, code: number },
      { nameKey: "leisureRectYin", name: "引首白文", main: t("清风", "清風"), column: true, portrait: true, fontFamily: "EBAS", fontSize: 74, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true },
      { nameKey: "leisureRectYang", name: t("引首闲章", "引首閒章"), main: "得大自在", column: true, portrait: true, width: 128, height: 320, fontFamily: "EBAS", fontSize: 64, borderWidth: 5, color: vermilion, carvingStyle: "yang", frameStyle: "single", distressed: true },
    ]),
    // 高频行业印章（工程、报关物流、财务出纳、图书档案）
    ...([
    {
      name: t("竣工图章（80×50 mm）", "工程竣工圖章（80×50 mm）"),
      type: "rectangle",
      config: {
        width: 640, height: 400, borderWidth: 6, color: "#cf3029", borderColor: "#cf3029",
        mainText: t("竣工图", "竣工圖"), subText: "",
        mainTextConfig: { fontSize: 28, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
        subTextConfig: { fontSize: 16, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 48,
        tableRows: [
          { label: t("施工单位", "承造廠商"), value: comp },
          { label: t("编制人 / 技术负责人", "編製人 / 技師"), value: t("张工 / 李工", "陳工 / 林技師") },
          { label: t("监理工程师", "監造工程師"), value: t("王工", "黃技師") },
          { label: t("总监理工程师", "監造主管"), value: t("赵总监", "吳主管") },
          { label: t("竣工日期", "竣工日期"), value: todayDot },
        ],
        physicalWidthMm: 80, physicalHeightMm: 50,
      },
    },
    {
      name: t("图纸报审专用章（70×49 mm）", "圖說送審專用章（70×49 mm）"),
      type: "rectangle",
      config: {
        width: 560, height: 392, borderWidth: 6, color: "#173d8f", borderColor: "#173d8f",
        mainText: t("图纸报审专用章", "圖說送審專用章"), subText: "",
        mainTextConfig: { fontSize: 24, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
        subTextConfig: { fontSize: 16, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 48,
        tableRows: [
          { label: t("设计单位", "設計單位"), value: comp },
          { label: t("资质等级", "登記字號"), value: t("建筑工程甲级", "甲級工程顧問") },
          { label: t("证书编号", "證書編號"), value: "A142008812" },
          { label: t("有效期 / 日期", "有效期限"), value: "2028.12.31" },
        ],
        physicalWidthMm: 70, physicalHeightMm: 49,
      },
    },
    {
      name: t("报关专用章（50×36 mm）", "報關專用章（50×36 mm）"),
      type: "oval",
      config: {
        width: 500, height: 360, borderWidth: 9, color: "#173d8f", borderColor: "#173d8f",
        mainText: comp, subText: t("报关专用章", "報關專用章"), code: "1101960088",
        mainTextConfig: { fontSize: 28, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 4 },
        subTextConfig: { fontSize: 28, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2 },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 50, physicalHeightMm: 36,
      },
    },
    {
      name: t("出入库核验章", "貨運驗收簽收章"),
      type: "rectangle",
      config: {
        width: 490, height: 280, borderWidth: 7, color: "#173d8f", borderColor: "#173d8f",
        mainText: t("验收入库", "驗收簽收"), date: todayDot, subText: t("仓管复核：________", "點收人員：________"),
        mainTextConfig: { fontSize: 32, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
        dateConfig: { fontSize: 32, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0, color: "#cf3029", bold: true },
        subTextConfig: { fontSize: 22, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 48,
        dateBand: true, dividers: true, dynamicDateFormat: "YYYY.MM.DD", autoTodayDate: true,
        physicalWidthMm: 49, physicalHeightMm: 28,
      },
    },
    {
      name: t("现金收讫", "現金收訖"),
      type: "rectangle",
      config: {
        width: 380, height: 140, borderWidth: 6, color: "#cf3029", borderColor: "#cf3029",
        mainText: t("现金收讫", "現金收訖"), subText: "",
        mainTextConfig: { fontSize: 46, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
        subTextConfig: { fontSize: 20, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 38, physicalHeightMm: 14,
      },
    },
    {
      name: t("已报销", "已報銷"),
      type: "rectangle",
      config: {
        width: 340, height: 140, borderWidth: 6, color: "#1b7a43", borderColor: "#1b7a43",
        mainText: t("已报销", "已報銷"), subText: "",
        mainTextConfig: { fontSize: 46, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
        subTextConfig: { fontSize: 20, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 34, physicalHeightMm: 14,
      },
    },
    ...templates("square", [
      { name: t("藏书章", "藏書印"), main: t("清风阁藏", "清風閣藏"), vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true },
    ]),
    {
      name: t("图书注销章（已剔旧）", "圖書註銷章（已剔除）"),
      type: "rectangle",
      config: {
        width: 400, height: 150, borderWidth: 6, color: "#242424", borderColor: "#242424",
        mainText: t("注销 · 已剔旧", "註銷 · 已剔除"), subText: "",
        mainTextConfig: { fontSize: 38, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
        subTextConfig: { fontSize: 20, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 40, physicalHeightMm: 15,
      },
    },
    // 中英文双语印章（公章 / 合同章 / 双圈无星章）
    {
      name: t("中英文公章", "中英文公章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: vermilion, borderColor: vermilion,
        mainText: "SUPER COOL INTERNATIONAL TRADING CO., LTD.",
        innerRingText: t("超级酷炫国际贸易有限公司", "超級酷炫國際貿易有限公司"),
        subText: "",
        mainTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
        innerRingTextConfig: { fontSize: 27, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 3 },
        subTextConfig: { fontSize: 24, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        innerRing: true, innerRingRatio: 0.67,
        centerIcon: "star", centerIconSize: 54,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: t("中英文合同章", "中英文合約章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: vermilion, borderColor: vermilion,
        mainText: "SUPER COOL TECHNOLOGY CO., LTD.",
        innerRingText: comp,
        subText: t("合同专用章", "合約專用章"),
        mainTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 2, bold: true },
        innerRingTextConfig: { fontSize: 27, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 3 },
        subTextConfig: { fontSize: 26, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        innerRing: true, innerRingRatio: 0.67,
        centerIcon: "star", centerIconSize: 48,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: t("中英文双圈公章", "中英文雙圈公章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 8, color: vermilion, borderColor: vermilion,
        mainText: "SUPER COOL POWER EQUIPMENT CO., LTD.",
        innerRingText: t("超级酷炫动力设备有限公司", "超級酷炫動力設備有限公司"),
        subText: "",
        mainTextConfig: { fontSize: 21, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
        innerRingTextConfig: { fontSize: 26, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2 },
        subTextConfig: { fontSize: 24, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        doubleOuterRing: true, innerRing: true, innerRingRatio: 0.67,
        centerIcon: "none", centerIconSize: 48,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    // 异形外观印章（波浪花边 / 锯齿认证徽章 / 双圈斜幅失效章 / 星环花边 / 八角异形）
    {
      name: t("波浪花边横幅章", "波浪花邊橫幅章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: "#123f8c", borderColor: "#123f8c",
        mainText: "PATENTED  PATENTED",
        subText: "PATENTED",
        code: "PATENTED  PATENTED",
        mainTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 2, bold: true },
        subTextConfig: { fontSize: 52, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
        codeConfig: { fontSize: 22, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 2, bold: true },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        outerRingStyle: "scalloped", bannerStyle: "tilted",
        centerIcon: "none", centerIconSize: 48, distressed: true,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: t("锯齿认证徽章", "鋸齒認證徽章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: vermilion, borderColor: vermilion,
        mainText: "QUALITY CONTROL",
        subText: "CERTIFIED",
        code: "QUALITY CONTROL",
        mainTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 2, bold: true },
        subTextConfig: { fontSize: 50, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
        codeConfig: { fontSize: 22, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 2, bold: true },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        outerRingStyle: "serratedBand", bannerStyle: "horizontal", bannerVariant: "solidFill",
        centerIcon: "crown", centerIconSize: 44, distressed: true,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: t("双圈斜幅失效章", "雙圈斜幅失效章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: vermilion, borderColor: vermilion,
        mainText: "",
        subText: "此文件已失效",
        mainTextConfig: { fontSize: 22, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2 },
        subTextConfig: { fontSize: 48, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
        codeConfig: { fontSize: 20, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        doubleOuterRing: true, bannerStyle: "tilted", bannerVariant: "doubleLine",
        centerIcon: "none", centerIconSize: 48, distressed: true,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: t("星环异形章", "星環異形章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: vermilion, borderColor: vermilion,
        mainText: "INCREASE  INCREASE",
        subText: "INCREASE",
        code: "INCREASE  INCREASE",
        mainTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 2, bold: true },
        subTextConfig: { fontSize: 52, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
        codeConfig: { fontSize: 22, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 2, bold: true },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        outerRingStyle: "starRing", bannerStyle: "tilted", bannerVariant: "borderless",
        centerIcon: "none", centerIconSize: 48, distressed: true,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: t("八角异形章", "八角異形章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: "#173d8f", borderColor: "#173d8f",
        mainText: comp,
        subText: t("审核专用章", "審核專用章"),
        mainTextConfig: { fontSize: 28, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 3, inset: 32 },
        subTextConfig: { fontSize: 26, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        outerRingStyle: "octagon",
        centerIcon: "star", centerIconSize: 48,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    // 进阶 DIY 异形与外贸双语模板（六边形 / 菱形 / 盾牌 / 中英文椭圆 / 中英文财务 / 外贸签字条章）
    {
      name: t("六边形科技徽章", "六邊形科技徽章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: "#173d8f", borderColor: "#173d8f",
        mainText: comp,
        subText: "TECH CERTIFIED",
        mainTextConfig: { fontSize: 24, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2, inset: 44 },
        subTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        outerRingStyle: "hexagon",
        centerIcon: "gear", centerIconSize: 48,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: t("菱形质检合格章", "菱形質檢合格章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: "#1b7a43", borderColor: "#1b7a43",
        mainText: "",
        subText: t("出厂检验合格", "出廠檢驗合格"),
        mainTextConfig: { fontSize: 20, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2 },
        subTextConfig: { fontSize: 38, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 3, bold: true },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        outerRingStyle: "diamond", bannerStyle: "horizontal", bannerVariant: "doubleLine",
        centerIcon: "shieldCheck", centerIconSize: 42,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: t("盾牌品牌认证章", "盾牌品牌認證章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: "#173d8f", borderColor: "#173d8f",
        mainText: "QUALITY ASSURANCE",
        subText: t("品牌授权认证", "品牌授權認證"),
        mainTextConfig: { fontSize: 19, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
        subTextConfig: { fontSize: 38, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 3, bold: true },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        outerRingStyle: "shield", bannerStyle: "horizontal", bannerVariant: "solidFill",
        centerIcon: "shieldCheck", centerIconSize: 42,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: t("中英文财务专用章", "中英文財務專用章"),
      type: "circle",
      config: {
        width: 400, height: 400, borderWidth: 9, color: vermilion, borderColor: vermilion,
        mainText: "SUPER COOL FINANCE DEPT. CO., LTD.",
        innerRingText: comp,
        subText: t("财务专用章", "財務專用章"),
        mainTextConfig: { fontSize: 21, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
        innerRingTextConfig: { fontSize: 27, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 3 },
        subTextConfig: { fontSize: 25, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
        codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        innerRing: true, innerRingRatio: 0.67,
        centerIcon: "star", centerIconSize: 46,
        physicalWidthMm: 42, physicalHeightMm: 42,
      },
    },
    {
      name: t("中英文椭圆合同章", "中英文橢圓合約章"),
      type: "oval",
      config: {
        width: 500, height: 340, borderWidth: 9, color: vermilion, borderColor: vermilion,
        mainText: "SUPER COOL INTERNATIONAL CO., LTD.",
        innerRingText: t("超级酷炫国际贸易有限公司", "超級酷炫國際貿易有限公司"),
        subText: t("合同专用章", "合約專用章"),
        mainTextConfig: { fontSize: 20, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
        innerRingTextConfig: { fontSize: 22, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2 },
        subTextConfig: { fontSize: 24, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
        codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        innerRing: true, innerRingRatio: 0.66,
        centerIcon: "star", centerIconSize: 40,
        physicalWidthMm: 45, physicalHeightMm: 30,
      },
    },
    {
      name: t("中英文报关专用章", "中英文報關專用章"),
      type: "oval",
      config: {
        width: 500, height: 340, borderWidth: 9, color: "#173d8f", borderColor: "#173d8f",
        mainText: "SUPER COOL TRADING CO., LTD.",
        innerRingText: t("超级酷炫国际贸易有限公司", "超級酷炫國際貿易有限公司"),
        subText: t("报关专用章", "報關專用章"),
        code: "CUSTOMS 1101960088",
        mainTextConfig: { fontSize: 20, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
        innerRingTextConfig: { fontSize: 22, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2 },
        subTextConfig: { fontSize: 23, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
        codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 1, bold: true },
        dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        innerRing: true, innerRingRatio: 0.66,
        centerIcon: "globe", centerIconSize: 38,
        physicalWidthMm: 50, physicalHeightMm: 34,
      },
    },
    {
      name: t("外贸双语签字条章", "外貿雙語簽字條章"),
      type: "rectangle",
      config: {
        width: 600, height: 230, borderWidth: 5, color: "#173d8f", borderColor: "#173d8f",
        mainText: `For and on behalf of\nSUPER COOL INTERNATIONAL TRADING CO., LTD.\n${t("超级酷炫国际贸易有限公司", "超級酷炫國際貿易有限公司")}`,
        subText: "Authorized Signature(s)",
        mainTextConfig: { fontSize: 21, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0, lineSpacing: 5, bold: true },
        subTextConfig: { fontSize: 20, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 40, signatureLine: true,
        physicalWidthMm: 64, physicalHeightMm: 24,
      },
    },
    {
      name: t("国风竹石章", "國風竹石章"),
      type: "rectangle",
      config: {
        width: 190, height: 340, borderWidth: 5, color: vermilion, borderColor: vermilion,
        mainText: "竹", subText: "",
        mainTextConfig: { fontSize: 112, fontFamily: "EBAS", layout: "column", offsetY: 16, wordSpacing: 0 },
        subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 0,
        carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "bamboo",
        distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
        physicalWidthMm: 16, physicalHeightMm: 28,
      },
    },
    {
      name: t("国风寒梅章", "國風寒梅章"),
      type: "rectangle",
      config: {
        width: 190, height: 340, borderWidth: 5, color: vermilion, borderColor: vermilion,
        mainText: "梅", subText: "",
        mainTextConfig: { fontSize: 112, fontFamily: "EBAS", layout: "column", offsetY: -12, wordSpacing: 0 },
        subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 0,
        carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "plum",
        distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
        physicalWidthMm: 16, physicalHeightMm: 28,
      },
    },
    {
      name: t("国风祥云章", "國風祥雲章"),
      type: "rectangle",
      config: {
        width: 160, height: 360, borderWidth: 5, color: vermilion, borderColor: vermilion,
        mainText: t("花好月圆", "花好月圓"), subText: "",
        mainTextConfig: { fontSize: 64, fontFamily: "EBAS", layout: "column", offsetY: -8, wordSpacing: 0, lineSpacing: 4 },
        subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 0,
        carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "cloud",
        distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
        physicalWidthMm: 14, physicalHeightMm: 32,
      },
    },
    {
      name: "四季石印",
      type: "square",
      config: {
        width: 320, height: 320, borderWidth: 5, color: vermilion, borderColor: vermilion,
        mainText: "春夏秋冬", subText: "",
        mainTextConfig: { fontSize: 82, fontFamily: "EBAS", layout: "vertical", offsetY: -8, wordSpacing: 0 },
        subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 0,
        carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "cloud",
        distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
        physicalWidthMm: 24, physicalHeightMm: 24,
      },
    },
    {
      name: t("国风海浪章", "國風海浪章"),
      type: "square",
      config: {
        width: 320, height: 320, borderWidth: 5, color: vermilion, borderColor: vermilion,
        mainText: "浪", subText: "",
        mainTextConfig: { fontSize: 132, fontFamily: "EBAS", layout: "vertical", offsetY: -12, wordSpacing: 0 },
        subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 0,
        carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "wave",
        distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
        physicalWidthMm: 24, physicalHeightMm: 24,
      },
    },
    {
      name: t("国风花鸟章", "國風花鳥章"),
      type: "square",
      config: {
        width: 320, height: 320, borderWidth: 5, color: vermilion, borderColor: vermilion,
        mainText: "好", subText: "",
        mainTextConfig: { fontSize: 132, fontFamily: "EBAS", layout: "vertical", offsetY: -10, wordSpacing: 0 },
        subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
        codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
        centerIcon: "none", centerIconSize: 0,
        carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "plum",
        distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
        physicalWidthMm: 24, physicalHeightMm: 24,
      },
    },
    ] satisfies Omit<SealTemplate, "id" | "createdAt" | "updatedAt">[]),
  ].map((template, idx) => ({
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...template,
    id: (traditional ? 3000 : 0) + idx,
  }));
}

export const sealTemplates: SealTemplate[] = buildChineseTemplates(false);
const legacyTraditionalTemplates: SealTemplate[] = buildChineseTemplates(true).map((tpl, idx) => ({
  ...tpl,
  id: idx,
}));

function buildTraditionalChineseTemplates(): SealTemplate[] {
  const red = "#cf3029";
  const vermilion = "#cf3029";
  const hkBlue = "#123f8c";
  const hkPurple = "#5b21b6";
  const kaiFont = sealFonts.zhTW.kai;
  const sansFont = sealFonts.zhTW.sans;
  const today = new Date();
  const now = today.toISOString();
  const baseText = (
    fontSize: number,
    layout: TextConfig["layout"] = "line",
    fontFamily = kaiFont,
    extra: Partial<TextConfig> = {},
  ): TextConfig => ({
    fontFamily,
    fontSize,
    layout,
    offsetY: 0,
    wordSpacing: 0,
    ...extra,
  });

  const make = (
    nameKey: string,
    name: string,
    type: SealShape,
    config: Partial<SealTemplate["config"]> & { mainText: string; mainTextConfig: TextConfig },
    explicitId?: number,
  ): SealTemplate => ({
    ...(explicitId !== undefined ? { id: explicitId } : {}),
    nameKey,
    name,
    type,
    config: {
      width: 320,
      height: 320,
      color: red,
      borderColor: config.color ?? red,
      borderWidth: 6,
      subText: "",
      subTextConfig: baseText(24, "line", sansFont),
      codeConfig: baseText(20, "line", "Arial"),
      dateConfig: baseText(20, "line", "Arial"),
      centerIcon: "none",
      centerIconSize: 44,
      lockPhysicalSize: true,
      ...config,
    },
    createdAt: now,
    updatedAt: now,
  });

  const items: SealTemplate[] = [
    // 1. 台灣公司大章（8分 / 9分 / 1吋，無五角星，繁體全稱直排）
    make("twBigSeal24", "台灣公司大章（8分 24×24 mm）", "square", {
      width: 320,
      height: 320,
      borderWidth: 7,
      mainText: "晨光科技股份有限公司",
      mainTextConfig: baseText(60, "vertical", kaiFont, { bold: true }),
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "TW",
    }),
    make("twBigSeal27", "台灣公司大章（9分 27×27 mm · 篆體）", "square", {
      width: 320,
      height: 320,
      color: vermilion,
      borderColor: vermilion,
      borderWidth: 6,
      mainText: "晨光科技有限公司",
      mainTextConfig: baseText(66, "vertical", "EBAS"),
      carvingStyle: "yang",
      frameStyle: "single",
      distressed: true,
      physicalWidthMm: 27,
      physicalHeightMm: 27,
      regionVariant: "TW",
    }),
    make("twBigSeal30", "台灣公司大章（1吋 30×30 mm · 雙框）", "square", {
      width: 320,
      height: 320,
      borderWidth: 7,
      mainText: "晨光科技股份有限公司之章",
      mainTextConfig: baseText(58, "vertical", kaiFont, { bold: true }),
      frameStyle: "outerBorder",
      physicalWidthMm: 30,
      physicalHeightMm: 30,
      regionVariant: "TW",
    }),
    // 2. 台灣負責人小章（5分 / 6分）
    make("twSmallSeal15", "台灣負責人小章（5分 15×15 mm）", "square", {
      width: 260,
      height: 260,
      borderWidth: 6,
      mainText: "陳明華印",
      mainTextConfig: baseText(80, "vertical", kaiFont),
      physicalWidthMm: 15,
      physicalHeightMm: 15,
      regionVariant: "TW",
    }),
    make("twSmallSeal18", "台灣負責人小章（6分 18×18 mm · 圓印）", "circle", {
      width: 240,
      height: 240,
      borderWidth: 7,
      mainText: "林志豪印",
      mainTextConfig: baseText(76, "vertical", kaiFont),
      physicalWidthMm: 18,
      physicalHeightMm: 18,
      regionVariant: "TW",
    }),
    // 3. 台灣統一發票專用章（40×35 mm 法定四要素）
    make("twInvoiceBlue", "台灣統一發票專用章（40×35 mm · 藍）", "oval", {
      width: 400,
      height: 350,
      color: hkBlue,
      borderColor: hkBlue,
      borderWidth: 7,
      mainText: "晨光科技股份有限公司",
      mainTextConfig: baseText(26, "upperArc", kaiFont, { inset: 10, wordSpacing: 3, bold: true }),
      subText: "統一編號：24581930",
      subTextConfig: baseText(22, "line", sansFont, { bold: true, offsetY: -6 }),
      date: "台北市信義區松仁路100號8樓",
      dateConfig: baseText(16, "line", kaiFont, { offsetY: 10 }),
      code: "統一發票專用章",
      codeConfig: baseText(22, "lowerArc", kaiFont, { inset: 10, wordSpacing: 4, bold: true }),
      physicalWidthMm: 40,
      physicalHeightMm: 35,
      regionVariant: "TW",
    }),
    make("twInvoicePurple", "台灣統一發票專用章（40×35 mm · 紫）", "oval", {
      width: 400,
      height: 350,
      color: hkPurple,
      borderColor: hkPurple,
      borderWidth: 7,
      mainText: "晨光科技股份有限公司",
      mainTextConfig: baseText(26, "upperArc", kaiFont, { inset: 10, wordSpacing: 3, bold: true }),
      subText: "統一編號：24581930",
      subTextConfig: baseText(22, "line", sansFont, { bold: true, offsetY: -6 }),
      date: "台北市信義區松仁路100號8樓",
      dateConfig: baseText(16, "line", kaiFont, { offsetY: 10 }),
      code: "統一發票專用章",
      codeConfig: baseText(22, "lowerArc", kaiFont, { inset: 10, wordSpacing: 4, bold: true }),
      physicalWidthMm: 40,
      physicalHeightMm: 35,
      regionVariant: "TW",
    }),
    make("twInvoiceRect", "台灣統一發票專用章（方形 40×35 mm · 紅）", "rectangle", {
      width: 400,
      height: 350,
      color: red,
      borderColor: red,
      borderWidth: 7,
      mainText: "晨光科技股份有限公司\n統一編號：24581930\n台北市信義區松仁路100號8樓\n統一發票專用章",
      mainTextConfig: baseText(28, "line", kaiFont, { bold: true, lineSpacing: 18 }),
      physicalWidthMm: 40,
      physicalHeightMm: 35,
      regionVariant: "TW",
    }),
    // 4. 香港長方形簽名條形章（64×24 mm / 65×25 mm）
    make("hkSignBarBlue", "香港簽名條形章（64×24 mm · 藍）", "rectangle", {
      width: 640,
      height: 240,
      color: hkBlue,
      borderColor: hkBlue,
      borderWidth: 6,
      mainText: "For and on behalf of\nHARBOUR VIEW TRADING LIMITED\n海景貿易有限公司",
      mainTextConfig: baseText(21, "line", sansFont, { bold: true, lineSpacing: 5 }),
      subText: "Authorized Signature(s)",
      subTextConfig: baseText(20, "line", sansFont),
      signatureLine: true,
      physicalWidthMm: 64,
      physicalHeightMm: 24,
      regionVariant: "HK",
    }),
    make("hkSignBarPurple", "香港簽名條形章（65×25 mm · 紫）", "rectangle", {
      width: 650,
      height: 250,
      color: hkPurple,
      borderColor: hkPurple,
      borderWidth: 6,
      mainText: "For and on behalf of\nVICTORIA PACIFIC HOLDINGS LTD.\n維港太平洋控股有限公司",
      mainTextConfig: baseText(21, "line", sansFont, { bold: true, lineSpacing: 5 }),
      subText: "Authorized Signature(s)",
      subTextConfig: baseText(20, "line", sansFont),
      signatureLine: true,
      physicalWidthMm: 65,
      physicalHeightMm: 25,
      regionVariant: "HK",
    }),
    // 5. 香港小圓章 Company Chop（Ø 21–24 mm，雙外圈 + 內圈，無五角星）
    make("hkRoundChopBlue", "香港小圓章 Company Chop（Ø 21 mm · 藍）", "circle", {
      width: 320,
      height: 320,
      color: hkBlue,
      borderColor: hkBlue,
      borderWidth: 7,
      doubleOuterRing: true,
      innerRing: true,
      mainText: "HARBOUR VIEW TRADING LIMITED",
      mainTextConfig: baseText(19, "upperArc", "Arial", { inset: 14, wordSpacing: 3 }),
      code: "海景貿易有限公司",
      codeConfig: baseText(22, "lowerArc", sansFont, { inset: 14, wordSpacing: 8 }),
      subText: "*",
      subTextConfig: baseText(40, "line", "Arial"),
      physicalWidthMm: 21,
      physicalHeightMm: 21,
      regionVariant: "HK",
    }),
    make("hkRoundChopPurple", "香港小圓章 Company Chop（Ø 24 mm · 紫）", "circle", {
      width: 320,
      height: 320,
      color: hkPurple,
      borderColor: hkPurple,
      borderWidth: 7,
      doubleOuterRing: true,
      innerRing: true,
      mainText: "VICTORIA PACIFIC HOLDINGS LTD.",
      mainTextConfig: baseText(18, "upperArc", "Arial", { inset: 14, wordSpacing: 3 }),
      code: "維港太平洋控股有限公司",
      codeConfig: baseText(20, "lowerArc", sansFont, { inset: 14, wordSpacing: 6 }),
      subText: "*",
      subTextConfig: baseText(40, "line", "Arial"),
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "HK",
    }),
    // 5b. 台灣進階高頻印章（免用統一發票章、民國年日期章、禁止背書轉讓章）
    make(
      "twExemptInvoice",
      "台灣免用統一發票專用章（40×35 mm）",
      "oval",
      {
        width: 400,
        height: 350,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 7,
        mainText: "晨光商行",
        mainTextConfig: baseText(28, "upperArc", kaiFont, { inset: 10, wordSpacing: 6, bold: true }),
        subText: "統一編號：24581930",
        subTextConfig: baseText(22, "line", sansFont, { bold: true, offsetY: -6 }),
        date: "台北市大安區仁愛路四段100號",
        dateConfig: baseText(15, "line", kaiFont, { offsetY: 10 }),
        code: "免用統一發票專用章",
        codeConfig: baseText(20, "lowerArc", kaiFont, { inset: 10, wordSpacing: 3, bold: true }),
        physicalWidthMm: 40,
        physicalHeightMm: 35,
        regionVariant: "TW",
      },
      3050,
    ),
    make(
      "twRocDateStamp",
      "台灣收件日期章（民國年 · 藍紅雙色）",
      "rectangle",
      {
        width: 490,
        height: 280,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 7,
        mainText: "晨光科技股份有限公司",
        mainTextConfig: baseText(26, "line", kaiFont, { bold: true }),
        date: formatSealDate("ROC_FULL", today, "zh-TW"),
        dateConfig: baseText(30, "line", sansFont, { color: red, bold: true }),
        subText: "收件章 · 經辦：________",
        subTextConfig: baseText(21, "line", sansFont),
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "ROC_FULL",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 49,
        physicalHeightMm: 28,
        regionVariant: "TW",
      },
      3051,
    ),
    make(
      "twApprovalRoc",
      "台灣核准日期章（民國簡寫 · Ø 30 mm）",
      "circle",
      {
        width: 320,
        height: 320,
        color: red,
        borderColor: red,
        borderWidth: 7,
        mainText: "核准",
        mainTextConfig: baseText(44, "line", sansFont, { bold: true }),
        date: formatSealDate("ROC.M.D", today, "zh-TW"),
        dateConfig: baseText(36, "line", sansFont, { bold: true }),
        subText: "總務部",
        subTextConfig: baseText(42, "line", sansFont, { bold: true }),
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "ROC.M.D",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 30,
        physicalHeightMm: 30,
        regionVariant: "TW",
      },
      3052,
    ),
    make(
      "twNonNegotiable",
      "禁止背書轉讓章（45×15 mm · 財務支票）",
      "rectangle",
      {
        width: 450,
        height: 150,
        color: red,
        borderColor: red,
        borderWidth: 7,
        mainText: "禁止背書轉讓",
        mainTextConfig: baseText(46, "line", kaiFont, { bold: true, wordSpacing: 6 }),
        physicalWidthMm: 45,
        physicalHeightMm: 15,
        regionVariant: "TW",
      },
      3053,
    ),
    // 5c. 香港進階商務印章（橢圓公司章、核實正本 Certified True Copy、已收日期章、商業登記地址章）
    make(
      "hkOvalChopBlue",
      "香港公司橢圓章 Oval Chop（45×30 mm · 藍）",
      "oval",
      {
        width: 450,
        height: 300,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 7,
        doubleOuterRing: true,
        innerRing: true,
        mainText: "HARBOUR VIEW TRADING LIMITED",
        mainTextConfig: baseText(18, "upperArc", "Arial", { inset: 14, wordSpacing: 2, bold: true }),
        subText: "BR NO. 65432108",
        subTextConfig: baseText(18, "line", "Arial", { bold: true }),
        code: "海景貿易有限公司",
        codeConfig: baseText(21, "lowerArc", sansFont, { inset: 14, wordSpacing: 6, bold: true }),
        physicalWidthMm: 45,
        physicalHeightMm: 30,
        regionVariant: "HK",
      },
      3054,
    ),
    make(
      "hkCertifiedTrueCopy",
      "香港核實正本印章 Certified True Copy（60×34 mm）",
      "rectangle",
      {
        width: 600,
        height: 340,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 6,
        mainText: "CERTIFIED TRUE COPY · 核實正本",
        mainTextConfig: baseText(22, "line", sansFont, { bold: true }),
        tableRows: [
          { label: "DATE / 日期", value: "{date}" },
          { label: "SIGNED / 簽署", value: "" },
          { label: "TITLE / 職銜", value: "Director / Company Secretary" },
        ],
        dynamicDateFormat: "DD/MM/YYYY",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 60,
        physicalHeightMm: 34,
        regionVariant: "HK",
      },
      3055,
    ),
    make(
      "hkReceivedBilingual",
      "香港已收日期章 RECEIVED 已收（49×28 mm · 雙色）",
      "rectangle",
      {
        width: 490,
        height: 280,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 7,
        mainText: "RECEIVED · 已收",
        mainTextConfig: baseText(30, "line", sansFont, { bold: true }),
        date: formatSealDate("DD/MM/YYYY", today, "zh-TW"),
        dateConfig: baseText(34, "line", "Arial", { color: red, bold: true }),
        subText: "BY / 經手人：________",
        subTextConfig: baseText(21, "line", sansFont),
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "DD/MM/YYYY",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 49,
        physicalHeightMm: 28,
        regionVariant: "HK",
      },
      3056,
    ),
    make(
      "hkAddressBrStamp",
      "香港公司商業登記地址章（58×22 mm）",
      "rectangle",
      {
        width: 580,
        height: 220,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 6,
        mainText: "HARBOUR VIEW TRADING LIMITED\n海景貿易有限公司\n香港中環皇后大道中 99 號中環中心 18 樓\nBR No.: 65432108-000 · Tel: +852 2123 4567",
        mainTextConfig: baseText(18, "line", sansFont, { bold: true, align: "left", lineSpacing: 8 }),
        physicalWidthMm: 58,
        physicalHeightMm: 22,
        regionVariant: "HK",
      },
      3057,
    ),
    // 5d. 台港補充高頻商務印章（台灣報價章、匯款帳戶條章、與正本相符、香港橢圓紫章、純英簽名條形章、已付日期章）
    make(
      "twQuoteSeal",
      "台灣報價專用章（橢圓 45×30 mm · 藍）",
      "oval",
      {
        width: 450,
        height: 300,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 8,
        mainText: "晨光科技股份有限公司",
        mainTextConfig: baseText(28, "upperArc", kaiFont, { inset: 10, wordSpacing: 4, bold: true }),
        subText: "報價專用章",
        subTextConfig: baseText(30, "line", kaiFont, { bold: true }),
        code: "統編 24581930",
        codeConfig: baseText(18, "lowerArc", sansFont, { inset: 10, bold: true }),
        physicalWidthMm: 45,
        physicalHeightMm: 30,
        regionVariant: "TW",
      },
      3058,
    ),
    make(
      "twBankTransfer",
      "台灣匯款帳戶條章（60×24 mm · 藍）",
      "rectangle",
      {
        width: 600,
        height: 240,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 6,
        mainText: "戶名：晨光科技股份有限公司\n銀行：國泰世華（013）信義分行\n帳號：012-34-567890-1\n統一編號：24581930",
        mainTextConfig: baseText(20, "line", sansFont, { bold: true, align: "left", lineSpacing: 8 }),
        physicalWidthMm: 60,
        physicalHeightMm: 24,
        regionVariant: "TW",
      },
      3059,
    ),
    make(
      "twStatusTrueCopy",
      "與正本相符章（38×14 mm · 紅）",
      "rectangle",
      {
        width: 380,
        height: 140,
        color: red,
        borderColor: red,
        borderWidth: 6,
        mainText: "與正本相符",
        mainTextConfig: baseText(44, "line", kaiFont, { bold: true, wordSpacing: 6 }),
        physicalWidthMm: 38,
        physicalHeightMm: 14,
        regionVariant: "TW",
      },
      3060,
    ),
    make(
      "hkOvalChopPurple",
      "香港公司橢圓章 Oval Chop（45×30 mm · 紫）",
      "oval",
      {
        width: 450,
        height: 300,
        color: hkPurple,
        borderColor: hkPurple,
        borderWidth: 7,
        doubleOuterRing: true,
        innerRing: true,
        mainText: "VICTORIA PACIFIC HOLDINGS LTD.",
        mainTextConfig: baseText(17, "upperArc", "Arial", { inset: 14, wordSpacing: 2, bold: true }),
        subText: "BR NO. 78901234",
        subTextConfig: baseText(18, "line", "Arial", { bold: true }),
        code: "維港太平洋控股有限公司",
        codeConfig: baseText(20, "lowerArc", sansFont, { inset: 14, wordSpacing: 5, bold: true }),
        physicalWidthMm: 45,
        physicalHeightMm: 30,
        regionVariant: "HK",
      },
      3061,
    ),
    make(
      "hkSignBarEnBlue",
      "香港英文簽名條形章（64×24 mm · 藍）",
      "rectangle",
      {
        width: 640,
        height: 240,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 6,
        mainText: "For and on behalf of\nHARBOUR VIEW TRADING LIMITED",
        mainTextConfig: baseText(22, "line", "Arial", { bold: true, lineSpacing: 8 }),
        subText: "Authorized Signature(s)",
        subTextConfig: baseText(20, "line", "Arial"),
        signatureLine: true,
        physicalWidthMm: 64,
        physicalHeightMm: 24,
        regionVariant: "HK",
      },
      3062,
    ),
    make(
      "hkPaidBilingual",
      "香港已付日期章 PAID 已付訖（49×28 mm · 雙色）",
      "rectangle",
      {
        width: 490,
        height: 280,
        color: "#1b7a43",
        borderColor: "#1b7a43",
        borderWidth: 7,
        mainText: "PAID · 已付訖",
        mainTextConfig: baseText(30, "line", sansFont, { bold: true }),
        date: formatSealDate("DD/MM/YYYY", today, "zh-TW"),
        dateConfig: baseText(34, "line", "Arial", { color: red, bold: true }),
        subText: "ACCOUNTS / 財務部",
        subTextConfig: baseText(21, "line", sansFont),
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "DD/MM/YYYY",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 49,
        physicalHeightMm: 28,
        regionVariant: "HK",
      },
      3063,
    ),
    // 6. 商業合約 / 財務 / 篆刻 / 品管共用章（繁體無五星）
    make("contract", "合約專用章（台港商業版）", "circle", {
      width: 400,
      height: 400,
      color: hkBlue,
      borderColor: hkBlue,
      borderWidth: 10,
      doubleOuterRing: true,
      innerRing: true,
      mainText: "晨光科技股份有限公司",
      mainTextConfig: baseText(30, "upperArc", kaiFont, { wordSpacing: 5, inset: 12, bold: true }),
      subText: "合約專用章",
      subTextConfig: baseText(32, "line", kaiFont, { bold: true }),
      code: "統編 24581930",
      codeConfig: baseText(20, "lowerArc", sansFont, { inset: 12, bold: true }),
      regionVariant: "TW",
    }),
    make("ovalContract", "橢圓合約專用章", "oval", {
      width: 500,
      height: 300,
      color: hkBlue,
      borderColor: hkBlue,
      borderWidth: 9,
      mainText: "晨光科技股份有限公司",
      mainTextConfig: baseText(32, "upperArc", kaiFont, { wordSpacing: 5, bold: true }),
      subText: "合約專用章",
      subTextConfig: baseText(34, "line", kaiFont, { bold: true }),
      code: "統編 24581930",
      codeConfig: baseText(20, "lowerArc", sansFont, { bold: true }),
      regionVariant: "TW",
    }),
    ...templates("square", [
      { nameKey: "sealScriptYang", name: "篆體朱文", main: "陳明之印", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "single", distressed: true },
      { nameKey: "sealScriptYin", name: "篆體白文", main: "林清風印", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true },
      { nameKey: "sealScriptThreeChar", name: "三字名章", main: "沈文淵", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "single", distressed: true },
      { nameKey: "sealScriptFirm", name: "商行方章", main: "明遠商行之印", vertical: true, fontFamily: "EBAS", fontSize: 68, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true },
      { nameKey: "sealScriptGrid", name: "古印界格", main: "書畫珍賞印", vertical: true, fontFamily: "EBAS", fontSize: 72, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "grid", distressed: true },
      { nameKey: "sealScriptAuspicious", name: "吉語白文", main: "吉祥如意", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "grid", distressed: true },
      { nameKey: "sealScriptSignature", name: "書畫落款", main: "靜觀自得", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true },
    ]),
    ...templates("circle", [
      { nameKey: "roundLeisureYang", name: "圓形閒章", main: "清風", vertical: true, fontFamily: "EBAS", fontSize: 84, width: 240, height: 240, borderWidth: 8, color: vermilion, carvingStyle: "yang", distressed: true },
      { nameKey: "roundLeisureYin", name: "白文圓章", main: "吉祥", vertical: true, fontFamily: "EBAS", fontSize: 84, width: 240, height: 240, borderWidth: 8, color: vermilion, carvingStyle: "yin", distressed: true },
    ]),
    ...templates("rectangle", [
      { nameKey: "finance", name: "財務專用章", main: "晨光科技有限公司財務專用章", vertical: true, portrait: true, fontFamily: kaiFont },
      { nameKey: "financeWithCode", name: "財務章 · 帶統編", main: "晨光科技有限公司財務專用章", vertical: true, portrait: true, code: "統編 24581930", fontFamily: kaiFont },
      { nameKey: "nameStrip", name: "姓名條章", main: "陳明華", fontFamily: kaiFont },
      { nameKey: "phoneStrip", name: "聯絡條章", main: "晨光科技", code: "電話：02-2345-6789", fontFamily: kaiFont },
      { nameKey: "leisureRectYin", name: "引首白文", main: "清風", column: true, portrait: true, fontFamily: "EBAS", fontSize: 74, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true },
      { nameKey: "leisureRectYang", name: "引首閒章", main: "得大自在", column: true, portrait: true, width: 128, height: 320, fontFamily: "EBAS", fontSize: 64, borderWidth: 5, color: vermilion, carvingStyle: "yang", frameStyle: "single", distressed: true },
    ]),
    ...templates("triangle", [
      { nameKey: "qualified", name: "合格章", main: "合格", sub: "檢驗員" },
      { nameKey: "invertedQualified", name: "倒三角合格章", main: "合格", sub: "檢驗員", inverted: true },
      { nameKey: "inspection", name: "檢驗章", main: "檢" },
      { nameKey: "void", name: "作廢章", main: "作廢", inverted: true },
      { nameKey: "qcDate", name: "質檢日期章", main: "QC", sub: "合格", detail: formatSealDate("YYYY.MM.DD", today) },
      { nameKey: "qcInspectorCode", name: "檢驗員編號章", main: "合格", sub: "檢驗員", code: "01", inverted: true },
    ]),
    // 高頻行業印章（工程、報關物流、財務出納、圖書檔案）
    make("", "工程竣工圖章（80×50 mm）", "rectangle", {
      width: 640, height: 400, borderWidth: 6, color: red, borderColor: red,
      mainText: "工程竣工圖",
      mainTextConfig: baseText(28, "line", kaiFont, { bold: true }),
      tableRows: [
        { label: "承造廠商", value: "晨光營造股份有限公司" },
        { label: "編製人 / 技師", value: "陳工 / 林技師" },
        { label: "監造工程師", value: "黃技師" },
        { label: "監造主管", value: "吳主管" },
        { label: "竣工日期", value: formatSealDate("YYYY.MM.DD", today) },
      ],
      physicalWidthMm: 80, physicalHeightMm: 50, regionVariant: "TW",
    }),
    make("", "報關專用章（50×36 mm）", "oval", {
      width: 500, height: 360, borderWidth: 9, color: hkBlue, borderColor: hkBlue,
      mainText: "晨光國際貿易有限公司",
      mainTextConfig: baseText(26, "upperArc", kaiFont, { inset: 10, wordSpacing: 3 }),
      subText: "報關專用章",
      subTextConfig: baseText(28, "line", kaiFont),
      code: "統編 24581930",
      codeConfig: baseText(18, "lowerArc", sansFont),
      physicalWidthMm: 50, physicalHeightMm: 36, regionVariant: "TW",
    }),
    make("", "貨運驗收簽收章", "rectangle", {
      width: 490, height: 280, borderWidth: 7, color: hkBlue, borderColor: hkBlue,
      mainText: "驗收簽收", date: formatSealDate("YYYY.MM.DD", today), subText: "點收人員：________",
      mainTextConfig: baseText(32, "line", sansFont, { bold: true }),
      dateConfig: baseText(32, "line", "Arial", { color: red, bold: true }),
      subTextConfig: baseText(22, "line", sansFont),
      dateBand: true, dividers: true, dynamicDateFormat: "YYYY.MM.DD", autoTodayDate: true,
      physicalWidthMm: 49, physicalHeightMm: 28, regionVariant: "TW",
    }),
    make("", "現金收訖", "rectangle", {
      width: 380, height: 140, borderWidth: 6, color: red, borderColor: red,
      mainText: "現金收訖",
      mainTextConfig: baseText(46, "line", kaiFont, { bold: true }),
      physicalWidthMm: 38, physicalHeightMm: 14, regionVariant: "TW",
    }),
    make("", "已報銷", "rectangle", {
      width: 340, height: 140, borderWidth: 6, color: "#1b7a43", borderColor: "#1b7a43",
      mainText: "已報銷",
      mainTextConfig: baseText(46, "line", kaiFont, { bold: true }),
      physicalWidthMm: 34, physicalHeightMm: 14, regionVariant: "TW",
    }),
    make("", "藏書印（篆體）", "square", {
      width: 320, height: 320, borderWidth: 6, color: vermilion, borderColor: vermilion,
      mainText: "清風閣藏",
      mainTextConfig: baseText(76, "vertical", "EBAS"),
      carvingStyle: "yang", frameStyle: "outerBorder", distressed: true,
      physicalWidthMm: 24, physicalHeightMm: 24, regionVariant: "TW",
    }),
    make("", "圖書註銷章（已剔除）", "rectangle", {
      width: 400, height: 150, borderWidth: 6, color: "#242424", borderColor: "#242424",
      mainText: "註銷 · 已剔除",
      mainTextConfig: baseText(38, "line", sansFont, { bold: true }),
      physicalWidthMm: 40, physicalHeightMm: 15, regionVariant: "TW",
    }),
    make("", "中英文公章", "circle", {
      width: 400, height: 400, borderWidth: 9, color: red, borderColor: red,
      mainText: "MORNING LIGHT INTERNATIONAL TRADING CO., LTD.",
      innerRingText: "晨光國際貿易有限公司",
      mainTextConfig: baseText(21, "upperArc", "Arial", { bold: true, wordSpacing: 1 }),
      innerRingTextConfig: baseText(27, "upperArc", kaiFont, { wordSpacing: 3 }),
      innerRing: true, innerRingRatio: 0.67,
      centerIcon: "star", centerIconSize: 52,
      physicalWidthMm: 42, physicalHeightMm: 42, regionVariant: "HK",
    }),
    make("", "中英文合約章", "circle", {
      width: 400, height: 400, borderWidth: 9, color: red, borderColor: red,
      mainText: "MORNING LIGHT TECHNOLOGY CO., LTD.",
      innerRingText: "晨光科技有限公司",
      subText: "合約專用章",
      mainTextConfig: baseText(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
      innerRingTextConfig: baseText(27, "upperArc", kaiFont, { wordSpacing: 3 }),
      subTextConfig: baseText(24, "line", kaiFont, { wordSpacing: 2 }),
      innerRing: true, innerRingRatio: 0.67,
      centerIcon: "star", centerIconSize: 46,
      physicalWidthMm: 42, physicalHeightMm: 42, regionVariant: "HK",
    }),
    make("", "波浪花邊橫幅章", "circle", {
      width: 400, height: 400, borderWidth: 9, color: hkBlue, borderColor: hkBlue,
      mainText: "PATENTED  PATENTED",
      subText: "PATENTED",
      code: "PATENTED  PATENTED",
      mainTextConfig: baseText(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
      subTextConfig: baseText(52, "line", "Arial", { bold: true, wordSpacing: 4 }),
      codeConfig: baseText(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
      outerRingStyle: "scalloped", bannerStyle: "tilted", distressed: true,
      physicalWidthMm: 42, physicalHeightMm: 42,
    }),
    make("", "鋸齒認證徽章", "circle", {
      width: 400, height: 400, borderWidth: 9, color: red, borderColor: red,
      mainText: "QUALITY CONTROL",
      subText: "CERTIFIED",
      code: "QUALITY CONTROL",
      mainTextConfig: baseText(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
      subTextConfig: baseText(50, "line", "Arial", { bold: true, wordSpacing: 4 }),
      codeConfig: baseText(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
      outerRingStyle: "serratedBand", bannerStyle: "horizontal", bannerVariant: "solidFill",
      centerIcon: "crown", centerIconSize: 44, distressed: true,
      physicalWidthMm: 42, physicalHeightMm: 42,
    }),
    make("", "雙圈斜幅失效章", "circle", {
      width: 400, height: 400, borderWidth: 9, color: red, borderColor: red,
      mainText: "",
      subText: "此文件已失效",
      mainTextConfig: baseText(22, "upperArc", kaiFont),
      subTextConfig: baseText(48, "line", kaiFont, { bold: true, wordSpacing: 4 }),
      doubleOuterRing: true, bannerStyle: "tilted", bannerVariant: "doubleLine", distressed: true,
      physicalWidthMm: 42, physicalHeightMm: 42,
    }),
    make("", "星環異形章", "circle", {
      width: 400, height: 400, borderWidth: 9, color: red, borderColor: red,
      mainText: "INCREASE  INCREASE",
      subText: "INCREASE",
      code: "INCREASE  INCREASE",
      mainTextConfig: baseText(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
      subTextConfig: baseText(52, "line", "Arial", { bold: true, wordSpacing: 4 }),
      codeConfig: baseText(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
      outerRingStyle: "starRing", bannerStyle: "tilted", bannerVariant: "borderless", distressed: true,
      physicalWidthMm: 42, physicalHeightMm: 42,
    }),
    make("", "八角異形章", "circle", {
      width: 400, height: 400, borderWidth: 9, color: hkBlue, borderColor: hkBlue,
      mainText: "晨光科技股份有限公司",
      subText: "審核專用章",
      mainTextConfig: baseText(28, "upperArc", kaiFont, { inset: 32, wordSpacing: 3 }),
      subTextConfig: baseText(26, "line", kaiFont, { wordSpacing: 2, bold: true }),
      outerRingStyle: "octagon",
      centerIcon: "star", centerIconSize: 48,
      physicalWidthMm: 42, physicalHeightMm: 42,
    }),
    make("", "六邊形科技徽章", "circle", {
      width: 400, height: 400, borderWidth: 9, color: hkBlue, borderColor: hkBlue,
      mainText: "晨光科技股份有限公司",
      subText: "TECH CERTIFIED",
      mainTextConfig: baseText(24, "upperArc", kaiFont, { inset: 44, wordSpacing: 2 }),
      subTextConfig: baseText(22, "line", "Arial", { bold: true, wordSpacing: 2 }),
      outerRingStyle: "hexagon",
      centerIcon: "gear", centerIconSize: 48,
      physicalWidthMm: 42, physicalHeightMm: 42,
    }),
    make("", "菱形質檢合格章", "circle", {
      width: 400, height: 400, borderWidth: 9, color: "#1b7a43", borderColor: "#1b7a43",
      mainText: "",
      subText: "出廠檢驗合格",
      mainTextConfig: baseText(20, "upperArc", kaiFont),
      subTextConfig: baseText(38, "line", kaiFont, { bold: true, wordSpacing: 3 }),
      outerRingStyle: "diamond", bannerStyle: "horizontal", bannerVariant: "doubleLine",
      centerIcon: "shieldCheck", centerIconSize: 42,
      physicalWidthMm: 42, physicalHeightMm: 42,
    }),
    make("", "盾牌品牌認證章", "circle", {
      width: 400, height: 400, borderWidth: 9, color: hkBlue, borderColor: hkBlue,
      mainText: "QUALITY ASSURANCE",
      subText: "品牌授權認證",
      mainTextConfig: baseText(19, "upperArc", "Arial", { bold: true, wordSpacing: 1 }),
      subTextConfig: baseText(38, "line", kaiFont, { bold: true, wordSpacing: 3 }),
      outerRingStyle: "shield", bannerStyle: "horizontal", bannerVariant: "solidFill",
      centerIcon: "shieldCheck", centerIconSize: 42,
      physicalWidthMm: 42, physicalHeightMm: 42,
    }),
    make("", "中英文橢圓合約章", "oval", {
      width: 500, height: 340, borderWidth: 9, color: red, borderColor: red,
      mainText: "MORNING LIGHT INTERNATIONAL CO., LTD.",
      innerRingText: "晨光國際貿易有限公司",
      subText: "合約專用章",
      mainTextConfig: baseText(20, "upperArc", "Arial", { bold: true, wordSpacing: 1 }),
      innerRingTextConfig: baseText(22, "upperArc", kaiFont, { wordSpacing: 2 }),
      subTextConfig: baseText(24, "line", kaiFont, { bold: true, wordSpacing: 2 }),
      innerRing: true, innerRingRatio: 0.66,
      centerIcon: "star", centerIconSize: 40,
      physicalWidthMm: 45, physicalHeightMm: 30, regionVariant: "HK",
    }),
    make("", "國風竹石章", "rectangle", {
      width: 190, height: 340, borderWidth: 5, color: vermilion, borderColor: vermilion,
      mainText: "竹", subText: "",
      mainTextConfig: baseText(112, "column", "EBAS", { offsetY: 16 }),
      carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "bamboo",
      distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
      physicalWidthMm: 16, physicalHeightMm: 28, regionVariant: "TW",
    }),
    make("", "國風寒梅章", "rectangle", {
      width: 190, height: 340, borderWidth: 5, color: vermilion, borderColor: vermilion,
      mainText: "梅", subText: "",
      mainTextConfig: baseText(112, "column", "EBAS", { offsetY: -12 }),
      carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "plum",
      distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
      physicalWidthMm: 16, physicalHeightMm: 28, regionVariant: "TW",
    }),
    make("", "國風祥雲章", "rectangle", {
      width: 160, height: 360, borderWidth: 5, color: vermilion, borderColor: vermilion,
      mainText: "花好月圓", subText: "",
      mainTextConfig: baseText(64, "column", "EBAS", { offsetY: -8, lineSpacing: 4 }),
      carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "cloud",
      distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
      physicalWidthMm: 14, physicalHeightMm: 32, regionVariant: "TW",
    }),
    make("", "四季石印", "square", {
      width: 320, height: 320, borderWidth: 5, color: vermilion, borderColor: vermilion,
      mainText: "春夏秋冬", subText: "",
      mainTextConfig: baseText(82, "vertical", "EBAS", { offsetY: -8 }),
      carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "cloud",
      distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
      physicalWidthMm: 24, physicalHeightMm: 24, regionVariant: "TW",
    }),
    make("", "國風海浪章", "square", {
      width: 320, height: 320, borderWidth: 5, color: vermilion, borderColor: vermilion,
      mainText: "浪", subText: "",
      mainTextConfig: baseText(132, "vertical", "EBAS", { offsetY: -12 }),
      carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "wave",
      distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
      physicalWidthMm: 24, physicalHeightMm: 24, regionVariant: "TW",
    }),
    make("", "國風花鳥章", "square", {
      width: 320, height: 320, borderWidth: 5, color: vermilion, borderColor: vermilion,
      mainText: "好", subText: "",
      mainTextConfig: baseText(132, "vertical", "EBAS", { offsetY: -10 }),
      carvingStyle: "yin", frameStyle: "single", organicFrame: true, artMotif: "plum",
      distressed: true, distressedWear: 58, distressedScratch: 22, distressedSmudge: 45,
      physicalWidthMm: 24, physicalHeightMm: 24, regionVariant: "TW",
    }),
  ];

  const usedIds = new Set<number>();
  for (const item of items) {
    if (item.id !== undefined) usedIds.add(item.id);
  }
  let nextId = 3000;
  return items.map((template) => {
    if (template.id !== undefined) return template;
    while (usedIds.has(nextId)) nextId += 1;
    const assigned = nextId;
    usedIds.add(assigned);
    nextId += 1;
    return { ...template, id: assigned };
  });
}

const traditionalSealTemplates: SealTemplate[] = buildTraditionalChineseTemplates();

const cachedJapaneseTemplates: SealTemplate[] = officeTemplates("ja");
const cachedKoreanTemplates: SealTemplate[] = officeTemplates("ko");
const cachedEnglishTemplates: SealTemplate[] = englishTemplates();
const cachedGermanTemplates: SealTemplate[] = germanTemplates();
const cachedFrenchTemplates: SealTemplate[] = frenchTemplates();

const ALL_POOLS: SealTemplate[][] = [
  sealTemplates,
  traditionalSealTemplates,
  cachedJapaneseTemplates,
  cachedKoreanTemplates,
  cachedEnglishTemplates,
  cachedGermanTemplates,
  cachedFrenchTemplates,
];

export function getTemplateById(id: number, language: LanguageCode = "zh-CN"): SealTemplate | null {
  const localePool = getAllTemplates(language);
  const inLocale = localePool.find(template => template.id === id);
  if (inLocale) return inLocale;
  if (language === "zh-TW") {
    const legacyTc = legacyTraditionalTemplates.find(template => template.id === id);
    if (legacyTc) return legacyTc;
  }
  for (const pool of ALL_POOLS) {
    const match = pool.find(template => template.id === id);
    if (match) {
      if (match.nameKey) {
        const localized = localePool.find(template => template.nameKey === match.nameKey);
        if (localized) return localized;
      }
      return match;
    }
  }
  return null;
}

export type SealDomain =
  | "corporate"
  | "finance"
  | "medical"
  | "engineering"
  | "logistics"
  | "culture";

export const SEAL_DOMAINS: SealDomain[] = [
  "corporate",
  "finance",
  "engineering",
  "logistics",
  "medical",
  "culture",
];

export function getTemplateDomain(template: SealTemplate): SealDomain {
  const key = (template.nameKey ?? "").toLowerCase();
  const text = `${template.name} ${template.config.mainText} ${template.config.subText} ${template.config.code ?? ""} ${template.config.date ?? ""}`.toLowerCase();

  if (
    /praxis|調剤|조제|薬局|약국|bsnr|lanr|med\.|doctor|pharma/.test(text) ||
    key.includes("praxis")
  ) {
    return "medical";
  }

  if (
    /竣工|报审|送審|drawing|aec|issued for construction|ifc|fertigung|nur zur information|bon pour exécution|\(bpe\)|承認図|준공도면|qualified|inspection|qc|pass|void|検|검수|合格|不合格|作废|作廢|检验|檢驗/.test(text) ||
    key.includes("aec") ||
    key.includes("qualified") ||
    key.includes("inspection") ||
    key.includes("void") ||
    key.includes("qc") ||
    template.type === "triangle"
  ) {
    return "engineering";
  }

  if (
    /报关|報關|surrendered|wareneingang|warehouse|réceptionné|입고검수|出入库|驗收簽收|收件|已收|received|在中|書留|折曲|取扱注意|발송|접수|eingang/.test(text) ||
    key.includes("eingang") ||
    key.includes("recu") ||
    key.includes("received")
  ) {
    return "logistics";
  }

  if (
    /发票|發票|财务|財務|收讫|收訖|报销|報銷|支票|背書轉讓|bank|銀行印|은행|deposit|invoice|ap invoice|kontierung|rechnungsprüfung|bezahlt|gebucht|payé|acquitté|comptabilisé|借方|貸倒|세금계산서|領収|入金/.test(text) ||
    key.includes("invoice") ||
    key.includes("finance") ||
    key.includes("nonnegotiable") ||
    key.includes("kontierung") ||
    key.includes("paid") ||
    key.includes("bezahlt") ||
    key.includes("gebucht") ||
    key.includes("paye") ||
    key.includes("comptabilise")
  ) {
    return "finance";
  }

  if (
    /藏书|藏書|蔵書|장서|注销|註銷|払出図書|제적|폐기|ex libris|withdrawn|ausgeschieden|pilon|篆|引首|闲章|閒章|吉语|吉語|落款|雅号|雅號|두인|낙관|전서|姓名方章|三字名章|name square/.test(text) ||
    key.includes("sealscript") ||
    key.includes("leisure") ||
    key.includes("namesquare") ||
    template.config.mainTextConfig?.fontFamily === "EBAS"
  ) {
    return "culture";
  }

  return "corporate";
}

export function getAllTemplates(language: LanguageCode = "zh-CN"): SealTemplate[] {
  if (language === "ja") return cachedJapaneseTemplates;
  if (language === "ko") return cachedKoreanTemplates;
  if (language === "en") return cachedEnglishTemplates;
  if (language === "de") return cachedGermanTemplates;
  if (language === "fr") return cachedFrenchTemplates;
  if (language === "zh-TW") return traditionalSealTemplates;
  return sealTemplates;
}
