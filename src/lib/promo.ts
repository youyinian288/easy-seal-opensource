import type { LanguageCode } from "@/store/useSettingStore";

/** iOS App「电子公章大师 / EasySeal」 */
export const IOS_APP_ID = "1539241240";
export const IOS_APP_STORE_URL = `https://apps.apple.com/app/id${IOS_APP_ID}`;
export const IOS_APP_STORE_CAMPAIGN_BASE_URL = `https://apps.apple.com/app/apple-store/id${IOS_APP_ID}`;
/** App Store Connect Provider Token（公开归因参数，可通过 NEXT_PUBLIC_IOS_APP_STORE_PT 覆盖） */
export const IOS_APP_STORE_PROVIDER_TOKEN = "120630614";
/** 由 App Store 营销活动链接预生成的二维码（public/app-store-qr.svg，prebuild 自动同步） */
export const IOS_APP_QR_SRC = "/app-store-qr.svg";

/** Apple App Store Analytics Campaign 标识（区分 Web 端不同导流入口） */
export type AppStoreCampaign =
  | "web_header"
  | "web_footer"
  | "web_pricing"
  | "web_export_btn"
  | "web_export_link"
  | "web_export_qr"
  | "web_settings";

/**
 * 生成带 Apple App Analytics 营销活动归因参数的 App Store 链接：
 * https://apps.apple.com/app/apple-store/id1539241240?pt=120630614&ct=<campaign>&mt=8
 */
export function getIosAppStoreUrl(
  campaign?: AppStoreCampaign,
  providerTokenOverride?: string,
): string {
  const pt = (
    providerTokenOverride !== undefined
      ? providerTokenOverride
      : process.env.NEXT_PUBLIC_IOS_APP_STORE_PT?.trim() || IOS_APP_STORE_PROVIDER_TOKEN
  ).trim();
  if (!pt || !campaign) return IOS_APP_STORE_URL;
  const params = new URLSearchParams({
    pt,
    ct: campaign,
    mt: "8",
  });
  return `${IOS_APP_STORE_CAMPAIGN_BASE_URL}?${params.toString()}`;
}

/** 用户关闭导出后的 App 推荐后，在本地记住，不再展示 */
export const APP_PROMO_HIDDEN_KEY = "easy-seal-app-promo-hidden";

/** 用户关闭导出后的 Web Pro 推荐后，在本地记住，不再展示 */
export const WEB_PRO_PROMO_HIDDEN_KEY = "easy-seal-pro-promo-hidden";

export type DonatePlatform = "afdian" | "bmc";

export interface DonateLink {
  platform: DonatePlatform;
  url: string;
}

/**
 * 打赏链接通过构建期环境变量配置，未配置的平台不展示：
 * - NEXT_PUBLIC_DONATE_AFDIAN_URL  爱发电，如 https://afdian.com/a/xxx
 * - NEXT_PUBLIC_DONATE_BMC_URL     Buy Me a Coffee，如 https://buymeacoffee.com/xxx
 *
 * 中文用户优先展示爱发电，其他语言优先展示 Buy Me a Coffee。
 */
export function getDonateLinks(language: LanguageCode): DonateLink[] {
  const afdian = process.env.NEXT_PUBLIC_DONATE_AFDIAN_URL?.trim();
  const bmc = process.env.NEXT_PUBLIC_DONATE_BMC_URL?.trim();
  const links: DonateLink[] = [];
  if (afdian) links.push({ platform: "afdian", url: afdian });
  if (bmc) links.push({ platform: "bmc", url: bmc });
  const preferChinese = language === "zh-CN" || language === "zh-TW";
  return preferChinese ? links : links.reverse();
}

export type ClientPlatform = "ios" | "android" | "desktop";

export function detectClientPlatform(): ClientPlatform {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  // iPadOS 13+ 默认以桌面 UA 访问
  if (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}
