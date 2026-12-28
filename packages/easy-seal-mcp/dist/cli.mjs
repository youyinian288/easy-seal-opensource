#!/usr/bin/env node

// packages/easy-seal-mcp/src/cli.ts
import fs from "node:fs/promises";
import path from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { PDFDocument, degrees } from "pdf-lib";

// src/utils/date.ts
var MONTH_ABBR_EN = [
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC"
];
var MONTH_NAME_TO_INDEX = {
  jan: 0,
  "jan.": 0,
  janv: 0,
  "janv.": 0,
  january: 0,
  janvier: 0,
  feb: 1,
  "feb.": 1,
  february: 1,
  "f\xE9vr": 1,
  fevr: 1,
  "f\xE9v": 1,
  fev: 1,
  mar: 2,
  "mar.": 2,
  march: 2,
  mars: 2,
  "m\xE4r": 2,
  "m\xE4rz": 2,
  maerz: 2,
  apr: 3,
  "apr.": 3,
  april: 3,
  avr: 3,
  avril: 3,
  may: 4,
  mai: 4,
  jun: 5,
  "jun.": 5,
  june: 5,
  juin: 5,
  juni: 5,
  jul: 6,
  "jul.": 6,
  july: 6,
  juil: 6,
  juli: 6,
  aug: 7,
  "aug.": 7,
  august: 7,
  "ao\xFBt": 7,
  aout: 7,
  sep: 8,
  "sep.": 8,
  sept: 8,
  "sept.": 8,
  september: 8,
  septembre: 8,
  oct: 9,
  "oct.": 9,
  october: 9,
  octobre: 9,
  okt: 9,
  oktober: 9,
  nov: 10,
  "nov.": 10,
  november: 10,
  novembre: 10,
  dec: 11,
  "dec.": 11,
  december: 11,
  "d\xE9c": 11,
  "d\xE9cembre": 11,
  dez: 11,
  dezember: 11
};
var REGION_TO_DATE_LOCALE = {
  US: "en",
  UK: "en",
  AU: "en",
  DE: "de",
  AT: "de",
  CH: "de",
  FR: "fr",
  BE: "fr",
  QC: "fr",
  JP: "ja",
  TW: "zh-TW",
  HK: "zh-TW"
};
var EN_MONTH_RE = /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/i;
var CJK_TEXT_RE = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/;
function resolveSealDateLocale(config, fallbackLocale = "en") {
  if (!config) return fallbackLocale;
  if (config.dateLocale && config.dateLocale.trim()) {
    return config.dateLocale.trim();
  }
  if (config.regionVariant && REGION_TO_DATE_LOCALE[config.regionVariant]) {
    return REGION_TO_DATE_LOCALE[config.regionVariant];
  }
  if (config.date && EN_MONTH_RE.test(config.date)) {
    return "en";
  }
  if ((config.dynamicDateFormat === "MMM DD YYYY" || config.dynamicDateFormat === "DD MMM YYYY") && !CJK_TEXT_RE.test(`${config.mainText ?? ""}${config.subText ?? ""}`)) {
    return "en";
  }
  return fallbackLocale;
}
function makeValidLocalDate(year, month1Based, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month1Based) || !Number.isInteger(day)) {
    return null;
  }
  if (year < 1900 || year > 2999 || month1Based < 1 || month1Based > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(year, month1Based - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month1Based - 1 || d.getDate() !== day) {
    return null;
  }
  return d;
}
function parseMonthToken(raw) {
  const cleaned = raw.trim().replace(/\.$/, "").toLowerCase();
  if (cleaned in MONTH_NAME_TO_INDEX) {
    return MONTH_NAME_TO_INDEX[cleaned] + 1;
  }
  const cjkMonth = cleaned.match(/^(\d{1,2})[月월]$/);
  if (cjkMonth) {
    const m = Number.parseInt(cjkMonth[1], 10);
    return m >= 1 && m <= 12 ? m : null;
  }
  return null;
}
function parseSealDate(raw, formatHint) {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /\{[^{}]+\}/.test(trimmed)) return null;
  const warekiFull = trimmed.match(/^(令和|平成|昭和)(元|\d{1,2})年(\d{1,2})月(\d{1,2})日$/);
  if (warekiFull) {
    const baseYear = warekiFull[1] === "\u4EE4\u548C" ? 2018 : warekiFull[1] === "\u5E73\u6210" ? 1988 : 1925;
    const ey = warekiFull[2] === "\u5143" ? 1 : Number.parseInt(warekiFull[2], 10);
    return makeValidLocalDate(baseYear + ey, Number.parseInt(warekiFull[3], 10), Number.parseInt(warekiFull[4], 10));
  }
  const rocFull = trimmed.match(/^(?:中華)?[民明]國(元|\d{1,3})年(\d{1,2})月(\d{1,2})日$/);
  if (rocFull) {
    const ry = rocFull[1] === "\u5143" ? 1 : Number.parseInt(rocFull[1], 10);
    return makeValidLocalDate(1911 + ry, Number.parseInt(rocFull[2], 10), Number.parseInt(rocFull[3], 10));
  }
  const rocShort = trimmed.match(/^(\d{1,3})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (rocShort) {
    const ry = Number.parseInt(rocShort[1], 10);
    const isRocHint = formatHint === "ROC.M.D" || formatHint === "ROC_SLASH" || formatHint === "ROC_FULL";
    if (rocShort[1].length === 3 && ry >= 100 && ry <= 999 || isRocHint && ry >= 1 && ry <= 999) {
      return makeValidLocalDate(1911 + ry, Number.parseInt(rocShort[2], 10), Number.parseInt(rocShort[3], 10));
    }
  }
  const cjkFull = trimmed.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/);
  if (cjkFull) {
    return makeValidLocalDate(
      Number.parseInt(cjkFull[1], 10),
      Number.parseInt(cjkFull[2], 10),
      Number.parseInt(cjkFull[3], 10)
    );
  }
  const eraShort = trimmed.match(/^(令|R|平|H|昭|S)(元|\d{1,2})[./-](\d{1,2})[./-](\d{1,2})$/i);
  if (eraShort) {
    const code = eraShort[1].toUpperCase();
    const baseYear = code === "\u4EE4" || code === "R" ? 2018 : code === "\u5E73" || code === "H" ? 1988 : 1925;
    const ey = eraShort[2] === "\u5143" ? 1 : Number.parseInt(eraShort[2], 10);
    return makeValidLocalDate(baseYear + ey, Number.parseInt(eraShort[3], 10), Number.parseInt(eraShort[4], 10));
  }
  const apoShort = trimmed.match(/^'(\d{2})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (apoShort) {
    return makeValidLocalDate(
      2e3 + Number.parseInt(apoShort[1], 10),
      Number.parseInt(apoShort[2], 10),
      Number.parseInt(apoShort[3], 10)
    );
  }
  const ymd = trimmed.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
  if (ymd) {
    return makeValidLocalDate(
      Number.parseInt(ymd[1], 10),
      Number.parseInt(ymd[2], 10),
      Number.parseInt(ymd[3], 10)
    );
  }
  const dmy = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) {
    return makeValidLocalDate(
      Number.parseInt(dmy[3], 10),
      Number.parseInt(dmy[2], 10),
      Number.parseInt(dmy[1], 10)
    );
  }
  const twoDigitLead = trimmed.match(/^(\d{2})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (twoDigitLead) {
    const lead = Number.parseInt(twoDigitLead[1], 10);
    const m = Number.parseInt(twoDigitLead[2], 10);
    const d = Number.parseInt(twoDigitLead[3], 10);
    const year = formatHint === "08.M.D" ? 2018 + lead : 2e3 + lead;
    return makeValidLocalDate(year, m, d);
  }
  const mdyText = trimmed.match(/^([^\s,]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (mdyText) {
    const m = parseMonthToken(mdyText[1]);
    if (m !== null) {
      return makeValidLocalDate(Number.parseInt(mdyText[3], 10), m, Number.parseInt(mdyText[2], 10));
    }
  }
  const dmyText = trimmed.match(/^(\d{1,2})\s+([^\s,]+),?\s+(\d{4})$/);
  if (dmyText) {
    const m = parseMonthToken(dmyText[2]);
    if (m !== null) {
      return makeValidLocalDate(Number.parseInt(dmyText[3], 10), m, Number.parseInt(dmyText[1], 10));
    }
  }
  const prefixed = trimmed.match(/^([^\d\r\n]{1,24}?\s+)(.+)$/);
  if (prefixed && prefixed[2] !== trimmed) {
    return parseSealDate(prefixed[2], formatHint);
  }
  return null;
}
function extractSealDatePrefix(raw, formatHint) {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed || /\{[^{}]+\}/.test(trimmed)) return "";
  const prefixed = trimmed.match(/^([^\d\r\n]{1,24}?\s+)(.+)$/);
  if (!prefixed) return "";
  const [, head, tail] = prefixed;
  if (parseMonthToken(head.trim()) !== null) return "";
  if (parseSealDate(tail, formatHint) !== null) {
    return head;
  }
  return "";
}
function applySealDatePrefix(existingDate, formattedDate, formatHint) {
  const prefix = extractSealDatePrefix(existingDate, formatHint);
  return prefix ? `${prefix}${formattedDate}` : formattedDate;
}
function getJapaneseEraInfo(value = /* @__PURE__ */ new Date()) {
  const y = value.getFullYear();
  const m = value.getMonth() + 1;
  const d = value.getDate();
  const ymd = y * 1e4 + m * 100 + d;
  if (ymd >= 20190501) {
    const yearNum = y - 2018;
    return { kanjiFull: "\u4EE4\u548C", kanjiShort: "\u4EE4", latin: "R", yearNum, yearLabel: yearNum === 1 ? "\u5143" : String(yearNum) };
  }
  if (ymd >= 19890108) {
    const yearNum = y - 1988;
    return { kanjiFull: "\u5E73\u6210", kanjiShort: "\u5E73", latin: "H", yearNum, yearLabel: yearNum === 1 ? "\u5143" : String(yearNum) };
  }
  if (ymd >= 19261225) {
    const yearNum = y - 1925;
    return { kanjiFull: "\u662D\u548C", kanjiShort: "\u662D", latin: "S", yearNum, yearLabel: yearNum === 1 ? "\u5143" : String(yearNum) };
  }
  return null;
}
function getRocYear(value = /* @__PURE__ */ new Date()) {
  const rocYear = value.getFullYear() - 1911;
  return rocYear >= 1 ? rocYear : null;
}
function formatMonthAbbr(value, locale) {
  if (locale === "en" || locale.startsWith("en-")) {
    return MONTH_ABBR_EN[value.getMonth()] ?? "JAN";
  }
  return new Intl.DateTimeFormat(locale, { month: "short" }).format(value).replace(/\.$/, "").toUpperCase();
}
function formatSealDate(format, value = /* @__PURE__ */ new Date(), locale = "en") {
  const year = value.getFullYear();
  const monthNum = value.getMonth() + 1;
  const dayNum = value.getDate();
  const dd = String(dayNum).padStart(2, "0");
  const mm = String(monthNum).padStart(2, "0");
  switch (format) {
    case "DD.MM.YYYY":
      return `${dd}.${mm}.${year}`;
    case "DD/MM/YYYY":
      return `${dd}/${mm}/${year}`;
    case "MMM DD YYYY":
      return `${formatMonthAbbr(value, locale)} ${dd} ${year}`;
    case "DD MMM YYYY":
      return `${dd} ${formatMonthAbbr(value, locale)} ${year}`;
    case "YYYY-MM-DD":
      return `${year}-${mm}-${dd}`;
    case "YYYY.MM.DD":
      return `${year}.${mm}.${dd}`;
    case "YY.MM.DD":
      return `'${String(year).slice(-2)}.${mm}.${dd}`;
    case "R.M.D": {
      const era = getJapaneseEraInfo(value);
      return era ? `${era.kanjiShort}${era.yearLabel}.${monthNum}.${dayNum}` : `${year}.${mm}.${dd}`;
    }
    case "R8.M.D": {
      const era = getJapaneseEraInfo(value);
      return era ? `${era.latin}${era.yearLabel}.${mm}.${dd}` : `${year}.${mm}.${dd}`;
    }
    case "08.M.D": {
      const era = getJapaneseEraInfo(value);
      if (!era) return `${year}.${mm}.${dd}`;
      const padded = String(era.yearNum).padStart(2, "0");
      return `${padded}.${mm}.${dd}`;
    }
    case "WAREKI_FULL": {
      const era = getJapaneseEraInfo(value);
      return era ? `${era.kanjiFull}${era.yearLabel}\u5E74${monthNum}\u6708${dayNum}\u65E5` : `${year}\u5E74${monthNum}\u6708${dayNum}\u65E5`;
    }
    case "ROC.M.D": {
      const roc = getRocYear(value);
      return roc ? `${roc}.${mm}.${dd}` : `${year}.${mm}.${dd}`;
    }
    case "ROC_SLASH": {
      const roc = getRocYear(value);
      return roc ? `${roc}/${mm}/${dd}` : `${year}/${mm}/${dd}`;
    }
    case "ROC_FULL": {
      const roc = getRocYear(value);
      return roc ? `\u6C11\u570B${roc === 1 ? "\u5143" : roc}\u5E74${monthNum}\u6708${dayNum}\u65E5` : `${year}\u5E74${monthNum}\u6708${dayNum}\u65E5`;
    }
  }
}
function addDays(value, days) {
  if (!Number.isFinite(days) || days === 0) return value;
  const next = new Date(value.getTime());
  next.setDate(next.getDate() + Math.trunc(days));
  return next;
}
function formatAlphaSerial(value = 1) {
  if (!Number.isFinite(value)) return "A";
  let n = Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.floor(value)));
  let out = "";
  while (n > 0) {
    n -= 1;
    out = String.fromCharCode(65 + n % 26) + out;
    n = Math.floor(n / 26);
  }
  return out;
}
function formatSerialCode(prefix = "NO. ", value = 1, digits = 4, mode = "numeric") {
  if (mode === "alpha") {
    return `${prefix}${formatAlphaSerial(value)}`;
  }
  const num = Math.max(0, Math.floor(value));
  const width = Math.max(1, Math.min(12, Math.floor(digits)));
  return `${prefix}${String(num).padStart(width, "0")}`;
}

// src/utils/fontUtils.ts
var sealFonts = {
  zhTW: {
    kai: '"DFKai-SB", "BiauKai", "Kaiti TC", "TW-Kai", "KaiTi", serif',
    serif: '"STSongti-TC", "Songti TC", "PMingLiU", "Noto Serif TC", serif',
    sans: '"PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif'
  },
  ja: {
    serif: '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif',
    sans: '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif',
    kaisho: '"YuKyokasho", "UD Digi Kyokasho N-R", "HGSeikaishotaiPRO", "Hiragino Mincho ProN", serif',
    maru: '"Hiragino Maru Gothic ProN", "HGMaruGothicMPRO", "Yu Gothic", sans-serif'
  },
  ko: {
    serif: '"AppleMyungjo", "Batang", "Noto Serif KR", serif',
    sans: '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif'
  }
};
var FONT_DEFINITIONS = [
  {
    value: "SimSun",
    family: "SimSun, serif",
    labels: {
      "zh-CN": "\u5B8B\u4F53",
      "zh-TW": "\u5B8B\u9AD4\uFF08\u7C21\u9AD4\uFF09",
      ja: "\u5B8B\u4F53\uFF08\u7C21\u4F53\u5B57\uFF09",
      ko: "\uC1A1\uCCB4 (\uC911\uAD6D\uC5B4)",
      en: "Songti (SC Serif)",
      de: "Songti (Serif, CN)",
      fr: "Songti (S\xE9rif, CN)"
    }
  },
  {
    value: "SimHei",
    family: "SimHei, sans-serif",
    labels: {
      "zh-CN": "\u9ED1\u4F53",
      "zh-TW": "\u9ED1\u9AD4\uFF08\u7C21\u9AD4\uFF09",
      ja: "\u9ED2\u4F53\uFF08\u7C21\u4F53\u5B57\uFF09",
      ko: "\uD751\uCCB4 (\uC911\uAD6D\uC5B4)",
      en: "Heiti (SC Sans)",
      de: "Heiti (Sans, CN)",
      fr: "Heiti (Sans, CN)"
    }
  },
  {
    value: "KaiTi",
    family: "KaiTi, serif",
    labels: {
      "zh-CN": "\u6977\u4F53",
      "zh-TW": "\u6977\u9AD4",
      ja: "\u6977\u66F8\u4F53\uFF08\u4E2D\u56FD\u8A9E\uFF09",
      ko: "\uD574\uC11C\uCCB4 (\uC911\uAD6D\uC5B4)",
      en: "Kaiti (SC Script)",
      de: "Kaiti (Kalligrafie, CN)",
      fr: "Kaiti (Calligraphie, CN)"
    }
  },
  {
    value: "EBAS",
    family: "EBAS, serif",
    labels: {
      "zh-CN": "\u5C0F\u7BC6",
      "zh-TW": "\u5C0F\u7BC6",
      ja: "\u7BC6\u66F8\u4F53",
      ko: "\uC804\uC11C\uCCB4",
      en: "Seal Script (EBAS)",
      de: "Siegelschrift (EBAS)",
      fr: "Sigillaire (EBAS)"
    }
  },
  {
    value: sealFonts.zhTW.kai,
    family: sealFonts.zhTW.kai,
    labels: {
      "zh-CN": "\u7E41\u4F53\u6807\u6977\u4F53",
      "zh-TW": "\u6A19\u6977\u9AD4\uFF08\u7E41\u9AD4\u6B63\u6977\uFF09",
      ja: "\u6A19\u6977\u4F53\uFF08\u7E41\u4F53\u5B57\u6977\u66F8\uFF09",
      ko: "\uD45C\uD574\uC11C\uCCB4 (\uBC88\uCCB4)",
      en: "BiauKai / DFKai-SB (TC Script)",
      de: "BiauKai (Trad. Kalligrafie)",
      fr: "BiauKai (Calligraphie Trad.)"
    }
  },
  {
    value: sealFonts.zhTW.serif,
    family: sealFonts.zhTW.serif,
    labels: {
      "zh-CN": "\u7E41\u4F53\u5B8B\u4F53",
      "zh-TW": "\u5B8B\u9AD4\uFF08\u7E41\u9AD4\uFF09",
      ja: "\u660E\u671D\u4F53\uFF08\u7E41\u4F53\u5B57\uFF09",
      ko: "\uBA85\uC870\uCCB4 (\uBC88\uCCB4)",
      en: "Songti (TC Serif)",
      de: "Songti (Trad. Serif)",
      fr: "Songti (Trad. S\xE9rif)"
    }
  },
  {
    value: sealFonts.zhTW.sans,
    family: sealFonts.zhTW.sans,
    labels: {
      "zh-CN": "\u7E41\u4F53\u9ED1\u4F53",
      "zh-TW": "\u9ED1\u9AD4\uFF08\u7E41\u9AD4\uFF09",
      ja: "\u30B4\u30B7\u30C3\u30AF\uFF08\u7E41\u4F53\u5B57\uFF09",
      ko: "\uACE0\uB515\uCCB4 (\uBC88\uCCB4)",
      en: "PingFang TC (TC Sans)",
      de: "PingFang TC (Trad. Sans)",
      fr: "PingFang TC (Trad. Sans)"
    }
  },
  {
    value: sealFonts.ja.serif,
    family: sealFonts.ja.serif,
    labels: {
      "zh-CN": "\u65E5\u6587\u660E\u671D\u4F53",
      "zh-TW": "\u65E5\u6587\u660E\u671D\u9AD4",
      ja: "\u660E\u671D\u4F53",
      ko: "\uC77C\uBCF8\uC5B4 \uBA85\uC870\uCCB4",
      en: "Mincho (JP Serif)",
      de: "Mincho (JP Serif)",
      fr: "Mincho (JP S\xE9rif)"
    }
  },
  {
    value: sealFonts.ja.sans,
    family: sealFonts.ja.sans,
    labels: {
      "zh-CN": "\u65E5\u6587\u9ED1\u4F53",
      "zh-TW": "\u65E5\u6587\u9ED1\u9AD4",
      ja: "\u30B4\u30B7\u30C3\u30AF\u4F53",
      ko: "\uC77C\uBCF8\uC5B4 \uACE0\uB515\uCCB4",
      en: "Gothic (JP Sans)",
      de: "Gothic (JP Sans)",
      fr: "Gothic (JP Sans)"
    }
  },
  {
    value: sealFonts.ja.kaisho,
    family: sealFonts.ja.kaisho,
    labels: {
      "zh-CN": "\u65E5\u6587\u6977\u4E66\u4F53",
      "zh-TW": "\u65E5\u6587\u6977\u66F8\u9AD4",
      ja: "\u6977\u66F8\u30FB\u6559\u79D1\u66F8\u4F53",
      ko: "\uC77C\uBCF8\uC5B4 \uD574\uC11C\uCCB4",
      en: "Kaisho (JP Brush)",
      de: "Kaisho (JP Kalligrafie)",
      fr: "Kaisho (Calligraphie JP)"
    }
  },
  {
    value: sealFonts.ja.maru,
    family: sealFonts.ja.maru,
    labels: {
      "zh-CN": "\u65E5\u6587\u5706\u4F53\uFF08\u53E4\u5370\u98CE\uFF09",
      "zh-TW": "\u65E5\u6587\u5713\u9AD4\uFF08\u53E4\u5370\u98A8\uFF09",
      ja: "\u4E38\u30B4\u30B7\u30C3\u30AF\u30FB\u53E4\u5370\u98A8",
      ko: "\uC77C\uBCF8\uC5B4 \uB465\uADFC\uACE0\uB515",
      en: "Maru Gothic (JP Rounded)",
      de: "Maru Gothic (JP Rund)",
      fr: "Maru Gothic (Arrondi JP)"
    }
  },
  {
    value: sealFonts.ko.serif,
    family: sealFonts.ko.serif,
    labels: {
      "zh-CN": "\u97E9\u6587\u660E\u671D\u4F53",
      "zh-TW": "\u97D3\u6587\u660E\u671D\u9AD4",
      ja: "\u97D3\u56FD\u8A9E \u660E\u671D\u4F53",
      ko: "\uBA85\uC870\uCCB4",
      en: "Myeongjo (KR Serif)",
      de: "Myeongjo (KR Serif)",
      fr: "Myeongjo (KR S\xE9rif)"
    }
  },
  {
    value: sealFonts.ko.sans,
    family: sealFonts.ko.sans,
    labels: {
      "zh-CN": "\u97E9\u6587\u9ED1\u4F53",
      "zh-TW": "\u97D3\u6587\u9ED1\u9AD4",
      ja: "\u97D3\u56FD\u8A9E \u30B4\u30B7\u30C3\u30AF\u4F53",
      ko: "\uACE0\uB515\uCCB4",
      en: "Gothic (KR Sans)",
      de: "Gothic (KR Sans)",
      fr: "Gothic (KR Sans)"
    }
  },
  {
    value: "Arial",
    family: "Arial, sans-serif",
    labels: {
      "zh-CN": "Arial",
      "zh-TW": "Arial",
      ja: "Arial",
      ko: "Arial",
      en: "Arial (Sans)",
      de: "Arial (Serifenlos)",
      fr: "Arial (Sans s\xE9rif)"
    }
  },
  {
    value: '"Helvetica Neue", Helvetica, Arial, sans-serif',
    family: '"Helvetica Neue", Helvetica, Arial, sans-serif',
    labels: {
      "zh-CN": "Helvetica Neue",
      "zh-TW": "Helvetica Neue",
      ja: "Helvetica Neue",
      ko: "Helvetica Neue",
      en: "Helvetica Neue",
      de: "Helvetica Neue",
      fr: "Helvetica Neue"
    }
  },
  {
    value: 'Georgia, "Times New Roman", serif',
    family: 'Georgia, "Times New Roman", serif',
    labels: {
      "zh-CN": "Georgia (\u886C\u7EBF\u4F53)",
      "zh-TW": "Georgia (\u896F\u7DDA\u9AD4)",
      ja: "Georgia (\u30BB\u30EA\u30D5\u4F53)",
      ko: "Georgia (\uC138\uB9AC\uD504)",
      en: "Georgia (Serif)",
      de: "Georgia (Serif)",
      fr: "Georgia (S\xE9rif)"
    }
  }
];
var PREFERRED_FONT_ORDER = {
  "zh-CN": ["SimSun", "SimHei", "KaiTi", "EBAS", "Arial"],
  "zh-TW": [sealFonts.zhTW.kai, sealFonts.zhTW.serif, sealFonts.zhTW.sans, "EBAS", "KaiTi", "Arial"],
  ja: [sealFonts.ja.serif, sealFonts.ja.kaisho, "EBAS", sealFonts.ja.maru, sealFonts.ja.sans, "Arial"],
  ko: [sealFonts.ko.serif, sealFonts.ko.sans, "EBAS", "Arial"],
  en: ["Arial", '"Helvetica Neue", Helvetica, Arial, sans-serif', 'Georgia, "Times New Roman", serif', "EBAS", "SimSun"],
  de: ["Arial", '"Helvetica Neue", Helvetica, Arial, sans-serif', 'Georgia, "Times New Roman", serif', "EBAS"],
  fr: ["Arial", '"Helvetica Neue", Helvetica, Arial, sans-serif', 'Georgia, "Times New Roman", serif', "EBAS"]
};
var JA_ALLOWED_FONTS = /* @__PURE__ */ new Set([
  sealFonts.ja.serif,
  sealFonts.ja.kaisho,
  sealFonts.ja.maru,
  sealFonts.ja.sans,
  "EBAS",
  "Arial",
  'Georgia, "Times New Roman", serif'
]);
var FONT_OPTIONS = FONT_DEFINITIONS.map((def) => ({
  value: def.value,
  label: def.labels["zh-CN"],
  family: def.family
}));
function resolveCanvasFontFamily(rawFamily) {
  const primary = rawFamily.split(",")[0]?.trim().replace(/^["']|["']$/g, "") ?? "";
  switch (primary) {
    case "SimSun":
      return {
        cssFamily: '"SimSun", "Songti SC", "STSong", "Noto Serif SC", serif',
        usesSealScript: false
      };
    case "SimHei":
      return {
        cssFamily: '"SimHei", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif',
        usesSealScript: false
      };
    case "KaiTi":
      return {
        cssFamily: '"KaiTi", "Kaiti SC", "STKaiti", serif',
        usesSealScript: false
      };
    case "EBAS":
      return {
        cssFamily: '"EBAS", "STSong", serif',
        usesSealScript: true
      };
    default:
      return {
        cssFamily: rawFamily || "sans-serif",
        usesSealScript: /\bEBAS\b/i.test(rawFamily)
      };
  }
}

// src/utils/sealScript.ts
var SEAL_SCRIPT_VARIANT_MAP = {
  // Classic Shuowen orthography / traditional equivalents
  \u85CF: "\u81E7",
  \u8535: "\u81E7",
  \u4F50: "\u5DE6",
  \u592A: "\u5927",
  \u6602: "\u536C",
  \u82B1: "\u83EF",
  \u85E4: "\u6ED5",
  \u97FB: "\u5747",
  \u97F5: "\u5747",
  \u8FA6: "\u8FA8",
  \u529E: "\u8FA8",
  \u5EF3: "\u807D",
  \u5385: "\u807D",
  \u5E81: "\u807D",
  \u6AFB: "\u5B30",
  \u685C: "\u5B30",
  \u7DB2: "\u7F51",
  \u85DD: "\u84FA",
  \u827A: "\u84FA",
  \u8B9A: "\u8D0A",
  \u8CDB: "\u8D0A",
  \u88E1: "\u88CF",
  \u771E: "\u771F",
  \u60B3: "\u5FB7",
  \u6E29: "\u6EAB",
  \u8218: "\u9928",
  \u9986: "\u9928",
  \u5D8B: "\u5CF6",
  \u5D17: "\u5CA1",
  \u5CA9: "\u5DD6",
  \u5CB3: "\u5DBD",
  // Japanese Shinjitai -> Kyujitai & CJK variants
  \u56FD: "\u570B",
  \u5B66: "\u5B78",
  \u4F1A: "\u6703",
  \u6CA2: "\u6FA4",
  \u8FBA: "\u908A",
  \u9089: "\u908A",
  \u5E83: "\u5EE3",
  \u4E07: "\u842C",
  \u5BFF: "\u58FD",
  \u6804: "\u69AE",
  \u9ED2: "\u9ED1",
  \u7ADC: "\u9F8D",
  \u6589: "\u9F4A",
  \u658E: "\u9F4B",
  \u70B9: "\u9EDE",
  \u9244: "\u9435",
  \u4F53: "\u9AD4",
  \u5B9F: "\u5BE6",
  \u5B9D: "\u5BF6",
  \u65E7: "\u820A",
  \u5E30: "\u6B78",
  \u53CC: "\u96D9",
  \u8EE2: "\u8F49",
  \u4F1D: "\u50B3",
  \u56F3: "\u5716",
  \u5186: "\u5713",
  \u56E3: "\u5718",
  \u5727: "\u58D3",
  \u770C: "\u7E23",
  \u7D4C: "\u7D93",
  \u7D75: "\u7E6A",
  \u7D9A: "\u7E8C",
  \u7DCF: "\u7E3D",
  \u58F0: "\u8072",
  \u8074: "\u807D",
  \u533B: "\u91AB",
  \u91C8: "\u91CB",
  \u92AD: "\u9322",
  \u9332: "\u9304",
  \u767A: "\u767C",
  \u95A2: "\u95DC",
  \u6C17: "\u6C23",
  \u6765: "\u4F86",
  \u697D: "\u6A02",
  \u85AC: "\u85E5",
  \u99C5: "\u9A5B",
  \u5F53: "\u7576",
  \u515A: "\u9EE8",
  \u793C: "\u79AE",
  \u53F7: "\u865F",
  \u72EC: "\u7368",
  \u8AAD: "\u8B80",
  \u5FDC: "\u61C9",
  \u9759: "\u975C",
  \u6761: "\u689D",
  \u5909: "\u8B8A",
  \u5869: "\u9E7D",
  \u732E: "\u737B",
  \u7363: "\u7378",
  \u753B: "\u756B",
  \u7573: "\u758A",
  \u5C3D: "\u76E1",
  \u6570: "\u6578",
  \u65AD: "\u65B7",
  \u6A29: "\u6B0A",
  \u89B3: "\u89C0",
  \u899A: "\u89BA",
  \u89A7: "\u89BD",
  \u8A33: "\u8B6F",
  \u8A89: "\u8B7D",
  \u9013: "\u905E",
  \u9045: "\u9072",
  \u8F9E: "\u8FAD",
  \u5F01: "\u8FAF",
  \u968F: "\u96A8",
  \u967A: "\u96AA",
  \u96A0: "\u96B1",
  \u96D1: "\u96DC",
  \u970A: "\u9748",
  \u9854: "\u984F",
  \u9855: "\u986F",
  \u9A13: "\u9A57",
  \u99C6: "\u9A45",
  \u9A12: "\u9A37",
  \u6B6F: "\u9F52",
  \u4E80: "\u9F9C",
  \u6D45: "\u6DFA",
  \u6E80: "\u6EFF",
  \u6E08: "\u6FDF",
  \u6EDD: "\u7027",
  \u702C: "\u7028",
  \u6075: "\u60E0",
  \u7A42: "\u7A57",
  \u7A32: "\u7A3B",
  \u5BDB: "\u5BEC",
  \u5C06: "\u5C07",
  \u5C02: "\u5C08",
  \u5BFE: "\u5C0D",
  \u5C4A: "\u5C46",
  \u5C5E: "\u5C6C",
  // Simplified Chinese -> Traditional equivalents for seal templates & common names
  \u98CE: "\u98A8",
  \u9648: "\u9673",
  \u6E0A: "\u6DF5",
  \u8FDC: "\u9060",
  \u4E66: "\u66F8",
  \u8D4F: "\u8CDE",
  \u95F2: "\u9592",
  \u5706: "\u5713",
  \u9F99: "\u9F8D",
  \u51E4: "\u9CF3",
  \u4E91: "\u96F2",
  \u534E: "\u83EF",
  \u4E1C: "\u6771",
  \u5357: "\u5357",
  \u9A6C: "\u99AC",
  \u5218: "\u5289",
  \u5F20: "\u5F35",
  \u6768: "\u694A",
  \u8D75: "\u8D99",
  \u5B59: "\u5B6B",
  \u5468: "\u5468",
  \u5434: "\u5433",
  \u90D1: "\u912D",
  \u51AF: "\u99AE",
  \u536B: "\u885B",
  \u848B: "\u8523",
  \u6C88: "\u6C88",
  \u97E9: "\u97D3",
  \u6731: "\u6731",
  \u79E6: "\u79E6",
  \u8BB8: "\u8A31",
  \u4F55: "\u4F55",
  \u5415: "\u5442",
  \u65BD: "\u65BD",
  \u5B54: "\u5B54",
  \u66F9: "\u66F9",
  \u4E25: "\u56B4",
  \u91D1: "\u91D1",
  \u9B4F: "\u9B4F",
  \u9676: "\u9676",
  \u59DC: "\u59DC",
  \u621A: "\u621A",
  \u8C22: "\u8B1D",
  \u90B9: "\u9112",
  \u55BB: "\u55BB",
  \u67CF: "\u67CF",
  \u6C34: "\u6C34",
  \u7AA6: "\u7AC7",
  \u7AE0: "\u7AE0",
  \u82CF: "\u8607",
  \u6F58: "\u6F58",
  \u845B: "\u845B",
  \u8303: "\u7BC4",
  \u5F6D: "\u5F6D",
  \u90CE: "\u90CE",
  \u9C81: "\u9B6F",
  \u97E6: "\u97CB",
  \u660C: "\u660C",
  \u82D7: "\u82D7",
  \u65B9: "\u65B9",
  \u4FDE: "\u4FDE",
  \u4EFB: "\u4EFB",
  \u8881: "\u8881",
  \u67F3: "\u67F3",
  \u9C8D: "\u9B91",
  \u53F2: "\u53F2",
  \u5510: "\u5510",
  \u8D39: "\u8CBB",
  \u5EC9: "\u5EC9",
  \u5C91: "\u5C91",
  \u859B: "\u859B",
  \u96F7: "\u96F7",
  \u8D3A: "\u8CC0",
  \u502A: "\u502A",
  \u6C64: "\u6E6F",
  \u6BB7: "\u6BB7",
  \u7F57: "\u7F85",
  \u6BD5: "\u7562",
  \u90DD: "\u90DD",
  \u90AC: "\u9114",
  \u5B89: "\u5B89",
  \u5E38: "\u5E38",
  \u4E8E: "\u4E8E",
  \u65F6: "\u6642",
  \u5085: "\u5085",
  \u76AE: "\u76AE",
  \u9F50: "\u9F4A",
  \u5EB7: "\u5EB7",
  \u4F0D: "\u4F0D",
  \u4F59: "\u4F59",
  \u987E: "\u9867",
  \u5B5F: "\u5B5F",
  \u8427: "\u856D",
  \u5C39: "\u5C39",
  \u59DA: "\u59DA",
  \u90B5: "\u90B5",
  \u6E5B: "\u6E5B",
  \u6C6A: "\u6C6A",
  \u7941: "\u7941",
  \u6BDB: "\u6BDB",
  \u79B9: "\u79B9",
  \u72C4: "\u72C4",
  \u7C73: "\u7C73",
  \u8D1D: "\u8C9D",
  \u660E: "\u660E",
  \u81E7: "\u81E7",
  \u8BA1: "\u8A08",
  \u4F0F: "\u4F0F",
  \u6210: "\u6210",
  \u6234: "\u6234",
  \u8C08: "\u8AC7",
  \u5B8B: "\u5B8B",
  \u8305: "\u8305",
  \u5E9E: "\u9F90",
  \u718A: "\u718A",
  \u7EAA: "\u7D00",
  \u8212: "\u8212",
  \u5C48: "\u5C48",
  \u9879: "\u9805",
  \u795D: "\u795D",
  \u8463: "\u8463",
  \u6881: "\u6881",
  \u675C: "\u675C",
  \u962E: "\u962E",
  \u84DD: "\u85CD",
  \u95F5: "\u9594",
  \u5E2D: "\u5E2D",
  \u5B63: "\u5B63",
  \u9EBB: "\u9EBB",
  \u5F3A: "\u5F37",
  \u8D3E: "\u8CC8",
  \u8DEF: "\u8DEF",
  \u5A04: "\u5A41",
  \u5371: "\u5371",
  \u949F: "\u937E",
  \u5362: "\u76E7",
  \u5E84: "\u838A",
  \u53F6: "\u8449",
  \u9093: "\u9127",
  \u5174: "\u8208",
  \u4E1A: "\u696D",
  \u5382: "\u5EE0",
  \u53F8: "\u53F8",
  \u4E13: "\u5C08",
  \u52A1: "\u52D9",
  \u8D22: "\u8CA1",
  \u8D26: "\u8CEC",
  \u7A0E: "\u7A05",
  \u8BC1: "\u8B49",
  \u7B7E: "\u7C3D",
  \u6838: "\u6838",
  \u5BA1: "\u5BE9",
  \u6279: "\u6279",
  \u51C6: "\u6E96",
  \u9A8C: "\u9A57"
};
function resolveSealScriptText(text) {
  return Array.from(text).map((ch) => SEAL_SCRIPT_VARIANT_MAP[ch] ?? ch).join("");
}
function isSealScriptFont(fontFamily) {
  return fontFamily.toLowerCase().includes("ebas");
}

// src/lib/seal-dimensions.ts
function resolveSealPhysicalMm(config, defaultWidthMm = 42) {
  const aspect = config.width > 0 && config.height > 0 ? config.height / config.width : 1;
  const rawW = config.physicalWidthMm !== void 0 && Number.isFinite(config.physicalWidthMm) && config.physicalWidthMm > 0 ? config.physicalWidthMm : void 0;
  const rawH = config.physicalHeightMm !== void 0 && Number.isFinite(config.physicalHeightMm) && config.physicalHeightMm > 0 ? config.physicalHeightMm : void 0;
  if (rawW && rawH) {
    return { physicalWidthMm: rawW, physicalHeightMm: rawH };
  }
  if (rawW && !rawH) {
    return {
      physicalWidthMm: rawW,
      physicalHeightMm: Number((rawW * aspect).toFixed(2))
    };
  }
  if (!rawW && rawH) {
    return {
      physicalWidthMm: Number((rawH / aspect).toFixed(2)),
      physicalHeightMm: rawH
    };
  }
  return {
    physicalWidthMm: defaultWidthMm,
    physicalHeightMm: Number((defaultWidthMm * aspect).toFixed(2))
  };
}

// src/lib/seal.ts
var RTL_TEXT_RE = /[\u0590-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
function isRtlText(text) {
  return RTL_TEXT_RE.test(text);
}
var BUILTIN_CLEAR_IF_EMPTY = /* @__PURE__ */ new Set(["{approver}", "{department}", "{filename}", "{status}"]);
function replaceStampVariables(text, vars, baseDate, dateFormat, locale, keepEmptyPlaceholders = false) {
  if (!text || !text.includes("{")) return text;
  return text.replace(/\{[^{}]+\}/g, (match) => {
    const offsetMatch = match.match(/^\{date([+-]\d+)\}$/i);
    if (offsetMatch) {
      const offset = Number.parseInt(offsetMatch[1], 10);
      if (!Number.isFinite(offset)) return match;
      return formatSealDate(dateFormat, addDays(baseDate, offset), locale);
    }
    const lower = match.toLowerCase();
    const val = Object.prototype.hasOwnProperty.call(vars, match) ? vars[match] : Object.prototype.hasOwnProperty.call(vars, lower) ? vars[lower] : void 0;
    if (val !== void 0 && val !== "") {
      return val;
    }
    if (!keepEmptyPlaceholders && BUILTIN_CLEAR_IF_EMPTY.has(lower)) {
      return "";
    }
    return match;
  });
}
function resolveSealForStamping(seal, now = /* @__PURE__ */ new Date(), locale = "en", extra = {}) {
  if (seal.type === "imported") {
    return seal;
  }
  const effectiveLocale = resolveSealDateLocale(seal.config, locale);
  const baseDate = extra.forceDate ?? now;
  const shouldAutoUpdate = Boolean(extra.forceDate) || seal.config.autoUpdateDateOnStamp === true || seal.config.autoTodayDate === true || Boolean(seal.config.dateBand) && seal.config.autoTodayDate !== false && Boolean(seal.config.dynamicDateFormat);
  const effectiveDate = shouldAutoUpdate ? addDays(baseDate, seal.config.dateOffsetDays ?? 0) : baseDate;
  const fmt3 = seal.config.dynamicDateFormat ?? (effectiveLocale === "de" ? "DD.MM.YYYY" : effectiveLocale === "fr" ? "DD/MM/YYYY" : effectiveLocale === "ja" ? "R.M.D" : effectiveLocale === "en" ? "MMM DD YYYY" : "YYYY-MM-DD");
  const dateText = formatSealDate(fmt3, effectiveDate, effectiveLocale);
  const cleanFilename = extra.filename ? extra.filename.replace(/\.pdf$/i, "") : "";
  const labelOverridesNormalized = /* @__PURE__ */ new Map();
  if (extra.tableLabelOverrides) {
    for (const [k, v] of Object.entries(extra.tableLabelOverrides)) {
      labelOverridesNormalized.set(k.trim().toLowerCase(), v);
    }
  }
  let derivedStatus = extra.status?.trim() ?? "";
  if (!derivedStatus && extra.customVars) {
    for (const [k, v] of Object.entries(extra.customVars)) {
      const cleanK = k.trim().replace(/^\{|\}$/g, "").toLowerCase();
      if ((cleanK === "status" || cleanK === "action") && v?.trim()) {
        derivedStatus = v.trim();
        break;
      }
    }
  }
  if (!derivedStatus && seal.config.tableRows && seal.config.tableRows.length > 0) {
    for (let idx = 0; idx < seal.config.tableRows.length; idx++) {
      const row = seal.config.tableRows[idx];
      if (!/status|action/i.test(row.label)) continue;
      const labelKey = row.label.trim().toLowerCase();
      const rawVal = extra.tableValueOverrides && idx in extra.tableValueOverrides ? extra.tableValueOverrides[idx] : labelOverridesNormalized.has(labelKey) ? labelOverridesNormalized.get(labelKey) : row.value;
      if (rawVal && rawVal.trim() && !/\{status\}/i.test(rawVal)) {
        derivedStatus = rawVal.trim();
        break;
      }
    }
  }
  const initialSerialCode = !seal.config.code && seal.config.autoIncrementSerial && seal.config.serialPrefix !== void 0 ? formatSerialCode(
    seal.config.serialPrefix,
    seal.config.serialNumber ?? 1,
    seal.config.serialDigits ?? 4,
    seal.config.serialMode ?? "numeric"
  ) : void 0;
  const vars = {
    "{date}": dateText,
    "{filename}": cleanFilename,
    "{approver}": extra.approver?.trim() ?? "",
    "{department}": extra.department?.trim() ?? "",
    "{status}": derivedStatus,
    "{page}": extra.page ? String(extra.page) : "",
    "{total}": extra.totalPages ? String(extra.totalPages) : "",
    ...seal.config.code || initialSerialCode ? { "{serial}": seal.config.code || initialSerialCode } : {}
  };
  if (extra.customVars) {
    for (const [key, val] of Object.entries(extra.customVars)) {
      const normalizedKey = key.trim();
      if (!normalizedKey) continue;
      const wrapped = normalizedKey.startsWith("{") && normalizedKey.endsWith("}") ? normalizedKey : `{${normalizedKey}}`;
      vars[wrapped] = val;
      vars[wrapped.toLowerCase()] = val;
    }
  }
  const keepEmpty = extra.keepEmptyPlaceholders === true;
  const nextConfig = { ...seal.config };
  let changed = false;
  if (initialSerialCode) {
    nextConfig.code = initialSerialCode;
    changed = true;
  }
  const nextMain = replaceStampVariables(nextConfig.mainText, vars, baseDate, fmt3, effectiveLocale, keepEmpty);
  if (nextMain !== void 0 && nextMain !== nextConfig.mainText) {
    nextConfig.mainText = nextMain;
    changed = true;
  }
  const nextSub = replaceStampVariables(nextConfig.subText, vars, baseDate, fmt3, effectiveLocale, keepEmpty);
  if (nextSub !== void 0 && nextSub !== nextConfig.subText) {
    nextConfig.subText = nextSub;
    changed = true;
  }
  const nextInnerRing = replaceStampVariables(nextConfig.innerRingText, vars, baseDate, fmt3, effectiveLocale, keepEmpty);
  if (nextInnerRing !== void 0 && nextInnerRing !== nextConfig.innerRingText) {
    nextConfig.innerRingText = nextInnerRing;
    changed = true;
  }
  const nextCode = replaceStampVariables(nextConfig.code, vars, baseDate, fmt3, effectiveLocale, keepEmpty);
  if (nextCode !== void 0 && nextCode !== nextConfig.code) {
    nextConfig.code = nextCode;
    changed = true;
  }
  const nextDisclaimer = replaceStampVariables(nextConfig.disclaimerText, vars, baseDate, fmt3, effectiveLocale, keepEmpty);
  if (nextDisclaimer !== void 0 && nextDisclaimer !== nextConfig.disclaimerText) {
    nextConfig.disclaimerText = nextDisclaimer;
    changed = true;
  }
  if (nextConfig.tableRows && nextConfig.tableRows.length > 0) {
    let rowsChanged = false;
    const nextRows = nextConfig.tableRows.map((row, idx) => {
      let nextVal = row.value;
      const labelKey = row.label.trim().toLowerCase();
      if (extra.tableValueOverrides && idx in extra.tableValueOverrides) {
        nextVal = extra.tableValueOverrides[idx];
      } else if (labelOverridesNormalized.has(labelKey)) {
        nextVal = labelOverridesNormalized.get(labelKey);
      } else if (shouldAutoUpdate && /datum|date|日付|日期|obsolete|expir/i.test(row.label) && !/\{date/i.test(row.value)) {
        nextVal = dateText;
      }
      const replaced = replaceStampVariables(nextVal, vars, baseDate, fmt3, effectiveLocale, keepEmpty) ?? nextVal;
      if (replaced !== row.value) {
        rowsChanged = true;
        return { ...row, value: replaced };
      }
      return row;
    });
    if (rowsChanged) {
      nextConfig.tableRows = nextRows;
      changed = true;
    }
  }
  const hasDatePlaceholder = Boolean(nextConfig.date && /\{[^{}]+\}/.test(nextConfig.date));
  if (hasDatePlaceholder) {
    const resolvedDate = replaceStampVariables(nextConfig.date, vars, baseDate, fmt3, effectiveLocale, keepEmpty);
    if (resolvedDate !== void 0 && nextConfig.date !== resolvedDate) {
      nextConfig.date = resolvedDate;
      changed = true;
    }
  } else if (shouldAutoUpdate && (Boolean(nextConfig.dateBand) || Boolean(nextConfig.date?.trim()) && parseSealDate(nextConfig.date, fmt3) !== null)) {
    const resolvedDate = applySealDatePrefix(nextConfig.date, dateText, fmt3);
    if (nextConfig.date !== resolvedDate) {
      nextConfig.date = resolvedDate;
      changed = true;
    }
  }
  if (!changed) return seal;
  return { ...seal, config: nextConfig };
}
var graphemeSegmenter = typeof Intl !== "undefined" && typeof Intl.Segmenter === "function" ? new Intl.Segmenter(void 0, { granularity: "grapheme" }) : null;
function splitGraphemes(text) {
  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}
var MM_TO_PT = 72 / 25.4;
function drawSeal(ctx, seal, icon, leftLogoImg) {
  const { config } = seal;
  if (seal.type === "imported") {
    if (icon) ctx.drawImage(icon, 0, 0, config.width, config.height);
    return;
  }
  const center = {
    x: config.width / 2,
    y: config.height / 2
  };
  const isYin = config.carvingStyle === "yin";
  const frameStyle = config.frameStyle ?? "single";
  const minSide = Math.min(config.width, config.height);
  const tiltAngle = config.tiltAngle ?? 0;
  const hasTilt = Number.isFinite(tiltAngle) && tiltAngle !== 0;
  if (hasTilt) {
    const rad = tiltAngle * Math.PI / 180;
    const cosA = Math.abs(Math.cos(rad));
    const sinA = Math.abs(Math.sin(rad));
    const rotatedW = config.width * cosA + config.height * sinA;
    const rotatedH = config.width * sinA + config.height * cosA;
    const shrink = Math.min(
      config.width / Math.max(1, rotatedW),
      config.height / Math.max(1, rotatedH)
    );
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(rad);
    ctx.scale(shrink, shrink);
    ctx.translate(-center.x, -center.y);
  }
  try {
    const minRadius = Math.min(center.x, center.y);
    const outerRingStyle = seal.type === "circle" ? config.outerRingStyle ?? "solid" : "solid";
    const isSpecialBorder = seal.type === "circle" && (outerRingStyle === "scalloped" || outerRingStyle === "serratedBand" || outerRingStyle === "starRing" || outerRingStyle === "octagon" || outerRingStyle === "hexagon" || outerRingStyle === "diamond" || outerRingStyle === "shield");
    const hasBanner = seal.type === "circle" && !isYin && (config.bannerStyle === "horizontal" || config.bannerStyle === "tilted");
    const isBilingualCircle = seal.type === "circle" && !isYin && !hasBanner && Boolean(config.innerRingText?.trim());
    const isBilingualOval = seal.type === "oval" && !isYin && Boolean(config.innerRingText?.trim());
    ctx.save();
    ctx.strokeStyle = config.borderColor;
    ctx.fillStyle = config.borderColor;
    ctx.lineWidth = config.borderWidth;
    if (isYin) {
      drawYinBase(ctx, seal.type, center, config, frameStyle, minSide);
    } else if (config.borderWidth > 0) {
      if (isSpecialBorder) {
        drawSpecialCircleBorder(ctx, center, config, outerRingStyle);
      } else {
        ctx.beginPath();
        switch (seal.type) {
          case "circle":
            drawCircleBorder(ctx, center, config);
            break;
          case "oval":
            drawOvalBorder(ctx, center, config);
            break;
          case "square":
            drawSquareBorder(ctx, center, config);
            break;
          case "rectangle":
            drawRectangleBorder(ctx, center, config);
            break;
          case "triangle":
            drawTriangleBorder(ctx, center, config);
            break;
          case "custom":
            drawCustomBorder(ctx, center, config);
            break;
          default:
            drawCircleBorder(ctx, center, config);
        }
        ctx.stroke();
      }
      if ((seal.type === "square" || seal.type === "rectangle") && !config.organicFrame && (frameStyle === "outerBorder" || frameStyle === "grid")) {
        const innerStroke = Math.max(1.5, config.borderWidth * 0.42);
        const inset = config.borderWidth + Math.max(6, config.borderWidth * 1.1);
        const w = (seal.type === "square" ? minSide : config.width) - inset * 2;
        const h = (seal.type === "square" ? minSide : config.height) - inset * 2;
        if (w > 4 && h > 4) {
          ctx.beginPath();
          ctx.lineWidth = innerStroke;
          ctx.rect(center.x - w / 2, center.y - h / 2, w, h);
          ctx.stroke();
        }
      }
    }
    const isSerratedCircle = seal.type === "circle" && outerRingStyle === "serrated" && config.borderWidth > 0;
    const isYinFoilSerrated = isYin && isSerratedCircle;
    const serratedToothDepth = isSerratedCircle ? Math.max(6, Math.min(14, minRadius * 0.048)) : 0;
    const outerBandInnerRadius = isSerratedCircle ? Math.max(4, minRadius - config.borderWidth * 0.65 - serratedToothDepth - 3) : outerRingStyle === "scalloped" || outerRingStyle === "serratedBand" || outerRingStyle === "starRing" ? Math.max(4, minRadius * 0.77) : outerRingStyle === "octagon" || outerRingStyle === "hexagon" || outerRingStyle === "shield" ? Math.max(4, minRadius * 0.85) : outerRingStyle === "diamond" ? Math.max(4, minRadius * 0.74) : config.doubleOuterRing ? Math.max(4, minRadius - config.borderWidth - Math.max(5, config.borderWidth * 0.9)) : Math.max(4, minRadius - config.borderWidth);
    if (isYinFoilSerrated) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "#000000";
      ctx.fillStyle = "#000000";
    }
    if ((!isYin || isYinFoilSerrated) && !isSpecialBorder && (seal.type === "circle" || seal.type === "oval") && config.doubleOuterRing) {
      const outerGap = Math.max(5, config.borderWidth * 0.9);
      ctx.beginPath();
      ctx.lineWidth = Math.max(1.2, config.borderWidth * 0.45);
      if (seal.type === "oval") {
        const rx2 = Math.max(4, center.x - config.borderWidth - outerGap);
        const ry2 = Math.max(4, center.y - config.borderWidth - outerGap);
        ctx.ellipse(center.x, center.y, rx2, ry2, 0, 0, Math.PI * 2);
      } else {
        const secondRadius = isSerratedCircle ? outerBandInnerRadius : Math.max(4, minRadius - config.borderWidth - outerGap);
        ctx.arc(center.x, center.y, secondRadius, 0, Math.PI * 2);
      }
      ctx.stroke();
    }
    const innerRingRatio = typeof config.innerRingRatio === "number" && Number.isFinite(config.innerRingRatio) ? Math.min(0.78, Math.max(0.46, config.innerRingRatio)) : isBilingualCircle || isBilingualOval ? 0.67 : 0.56;
    const innerRingRadius = minRadius * innerRingRatio;
    if (hasBanner) {
      ctx.restore();
      drawBannerCircleContent(ctx, center, minRadius, outerRingStyle, config, icon);
      return;
    }
    if (isBilingualCircle) {
      ctx.beginPath();
      ctx.lineWidth = Math.max(1.8, config.borderWidth * 0.55);
      ctx.arc(center.x, center.y, innerRingRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      drawBilingualCircleContent(ctx, center, minRadius, outerBandInnerRadius, innerRingRadius, config, icon);
      return;
    }
    if (isBilingualOval) {
      const rxIn = Math.max(8, center.x * innerRingRatio);
      const ryIn = Math.max(8, center.y * innerRingRatio);
      ctx.beginPath();
      ctx.lineWidth = Math.max(1.8, config.borderWidth * 0.55);
      ctx.ellipse(center.x, center.y, rxIn, ryIn, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      drawBilingualOvalContent(ctx, center, rxIn, ryIn, config, icon);
      return;
    }
    if ((!isYin || isYinFoilSerrated) && (seal.type === "circle" || seal.type === "oval") && config.innerRing) {
      ctx.beginPath();
      ctx.lineWidth = Math.max(1, config.borderWidth * 0.65);
      if (seal.type === "oval") {
        const rxIn = Math.max(4, center.x * innerRingRatio);
        const ryIn = Math.max(4, center.y * innerRingRatio);
        ctx.ellipse(center.x, center.y, rxIn, ryIn, 0, 0, Math.PI * 2);
      } else {
        ctx.arc(center.x, center.y, innerRingRadius, 0, Math.PI * 2);
      }
      ctx.stroke();
      if (seal.type === "circle" && config.innerRingStyle === "double") {
        const innerSecondR = Math.max(4, innerRingRadius - Math.max(4.5, config.borderWidth * 0.95));
        ctx.beginPath();
        ctx.lineWidth = Math.max(1, config.borderWidth * 0.35);
        ctx.arc(center.x, center.y, innerSecondR, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if ((!isYin || isYinFoilSerrated) && seal.type === "circle" && config.ringSeparators && config.ringSeparators !== "none") {
      const bandInnerR = config.innerRing ? innerRingRadius : minRadius * 0.62;
      const sepOrbitR = (outerBandInnerRadius + bandInnerR) / 2;
      const bandThickness = Math.max(10, outerBandInnerRadius - bandInnerR);
      const sepSize = Math.max(4.5, Math.min(11, bandThickness * 0.16));
      const sepColor = isYinFoilSerrated ? "#000000" : config.borderColor || config.color;
      for (const side of [-1, 1]) {
        const sepCenter = { x: center.x + side * sepOrbitR, y: center.y };
        if (config.ringSeparators === "stars") {
          drawStar(ctx, sepCenter, sepSize, sepColor);
        } else {
          ctx.save();
          ctx.beginPath();
          ctx.fillStyle = sepColor;
          ctx.arc(sepCenter.x, sepCenter.y, sepSize * 0.55, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
    ctx.restore();
    const curved = seal.type === "circle" || seal.type === "oval";
    if (seal.type === "rectangle" && !isYin && config.tableRows && config.tableRows.length > 0) {
      drawTableStamp(ctx, config);
      return;
    }
    let rectTextCenterXOffset = 0;
    let rectTextMaxWidth = null;
    if (!isYin && seal.type === "rectangle" && config.leftLogo) {
      const padX = config.borderWidth + 10;
      const padY = config.borderWidth + 10;
      const innerW = Math.max(20, config.width - padX * 2);
      const innerH = Math.max(20, config.height - padY * 2);
      const ratio = Math.min(0.42, Math.max(0.14, config.leftLogoWidthRatio ?? 0.26));
      const logoW = Math.round(innerW * ratio);
      const logoGap = 12;
      if (leftLogoImg) {
        drawLeftLogo(ctx, leftLogoImg, { x: padX, y: padY, width: logoW, height: innerH }, config.color, Boolean(config.leftLogoTint));
      }
      const textAreaW = Math.max(20, innerW - logoW - logoGap);
      const textCenterX = padX + logoW + logoGap + textAreaW / 2;
      rectTextCenterXOffset = textCenterX - center.x;
      rectTextMaxWidth = textAreaW;
    }
    const iconVisible = isCenterIconVisible(config, icon);
    const iconCenter = { x: center.x + (config.iconOffsetX ?? 0), y: center.y + (config.iconOffsetY ?? 0) };
    const layers = getTextLayers(config, curved).filter((layer) => layer.content);
    const rows = layers.filter((layer) => layer.style.layout === "line" || layer.style.layout === "grid" || layer.style.layout === "vertical" || layer.style.layout === "column");
    const gapRatio = seal.type === "triangle" ? 0.048 : (seal.type === "circle" || seal.type === "rectangle") && config.dateBand ? 0.12 : 0.02;
    const gap = Math.max(seal.type === "triangle" ? 10 : 4, Math.min(config.width, config.height) * gapRatio);
    const rowHeight = (layer) => {
      if (layer.style.layout === "line" && layer.content.includes("\n")) {
        const lines2 = layer.content.split("\n");
        const lineGap = layer.style.lineSpacing ?? Math.round(layer.style.fontSize * 0.25);
        return lines2.length * layer.style.fontSize + Math.max(0, lines2.length - 1) * lineGap;
      }
      const length = splitGraphemes(layer.content).length;
      const columns = Math.ceil(Math.sqrt(length));
      const vertical = layer.style.layout === "vertical" || layer.style.layout === "column";
      if (layer.style.layout === "column") return length * layer.style.fontSize + (length - 1) * (layer.style.wordSpacing ?? 0);
      const lines = vertical ? columns : layer.style.layout === "grid" ? Math.ceil(length / columns) : 1;
      return lines * layer.style.fontSize + (lines - 1) * ((vertical ? layer.style.wordSpacing : layer.style.lineSpacing) ?? 0);
    };
    if (!isYin && seal.type === "rectangle" && config.signatureLine) {
      drawSignatureBarStamp(ctx, config, layers, rowHeight, center.x + rectTextCenterXOffset, rectTextMaxWidth);
      return;
    }
    const blockHeight = rows.reduce((sum, row) => sum + rowHeight(row) + gap, -gap);
    let cursor = iconVisible ? iconCenter.y + config.centerIconSize / 2 + gap : center.y - blockHeight / 2;
    if (seal.type === "triangle") cursor += config.height * (config.inverted ? -1 : 1) / 6;
    const textColor = isYin ? "#000000" : config.color;
    if (isYin) {
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";
      ctx.globalCompositeOperation = "destination-out";
    }
    if (frameStyle === "grid" && (seal.type === "square" || seal.type === "rectangle") && layers.length > 0) {
      drawClassicalGrid(ctx, seal.type, center, config, layers[0], isYin ? "#000000" : config.borderColor, minSide);
    }
    const isRectDateBand = !isYin && seal.type === "rectangle" && Boolean(config.dateBand) && Boolean(config.dividers) && rows.length >= 2 && !iconVisible;
    let rectBandEdges = null;
    if (isRectDateBand) {
      const innerTop = config.borderWidth;
      const innerH = Math.max(20, config.height - config.borderWidth * 2);
      const weights = rows.map((r) => Math.max(18, rowHeight(r) + 18));
      const totalWeight = weights.reduce((a, b) => a + b, 0);
      rectBandEdges = [innerTop];
      let acc = innerTop;
      for (let i = 0; i < weights.length; i++) {
        acc += innerH * weights[i] / totalWeight;
        rectBandEdges.push(acc);
      }
    }
    let rowIdx = 0;
    for (const layer of layers) {
      const rawContent = layer.content;
      const style = layer.style;
      const content = isSealScriptFont(style.fontFamily) ? resolveSealScriptText(rawContent) : rawContent;
      const layerColor = isYin ? "#000000" : style.color ?? textColor;
      const position = { x: center.x + rectTextCenterXOffset + (style.offsetX ?? 0), y: center.y };
      if (style.layout === "upperArc" || style.layout === "lowerArc") {
        const arcPaddingRad = seal.type === "circle" && config.ringSeparators && config.ringSeparators !== "none" ? 0.17 : 0;
        drawTextOnArc(
          ctx,
          content,
          position,
          getTextRadii(seal.type, config, style),
          style,
          style.layout === "upperArc",
          layerColor,
          arcPaddingRad,
          Math.PI,
          config.outlineText === true
        );
        continue;
      }
      const height = rowHeight(layer);
      const y = rectBandEdges ? (rectBandEdges[rowIdx] + rectBandEdges[rowIdx + 1]) / 2 + style.offsetY : cursor + height / 2 + style.offsetY;
      const rectPadX = seal.type === "rectangle" && style.layout === "line" && !config.dateBand ? Math.max(config.borderWidth * 2 + 16, config.width * 0.055) : config.organicFrame ? Math.max(config.borderWidth * 2 + 14, minSide * 0.14) : config.borderWidth * 1.5 + 6;
      let width = rectTextMaxWidth ?? (seal.type === "square" ? Math.min(config.width, config.height) : config.width) - rectPadX * 2;
      const boxHeight = (seal.type === "square" ? minSide : config.height) - (config.organicFrame ? Math.max(24, minSide * 0.24) : isYin ? Math.max(16, minSide * 0.14) : config.borderWidth * 3 + 16);
      const maxRowHeight = rectBandEdges ? Math.max(12, rectBandEdges[rowIdx + 1] - rectBandEdges[rowIdx] - 12) : Math.max(12, boxHeight);
      const triInnerHeight = Math.max(1, config.height - 2 * config.borderWidth);
      if (seal.type === "triangle") {
        const narrowEdge = config.inverted ? config.height - y - height / 2 : y - height / 2;
        width *= Math.max(0.05, (narrowEdge - config.borderWidth) / triInnerHeight);
      }
      if (seal.type === "circle" && config.innerRing && !config.dateBand && style.layout === "line") {
        const innerClearR = Math.max(
          16,
          innerRingRadius - (config.innerRingStyle === "double" ? 13 : 9)
        );
        const dy = Math.min(innerClearR * 0.85, Math.abs(y - center.y) + height * 0.22);
        const chordW = 2 * Math.sqrt(Math.max(0, innerClearR * innerClearR - dy * dy));
        if (chordW > 20) {
          width = Math.min(width, chordW);
        }
      }
      const circleInscribedRadius = seal.type === "circle" && !config.dateBand && (style.layout === "column" || style.layout === "vertical") ? Math.max(12, minSide / 2 - (isYin ? Math.max(8, minSide * 0.06) : config.borderWidth * 1.5 + 8)) : void 0;
      drawRows(ctx, content, position.x, y, style, layerColor, Math.max(1, width), maxRowHeight, circleInscribedRadius, seal.type === "rectangle" && rectTextMaxWidth === null);
      cursor += height + gap;
      if ((seal.type === "triangle" || (seal.type === "circle" || seal.type === "rectangle") && config.dateBand) && config.dividers && layer !== rows[rows.length - 1]) {
        const divY = rectBandEdges ? rectBandEdges[rowIdx + 1] : cursor - gap / 2;
        const fraction = (divY - config.borderWidth) / triInnerHeight;
        const radius = Math.min(center.x, center.y) - config.borderWidth;
        const halfWidth = seal.type === "circle" ? Math.sqrt(Math.max(0, radius ** 2 - (divY - center.y) ** 2)) : seal.type === "rectangle" ? Math.max(1, center.x - config.borderWidth) : (center.x - config.borderWidth) * (config.inverted ? 1 - fraction : fraction);
        ctx.save();
        ctx.beginPath();
        ctx.strokeStyle = isYin ? "#000000" : config.borderColor;
        ctx.lineWidth = Math.max(1, config.borderWidth / 2);
        ctx.moveTo(center.x - halfWidth, divY);
        ctx.lineTo(center.x + halfWidth, divY);
        ctx.stroke();
        ctx.restore();
      }
      rowIdx++;
    }
    drawCenterEmblem(ctx, config, iconCenter, config.centerIconSize, textColor, icon);
    if ((seal.type === "square" || seal.type === "rectangle") && config.artMotif && config.artMotif !== "none") {
      drawArtMotif(
        ctx,
        seal.type,
        center,
        config,
        config.artMotif,
        isYin ? "#000000" : config.borderColor,
        minSide
      );
    }
    if (isYin) {
      ctx.restore();
    }
  } finally {
    if (hasTilt) {
      ctx.restore();
    }
  }
}
function drawYinBase(ctx, shape, center, config, frameStyle, minSide) {
  const hasOuter = frameStyle === "outerBorder" || frameStyle === "grid";
  const thinOuter = Math.max(2, Math.min(config.borderWidth * 0.62, minSide * 0.026));
  const gap = Math.max(2.4, thinOuter * 1.05);
  if (shape === "circle" || shape === "custom") {
    if (shape === "circle" && config.outerRingStyle === "serrated") {
      ctx.beginPath();
      drawCircleBorder(ctx, center, config);
      ctx.fill();
      return;
    }
    const outerRadius = minSide / 2 - 2;
    if (hasOuter) {
      ctx.beginPath();
      ctx.lineWidth = thinOuter;
      ctx.arc(center.x, center.y, outerRadius - thinOuter / 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(center.x, center.y, Math.max(1, outerRadius - thinOuter - gap), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(center.x, center.y, outerRadius, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (shape === "oval") {
    const rx = config.width / 2 - 2;
    const ry = config.height / 2 - 2;
    if (hasOuter) {
      ctx.beginPath();
      ctx.lineWidth = thinOuter;
      ctx.ellipse(center.x, center.y, rx - thinOuter / 2, ry - thinOuter / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, Math.max(1, rx - thinOuter - gap), Math.max(1, ry - thinOuter - gap), 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (shape === "triangle") {
    ctx.beginPath();
    drawTriangleBorder(ctx, center, config);
    ctx.fill();
    return;
  }
  const edgePad = config.inkBleed ? Math.max(2, Math.ceil(Math.max(1.2, minSide * 8e-3) * 2) + 2) : 2;
  const boxW = (shape === "square" ? minSide : config.width) - edgePad * 2;
  const boxH = (shape === "square" ? minSide : config.height) - edgePad * 2;
  if (config.organicFrame) {
    ctx.beginPath();
    traceOrganicStonePath(ctx, center.x, center.y, boxW, boxH, shape === "square");
    ctx.fill();
    return;
  }
  if (hasOuter) {
    ctx.lineWidth = thinOuter;
    ctx.strokeRect(
      center.x - boxW / 2 + thinOuter / 2,
      center.y - boxH / 2 + thinOuter / 2,
      boxW - thinOuter,
      boxH - thinOuter
    );
    const innerInset = thinOuter + gap;
    ctx.fillRect(
      center.x - boxW / 2 + innerInset,
      center.y - boxH / 2 + innerInset,
      Math.max(1, boxW - innerInset * 2),
      Math.max(1, boxH - innerInset * 2)
    );
  } else {
    ctx.fillRect(center.x - boxW / 2, center.y - boxH / 2, boxW, boxH);
  }
}
function drawClassicalGrid(ctx, shape, center, config, layer, strokeColor, minSide) {
  const len = splitGraphemes(layer.content).length;
  if (len <= 1) return;
  const layout = layer.style.layout ?? "line";
  const rows = layout === "column" ? len : layout === "vertical" ? Math.ceil(Math.sqrt(len)) : layout === "grid" ? Math.ceil(len / Math.ceil(Math.sqrt(len))) : 1;
  const cols = layout === "column" ? 1 : layout === "vertical" ? Math.ceil(len / rows) : layout === "grid" ? Math.ceil(Math.sqrt(len)) : len;
  if (cols <= 1 && rows <= 1) return;
  let inset;
  if (config.carvingStyle === "yin") {
    const edgePad = config.inkBleed ? Math.max(2, Math.ceil(Math.max(1.2, minSide * 8e-3) * 2) + 2) : 2;
    const hasOuter = config.frameStyle === "outerBorder" || config.frameStyle === "grid";
    const thinOuter = Math.max(1.5, config.borderWidth * 0.62);
    const gap = Math.max(2, config.borderWidth * 0.65);
    inset = hasOuter ? edgePad + thinOuter + gap : edgePad;
  } else {
    inset = config.borderWidth + Math.max(3, config.borderWidth * 0.6);
  }
  const w = (shape === "square" ? minSide : config.width) - inset * 2;
  const h = (shape === "square" ? minSide : config.height) - inset * 2;
  const left = center.x - w / 2;
  const top = center.y - h / 2;
  ctx.save();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(1.5, minSide * 0.012);
  for (let c = 1; c < cols; c++) {
    const x = left + w * c / cols;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, top + h);
    ctx.stroke();
  }
  if (rows === 2 && cols === 2) {
    const y = top + h / 2;
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(left + w, y);
    ctx.stroke();
  }
  ctx.restore();
}
function drawSpecialCircleBorder(ctx, center, config, style) {
  const minR = Math.min(config.width, config.height) / 2;
  const side = minR * 2;
  const bw = config.borderWidth;
  if (style === "scalloped") {
    const lobes = Math.max(12, Math.min(48, Math.round(config.outerRingTeeth ?? 24)));
    const outerR2 = minR - 1;
    const amp = minR * 0.045;
    const baseR = outerR2 - amp;
    const bandW = Math.max(minR * 0.14, Math.min(minR * 0.21, bw * 1.9 + minR * 0.08));
    const innerR2 = Math.max(8, outerR2 - bandW);
    const steps = lobes * 12;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const angle = i / steps * Math.PI * 2;
      const r = baseR + amp * Math.cos(lobes * angle);
      const x = center.x + r * Math.cos(angle);
      const y = center.y + r * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.moveTo(center.x + innerR2, center.y);
    ctx.arc(center.x, center.y, innerR2, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
    const thinR = Math.max(8, innerR2 - Math.max(5, side * 0.018));
    ctx.beginPath();
    ctx.lineWidth = Math.max(2, bw * 0.35);
    ctx.arc(center.x, center.y, thinR, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  if (style === "serratedBand") {
    const teeth = Math.max(18, Math.min(72, Math.round(config.outerRingTeeth ?? 36)));
    const outerR2 = minR - 1;
    const valleyR = outerR2 * (1 - 0.048);
    const bandW = Math.max(minR * 0.15, Math.min(minR * 0.22, bw * 1.9 + minR * 0.09));
    const innerR2 = Math.max(8, outerR2 - bandW);
    const totalPts = teeth * 2;
    ctx.beginPath();
    for (let i = 0; i < totalPts; i++) {
      const angle = i / totalPts * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? outerR2 : valleyR;
      const x = center.x + r * Math.cos(angle);
      const y = center.y + r * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.moveTo(center.x + innerR2, center.y);
    ctx.arc(center.x, center.y, innerR2, 0, Math.PI * 2, true);
    ctx.fill("evenodd");
    const thinR = Math.max(8, innerR2 - Math.max(5, side * 0.018));
    ctx.beginPath();
    ctx.lineWidth = Math.max(2, bw * 0.35);
    ctx.arc(center.x, center.y, thinR, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  if (style === "starRing") {
    const outerW = Math.max(3, bw * 0.72);
    const outerR2 = minR - outerW / 2 - 1;
    ctx.beginPath();
    ctx.lineWidth = outerW;
    ctx.arc(center.x, center.y, outerR2, 0, Math.PI * 2);
    ctx.stroke();
    const secondR = Math.max(8, outerR2 - outerW - 3);
    ctx.beginPath();
    ctx.lineWidth = Math.max(1.5, outerW * 0.35);
    ctx.arc(center.x, center.y, secondR, 0, Math.PI * 2);
    ctx.stroke();
    const starCount = Math.max(10, Math.min(36, Math.round(config.outerRingTeeth ?? 18)));
    const starOrbitR = minR * 0.85;
    const starR = Math.max(4, Math.min(minR * 0.052, Math.PI * starOrbitR / starCount * 0.56));
    for (let i = 0; i < starCount; i++) {
      const angle = i / starCount * Math.PI * 2 - Math.PI / 2;
      const sx = center.x + starOrbitR * Math.cos(angle);
      const sy = center.y + starOrbitR * Math.sin(angle);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(angle + Math.PI / 2);
      drawStar(ctx, { x: 0, y: 0 }, starR, config.borderColor || config.color);
      ctx.restore();
    }
    const innerR2 = minR * 0.75;
    ctx.beginPath();
    ctx.lineWidth = Math.max(2.2, outerW * 0.45);
    ctx.arc(center.x, center.y, innerR2, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  if (style === "diamond") {
    const drawDiamond = (r, lineWidth) => {
      ctx.beginPath();
      ctx.lineWidth = lineWidth;
      ctx.moveTo(center.x, center.y - r);
      ctx.lineTo(center.x + r, center.y);
      ctx.lineTo(center.x, center.y + r);
      ctx.lineTo(center.x - r, center.y);
      ctx.closePath();
      ctx.stroke();
    };
    const outerR2 = Math.max(10, minR - bw / 2 - 2);
    drawDiamond(outerR2, bw);
    drawDiamond(Math.max(8, outerR2 - bw - Math.max(6, bw * 0.65)), Math.max(1.8, bw * 0.4));
    return;
  }
  if (style === "shield") {
    const sampleQuad = (x0, y0, cpx, cpy, x1, y1, steps = 12) => {
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        ctx.lineTo(mt * mt * x0 + 2 * mt * t * cpx + t * t * x1, mt * mt * y0 + 2 * mt * t * cpy + t * t * y1);
      }
    };
    const sampleCubic = (x0, y0, cp1x, cp1y, cp2x, cp2y, x1, y1, steps = 16) => {
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        ctx.lineTo(
          mt * mt * mt * x0 + 3 * mt * mt * t * cp1x + 3 * mt * t * t * cp2x + t * t * t * x1,
          mt * mt * mt * y0 + 3 * mt * mt * t * cp1y + 3 * mt * t * t * cp2y + t * t * t * y1
        );
      }
    };
    const drawShield = (pad, lineWidth) => {
      const left = center.x - minR + pad;
      const top = center.y - minR + pad;
      const w = Math.max(20, (minR - pad) * 2);
      const h = w;
      const midX = left + w / 2;
      ctx.beginPath();
      ctx.lineWidth = lineWidth;
      ctx.moveTo(midX, top);
      sampleQuad(midX, top, midX + w * 0.28, top + h * 0.02, left + w * 0.94, top + h * 0.14);
      ctx.lineTo(left + w * 0.94, top + h * 0.48);
      sampleCubic(
        left + w * 0.94,
        top + h * 0.48,
        left + w * 0.94,
        top + h * 0.78,
        midX + w * 0.22,
        top + h * 0.92,
        midX,
        top + h
      );
      sampleCubic(
        midX,
        top + h,
        midX - w * 0.22,
        top + h * 0.92,
        left + w * 0.06,
        top + h * 0.78,
        left + w * 0.06,
        top + h * 0.48
      );
      ctx.lineTo(left + w * 0.06, top + h * 0.14);
      sampleQuad(left + w * 0.06, top + h * 0.14, midX - w * 0.28, top + h * 0.02, midX, top);
      ctx.closePath();
      ctx.stroke();
    };
    drawShield(bw / 2 + 2, bw);
    drawShield(bw + Math.max(7, bw * 0.65), Math.max(1.8, bw * 0.4));
    return;
  }
  const sides = style === "hexagon" ? 6 : 8;
  const startOffset = style === "hexagon" ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / sides;
  const drawPolygon = (radius, lineWidth) => {
    ctx.beginPath();
    ctx.lineWidth = lineWidth;
    for (let i = 0; i < sides; i++) {
      const a = startOffset + i / sides * Math.PI * 2;
      const x = center.x + radius * Math.cos(a);
      const y = center.y + radius * Math.sin(a);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  };
  const outerR = Math.max(10, minR - bw / 2 - 1);
  drawPolygon(outerR, bw);
  const innerR = Math.max(8, outerR - bw - Math.max(4, bw * 0.45));
  drawPolygon(innerR, Math.max(1.8, bw * 0.4));
}
function drawBilingualCircleContent(ctx, center, minRadius, outerBandInnerRadius, innerRingRadius, config, icon) {
  const color = config.color;
  const hasCode = Boolean(config.code?.trim());
  const hasSub = Boolean(config.subText?.trim());
  const outline = config.outlineText === true;
  if (config.mainText?.trim()) {
    const mainStyle = config.mainTextConfig;
    const midBandR = (outerBandInnerRadius + innerRingRadius) / 2;
    const rOuter = Math.max(
      innerRingRadius + 8,
      Math.min(outerBandInnerRadius - 6, midBandR - ((mainStyle.inset ?? 8) - 8) * 0.5)
    );
    const content = isSealScriptFont(mainStyle.fontFamily) ? resolveSealScriptText(config.mainText) : config.mainText;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (mainStyle.offsetX ?? 0), y: center.y },
      { x: rOuter, y: rOuter },
      mainStyle,
      true,
      mainStyle.color ?? color,
      0,
      hasCode ? Math.PI * 1.32 : Math.PI * 1.66,
      outline
    );
  }
  if (config.innerRingText?.trim()) {
    const innerStyle = config.innerRingTextConfig ?? {
      fontFamily: "SimSun",
      fontSize: 28,
      layout: "upperArc",
      offsetY: 0,
      wordSpacing: 3
    };
    const rInner = Math.max(
      minRadius * 0.24,
      innerRingRadius - Math.max(18, innerStyle.fontSize * 0.8) - ((innerStyle.inset ?? 8) - 8) * 0.5
    );
    const content = isSealScriptFont(innerStyle.fontFamily) ? resolveSealScriptText(config.innerRingText) : config.innerRingText;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (innerStyle.offsetX ?? 0), y: center.y },
      { x: rInner, y: rInner },
      innerStyle,
      true,
      innerStyle.color ?? color,
      0,
      hasSub ? Math.PI * 1.18 : Math.PI * 1.42,
      outline
    );
  }
  const iconCenter = {
    x: center.x + (config.iconOffsetX ?? 0),
    y: center.y + (hasSub ? -minRadius * 0.04 : 0) + (config.iconOffsetY ?? 0)
  };
  drawCenterEmblem(ctx, config, iconCenter, config.centerIconSize, color, icon);
  if (hasSub) {
    const subStyle = config.subTextConfig;
    const subY = center.y + innerRingRadius * 0.48 + (subStyle.offsetY ?? 0);
    const maxW = innerRingRadius * 1.38;
    const content = isSealScriptFont(subStyle.fontFamily) ? resolveSealScriptText(config.subText) : config.subText;
    drawRows(
      ctx,
      content,
      center.x + (subStyle.offsetX ?? 0),
      subY,
      { ...subStyle, layout: "line" },
      subStyle.color ?? color,
      maxW,
      innerRingRadius * 0.42
    );
  }
  if (hasCode) {
    const codeStyle = config.codeConfig ?? {
      fontFamily: "Arial",
      fontSize: 18,
      layout: "lowerArc",
      offsetY: 0
    };
    const rCode = (outerBandInnerRadius + innerRingRadius) / 2;
    drawTextOnArc(
      ctx,
      config.code,
      { x: center.x + (codeStyle.offsetX ?? 0), y: center.y },
      { x: rCode, y: rCode },
      codeStyle,
      false,
      codeStyle.color ?? color,
      0,
      Math.PI * 0.65,
      outline
    );
  }
}
function drawBilingualOvalContent(ctx, center, rxIn, ryIn, config, icon) {
  const color = config.color;
  const hasCode = Boolean(config.code?.trim());
  const hasSub = Boolean(config.subText?.trim());
  const outline = config.outlineText === true;
  const rxOuter = (center.x - config.borderWidth + rxIn) / 2;
  const ryOuter = (center.y - config.borderWidth + ryIn) / 2;
  if (config.mainText?.trim()) {
    const mainStyle = config.mainTextConfig;
    const content = isSealScriptFont(mainStyle.fontFamily) ? resolveSealScriptText(config.mainText) : config.mainText;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (mainStyle.offsetX ?? 0), y: center.y },
      { x: rxOuter, y: ryOuter },
      mainStyle,
      true,
      mainStyle.color ?? color,
      0,
      hasCode ? Math.PI * 1.15 : Math.PI * 1.38,
      outline
    );
  }
  if (config.innerRingText?.trim()) {
    const innerStyle = config.innerRingTextConfig ?? {
      fontFamily: "SimSun",
      fontSize: 22,
      layout: "upperArc",
      offsetY: 0,
      wordSpacing: 2
    };
    const rxi = Math.max(16, rxIn - Math.max(14, innerStyle.fontSize * 0.72));
    const ryi = Math.max(16, ryIn - Math.max(14, innerStyle.fontSize * 0.72));
    const content = isSealScriptFont(innerStyle.fontFamily) ? resolveSealScriptText(config.innerRingText) : config.innerRingText;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (innerStyle.offsetX ?? 0), y: center.y },
      { x: rxi, y: ryi },
      innerStyle,
      true,
      innerStyle.color ?? color,
      0,
      Math.PI * 1.1,
      outline
    );
  }
  const iconCenter = {
    x: center.x + (config.iconOffsetX ?? 0),
    y: center.y + (hasSub ? -ryIn * 0.08 : 0) + (config.iconOffsetY ?? 0)
  };
  drawCenterEmblem(ctx, config, iconCenter, config.centerIconSize, color, icon);
  if (hasSub) {
    const subStyle = config.subTextConfig;
    const subY = center.y + ryIn * 0.48 + (subStyle.offsetY ?? 0);
    const content = isSealScriptFont(subStyle.fontFamily) ? resolveSealScriptText(config.subText) : config.subText;
    drawRows(
      ctx,
      content,
      center.x + (subStyle.offsetX ?? 0),
      subY,
      { ...subStyle, layout: "line" },
      subStyle.color ?? color,
      rxIn * 1.4,
      ryIn * 0.44
    );
  }
  if (hasCode) {
    const codeStyle = config.codeConfig ?? {
      fontFamily: "Arial",
      fontSize: 16,
      layout: "lowerArc",
      offsetY: 0
    };
    drawTextOnArc(
      ctx,
      config.code,
      { x: center.x + (codeStyle.offsetX ?? 0), y: center.y },
      { x: rxOuter, y: ryOuter },
      codeStyle,
      false,
      codeStyle.color ?? color,
      0,
      Math.PI * 0.72,
      outline
    );
  }
}
function drawBannerCircleContent(ctx, center, minRadius, outerRingStyle, config, icon) {
  const side = minRadius * 2;
  const color = config.color;
  const borderColor = config.borderColor || color;
  const outline = config.outlineText === true;
  const isWideDecorative = outerRingStyle === "scalloped" || outerRingStyle === "serratedBand" || outerRingStyle === "starRing";
  const isPolygonFrame = outerRingStyle === "diamond" || outerRingStyle === "shield";
  const innerCircleR = isWideDecorative ? minRadius * 0.5 : minRadius * 0.72;
  const arcR = isWideDecorative ? minRadius * 0.63 : outerRingStyle === "shield" ? minRadius * 0.67 : isPolygonFrame ? minRadius * 0.56 : minRadius * 0.83;
  const angleDeg = typeof config.bannerAngle === "number" && Number.isFinite(config.bannerAngle) ? Math.max(-35, Math.min(35, config.bannerAngle)) : config.bannerStyle === "tilted" ? -14 : 0;
  const tiltRad = angleDeg * Math.PI / 180;
  const bannerVariant = config.bannerVariant ?? "doubleLine";
  const bannerH = side * 0.23;
  const bannerW = side * 0.95;
  const bannerLineW = Math.max(3, Math.min(6, config.borderWidth * 0.55));
  if (!isPolygonFrame) {
    ctx.save();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = Math.max(2, config.borderWidth * 0.42);
    ctx.beginPath();
    ctx.arc(center.x, center.y, innerCircleR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  if (tiltRad !== 0) {
    ctx.translate(center.x, center.y);
    ctx.rotate(tiltRad);
    ctx.translate(-center.x, -center.y);
  }
  if (config.mainText?.trim()) {
    const mainStyle = config.mainTextConfig;
    const content = isSealScriptFont(mainStyle.fontFamily) ? resolveSealScriptText(config.mainText) : config.mainText;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (mainStyle.offsetX ?? 0), y: center.y },
      { x: arcR, y: arcR },
      mainStyle,
      true,
      mainStyle.color ?? color,
      0,
      isPolygonFrame ? Math.PI * 0.52 : Math.PI * 0.72,
      outline
    );
  }
  if (config.code?.trim()) {
    const codeStyle = config.codeConfig ?? {
      fontFamily: "Arial",
      fontSize: 22,
      layout: "lowerArc",
      offsetY: 0
    };
    const content = isSealScriptFont(codeStyle.fontFamily) ? resolveSealScriptText(config.code) : config.code;
    drawTextOnArc(
      ctx,
      content,
      { x: center.x + (codeStyle.offsetX ?? 0), y: center.y },
      { x: arcR, y: arcR },
      codeStyle,
      false,
      codeStyle.color ?? color,
      0,
      isPolygonFrame ? Math.PI * 0.52 : Math.PI * 0.72,
      outline
    );
  }
  if (isCenterIconVisible(config, icon)) {
    const emblemSize = Math.min(config.centerIconSize || 42, side * 0.13);
    const topPos = { x: center.x, y: center.y - bannerH * 0.78 };
    drawCenterEmblem(ctx, config, topPos, emblemSize, color, icon);
    const starR = Math.max(5, side * 0.024);
    const starY = center.y + bannerH * 0.78;
    const starStep = starR * 2.7;
    for (const dx of [-starStep, 0, starStep]) {
      drawStar(ctx, { x: center.x + dx, y: starY }, starR, color);
    }
  }
  ctx.restore();
  ctx.save();
  ctx.translate(center.x, center.y);
  if (tiltRad !== 0) ctx.rotate(tiltRad);
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "#000000";
  ctx.fillRect(-side * 0.56, -bannerH / 2, side * 1.12, bannerH);
  ctx.restore();
  ctx.save();
  ctx.translate(center.x, center.y);
  if (tiltRad !== 0) ctx.rotate(tiltRad);
  if (bannerVariant === "solidFill") {
    const ruleW = Math.max(2.2, bannerLineW * 0.58);
    const stripGap = Math.max(3, ruleW * 1.25);
    const stripH = Math.max(18, bannerH - (ruleW + stripGap) * 2);
    ctx.fillStyle = borderColor;
    ctx.fillRect(-bannerW / 2, -bannerH / 2, bannerW, ruleW);
    ctx.fillRect(-bannerW / 2, bannerH / 2 - ruleW, bannerW, ruleW);
    ctx.fillRect(-bannerW / 2, -stripH / 2, bannerW, stripH);
    if (config.subText?.trim()) {
      const subStyle = config.subTextConfig;
      const content = isSealScriptFont(subStyle.fontFamily) ? resolveSealScriptText(config.subText) : config.subText;
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      drawRows(
        ctx,
        content,
        subStyle.offsetX ?? 0,
        subStyle.offsetY ?? 0,
        { ...subStyle, layout: "line", bold: subStyle.bold ?? true },
        "#000000",
        bannerW * 0.88,
        stripH * 0.78
      );
      ctx.restore();
    }
  } else {
    if (bannerVariant === "doubleLine") {
      ctx.fillStyle = borderColor;
      ctx.fillRect(-bannerW / 2, -bannerH / 2, bannerW, bannerLineW);
      ctx.fillRect(-bannerW / 2, bannerH / 2 - bannerLineW, bannerW, bannerLineW);
    }
    if (config.subText?.trim()) {
      const subStyle = config.subTextConfig;
      const content = isSealScriptFont(subStyle.fontFamily) ? resolveSealScriptText(config.subText) : config.subText;
      drawRows(
        ctx,
        content,
        subStyle.offsetX ?? 0,
        subStyle.offsetY ?? 0,
        { ...subStyle, layout: "line", bold: subStyle.bold ?? true },
        subStyle.color ?? color,
        bannerW * 0.88,
        bannerH * 0.72
      );
    }
  }
  ctx.restore();
}
function drawCircleBorder(ctx, center, config) {
  const minR = Math.min(config.width, config.height) / 2;
  if (config.outerRingStyle === "serrated") {
    const teeth = Math.max(36, Math.min(120, Math.round(config.outerRingTeeth ?? 72)));
    const outerR = Math.max(8, minR - config.borderWidth * 0.65);
    const toothDepth = Math.max(6, Math.min(14, minR * 0.048));
    const valleyR = Math.max(4, outerR - toothDepth);
    const totalPoints = teeth * 2;
    for (let i = 0; i < totalPoints; i++) {
      const angle = i * Math.PI * 2 / totalPoints - Math.PI / 2;
      const r = i % 2 === 0 ? outerR : valleyR;
      const x = center.x + Math.cos(angle) * r;
      const y = center.y + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    return;
  }
  const radius = minR - config.borderWidth;
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
}
function drawOvalBorder(ctx, center, config) {
  const radiusX = config.width / 2 - config.borderWidth;
  const radiusY = config.height / 2 - config.borderWidth;
  ctx.ellipse(center.x, center.y, radiusX, radiusY, 0, 0, Math.PI * 2);
}
function drawSquareBorder(ctx, center, config) {
  const size = Math.min(config.width, config.height) - config.borderWidth * 2;
  if (config.organicFrame) {
    traceOrganicStonePath(ctx, center.x, center.y, size, size, true);
    return;
  }
  const x = center.x - size / 2;
  const y = center.y - size / 2;
  ctx.rect(x, y, size, size);
}
function drawRectangleBorder(ctx, center, config) {
  const width = config.width - config.borderWidth * 2;
  const height = config.height - config.borderWidth * 2;
  if (config.organicFrame) {
    traceOrganicStonePath(ctx, center.x, center.y, width, height, false);
    return;
  }
  const x = center.x - width / 2;
  const y = center.y - height / 2;
  ctx.rect(x, y, width, height);
}
function traceOrganicStonePath(ctx, cx, cy, w, h, isSquare) {
  const rx = w / 2;
  const ry = h / 2;
  const steps = 96;
  const p = isSquare ? 4.2 : 3.4;
  for (let i = 0; i < steps; i++) {
    const theta = i / steps * Math.PI * 2;
    const ct = Math.cos(theta);
    const st = Math.sin(theta);
    const base = Math.pow(Math.pow(Math.abs(ct), p) + Math.pow(Math.abs(st), p), -1 / p);
    const wobble = 1 + 0.022 * Math.sin(theta * 3 + 0.5) + 0.016 * Math.cos(theta * 5 - 0.8) + 0.011 * Math.sin(theta * 9 + 1.4) + 7e-3 * Math.cos(theta * 13);
    const x = cx + rx * base * ct * wobble * 0.96;
    const y = cy + ry * base * st * wobble * 0.96;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
function traceQuadCurvePolyline(ctx, x0, y0, cx, cy, x1, y1, segments = 14, moveFirst = true) {
  if (moveFirst) ctx.moveTo(x0, y0);
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const mt = 1 - t;
    const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
    const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
    ctx.lineTo(px, py);
  }
}
function traceCubicCurvePolyline(ctx, x0, y0, c1x, c1y, c2x, c2y, x1, y1, segments = 16, moveFirst = true) {
  if (moveFirst) ctx.moveTo(x0, y0);
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const mt = 1 - t;
    const px = mt * mt * mt * x0 + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x1;
    const py = mt * mt * mt * y0 + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y1;
    ctx.lineTo(px, py);
  }
}
function drawArtMotif(ctx, shape, center, config, motif, color, minSide) {
  const pad = config.carvingStyle === "yin" ? 4 : Math.max(4, config.borderWidth);
  const w = (shape === "square" ? minSide : config.width) - pad * 2;
  const h = (shape === "square" ? minSide : config.height) - pad * 2;
  const left = center.x - w / 2;
  const top = center.y - h / 2;
  const right = left + w;
  const bottom = top + h;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (motif === "bamboo") {
    const ox = left + w * 0.15;
    const oy = top + h * 0.17;
    ctx.lineWidth = Math.max(2, minSide * 0.016);
    ctx.beginPath();
    traceQuadCurvePolyline(ctx, ox, oy + h * 0.19, ox + w * 0.09, oy + h * 0.06, ox + w * 0.28, oy - h * 0.01);
    ctx.stroke();
    const leaves = [
      [0.24, 0.14, -0.58, 0.17],
      [0.26, 0.14, 0.06, 0.19],
      [0.24, 0.16, 0.68, 0.16],
      [0.16, 0.25, -0.85, 0.14],
      [0.17, 0.26, 0.95, 0.13]
    ];
    for (const [rx, ry, ang, lenRatio] of leaves) {
      const lx = left + w * rx;
      const ly = top + h * ry;
      const len = minSide * lenRatio;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.beginPath();
      traceQuadCurvePolyline(ctx, 0, 0, len * 0.42, -len * 0.22, len, 0, 10, true);
      traceQuadCurvePolyline(ctx, len, 0, len * 0.42, len * 0.16, 0, 0, 10, false);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (motif === "plum") {
    const bx = right - w * 0.18;
    const by = bottom - h * 0.16;
    ctx.lineWidth = Math.max(1.8, minSide * 0.014);
    ctx.beginPath();
    traceQuadCurvePolyline(ctx, bx + w * 0.04, by + h * 0.05, bx - w * 0.04, by - h * 0.04, bx - w * 0.17, by - h * 0.18);
    ctx.stroke();
    ctx.beginPath();
    traceQuadCurvePolyline(ctx, bx - w * 0.04, by - h * 0.04, bx - w * 0.12, by - h * 0.03, bx - w * 0.19, by - h * 0.06);
    ctx.stroke();
    const blossoms = [
      [0, -h * 0.01, minSide * 0.052],
      [-w * 0.12, -h * 0.13, minSide * 0.04],
      [-w * 0.18, -h * 0.06, minSide * 0.028]
    ];
    for (const [dx, dy, r] of blossoms) {
      const fx = bx + dx;
      const fy = by + dy;
      for (let p = 0; p < 5; p++) {
        const a = p * Math.PI * 2 / 5 - Math.PI / 2;
        const px = fx + Math.cos(a) * r * 0.72;
        const py = fy + Math.sin(a) * r * 0.72;
        ctx.beginPath();
        ctx.arc(px, py, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (motif === "cloud") {
    const y = bottom - h * 0.105;
    const cw = Math.min(w * 0.62, minSide * 0.68);
    const ch = Math.max(10, minSide * 0.055);
    ctx.lineWidth = Math.max(2.2, minSide * 0.018);
    ctx.beginPath();
    traceCubicCurvePolyline(
      ctx,
      center.x - cw * 0.5,
      y,
      center.x - cw * 0.36,
      y - ch * 1.15,
      center.x - cw * 0.18,
      y + ch * 0.45,
      center.x,
      y - ch * 0.55,
      14,
      true
    );
    traceCubicCurvePolyline(
      ctx,
      center.x,
      y - ch * 0.55,
      center.x + cw * 0.18,
      y - ch * 1.3,
      center.x + cw * 0.36,
      y + ch * 0.5,
      center.x + cw * 0.5,
      y - ch * 0.08,
      14,
      false
    );
    ctx.stroke();
    const curlR = Math.max(4, ch * 0.46);
    ctx.beginPath();
    ctx.arc(center.x - cw * 0.42, y - curlR * 0.35, curlR, Math.PI * 0.35, Math.PI * 1.85, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(center.x + cw * 0.42, y - curlR * 0.45, curlR, -Math.PI * 0.85, Math.PI * 0.65, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(center.x, y - ch * 0.72, curlR * 1.05, Math.PI * 1.08, Math.PI * 1.92, false);
    ctx.stroke();
  } else if (motif === "wave") {
    const y = bottom - h * 0.105;
    const count = 4;
    const step = w * 0.68 / count;
    const startX = center.x - step * count / 2;
    ctx.lineWidth = Math.max(2.2, minSide * 0.018);
    for (let i = 0; i < count - 1; i++) {
      const cx = startX + (i + 1) * step;
      ctx.beginPath();
      ctx.arc(cx, y - step * 0.08, step * 0.44, Math.PI * 1.12, Math.PI * 1.88, false);
      ctx.stroke();
    }
    for (let i = 0; i < count; i++) {
      const cx = startX + (i + 0.5) * step;
      ctx.beginPath();
      ctx.arc(cx, y + step * 0.22, step * 0.48, Math.PI * 1.05, Math.PI * 1.95, false);
      ctx.stroke();
    }
  }
  ctx.restore();
}
function drawTriangleBorder(ctx, center, config) {
  const top = config.borderWidth;
  const bottom = config.height - top;
  const base = config.inverted ? top : bottom;
  ctx.moveTo(center.x, config.inverted ? bottom : top);
  ctx.lineTo(config.width - top, base);
  ctx.lineTo(top, base);
  ctx.closePath();
}
function drawCustomBorder(ctx, center, config) {
  drawCircleBorder(ctx, center, config);
}
function getTextRadii(shape, config, text) {
  const inset = config.borderWidth * 1.5 + text.fontSize / 2 + (text.inset ?? 8);
  const minRadius = Math.min(config.width, config.height) / 2;
  return {
    x: Math.max(1, (shape === "oval" ? config.width / 2 : minRadius) - inset),
    y: Math.max(1, (shape === "oval" ? config.height / 2 : minRadius) - inset)
  };
}
function getTextLayers(config, curved) {
  const small = { fontFamily: "Arial", fontSize: 16, offsetY: 0 };
  const fields = [
    { key: "mainText", content: config.mainText, style: config.mainTextConfig, layout: curved ? "upperArc" : "line" },
    { key: "subText", content: config.subText, style: config.subTextConfig, layout: curved && !config.code ? "lowerArc" : "line" },
    { key: "code", content: config.code ?? "", style: config.codeConfig ?? small, layout: curved ? "lowerArc" : "line" },
    { key: "date", content: config.date ?? "", style: config.dateConfig ?? small, layout: "line" }
  ];
  const ordered = config.dateBand ? [fields[0], fields[3], fields[1], fields[2]] : fields;
  return ordered.map((field) => ({
    ...field,
    style: {
      ...field.style,
      offsetY: !field.style.layout && field.key === "date" && field.style.offsetY === 30 ? 0 : !field.style.layout && field.key === "code" && curved ? 0 : field.style.offsetY,
      layout: (curved || field.style.layout === "grid" || field.style.layout === "vertical" || field.style.layout === "column" ? field.style.layout : void 0) ?? field.layout
    }
  }));
}
function isCenterIconVisible(config, icon) {
  const kind = config.centerIcon;
  if (!kind || kind === "none") return false;
  if (kind === "custom") return Boolean(config.customIcon && icon);
  return true;
}
function drawCenterEmblem(ctx, config, center, size, color, icon) {
  const kind = config.centerIcon;
  if (!kind || kind === "none" || size <= 0) return;
  const r = size / 2;
  switch (kind) {
    case "star":
      drawStar(ctx, center, r, color);
      break;
    case "crown":
      drawCrown(ctx, center, r, color);
      break;
    case "shieldCheck":
      drawShieldCheckIcon(ctx, center, r, color);
      break;
    case "globe":
      drawGlobeIcon(ctx, center, r, color);
      break;
    case "gear":
      drawGearIcon(ctx, center, r, color);
      break;
    case "scale":
      drawScaleIcon(ctx, center, r, color);
      break;
    case "custom":
      if (config.customIcon && icon) {
        drawCenterLogo(
          ctx,
          icon,
          center,
          size,
          color,
          config.customIconTint === true,
          config.customIconThreshold ?? 0.85,
          config.customIconCircularCrop === true
        );
      }
      break;
  }
}
function drawCenterLogo(ctx, img, center, size, tintColor, tint, whiteThreshold = 0.85, circularCrop = false) {
  if (size <= 0) return;
  const imgW = img.naturalWidth || img.width || size;
  const imgH = img.naturalHeight || img.height || size;
  const scale = Math.min(size / Math.max(1, imgW), size / Math.max(1, imgH));
  const drawW = Math.max(1, imgW * scale);
  const drawH = Math.max(1, imgH * scale);
  const dx = center.x - drawW / 2;
  const dy = center.y - drawH / 2;
  const threshold = Math.max(0.45, Math.min(0.96, whiteThreshold));
  const softLow = Math.max(0.25, threshold - 0.22);
  const softSpan = Math.max(0.05, threshold - softLow);
  const drawWithClip = (source) => {
    if (circularCrop && typeof ctx.clip === "function") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(center.x, center.y, Math.min(drawW, drawH) / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(source, dx, dy, drawW, drawH);
      ctx.restore();
    } else {
      ctx.drawImage(source, dx, dy, drawW, drawH);
    }
  };
  if (tint && typeof document !== "undefined" && !img.__svgVirtual) {
    const offscreen = document.createElement("canvas");
    offscreen.width = Math.max(1, Math.round(drawW * 2));
    offscreen.height = Math.max(1, Math.round(drawH * 2));
    try {
      const octx = offscreen.getContext("2d");
      if (octx) {
        octx.drawImage(img, 0, 0, offscreen.width, offscreen.height);
        const imageData = octx.getImageData(0, 0, offscreen.width, offscreen.height);
        const data = imageData.data;
        let transparentCount = 0;
        const total = offscreen.width * offscreen.height;
        for (let i = 3; i < data.length; i += 4) {
          if (data[i] < 235) transparentCount++;
        }
        const hasAlpha = transparentCount / Math.max(1, total) > 0.05;
        const rgb = parseHexRgb(tintColor);
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a === 0) continue;
          const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
          let outAlpha = a / 255;
          if (!hasAlpha) {
            if (lum >= threshold) outAlpha = 0;
            else if (lum > softLow) outAlpha *= (threshold - lum) / softSpan;
          }
          data[i] = rgb.r;
          data[i + 1] = rgb.g;
          data[i + 2] = rgb.b;
          data[i + 3] = Math.max(0, Math.min(255, Math.round(outAlpha * 255)));
        }
        octx.putImageData(imageData, 0, 0);
        drawWithClip(offscreen);
        return;
      }
    } catch {
    } finally {
      offscreen.width = 0;
      offscreen.height = 0;
    }
  }
  drawWithClip(img);
}
function drawShieldCheckIcon(ctx, center, radius, color) {
  const w = radius * 1.7;
  const h = radius * 2;
  const left = center.x - w / 2;
  const top = center.y - h / 2;
  const sampleQuad = (x0, y0, cpx, cpy, x1, y1, steps = 8) => {
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const mt = 1 - t;
      ctx.lineTo(mt * mt * x0 + 2 * mt * t * cpx + t * t * x1, mt * mt * y0 + 2 * mt * t * cpy + t * t * y1);
    }
  };
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.2, radius * 0.14);
  ctx.beginPath();
  ctx.moveTo(center.x, top);
  ctx.lineTo(left + w, top + h * 0.2);
  ctx.lineTo(left + w * 0.9, top + h * 0.62);
  sampleQuad(left + w * 0.9, top + h * 0.62, left + w * 0.78, top + h * 0.88, center.x, top + h);
  sampleQuad(center.x, top + h, left + w * 0.22, top + h * 0.88, left + w * 0.1, top + h * 0.62);
  ctx.lineTo(left, top + h * 0.2);
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.lineWidth = Math.max(2.4, radius * 0.16);
  ctx.moveTo(center.x - w * 0.24, center.y + h * 0.02);
  ctx.lineTo(center.x - w * 0.05, center.y + h * 0.2);
  ctx.lineTo(center.x + w * 0.28, center.y - h * 0.16);
  ctx.stroke();
  ctx.restore();
}
function drawGlobeIcon(ctx, center, radius, color) {
  const r = radius * 0.92;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, radius * 0.12);
  ctx.beginPath();
  ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(center.x, center.y, r * 0.48, r, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(center.x - r, center.y);
  ctx.lineTo(center.x + r, center.y);
  ctx.moveTo(center.x - r * 0.84, center.y - r * 0.46);
  ctx.lineTo(center.x + r * 0.84, center.y - r * 0.46);
  ctx.moveTo(center.x - r * 0.84, center.y + r * 0.46);
  ctx.lineTo(center.x + r * 0.84, center.y + r * 0.46);
  ctx.stroke();
  ctx.restore();
}
function drawGearIcon(ctx, center, radius, color) {
  const teeth = 8;
  const outerR = radius * 0.96;
  const innerR = radius * 0.72;
  const holeR = radius * 0.34;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = i / teeth * Math.PI * 2;
    const step = Math.PI * 2 / teeth;
    const pts = [
      [innerR, a0],
      [outerR, a0 + step * 0.18],
      [outerR, a0 + step * 0.5],
      [innerR, a0 + step * 0.68]
    ];
    pts.forEach(([r, a], idx) => {
      const x = center.x + r * Math.cos(a);
      const y = center.y + r * Math.sin(a);
      if (i === 0 && idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
  }
  ctx.closePath();
  ctx.moveTo(center.x + holeR, center.y);
  ctx.arc(center.x, center.y, holeR, 0, Math.PI * 2, true);
  ctx.fill("evenodd");
  ctx.restore();
}
function drawScaleIcon(ctx, center, radius, color) {
  const r = radius * 0.92;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, radius * 0.13);
  ctx.beginPath();
  ctx.moveTo(center.x, center.y - r * 0.85);
  ctx.lineTo(center.x, center.y + r * 0.82);
  ctx.moveTo(center.x - r * 0.55, center.y + r * 0.82);
  ctx.lineTo(center.x + r * 0.55, center.y + r * 0.82);
  ctx.moveTo(center.x - r * 0.82, center.y - r * 0.52);
  ctx.lineTo(center.x + r * 0.82, center.y - r * 0.52);
  ctx.stroke();
  for (const side of [-1, 1]) {
    const px = center.x + side * r * 0.72;
    const py = center.y + r * 0.15;
    ctx.beginPath();
    ctx.moveTo(px, center.y - r * 0.52);
    ctx.lineTo(px - r * 0.28, py);
    ctx.moveTo(px, center.y - r * 0.52);
    ctx.lineTo(px + r * 0.28, py);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, r * 0.28, 0, Math.PI, false);
    ctx.fill();
  }
  ctx.restore();
}
function parseHexRgb(color) {
  const hex = color.trim().replace(/^#/, "");
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return {
      r: Number.parseInt(hex.slice(0, 2), 16),
      g: Number.parseInt(hex.slice(2, 4), 16),
      b: Number.parseInt(hex.slice(4, 6), 16)
    };
  }
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    return {
      r: Number.parseInt(hex[0] + hex[0], 16),
      g: Number.parseInt(hex[1] + hex[1], 16),
      b: Number.parseInt(hex[2] + hex[2], 16)
    };
  }
  return { r: 207, g: 48, b: 41 };
}
function drawCrown(ctx, center, radius, color) {
  const w = radius * 2.1;
  const h = radius * 1.45;
  const left = center.x - w / 2;
  const right = center.x + w / 2;
  const top = center.y - h / 2;
  const bottom = center.y + h / 2;
  const baseTop = bottom - h * 0.22;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(left + w * 0.1, baseTop - h * 0.06);
  ctx.lineTo(left, top + h * 0.25);
  ctx.lineTo(left + w * 0.3, top + h * 0.56);
  ctx.lineTo(center.x, top + h * 0.08);
  ctx.lineTo(right - w * 0.3, top + h * 0.56);
  ctx.lineTo(right, top + h * 0.25);
  ctx.lineTo(right - w * 0.1, baseTop - h * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(left + w * 0.09, baseTop, w * 0.82, h * 0.22);
  const dotR = Math.max(1.8, radius * 0.14);
  for (const pt of [
    { x: left, y: top + h * 0.22 },
    { x: center.x, y: top + h * 0.05 },
    { x: right, y: top + h * 0.22 }
  ]) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, dotR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
function drawLeftLogo(ctx, img, box, tintColor, tint) {
  const imgW = img.naturalWidth || img.width || box.width;
  const imgH = img.naturalHeight || img.height || box.height;
  const scale = Math.min(box.width / Math.max(1, imgW), box.height / Math.max(1, imgH));
  const drawW = Math.max(1, imgW * scale);
  const drawH = Math.max(1, imgH * scale);
  const dx = box.x + (box.width - drawW) / 2;
  const dy = box.y + (box.height - drawH) / 2;
  if (tint && typeof document !== "undefined" && !img.__svgVirtual) {
    const offscreen = document.createElement("canvas");
    offscreen.width = Math.max(1, Math.round(drawW));
    offscreen.height = Math.max(1, Math.round(drawH));
    try {
      const octx = offscreen.getContext("2d");
      if (octx) {
        octx.drawImage(img, 0, 0, offscreen.width, offscreen.height);
        octx.globalCompositeOperation = "source-in";
        octx.fillStyle = tintColor;
        octx.fillRect(0, 0, offscreen.width, offscreen.height);
        ctx.drawImage(offscreen, dx, dy, drawW, drawH);
        return;
      }
    } finally {
      offscreen.width = 0;
      offscreen.height = 0;
    }
  }
  ctx.drawImage(img, dx, dy, drawW, drawH);
}
function drawSignatureBarStamp(ctx, config, layers, rowHeight, baseCenterX, maxWidthOverride) {
  const availW = Math.max(20, maxWidthOverride ?? config.width - config.borderWidth * 2 - 28);
  const mainLayer = layers.find((l) => l.key === "mainText");
  const subLayer = layers.find((l) => l.key === "subText") ?? layers.find((l) => l.key === "code");
  if (mainLayer) {
    const mainContent = isSealScriptFont(mainLayer.style.fontFamily) ? resolveSealScriptText(mainLayer.content) : mainLayer.content;
    const mainH = rowHeight(mainLayer);
    const mainY = config.borderWidth + 14 + mainH / 2 + (mainLayer.style.offsetY ?? 0);
    drawRows(
      ctx,
      mainContent,
      baseCenterX + (mainLayer.style.offsetX ?? 0),
      mainY,
      mainLayer.style,
      mainLayer.style.color ?? config.color,
      availW
    );
  }
  const subH = subLayer ? rowHeight(subLayer) : 20;
  const lineY = config.height - config.borderWidth - Math.max(40, subH + 20);
  ctx.save();
  ctx.strokeStyle = config.borderColor;
  ctx.lineWidth = Math.max(1.5, config.borderWidth * 0.42);
  ctx.beginPath();
  ctx.moveTo(baseCenterX - availW / 2, lineY);
  ctx.lineTo(baseCenterX + availW / 2, lineY);
  ctx.stroke();
  ctx.restore();
  if (subLayer) {
    const subContent = isSealScriptFont(subLayer.style.fontFamily) ? resolveSealScriptText(subLayer.content) : subLayer.content;
    const subY = lineY + subH / 2 + 10 + (subLayer.style.offsetY ?? 0);
    drawRows(
      ctx,
      subContent,
      baseCenterX + (subLayer.style.offsetX ?? 0),
      subY,
      subLayer.style,
      subLayer.style.color ?? config.color,
      availW
    );
  }
}
function wrapCanvasLines(ctx, text, maxWidth, maxLines = 4) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let current = "";
  const pushWrappedToken = (token) => {
    const chars = splitGraphemes(token);
    let chunk = "";
    for (let c = 0; c < chars.length; c++) {
      const ch = chars[c];
      const next = chunk + ch;
      if (chunk && ctx.measureText(next).width > maxWidth) {
        if (lines.length >= maxLines - 1) {
          chunk += chars.slice(c).join("");
          break;
        }
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk = next;
      }
    }
    current = chunk;
  };
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (!current) {
      if (ctx.measureText(word).width <= maxWidth || lines.length >= maxLines - 1) {
        current = word;
      } else {
        pushWrappedToken(word);
      }
      continue;
    }
    const candidate = `${current} ${word}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (lines.length >= maxLines - 1) {
      current = [current, ...words.slice(i)].join(" ");
      break;
    } else {
      lines.push(current);
      if (ctx.measureText(word).width <= maxWidth || lines.length >= maxLines - 1) {
        current = word;
      } else {
        pushWrappedToken(word);
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}
function drawTableStamp(ctx, config) {
  const bw = config.borderWidth;
  const innerLeft = bw;
  const innerTop = bw;
  const innerWidth = Math.max(20, config.width - bw * 2);
  const innerHeight = Math.max(20, config.height - bw * 2);
  const fontFamily = config.mainTextConfig?.fontFamily || "Arial, sans-serif";
  const headerColor = config.mainTextConfig?.color ?? config.color;
  const bodyColor = config.color;
  const rows = [...config.tableRows ?? []];
  const rawCode = config.code?.trim() ?? "";
  const codeShownInRows = Boolean(
    rawCode && rows.some((r) => r.value.includes(rawCode))
  );
  const effectiveSubText = [config.subText?.trim(), !codeShownInRows ? rawCode : ""].filter(Boolean).join(" \xB7 ");
  const hasSub = Boolean(effectiveSubText);
  const disclaimer = config.disclaimerText?.trim() ?? "";
  if (config.date?.trim() && !rows.some((r) => /datum|date|日付|日期/i.test(r.label))) {
    const isGerman = config.dateLocale === "de" || config.regionVariant === "DE" || config.regionVariant === "AT" || config.regionVariant === "CH";
    rows.push({ label: isGerman ? "Datum" : "Date", value: config.date.trim() });
  }
  const rowCount = Math.max(1, rows.length);
  const headerHeight = Math.max(36, Math.min(innerHeight * (hasSub ? 0.24 : 0.2), hasSub ? 90 : 70));
  const footerHeight = disclaimer ? Math.max(36, Math.min(innerHeight * 0.22, 84)) : 0;
  const gridTop = innerTop + headerHeight;
  const gridBottom = innerTop + innerHeight - footerHeight;
  const gridHeight = Math.max(20, gridBottom - gridTop);
  const rowWeights = rows.map((r) => r.options && r.options.length > 2 ? 1.55 : 1);
  const totalWeight = rowWeights.reduce((a, b) => a + b, 0);
  const cellPad = Math.max(10, Math.round(innerWidth * 0.024));
  const avgRowHeight = gridHeight / Math.max(1, rowCount);
  const baseCellFontSize = Math.max(11, Math.min(21, Math.round(avgRowHeight * 0.44)));
  const resolvedFontFamily = resolveCanvasFontFamily(fontFamily).cssFamily;
  let labelWidth = Math.round(innerWidth * 0.38);
  if (rows.length > 0) {
    ctx.save();
    ctx.font = `bold ${baseCellFontSize}px ${resolvedFontFamily}`;
    const maxLabelW = Math.max(0, ...rows.map((r) => ctx.measureText(r.label).width));
    ctx.restore();
    const minNeededLabelW = Math.ceil(maxLabelW + cellPad * 2.4);
    if (minNeededLabelW > labelWidth) {
      labelWidth = Math.min(Math.round(innerWidth * 0.44), minNeededLabelW);
    }
  }
  const valueWidth = innerWidth - labelWidth;
  const splitX = innerLeft + labelWidth;
  ctx.save();
  const headerFontSize = Math.min(config.mainTextConfig?.fontSize || 28, Math.round(headerHeight * (hasSub ? 0.44 : 0.56)));
  ctx.fillStyle = headerColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${headerFontSize}px ${resolvedFontFamily}`;
  const titleW = ctx.measureText(config.mainText).width;
  const titleScale = Math.min(1, (innerWidth - 24) / Math.max(1, titleW));
  ctx.save();
  ctx.translate(innerLeft + innerWidth / 2, innerTop + headerHeight * (hasSub ? 0.38 : 0.5));
  if (titleScale < 1) ctx.scale(titleScale, titleScale);
  ctx.fillText(config.mainText, 0, 0);
  ctx.restore();
  if (hasSub) {
    const subStyle = config.subTextConfig;
    const subSize = Math.min(subStyle?.fontSize || 16, Math.round(headerHeight * 0.28));
    ctx.fillStyle = subStyle?.color ?? bodyColor;
    ctx.font = `${subSize}px ${resolveCanvasFontFamily(subStyle?.fontFamily || fontFamily).cssFamily}`;
    const subW = ctx.measureText(effectiveSubText).width;
    const subScale = Math.min(1, (innerWidth - 24) / Math.max(1, subW));
    ctx.save();
    ctx.translate(innerLeft + innerWidth / 2, innerTop + headerHeight * 0.76);
    if (subScale < 1) ctx.scale(subScale, subScale);
    ctx.fillText(effectiveSubText, 0, 0);
    ctx.restore();
  }
  ctx.strokeStyle = config.borderColor;
  ctx.lineWidth = Math.max(2, bw * 0.6);
  ctx.beginPath();
  ctx.moveTo(innerLeft, gridTop);
  ctx.lineTo(innerLeft + innerWidth, gridTop);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.2, bw * 0.35);
  ctx.beginPath();
  ctx.moveTo(splitX, gridTop);
  ctx.lineTo(splitX, gridBottom);
  ctx.stroke();
  let cursorY = gridTop;
  rows.forEach((row, index) => {
    const thisRowHeight = gridHeight * rowWeights[index] / totalWeight;
    const rowTop = cursorY;
    const rowMidY = rowTop + thisRowHeight / 2;
    cursorY += thisRowHeight;
    const cellFontSize = Math.max(11, Math.min(baseCellFontSize, Math.round(thisRowHeight * 0.42)));
    if (index > 0) {
      ctx.strokeStyle = config.borderColor;
      ctx.lineWidth = Math.max(1.2, bw * 0.35);
      ctx.beginPath();
      ctx.moveTo(innerLeft, rowTop);
      ctx.lineTo(innerLeft + innerWidth, rowTop);
      ctx.stroke();
    }
    ctx.fillStyle = bodyColor;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${cellFontSize}px ${resolvedFontFamily}`;
    const lw = ctx.measureText(row.label).width;
    const lScale = Math.min(1, (labelWidth - cellPad * 2) / Math.max(1, lw));
    ctx.save();
    ctx.translate(innerLeft + cellPad, rowMidY);
    if (lScale < 1) ctx.scale(lScale, lScale);
    ctx.fillText(row.label, 0, 0);
    ctx.restore();
    const isDateRow = /datum|date|日付|日期|obsolete|expir/i.test(row.label);
    const valColor = isDateRow ? config.dateConfig?.color ?? bodyColor : bodyColor;
    ctx.fillStyle = valColor;
    ctx.strokeStyle = valColor;
    ctx.font = `${isDateRow && config.dateConfig?.bold ? "bold " : ""}${cellFontSize}px ${resolvedFontFamily}`;
    const hasRadioOptions = Array.isArray(row.options) && row.options.length > 0 && !/\[(?:\s|✓|x|X)?\]/.test(row.value);
    if (hasRadioOptions) {
      const opts = row.options.filter((o) => o.trim());
      const cols = opts.length > 2 ? 2 : opts.length;
      const gridRows = Math.ceil(opts.length / Math.max(1, cols));
      const subRowH = thisRowHeight / Math.max(1, gridRows);
      const colW = (valueWidth - cellPad * 2) / Math.max(1, cols);
      const baseOptFontSize = Math.max(10, Math.min(cellFontSize, Math.round(subRowH * 0.56)));
      const baseBoxSize = Math.max(9, Math.round(baseOptFontSize * 0.78));
      const baseBoxGap = Math.round(baseOptFontSize * 0.32);
      const colGutter = cols > 1 ? 14 : 6;
      const activeNorm = row.value.trim().toLowerCase();
      ctx.font = `bold ${baseOptFontSize}px ${resolvedFontFamily}`;
      const minGroupScale = opts.reduce((minS, opt) => {
        const textMaxW = Math.max(16, colW - baseBoxSize - baseBoxGap - colGutter);
        const tw = ctx.measureText(opt).width;
        return Math.min(minS, textMaxW / Math.max(1, tw));
      }, 1);
      const optFontSize = Math.max(8, Number((baseOptFontSize * minGroupScale).toFixed(2)));
      const boxSize = Math.max(8, Math.round(optFontSize * 0.78));
      const boxGap = Math.max(3, Math.round(optFontSize * 0.32));
      ctx.font = `bold ${optFontSize}px ${resolvedFontFamily}`;
      opts.forEach((opt, oi) => {
        const c = oi % cols;
        const r = Math.floor(oi / cols);
        const cx = splitX + cellPad + c * colW;
        const cy = rowTop + (r + 0.5) * subRowH;
        const checked = opt.trim().toLowerCase() === activeNorm;
        const textMaxW = Math.max(16, colW - boxSize - boxGap - colGutter);
        const tw = ctx.measureText(opt).width;
        const tScale = Math.min(1, textMaxW / Math.max(1, tw));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.lineWidth = Math.max(1.2, boxSize * 0.13);
        ctx.strokeRect(0, -boxSize / 2, boxSize, boxSize);
        if (checked) {
          ctx.beginPath();
          ctx.moveTo(boxSize * 0.18, 0);
          ctx.lineTo(boxSize * 0.42, boxSize * 0.28);
          ctx.lineTo(boxSize * 0.84, -boxSize * 0.28);
          ctx.stroke();
        }
        ctx.translate(boxSize + boxGap, 0);
        if (tScale < 1) ctx.scale(tScale, tScale);
        ctx.fillText(opt, 0, 0);
        ctx.restore();
      });
    } else if (/\[(?:\s|✓|x|X)?\]/.test(row.value)) {
      const tokens = row.value.split(/(\[(?:\s|✓|x|X)?\])/g).filter(Boolean);
      const boxSize = Math.max(10, Math.round(cellFontSize * 0.72));
      const boxGap = Math.round(cellFontSize * 0.25);
      const totalW = tokens.reduce((sum, tok) => {
        if (/^\[(?:\s|✓|x|X)?\]$/.test(tok)) return sum + boxSize + boxGap;
        return sum + ctx.measureText(tok).width;
      }, 0);
      const vScale = Math.min(1, (valueWidth - cellPad * 2) / Math.max(1, totalW));
      ctx.save();
      ctx.translate(splitX + cellPad, rowMidY);
      if (vScale < 1) ctx.scale(vScale, vScale);
      let cursorX = 0;
      for (const tok of tokens) {
        if (/^\[(?:\s|✓|x|X)?\]$/.test(tok)) {
          const checked = /[✓xX]/.test(tok);
          ctx.lineWidth = Math.max(1.2, boxSize * 0.12);
          ctx.strokeRect(cursorX, -boxSize / 2, boxSize, boxSize);
          if (checked) {
            ctx.beginPath();
            ctx.moveTo(cursorX + boxSize * 0.2, 0);
            ctx.lineTo(cursorX + boxSize * 0.42, boxSize * 0.26);
            ctx.lineTo(cursorX + boxSize * 0.82, -boxSize * 0.28);
            ctx.stroke();
          }
          cursorX += boxSize + boxGap;
        } else {
          ctx.fillText(tok, cursorX, 0);
          cursorX += ctx.measureText(tok).width;
        }
      }
      ctx.restore();
    } else {
      const availValW = Math.max(16, valueWidth - cellPad * 2);
      const rawText = row.value;
      const vw = ctx.measureText(rawText).width;
      const explicitLines = rawText.includes("\n") ? rawText.split(/\r?\n/).filter((l) => l.length > 0) : null;
      const shouldWrap = Boolean(explicitLines && explicitLines.length > 1) || vw > availValW * 1.18;
      if (shouldWrap && thisRowHeight >= 26) {
        const wrapFontSize = Math.max(9, Math.min(cellFontSize - 2, Math.floor(thisRowHeight * 0.36)));
        ctx.font = `${isDateRow && config.dateConfig?.bold ? "bold " : ""}${wrapFontSize}px ${resolvedFontFamily}`;
        const lines = explicitLines ? explicitLines.slice(0, 2) : wrapCanvasLines(ctx, rawText, availValW, 2);
        const lineGap = Math.max(2, Math.round(wrapFontSize * 0.22));
        const stepY = wrapFontSize + lineGap;
        lines.forEach((line, li) => {
          const ly = rowMidY + (li - (lines.length - 1) / 2) * stepY;
          const lwLine = ctx.measureText(line).width;
          const lScale2 = Math.min(1, availValW / Math.max(1, lwLine));
          ctx.save();
          ctx.translate(splitX + cellPad, ly);
          if (lScale2 < 1) ctx.scale(lScale2, lScale2);
          ctx.fillText(line, 0, 0);
          ctx.restore();
        });
      } else {
        const vScale = Math.min(1, availValW / Math.max(1, vw));
        ctx.save();
        ctx.translate(splitX + cellPad, rowMidY);
        if (vScale < 1) ctx.scale(vScale, vScale);
        ctx.fillText(rawText, 0, 0);
        ctx.restore();
      }
    }
  });
  if (disclaimer && footerHeight > 0) {
    ctx.strokeStyle = config.borderColor;
    ctx.lineWidth = Math.max(1.4, bw * 0.45);
    ctx.beginPath();
    ctx.moveTo(innerLeft, gridBottom);
    ctx.lineTo(innerLeft + innerWidth, gridBottom);
    ctx.stroke();
    const discFontSize = Math.max(9, Math.min(12, Math.round(footerHeight * 0.21)));
    ctx.fillStyle = bodyColor;
    ctx.font = `${discFontSize}px ${resolvedFontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const maxW = Math.max(40, innerWidth - cellPad * 2);
    const lines = wrapCanvasLines(ctx, disclaimer, maxW, 3);
    const lineH = discFontSize * 1.32;
    const totalTextH = lines.length * lineH;
    const startY = gridBottom + (footerHeight - totalTextH) / 2 + lineH / 2;
    lines.forEach((line, idx) => {
      const lw = ctx.measureText(line).width;
      const scale = Math.min(1, maxW / Math.max(1, lw));
      ctx.save();
      ctx.translate(innerLeft + cellPad, startY + idx * lineH);
      if (scale < 1) ctx.scale(scale, scale);
      ctx.fillText(line, 0, 0);
      ctx.restore();
    });
  }
  ctx.restore();
}
var VERTICAL_ROTATE_CHARS = /* @__PURE__ */ new Set([
  "\u30FC",
  "\uFF70",
  "\u2014",
  "\u2015",
  "\u2013",
  "\u2010",
  "-",
  "\u2212",
  "\u301C",
  "\uFF5E",
  "\u2026",
  "\u2025",
  "=",
  "\uFF1D",
  "(",
  ")",
  "\uFF08",
  "\uFF09",
  "[",
  "]",
  "\uFF3B",
  "\uFF3D",
  "{",
  "}",
  "\uFF5B",
  "\uFF5D",
  "\u300C",
  "\u300D",
  "\u300E",
  "\u300F",
  "\u3010",
  "\u3011",
  "\u3014",
  "\u3015",
  "\u3008",
  "\u3009",
  "\u300A",
  "\u300B",
  "\xAB",
  "\xBB",
  "<",
  ">"
]);
function shouldRotateInVerticalLayout(char) {
  return VERTICAL_ROTATE_CHARS.has(char);
}
function getOpticalVerticalOffset(ctx, sampleText, fontSize) {
  const glyphs = splitGraphemes(sampleText).filter((g) => !/\s/.test(g));
  if (glyphs.length === 0) return 0;
  let sumDy = 0;
  let count = 0;
  for (const g of glyphs) {
    const m = ctx.measureText(g);
    if (typeof m.actualBoundingBoxAscent === "number" && Number.isFinite(m.actualBoundingBoxAscent) && typeof m.actualBoundingBoxDescent === "number" && Number.isFinite(m.actualBoundingBoxDescent)) {
      sumDy += (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      count++;
    }
  }
  if (count === 0) return 0;
  const avg = sumDy / count;
  const maxClamp = fontSize * 0.18;
  return Math.max(-maxClamp, Math.min(maxClamp, avg));
}
function drawRows(ctx, text, x, y, style, color, maxWidth, maxHeight = Infinity, circleInscribedRadius, centerLeftBlock = false) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const resolvedStyleFont = resolveCanvasFontFamily(style.fontFamily).cssFamily;
  if (style.layout === "line" && text.includes("\n")) {
    const lines = text.split("\n");
    const lineGap = style.lineSpacing ?? Math.round(style.fontSize * 0.25);
    const stepY = style.fontSize + lineGap;
    const isLeft = style.align === "left";
    const rtl = isRtlText(text);
    const wordSpacing = !rtl ? Math.max(0, style.wordSpacing ?? 0) : 0;
    if (rtl && "direction" in ctx) {
      ctx.direction = "rtl";
    }
    const lineWidths = lines.map((line, idx) => {
      const weight = style.bold && idx === 0 ? "bold " : "";
      ctx.font = `${weight}${style.fontSize}px ${resolvedStyleFont}`;
      if (wordSpacing > 0) {
        const segs = splitGraphemes(line);
        const charW = segs.reduce((sum, ch) => sum + ctx.measureText(ch).width, 0);
        return charW + Math.max(0, segs.length - 1) * wordSpacing;
      }
      return ctx.measureText(line).width;
    });
    const maxLineW = Math.max(1, ...lineWidths);
    const totalH = lines.length * style.fontSize + Math.max(0, lines.length - 1) * lineGap;
    const scale = Math.min(1, maxWidth / maxLineW, maxHeight / Math.max(1, totalH));
    lines.forEach((line, idx) => {
      const weight = style.bold && idx === 0 ? "bold " : "";
      ctx.font = `${weight}${style.fontSize}px ${resolvedStyleFont}`;
      const baseline = y + (idx - (lines.length - 1) / 2) * stepY * scale;
      ctx.save();
      if (isLeft) {
        ctx.textAlign = rtl ? "right" : "left";
        const spanW = centerLeftBlock ? Math.min(maxWidth, maxLineW * scale) : maxWidth;
        ctx.translate(rtl ? x + spanW / 2 : x - spanW / 2, baseline);
      } else {
        ctx.translate(x, baseline);
      }
      if (scale < 1) ctx.scale(scale, scale);
      if (wordSpacing > 0) {
        const segs = splitGraphemes(line);
        const lineW = lineWidths[idx];
        let cursor = isLeft ? 0 : -lineW / 2;
        ctx.textAlign = "left";
        for (const ch of segs) {
          ctx.fillText(ch, cursor, 0);
          cursor += ctx.measureText(ch).width + wordSpacing;
        }
      } else {
        ctx.fillText(line, 0, 0);
      }
      ctx.restore();
    });
    ctx.restore();
    return;
  }
  ctx.font = `${style.bold ? "bold " : ""}${style.fontSize}px ${resolvedStyleFont}`;
  if (style.layout === "line" && isRtlText(text)) {
    if ("direction" in ctx) {
      ctx.direction = "rtl";
    }
    const measured = Math.max(1, ctx.measureText(text).width);
    const scale = Math.min(1, maxWidth / measured);
    ctx.translate(x, y);
    if (scale < 1) ctx.scale(scale, scale);
    ctx.fillText(text, 0, 0);
    ctx.restore();
    return;
  }
  const chars = splitGraphemes(text);
  if (style.layout === "vertical" || style.layout === "column") {
    const rows = style.layout === "column" ? chars.length : Math.ceil(Math.sqrt(chars.length));
    const columns2 = Math.ceil(chars.length / rows);
    const effectiveWordSpacing = style.layout === "column" && circleInscribedRadius && chars.length === 2 && (style.wordSpacing ?? 0) === 0 ? Math.round(style.fontSize * 0.06) : style.wordSpacing ?? 0;
    const stepX = style.fontSize + (style.lineSpacing ?? 0);
    const stepY = style.fontSize + effectiveWordSpacing;
    const totalW = (columns2 - 1) * stepX + style.fontSize;
    const totalH = (rows - 1) * stepY + style.fontSize;
    let scale = Math.min(1, maxWidth / Math.max(1, totalW), maxHeight / Math.max(1, totalH));
    if (circleInscribedRadius && circleInscribedRadius > 0) {
      const halfDiag = Math.hypot(totalW / 2, totalH / 2);
      if (halfDiag > circleInscribedRadius) {
        scale = Math.min(scale, circleInscribedRadius / halfDiag);
      }
    }
    const opticalDy2 = getOpticalVerticalOffset(ctx, text, style.fontSize);
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    const fullColSpan = (rows - 1) * stepY;
    let colCounts = null;
    if (style.layout === "vertical" && columns2 >= 3) {
      const rem = chars.length % rows;
      if (rem > 0 && rem <= Math.floor(rows / 2)) {
        const base = Math.floor(chars.length / columns2);
        const extraCols = chars.length % columns2;
        colCounts = Array.from({ length: columns2 }, (_, c) => c < extraCols ? base + 1 : base);
      }
    }
    let cursorIdx = 0;
    for (let column = 0; column < columns2; column++) {
      const charsInCol = colCounts ? colCounts[column] : column === columns2 - 1 ? chars.length - column * rows : rows;
      const cx = ((columns2 - 1) / 2 - column) * stepX;
      const partialSpan = charsInCol === 2 && rows >= 4 ? fullColSpan * 0.56 : charsInCol < rows ? fullColSpan * 0.74 : fullColSpan;
      for (let rowInCol = 0; rowInCol < charsInCol && cursorIdx < chars.length; rowInCol++) {
        const char = chars[cursorIdx++];
        let cy;
        if (style.layout === "vertical" && charsInCol < rows && columns2 > 1) {
          cy = charsInCol === 1 ? 0 : -partialSpan / 2 + rowInCol / (charsInCol - 1) * partialSpan;
        } else {
          cy = (rowInCol - (rows - 1) / 2) * stepY;
        }
        if (shouldRotateInVerticalLayout(char)) {
          ctx.save();
          ctx.translate(cx, cy + opticalDy2);
          ctx.rotate(Math.PI / 2);
          ctx.fillText(char, 0, 0);
          ctx.restore();
        } else {
          ctx.fillText(char, cx, cy + opticalDy2);
        }
      }
    }
    ctx.restore();
    return;
  }
  const columns = style.layout === "grid" ? Math.ceil(Math.sqrt(chars.length)) : chars.length;
  const count = Math.ceil(chars.length / columns);
  const applyOptical = style.layout === "grid" || /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(text);
  const opticalDy = applyOptical ? getOpticalVerticalOffset(ctx, text, style.fontSize) : 0;
  for (let row = 0; row < count; row++) {
    const line = chars.slice(row * columns, (row + 1) * columns);
    const spacing = style.wordSpacing ?? 0;
    const widths = line.map((char) => ctx.measureText(char).width);
    const width = widths.reduce((sum, w) => sum + w, 0) + (line.length - 1) * spacing;
    const scale = Math.min(1, maxWidth / Math.max(1, width));
    const baseline = y + (row - (count - 1) / 2) * (style.fontSize + (style.lineSpacing ?? 0));
    ctx.save();
    ctx.translate(x, baseline);
    ctx.scale(scale, scale);
    let cursor = -width / 2;
    line.forEach((char, index) => {
      ctx.fillText(char, cursor + widths[index] / 2, opticalDy);
      cursor += widths[index] + spacing;
    });
    ctx.restore();
  }
  ctx.restore();
}
function drawTextOnArc(ctx, text, center, radii, config, isUpperArc, color, arcPaddingRad = 0, maxSpanRad = Math.PI, outline = false) {
  const rtl = isRtlText(text);
  const chars = rtl ? text.trim().split(/(\s+)/).filter((part) => part.length > 0).reverse() : splitGraphemes(text);
  const spacing = (config.spacing ?? 2) + (config.wordSpacing ?? 0);
  ctx.save();
  const fontFamily = resolveCanvasFontFamily(config.fontFamily).cssFamily;
  ctx.font = `${config.bold ? "bold " : ""}${config.fontSize}px ${fontFamily}`;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, config.fontSize * 0.055);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (rtl && "direction" in ctx) {
    ctx.direction = "rtl";
  }
  const widths = chars.map((char) => {
    const raw = ctx.measureText(char).width;
    if (/^\s+$/.test(char)) {
      return Math.max(config.fontSize * 0.25, Math.min(raw, config.fontSize * 0.38));
    }
    return raw;
  });
  const gaps = chars.slice(0, -1).map(
    (char, i) => /^\s+$/.test(char) || /^\s+$/.test(chars[i + 1]) ? spacing * 0.45 : spacing
  );
  const padRad = Math.max(0, Math.min(0.45, arcPaddingRad));
  const clampedMaxSpan = Math.max(0.4, Math.min(Math.PI * 1.85, maxSpanRad));
  const spanRad = Math.max(0.2, clampedMaxSpan - padRad * 2);
  const startOffset = (Math.PI - spanRad) / 2;
  const steps = 120;
  const distances = [0];
  for (let i = 1; i <= steps; i++) {
    const mid = startOffset + (i - 0.5) * spanRad / steps;
    distances.push(distances[i - 1] + Math.hypot(radii.x * Math.sin(mid), radii.y * Math.cos(mid)) * spanRad / steps);
  }
  const length = distances[steps];
  const run = widths.reduce((sum, width) => sum + width, 0) + gaps.reduce((sum, g) => sum + g, 0);
  const scale = Math.min(1, length / Math.max(1, run));
  let cursor = (length - run * scale) / 2;
  let indexOnPath = 1;
  chars.forEach((char, index) => {
    const distance = cursor + widths[index] * scale / 2;
    while (indexOnPath < steps && distances[indexOnPath] < distance) indexOnPath++;
    const fraction = (distance - distances[indexOnPath - 1]) / (distances[indexOnPath] - distances[indexOnPath - 1]);
    const phase = startOffset + (indexOnPath - 1 + fraction) * spanRad / steps;
    const angle = isUpperArc ? Math.PI + phase : Math.PI - phase;
    cursor += (widths[index] + (gaps[index] ?? 0)) * scale;
    const x = center.x + radii.x * Math.cos(angle);
    const y = center.y + radii.y * Math.sin(angle) + config.offsetY;
    ctx.save();
    ctx.translate(x, y);
    const tangent = Math.atan2(radii.y * Math.cos(angle), -radii.x * Math.sin(angle));
    ctx.rotate(tangent + (isUpperArc ? 0 : Math.PI));
    if (scale < 1) ctx.scale(scale, scale);
    if (outline && typeof ctx.strokeText === "function") {
      ctx.strokeText(char, 0, 0);
    } else {
      ctx.fillText(char, 0, 0);
    }
    ctx.restore();
  });
  ctx.restore();
}
function drawStar(ctx, center, radius, color) {
  const spikes = 5;
  const step = Math.PI / spikes;
  let rotation = -Math.PI / 2;
  ctx.save();
  ctx.beginPath();
  ctx.translate(center.x, center.y);
  ctx.moveTo(0, 0 - radius);
  for (let i = 0; i < spikes; i++) {
    const x = Math.cos(rotation) * radius;
    const y = Math.sin(rotation) * radius;
    ctx.lineTo(x, y);
    rotation += step;
    const innerX = Math.cos(rotation) * (radius / 2);
    const innerY = Math.sin(rotation) * (radius / 2);
    ctx.lineTo(innerX, innerY);
    rotation += step;
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

// src/lib/locale-paths.ts
var LOCALE_HOME_PATHS = {
  "zh-CN": "/",
  "zh-TW": "/zh-tw",
  ja: "/ja",
  ko: "/ko",
  en: "/en",
  de: "/de",
  fr: "/fr"
};
var SEAL_EDITOR_PATHS = {
  "zh-CN": "/seal-editor",
  "zh-TW": "/zh-tw/seal-editor",
  ja: "/ja/seal-editor",
  ko: "/ko/seal-editor",
  en: "/en/seal-editor",
  de: "/de/seal-editor",
  fr: "/fr/seal-editor"
};
var PDF_TOOL_PATHS = {
  "zh-CN": "/pdf",
  "zh-TW": "/zh-tw/pdf",
  ja: "/ja/pdf",
  ko: "/ko/pdf",
  en: "/en/pdf",
  de: "/de/pdf",
  fr: "/fr/pdf"
};
var PDF_GUIDE_PATHS = {
  "zh-CN": "/guides/pdf-stamp",
  "zh-TW": "/zh-tw/guides/pdf-stamp",
  ja: "/ja/guides/pdf-stamp",
  ko: "/ko/guides/pdf-stamp",
  en: "/en/guides/pdf-stamp",
  de: "/de/guides/pdf-stamp",
  fr: "/fr/guides/pdf-stamp"
};
var TEMPLATES_INDEX_PATHS = {
  "zh-CN": "/templates",
  "zh-TW": "/zh-tw/templates",
  ja: "/ja/templates",
  ko: "/ko/templates",
  en: "/en/templates",
  de: "/de/templates",
  fr: "/fr/templates"
};
var GUIDES_INDEX_PATHS = {
  "zh-CN": "/guides",
  "zh-TW": "/zh-tw/guides",
  ja: "/ja/guides",
  ko: "/ko/guides",
  en: "/en/guides",
  de: "/de/guides",
  fr: "/fr/guides"
};
var SHARED_GUIDE_SLUGS = [
  "stamp-background-removal",
  "cross-page-seal",
  "electronic-seal-validity"
];
var ZH_CN_TEMPLATE_SLUGS = /* @__PURE__ */ new Set([
  "company-seal",
  "contract-seal",
  "invoice-seal",
  "finance-seal",
  "personal-seal",
  "inspection-seal"
]);
var TEMPLATE_SLUGS_BY_LOCALE = {
  "zh-CN": ZH_CN_TEMPLATE_SLUGS,
  "zh-TW": /* @__PURE__ */ new Set([
    ...ZH_CN_TEMPLATE_SLUGS,
    "taiwan-company-seal",
    "taiwan-invoice-seal",
    "hong-kong-company-chop",
    "tw-hk-office-stamps"
  ]),
  en: /* @__PURE__ */ new Set([
    "dynamic-approval-stamp",
    "aec-drawing-review-stamp",
    "invoice-coding-stamp",
    "received-date-stamp",
    "company-seal",
    "personal-seal",
    "hong-kong-company-chop"
  ]),
  ja: /* @__PURE__ */ new Set([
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
    "excel-word-stamp"
  ]),
  ko: /* @__PURE__ */ new Set([
    "corporate-seal",
    "name-seal",
    "approval-stamp",
    "business-plate",
    "calligraphy-seal"
  ]),
  de: /* @__PURE__ */ new Set([
    "kontierungsstempel",
    "firmenstempel",
    "eingangsstempel",
    "status-stempel",
    "praxisstempel"
  ]),
  fr: /* @__PURE__ */ new Set([
    "cachet-entreprise",
    "code-ape-naf-2027",
    "cachet-belgique-quebec",
    "tampon-dateur",
    "micro-entrepreneur-association"
  ])
};
var COMMON_GUIDE_SLUGS = [
  "pdf-stamp",
  "batch-pdf-stamp",
  "stamp-background-removal",
  "cross-page-seal",
  "electronic-seal-validity"
];
var GUIDE_SLUGS_BY_LOCALE = {
  "zh-CN": new Set(COMMON_GUIDE_SLUGS),
  "zh-TW": /* @__PURE__ */ new Set([...COMMON_GUIDE_SLUGS, "tw-hk-seal-size-guide"]),
  en: /* @__PURE__ */ new Set([
    ...COMMON_GUIDE_SLUGS,
    "adobe-acrobat-stamp-alternative",
    "bates-stamp-pdf",
    "bluebeam-stamp-alternative",
    "flatten-pdf-stamp",
    "pdf-stamp-mac",
    "svg-dxf-stamp-maker",
    "verify-zero-upload-devtools",
    "acrobat-dynamic-stamp-not-working",
    "acrobat-custom-stamps-missing"
  ]),
  ja: new Set(COMMON_GUIDE_SLUGS),
  ko: new Set(COMMON_GUIDE_SLUGS),
  de: /* @__PURE__ */ new Set([...COMMON_GUIDE_SLUGS, "zugferd-kontierungsstempel"]),
  fr: new Set(COMMON_GUIDE_SLUGS)
};
var LOCALIZED_HOME_SET = new Set(Object.values(LOCALE_HOME_PATHS));
var SEAL_EDITOR_SET = new Set(Object.values(SEAL_EDITOR_PATHS));
var PDF_TOOL_SET = new Set(Object.values(PDF_TOOL_PATHS));
var PDF_GUIDE_SET = new Set(Object.values(PDF_GUIDE_PATHS));
var TEMPLATES_INDEX_SET = new Set(Object.values(TEMPLATES_INDEX_PATHS));
var GUIDES_INDEX_SET = new Set(Object.values(GUIDES_INDEX_PATHS));
var SHARED_GUIDE_SET = new Set(SHARED_GUIDE_SLUGS);

// src/lib/office-seal-templates.ts
var catalogs = {
  ja: {
    company: "\u9752\u8449\u682A\u5F0F\u4F1A\u793E",
    names: ["\u4F50\u85E4", "\u9234\u6728", "\u9AD8\u6A4B", "\u7530\u4E2D"],
    departments: ["\u7DCF\u52D9\u90E8", "\u7D4C\u7406\u90E8", "\u55B6\u696D\u90E8"],
    squares: ["\u9752\u8449\u682A\u5F0F\u4F1A\u793E\u4E4B\u5370", "\u9752\u8449\u66F8\u623F", "\u55B6\u696D\u90E8\u5370", "\u5C71\u7530\u592A\u90CE"],
    statuses: ["\u78BA\u8A8D\u6E08", "\u53D7\u4ED8\u6E08", "\u51E6\u7406\u6E08", "\u9818\u53CE\u6E08", "\u691C\u53CE\u6E08", "\u81F3\u6025", "\u793E\u5916\u79D8", "\u5165\u91D1\u6E08", "\u7167\u5408\u6E08", "\u6975\u79D8", "\u539F\u672C", "\u5199\u3057", "\u56DE\u89A7", "\u8981\u8FD4\u4FE1", "\u89AA\u5C55", "\u518D\u63D0\u51FA"],
    inspection: "\u691C"
  },
  ko: {
    company: "\uD55C\uBE5B\uC8FC\uC2DD\uD68C\uC0AC",
    names: ["\uAE40\uBBFC\uC218", "\uC774\uC11C\uC5F0", "\uBC15\uC9C0\uD6C8", "\uCD5C\uC720\uC9C4"],
    departments: ["\uCD1D\uBB34\uD300", "\uD68C\uACC4\uD300", "\uC601\uC5C5\uD300"],
    squares: ["\uAE40\uBBFC\uC218\uC778", "\uD55C\uBE5B\uC0C1\uC0AC", "\uB300\uD45C\uC774\uC0AC", "\uC778\uC0AC\uD300", "\uD55C\uBE5B\uC7AC\uB2E8\n\uC9C1\uC778", "\uD55C\uBE5B\uAD50\uC721\n\uC6D0\uC7A5\uC778"],
    statuses: ["\uACB0\uC7AC", "\uC811\uC218", "\uAC80\uD1A0\uC644\uB8CC", "\uC2B9\uC778", "\uBC18\uB824", "\uC7AC\uAC80\uD1A0", "\uB300\uC678\uBE44", "\uC9C0\uAE09\uC644\uB8CC", "\uD655\uC778", "\uAE34\uAE09", "\uCC98\uB9AC\uC644\uB8CC", "\uC0AC\uBCF8", "\uC6D0\uBCF8\uB300\uC870\uD544"],
    inspection: "\uAC80\uC218"
  }
};
function officeTemplates(language, today = /* @__PURE__ */ new Date()) {
  const ja = language === "ja";
  const catalog = catalogs[language];
  const ink = "#cf3029";
  const { serif, sans } = sealFonts[language];
  const blue = "#1f4e8c";
  const black = "#242424";
  const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map((n) => String(n).padStart(2, "0")).join(".");
  const result = [];
  function text(fontSize, layout = "line", fontFamily = sans, extra = {}) {
    return { layout, fontFamily, fontSize, offsetY: 0, ...extra };
  }
  function add(type, name, mainText, mainTextConfig, options = {}) {
    const config = {
      width: 320,
      height: 320,
      color: ink,
      borderColor: options.color ?? ink,
      borderWidth: 6,
      centerIcon: "none",
      centerIconSize: 50,
      mainText,
      mainTextConfig,
      subText: "",
      subTextConfig: text(40),
      codeConfig: text(26),
      dateConfig: text(28),
      ...options
    };
    result.push({
      type,
      name,
      config,
      id: (ja ? 1e3 : 2e3) + result.length,
      createdAt: today.toISOString(),
      updatedAt: today.toISOString()
    });
  }
  for (const name of catalog.names) {
    add(
      "circle",
      name,
      name,
      text(ja ? 108 : 78, "column", serif, { bold: true }),
      ja ? { borderWidth: 7, physicalWidthMm: 10.5, physicalHeightMm: 10.5, regionVariant: "JP" } : { borderWidth: 7, physicalWidthMm: 15, physicalHeightMm: 15, regionVariant: "KR" }
    );
  }
  if (ja) {
    add("circle", "\u65E5\u4ED8\u5370", "\u7DCF\u52D9\u90E8", text(46, "line", sans, { bold: true }), {
      date,
      dateConfig: text(36, "line", sans, { bold: true }),
      subText: "\u4F50\u85E4",
      subTextConfig: text(46, "line", sans, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "YYYY.MM.DD",
      autoTodayDate: true,
      physicalWidthMm: 18,
      physicalHeightMm: 18,
      regionVariant: "JP"
    });
    for (const status of ["\u627F\u8A8D\u6E08", "\u627F\u8A8D", "\u78BA\u8A8D", "\u6E08"]) add("circle", status, status, text(status.length === 1 ? 120 : 68, "line", sans, { bold: true }));
    for (const phrase of ["\u8ACB\u6C42\u66F8\u5728\u4E2D", "\u898B\u7A4D\u66F8\u5728\u4E2D", "\u7D0D\u54C1\u66F8\u5728\u4E2D"]) {
      add("rectangle", "\u5728\u4E2D\u5370 \xB7 " + phrase, phrase, text(48, "column", sans, { bold: true }), { width: 110, height: 320, color: blue });
    }
    for (const phrase of ["\u7C21\u6613\u66F8\u7559", "\u6298\u66F2\u53B3\u7981", "\u53D6\u6271\u6CE8\u610F", "\u501F\u65B9\u5408\u8A08", "\u8CB8\u5012\u5F15\u5F53\u91D1", "PAID", "SAMPLE"]) {
      const english = /^[A-Z]+$/.test(phrase);
      const account = ["\u501F\u65B9\u5408\u8A08", "\u8CB8\u5012\u5F15\u5F53\u91D1"].includes(phrase);
      add(
        "rectangle",
        phrase,
        phrase,
        text(46, "line", english ? "Arial" : account ? serif : sans, { bold: true }),
        { height: 110, borderWidth: account ? 3 : 6, color: english ? blue : account ? black : ink }
      );
    }
  } else {
    add("oval", "\uC131\uBA85\uC778 \xB7 \uC815\uD558\uB298", "\uC815\uD558\uB298", text(74, "column", serif, { bold: true }), {
      width: 170,
      height: 320,
      physicalWidthMm: 10.5,
      physicalHeightMm: 19.8,
      regionVariant: "KR"
    });
    add("circle", "\uACB0\uC7AC\uC778 \xB7 \uC774\uC218\uC9C4", "\uC774\uC218\uC9C4", text(42, "line", serif, { bold: true }), {
      width: 160,
      height: 160,
      borderWidth: 5,
      physicalWidthMm: 12,
      physicalHeightMm: 12,
      regionVariant: "KR"
    });
    for (const [name, company2] of [
      ["\uC0AC\uC6A9\uC778\uAC10", "\uD55C\uBE5B\uC8FC\uC2DD\uD68C\uC0AC"],
      ["\uD68C\uC0AC \uC9C1\uC778 (\uC774\uC911 \uC6D0\uD615)", "\uC8FC\uC2DD\uD68C\uC0AC \uC0C8\uBD04"]
    ]) {
      add("circle", name, company2, text(36, "upperArc", serif, { bold: true, wordSpacing: 26 }), {
        subText: "\uB300\uD45C\uC774\uC0AC",
        subTextConfig: text(50, "grid", serif, { bold: true }),
        innerRing: true,
        borderWidth: 7,
        physicalWidthMm: 18,
        physicalHeightMm: 18,
        regionVariant: "KR"
      });
    }
    add("rectangle", "\uC0AC\uC5C5\uC790\uBA85\uD310", "\uD55C\uBE5B\uC0C1\uC0AC", text(40, "line", sans, { bold: true }), {
      height: 182,
      color: blue,
      subText: "\uB300\uD45C \uAE40\uBBFC\uC218",
      subTextConfig: text(28, "line", sans),
      code: "\uC0AC\uC5C5\uC790\uB4F1\uB85D\uBC88\uD638 123-81-00000",
      codeConfig: text(20, "line", sans),
      physicalWidthMm: 58,
      physicalHeightMm: 33,
      regionVariant: "KR"
    });
    add("rectangle", "\uC8FC\uC18C\uC778", "\uD55C\uBE5B\uC0C1\uC0AC \uCD1D\uBB34\uD300", text(34, "line", sans, { bold: true }), {
      height: 182,
      color: black,
      subText: "\uC11C\uC6B8\uD2B9\uBCC4\uC2DC \uAC15\uB0A8\uAD6C \uD14C\uD5E4\uB780\uB85C 123",
      subTextConfig: text(22, "line", sans),
      physicalWidthMm: 58,
      physicalHeightMm: 33,
      regionVariant: "KR"
    });
    for (const [title, detail, color] of [["\uC811\uC218", "\uBB38\uC11C\uBC88\uD638 001", ink], ["\uBC1C\uC1A1", "\uCD1D\uBB34\uD300", blue]]) {
      add("rectangle", title + "\uC778", title, text(40, "line", sans, { bold: true }), {
        height: 182,
        subText: date,
        subTextConfig: text(30, "line", sans, { bold: true }),
        code: detail,
        color,
        physicalWidthMm: 48,
        physicalHeightMm: 27.3,
        regionVariant: "KR"
      });
    }
  }
  for (const department of catalog.departments) {
    add("oval", catalog.company + " \xB7 " + department, catalog.company, text(34, "upperArc", sans, { bold: true, inset: 10 }), {
      width: 400,
      height: 220,
      subText: department,
      subTextConfig: text(52, "line", sans, { bold: true }),
      code: ja ? "\u5370" : "\uC778",
      codeConfig: text(26, "lowerArc", sans, { bold: true, inset: 8 }),
      physicalWidthMm: 40,
      physicalHeightMm: 22,
      regionVariant: ja ? "JP" : "KR"
    });
  }
  for (const title of catalog.squares) {
    const hasNewline = title.includes("\n");
    const displayName = title.replace(/\n/g, "");
    add(
      "square",
      displayName,
      title,
      text(hasNewline ? 64 : 76, hasNewline ? "line" : ja ? "vertical" : "grid", serif, { bold: true, lineSpacing: 12 }),
      ja ? { physicalWidthMm: 21, physicalHeightMm: 21, regionVariant: "JP" } : { physicalWidthMm: 21, physicalHeightMm: 21, regionVariant: "KR" }
    );
  }
  for (const status of catalog.statuses) {
    const isWide = status.length > 3;
    add("rectangle", status, status, text(48, "line", sans, { bold: true }), {
      height: isWide ? 108 : 140,
      borderWidth: status === "\u81F3\u6025" ? 10 : 5,
      ...ja ? {} : {
        physicalWidthMm: isWide ? 48 : 40,
        physicalHeightMm: isWide ? 16.2 : 17.5,
        regionVariant: "KR"
      }
    });
  }
  add("circle", catalog.company + " \xB7 " + catalog.statuses[1], catalog.company, text(30, "line", sans, { bold: true }), {
    subText: catalog.statuses[1],
    subTextConfig: text(58, "line", sans, { bold: true }),
    ...ja ? {} : { physicalWidthMm: 24, physicalHeightMm: 24, regionVariant: "KR" }
  });
  add("triangle", catalog.inspection, catalog.inspection, text(74, "line", sans, { bold: true }), {
    height: 278,
    ...ja ? {} : { physicalWidthMm: 30, physicalHeightMm: 26.1, regionVariant: "KR" }
  });
  const sealScriptText = (fontSize, layout = "vertical") => ({ layout, fontFamily: "EBAS", fontSize, offsetY: 0, wordSpacing: 0, lineSpacing: 0 });
  const vermilion = "#cf3029";
  if (ja) {
    add("circle", "\u4E38\u5370\u30FB\u7BC6\u66F8\uFF08\u6731\u6587\uFF09", "\u9234\u6728", sealScriptText(82, "vertical"), { width: 240, height: 240, borderWidth: 6, color: vermilion, carvingStyle: "yang", distressed: true, physicalWidthMm: 12, physicalHeightMm: 12, regionVariant: "JP" });
    add("circle", "\u4E38\u5370\u30FB\u7BC6\u66F8\uFF08\u53E4\u5370\u98A8\uFF09", "\u9AD8\u6A4B", sealScriptText(82, "vertical"), { width: 240, height: 240, borderWidth: 6, color: vermilion, carvingStyle: "yang", distressed: true, physicalWidthMm: 12, physicalHeightMm: 12, regionVariant: "JP" });
    add("square", "\u89D2\u5370\u30FB\u7BC6\u66F8", "\u9752\u8449\u682A\u5F0F\u4F1A\u793E\u4E4B\u5370", sealScriptText(68, "vertical"), { color: vermilion, borderWidth: 6, carvingStyle: "yang", frameStyle: "single", distressed: true, physicalWidthMm: 21, physicalHeightMm: 21, regionVariant: "JP" });
    add("square", "\u767D\u6587\u89D2\u5370", "\u671D\u65E5\u5546\u4E8B\u4E4B\u5370", sealScriptText(74, "vertical"), { color: vermilion, borderWidth: 5, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 21, physicalHeightMm: 21, regionVariant: "JP" });
    add("square", "\u843D\u6B3E\u5370\u30FB\u767D\u6587", "\u548C\u656C\u6E05\u5BC2", sealScriptText(80, "vertical"), { color: vermilion, borderWidth: 5, carvingStyle: "yin", frameStyle: "grid", distressed: true, physicalWidthMm: 18, physicalHeightMm: 18, regionVariant: "JP" });
    add("square", "\u96C5\u53F7\u5370\u30FB\u6731\u6587", "\u96C5\u5370", sealScriptText(84, "vertical"), { color: vermilion, borderWidth: 6, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 18, physicalHeightMm: 18, regionVariant: "JP" });
    add("rectangle", "\u5F15\u9996\u5370", "\u98A8\u6708", sealScriptText(82, "column"), { width: 154, height: 320, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 12, physicalHeightMm: 24, regionVariant: "JP" });
    add("circle", "\u548C\u66A6\u65E5\u4ED8\u5370\uFF08\u4EE4\u548C\uFF09", "\u7D4C\u7406\u90E8", text(46, "line", sans, { bold: true }), {
      date: formatSealDate("R.M.D", today),
      dateConfig: text(34, "line", sans, { bold: true }),
      subText: "\u9234\u6728",
      subTextConfig: text(46, "line", sans, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "R.M.D",
      autoTodayDate: true,
      physicalWidthMm: 18,
      physicalHeightMm: 18,
      regionVariant: "JP"
    });
    add("rectangle", "\u8ABF\u5264\u6E08\uFF08\u65E5\u4ED8\u30FB\u85AC\u5264\u5E2B\uFF09", "\u8ABF\u5264\u6E08", text(38, "line", serif, { bold: true }), {
      width: 490,
      height: 280,
      color: blue,
      date,
      dateConfig: text(36, "line", "Arial", { color: ink, bold: true }),
      subText: "\u85AC\u5264\u5E2B\uFF1A________",
      subTextConfig: text(28, "line", serif, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "YYYY.MM.DD",
      autoTodayDate: true,
      physicalWidthMm: 45,
      physicalHeightMm: 26,
      regionVariant: "JP"
    });
    add("rectangle", "\u8535\u66F8\u5370\uFF08\u9752\u8449\u6587\u5EAB\uFF09", "\u9752\u8449\u6587\u5EAB\u8535\u66F8", sealScriptText(50, "column"), {
      width: 170,
      height: 360,
      borderWidth: 6,
      color: vermilion,
      carvingStyle: "yang",
      frameStyle: "outerBorder",
      distressed: true,
      physicalWidthMm: 15,
      physicalHeightMm: 32,
      regionVariant: "JP"
    });
    add("rectangle", "\u6255\u51FA\u56F3\u66F8\uFF08\u9664\u7C4D\uFF09", "\u6255\u51FA\u56F3\u66F8", text(46, "line", sans, { bold: true }), {
      width: 380,
      height: 140,
      color: black,
      physicalWidthMm: 38,
      physicalHeightMm: 14,
      regionVariant: "JP"
    });
    add("rectangle", "\u627F\u8A8D\u56F3", "\u627F\u8A8D\u56F3", text(48, "line", sans, { bold: true }), {
      width: 340,
      height: 140,
      color: blue,
      physicalWidthMm: 34,
      physicalHeightMm: 14,
      regionVariant: "JP"
    });
    add("circle", "\u65E5\u4ED8\u5370\uFF08\u897F\u66A62\u6841\u30FB\u30B7\u30E3\u30C1\u30CF\u30BF\u98A8\uFF09", "\u78BA\u8A8D", text(46, "line", sans, { bold: true }), {
      date: formatSealDate("YY.MM.DD", today),
      dateConfig: text(36, "line", sans, { bold: true }),
      subText: "\u4F50\u85E4",
      subTextConfig: text(46, "line", sans, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "YY.MM.DD",
      autoTodayDate: true,
      physicalWidthMm: 18,
      physicalHeightMm: 18,
      regionVariant: "JP"
    });
    add("circle", "\u65E5\u4ED8\u5370\uFF082\u884C\u90E8\u7F72\u30FBR8\u5F62\u5F0F\u30FB30mm\uFF09", "\u55B6\u696D\u4F01\u753B\n\u63A8\u9032\u90E8", text(34, "line", sans, { bold: true, lineSpacing: 4 }), {
      date: formatSealDate("R8.M.D", today),
      dateConfig: text(34, "line", sans, { bold: true }),
      subText: "\u9AD8\u6A4B",
      subTextConfig: text(44, "line", sans, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "R8.M.D",
      autoTodayDate: true,
      physicalWidthMm: 30,
      physicalHeightMm: 30,
      regionVariant: "JP"
    });
    add("circle", "\u4EE3\u7406\u5370\uFF08\u30C7\u30FC\u30BF\u5370\u30FB\u4EE3\uFF09", "\u55B6\u696D\u90E8\uFF08\u4EE3\uFF09", text(38, "line", sans, { bold: true }), {
      date: formatSealDate("R8.M.D", today),
      dateConfig: text(34, "line", sans, { bold: true }),
      subText: "\u7530\u4E2D",
      subTextConfig: text(44, "line", sans, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "R8.M.D",
      autoTodayDate: true,
      physicalWidthMm: 21,
      physicalHeightMm: 21,
      regionVariant: "JP"
    });
    for (const label of ["\u691C\u53CE", "\u53D7\u9818", "\u9818\u53CE\u6E08"]) {
      add("circle", `${label}\u5370\uFF08\u65E5\u4ED8\u5165\u308A\uFF09`, label, text(46, "line", sans, { bold: true }), {
        date: formatSealDate("R.M.D", today),
        dateConfig: text(34, "line", sans, { bold: true }),
        subText: "\u7D4C\u7406\u90E8",
        subTextConfig: text(40, "line", sans, { bold: true }),
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "R.M.D",
        autoTodayDate: true,
        physicalWidthMm: 24,
        physicalHeightMm: 24,
        regionVariant: "JP"
      });
    }
    add("rectangle", "\u6A2A\u5224\u30FB\u4F4F\u6240\u5370\uFF08\u30A4\u30F3\u30DC\u30A4\u30B9\u767B\u9332\u756A\u53F7\u5BFE\u5FDC\uFF09", "\u3012100-0001 \u6771\u4EAC\u90FD\u5343\u4EE3\u7530\u533A\u5343\u4EE3\u75301-1-1\n\u9752\u8449\u682A\u5F0F\u4F1A\u793E\nTEL 03-1234-5678 / FAX 03-1234-5679\n\u767B\u9332\u756A\u53F7\uFF1AT1234567890123", text(24, "line", serif, { bold: true, align: "left", lineSpacing: 8 }), {
      width: 600,
      height: 240,
      borderWidth: 4,
      color: black,
      physicalWidthMm: 60,
      physicalHeightMm: 24,
      regionVariant: "JP"
    });
    add("square", "\u4F1A\u793E\u89D2\u5370\uFF08\u9577\u793E\u540D\u30FB24mm\u4E8C\u91CD\u67A0\uFF09", "\u682A\u5F0F\u4F1A\u793E\u9752\u8449\u30C7\u30B8\u30BF\u30EB\u30BD\u30EA\u30E5\u30FC\u30B7\u30E7\u30F3\u30BA\u4E4B\u5370", text(52, "vertical", serif, { bold: true, lineSpacing: 6 }), {
      width: 340,
      height: 340,
      borderWidth: 7,
      frameStyle: "outerBorder",
      distressed: true,
      distressedIntensity: 35,
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "JP"
    });
    add("circle", "\u4F1A\u793E\u4E38\u5370\uFF08\u4E8C\u91CD\u4E38\u30FB\u793E\u5185\u78BA\u8A8D\u7528\uFF09", "\u9752\u8449\u682A\u5F0F\u4F1A\u793E", text(34, "upperArc", serif, { bold: true, wordSpacing: 14, inset: 12 }), {
      subText: "\u793E\u5370",
      subTextConfig: text(56, "vertical", serif, { bold: true }),
      code: "\u793E\u5185\u78BA\u8A8D\u7528",
      codeConfig: text(22, "lowerArc", serif, { bold: true, inset: 12 }),
      innerRing: true,
      borderWidth: 8,
      physicalWidthMm: 18,
      physicalHeightMm: 18,
      regionVariant: "JP"
    });
    add("circle", "\u59D3\u540D2\u5217\u8A8D\u5370\uFF08\u4F50\u85E4\u5065\uFF09", "\u4F50\u85E4\u5065\u4E00", text(82, "vertical", serif, { bold: true }), {
      borderWidth: 7,
      physicalWidthMm: 12,
      physicalHeightMm: 12,
      regionVariant: "JP"
    });
    add("oval", "\u5C0F\u5224\u578B\u8A02\u6B63\u5370\uFF086mm\uFF09", "\u4F50\u85E4", text(72, "column", serif, { bold: true }), {
      width: 140,
      height: 260,
      borderWidth: 6,
      physicalWidthMm: 6,
      physicalHeightMm: 10,
      regionVariant: "JP"
    });
    add("rectangle", "\u793E\u5185\u56DE\u89A7\u67A0\uFF084\u540D\u30FB\u7A1F\u8B70\u5370\u9451\u6B04\uFF09", "\u793E\u5185\u56DE\u89A7\u30FB\u78BA\u8A8D\u6B04", text(24, "line", sans, { bold: true }), {
      width: 340,
      height: 440,
      borderWidth: 5,
      color: black,
      tableRows: [
        { label: "\u793E\u9577", value: "" },
        { label: "\u90E8\u9577", value: "" },
        { label: "\u8AB2\u9577", value: "" },
        { label: "\u62C5\u5F53", value: "" }
      ],
      physicalWidthMm: 34,
      physicalHeightMm: 44,
      regionVariant: "JP"
    });
    for (const phrase of ["\u9818\u53CE\u66F8\u5728\u4E2D", "\u6CE8\u6587\u66F8\u5728\u4E2D", "\u5C65\u6B74\u66F8\u5728\u4E2D", "\u5951\u7D04\u66F8\u5728\u4E2D"]) {
      add("rectangle", "\u5728\u4E2D\u5370 \xB7 " + phrase, phrase, text(48, "column", sans, { bold: true }), {
        width: 110,
        height: 320,
        color: blue,
        physicalWidthMm: 11,
        physicalHeightMm: 32,
        regionVariant: "JP"
      });
    }
    for (const [label, color] of [
      ["\u63A7", blue],
      ["\u518D\u767A\u884C", ink],
      ["\u30B3\u30D4\u30FC\u53B3\u7981", ink],
      ["\u652F\u6255\u6E08", blue]
    ]) {
      add("rectangle", label, label, text(46, "line", sans, { bold: true }), {
        height: label.length > 3 ? 110 : 140,
        borderWidth: 6,
        color,
        physicalWidthMm: 32,
        physicalHeightMm: label.length > 3 ? 11 : 14,
        regionVariant: "JP"
      });
    }
    add("rectangle", "\u9023\u756A\u30B9\u30BF\u30F3\u30D7\uFF08No.0001 \u81EA\u52D5\u52A0\u7B97\uFF09", "\u53D7\u4ED8\u756A\u53F7", text(28, "line", sans, { bold: true }), {
      width: 360,
      height: 150,
      color: blue,
      code: "No.0001",
      codeConfig: text(38, "line", "Arial", { bold: true, color: ink }),
      serialPrefix: "No.",
      serialNumber: 1,
      serialDigits: 4,
      autoIncrementSerial: true,
      physicalWidthMm: 36,
      physicalHeightMm: 15,
      regionVariant: "JP"
    });
    add("circle", "\u30AB\u30BF\u30AB\u30CA\u8A8D\u5370\uFF08\u30B9\u30DF\u30B9\uFF09", "\u30B9\u30DF\u30B9", text(84, "column", sans, { bold: true }), {
      borderWidth: 7,
      physicalWidthMm: 12,
      physicalHeightMm: 12,
      regionVariant: "JP"
    });
    add("circle", "\u30AB\u30BF\u30AB\u30CA\u9577\u540D\u524D\u8A8D\u5370\uFF08\u30A2\u30EC\u30AD\u30B5\u30F3\u30C0\u30FC\uFF09", "\u30A2\u30EC\u30AD\u30B5\u30F3\u30C0\u30FC", text(64, "vertical", sans, { bold: true }), {
      borderWidth: 7,
      physicalWidthMm: 13.5,
      physicalHeightMm: 13.5,
      regionVariant: "JP"
    });
    add("circle", "\u5148\u751F\u3054\u8912\u7F8E\u30B9\u30BF\u30F3\u30D7 \xB7 \u306F\u306A\u307E\u308B", "\u306F\u306A\u307E\u308B", text(52, "line", sealFonts.ja.maru, { bold: true }), {
      date: formatSealDate("R.M.D", today),
      dateConfig: text(30, "line", sealFonts.ja.maru, { bold: true }),
      subText: "\u4F50\u85E4\u5148\u751F",
      subTextConfig: text(36, "line", sealFonts.ja.maru, { bold: true }),
      doubleOuterRing: true,
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "R.M.D",
      autoTodayDate: true,
      color: "#e53935",
      borderWidth: 8,
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "JP"
    });
    add("circle", "\u5148\u751F\u3054\u8912\u7F8E\u30B9\u30BF\u30F3\u30D7 \xB7 \u307F\u307E\u3057\u305F", "\u307F\u307E\u3057\u305F", text(52, "line", sealFonts.ja.maru, { bold: true }), {
      date: formatSealDate("R.M.D", today),
      dateConfig: text(30, "line", sealFonts.ja.maru, { bold: true }),
      subText: "\u62C5\u4EFB",
      subTextConfig: text(38, "line", sealFonts.ja.maru, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "R.M.D",
      autoTodayDate: true,
      color: "#cf3029",
      borderWidth: 7,
      physicalWidthMm: 21,
      physicalHeightMm: 21,
      regionVariant: "JP"
    });
    add("circle", "\u5148\u751F\u3054\u8912\u7F8E\u30B9\u30BF\u30F3\u30D7 \xB7 \u305F\u3044\u3078\u3093\u3088\u304F\u3067\u304D\u307E\u3057\u305F", "\u305F\u3044\u3078\u3093\n\u3088\u304F\u3067\u304D\u307E\u3057\u305F", text(34, "line", sealFonts.ja.maru, { bold: true, lineSpacing: 8 }), {
      doubleOuterRing: true,
      color: "#e53935",
      borderWidth: 8,
      physicalWidthMm: 28,
      physicalHeightMm: 28,
      regionVariant: "JP"
    });
    add("circle", "\u5148\u751F\u3054\u8912\u7F8E\u30B9\u30BF\u30F3\u30D7 \xB7 \u5408\u683C", "\u5408\u683C", text(96, "line", sealFonts.ja.maru, { bold: true }), {
      doubleOuterRing: true,
      color: "#e53935",
      borderWidth: 9,
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "JP"
    });
  } else {
    add("circle", "\uC804\uC11C \uC131\uBA85\uC778", "\u91D1\u654F\u79C0\u5370", sealScriptText(70, "vertical"), { width: 240, height: 240, borderWidth: 6, color: vermilion, carvingStyle: "yang", distressed: true, physicalWidthMm: 15, physicalHeightMm: 15, regionVariant: "KR" });
    add("square", "\uC804\uC11C \uC74C\uAC01\uC778", "\u674E\u745E\u598D\u5370", sealScriptText(82, "vertical"), { color: vermilion, borderWidth: 5, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 18, physicalHeightMm: 18, regionVariant: "KR" });
    add("square", "\uC804\uC11C \uC9C1\uC778", "\u4EE3\u8868\u7406\u4E8B\u4E4B\u5370", sealScriptText(78, "vertical"), { color: vermilion, borderWidth: 6, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 21, physicalHeightMm: 21, regionVariant: "KR" });
    add("square", "\uB099\uAD00 \uC74C\uAC01", "\u6E05\u98A8\u660E\u6708", sealScriptText(82, "vertical"), { color: vermilion, borderWidth: 5, carvingStyle: "yin", frameStyle: "grid", distressed: true, physicalWidthMm: 18, physicalHeightMm: 18, regionVariant: "KR" });
    add("rectangle", "\uB450\uC778", "\u58A8\u9999", sealScriptText(82, "column"), { width: 154, height: 320, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true, physicalWidthMm: 12, physicalHeightMm: 25, regionVariant: "KR" });
    add("rectangle", "\uC785\uACE0\uAC80\uC218 (\uBB3C\uB958)", "\uC785\uACE0\uAC80\uC218", text(38, "line", sans, { bold: true }), {
      width: 490,
      height: 280,
      color: blue,
      date,
      dateConfig: text(36, "line", "Arial", { color: ink, bold: true }),
      subText: "\uB2F4\uB2F9: ________",
      subTextConfig: text(28, "line", sans, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "YYYY.MM.DD",
      autoTodayDate: true,
      physicalWidthMm: 49,
      physicalHeightMm: 28,
      regionVariant: "KR"
    });
    add("rectangle", "\uC870\uC81C\uD544 (\uC57D\uAD6D)", "\uC870\uC81C\uD544", text(38, "line", sans, { bold: true }), {
      width: 490,
      height: 280,
      color: blue,
      date,
      dateConfig: text(36, "line", "Arial", { color: ink, bold: true }),
      subText: "\uC870\uC81C\uC57D\uC0AC: ________",
      subTextConfig: text(28, "line", sans, { bold: true }),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "YYYY.MM.DD",
      autoTodayDate: true,
      physicalWidthMm: 49,
      physicalHeightMm: 28,
      regionVariant: "KR"
    });
    add("rectangle", "\uC7A5\uC11C\uC778 (\uD55C\uBE5B\uBB38\uACE0)", "\uD55C\uBE5B\uBB38\uACE0\uC7A5\uC11C", text(48, "column", serif, { bold: true }), {
      width: 170,
      height: 360,
      borderWidth: 6,
      color: vermilion,
      carvingStyle: "yang",
      frameStyle: "outerBorder",
      distressed: true,
      physicalWidthMm: 15,
      physicalHeightMm: 31.8,
      regionVariant: "KR"
    });
    add("rectangle", "\uC81C\uC801\xB7\uD3D0\uAE30\uC778", "\uC81C\uC801 \xB7 \uD3D0\uAE30", text(44, "line", sans, { bold: true }), {
      width: 380,
      height: 140,
      color: black,
      physicalWidthMm: 38,
      physicalHeightMm: 14,
      regionVariant: "KR"
    });
    add("rectangle", "\uC900\uACF5\uB3C4\uBA74", "\uC900\uACF5\uB3C4\uBA74", text(46, "line", sans, { bold: true }), {
      width: 360,
      height: 140,
      color: ink,
      physicalWidthMm: 36,
      physicalHeightMm: 14,
      regionVariant: "KR"
    });
  }
  return result;
}
function englishTemplates(today = /* @__PURE__ */ new Date()) {
  const red = "#cf3029";
  const navy = "#173d8f";
  const blue = "#235598";
  const green = "#1b7a43";
  const black = "#242424";
  const todayStr = formatSealDate("MMM DD YYYY", today);
  const todayIso = formatSealDate("YYYY-MM-DD", today);
  const todayUk = formatSealDate("DD MMM YYYY", today);
  const text = (fontSize, layout = "line", fontFamily = "Arial", extra = {}) => ({
    layout,
    fontFamily,
    fontSize,
    offsetY: 0,
    wordSpacing: 1,
    ...extra
  });
  const items = [
    {
      nameKey: "dynamicApproved",
      name: 'APPROVED \xB7 Dynamic Date (2"\xD71")',
      type: "rectangle",
      config: {
        width: 510,
        height: 250,
        borderWidth: 8,
        color: green,
        borderColor: green,
        mainText: "APPROVED",
        date: todayStr,
        subText: "BY: J. SMITH",
        mainTextConfig: text(38, "line", "Arial", { bold: true }),
        dateConfig: text(34, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        physicalWidthMm: 51,
        physicalHeightMm: 25,
        dynamicDateFormat: "MMM DD YYYY",
        regionVariant: "US",
        serialPrefix: "NO. ",
        serialNumber: 1,
        serialDigits: 4
      }
    },
    {
      nameKey: "aecReview",
      name: 'AEC Drawing Review (3"\xD72")',
      type: "rectangle",
      config: {
        width: 608,
        height: 408,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "SHOP DRAWING / SUBMITTAL REVIEW",
        subText: "ARCHITECTURAL / ENGINEERING REVIEW",
        mainTextConfig: text(24, "line", "Arial", { bold: true }),
        subTextConfig: text(14, "line", "Arial"),
        codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          {
            label: "ACTION",
            value: "APPROVED",
            options: ["APPROVED", "APPROVED AS NOTED", "REVISE & RESUBMIT", "REJECTED"]
          },
          { label: "REV. / SHEET", value: "REV 02 \xB7 A-101" },
          { label: "REVIEWED BY", value: "{approver}" },
          { label: "DATE", value: todayStr },
          { label: "COMMENTS", value: "PROCEED TO FABRICATION" }
        ],
        disclaimerText: "Review is for general conformance with design intent only. Contractor remains responsible for field dimensions, means, methods, and coordination.",
        physicalWidthMm: 76,
        physicalHeightMm: 51,
        dynamicDateFormat: "MMM DD YYYY",
        autoUpdateDateOnStamp: true,
        regionVariant: "US"
      }
    },
    {
      nameKey: "apInvoiceCoding",
      name: 'AP Invoice Coding (2.5"\xD71.5")',
      type: "rectangle",
      config: {
        width: 576,
        height: 342,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "AP INVOICE CODING",
        subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(16),
        codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: navy, bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          { label: "GL CODE", value: "6210-00" },
          { label: "COST CENTER", value: "OPS-104" },
          { label: "PO #", value: "PO-2026-0842" },
          { label: "APPROVED BY", value: "A. TAYLOR" },
          { label: "DATE PAID", value: todayStr }
        ],
        physicalWidthMm: 64,
        physicalHeightMm: 38,
        dynamicDateFormat: "MMM DD YYYY",
        regionVariant: "US"
      }
    },
    {
      nameKey: "dynamicReceived",
      name: 'RECEIVED \xB7 Two-Tone Date (2"\xD71")',
      type: "rectangle",
      config: {
        width: 510,
        height: 250,
        borderWidth: 8,
        color: navy,
        borderColor: navy,
        mainText: "RECEIVED",
        date: todayStr,
        subText: "ACME CORP \xB7 ACCOUNTS",
        mainTextConfig: text(36, "line", "Arial", { bold: true }),
        dateConfig: text(34, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(22, "line", "Arial"),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        physicalWidthMm: 51,
        physicalHeightMm: 25,
        dynamicDateFormat: "MMM DD YYYY",
        regionVariant: "US",
        serialPrefix: "NO. ",
        serialNumber: 1,
        serialDigits: 4
      }
    },
    {
      nameKey: "dynamicPaid",
      name: 'PAID \xB7 Date & Ref (2"\xD71")',
      type: "rectangle",
      config: {
        width: 510,
        height: 250,
        borderWidth: 8,
        color: green,
        borderColor: green,
        mainText: "PAID",
        date: todayStr,
        subText: "REF / CHECK #: 4092",
        mainTextConfig: text(38, "line", "Arial", { bold: true }),
        dateConfig: text(32, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(22, "line", "Arial"),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        physicalWidthMm: 51,
        physicalHeightMm: 25,
        dynamicDateFormat: "MMM DD YYYY",
        regionVariant: "US",
        serialPrefix: "NO. ",
        serialNumber: 1,
        serialDigits: 4
      }
    },
    {
      nameKey: "receivedSignature",
      name: 'Received + Sign Line (1.5"\xD71.25")',
      type: "rectangle",
      config: {
        width: 380,
        height: 320,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "RECEIVED",
        date: todayStr,
        subText: "BY: ____________",
        mainTextConfig: text(36, "line", "Arial", { bold: true }),
        dateConfig: text(32, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(26, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        physicalWidthMm: 38,
        physicalHeightMm: 32,
        dynamicDateFormat: "MMM DD YYYY",
        regionVariant: "US"
      }
    },
    {
      nameKey: "returnAddress",
      name: 'Company Address Block (2.5"\xD71")',
      type: "rectangle",
      config: {
        width: 576,
        height: 225,
        borderWidth: 6,
        color: black,
        borderColor: black,
        mainText: "ACME HOLDINGS INC.\n350 FIFTH AVE, SUITE 4200\nNEW YORK, NY 10118\naccounts@acme-example.com",
        subText: "",
        mainTextConfig: text(24, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(20),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 64,
        physicalHeightMm: 25,
        regionVariant: "US"
      }
    },
    {
      nameKey: "commonSealAu",
      name: "Australian Common Seal \xB7 ACN",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 10,
        color: navy,
        borderColor: navy,
        mainText: "ACME HOLDINGS PTY LTD",
        subText: "COMMON SEAL",
        code: "ACN 123 456 789",
        mainTextConfig: text(24, "upperArc"),
        subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(22, "lowerArc"),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        innerRing: true,
        physicalWidthMm: 42,
        physicalHeightMm: 42,
        regionVariant: "AU"
      }
    },
    {
      nameKey: "companySealUk",
      name: "UK Company Seal \xB7 CRN",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 10,
        color: navy,
        borderColor: navy,
        mainText: "ACME HOLDINGS LTD",
        subText: "COMPANY SEAL",
        code: "CRN 12345678",
        mainTextConfig: text(25, "upperArc"),
        subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(22, "lowerArc"),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        innerRing: true,
        physicalWidthMm: 42,
        physicalHeightMm: 42,
        regionVariant: "UK"
      }
    },
    {
      nameKey: "companyWithCode",
      name: "US Corporate Seal \xB7 Delaware",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 9,
        color: navy,
        borderColor: navy,
        mainText: "ACME GLOBAL TECH INC.",
        subText: "CORPORATE SEAL\nDELAWARE",
        code: "INCORPORATED 2026",
        mainTextConfig: text(23, "upperArc", "Arial", { bold: true, inset: 12 }),
        subTextConfig: text(22, "line", "Arial", { bold: true, lineSpacing: 6 }),
        codeConfig: text(20, "lowerArc", "Arial", { bold: true, inset: 12 }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        doubleOuterRing: true,
        innerRing: true,
        physicalWidthMm: 42,
        physicalHeightMm: 42,
        regionVariant: "US"
      }
    },
    {
      nameKey: "contractWithCode",
      name: "Contract Verification Seal",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 9,
        color: navy,
        borderColor: navy,
        mainText: "ACME GLOBAL TECH INC.",
        subText: "CONTRACT\nVERIFIED",
        code: "NO. 2026-0188",
        mainTextConfig: text(23, "upperArc", "Arial", { bold: true, inset: 10 }),
        subTextConfig: text(24, "line", "Arial", { bold: true, lineSpacing: 6 }),
        codeConfig: text(20, "lowerArc", "Arial", { bold: true, inset: 10 }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        innerRing: true,
        physicalWidthMm: 42,
        physicalHeightMm: 42,
        regionVariant: "US"
      }
    },
    {
      nameKey: "company",
      name: "Corporate Seal \xB7 Classic",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 9,
        color: black,
        borderColor: black,
        mainText: "ACME HOLDINGS INC.",
        subText: "CORPORATE\nSEAL",
        code: "EST. 2026 \xB7 NEW YORK",
        mainTextConfig: text(24, "upperArc", "Arial", { bold: true, inset: 12 }),
        subTextConfig: text(25, "line", "Arial", { bold: true, lineSpacing: 6 }),
        codeConfig: text(20, "lowerArc", "Arial", { bold: true, inset: 12 }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        doubleOuterRing: true,
        innerRing: true,
        physicalWidthMm: 42,
        physicalHeightMm: 42,
        regionVariant: "US"
      }
    },
    {
      nameKey: "invoiceTaxId",
      name: "Invoice Seal \xB7 EIN",
      type: "oval",
      config: {
        width: 500,
        height: 300,
        borderWidth: 9,
        color: red,
        borderColor: red,
        mainText: "ACME GLOBAL CORP.",
        subText: "INVOICE",
        date: "EIN 91-8842010",
        mainTextConfig: text(28, "upperArc", "Arial", { bold: true }),
        subTextConfig: text(38, "line", "Arial", { bold: true }),
        codeConfig: text(20, "lowerArc", "Arial", { bold: true }),
        dateConfig: text(24, "line", "Arial", { bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 45,
        physicalHeightMm: 27,
        regionVariant: "US"
      }
    },
    {
      nameKey: "ovalCompany",
      name: "Oval Official Stamp",
      type: "oval",
      config: {
        width: 500,
        height: 300,
        borderWidth: 9,
        color: navy,
        borderColor: navy,
        mainText: "ACME GLOBAL CORP.",
        subText: "OFFICIAL",
        code: "VERIFIED",
        mainTextConfig: text(28, "upperArc", "Arial", { bold: true }),
        subTextConfig: text(38, "line", "Arial", { bold: true }),
        codeConfig: text(22, "lowerArc", "Arial", { bold: true }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 44,
        physicalWidthMm: 45,
        physicalHeightMm: 27,
        regionVariant: "US"
      }
    },
    {
      nameKey: "finance",
      name: "Finance Seal",
      type: "rectangle",
      config: {
        width: 360,
        height: 140,
        borderWidth: 6,
        color: blue,
        borderColor: blue,
        mainText: "FINANCE DEPT",
        subText: "AUTHORIZED",
        mainTextConfig: text(34, "line", "Arial", { bold: true }),
        subTextConfig: text(22, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 47,
        physicalHeightMm: 18
      }
    },
    {
      nameKey: "nameSquare",
      name: "Monogram Initials Stamp",
      type: "square",
      config: {
        width: 320,
        height: 320,
        borderWidth: 6,
        color: navy,
        borderColor: navy,
        mainText: "A.C.",
        subText: "",
        mainTextConfig: text(108, "line", 'Georgia, "Times New Roman", serif', { bold: true }),
        subTextConfig: text(24),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        frameStyle: "outerBorder",
        physicalWidthMm: 24,
        physicalHeightMm: 24,
        regionVariant: "US"
      }
    },
    {
      nameKey: "qualified",
      name: "QC Pass Stamp",
      type: "triangle",
      config: {
        width: 400,
        height: 346,
        borderWidth: 7,
        color: green,
        borderColor: green,
        mainText: "PASS",
        subText: "QC",
        mainTextConfig: text(50, "line", "Arial", { bold: true }),
        subTextConfig: text(30, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dividers: true,
        physicalWidthMm: 35,
        physicalHeightMm: 30
      }
    },
    {
      nameKey: "void",
      name: "VOID Stamp",
      type: "triangle",
      config: {
        width: 400,
        height: 346,
        borderWidth: 7,
        color: red,
        borderColor: red,
        mainText: "VOID",
        subText: "",
        mainTextConfig: text(58, "line", "Arial", { bold: true }),
        subTextConfig: text(24),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        inverted: true,
        physicalWidthMm: 35,
        physicalHeightMm: 30
      }
    },
    ...[
      { name: "CONFIDENTIAL", color: red },
      { name: "URGENT", color: red },
      { name: "DRAFT", color: black },
      { name: "SAMPLE", color: black },
      { name: "SURRENDERED", color: red },
      { name: "WITHDRAWN", color: black }
    ].map(({ name, color }) => ({
      nameKey: "",
      name,
      type: "rectangle",
      config: {
        width: 380,
        height: 140,
        borderWidth: 6,
        color,
        borderColor: color,
        mainText: name,
        subText: "",
        mainTextConfig: text(40, "line", "Arial", { bold: true }),
        subTextConfig: text(22),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 38,
        physicalHeightMm: 14
      }
    })),
    {
      nameKey: "",
      name: "FOR DEPOSIT ONLY \xB7 Bank Endorsement",
      type: "rectangle",
      config: {
        width: 560,
        height: 220,
        borderWidth: 6,
        color: navy,
        borderColor: navy,
        mainText: "FOR DEPOSIT ONLY\nACME HOLDINGS INC.\nACCOUNT # 000-1234-5678",
        subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true, lineSpacing: 8 }),
        subTextConfig: text(20),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 58,
        physicalHeightMm: 22,
        regionVariant: "US"
      }
    },
    {
      nameKey: "",
      name: "ISSUED FOR CONSTRUCTION (IFC)",
      type: "rectangle",
      config: {
        width: 520,
        height: 180,
        borderWidth: 8,
        color: red,
        borderColor: red,
        mainText: "ISSUED FOR CONSTRUCTION",
        subText: "IFC \xB7 REV 01",
        mainTextConfig: text(34, "line", "Arial", { bold: true }),
        subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 60,
        physicalHeightMm: 20,
        regionVariant: "US"
      }
    },
    {
      nameKey: "",
      name: "WAREHOUSE RECEIVED \xB7 QC Check",
      type: "rectangle",
      config: {
        width: 600,
        height: 380,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "WAREHOUSE RECEIVING",
        subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(16),
        codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          { label: "DATE RECEIVED", value: todayStr },
          { label: "QTY / CARTONS", value: "____ / ____" },
          { label: "CONDITION / TEMP", value: "[ ] INTACT  [ ] DAMAGED" },
          { label: "INSPECTED BY", value: "____________" }
        ],
        physicalWidthMm: 64,
        physicalHeightMm: 40,
        dynamicDateFormat: "MMM DD YYYY",
        regionVariant: "US"
      }
    },
    {
      nameKey: "",
      name: "EX LIBRIS \xB7 From the Library of",
      type: "rectangle",
      config: {
        width: 440,
        height: 260,
        borderWidth: 5,
        color: black,
        borderColor: black,
        mainText: "EX LIBRIS\nFROM THE LIBRARY OF\nALEXANDER CHEN",
        subText: "",
        mainTextConfig: text(26, "line", 'Georgia, "Times New Roman", serif', { bold: true, lineSpacing: 12 }),
        subTextConfig: text(20),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        frameStyle: "outerBorder",
        physicalWidthMm: 45,
        physicalHeightMm: 27,
        regionVariant: "US"
      }
    },
    // High-value industry & regional templates (Legal, ISO QC, Logistics, Trade, SG/IN/UAE)
    {
      nameKey: "",
      name: "EXHIBIT Sticker \xB7 Legal Auto-Increment",
      type: "rectangle",
      config: {
        width: 440,
        height: 220,
        borderWidth: 7,
        color: "#b45309",
        borderColor: "#b45309",
        mainText: "PLAINTIFF'S EXHIBIT",
        subText: "",
        code: "EXH-0001",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(18),
        codeConfig: text(42, "line", "Arial", { bold: true, color: black }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dividers: true,
        serialPrefix: "EXH-",
        serialNumber: 1,
        serialDigits: 4,
        autoIncrementSerial: true,
        physicalWidthMm: 44,
        physicalHeightMm: 22,
        regionVariant: "US"
      }
    },
    {
      nameKey: "",
      name: "ISO 9001 \xB7 CONTROLLED COPY",
      type: "rectangle",
      config: {
        width: 560,
        height: 280,
        borderWidth: 8,
        color: red,
        borderColor: red,
        mainText: "CONTROLLED COPY",
        date: todayIso,
        subText: "DOC CTRL \xB7 DO NOT DUPLICATE",
        mainTextConfig: text(34, "line", "Arial", { bold: true }),
        dateConfig: text(28, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(20, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "YYYY-MM-DD",
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 58,
        physicalHeightMm: 29,
        regionVariant: "US"
      }
    },
    {
      nameKey: "",
      name: "ISO 9001 \xB7 OBSOLETE / SUPERSEDED",
      type: "rectangle",
      config: {
        width: 540,
        height: 240,
        borderWidth: 8,
        color: red,
        borderColor: red,
        mainText: "OBSOLETE",
        date: todayIso,
        subText: "SUPERSEDED \xB7 REFERENCE ONLY",
        mainTextConfig: text(42, "line", "Arial", { bold: true }),
        dateConfig: text(26, "line", "Arial", { color: black, bold: true }),
        subTextConfig: text(20, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "YYYY-MM-DD",
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 54,
        physicalHeightMm: 24,
        regionVariant: "US"
      }
    },
    {
      nameKey: "",
      name: "BOL / POD \xB7 Received & Damage Disclaimer",
      type: "rectangle",
      config: {
        width: 640,
        height: 340,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "RECEIVED SUBJECT TO INSPECTION\nNO DAMAGE CLAIMS HONORED\nUNLESS NOTED AT TIME OF DELIVERY",
        date: todayStr,
        subText: "SIGN: ____________  PCS: ____",
        mainTextConfig: text(20, "line", "Arial", { bold: true, lineSpacing: 6 }),
        dateConfig: text(28, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(22, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "MMM DD YYYY",
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 66,
        physicalHeightMm: 35,
        regionVariant: "US"
      }
    },
    {
      nameKey: "",
      name: "CERTIFIED TRUE COPY \xB7 Legal / Admin",
      type: "rectangle",
      config: {
        width: 560,
        height: 320,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "CERTIFIED TRUE COPY",
        subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(16),
        codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: navy, bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          { label: "CERTIFIED BY", value: "{approver}" },
          { label: "DATE", value: todayUk },
          { label: "SIGNATURE", value: "____________" }
        ],
        dynamicDateFormat: "DD MMM YYYY",
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 58,
        physicalHeightMm: 33,
        regionVariant: "UK"
      }
    },
    {
      nameKey: "",
      name: "Commercial Invoice \xB7 Cross-Border Trade",
      type: "rectangle",
      config: {
        width: 600,
        height: 240,
        borderWidth: 6,
        color: navy,
        borderColor: navy,
        mainText: "ACME GLOBAL TRADING CO., LTD.\nFOR AND ON BEHALF OF\nAUTHORIZED SIGNATURE(S)",
        subText: "",
        mainTextConfig: text(23, "line", "Arial", { bold: true, lineSpacing: 10 }),
        subTextConfig: text(18),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        signatureLine: true,
        physicalWidthMm: 62,
        physicalHeightMm: 25,
        regionVariant: "HK"
      }
    },
    {
      nameKey: "",
      name: "Singapore Company Stamp \xB7 ACRA UEN",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 10,
        color: navy,
        borderColor: navy,
        mainText: "ACME ASIA PACIFIC PTE. LTD.",
        subText: "SINGAPORE",
        code: "UEN 202612345K",
        mainTextConfig: text(23, "upperArc", "Arial", { bold: true, inset: 12 }),
        subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(21, "lowerArc", "Arial", { bold: true, inset: 12 }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        innerRing: true,
        physicalWidthMm: 42,
        physicalHeightMm: 42,
        regionVariant: "UK"
      }
    },
    {
      nameKey: "",
      name: "Indian Company Seal \xB7 GSTIN & Signatory",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 10,
        color: navy,
        borderColor: navy,
        mainText: "ACME INDIA SOLUTIONS PVT. LTD.",
        subText: "AUTHORISED\nSIGNATORY",
        code: "GSTIN 27AAACA1234A1Z5",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, inset: 12 }),
        subTextConfig: text(21, "line", "Arial", { bold: true, lineSpacing: 6 }),
        codeConfig: text(19, "lowerArc", "Arial", { bold: true, inset: 12 }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        innerRing: true,
        physicalWidthMm: 42,
        physicalHeightMm: 42,
        regionVariant: "UK"
      }
    },
    {
      nameKey: "",
      name: "UAE / Dubai Company Stamp \xB7 TRN",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 10,
        color: navy,
        borderColor: navy,
        mainText: "ACME GULF TRADING L.L.C.",
        subText: "DUBAI, U.A.E.",
        code: "TRN 100123456789003",
        mainTextConfig: text(23, "upperArc", "Arial", { bold: true, inset: 12 }),
        subTextConfig: text(24, "line", "Arial", { bold: true }),
        codeConfig: text(19, "lowerArc", "Arial", { bold: true, inset: 12 }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        doubleOuterRing: true,
        innerRing: true,
        physicalWidthMm: 42,
        physicalHeightMm: 42,
        regionVariant: "UK"
      }
    },
    {
      nameKey: "",
      name: "PLAINTIFF'S EXHIBIT \xB7 Auto A\u2192Z Sticker",
      type: "rectangle",
      config: {
        width: 460,
        height: 220,
        borderWidth: 8,
        color: navy,
        borderColor: navy,
        mainText: "PLAINTIFF'S EXHIBIT",
        subText: "CASE NO. 2026-CV-00412",
        code: "EXH-A",
        mainTextConfig: text(30, "line", "Arial", { bold: true }),
        subTextConfig: text(18, "line", "Arial"),
        codeConfig: text(40, "line", "Arial", { bold: true, color: red }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        serialPrefix: "EXH-",
        serialNumber: 1,
        serialDigits: 1,
        serialMode: "alpha",
        autoIncrementSerial: true,
        physicalWidthMm: 51,
        physicalHeightMm: 24,
        regionVariant: "US"
      }
    },
    {
      nameKey: "",
      name: "CONFIDENTIAL \xB7 Attorneys' Eyes Only",
      type: "rectangle",
      config: {
        width: 580,
        height: 180,
        borderWidth: 8,
        color: red,
        borderColor: red,
        mainText: "CONFIDENTIAL",
        subText: "ATTORNEYS' EYES ONLY \u2014 SUBJECT TO PROTECTIVE ORDER",
        mainTextConfig: text(40, "line", "Arial", { bold: true }),
        subTextConfig: text(16, "line", "Arial", { bold: true }),
        codeConfig: text(16),
        dateConfig: text(16),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 64,
        physicalHeightMm: 20,
        regionVariant: "US"
      }
    },
    {
      nameKey: "",
      name: "ISO 9001 UNCONTROLLED COPY (+7d Obsolete)",
      type: "rectangle",
      config: {
        width: 600,
        height: 340,
        borderWidth: 7,
        color: red,
        borderColor: red,
        mainText: "UNCONTROLLED COPY",
        subText: "ISO 9001 / AS9100 DOCUMENT CONTROL",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        subTextConfig: text(15, "line", "Arial"),
        codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          { label: "STATUS", value: "UNCONTROLLED", options: ["CONTROLLED", "UNCONTROLLED", "OBSOLETE"] },
          { label: "PRINTED", value: "{date}" },
          { label: "OBSOLETE AFTER", value: "{date+7}" },
          { label: "ISSUED BY", value: "{approver}" }
        ],
        disclaimerText: "Verify latest revision in QMS master index prior to manufacturing or inspection use.",
        physicalWidthMm: 70,
        physicalHeightMm: 40,
        dynamicDateFormat: "YYYY-MM-DD",
        autoUpdateDateOnStamp: true,
        regionVariant: "US"
      }
    },
    {
      nameKey: "",
      name: "RELEASED FOR FABRICATION \xB7 QC",
      type: "rectangle",
      config: {
        width: 560,
        height: 220,
        borderWidth: 8,
        color: green,
        borderColor: green,
        mainText: "RELEASED FOR FABRICATION",
        date: todayIso,
        subText: "REV: 01 \xB7 QA: {approver}",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        dateConfig: text(28, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(20, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        physicalWidthMm: 64,
        physicalHeightMm: 25,
        dynamicDateFormat: "YYYY-MM-DD",
        autoUpdateDateOnStamp: true,
        regionVariant: "US"
      }
    },
    {
      nameKey: "",
      name: "AP 3-WAY MATCHED \xB7 Goods Received",
      type: "rectangle",
      config: {
        width: 580,
        height: 340,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "3-WAY MATCHED",
        subText: "ACCOUNTS PAYABLE / RECEIVING",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        subTextConfig: text(15, "line", "Arial"),
        codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: navy, bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          { label: "VERIFIED", value: "[\u2713] PO   [\u2713] RECEIPT   [\u2713] INVOICE" },
          { label: "PO #", value: "PO-2026-0001" },
          { label: "GL CODE", value: "5100-00" },
          { label: "APPROVED BY", value: "{approver}" },
          { label: "DATE", value: todayStr }
        ],
        physicalWidthMm: 64,
        physicalHeightMm: 38,
        dynamicDateFormat: "MMM DD YYYY",
        autoUpdateDateOnStamp: true,
        regionVariant: "US"
      }
    },
    {
      nameKey: "hkSignBarEn",
      name: "HK Authorized Signature Chop (64\xD724 mm \xB7 Blue)",
      type: "rectangle",
      config: {
        width: 640,
        height: 240,
        borderWidth: 6,
        color: "#123f8c",
        borderColor: "#123f8c",
        mainText: "For and on behalf of\nHARBOUR VIEW TRADING LIMITED",
        subText: "Authorized Signature(s)",
        mainTextConfig: text(22, "line", "Arial", { bold: true, lineSpacing: 8 }),
        subTextConfig: text(20, "line", "Arial"),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        signatureLine: true,
        physicalWidthMm: 64,
        physicalHeightMm: 24,
        regionVariant: "HK"
      }
    },
    {
      nameKey: "hkSignBarBilingual",
      name: "HK Bilingual Signature Chop (64\xD724 mm \xB7 Purple)",
      type: "rectangle",
      config: {
        width: 640,
        height: 240,
        borderWidth: 6,
        color: "#5b21b6",
        borderColor: "#5b21b6",
        mainText: "For and on behalf of\nHARBOUR VIEW TRADING LIMITED\n\u6D77\u666F\u8CBF\u6613\u6709\u9650\u516C\u53F8",
        subText: "Authorized Signature(s)",
        mainTextConfig: text(20, "line", sealFonts.zhTW.sans, { bold: true, lineSpacing: 5 }),
        subTextConfig: text(19, "line", "Arial"),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        signatureLine: true,
        physicalWidthMm: 64,
        physicalHeightMm: 24,
        regionVariant: "HK"
      }
    },
    {
      nameKey: "hkRoundChopEn",
      name: "HK Round Company Chop (\xD8 21 mm \xB7 Blue)",
      type: "circle",
      config: {
        width: 320,
        height: 320,
        borderWidth: 7,
        color: "#123f8c",
        borderColor: "#123f8c",
        doubleOuterRing: true,
        innerRing: true,
        mainText: "HARBOUR VIEW TRADING LIMITED",
        subText: "*",
        code: "\u6D77\u666F\u8CBF\u6613\u6709\u9650\u516C\u53F8",
        mainTextConfig: text(19, "upperArc", "Arial", { inset: 14, wordSpacing: 3 }),
        subTextConfig: text(40, "line", "Arial"),
        codeConfig: text(22, "lowerArc", sealFonts.zhTW.sans, { inset: 14, wordSpacing: 8 }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 21,
        physicalHeightMm: 21,
        regionVariant: "HK"
      }
    },
    {
      nameKey: "hkOvalChopEn",
      name: "HK Oval Company Chop (45\xD730 mm \xB7 Blue)",
      type: "oval",
      config: {
        width: 450,
        height: 300,
        borderWidth: 7,
        color: "#123f8c",
        borderColor: "#123f8c",
        doubleOuterRing: true,
        innerRing: true,
        mainText: "HARBOUR VIEW TRADING LIMITED",
        subText: "BR NO. 65432108",
        code: "\u6D77\u666F\u8CBF\u6613\u6709\u9650\u516C\u53F8",
        mainTextConfig: text(18, "upperArc", "Arial", { inset: 14, wordSpacing: 2, bold: true }),
        subTextConfig: text(18, "line", "Arial", { bold: true }),
        codeConfig: text(21, "lowerArc", sealFonts.zhTW.sans, { inset: 14, wordSpacing: 6, bold: true }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 45,
        physicalHeightMm: 30,
        regionVariant: "HK"
      }
    },
    {
      nameKey: "hkCertifiedTrueCopyEn",
      name: "HK Certified True Copy Stamp (60\xD734 mm)",
      type: "rectangle",
      config: {
        width: 600,
        height: 340,
        borderWidth: 6,
        color: "#123f8c",
        borderColor: "#123f8c",
        mainText: "CERTIFIED TRUE COPY",
        subText: "",
        mainTextConfig: text(24, "line", "Arial", { bold: true }),
        subTextConfig: text(16),
        codeConfig: text(16),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          { label: "DATE", value: "{date}" },
          { label: "SIGNED", value: "" },
          { label: "CAPACITY", value: "Director / Company Secretary" }
        ],
        dynamicDateFormat: "DD/MM/YYYY",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 60,
        physicalHeightMm: 34,
        regionVariant: "HK"
      }
    },
    {
      name: "US LLC Seal \xB7 Serrated",
      type: "circle",
      config: {
        width: 440,
        height: 440,
        borderWidth: 5,
        color: black,
        borderColor: black,
        mainText: "APEX VENTURES LLC",
        subText: "LIMITED LIABILITY COMPANY\nORGANIZED 2026",
        code: "DELAWARE",
        date: "OFFICIAL SEAL",
        mainTextConfig: text(22, "upperArc", "Georgia", { bold: true, inset: 29, wordSpacing: 2 }),
        subTextConfig: text(21, "line", "Georgia", { bold: true, lineSpacing: 8 }),
        codeConfig: text(22, "lowerArc", "Georgia", { bold: true, inset: 31, wordSpacing: 3 }),
        dateConfig: text(17, "line", "Georgia", { bold: true, offsetY: 4 }),
        centerIcon: "none",
        centerIconSize: 48,
        doubleOuterRing: true,
        outerRingStyle: "serrated",
        outerRingTeeth: 76,
        innerRing: true,
        innerRingRatio: 0.63,
        innerRingStyle: "double",
        ringSeparators: "stars",
        physicalWidthMm: 41.28,
        physicalHeightMm: 41.28,
        lockPhysicalSize: true,
        regionVariant: "US"
      }
    },
    {
      name: "Gold Certificate Foil Seal",
      type: "circle",
      config: {
        width: 440,
        height: 440,
        borderWidth: 5,
        color: "#c59624",
        borderColor: "#c59624",
        mainText: "CERTIFICATE OF ACHIEVEMENT",
        subText: "EXCELLENCE",
        code: "EXCELLENCE & DISTINCTION",
        date: "2026",
        mainTextConfig: text(21, "upperArc", "Georgia", { bold: true, inset: 30, wordSpacing: 2 }),
        subTextConfig: text(27, "line", "Georgia", { bold: true, lineSpacing: 8 }),
        codeConfig: text(21, "lowerArc", "Georgia", { bold: true, inset: 32, wordSpacing: 2 }),
        dateConfig: text(20, "line", "Georgia", { bold: true, offsetY: 4 }),
        centerIcon: "none",
        centerIconSize: 48,
        carvingStyle: "yin",
        doubleOuterRing: true,
        outerRingStyle: "serrated",
        outerRingTeeth: 64,
        innerRing: true,
        innerRingRatio: 0.62,
        innerRingStyle: "double",
        ringSeparators: "stars",
        physicalWidthMm: 50.8,
        physicalHeightMm: 50.8,
        lockPhysicalSize: true,
        regionVariant: "US"
      }
    },
    {
      name: "USCIS Certified Translation",
      type: "circle",
      config: {
        width: 440,
        height: 440,
        borderWidth: 6,
        color: navy,
        borderColor: navy,
        mainText: "CERTIFIED TRANSLATION",
        subText: "LINGUA BRIDGE TRANSLATIONS\nSPANISH \u2192 ENGLISH",
        code: "USCIS 8 CFR \xA7 103.2(b)(3)",
        date: "ATA #274812",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, inset: 26, wordSpacing: 2 }),
        subTextConfig: text(21, "line", "Arial", { bold: true, lineSpacing: 8 }),
        codeConfig: text(20, "lowerArc", "Arial", { bold: true, inset: 28, wordSpacing: 2 }),
        dateConfig: text(16, "line", "Arial", { bold: true, offsetY: 4 }),
        centerIcon: "none",
        centerIconSize: 48,
        doubleOuterRing: true,
        outerRingStyle: "solid",
        innerRing: true,
        innerRingRatio: 0.64,
        innerRingStyle: "solid",
        ringSeparators: "stars",
        physicalWidthMm: 44.45,
        physicalHeightMm: 44.45,
        lockPhysicalSize: true,
        regionVariant: "US"
      }
    },
    {
      name: "Certified True Copy \xB7 Box",
      type: "rectangle",
      config: {
        width: 520,
        height: 300,
        borderWidth: 6,
        color: navy,
        borderColor: navy,
        mainText: "CERTIFIED TRUE COPY OF THE ORIGINAL",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true }),
        subTextConfig: text(18),
        codeConfig: text(16),
        dateConfig: text(16),
        centerIcon: "none",
        centerIconSize: 40,
        tableRows: [
          { label: "CERTIFIED BY", value: "J. HARRISON, FCA" },
          { label: "CAPACITY", value: "CHARTERED ACCOUNTANT" },
          { label: "DATE", value: "{date}" },
          { label: "SIGNATURE", value: "" }
        ],
        dynamicDateFormat: "DD MMM YYYY",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 63.5,
        physicalHeightMm: 36.6,
        lockPhysicalSize: true,
        regionVariant: "UK"
      }
    },
    {
      name: "Bilingual CN/EN Corporate Seal",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 9,
        color: red,
        borderColor: red,
        mainText: "ACME INTERNATIONAL TRADING CO., LTD.",
        innerRingText: "\u827E\u514B\u56FD\u9645\u8D38\u6613\u6709\u9650\u516C\u53F8",
        subText: "",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, wordSpacing: 1 }),
        innerRingTextConfig: text(27, "upperArc", "SimSun", { wordSpacing: 3 }),
        subTextConfig: text(24),
        codeConfig: text(18, "lowerArc"),
        dateConfig: text(18),
        innerRing: true,
        innerRingRatio: 0.67,
        centerIcon: "star",
        centerIconSize: 52,
        physicalWidthMm: 42,
        physicalHeightMm: 42
      }
    },
    {
      name: "Scalloped Banner Stamp \xB7 PATENTED",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 9,
        color: blue,
        borderColor: blue,
        mainText: "PATENTED  PATENTED",
        subText: "PATENTED",
        code: "PATENTED  PATENTED",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
        subTextConfig: text(52, "line", "Arial", { bold: true, wordSpacing: 4 }),
        codeConfig: text(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
        dateConfig: text(18),
        outerRingStyle: "scalloped",
        bannerStyle: "tilted",
        centerIcon: "none",
        centerIconSize: 48,
        distressed: true,
        physicalWidthMm: 42,
        physicalHeightMm: 42
      }
    },
    {
      name: "Serrated Badge \xB7 CERTIFIED",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 9,
        color: red,
        borderColor: red,
        mainText: "QUALITY CONTROL",
        subText: "CERTIFIED",
        code: "QUALITY CONTROL",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
        subTextConfig: text(50, "line", "Arial", { bold: true, wordSpacing: 4 }),
        codeConfig: text(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
        dateConfig: text(18),
        outerRingStyle: "serratedBand",
        bannerStyle: "horizontal",
        bannerVariant: "solidFill",
        centerIcon: "crown",
        centerIconSize: 44,
        distressed: true,
        physicalWidthMm: 42,
        physicalHeightMm: 42
      }
    },
    {
      name: "Star-Ring Banner \xB7 INCREASE",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 9,
        color: red,
        borderColor: red,
        mainText: "INCREASE  INCREASE",
        subText: "INCREASE",
        code: "INCREASE  INCREASE",
        mainTextConfig: text(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
        subTextConfig: text(52, "line", "Arial", { bold: true, wordSpacing: 4 }),
        codeConfig: text(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
        dateConfig: text(18),
        outerRingStyle: "starRing",
        bannerStyle: "tilted",
        bannerVariant: "borderless",
        centerIcon: "none",
        centerIconSize: 48,
        distressed: true,
        physicalWidthMm: 42,
        physicalHeightMm: 42
      }
    },
    {
      name: "Shield Badge \xB7 QUALITY VERIFIED",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 9,
        color: navy,
        borderColor: navy,
        mainText: "QUALITY ASSURANCE",
        subText: "VERIFIED",
        mainTextConfig: text(19, "upperArc", "Arial", { bold: true, wordSpacing: 1 }),
        subTextConfig: text(44, "line", "Arial", { bold: true, wordSpacing: 3 }),
        codeConfig: text(18, "lowerArc"),
        dateConfig: text(18),
        outerRingStyle: "shield",
        bannerStyle: "horizontal",
        bannerVariant: "solidFill",
        centerIcon: "shieldCheck",
        centerIconSize: 42,
        physicalWidthMm: 42,
        physicalHeightMm: 42
      }
    },
    {
      name: "Diamond QC \xB7 PASSED",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 9,
        color: green,
        borderColor: green,
        mainText: "",
        subText: "QC PASSED",
        mainTextConfig: text(20, "upperArc", "Arial", { bold: true }),
        subTextConfig: text(42, "line", "Arial", { bold: true, wordSpacing: 2 }),
        codeConfig: text(18, "lowerArc"),
        dateConfig: text(18),
        outerRingStyle: "diamond",
        bannerStyle: "horizontal",
        bannerVariant: "doubleLine",
        centerIcon: "shieldCheck",
        centerIconSize: 40,
        physicalWidthMm: 42,
        physicalHeightMm: 42
      }
    }
  ];
  return items.map((item, idx) => ({
    id: 4e3 + idx,
    name: item.name,
    nameKey: item.nameKey || void 0,
    type: item.type,
    config: item.config,
    createdAt: today.toISOString(),
    updatedAt: today.toISOString()
  }));
}
function germanTemplates(today = /* @__PURE__ */ new Date()) {
  const navy = "#173d8f";
  const red = "#cf3029";
  const green = "#1b7a43";
  const black = "#1f2937";
  const todayDe = formatSealDate("DD.MM.YYYY", today);
  const text = (fontSize, layout = "line", fontFamily = "Arial", extra = {}) => ({
    layout,
    fontFamily,
    fontSize,
    offsetY: 0,
    wordSpacing: 0,
    ...extra
  });
  const items = [
    {
      nameKey: "kontierungsstempel",
      name: "Kontierungsstempel (60\xD740 mm)",
      type: "rectangle",
      config: {
        width: 600,
        height: 400,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "KONTIERUNGSSTEMPEL",
        subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(16),
        codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          { label: "Konto / Gegenkonto", value: "4980 / 1200" },
          { label: "Kostenstelle", value: "KST-204" },
          { label: "Betrag (EUR)", value: "1.250,00 \u20AC" },
          { label: "Gepr\xFCft / Freigabe", value: "[\u2713] Sachlich & Rechnerisch" },
          { label: "Datum / K\xFCrzel", value: `${todayDe} \xB7 M.S.` }
        ],
        physicalWidthMm: 60,
        physicalHeightMm: 40,
        dynamicDateFormat: "DD.MM.YYYY",
        regionVariant: "DE"
      }
    },
    {
      nameKey: "kontierungsstempelPro",
      name: "Rechnungspr\xFCfung Pro (74\xD748 mm)",
      type: "rectangle",
      config: {
        width: 666,
        height: 432,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "RECHNUNGSPR\xDCFUNG",
        subText: "",
        mainTextConfig: text(26, "line", "Arial", { bold: true }),
        subTextConfig: text(16),
        codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: navy, bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          { label: "Belegdatum", value: todayDe },
          { label: "Konto", value: "4930" },
          { label: "Gegenkonto", value: "70001" },
          { label: "Kostenstelle", value: "100 \xB7 Verwaltung" },
          { label: "Netto / MwSt", value: "840,34 \u20AC / 19 %" },
          { label: "Freigegeben", value: "[\u2713] A. Weber" }
        ],
        physicalWidthMm: 74,
        physicalHeightMm: 48,
        dynamicDateFormat: "DD.MM.YYYY",
        regionVariant: "DE"
      }
    },
    {
      nameKey: "eingangsstempel",
      name: "Eingangsstempel Blau/Rot (49\xD728 mm)",
      type: "rectangle",
      config: {
        width: 490,
        height: 280,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "MUSTER GMBH",
        date: todayDe,
        subText: "EINGEGANGEN",
        mainTextConfig: text(30, "line", "Arial", { bold: true }),
        dateConfig: text(36, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(28, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        physicalWidthMm: 49,
        physicalHeightMm: 28,
        dynamicDateFormat: "DD.MM.YYYY",
        regionVariant: "DE",
        serialPrefix: "Nr. ",
        serialNumber: 1,
        serialDigits: 4
      }
    },
    {
      nameKey: "firmenstempelDe",
      name: "Firmenstempel Deutschland (58\xD722 mm)",
      type: "rectangle",
      config: {
        width: 580,
        height: 220,
        borderWidth: 6,
        color: black,
        borderColor: black,
        mainText: "Muster GmbH\nMusterstra\xDFe 12 \xB7 10115 Berlin\nTel. 030 1234567 \xB7 info@muster-gmbh.de\nHRB 12345 B \xB7 Amtsgericht Charlottenburg\nUSt-IdNr. DE123456789",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(20),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 58,
        physicalHeightMm: 22,
        regionVariant: "DE"
      }
    },
    {
      nameKey: "firmenstempelDeCompact",
      name: "Firmenstempel Kompakt \xB7 Ohne Rahmen (47\xD718 mm)",
      type: "rectangle",
      config: {
        width: 470,
        height: 180,
        borderWidth: 0,
        color: navy,
        borderColor: navy,
        mainText: "Muster GmbH\nMusterstra\xDFe 12\n10115 Berlin\nTel. 030 1234567",
        subText: "",
        mainTextConfig: text(24, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(18),
        codeConfig: text(16),
        dateConfig: text(16),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 47,
        physicalHeightMm: 18,
        regionVariant: "DE"
      }
    },
    {
      nameKey: "firmenstempelAt",
      name: "Firmenstempel \xD6sterreich (57\xD721 mm)",
      type: "rectangle",
      config: {
        width: 570,
        height: 210,
        borderWidth: 6,
        color: black,
        borderColor: black,
        mainText: "Beispiel GmbH\nK\xE4rntner Stra\xDFe 10 \xB7 1010 Wien\nTel. +43 1 1234567 \xB7 beispiel.at\nFN 123456a \xB7 HG Wien \xB7 UID ATU12345678",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 7 }),
        subTextConfig: text(20),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 57,
        physicalHeightMm: 21,
        regionVariant: "AT"
      }
    },
    {
      nameKey: "firmenstempelCh",
      name: "Firmenstempel Schweiz (58\xD722 mm)",
      type: "rectangle",
      config: {
        width: 580,
        height: 220,
        borderWidth: 6,
        color: navy,
        borderColor: navy,
        mainText: "Helvetia Consulting AG\nBahnhofstrasse 42 \xB7 8001 Z\xFCrich\nTel. +41 44 123 45 67 \xB7 helvetia.ch\nCHE-123.456.789 MWST",
        subText: "",
        mainTextConfig: text(23, "line", "Arial", { bold: true, align: "left", lineSpacing: 7 }),
        subTextConfig: text(20),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 58,
        physicalHeightMm: 22,
        regionVariant: "CH"
      }
    },
    {
      nameKey: "praxisstempel",
      name: "Praxisstempel (58\xD722 mm)",
      type: "rectangle",
      config: {
        width: 580,
        height: 220,
        borderWidth: 6,
        color: navy,
        borderColor: navy,
        mainText: "Dr. med. Anna Weber\nFach\xE4rztin f\xFCr Allgemeinmedizin\nHauptstra\xDFe 8 \xB7 80331 M\xFCnchen\nTel. 089 1234567 \xB7 BSNR 00 000 00 00",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 7 }),
        subTextConfig: text(20),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 58,
        physicalHeightMm: 22,
        regionVariant: "DE"
      }
    },
    {
      nameKey: "bezahltDatum",
      name: "BEZAHLT am \xB7 Datum (47\xD718 mm)",
      type: "rectangle",
      config: {
        width: 470,
        height: 180,
        borderWidth: 7,
        color: green,
        borderColor: green,
        mainText: "BEZAHLT",
        date: `am ${todayDe}`,
        subText: "",
        mainTextConfig: text(34, "line", "Arial", { bold: true }),
        dateConfig: text(24, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(20),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        physicalWidthMm: 47,
        physicalHeightMm: 18,
        dynamicDateFormat: "DD.MM.YYYY",
        regionVariant: "DE"
      }
    },
    ...[
      { key: "geprueft", name: "GEPR\xDCFT", color: navy },
      { key: "freigegeben", name: "FREIGEGEBEN", color: green },
      { key: "gebucht", name: "GEBUCHT", color: navy },
      { key: "kopieDe", name: "KOPIE", color: red },
      { key: "entwurfDe", name: "ENTWURF", color: black }
    ].map(({ key, name, color }) => ({
      nameKey: key,
      name: `${name} (47\xD718 mm)`,
      type: "rectangle",
      config: {
        width: 470,
        height: 180,
        borderWidth: 7,
        color,
        borderColor: color,
        mainText: name,
        subText: "",
        mainTextConfig: text(42, "line", "Arial", { bold: true }),
        subTextConfig: text(20),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 47,
        physicalHeightMm: 18,
        regionVariant: "DE"
      }
    })),
    {
      nameKey: "rundstempelDe",
      name: "Firmen-Rundstempel (\xD8 40 mm)",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 10,
        color: navy,
        borderColor: navy,
        mainText: "MUSTER GMBH",
        subText: "BERLIN",
        code: "UST-IDNR. DE123456789",
        mainTextConfig: text(28, "upperArc", "Arial", { bold: true }),
        subTextConfig: text(26, "line", "Arial", { bold: true }),
        codeConfig: text(22, "lowerArc", "Arial", { bold: true }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        innerRing: true,
        physicalWidthMm: 40,
        physicalHeightMm: 40,
        regionVariant: "DE"
      }
    },
    {
      nameKey: "",
      name: "Wareneingangsstempel \xB7 Pr\xFCfung (66\xD745 mm)",
      type: "rectangle",
      config: {
        width: 660,
        height: 450,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "WARENEINGANG \xB7 PR\xDCFUNG",
        subText: "",
        mainTextConfig: text(24, "line", "Arial", { bold: true }),
        subTextConfig: text(16),
        codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          { label: "Eingangsdatum", value: todayDe },
          { label: "Verpackung i.O.", value: "[ ] Ja   [ ] Nein" },
          { label: "Ware vollst\xE4ndig", value: "[ ] Ja   [ ] Mangel:" },
          { label: "Gepr\xFCft / K\xFCrzel", value: "____________" }
        ],
        physicalWidthMm: 66,
        physicalHeightMm: 45,
        dynamicDateFormat: "DD.MM.YYYY",
        regionVariant: "DE"
      }
    },
    ...[
      { name: "FERTIGUNG FREIGEGEBEN", color: green, w: 540, mm: 54 },
      { name: "NUR ZUR INFORMATION", color: navy, w: 540, mm: 54 },
      { name: "AUSGESCHIEDEN", color: black, w: 470, mm: 47 }
    ].map(({ name, color, w, mm }) => ({
      nameKey: "",
      name: `${name} (${mm}\xD718 mm)`,
      type: "rectangle",
      config: {
        width: w,
        height: 180,
        borderWidth: 7,
        color,
        borderColor: color,
        mainText: name,
        subText: "",
        mainTextConfig: text(30, "line", "Arial", { bold: true }),
        subTextConfig: text(20),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: mm,
        physicalHeightMm: 18,
        regionVariant: "DE"
      }
    }))
  ];
  return items.map((item, idx) => ({
    id: 5e3 + idx,
    name: item.name,
    nameKey: item.nameKey,
    type: item.type,
    config: item.config,
    createdAt: today.toISOString(),
    updatedAt: today.toISOString()
  }));
}
function frenchTemplates(today = /* @__PURE__ */ new Date()) {
  const navy = "#173d8f";
  const red = "#cf3029";
  const green = "#1b7a43";
  const black = "#1f2937";
  const todayFr = formatSealDate("DD/MM/YYYY", today);
  const text = (fontSize, layout = "line", fontFamily = "Arial", extra = {}) => ({
    layout,
    fontFamily,
    fontSize,
    offsetY: 0,
    wordSpacing: 0,
    ...extra
  });
  const items = [
    {
      nameKey: "cachetSocieteFr",
      name: "Cachet Commercial France (58\xD722 mm)",
      type: "rectangle",
      config: {
        width: 580,
        height: 220,
        borderWidth: 6,
        color: navy,
        borderColor: navy,
        mainText: "SOCI\xC9T\xC9 EXEMPLE SAS\nSAS au capital de 10 000 \u20AC\n12 Rue de la Paix \xB7 75002 Paris\nSIRET 123 456 789 00012 \xB7 RCS Paris\nTVA FR12123456789 \xB7 Code APE 6201Z",
        subText: "",
        mainTextConfig: text(21, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(18),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 58,
        physicalHeightMm: 22,
        regionVariant: "FR"
      }
    },
    {
      nameKey: "cachetSocieteFrGrand",
      name: "Cachet Complet NAF/APE 2025 (60\xD733 mm)",
      type: "rectangle",
      config: {
        width: 600,
        height: 330,
        borderWidth: 6,
        color: navy,
        borderColor: navy,
        mainText: "SOCI\xC9T\xC9 EXEMPLE SAS\nSAS au capital de 50 000 \u20AC\n12 Rue de la Paix \xB7 75002 Paris\nT\xE9l. 01 42 68 55 00 \xB7 contact@exemple.fr\nSIRET 123 456 789 00012 \xB7 RCS Paris\nTVA Intracom. FR12123456789\nCode APE / NAF 2025 : 62.01Y",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 7 }),
        subTextConfig: text(18),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 60,
        physicalHeightMm: 33,
        regionVariant: "FR"
      }
    },
    {
      nameKey: "cachetBelgique",
      name: "Cachet Belgique BCE 1XXX (58\xD722 mm)",
      type: "rectangle",
      config: {
        width: 580,
        height: 220,
        borderWidth: 6,
        color: navy,
        borderColor: navy,
        mainText: "EXEMPLE SRL\nAvenue Louise 54 \xB7 1050 Bruxelles\nBCE 1001.234.567\nTVA BE1001.234.567\ncontact@exemple.be",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(18),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 58,
        physicalHeightMm: 22,
        regionVariant: "BE"
      }
    },
    {
      nameKey: "cachetBelgique0",
      name: "Cachet Belgique BCE 0XXX (58\xD722 mm)",
      type: "rectangle",
      config: {
        width: 580,
        height: 220,
        borderWidth: 6,
        color: black,
        borderColor: black,
        mainText: "EXEMPLE SA\nRue Royale 12 \xB7 1000 Bruxelles\nBCE 0899.123.456\nTVA BE0899.123.456\ncontact@exemple.be",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(18),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 58,
        physicalHeightMm: 22,
        regionVariant: "BE"
      }
    },
    {
      nameKey: "cachetQuebec",
      name: "Cachet Qu\xE9bec Inc./Lt\xE9e (58\xD722 mm)",
      type: "rectangle",
      config: {
        width: 580,
        height: 220,
        borderWidth: 6,
        color: navy,
        borderColor: navy,
        mainText: "ENTREPRISE EXEMPLE INC.\n1000 Rue Saint-Jacques\nMontr\xE9al (QC) H3C 1G7\nT\xE9l. 514-555-0199",
        subText: "",
        mainTextConfig: text(23, "line", "Arial", { bold: true, align: "left", lineSpacing: 7 }),
        subTextConfig: text(18),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 58,
        physicalHeightMm: 22,
        regionVariant: "QC"
      }
    },
    {
      nameKey: "tamponRecuLe",
      name: "Tampon RE\xC7U LE Bicolore (49\xD728 mm)",
      type: "rectangle",
      config: {
        width: 490,
        height: 280,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "RE\xC7U LE",
        date: todayFr,
        subText: "SOCI\xC9T\xC9 EXEMPLE",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        dateConfig: text(34, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(26, "line", "Arial", { bold: true }),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        physicalWidthMm: 49,
        physicalHeightMm: 28,
        dynamicDateFormat: "DD/MM/YYYY",
        regionVariant: "FR",
        serialPrefix: "N\xB0 ",
        serialNumber: 1,
        serialDigits: 4
      }
    },
    {
      nameKey: "tamponBonPourAccord",
      name: "BON POUR ACCORD \xB7 Devis (49\xD728 mm)",
      type: "rectangle",
      config: {
        width: 490,
        height: 280,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "BON POUR ACCORD",
        date: todayFr,
        subText: "Signature :",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        dateConfig: text(30, "line", "Arial", { color: red, bold: true }),
        subTextConfig: text(24, "line", "Arial"),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        physicalWidthMm: 49,
        physicalHeightMm: 28,
        dynamicDateFormat: "DD/MM/YYYY",
        regionVariant: "FR"
      }
    },
    {
      nameKey: "tamponPayeLe",
      name: "Tampon PAY\xC9 LE (49\xD728 mm)",
      type: "rectangle",
      config: {
        width: 490,
        height: 280,
        borderWidth: 7,
        color: green,
        borderColor: green,
        mainText: "PAY\xC9 LE",
        date: todayFr,
        subText: "R\xE9f. : VIR-2026-01",
        mainTextConfig: text(30, "line", "Arial", { bold: true }),
        dateConfig: text(32, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(22, "line", "Arial"),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        physicalWidthMm: 49,
        physicalHeightMm: 28,
        dynamicDateFormat: "DD/MM/YYYY",
        regionVariant: "FR",
        serialPrefix: "N\xB0 ",
        serialNumber: 1,
        serialDigits: 4
      }
    },
    {
      nameKey: "tamponComptabilise",
      name: "Grille COMPTABILIS\xC9 (60\xD740 mm)",
      type: "rectangle",
      config: {
        width: 600,
        height: 400,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "COMPTABILIS\xC9",
        subText: "",
        mainTextConfig: text(28, "line", "Arial", { bold: true }),
        subTextConfig: text(16),
        codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          { label: "Journal", value: "AC \xB7 Achats" },
          { label: "Compte", value: "606100" },
          { label: "Date", value: todayFr },
          { label: "Montant TTC", value: "1 200,00 \u20AC" },
          { label: "Visa", value: "J.D." }
        ],
        physicalWidthMm: 60,
        physicalHeightMm: 40,
        dynamicDateFormat: "DD/MM/YYYY",
        regionVariant: "FR"
      }
    },
    {
      nameKey: "cachetMicroEntrepreneur",
      name: "Micro-Entrepreneur \xB7 Sans Cadre (47\xD718 mm)",
      type: "rectangle",
      config: {
        width: 470,
        height: 180,
        borderWidth: 0,
        color: black,
        borderColor: black,
        mainText: "Jean Dupont \xB7 Micro-entrepreneur\n24 Rue Victor Hugo \xB7 69002 Lyon\nSIRET 987 654 321 00018\nCode APE 7022Z",
        subText: "",
        mainTextConfig: text(22, "line", "Arial", { bold: true, align: "left", lineSpacing: 6 }),
        subTextConfig: text(18),
        codeConfig: text(16),
        dateConfig: text(16),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 47,
        physicalHeightMm: 18,
        regionVariant: "FR"
      }
    },
    {
      nameKey: "cachetAssociation1901",
      name: "Association Loi 1901 \xB7 RNA (47\xD718 mm)",
      type: "rectangle",
      config: {
        width: 470,
        height: 180,
        borderWidth: 5,
        color: navy,
        borderColor: navy,
        mainText: "ASSOCIATION EXEMPLE\nAssociation loi 1901\n10 Place Bellecour \xB7 69002 Lyon\nRNA W691000000",
        subText: "",
        mainTextConfig: text(20, "line", "Arial", { bold: true, align: "left", lineSpacing: 5 }),
        subTextConfig: text(18),
        codeConfig: text(16),
        dateConfig: text(16),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 47,
        physicalHeightMm: 18,
        regionVariant: "FR"
      }
    },
    ...[
      { key: "payeFr", name: "PAY\xC9", color: green },
      { key: "comptabiliseFr", name: "COMPTABILIS\xC9", color: navy },
      { key: "confidentielFr", name: "CONFIDENTIEL", color: red },
      { key: "copieFr", name: "COPIE", color: red },
      { key: "urgentFr", name: "URGENT", color: red },
      { key: "brouillonFr", name: "BROUILLON", color: black }
    ].map(({ key, name, color }) => ({
      nameKey: key,
      name: `${name} (47\xD718 mm)`,
      type: "rectangle",
      config: {
        width: 470,
        height: 180,
        borderWidth: 7,
        color,
        borderColor: color,
        mainText: name,
        subText: "",
        mainTextConfig: text(40, "line", "Arial", { bold: true }),
        subTextConfig: text(20),
        codeConfig: text(18),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        physicalWidthMm: 47,
        physicalHeightMm: 18,
        regionVariant: "FR"
      }
    })),
    {
      nameKey: "cachetRondFr",
      name: "Cachet Rond Soci\xE9t\xE9 (\xD8 45 mm)",
      type: "circle",
      config: {
        width: 400,
        height: 400,
        borderWidth: 10,
        color: navy,
        borderColor: navy,
        mainText: "SOCI\xC9T\xC9 EXEMPLE SAS",
        subText: "PARIS",
        code: "SIRET 123 456 789 00012",
        mainTextConfig: text(25, "upperArc", "Arial", { bold: true }),
        subTextConfig: text(26, "line", "Arial", { bold: true }),
        codeConfig: text(21, "lowerArc", "Arial", { bold: true }),
        dateConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        innerRing: true,
        physicalWidthMm: 45,
        physicalHeightMm: 45,
        regionVariant: "FR"
      }
    },
    {
      nameKey: "",
      name: "R\xC9CEPTIONN\xC9 \xB7 Contr\xF4le Colis (58\xD736 mm)",
      type: "rectangle",
      config: {
        width: 580,
        height: 360,
        borderWidth: 7,
        color: navy,
        borderColor: navy,
        mainText: "R\xC9CEPTIONN\xC9 \xB7 CONTR\xD4LE",
        subText: "",
        mainTextConfig: text(24, "line", "Arial", { bold: true }),
        subTextConfig: text(16),
        codeConfig: text(16),
        dateConfig: text(18, "line", "Arial", { color: red, bold: true }),
        centerIcon: "none",
        centerIconSize: 48,
        tableRows: [
          { label: "Date", value: todayFr },
          { label: "Colis / Quantit\xE9", value: "____ / ____" },
          { label: "\xC9tat / Anomalie", value: "[ ] Conforme  [ ] Pr\xE9ciser :" },
          { label: "Visa r\xE9ception", value: "____________" }
        ],
        physicalWidthMm: 58,
        physicalHeightMm: 36,
        dynamicDateFormat: "DD/MM/YYYY",
        regionVariant: "FR"
      }
    },
    {
      nameKey: "",
      name: "ACQUITT\xC9 \xB7 Facture Sold\xE9e (49\xD728 mm)",
      type: "rectangle",
      config: {
        width: 490,
        height: 280,
        borderWidth: 7,
        color: green,
        borderColor: green,
        mainText: "ACQUITT\xC9",
        date: todayFr,
        subText: "Mode : Virement / CB",
        mainTextConfig: text(34, "line", "Arial", { bold: true }),
        dateConfig: text(30, "line", "Arial", { color: green, bold: true }),
        subTextConfig: text(22, "line", "Arial"),
        codeConfig: text(18),
        centerIcon: "none",
        centerIconSize: 48,
        dateBand: true,
        dividers: true,
        physicalWidthMm: 49,
        physicalHeightMm: 28,
        dynamicDateFormat: "DD/MM/YYYY",
        regionVariant: "FR"
      }
    },
    ...[
      { name: "BON POUR EX\xC9CUTION (BPE)", color: red, w: 540 },
      { name: "PILON \xB7 SORTI DES COLLECTIONS", color: black, w: 560 }
    ].map(({ name, color, w }) => {
      const mm = Math.round(w / 10);
      return {
        nameKey: "",
        name: `${name} (${mm}\xD718 mm)`,
        type: "rectangle",
        config: {
          width: w,
          height: 180,
          borderWidth: 7,
          color,
          borderColor: color,
          mainText: name,
          subText: "",
          mainTextConfig: text(28, "line", "Arial", { bold: true }),
          subTextConfig: text(20),
          codeConfig: text(18),
          dateConfig: text(18),
          centerIcon: "none",
          centerIconSize: 48,
          physicalWidthMm: mm,
          physicalHeightMm: 18,
          regionVariant: "FR"
        }
      };
    })
  ];
  return items.map((item, idx) => ({
    id: 6e3 + idx,
    name: item.name,
    nameKey: item.nameKey,
    type: item.type,
    config: item.config,
    createdAt: today.toISOString(),
    updatedAt: today.toISOString()
  }));
}

// src/lib/seal-templates.ts
var company = "\u8D85\u7EA7\u9177\u70AB\u79D1\u6280\u6709\u9650\u516C\u53F8";
var companyTC = "\u8D85\u7D1A\u9177\u70AB\u79D1\u6280\u6709\u9650\u516C\u53F8";
var number = "1234567890102";
var taxId = "9142XXXXXXXXXX88";
function defaultChinesePhysicalMm(type, width, height, preset) {
  if (preset.physicalWidthMm && preset.physicalHeightMm) {
    return {
      physicalWidthMm: preset.physicalWidthMm,
      physicalHeightMm: preset.physicalHeightMm
    };
  }
  let wMm;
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
    wMm = preset.portrait ? preset.fontFamily === "EBAS" ? 12 : 22 : 40;
  }
  const aspect = width > 0 ? height / width : 1;
  return {
    physicalWidthMm: wMm,
    physicalHeightMm: Number((wMm * aspect).toFixed(1))
  };
}
function templates(type, presets) {
  return presets.map((p) => {
    const curved = type === "circle" || type === "oval";
    const width = p.width ?? (type === "oval" ? 500 : p.portrait ? p.fontFamily === "EBAS" ? 154 : 240 : p.fontFamily === "EBAS" ? 320 : 400);
    const height = p.height ?? (type === "oval" ? 300 : type === "rectangle" ? p.portrait ? p.fontFamily === "EBAS" ? 320 : 360 : 160 : type === "triangle" ? 346 : p.fontFamily === "EBAS" ? 320 : 400);
    const defaultFont = p.fontFamily ?? "SimSun";
    const text = (fontSize, layout, fontFamily = defaultFont) => ({ fontSize, fontFamily, layout, offsetY: 0, wordSpacing: 0 });
    const mainLayout = p.column ? "column" : p.vertical ? "vertical" : curved ? "upperArc" : "line";
    const mainFontSize = p.fontSize ?? (curved ? 36 : p.vertical ? p.portrait ? 42 : 86 : 52);
    const color = p.color ?? "#cf3029";
    const { physicalWidthMm, physicalHeightMm } = defaultChinesePhysicalMm(type, width, height, p);
    return {
      name: p.name,
      nameKey: p.nameKey,
      type,
      config: {
        width,
        height,
        borderWidth: p.borderWidth ?? (curved ? 10 : 6),
        color,
        borderColor: color,
        mainText: p.main ?? company,
        subText: p.sub ?? "",
        code: p.code,
        date: p.detail,
        mainTextConfig: { ...text(mainFontSize, mainLayout), wordSpacing: p.fontFamily === "EBAS" ? 0 : curved ? 5 : 2 },
        subTextConfig: text(curved ? 30 : 32, "line"),
        codeConfig: text(20, curved ? "lowerArc" : "line", "Arial"),
        dateConfig: text(18, "line", "Arial"),
        centerIcon: p.star ? "star" : "none",
        centerIconSize: 52,
        inverted: p.inverted,
        dividers: type === "triangle" && Boolean(p.sub),
        carvingStyle: p.carvingStyle,
        frameStyle: p.frameStyle,
        distressed: p.distressed,
        physicalWidthMm,
        physicalHeightMm
      },
      createdAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
  });
}
function buildChineseTemplates(traditional) {
  const t = (sc, tc) => traditional ? tc : sc;
  const comp = traditional ? companyTC : company;
  const vermilion = "#cf3029";
  const todayDot = formatSealDate("YYYY.MM.DD", /* @__PURE__ */ new Date());
  return [
    ...templates("circle", [
      { nameKey: "contractWithCode", name: t("\u5408\u540C\u7AE0 \xB7 \u5E26\u7F16\u53F7", "\u5408\u7D04\u7AE0 \xB7 \u5E36\u7DE8\u865F"), main: comp, sub: t("\u5408\u540C\u4E13\u7528\u7AE0", "\u5408\u7D04\u5C08\u7528\u7AE0"), code: number, star: true },
      { nameKey: "contract", name: t("\u5408\u540C\u4E13\u7528\u7AE0", "\u5408\u7D04\u5C08\u7528\u7AE0"), main: comp, sub: t("\u5408\u540C\u4E13\u7528\u7AE0", "\u5408\u7D04\u5C08\u7528\u7AE0"), star: true },
      { nameKey: "companyWithCode", name: t("\u516C\u53F8\u7AE0 \xB7 \u5E26\u7F16\u53F7", "\u516C\u53F8\u7AE0 \xB7 \u5E36\u7DE8\u865F"), main: comp, code: number, star: true },
      { nameKey: "company", name: "\u516C\u53F8\u516C\u7AE0", main: comp, star: true },
      { nameKey: "roundLeisureYang", name: t("\u5706\u5F62\u95F2\u7AE0", "\u5713\u5F62\u9592\u7AE0"), main: t("\u6E05\u98CE", "\u6E05\u98A8"), vertical: true, fontFamily: "EBAS", fontSize: 84, width: 240, height: 240, borderWidth: 8, color: vermilion, carvingStyle: "yang", distressed: true },
      { nameKey: "roundLeisureYin", name: t("\u767D\u6587\u5706\u7AE0", "\u767D\u6587\u5713\u7AE0"), main: "\u5409\u7965", vertical: true, fontFamily: "EBAS", fontSize: 84, width: 240, height: 240, borderWidth: 8, color: vermilion, carvingStyle: "yin", distressed: true }
    ]),
    ...templates("oval", [
      { nameKey: "invoiceTaxId", name: t("\u53D1\u7968\u7AE0 \xB7 \u7A0E\u53F7", "\u767C\u7968\u7AE0 \xB7 \u7A05\u865F"), main: comp, sub: t("\u53D1\u7968\u4E13\u7528\u7AE0", "\u767C\u7968\u5C08\u7528\u7AE0"), detail: taxId, height: 375 },
      { nameKey: "invoiceTaxIdCode", name: t("\u53D1\u7968\u7AE0 \xB7 \u7A0E\u53F7\u4E0E\u7F16\u53F7", "\u767C\u7968\u7AE0 \xB7 \u7A05\u865F\u8207\u7DE8\u865F"), main: comp, sub: t("\u53D1\u7968\u4E13\u7528\u7AE0", "\u767C\u7968\u5C08\u7528\u7AE0"), detail: taxId, code: number, height: 375 },
      { nameKey: "ovalContractWithCode", name: t("\u692D\u5706\u5408\u540C\u7AE0 \xB7 \u5E26\u7F16\u53F7", "\u6A62\u5713\u5408\u540C\u7AE0 \xB7 \u5E36\u7DE8\u865F"), main: comp, sub: t("\u5408\u540C\u4E13\u7528\u7AE0", "\u5408\u540C\u5C08\u7528\u7AE0"), code: number, star: true },
      { nameKey: "ovalContract", name: t("\u692D\u5706\u5408\u540C\u7AE0", "\u6A62\u5713\u5408\u540C\u7AE0"), main: comp, sub: t("\u5408\u540C\u4E13\u7528\u7AE0", "\u5408\u540C\u5C08\u7528\u7AE0"), star: true },
      { nameKey: "ovalCompanyWithCode", name: t("\u692D\u5706\u516C\u53F8\u7AE0 \xB7 \u5E26\u7F16\u53F7", "\u6A62\u5713\u516C\u53F8\u7AE0 \xB7 \u5E36\u7DE8\u865F"), main: comp, code: number, star: true },
      { nameKey: "ovalCompany", name: t("\u692D\u5706\u516C\u53F8\u7AE0", "\u6A62\u5713\u516C\u53F8\u7AE0"), main: comp, star: true }
    ]),
    ...templates("triangle", [
      { nameKey: "inspection", name: t("\u68C0\u9A8C\u7AE0", "\u6AA2\u9A57\u7AE0"), main: t("\u68C0", "\u6AA2") },
      { nameKey: "void", name: t("\u4F5C\u5E9F\u7AE0", "\u4F5C\u5EE2\u7AE0"), main: t("\u4F5C\u5E9F", "\u4F5C\u5EE2"), inverted: true },
      { nameKey: "qualified", name: "\u5408\u683C\u7AE0", main: "\u5408\u683C", sub: t("\u8D28\u68C0\u5458", "\u8CEA\u6AA2\u54E1") },
      { nameKey: "invertedQualified", name: "\u5012\u4E09\u89D2\u5408\u683C\u7AE0", main: "\u5408\u683C", sub: t("\u8D28\u68C0\u5458", "\u8CEA\u6AA2\u54E1"), inverted: true },
      { nameKey: "qcDate", name: t("\u8D28\u68C0\u65E5\u671F\u7AE0", "\u8CEA\u6AA2\u65E5\u671F\u7AE0"), main: "QC", sub: "\u4E0D\u5408\u683C", detail: todayDot },
      { nameKey: "qcInspectorCode", name: t("\u8D28\u68C0\u5458\u7F16\u53F7\u7AE0", "\u8CEA\u6AA2\u54E1\u7DE8\u865F\u7AE0"), main: "\u5408\u683C", sub: t("\u8D28\u68C0\u5458", "\u8CEA\u6AA2\u54E1"), code: "01", inverted: true }
    ]),
    ...templates("square", [
      { nameKey: "nameSquare", name: "\u59D3\u540D\u65B9\u7AE0", main: "\u67D0\u67D0\u67D0\u5370", vertical: true },
      { nameKey: "nameSquareWithCode", name: t("\u59D3\u540D\u65B9\u7AE0 \xB7 \u5E26\u7F16\u53F7", "\u59D3\u540D\u65B9\u7AE0 \xB7 \u5E36\u7DE8\u865F"), main: "\u67D0\u67D0\u67D0\u5370", vertical: true, code: number },
      { nameKey: "sealScriptYang", name: t("\u7BC6\u4F53\u6731\u6587", "\u7BC6\u9AD4\u6731\u6587"), main: t("\u9648\u660E\u4E4B\u5370", "\u9673\u660E\u4E4B\u5370"), vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "single", distressed: true },
      { nameKey: "sealScriptYin", name: t("\u7BC6\u4F53\u767D\u6587", "\u7BC6\u9AD4\u767D\u6587"), main: t("\u6797\u6E05\u98CE\u5370", "\u6797\u6E05\u98A8\u5370"), vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true },
      { nameKey: "sealScriptThreeChar", name: "\u4E09\u5B57\u540D\u7AE0", main: t("\u6C88\u6587\u6E0A", "\u6C88\u6587\u6DF5"), vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "single", distressed: true },
      { nameKey: "sealScriptFirm", name: "\u5546\u884C\u65B9\u7AE0", main: t("\u660E\u8FDC\u5546\u884C\u4E4B\u5370", "\u660E\u9060\u5546\u884C\u4E4B\u5370"), vertical: true, fontFamily: "EBAS", fontSize: 68, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true },
      { nameKey: "sealScriptGrid", name: t("\u53E4\u5370\u754C\u683C", "\u53E4\u5370\u754C\u683C"), main: t("\u4E66\u753B\u73CD\u8D4F\u5370", "\u66F8\u756B\u73CD\u8CDE\u5370"), vertical: true, fontFamily: "EBAS", fontSize: 72, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "grid", distressed: true },
      { nameKey: "sealScriptAuspicious", name: t("\u5409\u8BED\u767D\u6587", "\u5409\u8A9E\u767D\u6587"), main: "\u5409\u7965\u5982\u610F", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "grid", distressed: true },
      { nameKey: "sealScriptSignature", name: t("\u4E66\u753B\u843D\u6B3E", "\u66F8\u756B\u843D\u6B3E"), main: t("\u9759\u89C2\u81EA\u5F97", "\u975C\u89C0\u81EA\u5F97"), vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true }
    ]),
    ...templates("rectangle", [
      { nameKey: "nameStrip", name: t("\u59D3\u540D\u6761\u7AE0", "\u59D3\u540D\u689D\u7AE0"), main: "\u67D0\u67D0\u67D0" },
      { nameKey: "phoneStrip", name: t("\u7535\u8BDD\u6761\u7AE0", "\u96FB\u8A71\u689D\u7AE0"), main: "\u67D0\u67D0\u67D0", code: t("\u7535\u8BDD:1234567890102", "\u96FB\u8A71:1234567890102") },
      { nameKey: "finance", name: t("\u8D22\u52A1\u4E13\u7528\u7AE0", "\u8CA1\u52D9\u5C08\u7528\u7AE0"), main: comp + t("\u8D22\u52A1\u4E13\u7528\u7AE0", "\u8CA1\u52D9\u5C08\u7528\u7AE0"), vertical: true, portrait: true },
      { nameKey: "financeWithCode", name: t("\u8D22\u52A1\u7AE0 \xB7 \u5E26\u7F16\u53F7", "\u8CA1\u52D9\u7AE0 \xB7 \u5E36\u7DE8\u865F"), main: comp + t("\u8D22\u52A1\u4E13\u7528\u7AE0", "\u8CA1\u52D9\u5C08\u7528\u7AE0"), vertical: true, portrait: true, code: number },
      { nameKey: "leisureRectYin", name: "\u5F15\u9996\u767D\u6587", main: t("\u6E05\u98CE", "\u6E05\u98A8"), column: true, portrait: true, fontFamily: "EBAS", fontSize: 74, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true },
      { nameKey: "leisureRectYang", name: t("\u5F15\u9996\u95F2\u7AE0", "\u5F15\u9996\u9592\u7AE0"), main: "\u5F97\u5927\u81EA\u5728", column: true, portrait: true, width: 128, height: 320, fontFamily: "EBAS", fontSize: 64, borderWidth: 5, color: vermilion, carvingStyle: "yang", frameStyle: "single", distressed: true }
    ]),
    // 高频行业印章（工程、报关物流、财务出纳、图书档案）
    ...[
      {
        name: t("\u7AE3\u5DE5\u56FE\u7AE0\uFF0880\xD750 mm\uFF09", "\u5DE5\u7A0B\u7AE3\u5DE5\u5716\u7AE0\uFF0880\xD750 mm\uFF09"),
        type: "rectangle",
        config: {
          width: 640,
          height: 400,
          borderWidth: 6,
          color: "#cf3029",
          borderColor: "#cf3029",
          mainText: t("\u7AE3\u5DE5\u56FE", "\u7AE3\u5DE5\u5716"),
          subText: "",
          mainTextConfig: { fontSize: 28, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
          subTextConfig: { fontSize: 16, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 48,
          tableRows: [
            { label: t("\u65BD\u5DE5\u5355\u4F4D", "\u627F\u9020\u5EE0\u5546"), value: comp },
            { label: t("\u7F16\u5236\u4EBA / \u6280\u672F\u8D1F\u8D23\u4EBA", "\u7DE8\u88FD\u4EBA / \u6280\u5E2B"), value: t("\u5F20\u5DE5 / \u674E\u5DE5", "\u9673\u5DE5 / \u6797\u6280\u5E2B") },
            { label: t("\u76D1\u7406\u5DE5\u7A0B\u5E08", "\u76E3\u9020\u5DE5\u7A0B\u5E2B"), value: t("\u738B\u5DE5", "\u9EC3\u6280\u5E2B") },
            { label: t("\u603B\u76D1\u7406\u5DE5\u7A0B\u5E08", "\u76E3\u9020\u4E3B\u7BA1"), value: t("\u8D75\u603B\u76D1", "\u5433\u4E3B\u7BA1") },
            { label: t("\u7AE3\u5DE5\u65E5\u671F", "\u7AE3\u5DE5\u65E5\u671F"), value: todayDot }
          ],
          physicalWidthMm: 80,
          physicalHeightMm: 50
        }
      },
      {
        name: t("\u56FE\u7EB8\u62A5\u5BA1\u4E13\u7528\u7AE0\uFF0870\xD749 mm\uFF09", "\u5716\u8AAA\u9001\u5BE9\u5C08\u7528\u7AE0\uFF0870\xD749 mm\uFF09"),
        type: "rectangle",
        config: {
          width: 560,
          height: 392,
          borderWidth: 6,
          color: "#173d8f",
          borderColor: "#173d8f",
          mainText: t("\u56FE\u7EB8\u62A5\u5BA1\u4E13\u7528\u7AE0", "\u5716\u8AAA\u9001\u5BE9\u5C08\u7528\u7AE0"),
          subText: "",
          mainTextConfig: { fontSize: 24, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
          subTextConfig: { fontSize: 16, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 48,
          tableRows: [
            { label: t("\u8BBE\u8BA1\u5355\u4F4D", "\u8A2D\u8A08\u55AE\u4F4D"), value: comp },
            { label: t("\u8D44\u8D28\u7B49\u7EA7", "\u767B\u8A18\u5B57\u865F"), value: t("\u5EFA\u7B51\u5DE5\u7A0B\u7532\u7EA7", "\u7532\u7D1A\u5DE5\u7A0B\u9867\u554F") },
            { label: t("\u8BC1\u4E66\u7F16\u53F7", "\u8B49\u66F8\u7DE8\u865F"), value: "A142008812" },
            { label: t("\u6709\u6548\u671F / \u65E5\u671F", "\u6709\u6548\u671F\u9650"), value: "2028.12.31" }
          ],
          physicalWidthMm: 70,
          physicalHeightMm: 49
        }
      },
      {
        name: t("\u62A5\u5173\u4E13\u7528\u7AE0\uFF0850\xD736 mm\uFF09", "\u5831\u95DC\u5C08\u7528\u7AE0\uFF0850\xD736 mm\uFF09"),
        type: "oval",
        config: {
          width: 500,
          height: 360,
          borderWidth: 9,
          color: "#173d8f",
          borderColor: "#173d8f",
          mainText: comp,
          subText: t("\u62A5\u5173\u4E13\u7528\u7AE0", "\u5831\u95DC\u5C08\u7528\u7AE0"),
          code: "1101960088",
          mainTextConfig: { fontSize: 28, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 4 },
          subTextConfig: { fontSize: 28, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2 },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 48,
          physicalWidthMm: 50,
          physicalHeightMm: 36
        }
      },
      {
        name: t("\u51FA\u5165\u5E93\u6838\u9A8C\u7AE0", "\u8CA8\u904B\u9A57\u6536\u7C3D\u6536\u7AE0"),
        type: "rectangle",
        config: {
          width: 490,
          height: 280,
          borderWidth: 7,
          color: "#173d8f",
          borderColor: "#173d8f",
          mainText: t("\u9A8C\u6536\u5165\u5E93", "\u9A57\u6536\u7C3D\u6536"),
          date: todayDot,
          subText: t("\u4ED3\u7BA1\u590D\u6838\uFF1A________", "\u9EDE\u6536\u4EBA\u54E1\uFF1A________"),
          mainTextConfig: { fontSize: 32, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
          dateConfig: { fontSize: 32, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0, color: "#cf3029", bold: true },
          subTextConfig: { fontSize: 22, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 48,
          dateBand: true,
          dividers: true,
          dynamicDateFormat: "YYYY.MM.DD",
          autoTodayDate: true,
          physicalWidthMm: 49,
          physicalHeightMm: 28
        }
      },
      {
        name: t("\u73B0\u91D1\u6536\u8BAB", "\u73FE\u91D1\u6536\u8A16"),
        type: "rectangle",
        config: {
          width: 380,
          height: 140,
          borderWidth: 6,
          color: "#cf3029",
          borderColor: "#cf3029",
          mainText: t("\u73B0\u91D1\u6536\u8BAB", "\u73FE\u91D1\u6536\u8A16"),
          subText: "",
          mainTextConfig: { fontSize: 46, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
          subTextConfig: { fontSize: 20, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 48,
          physicalWidthMm: 38,
          physicalHeightMm: 14
        }
      },
      {
        name: t("\u5DF2\u62A5\u9500", "\u5DF2\u5831\u92B7"),
        type: "rectangle",
        config: {
          width: 340,
          height: 140,
          borderWidth: 6,
          color: "#1b7a43",
          borderColor: "#1b7a43",
          mainText: t("\u5DF2\u62A5\u9500", "\u5DF2\u5831\u92B7"),
          subText: "",
          mainTextConfig: { fontSize: 46, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
          subTextConfig: { fontSize: 20, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 48,
          physicalWidthMm: 34,
          physicalHeightMm: 14
        }
      },
      ...templates("square", [
        { name: t("\u85CF\u4E66\u7AE0", "\u85CF\u66F8\u5370"), main: t("\u6E05\u98CE\u9601\u85CF", "\u6E05\u98A8\u95A3\u85CF"), vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true }
      ]),
      {
        name: t("\u56FE\u4E66\u6CE8\u9500\u7AE0\uFF08\u5DF2\u5254\u65E7\uFF09", "\u5716\u66F8\u8A3B\u92B7\u7AE0\uFF08\u5DF2\u5254\u9664\uFF09"),
        type: "rectangle",
        config: {
          width: 400,
          height: 150,
          borderWidth: 6,
          color: "#242424",
          borderColor: "#242424",
          mainText: t("\u6CE8\u9500 \xB7 \u5DF2\u5254\u65E7", "\u8A3B\u92B7 \xB7 \u5DF2\u5254\u9664"),
          subText: "",
          mainTextConfig: { fontSize: 38, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
          subTextConfig: { fontSize: 20, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 48,
          physicalWidthMm: 40,
          physicalHeightMm: 15
        }
      },
      // 中英文双语印章（公章 / 合同章 / 双圈无星章）
      {
        name: t("\u4E2D\u82F1\u6587\u516C\u7AE0", "\u4E2D\u82F1\u6587\u516C\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 9,
          color: vermilion,
          borderColor: vermilion,
          mainText: "SUPER COOL INTERNATIONAL TRADING CO., LTD.",
          innerRingText: t("\u8D85\u7EA7\u9177\u70AB\u56FD\u9645\u8D38\u6613\u6709\u9650\u516C\u53F8", "\u8D85\u7D1A\u9177\u70AB\u570B\u969B\u8CBF\u6613\u6709\u9650\u516C\u53F8"),
          subText: "",
          mainTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
          innerRingTextConfig: { fontSize: 27, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 3 },
          subTextConfig: { fontSize: 24, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          innerRing: true,
          innerRingRatio: 0.67,
          centerIcon: "star",
          centerIconSize: 54,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      {
        name: t("\u4E2D\u82F1\u6587\u5408\u540C\u7AE0", "\u4E2D\u82F1\u6587\u5408\u7D04\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 9,
          color: vermilion,
          borderColor: vermilion,
          mainText: "SUPER COOL TECHNOLOGY CO., LTD.",
          innerRingText: comp,
          subText: t("\u5408\u540C\u4E13\u7528\u7AE0", "\u5408\u7D04\u5C08\u7528\u7AE0"),
          mainTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 2, bold: true },
          innerRingTextConfig: { fontSize: 27, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 3 },
          subTextConfig: { fontSize: 26, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          innerRing: true,
          innerRingRatio: 0.67,
          centerIcon: "star",
          centerIconSize: 48,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      {
        name: t("\u4E2D\u82F1\u6587\u53CC\u5708\u516C\u7AE0", "\u4E2D\u82F1\u6587\u96D9\u5708\u516C\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 8,
          color: vermilion,
          borderColor: vermilion,
          mainText: "SUPER COOL POWER EQUIPMENT CO., LTD.",
          innerRingText: t("\u8D85\u7EA7\u9177\u70AB\u52A8\u529B\u8BBE\u5907\u6709\u9650\u516C\u53F8", "\u8D85\u7D1A\u9177\u70AB\u52D5\u529B\u8A2D\u5099\u6709\u9650\u516C\u53F8"),
          subText: "",
          mainTextConfig: { fontSize: 21, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
          innerRingTextConfig: { fontSize: 26, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2 },
          subTextConfig: { fontSize: 24, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          doubleOuterRing: true,
          innerRing: true,
          innerRingRatio: 0.67,
          centerIcon: "none",
          centerIconSize: 48,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      // 异形外观印章（波浪花边 / 锯齿认证徽章 / 双圈斜幅失效章 / 星环花边 / 八角异形）
      {
        name: t("\u6CE2\u6D6A\u82B1\u8FB9\u6A2A\u5E45\u7AE0", "\u6CE2\u6D6A\u82B1\u908A\u6A6B\u5E45\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 9,
          color: "#123f8c",
          borderColor: "#123f8c",
          mainText: "PATENTED  PATENTED",
          subText: "PATENTED",
          code: "PATENTED  PATENTED",
          mainTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 2, bold: true },
          subTextConfig: { fontSize: 52, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
          codeConfig: { fontSize: 22, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 2, bold: true },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          outerRingStyle: "scalloped",
          bannerStyle: "tilted",
          centerIcon: "none",
          centerIconSize: 48,
          distressed: true,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      {
        name: t("\u952F\u9F7F\u8BA4\u8BC1\u5FBD\u7AE0", "\u92F8\u9F52\u8A8D\u8B49\u5FBD\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 9,
          color: vermilion,
          borderColor: vermilion,
          mainText: "QUALITY CONTROL",
          subText: "CERTIFIED",
          code: "QUALITY CONTROL",
          mainTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 2, bold: true },
          subTextConfig: { fontSize: 50, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
          codeConfig: { fontSize: 22, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 2, bold: true },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          outerRingStyle: "serratedBand",
          bannerStyle: "horizontal",
          bannerVariant: "solidFill",
          centerIcon: "crown",
          centerIconSize: 44,
          distressed: true,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      {
        name: t("\u53CC\u5708\u659C\u5E45\u5931\u6548\u7AE0", "\u96D9\u5708\u659C\u5E45\u5931\u6548\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 9,
          color: vermilion,
          borderColor: vermilion,
          mainText: "",
          subText: "\u6B64\u6587\u4EF6\u5DF2\u5931\u6548",
          mainTextConfig: { fontSize: 22, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2 },
          subTextConfig: { fontSize: 48, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
          codeConfig: { fontSize: 20, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          doubleOuterRing: true,
          bannerStyle: "tilted",
          bannerVariant: "doubleLine",
          centerIcon: "none",
          centerIconSize: 48,
          distressed: true,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      {
        name: t("\u661F\u73AF\u5F02\u5F62\u7AE0", "\u661F\u74B0\u7570\u5F62\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 9,
          color: vermilion,
          borderColor: vermilion,
          mainText: "INCREASE  INCREASE",
          subText: "INCREASE",
          code: "INCREASE  INCREASE",
          mainTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 2, bold: true },
          subTextConfig: { fontSize: 52, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 4, bold: true },
          codeConfig: { fontSize: 22, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 2, bold: true },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          outerRingStyle: "starRing",
          bannerStyle: "tilted",
          bannerVariant: "borderless",
          centerIcon: "none",
          centerIconSize: 48,
          distressed: true,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      {
        name: t("\u516B\u89D2\u5F02\u5F62\u7AE0", "\u516B\u89D2\u7570\u5F62\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 9,
          color: "#173d8f",
          borderColor: "#173d8f",
          mainText: comp,
          subText: t("\u5BA1\u6838\u4E13\u7528\u7AE0", "\u5BE9\u6838\u5C08\u7528\u7AE0"),
          mainTextConfig: { fontSize: 28, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 3, inset: 32 },
          subTextConfig: { fontSize: 26, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          outerRingStyle: "octagon",
          centerIcon: "star",
          centerIconSize: 48,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      // 进阶 DIY 异形与外贸双语模板（六边形 / 菱形 / 盾牌 / 中英文椭圆 / 中英文财务 / 外贸签字条章）
      {
        name: t("\u516D\u8FB9\u5F62\u79D1\u6280\u5FBD\u7AE0", "\u516D\u908A\u5F62\u79D1\u6280\u5FBD\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 9,
          color: "#173d8f",
          borderColor: "#173d8f",
          mainText: comp,
          subText: "TECH CERTIFIED",
          mainTextConfig: { fontSize: 24, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2, inset: 44 },
          subTextConfig: { fontSize: 22, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          outerRingStyle: "hexagon",
          centerIcon: "gear",
          centerIconSize: 48,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      {
        name: t("\u83F1\u5F62\u8D28\u68C0\u5408\u683C\u7AE0", "\u83F1\u5F62\u8CEA\u6AA2\u5408\u683C\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 9,
          color: "#1b7a43",
          borderColor: "#1b7a43",
          mainText: "",
          subText: t("\u51FA\u5382\u68C0\u9A8C\u5408\u683C", "\u51FA\u5EE0\u6AA2\u9A57\u5408\u683C"),
          mainTextConfig: { fontSize: 20, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2 },
          subTextConfig: { fontSize: 38, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 3, bold: true },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          outerRingStyle: "diamond",
          bannerStyle: "horizontal",
          bannerVariant: "doubleLine",
          centerIcon: "shieldCheck",
          centerIconSize: 42,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      {
        name: t("\u76FE\u724C\u54C1\u724C\u8BA4\u8BC1\u7AE0", "\u76FE\u724C\u54C1\u724C\u8A8D\u8B49\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 9,
          color: "#173d8f",
          borderColor: "#173d8f",
          mainText: "QUALITY ASSURANCE",
          subText: t("\u54C1\u724C\u6388\u6743\u8BA4\u8BC1", "\u54C1\u724C\u6388\u6B0A\u8A8D\u8B49"),
          mainTextConfig: { fontSize: 19, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
          subTextConfig: { fontSize: 38, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 3, bold: true },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          outerRingStyle: "shield",
          bannerStyle: "horizontal",
          bannerVariant: "solidFill",
          centerIcon: "shieldCheck",
          centerIconSize: 42,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      {
        name: t("\u4E2D\u82F1\u6587\u8D22\u52A1\u4E13\u7528\u7AE0", "\u4E2D\u82F1\u6587\u8CA1\u52D9\u5C08\u7528\u7AE0"),
        type: "circle",
        config: {
          width: 400,
          height: 400,
          borderWidth: 9,
          color: vermilion,
          borderColor: vermilion,
          mainText: "SUPER COOL FINANCE DEPT. CO., LTD.",
          innerRingText: comp,
          subText: t("\u8D22\u52A1\u4E13\u7528\u7AE0", "\u8CA1\u52D9\u5C08\u7528\u7AE0"),
          mainTextConfig: { fontSize: 21, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
          innerRingTextConfig: { fontSize: 27, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 3 },
          subTextConfig: { fontSize: 25, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
          codeConfig: { fontSize: 18, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          innerRing: true,
          innerRingRatio: 0.67,
          centerIcon: "star",
          centerIconSize: 46,
          physicalWidthMm: 42,
          physicalHeightMm: 42
        }
      },
      {
        name: t("\u4E2D\u82F1\u6587\u692D\u5706\u5408\u540C\u7AE0", "\u4E2D\u82F1\u6587\u6A62\u5713\u5408\u7D04\u7AE0"),
        type: "oval",
        config: {
          width: 500,
          height: 340,
          borderWidth: 9,
          color: vermilion,
          borderColor: vermilion,
          mainText: "SUPER COOL INTERNATIONAL CO., LTD.",
          innerRingText: t("\u8D85\u7EA7\u9177\u70AB\u56FD\u9645\u8D38\u6613\u6709\u9650\u516C\u53F8", "\u8D85\u7D1A\u9177\u70AB\u570B\u969B\u8CBF\u6613\u6709\u9650\u516C\u53F8"),
          subText: t("\u5408\u540C\u4E13\u7528\u7AE0", "\u5408\u7D04\u5C08\u7528\u7AE0"),
          mainTextConfig: { fontSize: 20, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
          innerRingTextConfig: { fontSize: 22, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2 },
          subTextConfig: { fontSize: 24, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
          codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          innerRing: true,
          innerRingRatio: 0.66,
          centerIcon: "star",
          centerIconSize: 40,
          physicalWidthMm: 45,
          physicalHeightMm: 30
        }
      },
      {
        name: t("\u4E2D\u82F1\u6587\u62A5\u5173\u4E13\u7528\u7AE0", "\u4E2D\u82F1\u6587\u5831\u95DC\u5C08\u7528\u7AE0"),
        type: "oval",
        config: {
          width: 500,
          height: 340,
          borderWidth: 9,
          color: "#173d8f",
          borderColor: "#173d8f",
          mainText: "SUPER COOL TRADING CO., LTD.",
          innerRingText: t("\u8D85\u7EA7\u9177\u70AB\u56FD\u9645\u8D38\u6613\u6709\u9650\u516C\u53F8", "\u8D85\u7D1A\u9177\u70AB\u570B\u969B\u8CBF\u6613\u6709\u9650\u516C\u53F8"),
          subText: t("\u62A5\u5173\u4E13\u7528\u7AE0", "\u5831\u95DC\u5C08\u7528\u7AE0"),
          code: "CUSTOMS 1101960088",
          mainTextConfig: { fontSize: 20, fontFamily: "Arial", layout: "upperArc", offsetY: 0, wordSpacing: 1, bold: true },
          innerRingTextConfig: { fontSize: 22, fontFamily: "SimSun", layout: "upperArc", offsetY: 0, wordSpacing: 2 },
          subTextConfig: { fontSize: 23, fontFamily: "SimSun", layout: "line", offsetY: 0, wordSpacing: 2, bold: true },
          codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "lowerArc", offsetY: 0, wordSpacing: 1, bold: true },
          dateConfig: { fontSize: 18, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          innerRing: true,
          innerRingRatio: 0.66,
          centerIcon: "globe",
          centerIconSize: 38,
          physicalWidthMm: 50,
          physicalHeightMm: 34
        }
      },
      {
        name: t("\u5916\u8D38\u53CC\u8BED\u7B7E\u5B57\u6761\u7AE0", "\u5916\u8CBF\u96D9\u8A9E\u7C3D\u5B57\u689D\u7AE0"),
        type: "rectangle",
        config: {
          width: 600,
          height: 230,
          borderWidth: 5,
          color: "#173d8f",
          borderColor: "#173d8f",
          mainText: `For and on behalf of
SUPER COOL INTERNATIONAL TRADING CO., LTD.
${t("\u8D85\u7EA7\u9177\u70AB\u56FD\u9645\u8D38\u6613\u6709\u9650\u516C\u53F8", "\u8D85\u7D1A\u9177\u70AB\u570B\u969B\u8CBF\u6613\u6709\u9650\u516C\u53F8")}`,
          subText: "Authorized Signature(s)",
          mainTextConfig: { fontSize: 21, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0, lineSpacing: 5, bold: true },
          subTextConfig: { fontSize: 20, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 40,
          signatureLine: true,
          physicalWidthMm: 64,
          physicalHeightMm: 24
        }
      },
      {
        name: t("\u56FD\u98CE\u7AF9\u77F3\u7AE0", "\u570B\u98A8\u7AF9\u77F3\u7AE0"),
        type: "rectangle",
        config: {
          width: 190,
          height: 340,
          borderWidth: 5,
          color: vermilion,
          borderColor: vermilion,
          mainText: "\u7AF9",
          subText: "",
          mainTextConfig: { fontSize: 112, fontFamily: "EBAS", layout: "column", offsetY: 16, wordSpacing: 0 },
          subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 0,
          carvingStyle: "yin",
          frameStyle: "single",
          organicFrame: true,
          artMotif: "bamboo",
          distressed: true,
          distressedWear: 58,
          distressedScratch: 22,
          distressedSmudge: 45,
          physicalWidthMm: 16,
          physicalHeightMm: 28
        }
      },
      {
        name: t("\u56FD\u98CE\u5BD2\u6885\u7AE0", "\u570B\u98A8\u5BD2\u6885\u7AE0"),
        type: "rectangle",
        config: {
          width: 190,
          height: 340,
          borderWidth: 5,
          color: vermilion,
          borderColor: vermilion,
          mainText: "\u6885",
          subText: "",
          mainTextConfig: { fontSize: 112, fontFamily: "EBAS", layout: "column", offsetY: -12, wordSpacing: 0 },
          subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 0,
          carvingStyle: "yin",
          frameStyle: "single",
          organicFrame: true,
          artMotif: "plum",
          distressed: true,
          distressedWear: 58,
          distressedScratch: 22,
          distressedSmudge: 45,
          physicalWidthMm: 16,
          physicalHeightMm: 28
        }
      },
      {
        name: t("\u56FD\u98CE\u7965\u4E91\u7AE0", "\u570B\u98A8\u7965\u96F2\u7AE0"),
        type: "rectangle",
        config: {
          width: 160,
          height: 360,
          borderWidth: 5,
          color: vermilion,
          borderColor: vermilion,
          mainText: t("\u82B1\u597D\u6708\u5706", "\u82B1\u597D\u6708\u5713"),
          subText: "",
          mainTextConfig: { fontSize: 64, fontFamily: "EBAS", layout: "column", offsetY: -8, wordSpacing: 0, lineSpacing: 4 },
          subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 0,
          carvingStyle: "yin",
          frameStyle: "single",
          organicFrame: true,
          artMotif: "cloud",
          distressed: true,
          distressedWear: 58,
          distressedScratch: 22,
          distressedSmudge: 45,
          physicalWidthMm: 14,
          physicalHeightMm: 32
        }
      },
      {
        name: "\u56DB\u5B63\u77F3\u5370",
        type: "square",
        config: {
          width: 320,
          height: 320,
          borderWidth: 5,
          color: vermilion,
          borderColor: vermilion,
          mainText: "\u6625\u590F\u79CB\u51AC",
          subText: "",
          mainTextConfig: { fontSize: 82, fontFamily: "EBAS", layout: "vertical", offsetY: -8, wordSpacing: 0 },
          subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 0,
          carvingStyle: "yin",
          frameStyle: "single",
          organicFrame: true,
          artMotif: "cloud",
          distressed: true,
          distressedWear: 58,
          distressedScratch: 22,
          distressedSmudge: 45,
          physicalWidthMm: 24,
          physicalHeightMm: 24
        }
      },
      {
        name: t("\u56FD\u98CE\u6D77\u6D6A\u7AE0", "\u570B\u98A8\u6D77\u6D6A\u7AE0"),
        type: "square",
        config: {
          width: 320,
          height: 320,
          borderWidth: 5,
          color: vermilion,
          borderColor: vermilion,
          mainText: "\u6D6A",
          subText: "",
          mainTextConfig: { fontSize: 132, fontFamily: "EBAS", layout: "vertical", offsetY: -12, wordSpacing: 0 },
          subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 0,
          carvingStyle: "yin",
          frameStyle: "single",
          organicFrame: true,
          artMotif: "wave",
          distressed: true,
          distressedWear: 58,
          distressedScratch: 22,
          distressedSmudge: 45,
          physicalWidthMm: 24,
          physicalHeightMm: 24
        }
      },
      {
        name: t("\u56FD\u98CE\u82B1\u9E1F\u7AE0", "\u570B\u98A8\u82B1\u9CE5\u7AE0"),
        type: "square",
        config: {
          width: 320,
          height: 320,
          borderWidth: 5,
          color: vermilion,
          borderColor: vermilion,
          mainText: "\u597D",
          subText: "",
          mainTextConfig: { fontSize: 132, fontFamily: "EBAS", layout: "vertical", offsetY: -10, wordSpacing: 0 },
          subTextConfig: { fontSize: 18, fontFamily: "EBAS", layout: "line", offsetY: 0, wordSpacing: 0 },
          codeConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          dateConfig: { fontSize: 16, fontFamily: "Arial", layout: "line", offsetY: 0, wordSpacing: 0 },
          centerIcon: "none",
          centerIconSize: 0,
          carvingStyle: "yin",
          frameStyle: "single",
          organicFrame: true,
          artMotif: "plum",
          distressed: true,
          distressedWear: 58,
          distressedScratch: 22,
          distressedSmudge: 45,
          physicalWidthMm: 24,
          physicalHeightMm: 24
        }
      }
    ]
  ].map((template, idx) => ({
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    ...template,
    id: (traditional ? 3e3 : 0) + idx
  }));
}
var sealTemplates = buildChineseTemplates(false);
var legacyTraditionalTemplates = buildChineseTemplates(true).map((tpl, idx) => ({
  ...tpl,
  id: idx
}));
function buildTraditionalChineseTemplates() {
  const red = "#cf3029";
  const vermilion = "#cf3029";
  const hkBlue = "#123f8c";
  const hkPurple = "#5b21b6";
  const kaiFont = sealFonts.zhTW.kai;
  const sansFont = sealFonts.zhTW.sans;
  const today = /* @__PURE__ */ new Date();
  const now = today.toISOString();
  const baseText = (fontSize, layout = "line", fontFamily = kaiFont, extra = {}) => ({
    fontFamily,
    fontSize,
    layout,
    offsetY: 0,
    wordSpacing: 0,
    ...extra
  });
  const make = (nameKey, name, type, config, explicitId) => ({
    ...explicitId !== void 0 ? { id: explicitId } : {},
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
      ...config
    },
    createdAt: now,
    updatedAt: now
  });
  const items = [
    // 1. 台灣公司大章（8分 / 9分 / 1吋，無五角星，繁體全稱直排）
    make("twBigSeal24", "\u53F0\u7063\u516C\u53F8\u5927\u7AE0\uFF088\u5206 24\xD724 mm\uFF09", "square", {
      width: 320,
      height: 320,
      borderWidth: 7,
      mainText: "\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8",
      mainTextConfig: baseText(60, "vertical", kaiFont, { bold: true }),
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "TW"
    }),
    make("twBigSeal27", "\u53F0\u7063\u516C\u53F8\u5927\u7AE0\uFF089\u5206 27\xD727 mm \xB7 \u7BC6\u9AD4\uFF09", "square", {
      width: 320,
      height: 320,
      color: vermilion,
      borderColor: vermilion,
      borderWidth: 6,
      mainText: "\u6668\u5149\u79D1\u6280\u6709\u9650\u516C\u53F8",
      mainTextConfig: baseText(66, "vertical", "EBAS"),
      carvingStyle: "yang",
      frameStyle: "single",
      distressed: true,
      physicalWidthMm: 27,
      physicalHeightMm: 27,
      regionVariant: "TW"
    }),
    make("twBigSeal30", "\u53F0\u7063\u516C\u53F8\u5927\u7AE0\uFF081\u540B 30\xD730 mm \xB7 \u96D9\u6846\uFF09", "square", {
      width: 320,
      height: 320,
      borderWidth: 7,
      mainText: "\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8\u4E4B\u7AE0",
      mainTextConfig: baseText(58, "vertical", kaiFont, { bold: true }),
      frameStyle: "outerBorder",
      physicalWidthMm: 30,
      physicalHeightMm: 30,
      regionVariant: "TW"
    }),
    // 2. 台灣負責人小章（5分 / 6分）
    make("twSmallSeal15", "\u53F0\u7063\u8CA0\u8CAC\u4EBA\u5C0F\u7AE0\uFF085\u5206 15\xD715 mm\uFF09", "square", {
      width: 260,
      height: 260,
      borderWidth: 6,
      mainText: "\u9673\u660E\u83EF\u5370",
      mainTextConfig: baseText(80, "vertical", kaiFont),
      physicalWidthMm: 15,
      physicalHeightMm: 15,
      regionVariant: "TW"
    }),
    make("twSmallSeal18", "\u53F0\u7063\u8CA0\u8CAC\u4EBA\u5C0F\u7AE0\uFF086\u5206 18\xD718 mm \xB7 \u5713\u5370\uFF09", "circle", {
      width: 240,
      height: 240,
      borderWidth: 7,
      mainText: "\u6797\u5FD7\u8C6A\u5370",
      mainTextConfig: baseText(76, "vertical", kaiFont),
      physicalWidthMm: 18,
      physicalHeightMm: 18,
      regionVariant: "TW"
    }),
    // 3. 台灣統一發票專用章（40×35 mm 法定四要素）
    make("twInvoiceBlue", "\u53F0\u7063\u7D71\u4E00\u767C\u7968\u5C08\u7528\u7AE0\uFF0840\xD735 mm \xB7 \u85CD\uFF09", "oval", {
      width: 400,
      height: 350,
      color: hkBlue,
      borderColor: hkBlue,
      borderWidth: 7,
      mainText: "\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8",
      mainTextConfig: baseText(26, "upperArc", kaiFont, { inset: 10, wordSpacing: 3, bold: true }),
      subText: "\u7D71\u4E00\u7DE8\u865F\uFF1A24581930",
      subTextConfig: baseText(22, "line", sansFont, { bold: true, offsetY: -6 }),
      date: "\u53F0\u5317\u5E02\u4FE1\u7FA9\u5340\u677E\u4EC1\u8DEF100\u865F8\u6A13",
      dateConfig: baseText(16, "line", kaiFont, { offsetY: 10 }),
      code: "\u7D71\u4E00\u767C\u7968\u5C08\u7528\u7AE0",
      codeConfig: baseText(22, "lowerArc", kaiFont, { inset: 10, wordSpacing: 4, bold: true }),
      physicalWidthMm: 40,
      physicalHeightMm: 35,
      regionVariant: "TW"
    }),
    make("twInvoicePurple", "\u53F0\u7063\u7D71\u4E00\u767C\u7968\u5C08\u7528\u7AE0\uFF0840\xD735 mm \xB7 \u7D2B\uFF09", "oval", {
      width: 400,
      height: 350,
      color: hkPurple,
      borderColor: hkPurple,
      borderWidth: 7,
      mainText: "\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8",
      mainTextConfig: baseText(26, "upperArc", kaiFont, { inset: 10, wordSpacing: 3, bold: true }),
      subText: "\u7D71\u4E00\u7DE8\u865F\uFF1A24581930",
      subTextConfig: baseText(22, "line", sansFont, { bold: true, offsetY: -6 }),
      date: "\u53F0\u5317\u5E02\u4FE1\u7FA9\u5340\u677E\u4EC1\u8DEF100\u865F8\u6A13",
      dateConfig: baseText(16, "line", kaiFont, { offsetY: 10 }),
      code: "\u7D71\u4E00\u767C\u7968\u5C08\u7528\u7AE0",
      codeConfig: baseText(22, "lowerArc", kaiFont, { inset: 10, wordSpacing: 4, bold: true }),
      physicalWidthMm: 40,
      physicalHeightMm: 35,
      regionVariant: "TW"
    }),
    make("twInvoiceRect", "\u53F0\u7063\u7D71\u4E00\u767C\u7968\u5C08\u7528\u7AE0\uFF08\u65B9\u5F62 40\xD735 mm \xB7 \u7D05\uFF09", "rectangle", {
      width: 400,
      height: 350,
      color: red,
      borderColor: red,
      borderWidth: 7,
      mainText: "\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8\n\u7D71\u4E00\u7DE8\u865F\uFF1A24581930\n\u53F0\u5317\u5E02\u4FE1\u7FA9\u5340\u677E\u4EC1\u8DEF100\u865F8\u6A13\n\u7D71\u4E00\u767C\u7968\u5C08\u7528\u7AE0",
      mainTextConfig: baseText(28, "line", kaiFont, { bold: true, lineSpacing: 18 }),
      physicalWidthMm: 40,
      physicalHeightMm: 35,
      regionVariant: "TW"
    }),
    // 4. 香港長方形簽名條形章（64×24 mm / 65×25 mm）
    make("hkSignBarBlue", "\u9999\u6E2F\u7C3D\u540D\u689D\u5F62\u7AE0\uFF0864\xD724 mm \xB7 \u85CD\uFF09", "rectangle", {
      width: 640,
      height: 240,
      color: hkBlue,
      borderColor: hkBlue,
      borderWidth: 6,
      mainText: "For and on behalf of\nHARBOUR VIEW TRADING LIMITED\n\u6D77\u666F\u8CBF\u6613\u6709\u9650\u516C\u53F8",
      mainTextConfig: baseText(21, "line", sansFont, { bold: true, lineSpacing: 5 }),
      subText: "Authorized Signature(s)",
      subTextConfig: baseText(20, "line", sansFont),
      signatureLine: true,
      physicalWidthMm: 64,
      physicalHeightMm: 24,
      regionVariant: "HK"
    }),
    make("hkSignBarPurple", "\u9999\u6E2F\u7C3D\u540D\u689D\u5F62\u7AE0\uFF0865\xD725 mm \xB7 \u7D2B\uFF09", "rectangle", {
      width: 650,
      height: 250,
      color: hkPurple,
      borderColor: hkPurple,
      borderWidth: 6,
      mainText: "For and on behalf of\nVICTORIA PACIFIC HOLDINGS LTD.\n\u7DAD\u6E2F\u592A\u5E73\u6D0B\u63A7\u80A1\u6709\u9650\u516C\u53F8",
      mainTextConfig: baseText(21, "line", sansFont, { bold: true, lineSpacing: 5 }),
      subText: "Authorized Signature(s)",
      subTextConfig: baseText(20, "line", sansFont),
      signatureLine: true,
      physicalWidthMm: 65,
      physicalHeightMm: 25,
      regionVariant: "HK"
    }),
    // 5. 香港小圓章 Company Chop（Ø 21–24 mm，雙外圈 + 內圈，無五角星）
    make("hkRoundChopBlue", "\u9999\u6E2F\u5C0F\u5713\u7AE0 Company Chop\uFF08\xD8 21 mm \xB7 \u85CD\uFF09", "circle", {
      width: 320,
      height: 320,
      color: hkBlue,
      borderColor: hkBlue,
      borderWidth: 7,
      doubleOuterRing: true,
      innerRing: true,
      mainText: "HARBOUR VIEW TRADING LIMITED",
      mainTextConfig: baseText(19, "upperArc", "Arial", { inset: 14, wordSpacing: 3 }),
      code: "\u6D77\u666F\u8CBF\u6613\u6709\u9650\u516C\u53F8",
      codeConfig: baseText(22, "lowerArc", sansFont, { inset: 14, wordSpacing: 8 }),
      subText: "*",
      subTextConfig: baseText(40, "line", "Arial"),
      physicalWidthMm: 21,
      physicalHeightMm: 21,
      regionVariant: "HK"
    }),
    make("hkRoundChopPurple", "\u9999\u6E2F\u5C0F\u5713\u7AE0 Company Chop\uFF08\xD8 24 mm \xB7 \u7D2B\uFF09", "circle", {
      width: 320,
      height: 320,
      color: hkPurple,
      borderColor: hkPurple,
      borderWidth: 7,
      doubleOuterRing: true,
      innerRing: true,
      mainText: "VICTORIA PACIFIC HOLDINGS LTD.",
      mainTextConfig: baseText(18, "upperArc", "Arial", { inset: 14, wordSpacing: 3 }),
      code: "\u7DAD\u6E2F\u592A\u5E73\u6D0B\u63A7\u80A1\u6709\u9650\u516C\u53F8",
      codeConfig: baseText(20, "lowerArc", sansFont, { inset: 14, wordSpacing: 6 }),
      subText: "*",
      subTextConfig: baseText(40, "line", "Arial"),
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "HK"
    }),
    // 5b. 台灣進階高頻印章（免用統一發票章、民國年日期章、禁止背書轉讓章）
    make(
      "twExemptInvoice",
      "\u53F0\u7063\u514D\u7528\u7D71\u4E00\u767C\u7968\u5C08\u7528\u7AE0\uFF0840\xD735 mm\uFF09",
      "oval",
      {
        width: 400,
        height: 350,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 7,
        mainText: "\u6668\u5149\u5546\u884C",
        mainTextConfig: baseText(28, "upperArc", kaiFont, { inset: 10, wordSpacing: 6, bold: true }),
        subText: "\u7D71\u4E00\u7DE8\u865F\uFF1A24581930",
        subTextConfig: baseText(22, "line", sansFont, { bold: true, offsetY: -6 }),
        date: "\u53F0\u5317\u5E02\u5927\u5B89\u5340\u4EC1\u611B\u8DEF\u56DB\u6BB5100\u865F",
        dateConfig: baseText(15, "line", kaiFont, { offsetY: 10 }),
        code: "\u514D\u7528\u7D71\u4E00\u767C\u7968\u5C08\u7528\u7AE0",
        codeConfig: baseText(20, "lowerArc", kaiFont, { inset: 10, wordSpacing: 3, bold: true }),
        physicalWidthMm: 40,
        physicalHeightMm: 35,
        regionVariant: "TW"
      },
      3050
    ),
    make(
      "twRocDateStamp",
      "\u53F0\u7063\u6536\u4EF6\u65E5\u671F\u7AE0\uFF08\u6C11\u570B\u5E74 \xB7 \u85CD\u7D05\u96D9\u8272\uFF09",
      "rectangle",
      {
        width: 490,
        height: 280,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 7,
        mainText: "\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8",
        mainTextConfig: baseText(26, "line", kaiFont, { bold: true }),
        date: formatSealDate("ROC_FULL", today, "zh-TW"),
        dateConfig: baseText(30, "line", sansFont, { color: red, bold: true }),
        subText: "\u6536\u4EF6\u7AE0 \xB7 \u7D93\u8FA6\uFF1A________",
        subTextConfig: baseText(21, "line", sansFont),
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "ROC_FULL",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 49,
        physicalHeightMm: 28,
        regionVariant: "TW"
      },
      3051
    ),
    make(
      "twApprovalRoc",
      "\u53F0\u7063\u6838\u51C6\u65E5\u671F\u7AE0\uFF08\u6C11\u570B\u7C21\u5BEB \xB7 \xD8 30 mm\uFF09",
      "circle",
      {
        width: 320,
        height: 320,
        color: red,
        borderColor: red,
        borderWidth: 7,
        mainText: "\u6838\u51C6",
        mainTextConfig: baseText(44, "line", sansFont, { bold: true }),
        date: formatSealDate("ROC.M.D", today, "zh-TW"),
        dateConfig: baseText(36, "line", sansFont, { bold: true }),
        subText: "\u7E3D\u52D9\u90E8",
        subTextConfig: baseText(42, "line", sansFont, { bold: true }),
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "ROC.M.D",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 30,
        physicalHeightMm: 30,
        regionVariant: "TW"
      },
      3052
    ),
    make(
      "twNonNegotiable",
      "\u7981\u6B62\u80CC\u66F8\u8F49\u8B93\u7AE0\uFF0845\xD715 mm \xB7 \u8CA1\u52D9\u652F\u7968\uFF09",
      "rectangle",
      {
        width: 450,
        height: 150,
        color: red,
        borderColor: red,
        borderWidth: 7,
        mainText: "\u7981\u6B62\u80CC\u66F8\u8F49\u8B93",
        mainTextConfig: baseText(46, "line", kaiFont, { bold: true, wordSpacing: 6 }),
        physicalWidthMm: 45,
        physicalHeightMm: 15,
        regionVariant: "TW"
      },
      3053
    ),
    // 5c. 香港進階商務印章（橢圓公司章、核實正本 Certified True Copy、已收日期章、商業登記地址章）
    make(
      "hkOvalChopBlue",
      "\u9999\u6E2F\u516C\u53F8\u6A62\u5713\u7AE0 Oval Chop\uFF0845\xD730 mm \xB7 \u85CD\uFF09",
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
        code: "\u6D77\u666F\u8CBF\u6613\u6709\u9650\u516C\u53F8",
        codeConfig: baseText(21, "lowerArc", sansFont, { inset: 14, wordSpacing: 6, bold: true }),
        physicalWidthMm: 45,
        physicalHeightMm: 30,
        regionVariant: "HK"
      },
      3054
    ),
    make(
      "hkCertifiedTrueCopy",
      "\u9999\u6E2F\u6838\u5BE6\u6B63\u672C\u5370\u7AE0 Certified True Copy\uFF0860\xD734 mm\uFF09",
      "rectangle",
      {
        width: 600,
        height: 340,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 6,
        mainText: "CERTIFIED TRUE COPY \xB7 \u6838\u5BE6\u6B63\u672C",
        mainTextConfig: baseText(22, "line", sansFont, { bold: true }),
        tableRows: [
          { label: "DATE / \u65E5\u671F", value: "{date}" },
          { label: "SIGNED / \u7C3D\u7F72", value: "" },
          { label: "TITLE / \u8077\u929C", value: "Director / Company Secretary" }
        ],
        dynamicDateFormat: "DD/MM/YYYY",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 60,
        physicalHeightMm: 34,
        regionVariant: "HK"
      },
      3055
    ),
    make(
      "hkReceivedBilingual",
      "\u9999\u6E2F\u5DF2\u6536\u65E5\u671F\u7AE0 RECEIVED \u5DF2\u6536\uFF0849\xD728 mm \xB7 \u96D9\u8272\uFF09",
      "rectangle",
      {
        width: 490,
        height: 280,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 7,
        mainText: "RECEIVED \xB7 \u5DF2\u6536",
        mainTextConfig: baseText(30, "line", sansFont, { bold: true }),
        date: formatSealDate("DD/MM/YYYY", today, "zh-TW"),
        dateConfig: baseText(34, "line", "Arial", { color: red, bold: true }),
        subText: "BY / \u7D93\u624B\u4EBA\uFF1A________",
        subTextConfig: baseText(21, "line", sansFont),
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "DD/MM/YYYY",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 49,
        physicalHeightMm: 28,
        regionVariant: "HK"
      },
      3056
    ),
    make(
      "hkAddressBrStamp",
      "\u9999\u6E2F\u516C\u53F8\u5546\u696D\u767B\u8A18\u5730\u5740\u7AE0\uFF0858\xD722 mm\uFF09",
      "rectangle",
      {
        width: 580,
        height: 220,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 6,
        mainText: "HARBOUR VIEW TRADING LIMITED\n\u6D77\u666F\u8CBF\u6613\u6709\u9650\u516C\u53F8\n\u9999\u6E2F\u4E2D\u74B0\u7687\u540E\u5927\u9053\u4E2D 99 \u865F\u4E2D\u74B0\u4E2D\u5FC3 18 \u6A13\nBR No.: 65432108-000 \xB7 Tel: +852 2123 4567",
        mainTextConfig: baseText(18, "line", sansFont, { bold: true, align: "left", lineSpacing: 8 }),
        physicalWidthMm: 58,
        physicalHeightMm: 22,
        regionVariant: "HK"
      },
      3057
    ),
    // 5d. 台港補充高頻商務印章（台灣報價章、匯款帳戶條章、與正本相符、香港橢圓紫章、純英簽名條形章、已付日期章）
    make(
      "twQuoteSeal",
      "\u53F0\u7063\u5831\u50F9\u5C08\u7528\u7AE0\uFF08\u6A62\u5713 45\xD730 mm \xB7 \u85CD\uFF09",
      "oval",
      {
        width: 450,
        height: 300,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 8,
        mainText: "\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8",
        mainTextConfig: baseText(28, "upperArc", kaiFont, { inset: 10, wordSpacing: 4, bold: true }),
        subText: "\u5831\u50F9\u5C08\u7528\u7AE0",
        subTextConfig: baseText(30, "line", kaiFont, { bold: true }),
        code: "\u7D71\u7DE8 24581930",
        codeConfig: baseText(18, "lowerArc", sansFont, { inset: 10, bold: true }),
        physicalWidthMm: 45,
        physicalHeightMm: 30,
        regionVariant: "TW"
      },
      3058
    ),
    make(
      "twBankTransfer",
      "\u53F0\u7063\u532F\u6B3E\u5E33\u6236\u689D\u7AE0\uFF0860\xD724 mm \xB7 \u85CD\uFF09",
      "rectangle",
      {
        width: 600,
        height: 240,
        color: hkBlue,
        borderColor: hkBlue,
        borderWidth: 6,
        mainText: "\u6236\u540D\uFF1A\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8\n\u9280\u884C\uFF1A\u570B\u6CF0\u4E16\u83EF\uFF08013\uFF09\u4FE1\u7FA9\u5206\u884C\n\u5E33\u865F\uFF1A012-34-567890-1\n\u7D71\u4E00\u7DE8\u865F\uFF1A24581930",
        mainTextConfig: baseText(20, "line", sansFont, { bold: true, align: "left", lineSpacing: 8 }),
        physicalWidthMm: 60,
        physicalHeightMm: 24,
        regionVariant: "TW"
      },
      3059
    ),
    make(
      "twStatusTrueCopy",
      "\u8207\u6B63\u672C\u76F8\u7B26\u7AE0\uFF0838\xD714 mm \xB7 \u7D05\uFF09",
      "rectangle",
      {
        width: 380,
        height: 140,
        color: red,
        borderColor: red,
        borderWidth: 6,
        mainText: "\u8207\u6B63\u672C\u76F8\u7B26",
        mainTextConfig: baseText(44, "line", kaiFont, { bold: true, wordSpacing: 6 }),
        physicalWidthMm: 38,
        physicalHeightMm: 14,
        regionVariant: "TW"
      },
      3060
    ),
    make(
      "hkOvalChopPurple",
      "\u9999\u6E2F\u516C\u53F8\u6A62\u5713\u7AE0 Oval Chop\uFF0845\xD730 mm \xB7 \u7D2B\uFF09",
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
        code: "\u7DAD\u6E2F\u592A\u5E73\u6D0B\u63A7\u80A1\u6709\u9650\u516C\u53F8",
        codeConfig: baseText(20, "lowerArc", sansFont, { inset: 14, wordSpacing: 5, bold: true }),
        physicalWidthMm: 45,
        physicalHeightMm: 30,
        regionVariant: "HK"
      },
      3061
    ),
    make(
      "hkSignBarEnBlue",
      "\u9999\u6E2F\u82F1\u6587\u7C3D\u540D\u689D\u5F62\u7AE0\uFF0864\xD724 mm \xB7 \u85CD\uFF09",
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
        regionVariant: "HK"
      },
      3062
    ),
    make(
      "hkPaidBilingual",
      "\u9999\u6E2F\u5DF2\u4ED8\u65E5\u671F\u7AE0 PAID \u5DF2\u4ED8\u8A16\uFF0849\xD728 mm \xB7 \u96D9\u8272\uFF09",
      "rectangle",
      {
        width: 490,
        height: 280,
        color: "#1b7a43",
        borderColor: "#1b7a43",
        borderWidth: 7,
        mainText: "PAID \xB7 \u5DF2\u4ED8\u8A16",
        mainTextConfig: baseText(30, "line", sansFont, { bold: true }),
        date: formatSealDate("DD/MM/YYYY", today, "zh-TW"),
        dateConfig: baseText(34, "line", "Arial", { color: red, bold: true }),
        subText: "ACCOUNTS / \u8CA1\u52D9\u90E8",
        subTextConfig: baseText(21, "line", sansFont),
        dateBand: true,
        dividers: true,
        dynamicDateFormat: "DD/MM/YYYY",
        autoTodayDate: true,
        autoUpdateDateOnStamp: true,
        physicalWidthMm: 49,
        physicalHeightMm: 28,
        regionVariant: "HK"
      },
      3063
    ),
    // 6. 商業合約 / 財務 / 篆刻 / 品管共用章（繁體無五星）
    make("contract", "\u5408\u7D04\u5C08\u7528\u7AE0\uFF08\u53F0\u6E2F\u5546\u696D\u7248\uFF09", "circle", {
      width: 400,
      height: 400,
      color: hkBlue,
      borderColor: hkBlue,
      borderWidth: 10,
      doubleOuterRing: true,
      innerRing: true,
      mainText: "\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8",
      mainTextConfig: baseText(30, "upperArc", kaiFont, { wordSpacing: 5, inset: 12, bold: true }),
      subText: "\u5408\u7D04\u5C08\u7528\u7AE0",
      subTextConfig: baseText(32, "line", kaiFont, { bold: true }),
      code: "\u7D71\u7DE8 24581930",
      codeConfig: baseText(20, "lowerArc", sansFont, { inset: 12, bold: true }),
      regionVariant: "TW"
    }),
    make("ovalContract", "\u6A62\u5713\u5408\u7D04\u5C08\u7528\u7AE0", "oval", {
      width: 500,
      height: 300,
      color: hkBlue,
      borderColor: hkBlue,
      borderWidth: 9,
      mainText: "\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8",
      mainTextConfig: baseText(32, "upperArc", kaiFont, { wordSpacing: 5, bold: true }),
      subText: "\u5408\u7D04\u5C08\u7528\u7AE0",
      subTextConfig: baseText(34, "line", kaiFont, { bold: true }),
      code: "\u7D71\u7DE8 24581930",
      codeConfig: baseText(20, "lowerArc", sansFont, { bold: true }),
      regionVariant: "TW"
    }),
    ...templates("square", [
      { nameKey: "sealScriptYang", name: "\u7BC6\u9AD4\u6731\u6587", main: "\u9673\u660E\u4E4B\u5370", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "single", distressed: true },
      { nameKey: "sealScriptYin", name: "\u7BC6\u9AD4\u767D\u6587", main: "\u6797\u6E05\u98A8\u5370", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true },
      { nameKey: "sealScriptThreeChar", name: "\u4E09\u5B57\u540D\u7AE0", main: "\u6C88\u6587\u6DF5", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "single", distressed: true },
      { nameKey: "sealScriptFirm", name: "\u5546\u884C\u65B9\u7AE0", main: "\u660E\u9060\u5546\u884C\u4E4B\u5370", vertical: true, fontFamily: "EBAS", fontSize: 68, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true },
      { nameKey: "sealScriptGrid", name: "\u53E4\u5370\u754C\u683C", main: "\u66F8\u756B\u73CD\u8CDE\u5370", vertical: true, fontFamily: "EBAS", fontSize: 72, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "grid", distressed: true },
      { nameKey: "sealScriptAuspicious", name: "\u5409\u8A9E\u767D\u6587", main: "\u5409\u7965\u5982\u610F", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "grid", distressed: true },
      { nameKey: "sealScriptSignature", name: "\u66F8\u756B\u843D\u6B3E", main: "\u975C\u89C0\u81EA\u5F97", vertical: true, fontFamily: "EBAS", fontSize: 76, borderWidth: 6, color: vermilion, carvingStyle: "yang", frameStyle: "outerBorder", distressed: true }
    ]),
    ...templates("circle", [
      { nameKey: "roundLeisureYang", name: "\u5713\u5F62\u9592\u7AE0", main: "\u6E05\u98A8", vertical: true, fontFamily: "EBAS", fontSize: 84, width: 240, height: 240, borderWidth: 8, color: vermilion, carvingStyle: "yang", distressed: true },
      { nameKey: "roundLeisureYin", name: "\u767D\u6587\u5713\u7AE0", main: "\u5409\u7965", vertical: true, fontFamily: "EBAS", fontSize: 84, width: 240, height: 240, borderWidth: 8, color: vermilion, carvingStyle: "yin", distressed: true }
    ]),
    ...templates("rectangle", [
      { nameKey: "finance", name: "\u8CA1\u52D9\u5C08\u7528\u7AE0", main: "\u6668\u5149\u79D1\u6280\u6709\u9650\u516C\u53F8\u8CA1\u52D9\u5C08\u7528\u7AE0", vertical: true, portrait: true, fontFamily: kaiFont },
      { nameKey: "financeWithCode", name: "\u8CA1\u52D9\u7AE0 \xB7 \u5E36\u7D71\u7DE8", main: "\u6668\u5149\u79D1\u6280\u6709\u9650\u516C\u53F8\u8CA1\u52D9\u5C08\u7528\u7AE0", vertical: true, portrait: true, code: "\u7D71\u7DE8 24581930", fontFamily: kaiFont },
      { nameKey: "nameStrip", name: "\u59D3\u540D\u689D\u7AE0", main: "\u9673\u660E\u83EF", fontFamily: kaiFont },
      { nameKey: "phoneStrip", name: "\u806F\u7D61\u689D\u7AE0", main: "\u6668\u5149\u79D1\u6280", code: "\u96FB\u8A71\uFF1A02-2345-6789", fontFamily: kaiFont },
      { nameKey: "leisureRectYin", name: "\u5F15\u9996\u767D\u6587", main: "\u6E05\u98A8", column: true, portrait: true, fontFamily: "EBAS", fontSize: 74, borderWidth: 5, color: vermilion, carvingStyle: "yin", frameStyle: "outerBorder", distressed: true },
      { nameKey: "leisureRectYang", name: "\u5F15\u9996\u9592\u7AE0", main: "\u5F97\u5927\u81EA\u5728", column: true, portrait: true, width: 128, height: 320, fontFamily: "EBAS", fontSize: 64, borderWidth: 5, color: vermilion, carvingStyle: "yang", frameStyle: "single", distressed: true }
    ]),
    ...templates("triangle", [
      { nameKey: "qualified", name: "\u5408\u683C\u7AE0", main: "\u5408\u683C", sub: "\u6AA2\u9A57\u54E1" },
      { nameKey: "invertedQualified", name: "\u5012\u4E09\u89D2\u5408\u683C\u7AE0", main: "\u5408\u683C", sub: "\u6AA2\u9A57\u54E1", inverted: true },
      { nameKey: "inspection", name: "\u6AA2\u9A57\u7AE0", main: "\u6AA2" },
      { nameKey: "void", name: "\u4F5C\u5EE2\u7AE0", main: "\u4F5C\u5EE2", inverted: true },
      { nameKey: "qcDate", name: "\u8CEA\u6AA2\u65E5\u671F\u7AE0", main: "QC", sub: "\u5408\u683C", detail: formatSealDate("YYYY.MM.DD", today) },
      { nameKey: "qcInspectorCode", name: "\u6AA2\u9A57\u54E1\u7DE8\u865F\u7AE0", main: "\u5408\u683C", sub: "\u6AA2\u9A57\u54E1", code: "01", inverted: true }
    ]),
    // 高頻行業印章（工程、報關物流、財務出納、圖書檔案）
    make("", "\u5DE5\u7A0B\u7AE3\u5DE5\u5716\u7AE0\uFF0880\xD750 mm\uFF09", "rectangle", {
      width: 640,
      height: 400,
      borderWidth: 6,
      color: red,
      borderColor: red,
      mainText: "\u5DE5\u7A0B\u7AE3\u5DE5\u5716",
      mainTextConfig: baseText(28, "line", kaiFont, { bold: true }),
      tableRows: [
        { label: "\u627F\u9020\u5EE0\u5546", value: "\u6668\u5149\u71DF\u9020\u80A1\u4EFD\u6709\u9650\u516C\u53F8" },
        { label: "\u7DE8\u88FD\u4EBA / \u6280\u5E2B", value: "\u9673\u5DE5 / \u6797\u6280\u5E2B" },
        { label: "\u76E3\u9020\u5DE5\u7A0B\u5E2B", value: "\u9EC3\u6280\u5E2B" },
        { label: "\u76E3\u9020\u4E3B\u7BA1", value: "\u5433\u4E3B\u7BA1" },
        { label: "\u7AE3\u5DE5\u65E5\u671F", value: formatSealDate("YYYY.MM.DD", today) }
      ],
      physicalWidthMm: 80,
      physicalHeightMm: 50,
      regionVariant: "TW"
    }),
    make("", "\u5831\u95DC\u5C08\u7528\u7AE0\uFF0850\xD736 mm\uFF09", "oval", {
      width: 500,
      height: 360,
      borderWidth: 9,
      color: hkBlue,
      borderColor: hkBlue,
      mainText: "\u6668\u5149\u570B\u969B\u8CBF\u6613\u6709\u9650\u516C\u53F8",
      mainTextConfig: baseText(26, "upperArc", kaiFont, { inset: 10, wordSpacing: 3 }),
      subText: "\u5831\u95DC\u5C08\u7528\u7AE0",
      subTextConfig: baseText(28, "line", kaiFont),
      code: "\u7D71\u7DE8 24581930",
      codeConfig: baseText(18, "lowerArc", sansFont),
      physicalWidthMm: 50,
      physicalHeightMm: 36,
      regionVariant: "TW"
    }),
    make("", "\u8CA8\u904B\u9A57\u6536\u7C3D\u6536\u7AE0", "rectangle", {
      width: 490,
      height: 280,
      borderWidth: 7,
      color: hkBlue,
      borderColor: hkBlue,
      mainText: "\u9A57\u6536\u7C3D\u6536",
      date: formatSealDate("YYYY.MM.DD", today),
      subText: "\u9EDE\u6536\u4EBA\u54E1\uFF1A________",
      mainTextConfig: baseText(32, "line", sansFont, { bold: true }),
      dateConfig: baseText(32, "line", "Arial", { color: red, bold: true }),
      subTextConfig: baseText(22, "line", sansFont),
      dateBand: true,
      dividers: true,
      dynamicDateFormat: "YYYY.MM.DD",
      autoTodayDate: true,
      physicalWidthMm: 49,
      physicalHeightMm: 28,
      regionVariant: "TW"
    }),
    make("", "\u73FE\u91D1\u6536\u8A16", "rectangle", {
      width: 380,
      height: 140,
      borderWidth: 6,
      color: red,
      borderColor: red,
      mainText: "\u73FE\u91D1\u6536\u8A16",
      mainTextConfig: baseText(46, "line", kaiFont, { bold: true }),
      physicalWidthMm: 38,
      physicalHeightMm: 14,
      regionVariant: "TW"
    }),
    make("", "\u5DF2\u5831\u92B7", "rectangle", {
      width: 340,
      height: 140,
      borderWidth: 6,
      color: "#1b7a43",
      borderColor: "#1b7a43",
      mainText: "\u5DF2\u5831\u92B7",
      mainTextConfig: baseText(46, "line", kaiFont, { bold: true }),
      physicalWidthMm: 34,
      physicalHeightMm: 14,
      regionVariant: "TW"
    }),
    make("", "\u85CF\u66F8\u5370\uFF08\u7BC6\u9AD4\uFF09", "square", {
      width: 320,
      height: 320,
      borderWidth: 6,
      color: vermilion,
      borderColor: vermilion,
      mainText: "\u6E05\u98A8\u95A3\u85CF",
      mainTextConfig: baseText(76, "vertical", "EBAS"),
      carvingStyle: "yang",
      frameStyle: "outerBorder",
      distressed: true,
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "TW"
    }),
    make("", "\u5716\u66F8\u8A3B\u92B7\u7AE0\uFF08\u5DF2\u5254\u9664\uFF09", "rectangle", {
      width: 400,
      height: 150,
      borderWidth: 6,
      color: "#242424",
      borderColor: "#242424",
      mainText: "\u8A3B\u92B7 \xB7 \u5DF2\u5254\u9664",
      mainTextConfig: baseText(38, "line", sansFont, { bold: true }),
      physicalWidthMm: 40,
      physicalHeightMm: 15,
      regionVariant: "TW"
    }),
    make("", "\u4E2D\u82F1\u6587\u516C\u7AE0", "circle", {
      width: 400,
      height: 400,
      borderWidth: 9,
      color: red,
      borderColor: red,
      mainText: "MORNING LIGHT INTERNATIONAL TRADING CO., LTD.",
      innerRingText: "\u6668\u5149\u570B\u969B\u8CBF\u6613\u6709\u9650\u516C\u53F8",
      mainTextConfig: baseText(21, "upperArc", "Arial", { bold: true, wordSpacing: 1 }),
      innerRingTextConfig: baseText(27, "upperArc", kaiFont, { wordSpacing: 3 }),
      innerRing: true,
      innerRingRatio: 0.67,
      centerIcon: "star",
      centerIconSize: 52,
      physicalWidthMm: 42,
      physicalHeightMm: 42,
      regionVariant: "HK"
    }),
    make("", "\u4E2D\u82F1\u6587\u5408\u7D04\u7AE0", "circle", {
      width: 400,
      height: 400,
      borderWidth: 9,
      color: red,
      borderColor: red,
      mainText: "MORNING LIGHT TECHNOLOGY CO., LTD.",
      innerRingText: "\u6668\u5149\u79D1\u6280\u6709\u9650\u516C\u53F8",
      subText: "\u5408\u7D04\u5C08\u7528\u7AE0",
      mainTextConfig: baseText(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
      innerRingTextConfig: baseText(27, "upperArc", kaiFont, { wordSpacing: 3 }),
      subTextConfig: baseText(24, "line", kaiFont, { wordSpacing: 2 }),
      innerRing: true,
      innerRingRatio: 0.67,
      centerIcon: "star",
      centerIconSize: 46,
      physicalWidthMm: 42,
      physicalHeightMm: 42,
      regionVariant: "HK"
    }),
    make("", "\u6CE2\u6D6A\u82B1\u908A\u6A6B\u5E45\u7AE0", "circle", {
      width: 400,
      height: 400,
      borderWidth: 9,
      color: hkBlue,
      borderColor: hkBlue,
      mainText: "PATENTED  PATENTED",
      subText: "PATENTED",
      code: "PATENTED  PATENTED",
      mainTextConfig: baseText(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
      subTextConfig: baseText(52, "line", "Arial", { bold: true, wordSpacing: 4 }),
      codeConfig: baseText(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
      outerRingStyle: "scalloped",
      bannerStyle: "tilted",
      distressed: true,
      physicalWidthMm: 42,
      physicalHeightMm: 42
    }),
    make("", "\u92F8\u9F52\u8A8D\u8B49\u5FBD\u7AE0", "circle", {
      width: 400,
      height: 400,
      borderWidth: 9,
      color: red,
      borderColor: red,
      mainText: "QUALITY CONTROL",
      subText: "CERTIFIED",
      code: "QUALITY CONTROL",
      mainTextConfig: baseText(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
      subTextConfig: baseText(50, "line", "Arial", { bold: true, wordSpacing: 4 }),
      codeConfig: baseText(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
      outerRingStyle: "serratedBand",
      bannerStyle: "horizontal",
      bannerVariant: "solidFill",
      centerIcon: "crown",
      centerIconSize: 44,
      distressed: true,
      physicalWidthMm: 42,
      physicalHeightMm: 42
    }),
    make("", "\u96D9\u5708\u659C\u5E45\u5931\u6548\u7AE0", "circle", {
      width: 400,
      height: 400,
      borderWidth: 9,
      color: red,
      borderColor: red,
      mainText: "",
      subText: "\u6B64\u6587\u4EF6\u5DF2\u5931\u6548",
      mainTextConfig: baseText(22, "upperArc", kaiFont),
      subTextConfig: baseText(48, "line", kaiFont, { bold: true, wordSpacing: 4 }),
      doubleOuterRing: true,
      bannerStyle: "tilted",
      bannerVariant: "doubleLine",
      distressed: true,
      physicalWidthMm: 42,
      physicalHeightMm: 42
    }),
    make("", "\u661F\u74B0\u7570\u5F62\u7AE0", "circle", {
      width: 400,
      height: 400,
      borderWidth: 9,
      color: red,
      borderColor: red,
      mainText: "INCREASE  INCREASE",
      subText: "INCREASE",
      code: "INCREASE  INCREASE",
      mainTextConfig: baseText(22, "upperArc", "Arial", { bold: true, wordSpacing: 2 }),
      subTextConfig: baseText(52, "line", "Arial", { bold: true, wordSpacing: 4 }),
      codeConfig: baseText(22, "lowerArc", "Arial", { bold: true, wordSpacing: 2 }),
      outerRingStyle: "starRing",
      bannerStyle: "tilted",
      bannerVariant: "borderless",
      distressed: true,
      physicalWidthMm: 42,
      physicalHeightMm: 42
    }),
    make("", "\u516B\u89D2\u7570\u5F62\u7AE0", "circle", {
      width: 400,
      height: 400,
      borderWidth: 9,
      color: hkBlue,
      borderColor: hkBlue,
      mainText: "\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8",
      subText: "\u5BE9\u6838\u5C08\u7528\u7AE0",
      mainTextConfig: baseText(28, "upperArc", kaiFont, { inset: 32, wordSpacing: 3 }),
      subTextConfig: baseText(26, "line", kaiFont, { wordSpacing: 2, bold: true }),
      outerRingStyle: "octagon",
      centerIcon: "star",
      centerIconSize: 48,
      physicalWidthMm: 42,
      physicalHeightMm: 42
    }),
    make("", "\u516D\u908A\u5F62\u79D1\u6280\u5FBD\u7AE0", "circle", {
      width: 400,
      height: 400,
      borderWidth: 9,
      color: hkBlue,
      borderColor: hkBlue,
      mainText: "\u6668\u5149\u79D1\u6280\u80A1\u4EFD\u6709\u9650\u516C\u53F8",
      subText: "TECH CERTIFIED",
      mainTextConfig: baseText(24, "upperArc", kaiFont, { inset: 44, wordSpacing: 2 }),
      subTextConfig: baseText(22, "line", "Arial", { bold: true, wordSpacing: 2 }),
      outerRingStyle: "hexagon",
      centerIcon: "gear",
      centerIconSize: 48,
      physicalWidthMm: 42,
      physicalHeightMm: 42
    }),
    make("", "\u83F1\u5F62\u8CEA\u6AA2\u5408\u683C\u7AE0", "circle", {
      width: 400,
      height: 400,
      borderWidth: 9,
      color: "#1b7a43",
      borderColor: "#1b7a43",
      mainText: "",
      subText: "\u51FA\u5EE0\u6AA2\u9A57\u5408\u683C",
      mainTextConfig: baseText(20, "upperArc", kaiFont),
      subTextConfig: baseText(38, "line", kaiFont, { bold: true, wordSpacing: 3 }),
      outerRingStyle: "diamond",
      bannerStyle: "horizontal",
      bannerVariant: "doubleLine",
      centerIcon: "shieldCheck",
      centerIconSize: 42,
      physicalWidthMm: 42,
      physicalHeightMm: 42
    }),
    make("", "\u76FE\u724C\u54C1\u724C\u8A8D\u8B49\u7AE0", "circle", {
      width: 400,
      height: 400,
      borderWidth: 9,
      color: hkBlue,
      borderColor: hkBlue,
      mainText: "QUALITY ASSURANCE",
      subText: "\u54C1\u724C\u6388\u6B0A\u8A8D\u8B49",
      mainTextConfig: baseText(19, "upperArc", "Arial", { bold: true, wordSpacing: 1 }),
      subTextConfig: baseText(38, "line", kaiFont, { bold: true, wordSpacing: 3 }),
      outerRingStyle: "shield",
      bannerStyle: "horizontal",
      bannerVariant: "solidFill",
      centerIcon: "shieldCheck",
      centerIconSize: 42,
      physicalWidthMm: 42,
      physicalHeightMm: 42
    }),
    make("", "\u4E2D\u82F1\u6587\u6A62\u5713\u5408\u7D04\u7AE0", "oval", {
      width: 500,
      height: 340,
      borderWidth: 9,
      color: red,
      borderColor: red,
      mainText: "MORNING LIGHT INTERNATIONAL CO., LTD.",
      innerRingText: "\u6668\u5149\u570B\u969B\u8CBF\u6613\u6709\u9650\u516C\u53F8",
      subText: "\u5408\u7D04\u5C08\u7528\u7AE0",
      mainTextConfig: baseText(20, "upperArc", "Arial", { bold: true, wordSpacing: 1 }),
      innerRingTextConfig: baseText(22, "upperArc", kaiFont, { wordSpacing: 2 }),
      subTextConfig: baseText(24, "line", kaiFont, { bold: true, wordSpacing: 2 }),
      innerRing: true,
      innerRingRatio: 0.66,
      centerIcon: "star",
      centerIconSize: 40,
      physicalWidthMm: 45,
      physicalHeightMm: 30,
      regionVariant: "HK"
    }),
    make("", "\u570B\u98A8\u7AF9\u77F3\u7AE0", "rectangle", {
      width: 190,
      height: 340,
      borderWidth: 5,
      color: vermilion,
      borderColor: vermilion,
      mainText: "\u7AF9",
      subText: "",
      mainTextConfig: baseText(112, "column", "EBAS", { offsetY: 16 }),
      carvingStyle: "yin",
      frameStyle: "single",
      organicFrame: true,
      artMotif: "bamboo",
      distressed: true,
      distressedWear: 58,
      distressedScratch: 22,
      distressedSmudge: 45,
      physicalWidthMm: 16,
      physicalHeightMm: 28,
      regionVariant: "TW"
    }),
    make("", "\u570B\u98A8\u5BD2\u6885\u7AE0", "rectangle", {
      width: 190,
      height: 340,
      borderWidth: 5,
      color: vermilion,
      borderColor: vermilion,
      mainText: "\u6885",
      subText: "",
      mainTextConfig: baseText(112, "column", "EBAS", { offsetY: -12 }),
      carvingStyle: "yin",
      frameStyle: "single",
      organicFrame: true,
      artMotif: "plum",
      distressed: true,
      distressedWear: 58,
      distressedScratch: 22,
      distressedSmudge: 45,
      physicalWidthMm: 16,
      physicalHeightMm: 28,
      regionVariant: "TW"
    }),
    make("", "\u570B\u98A8\u7965\u96F2\u7AE0", "rectangle", {
      width: 160,
      height: 360,
      borderWidth: 5,
      color: vermilion,
      borderColor: vermilion,
      mainText: "\u82B1\u597D\u6708\u5713",
      subText: "",
      mainTextConfig: baseText(64, "column", "EBAS", { offsetY: -8, lineSpacing: 4 }),
      carvingStyle: "yin",
      frameStyle: "single",
      organicFrame: true,
      artMotif: "cloud",
      distressed: true,
      distressedWear: 58,
      distressedScratch: 22,
      distressedSmudge: 45,
      physicalWidthMm: 14,
      physicalHeightMm: 32,
      regionVariant: "TW"
    }),
    make("", "\u56DB\u5B63\u77F3\u5370", "square", {
      width: 320,
      height: 320,
      borderWidth: 5,
      color: vermilion,
      borderColor: vermilion,
      mainText: "\u6625\u590F\u79CB\u51AC",
      subText: "",
      mainTextConfig: baseText(82, "vertical", "EBAS", { offsetY: -8 }),
      carvingStyle: "yin",
      frameStyle: "single",
      organicFrame: true,
      artMotif: "cloud",
      distressed: true,
      distressedWear: 58,
      distressedScratch: 22,
      distressedSmudge: 45,
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "TW"
    }),
    make("", "\u570B\u98A8\u6D77\u6D6A\u7AE0", "square", {
      width: 320,
      height: 320,
      borderWidth: 5,
      color: vermilion,
      borderColor: vermilion,
      mainText: "\u6D6A",
      subText: "",
      mainTextConfig: baseText(132, "vertical", "EBAS", { offsetY: -12 }),
      carvingStyle: "yin",
      frameStyle: "single",
      organicFrame: true,
      artMotif: "wave",
      distressed: true,
      distressedWear: 58,
      distressedScratch: 22,
      distressedSmudge: 45,
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "TW"
    }),
    make("", "\u570B\u98A8\u82B1\u9CE5\u7AE0", "square", {
      width: 320,
      height: 320,
      borderWidth: 5,
      color: vermilion,
      borderColor: vermilion,
      mainText: "\u597D",
      subText: "",
      mainTextConfig: baseText(132, "vertical", "EBAS", { offsetY: -10 }),
      carvingStyle: "yin",
      frameStyle: "single",
      organicFrame: true,
      artMotif: "plum",
      distressed: true,
      distressedWear: 58,
      distressedScratch: 22,
      distressedSmudge: 45,
      physicalWidthMm: 24,
      physicalHeightMm: 24,
      regionVariant: "TW"
    })
  ];
  const usedIds = /* @__PURE__ */ new Set();
  for (const item of items) {
    if (item.id !== void 0) usedIds.add(item.id);
  }
  let nextId = 3e3;
  return items.map((template) => {
    if (template.id !== void 0) return template;
    while (usedIds.has(nextId)) nextId += 1;
    const assigned = nextId;
    usedIds.add(assigned);
    nextId += 1;
    return { ...template, id: assigned };
  });
}
var traditionalSealTemplates = buildTraditionalChineseTemplates();
var cachedJapaneseTemplates = officeTemplates("ja");
var cachedKoreanTemplates = officeTemplates("ko");
var cachedEnglishTemplates = englishTemplates();
var cachedGermanTemplates = germanTemplates();
var cachedFrenchTemplates = frenchTemplates();
var ALL_POOLS = [
  sealTemplates,
  traditionalSealTemplates,
  cachedJapaneseTemplates,
  cachedKoreanTemplates,
  cachedEnglishTemplates,
  cachedGermanTemplates,
  cachedFrenchTemplates
];
function getTemplateById(id, language = "zh-CN") {
  const localePool = getAllTemplates(language);
  const inLocale = localePool.find((template) => template.id === id);
  if (inLocale) return inLocale;
  if (language === "zh-TW") {
    const legacyTc = legacyTraditionalTemplates.find((template) => template.id === id);
    if (legacyTc) return legacyTc;
  }
  for (const pool of ALL_POOLS) {
    const match = pool.find((template) => template.id === id);
    if (match) {
      if (match.nameKey) {
        const localized = localePool.find((template) => template.nameKey === match.nameKey);
        if (localized) return localized;
      }
      return match;
    }
  }
  return null;
}
function getAllTemplates(language = "zh-CN") {
  if (language === "ja") return cachedJapaneseTemplates;
  if (language === "ko") return cachedKoreanTemplates;
  if (language === "en") return cachedEnglishTemplates;
  if (language === "de") return cachedGermanTemplates;
  if (language === "fr") return cachedFrenchTemplates;
  if (language === "zh-TW") return traditionalSealTemplates;
  return sealTemplates;
}

// src/lib/seal-preset-codec.ts
var MAX_PRESET_LENGTH = 8192;
var SUPPORTED_LOCALES = [
  "zh-CN",
  "zh-TW",
  "ja",
  "ko",
  "en",
  "de",
  "fr"
];
var SUPPORTED_SHAPES = [
  "circle",
  "oval",
  "square",
  "rectangle",
  "triangle"
];
function isSupportedPresetLocale(value) {
  return typeof value === "string" && SUPPORTED_LOCALES.includes(value);
}
function isSupportedShape(value) {
  return typeof value === "string" && SUPPORTED_SHAPES.includes(value);
}
function clampNumber(value, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value)) return void 0;
  return Math.min(max, Math.max(min, value));
}
function sanitizeColor(value) {
  if (typeof value !== "string") return void 0;
  const trimmed = value.trim();
  if (/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return trimmed;
  }
  return void 0;
}
function sanitizeTableRows(value) {
  if (!Array.isArray(value)) return void 0;
  const rows = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item;
    if (typeof record.label === "string" && typeof record.value === "string") {
      rows.push({
        label: record.label.slice(0, 80),
        value: record.value.slice(0, 80)
      });
    }
    if (rows.length >= 12) break;
  }
  return rows.length > 0 ? rows : void 0;
}
function sanitizePreset(raw) {
  const clean = {};
  if (isSupportedPresetLocale(raw.locale)) clean.locale = raw.locale;
  if (typeof raw.templateId === "number" && Number.isInteger(raw.templateId) && raw.templateId >= 0) {
    clean.templateId = raw.templateId;
  }
  if (isSupportedShape(raw.shape)) clean.shape = raw.shape;
  if (typeof raw.name === "string" && raw.name.trim()) clean.name = raw.name.slice(0, 120);
  if (typeof raw.mainText === "string") clean.mainText = raw.mainText.slice(0, 300);
  if (typeof raw.innerRingText === "string") clean.innerRingText = raw.innerRingText.slice(0, 200);
  if (typeof raw.subText === "string") clean.subText = raw.subText.slice(0, 300);
  if (typeof raw.code === "string") clean.code = raw.code.slice(0, 80);
  if (typeof raw.date === "string") clean.date = raw.date.slice(0, 80);
  const color = sanitizeColor(raw.color);
  if (color) clean.color = color;
  const borderColor = sanitizeColor(raw.borderColor);
  if (borderColor) clean.borderColor = borderColor;
  if (typeof raw.fontFamily === "string" && raw.fontFamily.trim()) {
    clean.fontFamily = raw.fontFamily.trim().slice(0, 80);
  }
  if (raw.centerIcon === "star" || raw.centerIcon === "none" || raw.centerIcon === "crown" || raw.centerIcon === "shieldCheck" || raw.centerIcon === "globe" || raw.centerIcon === "gear" || raw.centerIcon === "scale") {
    clean.centerIcon = raw.centerIcon;
  }
  if (raw.carvingStyle === "yang" || raw.carvingStyle === "yin") {
    clean.carvingStyle = raw.carvingStyle;
  }
  if (raw.frameStyle === "single" || raw.frameStyle === "outerBorder" || raw.frameStyle === "grid") {
    clean.frameStyle = raw.frameStyle;
  }
  if (typeof raw.distressed === "boolean") clean.distressed = raw.distressed;
  if (typeof raw.outlineText === "boolean") clean.outlineText = raw.outlineText;
  const width = clampNumber(raw.width, 80, 1e3);
  if (width !== void 0) clean.width = width;
  const height = clampNumber(raw.height, 80, 1e3);
  if (height !== void 0) clean.height = height;
  const borderWidth = clampNumber(raw.borderWidth, 1, 40);
  if (borderWidth !== void 0) clean.borderWidth = borderWidth;
  const physicalWidthMm = clampNumber(raw.physicalWidthMm, 5, 200);
  if (physicalWidthMm !== void 0) clean.physicalWidthMm = physicalWidthMm;
  const physicalHeightMm = clampNumber(raw.physicalHeightMm, 5, 200);
  if (physicalHeightMm !== void 0) clean.physicalHeightMm = physicalHeightMm;
  if (typeof raw.lockPhysicalSize === "boolean") clean.lockPhysicalSize = raw.lockPhysicalSize;
  if (typeof raw.doubleOuterRing === "boolean") clean.doubleOuterRing = raw.doubleOuterRing;
  if (typeof raw.innerRing === "boolean") clean.innerRing = raw.innerRing;
  if (raw.outerRingStyle === "solid" || raw.outerRingStyle === "serrated" || raw.outerRingStyle === "scalloped" || raw.outerRingStyle === "serratedBand" || raw.outerRingStyle === "starRing" || raw.outerRingStyle === "octagon" || raw.outerRingStyle === "hexagon" || raw.outerRingStyle === "diamond" || raw.outerRingStyle === "shield") {
    clean.outerRingStyle = raw.outerRingStyle;
  }
  if (raw.bannerStyle === "none" || raw.bannerStyle === "horizontal" || raw.bannerStyle === "tilted") {
    clean.bannerStyle = raw.bannerStyle;
  }
  if (raw.bannerVariant === "doubleLine" || raw.bannerVariant === "solidFill" || raw.bannerVariant === "borderless") {
    clean.bannerVariant = raw.bannerVariant;
  }
  const bannerAngle = clampNumber(raw.bannerAngle, -35, 35);
  if (bannerAngle !== void 0) clean.bannerAngle = Math.round(bannerAngle);
  const outerRingTeeth = clampNumber(raw.outerRingTeeth, 12, 120);
  if (outerRingTeeth !== void 0) clean.outerRingTeeth = Math.round(outerRingTeeth);
  const innerRingRatio = clampNumber(raw.innerRingRatio, 0.35, 0.78);
  if (innerRingRatio !== void 0) clean.innerRingRatio = innerRingRatio;
  if (raw.innerRingStyle === "solid" || raw.innerRingStyle === "double") {
    clean.innerRingStyle = raw.innerRingStyle;
  }
  if (raw.ringSeparators === "none" || raw.ringSeparators === "stars" || raw.ringSeparators === "dots") {
    clean.ringSeparators = raw.ringSeparators;
  }
  const mainFontSize = clampNumber(raw.mainFontSize, 8, 120);
  if (mainFontSize !== void 0) clean.mainFontSize = mainFontSize;
  const subFontSize = clampNumber(raw.subFontSize, 8, 120);
  if (subFontSize !== void 0) clean.subFontSize = subFontSize;
  const codeFontSize = clampNumber(raw.codeFontSize, 8, 120);
  if (codeFontSize !== void 0) clean.codeFontSize = codeFontSize;
  const dateFontSize = clampNumber(raw.dateFontSize, 8, 120);
  if (dateFontSize !== void 0) clean.dateFontSize = dateFontSize;
  const mainInset = clampNumber(raw.mainInset, 0, 80);
  if (mainInset !== void 0) clean.mainInset = mainInset;
  const codeInset = clampNumber(raw.codeInset, 0, 80);
  if (codeInset !== void 0) clean.codeInset = codeInset;
  const tableRows = sanitizeTableRows(raw.tableRows);
  if (tableRows) clean.tableRows = tableRows;
  return clean;
}
function bytesToBase64Url(bytes) {
  let binary = "";
  const chunkSize = 32768;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function encodeSealPreset(input) {
  const clean = sanitizePreset(input);
  const json = JSON.stringify(clean);
  const bytes = new TextEncoder().encode(json);
  const encoded = bytesToBase64Url(bytes);
  if (encoded.length > MAX_PRESET_LENGTH) {
    throw new RangeError(
      `Encoded seal preset exceeds maximum length (${encoded.length} > ${MAX_PRESET_LENGTH})`
    );
  }
  return encoded;
}

// src/lib/seal-preset.ts
var DEFAULT_SITE_URL = "https://seal.oncebench.com";
function cloneTextConfig(cfg) {
  return cfg ? { ...cfg } : void 0;
}
function cloneSealConfig(config) {
  return {
    ...config,
    mainTextConfig: { ...config.mainTextConfig },
    innerRingTextConfig: cloneTextConfig(config.innerRingTextConfig),
    subTextConfig: { ...config.subTextConfig },
    codeConfig: cloneTextConfig(config.codeConfig),
    dateConfig: cloneTextConfig(config.dateConfig),
    tableRows: config.tableRows ? config.tableRows.map((row) => ({ ...row })) : void 0
  };
}
function buildDefaultSeal(shape) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const baseColor = "#cf3029";
  const curved = shape === "circle" || shape === "oval";
  const dimensions = {
    circle: { width: 400, height: 400, borderWidth: 10 },
    oval: { width: 500, height: 300, borderWidth: 10 },
    square: { width: 320, height: 320, borderWidth: 6 },
    rectangle: { width: 400, height: 160, borderWidth: 6 },
    triangle: { width: 400, height: 346, borderWidth: 6 }
  };
  const dim = dimensions[shape];
  const mainTextConfig = shape === "square" ? { fontFamily: "SimSun", fontSize: 76, layout: "vertical", offsetY: 0, wordSpacing: 0 } : curved ? { fontFamily: "SimSun", fontSize: 36, layout: "upperArc", offsetY: 0, wordSpacing: 5 } : { fontFamily: "SimSun", fontSize: 52, layout: "line", offsetY: 0, wordSpacing: 2 };
  return {
    name: "\u7535\u5B50\u5370\u7AE0",
    type: shape,
    config: {
      width: dim.width,
      height: dim.height,
      borderWidth: dim.borderWidth,
      color: baseColor,
      borderColor: baseColor,
      mainText: shape === "square" ? "\u67D0\u67D0\u67D0\u5370" : "\u793A\u4F8B\u79D1\u6280\u6709\u9650\u516C\u53F8",
      subText: "",
      mainTextConfig,
      subTextConfig: {
        fontFamily: "SimSun",
        fontSize: curved ? 30 : 32,
        layout: "line",
        offsetY: 0,
        wordSpacing: 0
      },
      codeConfig: {
        fontFamily: "Arial",
        fontSize: 20,
        layout: curved ? "lowerArc" : "line",
        offsetY: 0,
        wordSpacing: 0
      },
      dateConfig: {
        fontFamily: "Arial",
        fontSize: 18,
        layout: "line",
        offsetY: 0,
        wordSpacing: 0
      },
      centerIcon: shape === "circle" ? "star" : "none",
      centerIconSize: 52
    },
    createdAt: now,
    updatedAt: now
  };
}
function buildSealFromPreset(rawInput) {
  const input = sanitizePreset(rawInput);
  const locale = input.locale ?? "zh-CN";
  const now = (/* @__PURE__ */ new Date()).toISOString();
  let base = null;
  if (input.templateId !== void 0) {
    const matched = getTemplateById(input.templateId, locale);
    if (matched) {
      base = {
        ...matched,
        id: void 0,
        config: cloneSealConfig(matched.config),
        createdAt: now,
        updatedAt: now
      };
    }
  }
  const seal = base ?? buildDefaultSeal(input.shape ?? "circle");
  if (input.shape && !base) {
    seal.type = input.shape;
  } else if (input.shape && base && base.type !== input.shape) {
    seal.type = input.shape;
  }
  const cfg = seal.config;
  const curved = seal.type === "circle" || seal.type === "oval";
  if (input.mainText !== void 0) cfg.mainText = input.mainText;
  if (input.innerRingText !== void 0) {
    cfg.innerRingText = input.innerRingText || void 0;
    if (cfg.innerRingText && !cfg.innerRingTextConfig) {
      cfg.innerRingTextConfig = {
        fontFamily: "SimSun",
        fontSize: 27,
        layout: "upperArc",
        offsetY: 0,
        wordSpacing: 3
      };
    }
  }
  if (input.subText !== void 0) cfg.subText = input.subText;
  if (input.code !== void 0) cfg.code = input.code || void 0;
  if (input.date !== void 0) cfg.date = input.date || void 0;
  if (input.color !== void 0) {
    cfg.color = input.color;
    if (input.borderColor === void 0) {
      cfg.borderColor = input.color;
    }
  }
  if (input.borderColor !== void 0) {
    cfg.borderColor = input.borderColor;
  }
  if (input.fontFamily !== void 0) {
    cfg.mainTextConfig = { ...cfg.mainTextConfig, fontFamily: input.fontFamily };
    cfg.subTextConfig = { ...cfg.subTextConfig, fontFamily: input.fontFamily };
    if (cfg.codeConfig) {
      cfg.codeConfig = { ...cfg.codeConfig, fontFamily: input.fontFamily };
    }
    if (cfg.dateConfig) {
      cfg.dateConfig = { ...cfg.dateConfig, fontFamily: input.fontFamily };
    }
  }
  if (input.centerIcon !== void 0) {
    cfg.centerIcon = input.centerIcon;
  }
  if (input.carvingStyle !== void 0) {
    cfg.carvingStyle = input.carvingStyle;
  }
  if (input.frameStyle !== void 0) {
    cfg.frameStyle = input.frameStyle;
  }
  if (input.distressed !== void 0) {
    cfg.distressed = input.distressed;
  }
  if (input.outlineText !== void 0) {
    cfg.outlineText = input.outlineText;
  }
  if (input.width !== void 0) {
    cfg.width = input.width;
  }
  if (input.height !== void 0) {
    cfg.height = input.height;
  }
  if (input.borderWidth !== void 0) {
    cfg.borderWidth = input.borderWidth;
  }
  cfg.borderWidth = Math.max(
    1,
    Math.min(cfg.borderWidth, Math.floor((Math.min(cfg.width, cfg.height) - 4) / 2))
  );
  if (input.physicalWidthMm !== void 0) {
    cfg.physicalWidthMm = input.physicalWidthMm;
  }
  if (input.physicalHeightMm !== void 0) {
    cfg.physicalHeightMm = input.physicalHeightMm;
  }
  if (input.lockPhysicalSize !== void 0) {
    cfg.lockPhysicalSize = input.lockPhysicalSize;
  }
  if (input.doubleOuterRing !== void 0) {
    cfg.doubleOuterRing = input.doubleOuterRing;
  }
  if (input.innerRing !== void 0) {
    cfg.innerRing = input.innerRing;
  }
  if (input.outerRingStyle !== void 0) {
    cfg.outerRingStyle = input.outerRingStyle;
  }
  if (input.bannerStyle !== void 0) {
    cfg.bannerStyle = input.bannerStyle;
  }
  if (input.bannerVariant !== void 0) {
    cfg.bannerVariant = input.bannerVariant;
  }
  if (input.bannerAngle !== void 0) {
    cfg.bannerAngle = input.bannerAngle;
  }
  if (input.outerRingTeeth !== void 0) {
    cfg.outerRingTeeth = input.outerRingTeeth;
  }
  if (input.innerRingRatio !== void 0) {
    cfg.innerRingRatio = input.innerRingRatio;
  }
  if (input.innerRingStyle !== void 0) {
    cfg.innerRingStyle = input.innerRingStyle;
  }
  if (input.ringSeparators !== void 0) {
    cfg.ringSeparators = input.ringSeparators;
  }
  if (input.mainFontSize !== void 0) {
    cfg.mainTextConfig = { ...cfg.mainTextConfig, fontSize: input.mainFontSize, bold: true };
  }
  if (input.subFontSize !== void 0) {
    cfg.subTextConfig = { ...cfg.subTextConfig, fontSize: input.subFontSize, bold: true };
  }
  if (input.mainInset !== void 0) {
    cfg.mainTextConfig = { ...cfg.mainTextConfig, inset: input.mainInset };
  }
  if (input.tableRows !== void 0) {
    cfg.tableRows = input.tableRows.map((r) => ({ ...r }));
  }
  if (cfg.code && !cfg.codeConfig) {
    cfg.codeConfig = {
      fontFamily: input.fontFamily ?? "Arial",
      fontSize: input.codeFontSize ?? 20,
      layout: curved ? "lowerArc" : "line",
      offsetY: 0,
      wordSpacing: 0,
      ...input.codeInset !== void 0 ? { inset: input.codeInset } : {}
    };
  } else if (cfg.codeConfig) {
    if (input.codeFontSize !== void 0) {
      cfg.codeConfig = { ...cfg.codeConfig, fontSize: input.codeFontSize, bold: true };
    }
    if (input.codeInset !== void 0) {
      cfg.codeConfig = { ...cfg.codeConfig, inset: input.codeInset };
    }
  }
  if (cfg.date && !cfg.dateConfig) {
    cfg.dateConfig = {
      fontFamily: input.fontFamily ?? "Arial",
      fontSize: input.dateFontSize ?? 18,
      layout: "line",
      offsetY: 0,
      wordSpacing: 0
    };
  } else if (cfg.dateConfig && input.dateFontSize !== void 0) {
    cfg.dateConfig = { ...cfg.dateConfig, fontSize: input.dateFontSize, bold: true };
  }
  if (input.name) {
    seal.name = input.name;
    seal.nameKey = void 0;
  } else if (input.mainText) {
    seal.name = input.subText ? `${input.mainText} - ${input.subText}` : input.mainText;
    seal.nameKey = void 0;
  }
  return seal;
}
function normalizeSiteUrl(siteUrl = DEFAULT_SITE_URL) {
  return siteUrl.replace(/\/+$/, "") || DEFAULT_SITE_URL;
}
function buildEditorUrl(input, siteUrl = DEFAULT_SITE_URL) {
  const base = normalizeSiteUrl(siteUrl);
  const locale = input.locale && isSupportedPresetLocale(input.locale) ? input.locale : "zh-CN";
  const path2 = SEAL_EDITOR_PATHS[locale] ?? "/seal-editor";
  const preset = encodeSealPreset(input);
  return `${base}${path2}?preset=${preset}`;
}
function buildSvgRenderUrl(input, siteUrl = DEFAULT_SITE_URL, options) {
  const base = normalizeSiteUrl(siteUrl);
  const preset = encodeSealPreset(input);
  const mirrorSuffix = options?.mirror ? "&mirror=1" : "";
  return `${base}/api/mcp/render.svg?preset=${preset}${mirrorSuffix}`;
}
function buildDxfRenderUrl(input, siteUrl = DEFAULT_SITE_URL) {
  const base = normalizeSiteUrl(siteUrl);
  const preset = encodeSealPreset(input);
  return `${base}/api/mcp/render.dxf?preset=${preset}`;
}

// src/mcp/server.ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

// src/lib/seal-dxf.ts
function identityMat() {
  return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
}
function mulMat(m1, m2) {
  return {
    a: m1.a * m2.a + m1.c * m2.b,
    b: m1.b * m2.a + m1.d * m2.b,
    c: m1.a * m2.c + m1.c * m2.d,
    d: m1.b * m2.c + m1.d * m2.d,
    e: m1.a * m2.e + m1.c * m2.f + m1.e,
    f: m1.b * m2.e + m1.d * m2.f + m1.f
  };
}
function applyMat(m, x, y) {
  return {
    x: m.a * x + m.c * y + m.e,
    y: m.b * x + m.d * y + m.f
  };
}
function fmt(n) {
  if (!Number.isFinite(n)) return "0.000";
  const rounded = Math.round(n * 1e3) / 1e3;
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(3);
}
function parseFontSize(fontSpec) {
  const match = fontSpec.match(/(\d+(?:\.\d+)?)px/i);
  return match ? Number(match[1]) || 16 : 16;
}
function estimateCharWidth(char, fontSize) {
  const cp = char.codePointAt(0) ?? 0;
  if (cp === 32 || cp === 9) return fontSize * 0.35;
  if (cp >= 11904) return fontSize * 1;
  if (cp >= 65 && cp <= 90) return fontSize * 0.68;
  if (cp >= 97 && cp <= 122 || cp >= 48 && cp <= 57) return fontSize * 0.56;
  return fontSize * 0.55;
}
function sanitizeDxfText(text) {
  return text.replace(/[\r\n]+/g, " ").trim();
}
var DxfCanvasContext = class {
  constructor(widthPx, heightPx, widthMm, heightMm, mirror = false) {
    this.stack = [];
    this.state = {
      mat: identityMat(),
      font: "16px sans-serif",
      textAlign: "start",
      textBaseline: "alphabetic",
      lineWidth: 1,
      globalCompositeOperation: "source-over"
    };
    this.subpaths = [];
    this.current = null;
    this.entities = [];
    this.fillStyle = "#000000";
    this.strokeStyle = "#000000";
    this.scaleX = widthPx > 0 ? widthMm / widthPx : 1;
    this.scaleY = heightPx > 0 ? heightMm / heightPx : 1;
    this.widthMm = widthMm;
    this.heightMm = heightMm;
    this.mirror = mirror;
  }
  get lineWidth() {
    return this.state.lineWidth;
  }
  set lineWidth(v) {
    this.state.lineWidth = v;
  }
  get font() {
    return this.state.font;
  }
  set font(v) {
    this.state.font = v;
  }
  get textAlign() {
    return this.state.textAlign;
  }
  set textAlign(v) {
    this.state.textAlign = v;
  }
  get textBaseline() {
    return this.state.textBaseline;
  }
  set textBaseline(v) {
    this.state.textBaseline = v;
  }
  get globalCompositeOperation() {
    return this.state.globalCompositeOperation;
  }
  set globalCompositeOperation(v) {
    this.state.globalCompositeOperation = v;
  }
  toCad(p) {
    const world = applyMat(this.state.mat, p.x, p.y);
    const xMm = world.x * this.scaleX;
    return {
      x: this.mirror ? this.widthMm - xMm : xMm,
      y: this.heightMm - world.y * this.scaleY
    };
  }
  save() {
    this.stack.push({
      ...this.state,
      mat: { ...this.state.mat }
    });
  }
  restore() {
    const prev = this.stack.pop();
    if (prev) this.state = prev;
  }
  translate(x, y) {
    this.state.mat = mulMat(this.state.mat, { a: 1, b: 0, c: 0, d: 1, e: x, f: y });
  }
  rotate(angleRad) {
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    this.state.mat = mulMat(this.state.mat, { a: cos, b: sin, c: -sin, d: cos, e: 0, f: 0 });
  }
  scale(sx, sy) {
    this.state.mat = mulMat(this.state.mat, { a: sx, b: 0, c: 0, d: sy, e: 0, f: 0 });
  }
  setTransform(a, b, c, d, e, f) {
    this.state.mat = { a, b, c, d, e, f };
  }
  beginPath() {
    this.subpaths = [];
    this.current = null;
  }
  moveTo(x, y) {
    this.current = { pts: [this.toCad({ x, y })], closed: false };
    this.subpaths.push(this.current);
  }
  lineTo(x, y) {
    const p = this.toCad({ x, y });
    if (!this.current) {
      this.current = { pts: [p], closed: false };
      this.subpaths.push(this.current);
    } else {
      this.current.pts.push(p);
    }
  }
  closePath() {
    if (this.current) this.current.closed = true;
  }
  rect(x, y, w, h) {
    this.moveTo(x, y);
    this.lineTo(x + w, y);
    this.lineTo(x + w, y + h);
    this.lineTo(x, y + h);
    this.closePath();
  }
  arc(cx, cy, r, startAngle, endAngle, ccw = false) {
    this.ellipse(cx, cy, r, r, 0, startAngle, endAngle, ccw);
  }
  ellipse(cx, cy, rx, ry, rotation, startAngle, endAngle, ccw = false) {
    if (rx <= 0 || ry <= 0) return;
    let sweep = endAngle - startAngle;
    if (ccw && sweep > 0) sweep -= Math.PI * 2;
    if (!ccw && sweep < 0) sweep += Math.PI * 2;
    const isFull = Math.abs(sweep) >= Math.PI * 2 - 1e-4;
    const steps = Math.max(24, Math.min(128, Math.ceil(Math.abs(sweep) / (Math.PI * 2) * 96)));
    const cosR = Math.cos(rotation);
    const sinR = Math.sin(rotation);
    const pts = [];
    const count = isFull ? steps : steps + 1;
    for (let i = 0; i < count; i++) {
      const t = startAngle + sweep * i / steps;
      const lx = rx * Math.cos(t);
      const ly = ry * Math.sin(t);
      const x = cx + lx * cosR - ly * sinR;
      const y = cy + lx * sinR + ly * cosR;
      pts.push(this.toCad({ x, y }));
    }
    this.current = { pts, closed: isFull };
    this.subpaths.push(this.current);
  }
  emitPolyline(pts, closed, layer) {
    if (pts.length < 2) return;
    const lines = [
      "0",
      "POLYLINE",
      "8",
      layer,
      "66",
      "1",
      "70",
      closed ? "1" : "0"
    ];
    for (const p of pts) {
      lines.push(
        "0",
        "VERTEX",
        "8",
        layer,
        "10",
        fmt(p.x),
        "20",
        fmt(p.y),
        "30",
        "0.000"
      );
    }
    lines.push("0", "SEQEND", "8", layer);
    this.entities.push(lines.join("\n"));
  }
  emitCurrentSubpaths(layer) {
    for (const sp of this.subpaths) {
      this.emitPolyline(sp.pts, sp.closed, layer);
    }
  }
  stroke() {
    this.emitCurrentSubpaths(
      this.state.globalCompositeOperation === "destination-out" ? "CUTOUT" : "STROKE"
    );
  }
  fill() {
    this.emitCurrentSubpaths(
      this.state.globalCompositeOperation === "destination-out" ? "CUTOUT" : "FILL"
    );
  }
  fillRect(x, y, w, h) {
    this.beginPath();
    this.rect(x, y, w, h);
    this.fill();
  }
  strokeRect(x, y, w, h) {
    this.beginPath();
    this.rect(x, y, w, h);
    this.stroke();
  }
  measureText(text) {
    const size = parseFontSize(this.state.font);
    let width = 0;
    for (const ch of text) {
      width += estimateCharWidth(ch, size);
    }
    return { width };
  }
  fillText(text, x, y) {
    const clean = sanitizeDxfText(text);
    if (!clean) return;
    const p = this.toCad({ x, y });
    const sizePx = parseFontSize(this.state.font);
    const scaleYMag = Math.hypot(this.state.mat.c, this.state.mat.d) || 1;
    const textHeightMm = Math.max(0.5, sizePx * scaleYMag * this.scaleY * 0.72);
    const rotRad = this.mirror ? Math.atan2(this.state.mat.b, this.state.mat.a) : Math.atan2(-this.state.mat.b, this.state.mat.a);
    const rotDeg = (rotRad * 180 / Math.PI + 360) % 360;
    const rawHAlign = this.state.textAlign === "center" ? 1 : this.state.textAlign === "right" || this.state.textAlign === "end" ? 2 : 0;
    const hAlign = this.mirror ? rawHAlign === 0 ? 2 : rawHAlign === 2 ? 0 : 1 : rawHAlign;
    const vAlign = this.state.textBaseline === "middle" ? 2 : this.state.textBaseline === "top" || this.state.textBaseline === "hanging" ? 3 : 0;
    const layer = this.state.globalCompositeOperation === "destination-out" ? "CUTOUT_TEXT" : "TEXT";
    const lines = [
      "0",
      "TEXT",
      "8",
      layer,
      "10",
      fmt(p.x),
      "20",
      fmt(p.y),
      "30",
      "0.000",
      "40",
      fmt(textHeightMm),
      "1",
      clean,
      "50",
      fmt(rotDeg),
      ...this.mirror ? ["71", "2"] : [],
      "72",
      String(hAlign),
      "73",
      String(vAlign),
      "11",
      fmt(p.x),
      "21",
      fmt(p.y),
      "31",
      "0.000"
    ];
    this.entities.push(lines.join("\n"));
  }
  drawImage() {
  }
  toDxf(widthMm, heightMm) {
    const header = [
      "0",
      "SECTION",
      "2",
      "HEADER",
      "9",
      "$ACADVER",
      "1",
      "AC1009",
      "9",
      "$INSUNITS",
      "70",
      "4",
      // 4 = Millimeters
      "9",
      "$EXTMIN",
      "10",
      "0.000",
      "20",
      "0.000",
      "30",
      "0.000",
      "9",
      "$EXTMAX",
      "10",
      fmt(widthMm),
      "20",
      fmt(heightMm),
      "30",
      "0.000",
      "0",
      "ENDSEC"
    ];
    const tables = [
      "0",
      "SECTION",
      "2",
      "TABLES",
      "0",
      "TABLE",
      "2",
      "LAYER",
      "70",
      "5",
      ...["STROKE", "FILL", "TEXT", "CUTOUT", "CUTOUT_TEXT"].flatMap((name, i) => [
        "0",
        "LAYER",
        "2",
        name,
        "70",
        "0",
        "62",
        String(i + 1),
        "6",
        "CONTINUOUS"
      ]),
      "0",
      "ENDTAB",
      "0",
      "ENDSEC"
    ];
    const body = [
      "0",
      "SECTION",
      "2",
      "ENTITIES",
      ...this.entities,
      "0",
      "ENDSEC",
      "0",
      "EOF"
    ];
    return [...header, ...tables, ...body].join("\n") + "\n";
  }
};
function renderSealToDxf(seal, options = {}) {
  const { width, height } = seal.config;
  const { physicalWidthMm: widthMm, physicalHeightMm: heightMm } = resolveSealPhysicalMm(seal.config);
  const ctx = new DxfCanvasContext(width, height, widthMm, heightMm, Boolean(options.mirror));
  drawSeal(ctx, seal);
  return ctx.toDxf(widthMm, heightMm);
}

// src/lib/seal-svg.ts
var SAFE_SVG_HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
var SAFE_SVG_RGB_COLOR_RE = /^rgba?\(\s*(?:\d{1,3}%?\s*,\s*){2}\d{1,3}%?(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i;
var SAFE_SVG_NAMED_COLOR_RE = /^[a-zA-Z]{3,20}$/;
function sanitizeSvgColor(value, fallback = "#c52d2c") {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (SAFE_SVG_HEX_COLOR_RE.test(trimmed) || SAFE_SVG_RGB_COLOR_RE.test(trimmed) || SAFE_SVG_NAMED_COLOR_RE.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}
var SAFE_SVG_DATA_URL_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=\s]+$/i;
function isSafeSvgDataUrl(value) {
  return typeof value === "string" && SAFE_SVG_DATA_URL_RE.test(value.trim());
}
function escapeXml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function fmt2(n) {
  if (!Number.isFinite(n)) return "0";
  const rounded = Math.round(n * 1e3) / 1e3;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}
function parseFont(fontSpec) {
  const match = fontSpec.trim().match(/^((?:(?:bold|italic)\s+)*)(\d+(?:\.\d+)?)px\s+([\s\S]+)$/i);
  if (!match) {
    return { bold: /\bbold\b/i.test(fontSpec), size: 16, family: "sans-serif" };
  }
  return {
    bold: Boolean(match[1] && /bold/i.test(match[1])),
    size: Number(match[2]) || 16,
    family: match[3].trim()
  };
}
function hashSvgContent(parts) {
  let hash = 2166136261;
  for (const part of parts) {
    for (let i = 0; i < part.length; i++) {
      hash ^= part.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
  }
  return (hash >>> 0).toString(36);
}
function mapFontFamily(rawFamily) {
  return resolveCanvasFontFamily(rawFamily);
}
function estimateCharWidth2(char, fontSize) {
  const cp = char.codePointAt(0) ?? 0;
  if (cp === 32 || cp === 9) return fontSize * 0.35;
  if (cp >= 11904) return fontSize * 1;
  if (cp >= 65 && cp <= 90) return fontSize * 0.68;
  if (cp >= 97 && cp <= 122 || cp >= 48 && cp <= 57) return fontSize * 0.56;
  if (":.,;!|'`".includes(char)) return fontSize * 0.35;
  return fontSize * 0.55;
}
var SvgCanvasContext = class {
  constructor() {
    this.stack = [];
    this.state = {
      transforms: [],
      fillStyle: "#000000",
      strokeStyle: "#000000",
      lineWidth: 1,
      font: "16px sans-serif",
      textAlign: "start",
      textBaseline: "alphabetic",
      globalCompositeOperation: "source-over"
    };
    this.pathOps = [];
    this.layers = [{ items: [], cutouts: [] }];
    this.usesSealScript = false;
  }
  get fillStyle() {
    return this.state.fillStyle;
  }
  set fillStyle(value) {
    this.state.fillStyle = value;
  }
  get strokeStyle() {
    return this.state.strokeStyle;
  }
  set strokeStyle(value) {
    this.state.strokeStyle = value;
  }
  get lineWidth() {
    return this.state.lineWidth;
  }
  set lineWidth(value) {
    this.state.lineWidth = value;
  }
  get font() {
    return this.state.font;
  }
  set font(value) {
    this.state.font = value;
  }
  get textAlign() {
    return this.state.textAlign;
  }
  set textAlign(value) {
    this.state.textAlign = value;
  }
  get textBaseline() {
    return this.state.textBaseline;
  }
  set textBaseline(value) {
    this.state.textBaseline = value;
  }
  get globalCompositeOperation() {
    return this.state.globalCompositeOperation;
  }
  set globalCompositeOperation(value) {
    this.state.globalCompositeOperation = value;
  }
  save() {
    this.stack.push({
      ...this.state,
      transforms: [...this.state.transforms]
    });
  }
  restore() {
    const prev = this.stack.pop();
    if (prev) this.state = prev;
  }
  translate(x, y) {
    if (x === 0 && y === 0) return;
    this.state.transforms.push(`translate(${fmt2(x)},${fmt2(y)})`);
  }
  rotate(angleRad) {
    if (angleRad === 0) return;
    const deg = angleRad * 180 / Math.PI;
    this.state.transforms.push(`rotate(${fmt2(deg)})`);
  }
  scale(sx, sy) {
    if (sx === 1 && sy === 1) return;
    this.state.transforms.push(`scale(${fmt2(sx)},${fmt2(sy)})`);
  }
  setTransform(a, b, c, d, e, f) {
    if (a === 1 && b === 0 && c === 0 && d === 1 && e === 0 && f === 0) {
      this.state.transforms = [];
      return;
    }
    this.state.transforms = [`matrix(${fmt2(a)},${fmt2(b)},${fmt2(c)},${fmt2(d)},${fmt2(e)},${fmt2(f)})`];
  }
  beginPath() {
    this.pathOps = [];
  }
  moveTo(x, y) {
    this.pathOps.push(`M${fmt2(x)} ${fmt2(y)}`);
  }
  lineTo(x, y) {
    this.pathOps.push(`L${fmt2(x)} ${fmt2(y)}`);
  }
  quadraticCurveTo(cpx, cpy, x, y) {
    this.pathOps.push(`Q${fmt2(cpx)} ${fmt2(cpy)} ${fmt2(x)} ${fmt2(y)}`);
  }
  bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y) {
    this.pathOps.push(`C${fmt2(cp1x)} ${fmt2(cp1y)} ${fmt2(cp2x)} ${fmt2(cp2y)} ${fmt2(x)} ${fmt2(y)}`);
  }
  clip() {
  }
  closePath() {
    this.pathOps.push("Z");
  }
  rect(x, y, w, h) {
    this.pathOps.push(`M${fmt2(x)} ${fmt2(y)}h${fmt2(w)}v${fmt2(h)}h${fmt2(-w)}Z`);
  }
  arc(cx, cy, r, startAngle, endAngle, ccw = false) {
    this.ellipse(cx, cy, r, r, 0, startAngle, endAngle, ccw);
  }
  ellipse(cx, cy, rx, ry, rotation, startAngle, endAngle, ccw = false) {
    if (rx <= 0 || ry <= 0) return;
    const sweep = ccw ? startAngle - endAngle : endAngle - startAngle;
    const absSweep = Math.abs(sweep);
    const pointAt = (angle) => {
      const lx = rx * Math.cos(angle);
      const ly = ry * Math.sin(angle);
      if (rotation === 0) {
        return { x: cx + lx, y: cy + ly };
      }
      const cosR = Math.cos(rotation);
      const sinR = Math.sin(rotation);
      return {
        x: cx + lx * cosR - ly * sinR,
        y: cy + lx * sinR + ly * cosR
      };
    };
    const rotDeg = rotation * 180 / Math.PI;
    const sweepFlag = ccw ? 0 : 1;
    if (absSweep >= Math.PI * 2 - 1e-5) {
      const p0 = pointAt(startAngle);
      const pMid = pointAt(startAngle + Math.PI);
      this.pathOps.push(
        `M${fmt2(p0.x)} ${fmt2(p0.y)}A${fmt2(rx)} ${fmt2(ry)} ${fmt2(rotDeg)} 0 ${sweepFlag} ${fmt2(pMid.x)} ${fmt2(pMid.y)}A${fmt2(rx)} ${fmt2(ry)} ${fmt2(rotDeg)} 0 ${sweepFlag} ${fmt2(p0.x)} ${fmt2(p0.y)}Z`
      );
      return;
    }
    const pStart = pointAt(startAngle);
    const pEnd = pointAt(endAngle);
    const largeArc = absSweep > Math.PI ? 1 : 0;
    const cmd = this.pathOps.length === 0 ? "M" : "L";
    this.pathOps.push(
      `${cmd}${fmt2(pStart.x)} ${fmt2(pStart.y)}A${fmt2(rx)} ${fmt2(ry)} ${fmt2(rotDeg)} ${largeArc} ${sweepFlag} ${fmt2(pEnd.x)} ${fmt2(pEnd.y)}`
    );
  }
  transformAttr() {
    return this.state.transforms.length > 0 ? ` transform="${this.state.transforms.join(" ")}"` : "";
  }
  pushElement(el) {
    let current = this.layers[this.layers.length - 1];
    if (this.state.globalCompositeOperation === "destination-out") {
      current.cutouts.push(el);
    } else {
      if (current.cutouts.length > 0) {
        current = { items: [], cutouts: [] };
        this.layers.push(current);
      }
      current.items.push(el);
    }
  }
  effectiveColor(color) {
    return this.state.globalCompositeOperation === "destination-out" ? "#000000" : sanitizeSvgColor(color);
  }
  stroke() {
    if (this.pathOps.length === 0) return;
    const d = this.pathOps.join("");
    const color = escapeXml(this.effectiveColor(this.state.strokeStyle));
    this.pushElement(
      `<path d="${d}" fill="none" stroke="${color}" stroke-width="${fmt2(this.state.lineWidth)}"${this.transformAttr()}/>`
    );
  }
  fill(fillRule) {
    if (this.pathOps.length === 0) return;
    const d = this.pathOps.join("");
    const color = escapeXml(this.effectiveColor(this.state.fillStyle));
    const ruleAttr = fillRule === "evenodd" ? ' fill-rule="evenodd"' : "";
    this.pushElement(`<path d="${d}" fill="${color}"${ruleAttr}${this.transformAttr()}/>`);
  }
  fillRect(x, y, w, h) {
    const color = escapeXml(this.effectiveColor(this.state.fillStyle));
    this.pushElement(
      `<rect x="${fmt2(x)}" y="${fmt2(y)}" width="${fmt2(w)}" height="${fmt2(h)}" fill="${color}"${this.transformAttr()}/>`
    );
  }
  strokeRect(x, y, w, h) {
    const color = escapeXml(this.effectiveColor(this.state.strokeStyle));
    this.pushElement(
      `<rect x="${fmt2(x)}" y="${fmt2(y)}" width="${fmt2(w)}" height="${fmt2(h)}" fill="none" stroke="${color}" stroke-width="${fmt2(this.state.lineWidth)}"${this.transformAttr()}/>`
    );
  }
  measureText(text) {
    const parsed = parseFont(this.state.font);
    let width = 0;
    for (const ch of text) {
      width += estimateCharWidth2(ch, parsed.size);
    }
    if (parsed.bold) width *= 1.05;
    return { width };
  }
  fillText(text, x, y) {
    if (!text) return;
    const parsed = parseFont(this.state.font);
    const { cssFamily, usesSealScript } = mapFontFamily(parsed.family);
    if (usesSealScript) this.usesSealScript = true;
    const color = escapeXml(this.effectiveColor(this.state.fillStyle));
    const anchor = this.state.textAlign === "center" ? "middle" : this.state.textAlign === "right" || this.state.textAlign === "end" ? "end" : "start";
    const baseline = this.state.textBaseline === "middle" ? "central" : this.state.textBaseline === "top" || this.state.textBaseline === "hanging" ? "hanging" : "alphabetic";
    const weightAttr = parsed.bold ? ' font-weight="700"' : "";
    this.pushElement(
      `<text x="${fmt2(x)}" y="${fmt2(y)}" fill="${color}" font-family="${escapeXml(cssFamily)}" font-size="${fmt2(parsed.size)}"${weightAttr} text-anchor="${anchor}" dominant-baseline="${baseline}"${this.transformAttr()}>${escapeXml(text)}</text>`
    );
  }
  strokeText(text, x, y) {
    if (!text) return;
    const parsed = parseFont(this.state.font);
    const { cssFamily, usesSealScript } = mapFontFamily(parsed.family);
    if (usesSealScript) this.usesSealScript = true;
    const color = escapeXml(this.effectiveColor(this.state.strokeStyle));
    const anchor = this.state.textAlign === "center" ? "middle" : this.state.textAlign === "right" || this.state.textAlign === "end" ? "end" : "start";
    const baseline = this.state.textBaseline === "middle" ? "central" : this.state.textBaseline === "top" || this.state.textBaseline === "hanging" ? "hanging" : "alphabetic";
    const weightAttr = parsed.bold ? ' font-weight="700"' : "";
    this.pushElement(
      `<text x="${fmt2(x)}" y="${fmt2(y)}" fill="none" stroke="${color}" stroke-width="${fmt2(Math.max(1, this.state.lineWidth))}" font-family="${escapeXml(cssFamily)}" font-size="${fmt2(parsed.size)}"${weightAttr} text-anchor="${anchor}" dominant-baseline="${baseline}"${this.transformAttr()}>${escapeXml(text)}</text>`
    );
  }
  drawImage(image, dx, dy, dWidth, dHeight) {
    const src = image && typeof image === "object" && "src" in image ? image.src : void 0;
    if (!isSafeSvgDataUrl(src)) return;
    const w = typeof dWidth === "number" && Number.isFinite(dWidth) ? dWidth : 0;
    const h = typeof dHeight === "number" && Number.isFinite(dHeight) ? dHeight : 0;
    if (w <= 0 || h <= 0) return;
    this.pushElement(
      `<image href="${escapeXml(src.trim())}" x="${fmt2(dx)}" y="${fmt2(dy)}" width="${fmt2(w)}" height="${fmt2(h)}" preserveAspectRatio="xMidYMid meet"${this.transformAttr()}/>`
    );
  }
  toSvg(width, height, label, options = {}) {
    const { siteUrl, physicalWidthMm, physicalHeightMm, mirror } = options;
    const defs = [];
    if (this.usesSealScript && siteUrl) {
      const cleanSite = siteUrl.replace(/\/+$/, "");
      defs.push(`<style>@import url("${escapeXml(cleanSite)}/fonts/ebas/font.css");</style>`);
    }
    const bodyParts = [];
    this.layers.forEach((layer, idx) => {
      if (layer.items.length === 0) return;
      if (layer.cutouts.length > 0) {
        const suffix = idx === 0 ? "" : `-${idx}`;
        const maskId = `seal-yin-mask-${hashSvgContent([...layer.items, ...layer.cutouts])}${suffix}`;
        defs.push(
          `<mask id="${maskId}"><rect x="0" y="0" width="${fmt2(width)}" height="${fmt2(height)}" fill="#ffffff"/>${layer.cutouts.join("")}</mask>`
        );
        bodyParts.push(`<g mask="url(#${maskId})">${layer.items.join("")}</g>`);
      } else {
        bodyParts.push(layer.items.join(""));
      }
    });
    const defsBlock = defs.length > 0 ? `<defs>${defs.join("")}</defs>` : "";
    let body = bodyParts.join("");
    if (mirror) {
      body = `<g transform="translate(${fmt2(width)},0) scale(-1,1)">${body}</g>`;
    }
    const widthAttr = physicalWidthMm && physicalWidthMm > 0 ? `${fmt2(physicalWidthMm)}mm` : fmt2(width);
    const heightAttr = physicalHeightMm && physicalHeightMm > 0 ? `${fmt2(physicalHeightMm)}mm` : fmt2(height);
    const viewRatio = width > 0 && height > 0 ? width / height : 1;
    const physRatio = physicalWidthMm && physicalWidthMm > 0 && physicalHeightMm && physicalHeightMm > 0 ? physicalWidthMm / physicalHeightMm : viewRatio;
    const preserveAspectAttr = Math.abs(viewRatio - physRatio) > 0.01 ? ' preserveAspectRatio="none"' : "";
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt2(width)} ${fmt2(height)}" width="${widthAttr}" height="${heightAttr}"${preserveAspectAttr} role="img" aria-label="${escapeXml(label)}">${defsBlock}${body}</svg>`;
  }
};
function renderSealToSvg(seal, options = {}) {
  const ctx = new SvgCanvasContext();
  const iconSource = seal.type === "imported" ? seal.config.importedImage : seal.config.centerIcon === "custom" ? seal.config.customIcon : void 0;
  const iconArg = isSafeSvgDataUrl(iconSource) ? { __svgVirtual: true, src: iconSource.trim(), width: seal.config.width, height: seal.config.height } : void 0;
  const leftLogoArg = seal.type === "rectangle" && isSafeSvgDataUrl(seal.config.leftLogo) ? { __svgVirtual: true, src: seal.config.leftLogo.trim(), width: seal.config.width, height: seal.config.height } : void 0;
  drawSeal(ctx, seal, iconArg, leftLogoArg);
  const useMm = options.usePhysicalMm !== false;
  const { width, height } = seal.config;
  const resolvedMm = useMm ? resolveSealPhysicalMm(seal.config) : void 0;
  return ctx.toSvg(
    width,
    height,
    seal.name || seal.config.mainText || "Easy Seal",
    {
      siteUrl: options.siteUrl,
      physicalWidthMm: resolvedMm?.physicalWidthMm,
      physicalHeightMm: resolvedMm?.physicalHeightMm,
      mirror: options.mirror
    }
  );
}

// src/mcp/widget.ts
var PREVIEW_WIDGET_URI = "ui://easyseal/preview.html";
function escapeHtmlAttr(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("'", "&#39;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
function buildPreviewWidgetHtml(siteUrl) {
  const cleanSite = normalizeSiteUrl(siteUrl);
  const safeCleanSiteAttr = escapeHtmlAttr(cleanSite);
  const safeCleanSiteJson = JSON.stringify(cleanSite).replace(/</g, "\\u003c");
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Easy Seal \u5370\u7AE0\u9884\u89C8</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #ffffff;
      --fg: #111827;
      --muted: #6b7280;
      --border: rgba(128, 128, 128, 0.24);
      --card: rgba(128, 128, 128, 0.06);
      --accent: #c52d2c;
      --accent-fg: #ffffff;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #111827;
        --fg: #f9fafb;
        --muted: #9ca3af;
        --border: rgba(255, 255, 255, 0.16);
        --card: rgba(255, 255, 255, 0.05);
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      color: var(--fg);
      background: transparent;
    }
    .card {
      border: 1px solid var(--border);
      border-radius: 14px;
      background: var(--bg);
      padding: 16px;
      max-width: 520px;
      margin: 0 auto;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      margin-bottom: 12px;
    }
    .title {
      font-size: 15px;
      font-weight: 600;
      margin: 0;
    }
    .meta {
      font-size: 12px;
      color: var(--muted);
      white-space: nowrap;
    }
    .stage {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 240px;
      padding: 16px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background-color: #fafafa;
      background-image:
        linear-gradient(45deg, #ececec 25%, transparent 25%),
        linear-gradient(-45deg, #ececec 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, #ececec 75%),
        linear-gradient(-45deg, transparent 75%, #ececec 75%);
      background-size: 16px 16px;
      background-position: 0 0, 0 8px, 8px -8px, -8px 0;
    }
    .stage img {
      max-width: 280px;
      max-height: 280px;
      width: auto;
      height: auto;
      display: block;
    }
    .empty {
      font-size: 13px;
      color: #6b7280;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 14px;
    }
    .btn {
      appearance: none;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--fg);
      border-radius: 8px;
      padding: 8px 12px;
      font-size: 13px;
      font-weight: 500;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .btn.primary {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--accent-fg);
    }
    .btn:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    .note {
      margin: 10px 0 0;
      font-size: 11px;
      color: var(--muted);
      line-height: 1.4;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h1 class="title" id="seal-title">Easy Seal \u7535\u5B50\u5370\u7AE0\u9884\u89C8</h1>
      <span class="meta" id="seal-meta">\u51C6\u5907\u4E2D\u2026</span>
    </div>
    <div class="stage" id="stage">
      <span class="empty" id="empty-state">\u7B49\u5F85\u5370\u7AE0\u6570\u636E\u2026</span>
      <img id="seal-img" alt="\u7535\u5B50\u5370\u7AE0\u9884\u89C8" hidden />
    </div>
    <div class="actions">
      <button class="btn" id="btn-svg" type="button" disabled>\u4E0B\u8F7D SVG</button>
      <button class="btn" id="btn-png" type="button" disabled>\u5BFC\u51FA\u900F\u660E PNG</button>
      <a class="btn primary" id="btn-editor" href="${safeCleanSiteAttr}/seal-editor" target="_blank" rel="noopener noreferrer">
        \u6253\u5F00\u7F51\u9875\u7248\u7CBE\u8C03 / PDF \u76D6\u7AE0
      </a>
    </div>
    <p class="note">\u4EC5\u7528\u4E8E\u7535\u5B50\u5370\u7AE0\u6837\u5F0F\u8BBE\u8BA1\u4E0E\u5185\u90E8\u6587\u6863\u7B7E\u7AE0\u9884\u89C8\uFF0C\u4E0D\u63D0\u4F9B\u6CD5\u5B9A CA \u7535\u5B50\u7B7E\u7AE0\u8BA4\u8BC1\u3002</p>
  </div>
  <script>
    (function () {
      var titleEl = document.getElementById("seal-title");
      var metaEl = document.getElementById("seal-meta");
      var emptyEl = document.getElementById("empty-state");
      var imgEl = document.getElementById("seal-img");
      var btnSvg = document.getElementById("btn-svg");
      var btnPng = document.getElementById("btn-png");
      var btnEditor = document.getElementById("btn-editor");
      var expectedSiteOrigin = (function () {
        try { return new URL(${safeCleanSiteJson}).origin; } catch (_) { return ""; }
      })();
      var currentPayload = null;
      var currentObjectUrl = null;

      function toSafeUrl(raw, requireSameOrigin) {
        if (typeof raw !== "string" || !raw.trim()) return null;
        try {
          var parsed = new URL(raw, ${safeCleanSiteJson});
          if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
          if (requireSameOrigin && expectedSiteOrigin && parsed.origin !== expectedSiteOrigin) return null;
          return parsed.toString();
        } catch (_) {
          return null;
        }
      }

      function extractPayload(raw) {
        if (!raw || typeof raw !== "object") return null;
        if (raw.structuredContent && typeof raw.structuredContent === "object") return raw.structuredContent;
        if (raw.result && raw.result.structuredContent) return raw.result.structuredContent;
        if (raw.params && raw.params.structuredContent) return raw.params.structuredContent;
        if (raw.svg || raw.svgUrl || raw.editorUrl) return raw;
        return null;
      }

      function applyPayload(raw) {
        var data = extractPayload(raw);
        if (!data) return;
        currentPayload = data;
        if (data.name) titleEl.textContent = String(data.name);
        if (data.width && data.height) {
          metaEl.textContent = String(data.shape || "") + " \xB7 " + data.width + "\xD7" + data.height + "px";
        }
        var safeEditorUrl = toSafeUrl(data.editorUrl, true);
        if (safeEditorUrl) btnEditor.href = safeEditorUrl;

        if (currentObjectUrl) {
          URL.revokeObjectURL(currentObjectUrl);
          currentObjectUrl = null;
        }
        var safeSvgUrl = toSafeUrl(data.svgUrl, true);
        if (data.svg) {
          var blob = new Blob([String(data.svg)], { type: "image/svg+xml;charset=utf-8" });
          currentObjectUrl = URL.createObjectURL(blob);
          imgEl.src = currentObjectUrl;
          imgEl.hidden = false;
          emptyEl.hidden = true;
          btnSvg.disabled = false;
          btnPng.disabled = false;
        } else if (safeSvgUrl) {
          imgEl.src = safeSvgUrl;
          imgEl.hidden = false;
          emptyEl.hidden = true;
          btnSvg.disabled = false;
          btnPng.disabled = false;
        }
      }

      function safeFilename(ext) {
        var raw = (currentPayload && currentPayload.name ? String(currentPayload.name) : "easy-seal")
          .replace(/[^a-zA-Z0-9\\u4e00-\\u9fa5_-]+/g, "-")
          .replace(/^-+|-+$/g, "");
        return (raw || "easy-seal") + "." + ext;
      }

      function resolveSvgText() {
        if (currentPayload && currentPayload.svg) {
          return Promise.resolve(String(currentPayload.svg));
        }
        var safeSvgUrl = currentPayload ? toSafeUrl(currentPayload.svgUrl, true) : null;
        if (!safeSvgUrl) return Promise.resolve(null);
        return fetch(safeSvgUrl).then(function (res) {
          if (!res.ok) return null;
          return res.text();
        }).catch(function () { return null; });
      }

      btnSvg.addEventListener("click", function () {
        resolveSvgText().then(function (svgText) {
          if (!svgText) return;
          var blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = safeFilename("svg");
          a.click();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        });
      });

      btnPng.addEventListener("click", function () {
        resolveSvgText().then(function (svgText) {
          if (!svgText || !currentPayload) return;
          var rawW = Number(currentPayload.width || 400) * 2;
          var rawH = Number(currentPayload.height || 400) * 2;
          var w = Math.max(64, Math.min(2048, Number.isFinite(rawW) ? Math.round(rawW) : 800));
          var h = Math.max(64, Math.min(2048, Number.isFinite(rawH) ? Math.round(rawH) : 800));
          var svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
          var url = URL.createObjectURL(svgBlob);
          var img = new Image();
          img.onerror = function () { URL.revokeObjectURL(url); };
          img.onload = function () {
            var canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            var ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.drawImage(img, 0, 0, w, h);
              canvas.toBlob(function (pngBlob) {
                if (!pngBlob) return;
                var pngUrl = URL.createObjectURL(pngBlob);
                var a = document.createElement("a");
                a.href = pngUrl;
                a.download = safeFilename("png");
                a.click();
                setTimeout(function () { URL.revokeObjectURL(pngUrl); }, 1000);
              }, "image/png");
            }
            URL.revokeObjectURL(url);
          };
          img.src = url;
        });
      });

      if (window.openai && window.openai.toolOutput) {
        applyPayload(window.openai.toolOutput);
      }
      window.addEventListener("openai:set_globals", function (event) {
        var globals = event && event.detail && event.detail.globals;
        if (globals && globals.toolOutput) applyPayload(globals.toolOutput);
      });
      window.addEventListener("message", function (event) {
        if (window.parent && window.parent !== window && event.source !== window.parent) return;
        var msg = event && event.data;
        if (!msg || typeof msg !== "object") return;
        if (msg.method === "ui/notifications/tool-result") {
          applyPayload(msg.params);
        } else {
          applyPayload(msg);
        }
      });
    })();
  </script>
</body>
</html>`;
}

// src/mcp/server.ts
var localeEnum = z.enum(["zh-CN", "zh-TW", "ja", "ko", "en", "de", "fr"]);
var shapeEnum = z.enum(["circle", "oval", "square", "rectangle", "triangle"]);
var presetShapeFields = {
  templateId: z.number().int().nonnegative().optional().describe("\u5185\u7F6E\u6A21\u677F ID\uFF0C\u53EF\u5148\u901A\u8FC7 list_seal_templates \u67E5\u8BE2\u3002"),
  locale: localeEnum.optional().describe("\u6A21\u677F\u8BED\u8A00\u533A\u57DF\uFF0C\u9ED8\u8BA4 zh-CN\u3002"),
  shape: shapeEnum.optional().describe("\u5370\u7AE0\u5F62\u72B6\uFF1Acircle/oval/square/rectangle/triangle\u3002"),
  name: z.string().max(120).optional().describe("\u5370\u7AE0\u540D\u79F0\uFF08\u7528\u4E8E\u6587\u4EF6\u547D\u540D\u548C\u9884\u89C8\u6807\u9898\uFF09\u3002"),
  mainText: z.string().max(120).optional().describe("\u4E3B\u6587\u5B57\uFF0C\u5982\u516C\u53F8\u5168\u79F0\u6216\u59D3\u540D\uFF0C\u4F8B\u5982\u201C\u793A\u4F8B\u79D1\u6280\u6709\u9650\u516C\u53F8\u201D\u3002"),
  subText: z.string().max(120).optional().describe("\u526F\u6587\u5B57\uFF0C\u5982\u201C\u5408\u540C\u4E13\u7528\u7AE0\u201D\u3001\u201C\u8D22\u52A1\u4E13\u7528\u7AE0\u201D\u3002"),
  code: z.string().max(80).optional().describe("\u9632\u4F2A\u7F16\u53F7/\u7EDF\u4E00\u4FE1\u7528\u4EE3\u7801\uFF08\u5F27\u5F62\u6216\u5E95\u90E8\u6587\u5B57\uFF09\u3002"),
  date: z.string().max(80).optional().describe("\u65E5\u671F\u6216\u7A0E\u53F7\u7B49\u9644\u52A0\u6587\u5B57\u3002"),
  color: z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/).optional().describe("\u5370\u7AE0\u989C\u8272\uFF08Hex\uFF0C\u5982 #c52d2c\u3001#bc392a\u3001#235598\uFF09\u3002"),
  borderColor: z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/).optional().describe("\u8FB9\u6846\u989C\u8272\uFF08Hex\uFF0C\u9ED8\u8BA4\u4E0E color \u4E00\u81F4\uFF09\u3002"),
  fontFamily: z.string().max(80).optional().describe("\u5B57\u4F53\u540D\u79F0\uFF0C\u5982 SimSun\uFF08\u5B8B\u4F53\uFF09\u3001SimHei\uFF08\u9ED1\u4F53\uFF09\u3001KaiTi\uFF08\u6977\u4F53\uFF09\u3001EBAS\uFF08\u5C0F\u7BC6\uFF09\u3002"),
  centerIcon: z.enum(["star", "none"]).optional().describe("\u4E2D\u5FC3\u56FE\u6848\uFF1Astar\uFF08\u4E94\u89D2\u661F\uFF09\u6216 none\u3002"),
  carvingStyle: z.enum(["yang", "yin"]).optional().describe("\u523B\u5236\u98CE\u683C\uFF1Ayang\uFF08\u6731\u6587\u9633\u523B\uFF09\u6216 yin\uFF08\u767D\u6587\u9634\u523B\uFF09\u3002"),
  frameStyle: z.enum(["single", "outerBorder", "grid"]).optional().describe("\u8FB9\u6846\u6837\u5F0F\uFF08\u65B9\u7AE0/\u77E9\u5F62\u7AE0\uFF09\uFF1Asingle\u3001outerBorder \u6216 grid\uFF08\u53E4\u5370\u754C\u683C\uFF09\u3002"),
  distressed: z.boolean().optional().describe("\u662F\u5426\u542F\u7528\u505A\u65E7\u7EB9\u7406\u6548\u679C\uFF08\u7F51\u9875\u7AEF/PNG \u6E32\u67D3\u751F\u6548\uFF09\u3002"),
  width: z.number().min(80).max(1e3).optional().describe("\u753B\u5E03\u5BBD\u5EA6\uFF08px\uFF09\uFF0C80-1000\u3002"),
  height: z.number().min(80).max(1e3).optional().describe("\u753B\u5E03\u9AD8\u5EA6\uFF08px\uFF09\uFF0C80-1000\u3002"),
  borderWidth: z.number().min(1).max(40).optional().describe("\u8FB9\u6846\u7EBF\u5BBD\uFF08px\uFF09\uFF0C1-40\u3002"),
  physicalWidthMm: z.number().min(5).max(200).optional().describe("\u7269\u7406\u5BBD\u5EA6\uFF08\u6BEB\u7C73\uFF09\u3002"),
  physicalHeightMm: z.number().min(5).max(200).optional().describe("\u7269\u7406\u9AD8\u5EA6\uFF08\u6BEB\u7C73\uFF09\u3002"),
  tableRows: z.array(
    z.object({
      label: z.string().max(80),
      value: z.string().max(80)
    })
  ).max(12).optional().describe("\u8868\u683C\u7AE0\u7684\u884C\u6570\u636E\uFF08\u4EC5\u77E9\u5F62\u7AE0\u751F\u6548\uFF09\u3002")
};
function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 32768;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}
function formatCreateSealSummary(locale, params) {
  const { name, shape, width, height, editorUrl, svgUrl, savedPath } = params;
  const dim = `${width}\xD7${height}px`;
  switch (locale) {
    case "ko": {
      const lines = [
        `\uC804\uC790\uB3C4\uC7A5\uC774 \uC0DD\uC131\uB418\uC5C8\uC2B5\uB2C8\uB2E4: **${name}** (${shape}, ${dim})`,
        `- \uC6F9 \uD3B8\uC9D1\uAE30 \uC815\uBC00 \uC870\uC815 / \uACE0\uD574\uC0C1\uB3C4 PNG \uB0B4\uBCF4\uB0B4\uAE30 / PDF \uB0A0\uC778: ${editorUrl}`,
        `- \uBCA1\uD130 SVG \uC9C1\uC811 \uB9C1\uD06C: ${svgUrl}`
      ];
      if (savedPath) lines.push(`- \uB85C\uCEEC \uD30C\uC77C \uC800\uC7A5 \uC644\uB8CC: \`${savedPath}\``);
      return lines;
    }
    case "en": {
      const lines = [
        `Generated electronic stamp: **${name}** (${shape}, ${dim})`,
        `- Fine-tune in web editor / HD PNG export / local PDF stamping: ${editorUrl}`,
        `- Direct vector SVG link: ${svgUrl}`
      ];
      if (savedPath) lines.push(`- Saved to local file: \`${savedPath}\``);
      return lines;
    }
    case "ja": {
      const lines = [
        `\u96FB\u5B50\u5370\u9451\u3092\u751F\u6210\u3057\u307E\u3057\u305F\uFF1A**${name}**\uFF08${shape}\u3001${dim}\uFF09`,
        `- Web \u30A8\u30C7\u30A3\u30BF\u3067\u5FAE\u8ABF\u6574 / \u9AD8\u89E3\u50CF\u5EA6 PNG \u51FA\u529B / PDF \u62BC\u5370\uFF1A${editorUrl}`,
        `- \u30D9\u30AF\u30BF\u30FC SVG \u76F4\u30EA\u30F3\u30AF\uFF1A${svgUrl}`
      ];
      if (savedPath) lines.push(`- \u30ED\u30FC\u30AB\u30EB\u30D5\u30A1\u30A4\u30EB\u306B\u4FDD\u5B58\u3057\u307E\u3057\u305F\uFF1A\`${savedPath}\``);
      return lines;
    }
    case "de": {
      const lines = [
        `Digitaler Stempel erstellt: **${name}** (${shape}, ${dim})`,
        `- Im Web-Editor anpassen / HD-PNG-Export / lokales PDF-Stempeln: ${editorUrl}`,
        `- Direkter Vektor-SVG-Link: ${svgUrl}`
      ];
      if (savedPath) lines.push(`- Lokal gespeichert unter: \`${savedPath}\``);
      return lines;
    }
    case "fr": {
      const lines = [
        `Tampon num\xE9rique g\xE9n\xE9r\xE9 : **${name}** (${shape}, ${dim})`,
        `- Ajuster dans l'\xE9diteur web / export PNG HD / tamponnage PDF local : ${editorUrl}`,
        `- Lien direct SVG vectoriel : ${svgUrl}`
      ];
      if (savedPath) lines.push(`- Enregistr\xE9 localement : \`${savedPath}\``);
      return lines;
    }
    case "zh-TW": {
      const lines = [
        `\u5DF2\u751F\u6210\u96FB\u5B50\u5370\u7AE0\uFF1A**${name}**\uFF08${shape}\uFF0C${dim}\uFF09`,
        `- \u7DB2\u9801\u7248\u7CBE\u8ABF / \u9AD8\u6E05 PNG \u532F\u51FA / PDF \u84CB\u7AE0\uFF1A${editorUrl}`,
        `- \u5411\u91CF SVG \u76F4\u9023\uFF1A${svgUrl}`
      ];
      if (savedPath) lines.push(`- \u5DF2\u5132\u5B58\u81F3\u672C\u6A5F\u6A94\u6848\uFF1A\`${savedPath}\``);
      return lines;
    }
    default: {
      const lines = [
        `\u5DF2\u751F\u6210\u7535\u5B50\u5370\u7AE0\uFF1A**${name}**\uFF08${shape}\uFF0C${dim}\uFF09`,
        `- \u7F51\u9875\u7248\u7CBE\u8C03 / \u9AD8\u6E05 PNG \u5BFC\u51FA / PDF \u76D6\u7AE0\uFF1A${editorUrl}`,
        `- \u77E2\u91CF SVG \u76F4\u94FE\uFF1A${svgUrl}`
      ];
      if (savedPath) lines.push(`- \u5DF2\u4FDD\u5B58\u5230\u672C\u5730\u6587\u4EF6\uFF1A\`${savedPath}\``);
      return lines;
    }
  }
}
function formatEditorLinkSummary(locale, params) {
  const { name, editorUrl, svgUrl } = params;
  switch (locale) {
    case "ko":
      return [
        `**${name}** \uC6F9 \uD3B8\uC9D1 \uB9C1\uD06C\uAC00 \uC0DD\uC131\uB418\uC5C8\uC2B5\uB2C8\uB2E4:`,
        `- \uC6F9 \uD3B8\uC9D1\uAE30 \uC5F4\uAE30: ${editorUrl}`,
        `- SVG \uC774\uBBF8\uC9C0 \uC9C1\uC811 \uB9C1\uD06C: ${svgUrl}`
      ].join("\n");
    case "en":
      return [
        `Generated links for **${name}**:`,
        `- Open web editor: ${editorUrl}`,
        `- Direct SVG link: ${svgUrl}`
      ].join("\n");
    case "ja":
      return [
        `**${name}** \u306E\u30EA\u30F3\u30AF\u3092\u751F\u6210\u3057\u307E\u3057\u305F\uFF1A`,
        `- Web \u30A8\u30C7\u30A3\u30BF\u3092\u958B\u304F\uFF1A${editorUrl}`,
        `- SVG \u753B\u50CF\u76F4\u30EA\u30F3\u30AF\uFF1A${svgUrl}`
      ].join("\n");
    case "de":
      return [
        `Links f\xFCr **${name}** erstellt:`,
        `- Web-Editor \xF6ffnen: ${editorUrl}`,
        `- Direkter SVG-Link: ${svgUrl}`
      ].join("\n");
    case "fr":
      return [
        `Liens g\xE9n\xE9r\xE9s pour **${name}** :`,
        `- Ouvrir l'\xE9diteur web : ${editorUrl}`,
        `- Lien direct SVG : ${svgUrl}`
      ].join("\n");
    case "zh-TW":
      return [
        `\u5DF2\u70BA **${name}** \u751F\u6210\u9023\u7D50\uFF1A`,
        `- \u958B\u555F\u7DB2\u9801\u7DE8\u8F2F\u5668\uFF1A${editorUrl}`,
        `- SVG \u5716\u7247\u76F4\u9023\uFF1A${svgUrl}`
      ].join("\n");
    default:
      return [
        `\u5DF2\u4E3A **${name}** \u751F\u6210\u94FE\u63A5\uFF1A`,
        `- \u6253\u5F00\u7F51\u9875\u7F16\u8F91\u5668\uFF1A${editorUrl}`,
        `- SVG \u56FE\u7247\u76F4\u94FE\uFF1A${svgUrl}`
      ].join("\n");
  }
}
function formatDxfExportSummary(locale, params) {
  const { name, shape, physicalWidthMm, physicalHeightMm, dxfUrl, editorUrl, savedPath } = params;
  const dimMm = `${physicalWidthMm}\xD7${physicalHeightMm}mm`;
  switch (locale) {
    case "ko": {
      const lines = [
        `AutoCAD R12 DXF \uB808\uC774\uC800 \uAC01\uC778 \uBCA1\uD130\uAC00 \uC0DD\uC131\uB418\uC5C8\uC2B5\uB2C8\uB2E4: **${name}** (${shape}, ${dimMm})`,
        `- DXF \uC9C1\uC811 \uB2E4\uC6B4\uB85C\uB4DC \uB9C1\uD06C: ${dxfUrl}`,
        `- \uC6F9 \uD3B8\uC9D1\uAE30\uC5D0\uC11C \uBBF8\uC138 \uC870\uC815: ${editorUrl}`
      ];
      if (savedPath) lines.push(`- \uB85C\uCEEC \uD30C\uC77C \uC800\uC7A5 \uC644\uB8CC: \`${savedPath}\``);
      return lines;
    }
    case "en": {
      const lines = [
        `Generated 1:1 mm AutoCAD R12 DXF laser vector: **${name}** (${shape}, ${dimMm})`,
        `- Direct DXF download link: ${dxfUrl}`,
        `- Fine-tune in web editor: ${editorUrl}`
      ];
      if (savedPath) lines.push(`- Saved to local file: \`${savedPath}\``);
      return lines;
    }
    case "ja": {
      const lines = [
        `1:1 mm AutoCAD R12 DXF \u30EC\u30FC\u30B6\u30FC\u5F6B\u523B\u30D9\u30AF\u30BF\u30FC\u3092\u751F\u6210\u3057\u307E\u3057\u305F\uFF1A**${name}**\uFF08${shape}\u3001${dimMm}\uFF09`,
        `- DXF \u76F4\u30EA\u30F3\u30AF\uFF1A${dxfUrl}`,
        `- Web \u30A8\u30C7\u30A3\u30BF\u3067\u5FAE\u8ABF\u6574\uFF1A${editorUrl}`
      ];
      if (savedPath) lines.push(`- \u30ED\u30FC\u30AB\u30EB\u30D5\u30A1\u30A4\u30EB\u306B\u4FDD\u5B58\u3057\u307E\u3057\u305F\uFF1A\`${savedPath}\``);
      return lines;
    }
    case "de": {
      const lines = [
        `1:1-mm AutoCAD R12 DXF Laser-Vektordatei erstellt: **${name}** (${shape}, ${dimMm})`,
        `- Direkter DXF-Download-Link: ${dxfUrl}`,
        `- Im Web-Editor anpassen: ${editorUrl}`
      ];
      if (savedPath) lines.push(`- Lokal gespeichert unter: \`${savedPath}\``);
      return lines;
    }
    case "fr": {
      const lines = [
        `Fichier vectoriel AutoCAD R12 DXF (\xE9chelle 1:1 mm) g\xE9n\xE9r\xE9 : **${name}** (${shape}, ${dimMm})`,
        `- Lien direct DXF : ${dxfUrl}`,
        `- Ajuster dans l'\xE9diteur web : ${editorUrl}`
      ];
      if (savedPath) lines.push(`- Enregistr\xE9 localement : \`${savedPath}\``);
      return lines;
    }
    case "zh-TW": {
      const lines = [
        `\u5DF2\u751F\u6210 1:1 \u6BEB\u7C73 AutoCAD R12 DXF \u96F7\u5C04\u96D5\u523B\u5411\u91CF\u6A94\uFF1A**${name}**\uFF08${shape}\uFF0C${dimMm}\uFF09`,
        `- DXF \u76F4\u9023\u4E0B\u8F09\uFF1A${dxfUrl}`,
        `- \u7DB2\u9801\u7248\u7DE8\u8F2F\u5668\u7CBE\u8ABF\uFF1A${editorUrl}`
      ];
      if (savedPath) lines.push(`- \u5DF2\u5132\u5B58\u81F3\u672C\u6A5F\u6A94\u6848\uFF1A\`${savedPath}\``);
      return lines;
    }
    default: {
      const lines = [
        `\u5DF2\u751F\u6210 1:1 \u6BEB\u7C73 AutoCAD R12 DXF \u6FC0\u5149\u96D5\u523B\u77E2\u91CF\uFF1A**${name}**\uFF08${shape}\uFF0C${dimMm}\uFF09`,
        `- DXF \u76F4\u94FE\u4E0B\u8F7D\uFF1A${dxfUrl}`,
        `- \u7F51\u9875\u7248\u7F16\u8F91\u5668\u7CBE\u8C03\uFF1A${editorUrl}`
      ];
      if (savedPath) lines.push(`- \u5DF2\u4FDD\u5B58\u5230\u672C\u5730\u6587\u4EF6\uFF1A\`${savedPath}\``);
      return lines;
    }
  }
}
function formatDxfProRequiredMessage(locale, params) {
  const { editorUrl, upgradeUrl } = params;
  switch (locale) {
    case "ko":
      return [
        "1:1 mm AutoCAD R12 DXF \uB808\uC774\uC800 \uAC01\uC778 \uB0B4\uBCF4\uB0B4\uAE30\uB294 Web Pro \uC804\uC6A9 \uAE30\uB2A5\uC785\uB2C8\uB2E4.",
        `- Web Pro \uC5C5\uADF8\uB808\uC774\uB4DC: ${upgradeUrl}`,
        `- \uC6F9 \uD3B8\uC9D1\uAE30\uC5D0\uC11C \uBB34\uB8CC SVG/PNG \uB0B4\uBCF4\uB0B4\uAE30: ${editorUrl}`
      ].join("\n");
    case "en":
      return [
        "1:1 mm AutoCAD R12 DXF laser engraving export requires Web Pro.",
        `- Upgrade to Web Pro: ${upgradeUrl}`,
        `- Free vector SVG & PNG export in web editor: ${editorUrl}`
      ].join("\n");
    case "ja":
      return [
        "1:1 mm AutoCAD R12 DXF \u30EC\u30FC\u30B6\u30FC\u5F6B\u523B\u51FA\u529B\u306F Web Pro \u5C02\u7528\u6A5F\u80FD\u3067\u3059\u3002",
        `- Web Pro \u306B\u30A2\u30C3\u30D7\u30B0\u30EC\u30FC\u30C9\uFF1A${upgradeUrl}`,
        `- Web \u30A8\u30C7\u30A3\u30BF\u3067\u7121\u6599 SVG / PNG \u3092\u51FA\u529B\uFF1A${editorUrl}`
      ].join("\n");
    case "de":
      return [
        "Der 1:1-mm AutoCAD R12 DXF-Export f\xFCr Lasergravur erfordert Web Pro.",
        `- Auf Web Pro upgraden: ${upgradeUrl}`,
        `- Kostenloser SVG-/PNG-Export im Web-Editor: ${editorUrl}`
      ].join("\n");
    case "fr":
      return [
        "L'export AutoCAD R12 DXF (1:1 mm) pour gravure laser n\xE9cessite Web Pro.",
        `- Passer \xE0 Web Pro : ${upgradeUrl}`,
        `- Export SVG / PNG gratuit dans l'\xE9diteur web : ${editorUrl}`
      ].join("\n");
    case "zh-TW":
      return [
        "1:1 \u6BEB\u7C73 AutoCAD R12 DXF \u96F7\u5C04\u96D5\u523B\u532F\u51FA\u70BA Web Pro \u5C08\u5C6C\u529F\u80FD\u3002",
        `- \u958B\u901A Web Pro \u6C38\u4E45\u8CB7\u65B7\u7248\uFF1A${upgradeUrl}`,
        `- \u5728\u7DB2\u9801\u7DE8\u8F2F\u5668\u514D\u8CBB\u532F\u51FA\u5411\u91CF SVG / 300 DPI PNG\uFF1A${editorUrl}`
      ].join("\n");
    default:
      return [
        "1:1 \u6BEB\u7C73 AutoCAD R12 DXF \u6FC0\u5149\u96D5\u523B\u5BFC\u51FA\u4E3A Web Pro \u4E13\u5C5E\u529F\u80FD\u3002",
        `- \u5F00\u901A Web Pro \u6C38\u4E45\u4E70\u65AD\u7248\uFF1A${upgradeUrl}`,
        `- \u5728\u7F51\u9875\u7F16\u8F91\u5668\u514D\u8D39\u5BFC\u51FA\u77E2\u91CF SVG / 300 DPI PNG\uFF1A${editorUrl}`
      ].join("\n");
  }
}
var GUIDE_LOCALES = ["zh-CN", "zh-TW", "ja", "ko", "en", "de", "fr"];
function buildTemplatesCatalog() {
  const templates2 = [];
  for (const locale of GUIDE_LOCALES) {
    for (const tpl of getAllTemplates(locale)) {
      templates2.push({
        locale,
        id: tpl.id ?? 0,
        name: tpl.name,
        nameKey: tpl.nameKey ?? null,
        shape: tpl.type,
        width: tpl.config.width,
        height: tpl.config.height,
        physicalWidthMm: tpl.config.physicalWidthMm ?? null,
        physicalHeightMm: tpl.config.physicalHeightMm ?? null,
        mainText: tpl.config.mainText,
        subText: tpl.config.subText,
        fontFamily: tpl.config.mainTextConfig.fontFamily,
        carvingStyle: tpl.config.carvingStyle ?? "yang"
      });
    }
  }
  return {
    locales: GUIDE_LOCALES,
    count: templates2.length,
    templates: templates2
  };
}
function buildMcpGuideMarkdown(siteUrl) {
  return `# Easy Seal MCP & Integration Guide

- Website: ${siteUrl}
- AI Docs: ${siteUrl}/ai | ${siteUrl}/en/ai
- Remote Streamable HTTP MCP: ${siteUrl}/mcp
- OpenAPI 3.1 Spec: ${siteUrl}/openapi.json
- Agent Skill: ${siteUrl}/skill.md

## Available Tools
- \`list_seal_templates\`: Query built-in templates across 7 locales (\`zh-CN\`, \`zh-TW\`, \`ja\`, \`ko\`, \`en\`, \`de\`, \`fr\`).
- \`create_seal\`: Generate free vector SVG (with optional \`mirror: true\` for laser engraving), \`editorUrl\`, \`svgUrl\`, and interactive ChatGPT/Antigravity preview card (\`dxfUrl\` included with Web Pro Bearer auth). Local \`stdio\` also emits transparent PNG and writes files.
- \`export_seal_dxf\` (Web Pro required): Generate 1:1 physical millimeter AutoCAD R12 (\`AC1009\`) DXF compatible with LightBurn, RDWorks, and laser stamp engravers. Pass a verified Web Pro token via \`Authorization: Bearer <token>\` (HTTP) or \`EASY_SEAL_PRO_TOKEN\` (stdio).
- \`get_editor_link\`: Generate a pre-filled \`${siteUrl}/seal-editor?preset=...\` link for interactive adjustment, PNG/SVG export, and local browser PDF stamping.
- \`stamp_pdf\` (local \`stdio\` only): Stamp local PDF files offline with \`pdf-lib\`.

## Standard Physical Dimensions by Region
- Mainland China (\`zh-CN\`): Company Seal 42mm circle; Contract/Finance Seal 38\u201342mm circle; Invoice Seal 40\xD730mm oval; Personal Seal 18\u201320mm square.
- Taiwan / Hong Kong (\`zh-TW\`): Taiwan Company Big Seal 24\u201330mm (8\u5206/9\u5206/1\u540B); Representative Small Seal 15\u201318mm (5\u5206/6\u5206); HK Company Chop 22mm circle; HK Authorized Signature bar stamp.
- Japan (\`ja\`): Mitomein 10.5\u201312mm circle; Date Stamp 15\u201321mm circle; Company Kakuin 21\u201324mm square.
- Korea (\`ko\`): Corporate Seal 18\u201324mm; Name Seal 15\u201318mm.
- English / US (\`en\`), Germany (\`de\`), France (\`fr\`): Dynamic approval / AEC / AP / Kontierungsstempel / SIRET-APE rectangular table stamps.

## Privacy & Compliance
PDFs are processed strictly on-device and never uploaded. Easy Seal is intended for visual seal design and authorized internal workflows, not licensed CA or eIDAS/ZertES qualified signatures.
`;
}
function toPresetInput(args) {
  return {
    templateId: args.templateId,
    locale: args.locale,
    shape: args.shape,
    name: args.name,
    mainText: args.mainText,
    subText: args.subText,
    code: args.code,
    date: args.date,
    color: args.color,
    borderColor: args.borderColor,
    fontFamily: args.fontFamily,
    centerIcon: args.centerIcon,
    carvingStyle: args.carvingStyle,
    frameStyle: args.frameStyle,
    distressed: args.distressed,
    width: args.width,
    height: args.height,
    borderWidth: args.borderWidth,
    physicalWidthMm: args.physicalWidthMm,
    physicalHeightMm: args.physicalHeightMm,
    tableRows: args.tableRows
  };
}
function createEasySealMcpServer(options = {}) {
  const siteUrl = normalizeSiteUrl(options.siteUrl ?? DEFAULT_SITE_URL);
  const hasProAccess = Boolean(options.hasProAccess);
  const hasWriteFile = typeof options.writeOutputFile === "function";
  const server = new McpServer({
    name: "easy-seal",
    version: "1.0.0"
  });
  server.registerResource(
    "easy-seal-preview-widget",
    PREVIEW_WIDGET_URI,
    {
      title: "Easy Seal \u7535\u5B50\u5370\u7AE0\u9884\u89C8\u5361\u7247",
      description: "\u5728 ChatGPT Apps SDK / MCP Apps \u4E2D\u6E32\u67D3\u53EF\u4E0B\u8F7D SVG/PNG \u7684\u7535\u5B50\u5370\u7AE0\u9884\u89C8\u7EC4\u4EF6\u3002",
      mimeType: "text/html+skybridge"
    },
    async () => ({
      contents: [
        {
          uri: PREVIEW_WIDGET_URI,
          mimeType: "text/html+skybridge",
          text: buildPreviewWidgetHtml(siteUrl)
        }
      ]
    })
  );
  server.registerResource(
    "easy-seal-guide",
    "easyseal://guide",
    {
      title: "Easy Seal MCP \u4F7F\u7528\u6307\u5357\u4E0E\u4E03\u8BED\u5370\u7AE0\u5C3A\u5BF8\u89C4\u8303",
      description: "Easy Seal \u5DE5\u5177\u5217\u8868\u30017 \u8BED\u8A00\u533A\u57DF\u6807\u51C6\u7269\u7406\u5C3A\u5BF8\uFF08mm\uFF09\u4E0E\u5408\u89C4\u8BF4\u660E\u3002",
      mimeType: "text/markdown"
    },
    async () => ({
      contents: [
        {
          uri: "easyseal://guide",
          mimeType: "text/markdown",
          text: buildMcpGuideMarkdown(siteUrl)
        }
      ]
    })
  );
  server.registerResource(
    "easy-seal-templates-catalog",
    "easyseal://templates",
    {
      title: "Easy Seal \u5168\u8BED\u8A00\u5185\u7F6E\u5370\u7AE0\u6A21\u677F\u7D22\u5F15",
      description: "\u5305\u542B\u7B80\u4E2D\u3001\u7E41\u4E2D\u53F0\u6E2F\u3001\u65E5\u3001\u97E9\u3001\u82F1\u3001\u5FB7\u3001\u6CD5 7 \u79CD\u8BED\u8A00\u533A\u57DF\u7684\u5168\u90E8\u5185\u7F6E\u5370\u7AE0\u6A21\u677F JSON\u3002",
      mimeType: "application/json"
    },
    async () => ({
      contents: [
        {
          uri: "easyseal://templates",
          mimeType: "application/json",
          text: JSON.stringify(buildTemplatesCatalog(), null, 2)
        }
      ]
    })
  );
  server.registerTool(
    "list_seal_templates",
    {
      title: "\u67E5\u8BE2\u5185\u7F6E\u7535\u5B50\u5370\u7AE0\u6A21\u677F",
      description: "\u5217\u51FA Easy Seal \u5185\u7F6E\u7535\u5B50\u5370\u7AE0\u6837\u5F0F\u6A21\u677F\uFF08\u7528\u4E8E\u7535\u5B50\u5370\u7AE0\u8BBE\u8BA1\u4E0E\u5185\u90E8\u6587\u6863\u7B7E\u7AE0\u9884\u89C8\uFF0C\u4E0D\u63D0\u4F9B\u6CD5\u5B9A CA \u8BA4\u8BC1\uFF09\u3002\u652F\u6301\u6309\u8BED\u8A00\u3001\u5F62\u72B6\u548C\u5173\u952E\u8BCD\u8FC7\u6EE4\u3002",
      inputSchema: {
        locale: localeEnum.optional().describe("\u6A21\u677F\u8BED\u8A00\u533A\u57DF\uFF0C\u9ED8\u8BA4 zh-CN\u3002"),
        shape: shapeEnum.optional().describe("\u6309\u5370\u7AE0\u5F62\u72B6\u8FC7\u6EE4\u3002"),
        query: z.string().max(80).optional().describe("\u6309\u540D\u79F0\u6216\u6587\u5B57\u5173\u952E\u8BCD\u641C\u7D22\uFF08\u4E0D\u533A\u5206\u5927\u5C0F\u5199\uFF09\u3002")
      },
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async ({ locale = "zh-CN", shape, query }) => {
      const needle = query?.trim().toLowerCase();
      const matched = getAllTemplates(locale).filter((tpl) => shape ? tpl.type === shape : true).filter((tpl) => {
        if (!needle) return true;
        const haystack = [
          tpl.name,
          tpl.nameKey ?? "",
          tpl.config.mainText,
          tpl.config.subText,
          tpl.config.code ?? ""
        ].join(" ").toLowerCase();
        return haystack.includes(needle);
      }).map((tpl) => ({
        id: tpl.id ?? 0,
        name: tpl.name,
        nameKey: tpl.nameKey ?? null,
        shape: tpl.type,
        width: tpl.config.width,
        height: tpl.config.height,
        mainText: tpl.config.mainText,
        subText: tpl.config.subText,
        fontFamily: tpl.config.mainTextConfig.fontFamily,
        carvingStyle: tpl.config.carvingStyle ?? "yang"
      }));
      const lines = matched.length === 0 ? ["\u672A\u627E\u5230\u5339\u914D\u7684\u5370\u7AE0\u6A21\u677F\u3002"] : [
        `\u5171\u627E\u5230 ${matched.length} \u4E2A\u6A21\u677F\uFF08locale: ${locale}\uFF09\uFF1A`,
        "",
        "| ID | \u540D\u79F0 | \u5F62\u72B6 | \u5C3A\u5BF8 | \u4E3B\u6587\u5B57 | \u526F\u6587\u5B57 | \u5B57\u4F53 | \u98CE\u683C |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
        ...matched.map((t) => {
          const cell = (v) => v.replace(/\r?\n/g, " / ").replace(/\|/g, "\\|");
          return `| ${t.id} | ${cell(t.name)} | ${t.shape} | ${t.width}\xD7${t.height} | ${cell(t.mainText)} | ${cell(t.subText || "-")} | ${cell(t.fontFamily)} | ${t.carvingStyle} |`;
        })
      ];
      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: {
          locale,
          count: matched.length,
          templates: matched
        }
      };
    }
  );
  const createSealInputSchema = {
    ...presetShapeFields,
    mirror: z.boolean().optional().describe("\u662F\u5426\u6C34\u5E73\u955C\u50CF SVG\uFF08\u7528\u4E8E\u5B9E\u4F53\u5370\u7AE0\u6FC0\u5149\u96D5\u523B\uFF09\uFF0C\u9ED8\u8BA4 false\u3002"),
    includeSvg: z.boolean().optional().describe("\u662F\u5426\u5728\u6587\u672C\u7ED3\u679C\u4E2D\u9644\u5E26\u5B8C\u6574 SVG \u6E90\u7801\uFF0C\u9ED8\u8BA4 true\u3002"),
    ...hasWriteFile ? {
      outputPath: z.string().max(500).optional().describe("\u53EF\u9009\uFF1A\u672C\u5730\u8F93\u51FA\u6587\u4EF6\u8DEF\u5F84\uFF08\u4EE5 .svg \u7ED3\u5C3E\u4FDD\u5B58 SVG\uFF0C\u5426\u5219\u4FDD\u5B58\u900F\u660E PNG\uFF09\u3002")
    } : {}
  };
  server.registerTool(
    "create_seal",
    {
      title: "\u751F\u6210\u7535\u5B50\u5370\u7AE0",
      description: "\u6839\u636E\u6587\u5B57\u3001\u5F62\u72B6\u3001\u989C\u8272\u3001\u5B57\u4F53\u6216\u6A21\u677F ID \u751F\u6210\u7535\u5B50\u5370\u7AE0\uFF08\u7528\u4E8E\u6837\u5F0F\u8BBE\u8BA1\u4E0E\u5185\u90E8\u6587\u6863\u7B7E\u7AE0\u9884\u89C8\uFF0C\u4E0D\u63D0\u4F9B\u6CD5\u5B9A CA \u7535\u5B50\u7B7E\u7AE0\u8BA4\u8BC1\uFF09\u3002\u8FDC\u7A0B\u6A21\u5F0F\u514D\u8D39\u8FD4\u56DE\u77E2\u91CF SVG\u3001\u76F4\u94FE\u4E0E\u5728\u7EBF\u7CBE\u8C03/PNG \u5BFC\u51FA\u94FE\u63A5\uFF0C\u5E76\u652F\u6301 ChatGPT/Antigravity \u9884\u89C8\u5361\u7247\uFF1B\u672C\u5730 stdio \u6A21\u5F0F\u76F4\u63A5\u8FD4\u56DE\u900F\u660E PNG \u5E76\u53EF\u4FDD\u5B58\u5230\u6587\u4EF6\u3002",
      inputSchema: createSealInputSchema,
      annotations: {
        readOnlyHint: !hasWriteFile,
        destructiveHint: hasWriteFile,
        idempotentHint: !hasWriteFile,
        openWorldHint: false
      },
      _meta: {
        "openai/outputTemplate": PREVIEW_WIDGET_URI,
        "ui/resourceUri": PREVIEW_WIDGET_URI,
        "openai/toolInvocation/invoking": "\u6B63\u5728\u751F\u6210\u7535\u5B50\u5370\u7AE0\u2026",
        "openai/toolInvocation/invoked": "\u7535\u5B50\u5370\u7AE0\u5DF2\u751F\u6210"
      }
    },
    async (args) => {
      const preset = toPresetInput(args);
      const rawSeal = buildSealFromPreset(preset);
      const seal = resolveSealForStamping(rawSeal, /* @__PURE__ */ new Date(), preset.locale ?? "zh-CN");
      const mirror = args.mirror ?? false;
      const svg = renderSealToSvg(seal, { siteUrl, mirror });
      let editorUrl;
      let svgUrl;
      let dxfUrl;
      try {
        editorUrl = buildEditorUrl(preset, siteUrl);
        svgUrl = buildSvgRenderUrl(preset, siteUrl, { mirror });
        if (hasProAccess) {
          dxfUrl = buildDxfRenderUrl(preset, siteUrl);
        }
      } catch (err) {
        if (err instanceof RangeError) {
          return {
            isError: true,
            content: [{ type: "text", text: err.message }]
          };
        }
        throw err;
      }
      const includeSvg = args.includeSvg ?? true;
      let pngBytes;
      if (options.renderPng) {
        pngBytes = await options.renderPng(seal, 2);
      }
      let savedPath;
      const requestedOutputPath = "outputPath" in args && typeof args.outputPath === "string" ? args.outputPath.trim() : "";
      if (requestedOutputPath && options.writeOutputFile) {
        if (requestedOutputPath.toLowerCase().endsWith(".svg")) {
          savedPath = await options.writeOutputFile(requestedOutputPath, svg);
        } else if (pngBytes) {
          savedPath = await options.writeOutputFile(requestedOutputPath, pngBytes);
        } else {
          savedPath = await options.writeOutputFile(requestedOutputPath, svg);
        }
      }
      const summaryLines = formatCreateSealSummary(args.locale, {
        name: seal.name,
        shape: seal.type,
        width: seal.config.width,
        height: seal.config.height,
        editorUrl,
        svgUrl,
        savedPath
      });
      if (includeSvg && !pngBytes) {
        summaryLines.push("", "```svg", svg, "```");
      }
      const content = [{ type: "text", text: summaryLines.join("\n") }];
      if (pngBytes) {
        content.push({
          type: "image",
          data: bytesToBase64(pngBytes),
          mimeType: "image/png"
        });
      }
      return {
        content,
        structuredContent: {
          name: seal.name,
          shape: seal.type,
          width: seal.config.width,
          height: seal.config.height,
          editorUrl,
          svgUrl,
          ...dxfUrl ? { dxfUrl } : {},
          svg,
          ...savedPath ? { savedPath } : {}
        }
      };
    }
  );
  const exportDxfInputSchema = {
    ...presetShapeFields,
    includeDxf: z.boolean().optional().describe("\u662F\u5426\u5728\u6587\u672C\u7ED3\u679C\u4E2D\u9644\u5E26\u5B8C\u6574 AutoCAD R12 DXF \u6E90\u7801\uFF0C\u9ED8\u8BA4 true\u3002"),
    ...hasWriteFile ? {
      outputPath: z.string().max(500).optional().describe("\u53EF\u9009\uFF1A\u672C\u5730\u8F93\u51FA .dxf \u6587\u4EF6\u8DEF\u5F84\u3002")
    } : {}
  };
  server.registerTool(
    "export_seal_dxf",
    {
      title: "\u5BFC\u51FA 1:1 \u6FC0\u5149\u96D5\u523B DXF\uFF08Web Pro\uFF09",
      description: "\u751F\u6210 1:1 \u771F\u5B9E\u7269\u7406\u6BEB\u7C73\u6BD4\u4F8B\u7684 AutoCAD R12 (AC1009) DXF \u77E2\u91CF\u6587\u4EF6\uFF0C\u9002\u914D LightBurn\u3001RDWorks \u4E0E\u7269\u7406\u5370\u7AE0\u6FC0\u5149\u96D5\u523B\u673A\u3002\u9700 Web Pro \u6388\u6743\uFF08Authorization: Bearer <token> \u6216 EASY_SEAL_PRO_TOKEN\uFF09\u3002",
      inputSchema: exportDxfInputSchema,
      annotations: {
        readOnlyHint: !hasWriteFile,
        destructiveHint: hasWriteFile,
        idempotentHint: !hasWriteFile,
        openWorldHint: false
      }
    },
    async (args) => {
      const preset = toPresetInput(args);
      let editorUrl;
      try {
        editorUrl = buildEditorUrl(preset, siteUrl);
      } catch (err) {
        if (err instanceof RangeError) {
          return {
            isError: true,
            content: [{ type: "text", text: err.message }]
          };
        }
        throw err;
      }
      if (!hasProAccess) {
        const upgradeUrl = `${siteUrl}/#pricing`;
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: formatDxfProRequiredMessage(args.locale, { editorUrl, upgradeUrl })
            }
          ],
          structuredContent: {
            error: "pro_required",
            feature: "dxf_export",
            editorUrl,
            upgradeUrl
          }
        };
      }
      const rawSeal = buildSealFromPreset(preset);
      const seal = resolveSealForStamping(rawSeal, /* @__PURE__ */ new Date(), preset.locale ?? "zh-CN");
      const dxf = renderSealToDxf(seal);
      let dxfUrl;
      try {
        dxfUrl = buildDxfRenderUrl(preset, siteUrl);
      } catch (err) {
        if (err instanceof RangeError) {
          return {
            isError: true,
            content: [{ type: "text", text: err.message }]
          };
        }
        throw err;
      }
      const includeDxf = args.includeDxf ?? true;
      const { physicalWidthMm, physicalHeightMm } = resolveSealPhysicalMm(seal.config);
      let savedPath;
      const requestedOutputPath = "outputPath" in args && typeof args.outputPath === "string" ? args.outputPath.trim() : "";
      if (requestedOutputPath && options.writeOutputFile) {
        savedPath = await options.writeOutputFile(requestedOutputPath, dxf);
      }
      const summaryLines = formatDxfExportSummary(args.locale, {
        name: seal.name,
        shape: seal.type,
        physicalWidthMm,
        physicalHeightMm,
        dxfUrl,
        editorUrl,
        savedPath
      });
      if (includeDxf) {
        summaryLines.push("", "```dxf", dxf, "```");
      }
      return {
        content: [{ type: "text", text: summaryLines.join("\n") }],
        structuredContent: {
          name: seal.name,
          shape: seal.type,
          physicalWidthMm,
          physicalHeightMm,
          dxfUrl,
          editorUrl,
          dxf,
          ...savedPath ? { savedPath } : {}
        }
      };
    }
  );
  server.registerTool(
    "get_editor_link",
    {
      title: "\u751F\u6210\u5370\u7AE0\u7F51\u9875\u7F16\u8F91\u94FE\u63A5",
      description: "\u628A\u5370\u7AE0\u53C2\u6570\u7F16\u7801\u4E3A Easy Seal \u7F51\u9875\u7F16\u8F91\u5668\u94FE\u63A5\uFF08seal.oncebench.com\uFF09\uFF0C\u6253\u5F00\u5373\u53EF\u9884\u586B\u8BE5\u5370\u7AE0\u6837\u5F0F\uFF0C\u7528\u4E8E\u53EF\u89C6\u7CBE\u8C03\u3001\u5BFC\u51FA\u900F\u660E PNG \u6216\u7ED9 PDF \u76D6\u7AE0\u3002",
      inputSchema: presetShapeFields,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false
      }
    },
    async (args) => {
      const preset = toPresetInput(args);
      const rawSeal = buildSealFromPreset(preset);
      const seal = resolveSealForStamping(rawSeal, /* @__PURE__ */ new Date(), preset.locale ?? "zh-CN");
      let editorUrl;
      let svgUrl;
      try {
        editorUrl = buildEditorUrl(preset, siteUrl);
        svgUrl = buildSvgRenderUrl(preset, siteUrl);
      } catch (err) {
        if (err instanceof RangeError) {
          return {
            isError: true,
            content: [{ type: "text", text: err.message }]
          };
        }
        throw err;
      }
      return {
        content: [
          {
            type: "text",
            text: formatEditorLinkSummary(args.locale, {
              name: seal.name,
              editorUrl,
              svgUrl
            })
          }
        ],
        structuredContent: {
          name: seal.name,
          shape: seal.type,
          editorUrl,
          svgUrl
        }
      };
    }
  );
  if (options.stampLocalPdf) {
    const stampLocalPdf2 = options.stampLocalPdf;
    server.registerTool(
      "stamp_pdf",
      {
        title: "\u7ED9\u672C\u5730 PDF \u76D6\u7AE0\uFF08\u4EC5\u672C\u5730 stdio\uFF09",
        description: "\u5C06\u7535\u5B50\u5370\u7AE0\u56FE\u7247\u6216\u6839\u636E\u53C2\u6570\u5373\u65F6\u751F\u6210\u7684\u5370\u7AE0\u76F4\u63A5\u76D6\u5230\u672C\u5730 PDF \u6307\u5B9A\u9875\u9762\u4E0E\u4F4D\u7F6E\uFF0C\u5E76\u5BFC\u51FA\u65B0\u7684 PDF \u6587\u4EF6\uFF08\u5168\u7A0B\u79BB\u7EBF\u672C\u5730\u5904\u7406\uFF0C\u6587\u4EF6\u4E0D\u4E0A\u4F20\uFF09\u3002",
        inputSchema: {
          pdfPath: z.string().min(1).describe("\u6E90 PDF \u6587\u4EF6\u8DEF\u5F84\uFF08\u7EDD\u5BF9\u8DEF\u5F84\u6216\u76F8\u5BF9\u5F53\u524D\u5DE5\u4F5C\u76EE\u5F55\uFF09\u3002"),
          outputPath: z.string().min(1).describe("\u76D6\u7AE0\u540E\u8F93\u51FA\u7684 PDF \u6587\u4EF6\u8DEF\u5F84\u3002"),
          sealImagePath: z.string().optional().describe("\u53EF\u9009\uFF1A\u5DF2\u6709\u900F\u660E PNG \u5370\u7AE0\u6587\u4EF6\u8DEF\u5F84\uFF1B\u672A\u586B\u5219\u6309\u4E0B\u65B9\u5370\u7AE0\u53C2\u6570\u5373\u65F6\u751F\u6210\u3002"),
          pages: z.union([z.enum(["last", "first", "all"]), z.array(z.number().int().positive()).min(1)]).optional().describe("\u8981\u76D6\u7AE0\u7684\u9875\u7801\uFF1A'last'\uFF08\u9ED8\u8BA4\uFF0C\u6700\u540E\u4E00\u9875\uFF09\u3001'first'\u3001'all'\uFF0C\u6216 1 \u57FA\u9875\u7801\u6570\u7EC4\u3002"),
          xRatio: z.number().min(0).max(1).optional().describe("\u5370\u7AE0\u4E2D\u5FC3 X \u4F4D\u7F6E\u5360\u9875\u9762\u5BBD\u5EA6\u6BD4\u4F8B\uFF080-1\uFF09\uFF0C\u9ED8\u8BA4 0.78\uFF08\u53F3\u4E0B\u89D2\u533A\u57DF\uFF09\u3002"),
          yRatio: z.number().min(0).max(1).optional().describe("\u5370\u7AE0\u4E2D\u5FC3 Y \u4F4D\u7F6E\u5360\u9875\u9762\u9AD8\u5EA6\u6BD4\u4F8B\uFF080-1\uFF0C\u4ECE\u4E0A\u5F80\u4E0B\uFF09\uFF0C\u9ED8\u8BA4 0.78\u3002"),
          sealWidthMm: z.number().min(10).max(120).optional().describe("\u5370\u7AE0\u7269\u7406\u5BBD\u5EA6\uFF08\u6BEB\u7C73\uFF09\uFF0C\u516C\u7AE0\u5E38\u7528 40-42mm\uFF0C\u9ED8\u8BA4 42\u3002"),
          ...presetShapeFields
        },
        annotations: {
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: false,
          openWorldHint: false
        }
      },
      async (args) => {
        let seal;
        if (!args.sealImagePath) {
          const preset = toPresetInput(args);
          seal = resolveSealForStamping(
            buildSealFromPreset(preset),
            /* @__PURE__ */ new Date(),
            preset.locale ?? "zh-CN"
          );
        }
        const result = await stampLocalPdf2({
          pdfPath: args.pdfPath,
          outputPath: args.outputPath,
          seal,
          sealImagePath: args.sealImagePath,
          pages: args.pages,
          xRatio: args.xRatio,
          yRatio: args.yRatio,
          sealWidthMm: args.sealWidthMm
        });
        return {
          content: [
            {
              type: "text",
              text: `\u5DF2\u5B8C\u6210 PDF \u76D6\u7AE0\uFF08\u5171 ${result.pageCount} \u9875\uFF0C\u5DF2\u76D6\u7AE0\u9875\u7801\uFF1A${result.stampedPages.join(", ")}\uFF09\uFF0C\u8F93\u51FA\u6587\u4EF6\uFF1A\`${result.outputPath}\``
            }
          ],
          structuredContent: {
            outputPath: result.outputPath,
            pageCount: result.pageCount,
            stampedPages: result.stampedPages
          }
        };
      }
    );
  }
  server.registerPrompt(
    "create_company_seal",
    {
      title: "\u5236\u4F5C\u516C\u53F8/\u4F01\u4E1A\u7535\u5B50\u5370\u7AE0",
      description: "\u6839\u636E\u516C\u53F8\u540D\u79F0\u3001\u5370\u7AE0\u7528\u9014\u3001\u8BED\u8A00\u533A\u57DF\u548C\u7F16\u7801\u67E5\u8BE2\u5408\u9002\u6A21\u677F\u5E76\u751F\u6210\u7535\u5B50\u5370\u7AE0\u3002",
      argsSchema: {
        companyName: z.string().describe("\u516C\u53F8\u5168\u79F0\uFF0C\u4F8B\u5982\uFF1A\u5317\u4EAC\u793A\u4F8B\u79D1\u6280\u6709\u9650\u516C\u53F8"),
        sealType: z.string().optional().describe("\u5370\u7AE0\u7C7B\u578B\uFF0C\u5982\uFF1A\u516C\u7AE0\u3001\u5408\u540C\u4E13\u7528\u7AE0\u3001\u8D22\u52A1\u4E13\u7528\u7AE0\u3001\u53D1\u7968\u4E13\u7528\u7AE0\u3001Company Chop"),
        locale: z.string().optional().describe("\u8BED\u8A00\u533A\u57DF\uFF1Azh-CN / zh-TW / ja / ko / en / de / fr"),
        code: z.string().optional().describe("\u9632\u4F2A\u7F16\u53F7\u6216\u7EDF\u4E00\u793E\u4F1A\u4FE1\u7528\u4EE3\u7801/\u7A0E\u53F7\uFF08\u53EF\u9009\uFF09")
      }
    },
    ({ companyName, sealType, locale, code }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `\u8BF7\u4F7F\u7528 Easy Seal \u4E3A\u300C${companyName}\u300D\u5236\u4F5C\u4E00\u679A${sealType || "\u516C\u53F8\u516C\u7AE0"}\u3002`,
              locale ? `\u76EE\u6807\u8BED\u8A00\u533A\u57DF\u4E3A ${locale}\u3002` : "",
              code ? `\u5E95\u90E8\u7F16\u53F7/\u7A0E\u53F7\u4E3A\uFF1A${code}\u3002` : "",
              "\u8BF7\u5148\u8C03\u7528 list_seal_templates \u67E5\u8BE2\u6700\u5339\u914D\u7684\u6807\u51C6\u6A21\u677F\uFF0C\u518D\u8C03\u7528 create_seal \u751F\u6210\u77E2\u91CF SVG\u3001DXF \u94FE\u63A5\u4E0E\u7F51\u9875\u7248\u7CBE\u8C03\u94FE\u63A5\uFF08editorUrl\uFF09\u3002"
            ].filter(Boolean).join("\n")
          }
        }
      ]
    })
  );
  server.registerPrompt(
    "create_personal_seal",
    {
      title: "\u5236\u4F5C\u4E2A\u4EBA\u79C1\u7AE0 / \u7BC6\u523B\u5370\u7AE0 / \u8A8D\u5370",
      description: "\u751F\u6210\u4E2D\u6587\u65B9\u5F62\u79C1\u7AE0\uFF08\u6731\u6587/\u767D\u6587\u7BC6\u4E66\uFF09\u3001\u65E5\u672C\u8A8D\u5370\u6216\u97E9\u56FD\uC131\uBA85\uC778\u3002",
      argsSchema: {
        personName: z.string().describe("\u59D3\u540D\uFF0C\u4F8B\u5982\uFF1A\u5F20\u4E09\u3001\u5C71\u7530\u3001\uAE40\uCCA0\uC218"),
        locale: z.string().optional().describe("\u8BED\u8A00\u533A\u57DF\uFF1Azh-CN / zh-TW / ja / ko / en"),
        style: z.string().optional().describe("\u523B\u5236\u98CE\u683C\uFF1Ayang\uFF08\u6731\u6587\u9633\u523B\uFF09/ yin\uFF08\u767D\u6587\u9634\u523B\uFF09\u6216\u5B57\u4F53\u5982 EBAS\uFF08\u5C0F\u7BC6\uFF09")
      }
    },
    ({ personName, locale, style }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `\u8BF7\u4E3A\u59D3\u540D\u300C${personName}\u300D\u5236\u4F5C\u4E00\u679A\u4E2A\u4EBA\u5370\u7AE0\u3002`,
              locale ? `\u8BED\u8A00\u533A\u57DF\uFF1A${locale}\u3002` : "",
              style ? `\u98CE\u683C\u504F\u597D\uFF1A${style}\u3002` : "",
              "\u8BF7\u5148\u67E5\u8BE2\u5339\u914D\u7684\u4E2A\u4EBA\u5370\u7AE0\u6A21\u677F\uFF08list_seal_templates\uFF09\uFF0C\u82E5\u4E3A\u4E2D\u6587\u4F20\u7EDF\u79C1\u7AE0\u53EF\u4F18\u5148\u4F7F\u7528 EBAS \u5C0F\u7BC6\u5B57\u4F53\u4E0E\u65B9\u5F62\u5370\uFF0C\u7136\u540E\u8C03\u7528 create_seal \u8F93\u51FA\u9884\u89C8\u3001SVG \u4E0E\u5728\u7EBF\u7F16\u8F91\u5668\u94FE\u63A5\u3002"
            ].filter(Boolean).join("\n")
          }
        }
      ]
    })
  );
  server.registerPrompt(
    "create_approval_table_stamp",
    {
      title: "\u5236\u4F5C\u52A8\u6001\u5BA1\u6279 / \u8D22\u52A1 / AEC \u8868\u683C\u5370\u7AE0",
      description: "\u751F\u6210\u7528\u4E8E PDF \u5BA1\u9605\u3001\u5DE5\u7A0B\u56FE\u7EB8\u62A5\u5BA1\u3001\u53D1\u7968\u8FC7\u8D26\uFF08AP Coding / Kontierungsstempel\uFF09\u7684\u8868\u683C\u5370\u7AE0\u3002",
      argsSchema: {
        title: z.string().describe("\u5370\u7AE0\u6807\u9898\uFF0C\u4F8B\u5982\uFF1AAPPROVED\u3001\u5DE5\u7A0B\u56FE\u7EB8\u62A5\u5BA1\u3001EINGEGANGEN"),
        subtitle: z.string().optional().describe("\u526F\u6807\u9898\u6216\u90E8\u95E8\u540D\u79F0\uFF08\u53EF\u9009\uFF09"),
        locale: z.string().optional().describe("\u8BED\u8A00\u533A\u57DF\uFF1Aen / de / fr / zh-CN / zh-TW / ja / ko"),
        fields: z.string().optional().describe("\u8868\u683C\u884C\u5B57\u6BB5\u63CF\u8FF0\uFF0C\u4F8B\u5982\uFF1ABY: ____, DATE: 2026-12-18, STATUS: OK")
      }
    },
    ({ title, subtitle, locale, fields }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `\u8BF7\u521B\u5EFA\u4E00\u679A\u77E9\u5F62\u8868\u683C\u5370\u7AE0\uFF0C\u4E3B\u6807\u9898\u4E3A\u300C${title}\u300D${subtitle ? `\uFF0C\u526F\u6807\u9898\u4E3A\u300C${subtitle}\u300D` : ""}\u3002`,
              locale ? `\u8BED\u8A00\u533A\u57DF\uFF1A${locale}\u3002` : "",
              fields ? `\u8868\u683C\u884C\u5185\u5BB9\uFF1A${fields}\u3002` : "",
              "\u8BF7\u8C03\u7528 create_seal\uFF08shape: rectangle\uFF0C\u7ED3\u5408 tableRows\uFF09\u751F\u6210\u9AD8\u6E05\u77E2\u91CF SVG \u4E0E\u5728\u7EBF\u7CBE\u8C03\u94FE\u63A5\u3002"
            ].filter(Boolean).join("\n")
          }
        }
      ]
    })
  );
  server.registerPrompt(
    "stamp_contract_pdf",
    {
      title: "\u7ED9 PDF \u5408\u540C\u76D6\u7AE0",
      description: "\u5F15\u5BFC\u751F\u6210\u5370\u7AE0\u5E76\u6267\u884C\u672C\u5730\u79BB\u7EBF PDF \u76D6\u7AE0\uFF08stdio \u6A21\u5F0F\u76F4\u63A5\u76D6\u7AE0\uFF0C\u8FDC\u7A0B\u6A21\u5F0F\u751F\u6210\u7F16\u8F91\u5668\u94FE\u63A5\u5728\u6D4F\u89C8\u5668\u672C\u5730\u76D6\u7AE0\uFF09\u3002",
      argsSchema: {
        companyName: z.string().describe("\u5370\u7AE0\u4E0A\u7684\u516C\u53F8\u6216\u4E2A\u4EBA\u540D\u79F0"),
        sealType: z.string().optional().describe("\u5370\u7AE0\u7528\u9014\uFF0C\u5982\uFF1A\u5408\u540C\u4E13\u7528\u7AE0\u3001\u516C\u7AE0"),
        pdfPath: z.string().optional().describe("\u672C\u5730 PDF \u6587\u4EF6\u8DEF\u5F84\uFF08\u4EC5\u672C\u5730 stdio \u6A21\u5F0F\u53EF\u7528\uFF09"),
        pages: z.string().optional().describe("\u76D6\u7AE0\u9875\u7801\uFF0C\u5982 last / first / all")
      }
    },
    ({ companyName, sealType, pdfPath, pages }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `\u8BF7\u4E3A\u300C${companyName}\u300D\u751F\u6210\u300C${sealType || "\u5408\u540C\u4E13\u7528\u7AE0"}\u300D\u5E76\u5B8C\u6210 PDF \u76D6\u7AE0\u51C6\u5907\u3002`,
              pdfPath ? `\u672C\u5730 PDF \u8DEF\u5F84\uFF1A${pdfPath}\uFF08\u76EE\u6807\u9875\u7801\uFF1A${pages || "last"}\uFF09\u3002` : "",
              "\u82E5\u5F53\u524D\u73AF\u5883\u63D0\u4F9B stamp_pdf \u5DE5\u5177\uFF08\u672C\u5730 stdio \u6A21\u5F0F\uFF09\uFF0C\u8BF7\u76F4\u63A5\u79BB\u7EBF\u76D6\u7AE0\u5E76\u8F93\u51FA\u65B0 PDF\uFF1B\u5426\u5219\u8BF7\u8C03\u7528 create_seal \u8FD4\u56DE SVG\u3001\u9884\u89C8\u5361\u7247\u4E0E\u7F51\u9875\u7248\u7CBE\u8C03\u94FE\u63A5\uFF08editorUrl\uFF09\uFF0C\u6307\u5F15\u7528\u6237\u5728\u6D4F\u89C8\u5668\u672C\u5730 /pdf \u5DE5\u4F5C\u53F0\u5B89\u5168\u76D6\u7AE0\uFF08PDF \u6587\u4EF6\u4E0D\u4E0A\u4F20\u670D\u52A1\u5668\uFF09\u3002"
            ].filter(Boolean).join("\n")
          }
        }
      ]
    })
  );
  return server;
}

// packages/easy-seal-mcp/src/cli.ts
var cachedCanvasModule;
async function loadOptionalCanvas() {
  if (cachedCanvasModule !== void 0) return cachedCanvasModule;
  try {
    const mod = await import("canvas");
    cachedCanvasModule = mod && typeof mod.createCanvas === "function" ? mod : null;
  } catch {
    cachedCanvasModule = null;
  }
  return cachedCanvasModule;
}
var ALLOWED_BASE_DIR = path.resolve(
  process.env.EASY_SEAL_MCP_WORKDIR?.trim() || process.cwd()
);
var ALLOW_ANY_PATH = process.env.EASY_SEAL_MCP_ALLOW_ANY_PATH === "1";
function resolveSafePath(targetPath) {
  const resolved = path.resolve(ALLOWED_BASE_DIR, targetPath);
  if (ALLOW_ANY_PATH) return resolved;
  const rel = path.relative(ALLOWED_BASE_DIR, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(
      `Path escapes allowed working directory (${ALLOWED_BASE_DIR}): ${targetPath}`
    );
  }
  return resolved;
}
function isPngBytes(bytes) {
  return bytes.length >= 8 && bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
}
function isJpegBytes(bytes) {
  return bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
}
async function writeOutputFile(outputPath, data) {
  const resolved = resolveSafePath(outputPath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(resolved, data);
  return resolved;
}
function resolvePageIndices(pageCount, pages = "last") {
  if (pageCount <= 0) return [];
  if (Array.isArray(pages)) {
    const valid = pages.filter((n) => Number.isInteger(n) && n >= 1 && n <= pageCount).map((n) => n - 1);
    return Array.from(new Set(valid)).sort((a, b) => a - b);
  }
  if (pages === "first") return [0];
  if (pages === "all") return Array.from({ length: pageCount }, (_, i) => i);
  return [pageCount - 1];
}
async function renderPngWithCanvas(canvasMod, seal, scale = 2) {
  const w = Math.max(1, Math.round(seal.config.width * scale));
  const h = Math.max(1, Math.round(seal.config.height * scale));
  const canvas = canvasMod.createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  drawSeal(ctx, seal);
  return new Uint8Array(canvas.toBuffer("image/png"));
}
async function stampLocalPdf(canvasMod, input) {
  const srcPdfPath = resolveSafePath(input.pdfPath);
  const dstPdfPath = resolveSafePath(input.outputPath);
  const pdfBytes = await fs.readFile(srcPdfPath);
  const pdfDoc = await PDFDocument.load(pdfBytes);
  let imgBytes;
  if (input.sealImagePath) {
    const srcImgPath = resolveSafePath(input.sealImagePath);
    imgBytes = new Uint8Array(await fs.readFile(srcImgPath));
  } else if (canvasMod) {
    const seal = input.seal ?? buildSealFromPreset({});
    imgBytes = await renderPngWithCanvas(canvasMod, seal, 3);
  } else {
    throw new Error(
      "Generating a raster PNG seal requires the optional 'canvas' dependency. Provide 'sealImagePath' (an existing PNG/JPEG stamp) or install 'canvas' to render directly."
    );
  }
  const embedded = isPngBytes(imgBytes) ? await pdfDoc.embedPng(imgBytes) : isJpegBytes(imgBytes) ? await pdfDoc.embedJpg(imgBytes) : await pdfDoc.embedPng(imgBytes);
  const pageCount = pdfDoc.getPageCount();
  const targetIndices = resolvePageIndices(pageCount, input.pages);
  if (targetIndices.length === 0) {
    throw new Error(`No valid pages selected (PDF has ${pageCount} pages)`);
  }
  const xRatio = Math.min(1, Math.max(0, input.xRatio ?? 0.78));
  const yRatio = Math.min(1, Math.max(0, input.yRatio ?? 0.78));
  const widthMm = Math.min(120, Math.max(10, input.sealWidthMm ?? 42));
  const targetW = widthMm * MM_TO_PT;
  const targetH = targetW * (embedded.height / Math.max(1, embedded.width));
  const stampedPages = [];
  for (const idx of targetIndices) {
    const page = pdfDoc.getPage(idx);
    const crop = page.getCropBox();
    const pageRotation = (page.getRotation().angle % 360 + 360) % 360;
    const swapped = pageRotation === 90 || pageRotation === 270;
    const visualPageW = swapped ? crop.height : crop.width;
    const visualPageH = swapped ? crop.width : crop.height;
    const visualCenterX = visualPageW * xRatio;
    const visualCenterY = visualPageH * yRatio;
    const clampedLeft = Math.min(
      Math.max(0, visualCenterX - targetW / 2),
      Math.max(0, visualPageW - targetW)
    );
    const clampedTop = Math.min(
      Math.max(0, visualCenterY - targetH / 2),
      Math.max(0, visualPageH - targetH)
    );
    const visualX = clampedLeft + targetW / 2;
    const visualY = clampedTop + targetH / 2;
    let centerX;
    let centerY;
    switch (pageRotation) {
      case 90:
        centerX = crop.x + visualY;
        centerY = crop.y + visualX;
        break;
      case 180:
        centerX = crop.x + crop.width - visualX;
        centerY = crop.y + visualY;
        break;
      case 270:
        centerX = crop.x + crop.width - visualY;
        centerY = crop.y + crop.height - visualX;
        break;
      default:
        centerX = crop.x + visualX;
        centerY = crop.y + crop.height - visualY;
    }
    const angle = pageRotation * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const drawX = centerX - (cos * targetW - sin * targetH) / 2;
    const drawY = centerY - (sin * targetW + cos * targetH) / 2;
    page.drawImage(embedded, {
      x: drawX,
      y: drawY,
      width: targetW,
      height: targetH,
      rotate: degrees(pageRotation)
    });
    stampedPages.push(idx + 1);
  }
  const outBytes = await pdfDoc.save();
  await fs.mkdir(path.dirname(dstPdfPath), { recursive: true });
  await fs.writeFile(dstPdfPath, outBytes);
  return {
    outputPath: dstPdfPath,
    pageCount,
    stampedPages
  };
}
async function main() {
  const canvasMod = await loadOptionalCanvas();
  const server = createEasySealMcpServer({
    hasProAccess: true,
    ...canvasMod ? {
      renderPng: (seal, scale) => renderPngWithCanvas(canvasMod, seal, scale)
    } : {},
    writeOutputFile,
    stampLocalPdf: (input) => stampLocalPdf(canvasMod, input)
  });
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
main().catch((error) => {
  console.error("[easy-seal-mcp] fatal error:", error);
  process.exit(1);
});
