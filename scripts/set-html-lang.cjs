#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports -- 构建脚本，用 CommonJS 运行 */
/**
 * 静态导出后修正各语言页面的 `<html lang>`。
 *
 * 为什么需要这一步：App Router 里只有根 layout 能渲染 `<html>`，
 * `src/app/layout.tsx` 写死了 `lang="zh-CN"`，所以 `/zh-tw`、`/ja`、`/ko`、`/en`
 * 以及 `/en/...` 的静态 HTML 一开始都是 zh-CN，只有 JS 跑起来后 `LocaleSync` 才会改。
 * 不执行 JS 的爬虫（Bing、Baidu、社交预览、AI 检索爬虫）读到的就是错误语言。
 *
 * 这里在构建产物上按目录名回写正确值，让首屏 HTML 就是对的。
 * 由 `npm run build` 自动调用。
 */
const fs = require("fs");
const path = require("path");

const OUT_DIR = path.join(__dirname, "..", "out");

/** 输出文件（或目录）名 → BCP 47 语言标签 */
const LOCALE_TARGETS = {
  "zh-tw": "zh-TW",
  ja: "ja",
  ko: "ko",
  en: "en",
  de: "de",
  fr: "fr",
};

const SOURCE_LANG = "zh-CN";

function rewrite(file, lang) {
  const html = fs.readFileSync(file, "utf8");
  const pattern = new RegExp(`<html lang="${SOURCE_LANG}"`);
  if (!pattern.test(html)) {
    throw new Error(
      `[set-html-lang] ${path.relative(OUT_DIR, file)} 里没找到 <html lang="${SOURCE_LANG}"，` +
        `根 layout 可能改过了，请同步更新本脚本。`,
    );
  }
  const next = html.replace(pattern, `<html lang="${lang}"`);
  fs.writeFileSync(file, next);
  return html !== next;
}

function findTopLevelFile(name) {
  // output: "export" + trailingSlash: false → out/<name>.html；
  // 若将来开启 trailingSlash，则会是 out/<name>/index.html。
  const candidates = [
    path.join(OUT_DIR, `${name}.html`),
    path.join(OUT_DIR, name, "index.html"),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate));
}

/** Recursively collect .html files below a directory. */
function collectHtmlFiles(dir) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectHtmlFiles(absolute));
    } else if (entry.isFile() && entry.name.endsWith(".html")) {
      files.push(absolute);
    }
  }
  return files;
}

function main() {
  if (!fs.existsSync(OUT_DIR)) {
    throw new Error(`[set-html-lang] 找不到构建产物目录 ${OUT_DIR}，请先执行 next build`);
  }

  const results = [];

  for (const [name, lang] of Object.entries(LOCALE_TARGETS)) {
    const topLevel = findTopLevelFile(name);
    if (!topLevel) {
      throw new Error(
        `[set-html-lang] 找不到 ${name} 页面产物，检查以下路径之一：\n` +
          `  ${path.join(OUT_DIR, `${name}.html`)}\n` +
          `  ${path.join(OUT_DIR, name, "index.html")}`,
      );
    }

    // Every locale now has nested tool pages (for example /ja/seal-editor and
    // /en/templates/company-seal). Rewrite the locale root and every static
    // HTML file below it. Set() avoids rewriting the root twice when
    // trailingSlash is enabled and findTopLevelFile already returns index.html.
    const files = Array.from(
      new Set([topLevel, ...collectHtmlFiles(path.join(OUT_DIR, name))]),
    );

    for (const file of files) {
      const changed = rewrite(file, lang);
      results.push(
        `${changed ? "✔" : "•"} ${path.relative(OUT_DIR, file)} → lang="${lang}"`,
      );
    }
  }

  console.log("[set-html-lang] 已修正静态 HTML 语言标记：");
  results.forEach((line) => console.log("  " + line));
}

main();
