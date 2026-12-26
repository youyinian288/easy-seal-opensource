import type { LanguageCode } from "@/store/useSettingStore";

export const sealFonts = {
  zhTW: {
    kai: '"DFKai-SB", "BiauKai", "Kaiti TC", "TW-Kai", "KaiTi", serif',
    serif: '"STSongti-TC", "Songti TC", "PMingLiU", "Noto Serif TC", serif',
    sans: '"PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif',
  },
  ja: {
    serif: '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif',
    sans: '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif',
    kaisho: '"YuKyokasho", "UD Digi Kyokasho N-R", "HGSeikaishotaiPRO", "Hiragino Mincho ProN", serif',
    maru: '"Hiragino Maru Gothic ProN", "HGMaruGothicMPRO", "Yu Gothic", sans-serif',
  },
  ko: {
    serif: '"AppleMyungjo", "Batang", "Noto Serif KR", serif',
    sans: '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif',
  },
};

export interface FontOption {
  value: string;
  label: string;
  family: string;
}

const FONT_DEFINITIONS: Array<{
  value: string;
  family: string;
  labels: Record<LanguageCode, string>;
}> = [
  {
    value: "SimSun",
    family: "SimSun, serif",
    labels: {
      "zh-CN": "宋体",
      "zh-TW": "宋體（簡體）",
      ja: "宋体（簡体字）",
      ko: "송체 (중국어)",
      en: "Songti (SC Serif)",
      de: "Songti (Serif, CN)",
      fr: "Songti (Sérif, CN)",
    },
  },
  {
    value: "SimHei",
    family: "SimHei, sans-serif",
    labels: {
      "zh-CN": "黑体",
      "zh-TW": "黑體（簡體）",
      ja: "黒体（簡体字）",
      ko: "흑체 (중국어)",
      en: "Heiti (SC Sans)",
      de: "Heiti (Sans, CN)",
      fr: "Heiti (Sans, CN)",
    },
  },
  {
    value: "KaiTi",
    family: "KaiTi, serif",
    labels: {
      "zh-CN": "楷体",
      "zh-TW": "楷體",
      ja: "楷書体（中国語）",
      ko: "해서체 (중국어)",
      en: "Kaiti (SC Script)",
      de: "Kaiti (Kalligrafie, CN)",
      fr: "Kaiti (Calligraphie, CN)",
    },
  },
  {
    value: "EBAS",
    family: "EBAS, serif",
    labels: {
      "zh-CN": "小篆",
      "zh-TW": "小篆",
      ja: "篆書体",
      ko: "전서체",
      en: "Seal Script (EBAS)",
      de: "Siegelschrift (EBAS)",
      fr: "Sigillaire (EBAS)",
    },
  },
  {
    value: sealFonts.zhTW.kai,
    family: sealFonts.zhTW.kai,
    labels: {
      "zh-CN": "繁体标楷体",
      "zh-TW": "標楷體（繁體正楷）",
      ja: "標楷体（繁体字楷書）",
      ko: "표해서체 (번체)",
      en: "BiauKai / DFKai-SB (TC Script)",
      de: "BiauKai (Trad. Kalligrafie)",
      fr: "BiauKai (Calligraphie Trad.)",
    },
  },
  {
    value: sealFonts.zhTW.serif,
    family: sealFonts.zhTW.serif,
    labels: {
      "zh-CN": "繁体宋体",
      "zh-TW": "宋體（繁體）",
      ja: "明朝体（繁体字）",
      ko: "명조체 (번체)",
      en: "Songti (TC Serif)",
      de: "Songti (Trad. Serif)",
      fr: "Songti (Trad. Sérif)",
    },
  },
  {
    value: sealFonts.zhTW.sans,
    family: sealFonts.zhTW.sans,
    labels: {
      "zh-CN": "繁体黑体",
      "zh-TW": "黑體（繁體）",
      ja: "ゴシック（繁体字）",
      ko: "고딕체 (번체)",
      en: "PingFang TC (TC Sans)",
      de: "PingFang TC (Trad. Sans)",
      fr: "PingFang TC (Trad. Sans)",
    },
  },
  {
    value: sealFonts.ja.serif,
    family: sealFonts.ja.serif,
    labels: {
      "zh-CN": "日文明朝体",
      "zh-TW": "日文明朝體",
      ja: "明朝体",
      ko: "일본어 명조체",
      en: "Mincho (JP Serif)",
      de: "Mincho (JP Serif)",
      fr: "Mincho (JP Sérif)",
    },
  },
  {
    value: sealFonts.ja.sans,
    family: sealFonts.ja.sans,
    labels: {
      "zh-CN": "日文黑体",
      "zh-TW": "日文黑體",
      ja: "ゴシック体",
      ko: "일본어 고딕체",
      en: "Gothic (JP Sans)",
      de: "Gothic (JP Sans)",
      fr: "Gothic (JP Sans)",
    },
  },
  {
    value: sealFonts.ja.kaisho,
    family: sealFonts.ja.kaisho,
    labels: {
      "zh-CN": "日文楷书体",
      "zh-TW": "日文楷書體",
      ja: "楷書・教科書体",
      ko: "일본어 해서체",
      en: "Kaisho (JP Brush)",
      de: "Kaisho (JP Kalligrafie)",
      fr: "Kaisho (Calligraphie JP)",
    },
  },
  {
    value: sealFonts.ja.maru,
    family: sealFonts.ja.maru,
    labels: {
      "zh-CN": "日文圆体（古印风）",
      "zh-TW": "日文圓體（古印風）",
      ja: "丸ゴシック・古印風",
      ko: "일본어 둥근고딕",
      en: "Maru Gothic (JP Rounded)",
      de: "Maru Gothic (JP Rund)",
      fr: "Maru Gothic (Arrondi JP)",
    },
  },
  {
    value: sealFonts.ko.serif,
    family: sealFonts.ko.serif,
    labels: {
      "zh-CN": "韩文明朝体",
      "zh-TW": "韓文明朝體",
      ja: "韓国語 明朝体",
      ko: "명조체",
      en: "Myeongjo (KR Serif)",
      de: "Myeongjo (KR Serif)",
      fr: "Myeongjo (KR Sérif)",
    },
  },
  {
    value: sealFonts.ko.sans,
    family: sealFonts.ko.sans,
    labels: {
      "zh-CN": "韩文黑体",
      "zh-TW": "韓文黑體",
      ja: "韓国語 ゴシック体",
      ko: "고딕체",
      en: "Gothic (KR Sans)",
      de: "Gothic (KR Sans)",
      fr: "Gothic (KR Sans)",
    },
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
      fr: "Arial (Sans sérif)",
    },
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
      fr: "Helvetica Neue",
    },
  },
  {
    value: 'Georgia, "Times New Roman", serif',
    family: 'Georgia, "Times New Roman", serif',
    labels: {
      "zh-CN": "Georgia (衬线体)",
      "zh-TW": "Georgia (襯線體)",
      ja: "Georgia (セリフ体)",
      ko: "Georgia (세리프)",
      en: "Georgia (Serif)",
      de: "Georgia (Serif)",
      fr: "Georgia (Sérif)",
    },
  },
];

