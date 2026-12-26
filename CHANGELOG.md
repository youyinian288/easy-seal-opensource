# Changelog

All notable changes to **Easy Seal (Web Open-Source Edition)** are documented in this file.

## [Unreleased] - 2026-12-26

### Added
- **7-Language Studio UI Redesign**: Full support for `zh-CN`, `zh-TW`, `en`, `ja`, `ko`, `de`, and `fr` with compressed 512px previews and minimal editorial layout.
- **Expanded Seal & Guofeng Rendering**: Bilingual dual-ring seals, custom center logo upload, shaped borders/banners, serrated/foil rendering, 3-channel distressed ink aging, organic stone frames, and bamboo/plum/cloud/wave art motifs.
- **Stamp Background Remover**: Dedicated localized cutout tool (`/stamp-background-remover`) across 6 locales for extracting real-world stamps from photos.
- **Exact Physical mm PNG Export & Self-Hosted PDF.js Worker**: True 1:1 millimeter dimensions with embedded PNG DPI metadata and zero external CDN worker fetches.
- **AI / MCP / Agent Skill Ecosystem**: Local `stdio` MCP (`mcp/stdio.ts`) with full PNG/DXF/`stamp_pdf` unlocked, plus `skills/easy-seal/SKILL.md`, `server.json`, `glama.json`, and `MCP.md`.

### Changed
- **Open-Source Core Packaging**: Unlocked all local features (unlimited saved seals, 150–1200 DPI PNG, SVG/DXF export, cross-page seals, Bates/AS9102, vector-safe PDF flattening, and batch ZIP stamping); removed Stripe checkout, private cloud sync endpoints, Cloudflare Worker deployment config, and SEO/marketing guide landing pages.
