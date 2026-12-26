import type { Metadata } from "next";
import { AiIntegrationPage } from "@/components/ai/AiIntegrationPage";
import { createPageMetadata, languageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "AI、MCP 与 Agent Skill 接入指南",
  description:
    "Easy Seal 官方 AI 接入中心：提供免安装远程 Streamable HTTP MCP (/mcp)、Agent Skill (SKILL.md)、OpenAPI 3.1、Well-Known Discovery 与 WebMCP，支持 ChatGPT、Claude Code、Cursor、Antigravity 与 Codex。",
  path: "/ai",
  locale: "zh_CN",
  keywords: [
    "Easy Seal MCP",
    "电子印章 MCP",
    "Agent Skill SKILL.md",
    "印章生成 OpenAPI",
    "ChatGPT 电子印章",
    "Claude Code 印章工具",
    "DXF 激光刻章 API",
    "WebMCP",
  ],
  languages: languageAlternates("/ai", "/en/ai"),
});

export default function AiPage() {
  return <AiIntegrationPage locale="zh-CN" />;
}
