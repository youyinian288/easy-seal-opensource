/**
 * Shared CSV utilities with RFC-4180 quoting, Excel formula-injection protection,
 * and Shift-JIS / CP932 / Big5 / CP950 / UTF-16 / GB18030 automatic decoding for uploaded CSV files.
 */

const FORMULA_INJECTION_RE = /^\s*[=+\-@]/;

/**
 * Escapes a single CSV cell value:
 * 1. Neutralizes spreadsheet formula injection (leading =, +, -, @ with optional whitespace/tab/CR).
 * 2. Wraps the value in double quotes when it contains commas, quotes, or line breaks.
 */
export function escapeCsvCell(value: string): string {
  const safe = FORMULA_INJECTION_RE.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function tryDecodeStrict(bytes: Uint8Array, encoding: string): string | null {
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function scoreDecodedCsvText(text: string, encoding: string, preferredLocale?: string): number {
  let score = 0;
  // Penalize replacement chars and C0 control chars (other than \t, \r, \n)
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0xfffd) {
      score -= 100;
    } else if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) {
      score -= 50;
    } else if (code >= 0x3040 && code <= 0x30ff) {
      // Hiragana / Katakana strongly indicate Japanese text
      score += 8;
    } else if (code === 0xffe5 || code === 0x00a5) {
      // Full-width / half-width Yen sign
      score += 6;
    } else if (code >= 0x4e00 && code <= 0x9fff) {
      // Common CJK Unified Ideographs
      score += 2;
    } else if (code >= 0xac00 && code <= 0xd7af) {
      // Hangul syllables — weight strongly only for Korean locale to avoid GB18030/EUC-KR overlap
      score += preferredLocale === "ko" ? 8 : 2;
    } else if (code >= 0xff61 && code <= 0xff9f) {
      // Half-width katakana — common in legacy Shift-JIS, slightly lower than full-width
      score += 1;
    } else if (code >= 0xe000 && code <= 0xf8ff) {
      // Private use area often indicates wrong CJK decoding
      score -= 15;
    }
  }
  if (preferredLocale === "ja" && encoding === "shift_jis") score += 15;
  if (preferredLocale === "zh-TW" && encoding === "big5") score += 15;
  if (preferredLocale === "zh-CN" && encoding === "gb18030") score += 15;
  if (preferredLocale === "ko" && encoding === "euc-kr") score += 15;
  return score;
}

/**
 * Decodes raw CSV file bytes cleanly across UTF-8 (with or without BOM),
 * UTF-16LE/BE (Excel Unicode Text), Shift-JIS / CP932 (Japanese Windows Excel),
 * Big5 / CP950 (Taiwan / Hong Kong Windows Excel), GB18030, EUC-KR, and Windows-1252.
 */
export function decodeCsvBytes(
  input: ArrayBuffer | Uint8Array,
  preferredLocale?: string,
): { text: string; encoding: string } {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength === 0) {
    return { text: "", encoding: "utf-8" };
  }

  // 1. Check explicit BOMs first
  if (bytes.byteLength >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return {
      text: new TextDecoder("utf-8").decode(bytes.subarray(3)),
      encoding: "utf-8",
    };
  }
  if (bytes.byteLength >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return {
      text: new TextDecoder("utf-16le").decode(bytes.subarray(2)),
      encoding: "utf-16le",
    };
  }
  if (bytes.byteLength >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return {
      text: new TextDecoder("utf-16be").decode(bytes.subarray(2)),
      encoding: "utf-16be",
    };
  }

  // 2. Strict UTF-8 (handles ASCII and valid UTF-8 with zero ambiguity)
  const utf8 = tryDecodeStrict(bytes, "utf-8");
  if (utf8 !== null) {
    return { text: utf8, encoding: "utf-8" };
  }

  // 3. Legacy non-UTF-8 encodings (WHATWG "shift_jis" implements CP932; "big5" implements Big5-HKSCS/CP950)
  const candidates: string[] =
    preferredLocale === "zh-TW"
      ? ["big5", "gb18030", "shift_jis", "euc-kr", "windows-1252"]
      : preferredLocale === "zh-CN"
        ? ["gb18030", "big5", "shift_jis", "euc-kr", "windows-1252"]
        : preferredLocale === "ko"
          ? ["euc-kr", "shift_jis", "gb18030", "big5", "windows-1252"]
          : ["shift_jis", "big5", "gb18030", "euc-kr", "windows-1252"];

  let best: { text: string; encoding: string; score: number } | null = null;
  for (const encoding of candidates) {
    const decoded = tryDecodeStrict(bytes, encoding);
    if (decoded === null) continue;
    const score = scoreDecodedCsvText(decoded, encoding, preferredLocale);
    if (!best || score > best.score) {
      best = { text: decoded, encoding, score };
    }
  }

  if (best) {
    return { text: best.text, encoding: best.encoding };
  }

  // 4. Lenient fallback: try Shift-JIS before lossy UTF-8
  try {
    return {
      text: new TextDecoder("shift_jis").decode(bytes),
      encoding: "shift_jis",
    };
  } catch {
    return {
      text: new TextDecoder("utf-8").decode(bytes),
      encoding: "utf-8",
    };
  }
}

export async function readCsvFileText(
  file: Pick<File, "arrayBuffer">,
  preferredLocale?: string,
): Promise<string> {
  const buffer = await file.arrayBuffer();
  return decodeCsvBytes(buffer, preferredLocale).text;
}
