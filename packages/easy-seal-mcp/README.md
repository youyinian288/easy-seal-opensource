# easy-seal-mcp

**100% Local Model Context Protocol (MCP) Server for [Easy Seal](https://seal.oncebench.com/)** — generate electronic seals, company chops, dynamic approval stamps, 1:1 physical-scale AutoCAD R12 DXF files, and stamp local PDFs offline across **7 locales** (`zh-CN`, `zh-TW`, `ja`, `ko`, `en`, `de`, `fr`) with **zero server uploads**.

- **Web App (Free · Zero Uploads · Offline PWA)**: [简体中文主站](https://seal.oncebench.com/) · [English](https://seal.oncebench.com/en) · [繁體中文（台灣/香港）](https://seal.oncebench.com/zh-tw) · [日本語](https://seal.oncebench.com/ja)
- **Popular Templates**: [Company Seal Maker (40/42mm)](https://seal.oncebench.com/templates/company-seal) · [APPROVED/PAID Stamps](https://seal.oncebench.com/en/templates/dynamic-approval-stamp) · [Japanese Mitomein/Kakuin](https://seal.oncebench.com/ja/templates/mitomein) · [Taiwan Company Chop](https://seal.oncebench.com/zh-tw/templates/taiwan-company-seal)
- **Remote Streamable HTTP MCP (No Install)**: `https://seal.oncebench.com/mcp`
- **Source Code (MIT)**: [youyinian288/easy-seal-opensource](https://github.com/youyinian288/easy-seal-opensource)

---

## Quick Start (`npx`)

### Claude Code
```bash
claude mcp add easy-seal -- npx -y easy-seal-mcp
```

### Cursor / Windsurf / Antigravity / Claude Desktop
Add to your MCP configuration (`~/.cursor/mcp.json` or `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "easy-seal": {
      "command": "npx",
      "args": ["-y", "easy-seal-mcp"]
    }
  }
}
```

Or connect without installing anything via the hosted Streamable HTTP endpoint:

```json
{
  "mcpServers": {
    "easy-seal-remote": {
      "url": "https://seal.oncebench.com/mcp"
    }
  }
}
```

---

## Exposed MCP Tools

| Tool | Description |
| --- | --- |
| `list_seal_templates` | Browse built-in seal templates across 7 locales (`zh-CN`, `zh-TW`, `ja`, `ko`, `en`, `de`, `fr`) by shape or keyword |
| `create_seal` | Render a customizable electronic seal as vector SVG (with optional `mirror: true` for laser engraving), transparent PNG (when optional `canvas` is available), and a pre-filled `seal.oncebench.com` editor link |
| `export_seal_dxf` | Generate 1:1 physical millimeter AutoCAD R12 (`AC1009`) DXF for LightBurn / RDWorks laser engraving |
| `get_editor_link` | Generate a deep link to the browser-local editor with encoded preset parameters |
| `stamp_pdf` | Stamp a local PDF file offline (handling 90°/180°/270° rotated scan pages and CropBox alignment) and write the stamped PDF to disk |

### Security & Path Sandboxing
By default, file reads/writes in `writeOutputFile` and `stamp_pdf` are restricted to `process.cwd()` (or `EASY_SEAL_MCP_WORKDIR`). Set `EASY_SEAL_MCP_ALLOW_ANY_PATH=1` only if you explicitly want to allow paths outside the working directory.

> **Compliance Notice:** Easy Seal is designed for layout previews, internal approvals, laser-engraving preparation, and authorized everyday electronic stamping. It is not a licensed Certificate Authority (CA) digital signature platform.

## License

MIT © [XUXING / OnceBench](https://oncebench.com/)
