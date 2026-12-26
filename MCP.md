# Easy Seal AI / MCP / Agent Skill 接入指南

在线接入文档：[https://seal.oncebench.com/ai](https://seal.oncebench.com/ai) | [English Docs](https://seal.oncebench.com/en/ai)

Easy Seal 已在同一个项目内提供全协议 AI 接入能力，无需 Docker、可直接在 **Cloudflare Workers Free 计划**上与官网静态资源一起部署上线：

1. **远程 Streamable HTTP MCP（通用免安装，多端通吃）**：`https://seal.oncebench.com/mcp`
   - 支持 **ChatGPT（含 Apps SDK 内嵌预览卡片）、Claude Code、Cursor、Antigravity（反重力）、Codex、DeepSeek Harness**。
   - 在 Cloudflare Worker 内直接输出矢量 SVG（支持 `mirror: true` 激光镜像）、1:1 毫米 DXF、预览卡片与 `seal.oncebench.com/seal-editor?preset=...` 一键精调链接。
2. **本地 `stdio` 模式（直接生成透明 PNG + 离线给本地 PDF 盖章）**：`npm run mcp:stdio`
   - 适合 **Claude Code、Cursor、Antigravity、DeepSeek Harness**，本地调用 `canvas` + `pdf-lib`，文件不上传服务器。
3. **Agent Skill（`SKILL.md` + Plugin / Marketplace）**：`skills/easy-seal/SKILL.md`
   - 一键安装：`npx skills add youyinian288/easy-seal-opensource`
   - 在线地址：`https://seal.oncebench.com/skill.md` 与 `https://seal.oncebench.com/.well-known/skills/index.json`
   - 仓库内附带 `.mcp.json`、`.claude-plugin/plugin.json`、`.claude-plugin/marketplace.json`、`server.json`。
4. **OpenAPI 3.1 + 无状态 HTTP REST + Discovery + WebMCP**：
   - OpenAPI 3.1：`https://seal.oncebench.com/openapi.json`（可直接导入 Custom GPT Actions、Dify、Coze、n8n、LangChain）
   - MCP Server Card：`https://seal.oncebench.com/.well-known/mcp/server-card.json`
   - A2A Agent Card：`https://seal.oncebench.com/.well-known/agent-card.json`
   - 浏览器 WebMCP：在支持 `navigator.modelContext` 的浏览器中自动注册 `easy_seal_list_templates`、`easy_seal_create_seal`、`easy_seal_open_editor`。

---

## 提供哪些 MCP 工具、资源与提示词？

| 工具名 | 远程 HTTP | 本地 `stdio` | 说明 |
| --- | :---: | :---: | --- |
| `list_seal_templates` | ✅ | ✅ | 按语言（`zh-CN`/`zh-TW`/`ja`/`ko`/`en`/`de`/`fr`）、形状、关键词查询内置印章模板 |
| `create_seal` | ✅ | ✅ | 生成电子印章（支持 `mirror: true` 水平镜像）：远程免费返回矢量 SVG、在线精调链接与预览卡片（携带 Web Pro Token 时附带 DXF 链接）；本地直接返回透明 PNG 并可保存文件 |
| `export_seal_dxf` | ✅ (Pro) | ✅ (Pro) | 生成 1:1 物理毫米比例的 AutoCAD R12 (`AC1009`) DXF，适配 LightBurn / RDWorks 激光刻章（需 Web Pro Bearer Token / `EASY_SEAL_PRO_TOKEN`） |
| `get_editor_link` | ✅ | ✅ | 生成带预设参数的 `seal.oncebench.com` 编辑器直链 |
| `stamp_pdf` | ❌ | ✅ | 直接读取本地 PDF，将印章盖到指定页码与位置并导出新 PDF（全程离线） |

### MCP Resources
- `ui://easyseal/preview.html`：ChatGPT / Antigravity 预览卡片（`text/html+skybridge`）
- `easyseal://guide`：工具、7 语种物理毫米尺寸与合规边界指南（`text/markdown`）
- `easyseal://templates`：7 种语言全部内置印章模板 JSON 索引（`application/json`）

### MCP Prompts
- `create_company_seal`、`create_personal_seal`、`create_approval_table_stamp`、`stamp_contract_pdf`

---

## 无状态 HTTP / OpenAPI 端点

- `GET /api/mcp/health` — 健康检查与全部 discovery 路径
- `GET /api/mcp/templates?locale=zh-CN&shape=circle&query=...` — 查询模板 JSON
- `GET | POST /api/mcp/create` — 生成印章 JSON（免费返回 `svg`、`svgUrl`、`editorUrl`；携带 Web Pro Bearer Token 时附带 `dxfUrl`）
- `GET /api/mcp/render.svg?preset=...&mirror=1` — 直出矢量 SVG（`mirror=1` 激光镜像，免费）
- `GET /api/mcp/render.dxf?preset=...` — 直出 1:1 毫米 AutoCAD R12 DXF（需 Web Pro `Authorization: Bearer <token>`）

---

## 各客户端配置方法

### 1. ChatGPT（Remote MCP + Apps SDK 预览卡片）
1. 打开 ChatGPT → **Settings → Connectors**，开启 **Developer Mode**。
2. 点击 **Create**，填写：
   - **MCP Server URL**: `https://seal.oncebench.com/mcp`
   - **Authentication**: `None`（无需登录）
3. 在对话中直接说：“帮我做一个『北京示例科技有限公司』的圆形合同专用章”。ChatGPT 调用 `create_seal` 后，会在聊天框中渲染可一键下载 SVG / 透明 PNG 和跳转网页版的预览卡片。

---

### 2. Claude Code

**方式 A：直接连远程（免安装）**
```bash
claude mcp add --transport http easy-seal https://seal.oncebench.com/mcp
```

**方式 B：本地 `stdio`（支持直出 PNG 与本地 PDF 盖章）**
```bash
claude mcp add easy-seal -- npx --prefix /path/to/easy-seal-opensource tsx /path/to/easy-seal-opensource/mcp/stdio.ts
```

---

### 3. Cursor

在 `~/.cursor/mcp.json`（全局）或项目 `.cursor/mcp.json` 中二选一：

**远程 HTTP：**
```json
{
  "mcpServers": {
    "easy-seal": {
      "url": "https://seal.oncebench.com/mcp"
    }
  }
}
```

**本地 `stdio`（支持 PNG 与 PDF 盖章）：**
```json
{
  "mcpServers": {
    "easy-seal-local": {
      "command": "npm",
      "args": ["--silent", "--prefix", "/path/to/easy-seal-opensource", "run", "mcp:stdio"]
    }
  }
}
```

---

### 4. Antigravity（反重力）

在 MCP Server 配置中添加（支持渲染 `ui://easyseal/preview.html` 交互组件）：

**远程 HTTP：**
```json
{
  "mcpServers": {
    "easy-seal": {
      "serverUrl": "https://seal.oncebench.com/mcp"
    }
  }
}
```

**本地 `stdio`：**
```json
{
  "mcpServers": {
    "easy-seal-local": {
      "command": "npm",
      "args": ["--silent", "--prefix", "/path/to/easy-seal-opensource", "run", "mcp:stdio"]
    }
  }
}
```

---

### 5. DeepSeek Harness / 其他 MCP 客户端

支持标准 MCP Streamable HTTP 或 `stdio` 的客户端均可用同一配置：
- **Streamable HTTP Endpoint**: `https://seal.oncebench.com/mcp`
- **健康检查**: `GET https://seal.oncebench.com/api/mcp/health`
- **Local stdio Command**: `npm --silent --prefix /path/to/easy-seal-opensource run mcp:stdio`

---

## 本地调试与部署

```bash
# 1. 构建静态网站（out/）
npm run build

# 2. 本地用 Wrangler 同时启动静态页 + /mcp Worker（http://localhost:8788/mcp）
npm run preview:cloudflare

# 3. 打包校验 & 部署到 Cloudflare Workers（Free 计划可用）
npm run deploy:cloudflare:dry-run
npm run deploy:cloudflare
```

> 说明：本工具用于电子印章样式设计与内部文档签章预览，不提供法定 CA 电子签章认证。
