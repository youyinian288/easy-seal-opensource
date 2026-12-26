import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  DEFAULT_SITE_URL,
  buildDxfRenderUrl,
  buildEditorUrl,
  buildSealFromPreset,
  buildSvgRenderUrl,
  normalizeSiteUrl,
  type SealPresetInput,
} from "../lib/seal-preset";
import { resolveSealForStamping } from "../lib/seal";
import { resolveSealPhysicalMm } from "../lib/seal-dimensions";
import { renderSealToDxf } from "../lib/seal-dxf";
import { renderSealToSvg } from "../lib/seal-svg";
import { getAllTemplates } from "../lib/seal-templates";
import type { LanguageCode } from "../store/useSettingStore";
import type { SealTemplate } from "../types";
import { PREVIEW_WIDGET_URI, buildPreviewWidgetHtml } from "./widget";

export interface LocalStampPdfInput {
  pdfPath: string;
  outputPath: string;
  seal?: SealTemplate;
  sealImagePath?: string;
  pages?: "last" | "first" | "all" | number[];
  xRatio?: number;
  yRatio?: number;
  sealWidthMm?: number;
}

export interface LocalStampPdfResult {
  outputPath: string;
  pageCount: number;
  stampedPages: number[];
}

export interface EasySealMcpOptions {
  siteUrl?: string;
  hasProAccess?: boolean;
  renderPng?: (seal: SealTemplate, scale?: number) => Promise<Uint8Array>;
  writeOutputFile?: (outputPath: string, data: Uint8Array | string) => Promise<string>;
  stampLocalPdf?: (input: LocalStampPdfInput) => Promise<LocalStampPdfResult>;
}

const localeEnum = z.enum(["zh-CN", "zh-TW", "ja", "ko", "en", "de", "fr"]);
const shapeEnum = z.enum(["circle", "oval", "square", "rectangle", "triangle"]);

const presetShapeFields = {
  templateId: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .describe("内置模板 ID，可先通过 list_seal_templates 查询。"),
  locale: localeEnum.optional().describe("模板语言区域，默认 zh-CN。"),
  shape: shapeEnum.optional().describe("印章形状：circle/oval/square/rectangle/triangle。"),
  name: z.string().max(120).optional().describe("印章名称（用于文件命名和预览标题）。"),
  mainText: z.string().max(120).optional().describe("主文字，如公司全称或姓名，例如“示例科技有限公司”。"),
  subText: z.string().max(120).optional().describe("副文字，如“合同专用章”、“财务专用章”。"),
  code: z.string().max(80).optional().describe("防伪编号/统一信用代码（弧形或底部文字）。"),
  date: z.string().max(80).optional().describe("日期或税号等附加文字。"),
  color: z
    .string()
    .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/)
    .optional()
    .describe("印章颜色（Hex，如 #c52d2c、#bc392a、#235598）。"),
  borderColor: z
    .string()
    .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/)
    .optional()
    .describe("边框颜色（Hex，默认与 color 一致）。"),
  fontFamily: z
    .string()
    .max(80)
    .optional()
    .describe("字体名称，如 SimSun（宋体）、SimHei（黑体）、KaiTi（楷体）、EBAS（小篆）。"),
  centerIcon: z.enum(["star", "none"]).optional().describe("中心图案：star（五角星）或 none。"),
  carvingStyle: z.enum(["yang", "yin"]).optional().describe("刻制风格：yang（朱文阳刻）或 yin（白文阴刻）。"),
  frameStyle: z
    .enum(["single", "outerBorder", "grid"])
    .optional()
    .describe("边框样式（方章/矩形章）：single、outerBorder 或 grid（古印界格）。"),
  distressed: z.boolean().optional().describe("是否启用做旧纹理效果（网页端/PNG 渲染生效）。"),
  width: z.number().min(80).max(1000).optional().describe("画布宽度（px），80-1000。"),
  height: z.number().min(80).max(1000).optional().describe("画布高度（px），80-1000。"),
  borderWidth: z.number().min(1).max(40).optional().describe("边框线宽（px），1-40。"),
  physicalWidthMm: z.number().min(5).max(200).optional().describe("物理宽度（毫米）。"),
  physicalHeightMm: z.number().min(5).max(200).optional().describe("物理高度（毫米）。"),
  tableRows: z
    .array(
      z.object({
        label: z.string().max(80),
        value: z.string().max(80),
      }),
    )
    .max(12)
    .optional()
    .describe("表格章的行数据（仅矩形章生效）。"),
};

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function formatCreateSealSummary(
  locale: LanguageCode | undefined,
  params: {
    name: string;
    shape: string;
    width: number;
    height: number;
    editorUrl: string;
    svgUrl: string;
    savedPath?: string;
  },
): string[] {
  const { name, shape, width, height, editorUrl, svgUrl, savedPath } = params;
  const dim = `${width}×${height}px`;
  switch (locale) {
    case "ko": {
      const lines = [
        `전자도장이 생성되었습니다: **${name}** (${shape}, ${dim})`,
        `- 웹 편집기 정밀 조정 / 고해상도 PNG 내보내기 / PDF 날인: ${editorUrl}`,
        `- 벡터 SVG 직접 링크: ${svgUrl}`,
      ];
      if (savedPath) lines.push(`- 로컬 파일 저장 완료: \`${savedPath}\``);
      return lines;
    }
    case "en": {
      const lines = [
        `Generated electronic stamp: **${name}** (${shape}, ${dim})`,
        `- Fine-tune in web editor / HD PNG export / local PDF stamping: ${editorUrl}`,
        `- Direct vector SVG link: ${svgUrl}`,
      ];
      if (savedPath) lines.push(`- Saved to local file: \`${savedPath}\``);
      return lines;
    }
    case "ja": {
      const lines = [
        `電子印鑑を生成しました：**${name}**（${shape}、${dim}）`,
        `- Web エディタで微調整 / 高解像度 PNG 出力 / PDF 押印：${editorUrl}`,
        `- ベクター SVG 直リンク：${svgUrl}`,
      ];
      if (savedPath) lines.push(`- ローカルファイルに保存しました：\`${savedPath}\``);
      return lines;
    }
    case "de": {
      const lines = [
        `Digitaler Stempel erstellt: **${name}** (${shape}, ${dim})`,
        `- Im Web-Editor anpassen / HD-PNG-Export / lokales PDF-Stempeln: ${editorUrl}`,
        `- Direkter Vektor-SVG-Link: ${svgUrl}`,
      ];
      if (savedPath) lines.push(`- Lokal gespeichert unter: \`${savedPath}\``);
      return lines;
    }
    case "fr": {
      const lines = [
        `Tampon numérique généré : **${name}** (${shape}, ${dim})`,
        `- Ajuster dans l'éditeur web / export PNG HD / tamponnage PDF local : ${editorUrl}`,
        `- Lien direct SVG vectoriel : ${svgUrl}`,
      ];
      if (savedPath) lines.push(`- Enregistré localement : \`${savedPath}\``);
      return lines;
    }
    case "zh-TW": {
      const lines = [
        `已生成電子印章：**${name}**（${shape}，${dim}）`,
        `- 網頁版精調 / 高清 PNG 匯出 / PDF 蓋章：${editorUrl}`,
        `- 向量 SVG 直連：${svgUrl}`,
      ];
      if (savedPath) lines.push(`- 已儲存至本機檔案：\`${savedPath}\``);
      return lines;
    }
    default: {
      const lines = [
        `已生成电子印章：**${name}**（${shape}，${dim}）`,
        `- 网页版精调 / 高清 PNG 导出 / PDF 盖章：${editorUrl}`,
        `- 矢量 SVG 直链：${svgUrl}`,
      ];
      if (savedPath) lines.push(`- 已保存到本地文件：\`${savedPath}\``);
      return lines;
    }
  }
}

