import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";
import {
  PDF_TOOL_PATHS,
  SEAL_EDITOR_PATHS,
  STAMP_REMOVER_PATHS,
  TEMPLATES_INDEX_PATHS,
} from "@/lib/locale-paths";

export const dynamic = "force-static";

const LAST_MODIFIED = new Date("2026-12-26T00:00:00.000Z");

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = LAST_MODIFIED;
  const localizedLocales = ["zh-TW", "ja", "ko", "en", "de", "fr"] as const;

  return [
    { url: SITE_URL, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/zh-tw`, lastModified, changeFrequency: "weekly", priority: 0.95 },
    { url: `${SITE_URL}/ja`, lastModified, changeFrequency: "weekly", priority: 0.95 },
    { url: `${SITE_URL}/ko`, lastModified, changeFrequency: "weekly", priority: 0.95 },
    { url: `${SITE_URL}/en`, lastModified, changeFrequency: "weekly", priority: 0.95 },
    { url: `${SITE_URL}/de`, lastModified, changeFrequency: "weekly", priority: 0.95 },
    { url: `${SITE_URL}/fr`, lastModified, changeFrequency: "weekly", priority: 0.95 },
    { url: `${SITE_URL}/seal-editor`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    ...localizedLocales.map((locale) => ({
      url: `${SITE_URL}${SEAL_EDITOR_PATHS[locale]}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.85,
    })),
    { url: `${SITE_URL}${TEMPLATES_INDEX_PATHS["zh-CN"]}`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    ...localizedLocales.map((locale) => ({
      url: `${SITE_URL}${TEMPLATES_INDEX_PATHS[locale]}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.85,
    })),
    { url: `${SITE_URL}/pdf`, lastModified, changeFrequency: "weekly", priority: 0.85 },
    ...localizedLocales.map((locale) => ({
      url: `${SITE_URL}${PDF_TOOL_PATHS[locale]}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    { url: `${SITE_URL}${STAMP_REMOVER_PATHS["zh-CN"]}`, lastModified, changeFrequency: "weekly", priority: 0.85 },
    ...localizedLocales.map((locale) => ({
      url: `${SITE_URL}${STAMP_REMOVER_PATHS[locale]}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    { url: `${SITE_URL}/ai`, lastModified, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/en/ai`, lastModified, changeFrequency: "weekly", priority: 0.85 },
    { url: `${SITE_URL}/about`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/zh-tw/about`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/en/about`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/ja/about`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/ko/about`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/privacy`, lastModified },
    { url: `${SITE_URL}/zh-tw/privacy`, lastModified },
    { url: `${SITE_URL}/en/privacy`, lastModified },
    { url: `${SITE_URL}/ja/privacy`, lastModified },
    { url: `${SITE_URL}/ko/privacy`, lastModified },
    { url: `${SITE_URL}/terms`, lastModified },
    { url: `${SITE_URL}/zh-tw/terms`, lastModified },
    { url: `${SITE_URL}/en/terms`, lastModified },
    { url: `${SITE_URL}/ja/terms`, lastModified },
    { url: `${SITE_URL}/ko/terms`, lastModified },
  ];
}
