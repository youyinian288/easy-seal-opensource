#!/usr/bin/env node
/* eslint-disable @typescript-eslint/no-require-imports -- CommonJS build script */
const { createHash } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const SKILL_SOURCE_PATH = path.join(ROOT, "skills", "easy-seal", "SKILL.md");
const PUBLIC_SKILL_PATH = path.join(ROOT, "public", "skill.md");
const WELL_KNOWN_SKILL_DIR = path.join(ROOT, "public", ".well-known", "skills", "easy-seal");
const WELL_KNOWN_SKILL_PATH = path.join(WELL_KNOWN_SKILL_DIR, "SKILL.md");
const WELL_KNOWN_INDEX_PATH = path.join(ROOT, "public", ".well-known", "skills", "index.json");

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) {
    throw new Error("[sync-ai-assets] skills/easy-seal/SKILL.md is missing YAML frontmatter.");
  }
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.+)$/);
    if (!kv) continue;
    let val = kv[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    meta[kv[1]] = val;
  }
  if (!meta.name || !meta.description) {
    throw new Error("[sync-ai-assets] SKILL.md frontmatter must define name and description.");
  }
  return meta;
}

function buildSkillsIndex(markdown = fs.readFileSync(SKILL_SOURCE_PATH, "utf8")) {
  const meta = parseFrontmatter(markdown);
  const digest = createHash("sha256").update(markdown, "utf8").digest("hex");
  return {
    skills: [
      {
        name: meta.name,
        description: meta.description,
        files: ["SKILL.md"],
        digest: `sha256:${digest}`,
      },
    ],
  };
}

function syncAiAssets() {
  const content = fs.readFileSync(SKILL_SOURCE_PATH, "utf8");
  const indexObj = buildSkillsIndex(content);
  const indexJson = JSON.stringify(indexObj, null, 2) + "\n";

  fs.mkdirSync(path.dirname(PUBLIC_SKILL_PATH), { recursive: true });
  fs.mkdirSync(WELL_KNOWN_SKILL_DIR, { recursive: true });

  fs.writeFileSync(PUBLIC_SKILL_PATH, content, "utf8");
  fs.writeFileSync(WELL_KNOWN_SKILL_PATH, content, "utf8");
  fs.writeFileSync(WELL_KNOWN_INDEX_PATH, indexJson, "utf8");

  return {
    skillBytes: Buffer.byteLength(content, "utf8"),
    digest: indexObj.skills[0].digest,
  };
}

if (require.main === module) {
  const result = syncAiAssets();
  console.log(
    `[sync-ai-assets] Synced SKILL.md (${result.skillBytes} B, ${result.digest.slice(0, 19)}…) to public/skill.md and public/.well-known/skills/`,
  );
}

module.exports = {
  SKILL_SOURCE_PATH,
  PUBLIC_SKILL_PATH,
  WELL_KNOWN_SKILL_PATH,
  WELL_KNOWN_INDEX_PATH,
  parseFrontmatter,
  buildSkillsIndex,
  syncAiAssets,
};