function formatEditorLinkSummary(
  locale: LanguageCode | undefined,
  params: { name: string; editorUrl: string; svgUrl: string },
): string {
  const { name, editorUrl, svgUrl } = params;
  switch (locale) {
    case "ko":
      return [
        `**${name}** 웹 편집 링크가 생성되었습니다:`,
        `- 웹 편집기 열기: ${editorUrl}`,
        `- SVG 이미지 직접 링크: ${svgUrl}`,
      ].join("\n");
    case "en":
      return [
        `Generated links for **${name}**:`,
        `- Open web editor: ${editorUrl}`,
        `- Direct SVG link: ${svgUrl}`,
      ].join("\n");
    case "ja":
      return [
        `**${name}** のリンクを生成しました：`,
        `- Web エディタを開く：${editorUrl}`,
        `- SVG 画像直リンク：${svgUrl}`,
      ].join("\n");
    case "de":
      return [
        `Links für **${name}** erstellt:`,
        `- Web-Editor öffnen: ${editorUrl}`,
        `- Direkter SVG-Link: ${svgUrl}`,
      ].join("\n");
    case "fr":
      return [
        `Liens générés pour **${name}** :`,
        `- Ouvrir l'éditeur web : ${editorUrl}`,
        `- Lien direct SVG : ${svgUrl}`,
      ].join("\n");
    case "zh-TW":
      return [
        `已為 **${name}** 生成連結：`,
        `- 開啟網頁編輯器：${editorUrl}`,
        `- SVG 圖片直連：${svgUrl}`,
      ].join("\n");
    default:
      return [
        `已为 **${name}** 生成链接：`,
        `- 打开网页编辑器：${editorUrl}`,
        `- SVG 图片直链：${svgUrl}`,
      ].join("\n");
  }
}