const PREFERRED_FONT_ORDER: Record<LanguageCode, string[]> = {
  "zh-CN": ["SimSun", "SimHei", "KaiTi", "EBAS", "Arial"],
  "zh-TW": [sealFonts.zhTW.kai, sealFonts.zhTW.serif, sealFonts.zhTW.sans, "EBAS", "KaiTi", "Arial"],
  ja: [sealFonts.ja.serif, sealFonts.ja.kaisho, "EBAS", sealFonts.ja.maru, sealFonts.ja.sans, "Arial"],
  ko: [sealFonts.ko.serif, sealFonts.ko.sans, "EBAS", "Arial"],
  en: ["Arial", '"Helvetica Neue", Helvetica, Arial, sans-serif', 'Georgia, "Times New Roman", serif', "EBAS", "SimSun"],
  de: ["Arial", '"Helvetica Neue", Helvetica, Arial, sans-serif', 'Georgia, "Times New Roman", serif', "EBAS"],
  fr: ["Arial", '"Helvetica Neue", Helvetica, Arial, sans-serif', 'Georgia, "Times New Roman", serif', "EBAS"],
};

const JA_ALLOWED_FONTS = new Set<string>([
  sealFonts.ja.serif,
  sealFonts.ja.kaisho,
  sealFonts.ja.maru,
  sealFonts.ja.sans,
  "EBAS",
  "Arial",
  'Georgia, "Times New Roman", serif',
]);

export const FONT_OPTIONS: FontOption[] = FONT_DEFINITIONS.map((def) => ({
  value: def.value,
  label: def.labels["zh-CN"],
  family: def.family,
}));

