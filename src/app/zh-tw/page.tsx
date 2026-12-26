import type { Metadata } from "next";
import { createLocalizedHomeMetadata } from "@/lib/i18n-seo";
import { LocalizedHomePage } from "@/components/home/LocalizedHomePage";

export const metadata: Metadata = createLocalizedHomeMetadata("zh-TW");

export default function TraditionalChineseHomePage() {
  return <LocalizedHomePage locale="zh-TW" />;
}
