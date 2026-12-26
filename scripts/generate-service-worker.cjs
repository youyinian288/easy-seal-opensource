/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS build script */
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const out = path.join(__dirname, "..", "out");
const workerSource = fs.readFileSync(path.join(__dirname, "service-worker.js"), "utf8");

function filesIn(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? filesIn(file) : [file];
  });
}

function shortDigest(buffer) {
  return createHash("sha256").update(buffer).digest("hex").slice(0, 16);
}

const STATIC_ASSET_RE = /\/_next\/static\/[^"'\s<>\\)]+(?:\([^"'\s<>\\)]+\)[^"'\s<>\\)]*)*/g;
const SKIPPED_STATIC_CHUNK_RE = /^_next\/static\/chunks\/(?:polyfills|framework|main)-[^/]+\.js$/;

function extractReferencedStaticFiles(text) {
  const found = new Set();
  const matches = text.match(STATIC_ASSET_RE) ?? [];
  for (const raw of matches) {
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      // Keep raw path if percent-decoding fails.
    }
    const rel = decoded.replace(/^\/+/, "");
    if (rel && !SKIPPED_STATIC_CHUNK_RE.test(rel) && fs.existsSync(path.join(out, rel))) {
      found.add(rel);
    }
  }
  return found;
}

const coreRoutes = ["/seals", "/pdf-signer"];
const localeRoutes = {
  "zh-CN": ["/", "/seal-editor", "/pdf"],
  "zh-TW": ["/zh-tw", "/zh-tw/seal-editor", "/zh-tw/pdf"],
  ja: ["/ja", "/ja/seal-editor", "/ja/pdf"],
  ko: ["/ko", "/ko/seal-editor", "/ko/pdf"],
  en: ["/en", "/en/seal-editor", "/en/pdf"],
  de: ["/de", "/de/seal-editor", "/de/pdf"],
  fr: ["/fr", "/fr/seal-editor", "/fr/pdf"],
};

// Map URL -> relative file in out/ for hashing and validation.
const allEntries = new Map();
const corePathSet = new Set();
const localePathSets = Object.fromEntries(
  Object.keys(localeRoutes).map((locale) => [locale, new Set()]),
);

function registerRoute(route, targetSet) {
  const stem = route === "/" ? "index" : route.slice(1);
  const htmlRel = `${stem}.html`;
  const rscRel = `${stem}.txt`;
  const htmlAbs = path.join(out, htmlRel);
  if (!fs.existsSync(htmlAbs)) {
    throw new Error(`Missing offline page: ${route}`);
  }
  allEntries.set(route, htmlRel);
  targetSet.add(route);

  const htmlContent = fs.readFileSync(htmlAbs, "utf8");
  for (const staticRel of extractReferencedStaticFiles(htmlContent)) {
    const url = `/${staticRel}`;
    allEntries.set(url, staticRel);
    targetSet.add(url);
  }

  const rscAbs = path.join(out, rscRel);
  if (fs.existsSync(rscAbs)) {
    const rscUrl = `/${stem}.txt`;
    allEntries.set(rscUrl, rscRel);
    targetSet.add(rscUrl);
    const rscContent = fs.readFileSync(rscAbs, "utf8");
    for (const staticRel of extractReferencedStaticFiles(rscContent)) {
      const url = `/${staticRel}`;
      allEntries.set(url, staticRel);
      targetSet.add(url);
    }
  }
}

for (const route of coreRoutes) {
  registerRoute(route, corePathSet);
}

for (const [locale, routes] of Object.entries(localeRoutes)) {
  for (const route of routes) {
    registerRoute(route, localePathSets[locale]);
  }
}