export function getFontOptionsForLanguage(language: LanguageCode = "zh-CN"): FontOption[] {
  const preferred = PREFERRED_FONT_ORDER[language] ?? PREFERRED_FONT_ORDER["zh-CN"];
  const rank = new Map(preferred.map((val, idx) => [val, idx]));
  const filtered =
    language === "ja"
      ? FONT_DEFINITIONS.filter((def) => JA_ALLOWED_FONTS.has(def.value))
      : FONT_DEFINITIONS;
  return [...filtered]
    .sort((a, b) => (rank.get(a.value) ?? 99) - (rank.get(b.value) ?? 99))
    .map((def) => ({
      value: def.value,
      label: def.labels[language] ?? def.labels["zh-CN"],
      family: def.family,
    }));
}

/**
 * 获取字体显示名称
 * @param fontFamily 字体族名称
 * @returns 显示名称
 */
export function getFontDisplayName(fontFamily: string, language: LanguageCode = "zh-CN"): string {
  const def = FONT_DEFINITIONS.find((opt) => opt.value === fontFamily);
  return def ? (def.labels[language] ?? def.labels["zh-CN"]) : fontFamily;
}

export function resolveCanvasFontFamily(rawFamily: string): {
  cssFamily: string;
  usesSealScript: boolean;
} {
  const primary = rawFamily.split(",")[0]?.trim().replace(/^["']|["']$/g, "") ?? "";
  switch (primary) {
    case "SimSun":
      return {
        cssFamily: '"SimSun", "Songti SC", "STSong", "Noto Serif SC", serif',
        usesSealScript: false,
      };
    case "SimHei":
      return {
        cssFamily: '"SimHei", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif',
        usesSealScript: false,
      };
    case "KaiTi":
      return {
        cssFamily: '"KaiTi", "Kaiti SC", "STKaiti", serif',
        usesSealScript: false,
      };
    case "EBAS":
      return {
        cssFamily: '"EBAS", "STSong", serif',
        usesSealScript: true,
      };
    default:
      return {
        cssFamily: rawFamily || "sans-serif",
        usesSealScript: /\bEBAS\b/i.test(rawFamily),
      };
  }
}

/**
 * 获取默认字体族
 * @returns 默认字体族字符串
 */
export function getDefaultFontFamily(): string {
  return resolveCanvasFontFamily("SimSun").cssFamily;
}

interface LoadedCustomFontEntry {
  dedupeKey: string;
  option: FontOption;
  face: FontFace;
}

const MAX_LOADED_CUSTOM_FONTS = 10;
const loadedCustomFonts: LoadedCustomFontEntry[] = [];

function removeFontFace(face: FontFace): void {
  const fonts = document.fonts as FontFaceSet & { delete?: (font: FontFace) => boolean };
  if (typeof fonts.delete === "function") {
    try {
      fonts.delete(face);
    } catch {
      // Ignore deletion failures in restricted font environments
    }
  }
}

/**
 * 浏览器本地加载用户自定义字体文件（.ttf / .otf / .woff / .woff2），零上传。
 */
export async function loadLocalCustomFont(file: File): Promise<FontOption> {
  const baseName = file.name.replace(/\.[^.]+$/, "").trim() || "CustomFont";
  const normalizedName = file.name.trim().toLowerCase();
  const dedupeKey = `${normalizedName}:${file.size}`;
  const label = `${baseName} (Local)`;

  const existingIdx = loadedCustomFonts.findIndex((entry) => entry.dedupeKey === dedupeKey);
  if (existingIdx !== -1) {
    const [existing] = loadedCustomFonts.splice(existingIdx, 1);
    loadedCustomFonts.unshift(existing);
    return existing.option;
  }

  const safeFamily = `LocalFont_${baseName.replace(/[^a-zA-Z0-9_-]/g, "_")}_${Date.now().toString(36)}`;
  const buffer = await file.arrayBuffer();
  const face = new FontFace(safeFamily, buffer);
  await face.load();
  (document.fonts as FontFaceSet & { add(font: FontFace): void }).add(face);
  const option: FontOption = {
    value: `"${safeFamily}", serif`,
    label,
    family: `"${safeFamily}", serif`,
  };

  for (let i = loadedCustomFonts.length - 1; i >= 0; i--) {
    const entry = loadedCustomFonts[i];
    if (entry.dedupeKey === dedupeKey || entry.option.label === label) {
      loadedCustomFonts.splice(i, 1);
      removeFontFace(entry.face);
    }
  }

  loadedCustomFonts.unshift({ dedupeKey, option, face });
  while (loadedCustomFonts.length > MAX_LOADED_CUSTOM_FONTS) {
    const evicted = loadedCustomFonts.pop();
    if (evicted) removeFontFace(evicted.face);
  }
  return option;
}

export function getLoadedCustomFonts(): FontOption[] {
  return loadedCustomFonts.map((entry) => entry.option);
}
