#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Generate localized 1200x630 Open Graph / social preview images:
 * - public/og-image-ja.png
 * - public/og-image-ko.png
 */
const fs = require("fs");
const path = require("path");
const { createCanvas, loadImage } = require("canvas");

const ROOT = path.join(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT, "public");
const WIDTH = 1200;
const HEIGHT = 630;

function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitFontSize(ctx, text, fontFamily, weight, maxWidth, startSize, minSize = 18) {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 1;
  }
  return size;
}

const VARIANTS = [
  {
    outFile: "og-image.png",
    fontFamily: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    badge: "100% 浏览器本地运行 · 零上传",
    title: "Easy Seal",
    subtitle: "在线电子印章制作 & PDF 本地盖章",
    feature1: "公章 · 合同章 · 发票章 · 财务章 · 个人私章",
    feature2: "高清透明背景 PNG 导出 · 免费无水印 · 无需登录",
    cta: "seal.oncebench.com",
    mainSealPath: path.join(PUBLIC_DIR, "previews/zh-CN/0.png"),
    accentSealPath: path.join(PUBLIC_DIR, "previews/zh-CN/29.png"),
    accentSize: 132,
  },
  {
    outFile: "og-image-ja.png",
    fontFamily: '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif',
    badge: "100% ブラウザ完結・サーバー送信ゼロ",
    title: "Easy Seal",
    subtitle: "無料オンライン電子印鑑作成 & PDF押印",
    feature1: "認印・日付印・篆書角印・法人印・PDF割印",
    feature2: "高解像度透過PNG出力・登録不要・透かしなし",
    cta: "seal.oncebench.com/ja",
    mainSealPath: path.join(PUBLIC_DIR, "previews/ja/1004.png"),
    accentSealPath: path.join(PUBLIC_DIR, "previews/ja/1046.png"),
    accentSize: 124,
  },
  {
    outFile: "og-image-ko.png",
    fontFamily: '"Apple SD Gothic Neo", "AppleGothic", "Malgun Gothic", sans-serif',
    badge: "100% 브라우저 로컬 실행 · 서버 업로드 0%",
    title: "Easy Seal",
    subtitle: "무료 온라인 전자도장 제작 & PDF 날인",
    feature1: "법인인감 · 사용인감 · 성명도장 · 사업자명판 · PDF 간인",
    feature2: "고해상도 투명 PNG 저장 · 가입 불필요 · 워터마크 없음",
    cta: "seal.oncebench.com/ko",
    mainSealPath: path.join(PUBLIC_DIR, "previews/ko/2007.png"),
    accentSealPath: path.join(PUBLIC_DIR, "previews/ko/2008.png"),
    accentSize: 138,
  },
  {
    outFile: "og-image-en.png",
    fontFamily: '"Helvetica Neue", Arial, sans-serif',
    badge: "100% Browser-Local · 1:1 Inch/mm Scale · Zero Uploads",
    title: "Easy Seal",
    subtitle: "Dynamic PDF Stamp Maker & Local PDF Stamper",
    feature1: "Dynamic Approval · AEC Review (3\"×2\") · AP Coding · Corporate Seals",
    feature2: "1:1 Physical Scale · Multiply Ink Blend · Free & No Watermark",
    cta: "seal.oncebench.com/en",
    mainSealPath: path.join(PUBLIC_DIR, "previews/en/4001.png"),
    accentSealPath: path.join(PUBLIC_DIR, "previews/en/4000.png"),
    accentSize: 132,
  },
  {
    outFile: "og-image-de.png",
    fontFamily: '"Helvetica Neue", Arial, sans-serif',
    badge: "100 % lokal im Browser · DSGVO-konform · Kein Upload",
    title: "Easy Seal",
    subtitle: "Digitaler Stempel-Generator & PDF lokal stempeln",
    feature1: "Kontierungsstempel · Eingangsstempel · Firmenstempel (DE/AT/CH)",
    feature2: "1:1 Trodat-Maßstab · Multiplizieren-Effekt · Kostenlos",
    cta: "seal.oncebench.com/de",
    mainSealPath: path.join(PUBLIC_DIR, "previews/de/5000.png"),
    accentSealPath: path.join(PUBLIC_DIR, "previews/de/5002.png"),
    accentSize: 132,
  },
  {
    outFile: "og-image-fr.png",
    fontFamily: '"Helvetica Neue", Arial, sans-serif',
    badge: "100 % local dans le navigateur · Zéro upload · RGPD",
    title: "Easy Seal",
    subtitle: "Tampon Numérique Entreprise & Tamponner PDF",
    feature1: "Cachet Commercial (APE 2027) · Belgique BCE · Bon pour Accord",
    feature2: "Format réel Trodat 1:1 · Fusion Produit · Sans filigrane",
    cta: "seal.oncebench.com/fr",
    mainSealPath: path.join(PUBLIC_DIR, "previews/fr/6000.png"),
    accentSealPath: path.join(PUBLIC_DIR, "previews/fr/6005.png"),
    accentSize: 132,
  },
  {
    outFile: "og-image-zh-tw.png",
    fontFamily: '"PingFang TC", "Hiragino Sans CNS", "Microsoft JhengHei", sans-serif',
    badge: "100% 瀏覽器本機運算 · 檔案不上傳伺服器",
    title: "Easy Seal",
    subtitle: "免費線上電子印章產生器 & PDF 本機蓋章",
    feature1: "公司章 · 合約章 · 統一發票章 · 個人私章 · PDF 騎縫章",
    feature2: "高解析透明 PNG 匯出 · 免註冊 · 無浮水印",
    cta: "seal.oncebench.com/zh-tw",
    mainSealPath: path.join(PUBLIC_DIR, "previews/zh-TW/3000.png"),
    accentSealPath: path.join(PUBLIC_DIR, "previews/zh-TW/3004.png"),
    accentSize: 132,
  },
];

