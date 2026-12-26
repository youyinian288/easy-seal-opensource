"use client";

import { useEffect } from "react";
import type { PresetSealShape, SealPresetInput } from "@/lib/seal-preset";
import type { LanguageCode } from "@/store/useSettingStore";

interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: {
    readOnlyHint?: boolean;
  };
  execute: (input: Record<string, unknown>) => Promise<unknown>;
}

interface ModelContextContainer {
  registerTool?: (
    tool: WebMcpToolDefinition,
    options?: { signal?: AbortSignal },
  ) => void;
  unregisterTool?: (name: string) => void;
}

const VALID_LOCALES = new Set<LanguageCode>([
  "zh-CN",
  "zh-TW",
  "ja",
  "ko",
  "en",
  "de",
  "fr",
]);

const VALID_SHAPES = new Set<PresetSealShape>([
  "circle",
  "oval",
  "square",
  "rectangle",
  "triangle",
]);

function toPresetInput(raw: Record<string, unknown>): SealPresetInput {
  return {
    locale:
      typeof raw.locale === "string" &&
      VALID_LOCALES.has(raw.locale as LanguageCode)
        ? (raw.locale as LanguageCode)
        : undefined,
    templateId:
      typeof raw.templateId === "number" ? raw.templateId : undefined,
    shape:
      typeof raw.shape === "string" &&
      VALID_SHAPES.has(raw.shape as PresetSealShape)
        ? (raw.shape as PresetSealShape)
        : undefined,
    name: typeof raw.name === "string" ? raw.name : undefined,
    mainText: typeof raw.mainText === "string" ? raw.mainText : undefined,
    subText: typeof raw.subText === "string" ? raw.subText : undefined,
    code: typeof raw.code === "string" ? raw.code : undefined,
    date: typeof raw.date === "string" ? raw.date : undefined,
    color: typeof raw.color === "string" ? raw.color : undefined,
    borderColor:
      typeof raw.borderColor === "string" ? raw.borderColor : undefined,
    fontFamily: typeof raw.fontFamily === "string" ? raw.fontFamily : undefined,
    centerIcon:
      raw.centerIcon === "star" || raw.centerIcon === "none"
        ? raw.centerIcon
        : undefined,
    carvingStyle:
      raw.carvingStyle === "yang" || raw.carvingStyle === "yin"
        ? raw.carvingStyle
        : undefined,
    frameStyle:
      raw.frameStyle === "single" ||
      raw.frameStyle === "outerBorder" ||
      raw.frameStyle === "grid"
        ? raw.frameStyle
        : undefined,
    physicalWidthMm:
      typeof raw.physicalWidthMm === "number" ? raw.physicalWidthMm : undefined,
    physicalHeightMm:
      typeof raw.physicalHeightMm === "number"
        ? raw.physicalHeightMm
        : undefined,
  };
}

const PRESET_INPUT_SCHEMA: Record<string, unknown> = {
  type: "object",
  properties: {
    locale: {
      type: "string",
      enum: ["zh-CN", "zh-TW", "ja", "ko", "en", "de", "fr"],
      description: "Seal template language locale (default zh-CN).",
    },
    templateId: {
      type: "integer",
      minimum: 0,
      description: "Built-in template ID from easy_seal_list_templates.",
    },
    shape: {
      type: "string",
      enum: ["circle", "oval", "square", "rectangle", "triangle"],
      description: "Seal shape.",
    },
    mainText: { type: "string", description: "Company name or personal name." },
    subText: {
      type: "string",
      description: "Secondary text, e.g. 合同专用章 or APPROVED.",
    },
    code: { type: "string", description: "Security code or registration number." },
    date: { type: "string", description: "Date or tax number." },
    color: { type: "string", description: "Hex color such as #c52d2c." },
    fontFamily: {
      type: "string",
      description: "Font family such as SimSun, SimHei, KaiTi, or EBAS.",
    },
    centerIcon: { type: "string", enum: ["star", "none"] },
    carvingStyle: { type: "string", enum: ["yang", "yin"] },
    frameStyle: { type: "string", enum: ["single", "outerBorder", "grid"] },
    mirror: {
      type: "boolean",
      description: "Horizontally mirror SVG for rubber-stamp laser engraving.",
    },
  },
};

