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
  buildEditorUrl,
  buildSealFromPreset,
  buildSvgRenderUrl,
  decodeSealPreset,
  encodeSealPreset,
} = require("../src/lib/seal-preset.ts");
const { renderSealToSvg } = require("../src/lib/seal-svg.ts");
const { renderSealToDxf } = require("../src/lib/seal-dxf.ts");
const { buildPreviewWidgetHtml } = require("../src/mcp/widget.ts");
const { createEasySealMcpServer } = require("../src/mcp/server.ts");
const {
  SKILL_SOURCE_PATH,
  PUBLIC_SKILL_PATH,
  WELL_KNOWN_SKILL_PATH,
  WELL_KNOWN_INDEX_PATH,
  buildSkillsIndex,
} = require("../scripts/sync-ai-assets.cjs");

async function main() {
  // 1. Preset encode / decode round-trip
  const samplePreset = {
    shape: "circle",
    mainText: "北京示例科技有限公司",
    subText: "合同专用章",
    code: "1101050000001",
    color: "#cf3029",
    locale: "zh-CN",
  };
  const encoded = encodeSealPreset(samplePreset);
  const decoded = decodeSealPreset(encoded);
  assert.equal(decoded.mainText, samplePreset.mainText);
  assert.equal(decoded.subText, samplePreset.subText);

  // 2. Seal build, SVG, DXF, widget & URL builders
  const seal = buildSealFromPreset(samplePreset);
  const svg = renderSealToSvg(seal);
  assert.ok(svg.includes("<svg ") && svg.includes("北"), "SVG contains seal glyphs");

  const dxf = renderSealToDxf(seal);
  assert.ok(dxf.includes("AC1009") && dxf.includes("EOF"), "DXF emits AutoCAD R12 entities");

  const widgetHtml = buildPreviewWidgetHtml("https://seal.oncebench.com");
  assert.ok(widgetHtml.includes("<!doctype html>") || widgetHtml.includes("<html"), "Widget returns HTML");

  const svgUrl = buildSvgRenderUrl(samplePreset);
  assert.ok(svgUrl.startsWith("https://seal.oncebench.com/api/mcp/render.svg?preset="));

  const editorUrl = buildEditorUrl({ locale: "en", mainText: "ACME CORP" });
  assert.ok(editorUrl.startsWith("https://seal.oncebench.com/en/seal-editor?preset="));

  // 3. MCP server instantiation with open-source full access
  const server = createEasySealMcpServer({ hasProAccess: true });
  assert.ok(server, "createEasySealMcpServer instantiates cleanly");

  // 4. Static AI Discovery & Skill Sync assertions
  const canonicalSkill = fs.readFileSync(SKILL_SOURCE_PATH, "utf8");
  assert.equal(fs.readFileSync(PUBLIC_SKILL_PATH, "utf8"), canonicalSkill, "public/skill.md matches canonical SKILL.md");
  assert.equal(
    fs.readFileSync(WELL_KNOWN_SKILL_PATH, "utf8"),
    canonicalSkill,
    "public/.well-known/skills/easy-seal/SKILL.md matches canonical SKILL.md",
  );
  const actualSkillsIndex = JSON.parse(fs.readFileSync(WELL_KNOWN_INDEX_PATH, "utf8"));
  assert.deepEqual(
    actualSkillsIndex,
    buildSkillsIndex(canonicalSkill),
    "public/.well-known/skills/index.json matches buildSkillsIndex() and SHA-256 digest",
  );

  for (const relJsonPath of [
    "public/openapi.json",
    "public/.well-known/mcp/server-card.json",
    "public/.well-known/agent-card.json",
    "server.json",
    "glama.json",
  ]) {
    const absPath = path.join(ROOT, relJsonPath);
    assert.ok(fs.existsSync(absPath), `Missing AI discovery file: ${relJsonPath}`);
    JSON.parse(fs.readFileSync(absPath, "utf8"));
  }

  console.log("MCP & AI discovery core tests passed.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
