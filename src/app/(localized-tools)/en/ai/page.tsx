import type { Metadata } from "next";
import { AiIntegrationPage } from "@/components/ai/AiIntegrationPage";
import { LocalizedPageShell } from "@/components/shared/LocalizedPageShell";
import { createPageMetadata, languageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "AI, MCP Server & Agent Skill Integration",
  description:
    "Connect ChatGPT, Claude Code, Cursor, Antigravity, Codex, and custom agents to Easy Seal via hosted Streamable HTTP MCP (/mcp), Agent Skill (SKILL.md), OpenAPI 3.1, Well-Known discovery, and WebMCP.",
  path: "/en/ai",
  locale: "en_US",
  keywords: [
    "Easy Seal MCP",
    "Electronic Stamp MCP Server",
    "Agent Skill SKILL.md",
    "Stamp Generator OpenAPI",
    "AutoCAD DXF Stamp API",
    "ChatGPT Stamp Connector",
    "WebMCP",
  ],
  languages: languageAlternates("/ai", "/en/ai"),
});

export default function EnAiPage() {
  return (
    <LocalizedPageShell locale="en">
      <AiIntegrationPage locale="en" />
    </LocalizedPageShell>
  );
}