function formatDxfExportSummary(
  locale: LanguageCode | undefined,
  params: {
    name: string;
    shape: string;
    physicalWidthMm: number;
    physicalHeightMm: number;
    dxfUrl: string;
    editorUrl: string;
    savedPath?: string;
  },
): string[] {
  const { name, shape, physicalWidthMm, physicalHeightMm, dxfUrl, editorUrl, savedPath } = params;
  const dimMm = `${physicalWidthMm}×${physicalHeightMm}mm`;
  switch (locale) {
    case "ko": {
      const lines = [
        `AutoCAD R12 DXF 레이저 각인 벡터가 생성되었습니다: **${name}** (${shape}, ${dimMm})`,
        `- DXF 직접 다운로드 링크: ${dxfUrl}`,
        `- 웹 편집기에서 미세 조정: ${editorUrl}`,
      ];
      if (savedPath) lines.push(`- 로컬 파일 저장 완료: \`${savedPath}\``);
      return lines;
    }
    case "en": {
      const lines = [
        `Generated 1:1 mm AutoCAD R12 DXF laser vector: **${name}** (${shape}, ${dimMm})`,
        `- Direct DXF download link: ${dxfUrl}`,
        `- Fine-tune in web editor: ${editorUrl}`,
      ];
      if (savedPath) lines.push(`- Saved to local file: \`${savedPath}\``);
      return lines;
    }
    case "ja": {
      const lines = [
        `1:1 mm AutoCAD R12 DXF レーザー彫刻ベクターを生成しました：**${name}**（${shape}、${dimMm}）`,
        `- DXF 直リンク：${dxfUrl}`,
        `- Web エディタで微調整：${editorUrl}`,
      ];
      if (savedPath) lines.push(`- ローカルファイルに保存しました：\`${savedPath}\``);
      return lines;
    }
    case "de": {
      const lines = [
        `1:1-mm AutoCAD R12 DXF Laser-Vektordatei erstellt: **${name}** (${shape}, ${dimMm})`,
        `- Direkter DXF-Download-Link: ${dxfUrl}`,
        `- Im Web-Editor anpassen: ${editorUrl}`,
      ];
      if (savedPath) lines.push(`- Lokal gespeichert unter: \`${savedPath}\``);
      return lines;
    }
    case "fr": {
      const lines = [
        `Fichier vectoriel AutoCAD R12 DXF (échelle 1:1 mm) généré : **${name}** (${shape}, ${dimMm})`,
        `- Lien direct DXF : ${dxfUrl}`,
        `- Ajuster dans l'éditeur web : ${editorUrl}`,
      ];
      if (savedPath) lines.push(`- Enregistré localement : \`${savedPath}\``);
      return lines;
    }
    case "zh-TW": {
      const lines = [
        `已生成 1:1 毫米 AutoCAD R12 DXF 雷射雕刻向量檔：**${name}**（${shape}，${dimMm}）`,
        `- DXF 直連下載：${dxfUrl}`,
        `- 網頁版編輯器精調：${editorUrl}`,
      ];
      if (savedPath) lines.push(`- 已儲存至本機檔案：\`${savedPath}\``);
      return lines;
    }
    default: {
      const lines = [
        `已生成 1:1 毫米 AutoCAD R12 DXF 激光雕刻矢量：**${name}**（${shape}，${dimMm}）`,
        `- DXF 直链下载：${dxfUrl}`,
        `- 网页版编辑器精调：${editorUrl}`,
      ];
      if (savedPath) lines.push(`- 已保存到本地文件：\`${savedPath}\``);
      return lines;
    }
  }
}

function formatDxfProRequiredMessage(
  locale: LanguageCode | undefined,
  params: { editorUrl: string; upgradeUrl: string },
): string {
  const { editorUrl, upgradeUrl } = params;
  switch (locale) {
    case "ko":
      return [
        "1:1 mm AutoCAD R12 DXF 레이저 각인 내보내기는 Web Pro 전용 기능입니다.",
        `- Web Pro 업그레이드: ${upgradeUrl}`,
        `- 웹 편집기에서 무료 SVG/PNG 내보내기: ${editorUrl}`,
      ].join("\n");
    case "en":
      return [
        "1:1 mm AutoCAD R12 DXF laser engraving export requires Web Pro.",
        `- Upgrade to Web Pro: ${upgradeUrl}`,
        `- Free vector SVG & PNG export in web editor: ${editorUrl}`,
      ].join("\n");
    case "ja":
      return [
        "1:1 mm AutoCAD R12 DXF レーザー彫刻出力は Web Pro 専用機能です。",
        `- Web Pro にアップグレード：${upgradeUrl}`,
        `- Web エディタで無料 SVG / PNG を出力：${editorUrl}`,
      ].join("\n");
    case "de":
      return [
        "Der 1:1-mm AutoCAD R12 DXF-Export für Lasergravur erfordert Web Pro.",
        `- Auf Web Pro upgraden: ${upgradeUrl}`,
        `- Kostenloser SVG-/PNG-Export im Web-Editor: ${editorUrl}`,
      ].join("\n");
    case "fr":
      return [
        "L'export AutoCAD R12 DXF (1:1 mm) pour gravure laser nécessite Web Pro.",
        `- Passer à Web Pro : ${upgradeUrl}`,
        `- Export SVG / PNG gratuit dans l'éditeur web : ${editorUrl}`,
      ].join("\n");
    case "zh-TW":
      return [
        "1:1 毫米 AutoCAD R12 DXF 雷射雕刻匯出為 Web Pro 專屬功能。",
        `- 開通 Web Pro 永久買斷版：${upgradeUrl}`,
        `- 在網頁編輯器免費匯出向量 SVG / 300 DPI PNG：${editorUrl}`,
      ].join("\n");
    default:
      return [
        "1:1 毫米 AutoCAD R12 DXF 激光雕刻导出为 Web Pro 专属功能。",
        `- 开通 Web Pro 永久买断版：${upgradeUrl}`,
        `- 在网页编辑器免费导出矢量 SVG / 300 DPI PNG：${editorUrl}`,
      ].join("\n");
  }
}

const GUIDE_LOCALES: readonly LanguageCode[] = ["zh-CN", "zh-TW", "ja", "ko", "en", "de", "fr"];

