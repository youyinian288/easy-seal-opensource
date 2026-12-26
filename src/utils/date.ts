export type SealDateFormat =
  | "DD.MM.YYYY"
  | "DD/MM/YYYY"
  | "MMM DD YYYY"
  | "DD MMM YYYY"
  | "YYYY-MM-DD"
  | "YYYY.MM.DD"
  | "YY.MM.DD"
  | "R.M.D"
  | "R8.M.D"
  | "08.M.D"
  | "WAREKI_FULL"
  | "ROC.M.D"
  | "ROC_SLASH"
  | "ROC_FULL";

const MONTH_ABBR_EN = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
] as const;

const MONTH_NAME_TO_INDEX: Record<string, number> = {
  jan: 0, "jan.": 0, janv: 0, "janv.": 0, january: 0, janvier: 0,
  feb: 1, "feb.": 1, february: 1, "févr": 1, fevr: 1, "fév": 1, fev: 1,
  mar: 2, "mar.": 2, march: 2, mars: 2, "mär": 2, "märz": 2, maerz: 2,
  apr: 3, "apr.": 3, april: 3, avr: 3, avril: 3,
  may: 4, mai: 4,
  jun: 5, "jun.": 5, june: 5, juin: 5, juni: 5,
  jul: 6, "jul.": 6, july: 6, juil: 6, juli: 6,
  aug: 7, "aug.": 7, august: 7, "août": 7, aout: 7,
  sep: 8, "sep.": 8, sept: 8, "sept.": 8, september: 8, septembre: 8,
  oct: 9, "oct.": 9, october: 9, octobre: 9, okt: 9, oktober: 9,
  nov: 10, "nov.": 10, november: 10, novembre: 10,
  dec: 11, "dec.": 11, december: 11, "déc": 11, "décembre": 11, dez: 11, dezember: 11,
};

const REGION_TO_DATE_LOCALE: Record<string, string> = {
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
  HK: "zh-TW",
};

const EN_MONTH_RE = /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/i;
const CJK_TEXT_RE = /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/;

export interface SealDateLocaleSource {
  dateLocale?: string;
  regionVariant?: string;
  dynamicDateFormat?: SealDateFormat;
  date?: string;
  mainText?: string;
  subText?: string;
}

/**
 * Resolves the formatting locale for a stamp's date without allowing website UI language
 * switches to mutate an existing stamp's month language (e.g., DEC 15 2026 -> 12月 15 2026).
 */
export function resolveSealDateLocale(
  config: SealDateLocaleSource | undefined,
  fallbackLocale = "en",
): string {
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
  if (
    (config.dynamicDateFormat === "MMM DD YYYY" || config.dynamicDateFormat === "DD MMM YYYY") &&
    !CJK_TEXT_RE.test(`${config.mainText ?? ""}${config.subText ?? ""}`)
  ) {
    return "en";
  }
  return fallbackLocale;
}

