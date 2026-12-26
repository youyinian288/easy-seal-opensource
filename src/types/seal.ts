export type SealShape = "imported" | "circle" | "oval" | "square" | "rectangle" | "triangle" | "custom";

export interface SealTableRow {
  label: string;
  value: string;
  /** Optional mutually exclusive radio choices (zero-code alternative to Acrobat/Bluebeam JS). */
  options?: string[];
}

export interface TextConfig {
  fontFamily: string;
  fontSize: number;
  layout?: "line" | "upperArc" | "lowerArc" | "grid" | "vertical" | "column";
  offsetX?: number;
  inset?: number;
  spacing?: number;
  offsetY: number;
  wordSpacing?: number;
  lineSpacing?: number;
  color?: string;
  bold?: boolean;
  align?: "center" | "left";
}

export interface SealConfig {
  width: number;
  height: number;
  color: string;
  borderColor: string;
  borderWidth: number;
  mainText: string;
  mainTextConfig: TextConfig;
  subText: string;
  subTextConfig: TextConfig;
  code?: string;
  codeConfig?: TextConfig;
  date?: string;
  dateConfig?: TextConfig;
  /** Optional curved text placed along the inner ring (e.g., bilingual Chinese/English company seals). */
  innerRingText?: string;
  innerRingTextConfig?: TextConfig;
  centerIcon?: "star" | "none" | "custom" | "crown" | "shieldCheck" | "globe" | "gear" | "scale";
  centerIconSize: number;
  iconOffsetX?: number;
  iconOffsetY?: number;
  inverted?: boolean;
  dividers?: boolean;
  innerRing?: boolean;
  dateBand?: boolean;
  carvingStyle?: "yang" | "yin";
  frameStyle?: "single" | "outerBorder" | "grid";
  /** Hand-carved irregular stone silhouette border (Guofeng leisure/art seals). */
  organicFrame?: boolean;
  /** Decorative Guofeng art motif carved onto square/rectangle seals. */
  artMotif?: "none" | "bamboo" | "plum" | "cloud" | "wave";
  distressed?: boolean;
  distressedIntensity?: number;
  /** Independent distressed wear channel (0-100): dry-ink pinholes and perimeter edge chips. */
  distressedWear?: number;
  /** Independent distressed scratch channel (0-100): crisp diagonal/linear surface scratches. */
  distressedScratch?: number;
  /** Independent distressed smudge channel (0-100): soft mottled ink-pad blotches. */
  distressedSmudge?: number;
  inkBleed?: boolean;
  tiltAngle?: number;
  /** Render hollow ink-outline glyphs instead of solid fill. */
  outlineText?: boolean;
  tableRows?: SealTableRow[];
  /** Optional footer disclaimer rendered below table rows (e.g., AEC submittal review disclaimer). */
  disclaimerText?: string;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
  lockPhysicalSize?: boolean;
  dynamicDateFormat?:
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
  autoTodayDate?: boolean;
  autoUpdateDateOnStamp?: boolean;
  /** Pinned locale for month abbreviations (e.g. "en" for "DEC 15 2026") so switching site language does not alter stamp dates. */
  dateLocale?: string;
  /** Optional day offset applied to stamped date (e.g., +7 for "Obsolete after 7 days"). */
  dateOffsetDays?: number;
  regionVariant?: "DE" | "AT" | "CH" | "US" | "UK" | "AU" | "FR" | "BE" | "QC" | "TW" | "HK" | "JP" | "KR";
  doubleOuterRing?: boolean;
  /** Outer circle border style: standard solid, milled US PE serrated, scalloped wavy, serrated badge band, star ring, octagon, hexagon, diamond, or shield. */
  outerRingStyle?:
    | "solid"
    | "serrated"
    | "scalloped"
    | "serratedBand"
    | "starRing"
    | "octagon"
    | "hexagon"
    | "diamond"
    | "shield";
  /** Optional cross-center banner cutting across a circular seal (horizontal or tilted). */
  bannerStyle?: "none" | "horizontal" | "tilted";
  /** Visual variant for cross-center banner: double-line hollow, solid reverse-knockout, or borderless cutout. */
  bannerVariant?: "doubleLine" | "solidFill" | "borderless";
  /** Free angle in degrees (-35..35) for cross-center banner. */
  bannerAngle?: number;
  /** Number of teeth/lobes/stars around a decorative outer border. */
  outerRingTeeth?: number;
  /** Custom inner-ring radius ratio relative to half the smaller side (default 0.56). */
  innerRingRatio?: number;
  /** Inner circle border style: single line or thin double ring. */
  innerRingStyle?: "solid" | "double";
  /** Decorative separators placed at 9 o'clock and 3 o'clock inside the outer text band. */
  ringSeparators?: "none" | "stars" | "dots";
  signatureLine?: boolean;
  leftLogo?: string;
  leftLogoWidthRatio?: number;
  leftLogoTint?: boolean;
  serialPrefix?: string;
  serialNumber?: number;
  serialDigits?: number;
  serialMode?: "numeric" | "alpha";
  autoIncrementSerial?: boolean;
  importedImage?: string; // locally imported seal image
  customIcon?: string; // base64 image data
  /** When true, knock out light background and tint uploaded center logo in seal ink color. */
  customIconTint?: boolean;
  /** White-background knockout luminance threshold (0.48..0.96, default 0.85) for uploaded center logo. */
  customIconThreshold?: number;
  /** Clip uploaded center logo into a circle. */
  customIconCircularCrop?: boolean;
  texture?: "none" | "grain" | "noise";
  widthAspectHeight?: number; // 宽高比，用于椭圆、矩形等
}

export interface IosSealConfig {
  shape: string;
  jsonValue: string;
}

export interface SealTemplate {
  id?: number;
  syncId?: string;
  cloudSynced?: boolean;
  cloudAccountId?: string;
  name: string;
  nameKey?: string;
  group?: string;
  type: SealShape;
  config: SealConfig;
  iosConfig?: IosSealConfig;
  previewUrl?: string; // 缓存缩略图 DataURL / Blob
  createdAt: string;
  updatedAt: string;
}