function buildTemplatesCatalog() {
  const templates: Array<{
    locale: LanguageCode;
    id: number;
    name: string;
    nameKey: string | null;
    shape: string;
    width: number;
    height: number;
    physicalWidthMm: number | null;
    physicalHeightMm: number | null;
    mainText: string;
    subText: string;
    fontFamily: string;
    carvingStyle: "yang" | "yin";
  }> = [];

  for (const locale of GUIDE_LOCALES) {
    for (const tpl of getAllTemplates(locale)) {
      templates.push({
        locale,
        id: tpl.id ?? 0,
        name: tpl.name,
        nameKey: tpl.nameKey ?? null,
        shape: tpl.type,
        width: tpl.config.width,
        height: tpl.config.height,
        physicalWidthMm: tpl.config.physicalWidthMm ?? null,
        physicalHeightMm: tpl.config.physicalHeightMm ?? null,
        mainText: tpl.config.mainText,
        subText: tpl.config.subText,
        fontFamily: tpl.config.mainTextConfig.fontFamily,
        carvingStyle: tpl.config.carvingStyle ?? "yang",
      });
    }
  }
  return {
    locales: GUIDE_LOCALES,
    count: templates.length,
    templates,
  };
}

function buildMcpGuideMarkdown(siteUrl: string): string {
  return `# Easy Seal MCP & Integration Guide

- Website: ${siteUrl}
- AI Docs: ${siteUrl}/ai | ${siteUrl}/en/ai
- Remote Streamable HTTP MCP: ${siteUrl}/mcp
- OpenAPI 3.1 Spec: ${siteUrl}/openapi.json
- Agent Skill: ${siteUrl}/skill.md

## Available Tools
- \`list_seal_templates\`: Query built-in templates across 7 locales (\`zh-CN\`, \`zh-TW\`, \`ja\`, \`ko\`, \`en\`, \`de\`, \`fr\`).
- \`create_seal\`: Generate free vector SVG (with optional \`mirror: true\` for laser engraving), \`editorUrl\`, \`svgUrl\`, and interactive ChatGPT/Antigravity preview card (\`dxfUrl\` included with Web Pro Bearer auth). Local \`stdio\` also emits transparent PNG and writes files.
- \`export_seal_dxf\` (Web Pro required): Generate 1:1 physical millimeter AutoCAD R12 (\`AC1009\`) DXF compatible with LightBurn, RDWorks, and laser stamp engravers. Pass a verified Web Pro token via \`Authorization: Bearer <token>\` (HTTP) or \`EASY_SEAL_PRO_TOKEN\` (stdio).
- \`get_editor_link\`: Generate a pre-filled \`${siteUrl}/seal-editor?preset=...\` link for interactive adjustment, PNG/SVG export, and local browser PDF stamping.
- \`stamp_pdf\` (local \`stdio\` only): Stamp local PDF files offline with \`pdf-lib\`.

## Standard Physical Dimensions by Region
- Mainland China (\`zh-CN\`): Company Seal 42mm circle; Contract/Finance Seal 38–42mm circle; Invoice Seal 40×30mm oval; Personal Seal 18–20mm square.
- Taiwan / Hong Kong (\`zh-TW\`): Taiwan Company Big Seal 24–30mm (8分/9分/1吋); Representative Small Seal 15–18mm (5分/6分); HK Company Chop 22mm circle; HK Authorized Signature bar stamp.
- Japan (\`ja\`): Mitomein 10.5–12mm circle; Date Stamp 15–21mm circle; Company Kakuin 21–24mm square.
- Korea (\`ko\`): Corporate Seal 18–24mm; Name Seal 15–18mm.
- English / US (\`en\`), Germany (\`de\`), France (\`fr\`): Dynamic approval / AEC / AP / Kontierungsstempel / SIRET-APE rectangular table stamps.

## Privacy & Compliance
PDFs are processed strictly on-device and never uploaded. Easy Seal is intended for visual seal design and authorized internal workflows, not licensed CA or eIDAS/ZertES qualified signatures.
`;
}

function toPresetInput(args: {
  templateId?: number;
  locale?: LanguageCode;
  shape?: "circle" | "oval" | "square" | "rectangle" | "triangle";
  name?: string;
  mainText?: string;
  subText?: string;
  code?: string;
  date?: string;
  color?: string;
  borderColor?: string;
  fontFamily?: string;
  centerIcon?: "star" | "none";
  carvingStyle?: "yang" | "yin";
  frameStyle?: "single" | "outerBorder" | "grid";
  distressed?: boolean;
  width?: number;
  height?: number;
  borderWidth?: number;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
  tableRows?: Array<{ label: string; value: string }>;
}): SealPresetInput {
  return {
    templateId: args.templateId,
    locale: args.locale,
    shape: args.shape,
    name: args.name,
    mainText: args.mainText,
    subText: args.subText,
    code: args.code,
    date: args.date,
    color: args.color,
    borderColor: args.borderColor,
    fontFamily: args.fontFamily,
    centerIcon: args.centerIcon,
    carvingStyle: args.carvingStyle,
    frameStyle: args.frameStyle,
    distressed: args.distressed,
    width: args.width,
    height: args.height,
    borderWidth: args.borderWidth,
    physicalWidthMm: args.physicalWidthMm,
    physicalHeightMm: args.physicalHeightMm,
    tableRows: args.tableRows,
  };
}

