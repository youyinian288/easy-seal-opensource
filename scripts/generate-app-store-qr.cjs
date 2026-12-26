#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS build script */
const fs = require("node:fs");
const path = require("node:path");
const QRCode = require("qrcode");

const ROOT = path.join(__dirname, "..");
const OUTPUT_PATH = path.join(ROOT, "public", "app-store-qr.svg");
const IOS_APP_ID = "1539241240";
const IOS_APP_STORE_URL = `https://apps.apple.com/app/id${IOS_APP_ID}`;
const IOS_APP_STORE_CAMPAIGN_BASE_URL = `https://apps.apple.com/app/apple-store/id${IOS_APP_ID}`;
const DEFAULT_PROVIDER_TOKEN = "120630614";
const QR_CAMPAIGN = "web_export_qr";
const ENV_KEY = "NEXT_PUBLIC_IOS_APP_STORE_PT";

function readEnvKeyFromFile(filePath, key) {
  if (!fs.existsSync(filePath)) return "";
  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const k = trimmed.slice(0, eqIndex).trim();
    if (k !== key) continue;
    let val = trimmed.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    return val.trim();
  }
  return "";
}

function resolveProviderToken(overridePt) {
  if (overridePt !== undefined) return String(overridePt).trim();
  const fromProcess = process.env[ENV_KEY]?.trim();
  if (fromProcess) return fromProcess;
  const envFiles = [
    path.join(ROOT, ".env.production.local"),
    path.join(ROOT, ".env.local"),
    path.join(ROOT, ".env.production"),
    path.join(ROOT, ".env"),
  ];
  for (const file of envFiles) {
    const val = readEnvKeyFromFile(file, ENV_KEY);
    if (val) return val;
  }
  return DEFAULT_PROVIDER_TOKEN;
}

function buildQrTargetUrl(overridePt) {
  const pt = resolveProviderToken(overridePt);
  if (!pt) return IOS_APP_STORE_URL;
  const params = new URLSearchParams({
    pt,
    ct: QR_CAMPAIGN,
    mt: "8",
  });
  return `${IOS_APP_STORE_CAMPAIGN_BASE_URL}?${params.toString()}`;
}

async function generateAppStoreQr(overridePt) {
  const targetUrl = buildQrTargetUrl(overridePt);
  const svg = (
    await QRCode.toString(targetUrl, {
      type: "svg",
      margin: 1,
      color: { dark: "#111111", light: "#ffffff" },
    })
  ).trim();

  const existing = fs.existsSync(OUTPUT_PATH)
    ? fs.readFileSync(OUTPUT_PATH, "utf8").trim()
    : null;
  const changed = existing !== svg;
  if (changed) {
    fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
    fs.writeFileSync(OUTPUT_PATH, svg, "utf8");
  }
  return { targetUrl, changed, bytes: Buffer.byteLength(svg, "utf8") };
}

if (require.main === module) {
  generateAppStoreQr()
    .then(({ targetUrl, changed, bytes }) => {
      const action = changed ? "Updated" : "Up to date";
      console.log(`[generate-app-store-qr] ${action} public/app-store-qr.svg (${bytes} B) -> ${targetUrl}`);
    })
    .catch((err) => {
      console.error("[generate-app-store-qr] Failed:", err);
      process.exit(1);
    });
}

module.exports = {
  OUTPUT_PATH,
  QR_CAMPAIGN,
  buildQrTargetUrl,
  generateAppStoreQr,
};
