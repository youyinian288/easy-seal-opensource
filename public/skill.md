---
name: easy-seal
description: "Create electronic seals, company chops, personal name stamps, dynamic PDF approval/date/table stamps, and AutoCAD R12 DXF laser engraving files via Easy Seal MCP, OpenAPI/REST, or pre-filled web editor URLs. Supports 7 locales (zh-CN, zh-TW, ja, ko, en, de, fr): 公司公章、合同章、财务章、发票章、个人私章、骑缝章、红章抠图, 台灣公司大小章、統一發票章, 香港 Company Chop, 電子印鑑・認印・角印・日付印, 전자도장・법인인감, Kontierungsstempel・Firmenstempel, cachet entreprise・SIRET/APE, dynamic PDF stamp, and offline local PDF stamping."
---

# Easy Seal — Electronic Seal, Stamp & Local PDF Stamping Skill

Easy Seal (`https://seal.oncebench.com`) is a free, zero-signup electronic seal generator and 100% local PDF stamper supporting 7 languages (`zh-CN`, `zh-TW`, `ja`, `ko`, `en`, `de`, `fr`).

> **Privacy & Legal Boundary**:
> - **Privacy**: PDF documents are processed strictly on-device (browser or local `stdio` MCP) and never uploaded to any server.
> - **Compliance**: Easy Seal produces visual electronic seals, rubber-stamp engraving vectors, and internal approval/document stamps. It does **not** issue licensed CA digital certificates or eIDAS / ZertES / statutory qualified electronic signatures. Do not forge government, judicial, or third-party seals.

---

## 4 Integration Paths (Choose Best Fit)

1. **Remote Streamable HTTP MCP (Zero-Install, Preferred for Chat/IDE Agents)**
   - Endpoint: `https://seal.oncebench.com/mcp`
   - Tools: `list_seal_templates`, `create_seal`, `export_seal_dxf`, `get_editor_link`
   - Resources: `ui://easyseal/preview.html` (ChatGPT/MCP Apps interactive card), `easyseal://guide`, `easyseal://templates`
   - Prompts: `create_company_seal`, `create_personal_seal`, `create_approval_table_stamp`, `stamp_contract_pdf`
   - Ideal for generating vector SVG seals, 1:1 mm AutoCAD R12 DXF laser files, and pre-filled web editor URLs without installing dependencies.

2. **Local `stdio` MCP (Direct Transparent PNG + Offline Local PDF Stamping)**
   - Command: `npm --silent --prefix /path/to/easy-seal run mcp:stdio` (from repo `https://github.com/youyinian288/easy-seal-opensource`)
   - Adds local-only `outputPath` file saving on `create_seal` / `export_seal_dxf`, direct transparent PNG image output (`image/png`), and `stamp_pdf` (embeds PNG stamps directly into local PDFs via `pdf-lib` with rotation & `CropBox` support).

3. **Stateless HTTP / OpenAPI 3.1 (Custom GPT Actions, Dify, Coze, n8n, scripts)**
   - OpenAPI Spec: `https://seal.oncebench.com/openapi.json`
   - `GET https://seal.oncebench.com/api/mcp/health` — health & discovery links
   - `GET https://seal.oncebench.com/api/mcp/templates?locale=zh-CN&shape=circle&query=...` — search built-in templates
   - `POST https://seal.oncebench.com/api/mcp/create` (or `GET` with query params) — returns `{ name, shape, width, height, physicalWidthMm, physicalHeightMm, editorUrl, svgUrl, svg }` (`dxfUrl` included with Web Pro Bearer auth)
   - `GET https://seal.oncebench.com/api/mcp/render.svg?preset=<base64url>&mirror=1` — direct vector SVG (`mirror=1` flips horizontally for physical stamp engraving)
   - `GET https://seal.oncebench.com/api/mcp/render.dxf?preset=<base64url>` — direct 1:1 mm AutoCAD R12 (`AC1009`) DXF for LightBurn / RDWorks / laser engravers (requires Web Pro `Authorization: Bearer <token>`)

4. **Pre-Filled Web Editor Handoff (Interactive Fine-Tuning & Browser PDF Stamping)**
   - Call `get_editor_link` or `create_seal` to obtain `editorUrl` (`https://seal.oncebench.com/<locale>/seal-editor?preset=...`).
   - Users can fine-tune layout in the browser, export 300/600/1200 DPI transparent PNGs, extract red/blue/black stamps from photos (`/stamp-background-remover`), stamp single or multi-page PDFs with Multiply ink blend, apply cross-page seals (骑缝章 / 契印 / 간인), or batch-stamp PDFs into a ZIP.

---

## Standard Workflow

1. **Discover templates** first when the user wants a regional or standard style:
   - Call `list_seal_templates` with `locale` (`zh-CN` | `zh-TW` | `ja` | `ko` | `en` | `de` | `fr`), optional `shape`, and optional `query`.
2. **Generate the seal**:
   - Call `create_seal` passing either `templateId` + `locale` + overrides (`mainText`, `subText`, `code`, `date`, `color`, `fontFamily`, etc.), or specify `shape` + fields directly.
   - For physical rubber-stamp laser engraving, set `mirror: true` in `create_seal` for free mirrored SVG, or call `export_seal_dxf` (Web Pro Bearer token / `EASY_SEAL_PRO_TOKEN` required) for 1:1 mm AutoCAD R12 DXF output.