export function createEasySealMcpServer(options: EasySealMcpOptions = {}): McpServer {
  const siteUrl = normalizeSiteUrl(options.siteUrl ?? DEFAULT_SITE_URL);
  const hasProAccess = Boolean(options.hasProAccess);
  const hasWriteFile = typeof options.writeOutputFile === "function";

  const server = new McpServer({
    name: "easy-seal",
    version: "1.0.0",
  });

  server.registerResource(
    "easy-seal-preview-widget",
    PREVIEW_WIDGET_URI,
    {
      title: "Easy Seal 电子印章预览卡片",
      description: "在 ChatGPT Apps SDK / MCP Apps 中渲染可下载 SVG/PNG 的电子印章预览组件。",
      mimeType: "text/html+skybridge",
    },
    async () => ({
      contents: [
        {
          uri: PREVIEW_WIDGET_URI,
          mimeType: "text/html+skybridge",
          text: buildPreviewWidgetHtml(siteUrl),
        },
      ],
    }),
  );

  server.registerResource(
    "easy-seal-guide",
    "easyseal://guide",
    {
      title: "Easy Seal MCP 使用指南与七语印章尺寸规范",
      description: "Easy Seal 工具列表、7 语言区域标准物理尺寸（mm）与合规说明。",
      mimeType: "text/markdown",
    },
    async () => ({
      contents: [
        {
          uri: "easyseal://guide",
          mimeType: "text/markdown",
          text: buildMcpGuideMarkdown(siteUrl),
        },
      ],
    }),
  );

  server.registerResource(
    "easy-seal-templates-catalog",
    "easyseal://templates",
    {
      title: "Easy Seal 全语言内置印章模板索引",
      description: "包含简中、繁中台港、日、韩、英、德、法 7 种语言区域的全部内置印章模板 JSON。",
      mimeType: "application/json",
    },
    async () => ({
      contents: [
        {
          uri: "easyseal://templates",
          mimeType: "application/json",
          text: JSON.stringify(buildTemplatesCatalog(), null, 2),
        },
      ],
    }),
  );

  server.registerTool(
    "list_seal_templates",
    {
      title: "查询内置电子印章模板",
      description:
        "列出 Easy Seal 内置电子印章样式模板（用于电子印章设计与内部文档签章预览，不提供法定 CA 认证）。支持按语言、形状和关键词过滤。",
      inputSchema: {
        locale: localeEnum.optional().describe("模板语言区域，默认 zh-CN。"),
        shape: shapeEnum.optional().describe("按印章形状过滤。"),
        query: z.string().max(80).optional().describe("按名称或文字关键词搜索（不区分大小写）。"),
      },
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ locale = "zh-CN", shape, query }) => {
      const needle = query?.trim().toLowerCase();
      const matched = getAllTemplates(locale)
        .filter((tpl) => (shape ? tpl.type === shape : true))
        .filter((tpl) => {
          if (!needle) return true;
          const haystack = [
            tpl.name,
            tpl.nameKey ?? "",
            tpl.config.mainText,
            tpl.config.subText,
            tpl.config.code ?? "",
          ]
            .join(" ")
            .toLowerCase();
          return haystack.includes(needle);
        })
        .map((tpl) => ({
          id: tpl.id ?? 0,
          name: tpl.name,
          nameKey: tpl.nameKey ?? null,
          shape: tpl.type,
          width: tpl.config.width,
          height: tpl.config.height,
          mainText: tpl.config.mainText,
          subText: tpl.config.subText,
          fontFamily: tpl.config.mainTextConfig.fontFamily,
          carvingStyle: tpl.config.carvingStyle ?? "yang",
        }));

      const lines =
        matched.length === 0
          ? ["未找到匹配的印章模板。"]
          : [
              `共找到 ${matched.length} 个模板（locale: ${locale}）：`,
              "",
              "| ID | 名称 | 形状 | 尺寸 | 主文字 | 副文字 | 字体 | 风格 |",
              "| --- | --- | --- | --- | --- | --- | --- | --- |",
              ...matched.map((t) => {
                const cell = (v: string) =>
                  v.replace(/\r?\n/g, " / ").replace(/\|/g, "\\|");
                return `| ${t.id} | ${cell(t.name)} | ${t.shape} | ${t.width}×${t.height} | ${cell(t.mainText)} | ${cell(t.subText || "-")} | ${cell(t.fontFamily)} | ${t.carvingStyle} |`;
              }),
            ];

      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: {
          locale,
          count: matched.length,
          templates: matched,
        },
      };
    },
  );

  const createSealInputSchema = {
    ...presetShapeFields,
    mirror: z
      .boolean()
      .optional()
      .describe("是否水平镜像 SVG（用于实体印章激光雕刻），默认 false。"),
    includeSvg: z
      .boolean()
      .optional()
      .describe("是否在文本结果中附带完整 SVG 源码，默认 true。"),
    ...(hasWriteFile
      ? {
          outputPath: z
            .string()
            .max(500)
            .optional()
            .describe("可选：本地输出文件路径（以 .svg 结尾保存 SVG，否则保存透明 PNG）。"),
        }
      : {}),
  };

  server.registerTool(
    "create_seal",
    {
      title: "生成电子印章",
      description:
        "根据文字、形状、颜色、字体或模板 ID 生成电子印章（用于样式设计与内部文档签章预览，不提供法定 CA 电子签章认证）。远程模式免费返回矢量 SVG、直链与在线精调/PNG 导出链接，并支持 ChatGPT/Antigravity 预览卡片；本地 stdio 模式直接返回透明 PNG 并可保存到文件。",
      inputSchema: createSealInputSchema,
      annotations: {
        readOnlyHint: !hasWriteFile,
        destructiveHint: hasWriteFile,
        idempotentHint: !hasWriteFile,
        openWorldHint: false,
      },
      _meta: {
        "openai/outputTemplate": PREVIEW_WIDGET_URI,
        "ui/resourceUri": PREVIEW_WIDGET_URI,
        "openai/toolInvocation/invoking": "正在生成电子印章…",
        "openai/toolInvocation/invoked": "电子印章已生成",
      },
    },
    async (args) => {
      const preset = toPresetInput(args);
      const rawSeal = buildSealFromPreset(preset);
      const seal = resolveSealForStamping(rawSeal, new Date(), preset.locale ?? "zh-CN");
      const mirror = args.mirror ?? false;
      const svg = renderSealToSvg(seal, { siteUrl, mirror });
      let editorUrl: string;
      let svgUrl: string;
      let dxfUrl: string | undefined;
      try {
        editorUrl = buildEditorUrl(preset, siteUrl);
        svgUrl = buildSvgRenderUrl(preset, siteUrl, { mirror });
        if (hasProAccess) {
          dxfUrl = buildDxfRenderUrl(preset, siteUrl);
        }
      } catch (err) {
        if (err instanceof RangeError) {
          return {
            isError: true,
            content: [{ type: "text", text: err.message }],
          };
        }
        throw err;
      }
      const includeSvg = args.includeSvg ?? true;

      let pngBytes: Uint8Array | undefined;
      if (options.renderPng) {
        pngBytes = await options.renderPng(seal, 2);
      }

      let savedPath: string | undefined;
      const requestedOutputPath =
        "outputPath" in args && typeof args.outputPath === "string"
          ? args.outputPath.trim()
          : "";
      if (requestedOutputPath && options.writeOutputFile) {
        if (requestedOutputPath.toLowerCase().endsWith(".svg")) {
          savedPath = await options.writeOutputFile(requestedOutputPath, svg);
        } else if (pngBytes) {
          savedPath = await options.writeOutputFile(requestedOutputPath, pngBytes);
        } else {
          savedPath = await options.writeOutputFile(requestedOutputPath, svg);
        }
      }

      const summaryLines = formatCreateSealSummary(args.locale, {
        name: seal.name,
        shape: seal.type,
        width: seal.config.width,
        height: seal.config.height,
        editorUrl,
        svgUrl,
        savedPath,
      });
      if (includeSvg && !pngBytes) {
        summaryLines.push("", "```svg", svg, "```");
      }

      const content: Array<
        | { type: "text"; text: string }
        | { type: "image"; data: string; mimeType: string }
      > = [{ type: "text", text: summaryLines.join("\n") }];

      if (pngBytes) {
        content.push({
          type: "image",
          data: bytesToBase64(pngBytes),
          mimeType: "image/png",
        });
      }

      return {
        content,
        structuredContent: {
          name: seal.name,
          shape: seal.type,
          width: seal.config.width,
          height: seal.config.height,
          editorUrl,
          svgUrl,
          ...(dxfUrl ? { dxfUrl } : {}),
          svg,
          ...(savedPath ? { savedPath } : {}),
        },
      };
    },
  );

  const exportDxfInputSchema = {
    ...presetShapeFields,
    includeDxf: z
      .boolean()
      .optional()
      .describe("是否在文本结果中附带完整 AutoCAD R12 DXF 源码，默认 true。"),
    ...(hasWriteFile
      ? {
          outputPath: z
            .string()
            .max(500)
            .optional()
            .describe("可选：本地输出 .dxf 文件路径。"),
        }
      : {}),
  };

  server.registerTool(
    "export_seal_dxf",
    {
      title: "导出 1:1 激光雕刻 DXF（Web Pro）",
      description:
        "生成 1:1 真实物理毫米比例的 AutoCAD R12 (AC1009) DXF 矢量文件，适配 LightBurn、RDWorks 与物理印章激光雕刻机。需 Web Pro 授权（Authorization: Bearer <token> 或 EASY_SEAL_PRO_TOKEN）。",
      inputSchema: exportDxfInputSchema,
      annotations: {
        readOnlyHint: !hasWriteFile,
        destructiveHint: hasWriteFile,
        idempotentHint: !hasWriteFile,
        openWorldHint: false,
      },
    },
    async (args) => {
      const preset = toPresetInput(args);
      let editorUrl: string;
      try {
        editorUrl = buildEditorUrl(preset, siteUrl);
      } catch (err) {
        if (err instanceof RangeError) {
          return {
            isError: true,
            content: [{ type: "text", text: err.message }],
          };
        }
        throw err;
      }
      if (!hasProAccess) {
        const upgradeUrl = `${siteUrl}/#pricing`;
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: formatDxfProRequiredMessage(args.locale, { editorUrl, upgradeUrl }),
            },
          ],
          structuredContent: {
            error: "pro_required",
            feature: "dxf_export",
            editorUrl,
            upgradeUrl,
          },
        };
      }
      const rawSeal = buildSealFromPreset(preset);
      const seal = resolveSealForStamping(rawSeal, new Date(), preset.locale ?? "zh-CN");
      const dxf = renderSealToDxf(seal);
      let dxfUrl: string;
      try {
        dxfUrl = buildDxfRenderUrl(preset, siteUrl);
      } catch (err) {
        if (err instanceof RangeError) {
          return {
            isError: true,
            content: [{ type: "text", text: err.message }],
          };
        }
        throw err;
      }
      const includeDxf = args.includeDxf ?? true;

      const { physicalWidthMm, physicalHeightMm } = resolveSealPhysicalMm(seal.config);

      let savedPath: string | undefined;
      const requestedOutputPath =
        "outputPath" in args && typeof args.outputPath === "string"
          ? args.outputPath.trim()
          : "";
      if (requestedOutputPath && options.writeOutputFile) {
        savedPath = await options.writeOutputFile(requestedOutputPath, dxf);
      }

      const summaryLines = formatDxfExportSummary(args.locale, {
        name: seal.name,
        shape: seal.type,
        physicalWidthMm,
        physicalHeightMm,
        dxfUrl,
        editorUrl,
        savedPath,
      });
      if (includeDxf) {
        summaryLines.push("", "```dxf", dxf, "```");
      }

      return {
        content: [{ type: "text", text: summaryLines.join("\n") }],
        structuredContent: {
          name: seal.name,
          shape: seal.type,
          physicalWidthMm,
          physicalHeightMm,
          dxfUrl,
          editorUrl,
          dxf,
          ...(savedPath ? { savedPath } : {}),
        },
      };
    },
  );

  server.registerTool(
    "get_editor_link",
    {
      title: "生成印章网页编辑链接",
      description:
        "把印章参数编码为 Easy Seal 网页编辑器链接（seal.oncebench.com），打开即可预填该印章样式，用于可视精调、导出透明 PNG 或给 PDF 盖章。",
      inputSchema: presetShapeFields,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => {
      const preset = toPresetInput(args);
      const rawSeal = buildSealFromPreset(preset);
      const seal = resolveSealForStamping(rawSeal, new Date(), preset.locale ?? "zh-CN");
      let editorUrl: string;
      let svgUrl: string;
      try {
        editorUrl = buildEditorUrl(preset, siteUrl);
        svgUrl = buildSvgRenderUrl(preset, siteUrl);
      } catch (err) {
        if (err instanceof RangeError) {
          return {
            isError: true,
            content: [{ type: "text", text: err.message }],
          };
        }
        throw err;
      }

      return {
        content: [
          {
            type: "text",
            text: formatEditorLinkSummary(args.locale, {
              name: seal.name,
              editorUrl,
              svgUrl,
            }),
          },
        ],
        structuredContent: {
          name: seal.name,
          shape: seal.type,
          editorUrl,
          svgUrl,
        },
      };
    },
  );

  if (options.stampLocalPdf) {
    const stampLocalPdf = options.stampLocalPdf;
    server.registerTool(
      "stamp_pdf",
      {
        title: "给本地 PDF 盖章（仅本地 stdio）",
        description:
          "将电子印章图片或根据参数即时生成的印章直接盖到本地 PDF 指定页面与位置，并导出新的 PDF 文件（全程离线本地处理，文件不上传）。",
        inputSchema: {
          pdfPath: z.string().min(1).describe("源 PDF 文件路径（绝对路径或相对当前工作目录）。"),
          outputPath: z.string().min(1).describe("盖章后输出的 PDF 文件路径。"),
          sealImagePath: z
            .string()
            .optional()
            .describe("可选：已有透明 PNG 印章文件路径；未填则按下方印章参数即时生成。"),
          pages: z
            .union([z.enum(["last", "first", "all"]), z.array(z.number().int().positive()).min(1)])
            .optional()
            .describe("要盖章的页码：'last'（默认，最后一页）、'first'、'all'，或 1 基页码数组。"),
          xRatio: z
            .number()
            .min(0)
            .max(1)
            .optional()
            .describe("印章中心 X 位置占页面宽度比例（0-1），默认 0.78（右下角区域）。"),
          yRatio: z
            .number()
            .min(0)
            .max(1)
            .optional()
            .describe("印章中心 Y 位置占页面高度比例（0-1，从上往下），默认 0.78。"),
          sealWidthMm: z
            .number()
            .min(10)
            .max(120)
            .optional()
            .describe("印章物理宽度（毫米），公章常用 40-42mm，默认 42。"),
          ...presetShapeFields,
        },
        annotations: {
          readOnlyHint: false,
          destructiveHint: true,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      async (args) => {
        let seal: ReturnType<typeof buildSealFromPreset> | undefined;
        if (!args.sealImagePath) {
          const preset = toPresetInput(args);
          seal = resolveSealForStamping(
            buildSealFromPreset(preset),
            new Date(),
            preset.locale ?? "zh-CN",
          );
        }
        const result = await stampLocalPdf({
          pdfPath: args.pdfPath,
          outputPath: args.outputPath,
          seal,
          sealImagePath: args.sealImagePath,
          pages: args.pages,
          xRatio: args.xRatio,
          yRatio: args.yRatio,
          sealWidthMm: args.sealWidthMm,
        });

        return {
          content: [
            {
              type: "text",
              text: `已完成 PDF 盖章（共 ${result.pageCount} 页，已盖章页码：${result.stampedPages.join(", ")}），输出文件：\`${result.outputPath}\``,
            },
          ],
          structuredContent: {
            outputPath: result.outputPath,
            pageCount: result.pageCount,
            stampedPages: result.stampedPages,
          },
        };
      },
    );
  }

  server.registerPrompt(
    "create_company_seal",
    {
      title: "制作公司/企业电子印章",
      description: "根据公司名称、印章用途、语言区域和编码查询合适模板并生成电子印章。",
      argsSchema: {
        companyName: z.string().describe("公司全称，例如：北京示例科技有限公司"),
        sealType: z.string().optional().describe("印章类型，如：公章、合同专用章、财务专用章、发票专用章、Company Chop"),
        locale: z.string().optional().describe("语言区域：zh-CN / zh-TW / ja / ko / en / de / fr"),
        code: z.string().optional().describe("防伪编号或统一社会信用代码/税号（可选）"),
      },
    },
    ({ companyName, sealType, locale, code }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `请使用 Easy Seal 为「${companyName}」制作一枚${sealType || "公司公章"}。`,
              locale ? `目标语言区域为 ${locale}。` : "",
              code ? `底部编号/税号为：${code}。` : "",
              "请先调用 list_seal_templates 查询最匹配的标准模板，再调用 create_seal 生成矢量 SVG、DXF 链接与网页版精调链接（editorUrl）。",
            ]
              .filter(Boolean)
              .join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "create_personal_seal",
    {
      title: "制作个人私章 / 篆刻印章 / 認印",
      description: "生成中文方形私章（朱文/白文篆书）、日本認印或韩国성명인。",
      argsSchema: {
        personName: z.string().describe("姓名，例如：张三、山田、김철수"),
        locale: z.string().optional().describe("语言区域：zh-CN / zh-TW / ja / ko / en"),
        style: z.string().optional().describe("刻制风格：yang（朱文阳刻）/ yin（白文阴刻）或字体如 EBAS（小篆）"),
      },
    },
    ({ personName, locale, style }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `请为姓名「${personName}」制作一枚个人印章。`,
              locale ? `语言区域：${locale}。` : "",
              style ? `风格偏好：${style}。` : "",
              "请先查询匹配的个人印章模板（list_seal_templates），若为中文传统私章可优先使用 EBAS 小篆字体与方形印，然后调用 create_seal 输出预览、SVG 与在线编辑器链接。",
            ]
              .filter(Boolean)
              .join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "create_approval_table_stamp",
    {
      title: "制作动态审批 / 财务 / AEC 表格印章",
      description: "生成用于 PDF 审阅、工程图纸报审、发票过账（AP Coding / Kontierungsstempel）的表格印章。",
      argsSchema: {
        title: z.string().describe("印章标题，例如：APPROVED、工程图纸报审、EINGEGANGEN"),
        subtitle: z.string().optional().describe("副标题或部门名称（可选）"),
        locale: z.string().optional().describe("语言区域：en / de / fr / zh-CN / zh-TW / ja / ko"),
        fields: z.string().optional().describe("表格行字段描述，例如：BY: ____, DATE: 2026-12-18, STATUS: OK"),
      },
    },
    ({ title, subtitle, locale, fields }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `请创建一枚矩形表格印章，主标题为「${title}」${subtitle ? `，副标题为「${subtitle}」` : ""}。`,
              locale ? `语言区域：${locale}。` : "",
              fields ? `表格行内容：${fields}。` : "",
              "请调用 create_seal（shape: rectangle，结合 tableRows）生成高清矢量 SVG 与在线精调链接。",
            ]
              .filter(Boolean)
              .join("\n"),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    "stamp_contract_pdf",
    {
      title: "给 PDF 合同盖章",
      description: "引导生成印章并执行本地离线 PDF 盖章（stdio 模式直接盖章，远程模式生成编辑器链接在浏览器本地盖章）。",
      argsSchema: {
        companyName: z.string().describe("印章上的公司或个人名称"),
        sealType: z.string().optional().describe("印章用途，如：合同专用章、公章"),
        pdfPath: z.string().optional().describe("本地 PDF 文件路径（仅本地 stdio 模式可用）"),
        pages: z.string().optional().describe("盖章页码，如 last / first / all"),
      },
    },
    ({ companyName, sealType, pdfPath, pages }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `请为「${companyName}」生成「${sealType || "合同专用章"}」并完成 PDF 盖章准备。`,
              pdfPath ? `本地 PDF 路径：${pdfPath}（目标页码：${pages || "last"}）。` : "",
              "若当前环境提供 stamp_pdf 工具（本地 stdio 模式），请直接离线盖章并输出新 PDF；否则请调用 create_seal 返回 SVG、预览卡片与网页版精调链接（editorUrl），指引用户在浏览器本地 /pdf 工作台安全盖章（PDF 文件不上传服务器）。",
            ]
              .filter(Boolean)
              .join("\n"),
          },
        },
      ],
    }),
  );

  return server;
}
