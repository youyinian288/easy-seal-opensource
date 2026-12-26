import type { Metadata } from "next";
import { LocaleLoaderZhCN } from "@/components/shared/locale-loaders/LocaleLoaderZhCN";
import { LegalPage } from "@/components/shared/LegalPage";
import { createPageMetadata, enJaLocalizedPageAlternates } from "@/lib/seo";

export const metadata: Metadata = createPageMetadata({
  title: "隐私政策",
  description:
    "Easy Seal 隐私政策：印章与 PDF 默认在浏览器本地 IndexedDB 处理，PDF 永不上传服务器；可选 Web Pro 云同步仅跨浏览器同步印章库。",
  path: "/privacy",
  languages: enJaLocalizedPageAlternates("/privacy", "/en/privacy", "/ja/privacy"),
});

export default function PrivacyPage() {
  return (
    <>
      <LocaleLoaderZhCN />
      <LegalPage kind="privacy" />
    </>
  );
}