// Include small shared/dynamic chunks and CSS, while skipping route-specific
// app/* and pages/* chunks for non-offline pages, legacy noModule polyfills,
// unused Pages Router runtime chunks, large (>150KB) or PDF-stack chunks
// (cached on demand / via WARM_PDF), and per-locale dictionary chunks.
const LOCALE_CHUNK_RE = /^_next\/static\/chunks\/locale-dict-(zh-CN|zh-TW|ja|ko|en|de|fr)[.-][^/]+\.js$/;
const LARGE_CHUNK_BYTES = 150 * 1024;
const PDF_CHUNK_NAME_RE = /(?:pdfjs|pdf-lib|pdf\.worker)/i;
const sharedStaticFiles = [];
const pdfPathSet = new Set();
for (const file of filesIn(path.join(out, "_next/static"))) {
  const rel = path.relative(out, file).split(path.sep).join("/");
  if (
    rel.startsWith("_next/static/chunks/app/") ||
    rel.startsWith("_next/static/chunks/pages/") ||
    SKIPPED_STATIC_CHUNK_RE.test(rel)
  ) {
    continue;
  }
  const localeMatch = LOCALE_CHUNK_RE.exec(rel);
  if (localeMatch && localePathSets[localeMatch[1]]) {
    const url = `/${rel}`;
    allEntries.set(url, rel);
    localePathSets[localeMatch[1]].add(url);
    continue;
  }
  const stat = fs.statSync(file);
  if (PDF_CHUNK_NAME_RE.test(rel) || (rel.endsWith(".js") && stat.size > LARGE_CHUNK_BYTES)) {
    // Keep out of eager corePaths precache; rely on runtime cache-first + optional WARM_PDF.
    pdfPathSet.add(`/${rel}`);
    continue;
  }
  sharedStaticFiles.push(rel);
}

// Collect versioned PDF worker(s) for on-demand WARM_PDF rather than eager install precache.
if (fs.existsSync(path.join(out, "pdfjs"))) {
  for (const file of filesIn(path.join(out, "pdfjs"))) {
    const rel = path.relative(out, file).split(path.sep).join("/");
    if (rel.endsWith(".js")) {
      pdfPathSet.add(`/${rel}`);
    }
  }
}

const coreAssets = [
  "manifest.webmanifest",
  "icon.png",
  ...sharedStaticFiles,
  ...fs.readdirSync(out).filter((file) => /^logo-.+\.webp$/.test(file)),
].sort();

for (const rel of coreAssets) {
  const url = `/${rel}`;
  allEntries.set(url, rel);
  corePathSet.add(url);
}

// Deduplicate: anything already in corePaths does not need to repeat in localeBundles.
const localeBundles = {};
for (const [locale, set] of Object.entries(localePathSets)) {
  localeBundles[locale] = [...set].filter((url) => !corePathSet.has(url)).sort();
}

const corePaths = [...corePathSet].sort();
const allLocalePaths = new Set(Object.values(localePathSets).flatMap((set) => [...set]));
const pdfPaths = [...pdfPathSet]
  .filter((url) => !corePathSet.has(url) && !allLocalePaths.has(url))
  .sort();

// Content digests for unhashed static assets so unchanged large files (like pdf.worker.min.js)
// can be reused across deployments without re-downloading.
const assetDigests = {};
for (const url of corePaths) {
  if (
    !url.startsWith("/_next/static/") &&
    !/^\/logo-[^/]+\.[0-9a-f]{8}\.webp$/.test(url) &&
    /\.(?:js|png|webp|ico|svg|webmanifest)$/.test(url)
  ) {
    const rel = allEntries.get(url);
    assetDigests[url] = shortDigest(fs.readFileSync(path.join(out, rel)));
  }
}

const hash = createHash("sha256").update(workerSource);
let totalBytes = 0;
let defaultInstallBytes = 0;
const defaultInstallSet = new Set([...corePaths, ...(localeBundles["zh-CN"] ?? [])]);

for (const [url, rel] of [...allEntries.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  const contents = fs.readFileSync(path.join(out, rel));
  hash.update(JSON.stringify([url, contents.length])).update(contents);
  totalBytes += contents.length;
  if (defaultInstallSet.has(url)) {
    defaultInstallBytes += contents.length;
  }
}

const config = {
  version: hash.digest("hex").slice(0, 16),
  corePaths,
  localeBundles,
  pdfPaths,
  assetDigests,
};
const worker = workerSource.replace("/* precache config */ null", JSON.stringify(config));
fs.writeFileSync(path.join(out, "sw.js"), worker);
console.log(
  `[service-worker] default install: ${defaultInstallSet.size} resources (${(defaultInstallBytes / 1024 ** 2).toFixed(2)} MiB), total indexed across locales: ${allEntries.size} (${(totalBytes / 1024 ** 2).toFixed(2)} MiB)`,
);
