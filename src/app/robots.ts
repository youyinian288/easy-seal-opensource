import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-static";

/**
 * 保留必要的非公开路径限制。
 *
 * 注意：
 * 1. robots.txt 只能降低被爬取的概率，不能当作访问控制。印章与 PDF 数据
 *    全部保存在用户浏览器本地（IndexedDB），没有对应的服务端 URL；未来若出现
 *    账户、订单等私有页面，必须叠加登录鉴权，而不能只依赖这里。
 * 2. /settings、/pdf-signer、/seals 已通过页面 <meta name="robots" content="noindex, follow">
 *    明确不编入索引，不再放入 robots.txt Disallow，否则爬虫被挡在门外无法读取
 *    noindex，遇到站内链接时仍可能收录裸 URL。
 */
const PRIVATE_PATHS = [
  "/api/",
  "/*?template=",
  "/*?id=",
  "/*?lang=",
  "/*?mode=",
];

/**
 * 主流搜索引擎与 AI 检索爬虫。
 *
 * 逐个列出的目的只是方便后续按爬虫单独调整策略；由于每个 user-agent 分组
 * 都会覆盖 `*` 分组，所以每个分组都需要重复声明 Allow / Disallow。
 *
 * 这里只列影响“搜索 / 引用”的抓取器。GPTBot、ClaudeBot 属于模型训练爬虫，
 * 不单独管理（它们仍会被 `*` 分组允许）。
 */
const SEARCH_AND_AI_CRAWLERS = [
  // OpenAI
  "OAI-SearchBot",
  "ChatGPT-User",
  "GPTBot",
  // Anthropic
  "Claude-SearchBot",
  "Claude-User",
  "ClaudeBot",
  // Perplexity
  "PerplexityBot",
  "Perplexity-User",
  // DeepSeek / Manus / Cohere / Amazon
  "DeepSeekBot",
  "Manus-User",
  "cohere-ai",
  "Amazonbot",
  // Kimi (Moonshot)
  "Kimi-SearchBot",
  // Apple Intelligence / Siri / Spotlight
  "Applebot",
  "Applebot-Extended",
  // Google Search & Gemini
  "Googlebot",
  "Google-Extended",
  // Microsoft / Bing
  "bingbot",
  // DuckDuckGo / Meta / Mistral
  "DuckAssistBot",
  "Meta-ExternalAgent",
  "MistralAI-User",
  // Baidu / Quark / 360 / Huawei / ByteDance / Sogou / Naver
  "Baiduspider",
  "YisouSpider",
  "360Spider",
  "PetalBot",
  "Bytespider",
  "Sogou web spider",
  "Yeti",
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: PRIVATE_PATHS,
      },
      ...SEARCH_AND_AI_CRAWLERS.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: PRIVATE_PATHS,
      })),
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