function makeValidLocalDate(year: number, month1Based: number, day: number): Date | null {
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

function parseMonthToken(raw: string): number | null {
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

/**
 * Parses a previously formatted seal date string back into a local Date object
 * so switching date formats preserves a manually entered historical date.
 */
export function parseSealDate(
  raw: string | undefined,
  formatHint?: SealDateFormat,
): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /\{[^{}]+\}/.test(trimmed)) return null;

  // 1. Japanese Era full: 令和8年12月15日, 令和元年5月1日, 平成31年4月30日, 平成元年1月8日, 昭和64年1月7日
  const warekiFull = trimmed.match(/^(令和|平成|昭和)(元|\d{1,2})年(\d{1,2})月(\d{1,2})日$/);
  if (warekiFull) {
    const baseYear = warekiFull[1] === "令和" ? 2018 : warekiFull[1] === "平成" ? 1988 : 1925;
    const ey = warekiFull[2] === "元" ? 1 : Number.parseInt(warekiFull[2], 10);
    return makeValidLocalDate(baseYear + ey, Number.parseInt(warekiFull[3], 10), Number.parseInt(warekiFull[4], 10));
  }

  // 1b. Taiwan ROC Era full: 民國115年12月16日, 民國元年1月1日
  const rocFull = trimmed.match(/^(?:中華)?[民明]國(元|\d{1,3})年(\d{1,2})月(\d{1,2})日$/);
  if (rocFull) {
    const ry = rocFull[1] === "元" ? 1 : Number.parseInt(rocFull[1], 10);
    return makeValidLocalDate(1911 + ry, Number.parseInt(rocFull[2], 10), Number.parseInt(rocFull[3], 10));
  }

  // 1c. Taiwan ROC Era numeric: 115.12.16, 115/12/16, 115-12-16 (3-digit ROC year >= 100, or 1-2 digits with ROC formatHint)
  const rocShort = trimmed.match(/^(\d{1,3})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (rocShort) {
    const ry = Number.parseInt(rocShort[1], 10);
    const isRocHint =
      formatHint === "ROC.M.D" || formatHint === "ROC_SLASH" || formatHint === "ROC_FULL";
    if ((rocShort[1].length === 3 && ry >= 100 && ry <= 999) || (isRocHint && ry >= 1 && ry <= 999)) {
      return makeValidLocalDate(1911 + ry, Number.parseInt(rocShort[2], 10), Number.parseInt(rocShort[3], 10));
    }
  }

  // 2. Western CJK full: 2026年12月15日
  const cjkFull = trimmed.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日$/);
  if (cjkFull) {
    return makeValidLocalDate(
      Number.parseInt(cjkFull[1], 10),
      Number.parseInt(cjkFull[2], 10),
      Number.parseInt(cjkFull[3], 10),
    );
  }

  // 3. Japanese Era short: 令8.12.15, R8.12.15, 平31.4.30, H31.04.30, 昭64.1.7, S64.01.07
  const eraShort = trimmed.match(/^(令|R|平|H|昭|S)(元|\d{1,2})[./-](\d{1,2})[./-](\d{1,2})$/i);
  if (eraShort) {
    const code = eraShort[1].toUpperCase();
    const baseYear = code === "令" || code === "R" ? 2018 : code === "平" || code === "H" ? 1988 : 1925;
    const ey = eraShort[2] === "元" ? 1 : Number.parseInt(eraShort[2], 10);
    return makeValidLocalDate(baseYear + ey, Number.parseInt(eraShort[3], 10), Number.parseInt(eraShort[4], 10));
  }

  // 4. Short apostrophe Western year: '26.12.15
  const apoShort = trimmed.match(/^'(\d{2})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (apoShort) {
    return makeValidLocalDate(
      2000 + Number.parseInt(apoShort[1], 10),
      Number.parseInt(apoShort[2], 10),
      Number.parseInt(apoShort[3], 10),
    );
  }

  // 5. ISO / YYYY.MM.DD / YYYY/MM/DD
  const ymd = trimmed.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/);
  if (ymd) {
    return makeValidLocalDate(
      Number.parseInt(ymd[1], 10),
      Number.parseInt(ymd[2], 10),
      Number.parseInt(ymd[3], 10),
    );
  }

  // 6. DD.MM.YYYY or DD/MM/YYYY
  const dmy = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) {
    return makeValidLocalDate(
      Number.parseInt(dmy[3], 10),
      Number.parseInt(dmy[2], 10),
      Number.parseInt(dmy[1], 10),
    );
  }

  // 7. 08.12.15 (Reiwa two-digit year when formatHint === "08.M.D") or YY.MM.DD
  const twoDigitLead = trimmed.match(/^(\d{2})[./-](\d{1,2})[./-](\d{1,2})$/);
  if (twoDigitLead) {
    const lead = Number.parseInt(twoDigitLead[1], 10);
    const m = Number.parseInt(twoDigitLead[2], 10);
    const d = Number.parseInt(twoDigitLead[3], 10);
    const year = formatHint === "08.M.D" ? 2018 + lead : 2000 + lead;
    return makeValidLocalDate(year, m, d);
  }

  // 8. MMM DD YYYY (e.g. DEC 15 2026, 12月 15 2026)
  const mdyText = trimmed.match(/^([^\s,]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (mdyText) {
    const m = parseMonthToken(mdyText[1]);
    if (m !== null) {
      return makeValidLocalDate(Number.parseInt(mdyText[3], 10), m, Number.parseInt(mdyText[2], 10));
    }
  }

  // 9. DD MMM YYYY (e.g. 15 DEC 2026)
  const dmyText = trimmed.match(/^(\d{1,2})\s+([^\s,]+),?\s+(\d{4})$/);
  if (dmyText) {
    const m = parseMonthToken(dmyText[2]);
    if (m !== null) {
      return makeValidLocalDate(Number.parseInt(dmyText[3], 10), m, Number.parseInt(dmyText[1], 10));
    }
  }

  // 10. Prefixed date (e.g. German "am 15.12.2026", French "le 15/12/2026")
  const prefixed = trimmed.match(/^([^\d\r\n]{1,24}?\s+)(.+)$/);
  if (prefixed && prefixed[2] !== trimmed) {
    return parseSealDate(prefixed[2], formatHint);
  }

  return null;
}

/**
 * Extracts a short non-date prefix (such as German `"am "` in `"am 15.12.2026"`)
 * when the remainder of the string parses as a valid seal date.
 */
export function extractSealDatePrefix(
  raw: string | undefined,
  formatHint?: SealDateFormat,
): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed || /\{[^{}]+\}/.test(trimmed)) return "";
  const prefixed = trimmed.match(/^([^\d\r\n]{1,24}?\s+)(.+)$/);
  if (!prefixed) return "";
  const [, head, tail] = prefixed;
  // Do not treat month-name leading dates like "DEC 15 2026" as a prefix.
  if (parseMonthToken(head.trim()) !== null) return "";
  if (parseSealDate(tail, formatHint) !== null) {
    return head;
  }
  return "";
}

/**
 * Reapplies any leading non-date prefix (e.g. `"am "`) from an existing seal date string
 * onto a newly formatted date value.
 */
export function applySealDatePrefix(
  existingDate: string | undefined,
  formattedDate: string,
  formatHint?: SealDateFormat,
): string {
  const prefix = extractSealDatePrefix(existingDate, formatHint);
  return prefix ? `${prefix}${formattedDate}` : formattedDate;
}