async function renderVariant(spec) {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext("2d");

  // Background gradient matching og-image.png
  const bg = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  bg.addColorStop(0, "#fffafa");
  bg.addColorStop(0.55, "#fff6f6");
  bg.addColorStop(1, "#fff1f2");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Subtle decorative soft radial glow on the right
  const glow = ctx.createRadialGradient(935, 315, 60, 935, 315, 340);
  glow.addColorStop(0, "rgba(212, 28, 36, 0.08)");
  glow.addColorStop(1, "rgba(212, 28, 36, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(580, 0, 620, HEIGHT);

  const leftX = 84;
  const maxTextWidth = 585;

  // Top badge pill
  const badgeFontSize = fitFontSize(ctx, spec.badge, spec.fontFamily, "bold", maxTextWidth - 40, 20, 15);
  ctx.font = `bold ${badgeFontSize}px ${spec.fontFamily}`;
  const badgeTextW = ctx.measureText(spec.badge).width;
  const badgeW = badgeTextW + 44;
  const badgeH = 44;
  const badgeY = 92;

  ctx.fillStyle = "#fde8e8";
  drawRoundedRect(ctx, leftX, badgeY, badgeW, badgeH, 22);
  ctx.fill();

  ctx.fillStyle = "#b91c1c";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(spec.badge, leftX + 22, badgeY + badgeH / 2 + 1);

  // Brand title
  ctx.fillStyle = "#111827";
  ctx.font = `bold 72px "Helvetica Neue", Arial, ${spec.fontFamily}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(spec.title, leftX, 224);

  // Crimson subtitle
  const subSize = fitFontSize(ctx, spec.subtitle, spec.fontFamily, "bold", maxTextWidth, 34, 24);
  ctx.fillStyle = "#c52d2c";
  ctx.font = `bold ${subSize}px ${spec.fontFamily}`;
  ctx.fillText(spec.subtitle, leftX, 284);

  // Two slate feature lines
  const f1Size = fitFontSize(ctx, spec.feature1, spec.fontFamily, "normal", maxTextWidth, 23, 17);
  ctx.fillStyle = "#4b5563";
  ctx.font = `${f1Size}px ${spec.fontFamily}`;
  ctx.fillText(spec.feature1, leftX, 344);

  const f2Size = fitFontSize(ctx, spec.feature2, spec.fontFamily, "normal", maxTextWidth, 23, 17);
  ctx.font = `${f2Size}px ${spec.fontFamily}`;
  ctx.fillText(spec.feature2, leftX, 386);

  // Crimson CTA pill
  const ctaY = 452;
  const ctaH = 62;
  ctx.font = `bold 27px "Helvetica Neue", Arial, sans-serif`;
  const ctaTextW = ctx.measureText(spec.cta).width;
  const ctaW = Math.max(320, ctaTextW + 76);

  ctx.save();
  ctx.shadowColor = "rgba(197, 45, 44, 0.24)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = "#d41c24";
  drawRoundedRect(ctx, leftX, ctaY, ctaW, ctaH, 14);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#ffffff";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillText(spec.cta, leftX + ctaW / 2, ctaY + ctaH / 2 + 1);

  // Right seal showcase: soft concentric halo + localized seal previews
  const cx = 932;
  const cy = 315;

  // Outer halo ring
  ctx.beginPath();
  ctx.arc(cx, cy, 228, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(212, 28, 36, 0.12)";
  ctx.lineWidth = 22;
  ctx.stroke();

  // Inner white medallion
  ctx.save();
  ctx.shadowColor = "rgba(17, 24, 39, 0.08)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 206, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();

  // Main seal image
  const mainSeal = await loadImage(spec.mainSealPath);
  const mainSize = 290;
  ctx.drawImage(mainSeal, cx - mainSize / 2, cy - mainSize / 2, mainSize, mainSize);

  // Accent seal badge bottom-right
  const accentSeal = await loadImage(spec.accentSealPath);
  const badgeBoxSize = spec.accentSize + 24;
  const ax = cx + 106;
  const ay = cy + 92;

  ctx.save();
  ctx.shadowColor = "rgba(17, 24, 39, 0.14)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = "#ffffff";
  drawRoundedRect(ctx, ax, ay, badgeBoxSize, badgeBoxSize, 18);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = "#f9d6d6";
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, ax, ay, badgeBoxSize, badgeBoxSize, 18);
  ctx.stroke();

  ctx.drawImage(accentSeal, ax + 12, ay + 12, spec.accentSize, spec.accentSize);

  const outPath = path.join(PUBLIC_DIR, spec.outFile);
  fs.writeFileSync(outPath, canvas.toBuffer("image/png"));
  console.log(`Generated ${outPath}`);
}

async function main() {
  for (const variant of VARIANTS) {
    await renderVariant(variant);
  }
}

main().catch((err) => {
  console.error("Failed to generate localized OG images:", err);
  process.exit(1);
});
