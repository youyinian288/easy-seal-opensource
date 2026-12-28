<div align="center">

# Easy Seal

**100% Browser-Local Electronic Stamp Maker & PDF Stamper · Offline PWA · MCP & Agent Skill**  
**100% 浏览器本地运行的开源电子印章制作与 PDF 盖章工具 · 离线 PWA · MCP & Agent Skill**  
**100% ブラウザ完結の電子印鑑メーカー＆PDF 押印ツール · オフライン PWA · MCP & Agent Skill**

[English](#english) | [简体中文](#简体中文) | [日本語](#日本語)

[![Live Demo](https://img.shields.io/badge/Live%20Demo-seal.oncebench.com-CA2C1D?logo=googlechrome&logoColor=white)](https://seal.oncebench.com/)
[![Easy Seal MCP server](https://glama.ai/mcp/servers/youyinian288/easy-seal-opensource/badges/score.svg)](https://glama.ai/mcp/servers/youyinian288/easy-seal-opensource)
[![CI](https://github.com/youyinian288/easy-seal-opensource/actions/workflows/ci.yml/badge.svg)](https://github.com/youyinian288/easy-seal-opensource/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org/)
[![Languages](https://img.shields.io/badge/i18n-7%20Languages-orange.svg)](#english)
[![iOS App](https://img.shields.io/badge/iOS%20App-App%20Store-0D96F6?logo=apple&logoColor=white)](https://apps.apple.com/app/id1539241240)

</div>

---

<a id="english"></a>

## English

### Overview

**Easy Seal** is a privacy-first, no-signup, watermark-free **electronic stamp maker & PDF stamper** that runs **100% locally in your browser**. All stamp rendering, photo background removal, PDF stamping, cross-page edge sealing, and batch ZIP export happen on-device using HTML5 Canvas, self-hosted `pdf.js`, `pdf-lib`, and `IndexedDB` — **zero server uploads**.

### Live Demo

- **English Home (Online Stamp Maker)**: [https://seal.oncebench.com/en](https://seal.oncebench.com/en)
- **Popular Templates**: [APPROVED / PAID / RECEIVED Stamps](https://seal.oncebench.com/en/templates/dynamic-approval-stamp) · [Company Seal Maker](https://seal.oncebench.com/en/templates/company-seal) · [Medical & Doctor Stamps](https://seal.oncebench.com/en/templates/medical-stamp) · [US LLC Seal Maker](https://seal.oncebench.com/en/llc-seal)
- **PDF Stamper**: [https://seal.oncebench.com/en/pdf](https://seal.oncebench.com/en/pdf)
- **Image & Logo to Transparent Stamp**: [https://seal.oncebench.com/en/stamp-background-remover](https://seal.oncebench.com/en/stamp-background-remover)
- **All 7 Locales**: [English](https://seal.oncebench.com/en) · [简体中文](https://seal.oncebench.com/) · [繁體中文](https://seal.oncebench.com/zh-tw) · [日本語](https://seal.oncebench.com/ja) · [한국어](https://seal.oncebench.com/ko) · [Deutsch](https://seal.oncebench.com/de) · [Français](https://seal.oncebench.com/fr)

### Key Features

- **100% Local & Offline PWA**: Zero PDF or stamp uploads; automatic Service Worker (`sw.js`) for offline use plus optional Chrome/Edge local folder mirroring.
- **Multi-Shape & Traditional Seal Engine**: Round, oval, square, rectangular, and triangular stamps; bilingual dual-ring seals, custom center logos, serrated/foil borders, organic stone frames, Guofeng motifs (bamboo/plum/cloud/wave), 3-channel distressed ink aging, and bundled CNS11643 seal-script font slices.
- **1:1 Physical Scale & Vector Exports**: Exact millimeter/inch sizing; open-source edition unlocks **150 / 300 / 600 / 1200 DPI** transparent PNGs (with embedded DPI metadata), **SVG**, and **1:1 mm AutoCAD R12 DXF** for laser engraving.
- **Photo Stamp Background Remover**: Extract real-world ink stamps from photos or scans directly in the browser.
- **Full Local PDF Stamping Workflow**: Drag/scale/rotate stamps, handwritten signature pad, multi-page **cross-page seals**, Bates numbering, AS9102 inspection balloons, vector-safe PDF flattening, and batch PDF stamping to ZIP.
- **7 Authentic Locales**: `en`, `zh-CN`, `zh-TW`, `ja`, `ko`, `de`, `fr`.

### AI / MCP / Agent Skill

- **AI Integration Guide**: [https://seal.oncebench.com/en/ai](https://seal.oncebench.com/en/ai)
- **Hosted Remote MCP (Streamable HTTP)**: `https://seal.oncebench.com/mcp`
- **Install Agent Skill (`SKILL.md`)**: `npx skills add youyinian288/easy-seal-opensource` (see [`skills/easy-seal/SKILL.md`](./skills/easy-seal/SKILL.md))
- **Local Offline `stdio` MCP**: `npm run mcp:stdio` (full PNG, 1:1 mm DXF, and local `stamp_pdf` unlocked; see [`MCP.md`](./MCP.md))
- **Glama MCP Directory**:
  - [Easy Seal MCP Server on Glama](https://glama.ai/mcp/servers/youyinian288/easy-seal-opensource) — browse server tools, check its quality score, or test online with [MCP Inspector](https://glama.ai/mcp/inspector)
  - [Easy Seal Remote MCP Connector on Glama](https://glama.ai/mcp/connectors/io.github.youyinian288/easy-seal) (`A` rating, 4 tools)

  [![Easy Seal MCP server](https://glama.ai/mcp/servers/youyinian288/easy-seal-opensource/badges/score.svg)](https://glama.ai/mcp/servers/youyinian288/easy-seal-opensource) [![Easy Seal MCP connector](https://glama.ai/mcp/connectors/io.github.youyinian288/easy-seal/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.youyinian288/easy-seal)

### Quick Start

```bash
git clone https://github.com/youyinian288/easy-seal-opensource.git
cd easy-seal-opensource
npm install
npm run dev      # http://localhost:3001
npm test         # Run core unit tests
npm run build    # Static export to out/ with offline sw.js
```

---

<a id="简体中文"></a>

## 简体中文

### 项目简介

**Easy Seal** 是一个 **100% 浏览器本地运行、免登录、无水印、可离线使用** 的开源电子印章制作与 PDF 盖章工具。所有印章绘制、实拍红章抠图、PDF 拖拽盖章、多页骑缝章与批量打包导出均基于 HTML5 Canvas、自托管 `pdf.js`、`pdf-lib` 与本地 `IndexedDB` 在设备端完成，**文件绝不上传服务器**。

### 在线演示

- **简体中文主站（电子章在线生成器）**：[https://seal.oncebench.com/](https://seal.oncebench.com/)
- **热门专题与教程**：[公司公章生成器（40/42mm）](https://seal.oncebench.com/templates/company-seal) · [公章标准尺寸对照表](https://seal.oncebench.com/guides/seal-size-guide) · [Word/WPS 透明公章教程](https://seal.oncebench.com/guides/word-wps-transparent-seal)
- **繁體中文（台灣 / 香港）**：[https://seal.oncebench.com/zh-tw](https://seal.oncebench.com/zh-tw)（[台灣公司大小章](https://seal.oncebench.com/zh-tw/templates/taiwan-company-seal) · [香港 Company Chop](https://seal.oncebench.com/zh-tw/templates/hong-kong-company-chop)）
- **PDF 本地盖章 & 骑缝章**：[https://seal.oncebench.com/pdf](https://seal.oncebench.com/pdf)
- **红章抠图 / 扣章在线去底色**：[https://seal.oncebench.com/stamp-background-remover](https://seal.oncebench.com/stamp-background-remover)

### 核心特性

- **零上传隐私 & 离线 PWA**：无云端后端、无追踪统计；静态构建自动生成离线 `sw.js`，断网同样可用，并支持 Chrome / Edge 本地磁盘目录自动镜像备份。
- **多形态印章 & 国风篆刻引擎**：支持圆/椭圆/方/矩形/三角形；支持双语双环章、自定义中心 Logo、锯齿/烫金效果、有机石框、竹梅云水国风纹饰、3 通道斑驳印泥做旧与内置小篆字体（朱文/白文）。
- **1:1 物理毫米尺寸 & 全量导出**：开源版全面解锁 **150 / 300 / 600 / 1200 DPI** 高清透明 PNG（写入物理 DPI 元数据）、**SVG** 矢量图与 **1:1 激光雕刻 DXF**。
- **照片印章抠图去底**：内置本地图像去背引擎，自动分离纸面背景提取透明印迹。
- **PDF 本地盖章、骑缝章与批量处理**：支持多页 PDF 盖章、手写签名板、**多页骑缝章**、Bates 编号、AS9102 气泡标注、向量无损扁平化防删及多份 PDF 批量盖章打包 ZIP。
- **7 国语言深度本土化模板**：涵盖中国大陆公章/合同/发票/财务/国风闲章、台湾大小章/民国年、香港 Company Chop、欧美 AEC/AP 表格章、日本认印/和历日付印、韩国法人印鉴、德法企业章。

### AI / MCP / Agent Skill 接入

- **官方 AI 接入页**：[https://seal.oncebench.com/ai](https://seal.oncebench.com/ai)
- **远程 Streamable HTTP MCP**：`https://seal.oncebench.com/mcp`
- **安装 Agent Skill**：`npx skills add youyinian288/easy-seal-opensource`
- **本地离线 `stdio` MCP**：`npm run mcp:stdio`（直出透明 PNG、1:1 mm DXF 与本地 `stamp_pdf`，详见 [`MCP.md`](./MCP.md)）

---

<a id="日本語"></a>

## 日本語

### 概要

**Easy Seal** は、**100% ブラウザ内ローカル動作・登録不要・透かしなし** で使えるオープンソースの **電子印鑑作成＆PDF 押印ツール** です。印影の描画、実物ハンコ写真の背景透過、PDF への押印・契印（割り印）・一括 ZIP 出力まですべて端末内で完結し、**ファイルは外部サーバーへ一切送信されません**。

### オンラインデモ

- **日本語版トップ**：[https://seal.oncebench.com/ja](https://seal.oncebench.com/ja)
- **人気テンプレート**：[認印・丸印](https://seal.oncebench.com/ja/templates/mitomein) · [会社角印](https://seal.oncebench.com/ja/templates/kakuin) · [令和日付印](https://seal.oncebench.com/ja/templates/date-stamp) · [Excel・Word 貼り付け](https://seal.oncebench.com/ja/templates/excel-word-stamp)
- **PDF ローカル押印**：[https://seal.oncebench.com/ja/pdf](https://seal.oncebench.com/ja/pdf)
- **印鑑透過（実物印影の背景透過）**：[https://seal.oncebench.com/ja/stamp-background-remover](https://seal.oncebench.com/ja/stamp-background-remover)

### 主な機能

- **サーバー非送信・オフライン PWA**：Canvas + 自社ホスト `pdf.js` + `pdf-lib` + `IndexedDB` で完結。初回読み込み後はオフラインでも利用可能です。
- **日本式ビジネス印鑑＆7 言語テンプレート**：認印・会社角印・和暦日付印（令和対応）・横判・承認印をはじめ、中国・台湾・香港・韓国・欧米（英・独・仏）の実務テンプレートを収録。
- **実寸 mm 指定＆高解像度出力**：オープンソース版では **150〜1200 DPI** 透過 PNG、**SVG**、レーザー彫刻用 **1:1 mm DXF** 出力をすべて開放。
- **PDF 押印・契印・手書きサイン・一括 ZIP**：実寸 mm 配置、乗算合成、フラット化（印影固定）、複数 PDF の一括押印に対応。
- **MCP / Agent Skill 対応**：`npx skills add youyinian288/easy-seal-opensource` および `npm run mcp:stdio` に対応（詳細は [`MCP.md`](./MCP.md)）。

---

## Project Structure / 项目结构

```text
easy-seal-opensource/
├── src/
│   ├── app/              # Next.js 15 App Router (7 locales, editor, PDF, templates, remover, AI, settings)
│   ├── components/       # Core UI components (seal-editor / pdf-signer / pdf / home / shared)
│   ├── lib/              # Seal canvas, SVG/DXF export, PDF & batch engines, cutout, templates
│   ├── locales/          # 7 locale dictionaries (en / zh-CN / zh-TW / ja / ko / de / fr)
│   ├── mcp/              # MCP tools, resources, and prompts
│   └── store/            # Zustand stores (seals / pdf / settings / local-folder)
├── mcp/                  # Local offline stdio MCP server (node-canvas + pdf-lib)
├── skills/easy-seal/     # Agent Skill (SKILL.md)
├── scripts/              # Prebuild asset sync (pdfjs worker, previews, Service Worker)
└── tests/                # Core unit tests (PDF, seal render, batch ZIP, MCP, i18n, navigation)
```

---

## Related Projects / 相关项目 / 関連プロジェクト

- **EasySeal iOS / iPadOS / Mac Catalyst (GPL-3.0 Open Source)**: [youyinian288/EasySeal-ios-opensource](https://github.com/youyinian288/EasySeal-ios-opensource)
- **EasySeal Official App Store Edition**: [apps.apple.com/app/id1539241240](https://apps.apple.com/app/id1539241240) ([中文](https://apps.apple.com/cn/app/id1539241240) · [English](https://apps.apple.com/us/app/id1539241240) · [日本語](https://apps.apple.com/jp/app/id1539241240))
- **Security & Privacy Policy**: [SECURITY.md](SECURITY.md) · **Changelog**: [CHANGELOG.md](CHANGELOG.md) · **Contributing**: [CONTRIBUTING.md](CONTRIBUTING.md)

## License / 开源协议 / ライセンス

Licensed under the **[MIT License](LICENSE)**. Bundled seal-script font slices derive from CNS11643 (Taiwan Open Government Data License v1.0).