export function formatInputDateValue(value: Date): string {
  const y = String(value.getFullYear()).padStart(4, "0");
  const m = String(value.getMonth() + 1).padStart(2, "0");
  const d = String(value.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export interface JapaneseEraInfo {
  kanjiFull: "令和" | "平成" | "昭和";
  kanjiShort: "令" | "平" | "昭";
  latin: "R" | "H" | "S";
  yearNum: number;
  yearLabel: string;
}

export function getJapaneseEraInfo(value = new Date()): JapaneseEraInfo | null {
  const y = value.getFullYear();
  const m = value.getMonth() + 1;
  const d = value.getDate();
  const ymd = y * 10000 + m * 100 + d;
  if (ymd >= 20190501) {
    const yearNum = y - 2018;
    return { kanjiFull: "令和", kanjiShort: "令", latin: "R", yearNum, yearLabel: yearNum === 1 ? "元" : String(yearNum) };
  }
  if (ymd >= 19890108) {
    const yearNum = y - 1988;
    return { kanjiFull: "平成", kanjiShort: "平", latin: "H", yearNum, yearLabel: yearNum === 1 ? "元" : String(yearNum) };
  }
  if (ymd >= 19261225) {
    const yearNum = y - 1925;
    return { kanjiFull: "昭和", kanjiShort: "昭", latin: "S", yearNum, yearLabel: yearNum === 1 ? "元" : String(yearNum) };
  }
  return null;
}

export function getReiwaYearLabel(value = new Date()): string | null {
  const era = getJapaneseEraInfo(value);
  return era?.kanjiFull === "令和" ? era.yearLabel : null;
}

export function getRocYear(value = new Date()): number | null {
  const rocYear = value.getFullYear() - 1911;
  return rocYear >= 1 ? rocYear : null;
}

function formatMonthAbbr(value: Date, locale: string): string {
  if (locale === "en" || locale.startsWith("en-")) {
    return MONTH_ABBR_EN[value.getMonth()] ?? "JAN";
  }
  return new Intl.DateTimeFormat(locale, { month: "short" })
    .format(value)
    .replace(/\.$/, "")
    .toUpperCase();
}

export function formatSealDate(
  format: SealDateFormat,
  value = new Date(),
  locale = "en",
): string {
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
      return era
        ? `${era.kanjiFull}${era.yearLabel}年${monthNum}月${dayNum}日`
        : `${year}年${monthNum}月${dayNum}日`;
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
      return roc
        ? `民國${roc === 1 ? "元" : roc}年${monthNum}月${dayNum}日`
        : `${year}年${monthNum}月${dayNum}日`;
    }
  }
}

export function addDays(value: Date, days: number): Date {
  if (!Number.isFinite(days) || days === 0) return value;
  const next = new Date(value.getTime());
  next.setDate(next.getDate() + Math.trunc(days));
  return next;
}

/**
 * Converts a 1-based positive integer into spreadsheet/Exhibit alphabetic sequence:
 * 1 -> "A", 26 -> "Z", 27 -> "AA", 28 -> "AB", ...
 */
export function formatAlphaSerial(value = 1): string {
  if (!Number.isFinite(value)) return "A";
  let n = Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.floor(value)));
  let out = "";
  while (n > 0) {
    n -= 1;
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26);
  }
  return out;
}

export function formatSerialCode(
  prefix = "NO. ",
  value = 1,
  digits = 4,
  mode: "numeric" | "alpha" = "numeric",
): string {
  if (mode === "alpha") {
    return `${prefix}${formatAlphaSerial(value)}`;
  }
  const num = Math.max(0, Math.floor(value));
  const width = Math.max(1, Math.min(12, Math.floor(digits)));
  return `${prefix}${String(num).padStart(width, "0")}`;
}

export function incrementCodeString(code: string): string {
  const match = code.match(/^(.*\D)?(\d+)(\D*)$/);
  if (!match) {
    const alphaMatch = code.match(/^((?:.*[\s\-_#/:])?)([A-Z]{1,3})$/);
    if (alphaMatch) {
      const [, head, letters] = alphaMatch;
      let val = 0;
      for (let i = 0; i < letters.length; i++) {
        val = val * 26 + (letters.charCodeAt(i) - 64);
      }
      return `${head}${formatAlphaSerial(val + 1)}`;
    }
    const trimmed = code.trim();
    return trimmed ? `${trimmed} 0001` : "NO. 0001";
  }
  const [, head = "", digits, tail = ""] = match;
  const next = (BigInt(digits) + BigInt(1)).toString().padStart(digits.length, "0");
  return `${head}${next}${tail}`;
}

let dateTimeCache: { locale: string; formatter: Intl.DateTimeFormat } | undefined;

export function formatDateTime(value: string | number | Date, locale = "zh-CN") {
  if (dateTimeCache?.locale !== locale) {
    dateTimeCache = {
      locale,
      formatter: new Intl.DateTimeFormat(locale, {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
  }
  return dateTimeCache.formatter.format(value instanceof Date ? value : new Date(value));
}