export function WebMcpRegistration() {
  useEffect(() => {
    if (typeof navigator === "undefined") return;
    const nav = navigator as Navigator & { modelContext?: ModelContextContainer };
    const modelContext = nav.modelContext;
    if (!modelContext || typeof modelContext.registerTool !== "function") {
      return;
    }

    const controller = new AbortController();
    const registeredNames: string[] = [];

    const register = (tool: WebMcpToolDefinition) => {
      try {
        modelContext.registerTool?.(tool, { signal: controller.signal });
        registeredNames.push(tool.name);
      } catch {
        // Fallback for draft WebMCP implementations that do not accept options.
        try {
          modelContext.registerTool?.(tool);
          registeredNames.push(tool.name);
        } catch {
          // Ignore unsupported browser draft signatures.
        }
      }
    };

    register({
      name: "easy_seal_list_templates",
      description:
        "List built-in Easy Seal templates across 7 locales (zh-CN, zh-TW, ja, ko, en, de, fr), filtered optionally by shape and keyword.",
      inputSchema: {
        type: "object",
        properties: {
          locale: {
            type: "string",
            enum: ["zh-CN", "zh-TW", "ja", "ko", "en", "de", "fr"],
          },
          shape: {
            type: "string",
            enum: ["circle", "oval", "square", "rectangle", "triangle"],
          },
          query: { type: "string" },
        },
      },
      annotations: { readOnlyHint: true },
      execute: async (input) => {
        const { getAllTemplates } = await import("@/lib/seal-templates");
        const rawLocale = typeof input.locale === "string" ? input.locale : "zh-CN";
        const locale: LanguageCode = VALID_LOCALES.has(rawLocale as LanguageCode)
          ? (rawLocale as LanguageCode)
          : "zh-CN";
        const shape =
          typeof input.shape === "string" &&
          VALID_SHAPES.has(input.shape as PresetSealShape)
            ? input.shape
            : undefined;
        const needle =
          typeof input.query === "string" ? input.query.trim().toLowerCase() : "";

        const templates = getAllTemplates(locale)
          .filter((tpl) => (shape ? tpl.type === shape : true))
          .filter((tpl) => {
            if (!needle) return true;
            return [
              tpl.name,
              tpl.nameKey ?? "",
              tpl.config.mainText,
              tpl.config.subText,
              tpl.config.code ?? "",
            ]
              .join(" ")
              .toLowerCase()
              .includes(needle);
          })
          .map((tpl) => ({
            id: tpl.id ?? 0,
            name: tpl.name,
            shape: tpl.type,
            width: tpl.config.width,
            height: tpl.config.height,
            mainText: tpl.config.mainText,
            subText: tpl.config.subText,
            fontFamily: tpl.config.mainTextConfig.fontFamily,
          }));

        return { locale, count: templates.length, templates };
      },
    });

    register({
      name: "easy_seal_create_seal",
      description:
        "Generate an electronic seal locally in the browser, returning vector SVG plus direct editorUrl and svgUrl.",
      inputSchema: PRESET_INPUT_SCHEMA,
      annotations: { readOnlyHint: true },
      execute: async (input) => {
        const [
          {
            buildEditorUrl,
            buildSealFromPreset,
            buildSvgRenderUrl,
          },
          { renderSealToSvg },
          { resolveSealForStamping },
        ] = await Promise.all([
          import("@/lib/seal-preset"),
          import("@/lib/seal-svg"),
          import("@/lib/seal"),
        ]);

        const preset = toPresetInput(input);
        const siteUrl =
          typeof window !== "undefined" ? window.location.origin : undefined;
        const seal = resolveSealForStamping(
          buildSealFromPreset(preset),
          new Date(),
          preset.locale ?? "zh-CN",
        );
        const mirror = input.mirror === true;
        const svg = renderSealToSvg(seal, { siteUrl, mirror });
        let editorUrl: string | undefined;
        let svgUrl: string | undefined;
        try {
          editorUrl = buildEditorUrl(preset, siteUrl);
          svgUrl = buildSvgRenderUrl(preset, siteUrl, { mirror });
        } catch (err) {
          if (!(err instanceof RangeError)) throw err;
        }

        return {
          name: seal.name,
          shape: seal.type,
          width: seal.config.width,
          height: seal.config.height,
          ...(editorUrl ? { editorUrl } : {}),
          ...(svgUrl ? { svgUrl } : {}),
          svg,
        };
      },
    });

    register({
      name: "easy_seal_open_editor",
      description:
        "Open the Easy Seal visual editor pre-filled with the requested seal parameters for interactive adjustment, PNG export, or local PDF stamping.",
      inputSchema: PRESET_INPUT_SCHEMA,
      execute: async (input) => {
        const { buildEditorUrl } = await import("@/lib/seal-preset");
        const preset = toPresetInput(input);
        const siteUrl =
          typeof window !== "undefined" ? window.location.origin : undefined;
        let editorUrl: string;
        try {
          editorUrl = buildEditorUrl(preset, siteUrl);
        } catch (err) {
          if (err instanceof RangeError) {
            return { opened: false, error: err.message };
          }
          throw err;
        }
        if (typeof window !== "undefined") {
          window.location.assign(editorUrl);
        }
        return { opened: true, editorUrl };
      },
    });

    return () => {
      controller.abort();
      if (typeof modelContext.unregisterTool === "function") {
        for (const name of registeredNames) {
          try {
            modelContext.unregisterTool(name);
          } catch {
            // Ignore cleanup errors on draft implementations.
          }
        }
      }
    };
  }, []);

  return null;
}
