import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Code2,
  Cpu,
  FileCode2,
  Globe,
  Scale,
  ShieldCheck,
  Terminal,
  Wrench,
} from "lucide-react";
import { CopySnippet } from "@/components/ai/CopySnippet";
import {
  APP_ENTITY_ID,
  getCreatorEntity,
  getOrganizationEntity,
  getWebAppEntity,
  GITHUB_REPO_URL,
  ORGANIZATION_ENTITY_ID,
  SITE_URL,
} from "@/lib/seo";

interface AiIntegrationPageProps {
  locale: "zh-CN" | "en";
}

interface ClientCard {
  title: string;
  subtitle: string;
  steps: string[];
  snippetLabel: string;
  snippet: string;
  multiline?: boolean;
}

interface ToolRow {
  name: string;
  availability: string;
  summary: string;
}

interface EndpointRow {
  label: string;
  path: string;
  methodOrType: string;
  purpose: string;
}

export function AiIntegrationPage({ locale }: AiIntegrationPageProps) {
  const isZh = locale === "zh-CN";
  const pagePath = isZh ? "/ai" : "/en/ai";
  const pageUrl = `${SITE_URL}${pagePath}`;
  const editorPath = isZh ? "/seal-editor" : "/en/seal-editor";
  const pdfPath = isZh ? "/pdf" : "/en/pdf";
  const copyLabel = isZh ? "复制" : "Copy";
  const copiedLabel = isZh ? "已复制" : "Copied";

  const remoteMcpUrl = `${SITE_URL}/mcp`;
  const skillInstallCmd = "npx skills add youyinian288/easy-seal-opensource";

  const clients: ClientCard[] = isZh
    ? [
        {
          title: "ChatGPT（Connectors + Apps SDK 预览卡片）",
          subtitle: "免安装，直接在聊天框内渲染 SVG/PNG 下载与编辑卡片",
          steps: [
            "打开 ChatGPT → Settings → Connectors，启用 Developer Mode。",
            "点击 Create，MCP Server URL 填下方地址，Authentication 选 None。",
          ],
          snippetLabel: "MCP Server URL",
          snippet: remoteMcpUrl,
        },
        {
          title: "Claude Code（命令行 MCP + Plugin / Skill）",
          subtitle: "支持一条命令挂载远程 MCP 或安装官方 Skill/Plugin",
          steps: [
            "挂载远程 Streamable HTTP MCP，或直接安装本地 Skill 仓库。",
          ],
          snippetLabel: "Claude Code CLI",
          snippet: `claude mcp add --transport http easy-seal ${remoteMcpUrl}\n# 可选：安装 Agent Skill（支持 40+ Agent）\n${skillInstallCmd}`,
          multiline: true,
        },
        {
          title: "Cursor（~/.cursor/mcp.json）",
          subtitle: "在编辑器 Agent 中随时生成矢量印章、DXF 与编辑器直链",
          steps: ["将下方配置加入全局 ~/.cursor/mcp.json 或项目 .cursor/mcp.json："],
          snippetLabel: ".cursor/mcp.json",
          snippet: JSON.stringify(
            {
              mcpServers: {
                "easy-seal": {
                  url: remoteMcpUrl,
                },
              },
            },
            null,
            2,
          ),
          multiline: true,
        },
        {
          title: "Antigravity（反重力，MCP Apps 交互组件）",
          subtitle: "支持内嵌 ui://easyseal/preview.html 可交互 SVG/PNG 预览卡片",
          steps: ["在 Antigravity MCP 配置中添加 serverUrl："],
          snippetLabel: "Antigravity MCP Config",
          snippet: JSON.stringify(
            {
              mcpServers: {
                "easy-seal": {
                  serverUrl: remoteMcpUrl,
                },
              },
            },
            null,
            2,
          ),
          multiline: true,
        },
        {
          title: "Codex / Windsurf / DeepSeek Harness",
          subtitle: "兼容标准 Streamable HTTP（含仅声明 application/json）与 Agent Skills",
          steps: [
            "配置标准 MCP Endpoint 或通过 skills CLI 自动安装 SKILL.md：",
          ],
          snippetLabel: "Skill 安装命令 & Endpoint",
          snippet: `${skillInstallCmd}\n# Streamable HTTP Endpoint: ${remoteMcpUrl}`,
          multiline: true,
        },
        {
          title: "本地 stdio 模式（直出透明 PNG + 离线给本地 PDF 盖章）",
          subtitle: "克隆开源仓库后在本地调用 canvas + pdf-lib，PDF 全程不离本机",
          steps: [
            "适合需要在命令行/Agent 里直接向本地 PDF 盖章或保存 PNG/DXF 文件：",
          ],
          snippetLabel: "Local stdio MCP",
          snippet: JSON.stringify(
            {
              mcpServers: {
                "easy-seal-local": {
                  command: "npm",
                  args: [
                    "--silent",
                    "--prefix",
                    "/path/to/easy-seal",
                    "run",
                    "mcp:stdio",
                  ],
                },
              },
            },
            null,
            2,
          ),
          multiline: true,
        },
      ]
    : [
        {
          title: "ChatGPT (Connectors + Apps SDK Widget)",
          subtitle: "Zero install; renders interactive SVG/PNG preview cards inline in chat",
          steps: [
            "Open ChatGPT → Settings → Connectors and enable Developer Mode.",
            "Click Create, paste the MCP Server URL below, and set Authentication to None.",
          ],
          snippetLabel: "MCP Server URL",
          snippet: remoteMcpUrl,
        },
        {
          title: "Claude Code (Remote MCP + Plugin / Skill)",
          subtitle: "Attach the remote Streamable HTTP MCP or install the Agent Skill in one command",
          steps: [
            "Run the CLI command below to connect the hosted MCP server or install SKILL.md:",
          ],
          snippetLabel: "Claude Code CLI",
          snippet: `claude mcp add --transport http easy-seal ${remoteMcpUrl}\n# Optional: install Agent Skill\n${skillInstallCmd}`,
          multiline: true,
        },
        {
          title: "Cursor (~/.cursor/mcp.json)",
          subtitle: "Generate SVG seals, 1:1 mm DXF vectors, and pre-filled editor links inside Cursor",
          steps: ["Add this block to ~/.cursor/mcp.json or your project .cursor/mcp.json:"],
          snippetLabel: ".cursor/mcp.json",
          snippet: JSON.stringify(
            {
              mcpServers: {
                "easy-seal": {
                  url: remoteMcpUrl,
                },
              },
            },
            null,
            2,
          ),
          multiline: true,
        },
        {
          title: "Antigravity (MCP Apps Preview Card)",
          subtitle: "Renders the interactive ui://easyseal/preview.html SVG/PNG download card",
          steps: ["Add serverUrl to your Antigravity MCP configuration:"],
          snippetLabel: "Antigravity MCP Config",
          snippet: JSON.stringify(
            {
              mcpServers: {
                "easy-seal": {
                  serverUrl: remoteMcpUrl,
                },
              },
            },
            null,
            2,
          ),
          multiline: true,
        },
        {
          title: "Codex / Windsurf / DeepSeek Harness",
          subtitle: "Compatible with Streamable HTTP (even Accept: application/json) and Agent Skills",
          steps: [
            "Point your MCP client at the endpoint or install the SKILL.md bundle:",
          ],
          snippetLabel: "Skill CLI & Endpoint",
          snippet: `${skillInstallCmd}\n# Streamable HTTP Endpoint: ${remoteMcpUrl}`,
          multiline: true,
        },
        {
          title: "Local stdio Mode (Transparent PNG + Offline PDF Stamping)",
          subtitle: "Clone the MIT repo to stamp local PDFs via canvas + pdf-lib without uploads",
          steps: [
            "Use local stdio when an agent must write PNG/DXF files or stamp PDFs directly on disk:",
          ],
          snippetLabel: "Local stdio MCP",
          snippet: JSON.stringify(
            {
              mcpServers: {
                "easy-seal-local": {
                  command: "npm",
                  args: [
                    "--silent",
                    "--prefix",
                    "/path/to/easy-seal",
                    "run",
                    "mcp:stdio",
                  ],
                },
              },
            },
            null,
            2,
          ),
          multiline: true,
        },
      ];

  const tools: ToolRow[] = isZh
    ? [
        {
          name: "list_seal_templates",
          availability: "远程 HTTP + 本地 stdio",
          summary: "按语言（7 语种）、形状与关键词检索内置印章模板。",
        },
        {
          name: "create_seal",
          availability: "远程 HTTP + 本地 stdio",
          summary:
            "免费生成矢量 SVG（支持 mirror: true 激光雕刻镜像）、网页精调链接及预览卡片；stdio 模式额外返回透明 PNG。",
        },
        {
          name: "export_seal_dxf",
          availability: "Web Pro（HTTP Bearer / stdio Token）",
          summary:
            "生成 1:1 真实物理毫米的 AutoCAD R12 (AC1009) DXF，直接导入 LightBurn / RDWorks 刻章（需 Web Pro 授权）。",
        },
        {
          name: "get_editor_link",
          availability: "远程 HTTP + 本地 stdio",
          summary:
            "将印章参数编码为预填网页编辑器直链，用于高分 PNG 导出、图片抠图与本地 PDF 盖章。",
        },
        {
          name: "stamp_pdf",
          availability: "仅本地 stdio",
          summary:
            "完全离线将电子印章盖到本地 PDF 指定页码与位置并导出新文件。",
        },
      ]
    : [
        {
          name: "list_seal_templates",
          availability: "Remote HTTP + Local stdio",
          summary:
            "Query built-in templates across 7 locales (zh-CN, zh-TW, ja, ko, en, de, fr) by shape and keyword.",
        },
        {
          name: "create_seal",
          availability: "Remote HTTP + Local stdio",
          summary:
            "Generate free vector SVG (with optional mirror: true for engraving), pre-filled editor URL, and preview card; stdio also returns transparent PNG.",
        },
        {
          name: "export_seal_dxf",
          availability: "Web Pro (HTTP Bearer / stdio Token)",
          summary:
            "Generate 1:1 physical millimeter AutoCAD R12 (AC1009) DXF vectors compatible with LightBurn and RDWorks (Web Pro required).",
        },
        {
          name: "get_editor_link",
          availability: "Remote HTTP + Local stdio",
          summary:
            "Encode seal parameters into a pre-filled editor URL for interactive tuning, HD PNG export, and local browser PDF stamping.",
        },
        {
          name: "stamp_pdf",
          availability: "Local stdio only",
          summary:
            "Stamp local PDF files completely offline with CropBox and rotation awareness via pdf-lib.",
        },
      ];

  const endpoints: EndpointRow[] = isZh
    ? [
        {
          label: "Remote MCP Endpoint",
          path: "/mcp",
          methodOrType: "POST (Streamable HTTP)",
          purpose: "通用远程 MCP 入口，免登录、无状态边缘运行。",
        },
        {
          label: "Agent Skill (SKILL.md)",
          path: "/skill.md",
          methodOrType: "GET (text/markdown)",
          purpose: "标准 agentskills.io 技能说明书，供 Agent 与开发者直读。",
        },
        {
          label: "Skills Discovery Index",
          path: "/.well-known/skills/index.json",
          methodOrType: "GET (JSON + SHA-256)",
          purpose: "RFC 标准技能自动发现索引（含 SKILL.md 摘要校验）。",
        },
        {
          label: "MCP Server Card",
          path: "/.well-known/mcp/server-card.json",
          methodOrType: "GET (JSON)",
          purpose: "MCP Server Card（SEP-1649）能力与工具元信息发现文件。",
        },
        {
          label: "A2A Agent Card",
          path: "/.well-known/agent-card.json",
          methodOrType: "GET (JSON)",
          purpose: "Agent2Agent 规范名片，声明技能与 MCP/OpenAPI 接口。",
        },
        {
          label: "OpenAPI 3.1 Spec",
          path: "/openapi.json",
          methodOrType: "GET (OpenAPI 3.1)",
          purpose: "可直接导入 Custom GPT Actions、Dify、Coze、n8n、LangChain。",
        },
        {
          label: "REST: 查询模板",
          path: "/api/mcp/templates?locale=zh-CN",
          methodOrType: "GET (JSON)",
          purpose: "无状态 HTTP 查询七语印章模板列表。",
        },
        {
          label: "REST: 生成印章",
          path: "/api/mcp/create",
          methodOrType: "GET / POST (JSON)",
          purpose: "免费返回 svg、svgUrl 与 editorUrl（Web Pro 鉴权时附带 dxfUrl）。",
        },
        {
          label: "REST: 渲染矢量 SVG",
          path: "/api/mcp/render.svg?preset=...&mirror=1",
          methodOrType: "GET (image/svg+xml)",
          purpose: "根据 preset 直出 SVG，mirror=1 输出激光雕刻水平镜像。",
        },
        {
          label: "REST: 渲染 1:1 DXF (Web Pro)",
          path: "/api/mcp/render.dxf?preset=...",
          methodOrType: "GET + Bearer (application/dxf)",
          purpose: "携带 Web Pro Bearer Token 时直出 1:1 毫米 AutoCAD R12 DXF 矢量文件。",
        },
        {
          label: "llms.txt / llms-full.txt",
          path: "/llms.txt",
          methodOrType: "GET (text/plain)",
          purpose: "面向大模型与 AI 搜索引用的站点结构化知识入口。",
        },
      ]
    : [
        {
          label: "Remote MCP Endpoint",
          path: "/mcp",
          methodOrType: "POST (Streamable HTTP)",
          purpose: "Stateless edge MCP endpoint with zero authentication required.",
        },
        {
          label: "Agent Skill (SKILL.md)",
          path: "/skill.md",
          methodOrType: "GET (text/markdown)",
          purpose: "Standard agentskills.io skill definition for agents and IDEs.",
        },
        {
          label: "Skills Discovery Index",
          path: "/.well-known/skills/index.json",
          methodOrType: "GET (JSON + SHA-256)",
          purpose: "Well-known skills discovery index with SHA-256 integrity digest.",
        },
        {
          label: "MCP Server Card",
          path: "/.well-known/mcp/server-card.json",
          methodOrType: "GET (JSON)",
          purpose: "MCP Server Card (SEP-1649) metadata for automated MCP discovery.",
        },
        {
          label: "A2A Agent Card",
          path: "/.well-known/agent-card.json",
          methodOrType: "GET (JSON)",
          purpose: "Agent2Agent card declaring Easy Seal capabilities, MCP, and OpenAPI.",
        },
        {
          label: "OpenAPI 3.1 Spec",
          path: "/openapi.json",
          methodOrType: "GET (OpenAPI 3.1)",
          purpose: "Import directly into Custom GPT Actions, Dify, Coze, n8n, or LangChain.",
        },
        {
          label: "REST: List Templates",
          path: "/api/mcp/templates?locale=en",
          methodOrType: "GET (JSON)",
          purpose: "Stateless HTTP endpoint to filter built-in 7-locale templates.",
        },
        {
          label: "REST: Create Seal",
          path: "/api/mcp/create",
          methodOrType: "GET / POST (JSON)",
          purpose: "Returns free svg, svgUrl, and pre-filled editorUrl (dxfUrl with Web Pro auth).",
        },
        {
          label: "REST: Render SVG",
          path: "/api/mcp/render.svg?preset=...&mirror=1",
          methodOrType: "GET (image/svg+xml)",
          purpose: "Direct vector SVG output; append mirror=1 for stamp engraving.",
        },
        {
          label: "REST: Render 1:1 DXF (Web Pro)",
          path: "/api/mcp/render.dxf?preset=...",
          methodOrType: "GET + Bearer (application/dxf)",
          purpose: "Direct 1:1 mm AutoCAD R12 (AC1009) DXF download (requires Web Pro Bearer token).",
        },
        {
          label: "llms.txt / llms-full.txt",
          path: "/llms.txt",
          methodOrType: "GET (text/plain)",
          purpose: "Structured LLM documentation entrypoints for AI search & citation.",
        },
      ];

  const faqs = isZh
    ? [
        {
          q: "远程 MCP 会保存我的印章或上传我的 PDF 文件吗？",
          a: "不会。远程 /mcp Worker 仅做无状态矢量生成（返回 SVG/DXF 与参数编码链接），不存储任何印章记录。所有 PDF 盖章都在用户本机浏览器（或本机 stdio MCP）完成，文件绝不上传服务器。",
        },
        {
          q: "什么时候用远程 Streamable HTTP，什么时候用本地 stdio？",
          a: "在 ChatGPT、Claude Code、Cursor、Antigravity 中做印章设计、获取 SVG/DXF 或生成网页端精调链接，直接连 https://seal.oncebench.com/mcp 最省事；如果需要 Agent 直接在硬盘上输出透明 PNG 或把印章盖入本地 PDF，使用 npm run mcp:stdio。",
        },
        {
          q: "浏览器里原生支持 WebMCP 吗？",
          a: "支持。当浏览器启用 WebMCP（navigator.modelContext）时，Easy Seal 会自动注册 easy_seal_list_templates、easy_seal_create_seal 与 easy_seal_open_editor 三个页面工具，零额外首屏负载。",
        },
      ]
    : [
        {
          q: "Does the remote MCP store my seals or upload PDF documents?",
          a: "No. The hosted /mcp Worker is completely stateless and stores nothing. PDF stamping always stays strictly local—either in your browser via pdf-lib or on your disk via local stdio MCP.",
        },
        {
          q: "When should I use Remote Streamable HTTP vs. Local stdio?",
          a: "Use https://seal.oncebench.com/mcp for zero-install SVG/DXF generation, template lookup, and pre-filled editor links in ChatGPT, Claude Code, Cursor, or Antigravity. Use local stdio (npm run mcp:stdio) when an agent needs direct transparent PNG output or offline local PDF stamping.",
        },
        {
          q: "Does Easy Seal support browser WebMCP?",
          a: "Yes. On browsers exposing navigator.modelContext, Easy Seal lazily registers easy_seal_list_templates, easy_seal_create_seal, and easy_seal_open_editor with zero extra bundle overhead for standard visitors.",
        },
      ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      getOrganizationEntity(),
      getCreatorEntity(),
      getWebAppEntity({
        locale,
        url: pageUrl,
        description: isZh
          ? "Easy Seal 的 AI、MCP Server、Agent Skill、OpenAPI 3.1 与 WebMCP 官方接入指南。"
          : "Official Easy Seal integration guide for Remote MCP, Agent Skill (SKILL.md), OpenAPI 3.1, Well-Known Discovery, and WebMCP.",
        featureList: [
          "Remote Streamable HTTP MCP endpoint at /mcp",
          "Agent Skill (SKILL.md) and RFC .well-known/skills/index.json",
          "OpenAPI 3.1 REST endpoints for SVG and 1:1 mm AutoCAD R12 DXF",
          "Browser WebMCP (navigator.modelContext) tool registration",
          "Local stdio MCP for transparent PNG and offline PDF stamping",
        ],
      }),
      {
        "@type": "WebAPI",
        name: "Easy Seal MCP & OpenAPI",
        url: remoteMcpUrl,
        documentation: `${SITE_URL}/openapi.json`,
        provider: { "@id": ORGANIZATION_ENTITY_ID },
        termsOfService: `${SITE_URL}${isZh ? "/terms" : "/en/terms"}`,
      },
      {
        "@type": "WebPage",
        "@id": `${pageUrl}#page`,
        url: pageUrl,
        name: isZh
          ? "AI、MCP 与 Agent Skill 接入指南"
          : "AI, MCP Server & Agent Skill Integration",
        inLanguage: locale,
        mainEntity: { "@id": APP_ENTITY_ID },
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: {
            "@type": "Answer",
            text: item.a,
          },
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-12 px-4 py-12 sm:px-6">
        {/* Hero */}
        <section className="page-hero mb-0 space-y-5">
          <div className="eyebrow flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span>Streamable HTTP MCP</span>
            <span aria-hidden="true">·</span>
            <span>Agent Skill (SKILL.md)</span>
            <span aria-hidden="true">·</span>
            <span>OpenAPI 3.1</span>
            <span aria-hidden="true">·</span>
            <span>WebMCP</span>
          </div>

          <h1 className="font-seal-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {isZh
              ? "AI、MCP Server 与 Agent Skill 全协议接入"
              : "AI, MCP Server & Agent Skill Integration"}
          </h1>

          <p className="max-w-[70ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
            {isZh
              ? "无需登录、无需 API Key。通过远程 MCP、Agent Skill、OpenAPI 3.1 或浏览器 WebMCP，让 ChatGPT、Claude Code、Cursor、Antigravity、Codex、Dify 与自建 Agent 直接生成 7 语种矢量电子印章、1:1 毫米激光雕刻 DXF 与本地 PDF 盖章工作流。"
              : "Zero signup, zero API keys. Connect ChatGPT, Claude Code, Cursor, Antigravity, Codex, Dify, or custom agents via hosted Streamable HTTP MCP, Agent Skill (SKILL.md), OpenAPI 3.1, or browser WebMCP to generate 7-locale vector seals, 1:1 mm DXF laser vectors, and local PDF stamping links."}
          </p>

          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-medium text-muted-foreground">
              {isZh ? "远程 MCP 端点（即插即用）" : "Hosted Remote MCP Endpoint (Zero-Install)"}
            </p>
            <CopySnippet
              value={remoteMcpUrl}
              label="Remote MCP Endpoint"
              copyLabel={copyLabel}
              copiedLabel={copiedLabel}
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <Link href={editorPath} prefetch={false} className="btn-primary px-5 py-2.5">
              <span>{isZh ? "打开印章编辑器" : "Open Stamp Maker"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href={pdfPath} prefetch={false} className="btn-secondary px-5 py-2.5">
              <span>{isZh ? "PDF 本地盖章" : "Local PDF Stamper"}</span>
            </Link>
            <a
              href="/skill.md"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary px-5 py-2.5"
            >
              <FileCode2 className="h-4 w-4" aria-hidden="true" />
              <span>SKILL.md</span>
            </a>
            <a
              href="/openapi.json"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary px-5 py-2.5"
            >
              <Code2 className="h-4 w-4" aria-hidden="true" />
              <span>OpenAPI 3.1</span>
            </a>
            <a
              href="https://glama.ai/mcp/connectors/io.github.youyinian288/easy-seal"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary px-5 py-2.5"
            >
              <Globe className="h-4 w-4" aria-hidden="true" />
              <span>{isZh ? "Glama MCP 连接器" : "Glama MCP Connector"}</span>
            </a>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>{isZh ? "MCP 目录收录：" : "Listed on Glama:"}</span>
            <a
              href="https://glama.ai/mcp/connectors/io.github.youyinian288/easy-seal"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 hover:text-foreground"
            >
              {isZh ? "Glama 远程 MCP Connector（A 级）" : "Glama Remote MCP Connector (Grade A)"}
            </a>
            <a
              href="https://glama.ai/mcp/servers/youyinian288/easy-seal-opensource"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 hover:text-foreground"
            >
              {isZh ? "Glama 开源 MCP Server" : "Glama Open-Source MCP Server"}
            </a>
            <a
              href="https://glama.ai/mcp/inspector"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4 hover:text-foreground"
            >
              MCP Inspector
            </a>
          </div>
        </section>

        {/* Agent Skill installation */}
        <section className="surface space-y-4 p-6">
          <div className="flex items-start gap-3">
            <Bot className="mt-0.5 h-5 w-5 shrink-0 text-foreground" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-2">
              <h2 className="font-seal-heading text-xl font-semibold text-foreground">
                {isZh
                  ? "Agent Skill（SKILL.md — 兼容 Claude Code / Codex / Cursor / OpenSkills）"
                  : "Agent Skill (SKILL.md — Claude Code / Codex / Cursor / OpenSkills)"}
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {isZh
                  ? "已遵循 agentskills.io 与 Well-Known Skills Discovery 规范发布。执行一条命令即可安装技能定义，也可直接抓取站点根目录或 .well-known 路径。"
                  : "Published following agentskills.io and the Well-Known Skills Discovery spec. Install with one CLI command or fetch SKILL.md directly from the site root or .well-known discovery index."}
              </p>
              <CopySnippet
                value={skillInstallCmd}
                label="Install Easy Seal Skill"
                copyLabel={copyLabel}
                copiedLabel={copiedLabel}
              />
              <div className="flex flex-wrap gap-4 pt-1 text-xs text-muted-foreground">
                <a
                  href="/skill.md"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  /skill.md
                </a>
                <a
                  href="/.well-known/skills/index.json"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  /.well-known/skills/index.json
                </a>
                <a
                  href="/.well-known/skills/easy-seal/SKILL.md"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  /.well-known/skills/easy-seal/SKILL.md
                </a>
                <a
                  href={`${GITHUB_REPO_URL}/tree/main/skills/easy-seal`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  GitHub: skills/easy-seal
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Client Setup Grid */}
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-seal-heading text-2xl font-semibold tracking-tight text-foreground">
              {isZh ? "主流 AI 客户端一键配置" : "One-Click Client Configurations"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {isZh
                ? "根据使用场景选择远程零安装（推荐）或本地离线 stdio。"
                : "Choose zero-install remote Streamable HTTP (recommended) or local stdio for disk-based PNG/PDF workflows."}
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {clients.map((client) => (
              <div key={client.title} className="surface flex min-w-0 flex-col justify-between gap-3 p-5">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Terminal className="h-4 w-4 shrink-0 text-foreground" aria-hidden="true" />
                    <h3 className="text-base font-semibold text-foreground">{client.title}</h3>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">{client.subtitle}</p>
                  <ul className="space-y-1 text-xs leading-relaxed text-muted-foreground">
                    {client.steps.map((step) => (
                      <li key={step}>• {step}</li>
                    ))}
                  </ul>
                </div>
                <CopySnippet
                  value={client.snippet}
                  label={client.snippetLabel}
                  copyLabel={copyLabel}
                  copiedLabel={copiedLabel}
                  multiline={client.multiline}
                />
              </div>
            ))}
          </div>
        </section>

        {/* MCP Tools, Resources & Prompts */}
        <section className="space-y-5">
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-foreground" aria-hidden="true" />
            <h2 className="font-seal-heading text-2xl font-semibold tracking-tight text-foreground">
              {isZh ? "MCP 工具、资源与提示词模板" : "MCP Tools, Resources & Prompts"}
            </h2>
          </div>

          <div className="surface overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3 font-medium">{isZh ? "工具名" : "Tool"}</th>
                  <th className="px-4 py-3 font-medium">{isZh ? "运行模式" : "Availability"}</th>
                  <th className="px-4 py-3 font-medium">{isZh ? "能力说明" : "Description"}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {tools.map((tool) => (
                  <tr key={tool.name}>
                    <td className="px-4 py-3 font-mono text-xs font-medium text-foreground">
                      {tool.name}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{tool.availability}</td>
                    <td className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                      {tool.summary}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="surface space-y-2 p-5">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-foreground" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-foreground">
                  {isZh ? "MCP Resources（可直读资源）" : "MCP Resources"}
                </h3>
              </div>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                <li>
                  <code className="font-mono text-foreground">ui://easyseal/preview.html</code> —{" "}
                  {isZh
                    ? "ChatGPT / Antigravity 预览卡片（支持下载 SVG / 导出透明 PNG）"
                    : "Interactive ChatGPT / Antigravity SVG & PNG preview widget"}
                </li>
                <li>
                  <code className="font-mono text-foreground">easyseal://guide</code> —{" "}
                  {isZh
                    ? "工具速查、7 语种物理毫米尺寸规范与合规边界"
                    : "Markdown guide covering tools, 7-locale mm specs, and compliance"}
                </li>
                <li>
                  <code className="font-mono text-foreground">easyseal://templates</code> —{" "}
                  {isZh
                    ? "7 种语言全部内置印章模板完整 JSON 目录"
                    : "Full JSON catalog of built-in templates across all 7 locales"}
                </li>
              </ul>
            </div>

            <div className="surface space-y-2 p-5">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-foreground" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-foreground">
                  {isZh ? "MCP Prompts（快捷工作流）" : "MCP Prompts"}
                </h3>
              </div>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                <li>
                  <code className="font-mono text-foreground">create_company_seal</code> —{" "}
                  {isZh ? "按公司名与印章用途匹配模板并出章" : "Match regional template and create company seal"}
                </li>
                <li>
                  <code className="font-mono text-foreground">create_personal_seal</code> —{" "}
                  {isZh ? "个人私章 / 篆书朱白文 / 日韩印鉴" : "Personal name chop, seal-script, hanko, or name seal"}
                </li>
                <li>
                  <code className="font-mono text-foreground">create_approval_table_stamp</code> —{" "}
                  {isZh ? "动态审批、AEC 审图与财务过账表格章" : "Dynamic approval, AEC submittal, and AP coding stamps"}
                </li>
                <li>
                  <code className="font-mono text-foreground">stamp_contract_pdf</code> —{" "}
                  {isZh ? "引导离线 PDF 盖章或生成浏览器本地盖章直链" : "Offline stdio PDF stamping or local browser workflow handoff"}
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Discovery & REST / OpenAPI Endpoints */}
        <section className="space-y-4">
          <div className="space-y-1">
            <h2 className="font-seal-heading text-2xl font-semibold tracking-tight text-foreground">
              {isZh
                ? "AI 发现协议、OpenAPI 与无状态 HTTP 接口"
                : "AI Discovery Protocols, OpenAPI & REST Endpoints"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {isZh
                ? "全站响应头已通过 RFC 8288 Link 声明 llms.txt、OpenAPI、MCP Server Card 与 Skills Index，并允许跨域只读访问。"
                : "Site-wide HTTP Link headers advertise llms.txt, OpenAPI, MCP Server Card, and Skills Index with permissive CORS."}
            </p>
          </div>

          <div className="surface overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3 font-medium">{isZh ? "协议 / 能力" : "Endpoint"}</th>
                  <th className="px-4 py-3 font-medium">{isZh ? "路径" : "Path"}</th>
                  <th className="px-4 py-3 font-medium">{isZh ? "方法 / 格式" : "Method / Format"}</th>
                  <th className="px-4 py-3 font-medium">{isZh ? "用途" : "Purpose"}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {endpoints.map((ep) => {
                  const linkable =
                    !ep.path.includes("preset=") && ep.path !== "/mcp" && ep.path !== "/api/mcp/create";
                  return (
                    <tr key={ep.path}>
                      <td className="px-4 py-3 text-xs font-medium text-foreground">{ep.label}</td>
                      <td className="px-4 py-3 font-mono text-xs">
                        {linkable ? (
                          <a
                            href={ep.path}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-foreground underline underline-offset-4"
                          >
                            {ep.path}
                          </a>
                        ) : (
                          <code className="text-foreground">{ep.path}</code>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{ep.methodOrType}</td>
                      <td className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                        {ep.purpose}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* FAQ & Privacy/Compliance */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="surface space-y-4 p-6">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-foreground" aria-hidden="true" />
              <h2 className="font-seal-heading text-lg font-semibold text-foreground">
                {isZh ? "隐私与安全架构" : "Zero-Upload Privacy Architecture"}
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {isZh
                ? "远程 MCP 与 REST 接口只进行纯内存无状态矢量渲染，不记录、不保存任何企业或个人印章。浏览器网页端与本地 stdio MCP 均在本机直接处理 PDF，原始合同文档永不离开你的设备。"
                : "Remote MCP and REST routes render vectors statelessly in memory without storing seal data. Both browser PDF stamping and local stdio MCP process PDF documents strictly on-device."}
            </p>
          </div>

          <div className="surface space-y-4 p-6">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-foreground" aria-hidden="true" />
              <h2 className="font-seal-heading text-lg font-semibold text-foreground">
                {isZh ? "合规使用边界" : "Authorized Use & Compliance"}
              </h2>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {isZh
                ? "Easy Seal 用于视觉印章样式设计、实体印章激光打样与经授权的内部电子用印预览；不提供持牌 CA 数字证书或 eIDAS / ZertES 法定合格签章效力，严禁伪造国家机关或他人印章。"
                : "Easy Seal is built for visual stamp design, laser-engraved stamp prototyping, and authorized internal document workflows. It does not issue CA certificates or eIDAS / ZertES qualified signatures."}
            </p>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-seal-heading text-2xl font-semibold tracking-tight text-foreground">
            {isZh ? "常见问题" : "Frequently Asked Questions"}
          </h2>
          <div className="space-y-3">
            {faqs.map((item) => (
              <details key={item.q} className="surface group p-4" open>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-foreground sm:text-base">
                  <span>{item.q}</span>
                </summary>
                <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
