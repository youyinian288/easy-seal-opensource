/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");

require("tsx/cjs");

const ROOT = process.cwd();
const origResolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) {
    const base = path.join(ROOT, "src", request.slice(2));
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }
  return origResolveFilename.call(this, request, parent, isMain, options);
};

const {
  SEAL_EDITOR_PATHS,
  TEMPLATES_INDEX_PATHS,
  aboutPathForLocale,
  aiPathForLocale,
  homePathForLocale,
  pdfPathForLocale,
  privacyPathForLocale,
  resolveLanguageTargetPath,
  stampRemoverPathForLocale,
  termsPathForLocale,
} = require("../src/lib/locale-paths.ts");

const LOCALES = ["zh-CN", "zh-TW", "ja", "ko", "en", "de", "fr"];

function routeToAppPageFiles(routePath) {
  const clean = routePath.split("?")[0].replace(/^\/+|\/+$/g, "");
  if (!clean) {
    return fs.existsSync(path.join(ROOT, "src/app/page.tsx"));
  }
  const candidates = [
    path.join(ROOT, "src/app", clean, "page.tsx"),
    path.join(ROOT, "src/app/(main)", clean, "page.tsx"),
    path.join(ROOT, "src/app/(editor)", clean, "page.tsx"),
    path.join(ROOT, "src/app/(localized-tools)", clean, "page.tsx"),
  ];
  return candidates.some((file) => fs.existsSync(file));
}

// 1. Core routes across all 7 locales resolve to real App Router pages
for (const locale of LOCALES) {
  assert.ok(routeToAppPageFiles(homePathForLocale(locale)), `${locale}: missing home page`);
  assert.ok(routeToAppPageFiles(SEAL_EDITOR_PATHS[locale]), `${locale}: missing seal-editor page`);
  assert.ok(routeToAppPageFiles(pdfPathForLocale(locale)), `${locale}: missing pdf page`);
  assert.ok(routeToAppPageFiles(TEMPLATES_INDEX_PATHS[locale]), `${locale}: missing templates index`);
  assert.ok(routeToAppPageFiles(aboutPathForLocale(locale)), `${locale}: missing about page`);
  assert.ok(routeToAppPageFiles(privacyPathForLocale(locale)), `${locale}: missing privacy page`);
  assert.ok(routeToAppPageFiles(termsPathForLocale(locale)), `${locale}: missing terms page`);
  assert.ok(routeToAppPageFiles(aiPathForLocale(locale)), `${locale}: missing ai page`);
  assert.ok(routeToAppPageFiles(stampRemoverPathForLocale(locale)), `${locale}: missing stamp-remover page`);
}

for (const shared of ["/seals", "/settings", "/pdf-signer"]) {
  assert.ok(routeToAppPageFiles(shared), `missing shared route ${shared}`);
}

// 2. Language switching preserves query params on editor routes
assert.equal(
  resolveLanguageTargetPath("/seal-editor", "zh-CN", "en", "?id=new&returnTo=%2Fseals"),
  "/en/seal-editor?id=new&returnTo=%2Fseals%3Flang%3Den",
);

console.log("Core navigation unit tests passed.");
