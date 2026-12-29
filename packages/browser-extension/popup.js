const I18N = {
  en: {
    prefix: "/en",
    subtitle: "100% Browser-Local · Zero Uploads",
    calcTitle: "1:1 Stamp Size & DPI Calculator",
    widthLabel: "Width (mm)",
    heightLabel: "Height (mm)",
    editorLabel: "Open Stamp Studio (PNG / SVG / DXF)",
    pdfLabel: "Local PDF Stamper & Flatten Tool",
    cutoutLabel: "Logo & Paper Stamp Background Remover",
    templatesLabel: "Browse Regional Stamp Templates",
    presets: [
      { label: 'AEC 3"×2"', w: 76.2, h: 50.8 },
      { label: "Company 42mm", w: 42, h: 42 },
      { label: "LLC 41mm", w: 41.3, h: 41.3 },
      { label: "Date 30mm", w: 30, h: 30 },
      { label: "HK Chop 64×24", w: 64, h: 24 },
    ],
  },
  "zh-CN": {
    prefix: "",
    subtitle: "100% 浏览器本地处理 · 零上传",
    calcTitle: "公章 1:1 实寸与 300 DPI 像素换算",
    widthLabel: "宽度 (mm)",
    heightLabel: "高度 (mm)",
    editorLabel: "打开电子印章生成器（透明 PNG / DXF）",
    pdfLabel: "PDF 本地盖章与多页骑缝章",
    cutoutLabel: "实体红章拍照抠图去底色",
    templatesLabel: "浏览公章 / 合同章 / 发票章模板",
    presets: [
      { label: "公章 40mm", w: 40, h: 40 },
      { label: "国企章 42mm", w: 42, h: 42 },
      { label: "发票章 40×30", w: 40, h: 30 },
      { label: "财务章 25mm", w: 25, h: 25 },
      { label: "私章 20mm", w: 20, h: 20 },
    ],
  },
  "zh-TW": {
    prefix: "/zh-tw",
    subtitle: "100% 瀏覽器本機運算 · 絕不上傳",
    calcTitle: "公司大小章 1:1 實體尺寸與像素換算",
    widthLabel: "寬度 (mm)",
    heightLabel: "高度 (mm)",
    editorLabel: "開啟電子印章產生器（透明 PNG）",
    pdfLabel: "PDF 電子檔本機蓋章與騎縫章",
    cutoutLabel: "實體印章拍照自動去背",
    templatesLabel: "瀏覽台灣大小章與香港公司章範本",
    presets: [
      { label: "8分大章 24mm", w: 24, h: 24 },
      { label: "9分大章 27mm", w: 27, h: 27 },
      { label: "1吋大章 30mm", w: 30, h: 30 },
      { label: "5分小章 15mm", w: 15, h: 15 },
      { label: "發票章 40×35", w: 40, h: 35 },
    ],
  },
  ja: {
    prefix: "/ja",
    subtitle: "100% ブラウザ完結 · サーバー送信ゼロ",
    calcTitle: "電子印鑑 1:1 実寸＆300 DPI 換算",
    widthLabel: "幅 (mm)",
    heightLabel: "高さ (mm)",
    editorLabel: "無料電子印鑑エディターを開く",
    pdfLabel: "PDF ローカル押印・割印・フラット化",
    cutoutLabel: "実物ハンコ写真の背景透過ツール",
    templatesLabel: "認印・角印・令和日付印テンプレート",
    presets: [
      { label: "認印 12mm", w: 12, h: 12 },
      { label: "会社角印 21mm", w: 21, h: 21 },
      { label: "大角印 24mm", w: 24, h: 24 },
      { label: "日付印 30mm", w: 30, h: 30 },
      { label: "訂正印 6mm", w: 6, h: 6 },
    ],
  },
};

const ORIGIN = "https://seal.oncebench.com";
const localeSelect = document.getElementById("localeSelect");
const widthInput = document.getElementById("widthMm");
const heightInput = document.getElementById("heightMm");
const presetsBox = document.getElementById("presets");

function detectDefaultLocale() {
  const saved = localStorage.getItem("easy_seal_ext_locale");
  if (saved && I18N[saved]) return saved;
  const nav = (navigator.language || "en").toLowerCase();
  if (nav.startsWith("ja")) return "ja";
  if (nav.startsWith("zh-tw") || nav.startsWith("zh-hk") || nav.startsWith("zh-hant")) return "zh-TW";
  if (nav.startsWith("zh")) return "zh-CN";
  return "en";
}

function updateMetrics() {
  const w = Math.max(1, Math.min(300, Number(widthInput.value) || 40));
  const h = Math.max(1, Math.min(300, Number(heightInput.value) || 40));
  const px300W = Math.round((w / 25.4) * 300);
  const px300H = Math.round((h / 25.4) * 300);
  const px600W = Math.round((w / 25.4) * 600);
  const px600H = Math.round((h / 25.4) * 600);
  const ptW = ((w * 72) / 25.4).toFixed(1);
  const ptH = ((h * 72) / 25.4).toFixed(1);
  const inW = (w / 25.4).toFixed(2);
  const inH = (h / 25.4).toFixed(2);

  document.getElementById("out300").textContent = `${px300W} × ${px300H} px`;
  document.getElementById("out600").textContent = `${px600W} × ${px600H} px`;
  document.getElementById("outPt").textContent = `${ptW} × ${ptH} pt`;
  document.getElementById("outIn").textContent = `${inW}" × ${inH}"`;
}

function applyLocale(locale) {
  const cfg = I18N[locale] || I18N.en;
  localStorage.setItem("easy_seal_ext_locale", locale);
  localeSelect.value = locale;

  document.getElementById("subtitle").textContent = cfg.subtitle;
  document.getElementById("calcTitle").textContent = cfg.calcTitle;
  document.getElementById("widthLabel").textContent = cfg.widthLabel;
  document.getElementById("heightLabel").textContent = cfg.heightLabel;
  document.getElementById("editorLabel").textContent = cfg.editorLabel;
  document.getElementById("pdfLabel").textContent = cfg.pdfLabel;
  document.getElementById("cutoutLabel").textContent = cfg.cutoutLabel;
  document.getElementById("templatesLabel").textContent = cfg.templatesLabel;

  const p = cfg.prefix;
  document.getElementById("linkEditor").href = `${ORIGIN}${p}/seal-editor`;
  document.getElementById("linkPdf").href = `${ORIGIN}${p}/pdf`;
  document.getElementById("linkCutout").href = `${ORIGIN}${p}/stamp-background-remover`;
  document.getElementById("linkTemplates").href = `${ORIGIN}${p}/templates`;
  document.getElementById("linkHome").href = `${ORIGIN}${p || "/"}`;

  presetsBox.innerHTML = "";
  cfg.presets.forEach((preset, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = idx === 0 ? "preset-btn active" : "preset-btn";
    btn.textContent = preset.label;
    btn.addEventListener("click", () => {
      presetsBox.querySelectorAll(".preset-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      widthInput.value = String(preset.w);
      heightInput.value = String(preset.h);
      updateMetrics();
    });
    presetsBox.appendChild(btn);
  });

  if (cfg.presets[0]) {
    widthInput.value = String(cfg.presets[0].w);
    heightInput.value = String(cfg.presets[0].h);
  }
  updateMetrics();
}

localeSelect.addEventListener("change", () => applyLocale(localeSelect.value));
widthInput.addEventListener("input", updateMetrics);
heightInput.addEventListener("input", updateMetrics);

applyLocale(detectDefaultLocale());
