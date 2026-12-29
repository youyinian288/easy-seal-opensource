#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");
const EXT_SRC = path.join(ROOT, "packages", "browser-extension");
const ICON_SRC = path.resolve(ROOT, "..", "easy-seal", "public", "icon-512.png");
const ICONS_DIR = path.join(EXT_SRC, "icons");
const OUT_DIR = path.resolve(ROOT, "..", "promo", "extensions");

fs.mkdirSync(ICONS_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

if (!fs.existsSync(ICON_SRC)) {
  throw new Error(`Missing source icon: ${ICON_SRC}`);
}

for (const size of [16, 32, 48, 128]) {
  const dst = path.join(ICONS_DIR, `icon-${size}.png`);
  execFileSync("sips", ["-z", String(size), String(size), ICON_SRC, "--out", dst], {
    stdio: "pipe",
  });
}

function packTarget(target, manifestName, zipName) {
  const stage = path.join(OUT_DIR, `_stage_${target}`);
  fs.rmSync(stage, { recursive: true, force: true });
  fs.mkdirSync(path.join(stage, "icons"), { recursive: true });

  fs.copyFileSync(path.join(EXT_SRC, manifestName), path.join(stage, "manifest.json"));
  for (const file of ["popup.html", "popup.css", "popup.js"]) {
    fs.copyFileSync(path.join(EXT_SRC, file), path.join(stage, file));
  }
  for (const size of [16, 32, 48, 128]) {
    fs.copyFileSync(
      path.join(ICONS_DIR, `icon-${size}.png`),
      path.join(stage, "icons", `icon-${size}.png`),
    );
  }

  const zipPath = path.join(OUT_DIR, zipName);
  fs.rmSync(zipPath, { force: true });
  execFileSync("zip", ["-rq", zipPath, "."], { cwd: stage, stdio: "pipe" });
  fs.rmSync(stage, { recursive: true, force: true });

  const kb = (fs.statSync(zipPath).size / 1024).toFixed(1);
  console.log(`[build-extension] Built ${zipPath} (${kb} KiB)`);
}

packTarget("edge", "manifest.edge.json", "easy-seal-edge-mv3.zip");
packTarget("firefox", "manifest.firefox.json", "easy-seal-firefox-mv3.zip");