3. **Deliver results clearly**:
   - Always include the `editorUrl` so the user can interactively adjust, export high-DPI PNG, or stamp local PDFs in the browser.
   - Include `svgUrl` (and `dxfUrl` if CAD/engraving is needed).
   - If running locally via `stdio` and the user wants a PDF stamped on disk, call `stamp_pdf` with `pdfPath`, `outputPath`, `pages` (`"last"` | `"first"` | `"all"` | `[1, 2]`), `xRatio`, `yRatio`, and `sealWidthMm`.

---

## Parameter Reference

| Field | Type | Values / Range | Notes |
| --- | --- | --- | --- |
| `locale` | enum | `zh-CN`, `zh-TW`, `ja`, `ko`, `en`, `de`, `fr` | Default `zh-CN` |
| `templateId` | int | `>= 0` | From `list_seal_templates` |
| `shape` | enum | `circle`, `oval`, `square`, `rectangle`, `triangle` | Seal geometry |
| `name` | string | max 120 chars | Display name & filename |
| `mainText` | string | max 120 chars | Company name, personal name, or stamp header |
| `subText` | string | max 120 chars | e.g. `合同专用章`, `APPROVED`, `EINGEGANGEN` |
| `code` | string | max 80 chars | Security/credit code along lower arc or bottom |
| `date` | string | max 80 chars | Date string, tax ID, or serial number |
| `color` / `borderColor` | hex | `#c52d2c`, `#bc392a`, `#235598`, etc. | Hex color |
| `fontFamily` | string | `SimSun`, `SimHei`, `KaiTi`, `EBAS`, `Arial`, etc. | `EBAS` loads XiaoZhuan seal-script font |
| `centerIcon` | enum | `star`, `none` | Five-pointed star or none |
| `carvingStyle` | enum | `yang`, `yin` | 朱文阳刻 (`yang`) or 白文阴刻 (`yin`) |
| `frameStyle` | enum | `single`, `outerBorder`, `grid` | Square/rectangle border style |
| `distressed` | boolean | `true` / `false` | Vintage ink texture (Canvas/PNG editor) |
| `mirror` | boolean | `true` / `false` | Horizontal mirror in SVG for laser engraving |
| `width` / `height` | number | `80`–`1000` | Canvas px dimensions |
| `borderWidth` | number | `1`–`40` | Border stroke px |
| `physicalWidthMm` / `physicalHeightMm` | number | `5`–`200` | 1:1 physical mm size |
| `tableRows` | array | `[{ label, value }]` (max 12) | Structured rows for `rectangle` table stamps |

---

## Regional Presets & Physical Dimensions Quick Guide

- **简体中文 (`zh-CN`)**:
  - 公司公章: `circle`, 42mm, `#c52d2c`, `centerIcon: "star"`, `SimSun`, 13-digit or 18-digit `code`
  - 合同专用章 / 财务专用章: `circle`, 38–42mm, `subText: "合同专用章"`
  - 发票专用章: `oval`, 40×30mm, `subText: "发票专用章"`, `date` = unified social credit code
  - 个人私章 / 篆刻印: `square`, 18–20mm, `fontFamily: "EBAS"`, `carvingStyle: "yang"` or `"yin"`, `frameStyle: "grid"` or `"single"`
- **繁體中文 (`zh-TW`)**:
  - 台灣公司大章: `square`, 8分 (24mm) / 9分 (27mm) / 1吋 (30mm)
  - 負責人小章: `square`, 5分 (15mm) / 6分 (18mm)
  - 統一發票專用章: `oval` or `rectangle` with 統一編號 (`date`)
  - 香港公司小圓章 (Company Chop): `circle`, 22mm, `#235598` or `#c52d2c`
  - 香港條形簽名章 (Authorized Signature): `rectangle`, `For and on behalf of ...`
- **日本語 (`ja`)**:
  - 認印・丸印 (`mitomein`): `circle`, 10.5–12mm
  - 日付印・データ印 (`date-stamp`): `circle`, 15–21mm
  - 会社角印 (`kakuin`): `square`, 21–24mm
- **한국어 (`ko`)**:
  - 법인인감 / 회사직인: `circle` or `square`, 18–24mm
  - 성명인: `circle` or `square`, 15–18mm
- **English (`en`)**:
  - Dynamic Approval / AEC Submittal / AP Coding Stamp: `rectangle` with `tableRows` (e.g., `APPROVED`, `BY`, `DATE`, `JOB #`), `#235598` or `#c52d2c`
- **Deutsch (`de`)**:
  - Kontierungsstempel / Eingangsstempel / Firmenstempel: `rectangle` with `tableRows` (`Konto`, `Kostenstelle`, `Betrag`, `Freigabe`)
- **Français (`fr`)**:
  - Cachet commercial / Tampon dateur / Code APE 2027: `rectangle` (`SIRET`, `RCS`, `APE`, `TVA`) or `circle` (`BON POUR ACCORD`, `REÇU LE`)
