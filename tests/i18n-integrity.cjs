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

const { getAllTemplates } = require("../src/lib/seal-templates.ts");

const LOCALES = ["zh-CN", "zh-TW", "en", "ja", "ko", "de", "fr"];

function flattenObject(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      flattenObject(v, key, out);
    } else if (typeof v === "string") {
      out[key] = v;
    }
  }
  return out;
}

const localeFlatMaps = {};
for (const locale of LOCALES) {
  const jsonPath = path.join(ROOT, "src/locales", locale, "common.json");
  const common = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  localeFlatMaps[locale] = flattenObject(common);

  // 1. Required error & batch keys
  for (const key of ["pdfNotFound", "invalidPdfFile", "storageQuotaExceeded"]) {
    assert.ok(
      typeof common.errors?.[key] === "string" && common.errors[key].trim().length > 0,
      `${locale}: missing errors.${key}`,
    );
  }
  assert.ok(
    typeof common.batch?.failedFiles === "string" && common.batch.failedFiles.trim().length > 0,
    `${locale}: missing batch.failedFiles`,
  );

  // 2. Every defined template.nameKey in getAllTemplates(locale) must exist in templates.*
  const templates = getAllTemplates(locale);
  assert.ok(templates.length > 0, `${locale}: expected non-empty templates`);
  for (const tpl of templates) {
    assert.ok(
      typeof tpl.name === "string" && tpl.name.trim().length > 0,
      `${locale}: template #${tpl.id} missing name`,
    );
    if (tpl.nameKey) {
      assert.ok(
        typeof common.templates?.[tpl.nameKey] === "string" && common.templates[tpl.nameKey].trim().length > 0,
        `${locale}: missing common.templates.${tpl.nameKey}`,
      );
    }
  }
}

// 3. Key parity across zh-CN / en and key regressions
assert.ok(
  !fs.readFileSync(path.join(ROOT, "src/locales/zh-TW/common.json"), "utf8").includes("電子公章大師"),
  "zh-TW/common.json must use '印章製作' instead of mainland '電子公章大師'",
);
assert.ok(
  !localeFlatMaps.fr["editorExtra.defaultApprover"]?.includes("{{"),
  "fr: editorExtra.defaultApprover must not contain double-brace placeholder",
);

// 4. Sitemap outputs valid core URLs
const sitemapFn = require("../src/app/sitemap.ts").default;
const entries = sitemapFn();
assert.ok(entries.length >= 30, "sitemap() emits core localized routes");
assert.ok(entries.every((e) => typeof e.url === "string" && e.url.startsWith("https://")));

console.log("Web i18n integrity tests passed.");
